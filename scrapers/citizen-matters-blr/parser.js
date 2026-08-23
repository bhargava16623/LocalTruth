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
