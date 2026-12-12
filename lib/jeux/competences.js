// Les COMPETENCES gagnees a la villa : finir tous les defis d'un atelier (cybersecurite, IA et automatisation, dev web...)
// donne la competence correspondante, pour de bon. En ville, elle ouvre des METIERS qui rapportent gros, et deux d'entre elles
// (cybersecurite, IA et automatisation) permettent de pirater la banque. Les metiers « de quartier » (caissier, serveur,
// bibliothecaire...) se prennent sur place, sans diplome, et rapportent moins.

export const COMPETENCES = {
  cybersecurite: { nom: "Cybersécurité", emoji: "🛡️", couleur: "#EF4444", pouvoir: "Pirater la banque, métier d’expert en cybersécurité" },
  "ia-automatisation": { nom: "IA et automatisation", emoji: "🤖", couleur: "#8B5CF6", pouvoir: "Créer ton IA (elle travaille ou pirate pour toi), métier d’ingénieur IA" },
  "machine-learning": { nom: "Machine Learning", emoji: "🧠", couleur: "#EC4899", pouvoir: "Créer ton IA, métier de data scientist" },
  "dev-web": { nom: "Développement web", emoji: "🌐", couleur: "#0EA5E9", pouvoir: "Métier de développeur web" },
  "dev-mobile": { nom: "Développement mobile", emoji: "📱", couleur: "#22C55E", pouvoir: "Métier de développeur mobile" },
  iot: { nom: "IoT", emoji: "📡", couleur: "#F59E0B", pouvoir: "Métier d’ingénieur IoT" },
};
export const PIRATES = ["cybersecurite", "ia-automatisation"];          // ces competences ouvrent le piratage de la banque
export const CREATEURS_IA = ["ia-automatisation", "machine-learning"];  // ... et celles-ci, la creation d'une IA

// salaire : par service au grade 1 (voir Eco.GRADES : jusqu'a +75 % avec l'anciennete) ; pause : entre deux services (ms, mis a
// l'echelle en essai) ; energie : ce qu'un service coute en energie. Equilibre : ~30 000 a 48 000 F par heure pour un metier de
// quartier, ~90 000 a 130 000 F pour un metier du numerique (diplome), voir docs/ville-commerciale/ECONOMIE.md.
export const METIERS = {
  // de quartier : sur place, sans diplome
  caissier: { nom: "Caissier·ère", emoji: "🛒", lieu: "supermarche", salaire: 500, xp: 6, pause: 60000, energie: 4, ou: "Supermarché Treich’Prix" },
  serveur: { nom: "Serveur·se", emoji: "🍹", lieu: "alaba", salaire: 680, xp: 8, pause: 60000, energie: 4, ou: "Espace Cascade" },
  cuisinier: { nom: "Cuisinier·ère", emoji: "🍛", lieu: "garba", salaire: 600, xp: 7, pause: 60000, energie: 4, ou: "Garba de Tantie Awa" },
  marchand: { nom: "Marchand·e", emoji: "🧺", lieu: "marche", salaire: 480, xp: 5, pause: 60000, energie: 4, ou: "Marché de Soléra" },
  pompiste: { nom: "Pompiste", emoji: "⛽", lieu: "station", salaire: 510, xp: 5, pause: 60000, energie: 4, ou: "Station-service" },
  infirmier: { nom: "Infirmier·ère", emoji: "🩺", lieu: "chu", salaire: 800, xp: 10, pause: 60000, energie: 5, ou: "CHU de Soléra" },
  mecanicien: { nom: "Mécanicien·ne", emoji: "🔧", lieu: "garage", salaire: 760, xp: 9, pause: 60000, energie: 5, ou: "Garage Auto Soléra" },
  bibliothecaire: { nom: "Bibliothécaire", emoji: "📚", lieu: "esatic", salaire: 620, xp: 9, pause: 60000, energie: 4, ou: "Bibliothèque de l’Institut Horizon" },
  concessionnaire: { nom: "Concessionnaire", emoji: "🚘", lieu: "concession", salaire: 520, xp: 8, pause: 60000, energie: 4, ou: "Concession Lagune Motors" },   // (L11 : offres de vehicules, voir lib/jeux/concessionnaire.js)
  // qualifies : il faut la competence ; on travaille de partout (le telephone, l'ordinateur de la maison)
  // (decision de PYO, 29/10 : retour aux salaires du 25/10, un service toutes les 5 h, hors plafond du jour et hors impot)
  "dev-web": { nom: "Développeur web", emoji: "🌐", competence: "dev-web", salaire: 500000, xp: 25, pause: 18000000, energie: 6 },
  "dev-mobile": { nom: "Développeur mobile", emoji: "📱", competence: "dev-mobile", salaire: 500000, xp: 25, pause: 18000000, energie: 6 },
  iot: { nom: "Ingénieur IoT", emoji: "📡", competence: "iot", salaire: 550000, xp: 28, pause: 18000000, energie: 6 },
  cyber: { nom: "Expert en cybersécurité", emoji: "🛡️", competence: "cybersecurite", salaire: 750000, xp: 35, pause: 18000000, energie: 6 },
  "ingenieur-ia": { nom: "Ingénieur IA", emoji: "🤖", competence: "ia-automatisation", salaire: 800000, xp: 38, pause: 18000000, energie: 6 },
  "data-scientist": { nom: "Data scientist", emoji: "🧠", competence: "machine-learning", salaire: 750000, xp: 35, pause: 18000000, energie: 6 },
};

// l'IA qu'on cree : elle part en mission (travail ou piratage), revient avec un gain
export const IA = {
  prix: 150000,
  missions: {
    freelance: { nom: "Missions en ligne", emoji: "💼", duree: 1800000, gain: [18000, 30000], xp: 20 },
    veille: { nom: "Veille et automatisation", emoji: "🔎", duree: 600000, gain: [3000, 5000], xp: 10 },
  },
  niveauMax: 5, amelioration: (n) => 100000 * n,
};
export const niveauIA = (xp) => Math.min(IA.niveauMax, 1 + Math.floor(xp / 80));

// le piratage de la banque : bonus de butin selon la competence et l'IA
export function bonusPiratage(competences, ia) {
  let k = 1;
  if (competences?.cybersecurite) k += 0.3;
  if (competences?.["ia-automatisation"]) k += 0.2;
  if (ia) k += 0.1 * (ia.niveau || 1);
  return k;
}

// apres avoir quitte un poste (metier ou police), on attend 5 h avant d'en prendre un autre (sinon : un poste a 800 000 F, on le quitte, on en reprend un, etc.)
export const DELAI_REEMBAUCHE_MS = 5 * 3600_000;
