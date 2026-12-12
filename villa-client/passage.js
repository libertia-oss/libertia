// Le PASSAGE d'une porte (navette, portail du circuit, porte d'un lieu, sortie d'un interieur...) : une seule regle pour tout le jeu.
//   1. Apres un passage, le joueur est depose a DISTANCE_SORTIE (2 m) au moins HORS de la zone qui declenche le retour
//      (zone = point + portee de l'interactif inverse), tourne vers l'exterieur (le dos a la porte).
//   2. Aucune porte ne se redeclenche pendant VERROU_MS (1,5 s) : une touche E maintenue (repetition du clavier), un double
//      clic ou un double appui sur le bouton d'action ne renvoient pas de l'autre cote.
// Sans DOM ni three : le banc `outils/essai_portes.mjs` l'importe tel quel.
import * as V from "../lib/jeux/ville.js";
export const DISTANCE_SORTIE = 2;
export const VERROU_MS = 1500;

// SORTIE DE LA VILLA : on est depose en ville DEVANT l'entree de la villa (VILLA_CLUB.entree de carte-ville.js, local 177.5 / 227 : l'arret
// de la navette dans la gare routiere), cote rue (Rue 9, a l'ouest), tourne vers la rue, hors de la zone du bouton de la navette (3 m + 2 m).
// Jamais « la ou l'on etait » : la ville n'a pas de memoire de la sortie.
export const ENTREE_VILLA = { x: 177.5, z: 227 };
export const ZONE_NAVETTE = { x: 177.5, z: 227, portee: 3 };
export function sortieVilla() {
  const p = V.versMonde(ENTREE_VILLA.x - 9.5, ENTREE_VILLA.z);       // la chaussee de la Rue 9 (x 160 a 170), a 9,5 m de l'arret
  return { x: p.x, z: p.z, cap: -Math.PI / 2, zones: [{ ...V.versMonde(ZONE_NAVETTE.x, ZONE_NAVETTE.z), portee: ZONE_NAVETTE.portee }] };
}

// Une zone de retour : { x, z, portee } (le point de l'interactif inverse et sa portee, comme `controles.prochain()`).
// Repousse le point p, au besoin, jusqu'a `portee + DISTANCE_SORTIE` de chaque zone ; `cap` (rotation, avant = (sin, cos)) donne
// la direction si p est pile sur le centre d'une zone.
export function horsDesZones(p, zones, cap = 0) {
  let x = p.x; let z = p.z;
  for (let tour = 0; tour < 4; tour++) {
    let bouge = false;
    for (const q of zones || []) {
      const voulu = (q.portee || 2.2) + DISTANCE_SORTIE;
      const d = Math.hypot(x - q.x, z - q.z);
      if (d >= voulu - 1e-6) continue;
      const ux = d > 0.01 ? (x - q.x) / d : Math.sin(cap);
      const uz = d > 0.01 ? (z - q.z) / d : Math.cos(cap);
      x = q.x + ux * voulu; z = q.z + uz * voulu; bouge = true;
    }
    if (!bouge) break;
  }
  return { x, z };
}

// Le verrou est porte par les controles (`c.verrouPorte` = heure de fin) ; `maintenant` s'injecte pour les essais.
export const verrouille = (c, maintenant = performance.now()) => Boolean(c) && (c.verrouPorte || 0) > maintenant;
export function armerVerrou(c, maintenant = performance.now()) { if (c) c.verrouPorte = maintenant + VERROU_MS; }

// Depose le joueur apres un passage : hors des zones de retour, tourne vers l'exterieur (cap), verrou arme.
// (x, z) = le point d'arrivee voulu ; `zones` = les zones de retour a eviter. Rend le point reellement utilise.
export function poserApresPassage(c, x, z, cap, zones, maintenant = performance.now()) {
  const p = horsDesZones({ x, z }, zones, cap);
  c.teleporter(p.x, p.z, cap);
  armerVerrou(c, maintenant);
  return p;
}
