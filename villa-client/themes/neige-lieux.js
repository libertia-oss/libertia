// Givrelac : les lieux que les autres villes n'ont pas (voir docs/VILLES_UNIQUES.md). Tout est inventé.
//  - le Palais de glace : le monument de la ville (une flèche de 38 m), son grand hall qu'on visite, sa terrasse des aurores ;
//  - le village de pêche blanche et ses deux pistes de curling, sur le lac gelé (la glace porte : on y marche) ;
//  - le circuit de motoneige, au milieu de l'hippodrome.
// Les toits de Givrelac sont à fortes pentes, chargés de neige, avec cheminées et lucarnes.
import { CylinderGeometry, LatheGeometry, Vector2 } from "three";
import { alea, banc, barre, boite, boule, cone, creerFete, meshLieux, piece, pignon, salle } from "./kit.js";
import { lumieres, mur, obstacle } from "./commun.js";
import { OX, OZ } from "../../lib/jeux/ville.js";

const NEIGE = "#F2F7FB";
const BOIS = "#8A5A33";
const BOIS_SOMBRE = "#5E3B20";
const CRISTAL = (y) => (y > 24 ? "#F4FCFF" : y > 12 ? "#DDF3FC" : y > 5 ? "#C4E8F8" : "#A9DAF0");

