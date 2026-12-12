// Le metier de CONCESSIONNAIRE (L11) : un joueur compose des OFFRES a partir des modeles de vehicules qui existent deja
// (aucune 3D nouvelle), les met en stock en payant le PRIX DE GROS, et les vend aux autres joueurs dans la concession.
// Tout est decide par le serveur (villa-serveur/ville-concessionnaire.js) ; ce fichier ne contient que des regles pures,
// partagees avec l'appli du telephone (villa-client/concessionnaire.js) et le banc (outils/essai_concessionnaire.mjs).
//
// L'argent ne vient jamais de nulle part :
//  - mise en stock : le concessionnaire paie le prix de gros a la ville (le « constructeur » : sortie d'argent) ;
//  - vente : l'acheteur paie le prix de l'offre, le concessionnaire recoit ce prix MOINS la taxe d'activite (la taxe va a la ville) ;
//  - retrait d'un invendu : remboursement partiel du prix de gros (le reste est la decote, perdue pour le joueur).
import * as Vie from "./vie.js";
import { TAXE_ACTIVITE } from "./economie-libre.js";
import { personnalisable } from "./vehicules-luxe.js";

// INTERRUPTEUR (cote serveur ET cote client) : true seulement si le banc outils/essai_concessionnaire.mjs est entierement vert.
export const CONCESSIONNAIRE_ACTIF = false;

export const METIER_ID = "concessionnaire";            // l'entree de METIERS (lib/jeux/competences.js) : on le prend comme les autres metiers

// Reglages d'equilibre (aDecider : valeurs choisies par l'auteur, a confirmer par PYO)
export const GROS = { part: 0.8, aDecider: true };                         // prix de gros = 80 % du prix catalogue
export const FOURCHETTE = { min: 0.9, max: 1.3, aDecider: true };         // prix de vente : de 90 % a 130 % du catalogue
export const RETRAIT = { part: 0.5, aDecider: true };                      // invendu retire : on rend 50 % du prix de gros
export const PLAFOND_OFFRES = { n: 5, aDecider: true };                   // offres actives par concessionnaire
export const STOCK_MAX = { n: 5, aDecider: true };                         // unites par offre
export const SEUIL_NOTES = { n: 100, aDecider: true };                     // en dessous, la note est « provisoire » (comme L10 : docs/L10_ARCHITECTE.md)
export const SEUIL_BASSE = { moyenne: 2, aDecider: true };                 // sous cette moyenne (avec assez de notes), la reputation est « mauvaise »
export const DELAI_ACTION_MS = 3000;                                       // entre deux ecritures d'un meme joueur
export const DELAI_VOTE_MS = 2000;
export const HISTORIQUE_MAX = 400;                                         // ventes gardees (pour noter)

// La palette fixe : « origine » garde la teinte du modele ; jamais de couleur libre venue du navigateur.
export const PALETTE = {
  origine: { nom: "Teinte d’origine", hex: null },
  blanc: { nom: "Blanc nacré", hex: "#F3F4F6" },
  noir: { nom: "Noir profond", hex: "#111827" },
  gris: { nom: "Gris métal", hex: "#6B7280" },
  rouge: { nom: "Rouge vif", hex: "#DC2626" },
  bleu: { nom: "Bleu nuit", hex: "#1D4ED8" },
  vert: { nom: "Vert forêt", hex: "#15803D" },
  jaune: { nom: "Jaune soleil", hex: "#EAB308" },
  orange: { nom: "Orange cuivré", hex: "#EA580C" },
};
// Les noms de serie : une liste de mots autorises, jamais de texte libre.
export const SERIES = {
  aucune: "", classique: "Classique", sport: "Sport", prestige: "Prestige", aventure: "Aventure", urbaine: "Urbaine",
  limitee: "Série limitée", soleil: "Édition Soleil", nuit: "Édition Nuit", lagune: "Lagune",
};

