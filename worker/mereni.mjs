// Vlastní měření návštěvnosti bez cookies (stejný princip jako web MRC Service).
// Prohlížeč posílá zobrazení, kliknutí a odeslané poptávky na /api/mereni (assets/js/mereni.js),
// worker k tomu zapisuje návštěvy robotů vyhledávačů a AI, přehled je ve správě (admin/navstevnost.js).
// IP adresa se neukládá: návštěvník je zkrácený otisk z denní soli, IP a prohlížeče.
// Tabulky: worker/migrace-0004-mereni.sql. Data starší 400 dní maže úklid.
import { nahodnyToken, sha256hex } from "./ucty.mjs";

const UCHOVAT_DNI = 400;
const MAX_TELO = 2048;
const LIMIT_ZA_MINUTU = 60;
const OKNO_MS = 60_000;
const HLAVNI_HOSTY = new Set(["silkihair.cz", "www.silkihair.cz"]);
const OBDOBI = [7, 30, 90, 365];

// ---------- Den podle pražského času ----------

const formatDne = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" });

export function prazskyDen(d = new Date()) {
  const c = Object.fromEntries(formatDne.formatToParts(d).map(x => [x.type, x.value]));
  return `${c.year}-${c.month}-${c.day}`;
}

export function pridejDny(den, n) {
  const [r, m, d] = den.split("-").map(Number);
  return new Date(Date.UTC(r, m - 1, d + n)).toISOString().slice(0, 10);
}

export function obdobi(dni, ted = new Date()) {
  const dnes = prazskyDen(ted);
  return { od: pridejDny(dnes, -(dni - 1)), do: dnes };
}

// ---------- Klasifikace ----------

export const TYPY = ["zobrazeni", "klik", "formular"];
export const AKCE = ["WhatsApp", "Instagram", "Telefon", "E-mail", "Formulář", "Odkaz", "Odkaz ven", "Tlačítko"];

const ZDROJE = [
  [/^(gemini|bard)\.google\.com$/, "Gemini"],
  [/(^|\.)google\./, "Google"],
  [/(^|\.)seznam\.cz$/, "Seznam"],
  [/(^|\.)mapy\.(cz|com)$/, "Mapy.com"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "ChatGPT"],
  [/(^|\.)perplexity\.ai$/, "Perplexity"],
  [/^copilot\.microsoft\.com$|^copilot\.cloud\.microsoft$|(^|\.)copilot\.com$/, "Copilot"],
  [/(^|\.)claude\.ai$/, "Claude"],
  [/(^|\.)grok\.com$/, "Grok"],
  [/(^|\.)deepseek\.com$/, "DeepSeek"],
  [/(^|\.)mistral\.ai$/, "Mistral"],
  [/(^|\.)firmy\.cz$/, "Firmy.cz"],
  [/(^|\.)apple\.com$/, "Apple Mapy"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)pinterest\.[a-z.]+$/, "Pinterest"]
];

const UTM_ZDROJE = {
  google: "Google",
  seznam: "Seznam",
  sklik: "Seznam",
  facebook: "Facebook",
  fb: "Facebook",
  instagram: "Instagram",
  ig: "Instagram",
  mapy: "Mapy.com",
  firmy: "Firmy.cz",
  letak: "Leták",
  qr: "QR kód",
  whatsapp: "WhatsApp",
  wa: "WhatsApp",
  tiktok: "TikTok",
  youtube: "YouTube",
  pinterest: "Pinterest",
  chatgpt: "ChatGPT",
  "chatgpt.com": "ChatGPT",
  openai: "ChatGPT",
  perplexity: "Perplexity",
  "perplexity.ai": "Perplexity",
  copilot: "Copilot",
  "copilot.com": "Copilot",
  gemini: "Gemini",
  claude: "Claude",
  "claude.ai": "Claude"
};

export const AI_ZDROJE = ["ChatGPT", "Perplexity", "Gemini", "Copilot", "Claude", "Grok", "DeepSeek", "Mistral"];

const bezWww = h => h.toLowerCase().replace(/:\d+$/, "").replace(/^www\./, "");

