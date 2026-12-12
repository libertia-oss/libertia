// La CARTE de Norvalie : fjords, lacs gelés, forêts de pins et montagnes. Skellvik (capitale) est une ville de fjord à deux rives (pont
// suspendu + tunnel), Hochmark une station de montagne en cuvette. Inspirations réelles (noms inventés) : un opéra aux toits en pente sur
// l'eau, une église en bois debout, un quai de maisons colorées, un fort, un tremplin de saut à ski, un téléphérique.
// Donnees pures : `carte()` renvoie le meme format pour tous les pays (voir cartes/akwabie.js et outils/carte-monde.mjs).
import { peuplerCarte } from "./lieux.js";
import { bande, cercle, dansPoly, grille, lacets, ovale, rect, terrasses } from "./generateurs.js";

export const TAILLE = { x0: 0, x1: 3400, z0: 0, z1: 2450 };
const FJORD_AXE = [[0, 1500], [300, 1560], [600, 1650], [900, 1720], [1150, 1900], [1300, 2200], [1330, 2450]];
const FJORD = bande(FJORD_AXE, (i) => (i < 3 ? 250 : 230));
const SKELLVIK = { x: 640, z: 1650 };
const HOCHMARK = { x: 2620, z: 640 };
const LAC = { cx: 1750, cz: 1700, rx: 340, rz: 210 };
const cote = (x, z) => z - (1650 + 0.27 * (x - 600));                          // < 0 : rive nord du fjord

