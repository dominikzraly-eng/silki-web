// Obsah z administrace rovnou v HTML stránky: sortiment, ceník, termín kurzu, kontakty, fotky a galerie.
// Vidí ho tak i vyhledávače a AI, které nespouští JavaScript (ChatGPT, Perplexity, Seznam). Skript v prohlížeči
// pozná hotovou stránku podle <html data-vykresleno> a data už znovu nenačítá, jen přidá filtry a detail kusu.
// Když se data nepodaří načíst, stránka odejde beze změny a obsah doplní skript jako dřív.
// Značky a texty karet jsou stejné jako v assets/js/main.js (renderCatalog, renderFeatured), měnit obojí.
// Na DE a EN stránkách jsou místo Kč pevné eurové ceny (worker/eur.mjs), česká verze zůstává v Kč.

import { eurFormat, eurPlatne, eurDesetiny, eurCelkem, eurKurz, CZK_NA_EUR } from "./eur.mjs";

const WEB = "https://silkihair.cz";
const SEKCE = ["products", "site", "kurz", "cenik", "images", "galerie"];
// Data se v jednom běhu Workeru drží 10 s, uložení v administraci je v tomtéž běhu zahodí hned
const PLATNOST_MS = 10000;
let pamet = null;

export function zapomenData() { pamet = null; }

async function nactiData(env, origin) {
  if (pamet && Date.now() - pamet.cas < PLATNOST_MS) return pamet;
  const data = {};
  const verze = {};
  const { results } = await env.DB.prepare(
    "SELECT klic, hodnota, verze FROM web_obsah WHERE klic IN (" + SEKCE.map((_, i) => "?" + (i + 1)).join(",") + ")"
  ).bind(...SEKCE).all();
  for (const r of results) { data[r.klic] = JSON.parse(r.hodnota); verze[r.klic] = r.verze; }
  await Promise.all(SEKCE.filter(k => !data[k]).map(async k => {
    const r = await env.ASSETS.fetch(new URL("/data/" + k + ".json", origin));
    if (!r.ok) throw new Error("Chybí data " + k);
    data[k] = await r.json();
    verze[k] = 0;
  }));
  pamet = { cas: Date.now(), data, verze: SEKCE.map(k => verze[k]).join(".") };
  return pamet;
}

// Dnešní datum v Praze (termín kurzu se přepíná podle data, proto je i v ETagu)
export function dnesVPraze() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

