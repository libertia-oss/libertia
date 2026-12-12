// Rocamar : les lieux que les autres villes n'ont pas (voir docs/VILLES_UNIQUES.md). Tout est inventé.
//  - le Pier de Rocamar : le monument de la ville (la Grande roue Skywheel de 38 m, qui tourne), son manège, ses kiosques,
//    sa nacelle panoramique à 21 m ;
//  - le Skatepark du Boardwalk, sur un ponton de la baie ;
//  - les Studios Mirador, au milieu de l'hippodrome : deux plateaux de tournage qu'on visite, un tapis rouge, un cinéma en plein air.
// Les toits de Rocamar sont étagés façon Art déco, avec châteaux d'eau en bois et grandes enseignes au néon.
import { BoxGeometry, CylinderGeometry, Group, Mesh } from "three";
import { alea, banc, barre, boite, boule, cone, creerFete, emissif, meshLieux, piece, plateforme, pyramide, salle, tronc } from "./kit.js";
import { fusion, lumieres, mur, obstacle } from "./commun.js";
import { OX, OZ } from "../../lib/jeux/ville.js";

const NEONS = ["#FF3B6B", "#22D3EE", "#FACC15", "#A3E635", "#F472B6", "#60A5FA"];
const ROUGE = "#C0392B";
const ACIER = "#C7CED6";

