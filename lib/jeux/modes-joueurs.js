// L15 : « un jeu dans le jeu ». Les joueurs CREENT des modes, mais n'ecrivent JAMAIS de code : un mode est une simple FICHE (JSON) qui
// choisit une BRIQUE deja ecrite et verifiee par le serveur (une piste de course chronometree, un stand de tir), regle des curseurs BORNES,
// et porte un titre et une description FILTRES (texte affiche, jamais execute). Le MEME fichier sert au navigateur (formulaire, apercu) et
// au serveur (villa-serveur/ville-modes-joueurs.js), qui REVALIDE tout : le navigateur peut envoyer n'importe quoi.
//
// Economie : aucune creation d'argent. La mise de chaque participant entre dans une cagnotte tenue par le serveur ; a la fin, la cagnotte
// est repartie (bareme choisi dans une liste FIXE) moins la taxe d'activite existante et la commission bornee du createur. Tout est
// arrondi a l'entier inferieur, le reste va au premier : somme des parts + commission + taxe = cagnotte, au franc pres.
import * as C from "./courses-pays.js";
import * as S from "./stand-tir.js";
import * as VV from "./villes.js";
import * as EL from "./economie-libre.js";
import { entree, squelette } from "./surs.js";

// L'interrupteur du lancement : `true` SEULEMENT si le banc est entierement vert et qu'une partie complete a deux joueurs est verifiee.
export const MODES_JOUEURS_ACTIF = false;

// ---------------------------------------------------------------- les bornes (tout ce qui vient du navigateur y passe)
export const LIMITES = {
  titre: { min: 3, max: 40 },
  description: { max: 280 },
  essais: { min: 1, max: 3 },                 // tentatives par joueur ; la meilleure compte
  joueurs: { min: 1, max: 8 },                // un mode a mise demande au moins 2 joueurs (sinon on se rembourse a soi-meme moins la taxe)
  mise: { min: 500, max: 20000 },             // 0 (sans mise, pour le plaisir) ou entre ces deux nombres
  fenetreMin: { min: 2, max: 10 },            // minutes de jeu une fois la partie lancee
  attenteS: { min: 30, max: 180 },            // secondes d'attente des joueurs avant le lancement
  chiffresMax: 5,                             // un titre ou une description ne contient pas de numero de telephone (6 chiffres ou plus)
};
export const COMMISSION_MAX = 5;              // pour cent de la cagnotte au createur (aDecider : PYO peut la baisser ou la couper)
export const aDecider = true;
export const TAXE = EL.TAXE_ACTIVITE;         // la taxe d'activite existante (5 %), versee a la ville
export const MAX_ACTIFS = 3;                  // modes actifs par createur
export const DELAI_CREATION_MS = 5 * 60000;   // entre deux creations
export const VIE_INUTILISE_MS = 14 * 86400000; // un mode que personne n'a joue pendant 14 jours disparait
export const SEUIL_SIGNALEMENTS = 3;          // signalements de joueurs DIFFERENTS qui masquent le mode
export const PARTIES_PAR_SALLE = 6;           // parties en cours en meme temps dans une ville

// les baremes : parts en pour cent, de la 1re place aux suivantes (liste FIXE, jamais envoyee par le navigateur)
export const BAREMES = {
  "gagnant": { nom: "Le gagnant prend tout", parts: [100] },
  "70-30": { nom: "70 % / 30 %", parts: [70, 30] },
  "60-30-10": { nom: "60 % / 30 % / 10 %", parts: [60, 30, 10] },
  "50-30-20": { nom: "50 % / 30 % / 20 %", parts: [50, 30, 20] },
};

// ---------------------------------------------------------------- le catalogue des briques (types qui existent deja et ont leurs bancs)
// Nouveau type : seulement une epreuve DEJA ecrite qui se laisse parametrer sans reecriture. Non inclus (a noter dans docs/L15) : natation et
// velo (leur arrivee paie des gains fixes dans vie.js), concours de maths, parcours a pied, chasse aux objets, survie, duel.
export const TYPES = {
  course: { id: "course", nom: "Course chronométrée", emoji: "🏁", sens: "bas", aide: "Un circuit de points de passage, des tours chronométrés : le plus rapide gagne." },
  tir: { id: "tir", nom: "Tir sur cibles", emoji: "🎯", sens: "haut", aide: "Une séance au stand de tir (cibles de carton, disques, assiettes) : le plus gros score gagne." },
};
export const IDS_TYPES = Object.keys(TYPES);

