import { describe, it, expect } from "vitest";
import {
  classify,
  classifyGated,
  categorize,
  CONFIDENCE_FLOOR,
} from "@/lib/categorize";

describe("classifier · severity tiers + headline boost", () => {
  it("routes a clear flood article to flood", () => {
    const res = classify(
      "Whitefield roads submerged as heavy rain floods low-lying areas",
      "Heavy rainfall waterlogged multiple Whitefield stretches. Storm drains overflowed and traffic stalled for hours.",
    );
    expect(res.category).toBe("flood");
    expect(res.confidence).toBeGreaterThan(0.15);
  });

  it("routes a women's-safety article to safety", () => {
    const res = classify(
      "Woman molested near Koramangala metro station",
      "Police registered a case after a woman reported being molested outside Koramangala metro late Friday.",
    );
    expect(res.category).toBe("safety");
  });

  it("routes an AQI article to air", () => {
    const res = classify(
      "Bengaluru AQI touches 320 as smog blankets Bellandur",
      "Air quality plunged into the unhealthy band, with PM2.5 crossing 180 µg/m³. Residents complained of respiratory issues.",
    );
    expect(res.category).toBe("air");
  });

  it("routes a Cauvery shortage article to water", () => {
    const res = classify(
      "Cauvery water supply cut for three days in HSR Layout",
      "BWSSB announced a scheduled maintenance outage affecting Cauvery water supply. Residents advised to store water and rely on borewells.",
    );
    expect(res.category).toBe("water");
  });

  it("weighs headline matches roughly 2× vs body-only matches", () => {
    const inTitle = classify(
      "Murder investigation opens in Indiranagar",
      "Police did not release further details today.",
    );
    const inBody = classify(
      "Indiranagar sees another neighbourhood dispute",
      "Police did not release further details today about the ongoing murder investigation.",
    );
    expect(inTitle.category).toBe("safety");
    expect(inBody.category).toBe("safety");
    expect(inTitle.per_category.safety.score).toBeGreaterThan(
      inBody.per_category.safety.score,
    );
  });

  it("zero-weights negated keywords", () => {
    const denied = classify(
      "Police deny reports of murder in Whitefield",
      "Officers refuted the claims. No violent incident took place.",
    );
    // With negation on the tier-1 term, the score should not be enough to
    // classify as safety.
    expect(denied.category).not.toBe("safety");
  });

  it("classifyGated returns 'other' below the confidence floor", () => {
    const gated = classifyGated(
      "New coffee shop opens on 12th Main",
      "A boutique cafe has opened in Indiranagar. It serves single-origin coffee.",
    );
    expect(gated.category).toBe("other");
    expect(gated.confidence).toBeLessThan(CONFIDENCE_FLOOR + 0.5);
  });

  it("categorize() legacy wrapper still works", () => {
    const res = categorize("Rape reported near Bellandur Junction.");
    expect(res.category).toBe("safety");
    expect(res.matched.length).toBeGreaterThan(0);
  });

  it("returns 'other' for empty input", () => {
    expect(classify("", "").category).toBe("other");
    expect(classify("", "").confidence).toBe(0);
  });
});
