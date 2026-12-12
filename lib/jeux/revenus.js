// Les NOUVEAUX MOYENS DE GAGNER DE L'ARGENT (etape 3 de l'economie libre) : contrats, livraisons de coursier, location a l'agence
// (sa maison, ses vehicules), concours. Tout est decide par le serveur (villa-serveur/ville-revenus.js). Chaque revenu a un RISQUE
// ou un COUT, un plafond, et passe par les plafonds d'activite du jour quand il s'agit d'un travail : voir docs/ECONOMIE_LIBRE.md.
// Repere : un petit boulot rapporte ~30 000 a 48 000 F par heure de jeu (lib/jeux/economie.js).

const bruit = (k, s) => { const x = Math.sin(k * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
export const HEURE_MS = 3600000;
export const JOUR_MS = 86400000;

// ---------------------------------------------------------------- les contrats (missions payees, avec risque d'echec)
// duree : minutes de jeu ; paie : francs si reussi ; echec : probabilite d'echec au niveau 1 ; amende : ce que coute un echec ; energie : fatigue.
export const CONTRATS = {
  releve: { nom: "Relevé de compteurs", emoji: "📋", duree: 5, paie: 3500, echec: 0, amende: 0, energie: 5 },
  inventaire: { nom: "Inventaire d’entrepôt", emoji: "📦", duree: 10, paie: 7600, echec: 0.05, amende: 1500, energie: 7 },
  audit: { nom: "Audit de sécurité", emoji: "🛡️", duree: 20, paie: 18700, echec: 0.15, amende: 4000, energie: 9 },
  chantier: { nom: "Chantier express", emoji: "🏗️", duree: 30, paie: 35300, echec: 0.25, amende: 6000, energie: 12 },
  cargaison: { nom: "Cargaison sensible", emoji: "🚚", duree: 45, paie: 76700, echec: 0.4, amende: 10000, energie: 14 },
};
export const CONTRATS_PAR_JOUR = 12;             // au plus 12 contrats commences par jour
export const BONUS_NIVEAU_CONTRAT = 0.005;       // -0,5 point d'echec par niveau du joueur (au plus -10 points)
export const ROTATION_CONTRATS_MS = 2 * HEURE_MS;
// 4 contrats sur 5 sont proposes a la fois, tires avec le creneau de 2 h
export function offresContrats(maintenant) {
  const s = Math.floor(maintenant / ROTATION_CONTRATS_MS);
  const ids = Object.keys(CONTRATS);
  const absent = Math.floor(bruit(s, 3.7) * ids.length);
  return ids.filter((_, i) => i !== absent);
}
export const chanceEchec = (id, niveau) => Math.max(0, CONTRATS[id].echec - Math.min(0.1, BONUS_NIVEAU_CONTRAT * Math.max(0, (niveau || 1) - 1)));

// ---------------------------------------------------------------- le coursier (livrer un colis d'un lieu a un autre, dans les temps)
export const COURSIER = {
  lieux: ["supermarche", "marche", "gare", "galerie", "station", "chu", "garage", "esatic", "port", "alaba", "garba"],
  base: 1000, parMetre: 8, vitesse: 2.2,        // francs ; metres par seconde (a pied) pour fixer le delai
  marge: 90000,                                 // 90 s de plus que le trajet a pied
  retardPaie: 0.5,                              // livre en retard : moitie de la paie ; au-dela du double du delai : echec
  amende: 1000, pause: 4 * 60000,               // une livraison toutes les 4 minutes au plus
  rotation: 10 * 60000, offres: 3, distanceMin: 60,
};
export function paieCoursier(distance) { return COURSIER.base + Math.round(COURSIER.parMetre * distance); }
export const delaiCoursier = (distance) => Math.round(distance / COURSIER.vitesse * 1000) + COURSIER.marge;

// ---------------------------------------------------------------- l'agence de location (sa maison secondaire, ses vehicules)
export const AGENCE = {
  tauxVehicule: 0.004, tauxMaison: 0.006,       // du prix, par jour, pour un locataire (avant taux d'occupation)
  occupation: [0.3, 1],                         // part des jours ou quelqu'un loue (tiree chaque jour)
  plafondObjetJour: 150000, plafondJour: 400000,// par objet et par joueur, par jour
  accrualJours: 3,                              // au plus 3 jours de loyers d'un coup
  chanceAvarie: 0.04, coutAvarie: 0.03,         // par jour : 4 % de chances d'une avarie qui coute 3 % du prix du vehicule
  commission: 0.1,                              // l'agence garde 10 %
};
export function loyerAgence(kind, prix, ref, jourIndex) {
  const taux = kind === "maison" ? AGENCE.tauxMaison : AGENCE.tauxVehicule;
  const s = (ref.length * 7.7) % 50;
  const occ = AGENCE.occupation[0] + (AGENCE.occupation[1] - AGENCE.occupation[0]) * bruit(jourIndex, s + 1.1);
  const brut = Math.min(AGENCE.plafondObjetJour, prix * taux * occ);
  const avarie = kind === "vehicule" && bruit(jourIndex, s + 6.6) < AGENCE.chanceAvarie ? Math.round(prix * AGENCE.coutAvarie) : 0;
  return { net: Math.round(brut * (1 - AGENCE.commission)), avarie, occupation: Math.round(occ * 100) };
}

// ---------------------------------------------------------------- les concours (le grand quiz : on mise, les meilleurs se partagent la cagnotte)
export const CONCOURS = {
  creneau: 2 * HEURE_MS,                        // un concours toutes les 2 h
  ouvert: 15 * 60000,                           // on peut s'inscrire pendant 15 minutes
  duree: 25 * 60000,                            // le resultat tombe 25 minutes apres l'ouverture
  mise: 5000, questions: 5, minimum: 3,         // en dessous de 3 participants : tout le monde est rembourse
  parts: [0.5, 0.3, 0.2], ville: 0.1,           // 90 % de la cagnotte aux 3 premiers (50/30/20), 10 % a la ville
  matieres: ["maths", "culture", "reseau", "algo", "anglais"],
};
export const creneauConcours = (maintenant) => Math.floor(maintenant / CONCOURS.creneau);
export const debutConcours = (c) => c * CONCOURS.creneau;
