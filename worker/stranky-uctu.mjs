// Stránky účtů: přihlášení, změna hesla, správa účtů (jen Admin), odhlášení.
// Vykresluje je worker, formuláře jdou bez JavaScriptu.
import {
  ROLE, OSOBY, cookieRelace, smazatCookie, vytvorRelaci, zrusRelaci, zrusVsechnyRelace,
  najdiPodleEmailu, najdiPodleId, seznamUzivatelu, pocetAktivnichAdminu,
  overHesloStejneDlouho, hashujHeslo, hesloJeDostDlouhe, nahodneHeslo, platnyEmail,
  pocetNeuspechu, zapisUdalost, smazUdalost, overTurnstile, uklid, ipZPozadavku, relativniCil, stejne
} from "./ucty.mjs";
import { posliPristup } from "./posta.mjs";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; " +
  "connect-src 'self' https://challenges.cloudflare.com; style-src 'self'; font-src 'self'; img-src 'self' data:; " +
  "form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";

export function hlavickyUctu(extra = {}) {
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": CSP,
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    ...extra
  };
}

function stranka({ nadpis, telo, p = null, uzka = false }) {
  const nav = p ? `
    <nav class="nav" aria-label="Administrace">
      <a href="/admin/">Web</a>
      <a href="/admin/crm/">CRM</a>
      <a href="/admin/heslo">Heslo</a>
      ${p.admin ? `<a href="/admin/ucty">Účty</a>` : ""}
      <form method="post" action="/admin/odhlaseni"><input type="hidden" name="csrf" value="${esc(p.csrf)}"><button type="submit" class="odkaz">Odhlásit</button></form>
    </nav>` : "";
  return `<!DOCTYPE html>
<html lang="cs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#FAF6F1">
<title>${esc(nadpis)} · Silki</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/admin/ucet.css">
</head>
<body>
<header class="hlava"><a class="znacka" href="/">Silki<span>.</span></a>${nav}</header>
<main class="obsah${uzka ? " uzka" : ""}">
<h1>${esc(nadpis)}</h1>
${telo}
</main>
</body>
</html>`;
}

const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: hlavickyUctu(extra) });
const presmeruj = (kam, extra = {}) => new Response(null, { status: 303, headers: { Location: kam, "Cache-Control": "no-store", ...extra } });

async function formular(request) {
  if (request.method !== "POST") return null;
  const typ = request.headers.get("Content-Type") || "";
  if (!typ.includes("application/x-www-form-urlencoded") && !typ.includes("multipart/form-data")) return {};
  const fd = await request.formData();
  const out = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
  return out;
}

// Formulář musí přijít z tohoto webu (prohlížeč u POST posílá Origin vždy)
export function zTohotoWebu(request) {
  const origin = request.headers.get("Origin");
  return origin === new URL(request.url).origin;
}

const csrfPlati = (request, p, token) => Boolean(p && zTohotoWebu(request) && stejne(String(token || ""), p.csrf));

