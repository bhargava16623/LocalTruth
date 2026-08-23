import crypto from "node:crypto";
import { getDb, tx } from "@/lib/db";
import { classifyGated } from "@/lib/categorize";
import { tagLocalities } from "@/lib/localities";
import { recordRun } from "@/lib/scraping/drift";

export type NormalizedArticle = {
  url: string;
  title: string;
  body: string | null;
  published_at: string;
  source: string;
};

/**
 * Normalizes whatever a Bright Data collector returns into a stable shape.
 * We accept common field names (title/headline, body/content/text, url/link,
 * date/published_at/published/pubDate) so heals that rename fields still land.
 */
export function normalizeRow(row: Record<string, unknown>, source: string): NormalizedArticle | null {
  const pick = (...keys: string[]): string | null => {
    for (const k of keys) {
      const v = row[k];
      if (typeof v === "string" && v.trim().length > 0) return v.trim();
    }
    return null;
  };
  const url = pick(
    "url",
    "link",
    "article_url",
    "page_url",
    "canonical_url",
    "product_page_url",
  );
  const title = pick("title", "article_title", "headline", "name");
  const body = pick("body", "content", "text", "article_body", "description");
  const published_at =
    pick(
      "published_at",
      "date",
      "published",
      "pubDate",
      "publish_date",
      "publication_date",
      "timestamp",
    ) ?? new Date().toISOString();
  if (!url || !title) return null;
  return {
    url,
    title,
    body,
    published_at: normalizeDate(published_at),
    source,
  };
}

function normalizeDate(input: string): string {
  const cleaned = input
    .replace(/^(Last Updated|Published|Updated)\s*:?\s*/i, "")
    .replace(/\s+IST$/i, "")
    .trim();
  const d = new Date(cleaned);
  if (!Number.isNaN(d.getTime())) return d.toISOString();
  return new Date().toISOString();
}

export function articleId(source: string, url: string): string {
  return `${source}:${crypto.createHash("sha1").update(url).digest("hex").slice(0, 16)}`;
}

export type IngestSummary = {
  collector_id: string;
  source: string;
  received: number;
  new_articles: number;
  new_mentions: number;
  skipped: number;
};

export function ingestRows(
  collectorId: string,
  source: string,
  rows: unknown[],
): IngestSummary {
  const db = getDb();
  const insertArticle = db.prepare(
    `INSERT OR IGNORE INTO articles (id, collector_id, source, url, title, body, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertMention = db.prepare(
    `INSERT INTO mentions (article_id, locality_id, category, snippet)
     VALUES (?, ?, ?, ?)`,
  );
  const hasMention = db.prepare(
    `SELECT 1 FROM mentions WHERE article_id = ? AND locality_id = ? AND category = ?`,
  );

  let newArticles = 0;
  let newMentions = 0;
  let skipped = 0;

  tx(() => {
    for (const raw of rows) {
      if (!raw || typeof raw !== "object") {
        skipped++;
        continue;
      }
      const n = normalizeRow(raw as Record<string, unknown>, source);
      if (!n) {
        skipped++;
        continue;
      }
      const id = articleId(source, n.url);
      const info = insertArticle.run(
        id,
        collectorId,
        source,
        n.url,
        n.title,
        n.body,
        n.published_at,
      );
      if (Number(info.changes) > 0) newArticles++;

      const text = `${n.title}\n${n.body ?? ""}`;
      const localities = tagLocalities(text);
      const { category } = classifyGated(n.title, n.body ?? "");
      if (category === "other" || localities.length === 0) continue;
      for (const loc of localities) {
        const already = hasMention.get(id, loc.locality_id, category);
        if (already) continue;
        const snippet = extractSnippet(text, loc.match);
        insertMention.run(id, loc.locality_id, category, snippet);
        newMentions++;
      }
    }
  });

  recordRun(collectorId, source, rows.length);

  return {
    collector_id: collectorId,
    source,
    received: rows.length,
    new_articles: newArticles,
    new_mentions: newMentions,
    skipped,
  };
}

function extractSnippet(text: string, match: string, window = 120): string {
  const lower = text.toLowerCase();
  const idx = lower.indexOf(match.toLowerCase());
  if (idx === -1) return text.slice(0, window * 2);
  const start = Math.max(0, idx - window);
  const end = Math.min(text.length, idx + match.length + window);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return prefix + text.slice(start, end).replace(/\s+/g, " ").trim() + suffix;
}
