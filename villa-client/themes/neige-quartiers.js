// Les quartiers de Givrelac que les autres villes n'ont pas : la station de ski (colline praticable, téléski, chalet d'accueil),
// le marché des chalets, le quartier des chalets (feu de camp, sauna) et la patinoire. Tout est inventé.
import { BoxGeometry, Mesh } from "three";
import { boite, boule, cone, dalle, hasard, lumieres, mur, obstacle, pignon, piece, tronc } from "./commun.js";

const NEIGE = "#F2F7FB";
const BOIS = "#8A5A33";
const BOIS_SOMBRE = "#5E3B20";

// un sapin enneigé (pieces separees, pour les fusionner avec le reste)
function sapin(x, z, h = 5, y = 0) {
  const l = [tronc(0.14, 0.2, h * 0.25, 6, BOIS_SOMBRE, x, y, z)];
  for (let i = 0; i < 4; i++) l.push(cone(h * (0.34 - i * 0.065), h * 0.34, 7, (px, py) => (py > y + h * (0.2 + i * 0.2) + h * 0.2 ? "#EAF2F6" : "#2F5A45"), x, y + h * (0.18 + i * 0.2), z));
  return l;
}
// un chalet : murs de rondins, toit a deux pentes charge de neige, cheminee, fenetre
function chalet(x, z, l, p, h, y = 0) {
  return [
    boite(l, h, p, BOIS, x, y, z), boite(l + 0.3, 0.15, p + 0.3, BOIS_SOMBRE, x, y + h - 0.1, z),
    pignon(l + 1.2, p + 1.2, 2.0, "#7A3B2A", x, y + h, z), pignon(l + 1.3, p + 1.3, 0.35, NEIGE, x, y + h + 1.75, z),
    boite(0.8, 2.2, 0.8, "#6B6B70", x + l * 0.25, y + h + 0.6, z - p * 0.2), boite(1.0, 0.2, 1.0, NEIGE, x + l * 0.25, y + h + 2.8, z - p * 0.2),
    boite(0.9, 1.9, 0.12, "#3A2415", x, y, z + p / 2 + 0.02),
  ];
}

// ---------------------------------------------------------------- la station de ski
export const COLLINE = { x0: 366, x1: 392, zHaut: 14, zBas: 91, hHaut: 9, hBas: 0.12 };
const hauteurColline = (z) => COLLINE.hBas + (COLLINE.hHaut - COLLINE.hBas) * (1 - (z - COLLINE.zHaut) / (COLLINE.zBas - COLLINE.zHaut));

function colline() {
  const C = COLLINE;
  const l = C.zBas - C.zHaut;
  const g = new BoxGeometry(C.x1 - C.x0, 1, l, 1, 1, 12).translate(0, 0.5, 0);       // base a y = 0, dessus a y = 1
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i) + (C.zHaut + C.zBas) / 2;
    p.setY(i, p.getY(i) > 0.5 ? hauteurColline(z) : 0.1);
  }
  g.computeVertexNormals();
  return piece(g, (x, y, z) => (y > 0.3 ? (Math.sin(z * 0.9 + x * 0.4) > 0.8 ? "#E3EEF6" : NEIGE) : "#B9C7D2"), (C.x0 + C.x1) / 2, 0, (C.zHaut + C.zBas) / 2);
}