function carteBrute() {
  const dedans = (c, R) => (x, z) => Math.hypot(x - c.x, z - c.z) < R && !dansPoly(x, z, FJORD);
  const nord = grille({ cx: SKELLVIK.x, cz: SKELLVIK.z - 150, angle: -16, pas: 42, rue: 8, n: 12, graineV: 11, genre: "bois", grandeRue: 4,
    dans: (x, z) => dedans(SKELLVIK, 440)(x, z) && cote(x, z) < -30, hauteur: (x, z, r) => 6 + 6 * r() + Math.max(0, 14 - Math.hypot(x - SKELLVIK.x, z - SKELLVIK.z) / 30) });
  const sud = grille({ cx: SKELLVIK.x + 40, cz: SKELLVIK.z + 190, angle: 28, pas: 46, rue: 9, n: 12, graineV: 12, genre: "brique", grandeRue: 4,
    dans: (x, z) => dedans(SKELLVIK, 420)(x, z) && cote(x, z) > 30, hauteur: (x, z, r) => 5 + 8 * r() });
  const pentes = terrasses({ cx: SKELLVIK.x - 50, cz: SKELLVIK.z - 520, angle: -8, largeur: 700, rangs: 9, esp: 34, taille: 15, graineV: 13, genres: ["bois", "rouge", "jaune", "bleu"],
    dans: (x, z) => Math.hypot(x - SKELLVIK.x, z - (SKELLVIK.z - 420)) < 360 && cote(x, z) < -60 && z < SKELLVIK.z - 330, hauteur: (x, z, r) => 5 + 3 * r() });
  const skellvik = { id: "skellvik", nom: "Skellvik", capitale: true, centre: SKELLVIK, rayon: 560, rues: [...nord.rues, ...sud.rues, ...pentes.rues], blocs: [...nord.blocs, ...sud.blocs, ...pentes.blocs] };

  const cuvette = grille({ cx: HOCHMARK.x, cz: HOCHMARK.z, angle: 12, pas: 38, rue: 8, n: 8, graineV: 21, genre: "chalet", grandeRue: 3,
    dans: (x, z) => Math.hypot(x - HOCHMARK.x, (z - HOCHMARK.z) * 1.15) < 250, hauteur: (x, z, r) => 6 + 5 * r() + (Math.hypot(x - HOCHMARK.x, z - HOCHMARK.z) < 70 ? 6 : 0),
    saute: (i, j) => (i === 0 && j === 0) || (i === 1 && j === 0) });                          // la place du village et la patinoire
  const hochmark = { id: "hochmark", nom: "Hochmark", centre: HOCHMARK, rayon: 300, rues: cuvette.rues, blocs: cuvette.blocs };

  const col = lacets([1330, 1560], [2380, 760], 6, 70);
  const routes = [
    { id: "route-fjord", nom: "Route du Fjord", classe: "nationale", l: 14, pts: [[900, 1500], [1100, 1490], [1330, 1560]] },
    { id: "route-col", nom: "Route du Col (lacets)", classe: "nationale", l: 12, pts: col },
    { id: "route-hochmark", nom: "Rampe de Hochmark", classe: "nationale", l: 13, pts: [[2380, 760], [2470, 700]] },
    { id: "pont-suspendu", nom: "Pont suspendu de Skellvik", classe: "pont", l: 15, pts: [[560, 1545], [600, 1650], [650, 1790]] },
    { id: "tunnel", nom: "Tunnel du Fjord", classe: "tunnel", l: 12, pts: [[840, 1520], [900, 1640], [960, 1860]] },
    { id: "piste-lac", nom: "Piste du lac gelé", classe: "piste", l: 9, pts: [[1330, 1560], [1480, 1650], [1560, 1700]] },
    { id: "piste-foret", nom: "Piste de la forêt", classe: "piste", l: 7, pts: [[1100, 1490], [1090, 1200], [1150, 900], [1200, 650]] },
    { id: "route-bunker", nom: "Route du bunker", classe: "secondaire", l: 8, pts: [[1930, 1040], [1990, 820], [1960, 580]] },
    { id: "route-observatoire", nom: "Route de l'observatoire", classe: "secondaire", l: 8, pts: [[2380, 760], [2250, 560], [2120, 380]] },
    { id: "route-biathlon", nom: "Piste du biathlon", classe: "piste", l: 7, pts: [[2470, 560], [2330, 450], [2240, 440]] },
    { id: "route-traineau", nom: "Piste des chiens de traîneau", classe: "piste", l: 7, pts: [[2300, 900], [2400, 1050], [2290, 1180]] },
    { id: "route-aeroport", nom: "Route de l'aéroport", classe: "secondaire", l: 12, pts: [[1100, 1490], [1020, 1370], [970, 1270]] },
  ];
  return {
    id: "norvalie", nom: "Norvalie", taille: TAILLE, fond: "#E6EEF2", ton: "neige",
    mer: [], eaux: [FJORD, ovale(LAC.cx, LAC.cz, LAC.rx, LAC.rz)], glace: [ovale(LAC.cx, LAC.cz, LAC.rx, LAC.rz)],
    reliefs: [
      { type: "montagne", nom: "Massif de Hochmark", poly: [[2900, 120], [3400, 100], [3400, 1250], [3050, 1100], [2900, 700]] },
      { type: "montagne", nom: "Crêtes du Nord", poly: [[1700, 0], [2300, 0], [2200, 260], [1850, 300]] },
      { type: "montagne", nom: "Monts du Sud", poly: [[1900, 2250], [3400, 2150], [3400, 2450], [1700, 2450]] },
    ],
    enclos: [],
    villes: [skellvik, hochmark], routes,
    zones: [
      { id: "foret", nom: "Forêt de pins de Ouldal", type: "foret", poly: [[880, 480], [1330, 430], [1520, 760], [1390, 1180], [1110, 1250], [900, 1000]] },
      { id: "pistes", nom: "Domaine skiable de Hochmark", type: "neige", poly: [[2650, 260], [2900, 300], [2850, 560], [2700, 620]] },
      { id: "toundra", nom: "Toundra du col", type: "colline", poly: [[1550, 800], [2150, 760], [2300, 1250], [1750, 1380], [1500, 1150]] },
      { id: "banquise", nom: "Baie gelée de Frostvik", type: "peche", poly: [[2200, 1850], [2750, 1800], [2900, 2050], [2300, 2150]] },
    ],
    circuits: [
      { id: "moto", nom: "Circuit de moto sur glace (lac gelé)", poly: ovale(LAC.cx, LAC.cz, 230, 120, -8), type: "glace" },
      { id: "biathlon", nom: "Stade de biathlon", poly: ovale(2230, 440, 110, 60, 15), type: "neige" },
      { id: "luge", nom: "Piste de luge", poly: lacets([2820, 330], [2740, 600], 4, 40), ligne: true, type: "neige" },
    ],
    activites: [
      { id: "moto", nom: "Circuit de moto sur glace", emoji: "🏍️", x: 1750, z: 1700 },
      { id: "tir", nom: "Hangar de tir du bunker", emoji: "🎯", x: 1960, z: 580 },
      { id: "tir-arc", nom: "Tir à l'arc viking du fjord", emoji: "🏹", x: 2330, z: 860 },
      { id: "biathlon", nom: "Biathlon (ski + tir)", emoji: "🎿", x: 2230, z: 440 },
      { id: "ski", nom: "Pistes de ski", emoji: "⛷️", x: 2780, z: 420 },
      { id: "luge", nom: "Piste de luge", emoji: "🛷", x: 2790, z: 470 },
      { id: "saut", nom: "Tremplin de saut à ski", emoji: "🏔️", x: 2700, z: 330 },
      { id: "telepherique", nom: "Téléphérique du Pic", emoji: "🚡", x: 2640, z: 700 },
      { id: "patinoire", nom: "Patinoire olympique", emoji: "⛸️", x: 2620, z: 640 },
      { id: "peche-glace", nom: "Pêche sur glace", emoji: "🎣", x: 1620, z: 1560 },
      { id: "peche-fjord", nom: "Pêche au fjord (saumon)", emoji: "🎣", x: 1010, z: 1560 },
      { id: "chiens", nom: "Chiens de traîneau", emoji: "🐕", x: 2300, z: 900 },
      { id: "ecuries", nom: "Ranch des chevaux nordiques", emoji: "🐎", x: 1200, z: 1100 },
      { id: "motoneige", nom: "Motoneiges (location)", emoji: "🛷", x: 1500, z: 1450 },
      { id: "sauna", nom: "Sauna du lac et bain gelé", emoji: "🧖", x: 1470, z: 1880 },
      { id: "aurore", nom: "Observatoire des aurores", emoji: "🌌", x: 2120, z: 380 },
      { id: "randonnee", nom: "Randonnée du Pic", emoji: "🥾", x: 2950, z: 700 },
      { id: "plongee-glace", nom: "Plongée sous la glace", emoji: "🤿", x: 2500, z: 1960 },
    ],
    bars: [{ nom: "Refuge du col (soupe, vin chaud)", x: 1810, z: 1050 }, { nom: "Pub du fjord", x: 900, z: 1560 }, { nom: "Cabane du lac", x: 1390, z: 1690 }, { nom: "Buvette du téléphérique", x: 2600, z: 700 }, { nom: "Auberge de la forêt", x: 1100, z: 1180 }],
    stations: [{ nom: "Station du Fjord", x: 1180, z: 1480 }, { nom: "Station du Col", x: 2060, z: 900 }],
    secrets: [
      { id: "trappeur", nom: "Cabane du trappeur", x: 1200, z: 560 }, { id: "glace", nom: "Trésor sous la glace", x: 1900, z: 1790 },
      { id: "cristaux", nom: "Grotte à cristaux", x: 2950, z: 420 }, { id: "bunker2", nom: "Cache du bunker", x: 1920, z: 620 },
      { id: "epave", nom: "Épave du drakkar", x: 1260, z: 2160 }, { id: "aurore", nom: "Cercle de pierres runiques", x: 1650, z: 900 },
    ],
    monuments: [
      { ville: "skellvik", nom: "Opéra du Fjord (toit en pente)", emoji: "🎭", x: 600, z: 1500 }, { ville: "skellvik", nom: "Église en bois debout", emoji: "⛪", x: 690, z: 1480 },
      { ville: "skellvik", nom: "Quai des maisons colorées", emoji: "🏘️", x: 520, z: 1570 }, { ville: "skellvik", nom: "Forteresse du Roi", emoji: "🏰", x: 800, z: 1860 },
      { ville: "skellvik", nom: "Musée des drakkars", emoji: "🚢", x: 500, z: 1780 }, { ville: "skellvik", nom: "Hôtel de ville en brique", emoji: "🏛️", x: 690, z: 1830 },
      { ville: "skellvik", nom: "Terminal des ferries", emoji: "⛴️", x: 450, z: 1600 }, { ville: "skellvik", nom: "Gare de Skellvik", emoji: "🚉", x: 620, z: 1860 },
      { ville: "skellvik", nom: "Joaillerie du Cristal", emoji: "💎", x: 570, z: 1500 }, { ville: "skellvik", nom: "Horlogerie Polaris", emoji: "⌚", x: 740, z: 1530 },
      { ville: "skellvik", nom: "Hôpital du Fjord", emoji: "🏥", x: 760, z: 1900 }, { ville: "skellvik", nom: "Commissariat", emoji: "👮", x: 560, z: 1850 }, { ville: "skellvik", nom: "Bourse du nord", emoji: "📈", x: 680, z: 1470 },
      { ville: "hochmark", nom: "Grand Hôtel du Pic", emoji: "🏨", x: 2680, z: 600 }, { ville: "hochmark", nom: "Église de montagne", emoji: "⛪", x: 2580, z: 610 },
      { ville: "hochmark", nom: "Joaillerie Glacier", emoji: "💎", x: 2630, z: 700 }, { ville: "hochmark", nom: "Gare du téléphérique", emoji: "🚡", x: 2640, z: 700 },
      { ville: "hochmark", nom: "Poste de secours", emoji: "🏥", x: 2560, z: 700 },
    ],
    aeroport: { id: "aeroport", nom: "Aéroport de Norvalie", x: 970, z: 1230, piste: { x0: 900, z0: 1180, x1: 1060, z1: 1280 } },
  };
}

// la carte complete : le plan + les lieux de chaque ville (lib/jeux/cartes/lieux.js)
export const carte = () => peuplerCarte(carteBrute());
