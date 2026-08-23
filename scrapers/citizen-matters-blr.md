# Citizen Matters — Bengaluru — Bright Data collector

**Source**: [Citizen Matters Bengaluru tag](https://citizenmatters.in/tag/bengaluru/)
**Worker type**: Code (server-rendered, simple markup)
**Env var**: `COLLECTOR_CITIZEN_MATTERS_BLR`

## Purpose

Citizen Matters is a civic-journalism publication whose coverage
skews to water, lakes, groundwater, BWSSB, and infrastructure —
categories the other news collectors under-cover. Articles are
data-driven rather than event-driven, which retains more weight under
the 18-month time-decay curve.

Reference article: [What data says about Bengaluru's alternatives to Cauvery water](https://citizenmatters.in/bengaluru-cauvery-river-water-supply/)
— a 2,500-word data feature mentioning Bellandur, Hebbal, BWSSB,
groundwater, tank encroachment, and multiple ward-level solutions in
a single piece.

## Field spec (paste into `bdata scraper create`)

```
For every Citizen Matters Bengaluru article listed under the Bengaluru
tag: the article title, canonical URL, publication date (ISO), byline,
the full article body text (not the excerpt), a comma-separated list of
Bangalore locality names mentioned in the body, and the primary civic
topic ("water", "flood", "governance", "infrastructure", "environment").
Paginate through at least the first 5 pages of the tag archive.
Return one row per article.
```

## Interaction code

```javascript
navigate(input.url || 'https://citizenmatters.in/tag/bengaluru/');
try { wait('article, .post, h2 a[href*="citizenmatters.in"]'); } catch (e) {}
scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}
parse();
```

## Parser code

```javascript
let data = [];
$('article, .post-block, .type-post').each(function () {
  let $a = $(this).find('h2 a, h3 a, .entry-title a').first();
  let url = $a.attr('href');
  if (!url) return;
  let title = ($a.text() || '').trim();
  let date = $(this).find('time, .published, .post-date').attr('datetime')
    || $(this).find('time, .published, .post-date').text();
  let body = $(this).find('.entry-content, .post-content, .entry-summary').text().trim();
  data.push({
    url: url,
    title: title,
    body: body,
    published_at: date || '',
  });
});
return data;
```

## To activate

1. `bdata scraper create --spec-file scrapers/citizen-matters-blr.md`
2. Paste the Interaction + Parser blocks in Scraper Studio
3. Copy the new Collector ID → `.env.local` under `COLLECTOR_CITIZEN_MATTERS_BLR=`
4. `npm run seed` to reseed with the sample rows, then flip `DEMO_MODE=0`

## Self-healing behavior

If Citizen Matters reskins the theme (they've done it twice in five years),
`bdata scraper heal` regenerates the parser from the field spec above.
Because the spec is anchored to concepts ("article title", "body text",
"publication date") rather than CSS classes, healing needs no
intervention from us.
