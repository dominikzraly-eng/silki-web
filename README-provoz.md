# Silki: provoz webu

> **Aktuální stav (9. 12. 2026):** web běží na Cloudflare Workeru (`wrangler.toml`, `worker/`), nasazuje se sám po každém commitu do `main` (Workers Builds). Návod níže o Netlify je historický, GitHub ani Decap už administrace nepoužívá.
>
> **Přihlášení** do administrace a CRM je e-mailem a heslem (`/prihlaseni`, stejný princip jako web MRC Service): účty a relace v D1 (`worker/ucty.mjs`, tabulky z `worker/migrace-0002-ucty.sql`), účty zakládá Admin na `/admin/ucty`, první účet `node tools/ucet.mjs --remote ...` (dočasné heslo do souboru mimo repo). Volitelně Turnstile: `TURNSTILE_SITE_KEY` do `[vars]` ve `wrangler.toml` a tajemství `TURNSTILE_SECRET_KEY`, bez nich se po 5 špatných pokusech přihlášení na 15 minut zastaví.
>
> **Úprava webu** (`/admin/`, `admin/web.js`, pravidla polí v `admin/web-schema.mjs`): přehled s upozorněním (proběhlý kurz, prázdný sklad), sortiment, ceník (ceny práce a tabulka Kč/g, `data/cenik.json`), kontakty, termín a ceny kurzu, fotky na místech, galerie a návštěvnost. Na mobilu jde přidat na plochu jako aplikace (`admin/sprava.webmanifest`). Ukládá se do D1 (`worker/obsah.mjs`, tabulky z `worker/migrace-0003-obsah-webu.sql`) a web to ukáže hned, bez nového nasazení. Web čte `/data/<sekce>.json` přes worker: sekce uložená v administraci jde z databáze, jinak soubor `data/*.json` z repa (ten je jen výchozí stav, po prvním uložení v administraci se jeho změny na webu neprojeví). Nové fotky jsou v D1 na `/foto/<id>.jpg`, původní zůstávají v `assets/img/uploads/`. Každá sekce má historii posledních 50 verzí s tlačítkem Vrátit.
>
> **Pořadí při prvním nasazení** (push do main nasazuje hned): 1. `npx wrangler d1 execute silki-crm --remote --file worker/migrace-0002-ucty.sql`, 2. totéž s `worker/migrace-0003-obsah-webu.sql` a `worker/migrace-0004-mereni.sql`, 3. `node tools/ucet.mjs --remote ...` pro první účty, 4. teprve potom push. Každá nová migrace jde na ostrou D1 vždy před push. Tajemství OAUTH_CLIENT_ID a OAUTH_CLIENT_SECRET jsou z Workeru smazaná (9. 12. 2026), GitHub OAuth App smaže majitel účtu na GitHubu.

> **Návštěvnost** (`worker/mereni.mjs`, `assets/js/mereni.js`, přehled `admin/navstevnost.js`): vlastní měření bez cookies podle webu MRC Service. Počítá jen silkihair.cz (náhledy na workers.dev ne), data 400 dní. Stránky `.html`, robots.txt, sitemap.xml a llms.txt jdou přes worker (`run_worker_first`) kvůli přehledu robotů. Statické výjimky, které se z administrace nemění: `llms.txt`.

> **E-maily** (`worker/posta.mjs`, šablony `worker/posta-sablony.mjs`): Cloudflare Email Service, odesílatel web@silkihair.cz (binding `POSTA`, odesílání pro doménu zapnuté přes `npx wrangler email sending enable silkihair.cz`). Nový účet a „Nové dočasné heslo“ v Účtech pošlou člověku přihlašovací údaje. Zákazník po poptávce dostane potvrzení v jazyce stránky, jen když formulář prošel Turnstile (widget silkihair.cz, klíče `TURNSTILE_SITE_KEY` a tajemství `TURNSTILE_SECRET_KEY`), nejvýš 2 na schránku a 50 celkem za den. V potvrzení jsou jen pevné volby z formuláře, žádný volně psaný text. Odpovědi jdou na e-mail z Kontaktů. Upozornění na novou poptávku dál chodí přes Web3Forms.

## Jazyky (cs, de, en)

- Česky je kořen webu, německy `/de/`, anglicky `/en/`. Každá stránka má ve všech jazycích stejný název souboru.
- Texty stránek v DE a EN se mění v kódu (`de/*.html`, `en/*.html`), ne v administraci. Při změně české stránky je potřeba upravit i obě překladové.
- Data z administrace (culíky, ceník, ceny a termín kurzu, fotky, galerie, kontakty) se propíšou do všech jazyků samy. Čísla v HTML (ceník, ceny kurzu) jsou jen záloha pro prohlížeč bez JS, mění se v administraci. Výjimka je `llms.txt`, ten je statický. Odstíny se překládají v `assets/js/main.js` (sekce 1, `TEXTS`).
- Poptávky z DE a EN stránek mají v předmětu e-mailu `[DE]` nebo `[EN]` a v CRM pole jazyk.
- Termín kurzu: když datum v administraci proběhne, web sám ukáže „Další termín brzy“.