const TEXTY = {
  cs: {
    sold: "Prodáno", inStock: "Skladem", shade: "Odstín", length: "Délka", weight: "Gramáž",
    perGram: "Cena / gram", total: "Celková cena", detail: "Detail", catalog: "Sortiment",
    pieces: n => n === 1 ? "kus" : (n >= 2 && n <= 4 ? "kusy" : "kusů"),
    courseOption: d => "Kurz prodlužování vlasů, " + d + ", Praha",
    courseWa: d => "Dobrý den, mám zájem o kurz prodlužování vlasů " + d + ".",
    shades: { "Tmavé": "Tmavé", "Střední": "Střední", "Blond": "Blond" },
    productAlt: (s, l) => s + " culík panenských vlasů " + l + " cm",
    ldName: (s, l, c) => s + " vlasy " + l + " cm, " + c,
    ldDesc: (s, l, g) => "Pravé evropské vlasy na prodlužování. Odstín " + s.toLowerCase() + ", délka " + l + " cm, gramáž " + g + " g.",
    galleryAlt: null,
    locale: "cs-CZ", currency: s => s + " Kč", rateUnit: " Kč"
  },
  de: {
    sold: "Verkauft", inStock: "Vorrätig", shade: "Farbton", length: "Länge", weight: "Gewicht",
    perGram: "Preis / Gramm", total: "Gesamtpreis", detail: "Details", catalog: "Sortiment",
    pieces: () => "Stück",
    courseOption: d => "Kurs Haarverlängerung, " + d + ", Prag",
    courseWa: d => "Guten Tag, ich interessiere mich für den Kurs Haarverlängerung am " + d + ".",
    shades: { "Tmavé": "Dunkel", "Střední": "Mittel", "Blond": "Blond" },
    productAlt: (s, l) => "Zopf aus Virgin-Echthaar, " + s.toLowerCase() + ", " + l + " cm",
    ldName: (s, l, c) => "Echthaar " + s.toLowerCase() + " " + l + " cm, " + c,
    ldDesc: (s, l, g) => "Europäisches Echthaar für Haarverlängerungen. Farbton " + s.toLowerCase() + ", Länge " + l + " cm, Gewicht " + g + " g.",
    galleryAlt: "Haarverlängerung mit Silki Echthaar",
    locale: "de-DE", currency: s => s + " CZK", rateUnit: " CZK"
  },
  en: {
    sold: "Sold", inStock: "In stock", shade: "Shade", length: "Length", weight: "Weight",
    perGram: "Price / gram", total: "Total price", detail: "Details", catalog: "Shop",
    pieces: n => n === 1 ? "piece" : "pieces",
    courseOption: d => "Hair extension course, " + d + ", Prague",
    courseWa: d => "Hello, I am interested in the hair extension course on " + d + ".",
    shades: { "Tmavé": "Dark", "Střední": "Medium", "Blond": "Blonde" },
    productAlt: (s, l) => s + " virgin hair ponytail, " + l + " cm",
    ldName: (s, l, c) => s + " hair " + l + " cm, " + c,
    ldDesc: (s, l, g) => "European human hair for extensions. Shade " + s.toLowerCase() + ", length " + l + " cm, weight " + g + " g.",
    galleryAlt: "Hair extensions with Silki human hair",
    locale: "en-GB", currency: s => "CZK " + s, rateUnit: " CZK"
  }
};
const MESICE_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SIPKA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
const abs = u => { u = String(u || ""); return /^(https?:|\/|data:|blob:)/.test(u) ? u : "/" + u; };
// JSON-LD do <script>: "<" jako <, aby text z administrace nemohl script ukončit
const ldText = o => JSON.stringify(o).replace(/</g, "\\u003c");
const ldScript = o => '<script type="application/ld+json">' + ldText(o) + "</script>";
const dekoduj = s => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

// Celková cena, cena za gram a atribut pro skript. V eurech: cena za gram nahoru na 0,10 €, celek = gramáž × ta cena na celá eura
function ceny(p, T, nf, eur) {
  if (!eur) return { celkem: T.currency(nf.format(Math.round(Number(p.gramaz) * Number(p.cena_g)))), gram: p.cena_g + T.rateUnit, atr: "" };
  const d = eurDesetiny(Number(p.cena_g));
  return { celkem: eur.celkem(eurCelkem(Number(p.gramaz), d)), gram: eur.gram(d), atr: ' data-rate-eur="' + d / 10 + '"' };
}

