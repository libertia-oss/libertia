// PLAN « ryuzan » (E5) : le plan propre a Ryuzan (Kazehon, la ville de montagne). Il reprend le plan v1 (gele) pour tout ce que le reste du
// jeu suppose fixe (raccord a la carte du pays : boulevard a z = 190 et sortie est, gare, mer et port, aeroport, voyages, parcelles pN des
// joueurs) et change ce qui fait une AUTRE ville, differente de la capitale, de Sanbara ET de Fjordhavn :
//  - le trace : la Rue 6 ne monte plus jusqu'au bord nord (elle part de l'Avenue 4), l'Avenue 16 s'arrete a la Rue 18 (cul-de-sac vers
//    l'est) et l'Avenue 24 ne rejoint plus le quai (elle part de la Rue 3) ; les rues gardent leur ordre, leur nombre et leurs noms
//    (encheres-rues.js, vieville.js et appliquerNoms les lisent par rang et par nom : jamais deux voies du meme nom) ;
//  - les lieux : douze lieux changent d'ilot, dans une permutation que ni la capitale, ni Sanbara, ni Fjordhavn n'ont (aucun lieu a la meme
//    place que dans ces trois plans) ; la gare, le palais des sports, le stade, la piscine, le marche... restent la ou le reste du jeu les
//    suppose ; la prison et le commissariat gardent leurs salles, deplacees avec leur ilot ;
//  - un nouveau quartier de maisons, « Terrasses de Ryuzan » (parcelles r1 a r14), la ou la capitale a la place du Puits ; les rizieres
//    en terrasses (promenade) passent sur la bande sud de la piste (villes.js) ;
//  - la mer : memes chenal, port et iles (le dessin du port est fixe dans mer.js) ; le plan v1 reste le retour arriere.
// REGLES (docs/E1_ETUDE.md 4.3) : les parcelles p1 a p92 et pyo sont reprises MOT POUR MOT (memes id, memes cases) ; les nouvelles
// parcelles prennent le prefixe « r » ; un lieu s'ecarte d'une parcelle, jamais l'inverse. Le banc outils/essai_plans.mjs le verifie.
// Coordonnees « locales » : x de l'ouest (lagune) vers l'est, z du nord vers le sud (comme v1.js).

import { LIEU_AEROPORT, PONTONS_AEROPORT } from "../aeroport.js";
import { LIEUX_VOYAGES } from "../voyages.js";
import { ZONE_PAYS as ZP, OX_VILLE, OZ_VILLE } from "../cartes/placement.js";

export const OX = 400;
export const OZ = -220;
export const LOCAL = { x0: -20, x1: 400, z0: 0, z1: 1650 };       // la ville (jusqu'a z = 450) puis la mer, au sud (jusqu'a z = 1650)
export const SUD_VILLE = 450;                                        // la limite sud des rues et des ilots (la plage du port commence la)
if (OX_VILLE !== 400 || OZ_VILLE !== -220) throw new Error("placement.js : repere de la ville different de OX, OZ");
export const ZONE = { x0: OX + LOCAL.x0, x1: OX + LOCAL.x1, z0: OZ + LOCAL.z0, z1: OZ + LOCAL.z1 };
// (la carte continue du pays entoure la ville : voir lib/jeux/cartes/placement.js ; ZONE reste la ville, ZONE_JEU l'ensemble ville + pays)
export const ZONE_PAYS = ZP;
export const ZONE_JEU = { x0: Math.min(ZONE.x0, ZP.x0), x1: Math.max(ZONE.x1, ZP.x1), z0: Math.min(ZONE.z0, ZP.z0), z1: Math.max(ZONE.z1, ZP.z1) };
export const dansZone = (x, z, marge = 0) => x > ZONE_JEU.x0 - marge && x < ZONE_JEU.x1 + marge && z > ZONE_JEU.z0 - marge && z < ZONE_JEU.z1 + marge;
export const dansPays = (x, z, marge = 0) => x > ZP.x0 - marge && x < ZP.x1 + marge && z > ZP.z0 - marge && z < ZP.z1 + marge;
export const dansVilleSeule = (x, z, marge = 0) => x > ZONE.x0 - marge && x < ZONE.x1 + marge && z > ZONE.z0 - marge && z < ZONE.z1 + marge;
export const versMonde = (x, z) => ({ x: x + OX, z: z + OZ });
export const versLocal = (x, z) => ({ x: x - OX, z: z - OZ });

// ---------------------------------------------------------------- les voies
// Rues (nord-sud) et avenues (est-ouest), largeur de chaussee en metres. Les trottoirs (3 m) sont dans les ilots.
export const RUES = [
  { nom: "Quai de la lagune", x: 40, z0: 0, z1: 450, l: 10 },
  { nom: "Rue 3", x: 75, z0: 0, z1: 345, l: 10 },
  { nom: "Rue 6", x: 120, z0: 40, z1: 450, l: 10 },       // part de l'Avenue 4 (E5) : plus de rue jusqu'au bord nord
  { nom: "Rue 9", x: 165, z0: 0, z1: 450, l: 10 },
  { nom: "Rue 12", x: 210, z0: 0, z1: 450, l: 10 },
  { nom: "Rue 15", x: 255, z0: 0, z1: 345, l: 10 },
  { nom: "Rue 18", x: 300, z0: 0, z1: 345, l: 10 },
  { nom: "Boulevard de Marseille", x: 350, z0: 0, z1: 450, l: 18 },
];
export const AVENUES = [
  { nom: "Avenue 4", z: 40, x0: 35, x1: 359, l: 10 },
  { nom: "Avenue 8", z: 90, x0: 35, x1: 359, l: 10 },
  { nom: "Avenue 12", z: 140, x0: 35, x1: 359, l: 10 },
  { nom: "Boulevard Giscard-d’Estaing", z: 190, x0: -20, x1: 400, l: 18 },
  // cul-de-sac : elle s'arrete a l'axe de la Rue 18 (E5)
  { nom: "Avenue 16", z: 240, x0: 35, x1: 300, l: 10 },
  { nom: "Avenue 20", z: 290, x0: 35, x1: 359, l: 10 },
  // elle ne rejoint plus le quai : elle part de la Rue 3 (x0 = axe de la rue, pour que les deux se croisent)
  { nom: "Avenue 24", z: 340, x0: 75, x1: 359, l: 10 },
];
// Les chaussees en rectangles (pour dessiner, rouler, savoir dans quelle rue on est).
export const VOIES = [
  ...RUES.map((r) => ({ nom: r.nom, x0: r.x - r.l / 2, x1: r.x + r.l / 2, z0: r.z0, z1: r.z1, sens: "ns", l: r.l })),
  ...AVENUES.map((a) => ({ nom: a.nom, x0: a.x0, x1: a.x1, z0: a.z - a.l / 2, z1: a.z + a.l / 2, sens: "eo", l: a.l })),
];
export const surVoie = (lx, lz, marge = 0) => VOIES.some((v) => lx > v.x0 - marge && lx < v.x1 + marge && lz > v.z0 - marge && lz < v.z1 + marge);
export function voieDe(lx, lz) {
  let meilleure = null;
  for (const v of VOIES) {
    if (lx > v.x0 - 4 && lx < v.x1 + 4 && lz > v.z0 - 4 && lz < v.z1 + 4) {
      // a un carrefour : la plus large l'emporte (le boulevard plutot que la rue)
      if (!meilleure || v.l > meilleure.l) meilleure = v;
    }
  }
  return meilleure;
}

