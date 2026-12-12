// L'ECONOMIE LIBRE : plus de maximum d'entreprises, de postes ni de changements de type, mais du vrai RISQUE en echange.
// Tout est decide par le serveur (villa-serveur/ville-economie.js) ; les regles et les chiffres d'equilibre sont ici, au meme
// endroit, pour le serveur (qui applique), les bancs (qui comptent) et la doc (docs/ECONOMIE_LIBRE.md).
//
// 1. Une entreprise a des CHARGES chaque heure (salaires, loyer, entretien, taxe d'activite). Ses ventes dependent de la
//    CONJONCTURE de son secteur (crises, booms) et de SINISTRES (cambriolage, panne, controle fiscal). Si la caisse passe
//    sous zero, c'est une DETTE ; au-dela d'un seuil, c'est la FAILLITE : les biens et le compte de l'entreprise sont saisis.
// 2. Un poste a des HORAIRES et un OBJECTIF par jour. Manquer l'objectif : avertissement, dernier avertissement, LICENCIEMENT.

export const HEURE_MS = 3600000;
export const JOUR_MS = 86400000;

const bruit = (k, s) => { const x = Math.sin(k * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
// une petite empreinte stable d'un texte (type d'entreprise, identifiant) pour varier les graines
export const empreinte = (t) => { let h = 7; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };

// ---------------------------------------------------------------- les entreprises : charges, conjoncture, sinistres, faillite
// Les charges sont une part du revenu nominal horaire (capital x 0,4 % x niveau) ; elles montent plus vite que le revenu avec le
// niveau (exposant 1,25) : une grosse entreprise gagne plus MAIS exige une meilleure conjoncture pour rester a flot.
export const CHARGES = { salaires: 0.22, loyer: 0.1, entretien: 0.08, exposantNiveau: 1.25 };
export const TAXE_ACTIVITE = 0.05;               // 5 % du chiffre d'affaires, preleves en plus de l'impot sur les societes a l'encaissement
export const SEUIL_FAILLITE_H = 36;              // la faillite tombe quand la dette depasse 36 h de revenu nominal
export const ALERTE_FAILLITE = 0.5;              // averti a la moitie du seuil
export const DELAI_APRES_FAILLITE_MS = 24 * HEURE_MS;       // pas de nouvelle entreprise pendant 24 h
export const LIQUIDATION = 0.5;                  // les biens saisis sont vendus a 50 % de la valeur de l'entreprise
export const HEURES_MAX_RATTRAPAGE = 14 * 24;    // au plus 14 jours de charges d'un coup (un joueur parti longtemps ne retrouve pas un gouffre sans fond)

export const revenuNominal = (capital, niveau) => Math.round(capital * 0.004 * niveau);
export function chargesHoraires(capital, niveau) {
  const nominal = capital * 0.004;
  const k = Math.pow(Math.max(1, niveau), CHARGES.exposantNiveau);
  const salaires = Math.round(nominal * CHARGES.salaires * k);
  const loyer = Math.round(nominal * CHARGES.loyer * k);
  const entretien = Math.round(nominal * CHARGES.entretien * k);
  return { salaires, loyer, entretien, total: salaires + loyer + entretien };
}
export const seuilFaillite = (capital, niveau) => Math.round(revenuNominal(capital, niveau) * SEUIL_FAILLITE_H);

// La conjoncture d'un secteur : un coefficient par bloc de 8 h, le meme pour toutes les entreprises du secteur (une crise touche
// tout le monde), tire de la graine secrete du serveur. ~12 % de crises (x 0,15 a 0,4), ~12 % de booms (x 1,4 a 1,8), le reste
// entre x 0,6 et x 1,25. Moyenne ~ 0,93. " i " est l'indice d'heure (temps / 1 h).
export const BLOC_CONJONCTURE_H = 8;
export function conjoncture(type, i, graine = 0) {
  const bloc = Math.floor(i / BLOC_CONJONCTURE_H);
  const s = empreinte(type) + (graine % 100003) * 0.0137;
  const r = bruit(bloc, s + 1.7);
  const q = bruit(bloc, s + 9.1);
  if (r < 0.12) return 0.15 + 0.25 * q;
  if (r > 0.88) return 1.4 + 0.4 * q;
  return 0.6 + 0.65 * q;
}
export const etatConjoncture = (c) => (c < 0.45 ? "crise" : c > 1.3 ? "boom" : "normale");
// un petit ecart propre a chaque entreprise (+-8 %)
export const ecartPropre = (bid, i, graine = 0) => 0.92 + 0.16 * bruit(i, empreinte(bid) + (graine % 977));

// Les sinistres : chaque jour une entreprise a 3 % de chances d'en subir un, qui coute de 12 a 24 h de revenu nominal.
export const SINISTRES = [
  { id: "cambriolage", nom: "Cambriolage", emoji: "🥷" },
  { id: "panne", nom: "Panne de matériel", emoji: "⚡" },
  { id: "controle", nom: "Contrôle fiscal", emoji: "🧾" },
  { id: "incendie", nom: "Début d’incendie", emoji: "🔥" },
];
export const CHANCE_SINISTRE_JOUR = 0.03;
export function sinistre(bid, jourIndex, graine = 0) {
  const s = empreinte(bid) + (graine % 100003) * 0.0137;
  if (bruit(jourIndex, s + 3.3) >= CHANCE_SINISTRE_JOUR) return null;
  const S = SINISTRES[Math.floor(bruit(jourIndex, s + 5.5) * SINISTRES.length)];
  return { ...S, heures: Math.round(12 + 12 * bruit(jourIndex, s + 8.8)) };
}

// ---------------------------------------------------------------- les postes : horaires, objectifs, avertissements, licenciement
// Les horaires sont en heure de Solera (UTC). " fin " < " debut " : le poste passe minuit (infirmier de nuit).
export const HORAIRES = {
  caissier: [7, 19], serveur: [11, 23], cuisinier: [6, 16], marchand: [6, 18], pompiste: [6, 22], infirmier: [18, 6], mecanicien: [7, 18], bibliothecaire: [8, 18],
};
export const HORAIRE_DEFAUT = [6, 22];
export const OBJECTIF_JOUR = { quartier: 6, numerique: 1 };       // services par jour a tenir (un metier du numerique : un service toutes les 5 h)
export const AVERTISSEMENTS = ["Avertissement", "Dernier avertissement"];
export const MANQUES_AVANT_RENVOI = 3;            // le 3e jour manque est un licenciement
export const SERIE_POUR_PARDON = 2;               // 2 jours reussis de suite effacent un avertissement
export const JOURS_JUGES_MAX = 3;                 // au plus 3 jours manques comptes d'un coup (longue absence)
export const RENVOI_DELAI_MS = 24 * HEURE_MS;     // licencie : pas de reprise de CE poste avant 24 h (et 5 h avant tout autre : voir competences.js)
export const GRADE_APRES_RENVOI = 0.5;            // l'anciennete du poste perdu est divisee par deux
export const SERVICES_NUMERIQUES_JOUR = 5;        // au plus 5 services de metiers du numerique payes par jour, tous postes confondus (aucune multiplication par les postes)

export function horaireDe(id, M) {
  const h = HORAIRES[id] || (M?.competence ? [0, 24] : HORAIRE_DEFAUT);
  return { debut: h[0], fin: h[1] };
}
export const objectifDe = (M) => (M?.competence ? OBJECTIF_JOUR.numerique : OBJECTIF_JOUR.quartier);
// l'heure (0..23,99) est-elle dans l'horaire ?
export function dansHoraire(heure, { debut, fin }) {
  if (debut === 0 && fin === 24) return true;
  return debut < fin ? heure >= debut && heure < fin : heure >= debut || heure < fin;
}
export const heureDe = (t) => (t % JOUR_MS) / HEURE_MS;
export const texteHoraire = ({ debut, fin }) => (debut === 0 && fin === 24 ? "à toute heure" : `de ${debut} h à ${fin} h`);

// Juge les jours ecoules d'un poste. " poste " : { id, depuis, faits: { jour, n }, avert, serie } ; " jours " : ceux qui viennent de
// se terminer, dans l'ordre (chaque jour : { jour, n } ou n services faits). Rend { avert, serie, renvoye, evenements } sans
// modifier le poste. Le jour d'embauche n'est jamais juge.
export function jugerJours(poste, jours, objectif) {
  let avert = poste.avert || 0;
  let serie = poste.serie || 0;
  let manques = 0;
  const evenements = [];
  for (const j of jours.slice(-JOURS_JUGES_MAX)) {
    if (j.n >= objectif) {
      serie++;
      if (serie >= SERIE_POUR_PARDON && avert > 0) { avert--; serie = 0; evenements.push({ type: "pardon", jour: j.jour }); }
    } else {
      serie = 0;
      avert++;
      manques++;
      if (avert >= MANQUES_AVANT_RENVOI) { evenements.push({ type: "renvoi", jour: j.jour, n: j.n }); return { avert, serie, renvoye: true, manques, evenements }; }
      evenements.push({ type: "avertissement", jour: j.jour, n: j.n, rang: avert });
    }
  }
  return { avert, serie, renvoye: false, manques, evenements };
}

// ---------------------------------------------------------------- le type d'entrepreneur (plus de limite d'un changement par jour)
export const ANTI_SPAM_TYPE_MS = 3000;           // seulement un garde-fou technique entre deux changements
