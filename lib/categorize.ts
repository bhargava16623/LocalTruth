/**
 * Severity-weighted keyword classifier for locality-tagged articles.
 *
 * Each candidate category is scored by:
 *   1. Severity tier — tier-1 counts 3x, tier-2 2x, tier-3 1x.
 *   2. Headline boost — matches inside the article title count 2x.
 *   3. Negation gate — keywords preceded within 30 characters by a
 *      negation token ("no", "not", "denied", "refute", ...) are
 *      zero-weighted.
 *   4. Confidence = 1 - (runner_up_score / top_score), clamped to [0, 1].
 *      Consumers can gate on this to reject weakly classified articles.
 */

export type Category = "flood" | "safety" | "air" | "water" | "other";
export type PillarCategory = Exclude<Category, "other">;

type Tier = 1 | 2 | 3;
const TIER_WEIGHT: Record<Tier, number> = { 1: 3, 2: 2, 3: 1 };
const TITLE_BOOST = 2;

type Kw = { phrase: string; tier: Tier };

const SAFETY: Kw[] = [
  { phrase: "murder", tier: 1 },
  { phrase: "murdered", tier: 1 },
  { phrase: "killed", tier: 1 },
  { phrase: "raped", tier: 1 },
  { phrase: "rape", tier: 1 },
  { phrase: "acid attack", tier: 1 },
  { phrase: "abduct", tier: 1 },
  { phrase: "kidnap", tier: 1 },
  { phrase: "stabbed", tier: 1 },
  { phrase: "molest", tier: 2 },
  { phrase: "molestation", tier: 2 },
  { phrase: "assault", tier: 2 },
  { phrase: "assaulted", tier: 2 },
  { phrase: "attacked", tier: 2 },
  { phrase: "attack", tier: 2 },
  { phrase: "mugged", tier: 2 },
  { phrase: "robbery", tier: 2 },
  { phrase: "sexual harass", tier: 2 },
  { phrase: "domestic violence", tier: 2 },
  { phrase: "harass", tier: 3 },
  { phrase: "stalk", tier: 3 },
  { phrase: "eve-teas", tier: 3 },
  { phrase: "chain snatch", tier: 3 },
  { phrase: "chain-snatch", tier: 3 },
  { phrase: "snatching", tier: 3 },
  { phrase: "police case", tier: 3 },
  { phrase: "fir registered", tier: 3 },
  { phrase: "women safety", tier: 3 },
  { phrase: "women's safety", tier: 3 },
  { phrase: "unsafe", tier: 3 },
];

const FLOOD: Kw[] = [
  { phrase: "drown", tier: 1 },
  { phrase: "drowned", tier: 1 },
  { phrase: "evacuated", tier: 1 },
  { phrase: "flash flood", tier: 1 },
  { phrase: "monsoon havoc", tier: 1 },
  { phrase: "rain havoc", tier: 1 },
  { phrase: "flooded", tier: 2 },
  { phrase: "flooding", tier: 2 },
  { phrase: "waterlog", tier: 2 },
  { phrase: "water-log", tier: 2 },
  { phrase: "inundat", tier: 2 },
  { phrase: "submerg", tier: 2 },
  { phrase: "knee-deep", tier: 2 },
  { phrase: "torrential rain", tier: 2 },
  { phrase: "lake overflow", tier: 2 },
  { phrase: "sewage overflow", tier: 2 },
  { phrase: "flood", tier: 3 },
  { phrase: "overflow", tier: 3 },
  { phrase: "storm water", tier: 3 },
  { phrase: "stormwater", tier: 3 },
  { phrase: "drain overflow", tier: 3 },
  { phrase: "heavy rain", tier: 3 },
];

const WATER: Kw[] = [
  { phrase: "water crisis", tier: 1 },
  { phrase: "no water", tier: 1 },
  { phrase: "dry taps", tier: 1 },
  { phrase: "water contamination", tier: 1 },
  { phrase: "sewage in water", tier: 1 },
  { phrase: "water shortage", tier: 2 },
  { phrase: "water cut", tier: 2 },
  { phrase: "water supply cut", tier: 2 },
  { phrase: "water rationing", tier: 2 },
  { phrase: "borewell dry", tier: 2 },
  { phrase: "borewells dry", tier: 2 },
  { phrase: "borewell running dry", tier: 2 },
  { phrase: "tanker mafia", tier: 2 },
  { phrase: "water pipeline burst", tier: 2 },
  { phrase: "water tanker", tier: 3 },
  { phrase: "tanker prices", tier: 3 },
  { phrase: "bwssb", tier: 3 },
  { phrase: "cauvery water", tier: 3 },
  { phrase: "cauvery supply", tier: 3 },
  { phrase: "groundwater depletion", tier: 3 },
  { phrase: "water table", tier: 3 },
  { phrase: "supply disruption", tier: 3 },
  { phrase: "water bill", tier: 3 },
  { phrase: "water quality", tier: 3 },
];

