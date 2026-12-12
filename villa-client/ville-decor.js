// Les objets du decor de Soléra, fabriques en code : arbres (manguier, flamboyant, neem), palmiers, bananiers,
// buissons, poteaux electriques, feux, bancs, poubelles, abribus, parasols... Chaque objet est UNE geometrie avec
// ses couleurs peintes dans les sommets (aucune texture) : la ville les dessine par centaines, en un seul appel.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4,
} from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tirage } from "./ville-textures.js";

const C = (c) => new Color(c);

// donne a une geometrie ses couleurs (une fonction de la position et de la normale) et la prepare a la fusion
function peindre(geo, couleur) {
  let g = geo;
  for (const nom of Object.keys(g.attributes)) if (nom !== "position" && nom !== "normal") g.deleteAttribute(nom);
  if (!g.index) g = mergeVertices(g, 1e-4);
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  const p = g.getAttribute("position");
  const n = g.getAttribute("normal");
  const col = new Float32Array(p.count * 3);
  const c = new Color();
  for (let i = 0; i < p.count; i++) {
    const k = typeof couleur === "function" ? couleur(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)) : couleur;
    c.set(k);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new BufferAttribute(col, 3));
  return g;
}

// un volume arrondi (sphere irreguliere) : sommets souffles par un bruit, normales lissees
function motte(rayon, detail, x, y, z, sx, sy, sz, hasard, couleur, relief = 0.18) {
  let g = new IcosahedronGeometry(rayon, detail);
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  g = mergeVertices(g, 1e-3);
  const p = g.getAttribute("position");
  const graine = hasard() * 100;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i); const vy = p.getY(i); const vz = p.getZ(i);
    const bruit = 1 + (Math.sin(vx * 2.3 + graine) * Math.cos(vy * 2.9 + graine * 0.7) + Math.sin(vz * 3.1 + graine * 1.3)) * 0.5 * relief;
    p.setXYZ(i, vx * bruit * sx, vy * bruit * sy, vz * bruit * sz);
  }
  g.computeVertexNormals();
  g.translate(x, y, z);
  return peindre(g, couleur);
}

function cylindre(rh, rb, h, seg, x, y, z, couleur, rx = 0, rz = 0) {
  const g = new CylinderGeometry(rh, rb, h, seg, 1);
  g.translate(0, h / 2, 0);
  if (rx || rz) g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, 0, rz)));
  g.translate(x, y, z);
  return peindre(g, couleur);
}

function boite(l, hh, p, x, y, z, couleur, ry = 0) {
  const g = new BoxGeometry(l, hh, p);
  if (ry) g.rotateY(ry);
  g.translate(x, y + hh / 2, z);
  return peindre(g, couleur);
}

const fusion = (liste) => {
  const g = mergeGeometries(liste, false);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
};