// la ville d'un stand (le stand tient le role « stand » ou « stand2 » de sa ville)
const VILLE_DU_STAND = (() => {
  const t = {};
  for (const [ville, v] of Object.entries(VV.VILLES)) for (const r of [v.roles?.stand, v.roles?.stand2]) if (r && Object.hasOwn(S.STANDS, r)) t[r] = ville;
  return t;
})();

// les lieux d'un type : { id, nom, emoji, ville, tours | cibles } ; JAMAIS de coordonnees (le serveur les prend dans ses listes)
export function lieuxDe(type) {
  if (type === "course") return C.IDS_PISTES.map((id) => { const p = C.PISTES[id]; return { id, nom: p.nom, emoji: p.emoji, ville: p.ville, tours: p.tours }; });
  if (type === "tir") return S.IDS_STANDS.filter((id) => VILLE_DU_STAND[id]).map((id) => { const s = S.STANDS[id]; return { id, nom: s.nom, emoji: s.emoji, ville: VILLE_DU_STAND[id], cibles: s.cibles }; });
  return [];
}
export function lieuDe(type, id) {
  const t = entree(TYPES, type);
  if (!t) return null;
  return lieuxDe(type).find((l) => l.id === id) || null;
}

// ---------------------------------------------------------------- le filtre des textes (titre, description)
const CHIFFRES = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", "$": "s", "!": "i" };
// mots refuses (insultes, sexe, haine, drogue, violence) : comptes comme MOTS entiers ; ceux de 5 lettres ou plus aussi « colles » (p.u.t.a.i.n)
const MOTS = [
  "putain", "pute", "merde", "connard", "connasse", "con", "salope", "salaud", "encule", "enculer", "nique", "niquer", "ntm", "fdp", "pd", "pedale",
  "batard", "bite", "couille", "couilles", "chier", "chiotte", "bordel", "cul", "baise", "baiser", "branler", "sexe", "sexy", "porno", "porn", "nu", "nue", "nude",
  "viol", "violer", "pedophile", "pedo", "nazi", "hitler", "negre", "nigger", "nigga", "bougnoule", "youpin", "suicide", "tuer", "drogue", "cocaine", "heroine", "weed",
  "fuck", "fucking", "shit", "bitch", "asshole", "dick", "cunt", "rape", "whore", "slut",
];
const MOTS_COLLES = MOTS.filter((x) => x.length >= 5);
const LIEN = /(https?:|ftp:|www\.|:\/\/|\b[a-z0-9-]+\.(com|fr|net|org|io|me|ly|gg|tv|ci|app|xyz|info|co|link|site|online|shop|club)\b|@[a-z0-9_]{2,}|discord|whatsapp|telegram|snapchat|\bsnap\b|insta|tiktok|youtube|facebook|\bwa\.me\b|\bt\.me\b|\bbit\.ly\b)/;

const aplatir = (texte) => squelette(texte).replace(/[0134578@$!]/g, (c) => CHIFFRES[c] || c);
const mots = (texte) => aplatir(texte).split(/[^a-z]+/).filter(Boolean);

