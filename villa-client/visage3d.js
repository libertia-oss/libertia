// Visage 3D d'apres photo : les 478 points 3D que MediaPipe trouve sur la photo deviennent le vrai relief du visage de
// l'avatar (nez, pommettes, levres, menton, orbites... de la personne), et la photo y est projetee point par point.
// C'est ce qui rend l'avatar ressemblant, bien plus que des curseurs.
// Ce qui est garde dans le profil : ces points, redresses face a nous et mis a l'echelle de la tete (a.photo.geo, ~4 Ko),
// et une image du visage de 256 px deja deformee sur ce relief (a.photo.tex). Jamais la photo d'origine.
import { BufferGeometry, Float32BufferAttribute } from "three";
import { TRIANGLES_VISAGE } from "./maillage-visage.js";
import { poseRigide } from "./pose-visage.js";

export const N_POINTS = 478;
// le contour du visage (MediaPipe FACE_OVAL), dans l'ordre
export const OVALE = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
// la zone de texture : x dans ±0,10 m, y de -0,14 a +0,12 m (y = 0 : la ligne des yeux)
const TX = { w: 0.2, h: 0.26, cy: -0.01 };
export const uvVisage = (x, y) => [0.5 + x / TX.w, 0.5 + (y - TX.cy) / TX.h];
const LARGEUR = 0.155;        // de la pommette 234 a la 454, en metres (celle de la tete de base)

// ---------------------------------------------------------------- redresser les points (de face, a l'echelle)
// P : points MediaPipe en pixels ({x, y, z}, z en pixels aussi) ; M : matrice de pose de MediaPipe (16 nombres, facultative).
// Rend un Float32Array de 478 x 3 en metres : x a droite (de l'image), y en haut, z vers nous ; yeux en (0, 0).
export function redresser(P, M) {
  // repere y en haut, z vers l'objectif ; la pose rigide (rotation + echelle) du visage canonique sur ces points, puis on la defait
  const pose = poseRigide(P);
  const Q = P.slice(0, N_POINTS).map((p) => [p.x, -p.y, -p.z]);
  const R = pose.R;
  const meilleur = Q.map(([x, y, z]) => {
    const d = [x - pose.t[0], y - pose.t[1], z - pose.t[2]];
    // R transposee x d / s : on revient au repere du visage, de face
    return [(R[0] * d[0] + R[3] * d[1] + R[6] * d[2]) / pose.s, (R[1] * d[0] + R[4] * d[1] + R[7] * d[2]) / pose.s, (R[2] * d[0] + R[5] * d[1] + R[8] * d[2]) / pose.s];
  });
  void M;
  // echelle et position : pommettes a ±0,0775 m, yeux en y = 0
  const L = Math.hypot(meilleur[234][0] - meilleur[454][0], meilleur[234][1] - meilleur[454][1]);
  const s = LARGEUR / (L || 1);
  const yeux = [33, 133, 362, 263].reduce((c, i) => [c[0] + meilleur[i][0] / 4, c[1] + meilleur[i][1] / 4], [0, 0]);
  // profondeur : les pommettes posees sur le bord de la tete (z ~ 0,02 m)
  const zPommettes = (meilleur[234][2] + meilleur[454][2]) / 2;
  // la profondeur de MediaPipe n'est pas une mesure exacte : on la ramene a une tete humaine (le bout du nez a ~9,5 cm
  // en avant des pommettes), en gardant la moitie de l'ecart propre a la personne
  const nez = (meilleur[1][2] - zPommettes) * s;
  const kz = nez > 0.01 ? Math.max(0.55, Math.min(1.4, (0.095 / nez + 1) / 2)) : 1;
  const F = new Float32Array(N_POINTS * 3);
  meilleur.forEach(([x, y, z], i) => {
    F[i * 3] = (x - yeux[0]) * s;
    F[i * 3 + 1] = (y - yeux[1]) * s;
    F[i * 3 + 2] = (z - zPommettes) * s * kz + 0.02;
  });
  return F;
}

// Pose de la tete sur la photo (radians, repere Three : x a droite, y en haut, z vers nous) : { roulis, lacet, tangage }, mesuree
// sur les points bruts comme redresser() les annule. Sert au banc de ressemblance pour rendre l'avatar dans la meme pose.
export function poseVisage(P) {
  const p = poseRigide(P);
  return { q: p.q, R: p.R };
}

