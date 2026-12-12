// Les voyages entre les quatre villes : avion, bateau, voiture. Le MEME fichier sert au navigateur (lieux, ecrans, carte)
// et au serveur (prix, delais, verifications). Rien ici n'importe ville.js (ville.js l'importe : pas de cycle).
// Coordonnees LOCALES de la ville (x vers l'est, z vers le sud). Les trois lieux sont communs aux quatre villes (meme plan).
//
// Les trois moyens, du plus rapide et du plus cher au plus lent :
//  - avion  : aerogare du centre (ou aeroport international), prix = lib/jeux/villes.js prixVol, 12 s d'embarquement ;
//  - bateau : gare maritime, ~40 % du prix de l'avion, traversee de ~1 min 40 ;
//  - voiture : peage de la route des villes, quelques heures de petit boulot en moins, ~1 min de route, ON ARRIVE AVEC SA VOITURE.
// Tout est verifie par le serveur (villa-serveur/ville-voyages.js) : place, prix, delai, billet unique, ticket garde en base.
import { REF_HEURE } from "./economie.js";
import { ORDRE, villeValide, prixVol, baseDe, memePays, paysDe } from "./villes.js";
import { PAYS } from "./pays.js";
import { porteLocale } from "./cartes/placement.js";

// ---------------------------------------------------------------- les lieux (ajoutes a LIEUX de ville.js)
// (integration 31/10 : l'aerogare et la gare maritime occupaient les ilots ou pays-specifiques bati les quartiers propres de
// chaque ville ; elles passent sur deux ilots libres de la colonne ouest, au bord de la lagune, a ~2 min a pied de la gare routiere)
// l'aerogare : un terminal tourne vers la ville (entree a l'est), a ~120 m de la gare routiere
export const AEROGARE = {
  id: "aerogare", nom: "Aérogare du centre (vols vers les autres villes)", x0: 45, x1: 70, z0: 199, z1: 235,
  entree: { x: 68, z: 217 }, type: "aerogare", comptoir: { x: 62, z: 217 },
};
// la gare maritime : au bord de la lagune (les bateaux rejoignent la mer par la passe) ; on entre par l'avenue au nord
export const GARE_MARITIME = {
  id: "gare-maritime", nom: "Gare maritime (traversées en bateau)", x0: 45, x1: 70, z0: 245, z1: 285,
  entree: { x: 57.5, z: 248 }, type: "maritime", comptoir: { x: 57.5, z: 254 },
};
// le peage : la route des villes quitte la ville par le bout est du boulevard Giscard-d'Estaing (un rectangle sur la chaussee)
export const PEAGE = {
  id: "peage", nom: "Péage de la route des villes", x0: 372, x1: 398, z0: 182, z1: 198,
  entree: { x: 384, z: 190 }, type: "peage", point: { x: 388, z: 190 }, portee: 16,
  arrivee: { x: 380, z: 186 },
};
export const LIEUX_VOYAGES = [AEROGARE, GARE_MARITIME, PEAGE];
export const PORTEE_COMPTOIR = 8;                       // m autour d'un comptoir (aerogare, gare maritime)
export const ARRIVEES = { avion: AEROGARE.entree, bateau: GARE_MARITIME.entree, voiture: PEAGE.arrivee, train: { x: 187, z: 209 } };     // (route : arriveeNationale)

