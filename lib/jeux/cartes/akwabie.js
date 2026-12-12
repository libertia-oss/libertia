// La CARTE d'Akwabie : un pays = une grande carte continue qui contient deja ses deux villes (Port-Akwa sur sa lagune, Kedengo sur son
// plateau), la route entre elles, les zones de nature, les activites et les secrets. Donnees pures (aucun import) : le meme fichier servira
// au navigateur (dessin, collisions) et au serveur (positions, lieux). Rien d'aleatoire sans graine : chacun voit le meme pays.
// Coordonnees du pays, en metres : x de l'ouest vers l'est, z du nord vers le sud. Conception : docs/MONDES_PAYS.md.
// (PROTOTYPE : le plan est valide sur image avant d'etre branche dans le jeu.)
const graine = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rad = (d) => (d * Math.PI) / 180;

export const TAILLE = { x0: 0, x1: 3400, z0: 0, z1: 2450 };
export const COTE_Z = 2150;                       // au sud de cette ligne : l'ocean
export const LAGUNE = { cx: 620, cz: 1840, rx: 600, rz: 330 };
export const dansLagune = (x, z) => ((x - LAGUNE.cx) / LAGUNE.rx) ** 2 + ((z - LAGUNE.cz) / LAGUNE.rz) ** 2 < 1;

// ---------------------------------------------------------------- Port-Akwa : une ville d'ILES reliees par des ponts
export const ILES = [
  { id: "centre", nom: "Île de la Bourse", cx: 620, cz: 1790, r: 160, angle: 0, pas: 58, haut: [14, 46], genre: "affaires" },
  { id: "marina", nom: "Île de la Marina", cx: 270, cz: 1850, r: 100, angle: 20, pas: 38, haut: [4, 9], genre: "marina" },
  { id: "bijoux", nom: "Île des Orfèvres", cx: 940, cz: 1780, r: 115, angle: -15, pas: 38, haut: [8, 20], genre: "bijoux" },
  { id: "port", nom: "Île des Halles", cx: 620, cz: 2070, r: 90, angle: 35, pas: 44, haut: [5, 11], genre: "halles" },
];
export const PORT_AKWA = { id: "portakwa", nom: "Port-Akwa", capitale: true, centre: { x: 620, z: 1790 }, rayon: 560 };

// ---------------------------------------------------------------- Kedengo : une ville de marche en ETOILE (place, rayons, anneaux)
export const KEDENGO = { id: "kedengo", nom: "Kédéngo", centre: { x: 2500, z: 650 }, rayon: 270, place: 48, anneaux: [95, 160, 220, 270], rayons: 9 };

// ---------------------------------------------------------------- les grandes routes (polylines lissees par le dessin)
export const ROUTES = [
  { id: "corniche", nom: "Corniche d'Akwa", classe: "nationale", l: 16, pts: [[836, 1526], [900, 1520], [1150, 1560], [1380, 1600], [1560, 1660]] },
  { id: "a1", nom: "Nationale A1", classe: "nationale", l: 16, pts: [[1560, 1660], [1720, 1500], [1840, 1280], [1990, 1070], [2180, 900], [2330, 790]] },
  { id: "piste-quad", nom: "Piste du circuit de quad", classe: "piste", l: 9, pts: [[1840, 1280], [1700, 1300], [1560, 1300]] },
  { id: "route-plage", nom: "Route de l'Anse des Cocotiers", classe: "secondaire", l: 10, pts: [[1380, 1600], [1330, 1800], [1290, 1990], [1260, 2090]] },
  { id: "sentier-foret", nom: "Piste de la forêt classée", classe: "piste", l: 7, pts: [[900, 1520], [960, 1300], [1010, 1080], [1000, 900]] },
  { id: "route-belvedere", nom: "Route du belvédère", classe: "secondaire", l: 9, pts: [[2230, 650], [2060, 600], [1900, 520], [1790, 490]] },
  { id: "route-hippodrome", nom: "Avenue de l'hippodrome", classe: "secondaire", l: 12, pts: [[2770, 650], [2860, 690], [2940, 700]] },
  { id: "route-aeroport", nom: "Route de l'aéroport", classe: "secondaire", l: 12, pts: [[1150, 1560], [1180, 1380], [1250, 1250]] },
];