// -> { ok: true, texte } (nettoye : espaces reduits) ou { ok: false, erreur }. `noms` : les noms des AUTRES joueurs connus ; `pseudo` : le sien (permis).
export function filtrerTexte(brut, { max = 280, min = 0, noms = [], pseudo = "" } = {}) {
  if (typeof brut !== "string") return { ok: false, erreur: "Texte invalide." };
  const texte = brut.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]/g, " ").replace(/\s+/g, " ").trim();
  if (texte.length < min) return { ok: false, erreur: `Trop court (${min} signes au moins).` };
  if (texte.length > max) return { ok: false, erreur: `Trop long (${max} signes au plus).` };
  if (/[<>`\\{}]/.test(texte)) return { ok: false, erreur: "Caractères interdits (< > ` \\ { })." };
  const brutSq = squelette(texte);
  if (LIEN.test(brutSq)) return { ok: false, erreur: "Pas de lien ni de réseau social dans un texte." };
  const chiffres = (texte.match(/[0-9٠-٩０-９]/g) || []).length;
  if (chiffres > LIMITES.chiffresMax) return { ok: false, erreur: "Pas de numéro de téléphone (5 chiffres au plus)." };
  const m = mots(texte);
  const interdits = new Set(MOTS);
  if (m.some((x) => interdits.has(x))) return { ok: false, erreur: "Un mot de ce texte n’est pas permis." };
  const colle = m.join("");
  if (MOTS_COLLES.some((x) => colle.includes(x))) return { ok: false, erreur: "Un mot de ce texte n’est pas permis." };
  // le nom d'un AUTRE joueur (mot entier de 3 lettres ou plus, ou nom colle)
  const soi = mots(pseudo).join("");
  for (const nom of noms) {
    const n = mots(nom).join("");
    if (n.length < 3 || n === soi) continue;
    if (m.includes(n) || (n.length >= 5 && colle.includes(n))) return { ok: false, erreur: "Ne citez pas un autre joueur dans un mode." };
  }
  return { ok: true, texte };
}

// ---------------------------------------------------------------- la fiche
const entier = (v, min, max) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null);

// Valide une fiche venue du navigateur. Rend { ok: true, fiche } avec UNIQUEMENT les champs connus, ou { ok: false, erreur }.
export function validerFiche(brut, { noms = [], pseudo = "" } = {}) {
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return { ok: false, erreur: "Fiche invalide." };
  const type = typeof brut.type === "string" ? brut.type : "";
  if (!entree(TYPES, type)) return { ok: false, erreur: "Type de mode inconnu." };
  const lieu = lieuDe(type, typeof brut.lieu === "string" ? brut.lieu : "");
  if (!lieu) return { ok: false, erreur: "Lieu inconnu." };
  const essais = entier(brut.essais, LIMITES.essais.min, LIMITES.essais.max);
  if (essais === null) return { ok: false, erreur: "Nombre d’essais invalide (1 à 3)." };
  let tours = null;
  if (type === "course") { tours = entier(brut.tours, 1, lieu.tours); if (tours === null) return { ok: false, erreur: `Nombre de tours invalide (1 à ${lieu.tours}).` }; }
  const mise = entier(brut.mise, 0, LIMITES.mise.max);
  if (mise === null || (mise > 0 && mise < LIMITES.mise.min)) return { ok: false, erreur: `Mise invalide (0, ou de ${LIMITES.mise.min} à ${LIMITES.mise.max}).` };
  const min = entier(brut.joueursMin, LIMITES.joueurs.min, LIMITES.joueurs.max);
  const max = entier(brut.joueursMax, LIMITES.joueurs.min, LIMITES.joueurs.max);
  if (min === null || max === null || max < min) return { ok: false, erreur: "Nombre de joueurs invalide (1 à 8, maximum au moins égal au minimum)." };
  if (mise > 0 && min < 2) return { ok: false, erreur: "Un mode avec mise demande au moins 2 joueurs." };
  const bareme = typeof brut.bareme === "string" ? brut.bareme : "";
  if (!entree(BAREMES, bareme)) return { ok: false, erreur: "Barème inconnu." };
  const commission = entier(brut.commission, 0, COMMISSION_MAX);
  if (commission === null) return { ok: false, erreur: `Commission invalide (0 à ${COMMISSION_MAX} %).` };
  if (mise === 0 && commission > 0) return { ok: false, erreur: "Sans mise, pas de commission." };
  const fenetreMin = entier(brut.fenetreMin, LIMITES.fenetreMin.min, LIMITES.fenetreMin.max);
  if (fenetreMin === null) return { ok: false, erreur: "Durée de jeu invalide (2 à 10 minutes)." };
  const attenteS = entier(brut.attenteS, LIMITES.attenteS.min, LIMITES.attenteS.max);
  if (attenteS === null) return { ok: false, erreur: "Temps d’attente invalide (30 à 180 secondes)." };
  const t = filtrerTexte(brut.titre, { min: LIMITES.titre.min, max: LIMITES.titre.max, noms, pseudo });
  if (!t.ok) return { ok: false, erreur: `Titre : ${t.erreur}` };
  const d = filtrerTexte(brut.description ?? "", { max: LIMITES.description.max, noms, pseudo });
  if (!d.ok) return { ok: false, erreur: `Description : ${d.erreur}` };
  return { ok: true, fiche: { type, lieu: lieu.id, ville: lieu.ville, tours, essais, joueursMin: min, joueursMax: max, mise, bareme, commission, fenetreMin, attenteS, titre: t.texte, description: d.texte } };
}

