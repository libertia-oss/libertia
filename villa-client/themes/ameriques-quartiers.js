// Les quartiers de Rocamar que les autres villes n'ont pas : la place des Tours (gratte-ciel de verre, fontaine), l'observatoire
// Skyline (ascenseur panoramique, terrasse à 82 m), la plage de surf (bassin à vagues) et le canyon des Mesas (sentier, belvédère).
import { Mesh, SphereGeometry } from "three";
import { boite, boule, cone, dalle, hasard, mur, obstacle, pente3d, piece, pyramide, tronc } from "./commun.js";

const VERRE = ["#7FA6C2", "#9FC5DB", "#6C93B0", "#8DB4CC"];
const ROCHE = (h) => (h > 0.7 ? "#C86A3F" : h > 0.35 ? "#B65A34" : "#A24E2C");

// une tour de verre : un fut, des bandes sombres a chaque etage, un couronnement ; renvoie { solide, fenetres: [boites lumineuses] }
function tour(x, z, l, p, h, k, nuit) {
  const solide = [boite(l + 2, 3, p + 2, "#2F3A4A", x, 0, z), boite(l, h, p, VERRE[k % 4], x, 3, z), boite(l * 0.62, 6, p * 0.62, "#D5E4EE", x, h + 3, z), tronc(0.08, 0.14, 8, 5, "#C62828", x, h + 9, z)];
  const etages = Math.floor(h / 3.2);
  const rnd = hasard(100 + k);
  for (let e = 1; e < etages; e++) {
    solide.push(boite(l + 0.15, 0.35, p + 0.15, "#3B5368", x, 3 + e * 3.2, z));
    for (const [dx, dz, ll, pp] of [[0, p / 2 + 0.06, l * 0.9, 0.1], [0, -p / 2 - 0.06, l * 0.9, 0.1], [l / 2 + 0.06, 0, 0.1, p * 0.9], [-l / 2 - 0.06, 0, 0.1, p * 0.9]]) if (rnd() < 0.55) nuit.push(boite(ll, 1.5, pp, "#FFE9A8", x + dx, 3.7 + e * 3.2, z + dz));
  }
  return solide;
}
function palmier(x, z, h = 6) {
  const l = [tronc(0.12, 0.22, h, 6, "#8A6A45", x, 0, z)];
  for (let i = 0; i < 7; i++) { const a = i * 0.9; l.push(cone(0.35, 3.0, 4, "#3F8A3A", x + Math.cos(a) * 1.3, h - 0.4, z + Math.sin(a) * 1.3)); }
  return l;
}

// ---------------------------------------------------------------- la place des Tours
export function placeDesTours({ obstacles, interactifs, nuit }) {
  const l = [dalle(363, 396, 5, 91, "#B8BCC2")];
  const fen = [];
  l.push(...tour(369, 17, 12, 12, 62, 0, fen), ...tour(390, 22, 10, 10, 40, 1, fen), ...tour(391, 72, 11, 11, 78, 2, fen), ...tour(368, 77, 12, 12, 34, 3, fen));
  for (const [x, z, a, b] of [[369, 17, 14, 14], [390, 22, 12, 12], [391, 72, 13, 13], [368, 77, 14, 14]]) obstacle(obstacles, x, z, a, b);
  // la fontaine : un bassin rond, une vasque et des jets
  l.push(tronc(6.2, 6.4, 0.7, 20, "#C9CFD6", 379.5, 0.12, 49), tronc(5.6, 5.6, 0.3, 20, "#4FA3C7", 379.5, 0.6, 49), tronc(1.2, 1.5, 1.4, 12, "#C9CFD6", 379.5, 0.7, 49), tronc(2.4, 0.5, 0.5, 12, "#C9CFD6", 379.5, 2.0, 49));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; l.push(tronc(0.05, 0.1, 2.8, 5, "#E8F4FA", 379.5 + Math.cos(a) * 1.3, 2.4, 49 + Math.sin(a) * 1.3)); }
  l.push(tronc(0.07, 0.12, 5.2, 5, "#E8F4FA", 379.5, 2.4, 49), boule(0.6, "#E8F4FA", 379.5, 7.4, 49, 1, 1.5, 1));
  obstacle(obstacles, 379.5, 49, 12.8, 12.8);
  // des bancs, des palmiers, des lampadaires
  for (const [x, z] of [[372, 40], [387, 40], [372, 58], [387, 58]]) { l.push(boite(2.4, 0.5, 0.7, "#6B7280", x, 0.12, z)); obstacle(obstacles, x, z, 2.4, 0.8); }
  for (const [x, z] of [[375, 8], [384, 8], [375, 90], [384, 90], [364, 49], [395, 49]]) { l.push(...palmier(x, z)); obstacle(obstacles, x, z, 0.6, 0.6); }
  // un camion de tacos et un taxi jaune
  l.push(boite(4.4, 2.4, 2.0, "#E9C46A", 374, 0, 33), boite(4.4, 0.2, 2.4, "#C62828", 374, 2.4, 33), boite(4.4, 1.0, 0.1, "#F8FAFC", 374, 1.0, 31.9), boite(4.4, 0.9, 1.9, "#F4C20D", 387, 0.2, 33), boite(2.4, 0.7, 1.7, "#F4C20D", 387, 1.1, 33));
  obstacle(obstacles, 374, 33, 4.6, 2.4); obstacle(obstacles, 387, 33, 4.6, 2.2);
  nuit.push(...fen);
  interactifs.push({ x: 379.5, z: 56.8, l: 5, h: 1.5, p: 2, libelle: "📸 Poser devant la fontaine des Tours", action: "quartier", arg: { mode: "geste", geste: "celebre", message: "📸 Clic ! Les tours de verre derrière vous brillent au soleil." }, portee: 3.5 });
  return l;
}

