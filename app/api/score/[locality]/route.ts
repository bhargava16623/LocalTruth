import { NextRequest, NextResponse } from "next/server";
import { computeLocalityScore } from "@/lib/scoring/compose";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ locality: string }> },
) {
  const { locality } = await params;
  const s = computeLocalityScore(locality);
  if (!s) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(s);
}