function karta(p, T, nf, eur) {
  const sold = p.stav === "sold";
  const shade = T.shades[p.odstin] || p.odstin || "";
  const alt = T === TEXTY.cs && p.foto_alt ? p.foto_alt : T.productAlt(shade, p.delka_label);
  const c = ceny(p, T, nf, eur);
  return '<button type="button" class="product' + (sold ? " sold" : "") + '" data-status="' + esc(p.stav) + '" data-num="' + esc(p.cislo) + '" data-shade="' + esc(p.odstin) + '" data-shade-label="' + esc(shade) + '" data-length="' + esc(p.delka_cm) + '" data-length-label="' + esc(p.delka_label) + '" data-grams="' + esc(p.gramaz) + '" data-rate="' + esc(p.cena_g) + '"' + c.atr + ' data-img="' + esc(abs(p.foto)) + '"' + (sold ? ' style="display:none"' : "") + ">" +
    '<div class="media"><img src="' + esc(abs(p.foto)) + '" width="600" height="750" alt="' + esc(alt) + '" loading="lazy"><span class="num">' + esc(p.cislo) + '</span><span class="status ' + (sold ? "out" : "in") + '">' + (sold ? T.sold : T.inStock) + "</span></div>" +
    '<div class="body"><h3>' + esc(shade) + " · " + esc(p.delka_label) + " cm</h3>" +
      '<div class="specs"><div class="row"><span>' + T.shade + "</span><span>" + esc(shade) + '</span></div><div class="row"><span>' + T.length + "</span><span>" + esc(p.delka_label) + ' cm</span></div><div class="row"><span>' + T.weight + "</span><span>" + esc(p.gramaz) + ' g</span></div><div class="row"><span>' + T.perGram + "</span><span>" + esc(c.gram) + "</span></div></div>" +
      '<div class="price"><div><div class="rate">' + T.total + '</div><div class="total" data-total>' + esc(c.celkem) + '</div></div><span class="view-hint">' + T.detail + " " + SIPKA + "</span></div>" +
    "</div></button>";
}

function vyber(p, i, T, nf, eur) {
  const shade = T.shades[p.odstin] || p.odstin || "";
  const alt = T === TEXTY.cs && p.foto_alt ? p.foto_alt : T.productAlt(shade, p.delka_label);
  const c = ceny(p, T, nf, eur);
  return '<a href="sortiment.html" class="product reveal" data-delay="' + i + '" data-grams="' + esc(p.gramaz) + '" data-rate="' + esc(p.cena_g) + '"' + c.atr + '>' +
    '<div class="media"><img src="' + esc(abs(p.foto)) + '" width="600" height="750" alt="' + esc(alt) + '" loading="lazy"><span class="num">' + esc(p.cislo) + '</span><span class="status in">' + T.inStock + "</span></div>" +
    '<div class="body"><h3>' + esc(shade) + " · " + esc(p.delka_label) + " cm</h3>" +
      '<div class="specs"><div class="row"><span>' + T.weight + "</span><span>" + esc(p.gramaz) + ' g</span></div><div class="row"><span>' + T.perGram + "</span><span>" + esc(c.gram) + "</span></div></div>" +
      '<div class="price"><div><div class="rate">' + T.total + '</div><div class="total" data-total>' + esc(c.celkem) + '</div></div><span class="view-hint">' + T.catalog + " " + SIPKA + "</span></div>" +
    "</div></a>";
}

function produktyLd(produkty, T, lang, eur) {
  const skladem = produkty.filter(p => p.stav === "in");
  if (!skladem.length) return null;
  const adresa = WEB + (lang === "cs" ? "" : "/" + lang) + "/sortiment.html";
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "itemListElement": skladem.map((p, i) => {
      const shade = T.shades[p.odstin] || p.odstin || "";
      return {
        "@type": "ListItem",
        "position": i + 1,
        "item": {
          "@type": "Product",
          "name": T.ldName(shade, p.delka_label, p.cislo),
          "sku": String(p.cislo || ""),
          "brand": { "@type": "Brand", "name": "Silki" },
          "image": /^https?:/.test(p.foto) ? p.foto : WEB + abs(p.foto),
          "description": T.ldDesc(shade, p.delka_label, p.gramaz),
          "offers": {
            "@type": "Offer",
            "priceCurrency": eur ? "EUR" : "CZK",
            "price": String(eur ? eurCelkem(Number(p.gramaz), eurDesetiny(Number(p.cena_g))) : Math.round(Number(p.gramaz) * Number(p.cena_g))),
            "availability": "https://schema.org/InStock",
            "itemCondition": "https://schema.org/NewCondition",
            "url": adresa
          }
        }
      };
    })
  };
}

