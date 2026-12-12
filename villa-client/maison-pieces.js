// Les PIECES d'architecture d'une maison (I3) : toit en pente, porte qui s'ouvre, fenetre a cadre, escalier, balcon, cloture.
// Chacune tient dans une case de 1 m et se tourne dans 4 sens (le sens est dans le type pose : voir Vie.PIECES / pieceDe).
// Repere d'une piece (sens 0), dans sa case : x vers l'est, z vers le SUD (la facade de la maison), y vers le haut.
//   toit : haut au nord (z = 0), bas au sud · escalier : monte vers le nord · balcon : colle au mur nord, rambarde sur les 3 autres
//   cotes · porte et fenetre : dans le plan du mur (ligne est-ouest) · cloture : ligne est-ouest.
// Le sens n tourne la piece de n quarts de tour autour de son centre.
// Style : la couleur des toits et des bois suit la ville jouee (afrique, neige, asie, ameriques) par les couleurs des sommets,
// sur des textures partagees avec les blocs (maison-reel.js). Matieres par matiere() de graphisme.js (legere en economie).
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Group, Mesh, RepeatWrapping, SRGBColorSpace } from "three";
import * as Vie from "../lib/jeux/vie.js";
import { lireMoteur, materiauBloc } from "./maison-reel.js";
import { matiere } from "./graphisme.js";

// ---------------------------------------------------------------- le style de chaque ville
const STYLES = {
  afrique: { toit: [0.86, 0.42, 0.3], bois: [1, 0.95, 0.9], pierre: [1, 0.97, 0.9] },       // tuiles de terre cuite, bois chaud
  neige: { toit: [0.34, 0.38, 0.45], bois: [0.7, 0.6, 0.55], pierre: [0.9, 0.93, 0.98] },     // ardoise, bois sombre
  asie: { toit: [0.27, 0.33, 0.42], bois: [0.85, 0.55, 0.45], pierre: [0.95, 0.94, 0.9] },     // tuiles gris-bleu, bois laque
  ameriques: { toit: [0.45, 0.33, 0.25], bois: [1, 0.88, 0.75], pierre: [0.93, 0.92, 0.9] },   // bardeaux bruns
};
let style = STYLES.afrique;
export const reglerStyleVille = (ville) => { style = STYLES[ville] || STYLES.afrique; };

// ---------------------------------------------------------------- les sols : la hauteur que la piece offre a un point de sa case
// (fx, fz) : le point dans la case, de 0 a 1, en coordonnees du MONDE ; on le ramene au repere de la piece (sens 0).
const tourne = (px, pz) => [1 - pz, px];            // un quart de tour (le sens +1)
const detourne = (px, pz) => [pz, 1 - px];          // son inverse
export function versPiece(fx, fz, sens) {
  let p = [fx, fz];
  for (let i = 0; i < sens; i++) p = detourne(p[0], p[1]);
  return p;
}
// la hauteur du plancher d'une piece (en metres au-dessus de sa case), ou null si elle n'en offre pas
export function solDePiece(def, sens, fx, fz) {
  if (def.sol === undefined) return null;
  if (typeof def.sol === "number") return def.sol;
  const [, pz] = versPiece(fx, fz, sens);
  if (def.forme === "toit") return Math.max(0, Math.min(1, 1 - pz));                         // une rampe lisse
  if (def.forme === "escalier") { const j = Math.min(3, Math.max(0, Math.floor(pz * 4))); return (4 - j) / 4; }   // quatre marches de 25 cm
  return null;
}

// ---------------------------------------------------------------- un petit constructeur de geometrie (un maillage par matiere)
const sous = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norme = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