// ---------------------------------------------------------------- la cagnotte
// Repartit la cagnotte `pot` entre `n` arrives (classes du 1er au dernier). Rend { taxe, commission, parts: [..n], net } avec
// taxe + commission + somme(parts) = pot, au franc pres. Moins d'arrives que de parts : on prend les premieres parts, renormalisees.
export function repartir(pot, bareme, n, commissionPct) {
  const P = Number.isFinite(pot) && pot > 0 ? Math.floor(pot) : 0;
  const b = entree(BAREMES, bareme);
  const k = Math.max(0, Math.min(Number.isInteger(n) ? n : 0, b ? b.parts.length : 0));
  const taxe = Math.floor(P * TAXE);
  const c = Number.isInteger(commissionPct) ? Math.max(0, Math.min(COMMISSION_MAX, commissionPct)) : 0;
  const commission = Math.floor(P * c / 100);
  if (!b || k === 0) return { taxe: 0, commission: 0, parts: [], net: 0, rembourse: true };
  const net = P - taxe - commission;
  const somme = b.parts.slice(0, k).reduce((a, x) => a + x, 0);
  const parts = b.parts.slice(0, k).map((x) => Math.floor(net * x / somme));
  parts[0] += net - parts.reduce((a, x) => a + x, 0);
  return { taxe, commission, parts, net, rembourse: false };
}

// classe les resultats { id, score, t } : course = temps le plus bas, tir = score le plus haut ; a egalite, le premier arrive
export function classer(type, resultats) {
  const sens = entree(TYPES, type)?.sens === "bas" ? 1 : -1;
  return resultats.filter((r) => r && Number.isFinite(r.score)).sort((a, b) => sens * (a.score - b.score) || a.t - b.t);
}

export const noteValide = (n) => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;
export const moyenne = (somme, n) => (n > 0 ? Math.round((somme / n) * 10) / 10 : 0);

// ---------------------------------------------------------------- le schema : des tables PROPRES (aucune table existante n'est touchee)
export const SCHEMA_MODES = [
  `CREATE TABLE IF NOT EXISTS villa_modes_joueurs (
    id TEXT PRIMARY KEY,
    createur_id INTEGER NOT NULL,
    createur_nom TEXT NOT NULL,
    fiche TEXT NOT NULL,
    etat TEXT NOT NULL,
    cree_le INTEGER NOT NULL,
    derniere_partie INTEGER NOT NULL,
    parties INTEGER NOT NULL DEFAULT 0,
    signalements INTEGER NOT NULL DEFAULT 0,
    note_somme INTEGER NOT NULL DEFAULT 0,
    note_n INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS villa_modes_createur ON villa_modes_joueurs (createur_id, etat)`,
  `CREATE TABLE IF NOT EXISTS villa_modes_notes (
    mode_id TEXT NOT NULL,
    membre_id INTEGER NOT NULL,
    note INTEGER NOT NULL,
    PRIMARY KEY (mode_id, membre_id)
  )`,
  `CREATE TABLE IF NOT EXISTS villa_modes_signalements (
    mode_id TEXT NOT NULL,
    membre_id INTEGER NOT NULL,
    motif TEXT NOT NULL,
    quand INTEGER NOT NULL,
    PRIMARY KEY (mode_id, membre_id)
  )`,
  `CREATE TABLE IF NOT EXISTS villa_modes_scores (
    mode_id TEXT NOT NULL,
    membre_id INTEGER NOT NULL,
    nom TEXT NOT NULL,
    score INTEGER NOT NULL,
    quand INTEGER NOT NULL,
    PRIMARY KEY (mode_id, membre_id)
  )`,
  `CREATE TABLE IF NOT EXISTS villa_modes_interdits (
    membre_id INTEGER PRIMARY KEY,
    raison TEXT NOT NULL,
    quand INTEGER NOT NULL
  )`,
];