export function zdrojNavstevy(referrer, utmSource, utmCampaign, mujHost) {
  const utm = String(utmSource || "").trim().toLowerCase();
  if (utm) {
    const zaklad = UTM_ZDROJE[utm] ?? utm.slice(0, 40);
    return String(utmCampaign || "").trim().toLowerCase() === "profil" && zaklad === "Google" ? "Google profil" : zaklad;
  }
  if (!referrer) return "Přímo";
  let host;
  try {
    host = bezWww(new URL(referrer).hostname);
  } catch {
    return "Přímo";
  }
  if (!host) return "Přímo";
  if (host === bezWww(mujHost)) return "Interní";
  for (const [re, nazev] of ZDROJE) if (re.test(host)) return nazev;
  return host.slice(0, 60);
}

export function zarizeni(ua) {
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return "Tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return "Mobil";
  return "Počítač";
}

export function jeBot(ua) {
  return !ua || /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|curl|wget|python|httpclient|node-fetch|axios|facebookexternalhit|embedly|whatsapp|telegram/i.test(ua);
}

// Adresa stránky bez parametrů a ve tvaru, jaký má web v sitemapě: /, /de/, /kontakt.html, /en/kurzy.html
function normalizujCestu(c) {
  let p = c.split(/[?#]/)[0] || "/";
  if (/^\/(de|en)$/.test(p)) return `${p}/`;
  p = p.replace(/(^|\/)index\.html$/, "$1");
  if (!p.endsWith("/") && !/\.[A-Za-z0-9]+$/.test(p)) p += ".html";
  return p;
}

export function cistaCesta(c) {
  if (typeof c !== "string" || !c.startsWith("/") || c.startsWith("//") || c.length > 200) return null;
  const p = normalizujCestu(c);
  if (!/^[A-Za-z0-9/._~%-]+$/.test(p)) return null;
  if (/^\/(admin|api|prihlaseni|data|foto)(\/|\.html$|$)/i.test(p)) return null;
  return p;
}

export function kratky(v, max) {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

export function cistyCil(v, mujHost = "") {
  const s = kratky(v, 200);
  if (/^(tel|mailto):/i.test(s)) return s.split("?")[0];
  try {
    const u = new URL(s, "https://x.invalid");
    if (!/^https?:$/.test(u.protocol)) return "";
    const vlastni = u.hostname === "x.invalid" || bezWww(u.hostname) === bezWww(mujHost);
    return vlastni ? u.pathname : `${u.hostname}${u.pathname}`.slice(0, 120);
  } catch {
    return "";
  }
}

// Kontrola jedné události z prohlížeče. Vrací záznam k uložení, nebo null, když data nedávají smysl.
export function zkontrolujUdalost(d, mujHost, ua) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const typ = d.typ;
  if (!TYPY.includes(typ)) return null;
  const cesta = cistaCesta(d.cesta);
  if (!cesta || !VEREJNE_STRANKY.has(cesta)) return null;
  const zobrazeni = typ === "zobrazeni";
  let akce = "";
  if (typ === "formular") akce = "Formulář";
  else if (typ === "klik") akce = AKCE.includes(d.akce) && d.akce !== "Formulář" ? d.akce : "Tlačítko";
  return {
    typ,
    cesta,
    akce,
    popisek: zobrazeni ? "" : kratky(d.popisek, 80),
    cil: typ === "klik" ? cistyCil(d.cil, mujHost) : "",
    misto: zobrazeni ? "" : kratky(d.misto, 40),
    zdroj: zobrazeni ? zdrojNavstevy(kratky(d.ref, 300), kratky(d.utmSource, 40), kratky(d.utmCampaign, 60), mujHost) : "",
    kampan: zobrazeni ? kratky(d.utmCampaign, 60) : "",
    zarizeni: zarizeni(ua || "")
  };
}

// ---------- Stránky webu ----------

const NAZVY_STRANEK = {
  "": "Úvod",
  sortiment: "Sortiment",
  cenik: "Ceník",
  kurzy: "Kurzy",
  "pro-kadernice": "Pro kadeřnice",
  "o-nas": "O nás",
  pece: "Péče a jak vybrat",
  blond: "Blond",
  reference: "Reference",
  kontakt: "Kontakt",
  "obchodni-podminky": "Obchodní podmínky",
  "ochrana-osobnich-udaju": "Ochrana osobních údajů"
};

const VEREJNE_STRANKY = new Set(
  ["", "de/", "en/"].flatMap(jazyk => Object.keys(NAZVY_STRANEK).map(slug => (slug ? `/${jazyk}${slug}.html` : `/${jazyk}`)))
);
const SOUBORY_PRO_ROBOTY = new Set(["/robots.txt", "/sitemap.xml", "/llms.txt"]);

export function nazevStranky(cesta) {
  const m = /^\/(?:(de|en)\/)?(?:([a-z0-9-]+)\.html)?$/.exec(cesta);
  if (m && (m[2] || "") in NAZVY_STRANEK) return NAZVY_STRANEK[m[2] || ""] + (m[1] ? ` (${m[1].toUpperCase()})` : "");
  if (SOUBORY_PRO_ROBOTY.has(cesta)) return cesta.slice(1);
  return cesta;
}

// ---------- Roboti ----------

export const POPIS_UCELU = {
  "Vyhledávač": "Prochází web pro výsledky vyhledávání",
  "AI vyhledávání": "Prochází web, aby ho AI mohla citovat v odpovědích",
  "AI na dotaz": "Někdo se AI zeptal a ta si kvůli odpovědi otevřela tuto stránku",
  "AI trénink": "Sbírá texty, ze kterých se AI učí"
};

const ROBOTI = [
  [/Google-InspectionTool/i, { id: "google-test", nazev: "Google, test ze Search Console", ucel: "Vyhledávač" }],
  [/Googlebot/i, { id: "googlebot", nazev: "Google (i AI přehledy a Gemini)", ucel: "Vyhledávač" }],
  [/bingbot/i, { id: "bingbot", nazev: "Bing (i Copilot)", ucel: "Vyhledávač" }],
  [/SeznamBot/i, { id: "seznambot", nazev: "Seznam", ucel: "Vyhledávač" }],
  [/Applebot/i, { id: "applebot", nazev: "Apple (Siri, Spotlight, Mapy)", ucel: "Vyhledávač" }],
  [/DuckDuckBot/i, { id: "duckduckbot", nazev: "DuckDuckGo", ucel: "Vyhledávač" }],
  [/OAI-SearchBot/i, { id: "oai-searchbot", nazev: "ChatGPT", ucel: "AI vyhledávání" }],
  [/ChatGPT-User/i, { id: "chatgpt-user", nazev: "ChatGPT", ucel: "AI na dotaz" }],
  [/GPTBot/i, { id: "gptbot", nazev: "OpenAI (ChatGPT)", ucel: "AI trénink" }],
  [/Perplexity-User/i, { id: "perplexity-user", nazev: "Perplexity", ucel: "AI na dotaz" }],
  [/PerplexityBot/i, { id: "perplexitybot", nazev: "Perplexity", ucel: "AI vyhledávání" }],
  [/Claude-SearchBot/i, { id: "claude-searchbot", nazev: "Claude", ucel: "AI vyhledávání" }],
  [/Claude-User/i, { id: "claude-user", nazev: "Claude", ucel: "AI na dotaz" }],
  [/ClaudeBot/i, { id: "claudebot", nazev: "Anthropic (Claude)", ucel: "AI trénink" }],
  [/DuckAssistBot/i, { id: "duckassistbot", nazev: "DuckDuckGo AI", ucel: "AI na dotaz" }],
  [/MistralAI-User/i, { id: "mistral-user", nazev: "Mistral", ucel: "AI na dotaz" }],
  [/meta-externalagent/i, { id: "meta-ai", nazev: "Meta AI", ucel: "AI trénink" }],
  [/Amazonbot/i, { id: "amazonbot", nazev: "Amazon (Alexa)", ucel: "AI trénink" }],
  [/CCBot/i, { id: "ccbot", nazev: "Common Crawl (data pro AI)", ucel: "AI trénink" }],
  [/Bytespider/i, { id: "bytespider", nazev: "ByteDance", ucel: "AI trénink" }]
];

const ROBOT_PODLE_ID = new Map(ROBOTI.map(([, r]) => [r.id, r]));

export function rozpoznejRobota(ua) {
  for (const [re, r] of ROBOTI) if (re.test(ua || "")) return r;
  return null;
}

export function cestaProRoboty(pathname) {
  if (SOUBORY_PRO_ROBOTY.has(pathname)) return pathname;
  const c = cistaCesta(pathname);
  return c && VEREJNE_STRANKY.has(c) ? c : null;
}

// Volá se u GET požadavků na veřejné stránky. Zápis běží na pozadí a chyba nikdy neshodí načtení stránky.
export function zapisRobota(request, env, ctx) {
  try {
    if (request.method !== "GET" && request.method !== "HEAD") return;
    const robot = rozpoznejRobota(request.headers.get("User-Agent") || "");
    if (!robot) return;
    const url = new URL(request.url);
    if (!HLAVNI_HOSTY.has(url.hostname)) return;
    const cesta = cestaProRoboty(url.pathname);
    if (!cesta) return;
    const ted = Date.now();
    const den = prazskyDen(new Date(ted));
    const zapis = env.DB
      .prepare("INSERT INTO web_roboti (den, robot, cesta, pocet, posledni) VALUES (?1, ?2, ?3, 1, ?4) ON CONFLICT (den, robot, cesta) DO UPDATE SET pocet = pocet + 1, posledni = ?4")
      .bind(den, robot.id, cesta, ted)
      .run()
      .then(() => (Math.random() < 0.01 ? uklid(env.DB, den) : null))
      .catch(e => console.error("zápis robota selhal", e?.message || e));
    if (ctx?.waitUntil) ctx.waitUntil(zapis);
  } catch (e) {
    console.error("zápis robota selhal", e?.message || e);
  }
}

// ---------- Zápis událostí ----------

let sulVPameti = null;

async function denniSul(db, den) {
  if (sulVPameti?.den === den) return sulVPameti.sul;
  const nacti = () => db.prepare("SELECT sul FROM web_mereni_sul WHERE den = ?1").bind(den).first();
  let r = await nacti();
  if (!r) {
    // Novou sůl vyrobí jen první požadavek dne, ostatní si přečtou tu uloženou. Stará sůl se maže.
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO web_mereni_sul (den, sul) VALUES (?1, ?2)").bind(den, nahodnyToken(24)),
      db.prepare("DELETE FROM web_mereni_sul WHERE den < ?1").bind(den)
    ]);
    r = await nacti();
  }
  sulVPameti = { den, sul: r.sul };
  return r.sul;
}

