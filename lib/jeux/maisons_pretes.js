// Les maisons toutes pretes qu'on peut ACHETER sur une parcelle libre (a la place de la construire bloc par bloc, facon
// Minecraft). Chaque modele est une liste de blocs du catalogue (voir vie.js : BLOCS, MEUBLES), meublee et terminee.
// Coordonnees dans la parcelle : x et z de 0 a 11, y de 0 a 13 ; la facade et la porte sont au SUD (z grand), face au
// panneau du proprietaire. Retourne [[x, y, z, type], ...].
const BRIQUE = 2; const BETON = 5; const VERRE = 6; const TOLE = 7; const CARREAU = 8; const WAX_O = 9; const WAX_B = 10;
const BOIS = 4; const LAMPE = 15; const HERBE = 16; const MARBRE = 17; const OR = 18; const NOIR = 14; const JAUNE = 12;
const NATTE = 40; const LIT = 41; const DOUCHE = 42; const FRIGO = 43; const TELE = 44; const CANAPE = 45; const BUREAU = 46;
const EAU = 19; const PLANTE = 47; const CLIM = 48; const SONO = 49; const CUISINIERE = 50;

function atelier() {
  const b = new Map();
  const genre = new Map();                                 // case -> { g: "m" (mur) | "d" (dalle de toit ou d'etage), t } : pour le rendu architectural
  const poser = (x, y, z, t) => { if (x >= 0 && x < 12 && z >= 0 && z < 12 && y >= 0 && y < 14) { b.set(`${x},${y},${z}`, t); if (genre.get(`${x},${y},${z}`)?.t !== t) genre.delete(`${x},${y},${z}`); } };
  const effacer = (x, y, z) => { b.delete(`${x},${y},${z}`); genre.delete(`${x},${y},${z}`); };
  const marquer = (x, y, z, g, t) => { poser(x, y, z, t); genre.set(`${x},${y},${z}`, { g, t }); };
  // les quatre murs d'un rectangle, de y0 a y1 (inclus), un materiau (ou une fonction (x, y, z) -> materiau)
  const murs = (x0, x1, z0, z1, y0, y1, t) => {
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      if (!(x === x0 || x === x1 || z === z0 || z === z1)) continue;
      for (let y = y0; y <= y1; y++) marquer(x, y, z, "m", typeof t === "function" ? t(x, y, z) : t);
    }
  };
  // une dalle de toit ou d'etage (dessinee fine par maison-archi.js) ; un linteau de mur
  const toit = (x0, x1, z0, z1, y, t) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) marquer(x, y, z, "d", t); };
  const linteau = (x, y, z, t) => marquer(x, y, z, "m", t);
  const dalle = (x0, x1, z0, z1, y, t) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) poser(x, y, z, t); };
  // une cloison droite entre deux pieces (de y0 a y1) avec une porte (cases sans bloc, un linteau au-dessus) : x0=x1 ou z0=z1
  const cloison = (x0, z0, x1, z1, y0, y1, t, portes = []) => {
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const porte = portes.some(([px, pz]) => px === x && pz === z);
      for (let y = y0; y <= y1; y++) if (!(porte && y < y1)) marquer(x, y, z, "m", t);
    }
  };
  const resultat = () => {
    const r = [...b].map(([k, t]) => [...k.split(",").map(Number), t]);
    r.plan = { murs: new Set([...genre].filter(([, v]) => v.g === "m").map(([k]) => k)), dalles: new Set([...genre].filter(([, v]) => v.g === "d").map(([k]) => k)) };
    return r;
  };
  return { poser, effacer, murs, dalle, toit, linteau, cloison, resultat };
}

// 1. La case : une petite maison de brique, toit de tole, une pièce, une natte, une plante
function case_() {
  const a = atelier();
  a.murs(3, 8, 4, 8, 0, 2, (x, y) => (y === 2 ? WAX_O : BRIQUE));
  a.toit(3, 8, 4, 8, 3, TOLE);
  for (let y = 0; y <= 1; y++) a.effacer(5, y, 8);                       // la porte
  a.linteau(5, 2, 8, BOIS);
  for (const [x, z] of [[3, 6], [8, 6]]) a.poser(x, 1, z, VERRE);        // deux fenetres sur les cotes
  a.poser(7, 1, 8, VERRE); a.poser(4, 1, 8, VERRE);
  a.cloison(6, 5, 6, 6, 0, 2, BRIQUE);                                    // la petite salle d'eau (x = 7), fermee par une cloison ; on y entre par le sud
  a.poser(7, 0, 5, DOUCHE); a.poser(7, 2, 6, LAMPE);
  a.poser(4, 0, 5, NATTE); a.poser(4, 0, 7, FRIGO); a.poser(6, 0, 7, CUISINIERE); a.poser(5, 0, 5, PLANTE); a.poser(5, 2, 6, LAMPE);
  for (const x of [4, 5, 6]) a.poser(x, 0, 9, HERBE);
  a.poser(3, 0, 9, PLANTE);
  return a.resultat();
}

