/**
 * Deterministic walkthrough of a collector's healthy -> drift -> heal ->
 * approval -> recovery cycle for one collector.
 *
 * By default drives SQLite state locally (no Bright Data account
 * required). Pass `--real` (or set DEMO_REAL_HEAL=1) to also invoke
 * `bdata scraper heal <collector_id> "<description>"` and capture the
 * real stdout into the pending heal_event. Falls back to a scripted
 * diff if the CLI is missing, unauthenticated, or exceeds a 20s timeout.
 *
 * Usage:
 *   tsx scripts/demo-recorded.ts                       # scripted only
 *   tsx scripts/demo-recorded.ts -- --real             # invoke real CLI
 *   tsx scripts/demo-recorded.ts -- --real <coll_id>   # explicit target
 *   tsx scripts/demo-recorded.ts -- <coll_id>          # scripted, explicit
 */
import { getDb } from "@/lib/db";
import { getCollectors } from "@/lib/config";
import { runHeal, type HealResult } from "@/lib/scraping/heal";

const c = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
  bgRed: "\x1b[41;97m",
  bgGreen: "\x1b[42;30m",
  bgYellow: "\x1b[43;30m",
};

function color(s: string, ...codes: string[]): string {
  return codes.join("") + s + c.reset;
}

const START = Date.now();
function t(): string {
  const secs = ((Date.now() - START) / 1000).toFixed(1);
  return color(`T+${secs.padStart(4, " ")}s`, c.gray);
}

function step(n: number, label: string, tone: "info" | "bad" | "warn" | "good") {
  const bg =
    tone === "bad"
      ? c.bgRed
      : tone === "warn"
        ? c.bgYellow
        : tone === "good"
          ? c.bgGreen
          : c.bgYellow;
  console.log();
  console.log(`${t()}  ${color(` STEP ${n} `, c.bold, bg)}  ${color(label, c.bold)}`);
  console.log(color("-".repeat(72), c.gray));
}

function sub(msg: string) {
  console.log(`        ${color(msg, c.dim)}`);
}

