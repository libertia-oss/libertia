// Le metier ARCHITECTE (L10). Pur : aucune dependance au serveur, utilisable par le serveur, le client et le banc.
// Un architecte (1) execute les COMMANDES d'autres joueurs (maison neuve, renovation, amenagement) avec le budget du client
// bloque en SEQUESTRE, (2) pose des INFRASTRUCTURES publiques choisies dans un catalogue FIXE, sur des emplacements que le
// serveur valide. Joueurs et clients le NOTENT de 1 a 5 ; la prime attend SEUIL_NOTES notes.
// Argent : rien ne se cree. Le budget du client passe par le sequestre, puis : le prix du catalogue va a la ville (comme un achat),
// les honoraires a l'architecte moins la taxe d'activite ; les materiaux des infrastructures alimentent le FONDS d'architecture,
// et c'est ce fonds (et lui seul, plafonne par jour) qui paie les primes.
import { MAISONS_PRETES } from "./maisons_pretes.js";
import { TAXE_ACTIVITE } from "./economie-libre.js";

// L'interrupteur : le metier n'existe pas tant qu'il vaut false (serveur ET client lisent cette seule constante).
export const ARCHITECTE_ACTIF = false;

// --- reglages « aDecider: true » = valeurs choisies par la session, a confirmer par PYO
export const NIVEAU_ARCHITECTE = 3;            // aDecider: true : niveau de joueur pour devenir architecte (aucun prix)
export const NIVEAU_NOTEUR = 2;                // aDecider: true : niveau minimal pour noter (compte neuf = pas de vote)
export const SEUIL_NOTES = 100;                // aDecider: true : notes avant la prime de reputation
export const PRIME_FAIBLE = 20_000;            // aDecider: true : moyenne de 2 a 3,5
export const PRIME_FORTE = 60_000;             // aDecider: true : moyenne au-dessus de 3,5
export const PRIME_JOUR_MAX = 300_000;         // aDecider: true : total de primes versees par jour (toute la salle) : jamais plus que le fonds
export const PRIME_ARCHITECTE_JOUR_MAX = 100_000;
export const HONORAIRES_MIN = 5_000;           // aDecider: true
export const HONORAIRES_MAX_PART = 1;          // honoraires au plus egaux au prix du catalogue
export const DELAI_LIVRAISON_MS = 48 * 3600_000;   // aDecider: true : passe ce delai, le client est rembourse
export const DELAI_PUBLICATION_MS = 20_000;
export const COMMANDES_OUVERTES_MAX = 3;       // par client
export const CHANTIERS_MAX = 3;                // par architecte, en meme temps
export const OUVRAGES_JOUR_MAX = 6;            // par architecte et par jour
export const OUVRAGES_VILLE_MAX = 400;
export const ESPACE_OUVRAGES = 3;              // metres entre deux ouvrages
export const PORTEE_POSE = 30;                 // l'architecte doit etre a moins de 30 m de l'emplacement
export const PORTEE_VUE = 60;                  // « l'avoir vu » : a moins de 60 m pour noter
export const NOTES_PAUSE_MS = 8_000;           // entre deux notes d'un meme joueur
export const NOTES_JOUR_MAX = 30;
export const SIGNALEMENTS_MASQUE = 5;
export const DISTANCE_PORTE = 9;               // aucun ouvrage a moins de 9 m de l'entree d'un lieu
export const TROTTOIR_LARGEUR = 7;             // le trottoir : de 1,5 m a 7 m du bord de la voie
export const REPUTATION_DEPART = 50;

// --- les prestations d'une commande : un catalogue existant, pas de modelisation libre
export const AMENAGEMENTS = {
  "jardin-parcelle": { nom: "Jardin de parcelle", emoji: "🌿", prix: 60_000 },
  cloture: { nom: "Clôture et portail", emoji: "🚧", prix: 90_000 },
  terrasse: { nom: "Terrasse couverte", emoji: "⛱️", prix: 120_000 },
};
export const RENOVATIONS = {
  peinture: { nom: "Peinture et façade", emoji: "🎨", prix: 40_000 },
  toiture: { nom: "Toiture neuve", emoji: "🏠", prix: 110_000 },
};
export const TYPES = { maison: "Maison neuve", renovation: "Rénovation", amenagement: "Aménagement de parcelle" };
export function catalogueDe(type) {
  if (type === "maison") return Object.fromEntries(MAISONS_PRETES.map((m) => [m.id, { nom: m.nom, emoji: m.emoji, prix: m.prix }]));
  if (type === "renovation") return RENOVATIONS;
  if (type === "amenagement") return AMENAGEMENTS;
  return null;
}

// --- les infrastructures publiques : catalogue FIXE (le prix est le cout des materiaux, paye par l'architecte)
export const INFRASTRUCTURES = {
  banc: { nom: "Banc", emoji: "🪑", cout: 8_000 },
  lampadaire: { nom: "Lampadaire", emoji: "💡", cout: 15_000 },
  fontaine: { nom: "Fontaine", emoji: "⛲", cout: 80_000 },
  "abri-bus": { nom: "Abri de bus", emoji: "🚏", cout: 40_000 },
  jardin: { nom: "Jardinière fleurie", emoji: "🌷", cout: 12_000 },
  "passage-pieton": { nom: "Passage piéton", emoji: "🚸", cout: 10_000 },
  panneau: { nom: "Panneau d’information", emoji: "🪧", cout: 6_000 },
};

