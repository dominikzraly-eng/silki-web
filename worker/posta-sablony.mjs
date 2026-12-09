// E-maily webu: skládání zprávy (MIME), šablona v barvách Silki a texty pro účty a poptávky.
// Čisté funkce bez Cloudflare, aby šly zkoušet i mimo Worker. Odeslání je v posta.mjs.

const INK = "#241D18";
const INK2 = "#574A40";
const GOLD = "#B08D57";
const GOLD_DEEP = "#7A5C30";
const CREAM = "#FAF6F1";
const CREAM2 = "#F2E9DF";
const LINKA = "#E6DACB";
const SERIF = "'Cormorant Garamond', Georgia, 'Times New Roman', serif";
const SANS = "'Hanken Grotesk', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "Consolas, 'SFMono-Regular', Menlo, 'Liberation Mono', monospace";
const ICO = "09787160";

// ---------- MIME ----------

const vzorEmailu = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

export function platnyEmail(v) {
  if (typeof v !== "string" || v.length > 254) return false;
  const [mistni] = v.split("@");
  return mistni !== undefined && mistni.length <= 64 && vzorEmailu.test(v);
}

function bezRidicichZnaku(s) {
  return String(s).replace(/[\u0000-\u001F\u007F\u2028\u2029]+/g, " ").replace(/ {2,}/g, " ").trim();
}

function base64(bajty) {
  let s = "";
  for (let i = 0; i < bajty.length; i += 0x8000) s += String.fromCharCode(...bajty.subarray(i, i + 0x8000));
  return btoa(s);
}

const kodovac = new TextEncoder();

function zakodujHlavicku(hodnota) {
  const cista = bezRidicichZnaku(hodnota);
  if (/^[\x20-\x7E]*$/.test(cista) && !cista.includes("=?") && cista.length <= 70) return cista;
  const slova = [];
  let kus = [];
  for (const znak of cista) {
    const bajty = [...kodovac.encode(znak)];
    if (kus.length + bajty.length > 45) {
      slova.push(`=?UTF-8?B?${base64(Uint8Array.from(kus))}?=`);
      kus = [];
    }
    kus.push(...bajty);
  }
  if (kus.length || !slova.length) slova.push(`=?UTF-8?B?${base64(Uint8Array.from(kus))}?=`);
  return slova.join("\r\n ");
}

