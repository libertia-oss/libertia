// Analyse de la photo pour les cheveux, la barbe, les lunettes et la carrure, entierement dans le navigateur.
//  - les CHEVEUX viennent de la segmentation de MediaPipe (hair_segmenter.tflite, Apache 2.0, 780 Ko) : un masque des cheveux sur la
//    photo, que l'on mesure dans le repere du visage (haut du front, largeur, longueur sous le menton, contour plus ou moins
//    frise, rangs de tresses) : couleur, longueur, volume, ligne du front, forme (chauve, rase, court, degrade, afro, boucles,
//    long, tresses, locks...) ;
//  - la BARBE et la MOUSTACHE : le menton, la machoire et la levre du haut compares au teint des joues ;
//  - les LUNETTES : un trait sombre continu sous chaque oeil ;
//  - la CARRURE : deduite des proportions du visage (largeur, machoire, rondeur).
// Si la segmentation n'est pas disponible (reseau, vieux telephone), on garde l'estimation par couleurs : le site ne plante jamais.
import { FilesetResolver, ImageSegmenter } from "@mediapipe/tasks-vision";

let segm = null;
let segmEchec = false;
async function segmenteur(base) {
  if (segm) return segm;
  if (segmEchec || !base.segmenteur) return null;
  try {
    const fichiers = await FilesetResolver.forVisionTasks(base.wasm);
    const options = (delegate) => ({ baseOptions: { modelAssetPath: base.segmenteur, delegate }, runningMode: "IMAGE", outputCategoryMask: true, outputConfidenceMasks: false });
    try { segm = await ImageSegmenter.createFromOptions(fichiers, options("GPU")); } catch { segm = await ImageSegmenter.createFromOptions(fichiers, options("CPU")); }
    return segm;
  } catch {
    segmEchec = true;
    return null;
  }
}
// masque binaire des cheveux { data: Uint8Array (1 = cheveux), w, h } ou null
export async function masqueCheveux(image, base) {
  const s = await segmenteur(base);
  if (!s) return null;
  try {
    const r = s.segment(image);
    const m = r.categoryMask;
    const brut = m.getAsUint8Array();
    const out = { data: Uint8Array.from(brut, (v) => (v === 1 ? 1 : 0)), w: m.width, h: m.height };
    m.close?.();
    return out;
  } catch {
    return null;
  }
}

const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const hex = (c) => `#${c.map((v) => Math.round(borne(v, 0, 255)).toString(16).padStart(2, "0")).join("")}`;
const LARGEUR = 0.155;           // largeur du visage en metres (celle de la tete 3D)

