// Založí účet do administrace a CRM s dočasným heslem (první Admin, nebo když nejde web).
// Další účty zakládá Admin v administraci: /admin/ucty.
//
//   node tools/ucet.mjs --email ja@example.com --jmeno Dominik --role Admin --osoba dominik [--remote] --heslo-do <soubor>
//
// Bez --remote jde do lokální D1 (wrangler dev). Dočasné heslo se zapíše do souboru --heslo-do
// (mimo repo, web je veřejný), do konzole ne. Po prvním přihlášení si člověk nastaví vlastní.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { hashujHeslo, nahodneHeslo, platnyEmail, OSOBY } from "../worker/ucty.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]);
  return acc;
}, []));

const email = String(args.email || "").trim().toLowerCase();
const jmeno = String(args.jmeno || "").trim();
const role = args.role === "Admin" ? "Admin" : "Spravce";
const osoba = Object.hasOwn(OSOBY, args.osoba) ? args.osoba : "";
const soubor = args["heslo-do"] ? path.resolve(String(args["heslo-do"])) : "";
if (!platnyEmail(email) || !jmeno || !soubor) {
  console.error("Použití: node tools/ucet.mjs --email ... --jmeno ... [--role Admin] [--osoba dominik|tereza|marketa] [--remote] --heslo-do <soubor mimo repo>");
  process.exit(1);
}
const vztah = path.relative(root.toLowerCase(), soubor.toLowerCase());
if (!vztah.startsWith("..") && !path.isAbsolute(vztah)) {
  console.error("Soubor s heslem musí být mimo repo webu (repo je veřejné).");
  process.exit(1);
}

const heslo = nahodneHeslo(20);
const now = Date.now();
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const sql = "INSERT INTO uzivatele (id, email, email_lower, jmeno, role, crm_osoba, password_hash, password_changed_at, must_change_password, created_at) VALUES (" +
  [q(crypto.randomUUID()), q(email), q(email), q(jmeno), q(role), q(osoba), q(hashujHeslo(heslo)), now, 1, now].join(", ") + ");";

const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
execFileSync(process.execPath, [wrangler, "d1", "execute", "silki-crm", args.remote ? "--remote" : "--local", "--command", sql], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });

fs.mkdirSync(path.dirname(soubor), { recursive: true });
fs.appendFileSync(soubor, `${new Date().toISOString().slice(0, 10)}  ${args.remote ? "ostrý web" : "lokálně"}  ${email}  ${role}  dočasné heslo: ${heslo}\n`);
console.log(`Účet ${email} (${role}${osoba ? ", v CRM " + osoba : ""}) založen ${args.remote ? "na ostrém webu" : "lokálně"}. Dočasné heslo je v ${soubor}.`);