// ---------------------------------------------------------------- les ilots
// Les bords des ilots (entre les chaussees). Colonnes (x) et rangees (z).
export const COLONNES = [[45, 70], [80, 115], [125, 160], [170, 205], [215, 250], [260, 295], [305, 341], [359, 400]];
export const RANGEES = [[0, 35], [45, 85], [95, 135], [145, 181], [199, 235], [245, 285], [295, 335], [345, 450]];
// La lagune : tout ce qui est a l'ouest du quai (x < 33) est de l'eau, sauf le pont.
export const BORD_LAGUNE = 33;
export const PONT = { nom: "Pont des Mouettes", z: 190, l: 16, x0: -20, x1: BORD_LAGUNE };

// Les lieux remarquables (rectangles locaux) ; tous les autres ilots sont des immeubles d'habitation et des
// boutiques. « entree » : la ou l'on se tient pour agir (un point local), « type » : ce qu'on y fait.
const LIEUX_BASE = [
  { id: "gare", nom: "Gare routière de Soléra", x0: 170, x1: 205, z0: 199, z1: 235, entree: { x: 187, z: 205 }, type: "gare" },
  { id: "alaba", nom: "Espace Cascade (maquis)", x0: 215, x1: 250, z0: 245, z1: 285, entree: { x: 221, z: 262 }, type: "maquis" },
  { id: "garba", nom: "Garba chez Tantie Awa", x0: 170, x1: 205, z0: 245, z1: 285, entree: { x: 201, z: 258 }, type: "garba" },
  { id: "marche", nom: "Marché de Soléra", x0: 170, x1: 205, z0: 95, z1: 135, entree: { x: 187, z: 133 }, type: "marche" },
  { id: "supermarche", nom: "Supermarché Treich’Prix", x0: 215, x1: 250, z0: 95, z1: 135, entree: { x: 232, z: 133 }, type: "supermarche" },
  { id: "concession", nom: "Concession Lagune Motors", x0: 215, x1: 250, z0: 145, z1: 181, entree: { x: 232, z: 179 }, type: "concession" },
  { id: "station", nom: "Station-service", x0: 260, x1: 295, z0: 145, z1: 181, entree: { x: 277, z: 178 }, type: "station" },
  { id: "banque", nom: "Mairie et banque de Soléra", x0: 125, x1: 160, z0: 145, z1: 181, entree: { x: 142, z: 179 }, type: "banque" },
  { id: "palais-sports", nom: "Palais des sports", x0: 260, x1: 295, z0: 45, z1: 85, entree: { x: 277, z: 83 }, type: "sport" },
  { id: "piscine", nom: "Piscine d’État", x0: 260, x1: 295, z0: 95, z1: 135, entree: { x: 262, z: 100 }, type: "piscine" },
  { id: "culture", nom: "Palais de la culture", x0: 80, x1: 115, z0: 45, z1: 85, entree: { x: 97, z: 83 }, type: "culture" },
  { id: "stade", nom: "Terrain du quartier", x0: 125, x1: 160, z0: 45, z1: 85, entree: { x: 142, z: 83 }, type: "stade" },
  { id: "chu", nom: "CHU de Soléra", x0: 125, x1: 160, z0: 245, z1: 285, entree: { x: 142, z: 247 }, type: "hopital" },
  { id: "esatic", nom: "Institut Horizon (Km 4, boulevard des Alizés)", x0: 359, x1: 400, z0: 199, z1: 300, entree: { x: 362, z: 245 }, type: "ecole" },
  { id: "hippodrome", nom: "Hippodrome (piste cyclable)", x0: 215, x1: 341, z0: 345, z1: 450, entree: { x: 218, z: 397 }, type: "hippodrome" },
  { id: "gare-lagunaire", nom: "Gare lagunaire", x0: 45, x1: 70, z0: 95, z1: 135, entree: { x: 50, z: 115 }, type: "lagune" },
  { id: "port", nom: "Port autonome (quais)", x0: 45, x1: 115, z0: 345, z1: 450, entree: { x: 60, z: 350 }, type: "port" },
  { id: "lotissement", nom: "Lotissement Libertia (construire sa maison)", x0: 80, x1: 160, z0: 199, z1: 335, entree: { x: 80, z: 240 }, type: "lotissement" },
  // la plage publique de la lagune (sable, paillote, volley, baignade) et la salle de jeux
  { id: "plage", nom: "Plage publique de la lagune", x0: 12, x1: 70, z0: 296, z1: 334, entree: { x: 52, z: 315 }, type: "plage" },
  // la police : le commissariat (postuler, tableau des recherches) et la maison d'arret (les cellules)
  { id: "commissariat", nom: "Commissariat de Soléra", x0: 215, x1: 250, z0: 199, z1: 235, entree: { x: 232, z: 201 }, type: "police" },
  { id: "prison", nom: "Maison d’arrêt de Soléra", x0: 260, x1: 295, z0: 199, z1: 235, entree: { x: 277, z: 237 }, type: "prison" },
  // l'animalerie : adopter un animal de compagnie, acheter ses affaires, le veterinaire
  { id: "animalerie", nom: "Animalerie Poil & Plume", x0: 170, x1: 205, z0: 145, z1: 181, entree: { x: 187, z: 179 }, type: "animalerie" },
  // le magasin d'electronique : telephones de toutes les marques, ordinateurs, consoles, televisions, livres a la maison
  { id: "electro", nom: "Electro Plus (téléphones, ordinateurs)", x0: 80, x1: 115, z0: 145, z1: 181, entree: { x: 97, z: 179 }, type: "electro" },
  // le garage : on y repare les voitures abimees (on y entre en voiture)
  { id: "garage", nom: "Garage Auto Soléra (réparations)", x0: 125, x1: 160, z0: 95, z1: 135, entree: { x: 142, z: 133 }, type: "garage" },
  // la galerie marchande : 16 kiosques que les entrepreneurs occupent (boutiques de joueurs)
  { id: "galerie", nom: "Galerie marchande Plateau Mall", x0: 359, x1: 400, z0: 95, z1: 135, entree: { x: 360.5, z: 115 }, type: "galerie" },
  // Laté : le casino et le club des riches (au moins 1 000 000 F sur son compte, sauf les soirs de fete)
  { id: "late", nom: "Laté · casino et club", x0: 170, x1: 205, z0: 345, z1: 450, entree: { x: 204, z: 366 }, type: "late" },
  // la marina du port (bateaux, yachts, navettes) et les iles de la mer (voir la section « la mer » plus bas)
  { id: "marina", nom: "Marina du Port (bateaux et yachts)", x0: 50, x1: 150, z0: 450, z1: 550, entree: { x: 125, z: 466 }, type: "marina" },
  { id: "ile-late", nom: "Île Laté (plage et fête)", x0: 172, x1: 328, z0: 745, z1: 885, entree: { x: 174, z: 773 }, type: "ile" },
  { id: "ile-palmes", nom: "Île aux Palmiers", x0: 50, x1: 130, z0: 945, z1: 1025, entree: { x: 90, z: 951 }, type: "ile" },
  // les restaurants ou l'on mange assis (voir lib/jeux/restos.js) : cafe, terrasse grillades, restauration rapide, table de gala
  { id: "resto-bistro", nom: "Café du Marché", x0: 170, x1: 205, z0: 45, z1: 85, entree: { x: 187, z: 87 }, type: "restaurant" },
  { id: "resto-terrasse", nom: "Terrasse des Flamboyants", x0: 260, x1: 295, z0: 245, z1: 285, entree: { x: 277, z: 243 }, type: "restaurant" },
  { id: "resto-grill", nom: "Grill Express", x0: 170, x1: 205, z0: 295, z1: 335, entree: { x: 187, z: 293 }, type: "restaurant" },
  { id: "resto-gala", nom: "Table de la Lagune (gastronomie)", x0: 305, x1: 341, z0: 145, z1: 181, entree: { x: 323, z: 183 }, type: "restaurant" },
  { id: "jeux", nom: "Salle de jeux Treich’Game", x0: 80, x1: 115, z0: 95, z1: 135, entree: { x: 97, z: 131 }, type: "jeux" },
  LIEU_AEROPORT,                                                                        // l'aeroport, au sud de la mer (voir aeroport.js)
  ...LIEUX_VOYAGES,                                                                     // aerogare, gare maritime, peage : un depart par moyen, au centre (voir voyages.js)
];
// Les lieux qui changent d'ilot (nouveau coin haut-gauche de l'ilot). La taille de l'ilot ne change pas (meme rangee, ou deux rangees de
// meme hauteur) : l'entree et la salle suivent le lieu a l'identique. Les identifiants ne changent JAMAIS.
export const DEPLACEMENTS = {
  alaba: [125, 95], jeux: [170, 245], garage: [80, 95], garba: [125, 245], supermarche: [215, 245], chu: [215, 95],
  prison: [215, 199], animalerie: [215, 145], commissariat: [260, 145], concession: [125, 145], banque: [260, 199], station: [170, 145],
};
export const LIEUX = LIEUX_BASE.map((l) => {
  const d = DEPLACEMENTS[l.id];
  if (!d) return l;
  const dx = d[0] - l.x0; const dz = d[1] - l.z0;
  return { ...l, x0: l.x0 + dx, x1: l.x1 + dx, z0: l.z0 + dz, z1: l.z1 + dz, entree: { x: l.entree.x + dx, z: l.entree.z + dz } };
});
const decalage = (id) => { const o = LIEUX_BASE.find((l) => l.id === id); const n = LIEUX.find((l) => l.id === id); return { dx: n.x0 - o.x0, dz: n.z0 - o.z0 }; };
export const lieu = (id) => LIEUX.find((l) => l.id === id);
export function lieuDe(lx, lz) {
  for (const l of LIEUX) if (lx >= l.x0 && lx <= l.x1 && lz >= l.z0 && lz <= l.z1) return l;
  return null;
}