function adresa(email, jmeno) {
  if (!platnyEmail(email)) throw new Error("Neplatná adresa v hlavičce");
  if (!jmeno) return `<${email}>`;
  const cisteJmeno = bezRidicichZnaku(jmeno);
  const zobrazeni = /^[A-Za-z0-9 .'-]*$/.test(cisteJmeno) ? `"${cisteJmeno}"` : zakodujHlavicku(cisteJmeno);
  return `${zobrazeni} <${email}>`;
}

function teloBase64(text) {
  const normalni = String(text).replace(/\r\n?/g, "\n").replace(/\n/g, "\r\n");
  return (base64(kodovac.encode(normalni)).match(/.{1,76}/g) ?? [""]).join("\r\n");
}

export function slozMime({ od, jmenoOdesilatele, komu, odpovedet, predmet, text, html, ted, idZpravy }) {
  const domena = od.split("@")[1];
  const id = String(idZpravy).replace(/[^A-Za-z0-9.-]/g, "");
  if (!id) throw new Error("Chybí ID zprávy");
  const hlavicky = [
    `From: ${adresa(od, jmenoOdesilatele)}`,
    `To: ${adresa(komu)}`,
    ...(odpovedet && platnyEmail(odpovedet) ? [`Reply-To: ${adresa(odpovedet)}`] : []),
    `Subject: ${zakodujHlavicku(predmet)}`,
    `Date: ${new Date(ted).toUTCString().replace(/GMT$/, "+0000")}`,
    `Message-ID: <${id}@${domena}>`,
    "MIME-Version: 1.0",
    "Auto-Submitted: auto-generated"
  ];
  const textovaCast = `Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${teloBase64(text)}`;
  if (!html) return `${hlavicky.join("\r\n")}\r\n${textovaCast}\r\n`;
  const hranice = `=_${id}`;
  const htmlCast = `Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${teloBase64(html)}`;
  return `${hlavicky.join("\r\n")}\r\nContent-Type: multipart/alternative; boundary="${hranice}"\r\n\r\n--${hranice}\r\n${textovaCast}\r\n--${hranice}\r\n${htmlCast}\r\n--${hranice}--\r\n`;
}

// ---------- Šablona ----------

export function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const bezpecnyOdkaz = href => (/^(https:\/\/|mailto:|tel:\+?[0-9])/i.test(href) ? esc(href) : "#");

const nadpis = text =>
  `<h1 style="margin:0 0 18px;font-family:${SERIF};font-size:32px;line-height:1.15;font-weight:500;color:${INK}">${esc(text)}</h1>`;

const odstavec = (html, maly = false) =>
  `<p style="margin:0 0 16px;font-family:${SANS};font-size:${maly ? 14 : 16}px;line-height:1.6;color:${maly ? INK2 : INK}">${html}</p>`;

const mezititulek = text =>
  `<h2 style="margin:28px 0 10px;font-family:${SERIF};font-size:22px;line-height:1.25;font-weight:500;color:${INK}">${esc(text)}</h2>`;

function tabulka(radky, pismo = SANS) {
  const tr = radky
    .map(([popisek, hodnota, jePismo]) =>
      `<tr><td valign="top" style="width:120px;padding:11px 12px 11px 0;border-bottom:1px solid ${LINKA};font-family:${SANS};font-size:14px;line-height:1.4;color:${INK2}">${esc(popisek)}</td>` +
      `<td valign="top" style="padding:11px 0;border-bottom:1px solid ${LINKA};font-family:${jePismo ? MONO : pismo};font-size:${jePismo ? 17 : 15}px;line-height:1.4;font-weight:600;color:${INK};overflow-wrap:break-word${jePismo ? ";letter-spacing:0.04em" : ""}">${esc(hodnota)}</td></tr>`)
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-top:1px solid ${LINKA}">${tr}</table>`;
}

function tlacitka(seznam) {
  const odkazy = seznam
    .map(({ href, text, plne }) =>
      `<a href="${bezpecnyOdkaz(href)}" style="display:inline-block;margin:0 10px 10px 0;padding:14px 26px;border:1px solid ${INK};border-radius:999px;background:${plne ? INK : "transparent"};font-family:${SANS};font-size:15px;line-height:1.2;font-weight:600;color:${plne ? CREAM : INK};text-decoration:none;white-space:nowrap">${esc(text)}</a>`)
    .join("");
  return `<div style="margin:8px 0 10px">${odkazy}</div>`;
}

function obal({ jazyk, nazev, nahled, obsah, paticka }) {
  return `<!doctype html>
<html lang="${esc(jazyk)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(nazev)}</title></head>
<body style="margin:0;padding:0;background:${CREAM2}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${CREAM2}">${esc(nahled)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;background:${CREAM2}"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border-collapse:collapse;background:${CREAM};border:1px solid ${LINKA}">
<tr><td style="padding:28px 32px 20px;border-bottom:1px solid ${GOLD}"><a href="https://silkihair.cz/" style="font-family:${SERIF};font-size:34px;line-height:1;font-weight:500;color:${INK};text-decoration:none">Silki<span style="color:${GOLD}">.</span></a></td></tr>
<tr><td style="padding:30px 32px 28px">${obsah}</td></tr>
<tr><td style="padding:18px 32px 24px;border-top:1px solid ${LINKA};font-family:${SANS};font-size:13px;line-height:1.55;color:${INK2}">${paticka}</td></tr>
</table></td></tr></table></body></html>`;
}

const textTabulky = radky => radky.map(([popisek, hodnota]) => `${popisek}: ${hodnota}`).join("\n");

// ---------- Účet ve správě webu (jen česky, interní) ----------

export function emailPristupu({ email, heslo, origin, novy }) {
  const prihlaseni = `${origin}/prihlaseni`;
  const predmet = novy ? "Přístup do správy webu Silki" : "Nové dočasné heslo do správy webu Silki";
  const titulek = novy ? "Máte přístup do správy webu" : "Máte nové dočasné heslo";
  const uvod = novy
    ? "ve správě webu silkihair.cz pro vás máme nový účet. Upravíte v ní obsah webu a uvidíte poptávky v CRM."
    : "do správy webu silkihair.cz vám bylo nastaveno nové dočasné heslo. Původní heslo už neplatí.";
  const zmena = "Po přihlášení si nastavíte vlastní heslo, aspoň 15 znaků. Dočasné heslo tím přestane platit.";
  const tip = "Na telefonu si správu přidáte na plochu: v Safari klepněte na Sdílet a pak na Přidat na plochu. Otevírá se pak jako aplikace.";
  const radky = [["Přihlašovací e-mail", email], ["Dočasné heslo", heslo, true]];
  const paticka = novy
    ? "E-mail poslal web silkihair.cz, protože vám někdo z týmu Silki založil účet. Když účet nečekáte, odpovězte na tento e-mail."
    : "E-mail poslal web silkihair.cz, protože vám někdo z týmu Silki nastavil nové heslo. Když to nečekáte, odpovězte na tento e-mail.";

  const html = obal({
    jazyk: "cs",
    nazev: predmet,
    nahled: novy ? "Přihlašovací údaje do správy webu silkihair.cz" : "Nové dočasné heslo do správy webu silkihair.cz",
    obsah: nadpis(titulek) +
      odstavec("Dobrý den,") +
      odstavec(esc(uvod)) +
      tabulka(radky) +
      `<div style="height:22px;line-height:22px">&nbsp;</div>` +
      tlacitka([{ href: prihlaseni, text: "Přihlásit se", plne: true }]) +
      odstavec(esc(zmena)) +
      odstavec(esc(tip), true),
    paticka: `<div style="margin:0 0 6px;color:${INK}">Silki · <a href="https://silkihair.cz/" style="color:${GOLD_DEEP};text-decoration:underline">silkihair.cz</a></div>${esc(paticka)}`
  });

  const text = [
    titulek,
    "",
    "Dobrý den,",
    uvod,
    "",
    textTabulky(radky),
    "",
    `Přihlášení: ${prihlaseni}`,
    "",
    zmena,
    "",
    tip,
    "",
    "--",
    "Silki · silkihair.cz",
    paticka
  ].join("\n");

  return { predmet, text, html };
}

// ---------- Potvrzení poptávky zákazníkovi (cs, de, en) ----------

const T = {
  cs: {
    pozdrav: "Dobrý den,",
    shrnuti: "Co jste nám poslali",
    rychleji: "Potřebujete něco hned?",
    rychleTxt: "Napište nám rovnou na WhatsApp.",
    odpovedet: "Na tento e-mail můžete rovnou odpovědět.",
    proc: "Tento e-mail jsme poslali, protože jste na silkihair.cz vyplnili formulář. Pokud jste to nebyli vy, e-mail prosím smažte.",
    telefon: "Telefon",
    formy: {
      poptavka: {
        predmet: "Děkujeme, vaše poptávka dorazila",
        titulek: "Děkujeme, poptávku máme",
        veta: "Vaše poptávka dorazila. Ozveme se vám obvykle do 24 hodin s dostupností a doporučením."
      },
      "poptavka-kurz": {
        predmet: "Děkujeme, vaše přihláška na kurz dorazila",
        titulek: "Děkujeme, přihlášku máme",
        veta: "Vaše přihláška dorazila. Brzy se vám ozveme s potvrzením místa na kurzu a všemi detaily."
      },
      "registrace-kadernice": {
        predmet: "Děkujeme, vaše registrace dorazila",
        titulek: "Děkujeme, registraci máme",
        veta: "Vaše registrace dorazila. Brzy se vám ozveme s partnerským ceníkem a dalšími kroky spolupráce."
      }
    },
    pole: { shade: "Odstín", length: "Délka", course: "Kurz", termin: "Termín", experience: "Zkušenosti", interest: "Zájem" },
    volby: {
      shade: { tmave: "Tmavé", stredni: "Střední", blond: "Blond" },
      course: { kurz: "Kurz prodlužování vlasů, Praha", individual: "Individuál: salony a školy" },
      experience: { zadne: "Žádné, začínám", kadernice: "Jsem kadeřnice / stylistka", salon: "Zastupuji salon / školu" },
      interest: {
        "partnerske-podminky": "Výhodnější partnerské podmínky",
        velkoobchod: "Velkoobchodní odběr vlasů",
        ukazka: "Osobní ukázka kvality",
        "kurz-spoluprace": "Kurz + spolupráce",
        "skoleni-tymu": "Školení celého týmu"
      }
    },
    datum: { locale: "cs-CZ", moznosti: { day: "numeric", month: "numeric", year: "numeric" } }
  },
  de: {
    pozdrav: "Guten Tag,",
    shrnuti: "Ihre Angaben",
    rychleji: "Brauchen Sie etwas sofort?",
    rychleTxt: "Schreiben Sie uns direkt auf WhatsApp.",
    odpovedet: "Sie können direkt auf diese E-Mail antworten.",
    proc: "Sie erhalten diese E-Mail, weil auf silkihair.cz ein Formular mit Ihrer Adresse ausgefüllt wurde. Falls Sie das nicht waren, löschen Sie die E-Mail bitte einfach.",
    telefon: "Telefon",
    formy: {
      poptavka: {
        predmet: "Vielen Dank, Ihre Anfrage ist angekommen",
        titulek: "Vielen Dank für Ihre Anfrage",
        veta: "Ihre Anfrage ist bei uns angekommen. Wir melden uns in der Regel innerhalb von 24 Stunden mit Verfügbarkeit und einer Empfehlung."
      },
      "poptavka-kurz": {
        predmet: "Vielen Dank, Ihre Kursanmeldung ist angekommen",
        titulek: "Vielen Dank für Ihre Anmeldung",
        veta: "Ihre Anmeldung ist bei uns angekommen. Wir melden uns bald mit der Bestätigung Ihres Kursplatzes und allen Details."
      },
      "registrace-kadernice": {
        predmet: "Vielen Dank, Ihre Registrierung ist angekommen",
        titulek: "Vielen Dank für Ihre Registrierung",
        veta: "Ihre Registrierung ist bei uns angekommen. Wir melden uns bald mit der Partnerpreisliste und den nächsten Schritten der Zusammenarbeit."
      }
    },
    pole: { shade: "Farbton", length: "Länge", course: "Kurs", termin: "Termin", experience: "Erfahrung", interest: "Interesse" },
    volby: {
      shade: { tmave: "Dunkel", stredni: "Mittel", blond: "Blond" },
      course: { kurz: "Kurs Haarverlängerung, Prag", individual: "Individuell: Salons und Schulen" },
      experience: { zadne: "Keine, ich fange gerade an", kadernice: "Ich bin Friseurin / Stylistin", salon: "Ich vertrete einen Salon / eine Schule" },
      interest: {
        "partnerske-podminky": "Bessere Partnerkonditionen",
        velkoobchod: "Echthaar im Großhandel",
        ukazka: "Persönliche Vorführung der Qualität",
        "kurz-spoluprace": "Kurs + Zusammenarbeit",
        "skoleni-tymu": "Schulung des ganzen Teams"
      }
    },
    datum: { locale: "de-DE", moznosti: { day: "numeric", month: "long", year: "numeric" } }
  },
  en: {
    pozdrav: "Hello,",
    shrnuti: "What you sent us",
    rychleji: "Need something sooner?",
    rychleTxt: "Message us straight away on WhatsApp.",
    odpovedet: "You can reply directly to this email.",
    proc: "You're receiving this email because a form on silkihair.cz was filled in with your address. If that wasn't you, please just delete it.",
    telefon: "Phone",
    formy: {
      poptavka: {
        predmet: "Thank you, we've received your enquiry",
        titulek: "Thank you for your enquiry",
        veta: "We've received your enquiry. We'll usually get back to you within 24 hours with availability and recommendations."
      },
      "poptavka-kurz": {
        predmet: "Thank you, we've received your course application",
        titulek: "Thank you for your application",
        veta: "We've received your application. We'll be in touch soon to confirm your place on the course, with all the details."
      },
      "registrace-kadernice": {
        predmet: "Thank you, we've received your registration",
        titulek: "Thank you for registering",
        veta: "We've received your registration. We'll be in touch soon with the partner price list and the next steps."
      }
    },
    pole: { shade: "Shade", length: "Length", course: "Course", termin: "Date", experience: "Experience", interest: "Interested in" },
    volby: {
      shade: { tmave: "Dark", stredni: "Medium", blond: "Blonde" },
      course: { kurz: "Hair extension course, Prague", individual: "Private training: salons and schools" },
      experience: { zadne: "None, I'm a beginner", kadernice: "I'm a hairdresser / stylist", salon: "I represent a salon / school" },
      interest: {
        "partnerske-podminky": "Better partner terms",
        velkoobchod: "Buying hair wholesale",
        ukazka: "Seeing the quality in person",
        "kurz-spoluprace": "Course + partnership",
        "skoleni-tymu": "Training for the whole team"
      }
    },
    datum: { locale: "en-GB", moznosti: { day: "numeric", month: "long", year: "numeric" } }
  }
};

export const FORMY_POTVRZENI = Object.keys(T.cs.formy);
const DELKY = { "30-45": "30–45 cm", "46-60": "46–60 cm", "61-75": "61–75 cm", "76-90": "76–90 cm" };

export function jazykPoptavky(pole) {
  const j = String(pole?.jazyk || "").toLowerCase();
  return j === "de" || j === "en" ? j : "cs";
}

const telefon = v => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return /^\+?[0-9 ()-]{6,20}$/.test(s) ? s : "";
};