// Termín kurzu z administrace: platí, když je dnes nebo v budoucnu (stejně jako v main.js)
function terminKurzu(kurz, lang, dnes) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((kurz && kurz.datum) || "");
  if (!m || m[0] < dnes) return null;
  const den = lang === "en" ? (+m[3] + " " + MESICE_EN[+m[2] - 1]) : (+m[3] + ". " + +m[2] + ".");
  return { datum: m[0], den, rok: m[1], cely: den + " " + m[1] };
}
const nbsp = s => s.replace(/ /g, " ");

function upravLdKurzu(text, kurz, termin, eur) {
  let ld;
  try { ld = JSON.parse(text); } catch { return text; }
  if (!ld || ld["@type"] !== "Course") return text;
  if (ld.offers && ld.offers["@type"] === "Offer" && typeof kurz.cena === "number" && kurz.cena > 0) {
    ld.offers.price = String(eur ? eurKurz(kurz.cena) : kurz.cena);
    if (eur) ld.offers.priceCurrency = "EUR";
  }
  if (termin) {
    ld.hasCourseInstance = {
      "@type": "CourseInstance",
      "courseMode": "Onsite",
      "startDate": termin.datum,
      "location": { "@type": "Place", "name": "Praha", "address": { "@type": "PostalAddress", "addressLocality": "Praha", "addressCountry": "CZ" } }
    };
  }
  return "\n  " + ldText(ld) + "\n  ";
}

