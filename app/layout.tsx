import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "LocalTruth — Bangalore neighborhood safety index",
  description:
    "Citation-backed neighborhood scores for flood risk, women's safety, air quality, and water supply across Bangalore.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-ink text-slate-100 font-display antialiased">
        <header className="border-b border-white/5 bg-ink-soft/80 backdrop-blur sticky top-0 z-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-2 sm:gap-3 group min-w-0">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-accent animate-pulse flex-shrink-0" />
              <span className="font-semibold tracking-tight text-base sm:text-lg truncate">
                LocalTruth
              </span>
              <span className="hidden sm:inline text-xs uppercase tracking-widest text-slate-500 border border-white/10 rounded px-2 py-0.5">
                Bangalore
              </span>
            </Link>
            <nav className="flex items-center gap-3 sm:gap-6 text-sm">
              <Link
                href="/"
                className="text-slate-300 hover:text-white transition"
              >
                Score
              </Link>
              <Link
                href="/health"
                className="text-slate-300 hover:text-white transition whitespace-nowrap"
              >
                <span className="sm:hidden">Health</span>
                <span className="hidden sm:inline">Scraper Health</span>
              </Link>
              <a
                href="https://brightdata.com"
                target="_blank"
                rel="noreferrer"
                className="hidden md:inline text-slate-500 hover:text-slate-300 transition text-xs"
              >
                Powered by Bright Data
              </a>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 sm:px-6 py-10 text-xs text-slate-500 border-t border-white/5 mt-16">
          Every score links back to source articles. Methodology:
          time-decayed, volume-normalized news-mention rates with
          Bayesian shrinkage and a minimum-mentions floor. Data collected
          by custom Bright Data Scraper Studio collectors that
          regenerate their extraction logic when target sites change
          layout.
        </footer>
      </body>
    </html>
  );
}