// ---------- /prihlaseni ----------
export async function prihlaseni(request, env, p) {
  const url = new URL(request.url);
  const dalsi = relativniCil(url.searchParams.get("dalsi"), "/admin/");
  if (p) return presmeruj(p.uzivatel.mustChange ? "/admin/heslo" : dalsi);

  const ip = ipZPozadavku(request);
  const data = await formular(request);
  const email = String(data?.email || "").trim().slice(0, 254);
  const emailLower = email.toLowerCase();
  const siteKey = String(env.TURNSTILE_SITE_KEY || "");
  const maTurnstile = Boolean(siteKey && env.TURNSTILE_SECRET_KEY);
  const nutneOvereni = n => n.ip >= 5 || (maTurnstile && n.email >= 5);
  let chyba = "";

  if (data) {
    if (!zTohotoWebu(request)) {
      chyba = "Stránka vypršela, zkuste to znovu.";
    } else {
      // Pokus se zapíše jako neúspěch hned a počítá se i s ním (souběžné pokusy limit neobejdou).
      // Při úspěchu se záznam smaže.
      const pokus = await zapisUdalost(env.DB, "prihlaseni.neuspech", ip, emailLower);
      const n = await pocetNeuspechu(env.DB, ip, maTurnstile ? emailLower : "");
      const predtim = { ip: n.ip - 1, email: Math.max(0, n.email - 1) };
      const u = nutneOvereni(predtim) && !(await overTurnstile(env.TURNSTILE_SECRET_KEY, data["cf-turnstile-response"], ip))
        ? undefined
        : await najdiPodleEmailu(env.DB, email);
      const ok = u !== undefined && overHesloStejneDlouho(String(data.heslo || "").slice(0, 200), u && !u.blocked ? u.passwordHash : null);
      if (u === undefined) {
        chyba = maTurnstile ? "Potvrďte, že nejste robot." : "Příliš mnoho pokusů. Zkuste to znovu za 15 minut.";
      } else if (!ok || !u) {
        chyba = "E-mail nebo heslo nesedí.";
      } else {
        await smazUdalost(env.DB, pokus);
        const zustat = data.zustat === "1";
        const token = await vytvorRelaci(env.DB, u.id, request.headers.get("User-Agent") || "", zustat);
        await env.DB.prepare("UPDATE uzivatele SET last_login_at = ?1 WHERE id = ?2").bind(Date.now(), u.id).run();
        await uklid(env.DB);
        return presmeruj(u.mustChange ? "/admin/heslo" : dalsi, { "Set-Cookie": cookieRelace(token, zustat) });
      }
    }
  }

  const ukazTurnstile = maTurnstile && nutneOvereni(await pocetNeuspechu(env.DB, ip, emailLower));
  const telo = `
<form method="post" class="karta" novalidate>
  ${chyba ? `<p class="hlaska chyba" role="alert">${esc(chyba)}</p>` : ""}
  <div class="pole">
    <label for="email">E-mail</label>
    <input id="email" name="email" type="email" value="${esc(email)}" autocomplete="username" inputmode="email" required${email ? "" : " autofocus"}>
  </div>
  <div class="pole">
    <label for="heslo">Heslo</label>
    <input id="heslo" name="heslo" type="password" autocomplete="current-password" required${email ? " autofocus" : ""}>
  </div>
  <label class="zaskrt"><input type="checkbox" name="zustat" value="1"${data?.zustat === "1" ? " checked" : ""}> Pamatovat si mě 30 dní</label>
  ${ukazTurnstile ? `<div class="cf-turnstile" data-sitekey="${esc(siteKey)}" data-language="cs"></div><script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` : ""}
  <button type="submit" class="tlacitko">Přihlásit se</button>
  <p class="napoveda">Zapomenuté heslo vám nastaví Dominik.</p>
</form>`;
  return html(stranka({ nadpis: "Přihlášení", telo, uzka: true }), chyba ? 400 : 200);
}

// ---------- /admin/heslo ----------
export async function heslo(request, env, p) {
  const data = await formular(request);
  let chyba = "";
  let hotovo = false;
  if (data) {
    const nove = String(data.nove || "");
    if (!csrfPlati(request, p, data.csrf)) chyba = "Stránka vypršela, zkuste to znovu.";
    else if (!overHesloStejneDlouho(String(data.stare || "").slice(0, 200), p.uzivatel.passwordHash)) chyba = "Současné heslo nesedí.";
    else if (!hesloJeDostDlouhe(nove)) chyba = "Nové heslo musí mít aspoň 15 znaků.";
    else if (nove !== data.znovu) chyba = "Hesla se neshodují.";
    else if (nove === data.stare) chyba = "Nové heslo musí být jiné než současné.";
    else {
      await env.DB.prepare("UPDATE uzivatele SET password_hash = ?1, password_changed_at = ?2, must_change_password = 0 WHERE id = ?3")
        .bind(hashujHeslo(nove), Date.now(), p.uzivatel.id).run();
      await zrusVsechnyRelace(env.DB, p.uzivatel.id, p.token);
      if (p.uzivatel.mustChange) return presmeruj("/admin/");
      hotovo = true;
    }
  }
  const telo = `
${p.uzivatel.mustChange ? `<p class="hlaska">Máte dočasné heslo. Nastavte si vlastní, pak se otevře administrace.</p>` : ""}
<form method="post" class="karta" novalidate>
  ${chyba ? `<p class="hlaska chyba" role="alert">${esc(chyba)}</p>` : ""}
  ${hotovo ? `<p class="hlaska" role="status">Heslo je změněné. Ostatní zařízení jsme odhlásili.</p>` : ""}
  <input type="hidden" name="csrf" value="${esc(p.csrf)}">
  <input type="email" name="email" value="${esc(p.uzivatel.email)}" autocomplete="username" hidden>
  <div class="pole">
    <label for="stare">Současné heslo</label>
    <input id="stare" name="stare" type="password" autocomplete="current-password" required>
  </div>
  <div class="pole">
    <label for="nove">Nové heslo</label>
    <input id="nove" name="nove" type="password" autocomplete="new-password" minlength="15" maxlength="128" required aria-describedby="nove-napoveda">
    <small id="nove-napoveda">Aspoň 15 znaků. Nejlíp tři čtyři slova za sebou, třeba věta, kterou si zapamatujete.</small>
  </div>
  <div class="pole">
    <label for="znovu">Nové heslo znovu</label>
    <input id="znovu" name="znovu" type="password" autocomplete="new-password" required>
  </div>
  <button type="submit" class="tlacitko">Uložit heslo</button>
</form>`;
  return html(stranka({ nadpis: "Změna hesla", telo, p, uzka: true }), chyba ? 400 : 200);
}

