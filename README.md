# LocalTruth

A citation-backed neighborhood safety index for Bangalore. Twenty
localities are scored on four pillars — flood risk, women's safety, air
quality, and water supply — from local news, sensor data, and
OpenStreetMap. Every score links back to the source article that fed
it.

The ingest pipeline is powered by custom Bright Data Scraper Studio
collectors that regenerate their own selectors when a source site
changes layout, using a durable plain-language field spec instead of
brittle CSS.

## Features

- Four-pillar composite score per locality (flood, safety, air, water),
  weighted average of pillars with sufficient data.
- Live AQI card sourced from OAQ hyperlocal PM2.5 sensors.
- Neighborhood-access overlay: nearest Namma Metro station, schools /
  hospitals / markets / malls within radius, with emergency-services
  flag on hospitals.
- Severity-tiered keyword classifier with headline boosting, negation
  handling, and a confidence gate.
- Fuzzy locality tagging with Damerau-Levenshtein matching and a
  Bangalore-context filter to reject look-alike matches in other cities.
- Bayesian shrinkage on share-of-city rates so sparse categories don't
  produce misleading scores.
- Source-diversity badge and per-citation freshness chip so
  corroboration and recency are visible at a glance.
- Break-heal-recover walkthrough that drives the health dashboard
  through the full self-healing cycle, optionally invoking the real
  `bdata scraper heal` CLI.

## Architecture

```
                       Bright Data
                       Scraper Studio
                       ┌──────────────────┐
        news articles  │ c_toi_bangalore  │  deployed
                       │ c_deccan_herald  │  deployed
                       │ c_the_hindu_blr  │  deployed
                       │ c_citizen_matters│  prepared
                       │ c_bangalore_mrr  │  prepared
        AQI readings   │ c_oaq_browser    │  prepared
                       └────────┬─────────┘
                                │
                                ▼
                          ingest layer
                          normalize → SQLite
                                │
                                ▼
                          classify
                          severity tiers · headline boost ·
                          negation · confidence gate
                                │
                                ▼
                          tag localities
                          fuzzy · word-boundary ·
                          Bangalore context
                                │
                                ▼
                          score
                          time-decay (18-mo half-life) ·
                          Bayesian shrinkage · pillar weights
                                │
                                ▼
                          Next.js UI
                          every score links to source
```

Three collectors (`c_mt414101nz4t96187`, `c_mt414ejecxeztjwgl`,
`c_mt415gpg5xbbgn1hb`) are deployed against Bright Data Scraper Studio
today. Three additional collectors are prepared — field spec, parser
code, and interaction code are checked in under
[`scrapers/`](scrapers/) — with seed data modeling the expected output
until they are deployed. The `/health` page shows the deployment state
of each collector explicitly.

## Self-healing loop

Each collector is created with a plain-language field spec, e.g.

> Every Bangalore city news article's title, publication date, full
> body text, and mentioned locality names.

When a target site changes layout and extraction falls to zero rows,
the drift monitor flips the collector status to `drift`. The pipeline
invokes

```
bdata scraper heal <collector_id> "<description>"
```

which regenerates the extraction against the same field spec. A
proposed selector diff surfaces in the health dashboard with Approve
and Reject actions bound to `bdata scraper approve <collector_id>`.
The Collector ID never changes, so downstream ingest, scoring, and UI
require no code changes.

## Scoring methodology

**Classification.** Each keyword carries a severity tier
(tier-1 = 3×, tier-2 = 2×, tier-3 = 1×). Matches inside the article
headline are boosted 2×. Matches preceded within 30 characters by a
negation token (`no`, `not`, `denied`, `refuted`, `without`, `absence
of`, `ruled out`, `deny/denies/denying`) are zero-weighted. Each
article gets a top-category score and a confidence value equal to
`1 − runner_up_score / top_score`, clamped to `[0, 1]`. Articles below
`score ≥ 2` or `confidence ≥ 0.15` fall through to `other` and produce
no mention. Implementation: [`lib/categorize.ts`](lib/categorize.ts).

**Locality resolution.** Exact canonical match scores 1.0; exact alias
0.9; fuzzy match (edit distance 1) 0.7; fuzzy (edit distance 2) 0.5.
An article-level context factor subtracts 0.3 if no Bangalore signal
is present, or 0.5 if an anti-context token (another metro name) is
present with no Bangalore signal. Matches below `0.6` are dropped.
Implementation: [`lib/localities.ts`](lib/localities.ts).

**Time decay.** Every mention is weighted by
`exp(-ln(2) · age_days / 548)` — an 18-month half-life.
Implementation: [`lib/scoring/decay.ts`](lib/scoring/decay.ts).

