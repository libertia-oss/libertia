// Les quartiers de Mizukaze que les autres villes n'ont pas : les temples (portique, grand temple, pagode, jardin zen), le jardin des
// cerisiers (étang, pont rouge, maison de thé), la halle du marché de nuit et la ruelle des néons. Tout est inventé.
import { Mesh, SphereGeometry } from "three";
import { boite, boule, cone, dalle, hasard, lumieres, obstacle, piece, pyramide, tronc } from "./commun.js";

const ROUGE = "#C62828";
const LAQUE = "#7A1F1F";
const TUILE = "#2F3A4A";
const BOIS = "#6B4A32";
const PIERRE = "#9AA0A6";

function cerisier(x, z, s = 1) {
  const l = [tronc(0.14 * s, 0.22 * s, 2.4 * s, 6, "#4A3328", x, 0, z)];
  for (let i = 0; i < 5; i++) { const a = i * 1.3; l.push(boule(1.0 * s, i % 2 ? "#F7B6CF" : "#F2A0C0", x + Math.cos(a) * 1.1 * s, 3.2 * s + (i % 2) * 0.4, z + Math.sin(a) * 1.1 * s, 1, 0.8, 1)); }
  return l;
}
const lanterneDePierre = (x, z) => [boite(0.7, 0.3, 0.7, PIERRE, x, 0, z), tronc(0.12, 0.15, 0.9, 6, PIERRE, x, 0.3, z), boite(0.5, 0.45, 0.5, "#B4BAC0", x, 1.2, z), pyramide(0.9, 0.9, 0.4, "#6E757B", x, 1.65, z)];

// ---------------------------------------------------------------- les temples
export function temples({ obstacles, interactifs, nuit }) {
  const l = [dalle(363, 396, 5, 91, "#C9C4B8")];
  // le portique rouge a l'entree
  for (const x of [372.5, 386.5]) { l.push(tronc(0.45, 0.5, 6.2, 8, ROUGE, x, 0, 10)); obstacle(obstacles, x, 10, 1.1, 1.1); }
  l.push(boite(18, 0.55, 0.7, "#111827", 379.5, 6.0, 10), boite(15.5, 0.4, 0.5, ROUGE, 379.5, 4.9, 10), boite(0.5, 1.1, 0.5, ROUGE, 379.5, 5.3, 10));
  // l'allee de pierre, bordee de lanternes de pierre
  l.push(dalle(377, 382, 11, 58, "#B9B4A8", 0.15));
  for (let z = 16; z < 56; z += 8) l.push(...lanterneDePierre(375.4, z), ...lanterneDePierre(383.6, z));
  // le grand temple : un socle, des murs rouges et blancs, deux toits recourbes
  l.push(boite(22, 1.0, 17, "#8D8A82", 379.5, 0.12, 74), boite(8, 0.3, 2, "#8D8A82", 379.5, 0.12, 64.5), boite(6, 0.25, 1.4, "#8D8A82", 379.5, 0.12, 63));
  l.push(boite(18, 4.2, 12, "#F2EAD8", 379.5, 1.1, 75), ...[-8, -4, 0, 4, 8].map((dx) => boite(0.6, 4.2, 0.6, ROUGE, 379.5 + dx, 1.1, 69.2)), boite(3.2, 3.2, 0.2, LAQUE, 379.5, 1.1, 69.0));
  l.push(pyramide(23, 17, 3.2, TUILE, 379.5, 5.3, 75), pyramide(15, 10, 2.8, TUILE, 379.5, 8.3, 75), boule(0.5, "#D6A92B", 379.5, 11.4, 75), boite(24, 0.4, 18, LAQUE, 379.5, 5.1, 75));
  obstacle(obstacles, 379.5, 74, 22, 17);
  // la pagode a cinq etages
  for (let i = 0; i < 5; i++) { const w = 6.4 - i * 0.9; l.push(boite(w - 1.2, 2.0, w - 1.2, i % 2 ? "#F2EAD8" : ROUGE, 391, 1.1 + i * 3.2, 38), pyramide(w + 2.0, w + 2.0, 1.4, TUILE, 391, 3.1 + i * 3.2, 38)); }
  l.push(tronc(0.1, 0.18, 3.0, 6, "#D6A92B", 391, 17.1, 38), boite(8, 1.0, 8, "#8D8A82", 391, 0.12, 38));
  obstacle(obstacles, 391, 38, 8, 8);
  // le jardin zen : un carre de gravier ratisse et des rochers
  l.push(dalle(365, 374, 24, 44, "#E3E0D8"));
  for (let i = 0; i < 9; i++) l.push(boite(8.4, 0.03, 0.12, "#CFCBC0", 369.5, 0.15, 25 + i * 2.1));
  l.push(boule(0.9, "#7A8086", 368, 0.4, 30, 1.2, 0.8, 1), boule(0.6, "#6E757B", 371, 0.3, 36, 1, 0.8, 1), boule(0.5, "#8A9096", 367, 0.3, 40));
  obstacle(obstacles, 368, 30, 1.8, 1.6); obstacle(obstacles, 371, 36, 1.2, 1.2);
  // des cerisiers
  for (const [x, z] of [[366, 14], [393, 14], [366, 56], [393, 56], [392, 80], [366, 84]]) { l.push(...cerisier(x, z, 1.15)); obstacle(obstacles, x, z, 0.7, 0.7); }
  nuit.push(lumieres([[379.5, 4.6, 10.4], [375.4, 1.35, 16], [383.6, 1.35, 16], [375.4, 1.35, 24], [383.6, 1.35, 24], [375.4, 1.35, 32], [383.6, 1.35, 32], [375.4, 1.35, 40], [383.6, 1.35, 40], [375.4, 1.35, 48], [383.6, 1.35, 48], [379.5, 3.0, 69.4]], "#FFB347", 0.2, 1.6));
  interactifs.push({ x: 379.5, z: 61.5, l: 5, h: 2, p: 2, libelle: "⛩️ Prier au temple et tirer sa fortune (300 F)", action: "quartier", arg: { service: "temple", mode: "geste", geste: "applaudit", message: "⛩️ Deux fois on frappe dans les mains, on s’incline…", detail: "Votre fortune : « Grande chance : un voyage vous attend. »" }, portee: 4 });
  return l;
}

