// Les dettes : on peut emprunter a la banque, payer des interets, et finir endette. Partage serveur / navigateur.
// - Le pret est plafonne : 30 % de la fortune (au moins 1 000 000 F, au plus 500 000 000 F), dette comprise.
// - Interets simples : 3 % du capital par jour (24 h reelles).
// - Tant qu'on doit de l'argent, la banque preleve 40 % de chaque gain (salaire, ventes, mission...), interets d'abord.
// - La dette est retiree de la fortune du classement Forbes : on peut etre a moins que zero.
export const TAUX_JOUR = 0.03;
export const PRELEVEMENT = 0.4;
export const PRET_MIN = 100_000;
export const PLAFOND_MIN = 1_000_000;
export const NIVEAU_PRET = 3;                      // pas de pret avant le niveau 3 (comme les envois d'argent) : un compte neuf ne repart pas avec 1 000 000 F de la banque
export const PLAFOND_MAX = 500_000_000;
export const PART_FORTUNE = 0.3;
export const JOUR_MS = 24 * 3600_000;
// le pret est a rembourser en entier sous 14 jours ; passe ce delai, la banque saisit (argent, puis vehicules les plus chers) et rachete a 60 % du prix
export const ECHEANCE_MS = 14 * JOUR_MS;
export const VALEUR_SAISIE = 0.6;

export const plafondPret = (fortune) => Math.max(PLAFOND_MIN, Math.min(PLAFOND_MAX, Math.floor(Math.max(0, fortune) * PART_FORTUNE)));
export const detteVide = () => ({ capital: 0, interets: 0, maj: 0, echeance: 0 });
export const propre = (d) => (d && Number.isFinite(d.capital) && d.capital > 0 ? { capital: Math.floor(d.capital), interets: Math.max(0, Math.floor(d.interets || 0)), maj: d.maj || 0, echeance: d.echeance || 0 } : detteVide());
// les interets courus jusqu'a maintenant (modifie d et le rend)
export function courir(d, maintenant) {
  if (d.capital > 0) {
    const jours = Math.max(0, maintenant - (d.maj || maintenant)) / JOUR_MS;
    d.interets = Math.floor(d.interets + d.capital * TAUX_JOUR * jours);
  }
  d.maj = maintenant;
  return d;
}
export const total = (d) => (d ? d.capital + d.interets : 0);
// rembourse « montant » (les interets d'abord) ; rend ce qui a vraiment ete paye
export function rembourser(d, montant) {
  const pris = Math.max(0, Math.min(Math.floor(montant), total(d)));
  const surInterets = Math.min(pris, d.interets);
  d.interets -= surInterets;
  d.capital -= pris - surInterets;
  return pris;
}
