import { getDb } from "@/lib/db";
import { getLocalityById, LOCALITIES } from "@/lib/localities";
import { getLatestAqiByLocality, aqiBand, type LatestAqiForLocality } from "@/lib/scraping/aqi";
import { nearestMetroForLocality, type NearestMetro } from "@/lib/metro";
import { amenitiesForLocality, type AmenitySummary } from "@/lib/amenities";
import { decayWeight } from "./decay";
import { computeRate, computeRawRate, MIN_MENTIONS, rateToScore } from "./normalize";

export type PillarCategory = "flood" | "safety" | "air" | "water";
export const PILLAR_CATEGORIES: PillarCategory[] = ["flood", "safety", "air", "water"];

export type Citation = {
  article_id: string;
  title: string;
  url: string;
  source: string;
  published_at: string;
  snippet: string | null;
  weight: number;
};

export type PillarScore = {
  category: PillarCategory;
  score: number | null;
  /** Raw share of city mentions (weighted). Density signal — can be noisy at low N. */
  raw_rate: number;
  /** Bayesian-shrunk share of city mentions used to actually compute the score. */
  shrunk_rate: number;
  mention_count: number;
  weighted_mentions: number;
  /** How many distinct news sources contributed weighted mentions. Higher = more corroborated. */
  source_diversity: number;
  citations: Citation[];
  insufficient_data: boolean;
};

export type LiveAqi = {
  aqi: number;
  band: "good" | "moderate" | "poor" | "unhealthy" | "severe" | "hazardous";
  label: string;
  monitor_name: string;
  reading_at: string;
  pm25: number | null;
};

export type LocalityScore = {
  locality_id: string;
  locality_name: string;
  composite: number | null;
  insufficient_data: boolean;
  pillars: Record<PillarCategory, PillarScore>;
  live_aqi: LiveAqi | null;
  nearest_metro: NearestMetro | null;
  amenities: AmenitySummary | null;
  city_totals: {
    flood_weighted: number;
    safety_weighted: number;
    air_weighted: number;
    water_weighted: number;
    flood_articles: number;
    safety_articles: number;
    air_articles: number;
    water_articles: number;
  };
  computed_at: string;
};

type Row = {
  article_id: string;
  category: PillarCategory | "other";
  snippet: string | null;
  title: string;
  url: string;
  source: string;
  published_at: string;
};

const PILLAR_LIST_SQL = "'flood','safety','air','water'";

