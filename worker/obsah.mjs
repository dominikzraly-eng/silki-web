// Obsah webu v D1: veřejné čtení /data/<klic>.json a /foto/<id>.jpg, úpravy přes /api/web/* po přihlášení.
// Pravidla polí jsou v admin/web-schema.mjs (stejná v editoru i tady).
import { SEKCE, sekce, zkontroluj, jeChybaObsahu } from "../admin/web-schema.mjs";
import { zapomenData, ohlasZmenu } from "./predvykresleni.mjs";

const MAX_FOTO = 1900 * 1024;
const MAX_FOTEK = 400;
const MAX_FOTKY_CELKEM = 300 * 1024 * 1024;
const HISTORIE = 50;
const ID_FOTKY = /^[A-Za-z0-9_-]{16,40}$/;
// Smazaná fotka zmizí z webu nejpozději za hodinu (cache prohlížečů a Cloudflare)
const CACHE_FOTKY = "public, max-age=3600";
const klicCacheFotky = (url, id) => new Request(new URL(`/foto/${id}.jpg`, url).toString());

const json = (status, data, extra = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra }
});

async function zBuildu(env, url, klic) {
  const r = await env.ASSETS.fetch(new URL(`/data/${klic}.json`, url));
  if (!r.ok) return null;
  try { return await r.json(); } catch { return null; }
}

async function radek(db, klic) {
  return db.prepare("SELECT hodnota, verze, upraveno, upravil FROM web_obsah WHERE klic = ?1").bind(klic).first();
}

// Sekce obsahu jako objekt pro server (e-maily): z databáze, jinak soubor z buildu
export async function nactiSekci(env, origin, klic) {
  try {
    const r = await radek(env.DB, klic);
    if (r) return JSON.parse(r.hodnota);
  } catch { /* tabulka ještě není nebo poškozený záznam: soubor z buildu */ }
  return zBuildu(env, origin, klic);
}

// ---------- Veřejně ----------

// /data/<klic>.json pro web: z databáze, dokud sekci nikdo neuložil, tak soubor z buildu
export async function verejnaData(request, env, klic) {
  if (!sekce(klic)) return env.ASSETS.fetch(request);
  let r = null;
  try { r = await radek(env.DB, klic); } catch { /* tabulka ještě není: soubor z buildu */ }
  if (!r) return env.ASSETS.fetch(request);
  const etag = `"v${r.verze}"`;
  const hlavicky = { "Cache-Control": "no-cache", ETag: etag, "Access-Control-Allow-Origin": "*" };
  if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: hlavicky });
  return new Response(request.method === "HEAD" ? null : r.hodnota, {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", ...hlavicky }
  });
}

// /foto/<id>.jpg: fotka nahraná přes administraci
export async function verejnaFotka(request, env, ctx, id) {
  if (!ID_FOTKY.test(id)) return new Response("Not Found", { status: 404 });
  const cache = caches.default;
  const klicCache = klicCacheFotky(request.url, id);
  const ulozena = await cache.match(klicCache);
  if (ulozena) return ulozena;
  let r = null;
  try { r = await env.DB.prepare("SELECT data FROM web_fotky_data WHERE id = ?1").bind(id).first(); } catch { /* tabulka ještě není */ }
  if (!r) return new Response("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const odpoved = new Response(new Uint8Array(r.data), {
    status: 200,
    headers: { "Content-Type": "image/jpeg", "Cache-Control": CACHE_FOTKY, "X-Content-Type-Options": "nosniff" }
  });
  ctx.waitUntil(cache.put(klicCache, odpoved.clone()));
  return odpoved;
}

// ---------- Administrace ----------

