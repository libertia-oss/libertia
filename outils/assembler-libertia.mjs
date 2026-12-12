// Assemble le dossier a publier du jeu LIBERTIA (projet Cloudflare Pages « libertia », independant du site du club) :
//   node outils/assembler-libertia.mjs [--domaine=exemple.com] [--contact=aide@exemple.com] [--production]
// Sortie : dist-libertia/ (ignore par git) = site/ (pages + assets) + functions/ + lib/ + wrangler.toml.
//   - repris du depot : la villa (site/villa, site/assets/villa, polices), les fonctions du jeu (functions/api/villa, functions/api/jeu), lib/ et les regles de villa-serveur/ ;
//   - propre a Libertia (libertia/) : pages d'entree, conditions, vie privee, credits, icones, connexion (libertia/functions), reglages ;
//   - AUCUNE page, fonction ni image du site du club n'y entre.
// Ensuite : controle automatique « plus aucune mention du club » sur tout ce qui part vers les joueurs. Rien n'est deploye ici.
// Pour publier (apres l'accord de PYO) : cd dist-libertia && npx wrangler pages deploy site --project-name=libertia
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const SORTIE = join(RACINE, "dist-libertia");
const arg = (nom) => process.argv.find((a) => a.startsWith(`--${nom}=`))?.split("=").slice(1).join("=") || "";
const domaine = arg("domaine").toLowerCase();
const contact = arg("contact");
const production = process.argv.includes("--production");
if (domaine && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domaine)) { console.error("--domaine invalide (ex. libertia.example)"); process.exit(1); }
if (contact && !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(contact)) { console.error("--contact invalide (une adresse e-mail)"); process.exit(1); }

const depuis = (...p) => join(RACINE, ...p);
const vers = (...p) => join(SORTIE, ...p);
const copier = (src, dst, filtre) => cpSync(src, dst, { recursive: true, filter: filtre });
const sansFichiersLocaux = (s) => !/(^|[\\/])(\.dev\.vars|\.wrangler|node_modules)([\\/]|$)/.test(s);

rmSync(SORTIE, { recursive: true, force: true });
mkdirSync(vers("site", "assets"), { recursive: true });

