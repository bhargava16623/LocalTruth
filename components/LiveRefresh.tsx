"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/**
 * Client-side polling refresher for the /health page during the scripted
 * break-heal-recover demo. Activate with `?live=1` in the URL.
 * Uses `router.refresh()` so the server component re-fetches without
 * losing scroll/state and without triggering a full page reload.
 */
export default function LiveRefresh({ intervalMs = 1500 }: { intervalMs?: number }) {
  const router = useRouter();
  const params = useSearchParams();
  const enabled = params?.get("live") === "1";
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      router.refresh();
      setTick((n) => n + 1);
    }, intervalMs);
    return () => clearInterval(id);
  }, [enabled, intervalMs, router]);

  if (!enabled) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 chip text-accent-good border-accent-good/30 bg-accent-good/10 shadow-lg">
      <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
      LIVE · refresh #{tick}
    </div>
  );
}