// ---------------------------------------------------------------- le Pier et sa Grande roue
export const PIER = { x: -4, z: 90, rayon: 17, moyeu: 21 };
function pier(ctx) {
  const { interactifs, obstacles } = ctx;
  const { x: wx, z: wz, rayon: R, moyeu: Y } = PIER;
  const l = plateforme(ctx, [{ x0: 4, x1: 33, z0: 85, z1: 95 }, { x0: -15, x1: 4, z0: 76, z1: 104 }], { couleur: "#B58B5A", rambarde: "#E8E2D6", pilotis: "#4A3A2A" });
  // les pieds en A de la roue (de chaque cote), l'axe, les panneaux d'entree
  for (const dx of [-2.4, 2.4]) for (const sz of [-1, 1]) {
    l.push(barre([wx + dx, 0.16, wz + sz * 10], [wx + dx * 0.4, Y, wz], 0.38, ACIER, 7));
    obstacle(obstacles, wx + dx, wz + sz * 10, 1.2, 1.2);
  }
  l.push(piece(new CylinderGeometry(0.9, 0.9, 6.4, 12, 1).rotateZ(Math.PI / 2), "#E8E2D6", wx, Y, wz));
  l.push(boite(8, 0.06, 6, ROUGE, wx + 6.5, 0.17, wz + 11.5));
  // la nacelle panoramique : une tour de 21 m au nord de la place (on y monte par la cabine), plate-forme close
  const T = { x: -9.5, z: 79.5, demi: 2.6, h: 21 };
  l.push(piece(new CylinderGeometry(0.9, 1.3, T.h, 8, 1).translate(0, T.h / 2, 0), ACIER, T.x, 0.16, T.z), boite(T.demi * 2 + 1.2, 0.35, T.demi * 2 + 1.2, "#E8E2D6", T.x, T.h - 0.35, T.z), piece(new CylinderGeometry(2.4, 2.4, 0.2, 14, 1), "#38BDF8", T.x, T.h + 2.9, T.z));
  for (const [a0, a1, b0, b1] of [[T.x - T.demi, T.x + T.demi, T.z - T.demi - 0.1, T.z - T.demi], [T.x - T.demi, T.x + T.demi, T.z + T.demi, T.z + T.demi + 0.1], [T.x - T.demi - 0.1, T.x - T.demi, T.z - T.demi, T.z + T.demi], [T.x + T.demi, T.x + T.demi + 0.1, T.z - T.demi, T.z + T.demi]]) {
    l.push(boite(a1 - a0, 1.1, b1 - b0, "#F8FAFC", (a0 + a1) / 2, T.h, (b0 + b1) / 2));
    mur(ctx.murs, a0 - 0.1, a1 + 0.1, b0 - 0.1, b1 + 0.1);
  }
  for (const [px, pz] of [[T.x - T.demi, T.z - T.demi], [T.x + T.demi, T.z - T.demi], [T.x - T.demi, T.z + T.demi], [T.x + T.demi, T.z + T.demi]]) l.push(boite(0.16, 3, 0.16, ACIER, px, T.h, pz));
  ctx.rampes.push({ type: "estrade", x: T.x, z: T.z, rot: 0, l: T.demi * 2, p: T.demi * 2, h: T.h + 0.1 });
  obstacle(obstacles, T.x, T.z, 1.8, 1.8);
  // le manege : un plateau tournant, des chevaux de bois, un toit a rayures (tourne doucement)
  const manege = [piece(new CylinderGeometry(3.4, 3.4, 0.3, 20, 1), "#F5E6C8", 0, 0.4, 0), piece(new CylinderGeometry(0.35, 0.35, 3.6, 8, 1).translate(0, 1.8, 0), "#E8B04A", 0, 0.4, 0), piece(new CylinderGeometry(0.1, 3.9, 1.2, 20, 1).translate(0, 0.6, 0), ROUGE, 0, 4.0, 0), piece(new CylinderGeometry(0.1, 0.5, 0.5, 8, 1).translate(0, 0.25, 0), "#E8B04A", 0, 5.2, 0)];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2; const px = Math.cos(a) * 2.5; const pz = Math.sin(a) * 2.5;
    manege.push(barre([px, 0.6, pz], [px, 3.8, pz], 0.05, "#E8B04A", 4), boite(0.5, 0.6, 1.0, ["#F8FAFC", "#EF4444", "#38BDF8", "#FACC15"][k % 4], px, 1.5 + (k % 2) * 0.5, pz), boite(0.3, 0.5, 0.35, "#F8FAFC", px, 2.0 + (k % 2) * 0.5, pz + 0.55));
  }
  const gm = new Group();
  gm.add(new Mesh(fusion(manege), ctx.Mat({ vertexColors: true, roughness: 0.5, metalness: 0.2 })));
  gm.position.set(-10.5, 0.14, 100);
  ctx.racine.add(gm);
  obstacle(obstacles, -10.5, 100, 7.4, 7.4);
  ctx.anim.push((dt) => { gm.rotation.y += dt * 0.5; });
  ctx.nuit.push(lumieres(Array.from({ length: 12 }, (_, k) => [-10.5 + Math.cos(k * 0.52) * 3.8, 3.5, 100 + Math.sin(k * 0.52) * 3.8]), "#FFD27A", 0.16, 1.8));
  // les kiosques du boardwalk (barbe a papa, tir aux boites, hot-dogs), sous des auvents a rayures
  const kiosques = [[9, 87.2, 1, "#FF6FB5", "BARBE À PAPA"], [16, 87.2, 1, "#22D3EE", "TIR AUX BOÎTES"], [23, 87.2, 1, "#FACC15", "HOT-DOGS"], [9, 92.8, -1, "#A3E635", "POP-CORN"], [16, 92.8, -1, "#F472B6", "LIMONADE"], [23, 92.8, -1, "#60A5FA", "SOUVENIRS"]];
  kiosques.forEach(([x, z, s, c], i) => {
    l.push(boite(3.6, 2.4, 2.0, "#F8FAFC", x, 0.16, z), boite(3.9, 0.3, 2.9, c, x, 2.5, z - s * 0.4));
    for (let k = 0; k < 7; k++) l.push(boite(0.52, 0.1, 0.9, k % 2 ? "#F8FAFC" : c, x - 1.55 + k * 0.52, 2.2, z - s * 1.4));
    l.push(boite(3.2, 0.9, 0.5, "#6E4A2A", x, 0.16, z - s * 1.0));
    obstacle(obstacles, x, z, 3.8, 2.6);
    ctx.neons.push(boite(2.6, 0.5, 0.1, c, x, 2.85, z - s * 1.45 + (s > 0 ? 0 : 0.9)));
    void i;
  });
  // un phare rouge et blanc au bout du pier, une rangee de lampadaires de fonte
  for (let k = 0; k < 8; k++) l.push(piece(new CylinderGeometry(0.55 - k * 0.02, 0.62 - k * 0.02, 1.1, 10, 1).translate(0, 0.55, 0), k % 2 ? ROUGE : "#F8FAFC", -13, 0.16 + k * 1.1, 83.5));
  l.push(piece(new CylinderGeometry(0.8, 0.5, 0.5, 10, 1).translate(0, 0.25, 0), "#1F2937", -13, 9.1, 83.5), cone(0.9, 1.1, 10, ROUGE, -13, 9.6, 83.5));
  ctx.neons.push(boule(0.5, "#FFF3B0", -13, 9.5, 83.5));
  obstacle(obstacles, -13, 83.5, 1.4, 1.4);
  for (let x = 6; x < 32; x += 6) for (const z of [85.5, 94.5]) l.push(tronc(0.05, 0.08, 3.2, 6, "#1F2937", x, 0.16, z), boule(0.2, "#FFF3B0", x, 3.4, z));
  ctx.nuit.push(lumieres(Array.from({ length: 8 }, (_, k) => [6 + k * 6 > 31 ? 30 : 6 + k * 6, 3.4, k % 2 ? 94.5 : 85.5]), "#FFE9A8", 0.22, 1.9));
  interactifs.push({ x: T.x, z: T.z + 4.4, l: 5, h: 2, p: 3, libelle: "🎡 Monter à la nacelle de la Grande roue (1 500 F)", action: "quartier", arg: { service: "grande-roue", mode: "monter", vers: { x: T.x, z: T.z + 1.3 }, rot: Math.PI, lacet: 0.5, tangage: 0.2, distance: 15, message: "🎡 La nacelle s’élève au-dessus de la baie…", detail: "Toute la ville s’allume à vos pieds." }, portee: 4.2 });
  interactifs.push({ x: T.x, z: T.z + 1.3, l: 3, h: 2, p: 3, libelle: "🛗 Redescendre sur le pier", action: "quartier", arg: { mode: "monter", vers: { x: T.x, z: T.z + 5.6 }, rot: 0, lacet: Math.PI, tangage: 0.35, distance: 9, message: "🛗 Retour sur le pier." }, portee: 3 });
  interactifs.push({ x: 9, z: 89, l: 3.6, h: 2, p: 2, libelle: "🍭 Barbe à papa (500 F)", action: "quartier", arg: { service: "barbe-papa", mode: "geste", geste: "manger", message: "🍭 Du sucre rose filé, collant et délicieux !" }, portee: 3.4 });
  interactifs.push({ x: 16, z: 89, l: 3.6, h: 2, p: 2, libelle: "🎯 Tir aux boîtes de conserve (900 F)", action: "quartier", arg: { service: "tir-boites", mode: "geste", geste: "saut", duree: 2, message: "🎯 Pan ! Toute la pyramide de boîtes s’effondre !", detail: "Un ours en peluche pour le gagnant." }, portee: 3.4 });
  // la roue elle-meme : deux jantes, seize rayons, seize nacelles qui restent a l'horizontale (objet a part, tourne autour de l'axe x)
  const roue = [];
  const N = 24;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2; const b = ((k + 1) / N) * Math.PI * 2;
    for (const dx of [-1.1, 1.1]) roue.push(barre([dx, Math.cos(a) * R, Math.sin(a) * R], [dx, Math.cos(b) * R, Math.sin(b) * R], 0.16, "#F1F5F9", 5));
    roue.push(barre([-1.1, Math.cos(a) * R, Math.sin(a) * R], [1.1, Math.cos(a) * R, Math.sin(a) * R], 0.07, "#F1F5F9", 4));
  }
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; for (const dx of [-1.1, 1.1]) roue.push(barre([dx * 0.4, 0, 0], [dx, Math.cos(a) * R, Math.sin(a) * R], 0.08, "#DCE2E8", 4)); }
  const gr = new Group();
  const mr = new Mesh(fusion(roue), ctx.Mat({ vertexColors: true, roughness: 0.4, metalness: 0.5 }));
  mr.castShadow = true;
  gr.add(mr);
  const nacelleGeo = fusion([boite(1.9, 1.2, 1.5, "#EF4444", 0, -1.7, 0), boite(2.0, 0.15, 1.7, "#F8FAFC", 0, -0.5, 0), barre([-0.8, -0.5, 0], [0, 0, 0], 0.04, "#475569", 4), barre([0.8, -0.5, 0], [0, 0, 0], 0.04, "#475569", 4)]);
  const nacelleMat = ctx.Mat({ vertexColors: true, roughness: 0.5 });
  const nacelles = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const n = new Mesh(nacelleGeo, nacelleMat);
    n.position.set(0, Math.cos(a) * R, Math.sin(a) * R);
    n.userData.angle = a;
    gr.add(n);
    nacelles.push(n);
  }
  // l'eclairage de la jante : des points lumineux qui tournent avec la roue
  const jante = lumieres(Array.from({ length: 32 }, (_, k) => { const a = (k / 32) * Math.PI * 2; return [0, Math.cos(a) * (R + 0.3), Math.sin(a) * (R + 0.3)]; }), "#7DD3FC", 0.2, 2.4);
  jante.userData.dejaPose = true;
  gr.add(jante);
  ctx.nuit.push(jante);
  gr.position.set(wx, Y, wz);
  ctx.racine.add(gr);
  ctx.anim.push((dt) => { gr.rotation.x += dt * 0.07; for (const n of nacelles) n.rotation.x = -gr.rotation.x; });
  return l;
}

