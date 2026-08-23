# LocalTruth

A citation-backed neighborhood safety index for Bangalore. Twenty
localities are scored on four pillars — flood risk, women's safety, air
quality, and water supply — from local news, sensor data, and
OpenStreetMap. Every score links back to the source article that fed it.

The ingest pipeline is powered by custom Bright Data Scraper Studio
collectors that regenerate their own extraction logic when a source
site changes layout, using a durable plain-language field spec instead
of brittle CSS selectors.

## Table of contents

- [Architecture](#architecture)
- [Scoring methodology](#scoring-methodology)
- [Self-healing scrapers](#self-healing-scrapers)
- [Setup](#setup)
- [Environment variables](#environment-variables)
- [Deploying the prepared collectors](#deploying-the-prepared-collectors)
- [Scripts](#scripts)
- [Testing](#testing)
- [Repository layout](#repository-layout)
- [License](#license)

## Architecture

```
                       Bright Data
                       Scraper Studio
                       +----------------+
        news articles  | toi-bangalore  | deployed
                       | deccan-herald  | deployed
                       | the-hindu-blr  | deployed
                       | citizen-matters| prepared
                       | blr-mirror     | prepared
        AQI readings   | oaq-blr        | prepared
                       +-------+--------+
                               |
                               v
                         ingest layer
                         normalize -> SQLite
                               |
                               v
                         classifier
                         severity tiers, headline boost,
                         negation gate, confidence gate
                               |
                               v
                         locality tagger
                         fuzzy match, word boundary,
                         Bangalore-context filter
                               |
                               v
                         scoring
                         time decay (18-mo half-life),
                         Bayesian shrinkage, pillar weights
                               |
                               v
                         Next.js UI
                         every score links to source
```

Three collectors are deployed against Bright Data Scraper Studio today.
Three additional collectors are prepared: their field spec,
interaction code, and parser code are checked in under
[`scrapers/`](scrapers/), and seed data models the expected output.
The health page shows the deployment state of each collector
explicitly.

## Scoring methodology

### Classification

Each keyword is graded on a three-tier severity scale:

| Tier | Weight | Examples                                     |
| ---- | ------ | -------------------------------------------- |
| 1    | 3.0    | murder, rape, drown, flash flood, no water   |
| 2    | 2.0    | assault, waterlog, water shortage, smog      |
| 3    | 1.0    | harass, heavy rain, cauvery water, haze      |

Matches inside the article headline are boosted 2×. Matches preceded
within 30 characters by a negation token (`no`, `not`, `denied`,
`refuted`, `without`, `absence of`, `ruled out`, or any form of `deny`)
are zero-weighted.

Each article receives a top-category score and a confidence value
`1 - runner_up_score / top_score`, clamped to `[0, 1]`. Articles below
`score >= 2` or `confidence >= 0.15` fall through to `other` and produce
no mention.

Source: [`lib/categorize.ts`](lib/categorize.ts).

### Locality resolution

| Match type                         | Base confidence |
| ---------------------------------- | --------------- |
| Exact canonical name               | 1.0             |
| Exact alias                        | 0.9             |
| Fuzzy match (edit distance 1)      | 0.7             |
| Fuzzy match (edit distance 2)      | 0.5             |

The article-level context factor subtracts:

- 0.3 when no Bangalore signal is present in the article
- 0.5 when an anti-context token (another metro name) is present with
  no Bangalore signal

Matches below 0.6 are dropped. Fuzzy matching uses bounded
Damerau-Levenshtein distance with a first-letter gate.

Source: [`lib/localities.ts`](lib/localities.ts).

### Time decay

Every mention is weighted by

```
exp(-ln(2) * age_days / 548)
```

giving an 18-month half-life. Source:
[`lib/scoring/decay.ts`](lib/scoring/decay.ts).

### Bayesian shrinkage

Raw share of city mentions (`n_locality / n_city`) is unreliable for
small city corpora. The scorer uses the posterior mean of a Beta(α, β)
prior instead:

```
posterior_share = (n_locality + α) / (n_city + α + β)
```

with `α = 2` and `β = 2 * (N_LOCALITIES - 1) = 38` so that the prior
expected share is exactly `1 / N_LOCALITIES = 1 / 20`. Both raw and
shrunk shares are exposed in the UI. Source:
[`lib/scoring/normalize.ts`](lib/scoring/normalize.ts).

### Composite

Weighted average across pillars that clear a two-mention floor.
Weights: safety 1.2, water 1.1, flood 1.0, air 0.8. Source:
[`lib/scoring/compose.ts`](lib/scoring/compose.ts).

## Self-healing scrapers

Each collector is created with a plain-language field spec, for
example:

> Every Bangalore city news article's title, publication date, full
> body text, and mentioned locality names.

When a target site changes layout and extraction falls to zero rows,
the drift monitor flips the collector's status to `drift`. The
pipeline invokes:

```
bdata scraper heal <collector_id> "<description>"
```

which regenerates the extraction against the same field spec. The
proposed selector diff surfaces in the health dashboard with Approve
and Reject actions bound to `bdata scraper approve <collector_id>`.
The Collector ID never changes, so downstream ingest, scoring, and UI
require no code changes when a source site is redesigned.

## Setup

Requirements: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env.local
npm run seed
npm run dev
```

Open <http://localhost:3000/>.

## Environment variables

`.env.local` accepts:

```
BRIGHTDATA_API_TOKEN=<token>

COLLECTOR_TOI_BANGALORE=<c_...>
COLLECTOR_DECCAN_HERALD=<c_...>
COLLECTOR_THE_HINDU_BLR=<c_...>
COLLECTOR_OAQ_BLR=<c_...>
COLLECTOR_CITIZEN_MATTERS_BLR=<c_...>
COLLECTOR_BLR_MIRROR=<c_...>

DEMO_MODE=1
```

Any collector variable left at its `c_replace_me_*` default is
rendered on the health page as `prepared, not deployed` with controls
disabled. Deploying it in Bright Data Studio and pasting the returned
ID into `.env.local` flips the state.

## Deploying the prepared collectors

The three prepared collectors are documented under
[`scrapers/`](scrapers/) — one directory per collector, each with:

- `spec.txt` — the plain-language field spec to paste into
  `bdata scraper create`
- `interaction.js` — Scraper Studio interaction code
- `parser.js` — Scraper Studio parser code

To deploy one:

```bash
bdata login
bdata scraper create \
  --url <source_url> \
  --field-spec "$(cat scrapers/<collector>/spec.txt)"
```

Then paste the returned Collector ID into `.env.local` and copy the
interaction + parser code into the Scraper Studio web IDE.

For fast heal invocations from the app, install the Bright Data CLI
globally:

```bash
npm install -g @brightdata/cli
```

Otherwise the pipeline falls back to `npx -y -p @brightdata/cli`,
which incurs a first-invocation cold start.

## Scripts

| Command                         | Purpose                                                     |
| ------------------------------- | ----------------------------------------------------------- |
| `npm run dev`                   | Next.js development server                                  |
| `npm run build`                 | Production build                                            |
| `npm run seed`                  | Populate SQLite with modeled rows                           |
| `npm run cron`                  | Trigger + drift-check loop on a cron schedule               |
| `npm run demo:break`            | Local HTTP server serving healthy and broken markup         |
| `npm run demo:heal`             | Invoke `bdata scraper heal` on one collector                |
| `npm run demo:recorded`         | Scripted break-heal-recover walkthrough                     |
| `npm run demo:recorded -- --real` | Same walkthrough, invoking the real Bright Data CLI       |
| `npm run ingest`                | Ingest a JSON dump into SQLite                              |
| `npm test`                      | Run the vitest suite                                        |
| `npm run test:watch`            | Vitest in watch mode                                        |

## Testing

```bash
npm test
```

Twenty-three unit tests across three modules:

- `tests/normalize.test.ts` — Bayesian shrinkage math and rate-to-score
  monotonicity.
- `tests/categorize.test.ts` — pillar routing, headline boost, negation
  handling, confidence gate.
- `tests/localities.test.ts` — fuzzy matching, Bangalore-context
  detection, anti-context rejection.

## Repository layout

```
app/                    Next.js App Router pages + API routes
components/             React client components
lib/
  categorize.ts         severity-tiered classifier
  localities.ts         fuzzy locality tagger + context detection
  config.ts             collector registry
  db.ts                 SQLite bootstrap + schema
  amenities.ts          OSM amenity utilities
  metro.ts              Namma Metro utilities
  scoring/
    decay.ts            exponential time decay
    normalize.ts        Bayesian shrinkage + rate-to-score curve
    compose.ts          per-locality composite score
  scraping/
    ingest.ts           row normalization + SQLite writes
    trigger.ts          Bright Data trigger + dataset polling
    heal.ts             `bdata scraper heal / approve` wrappers
    drift.ts            row-count based drift monitor
    aqi.ts              OAQ reading ingest + nearest-locality lookup
scrapers/               field spec + interaction + parser per collector
scripts/
  seed.ts               seed SQLite with modeled rows
  cron.ts               scheduled trigger + drift-check runner
  demo-break.ts         local HTTP server for a staged break
  demo-heal.ts          one-shot heal invocation
  demo-recorded.ts      scripted break-heal-recover walkthrough
  ingest-file.ts        ingest a JSON dump
  refresh-live.ps1      run each deployed collector once
tests/                  vitest unit tests
data/
  localities.json       20 tracked Bangalore localities + aliases
  metro-stations.json   Namma Metro stations from OSM Overpass
  amenities.json        schools, hospitals, markets, malls from OSM
```

## License

MIT.
