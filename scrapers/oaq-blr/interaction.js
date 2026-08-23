navigate(input.url || 'https://oaq.notf.in/');

try {
  wait(
    '[data-testid*="monitor"], [class*="monitor"], [class*="station"], .marker, [class*="Marker"]',
  );
} catch (e) {}

scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}
scroll_to('bottom');
try { wait_page_idle(); } catch (e) {}

parse();