// Stránka .html ze sestaveného webu s daty z administrace. adresa = soubor v dist/, cesta = adresa v prohlížeči.
export async function vykresli(request, env, adresa, cesta) {
  const zaklad = await env.ASSETS.fetch(new Request(adresa, { method: "GET" }));
  if (!zaklad.ok || !/text\/html/i.test(zaklad.headers.get("Content-Type") || "")) return zaklad;
  const lang = /^\/(de|en)(\/|$)/.exec(cesta)?.[1] || "cs";
  let balik;
  try { balik = await nactiData(env, adresa); } catch { return zaklad; }
  const dnes = dnesVPraze();
  // DE a EN v eurech, ale jen s úplnými cenovými daty. Jinak zůstává celá stránka v Kč (jako statické HTML).
  const eur = lang !== "cs" && eurPlatne(balik.data) ? eurFormat(lang) : null;

  // ETag z obsahu souboru (mění se s nasazením), verzí dat a data (termín kurzu)
  const html = await zaklad.text();
  const otisk = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(html))).slice(0, 8), b => b.toString(16).padStart(2, "0")).join("");
  const hlavicky = new Headers(zaklad.headers);
  // Přepočet na eura je v ETagu, po jeho změně se stránka nevrátí z cache prohlížeče jako 304
  const etag = 'W/"' + otisk + "-" + balik.verze + "-" + dnes + (eur ? "-eur" + CZK_NA_EUR : "") + '"';
  hlavicky.set("ETag", etag);
  hlavicky.set("Cache-Control", "no-cache");
  hlavicky.set("Content-Type", "text/html; charset=utf-8");
  hlavicky.delete("Content-Length");
  hlavicky.delete("Last-Modified");
  if ((request.headers.get("If-None-Match") || "").split(",").map(s => s.trim()).includes(etag)) {
    return new Response(null, { status: 304, headers: hlavicky });
  }
  if (request.method === "HEAD") return new Response(null, { status: 200, headers: hlavicky });

  const T = TEXTY[lang];
  const nf = new Intl.NumberFormat(T.locale);
  const cislo = n => Number(n).toLocaleString(T.locale);
  const { products, site, kurz, cenik, images, galerie } = balik.data;
  const produkty = Array.isArray(products && products.produkty) ? products.produkty : [];
  const termin = terminKurzu(kurz, lang, dnes);
  const hrefPro = {
    wa_link: site && site.telefon_whatsapp ? "https://wa.me/" + site.telefon_whatsapp : null,
    mailto_link: site && site.email ? "mailto:" + site.email : null,
    instagram_link: site && site.instagram_url ? site.instagram_url : null
  };

  let katalog = false;
  let kanonicka = null;
  const drobky = [];
  let ldBuf = "";

  const rw = new HTMLRewriter()
    .on("html", {
      element(e) {
        e.setAttribute("data-vykresleno", "1");
        // Měna stránky pro skript v prohlížeči (detail kusu a součty počítá z data-rate-eur na kartě)
        if (eur) e.setAttribute("data-mena", "EUR");
      }
    })
    .on('link[rel="canonical"]', { element(e) { kanonicka = e.getAttribute("href"); } })
    .on('script[type="application/ld+json"]', {
      text(t) {
        ldBuf += t.text;
        if (!t.lastInTextNode) { t.remove(); return; }
        const hotovo = kurz ? upravLdKurzu(ldBuf, kurz, termin, eur) : ldBuf;
        ldBuf = "";
        t.replace(hotovo, { html: true });
      }
    })
    .on("[data-site]", {
      element(e) {
        const k = e.getAttribute("data-site");
        // Lokalita je v datech česky, na DE/EN stránkách zůstává přeložený text z HTML
        if (lang !== "cs" && /^lokalita/.test(k)) return;
        if (site && site[k] != null) e.setInnerContent(String(site[k]));
      }
    })
    .on("[data-site-href]", { element(e) { const h = hrefPro[e.getAttribute("data-site-href")]; if (h) e.setAttribute("href", h); } })
    .on("[data-img-key]", {
      element(e) {
        const z = images && images[e.getAttribute("data-img-key")];
        if (!z || !z.src) return;
        e.setAttribute("src", abs(z.src));
        if (z.alt && lang === "cs") e.setAttribute("alt", z.alt);
      }
    })
    .on("[data-kurz-cena]", {
      element(e) {
        const n = kurz && kurz[e.getAttribute("data-kurz-cena")];
        if (typeof n === "number" && n > 0) e.setInnerContent(eur ? eur.kurzPart(eurKurz(n)).zahl : cislo(n));
      }
    })
    // Jednotka u ceny (CZK, CZK/g) se přepíše jen s eurovým ceníkem, jinak zůstane v Kč jako čísla
    .on("[data-mena-jednotka]", {
      element(e) {
        if (!eur) return;
        const k = e.getAttribute("data-mena-jednotka");
        if (k === "gram") e.setInnerContent("€/g");
        else if (k.startsWith("prace:")) e.setInnerContent(eur.pracePart(eurDesetiny(cenik.prace[k.slice(6)])).einheit);
        else if (k.startsWith("kurz:")) e.setInnerContent(eur.kurzPart(eurKurz(kurz[k.slice(5)])).einheit);
      }
    })
    .on("[data-mena-text]", {
      element(e) { if (eur) e.setInnerContent(eur.text(e.getAttribute("data-mena-text")), { html: true }); }
    })
    .on("[data-kurz-stav]", {
      element(e) {
        if (!termin) return;
        if (e.getAttribute("data-kurz-stav") === "termin") e.removeAttribute("hidden"); else e.setAttribute("hidden", "");
      }
    })
    .on("[data-kurz]", {
      element(e) {
        if (!termin) return;
        const druh = e.getAttribute("data-kurz");
        if (druh === "den") e.setInnerContent(nbsp(termin.den));
        else if (druh === "rok") e.setInnerContent(termin.rok);
        else if (druh === "volba") e.setInnerContent(T.courseOption(nbsp(termin.cely)));
        else if (druh === "wa") {
          const href = (e.getAttribute("href") || "").split("?")[0];
          if (href) e.setAttribute("href", href + "?text=" + encodeURIComponent(T.courseWa(termin.cely)));
        }
      }
    })
    .on("[data-cena-prace]", {
      element(e) {
        const n = cenik && cenik.prace && cenik.prace[e.getAttribute("data-cena-prace")];
        if (typeof n === "number") e.setInnerContent(eur ? eur.pracePart(eurDesetiny(n)).zahl : cislo(n));
      }
    })
    .on("[data-cenik-radky]", {
      element(e) {
        if (!cenik || !Array.isArray(cenik.radky) || !cenik.radky.length) return;
        e.setInnerContent(cenik.radky.map(r =>
          "<tr><td>" + esc(String(r.delka || "").replace(/ ?- ?/, "–")) + "</td>" +
          [r.tmave, r.stredni, r.blond].map(n => "<td>" + esc(eur ? eur.gramZahl(eurDesetiny(Number(n))) : cislo(n)) + "</td>").join("") + "</tr>"
        ).join(""), { html: true });
      }
    })
    .on("[data-gallery]", {
      element(e) {
        const polozky = (galerie && galerie.polozky) || [];
        e.setInnerContent(polozky.map(p =>
          '<figure class="shot reveal"><img src="' + esc(abs(p.src)) + '" alt="' + esc(T.galleryAlt || p.alt || "") + '" loading="lazy"></figure>'
        ).join(""), { html: true });
      }
    })
    .on("[data-catalog]", {
      element(e) { katalog = true; e.setInnerContent(produkty.map(p => karta(p, T, nf, eur)).join(""), { html: true }); }
    })
    .on("[data-catalog-count]", {
      element(e) { const n = produkty.filter(p => p.stav !== "sold").length; e.setInnerContent("<strong>" + n + "</strong> " + T.pieces(n), { html: true }); }
    })
    .on("[data-featured]", {
      element(e) {
        const vybrane = produkty.filter(p => p.vyber_domu && p.stav === "in").slice(0, 3);
        e.setInnerContent(vybrane.map((p, i) => vyber(p, i, T, nf, eur)).join(""), { html: true });
      }
    })
    // Drobečková navigace pro vyhledávače podle viditelných drobečků na stránce
    .on("nav.crumbs a", {
      element(e) { drobky.push({ href: e.getAttribute("href"), text: "" }); },
      text(t) { if (drobky.length) drobky[drobky.length - 1].text += t.text; }
    })
    .on("nav.crumbs > span", {
      element() { drobky.push({ href: null, text: "" }); },
      text(t) { if (drobky.length) drobky[drobky.length - 1].text += t.text; }
    })
    .on("body", {
      element(e) {
        e.onEndTag(konec => {
          const ld = [];
          if (katalog) { const p = produktyLd(produkty, T, lang, eur); if (p) ld.push(p); }
          const polozky = drobky.map(d => ({ ...d, text: dekoduj(d.text) })).filter(d => d.text && d.text !== "/");
          const posledni = polozky[polozky.length - 1];
          if (polozky.length >= 2 && !posledni.href) {
            ld.push({
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              "itemListElement": polozky.map((d, i) => {
                let url = null;
                try { url = new URL(d.href || kanonicka || cesta, WEB + cesta).href.replace(/index\.html$/, ""); } catch { /* bez adresy */ }
                return { "@type": "ListItem", "position": i + 1, "name": d.text, ...(url ? { "item": url } : {}) };
              })
            });
          }
          if (ld.length) konec.before(ld.map(ldScript).join(""), { html: true });
        });
      }
    });
  return rw.transform(new Response(html, { status: 200, headers: hlavicky }));
}

