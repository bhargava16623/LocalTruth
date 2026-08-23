import { NextRequest, NextResponse } from "next/server";
import { getCollectors, isConfigured, isDemoMode } from "@/lib/config";
import { triggerAndAwait } from "@/lib/scraping/trigger";
import { ingestRows } from "@/lib/scraping/ingest";
import { recordRun } from "@/lib/scraping/drift";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ collector: string }> },
) {
  const { collector } = await params;
  const config = getCollectors().find((c) => c.id === collector);
  if (!config) {
    return NextResponse.json(
      { ok: false, error: "Unknown collector id" },
      { status: 404 },
    );
  }

  if (isDemoMode() || !isConfigured(config.id)) {
    // In demo mode we just re-record the last known baseline as the "run"
    // so the dashboard timestamp advances without hitting Bright Data.
    recordRun(config.id, config.source, /* rows */ 42);
    return NextResponse.json({
      ok: true,
      message: `Demo run recorded for ${config.source} (no live BD call).`,
    });
  }

  const input =
    config.kind === "url"
      ? ({ kind: "url", urls: config.defaultInput } as const)
      : ({ kind: "keyword", keywords: config.defaultInput } as const);

  const result = await triggerAndAwait(config.id, input, { timeoutMs: 180_000 });
  if (!result.ok || !result.rows) {
    recordRun(config.id, config.source, 0, result.error ?? "unknown error");
    return NextResponse.json(
      { ok: false, error: result.error ?? "trigger failed" },
      { status: 502 },
    );
  }
  const summary = ingestRows(config.id, config.source, result.rows);
  return NextResponse.json({
    ok: true,
    message: `Ingested ${summary.new_articles} new articles, ${summary.new_mentions} new mentions.`,
    summary,
  });
}