// 2. La maison Palmier : beton blanc, toit-terrasse en bois, un salon, une chambre, une douche, une cuisine
function palmier() {
  const a = atelier();
  a.murs(2, 9, 3, 8, 0, 3, (x, y, z) => (z === 8 && y === 3 ? WAX_B : BETON));
  a.toit(2, 9, 3, 8, 4, BOIS);
  a.murs(2, 9, 3, 8, 5, 5, BETON);                                        // l'acrotere du toit
  for (let y = 0; y <= 2; y++) { a.effacer(5, y, 8); a.effacer(6, y, 8); }            // la porte
  for (const x of [3, 4, 7, 8]) for (const y of [1, 2]) a.poser(x, y, 8, VERRE);     // baies sur la facade
  for (const z of [5, 6]) { a.poser(2, 1, z, VERRE); a.poser(9, 1, z, VERRE); }
  // la cloison entre la chambre (ouest) et le salon, une porte interieure
  a.cloison(5, 4, 5, 7, 0, 2, BETON, [[5, 6]]);
  a.cloison(3, 6, 4, 6, 0, 2, BETON, [[4, 6]]);                                        // la salle d'eau (douche) a l'ouest, avec sa porte
  a.poser(3, 0, 4, LIT); a.poser(4, 0, 4, PLANTE); a.poser(3, 0, 7, DOUCHE);
  a.poser(7, 0, 4, CANAPE); a.poser(8, 0, 4, CANAPE); a.poser(8, 0, 7, FRIGO); a.poser(8, 0, 6, CUISINIERE); a.poser(7, 0, 7, TELE); a.poser(6, 0, 4, SONO);
  a.poser(4, 3, 5, LAMPE); a.poser(7, 3, 5, LAMPE);
  a.poser(3, 5, 6, PLANTE); a.poser(8, 5, 6, CANAPE);                                  // le toit-terrasse
  for (const x of [2, 7, 8, 9]) a.poser(x, 0, 10, HERBE);
  for (const [x, z] of [[3, 10], [4, 10], [3, 11], [4, 11]]) a.poser(x, 0, z, EAU);              // la piscine du jardin : on y nage
  a.poser(1, 0, 9, PLANTE); a.poser(10, 0, 9, PLANTE);
  // l'escalier du toit-terrasse, le long du mur est : de 1 a 4 blocs, puis on entre sur le toit (l'acrotere est ouvert)
  for (let k = 0; k < 4; k++) for (let y = 0; y <= k; y++) a.poser(10, y, 7 - k, BOIS);
  a.effacer(9, 5, 4);
  return a.resultat();
}

// 3. Le duplex Lagune : deux etages, facade vitree, terrasse a garde-corps de verre, meubles partout
function duplex() {
  const a = atelier();
  a.murs(2, 9, 2, 8, 0, 3, (x, y, z) => (z === 8 && y >= 1 && y <= 2 && x !== 5 && x !== 6 ? VERRE : (x === 2 || x === 9) && y === 3 ? WAX_B : BETON));
  for (let y = 0; y <= 2; y++) { a.effacer(5, y, 8); a.effacer(6, y, 8); }
  a.toit(2, 9, 2, 10, 4, CARREAU);                                                    // le plancher de l'etage et la terrasse
  a.murs(2, 9, 2, 8, 5, 7, (x, y, z) => (z === 8 && y <= 6 && x >= 4 && x <= 7 ? VERRE : (y === 7 ? WAX_B : BETON)));
  for (let y = 5; y <= 6; y++) { a.effacer(5, y, 8); a.effacer(6, y, 8); }
  a.toit(2, 9, 2, 8, 8, TOLE);
  for (let x = 2; x <= 9; x++) { a.poser(x, 5, 10, VERRE); a.poser(x, 6, 10, VERRE); }  // garde-corps de la terrasse
  for (const x of [2, 9]) for (const z of [9, 10]) { a.poser(x, 5, z, VERRE); a.poser(x, 6, z, VERRE); }
  // l'escalier a sauter, le long du mur est (de 1 a 4 blocs)
  for (let k = 0; k <= 3; k++) for (let y = 0; y <= k; y++) a.poser(10, y, 8 - k, y === k ? BETON : NOIR);
  a.effacer(10, 4, 5);
  a.cloison(5, 3, 5, 7, 0, 2, BETON, [[5, 5]]);                                         // chambre (ouest) / salon-cuisine (est)
  a.cloison(2, 6, 4, 6, 0, 2, BETON, [[4, 6]]);                                         // la salle d'eau, a part
  a.cloison(5, 3, 5, 7, 5, 6, BETON, [[5, 5]]);                                         // la meme separation a l'etage
  a.poser(3, 0, 3, LIT); a.poser(3, 0, 7, DOUCHE); a.poser(8, 0, 3, FRIGO); a.poser(7, 0, 3, CUISINIERE); a.poser(8, 0, 7, CANAPE); a.poser(7, 0, 7, CANAPE); a.poser(6, 0, 3, TELE); a.poser(4, 0, 3, PLANTE);
  a.poser(3, 5, 3, LIT); a.poser(4, 5, 3, LIT); a.poser(8, 5, 3, BUREAU); a.poser(8, 5, 7, CLIM); a.poser(3, 5, 7, SONO); a.poser(6, 5, 3, TELE); a.poser(7, 5, 6, CANAPE);
  a.poser(5, 3, 5, LAMPE); a.poser(6, 3, 5, LAMPE); a.poser(5, 7, 5, LAMPE); a.poser(3, 5, 10, PLANTE); a.poser(8, 5, 10, PLANTE);
  for (const x of [1, 10]) a.poser(x, 0, 10, PLANTE);
  for (let x = 3; x <= 8; x++) { a.poser(x, 0, 11, EAU); a.poser(x, 0, 10, CARREAU); }               // la piscine en longueur (on y nage), sa margelle devant
  return a.resultat();
}