## Původní návod (Netlify, historie)

Tenhle dokument je checklist na spuštění webu naostro s administrací, kterou
budete moci upravovat sami. Kroky dělejte v pořadí — na sebe navazují.

Kód je už připravený a lokálně zavazaný do gitu (`git log` ukáže první commit).
Zbývá: založit účty, propojit je a doplnit pár hodnot.

---

## 1. GitHub — nahrání kódu

1. Jděte na [github.com](https://github.com) → založte si účet (pokud ho nemáte).
2. Vpravo nahoře **+** → **New repository**.
   - Repository name: např. `silki-web`
   - Ponechte **Private** nebo **Public** (obojí funguje; Private = jen vy vidíte kód)
   - **Nezaškrtávejte** „Add a README" (kód už máte hotový)
   - **Create repository**
3. GitHub vám ukáže adresu repozitáře, něco jako:
   `https://github.com/VASE-JMENO/silki-web.git`
4. Ve složce `site` (tady, kde je tenhle soubor) spusťte:
   ```
   git remote add origin https://github.com/VASE-JMENO/silki-web.git
   git branch -M main
   git push -u origin main
   ```
   Při prvním pushi se přihlásíte (GitHub dnes vyžaduje buď přihlášení v prohlížeči,
   nebo tzv. Personal Access Token místo hesla — GitHub vás tím sám provede).

✅ Po tomto kroku je kód na GitHubu.

---

## 2. Netlify — hosting webu

1. Jděte na [app.netlify.com](https://app.netlify.com) → **Sign up** → nejjednodušší je
   přihlásit se rovnou přes GitHub účet (propojí se to samo).
2. **Add new site → Import an existing project → Deploy with GitHub**.
3. Vyberte repozitář `silki-web`.
4. Nastavení buildu nechte prázdné/výchozí (žádný build příkaz, publish directory `.`
   — je to už v `netlify.toml`, Netlify si ho najde samo).
5. **Deploy site**. Za pár desítek vteřin dostanete adresu typu
   `https://nahodny-nazev-1234.netlify.app` — to je váš živý web.
6. Doporučuji hned přejmenovat: **Site configuration → General → Change site name**
   → např. `silki-hair` → adresa se změní na `https://silkihair.netlify.app`.

✅ Od teď: každý `git push` na `main` automaticky přenasadí web během ~30 vteřin.

---

## 3. GitHub OAuth App — přihlášení do administrace

Administrace (`/admin`) se přihlašuje přes váš GitHub účet. Aby to fungovalo,
GitHub potřebuje vědět, že tenhle web smí o přihlášení žádat:

1. Na GitHubu: **Settings** (vašeho účtu, ne repozitáře) → vlevo dole
   **Developer settings** → **OAuth Apps** → **New OAuth App**.
2. Vyplňte:
   - **Application name**: Silki Admin
   - **Homepage URL**: `https://silkihair.netlify.app` (vaše skutečná Netlify adresa)
   - **Authorization callback URL**: `https://silkihair.netlify.app/api/auth/callback`
3. **Register application**.
4. Zkopírujte **Client ID**.
5. **Generate a new client secret** → zkopírujte i ten (zobrazí se jen jednou!).

---

## 4. Propojení — environment variables + config.yml

**A) V Netlify:**
**Site configuration → Environment variables → Add a variable** — přidejte dvě:
| Klíč | Hodnota |
|---|---|
| `OAUTH_CLIENT_ID` | Client ID z kroku 3 |
| `OAUTH_CLIENT_SECRET` | Client secret z kroku 3 |

Po přidání proměnných: **Deploys → Trigger deploy → Deploy site** (aby se projevily).

**B) V kódu — soubor `admin/config.yml`:**
Otevřete `site/admin/config.yml` a nahraďte dva placeholdery skutečnými hodnotami:
```yaml
backend:
  name: github
  repo: dominikzraly-eng/silki-web
  branch: main
  base_url: https://silkihair.netlify.app   # ← vaše Netlify adresa
  auth_endpoint: api/auth
```
Uložte, potom:
```
git add admin/config.yml
git commit -m "Nastavení administrace"
git push
```
Netlify automaticky přenasadí web s novým nastavením.

---

## 5. Vlastní doména na WEDOS

