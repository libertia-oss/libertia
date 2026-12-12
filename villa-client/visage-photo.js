// Analyse d'une photo de visage, entierement dans le navigateur (la photo ne quitte jamais l'appareil) :
// MediaPipe Face Landmarker pose 478 points sur le visage ; on en tire les proportions (largeur, machoire,
// yeux, nez, bouche...) comparees a un visage moyen, et les couleurs (peau, yeux, levres, cheveux).
// Le resultat est un reglage d'avatar (voir style-avatar.js) que la personne peut ensuite retoucher.

import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { texturePhoto } from "./humain.js";
import { encoder, redresser } from "./visage3d.js";
import { carteBarbe, textureUV } from "./texture-visage.js";
import { carteCheveux } from "./carte-cheveux.js";
import { choisirDefaut, silhouetteDe } from "./corps-defaut.js";
import { construireTete, uvDesPoints } from "./tete-forme.js";
import { analyserCheveux, analyserCorps, analyserLunettes, analyserPilosite, masqueCheveux } from "./analyse-cheveux.js";

// les proportions du visage moyen de MediaPipe (canonical_face_model), mesurees une fois pour toutes
const MOYEN = { lh: 0.8677, machoire: 0.7751, yeuxEcart: 0.4112, yeuxTaille: 0.1690, ouverture: 0.2586, nezLargeur: 0.1834, nezLong: 0.3034, bouche: 0.3205, levres: 0.0920, menton: 0.2286 };
// on accentue un peu les ecarts a la moyenne : c'est ce qui rend un avatar ressemblant (comme une caricature douce)
const ACCENT = 1.3;

let detecteur = null;
async function charger(base) {
  if (detecteur) return detecteur;
  const fichiers = await FilesetResolver.forVisionTasks(base.wasm);
  const options = (delegate) => ({ baseOptions: { modelAssetPath: base.modele, delegate }, runningMode: "IMAGE", numFaces: 1, outputFacialTransformationMatrixes: true });
  try {
    detecteur = await FaceLandmarker.createFromOptions(fichiers, options("GPU"));
  } catch {
    detecteur = await FaceLandmarker.createFromOptions(fichiers, options("CPU"));
  }
  return detecteur;
}

// Les points bruts d'une image (pour le banc de ressemblance) : { P: [{x, y, z}] en pixels, matrice } ou null
export async function detecterPoints(image, base) {
  const d = await charger(base);
  const res = d.detect(image);
  if (!res.faceLandmarks?.length) return null;
  const w = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  return { P: res.faceLandmarks[0].map((p) => ({ x: p.x * w, y: p.y * h, z: p.z * w })), matrice: res.facialTransformationMatrixes?.[0]?.data };
}

const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const vers = (mesure, moyenne, mini = 0.8, maxi = 1.2) => borne(1 + (mesure / moyenne - 1) * ACCENT, mini, maxi);

// couleur mediane d'une petite zone de l'image (en ignorant les reflets et les ombres les plus fortes)
function mediane(pix, w, h, cx, cy, r, filtre = null) {
  const L = [];
  for (let y = Math.round(cy - r); y <= cy + r; y++) {
    for (let x = Math.round(cx - r); x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      const i = (y * w + x) * 4;
      const c = [pix[i], pix[i + 1], pix[i + 2]];
      if (filtre && !filtre(c)) continue;
      L.push(c);
    }
  }
  if (!L.length) return null;
  L.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
  const garde = L.slice(Math.floor(L.length * 0.2), Math.max(Math.floor(L.length * 0.2) + 1, Math.floor(L.length * 0.8)));
  const m = [0, 0, 0];
  for (const c of garde) for (let k = 0; k < 3; k++) m[k] += c[k];
  return m.map((s) => s / garde.length);
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const ecart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex = (c) => `#${c.map((v) => Math.round(borne(v, 0, 255)).toString(16).padStart(2, "0")).join("")}`;
const melange = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);

