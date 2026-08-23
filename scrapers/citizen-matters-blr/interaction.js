navigate(input.url || 'https://citizenmatters.in/tag/bengaluru/');
try { wait('article, .post, h2 a[href*="citizenmatters.in"]'); } catch (e) {}
scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}
parse();