class Seau {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; }
  // un quadrilatere (4 coins dans l'ordre du contour), tourne pour regarder vers `dehors` ; texture continue en metres
  quad(p0, p1, p2, p3, dehors, couleur) {
    let q = [p0, p1, p2, p3];
    let n = norme(croix(sous(q[1], q[0]), sous(q[2], q[0])));
    if (scal(n, dehors) < 0) { q = [p0, p3, p2, p1]; n = [-n[0], -n[1], -n[2]]; }
    const u = norme(sous(q[1], q[0]));
    const v = norme(croix(n, u));
    const pt = (a) => { this.p.push(...a); this.n.push(...n); this.c.push(...couleur); this.uv.push(scal(sous(a, q[0]), u), scal(sous(a, q[0]), v)); };
    for (const i of [0, 1, 2, 0, 2, 3]) pt(q[i]);
  }
  tri(p0, p1, p2, dehors, couleur) {
    let q = [p0, p1, p2];
    let n = norme(croix(sous(q[1], q[0]), sous(q[2], q[0])));
    if (scal(n, dehors) < 0) { q = [p0, p2, p1]; n = [-n[0], -n[1], -n[2]]; }
    const u = norme(sous(q[1], q[0]));
    const v = norme(croix(n, u));
    for (const a of q) { this.p.push(...a); this.n.push(...n); this.c.push(...couleur); this.uv.push(scal(sous(a, q[0]), u), scal(sous(a, q[0]), v)); }
  }
}

// une case : place les points dans le MONDE (rotation du sens autour du centre de la case)
function contexte(seaux, ox, oy, oz, x, y, z, sens) {
  const monde = ([a, b, c]) => { let p = [a, c]; for (let i = 0; i < sens; i++) p = tourne(p[0], p[1]); return [ox + x + p[0], oy + y + b, oz + z + p[1]]; };
  const centre = monde([0.5, 0.5, 0.5]);
  const dehors = (a) => sous(a, centre);
  const seau = (cle) => seaux.get(cle) || seaux.set(cle, new Seau()).get(cle);
  // une boite (repere de la piece) : 6 faces
  const boite = (cle, x0, y0, z0, x1, y1, z1, couleur) => {
    const s = seau(cle);
    const P = (a, b, c) => monde([a, b, c]);
    const f = [
      [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)],
      [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], [P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)],
      [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)],
    ];
    const bc = P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    for (const q of f) s.quad(q[0], q[1], q[2], q[3], sous([(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, (q[0][2] + q[2][2]) / 2], bc), couleur);
  };
  return { monde, dehors, seau, boite, centre };
}

const TEINTE = (base, k) => [base[0] * k, base[1] * k, base[2] * k];
const BLANC = [0.97, 0.97, 0.95];

// ---------------------------------------------------------------- une matiere de piece (cache)
const mats = new Map();
const tuiles = () => {
  const l = lireMoteur()?.qualite === "economie" ? 64 : 128;
  const c = document.createElement("canvas"); c.width = c.height = l;
  const g = c.getContext("2d");
  g.fillStyle = "#B8B8B8"; g.fillRect(0, 0, l, l);
  const R = 4; const H = l / R;
  for (let j = 0; j < R; j++) for (let i = -1; i < R; i++) {                                    // rangees de tuiles (ecailles), 25 cm chacune
    const x = i * H + (j % 2 ? H / 2 : 0); const y = j * H;
    g.fillStyle = `rgb(${215 + ((i * 7 + j * 13) % 30)},${215 + ((i * 11 + j * 5) % 30)},${215 + ((i * 3 + j * 9) % 30)})`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + H, y); g.lineTo(x + H, y + H * 0.7); g.quadraticCurveTo(x + H / 2, y + H * 1.15, x, y + H * 0.7); g.fill();
    g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1.5; g.stroke();
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4;
  return t;
};
function matierePiece(cle) {
  if (mats.has(cle)) return mats.get(cle);
  let m;
  if (cle === "tuile") m = matiere(lireMoteur(), { map: tuiles(), vertexColors: true, roughness: 0.75 });
  else if (cle === "verre") m = matiere(lireMoteur(), { color: "#BFE3F0", transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.1, side: DoubleSide, depthWrite: false });
  else if (cle === "metal") m = matiere(lireMoteur(), { color: "#2B2F36", roughness: 0.5, metalness: 0.5 });
  else m = materiauBloc(Number(cle));                                                           // 4 : bois, 5 : beton blanc (cadres, dalles)
  mats.set(cle, m);
  return m;
}

