// Les voitures et les motos du grand catalogue (lib/jeux/vehicules-luxe.js), dessinees ici sans aucun fichier a charger.
// Une voiture = son PROFIL vu de cote (capot, pare-brise, toit, lunette, coffre, avec les passages de roues decoupes)
// extrude sur sa largeur et arrondi, plus une « serre » vitree, des roues a rayons, des phares, des feux, et les details
// de sa silhouette (aileron, entrees d'air, calandre chromee, roue de secours, pont en bois...). Les pieces fixes sont fondues
// par matiere (4 a 6 appels de dessin par voiture) : des dizaines de voitures garees restent fluides sur un telephone.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, Euler, PlaneGeometry, Points, PointsMaterial, Quaternion, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { reflets } from "./rendu.js";

// les reflets du ciel (calcules par monde.js en qualite haute, voir rendu.js) : la peinture vernie et le chrome les renvoient
let ENV = null;

// La peinture : un vernis (clearcoat) par-dessus la teinte, comme une vraie carrosserie. Finitions de l'atelier :
// brillant, metallise, nacre (reflets changeants), mat, chrome.
export function peinture(couleur, finition = "brillant") {
  ENV = reflets.ciel;
  const base = { color: couleur, envMap: ENV, envMapIntensity: 1 };
  const sansCiel = !ENV;
  if (finition === "mat") return new MeshPhysicalMaterial({ ...base, roughness: 0.78, metalness: 0.05, clearcoat: 0 });
  if (finition === "chrome") return new MeshPhysicalMaterial({ ...base, color: new Color(couleur).lerp(new Color("#FFFFFF"), 0.45), roughness: 0.06, metalness: sansCiel ? 0.55 : 1, clearcoat: 1, clearcoatRoughness: 0.02 });
  if (finition === "metal") return new MeshPhysicalMaterial({ ...base, roughness: 0.32, metalness: sansCiel ? 0.45 : 0.8, clearcoat: 1, clearcoatRoughness: 0.06 });
  if (finition === "nacre") return new MeshPhysicalMaterial({ ...base, roughness: 0.22, metalness: sansCiel ? 0.35 : 0.55, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 620] });
  return new MeshPhysicalMaterial({ ...base, roughness: 0.38, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 });
}
// les vitres : assez claires pour voir l'interieur et le conducteur (comme dans les jeux de ville), plus sombres si teintees
const OPACITE_VITRES = [0.32, 0.5, 0.7, 0.88];
function vitre(niveau = 0) {
  return new MeshPhysicalMaterial({ color: niveau >= 2 ? "#0A1018" : "#22313F", roughness: 0.03, metalness: 0.1, envMap: ENV, envMapIntensity: 1.3, transparent: true, opacity: OPACITE_VITRES[niveau] ?? 0.32, depthWrite: false });
}

// ---------------------------------------------------------------- l'atelier : des pieces posees, fondues par matiere a la fin
class Atelier {
  constructor(couleur, perso = {}, interieur = {}, partage = null) {
    this.pieces = {};
    this.m = new Matrix4();
    if (partage) { this.mats = partage; return; }
    this.mats = {
      caisse: peinture(perso.peinture || couleur, perso.finition),
      vitre: vitre(perso.vitres),
      jante: new MeshStandardMaterial({ color: perso.jantes || "#C9CED6", roughness: 0.2, metalness: ENV ? 0.9 : 0.5, envMap: ENV }),
      siege: new MeshStandardMaterial({ color: interieur.siege || "#1A1B1E", roughness: 0.7 }),
      surpiqure: new MeshStandardMaterial({ color: interieur.fil || "#C8102E", roughness: 0.6 }),
      tableau: new MeshStandardMaterial({ color: interieur.tableau || "#16181C", roughness: 0.55 }),
      ciel: new MeshStandardMaterial({ color: interieur.ciel || "#2A2C31", roughness: 0.9 }),
      noir: new MeshStandardMaterial({ color: "#121418", roughness: 0.75 }),
      carbone: new MeshStandardMaterial({ color: "#1C1F24", roughness: 0.35, metalness: 0.4 }),
      chrome: new MeshStandardMaterial({ color: "#DDE2E8", roughness: 0.1, metalness: ENV ? 1 : 0.6, envMap: ENV }),
      or: new MeshStandardMaterial({ color: "#E0B43A", roughness: 0.2, metalness: 1 }),
      bois: new MeshStandardMaterial({ color: "#8B4A22", roughness: 0.35, metalness: 0.1 }),
      cuir: new MeshStandardMaterial({ color: "#E8DCC4", roughness: 0.6 }),
      blanc: new MeshStandardMaterial({ color: "#F4F5F7", roughness: 0.4 }),
      rouge: new MeshStandardMaterial({ color: "#C81E1E", roughness: 0.4, metalness: 0.2 }),
      jaune: new MeshStandardMaterial({ color: "#FACC15", roughness: 0.35, metalness: 0.3 }),
    };
    this.pieces = {};
    this.m = new Matrix4();
  }
  poser(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0, s = null) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    this.m.compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), s || new Vector3(1, 1, 1));
    g.applyMatrix4(this.m);
    for (const n of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(n)) g.deleteAttribute(n);
    (this.pieces[mat] = this.pieces[mat] || []).push(g);
  }
  boite(mat, l, h, p, x, y, z, rx = 0, ry = 0, rz = 0) { this.poser(mat, new BoxGeometry(l, h, p), x, y, z, rx, ry, rz); }
  cyl(mat, r1, r2, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 14) { this.poser(mat, new CylinderGeometry(r1, r2, h, seg), x, y, z, rx, ry, rz); }
  // une barre de (a) a (b) : montants de pare-brise, arceaux, cadres
  barre(mat, r, a, b) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const L = d.length();
    const geo = new CylinderGeometry(r, r, L, 8);
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
    const g = geo.toNonIndexed();
    this.m.compose(new Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new Vector3(1, 1, 1));
    g.applyMatrix4(this.m);
    (this.pieces[mat] = this.pieces[mat] || []).push(g);
  }
  finir(g) {
    for (const [mat, geos] of Object.entries(this.pieces)) {
      const fondue = mergeGeometries(geos, false);
      if (!fondue) continue;
      const o = new Mesh(fondue, this.mats[mat]);
      o.castShadow = mat !== "vitre";
      o.receiveShadow = mat === "caisse";
      g.add(o);
    }
    this.pieces = {};
  }
}

// un profil (points [z, y]) extrude sur la largeur `w`, centre, arrondi ; il regarde +z
function extruder(pts, w, arrondi = 0.08) {
  const s = new Shape();
  pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  const geo = new ExtrudeGeometry(s, { depth: Math.max(0.05, w - arrondi * 2), bevelEnabled: true, bevelThickness: arrondi, bevelSize: arrondi * 0.8, bevelSegments: 3, curveSegments: 6 });
  geo.rotateY(-Math.PI / 2);                              // x du profil -> z de la voiture ; l'epaisseur -> x
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  geo.translate(-(b.min.x + b.max.x) / 2, 0, 0);
  return geo;
}