// ---------------------------------------------------------------- l'arrivee
export const ARRIVEE = { x: 187, z: 203 };            // devant la gare routiere, sur le trottoir du boulevard (local)
export const ARRIVEE_MONDE = versMonde(ARRIVEE.x, ARRIVEE.z);

// ---------------------------------------------------------------- la piscine d'Etat (course de natation)
// Un bassin de 25 m (x), 6 couloirs (z). On fait un aller-retour : 50 m.
export const BASSIN = { x0: 266, x1: 291, z0: 106, z1: 124, couloirs: 6 };
export const couloirZ = (i) => BASSIN.z0 + ((i + 0.5) * (BASSIN.z1 - BASSIN.z0)) / BASSIN.couloirs;

// ---------------------------------------------------------------- l'hippodrome (course de velo)
// Une piste en forme de stade : deux lignes droites, deux virages. Centre, demi-longueur des droites, rayon.
export const PISTE_VELO = { cx: 278, cz: 397, droite: 30, rayon: 28, largeur: 7 };
export const LONGUEUR_VELO = 4 * PISTE_VELO.droite + 2 * Math.PI * PISTE_VELO.rayon;   // ~316 m

// Le point de l'axe de la piste le plus proche : s (0..1, depuis la ligne de depart) et l'ecart (m).
// Depart au milieu de la ligne droite du bas (sud), on roule vers l'est.
export function surPisteVelo(lx, lz) {
  const P = PISTE_VELO;
  const x = lx - P.cx;
  const z = lz - P.cz;
  let d;
  let ecart;
  if (Math.abs(x) <= P.droite) {
    if (z >= 0) { ecart = Math.abs(z - P.rayon); d = x >= 0 ? x : LONGUEUR_VELO + x; }
    else { ecart = Math.abs(z + P.rayon); d = P.droite + Math.PI * P.rayon + (P.droite - x); }
  } else {
    const est = x > 0;
    const cx = est ? P.droite : -P.droite;
    const a = Math.atan2(z, x - cx);
    ecart = Math.abs(Math.hypot(x - cx, z) - P.rayon);
    if (est) {
      // du bas (a = +pi/2) au haut (a = -pi/2) en passant par l'est (0)
      const u = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, a));
      d = P.droite + (Math.PI / 2 - u) * P.rayon;
    } else {
      let u = a < 0 ? a + 2 * Math.PI : a;   // du haut (3pi/2) au bas (pi/2) en passant par l'ouest (pi)
      u = Math.max(Math.PI / 2, Math.min(1.5 * Math.PI, u));
      d = 3 * P.droite + Math.PI * P.rayon + (1.5 * Math.PI - u) * P.rayon;
    }
  }
  return { s: (((d / LONGUEUR_VELO) % 1) + 1) % 1, ecart };
}
export function pointVelo(s) {
  const P = PISTE_VELO;
  let d = (((s % 1) + 1) % 1) * LONGUEUR_VELO;
  if (d < P.droite) return { x: P.cx + d, z: P.cz + P.rayon };
  d -= P.droite;
  if (d < Math.PI * P.rayon) { const u = Math.PI / 2 - d / P.rayon; return { x: P.cx + P.droite + Math.cos(u) * P.rayon, z: P.cz + Math.sin(u) * P.rayon }; }
  d -= Math.PI * P.rayon;
  if (d < 2 * P.droite) return { x: P.cx + P.droite - d, z: P.cz - P.rayon };
  d -= 2 * P.droite;
  if (d < Math.PI * P.rayon) { const u = 1.5 * Math.PI - d / P.rayon; return { x: P.cx - P.droite + Math.cos(u) * P.rayon, z: P.cz + Math.sin(u) * P.rayon }; }
  d -= Math.PI * P.rayon;
  return { x: P.cx - P.droite + d, z: P.cz + P.rayon };
}