// ---------------------------------------------------------------- le Skatepark du Boardwalk
export const SKATE = { x0: -12, x1: 33, z0: 208, z1: 252 };
function skatepark(ctx) {
  const { interactifs, obstacles } = ctx;
  const l = plateforme(ctx, [{ x0: 20, x1: 33, z0: 228, z1: 231 }, { x0: -12, x1: 20, z0: 210, z1: 250 }], { couleur: "#8E959D", pilotis: "#4A3A2A", rambarde: "#1F2937" });
  const quart = (x, z, larg, prof, h, rot) => {      // un quart de pipe : un coin de beton (prisme) dont le haut est a h
    const g = new BoxGeometry(prof, h, larg);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 && p.getX(i) > 0) p.setY(i, 0);
    g.translate(0, h / 2, 0).rotateY(rot);
    return piece(g, "#A9B0B8", x, 0.16, z);
  };
  // le bol : deux quarts de pipe face a face avec un plat entre eux, des boites, des rails
  l.push(quart(-9.5, 218, 12, 4.5, 2.4, 0), quart(1.5, 218, 12, 4.5, 2.4, Math.PI), boite(2.4, 0.02, 12, "#8E959D", -4, 0.17, 218));
  obstacle(obstacles, -9.5, 218, 4.6, 12.2); obstacle(obstacles, 1.5, 218, 4.6, 12.2);
  l.push(boite(5, 0.6, 2.6, "#6B7280", 10, 0.16, 216), boite(5.2, 0.12, 2.8, "#F59E0B", 10, 0.76, 216)); obstacle(obstacles, 10, 216, 5.2, 2.8);
  l.push(boite(7, 0.12, 0.12, "#EF4444", 10, 0.7, 224), boite(0.1, 0.6, 0.1, "#334155", 7, 0.16, 224), boite(0.1, 0.6, 0.1, "#334155", 13, 0.16, 224)); obstacle(obstacles, 10, 224, 7.2, 0.3);
  l.push(boite(4, 1.0, 4, "#6B7280", 15, 0.16, 242), boite(4.2, 0.12, 4.2, "#22D3EE", 15, 1.16, 242), boite(0.18, 1.0, 5, "#334155", 12.9, 0.16, 242)); obstacle(obstacles, 15, 242, 4.4, 4.4);
  for (const [x, z] of [[-8, 240], [-1, 244]]) { l.push(quart(x, z, 7, 3.2, 1.4, Math.PI / 2)); obstacle(obstacles, x, z, 7, 3.4); }
  // le mur peint du fond : des fresques de graffiti (blocs de couleur)
  l.push(boite(0.4, 3.2, 38, "#4B5563", -11.8, 0.16, 230)); mur(ctx.murs, -12, -11.6, 211, 249);
  for (let i = 0; i < 11; i++) l.push(boite(0.06, 0.7 + alea(i, 3) * 1.6, 2.2 + alea(i, 5) * 1.2, NEONS[i % NEONS.length], -11.55, 0.5 + alea(i, 7) * 1.2, 212.4 + i * 3.4));
  // le food-truck « Tacos Ruta 9 » : une caisse chromee arrondie, un comptoir, des tables
  l.push(boite(6.6, 2.6, 2.5, "#E5E7EB", 2, 0.16, 247), boite(6.7, 0.6, 2.6, "#EF4444", 2, 1.2, 247), boite(4, 0.9, 0.2, "#1F2937", 2, 1.5, 245.7), boite(4.4, 0.18, 1.2, "#F59E0B", 2, 2.6, 245.2));
  for (const dx of [-3, 3]) l.push(piece(new CylinderGeometry(0.5, 0.5, 0.4, 10, 1).rotateX(Math.PI / 2), "#111827", 2 + dx * 0.7, 0.55, 245.6));
  obstacle(obstacles, 2, 247, 6.8, 2.8);
  l.push(...banc(-3, 247.4, "#F59E0B"), ...banc(6.5, 244.2, "#F59E0B"));
  ctx.neons.push(boite(3.6, 0.5, 0.1, "#FF3B6B", 2, 2.9, 245.8), boite(0.1, 0.5, 5, "#22D3EE", -11.5, 3.0, 230));
  ctx.nuit.push(lumieres([[-11, 3.3, 214], [-11, 3.3, 246], [20, 3.3, 214], [20, 3.3, 246]], "#FFE9A8", 0.22, 2));
  interactifs.push({ x: 17.4, z: 229.5, l: 3.6, h: 1.6, p: 4, libelle: "🛹 Session de skate au Boardwalk (900 F)", action: "quartier", arg: { service: "skate", mode: "parcours", chemin: [[17.4, 229.5], [12, 221], [4, 214.5], [-3, 224], [-6, 234], [2, 238], [10, 236], [14, 229], [8, 226], [0, 230], [8, 233], [17.4, 229.5]], duree: 10, code: 20, message: "🛹 Kickflip, grind, retombée parfaite !", detail: "Le bol, les rails, les boîtes : tout y passe.", fin: "🛹 Session terminée : les copains applaudissent." }, portee: 4 });
  interactifs.push({ x: 2, z: 244.6, l: 5, h: 1.8, p: 2.4, libelle: "🌮 Tacos du food-truck Ruta 9 (800 F)", action: "quartier", arg: { service: "tacos", mode: "geste", geste: "manger", message: "🌮 Bœuf grillé, coriandre, citron vert : les tacos de Ruta 9 !" }, portee: 3.8 });
  return l;
}