export function computeLocalityScore(localityId: string): LocalityScore | null {
  const locality = getLocalityById(localityId);
  if (!locality) return null;

  const db = getDb();

  const localityRows = db
    .prepare(
      `SELECT m.article_id, m.category, m.snippet,
              a.title, a.url, a.source, a.published_at
         FROM mentions m
         JOIN articles a ON a.id = m.article_id
        WHERE m.locality_id = ?
          AND m.category IN (${PILLAR_LIST_SQL})`,
    )
    .all(localityId) as Row[];

  const cityTotalsRow = db
    .prepare(
      `SELECT category, COUNT(DISTINCT article_id) AS n,
              GROUP_CONCAT(article_id) AS ids
         FROM mentions
        WHERE category IN (${PILLAR_LIST_SQL})
        GROUP BY category`,
    )
    .all() as { category: PillarCategory; n: number; ids: string }[];

  const cityArticlesByCat: Record<PillarCategory, Set<string>> = {
    flood: new Set(),
    safety: new Set(),
    air: new Set(),
    water: new Set(),
  };
  for (const r of cityTotalsRow) {
    cityArticlesByCat[r.category] = new Set(r.ids.split(","));
  }

  const now = new Date();
  const articleWeights = new Map<string, number>();
  const allArticles = db
    .prepare(`SELECT id, published_at FROM articles`)
    .all() as { id: string; published_at: string }[];
  for (const a of allArticles) {
    articleWeights.set(a.id, decayWeight(a.published_at, now));
  }

  function pillar(category: PillarCategory): PillarScore {
    const own = localityRows.filter((r) => r.category === category);
    const uniqueArticles = new Map<string, Row>();
    for (const r of own) {
      if (!uniqueArticles.has(r.article_id)) uniqueArticles.set(r.article_id, r);
    }
    const weighted = Array.from(uniqueArticles.values()).reduce(
      (sum, r) => sum + (articleWeights.get(r.article_id) ?? 0),
      0,
    );
    const cityWeighted = Array.from(cityArticlesByCat[category]).reduce(
      (sum, id) => sum + (articleWeights.get(id) ?? 0),
      0,
    );

    const citations: Citation[] = Array.from(uniqueArticles.values())
      .map((r) => ({
        article_id: r.article_id,
        title: r.title,
        url: r.url,
        source: r.source,
        published_at: r.published_at,
        snippet: r.snippet,
        weight: articleWeights.get(r.article_id) ?? 0,
      }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 5);

    // Bayesian-shrunk share is what actually feeds the score (fixes the
    // sparse-corpus-exaggerates problem). Raw share is retained for
    // transparency on the detail page.
    const shrunkRate = computeRate(weighted, cityWeighted);
    const rawRate = computeRawRate(weighted, cityWeighted);
    const sourceDiversity = new Set(
      Array.from(uniqueArticles.values()).map((r) => r.source),
    ).size;
    const insufficient = uniqueArticles.size < MIN_MENTIONS;
    return {
      category,
      score: insufficient ? null : rateToScore(shrunkRate),
      raw_rate: rawRate,
      shrunk_rate: shrunkRate,
      mention_count: uniqueArticles.size,
      weighted_mentions: weighted,
      source_diversity: sourceDiversity,
      citations,
      insufficient_data: insufficient,
    };
  }

  const pillars: Record<PillarCategory, PillarScore> = {
    flood: pillar("flood"),
    safety: pillar("safety"),
    air: pillar("air"),
    water: pillar("water"),
  };

  // Weighted average across pillars with sufficient data.
  const weights: Record<PillarCategory, number> = {
    flood: 1.0,
    safety: 1.2,
    air: 0.8,
    water: 1.1,
  };
  let numerator = 0;
  let denominator = 0;
  for (const cat of PILLAR_CATEGORIES) {
    const p = pillars[cat];
    if (p.score !== null) {
      numerator += p.score * weights[cat];
      denominator += weights[cat];
    }
  }
  const composite = denominator > 0 ? Math.round(numerator / denominator) : null;

  const insufficient_data = PILLAR_CATEGORIES.every(
    (cat) => pillars[cat].insufficient_data,
  );

  function cityWeightedSum(cat: PillarCategory): number {
    return Array.from(cityArticlesByCat[cat]).reduce(
      (s, id) => s + (articleWeights.get(id) ?? 0),
      0,
    );
  }

  const aqiMap = getLatestAqiByLocality();
  const rawAqi: LatestAqiForLocality | undefined = aqiMap.get(locality.id);
  const live_aqi: LiveAqi | null = rawAqi
    ? { ...aqiBand(rawAqi.aqi), aqi: rawAqi.aqi, monitor_name: rawAqi.monitor_name, reading_at: rawAqi.reading_at, pm25: rawAqi.pm25 }
    : null;

  const nearest_metro = nearestMetroForLocality(locality.id);
  const amenities = amenitiesForLocality(locality.id);

  return {
    locality_id: locality.id,
    locality_name: locality.canonical,
    composite,
    insufficient_data,
    pillars,
    live_aqi,
    nearest_metro,
    amenities,
    city_totals: {
      flood_weighted: cityWeightedSum("flood"),
      safety_weighted: cityWeightedSum("safety"),
      air_weighted: cityWeightedSum("air"),
      water_weighted: cityWeightedSum("water"),
      flood_articles: cityArticlesByCat.flood.size,
      safety_articles: cityArticlesByCat.safety.size,
      air_articles: cityArticlesByCat.air.size,
      water_articles: cityArticlesByCat.water.size,
    },
    computed_at: now.toISOString(),
  };
}

export function computeAllScores(): LocalityScore[] {
  return LOCALITIES.map((l) => computeLocalityScore(l.id)).filter(
    (s): s is LocalityScore => s !== null,
  );
}