// ---------------------------------------------------------------- l'Institut Horizon : ses salles (local)
export const INSTITUT = {
  batiment: { x0: 374, x1: 398, z0: 203, z1: 296 },        // le grand batiment (R+3), le long du boulevard
  hall: { x0: 374, x1: 386, z0: 238, z1: 252 },            // le hall d'entree (on traverse le rez-de-chaussee)
  amphi: { x0: 374, x1: 398, z0: 255, z1: 280, nom: "Amphi A (concours de maths)", place: { x: 386, z: 262 } },
  biblio: { x0: 374, x1: 398, z0: 207, z1: 235, nom: "Bibliothèque (réviser et gagner)", place: { x: 386, z: 222 } },
  cour: { x0: 361, x1: 373, z0: 203, z1: 296 },
};

// ---------------------------------------------------------------- le lotissement : les parcelles
// Des parcelles carrees de 12 m, chacune a un membre (on y construit bloc par bloc, facon Minecraft).
export const COTE_PARCELLE = 12;
export const HAUTEUR_MAX = 14;                            // en blocs (1 m)
// Les quartiers ou chacun construit sa maison : des ilots entiers coupes en parcelles. L'ordre compte (les identifiants
// p1, p2... des premiers ne changent jamais : les maisons deja construites restent a leur place).
// Un ilot dont le 5e element est un identifiant de lieu est OCCUPE par ce lieu (un restaurant l'a pris) : ses parcelles gardent leur
// identifiant mais sont fermees (speciale + occupee) : personne ne les reclame, et rien n'y est dessine (ni herbe, ni bornes, ni
// panneau « Reclamer »), ni le panneau du quartier ni le nom du quartier a la place de celui du restaurant.
export const QUARTIERS = [
  { id: "lotissement", nom: "Lotissement Libertia", icone: "🏠", entree: { x: 80, z: 240 }, ilots: [[80, 115, 199, 235], [80, 115, 245, 285], [80, 115, 295, 335], [125, 160, 199, 235], [125, 160, 295, 335]] },
  { id: "palmiers", nom: "Quartier des Palmiers", icone: "🌴", entree: { x: 170, z: 315 }, ilots: [[170, 205, 295, 335, "resto-grill"], [215, 250, 295, 335], [260, 295, 295, 335], [305, 341, 295, 335]] },
  { id: "flamboyants", nom: "Cité des Flamboyants", icone: "🌺", entree: { x: 260, z: 265 }, ilots: [[260, 295, 245, 285, "resto-terrasse"], [305, 341, 245, 285], [305, 341, 199, 235]] },
  { id: "manguiers", nom: "Quartier des Manguiers", icone: "🥭", entree: { x: 80, z: 36 }, ilots: [[80, 115, 0, 35], [125, 160, 0, 35], [170, 205, 0, 35], [215, 250, 0, 35], [260, 295, 0, 35], [305, 341, 0, 35]] },
  { id: "esatic-nord", nom: "Résidence de l’Institut Horizon", icone: "🎓", entree: { x: 306, z: 90 }, ilots: [[305, 341, 45, 85], [305, 341, 95, 135], [305, 341, 145, 181, "resto-gala"]] },
  { id: "cite-verte", nom: "Cité Verte", icone: "🌳", entree: { x: 190, z: 90 }, ilots: [[170, 205, 45, 85, "resto-bistro"], [215, 250, 45, 85]] },
  { id: "terrasses", nom: "Terrasses de Ryuzan", icone: "🏡", entree: { x: 142, z: 347 }, ilots: [[125, 160, 345, 450]] },
];
export const ilotLibre = (i) => !i[4];                    // un ilot que n'occupe aucun lieu : on y construit
// Les identifiants sont FIGES en dur (plus de calcul par ordre : ajouter un ilot ne renumerote rien). Memes valeurs que l'ancien
// calcul `p${liste.length + 1}` ; la villa du president est la derniere. Ne jamais modifier une ligne de ce plan (v1 est gele) :
// un autre plan se cree dans un autre fichier (voir plans/index.js).
export const PARCELLES = [
  { id: "p1", quartier: "lotissement", x0: 85, z0: 205, x1: 97, z1: 217 },
  { id: "p2", quartier: "lotissement", x0: 85, z0: 218, x1: 97, z1: 230 },
  { id: "p3", quartier: "lotissement", x0: 98, z0: 205, x1: 110, z1: 217 },
  { id: "p4", quartier: "lotissement", x0: 98, z0: 218, x1: 110, z1: 230 },
  { id: "p5", quartier: "lotissement", x0: 85, z0: 253, x1: 97, z1: 265 },
  { id: "p6", quartier: "lotissement", x0: 85, z0: 266, x1: 97, z1: 278 },
  { id: "p7", quartier: "lotissement", x0: 98, z0: 253, x1: 110, z1: 265 },
  { id: "p8", quartier: "lotissement", x0: 98, z0: 266, x1: 110, z1: 278 },
  { id: "p9", quartier: "lotissement", x0: 85, z0: 303, x1: 97, z1: 315 },
  { id: "p10", quartier: "lotissement", x0: 85, z0: 316, x1: 97, z1: 328 },
  { id: "p11", quartier: "lotissement", x0: 98, z0: 303, x1: 110, z1: 315 },
  { id: "p12", quartier: "lotissement", x0: 98, z0: 316, x1: 110, z1: 328 },
  { id: "p13", quartier: "lotissement", x0: 130, z0: 205, x1: 142, z1: 217 },
  { id: "p14", quartier: "lotissement", x0: 130, z0: 218, x1: 142, z1: 230 },
  { id: "p15", quartier: "lotissement", x0: 143, z0: 205, x1: 155, z1: 217 },
  { id: "p16", quartier: "lotissement", x0: 143, z0: 218, x1: 155, z1: 230 },
  { id: "p17", quartier: "lotissement", x0: 130, z0: 303, x1: 142, z1: 315 },
  { id: "p18", quartier: "lotissement", x0: 130, z0: 316, x1: 142, z1: 328 },
  { id: "p19", quartier: "lotissement", x0: 143, z0: 303, x1: 155, z1: 315 },
  { id: "p20", quartier: "lotissement", x0: 143, z0: 316, x1: 155, z1: 328 },
  { id: "p21", quartier: "palmiers", x0: 175, z0: 303, x1: 187, z1: 315, speciale: true, occupee: "resto-grill" },
  { id: "p22", quartier: "palmiers", x0: 175, z0: 316, x1: 187, z1: 328, speciale: true, occupee: "resto-grill" },
  { id: "p23", quartier: "palmiers", x0: 188, z0: 303, x1: 200, z1: 315, speciale: true, occupee: "resto-grill" },
  { id: "p24", quartier: "palmiers", x0: 188, z0: 316, x1: 200, z1: 328, speciale: true, occupee: "resto-grill" },
  { id: "p25", quartier: "palmiers", x0: 220, z0: 303, x1: 232, z1: 315 },
  { id: "p26", quartier: "palmiers", x0: 220, z0: 316, x1: 232, z1: 328 },
  { id: "p27", quartier: "palmiers", x0: 233, z0: 303, x1: 245, z1: 315 },
  { id: "p28", quartier: "palmiers", x0: 233, z0: 316, x1: 245, z1: 328 },
  { id: "p29", quartier: "palmiers", x0: 265, z0: 303, x1: 277, z1: 315 },
  { id: "p30", quartier: "palmiers", x0: 265, z0: 316, x1: 277, z1: 328 },
  { id: "p31", quartier: "palmiers", x0: 278, z0: 303, x1: 290, z1: 315 },
  { id: "p32", quartier: "palmiers", x0: 278, z0: 316, x1: 290, z1: 328 },
  { id: "p33", quartier: "palmiers", x0: 311, z0: 303, x1: 323, z1: 315 },
  { id: "p34", quartier: "palmiers", x0: 311, z0: 316, x1: 323, z1: 328 },
  { id: "p35", quartier: "palmiers", x0: 324, z0: 303, x1: 336, z1: 315 },
  { id: "p36", quartier: "palmiers", x0: 324, z0: 316, x1: 336, z1: 328 },
  { id: "p37", quartier: "flamboyants", x0: 265, z0: 253, x1: 277, z1: 265, speciale: true, occupee: "resto-terrasse" },
  { id: "p38", quartier: "flamboyants", x0: 265, z0: 266, x1: 277, z1: 278, speciale: true, occupee: "resto-terrasse" },
  { id: "p39", quartier: "flamboyants", x0: 278, z0: 253, x1: 290, z1: 265, speciale: true, occupee: "resto-terrasse" },
  { id: "p40", quartier: "flamboyants", x0: 278, z0: 266, x1: 290, z1: 278, speciale: true, occupee: "resto-terrasse" },
  { id: "p41", quartier: "flamboyants", x0: 311, z0: 253, x1: 323, z1: 265 },
  { id: "p42", quartier: "flamboyants", x0: 311, z0: 266, x1: 323, z1: 278 },
  { id: "p43", quartier: "flamboyants", x0: 324, z0: 253, x1: 336, z1: 265 },
  { id: "p44", quartier: "flamboyants", x0: 324, z0: 266, x1: 336, z1: 278 },
  { id: "p45", quartier: "flamboyants", x0: 311, z0: 205, x1: 323, z1: 217 },
  { id: "p46", quartier: "flamboyants", x0: 311, z0: 218, x1: 323, z1: 230 },
  { id: "p47", quartier: "flamboyants", x0: 324, z0: 205, x1: 336, z1: 217 },
  { id: "p48", quartier: "flamboyants", x0: 324, z0: 218, x1: 336, z1: 230 },
  { id: "p49", quartier: "manguiers", x0: 85, z0: 5, x1: 97, z1: 17 },
  { id: "p50", quartier: "manguiers", x0: 85, z0: 18, x1: 97, z1: 30 },
  { id: "p51", quartier: "manguiers", x0: 98, z0: 5, x1: 110, z1: 17 },
  { id: "p52", quartier: "manguiers", x0: 98, z0: 18, x1: 110, z1: 30 },
  { id: "p53", quartier: "manguiers", x0: 130, z0: 5, x1: 142, z1: 17 },
  { id: "p54", quartier: "manguiers", x0: 130, z0: 18, x1: 142, z1: 30 },
  { id: "p55", quartier: "manguiers", x0: 143, z0: 5, x1: 155, z1: 17 },
  { id: "p56", quartier: "manguiers", x0: 143, z0: 18, x1: 155, z1: 30 },
  { id: "p57", quartier: "manguiers", x0: 175, z0: 5, x1: 187, z1: 17 },
  { id: "p58", quartier: "manguiers", x0: 175, z0: 18, x1: 187, z1: 30 },
  { id: "p59", quartier: "manguiers", x0: 188, z0: 5, x1: 200, z1: 17 },
  { id: "p60", quartier: "manguiers", x0: 188, z0: 18, x1: 200, z1: 30 },
  { id: "p61", quartier: "manguiers", x0: 220, z0: 5, x1: 232, z1: 17 },
  { id: "p62", quartier: "manguiers", x0: 220, z0: 18, x1: 232, z1: 30 },
  { id: "p63", quartier: "manguiers", x0: 233, z0: 5, x1: 245, z1: 17 },
  { id: "p64", quartier: "manguiers", x0: 233, z0: 18, x1: 245, z1: 30 },
  { id: "p65", quartier: "manguiers", x0: 265, z0: 5, x1: 277, z1: 17 },
  { id: "p66", quartier: "manguiers", x0: 265, z0: 18, x1: 277, z1: 30 },
  { id: "p67", quartier: "manguiers", x0: 278, z0: 5, x1: 290, z1: 17 },
  { id: "p68", quartier: "manguiers", x0: 278, z0: 18, x1: 290, z1: 30 },
  { id: "p69", quartier: "manguiers", x0: 311, z0: 5, x1: 323, z1: 17 },
  { id: "p70", quartier: "manguiers", x0: 311, z0: 18, x1: 323, z1: 30 },
  { id: "p71", quartier: "manguiers", x0: 324, z0: 5, x1: 336, z1: 17 },
  { id: "p72", quartier: "manguiers", x0: 324, z0: 18, x1: 336, z1: 30 },
  { id: "p73", quartier: "esatic-nord", x0: 311, z0: 53, x1: 323, z1: 65 },
  { id: "p74", quartier: "esatic-nord", x0: 311, z0: 66, x1: 323, z1: 78 },
  { id: "p75", quartier: "esatic-nord", x0: 324, z0: 53, x1: 336, z1: 65 },
  { id: "p76", quartier: "esatic-nord", x0: 324, z0: 66, x1: 336, z1: 78 },
  { id: "p77", quartier: "esatic-nord", x0: 311, z0: 103, x1: 323, z1: 115 },
  { id: "p78", quartier: "esatic-nord", x0: 311, z0: 116, x1: 323, z1: 128 },
  { id: "p79", quartier: "esatic-nord", x0: 324, z0: 103, x1: 336, z1: 115 },
  { id: "p80", quartier: "esatic-nord", x0: 324, z0: 116, x1: 336, z1: 128 },
  { id: "p81", quartier: "esatic-nord", x0: 311, z0: 151, x1: 323, z1: 163, speciale: true, occupee: "resto-gala" },
  { id: "p82", quartier: "esatic-nord", x0: 311, z0: 164, x1: 323, z1: 176, speciale: true, occupee: "resto-gala" },
  { id: "p83", quartier: "esatic-nord", x0: 324, z0: 151, x1: 336, z1: 163, speciale: true, occupee: "resto-gala" },
  { id: "p84", quartier: "esatic-nord", x0: 324, z0: 164, x1: 336, z1: 176, speciale: true, occupee: "resto-gala" },
  { id: "p85", quartier: "cite-verte", x0: 175, z0: 53, x1: 187, z1: 65, speciale: true, occupee: "resto-bistro" },
  { id: "p86", quartier: "cite-verte", x0: 175, z0: 66, x1: 187, z1: 78, speciale: true, occupee: "resto-bistro" },
  { id: "p87", quartier: "cite-verte", x0: 188, z0: 53, x1: 200, z1: 65, speciale: true, occupee: "resto-bistro" },
  { id: "p88", quartier: "cite-verte", x0: 188, z0: 66, x1: 200, z1: 78, speciale: true, occupee: "resto-bistro" },
  { id: "p89", quartier: "cite-verte", x0: 220, z0: 53, x1: 232, z1: 65 },
  { id: "p90", quartier: "cite-verte", x0: 220, z0: 66, x1: 232, z1: 78 },
  { id: "p91", quartier: "cite-verte", x0: 233, z0: 53, x1: 245, z1: 65 },
  { id: "p92", quartier: "cite-verte", x0: 233, z0: 66, x1: 245, z1: 78 },
  // E5 : le nouveau quartier de Ryuzan (ids « r1 »... : jamais en collision avec les « pN » des joueurs)
  { id: "r1", quartier: "terrasses", x0: 130, z0: 350, x1: 142, z1: 362 },
  { id: "r2", quartier: "terrasses", x0: 143, z0: 350, x1: 155, z1: 362 },
  { id: "r3", quartier: "terrasses", x0: 130, z0: 363, x1: 142, z1: 375 },
  { id: "r4", quartier: "terrasses", x0: 143, z0: 363, x1: 155, z1: 375 },
  { id: "r5", quartier: "terrasses", x0: 130, z0: 376, x1: 142, z1: 388 },
  { id: "r6", quartier: "terrasses", x0: 143, z0: 376, x1: 155, z1: 388 },
  { id: "r7", quartier: "terrasses", x0: 130, z0: 389, x1: 142, z1: 401 },
  { id: "r8", quartier: "terrasses", x0: 143, z0: 389, x1: 155, z1: 401 },
  { id: "r9", quartier: "terrasses", x0: 130, z0: 402, x1: 142, z1: 414 },
  { id: "r10", quartier: "terrasses", x0: 143, z0: 402, x1: 155, z1: 414 },
  { id: "r11", quartier: "terrasses", x0: 130, z0: 415, x1: 142, z1: 427 },
  { id: "r12", quartier: "terrasses", x0: 143, z0: 415, x1: 155, z1: 427 },
  { id: "r13", quartier: "terrasses", x0: 130, z0: 428, x1: 142, z1: 440 },
  { id: "r14", quartier: "terrasses", x0: 143, z0: 428, x1: 155, z1: 440 },
  { id: "pyo", quartier: "president", speciale: true, x0: 51, z0: 257, x1: 63, z1: 269 },
];
export const parcelle = (id) => PARCELLES.find((p) => p.id === id);
// pourquoi une parcelle speciale ne se reclame ni ne s'achete
export const raisonParcelleFermee = (p) => (p?.occupee ? "Cette parcelle est sous un restaurant : on n’y construit pas." : "Cette parcelle est la villa du Président.");
// la maison d'un joueur (sa parcelle, sa location ou, pour l'administrateur, la villa du President) : le lieu « ma-maison »
// de la carte et du taxi. Le point d'arrivee est juste devant la parcelle (jamais dans la maison construite).
export function lieuMaison(vie, admin = false) {
  const pid = vie?.parcelle || vie?.location || (admin ? "pyo" : null);
  const p = pid ? parcelle(pid) : null;
  if (!p) return null;
  const cx = (p.x0 + p.x1) / 2;
  const cz = (p.z0 + p.z1) / 2;
  return { id: "ma-maison", nom: pid === "pyo" ? "Ma villa (Président)" : "Ma maison", pid, x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, cx, cz, entree: { x: cx, z: p.z1 + (pid === "pyo" ? 5 : 2) }, type: "maison" };
}
export function parcelleDe(lx, lz) {
  for (const p of PARCELLES) if (lx >= p.x0 && lx < p.x1 && lz >= p.z0 && lz < p.z1) return p;
  return null;
}

