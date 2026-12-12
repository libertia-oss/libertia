// Texture du visage : la photo est depliee en UV (1024 px) sur la tete de tete-forme.js, triangle par triangle (le maillage de
// MediaPipe), puis :
//  - la lumiere de la photo est corrigee (ombre d'un cote, flash, contre-jour : on retire la variation lente de luminosite de
//    la peau, pas les reliefs fins) ;
//  - le bord est fondu vers la couleur de peau (le front sous les cheveux, les tempes, les joues vers les oreilles) ;
//  - la couleur de peau est MESUREE sur la texture finale (mediane des joues, du front, du nez, du menton, sans yeux ni
//    bouche) : le cou et le corps de l'avatar prennent exactement ce teint.
// Tout se passe dans le navigateur ; la photo d'origine n'est jamais gardee.
import { OVALE, triangles } from "./visage3d.js";
import { uvAttache as uvAttacheCanon } from "./tete-forme.js";

// les coordonnees de texture de chaque point du visage : celles de la surface de la tete deformee (options.uv), a defaut celles du visage moyen
let UVS = null;
const uvAttache = (i) => (UVS ? [UVS[i * 2], UVS[i * 2 + 1]] : uvAttacheCanon(i));

export const TEX = 1024;
const toile = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const hex = (c) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;

const OEIL_D = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const OEIL_G = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const SOURCIL_D = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const SOURCIL_G = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
const LEVRES = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const NARINES = [98, 97, 2, 326, 327, 4];

// un polygone de landmarks, en pixels d'une grille n x n (pour les masques)
const polyUV = (ids, n) => ids.map((i) => { const [u, v] = uvAttache(i); return [u * n, (1 - v) * n]; });

// masque (n x n, Uint8) de la peau « sure » : l'ovale du visage rentre un peu, moins yeux, sourcils, levres, narines
export function masquePeau(n = 256, echelle = 0.9) {
  const c = toile(n, n);
  const x = c.getContext("2d");
  x.fillStyle = "#000";
  x.fillRect(0, 0, n, n);
  const centre = polyUV([6], n)[0];
  const ovale = polyUV(OVALE, n).map(([px, py]) => [centre[0] + (px - centre[0]) * echelle, centre[1] + (py - centre[1]) * echelle]);
  x.fillStyle = "#fff";
  x.beginPath();
  ovale.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
  x.closePath();
  x.fill();
  x.fillStyle = "#000";
  x.strokeStyle = "#000";
  x.lineJoin = "round";
  const retire = (ids, large) => {
    x.lineWidth = large;
    x.beginPath();
    polyUV(ids, n).forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.closePath();
    x.fill();
    x.stroke();
  };
  retire(OEIL_D, n * 0.022); retire(OEIL_G, n * 0.022);
  retire(SOURCIL_D, n * 0.02); retire(SOURCIL_G, n * 0.02);
  retire(LEVRES, n * 0.02);
  retire(NARINES, n * 0.012);
  const d = x.getImageData(0, 0, n, n).data;
  const m = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) m[i] = d[i * 4] > 127 ? 1 : 0;
  return m;
}

// mediane de la couleur sur un masque (en ecartant les 15 % les plus sombres et les 15 % les plus clairs)
function medianeMasque(pix, masque, n, bas = 0.15, haut = 0.85) {
  const L = [];
  for (let i = 0; i < n * n; i++) {
    if (!masque[i]) continue;
    const a = pix[i * 4 + 3];
    if (a < 250) continue;
    L.push([pix[i * 4], pix[i * 4 + 1], pix[i * 4 + 2]]);
  }
  if (L.length < 40) return null;
  L.sort((a, b) => lum(...a) - lum(...b));
  const g = L.slice(Math.floor(L.length * bas), Math.ceil(L.length * haut));
  const m = [0, 0, 0];
  for (const c of g) for (let k = 0; k < 3; k++) m[k] += c[k] / g.length;
  return m;
}

