import fs from "node:fs";
import path from "node:path";

export type AmenityKind = "school" | "hospital" | "market" | "mall";

export type Amenity = {
  id: number;
  kind: AmenityKind;
  name: string | null;
  lat: number;
  lng: number;
  emergency?: boolean;
};

let cached: Amenity[] | null = null;

function loadAmenities(): Amenity[] {
  if (cached) return cached;
  const p = path.join(process.cwd(), "data", "amenities.json");
  if (!fs.existsSync(p)) {
    cached = [];
    return cached;
  }
  try {
    let raw = fs.readFileSync(p, "utf8");
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
    const arr = JSON.parse(raw) as Amenity[];
    cached = Array.isArray(arr) ? arr : [];
  } catch (e) {
    console.error("[amenities] failed to load:", e);
    cached = [];
  }
  return cached;
}

export function getAllAmenities(): Amenity[] {
  return loadAmenities();
}

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Kept in sync with `lib/metro.ts` and `lib/scraping/aqi.ts`. */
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

export const AMENITY_RADIUS_KM: Record<AmenityKind, number> = {
  school: 2,
  hospital: 3,
  market: 1.5,
  mall: 3,
};

export type NearestAmenity = {
  name: string;
  distance_km: number;
  emergency?: boolean;
};

export type AmenitySummary = {
  schools: { count_within: number; nearest: NearestAmenity | null };
  hospitals: {
    count_within: number;
    emergency_count: number;
    nearest: NearestAmenity | null;
  };
  markets: { count_within: number; nearest: NearestAmenity | null };
  malls: { count_within: number; nearest: NearestAmenity | null };
  /** 0-100 overall "amenity access" score, normalized against Bangalore
   *  median. Higher = better access. */
  score: number;
};

function nearestNamed(
  from: { lat: number; lng: number },
  items: Amenity[],
): NearestAmenity | null {
  let best: { a: Amenity; d: number } | null = null;
  for (const a of items) {
    if (!a.name) continue;
    const d = haversineKm(from, { lat: a.lat, lng: a.lng });
    if (!best || d < best.d) best = { a, d };
  }
  if (!best) return null;
  return {
    name: best.a.name!,
    distance_km: Math.round(best.d * 10) / 10,
    emergency: best.a.emergency,
  };
}

/**
 * City-wide reference counts per locality, precomputed from the initial
 * `data/amenities.json` snapshot to avoid recomputing on every request.
 */
const CITY_MEDIAN: Record<AmenityKind, number> = {
  school: 25,
  hospital: 30,
  market: 12,
  mall: 4,
};

function computeScore(summary: Omit<AmenitySummary, "score">): number {
  const s = Math.min(1, summary.schools.count_within / CITY_MEDIAN.school) * 25;
  const h =
    Math.min(1, summary.hospitals.count_within / CITY_MEDIAN.hospital) * 25;
  const m = Math.min(1, summary.markets.count_within / CITY_MEDIAN.market) * 25;
  const l = Math.min(1, summary.malls.count_within / CITY_MEDIAN.mall) * 25;
  return Math.round(s + h + m + l);
}

export function amenitiesForLocality(
  localityId: string,
): AmenitySummary | null {
  const c = LOCALITY_CENTROIDS[localityId];
  if (!c) return null;
  const all = loadAmenities();
  if (all.length === 0) return null;

  const byKind: Record<AmenityKind, Amenity[]> = {
    school: [],
    hospital: [],
    market: [],
    mall: [],
  };
  for (const a of all) byKind[a.kind].push(a);

  function within(kind: AmenityKind): Amenity[] {
    const r = AMENITY_RADIUS_KM[kind];
    return byKind[kind].filter(
      (a) => haversineKm(c, { lat: a.lat, lng: a.lng }) <= r,
    );
  }

  const schoolsIn = within("school");
  const hospitalsIn = within("hospital");
  const marketsIn = within("market");
  const mallsIn = within("mall");

  const partial: Omit<AmenitySummary, "score"> = {
    schools: {
      count_within: schoolsIn.length,
      nearest: nearestNamed(c, byKind.school),
    },
    hospitals: {
      count_within: hospitalsIn.length,
      emergency_count: hospitalsIn.filter((h) => h.emergency).length,
      nearest: nearestNamed(c, byKind.hospital),
    },
    markets: {
      count_within: marketsIn.length,
      nearest: nearestNamed(c, byKind.market),
    },
    malls: {
      count_within: mallsIn.length,
      nearest: nearestNamed(c, byKind.mall),
    },
  };

  return { ...partial, score: computeScore(partial) };
}