// ---------------------------------------------------------------- les silhouettes (cotes en metres, l'avant en +z)
// L longueur, W largeur, H hauteur du toit, garde (bas de caisse), r rayon des roues, ess [essieu avant, essieu arriere],
// nez (hauteur du bout du capot), capot (base du pare-brise, en zP), toit [debut, fin], zL (base de la lunette, a hauteur
// coffre), queue (hauteur de la poupe). haut : des points du dessus (capot bombe, ailes) ; ouverte : sans toit.
const FORMES = {
  citadine: { L: 3.9, W: 1.74, H: 1.5, garde: 0.17, r: 0.31, ess: [1.25, -1.25], nez: 0.72, capot: 0.95, zP: 1.0, toit: [0.5, -1.5], zL: -1.86, coffre: 1.02, queue: 1.0, phares: "rect" },
  berline: { L: 4.8, W: 1.86, H: 1.45, garde: 0.17, r: 0.33, ess: [1.45, -1.4], nez: 0.74, capot: 0.97, zP: 0.95, toit: [0.38, -0.95], zL: -1.55, coffre: 1.04, queue: 1.0, phares: "rect" },
  coccinelle: { L: 4.1, W: 1.6, H: 1.5, garde: 0.2, r: 0.33, ess: [1.2, -1.2], nez: 0.6, capot: 0.86, zP: 0.7, toit: [0.25, -0.45], zL: -1.4, coffre: 0.92, queue: 0.5, phares: "rond", haut: [[1.55, 0.78], [1.2, 0.83]], bas: [[-1.85, 0.62], [-2.02, 0.42]], ailes: true },
  pickup: { L: 5.3, W: 1.9, H: 1.85, garde: 0.3, r: 0.4, ess: [1.65, -1.55], nez: 1.0, capot: 1.2, zP: 1.25, toit: [0.8, -0.55], zL: -0.7, coffre: 1.2, queue: 1.2, phares: "rect", benne: true },
  suv: { L: 5.0, W: 2.0, H: 1.86, garde: 0.32, r: 0.43, ess: [1.55, -1.5], nez: 1.05, capot: 1.25, zP: 1.25, toit: [0.85, -2.15], zL: -2.38, coffre: 1.32, queue: 1.28, phares: "rect", barres: true },
  suvcarre: { L: 4.9, W: 1.95, H: 1.97, garde: 0.32, r: 0.42, ess: [1.45, -1.45], nez: 1.15, capot: 1.3, zP: 1.18, toit: [1.05, -2.3], zL: -2.42, coffre: 1.36, queue: 1.36, phares: "rond", carre: true, secours: true, barres: true },
  suvsport: { L: 5.1, W: 2.02, H: 1.66, garde: 0.25, r: 0.44, ess: [1.55, -1.5], nez: 0.92, capot: 1.12, zP: 1.0, toit: [0.45, -1.25], zL: -2.3, coffre: 1.2, queue: 1.15, phares: "fin", entrees: true },
  suvluxe: { L: 5.35, W: 2.0, H: 1.86, garde: 0.3, r: 0.45, ess: [1.7, -1.6], nez: 1.18, capot: 1.33, zP: 1.15, toit: [0.8, -2.25], zL: -2.58, coffre: 1.36, queue: 1.32, phares: "fin", calandre: "temple", statuette: true },
  muscle: { L: 4.8, W: 1.92, H: 1.38, garde: 0.17, r: 0.36, ess: [1.5, -1.4], nez: 0.84, capot: 1.0, zP: 0.55, toit: [-0.15, -0.95], zL: -1.85, coffre: 1.03, queue: 1.0, phares: "rond", ecope: true, bandes: true },
  rennwerk: { L: 4.55, W: 1.9, H: 1.3, garde: 0.13, r: 0.36, ess: [1.35, -1.3], nez: 0.62, capot: 0.84, zP: 0.65, toit: [0.05, -0.6], zL: -1.95, coffre: 0.96, queue: 0.92, phares: "rond", haut: [[2.0, 0.78], [1.4, 0.88]], aileron: "becquet" },
  gt: { L: 4.85, W: 1.96, H: 1.3, garde: 0.14, r: 0.37, ess: [1.6, -1.35], nez: 0.72, capot: 0.96, zP: 0.3, toit: [-0.3, -1.05], zL: -1.75, coffre: 1.0, queue: 0.96, phares: "fin", calandre: "gt" },
  classique: { L: 4.45, W: 1.7, H: 1.22, garde: 0.15, r: 0.34, ess: [1.35, -1.25], nez: 0.62, capot: 0.86, zP: 0.1, toit: [-0.38, -0.85], zL: -1.5, coffre: 0.9, queue: 0.8, phares: "rond", haut: [[2.05, 0.7], [1.5, 0.84], [0.8, 0.88]], calandre: "ovale", ailes: true },
  limo: { L: 5.8, W: 2.0, H: 1.65, garde: 0.18, r: 0.4, ess: [1.95, -1.75], nez: 1.0, capot: 1.13, zP: 1.0, toit: [0.45, -1.75], zL: -2.35, coffre: 1.13, queue: 1.1, phares: "rect", calandre: "temple", statuette: true },
  supercar: { L: 4.6, W: 2.02, H: 1.15, garde: 0.12, r: 0.36, ess: [1.45, -1.38], nez: 0.6, capot: 0.84, zP: 0.6, toit: [-0.12, -0.75], zL: -1.65, coffre: 0.98, queue: 0.95, phares: "fin", entrees: true, aileron: "levre", diffuseur: true },
  hypercar: { L: 4.7, W: 2.06, H: 1.12, garde: 0.1, r: 0.36, ess: [1.5, -1.45], nez: 0.5, capot: 0.8, zP: 0.75, toit: [0.08, -0.55], zL: -1.95, coffre: 0.95, queue: 0.9, phares: "fin", entrees: true, aileron: "grand", diffuseur: true, haut: [[2.15, 0.62], [1.4, 0.72]] },
  speedster: { L: 5.9, W: 2.0, H: 1.2, garde: 0.18, r: 0.4, ess: [1.95, -1.7], nez: 1.0, capot: 1.1, zP: 0.5, toit: [0, -0.4], zL: -0.6, coffre: 1.06, queue: 0.92, phares: "fin", ouverte: true, pontBois: true, calandre: "temple" },
  atlantique: { L: 4.6, W: 1.75, H: 1.36, garde: 0.18, r: 0.36, ess: [1.35, -1.3], nez: 0.68, capot: 0.95, zP: 0.25, toit: [-0.25, -0.5], zL: -1.75, coffre: 0.95, queue: 0.42, phares: "rond", haut: [[2.1, 0.78], [1.5, 0.94], [0.8, 0.98]], bas: [[-2.05, 0.7], [-2.25, 0.5]], aileron: "dorsale", caches: true, calandre: "fer" },
  fleche: { L: 4.4, W: 1.75, H: 1.2, garde: 0.14, r: 0.34, ess: [1.3, -1.2], nez: 0.6, capot: 0.84, zP: 0.05, toit: [-0.35, -0.9], zL: -1.8, coffre: 0.9, queue: 0.8, phares: "rond", haut: [[2.05, 0.68], [1.4, 0.82]], ouies: true, calandre: "ovale" },
};