// la photo, depliee sur la texture ; `demi` : le canvas transparent en dehors du visage
function deplier(src, k, P, F, T) {
  const out = toile(T, T);
  const vc = out.getContext("2d");
  vc.imageSmoothingQuality = "high";
  const vers = (i) => { const [u, v] = uvAttache(i); return [u * T, (1 - v) * T]; };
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
    const g = d.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / l) * 0.9, y + ((y - cy) / l) * 0.9]; });
    vc.save();
    vc.beginPath();
    vc.moveTo(g[0][0], g[0][1]); vc.lineTo(g[1][0], g[1][1]); vc.lineTo(g[2][0], g[2][1]); vc.closePath();
    vc.clip();
    vc.setTransform(a, b, c, e, u0 - a * x0 - c * y0, v0 - b * x0 - e * y0);
    vc.drawImage(src, 0, 0);
    vc.restore();
  }
  return out;
}

// flou de boite separable, pondere par un masque (moyenne des seuls pixels du masque) : rend la moyenne locale
function moyenneLocale(val, masque, n, rayon) {
  const num = new Float32Array(n * n), den = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { num[i] = masque[i] ? val[i] : 0; den[i] = masque[i]; }
  const passe = (a, horizontal) => {
    const o = new Float32Array(n * n);
    for (let l = 0; l < n; l++) {
      let s = 0;
      const at = (j) => (horizontal ? a[l * n + j] : a[j * n + l]);
      for (let j = 0; j < Math.min(n, rayon); j++) s += at(j);
      for (let j = 0; j < n; j++) {
        if (j + rayon < n) s += at(j + rayon);
        if (j - rayon - 1 >= 0) s -= at(j - rayon - 1);
        if (horizontal) o[l * n + j] = s; else o[j * n + l] = s;
      }
    }
    return o;
  };
  const N = passe(passe(num, true), false), D = passe(passe(den, true), false);
  const r = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) r[i] = D[i] > 1e-3 ? N[i] / D[i] : -1;
  return r;
}