// ---------------------------------------------------------------- le Palais de glace
export const PALAIS = { x0: -14, x1: 0, z0: 82, z1: 98, cz: 90 };
function palais(ctx) {
  const { interactifs, obstacles } = ctx;
  const l = [];
  const P = PALAIS;
  // le grand hall : murs de glace, deux portes (a l'est, vers la ville, et au sud), toit en pyramide de cristal
  l.push(...salle(ctx, { x0: P.x0, x1: P.x1, z0: P.z0, z1: P.z1, h: 7, murs: "#CDEBF8", plinthe: "#A7D8EE", toitCouleur: "#BFE6F7", toit: "plat", portes: [{ face: "e", c: P.cz, l: 4.4, haut: 4.4 }, { face: "s", c: -7, l: 3.4, haut: 4 }], sol: "#DDF1FA" }));
  // la fleche centrale et les quatre tours d'angle (des cones de cristal par etages, couleur qui s'eclaircit en montant)
  l.push(piece(new CylinderGeometry(0.3, 4.2, 30, 8, 1).translate(0, 15, 0), CRISTAL, -7, 7.2, P.cz));
  l.push(piece(new CylinderGeometry(0.01, 2.6, 8, 8, 1).translate(0, 4, 0), "#E8F8FF", -7, 36.8, P.cz));
  for (const [x, z, h] of [[P.x0, P.z0, 24], [P.x1, P.z0, 19], [P.x0, P.z1, 19], [P.x1, P.z1, 24]]) {
    l.push(piece(new CylinderGeometry(1.7, 2.1, 11, 8, 1).translate(0, 5.5, 0), "#CDEBF8", x, 0.12, z), piece(new CylinderGeometry(0.01, 2.4, h - 11, 8, 1).translate(0, (h - 11) / 2, 0), CRISTAL, x, 11.1, z));
    obstacle(obstacles, x, z, 4, 4);
  }
  // les arcs-boutants de glace entre la fleche et les tours
  for (const [x, z] of [[P.x0, P.z0], [P.x1, P.z0], [P.x0, P.z1], [P.x1, P.z1]]) l.push(barre([x, 10, z], [-7, 20, P.cz], 0.3, "#BFE6F7", 6));
  // l'interieur : un trone de glace, un bar sculpte, des statues, un lustre de cristal
  l.push(boite(3, 0.6, 3, "#BFE6F7", -7, 0.12, 86.2), boite(2.2, 1.2, 0.6, "#E8F8FF", -7, 0.72, 85.0), boite(0.5, 0.5, 2.2, "#D5EEF9", -8.7, 0.72, 86.2), boite(0.5, 0.5, 2.2, "#D5EEF9", -5.3, 0.72, 86.2));
  l.push(boite(7, 1.1, 1.0, "#CBE9F7", -7, 0.12, 94.4), boite(7.2, 0.12, 1.2, "#EAF9FF", -7, 1.22, 94.4));
  for (let i = 0; i < 4; i++) l.push(boule(0.34, "#E8F8FF", -11 + i * 1.7, 1.55, 94.4, 1, 1, 1), cone(0.3, 1.1, 6, "#DDF3FC", -11 + i * 1.7, 1.7, 94.4));
  for (const [x, z] of [[-12.2, 85], [-1.8, 85], [-12.2, 95], [-1.8, 95]]) { l.push(cone(0.55, 2.2, 7, "#E8F8FF", x, 0.12, z), boule(0.55, "#DDF3FC", x, 2.2, z)); obstacle(obstacles, x, z, 1, 1); }
  l.push(boule(0.55, "#F4FCFF", -7, 5.2, P.cz), cone(0.5, 1.4, 8, "#DDF3FC", -7, 5.9, P.cz));
  for (let k = 0; k < 8; k++) l.push(barre([-7, 5.4, P.cz], [-7 + Math.cos(k * 0.785) * 2.2, 4.3, P.cz + Math.sin(k * 0.785) * 2.2], 0.05, "#FFFFFF", 4), boule(0.14, "#BFF0FF", -7 + Math.cos(k * 0.785) * 2.2, 4.2, P.cz + Math.sin(k * 0.785) * 2.2));
  obstacle(obstacles, -7, 86.2, 3.2, 3.2); obstacle(obstacles, -7, 94.4, 7.2, 1.2);
  // la terrasse des aurores : une plate-forme de 8 x 8 a 9 m sur quatre piliers de glace, au sud du palais (on y monte par la cabine)
  const T = { x0: -11, x1: -3, z0: 104, z1: 112, h: 9 };
  l.push(boite(T.x1 - T.x0 + 0.6, 0.5, T.z1 - T.z0 + 0.6, "#CDEBF8", (T.x0 + T.x1) / 2, T.h - 0.5, (T.z0 + T.z1) / 2));
  for (const [x, z] of [[T.x0, T.z0], [T.x1, T.z0], [T.x0, T.z1], [T.x1, T.z1]]) { l.push(piece(new CylinderGeometry(0.5, 0.8, T.h - 0.4, 6, 1).translate(0, (T.h - 0.4) / 2, 0), CRISTAL, x, 0.12, z)); obstacle(obstacles, x, z, 1.6, 1.6); }
  for (const [a0, a1, b0, b1] of [[T.x0, T.x1, T.z0 - 0.1, T.z0], [T.x0, T.x1, T.z1, T.z1 + 0.1], [T.x0 - 0.1, T.x0, T.z0, T.z1], [T.x1, T.x1 + 0.1, T.z0, T.z1]]) {
    l.push(boite(a1 - a0, 1.0, b1 - b0, "#E8F8FF", (a0 + a1) / 2, T.h, (b0 + b1) / 2));
    mur(ctx.murs, a0 - 0.1, a1 + 0.1, b0 - 0.1, b1 + 0.1);
  }
  l.push(...banc((T.x0 + T.x1) / 2, T.z0 + 1.2, "#CDEBF8"));
  ctx.rampes.push({ type: "estrade", x: (T.x0 + T.x1) / 2, z: (T.z0 + T.z1) / 2, rot: 0, l: T.x1 - T.x0, p: T.z1 - T.z0, h: T.h + 0.12 });
  // le chemin d'entree : deux rangees de lanternes de glace et un tapis de neige damee jusqu'a la porte est
  l.push(boite(14, 0.03, 4.4, "#E9F4FA", 7, 0.13, P.cz));
  for (let i = 0; i < 6; i++) for (const dz of [-3, 3]) l.push(piece(new CylinderGeometry(0.28, 0.4, 1.0, 6, 1).translate(0, 0.5, 0), "#CDEBF8", 1.6 + i * 2.4, 0.12, P.cz + dz));
  ctx.nuit.push(lumieres([...Array.from({ length: 6 }, (_, i) => [1.6 + i * 2.4, 1.1, P.cz - 3]), ...Array.from({ length: 6 }, (_, i) => [1.6 + i * 2.4, 1.1, P.cz + 3]), [-7, 4.2, P.cz], [-7, 36.5, P.cz], ...[[P.x0, P.z0], [P.x1, P.z0], [P.x0, P.z1], [P.x1, P.z1]].map(([x, z]) => [x, 10, z])], "#9BE3FF", 0.3, 2.2));
  interactifs.push({ x: 4.5, z: P.cz, l: 5, h: 2, p: 4, libelle: "🏰 Bar à glace du Palais : chocolat glacé (900 F)", action: "quartier", arg: { service: "bar-glace", mode: "geste", geste: "manger", message: "🍫 Un chocolat glacé servi dans une coupe de cristal !" }, portee: 4.5 });
  interactifs.push({ x: -7, z: 87.6, l: 4, h: 1.6, p: 2.6, libelle: "👑 S’asseoir sur le trône de glace (1 000 F)", action: "quartier", arg: { service: "trone", mode: "assis", x: -7, z: 86.4, rot: Math.PI, y: 0.75, code: 2, message: "👑 Le trône est glacé, mais la cour des givres vous acclame !" }, portee: 3.2 });
  interactifs.push({ x: -7, z: 101.6, l: 5, h: 2, p: 3, libelle: "🌌 Monter à la terrasse des aurores (1 200 F)", action: "quartier", arg: { service: "aurores", mode: "monter", vers: { x: -7, z: 106.5 }, rot: Math.PI, lacet: 0.6, tangage: 0.18, distance: 13, message: "🌌 La cabine de verre glisse vers le ciel…", detail: "Le soir, les rubans verts et violets dansent au-dessus du lac." }, portee: 4.5 });
  interactifs.push({ x: -7, z: 108, l: 3, h: 2, p: 3, libelle: "🛗 Redescendre sur le lac", action: "quartier", arg: { mode: "monter", vers: { x: -7, z: 101.4 }, rot: 0, lacet: Math.PI, tangage: 0.35, distance: 9, message: "🛗 Retour sur la glace." }, portee: 3 });
  return l;
}

