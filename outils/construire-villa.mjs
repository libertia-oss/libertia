// Construit le code de la villa : villa-client/ -> site/assets/villa/js/ (esbuild, decoupe en morceaux).
// Les fichiers lourds (modele, textures, plan) sont numerotes d'apres leur contenu (?v=empreinte) :
// /assets/ est en cache un an, un visiteur ne doit jamais garder une vieille villa.
//   node outils/construire-villa.mjs
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const ACTIFS = join(RACINE, "site", "assets", "villa");
const SORTIE = join(ACTIFS, "js");

const versions = {};
for (const dossier of ["", "matieres", "vehicules", "arbres"]) {
  let noms = [];
  try { noms = readdirSync(join(ACTIFS, dossier)); } catch { noms = []; }
  for (const nom of noms) {
    if (!/\.(glb|webp|json|bin)$/.test(nom)) continue;
    const cle = dossier ? `${dossier}/${nom}` : nom;
    versions[cle] = createHash("sha256").update(readFileSync(join(ACTIFS, cle))).digest("hex").slice(0, 10);
  }
}
rmSync(SORTIE, { recursive: true, force: true });
// E3 : dans le navigateur, « lib/jeux/ville.js » est remplace par villa-client/ville-vivante.js, qui donne le plan de la ville de la page
// (Sanbara a le sien ; les sept autres villes gardent v1). Le serveur ne passe pas par esbuild : il lit `this.pv`.
const VILLE_DU_PLAN = join(RACINE, "lib", "jeux", "ville.js");
const VILLE_VIVANTE = join(RACINE, "villa-client", "ville-vivante.js");
const plugPlan = {
  name: "ville-vivante",
  setup(b) {
    b.onResolve({ filter: /(^|\/)ville\.js$/ }, (args) => {
      if (args.kind === "entry-point") return null;
      const voulu = join(dirname(args.importer), args.path);
      return voulu === VILLE_DU_PLAN ? { path: VILLE_VIVANTE } : null;
    });
  },
};
await build({
  plugins: [plugPlan],
  entryPoints: [join(RACINE, "villa-client", "principal.js")],
  bundle: true,
  splitting: true,
  format: "esm",
  target: "es2020",
  minify: true,
  outdir: SORTIE,
  entryNames: "[name]",
  chunkNames: "[name]-[hash]",
  legalComments: "eof",
  define: { __VERSIONS__: JSON.stringify(versions) },
  logLevel: "warning",
});
let brut = 0;
let gz = 0;
for (const nom of readdirSync(SORTIE)) {
  const f = readFileSync(join(SORTIE, nom));
  brut += f.length;
  gz += gzipSync(f).length;
  console.log(`${nom.padEnd(34)} ${(f.length / 1024).toFixed(0).padStart(5)} Ko   (compressé ${(gzipSync(f).length / 1024).toFixed(0)} Ko)`);
}
console.log(`TOTAL code : ${(brut / 1024).toFixed(0)} Ko, ${(gz / 1024).toFixed(0)} Ko compressés`);
console.log("versions :", JSON.stringify(versions));

// Les morceaux changent de nom a chaque construction : la page doit changer le numero de principal.js,
// sinon un navigateur deja venu garde l'ancien (cache d'un an) et reclame des morceaux disparus
// (« La porte est coincee » sur ordinateur, 12/10/2026). On renumerote donc a chaque fois.
execFileSync(process.platform === "win32" ? "python" : "python3", [join(RACINE, "outils", "versionner.py")], { stdio: "inherit" });
