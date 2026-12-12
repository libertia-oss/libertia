// Les activites du MONDE des pays, vues comme de petits jeux d'adresse : chaque repere d'activite a un GENRE (peche, tir, vitesse, saut, eau, balade,
// spectacle), et chaque genre un geste, un texte et un gain. Donnees pures, partagees par le navigateur (le jeu) et le serveur (les limites).
// Le serveur ne croit jamais le score envoye : il le borne a 0..3, exige d'etre sur place, impose un delai et passe par la limite de gains du jour.
export const GENRES = {
  peche: { emoji: "🎣", verbe: "Ferrer", titre: "Pêche", aide: "Ferrez quand le flotteur est dans la zone verte.", gain: 140, xp: 12 },
  tir: { emoji: "🎯", verbe: "Tirer", titre: "Tir", aide: "Tirez quand le viseur passe sur la cible.", gain: 160, xp: 14 },
  arc: { emoji: "🏹", verbe: "Décocher", titre: "Tir à l'arc", aide: "Bandez l'arc et décochez quand la flèche vise le centre (zone verte).", gain: 170, xp: 15 },
  vitesse: { emoji: "🏁", verbe: "Passer", titre: "Course", aide: "Passez la vitesse au bon moment (zone verte).", gain: 180, xp: 16 },
  saut: { emoji: "🪂", verbe: "Sauter", titre: "Saut", aide: "Déclenchez le saut au meilleur instant.", gain: 170, xp: 15 },
  eau: { emoji: "🌊", verbe: "Glisser", titre: "Sport nautique", aide: "Prenez la vague au bon moment.", gain: 150, xp: 13 },
  balade: { emoji: "🥾", verbe: "Avancer", titre: "Balade", aide: "Gardez le bon rythme : appuyez dans la zone verte.", gain: 110, xp: 10 },
  spectacle: { emoji: "🎟️", verbe: "Parier", titre: "Spectacle et jeux", aide: "Misez juste : appuyez dans la zone verte.", gain: 120, xp: 10 },
};
const DE = (g, ids) => Object.fromEntries(ids.split(" ").map((i) => [i, g]));
export const GENRE_DE = {
  ...DE("peche", "peche-pier peche-mangrove peche-lagune peche-lac peche-glace peche-fjord peche-barrage peche-baie bateau"),
  ...DE("tir", "tir biathlon"),
  ...DE("arc", "tir-arc"),
  ...DE("vitesse", "quad moto-cross moto kart speedway drift touge keirin motoneige luge ski hippodrome course-chameaux rodeo chiens cheval ecuries"),
  ...DE("saut", "parapente parachute elastique saut cascade escalade montgolfiere telepherique"),
  ...DE("eau", "surf jetski voile rafting plongee plongee-glace plage"),
  ...DE("balade", "randonnee volcan safari belvedere aurore mine golf parc"),
  ...DE("spectacle", "marche-or casino stade foot studios karaoke sauna onsen patinoire"),
};
export const genreDe = (id) => (Object.hasOwn(GENRE_DE, id) ? GENRE_DE[id] : "balade");
export const DELAI_MS = 25000;       // entre deux parties d'un meme joueur
export const PORTEE = 40;            // il faut etre a moins de 40 m du repere
// le gain pour un score de 0 a 3 (le serveur calcule : le navigateur n'annonce que le score)
export const gainDe = (genre, score) => { const G = Object.hasOwn(GENRES, genre) ? GENRES[genre] : GENRES.balade; const s = Math.max(0, Math.min(3, Math.floor(Number(score) || 0))); return { argent: Math.round(G.gain * s), xp: Math.round(G.xp * (0.4 + s * 0.3)), score: s }; };
// ---------------------------------------------------------------- les COURSES chronometrees sur les circuits du monde (quad, moto-cross, karting, luge...)
// On passe toutes les portes du circuit (rayon PORTE_R) ; sur un ovale on revient a la porte de depart, sur une piste ouverte on finit a l'autre bout.
// Le serveur suit les portes passees d'apres les positions qu'il recoit (jamais d'apres le navigateur) et refuse un temps impossible.
export const PORTE_R = 18;
export const VITESSE_MAX = 45;          // m/s : plus vite que ca, le tour est impossible
export const VITESSE_PAR = 16;          // m/s (~58 km/h) : le temps de reference
export function scoreCourse(longueur, ms) {
  const s = ms / 1000; const par = longueur / VITESSE_PAR;
  if (!(s > 0) || s < longueur / VITESSE_MAX) return -1;            // impossible
  return s <= par ? 3 : s <= par * 1.5 ? 2 : s <= par * 4 ? 1 : 0;
}
