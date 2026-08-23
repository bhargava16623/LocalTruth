import Link from "next/link";
import { notFound } from "next/navigation";
import { computeLocalityScore, type Citation } from "@/lib/scoring/compose";

export const dynamic = "force-dynamic";

function scoreColor(score: number | null): string {
  if (score === null) return "text-slate-400";
  if (score >= 70) return "text-accent-good";
  if (score >= 40) return "text-accent-warn";
  return "text-accent-bad";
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

function fmtDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function fmtRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default async function LocalityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const s = computeLocalityScore(id);
  if (!s) notFound();

  return (
    <div className="space-y-8">
      <Link href="/" className="text-sm text-slate-500 hover:text-slate-300">
        ← All localities
      </Link>

      <section className="card">
        <div className="flex items-start justify-between gap-3 sm:gap-6">
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-widest text-slate-500">
              Bangalore
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold mt-1 break-words">
              {s.locality_name}
            </h1>
            <p className="text-slate-400 mt-3 max-w-2xl text-sm">
              Composite is a weighted average of flood-risk, women&apos;s-safety,
              air-quality and water-supply sub-scores, each computed as a
              time-decayed share of Bangalore-wide news mentions. Higher =
              safer. Live AQI is from OAQ sensor data; metro proximity and
              amenity access (schools, hospitals, markets) come from
              OpenStreetMap.
            </p>
          </div>
          <div className="text-right flex-shrink-0">
            <div className={`text-4xl sm:text-5xl md:text-6xl font-semibold tabular-nums ${scoreColor(s.composite)}`}>
              {s.composite ?? "—"}
            </div>
            <div className="text-[10px] sm:text-xs text-slate-500 mt-1">
              Composite score
            </div>
          </div>
        </div>
      </section>

      {s.live_aqi && (
        <section className={`card border ${aqiColor(s.live_aqi.band)}`}>
          <div className="flex items-center justify-between gap-3 sm:gap-4 flex-wrap">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className={`text-4xl sm:text-5xl font-semibold tabular-nums ${aqiColor(s.live_aqi.band).split(" ")[0]} flex-shrink-0`}>
                {s.live_aqi.aqi}
              </div>
              <div className="min-w-0">
                <div className="text-xs uppercase tracking-widest text-slate-500">
                  Live AQI · {s.live_aqi.label}
                </div>
                <div className="text-sm font-semibold mt-0.5 truncate">
                  {s.live_aqi.monitor_name}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {s.live_aqi.pm25 !== null && (
                    <>PM2.5 {s.live_aqi.pm25} µg/m³ · </>
                  )}
                  updated {fmtRelative(s.live_aqi.reading_at)}
                </div>
              </div>
            </div>
            <div className="text-[10px] uppercase tracking-widest text-slate-500 w-full sm:w-auto">
              via OAQ Bright Data collector
            </div>
          </div>
        </section>
      )}

      {(s.nearest_metro || s.amenities) && (
        <section className="card">
          <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
            <div className="text-xs uppercase tracking-widest text-slate-500">
              Neighborhood access · OpenStreetMap
            </div>
            {s.amenities && (
              <div className="text-right">
                <div className={`text-2xl font-semibold tabular-nums ${scoreColor(s.amenities.score)}`}>
                  {s.amenities.score}
                </div>
                <div className="text-[10px] uppercase tracking-widest text-slate-500">
                  Amenity access
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
            {s.nearest_metro && (
              <AmenityTile
                label="Metro"
                count={null}
                nearest={s.nearest_metro.station_name}
                distance={s.nearest_metro.distance_km}
              />
            )}
            {s.amenities && (
              <>
                <AmenityTile
                  label="Schools"
                  count={s.amenities.schools.count_within}
                  radiusKm={2}
                  nearest={s.amenities.schools.nearest?.name ?? null}
                  distance={s.amenities.schools.nearest?.distance_km}
                />
                <AmenityTile
                  label="Hospitals"
                  count={s.amenities.hospitals.count_within}
                  radiusKm={3}
                  nearest={s.amenities.hospitals.nearest?.name ?? null}
                  distance={s.amenities.hospitals.nearest?.distance_km}
                  badge={
                    s.amenities.hospitals.emergency_count > 0
                      ? `${s.amenities.hospitals.emergency_count} emergency`
                      : undefined
                  }
                />
                <AmenityTile
                  label="Markets"
                  count={s.amenities.markets.count_within}
                  radiusKm={1.5}
                  nearest={s.amenities.markets.nearest?.name ?? null}
                  distance={s.amenities.markets.nearest?.distance_km}
                />
                <AmenityTile
                  label="Malls"
                  count={s.amenities.malls.count_within}
                  radiusKm={3}
                  nearest={s.amenities.malls.nearest?.name ?? null}
                  distance={s.amenities.malls.nearest?.distance_km}
                />
              </>
            )}
          </div>

          <div className="mt-4 text-[10px] uppercase tracking-widest text-slate-500">
            Counts reflect availability, not reputation — reputation source
            (Practo / MoE UDISE+ / Google Places) on the roadmap.
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <PillarCard
          title="Flood & waterlogging"
          subtitle="Monsoon inundation, drain overflow, lake breach"
          pillar={s.pillars.flood}
          cityTotal={s.city_totals.flood_articles}
        />
        <PillarCard
          title="Women's safety"
          subtitle="Harassment, molestation, chain-snatch, assault"
          pillar={s.pillars.safety}
          cityTotal={s.city_totals.safety_articles}
        />
        <PillarCard
          title="Air quality"
          subtitle="AQI, PM2.5, vehicular & construction pollution"
          pillar={s.pillars.air}
          cityTotal={s.city_totals.air_articles}
        />
        <PillarCard
          title="Water supply"
          subtitle="BWSSB cuts, Cauvery shortage, tanker mafia, borewells"
          pillar={s.pillars.water}
          cityTotal={s.city_totals.water_articles}
        />
      </div>

      <section className="card">
        <h3 className="font-semibold mb-3">Methodology</h3>
        <ul className="text-sm text-slate-400 space-y-2 list-disc pl-5">
          <li>
            <b>Classification</b> is not a plain keyword counter: each match
            is graded on a 3-tier severity scale (tier-1 life-threatening,
            tier-2 serious harm, tier-3 routine), boosted{" "}
            <code className="text-slate-200">2×</code> when it appears in
            the article headline, and zero-weighted if preceded by a
            negation token ("no", "denied", "without"). Articles are only
            tagged when the top category clears a{" "}
            <code className="text-slate-200">score ≥ 2</code> and{" "}
            <code className="text-slate-200">confidence ≥ 0.15</code>{" "}
            floor.
          </li>
          <li>
            Every mention is weighted by <code className="text-slate-200">exp(-ln2 · age_days / 548)</code>{" "}
            — an 18-month half-life so old incidents fade.
          </li>
          <li>
            <b>Bayesian shrinkage</b> on share-of-city:{" "}
            <code className="text-slate-200">
              posterior = (n_locality + 2) / (n_city + 40)
            </code>
            . Corrects for the density-vs-risk trap where a locality with
            5 of 8 city articles ends up looking like 62% of the flood
            problem when the corpus is small. Prior is Beta(2, 38) with
            expected share = 1/20 (one out of 20 tracked localities).
            Both raw and shrunk shares are shown above each pillar for
            transparency.
          </li>
          <li>
            <b>Source-diversity badge</b> on each pillar shows how many of
            the 5 tracked news sources (TOI, Deccan Herald, The Hindu,
            Citizen Matters, Bangalore Mirror) contributed articles.
            3+ = well-corroborated; 1 = single-source signal (interpret
            with caution).
          </li>
          <li>
            Below {2} mentions per pillar we show &ldquo;insufficient
            data&rdquo; rather than a misleading score.
          </li>
          <li>
            Composite weights: safety 1.2, water 1.1, flood 1.0, air 0.8 —
            reflects the immediacy each pillar has on daily life.
          </li>
          <li>
            Metro proximity and amenity counts are computed offline from{" "}
            <a
              href="https://overpass-api.de/"
              target="_blank"
              rel="noreferrer"
              className="text-accent hover:underline"
            >
              Overpass (OpenStreetMap)
            </a>{" "}
            — 82 Namma Metro stations plus 1,988 schools, 1,168 hospitals
            and 736 markets/malls tagged in the Bangalore bounding box.
            Nearest picked by Haversine.
          </li>
          <li>
            Amenity access is an <em>availability</em> signal, not a{" "}
            <em>reputation</em> signal. Reputation weighting (Practo scores
            for hospitals, MoE UDISE+ for schools, Google Places ratings
            for markets) is on the roadmap.
          </li>
          <li>
            Air quality is currently derived from news keyword mentions
            (&ldquo;AQI&rdquo;, &ldquo;PM2.5&rdquo;, &ldquo;smog&rdquo;). A
            real-time integration with{" "}
            <a
              href="https://oaq.notf.in/"
              target="_blank"
              rel="noreferrer"
              className="text-accent hover:underline"
            >
              India&apos;s Open Air Quality platform
            </a>{" "}
            is on the roadmap.
          </li>
          <li>
            Sources are custom Bright Data Scraper Studio collectors that{" "}
            <Link href="/health" className="text-accent hover:underline">
              repair themselves
            </Link>{" "}
            when target sites change layout.
          </li>
        </ul>
      </section>
    </div>
  );
}

function PillarCard({
  title,
  subtitle,
  pillar,
  cityTotal,
}: {
  title: string;
  subtitle?: string;
  pillar: import("@/lib/scoring/compose").PillarScore;
  cityTotal: number;
}) {
  return (
    <section className="card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {subtitle && (
            <div className="text-[11px] text-slate-500 mt-0.5">{subtitle}</div>
          )}
        </div>
        <div className={`text-3xl font-semibold tabular-nums ${scoreColor(pillar.score)}`}>
          {pillar.score ?? "—"}
        </div>
      </div>
      <div className="mt-2 text-xs text-slate-500">
        {pillar.mention_count} article{pillar.mention_count === 1 ? "" : "s"}{" "}
        · raw share {(pillar.raw_rate * 100).toFixed(1)}%
        {pillar.raw_rate !== pillar.shrunk_rate && (
          <>
            {" "}→ shrunk {(pillar.shrunk_rate * 100).toFixed(1)}%
          </>
        )}
        {" "}of Bangalore&apos;s {cityTotal} {pillar.category} article
        {cityTotal === 1 ? "" : "s"}
      </div>

      {!pillar.insufficient_data && pillar.source_diversity > 0 && (
        <div className="mt-3">
          <SourceDiversityBadge diversity={pillar.source_diversity} totalSources={5} />
        </div>
      )}

      {pillar.insufficient_data ? (
        <div className="mt-4 text-sm text-slate-400 italic">
          Insufficient data — below the 2-mention floor.
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          <div className="text-xs uppercase tracking-widest text-slate-500">
            Top citations
          </div>
          {pillar.citations.map((c) => (
            <CitationCard key={c.article_id} c={c} />
          ))}
        </div>
      )}
    </section>
  );
}

function SourceDiversityBadge({
  diversity,
  totalSources,
}: {
  diversity: number;
  totalSources: number;
}) {
  const tone =
    diversity >= 3
      ? "text-accent-good border-accent-good/30 bg-accent-good/5"
      : diversity === 2
        ? "text-accent-warn border-accent-warn/30 bg-accent-warn/5"
        : "text-slate-400 border-white/10 bg-white/5";
  const label =
    diversity >= 3
      ? "well-corroborated"
      : diversity === 2
        ? "moderately corroborated"
        : "single-source signal";
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] tabular-nums ${tone}`}
      title={`Mentions came from ${diversity} distinct news sources out of ${totalSources} tracked.`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {diversity}/{totalSources} sources · {label}
    </div>
  );
}

function freshnessTone(iso: string): string {
  const days = (Date.now() - new Date(iso).getTime()) / 86400000;
  if (days < 7) return "text-accent-good border-accent-good/30 bg-accent-good/5";
  if (days < 30) return "text-accent border-accent/30 bg-accent/5";
  if (days < 180) return "text-slate-400 border-white/10 bg-white/5";
  return "text-slate-500 border-white/5 bg-white/0";
}

function CitationCard({ c }: { c: Citation }) {
  return (
    <a
      href={c.url}
      target="_blank"
      rel="noreferrer"
      className="block rounded-lg border border-white/5 bg-ink-muted/60 p-3 hover:border-accent/40 hover:bg-ink-muted transition"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 flex-wrap">
        <span className="truncate">{c.source}</span>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span
            className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] tabular-nums ${freshnessTone(
              c.published_at,
            )}`}
            title={fmtDate(c.published_at)}
          >
            {fmtRelative(c.published_at)}
          </span>
          <span className="hidden sm:inline text-[10px]">
            {fmtDate(c.published_at)}
          </span>
        </div>
      </div>
      <div className="text-slate-200 text-sm mt-1.5 leading-snug">{c.title}</div>
      {c.snippet && (
        <div className="text-slate-500 text-xs mt-2 italic">{c.snippet}</div>
      )}
      <div className="text-[10px] text-slate-600 mt-2 tabular-nums">
        decay weight {c.weight.toFixed(2)}
      </div>
    </a>
  );
}

function AmenityTile({
  label,
  count,
  radiusKm,
  nearest,
  distance,
  badge,
}: {
  label: string;
  count: number | null;
  radiusKm?: number;
  nearest: string | null;
  distance: number | undefined;
  badge?: string;
}) {
  return (
    <div className="rounded-lg border border-white/5 bg-ink-muted/60 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-slate-500 uppercase tracking-widest text-[10px]">
          {label}
        </div>
        {count !== null ? (
          <div className="text-accent font-semibold tabular-nums text-lg">
            {count}
          </div>
        ) : null}
      </div>
      {count !== null && radiusKm !== undefined && (
        <div className="text-[10px] text-slate-500 tabular-nums">
          within {radiusKm} km
        </div>
      )}
      {nearest && (
        <div className="mt-1.5 text-[11px] text-slate-300 truncate" title={nearest}>
          {nearest}
        </div>
      )}
      {distance !== undefined && (
        <div className="text-[10px] text-slate-500 tabular-nums">
          {distance} km away
        </div>
      )}
      {badge && (
        <div className="mt-1.5 inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-400/5 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-emerald-400">
          {badge}
        </div>
      )}
    </div>
  );
}