// ---------------------------------------------------------------- les Studios Mirador
export const STUDIOS = { x0: 253, x1: 303, z0: 375, z1: 419 };
function studios(ctx) {
  const { interactifs, obstacles } = ctx;
  const l = [];
  // deux plateaux (hangars) qu'on visite : portes de 6 m au sud, murs sombres, bandeau lumineux
  l.push(...salle(ctx, { x0: 257, x1: 273, z0: 379, z1: 393, h: 8.5, murs: "#CBD2D9", plinthe: "#7B8794", toitCouleur: "#4B5563", toit: "plat", portes: [{ face: "s", c: 265, l: 6, haut: 5 }], sol: "#4B5563" }));
  l.push(...salle(ctx, { x0: 283, x1: 299, z0: 379, z1: 393, h: 8.5, murs: "#F1D9A7", plinthe: "#9A6B3F", toitCouleur: "#6B7280", toit: "plat", portes: [{ face: "s", c: 291, l: 6, haut: 5 }], sol: "#3B4350" }));
  // plateau A : une rue de far west en facades (planches, enseignes, abreuvoir), des projecteurs sur pieds
  for (let i = 0; i < 4; i++) {
    const x = 260 + i * 3.6; const hh = 3.6 + (i % 2) * 1.2;
    l.push(boite(3.2, hh, 0.3, ["#B5835A", "#9A6B3F", "#C79A6B", "#8A5A33"][i], x, 0.12, 381.4), boite(3.4, 0.35, 0.5, "#4A2F1B", x, hh, 381.4), boite(1.0, 1.4, 0.35, "#E8DCC6", x, 0.9, 381.2));
    obstacle(obstacles, x, 381.4, 3.4, 0.6);
  }
  l.push(boite(3.5, 0.5, 0.9, "#6E4A2A", 268, 0.12, 387), boite(3.5, 0.2, 0.7, "#5CCBDB", 268, 0.5, 387)); obstacle(obstacles, 268, 387, 3.6, 1);
  // plateau B : un decor de science-fiction (portique de neon, console, hublot)
  l.push(boite(10, 0.6, 3, "#1F2937", 291, 0.12, 383.2), boite(8, 2.6, 0.5, "#111827", 291, 0.7, 381.6), boite(1.6, 1.8, 0.2, "#6B7280", 285.5, 0.12, 381.0), boite(0.3, 4.2, 0.3, "#4B5563", 287, 0.12, 389.6), boite(8, 0.3, 0.3, "#4B5563", 291, 4.2, 389.6), boite(0.3, 4.2, 0.3, "#4B5563", 295, 0.12, 389.6));
  obstacle(obstacles, 291, 382, 10, 3.4);
  ctx.neons.push(boite(7.6, 0.2, 0.2, "#22D3EE", 291, 4.4, 389.8), boite(7.6, 0.1, 0.1, "#F472B6", 291, 3.6, 381.3), boite(1.0, 1.0, 0.1, "#38BDF8", 285.5, 1.2, 380.9));
  for (const [x, z] of [[261, 390], [269, 390], [287, 391], [295, 391]]) { l.push(tronc(0.04, 0.06, 2.8, 6, "#1F2937", x, 0.12, z), boite(0.55, 0.5, 0.6, "#111827", x, 2.9, z)); ctx.neons.push(boite(0.4, 0.38, 0.1, "#FFF6C8", x, 2.95, z + 0.33)); }
  // la grue de camera et les chaises de realisateur dans la cour
  l.push(boite(0.7, 0.5, 0.7, "#111827", 278, 0.12, 389), barre([278, 0.6, 389], [278, 3.4, 389], 0.12, "#374151", 6), barre([278, 3.4, 389], [272.5, 5.4, 389], 0.08, "#374151", 5), boite(0.7, 0.5, 0.5, "#111827", 272.3, 5.2, 389));
  obstacle(obstacles, 278, 389, 0.8, 0.8);
  for (const x of [275, 281]) l.push(boite(0.55, 0.06, 0.5, "#111827", x, 0.62, 387), boite(0.55, 0.6, 0.06, "#111827", x, 0.62, 386.75), boite(0.06, 0.55, 0.5, "#6E4A2A", x - 0.25, 0.12, 387), boite(0.06, 0.55, 0.5, "#6E4A2A", x + 0.25, 0.12, 387));
  // le tapis rouge, les cordons, le mur des photographes et la banniere
  l.push(boite(4, 0.03, 22, "#B91C1C", 278, 0.14, 405), boite(4.4, 0.02, 22, "#7F1D1D", 278, 0.13, 405));
  for (let z = 396; z <= 416; z += 5) for (const dx of [-2.7, 2.7]) l.push(tronc(0.04, 0.05, 1.0, 6, "#D9A441", 278 + dx, 0.12, z), boule(0.09, "#D9A441", 278 + dx, 1.12, z));
  for (let i = 0; i < 9; i++) l.push(boite(1.6, 2.6, 0.12, i % 2 ? "#1D4ED8" : "#F8FAFC", 270.5 + i * 1.6, 0.12, 417.6));
  mur(ctx.murs, 270, 285, 417.4, 417.8);
  // le cinema en plein air : un ecran de 18 x 8 m a l'est, des voitures anciennes et des bancs en face
  l.push(boite(0.5, 3.4, 0.5, "#374151", 301.2, 0.12, 398), boite(0.5, 3.4, 0.5, "#374151", 301.2, 0.12, 414), boite(0.5, 11.4, 0.5, "#374151", 301.2, 0.12, 398), boite(0.6, 0.8, 18, "#1F2937", 301.2, 11, 406), boite(0.5, 0.5, 18.4, "#374151", 301.2, 2.9, 406));
  obstacle(obstacles, 301.2, 406, 1, 18.4);
  ctx.neons.push(boite(0.12, 8, 16.8, "#CFE6F7", 300.85, 3.2, 406));
  [[291, 399, "#DC2626"], [291, 403.5, "#38BDF8"], [291, 408, "#FACC15"], [291, 412.5, "#10B981"]].forEach(([x, z, c]) => {
    l.push(boite(4.2, 0.7, 1.8, c, x, 0.2, z), boite(2.2, 0.6, 1.6, "#CFE6F7", x - 0.2, 0.9, z), boite(0.4, 0.5, 1.9, "#F8FAFC", x + 2.0, 0.2, z), boite(0.4, 0.5, 1.9, "#F8FAFC", x - 2.0, 0.2, z));
    obstacle(obstacles, x, z, 4.4, 2);
  });
  l.push(...banc(286, 400, "#7A5230"), ...banc(286, 404, "#7A5230"), ...banc(286, 408, "#7A5230"));
  ctx.nuit.push(lumieres([[257, 6.6, 393.2], [273, 6.6, 393.2], [283, 6.6, 393.2], [299, 6.6, 393.2], [265, 5.4, 393.4], [291, 5.4, 393.4], ...Array.from({ length: 5 }, (_, i) => [278 + (i % 2 ? 2.7 : -2.7), 1.15, 396 + i * 5])], "#FFE9A8", 0.2, 2));
  interactifs.push({ x: 265, z: 395, l: 6, h: 2, p: 2.6, libelle: "🎬 Visiter les plateaux de tournage (1 200 F)", action: "quartier", arg: { service: "plateau", mode: "geste", geste: "applaudit", duree: 3, message: "🎬 Silence, on tourne !… Coupez !", detail: "Les décors de carton ont l’air si vrais." }, portee: 4.5 });
  interactifs.push({ x: 286, z: 405, l: 3, h: 1.6, p: 10, libelle: "🍿 Avant-première en plein air (1 800 F)", action: "quartier", arg: { service: "avant-premiere", mode: "assis", x: 286, z: 404.2, rot: Math.PI / 2, y: 0.42, code: 2, message: "🍿 Le noir se fait, le projecteur ronronne : début du film !", detail: "Du pop-corn, des voitures de collection… un vrai drive-in." }, portee: 4 });
  return l;
}

