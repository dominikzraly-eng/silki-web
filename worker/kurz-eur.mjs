// Orientační ceny v eurech na německé a anglické verzi webu.
// Kurz EUR bere Worker z oficiálního denního kurzu ČNB, v prohlížeči se nic nestahuje (CSP to nepovolí).
// Když se kurz nepodaří získat, stránka se vykreslí bez eur. Kurz se nikdy nevymýšlí ani neukládá natvrdo.
// Formát částek je stejný jako v assets/js/main.js (eurText), měnit obojí.

const CNB = "https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/denni_kurz.txt";
const PLATNOST_MS = 3 * 3600 * 1000;      // kurz se stahuje nejvýš jednou za 3 hodiny
const STARY_MS = 48 * 3600 * 1000;        // při výpadku ČNB se ještě 48 hodin drží poslední skutečný kurz (s jeho datem)
const POKUS_MS = 60 * 1000;               // po neúspěchu další pokus nejdřív za minutu
const KLIC_CACHE = "https://silkihair.cz/__kurz/eur";

let pamet = null;       // { kurz, datum, cas } poslední skutečný kurz v tomto isolate
let selhani = 0;        // čas posledního neúspěšného stažení
let rozdelane = null;   // společný požadavek, aby se při návalu nestahovalo víckrát

// Text denního kurzu ČNB: 1. řádek "15.12.2026 #240", pak řádky "země|měna|množství|kód|kurz"
export function rozeberKurz(text) {
  const radky = String(text || "").split(/\r?\n/);
  const d = /^(\d{2})\.(\d{2})\.(\d{4})\b/.exec(radky[0] || "");
  if (!d) return null;
  for (const r of radky) {
    const c = r.split("|");
    if (c[3] !== "EUR") continue;
    const mnozstvi = Number(c[2]);
    const kurz = Number(String(c[4] || "").replace(",", ".")) / mnozstvi;
    if (!Number.isFinite(kurz) || kurz <= 0 || !(mnozstvi > 0)) return null;
    return { kurz, datum: d[3] + "-" + d[2] + "-" + d[1] };
  }
  return null;
}

async function stahni() {
  const odpoved = await fetch(CNB, { signal: AbortSignal.timeout(3000), headers: { Accept: "text/plain" } });
  if (!odpoved.ok) throw new Error("ČNB " + odpoved.status);
  const k = rozeberKurz(await odpoved.text());
  if (!k) throw new Error("Neznámý formát kurzu ČNB");
  return k;
}

async function obnov() {
  // Mezipaměť Cloudflare je společná pro všechny isolaty ve stejném datacentru
  let cache = null;
  try { cache = caches.default; } catch { /* mimo Cloudflare bez cache */ }
  if (cache) {
    try {
      const hit = await cache.match(new Request(KLIC_CACHE));
      if (hit) {
        const j = await hit.json();
        if (Number.isFinite(j.kurz) && j.kurz > 0 && /^\d{4}-\d{2}-\d{2}$/.test(j.datum)) return { kurz: j.kurz, datum: j.datum, cas: Number(j.cas) || Date.now() };
      }
    } catch { /* stáhne se znovu */ }
  }
  const k = await stahni();
  const zaznam = { ...k, cas: Date.now() };
  if (cache) {
    try { await cache.put(new Request(KLIC_CACHE), new Response(JSON.stringify(zaznam), { headers: { "Cache-Control": "max-age=" + PLATNOST_MS / 1000 } })); } catch { /* bez cache */ }
  }
  return zaznam;
}

// { kurz: 24.49, datum: "2026-12-15" } nebo null, když kurz není
export async function kurzEur() {
  const ted = Date.now();
  if (pamet && ted - pamet.cas < PLATNOST_MS) return pamet;
  if (!(selhani && ted - selhani < POKUS_MS)) {
    if (!rozdelane) {
      rozdelane = obnov()
        .then(z => { pamet = z; selhani = 0; return z; })
        .catch(() => { selhani = Date.now(); return null; })
        .finally(() => { rozdelane = null; });
    }
    const z = await rozdelane;
    if (z) return z;
  }
  return pamet && ted - pamet.cas < STARY_MS ? pamet : null;
}

// Jen pro test: zahodí kurz v paměti isolate
export function zapomenKurz() { pamet = null; selhani = 0; rozdelane = null; }

const MESICE_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function datumText(iso, lang) {
  const [r, m, d] = iso.split("-").map(Number);
  return lang === "en" ? d + " " + MESICE_EN[m - 1] + " " + r : d + "." + m + "." + r;
}

const NOTE = {
  de: d => "Abrechnung in CZK. Euro-Angabe zum Tageskurs der ČNB vom " + d + ", unverbindlich.",
  en: d => "Prices are charged in CZK. Euro amounts use the Czech National Bank rate of " + d + " and are for guidance only."
};

// Formátování eur pro jazyk stránky: cele = celá eura (celkové ceny, kurz), desetiny = jedno desetinné místo (cena za gram, za pramen)
export function eurFormat(lang, kurz) {
  const locale = lang === "en" ? "en-GB" : "de-DE";
  const cele = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const desetiny = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return {
    kurz: kurz.kurz,
    cele: czk => "≈ " + cele.format(Math.round(czk / kurz.kurz)),
    desetiny: czk => "≈ " + desetiny.format(czk / kurz.kurz),
    poznamka: NOTE[lang](datumText(kurz.datum, lang))
  };
}
