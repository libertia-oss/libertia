// Le grand catalogue des vehicules : citadines, utilitaires, SUV, sportives, supercars, hypercars, voitures de collection
// (rares, uniques, inestimables), motos, bateaux, avions et helicopteres. Client et serveur lisent ce fichier.
//
// Regle du jeu (decision de PYO) : aucune marque ni aucun modele reel. Chaque vehicule est une creation de Libertia, mais ses
// chiffres (puissance, vitesse, 0-100, poids, production) et son PRIX sont ceux du vehicule reel dont il s'inspire,
// convertis en FCFA (1 USD ~ 600 F) : prix catalogue neuf, ou cote de collection / record aux encheres pour les pieces rares.
//
// Champs : nom, emoji, prix (F), niveau (requis pour acheter), sorte (voiture | moto | bateau | air), code (code d'activite
// envoye au reseau : 41-99 voitures, 100-119 motos, 120-149 bateaux, 150-199 aeronefs), cat (rayon de la boutique),
// forme (silhouette 3D dessinee par le navigateur), couleur (peinture d'origine), rarete, fiche (la fiche technique),
// jeu (reglages de conduite dans le jeu, facultatif : sinon deduits de la fiche).

// ---------------------------------------------------------------- raretes et rayons
export const RARETES = {
  serie: { nom: "Série", emoji: "", ordre: 0 },
  rare: { nom: "Rare", emoji: "🔷", ordre: 1 },
  "tres-rare": { nom: "Très rare", emoji: "💠", ordre: 2 },
  unique: { nom: "Pièce unique", emoji: "👑", ordre: 3 },
  inestimable: { nom: "Inestimable", emoji: "💎", ordre: 4 },
};

// l'ordre des rayons dans les boutiques (concession : voitures et motos ; marina : bateaux ; aviation : avions et helicos)
export const CATEGORIES = {
  citadine: { nom: "Citadines & familiales", emoji: "🚗", boutique: "concession" },
  utilitaire: { nom: "Utilitaires, pick-up & camions", emoji: "🛻", boutique: "concession" },
  suv: { nom: "SUV & 4x4 de luxe", emoji: "🚙", boutique: "concession" },
  sport: { nom: "Sportives & grand tourisme", emoji: "🏁", boutique: "concession" },
  prestige: { nom: "Limousines & prestige", emoji: "🎩", boutique: "concession" },
  supercar: { nom: "Supercars", emoji: "🏎️", boutique: "concession" },
  hypercar: { nom: "Hypercars", emoji: "🚀", boutique: "concession" },
  collection: { nom: "Collection : rares, uniques, inestimables", emoji: "💎", boutique: "concession" },
  moto: { nom: "Deux-roues & motos", emoji: "🏍️", boutique: "concession" },
  bateau: { nom: "Bateaux & yachts", emoji: "🛥️", boutique: "marina" },
  avion: { nom: "Avions", emoji: "✈️", boutique: "aviation" },
  helico: { nom: "Hélicoptères & autogires", emoji: "🚁", boutique: "aviation" },
};

// le rayon des vehicules de depart (definis dans lib/jeux/vie.js)
export const CAT_DE_BASE = {
  velo: "moto", djakarta: "moto", woro: "citadine", quatre: "suv", gt: "sport", eclair: "supercar", limousine: "prestige",
  jetski: "bateau", vedette: "bateau", voilier: "bateau", yacht: "bateau", helico: "helico", jet: "avion",
};

const M = 1e6;
const MD = 1e9;