// ---------------------------------------------------------------- l'heure de Soléra (GMT, sans heure d'ete)
// Le jour et la nuit de la ville suivent l'heure reelle de Soléra. Lever ~6 h 10, coucher ~18 h 20.
export function heureVille(maintenant = Date.now()) {
  const d = new Date(maintenant);
  return d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
}
// 0 = nuit noire, 1 = plein jour (avec aube et crepuscule d'une heure)
export function lumiereDuJour(h) {
  const lever = 6.15;
  const coucher = 18.35;
  if (h < lever - 0.6 || h > coucher + 0.6) return 0;
  if (h < lever + 0.6) return (h - (lever - 0.6)) / 1.2;
  if (h > coucher - 0.6) return 1 - (h - (coucher - 0.6)) / 1.2;
  return 1;
}

// ---------------------------------------------------------------- la plage : l'eau ou l'on se baigne (un bassin dans la lagune)
export const BAIGNADE = { x0: 4, x1: 26, z0: 300, z1: 330 };
export const dansBaignade = (lx, lz) => lx > BAIGNADE.x0 && lx < BAIGNADE.x1 && lz > BAIGNADE.z0 && lz < BAIGNADE.z1;

// ---------------------------------------------------------------- la villa de Libertia, sur la carte
// On y va en navette depuis la gare routiere : l'arret de la navette (local).
export const VILLA_CLUB = { id: "villa", nom: "Villa de Libertia", entree: { x: 177.5, z: 227 } };

