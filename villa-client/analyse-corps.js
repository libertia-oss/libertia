// Analyse d'une photo EN PIED, entierement dans le navigateur (jamais envoyee) : le modele de pose de MediaPipe (pose_landmarker_lite, Apache
// 2.0, 5,8 Mo) donne les articulations ET la silhouette de la personne ; on mesure la largeur de la silhouette a la hauteur des epaules,
// de la poitrine, de la taille, des hanches, des cuisses et des mollets, et l'epaisseur des bras, en fraction de la hauteur du corps. Ces
// largeurs, comparees a celles du corps de base (REF_CORPS : meme mesure faite sur lui), donnent les multiplicateurs de la morphologie
// (humain.js MORPHO_NEUTRE). Si le modele n'est pas disponible ou que la photo ne convient pas, on le dit et on garde un corps par defaut.
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

let detecteur = null;
let echec = false;
async function charger(base) {
  if (detecteur) return detecteur;
  if (echec || !base.pose) return null;
  try {
    const fichiers = await FilesetResolver.forVisionTasks(base.wasm);
    const options = (delegate) => ({ baseOptions: { modelAssetPath: base.pose, delegate }, runningMode: "IMAGE", numPoses: 1, outputSegmentationMasks: true });
    try { detecteur = await PoseLandmarker.createFromOptions(fichiers, options("GPU")); } catch { detecteur = await PoseLandmarker.createFromOptions(fichiers, options("CPU")); }
    return detecteur;
  } catch {
    echec = true;
    return null;
  }
}