async function uklid(db, dnes = prazskyDen()) {
  const hranice = pridejDny(dnes, -UCHOVAT_DNI);
  await db.batch([
    db.prepare("DELETE FROM web_mereni WHERE den < ?1").bind(hranice),
    db.prepare("DELETE FROM web_roboti WHERE den < ?1").bind(hranice),
    db.prepare("DELETE FROM web_mereni_sul WHERE den < ?1").bind(dnes)
  ]);
}

async function zapisUdalost(db, u, ip, ua) {
  const ted = Date.now();
  const den = prazskyDen(new Date(ted));
  const navstevnik = (await sha256hex(`${await denniSul(db, den)}|${ip}|${ua}`)).slice(0, 16);
  await db
    .prepare("INSERT INTO web_mereni (cas, den, typ, cesta, akce, popisek, cil, misto, zdroj, kampan, zarizeni, navstevnik) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)")
    .bind(ted, den, u.typ, u.cesta, u.akce, u.popisek, u.cil, u.misto, u.zdroj, u.kampan, u.zarizeni, navstevnik)
    .run();
  if (Math.random() < 0.01) await uklid(db, den);
}

// Limit na IP v paměti jedné instance workeru: 60 událostí za minutu
const omezovac = new Map();

export function povolitIp(ip, ted = Date.now()) {
  if (omezovac.size > 5000) {
    for (const [k, v] of omezovac) if (ted - v.zacatek >= OKNO_MS) omezovac.delete(k);
    if (omezovac.size > 5000) omezovac.clear();
  }
  const z = omezovac.get(ip);
  if (!z || ted - z.zacatek >= OKNO_MS) {
    omezovac.set(ip, { pocet: 1, zacatek: ted });
    return true;
  }
  z.pocet += 1;
  return z.pocet <= LIMIT_ZA_MINUTU;
}

