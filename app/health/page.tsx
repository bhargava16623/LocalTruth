import { Suspense } from "react";
import { getCollectors, isDemoMode } from "@/lib/config";
import { getAllHealth } from "@/lib/scraping/drift";
import { getDb, type HealEventRow } from "@/lib/db";
import HealthControls from "@/components/HealthControls";
import LiveRefresh from "@/components/LiveRefresh";

export const dynamic = "force-dynamic";

function statusBadge(status: string) {
  const map: Record<string, string> = {
    healthy: "text-accent-good border-accent-good/30 bg-accent-good/10",
    drift: "text-accent-bad border-accent-bad/30 bg-accent-bad/10 animate-pulse",
    healing: "text-accent-warn border-accent-warn/30 bg-accent-warn/10",
    pending_approval:
      "text-accent-warn border-accent-warn/30 bg-accent-warn/10",
    unknown: "text-slate-400 border-white/10 bg-white/5",
  };
  return `chip ${map[status] ?? map.unknown}`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "never";
  try {
    return new Date(iso).toLocaleString("en-IN", { hour12: false });
  } catch {
    return iso;
  }
}

export default async function HealthPage() {
  const collectors = getCollectors();
  const health = getAllHealth();
  const db = getDb();
  const events = db
    .prepare(
      `SELECT * FROM heal_events ORDER BY triggered_at DESC LIMIT 20`,
    )
    .all() as HealEventRow[];

  return (
    <div className="space-y-8">
      <Suspense fallback={null}>
        <LiveRefresh />
      </Suspense>
      <section className="card">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold">Scraper Health</h1>
            <p className="text-slate-400 text-sm mt-1 max-w-2xl">
              Every locality score is fed by these Bright Data Scraper Studio
              collectors. When extraction drifts, the pipeline can heal itself
              on the same Collector ID — no downstream code changes.
            </p>
            <p className="text-slate-500 text-xs mt-2 max-w-2xl">
              Collectors marked{" "}
              <span className="text-accent-warn">prepared</span> have their
              field spec, parser code, and interaction code written under{" "}
              <code className="text-slate-300">scrapers/</code> but no live
              Bright Data collector deployed yet. Their rows below come from
              the seed dataset that models what the collector would return.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`chip ${isDemoMode() ? "text-accent-warn border-accent-warn/30 bg-accent-warn/10" : "text-accent-good border-accent-good/30 bg-accent-good/10"}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {isDemoMode() ? "DEMO_MODE" : "LIVE"}
            </span>
            <span className="chip">
              {collectors.filter((c) => c.deployed).length}/{collectors.length}{" "}
              deployed
            </span>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        {collectors.map((c) => {
          const row = health.find((h) => h.collector_id === c.id);
          const status = row?.status ?? "unknown";
          return (
            <div
              key={c.id}
              className={`card ${!c.deployed ? "opacity-90 border-accent-warn/20" : ""}`}
            >
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 md:gap-6">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {c.deployed ? (
                      <span className={statusBadge(status)}>
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {status.replace("_", " ")}
                      </span>
                    ) : (
                      <span className="chip text-accent-warn border-accent-warn/30 bg-accent-warn/10">
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        prepared · not deployed
                      </span>
                    )}
                    <h2 className="font-semibold text-lg">{c.source}</h2>
                  </div>
                  <div className="mt-3 text-xs text-slate-500 space-y-1 font-mono">
                    <div>
                      collector_id ·{" "}
                      <span
                        className={
                          c.deployed ? "text-accent" : "text-accent-warn"
                        }
                      >
                        {c.id}
                      </span>
                      {!c.deployed && (
                        <span className="ml-2 text-accent-warn">
                          (deploy in Bright Data Studio, then set
                          COLLECTOR_{c.label.toUpperCase().replace(/-/g, "_")}{" "}
                          in .env.local)
                        </span>
                      )}
                    </div>
                    <div>type · {c.kind}</div>
                    <div>last_run · {fmtDate(row?.last_run_at ?? null)}</div>
                    <div>
                      {c.deployed ? "last_rows" : "seed_rows"} ·{" "}
                      {row?.last_row_count ?? 0} · baseline ·{" "}
                      {row?.baseline_row_count ?? 0}
                    </div>
                  </div>
                  <div className="mt-4 text-sm text-slate-400 italic">
                    field spec (durable across selector changes):
                    &ldquo;{c.fieldSpec}&rdquo;
                  </div>
                  {c.deployed && row?.verdict && (
                    <div className="mt-3 text-sm text-slate-300">
                      <span className="text-slate-500">verdict · </span>
                      {row.verdict.reason}
                    </div>
                  )}
                  {!c.deployed && (
                    <div className="mt-3 text-xs text-slate-400">
                      Parser + interaction code checked in at{" "}
                      <code className="text-slate-300">
                        scrapers/{c.label}.md
                      </code>
                      . Ready to copy-paste into Bright Data Studio.
                    </div>
                  )}
                </div>
                <div className="md:shrink-0 w-full md:w-auto">
                  <HealthControls collector={c} status={status} />
                </div>
              </div>
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2 className="font-semibold mb-4">Heal history</h2>
        {events.length === 0 ? (
          <div className="text-sm text-slate-500 italic">
            No heal events yet. Run{" "}
            <code className="text-slate-300">npm run demo:break</code> then
            trigger a heal above to stage the demo.
          </div>
        ) : (
          <div className="space-y-3">
            {events.map((e) => (
              <div
                key={e.id}
                className="rounded-lg border border-white/5 bg-ink-muted/60 p-4"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono">{e.collector_id}</span>
                  <span>{fmtDate(e.triggered_at)}</span>
                </div>
                <div className="mt-1 text-sm text-slate-200">
                  {e.description}
                </div>
                <div className="mt-2 flex items-center gap-3 text-xs">
                  <span className={statusBadge(e.status)}>{e.status}</span>
                  {e.resolved_at && (
                    <span className="text-slate-500">
                      resolved {fmtDate(e.resolved_at)}
                    </span>
                  )}
                </div>
                {e.proposed_diff && (
                  <pre className="mt-3 text-xs text-slate-400 bg-ink p-3 rounded overflow-x-auto whitespace-pre-wrap max-h-48">
                    {e.proposed_diff}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