// ---------------------------------------------------------------- l'observatoire Skyline
export const OBSERVATOIRE = { x: 379.5, z: 158, demi: 4, haut: 82 };
export function observatoire({ obstacles, murs, interactifs, nuit }) {
  const O = OBSERVATOIRE;
  const l = [dalle(363, 396, 139, 177, "#B8BCC2")];
  // le fut de la tour : un cylindre de verre sur un socle, creux a la base (des murs minces) pour que la terrasse reste libre
  l.push(boite(14, 2.4, 14, "#2F3A4A", O.x, 0, O.z), boite(9, O.haut - 2, 9, "#8DB4CC", O.x, 2.4, O.z));
  for (let e = 1; e < 24; e++) l.push(boite(9.2, 0.3, 9.2, "#3B5368", O.x, 2.4 + e * 3.3, O.z));
  // la corbeille d'observation : un plancher large, quatre piliers, un toit, l'antenne (pas de parois pleines : on y est vu)
  l.push(boite(16, 1.0, 16, "#2F3A4A", O.x, O.haut - 1.0, O.z), boite(16.4, 0.5, 16.4, "#2F3A4A", O.x, O.haut + 3.4, O.z), tronc(0.15, 0.4, 22, 6, "#C62828", O.x, O.haut + 3.9, O.z));
  for (const [dx, dz] of [[-7.6, -7.6], [7.6, -7.6], [-7.6, 7.6], [7.6, 7.6]]) l.push(boite(0.5, 3.4, 0.5, "#BFD8E8", O.x + dx, O.haut, O.z + dz));
  // quatre murs minces : en bas ils ferment le pied de la tour, en haut ils servent de garde-corps a la terrasse
  const d = O.demi;
  mur(murs, O.x - d - 0.5, O.x + d + 0.5, O.z - d - 0.5, O.z - d);
  mur(murs, O.x - d - 0.5, O.x + d + 0.5, O.z + d, O.z + d + 0.5);
  mur(murs, O.x - d - 0.5, O.x - d, O.z - d, O.z + d);
  mur(murs, O.x + d, O.x + d + 0.5, O.z - d, O.z + d);
  // des palmiers et un bassin a l'entree
  for (const [x, z] of [[366, 142], [393, 142], [366, 174], [393, 174]]) { l.push(...palmier(x, z, 7)); obstacle(obstacles, x, z, 0.6, 0.6); }
  l.push(boite(6, 0.5, 6, "#2F3A4A", O.x, 0.12, 149.5), boite(5.4, 0.1, 5.4, "#4FA3C7", O.x, 0.62, 149.5));
  nuit.push(boite(14.2, 0.3, 14.2, "#FFE9A8", O.x, O.haut + 1.6, O.z), boite(0.4, 0.4, 0.4, "#FF3B30", O.x, O.haut + 25.4, O.z));
  // l'ascenseur de verre (en bas, devant la porte) et celui de la terrasse (pour redescendre)
  interactifs.push({ x: O.x, z: 151.8, l: 5, h: 2.5, p: 2, libelle: "🛗 Ascenseur panoramique : la vue depuis le sommet (1 500 F)", action: "quartier", arg: { service: "ascenseur", mode: "monter", vers: { x: O.x, z: O.z }, rot: Math.PI, lacet: 0.4, tangage: 0.25, distance: 14, message: "🏙️ 82 mètres : toute la ville, l’océan à l’ouest, le désert à l’est.", detail: "Le même bouton, ici, vous ramène en bas." }, portee: 3.5 });
  interactifs.push({ x: O.x, z: O.z, l: 4, h: 2, p: 4, libelle: "🛗 Redescendre au pied de la tour", action: "quartier", arg: { mode: "monter", vers: { x: O.x, z: 150.2 }, rot: 0, lacet: Math.PI, tangage: 0.35, distance: 9, message: "🛗 Retour sur la place." }, portee: 4.5 });
  void obstacle; void pyramide;
  return l;
}