// ---------------------------------------------------------------- le village de peche blanche et le curling
export const VILLAGE_GLACE = { x0: -18, x1: 30, z0: 204, z1: 262 };
function villageDeGlace(ctx) {
  const { interactifs, obstacles } = ctx;
  const l = [];
  const cabane = (x, z, couleur, face) => {
    l.push(boite(3.2, 2.2, 2.6, couleur, x, 0.0, z), pignon(3.9, 3.3, 1.2, "#6B3B2A", x, 2.2, z), pignon(4.0, 3.4, 0.28, NEIGE, x, 3.12, z), boite(0.4, 0.9, 0.4, "#55575C", x + 0.9, 2.6, z - 0.6), boite(0.9, 1.8, 0.1, "#3A2415", x, 0, z + face * 1.31), boite(0.8, 0.6, 0.1, "#BFE6F7", x - 1.0, 1.1, z + face * 1.31));
    l.push(piece(new CylinderGeometry(0.55, 0.55, 0.03, 12, 1), "#244A66", x, 0.0, z + face * 2.4));
    obstacle(obstacles, x, z, 3.4, 2.8);
  };
  [[-12, 214, "#B5523B", 1], [-5, 211, "#3E7C8A", 1], [-12, 252, "#D4A24A", -1], [-5, 255, "#6B8F5B", -1]].forEach(([x, z, c, f]) => cabane(x, z, c, f));
  // les deux pistes de curling : 28 m de glace blanche, un « rond » bleu-blanc-rouge a chaque bout, des pierres
  for (const z of [224, 231]) {
    l.push(boite(28, 0.04, 4, "#EAF6FC", 16, 0.12, z), boite(28, 0.5, 0.35, NEIGE, 16, 0.0, z - 2.2), boite(28, 0.5, 0.35, NEIGE, 16, 0.0, z + 2.2));
    for (const x of [5, 27]) for (const [r, c] of [[1.8, "#2F6FB5"], [1.2, "#F8FAFC"], [0.6, "#C0392B"]]) l.push(piece(new CylinderGeometry(r, r, 0.02, 20, 1), c, x, 0.17 + (r < 1 ? 0.01 : r < 1.5 ? 0.005 : 0), z));
    for (const [x, c] of [[6.4, "#C0392B"], [4.2, "#E8B04A"], [24.4, "#C0392B"]]) l.push(piece(new CylinderGeometry(0.28, 0.3, 0.2, 10, 1).translate(0, 0.1, 0), "#7A7F86", x, 0.14, z + (x > 20 ? 0.3 : -0.2)), piece(new CylinderGeometry(0.1, 0.1, 0.1, 6, 1).translate(0, 0.25, 0), c, x, 0.14, z + (x > 20 ? 0.3 : -0.2)));
  }
  // la maison de l'ours : un abri chauffe ou l'on entre (poele, bancs, fourrures)
  l.push(...salle(ctx, { x0: 8, x1: 17, z0: 243, z1: 250, h: 3.2, murs: BOIS, plinthe: BOIS_SOMBRE, toitCouleur: "#6B3B2A", toit: "pignon", haut: 0.7, portes: [{ face: "n", c: 12.5, l: 2.2 }], sol: "#7A5230" }));
  l.push(pignon(10.2, 8.2, 0.3, NEIGE, 12.5, 4.1, 246.5), boite(0.9, 3.4, 0.9, "#55575C", 15, 3.2, 248.5));
  l.push(piece(new CylinderGeometry(0.45, 0.5, 1.0, 10, 1).translate(0, 0.5, 0), "#2B2B2E", 15, 0.12, 248), ...banc(11, 248.6, BOIS), ...banc(13.6, 248.6, BOIS), boite(1.6, 0.06, 1.0, "#E8E2D6", 12.3, 0.17, 246.5));
  obstacle(obstacles, 15, 248, 1, 1);
  // des barils chauffes, des luges plantees dans la neige, un bonhomme des neiges sur la piste
  for (const [x, z] of [[1, 216], [1, 239], [21, 241]]) l.push(piece(new CylinderGeometry(0.4, 0.4, 0.9, 10, 1).translate(0, 0.45, 0), "#7A2A2A", x, 0.12, z), boite(0.5, 0.05, 0.5, "#FF8A1E", x, 1.0, z));
  ctx.nuit.push(lumieres([[1, 1.1, 216], [1, 1.1, 239], [21, 1.1, 241], [12.5, 1.6, 242.9], [-12, 1.6, 215.4], [-5, 1.6, 212.4], [-12, 1.6, 250.6], [-5, 1.6, 253.6]], "#FFB347", 0.2, 1.9));
  interactifs.push({ x: -8.5, z: 213.5, l: 8, h: 1.4, p: 3, libelle: "🎣 Pêche blanche dans la cabane (700 F)", action: "quartier", arg: { service: "peche-blanche", mode: "assis", x: -5, z: 213.4, rot: 0, y: 0.05, code: 2, message: "🎣 Le trou est noir, la ligne descend… une truite !", detail: "Le silence du lac, juste le craquement de la glace." }, portee: 4.5 });
  interactifs.push({ x: 4, z: 227.5, l: 5, h: 1.6, p: 5, libelle: "🥌 Lancer une pierre de curling (1 100 F)", action: "quartier", arg: { service: "curling", mode: "parcours", chemin: [[4, 224], [10, 224], [27, 224], [27, 227.5], [10, 231], [4, 231], [4, 227.5]], duree: 9, code: 20, message: "🥌 La pierre glisse, on balaie devant !", detail: "Plus vite, plus vite… elle s’arrête dans la maison !", fin: "🥌 Pierre dans le rond : bien joué !" }, portee: 4 });
  interactifs.push({ x: 12.5, z: 241.2, l: 4, h: 1.6, p: 2, libelle: "🔥 Se réchauffer à la maison de l’ours (gratuit)", action: "quartier", arg: { mode: "assis", x: 11, z: 248.4, rot: Math.PI, y: 0.45, code: 2, message: "🔥 Le poêle ronfle, les mains dégèlent." }, portee: 3.5 });
  return l;
}