// ---------------------------------------------------------------- le catalogue
export const CATALOGUE = {
  // ======================================================== citadines & familiales
  pulsar: {
    nom: "Pulsar Mini 1.2", emoji: "🚗", prix: 7.2 * M, niveau: 4, sorte: "voiture", code: 41, cat: "citadine", forme: "citadine", couleur: "#F59E0B", rarete: "serie",
    fiche: { marque: "Pulsar", annee: 2025, origine: "Corée du Sud", moteur: "4 cylindres 1,2 L essence", ch: 84, vmax: 172, zero: 12.4, poids: 1040, places: 5, exemplaires: "grande série", texte: "La petite voiture de ville par excellence : économique, maniable, elle se gare partout dans Soléra." },
  },
  atlas: {
    nom: "Atlas Berline 2.0", emoji: "🚘", prix: 16.8 * M, niveau: 6, sorte: "voiture", code: 42, cat: "citadine", forme: "berline", couleur: "#94A3B8", rarete: "serie",
    fiche: { marque: "Atlas", annee: 2025, origine: "Japon", moteur: "4 cylindres 2,0 L hybride", ch: 196, vmax: 210, zero: 8.1, poids: 1480, places: 5, exemplaires: "grande série", texte: "La berline familiale fiable qu’on voit partout en Afrique de l’Ouest : confortable, sobre, increvable." },
  },
  coccinelle: {
    nom: "Käfer Coccinelle 1967", emoji: "🐞", prix: 15 * M, niveau: 6, sorte: "voiture", code: 43, cat: "citadine", forme: "coccinelle", couleur: "#38BDF8", rarete: "rare",
    fiche: { marque: "Käfer", annee: 1967, origine: "Allemagne", moteur: "4 cylindres à plat 1,5 L refroidi par air (arrière)", ch: 53, vmax: 125, zero: 22, poids: 820, places: 4, exemplaires: "voiture culte restaurée", texte: "La petite voiture ronde du peuple, restaurée comme neuve : un classique qui fait sourire tout le quartier." },
  },
  // ======================================================== utilitaires
  gbaka: {
    nom: "Gbaka 18 places", emoji: "🚐", prix: 21 * M, niveau: 6, sorte: "voiture", code: 44, cat: "utilitaire", forme: "fichier", fichier: "van", longueur: 5.6, couleur: "#16A34A", rarete: "serie",
    fiche: { marque: "Sahel Auto", annee: 2024, origine: "Japon (assemblé à Abidjan)", moteur: "4 cylindres 2,8 L diesel", ch: 150, vmax: 160, zero: 15.5, poids: 2350, places: 18, exemplaires: "grande série", texte: "Le minibus des lignes de quartier : 18 places, porte coulissante, et l’apprenti qui crie la destination." },
    jeu: { mu: 0.9 },
  },
  sahelpickup: {
    nom: "Sahel Pick-up 4x4 double cabine", emoji: "🛻", prix: 24 * M, niveau: 7, sorte: "voiture", code: 45, cat: "utilitaire", forme: "pickup", couleur: "#F8FAFC", rarete: "serie",
    fiche: { marque: "Sahel Auto", annee: 2025, origine: "Thaïlande", moteur: "4 cylindres 2,8 L turbo diesel", ch: 204, vmax: 175, zero: 10.2, poids: 2100, places: 5, exemplaires: "grande série", texte: "Le pick-up qui ne craint ni la latérite ni les pistes : benne d’une tonne, 4 roues motrices, garde au sol haute." },
  },
  titan: {
    nom: "Titan Porteur 6x4", emoji: "🚚", prix: 72 * M, niveau: 9, sorte: "voiture", code: 46, cat: "utilitaire", forme: "fichier", fichier: "truck", longueur: 7, couleur: "#DC2626", rarete: "serie",
    fiche: { marque: "Titan", annee: 2024, origine: "Suède", moteur: "6 cylindres 13 L diesel", ch: 500, vmax: 110, zero: 30, poids: 9800, places: 2, exemplaires: "grande série", texte: "Le camion porteur des chantiers et du port : lourd, lent à lancer, mais rien ne l’arrête." },
    jeu: { vmax: 32, mu: 0.85 },
  },
  // ======================================================== SUV & 4x4 de luxe
  highland: {
    nom: "Highland Sovereign V8", emoji: "🚙", prix: 108 * M, niveau: 14, sorte: "voiture", code: 47, cat: "suv", forme: "suv", couleur: "#1F2937", rarete: "serie",
    fiche: { marque: "Highland", annee: 2025, origine: "Royaume-Uni", moteur: "V8 4,4 L biturbo", ch: 530, vmax: 250, zero: 4.6, poids: 2600, places: 5, exemplaires: "série", texte: "Le grand SUV britannique de la haute société : suspension pneumatique, cuir partout, aussi à l’aise en ville qu’en brousse." },
  },
  montagnard: {
    nom: "Montagnard G8 Biturbo", emoji: "🚙", prix: 120 * M, niveau: 15, sorte: "voiture", code: 48, cat: "suv", forme: "suvcarre", couleur: "#0F172A", rarete: "serie",
    fiche: { marque: "Montagnard", annee: 2025, origine: "Allemagne / Autriche", moteur: "V8 4,0 L biturbo", ch: 585, vmax: 240, zero: 4.4, poids: 2560, places: 5, exemplaires: "série", texte: "Le 4x4 « cube » militaire devenu icône du luxe : trois blocages de différentiel, portières qui claquent comme un coffre-fort." },
  },
  bisonte: {
    nom: "Taurino Bisonte", emoji: "🐂", prix: 150 * M, niveau: 17, sorte: "voiture", code: 49, cat: "suv", forme: "suvsport", couleur: "#EAB308", rarete: "serie",
    fiche: { marque: "Taurino", annee: 2025, origine: "Italie", moteur: "V8 4,0 L biturbo hybride", ch: 800, vmax: 312, zero: 3.4, poids: 2500, places: 5, exemplaires: "série", texte: "Le « super-SUV » du constructeur au taureau : une supercar sur échasses, la plus rapide des tout-terrain." },
  },
  cumulus: {
    nom: "Albion Cumulus", emoji: "🎩", prix: 240 * M, niveau: 19, sorte: "voiture", code: 50, cat: "suv", forme: "suvluxe", couleur: "#E5E7EB", rarete: "serie",
    fiche: { marque: "Albion", annee: 2025, origine: "Royaume-Uni", moteur: "V12 6,75 L biturbo", ch: 600, vmax: 250, zero: 5.2, poids: 2750, places: 5, exemplaires: "fabriqué à la main, sur commande", texte: "Le SUV le plus luxueux du monde : portes antagonistes, ciel de toit étoilé, parapluies dans les portières." },
  },
  // ======================================================== sportives & grand tourisme
  thunder: {
    nom: "Detroit Thunder V8", emoji: "🐎", prix: 36 * M, niveau: 9, sorte: "voiture", code: 51, cat: "sport", forme: "muscle", couleur: "#2563EB", rarete: "serie",
    fiche: { marque: "Detroit Motors", annee: 2025, origine: "États-Unis", moteur: "V8 5,0 L atmosphérique", ch: 486, vmax: 250, zero: 4.6, poids: 1750, places: 4, exemplaires: "série", texte: "La « muscle car » américaine : un gros V8 qui gronde, propulsion, et des burns à chaque feu rouge." },
  },
  rennwerk: {
    nom: "Rennwerk 9X Turbo S", emoji: "🏁", prix: 138 * M, niveau: 15, sorte: "voiture", code: 52, cat: "sport", forme: "rennwerk", couleur: "#9CA3AF", rarete: "serie",
    fiche: { marque: "Rennwerk", annee: 2025, origine: "Allemagne", moteur: "6 cylindres à plat 3,8 L biturbo (arrière)", ch: 650, vmax: 330, zero: 2.7, poids: 1640, places: 4, exemplaires: "série", texte: "La sportive de tous les jours à moteur arrière : 4 roues motrices, un 0 à 100 de supercar et un coffre à l’avant." },
  },
  belmont: {
    nom: "Belmont Continental W12", emoji: "🦢", prix: 180 * M, niveau: 17, sorte: "voiture", code: 53, cat: "sport", forme: "gt", couleur: "#14532D", rarete: "serie",
    fiche: { marque: "Belmont", annee: 2024, origine: "Royaume-Uni", moteur: "W12 6,0 L biturbo", ch: 659, vmax: 335, zero: 3.6, poids: 2240, places: 4, exemplaires: "série", texte: "Le grand coupé de voyage : boiseries, cuir surpiqué, et 12 cylindres pour traverser un continent d’une traite." },
  },
  sovrano: {
    nom: "Ashford Sovrano V12", emoji: "🗡️", prix: 198 * M, niveau: 18, sorte: "voiture", code: 54, cat: "sport", forme: "gt", couleur: "#475569", rarete: "serie",
    fiche: { marque: "Ashford", annee: 2025, origine: "Royaume-Uni", moteur: "V12 5,2 L biturbo", ch: 835, vmax: 345, zero: 3.4, poids: 1800, places: 2, exemplaires: "série limitée", texte: "Le grand tourisme de l’agent secret : long capot, calandre béante, élégance britannique et brutalité d’un V12." },
  },
  felino: {
    nom: "Coventry Felino E 1961", emoji: "🐆", prix: 150 * M, niveau: 16, sorte: "voiture", code: 55, cat: "collection", forme: "classique", couleur: "#991B1B", rarete: "rare",
    fiche: { marque: "Coventry", annee: 1961, origine: "Royaume-Uni", moteur: "6 cylindres en ligne 3,8 L", ch: 265, vmax: 241, zero: 7.0, poids: 1230, places: 2, exemplaires: "environ 15 000 (première série)", texte: "Le cabriolet au capot interminable, souvent cité comme « la plus belle voiture jamais construite ». Exemplaire de concours." },
  },
  // ======================================================== limousines & prestige
  phantasm: {
    nom: "Albion Phantasm V12", emoji: "🎩", prix: 288 * M, niveau: 19, sorte: "voiture", code: 56, cat: "prestige", forme: "limo", couleur: "#111827", rarete: "serie",
    fiche: { marque: "Albion", annee: 2025, origine: "Royaume-Uni", moteur: "V12 6,75 L biturbo", ch: 571, vmax: 250, zero: 5.3, poids: 2600, places: 5, exemplaires: "fabriqué à la main, sur commande", texte: "La limousine des chefs d’État : 5,8 m, statuette sur le capot, tapis en laine d’agneau et silence de cathédrale." },
  },
  // ======================================================== supercars
  fulmine: {
    nom: "Fulmine Rosso V8", emoji: "🐎", prix: 180 * M, niveau: 18, sorte: "voiture", code: 57, cat: "supercar", forme: "supercar", couleur: "#C8102E", rarete: "serie",
    fiche: { marque: "Fulmine", annee: 2025, origine: "Italie (Maranello)", moteur: "V8 3,9 L biturbo central arrière", ch: 720, vmax: 340, zero: 2.9, poids: 1435, places: 2, exemplaires: "série", texte: "La berlinette rouge du cheval cabré : V8 central, boîte à double embrayage, et le chant qui fait se retourner toute la rue." },
  },
  tempesta: {
    nom: "Taurino Tempesta V10", emoji: "🐂", prix: 198 * M, niveau: 18, sorte: "voiture", code: 58, cat: "supercar", forme: "supercar", couleur: "#7CD100", rarete: "serie",
    fiche: { marque: "Taurino", annee: 2024, origine: "Italie (Sant’Agata)", moteur: "V10 5,2 L atmosphérique central", ch: 640, vmax: 325, zero: 2.9, poids: 1440, places: 2, exemplaires: "série", texte: "La « petite » supercar au taureau : un V10 qui hurle jusqu’à 8 500 tr/min, des lignes en coin, vert acide." },
  },
  saetta: {
    nom: "Albatros Saetta 750", emoji: "🧡", prix: 198 * M, niveau: 18, sorte: "voiture", code: 59, cat: "supercar", forme: "supercar", couleur: "#FF7A00", rarete: "serie",
    fiche: { marque: "Albatros Racing", annee: 2025, origine: "Royaume-Uni", moteur: "V8 4,0 L biturbo central", ch: 750, vmax: 332, zero: 2.8, poids: 1390, places: 2, exemplaires: "série", texte: "La supercar née de la Formule 1 : coque en carbone, portes en élytre, orange papaye." },
  },
  vortex: {
    nom: "Fulmine Vortex hybride", emoji: "⚡", prix: 315 * M, niveau: 21, sorte: "voiture", code: 60, cat: "supercar", forme: "supercar", couleur: "#9E0B1A", rarete: "serie",
    fiche: { marque: "Fulmine", annee: 2025, origine: "Italie (Maranello)", moteur: "V8 4,0 L biturbo + 3 moteurs électriques", ch: 1000, vmax: 340, zero: 2.5, poids: 1570, places: 2, exemplaires: "série", texte: "La première hybride rechargeable de la marque : 1 000 ch, 4 roues motrices, 25 km en silence total." },
  },
  furioso: {
    nom: "Taurino Furioso V12", emoji: "🐂", prix: 366 * M, niveau: 22, sorte: "voiture", code: 61, cat: "supercar", forme: "supercar", couleur: "#7C3AED", rarete: "serie",
    fiche: { marque: "Taurino", annee: 2025, origine: "Italie (Sant’Agata)", moteur: "V12 6,5 L atmosphérique + 3 moteurs électriques", ch: 1015, vmax: 350, zero: 2.5, poids: 1770, places: 2, exemplaires: "série", texte: "Le vaisseau amiral au taureau : portes en ciseaux, V12 atmosphérique hybride, la silhouette d’un avion de chasse." },
  },
  // ======================================================== hypercars
  fulcro: {
    nom: "Albatros Fulcro", emoji: "🏎️", prix: 900 * M, niveau: 25, sorte: "voiture", code: 62, cat: "hypercar", forme: "hypercar", couleur: "#FFC70F", rarete: "rare",
    fiche: { marque: "Albatros Racing", annee: 2019, origine: "Royaume-Uni", moteur: "V8 4,0 L biturbo central", ch: 800, vmax: 340, zero: 2.8, poids: 1198, places: 2, exemplaires: "500", texte: "Une voiture de course homologuée pour la route : aileron actif géant, 800 kg d’appui, vitres dans les portes pour voir le bitume." },
  },
  sauvage: {
    nom: "Volta Sauvage électrique", emoji: "🔋", prix: 1.32 * MD, niveau: 27, sorte: "voiture", code: 63, cat: "hypercar", forme: "hypercar", couleur: "#0EA5E9", rarete: "rare",
    fiche: { marque: "Volta", annee: 2023, origine: "Croatie", moteur: "4 moteurs électriques (un par roue)", ch: 1914, vmax: 412, zero: 1.85, poids: 2150, places: 2, exemplaires: "150", texte: "L’hypercar électrique record : 0 à 100 en moins de 2 secondes, chaque roue a son propre moteur." },
    jeu: { son: "electrique" },
  },
  centurion: {
    nom: "Lumière Centurion W16", emoji: "🔵", prix: 1.98 * MD, niveau: 28, sorte: "voiture", code: 64, cat: "hypercar", forme: "hypercar", couleur: "#1E3A8A", rarete: "rare",
    fiche: { marque: "Lumière", annee: 2021, origine: "France (Alsace)", moteur: "W16 8,0 L quadriturbo", ch: 1500, vmax: 420, zero: 2.4, poids: 1995, places: 2, exemplaires: "500", texte: "L’hypercar française aux 16 cylindres et 4 turbos : bicolore, calandre en fer à cheval, vitesse bridée à 420 km/h." },
  },
  zefiro: {
    nom: "Vento Zefiro V12", emoji: "🌬️", prix: 1.92 * MD, niveau: 28, sorte: "voiture", code: 65, cat: "hypercar", forme: "hypercar", couleur: "#A16207", rarete: "tres-rare",
    fiche: { marque: "Vento Atelier", annee: 2023, origine: "Italie (Modène)", moteur: "V12 6,0 L biturbo central, boîte manuelle", ch: 864, vmax: 350, zero: 3.0, poids: 1280, places: 2, exemplaires: "99", texte: "Une œuvre d’art roulante : carbone tissé à la main, quatre sorties d’échappement en grappe, chaque vis gravée du logo." },
  },
  spectre: {
    nom: "Nordvik Spectre Absolut", emoji: "👻", prix: 1.8 * MD, niveau: 28, sorte: "voiture", code: 66, cat: "hypercar", forme: "hypercar", couleur: "#F8FAFC", rarete: "tres-rare",
    fiche: { marque: "Nordvik", annee: 2023, origine: "Suède", moteur: "V8 5,0 L biturbo central (bioéthanol)", ch: 1600, vmax: 500, zero: 2.5, poids: 1390, places: 2, exemplaires: "125", texte: "La voiture conçue pour être la plus rapide du monde : 1 600 ch à l’éthanol, profil de goutte d’eau, 500 km/h théoriques." },
  },
  apice: {
    nom: "Fulmine Apice V12 hybride", emoji: "🔺", prix: 2.4 * MD, niveau: 29, sorte: "voiture", code: 67, cat: "hypercar", forme: "hypercar", couleur: "#C8102E", rarete: "tres-rare",
    fiche: { marque: "Fulmine", annee: 2014, origine: "Italie (Maranello)", moteur: "V12 6,3 L + moteur électrique (système de récupération F1)", ch: 963, vmax: 350, zero: 2.4, poids: 1255, places: 2, exemplaires: "499 (+1 offert pour une œuvre caritative)", texte: "L’hypercar ultime de la marque : vendue uniquement aux meilleurs clients, sa cote a presque triplé depuis sa sortie." },
  },
  veleno: {
    nom: "Taurino Veleno Roadster", emoji: "🐍", prix: 5 * MD, niveau: 31, sorte: "voiture", code: 68, cat: "hypercar", forme: "hypercar", couleur: "#6B7280", rarete: "tres-rare",
    fiche: { marque: "Taurino", annee: 2014, origine: "Italie (Sant’Agata)", moteur: "V12 6,5 L atmosphérique central", ch: 750, vmax: 355, zero: 2.9, poids: 1490, places: 2, exemplaires: "9", texte: "Le roadster du 50e anniversaire, sans toit, sculpté comme un prototype du Mans : un exemplaire est parti à 8,3 millions de dollars aux enchères." },
  },
  // ======================================================== collection : rares, uniques, inestimables
  albatrosf1: {
    nom: "Albatros F1 1994 (trois places)", emoji: "🏆", prix: 12.3 * MD, niveau: 33, sorte: "voiture", code: 69, cat: "collection", forme: "hypercar", couleur: "#E2E8F0", rarete: "tres-rare",
    fiche: { marque: "Albatros Racing", annee: 1994, origine: "Royaume-Uni", moteur: "V12 6,1 L atmosphérique central", ch: 627, vmax: 386, zero: 3.2, poids: 1140, places: 3, exemplaires: "106 (dont 64 de route)", texte: "La légende des années 90 : le pilote assis au centre, deux passagers en retrait, compartiment moteur doublé de feuilles d’or. Vendue 20,5 millions de dollars en 2021." },
  },
  noire: {
    nom: "Lumière Noire (pièce unique)", emoji: "🖤", prix: 11.2 * MD, niveau: 34, sorte: "voiture", code: 70, cat: "collection", forme: "hypercar", couleur: "#05070A", rarete: "unique",
    fiche: { marque: "Lumière", annee: 2019, origine: "France (Alsace)", moteur: "W16 8,0 L quadriturbo", ch: 1500, vmax: 420, zero: 2.4, poids: 1995, places: 2, exemplaires: "1", texte: "La voiture neuve la plus chère jamais vendue à sa sortie (18,7 millions de dollars) : une seule au monde, noire comme le carbone, six sorties d’échappement." },
  },
  sillage: {
    nom: "Albion Sillage (carrosserie bateau)", emoji: "⛵", prix: 16.8 * MD, niveau: 35, sorte: "voiture", code: 71, cat: "collection", forme: "speedster", couleur: "#93C5FD", rarete: "unique",
    fiche: { marque: "Albion", annee: 2021, origine: "Royaume-Uni", moteur: "V12 6,75 L biturbo", ch: 563, vmax: 250, zero: 5.0, poids: 2900, places: 4, exemplaires: "3 (chacune différente)", texte: "Un pont arrière en bois comme un yacht, qui s’ouvre en papillon sur un service à champagne et un parasol : environ 28 millions de dollars." },
  },
  atlantique: {
    nom: "Stellaire Atlantique 1936", emoji: "🌊", prix: 24 * MD, niveau: 36, sorte: "voiture", code: 72, cat: "collection", forme: "atlantique", couleur: "#1E293B", rarete: "inestimable",
    fiche: { marque: "Stellaire", annee: 1936, origine: "France", moteur: "8 cylindres en ligne 3,3 L à compresseur", ch: 200, vmax: 200, zero: 10, poids: 950, places: 2, exemplaires: "4 construites, 3 survivantes (une disparue depuis 1945)", texte: "La goutte d’eau Art déco à arête dorsale rivetée : l’une des voitures les plus précieuses de l’histoire, cotée plus de 40 millions de dollars." },
    jeu: { vmax: 42 },
  },
  leggenda: {
    nom: "Fulmine Leggenda 62 Berlinetta", emoji: "🏺", prix: 42 * MD, niveau: 38, sorte: "voiture", code: 73, cat: "collection", forme: "classique", couleur: "#B0101E", rarete: "inestimable",
    fiche: { marque: "Fulmine", annee: 1962, origine: "Italie (Maranello)", moteur: "V12 3,0 L atmosphérique, 6 carburateurs", ch: 300, vmax: 280, zero: 6.1, poids: 880, places: 2, exemplaires: "36", texte: "La berlinette de course des années 60, Graal des collectionneurs : un exemplaire s’est échangé 70 millions de dollars. On ne la vend qu’à ceux que les autres propriétaires acceptent." },
  },
  fleche: {
    nom: "Argent Flèche 1955 Coupé", emoji: "🥈", prix: 85.8 * MD, niveau: 40, sorte: "voiture", code: 74, cat: "collection", forme: "fleche", couleur: "#C0C6CF", rarete: "inestimable",
    fiche: { marque: "Argent", annee: 1955, origine: "Allemagne", moteur: "8 cylindres en ligne 3,0 L à injection (voiture de course)", ch: 310, vmax: 290, zero: 7.0, poids: 1117, places: 2, exemplaires: "2", texte: "La voiture la plus chère jamais vendue : 143 millions de dollars (2022). Une voiture de course carrossée en coupé, portes papillon, gris argent." },
  },
  // ======================================================== deux-roues & motos
  riviera: {
    nom: "Scooter Riviera 125", emoji: "🛵", prix: 3 * M, niveau: 2, sorte: "moto", code: 100, cat: "moto", forme: "scooter", couleur: "#A7F3D0", rarete: "serie",
    fiche: { marque: "Riviera", annee: 2025, origine: "Italie", moteur: "monocylindre 125 cm³", ch: 12, vmax: 95, zero: 13, poids: 130, places: 2, exemplaires: "grande série", texte: "Le scooter rétro aux formes rondes : idéal pour se faufiler entre les gbakas aux heures de pointe." },
  },
  trail: {
    nom: "Trail Sahel 450", emoji: "🏍️", prix: 6 * M, niveau: 4, sorte: "moto", code: 101, cat: "moto", forme: "trail", couleur: "#EA580C", rarete: "serie",
    fiche: { marque: "Sahel Moto", annee: 2025, origine: "Autriche", moteur: "monocylindre 450 cm³", ch: 42, vmax: 150, zero: 5.5, poids: 140, places: 1, exemplaires: "série", texte: "La moto des rallyes-raids du désert : grand débattement, pneus à crampons, réservoir énorme." },
  },
  ironeagle: {
    nom: "Iron Eagle 1900 Custom", emoji: "🦅", prix: 18 * M, niveau: 9, sorte: "moto", code: 102, cat: "moto", forme: "cruiser", couleur: "#111827", rarete: "serie",
    fiche: { marque: "Iron Eagle", annee: 2025, origine: "États-Unis", moteur: "V2 1 900 cm³", ch: 105, vmax: 180, zero: 4.5, poids: 340, places: 2, exemplaires: "série", texte: "Le gros cruiser américain : guidon haut, chromes partout, et le « potato-potato » du V-twin." },
  },
  corsaro: {
    nom: "Corsaro V4 R", emoji: "🏍️", prix: 27 * M, niveau: 11, sorte: "moto", code: 103, cat: "moto", forme: "sportive", couleur: "#DC2626", rarete: "serie",
    fiche: { marque: "Corsaro", annee: 2025, origine: "Italie (Bologne)", moteur: "V4 1 000 cm³", ch: 218, vmax: 305, zero: 2.8, poids: 193, places: 1, exemplaires: "série", texte: "La superbike italienne dérivée du championnat du monde : ailerons aérodynamiques, électronique de course." },
  },
  kuro: {
    nom: "Kuro H2 compressée", emoji: "🥷", prix: 34 * M, niveau: 13, sorte: "moto", code: 104, cat: "moto", forme: "hyper", couleur: "#0F172A", rarete: "rare",
    fiche: { marque: "Kuro", annee: 2024, origine: "Japon", moteur: "4 cylindres 998 cm³ à compresseur", ch: 310, vmax: 400, zero: 2.5, poids: 216, places: 1, exemplaires: "série limitée (version piste)", texte: "La seule moto de série à compresseur : 310 ch dans sa version piste, plus de 400 km/h atteints sur un pont en Turquie." },
  },
  sabrenoir: {
    nom: "Sabre Noir 1951", emoji: "⚔️", prix: 560 * M, niveau: 23, sorte: "moto", code: 105, cat: "collection", forme: "classiquemoto", couleur: "#0B0B0B", rarete: "tres-rare",
    fiche: { marque: "Sabre", annee: 1951, origine: "Royaume-Uni", moteur: "V2 998 cm³", ch: 70, vmax: 241, zero: 6, poids: 172, places: 1, exemplaires: "31", texte: "La moto de série la plus rapide de son époque, record du monde de vitesse : l’une d’elles a été vendue 929 000 dollars." },
  },
  faucon: {
    nom: "Faucon d’Acier Fighter (pièce unique)", emoji: "🦾", prix: 6.6 * MD, niveau: 32, sorte: "moto", code: 106, cat: "collection", forme: "fighter", couleur: "#9CA3AF", rarete: "unique",
    fiche: { marque: "Faucon d’Acier", annee: 2018, origine: "États-Unis", moteur: "V2 2 000 cm³ en aluminium usiné", ch: 120, vmax: 305, zero: 3.0, poids: 238, places: 1, exemplaires: "1 (la dernière d’une série de 45)", texte: "La moto la plus chère jamais vendue (11 millions de dollars) : cadre et réservoir taillés dans des blocs d’aluminium brut, numérotée 45/45." },
  },
  // ======================================================== bateaux & yachts (a la marina)
  pirogue: {
    nom: "Pirogue à moteur", emoji: "🛶", prix: 0.9 * M, niveau: 2, sorte: "bateau", code: 120, cat: "bateau", forme: "pirogue", couleur: "#F59E0B", rarete: "serie",
    fiche: { marque: "Chantier de la lagune", annee: 2025, origine: "Côte d’Ivoire", moteur: "hors-bord 15 ch", ch: 15, vmax: 35, longueur: "9 m", places: 8, exemplaires: "fabriquée à la main", texte: "La pirogue en bois peinte de couleurs vives, comme celles des pêcheurs de la lagune : stable, increvable, et pas chère." },
    jeu: { pont: 0.35, barre: -3.6, masse: 600, vmax: 9.5, acc: 2.4, virage: 0.9, longueur: 9, rayon: 1.6, tirant: 0.25, son: "moto", tangage: 0.06 },
  },
  acajou: {
    nom: "Riviera Acajou 1968 (runabout)", emoji: "🪵", prix: 600 * M, niveau: 20, sorte: "bateau", code: 121, cat: "bateau", forme: "runabout", couleur: "#7C2D12", rarete: "rare",
    fiche: { marque: "Riviera Nautica", annee: 1968, origine: "Italie (lac d’Iseo)", moteur: "2 V8 de 350 ch", ch: 700, vmax: 83, longueur: "8,8 m", places: 8, exemplaires: "quelques centaines, restaurés pièce par pièce", texte: "Le runabout en acajou verni des stars de la Riviera des années 60 : 22 couches de vernis, banquette arrière en bain de soleil." },
    jeu: { pont: 0.9, barre: 0.6, masse: 2300, vmax: 23, acc: 6, virage: 1.2, longueur: 8.8, rayon: 2.2, tirant: 0.3, son: "sport", tangage: 0.15 },
  },
  catamaran: {
    nom: "Catamaran Alizé 55", emoji: "⛵", prix: 960 * M, niveau: 21, sorte: "bateau", code: 122, cat: "bateau", forme: "catamaran", couleur: "#F8FAFC", rarete: "serie",
    fiche: { marque: "Alizé", annee: 2025, origine: "France", moteur: "voiles + 2 diesels de 80 ch", ch: 160, vmax: 22, longueur: "16,8 m", places: 12, exemplaires: "série", texte: "Le catamaran de croisière : deux coques, un immense carré vitré, un trampoline à l’avant pour bronzer au-dessus des vagues." },
    jeu: { pont: 1.5, barre: -4.5, masse: 22000, vmax: 10, acc: 1.5, virage: 0.5, longueur: 16.8, rayon: 4.5, tirant: 0.6, son: null, tangage: 0.03 },
  },
  offshore: {
    nom: "Fusée 50 Offshore", emoji: "🚀", prix: 1.5 * MD, niveau: 22, sorte: "bateau", code: 123, cat: "bateau", forme: "offshore", couleur: "#E11D48", rarete: "rare",
    fiche: { marque: "Fusée Marine", annee: 2024, origine: "États-Unis (Miami)", moteur: "4 moteurs hors-bord V12 de 600 ch", ch: 2400, vmax: 145, longueur: "15,2 m", places: 6, exemplaires: "série limitée", texte: "La « cigarette » des courses offshore : coque en V profond, quatre hors-bord géants, elle décolle sur les vagues." },
    jeu: { pont: 0.95, barre: -0.4, masse: 9000, vmax: 34, acc: 8, virage: 1.0, longueur: 15.2, rayon: 3, tirant: 0.35, son: "sport", tangage: 0.22 },
  },
  foiler: {
    nom: "Foiler Coupe des Océans", emoji: "🪽", prix: 7.2 * MD, niveau: 30, sorte: "bateau", code: 124, cat: "bateau", forme: "foiler", couleur: "#111827", rarete: "tres-rare",
    fiche: { marque: "Défi Océan", annee: 2024, origine: "Nouvelle-Zélande", moteur: "aile rigide de 26 m (sans moteur)", ch: 0, vmax: 100, longueur: "22,8 m", places: 8, exemplaires: "une poignée par génération de la Coupe", texte: "Le monocoque volant des grandes régates : il s’élève sur ses foils et file à plus de 50 nœuds sans un bruit." },
    jeu: { pont: 1.2, barre: -6, masse: 7500, vmax: 27, acc: 4, virage: 0.7, longueur: 22.8, rayon: 3.5, tirant: 0.5, son: null, tangage: 0.05 },
  },
  horizon: {
    nom: "Superyacht Horizon 70 m", emoji: "🛳️", prix: 54 * MD, niveau: 36, sorte: "bateau", code: 125, cat: "bateau", forme: "superyacht", couleur: "#F8FAFC", rarete: "rare",
    fiche: { marque: "Chantiers Horizon", annee: 2023, origine: "Pays-Bas", moteur: "2 diesels de 2 600 ch", ch: 5200, vmax: 31, longueur: "70 m", places: "12 invités, 18 membres d’équipage", exemplaires: "construit sur commande", texte: "Cinq ponts, héliport, piscine à débordement, cinéma, garage à jet-skis : un hôtel 5 étoiles qui navigue." },
    jeu: { pont: 6.42, barre: 2.0, masse: 900000, vmax: 12, acc: 1.1, virage: 0.3, longueur: 32, rayon: 6, tirant: 1.2, son: "diesel", tangage: 0.02 },
  },
  azura: {
    nom: "Gigayacht Azura 180 m", emoji: "👑", prix: 360 * MD, niveau: 40, sorte: "bateau", code: 126, cat: "bateau", forme: "gigayacht", couleur: "#F1F5F9", rarete: "inestimable",
    fiche: { marque: "Chantiers Horizon", annee: 2013, origine: "Allemagne", moteur: "2 turbines à gaz + 2 diesels (94 000 ch)", ch: 94000, vmax: 59, longueur: "180 m", places: "36 invités, 80 membres d’équipage", exemplaires: "1", texte: "Le plus long yacht privé du monde, d’une valeur estimée à 600 millions de dollars : une ville flottante blanche et vitrée, aussi rapide qu’un destroyer." },
    jeu: { pont: 5.66, barre: 9.2, masse: 5000000, vmax: 15, acc: 0.9, virage: 0.22, longueur: 42, rayon: 8, tirant: 1.6, son: "diesel", tangage: 0.015 },
  },
  // ======================================================== avions (concession, vitrine Aviation ; se sortent au hangar de l'aeroport)
  alouette: {
    nom: "Alouette 172 (avion école)", emoji: "🛩️", prix: 270 * M, niveau: 18, sorte: "air", code: 150, cat: "avion", forme: "helice", couleur: "#DC2626", rarete: "serie",
    fiche: { marque: "Alouette", annee: 2024, origine: "États-Unis", moteur: "4 cylindres à plat de 180 ch, hélice bipale", ch: 180, vmax: 230, autonomie: "1 185 km", places: 4, exemplaires: "plus de 45 000 (l’avion le plus construit de l’histoire)", texte: "L’avion à aile haute sur lequel apprennent presque tous les pilotes : simple, docile, il pardonne tout." },
    jeu: { air: "jet", vmax: 50, decollage: 24, decroche: 18, longueur: 8.3, masse: 1100 },
  },
  acro: {
    nom: "Acro 330 (voltige)", emoji: "🌀", prix: 360 * M, niveau: 19, sorte: "air", code: 151, cat: "avion", forme: "voltige", couleur: "#2563EB", rarete: "serie",
    fiche: { marque: "Acro", annee: 2023, origine: "Allemagne", moteur: "6 cylindres à plat de 315 ch, hélice tripale", ch: 315, vmax: 407, autonomie: "800 km", places: 2, exemplaires: "quelques centaines", texte: "L’avion des championnats de voltige : il tient ±10 g, tourne sur lui-même 400 degrés par seconde." },
    jeu: { air: "jet", vmax: 62, decollage: 26, decroche: 20, longueur: 7, masse: 700, roulis: 1.6 },
  },
  pelican: {
    nom: "Pélican hydravion amphibie", emoji: "🦢", prix: 1.5 * MD, niveau: 24, sorte: "air", code: 152, cat: "avion", forme: "hydravion", couleur: "#F8FAFC", rarete: "rare",
    fiche: { marque: "Pélican", annee: 2022, origine: "Canada", moteur: "turbopropulseur de 675 ch", ch: 675, vmax: 340, autonomie: "1 700 km", places: 10, exemplaires: "série", texte: "L’avion à flotteurs qui se pose sur la lagune comme sur une piste : parfait pour rejoindre les îles." },
    jeu: { air: "jet", vmax: 55, decollage: 28, decroche: 22, longueur: 12, masse: 3600 },
  },
  faucon1940: {
    nom: "Faucon 1940 (chasseur de collection)", emoji: "🎖️", prix: 2.1 * MD, niveau: 27, sorte: "air", code: 153, cat: "avion", forme: "warbird", couleur: "#4D7C0F", rarete: "tres-rare",
    fiche: { marque: "Faucon", annee: 1940, origine: "Royaume-Uni", moteur: "V12 27 L de 1 470 ch, hélice quadripale", ch: 1470, vmax: 595, autonomie: "760 km", places: 1, exemplaires: "une cinquantaine encore en état de vol", texte: "Le chasseur à ailes elliptiques de la Seconde Guerre mondiale, désarmé et restauré pour les meetings aériens : le son de son V12 est inoubliable." },
    jeu: { air: "jet", vmax: 80, decollage: 32, decroche: 24, longueur: 9.1, masse: 3000, roulis: 1.3 },
  },
  king: {
    nom: "King Turbo 350 (bimoteur d’affaires)", emoji: "👔", prix: 4.8 * MD, niveau: 28, sorte: "air", code: 154, cat: "avion", forme: "turboprop", couleur: "#1D4ED8", rarete: "serie",
    fiche: { marque: "King Aviation", annee: 2024, origine: "États-Unis", moteur: "2 turbopropulseurs de 1 050 ch", ch: 2100, vmax: 578, autonomie: "3 300 km", places: 11, exemplaires: "série", texte: "Le bimoteur d’affaires qui se pose sur des pistes courtes et en latérite : l’avion des patrons et des médecins volants." },
    jeu: { air: "jet", vmax: 72, decollage: 32, decroche: 25, longueur: 14.2, masse: 6800 },
  },
  stratos: {
    nom: "Stratos 7000 (jet ultra-long-courrier)", emoji: "🌍", prix: 46.8 * MD, niveau: 37, sorte: "air", code: 155, cat: "avion", forme: "jetlong", couleur: "#0F172A", rarete: "serie",
    fiche: { marque: "Stratos", annee: 2024, origine: "États-Unis", moteur: "2 turboréacteurs de 8 400 kgf", ch: 0, vmax: 982, autonomie: "13 900 km", places: 19, exemplaires: "sur commande", texte: "Le jet privé le plus spacieux : quatre salons, une chambre, une douche, et Abidjan–Tokyo sans escale." },
    jeu: { air: "jet", vmax: 92, decollage: 40, decroche: 32, longueur: 18, masse: 35000 },
  },
  jumbo: {
    nom: "Jumbo VIP quadriréacteur", emoji: "🛫", prix: 390 * MD, niveau: 40, sorte: "air", code: 156, cat: "avion", forme: "ligne", couleur: "#F8FAFC", rarete: "tres-rare",
    fiche: { marque: "Stratos", annee: 2017, origine: "États-Unis", moteur: "4 turboréacteurs de 30 000 kgf", ch: 0, vmax: 988, autonomie: "15 000 km", places: "jusqu’à 100 invités", exemplaires: "une dizaine en version VIP", texte: "Un avion de ligne à double pont transformé en palais volant : suite présidentielle, salle à manger, salle de réunion. Environ 650 millions de dollars avec l’aménagement." },
    jeu: { air: "jet", vmax: 90, decollage: 45, decroche: 36, longueur: 34, masse: 300000, roulis: 0.6 },
  },
  concordia: {
    nom: "Concordia Mach 2 (supersonique)", emoji: "🦅", prix: 450 * MD, niveau: 40, sorte: "air", code: 157, cat: "avion", forme: "supersonique", couleur: "#F8FAFC", rarete: "inestimable",
    fiche: { marque: "Concordia", annee: 1976, origine: "France / Royaume-Uni", moteur: "4 turboréacteurs à postcombustion", ch: 0, vmax: 2180, autonomie: "7 200 km", places: 100, exemplaires: "20 construits, tous retirés du service en 2003", texte: "L’avion de ligne supersonique : Paris–New York en 3 h 30 à deux fois la vitesse du son, nez basculant. Aucun n’est à vendre : celui-ci est le seul en état de vol." },
    jeu: { air: "jet", vmax: 110, decollage: 50, decroche: 40, longueur: 30, masse: 180000, roulis: 0.7 },
  },
  // ======================================================== helicopteres & autogires
  gyro: {
    nom: "Autogire Gyro Vent", emoji: "🌪️", prix: 72 * M, niveau: 12, sorte: "air", code: 170, cat: "helico", forme: "autogire", couleur: "#F59E0B", rarete: "serie",
    fiche: { marque: "Gyro Vent", annee: 2024, origine: "Allemagne", moteur: "4 cylindres de 115 ch, hélice propulsive", ch: 115, vmax: 185, autonomie: "600 km", places: 2, exemplaires: "série", texte: "L’autogire : un rotor libre qui tourne avec le vent et une hélice qui pousse. Le plaisir de voler les cheveux au vent, pour pas cher." },
    jeu: { air: "helico", vmax: 30, longueur: 5, masse: 450 },
  },
  libellule: {
    nom: "Libellule R2 (hélico biplace)", emoji: "🪰", prix: 210 * M, niveau: 16, sorte: "air", code: 171, cat: "helico", forme: "helileger", couleur: "#F8FAFC", rarete: "serie",
    fiche: { marque: "Libellule", annee: 2024, origine: "États-Unis", moteur: "4 cylindres à plat de 145 ch", ch: 145, vmax: 189, autonomie: "385 km", places: 2, exemplaires: "plus de 4 800", texte: "Le petit hélicoptère d’école à bulle transparente : léger, nerveux, on voit ses pieds au-dessus des toits." },
    jeu: { air: "helico", vmax: 34, longueur: 6.3, masse: 620 },
  },
  aigle: {
    nom: "Aigle Royal VIP (biturbine)", emoji: "🦅", prix: 12 * MD, niveau: 33, sorte: "air", code: 172, cat: "helico", forme: "helivip", couleur: "#0F172A", rarete: "rare",
    fiche: { marque: "Aigle", annee: 2024, origine: "Italie / France", moteur: "2 turbines de 1 100 ch, rotor à 5 pales", ch: 2200, vmax: 310, autonomie: "1 060 km", places: 8, exemplaires: "sur commande", texte: "L’hélicoptère des chefs d’entreprise et des présidents : cabine en cuir, train rentrant, il passe d’un toit d’Abidjan à l’autre en silence." },
    jeu: { air: "helico", vmax: 46, longueur: 13.5, masse: 6400 },
  },
};

