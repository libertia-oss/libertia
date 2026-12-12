// La CARTE de Mesaria : désert, canyon, mesas rouges, barrage et océan. Sierra Dorada (capitale) est une métropole en damier cernée d'une
// autoroute en boucle, au bord du Pacifique ; Rio Bravo une ville de western sur une mesa, au bord d'un canyon. Inspirations réelles (noms
// inventés) : lettres géantes sur une colline, jetée avec grande roue, studios de cinéma, stade, centre commercial, saloon, forge.
import { peuplerCarte } from "./lieux.js";
import { bande, cercle, dansPoly, grille, lacets, ovale, rect } from "./generateurs.js";

export const TAILLE = { x0: 0, x1: 3400, z0: 0, z1: 2450 };
const SIERRA = { x: 820, z: 1480 };
const RIO = { x: 2720, z: 560 };
const OCEAN = [[0, 0], [170, 0], [140, 500], [190, 1000], [150, 1500], [210, 2000], [170, 2450], [0, 2450]];
const CANYON_AXE = [[2150, 0], [2230, 400], [2180, 800], [2250, 1200], [2200, 1600], [2300, 2000], [2280, 2450]];
const CANYON = bande(CANYON_AXE, 190);
const RIVIERE = bande(CANYON_AXE, 28);
const LAC = { cx: 2800, cz: 1950, rx: 380, rz: 230 };

