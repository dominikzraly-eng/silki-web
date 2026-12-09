// Úprava obsahu webu silkihair.cz: přehled, sortiment, ceník, kontakty, kurz, fotky, galerie, návštěvnost.
// Ukládá do databáze přes /api/web/*, web změnu ukáže hned. Pravidla polí: web-schema.mjs.
import { SEKCE, sekce, zkontroluj } from "./web-schema.mjs";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const kopie = v => JSON.parse(JSON.stringify(v));
const adresa = src => !src ? "" : /^(https?:|\/)/.test(src) ? src : "/" + src;
const kc = n => new Intl.NumberFormat("cs-CZ").format(Math.round(n)) + " Kč";
const kdy = ms => new Date(ms).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });

const ICONS = {
  products: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
  site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
  kurz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  images: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
  galerie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
  prehled: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>',
  cenik: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h9l5 5v15H6z"/><path d="M15 2v5h5M9 12h8M9 16h8"/></svg>',
  navstevnost: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15v3M12 10v8M17 6v12"/></svg>',
  vice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>'
};

// Menu: na mobilu dole jen to, co se mění nejčastěji, zbytek ve Více. Na počítači všechno vlevo.
const MENU = [
  { view: "prehled", nazev: "Přehled", mobil: true, veta: "" },
  { view: "products", nazev: "Sortiment", mobil: true, veta: "Culíky na webu, ceny a co je skladem." },
  { view: "galerie", nazev: "Galerie", mobil: true, veta: "Fotky proměn na stránce Reference." },
  { view: "kurz", nazev: "Kurz", mobil: true, veta: "Termín a cena dalšího kurzu." },
  { view: "cenik", nazev: "Ceník", veta: "Ceny práce a tabulka cen za gram." },
  { view: "images", nazev: "Fotky na webu", veta: "Fotky na konkrétních místech stránek." },
  { view: "site", nazev: "Kontakty", veta: "Telefon, WhatsApp, e-mail a Instagram." },
  { view: "navstevnost", nazev: "Návštěvnost", veta: "Kolik lidí na web chodí, odkud a na co klikají." },
  { view: "vice", nazev: "Více", jenMobil: true, veta: "" }
];
const polozkaMenu = view => MENU.find(m => m.view === view);
const plural = (n, a, b, c) => n === 1 ? a : n >= 2 && n <= 4 ? b : c;

const state = {
  ucet: null,
  obsah: null,
  view: polozkaMenu(localStorage.getItem("web_view")) ? localStorage.getItem("web_view") : "prehled",
  razeni: null,
  knihovna: null
};

// ---------- Server ----------

class ChybaApi extends Error {
  constructor(text, status) { super(text); this.status = status; }
}

function naPrihlaseni() {
  location.href = "/prihlaseni?dalsi=" + encodeURIComponent("/admin/");
}

async function api(metoda, cesta, telo, typ) {
  const hlavicky = {};
  if (telo !== undefined) hlavicky["Content-Type"] = typ || "application/json";
  let res;
  try {
    res = await fetch(cesta, { method: metoda, headers: hlavicky, body: telo === undefined ? undefined : typ ? telo : JSON.stringify(telo), credentials: "same-origin" });
  } catch {
    throw new ChybaApi("Nejde se spojit se serverem. Zkontrolujte internet a zkuste to znovu.", 0);
  }
  if (res.status === 401) { naPrihlaseni(); throw new ChybaApi("Přihlášení vypršelo.", 401); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ChybaApi(data.error || "Něco se nepovedlo, zkuste to znovu.", res.status);
  return data;
}

function sync(stav) {
  const s = $(".sync");
  if (s) s.className = "sync" + (stav ? " " + stav : "");
}

let toastTimer;
function toast(text, chyba) {
  const t = $("#toast");
  t.textContent = text;
  t.className = "toast show" + (chyba ? " err" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = "toast" + (chyba ? " err" : ""); }, chyba ? 6000 : 2600);
}

async function nactiObsah() {
  sync("busy");
  try {
    state.obsah = await api("GET", "/api/web/obsah");
    sync("");
  } catch (e) {
    sync("err");
    throw e;
  }
}

// Uloží celou sekci. Vrací true, když se má otevřený panel zavřít.
async function ulozSekci(klic, hodnota, hlaska = "Uloženo. Na webu je to hned.") {
  try {
    zkontroluj(klic, hodnota);
  } catch (e) {
    ukazChybu(e.message);
    return false;
  }
  sync("busy");
  try {
    state.obsah[klic] = await api("PUT", "/api/web/obsah/" + klic, { hodnota, verze: state.obsah[klic].verze });
    sync("");
    state.razeni = null;
    render();
    toast(hlaska);
    return true;
  } catch (e) {
    sync("err");
    if (e.status === 409) {
      toast(e.message, true);
      await nactiObsah().catch(() => {});
      state.razeni = null;
      render();
      return true;
    }
    ukazChybu(e.message);
    return false;
  }
}

function ukazChybu(text) {
  const misto = $(".sheet .chyba") || $("#view .chyba");
  if (misto) {
    misto.textContent = text;
    misto.scrollIntoView({ block: "nearest", behavior: "smooth" });
  } else {
    toast(text, true);
  }
}

// ---------- Fotky ----------