// ---------------------------------------------------------------- les cheveux
export function analyserCheveux(masque, P, w, h, pix, peau) {
  const Lw = Math.hypot(P[454].x - P[234].x, P[454].y - P[234].y);
  const c = { x: (P[33].x + P[263].x) / 2, y: (P[33].y + P[263].y) / 2 };
  const ang = Math.atan2(P[263].y - P[33].y, P[263].x - P[33].x);
  const ex = [Math.cos(ang), Math.sin(ang)], up = [Math.sin(ang), -Math.cos(ang)];
  const aXY = (x, y) => [((x - c.x) * ex[0] + (y - c.y) * ex[1]) / Lw, ((x - c.x) * up[0] + (y - c.y) * up[1]) / Lw];
  const XY = (a, b) => [c.x + (ex[0] * a + up[0] * b) * Lw, c.y + (ex[1] * a + up[1] * b) * Lw];
  const dans = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const m = (a, b) => {
    const [x, y] = XY(a, b);
    if (!dans(x, y)) return -1;                       // hors de la photo
    return masque.data[Math.min(masque.h - 1, Math.floor((y / h) * masque.h)) * masque.w + Math.min(masque.w - 1, Math.floor((x / w) * masque.w))];
  };
  const b10 = aXY(P[10].x, P[10].y)[1], b152 = aXY(P[152].x, P[152].y)[1];
  const hauteurFace = b10 - b152;

  // colonne par colonne vers le haut : debut des cheveux (ligne du front) et sommet
  const colonne = (a) => {
    let premier = null, dernier = null, vide = 0, sorti = false;
    for (let b = b10 - 0.06; b < b10 + 1.4; b += 0.01) {
      const v = m(a, b);
      if (v < 0) { sorti = true; break; }
      if (v === 1) { if (premier === null && b < b10 + 0.45) premier = b; if (premier !== null) { dernier = b; vide = 0; } } else if (premier !== null && ++vide > 3) break;
    }
    return { premier, dernier, sorti };
  };
  const cols = [];
  for (let a = -0.7; a <= 0.7001; a += 0.035) cols.push({ a, ...colonne(a) });
  const centre = cols.filter((q) => Math.abs(q.a) <= 0.3 && q.premier !== null);
  const firsts = centre.map((q) => q.premier - b10).sort((p, q) => p - q);
  const fraction = (() => {
    let n = 0, t = 0;
    for (let a = -0.7; a <= 0.7; a += 0.03) for (let b = b10 - 0.1; b <= b10 + 0.5; b += 0.03) { const v = m(a, b); if (v >= 0) { t++; if (v === 1) n++; } }
    return t ? n / t : 0;
  })();
  const aucun = fraction < 0.04 && centre.length < 3;
  const ligne = firsts.length ? borne(firsts[Math.floor(firsts.length / 2)] * LARGEUR, -0.03, 0.035) : 0;
  const sommets = cols.filter((q) => q.dernier !== null && Math.abs(q.a) <= 0.55).map((q) => q.dernier);
  const sommet = sommets.length ? Math.max(...sommets) : b10;
  const haut = borne((sommet - b10) * LARGEUR - 0.05, 0, 0.14);       // epaisseur au-dessus du crane (le crane depasse de ~5 cm le point 10)

  // sur les cotes : jusqu'ou les cheveux debordent de la tete (au niveau des yeux et du nez), et jusqu'ou ils descendent
  const lateral = (s) => {
    let best = 0;
    for (const b of [0.15, 0.0, -0.25]) {
      if (m(s * 0.56, b) !== 1 && m(s * 0.5, b) !== 1) continue;
      let a = 0.5;
      while (a < 1.7 && m(s * a, b) === 1) a += 0.02;
      best = Math.max(best, a - 0.5);
    }
    return best * LARGEUR;
  };
  const lat = (lateral(-1) + lateral(1)) / 2;
  const descend = (s) => {
    let bas = null, atteint = false;
    for (const a of [0.6, 0.72, 0.85, 1.0]) {
      if (m(s * a, b152 + 0.1) !== 1) continue;
      let b = b152 + 0.1;
      while (b > b152 - 1.2) { const v = m(s * a, b - 0.01); if (v === 1) b -= 0.01; else { if (v === -1) atteint = true; break; } }
      bas = bas === null ? b : Math.min(bas, b);
    }
    return { bas, atteint };
  };
  const dg = descend(-1), dd = descend(1);
  const basMin = [dg.bas, dd.bas].filter((v) => v !== null);
  const sousMenton = basMin.length ? Math.max(0, (b152 + 0.1 - Math.min(...basMin)) * LARGEUR) : 0;
  // jusqu'ou les cheveux descendent sur les cotes, a partir du niveau des yeux (le menton est a 0,113 m sous les yeux)
  const reach = (() => {
    let bas = 0;
    for (const s of [-1, 1]) for (const a of [0.6, 0.72, 0.85, 1.0]) {
      if (m(s * a, 0) !== 1) continue;
      let b = 0;
      while (b > -2.2) { const v = m(s * a, b - 0.015); if (v === 1) b -= 0.015; else { if (v === -1) b = -2.2; break; } }
      bas = Math.min(bas, b);
    }
    return -bas * LARGEUR;
  })();
  const longueur = borne((reach - 0.113) / 0.5, 0, 1);

  // la couleur : cheveux sombres/clairs, sans reflets ni ombres extremes
  const echant = [];
  const pas = 0.025;
  for (let a = -0.85; a <= 0.85; a += pas) for (let b = b10 - 0.05; b <= b10 + 0.7; b += pas) {
    if (m(a, b) !== 1) continue;
    const [x, y] = XY(a, b);
    const i = (Math.round(y) * w + Math.round(x)) * 4;
    echant.push([pix[i], pix[i + 1], pix[i + 2]]);
  }
  for (let a = -1.1; a <= 1.1; a += 0.1) for (let b = b152 - 0.5; b <= 0.3; b += 0.05) {
    if (Math.abs(a) < 0.55 || m(a, b) !== 1) continue;
    const [x, y] = XY(a, b);
    if (!dans(x, y)) continue;
    const i = (Math.round(y) * w + Math.round(x)) * 4;
    echant.push([pix[i], pix[i + 1], pix[i + 2]]);
  }
  let couleur = null;
  if (echant.length > 20) {
    echant.sort((p, q) => lum(p) - lum(q));
    const g = echant.slice(Math.floor(echant.length * 0.15), Math.ceil(echant.length * 0.8));
    couleur = g.reduce((s, q) => s.map((v, k) => v + q[k] / g.length), [0, 0, 0]);
  }

  // frisure : contour du sommet irregulier + luminosite des meches tres variable
  const contour = cols.filter((q) => q.dernier !== null).map((q) => q.dernier);
  let rugosite = 0;
  for (let i = 1; i < contour.length - 1; i++) rugosite += Math.abs(contour[i - 1] - 2 * contour[i] + contour[i + 1]);
  rugosite = contour.length > 3 ? rugosite / (contour.length - 2) : 0;
  let textureStd = 0;
  if (echant.length > 40) {
    const L = echant.map(lum), mu = L.reduce((s, v) => s + v, 0) / L.length;
    textureStd = Math.sqrt(L.reduce((s, v) => s + (v - mu) ** 2, 0) / L.length) / (mu + 20);
  }
  // rangs ou tresses : des alternances claires/sombres regulieres le long d'une ligne horizontale dans les cheveux
  let rangs = 0;
  {
    const ligneL = [];
    for (let a = -0.45; a <= 0.45; a += 0.01) {
      const b = b10 + 0.08 + haut / LARGEUR * 0.4;
      if (m(a, b) !== 1) { ligneL.push(null); continue; }
      const [x, y] = XY(a, b);
      const i = (Math.round(y) * w + Math.round(x)) * 4;
      ligneL.push(lum([pix[i], pix[i + 1], pix[i + 2]]));
    }
    const ok = ligneL.filter((v) => v !== null);
    if (ok.length > 60) {
      const mu = ok.reduce((s, v) => s + v, 0) / ok.length;
      let n = 0, prec = 0;
      for (const v of ligneL) { if (v === null) continue; const s = v - mu > 6 ? 1 : v - mu < -6 ? -1 : 0; if (s && prec && s !== prec) n++; if (s) prec = s; }
      rangs = n;
    }
  }
  // frisure : le contour du sommet est d'autant plus irregulier que les cheveux sont crepus, boucles ou en locks
  const frisure = borne((rugosite - 0.015) / 0.09, 0, 1);

  // la forme
  const peauLum = lum(peau);
  const volumineux = lat > 0.055 || haut > 0.06;
  let style;
  if (aucun) {
    const cuir = (() => { const E = []; for (let a = -0.25; a <= 0.25; a += 0.05) { const [x, y] = XY(a, b10 + 0.06); if (dans(x, y)) { const i = (Math.round(y) * w + Math.round(x)) * 4; E.push(lum([pix[i], pix[i + 1], pix[i + 2]])); } } return E.length ? E.reduce((s, v) => s + v, 0) / E.length : peauLum; })();
    style = cuir < peauLum * 0.72 ? "rase" : "chauve";
  } else if (reach > 0.15 && frisure > 0.8) {
    style = "locks";
  } else if (volumineux && (frisure > 0.12 || lat > 0.055)) {
    style = frisure > 0.45 || lat > 0.07 ? "afro" : "boucles";
  } else if (reach > 0.088) {
    style = rangs >= 14 ? "tresses" : "long";
  } else if (volumineux) {
    style = "boucles";
  } else if (haut < 0.012 && lat < 0.01) {
    style = "rase";
  } else if (rangs >= 14) {
    style = "nattes";
  } else {
    style = lat < 0.012 && haut > 0.03 ? "degrade" : "court";
  }
  const volume = borne(0.75 + haut / 0.05 * 0.45 + lat / 0.04 * 0.3, 0.6, 2.1);
  return {
    ok: true, style, longueur: borne(longueur, 0, 1), volume, ligne, frisure, haut, lat,
    couleur: couleur ? hex(couleur) : null, couleurRGB: couleur, fraction, rangs, sousMenton, reach, rugosite, textureStd,
  };
}