// les passages de roues : un arc au-dessus de chaque roue, sur le bas de caisse (de l'arriere vers l'avant)
function arche(pts, zA, r, garde) {
  const ra = r + 0.07;
  const phi0 = Math.asin(Math.max(-0.99, Math.min(0.99, (garde - r) / ra)));
  for (let k = 0; k <= 8; k++) {
    const phi = Math.PI - phi0 - (k / 8) * (Math.PI - 2 * phi0);
    pts.push([zA + ra * Math.cos(phi), r + ra * Math.sin(phi)]);
  }
}

// l'habitacle selon le caractere de la voiture : cuir creme et boiseries (luxe), noir surpique rouge (sport), gris (tous les jours)
function themeInterieur(forme) {
  if (["limo", "suvluxe", "speedster", "gt", "suv"].includes(forme)) return { siege: "#E6D7BC", fil: "#8B5A2B", tableau: "#3B2416", ciel: "#ECE4D6", bois: true };
  if (["supercar", "hypercar", "rennwerk", "suvsport", "muscle"].includes(forme)) return { siege: "#141518", fil: "#C8102E", tableau: "#111216", ciel: "#3A3C42", carbone: true };
  if (["classique", "atlantique", "fleche", "coccinelle"].includes(forme)) return { siege: "#7A3B1E", fil: "#D9B77E", tableau: "#5A3218", ciel: "#D8CDB8", bois: true };
  return { siege: "#3A3D44", fil: "#6B7280", tableau: "#1C1E22", ciel: "#5B5F66" };
}

