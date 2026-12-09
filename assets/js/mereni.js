/* Měření návštěvnosti bez cookies: zobrazení stránky, kliknutí a odeslaná poptávka.
   Posílá krátké záznamy na /api/mereni (worker/mereni.mjs), server IP adresu neukládá.
   Do prohlížeče nic nezapisuje. Jedinou výjimkou je klíč silki-nemerit v localStorage,
   když si návštěvník sám klikne na Nepočítat tento prohlížeč (blok data-mereni-volba v zásadách).
   Obsah formulářů se nikdy neposílá. */
(function () {
  "use strict";

  var KLIC = "silki-nemerit";
  var ADRESA = "/api/mereni";
  var WHATSAPP = /(^|\.)(wa\.me|whatsapp\.com)$/i;
  var INSTAGRAM = /(^|\.)(instagram\.com|ig\.me)$/i;
  var TEXTY = {
    cs: { pocita: "Tento prohlížeč se do našeho vlastního měření počítá.", nepocita: "Tento prohlížeč se do našeho vlastního měření nepočítá.", vypnout: "Nepočítat tento prohlížeč", zapnout: "Znovu počítat tento prohlížeč" },
    de: { pocita: "Dieser Browser wird in unserer eigenen Messung mitgezählt.", nepocita: "Dieser Browser wird in unserer eigenen Messung nicht mitgezählt.", vypnout: "Diesen Browser nicht mitzählen", zapnout: "Diesen Browser wieder mitzählen" },
    en: { pocita: "This browser is counted in our own measurement.", nepocita: "This browser is not counted in our own measurement.", vypnout: "Don't count this browser", zapnout: "Count this browser again" }
  };
  var T = TEXTY[(document.documentElement.lang || "cs").slice(0, 2).toLowerCase()] || TEXTY.cs;

  function vypnuto() {
    try { return localStorage.getItem(KLIC) === "1"; } catch (e) { return false; }
  }

  function kratce(v, max) {
    return String(v || "").replace(/\s+/g, " ").trim().slice(0, max);
  }

  // Text jako text/plain: prohlížeč ho pošle bez předběžného dotazu a server ho čte jako JSON
  function posli(data) {
    if (vypnuto()) return;
    data.cesta = location.pathname;
    var telo = JSON.stringify(data);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(ADRESA, telo)) return;
    } catch (e) { /* zkusí fetch */ }
    try {
      fetch(ADRESA, { method: "POST", body: telo, headers: { "Content-Type": "text/plain;charset=UTF-8" }, keepalive: true, credentials: "omit" }).catch(function () {});
    } catch (e) { /* měření nesmí rozbít stránku */ }
  }

  function mistoPrvku(el) {
    var vlastni = el.closest("[data-mereni-misto]");
    if (vlastni) return kratce(vlastni.getAttribute("data-mereni-misto"), 40);
    if (el.closest("header")) return "Hlavička";
    if (el.closest("footer")) return "Patička";
    if (el.closest(".drawer")) return "Mobilní menu";
    if (el.closest("nav")) return "Menu";
    var sekce = el.closest("section");
    if (sekce) {
      if (sekce.id) return kratce(sekce.id, 40);
      var nadpis = sekce.querySelector("h1, h2");
      if (nadpis) return kratce(nadpis.textContent, 40);
    }
    return "Obsah";
  }

  function popisekPrvku(el) {
    return kratce(el.getAttribute("data-mereni") || el.getAttribute("aria-label") || el.textContent || el.getAttribute("title"), 80);
  }

  function akceOdkazu(a) {
    var href = a.getAttribute("href") || "";
    if (/^tel:/i.test(href)) return "Telefon";
    if (/^mailto:/i.test(href)) return "E-mail";
    var u;
    try { u = new URL(a.href, location.href); } catch (e) { return "Odkaz"; }
    if (!/^https?:$/.test(u.protocol)) return "Odkaz";
    if (WHATSAPP.test(u.hostname)) return "WhatsApp";
    if (INSTAGRAM.test(u.hostname)) return "Instagram";
    return u.host === location.host ? "Odkaz" : "Odkaz ven";
  }

  function typFormulare(f) {
    // getAttribute, protože form.name může být pole formuláře s name="name"
    return kratce(f.getAttribute("data-form") || f.getAttribute("name") || f.getAttribute("id") || "formular", 60);
  }

  function zobrazeni() {
    var p = new URLSearchParams(location.search);
    posli({
      typ: "zobrazeni",
      ref: kratce(document.referrer, 300),
      utmSource: kratce(p.get("utm_source"), 40),
      utmCampaign: kratce(p.get("utm_campaign"), 60)
    });
  }

  function klik(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest("a[href], button, [data-mereni]");
    if (!el || el.closest("[data-nemerit]")) return;
    var odkaz = el instanceof HTMLAnchorElement;
    posli({ typ: "klik", akce: odkaz ? akceOdkazu(el) : "Tlačítko", popisek: popisekPrvku(el), cil: odkaz ? kratce(el.href, 200) : "", misto: mistoPrvku(el) });
  }

  // Poptávka se počítá, až web ukáže poděkování (.form-success.show). Neplatný formulář ani chyba odeslání se nepočítá.
  var sledovane = new WeakSet();
  function odeslani(e) {
    var f = e.target;
    if (!(f instanceof HTMLFormElement) || f.closest("[data-nemerit]")) return;
    var udalost = { typ: "formular", akce: "Formulář", popisek: typFormulare(f), misto: mistoPrvku(f) };
    var dekujeme = f.parentElement && f.parentElement.querySelector(".form-success");
    if (!dekujeme) {
      if (f.checkValidity()) posli(udalost);
      return;
    }
    if (sledovane.has(f)) return;
    sledovane.add(f);
    var hlidac = new MutationObserver(function () {
      if (!dekujeme.classList.contains("show")) return;
      konec();
      posli(udalost);
    });
    var limit = setTimeout(konec, 120000);
    function konec() {
      clearTimeout(limit);
      hlidac.disconnect();
      sledovane.delete(f);
    }
    hlidac.observe(dekujeme, { attributes: true, attributeFilter: ["class"] });
  }

  // Tlačítko Nepočítat tento prohlížeč na stránce Ochrana osobních údajů
  function volba() {
    var bloky = document.querySelectorAll("[data-mereni-volba]");
    Array.prototype.forEach.call(bloky, function (blok) {
      var stav = blok.querySelector("[data-mereni-stav]");
      var tlacitko = blok.querySelector("[data-mereni-prepinac]");
      if (!stav || !tlacitko) return;
      function vykresli() {
        var v = vypnuto();
        stav.textContent = v ? T.nepocita : T.pocita;
        tlacitko.textContent = v ? T.zapnout : T.vypnout;
      }
      tlacitko.addEventListener("click", function () {
        try {
          if (vypnuto()) localStorage.removeItem(KLIC);
          else localStorage.setItem(KLIC, "1");
        } catch (e) { /* prohlížeč úložiště nedovolí */ }
        vykresli();
      });
      vykresli();
      blok.hidden = false;
    });
  }

  function start() {
    volba();
    if (document.prerendering) document.addEventListener("prerenderingchange", zobrazeni, { once: true });
    else zobrazeni();
    document.addEventListener("click", klik, { capture: true, passive: true });
    document.addEventListener("submit", odeslani, true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