// ---------------------------------------------------------------- le circuit de motoneige
export const CIRCUIT = { x0: 253, x1: 303, z0: 375, z1: 419, cx: 278, cz: 397, rx: 20, rz: 14 };
function circuitMotoneige(ctx) {
  const { interactifs, obstacles } = ctx;
  const { cx, cz, rx, rz } = CIRCUIT;
  const l = [];
  // le ruban de neige damee (un anneau aplati), les ballots de paille de bord (blanc et rouge), les fanions
  const anneau = new LatheGeometry([new Vector2(rx - 2.6, 0), new Vector2(rx - 2.6, 0.03), new Vector2(rx + 2.6, 0.03), new Vector2(rx + 2.6, 0)], 48);
  anneau.scale(1, 1, rz / rx);
  l.push(piece(anneau, "#E4EEF5", cx, 0.17, cz));
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    const dehors = k % 2 === 0;
    if (Math.abs(Math.sin(a) - 1) < 0.14 && dehors) continue;
    const x = cx + Math.cos(a) * (rx + 3.3); const z = cz + Math.sin(a) * (rz * (rx + 3.3) / rx);
    l.push(boite(1.2, 0.7, 0.8, k % 4 === 0 ? "#C0392B" : "#E8E2D6", x, 0.14, z));
    if (k % 2 === 0) obstacle(obstacles, x, z, 1.4, 1.4);
  }
  // la porte de depart (un arc de lumiere) et le chalet de location, deux motoneiges garees
  const sx = cx; const sz = cz + rz + 0.4;
  l.push(boite(0.3, 4, 0.3, "#C0392B", sx - 3, 0.14, sz), boite(0.3, 4, 0.3, "#C0392B", sx + 3, 0.14, sz), boite(6.6, 0.7, 0.3, "#F8FAFC", sx, 4, sz));
  for (let i = 0; i < 6; i++) l.push(boite(0.55, 0.7, 0.32, i % 2 ? "#111827" : "#F8FAFC", sx - 2.75 + i * 1.1, 4, sz + 0.02));
  l.push(boite(7, 3.0, 4, BOIS, cx - 10, 0.14, cz - 8.5), pignon(8, 5, 1.6, "#6B3B2A", cx - 10, 3.14, cz - 8.5), pignon(8.1, 5.1, 0.3, NEIGE, cx - 10, 4.45, cz - 8.5));
  obstacle(obstacles, cx - 10, cz - 8.5, 7.4, 4.4);
  for (const [dx, c] of [[-4.5, "#DC2626"], [-2.8, "#2563EB"]]) {
    l.push(boite(2.2, 0.55, 0.9, c, cx + dx, 0.34, cz - 8.2), boite(0.9, 0.7, 0.8, "#111827", cx + dx + 0.7, 0.7, cz - 8.2), boite(0.12, 0.5, 0.7, "#1F2937", cx + dx + 1.1, 0.95, cz - 8.2), boite(1.4, 0.08, 0.5, "#111827", cx + dx, 0.14, cz - 8.5), boite(1.4, 0.08, 0.5, "#111827", cx + dx, 0.14, cz - 7.9));
  }
  ctx.nuit.push(lumieres([[sx - 2.75, 4.4, sz + 0.2], [sx, 4.4, sz + 0.2], [sx + 2.75, 4.4, sz + 0.2], [cx - 10, 2.2, cz - 6.3]], "#FFE9A8", 0.22, 2.0));
  const chemin = Array.from({ length: 25 }, (_, k) => { const a = Math.PI / 2 + (k / 24) * Math.PI * 2; return [+(cx + Math.cos(a) * rx).toFixed(2), +(cz + Math.sin(a) * rz).toFixed(2)]; });
  interactifs.push({ x: sx, z: sz + 1.6, l: 6, h: 2, p: 2.6, libelle: "🛷 Un tour de circuit en motoneige (2 200 F)", action: "quartier", arg: { service: "motoneige", mode: "parcours", chemin, duree: 11, code: 20, lisse: false, message: "🛷 Les gaz ! La poudreuse vole derrière vous…", detail: "Un tour de piste, les virages en dérapage contrôlé.", fin: "🏁 Ligne d’arrivée : chrono battu !" }, portee: 4 });
  return l;
}

