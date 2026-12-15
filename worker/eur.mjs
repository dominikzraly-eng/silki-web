// Pevný eurový ceník na německé a anglické verzi webu (české stránky zůstávají v Kč).
// Přepočet je pevně CZK ÷ 24 a obsahuje přirážku proti kurzu. Mění se jen po dohodě s Dominikem.
// Kurz se nikde nestahuje ani neuvádí. Stejná čísla počítá assets/js/main.js (detail kusu, součty), měnit obojí.
export const CZK_NA_EUR = 24;

const E = 1e-9; // proti chybě zaokrouhlení desetinných čísel

// Cena za gram a práce za pramen: CZK ÷ 24 nahoru na 0,10 €. Vrací desetiny eura jako celé číslo (106 Kč → 45 = 4,50 €)
export const eurDesetiny = czk => Math.ceil(czk * 10 / CZK_NA_EUR - E);
// Celková cena kusu: gramáž × zaokrouhlená cena za gram, na celá eura (85 g × 4,50 = 382,5 → 383 €)
export const eurCelkem = (gramaz, desetiny) => Math.round(gramaz * desetiny / 10 + E);
// Cena kurzu: CZK ÷ 24 nahoru na celých 10 € (10 000 Kč → 420 €)
export const eurKurz = czk => Math.ceil(czk / CZK_NA_EUR / 10 - E) * 10;

const TEXTY = {
  de: {
    locale: "de-DE", einheit: "€",
    "alle-preise": "Alle Preise in Euro.",
    "pro-gramm": "Alle Preise gelten pro 1&nbsp;Gramm in&nbsp;Euro.",
    tabelle: "Preise für europäisches Virgin-Echthaar: Euro pro 1 Gramm nach Länge und Farbton"
  },
  en: {
    locale: "en-GB", einheit: "",
    "alle-preise": "All prices are in euros.",
    "pro-gramm": "All prices are per gram in euros.",
    tabelle: "European virgin hair prices: euros per gram by length and shade"
  }
};

// Formátování eur pro jazyk stránky: de „4,50 €“, „383 €“, en „€4.50“, „€383“
export function eurFormat(lang) {
  const T = TEXTY[lang];
  const cislo2 = new Intl.NumberFormat(T.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cislo0 = new Intl.NumberFormat(T.locale, { maximumFractionDigits: 0 });
  const mena2 = new Intl.NumberFormat(T.locale, { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const mena0 = new Intl.NumberFormat(T.locale, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 });
  // Číslo a jednotka zvlášť (ceny práce a kurzu mají jednotku v samostatném prvku; v angličtině je € před číslem)
  const dily = (cislo, desetiny) => lang === "en" ? { zahl: "€" + cislo, einheit: "" } : { zahl: cislo, einheit: T.einheit };
  return {
    gram: desetiny => mena2.format(desetiny / 10),
    celkem: eur => mena0.format(eur),
    gramZahl: desetiny => cislo2.format(desetiny / 10),
    pracePart: desetiny => dily(cislo2.format(desetiny / 10)),
    kurzPart: eur => dily(cislo0.format(eur)),
    text: klic => TEXTY[lang][klic]
  };
}

// Eurový ceník se použije jen s úplnými daty ze všech cenových sekcí, jinak zůstane celá stránka v Kč
export function eurPlatne({ cenik, kurz }) {
  const ok = n => typeof n === "number" && n > 0;
  return Boolean(cenik && Array.isArray(cenik.radky) && cenik.radky.length &&
    cenik.radky.every(r => ok(r.tmave) && ok(r.stredni) && ok(r.blond)) &&
    cenik.prace && ok(cenik.prace.nasazeni) && ok(cenik.prace.obnova) && ok(cenik.prace.keratinovani) &&
    kurz && ok(kurz.cena) && ok(kurz.cena_balicek));
}