// ---------------------------------------------------------------- garder les points (texte court) et les relire
export function encoder(F) {
  const q = new Int16Array(F.length);
  for (let i = 0; i < F.length; i++) q[i] = Math.max(-32767, Math.min(32767, Math.round(F[i] * 20000)));
  const b = new Uint8Array(q.buffer);
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}
export function decoder(texte) {
  try {
    const s = atob(texte);
    if (s.length !== N_POINTS * 6) return null;
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    const q = new Int16Array(b.buffer);
    const F = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) F[i] = q[i] / 20000;
    // garde-fou : un visage plausible (largeur, hauteur)
    const L = Math.abs(F[454 * 3] - F[234 * 3]);
    const H = F[10 * 3 + 1] - F[152 * 3 + 1];
    if (!(L > 0.12 && L < 0.2 && H > 0.12 && H < 0.3)) return null;
    return F;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- triangulation (Delaunay) des points vus de face
function delaunay(P) {
  const n = P.length;
  const M = 10;
  const S = [...P, [-M, -M], [M, -M], [0, M]];
  const cercles = new Map();
  const cercle = (t) => {
    const cle = t.join(",");
    let c = cercles.get(cle);
    if (c) return c;
    const [a, b, d] = t.map((i) => S[i]);
    const D = 2 * (a[0] * (b[1] - d[1]) + b[0] * (d[1] - a[1]) + d[0] * (a[1] - b[1])) || 1e-12;
    const a2 = a[0] ** 2 + a[1] ** 2, b2 = b[0] ** 2 + b[1] ** 2, d2 = d[0] ** 2 + d[1] ** 2;
    const ux = (a2 * (b[1] - d[1]) + b2 * (d[1] - a[1]) + d2 * (a[1] - b[1])) / D;
    const uy = (a2 * (d[0] - b[0]) + b2 * (a[0] - d[0]) + d2 * (b[0] - a[0])) / D;
    c = { ux, uy, r2: (a[0] - ux) ** 2 + (a[1] - uy) ** 2 };
    cercles.set(cle, c);
    return c;
  };
  let tri = [[n, n + 1, n + 2]];
  for (let i = 0; i < n; i++) {
    const [px, py] = S[i];
    const garde = [], aretes = new Map();
    for (const t of tri) {
      const c = cercle(t);
      if ((px - c.ux) ** 2 + (py - c.uy) ** 2 < c.r2) {
        for (const [u, v] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) { const k = u < v ? u * 4096 + v : v * 4096 + u; aretes.set(k, (aretes.get(k) || 0) + 1); }
      } else garde.push(t);
    }
    tri = garde;
    for (const [k, c] of aretes) if (c === 1) tri.push([Math.floor(k / 4096), k % 4096, i]);
  }
  return tri.filter((t) => t[0] < n && t[1] < n && t[2] < n);
}
const dansPoly = (poly, x, y) => {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if ((poly[i][1] > y) !== (poly[j][1] > y) && x < ((poly[j][0] - poly[i][0]) * (y - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) r = !r;
  }
  return r;
};
// les triangles du visage : le maillage de MediaPipe (bouche ouverte = un trou, le crane est derriere), orientes vers nous
let BRUTS = null;
// le maillage de MediaPipe laisse les yeux et la bouche ouverts : on les bouche (en eventail autour de l'iris pour les
// yeux, depuis le milieu de la levre du haut pour la bouche) ; la photo y montre les yeux et les dents
const OEIL_D = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const OEIL_G = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const BOUCHE = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const eventail = (anneau, centre) => anneau.map((v, i) => [centre, v, anneau[(i + 1) % anneau.length]]).filter((t) => t[0] !== t[1] && t[0] !== t[2]);
const TROUS = [...eventail(OEIL_D, 468), ...eventail(OEIL_G, 473), ...eventail(BOUCHE, 13)];
export function triangles(F) {
  if (!BRUTS) {
    const s = atob(TRIANGLES_VISAGE);
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    const q = new Uint16Array(b.buffer);
    BRUTS = [];
    for (let i = 0; i < q.length; i += 3) BRUTS.push([q[i], q[i + 1], q[i + 2]]);
  }
  const P = (i) => [F[i * 3], F[i * 3 + 1]];
  return [...BRUTS, ...TROUS].map((t) => {
    const [a, b, c] = t.map(P);
    return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) > 0 ? t : [t[0], t[2], t[1]];
  });
}

// ---------------------------------------------------------------- la texture : la photo deformee sur le visage vu de face
const toile = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
export function textureVisage(image, P, F, peau, T = 256) {
  const out = toile(T, T);
  const ctx = out.getContext("2d");
  ctx.fillStyle = peau;
  ctx.fillRect(0, 0, T, T);
  const w0 = image.naturalWidth || image.width, h0 = image.naturalHeight || image.height;
  const k = Math.min(1, 1400 / Math.max(w0, h0));
  const src = toile(Math.round(w0 * k), Math.round(h0 * k));
  src.getContext("2d").drawImage(image, 0, 0, src.width, src.height);
  const vers = (i) => { const [u, v] = uvVisage(F[i * 3], F[i * 3 + 1]); return [u * T, (1 - v) * T]; };
  const visage = toile(T, T);
  const vc = visage.getContext("2d");
  vc.imageSmoothingQuality = "high";
  for (const t of triangles(F)) {
    const s = t.map((i) => [P[i].x * k, P[i].y * k]);
    const d = t.map(vers);
    const det = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]);
    if (Math.abs(det) < 1e-6) continue;
    const [[x0, y0], [x1, y1], [x2, y2]] = s;
    const [[u0, v0], [u1, v1], [u2, v2]] = d;
    const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / det;
    const c = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / det;
    const b = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / det;
    const e = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / det;
    // triangle de destination un peu elargi : pas de fente entre deux triangles
    const cx = (u0 + u1 + u2) / 3, cy = (v0 + v1 + v2) / 3;
    const g = d.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / l) * 0.7, y + ((y - cy) / l) * 0.7]; });
    vc.save();
    vc.beginPath();
    vc.moveTo(g[0][0], g[0][1]); vc.lineTo(g[1][0], g[1][1]); vc.lineTo(g[2][0], g[2][1]); vc.closePath();
    vc.clip();
    vc.setTransform(a, b, c, e, u0 - a * x0 - c * y0, v0 - b * x0 - e * y0);
    vc.drawImage(src, 0, 0);
    vc.restore();
  }
  // fondu de bord : le contour du visage, rentre un peu et adouci, laisse place a la couleur de peau
  const m = 40;
  const petit = toile(m, m);
  const pc = petit.getContext("2d");
  const ctr = vers(6);
  pc.fillStyle = "#000";
  pc.beginPath();
  OVALE.forEach((i, n) => {
    const [x, y] = vers(i);
    const px = (ctr[0] + (x - ctr[0]) * 0.86) * (m / T), py = (ctr[1] + (y - ctr[1]) * 0.88) * (m / T);
    if (n) pc.lineTo(px, py); else pc.moveTo(px, py);
  });
  pc.closePath();
  pc.fill();
  const masque = toile(T, T);
  const mc = masque.getContext("2d");
  mc.imageSmoothingQuality = "high";
  mc.drawImage(petit, 0, 0, T, T);
  vc.globalCompositeOperation = "destination-in";
  vc.drawImage(masque, 0, 0);
  vc.globalCompositeOperation = "source-atop";       // la peau de l'avatar est mesuree 10 % plus sombre que la photo
  vc.fillStyle = "rgba(0,0,0,0.1)";
  vc.fillRect(0, 0, T, T);
  ctx.drawImage(visage, 0, 0);
  return out;
}