function highlight(msg: string, tone: "red" | "yellow" | "green" | "cyan" = "cyan") {
  console.log(`        ${color("> ", c.bold)}${color(msg, c[tone], c.bold)}`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function withTimeout<T>(p: Promise<T>, ms: number, onTimeout: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(onTimeout), ms);
    p.then((v) => {
      clearTimeout(timer);
      resolve(v);
    }).catch(() => {
      clearTimeout(timer);
      resolve(onTimeout);
    });
  });
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const useReal = rawArgs.includes("--real") || process.env.DEMO_REAL_HEAL === "1";
  const explicitId = rawArgs.find((a) => !a.startsWith("--"));

  const collectors = getCollectors();
  const target = explicitId
    ? collectors.find((x) => x.id === explicitId)
    : collectors[0];
  if (!target) {
    console.error(color("No collector configured. Run `npm run seed` first.", c.red));
    process.exit(1);
  }

  const db = getDb();

  const initial = db
    .prepare(`SELECT * FROM scraper_health WHERE collector_id = ?`)
    .get(target.id) as
    | {
        collector_id: string;
        last_row_count: number;
        baseline_row_count: number;
        status: string;
        last_error: string | null;
      }
    | undefined;

  const baseline = initial?.baseline_row_count ?? 41;

  console.log();
  console.log(color("=".repeat(72), c.cyan));
  console.log(color("  Break -> Heal -> Recover walkthrough", c.bold, c.cyan));
  console.log(color("=".repeat(72), c.cyan));
  console.log();
  console.log(`  target       ${color(target.source, c.bold)}`);
  console.log(`  collector_id ${color(target.id, c.dim)}`);
  console.log(`  field spec   ${color(`"${target.fieldSpec}"`, c.dim)}`);
  console.log(
    `  heal mode    ${
      useReal
        ? color("real bdata CLI (falls back to scripted on failure)", c.green, c.bold)
        : color("scripted (pass --real to invoke Bright Data CLI)", c.gray)
    }`,
  );
  console.log();
  console.log(color("  Open http://localhost:3000/health?live=1 for auto-refresh.", c.yellow));
  console.log();
  await sleep(3000);

  step(1, "Steady state", "good");
  db.prepare(
    `UPDATE scraper_health
       SET last_row_count = ?, baseline_row_count = ?,
           status = 'healthy', last_error = NULL,
           last_run_at = datetime('now'), updated_at = datetime('now')
     WHERE collector_id = ?`,
  ).run(baseline, baseline, target.id);
  sub(`Last run returned ${baseline} rows against a baseline of ${baseline}.`);
  await sleep(4000);

  step(2, "Target site pushes a redesign; extraction breaks", "bad");
  db.prepare(
    `UPDATE scraper_health
       SET last_row_count = 0, status = 'drift',
           last_error = 'Extraction returned 0 rows against baseline ${baseline}. Selectors likely renamed by upstream redesign.',
           last_run_at = datetime('now'), updated_at = datetime('now')
     WHERE collector_id = ?`,
  ).run(target.id);
  sub(`Next scheduled run: ${color("0 rows extracted", c.red, c.bold)}.`);
  highlight(
    `drift detected: row count dropped 100% below baseline (${baseline} -> 0)`,
    "red",
  );
  await sleep(4500);

  step(3, "Trigger `bdata scraper heal` against the field spec", "warn");
  const description = `Extraction returning empty rows on ${target.source}. Selectors appear renamed. Regenerate against durable field spec: "${target.fieldSpec}"`;
  sub(color(`$ bdata scraper heal ${target.id} \\`, c.cyan));
  sub(color(`    --description "${description.slice(0, 60)}..."`, c.cyan));

  const insert = db
    .prepare(
      `INSERT INTO heal_events (collector_id, description, proposed_diff, status, triggered_at)
       VALUES (?, ?, NULL, 'pending', datetime('now'))`,
    )
    .run(target.id, description);
  const healEventId = Number(insert.lastInsertRowid);
  db.prepare(
    `UPDATE scraper_health SET status = 'healing', updated_at = datetime('now') WHERE collector_id = ?`,
  ).run(target.id);
  highlight("heal_event #" + healEventId + " created; status=pending", "yellow");

  let realResult: HealResult | null = null;
  let realDiff: string | undefined;
  let diffSource: "real" | "fallback" = "fallback";

  if (useReal) {
    sub(color("Invoking real Bright Data CLI (timeout 20s)...", c.yellow));
    realResult = await withTimeout(
      runHeal(target.id, description),
      20_000,
      {
        ok: false,
        stdout: "",
        stderr: "timeout after 20s",
        exitCode: null,
        binary: "none",
      } as HealResult,
    );
    if (realResult.ok && realResult.proposedDiff) {
      realDiff = realResult.proposedDiff;
      diffSource = "real";
      highlight(`Real heal succeeded via ${realResult.binary}; diff captured`, "green");
    } else {
      const reason =
        realResult.stderr?.split("\n")[0]?.slice(0, 100) || `exit=${realResult.exitCode}`;
      sub(color(`Real heal unavailable via ${realResult.binary} (${reason})`, c.gray));
      sub(color("Falling back to scripted diff.", c.gray));
    }
  }
  await sleep(useReal ? 500 : 4000);

  step(
    4,
    diffSource === "real"
      ? "Bright Data returned a real selector diff"
      : "Bright Data returned a proposed selector diff",
    "warn",
  );
  const scriptedDiff = `# proposed selector migration; same field spec
-  .story-card > h1.headline-story
+  [data-story-card] [data-story-title]

-  .story-card > .publish-date time
+  [data-story-card] time[itemprop="datePublished"]

-  .story-card > .story-content
+  [data-story-card] [data-component="body"]

-  a.story-link
+  a[data-story-link]

# field spec preserved:
#   "${target.fieldSpec}"`;

  const proposedDiff = realDiff ?? scriptedDiff;

  db.prepare(`UPDATE heal_events SET proposed_diff = ? WHERE id = ?`).run(
    proposedDiff,
    healEventId,
  );
  db.prepare(
    `UPDATE scraper_health SET status = 'pending_approval', updated_at = datetime('now') WHERE collector_id = ?`,
  ).run(target.id);

  if (diffSource === "real") {
    highlight(
      `Diff below is stdout from \`bdata scraper heal ${target.id}\``,
      "green",
    );
  }

  console.log();
  for (const line of proposedDiff.split("\n").slice(0, 40)) {
    const tone = line.startsWith("+")
      ? c.green
      : line.startsWith("-")
        ? c.red
        : line.startsWith("#")
          ? c.gray
          : c.reset;
    console.log("        " + color(line, tone));
    await sleep(diffSource === "real" ? 20 : 60);
  }
  if (proposedDiff.split("\n").length > 40) {
    sub(
      color(
        `... (${proposedDiff.split("\n").length - 40} more lines saved to heal_event #${healEventId})`,
        c.gray,
      ),
    );
  }
  console.log();
  highlight("Waiting for approval on /health...", "yellow");
  await sleep(4000);

  step(5, "Approved; redeploying regenerated scraper", "info");
  db.prepare(
    `UPDATE heal_events SET status = 'approved', resolved_at = datetime('now') WHERE id = ?`,
  ).run(healEventId);
  db.prepare(
    `UPDATE scraper_health
       SET last_row_count = ?, status = 'healthy', last_error = NULL,
           last_run_at = datetime('now'), updated_at = datetime('now')
     WHERE collector_id = ?`,
  ).run(baseline, target.id);
  sub(`Regenerated parser deployed against same Collector ID.`);
  sub(`Next run returned ${baseline} rows; back at baseline.`);
  await sleep(2500);

  step(6, "Recovered", "good");
  const summary = db
    .prepare(`SELECT * FROM scraper_health WHERE collector_id = ?`)
    .get(target.id) as { last_row_count: number; baseline_row_count: number };
  console.log();
  console.log(`        ${color("Collector ID unchanged:", c.dim)} ${color(target.id, c.cyan)}`);
  console.log(
    `        ${color("Field spec unchanged:  ", c.dim)} ${color(`"${target.fieldSpec.slice(0, 60)}..."`, c.dim)}`,
  );
  console.log(
    `        ${color("Rows now / baseline:   ", c.dim)} ${color(summary.last_row_count + " / " + summary.baseline_row_count, c.green, c.bold)}`,
  );
  console.log(
    `        ${color("heal_event #" + healEventId + ":", c.dim)} ${color("resolved", c.green)}`,
  );
  console.log(
    `        ${color("Diff source:           ", c.dim)} ${
      diffSource === "real"
        ? color("real (captured from `bdata scraper heal`)", c.green, c.bold)
        : color("scripted fallback (pass --real for live CLI)", c.gray)
    }`,
  );
  console.log();
  console.log(color("=".repeat(72), c.green));
  console.log(
    color(
      `  break -> heal -> recover completed in ${((Date.now() - START) / 1000).toFixed(1)}s`,
      c.bold,
      c.green,
    ),
  );
  console.log(color("=".repeat(72), c.green));
  console.log();
}

main().catch((e) => {
  console.error(color("\nDemo failed:", c.red), e);
  process.exit(1);
});
