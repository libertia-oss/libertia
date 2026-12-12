// L'aeroport international, au sud de la mer : une grande dalle posee sur l'eau (piste, terminal, hangars, tour de
// controle, heliports, terminal de fret), reliee a la plage du port par une digue routiere (on y va en voiture, a pied,
// en taxi, en bateau ou en vol). Le MEME fichier sert au navigateur (dessin, missions) et au serveur (verifications,
// gains). Coordonnees LOCALES de la ville (comme lib/jeux/ville.js : x vers l'est, z vers le sud).
// Ce fichier n'importe RIEN de ville.js (ville.js l'importe : pas de cycle).
//
// Les activites (inspirees des grands jeux de monde ouvert, sans aucun nom ni marque) :
//  - les vols : billets en FCFA (vol panoramique, saut en parachute, vols vers les autres villes quand elles existent) ;
//  - le hangar : sortir ses appareils sur le tarmac ou en bout de piste, les ranger ;
//  - le parachute : sauter d'un appareil (au moins 80 m), ouvrir la voile, viser une cible ;
//  - les courses aeriennes : des anneaux dans le ciel, chrono, record ;
//  - les livraisons : colis du terminal de fret vers la ville (en voiture) ou vers les iles (par les airs) ;
//  - le casse du fret : un braquage en equipe de 2 a 4 joueurs.

// ---------------------------------------------------------------- le terrain
export const AEROPORT = { x0: 40, x1: 398, z0: 1150, z1: 1625 };
export const DIGUE = { x0: 386, x1: 398, z0: 470, z1: 1150 };
export const H_DALLE = 0.12;
// les dalles comptent comme des pontons (on y marche, on y roule, les bateaux ne les traversent pas) ; « aero » : dessinees par villa-client/aeroport.js
export const PONTONS_AEROPORT = [
  { id: "aeroport", ...AEROPORT, h: H_DALLE, aero: true, couleur: "#6B7280" },
  { id: "digue-aeroport", ...DIGUE, h: H_DALLE, aero: true, couleur: "#4B5563" },
];
export const surAeroport = (lx, lz, marge = 0) => lx > AEROPORT.x0 - marge && lx < AEROPORT.x1 + marge && lz > AEROPORT.z0 - marge && lz < AEROPORT.z1 + marge;
export const surDigue = (lx, lz) => lx > DIGUE.x0 && lx < DIGUE.x1 && lz > DIGUE.z0 && lz < DIGUE.z1;

export const PISTE = { x0: 70, x1: 100, z0: 1180, z1: 1600, nom: "Piste 18" };
export const SEUIL = { x: 85, z: 1192, rot: 0 };                       // le bout nord de la piste, cap au sud
export const TAXIWAY = { x0: 100, x1: 386, z0: 1208, z1: 1222 };
export const TERMINAL = { x0: 200, x1: 290, z0: 1162, z1: 1196, h: 9, comptoir: { x: 245, z: 1199 } };
export const HANGARS = [
  { id: "h1", nom: "Hangar 1", x0: 130, x1: 166, z0: 1290, z1: 1326 },
  { id: "h2", nom: "Hangar 2", x0: 176, x1: 212, z0: 1290, z1: 1326 },
  { id: "h3", nom: "Hangar 3", x0: 222, x1: 258, z0: 1290, z1: 1326 },
].map((h) => ({ ...h, porte: { x: (h.x0 + h.x1) / 2, z: h.z0 - 2 }, sortie: { x: (h.x0 + h.x1) / 2, z: h.z0 - 16 } }));
export const TOUR = { x: 320, z: 1300, cote: 7, h: 26, porte: { x: 320, z: 1295.5 } };
export const HELIPORTS = [{ x: 320, z: 1250 }, { x: 345, z: 1250 }, { x: 370, z: 1250 }];
export const FRET = { x0: 280, x1: 366, z0: 1390, z1: 1426, h: 8, coffre: { x: 340, z: 1387 }, guichet: { x: 300, z: 1387 } };
export const ENTREE = { x: 245, z: 1204 };                            // devant le terminal (taxi, carte)
export const LIEU_AEROPORT = { id: "aeroport", nom: "Aéroport international (vols, hangars)", ...AEROPORT, entree: ENTREE, type: "aeroport" };

// ---------------------------------------------------------------- les billets (FCFA)
export const BILLETS = {
  panoramique: { nom: "Vol panoramique", emoji: "🛫", prix: 15000, texte: "Un tour en jet au-dessus de la ville et des îles, retour à l’aéroport." },
  saut: { nom: "Saut en parachute", emoji: "🪂", prix: 25000, texte: "Le jet monte à 300 m : vous sautez quand vous voulez. Visez une cible !" },
};
export const PRIX_VOL_VILLE = 85000;                                   // un aller vers une autre ville (sans avion)
export const DUREE_VOL_S = 60;                                         // le vol panoramique (cinematique)
// le trajet du vol panoramique (local, altitude en m) : decollage sur la piste, tour des iles et de la ville, atterrissage
export const TRAJET_PANORAMIQUE = [
  { x: 85, z: 1195, y: 0.2 }, { x: 85, z: 1400, y: 0.2 }, { x: 85, z: 1560, y: 30 }, { x: 200, z: 1620, y: 90 },
  { x: 340, z: 1400, y: 160 }, { x: 330, z: 900, y: 220 }, { x: 250, z: 500, y: 260 }, { x: 150, z: 200, y: 300 },
  { x: 40, z: 500, y: 280 }, { x: 90, z: 900, y: 220 }, { x: 60, z: 1050, y: 120 }, { x: 85, z: 1120, y: 50 },
  { x: 85, z: 1200, y: 6 }, { x: 85, z: 1330, y: 0.2 }, { x: 85, z: 1420, y: 0.2 },
];