// les ponts : de bord a bord entre deux iles (ou entre la rive nord et l'ile de la Bourse)
const pont = (id, nom, a, b, l) => { const d = Math.hypot(b.cx - a.cx, b.cz - a.cz); const ux = (b.cx - a.cx) / d; const uz = (b.cz - a.cz) / d;
  return { id, nom, classe: "pont", l, pts: [[a.cx + ux * (a.r - 4), a.cz + uz * (a.r - 4)], [b.cx - ux * (b.r - 4), b.cz - uz * (b.r - 4)]] }; };
const I = Object.fromEntries(ILES.map((i) => [i.id, i]));
ROUTES.push(
  pont("pont-nord", "Pont de la Bourse", { cx: 620, cz: 1560, r: 0 }, I.centre, 16),
  pont("pont-marina", "Pont de la Marina", I.centre, I.marina, 10),
  pont("pont-bijoux", "Pont des Orfèvres", I.centre, I.bijoux, 12),
  pont("pont-port", "Pont des Halles", I.centre, I.port, 10),
);

// ---------------------------------------------------------------- les zones de nature et d'activite
export const ZONES = [
  { id: "foret", nom: "Forêt classée de Ouélé", type: "foret", poly: [[760, 700], [1180, 640], [1420, 860], [1360, 1180], [1080, 1320], [800, 1180], [700, 920]] },
  { id: "plage", nom: "Anse des Cocotiers", type: "plage", poly: [[1130, 2060], [1420, 2040], [1480, 2150], [1170, 2150]] },
  { id: "colline", nom: "Colline du belvédère", type: "colline", poly: [[1640, 400], [1900, 380], [1960, 560], [1740, 600]] },
  { id: "savane", nom: "Savane du Plateau", type: "savane", poly: [[1450, 900], [2050, 820], [2200, 1220], [1900, 1600], [1500, 1500]] },
  { id: "marais", nom: "Mangrove de Kokoa", type: "peche", poly: [[1700, 1900], [2300, 1850], [2400, 2150], [1650, 2150]] },
];

// ---------------------------------------------------------------- les activites (hors des villes) et les secrets
export const CIRCUIT_QUAD = { id: "quad", nom: "Circuit de quad « Poussière rouge »", cx: 1480, cz: 1300, rx: 150, rz: 95, angle: -20 };
export const HIPPODROME = { id: "hippodrome", nom: "Hippodrome de Kédéngo", cx: 2990, cz: 700, rx: 120, rz: 70, angle: 0 };
export const ACTIVITES = [
  { id: "quad", nom: "Circuit de quad", emoji: "🏁", x: 1480, z: 1300 },
  { id: "hippodrome", nom: "Hippodrome de Kédéngo", emoji: "🏇", x: 2990, z: 700 },
  { id: "peche-lagune", nom: "Ponton de pêche de la lagune", emoji: "🎣", x: 1010, z: 1870 },
  { id: "peche-mangrove", nom: "Mangrove de Kokoa (pêche)", emoji: "🎣", x: 2000, z: 2060 },
  { id: "ecuries", nom: "Écuries de Kédéngo", emoji: "🐎", x: 2790, z: 790 },
  { id: "plage", nom: "Anse des Cocotiers", emoji: "🏖️", x: 1300, z: 2100 },
  { id: "belvedere", nom: "Belvédère", emoji: "⛰️", x: 1790, z: 490 },
  { id: "cascade", nom: "Cascade de Ouélé", emoji: "💧", x: 1000, z: 900 },
];
export const BARS = [
  { nom: "Maquis de la Corniche", x: 1000, z: 1535 }, { nom: "Maquis du carrefour (poulet braisé)", x: 1560, z: 1640 },
  { nom: "Bar du phare", x: 1190, z: 2110 }, { nom: "Buvette de l'Anse", x: 1320, z: 2085 },
  { nom: "Maquis de la savane", x: 1900, z: 1250 }, { nom: "Maquis du belvédère", x: 1830, z: 500 },
];
export const STATIONS = [{ nom: "Station Akwa-Est", x: 1740, z: 1470 }, { nom: "Station du Plateau", x: 2150, z: 930 }];
export const SECRETS = [
  { id: "phare", nom: "Coffre du phare", x: 1215, z: 2120 }, { id: "baobab", nom: "Statue du baobab", x: 1980, z: 1400 },
  { id: "epave", nom: "Épave de la plage", x: 1440, z: 2110 }, { id: "grotte", nom: "Grotte derrière la cascade", x: 985, z: 880 },
  { id: "piste", nom: "Piste d'avion abandonnée", x: 2250, z: 1450 }, { id: "mine", nom: "Puits de l'orpailleur", x: 1560, z: 800 },
];
export const AEROPORT = { id: "aeroport", nom: "Aéroport d'Akwabie", x: 1250, z: 1250, piste: { x0: 1180, z0: 1180, x1: 1360, z1: 1300 } };

