// Humain realiste de la villa : corps aux proportions naturelles (~7 tetes), tete deformable par morph targets
// (blendshapes) dont le visage vient d'une texture projetee depuis la photo (jamais la photo : une petite image de
// 128 px du visage deja deformee). Tout est genere en code (aucun fichier a telecharger, CC0 par construction :
// ni FLAME, ni DECA, ni 3DMM). Sert quand l'avatar a un bloc `photo` (voir avatar-photo.js) ; les articulations
// (bassin, buste, cou, bras, jambes) sont les memes que celles de avatar.js : les animations marchent telles quelles.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, SphereGeometry, SRGBColorSpace,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { decoder } from "./visage3d.js";
import { construireTete, oreille } from "./tete-forme.js";
import { coiffure } from "./cheveux-forme.js";

// ---------------------------------------------------------------- les mesures du squelette (metres, sol = 0)
export const HUMAIN = { hanche: 0.74, buste: 0.7, cou: 1.28, tete: 0.12, epaule: 0.48, echelle: 1.12 };

// La morphologie (a.photo.corps.silhouette) : des multiplicateurs de largeur / d'epaisseur pour chaque partie du corps (1 = le corps de base).
// Ils viennent de la silhouette d'une photo en pied (analyse-corps.js) ou d'une silhouette par defaut (corps-defaut.js).
export const MORPHO_NEUTRE = { epaules: 1, poitrine: 1, poitrineProf: 1, taille: 1, tailleProf: 1, hanches: 1, fessesProf: 1, cuisses: 1, mollets: 1, bras: 1, avantbras: 1, cou: 1, hauteur: 1, ventre: 1 };
export const morphoDe = (k) => ({ ...MORPHO_NEUTRE, ...(k && k.m ? k.m : {}) });
const MAT_CORPS = new MeshLambertMaterial({ vertexColors: true });
MAT_CORPS.userData.partage = true;
const tmp = new Color();
const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- un membre : un tube dont la section change (elliptique)
// anneau : { y, rx, rz, cx, cz, c (couleur), g (gonfle : l'habit epaissit un peu) }. Deux anneaux presque a la meme
// hauteur et de couleurs differentes font un bord franc (ourlet, manche).
function tube(anneaux, cote = 18, sub = 3) {
  const R = [];
  const n = anneaux.length;
  for (let i = 0; i < n - 1; i++) {
    const [a, b] = [anneaux[i], anneaux[i + 1]];
    const dur = Math.abs(b.y - a.y) < 0.0125;            // bord franc : pas d'interpolation
    for (let s = 0; s < (dur ? 1 : sub); s++) {
      const t = s / sub;
      const p0 = anneaux[Math.max(0, i - 1)], p3 = anneaux[Math.min(n - 1, i + 2)];
      const k = (f, d = 0) => (dur ? a[f] ?? d : cr(p0[f] ?? d, a[f] ?? d, b[f] ?? d, p3[f] ?? d, t));
      R.push({ y: dur ? a.y : k("y"), rx: k("rx"), rz: k("rz"), cx: k("cx"), cz: k("cz"), n: k("n", 2), g: dur ? a.g ?? 1 : a.g + (b.g - a.g) * t, c: (t < 0.5 || dur) ? a.c : a.c === b.c ? a.c : b.c });
    }
  }
  const z = anneaux[n - 1];
  R.push({ y: z.y, rx: z.rx, rz: z.rz, cx: z.cx || 0, cz: z.cz || 0, n: z.n || 2, g: z.g ?? 1, c: z.c });
  const pos = [], col = [], idx = [];
  const m = R.length;
  const monte = R[m - 1].y > R[0].y;
  for (const r of R) {
    tmp.set(r.c);
    for (let j = 0; j < cote; j++) {
      const ang = (j / cote) * Math.PI * 2;
      // super-ellipse : n = 2 donne l'ellipse ; au-dela, la section s'aplatit devant et derriere (un torse plutot qu'un tube)
      const e = 2 / (r.n || 2), sa = Math.sin(ang), ca = Math.cos(ang);
      const sx = Math.sign(sa) * Math.pow(Math.abs(sa), e), sz = Math.sign(ca) * Math.pow(Math.abs(ca), e);
      pos.push((r.cx || 0) + sx * r.rx * (r.g ?? 1), r.y, (r.cz || 0) + sz * r.rz * (r.g ?? 1));
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let i = 0; i < m - 1; i++) {
    for (let j = 0; j < cote; j++) {
      const a = i * cote + j, b = i * cote + (j + 1) % cote, c = (i + 1) * cote + j, d = (i + 1) * cote + (j + 1) % cote;
      // les anneaux peuvent monter (buste) ou descendre (bras, jambes) : les faces doivent toujours regarder dehors
      if (monte) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  }
  // les deux bouts sont fermes par un centre
  for (const [i, bas] of [[0, true], [m - 1, false]]) {
    const r = R[i];
    const centre = pos.length / 3;
    tmp.set(r.c);
    pos.push(r.cx || 0, r.y, r.cz || 0);
    col.push(tmp.r, tmp.g, tmp.b);
    for (let j = 0; j < cote; j++) {
      const a = i * cote + j, b = i * cote + (j + 1) % cote;
      if (bas !== monte) idx.push(centre, b, a); else idx.push(centre, a, b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}
function ellipsoide(couleur, rx, ry, rz, x, y, z, ex = 0) {
  const g = new SphereGeometry(1, 14, 10);
  g.deleteAttribute("uv");
  g.scale(rx, ry, rz);
  if (ex) g.rotateX(ex);
  g.translate(x, y, z);
  tmp.set(couleur);
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b; }
  g.setAttribute("color", new BufferAttribute(c, 3));
  return g.toNonIndexed();
}
const fusion = (formes) => {
  const g = mergeGeometries(formes.filter(Boolean), false);
  g.computeBoundingSphere();
  return new Mesh(g, MAT_CORPS);
};
const mel2 = (a, b, t) => a + (b - a) * t;
const lisseY = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sombre = (hex, k) => `#${new Color(hex).multiplyScalar(k).getHexString()}`;
// une couleur qui ressort sur l'habit (blanc sur un habit fonce, presque noir sur un habit clair)
const clair = (hex) => { const c = new Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.55 ? "#1B1D22" : "#F4F4F2"; };

// ---------------------------------------------------------------- les habits
const HAUTS_LONGS = ["sweat", "chemise", "costume", "veste", "boubou"];
function couleurs(a) {
  const t = a.tenue;
  const haut = t === "costume" ? "#15171C" : t === "boubou" ? a.couleur2 || a.couleurTenue : a.couleurTenue;
  return { haut, manche: haut, peau: a.peau, bas: a.bas, bord: t === "costume" ? "#F4F4F2" : sombre(haut, 0.82), contraste: a.couleur2 && a.couleur2 !== haut ? a.couleur2 : clair(haut) };
}

// ---------------------------------------------------------------- le buste : torse, cou, epaules
export function busteHumain(a, k) {
  const g = new Group();
  const C = couleurs(a);
  const t = a.tenue;
  const peau = a.peau;
  const sansManches = t === "debardeur";
  const robe = t === "robe" || t === "boubou";
  const l = k.l, p = k.p;
  const M = morphoDe(k);
  // y local (0 = taille basse) ; l'habit couvre de l'ourlet (y = 0,02) jusqu'au col (y = 0,53)
  const veste = t === "costume" || t === "veste";
  const ourlet = robe ? -0.1 : veste ? -0.035 : 0.0;   // le t-shirt tombe sur le haut des hanches ; une veste descend plus bas
  const cotes = t === "sweat" || t === "veste";        // bord-cote en bas (sweat, blouson)
  const rx = (v) => v * l, rz = (v) => v * p;
  const hab = (c = C.haut) => c;
  const mel = (a2, b2, t) => a2 + (b2 - a2) * t;
  // le ventre ne depasse que vers l'AVANT : le centre de l'anneau avance de la moitie de ce qu'il gagne en profondeur
  const ventreZ = (base, part) => base * (M.ventre - 1) * 0.5 * part * p;
  // proportions humaines (en metres / 1,12) : epaules 0,27 H, poitrine 0,18 H, taille 0,15 H, hanches 0,19 H.
  // cz : la courbe du dos (fesses en arriere, poitrine en avant) ; n : la section (2 = ellipse, plus = torse plus plat devant/derriere)
  const col = t === "costume" || t === "chemise" ? hab() : t === "boubou" ? "#D4AF37" : C.bord;
  const A = [
    { y: ourlet - 0.075, rx: rx(0.09 * M.hanches), rz: rz(0.07 * M.fessesProf), cz: -0.012, c: C.bas, g: 1, n: 2.3 },
    { y: ourlet - 0.04, rx: rx(0.122 * M.hanches), rz: rz(0.086 * M.fessesProf), cz: -0.012, c: C.bas, g: 1, n: 2.3 },
    { y: ourlet - 0.003, rx: rx(0.136 * M.hanches), rz: rz(0.088 * M.fessesProf), cz: ventreZ(0.1, 0.4) - 0.008, c: C.bas, g: 1, n: 2.6 },
    { y: ourlet + 0.003, rx: rx(0.146 * M.hanches), rz: rz(0.094 * M.fessesProf), cz: ventreZ(0.1, 0.4) - 0.006, c: cotes ? C.bord : hab(), g: 1.06, n: 2.6 },
    ...(cotes ? [{ y: ourlet + 0.014, rx: rx(0.145 * M.hanches), rz: rz(0.093 * M.fessesProf), cz: ventreZ(0.1, 0.45) - 0.006, c: C.bord, g: 1.06, n: 2.6 },
      { y: ourlet + 0.022, rx: rx(0.143 * M.hanches), rz: rz(0.093 * M.fessesProf), cz: ventreZ(0.1, 0.5) - 0.006, c: hab(), g: 1.05, n: 2.6 }] : []),
    { y: 0.05, rx: rx(0.13 * mel(M.hanches, M.taille, 0.6)), rz: rz(0.09 * mel(M.fessesProf, M.tailleProf, 0.6)), cz: ventreZ(0.09, 0.8) - 0.004, c: hab(), g: 1.03, n: 2.5 },
    { y: 0.12, rx: rx(0.116 * M.taille), rz: rz(0.082 * M.tailleProf), cz: ventreZ(0.082, 1), c: hab(), g: 1.03, n: 2.4 },
    { y: 0.2, rx: rx(0.12 * Math.min(M.taille, 1.3)), rz: rz(0.084 * M.tailleProf), cz: ventreZ(0.086, 1) + 0.002, c: hab(), g: 1.03, n: 2.5 },
    { y: 0.28, rx: rx(0.13 * mel(M.taille, M.poitrine, 0.55)), rz: rz(0.092 * mel(M.tailleProf, M.poitrineProf, 0.55)), cz: 0.006, c: hab(), g: 1.03, n: 2.6 },
    { y: 0.38, rx: rx(0.138 * k.epaules * mel(M.poitrine, M.epaules, 0.4)), rz: rz(0.098 * M.poitrineProf), cz: 0.01, c: hab(), g: 1.03, n: 2.7 },
    { y: 0.45, rx: rx(0.14 * k.epaules * mel(M.poitrine, M.epaules, 0.7)), rz: rz(0.09 * M.poitrineProf), cz: 0.006, c: hab(), g: 1.03, n: 2.7 },
    { y: 0.49, rx: rx(0.13 * k.epaules * M.epaules), rz: rz(0.076 * mel(1, M.poitrineProf, 0.6)), cz: 0.0, c: hab(), g: 1.03, n: 2.4 },
    { y: 0.522, rx: rx(0.1 * M.epaules), rz: rz(0.064), c: hab(), g: 1.02 },
    // le col : un bord-cote un peu plus fonce (t-shirt, sweat, debardeur...)
    { y: 0.531, rx: rx(0.084 * M.epaules), rz: rz(0.061), c: col, g: 1.03 },
    { y: 0.541, rx: rx(0.066 * M.epaules), rz: rz(0.058), c: col, g: 1.03 },
    { y: 0.545, rx: 0.058 * (k.cou || 1), rz: 0.056 * (k.cou || 1), c: peau, g: 1 },
    { y: 0.58, rx: 0.052 * (k.cou || 1), rz: 0.054 * (k.cou || 1), c: peau, g: 1 },
    { y: 0.62, rx: 0.05 * (k.cou || 1), rz: 0.052 * (k.cou || 1), c: peau, g: 1 },
  ];
  // un corps de femme : poitrine et hanches un peu plus marquees (gere par la silhouette du bas, pas par un « genre »)
  const f = [tube(A, 22)];
  f.push(...detailsHabit(a, A, C));
  if (robe) f.push(...jupeEllipses(a, k, true));
  g.add(fusion(f));
  const repere = new Group();
  repere.name = "cou_ref";           // le milieu du cou (pour les mesures de teint du banc de ressemblance)
  repere.position.set(0, 0.58, 0);
  g.add(repere);
  g.userData.humain = true;
  return g;
}
// ---------------------------------------------------------------- les details des habits (cols, boutons, revers, cravate, capuche, poche)
// Ils sont poses sur la surface avant du torse, calculee depuis les anneaux du buste (meme super-ellipse que tube()).
function surfaceAvant(A) {
  return (x, y) => {
    let i = 0;
    while (i < A.length - 2 && A[i + 1].y < y) i++;
    const a = A[i], b = A[i + 1];
    const t = Math.min(1, Math.max(0, (y - a.y) / ((b.y - a.y) || 1)));
    const m = (k, d = 0) => (a[k] ?? d) + ((b[k] ?? d) - (a[k] ?? d)) * t;
    const rx = m("rx") * m("g", 1), rz = m("rz") * m("g", 1), n = m("n", 2), cz = m("cz");
    const u = Math.min(0.98, Math.abs(x) / rx);
    return cz + rz * Math.pow(1 - Math.pow(u, n), 1 / n);
  };
}
// une bande (galon, revers, cravate, patte de boutonnage) de (x0, y0) a (x1, y1), plaquee sur le torse
function bande(Z, x0, y0, x1, y1, largeur, couleur, ecart = 0.0025, bout = 1) {
  const pos = [], N = 10;
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, px = -dy / L, py = dx / L;
  for (let i = 0; i <= N; i++) {
    const s2 = i / N, w = largeur * (1 - (1 - bout) * s2) / 2;
    for (const c of [-1, 1]) {
      const x = x0 + dx * s2 + px * w * c, y = y0 + dy * s2 + py * w * c;
      pos.push(x, y, Z(x, y) + ecart);
    }
  }
  const idx = [];
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return plaque(pos, idx, couleur);
}
// un triangle plaque sur le torse (l'echancrure d'une veste, un col de chemise), subdivise pour suivre la courbe
function triangle(Z, p0, p1, p2, couleur, ecart = 0.002, n = 6) {
  const pos = [], idx = [], id = (i, j) => (i * (2 * n + 3 - i)) / 2 + j;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    const a = i / n, b = j / n, c = 1 - a - b;
    const x = p0[0] * c + p1[0] * a + p2[0] * b, y = p0[1] * c + p1[1] * a + p2[1] * b;
    pos.push(x, y, Z(x, y) + ecart);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
    idx.push(id(i, j), id(i + 1, j), id(i, j + 1));
    if (j < n - i - 1) idx.push(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
  }
  return plaque(pos, idx, couleur, true);
}
function plaque(pos, idx, couleur, auto = false) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  // les faces doivent regarder vers l'avant (+z)
  if (auto) {
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
      const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1];
      if (ux * vy - uy * vx < 0) { idx[t + 1] = c; idx[t + 2] = b; }
    }
  }
  g.setIndex(idx);
  tmp.set(couleur);
  const n = pos.length / 3, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b; }
  g.setAttribute("color", new BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g.toNonIndexed();
}
function detailsHabit(a, A, C) {
  const t = a.tenue, Z = surfaceAvant(A), f = [];
  const bouton = (x, y, c, r = 0.0055) => f.push(ellipsoide(c, r, r, 0.0028, x, y, Z(x, y) + 0.002));
  const colChemise = (c) => {
    // deux pointes de col qui descendent de part et d'autre du cou
    for (const s of [-1, 1]) f.push(triangle(Z, [s * 0.004, 0.53], [s * 0.066, 0.534], [s * 0.03, 0.485], c, 0.004));
  };
  if (t === "chemise") {
    colChemise(sombre(C.haut, 0.96));
    f.push(bande(Z, 0, 0.5, 0, 0.0, 0.024, sombre(C.haut, 0.93)));
    for (let y = 0.46; y > 0.02; y -= 0.085) bouton(0, y, clair(C.haut) === "#F4F4F2" ? "#E8E8E8" : "#3A3D44", 0.0045);
    f.push(bande(Z, 0.035, 0.405, 0.085, 0.405, 0.006, sombre(C.haut, 0.85)));        // la poche de poitrine
    f.push(bande(Z, 0.04, 0.38, 0.08, 0.38, 0.042, sombre(C.haut, 0.95), 0.0015));
  } else if (t === "polo") {
    colChemise(C.bord);
    f.push(bande(Z, 0, 0.5, 0, 0.4, 0.024, C.bord));
    bouton(0, 0.47, "#F4F4F2", 0.0042); bouton(0, 0.425, "#F4F4F2", 0.0042);
  } else if (t === "costume" || t === "veste") {
    const fonce = t === "costume";
    const fond = fonce ? "#F4F4F2" : "#F4F4F2";
    if (fonce) {
      // l'echancrure : la chemise blanche en V, la cravate, les revers
      f.push(triangle(Z, [-0.058, 0.53], [0.058, 0.53], [0, 0.26], fond, 0.003));
      const cravate = a.couleurTenue && a.couleurTenue !== "#15171C" ? a.couleurTenue : "#8B1E3F";
      f.push(ellipsoide(cravate, 0.013, 0.011, 0.007, 0, 0.505, Z(0, 0.505) + 0.008));
      f.push(bande(Z, 0, 0.5, 0, 0.29, 0.026, cravate, 0.006, 1.25));
      for (const s of [-1, 1]) f.push(bande(Z, s * 0.068, 0.53, s * 0.004, 0.25, 0.03, "#23262D", 0.0045, 0.4));
      bouton(0, 0.2, "#0B0C0F", 0.006); bouton(0, 0.11, "#0B0C0F", 0.006);
      for (const s of [-1, 1]) f.push(bande(Z, s * 0.05, 0.06, s * 0.105, 0.06, 0.016, "#23262D", 0.003));     // les rabats de poche
    } else {
      // blouson ouvert : le t-shirt dessous, la fermeture eclair, un col
      f.push(bande(Z, 0, 0.525, 0, -0.03, 0.07, "#F4F4F2", 0.002));
      for (const s of [-1, 1]) f.push(bande(Z, s * 0.036, 0.525, s * 0.036, -0.03, 0.007, "#9AA0A8", 0.004));
      for (const s of [-1, 1]) f.push(bande(Z, s * 0.075, 0.535, s * 0.045, 0.44, 0.024, C.bord, 0.006, 0.5));   // les revers du col
    }
  } else if (t === "sweat") {
    // capuche dans le dos, poche kangourou, cordons
    f.push(ellipsoide(C.bord, 0.088, 0.045, 0.05, 0, 0.535, -0.06));
    f.push(triangle(Z, [-0.085, 0.05], [0.085, 0.05], [0, 0.17], sombre(C.haut, 0.9), 0.003));
    f.push(bande(Z, -0.065, 0.11, 0.065, 0.11, 0.1, sombre(C.haut, 0.9), 0.003));
    for (const s of [-1, 1]) f.push(bande(Z, s * 0.024, 0.52, s * 0.03, 0.42, 0.0055, "#F4F4F2", 0.005));
  } else if (t === "maillot") {
    // maillot de sport : col en V et bandes de cote contrastes
    for (const s of [-1, 1]) f.push(bande(Z, s * 0.05, 0.535, 0, 0.465, 0.014, C.contraste, 0.003));
    f.push(bande(Z, -0.03, 0.34, 0.03, 0.34, 0.06, C.contraste, 0.003));                 // un ecusson sur la poitrine
  } else if (t === "boubou") {
    // la broderie doree du plastron
    f.push(bande(Z, 0, 0.53, 0, 0.3, 0.06, "#D4AF37", 0.003, 0.5));
    for (const s of [-1, 1]) f.push(bande(Z, s * 0.032, 0.52, s * 0.012, 0.32, 0.008, "#8C6A12", 0.004));
  } else if (t === "robe") {
    // une ceinture fine a la taille, un noeud
    f.push(bande(Z, -0.1, 0.13, 0.1, 0.13, 0.016, sombre(C.haut, 0.7), 0.003));
    f.push(ellipsoide(sombre(C.haut, 0.7), 0.016, 0.012, 0.006, 0.03, 0.13, Z(0.03, 0.13) + 0.006));
  }
  return f;
}
function jupeEllipses(a, k, robe) {
  // un evasement doux de la taille vers le genou (ou la cheville pour un boubou) ; rattache au buste
  const long = a.tenue === "boubou";
  const c = robe ? (a.tenue === "boubou" ? a.couleur2 || a.couleurTenue : a.couleurTenue) : a.bas;
  const bas = long ? -0.62 : -0.34;
  const A = [
    // le haut de la jupe epouse la taille du buste (pas de marche a la ceinture), puis s'evase
    ...(robe ? [{ y: 0.16, rx: 0.1 * k.l * morphoDe(k).taille, rz: 0.07 * k.p * morphoDe(k).tailleProf, c, g: 1.0 },
      { y: 0.06, rx: 0.14 * k.l * mel2(morphoDe(k).taille, morphoDe(k).hanches, 0.5), rz: 0.094 * k.p * morphoDe(k).fessesProf, c, g: 1.03 }]
      // une jupe sous un haut : elle part de sous l'ourlet du haut (cachee), sans traverser le tissu
      : [{ y: 0.03, rx: 0.12 * k.l * morphoDe(k).hanches, rz: 0.08 * k.p * morphoDe(k).fessesProf, c, g: 1.0 },
        { y: 0.0, rx: 0.15 * k.l * morphoDe(k).hanches, rz: 0.1 * k.p * morphoDe(k).fessesProf, c, g: 1.0 }]),
    { y: -0.04, rx: 0.19 * k.l * morphoDe(k).hanches, rz: 0.125 * k.p * morphoDe(k).fessesProf, c, g: 1 },
    { y: bas, rx: (long ? 0.27 : 0.25) * k.l * morphoDe(k).hanches, rz: (long ? 0.2 : 0.18) * k.p * morphoDe(k).fessesProf, c, g: 1 },
  ];
  return [tube(A, 22, 2)];
}
// la jupe d'un bas « jupe » : attachee au bassin
export function jupeHumaine(a, k) {
  const g = new Group();
  g.add(fusion(jupeEllipses(a, k, false)));
  g.position.y = HUMAIN.buste;                 // meme repere que le buste : la taille est a y = 0,12
  return g;
}

// ---------------------------------------------------------------- un bras : epaule -> main (pivot a l'epaule)
export function brasHumain(a, cote, k) {
  const C = couleurs(a);
  const t = a.tenue;
  const e = k.bras;
  const M = morphoDe(k);
  const facteurBras = (y) => mel2(M.bras, M.avantbras, lisseY(-0.25, -0.4, y));
  const longue = HAUTS_LONGS.includes(t);
  const sans = t === "debardeur";
  const coupe = longue ? -0.5 : -0.17;                       // ou s'arrete la manche
  const manche = (y) => (sans ? false : y >= coupe);
  const R = (v) => v * e;
  const pts = [
    [0.046, 0.012, 0.014, -0.014, 0], [0.04, 0.03, 0.032, -0.01, 0], [0.026, 0.042, 0.042, -0.005, 0], [0.006, 0.048, 0.046, 0, 0], [-0.02, 0.048, 0.046, 0, 0], [-0.1, 0.043, 0.041, 0, 0.002], [-0.2, 0.038, 0.036, 0, 0.004],
    [-0.29, 0.034, 0.033, 0, 0.0], [-0.34, 0.034, 0.034, 0, 0.012], [-0.44, 0.03, 0.028, 0, 0.034], [-0.52, 0.024, 0.022, 0, 0.05],
    [-0.57, 0.019, 0.024, 0, 0.056], [-0.6, 0.017, 0.028, 0, 0.058], [-0.64, 0.016, 0.032, 0, 0.06], [-0.68, 0.014, 0.028, 0, 0.062], [-0.72, 0.008, 0.016, 0, 0.064],
  ];
  // un revers de manche (bord-cote du t-shirt, poignet de chemise ou de sweat) : un anneau de plus juste au-dessus de la coupe
  if (!sans) {
    const yb = coupe + 0.016;
    const i = pts.findIndex((q) => q[0] < yb);
    if (i > 0) { const [y0, ...r0] = pts[i - 1], [y1, ...r1] = pts[i]; const u = (yb - y0) / (y1 - y0); pts.splice(i, 0, [yb, ...r0.map((v, k) => v + (r1[k] - v) * u)]); }
  }
  const revers = t === "costume" ? "#F4F4F2" : t === "maillot" ? C.contraste : C.bord;
  const A = [];
  const large = t === "boubou" ? 1.35 : 1;
  for (const [y, rx, rz, cx, cz] of pts) {
    const v = manche(y);
    const base = { y, rx: R(rx) * facteurBras(y), rz: R(rz) * facteurBras(y), cx, cz, c: v ? (y < coupe + 0.012 ? revers : C.manche) : a.peau, g: v ? 1.07 * large : 1 };
    // le bord de la manche : un anneau de chaque couleur pile a la coupe
    if (!sans && y < coupe && A.length && A[A.length - 1].c !== a.peau && base.c === a.peau && Math.abs(A[A.length - 1].y - y) > 0.006) {
      const h = A[A.length - 1];
      A.push({ ...h, y: coupe + 0.003 > h.y ? h.y - 0.007 : coupe + 0.0, c: revers }, { ...h, y: coupe - 0.003 < h.y ? h.y - 0.011 : coupe - 0.003, c: a.peau, g: 1 });
    }
    A.push(base);
  }
  // nettoyage : les anneaux doivent descendre strictement
  const propres = A.filter((r, i) => i === 0 || r.y < A[i - 1].y - 0.002);
  const f = [tube(propres, 14, 3)];
  const g = new Group();
  g.add(fusion(f));
  const repere = new Group();
  repere.name = "avant_bras_ref";     // un point de peau nue de l'avant-bras (mesures de teint du banc de ressemblance)
  repere.position.set(0, -0.45, 0);
  g.add(repere);
  g.position.set(cote * 0.158 * k.epaules * Math.pow(M.epaules, 0.8), HUMAIN.epaule, 0);
  return g;
}

// ---------------------------------------------------------------- une jambe : hanche -> pied (pivot a la hanche)
export function jambeHumaine(a, cote, k) {
  const t = a.tenue;
  const robe = t === "robe" || t === "boubou";
  const jupe = a.typeBas === "jupe" && !robe;
  const short = a.typeBas === "short" && !robe;
  const e = k.jambes;
  const M = morphoDe(k);
  const facteurJambe = (y) => mel2(M.cuisses, M.mollets, lisseY(-0.3, -0.5, y));
  const habillee = !robe && !jupe;
  const coupe = short ? -0.3 : -0.8;
  const v = (y) => habillee && y >= coupe;
  const pts = [
    [0.0, 0.05, 0.05, 0, -0.012], [-0.035, 0.066, 0.064, 0, -0.01], [-0.08, 0.076, 0.074, 0, -0.005], [-0.2, 0.064, 0.068, 0, 0.004], [-0.3, 0.052, 0.055, 0, 0.008],
    [-0.38, 0.042, 0.046, 0, 0.012], [-0.45, 0.043, 0.05, 0, 0.004], [-0.52, 0.045, 0.052, 0, -0.012], [-0.6, 0.036, 0.038, 0, -0.008],
    [-0.68, 0.028, 0.029, 0, 0.0], [-0.7, 0.027, 0.027, 0, 0.002],
  ];
  const A = [];
  for (const [y, rx, rz, cx, cz] of pts) {
    const c = v(y) ? a.bas : a.peau;
    if (short && A.length && A[A.length - 1].c === a.bas && c === a.peau) {
      const h = A[A.length - 1];
      A.push({ ...h, y: coupe + 0.0, c: a.bas }, { ...h, y: coupe - 0.004, c: a.peau, g: 1 });
    }
    A.push({ y, rx: rx * e * facteurJambe(y), rz: rz * e * facteurJambe(y), cx, cz, c, g: v(y) ? 1.05 : 1 });
  }
  const propres = A.filter((r, i) => i === 0 || r.y < A[i - 1].y - 0.002);
  const chaussures = a.chaussures || "#1B1D22";
  const semelle = chaussures === "#F4F4F2" ? "#3A3F47" : "#F4F4F2";
  const g = new Group();
  const f = [tube(propres, 14, 3)];
  // la chaussure : un volume allonge vers l'avant, avec une semelle claire
  f.push(ellipsoide(chaussures, 0.05, 0.045, 0.125, 0, -0.67, 0.04));
  f.push(ellipsoide(semelle, 0.052, 0.016, 0.13, 0, -0.717, 0.045));
  g.add(fusion(f));
  g.position.set(cote * 0.074 * e * Math.pow(M.hanches, 0.85), HUMAIN.hanche, 0);
  return g;
}

// ---------------------------------------------------------------- la tete : maillage de base + morph targets
// La tete est un ellipsoide (largeur 0,155 / hauteur 0,23 / profondeur 0,19) sculpte par des bosses douces (nez,
// arcades, pommettes, levres, menton) ; chaque reglage du visage est un morph target (la forme deplacee − la forme
// de base), si bien qu'on peut les doser sans reconstruire. Les UV sont une projection de face : x,y -> u,v.
const DEMI = { a: 0.0775, b: 0.115, c: 0.095 };
export const TAILLE_TETE = 1.06;       // la tete est agrandie d'un cheveu (lisible de loin)
export const ECHELLE_TEX = { w: 0.23, h: 0.26, cy: 0.0 };                 // la zone de visage couverte par la texture

// Bosses : [x, y, z, sigma, amplitude] (z : devant ; l'amplitude pousse selon la normale)
function bosses(P) {
  const nl = P.nezLong, nw = P.nezLargeur, lv = P.levres, ee = P.yeuxEcart;
  return [
    [0, 0.005, 0.1, 0.014, 0.004],                         // racine du nez
    [0, -0.012, 0.1, 0.0125 * nw, 0.015 * nl],             // arete du nez
    [0, -0.034 - 0.003 * (nl - 1), 0.11, 0.0125 * nw, 0.02 * nl],   // bout du nez
    [-0.0185 * nw, -0.04, 0.095, 0.0095, 0.009], [0.0185 * nw, -0.04, 0.095, 0.0095, 0.009],   // ailes du nez
    [0, 0.032, 0.085, 0.034, 0.008],                       // arcades
    [-0.058, -0.012, 0.07, 0.024, 0.005], [0.058, -0.012, 0.07, 0.024, 0.005],   // pommettes
    [0, -0.06, 0.1, 0.021, 0.004 * lv], [0, -0.0725, 0.098, 0.02, 0.0045 * lv],    // levres
    [0, -0.103, 0.075, 0.021, 0.012 * P.menton],           // menton
    [-0.032 * ee, 0.0, 0.085, 0.017, -0.009], [0.032 * ee, 0.0, 0.085, 0.017, -0.009],       // orbites
    [-0.026, -0.067, 0.097, 0.01, -0.0035], [0.026, -0.067, 0.097, 0.01, -0.0035],        // commissures
  ];
}
function pointTete(theta, phi, P, avecBosses = true) {
  const st = Math.sin(theta), ct = Math.cos(theta);
  const dx = st * Math.sin(phi), dy = ct, dz = st * Math.cos(phi);
  // le bas de la tete est plus plein qu'un ellipsoide (machoire carree), sinon le menton finit en pointe
  const plein = ct < 0 ? Math.pow(st, 0.62) / (st || 1) : 1;
  let x = DEMI.a * dx * plein, y = DEMI.b * dy, z = DEMI.c * dz * plein;
  // le bas du visage se resserre (machoire) et le menton s'allonge
  const bas = lisse(0.1, 1, -y / DEMI.b);
  x *= 1 - 0.2 * bas * Math.max(0.2, 2 - P.machoire);
  z += (z > 0 ? 0.012 * bas : -0.006 * bas) * P.menton;
  y *= y < 0 ? 1 + 0.06 * (P.menton - 1) : 1;
  x *= P.largeur;
  // le cou sous la machoire : le dessous du menton remonte vers l'arriere
  if (y < -0.07) z -= (z > 0 ? 0.02 : 0) * lisse(-0.07, -0.115, y);
  // bouche : etirement des commissures
  const bouche = Math.exp(-((y + 0.067) ** 2) / (2 * 0.02 * 0.02)) * (z > 0.04 ? 1 : 0);
  x *= 1 + (P.bouche - 1) * 0.25 * bouche;
  // les bosses (nez, levres, etc.) poussent selon la direction de l'ellipsoide
  const L = Math.hypot(dx / DEMI.a, dy / DEMI.b, dz / DEMI.c) || 1;
  const nx = dx / DEMI.a / L, ny = dy / DEMI.b / L, nz = dz / DEMI.c / L;
  for (const [bx, by, bz, s, amp] of bosses(P)) {
    if (z < 0.03 || !avecBosses) break;
    const d2 = (x - bx) ** 2 + (y - by) ** 2;
    const w = Math.exp(-d2 / (2 * s * s));
    if (w < 0.002) continue;
    x += nx * amp * w; y += ny * amp * w; z += nz * amp * w;
  }
  return [x, y, z];
}
const NEUTRE = { largeur: 1, machoire: 1, menton: 1, yeuxEcart: 1, yeuxTaille: 1, ouverture: 1, nezLargeur: 1, nezLong: 1, bouche: 1, levres: 1 };
// reglages -> morph targets (un par reglage qui agit sur la forme ; la valeur 1 = neutre, deplacement de base nul)
const MORPHS = [["largeur", 1.14], ["machoire", 1.3], ["menton", 1.35], ["nezLargeur", 1.5], ["nezLong", 1.4], ["bouche", 1.3], ["levres", 1.8], ["yeuxEcart", 1.2]];

// projection de la texture autour de la tete (cylindre) : u suit l'angle devant/cote, v la hauteur ; au-dela de
// ±83° (cotes et dos) on reste sur le bord de l'image, qui est tout en couleur de peau
const PHI_TEX = 2.9;
const uvDe = (x, y, z) => [Math.min(1, Math.max(0, 0.5 + Math.atan2(x, z) / PHI_TEX)), Math.min(1, Math.max(0, 0.5 + (y - ECHELLE_TEX.cy) / ECHELLE_TEX.h))];
// la profondeur du visage de base en (x, y) : sert a placer les points de reference sur la texture
function zFace(x, y) {
  const bas = lisse(0.1, 1, -y / DEMI.b);
  const a = DEMI.a * (1 - 0.2 * bas);
  const r = 1 - (x / a) ** 2 - (y / DEMI.b) ** 2;
  return DEMI.c * Math.sqrt(Math.max(0.02, r));
}
function grille(lon, lat) {
  const pos = [], uv = [], idx = [];
  const vertices = [];
  for (let i = 0; i <= lat; i++) {
    const theta = (i / lat) * Math.PI;
    for (let j = 0; j <= lon; j++) vertices.push([theta, -Math.PI + (j / lon) * Math.PI * 2]);      // la couture est au dos
  }
  for (const [th, ph] of vertices) {
    const [x, y, z] = pointTete(th, ph, NEUTRE);
    pos.push(x, y, z);
    uv.push(...uvDe(x, y, z));
  }
  const W = lon + 1;
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * W + j, b = a + 1, c = (i + 1) * W + j, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { pos, uv, idx, vertices };
}
const CACHE_TETE = new Map();
// niveau 0 : ~6 000 triangles ; niveau 1 : ~1 500 (joueurs lointains)
function geometrieTete(niveau) {
  if (CACHE_TETE.has(niveau)) return CACHE_TETE.get(niveau);
  const [lon, lat] = niveau === 0 ? [64, 48] : [32, 24];
  const { pos, uv, idx, vertices } = grille(lon, lat);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const cibles = MORPHS.map(([cle, fort]) => {
    const P = { ...NEUTRE, [cle]: fort };
    const d = new Float32Array(pos.length);
    vertices.forEach(([th, ph], v) => {
      const [x, y, z] = pointTete(th, ph, P);
      d[v * 3] = x - pos[v * 3]; d[v * 3 + 1] = y - pos[v * 3 + 1]; d[v * 3 + 2] = z - pos[v * 3 + 2];
    });
    return new BufferAttribute(d, 3);
  });
  g.morphAttributes.position = cibles;
  g.morphTargetsRelative = true;
  g.computeBoundingSphere();
  g.boundingSphere.radius += 0.03;
  g.userData.partage = true;
  CACHE_TETE.set(niveau, g);
  return g;
}
// la valeur d'un reglage (ex. 1,4) -> influence du morph target (fort = 1)
export function influences(visage) {
  const v = visage || {};
  return MORPHS.map(([cle, fort]) => {
    const x = Number(v[cle]);
    if (!Number.isFinite(x)) return 0;
    return Math.max(-1, Math.min(1.4, (x - 1) / (fort - 1)));
  });
}

// ---------------------------------------------------------------- la texture du visage
// Visage de reference : ou tombent, sur la tete de base, les points du visage detectes (indices MediaPipe), en metres.
// La photo est deformee triangle par triangle pour que ses yeux, son nez, sa bouche tombent sur ces positions.
export const CANON = {
  10: [0, 0.108], 109: [-0.017, 0.106], 338: [0.017, 0.106], 67: [-0.034, 0.1], 297: [0.034, 0.1], 103: [-0.047, 0.088], 332: [0.047, 0.088],
  54: [-0.058, 0.074], 284: [0.058, 0.074], 21: [-0.067, 0.056], 251: [0.067, 0.056], 162: [-0.073, 0.036], 389: [0.073, 0.036],
  127: [-0.076, 0.016], 356: [0.076, 0.016], 234: [-0.077, -0.006], 454: [0.077, -0.006], 93: [-0.075, -0.03], 323: [0.075, -0.03],
  58: [-0.069, -0.058], 288: [0.069, -0.058], 172: [-0.057, -0.083], 397: [0.057, -0.083], 136: [-0.04, -0.101], 365: [0.04, -0.101], 152: [0, -0.113],
  176: [-0.02, -0.109], 400: [0.02, -0.109],
  // yeux
  33: [-0.0475, 0.002], 133: [-0.0175, 0.0], 159: [-0.032, 0.011], 145: [-0.032, -0.008], 263: [0.0475, 0.002], 362: [0.0175, 0.0], 386: [0.032, 0.011], 374: [0.032, -0.008],
  // sourcils
  70: [-0.054, 0.03], 105: [-0.038, 0.037], 107: [-0.0165, 0.029], 300: [0.054, 0.03], 334: [0.038, 0.037], 336: [0.0165, 0.029],
  // nez
  168: [0, 0.012], 6: [0, 0.0], 1: [0, -0.034], 2: [0, -0.041], 98: [-0.0185, -0.04], 327: [0.0185, -0.04], 205: [-0.043, -0.034], 425: [0.043, -0.034],
  50: [-0.054, -0.02], 280: [0.054, -0.02],
  // bouche
  61: [-0.027, -0.066], 291: [0.027, -0.066], 0: [0, -0.0615], 13: [0, -0.067], 14: [0, -0.07], 17: [0, -0.079], 175: [0, -0.098],
  37: [-0.012, -0.06], 267: [0.012, -0.06], 84: [-0.012, -0.075], 314: [0.012, -0.075],
};
// le contour du visage, dans l'ordre (pour le masque)
export const CONTOUR = [10, 109, 67, 103, 54, 21, 162, 127, 234, 93, 58, 172, 136, 176, 152, 400, 365, 397, 288, 323, 454, 356, 389, 251, 284, 332, 297, 338];

// triangulation de Delaunay (Bowyer-Watson) des points de reference : faite une fois
let TRIANGLES = null;
function triangulation() {
  if (TRIANGLES) return TRIANGLES;
  const ids = Object.keys(CANON).map(Number);
  const P = ids.map((i) => CANON[i]);
  const M = 10;
  const sommets = [...P, [-M, -M], [M, -M], [0, M]];
  const nS = P.length;
  const circ = (t) => {
    const [a, b, c] = t.map((i) => sommets[i]);
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    const ux = ((a[0] ** 2 + a[1] ** 2) * (b[1] - c[1]) + (b[0] ** 2 + b[1] ** 2) * (c[1] - a[1]) + (c[0] ** 2 + c[1] ** 2) * (a[1] - b[1])) / d;
    const uy = ((a[0] ** 2 + a[1] ** 2) * (c[0] - b[0]) + (b[0] ** 2 + b[1] ** 2) * (a[0] - c[0]) + (c[0] ** 2 + c[1] ** 2) * (b[0] - a[0])) / d;
    return { ux, uy, r2: (a[0] - ux) ** 2 + (a[1] - uy) ** 2 };
  };
  let tri = [[nS, nS + 1, nS + 2]];
  for (let i = 0; i < nS; i++) {
    const [px, py] = sommets[i];
    const mauvais = tri.filter((t) => { const c = circ(t); return (px - c.ux) ** 2 + (py - c.uy) ** 2 < c.r2; });
    const aretes = new Map();
    for (const t of mauvais) for (const [u, v] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) { const cle = u < v ? `${u}-${v}` : `${v}-${u}`; aretes.set(cle, (aretes.get(cle) || 0) + 1); }
    tri = tri.filter((t) => !mauvais.includes(t));
    for (const [cle, n] of aretes) if (n === 1) { const [u, v] = cle.split("-").map(Number); tri.push([u, v, i]); }
  }
  // on garde les triangles dont le centre est dans le contour du visage
  const poly = CONTOUR.map((i) => CANON[i]);
  const dedans = (x, y) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > y) !== (poly[j][1] > y) && x < ((poly[j][0] - poly[i][0]) * (y - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) r = !r; return r; };
  TRIANGLES = tri.filter((t) => t.every((i) => i < nS)).filter((t) => { const [x, y] = [0, 1].map((k) => (P[t[0]][k] + P[t[1]][k] + P[t[2]][k]) / 3); return dedans(x, y); }).map((t) => t.map((i) => ids[i]));
  return TRIANGLES;
}

