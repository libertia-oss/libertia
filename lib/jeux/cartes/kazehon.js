// La CARTE de Kazéhon : une métropole verticale au bord d'une baie (Tsukimori), une ville ancienne de canaux (Kawashiro), un volcan et son lac,
// des rizières, des bambous et un col de montagne pour la moto de nuit. Inspirations réelles (noms inventés) : une tour de télécommunication
// rouge, un grand carrefour piéton, une gare géante, un château blanc, une pagode, une allée de portiques vermillon.
import { peuplerCarte } from "./lieux.js";
import { bande, cercle, dansPoly, grille, lacets, ovale, rect } from "./generateurs.js";

export const TAILLE = { x0: 0, x1: 3400, z0: 0, z1: 2450 };
const TSUKI = { x: 2480, z: 1700 };
const KAWA = { x: 820, z: 720 };
const BAIE = [[1800, 2450], [1850, 2160], [2050, 2050], [2250, 2070], [2550, 2080], [2850, 2030], [3150, 2060], [3400, 1990], [3400, 2450]];
const LAC = { cx: 2150, cz: 640, rx: 230, rz: 150 };
const RIVIERE = bande([[900, 840], [1150, 1050], [1450, 1300], [1700, 1650], [1900, 2100]], 40);
const CANAUX = [];                                                             // les canaux de Kawashiro : des bandes d'eau entre les rangees de maisons