// Le prix du catalogue et les honoraires d'un budget : budget = prix + honoraires. Null si le budget est refuse.
export function decouperBudget(prixCatalogue, budget) {
  if (!Number.isFinite(budget) || !Number.isInteger(budget) || !Number.isFinite(prixCatalogue)) return null;
  const honoraires = budget - prixCatalogue;
  if (honoraires < HONORAIRES_MIN || honoraires > Math.round(prixCatalogue * HONORAIRES_MAX_PART)) return null;
  return { prix: prixCatalogue, honoraires };
}
// ce que touche l'architecte : les honoraires moins la taxe d'activite ; la taxe va a la ville
export function paiementArchitecte(honoraires) {
  const taxe = Math.round(honoraires * TAXE_ACTIVITE);
  return { net: honoraires - taxe, taxe };
}

export const moyenne = (somme, nb) => (nb > 0 ? Math.round((somme / nb) * 100) / 100 : 0);
// la prime selon la moyenne ; reputation : variation (moins de 2 etoiles : pas de prime et la reputation baisse)
export function primeSelonMoyenne(moy) {
  if (moy < 2) return { prime: 0, reputation: -5, niveau: "mauvais" };
  if (moy <= 3.5) return { prime: PRIME_FAIBLE, reputation: 1, niveau: "moyen" };
  return { prime: PRIME_FORTE, reputation: 3, niveau: "bon" };
}
export const reputationBornee = (r) => Math.max(0, Math.min(100, Math.round(r)));
export const noteValide = (n) => Number.isInteger(n) && n >= 1 && n <= 5;

// --- la table de la base (propre a l'architecte : aucune table existante n'est touchee). Le serveur la cree au premier usage.
export const SCHEMA_ARCHITECTE = [
  `CREATE TABLE IF NOT EXISTS villa_architecte_ouvrages (
    id TEXT PRIMARY KEY, ville TEXT NOT NULL, architecte INTEGER NOT NULL, nom TEXT NOT NULL, modele TEXT NOT NULL,
    x REAL NOT NULL, z REAL NOT NULL, rot INTEGER NOT NULL DEFAULT 0, cree_le INTEGER NOT NULL,
    retire INTEGER NOT NULL DEFAULT 0, signalements INTEGER NOT NULL DEFAULT 0,
    notes INTEGER NOT NULL DEFAULT 0, somme INTEGER NOT NULL DEFAULT 0, prime INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_archi_ouvrages_ville ON villa_architecte_ouvrages (ville, retire)`,
  `CREATE TABLE IF NOT EXISTS villa_architecte_notes (
    ouvrage TEXT NOT NULL, votant INTEGER NOT NULL, note INTEGER NOT NULL, le INTEGER NOT NULL, PRIMARY KEY (ouvrage, votant)
  )`,
  `CREATE TABLE IF NOT EXISTS villa_architecte_signalements (
    ouvrage TEXT NOT NULL, votant INTEGER NOT NULL, le INTEGER NOT NULL, PRIMARY KEY (ouvrage, votant)
  )`,
];

// --- la validation d'un emplacement, PURE : `plan` = la vue du plan de la ville (this.pv). Rend { ok } ou { ok: false, raison }.
// Regles : dans la ville ; jamais sur la route (ni a moins de 1,5 m), dans l'eau, dans un lieu ou une parcelle, ni pres d'une porte ;
// seulement sur un trottoir (a 7 m au plus de la voie). Un plan qui ne sait pas repondre refuse (jamais d'ouvrage au hasard).
export function emplacementValide(plan, lx, lz) {
  const non = (raison) => ({ ok: false, raison });
  if (!Number.isFinite(lx) || !Number.isFinite(lz)) return non("Emplacement invalide.");
  if (!plan || typeof plan.surVoie !== "function" || !Array.isArray(plan.LIEUX) || !Array.isArray(plan.PARCELLES)) return non("Cette ville n’accepte pas encore d’aménagements.");
  const sud = Number.isFinite(plan.SUD_VILLE) ? plan.SUD_VILLE : 450;
  const ouest = Number.isFinite(plan.BORD_LAGUNE) ? plan.BORD_LAGUNE : 0;
  if (lz < 2 || lz > sud - 2 || lx < ouest + 3 || lx > 398) return non("Hors de la ville : on n’aménage pas dans l’eau ni hors de la commune.");
  if (plan.surVoie(lx, lz, 1.5)) return non("Pas sur la route.");
  if (!plan.surVoie(lx, lz, TROTTOIR_LARGEUR)) return non("Il faut un trottoir, le long d’une voie.");
  for (const l of plan.LIEUX) {
    if (lx > l.x0 - 2 && lx < l.x1 + 2 && lz > l.z0 - 2 && lz < l.z1 + 2) return non("Pas dans un bâtiment ni contre un lieu.");
    if (l.entree && Math.hypot(lx - l.entree.x, lz - l.entree.z) < DISTANCE_PORTE) return non("Trop près d’une porte ou d’une entrée.");
  }
  for (const p of plan.PARCELLES) if (lx > p.x0 - 1.5 && lx < p.x1 + 1.5 && lz > p.z0 - 1.5 && lz < p.z1 + 1.5) return non("Pas devant une parcelle de maison.");
  for (const z of [plan.PRISON, plan.BASSIN, plan.BAIGNADE]) if (z && lx > z.x0 - 2 && lx < z.x1 + 2 && lz > z.z0 - 2 && lz < z.z1 + 2) return non("Zone réservée.");
  if (plan.PISTE_VELO && Math.hypot(lx - plan.PISTE_VELO.cx, lz - plan.PISTE_VELO.cz) < plan.PISTE_VELO.rayon + 12) return non("Zone réservée.");
  return { ok: true };
}