const AIR: Kw[] = [
  { phrase: "hazardous air", tier: 1 },
  { phrase: "toxic air", tier: 1 },
  { phrase: "respiratory illness", tier: 1 },
  { phrase: "asthma spike", tier: 1 },
  { phrase: "aqi", tier: 2 },
  { phrase: "air quality", tier: 2 },
  { phrase: "air pollution", tier: 2 },
  { phrase: "pm2.5", tier: 2 },
  { phrase: "pm 2.5", tier: 2 },
  { phrase: "pm10", tier: 2 },
  { phrase: "pm 10", tier: 2 },
  { phrase: "particulate matter", tier: 2 },
  { phrase: "smog", tier: 2 },
  { phrase: "polluted air", tier: 2 },
  { phrase: "poor air", tier: 2 },
  { phrase: "unhealthy air", tier: 2 },
  { phrase: "haze", tier: 3 },
  { phrase: "vehicular emission", tier: 3 },
  { phrase: "vehicular pollution", tier: 3 },
  { phrase: "smoke pollution", tier: 3 },
  { phrase: "burning waste", tier: 3 },
  { phrase: "garbage burning", tier: 3 },
  { phrase: "construction dust", tier: 3 },
  { phrase: "dust pollution", tier: 3 },
  { phrase: "nitrogen dioxide", tier: 3 },
];

const BANK: Record<PillarCategory, Kw[]> = {
  safety: SAFETY,
  flood: FLOOD,
  water: WATER,
  air: AIR,
};

const TIEBREAK: Record<PillarCategory, number> = {
  safety: 4,
  water: 3,
  flood: 2,
  air: 1,
};

const NEGATIONS =
  /\b(no|not|never|den(?:y|ies|ied|ying)|refute[ds]?|without|absence of|rules? out|ruled out)\b/;

export type Match = {
  keyword: string;
  tier: Tier;
  in_title: boolean;
  negated: boolean;
  contribution: number; // weight actually added (0 if negated)
};

export type CategoryScore = {
  category: PillarCategory;
  score: number;
  match_count: number;
  matches: Match[];
};

export type Classification = {
  category: Category;
  confidence: number; // 0..1
  score: number; // top category's score
  matched: string[]; // flat list for backward-compat
  per_category: Record<PillarCategory, CategoryScore>;
};

function scoreCategory(
  cat: PillarCategory,
  title: string,
  body: string,
): CategoryScore {
  const titleLower = title.toLowerCase();
  const bodyLower = body.toLowerCase();
  const bank = BANK[cat];
  const matches: Match[] = [];
  let score = 0;

  for (const kw of bank) {
    const inTitle = titleLower.includes(kw.phrase);
    const inBody = bodyLower.includes(kw.phrase);
    if (!inTitle && !inBody) continue;

    const source = inTitle ? titleLower : bodyLower;
    const idx = source.indexOf(kw.phrase);
    const preWindow = source.slice(Math.max(0, idx - 30), idx);
    const negated = NEGATIONS.test(preWindow);

    const base = TIER_WEIGHT[kw.tier];
    const boosted = inTitle ? base * TITLE_BOOST : base;
    const contribution = negated ? 0 : boosted;
    score += contribution;

    matches.push({
      keyword: kw.phrase,
      tier: kw.tier,
      in_title: inTitle,
      negated,
      contribution,
    });
  }

  return { category: cat, score, match_count: matches.length, matches };
}

export function classify(title: string, body: string): Classification {
  const per: Record<PillarCategory, CategoryScore> = {
    safety: scoreCategory("safety", title, body),
    flood: scoreCategory("flood", title, body),
    water: scoreCategory("water", title, body),
    air: scoreCategory("air", title, body),
  };
  const ranked = (Object.values(per) as CategoryScore[])
    .slice()
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return TIEBREAK[b.category] - TIEBREAK[a.category];
    });

  const top = ranked[0];
  const runnerUp = ranked[1];

  if (top.score === 0) {
    return {
      category: "other",
      confidence: 0,
      score: 0,
      matched: [],
      per_category: per,
    };
  }

  const confidence = Math.max(0, Math.min(1, 1 - runnerUp.score / top.score));

  const matched = top.matches
    .filter((m) => !m.negated)
    .map((m) => m.keyword);

  return {
    category: top.category,
    confidence,
    score: top.score,
    matched,
    per_category: per,
  };
}

export function categorize(text: string): {
  category: Category;
  matched: string[];
} {
  const c = classify("", text);
  return { category: c.category, matched: c.matched };
}

export const CONFIDENCE_FLOOR = 0.15;

/**
 * Returns the picked category only if it clears the score and confidence
 * floors; otherwise returns "other".
 */
export function classifyGated(
  title: string,
  body: string,
): { category: Category; matched: string[]; confidence: number; score: number } {
  const c = classify(title, body);
  const passed = c.score >= 2 && c.confidence >= CONFIDENCE_FLOOR;
  return {
    category: passed ? c.category : "other",
    matched: c.matched,
    confidence: c.confidence,
    score: c.score,
  };
}

export const KEYWORDS_BY_CATEGORY: Record<PillarCategory, string[]> = {
  safety: SAFETY.map((k) => k.phrase),
  flood: FLOOD.map((k) => k.phrase),
  water: WATER.map((k) => k.phrase),
  air: AIR.map((k) => k.phrase),
};
