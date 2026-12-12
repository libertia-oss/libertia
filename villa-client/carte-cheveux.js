// Carte des cheveux sur la tete : une grille 48 x 32 (angle autour de la tete x angle de haut en bas) dont chaque case dit si la tete
// est couverte de cheveux (0-15). Elle est tiree du masque de segmentation de la photo en projetant les sommets de la tete 3D sur la
// photo avec la pose rigide du visage : frange, raie, pattes, ligne des tempes sont ceux de la personne. Ce qu'on ne voit pas sur la
// photo (derriere, dessus) prolonge ce qu'on voit sur les cotes. Stockee en 1 536 caracteres ; cheveux-forme.js la relit.
import { poseDeF, projeter } from "./pose-visage.js";

export const CARTE_CH = { nphi: 48, ntheta: 32 };

// masque : { data (1 = cheveux), w, h } ; w, h : taille de la photo ; P : points en pixels ; F : points redresses ; T : tete (tete-forme.js)
export function carteCheveux(masque, w, h, P, F, T) {
  const { nphi, ntheta } = CARTE_CH;
  const pose = poseDeF(F, P);
  const n0 = T.niveaux[0];
  const pos = n0.pos;
  const nor = n0.geo.attributes.normal.array;
  const ang = n0.G.angles;
  const somme = new Float32Array(nphi * ntheta), nb = new Float32Array(nphi * ntheta);
  const sommeE = new Float32Array(nphi * ntheta), nbE = new Float32Array(nphi * ntheta);
  const R = pose.R;
  for (let v = 0; v < pos.length / 3; v++) {
    const nx = R[0] * nor[v * 3] + R[1] * nor[v * 3 + 1] + R[2] * nor[v * 3 + 2];
    const ny = R[3] * nor[v * 3] + R[4] * nor[v * 3 + 1] + R[5] * nor[v * 3 + 2];
    const nz = R[6] * nor[v * 3] + R[7] * nor[v * 3 + 1] + R[8] * nor[v * 3 + 2];
    if (nz < -0.35) continue;                                       // le dos : pas vu, ni meme au bord
    const pr = projeter(pose, [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]);
    let x = pr.x, y = pr.y;
    if (nz < 0.12) {
      // au bord de la tete (dessus, cotes) : les cheveux se voient AU-DELA du crane ; on regarde 2 cm plus loin, vers l'exterieur
      const l = Math.hypot(nx, ny) || 1;
      x += (nx / l) * pose.s * 0.02; y += (-ny / l) * pose.s * 0.02;
    }
    const mx = Math.floor((x / w) * masque.w), my = Math.floor((y / h) * masque.h);
    if (mx < 0 || my < 0 || mx >= masque.w || my >= masque.h) continue;
    const th = ang[v * 2], ph = ang[v * 2 + 1];
    const i = Math.min(nphi - 1, Math.floor(((ph + Math.PI) / (2 * Math.PI)) * nphi)), j = Math.min(ntheta - 1, Math.floor((th / Math.PI) * ntheta));
    somme[j * nphi + i] += masque.data[my * masque.w + mx];
    nb[j * nphi + i] += 1;
    // epaisseur : au bord de la tete (la normale est de profil sur la photo), on suit les cheveux vers l'exterieur jusqu'a leur fin
    if (nz < 0.55) {
      const l = Math.hypot(nx, ny) || 1;
      const ux = nx / l, uy = -ny / l;
      const hair = (d) => {
        const xx = pr.x + ux * pose.s * d, yy = pr.y + uy * pose.s * d;
        const ax = Math.floor((xx / w) * masque.w), ay = Math.floor((yy / h) * masque.h);
        return ax >= 0 && ay >= 0 && ax < masque.w && ay < masque.h ? masque.data[ay * masque.w + ax] : 0;
      };
      let fin = 0, vide = 0;
      if (hair(0.006) || hair(0.012)) {
        for (let d = 0.006; d < 0.13; d += 0.004) { if (hair(d)) { fin = d; vide = 0; } else if (++vide > 2) break; }
      }
      sommeE[j * nphi + i] = Math.max(sommeE[j * nphi + i], Math.min(0.13, fin / Math.max(0.5, l)));      // la plus grande epaisseur de la case : les cheveux debordent la ou ils sont les plus epais
      nbE[j * nphi + i] += 1;
    }
  }
  const val = new Float32Array(nphi * ntheta).fill(-1);
  for (let k = 0; k < val.length; k++) if (nb[k] > 0) val[k] = somme[k] / nb[k];
  // les cases non vues prolongent les cases vues de la meme rangee (le plus proche, en tournant autour de la tete) ; une rangee
  // entierement cachee (le dessus) reprend la rangee vue la plus proche
  const rangeeVue = (j) => { for (let i = 0; i < nphi; i++) if (val[j * nphi + i] >= 0) return true; return false; };
  for (let j = 0; j < ntheta; j++) {
    if (rangeeVue(j)) continue;
    let src = -1;
    for (let d = 1; d < ntheta && src < 0; d++) { if (j + d < ntheta && rangeeVue(j + d)) src = j + d; else if (j - d >= 0 && rangeeVue(j - d)) src = j - d; }
    if (src < 0) continue;
    // la moyenne de la rangee voisine, en tout point
    let m = 0, c = 0;
    for (let i = 0; i < nphi; i++) if (val[src * nphi + i] >= 0) { m += val[src * nphi + i]; c++; }
    for (let i = 0; i < nphi; i++) val[j * nphi + i] = m / c > 0.5 ? 1 : m / c;
  }
  const out = new Float32Array(val);
  for (let j = 0; j < ntheta; j++) {
    for (let i = 0; i < nphi; i++) {
      if (val[j * nphi + i] >= 0) continue;
      let best = 0;
      for (let d = 1; d < nphi && !best; d++) {
        const a = val[j * nphi + ((i + d) % nphi)], b = val[j * nphi + ((i - d + nphi) % nphi)];
        if (a >= 0 && b >= 0) best = Math.max(a, b) + 1e-6; else if (a >= 0) best = a + 1e-6; else if (b >= 0) best = b + 1e-6;
      }
      out[j * nphi + i] = best ? best - 1e-6 : 0;
    }
  }
  // un peu de lissage le long de la rangee (le contour des cheveux reste doux)
  const lis = new Float32Array(out);
  for (let j = 0; j < ntheta; j++) for (let i = 0; i < nphi; i++) lis[j * nphi + i] = 0.5 * out[j * nphi + i] + 0.25 * out[j * nphi + ((i + 1) % nphi)] + 0.25 * out[j * nphi + ((i - 1 + nphi) % nphi)];
  let s = "";
  for (let k = 0; k < lis.length; k++) s += Math.round(Math.max(0, Math.min(1, lis[k])) * 15).toString(16);
  // epaisseurs : les cases mesurees ; les autres prennent la mesure la plus proche (meme rangee, puis rangees voisines) ; 0 a 7,5 cm
  const ep = new Float32Array(nphi * ntheta).fill(-1);
  for (let k = 0; k < ep.length; k++) if (nbE[k] > 0) ep[k] = sommeE[k];
  const vuE = (j) => { for (let i = 0; i < nphi; i++) if (ep[j * nphi + i] >= 0) return true; return false; };
  for (let j = 0; j < ntheta; j++) {
    if (vuE(j)) continue;
    let src = -1;
    for (let d = 1; d < ntheta && src < 0; d++) { if (j + d < ntheta && vuE(j + d)) src = j + d; else if (j - d >= 0 && vuE(j - d)) src = j - d; }
    if (src < 0) continue;
    for (let i = 0; i < nphi; i++) ep[j * nphi + i] = ep[src * nphi + i] >= 0 ? ep[src * nphi + i] : -1;
  }
  const ep2 = new Float32Array(ep);
  for (let j = 0; j < ntheta; j++) {
    for (let i = 0; i < nphi; i++) {
      if (ep[j * nphi + i] >= 0) continue;
      let best = -1;
      for (let d = 1; d < nphi && best < 0; d++) {
        const a = ep[j * nphi + ((i + d) % nphi)], b = ep[j * nphi + ((i - d + nphi) % nphi)];
        if (a >= 0 && b >= 0) best = Math.max(a, b); else if (a >= 0) best = a; else if (b >= 0) best = b;
      }
      ep2[j * nphi + i] = Math.max(0, best);
    }
  }
  // enveloppe : une case prend au moins 92 % de la plus epaisse de ses huit voisines (les cheveux forment un volume continu et la carte
  // est relue par interpolation : un simple flou raboterait les pics et amincirait la coiffure)
  const ep3 = new Float32Array(ep2);
  for (let pass = 0; pass < 2; pass++) {
    const prev = new Float32Array(ep3);
    for (let j = 0; j < ntheta; j++) for (let i = 0; i < nphi; i++) {
      let m = prev[j * nphi + i];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!dj && !di) continue;
        const jj = j + dj;
        if (jj < 0 || jj >= ntheta) continue;
        m = Math.max(m, 0.92 * prev[jj * nphi + ((i + di + nphi) % nphi)]);
      }
      ep3[j * nphi + i] = m;
    }
  }
  let e = "";
  for (let k = 0; k < ep3.length; k++) e += Math.round(Math.max(0, Math.min(1, ep3[k] / 0.075)) * 15).toString(16);
  return { carte: s, epais: e };
}

// la couverture (0-1) de la carte en (theta, phi) : bilinear, phi tourne autour de la tete
export function lireCarteCh(carte, th, ph) {
  const { nphi, ntheta } = CARTE_CH;
  const fx = ((ph + Math.PI) / (2 * Math.PI)) * nphi - 0.5, fy = (th / Math.PI) * ntheta - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const c = (x, y) => parseInt(carte[Math.max(0, Math.min(ntheta - 1, y)) * nphi + ((x % nphi) + nphi) % nphi], 16) / 15 || 0;
  return (c(x0, y0) * (1 - tx) + c(x0 + 1, y0) * tx) * (1 - ty) + (c(x0, y0 + 1) * (1 - tx) + c(x0 + 1, y0 + 1) * tx) * ty;
}