async function zmensitFoto(file, max, kvalita) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(ok, "image/jpeg", kvalita));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function nahrajFoto(file) {
  let blob;
  try {
    blob = await zmensitFoto(file, 2000, 0.85);
    if (blob.size > 1800 * 1024) blob = await zmensitFoto(file, 1600, 0.8);
  } catch {
    throw new Error("Tenhle soubor neumím otevřít jako fotku. Zkuste JPEG nebo fotku přímo z telefonu.");
  }
  const { src } = await api("POST", "/api/web/fotka", blob, "image/jpeg");
  state.knihovna?.unshift({ src });
  return src;
}

async function nactiKnihovnu() {
  if (state.knihovna) return state.knihovna;
  const [nove, puvodni] = await Promise.all([
    api("GET", "/api/web/fotky").then(d => d.fotky.map(f => ({ src: f.src }))),
    fetch("/admin/fotky-webu.json").then(r => (r.ok ? r.json() : [])).catch(() => [])
  ]);
  state.knihovna = [...nove, ...puvodni.map(src => ({ src }))];
  return state.knihovna;
}

// ---------- Pole formuláře podle schématu ----------

function poleHtml(def, hodnota, cesta) {
  const id = "p-" + cesta.replace(/[^a-z0-9]/gi, "-");
  const napoveda = def.napoveda ? `<small class="hint">${esc(def.napoveda)}</small>` : "";
  switch (def.typ) {
    case "text":
      return `<label class="field"><span>${esc(def.label)}</span><input id="${id}" data-pole="${esc(cesta)}" value="${esc(hodnota)}" maxlength="${def.max || 300}"${def.povinne ? " required" : ""} autocomplete="off">${napoveda}</label>`;
    case "cislo":
      return `<label class="field"><span>${esc(def.label)}</span><input id="${id}" data-pole="${esc(cesta)}" type="number" inputmode="decimal" step="any" min="${def.min ?? 0}" value="${esc(hodnota)}"${def.povinne ? " required" : ""}>${napoveda}</label>`;
    case "volba":
      return `<fieldset><legend>${esc(def.label)}</legend><div class="seg">${def.moznosti.map(m =>
        `<label><input type="radio" name="${esc(cesta)}" data-pole="${esc(cesta)}" value="${esc(m.value)}"${(hodnota || def.vychozi) === m.value ? " checked" : ""}>${esc(m.label)}</label>`).join("")}</div>${napoveda}</fieldset>`;
    case "ano_ne":
      return `<div class="field"><label class="check"><input type="checkbox" data-pole="${esc(cesta)}"${hodnota === true ? " checked" : ""}>${esc(def.label)}</label>${napoveda}</div>`;
    case "datum":
      return `<div class="datum-radek"><label class="field"><span>${esc(def.label)}</span><input id="${id}" data-pole="${esc(cesta)}" type="date" value="${esc(hodnota)}"></label><button type="button" class="btn" data-vymazat="${id}">Bez termínu</button></div>${napoveda}`;
    case "fotka":
      return `<div class="field"><span>${esc(def.label)}</span>
        <div class="foto-pick">
          ${hodnota ? `<img class="nahled" src="${esc(adresa(hodnota))}" alt="">` : `<div class="ph">Bez fotky</div>`}
          <input type="hidden" data-pole="${esc(cesta)}" value="${esc(hodnota)}">
          <div class="acts">
            <label class="btn small soubor">Nahrát fotku<input type="file" accept="image/*" data-nahrat></label>
            <button type="button" class="btn small" data-knihovna aria-expanded="false">Vybrat z nahraných</button>
          </div>
        </div>
        <div class="knihovna hidden" role="group" aria-label="Nahrané fotky"></div>
      </div>`;
    case "objekt":
      return `<fieldset class="skupina"><legend>${esc(def.label)}</legend>${def.pole.map(p => poleHtml(p, hodnota?.[p.name], cesta + "." + p.name)).join("")}</fieldset>`;
    default:
      return "";
  }
}

function prectiPole(def, koren, cesta) {
  if (def.typ === "objekt") return Object.fromEntries(def.pole.map(p => [p.name, prectiPole(p, koren, cesta + "." + p.name)]));
  if (def.typ === "volba") return $$(`input[data-pole="${CSS.escape(cesta)}"]`, koren).find(i => i.checked)?.value ?? def.vychozi;
  const el = $(`[data-pole="${CSS.escape(cesta)}"]`, koren);
  if (!el) return undefined;
  if (def.typ === "ano_ne") return el.checked;
  if (def.typ === "cislo") return el.value === "" ? "" : Number(el.value);
  return el.value.trim();
}

const prectiPolozku = (pole, koren) => Object.fromEntries(pole.map(p => [p.name, prectiPole(p, koren, p.name)]));

function vychoziPolozka(pole) {
  return Object.fromEntries(pole.map(p => [p.name, p.typ === "ano_ne" ? false : p.typ === "volba" ? p.vychozi : p.typ === "objekt" ? vychoziPolozka(p.pole) : ""]));
}

