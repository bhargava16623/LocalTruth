import { describe, it, expect } from "vitest";
import {
  tagLocalities,
  tagLocalitiesDetailed,
  detectContext,
  LOCALITY_CONFIDENCE_FLOOR,
  getLocalityById,
} from "@/lib/localities";

describe("localities · context detection", () => {
  it("detects Bangalore context tokens", () => {
    const ctx = detectContext(
      "the bbmp said storm drains in bengaluru's koramangala are choked.",
    );
    expect(ctx.bangalore).toBe(true);
    expect(ctx.anti).toBe(false);
  });

  it("detects anti-context (other-city) tokens", () => {
    const ctx = detectContext(
      "new delhi police said a woman was harassed near a koramangala-style eatery.",
    );
    expect(ctx.anti).toBe(true);
  });
});

describe("localities · fuzzy tagger", () => {
  it("tags a clean Bangalore-context article", () => {
    const hits = tagLocalities(
      "BBMP said Koramangala storm drains overflowed after Bengaluru rain.",
    );
    const ids = new Set(hits.map((h) => h.locality_id));
    expect(ids.has("koramangala")).toBe(true);
    for (const h of hits) {
      expect(h.confidence ?? 0).toBeGreaterThanOrEqual(
        LOCALITY_CONFIDENCE_FLOOR,
      );
    }
  });

  it("rejects a Delhi-context article mentioning a Bangalore-named locality", () => {
    const hits = tagLocalities(
      "New Delhi police said a robbery took place near a Koramangala-themed eatery in Gurugram.",
    );
    // Under the anti-context penalty this should either drop out entirely
    // or land below the confidence floor for the wrong Koramangala.
    const kora = hits.find((h) => h.locality_id === "koramangala");
    if (kora) {
      expect(kora.confidence ?? 0).toBeLessThan(LOCALITY_CONFIDENCE_FLOOR);
    } else {
      expect(kora).toBeUndefined();
    }
  });

  it("handles a common typo via fuzzy match", () => {
    // "Koramangla" — missing 'a', edit distance 1
    const hits = tagLocalities(
      "BBMP officials visited Koramangla after Bengaluru waterlogging complaints.",
    );
    const ids = new Set(hits.map((h) => h.locality_id));
    expect(ids.has("koramangala")).toBe(true);
    const kora = hits.find((h) => h.locality_id === "koramangala");
    expect(
      kora?.method === "fuzzy" ||
        kora?.method === "exact-canonical" ||
        kora?.method === "exact-alias",
    ).toBe(true);
  });

  it("does not tag when text is unrelated", () => {
    const hits = tagLocalities(
      "The RBI announced a repo rate change today.",
    );
    expect(hits.length).toBe(0);
  });

  it("every tag resolves to a known locality", () => {
    const hits = tagLocalitiesDetailed(
      "Bengaluru: Whitefield, HSR Layout and Bellandur all reported waterlogging.",
    );
    for (const h of hits) {
      expect(getLocalityById(h.locality_id)).toBeDefined();
    }
  });
});
