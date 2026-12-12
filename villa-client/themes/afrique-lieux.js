// Soléra : les lieux que les autres villes n'ont pas (voir docs/VILLES_UNIQUES.md). Tout est inventé.
//  - la Cité lacustre d'Akwaba : un village sur pilotis dans la lagune, son marché flottant et ses pirogues ;
//  - la Tour du Soleil : le monument de la ville (68 m), sa maison des griots (on y entre) et son belvédère à 34 m ;
//  - l'Arène des lutteurs et sa place des tam-tams, au milieu de l'hippodrome.
// Les toits de la ville (pergolas, tôle, citernes) donnent à Soléra sa silhouette de toits-terrasses ouverts.
import { CylinderGeometry, Group, LatheGeometry, Mesh, Vector2 } from "three";
import { alea, banc, barre, boite, boule, cone, creerFete, lanterne, meshLieux, piece, plateforme, pignon, pyramide, salle, tronc } from "./kit.js";
import { fusion, lumieres, mur, obstacle } from "./commun.js";
import { OX, OZ } from "../../lib/jeux/ville.js";

const WAX = ["#F97316", "#2563EB", "#16A34A", "#EAB308", "#DC2626", "#7C3AED", "#0891B2"];
const OR = "#F2B134";
const BOIS = "#8B6B45";
const CHAUME = "#B08D4A";

// une pirogue : une coque effilee (trois blocs alignes sur son axe), un banc. rot : le cap (0 = le long de x)
function pirogue(x, y, z, rot, couleur) {
  const c = Math.cos(rot); const s = Math.sin(rot);
  const l = [];
  const long = Math.abs(c) > 0.7;
  for (const [d, len, larg, dy] of [[0, 3.2, 0.9, 0], [-1.9, 1.2, 0.55, 0.12], [1.9, 1.2, 0.55, 0.12]]) {
    const px = x + d * c; const pz = z - d * s;
    l.push(boite(long ? len : larg, 0.38, long ? larg : len, couleur, px, y + dy, pz));
  }
  l.push(boite(0.25, 0.08, 0.7, "#6B4A2A", x + 0.4 * c, y + 0.42, z - 0.4 * s));
  return l;
}

