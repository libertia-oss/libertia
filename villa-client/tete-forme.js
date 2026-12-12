// Tete 3D d'apres photo : une tete de base DENSE (plus de 6 000 sommets) est deformee par les 478 points 3D de MediaPipe
// (redresses de face, voir visage3d.js) : largeur de machoire, menton, pommettes, front, nez (arete, largeur, longueur),
// yeux, bouche, levres, rapport hauteur/largeur du crane... Chaque sommet suit les points voisins (interpolation par
// fonctions radiales, noyau r, avec un peu de lissage) : le relief de la personne se lit de face, de 3/4 et de profil.
// Les normales sont recalculees. Rien de FLAME, DECA ni 3DMM : le « visage moyen » est le modele canonique de MediaPipe
// (Apache 2.0, voir visage-canonique.js) et la tete de base est generee ici (CC0 par construction).
import { BufferAttribute, BufferGeometry, Float32BufferAttribute } from "three";
import { CANONIQUE } from "./visage-canonique.js";
import { N_POINTS, OVALE } from "./visage3d.js";

// ---------------------------------------------------------------- le visage moyen, dans le repere de la tete
// Meme normalisation que visage3d.redresser : pommettes a ±0,0775 m, yeux en (0, 0), pommettes a z = 0,02.
export const LARGEUR_VISAGE = 0.155;
const IRIS_D = [468, 469, 470, 471, 472], IRIS_G = [473, 474, 475, 476, 477];
let CANON = null;
export function canonique() {
  if (CANON) return CANON;
  const s = atob(CANONIQUE);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const q = new Int16Array(b.buffer);
  const P = [];
  for (let i = 0; i < 468; i++) P.push([q[i * 3] / 1000, q[i * 3 + 1] / 1000, q[i * 3 + 2] / 1000]);
  const k = LARGEUR_VISAGE / Math.hypot(P[454][0] - P[234][0], P[454][1] - P[234][1]);
  const yeux = [33, 133, 362, 263].reduce((c, i) => [c[0] + P[i][0] / 4, c[1] + P[i][1] / 4], [0, 0]);
  const zJoues = (P[234][2] + P[454][2]) / 2;
  const F = new Float32Array(N_POINTS * 3);
  P.forEach(([x, y, z], i) => { F[i * 3] = (x - yeux[0]) * k; F[i * 3 + 1] = (y - yeux[1]) * k; F[i * 3 + 2] = (z - zJoues) * k + 0.02; });
  // l'iris : un anneau autour du milieu de l'oeil, un peu en avant
  const iris = (ids, anneau) => {
    const c = [0, 0, 0];
    for (const i of anneau) for (let a = 0; a < 3; a++) c[a] += F[i * 3 + a] / anneau.length;
    F.set([c[0], c[1], c[2] + 0.003], ids[0] * 3);
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy], n) => F.set([c[0] + dx * 0.0058, c[1] + dy * 0.0058, c[2] + 0.003], ids[n + 1] * 3));
  };
  iris(IRIS_D, [33, 133, 159, 145, 160, 144, 158, 153]);
  iris(IRIS_G, [263, 362, 386, 374, 385, 380, 387, 373]);
  CANON = F;
  return F;
}

