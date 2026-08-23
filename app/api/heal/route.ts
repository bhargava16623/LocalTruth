import { NextRequest, NextResponse } from "next/server";
import { getCollectors, isConfigured, isDemoMode } from "@/lib/config";
import { recordHealEvent, runHeal } from "@/lib/scraping/heal";
import { setHealthStatus } from "@/lib/scraping/drift";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    collectorId?: string;
    description?: string;
  };
  const { collectorId, description } = body;
  if (!collectorId || !description) {
    return NextResponse.json(
      { ok: false, error: "collectorId and description required" },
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

  setHealthStatus(collectorId, "healing");

  if (isDemoMode() || !isConfigured(collectorId)) {
    const fakeDiff = buildFakeDiff(config.source);
    recordHealEvent(collectorId, description, fakeDiff, "pending");
    setHealthStatus(collectorId, "pending_approval");
    return NextResponse.json({
      ok: true,
      message:
        "Demo heal: proposed diff generated. Approve or Reject to complete the loop.",
      diff: fakeDiff,
    });
  }

  const result = await runHeal(collectorId, description);
  const status = result.ok ? "pending" : "rejected";
  recordHealEvent(
    collectorId,
    description,
    result.proposedDiff,
    status,
  );
  setHealthStatus(
    collectorId,
    result.ok ? "pending_approval" : "drift",
  );
  return NextResponse.json({
    ok: result.ok,
    message: result.ok
      ? "bdata scraper heal succeeded; awaiting approval."
      : `heal failed: ${result.stderr.slice(0, 400)}`,
    stdout: result.stdout,
    stderr: result.stderr,
    diff: result.proposedDiff,
  });
}

function buildFakeDiff(source: string): string {
  return `# Proposed selector migration for ${source}
# Extraction regenerated against the same field spec.

- title:     .headline-story h1
+ title:     [data-story-title], article h1

- body:      .story-content > p
+ body:      article [data-component="body"] p

- date:      .publish-date time[datetime]
+ date:      time[itemprop="datePublished"]`;
}