export function construireVoitureLuxe(g, d, couleur, perso = {}) {
  const F = FORMES[d.forme] || FORMES.berline;
  const k = d.longueur / F.L;                                // a l'echelle de la longueur du modele de conduite
  const theme = themeInterieur(d.forme);
  const A = new Atelier(couleur, perso, theme);
  const { W, H, garde, r } = F;
  const zF = F.L / 2; const zR = -F.L / 2;
  const zFe = zF + 0.075; const zRe = zR - 0.075;               // la face avant / arriere, arrondi compris (phares, plaques)
  const [zAv, zAr] = F.ess;
  // ---- le profil de la caisse
  const p = [[zF - 0.06, garde + 0.08], [zF, garde + 0.26], [zF, F.nez - 0.08], [zF - 0.14, F.nez]];
  for (const pt of F.haut || []) p.push(pt);
  // l'habitacle est creux (on voit dedans, et de dedans) : entre le pare-brise et l'arriere des sieges, la caisse descend
  // jusqu'au plancher ; les portieres sont deux panneaux minces (plus bas). Il s'arrete avant le passage de roue arriere.
  const yB = (z) => F.capot + ((z - F.zP) / (F.zL - F.zP)) * (F.coffre - F.capot);       // la ligne de ceinture
  const yPl = garde + 0.1;
  const zN = Math.min(F.zP - 0.6, Math.max(F.zL, zAr + r + 0.12));
  p.push([F.zP, F.capot], [F.zP, yPl], [zN, yPl], [zN, yB(zN)], [F.zL, F.coffre]);
  for (const pt of F.bas || []) p.push(pt);
  if (!F.bas) p.push([zR + 0.16, F.queue], [zR, F.queue - 0.1]);
  p.push([zR, garde + 0.24], [zR + 0.08, garde + 0.06]);
  arche(p, zAr, r, garde);
  arche(p, zAv, r, garde);
  A.poser("caisse", extruder(p, W, F.carre ? 0.04 : 0.1), 0, 0, 0);
  for (const sx of [-1, 1]) A.poser("caisse", extruder([[F.zP + 0.02, yPl], [F.zP + 0.02, F.capot], [zN - 0.02, yB(zN)], [zN - 0.02, yPl]], 0.07, 0.02), sx * (W / 2 - 0.035), 0, 0);
  F.zN = zN;
  // ---- la serre vitree (ou un simple pare-brise pour les voitures ouvertes) et ses montants
  const lv = W * 0.8;
  if (!F.ouverte) {
    A.poser("vitre", extruder([[F.zP, F.capot], [F.toit[0], H], [F.toit[1], H], [F.zL, F.coffre]], lv, 0.05), 0, 0, 0);
    A.boite(F.carre ? "caisse" : d.forme === "supercar" || d.forme === "hypercar" ? "carbone" : "caisse", lv + 0.04, 0.06, F.toit[0] - F.toit[1] + 0.06, 0, H + 0.02, (F.toit[0] + F.toit[1]) / 2);
    for (const s of [-1, 1]) {
      const x = s * (lv / 2 + 0.01);
      A.barre("caisse", 0.045, [x, F.capot, F.zP], [x, H, F.toit[0]]);                // montant A
      A.barre("caisse", 0.06, [x, F.coffre, F.zL], [x, H, F.toit[1]]);                // montant C
      const zm = (F.toit[0] + F.toit[1]) / 2;
      A.barre("caisse", 0.04, [x, yB(zm), zm], [x, H, zm]);                           // montant B
      A.boite("noir", 0.1, 0.07, 0.16, s * (W / 2 + 0.07), F.capot + 0.08, F.zP - 0.12); // retroviseurs
      A.boite("caisse", 0.06, 0.08, 0.12, s * (W / 2 + 0.03), F.capot + 0.08, F.zP - 0.1);
    }
  } else {
    // ouverte : pare-brise, sieges en cuir, arceaux chromes
    A.boite("vitre", W * 0.8, 0.32, 0.04, 0, F.capot + 0.16, F.zP + 0.02, -0.45);
    A.barre("chrome", 0.02, [-W * 0.4, F.capot, F.zP], [-W * 0.4, F.capot + 0.3, F.zP - 0.13]);
    A.barre("chrome", 0.02, [W * 0.4, F.capot, F.zP], [W * 0.4, F.capot + 0.3, F.zP - 0.13]);
    for (const x of [-0.42, 0.42]) { A.boite("cuir", 0.55, 0.12, 0.5, x, F.capot - 0.18, -0.1); A.boite("cuir", 0.55, 0.5, 0.1, x, F.capot + 0.05, -0.35, -0.15); }
    A.boite("noir", W * 0.82, 0.2, 0.8, 0, F.capot - 0.22, F.zP - 0.4);              // le tableau de bord
  }
  // ---- les details de la caisse
  const yLigne = garde + 0.42;
  for (const s of [-1, 1]) {
    A.boite("noir", 0.02, (F.coffre + F.capot) / 2 - garde - 0.2, 0.02, s * (W / 2 + 0.005), (garde + (F.coffre + F.capot) / 2) / 2 + 0.06, (F.toit[1] + F.toit[0]) / 2 - 0.02);   // la fente de la portiere
    A.boite("noir", 0.03, 0.08, Math.abs(zAv - zAr) - r * 2.4, s * (W / 2 + 0.01), garde + 0.06, (zAv + zAr) / 2);       // le bas de caisse
    A.boite("chrome", 0.02, 0.025, 0.16, s * (W / 2 + 0.01), yLigne + 0.15, (F.toit[0] + F.toit[1]) / 2 + 0.25);    // la poignee
  }
  // les phares (ils s'allument la nuit) et les feux arriere (rouges au freinage) : leur forme depend de la silhouette
  const blanc = () => new MeshBasicMaterial({ color: "#FFF5D6" });
  const ph = []; const st = [];
  const xP = W * 0.33;
  for (const s of [-1, 1]) {
    let phare;
    if (F.phares === "rond") {
      phare = new Mesh(new CircleGeometry(F.ailes ? 0.12 : 0.11, 18), blanc());
      phare.position.set(s * xP, F.nez - 0.1, zFe + 0.012);
      A.poser("chrome", new TorusGeometry(F.ailes ? 0.125 : 0.115, 0.018, 6, 18), s * xP, F.nez - 0.1, zFe + 0.01);
    } else if (F.phares === "fin") {
      phare = new Mesh(new PlaneGeometry(0.42, 0.07), blanc());
      phare.position.set(s * (xP + 0.04), F.nez - 0.06, zFe + 0.01);
      phare.rotation.z = s * 0.12;
    } else {
      phare = new Mesh(new PlaneGeometry(0.34, 0.15), blanc());
      phare.position.set(s * xP, F.nez - 0.12, zFe + 0.012);
    }
    g.add(phare); ph.push(phare);
    const stop = new Mesh(new PlaneGeometry(F.phares === "fin" ? 0.5 : 0.32, F.phares === "fin" ? 0.07 : 0.13), new MeshBasicMaterial({ color: "#5A0E0E" }));
    stop.position.set(s * W * 0.32, F.queue - 0.14, zRe - 0.012);
    stop.rotation.y = Math.PI;
    g.add(stop); st.push(stop);
  }
  if (F.phares === "fin" && (d.forme === "supercar" || d.forme === "hypercar")) {
    const bande = new Mesh(new PlaneGeometry(W * 0.62, 0.035), new MeshBasicMaterial({ color: "#5A0E0E" }));
    bande.position.set(0, F.queue - 0.14, zRe - 0.012); bande.rotation.y = Math.PI;
    g.add(bande); st.push(bande);
  }
  g.userData.phares.push(...ph);
  g.userData.stops.push(...st);
  // la calandre
  const yC = garde + 0.32;
  if (F.calandre === "temple") {
    A.boite("chrome", 0.72, 0.5, 0.06, 0, F.nez - 0.3, zFe + 0.01);
    for (let i = -5; i <= 5; i++) A.boite("noir", 0.02, 0.42, 0.04, i * 0.06, F.nez - 0.3, zFe + 0.03);
  } else if (F.calandre === "ovale" || F.calandre === "fer") {
    A.poser("noir", new CylinderGeometry(0.22, 0.22, 0.05, 20), 0, yC + 0.05, zFe + 0.005, Math.PI / 2, 0, 0, new Vector3(F.calandre === "fer" ? 0.8 : 1.4, 1, 0.8));
    A.poser("chrome", new TorusGeometry(0.22, 0.02, 6, 20), 0, yC + 0.05, zFe + 0.03, 0, 0, 0, new Vector3(F.calandre === "fer" ? 0.8 : 1.4, 0.8, 1));
  } else if (F.calandre === "gt") {
    A.boite("noir", 0.95, 0.24, 0.05, 0, yC, zFe + 0.005);
    A.boite("chrome", 0.98, 0.02, 0.05, 0, yC + 0.12, zFe + 0.01);
  } else {
    A.boite("noir", d.forme === "supercar" || d.forme === "hypercar" ? 1.3 : 0.8, 0.16, 0.05, 0, garde + 0.2, zFe + 0.005);
  }
  // les plaques
  A.boite("blanc", 0.52, 0.12, 0.02, 0, garde + 0.32, zFe + 0.02);
  A.boite("jaune", 0.52, 0.12, 0.02, 0, F.queue - 0.38, zRe - 0.02);
  // les echappements
  const nb = d.forme === "hypercar" || d.forme === "supercar" ? 2 : 1;
  for (let i = 0; i < nb; i++) for (const s of nb === 1 ? [0.6] : [-0.25 - i * 0.12, 0.25 + i * 0.12]) A.cyl("chrome", 0.055, 0.055, 0.16, s * (nb === 1 ? W * 0.4 : 1), garde + 0.14, zRe - 0.02, Math.PI / 2);
  // ---- selon la silhouette
  if (F.entrees) for (const s of [-1, 1]) A.boite("carbone", 0.04, 0.24, 0.62, s * (W / 2 + 0.02), garde + 0.45, zAr + r + 0.45, 0, s * 0.1, 0);
  if (F.diffuseur) { A.boite("carbone", W * 0.8, 0.12, 0.3, 0, garde + 0.05, zR + 0.12); for (let i = -2; i <= 2; i++) A.boite("carbone", 0.02, 0.16, 0.3, i * 0.25, garde + 0.08, zR + 0.12); }
  const aileron = perso.kit && F.aileron !== "grand" && F.aileron !== "dorsale" && !F.ouverte ? "grand" : F.aileron;
  if (aileron === "grand") {
    A.boite("carbone", W * 0.92, 0.04, 0.38, 0, F.coffre + 0.36, zR + 0.32, -0.06);
    for (const s of [-1, 1]) { A.boite("carbone", 0.03, 0.18, 0.4, s * W * 0.46, F.coffre + 0.3, zR + 0.32); A.boite("carbone", 0.04, 0.34, 0.05, s * 0.32, F.coffre + 0.16, zR + 0.36); }
  } else if (aileron === "levre") A.boite("carbone", W * 0.7, 0.04, 0.16, 0, F.queue + 0.02, zR + 0.12, 0.25);
  else if (aileron === "becquet") A.boite("caisse", W * 0.6, 0.04, 0.3, 0, F.coffre + 0.12, zR + 0.45, 0.12);
  else if (aileron === "dorsale") {
    // l'arete rivetee qui court du capot a la poupe
    const seg = [[1.9, 0.82], [1.2, 0.98], [F.zP, F.capot + 0.04], [F.toit[0], H + 0.04], [F.toit[1], H + 0.04], [-1.0, 1.15], [F.zL, F.coffre + 0.04], [-2.1, 0.55]];
    for (let i = 1; i < seg.length; i++) A.barre("or", 0.022, [0, seg[i - 1][1], seg[i - 1][0]], [0, seg[i][1], seg[i][0]]);
  }
  if (F.ecope) A.boite("noir", 0.42, 0.08, 0.6, 0, F.capot + 0.01, (F.zP + zF) / 2 - 0.2);
  if (F.bandes) for (const x of [-0.16, 0.16]) {
    A.boite("blanc", 0.14, 0.012, zF - F.zP, x, (F.nez + F.capot) / 2 + 0.01, (zF + F.zP) / 2, Math.atan2(F.capot - F.nez, zF - F.zP));
    A.boite("blanc", 0.14, 0.012, F.toit[0] - F.toit[1], x, H + 0.06, (F.toit[0] + F.toit[1]) / 2);
  }
  if (F.statuette) { A.cyl("chrome", 0.02, 0.03, 0.06, 0, F.nez + 0.03, zF - 0.15); A.poser("chrome", new SphereGeometry(0.05, 8, 6), 0, F.nez + 0.1, zF - 0.14, 0, 0, 0, new Vector3(0.5, 1.2, 0.9)); }
  if (F.barres) for (const s of [-1, 1]) A.boite(F.carre ? "noir" : "chrome", 0.04, 0.05, F.toit[0] - F.toit[1] - 0.2, s * lv * 0.42, H + 0.1, (F.toit[0] + F.toit[1]) / 2);
  if (F.secours) { A.cyl("noir", r * 0.95, r * 0.95, 0.24, 0, F.queue - 0.6, zRe - 0.12, Math.PI / 2); A.cyl("caisse", r * 0.6, r * 0.6, 0.25, 0, F.queue - 0.6, zRe - 0.13, Math.PI / 2); }
  if (F.carre) for (const s of [-1, 1]) A.boite("noir", 0.22, 0.05, Math.abs(zAv - zAr) - r * 2.2, s * (W / 2 + 0.1), garde + 0.02, (zAv + zAr) / 2);     // les marchepieds
  if (F.benne) {
    A.boite("noir", W * 0.86, 0.06, Math.abs(zR - F.zL) - 0.2, 0, F.coffre - 0.42, (zR + F.zL) / 2);       // le fond de la benne
    for (const s of [-1, 1]) A.barre("noir", 0.04, [s * W * 0.4, F.coffre, F.zL - 0.15], [s * W * 0.4, F.coffre + 0.45, F.zL - 0.25]);
    A.barre("noir", 0.04, [-W * 0.4, F.coffre + 0.45, F.zL - 0.25], [W * 0.4, F.coffre + 0.45, F.zL - 0.25]);
  }
  if (F.pontBois) {
    // le pont arriere en acajou, avec ses lattes, qui finit en poupe de bateau
    A.boite("bois", W * 0.78, 0.04, Math.abs(zR - F.zL) - 0.25, 0, F.coffre + 0.02, (zR + F.zL) / 2 + 0.05);
    for (let i = -4; i <= 4; i++) A.boite("cuir", 0.012, 0.045, Math.abs(zR - F.zL) - 0.3, i * W * 0.085, F.coffre + 0.025, (zR + F.zL) / 2 + 0.05);
  }
  if (F.ouies) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) A.boite("chrome", 0.02, 0.02, 0.3, s * (W / 2 + 0.02), garde + 0.42 + i * 0.06, zAv - r - 0.35);
  if (F.ailes) for (const z of F.ess) for (const s of [-1, 1]) A.poser("caisse", new CylinderGeometry(r + 0.13, r + 0.13, 0.3, 18, 1, false, 0, Math.PI), s * (W / 2 - 0.08), r, z, 0, 0, Math.PI / 2);
  // une piece unique ou inestimable : un ecusson dore sur le capot
  if (["unique", "inestimable"].includes(d.rarete)) A.cyl("or", 0.06, 0.06, 0.02, 0, F.nez + 0.02, zF - 0.25);
  // ---- les roues (a rayons ; etriers de couleur pour les sportives)
  const sport = ["supercar", "hypercar", "gt", "rennwerk", "suvsport"].includes(d.forme);
  const jante = perso.jantes ? "jante" : sport ? "carbone" : F.carre || F.benne ? "noir" : "chrome";
  for (const z of F.ess) for (const s of [-1, 1]) {
    const roue = new Group();
    const R = new Atelier(couleur, perso, theme, A.mats);
    R.cyl("noir", r, r, 0.28, 0, 0, 0, 0, 0, Math.PI / 2, 22);
    R.poser("noir", new TorusGeometry(r * 0.86, r * 0.16, 8, 22), s * 0.12, 0, 0, 0, Math.PI / 2, 0);                        // le flanc du pneu, arrondi
    R.cyl("chrome", r * 0.55, r * 0.55, 0.02, -s * 0.02, 0, 0, 0, 0, Math.PI / 2, 20);                                            // le disque de frein
    R.cyl(jante, r * 0.66, r * 0.66, 0.29, 0, 0, 0, 0, 0, Math.PI / 2, 18);
    for (let i = 0; i < (sport ? 10 : 5); i++) R.boite("chrome", 0.02, r * 1.25, 0.05, s * 0.15, 0, 0, (i * Math.PI * 2) / (sport ? 10 : 5), 0, 0);
    R.cyl("chrome", 0.06, 0.06, 0.3, 0, 0, 0, 0, 0, Math.PI / 2, 8);
    if (F.caches && z === zAr) R.cyl("caisse", r + 0.04, r + 0.04, 0.05, s * 0.16, 0, 0, 0, 0, Math.PI / 2, 22);
    R.finir(roue);
    roue.position.set(s * (W / 2 - 0.13), r, z);
    roue.scale.setScalar(1);
    g.add(roue);
    g.userData.roues.push(roue);
    if (z > 0) g.userData.avant.push(roue);
    if (sport) A.boite(d.forme === "hypercar" ? "jaune" : "rouge", 0.06, 0.14, 0.2, s * (W / 2 - 0.26), r + 0.12, z - 0.08);   // l'etrier de frein
    A.boite("noir", 0.2, 0.05, r * 2.1, s * (W / 2 - 0.12), r * 2 + 0.02, z);                                                       // le passage de roue (doublure noire)
  }
  // ---- l'habitacle : on le voit par les vitres, et de l'interieur en vue « Habitacle »
  habitacle(g, A, F, theme, d, perso);
  // ---- les plaques (texte personnalise ou numero de la ville) et les neons sous la caisse
  const texte = perso.plaque || plaqueDe(d.code || 0);
  for (const [z, ry, y] of [[zFe + 0.035, 0, garde + 0.32], [zRe - 0.035, Math.PI, F.queue - 0.38]]) {
    const pl = new Mesh(new PlaneGeometry(0.5, 0.11), new MeshBasicMaterial({ map: textePlaque(texte), transparent: true }));
    pl.position.set(0, y, z); pl.rotation.y = ry;
    g.add(pl);
  }
  if (perso.neon) g.add(neon(perso.neon, W + 0.5, F.L + 0.3));
  A.finir(g);
  // a l'echelle de la longueur voulue (la physique et les collisions utilisent cette longueur)
  if (Math.abs(k - 1) > 0.01) {
    for (const o of g.children) { o.position.multiplyScalar(k); o.scale.multiplyScalar(k); }
    const c = g.userData.cockpit;
    if (c) { c.x *= k; c.y *= k; c.z *= k; }
  }
  g.userData.demiLongueur = (F.L / 2) * k;
  return g;
}