export function stationSki({ obstacles, murs, interactifs, nuit }) {
  const C = COLLINE;
  const l = [dalle(363, 396, 5, 91, "#DCE7EF"), colline()];
  // le plateau du sommet (une estrade a 9 m) et le chalet d'accueil
  l.push(boite(C.x1 - C.x0, C.hHaut - 0.1, 9, "#C9D6E0", (C.x0 + C.x1) / 2, 0, 9.5));
  l.push(...chalet(379, 8, 11, 5, 3.0, C.hHaut));
  // les murs : la colline se monte par le sud, ses flancs et son dos sont clos (on ne tombe pas de 9 m)
  mur(murs, C.x0 - 0.5, C.x0, 4, C.zBas - 4);
  mur(murs, C.x1, C.x1 + 0.5, 4, C.zBas - 4);
  mur(murs, C.x0, C.x1, 4, 5);
  for (const x of [C.x0 - 0.25, C.x1 + 0.25]) l.push(boite(0.5, 1.2, C.zBas - 8, "#7A8A99", x, 0.1, 45.5));
  obstacle(obstacles, 379, 8, 11, 5);
  // les sapins du fond et des flancs
  const r = hasard(21);
  for (let i = 0; i < 9; i++) l.push(...sapin(364 + r() * 3, 10 + i * 9, 4.5 + r() * 2));
  for (let i = 0; i < 7; i++) { const x = 394.2 + r() * 1.6; l.push(...sapin(x, 14 + i * 11, 4.5 + r() * 2)); }
  // le telesiege le long du flanc est : des pylônes, un cable, des sieges
  for (let i = 0; i < 8; i++) {
    const z = 90 - i * 10.5;
    const y = hauteurColline(Math.min(C.zBas, z)) ;
    l.push(boite(0.3, 5.6 + y, 0.3, "#4A5560", 395.3, 0, z), boite(2.2, 0.15, 0.15, "#4A5560", 395.3, 5.5 + y, z));
    obstacle(obstacles, 395.3, z, 0.6, 0.6);
    if (i % 2 === 0) l.push(boite(0.9, 0.12, 0.6, "#DC2626", 395.9, 3.1 + y, z - 3), boite(0.9, 0.7, 0.1, "#DC2626", 395.9, 3.2 + y, z - 3.2));
  }
  l.push(boite(2.6, 2.4, 3, "#4A5560", 395.3, 0, 94));
  // les lumieres des chalets et des pylônes
  nuit.push(lumieres([[379, C.hHaut + 1.6, 10.6], [376, C.hHaut + 1.6, 10.6], [382, C.hHaut + 1.6, 10.6]], "#FFC66B", 0.2));
  // le bas de la piste : le depart du telesiege, et un bonhomme de neige
  interactifs.push({ x: 379.5, z: 86, l: 6, h: 2, p: 3, libelle: "🚠 Téléski : monter au sommet de la piste", action: "quartier", arg: { mode: "monter", vers: { x: 379.5, z: 13 }, rot: 0, lacet: Math.PI, tangage: 0.4, distance: 12, message: "🚠 Le téléski vous hisse au sommet…", detail: "Poussez-vous : en bas la piste, en haut la vue." }, portee: 4 });
  interactifs.push({ x: 379.5, z: 14.5, l: 6, h: 2, p: 3, libelle: "⛷️ Dévaler la grande piste à ski (2 500 F)", action: "quartier", arg: { service: "ski", mode: "parcours", chemin: [[379.5, 15], [373, 28], [385, 42], [373, 56], [385, 70], [379.5, 91]], duree: 9, code: 20, message: "⛷️ C’est parti !", detail: "Des virages, de la poudreuse, le vent dans le bonnet.", fin: "🏁 Arrivée en bas : bravo !" }, portee: 4 });
  return l;
}

