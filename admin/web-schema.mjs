// Obsah webu, který se upravuje v administraci: sekce, pole a kontrola hodnot.
// Používá ho editor v prohlížeči (admin/web.js) i server (worker/obsah.mjs), takže platí stejná pravidla.
// Každá sekce = jeden soubor /data/<klic>.json, který čte web (assets/js/main.js).

const POPISEK = { name: "alt", label: "Popisek fotky (pro čtečky a vyhledávače)", typ: "text", max: 200 };
const fotkaSPopiskem = (name, label) => ({ name, label, typ: "objekt", pole: [{ name: "src", label: "Fotka", typ: "fotka", povinne: true }, POPISEK] });

export const SEKCE = [
  {
    klic: "products",
    nazev: "Sortiment",
    popis: "Jednotlivé culíky na webu. Cena se na webu dopočítá sama (gramáž × cena za gram). Pořadí tady je pořadí na webu.",
    pole: [{
      name: "produkty", label: "Kusy", typ: "seznam", max: 300, jednotne: "Kus",
      souhrn: p => ({
        titulek: [p.cislo, p.odstin, p.delka_label ? p.delka_label + " cm" : ""].filter(Boolean).join(" · ") || "Nový kus",
        podtitulek: (p.stav === "sold" ? "Prodáno" : "Skladem") + (p.gramaz ? ` · ${p.gramaz} g` : "") + (p.vyber_domu ? " · na hlavní stránce" : ""),
        fotka: p.foto
      }),
      pole: [
        { name: "cislo", label: "Číslo kusu", typ: "text", povinne: true, max: 30, napoveda: "Např. SK-013" },
        { name: "stav", label: "Stav", typ: "volba", moznosti: [{ value: "in", label: "Skladem" }, { value: "sold", label: "Prodáno" }], vychozi: "in" },
        { name: "odstin", label: "Odstín", typ: "volba", moznosti: [{ value: "Tmavé", label: "Tmavé" }, { value: "Střední", label: "Střední" }, { value: "Blond", label: "Blond" }], vychozi: "Tmavé" },
        { name: "delka_cm", label: "Délka od (cm)", typ: "cislo", povinne: true, min: 1, maxCislo: 200, napoveda: "Spodní hranice rozmezí, podle ní filtruje web. Např. 51" },
        { name: "delka_label", label: "Délka, jak ji ukázat", typ: "text", max: 20, napoveda: "Např. 51–55" },
        { name: "gramaz", label: "Gramáž (g)", typ: "cislo", povinne: true, min: 1, maxCislo: 2000 },
        { name: "cena_g", label: "Cena za gram (Kč)", typ: "cislo", povinne: true, min: 1, maxCislo: 10000 },
        { name: "foto", label: "Fotka", typ: "fotka", povinne: true },
        { name: "foto_alt", label: "Popisek fotky (pro čtečky a vyhledávače)", typ: "text", max: 200 },
        { name: "vyber_domu", label: "Ukázat na hlavní stránce", typ: "ano_ne", napoveda: "Nejvýš u 3 kusů, sekce Aktuálně k dispozici." }
      ]
    }]
  },
  {
    klic: "site",
    nazev: "Kontakty",
    popis: "Promítne se na všech stránkách webu: patička, stránka Kontakt, odkazy na WhatsApp a Instagram.",
    pole: [
      { name: "telefon_zobrazit", label: "Telefon, jak ho ukázat", typ: "text", povinne: true, max: 30, napoveda: "Např. +420 608 784 440" },
      { name: "telefon_whatsapp", label: "Číslo pro WhatsApp", typ: "text", povinne: true, vzor: "^[0-9]{9,15}$", chybaVzoru: "jen číslice s předvolbou, bez mezer a plus", napoveda: "Jen číslice s předvolbou, např. 420608784440" },
      { name: "email", label: "E-mail", typ: "text", povinne: true, max: 120, vzor: "^[^\\s@<>\"']+@[^\\s@<>\"']+\\.[^\\s@<>\"']+$", chybaVzoru: "neplatný e-mail" },
      { name: "instagram_handle", label: "Instagram, jak ho ukázat", typ: "text", max: 60, napoveda: "Např. @silki_hair_cz" },
      { name: "instagram_url", label: "Instagram, odkaz", typ: "text", max: 200, vzor: "^https://(www\\.)?instagram\\.com/[A-Za-z0-9_.]+/?$", chybaVzoru: "odkaz musí začínat https://instagram.com/" },
      { name: "lokalita_kratka", label: "Lokalita krátce (patička)", typ: "text", max: 80 },
      { name: "lokalita_dlouha", label: "Lokalita delší (stránka Kontakt)", typ: "text", max: 160 }
    ]
  },
  {
    klic: "kurz",
    nazev: "Kurz",
    popis: "Datum a ceny dalšího kurzu. Promítne se na stránku Kurzy ve všech jazycích. Když datum proběhne nebo je prázdné, web ukáže Další termín brzy.",
    pole: [
      { name: "datum", label: "Datum kurzu", typ: "datum" },
      { name: "cena", label: "Cena kurzu (Kč)", typ: "cislo", povinne: true, min: 1, maxCislo: 500000 },
      { name: "cena_balicek", label: "Cena se startovacím balíčkem (Kč)", typ: "cislo", povinne: true, min: 1, maxCislo: 500000 }
    ]
  },
  {
    klic: "cenik",
    nazev: "Ceník",
    popis: "Stránka Ceník ve všech jazycích: ceny práce za pramen a tabulka cen za gram podle délky a odstínu. Ceny jednotlivých kusů se mění v Sortimentu.",
    pole: [
      {
        name: "prace", label: "Práce, cena za pramen (Kč)", typ: "objekt", pole: [
          { name: "nasazeni", label: "Nasazení", typ: "cislo", povinne: true, min: 0, maxCislo: 10000 },
          { name: "obnova", label: "Obnova", typ: "cislo", povinne: true, min: 0, maxCislo: 10000 },
          { name: "keratinovani", label: "Keratinování", typ: "cislo", povinne: true, min: 0, maxCislo: 10000 }
        ]
      },
      {
        name: "radky", label: "Cena za gram podle délky", typ: "seznam", min: 1, max: 30, jednotne: "Řádek",
        pole: [
          { name: "delka", label: "Délka (cm)", typ: "text", povinne: true, max: 12, vzor: "^[0-9]{1,3}( ?[–-] ?[0-9]{1,3}|\\+)?$", chybaVzoru: "napište rozmezí, např. 41–45" },
          { name: "tmave", label: "Tmavé (Kč/g)", typ: "cislo", povinne: true, min: 1, maxCislo: 10000 },
          { name: "stredni", label: "Střední (Kč/g)", typ: "cislo", povinne: true, min: 1, maxCislo: 10000 },
          { name: "blond", label: "Blond (Kč/g)", typ: "cislo", povinne: true, min: 1, maxCislo: 10000 }
        ]
      }
    ]
  },
  {
    klic: "images",
    nazev: "Fotky na webu",
    popis: "Jedna fotka na jednom konkrétním místě webu. Nová fotka nahradí tu starou přesně tam.",
    pole: [
      fotkaSPopiskem("hero_domu", "Domů, úvodní fotka"),
      fotkaSPopiskem("proc_silki", "Domů, sekce Proč Silki"),
      fotkaSPopiskem("kurzy_teaser_domu", "Domů, sekce Kurzy"),
      fotkaSPopiskem("blond_teaser_domu", "Domů, sekce Blond"),
      fotkaSPopiskem("onas_pribeh", "O nás, úvodní příběh"),
      fotkaSPopiskem("onas_kurzy", "O nás, sekce Kurzy"),
      fotkaSPopiskem("blond_zaklad_kvality", "Blond, Základ kvality"),
      fotkaSPopiskem("kurzy_obsah", "Kurzy, Obsah kurzu"),
      fotkaSPopiskem("kadernice_kurz", "Pro kadeřnice, návaznost na kurz"),
      fotkaSPopiskem("reference_pred", "Reference, Před"),
      fotkaSPopiskem("reference_po", "Reference, Po")
    ]
  },
  {
    klic: "galerie",
    nazev: "Galerie",
    popis: "Fotky v Galerii proměn na stránce Reference. Libovolný počet, pořadí tady je pořadí na webu.",
    pole: [{
      name: "polozky", label: "Fotky", typ: "seznam", max: 120, jednotne: "Fotka",
      souhrn: p => ({ titulek: p.alt || "Bez popisku", podtitulek: "", fotka: p.src }),
      pole: [{ name: "src", label: "Fotka", typ: "fotka", povinne: true }, POPISEK]
    }]
  }
];