// ---------------------------------------------------------------- le jardin des cerisiers
export function jardins({ obstacles, interactifs, nuit }) {
  const l = [dalle(363, 396, 139, 177, "#7FA06B")];
  // l'etang : un disque d'eau sombre, avec des nenuphars et des carpes
  const eau = piece(new SphereGeometry(1, 24, 2).scale(8.5, 0.04, 6.2), "#2F6F7E", 376, 0.15, 158);
  l.push(eau, ...[[372, 156], [378, 160], [374, 161], [381, 155]].map(([x, z], i) => piece(new SphereGeometry(0.5, 8, 2).scale(1, 0.05, 1), i % 2 ? "#4C9A5A" : "#3F8A4E", x, 0.2, z)));
  for (let i = 0; i < 4; i++) l.push(boule(0.22, i % 2 ? "#FF7A1A" : "#F5F0E6", 373 + i * 2.2, 0.17, 157 + (i % 2) * 2.2, 2, 0.35, 0.8));
  // le pont rouge arque : des marches qui montent puis redescendent, et des garde-corps
  for (let i = 0; i < 9; i++) { const h = 0.18 + Math.sin(((i + 0.5) / 9) * Math.PI) * 0.9; l.push(boite(1.0, h, 2.2, ROUGE, 369.5 + i * 1.0, 0.12, 150.7)); }
  for (const dz of [-1.1, 1.1]) l.push(boite(9, 0.7, 0.12, LAQUE, 374, 1.3, 150.7 + dz));
  obstacle(obstacles, 376, 158, 17, 12.4);
  // la maison de the : un plancher de tatamis, quatre poteaux, un toit en pyramide
  l.push(boite(9, 0.5, 7, "#7A5C3A", 388, 0.12, 166), boite(8, 0.06, 6, "#C7B47A", 388, 0.62, 166));
  for (const [dx, dz] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) l.push(boite(0.3, 3.6, 0.3, BOIS, 388 + dx, 0.62, 166 + dz));
  l.push(pyramide(11, 9, 2.6, TUILE, 388, 4.2, 166), boite(1.8, 0.35, 1.8, "#6B4A32", 388, 0.68, 166));
  obstacle(obstacles, 388, 166, 9, 7);
  for (const [x, z] of [[366, 142], [394, 142], [366, 174], [394, 150], [380, 174], [368, 168]]) { l.push(...cerisier(x, z, 1.1)); obstacle(obstacles, x, z, 0.7, 0.7); }
  for (const [x, z] of [[366, 150], [386, 146], [382, 174]]) { l.push(...lanterneDePierre(x, z)); }
  nuit.push(lumieres([[372, 0.4, 158], [376, 0.4, 161], [380, 0.4, 156], [383, 0.4, 160], [366, 1.35, 150], [386, 1.35, 146], [382, 1.35, 174], [388, 3.4, 163], [388, 3.4, 169]], "#FF9E5E", 0.22, 1.6));
  interactifs.push({ x: 384.5, z: 166, l: 2, h: 1.2, p: 2, libelle: "🍵 Cérémonie du thé au jardin (1 200 F)", action: "quartier", arg: { service: "the", mode: "assis", x: 386, z: 166, rot: Math.PI / 2, y: 0.62, code: 2, message: "🍵 On bat le thé vert, on le boit en trois gorgées." }, portee: 2.6 });
  interactifs.push({ x: 367.5, z: 158, l: 2, h: 1.2, p: 3, libelle: "🏮 Lâcher une lanterne sur l’étang (400 F)", action: "quartier", arg: { service: "lanterne", mode: "geste", geste: "coeur", message: "🏮 La lanterne s’éloigne doucement sur l’eau noire…", detail: "Faites un vœu !" }, portee: 3 });
  return l;
}

