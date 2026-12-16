// Data source: a JSON file stored in S3 (set VITE_DATA_URL in .env once available).
// While blank, the app shows built-in demo data.
export const DATA_URL = import.meta.env.VITE_DATA_URL || "";
export const USE_SAMPLE_ON_FAIL = true;

const MONTHS = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
// Handles "7 August, 2025", "16 October, 2025" and month-only "May, 2026" (-> 1st of month).
// Returns a timestamp, or null if unparseable.
export const parseDate = (s) => {
  if (!s) return null;
  const m = String(s).match(/^\s*(?:(\d{1,2})\s+)?([A-Za-z]+)\.?,?\s+(\d{4})\s*$/);
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (mi >= 0) return new Date(+m[3], mi, m[1] ? +m[1] : 1).getTime();
  }
  const t = Date.parse(String(s));
  return Number.isNaN(t) ? null : t;
};

// [{organisation, heat_theme, results:[...]}] -> one flat row per result
export function flatten(data) {
  const rows = [];
  (Array.isArray(data) ? data : [data]).forEach((org, i) => {
    const name = org.organisation || org.organization || org.name || "";
    (org.results || []).forEach((r, j) =>
      rows.push({
        key: `${i}-${j}`,
        organisation: name,
        heat_theme: org.heat_theme || r.heat_theme || "",
        state: r.state || org.state || "",
        category: r.category || "",
        title: r.title || "",
        description: r.description || "",
        link: r.link || "",
        date: r.publication_date || "",
        ts: parseDate(r.publication_date),
      })
    );
  });
  return rows;
}

export async function load() {
  console.log(DATA_URL ? "Loading data from " + DATA_URL : "No data source configured, using sample data");
  if (!DATA_URL) return flatten(SAMPLE);   // no source configured yet
  try {
    const res = await fetch(DATA_URL);
    console.log("Data found");
    if (!res.ok) throw new Error(res.status);
    return flatten(await res.json());
  } catch (err) {
    if (!USE_SAMPLE_ON_FAIL) throw err;
    console.warn("Could not load data file, using sample data:", err);
    return flatten(SAMPLE);
  }
}

const SAMPLE = [
  { organisation: "Sample Org A", heat_theme: "Urban cooling", results: [
    { category: "Event", title: "Cool Roofs Workshop", description: "Hands-on workshop on reflective roof coatings for low-income housing.", link: "https://example.com/1", publication_date: "12 December, 2026" },
    { category: "Report", title: "Heat Action Plan Review", description: "Annual review of city heat action plans and outcomes.", link: "https://example.com/2", publication_date: "03 March, 2026" } ] },
  { organisation: "Sample Org B", heat_theme: "Worker safety", results: [
    { category: "News", title: "Heat Advisory for Outdoor Workers", description: "New guidelines on rest breaks and hydration during extreme heat.", link: "https://example.com/3", publication_date: "05 December, 2026" },
    { category: "Event", title: "Heat Resilience Summit", description: "Two-day summit on community heat resilience.", link: "https://example.com/4", publication_date: "20 February, 2027" } ] },
];
