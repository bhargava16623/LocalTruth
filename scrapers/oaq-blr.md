# OAQ Bengaluru — Bright Data collector

**Source**: [OAQ (India's Open Air Quality Platform)](https://oaq.notf.in/)
**Worker type**: Browser (OAQ is a React SPA backed by Firestore and requires a real browser to hydrate)
**Env var**: `COLLECTOR_OAQ_BLR`

## Purpose

OAQ hosts hyperlocal PM2.5 sensor readings across India. The Browser
worker renders the SPA, waits for Firestore data to load, and extracts
every active Bangalore monitor's coordinates, AQI, and PM2.5.

Each returned row maps to the `aqi_readings` table via
`lib/scraping/aqi.ts`. The ingester resolves each monitor's
coordinates to the nearest tracked Bangalore locality within 5 km via
Haversine distance.

## Field spec (paste into `bdata scraper create`)

```
For every active OAQ air quality monitor located in Bangalore/Bengaluru:
the monitor's unique ID, human-readable name (e.g. "Silk Board Junction"),
latitude, longitude, current AQI value, current PM2.5 reading in µg/m³,
current PM10 reading in µg/m³, and the ISO timestamp of the reading.
Only include monitors that reported a value within the last 24 hours.
Return one row per monitor.
```

## Interaction code

```javascript
navigate(input.url || 'https://oaq.notf.in/');

// OAQ hydrates via Firestore; wait for something monitor-shaped to render.
// Try several selector strategies — Bright Data will heal these on layout change.
try {
  wait(
    '[data-testid*="monitor"], [class*="monitor"], [class*="station"], .marker, [class*="Marker"]',
  );
} catch (e) {}

// Scroll to force lazy-mounted map markers to render.
scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}
scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}

parse();
```

## Parser code

```javascript
let data = [];
let seen = {};

function pushIfMonitor(candidate) {
  if (!candidate || !candidate.aqi) return;
  let key = candidate.monitor_id || candidate.monitor_name;
  if (!key || seen[key]) return;
  seen[key] = 1;
  data.push(candidate);
}

// Strategy 1: monitor cards in the DOM (common OAQ layout).
$('[data-testid*="monitor"], [class*="MonitorCard"], [class*="StationCard"], article').each(
  function () {
    let $c = $(this);
    let name = ($c.find('[class*="title"], h2, h3, [class*="name"]').first().text() || '').trim();
    let aqiText = ($c.find('[class*="aqi"], [class*="AQI"], [class*="value"]').first().text() || '').trim();
    let pm25Text = ($c.find('[class*="pm25"], [class*="PM25"], [class*="pm-25"]').first().text() || '').trim();
    let pm10Text = ($c.find('[class*="pm10"], [class*="PM10"], [class*="pm-10"]').first().text() || '').trim();
    let lat = parseFloat($c.attr('data-lat') || $c.attr('data-latitude') || '');
    let lng = parseFloat($c.attr('data-lng') || $c.attr('data-longitude') || $c.attr('data-lon') || '');

    let aqi = parseInt((aqiText.match(/\d+/) || [''])[0], 10);
    if (!name || !aqi) return;

    // Only Bangalore/Bengaluru monitors.
    let city = ($c.find('[class*="city"], [class*="region"]').first().text() || '').toLowerCase();
    if (city && city.indexOf('bengaluru') === -1 && city.indexOf('bangalore') === -1) return;

    pushIfMonitor({
      monitor_id: (name.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
      monitor_name: name,
      lat: isNaN(lat) ? null : lat,
      lng: isNaN(lng) ? null : lng,
      aqi: aqi,
      pm25: parseFloat((pm25Text.match(/[\d.]+/) || [''])[0]) || null,
      pm10: parseFloat((pm10Text.match(/[\d.]+/) || [''])[0]) || null,
      reading_at: new Date().toISOString(),
    });
  },
);

// Strategy 2: fallback — parse the page's __NEXT_DATA__ or embedded JSON if present.
let scripts = $('script').map(function () { return $(this).text(); }).get();
for (let i = 0; i < scripts.length; i++) {
  let src = scripts[i];
  if (!src || src.length < 40) continue;
  // Look for a JSON blob that plausibly contains monitor arrays.
  let matches = src.match(/\{[^{}]*"aqi"[^{}]*\}/g) || [];
  for (let j = 0; j < matches.length; j++) {
    try {
      let obj = JSON.parse(matches[j]);
      pushIfMonitor({
        monitor_id: obj.id || obj.monitor_id || obj.name,
        monitor_name: obj.name || obj.location || obj.monitor_name || 'unknown',
        lat: obj.lat || obj.latitude || null,
        lng: obj.lng || obj.longitude || obj.lon || null,
        aqi: parseInt(obj.aqi || obj.AQI, 10),
        pm25: obj.pm25 || obj['pm2.5'] || obj.PM25 || null,
        pm10: obj.pm10 || obj.PM10 || null,
        reading_at: obj.timestamp || obj.updatedAt || new Date().toISOString(),
      });
    } catch (e) { /* skip */ }
  }
}

return data;
```

## To activate

1. Create the collector once:

   ```bash
   npx -p @brightdata/cli bdata scraper create \
     --field-spec "$(cat scrapers/oaq-blr.md | sed -n '/^For every/,/one row per monitor./p')" \
     --url https://oaq.notf.in/
   ```

2. In the Bright Data web IDE:
   - Open the created collector
   - Set **Worker type** → **Browser**
   - Paste the interaction + parser code from above
   - Click **Save to development**, then **Preview**
   - Activate

3. Copy the returned Collector ID into `.env.local`:

   ```
   COLLECTOR_OAQ_BLR=c_...
   ```

4. Run a live pull:

   ```powershell
   $env:BRIGHTDATA_API_TOKEN = (Get-Content .env.local | Select-String "^BRIGHTDATA_API_TOKEN=").ToString().Substring(21)
   npx -p @brightdata/cli bdata scraper run $env:COLLECTOR_OAQ_BLR "https://oaq.notf.in/" --pretty -o "scrapers\.output\oaq-blr.data.json"
   npm run ingest -- $env:COLLECTOR_OAQ_BLR "OAQ - Bangalore monitors" "scrapers\.output\oaq-blr.data.json"
   ```

## Self-healing behavior

If OAQ redesigns the DOM, extraction drops to zero rows and the drift
monitor flips the collector to `drift`. The pipeline calls
`bdata scraper heal $COLLECTOR_OAQ_BLR "<field spec above>"`; the
approved fix restores the same
`{monitor_id, monitor_name, lat, lng, aqi, pm25, pm10, reading_at}`
schema, and `lib/scraping/aqi.ts` requires no changes.