// ---------------------------------------------------------------- le marché des chalets
export function marcheChalets({ obstacles, interactifs, nuit }) {
  const l = [dalle(363, 396, 139, 177, "#E8EEF3")];
  const r = hasard(8);
  for (let i = 0; i < 4; i++) for (const [k, x] of [[0, 368.5], [1, 390.5]]) {
    const z = 145 + i * 8.5;
    const c = (i + k) % 2 ? "#C62828" : "#F8FAFC";
    l.push(boite(4, 1.0, 2.4, BOIS, x, 0, z), boite(4.6, 0.25, 3.0, c, x, 2.5, z), pignon(4.8, 3.2, 0.7, NEIGE, x, 2.7, z));
    for (const dx of [-1.9, 1.9]) l.push(boite(0.14, 2.5, 0.14, BOIS_SOMBRE, x + dx, 0, z + 1.1));
    for (let j = 0; j < 4; j++) l.push(boite(0.55, 0.3, 0.5, ["#E8B04A", "#8B4513", "#C62828", "#F5E6C8"][(j + i) % 4], x - 1.3 + j * 0.9, 1.0, z));
    obstacle(obstacles, x, z, 4.6, 3);
  }
  // le grand sapin illumine au centre
  l.push(...sapin(379.5, 160, 11), boule(0.35, "#E8B04A", 379.5, 11.3, 160));
  obstacle(obstacles, 379.5, 160, 1.6, 1.6);
  for (let i = 0; i < 6; i++) l.push(boule(0.25, i % 2 ? "#C62828" : "#E8B04A", 379.5 + Math.cos(i) * 1.5, 1.4 + i * 1.4, 160 + Math.sin(i) * 1.5));
  const guirlande = [];
  for (let i = 0; i < 24; i++) guirlande.push([379.5 + Math.cos(i * 0.9) * (0.4 + i * 0.07), 1.6 + i * 0.37, 160 + Math.sin(i * 0.9) * (0.4 + i * 0.07)]);
  for (let i = 0; i < 4; i++) for (const x of [368.5, 390.5]) for (let j = 0; j < 5; j++) guirlande.push([x - 2 + j, 2.4, 145 + i * 8.5 + 1.4]);
  nuit.push(lumieres(guirlande, "#FFE08A", 0.12));
  void r;
  interactifs.push({ x: 379.5, z: 168, l: 4, h: 2, p: 3, libelle: "🧇 Gaufre et vin chaud (800 F)", action: "quartier", arg: { service: "gaufre", mode: "geste", geste: "manger", message: "🧇 Une gaufre fumante, du sucre glace : un délice !" }, portee: 3.5 });
  return l;
}

