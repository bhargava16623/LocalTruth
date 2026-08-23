import { describe, it, expect } from "vitest";
import {
  computeRate,
  computeRawRate,
  rateToScore,
  N_LOCALITIES,
  PRIOR_ALPHA,
  PRIOR_BETA,
} from "@/lib/scoring/normalize";

describe("normalize · Bayesian shrinkage", () => {
  it("prior expected share equals 1/N_LOCALITIES", () => {
    const priorExpected = PRIOR_ALPHA / (PRIOR_ALPHA + PRIOR_BETA);
    expect(priorExpected).toBeCloseTo(1 / N_LOCALITIES, 6);
  });

  it("computeRate on zero city total returns 0", () => {
    expect(computeRate(0, 0)).toBe(0);
    expect(computeRate(5, 0)).toBe(0);
  });

  it("shrinks sparse-corpus shares toward the neutral prior", () => {
    // 5 of 8 raw = 62.5% share. Shrunk = (5+2)/(8+38+2) = 7/48 = 14.58%
    const raw = computeRawRate(5, 8);
    const shrunk = computeRate(5, 8);
    expect(raw).toBeCloseTo(0.625, 3);
    expect(shrunk).toBeCloseTo(7 / 48, 3);
    expect(shrunk).toBeLessThan(raw);
  });

  it("converges to raw share as evidence grows", () => {
    // With 500 of 1000, prior barely moves the needle.
    const raw = computeRawRate(500, 1000);
    const shrunk = computeRate(500, 1000);
    expect(raw).toBe(0.5);
    expect(shrunk).toBeGreaterThan(0.48);
    expect(shrunk).toBeLessThan(0.52);
  });

  it("shrinks toward neutral, not toward zero", () => {
    // Zero locality mentions in an 8-article city corpus.
    // Raw is 0; shrunk should be close to prior mean (5%), not 0.
    const raw = computeRawRate(0, 8);
    const shrunk = computeRate(0, 8);
    expect(raw).toBe(0);
    // (0 + 2) / (8 + 40) = 2/48 ≈ 4.17%
    expect(shrunk).toBeCloseTo(2 / 48, 3);
  });

  it("rateToScore is monotonic decreasing in rate", () => {
    const scores = [0, 0.01, 0.05, 0.1, 0.2, 0.5].map((r) => rateToScore(r));
    for (let i = 1; i < scores.length; i++) {
      expect(scores[i]).toBeLessThanOrEqual(scores[i - 1]);
    }
  });

  it("rateToScore(0) = 100 and rateToScore(large) → 0", () => {
    expect(rateToScore(0)).toBe(100);
    expect(rateToScore(1)).toBe(0);
  });
});
