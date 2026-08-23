/**
 * Wraps Bright Data's Data Collector trigger endpoint.
 *
 *   POST https://api.brightdata.com/dca/trigger?collector=<c_id>
 *   Authorization: Bearer <BRIGHTDATA_API_TOKEN>
 *   Content-Type: application/json
 *   Body: [{ "url": "..." }] for URL-based, or [{ "keyword": "..." }] for Search
 *
 * Bright Data returns { response_id, ... } which we then poll for JSON output.
 */

export type TriggerInput =
  | { kind: "url"; urls: string[] }
  | { kind: "keyword"; keywords: string[] };

export type TriggerResult = {
  ok: boolean;
  responseId?: string;
  error?: string;
  rawResponse?: unknown;
};

export type FetchDatasetResult = {
  ok: boolean;
  rows?: unknown[];
  error?: string;
  status?: "ready" | "running" | "failed";
};

const BASE = "https://api.brightdata.com";

function auth() {
  const token = process.env.BRIGHTDATA_API_TOKEN;
  if (!token) {
    throw new Error(
      "BRIGHTDATA_API_TOKEN missing. Run `bdata login` and copy the token to .env.local.",
    );
  }
  return { Authorization: `Bearer ${token}` };
}

export async function triggerCollector(
  collectorId: string,
  input: TriggerInput,
): Promise<TriggerResult> {
  try {
    const body =
      input.kind === "url"
        ? input.urls.map((url) => ({ url }))
        : input.keywords.map((keyword) => ({ keyword }));

    const res = await fetch(`${BASE}/dca/trigger?collector=${collectorId}`, {
      method: "POST",
      headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as {
      response_id?: string;
      collection_id?: string;
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, error: json.error ?? `HTTP ${res.status}` };
    }
    return {
      ok: true,
      responseId: json.response_id ?? json.collection_id,
      rawResponse: json,
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function fetchDataset(
  responseId: string,
): Promise<FetchDatasetResult> {
  try {
    const res = await fetch(
      `${BASE}/dca/dataset?response_id=${responseId}&format=json`,
      { headers: { ...auth() } },
    );
    if (res.status === 202) {
      return { ok: true, status: "running" };
    }
    if (!res.ok) {
      return {
        ok: false,
        status: "failed",
        error: `HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as unknown;
    return {
      ok: true,
      status: "ready",
      rows: Array.isArray(json) ? json : [json],
    };
  } catch (err) {
    return { ok: false, status: "failed", error: (err as Error).message };
  }
}

/**
 * Convenience: trigger + poll until ready, up to `timeoutMs`.
 */
export async function triggerAndAwait(
  collectorId: string,
  input: TriggerInput,
  { timeoutMs = 120_000, intervalMs = 4_000 }: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<FetchDatasetResult & { responseId?: string }> {
  const t = await triggerCollector(collectorId, input);
  if (!t.ok || !t.responseId) {
    return { ok: false, error: t.error ?? "no response_id" };
  }
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const r = await fetchDataset(t.responseId);
    if (r.status === "ready") return { ...r, responseId: t.responseId };
    if (r.status === "failed") return { ...r, responseId: t.responseId };
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return {
    ok: false,
    status: "failed",
    error: "Timed out waiting for dataset",
    responseId: t.responseId,
  };
}