const TEX = 256;
const versTex = ([x, y]) => { const [u, v] = uvDe(x, y, zFace(x, y)); return [u * TEX, (1 - v) * TEX]; };
const toile = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

// Projette la photo sur la texture : deformation triangle par triangle (affine), fondu de bord vers la couleur de peau.
// `points` : les points du visage en pixels (MediaPipe) ; rend un canvas TEX x TEX.
export function texturePhoto(image, points, peau) {
  const out = toile(TEX, TEX);
  const ctx = out.getContext("2d");
  ctx.fillStyle = peau;
  ctx.fillRect(0, 0, TEX, TEX);
  // la photo est reduite d'abord (rapide, et le visage n'a pas besoin de plus)
  const w0 = image.naturalWidth || image.width, h0 = image.naturalHeight || image.height;
  const k = Math.min(1, 1100 / Math.max(w0, h0));
  const src = toile(Math.round(w0 * k), Math.round(h0 * k));
  src.getContext("2d").drawImage(image, 0, 0, src.width, src.height);
  const visage = toile(TEX, TEX);
  const vc = visage.getContext("2d");
  vc.imageSmoothingQuality = "high";
  for (const t of triangulation()) {
    const s = t.map((i) => [points[i].x * k, points[i].y * k]);
    const d = t.map((i) => versTex(CANON[i]));
    // le triangle de destination est legerement elargi : pas de fente entre deux triangles
    const cx = (d[0][0] + d[1][0] + d[2][0]) / 3, cy = (d[0][1] + d[1][1] + d[2][1]) / 3;
    const g = d.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / l) * 0.8, y + ((y - cy) / l) * 0.8]; });
    const det = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]);
    if (Math.abs(det) < 1e-6) continue;
    // transformation affine source -> destination
    const [x0, y0] = s[0], [x1, y1] = s[1], [x2, y2] = s[2];
    const [u0, v0] = d[0], [u1, v1] = d[1], [u2, v2] = d[2];
    const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / det;
    const c = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / det;
    const b = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / det;
    const dd = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / det;
    vc.save();
    vc.beginPath();
    vc.moveTo(g[0][0], g[0][1]); vc.lineTo(g[1][0], g[1][1]); vc.lineTo(g[2][0], g[2][1]); vc.closePath();
    vc.clip();
    vc.setTransform(a, b, c, dd, u0 - a * x0 - c * y0, v0 - b * x0 - dd * y0);
    vc.drawImage(src, 0, 0);
    vc.restore();
  }
  // le masque : le contour du visage, adouci (dessine petit puis agrandi = flou gratuit, partout)
  const petit = toile(48, 48);
  const pc = petit.getContext("2d");
  pc.fillStyle = "#000";
  pc.beginPath();
  CONTOUR.forEach((i, n) => {
    const [x, y] = versTex(CANON[i]);
    // on rentre un peu le contour : on ne garde que la peau, jamais les cheveux ni le fond
    const cx = TEX / 2, cy = TEX * 0.5;
    const px = cx + (x - cx) * 0.9, py = cy + (y - cy) * 0.93;
    if (n) pc.lineTo((px * 48) / TEX, (py * 48) / TEX); else pc.moveTo((px * 48) / TEX, (py * 48) / TEX);
  });
  pc.closePath();
  pc.fill();
  const masque = toile(TEX, TEX);
  const mc = masque.getContext("2d");
  mc.imageSmoothingEnabled = true;
  mc.imageSmoothingQuality = "high";
  mc.filter = "blur(0px)";
  mc.drawImage(petit, 0, 0, TEX, TEX);
  vc.globalCompositeOperation = "destination-in";
  vc.drawImage(masque, 0, 0);
  vc.globalCompositeOperation = "source-atop";          // la peau de l'avatar est mesuree 10 % plus sombre que la photo
  vc.fillStyle = "rgba(0,0,0,0.1)";
  vc.fillRect(0, 0, TEX, TEX);
  ctx.drawImage(visage, 0, 0);
  return out;
}

