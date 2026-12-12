// Les LIEUX EQUIVALENTS entre l'ancienne ville (Solera, Givrelac...) et la ville NEUVE du pays (Port-Akwa, Kedengo... : la carte continue, a l'est).
// PYO (11/11) : « on est transfere a l'ancienne ville quand on veut faire des activites ». Quand le joueur est dans la carte du pays, le taxi, le
// repere (GPS, metiers, carrieres), « Aller a... » et les reveils (CHU, commissariat) visent le lieu du meme genre de la ville neuve le plus proche ;
// le serveur compte alors le joueur « a l'entree » du lieu de l'ancienne ville (posLocale, villa-serveur/vie.js). Un lieu sans equivalent n'existe que
// dans l'ancienne ville : on le dit au joueur. Donnees pures, partagees par le navigateur et le serveur.
import lA from "./donnees/lieux-akwabie.json" with { type: "json" };
import lN from "./donnees/lieux-norvalie.json" with { type: "json" };
import lK from "./donnees/lieux-kazehon.json" with { type: "json" };
import lM from "./donnees/lieux-mesaria.json" with { type: "json" };
import aA from "./donnees/activites-akwabie.json" with { type: "json" };
import aN from "./donnees/activites-norvalie.json" with { type: "json" };
import aK from "./donnees/activites-kazehon.json" with { type: "json" };
import aM from "./donnees/activites-mesaria.json" with { type: "json" };
import { REGIONS, VILLES_NEUVES, regionDe } from "./regions.js";

const LIEUX = { akwabie: lA, norvalie: lN, kazehon: lK, mesaria: lM };
const ACTIVITES = { akwabie: aA, norvalie: aN, kazehon: aK, mesaria: aM };
// genre d'une porte de la ville neuve -> identifiant du lieu de l'ancienne ville (lib/jeux/ville.js)
export const EQUIVALENT = {
  banque: "banque", concession: "concession", gare: "gare", supermarche: "supermarche", hopital: "chu", maquis: "alaba", marche: "marche",
  restaurant: "garba", garage: "garage", electro: "electro", jeux: "jeux", casino: "late", commissariat: "commissariat", animalerie: "animalerie",
  boxe: "palais-sports", stade: "stade", piscine: "piscine",
  bijouterie: "galerie",          // H4b : la bijouterie neuve vaut la galerie marchande de la capitale (lieu du role « bijouterie », villes.js `roles`)
};
// (les restaurants de l'ancienne ville ont aussi leurs equivalents : les restaurants de la ville neuve)
const AUSSI = { "resto-bistro": "restaurant", "resto-terrasse": "restaurant", "resto-grill": "restaurant", "resto-gala": "restaurant" };
// les genres de la ville neuve qui menent a ce lieu de l'ancienne ville
const genresDe = (id) => {
  const g = Object.keys(EQUIVALENT).filter((t) => EQUIVALENT[t] === id);
  if (Object.hasOwn(AUSSI, id)) g.push(AUSSI[id]);
  return g;
};
export const aUnEquivalent = (id) => typeof id === "string" && genresDe(id).length > 0;
export const PORTEE_PRISON = 12;             // H4b : le parloir se demande a moins de 12 m de la porte de la maison d'arret neuve
export const PORTEE_PORTE = 40;              // a moins de 40 m d'une porte de la ville neuve, on est « a l'entree » de son equivalent

// les portes de la ville neuve d'un pays, en coordonnees du MONDE : [genre, x, z]
export function portesPays(pays) {
  if (!Object.hasOwn(LIEUX, pays) || !Object.hasOwn(REGIONS, pays)) return [];
  const R = REGIONS[pays];
  return LIEUX[pays].map(([t, x, z]) => [t, x + R.x0, z + R.z0]);
}