// une palme / feuille : une bande qui part de (x, y, z) dans la direction « cap », monte puis retombe, pliee en V
function feuille(x, y, z, cap, longueur, largeur, montee, retombee, couleurBase, couleurBout, pli = 0.18, segs = 7) {
  const pos = [];
  const col = [];
  const idx = [];
  const dx = Math.sin(cap);
  const dz = Math.cos(cap);
  const lx = Math.cos(cap);
  const lz = -Math.sin(cap);
  const a = C(couleurBase);
  const b = C(couleurBout);
  const c = new Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const along = t * longueur;
    const cy = y + montee * Math.sin(t * Math.PI * 0.55) * longueur - retombee * t * t * longueur;
    const w = (largeur / 2) * Math.sin(Math.PI * (0.12 + 0.88 * t) * 0.98) * (1 - 0.35 * t);
    const cx0 = x + dx * along;
    const cz0 = z + dz * along;
    c.copy(a).lerp(b, t);
    for (const [s, h] of [[-1, 1], [0, 0], [1, 1]]) {
      pos.push(cx0 + lx * w * s, cy + h * w * pli, cz0 + lz * w * s);
      col.push(c.r * (s === 0 ? 0.82 : 1), c.g * (s === 0 ? 0.82 : 1), c.b * (s === 0 ? 0.82 : 1));
    }
  }
  for (let i = 0; i < segs; i++) {
    const k = i * 3;
    idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- les arbres
const VERTS = ["#2E6B2B", "#3A7A30", "#2A6228", "#44872F"];
const degrade = (bas, haut, y0, y1) => {
  const a = C(bas);
  const b = C(haut);
  return (x, y) => a.clone().lerp(b, Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
};

// le manguier : un tronc qui se fourche, une grosse couronne ronde et dense
export function geoManguier(graine = 1, det = 1) {
  const r = tirage(graine * 17 + 3);
  const liste = [cylindre(0.2, 0.34, 2.4, 8, 0, 0, 0, "#5B4030"), cylindre(0.12, 0.2, 1.6, 6, 0.1, 2.2, 0, "#5B4030", 0, -0.5), cylindre(0.1, 0.18, 1.5, 6, -0.1, 2.2, 0.1, "#5B4030", 0.4, 0.45)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + r();
    const d = 0.9 + r() * 1.2;
    const y = 3.9 + r() * 1.8;
    const col = degrade(VERTS[i % 4], "#78B04A", y - 1.5, y + 2);
    liste.push(motte(1.2 + r() * 0.7, det, Math.cos(a) * d, y, Math.sin(a) * d, 1, 0.82, 1, r, col));
  }
  liste.push(motte(1.7, det, 0, 5.7, 0, 1, 0.85, 1, r, degrade("#2F6D2B", "#86B94F", 4.5, 7.2)));
  return fusion(liste);
}

// le flamboyant : une couronne large en parasol, pleine de fleurs rouge-orange
export function geoFlamboyant(graine = 2, det = 1) {
  const r = tirage(graine * 31 + 5);
  const liste = [cylindre(0.18, 0.3, 3.4, 7, 0, 0, 0, "#6A5543"), cylindre(0.1, 0.16, 1.9, 6, 0.3, 3.1, 0, "#6A5543", 0, -0.9), cylindre(0.1, 0.16, 1.9, 6, -0.3, 3.1, 0, "#6A5543", 0, 0.9), cylindre(0.09, 0.14, 1.7, 6, 0, 3.1, 0.3, "#6A5543", 0.9, 0)];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.5;
    const d = 1.4 + r() * 1.6;
    liste.push(motte(1.2 + r() * 0.5, det, Math.cos(a) * d, 4.6 + r() * 0.6, Math.sin(a) * d, 1.2, 0.5, 1.2, r, degrade("#3E8A32", "#7DB347", 4, 5.6)));
  }
  // les fleurs : de petites mottes rouges sur le dessus
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 3;
    liste.push(motte(0.26 + r() * 0.2, 0, Math.cos(a) * d, 5.1 + r() * 0.8 - d * 0.08, Math.sin(a) * d, 1, 0.7, 1, r, r() < 0.7 ? "#E4411F" : "#F37A1D", 0.1));
  }
  return fusion(liste);
}

// le neem / ficus : un arbre d'ombrage plus petit, feuillage clair
export function geoNeem(graine = 3, det = 1) {
  const r = tirage(graine * 13 + 9);
  const liste = [cylindre(0.14, 0.24, 2.8, 7, 0, 0, 0, "#6B5846")];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r();
    const d = 0.5 + r() * 0.9;
    const y = 3.5 + r() * 1.2;
    liste.push(motte(0.9 + r() * 0.5, det, Math.cos(a) * d, y, Math.sin(a) * d, 1, 0.9, 1, r, degrade("#4C8F38", "#9CC95A", y - 1, y + 1.4)));
  }
  return fusion(liste);
}

// le palmier a huile / cocotier : un tronc courbe annele et une couronne de palmes retombantes, des noix
export function geoPalmier(graine = 4) {
  const r = tirage(graine * 7 + 1);
  const liste = [];
  const segs = 6;
  let x = 0;
  let z = 0;
  const pente = (r() - 0.5) * 0.12;
  for (let i = 0; i < segs; i++) {
    const h = 1.2;
    liste.push(cylindre(0.13 - i * 0.006, 0.17 - i * 0.006, h, 7, x, i * h, z, i % 2 ? "#8B7355" : "#7C6648", 0, 0));
    x += pente * h * 2.2;
    z += pente * 0.4 * h;
  }
  const y = segs * 1.2;
  for (let i = 0; i < 11; i++) {
    const cap = (i / 11) * Math.PI * 2 + r() * 0.3;
    liste.push(feuille(x, y, z, cap, 2.7 + r() * 0.7, 0.75, 0.38, 0.75 + r() * 0.3, "#2F6D2B", "#7FB84A"));
  }
  for (let i = 0; i < 5; i++) liste.push(motte(0.16, 0, x + (r() - 0.5) * 0.5, y - 0.3, z + (r() - 0.5) * 0.5, 1, 1.15, 1, r, "#5A7A2A", 0.05));
  return fusion(liste);
}