// ---------------------------------------------------------------- la Cité lacustre d'Akwaba
export const CITE = { x0: -18, x1: 30, z0: 204, z1: 262 };
function citeLacustre(ctx) {
  const { interactifs, obstacles } = ctx;
  const l = plateforme(ctx, [{ x0: 24, x1: 33, z0: 226.5, z1: 229.5 }, { x0: 2, x1: 24, z0: 214, z1: 244 }, { x0: -12, x1: 2, z0: 224, z1: 231 }]);
  // six cases sur pilotis : murs de torchis, toit de chaume en pyramide, une echelle, une porte sombre
  const cases = [[6, 218], [12.5, 218], [19, 218], [6, 240], [12.5, 240], [19, 240]];
  cases.forEach(([x, z], i) => {
    const sud = z > 229;
    l.push(boite(4.2, 2.4, 3.4, i % 2 ? "#C79A6B" : "#D6AE80", x, 0.16, z), pyramide(5.6, 4.8, 2.6, CHAUME, x, 2.56, z), boite(0.1, 2.6, 0.1, "#4A2F1B", x - 1.9, 0.16, z + (sud ? -1.8 : 1.8)));
    l.push(boite(1.0, 1.9, 0.12, "#3A2415", x, 0.16, z + (sud ? -1.72 : 1.72)), boite(4.4, 0.18, 0.18, WAX[i % WAX.length], x, 2.5, z + (sud ? -1.72 : 1.72)));
    obstacle(obstacles, x, z, 4.4, 3.6);
  });
  // le marche flottant : des etals sous parasols de wax, des cageots de fruits, des pirogues chargees le long de la plateforme
  const etals = [[8, 223], [13.5, 223], [19, 223], [8, 235], [13.5, 235], [19, 235]];
  etals.forEach(([x, z], i) => {
    l.push(boite(2.4, 0.8, 1.1, BOIS, x, 0.16, z), tronc(0.04, 0.04, 2.4, 5, "#4A2F1B", x, 0.16, z), pyramide(3.2, 3.2, 0.7, WAX[(i + 2) % WAX.length], x, 2.4, z));
    for (let j = 0; j < 4; j++) l.push(boule(0.2, ["#F59E0B", "#84CC16", "#EF4444", "#FACC15"][(i + j) % 4], x - 0.9 + j * 0.6, 1.1, z + (alea(x, z, j) - 0.5) * 0.4));
    obstacle(obstacles, x, z, 2.5, 1.2);
  });
  for (const [x, z, r, c] of [[0, 219, 0.2, "#2563EB"], [-6, 234.5, -0.15, "#EAB308"], [10, 249, 1.57, "#DC2626"], [23, 248, 1.5, "#16A34A"], [-9, 219.5, 0.1, "#F97316"], [26, 221, 1.6, "#7C3AED"]]) {
    l.push(...pirogue(x, -0.3, z, r, c));
    if (alea(x, z) > 0.3) for (let j = 0; j < 3; j++) l.push(boule(0.26, ["#F59E0B", "#84CC16", "#EF4444"][j], x - 0.5 + j * 0.5, 0.35, z, 1, 0.8, 1));
  }
  // les sechoirs a poisson et un filet tendu au bout de l'embarcadere
  for (let k = 0; k < 3; k++) l.push(boite(0.08, 1.6, 0.08, "#4A2F1B", -11 + k * 1.6, 0.16, 224.6), boite(0.08, 1.6, 0.08, "#4A2F1B", -11 + k * 1.6, 0.16, 230.4));
  l.push(boite(3.4, 0.05, 5.8, "#B7C4C9", -9.4, 1.5, 227.5), boite(3.4, 0.1, 0.1, "#4A2F1B", -9.4, 1.55, 224.6));
  for (const x of [-12, -6, 0]) lanterneSurPieu(l, x, 224.2);
  // enseigne : l'arche de bienvenue a l'entree de la passerelle
  l.push(boite(0.25, 3.4, 0.25, "#6B3F1D", 27, 0.16, 225.4), boite(0.25, 3.4, 0.25, "#6B3F1D", 27, 0.16, 230.6), boite(0.35, 0.5, 5.7, "#E8B04A", 27, 3.4, 228), boite(0.3, 0.3, 5.7, "#C0392B", 27, 3.0, 228));
  ctx.nuit.push(lumieres([...cases.map(([x, z]) => [x, 1.6, z + (z > 229 ? -1.8 : 1.8)]), ...etals.map(([x, z]) => [x, 2.3, z]), [27, 3.0, 225.6], [27, 3.0, 230.4]], "#FFC24D", 0.18));
  interactifs.push({ x: 13.5, z: 228.5, l: 5, h: 2, p: 3.4, libelle: "🥭 Mangues et attiéké au marché flottant (900 F)", action: "quartier", arg: { service: "marche-flottant", mode: "geste", geste: "manger", message: "🥭 Une mangue juteuse, de l’attiéké chaud : le marché flottant se goûte !" }, portee: 4.5 });
  interactifs.push({ x: -10, z: 227.5, l: 3, h: 1.6, p: 3, libelle: "🛶 Tour en pirogue sur la lagune (1 200 F)", action: "quartier", arg: { service: "pirogue", mode: "parcours", chemin: [[-10.5, 227.5], [-14, 219], [-17, 209], [-9, 206], [-4, 211], [-8, 219], [-14, 227], [-17, 241], [-14, 255], [-4, 259], [-1, 250], [-6, 238], [-10.5, 227.5]], duree: 16, code: 2, message: "🛶 La pagaie fend l’eau calme…", detail: "Les cases sur pilotis défilent, les hérons s’envolent.", fin: "🛶 Retour à l’embarcadère." }, portee: 3.5 });
  return l;
}
function lanterneSurPieu(l, x, z) { l.push(tronc(0.05, 0.05, 2.2, 5, "#4A2F1B", x, 0.16, z), lanterne(x, 2.5, z, "#F59E0B", 0.2)); }