// ---------------------------------------------------------------- mesure des largeurs sur un masque binaire
// masque : Uint8Array w x h (1 = la personne) ; L : { i: {x, y} } les articulations en pixels (indices MediaPipe : 0 nez, 11/12 epaules, 13/14
// coudes, 15/16 poignets, 23/24 hanches, 25/26 genoux, 27/28 chevilles). Rend les largeurs / la hauteur du corps.
export const NIVEAUX = ["epaules", "poitrine", "taille", "hanches", "cuisses", "mollets"];
export function largeursDepuisMasque(masque, w, h, L) {
  // la hauteur du corps : du haut de la tete aux pieds (le masque), a defaut des chevilles
  let haut = h, bas = 0;
  for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x += 2) n += masque[y * w + x]; if (n) { haut = Math.min(haut, y); bas = Math.max(bas, y); } }
  const H = bas - haut;
  if (H < 50) return null;
  const dist = (a, b) => Math.hypot(L[a].x - L[b].x, L[a].y - L[b].y);
  const mil = (a, b) => ({ x: (L[a].x + L[b].x) / 2, y: (L[a].y + L[b].y) / 2 });
  const ep = mil(11, 12), hc = mil(23, 24), ge = mil(25, 26), ch = mil(27, 28);
  // epaisseur des bras : a mi-os, perpendiculairement (sur le masque entier)
  const epais = (a, b, t) => {
    const mx = L[a].x + (L[b].x - L[a].x) * t, my = L[a].y + (L[b].y - L[a].y) * t;
    const dx = L[b].x - L[a].x, dy = L[b].y - L[a].y, l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;
    let g = 0, p = 0;
    for (let i = 0; i < 0.12 * H; i++) { const px = Math.round(mx + nx * i), py = Math.round(my + ny * i); if (px < 0 || py < 0 || px >= w || py >= h || !masque[py * w + px]) break; p = i; }
    for (let i = 0; i < 0.12 * H; i++) { const px = Math.round(mx - nx * i), py = Math.round(my - ny * i); if (px < 0 || py < 0 || px >= w || py >= h || !masque[py * w + px]) break; g = i; }
    return g + p + 1;
  };
  // (un bras colle au torse : le balayage ne s'arrete pas au bord du bras ; l'anatomie borne l'epaisseur)
  const tBras = Math.min(0.07 * H, (epais(11, 13, 0.5) + epais(12, 14, 0.5)) / 2), tAvant = Math.min(0.06 * H, (epais(13, 15, 0.45) + epais(14, 16, 0.45)) / 2);
  // la position (x) de l'os d'un bras a la hauteur yy (ou null si l'os ne passe pas par la)
  const osX = (cote, yy) => {
    const [s0, e0, p0] = cote < 0 ? [11, 13, 15] : [12, 14, 16];
    for (const [a, b] of [[s0, e0], [e0, p0]]) {
      const y0 = L[a].y, y1 = L[b].y;
      if (yy >= Math.min(y0, y1) && yy <= Math.max(y0, y1) && Math.abs(y1 - y0) > 1) return { x: L[a].x + (L[b].x - L[a].x) * ((yy - y0) / (y1 - y0)), t: b === e0 || a === s0 ? (a === s0 ? tBras : tAvant) : tAvant };
    }
    return null;
  };
  // largeur de la bande continue autour de l'axe du corps, a la hauteur yy (les petits trous de 3 px sont combles) ; si un bras colle au
  // torse DANS cette bande, on retire son epaisseur : ce qu'on veut, c'est le torse (ou les jambes), pas le bras
  const largeur = (yy, cx, sansBras) => {
    const m = masque;
    const y = Math.max(0, Math.min(h - 1, Math.round(yy)));
    let x = Math.round(cx);
    let d = 0;
    while (d < 0.12 * H && !m[y * w + Math.max(0, Math.min(w - 1, x + d))] && !m[y * w + Math.max(0, Math.min(w - 1, x - d))]) d++;
    if (!m[y * w + Math.max(0, Math.min(w - 1, x + d))]) x -= d; else x += d;
    let g = x, dr = x, vide = 0;
    for (let i = x; i >= 0; i--) { if (m[y * w + i]) { g = i; vide = 0; } else if (++vide > 3) break; }
    vide = 0;
    for (let i = x; i < w; i++) { if (m[y * w + i]) { dr = i; vide = 0; } else if (++vide > 3) break; }
    let wd = dr - g + 1;
    if (sansBras) {
      for (const cote of [-1, 1]) {
        const o = osX(cote, y);
        if (!o) continue;
        // le bras est colle au bord de la bande : son os est a moins d'une epaisseur du bord
        const bord = cote < 0 ? g : dr;
        if (Math.abs(o.x - bord) < o.t * 0.9 + 0.01 * H) wd -= o.t;
      }
    }
    return Math.max(wd, 0.4 * (dr - g + 1));
  };
  const axeA = (yy) => {                 // l'axe du corps : de l'epaule au bassin, puis aux chevilles
    if (yy <= hc.y) return ep.x + (hc.x - ep.x) * ((yy - ep.y) / (hc.y - ep.y || 1));
    return hc.x + (ch.x - hc.x) * Math.min(1, (yy - hc.y) / (ch.y - hc.y || 1));
  };
  const y = {
    epaules: ep.y + 0.02 * H, poitrine: ep.y + 0.3 * (hc.y - ep.y), taille: ep.y + 0.68 * (hc.y - ep.y),
    hanches: hc.y + 0.03 * (ge.y - hc.y), cuisses: hc.y + 0.45 * (ge.y - hc.y), mollets: ge.y + 0.32 * (ch.y - ge.y),
  };
  // une jambe seule : la bande autour de son axe (hanche -> genou -> cheville), moyenne des deux
  const axeJambe = (cote, yy) => {
    const [a, b, c] = cote < 0 ? [23, 25, 27] : [24, 26, 28];
    return yy <= L[b].y ? L[a].x + (L[b].x - L[a].x) * ((yy - L[a].y) / (L[b].y - L[a].y || 1)) : L[b].x + (L[c].x - L[b].x) * Math.min(1, (yy - L[b].y) / (L[c].y - L[b].y || 1));
  };
  const out = { H, haut, bas };
  for (const n of NIVEAUX) {
    // aux epaules on garde les bras (les deltoides font la carrure) ; ailleurs, le torse seul ; les jambes sont celles de la silhouette
    out[n] = (n === "cuisses" || n === "mollets" ? (largeur(y[n], axeJambe(-1, y[n]), false) + largeur(y[n], axeJambe(1, y[n]), false)) / 2 : largeur(y[n], axeA(y[n]), n !== "epaules")) / H;
  }
  out.bras = tBras / H;
  out.avantbras = tAvant / H;
  // proportions des os (en fraction de la hauteur du corps)
  // la surface de la silhouette des epaules aux chevilles (bras compris), autour de l'axe du corps, divisee par H^2 : un indice de corpulence
  // qui ne depend ni des bras colles au torse ni de la hauteur des rangees
  {
    let n = 0;
    for (let yy = Math.round(ep.y); yy <= Math.round(ch.y); yy++) {
      const cx = Math.round(axeA(yy));
      for (let xx = Math.max(0, cx - Math.round(0.3 * H)); xx <= Math.min(w - 1, cx + Math.round(0.3 * H)); xx++) n += masque[Math.max(0, Math.min(h - 1, yy)) * w + xx];
    }
    out.aire = n / (H * H);
  }
  out.epauleJoint = dist(11, 12) / H;
  out.hancheJoint = dist(23, 24) / H;
  out.os = { jambe: (dist(23, 25) + dist(25, 27) + dist(24, 26) + dist(26, 28)) / 2 / H, buste: dist(11, 23) / H, brasLong: (dist(11, 13) + dist(13, 15)) / H };
  return out;
}

// Les valeurs de REFERENCE sont la mediane de 12 photos en pied de personnes inconnues (outils/banc/photos-corps.json), mesurees avec la MEME
// fonction : un corps « moyen » dans le meme domaine de mesure (habits compris) vaut 1. Le corps de base (humain.js) est dessine aux proportions
// humaines moyennes ; ses multiplicateurs valent 1.
export const REF_CORPS = { epaules: 0.2496, hancheJoint: 0.0958, aire: 0.15 };
// le gain qui rend la reponse de l'indice de corpulence mesure sur le RENDU egale a celle mesuree sur la photo (voir outils/essai_avatar_corps.mjs --calibrer)
export const GAIN_CORPULENCE = 1.2;

