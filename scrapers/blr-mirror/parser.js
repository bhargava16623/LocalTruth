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
  if (title.length < 15) return;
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
