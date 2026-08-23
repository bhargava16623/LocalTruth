"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CollectorConfig } from "@/lib/config";

type Props = {
  collector: CollectorConfig;
  status: string;
};

type LastAction = {
  kind: "trigger" | "heal" | "approve" | "reject" | "break";
  message: string;
  ok: boolean;
};

export default function HealthControls({ collector, status }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [last, setLast] = useState<LastAction | null>(null);
  const [description, setDescription] = useState(
    `Extraction returning empty — article title/body selectors on ${collector.source} appear broken.`,
  );
  const disabled = !collector.deployed;

  async function call(path: string, body: object): Promise<{ ok: boolean; message: string }> {
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      return {
        ok: res.ok && json.ok !== false,
        message: json.message ?? json.error ?? `HTTP ${res.status}`,
      };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  }

  function refresh(kind: LastAction["kind"], r: { ok: boolean; message: string }) {
    setLast({ kind, ok: r.ok, message: r.message });
    startTransition(() => router.refresh());
  }

  return (
    <div className="w-full md:w-72 space-y-2">
      {disabled && (
        <div className="text-[11px] px-2 py-1.5 rounded border border-accent-warn/30 bg-accent-warn/10 text-accent-warn">
          Controls disabled — no Bright Data collector deployed against this
          ID yet. Create it in Studio using{" "}
          <code>scrapers/{collector.label}.md</code>.
        </div>
      )}
      <button
        className="btn w-full justify-center"
        disabled={pending || disabled}
        onClick={async () => {
          const r = await call(`/api/trigger/${collector.id}`, {});
          refresh("trigger", r);
        }}
      >
        Trigger run
      </button>

      <textarea
        className="w-full rounded-lg border border-white/10 bg-ink-muted px-3 py-2 text-xs text-slate-200 min-h-[80px] focus:outline-none focus:border-accent/50 disabled:opacity-50"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        disabled={disabled}
      />
      <button
        className="btn-warn w-full justify-center"
        disabled={pending || disabled}
        onClick={async () => {
          const r = await call(`/api/heal`, {
            collectorId: collector.id,
            description,
          });
          refresh("heal", r);
        }}
      >
        Heal this scraper
      </button>

      {status === "pending_approval" && !disabled && (
        <div className="grid grid-cols-2 gap-2">
          <button
            className="btn-good justify-center"
            disabled={pending}
            onClick={async () => {
              const r = await call(`/api/approve`, {
                collectorId: collector.id,
                reject: false,
              });
              refresh("approve", r);
            }}
          >
            Approve
          </button>
          <button
            className="btn-bad justify-center"
            disabled={pending}
            onClick={async () => {
              const r = await call(`/api/approve`, {
                collectorId: collector.id,
                reject: true,
              });
              refresh("reject", r);
            }}
          >
            Reject
          </button>
        </div>
      )}

      <button
        className="btn w-full justify-center text-xs"
        disabled={pending || disabled}
        onClick={async () => {
          const r = await call(`/api/demo-break`, {
            collectorId: collector.id,
          });
          refresh("break", r);
        }}
      >
        Simulate break (demo)
      </button>

      {last && (
        <div
          className={`text-xs px-2 py-1.5 rounded border ${last.ok ? "border-accent-good/30 bg-accent-good/10 text-accent-good" : "border-accent-bad/30 bg-accent-bad/10 text-accent-bad"}`}
        >
          {last.kind}: {last.message}
        </div>
      )}
    </div>
  );
}