// Tělo nejvýš MAX_TELO bajtů, delší se nedočítá. null = moc dlouhé.
async function nactiTelo(request) {
  if (Number(request.headers.get("Content-Length")) > MAX_TELO) return null;
  if (!request.body) return "";
  const cteni = request.body.getReader();
  const casti = [];
  let celkem = 0;
  for (;;) {
    const { done, value } = await cteni.read();
    if (done) break;
    celkem += value.byteLength;
    if (celkem > MAX_TELO) {
      await cteni.cancel().catch(() => {});
      return null;
    }
    casti.push(value);
  }
  const vse = new Uint8Array(celkem);
  let pozice = 0;
  for (const c of casti) {
    vse.set(c, pozice);
    pozice += c.byteLength;
  }
  return new TextDecoder().decode(vse);
}

const bezObsahu = (status, extra = {}) => new Response(null, { status, headers: { "Cache-Control": "no-store", ...extra } });

// POST /api/mereni
export async function prijmiUdalost(request, env, ctx) {
  if (request.method !== "POST") return bezObsahu(405, { Allow: "POST" });
  const ua = request.headers.get("User-Agent") || "";
  if (jeBot(ua)) return bezObsahu(204);
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (!povolitIp(ip)) return bezObsahu(429, { "Retry-After": "60" });
  const url = new URL(request.url);
  const puvod = request.headers.get("Origin");
  if (puvod !== null && puvod !== url.origin) return bezObsahu(403);
  // Náhledy na workers.dev běží nad ostrou databází: jejich proklikání se nepočítá
  if (!HLAVNI_HOSTY.has(url.hostname) && url.hostname !== "localhost") return bezObsahu(204);
  const text = await nactiTelo(request);
  if (text === null) return bezObsahu(413);
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return bezObsahu(400);
  }
  const udalost = zkontrolujUdalost(data, url.hostname, ua);
  if (!udalost) return bezObsahu(400);
  const zapis = zapisUdalost(env.DB, udalost, ip, ua).catch(e => console.error("zápis měření selhal", e?.message || e));
  if (ctx?.waitUntil) ctx.waitUntil(zapis);
  else await zapis;
  return bezObsahu(204);
}