// ---------------------------------------------------------------- les moyens de transport
export const MODES = {
  avion: { id: "avion", nom: "Avion", emoji: "✈️", verbe: "Embarquement", lieu: "à l’aérogare ou à l’aéroport international" },
  bateau: { id: "bateau", nom: "Bateau", emoji: "🚢", verbe: "Traversée", lieu: "à la gare maritime" },
  voiture: { id: "voiture", nom: "Voiture", emoji: "🚗", verbe: "Route", lieu: "au péage, au volant de sa voiture" },
  train: { id: "train", nom: "Train", emoji: "🚆", verbe: "Trajet en train", lieu: "à la gare" },     // entre villes d'un MEME pays seulement
  route: { id: "route", nom: "Route nationale", emoji: "🛣️", verbe: "Route nationale", lieu: "au bout de la ville, en roulant" },  // idem (voir ROUTE_NATIONALE)
};
// la gare : on y prend le train (l'entree est celle de la gare routiere du plan, lib/jeux/ville.js)
export const GARE_TRAIN = { id: "gare", entree: { x: 187, z: 205 }, portee: 22 };
export const PRIX_TRAIN = { coef: 0.2, secondes: 45 };                                  // 0,2 heure de travail de reference
export const ROUTE_PAYS = { coef: 0.3, secondes: 40, nom: "Route nationale" };          // la voiture entre deux villes d'un meme pays
// ---------------------------------------------------------------- la ROUTE NATIONALE (entre les deux villes d'un MEME pays)
// Comme dans GTA : pas de guichet ni de menu, on ROULE d'une ville a l'autre. Les deux villes sont sur la meme carte du pays : la
// capitale a l'ouest, l'autre ville a l'est. On quitte la capitale en continuant tout droit vers l'est sur le boulevard (au-dela du
// peage) et l'on entre dans l'autre ville par l'ouest, sur le Pont des Mouettes ; dans l'autre sens, on quitte l'autre ville par le
// pont, vers l'ouest, et l'on arrive au peage de la capitale. Gratuite, quelques secondes de route, sans delai entre deux trajets ;
// a pied, a cheval ou au volant : sa propre voiture (ou moto) arrive avec soi, encore au volant.
// Zones en coordonnees LOCALES (z = 190 : l'axe du boulevard et du pont). cap : le sens de marche a l'arrivee (atan2(dx, dz)).
export const ROUTE_NATIONALE = {
  secondes: 5, nom: "Route nationale",
  est: { cote: "e", x0: 300, x1: 401, z0: 179, z1: 201, sortie: { x: 392, z: 190 }, arrivee: { x: 352, z: 186, cap: -Math.PI / 2 } },
  ouest: { cote: "o", x0: -21, x1: 70, z0: 180, z1: 200, sortie: { x: 2, z: 190 }, arrivee: { x: 46, z: 194, cap: Math.PI / 2 } },
};
// l'autre ville du pays (null si le pays n'en a qu'une) et le bout de la ville par lequel la route nationale en sort
export function soeurDe(ville) {
  const p = PAYS[paysDe(ville)];
  if (!p || !villeValide(ville)) return null;
  return p.villes.find((v) => v !== ville) || null;
}
export const estCapitale = (ville) => Boolean(villeValide(ville) && PAYS[paysDe(ville)]?.capitale === ville);
export const sortieNationale = (ville) => (soeurDe(ville) ? ROUTE_NATIONALE[estCapitale(ville) ? "est" : "ouest"] : null);
// on arrive par le bout tourne vers la ville quittee : dans la capitale par l'est (le peage), dans l'autre ville par l'ouest (le pont)
export const arriveeNationale = (vers) => (estCapitale(vers) ? ROUTE_NATIONALE.est : ROUTE_NATIONALE.ouest).arrivee;
// est-on sur la sortie de la route nationale de cette ville (x, z locaux) ?
export function surSortieNationale(ville, x, z) {
  const s = sortieNationale(ville);
  if (!s || !Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) return true;
  // la capitale est entouree de la carte continue du pays : la route mene a la PORTE de l'autre ville, dans la campagne
  const p = estCapitale(ville) ? porteLocale(paysDe(ville)) : null;
  return Boolean(p && Math.hypot(x - p.x, z - p.z) <= p.rayon);
}
// ce qui voyage par la route nationale : sa voiture ou sa moto (ni velo, ni bateau, ni avion, ni vehicule cache)
export const voyageableRoute = (d) => Boolean(d && !d.cache && (d.sorte === "voiture" || d.sorte === "moto"));

export const modeValide = (m) => (typeof m === "string" && Object.prototype.hasOwnProperty.call(MODES, m) ? m : null);