// ---------------------------------------------------------------- la tete de base (ellipsoide sculpte), repere de la tete
const DEMI = { a: 0.0775, b: 0.115, c: 0.095 };
const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const borne = (x, a, b) => Math.min(b, Math.max(a, x));
// theta : 0 = sommet du crane, PI = dessous du menton ; phi : 0 = devant, ±PI = derriere
function pointBase(theta, phi) {
  const st = Math.sin(theta), ct = Math.cos(theta);
  const dx = st * Math.sin(phi), dy = ct, dz = st * Math.cos(phi);
  // le bas de la tete est plus plein qu'un ellipsoide (machoire), sinon le menton finit en pointe
  const plein = ct < 0 ? Math.pow(st, 0.62) / (st || 1) : 1;
  let x = DEMI.a * dx * plein, y = DEMI.b * dy * (dy > 0 ? 0.9 : 1), z = DEMI.c * dz * plein * (dz < 0 ? 1.06 : 1);
  const bas = lisse(0.1, 1, -y / DEMI.b);
  x *= 1 - 0.2 * bas;
  z += (z > 0 ? 0.012 * bas : -0.006 * bas);
  if (y < -0.07) z -= (z > 0 ? 0.02 : 0) * lisse(-0.07, -0.115, y);
  return [x, y, z];
}
// la profondeur de la face avant de la tete de base en (x, y) (sert a attacher les points du visage moyen)
function zAvant(x, y) {
  const ct = borne((y > 0 ? y / 0.9 : y) / DEMI.b, -1, 1);
  const st = Math.sqrt(1 - ct * ct);
  const plein = ct < 0 ? Math.pow(st, 0.62) / (st || 1) : 1;
  const bas = lisse(0.1, 1, -y / DEMI.b);
  const rx = DEMI.a * st * plein * (1 - 0.2 * bas);
  if (Math.abs(x) >= rx) return 0;
  let z = DEMI.c * st * plein * Math.sqrt(1 - (x / rx) ** 2) + 0.012 * bas;
  if (y < -0.07) z -= 0.02 * lisse(-0.07, -0.115, y);
  return z;
}