// ---------------------------------------------------------------- les toits de Rocamar
function toitsDeco(ctx, batiments) {
  const l = []; const neons = [];
  const eco = ctx.qualite === "economie";
  const pierres = ["#C9B79C", "#B8A88A", "#D6C6A6", "#9FA8B3", "#B5835A"];
  for (const b of batiments) {
    const larg = b.x1 - b.x0; const prof = b.z1 - b.z0;
    if (larg < 5 || prof < 5) continue;
    const u = alea(b.x0, b.z0, 7);
    const y = b.etages > 0 ? b.haut + 0.55 : b.haut + 0.2;
    const cxm = (b.x0 + b.x1) / 2; const czm = (b.z0 + b.z1) / 2;
    const pierre = pierres[Math.floor(u * 50) % pierres.length];
    if (b.etages >= 2) {
      l.push(boite(larg - 1.2, 2.2, prof - 1.2, pierre, cxm, y - 0.4, czm), boite(larg - 0.6, 0.3, prof - 0.6, "#E8E2D6", cxm, y + 1.8, czm));       // l'etage en retrait et sa corniche
      if (b.etages >= 3) l.push(boite(larg - 4, 2.0, prof - 4, pierre, cxm, y + 2.0, czm), boite(larg - 3.4, 0.25, prof - 3.4, "#E8E2D6", cxm, y + 3.8, czm), boite(0.18, 2.6 + u * 3, 0.18, "#8C8F94", cxm, y + 4.0, czm));
    } else if (b.etages === 1) l.push(boite(larg + 0.5, 0.4, prof + 0.5, "#E8E2D6", cxm, y - 0.2, czm));
    if (!eco && b.etages >= 1 && u > 0.55 && u < 0.85) {                       // chateau d'eau en bois sur pilotis
      const x = b.x1 - 2; const z = b.z0 + 2;
      for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) l.push(boite(0.12, 2.2, 0.12, "#4A3A2A", x + dx, y + (b.etages >= 2 ? 1.8 : 0), z + dz));
      const base = y + (b.etages >= 2 ? 1.8 : 0);
      l.push(piece(new CylinderGeometry(1.2, 1.2, 2.2, 12, 1).translate(0, 1.1, 0), "#8A5A33", x, base + 2.2, z), cone(1.3, 0.9, 12, "#4A3A2A", x, base + 4.4, z));
    }
    if (!eco && b.etages >= 2 && u > 0.82 && (b.face === "n" || b.face === "s")) {  // une enseigne geante au neon sur le toit
      const z = b.face === "n" ? b.z0 + 1.2 : b.z1 - 1.2;
      const c = NEONS[Math.floor(u * 97) % NEONS.length];
      l.push(boite(0.2, 2.2, 0.2, "#4B5563", cxm - 2.2, y + (b.etages >= 3 ? 3.8 : 1.8), z), boite(0.2, 2.2, 0.2, "#4B5563", cxm + 2.2, y + (b.etages >= 3 ? 3.8 : 1.8), z));
      neons.push(boite(5.4, 1.6, 0.25, c, cxm, y + (b.etages >= 3 ? 6.0 : 4.0), z), boite(5.0, 0.12, 0.3, "#F8FAFC", cxm, y + (b.etages >= 3 ? 7.7 : 5.7), z));
    }
  }
  return { l, neons };
}