// ---------------------------------------------------------------- barbe, moustache, lunettes (mesures sur la photo)
export function analyserPilosite(pix, w, h, P, peau, medianeZone) {
  const ref = lum(peau);
  const L = Math.hypot(P[454].x - P[234].x, P[454].y - P[234].y);
  const r = Math.max(3, L * 0.03);
  const z = (i, rr = r, dy = 0) => medianeZone(P[i].x, P[i].y + dy * L, rr);
  const rap = (cc) => (cc ? lum(cc) / ref : 1);
  const menton = z(199, r, -0.02), mentonB = z(175, r * 0.9), jam = [z(172, r * 0.9), z(397, r * 0.9)].filter(Boolean), bas = z(152, r * 0.7, -0.04);
  const joueBas = [z(205, r, 0.06), z(425, r, 0.06)].filter(Boolean);
  const levre = z(164, r * 0.55), levre2 = [z(37, r * 0.5, -0.012), z(267, r * 0.5, -0.012)].filter(Boolean);
  const dChin = 1 - Math.min(rap(menton), rap(mentonB));
  const dJaw = 1 - jam.reduce((s, c) => s + rap(c), 0) / (jam.length || 1);
  const dJoue = 1 - joueBas.reduce((s, c) => s + rap(c), 0) / (joueBas.length || 1);
  const dMou = 1 - Math.min(rap(levre), levre2.length ? levre2.reduce((s, c) => s + rap(c), 0) / levre2.length : 1);
  void bas;
  let barbe = null;
  if (dChin > 0.14 && dJaw > 0.07) {
    const type = dJaw > 0.28 && dJoue > 0.15 ? "pleine" : dJaw > 0.17 ? "courte" : dChin > 0.24 && dJaw < 0.12 ? "bouc" : dChin > 0.2 ? "courte" : "ombre";
    const sombre = [menton, mentonB, ...jam].filter(Boolean).sort((p, q) => lum(p) - lum(q)).slice(0, 2);
    const col = sombre.length ? sombre.reduce((s, c) => s.map((v, k) => v + c[k] / sombre.length), [0, 0, 0]) : null;
    barbe = { type, densite: borne(dChin / 0.5, 0.2, 1), couleur: col ? hex(col.map((v) => v * 0.78)) : null };
  }
  const moustache = dMou > 0.2 ? borne(dMou / 0.5, 0.25, 1) : 0;
  return { barbe, moustache, mesures: { dChin, dJaw, dJoue, dMou } };
}