// ---------------------------------------------------------------- aides
export const LUXE_PAR_CODE = Object.fromEntries(Object.entries(CATALOGUE).map(([k, d]) => [d.code, k]));
export const francsCourt = (n) => (n >= 1e9 ? `${(n / 1e9).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} Md F` : n >= 1e6 ? `${(n / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M F` : `${Math.round(n).toLocaleString("fr-FR")} F`);

// Les reglages de conduite d'une voiture ou d'une moto, deduits de sa fiche (le navigateur les lit : villa-client/conduite.js).
// Vitesse de pointe ramenee a l'echelle des rues de Soléra (la Sportive GT plafonne a 70 m/s, l'Eclair a 80).
export function reglagesRoute(k) {
  const d = CATALOGUE[k];
  if (!d || (d.sorte !== "voiture" && d.sorte !== "moto")) return null;
  const F = d.fiche;
  const J = d.jeu || {};
  const moto = d.sorte === "moto";
  const longueur = J.longueur || d.longueur || LONGUEURS_FORME[d.forme] || 4.5;
  const masse = F.poids || 1400;
  const vmax = J.vmax || Math.max(moto ? 22 : 30, Math.min(95, (F.vmax / 3.6) * 0.72));
  const accel = Math.min(14, 27.8 / Math.max(1.8, F.zero || 8) * 1.15);
  const sport = ["supercar", "hypercar"].includes(d.forme) || F.ch >= 500;
  return {
    nom: d.nom, fichier: d.fichier || null, code: d.code, masse,
    a: moto ? 0.68 : longueur * 0.29, b: moto ? 0.72 : longueur * 0.31,
    mu: J.mu || (moto ? 0.95 : sport ? 1.22 : d.cat === "suv" || d.cat === "utilitaire" ? 0.95 : 1.05),
    raideur: moto ? 9500 : sport ? 78000 : 62000,
    force: Math.round(Math.min(moto ? 4200 : 19000, masse * accel)),
    puissance: Math.round(Math.min(moto ? 260 : 1900, F.ch) * 745 * 0.9),
    vmax, frein: Math.round(masse * (sport ? 11 : 9)), longueur,
    son: J.son || (moto ? "moto" : F.moteur?.includes("électrique") && !F.moteur?.includes("V") ? "electrique" : sport || F.ch >= 400 ? "sport" : /diesel/.test(F.moteur || "") ? "diesel" : "ville"),
    deuxRoues: moto || undefined, forme: d.forme,
  };
}
const LONGUEURS_FORME = {
  citadine: 3.9, berline: 4.8, coccinelle: 4.1, pickup: 5.3, suv: 5.0, suvcarre: 4.9, suvsport: 5.1, suvluxe: 5.35, muscle: 4.8, rennwerk: 4.55, gt: 4.85,
  classique: 4.45, limo: 5.8, supercar: 4.6, hypercar: 4.7, speedster: 5.9, atlantique: 4.6, fleche: 4.4,
  scooter: 1.8, trail: 2.2, cruiser: 2.45, sportive: 2.1, hyper: 2.1, classiquemoto: 2.2, fighter: 2.3,
};

