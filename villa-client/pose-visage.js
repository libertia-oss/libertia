// Pose de la tete sur la photo : la rotation (et l'echelle) qui amene le visage canonique de MediaPipe sur les points detectes
// (methode de Horn : quaternion propre de la matrice 4 x 4 des covariances), calculee sur les points les plus rigides (front, nez,
// coins des yeux, pommettes, tempes). Bien plus juste qu'une suite d'angles estimes un a un quand la tete est tres tournee, penchee ou
// renversee. Repere : x a droite de l'image, y en haut, z vers l'objectif (celui de three.js).
import { CANONIQUE } from "./visage-canonique.js";

let MODELE = null;
function modele() {
  if (MODELE) return MODELE;
  const s = atob(CANONIQUE);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const q = new Int16Array(b.buffer);
  const M = [];
  for (let i = 0; i < 468; i++) M.push([q[i * 3] / 1000, q[i * 3 + 1] / 1000, q[i * 3 + 2] / 1000]);
  MODELE = M;
  return M;
}
// les points rigides (peu mobiles avec l'expression)
export const RIGIDES = [10, 151, 9, 8, 168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 98, 327, 33, 133, 362, 263, 159, 386, 145, 374, 234, 454, 127, 356, 162, 389, 21, 251, 70, 300, 107, 336, 50, 280, 205, 425, 123, 352, 116, 345];

// Horn : meilleure rotation + echelle + translation amenant A sur B (listes de [x, y, z])
function horn(A, B) {
  const n = A.length;
  const ca = [0, 0, 0], cb = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { ca[k] += A[i][k] / n; cb[k] += B[i][k] / n; }
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let aa = 0;
  for (let i = 0; i < n; i++) {
    const a = A[i].map((v, k) => v - ca[k]), b = B[i].map((v, k) => v - cb[k]);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r][c] += a[r] * b[c];
    aa += a[0] * a[0] + a[1] * a[1] + a[2] * a[2];
  }
  const [Sxx, Sxy, Sxz] = S[0], [Syx, Syy, Syz] = S[1], [Szx, Szy, Szz] = S[2];
  const N = [
    [Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx],
    [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz],
    [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy],
    [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz],
  ];
  // plus grande valeur propre : iteration de la puissance sur N + mu I (mu assez grand pour que toutes les valeurs propres soient > 0)
  const mu = 2 * (Math.abs(Sxx) + Math.abs(Syy) + Math.abs(Szz) + Math.abs(Sxy) + Math.abs(Sxz) + Math.abs(Syx) + Math.abs(Syz) + Math.abs(Szx) + Math.abs(Szy)) + 1e-9;
  let v = [1, 0.1, 0.1, 0.1];
  for (let it = 0; it < 200; it++) {
    const w = N.map((row, r) => row.reduce((s, x, c) => s + x * v[c], 0) + mu * v[r]);
    const l = Math.hypot(...w) || 1;
    v = w.map((x) => x / l);
  }
  const [qw, qx, qy, qz] = v;
  const R = [
    1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw),
    2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw),
    2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy),
  ];
  let num = 0;
  for (let i = 0; i < n; i++) {
    const a = A[i].map((x, k) => x - ca[k]), b = B[i].map((x, k) => x - cb[k]);
    num += (R[0] * a[0] + R[1] * a[1] + R[2] * a[2]) * b[0] + (R[3] * a[0] + R[4] * a[1] + R[5] * a[2]) * b[1] + (R[6] * a[0] + R[7] * a[1] + R[8] * a[2]) * b[2];
  }
  const s = num / (aa || 1);
  const rc = [R[0] * ca[0] + R[1] * ca[1] + R[2] * ca[2], R[3] * ca[0] + R[4] * ca[1] + R[5] * ca[2], R[6] * ca[0] + R[7] * ca[1] + R[8] * ca[2]];
  return { q: [qx, qy, qz, qw], R, s, t: cb.map((x, k) => x - s * rc[k]) };
}
// P : points en pixels ({x, y, z}) ; rend { q: [x, y, z, w], R: [9 valeurs, ligne par ligne], s: pixels par unite du modele, t: [3] }
export function poseRigide(P) {
  const M = modele();
  const r = horn(RIGIDES.map((i) => M[i]), RIGIDES.map((i) => [P[i].x, -P[i].y, -P[i].z]));
  return { ...r, modele: M };
}
// la meme chose avec les points F (478 x 3, repere de la tete en metres, voir visage3d.redresser) : sert a projeter n'importe quel
// point de la tete sur la photo (carte des cheveux)
export function poseDeF(F, P) {
  return horn(RIGIDES.map((i) => [F[i * 3], F[i * 3 + 1], F[i * 3 + 2]]), RIGIDES.map((i) => [P[i].x, -P[i].y, -P[i].z]));
}
// un point du repere de F -> pixel de la photo { x, y } (y vers le bas) et profondeur
export function projeter(pose, p) {
  const X = pose.s * (pose.R[0] * p[0] + pose.R[1] * p[1] + pose.R[2] * p[2]) + pose.t[0];
  const Y = pose.s * (pose.R[3] * p[0] + pose.R[4] * p[1] + pose.R[5] * p[2]) + pose.t[1];
  const Z = pose.s * (pose.R[6] * p[0] + pose.R[7] * p[1] + pose.R[8] * p[2]) + pose.t[2];
  return { x: X, y: -Y, z: Z };
}
// un point du repere de la tete du MODELE (cm) -> repere de l'image (pixels, y en haut, z vers l'objectif)
export const versImage = (pose, p) => [
  pose.s * (pose.R[0] * p[0] + pose.R[1] * p[1] + pose.R[2] * p[2]) + pose.t[0],
  pose.s * (pose.R[3] * p[0] + pose.R[4] * p[1] + pose.R[5] * p[2]) + pose.t[1],
  pose.s * (pose.R[6] * p[0] + pose.R[7] * p[1] + pose.R[8] * p[2]) + pose.t[2],
];