// ---------- /admin/ucty (jen Admin) ----------
export async function ucty(request, env, p) {
  if (!p.admin) return presmeruj("/admin/");
  const data = await formular(request);
  let hlaska = null;
  let docasne = null;

  if (data) {
    const role = data.role === "Admin" ? "Admin" : "Spravce";
    const osoba = Object.hasOwn(OSOBY, data.osoba) ? data.osoba : "";
    if (!csrfPlati(request, p, data.csrf)) hlaska = { ok: false, text: "Stránka vypršela, zkuste to znovu." };
    else if (data.akce === "pridat") {
      const email = String(data.email || "").trim().toLowerCase();
      const jmeno = String(data.jmeno || "").replace(/\s+/g, " ").trim().slice(0, 100);
      if (!platnyEmail(email) || !jmeno) hlaska = { ok: false, text: "Vyplňte jméno a platný e-mail." };
      else if (await najdiPodleEmailu(env.DB, email)) hlaska = { ok: false, text: "Účet s tímhle e-mailem už existuje." };
      else {
        const heslo = nahodneHeslo(20);
        const now = Date.now();
        await env.DB.prepare("INSERT INTO uzivatele (id, email, email_lower, jmeno, role, crm_osoba, password_hash, password_changed_at, must_change_password, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?8)")
          .bind(crypto.randomUUID(), email, email, jmeno, role, osoba, hashujHeslo(heslo), now).run();
        const odeslano = await posliPristup(env, new URL(request.url).origin, { email, heslo, novy: true, odpovedet: p.uzivatel.email });
        docasne = { email, heslo, odeslano };
      }
    } else {
      const u = await najdiPodleId(env.DB, String(data.id || ""));
      if (!u) hlaska = { ok: false, text: "Účet nenalezen." };
      else if (data.akce === "heslo") {
        const heslo = nahodneHeslo(20);
        await env.DB.prepare("UPDATE uzivatele SET password_hash = ?1, password_changed_at = ?2, must_change_password = 1 WHERE id = ?3").bind(hashujHeslo(heslo), Date.now(), u.id).run();
        await zrusVsechnyRelace(env.DB, u.id, u.id === p.uzivatel.id ? p.token : undefined);
        const odeslano = await posliPristup(env, new URL(request.url).origin, { email: u.email, heslo, novy: false, odpovedet: p.uzivatel.email });
        docasne = { email: u.email, heslo, odeslano };
      } else if (data.akce === "blokovat" || data.akce === "odblokovat") {
        const blok = data.akce === "blokovat";
        if (blok && u.id === p.uzivatel.id) hlaska = { ok: false, text: "Sami sebe zablokovat nejde." };
        else if (blok && u.role === "Admin" && (await pocetAktivnichAdminu(env.DB)) <= 1) hlaska = { ok: false, text: "Musí zůstat aspoň jeden Admin." };
        else {
          await env.DB.prepare("UPDATE uzivatele SET blocked = ?1 WHERE id = ?2").bind(blok ? 1 : 0, u.id).run();
          if (blok) await zrusVsechnyRelace(env.DB, u.id);
          hlaska = { ok: true, text: `${u.jmeno}: ${blok ? "zablokováno, odhlášeno ze všech zařízení" : "odblokováno"}.` };
        }
      } else if (data.akce === "upravit") {
        if (u.role === "Admin" && role !== "Admin" && (await pocetAktivnichAdminu(env.DB)) <= 1) hlaska = { ok: false, text: "Musí zůstat aspoň jeden Admin." };
        else {
          await env.DB.prepare("UPDATE uzivatele SET role = ?1, crm_osoba = ?2 WHERE id = ?3").bind(role, osoba, u.id).run();
          hlaska = { ok: true, text: `${u.jmeno}: uloženo.` };
        }
      }
    }
  }

  const lide = await seznamUzivatelu(env.DB);
  const kdy = ms => ms ? new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(ms) : "nikdy";
  const volbyRole = vybrana => Object.entries(ROLE).map(([k, v]) => `<option value="${k}"${k === vybrana ? " selected" : ""}>${v}</option>`).join("");
  const volbyOsoby = vybrana => `<option value=""${vybrana ? "" : " selected"}>Nikdo</option>` +
    Object.entries(OSOBY).map(([k, v]) => `<option value="${k}"${k === vybrana ? " selected" : ""}>${v}</option>`).join("");
  const csrf = `<input type="hidden" name="csrf" value="${esc(p.csrf)}">`;

  const telo = `
${hlaska ? `<p class="hlaska${hlaska.ok ? "" : " chyba"}" role="status">${esc(hlaska.text)}</p>` : ""}
${docasne && docasne.odeslano ? `<div class="hlaska" role="status">
  <p>Přihlašovací údaje odešly e-mailem na <strong>${esc(docasne.email)}</strong>, i s odkazem na přihlášení. Po přihlášení si nastaví vlastní heslo o 15 a více znacích.</p>
  <details><summary>Zobrazit dočasné heslo</summary><p class="heslo"><code>${esc(docasne.heslo)}</code></p></details>
  <p>Kdyby e-mail nedorazil ani do spamu, pošlete heslo zvlášť. Ukáže se jen teď.</p>
</div>` : ""}
${docasne && !docasne.odeslano ? `<div class="hlaska" role="status">
  <p>E-mail se nepodařilo odeslat. Dočasné heslo pro <strong>${esc(docasne.email)}</strong> (ukáže se jen teď):</p>
  <p class="heslo"><code>${esc(docasne.heslo)}</code></p>
  <p>Pošlete ho zvlášť od adresy ${esc(new URL(request.url).origin)}/prihlaseni. Po přihlášení si nastaví vlastní heslo o 15 a více znacích.</p>
</div>` : ""}
<ul class="ucty">
${lide.map(u => `
  <li class="karta">
    <h2>${esc(u.jmeno)}${u.blocked ? ` <span class="stitek">Zablokovaný účet</span>` : ""}</h2>
    <p class="napoveda">${esc(u.email)}, ${esc(ROLE[u.role] || u.role)}, poslední přihlášení ${kdy(u.lastLoginAt)}${u.mustChange ? ", čeká na vlastní heslo" : ""}</p>
    <form method="post" class="radek">
      ${csrf}<input type="hidden" name="id" value="${esc(u.id)}"><input type="hidden" name="akce" value="upravit">
      <label>Role <select name="role">${volbyRole(u.role)}</select></label>
      <label>V CRM jako <select name="osoba">${volbyOsoby(u.osoba)}</select></label>
      <button type="submit" class="tlacitko svetle">Uložit</button>
    </form>
    <div class="radek">
      <form method="post">${csrf}<input type="hidden" name="id" value="${esc(u.id)}"><button type="submit" name="akce" value="heslo" class="tlacitko svetle">Nové dočasné heslo</button></form>
      ${u.id !== p.uzivatel.id ? `<form method="post">${csrf}<input type="hidden" name="id" value="${esc(u.id)}"><button type="submit" name="akce" value="${u.blocked ? "odblokovat" : "blokovat"}" class="odkaz">${u.blocked ? "Odblokovat" : "Zablokovat"}</button></form>` : ""}
    </div>
  </li>`).join("")}
</ul>
<form method="post" class="karta">
  <h2>Nový účet</h2>
  ${csrf}<input type="hidden" name="akce" value="pridat">
  <div class="pole"><label for="jmeno">Jméno</label><input id="jmeno" name="jmeno" type="text" required maxlength="100"></div>
  <div class="pole"><label for="email">E-mail</label><input id="email" name="email" type="email" required autocomplete="off"></div>
  <div class="radek">
    <label>Role <select name="role"><option value="Spravce">Správce: web a CRM</option><option value="Admin">Admin: navíc účty a napojení Clauda</option></select></label>
    <label>V CRM jako <select name="osoba">${volbyOsoby("")}</select></label>
  </div>
  <p class="napoveda">„V CRM jako“ určuje, komu se počítají provize a pod kým se zapisují změny. Přihlašovací údaje mu hned odejdou e-mailem, proto adresu zkontrolujte.</p>
  <button type="submit" class="tlacitko">Vytvořit účet</button>
</form>`;
  return html(stranka({ nadpis: "Účty", telo, p }), hlaska && !hlaska.ok ? 400 : 200);
}

// ---------- /admin/odhlaseni ----------
// Formulář (stránky účtů) i fetch z CRM a administrace (hlavička X-Silki-CSRF)
export async function odhlaseni(request, env, p) {
  if (request.method !== "POST") return presmeruj("/prihlaseni");
  const data = await formular(request);
  const token = request.headers.get("X-Silki-CSRF") || data?.csrf;
  if (!p) return presmeruj("/prihlaseni", { "Set-Cookie": smazatCookie });
  if (!csrfPlati(request, p, token)) return presmeruj("/admin/");
  await zrusRelaci(env.DB, p.token);
  return presmeruj("/prihlaseni", { "Set-Cookie": smazatCookie });
}