// ---------- Sitemap a llms.txt ----------

// Které stránky ukazují kterou sekci z administrace (lastmod v sitemap, IndexNow po uložení)
export const STRANKY_SEKCE = {
  products: ["/", "/sortiment.html", "/de/", "/de/sortiment.html", "/en/", "/en/sortiment.html"],
  kurz: ["/kurzy.html", "/de/kurzy.html", "/en/kurzy.html"],
  cenik: ["/cenik.html", "/de/cenik.html", "/en/cenik.html"],
  galerie: ["/reference.html", "/de/reference.html", "/en/reference.html"]
};

// lastmod podle posledního uložení sekce v administraci (když je novější než datum v souboru)
export async function sitemap(env, odpoved) {
  let radky = [];
  try {
    radky = (await env.DB.prepare("SELECT klic, upraveno FROM web_obsah").all()).results;
  } catch { return odpoved; }
  const posledni = {};
  for (const r of radky) {
    const den = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague" }).format(new Date(r.upraveno));
    for (const s of STRANKY_SEKCE[r.klic] || []) if (!posledni[s] || posledni[s] < den) posledni[s] = den;
  }
  if (!Object.keys(posledni).length) return odpoved;
  const xml = await odpoved.text();
  const novy = xml.replace(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g, (cely, loc, lastmod) => {
    const d = posledni[loc.replace(WEB, "")];
    return d && d > lastmod ? "<loc>" + loc + "</loc><lastmod>" + d + "</lastmod>" : cely;
  });
  const h = new Headers(odpoved.headers);
  h.delete("Content-Length");
  h.delete("ETag");
  h.set("Cache-Control", "no-cache");
  return new Response(novy, { status: 200, headers: h });
}

