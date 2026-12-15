// Cloudflare Worker pro silkihair.cz: statický web (adresy .html zůstávají beze změny),
// přihlášení e-mailem a heslem (/prihlaseni, účty v D1), administrace obsahu webu (/admin/, obsah
// a fotky v D1, web je čte přes /data/*.json a /foto/*.jpg), vlastní měření návštěvnosti bez cookies (/api/mereni)
// a interní CRM (/api/crm/*, data v D1).
import { handle as crm } from "../netlify/functions/crm/core.mjs";
import { d1Store } from "./store-d1.mjs";
import { prihlaseny, jmenoVCrm } from "./ucty.mjs";
import { prihlaseni, heslo, ucty, odhlaseni, zTohotoWebu } from "./stranky-uctu.mjs";
import { verejnaData, verejnaFotka, apiWebu } from "./obsah.mjs";
import { prijmiUdalost, zapisRobota, apiNavstevnost } from "./mereni.mjs";
import { potvrdPoptavku } from "./posta.mjs";
import { vykresli, sitemap, llms } from "./predvykresleni.mjs";

const jsonOdpoved = (status, data) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
});

const naPrihlaseni = (url) => new Response(null, {
  status: 302,
  headers: { Location: "/prihlaseni?dalsi=" + encodeURIComponent(url.pathname + url.search), "Cache-Control": "no-store" }
});

