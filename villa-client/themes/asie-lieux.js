// Mizukaze : les lieux que les autres villes n'ont pas (voir docs/VILLES_UNIQUES.md). Tout est inventé.
//  - le Grand Torii flottant : le monument de la ville (un portique rouge de 15 m dans la rivière) et son pavillon des danses
//    sacrées, où l'on entre ;
//  - le marché flottant des jonques et son bateau-karaoké (cabine visitable), croisière des lanternes en jonque ;
//  - l'onsen de la Source : bains chauds de pierre au milieu de l'hippodrome, maison des vestiaires ;
//  - la ligne Mousson : un viaduc le long de la rivière et un train rapide qui passe toutes les 40 secondes.
// Les toits de Mizukaze sont à tuiles sombres aux avant-toits relevés, avec lanternes et enseignes verticales.
import { BoxGeometry, CylinderGeometry, Group, Mesh } from "three";
import { alea, banc, barre, boite, boule, cone, creerFete, emissif, meshLieux, piece, plateforme, pyramide, salle, tronc } from "./kit.js";
import { fusion, lumieres, mur, obstacle } from "./commun.js";
import { OX, OZ } from "../../lib/jeux/ville.js";

const ROUGE = "#C8302A";
const LAQUE = "#7A1F1A";
const NOIR = "#1C1917";
const BOIS = "#8A5A33";
const BAMBOU = "#B9A24F";
const NEONS = ["#FF2E88", "#22D3EE", "#A78BFA", "#FACC15", "#34D399", "#FB7185"];

// une jonque : coque sombre aux extremites relevees, une cabine, deux mats et des voiles a lattes. rot : 0 = le long de x
function jonque(x, y, z, rot, couleurVoile) {
  const long = Math.abs(Math.cos(rot)) > 0.7;
  const B = (lx, ly, lz, w, h, p, c) => boite(long ? w : p, h, long ? p : w, c, x + (long ? lx : lz), y + ly, z + (long ? lz : lx));
  const l = [B(0, 0, 0, 7.4, 0.9, 2.5, "#5A2E1B"), B(-4.0, 0.5, 0, 1.6, 0.9, 2.1, "#6E3A22"), B(4.0, 0.5, 0, 1.6, 0.9, 2.1, "#6E3A22"), B(1.8, 0.9, 0, 2.4, 1.3, 1.9, "#8A4B2A"), B(1.8, 2.2, 0, 2.8, 0.18, 2.3, ROUGE)];
  for (const [mx, h] of [[-1.5, 6.4], [0.6, 5.4]]) {
    l.push(long ? tronc(0.1, 0.13, h, 5, "#3A2415", x + mx, y + 0.9, z) : tronc(0.1, 0.13, h, 5, "#3A2415", x, y + 0.9, z + mx));
    l.push(B(mx + 0.4, 1.2 + h * 0.4, 0, 0.06, h * 0.62, 2.6, couleurVoile));
    for (let k = 0; k < 4; k++) l.push(B(mx + 0.4, 1.6 + k * h * 0.15, 0, 0.1, 0.07, 2.7, "#3A2415"));
  }
  return l;
}

