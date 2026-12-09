// Odesílání e-mailů přes Cloudflare Email Service (binding POSTA, doména silkihair.cz).
// Šablony a skládání zprávy jsou v posta-sablony.mjs.
import { EmailMessage } from "cloudflare:email";
import { slozMime, platnyEmail, emailPristupu, emailPotvrzeni, jazykPoptavky, FORMY_POTVRZENI } from "./posta-sablony.mjs";
import { overTurnstile, zapisUdalost, smazUdalost, sha256hex } from "./ucty.mjs";
import { nactiSekci } from "./obsah.mjs";

export const ODESILATEL = "web@silkihair.cz";
const DEN_MS = 24 * 60 * 60 * 1000;
// Potvrzení jdou na adresu, kterou kdokoli napíše do formuláře: max 2 na schránku za den a 50 celkem za den
const MAX_NA_ADRESU = 2;
const MAX_ZA_DEN = 50;

// Jedna schránka pod víc adresami (jana+1@, j.ana@gmail.com) se počítá jako jedna
function schranka(email) {
  const [mistni, domena] = email.toLowerCase().split("@");
  let jmeno = mistni.split("+")[0];
  let dom = domena;
  if (dom === "gmail.com" || dom === "googlemail.com") {
    jmeno = jmeno.replace(/\./g, "");
    dom = "gmail.com";
  }
  return `${jmeno}@${dom}`;
}

export const emailZapnuty = env => typeof env.POSTA?.send === "function";

export async function posliEmail(env, { komu, predmet, text, html, jmenoOdesilatele = "Silki Hair", odpovedet = null }) {
  if (!emailZapnuty(env) || !platnyEmail(komu)) return false;
  const raw = slozMime({
    od: ODESILATEL,
    jmenoOdesilatele,
    komu,
    odpovedet,
    predmet,
    text,
    html,
    ted: Date.now(),
    idZpravy: crypto.randomUUID()
  });
  await env.POSTA.send(new EmailMessage(ODESILATEL, komu, raw));
  return true;
}

// Přihlašovací údaje novému člověku (novy) nebo nové dočasné heslo. Vrací true, když e-mail odešel.
export async function posliPristup(env, origin, { email, heslo, novy, odpovedet }) {
  try {
    const { predmet, text, html } = emailPristupu({ email, heslo, origin, novy });
    return await posliEmail(env, { komu: email, predmet, text, html, jmenoOdesilatele: "Silki Hair správa webu", odpovedet });
  } catch (e) {
    console.error("posta.pristup", e?.message || e);
    return false;
  }
}

// Potvrzení zákazníkovi po poptávce z webu. Jen s platným Turnstile tokenem z formuláře a v denních limitech.
export async function potvrdPoptavku(request, env, origin, ip) {
  try {
    if (!emailZapnuty(env) || !env.TURNSTILE_SECRET_KEY) return false;
    const telo = await request.text();
    if (telo.length > 20000) return false;
    const body = JSON.parse(telo);
    if (!FORMY_POTVRZENI.includes(body?.form)) return false;
    const pole = body.fields && typeof body.fields === "object" ? body.fields : {};
    if (String(pole["bot-field"] || "").trim()) return false;
    const email = String(pole.email || "").trim();
    if (!platnyEmail(email)) return false;
    const token = typeof body.turnstile === "string" && body.turnstile.length <= 2048 ? body.turnstile : "";
    if (!token || !(await overTurnstile(env.TURNSTILE_SECRET_KEY, token, ip))) return false;

    // Záznam jde do logu před odesláním a počítá se i s ním, takže souběžné požadavky limit neobejdou
    const otisk = await sha256hex(schranka(email));
    const zaznam = await zapisUdalost(env.DB, "potvrzeni", "", otisk);
    const od = Date.now() - DEN_MS;
    const [naAdresu, celkem] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS n FROM bezpecnostni_log WHERE typ = 'potvrzeni' AND detail = ?1 AND created_at > ?2").bind(otisk, od).first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM bezpecnostni_log WHERE typ = 'potvrzeni' AND created_at > ?1").bind(od).first()
    ]);
    if ((naAdresu?.n ?? 0) > MAX_NA_ADRESU || (celkem?.n ?? 0) > MAX_ZA_DEN) {
      await smazUdalost(env.DB, zaznam);
      return false;
    }

    const [kontakt, kurz] = await Promise.all([nactiSekci(env, origin, "site"), body.form === "poptavka-kurz" ? nactiSekci(env, origin, "kurz") : null]);
    const dnes = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Prague" });
    const { predmet, text, html } = emailPotvrzeni({ form: body.form, jazyk: jazykPoptavky(pole), pole, kurz, kontakt, dnes });
    let ok = false;
    try {
      ok = await posliEmail(env, { komu: email, predmet, text, html, odpovedet: platnyEmail(String(kontakt?.email || "")) ? kontakt.email : null });
    } finally {
      if (!ok) await smazUdalost(env.DB, zaznam);
    }
    return ok;
  } catch (e) {
    console.error("posta.potvrzeni", e?.message || e);
    return false;
  }
}