// ---------------------------------------------------------------- la Tour du Soleil
export const TOUR = { x: -6, z: 90, deck: 34, demi: 4.5 };
function tourDuSoleil(ctx) {
  const { interactifs, obstacles } = ctx;
  const { x: cx, z: cz, deck, demi } = TOUR;
  const l = plateforme(ctx, [{ x0: 6, x1: 33, z0: 88.5, z1: 91.5 }, { x0: -17, x1: 6, z0: 74, z1: 106 }], { couleur: "#C9B38C", rambarde: "#6B3F1D" });
  // le parvis dalle de motifs, des palmiers
  for (let i = 0; i < 8; i++) l.push(boite(22, 0.02, 0.4, i % 2 ? OR : "#A0522D", -6, 0.17, 99 + i * 0.9));
  // les jambes : 4 barres inclinees du pied (±7) au belvedere (±demi), puis elles se rejoignent vers le mat (±0.9)
  const bas = 7; const haut = 52;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    l.push(barre([cx + sx * bas, 0.16, cz + sz * bas], [cx + sx * demi, deck, cz + sz * demi], 0.42, "#7A3E1D", 7));
    l.push(barre([cx + sx * demi, deck, cz + sz * demi], [cx + sx * 0.9, haut, cz + sz * 0.9], 0.3, "#7A3E1D", 7));
    obstacle(obstacles, cx + sx * (bas - 0.2), cz + sz * (bas - 0.2), 1.1, 1.1);
  }
  // les entretoises (des cercles de barres) a 12, 22 et 44 m
  for (const [y, r] of [[12, 5.8], [22, 5.0], [44, 2.1]]) {
    for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) l.push(barre([cx + a[0] * r, y, cz + a[1] * r], [cx + b[0] * r, y, cz + b[1] * r], 0.16, "#5C2E14", 5));
  }
  // le belvedere : un plancher, un garde-corps plein, un toit leger (on y monte par l'ascenseur du pied)
  l.push(boite(demi * 2 + 1.6, 0.3, demi * 2 + 1.6, "#D8C39A", cx, deck - 0.3, cz), boite(demi * 2 + 2, 0.5, demi * 2 + 2, OR, cx, deck - 0.8, cz));
  for (const [a0, a1, b0, b1] of [[cx - demi, cx + demi, cz - demi - 0.1, cz - demi], [cx - demi, cx + demi, cz + demi, cz + demi + 0.1], [cx - demi - 0.1, cx - demi, cz - demi, cz + demi], [cx + demi, cx + demi + 0.1, cz - demi, cz + demi]]) {
    l.push(boite(a1 - a0, 1.1, b1 - b0, "#7A3E1D", (a0 + a1) / 2, deck, (b0 + b1) / 2));
    mur(ctx.murs, a0 - 0.1, a1 + 0.1, b0 - 0.1, b1 + 0.1);
  }
  obstacle(obstacles, cx, cz, 1.6, 1.6);
  l.push(boite(1.6, 5, 1.6, "#5C2E14", cx, deck, cz));                                    // le mat : il traverse le belvedere
  ctx.rampes.push({ type: "estrade", x: cx, z: cz, rot: 0, l: demi * 2, p: demi * 2, h: deck + 0.1 });
  // la maison des griots, au nord de l'ile : une salle ou l'on entre (tam-tams, masques, nattes)
  const sx0 = -16; const sx1 = 4; const sz0 = 75; const sz1 = 83;
  l.push(...salle(ctx, { x0: sx0, x1: sx1, z0: sz0, z1: sz1, h: 4.6, murs: "#E3C79B", plinthe: "#A0522D", toitCouleur: "#8A4B2A", toit: "dome", portes: [{ face: "s", c: -6, l: 4.2 }, { face: "e", c: 79, l: 2.6 }], sol: "#8C5A3A" }));
  for (let i = 0; i < 9; i++) l.push(boite(0.9, 1.6, 0.08, WAX[i % WAX.length], sx0 + 2 + i * 2.1, 1.4, sz0 + 0.6));     // les etoffes accrochees au mur du fond
  for (let i = 0; i < 3; i++) l.push(piece(new CylinderGeometry(0.42, 0.28, 1.0, 10, 1).translate(0, 0.5, 0), "#7A3E1D", -10 + i * 2.2, 0.16, 79), boule(0.32, "#F5E6C8", -10 + i * 2.2, 1.16, 79, 1, 0.12, 1));
  l.push(...banc(-6, 81.4), ...banc(-3, 81.4), ...banc(-9, 81.4));
  for (let i = 0; i < 4; i++) l.push(boule(0.28, i % 2 ? "#3A2415" : "#5C2E14", sx0 + 1.2 + i * 5.6, 2.2, sz1 - 0.7, 0.7, 1.3, 0.5));   // masques
  // palmiers sur l'ile
  for (let i = 0; i < 4; i++) {
    const x = -14 + i * 7; const z = 104;
    l.push(tronc(0.12, 0.22, 4.4, 6, "#7A5A3A", x, 0.16, z));
    for (let k = 0; k < 6; k++) l.push(cone(0.3, 2.6, 4, "#2F7D32", x + Math.cos(k) * 0.9, 4.1, z + Math.sin(k) * 0.9));
    obstacle(obstacles, x, z, 0.5, 0.5);
  }
  ctx.nuit.push(lumieres([[-8, 3.4, 83.1], [-6, 3.4, 83.1], [-4, 3.4, 83.1], [cx - demi, deck + 1.4, cz - demi], [cx + demi, deck + 1.4, cz - demi], [cx - demi, deck + 1.4, cz + demi], [cx + demi, deck + 1.4, cz + demi]], "#FFC24D", 0.24, 1.8));
  interactifs.push({ x: -6, z: 98.8, l: 5, h: 2, p: 3, libelle: "🛗 Monter au belvédère de la Tour du Soleil (1 500 F)", action: "quartier", arg: { service: "tour-soleil", mode: "monter", vers: { x: cx, z: cz + 3 }, rot: Math.PI, lacet: 0.5, tangage: 0.22, distance: 15, message: "☀️ La cabine monte vers le soleil…", detail: "Toute la lagune et la ville sont à vos pieds." }, portee: 4.5 });
  interactifs.push({ x: cx, z: cz + 3, l: 3, h: 2, p: 3, libelle: "🛗 Redescendre au pied de la tour", action: "quartier", arg: { mode: "monter", vers: { x: -6, z: 100.5 }, rot: 0, lacet: Math.PI, tangage: 0.35, distance: 9, message: "🛗 Retour sur le parvis." }, portee: 3 });
  interactifs.push({ x: -6, z: 79.6, l: 6, h: 1.8, p: 3, libelle: "🥁 Atelier de djembé avec les griots (700 F)", action: "quartier", arg: { service: "djembe", mode: "assis", x: -6, z: 80.6, rot: Math.PI, y: 0.2, code: 2, message: "🥁 Les mains frappent la peau : tam, ta-tam, tam !", detail: "Le griot compte les temps avec vous." }, portee: 3.6 });
  // le soleil de la tour : un disque d'or et ses rayons, qui tourne tout doucement (objet a part, dessine autour de son centre)
  const soleil = [piece(new CylinderGeometry(5, 5, 0.9, 28, 1).rotateZ(Math.PI / 2), OR), piece(new CylinderGeometry(3.6, 3.6, 1.2, 28, 1).rotateZ(Math.PI / 2), "#E0791B")];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    soleil.push(barre([0, Math.cos(a) * 5.4, Math.sin(a) * 5.4], [0, Math.cos(a) * (k % 2 ? 8.2 : 9.6), Math.sin(a) * (k % 2 ? 8.2 : 9.6)], 0.2, OR, 5));
  }
  const grp = new Group();
  const msoleil = new Mesh(fusion(soleil), ctx.Mat({ vertexColors: true, roughness: 0.35, metalness: 0.6 }));
  msoleil.castShadow = true;
  grp.add(msoleil);
  grp.position.set(cx, haut + 7.6, cz);
  ctx.racine.add(grp);
  const halo = [];
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; halo.push([cx + 0.7, haut + 7.6 + Math.cos(a) * 9.8, cz + Math.sin(a) * 9.8]); }
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; halo.push([cx + 0.7, haut + 7.6 + Math.cos(a) * 5.2, cz + Math.sin(a) * 5.2]); }
  ctx.nuit.push(lumieres(halo, "#FFD27A", 0.28, 2.4));
  ctx.anim.push((dt) => { grp.rotation.x += dt * 0.12; });
  return l;
}

