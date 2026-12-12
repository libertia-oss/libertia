// Le MONDE d'un pays en 3D : une seule grande carte continue (les deux villes, les routes, le relief, la nature, les monuments, les
// activites, les maquis et les secrets), construite a partir de lib/jeux/cartes/<pays>.js (fonction carte()). Aucun rechargement entre les
// villes : tout est dans la meme scene. Conception : docs/MONDES_PAYS.md.
//
// Ce que le module fournit :
//   - hauteur(x, z) : le sol (relief) ; sol(x, z) : { y, mu, resistance } pour la physique des vehicules (route, piste, sable, pont) ;
//   - libre(x, z, r) : batiments, monuments, troncs, eau profonde ;
//   - lieuDe(x, z) : le nom de l'endroit (ville, quartier, route, zone) ;
//   - maj(dt, t, camera) : le vent, l'eau, les arbres lointains caches ; nuiter(n) : fenetres, lampadaires, enseignes.
// Regles du moteur graphique (CLAUDE.md) : matiere() pour ce qui est eclaire, lumineux() pour ce qui brille, scene.add normal.
import {
  Box3, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh,
  ClampToEdgeWrapping, Matrix4, Mesh, Object3D, PlaneGeometry, Quaternion, RepeatWrapping, ShapeUtils, Sphere, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lumineux, matiere } from "./graphisme.js";
import { reliefDeToile } from "./ville-matieres.js";
import { textureEau } from "./ville-textures.js";
import { poserDecor } from "./decor-monde.js";
import { creerEauHoule, creerEcumeRivage, segmentsDeRivage, teinteEau } from "./eau.js";

/* global __VERSIONS__ */
const VERSIONS = typeof __VERSIONS__ === "object" ? __VERSIONS__ : {};
const urlMatiere = (nom) => `/assets/villa/matieres/${nom}${VERSIONS[`matieres/${nom}`] ? `?v=${VERSIONS[`matieres/${nom}`]}` : ""}`;
import { chargerArbres, majVent } from "./arbres.js";
import { geosPalmier, matieresPalmiers } from "./vegetation.js";
import { dansPoly, graine, rectDe as rect } from "../lib/jeux/cartes/generateurs.js";
import { REGIONS } from "../lib/jeux/cartes/regions.js";
import { villeDe } from "../lib/jeux/villes.js";
import { paysInfo } from "../lib/jeux/pays.js";
import { typeDeMonument } from "../lib/jeux/cartes/lieux.js";

const PAS = 10;                                   // la grille du relief (m)
const Y_RUE = 0.22; const Y_TROTTOIR = 0.32; const PAS_RUE = 4;     // (le dessus des rues et des trottoirs au-dessus du relief ; maillage des rues en m : sol() et le dessin en dependent)
const NIVEAU_EAU = -0.6;                            // (comme la mer de l'ancienne ville : bateaux.js)
// C2 : la nappe est celle de l'ancienne ville (ville.js / mer.js : -0,9 m sous la houle ; en economie, plane a -0,6 m). La notre est 2 cm plus bas : la ou les
// deux se recouvrent (la mer de la ville deborde sur la carte), c'est celle de la ville qu'on voit, sans scintillement ; la houle visible (eau.js) suit la camera.
const niveauNappe = (q) => (q === "economie" ? NIVEAU_EAU : NIVEAU_EAU - 0.3);
const PENTE_PLAGE = 0.1;                            // C2 : la plage descend de 10 cm par metre (une marche de 0,2 m sur 2 m : on entre et on sort a pied)
const PROFOND_NAGE = 0.3;                           // on nage quand l'eau a plus de 30 cm (comme dans l'ancienne ville : fond sous -1,2 m)
const LIMITE_NAGE = 300;                            // au-dela de 300 m de la cote c'est la haute mer : mur (personne ne nage sans fin)

// ---------------------------------------------------------------- outils
const lisser = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// un contour dont chaque cote est coupe tous les `pas` m : un polygone plat ne suit pas le relief entre ses coins (trottoirs, jardins : L9)
const densifier = (poly, pas = 6) => poly.flatMap(([x, z], i) => { const [ex, ez] = poly[(i + 1) % poly.length]; const n = Math.max(1, Math.ceil(Math.hypot(ex - x, ez - z) / pas)); return Array.from({ length: n }, (_, k) => [x + ((ex - x) * k) / n, z + ((ez - z) * k) / n]); });
function bruitValeur(s) {
  const h = (i, j) => { let n = (i * 374761393 + j * 668265263 + s * 1442695041) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  return (x, z) => {
    const i = Math.floor(x); const j = Math.floor(z); const fx = x - i; const fz = z - j;
    const u = fx * fx * (3 - 2 * fx); const v = fz * fz * (3 - 2 * fz);
    const a = h(i, j); const b = h(i + 1, j); const c = h(i, j + 1); const d = h(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
// une courbe de Catmull-Rom echantillonnee tous les `pas` metres (les memes courbes que la carte en image)
export function courbe(pts, pas = 4) {
  if (pts.length < 2) return pts.slice();
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[i + 2] || p2;
    const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); const n = Math.max(1, Math.ceil(L / pas));
    for (let k = 0; k < n; k++) {
      const t = k / n; const t2 = t * t; const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
// distance d'un point a un segment
const distSeg = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax; const dz = bz - az; const L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
  return { d: Math.hypot(x - ax - dx * t, z - az - dz * t), t };
};
// la carte des distances (chanfrein 3-4) sur une grille : source[i] = 1 la ou la distance est nulle
function distances(source, nx, nz, pas) {
  const D = new Float32Array(nx * nz);
  for (let i = 0; i < D.length; i++) D[i] = source[i] ? 0 : 1e9;
  const a = pas; const b = pas * Math.SQRT2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; let v = D[k];
    if (i > 0) v = Math.min(v, D[k - 1] + a);
    if (j > 0) { v = Math.min(v, D[k - nx] + a); if (i > 0) v = Math.min(v, D[k - nx - 1] + b); if (i < nx - 1) v = Math.min(v, D[k - nx + 1] + b); }
    D[k] = v;
  }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i; let v = D[k];
    if (i < nx - 1) v = Math.min(v, D[k + 1] + a);
    if (j < nz - 1) { v = Math.min(v, D[k + nx] + a); if (i < nx - 1) v = Math.min(v, D[k + nx + 1] + b); if (i > 0) v = Math.min(v, D[k + nx - 1] + b); }
    D[k] = v;
  }
  return D;
}
// une table de hachage spatiale (cases de 50 m) : on n'interroge que les objets proches
class Cases {
  constructor(taille = 50) { this.t = taille; this.m = new Map(); }
  cle(i, j) { return i * 100003 + j; }
  poser(o, x0, z0, x1, z1) {
    for (let i = Math.floor(x0 / this.t); i <= Math.floor(x1 / this.t); i++) for (let j = Math.floor(z0 / this.t); j <= Math.floor(z1 / this.t); j++) {
      const k = this.cle(i, j); let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(o);
    }
  }
  pres(x, z) { return this.m.get(this.cle(Math.floor(x / this.t), Math.floor(z / this.t))) || []; }
}
const boite = (poly) => { let x0 = Infinity; let z0 = Infinity; let x1 = -Infinity; let z1 = -Infinity; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, z0, x1, z1 }; };
function distPoly(x, z, poly) {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, distSeg(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1]).d);
  return d;
}

