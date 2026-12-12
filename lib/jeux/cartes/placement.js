// OU l'ancienne ville (Soléra, Givrelac, Mizukaze, Rocamar : son plan, ses lieux, ses batiments, ses activites) se pose dans la carte
// continue du pays. Donnees pures, partagees par le navigateur (dessin, collisions) et le serveur (limites de la zone de jeu, porte de l'autre ville).
//
// Le plan de l'ancienne ville est en coordonnees LOCALES (lx, lz) ; le monde du jeu la pose a (OX, OZ) = (400, -220) (lib/jeux/ville.js).
// La carte du pays (0..3400 x 0..2450 m) est posee dans LE MEME repere : monde = carte + DECALAGE, de sorte que l'origine locale de la ville
// tombe au point ANCRE de la carte (en bord de mer, au sud-ouest). La ville garde ainsi toutes ses coordonnees : rien du jeu actuel ne bouge.
// La mer de l'ancienne ville (lagune a l'ouest, large au sud) deborde la carte : c'est l'ocean du pays, et la carte y est percee (TROU).
import { dansPoly } from "./generateurs.js";

export const OX_VILLE = 400;
export const OZ_VILLE = -220;
// L'ancienne ville se pose a l'OUEST de la carte, sur l'ocean, face a la capitale neuve (Port-Akwa...) : une chaussee de 120 m relie sa sortie
// (bout du boulevard) au bord ouest de la carte. Les DEUX villes sont gardees : rien de l'une ne remplace l'autre.
export const ANCRE = { x: -520, z: 1600 };
export const DECALAGE = { x: OX_VILLE - ANCRE.x, z: OZ_VILLE - ANCRE.z };
export const LARGEUR_CARTE = 3400;
export const PROFONDEUR_CARTE = 2450;
// le trou de la carte (coordonnees de la CARTE) : ce que dessine l'ancienne ville (sol, lagune, mer, port) a sa place
export const TROU = { x0: -4100, x1: ANCRE.x + 400, z0: ANCRE.z - 40, z1: 6000 };          // (tout a l'ouest de la chaussee : hors de la carte, la carte n'est plus percee)
// la zone de la carte en coordonnees du MONDE
export const ZONE_PAYS = { x0: DECALAGE.x, x1: DECALAGE.x + LARGEUR_CARTE, z0: DECALAGE.z, z1: DECALAGE.z + PROFONDEUR_CARTE };
export const versCarte = (x, z) => ({ x: x - DECALAGE.x, z: z - DECALAGE.z });
export const versMondePays = (x, z) => ({ x: x + DECALAGE.x, z: z + DECALAGE.z });
// la sortie est de la ville (bout du boulevard, z local 190) en coordonnees de la carte : la route du pays commence la
export const SORTIE_VILLE = { x: ANCRE.x + 400, z: ANCRE.z + 190 };

const dansTrou = (x, z, m = 0) => x > TROU.x0 - m && x < TROU.x1 + m && z > TROU.z0 - m && z < TROU.z1 + m;

// Les portes de l'autre ville de chaque pays (calculees par porteAutreVille, controlees par outils/verifier-cartes.mjs) : en roulant jusque-la,
// on entre dans l'autre ville (la route nationale : le serveur de CETTE ville la reconnait, voir lib/jeux/voyages.js).
export const PORTES = { akwabie: { x: 2330, z: 790 }, norvalie: { x: 2470, z: 700 }, kazehon: { x: 1060, z: 800 }, mesaria: { x: 2680, z: 600 } };
export const RAYON_PORTE = 45;
// la porte de l'autre ville d'un pays, en coordonnees LOCALES de la ville (comme le plan) ; null si le pays est inconnu
export const porteLocale = (pays) => (Object.hasOwn(PORTES, pays) ? { x: PORTES[pays].x - ANCRE.x, z: PORTES[pays].z - ANCRE.z, rayon: RAYON_PORTE } : null);

// La porte de l'AUTRE ville du pays, en coordonnees de la carte : le bout de route (hors ponts et pistes) le plus proche de son centre.
export function porteAutreVille(C) {
  const v = C.villes.find((q) => !q.capitale) || C.villes[C.villes.length - 1];
  let m = null;
  for (const ro of C.routes) if (ro.classe !== "pont" && ro.classe !== "piste" && ro.id !== "raccord-ville") for (const p of [ro.pts[0], ro.pts[ro.pts.length - 1]]) {
    const d = Math.hypot(p[0] - v.centre.x, p[1] - v.centre.z); if (!m || d < m.d) m = { d, x: p[0], z: p[1] };
  }
  return { x: m.x, z: m.z, rayon: RAYON_PORTE, ville: v };
}

// La carte du pays telle que le JEU la montre : la capitale NEUVE (Port-Akwa, Skellvik, Tsukimori, Sierra Dorada) est GARDEE avec ses lieux, ses
// monuments, ses routes et son eau ; l'ancienne ville (a l'ouest, sur l'ocean) lui est reliee par la chaussee de la sortie (villa-client/ville-pays.js).
// Ne modifie pas la carte d'origine.
export function adapterCarte(C) {
  const cap = C.villes.find((v) => v.capitale);
  // le RACCORD : de la fin de la chaussee (bord ouest de la carte, a la hauteur de la sortie de l'ancienne ville) au point de route le plus proche
  // (n'importe quelle classe sauf piste : le pont d'une ile de la capitale convient)
  const a = { x: 0, z: SORTIE_VILLE.z }; let meilleur = null;
  for (const ro of C.routes) if (ro.classe !== "piste") for (const p of ro.pts) { const d = Math.hypot(p[0] - a.x, p[1] - a.z); if (!meilleur || d < meilleur.d) meilleur = { d, p }; }
  const routes = [...C.routes];
  if (meilleur) { const b = { x: meilleur.p[0], z: meilleur.p[1] }; routes.push({ id: "raccord-ville", nom: "Pont de Soléra", classe: "pont", l: 14, pts: [[a.x, a.z], [a.x + 40, a.z], [(a.x + b.x) / 2 + 30, (a.z + b.z) / 2], [b.x, b.z]] }); }
  return { ...C, routes, capitale: cap ? { id: cap.id, nom: cap.nom } : null };
}