// Rend { canvas (TEX x TEX), peau: [r, g, b] (0-255, mesuree), gain: force de la correction de lumiere (1 = aucune) }
// remplit les trous d'un champ (col : m x m x 3, wt : 1 la ou la valeur est connue) par « push-pull » : moyenne pyramidale
// puis remontee interpolee ; le resultat est lisse et passe par les valeurs connues
function pousserTirer(col, wt, m) {
  const niveaux = [{ col: Float32Array.from(col), wt: Float32Array.from(wt), n: m }];
  while (niveaux[niveaux.length - 1].n > 1) {
    const f = niveaux[niveaux.length - 1], nn = f.n / 2;
    const c2 = new Float32Array(nn * nn * 3), w2 = new Float32Array(nn * nn);
    for (let y = 0; y < nn; y++) for (let x = 0; x < nn; x++) {
      let ws = 0; const cs = [0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = (y * 2 + dy) * f.n + x * 2 + dx; ws += f.wt[k]; for (let c = 0; c < 3; c++) cs[c] += f.col[k * 3 + c] * f.wt[k]; }
      w2[y * nn + x] = Math.min(1, ws / 2);
      for (let c = 0; c < 3; c++) c2[(y * nn + x) * 3 + c] = ws ? cs[c] / ws : 0;
    }
    niveaux.push({ col: c2, wt: w2, n: nn });
  }
  for (let l = niveaux.length - 2; l >= 0; l--) {
    const f = niveaux[l], g = niveaux[l + 1];
    for (let y = 0; y < f.n; y++) for (let x = 0; x < f.n; x++) {
      const k = y * f.n + x, w = f.wt[k];
      const gx = Math.min(g.n - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), gy = Math.min(g.n - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
      const x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0;
      const x1 = Math.min(g.n - 1, x0 + 1), y1 = Math.min(g.n - 1, y0 + 1);
      for (let c = 0; c < 3; c++) {
        const up = (g.col[(y0 * g.n + x0) * 3 + c] * (1 - tx) + g.col[(y0 * g.n + x1) * 3 + c] * tx) * (1 - ty) + (g.col[(y1 * g.n + x0) * 3 + c] * (1 - tx) + g.col[(y1 * g.n + x1) * 3 + c] * tx) * ty;
        f.col[k * 3 + c] = f.col[k * 3 + c] * w + up * (1 - w);
      }
      f.wt[k] = 1;
    }
  }
  return niveaux[0].col;
}

export function textureUV(image, P, F, options = {}) {
  UVS = options.uv || null;
  const T = options.taille || TEX;
  const w0 = image.naturalWidth || image.width, h0 = image.naturalHeight || image.height;
  const k = Math.min(1, 1800 / Math.max(w0, h0));
  const src = toile(Math.round(w0 * k), Math.round(h0 * k));
  src.getContext("2d").drawImage(image, 0, 0, src.width, src.height);
  const visage = deplier(src, k, P, F, T);
  // les cheveux qui passent sur le visage (frange, meches sur la joue) : ne restent pas peints dans la texture, ils sont rendus en
  // volume par cheveux-forme.js ; sous eux, la peau
  let cheveuxUV = null;
  if (options.masque) {
    const mm = options.masque;
    const mc = toile(mm.w, mm.h);
    const mx = mc.getContext("2d");
    const im = mx.createImageData(mm.w, mm.h);
    for (let i = 0; i < mm.w * mm.h; i++) { const v = mm.data[i] ? 255 : 0; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    mx.putImageData(im, 0, 0);
    const grand = toile(src.width, src.height);
    const gxx = grand.getContext("2d");
    gxx.imageSmoothingQuality = "high";
    gxx.drawImage(mc, 0, 0, src.width, src.height);
    cheveuxUV = deplier(grand, k, P, F, T);
  }

  // ---- 1. la peau mesuree et la lumiere : sur une grille de 256 (assez fin, rapide)
  const n = 256;
  const reduit = toile(n, n);
  reduit.getContext("2d").drawImage(visage, 0, 0, n, n);
  const rd = reduit.getContext("2d").getImageData(0, 0, n, n).data;
  const masque = masquePeau(n);
  if (cheveuxUV) {
    const hr = toile(n, n);
    hr.getContext("2d").drawImage(cheveuxUV, 0, 0, n, n);
    const hd = hr.getContext("2d").getImageData(0, 0, n, n).data;
    for (let i = 0; i < n * n; i++) if (hd[i * 4] > 40) masque[i] = 0;
  }
  const peauBrute = medianeMasque(rd, masque, n) || [190, 150, 125];
  const Lref = lum(...peauBrute);
  if (cheveuxUV) {
    const hv = cheveuxUV.getContext("2d").getImageData(0, 0, T, T).data;
    const vx0 = visage.getContext("2d");
    const vi0 = vx0.getImageData(0, 0, T, T);
    for (let i = 0; i < T * T; i++) {
      const t = Math.min(1, Math.max(0, (hv[i * 4] - 25) / 120));
      if (!t || vi0.data[i * 4 + 3] === 0) continue;
      for (let c = 0; c < 3; c++) vi0.data[i * 4 + c] = vi0.data[i * 4 + c] * (1 - t) + peauBrute[c] * t;
    }
    vx0.putImageData(vi0, 0, 0);
  }
  // luminosite de chaque pixel de peau, sa moyenne locale, et le gain qui ramene la peau a la luminosite mediane
  const L = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) L[i] = lum(rd[i * 4], rd[i * 4 + 1], rd[i * 4 + 2]);
  const sur = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) sur[i] = masque[i] && rd[i * 4 + 3] >= 250 ? 1 : 0;
  const loc = moyenneLocale(L, sur, n, Math.round(n * 0.16));
  const gainGrille = new Float32Array(n * n).fill(1);
  const force = options.lumiere ?? 0.9;
  let ecartMax = 1;
  for (let i = 0; i < n * n; i++) {
    if (loc[i] <= 1) continue;
    const g = Math.min(1.45, Math.max(0.7, Lref / loc[i]));
    gainGrille[i] = 1 + (g - 1) * force;
    ecartMax = Math.max(ecartMax, g, 1 / g);
  }
  // le gain est lisse (deux passes de moyenne) avant d'etre applique a la grande image
  const gainLisse = moyenneLocale(gainGrille, new Uint8Array(n * n).fill(1), n, 6);
  const gc = toile(n, n);
  const gi = gc.getContext("2d").createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = Math.round(Math.min(255, Math.max(0, (gainLisse[i] / 2) * 255))); gi.data[i * 4] = gi.data[i * 4 + 1] = gi.data[i * 4 + 2] = v; gi.data[i * 4 + 3] = 255; }
  gc.getContext("2d").putImageData(gi, 0, 0);
  const gros = toile(T, T);
  const gx = gros.getContext("2d");
  gx.imageSmoothingEnabled = true;
  gx.imageSmoothingQuality = "high";
  gx.drawImage(gc, 0, 0, T, T);
  const gd = gx.getImageData(0, 0, T, T).data;
  const vx = visage.getContext("2d");
  const vi = vx.getImageData(0, 0, T, T);
  const vd = vi.data;
  for (let i = 0; i < T * T; i++) {
    const g = (gd[i * 4] / 255) * 2;
    vd[i * 4] = Math.min(255, vd[i * 4] * g);
    vd[i * 4 + 1] = Math.min(255, vd[i * 4 + 1] * g);
    vd[i * 4 + 2] = Math.min(255, vd[i * 4 + 2] * g);
  }
  vx.putImageData(vi, 0, 0);

  // ---- 2. la couleur de peau de l'avatar : mediane de la texture CORRIGEE (le corps prend exactement ce teint)
  reduit.getContext("2d").clearRect(0, 0, n, n);
  reduit.getContext("2d").drawImage(visage, 0, 0, n, n);
  const rd2 = reduit.getContext("2d").getImageData(0, 0, n, n).data;
  // le teint : le centre du visage (joues, front, arete du nez), ou la peau est franche (le contour est ombre par la machoire, les cheveux)
  const masqueCentre = masquePeau(n, 0.72);
  if (cheveuxUV) { const hr = toile(n, n); hr.getContext("2d").drawImage(cheveuxUV, 0, 0, n, n); const hd = hr.getContext("2d").getImageData(0, 0, n, n).data; for (let i = 0; i < n * n; i++) if (hd[i * 4] > 40) masqueCentre[i] = 0; }
  // le teint est MESURE sur des pastilles des joues et de l'arete du nez de la texture corrigee (la peau la plus franche) ; le cou et le
  // corps prennent exactement ce teint
  const pastilles = [];
  for (const i of [50, 280, 205, 425, 118, 347, 117, 346, 197]) {
    const [u, v] = uvAttache(i);
    const px = Math.round(u * T), py = Math.round((1 - v) * T);
    const d = visage.getContext("2d").getImageData(px - 9, py - 9, 18, 18).data;
    const c = [0, 0, 0];
    let nb = 0;
    for (let q = 0; q < d.length; q += 4) if (d[q + 3] > 250) { nb++; for (let k = 0; k < 3; k++) c[k] += d[q + k]; }
    if (nb > 60) pastilles.push(c.map((x) => x / nb));
  }
  pastilles.sort((p, q) => lum(...p) - lum(...q));
  const gardees = pastilles.length > 4 ? pastilles.slice(1, -1) : pastilles;
  const peau = gardees.length ? gardees.reduce((s, c) => s.map((x, k) => x + c[k] / gardees.length), [0, 0, 0]) : (medianeMasque(rd2, masqueCentre, n, 0.3, 0.85) || medianeMasque(rd2, masque, n) || peauBrute);

  const vi2 = vx.getImageData(0, 0, T, T);
  const vd2 = () => vi2.data;
  // ---- 3. nettoyage du bord : un fond blanc, un col de chemise ou une meche de couleur franche qui deborde sur le contour du
  // visage est ramene a la peau (les poils et les ombres, plus sombres, restent : ils servent a la barbe)
  // quel cote du visage est le plus ecarte de l'objectif ? (le nez est plus pres de son bord)
  const dG = Math.abs(P[1].x - P[234].x), dD = Math.abs(P[454].x - P[1].x);
  const coteLoin = Math.min(dG, dD) < Math.max(dG, dD) * 0.8 ? (dG < dD ? -1 : 1) : 0;
  const polyMasque = (echelleX, echelleY, taille, flou = 0) => {
    // le cote tourne a l'ecart de l'objectif (visage de 3/4) frole souvent le fond ou le col : on y rentre davantage le contour
    const c = toile(taille, taille);
    const x = c.getContext("2d");
    const ctr = polyUV([6], taille)[0];
    x.fillStyle = "#000";
    x.beginPath();
    polyUV(OVALE, taille).forEach(([px, py], i) => { const loin = coteLoin !== 0 && (px - ctr[0]) * coteLoin > 0; const X = ctr[0] + (px - ctr[0]) * echelleX * (loin ? 0.86 : 1), Y = ctr[1] + (py - ctr[1]) * echelleY; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); });
    x.closePath();
    x.fill();
    void flou;
    return c;
  };
  const lisser = (src, tailleFinale) => {
    // un flou doux et gratuit, sans canvas.filter (absent de certains navigateurs mobiles) : reduction puis agrandissement
    const c = toile(tailleFinale, tailleFinale);
    const x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    x.drawImage(src, 0, 0, tailleFinale, tailleFinale);
    return c;
  };
  {
    const interieur = lisser(polyMasque(0.74, 0.8, 128), T);
    const id = interieur.getContext("2d").getImageData(0, 0, T, T).data;
    const refL = lum(...peau);
    for (let i = 0; i < T * T; i++) {
      if (vd2()[i * 4 + 3] === 0) continue;
      const zone = 1 - id[i * 4 + 3] / 255;
      if (zone < 0.02) continue;
      const r = vd2()[i * 4], g = vd2()[i * 4 + 1], bl = vd2()[i * 4 + 2];
      const dist = Math.hypot(r - peau[0], g - peau[1], bl - peau[2]);
      const L0 = lum(r, g, bl);
      const clair = L0 > refL * 0.8 ? 1 : 0.3;
      const t = Math.max(Math.min(1, Math.max(0, (dist - 42) / 50)) * clair, Math.min(1, Math.max(0, (L0 / refL - 1.12) / 0.2))) * zone;
      if (!t) continue;
      vd2()[i * 4] = r + (peau[0] - r) * t; vd2()[i * 4 + 1] = g + (peau[1] - g) * t; vd2()[i * 4 + 2] = bl + (peau[2] - bl) * t;
    }
    vx.putImageData(vi2, 0, 0);
  }
  // ---- 4. raccord sans couture (a la maniere d'un « collage de Poisson ») : sur l'anneau du bord du visage, on mesure l'ecart
  // entre la photo (lissee) et le teint de l'avatar ; cet ecart est etendu en douceur sur tout le visage (push-pull) et retire.
  // Le bord du visage arrive ainsi pile au teint du reste de la tete, du cou et des oreilles, sans marche ni liseré sombre ;
  // les details (yeux, rides, barbe) restent, seule la couleur « de fond » glisse.
  const m = 128;
  const bas = toile(m, m);
  bas.getContext("2d").drawImage(visage, 0, 0, m, m);
  const sd = bas.getContext("2d").getImageData(0, 0, m, m).data;
  const dehors = lisser(polyMasque(0.84, 0.88, 128), m).getContext("2d").getImageData(0, 0, m, m).data;
  const dedans = lisser(polyMasque(0.7, 0.76, 128), m).getContext("2d").getImageData(0, 0, m, m).data;
  // la couleur lissee de la photo (moyenne locale des seuls pixels de photo)
  const valide = new Uint8Array(m * m);
  for (let i = 0; i < m * m; i++) valide[i] = sd[i * 4 + 3] > 240 ? 1 : 0;
  const lisse = [0, 1, 2].map((c) => { const v = new Float32Array(m * m); for (let i = 0; i < m * m; i++) v[i] = sd[i * 4 + c]; return moyenneLocale(v, valide, m, 3); });
  const ecart = new Float32Array(m * m * 3), poidsEcart = new Float32Array(m * m);
  for (let i = 0; i < m * m; i++) {
    // l'anneau : dans l'ovale large mais hors de l'ovale serre
    const anneau = valide[i] && dehors[i * 4 + 3] > 140 && dedans[i * 4 + 3] < 60;
    if (!anneau) continue;
    // une barbe, une meche ou une monture (bien plus sombres que la peau) ne sont pas des ecarts de teint : on les garde
    const Lp = lum(lisse[0][i], lisse[1][i], lisse[2][i]);
    if (Lp < lum(...peau) * 0.62) continue;
    poidsEcart[i] = 1;
    for (let c = 0; c < 3; c++) ecart[i * 3 + c] = Math.max(-50, Math.min(50, peau[c] - lisse[c][i]));
  }
  const champ = pousserTirer(ecart, poidsEcart, m);
  const ch = toile(m, m);
  const chd = ch.getContext("2d").createImageData(m, m);
  // l'ecart est code autour de 128 (+-127) ; il s'eteint au centre du visage (joues, nez, front : la ou le teint est mesure)
  for (let i = 0; i < m * m; i++) {
    const att = 1 - (dedans[i * 4 + 3] / 255);
    for (let c = 0; c < 3; c++) chd.data[i * 4 + c] = Math.max(0, Math.min(255, 128 + champ[i * 3 + c] * att * 0.5));
    chd.data[i * 4 + 3] = 255;
  }
  ch.getContext("2d").putImageData(chd, 0, 0);
  const chG = toile(T, T);
  const chx = chG.getContext("2d");
  chx.imageSmoothingQuality = "high";
  chx.drawImage(ch, 0, 0, T, T);
  const cd = chx.getImageData(0, 0, T, T).data;
  const vi3 = vx.getImageData(0, 0, T, T);
  for (let i = 0; i < T * T; i++) {
    if (!vi3.data[i * 4 + 3]) continue;
    for (let c = 0; c < 3; c++) vi3.data[i * 4 + c] = Math.max(0, Math.min(255, vi3.data[i * 4 + c] + (cd[i * 4 + c] - 128) * 2));
  }
  vx.putImageData(vi3, 0, 0);
  // ---- 5. le fond : le teint de l'avatar (celui du cou et des oreilles) ; le visage s'y fond sur un bord large
  const out = toile(T, T);
  const ox = out.getContext("2d");
  ox.fillStyle = hex(peau);
  ox.fillRect(0, 0, T, T);
  const masqueDoux = lisser(lisser(polyMasque(0.88, 0.9, 96), 20), T);
  vx.globalCompositeOperation = "destination-in";
  vx.drawImage(masqueDoux, 0, 0);
  vx.globalCompositeOperation = "source-over";
  ox.drawImage(visage, 0, 0);
  return { canvas: out, peau, peauHex: hex(peau), correction: ecartMax, masque, n };
}