// Lunettes : sous chaque oeil, a 1,3 fois la demi-largeur de l'oeil, un trait sombre continu (la monture), plus sombre que la peau
export function analyserLunettes(pix, w, h, P, peau) {
  const ref = lum(peau);
  const arc = (a, b, h2, bas) => {
    const cx = (P[a].x + P[b].x) / 2, cy = (P[h2].y + P[bas].y) / 2;
    const demi = Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y) / 2;
    let sombres = 0, total = 0, sum = [0, 0, 0];
    for (let t = -0.15; t <= Math.PI + 0.15; t += 0.12) {
      let meilleur = 1e9, col = null;
      for (const k of [1.15, 1.25, 1.35, 1.5]) {                    // la monture peut etre un peu plus ou moins loin
        const x = Math.round(cx + Math.cos(t) * demi * k), y = Math.round(cy + Math.sin(t) * demi * k * 0.82);
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = (y * w + x) * 4;
        const l = lum([pix[i], pix[i + 1], pix[i + 2]]);
        if (l < meilleur) { meilleur = l; col = [pix[i], pix[i + 1], pix[i + 2]]; }
      }
      if (col === null) continue;
      total++;
      if (meilleur < ref * 0.62) { sombres++; sum = sum.map((v, q) => v + col[q]); }
    }
    return { f: total ? sombres / total : 0, col: sombres ? sum.map((v) => v / sombres) : null };
  };
  const d = arc(33, 133, 159, 145), g = arc(263, 362, 386, 374);
  const oui = d.f > 0.62 && g.f > 0.62;
  const col = oui ? [d.col, g.col].filter(Boolean).reduce((s, c) => s.map((v, k) => v + c[k] / 2), [0, 0, 0]) : null;
  return { lunettes: oui, couleur: col ? hex(col.map((v) => v * 0.7)) : null, score: Math.min(d.f, g.f) };
}

// ---------------------------------------------------------------- la carrure
// mesures : { lh (largeur/hauteur du visage), machoire (mâchoire/largeur) } comparees au visage moyen de MediaPipe.
// Un visage large, plein, a la machoire carree donne des epaules et un torse plus forts ; un visage long et fin, un corps plus fin.
export function analyserCorps(mesures) {
  const MOYEN = { lh: 0.8677, machoire: 0.7751 };
  const rondeur = borne((mesures.lh / MOYEN.lh - 1) * 1.6 + (mesures.machoire / MOYEN.machoire - 1) * 1.0, -0.6, 0.6);
  return {
    carrure: Math.round(borne(1 + rondeur * 0.3, 0.9, 1.14) * 100) / 100,          // largeur des epaules
    embonpoint: Math.round(borne(1 + rondeur * 0.55, 0.88, 1.28) * 100) / 100,      // epaisseur du torse, des bras et des jambes
    cou: Math.round(borne(1 + (mesures.machoire / MOYEN.machoire - 1) * 1.1, 0.88, 1.2) * 100) / 100,   // largeur du cou
  };
}
