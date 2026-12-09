-- Obsah webu upravovaný v administraci (/admin/) a fotky nahrané přes ni.
-- Sekce, která v tabulce ještě není, se čte ze souboru data/<klic>.json z buildu.
CREATE TABLE IF NOT EXISTS web_obsah (
  klic TEXT PRIMARY KEY,
  hodnota TEXT NOT NULL,
  verze INTEGER NOT NULL,
  upraveno INTEGER NOT NULL,
  upravil TEXT NOT NULL
);

-- Předchozí verze každé sekce (posledních 50), aby šlo vrátit omyl
CREATE TABLE IF NOT EXISTS web_obsah_historie (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  klic TEXT NOT NULL,
  hodnota TEXT NOT NULL,
  verze INTEGER NOT NULL,
  upraveno INTEGER NOT NULL,
  upravil TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS web_obsah_historie_klic ON web_obsah_historie (klic, id);

-- Fotky: údaje zvlášť od dat, aby seznam knihovny nemusel číst samotné fotky
CREATE TABLE IF NOT EXISTS web_fotky (
  id TEXT PRIMARY KEY,
  velikost INTEGER NOT NULL,
  nahrano INTEGER NOT NULL,
  nahral TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS web_fotky_nahrano ON web_fotky (nahrano);

CREATE TABLE IF NOT EXISTS web_fotky_data (
  id TEXT PRIMARY KEY,
  data BLOB NOT NULL
);
