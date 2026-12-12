// Les REGIONS du monde des pays dans la salle d'un pays : le monde 3D d'un pays (lib/jeux/cartes/<pays>.js, de 0 a 3400 m sur 0 a 2450 m) est pose dans
// la salle (Durable Object) de la CAPITALE du pays, a une region de coordonnees bien eloignee de la villa et de la ville (comme la ville l'est deja de la
// villa : OX, OZ dans lib/jeux/ville.js). Une seule salle = une seule copie de la vie du joueur (argent, vehicules) : pas de double compte. Donnees pures.
import { DECALAGE } from "./placement.js";
export const LARGEUR = 3400; export const PROFONDEUR = 2450;
// FUSION (10/11) : la carte du pays est posee dans le repere du JEU (la ville y a ses coordonnees) : monde = carte + DECALAGE (lib/jeux/cartes/placement.js).
// Chaque salle ne porte qu'un pays (celui de sa capitale) : les quatre regions peuvent donc partager le meme repere.
export const REGIONS = {
  akwabie: { x0: DECALAGE.x, z0: DECALAGE.z, capitale: "afrique", depart: { x: 860, z: 1526, cap: 1.5 } },          // (11/11 : 692,1560 etait dans la mer, sol a -5 m : on n'y tenait pas)
  norvalie: { x0: DECALAGE.x, z0: DECALAGE.z, capitale: "neige", depart: { x: 900, z: 1496, cap: 1.85 } },
  kazehon: { x0: DECALAGE.x, z0: DECALAGE.z, capitale: "asie", depart: { x: 2480, z: 1700, cap: 1.5 } },
  mesaria: { x0: DECALAGE.x, z0: DECALAGE.z, capitale: "ameriques", depart: { x: 820, z: 960, cap: 1.5 } },
};
export const PAYS_REGIONS = Object.keys(REGIONS);
// les villes NEUVES de chaque pays (dans la carte autour de l'ancienne capitale) : la capitale neuve d'abord (menu « Pays et villes » ; la generation
// de la carte prend plusieurs secondes, on ne la lance pas pour un nom)
export const VILLES_NEUVES = {
  akwabie: ["Port-Akwa", "Kédéngo"], norvalie: ["Skellvik", "Hochmark"], kazehon: ["Tsukimori", "Kawashiro"], mesaria: ["Sierra Dorada", "Rio Bravo"],
};
export const regionValide = (p) => (typeof p === "string" && Object.hasOwn(REGIONS, p) ? p : null);
// le pays dont la region contient ce point du monde (null : ni region). `seulement` : ne regarder que la region de ce pays (la salle d'une capitale).
export function regionDe(x, z, seulement = null) {
  for (const p of seulement ? [seulement] : PAYS_REGIONS) {
    if (!Object.hasOwn(REGIONS, p)) continue; const R = REGIONS[p]; if (x >= R.x0 - 5 && x <= R.x0 + LARGEUR + 5 && z >= R.z0 - 5 && z <= R.z0 + PROFONDEUR + 5) return p; }
  return null;
}
export const versRegion = (pays, x, z) => ({ x: x + REGIONS[pays].x0, z: z + REGIONS[pays].z0 });
export const depuisRegion = (pays, x, z) => ({ x: x - REGIONS[pays].x0, z: z - REGIONS[pays].z0 });
export const paysDeCapitale = (ville) => PAYS_REGIONS.find((p) => REGIONS[p].capitale === ville) || null;