// ---------------------------------------------------------------- l'Arene des lutteurs (au milieu de l'hippodrome)
export const ARENE = { x0: 253, x1: 303, z0: 375, z1: 419, cx: 278, cz: 397 };
function arene(ctx) {
  const { interactifs, obstacles } = ctx;
  const { cx, cz } = ARENE;
  const l = [];
  // le sable de l'arene (un disque de 10 m), une corde tressee tout autour avec un portail au sud
  const sable = new LatheGeometry([new Vector2(0, 0), new Vector2(10.4, 0), new Vector2(10.4, 0.05), new Vector2(0, 0.05)], 36);
  l.push(piece(sable, "#E2C38E", cx, 0.14, cz), piece(new LatheGeometry([new Vector2(6.2, 0), new Vector2(6.2, 0.03), new Vector2(6.35, 0.03), new Vector2(6.35, 0)], 36), "#B5693B", cx, 0.2, cz));
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2;
    if (Math.sin(a) > 0.82) continue;                                            // le portail (au sud)
    const x = cx + Math.cos(a) * 10.6; const z = cz + Math.sin(a) * 10.6;
    l.push(tronc(0.07, 0.07, 1.1, 5, "#4A2F1B", x, 0.14, z), boule(0.12, k % 2 ? "#DC2626" : "#F5E6C8", x, 1.3, z));
    obstacle(obstacles, x, z, 0.35, 0.35);
  }
  // les gradins du nord, de l'ouest et de l'est : trois marches de brique crue peintes de bandes
  const gradin = (x0, x1, z0, z1, axe) => {
    for (let k = 0; k < 3; k++) {
      const [a0, a1, b0, b1] = axe === "z" ? [x0, x1, z0 + k * 1.8, z0 + (k + 1) * 1.8] : [x0 + k * 1.8, x0 + (k + 1) * 1.8, z0, z1];
      l.push(boite(a1 - a0, 0.55 + k * 0.55, b1 - b0, k % 2 ? "#C98B5C" : "#D9A072", (a0 + a1) / 2, 0.14, (b0 + b1) / 2));
      l.push(boite(a1 - a0 + 0.02, 0.08, b1 - b0 + 0.02, WAX[k * 2], (a0 + a1) / 2, 0.14 + 0.55 + k * 0.55, (b0 + b1) / 2));
    }
  };
  gradin(cx - 20, cx + 20, 379, 0, "z"); obstacle(obstacles, cx, 382, 40, 5.4);
  gradin(cx - 24, cx - 18.6, cz - 8, cz + 8, "x"); gradin(cx + 18.6, cx + 24, cz - 8, cz + 8, "x");
  obstacle(obstacles, cx - 21.3, cz, 5.4, 16); obstacle(obstacles, cx + 21.3, cz, 5.4, 16);
  // les bannieres de wax au bout de grands mats, un tam-tam geant au bord (une peau tendue sur un fut)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    if (Math.sin(a) > 0.7) continue;
    const x = cx + Math.cos(a) * 14.5; const z = cz + Math.sin(a) * 14.5;
    l.push(tronc(0.08, 0.1, 7, 5, "#4A2F1B", x, 0.14, z), boite(0.05, 2.4, 1.3, WAX[k % WAX.length], x, 4.4, z + 0.7), boite(0.05, 1.0, 1.3, "#F5E6C8", x, 3.9, z + 0.7));
    obstacle(obstacles, x, z, 0.4, 0.4);
  }
  // deux lutteurs, torse nu, pagne de wax : l'un souleve l'autre
  for (const [dx, c1, c2] of [[-0.55, "#7B4B2A", "#2563EB"], [0.55, "#5A3420", "#DC2626"]]) {
    l.push(tronc(0.2, 0.26, 0.85, 7, c2, cx + dx, 0.2, cz), boule(0.3, c1, cx + dx, 1.35, cz, 1, 1.2, 0.8), boule(0.16, c1, cx + dx, 1.85, cz), boite(0.9, 0.18, 0.28, c1, cx, 1.25, cz));
  }
  // le cercle des tam-tams (au sud-ouest de l'arene) : cinq fûts et des tabourets
  for (let k = 0; k < 5; k++) {
    const a = 0.6 + k * 0.55; const x = cx - 14 + Math.cos(a) * 2.6; const z = cz + 9 + Math.sin(a) * 2.6;
    l.push(piece(new CylinderGeometry(0.4, 0.26, 1.1, 10, 1).translate(0, 0.55, 0), k % 2 ? "#7A3E1D" : "#9A5A2A", x, 0.14, z), boule(0.38, "#F5E6C8", x, 1.28, z, 1, 0.12, 1));
    obstacle(obstacles, x, z, 0.8, 0.8);
  }
  ctx.nuit.push(lumieres([...Array.from({ length: 12 }, (_, k) => [cx + Math.cos(k * 0.52 + 3.3) * 11, 1.5, cz + Math.sin(k * 0.52 + 3.3) * 11]), [cx - 8, 3.6, 380.2], [cx, 3.6, 380.2], [cx + 8, 3.6, 380.2]], "#FFC24D", 0.2, 1.6));
  interactifs.push({ x: cx, z: 385.6, l: 8, h: 1.6, p: 2, libelle: "🤼 Assister au tournoi de lutte (800 F)", action: "quartier", arg: { service: "lutte", mode: "assis", x: cx, z: 385.8, rot: 0, y: 0.35, code: 2, message: "🤼 Le tambour roule, les lutteurs s’empoignent !", detail: "La foule scande le nom du favori." }, portee: 4 });
  interactifs.push({ x: cx - 14, z: cz + 11.5, l: 6, h: 1.4, p: 3, libelle: "🥁 Danser avec les tam-tams (gratuit)", action: "quartier", arg: { service: "tam-tam", mode: "geste", geste: "applaudit", duree: 4, message: "💃 Les tam-tams battent, tout le monde danse !" }, portee: 4 });
  return l;
}

