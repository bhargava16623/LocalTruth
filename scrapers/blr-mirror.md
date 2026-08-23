# Bangalore Mirror — Bright Data collector

**Source**: [Bangalore Mirror](https://bangaloremirror.indiatimes.com/bangalore/)
**Worker type**: Code (Times Group standard SSR template)
**Env var**: `COLLECTOR_BLR_MIRROR`

## Purpose

Bangalore Mirror is a hyperlocal tabloid with dense per-locality crime,
flood, and civic-complaint coverage. It regularly names specific
junctions and blocks (e.g. "HAL 2nd Stage", "Kalyan Nagar Ring Road",
"Doddanekkundi"), which is well-suited to the fuzzy locality tagger.

Reference article: [1 cm of rain can cause floods in Bengaluru](https://bangaloremirror.indiatimes.com/bangalore/others/1-cm-of-rain-can-cause-floods-in-bengaluru/articleshow/99416059.cms)
— a KSNDMC/BBMP report identifying 226 flood-prone points, naming
Bellandur, KR Puram, ITPB, HAL, and Doddanekkundi in a single piece.

Bangalore Mirror shares the Times Internet SSR template with the Times
of India, so this collector's parser is a near-copy of the TOI
collector's.

## Field spec (paste into `bdata scraper create`)

```
For every Bangalore Mirror article on the Bangalore section
(bangalore/civic, bangalore/crime, bangalore/others): the article
headline, canonical URL, publication date (ISO), the byline, the full
article body text, and every Bangalore locality name mentioned in the
body. Paginate through the section listing at least 2 deep.
Return one row per article.
```

## Interaction code

```javascript
navigate(input.url || 'https://bangaloremirror.indiatimes.com/bangalore/civic');
try { wait('a[href*="articleshow"]'); } catch (e) {}
scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}
scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}
parse();
```

## Parser code

```javascript
let data = [];
let seen = {};
$('a[href*="articleshow"]').each(function () {
  let href = $(this).attr('href') || '';
  if (!href) return;
  if (href.indexOf('http') !== 0) {
    href = 'https://bangaloremirror.indiatimes.com' + href;
  }
  if (seen[href]) return;
  seen[href] = 1;
  let title = ($(this).attr('title') || $(this).text() || '').trim();
  if (title.length < 15) return; // skip nav links
  let $card = $(this).closest('li, article, .card, .story');
  let body = $card.find('p, .synopsis, .summary').text().trim();
  let date = $card.find('time, .date, .story-date').attr('datetime')
    || $card.find('time, .date, .story-date').text() || '';
  data.push({
    url: href,
    title: title,
    body: body,
    published_at: date,
  });
});
return data;
```

## To activate

1. `bdata scraper create --spec-file scrapers/blr-mirror.md`
2. Paste the Interaction + Parser blocks in Scraper Studio
3. Copy the new Collector ID → `.env.local` under `COLLECTOR_BLR_MIRROR=`
4. `npm run seed` (uses the bundled realistic seed rows), then flip
   `DEMO_MODE=0` when you're ready to hit real Bright Data

## Self-healing behavior

Because Bangalore Mirror runs on the same Times template as TOI, when
either site rev's the layout, `bdata scraper heal` regenerates parsers
for both from the field spec. Collector IDs stay stable — downstream
`ingest.ts` never notices.