// 3 bis. La villa Oasis : un seul niveau en trois pieces (chambre, salon, cuisine + salle d'eau), grande piscine et margelle
function oasis() {
  const a = atelier();
  a.murs(1, 10, 1, 6, 0, 3, (x, y) => (y === 3 ? WAX_B : BETON));
  a.toit(1, 10, 1, 6, 4, BOIS);
  a.murs(1, 10, 1, 6, 5, 5, BETON);                                                                  // l'acrotere
  for (let y = 0; y <= 2; y++) { a.effacer(5, y, 6); a.effacer(6, y, 6); }                           // la porte d'entree
  for (const x of [2, 3, 8, 9]) for (const y of [1, 2]) a.poser(x, y, 6, VERRE);                      // baies sur la facade
  for (const z of [3, 4]) { a.poser(1, 1, z, VERRE); a.poser(10, 1, z, VERRE); }
  a.cloison(4, 2, 4, 5, 0, 3, BETON, [[4, 4]]);                                                     // la chambre a l'ouest
  a.cloison(7, 2, 7, 5, 0, 3, BETON, [[7, 4]]);                                                     // la cuisine a l'est
  a.cloison(8, 3, 9, 3, 0, 3, BETON, [[9, 3]]);                                                     // sa salle d'eau, au fond
  a.poser(2, 0, 2, LIT); a.poser(3, 0, 2, LIT); a.poser(2, 0, 5, PLANTE); a.poser(3, 0, 5, BUREAU); a.poser(3, 3, 3, LAMPE);
  a.poser(5, 0, 2, TELE); a.poser(6, 0, 2, SONO); a.poser(5, 0, 4, CANAPE); a.poser(6, 0, 4, CANAPE); a.poser(5, 0, 5, CLIM); a.poser(5, 3, 3, LAMPE); a.poser(6, 3, 3, LAMPE);
  a.poser(8, 0, 2, DOUCHE); a.poser(8, 0, 5, CUISINIERE); a.poser(9, 0, 5, FRIGO); a.poser(8, 3, 4, LAMPE);
  a.poser(1, 5, 6, PLANTE); a.poser(10, 5, 1, CANAPE);
  // le jardin : margelle de carreaux, grande piscine (on y nage), palmiers
  a.dalle(2, 9, 8, 11, 0, CARREAU);
  for (let x = 3; x <= 8; x++) for (let z = 9; z <= 10; z++) a.poser(x, 0, z, EAU);
  for (const [x, z] of [[1, 8], [10, 8], [1, 11], [10, 11]]) a.poser(x, 0, z, PLANTE);
  a.poser(5, 1, 11, LAMPE); a.poser(6, 1, 11, LAMPE);
  return a.resultat();
}