function datumKurzu(datum, jazyk, dnes) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(datum || ""))) return "";
  if (datum < dnes) return "";
  const d = new Date(`${datum}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  const { locale, moznosti } = T[jazyk].datum;
  return new Intl.DateTimeFormat(locale, { ...moznosti, timeZone: "UTC" }).format(d);
}

// Shrnutí jen z pevných voleb formuláře. Volný text (jméno, salon, město, telefon, zpráva) se do potvrzení
// nedává: adresu zadává kdokoli, takže by šel e-mail z silkihair.cz zneužít k rozeslání cizího textu.
export function radkyShrnuti(form, jazyk, pole, kurz, dnes) {
  const t = T[jazyk];
  const radky = [];
  const volba = (klic) => {
    const hodnota = String(pole?.[klic] ?? "");
    if (Object.hasOwn(t.volby[klic], hodnota)) radky.push([t.pole[klic], t.volby[klic][hodnota]]);
  };
  if (form === "poptavka") {
    volba("shade");
    const delka = String(pole?.length ?? "");
    if (Object.hasOwn(DELKY, delka)) radky.push([t.pole.length, DELKY[delka]]);
  } else if (form === "poptavka-kurz") {
    volba("course");
    if (pole?.course === "kurz") {
      const termin = datumKurzu(kurz?.datum, jazyk, dnes);
      if (termin) radky.push([t.pole.termin, termin]);
    }
    volba("experience");
  } else if (form === "registrace-kadernice") {
    volba("interest");
  }
  return radky;
}

export function emailPotvrzeni({ form, jazyk, pole, kurz, kontakt, dnes }) {
  const t = T[jazyk] || T.cs;
  const f = t.formy[form];
  if (!f) throw new Error("Neznámý formulář");
  const radky = radkyShrnuti(form, jazyk, pole, kurz, dnes);
  // Česky po oslovení „Dobrý den,“ pokračuje věta malým písmenem
  const veta = jazyk === "cs" ? f.veta.charAt(0).toLowerCase() + f.veta.slice(1) : f.veta;
  const wa = /^[0-9]{8,15}$/.test(String(kontakt?.telefon_whatsapp || "")) ? `https://wa.me/${kontakt.telefon_whatsapp}` : "";
  const ig = /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]+\/?$/.test(String(kontakt?.instagram_url || "")) ? kontakt.instagram_url : "";
  const telZobrazit = telefon(kontakt?.telefon_zobrazit);
  const mail = platnyEmail(String(kontakt?.email || "")) ? kontakt.email : "";
  const kontaktyHtml = [
    telZobrazit ? `<a href="${bezpecnyOdkaz(`tel:${telZobrazit.replace(/[^+0-9]/g, "")}`)}" style="color:${INK};text-decoration:none;white-space:nowrap">${esc(telZobrazit)}</a>` : "",
    mail ? `<a href="${bezpecnyOdkaz(`mailto:${mail}`)}" style="color:${GOLD_DEEP};text-decoration:underline">${esc(mail)}</a>` : ""
  ].filter(Boolean).join(" · ");

  const obsah = nadpis(f.titulek) +
    odstavec(esc(t.pozdrav)) +
    odstavec(esc(veta)) +
    (radky.length ? mezititulek(t.shrnuti) + tabulka(radky) : "") +
    (wa || ig
      ? mezititulek(t.rychleji) + odstavec(esc(t.rychleTxt)) +
        tlacitka([wa && { href: wa, text: "WhatsApp", plne: true }, ig && { href: ig, text: "Instagram", plne: false }].filter(Boolean))
      : "") +
    (kontaktyHtml ? odstavec(kontaktyHtml) : "") +
    odstavec(esc(t.odpovedet), true);

  const html = obal({
    jazyk,
    nazev: f.predmet,
    nahled: f.veta,
    obsah,
    paticka: `<div style="margin:0 0 6px;color:${INK}">Silki · IČO ${ICO} · <a href="https://silkihair.cz/" style="color:${GOLD_DEEP};text-decoration:underline">silkihair.cz</a></div>${esc(t.proc)}`
  });

  const text = [
    f.titulek,
    "",
    t.pozdrav,
    veta,
    ...(radky.length ? ["", `${t.shrnuti}:`, textTabulky(radky)] : []),
    ...(wa || ig ? ["", t.rychleji, t.rychleTxt, ...(wa ? [`WhatsApp: ${wa}`] : []), ...(ig ? [`Instagram: ${ig}`] : [])] : []),
    ...(telZobrazit ? [`${t.telefon}: ${telZobrazit}`] : []),
    ...(mail ? [`E-mail: ${mail}`] : []),
    "",
    t.odpovedet,
    "",
    "--",
    `Silki · IČO ${ICO} · silkihair.cz`,
    t.proc
  ].join("\n");

  return { predmet: f.predmet, text, html };
}