// ---------------------------------------------------------------- la carte de la barbe
// Une grille de 16 x 10 cases sur le bas du visage (dans le repere de la texture) : la « pilosite » de chaque case, de 0 (peau nue) a
// 15 (tres dense), d'apres l'assombrissement de la texture par rapport a la peau. La barbe et la moustache en volume (cheveux-forme.js)
// ne poussent que la ou la photo montre des poils : leur forme est celle de la personne. Les levres sont exclues.
export const CARTE = { w: 16, h: 10, u0: 0.18, u1: 0.82, v0: 0.1, v1: 0.345 };
export function carteBarbe(canvas, peau) {
  const T = canvas.width;
  const ref = lum(...peau);
  const lev = polyUV(LEVRES, T);
  const cx = lev.reduce((s, p) => s + p[0], 0) / lev.length, cy = lev.reduce((s, p) => s + p[1], 0) / lev.length;
  const gl = toile(T, T).getContext("2d");
  gl.beginPath();
  lev.forEach(([x, y], i) => { const X = cx + (x - cx) * 1.3, Y = cy + (y - cy) * 1.55; if (i) gl.lineTo(X, Y); else gl.moveTo(X, Y); });
  gl.closePath();
  // seules les cases DANS le visage comptent (au-dela du contour, la texture n'est que le fond de peau)
  const go = toile(T, T).getContext("2d");
  const centre6 = polyUV([6], T)[0];
  go.beginPath();
  polyUV(OVALE, T).forEach(([x, y], i) => { const X = centre6[0] + (x - centre6[0]) * 0.93, Y = centre6[1] + (y - centre6[1]) * 0.9; if (i) go.lineTo(X, Y); else go.moveTo(X, Y); });
  go.closePath();
  const petit = toile(CARTE.w * 4, CARTE.h * 4);
  const pc = petit.getContext("2d");
  pc.imageSmoothingQuality = "high";
  const sx = CARTE.u0 * T, sw = (CARTE.u1 - CARTE.u0) * T;
  const sy = (1 - CARTE.v1) * T, sh = (CARTE.v1 - CARTE.v0) * T;
  pc.drawImage(canvas, sx, sy, sw, sh, 0, 0, CARTE.w * 4, CARTE.h * 4);
  const d = pc.getImageData(0, 0, CARTE.w * 4, CARTE.h * 4).data;
  let s = "";
  for (let j = 0; j < CARTE.h; j++) for (let i = 0; i < CARTE.w; i++) {
    // la case la plus sombre des 4 x 4 pixels moyennes : on garde la moyenne
    let m = 0;
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const k = ((j * 4 + b) * CARTE.w * 4 + i * 4 + a) * 4; m += lum(d[k], d[k + 1], d[k + 2]) / 16; }
    const px = sx + ((i + 0.5) / CARTE.w) * sw, py = sy + ((j + 0.5) / CARTE.h) * sh;
    const dedansLevres = gl.isPointInPath(px, py);
    // les poils sont sombres ET pas plus rouges que la peau (les levres, le rouge a levres, les ombres rosees ne comptent pas)
    let rouge = 0;
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const k = ((j * 4 + b) * CARTE.w * 4 + i * 4 + a) * 4; rouge += (d[k] - d[k + 1]) / (d[k] + d[k + 1] + 1) / 16; }
    const rougeRef = (peau[0] - peau[1]) / (peau[0] + peau[1] + 1);
    const levresProches = rouge > rougeRef + 0.07;
    const dark = dedansLevres || levresProches || !go.isPointInPath(px, py) ? 0 : Math.min(1, Math.max(0, (1 - m / ref - 0.14) / 0.4));
    s += Math.round(dark * 15).toString(16);
  }
  return s;
}
// la densite (0-1) de la carte en un point de la texture (u, v), interpolee
export function lireCarte(carte, u, v) {
  const fx = ((u - CARTE.u0) / (CARTE.u1 - CARTE.u0)) * CARTE.w - 0.5;
  const fy = ((CARTE.v1 - v) / (CARTE.v1 - CARTE.v0)) * CARTE.h - 0.5;
  if (fx < -1 || fy < -1 || fx > CARTE.w || fy > CARTE.h) return 0;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const c = (x, y) => (x < 0 || y < 0 || x >= CARTE.w || y >= CARTE.h ? 0 : parseInt(carte[y * CARTE.w + x], 16) / 15 || 0);
  return (c(x0, y0) * (1 - tx) + c(x0 + 1, y0) * tx) * (1 - ty) + (c(x0, y0 + 1) * (1 - tx) + c(x0 + 1, y0 + 1) * tx) * ty;
}