// ---------------------------------------------------------------- la personnalisation (l'atelier du garage de Soléra)
// Comme un atelier de tuning : peinture (couleur + finition), jantes, vitres teintees, neons sous la caisse, kit aileron,
// plaque personnalisee. Le serveur valide et fait payer (villa-serveur/ville-garage.js) ; le navigateur dessine.
export const FINITIONS = {
  brillant: { nom: "Vernis brillant", coef: 1 },
  metal: { nom: "Métallisé", coef: 1.4 },
  nacre: { nom: "Nacré (reflets changeants)", coef: 2.2 },
  mat: { nom: "Mat", coef: 1.8 },
  chrome: { nom: "Chrome miroir", coef: 4 },
};
// le nuancier : les teintes d'usine des grandes marques (rouge course, jaune, vert acide, bleu nuit...) et les classiques
export const NUANCIER = [
  ["Rouge course", "#C8102E"], ["Rouge sang", "#7A0A12"], ["Orange papaye", "#FF7A00"], ["Jaune soleil", "#FFC70F"], ["Vert acide", "#7CD100"],
  ["Vert anglais", "#0F3D2A"], ["Bleu électrique", "#0057FF"], ["Bleu nuit", "#0B1838"], ["Bleu ciel", "#5FB7E8"], ["Violet", "#5B1FA6"],
  ["Rose", "#FF4FA3"], ["Blanc nacré", "#F3F1EA"], ["Argent", "#B9BEC5"], ["Gris graphite", "#3A3F46"], ["Noir profond", "#08090B"],
  ["Or champagne", "#C9A85A"], ["Bordeaux", "#4E0E1C"], ["Turquoise", "#00A9A5"], ["Sable", "#C8B08A"], ["Bronze", "#8C5A2B"],
];
export const COULEURS_JANTES = [["Argent", "#C9CED6"], ["Noir", "#15171A"], ["Or", "#C9A54A"], ["Bronze", "#7A5532"], ["Carbone", "#2A2D33"], ["Blanc", "#F2F2F2"], ["Rouge", "#C8102E"], ["Bleu", "#1D4ED8"]];
export const NEONS = [["Aucun", null], ["Bleu", "#2F7BFF"], ["Violet", "#A855F7"], ["Rouge", "#FF2B2B"], ["Vert", "#22FF66"], ["Rose", "#FF3FB0"], ["Blanc", "#F5F5FF"], ["Orange", "#FF8A00"]];
export const VITRES = ["Claires", "Légères", "Foncées", "Limousine"];

