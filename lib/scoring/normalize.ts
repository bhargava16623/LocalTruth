export const MIN_MENTIONS = 2;

/** Number of tracked localities. Used as the Bayesian prior's expected share. */
export const N_LOCALITIES = 20;

/**
 * Beta(α, β) prior parameters for share-of-city shrinkage.
 *
 * α is the pseudocount for this locality; β is the pseudocount for the
 * rest of the city. β = 2 · (N_LOCALITIES - 1) makes the prior expected
 * share exactly 1 / N_LOCALITIES.
 *
 * Effect: when the city corpus is small, a locality's raw share
 * (e.g. 5 of 8 → 62%) is dominated by noise. Shrinkage pulls the
 * estimate toward the neutral share with strength α + β. For 5 of 8
 * this yields (5 + 2) / (8 + 40) ≈ 14.6%.
 */
export const PRIOR_ALPHA = 2;
export const PRIOR_BETA = 2 * (N_LOCALITIES - 1);

/**
 * Maps a locality-mention rate to a 0-100 score where higher = safer.
 *
 * Uses a saturating curve rather than a linear percentage so that a
 * locality carrying 15% of a city's flood mentions doesn't collapse to
 * a score of 15.
 *
 * At the neutral share (1 / N_LOCALITIES) the score is ~55. At `worrying`
 * (default 10%) it is ~30. Beyond that the score decays toward 0.
 */
export function rateToScore(rate: number, worrying = 0.1): number {
  if (rate <= 0) return 100;
  const s = 100 * (1 - Math.tanh(rate / worrying));
  return Math.max(0, Math.min(100, Math.round(s)));
}

/**
 * Bayesian-shrunk share of city mentions.
 *
 * Returns the Beta posterior mean:
 *   (locality_weighted + α) / (city_total_weighted + α + β)
 *
 * Converges to the raw share for large samples, stays near the neutral
 * share (1 / N_LOCALITIES) for small samples.
 */
export function computeRate(
  weightedLocality: number,
  weightedCityTotal: number,
): number {
  if (weightedCityTotal <= 0) return 0;
  return (
    (weightedLocality + PRIOR_ALPHA) /
    (weightedCityTotal + PRIOR_ALPHA + PRIOR_BETA)
  );
}

/** Raw (unshrunk) share — exported so the UI can show both values side by side. */
export function computeRawRate(
  weightedLocality: number,
  weightedCityTotal: number,
): number {
  if (weightedCityTotal <= 0) return 0;
  return weightedLocality / weightedCityTotal;
}
