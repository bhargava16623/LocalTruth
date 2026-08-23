navigate(input.url || 'https://bangaloremirror.indiatimes.com/bangalore/civic');
try { wait('a[href*="articleshow"]'); } catch (e) {}
scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}
scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}
parse();