// ---------------------------------------------------------------- la plage de surf
export const BASSIN = { x0: 133, x1: 152, z0: 366, z1: 424 };
export function plageDeSurf({ obstacles, murs, interactifs, nuit }) {
  const B = BASSIN;
  const cx = (B.x0 + B.x1) / 2;
  const l = [dalle(130, 155, 350, 445, "#E7D3A0")];
  // le bassin : un rebord de beton, une eau turquoise, des vagues (des crêtes blanches qui se suivent)
  for (const [x0, x1, z0, z1] of [[B.x0 - 0.8, B.x1 + 0.8, B.z0 - 0.8, B.z0], [B.x0 - 0.8, B.x0, B.z0, B.z1], [B.x1, B.x1 + 0.8, B.z0, B.z1], [B.x0 - 0.8, cx - 2.5, B.z1, B.z1 + 0.8], [cx + 2.5, B.x1 + 0.8, B.z1, B.z1 + 0.8]]) { l.push(boite(x1 - x0, 0.8, z1 - z0, "#D9DDE2", (x0 + x1) / 2, 0.12, (z0 + z1) / 2)); mur(murs, x0, x1, z0, z1); }
  l.push(boite(B.x1 - B.x0, 0.2, B.z1 - B.z0, "#1FB5C9", cx, 0.12, (B.z0 + B.z1) / 2));
  for (let i = 0; i < 6; i++) { const z = B.z0 + 8 + i * 8.5; l.push(piece(new SphereGeometry(1, 14, 6).scale(8.6, 0.55, 1.5), (px, py) => (py > 0.45 ? "#FFFFFF" : "#6FD6E4"), cx, 0.35, z), boule(0.5, "#FFFFFF", cx - 6 + (i % 3) * 5, 0.3, z + 1.2, 2, 0.4, 1)); }
  // le surf shop : une cabane, un auvent, des planches de couleur sur des racks
  l.push(boite(7, 3.0, 5, "#4A90B8", 142.5, 0, 437), boite(8.4, 0.3, 6.4, "#F8FAFC", 142.5, 3.0, 437), boite(7, 0.5, 0.2, "#F59E0B", 142.5, 3.4, 434.5));
  obstacle(obstacles, 142.5, 437, 7.4, 5.4);
  for (let i = 0; i < 7; i++) { l.push(piece(new SphereGeometry(0.5, 8, 4).scale(0.45, 1.8, 0.1), ["#EF4444", "#FACC15", "#22C55E", "#3B82F6", "#F97316", "#EC4899", "#A855F7"][i], 150.5 + (i % 2) * 0.4, 1.5, 428 + i * 0.9)); }
  l.push(boite(0.1, 1.6, 6.4, "#6B4A32", 151.4, 0.12, 430.6), boite(0.8, 0.1, 6.4, "#6B4A32", 151.1, 0.12, 430.6));
  obstacle(obstacles, 151.3, 430.6, 1.4, 6.6);
  // la tour de sauveteur, rouge et blanche, et ses palmiers
  l.push(boite(2.2, 0.2, 2.2, "#C62828", 135, 2.6, 358), ...[[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].map(([dx, dz]) => boite(0.18, 2.6, 0.18, "#F8FAFC", 135 + dx, 0.12, 358 + dz)), boite(2.6, 0.2, 2.6, "#C62828", 135, 4.4, 358), boite(2.0, 1.3, 2.0, "#F8FAFC", 135, 2.8, 358));
  obstacle(obstacles, 135, 358, 2.4, 2.4);
  for (const [x, z] of [[132, 440], [154, 440], [132, 362], [154, 362], [132, 400], [154, 400]]) { l.push(...palmier(x, z, 7)); obstacle(obstacles, x, z, 0.6, 0.6); }
  nuit.push(boite(0.4, 0.4, 0.4, "#FFD27A", 135, 4.7, 358), boite(7.6, 0.2, 0.2, "#38BDF8", 142.5, 3.5, 434.4));
  interactifs.push({ x: cx, z: 427.6, l: 5, h: 1.5, p: 2, libelle: "🏄 Surfer sur le bassin à vagues (2 500 F)", action: "quartier", arg: { service: "surf", mode: "parcours", chemin: [[cx, 421], [cx - 5, 408], [cx + 5, 396], [cx - 5, 384], [cx + 4, 374], [cx - 3, 369], [cx + 5, 380], [cx - 4, 396], [cx + 3, 412], [cx, 421]], duree: 13, code: 20, message: "🏄 La vague arrive : debout sur la planche !", detail: "Surf rock à fond sur la plage.", fin: "🏄 Superbe session !" }, portee: 4 });
  return l;
}

// ---------------------------------------------------------------- le canyon des Mesas
export const CANYON = { x0: 363, x1: 396, rampe: { z0: 424, z1: 436, x0: 372, x1: 387 }, belvedere: { x0: 371, x1: 388, z0: 436, z1: 445, h: 6 } };
export function canyon({ obstacles, murs, interactifs, nuit }) {
  const C = CANYON;
  const l = [dalle(363, 396, 308, 445, "#D9A66B")];
  const rnd = hasard(77);
  // les deux parois : une suite de blocs de roche rouge, stratifies, plus hauts que larges
  const bloc = (x, z, w, p, h) => {
    l.push(tronc(w * 0.42, w * 0.52, h, 8, (px, py) => ROCHE(py / h), x, 0.12, z), tronc(w * 0.5, w * 0.4, 1.6, 8, "#D88A55", x, h + 0.12, z));
    obstacle(obstacles, x, z, w * 1.0, p);
  };
  for (let z = 312; z < 424; z += 11) {
    bloc(367 + rnd() * 2.2, z + rnd() * 3, 8 + rnd() * 3, 9, 9 + rnd() * 8);
    bloc(392.5 - rnd() * 2.2, z + 5 + rnd() * 3, 8 + rnd() * 3, 9, 9 + rnd() * 8);
  }
  // les avancees qui font serpenter le sentier
  for (const [x, z, w] of [[375, 340, 9], [384, 366, 9], [375, 392, 9]]) bloc(x, z, w, w * 0.9, 7 + rnd() * 4);
  // le fond du canyon : lit de sable plus clair, quelques rochers, cactus et agaves
  l.push(dalle(372, 388, 309, 424, "#E6C28A", 0.14));
  for (let i = 0; i < 9; i++) { const x = 373 + rnd() * 14; const z = 316 + rnd() * 100; l.push(boule(0.5 + rnd() * 0.5, "#B3774B", x, 0.35, z, 1.2, 0.8, 1)); }
  for (const [x, z] of [[372.5, 326], [387.5, 352], [372.5, 410], [387, 332]]) { l.push(tronc(0.3, 0.38, 3.2, 8, "#4F8A4B", x, 0.12, z), tronc(0.18, 0.2, 1.2, 7, "#4F8A4B", x + 0.5, 1.4, z), tronc(0.18, 0.2, 1.0, 7, "#4F8A4B", x - 0.5, 1.8, z)); obstacle(obstacles, x, z, 0.8, 0.8); }
  // la rampe et le belvedere : une terrasse de bois a 6 m, close par un garde-corps (on y monte par la rampe, au nord)
  const B = C.belvedere;
  l.push(pente3d(C.rampe.x0, C.rampe.x1, C.rampe.z0, C.rampe.z1, 0.14, B.h + 0.12, "#C9965F"), boite(B.x1 - B.x0, B.h, B.z1 - B.z0, "#A24E2C", (B.x0 + B.x1) / 2, 0.12, (B.z0 + B.z1) / 2), boite(B.x1 - B.x0 - 0.4, 0.2, B.z1 - B.z0 - 0.4, "#8A6A45", (B.x0 + B.x1) / 2, B.h + 0.12, (B.z0 + B.z1) / 2));
  for (const [x0, x1, z0, z1] of [[B.x0 - 0.3, B.x0, B.z0, B.z1], [B.x1, B.x1 + 0.3, B.z0, B.z1], [B.x0, B.x1, B.z1, B.z1 + 0.3]]) { mur(murs, x0, x1, z0, z1); l.push(boite(x1 - x0, 1.2, z1 - z0, "#5C3A1E", (x0 + x1) / 2, B.h + 0.3, (z0 + z1) / 2)); }
  for (const x of [C.rampe.x0 - 0.4, C.rampe.x1 + 0.4]) { mur(murs, x - 0.3, x + 0.3, C.rampe.z0, C.rampe.z1); }
  // un pont de corde decoratif entre deux piliers
  l.push(tronc(0.4, 0.5, 8, 6, "#B65A34", 366, 0.12, 432), tronc(0.4, 0.5, 8, 6, "#B65A34", 393, 0.12, 432), boite(26, 0.1, 1.2, "#8A6A45", 379.5, 7.6, 432));
  // le ranch a l'entree : une barriere, un taureau mecanique
  for (let i = 0; i < 6; i++) l.push(boite(0.14, 1.1, 0.14, "#6B4A32", 365 + i * 2.2, 0.12, 316), boite(2.2, 0.1, 0.1, "#6B4A32", 366.1 + i * 2.2, 0.8, 316));
  l.push(tronc(0.9, 1.1, 0.4, 12, "#4A2F1B", 372, 0.12, 322), boite(1.0, 0.8, 1.9, "#3A2A1E", 372, 0.5, 322), boule(0.4, "#3A2A1E", 372, 1.3, 323.2), boite(0.1, 0.1, 1.0, "#F8FAFC", 372, 1.5, 323.4));
  obstacle(obstacles, 372, 322, 2.4, 2.4);
  nuit.push(boite(0.5, 0.5, 0.5, "#FFB347", 372, 3.0, 316), boite(0.5, 0.5, 0.5, "#FFB347", 387, 3.0, 316));
  void cone;
  interactifs.push({ x: 379.5, z: 313, l: 6, h: 2, p: 2, libelle: "🥾 Randonnée du canyon jusqu’au belvédère (800 F)", action: "quartier", arg: { service: "canyon", mode: "parcours", chemin: [[379.5, 314], [377, 336], [381, 356], [379, 380], [380, 404], [379.5, 430], [379.5, 441]], duree: 18, code: 19, lisse: false, message: "🥾 En route entre les parois rouges…", detail: "Le sentier serpente, le soleil tape.", fin: "🏜️ Le belvédère : tout le canyon à vos pieds." }, portee: 4 });
  interactifs.push({ x: 372, z: 319.6, l: 3, h: 1.5, p: 2, libelle: "🐂 Taureau mécanique du ranch (1 000 F)", action: "quartier", arg: { service: "taureau", mode: "assis", x: 372, z: 322, rot: 0, y: 0.8, code: 2, message: "🐂 Accrochez-vous, cow-boy !" }, portee: 3 });
  return l;
}

export const meshAmeriques = (liste, Mat, verre = false) => {
  const m = new Mesh(liste, verre ? Mat({ vertexColors: true, roughness: 0.2, metalness: 0.5 }) : Mat({ vertexColors: true, roughness: 0.9 }));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