// ---------------------------------------------------------------- le depart facon GTA
// On arrive en ville, debout sur un trottoir, a cote de sa voiture. x, z : le joueur ; rot : son cap (avancer =
// (sin rot, cos rot)) ; voiture : { x, z, rot }. Tout est local. Les departs sont sur le trottoir sud des ilots
// ordinaires (jamais dans un lieu), la voiture garee dans la voie juste en face.
function departs() {
  const l = [];
  for (const [x0, x1] of COLONNES) {
    if (x0 === 45) continue;                                   // le quai
    const rangees = x0 === 359 ? [[0, 181], [199, 300], [303, 450]] : RANGEES;
    for (const [z0, z1] of rangees) {
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      if (LIEUX.some((q) => cx >= q.x0 && cx <= q.x1 && cz >= q.z0 && cz <= q.z1)) continue;
      if (z1 + 6 > 450 || x1 - x0 < 30) continue;
      const voie = voieDe(cx, z1 + 5);
      l.push({ nom: voie ? voie.nom : "Soléra", x: cx, z: z1 - 1.4, rot: Math.PI / 2, voiture: { x: cx + 4.2, z: z1 + 3.4, rot: Math.PI / 2 } });
    }
  }
  return l;
}
// pas dans un lieu (ses murs, ses comptoirs) : seulement sur les trottoirs et les rues ordinaires
export const DEPARTS = departs();

// ---------------------------------------------------------------- les voitures garees de la ville (le decor)
// Chaque voiture a un identifiant tire de sa position ; certaines sont condamnees (impossibles a voler), les autres
// peuvent etre prises (et reviennent apres quelques minutes).
export const idDecor = (x, z) => `d${Math.round(x * 2)}_${Math.round(z * 2)}`;
export function decorCondamnee(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100) < 38;
}
export const DUREE_VOL_DECOR = 4 * 60 * 1000;