1. Na [wedos.cz](https://www.wedos.cz) zaregistrujte doménu (např. `silkihair.cz`).
2. V administraci WEDOSu u domény najděte **DNS záznamy / Nameservery**.
3. **Nejjednodušší varianta** — přenechte DNS Netlify:
   - V doméně nastavte nameservery na Netlify (Netlify vám je zobrazí
     v **Domain settings → Add custom domain → Verify → Set up Netlify DNS**).
   - Netlify pak sám nastaví vše potřebné (i automatické HTTPS zdarma).
4. **Alternativa** — ponechat DNS na WEDOSu, jen přidat záznamy, které Netlify
   zobrazí (obvykle jeden `A` záznam na hlavní doménu + `CNAME` na `www`).
5. Propsání domény může trvat od pár minut do 24 hodin.
6. Po propojení: v Netlify **Domain settings** ověřte, že je aktivní HTTPS
   (zámek u adresy) — Netlify ho zařídí automaticky (Let's Encrypt).

Až budete mít doménu aktivní, aktualizujte i:
- `admin/config.yml` → `base_url` na novou doménu
- GitHub OAuth App → Homepage URL a Callback URL na novou doménu

---

## 5b. E-mailová schránka na doméně přes Gmail (Google Workspace)

Chcete `info@silkihair.cz` fungující přímo jako Gmail (ne přeposílání s SMTP triky,
které bývá nespolehlivé) — proto Google Workspace:

1. Založte účet na [workspace.google.com](https://workspace.google.com) se svou
   doménou (`silkihair.cz`). Placená služba (řádově $6–7 / měsíc za schránku,
   plán Business Starter — aktuální cenu v Kč si ověřte přímo na webu Googlu).
2. Google vás vyzve k **ověření vlastnictví domény** — přidáte jeden **TXT záznam**
   ve správě DNS na WEDOSu (nebo v Netlify DNS, pokud jste tam delegovali
   nameservery — viz krok 5).
3. Google vám zobrazí **MX záznamy** — ty přidáte na stejném místě.
4. Hotovo. Pošta na `info@silkihair.cz` teď chodí do Gmailu (web i mobilní appka),
   web na Netlify běží dál beze změny.

**Proč to nekoliduje s webem:** MX záznamy (pošta) a A/CNAME záznamy (web) jsou
oddělené typy DNS záznamů ve stejné doméně — nastavení jednoho neruší druhé.
Klidně tedy web na Netlify + pošta přes Google Workspace současně.

---

## 6. První přihlášení do administrace

1. Otevřete `https://silkihair.cz/prihlaseni` (odkaz Přihlášení je i v patičce webu).
2. Přihlaste se e-mailem a dočasným heslem od Admina. Hned potom si nastavíte vlastní heslo (aspoň 15 znaků).
3. Otevře se Přehled: upozornění, co na webu chybí nebo je potřeba upravit, a karty sekcí (Sortiment, Galerie, Kurz, Ceník, Fotky na webu, Kontakty, Návštěvnost). Na mobilu jsou dole Přehled, Sortiment, Galerie, Kurz a Více.
4. Každé Uložit je na webu hned. Omyl vrátí Historie změn u sekce.
5. Na iPhonu v Safari: Sdílet, Přidat na plochu. Správa se pak otevírá jako aplikace. S volbou Pamatovat si mě 30 dní se v ní stačí přihlásit jednou za měsíc.

---

## Co ještě zvážit později
- **Formuláře** (poptávka, registrace partnera, přihláška na kurz) teď jen simulují
  odeslání. Na Netlify je lze snadno napojit na **Netlify Forms** (žádný vlastní
  server) — dá se doplnit v dalším kroku.
- **Fáze 2 administrace**: pokud budete chtít editovat i běžný text na stránkách
  (ne jen produkty a kontakty), řeší se to přestavbou webu na statický generátor
  (šablony) — větší úprava, klidně to připravím, až budete chtít.

---

## Interní CRM (`/admin/crm/`)

Prodeje, sklad, nákupy, zákazníci a salony, finance a provize. Data **nejsou v GitHubu**
(repo je veřejné), leží v D1 (`silki-crm`) a čte je jen worker po přihlášení
(`netlify/functions/crm/core.mjs` je logika, vstup je `worker/index.mjs`).

**Přihlášení:** stejný účet jako úprava webu (`/prihlaseni`). Jméno pro provize
určuje pole Osoba v CRM u účtu (`/admin/ucty`). Claude chodí přes klíč z Nastavení
(spravuje jen Admin).

**Pravidla výpočtu** (měnit jdou v CRM → Nastavení):
- provize prodejce z původní ceníkové ceny: 20 % koncová zákaznice, 10 % kadeřnice a salon
- Dominik 5 % z každého culíku navíc
- kadeřnice a salon: vyšší z partnerské slevy a slevy za množství (2+ ks 15 %, 5+ ks 20 %), strop 20 %
- zbytek jde firmě, zisk = zbytek minus nákupní cena kusů

**Zálohy:** server ukládá jednu zálohu denně, v Nastavení je export JSON a CSV.

**Lokální test:** `node tools/crm-dev.mjs` → http://localhost:4630/admin/crm/ (data v `.crm-dev-data/`, přihlášení simuluje návod v hlavičce skriptu).