// ---------------------------------------------------------------- les toits de Soléra
// toits-terrasses ouverts : pergolas de tôle colorée, citernes sur pilotis, petits toits de tôle rouge sur les bâtiments bas
function toitsSoleraux(ctx, batiments) {
  const l = [];
  const eco = ctx.qualite === "economie";
  for (const b of batiments) {
    const larg = b.x1 - b.x0; const prof = b.z1 - b.z0;
    if (larg < 5 || prof < 5) continue;
    const u = alea(b.x0, b.z0, 3);
    const y = b.etages > 0 ? b.haut + 0.55 : b.haut + 0.2;
    const cxm = (b.x0 + b.x1) / 2; const czm = (b.z0 + b.z1) / 2;
    if (b.etages === 0) {
      if (u < 0.7) l.push(pignon(larg + 0.5, prof + 0.5, 1.5, u < 0.35 ? "#A94B2B" : "#7B8794", cxm, y, czm));
    } else if (u < 0.55) {
      const px0 = b.x0 + 1.2; const px1 = Math.min(b.x1 - 1.2, px0 + 5.5); const pz0 = b.z0 + 1.2; const pz1 = Math.min(b.z1 - 1.2, pz0 + 4.5);
      if (px1 - px0 > 2 && pz1 - pz0 > 2) {
        for (const [x, z] of [[px0, pz0], [px1, pz0], [px0, pz1], [px1, pz1]]) l.push(boite(0.14, 2.3, 0.14, "#5C3A1E", x, y, z));
        l.push(boite(px1 - px0 + 0.8, 0.12, pz1 - pz0 + 0.8, WAX[Math.floor(u * 40) % WAX.length], (px0 + px1) / 2, y + 2.3, (pz0 + pz1) / 2));
        if (!eco) l.push(boite(1.4, 0.55, 0.7, "#8B6B45", px0 + 1, y, pz1 - 0.6), boule(0.18, "#16A34A", px0 + 1, y + 0.75, pz1 - 0.6));
      }
    } else if (u < 0.7 && !eco) {                       // une citerne sur pilotis
      const x = b.x1 - 2; const z = b.z1 - 2;
      for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) l.push(boite(0.1, 1.8, 0.1, "#5B6770", x + dx, y, z + dz));
      l.push(piece(new CylinderGeometry(1.0, 1.0, 1.5, 10, 1).translate(0, 0.75, 0), "#2E6FA8", x, y + 1.8, z), cone(1.05, 0.5, 10, "#1F4E79", x, y + 3.3, z));
    }
    // un bandeau de wax peint au sommet de la facade (une frise de petits carres de couleur)
    if (b.etages >= 1 && !eco && u > 0.55) {
      const n = Math.floor(larg / 1.1);
      for (let k = 0; k < n && k < 14; k++) {
        const col = WAX[(k + Math.floor(u * 9)) % WAX.length];
        if (b.face === "n") l.push(boite(0.8, 0.5, 0.06, col, b.x0 + 0.8 + k * 1.1, b.haut - 0.9, b.z0 - 0.2));
        else if (b.face === "s") l.push(boite(0.8, 0.5, 0.06, col, b.x0 + 0.8 + k * 1.1, b.haut - 0.9, b.z1 + 0.2));
      }
    }
  }
  return l;
}