// ---------------------------------------------------------------- le Grand Torii et son pavillon
export const TORII = { x: -3, z: 90, h: 15 };
function torii(ctx) {
  const { interactifs, obstacles } = ctx;
  const l = plateforme(ctx, [{ x0: -8, x1: 33, z0: 88.5, z1: 91.5 }, { x0: -18, x1: -8, z0: 83, z1: 97 }], { couleur: "#A5764A", rambarde: LAQUE, pilotis: "#3A2415" });
  const { x, z, h } = TORII;
  for (const dz of [-5.2, 5.2]) {
    l.push(piece(new CylinderGeometry(0.72, 0.95, h + 1.4, 12, 1).translate(0, (h + 1.4) / 2, 0), ROUGE, x, -1.4, z + dz), piece(new CylinderGeometry(0.98, 0.98, 0.7, 12, 1), NOIR, x, 0.0, z + dz));
    obstacle(obstacles, x, z + dz, 1.9, 1.9);
  }
  // les deux poutres : le nuki (droit, rouge) et le kasagi (noir, aux bouts releves)
  l.push(boite(1.0, 0.65, 15.4, ROUGE, x, h - 3.6, z), boite(0.5, 2.6, 0.5, LAQUE, x, h - 3.0, z), boite(2.0, 0.55, 28, NOIR, x, h - 0.7, z), boite(1.8, 0.6, 26.4, ROUGE, x, h - 1.4, z));
  for (const s of [-1, 1]) l.push(piece(new BoxGeometry(2.0, 0.55, 3.4), NOIR, x, h - 0.45, z + s * 14.7, s * 0.22, 0), piece(new BoxGeometry(1.8, 0.5, 2.0), ROUGE, x, h - 1.15, z + s * 13.8, s * 0.12, 0));
  // la tablette doree au centre
  l.push(boite(0.3, 2.0, 1.6, "#0F172A", x - 0.1, h - 3.0, z), boite(0.34, 1.4, 1.0, "#D9A441", x - 0.12, h - 2.7, z));
  // les lanternes de pierre le long de la passerelle
  for (let i = 0; i < 6; i++) for (const dz of [-1.9, 1.9]) {
    const lx = 28 - i * 5;
    if (Math.abs(lx - x) < 2.5) continue;
    l.push(boite(0.4, 0.9, 0.4, "#8C8C94", lx, 0.16, z + dz), boite(0.7, 0.3, 0.7, "#6E6E76", lx, 1.06, z + dz), boite(0.5, 0.22, 0.5, "#9A9AA2", lx, 1.4, z + dz));
  }
  // le pavillon des danses sacrees : une salle laquee, un toit a deux etages, une scene surelevee, des tambours taiko
  l.push(...salle(ctx, { x0: -17.2, x1: -9.6, z0: 84.4, z1: 95.6, h: 3.6, murs: "#F0E1C0", plinthe: LAQUE, toitCouleur: "#2F3D4A", toit: "pagode", portes: [{ face: "e", c: 90, l: 3.2 }], sol: "#9A6B3F" }));
  for (const dz of [-5.5, 5.5]) for (const dx of [-17.2, -9.6]) l.push(boite(0.45, 3.6, 0.45, ROUGE, dx, 0.16, 90 + dz));
  l.push(boite(4.4, 0.5, 8, "#B07A47", -14.2, 0.16, 90), boite(4.5, 0.08, 8.1, ROUGE, -14.2, 0.66, 90));
  obstacle(obstacles, -14.2, 90, 4.6, 8.2);
  for (const dz of [-2.4, 0, 2.4]) l.push(piece(new CylinderGeometry(0.55, 0.55, 0.9, 14, 1).translate(0, 0.45, 0).rotateZ(0.0), "#7A3E1D", -11.2, 0.16, 90 + dz), boule(0.5, "#F5E6C8", -11.2, 1.06, 90 + dz, 1, 0.12, 1), boite(0.9, 0.2, 0.9, ROUGE, -11.2, 0.16, 90 + dz));
  obstacle(obstacles, -11.2, 90, 1.2, 6.2);
  for (let i = 0; i < 5; i++) l.push(boule(0.34, i % 2 ? ROUGE : "#F5E6C8", -16.6 + i * 1.5, 3.0, 84.7, 1, 1.3, 1));
  ctx.nuit.push(lumieres([...Array.from({ length: 5 }, (_, i) => [-16.6 + i * 1.5, 3.0, 84.9]), ...Array.from({ length: 6 }, (_, i) => [28 - i * 5, 1.9, 88.1]), ...Array.from({ length: 6 }, (_, i) => [28 - i * 5, 1.9, 91.9]), [x, h - 3.0, z - 4], [x, h - 3.0, z + 4], [x, h - 6, z - 5.2], [x, h - 6, z + 5.2]], "#FF8A5C", 0.26, 2.1));
  interactifs.push({ x: -10.4, z: 90, l: 4, h: 2, p: 6, libelle: "💃 Danse sacrée kagura au pavillon (600 F)", action: "quartier", arg: { service: "kagura", mode: "geste", geste: "applaudit", duree: 4, message: "💃 Les taiko résonnent, les manches de soie tournent…", detail: "Le torii rougeoie sur l’eau noire." }, portee: 4 });
  interactifs.push({ x: -14.2, z: 85.2, l: 4, h: 1.6, p: 1.6, libelle: "🏮 Regarder le spectacle depuis la scène (gratuit)", action: "quartier", arg: { mode: "assis", x: -14.2, z: 85.6, rot: 0, y: 0.7, code: 2, message: "🏮 Assis au bord de la scène, face aux tambours." }, portee: 3 });
  return l;
}