// 1. le jeu (client) : la villa et ses assets
copier(depuis("site", "villa"), vers("site", "villa"));
copier(depuis("site", "assets", "villa"), vers("site", "assets", "villa"));
copier(depuis("site", "assets", "polices"), vers("site", "assets", "polices"));
// Les anciens morceaux de code (gardes pour les onglets deja ouverts du club) ne partent pas chez Libertia : on ne garde que
// ceux que les pages actuelles atteignent (references des pages HTML, puis imports de proche en proche).
{
  const dossierJs = vers("site", "assets", "villa", "js");
  const tous = new Set(readdirSync(dossierJs));
  const vus = new Set();
  const pile = [];
  const ajouter = (nom) => { if (tous.has(nom) && !vus.has(nom)) { vus.add(nom); pile.push(nom); } };
  const pages = [];
  const parcourir = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const c = join(d, e.name); if (e.isDirectory()) parcourir(c); else if (e.name.endsWith(".html")) pages.push(c); } };
  parcourir(vers("site", "villa"));
  for (const h of pages) for (const m of readFileSync(h, "utf8").matchAll(/assets\/villa\/js\/([A-Za-z0-9_.-]+\.js)/g)) ajouter(m[1]);
  while (pile.length) { const nom = pile.pop(); for (const m of readFileSync(join(dossierJs, nom), "utf8").matchAll(/["'](?:\.\/)?([A-Za-z0-9_-]+-[A-Z0-9]{6,}\.js)["']/g)) ajouter(m[1]); }
  for (const nom of tous) if (!vus.has(nom)) rmSync(join(dossierJs, nom), { force: true });
  console.log(`chunks gardés : ${vus.size} / ${tous.size}`);
}
// 2. ce qui est propre a Libertia (par-dessus)
copier(depuis("libertia", "site"), vers("site"));
// 3. les fonctions : celles du jeu, puis celles de Libertia (connexion, /api/moi)
copier(depuis("functions", "api", "villa"), vers("functions", "api", "villa"));
copier(depuis("functions", "api", "jeu"), vers("functions", "api", "jeu"));
copier(depuis("libertia", "functions"), vers("functions"));
copier(depuis("lib"), vers("lib"), sansFichiersLocaux);
// (lib/jeux/guide.js lit la table du casino du serveur de jeu : ces fichiers voyagent avec le reste, sans etre lances)
copier(depuis("villa-serveur"), vers("villa-serveur"), (s) => sansFichiersLocaux(s) && !/wrangler\.toml$/.test(s));
copier(depuis("libertia", "wrangler.toml"), vers("wrangler.toml"));

// 4. le domaine et le contact (remplacent __WSS__ et __CONTACT__)
const wss = domaine ? ` wss://${domaine} wss://www.${domaine}` : "";
const manquants = [];
function remplacer(dossier) {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) { remplacer(chemin); continue; }
    if (!/\.(html|txt)$|(^|[\\/])_headers$/.test(chemin)) continue;
    let t = readFileSync(chemin, "utf8");
    const avant = t;
    t = t.replaceAll("__WSS__", wss);
    if (contact) t = t.replaceAll("__CONTACT__", contact);
    else if (t.includes("__CONTACT__")) manquants.push(relative(SORTIE, chemin));
    if (t !== avant) writeFileSync(chemin, t);
  }
}
remplacer(vers("site"));
if (domaine) {
  const w = readFileSync(vers("wrangler.toml"), "utf8").replace("# DOMAINE = \"...\"", `DOMAINE = "${domaine}"`);
  writeFileSync(vers("wrangler.toml"), w);
}

// 5. controle : aucune mention du club ni de l'ecole dans ce qui part vers les joueurs (pages, scripts, styles, fonctions)
const INTERDITS = [
  [/club informatique/i, "« Club Informatique »"], [/clubinfo/i, "clubinfo (domaine du club)"], [/>ci_|&gt;ci_/, "logo >ci_"],
  [/ci_session|ci_inscription|ci_oidc/, "cookie du club"], [/\bESATIC\b/, "ESATIC"], [/\/espace\/|\/admin\/(?!baddies)/, "lien vers l'espace/bureau du club"],
  [/club-informatique-esatic/, "projet Pages du club"], [/private-dev-email/i, "adresse personnelle"],
];
// (exceptions voulues : lib/ contient des identifiants internes et du code commun ; seul ce que lit un joueur est controle ;
//  la base D1 et le Worker gardent leur nom technique « club-… » tant que l'etape 2 du plan n'est pas faite : voir docs/DECOUPLAGE_CLUB.md)
const A_CONTROLER = [vers("site"), vers("functions")];
const trouvailles = [];
function scanner(dossier) {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) { scanner(chemin); continue; }
    if (!/\.(html|js|css|json|webmanifest|svg|txt|mjs)$|_headers$/.test(chemin)) continue;
    const t = readFileSync(chemin, "utf8");
    for (const [motif, nomMotif] of INTERDITS) if (motif.test(t)) trouvailles.push(`${relative(SORTIE, chemin)} : ${nomMotif}`);
  }
}
A_CONTROLER.forEach(scanner);

console.log(`dist-libertia/ assemblé (${domaine ? `domaine ${domaine}` : "SANS domaine : --domaine=… à donner avant de publier"}).`);
if (manquants.length) console.log(`⚠ contact à renseigner (--contact=…) dans : ${manquants.join(", ")}`);
if (trouvailles.length) {
  console.log("❌ Mentions du club encore présentes :");
  for (const t of trouvailles) console.log(`   - ${t}`);
}
if (trouvailles.length || (production && (!domaine || manquants.length))) process.exit(3);
if (!trouvailles.length) console.log("✅ Contrôle : aucune mention du club ni de l'ESATIC dans les pages, scripts et fonctions de Libertia.");