// Analyse une image (HTMLImageElement, canvas...). Rend { ok, message } ou { ok, avatar, mesures, points }.
// la texture enregistree dans le profil : plus petite que celle de la creation (1024 px), en WebP si le navigateur sait (sinon JPEG)
function enWebp(c, n, q = 0.72) {
  // la plus grande taille (1024, 768, 512 px) dont l'image tient dans ~45 000 caracteres : pas de lourde donnee par joueur
  for (const t of [Math.min(n, 1024), 768, 512]) {
    if (t > n) continue;
    const petit = document.createElement("canvas");
    petit.width = petit.height = t;
    const pc = petit.getContext("2d");
    pc.imageSmoothingQuality = "high";
    pc.drawImage(c, 0, 0, t, t);
    let url = petit.toDataURL("image/webp", q);
    if (!url.startsWith("data:image/webp")) url = petit.toDataURL("image/jpeg", q);
    if (url.length <= 45000 || t === 512) return url;
  }
  return null;
}
let erreurTexture = null;
export async function analyserPhoto(image, base) {
  const d = await charger(base);
  const res = d.detect(image);
  if (!res.faceLandmarks?.length) return { ok: false, message: "Aucun visage trouvé. Prenez une photo de face, bien éclairée, le visage entier visible." };
  const w = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  const P = res.faceLandmarks[0].map((p) => ({ x: p.x * w, y: p.y * h, z: p.z * w }));
  const dist = (a, b) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y);
  const milieu = (a, b) => ({ x: (P[a].x + P[b].x) / 2, y: (P[a].y + P[b].y) / 2 });
  const L = dist(234, 454);                    // largeur du visage (d'une pommette a l'autre)
  const H = dist(10, 152);                     // hauteur (haut du front -> menton)

  // la tete doit etre de face : le nez a mi-chemin entre les deux bords du visage
  const gauche = Math.hypot(P[1].x - P[234].x, P[1].y - P[234].y);
  const droite = Math.hypot(P[1].x - P[454].x, P[1].y - P[454].y);
  const lacet = Math.abs(gauche - droite) / (gauche + droite);
  const avertissement = lacet > 0.18 ? "Votre tête est un peu tournée : pour un meilleur résultat, regardez bien l'objectif." : L < 90 ? "Le visage est petit sur la photo : rapprochez-vous pour plus de précision." : "";

  const oeilD = milieu(33, 133);
  const oeilG = milieu(362, 263);
  const mesures = {
    lh: L / H,
    machoire: dist(172, 397) / L,
    yeuxEcart: Math.hypot(oeilD.x - oeilG.x, oeilD.y - oeilG.y) / L,
    yeuxTaille: (dist(33, 133) + dist(362, 263)) / 2 / L,
    ouverture: (dist(159, 145) / dist(33, 133) + dist(386, 374) / dist(362, 263)) / 2,
    nezLargeur: dist(98, 327) / L,
    nezLong: dist(168, 2) / H,
    bouche: dist(61, 291) / L,
    levres: (dist(0, 13) + dist(14, 17)) / L,
    menton: dist(17, 152) / H,
  };
  // un grand sourire elargit la bouche et ferme les yeux : on en tient compte
  const sourire = borne((mesures.bouche / MOYEN.bouche - 1) / 0.35, 0, 1);
  const visage = {
    largeur: vers(mesures.lh, MOYEN.lh, 0.84, 1.12),
    machoire: vers(mesures.machoire, MOYEN.machoire, 0.85, 1.15),
    menton: vers(mesures.menton, MOYEN.menton, 0.85, 1.2),
    yeuxEcart: vers(mesures.yeuxEcart, MOYEN.yeuxEcart, 0.88, 1.12),
    yeuxTaille: vers(mesures.yeuxTaille, MOYEN.yeuxTaille, 0.85, 1.15),
    ouverture: vers(mesures.ouverture / (1 - sourire * 0.35), MOYEN.ouverture, 0.75, 1.25),
    nezLargeur: vers(mesures.nezLargeur, MOYEN.nezLargeur, 0.85, 1.5),
    nezLong: vers(mesures.nezLong, MOYEN.nezLong, 0.85, 1.2),
    bouche: vers(mesures.bouche / (1 + sourire * 0.3), MOYEN.bouche, 0.85, 1.2),
    levres: vers(mesures.levres, MOYEN.levres, 0.8, 1.9),
  };

  // ---- les couleurs
  const toile = document.createElement("canvas");
  toile.width = w;
  toile.height = h;
  const ctx = toile.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, w, h);
  const pix = ctx.getImageData(0, 0, w, h).data;
  const r = Math.max(3, L * 0.035);
  const zone = (i, rr = r, f = null) => mediane(pix, w, h, P[i].x, P[i].y, rr, f);
  // la peau : des pixels pris partout sur le visage (joues, front, tempes, nez), sans les yeux ni la bouche.
  // Les flashs et les ombres faussent les extremes : on prend le ton du milieu.
  const peauPix = [];
  for (const i of [50, 280, 205, 425, 187, 411, 151, 9, 108, 337, 101, 330, 36, 266, 4]) {
    for (let k = 0; k < 9; k++) {
      const x = Math.round(P[i].x + (k % 3 - 1) * r * 0.6);
      const y = Math.round(P[i].y + (Math.floor(k / 3) - 1) * r * 0.6);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const j = (y * w + x) * 4;
      peauPix.push([pix[j], pix[j + 1], pix[j + 2]]);
    }
  }
  peauPix.sort((a, b) => lum(a) - lum(b));
  const milieuPeau = peauPix.slice(Math.floor(peauPix.length * 0.15), Math.ceil(peauPix.length * 0.4));
  const peau = milieuPeau.reduce((s, c) => s.map((v, k) => v + c[k] / milieuPeau.length), [0, 0, 0]);
  // les yeux : l'iris (centre 468 et 473), sans la pupille ni le blanc
  const rIris = Math.max(2, dist(469, 471) / 2);
  const irisF = (c) => lum(c) < 200;
  const irisD = mediane(pix, w, h, P[468].x, P[468].y, rIris * 0.85, irisF);
  const irisG = mediane(pix, w, h, P[473].x, P[473].y, rIris * 0.85, irisF);
  let yeux = irisD && irisG ? melange(irisD, irisG, 0.5) : [70, 45, 30];
  // un iris tres sombre sur la photo reste un brun profond (sinon l'oeil parait vide)
  if (lum(yeux) < 45) yeux = melange(yeux, [74, 48, 32], 0.6);
  // les levres
  const levres = mediane(pix, w, h, (P[0].x + P[13].x) / 2, (P[0].y + P[13].y) / 2, Math.max(2, dist(0, 13) * 0.4)) || melange(peau, [150, 60, 60], 0.4);

  // ---- les cheveux : on remonte au-dessus du front, et on regarde les cotes du visage
  const haut = { x: (P[10].x - P[152].x) / H, y: (P[10].y - P[152].y) / H };     // vers le haut de la tete
  const lat = { x: (P[454].x - P[234].x) / L, y: (P[454].y - P[234].y) / L };      // vers la gauche de la personne
  const fond = [mediane(pix, w, h, w * 0.04, h * 0.04, w * 0.03), mediane(pix, w, h, w * 0.96, h * 0.04, w * 0.03)].filter(Boolean);
  const couleurA = (x, y, rr = r) => mediane(pix, w, h, x, y, rr);
  const estCheveu = (c) => c && ecart(c, peau) > 38 && fond.every((f) => ecart(c, f) > 30) && lum(c) < lum(peau) * 1.05;
  const auDessus = [0.06, 0.14, 0.24, 0.34, 0.46].map((k) => couleurA(P[10].x + haut.x * H * k, P[10].y + haut.y * H * k));
  // le point 10 est un peu sous la ligne des cheveux : on saute le front avant de compter
  let debut = 0;
  while (debut < 2 && !estCheveu(auDessus[debut])) debut++;
  let hauteur = 0;
  for (const c of auDessus.slice(debut)) { if (estCheveu(c)) hauteur++; else break; }
  // sur les cotes, a hauteur de la bouche et du menton : des cheveux longs ou des tresses
  const cotes = [];
  for (const [i, k] of [[234, -0.1], [454, 0.1]]) {
    for (const bas of [0.3, 0.5]) {
      const x = P[i].x + lat.x * L * k - haut.x * H * bas;
      const y = P[i].y + lat.y * L * k - haut.y * H * bas;
      cotes.push(couleurA(x, y));
    }
  }
  const dessus = auDessus.slice(debut, debut + hauteur);
  const couleurDessus = dessus.length ? dessus.reduce((s, c) => s.map((v, k) => v + c[k] / dessus.length), [0, 0, 0]) : null;
  const long = !!couleurDessus && cotes.filter((c) => estCheveu(c) && lum(c) < lum(peau) * 0.45 && ecart(c, couleurDessus) < 40).length >= 3;
  const cheveuxEchantillons = [...auDessus.slice(debut, debut + hauteur), ...(long ? cotes.filter(estCheveu) : [])];
  let cheveux = cheveuxEchantillons.length ? cheveuxEchantillons.reduce((s, c) => s.map((v, k) => v + c[k] / cheveuxEchantillons.length), [0, 0, 0]) : melange(peau, [20, 15, 12], 0.8);
  let coiffure = long ? "long" : hauteur >= 4 ? "afro" : hauteur >= 2 ? "court" : hauteur >= 1 ? "degrade" : "rase";
  if (!cheveuxEchantillons.length) cheveux = melange(peau, [20, 15, 12], 0.8);

  // ---- la barbe : le menton et le bas des joues nettement plus sombres que les joues
  const ref = lum(peau);
  const menton = [zone(199), zone(175)].filter(Boolean);
  const machoire = [zone(172, r * 0.8), zone(397, r * 0.8)].filter(Boolean);
  const levreDessus = zone(164, r * 0.6);
  const sombre = (c) => c && lum(c) < ref * 0.62 && ecart(c, peau) > 40;
  const barbe = menton.filter(sombre).length >= 1 && machoire.filter(sombre).length >= 1;
  const moustache = !barbe && sombre(levreDessus);

  // la texture du visage : la photo depliee en UV (1024 px) sur la tete 3D, lumiere corrigee ; l'avatar prend EXACTEMENT le
  // teint mesure sur cette texture. La photo d'origine n'est jamais gardee.
  let peauAvatar = hex(peau);
  let texture = null;
  let texStock = null;
  let geo = null;
  let carte = null;
  let Fphoto = null;
  let masqueTex = null;
  try { masqueTex = await masqueCheveux(image, base); } catch { masqueTex = null; }
  try {
    const F = redresser(P, res.facialTransformationMatrixes?.[0]?.data);
    geo = encoder(F);
    Fphoto = F;
    const t = textureUV(image, P, F, { masque: masqueTex, uv: uvDesPoints(construireTete(F), F) });
    texture = t.canvas;
    peauAvatar = t.peauHex;
    texStock = enWebp(texture, 1024);
    carte = carteBarbe(texture, t.peau);
  } catch (e) {
    texture = null;         // sans texture, l'avatar garde un visage dessine a partir des couleurs mesurees
    geo = null;
    erreurTexture = String(e && e.message || e);
  }

  // ---- cheveux (segmentation), barbe, lunettes, carrure : voir analyse-cheveux.js
  let forme = null;
  let masqueC = null;
  let couleurCheveux = hex(cheveux);
  let coiffureFinale = coiffure;
  let barbeFinale = barbe;
  let moustacheFinale = moustache;
  let lunettesFinale = false;
  try {
    masqueC = masqueTex;
    const pil = analyserPilosite(pix, w, h, P, peau, (x, y, rr) => mediane(pix, w, h, x, y, rr));
    const lun = analyserLunettes(pix, w, h, P, peau);
    const ch = masqueC ? analyserCheveux(masqueC, P, w, h, pix, peau) : null;
    // le corps par defaut (un selfie ne montre pas le corps) : la silhouette dont la corpulence est la plus proche de ce que le visage laisse
    // deviner ; le joueur la change a la main ou avec une photo en pied (analyse-corps.js)
    const cpv = analyserCorps(mesures);
    const arch = choisirDefaut(cpv.embonpoint);
    forme = { corps: { ...cpv, archetype: arch.id, silhouette: { ...silhouetteDe(arch), cou: cpv.cou } }, lunettes: lun.lunettes, ...(lun.lunettes && lun.couleur ? { lunettesCouleur: lun.couleur } : {}) };
    if (ch) {
      forme.cheveux = { style: ch.style, longueur: ch.longueur, volume: ch.volume, ligne: ch.ligne, frisure: ch.frisure, haut: ch.haut, lat: ch.lat };
      if (Fphoto && masqueC) { try { Object.assign(forme.cheveux, carteCheveux(masqueC, w, h, P, Fphoto, construireTete(Fphoto))); } catch { /* sans carte : ligne des cheveux type */ } }
      if (ch.couleur) couleurCheveux = ch.couleur;
      coiffureFinale = ch.style;
    } else {
      forme.cheveux = { style: coiffure };
    }
    // la barbe : la carte de pilosite dit OU il y a des poils ; l'analyse des zones dit le type, la couleur
    const nPoils = carte ? [...carte].filter((c) => parseInt(c, 16) >= 8).length : 0;
    const nBas = carte ? [...carte.slice(80)].filter((c) => parseInt(c, 16) >= 8).length : 0;
    // une vraie barbe pousse des deux cotes du menton ; une ombre de machoire (eclairage de cote) ne noircit qu'un cote
    let nG = 0, nD = 0;
    if (carte) for (let j = 4; j < 10; j++) for (let i = 0; i < 16; i++) if (parseInt(carte[j * 16 + i], 16) >= 8) { if (i < 8) nG++; else nD++; }
    const symetrique = Math.min(nG, nD) >= 3 && Math.min(nG, nD) >= 0.4 * Math.max(nG, nD);
    forme.diagBarbe = { nPoils, nBas, nG, nD };
    if (carte && nPoils >= 10 && nBas >= 7 && pil.barbe && symetrique) {
      const dens = [...carte].reduce((q, c) => q + parseInt(c, 16), 0) / (nPoils * 15 + 1);
      forme.barbe = { type: pil.barbe ? pil.barbe.type : "courte", densite: Math.min(1, Math.max(0.3, dens)), ...(pil.barbe && pil.barbe.couleur ? { couleur: pil.barbe.couleur } : {}), carte };
      barbeFinale = true;
    } else barbeFinale = false;
    moustacheFinale = pil.moustache > 0;
    lunettesFinale = lun.lunettes;
    forme.mesuresPilosite = pil.mesures;
    forme.hairMask = ch ? { fraction: ch.fraction, rangs: ch.rangs, sousMenton: ch.sousMenton, reach: ch.reach, rugosite: ch.rugosite, textureStd: ch.textureStd } : null;
  } catch (e) {
    erreurTexture = erreurTexture || `cheveux : ${e && e.message || e}`;
  }

  return {
    ok: true,
    avertissement,
    texture,
    texStock,
    geo,
    erreurTexture,
    masqueCheveux: masqueC,
    forme,
    points: P,
    mesures,
    avatar: {
      visage,
      peau: peauAvatar,
      yeux: hex(yeux),
      levres: hex(melange(levres, peau, 0.25)),
      cheveux: couleurCheveux,
      sourcils: hex(melange(cheveux, [10, 8, 6], 0.3)),
      coiffure: coiffureFinale,
      barbe: barbeFinale,
      moustache: moustacheFinale,
      lunettes: lunettesFinale,
    },
  };
}
