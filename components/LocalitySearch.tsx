"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Locality } from "@/lib/localities";

export default function LocalitySearch({
  localities,
}: {
  localities: Locality[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return localities.slice(0, 6);
    return localities
      .filter((l) =>
        [l.canonical, ...l.aliases]
          .join(" | ")
          .toLowerCase()
          .includes(needle),
      )
      .slice(0, 6);
  }, [q, localities]);

  return (
    <div className="relative">
      <input
        type="text"
        placeholder="Search a locality — try Bellandur, Silk Board, Koramangala…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results.length > 0) {
            router.push(`/locality/${results[0].id}`);
          }
        }}
        className="w-full rounded-xl border border-white/10 bg-ink-muted px-4 py-3 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-accent/50"
      />
      {q && (
        <div className="mt-2 rounded-xl border border-white/10 bg-ink-soft overflow-hidden">
          {results.length === 0 && (
            <div className="px-4 py-3 text-sm text-slate-500">
              No matching localities. MVP covers 20 Bangalore neighborhoods.
            </div>
          )}
          {results.map((l) => (
            <button
              key={l.id}
              onClick={() => router.push(`/locality/${l.id}`)}
              className="w-full text-left px-4 py-2.5 hover:bg-white/5 border-t border-white/5 first:border-t-0 text-sm flex items-center justify-between"
            >
              <span className="text-slate-200">{l.canonical}</span>
              <span className="text-xs text-slate-500 truncate max-w-[50%]">
                {l.aliases.slice(0, 2).join(" · ")}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