// ---------------------------------------------------------------- l'ensemble
export function construire(ctx) {
  const c = { ...ctx, ouvertures: [], rampes: [], nuit: [], anim: [], neons: [] };
  const pieces = [...pier(c), ...skatepark(c), ...studios(c)];
  c.racine.add(meshLieux(c, pieces));
  const t = toitsDeco(c, ctx.batiments || []);
  c.racine.add(meshLieux(c, t.l, { ombre: false }));
  c.neons.push(...t.neons);
  if (c.neons.length) c.racine.add(emissif(c.neons, 1.5));
  for (const n of c.nuit) { n.visible = false; if (!n.userData.dejaPose) c.racine.add(n); }
  let temps = 0;
  return { lumieres: c.nuit, rampes: c.rampes, ouvertures: c.ouvertures, animer: (dt) => { temps += dt; c.anim.forEach((f) => f(dt, temps)); } };
}

// les Feux de la baie : toutes les 40 minutes, 5 minutes de feu d'artifice au-dessus de la Grande roue
export const fete = (m) => creerFete(m, { nom: "🎆 Feux de la baie", texte: "Le Pier de Rocamar s’illumine : feu d’artifice au-dessus de la Grande roue, séance de cinéma en plein air aux studios !", periodeMin: 40, dureeMin: 5, decalageMin: 3, centre: [-4 + OX, 0, 90 + OZ], couleurs: ["#60A5FA", "#F87171"], hauteur: 36, etendue: 18 });
void pyramide;