// Les modeles qu'un concessionnaire peut vendre : voitures et motos en vente a la concession (ni bateau, ni avion, ni monture,
// ni piece unique ou inestimable : un seul exemplaire existe, il ne se fabrique pas en serie) ; propres a une ville : cette ville seulement.
export function modeleVendable(d, villeId) {
  if (!Vie.enVente(d) || d.monture) return false;
  if (d.sorte !== "voiture" && d.sorte !== "moto") return false;
  if (d.rarete === "unique" || d.rarete === "inestimable") return false;
  return Vie.venduEn(d, villeId);
}
export const modelesVendables = (villeId) => Object.entries(Vie.VEHICULES).filter(([, d]) => modeleVendable(d, villeId)).map(([k]) => k);

export const prixGros = (d) => Math.round(d.prix * GROS.part);
export const fourchetteDe = (d) => ({ min: Math.round(d.prix * FOURCHETTE.min), max: Math.round(d.prix * FOURCHETTE.max) });
export const taxeDe = (prix) => Math.round(prix * TAXE_ACTIVITE);
export const partVendeur = (prix) => prix - taxeDe(prix);
export const remboursementRetrait = (d, stock) => Math.round(prixGros(d) * RETRAIT.part) * Math.max(0, Math.floor(stock));

// Une cle de palette ou de serie : une entree du catalogue lui-meme, jamais un nom du prototype (« constructor »...).
const cle = (catalogue, k) => (typeof k === "string" && Object.hasOwn(catalogue, k) ? k : null);
const entier = (x) => (typeof x === "number" && Number.isFinite(x) && Number.isInteger(x) ? x : null);

// Verifie la demande de creation d'une offre. `type` et `d` : la cle du modele et son entree (lue par entree() par l'appelant). Rend { ok, offre } ou { ok: false, erreur }.
export function offreValide(type, d, villeId, m) {
  if (!d || !modeleVendable(d, villeId)) return { ok: false, erreur: "Ce modèle n’est pas en vente chez les concessionnaires." };
  const couleur = cle(PALETTE, m?.couleur ?? "origine");
  if (!couleur) return { ok: false, erreur: "Couleur inconnue." };
  if (couleur !== "origine" && !personnalisable(type)) return { ok: false, erreur: "Ce modèle n’existe que dans sa teinte d’origine." };
  const serie = cle(SERIES, m?.serie ?? "aucune");
  if (!serie) return { ok: false, erreur: "Nom de série inconnu : choisissez dans la liste." };
  const stock = entier(m?.stock);
  if (stock === null || stock < 1 || stock > STOCK_MAX.n) return { ok: false, erreur: `Le stock doit être de 1 à ${STOCK_MAX.n} exemplaires.` };
  const prix = entier(m?.prix);
  const f = fourchetteDe(d);
  if (prix === null || prix < f.min || prix > f.max) return { ok: false, erreur: "Prix hors de la fourchette autorisée." };
  return { ok: true, offre: { couleur, serie, stock, prix } };
}

// La reputation d'un concessionnaire : { somme, n } -> moyenne, nombre, et si la note est assez solide (SEUIL_NOTES).
export function reputation(note) {
  const n = Math.max(0, Math.floor(note?.n || 0));
  const moyenne = n ? Math.round((note.somme / n) * 10) / 10 : 0;
  return { moyenne, n, provisoire: n < SEUIL_NOTES.n, mauvaise: n >= SEUIL_NOTES.n && moyenne < SEUIL_BASSE.moyenne };
}
// Un vote : 1 a 5 etoiles entieres ; l'acheteur de CETTE vente, une seule fois, jamais pour soi.
export function voteValide(vente, acheteurId, etoiles) {
  const e = entier(etoiles);
  if (e === null || e < 1 || e > 5) return "Une note va de 1 à 5 étoiles.";
  if (!vente || vente.acheteur !== acheteurId) return "Seul l’acheteur peut noter cette vente.";
  if (vente.vendeur === acheteurId) return "On ne se note pas soi-même.";
  if (vente.note) return "Cette vente est déjà notée.";
  return "";
}