// ---------- Přehled ve správě ----------

const json = (status, data) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }
});

async function souhrn(db, od, doDne) {
  const r = sql => db.prepare(sql).bind(od, doDne);
  const aiSql = AI_ZDROJE.map(z => `'${z}'`).join(", ");
  const [zakl, kliky, dny, zdroje, stranky, vstupni, zar, detail] = await db.batch([
    r(`SELECT
        (SELECT COUNT(*) FROM (SELECT DISTINCT den, navstevnik FROM web_mereni WHERE den BETWEEN ?1 AND ?2)) AS navstevnici,
        (SELECT COUNT(*) FROM web_mereni WHERE den BETWEEN ?1 AND ?2 AND typ = 'zobrazeni' AND zdroj <> 'Interní') AS navstevy,
        (SELECT COUNT(*) FROM web_mereni WHERE den BETWEEN ?1 AND ?2 AND typ = 'zobrazeni') AS zobrazeni,
        (SELECT COUNT(*) FROM web_mereni WHERE den BETWEEN ?1 AND ?2 AND typ = 'zobrazeni' AND zdroj = 'Instagram') AS zInstagramu,
        (SELECT COUNT(*) FROM web_mereni WHERE den BETWEEN ?1 AND ?2 AND typ = 'zobrazeni' AND zdroj IN (${aiSql})) AS zAi`),
    r("SELECT akce AS nazev, COUNT(*) AS pocet FROM web_mereni WHERE den BETWEEN ?1 AND ?2 AND typ IN ('klik', 'formular') GROUP BY akce"),
    r("SELECT den, COUNT(DISTINCT navstevnik) AS navstevnici, SUM(typ = 'zobrazeni') AS zobrazeni FROM web_mereni WHERE den BETWEEN ?1 AND ?2 GROUP BY den ORDER BY den"),
    r("SELECT zdroj AS nazev, COUNT(*) AS pocet FROM web_mereni WHERE den BETWEEN ?1 AND ?2 AND typ = 'zobrazeni' AND zdroj <> 'Interní' GROUP BY zdroj ORDER BY pocet DESC LIMIT 15"),
    r("SELECT cesta, COUNT(*) AS pocet FROM web_mereni WHERE den BETWEEN ?1 AND ?2 AND typ = 'zobrazeni' GROUP BY cesta ORDER BY pocet DESC LIMIT 20"),
    r("SELECT cesta, COUNT(*) AS pocet FROM web_mereni WHERE den BETWEEN ?1 AND ?2 AND typ = 'zobrazeni' AND zdroj <> 'Interní' GROUP BY cesta ORDER BY pocet DESC LIMIT 10"),
    r("SELECT zarizeni AS nazev, COUNT(DISTINCT den || navstevnik) AS pocet FROM web_mereni WHERE den BETWEEN ?1 AND ?2 GROUP BY zarizeni ORDER BY pocet DESC"),
    r("SELECT akce, popisek, misto, cesta, COUNT(*) AS pocet FROM web_mereni WHERE den BETWEEN ?1 AND ?2 AND typ IN ('klik', 'formular') GROUP BY akce, popisek, misto, cesta ORDER BY pocet DESC LIMIT 50")
  ]);
  const radky = x => x?.results ?? [];
  const sNazvem = x => radky(x).map(s => ({ cesta: s.cesta, nazev: nazevStranky(s.cesta), pocet: s.pocet }));
  const z = radky(zakl)[0] ?? {};
  const podleDne = new Map(radky(dny).map(d => [d.den, d]));
  const pocetDni = Math.round((Date.parse(`${doDne}T00:00:00Z`) - Date.parse(`${od}T00:00:00Z`)) / 86_400_000) + 1;
  return {
    navstevnici: z.navstevnici ?? 0,
    navstevy: z.navstevy ?? 0,
    zobrazeni: z.zobrazeni ?? 0,
    zInstagramu: z.zInstagramu ?? 0,
    zAi: z.zAi ?? 0,
    kliky: Object.fromEntries(radky(kliky).map(k => [k.nazev, k.pocet])),
    poDnech: Array.from({ length: pocetDni }, (_, i) => {
      const den = pridejDny(od, i);
      const d = podleDne.get(den);
      return { den, navstevnici: d?.navstevnici ?? 0, zobrazeni: d?.zobrazeni ?? 0 };
    }),
    zdroje: radky(zdroje),
    stranky: sNazvem(stranky),
    vstupniStranky: sNazvem(vstupni),
    zarizeni: radky(zar),
    klikyDetail: radky(detail).map(k => ({ ...k, stranka: nazevStranky(k.cesta) }))
  };
}