const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const arr = (x) => Math.round(x * 100) / 100;
// Quatre nombres fiables, sur des photos habillees, donnent toute la morphologie : la carrure (epaules), la largeur des hanches (articulations),
// la corpulence (taille + hanches, vues de face) et le rapport taille/hanches. Les autres parties du corps (poitrine, cuisses, mollets, bras)
// en decoulent comme dans un corps humain. La profondeur (devant-derriere) ne se voit pas de face : elle suit la largeur, un peu moins.
export function parametresCorps(m) {
  const ep = borne(m.epaules / REF_CORPS.epaules, 0.86, 1.2);
  const hj = borne(m.hancheJoint / REF_CORPS.hancheJoint, 0.86, 1.25);
  const E = borne(1 + (m.aire / REF_CORPS.aire - 1) * GAIN_CORPULENCE, 0.82, 1.4);
  return { ep, hj, E, whr: 1 };
}
export function morphologieDepuis({ ep, hj, E, whr }) {
  const prof = (v) => borne(1 + (v - 1) * 1.0, 0.7, 1.7);
  const poitrine = borne(Math.pow(E, 0.8) * Math.pow(ep, 0.3), 0.8, 1.4);
  const taille = borne(E * Math.pow(whr, 0.8), 0.78, 1.3);
  const hanches = borne(Math.pow(E, 0.5) * Math.pow(hj, 0.7), 0.82, 1.4);
  return {
    epaules: arr(ep), poitrine: arr(poitrine), poitrineProf: arr(prof(poitrine)), taille: arr(taille), tailleProf: arr(prof(taille)),
    hanches: arr(hanches), fessesProf: arr(prof(hanches)), cuisses: arr(borne(Math.pow(E, 0.8) * Math.pow(hj, 0.3), 0.8, 1.4)), mollets: arr(borne(Math.pow(E, 0.5), 0.85, 1.25)),
    ventre: arr(borne(1 + (E - 1) * 1.6 + (whr - 1) * 0.8, 0.9, 1.7)), bras: arr(borne(Math.pow(E, 0.6), 0.85, 1.3)), avantbras: arr(borne(Math.pow(E, 0.45), 0.88, 1.22)), cou: 1, hauteur: 1,
  };
}
export const morphologieDe = (m) => morphologieDepuis(parametresCorps(m));

// Analyse une image (HTMLImageElement, canvas...) : { ok, message } ou { ok, silhouette, mesures, os, masque, points, avertissement }
export async function analyserCorps(image, base) {
  const d = await charger(base);
  if (!d) return { ok: false, message: "Le modèle de silhouette n'est pas disponible sur cet appareil : on garde un corps par défaut." };
  let res;
  try { res = d.detect(image); } catch (e) { return { ok: false, message: "L'analyse du corps n'a pas marché : " + (e && e.message || e) }; }
  if (!res.landmarks || !res.landmarks.length || !res.segmentationMasks || !res.segmentationMasks.length) return { ok: false, message: "Aucune personne trouvée. Prenez une photo en pied, de face, les bras le long du corps." };
  const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
  const m = res.segmentationMasks[0];
  const conf = m.getAsFloat32Array();
  const masque = new Uint8Array(m.width * m.height);
  for (let i = 0; i < masque.length; i++) masque[i] = conf[i] > 0.5 ? 1 : 0;
  const mw = m.width, mh = m.height;
  m.close?.();
  const L = {};
  res.landmarks[0].forEach((p, i) => { L[i] = { x: p.x * mw, y: p.y * mh, v: p.visibility }; });
  const mesures = largeursDepuisMasque(masque, mw, mh, L);
  if (!mesures) return { ok: false, message: "La silhouette est trop petite : éloignez-vous pour qu'on voie le corps entier." };
  if (mesures.epauleJoint < 0.12) return { ok: false, message: "Le corps est de profil ou trop tourné : mettez-vous bien de face, les bras le long du corps." };
  let avertissement = "";
  const vis = [11, 12, 23, 24, 25, 26, 27, 28].map((i) => L[i].v);
  if (mesures.bas > mh - 3 || Math.min(...vis) < 0.5) avertissement = "On ne voit pas tout le corps (pieds ou hanches coupés) : le résultat est moins précis.";
  const ecartPieds = Math.abs(L[27].x - L[28].x) / mesures.H;
  if (ecartPieds > 0.3) avertissement = avertissement || "Jambes très écartées : tenez-vous droit, pieds à peine séparés.";
  return { ok: true, avertissement, mesures, parametres: parametresCorps(mesures), silhouette: morphologieDe(mesures), os: mesures.os, masque: { data: masque, w: mw, h: mh }, points: L, tailleImage: [w, h] };
}
