// Návštěvnost webu ve správě: vlastní měření bez cookies (worker/mereni.mjs).
// Data z /api/web/navstevnost?dni=N, export /api/web/navstevnost.csv?dni=N.
// Bez inline stylů (CSP), styly v admin/navstevnost.css.

const KLIC_NEMERIT = "silki-nemerit";
const OBDOBI = [
  { dni: 7, text: "7 dní" },
  { dni: 30, text: "30 dní" },
  { dni: 90, text: "90 dní" },
  { dni: 365, text: "Rok" }
];
const PRAZDNO = "Za toto období zatím nikdo web nenavštívil, nebo se měření teprve spustilo.";
// Formuláře webu podle atributu name (kontakt, kurzy, pro kadeřnice)
const FORMULARE = { poptavka: "Poptávka", "poptavka-kurz": "Přihláška na kurz", "registrace-kadernice": "Registrace kadeřnice" };

let zvoleno = 30;
let poradi = 0;

const cislo = n => Number(n || 0).toLocaleString("cs-CZ");
const podil = (n, celkem) => (celkem ? `${Math.round((n / celkem) * 100)} %` : "");
const soucet = radky => radky.reduce((a, r) => a + r.pocet, 0);
const casFormat = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const kdy = ms => (ms ? casFormat.format(new Date(ms)) : "");

function datum(den, sRokem) {
  const [r, m, d] = den.split("-");
  return `${Number(d)}. ${Number(m)}.${sRokem ? ` ${r}` : ""}`;
}

function nemerit() {
  try {
    return localStorage.getItem(KLIC_NEMERIT) === "1";
  } catch {
    return false;
  }
}

// ---------- Karta na stránce Přehled ----------

export function souhrnHtml(data, esc) {
  const k = data.kliky || {};
  const dlazdice = [
    { nazev: "Návštěvníci", hodnota: data.navstevnici, pozn: `zobrazení stránek ${cislo(data.zobrazeni)}` },
    { nazev: "Kliknutí na WhatsApp", hodnota: k["WhatsApp"], pozn: "" },
    { nazev: "Odeslané poptávky", hodnota: k["Formulář"], pozn: "formuláře na webu" },
    { nazev: "Přišli z Instagramu nebo z AI", hodnota: (data.zInstagramu || 0) + (data.zAi || 0), pozn: `Instagram ${cislo(data.zInstagramu)}, AI ${cislo(data.zAi)}` }
  ];
  return `<h2>Posledních 7 dní</h2>${kpiHtml(dlazdice, esc)}`;
}

function kpiHtml(dlazdice, esc) {
  return `<div class="grid kpis">${dlazdice
    .map(d => `<div class="kpi"><div class="label">${esc(d.nazev)}</div><div class="value">${cislo(d.hodnota)}</div><div class="sub">${esc(d.pozn)}</div></div>`)
    .join("")}</div>`;
}

// ---------- Celá stránka ----------

