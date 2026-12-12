// Les paris entre joueurs, en argent du JEU seulement (jamais d'argent reel, rien ne se retire).
// Un pari porte sur la PROCHAINE partie entre les deux joueurs a un jeu dont le serveur connait le resultat. Les deux
// mises sont bloquees par le serveur (sequestre) des que l'adversaire accepte les conditions ; le gagnant de la partie
// remporte le pot (moins 5 % pour la ville). Match nul, ou pas de partie dans les 30 minutes : chacun est rembourse.
// Tout s'arrete si la variable PARIS_ACTIFS n'est pas a « 1 » (serveur de la villa).

export const JEUX_PARIS = {
  echecs: { nom: "Échecs", emoji: "♟️" },
  dames: { nom: "Dames", emoji: "⚪" },
  p4: { nom: "Puissance 4", emoji: "🔴" },
  ludo: { nom: "Ludo", emoji: "🎲" },
  cartes: { nom: "Huit américain", emoji: "🃏" },
  quartiers: { nom: "Quartiers", emoji: "🏘️" },
  "serpent-duel": { nom: "Serpent à deux", emoji: "🐍" },
  combat: { nom: "Boxe (ring)", emoji: "🥊" },
};
export const MISE_MIN = 1000;
export const MISE_MAX = 500000;
export const COMMISSION = 0.05;
export const DUREE_MS = 30 * 60_000;           // la partie doit avoir lieu dans les 30 minutes
export const OFFRE_MS = 2 * 60_000;            // une proposition non acceptee expire au bout de 2 minutes
export const MAX_EN_COURS = 3;                 // paris en cours par joueur
export const conditions = (jeu, mise) => [
  `Le pari porte sur votre PROCHAINE partie de ${JEUX_PARIS[jeu]?.nom || jeu} l’un contre l’autre, dans les 30 minutes.`,
  `Chacun mise ${mise.toLocaleString("fr-FR")} F d’argent du jeu, bloqués par le serveur dès l’acceptation.`,
  `Le gagnant remporte le pot, moins ${COMMISSION * 100} % pour la ville. Match nul ou pas de partie à temps : chacun est remboursé.`,
  "Argent du jeu seulement : rien ne s’échange en argent réel, rien ne se retire. Un pari accepté ne s’annule pas.",
];
