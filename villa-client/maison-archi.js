// Les maisons toutes pretes (achetees) en ARCHITECTURE REELLE : on garde la grille de blocs pour les collisions, mais on
// dessine par-dessus de vraies choses : fenetres a cadre et appui, encadrements de portes, soubassement, corniche et
// debord de toit (toit a deux pans en tole pour les petites maisons), couronnement des murs, murs interieurs enduits,
// plinthes, sols (parquet, carrelage, marbre), plafonds, piscine a margelle et eau en retrait, lampes suspendues,
// meubles detailles. Rien a telecharger : les textures sont dessinees dans des canvas, comme le reste de la ville.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, Mesh, RepeatWrapping, SRGBColorSpace,
  BoxGeometry, CylinderGeometry, SphereGeometry, ConeGeometry,
} from "three";
import * as Vie from "../lib/jeux/vie.js";
import { construireMaisonReelle, enregistrerLumineux, lireMoteur, materiauBloc } from "./maison-reel.js";
import { matiere } from "./graphisme.js";
import { cuisiniere3D, frigo3D } from "./maison-cuisine.js";

const VERRE = 6; const TOLE = 7; const LAMPE = 15; const EAU = 19;
const SANS = new Set([VERRE, LAMPE, EAU]);                      // dessines ici, pas par le rendu par blocs

// ---------------------------------------------------------------- les textures (1 repetition = `taille` metres)
const tirage = (graine) => {
  let s = graine >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
function toile(dessin, l = 256, hh = 256) {
  const c = document.createElement("canvas");
  c.width = l; c.height = hh;
  dessin(c.getContext("2d"), l, hh, tirage(l * 31 + hh));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4;
  return t;
}
const grain = (g, l, hh, n, r, a) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * a})` : `rgba(0,0,0,${r() * a})`; g.fillRect(r() * l, r() * hh, 1 + r() * 2, 1 + r() * 2); } };

const TEX = {
  parquet: [(g, l, hh, r) => {                                      // lames de chene, 1 m x 1 m = 8 lames
    g.fillStyle = "#B98B58"; g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 8; i++) {
      const y = (i * hh) / 8; const t = 150 + r() * 40;
      g.fillStyle = `rgb(${t + 25},${t - 12},${t - 70})`; g.fillRect(0, y, l, hh / 8 - 1.5);
      for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(90,55,25,${0.08 + r() * 0.12})`; g.beginPath(); g.moveTo(r() * l, y + r() * 30); g.lineTo(r() * l, y + r() * 30); g.stroke(); }
      const j = r() * l; g.fillStyle = "rgba(60,35,15,.5)"; g.fillRect(j, y, 1.5, hh / 8);
    }
    grain(g, l, hh, 3000, r, 0.05);
  }, 1],
  carreau: [(g, l, hh, r) => {                                      // grands carreaux de 50 cm, joints fins
    g.fillStyle = "#E9ECEE"; g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const t = 236 + r() * 10; g.fillStyle = `rgb(${t},${t + 2},${t + 4})`; g.fillRect(i * l / 2 + 2, j * hh / 2 + 2, l / 2 - 4, hh / 2 - 4); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(i * l / 2 + 8, j * hh / 2 + 8, l / 2 - 40, 4); }
  }, 1],
  marbre: [(g, l, hh, r) => {
    g.fillStyle = "#F4F1EB"; g.fillRect(0, 0, l, hh);
    for (let k = 0; k < 7; k++) { g.strokeStyle = `rgba(120,120,130,${0.12 + r() * 0.2})`; g.lineWidth = 1 + r() * 1.5; g.beginPath(); let x = r() * l; let y = 0; g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (r() - 0.5) * 60; y += hh / 8; g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = "rgba(150,140,120,.5)"; g.lineWidth = 2; g.strokeRect(0, 0, l, hh);
    grain(g, l, hh, 2500, r, 0.04);
  }, 1],
  enduit: [(g, l, hh, r) => { g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, l, hh); grain(g, l, hh, 9000, r, 0.05); }, 2],
  bois: [(g, l, hh, r) => {
    g.fillStyle = "#8A5A33"; g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "255,220,170" : "40,20,5"},${0.08 + r() * 0.12})`; g.fillRect(0, i * hh / 6, l, hh / 6 - 2); g.fillStyle = "rgba(30,15,5,.55)"; g.fillRect(0, i * hh / 6 - 1, l, 2); }
    for (let k = 0; k < 40; k++) { g.strokeStyle = "rgba(50,25,8,.18)"; g.beginPath(); const y = r() * hh; g.moveTo(0, y); g.bezierCurveTo(l * 0.3, y + r() * 6 - 3, l * 0.6, y + r() * 6 - 3, l, y); g.stroke(); }
  }, 1],
  tole: [(g, l, hh) => {                                            // tole ondulee (les ondes vont dans le sens de la pente = v)
    for (let i = 0; i < 8; i++) { const d = g.createLinearGradient(i * l / 8, 0, (i + 1) * l / 8, 0); d.addColorStop(0, "#5E6870"); d.addColorStop(0.5, "#B5BEC6"); d.addColorStop(1, "#5E6870"); g.fillStyle = d; g.fillRect(i * l / 8, 0, l / 8 + 1, hh); }
  }, 1],
  metal: [(g, l, hh, r) => { g.fillStyle = "#C9CED3"; g.fillRect(0, 0, l, hh); grain(g, l, hh, 800, r, 0.08); }, 1],
  bleu: [(g, l, hh) => {                                            // mosaique de piscine
    g.fillStyle = "#2F9DC4"; g.fillRect(0, 0, l, hh); g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 2;
    for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * l / 8, 0); g.lineTo(i * l / 8, hh); g.moveTo(0, i * hh / 8); g.lineTo(l, i * hh / 8); g.stroke(); }
  }, 1],
  eau: [(g, l, hh, r) => {
    g.fillStyle = "#3CB6DD"; g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(255,255,255,${0.18 + r() * 0.22})`; g.lineWidth = 2; const y = (i + r() * 0.7) * hh / 9; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(l * 0.3, y - 12, l * 0.6, y + 12, l, y); g.stroke(); }
  }, 2],
};
const mats = new Map();
function mat(nom, couleur = "#FFFFFF", o = {}) {
  const cle = `${nom}|${couleur}|${JSON.stringify(o)}`;
  if (mats.has(cle)) return mats.get(cle);
  const t = TEX[nom];
  const m = matiere(lireMoteur(), { color: new Color(couleur), roughness: 0.7, ...(t ? { map: toile(t[0]) } : {}), ...o });
  m.name = `${nom}${couleur}`;
  if (t) m.userData.taille = t[1];
  mats.set(cle, m);
  return m;
}