// ---------------------------------------------------------------- les villes generees
// Une ile = une grille tournee de blocs dans un cercle ; une rue = un segment. Renvoie { rues:[[x0,z0,x1,z1,l]], blocs:[{cx,cz,w,d,rot,h}] }.
export function planIle(ile) {
  const r = graine(ile.cx * 7 + ile.cz);
  const rues = []; const blocs = [];
  const a = rad(ile.angle); const ca = Math.cos(a); const sa = Math.sin(a);
  const R = ile.r - 6; const n = Math.ceil(R / ile.pas);
  const mondeXZ = (u, v) => [ile.cx + u * ca - v * sa, ile.cz + u * sa + v * ca];
  const lg = (v) => Math.sqrt(Math.max(0, R * R - v * v));
  const peigne = ile.genre === "marina";                        // la marina : des appontements paralleles, pas une grille
  for (let k = -n; k <= n; k++) {
    const t = (k - 0.5) * ile.pas;
    if (Math.abs(t) >= R) continue;
    const l = lg(t);
    rues.push([...mondeXZ(-l, t), ...mondeXZ(l, t), k === 0 ? 14 : 9]);
    if (!peigne || k === 0) rues.push([...mondeXZ(t, -l), ...mondeXZ(t, l), k === 0 ? 14 : 9]);
  }
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    const bu = i * ile.pas; const bv = j * ile.pas;
    if (Math.hypot(bu, bv) + ile.pas * 0.5 > R) continue;
    if (peigne && j % 2 !== 0) continue;                        // l'eau entre deux appontements
    const [x, z] = mondeXZ(bu, bv);
    const centre = 1 - Math.hypot(bu, bv) / R;
    const h = Math.round(ile.haut[0] + (ile.haut[1] - ile.haut[0]) * Math.pow(centre, 0.8) * (0.55 + 0.45 * r()));
    blocs.push({ cx: x, cz: z, w: ile.pas - 14, d: ile.pas - 14, rot: a, h });
  }
  return { rues, blocs };
}
// Kedengo : places, anneaux, rayons ; les blocs sont des secteurs d'anneau. Renvoie { anneaux:[{r}], rayons:[{a}], blocs:[{r0,r1,a0,a1,h}] }.
export function planKedengo() {
  const K = KEDENGO; const r = graine(2500);
  const rayons = []; for (let i = 0; i < K.rayons; i++) rayons.push({ a: ((i + (r() - 0.5) * 0.35) / K.rayons) * Math.PI * 2 });
  const bornes = [K.place + 8, ...K.anneaux];
  const blocs = [];
  for (let b = 0; b < bornes.length - 1; b++) {
    for (let i = 0; i < K.rayons; i++) {
      const a0 = rayons[i].a; const a1 = rayons[(i + 1) % K.rayons].a + (i === K.rayons - 1 ? Math.PI * 2 : 0);
      const dist = (bornes[b] + bornes[b + 1]) / 2;
      const jardin = r() < 0.14 && b > 0; blocs.push({ jardin, r0: bornes[b] + 6, r1: bornes[b + 1] - 6, a0: a0 + 0.045, a1: a1 - 0.045, h: jardin ? 0 : Math.round((b === 0 ? 5 : 4 + 6 * r()) * (1.3 - dist / 300)) + 3 });
    }
  }
  return { anneaux: K.anneaux.map((r2) => ({ r: r2 })), rayons, blocs };
}