function carteBrute() {
  const boucle = (x, z) => Math.abs(x - SIERRA.x) < 640 && Math.abs(z - SIERRA.z) < 520;
  const sd = grille({ cx: SIERRA.x, cz: SIERRA.z, angle: 0, pas: 78, rue: 14, n: 9, graineV: 51, genre: "damier", grandeRue: 3,
    dans: boucle, hauteur: (x, z, r) => (Math.hypot(x - SIERRA.x, z - SIERRA.z) < 200 ? 60 + 90 * r() : 7 + 14 * r()), forme: 0.7,
    saute: (i, j) => (i === 3 && j === 3) || (i === -4 && j === -2) || (i === 5 && j === -3) });             // stade, parc, studios
  const sierra = { id: "sierra", nom: "Sierra Dorada", capitale: true, centre: SIERRA, rayon: 720, rues: sd.rues, blocs: sd.blocs };

  const main = grille({ cx: RIO.x, cz: RIO.z, angle: 0, pas: 36, rue: 8, n: 9, graineV: 61, genre: "western", grandeRue: 5,
    dans: (x, z) => Math.abs(x - RIO.x) < 330 && Math.abs(z - RIO.z) < 150 && Math.abs(z - RIO.z) > 0 || (Math.abs(x - RIO.x) < 330 && Math.abs(z - RIO.z) < 22),
    hauteur: (x, z, r) => 4 + 3 * r(), forme: 0.75, saute: (i, j) => j === 0 && i % 3 === 0 });
  const rio = { id: "riobravo", nom: "Rio Bravo", centre: RIO, rayon: 420, rues: main.rues, blocs: main.blocs };

  const routes = [
    { id: "freeway", nom: "Freeway de Sierra Dorada", classe: "autoroute", l: 20, pts: [[225, 997], [820, 960], [1460, 1000], [1500, 1480], [1460, 1980], [820, 2000], [235, 1982]] },
    { id: "interstate", nom: "Interstate 5 (ligne droite)", classe: "autoroute", l: 18, pts: [[1500, 1480], [1850, 1400], [2200, 1320]] },
    { id: "pont-canyon", nom: "Pont du canyon", classe: "pont", l: 18, pts: [[2100, 1310], [2200, 1320], [2340, 1300]] },
    { id: "route-rio", nom: "Route de Rio Bravo", classe: "nationale", l: 14, pts: [[2340, 1300], [2500, 1000], [2600, 760], [2680, 600]] },
    { id: "route-barrage", nom: "Route du barrage", classe: "secondaire", l: 12, pts: [[2340, 1300], [2500, 1560], [2420, 1790]] },
    { id: "route-aero", nom: "Route de l'aéroport", classe: "secondaire", l: 12, pts: [[1460, 1000], [1380, 800], [1260, 640]] },
    { id: "route-ghost", nom: "Route de la ville fantôme", classe: "piste", l: 8, pts: [[1380, 800], [1500, 700], [1580, 640]] },
    { id: "piste-dunes", nom: "Piste des dunes", classe: "piste", l: 9, pts: [[1500, 1900], [1700, 1980], [1860, 2020]] },
    { id: "route-ranch", nom: "Route du ranch de tir", classe: "secondaire", l: 9, pts: [[2500, 1000], [2750, 1080], [2900, 1130]] },
    { id: "piste-mine", nom: "Piste de la mine", classe: "piste", l: 7, pts: [[1580, 640], [1750, 450], [1900, 320]] },
    { id: "route-rodeo", nom: "Avenue du rodéo", classe: "secondaire", l: 12, pts: [[2900, 560], [3000, 560], [3090, 540]] },
    { id: "route-plage", nom: "Pacific Coast Road", classe: "nationale", l: 14, pts: [[225, 997], [210, 700], [210, 400]] },
    { id: "pont-rio", nom: "Pont suspendu de Rio Bravo", classe: "pont", l: 12, pts: [[2400, 580], [2230, 600], [2060, 640]] },
  ];
  return {
    id: "mesaria", nom: "Mesaria", taille: TAILLE, fond: "#D8B48A", ton: "aride",
    mer: [OCEAN], eaux: [ovale(LAC.cx, LAC.cz, LAC.rx, LAC.rz), RIVIERE], glace: [],
    reliefs: [
      { type: "canyon", nom: "Grand Canyon de Rio Bravo", poly: CANYON },
      { type: "mesa", nom: "Mesas de la Vallée Rouge", poly: [[2950, 1250], [3400, 1200], [3400, 1700], [3050, 1650]] },
      { type: "mesa", nom: "Mesa de Rio Bravo", poly: [[2380, 360], [3150, 330], [3200, 720], [2420, 760]] },
      { type: "montagne", nom: "Monts Sierra", poly: [[400, 0], [1100, 0], [900, 330], [450, 420]] },
    ],
    enclos: [],
    villes: [sierra, rio], routes,
    zones: [
      { id: "cactus", nom: "Forêt de cactus", type: "foret", poly: [[1100, 1150], [1800, 1050], [1900, 1250], [1500, 1350], [1150, 1320]] },
      { id: "dunes", nom: "Dunes de l'Aurore", type: "dunes", poly: [[1450, 1750], [2050, 1700], [2100, 2200], [1500, 2250]] },
      { id: "plage", nom: "Plage de Sierra (jetée)", type: "plage", poly: [[170, 1300], [330, 1300], [330, 1700], [150, 1700]] },
      { id: "ghost", nom: "Ville fantôme de Cuivre-Sec", type: "colline", poly: [[1400, 520], [1800, 480], [1830, 760], [1480, 800]] },
      { id: "lac", nom: "Lac du barrage", type: "peche", poly: ovale(LAC.cx, LAC.cz, LAC.rx + 80, LAC.rz + 80) },
      { id: "ranch", nom: "Ranchs de la vallée", type: "savane", poly: [[2700, 900], [3200, 880], [3250, 1180], [2750, 1200]] },
    ],
    circuits: [
      { id: "quad", nom: "Circuit de quad dans les dunes", poly: ovale(1780, 1980, 200, 110, -10), type: "sable" },
      { id: "rodeo", nom: "Arène du rodéo et courses", poly: ovale(3090, 540, 120, 70, 0), type: "terre" },
      { id: "speedway", nom: "Speedway de Sierra (moto)", poly: ovale(500, 700, 160, 90, 20), type: "asphalte" },
    ],
    activites: [
      { id: "quad", nom: "Circuit de quad dans les dunes", emoji: "🏁", x: 1780, z: 1980 },
      { id: "rodeo", nom: "Rodéo et paris", emoji: "🏇", x: 3090, z: 540 },
      { id: "cheval", nom: "Ranchs (chevaux à louer)", emoji: "🐎", x: 2950, z: 1030 },
      { id: "tir", nom: "Hangar de tir du ranch", emoji: "🎯", x: 2900, z: 1130 },
      { id: "tir-arc", nom: "Tir à l'arc du canyon", emoji: "🏹", x: 2380, z: 860 },
      { id: "speedway", nom: "Speedway (moto)", emoji: "🏍️", x: 500, z: 700 },
      { id: "peche-barrage", nom: "Pêche au lac du barrage", emoji: "🎣", x: 2800, z: 1800 },
      { id: "peche-pier", nom: "Pêche sur la jetée", emoji: "🎣", x: 190, z: 1500 },
      { id: "surf", nom: "Surf et jetée (grande roue)", emoji: "🏄", x: 200, z: 1500 },
      { id: "plongee", nom: "Plongée sur l'épave du galion", emoji: "🤿", x: 200, z: 1620 },
      { id: "jetski", nom: "Jet-ski du lac", emoji: "🚤", x: 2800, z: 2000 },
      { id: "parachute", nom: "Saut en parachute", emoji: "🪂", x: 1260, z: 640 },
      { id: "rafting", nom: "Rafting du canyon", emoji: "🛶", x: 2230, z: 900 },
      { id: "escalade", nom: "Escalade des mesas", emoji: "🧗", x: 3150, z: 1450 },
      { id: "elastique", nom: "Saut à l'élastique du pont", emoji: "🪢", x: 2200, z: 1320 },
      { id: "golf", nom: "Golf et country club", emoji: "⛳", x: 1000, z: 900 },
      { id: "studios", nom: "Studios de cinéma (visite)", emoji: "🎬", x: 760, z: 1380 },
      { id: "stade", nom: "Stade des Sierra (matchs)", emoji: "🏟️", x: 1060, z: 1700 },
      { id: "mine", nom: "Mine abandonnée (visite)", emoji: "⛏️", x: 1900, z: 320 },
      { id: "casino", nom: "Casino du désert", emoji: "🎰", x: 900, z: 1560 },
    ],
    bars: [{ nom: "Diner de routier", x: 1860, z: 1400 }, { nom: "Saloon de Rio Bravo", x: 2720, z: 570 }, { nom: "Bar à motards", x: 1520, z: 1010 }, { nom: "Food-truck du lac", x: 2380, z: 1800 }, { nom: "Beach bar de la jetée", x: 250, z: 1520 }, { nom: "Cantina de la mine", x: 1700, z: 500 }],
    stations: [{ nom: "Station Route 5", x: 1700, z: 1410 }, { nom: "Station du canyon", x: 2380, z: 1250 }, { nom: "Station de Rio", x: 2600, z: 800 }],
    secrets: [
      { id: "mine2", nom: "Filon d'or de la mine", x: 1920, z: 300 }, { id: "ghost2", nom: "Coffre de la ville fantôme", x: 1650, z: 620 },
      { id: "chariot", nom: "Chariot oublié", x: 1250, z: 1900 }, { id: "ovni", nom: "Soucoupe dans le désert", x: 920, z: 480 },
      { id: "canyon2", nom: "Coffre du canyon", x: 2240, z: 1000 }, { id: "mesa2", nom: "Sommet de la mesa (peintures rupestres)", x: 3250, z: 1450 },
    ],
    monuments: [
      { ville: "sierra", nom: "Tour Downtown", emoji: "🏙️", x: 820, z: 1480 }, { ville: "sierra", nom: "Stade des Sierra", emoji: "🏟️", x: 1060, z: 1700 },
      { ville: "sierra", nom: "Centre commercial géant", emoji: "🛍️", x: 640, z: 1620 }, { ville: "sierra", nom: "Jetée et grande roue", emoji: "🎡", x: 200, z: 1500 },
      { ville: "sierra", nom: "Studios de cinéma", emoji: "🎬", x: 760, z: 1380 }, { ville: "sierra", nom: "Lettres géantes de la colline", emoji: "🔠", x: 700, z: 520 },
      { ville: "sierra", nom: "Palais de justice", emoji: "⚖️", x: 880, z: 1420 }, { ville: "sierra", nom: "Bibliothèque municipale", emoji: "📚", x: 760, z: 1560 },
      { ville: "sierra", nom: "Bourse de Sierra", emoji: "📈", x: 840, z: 1450 }, { ville: "sierra", nom: "Joaillerie Diamant d'Or", emoji: "💎", x: 900, z: 1500 },
      { ville: "sierra", nom: "Galerie d'argent du désert", emoji: "💎", x: 700, z: 1460 }, { ville: "sierra", nom: "Hôpital Mesa", emoji: "🏥", x: 960, z: 1560 },
      { ville: "sierra", nom: "Commissariat", emoji: "👮", x: 780, z: 1540 }, { ville: "sierra", nom: "Aérogare de Sierra", emoji: "✈️", x: 1260, z: 640 },
      { ville: "riobravo", nom: "Saloon", emoji: "🍻", x: 2720, z: 570 }, { ville: "riobravo", nom: "Banque de l'Ouest", emoji: "🏦", x: 2680, z: 560 },
      { ville: "riobravo", nom: "Bureau du shérif", emoji: "⭐", x: 2760, z: 560 }, { ville: "riobravo", nom: "Gare de l'Ouest", emoji: "🚂", x: 2900, z: 640 },
      { ville: "riobravo", nom: "Mission (chapelle)", emoji: "⛪", x: 2600, z: 620 }, { ville: "riobravo", nom: "Forge", emoji: "⚒️", x: 2640, z: 520 },
      { ville: "riobravo", nom: "Château d'eau", emoji: "🛢️", x: 2820, z: 500 }, { ville: "riobravo", nom: "Bijouterie du Far West", emoji: "💎", x: 2740, z: 610 },
      { ville: "riobravo", nom: "Dispensaire", emoji: "🏥", x: 2800, z: 620 },
    ],
    aeroport: { id: "aeroport", nom: "Aéroport de Mesaria", x: 1260, z: 640, piste: { x0: 1140, z0: 600, x1: 1380, z1: 690 } },
  };
}

// la carte complete : le plan + les lieux de chaque ville (lib/jeux/cartes/lieux.js)
export const carte = () => peuplerCarte(carteBrute());