// ---------------------------------------------------------------- un maillage a la main (triangles, couleurs par sommet)
class Maille {
  constructor() { this.p = []; this.c = []; this.u = []; this.n = 0; }
  // col : une couleur [r,g,b] pour tout le triangle, ou trois couleurs (une par sommet : le bas des murs plus sombre)
  tri(a, b, c, col, ua = [0, 0], ub = [1, 0], uc = [0, 1]) { if (!col) col = [1, 1, 1]; const par = Array.isArray(col[0]); let k = 0; for (const [q, uv] of [[a, ua], [b, ub], [c, uc]]) { const cc = par ? col[k] : col; k++; this.p.push(q[0], q[1], q[2]); this.c.push(cc[0], cc[1], cc[2]); this.u.push(uv[0], uv[1]); } this.n++; }
  // une boite pleine (cx, cz : centre au sol ; y0 : bas ; yaw : rotation autour de la verticale)
  boite(cx, y0, cz, w, h, d, yaw, col) {
    const ca = Math.cos(yaw); const sa = Math.sin(yaw); const P = (u, v, y) => [cx + u * ca + v * sa, y0 + y, cz - u * sa + v * ca]; const hw = w / 2; const hd = d / 2;
    const b = [P(-hw, -hd, 0), P(hw, -hd, 0), P(hw, hd, 0), P(-hw, hd, 0)]; const t = [P(-hw, -hd, h), P(hw, -hd, h), P(hw, hd, h), P(-hw, hd, h)];
    const clair = col.map((k) => Math.min(1, k * 1.12)); const sombre = col.map((k) => k * 0.8);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(b[i], b[j], t[j], t[i], [0, 0], [1, 0], [1, 1], [0, 1], [sombre, sombre, col, col]); }
    this.quad(t[0], t[1], t[2], t[3], [0, 0], [1, 0], [1, 1], [0, 1], clair);
  }
  // un quadrilatere a, b, c, d (dans l'ordre du pourtour) avec ses coordonnees de texture
  quad(a, b, c, d, ua, ub, uc, ud, col) { const par = Boolean(col && Array.isArray(col[0])); this.tri(a, b, c, par ? [col[0], col[1], col[2]] : col, ua, ub, uc); this.tri(a, c, d, par ? [col[0], col[2], col[3]] : col, ua, uc, ud); }
  geo() { const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute("color", new BufferAttribute(new Float32Array(this.c), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(this.u), 2)); g.computeVertexNormals(); return g; }
}
const PENTE = new Set(["bois", "brique", "rouge", "jaune", "bleu", "chalet", "machiya", "western", "marina", "terre", "terre-rouge"]);
const texToit = () => toile(128, 128, (g, l, h) => { g.fillStyle = "#B8B8B8"; g.fillRect(0, 0, l, h); for (let y = 0; y < h; y += 16) { g.fillStyle = y % 32 ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.1)"; g.fillRect(0, y, l, 7); for (let x = (y % 32) * 2; x < l; x += 32) { g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(x, y, 2, 16); } } grain(g, l, h, 3000, 0.08); });
// une enseigne : pastille de couleur selon le genre de lieu, emoji, nom (la taille du texte s'adapte)
const FOND_ENSEIGNE = { "portail-ancien": "#6B21A8", restaurant: "#B3261E", maquis: "#7A3E00", concession: "#1F5FBF", supermarche: "#1B7F3B", marche: "#B26A00", banque: "#14407A", commissariat: "#1C2F66", hopital: "#C62828", garage: "#555B63", animalerie: "#7B4DB3", electro: "#0E7C86", jeux: "#C2185B", casino: "#6A1B9A", bijouterie: "#A8841B", immobilier: "#2E6F57", gare: "#37474F", boxe: "#8E1B1B", prison: "#3A3A3A", bourse: "#1A5E3A", stade: "#2E7D32", basket: "#E65100", palais: "#283593", piscine: "#0277BD", tir: "#4E342E", tennis: "#558B2F" };
const cacheEnseignes = new Map();
function enseigneTexture(emoji, nom, type) {
  const cle = `${emoji}|${nom}|${type}`; if (cacheEnseignes.has(cle)) return cacheEnseignes.get(cle);
  const t = toile(640, 128, (g, l, h) => {
    g.fillStyle = FOND_ENSEIGNE[type] || "#333"; g.beginPath(); g.roundRect(4, 4, l - 8, h - 8, 22); g.fill(); g.strokeStyle = "#FFFFFF"; g.lineWidth = 5; g.stroke();
    g.font = "64px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText(emoji, 64, h / 2 + 4);
    let taille = 46; g.font = `800 ${taille}px sans-serif`; while (g.measureText(nom).width > l - 160 && taille > 20) { taille -= 2; g.font = `800 ${taille}px sans-serif`; }
    g.textAlign = "left"; g.fillText(nom, 112, h / 2 + 3);
  });
  t.wrapS = t.wrapT = ClampToEdgeWrapping; cacheEnseignes.set(cle, t); return t;
}

// ---------------------------------------------------------------- textures peintes (aucune photo a charger)
function toile(l, h, peindre) {
  const c = document.createElement("canvas"); c.width = l; c.height = h;
  const g = c.getContext("2d"); peindre(g, l, h);
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = SRGBColorSpace;
  return t;
}
function grain(g, l, h, n, a, r = graine(7)) {
  for (let i = 0; i < n; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${a * r()})`; g.fillRect(r() * l, r() * h, 1 + r() * 2, 1 + r() * 2); }
}
// une facade : 4 travees x 4 etages par image ; la seconde image (fenetres allumees la nuit) est tiree au hasard
const FACADES = {
  tour: { mur: "#5D7286", vitre: "#2C4A63", cadre: "#C9D3DC", style: "verre" },
  orfevre: { mur: "#D9A75E", vitre: "#3A2E24", cadre: "#F3E2BE", style: "arcade" },
  marina: { mur: "#F1ECE2", vitre: "#2D5D7B", cadre: "#2E6FA0", style: "volets" },
  halles: { mur: "#A65A3E", vitre: "#2A2420", cadre: "#E2C9A8", style: "arcade" },
  terre: { mur: "#C88956", vitre: "#2E2118", cadre: "#8A5A36", style: "banco" },
  "terre-rouge": { mur: "#B0583A", vitre: "#2A1C14", cadre: "#7A3E26", style: "banco" },
  ville: { mur: "#C9C0B2", vitre: "#33404C", cadre: "#EEE8DE", style: "simple" },
  bois: { mur: "#B98558", vitre: "#2A2A30", cadre: "#F1E6D2", style: "volets" }, brique: { mur: "#B2573F", vitre: "#26262C", cadre: "#EDE4D4", style: "simple" },
  rouge: { mur: "#B4402F", vitre: "#26262C", cadre: "#F4EBDD", style: "volets" }, jaune: { mur: "#E3BC57", vitre: "#2A2A30", cadre: "#F4EBDD", style: "volets" }, bleu: { mur: "#5686BA", vitre: "#26262C", cadre: "#F4EBDD", style: "volets" },
  chalet: { mur: "#A87A4D", vitre: "#2A2A30", cadre: "#EBDCC2", style: "volets" }, machiya: { mur: "#8E6F55", vitre: "#2A2A30", cadre: "#D8C3A0", style: "banco" },
  tourVerte: { mur: "#4C7A70", vitre: "#1F3F3A", cadre: "#C4D6D0", style: "verre" }, tourGrise: { mur: "#8B9096", vitre: "#2F3A44", cadre: "#D6D9DD", style: "simple" },
  tourBeige: { mur: "#CBBEA3", vitre: "#33404C", cadre: "#EFE9DA", style: "simple" }, tourBrique: { mur: "#8E4E3E", vitre: "#2A2024", cadre: "#D8C6B4", style: "simple" },
  damier: { mur: "#BDB6A8", vitre: "#2F3E4C", cadre: "#EFEAE0", style: "verre" }, western: { mur: "#B98A55", vitre: "#2A2A30", cadre: "#EBDCC2", style: "banco" },
  parc: { mur: "#9C948A", vitre: "#2A2A30", cadre: "#EEE", style: "simple" },
};
function texturesFacade(genre) {
  const F = FACADES[genre] || FACADES.ville; const r = graine(genre.length * 97 + 3);
  const L = 512; const T = L / 4;
  const jour = toile(L, L, (g) => {
    g.fillStyle = F.mur; g.fillRect(0, 0, L, L); grain(g, L, L, 9000, 0.06, r);
    for (let e = 0; e < 4; e++) for (let b = 0; b < 4; b++) {
      const x = b * T; const y = e * T;
      if (F.style === "verre") { g.fillStyle = F.vitre; g.fillRect(x + 4, y + 10, T - 8, T - 22); g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(x + 4, y + 10, (T - 8) * 0.4, T - 22); g.fillStyle = F.cadre; g.fillRect(x, y + T - 12, T, 4); g.fillRect(x + T / 2 - 1, y + 10, 2, T - 22); }
      else if (F.style === "arcade") { g.fillStyle = F.cadre; g.beginPath(); g.moveTo(x + 22, y + T - 14); g.lineTo(x + 22, y + 46); g.arc(x + T / 2, y + 46, T / 2 - 22, Math.PI, 0); g.lineTo(x + T - 22, y + T - 14); g.closePath(); g.fill(); g.fillStyle = F.vitre; g.beginPath(); g.moveTo(x + 28, y + T - 18); g.lineTo(x + 28, y + 48); g.arc(x + T / 2, y + 48, T / 2 - 28, Math.PI, 0); g.lineTo(x + T - 28, y + T - 18); g.closePath(); g.fill(); }
      else if (F.style === "volets") { g.fillStyle = F.vitre; g.fillRect(x + 40, y + 30, T - 80, T - 56); g.fillStyle = F.cadre; g.fillRect(x + 22, y + 30, 16, T - 56); g.fillRect(x + T - 38, y + 30, 16, T - 56); g.fillStyle = "#FFFFFF"; g.fillRect(x + 34, y + T - 26, T - 68, 5); }
      else if (F.style === "banco") { g.fillStyle = F.vitre; g.fillRect(x + 44, y + 44, T - 88, T - 78); g.fillStyle = F.cadre; for (let k = 0; k < 3; k++) g.fillRect(x + 18 + k * 40, y + 12, 6, 6); g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(x, y + T - 6, T, 6); }
      else { g.fillStyle = F.cadre; g.fillRect(x + 30, y + 30, T - 60, T - 50); g.fillStyle = F.vitre; g.fillRect(x + 34, y + 34, T - 68, T - 58); }
    }
  });
  const nuit = toile(L, L, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, L, L);
    for (let e = 0; e < 4; e++) for (let b = 0; b < 4; b++) {
      if (r() > 0.45) continue;
      g.fillStyle = r() < 0.7 ? "#FFD9A0" : "#BFE3FF";
      const x = b * T; const y = e * T;
      if (F.style === "verre") g.fillRect(x + 4, y + 10, T - 8, T - 22);
      else if (F.style === "banco") g.fillRect(x + 44, y + 44, T - 88, T - 78);
      else if (F.style === "volets") g.fillRect(x + 40, y + 30, T - 80, T - 56);
      else g.fillRect(x + 32, y + 40, T - 64, T - 60);
    }
  });
  return { jour, nuit };
}
const texAsphalte = () => toile(256, 256, (g, l, h) => { g.fillStyle = "#7A776F"; g.fillRect(0, 0, l, h); grain(g, l, h, 14000, 0.12); });
// la route : asphalte, bords blancs, ligne centrale en tirets (u : en travers, v : le long, une image = 12 m)
const texRoute = (piste) => toile(256, 512, (g, l, h) => {
  if (piste) { g.fillStyle = "#A9573A"; g.fillRect(0, 0, l, h); grain(g, l, h, 20000, 0.18); g.fillStyle = "rgba(60,30,15,0.25)"; g.fillRect(l * 0.28, 0, l * 0.08, h); g.fillRect(l * 0.64, 0, l * 0.08, h); return; }
  g.fillStyle = "#5A5A5E"; g.fillRect(0, 0, l, h); grain(g, l, h, 26000, 0.13);
  g.fillStyle = "#E9E9E2"; g.fillRect(8, 0, 6, h); g.fillRect(l - 14, 0, 6, h);
  g.fillStyle = "#F2D24B"; g.fillRect(l / 2 - 3, 0, 6, h * 0.55);
});
const texSol = () => toile(256, 256, (g, l, h) => { g.fillStyle = "#EAEAEA"; g.fillRect(0, 0, l, h); grain(g, l, h, 30000, 0.16); });   // un grain clair : la couleur vient du sommet

// ---------------------------------------------------------------- le monde
// une photo de matiere en niveaux de gris (moyenne ramenee a `niveau`) : un grain photographique qui ne change pas la couleur des sommets
function detailGris(img, niveau = 0.9, taille = 512) {
  const c = document.createElement("canvas"); c.width = c.height = taille; const g = c.getContext("2d"); g.drawImage(img, 0, 0, taille, taille);
  const im = g.getImageData(0, 0, taille, taille); const d = im.data; let somme = 0; const L = new Float32Array(taille * taille);
  for (let i = 0; i < L.length; i++) { L[i] = d[i * 4] * 0.2126 + d[i * 4 + 1] * 0.7152 + d[i * 4 + 2] * 0.0722; somme += L[i]; }
  const k = (niveau * 255) / (somme / L.length);
  for (let i = 0; i < L.length; i++) { const v = Math.max(0, Math.min(255, L[i] * k)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = SRGBColorSpace; return t;
}
function habillerSol(mat, ton) {
  const charge = new TextureLoader(); const aride = ton === "aride";
  const charger = (nom) => new Promise((ok, non) => charge.load(urlMatiere(nom), ok, undefined, non));
  const photo = aride ? "gravier" : "gazon";
  Promise.all([charger(`${photo}.webp`), charger(`${photo}-n.webp`), charger(`${photo}-orm.webp`)]).then(([c, n, orm]) => {
    const rep = (t, r) => { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(r, r); t.anisotropy = 8; return t; };
    mat.map = rep(detailGris(c.image, aride ? 0.95 : 0.9), aride ? 2.5 : 2.2);
    mat.normalMap = rep(n, aride ? 2.5 : 2.2); mat.normalScale = new Vector2(1.3, 1.3);
    mat.roughnessMap = rep(orm, aride ? 2.5 : 2.2); mat.roughness = 1;
    // un second relief, 7 fois plus large : casse la repetition de loin
    mat.userData.macro = true; mat.needsUpdate = true;
  }).catch(() => { /* hors ligne : on garde le grain de secours */ });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMonde;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMonde = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vMonde;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bruit(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }`)
      .replace("#include <map_fragment>", `#include <map_fragment>
      { vec2 q = vMonde.xz; float m = bruit(q / 90.0) * 0.55 + bruit(q / 23.0) * 0.30 + bruit(q / 6.0) * 0.15; diffuseColor.rgb *= 0.74 + 0.5 * m;
        float t = bruit(q / 310.0); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.10, 1.0, 0.82), smoothstep(0.35, 0.75, t) * 0.55); }`);
  };
}
let monde_portail = null;      // (le dernier portail pose : lu par les essais)
// opts (le jeu, voir ville-pays.js) : decalage { x, z } (la carte est posee dans le repere du monde du jeu), trou (rectangle de la carte ou
// l'ancienne ville se dessine elle-meme : le sol y est enfonce et sans eau), sansLieux (la ville neuve n'est qu'un decor : ni enseigne ni modele de lieu)
export function construireMondePays(moteur, C, opts = {}) {
  const scene = moteur.scene; const qualite = moteur.qualite;
  const racine = new Group(); racine.name = `monde-${C.id}`; scene.add(racine);
  if (opts.decalage) racine.position.set(opts.decalage.x, 0, opts.decalage.z);
  const trou = opts.trou || null;
  const dansTrou = (x, z) => Boolean(trou) && x > trou.x0 && x < trou.x1 && z > trou.z0 && z < trou.z1;
  const NAPPE = niveauNappe(moteur.qualite);
  const T = C.taille; const nx = Math.floor((T.x1 - T.x0) / PAS) + 1; const nz = Math.floor((T.z1 - T.z0) / PAS) + 1;
  const idx = (i, j) => j * nx + i;
  const nuitMats = []; const animEau = []; const lampes = []; let ecumeRivage = null; const trottoirBoites = [];
  const r = graine(C.id.length * 1013 + 7);
  const n1 = bruitValeur(11); const n2 = bruitValeur(23); const n3 = bruitValeur(37);
  const fbm = (x, z) => n1(x, z) * 0.55 + n2(x * 2.1, z * 2.1) * 0.3 + n3(x * 4.3, z * 4.3) * 0.15;

  // les iles (terre au milieu de l'eau) et les eaux
  const iles = C.villes.flatMap((v) => (v.iles || []).map((i) => i.poly));
  const eaux = [...C.mer, ...C.eaux];
  const dansEau = (x, z) => !dansTrou(x, z) && eaux.some((p) => dansPoly(x, z, p)) && !iles.some((p) => dansPoly(x, z, p));

  // les routes lissees (les memes que la carte) et les rues des villes, en segments pour les requetes
  const routes = C.routes.map((ro) => ({ ...ro, ligne: courbe(ro.pts, 4) }));
  const segs = new Cases(40);
  for (const ro of routes) for (let k = 0; k < ro.ligne.length - 1; k++) {
    const [ax, az] = ro.ligne[k]; const [bx, bz] = ro.ligne[k + 1]; const m = ro.l / 2 + 2;
    segs.poser({ ax, az, bx, bz, l: ro.l, ro, k }, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m);
  }
  const rues = C.villes.flatMap((v) => v.rues.map((q) => ({ ax: q[0], az: q[1], bx: q[2], bz: q[3], l: q[4], rue: true, v })));
  for (const v of C.villes) for (const li of v.lignes || []) for (let k = 0; k < li.length - 1; k++) rues.push({ ax: li[k][0], az: li[k][1], bx: li[k + 1][0], bz: li[k + 1][1], l: 10, rue: true, v });
  for (const s of rues) { const m = s.l / 2 + 2; segs.poser(s, Math.min(s.ax, s.bx) - m, Math.min(s.az, s.bz) - m, Math.max(s.ax, s.bx) + m, Math.max(s.az, s.bz) + m); }

  // ---------- 1. le relief, calcule une fois sur une grille de 10 m ----------
  const eau = new Uint8Array(nx * nz); const plat = new Uint8Array(nx * nz); const massifs = C.reliefs.map(() => new Uint8Array(nx * nz));
  const collines = C.zones.filter((z) => z.type === "colline");
  const masqueColline = collines.map(() => new Uint8Array(nx * nz));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = T.x0 + i * PAS; const z = T.z0 + j * PAS; const k = idx(i, j);
    eau[k] = dansEau(x, z) ? 1 : 0;
    C.reliefs.forEach((rl, q) => { massifs[q][k] = dansPoly(x, z, rl.poly) ? 0 : 1; });
    collines.forEach((zo, q) => { masqueColline[q][k] = dansPoly(x, z, zo.poly) ? 0 : 1; });
  }
  // ce qui doit rester plat : routes, villes, circuits, aeroport
  const marquer = (x, z, rr) => { for (let i = Math.floor((x - rr - T.x0) / PAS); i <= Math.ceil((x + rr - T.x0) / PAS); i++) for (let j = Math.floor((z - rr - T.z0) / PAS); j <= Math.ceil((z + rr - T.z0) / PAS); j++) if (i >= 0 && j >= 0 && i < nx && j < nz) plat[idx(i, j)] = 1; };
  for (const ro of routes) for (const [x, z] of ro.ligne) marquer(x, z, ro.l / 2 + 4);
  for (const v of C.villes) {
    if (v.iles) continue;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (Math.hypot(T.x0 + i * PAS - v.centre.x, T.z0 + j * PAS - v.centre.z) < v.rayon * 0.8) plat[idx(i, j)] = 1;
  }
  for (const c of C.circuits) if (!c.ligne) for (const [x, z] of c.poly) marquer(x, z, 20);
  for (const c of C.circuits) if (!c.ligne) { const b = boite(c.poly); for (let x = b.x0; x <= b.x1; x += PAS) for (let z = b.z0; z <= b.z1; z += PAS) if (dansPoly(x, z, c.poly)) marquer(x, z, 6); }
  for (const l of C.lieux) if (l.annexe) for (let x = l.x - l.w / 2 - 10; x <= l.x + l.w / 2 + 10; x += PAS) for (let z = l.z - l.d / 2 - 10; z <= l.z + l.d / 2 + 10; z += PAS) marquer(x, z, 6);
  { const p = C.aeroport.piste; const L = Math.hypot(p.x1 - p.x0, p.z1 - p.z0); for (let s = 0; s <= L; s += 8) marquer(p.x0 + ((p.x1 - p.x0) * s) / L, p.z0 + ((p.z1 - p.z0) * s) / L, 50); }
  // le lac GELE : on marche sur la glace (a 0,55 m, voir Y_GLACE) ; sa rive garde le sol d'avant (>= 0,6 m), sans la plage qui la ferait descendre, et le fond
  // du lac remonte vers la rive jusqu'a 0,5 m (sinon, au bord, le sol nu passait de 0,55 m a -2,5 m sur une seule maille : une marche de 2 m en sortant de la glace)
  const eauGlace = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = idx(i, j); if (eau[k] && (C.glace || []).some((p) => dansPoly(T.x0 + i * PAS, T.z0 + j * PAS, p))) eauGlace[k] = 1; }
  const dGlace = distances(eauGlace, nx, nz, PAS);
  const dEau = distances(eau, nx, nz, PAS);
  const dTerre = distances(eau.map((v) => 1 - v), nx, nz, PAS);         // profondeur : distance au rivage depuis l'eau
  const dPlat = distances(plat, nx, nz, PAS);
  const dMassif = massifs.map((m) => distances(m, nx, nz, PAS));       // distance au bord, depuis l'interieur du massif
  const dColline = masqueColline.map((m) => distances(m, nx, nz, PAS));
  const H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = idx(i, j); const x = T.x0 + i * PAS; const z = T.z0 + j * PAS;
    // C2 : la RIVE est une plage en pente douce (PENTE_PLAGE) : de la terre vers le fond, le sol descend sans marche (avant : 1 a 11 m de marche a la cote).
    // La cote est a mi-chemin entre la maille d'eau et la maille de terre (5 m de chaque cote) ; le sol y est a -0,6 m, puis le fond le plus bas des deux profils
    if (eau[k]) { H[k] = eauGlace[k] ? 0.5 + (NIVEAU_EAU - 1.2 - Math.min(9, dTerre[k] / 14) - 0.5) * lisser((dTerre[k] - 5) / 60) : Math.max(NIVEAU_EAU - PENTE_PLAGE * (dTerre[k] - 5), NIVEAU_EAU - 1.2 - Math.min(9, dTerre[k] / 14)); continue; }
    const cote = lisser(dEau[k] / 380);
    let y = 1.4 + 7.5 * cote * fbm(x / 900, z / 900);
    y += (fbm(x / 240, z / 240) - 0.35) * 22 * lisser((dPlat[k] - 30) / 140) * lisser((dEau[k] - 40) / 220);
    C.reliefs.forEach((rl, q) => {
      const d = dMassif[q][k]; if (d <= 0) return;
      if (rl.type === "canyon") { y -= 55 * lisser(d / 60); return; }
      const haut = rl.type === "volcan" ? 260 : rl.type === "mesa" ? 38 : 120 + 80 * fbm(x / 300, z / 300);
      y += rl.type === "mesa" ? haut * lisser(d / 25) : haut * Math.pow(lisser(d / 380), rl.type === "volcan" ? 1.4 : 1) * (0.75 + 0.25 * n3(x / 60, z / 60));
    });
    collines.forEach((zo, q) => { y += 42 * lisser(dColline[q][k] / 160); });
    H[k] = Math.min(Math.max(y, 0.6), dGlace[k] <= dEau[k] + 1 ? 1e9 : NIVEAU_EAU + PENTE_PLAGE * Math.max(0, dEau[k] - 5));      // (la terre remonte en pente douce depuis la cote)
  }
  // le trou : le sol est enfonce (l'ancienne ville dessine le sien, a 0 m) et remonte en 160 m vers le relief du pays
  if (trou) {
    const RAMPE = 160;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = T.x0 + i * PAS; const z = T.z0 + j * PAS; const k = idx(i, j);
      const dx = Math.max(trou.x0 - x, 0, x - trou.x1); const dz = Math.max(trou.z0 - z, 0, z - trou.z1); const d = Math.hypot(dx, dz);
      if (d <= 0) H[k] = -30; else if (d < RAMPE) { const u = lisser(d / RAMPE); H[k] = 0.15 + (Math.max(H[k], 0.15) - 0.15) * u; }
    }
  }
  const hauteur = (x, z) => {
    const fx = Math.max(0, Math.min(nx - 1.001, (x - T.x0) / PAS)); const fz = Math.max(0, Math.min(nz - 1.001, (z - T.z0) / PAS));
    const i = Math.floor(fx); const j = Math.floor(fz); const u = fx - i; const v = fz - j;
    const a = H[idx(i, j)]; const b = H[idx(i + 1, j)]; const c = H[idx(i, j + 1)]; const d = H[idx(i + 1, j + 1)];
    return (u + v <= 1) ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);   // comme les triangles du maillage
  };
  const surEau = (x, z) => { const fx = Math.round((x - T.x0) / PAS); const fz = Math.round((z - T.z0) / PAS); return eau[idx(Math.max(0, Math.min(nx - 1, fx)), Math.max(0, Math.min(nz - 1, fz)))] === 1; };
  // la GLACE (lac gele) : on marche et on roule dessus (C1 : elle etait dessinee mais le lac comptait comme eau profonde). Sa surface est a Y_GLACE, au niveau des rives (0,6 m)
  const Y_GLACE = 0.55; const glaces = C.glace || [];
  const surGlace = (x, z) => glaces.length > 0 && surEau(x, z) && glaces.some((p) => dansPoly(x, z, p));
  // distance a la cote, depuis l'eau (m, a la maille) : au-dela de LIMITE_NAGE c'est la haute mer
  const distCote = (x, z) => { const fx = Math.round((x - T.x0) / PAS); const fz = Math.round((z - T.z0) / PAS); return dTerre[idx(Math.max(0, Math.min(nx - 1, fx)), Math.max(0, Math.min(nz - 1, fz)))]; };

  // ---------- 2. le sol : un maillage colore selon la zone ----------
  {
    const geo = new PlaneGeometry(T.x1 - T.x0, T.z1 - T.z0, nx - 1, nz - 1); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position; const col = new Float32Array(pos.count * 3);
    const tons = {
      tropical: { base: "#A6703F", herbe: "#7E8F43", sable: "#E3CF97" }, neige: { base: "#E8EEF2", herbe: "#C9D6DC", sable: "#D9DCDA" },
      mousson: { base: "#6E8A44", herbe: "#5E8238", sable: "#DCCB9A" }, aride: { base: "#C99A63", herbe: "#B59A5E", sable: "#E7C98E" },
    }[C.ton] || { base: "#A6703F", herbe: "#7E8F43", sable: "#E3CF97" };
    const ZC = { foret: "#3F6B2C", plage: tons.sable, colline: "#8E8A4E", savane: "#B8A258", peche: "#5E7B4C", neige: "#F4F8FB", riz: "#8DBE4E", parc: "#7AA552", dunes: "#E6C27A" };
    const cBase = new Color(tons.base); const cHerbe = new Color(tons.herbe); const cSable = new Color(tons.sable); const cRoche = new Color(C.ton === "neige" ? "#9EA7AE" : C.ton === "aride" ? "#A4553A" : "#7F776C");
    const cNeigeHaut = new Color("#F7FAFC"); const cFond = new Color("#2E5A66"); const cVille = new Color(C.ton === "neige" ? "#D7DDE2" : "#9C9284");
    const tmp = new Color(); const zc = C.zones.map((z) => new Color(ZC[z.type] || tons.herbe));
    for (let k = 0; k < pos.count; k++) {
      const i = k % nx; const j = Math.floor(k / nx); const x = T.x0 + i * PAS; const z = T.z0 + j * PAS; const y = H[idx(i, j)];
      pos.setXYZ(k, x, y, z);
      tmp.copy(cBase).lerp(cHerbe, lisser(fbm(x / 160, z / 160) * 1.4 - 0.25) * 0.75);
      C.zones.forEach((zo, q) => { if (dansPoly(x, z, zo.poly)) tmp.lerp(zc[q], 0.85); });
      if (dEau[idx(i, j)] < 30 && !eau[idx(i, j)]) tmp.lerp(cSable, 1 - dEau[idx(i, j)] / 30);
      for (const v of C.villes) if (!v.iles && Math.hypot(x - v.centre.x, z - v.centre.z) < v.rayon * 0.82) tmp.lerp(cVille, 0.75);
      if (iles.some((p) => dansPoly(x, z, p))) tmp.lerp(cVille, 0.6);
      if (y > 45) tmp.lerp(cRoche, lisser((y - 45) / 50));
      if (y > 150) tmp.lerp(cNeigeHaut, lisser((y - 150) / 60));
      if (eau[idx(i, j)]) tmp.copy(cFond).lerp(cSable, lisser((y + 3) / 3));
      col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new BufferAttribute(col, 3));
    const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (pos.getX(k) - T.x0) / 8, (pos.getZ(k) - T.z0) / 8);
    geo.computeVertexNormals();
    const solMat = matiere(moteur, { vertexColors: true, map: texSol(), roughness: 0.95 });
    // Le sol en MORCEAUX de 16 x 16 mailles (160 m) qui partagent les memes sommets : avant, un seul maillage de 167 000 triangles etait
    // dessine en entier a chaque image (sa « boite » couvre tout le pays, la camera ne pouvait rien en retirer) ; maintenant seuls les
    // morceaux devant la camera, dans la portee de vue, sont envoyes a la carte graphique (un telephone ne fait plus ~10 fois le travail).
    const sol = new Group(); sol.name = "sol-pays";
    {
      const idxPlan = geo.index.array; const CT = 16; const cx = nx - 1; const cz = nz - 1;       // cellules du maillage
      for (let bz = 0; bz < cz; bz += CT) for (let bx = 0; bx < cx; bx += CT) {
        const w = Math.min(CT, cx - bx); const d = Math.min(CT, cz - bz);
        const ind = new Uint32Array(w * d * 6); let o = 0;
        let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity; let z0 = Infinity; let z1 = -Infinity;
        for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
          const base = ((bz + j) * cx + (bx + i)) * 6;
          for (let q = 0; q < 6; q++) {
            const v = idxPlan[base + q]; ind[o++] = v;
            const px = pos.getX(v); const py = pos.getY(v); const pz = pos.getZ(v);
            if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
          }
        }
        const g = new BufferGeometry();
        g.setAttribute("position", geo.attributes.position); g.setAttribute("normal", geo.attributes.normal);
        g.setAttribute("uv", geo.attributes.uv); g.setAttribute("color", geo.attributes.color);
        g.setIndex(new BufferAttribute(ind, 1));
        const boite = new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));
        g.boundingBox = boite; g.boundingSphere = boite.getBoundingSphere(new Sphere());
        const m = new Mesh(g, solMat); m.userData.sansOmbre = false; m.receiveShadow = true; sol.add(m);
      }
    }
    sol.userData.sansOmbre = false;
    racine.add(sol);
    // le REALISME du sol : vraies photos (ambientCG, CC0) en detail, a deux echelles, avec leur relief ; la couleur vient toujours des sommets (biomes)
    // + une variation de teinte a grande echelle (grandes plaques d'herbe seche, de terre, de pierre) calculee dans le shader : plus de grain repete a l'infini
    if (moteur.qualite !== "economie") habillerSol(solMat, C.ton);
  }

  // ---------- 3. l'eau : la MEME que celle des villes (eau.js : teinte de la ville, houle, ecume de rive), une seule logique pour les quatre pays ----------
  {
    // la meme texture et le meme materiau que la lagune de ville.js (opaque : aucun sol ni prairie n'apparait a travers l'eau) ; la teinte vient du ton de la carte
    const eauTex = textureEau(teinteEau(C.ton));
    const m = matiere(moteur, { map: eauTex, color: "#FFFFFF", roughness: 0.14, metalness: 0.3 });
    // la nappe : une seule, ou quatre morceaux autour du trou (l'ancienne ville a sa propre eau, qui ne doit pas etre recouverte)
    const GR = 4000; const X0 = T.x0 - GR; const X1 = T.x1 + GR; const Z0 = T.z0 - GR; const Z1 = T.z1 + GR;
    const morceaux = trou ? [[X0, X1, Z0, trou.z0], [X0, trou.x0, trou.z0, trou.z1], [trou.x1, X1, trou.z0, trou.z1], [X0, X1, trou.z1, Z1]].filter(([a, b, c, d]) => b > a + 1 && d > c + 1) : [[X0, X1, Z0, Z1]];
    const dec = opts.decalage || { x: 0, z: 0 };
    for (const [a, b, c, d] of morceaux) {
      const g = new PlaneGeometry(b - a, d - c); g.rotateX(-Math.PI / 2); g.translate((a + b) / 2, 0, (c + d) / 2);
      const uv = g.attributes.uv; const ps = g.attributes.position; for (let k = 0; k < uv.count; k++) uv.setXY(k, (ps.getX(k) + dec.x) / 18, (ps.getZ(k) + dec.z) / 18);     // (la texture suit le MONDE, comme celle de la ville et la houle)
      const e = new Mesh(g, m); e.position.set(0, NAPPE - 0.02, 0);
      e.userData.sansOmbre = true; e.name = "eau-pays"; racine.add(e);
    }
    // (la texture suit le monde et glisse comme dans la ville ; la houle visible autour de la camera : dans le jeu complet c'est celle de la ville qui la fait, ici la meme)
    const houleEau = !opts.houleVille && qualite !== "economie" ? creerEauHoule(eauTex, { rayon: qualite === "haute" ? 150 : 110, segments: qualite === "haute" ? 64 : 44 }) : null;
    if (houleEau) racine.add(houleEau.mesh);
    // l'ecume qui leche la rive : le trait de rive est la ou le relief passe par le niveau de l'eau (marching squares sur la grille du relief)
    const rive = segmentsDeRivage(H, nx, nz, T.x0, T.z0, PAS, NIVEAU_EAU).filter(([ax, az, bx, bz]) => !dansTrou((ax + bx) / 2, (az + bz) / 2));
    const ecume = rive.length ? creerEcumeRivage(rive, hauteur, NIVEAU_EAU, NIVEAU_EAU + 0.03) : null;
    if (ecume) { racine.add(ecume.mesh); ecumeRivage = ecume; }
    animEau.push((t) => { eauTex.offset.set((t * 0.004) % 1, (t * 0.0025) % 1); houleEau?.maj(t); ecume?.maj(t); });
    // la glace (lac gele) : une nappe blanche mate juste au-dessus
    for (const g of C.glace || []) racine.add(nappe(g, Y_GLACE, matiere(moteur, { color: "#E3F2FA", roughness: 0.35, metalness: 0.05 })));
  }
  function nappe(poly, y, mat) {
    const contour = poly.map(([x, z]) => new Vector2(x, z)); const tri = ShapeUtils.triangulateShape(contour, []);
    const pos = new Float32Array(poly.length * 3); poly.forEach(([x, z], k) => { pos[k * 3] = x; pos[k * 3 + 1] = typeof y === "function" ? y(x, z) : y; pos[k * 3 + 2] = z; });
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(pos, 3)); g.setIndex(tri.flat()); g.computeVertexNormals();
    const me = new Mesh(g, mat); me.userData.sansOmbre = true; return me;
  }

  // ---------- 4. les routes : rubans poses sur le relief (ponts au-dessus de l'eau, tunnels sous la montagne) ----------
  const yRoute = (ro, x, z, t) => {
    const y = surGlace(x, z) ? Y_GLACE : hauteur(x, z);          // (une piste sur le lac gele roule sur la glace, pas au fond du lac)
    if (ro.classe === "pont") return Math.max(y + 0.3, 1.2 + 2.6 * Math.pow(Math.sin(Math.PI * Math.max(0, Math.min(1, t))), 0.35));
    if (ro.classe === "tunnel") return Math.min(y + 0.3, 4);
    return y + (ro.classe === "piste" ? 0.2 : 0.3);                      // (une piste reste sous la route qu'elle rejoint : pas de pointe qui depasse)
  };
  {
    const asph = texRoute(false); const terre = texRoute(true);
    const mats = { route: matiere(moteur, { map: asph, roughness: 0.88, envMapIntensity: 0.2 }), piste: matiere(moteur, { map: terre, roughness: 0.95, envMapIntensity: 0.3 }) };
    const geos = { route: [], piste: [] };
    const garde = []; const piles = [];
    for (const ro of routes) {
      if (ro.classe === "tunnel") continue;                                // le tunnel passe sous le fjord : on ne dessine que ses bouches
      const L = ro.ligne; const n = L.length; const pos = new Float32Array(n * 2 * 3); const uv = new Float32Array(n * 2 * 2); const ind = [];
      let s = 0;
      for (let k = 0; k < n; k++) {
        const a = L[Math.max(0, k - 1)]; const b = L[Math.min(n - 1, k + 1)];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const nxv = -(b[1] - a[1]) / d; const nzv = (b[0] - a[0]) / d;
        if (k > 0) s += Math.hypot(L[k][0] - L[k - 1][0], L[k][1] - L[k - 1][1]);
        const y = yRoute(ro, L[k][0], L[k][1], k / (n - 1));
        for (let c = 0; c < 2; c++) {
          const sg = c ? 1 : -1; const q = (k * 2 + c);
          pos[q * 3] = L[k][0] + nxv * sg * ro.l / 2; pos[q * 3 + 1] = y; pos[q * 3 + 2] = L[k][1] + nzv * sg * ro.l / 2;
          uv[q * 2] = c; uv[q * 2 + 1] = s / 12;
        }
        if (k < n - 1) ind.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
        if (ro.classe === "pont") {
          if (k % 3 === 0) for (const sg of [-1, 1]) garde.push({ x: L[k][0] + nxv * sg * (ro.l / 2 - 0.2), z: L[k][1] + nzv * sg * (ro.l / 2 - 0.2), y, cap: Math.atan2(b[0] - a[0], b[1] - a[1]) });
          if (k % 6 === 3 && surEau(L[k][0], L[k][1])) piles.push({ x: L[k][0], z: L[k][1], y });
        }
      }
      const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("uv", new BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
      (ro.classe === "piste" ? geos.piste : geos.route).push(g);
    }
    for (const [k, l] of Object.entries(geos)) if (l.length) { const m = new Mesh(mergeGeometries(l), mats[k]); m.name = `routes-${k}`; m.userData.sansOmbre = true; m.receiveShadow = true; racine.add(m); }
    // garde-corps et piles des ponts
    if (garde.length) {
      const im = new InstancedMesh(new BoxGeometry(0.15, 1.1, 2.2), matiere(moteur, { color: "#C8CCD0", roughness: 0.5, metalness: 0.6 }), garde.length);
      const o = new Object3D(); garde.forEach((p, k) => { o.position.set(p.x, p.y + 0.55, p.z); o.rotation.set(0, p.cap, 0); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }); racine.add(im);
    }
    if (piles.length) {
      const im = new InstancedMesh(new CylinderGeometry(1.1, 1.3, 1, 10), matiere(moteur, { color: "#9C9A94", roughness: 0.85 }), piles.length);
      const o = new Object3D(); piles.forEach((p, k) => { const bas = hauteur(p.x, p.z); o.position.set(p.x, (p.y + bas) / 2 - 0.3, p.z); o.scale.set(1, Math.max(1, p.y - bas), 1); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }); racine.add(im);
    }
    // les rues des villes : des dalles d'asphalte (et les anneaux en polylignes)
    const dalles = [];
    for (const s of rues) {
      const L = Math.hypot(s.bx - s.ax, s.bz - s.az); if (L < 0.5) continue;
      // (L9 : la dalle SUIT le relief, sommet par sommet, comme `sol` le fait pour la voiture (hauteur + 0,22). Une dalle plate a la hauteur du milieu
      // s'enfoncait dans la pente d'un cote et flottait de l'autre : la voiture passait sous l'asphalte, jusqu'a plus d'un metre)
      const long = L + s.l * 0.6;
      const g = new PlaneGeometry(s.l, long, Math.max(1, Math.ceil(s.l / 6)), Math.max(1, Math.ceil(long / PAS_RUE))); g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(s.bx - s.ax, s.bz - s.az));
      const mx = (s.ax + s.bx) / 2; const mz = (s.az + s.bz) / 2; g.translate(mx, 0, mz);
      const ps = g.attributes.position; for (let k = 0; k < ps.count; k++) ps.setY(k, hauteur(ps.getX(k), ps.getZ(k)) + Y_RUE);
      g.computeVertexNormals();
      const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k), uv.getY(k) * (L / 12));
      dalles.push(g);
    }
    if (dalles.length) { const m = new Mesh(mergeGeometries(dalles), matiere(moteur, { map: texAsphalte(), roughness: 0.92, color: "#FFFFFF", envMapIntensity: 0.2 })); m.name = "rues-villes"; m.userData.sansOmbre = true; m.receiveShadow = true; racine.add(m); }
  }

  // les monuments sont choisis d'abord : les lots de batiments qui les chevaucheraient ne sont pas construits
  const M = (couleur, o = {}) => matiere(moteur, { color: couleur, roughness: 0.75, ...o });
  const poser = (obj, x, z, cap = 0, y = null) => { obj.position.set(x, y ?? hauteur(x, z), z); obj.rotation.y = cap; racine.add(obj); return obj; };
  const modeles = monumentsProceduraux(moteur, M);
  const monumentsFaits = C.monuments.map((mo) => ({ mo, o: modeles.choisir(mo)() }));
  const enseignes = []; const portes = []; const lots = new Map(); const grillePortes = new Cases(30); const enseigneParLot = new Map();
  const sousMonument = (x, z) => monumentsFaits.some(({ mo, o }) => Math.hypot(x - mo.x, z - mo.z) < (o.userData.rayon || 6) + 6);

  // ---------- 5. les batiments des villes : un lot = une maison ou un immeuble (murs a fenetres teintes, toits en pente ou terrasses), les lieux portent une enseigne ----------
  const obstacles = new Cases(50);
  const poserObstacle = (o) => { const b = o.poly ? boite(o.poly) : { x0: o.x - o.r, x1: o.x + o.r, z0: o.z - o.r, z1: o.z + o.r }; obstacles.poser(o, b.x0 - 1, b.z0 - 1, b.x1 + 1, b.z1 + 1); };
  {
    const mailles = new Map(); const toitsPente = new Maille(); const toitsPlats = new Maille(); const trottoirs = []; const jardins = [];
    const maille = (genre) => { if (!mailles.has(genre)) mailles.set(genre, new Maille()); return mailles.get(genre); };
    const teinte = (r2) => { const t = 0.86 + 0.26 * r2(); return [t, t * (0.97 + 0.06 * r2()), t * (0.94 + 0.1 * r2())]; };
    const decor = new Maille(); const voiturePos = [];
    // la facade d'un lot : le cote tourne vers le centre de la ville (la rue) : milieu, normale sortante, direction, longueur
    const facadeDe = (poly, centre) => {
      let best = null;
      for (let i = 0; i < poly.length; i++) {
        const [ax, az] = poly[i]; const [bx, bz] = poly[(i + 1) % poly.length]; const L = Math.hypot(bx - ax, bz - az); if (L < 2) continue;
        const mx = (ax + bx) / 2; const mz = (az + bz) / 2; let nx = (bz - az) / L; let nz = -(bx - ax) / L;
        const cx = poly.reduce((a, q) => a + q[0], 0) / poly.length; const cz = poly.reduce((a, q) => a + q[1], 0) / poly.length;
        if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }
        const sc = (centre.x - mx) * nx + (centre.z - mz) * nz - Math.hypot(centre.x - mx, centre.z - mz) * 0.001 * 0;
        if (!best || sc > best.sc) best = { sc, mx, mz, nx, nz, ux: (bx - ax) / L, uz: (bz - az) / L, L };
      }
      return best;
    };
    const lerpC = (a, b, t) => a.map((k, i) => k + (b[i] - k) * t);
    // des details de maison : porte, marche, auvent sur poteaux, cheminee, climatiseur
    const detailsMaison = (lot, y0, h, genre, ville, ridge) => {
      const F = facadeDe(lot.poly, ville.centre); if (!F || F.L < 5) return;
      const solOk = (x, z) => !surEau(x, z) && Math.abs(hauteur(x, z) - (y0 + 0.6)) < 1.1;
      if (!solOk(F.mx + F.nx * 2.6, F.mz + F.nz * 2.6)) return;                           // au bord de l'eau ou sur une pente : pas d'auvent qui flotte
      const yaw = Math.atan2(F.nx, F.nz); const bois = [0.32, 0.2, 0.12]; const clair = [0.78, 0.75, 0.7];
      decor.boite(F.mx + F.nx * 0.12, y0 + 0.5, F.mz + F.nz * 0.12, 1.15, 2.15, 0.2, yaw, bois);
      decor.boite(F.mx + F.nx * 0.7, y0 + 0.4, F.mz + F.nz * 0.7, 2.0, 0.22, 1.2, yaw, clair);
      if (F.L >= 8) {
        const lw = Math.min(F.L - 1.5, 6.5); const cx = F.mx + F.nx * 1.3; const cz = F.mz + F.nz * 1.3;
        decor.boite(cx, y0 + 3.1, cz, lw, 0.18, 2.4, yaw, genre === "bois" || genre === "chalet" ? [0.4, 0.27, 0.16] : [0.6, 0.3, 0.22]);
        for (const sg of [-1, 1]) decor.boite(cx + F.ux * sg * (lw / 2 - 0.2) + F.nx * 0.9, y0 + 0.4, cz + F.uz * sg * (lw / 2 - 0.2) + F.nz * 0.9, 0.17, 2.75, 0.17, yaw, [0.9, 0.88, 0.84]);
      }
      if (ridge && (ville.id === "skellvik" || ville.id === "hochmark" || genre === "chalet" || (genre === "bois" && r() < 0.5))) decor.boite(ridge[0], ridge[1] - 0.6, ridge[2], 0.9, 2.4, 0.9, 0, [0.5, 0.28, 0.22]);
      if ((ville.id === "portakwa" || ville.id === "kedengo") && r() < 0.55) decor.boite(lot.cx + F.ux * 2.4 - F.nx * 0.2, y0 + h - 0.8, lot.cz + F.uz * 2.4 - F.nz * 0.2, 0.9, 0.55, 0.4, yaw, [0.88, 0.88, 0.9]);
    };
    // des lieux : terrasse et parasols (restaurants, maquis), voitures en vitrine (concessions), parking (supermarches)
    const decorLieu = (lot, lieu, y0, ville) => {
      const F = facadeDe(lot.poly, ville.centre); if (!F) return;
      if (surEau(F.mx + F.nx * 3.5, F.mz + F.nz * 3.5)) return; const yaw = Math.atan2(F.nx, F.nz);
      if (lieu.type === "restaurant" || lieu.type === "maquis" || lieu.type === "bijouterie" || lieu.type === "jeux" || lieu.type === "casino") {
        const rayees = [[0.85, 0.2, 0.18], [0.2, 0.45, 0.78], [0.9, 0.7, 0.15], [0.2, 0.62, 0.35]][Math.floor(r() * 4)];
        decor.boite(F.mx + F.nx * 1.4, y0 + 3.05, F.mz + F.nz * 1.4, Math.min(F.L - 1, 8), 0.14, 2.8, yaw, rayees);
        if (lieu.type === "restaurant" || lieu.type === "maquis") for (let k = -1; k <= 1; k++) {
          const px = F.mx + F.nx * 3.1 + F.ux * k * 2.6; const pz = F.mz + F.nz * 3.1 + F.uz * k * 2.6;
          decor.boite(px, y0 + 0.4, pz, 0.12, 2.2, 0.12, 0, [0.4, 0.4, 0.4]); decor.boite(px, y0 + 2.5, pz, 2.2, 0.12, 2.2, Math.PI / 4, k % 2 ? [0.95, 0.9, 0.8] : rayees);
          decor.boite(px, y0 + 0.4, pz, 1.0, 0.08, 1.0, 0, [0.5, 0.35, 0.22]);
        }
      } else if (lieu.type === "concession") {
        const couleurs = [[0.8, 0.12, 0.1], [0.1, 0.3, 0.75], [0.9, 0.9, 0.92], [0.12, 0.12, 0.14], [0.9, 0.75, 0.1]];
        decor.boite(F.mx + F.nx * 0.12, y0 + 0.4, F.mz + F.nz * 0.12, Math.min(F.L - 2, 9), 3.2, 0.2, yaw, [0.45, 0.62, 0.72]);              // la vitrine
        for (let k = -1; k <= 1; k++) {
          const cx = F.mx + F.nx * 3.4 + F.ux * k * 3.4; const cz = F.mz + F.nz * 3.4 + F.uz * k * 3.4; const col = couleurs[Math.floor(r() * couleurs.length)];
          decor.boite(cx, y0 + 0.45, cz, 1.9, 0.75, 4.3, yaw + Math.PI / 2, col); decor.boite(cx - F.ux * 0.1, y0 + 1.15, cz - F.uz * 0.1, 1.7, 0.6, 2.3, yaw + Math.PI / 2, lerpC(col, [0.1, 0.1, 0.12], 0.7));
        }
      } else if (lieu.type === "supermarche") {
        decor.boite(F.mx + F.nx * 6, y0 + 0.02, F.mz + F.nz * 6, Math.min(F.L, 14), 0.06, 9, yaw, [0.16, 0.16, 0.18]);
        for (let k = -2; k <= 2; k++) decor.boite(F.mx + F.nx * 6 + F.ux * k * 2.6, y0 + 0.08, F.mz + F.nz * 6 + F.uz * k * 2.6, 0.12, 0.02, 7.5, yaw, [0.92, 0.92, 0.9]);
      }
    };
    // les tours ne sont pas toutes bleues : cinq facades (verre bleu, verre vert, beton gris, pierre beige, brique sombre)
    const TOURS = ["tour", "tourVerte", "tourGrise", "tourBeige", "tourBrique"];
    const genreTour = (lot, h) => (h > 14 && (lot.genre === "tour" || lot.genre === "damier") ? TOURS[Math.abs(Math.floor(lot.cx * 7 + lot.cz * 13)) % TOURS.length] : lot.genre);
    // la PORTE de chaque lot : tout batiment s'ouvre (une maison, un immeuble, un commerce, un service de la ville) ; un panneau dit s'il est libre ou a vous
    const porteDeLot = (lot, ville, h) => {
      const F = facadeDe(lot.poly, ville.centre); if (!F) return; const y0 = hauteur(F.mx + F.nx * 0.6, F.mz + F.nz * 0.6) + 0.3; const yaw = Math.atan2(F.nx, F.nz);
      const px = F.mx + F.nx * 1.8; const pz = F.mz + F.nz * 1.8; if (surEau(px, pz)) return;
      const cat = lot.prop?.cat || "ville"; const aDejaPorte = cat === "maison" && F.L >= 5;                // les maisons ont deja leur porte (detailsMaison)
      if (!aDejaPorte) {
        const large = cat === "immeuble" && h > 14;
        decor.boite(F.mx + F.nx * 0.12, y0 + 0.5, F.mz + F.nz * 0.12, large ? 2.8 : 1.5, 2.3, 0.2, yaw, large ? [0.42, 0.62, 0.72] : [0.3, 0.2, 0.12]);
        decor.boite(F.mx + F.nx * 1.0, y0 + 2.9, F.mz + F.nz * 1.0, large ? 4.4 : 2.6, 0.14, 1.8, yaw, [0.35, 0.36, 0.4]);
      }
      const typeLieu = lot.lieu?.type || (cat === "maison" ? "maison" : cat === "immeuble" ? "immeuble" : "marche");
      const pseudo = lot.lieu || { type: typeLieu, nom: lot.prop?.nom || "Bâtiment", emoji: cat === "maison" ? "🏠" : "🏢" };
      const porte = { lieu: pseudo, lot, ville, x: px, z: pz, cap: yaw }; portes.push(porte); grillePortes.poser(porte, px - 3, pz - 3, px + 3, pz + 3);
      const pan = { x: F.mx + F.ux * 1.7 + F.nx * 0.14, y: y0 + (cat === "maison" ? 2.0 : 2.5), z: F.mz + F.uz * 1.7 + F.nz * 0.14, yaw };
      lots.set(lot.id, { lot, ville, porte, pan, statut: cat === "ville" ? "ville" : "libre" });
    };
    const ardoise = { tropical: [0.78, 0.36, 0.26], neige: [0.28, 0.3, 0.34], mousson: [0.32, 0.36, 0.4], aride: [0.62, 0.4, 0.3] }[C.ton] || [0.7, 0.4, 0.3];
    const ajouterBat = (lot, h, genre, ville) => {
      const poly = lot.poly; const y0 = Math.min(...poly.map(([x, z]) => hauteur(x, z))) - 0.6; const m = maille(genre); const c = teinte(r);
      // le niveau du rez-de-chaussee : au-dessus du point le plus haut du terrain ET du trottoir (+ 0,32 m) ; dessous, un soubassement plein (jamais de fenetre enterree)
      let hMax = -1e9; for (let i = 0; i < poly.length; i++) { const [ax, az] = poly[i]; const [bx, bz] = poly[(i + 1) % poly.length]; hMax = Math.max(hMax, hauteur(ax, az), hauteur((ax + bx) / 2, (az + bz) / 2)); }
      const yG = hMax + 0.5;
      // les murs (les quatre cotes, tournes vers l'exterieur)
      let aire = 0; for (let i = 0; i < poly.length; i++) { const [ax, az] = poly[i]; const [bx, bz] = poly[(i + 1) % poly.length]; aire += ax * bz - bx * az; }
      const sens = aire < 0 ? -1 : 1;
      for (let i = 0; i < poly.length; i++) {
        const [ax, az] = poly[i]; const [bx, bz] = poly[(i + 1) % poly.length]; const L = Math.hypot(bx - ax, bz - az); if (L < 0.2) continue;
        const bas = c.map((k) => k * 0.72);                                                      // le bas des murs est plus sombre (poussiere, ombre portee)
        m.quad([ax, y0, az], [bx, y0, bz], [bx, yG, bz], [ax, yG, az], [0, 0.02], [L / 14, 0.02], [L / 14, 0.02], [0, 0.02], [bas, bas, bas, bas]);          // le soubassement
        const vv = Math.max(0.05, h - 0.5) / 12.8;
        m.quad([ax, yG, az], [bx, yG, bz], [bx, yG + h - 0.5, bz], [ax, yG + h - 0.5, az], [0, 0], [L / 14, 0], [L / 14, vv], [0, vv], [bas, bas, c, c]);
      }
      const haut = yG + h - 0.5;
      if (PENTE.has(genre) && h <= 13 && poly.length === 4) {
        // un toit a deux pentes : le faitage suit le grand cote, debord de 0,6 m, pignons pleins
        const cx = lot.cx; const cz = lot.cz; const e1 = [poly[1][0] - poly[0][0], poly[1][1] - poly[0][1]]; const e2 = [poly[3][0] - poly[0][0], poly[3][1] - poly[0][1]];
        const l1 = Math.hypot(...e1); const l2 = Math.hypot(...e2); const long = l1 >= l2 ? e1 : e2; const court = l1 >= l2 ? e2 : e1; const a = Math.max(l1, l2) / 2 + 0.7; const b = Math.min(l1, l2) / 2 + 0.7;
        const u = [long[0] / (Math.hypot(...long) || 1), long[1] / (Math.hypot(...long) || 1)]; const w = [court[0] / (Math.hypot(...court) || 1), court[1] / (Math.hypot(...court) || 1)];
        const rh = Math.min(5.5, Math.max(1.6, b * 0.5)); const P = (su, sw, y) => [cx + u[0] * a * su + w[0] * b * sw, y, cz + u[1] * a * su + w[1] * b * sw];
        const tc = ardoise.map((k, i) => k * (0.86 + 0.28 * r()) * (i === 0 ? 1 : 1)); const ya = haut - 0.2;
        toitsPente.quad(P(-1, -1, ya), P(1, -1, ya), P(1, 0, ya + rh), P(-1, 0, ya + rh), [0, 0], [4, 0], [4, 2], [0, 2], tc);
        toitsPente.quad(P(1, 1, ya), P(-1, 1, ya), P(-1, 0, ya + rh), P(1, 0, ya + rh), [0, 0], [4, 0], [4, 2], [0, 2], tc);
        toitsPente.tri(P(-1, -1, ya), P(-1, 0, ya + rh), P(-1, 1, ya), tc); toitsPente.tri(P(1, 1, ya), P(1, 0, ya + rh), P(1, -1, ya), tc);
        if (!lot.lieu) detailsMaison(lot, yG - 0.4, h, genre, ville, P(0.55, 0, ya + rh));
        m.tri(P(-0.94, -0.93, haut - 0.4), P(-0.94, 0, ya + rh - 0.1), P(-0.94, 0.93, haut - 0.4), c, [0, 0], [1, 1], [2, 0]); m.tri(P(0.94, 0.93, haut - 0.4), P(0.94, 0, ya + rh - 0.1), P(0.94, -0.93, haut - 0.4), c, [0, 0], [1, 1], [2, 0]);
      } else {
        // un toit-terrasse : dalle et petit acrotere
        const n = poly.length; const g = (k) => [poly[k][0], haut, poly[k][1]]; const gris = [0.55, 0.53, 0.5];
        if (h > 20 && poly.length === 4) {                                          // un sommet en retrait, un local technique et une antenne
          const e1 = [poly[1][0] - poly[0][0], poly[1][1] - poly[0][1]]; const yw = Math.atan2(e1[1], e1[0]); const w1 = Math.hypot(...e1); const d1 = Math.hypot(poly[3][0] - poly[0][0], poly[3][1] - poly[0][1]);
          decor.boite(lot.cx, haut, lot.cz, w1 * 0.62, Math.min(9, h * 0.1), d1 * 0.62, -yw, [0.62, 0.64, 0.68]);
          decor.boite(lot.cx + w1 * 0.1, haut + Math.min(9, h * 0.1), lot.cz, 0.35, 4 + (Math.abs(lot.cx * 7 + lot.cz) % 9), 0.35, 0, [0.8, 0.8, 0.82]);
        }
        for (let k = 1; k < n - 1; k++) toitsPlats.tri(g(0), sens > 0 ? g(k + 1) : g(k), sens > 0 ? g(k) : g(k + 1), gris);
      }
      poserObstacle({ poly, haut });
    };
    for (const v of C.villes) {
      for (const b of v.blocs) {
        const cc = [b.poly.reduce((a, p) => a + p[0], 0) / b.poly.length, b.poly.reduce((a, p) => a + p[1], 0) / b.poly.length];
        const gros = b.poly.map(([x, z]) => [cc[0] + (x - cc[0]) * 1.08, cc[1] + (z - cc[1]) * 1.08]);
        trottoirs.push(nappe(densifier(gros), (x, z) => hauteur(x, z) + Y_TROTTOIR, null).geometry);
        { const xs = gros.map((p) => p[0]); const zs = gros.map((p) => p[1]); trottoirBoites.push({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), poly: gros }); }
        if (b.genre === "parc" || b.h <= 0) jardins.push(b.poly);
      }
      for (const lot of v.lots || []) {
        if (sousMonument(lot.cx, lot.cz)) continue;
        const h = lot.lieu ? Math.max(lot.h, lot.lieu.type === "concession" || lot.lieu.type === "supermarche" ? 6 : 7) : lot.h;
        ajouterBat(lot, h, lot.lieu ? "ville" : genreTour(lot, h), v);
        if (lot.lieu && !opts.sansLieux) decorLieu(lot, lot.lieu, Math.min(...lot.poly.map(([x, z]) => hauteur(x, z))) - 0.1, v);
        if (lot.lieu && !opts.sansLieux) enseignes.push({ lieu: lot.lieu, lotId: lot.id, x: lot.cx, z: lot.cz, y: Math.min(...lot.poly.map(([x, z]) => hauteur(x, z))) + h + 1.6, ville: v });
        porteDeLot(lot, v, h);
      }
    }
    for (const [genre, mm] of mailles) {
      const { jour, nuit } = texturesFacade(genre);
      const mat = matiere(moteur, { map: jour, emissiveMap: nuit, emissive: new Color("#FFFFFF"), emissiveIntensity: 0, vertexColors: true, side: DoubleSide, roughness: genre === "tour" ? 0.35 : 0.85, metalness: genre === "tour" ? 0.3 : 0 });
      mat.normalMap = reliefDeToile(jour); mat.normalScale?.set(0.9, 0.9);
      nuitMats.push(mat);
      const me = new Mesh(mm.geo(), mat); me.name = `batiments-${genre}`; racine.add(me);
    }
    if (decor.n) { const me = new Mesh(decor.geo(), matiere(moteur, { vertexColors: true, side: DoubleSide, roughness: 0.75 })); me.name = "details-maisons"; racine.add(me); }
    if (toitsPente.n) { const me = new Mesh(toitsPente.geo(), matiere(moteur, { map: texToit(), vertexColors: true, side: DoubleSide, roughness: 0.7 })); me.name = "toits-pente"; racine.add(me); }
    if (toitsPlats.n) { const me = new Mesh(toitsPlats.geo(), matiere(moteur, { vertexColors: true, side: DoubleSide, roughness: 0.9 })); me.name = "toits-plats"; racine.add(me); }
    if (trottoirs.length) { const m = new Mesh(mergeGeometries(trottoirs), matiere(moteur, { color: "#CFC8BC", roughness: 0.9 })); m.name = "trottoirs"; m.userData.sansOmbre = true; m.receiveShadow = true; racine.add(m); }
    if (jardins.length) { const m = new Mesh(mergeGeometries(jardins.map((p) => nappe(densifier(p), (x, z) => hauteur(x, z) + 0.36, null).geometry)), matiere(moteur, { color: "#5E8F3E", roughness: 0.95 })); m.name = "jardins"; m.userData.sansOmbre = true; racine.add(m); }
  }
  // les panneaux « a vendre / a louer » et « a vous » (des instances : un seul dessin par sorte), mis a jour quand un bien change de main
  const panneaux = (() => {
    const n = Math.max(1, lots.size); const geo = new PlaneGeometry(1.9, 0.95);
    const tex = (texte, fond) => toile(256, 128, (g, l, h) => { g.fillStyle = fond; g.fillRect(0, 0, l, h); g.strokeStyle = "#fff"; g.lineWidth = 8; g.strokeRect(6, 6, l - 12, h - 12); g.fillStyle = "#fff"; g.font = "800 38px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; texte.split("\n").forEach((t, i, a) => g.fillText(t, l / 2, h / 2 + (i - (a.length - 1) / 2) * 44)); });
    const faire = (texte, fond) => { const m = new InstancedMesh(geo, lumineux({ map: tex(texte, fond), side: DoubleSide, intensite: 1 }), n); m.count = 0; m.frustumCulled = false; m.userData.sansOmbre = true; racine.add(m); return m; };
    const P = { libre: faire("À VENDRE\nÀ LOUER", "#B3261E"), vous: faire("VOTRE\nBIEN", "#1B7F3B"), pris: faire("OCCUPÉ", "#4A5563") }; const o = new Object3D();
    const refaire = () => { for (const k of ["libre", "vous", "pris"]) P[k].count = 0; for (const e of lots.values()) { const m = P[e.statut]; if (!m) continue; o.position.set(e.pan.x, e.pan.y, e.pan.z); o.rotation.set(0, e.pan.yaw, 0); o.scale.set(1, 1, 1); o.updateMatrix(); m.setMatrixAt(m.count++, o.matrix); } for (const k of ["libre", "vous", "pris"]) { P[k].instanceMatrix.needsUpdate = true; } };
    refaire(); return { refaire };
  })();
  // les enseignes des lieux : un panneau lumineux sur le toit, tourne vers le centre de la ville
  {
    const aff = (e) => {
      const tex = enseigneTexture(e.lieu.emoji, e.lieu.nom, e.lieu.type);
      const p = new Mesh(new PlaneGeometry(10, 2), lumineux({ map: tex, side: DoubleSide, transparent: true, intensite: 1.05 }));
      p.position.set(e.x, e.y + 1, e.z); p.rotation.y = Math.atan2(e.ville.centre.x - e.x, e.ville.centre.z - e.z); p.userData.sansOmbre = true; racine.add(p); if (e.lotId) enseigneParLot.set(e.lotId, p);
      const pied = new Mesh(new CylinderGeometry(0.1, 0.1, 2.2, 5), matiere(moteur, { color: "#444", roughness: 0.6 })); pied.position.set(e.x, e.y, e.z); racine.add(pied);
    };
    for (const e of enseignes) { aff(e); }
  }

  // ---------- 6. les monuments, circuits, activites, maquis, stations et secrets ----------
  for (const { mo, o } of monumentsFaits) {
    const v = C.villes.find((q) => q.id === mo.ville); const cap = v ? Math.atan2(v.centre.x - mo.x, v.centre.z - mo.z) : 0;
    poser(o, mo.x, mo.z, cap);
    if (o.userData.rayon) poserObstacle({ x: mo.x, z: mo.z, r: o.userData.rayon, haut: 30 });
    // une porte devant chaque monument (cote ville) : on entre partout ; un monument de service (CHU, banque centrale, gare, marche...) ouvre sa salle
    const dr = (o.userData.rayon || 6) + 2.2; const px = mo.x + Math.sin(cap) * dr; const pz = mo.z + Math.cos(cap) * dr;
    if (!surEau(px, pz)) { const t = typeDeMonument(mo.nom) || "monument"; const porte = { lieu: { ville: mo.ville, type: t, nom: mo.nom, emoji: mo.emoji || "🏛️" }, lot: null, ville: v, x: px, z: pz, cap }; portes.push(porte); grillePortes.poser(porte, px - 3, pz - 3, px + 3, pz + 3); }
  }
  // les enclos (parc national) : une cloture de poteaux et de lisses, un portail ouvert, une enseigne
  for (const e of C.enclos || []) {
    const poteaux = []; const lisses = []; const [px, pz] = e.portail || [1e9, 1e9];
    for (let i = 0; i < e.poly.length; i++) {
      const [ax, az] = e.poly[i]; const [bx, bz] = e.poly[(i + 1) % e.poly.length]; const L = Math.hypot(bx - ax, bz - az); const n = Math.ceil(L / 6);
      for (let k = 0; k < n; k++) {
        const x0 = ax + ((bx - ax) * k) / n; const z0 = az + ((bz - az) * k) / n; const x1 = ax + ((bx - ax) * (k + 1)) / n; const z1 = az + ((bz - az) * (k + 1)) / n;
        poteaux.push([x0, z0]);
        if (Math.hypot((x0 + x1) / 2 - px, (z0 + z1) / 2 - pz) < 7) continue;                         // le portail est ouvert
        lisses.push([x0, z0, x1, z1]); poserObstacle({ poly: rect((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + 0.3, 0.5, Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2), haut: 2 });
      }
    }
    const bois = M("#6B4A2E", { roughness: 0.95 });
    const im = new InstancedMesh(new BoxGeometry(0.22, 2.2, 0.22), bois, poteaux.length); const o = new Object3D();
    poteaux.forEach(([x, z], k) => { o.position.set(x, hauteur(x, z) + 1.0, z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }); racine.add(im);
    const ims = new InstancedMesh(new BoxGeometry(0.1, 0.12, 1), bois, lisses.length * 2);
    lisses.forEach(([x0, z0, x1, z1], k) => { for (const [j, hy] of [[0, 0.7], [1, 1.5]]) { const mx = (x0 + x1) / 2; const mz = (z0 + z1) / 2; o.position.set(mx, hauteur(mx, mz) + hy, mz); o.rotation.set(0, Math.atan2(x1 - x0, z1 - z0), 0); o.scale.set(1, 1, Math.hypot(x1 - x0, z1 - z0)); o.updateMatrix(); ims.setMatrixAt(k * 2 + j, o.matrix); } }); racine.add(ims);
    const pan = new Mesh(new PlaneGeometry(9, 1.8), lumineux({ map: enseigneTexture(e.emoji, e.nom, "tir"), side: DoubleSide, intensite: 1.05 })); pan.position.set(px, hauteur(px, pz) + 5.5, pz); racine.add(pan);
    for (const sx of [-4.2, 4.2]) { const m = new Mesh(new CylinderGeometry(0.18, 0.18, 5.5, 6), bois); m.position.set(px + sx, hauteur(px, pz) + 2.75, pz); racine.add(m); }
  }
  // les grands lieux (stade, terrains, piscine, palais, tir, prison) : modele sur son terrain, plus des obstacles
  for (const l of C.lieux.filter((q) => q.annexe)) {
    const o = modeles.annexe(l); poser(o, l.x, l.z, 0);
    for (const sd of o.userData.solides) poserObstacle({ poly: rect(sd.cx, sd.cz, sd.w, sd.d, 0), haut: 12 });
  }
  // les circuits : une piste de terre (ou d'herbe, de glace) avec des pneus en bord
  for (const c of C.circuits) {
    const pts = c.ligne ? c.poly : [...c.poly, c.poly[0]];
    const L = courbe(pts, 3); const larg = c.id === "hippodrome" ? 14 : 10;
    const pos = []; const ind = []; const n = L.length;
    for (let k = 0; k < n; k++) {
      const a = L[Math.max(0, k - 1)]; const b = L[Math.min(n - 1, k + 1)]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nxv = -(b[1] - a[1]) / d; const nzv = (b[0] - a[0]) / d;
      for (const sg of [-1, 1]) pos.push(L[k][0] + nxv * sg * larg / 2, hauteur(L[k][0], L[k][1]) + 0.35, L[k][1] + nzv * sg * larg / 2);
      if (k < n - 1) ind.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ind); g.computeVertexNormals();
    const coul = { herbe: "#8C6B48", glace: "#D7EEF8", neige: "#F2F6F8", sable: "#D9B26A", asphalte: "#3E3E44" }[c.type] || "#9E4A2E";
    const piste = new Mesh(g, M(coul, { roughness: 0.95 })); piste.userData.sansOmbre = true; piste.name = `circuit-${c.id}`; racine.add(piste);
    if (!c.ligne) {
      if (c.id === "hippodrome" || c.type === "herbe") racine.add(nappe(c.poly.map(([x, z], k, a) => { const cx = a.reduce((s, p) => s + p[0], 0) / a.length; const cz = a.reduce((s, p) => s + p[1], 0) / a.length; return [cx + (x - cx) * 0.82, cz + (z - cz) * 0.82]; }), (x, z) => hauteur(x, z) + 0.33, M("#4E8F3A", { roughness: 0.95 })));
      // des pneus empiles tous les 8 m sur le bord exterieur
      const pneus = new InstancedMesh(new TorusGeometry(0.45, 0.2, 6, 10), M("#1C1C1E", { roughness: 0.9 }), Math.ceil(n / 3)); const o = new Object3D(); let q = 0;
      for (let k = 0; k < n; k += 3) { const a = L[Math.max(0, k - 1)]; const b = L[Math.min(n - 1, k + 1)]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const x = L[k][0] - (b[1] - a[1]) / d * (larg / 2 + 1.2); const z = L[k][1] + (b[0] - a[0]) / d * (larg / 2 + 1.2); o.position.set(x, hauteur(x, z) + 0.2, z); o.rotation.set(Math.PI / 2, 0, 0); o.updateMatrix(); pneus.setMatrixAt(q++, o.matrix); }
      pneus.count = q; racine.add(pneus);
      if (c.id === "hippodrome" || c.id === "rodeo") { const b = boite(c.poly); const tr = modeles.tribune(); poser(tr, (b.x0 + b.x1) / 2, b.z0 - 14, 0); poserObstacle({ x: (b.x0 + b.x1) / 2, z: b.z0 - 14, r: 18 }); }
    }
  }
  // les reperes d'activite : un anneau lumineux au sol et une colonne de lumiere (on les voit de loin, comme dans GTA)
  const reperes = [];
  {
    const anneau = new TorusGeometry(3.2, 0.18, 8, 40); anneau.rotateX(Math.PI / 2);
    const colonne = new CylinderGeometry(2.6, 2.6, 26, 20, 1, true);
    const mA = lumineux({ color: "#FFC93C", intensite: 1.6, transparent: true, opacity: 0.9 });
    const mC = lumineux({ color: "#FFC93C", intensite: 1.2, transparent: true, opacity: 0.14, side: DoubleSide, depthWrite: false });
    for (const a of C.activites) {
      const g = new Group(); const an = new Mesh(anneau, mA); an.position.y = 0.4; const co = new Mesh(colonne, mC); co.position.y = 13; g.add(an, co); g.userData.sansGraphisme = true;
      poser(g, a.x, a.z); reperes.push({ g, a });
    }
    // le pas de tir a l'arc : des cibles de paille sur trepied (cercles jaune, rouge, bleu, noir, blanc), alignees a 18 m du pas de tir
    const cibleTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); for (const [r, col] of [[64, "#F4F4F4"], [52, "#222"], [40, "#2D7FD8"], [28, "#D93A2E"], [15, "#F5C842"]]) { x.fillStyle = col; x.beginPath(); x.arc(64, 64, r, 0, 7); x.fill(); } const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t; })();
    const mCible = matiere(moteur, { map: cibleTex, roughness: 0.9 }); const mPaille = matiere(moteur, { color: "#C9A85A", roughness: 1 }); const mBois = matiere(moteur, { color: "#6B4A2E", roughness: 0.9 });
    for (const a of C.activites) if (a.id === "tir-arc") for (let k = 0; k < 4; k++) {
      const g = new Group(); const botte = new Mesh(new CylinderGeometry(0.7, 0.7, 0.35, 24), mPaille); botte.rotation.x = Math.PI / 2; botte.position.y = 1.3;
      const face = new Mesh(new CircleGeometry(0.66, 32), mCible); face.position.set(0, 1.3, 0.18);
      const p1 = new Mesh(new BoxGeometry(0.08, 1.6, 0.08), mBois); p1.position.set(-0.45, 0.8, -0.3); p1.rotation.x = 0.25; const p2 = p1.clone(); p2.position.x = 0.45;
      g.add(botte, face, p1, p2); poser(g, a.x - 6 + k * 4, a.z - 18, 0);
    }
  }
  // maquis et bars : une paillote (ou un toit de tole) sur poteaux, des tables, une guirlande d'ampoules
  for (const b of C.bars) { const o = modeles.maquis(C.ton); poser(o, b.x, b.z, r() * Math.PI * 2); poserObstacle({ x: b.x, z: b.z, r: 1.2 }); }
  for (const s of C.stations) { const o = modeles.station(); poser(o, s.x, s.z, r() * Math.PI); poserObstacle({ x: s.x, z: s.z, r: 2 }); }
  // l'aeroport : une piste marquee, une aerogare, une tour de controle
  {
    const p = C.aeroport.piste; const L = Math.hypot(p.x1 - p.x0, p.z1 - p.z0) + 120; const cap = Math.atan2(p.x1 - p.x0, p.z1 - p.z0);
    const g = new PlaneGeometry(45, L); g.rotateX(-Math.PI / 2);
    const tex = toile(128, 1024, (gg, l, h) => { gg.fillStyle = "#3A3A3E"; gg.fillRect(0, 0, l, h); grain(gg, l, h, 9000, 0.1); gg.fillStyle = "#F4F4F0"; for (let y = 40; y < h - 40; y += 60) gg.fillRect(l / 2 - 2, y, 4, 30); gg.fillRect(6, 0, 3, h); gg.fillRect(l - 9, 0, 3, h); for (let k = 0; k < 8; k++) { gg.fillRect(14 + k * 13, 10, 7, 28); gg.fillRect(14 + k * 13, h - 38, 7, 28); } });
    const piste = new Mesh(g, matiere(moteur, { map: tex, roughness: 0.85 })); piste.userData.sansOmbre = true;
    poser(piste, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, cap, hauteur((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2) + 0.34);
    const ae = modeles.aerogare(); const ax = (p.x0 + p.x1) / 2 + Math.cos(cap) * 70; const az = (p.z0 + p.z1) / 2 - Math.sin(cap) * 70; poser(ae, ax, az, cap); poserObstacle({ x: ax, z: az, r: 30 });
  }
  // les secrets : un coffre discret (aucune lumiere : il faut le trouver)
  const secrets = C.secrets.map((s) => { const o = modeles.coffre(); poser(o, s.x, s.z, r() * 6); return { ...s, o, trouve: false }; });

  // ---------- 7. la vegetation : forets, savane, cocotiers (modeles realistes du jeu, en instances, par tuiles) ----------
  const tuiles = new Map(); const TUILE = 250;                // (des tuiles petites : on ne dessine que les arbres proches)
  const planter = [];                                         // { esp, v, x, z, s, cap }
  const palmiers = [];
  const troncs = new Cases(30);
  const routeProche = (x, z, marge) => segs.pres(x, z).some((s) => distSeg(x, z, s.ax, s.az, s.bx, s.bz).d < s.l / 2 + marge);
  const batiProche = (x, z) => obstacles.pres(x, z).some((o) => (o.poly ? dansPoly(x, z, o.poly) || distPoly(x, z, o.poly) < 3 : Math.hypot(x - o.x, z - o.z) < o.r + 3));
  const enVille = (x, z) => C.villes.some((v) => (v.iles ? v.iles.some((i) => dansPoly(x, z, i.poly)) : Math.hypot(x - v.centre.x, z - v.centre.z) < v.rayon * 0.8));
  const libreDePlanter = (x, z) => !surEau(x, z) && hauteur(x, z) > 1.2 && hauteur(x, z) < 140 && !routeProche(x, z, 3) && !batiProche(x, z) && !C.circuits.some((c) => !c.ligne && dansPoly(x, z, c.poly)) && !C.reliefs.some((rl) => rl.type === "canyon" && dansPoly(x, z, rl.poly));
  const espTropic = ["manguier", "fromager", "neem", "flamboyant"];
  for (const zo of C.zones) {
    const b = boite(zo.poly);
    const pas = zo.type === "foret" ? 16 : zo.type === "savane" ? 55 : zo.type === "peche" ? 24 : zo.type === "plage" ? 22 : zo.type === "parc" ? 20 : 0;
    if (!pas) continue;
    for (let x = b.x0; x < b.x1; x += pas) for (let z = b.z0; z < b.z1; z += pas) {
      const px = x + (r() - 0.5) * pas * 0.9; const pz = z + (r() - 0.5) * pas * 0.9;
      if (!dansPoly(px, pz, zo.poly) || !libreDePlanter(px, pz)) continue;
      if (zo.type === "plage" || (zo.type === "peche" && r() < 0.5)) { palmiers.push({ x: px, z: pz, v: Math.floor(r() * 3), cap: r() * 6.28, s: 0.85 + r() * 0.35 }); continue; }
      if (zo.type === "savane" && r() < 0.4) continue;
      const esp = zo.type === "savane" ? (r() < 0.5 ? "neem" : "flamboyant") : zo.type === "peche" ? "buisson" : espTropic[Math.floor(r() * espTropic.length)];
      planter.push({ esp, v: r() < 0.5 ? 0 : 1, x: px, z: pz, s: (zo.type === "foret" ? 1.1 : 0.9) + r() * 0.5, cap: r() * 6.28 });
    }
  }
  // un peu de vegetation partout ailleurs (hors villes et eau), plus des cocotiers le long des rivages et des grandes routes
  for (let x = T.x0 + 30; x < T.x1; x += 70) for (let z = T.z0 + 30; z < T.z1; z += 70) {
    const px = x + (r() - 0.5) * 60; const pz = z + (r() - 0.5) * 60;
    if (r() < 0.45 || enVille(px, pz) || !libreDePlanter(px, pz) || C.zones.some((zo) => dansPoly(px, pz, zo.poly))) continue;
    if (C.ton === "aride" && r() < 0.8) continue;
    planter.push({ esp: r() < 0.35 ? "buisson" : espTropic[Math.floor(r() * espTropic.length)], v: r() < 0.5 ? 0 : 1, x: px, z: pz, s: 0.8 + r() * 0.5, cap: r() * 6.28 });
  }
  if (C.ton === "tropical" || C.ton === "mousson") {
    for (const ro of routes) if (ro.classe === "nationale") for (let k = 0; k < ro.ligne.length; k += 6) {
      const a = ro.ligne[Math.max(0, k - 1)]; const b = ro.ligne[Math.min(ro.ligne.length - 1, k + 1)]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      for (const sg of [-1, 1]) { const x = ro.ligne[k][0] - (b[1] - a[1]) / d * sg * (ro.l / 2 + 5); const z = ro.ligne[k][1] + (b[0] - a[0]) / d * sg * (ro.l / 2 + 5); if (libreDePlanter(x, z) && r() < 0.7) palmiers.push({ x, z, v: Math.floor(r() * 3), cap: r() * 6.28, s: 0.9 + r() * 0.3 }); }
    }
    for (const p of iles) for (let k = 0; k < p.length; k++) { const [x, z] = p[k]; const [cx, cz] = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]; const px = cx + (x - cx) * 0.93; const pz = cz + (z - cz) * 0.93; if (!routeProche(px, pz, 2) && !batiProche(px, pz)) palmiers.push({ x: px, z: pz, v: k % 3, cap: r() * 6.28, s: 0.95 + r() * 0.3 }); }
  }
  for (const p of planter) troncs.poser(p, p.x - 1, p.z - 1, p.x + 1, p.z + 1);
  for (const p of palmiers) troncs.poser(p, p.x - 1, p.z - 1, p.x + 1, p.z + 1);
  const tuileDe = (x, z) => { const k = `${Math.floor(x / TUILE)}:${Math.floor(z / TUILE)}`; if (!tuiles.has(k)) { const g = new Group(); g.name = `tuile-${k}`; g.userData.cx = (Math.floor(x / TUILE) + 0.5) * TUILE; g.userData.cz = (Math.floor(z / TUILE) + 0.5) * TUILE; tuiles.set(k, g); racine.add(g); } return tuiles.get(k); };
  const instancier = (liste, geoT, geoF, matT, matF, echelle = 1) => {
    const parTuile = new Map();
    for (const p of liste) { const t = tuileDe(p.x, p.z); if (!parTuile.has(t)) parTuile.set(t, []); parTuile.get(t).push(p); }
    const o = new Object3D();
    for (const [t, l] of parTuile) for (const [geo, mat] of [[geoT, matT], [geoF, matF]]) {
      if (!geo) continue;
      const im = new InstancedMesh(geo, mat, l.length);
      l.forEach((p, k) => { o.position.set(p.x, hauteur(p.x, p.z) - 0.1, p.z); o.rotation.set(0, p.cap, 0); o.scale.setScalar(p.s * echelle); o.updateMatrix(); im.setMatrixAt(k, o.matrix); });
      im.computeBoundingSphere(); im.castShadow = qualite === "haute"; t.add(im);
    }
  };
  {
    const { matStipe, matPalme } = matieresPalmiers();
    for (let v = 0; v < 3; v++) { const { tronc, feuilles } = geosPalmier(v + 1); instancier(palmiers.filter((p) => p.v === v), tronc, feuilles, matStipe, matPalme); }
  }
  chargerArbres({ leger: qualite !== "haute" }).then((modelesArbres) => {
    for (const [esp, variantes] of Object.entries(modelesArbres)) variantes.forEach((m, v) => {
      const l = planter.filter((p) => p.esp === esp && p.v === v); if (l.length) instancier(l, m.tronc, m.feuilles, m.matTronc, m.matFeuilles);
    });
  }).catch((e) => console.warn("monde : les arbres n'ont pas pu se charger", e));

  // ---------- 8. les requetes : sol, collisions, nom de l'endroit ----------
  // (un PONT passe au-dessus d'une rue ou d'une route : c'est le pont qui porte la voiture, pas la rue 2 m plus bas, sinon un trou dans le tablier
  // a chaque croisement, par exemple sur le raccord de l'ancienne ville a la capitale neuve)
  const routeSous = (x, z) => {
    let best = null; let pont = null;
    for (const s of segs.pres(x, z)) {
      const { d, t } = distSeg(x, z, s.ax, s.az, s.bx, s.bz); if (d > s.l / 2 + 0.5) continue;
      if (!best || d < best.d) best = { d, s, t };
      if (!s.rue && s.ro.classe === "pont" && (!pont || d < pont.d)) pont = { d, s, t };
    }
    return pont || best;
  };
  const sol = (x, z) => {
    const rs = routeSous(x, z);
    if (rs) {
      const s = rs.s;
      if (s.rue) return { y: hauteur(x, z) + Y_RUE, mu: 1, resistance: 0 };
      const ro = s.ro; const tt = (s.k + rs.t) / (ro.ligne.length - 1);
      return { y: yRoute(ro, x, z, tt), mu: ro.classe === "piste" ? 0.8 : 1, resistance: ro.classe === "piste" ? 0.4 : 0, pont: ro.classe === "pont" };
    }
    if (surGlace(x, z)) return { y: Y_GLACE, mu: 0.4, resistance: 0 };
    // le trottoir (la dalle de chaque bloc de la ville) est dessine 32 cm au-dessus du relief : la voiture qui y monte roule dessus, pas dedans
    for (const b of trottoirBoites) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && dansPoly(x, z, b.poly)) return { y: hauteur(x, z) + Y_TROTTOIR, mu: 0.95, resistance: 0.15 };
    const y = hauteur(x, z);
    const zo = C.zones.find((q) => dansPoly(x, z, q.poly));
    const sable = zo && (zo.type === "plage" || zo.type === "dunes");
    return { y, mu: sable ? 0.7 : C.ton === "neige" ? 0.55 : 0.85, resistance: sable ? 1.4 : zo?.type === "foret" ? 1 : 0.7 };
  };
  // C2 : l'EAU. On y entre et on y nage (mode « nage » de controles.js) : seule la haute mer (a plus de LIMITE_NAGE de la cote) est fermee.
  // Sous un pont (la route d'un pont couvre l'eau) on marche sur le tablier : pas d'eau ; la glace est un sol.
  const sousPont = (x, z) => { const rs = routeSous(x, z); return Boolean(rs && !rs.s.rue && rs.s.ro.classe === "pont"); };
  const dansLEau = (x, z) => surEau(x, z) && !surGlace(x, z) && hauteur(x, z) < NAPPE - PROFOND_NAGE && !sousPont(x, z);
  const hauteMer = (x, z) => surEau(x, z) && !surGlace(x, z) && distCote(x, z) > LIMITE_NAGE && !sousPont(x, z);
  // l'eau interdite aux VEHICULES (voiture, moto, velo : vieville.js) : tout ce qui est mouille (sol sous la nappe + 30 cm), sauf pont et glace
  const eauVehicule = (x, z) => surEau(x, z) && !surGlace(x, z) && hauteur(x, z) < NAPPE + 0.3 && !sousPont(x, z);
  const libre = (x, z, rr = 0.4, y = 0) => {
    if (x < T.x0 + 2 || x > T.x1 - 2 || z < T.z0 + 2 || z > T.z1 - 2) return false;
    if (hauteMer(x, z)) return false;
    for (const o of obstacles.pres(x, z)) {
      if (o.poly) { if (dansPoly(x, z, o.poly) || distPoly(x, z, o.poly) < rr) return false; }
      else if (Math.hypot(x - o.x, z - o.z) < o.r + rr) return false;
    }
    for (const t of troncs.pres(x, z)) if (Math.hypot(x - t.x, z - t.z) < 0.45 * t.s + rr) return false;
    void y; return true;
  };
  // POURQUOI libre refuse un point (diagnostic : outils/essai_eau_pays.mjs) : meme regles que libre, sans etre sur le chemin de la physique
  const raisonNonLibre = (x, z, rr = 0.4) => {
    if (x < T.x0 + 2 || x > T.x1 - 2 || z < T.z0 + 2 || z > T.z1 - 2) return "bord de la carte";
    if (hauteMer(x, z)) return "haute mer (limite de nage)";
    for (const o of obstacles.pres(x, z)) {
      if (o.poly) { if (dansPoly(x, z, o.poly) || distPoly(x, z, o.poly) < rr) return `obstacle (polygone de ${o.haut ? o.haut.toFixed(0) : "?"} m de haut, pres de ${o.poly[0].map(Math.round).join(",")})`; }
      else if (Math.hypot(x - o.x, z - o.z) < o.r + rr) return `obstacle (cercle de ${o.r} m en ${Math.round(o.x)},${Math.round(o.z)})`;
    }
    for (const t of troncs.pres(x, z)) if (Math.hypot(x - t.x, z - t.z) < 0.45 * t.s + rr) return "tronc d'arbre";
    return null;
  };
  const lieuDe = (x, z) => {
    for (const v of C.villes) {
      const dedans = v.iles ? v.iles.some((i) => dansPoly(x, z, i.poly)) : Math.hypot(x - v.centre.x, z - v.centre.z) < v.rayon;
      if (dedans) return { nom: v.nom, ville: v.id };
    }
    const rs = routeSous(x, z); if (rs && !rs.s.rue) return { nom: rs.s.ro.nom };
    const zo = C.zones.find((q) => dansPoly(x, z, q.poly)); if (zo) return { nom: zo.nom };
    const rl = C.reliefs.find((q) => dansPoly(x, z, q.poly)); if (rl) return { nom: rl.nom };
    return { nom: C.nom };
  };

  // ---------- 9. chaque image ----------
  // ---------- 10. l'herbe en touffes autour de la camera (savane, collines, forets, parcs) ----------
  const herbeMonde = (() => {
    if (qualite === "economie") return null;
    const N = qualite === "haute" ? 5200 : 2800; const RAY = qualite === "haute" ? 70 : 46;
    const tex = toile(64, 64, (g, l, h) => { for (let k = 0; k < 16; k++) { const x = 6 + k * 3.4; g.strokeStyle = `hsl(${62 + (k * 7) % 28}, ${46 + (k * 5) % 20}%, ${44 + (k * 9) % 22}%)`; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + ((k % 3) - 1) * 6, h * 0.5, x + ((k % 5) - 2) * 4, 4 + (k * 11) % 20); g.stroke(); } });
    const plans = []; for (let k = 0; k < 2; k++) { const g = new PlaneGeometry(1.1, 0.75); g.translate(0, 0.375, 0); g.rotateY((k * Math.PI) / 2); plans.push(g); }
    const im = new InstancedMesh(mergeGeometries(plans), matiere(moteur, { map: tex, alphaTest: 0.45, side: DoubleSide, roughness: 1, color: C.ton === "neige" ? "#DDE6E0" : C.ton === "aride" ? "#D8C48A" : "#C9C46A" }), N);
    im.userData.sansOmbre = true; im.frustumCulled = false; im.count = 0; racine.add(im);
    const types = new Set(["savane", "colline", "foret", "parc", "dunes", "riz"]); const zones = C.zones.filter((z) => types.has(z.type)); let dx0 = 1e9; let dz0 = 1e9; const o = new Object3D();
    const hache = (i, j) => { let n = (i * 374761393 + j * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    return { maj(cx, cz) {
      if (Math.hypot(cx - dx0, cz - dz0) < 6) return; dx0 = cx; dz0 = cz; let n = 0; const pas = qualite === "haute" ? 1.15 : 1.6;
      for (let i = Math.floor((cx - RAY) / pas); i <= Math.floor((cx + RAY) / pas) && n < N; i++) for (let j = Math.floor((cz - RAY) / pas); j <= Math.floor((cz + RAY) / pas) && n < N; j++) {
        const x = (i + hache(i, j)) * pas; const z = (j + hache(j, i + 7)) * pas; if (Math.hypot(x - cx, z - cz) > RAY) continue;
        if (!zones.some((zo) => dansPoly(x, z, zo.poly)) || surEau(x, z) || routeSous(x, z)) continue; const y = hauteur(x, z); if (y < 1 || y > 130) continue;
        o.position.set(x, y - 0.05, z); o.rotation.set(0, hache(i + 3, j) * 6.28, 0); const k = 0.7 + hache(j, i) * 0.9; o.scale.set(k, k * (0.8 + hache(i, j + 9) * 0.6), k); o.updateMatrix(); im.setMatrixAt(n++, o.matrix);
      }
      im.count = n; im.instanceMatrix.needsUpdate = true;
    } };
  })();
  // L19 : la faune du parc national (Akwabie), du DECOR local (jamais des joueurs) ; chargee a la demande, dans le jeu seulement (carte posee dans la ville)
  let safari = null;
  if (opts.decalage && C.enclos?.length) import("./faune-safari.js").then((m) => { safari = m.creerSafari(moteur, C, { racine, libre, hauteur, surEau, decalage: opts.decalage }); if (safari) moteur.safari = safari; }).catch((e) => console.warn("faune du parc national", e));
  const maj = (dt, t, camera) => {
    safari?.maj(dt, t, camera);
    decorNature?.maj(camera);
    herbeMonde?.maj(camera.position.x, camera.position.z);
    majVent(t); for (const f of animEau) f(t);
    const cx = camera.position.x; const cz = camera.position.z; const loin = qualite === "haute" ? 420 : qualite === "moyenne" ? 250 : 170;        // (la vegetation lointaine est la chose la plus lourde : un telephone ne la dessine que de pres)
    for (const g of tuiles.values()) g.visible = Math.hypot(g.userData.cx - cx, g.userData.cz - cz) < loin + TUILE * 0.7;
    for (const { g } of reperes) g.children[1].material.opacity = 0.1 + 0.05 * Math.sin(t * 2);
  };
  const nuiter = (nuit) => {
    for (const m of nuitMats) m.emissiveIntensity = nuit * 1.2;
    ecumeRivage?.nuiter(nuit);
    for (const l of modeles.lampes) l.visible = nuit > 0.05;
  };
  const proches = (x, z) => grillePortes.pres(x, z);
  // un bien change de statut (« libre », « vous », « ville ») : son panneau suit ; une entreprise s'y installe : son enseigne remplace celle du lieu
  const statutLot = (id, statut) => { const e = lots.get(id); if (!e || e.statut === "ville") return; e.statut = statut; panneaux.refaire(); };
  const enseigneLot = (id, emoji, nom, type) => {
    const e = lots.get(id); if (!e) return; let p = enseigneParLot.get(id);
    if (!p) { const y = Math.min(...e.lot.poly.map(([x, z]) => hauteur(x, z))) + (e.lot.h || 8) + 1.6; p = new Mesh(new PlaneGeometry(10, 2), lumineux({ side: DoubleSide, transparent: true })); p.position.set(e.lot.cx, y + 1, e.lot.cz); p.rotation.y = Math.atan2(e.ville.centre.x - e.lot.cx, e.ville.centre.z - e.lot.cz); racine.add(p); enseigneParLot.set(id, p); }
    p.material.map = enseigneTexture(emoji, nom, type); p.material.needsUpdate = true; p.visible = true;
  };
  const retirerEnseigne = (id) => { const e = lots.get(id); const p = enseigneParLot.get(id); if (!p) return; if (e?.lot.lieu) { p.material.map = enseigneTexture(e.lot.lieu.emoji, e.lot.lieu.nom, e.lot.lieu.type); p.material.needsUpdate = true; } else p.visible = false; };
  // un repere pose dans un batiment ou contre un obstacle (tir, kart, casino... dans une ville) est decale au plus pres d'un sol libre (au plus 25 m : le serveur tolere 40 m)
  for (const a of C.activites) {
    if (surEau(a.x, a.z) || libre(a.x, a.z, 3.2)) continue; let trouve = null;
    for (let d = 4; d <= 25 && !trouve; d += 3) for (let k = 0; k < 16 && !trouve; k++) { const ang = (k / 16) * 6.283; const x = a.x + Math.sin(ang) * d; const z = a.z + Math.cos(ang) * d; if (!surEau(x, z) && libre(x, z, 3.4)) trouve = [x, z]; }
    if (trouve) { a.x = trouve[0]; a.z = trouve[1]; const re = reperes.find((q) => q.a === a); if (re) re.g.position.set(a.x, hauteur(a.x, a.z), a.z); }
  }
  // le PORTAIL DE L'ANCIEN MONDE : une grande arche au-dessus de la route, pres du depart, qui ouvre la ville d'origine du pays (Soleria, Givrelac...) avec sa villa,
  // ses interieurs et ses services ; l'ancien monde reste entier, il est une partie du nouveau (on y entre, on en sort par le meme portail)
  if (!opts.decalage) {                                         // (dans le jeu, la ville EST le monde : plus de portail)
    const dep = departDe(C, hauteur); const ancienne = villeDe(paysInfo(C.id).capitale); let proche = null;
    for (const ro of routes) for (let k = 0; k < ro.ligne.length; k++) { const d = Math.hypot(ro.ligne[k][0] - dep.x, ro.ligne[k][1] - dep.z); if (!proche || d < proche.d) proche = { d, ro, k }; }
    if (proche) {
      const L = proche.ro.ligne; let k = proche.k; let choisi = null;
      for (const sens of [1, -1]) { k = proche.k; while (k + sens >= 1 && k + sens < L.length - 1 && Math.hypot(L[k][0] - dep.x, L[k][1] - dep.z) < 38) k += sens; const a = L[Math.max(0, k - 1)]; const b = L[Math.min(L.length - 1, k + 1)]; const dx = b[0] - a[0]; const dz = b[1] - a[1]; const dd = Math.hypot(dx, dz) || 1; const x = L[k][0]; const z = L[k][1]; const demi = proche.ro.l / 2 + 1.8; const nx = -dz / dd; const nz = dx / dd;
        if (!choisi && !surEau(x, z) && libre(x + nx * demi, z + nz * demi, 1.2) && libre(x - nx * demi, z - nz * demi, 1.2)) choisi = { x, z, dx: dx / dd, dz: dz / dd, nx, nz, demi }; }
      // pas de route degagee de part et d'autre (pont, ville dense) : un sol libre tout proche (de 25 a 160 m du depart), l'arche tournee vers le depart
      if (!choisi) for (let d = 25; d <= 160 && !choisi; d += 5) for (let a = 0; a < 24 && !choisi; a++) {
        const ang = (a / 24) * 6.283; const x = dep.x + Math.sin(ang) * d; const z = dep.z + Math.cos(ang) * d; const dx = Math.sin(ang + Math.PI / 2); const dz = Math.cos(ang + Math.PI / 2); const demi = 6.5;
        if (!surEau(x, z) && libre(x, z, 3.5) && libre(x + dx * demi, z + dz * demi, 1.4) && libre(x - dx * demi, z - dz * demi, 1.4)) choisi = { x, z, dx, dz, nx: -dz, nz: dx, demi };
      }
      if (choisi) {
        const g = new Group(); g.name = "portail-ancien-monde"; const y0 = hauteur(choisi.x, choisi.z); const pierre = M("#CFC6B8", { roughness: 0.85 }); const sombre = M("#4B2C7A", { roughness: 0.6 });
        const yaw = Math.atan2(choisi.dx, choisi.dz);
        for (const sg of [-1, 1]) { const pil = new Mesh(new BoxGeometry(1.5, 10, 1.5), pierre); pil.position.set(choisi.nx * choisi.demi * sg, 5, choisi.nz * choisi.demi * sg); g.add(pil); const chap = new Mesh(new BoxGeometry(2.1, 0.6, 2.1), sombre); chap.position.set(choisi.nx * choisi.demi * sg, 10.3, choisi.nz * choisi.demi * sg); g.add(chap); }
        const lin = new Mesh(new BoxGeometry(choisi.demi * 2 + 2.4, 1.6, 1.8), sombre); lin.position.set(0, 9.6, 0); lin.rotation.y = yaw + Math.PI; g.add(lin);
        const voile = new Mesh(new PlaneGeometry(choisi.demi * 2 - 1.2, 8.4), lumineux({ color: "#B79CFF", intensite: 1.1, transparent: true, opacity: 0.22, side: DoubleSide, depthWrite: false })); voile.position.set(0, 4.4, 0); voile.rotation.y = yaw + Math.PI; voile.userData.sansOmbre = true; g.add(voile);
        const nom = `L'ancien monde : ${ancienne?.nom || "la ville d'origine"}`; const pan = new Mesh(new PlaneGeometry(12, 2.4), lumineux({ map: enseigneTexture("🏛️", nom, "portail-ancien"), side: 0, intensite: 1.05 })); pan.position.set(0, 12, 0); pan.rotation.y = yaw + Math.PI; g.add(pan); const pan2 = pan.clone(); pan2.rotation.y = yaw; g.add(pan2);
        poser(g, choisi.x, choisi.z, 0, y0);
        for (const sg of [-1, 1]) poserObstacle({ x: choisi.x + choisi.nx * choisi.demi * sg, z: choisi.z + choisi.nz * choisi.demi * sg, r: 1.1, haut: 12 });
        const porte = { lieu: { type: "portail-ancien", nom, emoji: "🏛️", ville: null }, lot: null, ville: null, x: choisi.x, z: choisi.z, cap: yaw }; portes.push(porte); grillePortes.poser(porte, choisi.x - 4, choisi.z - 4, choisi.x + 4, choisi.z + 4);
        monde_portail = { x: choisi.x, z: choisi.z };
      }
    }
  }
  // les portes prises dans un obstacle (un arbre, le coin d'un autre batiment) : on la decale au plus pres d'un sol libre (6 m au plus), pour qu'on puisse toujours s'en approcher a pied
  for (const p of portes) {
    if (surEau(p.x, p.z) || libre(p.x, p.z, 0.55)) continue; let trouve = null;
    for (let d = 0.8; d <= 26 && !trouve; d += 0.9) for (let k = 0; k < 24 && !trouve; k++) { const a = (k / 24) * 6.283; const x = p.x + Math.sin(a) * d; const z = p.z + Math.cos(a) * d; if (!surEau(x, z) && libre(x, z, 0.6)) trouve = [x, z]; }
    if (trouve) { p.x = trouve[0]; p.z = trouve[1]; grillePortes.poser(p, p.x - 3, p.z - 3, p.x + 3, p.z + 3); }
  }
  // le decor de paysage (rochers, falaises, cactus, pins, palmiers, tentes...) : l'assortiment propre a chaque pays
  const decorNature = poserDecor(moteur, C, { hauteur, libre, libreDePlanter, surEau, obstacle: poserObstacle }, racine);
  return { racine, hauteur, sol, libre, raisonNonLibre, surEau, surGlace, dansLEau, eauVehicule, nappe: NAPPE, pasPlage: PENTE_PLAGE, limiteNage: LIMITE_NAGE, distCote, lieuDe, portes, proches, lots, statutLot, enseigneLot, retirerEnseigne, maj, nuiter, reperes, secrets, routes, modeles, portail: monde_portail, depart: departDe(C, hauteur) };
}