// Les villes reliees par la TERRE (la route des villes) : la fiction suit les continents. Mizukaze (Asie) est le carrefour :
// la route d'Eurasie vers Givrelac, le pont du Detroit vers Rocamar, l'isthme du Levant vers Soleras. Aucun lien direct
// Soleras-Givrelac ni Soleras-Rocamar ni Givrelac-Rocamar : il faut passer par Mizukaze (deux trajets, deux peages).
// Le prix du peage est en multiples de l'heure de travail de reference (economie.js : REF_HEURE = 30 000 F).
export const LIAISONS_ROUTE = {
  "afrique|asie": { coef: 1.5, secondes: 60, nom: "Isthme du Levant" },
  "neige|asie": { coef: 1.75, secondes: 75, nom: "Route d’Eurasie" },
  "asie|ameriques": { coef: 2, secondes: 90, nom: "Pont du Détroit" },
};
const cle = (a, b) => [baseDe(a), baseDe(b)].sort((x, y) => ORDRE.indexOf(x) - ORDRE.indexOf(y)).join("|");      // la route relie les PAYS (via leurs capitales)

// ---------------------------------------------------------------- les prix (FCFA, aller simple) et les durees (secondes)
export const RAPPORT_BATEAU = 0.4;                      // le billet de bateau : 40 % de l'avion, arrondi a 5 000 F
export const SECONDES_AVION = 12;
const arrondi = (x, pas) => Math.round(x / pas) * pas;
export function prixBateau(de, vers) {
  const p = prixVol(de, vers);
  return p ? arrondi(p * RAPPORT_BATEAU, 5000) : 0;
}
export function secondesBateau(de, vers) {
  const p = prixBateau(de, vers);
  return p ? 60 + (p / 5000) * 2 : 0;                   // 100 000 F : 100 s ; 140 000 F : 116 s
}
export const liaisonRoute = (de, vers) => {
  if (!villeValide(de) || !villeValide(vers) || de === vers) return null;
  return memePays(de, vers) ? ROUTE_PAYS : LIAISONS_ROUTE[cle(de, vers)] || null;
};
export function prixPeage(de, vers) {
  const l = liaisonRoute(de, vers);
  return l ? arrondi(REF_HEURE * l.coef, 500) : 0;
}

export function prixTrajet(mode, de, vers) {
  if (!villeValide(de) || !villeValide(vers) || de === vers) return 0;
  if (mode === "avion") return prixVol(de, vers);
  if (mode === "bateau") return prixBateau(de, vers);
  if (mode === "voiture") return prixPeage(de, vers);
  if (mode === "train") return memePays(de, vers) ? arrondi(REF_HEURE * PRIX_TRAIN.coef, 500) : 0;
  return 0;                                             // (la route nationale est gratuite : voir routeExiste)
}
export const routeExiste = (de, vers) => Boolean(villeValide(de) && villeValide(vers) && de !== vers && soeurDe(de) === vers);
export function secondesTrajet(mode, de, vers) {
  if (mode === "route") return routeExiste(de, vers) ? ROUTE_NATIONALE.secondes : 0;
  if (!prixTrajet(mode, de, vers)) return 0;
  if (mode === "avion") return SECONDES_AVION;
  if (mode === "bateau") return secondesBateau(de, vers);
  if (mode === "train") return PRIX_TRAIN.secondes;
  return liaisonRoute(de, vers).secondes;
}
// un trajet existe-t-il avec ce moyen ? (l'avion et le bateau relient toutes les villes ; la voiture, seulement la route)
export const trajetExiste = (mode, de, vers) => (mode === "route" ? routeExiste(de, vers) : prixTrajet(mode, de, vers) > 0);

// tous les trajets au depart d'une ville pour un moyen : [{ vers, nom, emoji, continent, prix, secondes }]
export function trajetsDepuis(mode, de) {
  if (!modeValide(mode) || !villeValide(de)) return [];
  return ORDRE.filter((v) => v !== de && trajetExiste(mode, de, v)).map((v) => ({ mode, vers: v, prix: prixTrajet(mode, de, v), secondes: secondesTrajet(mode, de, v), route: mode === "voiture" ? liaisonRoute(de, v).nom : undefined }));
}

// ---------------------------------------------------------------- les regles
export const DELAI_VOYAGE_MS = 5 * 60000;               // entre deux departs (compte depuis le depart precedent, dans toutes les villes)
export const MARGE_ARRIVEE_MS = 800;                    // tolerance d'horloge quand le navigateur demande l'arrivee
// la voiture qui voyage : une voiture (ni moto, ni velo, ni bateau, ni avion, ni vehicule cache) que l'on possede
export const voyageable = (d) => Boolean(d && !d.cache && d.sorte === "voiture");