// ---------------------------------------------------------------- les points d'appui : visage (478 points) + crane (ancres)
// Chaque point d'appui a une position sur la tete de base (depart) et une position cible (la personne).
// Les points de l'iris ne sont pas des appuis (ils flottent derriere les paupieres) ; le visage entier compte un peu moins
// que son centre : on garde un point sur deux sur les zones de peau lisse (joues, front) pour limiter le systeme.
const SANS_APPUI = new Set([...IRIS_D, ...IRIS_G]);
// les points qu'on garde toujours (contour, yeux, sourcils, nez, levres, menton, joues, front)
const CLES = [
  ...OVALE, 33, 133, 159, 145, 160, 144, 158, 153, 362, 263, 386, 374, 385, 380, 387, 373, 7, 163, 246, 161, 249, 390, 466, 388,
  70, 63, 105, 66, 107, 336, 296, 334, 293, 300, 46, 53, 52, 65, 276, 283, 282, 295,
  168, 6, 197, 195, 5, 4, 1, 2, 98, 327, 129, 358, 48, 278, 64, 294, 19, 94, 125, 141, 354, 370,
  61, 291, 0, 13, 14, 17, 37, 267, 39, 269, 40, 270, 84, 314, 91, 321, 181, 405, 146, 375, 78, 308, 191, 415, 80, 310, 82, 312, 87, 317, 88, 318,
  152, 175, 199, 200, 50, 280, 205, 425, 187, 411, 123, 352, 116, 345, 9, 8, 151, 108, 337, 172, 397, 136, 365, 58, 288, 132, 361, 93, 323,
];
let APPUIS_VISAGE = null;
function appuisVisage() {
  if (APPUIS_VISAGE) return APPUIS_VISAGE;
  const C = canonique();
  const ids = [...new Set(CLES)].filter((i) => !SANS_APPUI.has(i));
  // le reste : echantillonnage du point le plus eloigne (couverture reguliere de la peau lisse), jusqu'a 300 points
  const dist = new Float64Array(468).fill(Infinity);
  const maj = (i) => { for (let j = 0; j < 468; j++) dist[j] = Math.min(dist[j], Math.hypot(C[i * 3] - C[j * 3], C[i * 3 + 1] - C[j * 3 + 1], C[i * 3 + 2] - C[j * 3 + 2])); };
  ids.forEach(maj);
  while (ids.length < 300) {
    let best = -1, bd = -1;
    for (let j = 0; j < 468; j++) if (!SANS_APPUI.has(j) && dist[j] > bd) { bd = dist[j]; best = j; }
    ids.push(best); maj(best);
  }
  const depart = ids.map((i) => [C[i * 3], C[i * 3 + 1], zAvant(C[i * 3], C[i * 3 + 1])]);
  APPUIS_VISAGE = { ids, depart };
  return APPUIS_VISAGE;
}
const dansPoly = (poly, x, y) => {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if ((poly[i][1] > y) !== (poly[j][1] > y) && x < ((poly[j][0] - poly[i][0]) * (y - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) r = !r;
  }
  return r;
};
// ancres du crane : une grille grossiere de la tete de base, hors du visage (ovale du visage moyen)
let ANCRES = null;
function ancres() {
  if (ANCRES) return ANCRES;
  const C = canonique();
  const ovale = OVALE.map((i) => [C[i * 3] * 1.12, C[i * 3 + 1] * 1.04]);
  const L = [];
  const lat = 11, lon = 22;
  for (let i = 0; i <= lat; i++) {
    const th = (i / lat) * Math.PI;
    for (let j = 0; j < lon; j++) {
      const ph = -Math.PI + (j / lon) * Math.PI * 2;
      const p = pointBase(th, ph);
      if (p[2] > 0.0 && dansPoly(ovale, p[0], p[1])) continue;      // c'est le visage : il est deja appuye par ses points
      if (i === 0 || i === lat) { if (j) continue; }                 // les pôles ne comptent qu'une fois
      L.push(p);
    }
  }
  ANCRES = L;
  return L;
}

// ---------------------------------------------------------------- la forme du crane d'apres le visage
// Rien de la photo ne montre l'arriere du crane : il suit les proportions du visage (largeur, hauteur du front, machoire),
// avec une profondeur qui croit moins vite que la largeur (un visage large n'a pas un crane proportionnellement plus long).
export function gabarit(F) {
  const C = canonique();
  const dx = (a, b, T) => Math.abs(T[a * 3] - T[b * 3]);
  const sxHaut = dx(454, 234, F) / dx(454, 234, C);
  const sxBas = dx(397, 172, F) / dx(397, 172, C);
  const syHaut = borne(F[10 * 3 + 1] / C[10 * 3 + 1], 0.75, 1.3);
  const syBas = borne(F[152 * 3 + 1] / C[152 * 3 + 1], 0.8, 1.25);
  const sz = Math.pow(sxHaut, 0.55) * Math.pow((syHaut + syBas) / 2, 0.25);
  // nez : saillie reelle par rapport au visage moyen (sert aussi au corps / aux lunettes)
  const nez = (F[1 * 3 + 2] - F[234 * 3 + 2]) / (C[1 * 3 + 2] - C[234 * 3 + 2]);
  return { sxHaut, sxBas, syHaut, syBas, sz: borne(sz, 0.82, 1.2), nez, largeur: dx(454, 234, F), hauteur: F[10 * 3 + 1] - F[152 * 3 + 1] };
}

// ---------------------------------------------------------------- interpolation par fonctions radiales (noyau r + terme affine)
// Les points d'appui de DEPART sont toujours les memes (visage moyen + ancres) : on inverse une fois pour toutes la matrice
//   [K P; P' 0]   (K_ij = |c_i - c_j| + lambda sur la diagonale)
// et chaque personne ne coute plus qu'un produit matrice-vecteur (les cibles seules changent).
const LAMBDA = 4e-5;
let SYSTEME = null;
function systeme() {
  if (SYSTEME) return SYSTEME;
  const centres = [...appuisVisage().depart, ...ancres()];
  const n = centres.length, m = n + 4;
  const A = new Float64Array(m * m);
  const I = new Float64Array(m * m);
  for (let i = 0; i < n; i++) {
    const ci = centres[i];
    for (let j = 0; j < n; j++) {
      const cj = centres[j];
      A[i * m + j] = i === j ? LAMBDA : Math.hypot(ci[0] - cj[0], ci[1] - cj[1], ci[2] - cj[2]);
    }
    A[i * m + n] = 1; A[i * m + n + 1] = ci[0]; A[i * m + n + 2] = ci[1]; A[i * m + n + 3] = ci[2];
    A[n * m + i] = 1; A[(n + 1) * m + i] = ci[0]; A[(n + 2) * m + i] = ci[1]; A[(n + 3) * m + i] = ci[2];
  }
  for (let i = 0; i < m; i++) I[i * m + i] = 1;
  // Gauss-Jordan avec pivot partiel
  for (let c = 0; c < m; c++) {
    let p = c, best = Math.abs(A[c * m + c]);
    for (let r = c + 1; r < m; r++) { const v = Math.abs(A[r * m + c]); if (v > best) { best = v; p = r; } }
    if (p !== c) {
      for (let k = 0; k < m; k++) {
        let t = A[c * m + k]; A[c * m + k] = A[p * m + k]; A[p * m + k] = t;
        t = I[c * m + k]; I[c * m + k] = I[p * m + k]; I[p * m + k] = t;
      }
    }
    const piv = A[c * m + c] || 1e-12;
    for (let k = 0; k < m; k++) { A[c * m + k] /= piv; I[c * m + k] /= piv; }
    for (let r = 0; r < m; r++) {
      if (r === c) continue;
      const f = A[r * m + c];
      if (!f) continue;
      for (let k = 0; k < m; k++) { A[r * m + k] -= f * A[c * m + k]; I[r * m + k] -= f * I[c * m + k]; }
    }
  }
  SYSTEME = { centres, inverse: I, n, m };
  return SYSTEME;
}
// poids X (m x 3) pour des deplacements D (n x 3) aux points d'appui
function poids(S, D) {
  const { inverse, n, m } = S;
  const X = new Float64Array(m * 3);
  for (let i = 0; i < m; i++) {
    for (let k = 0; k < 3; k++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += inverse[i * m + j] * D[j * 3 + k];
      X[i * 3 + k] = s;
    }
  }
  return X;
}
function evaluer(S, X, p, sortie) {
  const { centres, n } = S;
  let dx = X[n * 3] + X[(n + 1) * 3] * p[0] + X[(n + 2) * 3] * p[1] + X[(n + 3) * 3] * p[2];
  let dy = X[n * 3 + 1] + X[(n + 1) * 3 + 1] * p[0] + X[(n + 2) * 3 + 1] * p[1] + X[(n + 3) * 3 + 1] * p[2];
  let dz = X[n * 3 + 2] + X[(n + 1) * 3 + 2] * p[0] + X[(n + 2) * 3 + 2] * p[1] + X[(n + 3) * 3 + 2] * p[2];
  for (let i = 0; i < n; i++) {
    const c = centres[i];
    const a = p[0] - c[0], b = p[1] - c[1], d = p[2] - c[2];
    const r = Math.sqrt(a * a + b * b + d * d);
    dx += X[i * 3] * r; dy += X[i * 3 + 1] * r; dz += X[i * 3 + 2] * r;
  }
  sortie[0] = dx; sortie[1] = dy; sortie[2] = dz;
}

// ---------------------------------------------------------------- le maillage dense
// repartition : les colonnes et les rangees se resserrent sur le visage (la ou le relief compte)
function repartition(n, poids) {
  const M = 2048;
  const cum = new Float64Array(M + 1);
  for (let i = 0; i < M; i++) cum[i + 1] = cum[i] + poids((i + 0.5) / M);
  const out = [];
  for (let k = 0; k <= n; k++) {
    const cible = (k / n) * cum[M];
    let lo = 0, hi = M;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < cible) lo = mid + 1; else hi = mid; }
    const a = Math.max(0, lo - 1);
    const t = cum[lo] === cum[a] ? 0 : (cible - cum[a]) / (cum[lo] - cum[a]);
    out.push((a + t) / M);
  }
  return out;
}
const gabaritsGrille = new Map();
function grille(lon, lat) {
  const cle = `${lon}x${lat}`;
  if (gabaritsGrille.has(cle)) return gabaritsGrille.get(cle);
  // phi : 0 devant ; poids fort devant (visage), faible derriere
  const colonnes = repartition(lon, (t) => 1 + 1.6 * Math.exp(-(((t - 0.5) / 0.17) ** 2)) + 0.4 * Math.exp(-(((t - 0.5) / 0.3) ** 2)));
  const rangees = repartition(lat, (t) => 1 + 1.1 * Math.exp(-(((t - 0.62) / 0.2) ** 2)));
  const tpl = [], uv = [], idx = [], cols = lon + 1;
  const angles = [];
  for (let i = 0; i <= lat; i++) {
    const th = rangees[i] * Math.PI;
    for (let j = 0; j <= lon; j++) {
      const ph = -Math.PI + colonnes[j] * Math.PI * 2;
      const p = pointBase(th, ph);
      tpl.push(p[0], p[1], p[2]);
      uv.push(...uvTexture(p[0], p[1], p[2]));
      angles.push(th, ph);
    }
  }
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const r = { tpl: new Float32Array(tpl), uv: new Float32Array(uv), idx: new Uint32Array(idx), lon, lat, cols, angles: new Float32Array(angles), bande: bandeContour(tpl, lon, lat) };
  gabaritsGrille.set(cle, r);
  return r;
}

