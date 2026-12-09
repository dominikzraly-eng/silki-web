// Účty do administrace a CRM: e-mail a heslo, relace v D1 (stejný princip jako web MRC Service).
// Heslo argon2id, relace jako náhodný token v cookie (v databázi jen jeho otisk),
// po 5 neúspěších z jedné IP nebo na jeden e-mail Turnstile (bez klíčů pauza 15 minut).
import { argon2id } from "@noble/hashes/argon2.js";
import { randomBytes } from "@noble/hashes/utils.js";

export const COOKIE = "__Host-silki";
const NECINNOST_MS = 12 * 60 * 60 * 1000;
const DLOUHA_MS = 30 * 24 * 60 * 60 * 1000;
const OKNO_MS = 15 * 60 * 1000;

// Role: Admin smí navíc spravovat účty a klíč pro Clauda
export const ROLE = { Admin: "Admin", Spravce: "Správce" };
// Osoba v CRM (provize, kdo co zapsal)
export const OSOBY = { dominik: "Dominik", tereza: "Terka", marketa: "Markéta" };

// ---------- krypto ----------
const enc = new TextEncoder();

function base64url(b) {
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function nahodnyToken(bajtu = 32) {
  const b = new Uint8Array(bajtu);
  crypto.getRandomValues(b);
  return base64url(b);
}

export async function sha256hex(text) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return Array.from(new Uint8Array(d), x => x.toString(16).padStart(2, "0")).join("");
}

export function stejne(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// ---------- hesla ----------
const PARAMETRY = { t: 2, m: 19456, p: 1, dkLen: 32 };
const naB64 = b => btoa(String.fromCharCode(...b)).replace(/=+$/, "");
const zB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export function hashujHeslo(heslo) {
  const salt = randomBytes(16);
  const hash = argon2id(heslo.normalize("NFC"), salt, PARAMETRY);
  return `$argon2id$v=19$m=${PARAMETRY.m},t=${PARAMETRY.t},p=${PARAMETRY.p}$${naB64(salt)}$${naB64(hash)}`;
}

function overHeslo(heslo, ulozeny) {
  const s = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(ulozeny || "");
  if (!s) return false;
  const ocekavany = zB64(s[5]);
  if (ocekavany.length !== 32) return false;
  const hash = argon2id(heslo.normalize("NFC"), zB64(s[4]), { t: Number(s[2]), m: Number(s[1]), p: Number(s[3]), dkLen: 32 });
  let rozdil = 0;
  for (let i = 0; i < hash.length; i++) rozdil |= hash[i] ^ ocekavany[i];
  return rozdil === 0;
}

// Neexistující účet trvá stejně dlouho jako špatné heslo (nejde zjistit, které e-maily tu mají účet)
const FALESNY_HASH = "$argon2id$v=19$m=19456,t=2,p=1$weY6ERkxGSQaVZZRPGPrqw$AV8QrXQ+DVBpc3HsSiD1+DNrp6e4jcnww8d6hoy2rYM";

export function overHesloStejneDlouho(heslo, ulozeny) {
  const ok = overHeslo(heslo, ulozeny || FALESNY_HASH);
  return Boolean(ulozeny) && ok;
}

export function nahodneHeslo(delka = 20) {
  const znaky = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(delka), x => znaky[x % znaky.length]).join("");
}

export function hesloJeDostDlouhe(heslo) {
  const delka = Array.from(heslo).length;
  return delka >= 15 && delka <= 128;
}

export function platnyEmail(email) {
  return email.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email);
}

// ---------- uživatelé ----------
function zRadku(r) {
  return {
    id: r.id,
    email: r.email,
    jmeno: r.jmeno,
    role: r.role,
    osoba: r.crm_osoba || "",
    passwordHash: r.password_hash,
    mustChange: r.must_change_password === 1,
    blocked: r.blocked === 1,
    lastLoginAt: r.last_login_at
  };
}

export async function najdiPodleEmailu(db, email) {
  const r = await db.prepare("SELECT * FROM uzivatele WHERE email_lower = ?1").bind(email.trim().toLowerCase()).first();
  return r ? zRadku(r) : null;
}

export async function najdiPodleId(db, id) {
  const r = await db.prepare("SELECT * FROM uzivatele WHERE id = ?1").bind(id).first();
  return r ? zRadku(r) : null;
}

export async function seznamUzivatelu(db) {
  const r = await db.prepare("SELECT * FROM uzivatele ORDER BY created_at ASC LIMIT 200").all();
  return r.results.map(zRadku);
}

export async function pocetAktivnichAdminu(db) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM uzivatele WHERE role = 'Admin' AND blocked = 0").first();
  return r?.n ?? 0;
}

// Jméno, pod kterým se v CRM zapisují změny a počítají provize
export const jmenoVCrm = u => u.osoba || u.jmeno;