// ---------------------------------------------------------------- la halle du marche de nuit
export function marcheNuit({ obstacles, interactifs, nuit }) {
  const l = [dalle(130, 155, 350, 445, "#3B3A44")];
  const rnd = hasard(31);
  const toits = ["#C62828", "#F2EAD8", "#0F766E", "#C2410C"];
  // le grand portique d'entree, au nord
  for (const x of [134, 151]) l.push(tronc(0.4, 0.45, 6.4, 8, ROUGE, x, 0, 354));
  l.push(boite(19.5, 1.4, 0.7, "#111827", 142.5, 5.6, 354), boite(21, 0.5, 1.4, ROUGE, 142.5, 7.0, 354));
  obstacle(obstacles, 134, 354, 1.0, 1.0); obstacle(obstacles, 151, 354, 1.0, 1.0);
  // les etals : deux files face a face, sous des auvents de couleur ; une allee centrale libre
  let k = 0;
  for (let z = 362; z < 436; z += 8.3) for (const x of [134.8, 150.2]) {
    const c = toits[(k++) % 4];
    const dx = x < 142.5 ? 1 : -1;
    l.push(boite(3.0, 1.0, 5.6, "#5A3A24", x, 0, z), boite(3.8, 0.2, 6.4, c, x + dx * 0.4, 2.7, z));
    for (const dz of [-2.8, 2.8]) l.push(boite(0.12, 2.7, 0.12, "#2A1A10", x + dx * 1.5, 0, z + dz));
    l.push(boite(0.9, 0.5, 1.0, "#E8D5A8", x - dx * 0.2, 1.0, z - 1.5), boite(0.7, 0.4, 0.9, "#C2410C", x - dx * 0.2, 1.0, z + 1.3));
    obstacle(obstacles, x, z, 3.8, 6.4);
  }
  // les bassins de poissons rouges (au centre), des cerfs-volants et des poissons-vents au sommet de mats
  for (const z of [378, 410]) { l.push(tronc(1.5, 1.6, 0.6, 14, "#3F87B5", 142.5, 0, z), piece(new SphereGeometry(1, 14, 2).scale(1.3, 0.03, 1.3), "#6FC3E8", 142.5, 0.58, z)); for (let i = 0; i < 6; i++) l.push(boule(0.12, "#FF7A1A", 142.5 + Math.cos(i * 1.1) * 0.9, 0.62, z + Math.sin(i * 1.3) * 0.9, 1.5, 0.5, 0.8)); obstacle(obstacles, 142.5, z, 3.4, 3.4); }
  for (let i = 0; i < 6; i++) { const x = 133.5 + (i % 2) * 18; const z = 366 + i * 14; l.push(tronc(0.05, 0.08, 7.5, 5, "#E8D5A8", x, 0, z)); for (let j = 0; j < 3; j++) l.push(boite(0.9, 0.35, 0.1, ["#E11D48", "#2563EB", "#F59E0B"][(i + j) % 3], x + 0.5 + j * 0.8, 6.5 - j * 0.5, z)); }
  // les lanternes : des guirlandes de papier rouge et orange en travers de l'allee
  const pts = [];
  for (let z = 360; z < 442; z += 3.2) for (let x = 137; x <= 148; x += 1.4) pts.push([x, 5.0 + Math.sin(x * 1.3 + z) * 0.35, z]);
  for (let i = 0; i < 40; i++) pts.push([131 + rnd() * 23, 3.2, 358 + rnd() * 84]);
  nuit.push(lumieres(pts, "#FF5A3C", 0.2, 1.6));
  interactifs.push({ x: 142.5, z: 380.5, l: 4, h: 1.5, p: 2, libelle: "🎏 Pêcher des poissons rouges à l’épuisette (500 F)", action: "quartier", arg: { service: "poissons-rouges", mode: "geste", geste: "rire", message: "🎏 Clac ! L’épuisette de papier se déchire… mais vous en avez attrapé un !" }, portee: 3 });
  return l;
}