export async function apiWebu(request, env, p, ctx) {
  const url = new URL(request.url);
  const cesta = url.pathname.replace(/^\/api\/web\/?/, "");
  const m = request.method;
  const kdo = p.uzivatel.jmeno;

  // Celý obsah naráz (malé sekce). Pole, které v uložené sekci ještě nebylo (přibylo později), se předvyplní z buildu.
  if (m === "GET" && cesta === "obsah") {
    const out = {};
    const { results } = await env.DB.prepare("SELECT klic, hodnota, verze, upraveno, upravil FROM web_obsah").all();
    const zDb = Object.fromEntries(results.map(r => [r.klic, r]));
    for (const s of SEKCE) {
      const r = zDb[s.klic];
      if (!r) {
        out[s.klic] = { hodnota: (await zBuildu(env, url, s.klic)) || {}, verze: 0, upraveno: null, upravil: null };
        continue;
      }
      const hodnota = JSON.parse(r.hodnota);
      if (s.pole.some(p => !(p.name in hodnota))) {
        const vychozi = (await zBuildu(env, url, s.klic)) || {};
        for (const p of s.pole) if (!(p.name in hodnota) && p.name in vychozi) hodnota[p.name] = vychozi[p.name];
      }
      out[s.klic] = { hodnota, verze: r.verze, upraveno: r.upraveno, upravil: r.upravil };
    }
    return json(200, out);
  }

  // Uložení jedné sekce. verze = to, z čeho editor vycházel; když ji mezitím někdo změnil, nic se nepřepíše.
  let k = /^obsah\/([a-z]+)$/.exec(cesta);
  if (m === "PUT" && k) {
    const klic = k[1];
    if (!sekce(klic)) return json(404, { error: "Neznámá sekce." });
    let telo;
    try { telo = await request.json(); } catch { return json(400, { error: "Neplatný požadavek." }); }
    if (!Number.isInteger(telo?.verze) || telo.verze < 0) return json(400, { error: "Neplatný požadavek." });
    let hodnota;
    try { hodnota = zkontroluj(klic, telo.hodnota); } catch (e) {
      if (jeChybaObsahu(e)) return json(422, { error: e.message });
      throw e;
    }
    const text = JSON.stringify(hodnota, null, 2);
    if (text.length > 400 * 1024) return json(413, { error: "Obsahu je moc." });

    const ted = Date.now();
    const nyni = await radek(env.DB, klic);
    const aktualni = nyni ? nyni.verze : 0;
    if (aktualni !== telo.verze) {
      return json(409, { error: `Mezitím to uložil(a) ${nyni?.upravil || "někdo jiný"}. Načetl jsem aktuální stav, upravte to prosím znovu.` });
    }
    // Předchozí stav do historie (u první úpravy soubor z buildu)
    const predtim = nyni ? nyni.hodnota : JSON.stringify(await zBuildu(env, url, klic) ?? {}, null, 2);
    const kroky = [
      env.DB.prepare("INSERT INTO web_obsah_historie (klic, hodnota, verze, upraveno, upravil) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(klic, predtim, aktualni, nyni ? nyni.upraveno : ted, nyni ? nyni.upravil : "původní web"),
      nyni
        ? env.DB.prepare("UPDATE web_obsah SET hodnota = ?2, verze = verze + 1, upraveno = ?3, upravil = ?4 WHERE klic = ?1 AND verze = ?5")
          .bind(klic, text, ted, kdo, aktualni)
        : env.DB.prepare("INSERT INTO web_obsah (klic, hodnota, verze, upraveno, upravil) VALUES (?1, ?2, 1, ?3, ?4) ON CONFLICT(klic) DO NOTHING")
          .bind(klic, text, ted, kdo),
      env.DB.prepare("DELETE FROM web_obsah_historie WHERE klic = ?1 AND id NOT IN (SELECT id FROM web_obsah_historie WHERE klic = ?1 ORDER BY id DESC LIMIT ?2)")
        .bind(klic, HISTORIE)
    ];
    const vysledky = await env.DB.batch(kroky);
    if (!vysledky[1].meta?.changes) {
      // Někdo uložil ve stejné chvíli: záznam historie z tohoto pokusu pryč
      await env.DB.prepare("DELETE FROM web_obsah_historie WHERE id = ?1").bind(vysledky[0].meta.last_row_id).run();
      return json(409, { error: "Mezitím to uložil někdo jiný. Načetl jsem aktuální stav, upravte to prosím znovu." });
    }
    // Stránky hned s novými daty a vyhledávače dostanou vědět o změněných stránkách
    zapomenData();
    if (ctx) ctx.waitUntil(ohlasZmenu(klic, url.origin).catch(() => {}));
    return json(200, { hodnota, verze: aktualni + 1, upraveno: ted, upravil: kdo });
  }

  // Historie sekce: seznam a jedna starší verze (načte se do editoru, uloží se až tlačítkem)
  k = /^historie\/([a-z]+)(?:\/(\d+))?$/.exec(cesta);
  if (m === "GET" && k && sekce(k[1])) {
    if (k[2]) {
      const r = await env.DB.prepare("SELECT hodnota FROM web_obsah_historie WHERE klic = ?1 AND id = ?2").bind(k[1], Number(k[2])).first();
      if (!r) return json(404, { error: "Verze nenalezena." });
      return json(200, { hodnota: JSON.parse(r.hodnota) });
    }
    const { results } = await env.DB.prepare("SELECT id, verze, upraveno, upravil FROM web_obsah_historie WHERE klic = ?1 ORDER BY id DESC LIMIT ?2").bind(k[1], HISTORIE).all();
    return json(200, { verze: results });
  }

  // Nahrání fotky (editor ji předem zmenší a převede na JPEG)
  if (m === "POST" && cesta === "fotka") {
    const delka = Number(request.headers.get("Content-Length") || 0);
    if (delka > MAX_FOTO) return json(413, { error: "Fotka musí mít do 1,9 MB." });
    const buf = new Uint8Array(await request.arrayBuffer());
    if (buf.length < 100 || buf.length > MAX_FOTO) return json(413, { error: "Fotka musí mít do 1,9 MB." });
    if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return json(415, { error: "Fotka musí být JPEG." });
    const stav = await env.DB.prepare("SELECT COUNT(*) AS pocet, COALESCE(SUM(velikost), 0) AS celkem FROM web_fotky").first();
    if (stav.pocet >= MAX_FOTEK || stav.celkem + buf.length > MAX_FOTKY_CELKEM) {
      return json(507, { error: "Knihovna fotek je plná. Smažte v ní nepoužité fotky (Vybrat z nahraných, křížek u fotky)." });
    }
    const id = Array.from(crypto.getRandomValues(new Uint8Array(15)), b => b.toString(16).padStart(2, "0")).join("");
    await env.DB.batch([
      env.DB.prepare("INSERT INTO web_fotky_data (id, data) VALUES (?1, ?2)").bind(id, buf),
      env.DB.prepare("INSERT INTO web_fotky (id, velikost, nahrano, nahral) VALUES (?1, ?2, ?3, ?4)").bind(id, buf.length, Date.now(), kdo)
    ]);
    return json(200, { src: `/foto/${id}.jpg` });
  }

  // Smazání nahrané fotky: jen když ji nepoužívá žádná sekce webu
  k = /^fotka\/([A-Za-z0-9_-]{16,40})$/.exec(cesta);
  if (m === "DELETE" && k) {
    const id = k[1];
    const src = `/foto/${id}.jpg`;
    const { results } = await env.DB.prepare("SELECT klic FROM web_obsah WHERE instr(hodnota, ?1) > 0").bind(src).all();
    if (results.length) {
      const kde = results.map(r => sekce(r.klic)?.nazev || r.klic).join(", ");
      return json(409, { error: `Fotka je na webu použitá (${kde}). Nejdřív ji tam vyměňte nebo odeberte.` });
    }
    const v = await env.DB.batch([
      env.DB.prepare("DELETE FROM web_fotky_data WHERE id = ?1").bind(id),
      env.DB.prepare("DELETE FROM web_fotky WHERE id = ?1").bind(id)
    ]);
    if (!v[1].meta?.changes) return json(404, { error: "Fotka nenalezena." });
    if (ctx) ctx.waitUntil(caches.default.delete(klicCacheFotky(request.url, id)));
    return json(200, { smazano: true });
  }

  // Knihovna nahraných fotek (k výběru už nahrané fotky)
  if (m === "GET" && cesta === "fotky") {
    const { results } = await env.DB.prepare("SELECT id, nahrano, nahral FROM web_fotky ORDER BY nahrano DESC LIMIT 500").all();
    return json(200, { fotky: results.map(r => ({ src: `/foto/${r.id}.jpg`, nahrano: r.nahrano, nahral: r.nahral })) });
  }

  return json(404, { error: "Neznámá operace." });
}
