import Link from "next/link";
import { LOCALITIES } from "@/lib/localities";
import { computeAllScores } from "@/lib/scoring/compose";
import LocalitySearch from "@/components/LocalitySearch";

export const dynamic = "force-dynamic";

function scoreColor(score: number | null): string {
  if (score === null) return "text-slate-400";
  if (score >= 70) return "text-accent-good";
  if (score >= 40) return "text-accent-warn";
  return "text-accent-bad";
}

function scoreLabel(score: number | null): string {
  if (score === null) return "Insufficient data";
  if (score >= 70) return "Low concern";
  if (score >= 40) return "Moderate concern";
  return "High concern";
}

function aqiColor(band: string): string {
  switch (band) {
    case "good": return "text-emerald-400 border-emerald-400/30 bg-emerald-400/5";
    case "moderate": return "text-yellow-400 border-yellow-400/30 bg-yellow-400/5";
    case "poor": return "text-orange-400 border-orange-400/30 bg-orange-400/5";
    case "unhealthy": return "text-red-400 border-red-400/30 bg-red-400/5";
    case "severe": return "text-red-500 border-red-500/30 bg-red-500/5";
    case "hazardous": return "text-fuchsia-500 border-fuchsia-500/30 bg-fuchsia-500/5";
    default: return "text-slate-400 border-slate-400/30 bg-slate-400/5";
  }
}

export default async function Home() {
  const scores = computeAllScores();
  scores.sort((a, b) => {
    // Push "insufficient data" localities to the end.
    if (a.composite === null && b.composite === null) return 0;
    if (a.composite === null) return 1;
    if (b.composite === null) return -1;
    // Lower composite = higher concern → show first.
    return a.composite - b.composite;
  });

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden card ring-glow">
        <div className="absolute -top-16 -right-16 h-64 w-64 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative">
          <div className="chip mb-4">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-good animate-pulse" />
            live · self-healing
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-semibold tracking-tight max-w-3xl">
            Before you sign the lease, know what the neighborhood actually looks like.
          </h1>
          <p className="text-slate-400 mt-4 max-w-2xl">
            LocalTruth aggregates flood, women&apos;s-safety, air-quality and
            water-supply signals across Bangalore&apos;s local news, layered
            with live OAQ sensor readings, Namma Metro proximity, and
            OpenStreetMap-derived amenity access (schools, hospitals,
            markets). Every score links back to source articles. When a
            source site changes layout, the underlying{" "}
            <Link href="/health" className="text-accent hover:underline">
              scrapers repair themselves
            </Link>
            .
          </p>
          <div className="mt-6">
            <LocalitySearch localities={LOCALITIES} />
          </div>
        </div>
      </section>

      <section>
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-4">
          <h2 className="text-lg font-semibold">
            Bangalore localities · sorted by concern
          </h2>
          <div className="text-xs text-slate-500 max-w-md">
            Higher score = safer / lower incident rate. Time-decayed
            (18-month half-life) and Bayesian-shrunk share of city
            mentions.
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {scores.map((s) => (
            <Link
              key={s.locality_id}
              href={`/locality/${s.locality_id}`}
              className="card hover:border-accent/40 hover:bg-ink-muted/60 transition group"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-sm text-slate-500">
                    {scoreLabel(s.composite)}
                  </div>
                  <div className="text-xl font-semibold mt-0.5 group-hover:text-white">
                    {s.locality_name}
                  </div>
                  {s.live_aqi && (
                    <div
                      className={`inline-flex items-center gap-1.5 mt-2 rounded-full border px-2 py-0.5 text-[10px] tabular-nums ${aqiColor(
                        s.live_aqi.band,
                      )}`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                      AQI {s.live_aqi.aqi} · {s.live_aqi.label}
                    </div>
                  )}
                </div>
                <div
                  className={`text-3xl font-semibold tabular-nums ${scoreColor(s.composite)}`}
                >
                  {s.composite ?? "—"}
                </div>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-1.5 text-xs">
                <PillarChip
                  label="Flood"
                  value={s.pillars.flood.score}
                  count={s.pillars.flood.mention_count}
                />
                <PillarChip
                  label="Safety"
                  value={s.pillars.safety.score}
                  count={s.pillars.safety.mention_count}
                />
                <PillarChip
                  label="Air"
                  value={s.pillars.air.score}
                  count={s.pillars.air.mention_count}
                />
                <PillarChip
                  label="Water"
                  value={s.pillars.water.score}
                  count={s.pillars.water.mention_count}
                />
              </div>
              {(s.nearest_metro || s.amenities) && (
                <div className="mt-3 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                  {s.nearest_metro ? (
                    <span className="inline-flex items-center gap-1 truncate">
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3 w-3 flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path d="M8 12l4 4 4-4M12 8v8" />
                      </svg>
                      <span className="tabular-nums">
                        {s.nearest_metro.distance_km} km
                      </span>
                      <span className="truncate">
                        from {s.nearest_metro.station_name}
                      </span>
                    </span>
                  ) : (
                    <span />
                  )}
                  {s.amenities && (
                    <span className="inline-flex items-center gap-1 flex-shrink-0">
                      <span>Amenities</span>
                      <span
                        className={`font-semibold tabular-nums ${scoreColor(
                          s.amenities.score,
                        )}`}
                      >
                        {s.amenities.score}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function PillarChip({
  label,
  value,
  count,
}: {
  label: string;
  value: number | null;
  count: number;
}) {
  return (
    <div className="rounded-md border border-white/5 bg-ink-muted/60 px-2 py-1.5">
      <div className="flex items-center justify-between gap-1">
        <div className="text-slate-500 uppercase tracking-widest text-[9px]">
          {label}
        </div>
        <div
          className={`font-semibold tabular-nums text-sm ${scoreColor(value)}`}
        >
          {value ?? "—"}
        </div>
      </div>
      <div className="text-slate-500 text-[9px] tabular-nums mt-0.5">
        {count} ment{count === 1 ? "ion" : "ions"}
      </div>
    </div>
  );
}
