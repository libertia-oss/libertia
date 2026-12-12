// Le rendu REEL d'une maison terminee : les blocs de 1 m deviennent de vrais materiaux (brique avec ses joints, bois en
// planches, beton, tole ondulee, carrelage brillant, marbre, wax imprime, vitres avec leur cadre...), la lumiere douce
// (occlusion ambiante peinte dans les sommets : les coins et le pied des murs s'assombrissent), les textures qui se
// prolongent d'un bloc a l'autre (plus de damier), et de petits details autour (haie, allee, boite aux lettres, lampe).
// Rien a telecharger : tout est dessine dans des canvas, comme le reste de la ville.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Mesh, RepeatWrapping, SphereGeometry, SRGBColorSpace,
} from "three";
import * as Vie from "../lib/jeux/vie.js";
import { matiere, lumineux } from "./graphisme.js";

// le moteur du jeu (niveau de qualite) : fixe par maison.js ; les matieres suivent la qualite (physiques, ou legeres en economie)
let moteurCourant = null;
export const reglerMoteur = (m) => { moteurCourant = m; };
export const lireMoteur = () => moteurCourant;

const tirage = (graine) => {
  let s = graine >>> 0 || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

function toile(dessin, l = moteurCourant?.qualite === "economie" ? 128 : 256, hh = l) {   // (economie : textures de 128 px)
  const c = document.createElement("canvas");
  c.width = l;
  c.height = hh;
  dessin(c.getContext("2d"), l, hh);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const grain = (g, l, hh, n, r, a = 0.08) => {
  for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * a})` : `rgba(0,0,0,${r() * a * 1.3})`; g.fillRect(r() * l, r() * hh, 1 + r() * 2, 1 + r() * 2); }
};

// ---------------------------------------------------------------- les textures, une par materiau (1 m x 1 m)
const DESSINS = {
  1: (g, l, hh, r) => { g.fillStyle = "#8F6240"; g.fillRect(0, 0, l, hh); for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? "rgba(120,80,45,0.5)" : "rgba(170,125,80,0.4)"; g.beginPath(); g.ellipse(r() * l, r() * hh, 6 + r() * 18, 4 + r() * 10, r() * 3, 0, 7); g.fill(); } grain(g, l, hh, 9000, r, 0.14); },
  2: (g, l, hh, r) => {                                           // brique rouge, joints decales
    g.fillStyle = "#CFC6B8"; g.fillRect(0, 0, l, hh);
    const H = hh / 12; const Wb = l / 4;
    for (let j = 0; j < 12; j++) for (let i = -1; i < 5; i++) {
      const x = i * Wb + (j % 2 ? Wb / 2 : 0);
      const t = r();
      g.fillStyle = `rgb(${150 + t * 40},${60 + t * 22},${44 + t * 16})`;
      g.fillRect(x + 2, j * H + 2, Wb - 4, H - 4);
      g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(x + 2, j * H + 2, Wb - 4, 3);
      g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(x + 2, j * H + H - 5, Wb - 4, 3);
    }
    grain(g, l, hh, 7000, r, 0.1);
  },
  3: (g, l, hh, r) => {                                           // parpaing gris
    g.fillStyle = "#8D8A84"; g.fillRect(0, 0, l, hh);
    const H = hh / 5; const Wb = l / 2.5;
    for (let j = 0; j < 5; j++) for (let i = -1; i < 4; i++) {
      const x = i * Wb + (j % 2 ? Wb / 2 : 0);
      const t = r() * 20;
      g.fillStyle = `rgb(${170 + t},${166 + t},${158 + t})`;
      g.fillRect(x + 3, j * H + 3, Wb - 6, H - 6);
    }
    grain(g, l, hh, 12000, r, 0.16);
  },
  4: (g, l, hh, r) => {                                           // bois en planches
    const H = hh / 5;
    for (let j = 0; j < 5; j++) {
      const t = r() * 28;
      g.fillStyle = `rgb(${150 + t},${100 + t * 0.7},${58 + t * 0.4})`;
      g.fillRect(0, j * H, l, H);
      for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(80,45,20,${0.12 + r() * 0.2})`; g.lineWidth = 1; g.beginPath(); const y = j * H + r() * H; g.moveTo(0, y); g.bezierCurveTo(l * 0.3, y + (r() - 0.5) * 6, l * 0.6, y + (r() - 0.5) * 6, l, y + (r() - 0.5) * 4); g.stroke(); }
      g.fillStyle = "rgba(40,22,8,0.55)"; g.fillRect(0, j * H, l, 2);
    }
  },
  5: (g, l, hh, r) => { g.fillStyle = "#E4E1DB"; g.fillRect(0, 0, l, hh); grain(g, l, hh, 9000, r, 0.07); g.fillStyle = "rgba(0,0,0,0.06)"; g.fillRect(0, hh / 2 - 1, l, 2); g.fillRect(l / 2 - 1, 0, 2, hh); },
  6: (g, l, hh) => {                                              // vitre : cadre blanc, croisillon, vitre translucide avec reflet
    g.clearRect(0, 0, l, hh);
    g.fillStyle = "rgba(150,205,230,0.34)"; g.fillRect(0, 0, l, hh);
    const v = g.createLinearGradient(0, 0, l, hh); v.addColorStop(0, "rgba(255,255,255,0.45)"); v.addColorStop(0.35, "rgba(255,255,255,0)"); v.addColorStop(1, "rgba(255,255,255,0.12)");
    g.fillStyle = v; g.fillRect(0, 0, l, hh);
    g.fillStyle = "rgba(248,248,246,1)";
    const e = 16;
    g.fillRect(0, 0, l, e); g.fillRect(0, hh - e, l, e); g.fillRect(0, 0, e, hh); g.fillRect(l - e, 0, e, hh);
    g.fillRect(l / 2 - 5, 0, 10, hh); g.fillRect(0, hh / 2 - 5, l, 10);
  },
  7: (g, l, hh, r) => {                                           // tole ondulee
    const n = 10;
    for (let i = 0; i < n; i++) {
      const d = g.createLinearGradient((i * l) / n, 0, ((i + 1) * l) / n, 0);
      d.addColorStop(0, "#6F757B"); d.addColorStop(0.5, "#B8BEC4"); d.addColorStop(1, "#6F757B");
      g.fillStyle = d; g.fillRect((i * l) / n, 0, l / n + 1, hh);
    }
    grain(g, l, hh, 6000, r, 0.12);
    for (let k = 0; k < 14; k++) { g.fillStyle = "rgba(150,80,40,0.16)"; g.fillRect(r() * l, r() * hh, 2, 10 + r() * 30); }
  },
  8: (g, l, hh, r) => {                                           // carrelage brillant 2 x 2
    g.fillStyle = "#9AA5AE"; g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const d = g.createLinearGradient(i * l / 2, j * hh / 2, (i + 1) * l / 2, (j + 1) * hh / 2);
      d.addColorStop(0, "#E8F1F7"); d.addColorStop(1, "#C6D6E2");
      g.fillStyle = d; g.fillRect(i * l / 2 + 3, j * hh / 2 + 3, l / 2 - 6, hh / 2 - 6);
      g.fillStyle = "rgba(255,255,255,0.45)"; g.fillRect(i * l / 2 + 8, j * hh / 2 + 8, l / 2 - 40, 5);
    }
  },
  9: (g, l, hh) => wax(g, l, hh, "#F97316", "#FEF3C7", "#7C2D12", 0),
  10: (g, l, hh) => wax(g, l, hh, "#1D4ED8", "#DBEAFE", "#FACC15", 1),
  11: (g, l, hh) => wax(g, l, hh, "#15803D", "#FEF9C3", "#B91C1C", 2),
  12: (g, l, hh, r) => { g.fillStyle = "#F4CB2E"; g.fillRect(0, 0, l, hh); grain(g, l, hh, 8000, r, 0.06); },
  13: (g, l, hh, r) => { g.fillStyle = "#EE7DB5"; g.fillRect(0, 0, l, hh); grain(g, l, hh, 8000, r, 0.06); },
  14: (g, l, hh, r) => { g.fillStyle = "#262C36"; g.fillRect(0, 0, l, hh); grain(g, l, hh, 8000, r, 0.1); },
  15: (g, l, hh) => { const d = g.createRadialGradient(l / 2, hh / 2, 10, l / 2, hh / 2, l * 0.7); d.addColorStop(0, "#FFFFFF"); d.addColorStop(1, "#FFD774"); g.fillStyle = d; g.fillRect(0, 0, l, hh); g.strokeStyle = "rgba(120,80,20,0.7)"; g.lineWidth = 8; g.strokeRect(4, 4, l - 8, hh - 8); },
  16: (g, l, hh, r) => { g.fillStyle = "#4C9A38"; g.fillRect(0, 0, l, hh); for (let i = 0; i < 900; i++) { g.strokeStyle = r() < 0.5 ? "rgba(120,190,80,0.6)" : "rgba(30,90,30,0.6)"; g.lineWidth = 1.5; const x = r() * l; const y = r() * hh; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y - 5 - r() * 8); g.stroke(); } },
  17: (g, l, hh, r) => {                                          // marbre blanc veine
    g.fillStyle = "#F3F0EA"; g.fillRect(0, 0, l, hh);
    for (let k = 0; k < 9; k++) { g.strokeStyle = `rgba(110,110,120,${0.18 + r() * 0.25})`; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * l; let y = 0; g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (r() - 0.5) * 70; y += hh / 8; g.lineTo(x, y); } g.stroke(); }
    grain(g, l, hh, 5000, r, 0.05);
  },
  19: (g, l, hh, r) => {                                          // eau de piscine : bleu clair, petites vaguelettes
    g.fillStyle = "rgba(56,189,248,0.55)"; g.fillRect(0, 0, l, hh);
    g.strokeStyle = "rgba(255,255,255,0.45)"; g.lineWidth = Math.max(1, l / 40);
    for (let i = 0; i < 6; i++) { const y = (i + r() * 0.6) * hh / 6; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(l * 0.3, y - hh * 0.05, l * 0.6, y + hh * 0.05, l, y); g.stroke(); }
  },
  18: (g, l, hh, r) => { const d = g.createLinearGradient(0, 0, l, hh); d.addColorStop(0, "#F7D96B"); d.addColorStop(0.5, "#C99B22"); d.addColorStop(1, "#F2CE55"); g.fillStyle = d; g.fillRect(0, 0, l, hh); grain(g, l, hh, 3000, r, 0.1); },
};