// Fotky, knihovna a mazání data v jednom formuláři
function oziveniPoli(koren) {
  koren.addEventListener("change", async e => {
    const vstup = e.target.closest("input[data-nahrat]");
    if (!vstup || !vstup.files[0]) return;
    const pole = vstup.closest(".field");
    const tlacitko = vstup.closest(".soubor");
    tlacitko.classList.add("busy");
    tlacitko.firstChild.textContent = "Nahrávám…";
    try {
      nastavFotku(pole, await nahrajFoto(vstup.files[0]));
    } catch (err) {
      ukazChybu(err.message);
    } finally {
      tlacitko.firstChild.textContent = "Nahrát fotku";
      vstup.value = "";
    }
  });
  koren.addEventListener("click", async e => {
    const vymazat = e.target.closest("[data-vymazat]");
    if (vymazat) { const d = $("#" + vymazat.dataset.vymazat); d.value = ""; d.dispatchEvent(new Event("input", { bubbles: true })); return; }
    const kn = e.target.closest("[data-knihovna]");
    if (kn) {
      const box = $(".knihovna", kn.closest(".field"));
      const otevrit = box.classList.contains("hidden");
      box.classList.toggle("hidden", !otevrit);
      kn.setAttribute("aria-expanded", String(otevrit));
      if (!otevrit) return;
      box.innerHTML = `<p class="muted small">Načítám…</p>`;
      try {
        const fotky = await nactiKnihovnu();
        const vybrana = $("input[data-pole]", kn.closest(".field")).value;
        box.innerHTML = fotky.length ? fotky.map(f => `<div class="kn-polozka">
          <button type="button" data-vyber="${esc(f.src)}" aria-pressed="${f.src === vybrana}" aria-label="Vybrat tuto fotku"><img src="${esc(adresa(f.src))}" alt="" loading="lazy"></button>
          ${f.src.startsWith("/foto/") ? `<button type="button" class="kn-smazat" data-smazat-fotku="${esc(f.src)}" aria-label="Smazat fotku z knihovny">×</button>` : ""}
        </div>`).join("") : `<p class="muted small">Zatím žádné fotky.</p>`;
      } catch (err) {
        box.innerHTML = `<p class="muted small">${esc(err.message)}</p>`;
      }
      return;
    }
    const smazat = e.target.closest("[data-smazat-fotku]");
    if (smazat) {
      const src = smazat.dataset.smazatFotku;
      if (!confirm("Smazat fotku z knihovny natrvalo? Jde to jen u fotky, která na webu nikde není.")) return;
      smazat.disabled = true;
      try {
        await api("DELETE", "/api/web/fotka/" + src.slice(6, -4));
        state.knihovna = state.knihovna?.filter(f => f.src !== src) || null;
        const pole = smazat.closest(".field");
        if ($("input[data-pole]", pole).value === src) {
          $("input[data-pole]", pole).value = "";
          const ph = document.createElement("div");
          ph.className = "ph";
          ph.textContent = "Bez fotky";
          $(".nahled", pole)?.replaceWith(ph);
        }
        smazat.closest(".kn-polozka").remove();
        toast("Fotka smazaná z knihovny.");
      } catch (err) {
        smazat.disabled = false;
        toast(err.message, true);
      }
      return;
    }
    const vyber = e.target.closest("[data-vyber]");
    if (vyber) {
      const pole = vyber.closest(".field");
      nastavFotku(pole, vyber.dataset.vyber);
      $(".knihovna", pole).classList.add("hidden");
      $("[data-knihovna]", pole).setAttribute("aria-expanded", "false");
    }
  });
}

function nastavFotku(pole, src) {
  $("input[data-pole]", pole).value = src;
  const misto = $(".nahled, .ph", pole);
  const img = document.createElement("img");
  img.className = "nahled";
  img.alt = "";
  img.src = adresa(src);
  misto.replaceWith(img);
}

// ---------- Panel (sheet) ----------

let posledniFokus;
function openSheet(titulek, telo, onSave, onDelete, popisUlozit = "Uložit") {
  posledniFokus = document.activeElement;
  $("#sheet-root").innerHTML = `
    <div class="sheet-backdrop">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <form id="sheet-form" novalidate>
          <div class="sheet-head"><h2 id="sheet-title" tabindex="-1">${esc(titulek)}</h2><button type="button" class="close" data-close aria-label="Zavřít">×</button></div>
          <div class="f">${telo}</div>
          ${onSave ? `<div class="sheet-foot">
            <div class="chyba" role="alert"></div>
            ${onDelete ? `<button type="button" class="btn danger" data-del>Smazat</button>` : ""}
            <span class="grow"></span>
            <button type="button" class="btn" data-close>Zrušit</button>
            <button type="submit" class="btn primary">${esc(popisUlozit)}</button>
          </div>` : ""}
        </form>
      </div>
    </div>`;
  document.body.style.overflow = "hidden";
  const bd = $(".sheet-backdrop");
  bd.addEventListener("click", e => { if (e.target === bd || e.target.closest("[data-close]")) closeSheet(); });
  const form = $("#sheet-form");
  oziveniPoli(form);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!onSave) return;
    $(".chyba", form).textContent = "";
    const btn = $("button[type=submit]", form);
    btn.disabled = true;
    const ok = await onSave(form);
    btn.disabled = false;
    if (ok) closeSheet();
  });
  if (onDelete) $("[data-del]", form).addEventListener("click", async () => { if (await onDelete()) closeSheet(); });
  $("#sheet-title").focus({ preventScroll: true });
  return form;
}

