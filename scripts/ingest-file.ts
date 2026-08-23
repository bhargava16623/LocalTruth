/**
 * Ingest a JSON file (array of raw scraper rows) into the LocalTruth DB.
 *
 * Usage:
 *   npx tsx scripts/ingest-file.ts <collector_id> <source_label> <path_to_json>
 *
 * Example (after `bdata scraper run c_xxx > toi.json`):
 *   npx tsx scripts/ingest-file.ts c_mt414101nz4t96187 "Times of India — Bengaluru" .\toi.json
 */
import fs from "node:fs";
import { ingestRows } from "@/lib/scraping/ingest";
import { ingestAqiRows } from "@/lib/scraping/aqi";
import { getCollectors } from "@/lib/config";

function main() {
  const [, , collectorId, source, filePath] = process.argv;
  if (!collectorId || !source || !filePath) {
    console.error(
      "Usage: tsx scripts/ingest-file.ts <collector_id> <source_label> <path_to_json>",
    );
    process.exit(1);
  }
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw);
  const rows: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.data)
      ? parsed.data
      : Array.isArray(parsed?.rows)
        ? parsed.rows
        : Array.isArray(parsed?.results)
          ? parsed.results
          : [];
  if (rows.length === 0) {
    console.warn(
      "No rows found in file. Top-level keys:",
      Object.keys(parsed ?? {}),
    );
  }

  // Route to the correct ingester based on collector kind.
  const collector = getCollectors().find((c) => c.id === collectorId);
  if (collector?.kind === "aqi") {
    const summary = ingestAqiRows(collectorId, source, rows);
    console.log(summary);
  } else {
    const summary = ingestRows(collectorId, source, rows);
    console.log(summary);
  }
}

main();