// ---------------------------------------------------------------- le quartier des chalets
export function quartierChalets({ obstacles, interactifs, nuit }) {
  const l = [dalle(130, 155, 350, 445, "#EAF0F5")];
  const chalets = [[136, 362, 8, 6, 3], [149, 362, 7, 6, 3], [136, 384, 8, 6, 3.2], [149, 384, 7, 6, 3], [136, 424, 8, 6, 3], [149, 436, 7, 6, 3]];
  for (const [x, z, w, p, h] of chalets) { l.push(...chalet(x, z, w, p, h)); obstacle(obstacles, x, z, w + 1.2, p + 1.2); }
  // le feu de camp : un cercle de pierres, des buches pour s'asseoir, des flammes
  const cx = 142.5;
  const cz = 404;
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; l.push(boule(0.32, i % 2 ? "#8A8F96" : "#6E7379", cx + Math.cos(a) * 1.3, 0.3, cz + Math.sin(a) * 1.3, 1, 0.8, 1)); }
  l.push(tronc(0.1, 0.14, 1.2, 6, BOIS_SOMBRE, cx, 0.3, cz, 0, 0.5), cone(0.5, 1.4, 6, "#FF8A1E", cx, 0.35, cz));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; const x = cx + Math.cos(a) * 3.4; const z = cz + Math.sin(a) * 3.4; l.push(tronc(0.32, 0.32, 1.6, 7, BOIS, x, 0.1, z)); obstacle(obstacles, x, z, 1, 1); }
  obstacle(obstacles, cx, cz, 2.8, 2.8);
  // le sauna : une cabane close, un toit de neige, de la vapeur
  l.push(boite(5, 2.6, 4, "#A56A3C", 142.5, 0, 430), pignon(6, 5, 1.6, NEIGE, 142.5, 2.6, 430), boule(0.7, "#E8EEF3", 143.5, 4.6, 430, 1, 1.2, 1), boule(0.5, "#F2F6FA", 143.9, 5.5, 430));
  obstacle(obstacles, 142.5, 430, 5.4, 4.4);
  // le bois de chauffage empile et un traineau
  for (let k = 0; k < 4; k++) for (let j = 0; j < 8; j++) l.push(tronc(0.18, 0.18, 2.4, 6, j % 2 ? BOIS : "#6B4426", 152.4 + (k % 2) * 0.3, 0.2 + k * 0.38, 440 - j * 0.45));
  l.push(boite(1.2, 0.2, 3.2, "#7A2A2A", 134, 0.25, 440), boite(0.1, 0.4, 3.4, "#3A3A40", 133.5, 0, 440), boite(0.1, 0.4, 3.4, "#3A3A40", 134.5, 0, 440));
  obstacle(obstacles, 134, 440, 1.6, 3.6);
  for (let i = 0; i < 7; i++) l.push(...sapin(131 + (i % 2) * 22.5 + (i % 3), 355 + i * 13, 5 + (i % 3)));
  nuit.push(lumieres(chalets.flatMap(([x, z, w, p]) => [[x - w * 0.25, 1.5, z + p / 2 + 0.1], [x + w * 0.25, 1.5, z + p / 2 + 0.1]]), "#FFC24D", 0.2), lumieres([[cx, 1.0, cz], [cx + 0.3, 1.5, cz]], "#FF8A1E", 0.35, 2.0));
  interactifs.push({ x: cx - 3.4, z: cz, l: 2, h: 1.2, p: 2, libelle: "☕ Chocolat chaud au feu de camp (700 F)", action: "quartier", arg: { service: "feu", mode: "assis", x: cx - 3.5, z: cz, rot: Math.PI / 2, y: 0.5, code: 2, message: "☕ Le chocolat chaud réchauffe les mains, le feu crépite." }, portee: 2.6 });
  interactifs.push({ x: 142.5, z: 427.5, l: 3, h: 2, p: 1.5, libelle: "🧖 Sauna du chalet (1 800 F)", action: "quartier", arg: { service: "sauna", mode: "assis", x: 142.5, z: 427.6, rot: 0, y: 0.45, code: 2, message: "🧖 Vapeur, chaleur douce… on se sent tout léger." }, portee: 2.6 });
  return l;
}