**Bayesian shrinkage.** Raw share of city mentions
(`n_locality / n_city`) is unreliable for small city corpora. Instead
the pipeline uses the posterior mean of a Beta(α, β) prior:

```
posterior_share = (n_locality + α) / (n_city + α + β)
```

with `α = 2` and `β = 2 · (N_LOCALITIES − 1)` so the prior expected
share is exactly `1 / N_LOCALITIES`. Both raw and shrunk shares are
shown side by side in the UI. Implementation:
[`lib/scoring/normalize.ts`](lib/scoring/normalize.ts).

**Composite.** Weighted average across pillars that clear a two-mention
floor. Weights: safety 1.2, water 1.1, flood 1.0, air 0.8.
Implementation: [`lib/scoring/compose.ts`](lib/scoring/compose.ts).

## Setup

```bash
npm install
cp .env.example .env.local
npm run seed
npm run dev
```

Then open <http://localhost:3000/>.

### Environment variables

`.env.local` accepts:

```
BRIGHTDATA_API_TOKEN=<your token>
COLLECTOR_TOI_BANGALORE=<c_...>
COLLECTOR_DECCAN_HERALD=<c_...>
COLLECTOR_THE_HINDU_BLR=<c_...>
COLLECTOR_OAQ_BLR=<c_...>
COLLECTOR_CITIZEN_MATTERS_BLR=<c_...>
COLLECTOR_BLR_MIRROR=<c_...>
DEMO_MODE=1
```

Any collector environment variable left at its `c_replace_me_*` default
is rendered on the health page as `prepared · not deployed` with
controls disabled. Deploying it in Bright Data Studio and pasting the
returned ID into `.env.local` flips the state.

### Deploying the prepared collectors

The three prepared collectors have their field spec, interaction code
and parser code documented under [`scrapers/`](scrapers/):

- [`scrapers/oaq-blr.md`](scrapers/oaq-blr.md) — OAQ air-quality
  Browser worker
- [`scrapers/citizen-matters-blr.md`](scrapers/citizen-matters-blr.md)
  — Citizen Matters Bengaluru civic reporting
- [`scrapers/blr-mirror.md`](scrapers/blr-mirror.md) — Bangalore Mirror

For fast heal invocations from the app, install the Bright Data CLI
globally:

```bash
npm install -g @brightdata/cli
bdata login
```

Otherwise the pipeline falls back to `npx -y -p @brightdata/cli`
which incurs a cold-start delay.

## Scripts

```
npm run dev            Next.js dev server
npm run build          production build
npm run seed           populate SQLite from synthetic + modeled rows
npm run cron           schedule collector triggers and drift checks
npm run demo:recorded  scripted break → heal → recover walkthrough
npm run demo:recorded -- --real
                       same walkthrough, invoking real bdata CLI in
                       step 3 (falls back to scripted diff on failure)
npm test               vitest run
npm run test:watch     vitest watch mode
```

## Testing

```bash
npm test
```

Twenty-three unit tests across three modules:

- `tests/normalize.test.ts` — Bayesian shrinkage math, prior mean,
  convergence to raw share, edge cases (7 tests).
- `tests/categorize.test.ts` — pillar routing, headline boost, negation
  handling, confidence gate (9 tests).
- `tests/localities.test.ts` — fuzzy matching, context detection,
  anti-context rejection (7 tests).

## Repo layout

```
app/                 Next.js App Router pages + API routes
components/          React client components
lib/
  categorize.ts      severity-tiered classifier
  localities.ts     fuzzy locality tagger
  config.ts          collector registry
  db.ts              SQLite bootstrap + schema
  amenities.ts       OSM amenity utilities
  metro.ts           Namma Metro utilities
  scoring/
    decay.ts         exponential time decay
    normalize.ts     Bayesian shrinkage + rate-to-score curve
    compose.ts       per-locality composite score
  scraping/
    ingest.ts        normalize → SQLite writes
    trigger.ts       Bright Data trigger wrapper
    heal.ts          Bright Data heal / approve wrappers
    drift.ts         run-count based drift monitor
    aqi.ts           OAQ reading ingest + nearest-locality lookup
scrapers/            deployment docs for prepared collectors
scripts/
  seed.ts            seed SQLite with modeled rows
  cron.ts            scheduled trigger + drift check runner
  demo-recorded.ts   scripted break-heal-recover walkthrough
  ingest-file.ts     ingest a raw scraper JSON dump
tests/               vitest unit tests
data/
  localities.json    20 tracked Bangalore localities + aliases
  metro-stations.json  82 Namma Metro stations (from OSM Overpass)
  amenities.json     3,892 amenities (from OSM Overpass)
```

## License

MIT.