// llms.txt: termín a cena kurzu a kusy skladem z administrace
export async function llms(env, odpoved, origin) {
  let balik;
  try { balik = await nactiData(env, origin); } catch { return odpoved; }
  const { products, kurz } = balik.data;
  const nf = new Intl.NumberFormat("cs-CZ");
  let text = await odpoved.text();
  if (kurz && typeof kurz.cena === "number" && kurz.cena > 0) {
    const termin = terminKurzu(kurz, "cs", dnesVPraze());
    const radek = "- Kurz: metoda keratin, Praha, " + nf.format(kurz.cena) + " Kč" +
      (typeof kurz.cena_balicek === "number" && kurz.cena_balicek > 0 ? ", se startovacím balíčkem " + nf.format(kurz.cena_balicek) + " Kč" : "") +
      (termin ? ", nejbližší termín " + termin.cely : "");
    text = text.replace(/^- Kurz: .*$/m, radek);
  }
  const skladem = ((products && products.produkty) || []).filter(p => p.stav === "in");
  if (skladem.length) {
    text = text.trimEnd() + "\n\n## Skladem teď (" + dnesVPraze() + ")\n\n" + skladem.map(p =>
      "- " + p.cislo + ": " + String(p.odstin || "").toLowerCase() + ", " + p.delka_label + " cm, " + p.gramaz + " g, " +
      p.cena_g + " Kč/g, celkem " + nf.format(Math.round(Number(p.gramaz) * Number(p.cena_g))) + " Kč"
    ).join("\n") + "\n\nDetail a poptávka kusu: https://silkihair.cz/sortiment.html\n";
  }
  const h = new Headers(odpoved.headers);
  h.delete("Content-Length");
  h.delete("ETag");
  h.set("Cache-Control", "no-cache");
  h.set("Content-Type", "text/plain; charset=utf-8");
  return new Response(text, { status: 200, headers: h });
}

// ---------- IndexNow ----------
// Po uložení sekce v administraci dostanou Bing, Seznam a Yandex adresy dotčených stránek.
// Stejnou sekci ohlásí nejvýš jednou za 15 minut (víc uložení po sobě je jedna změna).
const INDEXNOW_KLIC = "6c308a4afce9e2027f9cee01920c4743";

export async function ohlasZmenu(klic, origin) {
  const stranky = STRANKY_SEKCE[klic];
  if (!stranky || new URL(origin).hostname !== "silkihair.cz") return;
  const znacka = new Request(WEB + "/__indexnow/" + klic);
  const cache = caches.default;
  if (await cache.match(znacka)) return;
  await cache.put(znacka, new Response("1", { headers: { "Cache-Control": "max-age=900" } }));
  await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: "silkihair.cz", key: INDEXNOW_KLIC, keyLocation: WEB + "/" + INDEXNOW_KLIC + ".txt", urlList: stranky.map(s => WEB + s) })
  });
}