async function souhrnRobotu(db, od, doDne) {
  const naDotazId = ROBOTI.filter(([, r]) => r.ucel === "AI na dotaz").map(([, r]) => r.id);
  const [zaObdobi, vzdy, dotazy] = await db.batch([
    db.prepare("SELECT robot, SUM(pocet) AS pocet, COUNT(DISTINCT cesta) AS stranek FROM web_roboti WHERE den BETWEEN ?1 AND ?2 GROUP BY robot").bind(od, doDne),
    db.prepare("SELECT robot, MAX(posledni) AS posledni FROM web_roboti GROUP BY robot"),
    db
      .prepare(`SELECT robot, cesta, SUM(pocet) AS pocet FROM web_roboti WHERE den BETWEEN ?1 AND ?2 AND robot IN (${naDotazId.map((_, i) => `?${i + 3}`).join(", ")}) GROUP BY robot, cesta ORDER BY pocet DESC LIMIT 20`)
      .bind(od, doDne, ...naDotazId)
  ]);
  const zaObdobiPodleId = new Map((zaObdobi?.results ?? []).map(r => [r.robot, r]));
  const roboti = [];
  for (const r of vzdy?.results ?? []) {
    const info = ROBOT_PODLE_ID.get(r.robot);
    if (!info) continue;
    const z = zaObdobiPodleId.get(r.robot);
    roboti.push({ ...info, popis: POPIS_UCELU[info.ucel], pocet: z?.pocet ?? 0, stranek: z?.stranek ?? 0, posledni: r.posledni ?? null });
  }
  roboti.sort((a, b) => b.pocet - a.pocet || (b.posledni ?? 0) - (a.posledni ?? 0));
  const naDotaz = (dotazy?.results ?? []).map(d => ({
    nazev: ROBOT_PODLE_ID.get(d.robot)?.nazev ?? d.robot,
    cesta: d.cesta,
    stranka: nazevStranky(d.cesta),
    pocet: d.pocet
  }));
  return { roboti, naDotaz };
}