// ---------------------------------------------------------------- le marche flottant et le bateau-karaoke
export const MARCHE_FLOTTANT = { x0: -18, x1: 30, z0: 204, z1: 262 };
function marcheFlottant(ctx) {
  const { interactifs, obstacles } = ctx;
  const l = plateforme(ctx, [{ x0: 20, x1: 33, z0: 228, z1: 231 }, { x0: -4, x1: 20, z0: 214, z1: 244 }, { x0: -16, x1: -4, z0: 224, z1: 234 }, { x0: 0, x1: 16, z0: 244, z1: 247 }], { couleur: "#9A6B3F", rambarde: LAQUE, pilotis: "#3A2415" });
  // la porte de bienvenue : un petit torii a l'entree de la passerelle, des guirlandes de lanternes au-dessus du marche
  l.push(boite(0.4, 4.2, 0.4, ROUGE, 26, 0.16, 226.8), boite(0.4, 4.2, 0.4, ROUGE, 26, 0.16, 232.2), boite(0.5, 0.4, 7.2, NOIR, 26, 4.4, 229.5), boite(0.4, 0.3, 6.2, ROUGE, 26, 3.7, 229.5));
  const lan = [];
  for (const z of [217, 241]) for (let x = -2; x <= 18; x += 1.6) { const y = 3.6 + Math.sin((x + 2) * 0.9) * 0.18; l.push(boule(0.22, ROUGE, x, y, z, 1, 1.25, 1)); lan.push([x, y, z]); }
  // six etals sous auvent raye, des paniers de legumes, des brochettes
  const auv = ["#C8302A", "#F8FAFC"];
  [[2, 219.5], [8, 219.5], [14, 219.5], [2, 238.5], [8, 238.5], [14, 238.5]].forEach(([x, z], i) => {
    l.push(boite(3.2, 0.9, 1.3, BOIS, x, 0.16, z), boite(0.1, 2.5, 0.1, "#3A2415", x - 1.5, 0.16, z + (z > 229 ? 0.6 : -0.6)), boite(0.1, 2.5, 0.1, "#3A2415", x + 1.5, 0.16, z + (z > 229 ? 0.6 : -0.6)));
    for (let k = 0; k < 6; k++) l.push(boite(0.55, 0.12, z > 229 ? 2.4 : 2.4, auv[k % 2], x - 1.4 + k * 0.56, 2.6 + (z > 229 ? 0.12 : 0.12), z + (z > 229 ? 0.6 : -0.6)));
    for (let j = 0; j < 4; j++) l.push(boule(0.2, ["#EF4444", "#F59E0B", "#84CC16", "#F5E6C8"][(i + j) % 4], x - 1.0 + j * 0.65, 1.15, z, 1, 0.8, 1));
    obstacle(obstacles, x, z, 3.4, 1.6);
  });
  // les jonques amarrees autour du ponton
  [[8, 210.3, 0, "#D9A441"], [-1.5, 210.3, 0, "#C8302A"], [24, 248.8, 0, "#2F7D6B"], [-10, 241, Math.PI / 2, "#E8B04A"], [-10.5, 217, Math.PI / 2, "#C8302A"]].forEach(([x, z, r, c]) => l.push(...jonque(x, -0.4, z, r, c)));
  // le bateau-karaoke : une cabine visitable sur le ponton de l'ouest, toit de pagode, ecran et enseigne qui brillent
  l.push(...salle(ctx, { x0: -15.2, x1: -6.4, z0: 225.2, z1: 232.8, h: 3.3, murs: "#2B1B3F", plinthe: "#1B1030", toitCouleur: "#5B21B6", toit: "pagode", portes: [{ face: "e", c: 229, l: 2.4 }], sol: "#2A1840" }));
  l.push(...banc(-9.5, 226.2, "#5B21B6"), ...banc(-9.5, 231.8, "#5B21B6"), ...banc(-12.5, 226.2, "#5B21B6"), ...banc(-12.5, 231.8, "#5B21B6"), tronc(0.04, 0.04, 1.5, 5, "#A1A1AA", -10.8, 0.16, 229), boule(0.1, "#E5E7EB", -10.8, 1.7, 229));
  obstacle(obstacles, -10.8, 229, 0.6, 0.6);
  ctx.neons.push(boite(0.1, 1.9, 4.8, "#38BDF8", -14.95, 0.9, 229), boite(0.1, 0.5, 6.2, "#F472B6", -6.35, 3.5, 229), boule(0.4, "#FDE68A", -10.8, 3.0, 229), ...[0, 1, 2, 3].map((i) => boite(0.12, 0.3, 0.3, NEONS[i], -14.9, 2.9, 226.4 + i * 1.7)));
  ctx.nuit.push(lumieres([...lan, [-6.4, 3.9, 227], [-6.4, 3.9, 231]], "#FF6B4A", 0.2, 1.9));
  interactifs.push({ x: -5, z: 229, l: 3.4, h: 1.8, p: 4, libelle: "🎤 Chanter au bateau-karaoké (1 800 F)", action: "quartier", arg: { service: "karaoke-bateau", mode: "assis", x: -12.4, z: 229, rot: Math.PI / 2, y: 0.5, code: 2, message: "🎤 Le micro est à vous : la salle chante en chœur !", detail: "Les paroles défilent sur l’écran, les néons clignotent." }, portee: 3.8 });
  interactifs.push({ x: 8, z: 228.5, l: 10, h: 1.8, p: 3, libelle: "🍢 Brochettes grillées du marché flottant (900 F)", action: "quartier", arg: { service: "brochettes-jonque", mode: "geste", geste: "manger", message: "🍢 Poulet laqué, fumée sucrée : les brochettes du marché flottant !" }, portee: 5 });
  interactifs.push({ x: 14, z: 245.6, l: 4, h: 1.6, p: 2, libelle: "🏮 Croisière des lanternes en jonque (1 400 F)", action: "quartier", arg: { service: "croisiere", mode: "parcours", chemin: [[14, 245.6], [19, 251], [17, 260], [6, 262], [-8, 260], [-16, 252], [-12, 248], [-2, 249.5], [8, 249], [14, 245.6]], duree: 15, code: 2, message: "🏮 La jonque s’éloigne du ponton, lanternes allumées…", detail: "Le viaduc de la ligne Mousson file au-dessus de l’eau.", fin: "🏮 Retour au ponton." }, portee: 3.6 });
  return l;
}