// la porte de la ville neuve, equivalente au lieu `id` de l'ancienne ville, la plus proche de (x, z) (monde) : { x, z, genre, d } ou null
export function equivalentProche(pays, id, x, z) {
  const genres = genresDe(id);
  if (!genres.length) return null;
  let pres = null;
  for (const [t, px, pz] of portesPays(pays)) {
    if (!genres.includes(t)) continue;
    const d = Math.hypot(x - px, z - pz);
    if (!pres || d < pres.d) pres = { x: px, z: pz, genre: t, d };
  }
  return pres;
}

// devant une porte de la ville neuve qui a son equivalent : l'identifiant du lieu de l'ancienne ville (ou null). Seulement dans la region du pays.
export function lieuEquivalentIci(pays, x, z) {
  if (!pays || !regionDe(x, z, pays)) return null;
  let meilleur = null;
  for (const [t, px, pz] of portesPays(pays)) {
    if (!Object.hasOwn(EQUIVALENT, t)) continue;
    const d = Math.hypot(x - px, z - pz);
    if (d <= PORTEE_PORTE && (!meilleur || d < meilleur.d)) meilleur = { id: EQUIVALENT[t], d };
  }
  return meilleur ? meilleur.id : null;
}

// le nom de la ville neuve du pays (la capitale neuve d'abord)
export const capitaleNeuve = (pays) => (Object.hasOwn(VILLES_NEUVES, pays) ? VILLES_NEUVES[pays][0] : "la ville neuve");

// H4c : les REPERES D'ACTIVITE de la carte qui tiennent un ROLE de l'ancienne ville (villes.js `roles`) : le repere « hippodrome » de la carte d'Akwabie est le
// guichet des courses et des paris. Le serveur compte le joueur « sur le role » (surRole, villa-serveur/ville-pays.js) a moins de PORTEE_ACTIVITE m du repere.
// Seulement dans la region du pays, et seulement si la ville de la salle tient ce role (les autres pays n'ont pas de courses).
export const ACTIVITE_DU_ROLE = { paris: ["hippodrome"], hippodrome: ["hippodrome"] };
export const PORTEE_ACTIVITE = 20;           // le navigateur propose l'activite a moins de 9 m : 20 m laisse la marge d'un decalage reseau
// le joueur (monde) est-il a moins de PORTEE_ACTIVITE m du repere `id` de la carte du pays ? (seulement dans la region du pays)
export function presDuRepere(pays, id, x, z) {
  if (!pays || !Object.hasOwn(ACTIVITES, pays) || !Object.hasOwn(ACTIVITES[pays], id) || !regionDe(x, z, pays)) return false;
  const R = REGIONS[pays]; const [rx, rz] = ACTIVITES[pays][id];
  return Math.hypot(x - (rx + R.x0), z - (rz + R.z0)) <= PORTEE_ACTIVITE;
}
export function surActiviteDuRole(pays, role, x, z) {
  return Object.hasOwn(ACTIVITE_DU_ROLE, role) && ACTIVITE_DU_ROLE[role].some((id) => presDuRepere(pays, id, x, z));
}
// H4c : les STANDS DE TIR de la carte. Le stand (lib/jeux/stand-tir.js) est celui de la ville a plan du meme pays ; le repere de la carte en est la porte.
// Akwabie n'a pas de stand : son repere de tir reste le mini-jeu d'adresse.
export const STAND_DU_REPERE = {
  norvalie: { biathlon: "stand-biathlon" },
  kazehon: { "tir-arc": "dojo-arc", tir: "stand-plombs" },
  mesaria: { tir: "hangar-tir" },
};
export const standsDeCarte = (pays) => (Object.hasOwn(STAND_DU_REPERE, pays) ? STAND_DU_REPERE[pays] : {});

// H4c : le joueur (monde) est-il devant une porte du genre `genre` de la ville neuve du pays, a moins de `portee` m ? (position du serveur ; seulement dans la region du pays)
export function devantPorte(pays, genre, x, z, portee = PORTEE_PORTE) {
  if (!pays || !regionDe(x, z, pays)) return false;
  return portesPays(pays).some(([t, px, pz]) => t === genre && Math.hypot(x - px, z - pz) <= portee);
}
