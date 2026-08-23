import localitiesJson from "@/data/localities.json";

export type Locality = {
  id: string;
  canonical: string;
  aliases: string[];
};

export type LocalitiesFile = {
  city: string;
  localities: Locality[];
};

const data = localitiesJson as LocalitiesFile;

export const CITY = data.city;
export const LOCALITIES: Locality[] = data.localities;

const idIndex = new Map<string, Locality>(LOCALITIES.map((l) => [l.id, l]));

export function getLocalityById(id: string): Locality | undefined {
  return idIndex.get(id);
}

export function findLocalitiesByQuery(q: string): Locality[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return LOCALITIES.slice(0, 10);
  return LOCALITIES.filter((l) => {
    const hay = [l.canonical, ...l.aliases].join(" | ").toLowerCase();
    return hay.includes(needle);
  }).slice(0, 10);
}

/**
 * Bangalore-context detection.
 *
 * Locality names are reused across Indian cities; before accepting a
 * locality match the tagger checks whether the surrounding article is
 * about Bangalore. Presence of any Bangalore-context token keeps the
 * confidence flat; presence of an anti-context token (another metro
 * name) without any Bangalore token subtracts 0.5.
 */

const BLR_CONTEXT_TOKENS = [
  "bangalore",
  "bengaluru",
  "karnataka",
  "namma metro",
  "bbmp",
  "bwssb",
  "bmrcl",
  "ksndmc",
  "kempegowda",
  "vidhana soudha",
  "bommai",
  "siddaramaiah",
  "bengaluru urban",
  "bengaluru rural",
];

const ANTI_CONTEXT_TOKENS = [
  "new delhi",
  "delhi ncr",
  "mumbai",
  "kolkata",
  "chennai",
  "hyderabad",
  "pune",
  "ahmedabad",
  "gurugram",
  "gurgaon",
  "noida",
];

export type ContextSignal = {
  bangalore: boolean;
  bangalore_matches: string[];
  anti: boolean;
  anti_matches: string[];
};

export function detectContext(text: string): ContextSignal {
  const lower = text.toLowerCase();
  const bangalore_matches = BLR_CONTEXT_TOKENS.filter((t) => lower.includes(t));
  const anti_matches = ANTI_CONTEXT_TOKENS.filter((t) => lower.includes(t));
  return {
    bangalore: bangalore_matches.length > 0,
    bangalore_matches,
    anti: anti_matches.length > 0,
    anti_matches,
  };
}

/** Bounded Damerau-Levenshtein distance; returns cap+1 if the distance exceeds `cap`. */
function editDistance(a: string, b: string, cap = 2): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > cap) return cap + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        curr[j - 1] + 1, // insertion
        prev[j] + 1, // deletion
        prev[j - 1] + cost, // substitution
      );
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > cap) return cap + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function isBoundary(text: string, i: number, len: number): boolean {
  const before = i === 0 ? " " : text[i - 1];
  const after = i + len >= text.length ? " " : text[i + len];
  return !/[a-z0-9]/i.test(before) && !/[a-z0-9]/i.test(after);
}

export type LocalityHit = {
  locality_id: string;
  match: string; // the text as it appeared (possibly misspelled)
  canonical_match: string; // the alias/canonical it matched
  index: number;
  method: "exact-canonical" | "exact-alias" | "fuzzy";
  edit_distance: number;
  confidence: number; // 0..1
};

/** Confidence floor at which a locality tag is kept. */
export const LOCALITY_CONFIDENCE_FLOOR = 0.6;

type FuzzyCandidate = {
  locality: Locality;
  phrase: string;
  isCanonical: boolean;
};

const FUZZY_CANDIDATES: FuzzyCandidate[] = (() => {
  const out: FuzzyCandidate[] = [];
  for (const l of LOCALITIES) {
    const canon = l.canonical.toLowerCase();
    if (!/\s|-/.test(canon) && canon.length >= 6) {
      out.push({ locality: l, phrase: canon, isCanonical: true });
    }
    for (const a of l.aliases) {
      const w = a.toLowerCase();
      if (!/\s|-/.test(w) && w.length >= 6) {
        out.push({ locality: l, phrase: w, isCanonical: false });
      }
    }
  }
  return out;
})();

function tokenize(
  lower: string,
): { word: string; index: number }[] {
  const tokens: { word: string; index: number }[] = [];
  const re = /[a-z][a-z0-9]{3,}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(lower)) !== null) {
    tokens.push({ word: m[0], index: m.index });
  }
  return tokens;
}

