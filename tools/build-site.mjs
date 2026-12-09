// Sestaví veřejnou část webu do dist/ pro Cloudflare. Kopíruje jen to, co má být vidět:
// stránky, obrázky, data, administraci. Kód serveru, nástroje, dokumenty a node_modules ne.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const ROOT_FILES = /\.(html|txt|xml|ico|png|svg|webmanifest)$/i;
const DIRS = ["assets", "data", "admin", "de", "en"];

// Maže se jen obsah (složku může mít otevřenou běžící wrangler dev)
fs.mkdirSync(dist, { recursive: true });
for (const e of fs.readdirSync(dist)) fs.rmSync(path.join(dist, e), { recursive: true, force: true });
let count = 0;
for (const f of fs.readdirSync(root)) {
  if (ROOT_FILES.test(f) && fs.statSync(path.join(root, f)).isFile()) { fs.copyFileSync(path.join(root, f), path.join(dist, f)); count++; }
}
fs.copyFileSync(path.join(root, "_headers"), path.join(dist, "_headers"));
for (const d of DIRS.filter(d => fs.existsSync(path.join(root, d)))) {
  fs.cpSync(path.join(root, d), path.join(dist, d), { recursive: true, filter: src => !/(^|[\\/])(\.DS_Store|Thumbs\.db)$/.test(src) });
}
// Seznam původních fotek webu pro výběr v administraci (nové fotky jsou v databázi)
const uploads = path.join(root, "assets", "img", "uploads");
const fotky = fs.existsSync(uploads) ? fs.readdirSync(uploads).filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort().map(f => "assets/img/uploads/" + f) : [];
fs.mkdirSync(path.join(dist, "admin"), { recursive: true });
fs.writeFileSync(path.join(dist, "admin", "fotky-webu.json"), JSON.stringify(fotky));
const walk = d => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? walk(path.join(d, e.name)) : 1), 0);
console.log("dist/ hotovo: " + walk(dist) + " souborů");