// la bande autour du contour du visage (poids 0 a 1 par sommet de la grille) : la ou le visage mesure rejoint le crane extrapole,
// l'interpolation laisse parfois un pli (le visage ressort comme un masque pose sur la tete) ; on y lisse la surface
function bandeContour(tpl, lon, lat) {
  const C = canonique();
  const ov = OVALE.map((i) => [C[i * 3], C[i * 3 + 1]]);
  const cols = lon + 1;
  const w = new Float32Array(tpl.length / 3);
  for (let i = 1; i < lat; i++) for (let j = 0; j <= lon; j++) {
    const v = i * cols + j, x = tpl[v * 3], y = tpl[v * 3 + 1], z = tpl[v * 3 + 2];
    if (z < -0.03) continue;
    let d = Infinity;
    for (let a = 0, b = ov.length - 1; a < ov.length; b = a++) {
      const [x1, y1] = ov[b], [x2, y2] = ov[a];
      const dx = x2 - x1, dy = y2 - y1, t = borne(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      d = Math.min(d, Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
    }
    if (z > 0 && dansPoly(ov, x, y)) d = -d;
    // plein poids de 1 cm a l'interieur a 2 cm a l'exterieur, s'eteint a 2,2 cm dedans et 4,5 cm dehors
    w[v] = d < 0 ? lisse(-0.022, -0.01, d) : 1 - lisse(0.02, 0.045, d);
  }
  return w;
}
// lissage de Taubin (sans retrecissement) des sommets de la bande, sur la grille (voisins haut, bas, gauche, droite)
function lisserBande(pos, G, tours = 10) {
  const { lon, lat, cols, bande } = G;
  const tmp = new Float32Array(pos.length);
  const pas = (f) => {
    tmp.set(pos);
    for (let i = 1; i < lat; i++) for (let j = 0; j <= lon; j++) {
      const v = i * cols + j, w = bande[v] * f;
      if (!w) continue;
      const jg = j === 0 ? lon - 1 : j - 1, jd = j === lon ? 1 : j + 1;
      const n = [(i - 1) * cols + j, (i + 1) * cols + j, i * cols + jg, i * cols + jd];
      for (let k = 0; k < 3; k++) {
        const m = (tmp[n[0] * 3 + k] + tmp[n[1] * 3 + k] + tmp[n[2] * 3 + k] + tmp[n[3] * 3 + k]) / 4;
        pos[v * 3 + k] = tmp[v * 3 + k] + w * (m - tmp[v * 3 + k]);
      }
    }
  };
  for (let t = 0; t < tours; t++) { pas(0.55); pas(-0.58); }
}

// projection de la texture : autour de la tete (cylindre) ; au-dela de PHI_TEX / 2 de chaque cote on reste sur le bord
// de l'image (couleur de peau unie). v : de y = -0,13 (dessous du menton) a y = +0,13 (haut du crane).
export const TEX_UV = { phi: 3.6, y0: -0.13, y1: 0.13 };
export function uvTexture(x, y, z) {
  const u = 0.5 + Math.atan2(x, z) / TEX_UV.phi;
  const v = (y - TEX_UV.y0) / (TEX_UV.y1 - TEX_UV.y0);
  return [borne(u, 0, 1), borne(v, 0, 1)];
}
// ou tombe, dans la texture (UV), le point i du visage moyen : c'est la que la photo est posee
export function uvAttache(i) {
  const C = canonique();
  const x = C[i * 3], y = C[i * 3 + 1];
  return uvTexture(x, y, zAvant(x, y));
}

// ---------------------------------------------------------------- construire la tete de la personne
const CACHE = new Map();
// F : les 478 points (visage3d.decoder / redresser). Rend { niveaux: [geo0, geo1], vertex0 (positions), grille, ... }
export function construireTete(F, cle = null) {
  if (cle && CACHE.has(cle)) return CACHE.get(cle);
  const g = gabarit(F);
  const S = systeme();
  const { ids, depart } = appuisVisage();
  const anc = ancres();
  const D = new Float64Array(S.n * 3);
  // le visage : chaque point du visage va a sa position mesuree
  ids.forEach((i, n) => {
    for (let k = 0; k < 3; k++) D[n * 3 + k] = F[i * 3 + k] - depart[n][k];
  });
  // le crane : les ancres suivent les proportions du visage
  anc.forEach((p, n) => {
    const haut = p[1] >= 0;
    const sx = p[1] > -0.01 ? g.sxHaut : g.sxBas;
    const sy = haut ? g.syHaut : g.syBas;
    // le dos du crane n'est suivi qu'a moitie : les proportions du visage sont un indice, pas une mesure
    const attenue = 1 - 0.35 * lisse(0, -0.09, p[2]);
    const o = (ids.length + n) * 3;
    D[o] = p[0] * (sx - 1) * attenue;
    D[o + 1] = p[1] * (sy - 1) * attenue;
    D[o + 2] = p[2] * (g.sz - 1) * attenue;
  });
  const X = poids(S, D);
  const niveaux = [[104, 68], [34, 24]].map(([lon, lat]) => {
    const G = grille(lon, lat);
    const nV = G.tpl.length / 3;
    const pos = new Float32Array(G.tpl.length);
    const p = [0, 0, 0], d = [0, 0, 0];
    for (let v = 0; v < nV; v++) {
      p[0] = G.tpl[v * 3]; p[1] = G.tpl[v * 3 + 1]; p[2] = G.tpl[v * 3 + 2];
      evaluer(S, X, p, d);
      pos[v * 3] = p[0] + d[0]; pos[v * 3 + 1] = p[1] + d[1]; pos[v * 3 + 2] = p[2] + d[2];
    }
    lisserBande(pos, G, lon > 60 ? 12 : 5);
    // la couture (derriere) : les deux bords de la grille sont le meme point
    for (let i = 0; i <= G.lat; i++) {
      const a = i * G.cols, b = a + G.lon;
      for (let k = 0; k < 3; k++) { const m = (pos[a * 3 + k] + pos[b * 3 + k]) / 2; pos[a * 3 + k] = m; pos[b * 3 + k] = m; }
    }
    // les poles ne sont qu'un point
    for (const i of [0, G.lat]) {
      const a = i * G.cols;
      const m = [0, 0, 0];
      for (let j = 0; j <= G.lon; j++) for (let k = 0; k < 3; k++) m[k] += pos[(a + j) * 3 + k] / (G.lon + 1);
      for (let j = 0; j <= G.lon; j++) for (let k = 0; k < 3; k++) pos[(a + j) * 3 + k] = m[k];
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new Float32BufferAttribute(G.uv, 2));
    geo.setIndex(new BufferAttribute(new (nV > 65535 ? Uint32Array : Uint16Array)(G.idx), 1));
    geo.computeVertexNormals();
    // les normales de la couture et des poles : la moyenne des deux bords (pas de ligne visible)
    const nor = geo.attributes.normal;
    for (let i = 0; i <= G.lat; i++) {
      const a = i * G.cols, b = a + G.lon;
      const m = [0, 0, 0].map((_, k) => nor.getComponent(a, k) + nor.getComponent(b, k));
      const l = Math.hypot(...m) || 1;
      nor.setXYZ(a, m[0] / l, m[1] / l, m[2] / l); nor.setXYZ(b, m[0] / l, m[1] / l, m[2] / l);
    }
    for (const i of [0, G.lat]) {
      const a = i * G.cols;
      const m = [0, 0, 0];
      for (let j = 0; j <= G.lon; j++) for (let k = 0; k < 3; k++) m[k] += nor.getComponent(a + j, k);
      const l = Math.hypot(...m) || 1;
      for (let j = 0; j <= G.lon; j++) nor.setXYZ(a + j, m[0] / l, m[1] / l, m[2] / l);
    }
    geo.computeBoundingSphere();
    geo.userData.partage = true;
    return { geo, pos, G };
  });
  const r = { niveaux, gabarit: g, F, sommets: niveaux[0].pos.length / 3 };
  if (cle) { if (CACHE.size > 48) CACHE.clear(); CACHE.set(cle, r); }
  return r;
}

// ---------------------------------------------------------------- la surface de la tete (pour poser cheveux, barbe, oreilles)
// Cherche le sommet le plus proche d'un point (grille du niveau 0) ; rend son index.
export function sommetProche(T, p) {
  const { pos } = T.niveaux[0];
  let best = 0, bd = Infinity;
  for (let v = 0; v < pos.length / 3; v++) {
    const d = (pos[v * 3] - p[0]) ** 2 + (pos[v * 3 + 1] - p[1]) ** 2 + (pos[v * 3 + 2] - p[2]) ** 2;
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}

// ---------------------------------------------------------------- les oreilles
// Une oreille : un ellipsoide aplati (haut 5,8 cm, large 3,2 cm, 2 cm d'epaisseur au bord), creuse en son centre (conque), dont la
// moitie interieure est cachee dans la tete, penche vers l'arriere (elle depasse davantage par derriere). Sa taille suit la hauteur du
// visage ; sa position, la largeur du crane (l'oreille n'est pas visible sur la photo de face).
export function oreille(T, cote) {
  const g = T.gabarit;
  const L = 0.058 * borne(g.hauteur / 0.17, 0.88, 1.16);
  const W = L * 0.56;
  const { pos } = T.niveaux[0];
  const v0 = sommetProche(T, [cote * 0.084, -0.016, -0.014]);
  const base = [pos[v0 * 3], pos[v0 * 3 + 1], pos[v0 * 3 + 2]];
  const lon = 18, lat = 14;
  const P = [], I = [];
  for (let i = 0; i <= lat; i++) {
    const th = (i / lat) * Math.PI;
    for (let j = 0; j <= lon; j++) {
      const ph = (j / lon) * Math.PI * 2;
      // ellipsoide : X = vers l'exterieur, Y = vers le haut, Z = vers l'avant
      const ey = Math.sin(th) * Math.sin(ph);
      let X = Math.cos(th) * 0.011, Y = ey * L * 0.5, Z = Math.sin(th) * Math.cos(ph) * W * 0.5;
      Z *= 1 - 0.28 * lisse(-0.2, -1, ey);                       // lobe : le bas est plus etroit
      // conque : le centre de la face exterieure est creux ; le bord (helix) reste ourle
      if (X > 0) X *= 1 - 0.62 * Math.exp(-(((Y - L * 0.04) / (L * 0.2)) ** 2 + ((Z + W * 0.06) / (W * 0.24)) ** 2));
      // l'oreille s'ecarte de la tete vers l'arriere
      X += 0.011 * Math.max(0, -Z / (W * 0.5));
      P.push(base[0] + cote * (0.002 + X), base[1] + 0.004 + Y, base[2] - 0.002 + Z);
    }
  }
  for (let i = 0; i < lat; i++) for (let j = 0; j < lon; j++) {
    const a = i * (lon + 1) + j, b = a + 1, c = a + lon + 1, d = c + 1;
    I.push(a, c, b, b, c, d);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(P, 3));
  geo.setIndex(I);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------- les points du visage sur la tete deformee
// Pour chaque point F_i du visage (478), les coordonnees de texture (UV) du point de la SURFACE de la tete le plus proche : c'est la
// que la photo doit poser le pixel de ce point, pour que les yeux, le nez et la bouche tombent exactement sur le relief mesure (et non
// sur la position « theorique » du visage moyen, que le relief deforme legerement).
export function uvDesPoints(T, F) {
  const n0 = T.niveaux[0];
  const pos = n0.pos, uv = n0.geo.attributes.uv.array, G = n0.G;
  const nV = pos.length / 3;
  const out = new Float32Array(N_POINTS * 2);
  const pt = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let i = 0; i < N_POINTS; i++) {
    const p = [F[i * 3], F[i * 3 + 1], F[i * 3 + 2]];
    let best = 0, bd = Infinity;
    for (let v = 0; v < nV; v++) {
      const d = (pos[v * 3] - p[0]) ** 2 + (pos[v * 3 + 1] - p[1]) ** 2 + (pos[v * 3 + 2] - p[2]) ** 2;
      if (d < bd) { bd = d; best = v; }
    }
    // les triangles autour du sommet le plus proche : coordonnees barycentriques du point projete (bornees)
    const gi = Math.floor(best / G.cols), gj = best % G.cols;
    let meilleurU = [uv[best * 2], uv[best * 2 + 1]], bd2 = bd;
    for (let di = -1; di <= 0; di++) for (let dj = -1; dj <= 0; dj++) {
      const i0 = gi + di, j0 = gj + dj;
      if (i0 < 0 || i0 >= G.lat || j0 < 0 || j0 >= G.lon) continue;
      const a = i0 * G.cols + j0, b = a + 1, c = a + G.cols, d = c + 1;
      for (const [x, y, z] of [[a, c, b], [b, c, d]]) {
        const A = pt(x), B = pt(y), C = pt(z);
        const e0 = sub(B, A), e1 = sub(C, A), e2 = sub(p, A);
        const d00 = dot(e0, e0), d01 = dot(e0, e1), d11 = dot(e1, e1), d20 = dot(e2, e0), d21 = dot(e2, e1);
        const den = d00 * d11 - d01 * d01;
        if (Math.abs(den) < 1e-14) continue;
        let v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
        v = Math.max(0, Math.min(1, v)); w = Math.max(0, Math.min(1, w));
        if (v + w > 1) { const s = v + w; v /= s; w /= s; }
        const u = 1 - v - w;
        const q = [A[0] * u + B[0] * v + C[0] * w, A[1] * u + B[1] * v + C[1] * w, A[2] * u + B[2] * v + C[2] * w];
        const dd = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
        if (dd < bd2) {
          bd2 = dd;
          meilleurU = [uv[x * 2] * u + uv[y * 2] * v + uv[z * 2] * w, uv[x * 2 + 1] * u + uv[y * 2 + 1] * v + uv[z * 2 + 1] * w];
        }
      }
    }
    out[i * 2] = meilleurU[0]; out[i * 2 + 1] = meilleurU[1];
  }
  return out;
}
