/**
 * Ingest a JSON file of raw scraper rows into the local database.
 *
 * Usage: tsx scripts/ingest-file.ts <collector_id> <source_label> <path_to_json>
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