// ---------------------------------------------------------------- l'onsen de la Source (au milieu de l'hippodrome)
export const ONSEN = { x0: 253, x1: 303, z0: 375, z1: 419, cx: 278, cz: 397 };
function onsen(ctx) {
  const { interactifs, obstacles } = ctx;
  const l = [];
  const X0 = 256; const X1 = 300; const Z0 = 379; const Z1 = 415;
  // la cloture de bambou (une porte au sud) : des panneaux de bambou entre des poteaux
  const pan = (x0, x1, z0, z1) => {
    const long = Math.max(x1 - x0, z1 - z0);
    for (let s = 0; s < long; s += 2) {
      const a = x1 - x0 > z1 - z0;
      l.push(boite(a ? 1.9 : 0.14, 2.7, a ? 0.14 : 1.9, BAMBOU, a ? x0 + s + 1 : (x0 + x1) / 2, 0.14, a ? (z0 + z1) / 2 : z0 + s + 1), boite(a ? 0.16 : 0.2, 3.0, a ? 0.2 : 0.16, "#6B5A24", a ? x0 + s : (x0 + x1) / 2, 0.14, a ? (z0 + z1) / 2 : z0 + s));
    }
    mur(ctx.murs, x0, x1, z0, z1);
  };
  pan(X0, X1, Z0 - 0.15, Z0 + 0.15); pan(X0 - 0.15, X0 + 0.15, Z0, Z1); pan(X1 - 0.15, X1 + 0.15, Z0, Z1);
  pan(X0, 276, Z1 - 0.15, Z1 + 0.15); pan(280, X1, Z1 - 0.15, Z1 + 0.15);
  l.push(boite(0.4, 3.6, 0.4, "#6B3F1D", 276, 0.14, Z1), boite(0.4, 3.6, 0.4, "#6B3F1D", 280, 0.14, Z1), boite(6, 0.5, 0.6, "#3A2415", 278, 3.6, Z1), boite(5, 0.3, 0.5, ROUGE, 278, 3.1, Z1));
  // les dalles de pierre : un chemin depuis la porte, des galets autour des bassins
  l.push(boite(44, 0.02, 36, "#8B8F96", 278, 0.15, 397), boite(4, 0.03, 34, "#B4B8BE", 278, 0.16, 397));
  // la maison des vestiaires, ou l'on entre
  l.push(...salle(ctx, { x0: 259, x1: 270, z0: 383, z1: 391, h: 3.1, murs: "#C9A56B", plinthe: "#6B3F1D", toitCouleur: "#2F3D4A", toit: "pignon", haut: 0.75, portes: [{ face: "s", c: 264.5, l: 2.4 }], sol: "#8A5A33" }));
  l.push(...banc(262, 384.8, BOIS), ...banc(266, 384.8, BOIS), boite(0.5, 0.35, 0.5, "#F8FAFC", 268.4, 0.14, 389.4), boite(0.5, 0.35, 0.5, "#F8FAFC", 268.4, 0.5, 389.4));
  // les trois bassins (un disque turquoise bordé de rochers) et leur vapeur (des boules claires)
  const bassins = [[287, 389, 5.2], [292, 404, 3.8], [276, 405, 4.4]];
  bassins.forEach(([x, z, r], j) => {
    l.push(piece(new CylinderGeometry(r + 0.5, r + 0.7, 0.55, 20, 1).translate(0, 0.27, 0), "#6E7279", x, 0.14, z), piece(new CylinderGeometry(r, r, 0.56, 20, 1).translate(0, 0.28, 0), "#5CCBDB", x, 0.18, z));
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2 + j; const rr = r + 0.5; l.push(boule(0.42 + alea(x, z, k) * 0.35, k % 3 ? "#7B8088" : "#5E6269", x + Math.cos(a) * rr, 0.5, z + Math.sin(a) * rr, 1, 0.8, 1)); }
    for (let k = 0; k < 5; k++) l.push(boule(0.8 + alea(z, x, k) * 0.5, "#F1F5F9", x + (alea(x, k, 1) - 0.5) * r, 1.3 + k * 0.35, z + (alea(k, z, 2) - 0.5) * r, 1, 0.7, 1));
    obstacle(obstacles, x, z, 2 * r + 1.4, 2 * r + 1.4);
  });
  // lanternes de pierre, un cerisier, des seaux de bois, quelques rochers
  for (const [x, z] of [[266, 410], [290, 396], [281, 383], [296, 411], [263, 398]]) l.push(boite(0.45, 1.1, 0.45, "#8C8C94", x, 0.14, z), boite(0.8, 0.35, 0.8, "#6E6E76", x, 1.24, z), boite(0.55, 0.3, 0.55, "#9A9AA2", x, 1.6, z));
  l.push(tronc(0.18, 0.28, 3.2, 6, "#4A3328", 297, 0.14, 392), ...[0, 1, 2, 3, 4].map((i) => boule(1.2 + (i % 3) * 0.3, i % 2 ? "#F7B6CF" : "#F2A0C0", 297 + Math.cos(i * 1.3) * 1.5, 3.6 + (i % 3) * 0.4, 392 + Math.sin(i * 1.3) * 1.5, 1, 0.8, 1)));
  obstacle(obstacles, 297, 392, 0.8, 0.8);
  ctx.nuit.push(lumieres([[266, 1.4, 410], [290, 1.4, 396], [281, 1.4, 383], [296, 1.4, 411], [263, 1.4, 398], [264.5, 3.0, 391.2], [278, 3.3, Z1 + 0.4]], "#FFB347", 0.2, 1.9));
  interactifs.push({ x: 276, z: 400, l: 7, h: 1.4, p: 2, libelle: "♨️ Se détendre à l’onsen de la Source (1 600 F)", action: "quartier", arg: { service: "onsen", mode: "assis", x: 276, z: 400.2, rot: Math.PI, y: 0.18, code: 2, message: "♨️ L’eau brûlante, la vapeur… tous les soucis s’en vont.", detail: "Les cerisiers perdent leurs pétales sur l’eau." }, portee: 3.4 });
  return l;
}