// le prix d'une personnalisation : une part du prix du vehicule, entre un plancher et un plafond (un hypercar coute plus cher a repeindre)
const part = (prix, taux, mini, maxi) => Math.round(Math.max(mini, Math.min(maxi, prix * taux)) / 500) * 500;
export function prixPerso(prixVehicule, avant, apres) {
  const a = avant || {}; const b = apres || {};
  let total = 0;
  const lignes = [];
  const ajouter = (nom, n) => { if (n > 0) { lignes.push([nom, n]); total += n; } };
  if (b.peinture !== a.peinture || b.finition !== a.finition) ajouter(`Peinture (${FINITIONS[b.finition || "brillant"].nom})`, Math.round(part(prixVehicule, 0.012, 150000, 60000000) * FINITIONS[b.finition || "brillant"].coef / 500) * 500);
  if (b.jantes !== a.jantes) ajouter("Jantes", part(prixVehicule, 0.003, 60000, 15000000));
  if ((b.vitres || 0) !== (a.vitres || 0)) ajouter("Vitres teintées", 40000 * Math.max(1, b.vitres || 0));
  if ((b.neon || null) !== (a.neon || null) && b.neon) ajouter("Néons", 250000);
  if (Boolean(b.kit) !== Boolean(a.kit) && b.kit) ajouter("Kit aileron sport", part(prixVehicule, 0.006, 120000, 25000000));
  if ((b.plaque || "") !== (a.plaque || "") && b.plaque) ajouter("Plaque personnalisée", 50000);
  return { total, lignes };
}