// 4. La villa Prestige : marbre, verre, colonnes dorees, deux niveaux et un toit-terrasse
function prestige() {
  const a = atelier();
  a.murs(1, 10, 2, 9, 0, 3, (x, y, z) => (z === 9 ? (y === 3 ? MARBRE : x === 4 || x === 7 ? OR : VERRE) : y === 3 ? MARBRE : (z === 2 ? BETON : BOIS)));
  for (let y = 0; y <= 2; y++) { a.effacer(5, y, 9); a.effacer(6, y, 9); }
  a.linteau(5, 3, 9, OR); a.linteau(6, 3, 9, OR);
  a.toit(1, 10, 2, 11, 4, MARBRE);
  a.murs(2, 9, 3, 8, 5, 8, (x, y, z) => (y === 8 ? BOIS : z === 8 ? (x === 5 || x === 6 || x === 2 || x === 9 ? MARBRE : VERRE) : BETON));
  for (let y = 5; y <= 7; y++) { a.effacer(5, y, 8); a.effacer(6, y, 8); }
  for (let x = 1; x <= 10; x++) { a.poser(x, 5, 11, VERRE); a.poser(x, 6, 11, VERRE); }
  for (const x of [4, 7]) for (let y = 0; y <= 3; y++) a.poser(x, y, 11, OR);
  a.toit(2, 9, 3, 8, 9, MARBRE);
  a.cloison(4, 3, 4, 8, 0, 2, MARBRE, [[4, 5]]);                                        // la suite parentale (ouest) et le grand salon (est)
  a.cloison(2, 6, 3, 6, 0, 2, MARBRE, [[3, 6]]);                                        // sa salle de bain
  a.cloison(8, 3, 8, 8, 0, 2, BOIS, [[8, 5]]);                                          // la cuisine / bureau a l'est
  a.poser(3, 0, 3, LIT); a.poser(2, 0, 3, LIT); a.poser(3, 0, 8, DOUCHE); a.poser(9, 0, 3, SONO); a.poser(7, 0, 3, TELE); a.poser(6, 0, 5, CANAPE); a.poser(5, 0, 5, CANAPE);
  a.poser(9, 0, 5, FRIGO); a.poser(9, 0, 6, CUISINIERE); a.poser(9, 0, 8, BUREAU); a.poser(5, 0, 3, CLIM);
  a.poser(3, 5, 4, LIT); a.poser(4, 5, 4, LIT); a.poser(8, 5, 4, TELE); a.poser(7, 5, 6, CANAPE);
  a.poser(4, 3, 5, LAMPE); a.poser(7, 3, 5, LAMPE); a.poser(5, 8, 5, LAMPE); a.poser(5, 3, 10, LAMPE); a.poser(6, 3, 10, LAMPE);
  for (const x of [0, 2, 9]) a.poser(x, 0, 11, PLANTE);
  for (const [x, z] of [[8, 10], [9, 10], [10, 10], [8, 11], [10, 11]]) a.poser(x, 0, z, EAU);   // la piscine : on y nage
  // l'escalier de la terrasse (cote ouest), puis celui du toit de l'etage : on se promene sur les deux
  for (let k = 0; k < 4; k++) for (let y = 0; y <= k; y++) a.poser(0, y, 9 - k, MARBRE);
  for (let k = 0; k < 4; k++) for (let y = 5; y <= 5 + k; y++) a.poser(1, y, 3 + k, MARBRE);
  for (let y = 10; y <= 12; y++) a.poser(5, y, 6, y === 12 ? OR : MARBRE);
  void JAUNE;
  return a.resultat();
}

export const MAISONS_PRETES = [
  { id: "case", nom: "La Case Akwaba", emoji: "🛖", prix: 90000, resume: "Brique et wax orange, toit de tôle, une pièce avec natte et plante.", blocs: case_ },
  { id: "palmier", nom: "La Maison Palmier", emoji: "🏡", prix: 450000, resume: "Béton blanc, toit-terrasse, chambre, salon, cuisine, salle d’eau, piscine, fondations.", blocs: palmier },
  { id: "duplex", nom: "Le Duplex Lagune", emoji: "🏢", prix: 1400000, resume: "Deux étages, façade vitrée, terrasse, escalier, clim, sono, tous les meubles.", blocs: duplex },
  { id: "oasis", nom: "La Villa Oasis", emoji: "🌴", prix: 2200000, resume: "Trois pièces séparées (chambre, salon, cuisine et salle d’eau), grande piscine à margelle, fondations.", blocs: oasis },
  { id: "prestige", nom: "La Villa Prestige", emoji: "🏛️", prix: 3500000, resume: "Marbre, colonnes dorées, baies vitrées, étage, terrasse, toit-terrasse, statue dorée.", blocs: prestige },
];
// le plan d'une maison toute prete : { murs, dalles } (ensembles de cases "x,y,z"), pour le rendu architectural
export const planMaison = (id) => { const m = maisonPrete(id); return m ? m.blocs().plan : null; };
export const maisonPrete = (id) => MAISONS_PRETES.find((m) => m.id === id) || null;