export function geoBananier(graine = 5) {
  const r = tirage(graine * 5 + 2);
  const liste = [cylindre(0.1, 0.16, 1.9, 7, 0, 0, 0, "#7FA14A")];
  for (let i = 0; i < 7; i++) liste.push(feuille(0, 1.7, 0, (i / 7) * Math.PI * 2 + r() * 0.4, 2 + r() * 0.5, 0.85, 0.35, 0.8, "#3C8B33", "#8FCB52", 0.12));
  return fusion(liste);
}

export function geoBuisson(graine = 6, det = 1) {
  const r = tirage(graine * 3 + 8);
  const liste = [];
  for (let i = 0; i < 4; i++) liste.push(motte(0.45 + r() * 0.25, det, (r() - 0.5) * 0.9, 0.4 + r() * 0.15, (r() - 0.5) * 0.9, 1, 0.8, 1, r, degrade("#2F6D2B", "#7DB347", 0, 1.1)));
  // quelques fleurs
  for (let i = 0; i < 5; i++) liste.push(motte(0.09, 0, (r() - 0.5) * 1.1, 0.7 + r() * 0.3, (r() - 0.5) * 1.1, 1, 1, 1, r, ["#F2C230", "#E04F5F", "#F8F8F8", "#E58AC8"][i % 4], 0.05));
  return fusion(liste);
}

// une haie basse et longue (4 m)
export function geoHaie(graine = 7, det = 1) {
  const r = tirage(graine * 11 + 4);
  const liste = [];
  for (let i = 0; i < 6; i++) liste.push(motte(0.5, det, -2 + i * 0.8, 0.45, 0, 1.1, 0.85, 0.9, r, degrade("#2A6228", "#6BA33F", 0, 1)));
  return fusion(liste);
}

// ---------------------------------------------------------------- le mobilier de rue
const BETON = "#A9A59C";
const NOIR = "#2A2D31";
const ACIER = "#6C737B";

// un poteau electrique en beton, avec deux traverses et des isolateurs
export function geoPoteau() {
  const l = [cylindre(0.1, 0.17, 9, 8, 0, 0, 0, BETON), boite(2.2, 0.1, 0.12, 0, 8.2, 0, "#6B4A2B"), boite(1.6, 0.1, 0.12, 0, 7.2, 0, "#6B4A2B")];
  for (const [x, y] of [[-0.95, 8.3], [0, 8.3], [0.95, 8.3], [-0.6, 7.3], [0.6, 7.3]]) l.push(cylindre(0.04, 0.05, 0.22, 6, x, y, 0, "#D8D2C8"));
  l.push(boite(0.35, 0.5, 0.3, 0.3, 5.6, 0.2, "#7D8389"));        // un transformateur / boitier
  return fusion(l);
}

// un feu tricolore : un mat, un bras, la boite et ses trois lampes
export function geoFeu() {
  // les lentilles (rouge, orange, vert) sont dessinees a part : elles s'allument chacune son tour
  const l = [cylindre(0.07, 0.1, 4.6, 7, 0, 0, 0, ACIER), boite(0.12, 0.12, 3.2, 0, 4.4, 1.55, ACIER)];
  l.push(boite(0.34, 1.0, 0.3, 0, 3.4, 3.0, "#1F2226"));
  return fusion(l);
}

export function geoBanc() {
  const l = [boite(1.7, 0.07, 0.5, 0, 0.45, 0, "#8A5A32"), boite(1.7, 0.4, 0.06, 0, 0.55, -0.24, "#8A5A32")];
  for (const x of [-0.75, 0.75]) l.push(boite(0.08, 0.5, 0.5, x, 0, 0, NOIR));
  return fusion(l);
}