// un tissu « wax » : un motif africain repete (cercles en eventail, losanges, feuilles)
function wax(g, l, hh, fond, clair, accent, sorte) {
  g.fillStyle = fond;
  g.fillRect(0, 0, l, hh);
  const N = 4;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const cx = ((i + 0.5) * l) / N;
    const cy = ((j + 0.5) * hh) / N;
    const R = l / N / 2 - 3;
    if (sorte === 0) {
      for (let k = 4; k > 0; k--) { g.fillStyle = k % 2 ? clair : accent; g.beginPath(); g.arc(cx, cy, (R * k) / 4, 0, 7); g.fill(); }
    } else if (sorte === 1) {
      g.fillStyle = clair; g.beginPath(); g.moveTo(cx, cy - R); g.lineTo(cx + R, cy); g.lineTo(cx, cy + R); g.lineTo(cx - R, cy); g.fill();
      g.fillStyle = accent; g.beginPath(); g.moveTo(cx, cy - R / 2); g.lineTo(cx + R / 2, cy); g.lineTo(cx, cy + R / 2); g.lineTo(cx - R / 2, cy); g.fill();
    } else {
      g.fillStyle = clair; g.beginPath(); g.ellipse(cx, cy, R * 0.45, R, (i + j) % 2 ? 0.6 : -0.6, 0, 7); g.fill();
      g.strokeStyle = accent; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - R * 0.5, cy + R * 0.5); g.lineTo(cx + R * 0.5, cy - R * 0.5); g.stroke();
    }
  }
}