// ---------------------------------------------------------------- pose affinee par la projection
// La pose de Horn minimise l'ecart en 3D, profondeur comprise ; or la profondeur de MediaPipe est la moins sure des trois coordonnees. Ici
// on minimise ce que l'on voit : l'ecart, dans l'image, entre nos points F projetes (orthographie) et ceux de la photo. Gauss-Newton sur
// 6 parametres (3 rotations, echelle, 2 translations), jacobien numerique. Meilleure pose quand la tete est tres tournee ou renversee.
function rotation(w) {                         // exponentielle d'un vecteur rotation (Rodrigues)
  const a = Math.hypot(w[0], w[1], w[2]);
  if (a < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const [x, y, z] = [w[0] / a, w[1] / a, w[2] / a], c = Math.cos(a), s = Math.sin(a), k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
}
const produit = (A, B) => [
  A[0] * B[0] + A[1] * B[3] + A[2] * B[6], A[0] * B[1] + A[1] * B[4] + A[2] * B[7], A[0] * B[2] + A[1] * B[5] + A[2] * B[8],
  A[3] * B[0] + A[4] * B[3] + A[5] * B[6], A[3] * B[1] + A[4] * B[4] + A[5] * B[7], A[3] * B[2] + A[4] * B[5] + A[5] * B[8],
  A[6] * B[0] + A[7] * B[3] + A[8] * B[6], A[6] * B[1] + A[7] * B[4] + A[8] * B[7], A[6] * B[2] + A[7] * B[5] + A[8] * B[8]];
export function quaternionDe(R) {
  const t = R[0] + R[4] + R[8];
  let w, x, y, z;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (R[7] - R[5]) / s; y = (R[2] - R[6]) / s; z = (R[3] - R[1]) / s; }
  else if (R[0] > R[4] && R[0] > R[8]) { const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2; w = (R[7] - R[5]) / s; x = s / 4; y = (R[1] + R[3]) / s; z = (R[2] + R[6]) / s; }
  else if (R[4] > R[8]) { const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2; w = (R[2] - R[6]) / s; x = (R[1] + R[3]) / s; y = s / 4; z = (R[5] + R[7]) / s; }
  else { const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2; w = (R[3] - R[1]) / s; x = (R[2] + R[6]) / s; y = (R[5] + R[7]) / s; z = s / 4; }
  return [x, y, z, w];
}
export function poseProjection(F, P, ids = null) {
  const liste = ids || Array.from({ length: 468 }, (_, i) => i);
  let pose = poseDeF(F, P);
  let R = pose.R, s = pose.s, tx = pose.t[0], ty = pose.t[1];
  const residus = (R2, s2, tx2, ty2) => {
    const r = new Float64Array(liste.length * 2);
    liste.forEach((i, n) => {
      const x = F[i * 3], y = F[i * 3 + 1], z = F[i * 3 + 2];
      r[n * 2] = s2 * (R2[0] * x + R2[1] * y + R2[2] * z) + tx2 - P[i].x;
      r[n * 2 + 1] = s2 * (R2[3] * x + R2[4] * y + R2[5] * z) + ty2 + P[i].y;
    });
    return r;
  };
  let lambda = 1e-3;
  let r0 = residus(R, s, tx, ty);
  let e0 = r0.reduce((a, v) => a + v * v, 0);
  for (let it = 0; it < 14; it++) {
    const h = 1e-5;
    const cols = [];
    for (let k = 0; k < 6; k++) {
      let R2 = R, s2 = s, tx2 = tx, ty2 = ty;
      if (k < 3) { const w = [0, 0, 0]; w[k] = h; R2 = produit(rotation(w), R); } else if (k === 3) s2 = s * (1 + h); else if (k === 4) tx2 = tx + h * s; else ty2 = ty + h * s;
      const r1 = residus(R2, s2, tx2, ty2);
      cols.push(r1.map((v, i) => (v - r0[i]) / h));
    }
    const JTJ = Array.from({ length: 6 }, (_, a) => Array.from({ length: 6 }, (_, b) => cols[a].reduce((q, v, i) => q + v * cols[b][i], 0)));
    const JTr = cols.map((c) => c.reduce((q, v, i) => q + v * r0[i], 0));
    let ok = false;
    for (let essai = 0; essai < 6 && !ok; essai++) {
      const A = JTJ.map((row, i) => row.map((v, j) => v + (i === j ? lambda * (v || 1) : 0)));
      // resolution 6 x 6 (Gauss)
      const M = A.map((row, i) => [...row, -JTr[i]]);
      for (let c = 0; c < 6; c++) {
        let p = c;
        for (let r = c + 1; r < 6; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
        [M[c], M[p]] = [M[p], M[c]];
        const piv = M[c][c] || 1e-12;
        for (let r = c + 1; r < 6; r++) { const f = M[r][c] / piv; for (let k = c; k < 7; k++) M[r][k] -= f * M[c][k]; }
      }
      const d = new Array(6).fill(0);
      for (let r = 5; r >= 0; r--) { let q = M[r][6]; for (let c = r + 1; c < 6; c++) q -= M[r][c] * d[c]; d[r] = q / (M[r][r] || 1e-12); }
      const R2 = produit(rotation([d[0], d[1], d[2]]), R), s2 = s * (1 + d[3]), tx2 = tx + d[4] * s, ty2 = ty + d[5] * s;
      const r1 = residus(R2, s2, tx2, ty2);
      const e1 = r1.reduce((a, v) => a + v * v, 0);
      if (e1 < e0) { R = R2; s = s2; tx = tx2; ty = ty2; r0 = r1; e0 = e1; lambda = Math.max(1e-7, lambda / 3); ok = true; } else lambda *= 4;
    }
    if (!ok) break;
  }
  return { q: quaternionDe(R), R, s, t: [tx, ty, 0], erreur: Math.sqrt(e0 / liste.length) };
}
