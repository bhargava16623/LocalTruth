/**
 * Long-running cron: triggers all collectors every 6 hours,
 * ingests the results, records health, and (if drift is detected)
 * auto-invokes `bdata scraper heal` with a description built from
 * the collector's stored fieldSpec.
 *
 * Run: npm run cron
 */
import cron from "node-cron";
import { getCollectors, isConfigured, isDemoMode } from "@/lib/config";
import { triggerAndAwait } from "@/lib/scraping/trigger";
import { ingestRows } from "@/lib/scraping/ingest";
import { recordRun, evaluateDrift } from "@/lib/scraping/drift";
import { getDb, type ScraperHealthRow } from "@/lib/db";
import { recordHealEvent, runHeal } from "@/lib/scraping/heal";

async function runOnce() {
  console.log(`[${new Date().toISOString()}] Cron tick`);
  const collectors = getCollectors();
  for (const c of collectors) {
    if (!isConfigured(c.id)) {
      console.warn(`  skipping ${c.source}: collector id not configured.`);
      continue;
    }
    if (isDemoMode()) {
      console.log(`  demo-mode: skipping live trigger for ${c.source}`);
      continue;
    }
    console.log(`  triggering ${c.source} (${c.id})…`);
    const input =
      c.kind === "url"
        ? ({ kind: "url", urls: c.defaultInput } as const)
        : ({ kind: "keyword", keywords: c.defaultInput } as const);
    const res = await triggerAndAwait(c.id, input);
    if (!res.ok || !res.rows) {
      console.error("    trigger failed:", res.error);
      recordRun(c.id, c.source, 0, res.error ?? "unknown");
    } else {
      const summary = ingestRows(c.id, c.source, res.rows);
      console.log("    ingested:", summary);
    }

    // Auto-heal loop
    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM scraper_health WHERE collector_id = ?`)
      .get(c.id) as ScraperHealthRow | undefined;
    if (row) {
      const verdict = evaluateDrift(row);
      if (verdict.status === "drift") {
        const desc = `${verdict.reason} Field spec (durable): ${c.fieldSpec}`;
        console.warn(`    DRIFT detected on ${c.source}. Attempting auto-heal…`);
        const heal = await runHeal(c.id, desc);
        recordHealEvent(
          c.id,
          desc,
          heal.proposedDiff,
          heal.ok ? "pending" : "rejected",
        );
        console.log("    heal exit:", heal.exitCode, heal.ok ? "OK" : "FAIL");
      }
    }
  }
}

const schedule = process.env.CRON_SCHEDULE ?? "0 */6 * * *";
console.log(`Cron scheduled: "${schedule}" (demo-mode=${isDemoMode()})`);
cron.schedule(schedule, runOnce);

// Kick once immediately on startup.
runOnce().catch((e) => console.error(e));