// Un ilot de quartier residentiel (pas d'immeubles : des parcelles) ?
export const ilotResidentiel = (x0, x1, z0, z1) => QUARTIERS.some((q) => q.ilots.some((i) => i[0] === x0 && i[1] === x1 && i[2] === z0 && i[3] === z1));

// ---------------------------------------------------------------- la police, le braquage, la prison
// La maison d'arret : un batiment ferme, six cellules (3 x 3 m) en rangee au nord, une cour au sud. Les detenus sont
// enfermes dans leur cellule (le serveur les y ramene s'ils en sortent).
const DP = decalage("prison");
export const PRISON = { x0: 264 + DP.dx, x1: 291 + DP.dx, z0: 203 + DP.dz, z1: 231 + DP.dz };
export const CELLULES = Array.from({ length: 6 }, (_, k) => ({ id: k, x0: PRISON.x0 + 1 + k * 4.4, x1: PRISON.x0 + 1 + k * 4.4 + 3.6, z0: PRISON.z0 + 1, z1: PRISON.z0 + 5, cx: PRISON.x0 + 1 + k * 4.4 + 1.8, cz: PRISON.z0 + 3 }));
export const SORTIE_PRISON = { x: 277 + DP.dx, z: 238 + DP.dz };
export const dansPrison = (lx, lz) => lx > PRISON.x0 && lx < PRISON.x1 && lz > PRISON.z0 && lz < PRISON.z1;
const DC = decalage("commissariat");
export const COMMISSARIAT = { bureau: { x: 232 + DC.dx, z: 206 + DC.dz }, garage: { x: 232 + DC.dx, z: 238 + DC.dz } };
export const BRAQUAGE = { duree: 15000, butin: 30000, pauseBanque: 8 * 60000, pauseJoueur: 3 * 60000, maxPolice: 20, niveauPolice: 2 };
export const ARME = { balles: 12, rechargeMs: 1500, cadenceMs: 330, portee: 28, degats: [16, 26], cone: 0.16 };
// la solde d'un policier en service : 1 500 000 F par service (toutes les 5 h) ; le parloir de la prison : 90 s aupres d'un detenu
// la caution : un detenu peut payer pour sortir tout de suite (20 000 F par minute de peine restante, au moins 5 000 F)
export const CAUTION_PAR_MIN = 20_000;
export const cautionDe = (resteMs) => Math.max(5000, Math.round(Math.max(0, resteMs) / 60000 * CAUTION_PAR_MIN / 500) * 500);
export const SOLDE_POLICE = 1_500_000;
export const PAUSE_SOLDE_MS = 5 * 3600_000;
export const PARLOIR_MS = 90_000;
// un braqueur de banque arrete (butin sur lui) : 1 h de prison, avec reduction possible par les activites (sport, lecture) ; les autres delits restent a la peine ci-dessous
export const PEINE_BRAQUAGE_MS = 3600_000;
// un voleur de voiture arrete : 30 min
export const PEINE_VOL_VOITURE_MS = 30 * 60_000;
export const peineDe = (etoiles) => Math.min(600, 90 + 45 * etoiles) * 1000;

// ---------------------------------------------------------------- le canal de discussion de chaque endroit
// Dans un lieu (bar, supermarche, banque, plage, Institut Horizon, un quartier, la villa du President...), on peut parler a tous ceux qui
// y sont : un canal public propre au lieu, different de la discussion generale. Memes endroits que ceux affiches en haut de
// l'ecran (voir nomDeLEndroit dans villa-client/ville.js). Retourne { id: "ville:<lieu>", nom } ou null (dans la rue).
const ZONES_CANAUX = [
  { id: "biblio", nom: "Institut Horizon · Bibliothèque", ...INSTITUT.biblio },
  { id: "amphi", nom: "Institut Horizon · Amphi A", ...INSTITUT.amphi },
  { id: "pyo", nom: "Villa du Président", x0: 45.4, x1: 66.4, z0: 254, z1: 272 },
  ...QUARTIERS.slice(1).flatMap((q) => q.ilots.filter(ilotLibre).map(([x0, x1, z0, z1]) => ({ id: q.id, nom: q.nom, x0, x1, z0, z1 }))),
  ...LIEUX.map((l) => ({ id: l.id, nom: l.nom.replace(/\s*\(.*\)$/, ""), x0: l.x0, x1: l.x1, z0: l.z0, z1: l.z1 })),
];
export function canalDe(lx, lz) {
  const z = ZONES_CANAUX.find((q) => lx >= q.x0 && lx <= q.x1 && lz >= q.z0 && lz <= q.z1);
  return z ? { id: `ville:${z.id}`, nom: z.nom } : null;
}
export const nomCanal = (cle) => ZONES_CANAUX.find((q) => `ville:${q.id}` === cle)?.nom || "ce lieu";

// ---------------------------------------------------------------- les espaces prives : ni voiture ni moto (amende)
// Les commerces et batiments publics ou l'on entre a pied (bar, supermarche, banque, boutiques...). Un vehicule qui y entre
// est arrete a la porte et son conducteur paie une amende. Le garage, la gare, la station, le commissariat et la prison
// (parkings) restent ouverts aux vehicules.
export const PRIVES = ["late", "galerie", "alaba", "supermarche", "banque", "animalerie", "electro", "jeux", "chu", "culture", "palais-sports", "piscine", "marche", "garba"];
export const AMENDE = 2500;
// le lieu prive qui contient ce point (en reduisant le lieu de « marge » m : les trottoirs de l'ilot restent libres)
export function lieuPrive(lx, lz, marge = 3.5) {
  for (const l of LIEUX) {
    if (!PRIVES.includes(l.id)) continue;
    if (lx > l.x0 + marge && lx < l.x1 - marge && lz > l.z0 + marge && lz < l.z1 - marge) return l;
  }
  return null;
}

// ---------------------------------------------------------------- la galerie marchande : les 16 kiosques
// Deux rangees de 8 (nord : le comptoir regarde le sud, sud : le comptoir regarde le nord), un couloir au milieu, la porte a l'ouest.
export const GALERIE = { x0: 362, x1: 397, z0: 102, z1: 128, porte: { z: 115, l: 6 } };
export const KIOSQUES_GALERIE = Array.from({ length: 16 }, (_, i) => {
  const sud = i >= 8;
  const x = GALERIE.x0 + 0.7 + (i % 8) * 4.2 + 2.1;
  return { i, x, zComptoir: sud ? GALERIE.z1 - 3.5 : GALERIE.z0 + 3.5, zClient: sud ? GALERIE.z1 - 5.4 : GALERIE.z0 + 5.4, sud };
});