// ---------------------------------------------------------------- la ligne Mousson : viaduc et train rapide
function viaduc(ctx) {
  const l = [];
  const X = -13; const Y = 11;
  l.push(boite(3.6, 0.9, 432, "#C9CDD3", X, Y, 227), boite(0.3, 0.7, 432, "#8A9099", X - 1.7, Y + 0.9, 227), boite(0.3, 0.7, 432, "#8A9099", X + 1.7, Y + 0.9, 227), boite(1.7, 0.12, 432, "#3B4350", X - 0.6, Y + 0.92, 227), boite(1.7, 0.12, 432, "#3B4350", X + 0.6, Y + 0.92, 227));
  // les piles : un pas de 22 m, deplace hors des jetees, du pont et du bateau-karaoke
  const interdit = [[80, 100], [180, 200], [222, 236]];
  const zs = new Set();
  for (let z = 14; z < 438; z += 22) { const n = interdit.find(([a, b]) => z > a && z < b); if (n) { zs.add(n[0] - 1.5); zs.add(n[1] + 1.5); } else zs.add(z); }
  for (const z of zs) l.push(boite(1.6, Y, 1.6, "#B8BCC3", X, -0.9, z), boite(4.6, 0.8, 1.9, "#C9CDD3", X, Y - 0.8, z));
  // le train : six voitures blanches a bande bleue et un nez effile a chaque bout (le meme dans les deux sens)
  const train = [];
  for (let k = 0; k < 6; k++) {
    const z = k * 9.6;
    train.push(boite(3.0, 3.3, 9.2, "#F4F6F8", 0, 0, z), boite(3.04, 0.5, 9.2, "#1D4ED8", 0, 0.9, z), boite(3.04, 0.85, 8.2, "#7DB4D8", 0, 1.8, z), boite(2.4, 0.3, 8.8, "#CBD5E1", 0, 3.3, z));
  }
  for (const [z, s] of [[-4.6, -1], [6 * 9.6 - 4.6, 1]]) train.push(piece(new BoxGeometry(2.6, 2.4, 3.6), "#F4F6F8", 0, 1.2, z + s * 2.4, 0, 0), piece(new BoxGeometry(1.8, 1.4, 3.4), "#E5E9EE", 0, 1.0, z + s * 4.6, 0, 0), boite(1.6, 0.7, 0.4, "#0B2447", 0, 1.8, z + s * 6.1));
  const g = new Group();
  const mesh = new Mesh(fusion(train), ctx.Mat({ vertexColors: true, roughness: 0.35, metalness: 0.4 }));
  mesh.castShadow = true;
  g.add(mesh);
  g.position.set(X, Y + 1.1, -100);
  g.visible = false;
  ctx.racine.add(g);
  // le train passe toutes les 40 s, d'un bout a l'autre de la ville (en 7 s), dans un sens puis dans l'autre
  ctx.anim.push((dt, t) => {
    const c = (t % 80);
    const aller = c < 40;
    const u = (c % 40) / 7;
    g.visible = u < 1;
    if (!g.visible) return;
    const e = u * u * (3 - 2 * u);
    g.position.z = aller ? 4 - 60 + e * 520 - 0 : 520 - e * 520 - 40 + 4;
    g.rotation.y = aller ? 0 : Math.PI;
  });
  return l;
}