// [rugosite, metal, transparence]
const PROPRIETES = { 1: [1, 0], 2: [0.9, 0], 3: [0.95, 0], 4: [0.8, 0], 5: [0.7, 0], 6: [0.05, 0.1, 1], 7: [0.45, 0.6], 8: [0.15, 0.05], 9: [0.85, 0], 10: [0.85, 0], 11: [0.85, 0], 12: [0.75, 0], 13: [0.75, 0], 14: [0.8, 0], 15: [0.4, 0, 0, 1], 16: [1, 0], 17: [0.18, 0.05], 18: [0.25, 0.9], 19: [0.05, 0.1, 1] };

const cache = new Map();
export const materiauBloc = (type) => materiau(type);
function materiau(type) {
  if (cache.has(type)) return cache.get(type);
  const dessin = DESSINS[type];
  const [rug = 0.9, metal = 0, verre = 0, lumiere = 0] = PROPRIETES[type] || [];
  const r = tirage(type * 977);
  const map = toile((g, l, hh) => dessin(g, l, hh, r));
  // une lampe brille d'elle-meme (lumineux() : halo la nuit par le post-traitement) ; le reste suit la qualite (matiere())
  const m = lumiere ? lumineux({ map, vertexColors: true }) : matiere(moteurCourant, {
    map, vertexColors: true, roughness: rug, metalness: metal,
    ...(verre ? { transparent: true, depthWrite: false, side: DoubleSide, envMapIntensity: 1.4 } : {}),
  });
  m.userData.lumiere = Boolean(lumiere);
  cache.set(type, m);
  return m;
}
export const materiauxLumineux = () => [...cache.values()].filter((m) => m.userData.lumiere);
// un materiau lumineux (lampes) cree ailleurs (maison-archi.js) : il s'allume la nuit comme les autres
export const enregistrerLumineux = (cle, mat) => { mat.userData.lumiere = true; cache.set(cle, mat); return mat; };

