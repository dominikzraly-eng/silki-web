/* =================================================================
   Silki: interakce webu
   Web funguje i bez JS. Jazyk stránky určuje <html lang> (cs, de, en),
   české stránky leží v kořeni, německé v /de/, anglické v /en/.
   ================================================================= */
(function () {
  "use strict";
  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Server už do stránky vložil obsah z administrace (worker/predvykresleni.mjs), data se znovu nenačítají
  var vykresleno = root.hasAttribute("data-vykresleno");

  /* ---------- 1. Jazyk a texty generované skriptem ---------- */
  var LANG = (root.getAttribute("lang") || "cs").slice(0, 2);
  if (LANG !== "de" && LANG !== "en") LANG = "cs";
  var TEXTS = {
    cs: {
      sold: "Prodáno", inStock: "Skladem", shade: "Odstín", length: "Délka", weight: "Gramáž",
      perGram: "Cena / gram", total: "Celková cena", detail: "Detail", catalog: "Sortiment",
      pieces: function (n) { return n === 1 ? "kus" : (n >= 2 && n <= 4 ? "kusy" : "kusů"); },
      copied: "Odkaz zkopírován", hairAlt: "Vlasy",
      sendFail: "Odeslání se nezdařilo. Napište nám prosím na WhatsApp.",
      sent: "Odesláno. Brzy se vám ozveme.",
      fallbackLead: "<strong>Odeslání se nezdařilo.</strong> Napište nám prosím přímo, ozveme se obratem.",
      galleryFail: "Galerii se nepodařilo načíst.",
      catalogFail: "Sortiment se nepodařilo načíst. Zkuste stránku obnovit.",
      pieceMsg: function (k) { return "Mám zájem o konkrétní kus: " + k + ". Prosím o více informací a dostupnost."; },
      courseOption: function (d) { return "Kurz prodlužování vlasů, " + d + ", Praha"; },
      courseWa: function (d) { return "Dobrý den, mám zájem o kurz prodlužování vlasů " + d + "."; },
      shades: { "Tmavé": "Tmavé", "Střední": "Střední", "Blond": "Blond" },
      productAlt: function (s, l) { return s + " culík panenských vlasů " + l + " cm"; },
      ldName: function (s, l, c) { return s + " vlasy " + l + " cm, " + c; },
      ldDesc: function (s, l, g) { return "Pravé evropské vlasy na prodlužování. Odstín " + s.toLowerCase() + ", délka " + l + " cm, gramáž " + g + " g."; },
      numLocale: "cs-CZ", currency: function (s) { return s + " Kč"; }, rateUnit: " Kč", rateUnitG: " Kč/g"
    },
    de: {
      sold: "Verkauft", inStock: "Vorrätig", shade: "Farbton", length: "Länge", weight: "Gewicht",
      perGram: "Preis / Gramm", total: "Gesamtpreis", detail: "Details", catalog: "Sortiment",
      pieces: function (n) { return n === 1 ? "Stück" : "Stück"; },
      copied: "Link kopiert", hairAlt: "Haare",
      sendFail: "Senden fehlgeschlagen. Bitte schreiben Sie uns auf WhatsApp.",
      sent: "Gesendet. Wir melden uns in Kürze.",
      fallbackLead: "<strong>Senden fehlgeschlagen.</strong> Bitte schreiben Sie uns direkt, wir antworten umgehend.",
      galleryFail: "Die Galerie konnte nicht geladen werden.",
      catalogFail: "Das Sortiment konnte nicht geladen werden. Bitte laden Sie die Seite neu.",
      pieceMsg: function (k) { return "Ich interessiere mich für das Stück " + k + ". Bitte um weitere Informationen und Verfügbarkeit."; },
      courseOption: function (d) { return "Kurs Haarverlängerung, " + d + ", Prag"; },
      courseWa: function (d) { return "Guten Tag, ich interessiere mich für den Kurs Haarverlängerung am " + d + "."; },
      shades: { "Tmavé": "Dunkel", "Střední": "Mittel", "Blond": "Blond" },
      productAlt: function (s, l) { return "Zopf aus Virgin-Echthaar, " + s.toLowerCase() + ", " + l + " cm"; },
      ldName: function (s, l, c) { return "Echthaar " + s.toLowerCase() + " " + l + " cm, " + c; },
      ldDesc: function (s, l, g) { return "Europäisches Echthaar für Haarverlängerungen. Farbton " + s.toLowerCase() + ", Länge " + l + " cm, Gewicht " + g + " g."; },
      numLocale: "de-DE", currency: function (s) { return s + " CZK"; }, rateUnit: " CZK", rateUnitG: " CZK/g"
    },
    en: {
      sold: "Sold", inStock: "In stock", shade: "Shade", length: "Length", weight: "Weight",
      perGram: "Price / gram", total: "Total price", detail: "Details", catalog: "Shop",
      pieces: function (n) { return n === 1 ? "piece" : "pieces"; },
      copied: "Link copied", hairAlt: "Hair",
      sendFail: "Sending failed. Please message us on WhatsApp.",
      sent: "Sent. We will be in touch soon.",
      fallbackLead: "<strong>Sending failed.</strong> Please contact us directly, we reply quickly.",
      galleryFail: "The gallery could not be loaded.",
      catalogFail: "The catalogue could not be loaded. Please refresh the page.",
      pieceMsg: function (k) { return "I am interested in piece " + k + ". Please send me more details and availability."; },
      courseOption: function (d) { return "Hair extension course, " + d + ", Prague"; },
      courseWa: function (d) { return "Hello, I am interested in the hair extension course on " + d + "."; },
      shades: { "Tmavé": "Dark", "Střední": "Medium", "Blond": "Blonde" },
      productAlt: function (s, l) { return s + " virgin hair ponytail, " + l + " cm"; },
      ldName: function (s, l, c) { return s + " hair " + l + " cm, " + c; },
      ldDesc: function (s, l, g) { return "European human hair for extensions. Shade " + s.toLowerCase() + ", length " + l + " cm, weight " + g + " g."; },
      numLocale: "en-GB", currency: function (s) { return "CZK " + s; }, rateUnit: " CZK", rateUnitG: " CZK/g"
    }
  };
  var T = TEXTS[LANG];
  function shadeName(s) { return T.shades[s] || s || ""; }
  function cislo(n) { return Number(n).toLocaleString(T.numLocale); }
  // Data i fotky leží v kořeni webu, i když stránka běží v /de/ nebo /en/
  function abs(u) { u = String(u || ""); return /^(https?:|\/|data:|blob:)/.test(u) ? u : "/" + u; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- 2. Header shrink on scroll ---------- */
  var header = document.querySelector(".site-header");
  function onScroll() {
    if (!header) return;
    if (window.scrollY > 24) header.classList.add("scrolled");
    else header.classList.remove("scrolled");
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- 2b. Spodní lišta na mobilu ----------
     Ukáže se po prvním posunu stránky a schová se, když je na obrazovce formulář nebo patička. */
  (function () {
    var lista = document.querySelector("[data-cta-lista]");
    if (!lista) return;
    var cile = Array.prototype.slice.call(document.querySelectorAll("form[data-booking], .site-footer"));
    var vidno = [];
    function prepni() {
      var zakryva = vidno.some(function (v) { return v; });
      lista.classList.toggle("skryta", window.scrollY < 280 || zakryva);
    }
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { vidno[cile.indexOf(en.target)] = en.isIntersecting; });
        prepni();
      });
      cile.forEach(function (c) { io.observe(c); });
    }
    prepni();
    window.addEventListener("scroll", prepni, { passive: true });
  })();

  /* ---------- 3. Mobile drawer ---------- */
  var burger = document.querySelector(".burger");
  var drawer = document.querySelector(".drawer");
  function openMenu() {
    document.body.classList.add("menu-open");
    if (burger) burger.setAttribute("aria-expanded", "true");
    var first = drawer && drawer.querySelector(".drawer-panel a, .drawer-panel button");
    if (first) setTimeout(function () { first.focus(); }, 50);
  }
  function closeMenu() {
    var wasOpen = document.body.classList.contains("menu-open");
    document.body.classList.remove("menu-open");
    if (burger) burger.setAttribute("aria-expanded", "false");
    if (wasOpen && burger && drawer && drawer.contains(document.activeElement)) burger.focus();
  }
  // Tab v otevřeném menu zůstává v panelu
  if (drawer) drawer.addEventListener("keydown", function (e) {
    if (e.key !== "Tab" || !document.body.classList.contains("menu-open")) return;
    var items = drawer.querySelectorAll(".drawer-panel a, .drawer-panel button");
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  if (burger) burger.addEventListener("click", function () {
    document.body.classList.contains("menu-open") ? closeMenu() : openMenu();
  });
  if (drawer) {
    drawer.addEventListener("click", function (e) {
      if (e.target.closest(".drawer-scrim") || e.target.closest(".drawer-link") || e.target.closest("[data-close-menu]")) closeMenu();
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeMenu();
  });

  /* ---------- 4. Scroll reveal ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    reveals.forEach(function (el) { el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add("in");
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 5. Before / After sliders ---------- */
  document.querySelectorAll(".ba").forEach(function (ba) {
    var afterWrap = ba.querySelector(".after-wrap");
    var handle = ba.querySelector(".handle");
    var range = ba.querySelector('input[type="range"]');
    function apply(v) {
      var p = Math.max(0, Math.min(100, v));
      // Reveal the "after" image to the right of the handle
      if (afterWrap) afterWrap.style.clipPath = "inset(0 0 0 " + p + "%)";
      if (handle) handle.style.left = p + "%";
    }
    if (range) {
      apply(range.value);
      range.addEventListener("input", function () { apply(range.value); });
    }
  });

  /* ---------- 6. Gallery filters ---------- */
  var filterBar = document.querySelector(".filters");
  if (filterBar) {
    var shots = document.querySelectorAll(".masonry .shot");
    filterBar.addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      filterBar.querySelectorAll(".chip").forEach(function (c) { c.setAttribute("aria-pressed", "false"); });
      chip.setAttribute("aria-pressed", "true");
      var f = chip.getAttribute("data-filter");
      shots.forEach(function (s) {
        var show = f === "all" || s.getAttribute("data-cat") === f;
        s.style.display = show ? "" : "none";
      });
    });
  }

  /* ---------- 7. Toast helper ---------- */
  var toast = document.querySelector(".toast");
  var toastTimer;
  function showToast(msg) {
    if (!toast) return;
    var span = toast.querySelector("[data-toast-text]");
    if (span && msg) span.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("show"); }, 4000);
  }

  /* ---------- 8. Booking / contact form ---------- */
  /* Verejny klic Web3Forms - urceny primo do klientskeho kodu (viz web3forms.com/docs). */
  var WEB3FORMS_KEY = "51ca21f5-d179-431f-a358-128b091d3054";
  /* Verejny klic Cloudflare Turnstile (widget silkihair.cz). Overeni bezi nenapadne, ctverecek
     se ukaze jen podezrelym navstevam. Bez overeni poptavka dorazi taky, jen bez potvrzeni e-mailem. */
  var TURNSTILE_KEY = "0x4AAAAAAGoO7CQIFsxdELQo";
  var FORM_SUBJECTS = {
    "poptavka": "Nová poptávka z webu silkihair.cz",
    "poptavka-kurz": "Přihláška na kurz z webu silkihair.cz",
    "registrace-kadernice": "Registrace kadeřnice z webu silkihair.cz"
  };
  // E-maily čte tým česky; u německé a anglické poptávky je jazyk v předmětu
  var LANG_TAG = LANG === "cs" ? "" : "[" + LANG.toUpperCase() + "] ";
  /* Aby e-mail nechodil s anglickymi nazvy poli. */
  var FIELD_LABELS = {
    name: "Jméno", salon: "Salon", phone: "Telefon", email: "E-mail",
    shade: "Odstín", length: "Délka", course: "Kurz", experience: "Zkušenosti",
    city: "Město", ico: "IČO", interest: "Zájem", message: "Zpráva", zdroj: "Odkud o nás ví", jazyk: "Jazyk webu"
  };
  var form = document.querySelector("form[data-booking]");
  if (form) {
    var tsWidget = null;
    var tsSpusteno = false;
    function spustTurnstile() {
      if (tsSpusteno) return;
      tsSpusteno = true;
      var misto = document.createElement("div");
      misto.className = "form-turnstile";
      var tlacitko = form.querySelector('[type="submit"]');
      form.insertBefore(misto, tlacitko);
      window.silkiTurnstile = function () {
        try {
          tsWidget = window.turnstile.render(misto, {
            sitekey: TURNSTILE_KEY,
            appearance: "interaction-only",
            "response-field": false,
            /* Chybu (sit, blokovani) Turnstile zkusi znovu sam; poptavka projde i bez nej */
            "error-callback": function () { return true; },
            language: LANG,
            action: (form.getAttribute("name") || "form").replace(/[^a-z0-9_-]/gi, "").slice(0, 32)
          });
        } catch (e) { tsWidget = null; }
      };
      var s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=silkiTurnstile";
      s.async = true;
      document.head.appendChild(s);
    }
    /* Turnstile se nacte az pri praci s formularem, ne hned s celou strankou */
    form.addEventListener("focusin", spustTurnstile);
    form.addEventListener("pointerdown", spustTurnstile);
    function tokenTurnstile() {
      return new Promise(function (hotovo) {
        var zacatek = Date.now();
        (function zkus() {
          var t = "";
          try { if (window.turnstile && tsWidget !== null) t = window.turnstile.getResponse(tsWidget) || ""; } catch (e) { t = ""; }
          if (t || !tsSpusteno || Date.now() - zacatek > 4000) return hotovo(t);
          setTimeout(zkus, 200);
        })();
      });
    }
    var fields = form.querySelectorAll("input[required], select[required], textarea[required]");
    function validateField(el) {
      var wrap = el.closest(".field");
      var ok = el.checkValidity();
      if (wrap) wrap.classList.toggle("invalid", !ok);
      return ok;
    }
    fields.forEach(function (el) {
      el.addEventListener("blur", function () { validateField(el); });
      el.addEventListener("input", function () {
        var wrap = el.closest(".field");
        if (wrap && wrap.classList.contains("invalid")) validateField(el);
      });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var firstInvalid = null;
      fields.forEach(function (el) {
        var ok = validateField(el);
        if (!ok && !firstInvalid) firstInvalid = el;
      });
      if (firstInvalid) {
        firstInvalid.focus();
        firstInvalid.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
        return;
      }
      // Odesila se dvema cestami zaroven: Web3Forms doruci poptavku rovnou na
      // e-mail a interni CRM ji zaradi do Poptavek z webu (zaroven archiv).
      // Staci, kdyz projde jedna z nich.
      var submitBtn = form.querySelector('[type="submit"]');
      var loadingLabel = submitBtn ? (submitBtn.getAttribute("data-loading") || submitBtn.getAttribute("data-loading-cs")) : null;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.dataset.orig = submitBtn.innerHTML;
        submitBtn.textContent = loadingLabel || "…";
      }
      function resetBtn() { if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = submitBtn.dataset.orig; } }

      var fd = new FormData(form);
      // Honeypot: bot vyplnil skryte pole - tvarime se, ze je odeslano, a nic neposilame.
      if (String(fd.get("bot-field") || "").trim()) { resetBtn(); return; }

      var formName = form.getAttribute("name") || "silki-form";

      /* 1) Web3Forms - doruceni na e-mail, s citelnymi ceskymi popisky poli */
      var payload = {
        access_key: WEB3FORMS_KEY,
        subject: LANG_TAG + (String(fd.get("subject") || "") || FORM_SUBJECTS[formName] || "Zpráva z webu silkihair.cz"),
        from_name: "silkihair.cz"
      };
      if (LANG !== "cs") fd.set("jazyk", LANG.toUpperCase());
      var replyTo = String(fd.get("email") || "").trim();
      if (replyTo) payload.replyto = replyTo;
      fd.forEach(function (v, k) {
        if (k === "form-name" || k === "bot-field" || k === "subject") return;
        var val = String(v || "").trim();
        if (val) payload[FIELD_LABELS[k] || k] = val;
      });
      var toMail = fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.success) throw new Error("Web3Forms: " + ((j && j.message) || "neznama chyba"));
        return "mail";
      });

      /* 2) Interní CRM - poptávka se objeví v evidenci (Poptávky z webu) */
      var crmPole = {};
      fd.forEach(function (v, k) { if (k !== "form-name") crmPole[k] = String(v || ""); });
      var toCrm = tokenTurnstile().then(function (token) {
        var telo = { form: formName, fields: crmPole };
        if (token) telo.turnstile = token;
        return fetch("/api/crm/lead", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(telo)
        });
      }).then(function (r) {
        if (!r.ok) throw new Error("CRM HTTP " + r.status);
        return "crm";
      });

      Promise.all([
        toMail.catch(function (e) { return e; }),
        toCrm.catch(function (e) { return e; })
      ]).then(function (res) {
        resetBtn();
        if (res.indexOf("crm") === -1 && window.turnstile && tsWidget !== null) {
          try { window.turnstile.reset(tsWidget); } catch (e) { /* nic */ }
        }
        if (res.indexOf("mail") === -1 && res.indexOf("crm") === -1) {
          showToast(T.sendFail);
          showDirectContact(form);
          return;
        }
        var success = form.parentElement.querySelector(".form-success");
        if (success) {
          form.style.display = "none";
          success.classList.add("show");
          success.setAttribute("tabindex", "-1");
          success.focus();
        }
        showToast(T.sent);
      });
    });
  }

  /* Kdyz odeslani selze, nestaci mizici toast - nabidnout primy kontakt primo
     ve formulari, aby poptavka neskoncila v nicem. */
  function showDirectContact(form) {
    if (form.querySelector(".form-fallback")) return;
    var wrap = document.createElement("div");
    wrap.className = "form-fallback";
    wrap.setAttribute("role", "alert");
    wrap.style.cssText = "margin:var(--sp-5) 0;padding:var(--sp-5);border-radius:var(--radius);" +
      "border:1px solid rgba(176,141,87,.45);background:rgba(176,141,87,.10)";
    var tel = (document.querySelector('[data-site="telefon_zobrazit"]') || {}).textContent || "";
    wrap.innerHTML =
      '<p style="font-size:.95rem">' + T.fallbackLead + '</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:var(--sp-3);margin-top:var(--sp-4)">' +
        '<a class="btn btn-gold" target="_blank" rel="noopener" href="https://wa.me/420608784440">WhatsApp' +
        (tel ? " " + esc(tel) : "") + '</a>' +
        '<a class="btn btn-outline" href="mailto:tereza.celedova@gmail.com">tereza.celedova@gmail.com</a>' +
      '</div>';
    var btn = form.querySelector('[type="submit"]');
    if (btn && btn.parentNode) btn.parentNode.insertBefore(wrap, btn);
    else form.appendChild(wrap);
    wrap.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
  }

  /* ---------- 9. Price formatting (Kč) ---------- */
  function fmtCZK(n) {
    return T.currency(new Intl.NumberFormat(T.numLocale).format(Math.round(n)));
  }
  // Orientační částka v eurech (jen DE a EN). Kurz ČNB dodává server v <html data-eur-kurz>,
  // v prohlížeči se nic nestahuje. Formát je stejný jako ve worker/kurz-eur.mjs, měnit obojí.
  var EUR_KURZ = parseFloat(root.getAttribute("data-eur-kurz"));
  if (LANG === "cs" || !(EUR_KURZ > 0)) EUR_KURZ = 0;
  var EUR_CELE = EUR_KURZ ? new Intl.NumberFormat(T.numLocale, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }) : null;
  var EUR_DESETINY = EUR_KURZ ? new Intl.NumberFormat(T.numLocale, { style: "currency", currency: "EUR", minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null;
  function eurCele(czk) { return EUR_KURZ ? "\u2248\u00a0" + EUR_CELE.format(Math.round(czk / EUR_KURZ)) : ""; }
  function eurDesetiny(czk) { return EUR_KURZ ? "\u2248\u00a0" + EUR_DESETINY.format(czk / EUR_KURZ) : ""; }
  // Cena v Kč do prvku a pod ní menším písmem eura (bez kurzu jen Kč)
  function setCena(el, czkText, eurTxt) {
    el.textContent = czkText;
    if (!eurTxt) return;
    var s = document.createElement("span");
    s.className = "eur";
    s.textContent = eurTxt;
    el.appendChild(s);
  }
  // Compute total = grams × rate for every element carrying both (static usages)
  function computeTotals(scope) {
    (scope || document).querySelectorAll("[data-grams][data-rate]").forEach(function (el) {
      var grams = parseFloat(el.getAttribute("data-grams"));
      var rate = parseFloat(el.getAttribute("data-rate"));
      if (isNaN(grams) || isNaN(rate)) return;
      var total = grams * rate;
      var totalEl = el.querySelector("[data-total]");
      if (totalEl) setCena(totalEl, fmtCZK(total), eurCele(total));
      el.setAttribute("data-total-value", total);
    });
  }
  computeTotals();

  /* ---------- 9b. Site-wide data (data/site.json) ----------
     Powers phone/e-mail/instagram/location text so a single edit
     (via the admin CMS or by hand) updates every page that uses it.
     Elements opt in with data-site="key" (text) or data-site-href="key" (link). */
  (function () {
    var textEls = document.querySelectorAll("[data-site]");
    var hrefEls = document.querySelectorAll("[data-site-href]");
    if (vykresleno || (!textEls.length && !hrefEls.length)) return;
    fetch("/data/site.json")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (site) {
        if (!site) return;
        var hrefFor = {
          wa_link: "https://wa.me/" + site.telefon_whatsapp,
          mailto_link: "mailto:" + site.email,
          instagram_link: site.instagram_url
        };
        textEls.forEach(function (el) {
          var key = el.getAttribute("data-site");
          // Lokalita je v datech česky, na DE/EN stránkách zůstává přeložený text z HTML
          if (LANG !== "cs" && /^lokalita/.test(key)) return;
          if (site[key] != null) el.textContent = site[key];
        });
        hrefEls.forEach(function (el) {
          var key = el.getAttribute("data-site-href");
          if (hrefFor[key]) el.setAttribute("href", hrefFor[key]);
        });
      })
      .catch(function () { /* keep static fallback text already in the HTML */ });
  })();

  /* ---------- 9b2. Termín kurzu (data/kurz.json) ----------
     V adminu se mění jedno datum. Když je dnes nebo v budoucnu, ukáže se karta
     s termínem ([data-kurz-stav="termin"]) a datum se doplní do karty, zprávy
     pro WhatsApp a volby ve formuláři. Jinak zůstane blok „Další termín brzy“
     ([data-kurz-stav="brzy"]), který je v HTML výchozí. */
  (function () {
    var els = document.querySelectorAll("[data-kurz]");
    var stavy = document.querySelectorAll("[data-kurz-stav]");
    var ceny = document.querySelectorAll("[data-kurz-cena]");
    if (vykresleno || (!els.length && !stavy.length && !ceny.length)) return;
    fetch("/data/kurz.json")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (kurz) {
        if (kurz) ceny.forEach(function (el) {
          var n = kurz[el.getAttribute("data-kurz-cena")];
          if (typeof n === "number" && n > 0) el.textContent = cislo(n);
        });
        // Cena v JSON-LD kurzu pro vyhledávače stejná jako na stránce
        if (kurz && typeof kurz.cena === "number" && kurz.cena > 0) {
          document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
            if (s.textContent.indexOf('"Offer"') === -1) return;
            try {
              var ld = JSON.parse(s.textContent);
              if (ld && ld.offers && ld.offers["@type"] === "Offer") {
                ld.offers.price = String(kurz.cena);
                s.textContent = JSON.stringify(ld);
              }
            } catch (e) { /* nechat původní */ }
          });
        }
        var m = kurz && /^(\d{4})-(\d{2})-(\d{2})/.exec(kurz.datum || "");
        if (!m) return;
        var dnes = new Date(); dnes.setHours(0, 0, 0, 0);
        if (new Date(+m[1], +m[2] - 1, +m[3]) < dnes) return;
        var MESICE_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        var den = LANG === "en" ? (+m[3] + " " + MESICE_EN[+m[2] - 1]) : (+m[3] + ". " + +m[2] + ".");
        var full = den + " " + m[1];
        var nbsp = function (s) { return s.replace(/ /g, "\u00a0"); };
        stavy.forEach(function (el) { el.hidden = el.getAttribute("data-kurz-stav") !== "termin"; });
        els.forEach(function (el) {
          var kind = el.getAttribute("data-kurz");
          if (kind === "den") el.textContent = nbsp(den);
          else if (kind === "rok") el.textContent = m[1];
          else if (kind === "volba") el.textContent = T.courseOption(nbsp(full));
          else if (kind === "wa") {
            var href = el.getAttribute("href").split("?")[0];
            el.setAttribute("href", href + "?text=" + encodeURIComponent(T.courseWa(full)));
          }
        });
      })
      .catch(function () { /* zůstane výchozí stav z HTML */ });
  })();

  /* ---------- 9b3. Ceník (data/cenik.json) ----------
     Ceny práce ([data-cena-prace]) a řádky tabulky cen za gram ([data-cenik-radky])
     se mění v adminu. Čísla v HTML zůstávají jako záloha bez JS. */
  (function () {
    var prace = document.querySelectorAll("[data-cena-prace]");
    var tbody = document.querySelector("[data-cenik-radky]");
    if (vykresleno || (!prace.length && !tbody)) return;
    fetch("/data/cenik.json")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cenik) {
        if (!cenik) return;
        prace.forEach(function (el) {
          var n = cenik.prace && cenik.prace[el.getAttribute("data-cena-prace")];
          if (typeof n === "number") el.textContent = cislo(n);
        });
        if (!tbody || !Array.isArray(cenik.radky) || !cenik.radky.length) return;
        var frag = document.createDocumentFragment();
        cenik.radky.forEach(function (r) {
          var tr = document.createElement("tr");
          [String(r.delka || "").replace(/ ?- ?/, "–"), cislo(r.tmave), cislo(r.stredni), cislo(r.blond)].forEach(function (t) {
            var td = document.createElement("td");
            td.textContent = t;
            tr.appendChild(td);
          });
          frag.appendChild(tr);
        });
        tbody.replaceChildren(frag);
      })
      .catch(function () { /* zůstane ceník z HTML */ });
  })();

  /* ---------- 9c. Named page images (data/images.json) ----------
     Each <img data-img-key="slot_name"> gets its src/alt from one shared
     file, so swapping a photo in the admin updates it without touching
     any HTML. The markup's own src/alt stays as the no-JS fallback. */
  (function () {
    var imgEls = document.querySelectorAll("[data-img-key]");
    if (vykresleno || !imgEls.length) return;
    fetch("/data/images.json")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (images) {
        if (!images) return;
        imgEls.forEach(function (el) {
          var entry = images[el.getAttribute("data-img-key")];
          if (!entry) return;
          el.src = abs(entry.src);
          if (entry.alt && LANG === "cs") el.alt = entry.alt;
        });
      })
      .catch(function () { /* keep static fallback image already in the HTML */ });
  })();

  /* ---------- 9d. Open-ended gallery (data/galerie.json) ----------
     Unlike the named slots above, the gallery is a list the owner adds
     to/removes from over time, so it's modelled and rendered like the
     product catalog rather than as fixed named images. */
  (function () {
    var galleryEl = document.querySelector("[data-gallery]");
    if (!galleryEl || vykresleno) return;
    fetch("/data/galerie.json")
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var polozky = (data && data.polozky) || [];
        galleryEl.innerHTML = polozky.map(function (p) {
          var alt = LANG === "cs" ? (p.alt || "") : (LANG === "de" ? "Haarverlängerung mit Silki Echthaar" : "Hair extensions with Silki human hair");
          return '<figure class="shot reveal"><img src="' + esc(abs(p.src)) + '" alt="' + esc(alt) + '" loading="lazy"></figure>';
        }).join("");
        if (!reduceMotion && "IntersectionObserver" in window) {
          var io3 = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io3.unobserve(en.target); } });
          }, { threshold: 0.1, rootMargin: "0px 0px -8% 0px" });
          galleryEl.querySelectorAll(".reveal").forEach(function (el) { io3.observe(el); });
        } else {
          galleryEl.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); });
        }
      })
      .catch(function () {
        galleryEl.innerHTML = '<p class="form-note">' + T.galleryFail + '</p>';
      });
  })();

  /* ---------- 10. Product catalog (data/products.json) ----------
     Renders both the full catalog grid (sortiment.html) and the
     homepage's featured picks from one shared data source, so adding
     a piece in the admin shows up everywhere automatically. */
  var catalogEl = document.querySelector("[data-catalog]");
  var featuredEl = document.querySelector("[data-featured]");
  if (vykresleno) {
    if (catalogEl) initCatalogFilters(catalogEl);
  } else if (catalogEl || featuredEl) {
    fetch("/data/products.json")
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var produkty = (data && data.produkty) || [];
        if (catalogEl) renderCatalog(catalogEl, produkty);
        if (featuredEl) renderFeatured(featuredEl, produkty);
      })
      .catch(function () {
        if (catalogEl) catalogEl.innerHTML = '<p class="form-note">' + T.catalogFail + '</p>';
      });
  }

  function svgIcon(path) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
  }
  var ARROW = "M5 12h14M13 6l6 6-6 6";

  function productAlt(p) {
    return LANG === "cs" && p.foto_alt ? p.foto_alt : T.productAlt(shadeName(p.odstin), p.delka_label);
  }

  function renderCatalog(container, produkty) {
    container.innerHTML = produkty.map(function (p) {
      var sold = p.stav === "sold";
      var shade = shadeName(p.odstin);
      return (
        '<button type="button" class="product' + (sold ? " sold" : "") + '" data-status="' + esc(p.stav) + '" data-num="' + esc(p.cislo) + '" data-shade="' + esc(p.odstin) + '" data-shade-label="' + esc(shade) + '" data-length="' + esc(p.delka_cm) + '" data-length-label="' + esc(p.delka_label) + '" data-grams="' + esc(p.gramaz) + '" data-rate="' + esc(p.cena_g) + '" data-img="' + esc(abs(p.foto)) + '">' +
          '<div class="media"><img src="' + esc(abs(p.foto)) + '" width="600" height="750" alt="' + esc(productAlt(p)) + '" loading="lazy"><span class="num">' + esc(p.cislo) + '</span><span class="status ' + (sold ? "out" : "in") + '">' + (sold ? T.sold : T.inStock) + '</span></div>' +
          '<div class="body"><h3>' + esc(shade) + ' · ' + esc(p.delka_label) + ' cm</h3>' +
            '<div class="specs"><div class="row"><span>' + T.shade + '</span><span>' + esc(shade) + '</span></div><div class="row"><span>' + T.length + '</span><span>' + esc(p.delka_label) + ' cm</span></div><div class="row"><span>' + T.weight + '</span><span>' + esc(p.gramaz) + ' g</span></div><div class="row"><span>' + T.perGram + '</span><span>' + esc(p.cena_g) + T.rateUnit + '</span></div></div>' +
            '<div class="price"><div><div class="rate">' + T.total + '</div><div class="total" data-total></div></div><span class="view-hint">' + T.detail + ' ' + svgIcon(ARROW) + '</span></div>' +
          '</div>' +
        '</button>'
      );
    }).join("");
    computeTotals(container);
    initCatalogFilters(container);
    injectProductLd(produkty);
  }

  /* Structured data (schema.org Product) generated from the live catalog —
     lets Google show pieces with price/availability in search results. */
  function injectProductLd(produkty) {
    var inStock = produkty.filter(function (p) { return p.stav === "in"; });
    if (!inStock.length) return;
    var origin = window.location.origin;
    var ld = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "itemListElement": inStock.map(function (p, i) {
        var img = /^https?:/.test(p.foto) ? p.foto : origin + abs(p.foto);
        var shade = shadeName(p.odstin);
        return {
          "@type": "ListItem",
          "position": i + 1,
          "item": {
            "@type": "Product",
            "name": T.ldName(shade, p.delka_label, p.cislo),
            "image": img,
            "description": T.ldDesc(shade, p.delka_label, p.gramaz),
            "offers": {
              "@type": "Offer",
              "priceCurrency": "CZK",
              "price": String(p.gramaz * p.cena_g),
              "availability": "https://schema.org/InStock",
              "url": origin + (LANG === "cs" ? "" : "/" + LANG) + "/sortiment.html"
            }
          }
        };
      })
    };
    var s = document.createElement("script");
    s.type = "application/ld+json";
    s.textContent = JSON.stringify(ld);
    document.head.appendChild(s);
  }

  function renderFeatured(container, produkty) {
    var picks = produkty.filter(function (p) { return p.vyber_domu && p.stav === "in"; }).slice(0, 3);
    container.innerHTML = picks.map(function (p, i) {
      var shade = shadeName(p.odstin);
      return (
        '<a href="sortiment.html" class="product reveal" data-delay="' + i + '" data-grams="' + esc(p.gramaz) + '" data-rate="' + esc(p.cena_g) + '">' +
          '<div class="media"><img src="' + esc(abs(p.foto)) + '" width="600" height="750" alt="' + esc(productAlt(p)) + '" loading="lazy"><span class="num">' + esc(p.cislo) + '</span><span class="status in">' + T.inStock + '</span></div>' +
          '<div class="body"><h3>' + esc(shade) + ' · ' + esc(p.delka_label) + ' cm</h3>' +
            '<div class="specs"><div class="row"><span>' + T.weight + '</span><span>' + esc(p.gramaz) + ' g</span></div><div class="row"><span>' + T.perGram + '</span><span>' + esc(p.cena_g) + T.rateUnit + '</span></div></div>' +
            '<div class="price"><div><div class="rate">' + T.total + '</div><div class="total" data-total></div></div><span class="view-hint">' + T.catalog + ' ' + svgIcon(ARROW) + '</span></div>' +
          '</div>' +
        '</a>'
      );
    }).join("");
    computeTotals(container);
    if (!reduceMotion && "IntersectionObserver" in window) {
      var io2 = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io2.unobserve(en.target); } });
      }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
      container.querySelectorAll(".reveal").forEach(function (el) { io2.observe(el); });
    } else {
      container.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); });
    }
  }

  /* ---------- 10b. Catalog filters + sold toggle ---------- */
  function initCatalogFilters(container) {
    var fLength = document.getElementById("f-length");
    var fShade = document.getElementById("f-shade");
    var fWeight = document.getElementById("f-weight");
    var fSold = document.getElementById("f-sold");
    var countEl = document.querySelector("[data-catalog-count]");
    var emptyEl = document.querySelector(".catalog-empty");
    var shareBtn = document.querySelector("[data-share-filter]");

    function inLengthBand(val, band) {
      if (band === "all") return true;
      var lo = parseInt(val, 10);
      if (band === "30-45") return lo >= 30 && lo <= 45;
      if (band === "46-60") return lo >= 46 && lo <= 60;
      if (band === "61-75") return lo >= 61 && lo <= 75;
      if (band === "76-90") return lo >= 76;
      return true;
    }
    function inWeightBand(g, band) {
      if (band === "all") return true;
      if (band === "lt100") return g < 100;
      if (band === "100-120") return g >= 100 && g <= 120;
      if (band === "gt120") return g > 120;
      return true;
    }
    function syncUrl(lb, sb, wb, showSold) {
      var params = new URLSearchParams();
      if (lb && lb !== "all") params.set("delka", lb);
      if (sb && sb !== "all") params.set("odstin", sb);
      if (wb && wb !== "all") params.set("gramaz", wb);
      if (showSold) params.set("prodane", "1");
      var qs = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));
    }
    function applyFilters(writeUrl) {
      var lb = fLength ? fLength.value : "all";
      var sb = fShade ? fShade.value : "all";
      var wb = fWeight ? fWeight.value : "all";
      var showSold = fSold ? fSold.checked : false;
      var visible = 0;
      container.querySelectorAll(".product").forEach(function (p) {
        var sold = p.getAttribute("data-status") === "sold";
        var ok = true;
        if (sold && !showSold) ok = false;
        if (ok && !inLengthBand(p.getAttribute("data-length"), lb)) ok = false;
        if (ok && sb !== "all" && p.getAttribute("data-shade") !== sb) ok = false;
        if (ok && !inWeightBand(parseFloat(p.getAttribute("data-grams")), wb)) ok = false;
        p.style.display = ok ? "" : "none";
        if (ok) visible++;
      });
      if (countEl) countEl.innerHTML = "<strong>" + visible + "</strong> " + T.pieces(visible);
      if (emptyEl) emptyEl.classList.toggle("show", visible === 0);
      if (writeUrl !== false) syncUrl(lb, sb, wb, showSold);
    }
    function readUrl() {
      var q = new URLSearchParams(window.location.search);
      if (fLength && q.get("delka")) fLength.value = q.get("delka");
      if (fShade && q.get("odstin")) fShade.value = q.get("odstin");
      if (fWeight && q.get("gramaz")) fWeight.value = q.get("gramaz");
      if (fSold && q.get("prodane") === "1") fSold.checked = true;
    }
    [fLength, fShade, fWeight].forEach(function (s) { if (s) s.addEventListener("change", function () { applyFilters(true); }); });
    if (fSold) fSold.addEventListener("change", function () { applyFilters(true); });

    function legacyCopy(text) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        document.execCommand("copy"); document.body.removeChild(ta);
      } catch (e) {}
    }
    if (shareBtn) {
      shareBtn.addEventListener("click", function () {
        var url = window.location.href;
        var txt = shareBtn.querySelector("[data-share-text]");
        var puvodni = txt ? txt.textContent : "";
        function feedback() {
          shareBtn.classList.add("copied");
          if (txt) txt.textContent = T.copied;
          setTimeout(function () { shareBtn.classList.remove("copied"); if (txt) txt.textContent = puvodni; }, 2200);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(feedback, function () { legacyCopy(url); feedback(); });
        } else { legacyCopy(url); feedback(); }
      });
    }

    readUrl();
    applyFilters(false);
  }

  /* ---------- 11. Product detail modal (event delegation — works for
     dynamically rendered cards without re-binding listeners) ---------- */
  var modal = document.querySelector("[data-modal]");
  if (modal) {
    var lastFocused = null;
    function openModal(p) {
      lastFocused = document.activeElement;
      modal.querySelector("[data-m-img]").src = p.getAttribute("data-img") || "";
      modal.querySelector("[data-m-img]").alt = T.hairAlt + " " + (p.getAttribute("data-num") || "");
      modal.querySelector("[data-m-title]").textContent = p.getAttribute("data-num") || "";
      modal.querySelector("[data-m-shade]").textContent = p.getAttribute("data-shade-label") || "";
      modal.querySelector("[data-m-length]").textContent = (p.getAttribute("data-length-label") || "") + " cm";
      modal.querySelector("[data-m-grams]").textContent = p.getAttribute("data-grams") + " g";
      var mRate = parseFloat(p.getAttribute("data-rate"));
      setCena(modal.querySelector("[data-m-rate]"), p.getAttribute("data-rate") + T.rateUnitG, eurDesetiny(mRate));
      setCena(modal.querySelector("[data-m-total]"), fmtCZK(parseFloat(p.getAttribute("data-grams")) * mRate), eurCele(parseFloat(p.getAttribute("data-grams")) * mRate));
      var sold = p.getAttribute("data-status") === "sold";
      var statusEl = modal.querySelector("[data-m-status]");
      statusEl.textContent = sold ? T.sold : T.inStock;
      statusEl.className = "status-badge " + (sold ? "out" : "in");
      var cta = modal.querySelector("[data-m-cta]");
      cta.href = "kontakt.html?kus=" + encodeURIComponent(p.getAttribute("data-num") || "") + "#poptavka";
      cta.style.display = sold ? "none" : "";
      modal.querySelector("[data-m-soldnote]").style.display = sold ? "" : "none";
      document.body.classList.add("modal-open");
      var closeBtn = modal.querySelector(".modal-close");
      if (closeBtn) closeBtn.focus();
    }
    function closeModal() {
      document.body.classList.remove("modal-open");
      if (lastFocused && lastFocused.focus) lastFocused.focus();
    }
    document.addEventListener("click", function (e) {
      var p = e.target.closest(".product[data-num]");
      if (p && p.tagName === "BUTTON") { openModal(p); return; }
      if (e.target.closest("[data-modal-close]") || e.target.classList.contains("modal-scrim")) closeModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && document.body.classList.contains("modal-open")) closeModal();
    });
  }

  /* ---------- 12. Prefill inquiry from ?kus= ---------- */
  (function () {
    var params = new URLSearchParams(window.location.search);
    var kus = params.get("kus");
    if (!kus) return;
    var msg = document.querySelector('form[data-booking] textarea[name="message"]');
    if (msg && !msg.value) msg.value = T.pieceMsg(kus);
    var subj = document.querySelector('form[data-booking] [name="subject"]');
    if (subj) subj.value = "Poptávka kusu " + kus;
  })();

  /* ---------- 13. Footer year ---------- */
  document.querySelectorAll("[data-year]").forEach(function (yr) {
    yr.textContent = new Date().getFullYear();
  });
})();
