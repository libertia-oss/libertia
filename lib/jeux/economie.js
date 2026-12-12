// L'EQUILIBRE de l'economie du jeu : toutes les regles qui bornent l'argent gagne (plafonds, impots, grades, charges
// de la vie) sont ici, au meme endroit, pour le serveur (qui applique) et pour les bancs / la doc (qui comptent).
// Voir docs/ville-commerciale/ECONOMIE.md pour la logique. Ancre : un petit boulot rapporte ~30 000 F par heure de jeu.
// Rien ici ne retire d'argent deja gagne : les plafonds et impots ne touchent que les gains FUTURS (migration douce).

export const JOUR_MS = 86400000;
export const REF_HEURE = 30000;

// ---------------------------------------------------------------- revenus d'activite (emplois, courses, jeux, IA, primes)
// Un plafond par jour (UTC = heure de Soléra) qui monte avec le niveau, puis un impot progressif sur ce qui est gagne ce jour-la.
export const PLAFOND_ACTIVITE = { base: 400000, parNiveau: 25000, max: 1000000 };
export const plafondActivite = (niveau) => Math.min(PLAFOND_ACTIVITE.max, PLAFOND_ACTIVITE.base + PLAFOND_ACTIVITE.parNiveau * Math.max(0, (niveau || 1) - 1));
export const IMPOT_TRANCHES = [
  { jusqua: 100000, taux: 0 },
  { jusqua: 300000, taux: 0.08 },
  { jusqua: Infinity, taux: 0.15 },
];
// l'impot sur un gain « montant » quand on a deja gagne « deja » aujourd'hui
export function impotActivite(deja, montant) {
  let reste = Math.max(0, montant);
  let bas = Math.max(0, deja);
  let impot = 0;
  for (const t of IMPOT_TRANCHES) {
    if (reste <= 0) break;
    if (bas >= t.jusqua) continue;
    const part = Math.min(reste, t.jusqua - bas);
    impot += part * t.taux;
    reste -= part;
    bas += part;
  }
  return Math.round(impot);
}

// ---------------------------------------------------------------- les grades des metiers (anciennete = services faits)
export const GRADES = [
  { services: 0, coef: 1, nom: "Débutant·e" },
  { services: 40, coef: 1.15, nom: "Confirmé·e" },
  { services: 120, coef: 1.3, nom: "Senior" },
  { services: 300, coef: 1.5, nom: "Expert·e" },
  { services: 600, coef: 1.75, nom: "Maître" },
];
export function gradeDe(services) {
  let g = 0;
  for (let i = 0; i < GRADES.length; i++) if ((services || 0) >= GRADES[i].services) g = i;
  return { rang: g + 1, ...GRADES[g], suivant: GRADES[g + 1]?.services ?? null };
}
export const BONUS_IA_SALAIRE = 0.04;           // par niveau de l'IA, sur les metiers du numerique (au plus +20 %)
export const ENERGIE_MIN_TRAVAIL = 10;          // en dessous : trop fatigue pour travailler
export const FAIM_MIN_TRAVAIL = 5;

// ---------------------------------------------------------------- les jeux et les primes
export const VICTOIRES_PAYEES_JOUR = 15;        // victoires aux jeux de table / salon payees par jour (au-dela : l'XP seulement)
export const ARRESTATIONS_PAYEES_JOUR = 10;     // primes d'arrestation payees par jour
// le braquage de la banque (pirater le coffre) : plus rare et un butin moins gros qu'avant (30 000 F toutes les 8 min)
export const BRAQUAGE = { butin: 25000, pauseBanque: 30 * 60000, pauseJoueur: 15 * 60000 };
export const MICRO_STUDIO_JOUR = 20000;         // ce que les utilisations d'applis rapportent a un studio, par jour

// ---------------------------------------------------------------- les bonus offerts par la ville (types d'entrepreneur)
export const BONUS_VILLE_JOUR = 60000;          // par beneficiaire et par jour
export const ANTI_REVENTE_MS = 3 * JOUR_MS;     // pas de remise « repreneur » sur un bien achete il y a moins de 3 jours

// ---------------------------------------------------------------- les charges de la vie (puits d'argent)
// Prelevees a l'entree et chaque jour : taxe fonciere de la ville sur la parcelle, entretien et assurance des vehicules.
// Jamais plus de 40 % de l'argent en poche d'un coup ; ce qu'on ne peut pas payer est pardonne (pas de dette).
export const CHARGES_ACTIVES = false;   // 29/10 : plus de prelevement quotidien (taxe fonciere + entretien), decision de PYO
export const CHARGES = { foncier: 0.01, entretien: 0.003, plafondPrelevement: 0.4, joursMax: 3 };
export const SANS_ENTRETIEN = new Set(["woro", "velo", "police"]);
export const entretienJour = (prixVehicule) => Math.round((prixVehicule || 0) * CHARGES.entretien);
export const foncierJour = (prixParcelle) => Math.round((prixParcelle || 0) * CHARGES.foncier);

// ---------------------------------------------------------------- bourse et entreprises
export const BOURSE = { impotPlusValue: 0.12, expositionMax: Infinity };      // plus de plafond d'investissement en bourse (decision de PYO, 26/10)
export const IMPOT_SOCIETES = 0.1;              // sur ce qu'une entreprise verse a son proprietaire (caisse encaissee)

// ---------------------------------------------------------------- l'IA (ses gains sont des revenus d'activite)
export const IA = { prix: 150000, amelioration: (n) => 100000 * n };
