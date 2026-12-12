// Le Serpent a deux (borne d'arcade) : deux serpents sur la meme grille, trois pommes. On perd en touchant un mur,
// sa propre queue ou l'autre serpent (tete contre tete : les deux perdent). Au bout de 2 minutes, le plus long gagne.
// Le serveur fait avancer la partie (un pas toutes les PAS_MS) : un navigateur ne peut pas tricher ; il dessine.
export const N = 24;
export const PAS_MS = 150;
export const DUREE_MS = 120_000;
export const POMMES = 3;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function nouvelle(alea = Math.random) {
  const s = {
    serpents: [
      { corps: [[5, 12], [4, 12], [3, 12]], dir: [1, 0], prochaine: [1, 0], vivant: true, score: 0 },
      { corps: [[18, 11], [19, 11], [20, 11]], dir: [-1, 0], prochaine: [-1, 0], vivant: true, score: 0 },
    ],
    pommes: [],
    pas: 0,
    fin: null,
  };
  while (s.pommes.length < POMMES) poserPomme(s, alea);
  return s;
}

const occupe = (s, x, y) => s.serpents.some((p) => p.corps.some(([a, b]) => a === x && b === y)) || s.pommes.some(([a, b]) => a === x && b === y);

export function poserPomme(s, alea = Math.random) {
  for (let k = 0; k < 400; k++) {
    const x = Math.floor(alea() * N);
    const y = Math.floor(alea() * N);
    if (!occupe(s, x, y)) { s.pommes.push([x, y]); return; }
  }
}

// Le joueur i veut tourner : seulement d'un quart de tour (pas de demi-tour sur soi).
export function tourner(s, i, d) {
  const p = s.serpents[i];
  if (!p || !p.vivant || !Array.isArray(d)) return false;
  const voulu = DIRS.find(([x, y]) => x === Number(d[0]) && y === Number(d[1]));
  if (!voulu || (voulu[0] === -p.dir[0] && voulu[1] === -p.dir[1])) return false;
  p.prochaine = [...voulu];
  return true;
}

// Un pas de la partie. « ecoule » : ms depuis le debut (pour la fin au temps).
export function avancer(s, alea = Math.random, ecoule = 0) {
  if (s.fin) return s;
  s.pas++;
  const tetes = s.serpents.map((p) => {
    if (!p.vivant) return null;
    p.dir = p.prochaine;
    return [p.corps[0][0] + p.dir[0], p.corps[0][1] + p.dir[1]];
  });
  const mange = tetes.map((t) => (t ? s.pommes.findIndex(([x, y]) => x === t[0] && y === t[1]) : -1));
  s.serpents.forEach((p, i) => {
    if (!tetes[i]) return;
    p.corps.unshift(tetes[i]);
    if (mange[i] >= 0) p.score++;
    else p.corps.pop();
  });
  const manges = new Set(mange.filter((k) => k >= 0));
  s.pommes = s.pommes.filter((_, k) => !manges.has(k));
  // les chocs, apres que les deux ont bouge (tete contre tete : chacun touche l'autre)
  const morts = s.serpents.map((p, i) => {
    if (!p.vivant) return false;
    const [x, y] = p.corps[0];
    if (x < 0 || y < 0 || x >= N || y >= N) return true;
    return s.serpents.some((q, j) => q.corps.some(([a, b], k) => (j !== i || k > 0) && a === x && b === y));
  });
  morts.forEach((m, i) => { if (m) s.serpents[i].vivant = false; });
  while (s.pommes.length < POMMES) poserPomme(s, alea);
  const vivants = s.serpents.map((p, i) => (p.vivant ? i : -1)).filter((i) => i >= 0);
  if (vivants.length < 2) {
    s.fin = { gagnant: vivants.length ? vivants[0] : null, raison: vivants.length ? "L’autre serpent s’est cogné." : "Les deux serpents se sont cognés en même temps." };
  } else if (ecoule >= DUREE_MS) {
    const [a, b] = s.serpents.map((p) => p.corps.length);
    s.fin = { gagnant: a === b ? null : a > b ? 0 : 1, raison: a === b ? "Temps écoulé : égalité !" : "Temps écoulé : le plus long gagne." };
  }
  return s;
}
