import { getDb, tx } from "@/lib/db";
import { recordRun } from "@/lib/scraping/drift";
import { LOCALITIES } from "@/lib/localities";

export type RawAqiRow = Record<string, unknown>;

export type NormalizedReading = {
  monitor_id: string;
  monitor_name: string;
  lat: number | null;
  lng: number | null;
  aqi: number;
  pm25: number | null;
  pm10: number | null;
  reading_at: string;
};

/**
 * Approximate lat/lng centroids for the 20 tracked Bangalore localities.
 * Used only to map a monitor coordinate to its nearest tracked locality.
 */
const LOCALITY_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  bellandur: { lat: 12.9296, lng: 77.6779 },
  "silk-board": { lat: 12.9174, lng: 77.6229 },
  koramangala: { lat: 12.9352, lng: 77.6245 },
  "hsr-layout": { lat: 12.9116, lng: 77.6474 },
  whitefield: { lat: 12.9698, lng: 77.7499 },
  marathahalli: { lat: 12.9591, lng: 77.6974 },
  indiranagar: { lat: 12.9784, lng: 77.6408 },
  sarjapur: { lat: 12.9099, lng: 77.6871 },
  "electronic-city": { lat: 12.8399, lng: 77.6770 },
  hebbal: { lat: 13.0359, lng: 77.5970 },
  yelahanka: { lat: 13.1005, lng: 77.5963 },
  "btm-layout": { lat: 12.9166, lng: 77.6101 },
  jayanagar: { lat: 12.9308, lng: 77.5838 },
  "jp-nagar": { lat: 12.9081, lng: 77.5851 },
  malleshwaram: { lat: 13.0035, lng: 77.5647 },
  rajajinagar: { lat: 12.9915, lng: 77.5545 },
  basavanagudi: { lat: 12.9422, lng: 77.5731 },
  yeshwanthpur: { lat: 13.0284, lng: 77.5546 },
  "kr-puram": { lat: 13.0079, lng: 77.6957 },
  banashankari: { lat: 12.9250, lng: 77.5468 },
};

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/**
 * Returns the locality_id whose centroid is closest to (lat, lng), or null
 * if the nearest is farther than `maxKm`.
 */
export function nearestLocality(lat: number, lng: number, maxKm = 5): string | null {
  let best: { id: string; d: number } | null = null;
  for (const [id, c] of Object.entries(LOCALITY_CENTROIDS)) {
    const d = haversineKm({ lat, lng }, c);
    if (!best || d < best.d) best = { id, d };
  }
  if (!best || best.d > maxKm) return null;
  return best.id;
}

/** Also try to match by textual name if lat/lng are missing. */
export function localityByName(monitorName: string): string | null {
  const lower = monitorName.toLowerCase();
  for (const loc of LOCALITIES) {
    if (lower.includes(loc.canonical.toLowerCase())) return loc.id;
    for (const a of loc.aliases) {
      if (lower.includes(a.toLowerCase())) return loc.id;
    }
  }
  return null;
}

export function normalizeAqiRow(row: RawAqiRow): NormalizedReading | null {
  const pickStr = (...keys: string[]): string | null => {
    for (const k of keys) {
      const v = row[k];
      if (typeof v === "string" && v.trim()) return v.trim();
      if (typeof v === "number") return String(v);
    }
    return null;
  };
  const pickNum = (...keys: string[]): number | null => {
    for (const k of keys) {
      const v = row[k];
      if (typeof v === "number" && Number.isFinite(v)) return v;
      if (typeof v === "string") {
        const n = Number(v);
        if (Number.isFinite(n)) return n;
      }
    }
    return null;
  };

  const monitor_id =
    pickStr("monitor_id", "id", "sensor_id", "device_id", "monitor", "station_id") ??
    pickStr("name", "monitor_name", "location");
  const monitor_name =
    pickStr("monitor_name", "name", "location", "monitor", "station_name", "station") ??
    monitor_id;
  const aqi = pickNum("aqi", "AQI", "aqi_value", "current_aqi");
  const pm25 = pickNum("pm25", "pm2_5", "pm2.5", "PM25", "PM2.5");
  const pm10 = pickNum("pm10", "PM10");
  const lat = pickNum("lat", "latitude");
  const lng = pickNum("lng", "lon", "longitude", "long");
  const reading_at =
    pickStr("reading_at", "timestamp", "time", "last_reading", "updated_at") ??
    new Date().toISOString();

  if (!monitor_id || aqi === null || !monitor_name) return null;

  return {
    monitor_id,
    monitor_name,
    lat,
    lng,
    aqi: Math.round(aqi),
    pm25,
    pm10,
    reading_at: normalizeDate(reading_at),
  };
}

