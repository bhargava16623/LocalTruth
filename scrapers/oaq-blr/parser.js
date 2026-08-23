let data = [];
let seen = {};

function pushIfMonitor(candidate) {
  if (!candidate || !candidate.aqi) return;
  let key = candidate.monitor_id || candidate.monitor_name;
  if (!key || seen[key]) return;
  seen[key] = 1;
  data.push(candidate);
}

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

let scripts = $('script').map(function () { return $(this).text(); }).get();
for (let i = 0; i < scripts.length; i++) {
  let src = scripts[i];
  if (!src || src.length < 40) continue;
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
    } catch (e) {}
  }
}

return data;
