export const HALF_LIFE_DAYS = 548;

const LN2 = Math.log(2);

export function ageInDays(publishedAt: string, now: Date = new Date()): number {
  const t = new Date(publishedAt).getTime();
  if (Number.isNaN(t)) return HALF_LIFE_DAYS * 10;
  return Math.max(0, (now.getTime() - t) / (1000 * 60 * 60 * 24));
}

/**
 * Exponential decay with 18-month (548-day) half-life.
 * weight(0d) = 1.0, weight(548d) = 0.5, weight(1096d) = 0.25.
 */
export function decayWeight(publishedAt: string, now?: Date): number {
  const days = ageInDays(publishedAt, now);
  return Math.exp((-LN2 * days) / HALF_LIFE_DAYS);
}