/**
 * Tags Bangalore localities in text with fuzzy matching, word-boundary
 * respect, and article-level context weighting.
 *
 * Base confidence:
 *   1.0  exact match on canonical
 *   0.9  exact match on alias
 *   0.7  fuzzy match (edit distance 1)
 *   0.5  fuzzy match (edit distance 2)
 *
 * Article-level adjustment:
 *   +0.0  Bangalore-context token present
 *   -0.3  no context signal either way
 *   -0.5  anti-context token present and no Bangalore token
 *
 * Matches below `LOCALITY_CONFIDENCE_FLOOR` are dropped.
 */
export function tagLocalities(text: string): {
  locality_id: string;
  match: string;
  index: number;
  confidence?: number;
  method?: LocalityHit["method"];
}[] {
  return tagLocalitiesDetailed(text).map(
    ({ locality_id, match, index, confidence, method }) => ({
      locality_id,
      match,
      index,
      confidence,
      method,
    }),
  );
}

export function tagLocalitiesDetailed(text: string): LocalityHit[] {
  const lower = text.toLowerCase();
  const ctx = detectContext(lower);

  // Article-level context adjustment.
  const contextDelta = ctx.bangalore ? 0 : ctx.anti ? -0.5 : -0.3;

  const hits: LocalityHit[] = [];

  // Pass 1 — exact phrase matches on canonical + aliases.
  for (const l of LOCALITIES) {
    const candidates: Array<{ phrase: string; isCanonical: boolean }> = [
      { phrase: l.canonical, isCanonical: true },
      ...l.aliases.map((a) => ({ phrase: a, isCanonical: false })),
    ];
    for (const c of candidates) {
      const needle = c.phrase.toLowerCase();
      let from = 0;
      while (from < lower.length) {
        const i = lower.indexOf(needle, from);
        if (i === -1) break;
        if (isBoundary(lower, i, needle.length)) {
          const base = c.isCanonical ? 1.0 : 0.9;
          hits.push({
            locality_id: l.id,
            match: text.slice(i, i + needle.length),
            canonical_match: c.phrase,
            index: i,
            method: c.isCanonical ? "exact-canonical" : "exact-alias",
            edit_distance: 0,
            confidence: Math.max(0, Math.min(1, base + contextDelta)),
          });
        }
        from = i + needle.length;
      }
    }
  }

  // Pass 2 — fuzzy match on single-word candidates against tokenized article
  // words. Skip a token that already had an exact hit at its index.
  const exactIndexes = new Set(hits.map((h) => h.index));
  const tokens = tokenize(lower);
  for (const tok of tokens) {
    if (exactIndexes.has(tok.index)) continue;
    for (const cand of FUZZY_CANDIDATES) {
      if (Math.abs(tok.word.length - cand.phrase.length) > 2) continue;
      if (tok.word[0] !== cand.phrase[0]) continue; // cheap first-letter gate
      const d = editDistance(tok.word, cand.phrase, 2);
      if (d === 0 || d > 2) continue; // 0 caught by pass 1
      const base = d === 1 ? 0.7 : 0.5;
      hits.push({
        locality_id: cand.locality.id,
        match: text.slice(tok.index, tok.index + tok.word.length),
        canonical_match: cand.phrase,
        index: tok.index,
        method: "fuzzy",
        edit_distance: d,
        confidence: Math.max(0, Math.min(1, base + contextDelta)),
      });
    }
  }

  // Dedupe overlapping ranges, keeping the highest-confidence hit at each spot.
  hits.sort(
    (a, b) => a.index - b.index || b.confidence - a.confidence,
  );
  const kept: LocalityHit[] = [];
  for (const h of hits) {
    if (h.confidence < LOCALITY_CONFIDENCE_FLOOR) continue;
    const overlaps = kept.some(
      (k) =>
        h.index < k.index + k.match.length &&
        k.index < h.index + h.match.length,
    );
    if (overlaps) continue;
    // Dedupe (locality, index) to avoid the same string matching canonical
    // and multiple aliases.
    const dupSpot = kept.some(
      (k) => k.locality_id === h.locality_id && Math.abs(k.index - h.index) < 3,
    );
    if (dupSpot) continue;
    kept.push(h);
  }
  return kept;
}
