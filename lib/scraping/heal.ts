import { spawn } from "node:child_process";
import { getDb } from "@/lib/db";

export type HealResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  /** Which binary actually ran. */
  binary: "bdata" | "npx" | "none";
  proposedDiff?: string;
};

type SpawnOutcome = {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  spawnErrno?: string;
};

/** Spawns one command; resolves with stdout/stderr/exit code and never throws. */
function spawnOnce(cmd: string, args: string[]): Promise<SpawnOutcome> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { shell: false });
    let stdout = "";
    let stderr = "";
    let resolved = false;
    const finish = (result: SpawnOutcome) => {
      if (resolved) return;
      resolved = true;
      resolve(result);
    };
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("close", (code) => {
      finish({ ok: code === 0, stdout, stderr, exitCode: code });
    });
    child.on("error", (err) => {
      const e = err as NodeJS.ErrnoException;
      finish({
        ok: false,
        stdout,
        stderr: stderr + (stderr && "\n") + err.message,
        exitCode: null,
        spawnErrno: e.code,
      });
    });
  });
}

/**
 * Runs a bdata subcommand. Prefers a globally-installed `bdata` on PATH
 * (no cold start) and falls back to `npx -y -p @brightdata/cli bdata ...`
 * only if the direct binary is missing.
 */
async function runBdata(subcommand: string[]): Promise<HealResult> {
  const isWin = process.platform === "win32";
  const direct = await spawnOnce(isWin ? "bdata.cmd" : "bdata", subcommand);

  if (direct.spawnErrno !== "ENOENT") {
    return {
      ok: direct.ok,
      stdout: direct.stdout,
      stderr: direct.stderr,
      exitCode: direct.exitCode,
      binary: "bdata",
      proposedDiff: extractDiff(direct.stdout),
    };
  }

  const via = await spawnOnce(isWin ? "npx.cmd" : "npx", [
    "-y",
    "-p",
    "@brightdata/cli",
    "bdata",
    ...subcommand,
  ]);
  if (via.spawnErrno === "ENOENT") {
    return {
      ok: false,
      stdout: "",
      stderr:
        "Neither `bdata` nor `npx` is on PATH. Install with `npm i -g @brightdata/cli` and re-run.",
      exitCode: null,
      binary: "none",
    };
  }
  return {
    ok: via.ok,
    stdout: via.stdout,
    stderr: via.stderr,
    exitCode: via.exitCode,
    binary: "npx",
    proposedDiff: extractDiff(via.stdout),
  };
}

/**
 * Wraps `bdata scraper heal <collector_id> "<description>"`. Assumes
 * `bdata login` has been run at least once so credentials are cached.
 */
export function runHeal(
  collectorId: string,
  description: string,
): Promise<HealResult> {
  return runBdata(["scraper", "heal", collectorId, description]);
}

export function runApprove(
  collectorId: string,
  reject = false,
): Promise<HealResult> {
  const args = ["scraper", "approve", collectorId];
  if (reject) args.push("--reject");
  return runBdata(args);
}

function extractDiff(stdout: string): string | undefined {
  const marker = /(?:proposed (?:fix|diff|change)[:\s]*\n)([\s\S]+?)(?:\n\s*(?:approve|reject|\?))/i;
  const m = stdout.match(marker);
  if (m) return m[1].trim();
  return stdout.trim() || undefined;
}

export function recordHealEvent(
  collectorId: string,
  description: string,
  proposedDiff: string | undefined,
  status: "pending" | "approved" | "rejected" | "auto",
): number {
  const db = getDb();
  const stmt = db.prepare(
    `INSERT INTO heal_events (collector_id, description, proposed_diff, status, resolved_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const now = new Date().toISOString();
  const info = stmt.run(
    collectorId,
    description,
    proposedDiff ?? null,
    status,
    status === "pending" ? null : now,
  );
  return Number(info.lastInsertRowid);
}

export function resolveHealEvent(
  id: number,
  status: "approved" | "rejected",
) {
  const db = getDb();
  db.prepare(
    `UPDATE heal_events SET status = ?, resolved_at = datetime('now') WHERE id = ?`,
  ).run(status, id);
}
