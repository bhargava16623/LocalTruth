/**
 * Serves a locally-mutated snapshot of a "Bangalore local news" page
 * on http://localhost:3939 so the break-heal-recover demo doesn't
 * depend on a real site restructure.
 *
 * Two endpoints:
 *   /before   — the "healthy" markup (classes match the scraper's selectors)
 *   /after    — the "redesigned" markup (classes renamed, structure moved)
 *
 * Point a Bright Data collector at /before, prove it works, then point
 * it at /after to force extraction to zero and trigger the heal loop.
 *
 * Run: npm run demo:break
 */
import http from "node:http";

const PORT = Number(process.env.DEMO_BREAK_PORT ?? "3939");

const ARTICLES = [
  {
    title: "Bellandur waterlogged again after 60mm downpour",
    body: "Bellandur Junction saw knee-deep flooding overnight. Residents blame encroached storm water drains.",
    date: "2025-08-01T14:00:00Z",
    url: "/news/bellandur-flood-aug",
  },
  {
    title: "Silk Board Junction underpass shut after flash flood",
    body: "Central Silk Board was inundated for the fourth time this year. BBMP officials arrived after four hours.",
    date: "2025-07-22T09:00:00Z",
    url: "/news/silk-board-underpass",
  },
  {
    title: "Koramangala 4th Block: FIR filed in molestation case",
    body: "A 24-year-old techie filed a police case alleging molestation near Koramangala 4th Block on Saturday night.",
    date: "2025-08-10T22:00:00Z",
    url: "/news/koramangala-fir",
  },
];

function renderBefore(): string {
  return `<!doctype html>
<html><head><title>Bangalore News · healthy</title></head>
<body>
  <main class="story-list">
    ${ARTICLES.map(
      (a) => `
      <article class="story-card">
        <h1 class="headline-story">${a.title}</h1>
        <div class="publish-date"><time datetime="${a.date}">${a.date}</time></div>
        <div class="story-content"><p>${a.body}</p></div>
        <a class="story-link" href="${a.url}">Read more</a>
      </article>`,
    ).join("\n")}
  </main>
</body></html>`;
}

function renderAfter(): string {
  // Everything the scraper expected has been renamed. This is the "break".
  return `<!doctype html>
<html><head><title>Bangalore News · redesigned</title></head>
<body>
  <section data-component="news-feed">
    ${ARTICLES.map(
      (a) => `
      <div data-story-card>
        <h2 data-story-title>${a.title}</h2>
        <time itemprop="datePublished">${a.date}</time>
        <div data-component="body"><p>${a.body}</p></div>
        <a data-story-link href="${a.url}">Read more</a>
      </div>`,
    ).join("\n")}
  </section>
</body></html>`;
}

const server = http.createServer((req, res) => {
  const url = req.url ?? "/";
  if (url.startsWith("/before")) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(renderBefore());
    return;
  }
  if (url.startsWith("/after")) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(renderAfter());
    return;
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><html><body>
    <h1>LocalTruth demo-break server</h1>
    <ul>
      <li><a href="/before">/before</a> — healthy markup (scraper works)</li>
      <li><a href="/after">/after</a> — redesigned markup (scraper breaks)</li>
    </ul>
    <p>Point a Bright Data collector at these URLs to stage a live break-heal-recover demo.</p>
  </body></html>`);
});

server.listen(PORT, () => {
  console.log(`demo-break server listening on http://localhost:${PORT}`);
  console.log(`  /before  — healthy markup`);
  console.log(`  /after   — mutated markup (renamed classes)`);
});