function carteBrute() {
  const dansBaie = (x, z) => dansPoly(x, z, BAIE);
  const dense = grille({ cx: TSUKI.x, cz: TSUKI.z - 20, angle: 8, pas: 34, rue: 8, n: 14, graineV: 31, genre: "tour", grandeRue: 4,
    dans: (x, z) => Math.abs(x - TSUKI.x) < 440 && Math.abs(z - (TSUKI.z - 20)) < 320 && !dansBaie(x, z) && z < 2000,
    hauteur: (x, z, r) => 14 + 30 * r() + Math.max(0, 80 - Math.hypot(x - TSUKI.x, z - TSUKI.z) / 4) * r(),
    saute: (i, j) => (i === 0 && j === 0) || (i === 3 && j === -2) });                // le grand carrefour, un parc
  const tsukimori = { id: "tsukimori", nom: "Tsukimori", capitale: true, centre: TSUKI, rayon: 560, rues: dense.rues, blocs: dense.blocs };

  const kw = grille({ cx: KAWA.x, cz: KAWA.z, angle: -6, pas: 40, rue: 6, n: 12, graineV: 41, genre: "machiya", grandeRue: 3,
    dans: (x, z) => Math.abs(x - KAWA.x) < 380 && Math.abs(z - KAWA.z) < 300, hauteur: (x, z, r) => 5 + 4 * r(),
    saute: (i, j) => (j === 0 && i % 4 !== 0) || (i === -3 && j === -3) || (i === 4 && j === 3) });          // les canaux (rangee j = 0) et deux jardins
  for (let m = -12; m < 12; m++) if (m % 4 !== 0 && Math.abs(m * 40) < 380) CANAUX.push(rect(KAWA.x + m * 40, KAWA.z + 0, 36, 28, 0));
  const kawashiro = { id: "kawashiro", nom: "Kawashiro", centre: KAWA, rayon: 480, rues: kw.rues, blocs: kw.blocs, eaux: CANAUX };

  const routes = [
    { id: "expresso", nom: "Expressway Metropole", classe: "autoroute", l: 22, pts: [[2040, 1700], [2480, 1700], [2920, 1700]] },
    { id: "exp2", nom: "Expressway Metropole (sud)", classe: "autoroute", l: 22, pts: [[2480, 1380], [2480, 1700], [2480, 1990]] },
    { id: "vallee", nom: "Route de la Vallée (Kawashiro)", classe: "nationale", l: 14, pts: [[2040, 1620], [1800, 1500], [1560, 1220], [1280, 1000], [1060, 800]] },
    { id: "touge", nom: "Col du Dragon (touge)", classe: "nationale", l: 11, pts: lacets([1800, 1500], [1650, 650], 7, 90) },
    { id: "route-lac", nom: "Route du lac et du volcan", classe: "secondaire", l: 11, pts: [[2480, 1380], [2400, 1100], [2300, 800], [2268, 758]] },
    { id: "route-sanctuaire", nom: "Chemin du sanctuaire de montagne", classe: "piste", l: 7, pts: [[1060, 800], [700, 520], [420, 380]] },
    { id: "route-port", nom: "Route du port", classe: "secondaire", l: 12, pts: [[2920, 1700], [2950, 1900]] },
    { id: "route-aeroport", nom: "Route de l'aéroport", classe: "secondaire", l: 12, pts: [[2040, 1700], [1860, 1850], [1816, 1870]] },
    { id: "pont-aeroport", nom: "Pont de la crique de l'aéroport", classe: "pont", l: 12, pts: [[1816, 1870], [1778, 1882]] },          // (C1 : la route traversait la crique, 40 m sous la nappe d'eau : un pont)
    { id: "route-aeroport-2", nom: "Route de l'aéroport", classe: "secondaire", l: 12, pts: [[1778, 1882], [1700, 1900]] },
    { id: "bambous", nom: "Allée de la bambouseraie", classe: "piste", l: 7, pts: [[1280, 1000], [1400, 880], [1530, 940]] },
    { id: "pont-torii", nom: "Pont du Torii", classe: "pont", l: 9, pts: [[900, 880], [980, 850]] },
  ];
  return {
    id: "kazehon", nom: "Kazéhon", taille: TAILLE, fond: "#BFD3A3", ton: "mousson",
    mer: [BAIE], eaux: [ovale(LAC.cx, LAC.cz, LAC.rx, LAC.rz, -10), RIVIERE], glace: [],
    reliefs: [
      { type: "volcan", nom: "Mont Kazé (volcan)", poly: cercle(2350, 360, 300, 20) },
      { type: "montagne", nom: "Monts du Dragon", poly: [[1500, 400], [1950, 330], [1950, 760], [1620, 900], [1450, 700]] },
      { type: "montagne", nom: "Chaîne du Nord-Ouest", poly: [[0, 0], [700, 0], [500, 260], [0, 420]] },
      { type: "montagne", nom: "Monts de l'Est", poly: [[3000, 600], [3400, 500], [3400, 1300], [3100, 1250]] },
    ],
    enclos: [],
    villes: [tsukimori, kawashiro], routes,
    zones: [
      { id: "rizieres", nom: "Rizières en terrasses", type: "riz", poly: [[320, 880], [760, 1000], [1000, 1400], [650, 1650], [260, 1400]] },
      { id: "bambou", nom: "Bambouseraie de Sagari", type: "foret", poly: [[1230, 780], [1620, 880], [1560, 1130], [1260, 1160]] },
      { id: "cerisiers", nom: "Parc des cerisiers", type: "parc", poly: [[1700, 1650], [2000, 1560], [2030, 1840], [1740, 1900]] },
      { id: "sanctuaire", nom: "Forêt du sanctuaire", type: "foret", poly: [[250, 160], [700, 170], [760, 520], [330, 560]] },
      { id: "onsen", nom: "Vallée des sources chaudes", type: "colline", poly: [[1000, 330], [1350, 300], [1380, 560], [1080, 620]] },
      { id: "plage", nom: "Plage de la baie", type: "plage", poly: [[1800, 2000], [2150, 1960], [2200, 2060], [1860, 2150]] },
      { id: "peche", nom: "Pêcherie de la baie", type: "peche", poly: [[2900, 2030], [3400, 1990], [3400, 2250], [2950, 2250]] },
    ],
    circuits: [
      { id: "touge", nom: "Col du Dragon (course de moto de nuit)", poly: lacets([1800, 1500], [1650, 650], 7, 90), ligne: true, type: "asphalte" },
      { id: "kart", nom: "Kart des néons", poly: ovale(2780, 1450, 120, 70, 12), type: "asphalte" },
      { id: "keirin", nom: "Vélodrome (keirin) et paris", poly: ovale(2300, 1250, 100, 60, 0), type: "asphalte" },
    ],
    activites: [
      { id: "touge", nom: "Course de moto sur le col (nuit)", emoji: "🏍️", x: 1650, z: 900 },
      { id: "drift", nom: "Parking de drift (Daikoku)", emoji: "🚗", x: 2700, z: 1950 },
      { id: "tir", nom: "Stand de tir (sous-sol)", emoji: "🎯", x: 2520, z: 1650 },
      { id: "tir-arc", nom: "Dojo de tir à l'arc (kyudo)", emoji: "🏹", x: 800, z: 600 },
      { id: "keirin", nom: "Keirin — paris de vélodrome", emoji: "🚴", x: 2300, z: 1250 },
      { id: "kart", nom: "Karting des néons", emoji: "🏎️", x: 2780, z: 1450 },
      { id: "cheval", nom: "Chevaux de la vallée (yabusame)", emoji: "🐎", x: 700, z: 1250 },
      { id: "peche-lac", nom: "Pêche au lac du volcan", emoji: "🎣", x: 2150, z: 760 },
      { id: "peche-baie", nom: "Pêche en mer (baie)", emoji: "🎣", x: 3000, z: 2100 },
      { id: "onsen", nom: "Sources chaudes (onsen)", emoji: "♨️", x: 1200, z: 450 },
      { id: "volcan", nom: "Randonnée du volcan", emoji: "🌋", x: 2350, z: 480 },
      { id: "surf", nom: "Surf et plage", emoji: "🏄", x: 1950, z: 2040 },
      { id: "plongee", nom: "Plongée dans la baie", emoji: "🤿", x: 2400, z: 2200 },
      { id: "bateau", nom: "Bateaux-taxis des canaux", emoji: "🚤", x: 820, z: 720 },
      { id: "karaoke", nom: "Karaoké et salles d'arcade", emoji: "🎤", x: 2420, z: 1640 },
      { id: "parc", nom: "Parc des cerisiers (pique-nique)", emoji: "🌸", x: 1850, z: 1730 },
      { id: "montgolfiere", nom: "Montgolfière de Kawashiro", emoji: "🎈", x: 650, z: 900 },
    ],
    bars: [{ nom: "Izakaya de ruelle", x: 2450, z: 1690 }, { nom: "Ramen du col", x: 1700, z: 1100 }, { nom: "Salon de thé du temple", x: 760, z: 640 }, { nom: "Bar karaoké sur le toit", x: 2540, z: 1620 }, { nom: "Buvette des sources chaudes", x: 1180, z: 480 }],
    stations: [{ nom: "Station de la vallée", x: 1560, z: 1240 }, { nom: "Station du port", x: 2900, z: 1850 }],
    secrets: [
      { id: "sanctuaire2", nom: "Sanctuaire caché", x: 420, z: 330 }, { id: "lanternes", nom: "Grotte aux lanternes", x: 1380, z: 400 },
      { id: "hangar", nom: "Hangar de voitures de collection", x: 1620, z: 990 }, { id: "chat", nom: "Chat porte-bonheur (collection)", x: 1860, z: 1680 },
      { id: "epave", nom: "Épave du cargo", x: 2950, z: 2300 }, { id: "bambou2", nom: "Pavillon dans les bambous", x: 1420, z: 1020 },
    ],
    monuments: [
      { ville: "tsukimori", nom: "Tour Rouge (télécommunications)", emoji: "🗼", x: 2420, z: 1540 }, { ville: "tsukimori", nom: "Grand carrefour piéton", emoji: "🚦", x: 2480, z: 1700 },
      { ville: "tsukimori", nom: "Gare centrale géante", emoji: "🚉", x: 2560, z: 1760 }, { ville: "tsukimori", nom: "Tour du Ciel", emoji: "🏙️", x: 2680, z: 1600 },
      { ville: "tsukimori", nom: "Sanctuaire urbain", emoji: "⛩️", x: 2330, z: 1600 }, { ville: "tsukimori", nom: "Grande roue du port", emoji: "🎡", x: 2850, z: 1940 },
      { ville: "tsukimori", nom: "Marché aux poissons", emoji: "🐟", x: 2760, z: 1900 }, { ville: "tsukimori", nom: "Bourse de Tsukimori", emoji: "📈", x: 2400, z: 1800 },
      { ville: "tsukimori", nom: "Joaillerie du Jade", emoji: "💎", x: 2570, z: 1560 }, { ville: "tsukimori", nom: "Perles de la baie", emoji: "💎", x: 2630, z: 1680 },
      { ville: "tsukimori", nom: "Hôpital central", emoji: "🏥", x: 2300, z: 1760 }, { ville: "tsukimori", nom: "Commissariat", emoji: "👮", x: 2370, z: 1700 }, { ville: "tsukimori", nom: "Aérogare (héliport)", emoji: "✈️", x: 1700, z: 1900 },
      { ville: "kawashiro", nom: "Château blanc", emoji: "🏯", x: 820, z: 560 }, { ville: "kawashiro", nom: "Pagode à cinq étages", emoji: "🗼", x: 940, z: 640 },
      { ville: "kawashiro", nom: "Allée des portiques vermillon", emoji: "⛩️", x: 640, z: 560 }, { ville: "kawashiro", nom: "Pavillon doré du lac", emoji: "🏮", x: 720, z: 840 },
      { ville: "kawashiro", nom: "Auberge à sources chaudes", emoji: "♨️", x: 1000, z: 760 }, { ville: "kawashiro", nom: "Pont de bois en arc", emoji: "🌉", x: 940, z: 870 },
      { ville: "kawashiro", nom: "Marché de nuit", emoji: "🏮", x: 820, z: 720 }, { ville: "kawashiro", nom: "Atelier de jade", emoji: "💎", x: 760, z: 780 },
      { ville: "kawashiro", nom: "Dispensaire", emoji: "🏥", x: 880, z: 800 }, { ville: "kawashiro", nom: "Gare de Kawashiro", emoji: "🚉", x: 980, z: 700 },
    ],
    aeroport: { id: "aeroport", nom: "Aéroport de Kazéhon", x: 1700, z: 1900, piste: { x0: 1560, z0: 1960, x1: 1820, z1: 1850 } },
  };
}

// la carte complete : le plan + les lieux de chaque ville (lib/jeux/cartes/lieux.js)
export const carte = () => peuplerCarte(carteBrute());