// ---------------------------------------------------------------- le parachute
export const PARA = { altMin: 80, chuteMax: 58, voileMax: 9, dureeMax: 180000, pause: 3 * 60000 };
export const CIBLES_PARA = [
  { id: "aero", nom: "Cible de l’aéroport", x: 200, z: 1500 },
  { id: "plage", nom: "Plage du port", x: 250, z: 466 },
  { id: "palmes", nom: "Île aux Palmiers", x: 90, z: 985 },
  { id: "late", nom: "Île Laté", x: 250, z: 815 },
];
export function gainPara(d) {
  if (d < 4) return { argent: 10000, xp: 40, texte: "🎯 En plein centre !" };
  if (d < 12) return { argent: 6000, xp: 25, texte: "🪂 Très bel atterrissage" };
  if (d < 30) return { argent: 2500, xp: 12, texte: "🪂 Posé près de la cible" };
  return { argent: 0, xp: 5, texte: "🪂 Posé loin de la cible" };
}
export function cibleProche(lx, lz) {
  let best = null;
  for (const c of CIBLES_PARA) { const d = Math.hypot(c.x - lx, c.z - lz); if (!best || d < best.d) best = { ...c, d }; }
  return best;
}

// ---------------------------------------------------------------- les courses aeriennes (anneaux)
export const RAYON_ANNEAU = 14;                                        // le rayon dessine
export const TOLERANCE_ANNEAU = 34;                                    // le serveur accepte jusqu'a cette distance (latence)
export const COURSES_AIR = {
  iles: {
    nom: "Tour des îles", emoji: "🏝️", prix: [15000, 8000, 3000],
    portes: [{ x: 200, z: 1100, y: 45 }, { x: 330, z: 980, y: 55 }, { x: 290, z: 815, y: 60 }, { x: 355, z: 660, y: 45 }, { x: 210, z: 570, y: 40 }, { x: 80, z: 700, y: 45 }, { x: 90, z: 940, y: 35 }, { x: 150, z: 1110, y: 40 }],
  },
  ville: {
    nom: "Traversée de la ville", emoji: "🏙️", prix: [22000, 12000, 4000],
    portes: [{ x: 230, z: 1100, y: 60 }, { x: 370, z: 800, y: 70 }, { x: 350, z: 420, y: 80 }, { x: 210, z: 190, y: 90 }, { x: 60, z: 300, y: 75 }, { x: 120, z: 520, y: 50 }, { x: 110, z: 820, y: 45 }, { x: 160, z: 1120, y: 40 }],
  },
};
export function longueurCourse(id) {
  const P = COURSES_AIR[id]?.portes || [];
  let L = 0;
  for (let i = 1; i < P.length; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z, P[i].y - P[i - 1].y);
  return L;
}
// le temps de reference (s) : a 70 % de la vitesse maximale de l'appareil ; medaille or / argent / bronze
export function medaille(id, type, secondes) {
  const vmax = type === "jet" ? 85 : 38;
  const ref = longueurCourse(id) / (vmax * 0.7);
  return secondes <= ref ? 0 : secondes <= ref * 1.35 ? 1 : secondes <= ref * 2 ? 2 : 3;
}
export const PAUSE_COURSE_AIR = 2 * 60000;

// ---------------------------------------------------------------- les livraisons
// par la route : vers un lieu de la ville (identifiant de lib/jeux/ville.js) ; par les airs : vers les iles
export const LIVRAISONS_ROUTE = ["marche", "supermarche", "electro", "galerie", "chu", "gare", "station", "culture", "palais-sports", "esatic", "marina", "commissariat", "animalerie", "garage"];
export const LIVRAISONS_AIR = [
  { id: "ile-palmes", nom: "Île aux Palmiers", x: 90, z: 975 },
  { id: "ile-late", nom: "Île Laté (la piste de danse)", x: 250, z: 830 },
  { id: "phare", nom: "Rocher du phare", x: 355, z: 640 },
  { id: "toit-esatic", nom: "Esplanade de l’Institut Horizon", x: 366, z: 250 },
];
export const COLIS = ["pièces de moteur", "médicaments", "matériel informatique", "fleurs fraîches", "colis express", "caisse de fruits", "instruments de musique", "documents scellés"];
export const LIVRAISON = { vitesseRoute: 7, vitesseMax: 60, rayon: 10, pause: 20000, parMetre: 6, base: 1500, bonusAir: 1.8 };
export const gainLivraison = (d, air) => Math.round((LIVRAISON.base + d * LIVRAISON.parMetre) * (air ? LIVRAISON.bonusAir : 1) / 50) * 50;

// ---------------------------------------------------------------- le casse du fret (2 a 4 joueurs)
export const CASSE = {
  min: 2, max: 4, rayon: 14, dureeMs: 30000, recrutementMs: 3 * 60000,
  part: 30000, bonusParMembre: 0.15,                  // la part de chacun : 30 000 F, +15 % par equipier en plus
  pauseGlobale: 15 * 60000, pauseJoueur: 30 * 60000,
  planqueMs: 5 * 60000, sansPolice: 0.6,              // sans policier en ligne : 60 % de la part, a deposer a la planque a temps
};
export const partCasse = (n) => Math.round(CASSE.part * (1 + CASSE.bonusParMembre * Math.max(0, n - 1)));
export const PLANQUES = [
  { id: "phare", nom: "Rocher du phare", x: 355, z: 640, r: 14 },
  { id: "palmes", nom: "Île aux Palmiers", x: 90, z: 985, r: 24 },
];
