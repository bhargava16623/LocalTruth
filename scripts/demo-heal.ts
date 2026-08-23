/**
 * Invokes `bdata scraper heal` on a chosen collector with a canned
 * description drawn from the collector's fieldSpec. Useful for
 * scripted, no-clicks demos.
 *
 * Usage:
 *   npx tsx scripts/demo-heal.ts <collector_id> ["description override"]
 */
import { getCollectors, isConfigured } from "@/lib/config";
import { recordHealEvent, runHeal } from "@/lib/scraping/heal";

async function main() {
  const [, , collectorId, descOverride] = process.argv;
  if (!collectorId) {
    console.error("Usage: tsx scripts/demo-heal.ts <collector_id> [description]");
    process.exit(1);
  }
  const config = getCollectors().find((c) => c.id === collectorId);
  if (!config) {
    console.error(`Unknown collector: ${collectorId}`);
    process.exit(1);
  }
  if (!isConfigured(collectorId)) {
    console.error(
      `Collector ${collectorId} looks like a placeholder. Configure real Collector IDs in .env.local.`,
    );
    process.exit(1);
  }
  const description =
    descOverride ??
    `Extraction returning empty rows. Selectors on ${config.source} appear renamed. Field spec (durable): ${config.fieldSpec}`;
  console.log(`Healing ${collectorId} with description:\n  "${description}"\n`);
  const result = await runHeal(collectorId, description);
  console.log("exit:", result.exitCode, result.ok ? "OK" : "FAIL");
  console.log("stdout:\n", result.stdout);
  if (result.stderr) console.log("stderr:\n", result.stderr);
  recordHealEvent(
    collectorId,
    description,
    result.proposedDiff,
    result.ok ? "pending" : "rejected",
  );
  console.log(
    "\nRecorded heal_event. Approve via UI or `bdata scraper approve` to complete the loop.",
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
