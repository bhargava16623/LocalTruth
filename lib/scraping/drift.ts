import { getDb, type ScraperHealthRow } from "@/lib/db";

export type DriftVerdict = {
  status: "healthy" | "drift" | "unknown";
  reason: string;
  last_row_count: number;
  baseline_row_count: number;
  drop_pct: number;
};

/**
 * Drift = last run returned <30% of the 30-day baseline row count.
 * We keep the baseline sticky (moving max) so a healed scraper doesn't
 * quietly "accept" a bad baseline.
 */
export function evaluateDrift(row: ScraperHealthRow): DriftVerdict {
  const baseline = row.baseline_row_count;
  const last = row.last_row_count;
  if (baseline === 0 && last === 0) {
    return {
      status: "unknown",
      reason: "No baseline yet — need at least one successful run.",
      last_row_count: last,
      baseline_row_count: baseline,
      drop_pct: 0,
    };
  }
  if (baseline === 0) {
    return {
      status: "healthy",
      reason: "First data received. Baseline being established.",
      last_row_count: last,
      baseline_row_count: baseline,
      drop_pct: 0,
    };
  }
  const dropPct = 1 - last / baseline;
  if (last === 0) {
    return {
      status: "drift",
      reason:
        "Last run returned zero rows. Extraction is very likely broken (selectors moved or blocked).",
      last_row_count: last,
      baseline_row_count: baseline,
      drop_pct: 1,
    };
  }
  if (dropPct > 0.7) {
    return {
      status: "drift",
      reason: `Row count fell ${Math.round(dropPct * 100)}% below the 30-day baseline of ${baseline}.`,
      last_row_count: last,
      baseline_row_count: baseline,
      drop_pct: dropPct,
    };
  }
  return {
    status: "healthy",
    reason: `Last run returned ${last} rows (baseline ${baseline}).`,
    last_row_count: last,
    baseline_row_count: baseline,
    drop_pct: dropPct,
  };
}

/**
 * Updates the scraper_health row after a run.
 * Baseline is a moving max over the last 30 days of successful runs.
 */
export function recordRun(
  collectorId: string,
  source: string,
  rowCount: number,
  error: string | null = null,
) {
  const db = getDb();
  const existing = db
    .prepare(`SELECT * FROM scraper_health WHERE collector_id = ?`)
    .get(collectorId) as ScraperHealthRow | undefined;

  const newBaseline = Math.max(existing?.baseline_row_count ?? 0, rowCount);

  const verdict = evaluateDrift({
    collector_id: collectorId,
    source,
    last_run_at: new Date().toISOString(),
    last_row_count: rowCount,
    baseline_row_count: newBaseline,
    status: "unknown",
    last_error: error,
    updated_at: new Date().toISOString(),
  });

  db.prepare(
    `INSERT INTO scraper_health
      (collector_id, source, last_run_at, last_row_count, baseline_row_count, status, last_error, updated_at)
     VALUES (?, ?, datetime('now'), ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(collector_id) DO UPDATE SET
       source = excluded.source,
       last_run_at = excluded.last_run_at,
       last_row_count = excluded.last_row_count,
       baseline_row_count = excluded.baseline_row_count,
       status = excluded.status,
       last_error = excluded.last_error,
       updated_at = excluded.updated_at`,
  ).run(
    collectorId,
    source,
    rowCount,
    newBaseline,
    verdict.status,
    error,
  );
  return verdict;
}

export function getAllHealth(): (ScraperHealthRow & { verdict: DriftVerdict })[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM scraper_health ORDER BY source ASC`)
    .all() as ScraperHealthRow[];
  return rows.map((r) => ({ ...r, verdict: evaluateDrift(r) }));
}

export function setHealthStatus(
  collectorId: string,
  status: ScraperHealthRow["status"],
) {
  const db = getDb();
  db.prepare(
    `UPDATE scraper_health SET status = ?, updated_at = datetime('now') WHERE collector_id = ?`,
  ).run(status, collectorId);
}