// ---------------------------------------------------------------- les formes (repere sens 0)
const FORMES = {
  toit(c) {
    const s = c.seau("tuile"); const k = style.toit;
    const A = c.monde([0, 0, 1]); const B = c.monde([1, 0, 1]); const C = c.monde([1, 1, 0]); const D = c.monde([0, 1, 0]);
    s.quad(A, B, C, D, c.dehors(c.monde([0.5, 1.2, 0.3])), k);                                                                           // le pan de toit
    const bas = c.monde([0, 0, 0]); const bas2 = c.monde([1, 0, 0]);
    s.quad(bas, bas2, C, D, c.dehors(c.monde([0.5, 0.5, -0.4])), TEINTE(k, 0.8));                                                         // le pignon nord (mur plein)
    s.tri(c.monde([0, 0, 0]), c.monde([0, 0, 1]), c.monde([0, 1, 0]), c.dehors(c.monde([-0.5, 0.3, 0.4])), TEINTE(k, 0.7));                // le flanc ouest
    s.tri(c.monde([1, 0, 0]), c.monde([1, 0, 1]), c.monde([1, 1, 0]), c.dehors(c.monde([1.5, 0.3, 0.4])), TEINTE(k, 0.7));                 // le flanc est
    s.quad(c.monde([0, 0, 0]), c.monde([1, 0, 0]), c.monde([1, 0, 1]), c.monde([0, 0, 1]), [0, -1, 0], TEINTE(k, 0.55));    // le dessous
  },
  escalier(c) {
    const k = [style.bois[0], style.bois[1], style.bois[2]];
    for (let j = 0; j < 4; j++) c.boite("4", 0, 0, j / 4, 1, (4 - j) / 4, (j + 1) / 4, TEINTE(k, 0.95 - j * 0.03));
  },
  balcon(c) {
    const k = style.pierre; const b = style.bois;
    c.boite("5", 0, 0, 0, 1, 0.15, 1, k);                                                                                    // la dalle
    const r = TEINTE(b, 0.9);
    for (const [x0, x1, z0, z1] of [[0, 0.06, 0, 1], [0.94, 1, 0, 1], [0, 1, 0.94, 1]]) c.boite("4", x0, 0.15, z0, x1, 1.0, z1, r);         // la rambarde (3 cotes, pleine : simple et lisible)
    c.boite("5", 0, 0.95, 0, 0.1, 1.04, 1, k); c.boite("5", 0.9, 0.95, 0, 1, 1.04, 1, k); c.boite("5", 0, 0.95, 0.9, 1, 1.04, 1, k);         // la main courante
  },
  cloture(c) {
    const r = style.bois;
    c.boite("4", 0, 0.28, 0.46, 1, 0.36, 0.54, TEINTE(r, 0.85)); c.boite("4", 0, 0.66, 0.46, 1, 0.74, 0.54, TEINTE(r, 0.85));
    for (const x of [0, 0.94]) c.boite("4", x, 0, 0.44, x + 0.06, 1.0, 0.56, TEINTE(r, 0.75));
    for (let i = 0; i < 5; i++) c.boite("4", 0.1 + i * 0.17, 0, 0.5 - 0.03, 0.18 + i * 0.17, 0.9, 0.5 + 0.03, r);
  },
  fenetre(c) {
    const k = BLANC; const e = 0.09;
    c.boite("5", 0, 0, 0.4, 1, e, 0.6, k); c.boite("5", 0, 1 - e, 0.4, 1, 1, 0.6, k);                                        // traverses basse et haute
    c.boite("5", 0, 0, 0.4, e, 1, 0.6, k); c.boite("5", 1 - e, 0, 0.4, 1, 1, 0.6, k);                                        // montants
    c.boite("5", 0.5 - 0.03, 0, 0.45, 0.5 + 0.03, 1, 0.55, k); c.boite("5", 0, 0.5 - 0.03, 0.45, 1, 0.5 + 0.03, 0.55, k);    // croisillons
    c.boite("5", -0.02, 0, 0.55, 1.02, 0.07, 0.72, style.pierre);                                                            // l'appui de fenetre, en saillie au sud
    const s = c.seau("verre");
    s.quad(c.monde([e, e, 0.5]), c.monde([1 - e, e, 0.5]), c.monde([1 - e, 1 - e, 0.5]), c.monde([e, 1 - e, 0.5]), c.dehors(c.monde([0.5, 0.5, 2])), [1, 1, 1]);
  },
  porte(c) {                                                                                                                   // l'encadrement (le battant est a part : il tourne)
    const k = TEINTE(style.bois, 0.8);
    c.boite("4", 0, 0, 0.38, 0.07, 2, 0.62, k); c.boite("4", 0.93, 0, 0.38, 1, 2, 0.62, k); c.boite("4", 0, 1.93, 0.38, 1, 2, 0.62, k);
    c.boite("5", 0, 0, 0.3, 1, 0.03, 0.7, style.pierre);                                                                      // le seuil
  },
};

