-- Vlastní měření návštěvnosti bez cookies (worker/mereni.mjs, přehled v administraci Návštěvnost).
-- IP adresa se neukládá. Návštěvník je zkrácený otisk z denní soli, IP a prohlížeče.
-- Záznamy starší 400 dní maže úklid při otevření přehledu a občas při zápisu.

-- Zobrazení stránek, kliknutí a odeslané formuláře
CREATE TABLE IF NOT EXISTS web_mereni (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cas INTEGER NOT NULL,
  den TEXT NOT NULL,
  typ TEXT NOT NULL,
  cesta TEXT NOT NULL,
  akce TEXT NOT NULL DEFAULT '',
  popisek TEXT NOT NULL DEFAULT '',
  cil TEXT NOT NULL DEFAULT '',
  misto TEXT NOT NULL DEFAULT '',
  zdroj TEXT NOT NULL DEFAULT '',
  kampan TEXT NOT NULL DEFAULT '',
  zarizeni TEXT NOT NULL DEFAULT '',
  navstevnik TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS web_mereni_den ON web_mereni (den, typ);

-- Návštěvy robotů vyhledávačů a AI: jeden řádek na den, robota a stránku
CREATE TABLE IF NOT EXISTS web_roboti (
  den TEXT NOT NULL,
  robot TEXT NOT NULL,
  cesta TEXT NOT NULL,
  pocet INTEGER NOT NULL DEFAULT 0,
  posledni INTEGER NOT NULL,
  PRIMARY KEY (den, robot, cesta)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS web_roboti_robot ON web_roboti (robot, posledni);

-- Denní sůl pro otisk návštěvníka. Platí jen jeden den, starší se maže.
CREATE TABLE IF NOT EXISTS web_mereni_sul (
  den TEXT PRIMARY KEY,
  sul TEXT NOT NULL
);