// ---------------------------------------------------------------- l'ensemble
export function construire(ctx) {
  const c = { ...ctx, ouvertures: [], rampes: [], nuit: [], anim: [] };
  const pieces = [...citeLacustre(c), ...tourDuSoleil(c), ...arene(c)];
  c.racine.add(meshLieux(c, pieces));
  c.racine.add(meshLieux(c, toitsSoleraux(c, ctx.batiments || []), { ombre: false }));
  for (const n of c.nuit) { n.visible = false; c.racine.add(n); }
  return { lumieres: c.nuit, rampes: c.rampes, ouvertures: c.ouvertures, animer: (dt) => c.anim.forEach((f) => f(dt)) };
}

// la Nuit des tam-tams : toutes les 40 minutes, 5 minutes de feu d'artifice au-dessus de la Tour du Soleil
export const fete = (m) => creerFete(m, { nom: "🎆 Nuit des tam-tams", texte: "Les griots battent le rappel : feu d’artifice au-dessus de la Tour du Soleil, tam-tams sur l’arène !", periodeMin: 40, dureeMin: 5, decalageMin: 7, centre: [TOUR.x + OX, 0, TOUR.z + OZ], couleurs: ["#FFD166", "#F97316"], hauteur: 40, etendue: 16 });
export { OX, OZ };
