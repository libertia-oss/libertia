// Les recompenses du President, les virements (Ways et banque), l'espace Late et la giga fete.
// Le MEME fichier sert au navigateur (affichage) et au serveur (c'est lui qui decide et qui paie).
// Toutes les heures sont en UTC (c'est aussi l'heure de Soléra).

// ---------------------------------------------------------------- la giga fete du 24 octobre 2026
export const FETE = {
  nom: "Giga fête de l’espace Laté",
  jour: "2026-10-24",
  ouverture: Date.UTC(2026, 9, 24, 19, 30),          // les portes s'ouvrent a tous
  debut: Date.UTC(2026, 9, 24, 20, 0),
  fin: Date.UTC(2026, 9, 24, 23, 0),
  prime: 300000,                                      // offerts a chaque personne presente (une seule fois)
};
export const phaseFete = (t = Date.now()) => (t < FETE.ouverture ? "avant" : t < FETE.debut ? "ouvert" : t < FETE.fin ? "encours" : "finie");
// les lieux de la fete : le casino (espace Late) et l'ile
export const LIEUX_FETE = ["late", "ile-late"];

// ---------------------------------------------------------------- l'espace Late
export const LATE_MIN = 1_000_000;                    // il faut au moins 1 000 000 F sur son compte
export const accesLate = (argent, t = Date.now(), admin = false) => admin || argent >= LATE_MIN || phaseFete(t) === "ouvert" || phaseFete(t) === "encours";

// ---------------------------------------------------------------- les recompenses du President
export const PRESIDENT = "Le Président";
export const NUMERO1 = {
  cle: "numero1-2026-10-24",
  prime: 500000,
  categories: [
    { id: "forbes", nom: "le plus riche de la ville", emoji: "💰" },
    { id: "entrepreneurs", nom: "meilleur entrepreneur", emoji: "🏢" },
    { id: "traders", nom: "meilleur trader", emoji: "📈" },
    { id: "xp", nom: "joueur le plus expérimenté", emoji: "⭐" },
  ],
};
export const ASSIDU = { jour: "2026-10-24", connexions: 3, minutes: 30, prime: 100000, ecartMs: 120000 };   // 3 connexions + 30 min dans la journee
export const PIONNIERS = { max: 30, prime: 200000 };                                                          // les 30 premiers a prendre un emploi
export const PARTICIPATION = [
  { n: 60, prime: 25000, titre: "Participant·e régulier·ère" },       // n : le score (objectifs x15, jours de suite x10, ateliers x20, amis x5)
  { n: 150, prime: 50000, titre: "Participant·e assidu·e" },
  { n: 300, prime: 100000, titre: "Pilier de la ville" },
];
export const IDEE = { prime: 500000, minCar: 40, maxCar: 800, categories: ["Jeu", "Ville", "Métiers", "Argent", "Graphismes", "Autre"] };

// ---------------------------------------------------------------- les virements
// Ways : l'argent mobile du jeu (par numero de telephone). Banque : par numero de compte.
export const CANAUX = {
  ways: { nom: "Ways", emoji: "📲", max: 500000, jour: 2000000, frais: 0.01 },
  banque: { nom: "Virement bancaire", emoji: "🏦", max: 1e12, jour: 1e12, frais: 0.003 },
};
const BASE = 10000000;
const groupes = (s) => s.replace(/(\d{2})(?=\d)/g, "$1 ");
export const numeroWays = (id) => `07 ${groupes(String(BASE + Number(id)))}`;
export const compteBancaire = (id) => `CI93 TREI ${String(Number(id)).padStart(6, "0")} ${String((Number(id) * 37 + 11) % 97).padStart(2, "0")}`;
// retrouve le membre d'un numero Ways ou d'un compte (null si le numero ne veut rien dire)
export function idDeNumero(texte) {
  const brut = String(texte || "").toUpperCase().replace(/[\s+\-.]/g, "");
  let m = /^CI93TREI(\d{6})(\d{2})$/.exec(brut);
  if (m) { const id = Number(m[1]); return (id * 37 + 11) % 97 === Number(m[2]) ? id : null; }
  m = /^(?:225)?07(\d{8})$/.exec(brut) || /^(\d{8})$/.exec(brut);
  if (m) { const id = Number(m[1]) - BASE; return id > 0 && id < 9000000 ? id : null; }
  return null;
}
export const fraisVirement = (canal, montant) => Math.ceil(montant * (CANAUX[canal]?.frais || 0));