export function geoPoubelle() {
  return fusion([cylindre(0.27, 0.22, 0.85, 10, 0, 0, 0, "#2F6B4A"), cylindre(0.29, 0.29, 0.08, 10, 0, 0.85, 0, "#244F38"), boite(0.3, 0.04, 0.05, 0, 0.93, 0, NOIR)]);
}

// un abribus : toit de tole, dos vitre, un banc
export function geoAbribus() {
  const l = [boite(3.6, 0.12, 1.6, 0, 2.5, 0, "#2F7D5A"), boite(3.4, 1.7, 0.05, 0, 0.7, -0.7, "#9CC3D8")];
  for (const x of [-1.7, 1.7]) { l.push(boite(0.1, 2.5, 0.1, x, 0, -0.7, ACIER)); l.push(boite(0.1, 2.5, 0.1, x, 0, 0.7, ACIER)); }
  l.push(boite(2.4, 0.07, 0.45, 0, 0.45, -0.4, "#8A5A32"));
  l.push(boite(0.7, 0.9, 0.06, 1.2, 1.1, 0.66, "#F2C230"));
  return fusion(l);
}

export function geoPanneauStop() {
  const l = [cylindre(0.035, 0.035, 2.4, 6, 0, 0, 0, ACIER)];
  l.push(cylindre(0.3, 0.3, 0.03, 8, 0, 2.1, 0.05, "#C62828", Math.PI / 2, 0));
  l.push(boite(0.34, 0.07, 0.01, 0, 2.38, 0.075, "#F4F4F4"));
  return fusion(l);
}

// la table et le pied d'un parasol de vendeuse (la toile est a part, pour la colorer)
export function geoParasolPied() {
  return fusion([cylindre(0.03, 0.03, 2.3, 6, 0, 0, 0, "#D7D7D7"), boite(0.9, 0.05, 0.9, 0.9, 0.7, 0, "#8A5A32"), boite(0.06, 0.7, 0.06, 0.9, 0, 0, "#6B4A2B"),
    boite(0.45, 0.28, 0.4, -0.5, 0, 0, "#CBB58A"), boite(0.4, 0.2, 0.3, 0.9, 0.75, 0, "#E8A33D")]);
}
export function geoParasolToile() {
  const g = new ConeGeometry(1.7, 0.55, 8, 1);
  g.translate(0, 2.55, 0);
  return peindre(g, (x, y, z) => ((Math.atan2(z, x) * 8 / Math.PI / 2) | 0) % 2 === 0 ? "#FFFFFF" : "#CFCFCF");
}

// un taxi-moto / une moto garee (djakarta) : silhouette simple, ~1,9 m
export function geoMotoGaree() {
  const l = [];
  for (const z of [0.7, -0.65]) l.push(cylindre(0.33, 0.33, 0.14, 14, 0, 0, z, "#1A1B1E", 0, Math.PI / 2));
  l.push(boite(0.32, 0.3, 0.9, 0, 0.55, 0.0, "#C23B22"));
  l.push(boite(0.3, 0.1, 0.55, 0, 0.82, -0.35, "#1A1B1E"));
  l.push(boite(0.55, 0.05, 0.05, 0, 1.0, 0.55, ACIER));
  l.push(boite(0.06, 0.65, 0.06, 0, 0.4, 0.68, ACIER));
  return fusion(l);
}

// un lampadaire a crosse : mat conique, bras recourbe, tete de lampe (la lampe s'allume la nuit : couleur a part)
export function geoLampadaire() {
  const l = [cylindre(0.07, 0.13, 6.4, 8, 0, 0, 0, "#555B63"), cylindre(0.2, 0.2, 0.3, 8, 0, 0, 0, "#444A51")];
  l.push(boite(0.09, 0.09, 1.5, 0, 6.4, 0.6, "#555B63"));
  l.push(boite(0.09, 0.09, 0.5, 0, 6.2, 0.2, "#555B63", 0));
  l.push(boite(0.4, 0.12, 0.85, 0, 6.28, 1.15, "#3F444A"));
  return fusion(l);
}

// la lampe seule (pour sa couleur qui change la nuit)
export function geoLampe() {
  const g = new BoxGeometry(0.34, 0.06, 0.7);
  g.translate(0, 6.22, 1.15);
  return g;
}
