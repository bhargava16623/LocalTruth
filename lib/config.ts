export type CollectorConfig = {
  id: string;
  source: string;
  label: string;
  kind: "url" | "keyword" | "aqi";
  defaultInput: string[];
  fieldSpec: string;
  /**
   * True when a Bright Data Studio collector exists behind this ID.
   * False when only the field spec, parser code, and interaction code
   * are checked in under `scrapers/` but no collector is deployed;
   * seeded rows model the expected output in that case.
   */
  deployed: boolean;
};

/** Resolves collector configs from env vars, with placeholder fallbacks. */
export function getCollectors(): CollectorConfig[] {
  const raw: Omit<CollectorConfig, "deployed">[] = [
    {
      id: process.env.COLLECTOR_TOI_BANGALORE ?? "c_replace_me_toi",
      source: "Times of India — Bengaluru",
      label: "toi-bangalore",
      kind: "url",
      defaultInput: ["https://timesofindia.indiatimes.com/city/bengaluru"],
      fieldSpec:
        "Every Bangalore city news article's title, publication date, full body text, and mentioned locality names.",
    },
    {
      id: process.env.COLLECTOR_DECCAN_HERALD ?? "c_replace_me_dh",
      source: "Deccan Herald — Bangalore Search",
      label: "deccan-herald",
      kind: "keyword",
      defaultInput: [
        "Bangalore flood",
        "Bangalore waterlogging",
        "Bangalore women safety",
        "Bengaluru crime",
      ],
      fieldSpec:
        "For each search result: article title, publication date, snippet, canonical URL, and matched keyword.",
    },
    {
      id: process.env.COLLECTOR_THE_HINDU_BLR ?? "c_replace_me_th",
      source: "The Hindu — Bengaluru",
      label: "the-hindu-blr",
      kind: "url",
      defaultInput: ["https://www.thehindu.com/news/cities/bangalore/"],
      fieldSpec:
        "Every Bengaluru city article's headline, published timestamp, body text, and mentioned localities.",
    },
    {
      id: process.env.COLLECTOR_OAQ_BLR ?? "c_replace_me_oaq",
      source: "OAQ — Bangalore monitors",
      label: "oaq-blr",
      kind: "aqi",
      defaultInput: ["https://oaq.notf.in/"],
      fieldSpec:
        "Every active OAQ air quality monitor in Bangalore: monitor name, latitude, longitude, current AQI, PM2.5, PM10, and timestamp of the reading.",
    },
    {
      id: process.env.COLLECTOR_CITIZEN_MATTERS_BLR ?? "c_replace_me_cm",
      source: "Citizen Matters — Bengaluru",
      label: "citizen-matters-blr",
      kind: "url",
      defaultInput: ["https://citizenmatters.in/tag/bengaluru/"],
      fieldSpec:
        "Every Citizen Matters Bengaluru article: title, publication date, full body text, canonical URL, mentioned localities, and primary civic topic (water / flood / infrastructure / governance).",
    },
    {
      id: process.env.COLLECTOR_BLR_MIRROR ?? "c_replace_me_bm",
      source: "Bangalore Mirror",
      label: "blr-mirror",
      kind: "url",
      defaultInput: [
        "https://bangaloremirror.indiatimes.com/bangalore/civic",
        "https://bangaloremirror.indiatimes.com/bangalore/crime",
        "https://bangaloremirror.indiatimes.com/bangalore/others",
      ],
      fieldSpec:
        "Every Bangalore Mirror city article: headline, article URL, published date, byline, article body, and mentioned Bangalore locality names.",
    },
  ];
  return raw.map((c) => ({ ...c, deployed: isRealCollectorId(c.id) }));
}

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "1" || process.env.DEMO_MODE === "true";
}

/** True when the id does not look like the `c_replace_me_*` sentinel. */
export function isRealCollectorId(id: string | null | undefined): boolean {
  return !!id && !id.startsWith("c_replace_me");
}

/** @deprecated Use `isRealCollectorId` or `CollectorConfig.deployed`. */
export function isConfigured(collectorId: string): boolean {
  return isRealCollectorId(collectorId);
}
