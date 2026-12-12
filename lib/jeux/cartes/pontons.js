// C3 : les PONTONS de mise a l'eau de la carte du pays (un par ville neuve : Port-Akwa, Skellvik, Tsukimori, Sierra Dorada).
// Donnees pures, partagees par le navigateur (dessin, collisions, accostage) et le serveur (achat d'un bateau au ponton). Les positions sont celles
// que trouve outils/chercher_pontons.mjs sur la vraie carte (le serveur n'a pas la carte 3D) ; outils/essai_bateaux_pays.mjs verifie qu'elles tiennent.
// Un ponton : sa RACINE (sur la plage, en coordonnees de la CARTE), la direction du large (dx, dz : unitaire) et la hauteur du tablier y.
// Il s'avance de `terre` metres sur la plage puis de GABARIT.mer metres dans l'eau.
import { DECALAGE } from "./placement.js";

export const GABARIT = { mer: 30, larg: 3.4 };
// la longueur d'un ponton : la partie sur la plage (p.terre, variable) + GABARIT.mer dans l'eau
export const longueur = (p) => p.terre + GABARIT.mer;

// (trouves par outils/chercher_pontons.mjs : la rive libre la plus proche du centre de la capitale neuve, avec du fond et de la place, et reliee par la mer a
//  l'ancienne ville quand la carte le permet : Port-Akwa et Sierra Dorada oui ; a Skellvik et Tsukimori la mer de la carte n'a aucun lien avec celle de la ville)
export const PONTONS = {
  akwabie: { nom: "Ponton de Port-Akwa", x: 690, z: 1911.2, dx: 0.5, dz: 0.866, terre: 10, y: 1.2 },
  norvalie: { nom: "Ponton de Skellvik", x: 1186, z: 2256.4, dx: 0.669, dz: 0.743, terre: 14, y: 0.35 },
  kazehon: { nom: "Ponton de Tsukimori", x: 2480, z: 2060, dx: 0, dz: 1, terre: 10, y: 0.9 },
  mesaria: { nom: "Ponton de Sierra Dorada", x: 216.4, z: 1986.5, dx: -0.766, dz: 0.643, terre: 10, y: 0.55 },
};

export const monde = (p) => ({ ...p, x: p.x + DECALAGE.x, z: p.z + DECALAGE.z });
// le ponton d'un pays en coordonnees du MONDE (ou null)
export function pontonDe(pays) {
  const p = Object.hasOwn(PONTONS, pays) ? PONTONS[pays] : null;
  return p ? monde(p) : null;
}

// repere du ponton : u le long (0 = racine, LONGUEUR = bout), v de cote (positif a droite quand on regarde le large)
export const repere = (p, x, z) => { const rx = x - p.x; const rz = z - p.z; return { u: rx * p.dx + rz * p.dz, v: rx * -p.dz + rz * p.dx }; };
// le point (x, z) est-il sur le tablier ? (marge > 0 : un peu autour)
export const surPonton = (p, x, z, marge = 0) => { const q = repere(p, x, z); return q.u >= -marge && q.u <= longueur(p) + marge && Math.abs(q.v) <= GABARIT.larg / 2 + marge; };
// distance du point au rectangle du tablier (0 dessus)
export const distPonton = (p, x, z) => { const q = repere(p, x, z); const du = Math.max(-q.u, 0, q.u - longueur(p)); const dv = Math.max(Math.abs(q.v) - GABARIT.larg / 2, 0); return Math.hypot(du, dv); };
// le point (u, v) du repere du ponton, dans le meme repere que p
export const point = (p, u, v) => ({ x: p.x + p.dx * u - p.dz * v, z: p.z + p.dz * u + p.dx * v });
// l'ancrage d'un bateau mis a l'eau : a cote du bout du ponton, cote droit, cap vers le large ; rayon : celui du bateau
export function poste(p, rayon = 2) {
  const q = point(p, longueur(p) - 4, GABARIT.larg / 2 + rayon + 1.2);
  return { x: q.x, z: q.z, rot: Math.atan2(p.dx, p.dz) };
}