// ---------------------------------------------------------------- Laté : le casino et le club
// Un grand hall (30 x 30 m) au sud de l'ilot, entre la Rue 9 et la Rue 12, pres du port : la porte est a l'est (Rue 12).
// Au nord le casino (machines a sous, roulette, des), au sud-est le bar, a l'ouest la scene et la piste de danse.
export const LATE = { x0: 172, x1: 202, z0: 351, z1: 381, porte: { z: 366, l: 6 }, sortie: { x: 207.5, z: 366 } };
export const dansLate = (lx, lz) => lx > LATE.x0 && lx < LATE.x1 && lz > LATE.z0 && lz < LATE.z1;
export const MACHINES_LATE = Array.from({ length: 8 }, (_, i) => ({ i, x: LATE.x0 + 3.5 + i * 2.3, z: LATE.z0 + 1.6 }));
export const TABLES_LATE = [
  { id: "pile", nom: "Pile ou face VIP", x: LATE.x0 + 7, z: LATE.z0 + 9 },
  { id: "roulette", nom: "Roulette", x: LATE.x0 + 14, z: LATE.z0 + 9 },
  { id: "des", nom: "Table de dés", x: LATE.x0 + 21, z: LATE.z0 + 9 },
];
export const BARS_LATE = [{ id: "late", nom: "Bar Laté", x: LATE.x1 - 7, z: LATE.z1 - 3.4, l: 9 }];

// ---------------------------------------------------------------- la mer (au sud de la ville)
// Une plage de sable (z de 450 a 478) borde la ville ; un chenal de 54 m s'y ouvre (le port), puis c'est la mer jusqu'a z = 1650.
// Tout est en coordonnees LOCALES de la ville (z croissant vers le sud) ; la ville et la mer ne font qu'un seul monde.
export const RIVAGE = 478;
export const CHENAL = { x0: 58, x1: 112 };
export const enMer = (lx, lz) => lz >= SUD_VILLE && lx > LOCAL.x0 && lx < LOCAL.x1;          // (C2 : la mer DE LA VILLE ; sur la carte du pays, a l'est, le sud n'est pas « la mer » : taxi permis, nage acceptee)
// les pontons (on marche dessus ; les bateaux ne les traversent pas) : { x0, x1, z0, z1, h }
export const PONTONS = [
  { id: "quai-ouest", x0: 58, x1: 63, z0: 450, z1: 548, h: 0.5 },
  { id: "quai-est", x0: 107, x1: 112, z0: 450, z1: 548, h: 0.5 },
  ...[472, 492, 512, 532].flatMap((zc, i) => [
    { id: `doigt-o${i}`, x0: 63, x1: 80, z0: zc - 0.6, z1: zc + 0.6, h: 0.45 },
    { id: `doigt-e${i}`, x0: 90, x1: 107, z0: zc - 0.6, z1: zc + 0.6, h: 0.45 },
  ]),
  { id: "quai-ile", x0: 172, x1: 206, z0: 770, z1: 776, h: 0.5 },                    // le ponton de l'ile Laté
  { id: "quai-palmes", x0: 62, x1: 76, z0: 948, z1: 953, h: 0.5 },                    // le ponton de l'ile aux Palmiers
  ...PONTONS_AEROPORT,                                                                 // la dalle de l'aeroport et sa digue
];
// les iles : un sommet, un sable, une plage qui descend dans l'eau ; (cx, cz) le centre, rLand le rayon de l'herbe, rSand celui du sable
export const ILES = [
  { id: "ile-late", nom: "Île Laté", cx: 250, cz: 815, rLand: 46, rSand: 66, pic: 0.9, plateau: 22 },     // (un plateau plat au centre : la scene et la fete)
  { id: "ile-palmes", nom: "Île aux Palmiers", cx: 90, cz: 985, rLand: 22, rSand: 36, pic: 1.1 },
  { id: "phare", nom: "Rocher du phare", cx: 355, cz: 640, rLand: 7, rSand: 12, pic: 6 },
];
// la hauteur du sol d'une ile en (lx, lz) : null hors de l'ile, negatif sous l'eau (la plage descend)
export function hauteurIle(ile, lx, lz) {
  const d = Math.hypot(lx - ile.cx, lz - ile.cz);
  if (d >= ile.rSand) return null;
  const pl = ile.plateau || 0;
  if (d <= pl) return ile.pic;
  if (d <= ile.rLand) { const k = (d - pl) / (ile.rLand - pl); return 0.25 + (ile.pic - 0.25) * (1 - k * k); }
  return 0.25 - (d - ile.rLand) / (ile.rSand - ile.rLand) * 1.15;
}
export const ponton = (lx, lz) => PONTONS.find((p) => lx >= p.x0 && lx <= p.x1 && lz >= p.z0 && lz <= p.z1) || null;
// la terre ferme de la plage du port (le chenal et le rivage a l'ouest sont de l'eau)
export const surPlage = (lx, lz) => lz >= SUD_VILLE && lz < RIVAGE && lx >= 33 && !(lx >= CHENAL.x0 && lx <= CHENAL.x1);
// de l'eau ou un bateau peut naviguer
export function eauNavigable(lx, lz) {
  if (lx < LOCAL.x0 + 2 || lx > LOCAL.x1 - 2 || lz < SUD_VILLE + 2 || lz > LOCAL.z1 - 2) return false;
  if (surPlage(lx, lz) || ponton(lx, lz)) return false;
  for (const i of ILES) { const h = hauteurIle(i, lx, lz); if (h !== null && h > -0.2) return false; }
  return true;
}
// les points d'embarquement des navettes (le bout du quai) et leur trajet sur l'eau (courbe lissee par le navigateur)
export const EMBARQUEMENTS = {
  marina: { nom: "Marina du Port", x: 109.5, z: 541 },
  ile: { nom: "Ponton de l’île Laté", x: 174, z: 773 },
};
export const TRAJET_ILE = [{ x: 109.5, z: 546 }, { x: 100, z: 575 }, { x: 108, z: 640 }, { x: 132, z: 710 }, { x: 156, z: 758 }, { x: 170, z: 773 }];
// les transports payants vers l'ile : une navette (lente, pas chere), une vedette-taxi (rapide), un yacht-taxi VIP
export const TRANSPORTS = {
  navette: { nom: "Navette maritime", emoji: "⛴️", prix: 5000, vitesse: 7, modele: "navette", texte: "Le bateau-bus du port : lent, sûr, pas cher." },
  vedette: { nom: "Vedette-taxi", emoji: "🚤", prix: 25000, vitesse: 16, modele: "vedette", texte: "Rapide : vous arrivez en vingt secondes." },
  yacht: { nom: "Yacht-taxi VIP", emoji: "🛥️", prix: 150000, vitesse: 11, modele: "yacht", texte: "Le grand confort : champagne et vue sur la mer." },
};
export const distanceTrajet = (trajet = TRAJET_ILE) => trajet.reduce((a, p, i) => (i ? a + Math.hypot(p.x - trajet[i - 1].x, p.z - trajet[i - 1].z) : 0), 0);

// la fete : ou l'on est « present » (le casino, et l'ile Laté dans la mer) ; x, z : coordonnees du MONDE
export function lieuFete(x, z) {
  const l = versLocal(x, z);
  if (dansLate(l.x, l.z)) return "late";
  const ile = ILES[0];
  if (Math.hypot(l.x - ile.cx, l.z - ile.cz) < ile.rSand - 4) return "ile-late";
  return null;
}