// ---------------------------------------------------------------- les toits de Mizukaze
function toitsAvantToit(ctx, batiments) {
  const l = []; const neons = []; const lan = [];
  const eco = ctx.qualite === "economie";
  const tuiles = ["#2F3D4A", "#264D44", "#4B2E2E", "#33384A", "#3A4A33"];
  for (const b of batiments) {
    const larg = b.x1 - b.x0; const prof = b.z1 - b.z0;
    if (larg < 5 || prof < 5) continue;
    const u = alea(b.x0, b.z0, 9);
    const y = b.etages > 0 ? b.haut + 0.55 : b.haut + 0.2;
    const cxm = (b.x0 + b.x1) / 2; const czm = (b.z0 + b.z1) / 2;
    const col = tuiles[Math.floor(u * 50) % tuiles.length];
    l.push(pyramide(larg + 1.8, prof + 1.8, b.etages > 0 ? 1.9 : 1.2, col, cxm, y, czm));
    l.push(boite(larg + 1.2, 0.22, prof + 1.2, "#1F2933", cxm, y - 0.06, czm));
    if (!eco) for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) l.push(cone(0.2, 0.8, 5, "#D9A441", cxm + dx * (larg / 2 + 0.85), y + 0.05, czm + dz * (prof / 2 + 0.85)));
    if (b.etages >= 3 && larg > 8) {              // un etage retrait coiffe d'un second toit : la silhouette de pagode
      l.push(boite(larg * 0.55, 1.8, prof * 0.55, "#E8DCC6", cxm, y + 1.5, czm), pyramide(larg * 0.55 + 1.6, prof * 0.55 + 1.6, 1.6, col, cxm, y + 3.3, czm));
    }
    if (!eco && b.etages >= 1 && (b.face === "n" || b.face === "s") && u > 0.35) {   // l'enseigne verticale au neon, en saillie sur la rue
      const x = b.x0 + 1.2 + u * (larg - 2.4); const z = b.face === "n" ? b.z0 - 0.45 : b.z1 + 0.45;
      neons.push(boite(0.25, 3.2 + u * 1.4, 0.9, NEONS[Math.floor(u * 97) % NEONS.length], x, 3.5, z));
    }
    if (!eco && b.etages >= 0 && (b.face === "n" || b.face === "s") && (ctx.qualite === "haute" || u > 0.5)) {   // des lanternes rouges au-dessus de la devanture
      const z = b.face === "n" ? b.z0 - 0.35 : b.z1 + 0.35;
      for (let k = 0; k < 2; k++) { const x = b.x0 + larg * (0.3 + k * 0.4); l.push(boule(0.25, ROUGE, x, 3.05, z, 1, 1.25, 1)); lan.push([x, 3.05, z]); }
    }
  }
  return { l, neons, lan };
}