const NAZVY_TYPU = { zobrazeni: "Zobrazení", klik: "Kliknutí", formular: "Odeslání formuláře" };

// Buňka CSV pro český Excel: středník, uvozovky, ochrana proti vzorcům
export function bunka(v) {
  const s = String(v ?? "");
  const bezpecne = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[";\r\n]/.test(bezpecne) ? `"${bezpecne.replace(/"/g, '""')}"` : bezpecne;
}

export function csvZRadku(radky) {
  const cas = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit" });
  const hlavicka = ["Datum", "Čas", "Událost", "Stránka", "Co", "Text", "Cíl", "Kde na stránce", "Zdroj", "Kampaň", "Zařízení"];
  const telo = radky.map(r =>
    [r.den, cas.format(new Date(Number(r.cas))), NAZVY_TYPU[r.typ] ?? r.typ, r.cesta, r.akce, r.popisek, r.cil, r.misto, r.zdroj, r.kampan, r.zarizeni]
      .map(bunka)
      .join(";")
  );
  return `﻿${[hlavicka.map(bunka).join(";"), ...telo].join("\r\n")}\r\n`;
}

// GET /api/web/navstevnost?dni=N (JSON pro stránku) a GET /api/web/navstevnost.csv?dni=N (export)
// Přihlášení a původ požadavku kontroluje index.mjs.
export async function apiNavstevnost(request, env, p) {
  if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "Nepovolená metoda." });
  const url = new URL(request.url);
  await uklid(env.DB).catch(e => console.error("úklid měření selhal", e?.message || e));

  if (url.pathname === "/api/web/navstevnost.csv") {
    const dni = Math.min(Math.max(Math.trunc(Number(url.searchParams.get("dni"))) || 30, 1), UCHOVAT_DNI);
    const { od, do: doDne } = obdobi(dni);
    const { results } = await env.DB
      .prepare("SELECT cas, den, typ, cesta, akce, popisek, cil, misto, zdroj, kampan, zarizeni FROM web_mereni WHERE den BETWEEN ?1 AND ?2 ORDER BY cas LIMIT 100000")
      .bind(od, doDne)
      .all();
    return new Response(csvZRadku(results), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="navstevnost-${od}-az-${doDne}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  }

  if (url.pathname === "/api/web/navstevnost") {
    const zadano = Number(url.searchParams.get("dni"));
    const dni = OBDOBI.includes(zadano) ? zadano : 30;
    const { od, do: doDne } = obdobi(dni);
    const [s, r] = await Promise.all([souhrn(env.DB, od, doDne), souhrnRobotu(env.DB, od, doDne)]);
    return json(200, {
      od,
      do: doDne,
      dni,
      ...s,
      roboti: r.roboti,
      naDotaz: r.naDotaz,
      ucely: Object.entries(POPIS_UCELU).map(([ucel, popis]) => ({ ucel, popis }))
    });
  }

  return json(404, { error: "Neznámá operace." });
}