// ---------------------------------------------------------------- les toits de Givrelac
function toitsEnneiges(ctx, batiments) {
  const l = [];
  const eco = ctx.qualite === "economie";
  const tuiles = ["#7A3B2A", "#4B5563", "#5B3A2E", "#3D4A5C", "#8A4B38"];
  for (const b of batiments) {
    const larg = b.x1 - b.x0; const prof = b.z1 - b.z0;
    if (larg < 5 || prof < 5) continue;
    const u = alea(b.x0, b.z0, 5);
    const y = b.etages > 0 ? b.haut + 0.55 : b.haut + 0.2;
    const cxm = (b.x0 + b.x1) / 2; const czm = (b.z0 + b.z1) / 2;
    const h = Math.min(4.2, 1.6 + Math.min(larg, prof) * 0.22 + (b.etages > 2 ? 0.8 : 0));
    const sens = larg >= prof;                               // le faite suit le grand cote
    const col = tuiles[Math.floor(u * 50) % tuiles.length];
    const pente = (L, P, H, c, dy) => {
      const g = pignon(sens ? L : P, sens ? P : L, H, c, 0, 0, 0);
      if (!sens) g.rotateY(Math.PI / 2);
      g.translate(cxm, y + dy, czm);
      return g;
    };
    l.push(pente(larg + 0.6, prof + 0.6, h, col, 0));
    l.push(pente(larg + 0.7, prof + 0.7, 0.34, NEIGE, h * 0.78));
    if (!eco && u > 0.3) {                                     // une cheminee coiffee de neige
      const x = sens ? b.x0 + larg * (0.25 + u * 0.4) : cxm + 0.9; const z = sens ? czm + 0.9 : b.z0 + prof * (0.25 + u * 0.4);
      l.push(boite(0.8, h * 0.5 + 1.5, 0.8, "#6B6B70", x, y + h * 0.3, z), boite(1.0, 0.18, 1.0, NEIGE, x, y + h * 0.3 + h * 0.5 + 1.5, z));
    }
    if (!eco && b.etages >= 2 && u > 0.55) {                    // une lucarne sur la facade sur rue
      const lx = cxm + (u - 0.7) * larg * 0.5;
      if (b.face === "n") l.push(boite(1.5, 1.4, 1.2, "#8A6A4A", lx, y + 0.1, b.z0 + 1.2), pignon(1.8, 1.6, 0.9, "#6B3B2A", lx, y + 1.5, b.z0 + 1.2));
      else if (b.face === "s") l.push(boite(1.5, 1.4, 1.2, "#8A6A4A", lx, y + 0.1, b.z1 - 1.2), pignon(1.8, 1.6, 0.9, "#6B3B2A", lx, y + 1.5, b.z1 - 1.2));
    }
  }
  return l;
}

// ---------------------------------------------------------------- l'ensemble
export function construire(ctx) {
  const c = { ...ctx, ouvertures: [], rampes: [], nuit: [], anim: [] };
  c.racine.add(meshLieux(c, [...palais(c), ...villageDeGlace(c), ...circuitMotoneige(c)]));
  c.racine.add(meshLieux(c, toitsEnneiges(c, ctx.batiments || []), { ombre: false }));
  for (const n of c.nuit) { n.visible = false; c.racine.add(n); }
  return { lumieres: c.nuit, rampes: c.rampes, ouvertures: c.ouvertures, animer: () => {} };
}

// la Soirée des lumières : toutes les 40 minutes, 5 minutes de feu d'artifice glacé au-dessus du Palais de glace
export const fete = (m) => creerFete(m, { nom: "🎇 Soirée des lumières", texte: "Le Palais de glace s’illumine : feu d’artifice au-dessus du lac gelé, vin chaud au marché !", periodeMin: 40, dureeMin: 5, decalageMin: 19, centre: [-7 + OX, 0, 90 + OZ], couleurs: ["#7DD3FC", "#F0ABFC"], hauteur: 34, etendue: 14 });