// Visage sans photo : yeux, sourcils, levres peints sur la couleur de peau (memes positions que la photo deformee)
export function textureReglages(a) {
  const out = toile(TEX, TEX);
  const ctx = out.getContext("2d");
  const p = a.peau;
  ctx.fillStyle = p;
  ctx.fillRect(0, 0, TEX, TEX);
  const T = (x, y) => versTex([x, y]);
  const mm = TEX / ECHELLE_TEX.w;                               // pixels par metre
  const fonce = (hex, kk) => sombre(hex, kk);
  // joues (une ombre tres legere sous les pommettes)
  for (const s of [-1, 1]) {
    const [x, y] = T(s * 0.052, -0.035);
    const g = ctx.createRadialGradient(x, y, 0, x, y, 0.03 * mm);
    g.addColorStop(0, "rgba(190,80,70,0.16)"); g.addColorStop(1, "rgba(190,80,70,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 0.04 * mm, y - 0.04 * mm, 0.08 * mm, 0.08 * mm);
  }
  // yeux
  const ouv = (a.photo && a.photo.visage && a.photo.visage.ouverture) || 1;
  const tai = (a.photo && a.photo.visage && a.photo.visage.yeuxTaille) || 1;
  for (const s of [-1, 1]) {
    const [x, y] = T(s * 0.0325 * ((a.photo && a.photo.visage && a.photo.visage.yeuxEcart) || 1), 0.002);
    ctx.fillStyle = fonce(p, 0.78);
    ctx.beginPath(); ctx.ellipse(x, y - 0.004 * mm, 0.0185 * mm * tai, 0.0105 * mm * ouv * tai, 0, 0, Math.PI * 2); ctx.fill();          // paupiere
    ctx.fillStyle = "#F4F1EC";
    ctx.beginPath(); ctx.ellipse(x, y, 0.0165 * mm * tai, 0.0085 * mm * ouv * tai, 0, 0, Math.PI * 2); ctx.fill();                         // blanc
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, 0.0165 * mm * tai, 0.0085 * mm * ouv * tai, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = a.yeux || "#3B2416";
    ctx.beginPath(); ctx.arc(x, y, 0.0082 * mm * tai, 0, Math.PI * 2); ctx.fill();                                                          // iris
    ctx.fillStyle = "#0A0706";
    ctx.beginPath(); ctx.arc(x, y, 0.0036 * mm * tai, 0, Math.PI * 2); ctx.fill();                                                          // pupille
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath(); ctx.arc(x + 0.003 * mm, y - 0.003 * mm, 0.0018 * mm, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(20,12,8,0.75)"; ctx.lineWidth = 0.0016 * mm;
    ctx.beginPath(); ctx.ellipse(x, y - 0.0015 * mm, 0.0175 * mm * tai, 0.0095 * mm * ouv * tai, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();      // cils du haut
  }
  // sourcils
  const poils = a.sourcils && a.sourcils.startsWith("#") ? a.sourcils : a.pilosite || a.couleurCheveux || "#2A1D14";
  const ep = { fins: 0.0035, epais: 0.0085 }[a.sourcils] || 0.006;
  ctx.strokeStyle = poils; ctx.lineCap = "round"; ctx.lineWidth = ep * mm;
  for (const s of [-1, 1]) {
    const [x0, y0] = T(s * 0.0165, 0.029), [x1, y1] = T(s * 0.038, 0.0375), [x2, y2] = T(s * 0.057, 0.03);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x1, y1 - 0.003 * mm, x2, y2); ctx.stroke();
  }
  // nez : ombre sous le bout et narines
  ctx.fillStyle = "rgba(60,25,15,0.35)";
  for (const s of [-1, 1]) { const [x, y] = T(s * 0.0105, -0.0405); ctx.beginPath(); ctx.ellipse(x, y, 0.0045 * mm, 0.0028 * mm, 0, 0, Math.PI * 2); ctx.fill(); }
  // levres
  const lev = a.levresCouleur || { rouge: "#B3263E", rose: "#E0708A", prune: "#6E2A4A" }[a.levres] || fonce(p, 0.78);
  const [lx0, ly0] = T(-0.027, -0.066), [lx1, ly1] = T(0.027, -0.066);
  const [hx, hy] = T(0, -0.0585), [bx, by] = T(0, -0.0805);
  ctx.fillStyle = lev;
  ctx.beginPath(); ctx.moveTo(lx0, ly0); ctx.quadraticCurveTo(hx - 0.006 * mm, hy, hx, hy + 0.0015 * mm); ctx.quadraticCurveTo(hx + 0.006 * mm, hy, lx1, ly1); ctx.quadraticCurveTo(hx, by, lx0, ly0); ctx.fill();
  ctx.strokeStyle = fonce(lev, 0.55); ctx.lineWidth = 0.0012 * mm;
  ctx.beginPath(); ctx.moveTo(lx0, ly0); ctx.quadraticCurveTo(hx, hy + 0.005 * mm, lx1, ly1); ctx.stroke();
  return out;
}

// ---------------------------------------------------------------- l'avatar tete : tete + oreilles + cheveux
// La texture du visage de cet avatar (une par avatar : elle est liberee avec lui). Sans photo : un visage dessine ; avec la
// petite image enregistree dans le profil (a.photo.tex, 128 px), elle remplace le dessin des qu'elle est lue.
function texturePour(a, uni = false) {
  const p = a.photo;
  let fond = null;
  if (uni) { fond = toile(TEX, TEX); const c = fond.getContext("2d"); c.fillStyle = a.peau; c.fillRect(0, 0, TEX, TEX); }   // meme taille que l'image qui la remplacera (sinon WebGL refuse la mise a jour)
  const tex = new CanvasTexture(fond || textureReglages(a));
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  if (p && typeof p.tex === "string" && p.tex.startsWith("data:image/")) {
    const img = new Image();
    img.onload = () => {
      const c = toile(TEX, TEX);
      const x = c.getContext("2d");
      x.imageSmoothingQuality = "high";
      x.drawImage(img, 0, 0, TEX, TEX);
      tex.image = c;
      tex.needsUpdate = true;
    };
    img.src = p.tex;
  }
  return tex;
}

// La texture de la tete d'apres photo : le canvas de l'analyse s'il est la (creation de l'avatar), sinon l'image enregistree dans le
// profil (a.photo.tex, WebP/JPEG). Tant qu'elle n'est pas lue, la tete est de la couleur de peau (meme teint que le corps).
function matierePhoto(a) {
  const p = a.photo;
  const m = new MeshLambertMaterial({ color: a.peau });
  const pose = (image) => {
    const tex = image.isTexture ? image : new CanvasTexture(image);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    m.map = tex;
    m.color.set("#FFFFFF");
    m.needsUpdate = true;
  };
  if (p.texCanvas) pose(p.texCanvas);
  else if (typeof p.tex === "string" && p.tex.startsWith("data:image/")) {
    const img = new Image();
    img.onload = () => { try { pose(img); } catch { /* la tete reste unie */ } };
    img.src = p.tex;
  }
  m.userData.partage = false;
  return m;
}

export function teteHumaine(a, teteChibi) {
  const g = new Group();
  const F = a.photo && typeof a.photo.geo === "string" ? decoder(a.photo.geo) : null;
  if (F) {
    // la tete de la personne : maillage dense deforme par les 478 points, texture depliee de la photo
    const T = construireTete(F, a.photo.geo);
    const matiere = matierePhoto(a);
    const niveaux = T.niveaux.map((n) => new Mesh(n.geo, matiere));
    niveaux[1].visible = false;
    g.add(...niveaux);
    const peau = new MeshLambertMaterial({ color: a.peau, side: DoubleSide });
    for (const s of [-1, 1]) g.add(new Mesh(oreille(T, s), peau));
    g.add(coiffure(T, a));
    // chapeaux, casques, bonnets, boucles d'oreilles : les pieces de avatar.js, remises a l'echelle de cette tete
    if (teteChibi) {
      const c = teteChibi("3d");
      const q = T.gabarit;
      c.scale.set(0.385 * q.sxHaut, 0.52 * (q.syHaut + q.syBas) / 2, 0.46 * q.sz);
      g.add(c);
    }
    g.userData.detail = (niveau) => { niveaux[0].visible = niveau === 0; niveaux[1].visible = niveau !== 0; };
    g.userData.forme = T;
    return g;
  }
  const matiere = new MeshLambertMaterial({ map: texturePour(a), color: "#FFFFFF" });
  const niveaux = [new Mesh(geometrieTete(0), matiere), new Mesh(geometrieTete(1), matiere)];
  for (const m of niveaux) m.morphTargetInfluences = influences(a.photo && a.photo.visage);
  niveaux[1].visible = false;
  g.add(niveaux[0], niveaux[1]);
  // oreilles
  const peau = new MeshLambertMaterial({ color: a.peau });
  for (const s of [-1, 1]) {
    const o = new Mesh(new SphereGeometry(1, 10, 8), peau);
    o.scale.set(0.009, 0.026, 0.017);
    o.position.set(s * (DEMI.a * 0.97 * ((a.photo && a.photo.visage && a.photo.visage.largeur) || 1)), -0.005, -0.004);
    g.add(o);
  }
  // cheveux, barbe, accessoires : les pieces de la tete de avatar.js, remises a l'echelle de la vraie tete
  if (teteChibi) {
    const c = teteChibi(true);
    c.scale.set(0.385, 0.52, 0.46);
    g.add(c);
  }
  g.userData.detail = (niveau) => { niveaux[0].visible = niveau === 0; niveaux[1].visible = niveau !== 0; };
  return g;
}