// ---------------------------------------------------------------- l'ensemble
export function construire(ctx) {
  const c = { ...ctx, ouvertures: [], rampes: [], nuit: [], anim: [], neons: [] };
  c.racine.add(meshLieux(c, [...torii(c), ...marcheFlottant(c), ...onsen(c), ...viaduc(c)]));
  const t = toitsAvantToit(c, ctx.batiments || []);
  c.racine.add(meshLieux(c, t.l, { ombre: false }));
  if (t.neons.length) c.neons.push(...t.neons);
  if (t.lan.length) c.nuit.push(lumieres(t.lan, "#FF6B4A", 0.2, 1.8));
  if (c.neons.length) c.racine.add(emissif(c.neons, 1.5));       // enseignes et ecrans : ils brillent aussi le jour, le halo les fait rayonner la nuit
  for (const n of c.nuit) { n.visible = false; c.racine.add(n); }
  let temps = 0;
  return { lumieres: c.nuit, rampes: c.rampes, ouvertures: c.ouvertures, animer: (dt) => { temps += dt; c.anim.forEach((f) => f(dt, temps)); } };
}

// le Festival des lanternes : toutes les 40 minutes, 5 minutes de feu d'artifice au-dessus du Grand Torii
export const fete = (m) => creerFete(m, { nom: "🏮 Festival des lanternes", texte: "Les lanternes montent sur la rivière Lune : feu d’artifice au-dessus du Grand Torii !", periodeMin: 40, dureeMin: 5, decalageMin: 31, centre: [-3 + OX, 0, 90 + OZ], couleurs: ["#FB7185", "#FDE047"], hauteur: 30, etendue: 16 });
void barre;