const cteni = m => m === "GET" || m === "HEAD";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Administrace jen pod přesnou adresou /admin (zakódovaná písmena nebo jiná velikost by obešla kontrolu přihlášení)
    let rozkodovana = path;
    try { rozkodovana = decodeURIComponent(path); } catch { /* nechat */ }
    if (/^\/admin(\/|$)/i.test(rozkodovana) && !/^\/admin(\/|$)/.test(path)) return new Response("Not Found", { status: 404 });

    if (path === "/prihlaseni" || path === "/prihlaseni/") {
      return prihlaseni(request, env, await prihlaseny(request, env.DB));
    }
    if (path === "/admin/odhlaseni") return odhlaseni(request, env, await prihlaseny(request, env.DB));

    if (path === "/api/ucet") {
      const p = await prihlaseny(request, env.DB);
      if (!p) return jsonOdpoved(401, { error: "Nejste přihlášeni." });
      const u = p.uzivatel;
      return jsonOdpoved(200, { jmeno: u.jmeno, email: u.email, role: u.role, admin: p.admin, osoba: u.osoba, crm: jmenoVCrm(u), csrf: p.csrf, zmenitHeslo: u.mustChange });
    }

    // Obsah webu pro návštěvníky: z databáze, dokud nic neuloženo, tak soubory z buildu
    let m = /^\/data\/([a-z]+)\.json$/.exec(path);
    if (m && cteni(request.method)) return verejnaData(request, env, m[1]);
    m = /^\/foto\/([^/]+)\.jpg$/.exec(path);
    if (m && cteni(request.method)) return verejnaFotka(request, env, ctx, m[1]);

    if (path === "/api/mereni") return prijmiUdalost(request, env, ctx);

    if (path.startsWith("/api/web/")) {
      const p = await prihlaseny(request, env.DB);
      if (!p) return jsonOdpoved(401, { error: "Přihlášení vypršelo. Přihlaste se znovu." });
      if (p.uzivatel.mustChange) return jsonOdpoved(403, { error: "Nejdřív si nastavte vlastní heslo." });
      if (!cteni(request.method) && !zTohotoWebu(request)) return jsonOdpoved(403, { error: "Nepovolený původ požadavku." });
      if (path === "/api/web/navstevnost" || path === "/api/web/navstevnost.csv") {
        return apiNavstevnost(request, env, p).catch(() => jsonOdpoved(500, { error: "Návštěvnost se teď nepodařilo načíst, zkuste to za chvíli." }));
      }
      return apiWebu(request, env, p, ctx);
    }

    if (path.startsWith("/api/crm/")) {
      // Klíč pro Clauda chodí v hlavičce Authorization, lidé přes přihlášení (cookie)
      const p = await prihlaseny(request, env.DB);
      const zCookie = p && !p.uzivatel.mustChange && !request.headers.get("Authorization");
      if (zCookie && !cteni(request.method) && !zTohotoWebu(request)) return jsonOdpoved(403, { error: "Nepovolený původ požadavku." });
      // Poptávka z webu: po uložení do CRM jde zákazníkovi potvrzení e-mailem (jen s ověřením Turnstile, viz posta.mjs)
      const kopiePoptavky = path === "/api/crm/lead" && request.method === "POST" ? request.clone() : null;
      const odpoved = await crm(request, {
        store: d1Store(env.DB),
        sessionUser: zCookie ? jmenoVCrm(p.uzivatel) : null,
        isAdmin: Boolean(zCookie && p.admin),
        ip: request.headers.get("CF-Connecting-IP")
      });
      if (kopiePoptavky && odpoved.status === 200) ctx.waitUntil(potvrdPoptavku(kopiePoptavky, env, url.origin, request.headers.get("CF-Connecting-IP") || ""));
      return odpoved;
    }

    // Administrace: stránky jen pro přihlášené, soubory (skripty, styly, config) volně jako dřív
    if (path === "/admin/heslo" || path === "/admin/ucty" || ((path === "/admin" || path.startsWith("/admin/")) && !/\.(?!html$)[a-z0-9]+$/i.test(path))) {
      const p = await prihlaseny(request, env.DB);
      if (!p) return naPrihlaseni(url);
      if (p.uzivatel.mustChange && path !== "/admin/heslo") return Response.redirect(new URL("/admin/heslo", url), 302);
      if (path === "/admin/heslo") return heslo(request, env, p);
      if (path === "/admin/ucty") return ucty(request, env, p);
      if (!cteni(request.method)) return new Response("Method Not Allowed", { status: 405 });
      if (!path.endsWith("/") && !path.endsWith(".html")) {
        const dir = await env.ASSETS.fetch(new URL(path + "/index.html", url), { method: "HEAD" });
        if (dir.ok) return Response.redirect(new URL(path + "/" + url.search, url), 301);
      }
      const r = await env.ASSETS.fetch(new URL(path.endsWith("/") ? path + "index.html" : path, url));
      if (r.ok) {
        const out = new Response(r.body, r);
        out.headers.set("Cache-Control", "private, no-store");
        return out;
      }
    } else if (path.startsWith("/admin/")) {
      return env.ASSETS.fetch(request);
    }

    // Návštěvy vyhledávačů a AI (bez IP, jen veřejné stránky na hlavní doméně), stránku nezdrží
    zapisRobota(request, env, ctx);
    // Stránky .html, robots.txt, sitemap.xml a llms.txt jdou přes worker kvůli přehledu robotů (run_worker_first).
    // Stránky dostanou obsah z administrace přímo do HTML (worker/predvykresleni.mjs).
    const hotovo = r => r.ok || r.status === 304;
    if (cteni(request.method) && /\.(html|txt|xml)$/i.test(path)) {
      if (/\.html$/i.test(path)) {
        const r = await vykresli(request, env, new URL(path, url), path);
        if (r.status !== 404) return r;
      } else if (request.method === "GET" && (path === "/sitemap.xml" || path === "/llms.txt")) {
        const r = await env.ASSETS.fetch(new Request(new URL(path, url)));
        if (r.ok) return path === "/sitemap.xml" ? sitemap(env, r) : llms(env, r, url.origin);
      } else {
        const r = await env.ASSETS.fetch(request);
        if (r.status !== 404) return r;
      }
    }

    // Sem se dostanou jen požadavky, které nejsou přímo souborem (statické soubory obslouží Cloudflare sám)
    if (!cteni(request.method)) return new Response("Method Not Allowed", { status: 405 });
    if (path.endsWith("/")) {
      const r = await vykresli(request, env, new URL(path + "index.html", url), path);
      if (hotovo(r)) return r;
    } else if (!/\.[a-z0-9]+$/i.test(path)) {
      // /kontakt → kontakt.html, složka → lomítko
      const dir = await env.ASSETS.fetch(new URL(path + "/index.html", url), { method: "HEAD" });
      if (dir.ok) return Response.redirect(new URL(path + "/" + url.search, url), 301);
      const page = await vykresli(request, env, new URL(path + ".html", url), path);
      if (hotovo(page)) return page;
    }
    // Chybová stránka v jazyce části webu, ve které návštěvník je
    const lang = /^\/(de|en)\//.exec(path);
    let nf = lang ? await env.ASSETS.fetch(new URL("/" + lang[1] + "/404.html", url)) : null;
    if (!nf || !nf.ok) nf = await env.ASSETS.fetch(new URL("/404.html", url));
    return new Response(nf.body, { status: 404, headers: nf.headers });
  }
};