function normalizeDate(input: string): string {
  const d = new Date(input);
  if (!Number.isNaN(d.getTime())) return d.toISOString();
  return new Date().toISOString();
}

export type AqiIngestSummary = {
  collector_id: string;
  source: string;
  received: number;
  new_readings: number;
  matched_localities: number;
  skipped: number;
};

export function ingestAqiRows(
  collectorId: string,
  source: string,
  rows: unknown[],
): AqiIngestSummary {
  const db = getDb();
  const insert = db.prepare(
    `INSERT OR IGNORE INTO aqi_readings
       (collector_id, monitor_id, monitor_name, locality_id, lat, lng, aqi, pm25, pm10, reading_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  let newReadings = 0;
  let matched = 0;
  let skipped = 0;

  tx(() => {
    for (const raw of rows) {
      if (!raw || typeof raw !== "object") {
        skipped++;
        continue;
      }
      const n = normalizeAqiRow(raw as RawAqiRow);
      if (!n) {
        skipped++;
        continue;
      }

      let localityId: string | null = null;
      if (n.lat !== null && n.lng !== null) localityId = nearestLocality(n.lat, n.lng);
      if (!localityId) localityId = localityByName(n.monitor_name);
      if (localityId) matched++;

      const info = insert.run(
        collectorId,
        n.monitor_id,
        n.monitor_name,
        localityId,
        n.lat,
        n.lng,
        n.aqi,
        n.pm25,
        n.pm10,
        n.reading_at,
      );
      if (Number(info.changes) > 0) newReadings++;
    }
  });

  recordRun(collectorId, source, rows.length);

  return {
    collector_id: collectorId,
    source,
    received: rows.length,
    new_readings: newReadings,
    matched_localities: matched,
    skipped,
  };
}

export type LatestAqiForLocality = {
  locality_id: string;
  aqi: number;
  monitor_name: string;
  reading_at: string;
  pm25: number | null;
};

/**
 * Latest reading per locality. If a locality has multiple monitors, we take
 * the most recent one (users care about "current AQI here", not aggregates).
 */
export function getLatestAqiByLocality(): Map<string, LatestAqiForLocality> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT locality_id, aqi, monitor_name, reading_at, pm25
         FROM aqi_readings
        WHERE locality_id IS NOT NULL
        ORDER BY reading_at DESC`,
    )
    .all() as Array<{
      locality_id: string;
      aqi: number;
      monitor_name: string;
      reading_at: string;
      pm25: number | null;
    }>;

  const out = new Map<string, LatestAqiForLocality>();
  for (const r of rows) {
    if (out.has(r.locality_id)) continue;
    out.set(r.locality_id, r);
  }
  return out;
}

export function aqiBand(aqi: number): {
  band: "good" | "moderate" | "poor" | "unhealthy" | "severe" | "hazardous";
  label: string;
} {
  if (aqi <= 50) return { band: "good", label: "Good" };
  if (aqi <= 100) return { band: "moderate", label: "Moderate" };
  if (aqi <= 200) return { band: "poor", label: "Poor" };
  if (aqi <= 300) return { band: "unhealthy", label: "Unhealthy" };
  if (aqi <= 400) return { band: "severe", label: "Severe" };
  return { band: "hazardous", label: "Hazardous" };
}