// ---------------------------------------------------------------- la ruelle des neons
export function ruelleNeons({ obstacles, interactifs, nuit }) {
  const l = [dalle(363, 396, 308, 445, "#2B2D37")];
  const rnd = hasard(47);
  const couleurs = ["#FF2D95", "#2DE2E6", "#7CFF4F", "#FFB020", "#B14DFF", "#FF4D4D"];
  const facades = ["#3D4452", "#4A3F52", "#2F4858", "#52403A", "#3A4A44"];
  const enseignes = [];
  const fen = [];
  let z = 309;
  let n = 0;
  while (z < 440) {
    const p = 9 + rnd() * 6;
    const h = 8 + rnd() * 10;
    for (const [xm, face] of [[367.4, 1], [392.6, -1]]) {
      const c = facades[(n++) % 5];
      l.push(boite(8.4, h, p, c, xm, 0, z + p / 2), boite(8.8, 0.4, p + 0.4, "#1A1C24", xm, h, z + p / 2));
      obstacle(obstacles, xm, z + p / 2, 8.4, p);
      // le rez-de-chaussee : une porte, un rideau (noren) et une lanterne rouge
      const x = xm - face * 4.25;
      l.push(boite(0.2, 2.2, 1.6, "#1A1C24", x, 0, z + p * 0.3), boite(0.12, 0.8, 1.4, "#C62828", x - face * 0.05, 1.4, z + p * 0.3));
      enseignes.push(boite(0.25, 2.8 + rnd() * 1.4, 1.1, couleurs[n % 6], x - face * 0.2, 3.6 + rnd() * 2.5, z + p * (0.25 + rnd() * 0.5)));
      for (let f = 0; f < Math.floor(h / 3); f++) for (let w = 0; w < 2; w++) fen.push([x - face * 0.15, 4.0 + f * 3, z + 2 + w * (p - 4)]);
    }
    z += p + 0.4;
  }
  // des distributeurs lumineux, des fils electriques et une enseigne de ruelle
  for (let i = 0; i < 4; i++) l.push(boite(1.0, 1.8, 0.8, i % 2 ? "#E11D48" : "#2563EB", 372.2, 0, 318 + i * 30));
  for (let i = 0; i < 4; i++) obstacle(obstacles, 372.2, 318 + i * 30, 1, 0.8);
  for (let zz = 312; zz < 442; zz += 6) l.push(boite(20.5, 0.05, 0.05, "#111111", 379.8, 7.2 + Math.sin(zz) * 0.4, zz));
  // la vapeur d'un bouillon au milieu
  l.push(tronc(0.55, 0.65, 0.8, 10, "#B0B6BE", 379.5, 0, 376), boule(0.9, "#D9DEE3", 379.5, 1.5, 376, 1, 1.4, 1), boule(0.6, "#E8ECEF", 379.7, 2.6, 376));
  obstacle(obstacles, 379.5, 376, 1.6, 1.6);
  // un comptoir ou l'on mange le ramen, debout ou assis
  l.push(boite(5, 1.0, 1.0, "#5A3A24", 379.5, 0, 392), ...[-1.8, -0.6, 0.6, 1.8].map((dx) => tronc(0.25, 0.25, 0.55, 8, "#C62828", 379.5 + dx, 0, 393.4)), boite(5.4, 0.2, 1.4, "#C62828", 379.5, 2.5, 392));
  obstacle(obstacles, 379.5, 392, 5.2, 1.2);
  nuit.push(lumieres(fen, "#FFD27A", 0.16, 1.3));
  interactifs.push({ x: 379.5, z: 394.8, l: 5, h: 1.5, p: 1.6, libelle: "🍜 Ramen et karaoké dans la ruelle (1 500 F)", action: "quartier", arg: { service: "izakaya", mode: "assis", x: 379.5, z: 394.1, rot: Math.PI, y: 0.55, code: 2, message: "🍜 Un bol de ramen fumant ! Au fond, quelqu’un chante en karaoké." }, portee: 3 });
  return { solide: l, neons: enseignes };
}

export const meshAsie = (liste, Mat) => {
  const m = new Mesh(liste, Mat({ vertexColors: true, roughness: 0.85 }));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
void cone;
