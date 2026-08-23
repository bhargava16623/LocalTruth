import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "local.db");

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

declare global {
  // eslint-disable-next-line no-var
  var __localtruth_db: DatabaseSync | undefined;
}

function open(): DatabaseSync {
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  initSchema(db);
  return db;
}

export function getDb(): DatabaseSync {
  if (!global.__localtruth_db) global.__localtruth_db = open();
  return global.__localtruth_db;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      collector_id TEXT NOT NULL,
      source TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      body TEXT,
      published_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published_at);
    CREATE INDEX IF NOT EXISTS idx_articles_collector ON articles(collector_id);

    CREATE TABLE IF NOT EXISTS mentions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      article_id TEXT NOT NULL,
      locality_id TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('flood', 'safety', 'air', 'water', 'other')),
      snippet TEXT,
      FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_mentions_locality ON mentions(locality_id);
    CREATE INDEX IF NOT EXISTS idx_mentions_category ON mentions(category);
    CREATE INDEX IF NOT EXISTS idx_mentions_article ON mentions(article_id);

    CREATE TABLE IF NOT EXISTS scraper_health (
      collector_id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      last_run_at TEXT,
      last_row_count INTEGER DEFAULT 0,
      baseline_row_count INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'unknown' CHECK(status IN ('healthy', 'drift', 'healing', 'pending_approval', 'unknown')),
      last_error TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS heal_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collector_id TEXT NOT NULL,
      triggered_at TEXT NOT NULL DEFAULT (datetime('now')),
      description TEXT NOT NULL,
      proposed_diff TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'auto')),
      resolved_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_heal_collector ON heal_events(collector_id);

    CREATE TABLE IF NOT EXISTS aqi_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collector_id TEXT NOT NULL,
      monitor_id TEXT NOT NULL,
      monitor_name TEXT NOT NULL,
      locality_id TEXT,
      lat REAL,
      lng REAL,
      aqi INTEGER NOT NULL,
      pm25 REAL,
      pm10 REAL,
      reading_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(monitor_id, reading_at)
    );

    CREATE INDEX IF NOT EXISTS idx_aqi_locality ON aqi_readings(locality_id);
    CREATE INDEX IF NOT EXISTS idx_aqi_reading_at ON aqi_readings(reading_at);
  `);
}

/** Runs `fn` inside an explicit BEGIN/COMMIT/ROLLBACK transaction. */
export function tx<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const out = fn(db);
    db.exec("COMMIT");
    return out;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export type ArticleRow = {
  id: string;
  collector_id: string;
  source: string;
  url: string;
  title: string;
  body: string | null;
  published_at: string;
  fetched_at: string;
};

export type MentionRow = {
  id: number;
  article_id: string;
  locality_id: string;
  category: "flood" | "safety" | "air" | "water" | "other";
  snippet: string | null;
};

export type ScraperHealthRow = {
  collector_id: string;
  source: string;
  last_run_at: string | null;
  last_row_count: number;
  baseline_row_count: number;
  status: "healthy" | "drift" | "healing" | "pending_approval" | "unknown";
  last_error: string | null;
  updated_at: string;
};

export type HealEventRow = {
  id: number;
  collector_id: string;
  triggered_at: string;
  description: string;
  proposed_diff: string | null;
  status: "pending" | "approved" | "rejected" | "auto";
  resolved_at: string | null;
};

export type AqiReadingRow = {
  id: number;
  collector_id: string;
  monitor_id: string;
  monitor_name: string;
  locality_id: string | null;
  lat: number | null;
  lng: number | null;
  aqi: number;
  pm25: number | null;
  pm10: number | null;
  reading_at: string;
  fetched_at: string;
};
