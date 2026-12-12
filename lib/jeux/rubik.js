// Logique du Rubik's cube 3x3, partagee par le cube 3D du navigateur ET par le serveur, qui rejoue
// le melange et les coups de l'etudiant pour verifier qu'un temps envoye correspond bien a un cube resolu.
//
// Le cube = 26 petits cubes (« cubies ») aux coordonnees entieres -1, 0, 1. Chaque cubie porte ses
// autocollants : une direction (normale entiere) et une couleur (la face d'origine : U D L R F B).
// Tourner une couche = faire pivoter de 90 degres, en nombres entiers, tous les cubies de cette couche.
// Aucun arrondi, aucune ambiguite : le navigateur anime, mais la verite est ici.
//
// Reperes (ceux de la scene 3D) : x vers la droite (R), y vers le haut (U), z vers l'avant (F).
// Notation standard : R L U D F B, suivies de ' (sens inverse) ou 2 (demi-tour) ; M E S pour les tranches.

const NORMALES = { U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1] };

// axe, couche, sens (+1 = quart de tour direct autour de l'axe, regle de la main droite)
export const COUPS = {
  R: ["x", 1, -1], L: ["x", -1, 1], U: ["y", 1, -1], D: ["y", -1, 1], F: ["z", 1, -1], B: ["z", -1, 1],
  M: ["x", 0, 1], E: ["y", 0, 1], S: ["z", 0, -1],
};

export function cubeResolu() {
  const cubies = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (!x && !y && !z) continue;
        const autocollants = [];
        for (const [face, n] of Object.entries(NORMALES)) {
          if ((n[0] && n[0] === x) || (n[1] && n[1] === y) || (n[2] && n[2] === z)) autocollants.push({ n: [...n], c: face });
        }
        cubies.push({ id: cubies.length, p: [x, y, z], a: autocollants });
      }
    }
  }
  return cubies;
}

const INDICE = { x: 0, y: 1, z: 2 };

// Quart de tour d'un vecteur entier autour d'un axe, sens +1 ou -1.
export function pivoter(v, axe, sens) {
  const [x, y, z] = v;
  if (axe === "x") return sens > 0 ? [x, -z, y] : [x, z, -y];
  if (axe === "y") return sens > 0 ? [z, y, -x] : [-z, y, x];
  return sens > 0 ? [-y, x, z] : [y, -x, z];
}

export function lireCoup(texte) {
  const m = /^([RLUDFBMES])(2|'|’)?$/.exec(String(texte).trim());
  if (!m) throw new Error(`Coup inconnu : ${texte}`);
  const [axe, couche, sens] = COUPS[m[1]];
  const fois = m[2] === "2" ? 2 : 1;
  return { nom: m[1] + (m[2] ? (m[2] === "2" ? "2" : "'") : ""), axe, couche, sens: m[2] === "'" || m[2] === "’" ? -sens : sens, fois };
}

// Applique un coup (texte ou objet) : renvoie les ids des cubies qui ont bouge.
export function tourner(cubies, coup) {
  const c = typeof coup === "string" ? lireCoup(coup) : coup;
  const i = INDICE[c.axe];
  const bouges = [];
  for (const q of cubies) {
    if (q.p[i] !== c.couche) continue;
    for (let k = 0; k < c.fois; k++) {
      q.p = pivoter(q.p, c.axe, c.sens);
      for (const a of q.a) a.n = pivoter(a.n, c.axe, c.sens);
    }
    bouges.push(q.id);
  }
  return bouges;
}

export function estResolu(cubies) {
  const vu = {};
  for (const q of cubies) {
    for (const a of q.a) {
      const cle = a.n.join(",");
      if (vu[cle] === undefined) vu[cle] = a.c;
      else if (vu[cle] !== a.c) return false;
    }
  }
  return true;
}

export function lireSuite(texte) {
  return String(texte || "").trim().split(/\s+/).filter(Boolean);
}

// Melange de n coups, sans deux coups de suite sur le meme axe (comme en competition).
export function melanger(n = 22, hasard = Math.random) {
  const faces = ["R", "L", "U", "D", "F", "B"];
  const axe = { R: "x", L: "x", U: "y", D: "y", F: "z", B: "z" };
  const suite = [];
  let dernierAxe = "";
  while (suite.length < n) {
    const f = faces[Math.floor(hasard() * 6)];
    if (axe[f] === dernierAxe) continue;
    dernierAxe = axe[f];
    suite.push(f + ["", "'", "2"][Math.floor(hasard() * 3)]);
  }
  return suite;
}

// Le nombre de coups UTILES d'une suite : les coups qui s'annulent (R puis R', R L R' L'...) ne comptent pas. Sur un meme axe, les tours
// de couches differentes se melangent librement : on additionne les quarts de tour couche par couche, puis on recommence tant
// que des coups voisins s'annulent. Sert a refuser la « solution » qui n'est que le melange a l'envers (22 coups).
const AXE_DE = { R: "x", L: "x", M: "x", U: "y", D: "y", E: "y", F: "z", B: "z", S: "z" };
export function coupsEffectifs(suite) {
  let coups = [];
  for (const t of suite) {
    const m = /^([RLUDFBMES])(2|'|’)?$/.exec(String(t).trim());
    if (m) coups.push({ axe: AXE_DE[m[1]], couche: m[1], q: m[2] === "2" ? 2 : m[2] ? 3 : 1 });
  }
  for (let change = true; change;) {
    change = false;
    const sortie = [];
    for (let i = 0; i < coups.length;) {
      let j = i;
      const net = {};
      while (j < coups.length && coups[j].axe === coups[i].axe) { net[coups[j].couche] = ((net[coups[j].couche] || 0) + coups[j].q) % 4; j++; }
      const run = Object.entries(net).filter(([, q]) => q).map(([couche, q]) => ({ axe: coups[i].axe, couche, q }));
      if (run.length !== j - i) change = true;
      sortie.push(...run);
      i = j;
    }
    coups = sortie;
  }
  return coups.length;
}

// Verification complete, cote serveur : le melange puis les coups de l'etudiant doivent resoudre le cube.
export function verifier(melange, coups) {
  const cube = cubeResolu();
  for (const m of melange) tourner(cube, m);
  if (estResolu(cube)) return false;
  for (const c of coups) tourner(cube, c);
  return estResolu(cube);
}
