// Cheveux, barbe, moustache et lunettes EN VOLUME sur la tete de tete-forme.js (jamais peints). Les reglages viennent de l'analyse de
// la photo (analyse-cheveux.js) : a.photo.cheveux = { style, longueur, volume, ligne, frisure, haut, lat }, a.photo.barbe,
// a.photo.moustache, a.photo.lunettes. Sans reglages, le style choisi (a.cheveux) donne des valeurs par defaut.
//  - une COQUE epouse le crane (sommets pousses le long des normales, epaisseur nulle a la ligne des cheveux : pas de marche) ;
//  - des NAPPES retombent pour les cheveux longs ; des TUBES pour les tresses et les locks ; une boule pour le chignon ;
//  - la barbe et la moustache sont des coques sur le bas du visage ; les lunettes suivent les yeux et le nez de la personne.
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lireCarte } from "./texture-visage.js";
import { CARTE_CH } from "./carte-cheveux.js";

const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const lisse = (a, b, x) => { const t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// bruit de valeur 3D (deterministe) : meches, frisures
function hash(x, y, z) { let h = Math.imul(Math.round(x) * 374761393 + Math.round(y) * 668265263 + Math.round(z) * 2147483647, 1274126177); h = (h ^ (h >>> 13)) >>> 0; return (h % 10007) / 10007; }
function bruit(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  let r = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) r += hash(xi + a, yi + b, zi + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  return r;
}

// ---------------------------------------------------------------- valeurs par defaut selon le style choisi
const STYLES = {
  chauve: { style: "chauve", longueur: 0, volume: 0, frisure: 0 },
  rase: { style: "rase", longueur: 0, volume: 0.3, frisure: 0.2 },
  court: { style: "court", longueur: 0, volume: 1, frisure: 0.2 },
  degrade: { style: "degrade", longueur: 0, volume: 1, frisure: 0.2 },
  afro: { style: "afro", longueur: 0, volume: 1.6, frisure: 1 },
  boucles: { style: "boucles", longueur: 0.05, volume: 1.2, frisure: 0.8 },
  twists: { style: "locks", longueur: 0.1, volume: 1, frisure: 0.6 },
  bantu: { style: "afro", longueur: 0, volume: 1, frisure: 0.9 },
  nattes: { style: "nattes", longueur: 0, volume: 0.9, frisure: 0.3 },
  queue: { style: "queue", longueur: 0.25, volume: 1, frisure: 0.1 },
  chignon: { style: "chignon", longueur: 0, volume: 1, frisure: 0.1 },
  long: { style: "long", longueur: 0.5, volume: 1, frisure: 0.2 },
  tresses: { style: "tresses", longueur: 0.5, volume: 1, frisure: 0.4 },
  locks: { style: "locks", longueur: 0.35, volume: 1, frisure: 0.6 },
};
export function reglagesCheveux(a) {
  const base = STYLES[a.cheveux] || STYLES.court;
  const p = a.photo && a.photo.cheveux;
  return { ligne: 0, haut: 0, lat: 0, ...base, ...(p || {}) };
}

// ---------------------------------------------------------------- la grille de la tete (niveau 0) : positions et normales lisses
function surface(T) {
  const n0 = T.niveaux[0];
  const { G, pos } = n0;
  const nor = n0.geo.attributes.normal.array;
  const nV = pos.length / 3;
  return { G, pos, nor, nV, n0 };
}
const col = (c) => new Color(c);
// coque : poids w(v) en [0,1] par sommet ; epaisseur(v) -> metres ; rend la geometrie (sommets non coiffes ecartes)
function coque(S, poids, epaisseur, couleurs, options = {}) {
  const { G, pos, nor, nV } = S;
  const w = new Float32Array(nV);
  for (let v = 0; v < nV; v++) w[v] = poids(v, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
  // deux passes de lissage sur la grille : un bord de coiffure net mais sans dents de scie
  const lissage = options.lissage ?? 2;
  for (let pass = 0; pass < lissage; pass++) {
    const nw = new Float32Array(nV);
    for (let v = 0; v < nV; v++) {
      const i = Math.floor(v / G.cols), j = v % G.cols;
      let s2 = w[v] * 2, n = 2;
      if (j > 0) { s2 += w[v - 1]; n++; }
      if (j < G.cols - 1) { s2 += w[v + 1]; n++; }
      if (i > 0) { s2 += w[v - G.cols]; n++; }
      if (i < G.lat) { s2 += w[v + G.cols]; n++; }
      nw[v] = s2 / n;
    }
    w.set(nw);
  }
  const P = new Float32Array(nV * 3), C = new Float32Array(nV * 4);
  for (let v = 0; v < nV; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
    if (options.radial) {
      // coiffure ronde (afro) : on pousse depuis le centre de la tete, pas selon la surface
      const cy = -0.005, l = Math.hypot(x, y - cy, z * 0.95) || 1;
      const r = options.radial;
      nx = mix(nx, x / l, r); ny = mix(ny, (y - cy) / l, r); nz = mix(nz, (z * 0.95) / l, r);
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    }
    const e = epaisseur(v, x, y, z, w[v]) * lisse(0.5, 1, w[v]) + (w[v] > 0.01 ? 0.0009 : 0);
    P[v * 3] = x + nx * e; P[v * 3 + 1] = y + ny * e; P[v * 3 + 2] = z + nz * e;
    const c = couleurs(v, x, y, z, w[v]);
    C[v * 4] = c.r; C[v * 4 + 1] = c.g; C[v * 4 + 2] = c.b; C[v * 4 + 3] = w[v];     // l'alpha decoupe un bord net et lisse (alphaTest)
  }
  // decoupe exacte au poids 0,5 (le bord de la coiffure) : les triangles a cheval sont recoupes, les sommets ajoutes interpoles ; un bord
  // propre, quel que soit le maillage, sans compter sur la transparence
  const SEUIL = 0.5;
  const outP = [], outC = [], idx = [];
  const sommets = new Map();
  const ajoute = (v) => {
    let k = sommets.get(v);
    if (k === undefined) { k = outP.length / 3; sommets.set(v, k); outP.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); outC.push(C[v * 4], C[v * 4 + 1], C[v * 4 + 2]); }
    return k;
  };
  const cuts = new Set();
  const nCoupe0 = 0;
  const bord = new Map();           // sommet de bord -> ses deux voisins sur le bord
  const aretes = new Map();         // une arete coupee = UN sommet de bord (partage par les deux triangles voisins)
  const coupe = (a, b) => {
    const cle = a < b ? a * 1048576 + b : b * 1048576 + a;
    if (aretes.has(cle)) return aretes.get(cle);
    const t = (SEUIL - w[a]) / (w[b] - w[a]);
    const k = outP.length / 3;
    aretes.set(cle, k);
    for (let c = 0; c < 3; c++) outP.push(P[a * 3 + c] + (P[b * 3 + c] - P[a * 3 + c]) * t);
    for (let c = 0; c < 3; c++) outC.push(C[a * 4 + c] + (C[b * 4 + c] - C[a * 4 + c]) * t);
    cuts.add(k);
    return k;
  };
  const I = G.idx;
  for (let t = 0; t < I.length; t += 3) {
    const tri = [I[t], I[t + 1], I[t + 2]];
    const dedans = tri.map((v) => w[v] >= SEUIL);
    const n = dedans.filter(Boolean).length;
    if (n === 0) continue;
    if (n === 3) { idx.push(ajoute(tri[0]), ajoute(tri[1]), ajoute(tri[2])); continue; }
    // polygone coupe (Sutherland-Hodgman sur un plan)
    const poly = [];
    for (let e = 0; e < 3; e++) {
      const a2 = tri[e], b2 = tri[(e + 1) % 3];
      const da = dedans[e], db = dedans[(e + 1) % 3];
      if (da) poly.push(ajoute(a2));
      if (da !== db) poly.push(coupe(a2, b2));
    }
    // les deux sommets de bord de ce triangle sont voisins sur le bord
    const coupes = poly.filter((k) => k >= nCoupe0 && cuts.has(k));
    if (coupes.length === 2) {
      for (const [x, y] of [[coupes[0], coupes[1]], [coupes[1], coupes[0]]]) { if (!bord.has(x)) bord.set(x, new Set()); bord.get(x).add(y); }
    }
    for (let q = 1; q < poly.length - 1; q++) idx.push(poly[0], poly[q], poly[q + 1]);
  }
  if (!idx.length) return null;
  // le bord est adouci le long de lui-meme (le maillage est a cheval sur la ligne des cheveux : sans cela, une dent de scie)
  for (let pass = 0; pass < 4; pass++) {
    const nouveaux = new Map();
    for (const [k, voisins] of bord) {
      const L = [...voisins];
      if (L.length < 2) continue;
      const m = [0, 1, 2].map((c) => 0.5 * outP[k * 3 + c] + 0.25 * (outP[L[0] * 3 + c] + outP[L[1] * 3 + c]));
      nouveaux.set(k, m);
    }
    for (const [k, m] of nouveaux) for (let c = 0; c < 3; c++) outP[k * 3 + c] = m[c];
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(outP, 3));
  g.setAttribute("color", new Float32BufferAttribute(outC, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// la ligne des cheveux a l'avant : la hauteur du haut du front de la personne, en fonction de x (+ decalage mesure sur la photo)
function ligneFront(F, decalage) {
  // le haut du front : une parabole ajustee (moindres carres) sur les points du haut de l'ovale ; les points de MediaPipe sont un peu
  // bruites, une ligne qui les suivrait un par un ferait une dent de scie
  const ids = [10, 109, 67, 103, 54, 21, 162, 338, 297, 332, 284, 251, 389, 127, 356, 151, 9];
  const pts = ids.map((i) => [F[i * 3], F[i * 3 + 1]]).filter(([, y]) => y > 0.0);
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0];
  for (const [x, y] of pts) {
    const f = [1, x, x * x];
    for (let i = 0; i < 3; i++) { B[i] += f[i] * y; for (let j = 0; j < 3; j++) A[i][j] += f[i] * f[j]; }
  }
  // resolution 3 x 3 (Cramer)
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(A) || 1e-12;
  const c = [0, 1, 2].map((k) => det(A.map((r, i) => r.map((v, j) => (j === k ? B[i] : v)))) / D);
  const y0 = F[10 * 3 + 1];
  return (x) => borne(c[0] + c[1] * x + c[2] * x * x, y0 - 0.05, y0 + 0.03) + decalage;
}

// ---------------------------------------------------------------- les cartes de la photo, lissees
// Les cartes de couverture et d'epaisseur tirees de la photo (48 x 32 cases, 16 niveaux) sont grossieres : lues telles quelles, elles
// font un bord en dents de scie et une surface en marches (paliers de 5 mm). On les lisse (flou binomial, enroule autour de la tete).
function grilleLissee(carte, passes = 3) {
  const { nphi, ntheta } = CARTE_CH;
  let g = new Float32Array(nphi * ntheta);
  for (let i = 0; i < g.length; i++) g[i] = (parseInt(carte[i], 16) || 0) / 15;
  const t = new Float32Array(g.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < ntheta; y++) for (let x = 0; x < nphi; x++) t[y * nphi + x] = (g[y * nphi + ((x + nphi - 1) % nphi)] + 2 * g[y * nphi + x] + g[y * nphi + ((x + 1) % nphi)]) / 4;
    for (let y = 0; y < ntheta; y++) for (let x = 0; x < nphi; x++) g[y * nphi + x] = (t[Math.max(0, y - 1) * nphi + x] + 2 * t[y * nphi + x] + t[Math.min(ntheta - 1, y + 1) * nphi + x]) / 4;
  }
  return g;
}
function lireGrille(g, th, ph) {
  const { nphi, ntheta } = CARTE_CH;
  const fx = ((ph + Math.PI) / (2 * Math.PI)) * nphi - 0.5, fy = (th / Math.PI) * ntheta - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const c = (x, y) => g[Math.max(0, Math.min(ntheta - 1, y)) * nphi + ((x % nphi) + nphi) % nphi];
  return (c(x0, y0) * (1 - tx) + c(x0 + 1, y0) * tx) * (1 - ty) + (c(x0, y0 + 1) * (1 - tx) + c(x0 + 1, y0 + 1) * tx) * ty;
}
// le « tombe » de la tete : pour chaque direction (phi) et hauteur y, le rayon le plus grand de la tete AU-DESSUS de y. Des cheveux qui
// tombent suivent le crane puis descendent tout droit depuis l'endroit le plus large (comme de vrais cheveux), sans marche.
// Axe vertical en z = -0,012 (le centre de la tete). phi : 0 devant, ±PI derriere.
function profilTombe(S) {
  const NP = 72, NY = 72, Y0 = -0.2, Y1 = 0.16;
  const R = new Float32Array(NP * NY);
  const { pos, nV } = S;
  for (let v = 0; v < nV; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2] + 0.012;
    const iy = Math.floor(((y - Y0) / (Y1 - Y0)) * NY);
    if (iy < 0 || iy >= NY) continue;
    const ip = ((Math.floor(((Math.atan2(x, z) + Math.PI) / (2 * Math.PI)) * NP) % NP) + NP) % NP;
    R[iy * NP + ip] = Math.max(R[iy * NP + ip], Math.hypot(x, z));
  }
  // les cases vides (le maillage est plus lache que la grille pres du sommet) : la plus grande voisine de la meme hauteur
  for (let iy = 0; iy < NY; iy++) for (let ip = 0; ip < NP; ip++) {
    if (R[iy * NP + ip]) continue;
    let m = 0;
    for (let d = 1; d <= 4 && !m; d++) m = Math.max(R[iy * NP + (ip + d) % NP], R[iy * NP + (ip - d + NP) % NP]);
    R[iy * NP + ip] = m;
  }
  // du haut vers le bas : le maximum de ce qui est au-dessus
  for (let ip = 0; ip < NP; ip++) for (let iy = NY - 2; iy >= 0; iy--) R[iy * NP + ip] = Math.max(R[iy * NP + ip], R[(iy + 1) * NP + ip]);
  // lissage autour de la tete
  const t = new Float32Array(R.length);
  for (let p = 0; p < 3; p++) {
    for (let iy = 0; iy < NY; iy++) for (let ip = 0; ip < NP; ip++) t[iy * NP + ip] = (R[iy * NP + (ip + NP - 1) % NP] + 2 * R[iy * NP + ip] + R[iy * NP + (ip + 1) % NP]) / 4;
    R.set(t);
  }
  return (phi, y) => {
    const ph = ((phi + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const fx = ((ph + Math.PI) / (2 * Math.PI)) * NP - 0.5, fy = borne(((y - Y0) / (Y1 - Y0)) * NY - 0.5, 0, NY - 1);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const c = (x, yy) => R[Math.min(NY - 1, yy) * NP + ((x % NP) + NP) % NP];
    return 0.003 + (c(x0, y0) * (1 - tx) + c(x0 + 1, y0) * tx) * (1 - ty) + (c(x0, y0 + 1) * (1 - tx) + c(x0 + 1, y0 + 1) * tx) * ty;
  };
}

// ---------------------------------------------------------------- les meches et tubes
function tuyau(points, rayons, cotes = 6) {
  // un tube le long d'un chemin (liste de [x,y,z]) ; rayons : liste ou nombre
  const n = points.length;
  const P = [], I = [];
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // deux vecteurs perpendiculaires
    let ux = 0, uy = 0, uz = 1;
    if (Math.abs(tz) > 0.9) { ux = 1; uz = 0; }
    let vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
    const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
    const wx = vy * tz - vz * ty, wy = vz * tx - vx * tz, wz = vx * ty - vy * tx;
    const r = Array.isArray(rayons) ? rayons[i] : rayons;
    for (let k = 0; k < cotes; k++) {
      const an = (k / cotes) * Math.PI * 2, c = Math.cos(an) * r, s = Math.sin(an) * r;
      P.push(points[i][0] + vx * c + wx * s, points[i][1] + vy * c + wy * s, points[i][2] + vz * c + wz * s);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < cotes; k++) {
    const a = i * cotes + k, b = i * cotes + (k + 1) % cotes, c = a + cotes, d = b + cotes;
    I.push(a, c, b, b, c, d);
  }
  return { P, I };
}
function fusionner(listes, couleur) {
  const gs = [];
  for (const { P, I } of listes) {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(P, 3));
    const c = [];
    for (let i = 0; i < P.length / 3; i++) c.push(couleur.r, couleur.g, couleur.b);
    g.setAttribute("color", new Float32BufferAttribute(c, 3));
    g.setIndex(I);
    gs.push(g);
  }
  if (!gs.length) return null;
  const g = mergeGeometries(gs, false);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// ---------------------------------------------------------------- la coiffure
const MAT_CHEVEUX = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
MAT_CHEVEUX.userData.partage = true;
const MAT_PEAU_BARBE = new MeshLambertMaterial({ vertexColors: true });
MAT_PEAU_BARBE.userData.partage = true;
const marquer = (m) => { m.userData.cheveux = true; return m; };

export function coiffure(T, a) {
  const g = new Group();
  const F = T.F;
  const S = surface(T);
  const R = reglagesCheveux(a);
  const ph = a.photo || {};
  const chapeau = [a.accessoire, a.accessoire2].some((x) => x === "bonnet" || x === "bob" || x === "casquette" || x === "casque");
  const couleur = col(a.couleurCheveux || "#1B1612");
  const peau = col(a.peau);
  const gab = T.gabarit;
  const vol = borne(R.volume, 0, 2.2) * (chapeau ? 0.5 : 1);
  // sous un bonnet, un bob, une casquette ou un casque : le dessus est aplati (le couvre-chef pose sur le crane), seuls depassent
  // la frange, les tempes et la nuque
  const sousChapeau = (y) => (chapeau ? mix(1, 0.12, lisse(0.0, 0.045, y)) : 1);

  // ---- la ligne des cheveux (front, tempes, nuque)
  const lf = ligneFront(F, borne(R.ligne || 0, -0.03, 0.035));
  const long = R.longueur > 0.12 || R.style === "long" || R.style === "tresses" || R.style === "locks";
  const longNappe = R.style === "long" || (R.style === "boucles" && R.longueur > 0.2);
  const yTempe = long ? -0.04 : R.style === "degrade" || R.style === "rase" ? 0.028 : 0.004;     // au-dessus des oreilles
  const yNuque = long ? -0.085 : R.style === "degrade" ? -0.02 : R.style === "rase" ? -0.04 : -0.085;
  const limite = (x, y, z) => {
    if (z > 0.015) {
      const d = lisse(0, 0.05, z - 0.015);                                   // 0 sur les cotes, 1 devant
      return mix(yTempe, lf(x), d);
    }
    return mix(yTempe, yNuque, lisse(0.0, -0.07, z));
  };
  // la couverture : la carte tiree de la photo (frange, raie, pattes, tempes de la personne) ; a defaut, une ligne type
  const carteCh = typeof R.carte === "string" && R.carte.length === 1536 ? grilleLissee(R.carte, 2) : null;
  const angles = S.n0.G.angles;
  const epaisCh = typeof R.epais === "string" && R.epais.length === 1536 ? grilleLissee(R.epais, 3) : null;
  // l'epaisseur mesuree sur la photo (metres) en un sommet : jusqu'ou les cheveux debordent de la tete a cet endroit
  // jusqu'ou les cheveux debordent de la tete AU NIVEAU DES OREILLES, a un angle phi : sert a la largeur des nappes et des meches
  const debordOreille = (phi) => (epaisCh ? Math.max(lireGrille(epaisCh, Math.PI * 0.56, phi), lireGrille(epaisCh, Math.PI * 0.66, phi)) * 0.075 : null);
  const epaisMesuree = (v) => (epaisCh ? (lireGrille(epaisCh, angles[v * 2], angles[v * 2 + 1])) * 0.075 : null);
  // la couverture vue sur la photo, corrigee la ou la photo ne peut rien dire ou se trompe :
  //  - l'arriere de la tete (invisible de face) : couvert jusqu'a la nuque, comme les cotes ;
  //  - le visage sous la ligne du front et le devant du cou : jamais de cheveux en coque (une ombre ou une meche sur la joue
  //    faisait un trou noir dans le visage) ; la barbe a sa propre carte.
  const demiVisage = F ? Math.abs(F[454 * 3] - F[234 * 3]) / 2 : 0.0775;
  // sous les sourcils (une frange au-dessus reste permise)
  const ySourcils = F ? Math.max(F[105 * 3 + 1], F[334 * 3 + 1]) : 0.03;
  // pointes : un creneau doux tous les ~1,2 cm autour de la tete (devant : selon x, pour une frange reguliere)
  function pointe(ph, x) { const u = Math.abs(x) < 0.06 && Math.abs(ph) < 0.9 ? x * 75 : ph * 13; return Math.pow(0.5 + 0.5 * Math.cos(u * 2 * Math.PI / 2.2 + bruit(u * 0.3, 1, 1) * 2), 3); }
  const poidsStandard = (marge = 0.011) => (carteCh
    ? (v, x, y, z) => {
      // le bord en pointes de meches (pas un trait de casque) : le seuil baisse un peu tous les centimetres autour de la tete
      const dent = pointe(angles[v * 2 + 1], x);
      let w = lisse(0.15 - 0.2 * dent, 0.85 - 0.2 * dent, lireGrille(carteCh, angles[v * 2], angles[v * 2 + 1]));
      const std = lisse(-marge, marge, y - limite(x, y, z) + 0.008 * dent);
      w = mix(w, Math.max(w, std), lisse(0.01, -0.035, z));
      const visage = lisse(-0.006, -0.02, y - ySourcils) * lisse(0.015, 0.035, z) * (1 - lisse(demiVisage * 0.85, demiVisage * 1.05, Math.abs(x)));
      const cou = lisse(-0.05, -0.075, y) * lisse(-0.02, 0.01, z);
      // cheveux longs : les cotes et l'arriere sont faits par la nappe qui part du sommet ; la calotte ne garde que le devant
      const parNappe = longNappe ? lisse(1.1, 1.4, Math.abs(Math.atan2(x, z + 0.012))) : 0;
      return w * (1 - visage) * (1 - cou) * (1 - parNappe);
    }
    : (v, x, y, z) => lisse(-marge, marge, y - limite(x, y, z) + 0.008 * pointe(angles[v * 2 + 1], x)));
  const fonce = (c, k) => c.clone().multiplyScalar(k);
  // couleur : une legere variation par meche (bruit), un peu plus sombre vers la racine
  const variation = (freq, amp) => (v, x, y, z) => { const n = bruit(x * freq, y * freq, z * freq) - 0.5; return fonce(couleur, 1 + n * amp); };

  const ajout = (geo) => { if (geo) g.add(marquer(new Mesh(geo, MAT_CHEVEUX))); };
  // ---- le style des cheveux : des meches qui partent du sommet du crane (stries de couleur et sillons), un reflet, des pointes
  // l'azimut autour du sommet (0, 0,11, -0,03) : constant le long d'une meche qui descend du crane
  const azimut = (x, z) => Math.atan2(x, z + 0.03);
  const stries = (x, z) => { const a2 = azimut(x, z); return bruit(a2 * 13, 0.5, 0.5) * 0.55 + bruit(a2 * 44, 1.5, 0.5) * 0.45; };
  const reflet = (y) => 0.16 * Math.exp(-(((y - 0.072) / 0.014) ** 2));
  // sur des cheveux tres fonces, multiplier ne se voit pas : le reflet et les stries eclaircissent aussi un peu vers un gris chaud
  const lueur = col("#B8A898");
  const meches = (v, x, y, z) => fonce(couleur, (1 + (stries(x, z) - 0.5) * 0.34 + reflet(y)) * (0.86 + 0.14 * lisse(-0.06, 0.04, y))).lerp(lueur, reflet(y) * 0.45 + stries(x, z) * 0.05);
  const sillons = (x, y, z, w) => (bruit(azimut(x, z) * 17, 2.3, 1.1) - 0.5) * 0.0032 * w;
  const frisure = borne(R.frisure ?? 0.2, 0, 1);
  const bosses = (freq, amp) => (v, x, y, z, w) => (bruit(x * freq + 3, y * freq + 7, z * freq + 11) - 0.5) * amp * w;

  if (R.style !== "chauve") {
    if (R.style === "rase") {
      // crane rase : une ombre de cheveux, presque a ras
      ajout(coque(S, poidsStandard(0.011), (v) => { const m = epaisMesuree(v); return m !== null ? Math.max(0.0015, m * 0.95) : 0.0012; }, (v, x, y, z) => peau.clone().lerp(couleur, 0.8)));
    } else if (R.style === "afro" || R.style === "boucles") {
      const haute = R.style === "afro" ? 0.038 : 0.022;
      const ep = (haute + Math.max(R.haut || 0, 0) * 0.5) * vol;
      ajout(coque(S, poidsStandard(0.014), (v, x, y, z, w) => {
        const m = epaisMesuree(v);
        const t = m !== null ? Math.max(0.006, m * 0.95) * (chapeau ? 0.5 : 1) : ep * (0.75 + 0.25 * lisse(-0.02, 0.07, y));
        return (t + bosses(60, 0.011 * (0.4 + frisure))(v, x, y, z, w)) * sousChapeau(y);
      }, (v, x, y, z) => fonce(variation(80, 0.35)(v, x, y, z), 1 + reflet(y + 0.01) * 0.6), { radial: R.style === "afro" ? 0.7 : 0.25 }));
    } else if (R.style === "nattes") {
      // rangs tresses colles au crane : des bourrelets du front a la nuque
      ajout(coque(S, poidsStandard(0.011), (v, x, y, z, w) => (0.005 + 0.004 * (0.5 + 0.5 * Math.sin(x * 330))) * vol, (v, x, y, z) => fonce(couleur, 0.82 + 0.28 * (0.5 + 0.5 * Math.sin(x * 330)))));
    } else {
      const base = R.style === "degrade" ? 0.012 : R.style === "court" ? 0.009 : 0.0085;
      const ep = (base + Math.max(R.haut || 0, 0) * 0.6) * (chapeau ? 0.5 : 0.8 + 0.2 * borne(R.volume, 0, 2));
      ajout(coque(S, poidsStandard(0.011), (v, x, y, z, w) => {
        const m = epaisMesuree(v);
        // l'epaisseur mesuree, plafonnee (une coupe courte ne fait pas 4 cm) ; un relief de meches doux, pas un froissé
        // un peu de volume sur le dessus, vers l'avant (la coupe « se tient ») ; des sillons de meches
        const gonfle = longNappe ? 0.75 : 1 + 0.22 * lisse(0.03, 0.09, y) * lisse(-0.02, 0.05, z);     // sous des cheveux longs, le devant reste plat (pas de beret)
        if (m !== null) return (Math.min(longNappe ? 0.02 : 0.036, Math.max(0.004, m * 0.92)) * gonfle * (chapeau ? 0.5 : 1) + sillons(x, y, z, w) + bosses(36, 0.0012 + 0.003 * frisure)(v, x, y, z, w)) * sousChapeau(y);
        const dessus = lisse(0.03, 0.08, y);
        const cote = R.style === "degrade" ? mix(0.25, 1, lisse(0.02, 0.07, y)) : 1;
        return (ep * mix(0.7, 1.2, dessus) * cote * gonfle + sillons(x, y, z, w) + bosses(36, 0.0015 + 0.004 * frisure)(v, x, y, z, w)) * sousChapeau(y);
      }, meches));
    }
  }

  // ---- cheveux longs : une nappe qui part du haut du crane (cachee sous la coque), suit la tete puis tombe droit depuis l'endroit le
  // plus large et s'evase un peu sur les epaules ; elle fait le tour par derriere et laisse le visage degage. Le bas est irregulier
  // (des meches de longueurs differentes), pas une coupe au carre.
  const longueurM = borne((R.longueur || 0) * 0.5, 0, 0.5);
  const tombe = profilTombe(S);
  // epaisseur de la chevelure qui tombe, mesuree sur la photo au niveau des oreilles (plafonnee), sinon une valeur type
  const epaisTombe = (phi) => { const m = debordOreille(phi); return m !== null ? borne(m * 0.85, 0.006, 0.055) : 0.012 * borne(vol, 0.6, 1.6); };
  if (!chapeau || R.style === "long" || R.style === "tresses") {
    if (R.style === "long" || (R.style === "boucles" && R.longueur > 0.2)) {
      const cols = 96, rangs = 30;
      const P = [], I = [], C = [];
      const phi0 = 1.05;                                            // le visage reste degage : la nappe fait le tour par derriere
      // la nappe part du sommet du crane (comme une raie) : ses meches rayonnent depuis le haut de la tete
      let ySommet = 0;
      for (let v = 0; v < S.nV; v++) ySommet = Math.max(ySommet, S.pos[v * 3 + 1]);
      const yHaut = ySommet - 0.008, yBasMoyen = -0.115 - longueurM;
      for (let k = 0; k <= cols; k++) {
        const phi = phi0 + (k / cols) * (Math.PI * 2 - 2 * phi0);
        const bordVisage = lisse(0, 0.55, Math.min(phi - phi0, Math.PI * 2 - phi0 - phi));     // 0 contre le visage, 1 derriere
        // des pointes irregulieres : la longueur varie doucement d'une meche a l'autre ; plus court pres du visage (degrade)
        const yBas = yBasMoyen + (bruit(k * 0.22, 3.1, 5.3) - 0.5) * 0.06 + (1 - bordVisage) * Math.min(0.08, longueurM * 0.3);
        const ep = epaisTombe(phi) * mix(0.55, 1, bordVisage);
        for (let j = 0; j <= rangs; j++) {
          const s2 = j / rangs;
          const y = mix(yHaut, yBas, s2);
          // au sommet, la nappe est collee au crane (sous la coque) ; elle prend son epaisseur en descendant
          const t = 0.012 + Math.max(0, ep - 0.012) * Math.pow(lisse(yHaut - 0.02, yHaut - 0.18, y), 0.8) + 0.018 * lisse(-0.13, -0.32, y) * bordVisage
            + frisure * 0.01 * Math.sin(s2 * 13 + k * 0.7) * s2 - 0.008 * lisse(0.88, 1, s2)
            + (bruit(k * 0.55, 7.7, 1.3) - 0.5) * 0.007 * lisse(yHaut - 0.03, yHaut - 0.1, y);          // des meches en relief
          const r = tombe(phi, y) + t;
          const ang = phi + frisure * 0.04 * Math.sin(s2 * 9 + k) * s2;
          P.push(Math.sin(ang) * r, y, Math.cos(ang) * r - 0.012);
          const c = fonce(couleur, 1 + (bruit(k * 1.7, j * 0.08, 1.7) - 0.5) * 0.36 + (bruit(k * 0.5, 2, 9) - 0.5) * 0.14 + reflet(y + 0.02) - 0.12 * s2).lerp(lueur, reflet(y + 0.02) * 0.4 + bruit(k * 1.7, j * 0.08, 1.7) * 0.05);
          C.push(c.r, c.g, c.b);
        }
      }
      for (let k = 0; k < cols; k++) {
        for (let j = 0; j < rangs; j++) {
          const a0 = k * (rangs + 1) + j, b0 = (k + 1) * (rangs + 1) + j;
          I.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1);
        }
      }
      const gg = new BufferGeometry();
      gg.setAttribute("position", new Float32BufferAttribute(P, 3));
      gg.setAttribute("color", new Float32BufferAttribute(C, 3));
      gg.setIndex(I);
      gg.computeVertexNormals();
      gg.computeBoundingSphere();
      ajout(gg);
    }
  }
  // ---- tresses et locks : de fines meches tubulaires plantees sur le crane, qui suivent la tete puis tombent
  if (R.style === "tresses" || R.style === "locks") {
    const tubes = [];
    const nb = R.style === "tresses" ? 34 : 26;
    const lg = Math.max(longueurM, R.style === "tresses" ? 0.22 : 0.16);
    for (let k = 0; k < nb; k++) {
      const phi = mix(-2.75, 2.75, (k + 0.5) / nb) + (bruit(k, 2, 3) - 0.5) * 0.08;
      if (Math.abs(phi) < 1.05) continue;
      const rang = k % 3;
      const yD = 0.07 - rang * 0.035 + (bruit(k, 1, 2) - 0.5) * 0.015;
      const lgK = lg * (0.85 + 0.3 * bruit(k * 0.7, 4, 1));
      const pts = [];
      const pas = 16;
      for (let j = 0; j <= pas; j++) {
        const s2 = j / pas;
        const y = yD - s2 * (lgK + 0.07);
        const r = tombe(phi, y) + 0.004 + (R.style === "tresses" ? 0.006 : 0.008) * lisse(yD, yD - 0.05, y) + 0.012 * lisse(-0.13, -0.3, y)
          + (R.style === "locks" ? 0.004 * Math.sin(s2 * 9 + k) : 0) + rang * 0.003;
        const dphi = (R.style === "locks" ? 0.03 : 0.012) * Math.sin(s2 * 6 + k * 1.7);
        pts.push([Math.sin(phi + dphi) * r, y, Math.cos(phi + dphi) * r - 0.012]);
      }
      const ray = R.style === "tresses" ? 0.0075 : 0.0095;
      tubes.push(tuyau(pts, pts.map((_, j) => ray * (1 - 0.35 * (j / pas) ** 2)), 7));
    }
    const geo = fusionner(tubes, couleur);
    if (geo) ajout(geo);
  }
  // ---- queue de cheval et chignon
  if (R.style === "queue" || R.style === "chignon") {
    const arriere = 0.088 * gab.sz;
    if (R.style === "queue") {
      const pts = [];
      for (let j = 0; j <= 10; j++) { const s = j / 10; pts.push([0, 0.045 - s * (0.05 + longueurM * 1.1), -arriere - 0.012 - 0.03 * Math.sin(s * 2.4)]); }
      const geo = fusionner([tuyau(pts, pts.map((_, j) => 0.022 * (1 - 0.45 * j / 10) + 0.006), 8)], couleur);
      if (geo) ajout(geo);
    } else {
      const bun = tuyau(Array.from({ length: 9 }, (_, j) => { const an = (j / 8) * Math.PI * 2; return [Math.cos(an) * 0.03, 0.095 + Math.sin(an) * 0.0, -0.05 + Math.sin(an) * 0.03]; }), 0.026, 8);
      const geo = fusionner([bun], couleur);
      if (geo) ajout(geo);
    }
  }

  // ---- barbe et moustache : une coque la ou la photo montre des poils (carte de pilosite, voir texture-visage.js carteBarbe)
  const barbeP = ph.barbe && typeof ph.barbe === "object" ? ph.barbe : null;
  if (barbeP && typeof barbeP.carte === "string" && barbeP.carte.length === 160) {
    const barbeCol = col(barbeP.couleur || a.pilosite || a.couleurCheveux || "#2A1D14");
    const uvA = S.n0.geo.attributes.uv.array;
    const d = borne(Number(barbeP.densite) || 0.6, 0.2, 1);
    const dens = (v) => lireCarte(barbeP.carte, uvA[v * 2], uvA[v * 2 + 1]);
    const geo = coque(S, (v, x, y, z) => (z < 0 ? 0 : lisse(0.22, 0.6, dens(v))),
      (v, x, y, z) => (barbeP.type === "ombre" ? 0.0018 : barbeP.type === "pleine" ? 0.010 : 0.0065) * (0.55 + 0.45 * d) * (0.75 + 0.5 * dens(v)) * (1 + 0.5 * (bruit(x * 130, y * 130, z * 130) - 0.5)),
      (v, x, y, z) => (barbeP.type === "ombre" ? peau.clone().lerp(barbeCol, 0.6) : barbeCol.clone().multiplyScalar(0.88 + 0.24 * bruit(x * 150, y * 150, z * 150))));
    if (geo) g.add(marquer(new Mesh(geo, MAT_CHEVEUX)));
  }

  // ---- lunettes : suivent les yeux, le nez et les oreilles de la personne
  if (ph.lunettes === true && F) g.add(lunettes(F, ph));
  return g;
}

// ---------------------------------------------------------------- les lunettes
const MAT_VERRE = new MeshLambertMaterial({ color: "#9FB6C8", transparent: true, opacity: 0.18, side: DoubleSide });
MAT_VERRE.userData.partage = true;
function lunettes(F, ph) {
  const g = new Group();
  const couleur = col(ph.lunettesCouleur || "#15181D");
  const mat = new MeshLambertMaterial({ color: couleur });
  const P = (i) => [F[i * 3], F[i * 3 + 1], F[i * 3 + 2]];
  const largeurOeil = Math.hypot(F[33 * 3] - F[133 * 3], F[33 * 3 + 1] - F[133 * 3 + 1]);
  const rx = largeurOeil * 0.78, ry = rx * (ph.lunettesForme === "ronde" ? 1 : 0.8);
  const z0 = 0.014;
  const tubes = [];
  const centres = [];
  for (const [a, b, h, bas] of [[33, 133, 159, 145], [263, 362, 386, 374]]) {
    const cx = (F[a * 3] + F[b * 3]) / 2, cy = (F[h * 3 + 1] + F[bas * 3 + 1]) / 2 + 0.001;
    const cz = Math.max(F[a * 3 + 2], F[b * 3 + 2], F[h * 3 + 2]) + z0;
    centres.push([cx, cy, cz]);
    const pts = [];
    for (let k = 0; k <= 28; k++) {
      const an = (k / 28) * Math.PI * 2;
      const c = Math.cos(an), s = Math.sin(an);
      // rectangle arrondi (puissance 3) ou rond
      const q = ph.lunettesForme === "ronde" ? 1 : 0.62;
      const f = 1 / Math.pow(Math.pow(Math.abs(c), 2.6) + Math.pow(Math.abs(s), 2.6), 1 / 2.6);
      const px = cx + c * f * rx * (q + (1 - q) * 0.6), py = cy + s * f * ry * (q + (1 - q) * 0.6);
      pts.push([px, py, cz - 0.004 * (Math.abs(c) > 0.8 ? Math.abs(c) - 0.8 : 0) * 5]);
    }
    tubes.push(tuyau(pts, 0.0014 * (ph.lunettesEpaisseur || 1.4) + 0.0006, 5));
    const lentille = new Mesh(new BufferGeometry(), MAT_VERRE);
    // disque de verre : eventail
    const V = [cx, cy, cz - 0.002];
    const I = [];
    for (let k = 0; k < pts.length; k++) V.push(...pts[k]);
    for (let k = 1; k < pts.length; k++) I.push(0, k, k + 1);
    lentille.geometry.setAttribute("position", new Float32BufferAttribute(V, 3));
    lentille.geometry.setIndex(I);
    lentille.geometry.computeVertexNormals();
    g.add(lentille);
  }
  // pont : au-dessus du nez ; branches : jusqu'aux oreilles
  const [pc, pg] = centres;
  const nez = P(168);
  tubes.push(tuyau([[pc[0] - rx * 0.62, pc[1] + ry * 0.2, pc[2]], [(pc[0] + pg[0]) / 2, pc[1] + ry * 0.38, Math.max(pc[2], nez[2] + 0.012)], [pg[0] + rx * 0.62, pg[1] + ry * 0.2, pg[2]]], 0.0016, 5));
  for (const [c, s] of [[pc, -1], [pg, 1]]) {
    const ext = [c[0] + s * rx * 0.62, c[1] + ry * 0.35, c[2]];
    const oreille = [s * (Math.abs(F[454 * 3] - F[234 * 3]) / 2 + 0.003), ext[1] - 0.004, -0.012];
    tubes.push(tuyau([ext, [mix(ext[0], oreille[0], 0.2), ext[1], mix(ext[2], oreille[2], 0.35)], [mix(ext[0], oreille[0], 0.65), ext[1] - 0.001, mix(ext[2], oreille[2], 0.75)], oreille], 0.0016, 5));
  }
  const geo = mergeGeometries(tubes.map(({ P: p, I }) => { const gg = new BufferGeometry(); gg.setAttribute("position", new Float32BufferAttribute(p, 3)); gg.setIndex(I); return gg; }), false);
  geo.computeVertexNormals();
  g.add(new Mesh(geo, mat));
  return g;
}