// nettoie une personnalisation venue du navigateur (le serveur s'en sert avant de l'enregistrer)
const HEX = /^#[0-9A-Fa-f]{6}$/;
export function normaliserPerso(p) {
  const x = p && typeof p === "object" ? p : {};
  const r = {};
  if (HEX.test(x.peinture || "")) r.peinture = x.peinture.toUpperCase();
  r.finition = FINITIONS[x.finition] ? x.finition : "brillant";
  if (HEX.test(x.jantes || "")) r.jantes = x.jantes.toUpperCase();
  r.vitres = Math.max(0, Math.min(3, Math.round(Number(x.vitres) || 0)));
  if (HEX.test(x.neon || "")) r.neon = x.neon.toUpperCase();
  if (x.kit) r.kit = true;
  const plaque = String(x.plaque || "").toUpperCase().replace(/[^A-Z0-9 -]/g, "").trim().slice(0, 8);
  if (plaque) r.plaque = plaque;
  return r;
}
// les vehicules qu'on peut personnaliser a l'atelier : les voitures et motos dessinees par le jeu (le catalogue et la limousine)
export const personnalisable = (k) => Boolean(CATALOGUE[k] && (CATALOGUE[k].sorte === "voiture" || CATALOGUE[k].sorte === "moto") && CATALOGUE[k].forme !== "fichier") || k === "limousine";