function closeSheet() {
  $("#sheet-root").innerHTML = "";
  document.body.style.overflow = "";
  if (posledniFokus && document.contains(posledniFokus)) posledniFokus.focus();
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && $(".sheet")) closeSheet(); });

// ---------- Kostra ----------

function renderShell() {
  $("#app").innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">Silki<span class="sub">web</span></div>
        <span class="sync" title="Stav ukládání"></span>
        <div class="spacer"></div>
        <a class="btn small" href="/" target="_blank" rel="noopener">Web</a>
        <a class="btn small" href="/admin/crm/">CRM</a>
        <button type="button" class="btn small" data-ucet>${esc(state.ucet.jmeno)}</button>
      </header>
      <nav class="nav" aria-label="Sekce webu">
        ${MENU.map(m => `<button type="button" data-view="${m.view}"${m.jenMobil ? ' class="mob-only"' : m.mobil ? "" : ' class="desk-only"'}>${ICONS[m.view]}<span>${esc(m.nazev)}</span></button>`).join("")}
      </nav>
      <main class="main" id="view"><p class="empty">Načítám…</p></main>
      <button class="fab hidden" id="fab" type="button"></button>
    </div>`;
  $(".nav").addEventListener("click", e => {
    const b = e.target.closest("[data-view]");
    if (b) jdi(b.dataset.view);
  });
  $("#view").addEventListener("click", e => {
    const b = e.target.closest("[data-jdi]");
    if (b) jdi(b.dataset.jdi);
  });
  $("[data-ucet]").addEventListener("click", menuUctu);
  $("#fab").addEventListener("click", () => pridat());
}

function menuUctu() {
  openSheet(state.ucet.jmeno, `<p class="muted small">${esc(state.ucet.email)} · ${state.ucet.admin ? "Admin" : "Správce"}</p>
    <div class="ucet-menu">
      <a class="btn" href="/admin/heslo">Změnit heslo</a>
      ${state.ucet.admin ? `<a class="btn" href="/admin/ucty">Účty</a>` : ""}
      <button type="button" class="btn danger" data-odhlasit>Odhlásit</button>
    </div>`, null);
  $("[data-odhlasit]").addEventListener("click", async () => {
    try { await fetch("/admin/odhlaseni", { method: "POST", headers: { "X-Silki-CSRF": state.ucet.csrf || "" } }); } catch { /* i tak na přihlášení */ }
    location.href = "/prihlaseni";
  });
}

function jdi(view) {
  if (!polozkaMenu(view)) return;
  state.view = view;
  state.razeni = null;
  if (view !== "vice") localStorage.setItem("web_view", view);
  render();
  window.scrollTo(0, 0);
}

function render() {
  const naMobilu = window.innerWidth < 900;
  const vMenuVice = !polozkaMenu(state.view)?.mobil;
  $$(".nav [data-view]").forEach(b => {
    const v = b.dataset.view;
    b.setAttribute("aria-current", v === state.view || (v === "vice" && naMobilu && vMenuVice) ? "page" : "false");
  });
  if (!sekce(state.view)) {
    $("#fab").classList.add("hidden");
    if (state.view === "prehled") renderPrehled();
    else if (state.view === "navstevnost") renderNavstevnostView();
    else renderVice();
    return;
  }
  const s = sekce(state.view);
  const o = state.obsah[s.klic];
  const seznam = s.pole[0].typ === "seznam" ? s.pole[0] : null;
  const pocet = seznam ? (o.hodnota[seznam.name] || []).length : 0;
  $("#view").innerHTML = `
    <div class="view-head">
      <h1>${esc(s.nazev)}</h1>
      ${seznam && pocet > 1 && !state.razeni ? `<button type="button" class="btn small" data-seradit>Seřadit</button>` : ""}
      ${seznam && !state.razeni ? `<button type="button" class="btn small primary desk-btn" data-pridat>${s.klic === "galerie" ? "Přidat fotky" : "Přidat kus"}</button>` : ""}
    </div>
    <p class="popis">${esc(s.popis)}</p>
    <div class="stav-sekce">
      <span>${o.upraveno ? `Naposledy uložil(a) ${esc(o.upravil)}, ${esc(kdy(o.upraveno))}` : "Zatím beze změny v administraci"}</span>
      ${o.upraveno ? `<button type="button" class="link" data-historie>Historie změn</button>` : ""}
    </div>
    <div id="obsah-sekce"></div>`;
  const misto = $("#obsah-sekce");
  if (s.klic === "products") renderSortiment(misto, s, o);
  else if (s.klic === "galerie") renderGalerie(misto, s, o);
  else if (s.klic === "images") renderMistaFotek(misto, s, o);
  else if (s.klic === "cenik") renderCenik(misto, s, o);
  else renderFormular(misto, s, o);

  $("[data-seradit]")?.addEventListener("click", () => { state.razeni = kopie(o.hodnota[seznam.name] || []); render(); });
  $("[data-pridat]")?.addEventListener("click", () => pridat());
  $("[data-historie]")?.addEventListener("click", () => historie(s));
  const fab = $("#fab");
  fab.classList.toggle("hidden", !seznam || Boolean(state.razeni));
  fab.textContent = s.klic === "galerie" ? "+ Přidat fotky" : "+ Přidat kus";
}

// ---------- Přehled ----------

function datumKurzu(hodnota) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hodnota || "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

function renderPrehled() {
  const o = state.obsah;
  const dnes = new Date(); dnes.setHours(0, 0, 0, 0);
  const kurz = datumKurzu(o.kurz.hodnota.datum);
  const zaDni = kurz ? Math.round((kurz - dnes) / 86400000) : null;
  const kusy = o.products.hodnota.produkty || [];
  const skladem = kusy.filter(p => p.stav !== "sold").length;
  const naHlavni = kusy.filter(p => p.vyber_domu && p.stav !== "sold").length;
  const fotekGalerie = (o.galerie.hodnota.polozky || []).length;

  const upozorneni = [];
  if (zaDni === null || zaDni < 0) upozorneni.push({ text: "Termín kurzu už proběhl nebo chybí. Web teď ukazuje Další termín brzy.", akce: "Nastavit termín", view: "kurz" });
  if (!skladem) upozorneni.push({ text: "V sortimentu není žádný kus skladem.", akce: "Přidat kus", view: "products" });
  else if (!naHlavni) upozorneni.push({ text: "Na hlavní stránce není vybraný žádný kus skladem, sekce Aktuálně k dispozici je prázdná.", akce: "Vybrat kusy", view: "products" });
  if (!fotekGalerie) upozorneni.push({ text: "Galerie proměn je prázdná.", akce: "Přidat fotky", view: "galerie" });

  const posledni = SEKCE.map(s => ({ s, u: o[s.klic].upraveno })).filter(x => x.u).sort((a, b) => b.u - a.u)[0];
  const stav = {
    products: `${skladem} skladem, ${kusy.length - skladem} ${plural(kusy.length - skladem, "prodaný", "prodané", "prodaných")}`,
    galerie: `${fotekGalerie} ${plural(fotekGalerie, "fotka", "fotky", "fotek")}`,
    kurz: zaDni === null || zaDni < 0 ? "Bez termínu" : `${kurz.getDate()}. ${kurz.getMonth() + 1}. ${kurz.getFullYear()}${zaDni === 0 ? ", dnes" : zaDni === 1 ? ", zítra" : zaDni <= 30 ? `, za ${zaDni} ${plural(zaDni, "den", "dny", "dní")}` : ""}`,
    site: o.site.hodnota.telefon_zobrazit || ""
  };

  $("#view").innerHTML = `
    <div class="view-head"><h1>Přehled</h1></div>
    <p class="popis">Dobrý den, ${esc(state.ucet.jmeno)}. ${posledni ? `Naposledy upravil(a) ${esc(o[posledni.s.klic].upravil)} sekci ${esc(polozkaMenu(posledni.s.klic)?.nazev || posledni.s.nazev)}, ${esc(kdy(posledni.u))}.` : "Na webu zatím nikdo nic neupravoval."}</p>
    ${upozorneni.map(u => `<div class="note warn upozorneni"><span>${esc(u.text)}</span><button type="button" class="btn small" data-jdi="${u.view}">${esc(u.akce)}</button></div>`).join("")}
    <section class="card prehled-navstevnost hidden" aria-label="Návštěvnost za posledních 7 dní"></section>
    <div class="prehled-karty">
      ${MENU.filter(m => m.veta).map(m => `<button type="button" class="card prehled-karta" data-jdi="${m.view}">
        <span class="pk-ikona">${ICONS[m.view]}</span>
        <span class="pk-text"><strong>${esc(m.nazev)}</strong><span>${esc(stav[m.view] || m.veta)}</span></span>
      </button>`).join("")}
    </div>`;
  souhrnNavstevnosti($(".prehled-navstevnost"));
}

function renderVice() {
  $("#view").innerHTML = `
    <div class="view-head"><h1>Více</h1></div>
    <div class="list boxed">${MENU.filter(m => !m.mobil && !m.jenMobil).map(m => `<div class="row">
      <span class="pk-ikona">${ICONS[m.view]}</span>
      <button type="button" class="row-btn" data-jdi="${m.view}"><span class="row-title">${esc(m.nazev)}</span><span class="row-sub">${esc(m.veta)}</span></button>
    </div>`).join("")}</div>`;
}

// ---------- Návštěvnost ----------

let modulNavstevnosti;
const nactiModulNavstevnosti = () => (modulNavstevnosti ??= import("./navstevnost.js"));

async function renderNavstevnostView() {
  $("#view").innerHTML = `<p class="empty">Načítám…</p>`;
  try {
    const { renderNavstevnost } = await nactiModulNavstevnosti();
    if (state.view !== "navstevnost") return;
    renderNavstevnost($("#view"), { api, esc, toast });
  } catch (e) {
    $("#view").innerHTML = `<p class="empty">${esc(e.message || "Návštěvnost se nepodařilo načíst.")}</p>`;
  }
}

async function souhrnNavstevnosti(box) {
  try {
    const { souhrnHtml } = await nactiModulNavstevnosti();
    const data = await api("GET", "/api/web/navstevnost?dni=7");
    if (!box.isConnected) return;
    box.innerHTML = souhrnHtml(data, esc) + `<button type="button" class="link" data-jdi="navstevnost">Celá návštěvnost</button>`;
    box.classList.remove("hidden");
  } catch { /* přehled funguje i bez měření */ }
}

// ---------- Ceník ----------

function radekCeniku(r, i) {
  const vstup = (pole, popis, typ) => `<input data-r="${pole}" ${typ === "cislo" ? `type="number" inputmode="numeric" min="1" step="1"` : `maxlength="12" autocomplete="off"`} value="${esc(r[pole])}" aria-label="${esc(popis)}, řádek ${i + 1}">`;
  return `<div class="cenik-radek">
    ${vstup("delka", "Délka v cm", "text")}${vstup("tmave", "Tmavé, Kč za gram", "cislo")}${vstup("stredni", "Střední, Kč za gram", "cislo")}${vstup("blond", "Blond, Kč za gram", "cislo")}
    <button type="button" class="cenik-smazat" data-smazat-radek aria-label="Smazat řádek ${i + 1}">×</button>
  </div>`;
}

function renderCenik(misto, s, o) {
  const prace = s.pole.find(p => p.name === "prace");
  const radky = o.hodnota.radky || [];
  misto.innerHTML = `<form class="card f" id="formular" novalidate>
    <h2 class="mini">${esc(prace.label)}</h2>
    <div class="cenik-prace">${prace.pole.map(p => poleHtml(p, o.hodnota.prace?.[p.name], "prace." + p.name)).join("")}</div>
    <h2 class="mini">Cena za gram podle délky (Kč/g)</h2>
    <div class="cenik-tab">
      <div class="cenik-hlava" aria-hidden="true"><span>Délka cm</span><span>Tmavé</span><span>Střední</span><span>Blond</span><span></span></div>
      <div class="cenik-radky">${radky.map(radekCeniku).join("")}</div>
    </div>
    <button type="button" class="btn small" data-pridat-radek>+ Přidat řádek</button>
    <div class="chyba" role="alert"></div>
    <div class="form-akce"><button type="submit" class="btn primary">Uložit ceník</button></div>
  </form>`;
  const form = $("#formular");
  const box = $(".cenik-radky", form);
  $("[data-pridat-radek]", form).addEventListener("click", () => {
    box.insertAdjacentHTML("beforeend", radekCeniku({}, box.children.length));
    $("input", box.lastElementChild).focus();
  });
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-smazat-radek]");
    if (b) b.closest(".cenik-radek").remove();
  });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    $(".chyba", form).textContent = "";
    const btn = $("button[type=submit]", form);
    btn.disabled = true;
    const cislo = el => el.value === "" ? "" : Number(el.value);
    const hodnota = {
      prace: prectiPole(prace, form, "prace"),
      radky: $$(".cenik-radek", box).map(r => ({
        delka: $("[data-r=delka]", r).value.trim(),
        tmave: cislo($("[data-r=tmave]", r)),
        stredni: cislo($("[data-r=stredni]", r)),
        blond: cislo($("[data-r=blond]", r))
      }))
    };
    await ulozSekci(s.klic, hodnota);
    btn.disabled = false;
  });
}

// ---------- Sortiment ----------

function renderSortiment(misto, s, o) {
  const def = s.pole[0];
  const polozky = state.razeni || o.hodnota[def.name] || [];
  if (!polozky.length) { misto.innerHTML = `<p class="empty">Zatím žádné kusy.</p>`; return; }
  misto.innerHTML = `<div class="list boxed">${polozky.map((p, i) => {
    const sh = def.souhrn(p);
    const cena = Number(p.gramaz) * Number(p.cena_g);
    return `<div class="row">
      ${sh.fotka ? `<img class="thumb" src="${esc(adresa(sh.fotka))}" alt="" loading="lazy">` : `<span class="thumb"></span>`}
      <button type="button" class="row-main row-btn" data-upravit="${i}">
        <div class="row-title">${esc(sh.titulek)}</div>
        <div class="row-sub">${esc(sh.podtitulek)}</div>
      </button>
      ${state.razeni ? razeniTlacitka(i, polozky.length) : `<div class="row-end num">${Number.isFinite(cena) && cena > 0 ? kc(cena) : ""}</div>`}
    </div>`;
  }).join("")}</div>${state.razeni ? listaRazeni() : ""}`;
  oziveniSeznamu(misto, s, polozky);
}

function polozkaForm(s, index) {
  const def = s.pole[0];
  const polozky = kopie(state.obsah[s.klic].hodnota[def.name] || []);
  const nova = index == null;
  const hodnota = nova ? vychoziPolozka(def.pole) : polozky[index];
  const jeKus = s.klic === "products";
  const form = openSheet(
    nova ? (jeKus ? "Nový kus" : "Nová fotka") : (jeKus ? (hodnota.cislo || "Kus") : "Fotka v galerii"),
    `${def.pole.map(p => poleHtml(p, hodnota[p.name], p.name)).join("")}
     ${jeKus ? `<div class="cena-big"><span class="muted">Cena na webu</span><span data-cena></span></div>` : ""}`,
    async f => {
      const polozka = prectiPolozku(def.pole, f);
      if (nova) polozky.push(polozka); else polozky[index] = polozka;
      let hlaska = nova ? "Přidáno. Na webu je to hned." : undefined;
      if (jeKus && polozky.filter(p => p.vyber_domu && p.stav === "in").length > 3) {
        hlaska = "Uloženo. Na hlavní stránce se ale ukážou jen první 3 kusy skladem s touhle volbou.";
      }
      return ulozSekci(s.klic, { ...state.obsah[s.klic].hodnota, [def.name]: polozky }, hlaska);
    },
    nova ? null : async () => {
      if (!confirm(jeKus ? `Smazat kus ${hodnota.cislo || ""} z webu?` : "Smazat fotku z galerie?")) return false;
      polozky.splice(index, 1);
      return ulozSekci(s.klic, { ...state.obsah[s.klic].hodnota, [def.name]: polozky }, "Smazáno z webu.");
    }
  );
  if (jeKus) {
    const prepocet = () => {
      const g = Number($('[data-pole="gramaz"]', form).value), c = Number($('[data-pole="cena_g"]', form).value);
      $("[data-cena]", form).innerHTML = g > 0 && c > 0 ? `<strong>${kc(g * c)}</strong>` : `<span class="muted small">doplňte gramáž a cenu</span>`;
    };
    form.addEventListener("input", prepocet);
    prepocet();
  }
}

// ---------- Galerie ----------

function renderGalerie(misto, s, o) {
  const def = s.pole[0];
  const polozky = state.razeni || o.hodnota[def.name] || [];
  if (!polozky.length) { misto.innerHTML = `<p class="empty">Zatím žádné fotky.</p>`; return; }
  if (state.razeni) {
    misto.innerHTML = `<div class="list boxed">${polozky.map((p, i) => `<div class="row">
      <img class="thumb" src="${esc(adresa(p.src))}" alt="" loading="lazy">
      <div class="row-main"><div class="row-title">${esc(p.alt || "Bez popisku")}</div></div>
      ${razeniTlacitka(i, polozky.length)}</div>`).join("")}</div>${listaRazeni()}`;
  } else {
    misto.innerHTML = `<div class="galerie-mrizka">${polozky.map((p, i) => `<button type="button" data-upravit="${i}" aria-label="Upravit fotku ${i + 1}${p.alt ? ": " + esc(p.alt) : ""}">
      <img src="${esc(adresa(p.src))}" alt="" loading="lazy"><span class="poradi">${i + 1}</span></button>`).join("")}</div>`;
  }
  oziveniSeznamu(misto, s, polozky);
}

async function pridatFotkyDoGalerie(s, soubory) {
  const def = s.pole[0];
  const nove = [];
  for (const [i, f] of soubory.entries()) {
    toast(`Nahrávám fotku ${i + 1} z ${soubory.length}…`);
    try { nove.push({ src: await nahrajFoto(f), alt: "" }); } catch (e) { toast(e.message, true); }
  }
  if (!nove.length) return;
  const polozky = [...(state.obsah[s.klic].hodnota[def.name] || []), ...nove];
  await ulozSekci(s.klic, { ...state.obsah[s.klic].hodnota, [def.name]: polozky },
    nove.length === 1 ? "Fotka přidaná na konec galerie. Klepnutím doplníte popisek."
      : `Přidáno ${nove.length} ${nove.length < 5 ? "fotky" : "fotek"} na konec galerie. Klepnutím doplníte popisky.`);
}

function pridat() {
  const s = sekce(state.view);
  if (s.klic !== "galerie") return polozkaForm(s, null);
  const vstup = document.createElement("input");
  vstup.type = "file";
  vstup.accept = "image/*";
  vstup.multiple = true;
  vstup.addEventListener("change", () => { if (vstup.files.length) pridatFotkyDoGalerie(s, Array.from(vstup.files)); });
  vstup.click();
}

// ---------- Řazení seznamů ----------

function razeniTlacitka(i, n) {
  return `<div class="row-akce">
    <button type="button" class="btn small" data-posun="${i}:-1" aria-label="Posunout výš"${i === 0 ? " disabled" : ""}>↑</button>
    <button type="button" class="btn small" data-posun="${i}:1" aria-label="Posunout níž"${i === n - 1 ? " disabled" : ""}>↓</button>
  </div>`;
}

function listaRazeni() {
  return `<div class="lista-razeni"><span class="grow">Šipkami změňte pořadí</span>
    <button type="button" class="btn small" data-razeni-zrusit>Zrušit</button>
    <button type="button" class="btn small primary" data-razeni-ulozit>Uložit pořadí</button></div>`;
}

function oziveniSeznamu(misto, s, polozky) {
  misto.addEventListener("click", async e => {
    const posun = e.target.closest("[data-posun]");
    if (posun) {
      const [i, smer] = posun.dataset.posun.split(":").map(Number);
      [state.razeni[i], state.razeni[i + smer]] = [state.razeni[i + smer], state.razeni[i]];
      render();
      $(`[data-posun="${i + smer}:${smer}"]`)?.focus() || $(`[data-posun="${i + smer}:${-smer}"]`)?.focus();
      return;
    }
    if (e.target.closest("[data-razeni-zrusit]")) { state.razeni = null; render(); return; }
    if (e.target.closest("[data-razeni-ulozit]")) {
      const def = s.pole[0];
      await ulozSekci(s.klic, { ...state.obsah[s.klic].hodnota, [def.name]: state.razeni }, "Pořadí uloženo.");
      return;
    }
    const up = e.target.closest("[data-upravit]");
    if (up && !state.razeni) polozkaForm(s, Number(up.dataset.upravit));
  });
}

// ---------- Fotky na konkrétních místech ----------

function renderMistaFotek(misto, s, o) {
  misto.innerHTML = `<div class="list boxed">${s.pole.map(p => {
    const v = o.hodnota[p.name] || {};
    return `<div class="row">
      ${v.src ? `<img class="thumb" src="${esc(adresa(v.src))}" alt="" loading="lazy">` : `<span class="thumb"></span>`}
      <button type="button" class="row-main row-btn" data-misto="${esc(p.name)}">
        <div class="row-title">${esc(p.label)}</div>
        <div class="row-sub">${esc(v.alt || "Bez popisku")}</div>
      </button>
      <button type="button" class="btn small" data-misto="${esc(p.name)}" aria-label="Vyměnit: ${esc(p.label)}">Vyměnit</button>
    </div>`;
  }).join("")}</div>`;
  misto.addEventListener("click", e => {
    const b = e.target.closest("[data-misto]");
    if (!b) return;
    const def = s.pole.find(p => p.name === b.dataset.misto);
    const hodnota = state.obsah[s.klic].hodnota[def.name] || {};
    openSheet(def.label, def.pole.map(p => poleHtml(p, hodnota[p.name], def.name + "." + p.name)).join(""), async f => {
      const nova = prectiPole(def, f, def.name);
      return ulozSekci(s.klic, { ...state.obsah[s.klic].hodnota, [def.name]: nova });
    });
  });
}

// ---------- Kontakty a kurz (jeden formulář) ----------

function renderFormular(misto, s, o) {
  let info = "";
  if (s.klic === "kurz") {
    const d = o.hodnota.datum;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
    const dnes = new Date(); dnes.setHours(0, 0, 0, 0);
    info = m && new Date(+m[1], +m[2] - 1, +m[3]) >= dnes
      ? `Na webu teď: ${+m[3]}. ${+m[2]}. ${m[1]}`
      : "Na webu teď: Další termín brzy (datum chybí nebo už proběhlo)";
    info = `<div class="note info">${esc(info)}</div>`;
  }
  misto.innerHTML = `<form class="card f" id="formular" novalidate>
    ${info}
    ${s.pole.map(p => poleHtml(p, o.hodnota[p.name], p.name)).join("")}
    <div class="chyba" role="alert"></div>
    <div class="form-akce"><button type="submit" class="btn primary">Uložit</button></div>
  </form>`;
  const form = $("#formular");
  oziveniPoli(form);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    $(".chyba", form).textContent = "";
    const btn = $("button[type=submit]", form);
    btn.disabled = true;
    const hodnota = { ...state.obsah[s.klic].hodnota, ...prectiPolozku(s.pole, form) };
    await ulozSekci(s.klic, hodnota);
    btn.disabled = false;
  });
}

// ---------- Historie ----------

async function historie(s) {
  openSheet("Historie: " + s.nazev, `<p class="muted small">Předchozí verze, nejnovější nahoře. Vrácením se současný stav uloží do historie, takže jde vrátit i zpátky.</p><div class="list verze-seznam"><p class="empty">Načítám…</p></div>`, null);
  const box = $(".verze-seznam");
  try {
    const { verze } = await api("GET", "/api/web/historie/" + s.klic);
    box.innerHTML = verze.length ? verze.map(v => `<div class="row">
      <div class="row-main"><div class="row-title">${esc(v.upravil === "původní web" ? "Původní stav webu" : v.upravil)}</div><div class="row-sub">${v.upravil === "původní web" ? "před první úpravou v administraci" : esc(kdy(v.upraveno))}</div></div>
      <button type="button" class="btn small" data-vratit="${v.id}">Vrátit tuto</button></div>`).join("") : `<p class="empty">Zatím žádné starší verze.</p>`;
  } catch (e) {
    box.innerHTML = `<p class="empty">${esc(e.message)}</p>`;
  }
  box.addEventListener("click", async e => {
    const b = e.target.closest("[data-vratit]");
    if (!b || !confirm("Vrátit sekci " + s.nazev + " do této verze? Na webu se to projeví hned.")) return;
    b.disabled = true;
    try {
      const { hodnota } = await api("GET", `/api/web/historie/${s.klic}/${b.dataset.vratit}`);
      if (await ulozSekci(s.klic, hodnota, "Vráceno. Na webu je to hned.")) closeSheet();
    } catch (err) {
      toast(err.message, true);
    }
    b.disabled = false;
  });
}

// ---------- Start ----------

async function start() {
  try {
    state.ucet = await api("GET", "/api/ucet");
  } catch (e) {
    if (e.status !== 401) $("#app").innerHTML = `<p class="empty">${esc(e.message)}</p>`;
    return;
  }
  if (state.ucet.zmenitHeslo) { location.href = "/admin/heslo"; return; }
  renderShell();
  try {
    await nactiObsah();
  } catch (e) {
    $("#view").innerHTML = `<p class="empty">${esc(e.message)}</p>`;
    return;
  }
  render();
}

start();