// ---------------------------------------------------------------- le maillage du visage, pose sur la tete
// surface(x, y) : la profondeur de la tete de base a cet endroit (pour poser le bord du visage dessus, sans marche).
// Rend { geometrie, profondeur(x, y) -> z du visage ou null (hors du visage), menton (y du bas du menton) }.
const CACHE = new Map();
export function maillageVisage(F, surface) {
  const T = triangles(F);
  const P = [];
  for (let i = 0; i < N_POINTS; i++) P.push([F[i * 3], F[i * 3 + 1], F[i * 3 + 2]]);
  const poly = OVALE.map((i) => P[i]);
  // distance au contour : le bord du visage rejoint la tete en douceur (sur 1,5 cm)
  const auBord = (x, y) => {
    let d = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i];
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-12;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2));
      d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    }
    return d;
  };
  const pos = new Float32Array(N_POINTS * 3);
  const uv = new Float32Array(N_POINTS * 2);
  for (let i = 0; i < N_POINTS; i++) {
    const [x, y, z] = P[i];
    const zt = surface(x, y);
    const w = Math.min(1, auBord(x, y) / 0.022);
    const lis = w * w * (3 - 2 * w);
    // le visage ne rentre jamais dans le crane : au moins sur la surface de la tete
    const z2 = Math.max(zt + 0.001, zt + (z - zt) * lis);
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = OVALE.includes(i) ? zt + 0.0005 : z2;
    const [u, v] = uvVisage(x, y);
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(T.flat());
  g.computeVertexNormals();
  g.computeBoundingSphere();
  // la profondeur du visage en (x, y) (barycentrique), pour enfoncer la tete derriere
  const profondeur = (x, y) => {
    for (const [a, b, c] of T) {
      const [ax, ay] = [pos[a * 3], pos[a * 3 + 1]], [bx, by] = [pos[b * 3], pos[b * 3 + 1]], [cx, cy] = [pos[c * 3], pos[c * 3 + 1]];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (!d) continue;
      const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
      const l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
      const l3 = 1 - l1 - l2;
      if (l1 >= -1e-6 && l2 >= -1e-6 && l3 >= -1e-6) return l1 * pos[a * 3 + 2] + l2 * pos[b * 3 + 2] + l3 * pos[c * 3 + 2];
    }
    return null;
  };
  return { geometrie: g, profondeur, menton: P[152][1], front: P[10][1], dansVisage: (x, y) => dansPoly(poly, x, y) };
}
export function visageEnCache(texte, surface) {
  if (CACHE.has(texte)) return CACHE.get(texte);
  const F = decoder(texte);
  const r = F ? maillageVisage(F, surface) : null;
  if (r) r.geometrie.userData.partage = true;
  if (CACHE.size > 64) CACHE.clear();
  CACHE.set(texte, r);
  return r;
}