// le point de depart : celui de lib/jeux/cartes/regions.js (le meme pour le serveur : le saut d'entree dans le monde est autorise la et nulle part ailleurs)
function departDe(C, hauteur) {
  const D = REGIONS[C.id].depart;
  return { x: D.x, z: D.z, cap: D.cap, y: hauteur(D.x, D.z) };
}

// ---------------------------------------------------------------- les modeles faits a la main (inspires de batiments reels, noms inventes)
function monumentsProceduraux(moteur, M) {
  const lampes = [];
  const boiteM = (l, h, p, mat, x = 0, y = 0, z = 0) => { const m = new Mesh(new BoxGeometry(l, h, p), mat); m.position.set(x, y + h / 2, z); return m; };
  const cyl = (r1, r2, h, mat, x = 0, y = 0, z = 0, seg = 16) => { const m = new Mesh(new CylinderGeometry(r1, r2, h, seg), mat); m.position.set(x, y + h / 2, z); return m; };
  const grp = (rayon, ...o) => { const g = new Group(); if (o.length) g.add(...o); g.userData.rayon = rayon; return g; };
  const mats = {
    pierre: M("#E8E1D2"), blanc: M("#F4F1EA"), ocre: M("#C98A4E"), banco: M("#B9773F", { roughness: 0.95 }), bois: M("#7A5232"), toleRouge: M("#9B3B2A", { roughness: 0.6, metalness: 0.3 }),
    verre: M("#6F93B4", { roughness: 0.15, metalness: 0.6 }), metal: M("#B8BEC4", { roughness: 0.4, metalness: 0.7 }), or: M("#D4AF37", { roughness: 0.3, metalness: 0.9 }), paille: M("#C9A65A", { roughness: 1 }),
    rouge: M("#C0392B"), vert: M("#2E7D32"), brique: M("#A2523A"), sombre: M("#3A3A40"), vermillon: M("#D1432B"), neigeT: M("#F5F7FA"),
  };
  const lampe = (couleur = "#FFE3A8") => { const m = new Mesh(new SphereGeometry(0.18, 8, 6), lumineux({ color: couleur, intensite: 2.4 })); m.visible = false; lampes.push(m); return m; };
  const F = {
    // la basilique : un dome sur un tambour a colonnes, un parvis
    basilique: () => { const g = grp(28, boiteM(60, 1, 50, mats.pierre), cyl(16, 16, 18, mats.blanc, 0, 1), cyl(14, 14, 6, mats.pierre, 0, 19)); const d = new Mesh(new SphereGeometry(14, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.verre); d.position.y = 25; g.add(d, cyl(1.2, 1.2, 8, mats.or, 0, 38, 0, 8)); for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; g.add(cyl(0.8, 0.8, 16, mats.blanc, Math.cos(a) * 21, 1, Math.sin(a) * 21, 8)); } return g; },
    // la grande mosquee en terre : murs epais, tours coniques, pieux de bois qui depassent (toron)
    mosquee: () => { const g = grp(26, boiteM(44, 12, 34, mats.banco)); for (const [x, z] of [[-14, -17], [0, -17], [14, -17]]) { g.add(boiteM(7, 22, 7, mats.banco, x, 0, z)); const c = new Mesh(new ConeGeometry(3.6, 6, 4), mats.banco); c.position.set(x, 25, z); c.rotation.y = Math.PI / 4; g.add(c); for (let k = 0; k < 5; k++) g.add(boiteM(0.3, 0.3, 1.6, mats.bois, x - 3 + k * 1.5, 6 + k * 3, z - 3.8)); } for (let k = 0; k < 20; k++) g.add(boiteM(0.3, 0.3, 1.4, mats.bois, -21 + k * 2.2, 9, -17.6)); return g; },
    // une tour pyramide de verre
    pyramide: () => { const c = new Mesh(new ConeGeometry(22, 70, 4), mats.verre); c.position.y = 35; c.rotation.y = Math.PI / 4; return grp(20, c, cyl(0.5, 0.5, 10, mats.metal, 0, 70, 0, 6)); },
    // un pont suspendu : deux pylones et des cables (pose au bord de l'eau, ses cables partent vers la ville)
    pontSuspendu: () => { const g = grp(0); for (const x of [-9, 9]) { g.add(boiteM(2, 34, 2, mats.rouge, x, 0, -30)); g.add(boiteM(2, 34, 2, mats.rouge, x, 0, 30)); } g.add(boiteM(20, 2, 2, mats.rouge, 0, 32, -30), boiteM(20, 2, 2, mats.rouge, 0, 32, 30)); for (const x of [-9, 9]) for (let k = 0; k < 12; k++) { const z = -30 + k * 5.4; const y = 6 + 26 * ((z / 30) ** 2); g.add(cyl(0.12, 0.12, 34 - y, mats.metal, x, y, z, 4)); } return g; },
    phare: () => { const g = grp(4); for (let k = 0; k < 6; k++) g.add(cyl(3 - k * 0.25, 3 - (k + 1) * 0.25, 4, k % 2 ? mats.rouge : mats.blanc, 0, k * 4)); const l = lampe("#FFF6C8"); l.scale.setScalar(6); l.position.y = 25.5; g.add(cyl(1.6, 1.6, 2, mats.verre, 0, 24), l); return g; },
    eglise: () => { const g = grp(10, boiteM(12, 9, 22, mats.bois), boiteM(5, 18, 5, mats.bois, 0, 0, -11)); const t = new Mesh(new ConeGeometry(4, 9, 4), mats.sombre); t.position.set(0, 22.5, -11); t.rotation.y = Math.PI / 4; const toit = new Mesh(new ConeGeometry(9.5, 6, 4), mats.sombre); toit.position.y = 12; toit.rotation.y = Math.PI / 4; toit.scale.set(1, 1, 1.9); g.add(t, toit); return g; },
    opera: () => { const g = grp(26); const toit = new Mesh(new BoxGeometry(50, 2, 40), mats.blanc); toit.rotation.x = -0.25; toit.position.y = 6; g.add(toit, boiteM(30, 16, 20, mats.verre, 0, 0, -6), boiteM(10, 22, 10, mats.blanc, 8, 0, -8)); return g; },
    forteresse: () => { const g = grp(22, boiteM(40, 8, 40, mats.pierre)); for (const [x, z] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) g.add(cyl(4, 4.5, 14, mats.pierre, x, 0, z), (() => { const c = new Mesh(new ConeGeometry(4.6, 5, 8), mats.sombre); c.position.set(x, 16.5, z); return c; })()); return g; },
    tour: () => { const g = grp(10); for (let k = 0; k < 10; k++) g.add(boiteM(14 - k, 8, 14 - k, mats.vermillon, 0, k * 8)); g.add(cyl(0.6, 0.6, 20, mats.blanc, 0, 80, 0, 6)); return g; },
    pagode: () => { const g = grp(9); for (let k = 0; k < 5; k++) { g.add(boiteM(9 - k * 1.2, 3.6, 9 - k * 1.2, mats.bois, 0, k * 5)); const t = new Mesh(new ConeGeometry(8 - k * 1.1, 1.6, 4), mats.sombre); t.position.y = k * 5 + 4.3; t.rotation.y = Math.PI / 4; g.add(t); } g.add(cyl(0.2, 0.2, 6, mats.or, 0, 25, 0, 6)); return g; },
    chateau: () => { const g = grp(20, boiteM(36, 10, 36, mats.pierre)); for (let k = 0; k < 4; k++) { g.add(boiteM(24 - k * 5, 6, 20 - k * 4, mats.blanc, 0, 10 + k * 7)); const t = new Mesh(new ConeGeometry((24 - k * 5) * 0.8, 3, 4), mats.sombre); t.position.y = 17 + k * 7; t.rotation.y = Math.PI / 4; t.scale.set(1, 1, 0.85); g.add(t); } return g; },
    // le grand carrefour (traversee pietonne en croix et en diagonale, comme a Shibuya) : des bandes blanches a plat sur la chaussee, quatre mats a ecrans ; rien ne bloque la route
    carrefour: () => { const g = grp(0); const bande = (x, z, rot) => { const b = boiteM(0.55, 0.06, 7.2, mats.blanc, x, 0.02, z); b.rotation.y = rot; b.userData.sansOmbre = true; return b; };
      for (let k = -5; k <= 5; k++) { g.add(bande(k * 1.1, 11, 0), bande(k * 1.1, -11, 0), bande(11, k * 1.1, Math.PI / 2), bande(-11, k * 1.1, Math.PI / 2)); }
      for (let k = -4; k <= 4; k++) { const x = k * 1.2; const d1 = bande(x * 0.75, x * 0.75, Math.PI / 4); d1.scale.z = 1.25; const d2 = bande(x * 0.75, -x * 0.75, -Math.PI / 4); d2.scale.z = 1.25; g.add(d1, d2); }
      for (const [x, z] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) g.add(cyl(0.25, 0.25, 11, mats.metal, x, 0, z, 8), boiteM(0.4, 3.2, 4.4, mats.sombre, x, 8.6, z)); return g; },
    torii: () => { const g = grp(3); for (let k = 0; k < 6; k++) { const z = k * 6; g.add(cyl(0.4, 0.4, 6, mats.vermillon, -2.5, 0, z, 8), cyl(0.4, 0.4, 6, mats.vermillon, 2.5, 0, z, 8), boiteM(7.5, 0.6, 0.8, mats.vermillon, 0, 6, z), boiteM(6, 0.4, 0.5, mats.vermillon, 0, 4.8, z)); } return g; },
    lettres: () => { const g = grp(4); for (let k = 0; k < 6; k++) g.add(boiteM(8, 14, 1, mats.blanc, -26 + k * 10.4, 0, 0)); return g; },
    grandeRoue: () => { const g = grp(10); const roue = new Mesh(new TorusGeometry(18, 0.6, 8, 40), mats.metal); roue.position.y = 21; g.add(roue, boiteM(1, 21, 1, mats.metal, -4, 0, 0), boiteM(1, 21, 1, mats.metal, 4, 0, 0)); for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; const l = lampe(k % 2 ? "#FF6FB5" : "#6FD3FF"); l.position.set(Math.cos(a) * 18, 21 + Math.sin(a) * 18, 0); g.add(l); } return g; },
    gratteCiel: () => grp(16, boiteM(24, 150, 24, mats.verre), boiteM(16, 20, 16, mats.metal, 0, 150), cyl(0.5, 0.5, 20, mats.metal, 0, 170, 0, 6)),
    stade: () => { const g = grp(55); const pel = new Mesh(new PlaneGeometry(68, 105), M("#3E8E3A", { roughness: 0.95 })); pel.rotation.x = -Math.PI / 2; pel.position.y = 0.4; g.add(pel); for (const [x, z, l, p] of [[-46, 0, 14, 120], [46, 0, 14, 120], [0, -64, 100, 14], [0, 64, 100, 14]]) g.add(boiteM(l, 16, p, mats.pierre, x, 0, z)); return g; },
    marche: () => { const g = grp(30); g.add(cyl(30, 30, 1, mats.pierre, 0, 0)); const toit = new Mesh(new ConeGeometry(32, 9, 12, 1, true), mats.toleRouge); toit.position.y = 12; g.add(toit); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.add(cyl(0.4, 0.4, 7.5, mats.bois, Math.cos(a) * 28, 0, Math.sin(a) * 28, 6)); } for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; g.add(boiteM(3, 1, 2, M(["#E53935", "#FDD835", "#43A047", "#1E88E5"][k % 4]), Math.cos(a) * 18, 0, Math.sin(a) * 18)); } return g; },
    baobab: () => { const g = grp(5); g.add(cyl(3.2, 4.4, 12, M("#8B7D6B", { roughness: 1 }))); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; const b = cyl(0.5, 1.1, 8, M("#8B7D6B", { roughness: 1 }), 0, 0, 0, 6); b.position.set(Math.cos(a) * 3, 12, Math.sin(a) * 3); b.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(b); } return g; },
    saloon: () => { const g = grp(9, boiteM(14, 7, 12, mats.bois), boiteM(14, 3, 1, mats.bois, 0, 7, -6)); g.add(boiteM(14, 0.3, 4, mats.bois, 0, 3.6, -8)); return g; },
    hopital: () => grp(16, boiteM(30, 14, 20, mats.blanc), boiteM(6, 1.2, 1, mats.rouge, 0, 14.2, -10.2), boiteM(1.2, 6, 1, mats.rouge, 0, 11.6, -10.2)),
    banque: () => { const g = grp(14, boiteM(26, 2, 18, mats.pierre), boiteM(24, 12, 14, mats.pierre, 0, 2)); for (let k = 0; k < 6; k++) g.add(cyl(0.7, 0.7, 10, mats.blanc, -10 + k * 4, 2, -8.5, 10)); const fr = new Mesh(new ConeGeometry(16, 4, 3), mats.pierre); fr.rotation.set(0, Math.PI / 2, Math.PI / 2); fr.scale.set(0.3, 1, 1); fr.position.set(0, 16, -8); g.add(fr); return g; },
    commissariat: () => grp(10, boiteM(18, 8, 12, M("#5B6E8A")), boiteM(6, 1.5, 0.4, lumineux({ color: "#3F7BFF", intensite: 1.4 }), 0, 6, -6.2)),
    boutique: (couleur) => grp(7, boiteM(12, 5, 9, M(couleur || "#E8D9B5")), boiteM(12, 1.2, 0.4, lumineux({ color: "#FFD36A", intensite: 1.3 }), 0, 3.8, -4.7), boiteM(12, 0.2, 2.5, mats.toleRouge, 0, 3, -5.8)),
    gare: () => grp(18, boiteM(36, 9, 14, mats.brique), boiteM(36, 0.5, 8, mats.metal, 0, 6, -10), boiteM(4, 14, 4, mats.brique, 14, 0, 0)),
    tribune: () => { const g = grp(18); for (let k = 0; k < 6; k++) g.add(boiteM(50, 1, 2, mats.pierre, 0, k * 1, k * 1.8)); g.add(boiteM(52, 0.4, 14, mats.toleRouge, 0, 9, 5)); for (const x of [-24, 0, 24]) g.add(cyl(0.25, 0.25, 9, mats.metal, x, 0, -0.5, 6)); return g; },
    statue: () => grp(3, cyl(2, 2.4, 2, mats.pierre), cyl(0.6, 0.8, 5, mats.or, 0, 2, 0, 8)),
    grue: () => grp(4, boiteM(1.2, 30, 1.2, M("#E0A526"), 0, 0), boiteM(30, 1, 1, M("#E0A526"), 10, 30)),
  };
  // un maquis : toit de paille (ou de tole), poteaux, tables et tabourets, guirlande d'ampoules
  const maquis = (ton) => {
    const g = new Group(); const toitMat = ton === "neige" ? mats.bois : ton === "aride" ? mats.toleRouge : mats.paille;
    const t = new Mesh(new ConeGeometry(6.5, 2.4, 8), toitMat); t.position.y = 4.2; g.add(t);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.add(cyl(0.12, 0.12, 3.2, mats.bois, Math.cos(a) * 5, 0, Math.sin(a) * 5, 6)); const l = lampe(); l.position.set(Math.cos(a + 0.5) * 5.6, 3, Math.sin(a + 0.5) * 5.6); g.add(l); }
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; const x = Math.cos(a) * 2.8; const z = Math.sin(a) * 2.8; g.add(cyl(0.6, 0.6, 0.08, mats.bois, x, 0.75, z, 10), cyl(0.06, 0.06, 0.75, mats.bois, x, 0, z, 4)); for (const d of [-1, 1]) g.add(cyl(0.22, 0.22, 0.45, M("#D84315"), x + d, 0, z, 8)); }
    g.add(boiteM(2.5, 1.1, 0.8, mats.bois, 0, 0, -4.4));
    return g;
  };
  const station = () => { const g = new Group(); g.add(boiteM(16, 0.6, 9, M("#E8E8E8"), 0, 5.2), boiteM(16, 0.5, 0.2, lumineux({ color: "#E53935", intensite: 1.3 }), 0, 5.1, -4.6)); for (const x of [-6, 6]) for (const z of [-3, 3]) g.add(cyl(0.2, 0.2, 5.2, mats.metal, x, 0, z, 6)); for (const x of [-3, 3]) g.add(boiteM(0.8, 1.6, 0.6, M("#E53935"), x, 0, 0)); g.add(boiteM(8, 3.5, 6, mats.blanc, 0, 0, 9)); return g; };
  const aerogare = () => grp(30, boiteM(70, 10, 26, mats.verre), boiteM(74, 1, 30, mats.blanc, 0, 10), cyl(3, 3, 26, mats.blanc, 40, 0, 0), cyl(5, 4, 4, mats.verre, 40, 26, 0));
  const coffre = () => { const g = new Group(); g.add(boiteM(1, 0.6, 0.7, M("#6D4C2F")), boiteM(1.05, 0.12, 0.75, mats.or, 0, 0.55, 0)); g.userData.rayon = 0.8; return g; };
  // ---- les grands lieux de sport et de service poses sur un terrain libre (stade, basket, tennis, piscine, palais, stand de tir, prison) ----
  const plan = (l, d, mat, y = 0.12) => { const m = new Mesh(new PlaneGeometry(l, d), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.userData.sansOmbre = true; return m; };
  const terrainTex = (kind) => {
    const dims = { foot: [525, 340], basket: [560, 300], tennis: [476, 220], piscine: [500, 210] }[kind];
    return toile(dims[0], dims[1], (g, l, h) => {
      const ligne = (c = "#FFFFFF", w = 4) => { g.strokeStyle = c; g.lineWidth = w; };
      if (kind === "foot") { for (let k = 0; k < 14; k++) { g.fillStyle = k % 2 ? "#3F8F3C" : "#4A9E45"; g.fillRect((k * l) / 14, 0, l / 14 + 1, h); } ligne(); g.strokeRect(8, 8, l - 16, h - 16); g.beginPath(); g.moveTo(l / 2, 8); g.lineTo(l / 2, h - 8); g.stroke(); g.beginPath(); g.arc(l / 2, h / 2, 46, 0, 7); g.stroke(); g.strokeRect(8, h / 2 - 82, 80, 164); g.strokeRect(l - 88, h / 2 - 82, 80, 164); g.strokeRect(8, h / 2 - 36, 28, 72); g.strokeRect(l - 36, h / 2 - 36, 28, 72); }
      else if (kind === "basket") { g.fillStyle = "#2F6FB5"; g.fillRect(0, 0, l, h); g.fillStyle = "#D9822B"; g.fillRect(12, 40, 100, h - 80); g.fillRect(l - 112, 40, 100, h - 80); ligne(); g.strokeRect(12, 12, l - 24, h - 24); g.beginPath(); g.moveTo(l / 2, 12); g.lineTo(l / 2, h - 12); g.stroke(); g.beginPath(); g.arc(l / 2, h / 2, 40, 0, 7); g.stroke(); g.beginPath(); g.arc(112, h / 2, 40, -Math.PI / 2, Math.PI / 2); g.stroke(); g.beginPath(); g.arc(l - 112, h / 2, 40, Math.PI / 2, -Math.PI / 2); g.stroke(); g.beginPath(); g.arc(34, h / 2, 100, -1.15, 1.15); g.stroke(); g.beginPath(); g.arc(l - 34, h / 2, 100, Math.PI - 1.15, Math.PI + 1.15); g.stroke(); }
      else if (kind === "tennis") { g.fillStyle = "#3A7D5C"; g.fillRect(0, 0, l, h); g.fillStyle = "#2E6A4E"; g.fillRect(36, 20, l - 72, h - 40); ligne(); g.strokeRect(36, 20, l - 72, h - 40); g.strokeRect(36, 44, l - 72, h - 88); g.beginPath(); g.moveTo(l / 2, 20); g.lineTo(l / 2, h - 20); g.stroke(); g.beginPath(); g.moveTo(l * 0.28, 44); g.lineTo(l * 0.28, h - 44); g.moveTo(l * 0.72, 44); g.lineTo(l * 0.72, h - 44); g.moveTo(l * 0.28, h / 2); g.lineTo(l * 0.72, h / 2); g.stroke(); }
      else { g.fillStyle = "#2BA3D6"; g.fillRect(0, 0, l, h); for (let k = 1; k < 8; k++) { const y = (k * h) / 8; g.fillStyle = k % 2 ? "#E8452C" : "#FFFFFF"; for (let x = 0; x < l; x += 12) g.fillRect(x, y - 2, 7, 4); g.fillStyle = "rgba(10,40,90,0.55)"; g.fillRect(0, y - 1, l, 2); } g.fillStyle = "#0B2A55"; for (let k = 0; k < 8; k++) g.fillRect(0, (k * h) / 8 + h / 16 - 2, 26, 4); }
    });
  };
  const annexe = (l) => {
    const { w, d } = l; const g = new Group(); const solides = [];
    const dalle = boiteM(w, 1.2, d, M("#9A978F", { roughness: 0.95 }), 0, -1.1); g.add(dalle);
    const pole = (x, z, hh, mat) => g.add(cyl(0.18, 0.2, hh, mat || mats.metal, x, 0, z, 6));
    const projo = (x, z, hh) => { pole(x, z, hh); const lp = lampe("#FFF2D0"); lp.scale.setScalar(5); lp.position.set(x, hh + 0.4, z); g.add(lp); };
    const solide = (cx, cz, ww, dd) => solides.push({ cx: l.x + cx, cz: l.z + cz, w: ww, d: dd });
    if (l.type === "stade") {
      g.add(plan(105, 68, matiere(moteur, { map: terrainTex("foot"), roughness: 0.95 }), 0.14));
      for (const [x, z, ww, dd, hh] of [[0, -43, 112, 12, 10], [0, 43, 112, 12, 10], [-60, 0, 10, 84, 8], [60, 0, 10, 84, 8]]) { g.add(boiteM(ww, hh, dd, mats.pierre, x, 0, z)); solide(x, z, ww, dd); }
      for (const z of [-43, 43]) g.add(boiteM(114, 0.5, 13, mats.toleRouge, 0, 11, z));
      for (const sx of [-1, 1]) { const but = new Group(); but.add(boiteM(0.2, 2.44, 0.2, mats.blanc, 0, 0, -3.66), boiteM(0.2, 2.44, 0.2, mats.blanc, 0, 0, 3.66), boiteM(0.2, 0.2, 7.4, mats.blanc, 0, 2.4, 0)); but.position.x = sx * 52.5; g.add(but); }
      for (const [x, z] of [[-62, -46], [62, -46], [-62, 46], [62, 46]]) projo(x, z, 26);
    } else if (l.type === "basket") {
      g.add(plan(28, 15, matiere(moteur, { map: terrainTex("basket"), roughness: 0.8 }), 0.14));
      for (const sx of [-1, 1]) { pole(sx * 14.6, 0, 4, mats.metal); g.add(boiteM(0.1, 1.05, 1.8, mats.blanc, sx * 14.2, 2.9, 0)); const an = new Mesh(new TorusGeometry(0.23, 0.02, 6, 14), mats.vermillon); an.rotation.x = Math.PI / 2; an.position.set(sx * 13.7, 3.05, 0); g.add(an); }
      for (const sz of [-1, 1]) g.add(boiteM(8, 0.5, 0.5, mats.bois, 0, 0, sz * 8.6));
      projo(-17, -11, 9); projo(17, 11, 9);
    } else if (l.type === "tennis") {
      g.add(plan(23.8, 11, matiere(moteur, { map: terrainTex("tennis"), roughness: 0.85 }), 0.14));
      g.add(boiteM(0.05, 0.9, 11.4, M("#F2F2F2"), 0, 0, 0)); for (const sz of [-1, 1]) g.add(cyl(0.05, 0.05, 1.1, mats.metal, 0, 0, sz * 5.8, 5));
      for (const [x, z, ww, dd] of [[0, -9, 34, 0.15], [0, 9, 34, 0.15], [-17, 0, 0.15, 18], [17, 0, 0.15, 18]]) g.add(boiteM(ww, 3.2, dd, M("#2E2E34", { transparent: true, opacity: 0.25 }), x, 0, z));
      projo(-15, -8, 9); projo(15, 8, 9);
    } else if (l.type === "piscine") {
      g.add(plan(l.w - 2, l.d - 2, M("#E9E6DE", { roughness: 0.9 }), 0.1));
      g.add(boiteM(52, 0.5, 23, mats.blanc, 0, 0, 0)); const eau = plan(50, 21, matiere(moteur, { map: terrainTex("piscine"), roughness: 0.15, metalness: 0.1 }), 0.46); g.add(eau);
      for (let k = 0; k < 8; k++) g.add(boiteM(0.9, 0.7, 0.9, mats.metal, -25.8, 0.4, -9.2 + k * 2.6));
      g.add(boiteM(24, 7, 9, mats.blanc, -5, 0, 20)); solide(-5, 20 - 0, 24, 9);
      g.add(boiteM(5, 10, 5, mats.blanc, 28, 0, 6)); g.add(boiteM(6, 0.4, 3, mats.metal, 28, 10, 3)); solide(28, 6, 5, 5);
      for (const x of [-28, 28]) projo(x, -16, 12);
    } else if (l.type === "palais") {
      g.add(boiteM(58, 12, 40, mats.pierre, 0, 0, 0)); g.add(cyl(26, 28, 3, mats.blanc, 0, 12, 0, 24).clone()); solide(0, 0, 58, 40);
      g.add(boiteM(60, 0.8, 42, mats.toleRouge, 0, 12, 0)); const bande = new Mesh(new PlaneGeometry(40, 1.2), lumineux({ color: "#FFD36A", intensite: 1.3 })); bande.position.set(0, 9, 20.1); g.add(bande);
    } else if (l.type === "tir") {
      g.add(boiteM(36, 6, 12, M("#6C7A5C"), -8, 0, -9)); solide(-8, -9, 36, 12); g.add(boiteM(36, 0.4, 5, mats.sombre, -8, 6, -2));
      g.add(boiteM(44, 3.5, 3, M("#4E5A44"), 0, 0, 14)); for (let k = 0; k < 8; k++) { g.add(boiteM(0.2, 1.6, 0.2, mats.bois, -17.5 + k * 5, 0, 1)); const c = cyl(0.5, 0.5, 0.06, k % 2 ? mats.rouge : mats.blanc, -17.5 + k * 5, 1.6, 0.8, 14); c.rotation.x = Math.PI / 2; g.add(c); }
      projo(12, -12, 8);
    } else if (l.type === "prison") {
      const mur = M("#8A867E"); for (const [x, z, ww, dd] of [[0, -17.4, 46, 1.2], [0, 17.4, 46, 1.2], [-22.4, 0, 1.2, 36], [22.4, 0, 1.2, 36]]) { g.add(boiteM(ww, 7, dd, mur, x, 0, z)); solide(x, z, ww, dd); }
      for (const [x, z] of [[-22, -17], [22, -17], [-22, 17], [22, 17]]) { g.add(cyl(2.6, 2.8, 11, mur, x, 0, z, 10)); const t = new Mesh(new ConeGeometry(3, 2.4, 10), mats.sombre); t.position.set(x, 12.2, z); g.add(t); }
      g.add(boiteM(24, 8, 14, M("#9B978E"), 0, 0, -2)); solide(0, -2, 24, 14); g.add(boiteM(5, 4.5, 0.4, mats.sombre, 0, 0, 18.1));
      const lp = lampe("#FFE08A"); lp.scale.setScalar(5); lp.position.set(0, 7.5, 18.5); g.add(lp);
    }
    // l'enseigne sur deux mats, face au sud
    const tex = enseigneTexture(l.emoji, l.nom, l.type); const pan = new Mesh(new PlaneGeometry(12, 2.4), lumineux({ map: tex, side: DoubleSide, intensite: 1.05 })); pan.position.set(0, 9, d / 2 + 2); pan.userData.sansOmbre = true; g.add(pan);
    for (const sx of [-5.5, 5.5]) g.add(cyl(0.15, 0.15, 9, mats.metal, sx, 0, d / 2 + 2, 6));
    g.userData.solides = solides; return g;
  };

  // le choix d'un modele d'apres le nom du monument (les mots-cles suffisent : chaque pays nomme ses monuments a sa facon)
  const choisir = (mo) => {
    const n = mo.nom.toLowerCase();
    if (/basilique/.test(n)) return F.basilique; if (/mosquée|mosquee/.test(n)) return F.mosquee; if (/pyramide/.test(n)) return F.pyramide;
    if (/pont suspendu/.test(n)) return F.pontSuspendu; if (/phare/.test(n)) return F.phare; if (/église|eglise|chapelle|mission/.test(n)) return F.eglise;
    if (/opéra|opera|théâtre|theatre/.test(n)) return F.opera; if (/forteresse|fort\b/.test(n)) return F.forteresse; if (/tour rouge|tour du ciel/.test(n)) return n.includes("rouge") ? F.tour : F.gratteCiel;
    if (/pagode/.test(n)) return F.pagode; if (/château|chateau/.test(n)) return F.chateau; if (/portiques|torii/.test(n)) return F.torii; if (/lettres/.test(n)) return F.lettres;
    if (/carrefour/.test(n)) return F.carrefour; if (/grande roue/.test(n)) return F.grandeRoue; if (/tour downtown|gratte/.test(n)) return F.gratteCiel; if (/stade/.test(n)) return F.stade; if (/marché|marche|halles/.test(n)) return F.marche;
    if (/baobab/.test(n)) return F.baobab; if (/saloon/.test(n)) return F.saloon; if (/hôpital|hopital|chu|dispensaire|secours/.test(n)) return F.hopital;
    if (/banque|bourse|palais|hôtel de ville|hotel de ville|justice|biblioth/.test(n)) return F.banque; if (/commissariat|shérif|sherif/.test(n)) return F.commissariat;
    if (/gare|terminal|aérogare|aerogare/.test(n)) return F.gare; if (/statue/.test(n)) return F.statue;
    if (/bijou|joaill|horlog|perles|atelier|orfèvre|or d|galerie|centre commercial|concession|forge/.test(n)) return () => F.boutique(/bijou|joaill|perles|or d|atelier/.test(n) ? "#E9D7A8" : "#D8CFC0");
    return () => F.boutique();
  };
  return { choisir, maquis, station, aerogare, coffre, tribune: F.tribune, lampes, annexe };
}