// ---------------------------------------------------------------- le battant d'une porte : un pivot sur le montant ouest
function battant(ox, oy, oz, x, y, z, sens) {
  const pivot = new Group();
  const seaux = new Map();
  const c = contexte(seaux, 0, 0, 0, 0, 0, 0, 0);                                                                          // dessine dans le repere du pivot, puis oriente le groupe
  c.boite("4", 0, 0.03, -0.03, 0.86, 1.93, 0.03, TEINTE(style.bois, 1));                                                   // le battant (x de 0 a 0.86 a partir du pivot)
  c.boite("metal", 0.74, 0.95, -0.06, 0.8, 1.02, 0.06, [1, 1, 1]);                                                         // la poignee
  for (const [cle, s] of seaux) { const m = new Mesh(geometrie(s), matierePiece(cle)); m.castShadow = true; m.receiveShadow = true; pivot.add(m); }
  const racine = new Group();
  racine.add(pivot);
  pivot.position.set(0.07 - 0.5, 0, 0);                                                                                      // la charniere : montant ouest, dans le repere centre sur la case
  racine.position.set(ox + x + 0.5, oy + y, oz + z + 0.5);
  racine.rotation.y = -sens * Math.PI / 2;
  racine.userData.sansOmbre = false;
  return { racine, pivot };
}

function geometrie(s) {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(s.p), 3));
  geo.setAttribute("normal", new BufferAttribute(new Float32Array(s.n), 3));
  geo.setAttribute("color", new BufferAttribute(new Float32Array(s.c.length ? s.c : s.p.map(() => 1)), 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(s.uv), 2));
  geo.computeBoundingSphere();
  return geo;
}

// Dessine toutes les pieces d'une maison : blocs = Map("x,y,z" -> type), (ox, oy, oz) = le coin de la parcelle dans le monde.
// Retourne un groupe ; userData.portes : les battants (maison.js les ouvre quand on approche).
export function construirePieces(blocs, ox, oy, oz) {
  const g = new Group();
  const seaux = new Map();
  const portes = [];
  for (const [k, t] of blocs) {
    const pc = Vie.pieceDe(t);
    if (!pc) continue;
    const [x, y, z] = k.split(",").map(Number);
    const forme = FORMES[pc.def.forme];
    if (!forme) continue;
    forme(contexte(seaux, ox, oy, oz, x, y, z, pc.sens));
    if (pc.def.forme === "porte") { const b = battant(ox, oy, oz, x, y, z, pc.sens); g.add(b.racine); portes.push({ ...b, x: ox + x + 0.5, z: oz + z + 0.5, ouverture: 0 }); }
  }
  for (const [cle, s] of seaux) {
    if (!s.p.length) continue;
    const m = new Mesh(geometrie(s), matierePiece(cle));
    m.castShadow = cle !== "verre";
    m.receiveShadow = true;
    m.userData.piece = true;
    g.add(m);
  }
  g.userData.portes = portes;
  return g;
}

// L'ouverture des portes : le battant tourne de 95 degres quand quelqu'un (le joueur) est a moins de 2,2 m, se referme sinon.
export function animerPortes(groupes, px, pz, dt = 1 / 60) {
  for (const g of groupes) for (const p of g.userData.portes || []) {
    const proche = Math.hypot(p.x - px, p.z - pz) < 2.2;
    const cible = proche ? 1 : 0;
    p.ouverture += Math.sign(cible - p.ouverture) * Math.min(Math.abs(cible - p.ouverture), dt * 3);        // ~0,33 s pour ouvrir
    p.pivot.rotation.y = p.ouverture * (95 * Math.PI) / 180;
  }
}