// ---------------------------------------------------------------- la geometrie (faces visibles + occlusion ambiante)
const AXES = [
  // normale, 4 coins (tournes pour que la face soit vue de l'exterieur), axe u, axe v, sens d'ombre
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], u: [0, 0, 1], v: [0, 1, 0], ombre: 0.9 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], u: [0, 0, 1], v: [0, 1, 0], ombre: 0.82 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], u: [1, 0, 0], v: [0, 0, 1], ombre: 1 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], u: [1, 0, 0], v: [0, 0, 1], ombre: 0.6 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], u: [1, 0, 0], v: [0, 1, 0], ombre: 0.94 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], u: [1, 0, 0], v: [0, 1, 0], ombre: 0.78 },
];
const AO = [0.5, 0.68, 0.85, 1];

// Construit la maison : blocs = Map("x,y,z" -> type), (ox, oy, oz) = le coin de la parcelle dans le monde.
// `sans` (facultatif) : une fonction (x, y, z, type) -> vrai pour les blocs que l'on ne dessine pas ici (maison-archi.js les dessine en vrai).
export function construireMaisonReelle(blocs, ox, oy, oz, meuble, N, HMAX, sans = null) {
  const g = new Group();
  const cle = (x, y, z) => `${x},${y},${z}`;
  const plein = (x, y, z) => { const t = blocs.get(cle(x, y, z)); return Boolean(t && Vie.BLOCS[t] && !Vie.BLOCS[t].verre); };
  const seaux = new Map();
  for (const [k, t] of blocs) {
    const [x, y, z] = k.split(",").map(Number);
    if (Vie.MEUBLES[t]) {
      const mb = meuble(t);
      mb.userData.meuble = true;                // (maison.js : un meuble n'est dessine que de pres, voir majVisibilite)
      mb.position.set(ox + x + 0.5, oy + y, oz + z + 0.5);
      mb.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(mb);
      continue;
    }
    const d = Vie.BLOCS[t];
    if (!d || sans?.(x, y, z, t)) continue;
    if (!seaux.has(t)) seaux.set(t, { p: [], n: [], c: [], uv: [], i: [] });
    const s = seaux.get(t);
    for (const f of AXES) {
      const vx = x + f.n[0]; const vy = y + f.n[1]; const vz = z + f.n[2];
      if (plein(vx, vy, vz)) continue;
      if (d.verre && blocs.get(cle(vx, vy, vz)) === t) continue;
      if (f.n[1] === -1 && y === 0) continue;
      const k0 = s.p.length / 3;
      f.c.forEach((c, idx) => {
        s.p.push(ox + x + c[0], oy + y + c[1], oz + z + c[2]);
        s.n.push(...f.n);
        // occlusion ambiante du sommet : les deux cases voisines sur la face et le coin
        const a = [c[0] * 2 - 1, c[1] * 2 - 1, c[2] * 2 - 1];
        const du = f.u.map((q, i) => (q ? a[i] : 0)).reduce((p, q) => p + q, 0);
        const dv = f.v.map((q, i) => (q ? a[i] : 0)).reduce((p, q) => p + q, 0);
        const bx = vx + f.u[0] * du + 0; const by = vy + f.u[1] * du; const bz = vz + f.u[2] * du;
        const s1 = plein(bx, by, bz) ? 1 : 0;
        const s2 = plein(vx + f.v[0] * dv, vy + f.v[1] * dv, vz + f.v[2] * dv) ? 1 : 0;
        const cc = plein(bx + f.v[0] * dv, by + f.v[1] * dv, bz + f.v[2] * dv) ? 1 : 0;
        const ao = d.verre ? 3 : s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
        const lum = d.lum ? 1 : AO[ao] * f.ombre;
        s.c.push(lum, lum, lum);
        // le texte se prolonge d'un bloc a l'autre : l'u, v sont les coordonnees dans le monde (en metres)
        const wx = x + c[0]; const wy = y + c[1]; const wz = z + c[2];
        s.uv.push(f.u[0] * wx + f.u[1] * wy + f.u[2] * wz, f.v[0] * wx + f.v[1] * wy + f.v[2] * wz);
        void idx;
      });
      // pour que l'ombrage du coin ne forme pas un « Z » : on coupe le quad selon la diagonale la plus claire
      const cs = s.c;
      const a0 = cs[(k0 + 0) * 3]; const a1 = cs[(k0 + 1) * 3]; const a2 = cs[(k0 + 2) * 3]; const a3 = cs[(k0 + 3) * 3];
      if (a0 + a2 > a1 + a3) s.i.push(k0, k0 + 1, k0 + 2, k0, k0 + 2, k0 + 3); else s.i.push(k0 + 1, k0 + 2, k0 + 3, k0 + 1, k0 + 3, k0);
    }
  }
  for (const [t, s] of seaux) {
    if (!s.i.length) continue;
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(s.p), 3));
    geo.setAttribute("normal", new BufferAttribute(new Float32Array(s.n), 3));
    geo.setAttribute("color", new BufferAttribute(new Float32Array(s.c), 3));
    geo.setAttribute("uv", new BufferAttribute(new Float32Array(s.uv), 2));
    geo.setIndex(s.i);
    geo.computeBoundingSphere();
    const mesh = new Mesh(geo, materiau(t));
    mesh.castShadow = !Vie.BLOCS[t].verre;
    mesh.receiveShadow = true;
    mesh.userData.reel = true;
    g.add(mesh);
  }
  return g;
}