// ---------- relace ----------
export async function vytvorRelaci(db, userId, userAgent, zustat) {
  const token = nahodnyToken(32);
  const now = Date.now();
  await db.prepare("INSERT INTO session (id, user_id, created_at, expires_at, last_seen_at, user_agent, csrf_token, zustat) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)")
    .bind(await sha256hex(token), userId, now, now + (zustat ? DLOUHA_MS : NECINNOST_MS), now, userAgent.slice(0, 300), nahodnyToken(24), zustat ? 1 : 0)
    .run();
  return token;
}

export function cookieRelace(token, zustat) {
  const maxAge = Math.floor((zustat ? DLOUHA_MS : NECINNOST_MS) / 1000);
  return `${COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export const smazatCookie = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export function tokenZPozadavku(request) {
  const all = request.headers.get("Cookie") || "";
  for (const part of all.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim();
  }
  return "";
}

// Přihlášený uživatel z cookie, nebo null. Při aktivitě se prodlužuje neaktivní lhůta.
export async function prihlaseny(request, db) {
  const token = tokenZPozadavku(request);
  if (!token || token.length > 100) return null;
  const id = await sha256hex(token);
  const s = await db.prepare("SELECT * FROM session WHERE id = ?1 AND expires_at > ?2").bind(id, Date.now()).first();
  if (!s) return null;
  const u = await najdiPodleId(db, s.user_id);
  if (!u || u.blocked) return null;
  const now = Date.now();
  if (now - s.last_seen_at > 60_000) {
    const expires = s.zustat === 1 ? s.expires_at : now + NECINNOST_MS;
    await db.batch([
      db.prepare("UPDATE session SET last_seen_at = ?1, expires_at = ?2 WHERE id = ?3").bind(now, expires, id),
      db.prepare("UPDATE uzivatele SET last_seen_at = ?1 WHERE id = ?2").bind(now, u.id)
    ]);
  }
  return { uzivatel: u, token, csrf: s.csrf_token, admin: u.role === "Admin" };
}

export async function zrusRelaci(db, token) {
  await db.prepare("DELETE FROM session WHERE id = ?1").bind(await sha256hex(token)).run();
}

export async function zrusVsechnyRelace(db, userId, kromeTokenu) {
  if (kromeTokenu) await db.prepare("DELETE FROM session WHERE user_id = ?1 AND id != ?2").bind(userId, await sha256hex(kromeTokenu)).run();
  else await db.prepare("DELETE FROM session WHERE user_id = ?1").bind(userId).run();
}

// ---------- limity a Turnstile ----------
export async function zapisUdalost(db, typ, ip, detail = "") {
  const r = await db.prepare("INSERT INTO bezpecnostni_log (created_at, typ, ip, detail) VALUES (?1, ?2, ?3, ?4)").bind(Date.now(), typ, ip, detail.slice(0, 200)).run();
  return r.meta?.last_row_id ?? null;
}

export async function smazUdalost(db, id) {
  if (id != null) await db.prepare("DELETE FROM bezpecnostni_log WHERE id = ?1").bind(id).run();
}

export async function pocetNeuspechu(db, ip, email) {
  const od = Date.now() - OKNO_MS;
  const a = await db.prepare("SELECT COUNT(*) AS n FROM bezpecnostni_log WHERE typ = 'prihlaseni.neuspech' AND ip = ?1 AND created_at > ?2").bind(ip, od).first();
  const b = email
    ? await db.prepare("SELECT COUNT(*) AS n FROM bezpecnostni_log WHERE typ = 'prihlaseni.neuspech' AND detail = ?1 AND created_at > ?2").bind(email, od).first()
    : null;
  return { ip: a?.n ?? 0, email: b?.n ?? 0 };
}

export async function overTurnstile(secret, token, ip) {
  if (!secret || !token) return false;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip })
    });
    return (await r.json()).success === true;
  } catch {
    return false;
  }
}

// Úklid: prošlé relace a starý bezpečnostní log (volá se při přihlášení, je to levné)
export async function uklid(db) {
  const now = Date.now();
  await db.batch([
    db.prepare("DELETE FROM session WHERE expires_at < ?1").bind(now),
    db.prepare("DELETE FROM bezpecnostni_log WHERE created_at < ?1").bind(now - 90 * 24 * 60 * 60 * 1000)
  ]);
}

export function ipZPozadavku(request) {
  return request.headers.get("CF-Connecting-IP") || "0.0.0.0";
}

// Kam po přihlášení: jen cesta na tomto webu
export function relativniCil(hodnota, vychozi) {
  if (!hodnota || !hodnota.startsWith("/") || hodnota.startsWith("//") || hodnota.includes("\\") || /[\u0000-\u001f\u007f]/.test(hodnota) || hodnota.length > 500) return vychozi;
  return hodnota;
}