// ---------------------------------------------------------------- les lieux des deux villes (a placer ensuite sur les plans)
export const LIEUX_VILLES = [
  { ville: "portakwa", ile: "centre", id: "bourse", nom: "Bourse d'Akwa", emoji: "📈", x: 620, z: 1790 },
  { ville: "portakwa", ile: "centre", id: "banque", nom: "Banque centrale", emoji: "🏦", x: 570, z: 1745 },
  { ville: "portakwa", ile: "bijoux", id: "bij1", nom: "Bijouterie de l'Or d'Akwa", emoji: "💎", x: 840, z: 1780 },
  { ville: "portakwa", ile: "bijoux", id: "bij2", nom: "Perles de la Lagune", emoji: "💎", x: 890, z: 1810 },
  { ville: "portakwa", ile: "bijoux", id: "bij3", nom: "Atelier Cauri", emoji: "💎", x: 880, z: 1760 },
  { ville: "portakwa", ile: "marina", id: "marina", nom: "Marina", emoji: "⛵", x: 330, z: 1900 },
  { ville: "portakwa", ile: "port", id: "halles", nom: "Halles du port", emoji: "🐟", x: 640, z: 2030 },
  { ville: "portakwa", ile: "centre", id: "gare", nom: "Gare lagunaire", emoji: "🚤", x: 640, z: 1860 },
  { ville: "portakwa", ile: "centre", id: "commissariat", nom: "Commissariat", emoji: "👮", x: 560, z: 1870 },
  { ville: "portakwa", ile: "centre", id: "chu", nom: "CHU de Port-Akwa", emoji: "🏥", x: 640, z: 1790 },
  { ville: "kedengo", id: "marche", nom: "Grand marché de Kédéngo", emoji: "🛒", x: 2500, z: 650 },
  { ville: "kedengo", id: "mosquee", nom: "Grande mosquée", emoji: "🕌", x: 2500, z: 545 },
  { ville: "kedengo", id: "concession", nom: "Concession Plateau Motors", emoji: "🚗", x: 2640, z: 560 },
  { ville: "kedengo", id: "bij4", nom: "Bijoux du Plateau", emoji: "💎", x: 2440, z: 690 },
  { ville: "kedengo", id: "commissariat", nom: "Commissariat de Kédéngo", emoji: "👮", x: 2400, z: 600 },
  { ville: "kedengo", id: "chu", nom: "Hôpital de Kédéngo", emoji: "🏥", x: 2580, z: 750 },
  { ville: "kedengo", id: "gare-routiere", nom: "Gare routière", emoji: "🚌", x: 2330, z: 740 },
  { ville: "kedengo", id: "stade", nom: "Stade du Plateau", emoji: "⚽", x: 2540, z: 410 },
];