// Les petits details d'une maison finie, autour de la parcelle : une haie basse devant, une allee dallee, une boite aux
// lettres, une lampe de jardin. (ox, oz) : le coin de la parcelle ; N : son cote.
export function decorMaisonReelle(ox, oy, oz, N) {
  const g = new Group();
  const hr = tirage(oz * 31 + ox);
  const matHaie = matiere(moteurCourant, { color: "#2F6D2B", roughness: 0.95 });
  const matDalle = matiere(moteurCourant, { color: "#B9B2A6", roughness: 0.9 });
  const matMetal = matiere(moteurCourant, { color: "#374151", roughness: 0.5, metalness: 0.5 });
  // la haie, des deux cotes de l'allee, devant (cote sud : z = N)
  for (let i = 0; i < N; i++) {
    if (i >= N / 2 - 1 && i <= N / 2) continue;
    const h = new Mesh(new SphereGeometry(0.48, 8, 6), matHaie);
    h.scale.set(1, 0.85 + hr() * 0.25, 0.8);
    h.position.set(ox + i + 0.5, oy + 0.4, oz + N + 0.35);
    h.castShadow = true;
    h.receiveShadow = true;
    g.add(h);
  }
  // l'allee : des dalles jusqu'a la porte
  for (let k = 0; k < 2; k++) {
    const d = new Mesh(new BoxGeometry(1.6, 0.04, 0.6), matDalle);
    d.position.set(ox + N / 2, oy + 0.02, oz + N + 0.3 + k * 0.75);
    d.receiveShadow = true;
    g.add(d);
  }
  // la boite aux lettres et la lampe de jardin
  const bal = new Mesh(new BoxGeometry(0.3, 0.22, 0.2), matiere(moteurCourant, { color: "#F59E0B", roughness: 0.6 }));
  bal.position.set(ox + 0.3, oy + 1.0, oz + N + 0.3);
  const pied = new Mesh(new CylinderGeometry(0.03, 0.03, 1.0, 6), matMetal);
  pied.position.set(ox + 0.3, oy + 0.5, oz + N + 0.3);
  g.add(bal, pied);
  const mat = new CylinderGeometry(0.04, 0.05, 1.4, 6);
  const lampadaire = new Mesh(mat, matMetal);
  lampadaire.position.set(ox + N - 0.4, oy + 0.7, oz + N + 0.4);
  const globe = new Mesh(new SphereGeometry(0.16, 10, 8), lumineux({ color: "#FFE9A8" }));
  globe.position.set(ox + N - 0.4, oy + 1.5, oz + N + 0.4);
  globe.userData.lampeJardin = true;
  g.add(lampadaire, globe);
  return g;
}