// ---------------------------------------------------------------- les motos
const MOTOS = {
  scooter: { r: 0.3, empat: 1.3, selle: 0.8, carenage: "tablier", guidon: 1.05, largeurPneu: 0.12 },
  trail: { r: 0.4, empat: 1.5, selle: 0.95, carenage: "trail", guidon: 1.2, largeurPneu: 0.12 },
  cruiser: { r: 0.36, empat: 1.7, selle: 0.68, carenage: "cruiser", guidon: 1.15, largeurPneu: 0.2 },
  sportive: { r: 0.33, empat: 1.45, selle: 0.84, carenage: "integral", guidon: 0.9, largeurPneu: 0.19, ailerons: true },
  hyper: { r: 0.33, empat: 1.46, selle: 0.84, carenage: "integral", guidon: 0.9, largeurPneu: 0.2, ailerons: true, compresseur: true },
  classiquemoto: { r: 0.36, empat: 1.45, selle: 0.82, carenage: "nu", guidon: 1.0, largeurPneu: 0.12, filets: true },
  fighter: { r: 0.37, empat: 1.6, selle: 0.75, carenage: "nu", guidon: 0.98, largeurPneu: 0.2, brut: true },
};

export function construireMotoLuxe(g, d, couleur, perso = {}) {
  const M = MOTOS[d.forme] || MOTOS.sportive;
  const A = new Atelier(couleur, perso);
  const { r, empat } = M;
  const zAv = empat / 2; const zAr = -empat / 2;
  const peinture = M.brut ? "chrome" : "caisse";
  // les roues (la roue avant braque)
  for (const z of [zAv, zAr]) {
    const roue = new Group();
    const R = new Atelier(couleur, perso, {}, A.mats);
    R.cyl("noir", r, r, M.largeurPneu, 0, 0, 0, 0, 0, Math.PI / 2, 22);
    R.cyl(perso.jantes ? "jante" : M.brut || M.filets ? "chrome" : "carbone", r * 0.72, r * 0.72, M.largeurPneu + 0.01, 0, 0, 0, 0, 0, Math.PI / 2, 18);
    for (let i = 0; i < 6; i++) R.boite("chrome", 0.012, r * 1.4, 0.02, 0, 0, 0, (i * Math.PI) / 6, 0, 0);
    R.cyl("chrome", 0.1, 0.1, 0.03, 0.05, 0, 0, 0, 0, Math.PI / 2, 14);                // le disque de frein
    R.finir(roue);
    roue.position.set(0, r, z);
    g.add(roue);
    g.userData.roues.push(roue);
    if (z > 0) g.userData.avant.push(roue);
  }
  // la fourche et le guidon
  const hFourche = M.guidon;
  for (const s of [-1, 1]) A.barre(M.carenage === "cruiser" ? "chrome" : "carbone", 0.028, [s * 0.09, r, zAv], [s * 0.09, hFourche - 0.05, zAv - 0.3]);
  A.barre("chrome", 0.016, [-0.36, hFourche, zAv - 0.32], [0.36, hFourche, zAv - 0.32]);
  for (const s of [-1, 1]) A.cyl("noir", 0.022, 0.022, 0.12, s * 0.38, hFourche, zAv - 0.32, 0, 0, Math.PI / 2, 8);
  // le bras oscillant et le moteur
  for (const s of [-1, 1]) A.barre("noir", 0.03, [s * 0.1, r, zAr], [s * 0.08, r + 0.15, -0.05]);
  if (M.carenage === "cruiser" || M.carenage === "nu") {
    // un moteur en V a nu : deux cylindres a ailettes
    for (const [a, z] of [[0.45, 0.12], [-0.45, -0.18]]) { A.cyl(M.brut ? "chrome" : "noir", 0.09, 0.1, 0.36, 0, 0.6, z, a); for (let i = 0; i < 4; i++) A.cyl("chrome", 0.12, 0.12, 0.015, 0, 0.5 + i * 0.06, z - Math.sin(a) * (i * 0.06 - 0.1), a); }
    A.boite("chrome", 0.26, 0.24, 0.42, 0, 0.42, -0.02);
  } else A.boite("carbone", 0.3, 0.3, 0.5, 0, 0.5, 0.0);
  // le reservoir et la selle
  if (M.carenage !== "tablier") {
    A.poser(peinture, new SphereGeometry(0.22, 14, 10), 0, M.selle + 0.08, 0.2, 0, 0, 0, new Vector3(1, 0.75, 1.6));
    A.boite("noir", 0.28, 0.08, M.carenage === "cruiser" ? 0.5 : 0.62, 0, M.selle, -0.3);
    A.boite(peinture, 0.22, 0.12, 0.45, 0, M.selle - 0.04, zAr + 0.25, M.carenage === "integral" ? -0.35 : 0);    // la coque arriere
  }
  if (M.filets) for (const s of [-1, 1]) A.boite("or", 0.005, 0.03, 0.4, s * 0.16, M.selle + 0.1, 0.2);
  // les carenages
  if (M.carenage === "integral") {
    A.poser(peinture, new SphereGeometry(0.3, 14, 10), 0, 0.75, zAv - 0.32, 0, 0, 0, new Vector3(0.95, 0.8, 1.6));
    A.boite(peinture, 0.42, 0.4, 0.75, 0, 0.55, 0.1);
    A.boite("vitre", 0.3, 0.24, 0.03, 0, 1.0, zAv - 0.2, -0.9);
    if (M.ailerons) for (const s of [-1, 1]) A.boite("carbone", 0.16, 0.02, 0.12, s * 0.28, 0.72, zAv - 0.3);
    if (M.compresseur) A.cyl("chrome", 0.06, 0.06, 0.18, 0.22, 0.5, 0.1, Math.PI / 2);
  } else if (M.carenage === "tablier") {
    A.boite(peinture, 0.44, 0.75, 0.12, 0, 0.62, zAv - 0.3, 0.2);                       // le tablier
    A.boite("noir", 0.34, 0.04, 0.55, 0, 0.32, 0.05);                                     // le plancher
    A.poser(peinture, new SphereGeometry(0.3, 14, 10), 0, 0.55, zAr + 0.3, 0, 0, 0, new Vector3(0.95, 0.8, 1.4));
    A.boite("noir", 0.3, 0.1, 0.6, 0, M.selle, -0.25);
    A.poser(peinture, new SphereGeometry(r + 0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, r + 0.05, zAv);
  } else if (M.carenage === "trail") {
    A.boite(peinture, 0.18, 0.04, 0.6, 0, r * 2 + 0.12, zAv + 0.05);                     // le garde-boue haut
    A.boite(peinture, 0.32, 0.36, 0.2, 0, 1.05, zAv - 0.22, -0.3);                        // la plaque phare
  } else if (M.carenage === "cruiser") {
    A.boite(peinture, 0.22, 0.04, 0.6, 0, r * 2 + 0.03, zAr + 0.05);
    A.boite(peinture, 0.18, 0.04, 0.45, 0, r * 2 + 0.03, zAv + 0.05);
  }
  // l'echappement
  A.barre("chrome", 0.045, [0.18, 0.35, 0.15], [0.2, M.carenage === "trail" ? 0.75 : 0.42, zAr - 0.05]);
  if (M.carenage === "cruiser") A.barre("chrome", 0.045, [0.18, 0.28, 0.25], [0.2, 0.32, zAr - 0.15]);
  if (["unique", "inestimable", "tres-rare"].includes(d.rarete)) A.cyl("or", 0.04, 0.04, 0.01, 0.2, M.selle + 0.08, 0.2, 0, 0, Math.PI / 2);
  // le phare et le feu arriere
  const phare = new Mesh(new CircleGeometry(M.carenage === "integral" ? 0.07 : 0.1, 14), new MeshBasicMaterial({ color: "#FFF5D6" }));
  phare.position.set(0, M.carenage === "integral" ? 0.76 : hFourche - 0.15, zAv - 0.12 + (M.carenage === "integral" ? 0.1 : 0));
  g.add(phare); g.userData.phares.push(phare);
  const stop = new Mesh(new PlaneGeometry(0.14, 0.05), new MeshBasicMaterial({ color: "#5A0E0E" }));
  stop.position.set(0, M.selle - 0.02, zAr + 0.01); stop.rotation.y = Math.PI;
  g.add(stop); g.userData.stops.push(stop);
  if (perso.neon) g.add(neon(perso.neon, 0.9, empat + 1.0));
  // la vue « Habitacle » d'une moto : les yeux du pilote, au-dessus du reservoir, derriere le guidon
  g.userData.cockpit = { x: 0, y: M.selle + 0.72, z: -0.15 };
  A.finir(g);
  return g;
}

// ---------------------------------------------------------------- l'habitacle
// Tableau de bord, deux compteurs dont les aiguilles bougent (vitesse, regime), ecran central, volant qui tourne avec les
// roues, sieges baquets ou fauteuils, console, levier, retroviseur, contre-portes ; banquette arriere pour les 4 places.
function habitacle(g, A, F, theme, d, perso) {
  const { W, H, garde } = F;
  const deuxPlaces = ["supercar", "hypercar", "classique", "atlantique", "fleche", "speedster"].includes(d.forme) || (d.places && d.places <= 2);
  const zS = deuxPlaces ? Math.max(F.toit[1] + 0.08, (F.zN ?? -99) + 0.3) : F.toit[0] - 0.42;     // le dossier du conducteur
  const yS = garde + 0.2;                                                              // l'assise
  const yOeil = Math.min(H - 0.16, yS + 0.76);
  const xC = W * 0.22;                                                                 // le conducteur est a gauche (+x quand on regarde +z)
  const zV = zS + 0.62;                                                                // le volant
  const yV = yOeil - 0.36;
  // le plancher, le tunnel, les contre-portes
  A.boite("siege", W * 0.84, 0.04, Math.max(0.6, F.zP - zS + 0.8), 0, garde + 0.14, (F.zP + zS) / 2 - 0.2);
  A.boite("tableau", 0.26, 0.22, Math.max(0.5, zV - zS + 0.2), 0, yS + 0.0, (zV + zS) / 2);
  for (const sx of [-1, 1]) A.boite("tableau", 0.04, 0.3, Math.max(0.8, F.zP - zS + 0.3), sx * (W / 2 - 0.08), yS + 0.25, (F.zP + zS) / 2 - 0.1);
  // le tableau de bord (bois ou carbone selon le theme) et sa casquette au-dessus des compteurs
  const zT = Math.min(F.zP - 0.04, zV + 0.28);
  A.boite("tableau", W * 0.84, 0.24, 0.42, 0, yV - 0.1, zT);
  A.boite(theme.bois ? "bois" : theme.carbone ? "carbone" : "tableau", W * 0.84, 0.05, 0.03, 0, yV - 0.08, zT - 0.215);
  A.boite("tableau", 0.42, 0.035, 0.16, xC, yV + 0.1, zT - 0.13);                 // la casquette des compteurs
  A.boite("tableau", 0.24, 0.32, 0.24, 0, yS + 0.18, zT - 0.12);                     // la console centrale
  A.boite("chrome", 0.03, 0.12, 0.03, 0, yS + 0.36, zT - 0.42, -0.3);                // le levier de vitesse
  A.poser("noir", new SphereGeometry(0.035, 8, 6), 0, yS + 0.42, zT - 0.45);
  // les sieges : assise, dossier, appui-tete, avec une surpiqure
  const siege = (x, z, l = 0.5) => {
    A.boite("siege", l, 0.12, 0.5, x, yS, z + 0.1);
    A.boite("siege", l, 0.62, 0.12, x, yS + 0.35, z - 0.14, -0.18);
    A.boite("siege", l * 0.5, 0.18, 0.1, x, yS + 0.76, z - 0.22, -0.18);
    A.boite("surpiqure", 0.04, 0.6, 0.125, x, yS + 0.35, z - 0.14, -0.18);
    if (theme.carbone) for (const sx of [-1, 1]) A.boite("siege", 0.08, 0.4, 0.5, x + sx * (l / 2 - 0.02), yS + 0.12, z + 0.05);   // baquet : les joues
  };
  siege(xC, zS); siege(-xC, zS);
  if (!deuxPlaces && Math.abs(F.zL - zS) > 0.9) {
    const zB = Math.max(zS - 0.85, (F.zN ?? -99) + 0.32);
    A.boite("siege", W * 0.78, 0.12, 0.48, 0, yS, zB + 0.05);
    A.boite("siege", W * 0.78, 0.58, 0.12, 0, yS + 0.33, zB - 0.2, -0.15);
  }
  // le ciel de toit (etoile pour les voitures de prestige : de petites lumieres dans le pavillon)
  if (!F.ouverte) {
    A.boite("ciel", W * 0.76, 0.02, Math.abs(F.toit[0] - F.toit[1]) + 0.1, 0, H - 0.04, (F.toit[0] + F.toit[1]) / 2);
    A.boite("noir", 0.2, 0.06, 0.02, 0, H - 0.12, F.toit[0] - 0.02);                // le retroviseur interieur
    if (F.statuette) g.add(cielEtoile(W * 0.7, Math.abs(F.toit[0] - F.toit[1]), H - 0.06, (F.toit[0] + F.toit[1]) / 2));
  }
  // le volant (il tourne avec les roues avant)
  const volant = new Group();
  const VA = new Atelier("#000", {}, theme, A.mats);
  VA.poser("noir", new TorusGeometry(0.17, 0.022, 8, 26), 0, 0, 0);
  for (const a of [0, 2.2, 4.08]) VA.boite("tableau", 0.15, 0.03, 0.02, Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0, 0, 0, a);
  VA.cyl(theme.carbone ? "surpiqure" : "chrome", 0.045, 0.045, 0.03, 0, 0, 0, Math.PI / 2);
  if (theme.carbone) VA.boite("surpiqure", 0.025, 0.03, 0.025, 0, 0.17, 0);       // le repere rouge en haut du volant, comme en course
  VA.finir(volant);
  volant.position.set(xC, yV, zV);
  volant.rotation.x = -0.35;
  const pivot = new Group(); pivot.add(volant); g.add(pivot);
  A.barre("tableau", 0.03, [xC, yV - 0.03, zV + 0.05], [xC, yV + 0.02, zT]);       // la colonne
  g.userData.volantInt = volant;
  // les compteurs (cadrans dessines, aiguilles qui bougent) et l'ecran central
  const aiguilles = [];
  for (const [dx, sorte] of [[-0.1, "vitesse"], [0.1, "regime"]]) {
    const c = new Group();
    c.position.set(xC + dx, yV + 0.06, zT - 0.205);
    c.rotation.y = Math.PI;
    c.rotation.x = 0.25;
    const face = new Mesh(new CircleGeometry(0.075, 24), new MeshBasicMaterial({ map: cadran(sorte, theme), toneMapped: false }));
    c.add(face);
    const pivotA = new Group(); pivotA.position.z = 0.004;
    const aig = new Mesh(new PlaneGeometry(0.006, 0.062), new MeshBasicMaterial({ color: "#FF3B30", toneMapped: false }));
    aig.position.y = 0.028; pivotA.add(aig); c.add(pivotA);
    g.add(c);
    aiguilles.push({ o: pivotA, sorte });
  }
  g.userData.aiguilles = aiguilles;
  const ecran = new Mesh(new PlaneGeometry(0.24, 0.14), new MeshBasicMaterial({ map: ecranBord(d.nom || "", perso.neon || "#38BDF8"), toneMapped: false }));
  ecran.position.set(0, yV + 0.0, zT - 0.215); ecran.rotation.y = Math.PI; ecran.rotation.x = 0.2;
  g.add(ecran);
  // ou placer la camera de la vue « Habitacle » (les yeux du conducteur)
  g.userData.cockpit = { x: xC, y: yOeil, z: zS + 0.02 };
}

// un habitacle simple pour les voitures qui viennent d'un fichier (taxi, 4x4, GT...) : on voit l'interieur en vue Habitacle
export function habitacleGenerique(g, longueur, couleurSiege = "#2B2E34") {
  const F = { W: 1.62, H: 1.38, garde: 0.3, zP: longueur * 0.16, toit: [longueur * 0.08, -longueur * 0.2], zL: -longueur * 0.35, ouverte: true };
  const theme = { siege: couleurSiege, fil: "#6B7280", tableau: "#1C1E22", ciel: "#5B5F66" };
  const A = new Atelier("#888", {}, theme);
  habitacle(g, A, F, theme, { forme: "berline", places: 5 }, {});
  A.finir(g);
}

// ---------------------------------------------------------------- textures et effets
const texCache = new Map();
function texture(cle, l, h, dessin) {
  if (texCache.has(cle)) return texCache.get(cle);
  const c = document.createElement("canvas"); c.width = l; c.height = h;
  const x = c.getContext("2d");
  if (x) dessin(x, l, h);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  texCache.set(cle, t);
  return t;
}
// un numero de la ville, stable pour un modele (« SOL 412 AB »)
function plaqueDe(code) {
  const n = (code * 7919) % 900 + 100;
  return `SOL ${n} ${String.fromCharCode(65 + (code % 26))}${String.fromCharCode(65 + ((code * 3) % 26))}`;
}
function textePlaque(texte) {
  return texture(`plaque:${texte}`, 256, 56, (x, l, h) => {
    x.fillStyle = "#F7F7F2"; x.fillRect(0, 0, l, h);
    x.fillStyle = "#1D4ED8"; x.fillRect(0, 0, 26, h);                       // la bande bleue de gauche
    x.fillStyle = "#FFF"; x.font = "700 13px system-ui, sans-serif"; x.textAlign = "center"; x.fillText("CI", 13, h - 10);
    x.strokeStyle = "#111"; x.lineWidth = 3; x.strokeRect(1.5, 1.5, l - 3, h - 3);
    x.fillStyle = "#111"; x.font = "800 34px ui-monospace, Menlo, monospace"; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(texte, 26 + (l - 26) / 2, h / 2 + 2, l - 36);
  });
}
function cadran(sorte, theme) {
  return texture(`cadran:${sorte}:${theme.carbone ? 1 : 0}`, 128, 128, (x) => {
    x.fillStyle = "#07080A"; x.beginPath(); x.arc(64, 64, 63, 0, 7); x.fill();
    x.strokeStyle = theme.carbone ? "#C8102E" : "#C9CED6"; x.lineWidth = 3; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      x.strokeStyle = sorte === "regime" && i >= 8 ? "#FF3B30" : "#E5E7EB"; x.lineWidth = i % 2 ? 2 : 3;
      x.beginPath(); x.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); x.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); x.stroke();
      if (i % 2 === 0) { x.fillStyle = "#E5E7EB"; x.font = "700 11px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(sorte === "regime" ? i : i * 40), 64 + Math.cos(a) * 39, 64 + Math.sin(a) * 39); }
    }
    x.fillStyle = "#9CA3AF"; x.font = "600 10px system-ui"; x.textAlign = "center"; x.fillText(sorte === "regime" ? "x1000 tr/min" : "km/h", 64, 96);
  });
}
function ecranBord(nom, couleur) {
  return texture(`ecran:${nom}:${couleur}`, 256, 150, (x, l, h) => {
    const d = x.createLinearGradient(0, 0, l, h); d.addColorStop(0, "#050B16"); d.addColorStop(1, "#0E1B33");
    x.fillStyle = d; x.fillRect(0, 0, l, h);
    x.strokeStyle = couleur; x.globalAlpha = 0.5; x.lineWidth = 2;
    for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(20, 100 - i * 9); x.lineTo(236, 85 - i * 12); x.stroke(); }    // une carte stylisee
    x.globalAlpha = 1; x.fillStyle = "#F8FAFC"; x.font = "700 18px system-ui"; x.fillText(nom.slice(0, 22), 14, 28);
    x.fillStyle = couleur; x.font = "600 14px system-ui"; x.fillText("♪ Radio Soléra", 14, h - 16);
  });
}
// les neons : une lueur coloree posee au sol sous la voiture (on la voit surtout la nuit)
function neon(couleur, l, p) {
  const t = texture("lueur", 64, 64, (x) => {
    const d = x.createRadialGradient(32, 32, 4, 32, 32, 32); d.addColorStop(0, "rgba(255,255,255,1)"); d.addColorStop(0.5, "rgba(255,255,255,0.55)"); d.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = d; x.fillRect(0, 0, 64, 64);
  });
  const m = new Mesh(new PlaneGeometry(l, p), new MeshBasicMaterial({ map: t, color: couleur, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  m.renderOrder = 2;
  return m;
}
function cielEtoile(l, p, y, z) {
  const n = 90;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * l; pos[i * 3 + 1] = y - 0.01; pos[i * 3 + 2] = z + (Math.random() - 0.5) * p; }
  const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(pos, 3));
  return new Points(geo, new PointsMaterial({ color: "#FFF7E0", size: 0.012, toneMapped: false }));
}