// ---------------------------------------------------------------- la patinoire
export const PATINOIRE = { x0: 366, x1: 393, z0: 330, z1: 422 };
export function patinoire({ obstacles, murs, interactifs, nuit }) {
  const P = PATINOIRE;
  const cx = (P.x0 + P.x1) / 2;
  const cz = (P.z0 + P.z1) / 2;
  const l = [dalle(363, 396, 308, 445, "#E1EBF2")];
  // la glace : une grande dalle claire, des lignes bleue et rouge, un rond central
  l.push(boite(P.x1 - P.x0, 0.06, P.z1 - P.z0, "#CFEAF7", cx, 0.12, cz));
  l.push(boite(P.x1 - P.x0, 0.02, 0.3, "#C62828", cx, 0.18, cz), boite(P.x1 - P.x0, 0.02, 0.25, "#2563EB", cx, 0.18, cz - 14), boite(P.x1 - P.x0, 0.02, 0.25, "#2563EB", cx, 0.18, cz + 14));
  l.push(piece(new BoxGeometry(7, 0.02, 7), "#2563EB", cx, 0.19, cz));
  l.push(piece(new BoxGeometry(5.4, 0.03, 5.4), "#CFEAF7", cx, 0.2, cz));
  // les bandes : un muret blanc qui fait le tour, avec une porte au sud
  const bande = (x0, x1, z0, z1) => { l.push(boite(x1 - x0, 1.1, z1 - z0, "#F8FAFC", (x0 + x1) / 2, 0.1, (z0 + z1) / 2), boite(x1 - x0, 0.1, z1 - z0, "#2563EB", (x0 + x1) / 2, 1.2, (z0 + z1) / 2)); mur(murs, x0, x1, z0, z1); };
  bande(P.x0 - 0.4, P.x1 + 0.4, P.z0 - 0.4, P.z0);
  bande(P.x0 - 0.4, P.x0, P.z0, P.z1);
  bande(P.x1, P.x1 + 0.4, P.z0, P.z1);
  bande(P.x0 - 0.4, cx - 2.5, P.z1, P.z1 + 0.4);
  bande(cx + 2.5, P.x1 + 0.4, P.z1, P.z1 + 0.4);
  // les buts de hockey
  for (const z of [P.z0 + 3, P.z1 - 3]) { l.push(boite(2.2, 0.08, 0.08, "#C62828", cx, 1.3, z), boite(0.08, 1.3, 0.08, "#C62828", cx - 1.1, 0.12, z), boite(0.08, 1.3, 0.08, "#C62828", cx + 1.1, 0.12, z), boite(2.2, 1.2, 0.05, "#E5E7EB", cx, 0.12, z + (z < cz ? -0.5 : 0.5))); }
  // les gradins (est et ouest) et le chalet des patins au nord
  for (let i = 0; i < 4; i++) { l.push(boite(1.4, 0.45 + i * 0.45, 70, "#8A5A33", P.x0 - 1.6 - i * 0.7, 0.1, cz - 4), boite(1.4, 0.45 + i * 0.45, 70, "#8A5A33", P.x1 + 1.6 + i * 0.7, 0.1, cz - 4)); }
  obstacle(obstacles, P.x0 - 2.7, cz - 4, 3.4, 70); obstacle(obstacles, P.x1 + 2.7, cz - 4, 3.4, 70);
  l.push(...chalet(cx, 316, 14, 6, 3.2)); obstacle(obstacles, cx, 316, 15, 7);
  // quatre grands projecteurs : leur lumiere s'allume la nuit
  const mats = [[P.x0 - 2.5, P.z0 + 4], [P.x1 + 2.5, P.z0 + 4], [P.x0 - 2.5, P.z1 - 4], [P.x1 + 2.5, P.z1 - 4]];
  for (const [x, z] of mats) { l.push(tronc(0.12, 0.16, 9, 6, "#4A5560", x, 0, z), boite(1.6, 0.4, 0.6, "#4A5560", x, 9, z)); obstacle(obstacles, x, z, 0.5, 0.5); }
  nuit.push(lumieres(mats.flatMap(([x, z]) => [[x - 0.5, 8.7, z], [x + 0.5, 8.7, z]]), "#FFFFFF", 0.3, 2.2));
  // un igloo et quelques sapins au sud
  l.push(boule(2.2, "#F4F9FC", 372, 0, 436, 1, 0.9, 1), boite(1.2, 1.2, 1.2, "#CFE0EA", 372, 0, 438.2));
  obstacle(obstacles, 372, 436, 4.4, 4.4);
  for (let i = 0; i < 6; i++) l.push(...sapin(364 + (i % 2) * 31, 430 + (i % 3) * 5, 5.5));
  nuit.push(lumieres([[cx - 5, 3.0, 313.1], [cx, 3.0, 313.1], [cx + 5, 3.0, 313.1]], "#FFC66B", 0.2));
  interactifs.push({ x: cx, z: 424.5, l: 5, h: 2, p: 3, libelle: "⛸️ Louer des patins et glisser sur la glace (900 F)", action: "quartier", arg: { service: "patins", mode: "parcours", chemin: [[cx, 419], [cx + 8, 405], [cx + 10, 380], [cx + 3, 346], [cx - 8, 340], [cx - 10, 365], [cx - 6, 400], [cx, 419]], duree: 14, code: 20, message: "⛸️ Les lames glissent sur la glace…", detail: "La valse de la patinoire joue pour vous.", fin: "⛸️ Beau tour de piste !" }, portee: 4 });
  return l;
}

export const meshQuartiers = (liste, Mat) => {
  const m = new Mesh(liste, Mat({ vertexColors: true, roughness: 0.85 }));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