// ---------------------------------------------------------------- le format commun a tous les pays (voir outils/carte-monde.mjs)
import { peuplerCarte } from "./lieux.js";
import { cercle, ovale, rect } from "./generateurs.js";
function carteBrute() {
  const COULEUR_ILE = { affaires: "tour", marina: "marina", bijoux: "orfevre", halles: "halles" };
  const villePA = { id: "portakwa", nom: PORT_AKWA.nom, capitale: true, centre: PORT_AKWA.centre, rayon: PORT_AKWA.rayon, rues: [], blocs: [], iles: ILES.map((i) => ({ poly: cercle(i.cx, i.cz, i.r, 40) })) };
  for (const ile of ILES) { const p = planIle(ile); villePA.rues.push(...p.rues); for (const b of p.blocs) villePA.blocs.push({ poly: rect(b.cx, b.cz, b.w, b.d, b.rot), h: b.h, genre: COULEUR_ILE[ile.genre] }); }
  const pk = planKedengo(); const K = KEDENGO; const P = (r, a) => [K.centre.x + Math.cos(a) * r, K.centre.z + Math.sin(a) * r];
  const villeK = { id: "kedengo", nom: K.nom, centre: K.centre, rayon: K.rayon + 20, rues: pk.rayons.map((r) => [...P(K.place, r.a), ...P(K.rayon + 8, r.a), 11]), blocs: [], lignes: pk.anneaux.map((a) => cercle(K.centre.x, K.centre.z, a.r, 64)) };
  for (const b of pk.blocs) { const poly = []; for (let s = 0; s <= 6; s++) poly.push(P(b.r1, b.a0 + ((b.a1 - b.a0) * s) / 6)); for (let s = 6; s >= 0; s--) poly.push(P(b.r0, b.a0 + ((b.a1 - b.a0) * s) / 6)); villeK.blocs.push({ poly, h: b.h, genre: b.jardin ? "parc" : b.h > 8 ? "terre-rouge" : "terre" }); }
  return {
    id: "akwabie", nom: "Akwabie", taille: TAILLE, fond: "#C9B77C", ton: "tropical",
    mer: [[[0, COTE_Z], [TAILLE.x1, COTE_Z], [TAILLE.x1, TAILLE.z1], [0, TAILLE.z1]]], eaux: [ovale(LAGUNE.cx, LAGUNE.cz, LAGUNE.rx, LAGUNE.rz)], glace: [],
    reliefs: [{ type: "montagne", nom: "Monts de Ouélé", poly: [[0, 0], [700, 0], [600, 300], [0, 420]] }],
    villes: [villePA, villeK], routes: ROUTES, zones: ZONES,
    circuits: [
      { id: "quad", nom: CIRCUIT_QUAD.nom, poly: ovale(CIRCUIT_QUAD.cx, CIRCUIT_QUAD.cz, CIRCUIT_QUAD.rx, CIRCUIT_QUAD.rz, CIRCUIT_QUAD.angle), type: "terre" },
      { id: "hippodrome", nom: HIPPODROME.nom, poly: ovale(HIPPODROME.cx, HIPPODROME.cz, HIPPODROME.rx, HIPPODROME.rz, 0), type: "herbe" },
      { id: "moto-cross", nom: "Moto-cross de la savane", poly: ovale(2000, 1000, 130, 80, 30), type: "terre" },
    ],
    activites: [
      ...ACTIVITES,
      { id: "moto-cross", nom: "Moto-cross de la savane", emoji: "🏍️", x: 2000, z: 1000 },
      { id: "tir-arc", nom: "Tir à l'arc des chasseurs dozos", emoji: "🏹", x: 2180, z: 780 }, { id: "tir", nom: "Stand de tir de la savane", emoji: "🎯", x: 2150, z: 1180 },
      { id: "safari", nom: "Safari photo en 4x4 (entrée du parc)", emoji: "🦒", x: 1660, z: 1140 },
      { id: "surf", nom: "Surf et plage", emoji: "🏄", x: 1380, z: 2110 },
      { id: "jetski", nom: "Jet-ski de la lagune", emoji: "🚤", x: 760, z: 2000 },
      { id: "plongee", nom: "Plongée sur l'épave", emoji: "🤿", x: 1440, z: 2130 },
      { id: "bateau", nom: "Pirogues de la lagune", emoji: "🛶", x: 460, z: 1740 },
      { id: "voile", nom: "Voile à la marina", emoji: "⛵", x: 270, z: 1850 },
      { id: "randonnee", nom: "Randonnée dans la forêt", emoji: "🥾", x: 1100, z: 1000 },
      { id: "parapente", nom: "Parapente du belvédère", emoji: "🪂", x: 1820, z: 430 },
      { id: "foot", nom: "Stade du Plateau (matchs)", emoji: "⚽", x: 2540, z: 410 },
      { id: "marche-or", nom: "Marché de l'or et des perles", emoji: "💎", x: 890, z: 1810 },
      { id: "course-chameaux", nom: "Courses de dromadaires du Sahel", emoji: "🐪", x: 3050, z: 900 },
    ],
    // le parc national (safari) : une grande reserve cloturee dans la savane, avec son portail ; les animaux sauvages y vivent
    enclos: [{ id: "safari", nom: "Parc national de la Savane (safari)", emoji: "🦒", poly: [[1500, 900], [1800, 880], [1830, 1080], [1530, 1120]], portail: [1660, 1110] }],
    bars: BARS, stations: STATIONS, secrets: SECRETS,
    monuments: [
      ...LIEUX_VILLES.map((l) => ({ ville: l.ville, nom: l.nom, emoji: l.emoji, x: l.x, z: l.z })),
      { ville: "portakwa", nom: "Pont suspendu de la lagune", emoji: "🌉", x: 620, z: 1600 }, { ville: "portakwa", nom: "Basilique Notre-Dame de la Paix", emoji: "⛪", x: 700, z: 1830 },
      { ville: "portakwa", nom: "Tour de la Banque (la Pyramide)", emoji: "🔺", x: 650, z: 1740 }, { ville: "portakwa", nom: "Théâtre de la lagune", emoji: "🎭", x: 540, z: 1820 },
      { ville: "kedengo", nom: "Grande mosquée en terre", emoji: "🕌", x: 2500, z: 545 }, { ville: "kedengo", nom: "Palais du chef (toguna)", emoji: "🏛️", x: 2560, z: 600 },
      { ville: "kedengo", nom: "Théâtre en plein air", emoji: "🎭", x: 2620, z: 660 }, { ville: "kedengo", nom: "Baobab sacré", emoji: "🌳", x: 2450, z: 640 },
    ],
    aeroport: AEROPORT,
  };
}

// la carte complete : le plan + les lieux de chaque ville (lib/jeux/cartes/lieux.js)
export const carte = () => peuplerCarte(carteBrute());
