import { NextRequest, NextResponse } from "next/server";
import { getCollectors } from "@/lib/config";
import { recordRun, setHealthStatus } from "@/lib/scraping/drift";

export const dynamic = "force-dynamic";

/**
 * Simulates an extraction break by writing a 0-row run for the given
 * collector, which trips the drift threshold immediately.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    collectorId?: string;
  };
  const config = getCollectors().find((c) => c.id === body.collectorId);
  if (!config) {
    return NextResponse.json(
      { ok: false, error: "Unknown collector id" },
      { status: 404 },
    );
  }
  recordRun(
    config.id,
    config.source,
    /* rows */ 0,
    "Simulated: selectors moved after site redesign.",
  );
  setHealthStatus(config.id, "drift");
  return NextResponse.json({
    ok: true,
    message: `Simulated break on ${config.source}. Health should now show drift.`,
  });
}