export const sekce = klic => SEKCE.find(s => s.klic === klic) || null;

// Fotka je buď původní soubor webu, nebo fotka nahraná přes administraci
export const FOTKA = /^(assets\/img\/uploads\/[^/\\"'<>?#\s]{1,120}|\/foto\/[A-Za-z0-9_-]{16,40}\.jpg)$/;

class ChybaObsahu extends Error {}

function ocisti(def, v, cesta) {
  const kde = [cesta, def.label].filter(Boolean).join(", ");
  const chyba = text => { throw new ChybaObsahu(`${kde}: ${text}.`); };
  switch (def.typ) {
    case "text": {
      if (v == null) v = "";
      if (typeof v !== "string" && typeof v !== "number") chyba("musí být text");
      v = String(v).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
      if (v.length > (def.max || 300)) chyba(`nejvýš ${def.max || 300} znaků`);
      if (def.povinne && !v) chyba("vyplňte");
      if (v && def.vzor && !new RegExp(def.vzor).test(v)) chyba(def.chybaVzoru || "neplatný tvar");
      return v;
    }
    case "cislo": {
      const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", ".").replace(/\s/g, ""));
      if ((v === "" || v == null) && !def.povinne) return null;
      if (v === "" || v == null || !Number.isFinite(n)) chyba("vyplňte číslo");
      if (n < (def.min ?? 0) || n > (def.maxCislo ?? 100000)) chyba(`číslo od ${def.min ?? 0} do ${def.maxCislo ?? 100000}`);
      return n;
    }
    case "volba": {
      if (v == null || v === "") v = def.vychozi;
      if (!def.moznosti.some(m => m.value === v)) chyba("neplatná volba");
      return v;
    }
    case "ano_ne":
      return v === true;
    case "datum": {
      if (v == null || v === "") return "";
      if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v + "T00:00:00Z"))) chyba("neplatné datum");
      return v;
    }
    case "fotka": {
      if (v == null || v === "") { if (def.povinne) chyba("vyberte fotku"); return ""; }
      if (typeof v !== "string" || !FOTKA.test(v)) chyba("neplatná fotka");
      return v;
    }
    case "objekt": {
      if (v == null) v = {};
      if (typeof v !== "object" || Array.isArray(v)) chyba("neplatná hodnota");
      const out = {};
      for (const p of def.pole) out[p.name] = ocisti(p, v[p.name], kde);
      return out;
    }
    case "seznam": {
      if (v == null) v = [];
      if (!Array.isArray(v)) chyba("neplatný seznam");
      if (v.length > (def.max || 500)) chyba(`nejvýš ${def.max || 500} položek`);
      if (def.min && v.length < def.min) chyba(`aspoň ${def.min} ${def.min === 1 ? "řádek" : "řádky"}`);
      return v.map((x, i) => ocisti({ typ: "objekt", label: `${def.jednotne || "Položka"} č. ${i + 1}`, pole: def.pole }, x, cesta));
    }
    default:
      chyba("neznámé pole");
  }
}

// Vrátí očištěnou hodnotu sekce, nebo vyhodí chybu s českým popisem
export function zkontroluj(klic, hodnota) {
  const s = sekce(klic);
  if (!s) throw new ChybaObsahu("Neznámá sekce.");
  return ocisti({ typ: "objekt", label: "", pole: s.pole }, hodnota, "").valueOf();
}

export const jeChybaObsahu = e => e instanceof ChybaObsahu;
