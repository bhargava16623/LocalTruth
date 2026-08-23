import { NextRequest, NextResponse } from "next/server";
import { getDb, type HealEventRow } from "@/lib/db";
import { getCollectors, isConfigured, isDemoMode } from "@/lib/config";
import { resolveHealEvent, runApprove } from "@/lib/scraping/heal";
import { recordRun, setHealthStatus } from "@/lib/scraping/drift";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    collectorId?: string;
    reject?: boolean;
  };
  const { collectorId, reject = false } = body;
  if (!collectorId) {
    return NextResponse.json(
      { ok: false, error: "collectorId required" },
      { status: 400 },
    );
  }
  const config = getCollectors().find((c) => c.id === collectorId);
  if (!config) {
    return NextResponse.json(
      { ok: false, error: "Unknown collector id" },
      { status: 404 },
    );
  }

  const db = getDb();
  const pending = db
    .prepare(
      `SELECT * FROM heal_events WHERE collector_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1`,
    )
    .get(collectorId) as HealEventRow | undefined;

  if (isDemoMode() || !isConfigured(collectorId)) {
    if (pending) {
      resolveHealEvent(pending.id, reject ? "rejected" : "approved");
    }
    if (reject) {
      setHealthStatus(collectorId, "drift");
      return NextResponse.json({
        ok: true,
        message: "Demo reject: proposed fix discarded. Try a sharper prompt.",
      });
    }
    // On approve, simulate a recovered run.
    recordRun(config.id, config.source, /* rows */ 44);
    setHealthStatus(collectorId, "healthy");
    return NextResponse.json({
      ok: true,
      message:
        "Demo approve: same Collector ID, extraction restored, next run returned healthy row count.",
    });
  }

  const result = await runApprove(collectorId, reject);
  if (pending) {
    resolveHealEvent(pending.id, reject ? "rejected" : "approved");
  }
  if (result.ok) {
    setHealthStatus(collectorId, reject ? "drift" : "healthy");
  }
  return NextResponse.json({
    ok: result.ok,
    message: result.ok
      ? reject
        ? "Proposed fix rejected."
        : "Fix approved. Trigger a run to confirm recovery."
      : `Command failed: ${result.stderr.slice(0, 400)}`,
    stdout: result.stdout,
    stderr: result.stderr,
  });
}
