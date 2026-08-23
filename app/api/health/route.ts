import { NextResponse } from "next/server";
import { getAllHealth } from "@/lib/scraping/drift";
import { getCollectors, isDemoMode } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const collectors = getCollectors();
  const health = getAllHealth();
  const merged = collectors.map((c) => ({
    ...c,
    // `configured` kept as alias for `deployed` for backward compat.
    configured: c.deployed,
    health: c.deployed
      ? (health.find((h) => h.collector_id === c.id) ?? null)
      : null,
  }));
  return NextResponse.json({
    demo_mode: isDemoMode(),
    deployed_count: merged.filter((c) => c.deployed).length,
    total_count: merged.length,
    collectors: merged,
  });
}