// ---------------------------------------------------------------- un lot de faces fusionnees par materiau
class Lot {
  constructor() { this.par = new Map(); }
  // un quad (4 coins dans le sens trigo vu de l'exterieur) ; u le long de p0->p1, v le long de p0->p3 (en metres / taille)
  quad(m, p0, p1, p2, p3) {
    if (!this.par.has(m)) this.par.set(m, { p: [], n: [], uv: [], c: [], i: [] });
    const s = this.par.get(m);
    const e1 = p1.map((q, k) => q - p0[k]); const e2 = p3.map((q, k) => q - p0[k]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const ln = Math.hypot(...n) || 1;
    const lu = Math.hypot(...e1) / (m.userData.taille || 1); const lv = Math.hypot(...e2) / (m.userData.taille || 1);
    const k0 = s.p.length / 3;
    [p0, p1, p2, p3].forEach((q, k) => { s.p.push(...q); s.n.push(n[0] / ln, n[1] / ln, n[2] / ln); s.uv.push(k === 1 || k === 2 ? lu : 0, k >= 2 ? lv : 0); s.c.push(1, 1, 1); });
    s.i.push(k0, k0 + 1, k0 + 2, k0, k0 + 2, k0 + 3);
  }
  // une boite pleine (x0..x1, y0..y1, z0..z1)
  boite(m, x0, y0, z0, x1, y1, z1) {
    this.quad(m, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    this.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    this.quad(m, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    this.quad(m, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  }
  groupe() {
    const g = new Group();
    for (const [m, s] of this.par) {
      const geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(new Float32Array(s.p), 3));
      geo.setAttribute("normal", new BufferAttribute(new Float32Array(s.n), 3));
      geo.setAttribute("uv", new BufferAttribute(new Float32Array(s.uv), 2));
      geo.setAttribute("color", new BufferAttribute(new Float32Array(s.c), 3));
      geo.setIndex(s.i);
      geo.computeBoundingSphere();
      const mesh = new Mesh(geo, m);
      mesh.castShadow = !m.transparent; mesh.receiveShadow = true;
      g.add(mesh);
    }
    return g;
  }
}

// ---------------------------------------------------------------- les styles (une palette par modele)
const STYLES = {
  case: { enduit: "#E9C79A", plinthe: "#8A6A4A", sol: "parquet", plafond: "#F3EBDD", mur: "#F0DDBB", toit: "tole" },
  palmier: { enduit: "#F4F1EA", plinthe: "#7C7F83", sol: "parquet", plafond: "#FFFFFF", mur: "#F7F4EE", toit: "plat" },
  duplex: { enduit: "#E3E6EA", plinthe: "#565B61", sol: "carreau", plafond: "#FFFFFF", mur: "#EEF0F2", toit: "plat" },
  oasis: { enduit: "#F1E3C8", plinthe: "#9A7B55", sol: "parquet", plafond: "#FFFDF8", mur: "#F6EBD6", toit: "plat" },
  prestige: { enduit: "#F6F1E6", plinthe: "#B79B55", sol: "marbre", plafond: "#FFFDF6", mur: "#F8F2E4", toit: "plat" },
};

// ---------------------------------------------------------------- la maison
// `plan` : { murs, dalles } (voir maisons_pretes.js). Les murs sont dessines FINS (30 cm, 16 cm pour une cloison) au milieu de
// leur case ; les collisions gardent la grille de 1 m. Les dalles (toit, etage) ont 28 cm d'epaisseur, face haute a la
// hauteur du bloc : on marche dessus comme avant.
export function construireMaisonArchi(blocs, ox, oy, oz, meubleOriginal, N, HMAX, modele = "palmier", plan = { murs: new Set(), dalles: new Set() }) {
  const st = STYLES[modele] || STYLES.palmier;
  const g = new Group();
  const cle = (x, y, z) => `${x},${y},${z}`;
  const typ = (x, y, z) => blocs.get(cle(x, y, z)) || 0;
  const mur = (x, y, z) => plan.murs.has(cle(x, y, z));
  const dalle = (x, y, z) => plan.dalles.has(cle(x, y, z));
  const verre = (x, y, z) => typ(x, y, z) === VERRE;
  const eau = (x, y, z) => typ(x, y, z) === EAU;
  const plein = (x, y, z) => { const t = typ(x, y, z); return Boolean(t && Vie.BLOCS[t] && !Vie.BLOCS[t].verre && !Vie.MEUBLES[t] && t !== LAMPE); };
  g.add(construireMaisonReelle(blocs, ox, oy, oz, (t) => meubleReel(t, meubleOriginal), N, HMAX, (x, y, z, t) => SANS.has(t) || mur(x, y, z) || dalle(x, y, z)));
  const L = new Lot();
  const X = (x) => ox + x; const Y = (y) => oy + y; const Z = (z) => oz + z;
  const cadre = mat("metal", "#F4F6F7", { roughness: 0.45, metalness: 0.2 });
  const vitre = mat(null, "#BFE3F0", { transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.1, side: DoubleSide, depthWrite: false });
  const plinthe = mat("enduit", st.plinthe, { roughness: 0.95 });
  const beton = mat("enduit", "#D9D6CF", { roughness: 0.9 });
  const blanc = mat("enduit", "#FAFAF7", { roughness: 0.8 });
  const enduitMur = mat("enduit", st.mur, { roughness: 0.92 });
  const plafond = mat("enduit", st.plafond, { roughness: 0.95 });
  const boisPorte = mat("bois", "#6A4426", { roughness: 0.6 });

  // un trou de porte : case vide entre deux murs, surmontee d'un linteau dans les 4 m
  const porte = (x, y, z) => {
    if (typ(x, y, z) || (!mur(x - 1, y, z) || !mur(x + 1, y, z)) && (!mur(x, y, z - 1) || !mur(x, y, z + 1))) return false;
    for (let h = 1; h <= 4; h++) { if (mur(x, y + h, z) || dalle(x, y + h, z)) return true; if (typ(x, y + h, z)) return false; }
    return false;
  };
  const filant = (x, y, z) => mur(x, y, z) || verre(x, y, z) || porte(x, y, z);              // un mur se prolonge dedans (ou vers une porte)

  const bornes = { x0: 99, x1: -1, z0: 99, z1: -1, y1: 0 };
  for (const k of plan.murs) { const [x, y, z] = k.split(",").map(Number); bornes.x0 = Math.min(bornes.x0, x); bornes.x1 = Math.max(bornes.x1, x); bornes.z0 = Math.min(bornes.z0, z); bornes.z1 = Math.max(bornes.z1, z); bornes.y1 = Math.max(bornes.y1, y); }
  for (const k of plan.dalles) { const [, y] = k.split(",").map(Number); bornes.y1 = Math.max(bornes.y1, y); }
  const HM = bornes.y1 + 2;

  // ---- les cases interieures : vides, sous un plafond plein dans les 4 m, sur du sol, et pas ouvertes sur le jardin
  const dedans = new Set();
  for (let x = bornes.x0; x <= bornes.x1; x++) for (let z = bornes.z0; z <= bornes.z1; z++) for (let y = 0; y < HM; y++) {
    if (plein(x, y, z) || verre(x, y, z) || eau(x, y, z)) continue;
    let h = 0; while (y + h < HM && !plein(x, y + h, z) && h < 5) h++;
    if (h >= 5 || !plein(x, y + h, z)) continue;
    let b = y; while (b > 0 && !plein(x, b - 1, z) && y - b < 5) b--;
    if (!(b === 0 || plein(x, b - 1, z))) continue;
    dedans.add(cle(x, y, z));
  }
  const estDedans = (x, y, z) => dedans.has(cle(x, y, z));

  // ---- les murs, fins
  const matMur = (t) => materiauBloc(t);
  const epMur = (x, y, z) => ((estDedans(x, y, z - 1) && estDedans(x, y, z + 1)) || (estDedans(x - 1, y, z) && estDedans(x + 1, y, z)) ? 0.16 : 0.3);
  const facesBoite = (x0, y0, z0, x1, y1, z1, f) => {                       // f : { px, nx, py, ny, pz, nz } (un materiau ou null)
    if (f.px) L.quad(f.px, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (f.nx) L.quad(f.nx, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (f.py) L.quad(f.py, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (f.ny) L.quad(f.ny, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    if (f.pz) L.quad(f.pz, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    if (f.nz) L.quad(f.nz, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  };
  for (const k of plan.murs) {
    const [x, y, z] = k.split(",").map(Number);
    const t = typ(x, y, z);
    const mm = matMur(t);
    const e = epMur(x, y, z) / 2;
    const ext = dalle(x, y + 1, z) && !(typ(x, y + 1, z) === TOLE && st.toit === "tole") ? 0.72 : 0;       // le mur monte jusqu'a la sous-face de la dalle
    const yh = Y(y) + 1 + ext;
    const sx = filant(x - 1, y, z) || filant(x + 1, y, z);
    const sz = filant(x, y, z - 1) || filant(x, y, z + 1);
    const haut = !mur(x, y + 1, z) ? mm : null;
    const bas = !mur(x, y - 1, z) && y > 0 ? mm : null;
    const lat = (vx, vz) => (estDedans(vx, y, vz) ? enduitMur : mm);          // la face tournee vers une piece est enduite
    if (sx) {
      const x0 = filant(x - 1, y, z) ? X(x) : X(x) + 0.5 - e;
      const x1 = filant(x + 1, y, z) ? X(x) + 1 : X(x) + 0.5 + e;
      facesBoite(x0, Y(y), Z(z) + 0.5 - e, x1, yh, Z(z) + 0.5 + e, { nz: lat(x, z - 1), pz: lat(x, z + 1), py: haut, ny: bas, nx: filant(x - 1, y, z) ? null : mm, px: filant(x + 1, y, z) ? null : mm });
    }
    if (sz) {
      const z0 = filant(x, y, z - 1) ? Z(z) : Z(z) + 0.5 - e; const z1 = filant(x, y, z + 1) ? Z(z) + 1 : Z(z) + 0.5 + e;
      facesBoite(X(x) + 0.5 - e, Y(y), z0, X(x) + 0.5 + e, yh, z1, { nx: lat(x - 1, z), px: lat(x + 1, z), py: haut, ny: bas, nz: filant(x, y, z - 1) ? null : mm, pz: filant(x, y, z + 1) ? null : mm });
    }
    if (!sx && !sz) facesBoite(X(x) + 0.5 - e, Y(y), Z(z) + 0.5 - e, X(x) + 0.5 + e, yh, Z(z) + 0.5 + e, { nx: lat(x - 1, z), px: lat(x + 1, z), nz: lat(x, z - 1), pz: lat(x, z + 1), py: haut, ny: bas });
    // le pied du mur : soubassement a l'exterieur, plinthe blanche a l'interieur ; au sommet d'un acrotere : un chaperon
    const bordX = sx || !sz; const bordZ = sz || !sx;
    const x0 = sx ? (filant(x - 1, y, z) ? X(x) : X(x) + 0.5 - e) : X(x) + 0.5 - e; const x1 = sx ? (filant(x + 1, y, z) ? X(x) + 1 : X(x) + 0.5 + e) : X(x) + 0.5 + e;
    const z0 = sz ? (filant(x, y, z - 1) ? Z(z) : Z(z) + 0.5 - e) : Z(z) + 0.5 - e; const z1 = sz ? (filant(x, y, z + 1) ? Z(z) + 1 : Z(z) + 0.5 + e) : Z(z) + 0.5 + e;
    const bandes = [];
    if (bordX) bandes.push([x0, x1, Z(z) + 0.5 - e, -1, x, z - 1], [x0, x1, Z(z) + 0.5 + e, 1, x, z + 1]);
    if (bordZ) bandes.push([z0, z1, X(x) + 0.5 - e, -2, x - 1, z], [z0, z1, X(x) + 0.5 + e, 2, x + 1, z]);
    const sol = y === 0 || dalle(x, y - 1, z);
    for (const [a0, a1, p, d, vx, vz] of bandes) {
      const dehors = !estDedans(vx, y, vz) && !mur(vx, y, vz) && !verre(vx, y, vz);
      const piece = estDedans(vx, y, vz);
      const hz = Math.abs(d) === 1;
      if (y === 0 && dehors) {
        const s = d > 0 ? 1 : -1;
        if (hz) L.boite(plinthe, a0, Y(0), s > 0 ? p : p - 0.045, a1, Y(0) + 0.34, s > 0 ? p + 0.045 : p);
        else L.boite(plinthe, s > 0 ? p : p - 0.045, Y(0), a0, s > 0 ? p + 0.045 : p, Y(0) + 0.34, a1);
      }
      if (piece && sol) {
        const s = d > 0 ? 1 : -1;
        if (hz) L.boite(blanc, a0, Y(y) + 0.015, s > 0 ? p - 0.025 : p, a1, Y(y) + 0.13, s > 0 ? p : p + 0.025);
        else L.boite(blanc, s > 0 ? p - 0.025 : p, Y(y) + 0.015, a0, s > 0 ? p : p + 0.025, Y(y) + 0.13, a1);
      }
    }
    if (dalle(x, y - 1, z) && !mur(x, y + 1, z) && !dalle(x, y + 1, z)) {
      L.boite(blanc, Math.min(x0, X(x) + 0.5 - e) - 0.035, Y(y) + 1, Math.min(z0, Z(z) + 0.5 - e) - 0.035, Math.max(x1, X(x) + 0.5 + e) + 0.035, Y(y) + 1.05, Math.max(z1, Z(z) + 0.5 + e) + 0.035);
    }
  }

  // ---- les dalles : 28 cm, face haute a la hauteur du bloc ; debord de 35 cm sur les rives ; toit a deux pans (tole) pour les petites maisons
  const gables = new Map();
  for (const k of plan.dalles) {
    const [x, y, z] = k.split(",").map(Number);
    const t = typ(x, y, z);
    if (t === TOLE && st.toit === "tole") { if (!gables.has(y)) gables.set(y, []); gables.get(y).push([x, z]); continue; }
    const ev = 0.35;
    const x0 = dalle(x - 1, y, z) ? X(x) : X(x) - ev; const x1 = dalle(x + 1, y, z) ? X(x) + 1 : X(x) + 1 + ev;
    const z0 = dalle(x, y, z - 1) ? Z(z) : Z(z) - ev; const z1 = dalle(x, y, z + 1) ? Z(z) + 1 : Z(z) + 1 + ev;
    const dessus = t === TOLE ? mat("tole", "#FFFFFF", { roughness: 0.45, metalness: 0.5 }) : t === 8 ? mat("carreau", "#FFFFFF", { roughness: 0.3 }) : t === 17 ? mat("marbre", "#FFFFFF", { roughness: 0.25 }) : t === 4 ? mat("bois", "#C79A63", { roughness: 0.55 }) : materiauBloc(t);
    facesBoite(x0, Y(y) + 0.72, z0, x1, Y(y) + 1, z1, { py: dessus, ny: blanc, px: dalle(x + 1, y, z) ? null : blanc, nx: dalle(x - 1, y, z) ? null : blanc, pz: dalle(x, y, z + 1) ? null : blanc, nz: dalle(x, y, z - 1) ? null : blanc });
  }
  const tole = mat("tole", "#FFFFFF", { roughness: 0.45, metalness: 0.5, side: DoubleSide });
  const pignon = mat("enduit", st.enduit, { roughness: 0.9, side: DoubleSide });
  for (const [y, cs] of gables) {
    const x0 = Math.min(...cs.map((c) => c[0])); const x1 = Math.max(...cs.map((c) => c[0])); const z0 = Math.min(...cs.map((c) => c[1])); const z1 = Math.max(...cs.map((c) => c[1]));
    const a0 = X(x0) - 0.15 - 0.35; const a1 = X(x1) + 1 + 0.35 - 0.15 + 0.15; const b0 = Z(z0) - 0.15 - 0.35 + 0.15; const b1 = Z(z1) + 1 + 0.35;
    const base = Y(y) + 0.02; const long = x1 - x0 >= z1 - z0;
    const lar = (long ? b1 - b0 : a1 - a0) / 2; const mont = Math.min(1.7, lar * 0.55);
    const cx = (a0 + a1) / 2; const cz = (b0 + b1) / 2;
    const ar = 1 - 0.35 / lar;
    if (long) {
      L.quad(tole, [a0, base, b1], [a1, base, b1], [a1, base + mont, cz], [a0, base + mont, cz]);
      L.quad(tole, [a1, base, b0], [a0, base, b0], [a0, base + mont, cz], [a1, base + mont, cz]);
      for (const xx of [X(x0) + 0.35, X(x1) + 0.65]) L.quad(pignon, [xx, base, Z(z0) + 0.35], [xx, base, Z(z1) + 0.65], [xx, base + mont * ar, cz], [xx, base + mont * ar, cz]);
      L.boite(blanc, a0, base - 0.03, b1 - 0.05, a1, base + 0.04, b1); L.boite(blanc, a0, base - 0.03, b0, a1, base + 0.04, b0 + 0.05);
      L.boite(metal(), a0, base + mont - 0.02, cz - 0.1, a1, base + mont + 0.05, cz + 0.1);
    } else {
      L.quad(tole, [a1, base, b0], [a1, base, b1], [cx, base + mont, b1], [cx, base + mont, b0]);
      L.quad(tole, [a0, base, b1], [a0, base, b0], [cx, base + mont, b0], [cx, base + mont, b1]);
      for (const zz of [Z(z0) + 0.35, Z(z1) + 0.65]) L.quad(pignon, [X(x0) + 0.35, base, zz], [X(x1) + 0.65, base, zz], [cx, base + mont * ar, zz], [cx, base + mont * ar, zz]);
      L.boite(metal(), cx - 0.1, base + mont - 0.02, b0, cx + 0.1, base + mont + 0.05, b1);
    }
  }
  const hauteurPlafond = (x, y, z) => (dalle(x, y, z) ? (typ(x, y, z) === TOLE && st.toit === "tole" ? Y(y) : Y(y) + 0.72) : Y(y)) - 0.012;

  // ---- les sols et les plafonds des pieces
  const humides = [...blocs].filter(([, t]) => t === 42 || t === 43 || t === 50).map(([k]) => k.split(",").map(Number));
  const solDe = (x, z) => (humides.some(([a, , c]) => Math.abs(a - x) + Math.abs(c - z) <= 2) ? "carreau" : st.sol);
  for (const k of dedans) {
    const [x, y, z] = k.split(",").map(Number);
    if (y === 0 || dalle(x, y - 1, z)) {
      const nom = modele === "prestige" ? "marbre" : solDe(x, z);
      L.quad(mat(nom, "#FFFFFF", { roughness: nom === "parquet" ? 0.55 : 0.25 }), [X(x), Y(y) + 0.015, Z(z) + 1], [X(x) + 1, Y(y) + 0.015, Z(z) + 1], [X(x) + 1, Y(y) + 0.015, Z(z)], [X(x), Y(y) + 0.015, Z(z)]);
    }
    if (plein(x, y + 1, z) && !estDedans(x, y + 1, z)) { const h = hauteurPlafond(x, y + 1, z); L.quad(plafond, [X(x), h, Z(z)], [X(x) + 1, h, Z(z)], [X(x) + 1, h, Z(z) + 1], [X(x), h, Z(z) + 1]); }
  }

  // ---- les fenetres : cadre, traverses, vitre au milieu du mur, appuis
  for (const k of blocs.keys()) {
    const [x, y, z] = k.split(",").map(Number);
    if (!verre(x, y, z)) continue;
    const surX = filant(x - 1, y, z) && filant(x + 1, y, z);
    const e = 0.07; const prof = 0.16; const ep = epMur(x, y, z) / 2;
    if (surX) {
      const zc = Z(z) + 0.5;
      L.quad(vitre, [X(x), Y(y), zc], [X(x) + 1, Y(y), zc], [X(x) + 1, Y(y) + 1, zc], [X(x), Y(y) + 1, zc]);
      if (!verre(x, y - 1, z)) L.boite(cadre, X(x), Y(y), zc - prof / 2, X(x) + 1, Y(y) + e, zc + prof / 2);
      if (!verre(x, y + 1, z)) L.boite(cadre, X(x), Y(y) + 1 - e, zc - prof / 2, X(x) + 1, Y(y) + 1, zc + prof / 2);
      if (!verre(x - 1, y, z)) L.boite(cadre, X(x), Y(y), zc - prof / 2, X(x) + e, Y(y) + 1, zc + prof / 2);
      if (!verre(x + 1, y, z)) L.boite(cadre, X(x) + 1 - e, Y(y), zc - prof / 2, X(x) + 1, Y(y) + 1, zc + prof / 2);
      else if ((x + y) % 2 === 0) L.boite(cadre, X(x) + 1 - e / 2, Y(y), zc - prof / 2, X(x) + 1 + e / 2, Y(y) + 1, zc + prof / 2);
      if (mur(x, y - 1, z)) for (const s of [-1, 1]) if (!mur(x, y, z + s)) { const z0 = s > 0 ? zc + ep : zc - ep - 0.1; L.boite(estDedans(x, y, z + s) ? blanc : beton, X(x) - 0.03, Y(y), z0, X(x) + 1.03, Y(y) + 0.045, z0 + 0.1); }
    } else {
      const xc = X(x) + 0.5;
      L.quad(vitre, [xc, Y(y), Z(z)], [xc, Y(y), Z(z) + 1], [xc, Y(y) + 1, Z(z) + 1], [xc, Y(y) + 1, Z(z)]);
      if (!verre(x, y - 1, z)) L.boite(cadre, xc - prof / 2, Y(y), Z(z), xc + prof / 2, Y(y) + e, Z(z) + 1);
      if (!verre(x, y + 1, z)) L.boite(cadre, xc - prof / 2, Y(y) + 1 - e, Z(z), xc + prof / 2, Y(y) + 1, Z(z) + 1);
      if (!verre(x, y, z - 1)) L.boite(cadre, xc - prof / 2, Y(y), Z(z), xc + prof / 2, Y(y) + 1, Z(z) + e);
      if (!verre(x, y, z + 1)) L.boite(cadre, xc - prof / 2, Y(y), Z(z) + 1 - e, xc + prof / 2, Y(y) + 1, Z(z) + 1);
      else if ((z + y) % 2 === 0) L.boite(cadre, xc - prof / 2, Y(y), Z(z) + 1 - e / 2, xc + prof / 2, Y(y) + 1, Z(z) + 1 + e / 2);
      if (mur(x, y - 1, z)) for (const s of [-1, 1]) if (!mur(x + s, y, z)) { const x0 = s > 0 ? xc + ep : xc - ep - 0.1; L.boite(estDedans(x + s, y, z) ? blanc : beton, x0, Y(y), Z(z) - 0.03, x0 + 0.1, Y(y) + 0.045, Z(z) + 1.03); }
    }
  }

  // ---- les portes : encadrement en bois (montants + linteau) et seuil
  for (const k of dedans) {
    const [x, y, z] = k.split(",").map(Number);
    if (y !== 0 || !porte(x, 0, z)) continue;
    let h = 1; while (!mur(x, h, z) && !dalle(x, h, z) && h < 5) h++;
    const surX = mur(x - 1, 0, z) && mur(x + 1, 0, z);
    const e = 0.06; const ep = epMur(x, 0, z) / 2 + 0.01;
    const top = Y(h);
    if (surX) {
      const zc = Z(z) + 0.5;
      L.boite(boisPorte, X(x), Y(0), zc - ep, X(x) + e, top, zc + ep); L.boite(boisPorte, X(x) + 1 - e, Y(0), zc - ep, X(x) + 1, top, zc + ep);
      L.boite(boisPorte, X(x), top - e, zc - ep, X(x) + 1, top, zc + ep); L.boite(beton, X(x), Y(0), zc - ep - 0.08, X(x) + 1, Y(0) + 0.02, zc + ep + 0.08);
    } else {
      const xc = X(x) + 0.5;
      L.boite(boisPorte, xc - ep, Y(0), Z(z), xc + ep, top, Z(z) + e); L.boite(boisPorte, xc - ep, Y(0), Z(z) + 1 - e, xc + ep, top, Z(z) + 1);
      L.boite(boisPorte, xc - ep, top - e, Z(z), xc + ep, top, Z(z) + 1); L.boite(beton, xc - ep - 0.08, Y(0), Z(z), xc + ep + 0.08, Y(0) + 0.02, Z(z) + 1);
    }
  }

  // ---- la dalle d'assise (fondations) : une plate-forme de beton de 14 cm autour de la maison
  if (bornes.x1 >= 0) {
    const m = 0.5;
    L.boite(beton, X(bornes.x0) - m, Y(0), Z(bornes.z0) - m, X(bornes.x1) + 1 + m, Y(0) + 0.14, Z(bornes.z1) + 1 + m);
  }

  // ---- la piscine : eau en retrait, parois en mosaique, echelle
  const cEau = [...blocs].filter(([, t]) => t === EAU).map(([k]) => k.split(",").map(Number));
  if (cEau.length) {
    const mEau = mat("eau", "#FFFFFF", { transparent: true, opacity: 0.78, roughness: 0.06, metalness: 0.15 });
    const mB = mat("bleu", "#FFFFFF", { roughness: 0.3 });
    const niv = 0.86;
    for (const [x, y, z] of cEau) {
      L.quad(mEau, [X(x), Y(y) + niv, Z(z) + 1], [X(x) + 1, Y(y) + niv, Z(z) + 1], [X(x) + 1, Y(y) + niv, Z(z)], [X(x), Y(y) + niv, Z(z)]);
      L.quad(mB, [X(x), Y(y) + 0.03, Z(z)], [X(x) + 1, Y(y) + 0.03, Z(z)], [X(x) + 1, Y(y) + 0.03, Z(z) + 1], [X(x), Y(y) + 0.03, Z(z) + 1]);
      if (!eau(x + 1, y, z)) L.quad(mB, [X(x) + 1, Y(y) + 0.03, Z(z) + 1], [X(x) + 1, Y(y) + 0.03, Z(z)], [X(x) + 1, Y(y) + 1, Z(z)], [X(x) + 1, Y(y) + 1, Z(z) + 1]);
      if (!eau(x - 1, y, z)) L.quad(mB, [X(x), Y(y) + 0.03, Z(z)], [X(x), Y(y) + 0.03, Z(z) + 1], [X(x), Y(y) + 1, Z(z) + 1], [X(x), Y(y) + 1, Z(z)]);
      if (!eau(x, y, z + 1)) L.quad(mB, [X(x), Y(y) + 0.03, Z(z) + 1], [X(x) + 1, Y(y) + 0.03, Z(z) + 1], [X(x) + 1, Y(y) + 1, Z(z) + 1], [X(x), Y(y) + 1, Z(z) + 1]);
      if (!eau(x, y, z - 1)) L.quad(mB, [X(x) + 1, Y(y) + 0.03, Z(z)], [X(x), Y(y) + 0.03, Z(z)], [X(x), Y(y) + 1, Z(z)], [X(x) + 1, Y(y) + 1, Z(z)]);
    }
    const [ex, ey, ez] = cEau.find(([x, y, z]) => !eau(x, y, z - 1)) || cEau[0];
    for (const dx of [0.25, 0.75]) L.boite(metal(), X(ex) + dx - 0.015, Y(ey) + 0.3, Z(ez) + 0.04, X(ex) + dx + 0.015, Y(ey) + 1.25, Z(ez) + 0.07);
    for (const hy of [0.45, 0.7]) L.boite(metal(), X(ex) + 0.25, Y(ey) + hy, Z(ez) + 0.05, X(ex) + 0.75, Y(ey) + hy + 0.025, Z(ez) + 0.08);
  }
  g.add(L.groupe());

  // ---- les lampes : suspension sous un plafond, lampadaire de jardin sinon
  const mLampe = enregistrerLumineux("archi-lampe", matiere(lireMoteur(), { color: "#FFF1C4", emissive: new Color("#FFD27A"), emissiveIntensity: 0, roughness: 0.4 }));
  const mCord = matiere(lireMoteur(), { color: "#222", roughness: 0.6 });
  for (const [k, t] of blocs) {
    if (t !== LAMPE) continue;
    const [x, y, z] = k.split(",").map(Number);
    const cx = X(x) + 0.5; const cz = Z(z) + 0.5;
    if (plein(x, y + 1, z)) {
      const haut = hauteurPlafond(x, y + 1, z);
      const abat = new Mesh(new SphereGeometry(0.17, 14, 10), mLampe); abat.position.set(cx, haut - 0.45, cz); abat.scale.y = 0.85;
      const fil = new Mesh(new CylinderGeometry(0.008, 0.008, 0.4, 6), mCord); fil.position.set(cx, haut - 0.2, cz);
      g.add(fil, abat);
    } else {
      const pied = new Mesh(new CylinderGeometry(0.025, 0.035, 0.9, 8), mCord); pied.position.set(cx, Y(y) + 0.45, cz);
      const globe = new Mesh(new SphereGeometry(0.15, 14, 10), mLampe); globe.position.set(cx, Y(y) + 0.98, cz);
      g.add(pied, globe);
    }
  }
  return g;
}

let _metal = null;
function metal() { return _metal || (_metal = mat("metal", "#AEB5BB", { roughness: 0.35, metalness: 0.7 })); }

// ---------------------------------------------------------------- les meubles detailles (a l'echelle de la case de 1 m)
export function meubleReel(type, original) {
  const g = new Group();
  const m = (c, o = {}) => matiere(lireMoteur(), { color: c, roughness: 0.65, ...o });
  const b = (mt, l, hh, p, x, y, z, rx = 0) => { const k = new Mesh(new BoxGeometry(l, hh, p), mt); k.position.set(x, y, z); k.rotation.x = rx; k.castShadow = true; k.receiveShadow = true; g.add(k); return k; };
  const cyl = (mt, r, hh, x, y, z) => { const k = new Mesh(new CylinderGeometry(r, r, hh, 16), mt); k.position.set(x, y, z); k.castShadow = true; g.add(k); return k; };
  const bol = (mt, r, x, y, z, sy = 1) => { const k = new Mesh(new SphereGeometry(r, 14, 10), mt); k.position.set(x, y, z); k.scale.y = sy; k.castShadow = true; g.add(k); return k; };
  const bois = m("#6B4A2B", { roughness: 0.5 });
  const drap = m("#F4F6FA", { roughness: 0.95 });
  switch (type) {
    case 41: {                                                       // lit : cadre, sommier, matelas, couette, deux oreillers, tete de lit
      b(bois, 0.98, 0.18, 0.98, 0, 0.14, 0); b(m("#F1F3F5", { roughness: 0.95 }), 0.92, 0.2, 0.92, 0, 0.33, 0);
      b(m("#4C78B8", { roughness: 0.9 }), 0.94, 0.07, 0.62, 0, 0.46, 0.17); b(m("#3B5F96", { roughness: 0.9 }), 0.94, 0.02, 0.62, 0, 0.5, 0.17);
      b(drap, 0.38, 0.1, 0.22, -0.22, 0.5, -0.33); b(drap, 0.38, 0.1, 0.22, 0.22, 0.5, -0.33);
      b(bois, 0.98, 0.7, 0.07, 0, 0.5, -0.46); return g;
    }
    case 45: {                                                       // canape : assise, dossier, accoudoirs, coussins, pieds
      const tissu = m("#8A4B2D", { roughness: 0.95 });
      b(tissu, 0.98, 0.26, 0.86, 0, 0.27, 0.02); b(tissu, 0.98, 0.42, 0.2, 0, 0.58, -0.34); b(tissu, 0.17, 0.4, 0.86, -0.43, 0.42, 0.02); b(tissu, 0.17, 0.4, 0.86, 0.43, 0.42, 0.02);
      for (const x of [-0.45, 0.45]) for (const z of [-0.38, 0.4]) b(bois, 0.06, 0.1, 0.06, x, 0.05, z);
      b(m("#E9C46A", { roughness: 0.95 }), 0.28, 0.26, 0.09, -0.22, 0.56, -0.2, -0.25); b(m("#2A9D8F", { roughness: 0.95 }), 0.28, 0.26, 0.09, 0.22, 0.56, -0.2, -0.25);
      return g;
    }
    case 44: {                                                       // television murale sur un meuble bas
      b(bois, 0.92, 0.3, 0.36, 0, 0.17, 0); b(m("#0B0F19", { roughness: 0.15, metalness: 0.4 }), 0.88, 0.5, 0.04, 0, 0.7, -0.03); b(m("#111", { metalness: 0.7 }), 0.12, 0.2, 0.05, 0, 0.36, -0.03);
      b(m("#1d4ed8", { emissive: "#1d4ed8", emissiveIntensity: 0.12 }), 0.82, 0.44, 0.005, 0, 0.7, -0.005); return g;
    }
    case 43: return frigo3D();                                         // frigo double porte : la porte s'ouvre sur ses etagères (maison-cuisine.js)
    case 50: return cuisiniere3D();                                    // cuisiniere : four qui s'abaisse, poele sur le feu, plat pose (maison-cuisine.js)
    case 42: {                                                       // douche : bac, parois vitrees, pomme, mitigeur
      b(m("#F5F7F8", { roughness: 0.25 }), 0.96, 0.07, 0.96, 0, 0.035, 0);
      const v = m("#BFE3F0", { transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false, side: DoubleSide });
      b(v, 0.96, 1.9, 0.02, 0, 1.0, 0.47); b(v, 0.02, 1.9, 0.96, 0.47, 1.0, 0);
      b(m("#C9CED3", { metalness: 0.8, roughness: 0.2 }), 0.03, 2.0, 0.03, -0.42, 1.0, -0.42); b(m("#C9CED3", { metalness: 0.8 }), 0.025, 0.03, 0.28, -0.42, 2.0, -0.28);
      cyl(m("#C9CED3", { metalness: 0.8 }), 0.09, 0.02, -0.42, 1.98, -0.15); return g;
    }
    case 47: {                                                       // plante en pot : pot evase, terre, feuillage en etages
      const pot = new Mesh(new CylinderGeometry(0.2, 0.14, 0.34, 16), m("#B5651D", { roughness: 0.8 })); pot.position.y = 0.17; pot.castShadow = true; g.add(pot);
      cyl(m("#3B2A1A"), 0.18, 0.02, 0, 0.34, 0);
      const f = m("#2F7D32", { roughness: 0.85 }); const f2 = m("#3C9A41", { roughness: 0.85 });
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const c = new Mesh(new ConeGeometry(0.08, 0.55 + (i % 3) * 0.12, 6), i % 2 ? f : f2); c.position.set(Math.cos(a) * 0.12, 0.65 + (i % 3) * 0.06, Math.sin(a) * 0.12); c.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); c.castShadow = true; g.add(c); }
      return g;
    }
    case 46: {                                                       // bureau : plateau, caisson a tiroirs, lampe, chaise
      b(bois, 0.95, 0.04, 0.6, 0, 0.74, -0.15); b(bois, 0.04, 0.72, 0.56, -0.44, 0.37, -0.15); b(bois, 0.3, 0.7, 0.54, 0.3, 0.37, -0.15);
      for (const y of [0.2, 0.42, 0.62]) b(m("#C9CED3", { metalness: 0.7 }), 0.1, 0.012, 0.01, 0.3, y, 0.13);
      b(m("#2E3640"), 0.42, 0.04, 0.42, 0, 0.46, 0.38); b(m("#2E3640"), 0.42, 0.4, 0.05, 0, 0.7, 0.58); cyl(m("#2E3640"), 0.03, 0.4, 0, 0.23, 0.38); return g;
    }
    case 48: {                                                       // split mural : corps blanc, fente, voyant
      b(m("#F7F9FA", { roughness: 0.3 }), 0.92, 0.28, 0.2, 0, 2.0, -0.38); b(m("#D8DDE1"), 0.8, 0.03, 0.04, 0, 1.9, -0.3); b(m("#22C55E", { emissive: "#22C55E", emissiveIntensity: 0.4 }), 0.03, 0.02, 0.01, 0.38, 2.03, -0.275); return g;
    }
    case 49: {                                                       // enceintes colonnes : caisson, tweeter, woofer, pied
      for (const x of [-0.3, 0.3]) { b(m("#16181D", { roughness: 0.5 }), 0.32, 1.0, 0.3, x, 0.55, 0); cyl(m("#2C313A"), 0.03, 0.01, x, 0.9, 0.151).rotation.x = Math.PI / 2; const w = cyl(m("#2C313A"), 0.1, 0.02, x, 0.55, 0.151); w.rotation.x = Math.PI / 2; b(m("#9AA0A6", { metalness: 0.7 }), 0.2, 0.04, 0.2, x, 0.04, 0); }
      return g;
    }
    case 40: {                                                       // natte tressee
      b(m("#C9A15B", { roughness: 1 }), 0.95, 0.025, 0.95, 0, 0.0125, 0); for (let i = 0; i < 9; i++) b(m(i % 2 ? "#B58B43" : "#D8B572", { roughness: 1 }), 0.95, 0.03, 0.06, 0, 0.015, -0.4 + i * 0.1); return g;
    }
    default: return original(type);
  }
}