export function renderNavstevnost(misto, { api, esc, toast }) {
  misto.innerHTML = `
    <div class="view-head"><h1>Návštěvnost</h1></div>
    <div class="nv-lista">
      <div class="chips" role="group" aria-label="Období">
        ${OBDOBI.map(o => `<button type="button" data-dni="${o.dni}" aria-pressed="${o.dni === zvoleno}">${o.text}</button>`).join("")}
      </div>
      <a class="btn small" data-csv href="/api/web/navstevnost.csv?dni=${zvoleno}" download>Stáhnout data (CSV pro Excel)</a>
    </div>
    <p class="popis">Měří se bez cookies a bez osobních údajů. Roboti se do návštěv nepočítají, mají vlastní přehled níže.</p>
    <p class="nv-obdobi" data-obdobi></p>
    <div data-nv-obsah><p class="empty">Načítám…</p></div>`;

  misto.querySelector(".chips").addEventListener("click", e => {
    const b = e.target.closest("[data-dni]");
    if (!b) return;
    zvoleno = Number(b.dataset.dni);
    misto.querySelectorAll("[data-dni]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    misto.querySelector("[data-csv]").href = `/api/web/navstevnost.csv?dni=${zvoleno}`;
    nacti();
  });

  async function nacti() {
    const moje = ++poradi;
    const obsah = misto.querySelector("[data-nv-obsah]");
    obsah.setAttribute("aria-busy", "true");
    if (!obsah.querySelector(".nv-data")) obsah.innerHTML = `<p class="empty">Načítám…</p>`;
    try {
      const data = await api("GET", `/api/web/navstevnost?dni=${zvoleno}`);
      if (moje !== poradi || !misto.isConnected) return;
      const sRokem = data.dni > 90;
      misto.querySelector("[data-obdobi]").textContent = `Období od ${datum(data.od, sRokem)} do ${datum(data.do, sRokem)}`;
      obsah.innerHTML = stranka(data, esc);
      zapojGraf(obsah, data, esc);
      zapojVlastniNavstevy(obsah, toast);
    } catch (e) {
      if (moje !== poradi) return;
      obsah.innerHTML = `<p class="empty">${esc(e.message || "Návštěvnost se nepodařilo načíst.")}</p>`;
    } finally {
      if (moje === poradi) obsah.removeAttribute("aria-busy");
    }
  }

  nacti();
}

function stranka(d, esc) {
  const k = d.kliky || {};
  const prazdne = !d.zobrazeni;
  const telefonEmail = (k["Telefon"] || 0) + (k["E-mail"] || 0);
  const dlazdice = [
    { nazev: "Návštěvníci", hodnota: d.navstevnici, pozn: "různí lidé za den, sečteno" },
    { nazev: "Zobrazení stránek", hodnota: d.zobrazeni, pozn: "" },
    { nazev: "Kliknutí na WhatsApp", hodnota: k["WhatsApp"], pozn: "" },
    { nazev: "Odeslané poptávky", hodnota: k["Formulář"], pozn: "poptávka, kurz, registrace" },
    { nazev: "Kliknutí na Instagram", hodnota: k["Instagram"], pozn: "" },
    { nazev: "Kliknutí na telefon a e-mail", hodnota: telefonEmail, pozn: `telefon ${cislo(k["Telefon"])}, e-mail ${cislo(k["E-mail"])}` },
    { nazev: "Přišli z Instagramu", hodnota: d.zInstagramu, pozn: "odkaz z Instagramu" },
    { nazev: "Přišli z AI", hodnota: d.zAi, pozn: "ChatGPT, Perplexity, Gemini, Copilot, Claude" }
  ];

  const odkazStranky = r => `<a href="${esc(r.cesta)}" target="_blank" rel="noopener">${esc(r.nazev)}</a>`;
  const bezDat = `<p class="nv-pozn">Zatím bez dat.</p>`;
  const tabulka = (hlavicka, radky) => `<div class="nv-posun"><table class="t">
      <thead><tr>${hlavicka.map((h, i) => `<th scope="col"${i ? ` class="r"` : ""}>${h}</th>`).join("")}</tr></thead>
      <tbody>${radky.map(r => `<tr>${r.map((b, i) => `<td${i ? ` class="r num"` : ""}>${b}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>`;

  const zdroje = d.zdroje.length
    ? tabulka(["Zdroj", "Návštěvy", "Podíl"], d.zdroje.map(r => [esc(r.nazev), cislo(r.pocet), podil(r.pocet, soucet(d.zdroje))]))
    : bezDat;
  const zarizeni = d.zarizeni.length
    ? tabulka(["Zařízení", "Návštěvníci", "Podíl"], d.zarizeni.map(r => [esc(r.nazev), cislo(r.pocet), podil(r.pocet, soucet(d.zarizeni))]))
    : bezDat;
  const vstupni = d.vstupniStranky.length
    ? tabulka(["První stránka", "Vstupy"], d.vstupniStranky.map(r => [odkazStranky(r), cislo(r.pocet)]))
    : bezDat;
  const stranky = d.stranky.length
    ? tabulka(["Stránka", "Zobrazení", "Podíl"], d.stranky.map(r => [odkazStranky(r), cislo(r.pocet), podil(r.pocet, d.zobrazeni)]))
    : bezDat;

  const kliky = d.klikyDetail.length
    ? `<div class="list nv-zalom">${d.klikyDetail
        .map(c => {
          const text = (c.akce === "Formulář" ? FORMULARE[c.popisek] : "") || c.popisek || "(bez textu)";
          const kde = [c.misto, c.stranka].filter(Boolean).join(" · ");
          return `<div class="row">
            <div class="row-main"><div class="row-title" title="${esc(text)}">${esc(c.akce)}: ${esc(text)}</div><div class="row-sub" title="${esc(kde)}">${esc(kde)}</div></div>
            <div class="row-end num">${cislo(c.pocet)}×</div>
          </div>`;
        })
        .join("")}</div>`
    : bezDat;

  const roboti = d.roboti.length
    ? `<div class="list nv-zalom">${d.roboti
        .map(b => {
          const sub = [b.ucel, b.stranek ? `${cislo(b.stranek)} ${b.stranek === 1 ? "stránka" : b.stranek < 5 ? "stránky" : "stránek"}` : "", b.posledni ? `naposledy ${kdy(b.posledni)}` : ""].filter(Boolean).join(" · ");
          return `<div class="row">
            <div class="row-main"><div class="row-title">${esc(b.nazev)}</div><div class="row-sub" title="${esc(b.popis)}">${esc(sub)}</div></div>
            <div class="row-end num">${cislo(b.pocet)}×</div>
          </div>`;
        })
        .join("")}</div>`
    : `<p class="nv-pozn">Zatím žádný robot.</p>`;

  const naDotaz = d.naDotaz.length
    ? `<h2 class="nv-dalsi">Co si AI otevřela kvůli dotazu</h2>${tabulka(
        ["AI a stránka", "Kolikrát"],
        d.naDotaz.map(x => [`${esc(x.nazev)}: ${odkazStranky({ cesta: x.cesta, nazev: x.stranka })}`, cislo(x.pocet)])
      )}`
    : "";

  return `<div class="nv-data">
    ${prazdne ? `<p class="note info">${PRAZDNO}</p>` : ""}
    ${kpiHtml(dlazdice, esc)}

    ${prazdne ? "" : `<section class="card" aria-labelledby="nv-graf-nadpis">
      <h2 id="nv-graf-nadpis">Návštěvníci po dnech</h2>
      <div class="nv-graf" data-graf></div>
      <div class="nv-osa"><span>${datum(d.od, d.dni > 90)}</span><span data-graf-max></span><span>${datum(d.do, d.dni > 90)}</span></div>
      <p class="nv-info" data-graf-info>Najeďte nebo klepněte na sloupec pro číslo dne.</p>
      <details class="nv-dny"><summary>Čísla po dnech</summary>
        ${tabulka(["Den", "Návštěvníci", "Zobrazení"], d.poDnech.slice().reverse().map(x => [datum(x.den, d.dni > 90), cislo(x.navstevnici), cislo(x.zobrazeni)]))}
      </details>
    </section>`}

    <div class="grid cols2">
      <section class="card">
        <h2>Odkud lidé přišli</h2>
        ${zdroje}
        <p class="nv-pozn">Přímo = napsali adresu, mají ji v záložkách nebo přišli z aplikace, která odkaz nepředává. Odkaz v bio na Instagramu s koncovkou ?utm_source=instagram se započítá vždy jako Instagram.</p>
      </section>
      <section class="card">
        <h2>Na čem lidé jsou</h2>
        ${zarizeni}
        <h2 class="nv-dalsi">Kudy lidé vstupují</h2>
        ${vstupni}
      </section>
    </div>

    <section class="card">
      <h2>Nejčtenější stránky</h2>
      ${stranky}
      <p class="nv-pozn">(DE) a (EN) jsou německá a anglická verze webu.</p>
    </section>

    <section class="card">
      <h2>Na co lidé klikají</h2>
      ${kliky}
    </section>

    <section class="card">
      <h2>Vyhledávače a AI</h2>
      <p class="nv-pozn nv-pozn--nahore">Kolikrát si web prošli roboti vyhledávačů a AI asistentů. Bez nich se web ve výsledcích ani v odpovědích AI neobjeví.</p>
      <dl class="nv-skupiny">${(d.ucely || []).map(u => `<div><dt>${esc(u.ucel)}</dt><dd>${esc(u.popis)}</dd></div>`).join("")}</dl>
      ${roboti}
      ${naDotaz}
      <p class="nv-pozn">Roboty poznáme podle toho, jak se sami představí. AI přehledy Googlu a Gemini chodí jako běžný robot Googlu, Copilot jako robot Bingu.</p>
    </section>

    <section class="card nv-vlastni">
      <h2>Vaše vlastní návštěvy</h2>
      <p data-nemerit-stav aria-live="polite"></p>
      <button type="button" class="btn" data-nemerit-prepinac></button>
      <p class="nv-pozn">Zapněte na každém telefonu a počítači, ze kterého se na web díváte vy nebo kolegyně, ať statistiky ukazují jen zákazníky. Volba platí jen v tomto prohlížeči.</p>
    </section>
  </div>`;
}

// Sloupcový graf v SVG: rozměry jako atributy, žádné inline styly
function zapojGraf(obsah, d, esc) {
  const box = obsah.querySelector("[data-graf]");
  if (!box) return;
  const dny = d.poDnech;
  const max = Math.max(1, ...dny.map(x => x.navstevnici));
  const S = 720;
  const V = 160;
  const krok = S / dny.length;
  const mezera = dny.length > 120 ? 0 : Math.min(2, krok * 0.2);
  const sRokem = d.dni > 90;
  const popis = x => `${datum(x.den, sRokem)}: návštěvníci ${cislo(x.navstevnici)}, zobrazení ${cislo(x.zobrazeni)}`;
  const sloupce = dny
    .map((x, i) => {
      const v = x.navstevnici ? Math.max(V * 0.02, (x.navstevnici / max) * V) : 0;
      return `<g class="nv-den" data-i="${i}"><title>${esc(popis(x))}</title>
        <rect class="nv-zasah" x="${(i * krok).toFixed(2)}" y="0" width="${krok.toFixed(2)}" height="${V}"></rect>
        ${v ? `<rect class="nv-sloupec" x="${(i * krok + mezera / 2).toFixed(2)}" y="${(V - v).toFixed(2)}" width="${Math.max(0.5, krok - mezera).toFixed(2)}" height="${v.toFixed(2)}"></rect>` : ""}
      </g>`;
    })
    .join("");
  box.innerHTML = `<svg viewBox="0 0 ${S} ${V}" preserveAspectRatio="none" role="img" aria-label="Návštěvníci po dnech, nejvíc ${cislo(max)} za den">${sloupce}</svg>`;
  obsah.querySelector("[data-graf-max]").textContent = `nejvíc ${cislo(max)} za den`;

  const info = obsah.querySelector("[data-graf-info]");
  const svg = box.querySelector("svg");
  let aktivni = null;
  const ukaz = e => {
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const i = Math.min(dny.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * dny.length)));
    const g = svg.querySelector(`[data-i="${i}"]`);
    if (g === aktivni) return;
    aktivni?.classList.remove("aktivni");
    g.classList.add("aktivni");
    aktivni = g;
    info.textContent = popis(dny[i]);
  };
  svg.addEventListener("pointermove", ukaz);
  svg.addEventListener("pointerdown", ukaz);
}

function zapojVlastniNavstevy(obsah, toast) {
  const stav = obsah.querySelector("[data-nemerit-stav]");
  const tlacitko = obsah.querySelector("[data-nemerit-prepinac]");
  if (!stav || !tlacitko) return;
  const vykresli = () => {
    const v = nemerit();
    stav.textContent = v ? "Tento prohlížeč se do statistik nepočítá." : "Tento prohlížeč se do statistik počítá.";
    tlacitko.textContent = v ? "Znovu počítat tento prohlížeč" : "Nepočítat tento prohlížeč";
  };
  tlacitko.addEventListener("click", () => {
    const vypnout = !nemerit();
    try {
      if (vypnout) localStorage.setItem(KLIC_NEMERIT, "1");
      else localStorage.removeItem(KLIC_NEMERIT);
    } catch {
      toast("Prohlížeč nedovolí uložit volbu. Zkuste to mimo anonymní okno.", true);
      return;
    }
    vykresli();
    toast(vypnout ? "Tento prohlížeč se už nepočítá." : "Tento prohlížeč se zase počítá.");
  });
  vykresli();
}
