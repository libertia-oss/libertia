// Puissance 4 (7 colonnes, 6 rangees), arbitre par le serveur de la villa.
// Interface commune des jeux de salon : MIN, MAX, nouvelle(n), jouer(etat, joueur, action), vue(etat, joueur), auto(etat, joueur).
export const NOM = "Puissance 4";
export const MIN = 2;
export const MAX = 2;
const COLS = 7;
const RANGS = 6;

export function nouvelle() {
  return { grille: Array.from({ length: COLS }, () => []), tour: 0, coups: 0, dernier: null, ligne: null, fin: null };
}

function gagne(g, c, r, j) {
  const a = (x, y) => (x >= 0 && x < COLS && y >= 0 && y < RANGS ? g[x][y] : undefined);
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const cases = [[c, r]];
    for (const s of [1, -1]) {
      let x = c + dx * s;
      let y = r + dy * s;
      while (a(x, y) === j) { cases.push([x, y]); x += dx * s; y += dy * s; }
    }
    if (cases.length >= 4) return cases;
  }
  return null;
}

export function jouer(etat, joueur, action) {
  if (etat.fin) throw new Error("La partie est finie.");
  if (joueur !== etat.tour) throw new Error("Ce n’est pas votre tour.");
  const c = Number(action?.colonne);
  if (!Number.isInteger(c) || c < 0 || c >= COLS) throw new Error("Colonne inconnue.");
  if (etat.grille[c].length >= RANGS) throw new Error("Cette colonne est pleine.");
  const e = { ...etat, grille: etat.grille.map((col) => [...col]) };
  e.grille[c].push(joueur);
  const r = e.grille[c].length - 1;
  e.coups++;
  e.dernier = { colonne: c, rang: r };
  const l = gagne(e.grille, c, r, joueur);
  if (l) { e.ligne = l; e.fin = { gagnant: joueur, raison: "Quatre alignés !" }; }
  else if (e.coups >= COLS * RANGS) e.fin = { gagnant: null, raison: "Grille pleine : match nul." };
  else e.tour = 1 - joueur;
  return e;
}

export const vue = (etat) => etat;

// Joueur trop lent : une colonne au hasard parmi les jouables (le centre d'abord).
export function auto(etat, joueur, hasard = Math.random) {
  const libres = [3, 2, 4, 1, 5, 0, 6].filter((c) => etat.grille[c].length < RANGS);
  return jouer(etat, joueur, { colonne: libres[Math.floor(hasard() * Math.min(3, libres.length))] });
}

// Un joueur qui laisse passer son temps plusieurs fois de suite sort de la partie : l'autre gagne (le serveur ecrit la raison avec son nom).
export function abandon(etat, joueur) {
  return { ...etat, fin: { gagnant: 1 - joueur, raison: "Un joueur a quitté la partie." } };
}
