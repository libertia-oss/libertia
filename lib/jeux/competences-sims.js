// Les competences facon Sims : on s'entraine sur place, le temps compte, on monte de niveau (5 niveaux, environ 2 heures de
// pratique par niveau). C'est le SERVEUR qui compte le temps (a chaque position recue, si l'on est toujours au bon endroit
// et en seance) : le navigateur ne peut rien declarer lui-meme.
// Elles s'ajoutent aux « competences » des ateliers de la villa (lib/jeux/competences.js), qui restent des diplomes.

export const NIVEAUX = 5;
export const MINUTES_PAR_NIVEAU = 120;
export const PAS_MAX_MS = 25000;            // un ecart de plus de 25 s entre deux positions ne compte pas (onglet en veille...)
export const SEANCE_MAX_MS = 45 * 60_000;   // une seance s'arrete seule au bout de 45 minutes (il faut la relancer)
export const BONUS_PAR_NIVEAU = 0.05;       // +5 % par niveau sur ce que la competence ameliore

// ou : « lieu » (un lieu de la ville), « maison » (sa parcelle ou sa location), ou plusieurs lieux
export const COMPETENCES = {
  cuisine: { nom: "Cuisine", emoji: "👩🏾‍🍳", ou: ["maison", "garba"], texte: "Des plats plus nourrissants (+5 % par niveau)." },
  sport: { nom: "Sport", emoji: "🏋🏾", ou: ["palais-sports", "stade", "piscine"], texte: "Plus d’XP aux séances de sport (+5 % par niveau)." },
  logique: { nom: "Logique", emoji: "🧠", ou: ["esatic", "maison"], texte: "Plus d’argent aux quiz et concours (+5 % par niveau)." },
  charisme: { nom: "Charisme", emoji: "😄", ou: ["alaba", "plage", "late"], texte: "L’amitié grandit plus vite (+5 % par niveau)." },
  mecanique: { nom: "Mécanique", emoji: "🔧", ou: ["garage"], texte: "Réparations moins chères (−5 % par niveau)." },
  musique: { nom: "Musique", emoji: "🎸", ou: ["jeux", "culture"], texte: "Plus de loisirs en jouant et en chantant (+5 % par niveau)." },
  jardinage: { nom: "Jardinage", emoji: "🌱", ou: ["maison"], texte: "Un jardin plus beau, un peu de détente en plus." },
};
export const niveauDe = (minutes) => Math.min(NIVEAUX, Math.floor((minutes || 0) / MINUTES_PAR_NIVEAU));
export const progres = (minutes) => {
  const n = niveauDe(minutes);
  return n >= NIVEAUX ? 1 : ((minutes || 0) - n * MINUTES_PAR_NIVEAU) / MINUTES_PAR_NIVEAU;
};
export const bonus = (minutes) => 1 + BONUS_PAR_NIVEAU * niveauDe(minutes);
// la recompense d'un niveau atteint (argent et XP du jeu)
export const recompense = (niveau) => ({ argent: 5000 * niveau, xp: 25 * niveau });
