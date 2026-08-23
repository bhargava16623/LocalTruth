import fs from "node:fs";
import path from "node:path";

export type MetroStation = {
  id: number;
  name: string;
  lat: number;
  lng: number;
  line?: string | null;
  network?: string | null;
};

let cached: MetroStation[] | null = null;

function loadStations(): MetroStation[] {
  if (cached) return cached;
  const p = path.join(process.cwd(), "data", "metro-stations.json");
  if (!fs.existsSync(p)) {
    cached = [];
    return cached;
  }
  try {
    let raw = fs.readFileSync(p, "utf8");
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
    const arr = JSON.parse(raw) as MetroStation[];
    cached = Array.isArray(arr) ? arr : [];
  } catch (e) {
    console.error("[metro] failed to load stations:", e);
    cached = [];
  }
  return cached;
}

export function getAllStations(): MetroStation[] {
  return loadStations();
}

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

export type NearestMetro = {
  station_name: string;
  distance_km: number;
  lat: number;
  lng: number;
};

export function nearestMetroTo(lat: number, lng: number): NearestMetro | null {
  const stations = loadStations();
  if (stations.length === 0) return null;
  let best: { s: MetroStation; d: number } | null = null;
  for (const s of stations) {
    const d = haversineKm({ lat, lng }, { lat: s.lat, lng: s.lng });
    if (!best || d < best.d) best = { s, d };
  }
  if (!best) return null;
  return {
    station_name: best.s.name,
    distance_km: Math.round(best.d * 10) / 10,
    lat: best.s.lat,
    lng: best.s.lng,
  };
}

/**
 * Same locality centroids we use in aqi.ts — kept in sync there.
 * Duplicated locally so metro.ts stays independent of the AQI module.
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

export function nearestMetroForLocality(localityId: string): NearestMetro | null {
  const c = LOCALITY_CENTROIDS[localityId];
  if (!c) return null;
  return nearestMetroTo(c.lat, c.lng);
}
