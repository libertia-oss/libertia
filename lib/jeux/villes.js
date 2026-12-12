// Les quatre villes du jeu, une par continent. Le MEME fichier sert au navigateur (theme, noms, menus) et au serveur
// (prix, metiers, billets d'avion). Les noms et les lieux sont INVENTES : aucune marque, aucun lieu protege.
//
// Toutes les villes partagent le meme gabarit de plan (grille de rues, ilots, lieux numerotes) : ce sont les identifiants
// de lib/jeux/ville.js (« marche », « chu », « gare »...). Chaque ville les rebaptise, les habille (facades, sol, ciel),
// leur donne son climat et sa cuisine, et ses propres metiers. Le serveur ne mute JAMAIS de module global : plusieurs
// villes peuvent partager la meme isolate, donc tout passe par ces tables en lecture seule.
//
// Un Durable Object par ville (et par salle, voir lib/salles.js) : joueurs, argent, maisons et classements sont separes.
// Afrique = Soléra = la ville d'origine : ses salles gardent leurs noms (« villa », « villa-2 »), aucun compte n'est touche.
import { METIERS as METIERS_BASE } from "./competences.js";
import { PAYS, ORDRE_PAYS } from "./pays.js";

export const VILLE_PAR_DEFAUT = "afrique";
// les capitales d'abord (les quatre villes d'origine, ids inchanges), puis les autres villes de chaque pays
export const ORDRE = ["afrique", "neige", "asie", "ameriques", "sanbara", "fjordhavn", "ryuzan", "sierra"];

export const VILLES = {
  afrique: {
    id: "afrique", plan: "v1", pays: "akwabie", base: "afrique", nom: "Soléra", continent: "Afrique", emoji: "🌍", slogan: "La lagune, le marché, la musique : la ville d’origine.",
    climat: "tropical", prix: 1, decalageH: 0,
    monnaie: { nom: "franc de Soléra", symbole: "F", parF: 1 },
    ambiance: "Chaleur douce, lagune, maquis et musique.", musique: "des rythmes d’Afrique de l’Ouest et centrale",
    rues: null, avenues: null, lieux: {},
    couleurs: { accent: "#F59E0B" },
  },
  neige: {
    id: "neige", plan: "v1", pays: "norvalie", base: "neige", nom: "Givrelac", continent: "Europe du Nord", emoji: "❄️", slogan: "Neige, lacs gelés et cheminées qui fument.",
    climat: "neige", prix: 1.35, decalageH: 1,
    monnaie: { nom: "couronne de givre", symbole: "cg", parF: 0.1 },             // 1 cg = 10 F
    musique: "du folk au coin du feu, des berceuses de givre et des grelots de traîneau",
    ambiance: "-8 °C. La neige tombe toute la journée et recouvre peu à peu le sol. Les lacs sont gelés : on y patine. Les voitures glissent.",
    couleurs: { accent: "#7DD3FC" },
    rues: ["Quai du lac gelé", "Rue des Sapins", "Rue du Bouleau", "Rue de la Chandeleur", "Rue des Lanternes", "Rue du Traîneau", "Rue de l’Aurore", "Boulevard des Glaciers"],
    avenues: ["Allée des Skis", "Allée du Hibou", "Allée de la Bûche", "Grand Boulevard Polaire", "Allée des Flocons", "Allée du Renne", "Allée du Brasero"],
    lieux: {
      aerogare: "Aérogare des Aurores (vols)", "gare-maritime": "Gare maritime du Lac Gelé (bateaux)", peage: "Péage de la Route d’Eurasie",
      "resto-bistro": "Café Cannelle", "resto-terrasse": "Terrasse du Brasero", "resto-grill": "Grill du Col", "resto-gala": "Table du Lac Gelé (gastronomie)",
      gare: "Gare des traîneaux de Givrelac", alaba: "Taverne du Feu de Bois", garba: "Soupes et fondues chez Maman Ingrid",
      marche: "Marché des Neiges", supermarche: "Épicerie Boréale", concession: "Concession Hiver Motors", station: "Station-service du Col",
      banque: "Mairie et banque de Givrelac", "palais-sports": "Patinoire et palais des sports", piscine: "Bains chauds du Geyser",
      culture: "Théâtre de l’Aurore", stade: "Terrain de hockey du quartier", chu: "Hôpital de Givrelac",
      esatic: "Institut du Nord (bibliothèque)", hippodrome: "Piste de traîneaux (piste cyclable)", "gare-lagunaire": "Quai du lac gelé",
      port: "Port des brise-glace", lotissement: "Lotissement des chalets (construire sa maison)", plage: "Berge du lac gelé (patinoire libre)",
      commissariat: "Commissariat de Givrelac", prison: "Maison d’arrêt de Givrelac", animalerie: "Animalerie Husky & Compagnie",
      electro: "Électro Aurore (téléphones, ordinateurs)", garage: "Garage Chaînes & Pneus (réparations)", galerie: "Galerie marchande des Lumières",
      late: "Chalet Cristal · casino et club", marina: "Marina du Lac (bateaux et motoneiges)", "ile-late": "Île Cristal (fête sur la glace)",
      "ile-palmes": "Île des Sapins", jeux: "Salle de jeux Flocon",
    },
    // la tenue : ce que l'avatar met par-dessus quand il fait froid
    tenue: { manteau: "#B91C1C", bonnet: "#F8FAFC", echarpe: "#0F766E" },
    glisse: 0.55,                                         // 0 = route seche, 1 = patinoire : la voiture derape un peu
    meteo: { flocons: 900, couverture: 0.85 },
  },
  asie: {
    id: "asie", plan: "v1", pays: "kazehon", base: "asie", nom: "Mizukaze", continent: "Asie", emoji: "🏮", slogan: "Néons, marchés de nuit et pluies de mousson.",
    climat: "mousson", prix: 0.9, decalageH: 8,
    monnaie: { nom: "lanterne", symbole: "lt", parF: 4 },                      // 1 F = 4 lt
    musique: "des gammes pentatoniques, des pulsations de néon et des cordes pincées",
    ambiance: "Chaud et humide. La mousson tombe par averses, les néons se reflètent sur le sol, les marchés de nuit ne dorment jamais.",
    couleurs: { accent: "#F43F5E" },
    rues: ["Quai de la Rivière Lune", "Ruelle des Lanternes", "Ruelle du Bambou", "Ruelle de la Carpe", "Rue des Mille Néons", "Ruelle du Thé", "Ruelle du Dragon de Papier", "Grande Avenue du Pont Rouge"],
    avenues: ["Rue du Riz Doré", "Rue des Parapluies", "Rue du Gingembre", "Avenue des Enseignes", "Rue des Cerfs-volants", "Rue du Poisson Argent", "Rue de la Pagode"],
    lieux: {
      aerogare: "Aérogare Nuage Rouge (vols)", "gare-maritime": "Gare maritime du Pont Rouge (bateaux)", peage: "Péage du Carrefour des Trois Routes",
      "resto-bistro": "Salon de thé Lune d’Encre", "resto-terrasse": "Terrasse des Lanternes", "resto-grill": "Brochettes Express", "resto-gala": "Pavillon du Pont Rouge (gastronomie)",
      gare: "Gare de la ligne Mousson", alaba: "Izakaya du Tigre Bleu (musique et karaoké)", garba: "Bouillons de nouilles Mama Linh",
      marche: "Grand marché de nuit de Mizukaze", supermarche: "Épicerie Nuit Blanche (ouvert 24 h)", concession: "Concession Éclair Motors",
      station: "Station-service du Pont Rouge", banque: "Mairie et banque de Mizukaze", "palais-sports": "Dôjo et palais des sports",
      piscine: "Bains publics de la Source", culture: "Théâtre des Ombres et des Lanternes", stade: "Terrain de sepak takraw du quartier",
      chu: "Hôpital de Mizukaze", esatic: "Académie des Lanternes (bibliothèque)", hippodrome: "Piste des cerfs-volants (piste cyclable)",
      "gare-lagunaire": "Embarcadère de la Rivière Lune", port: "Port des jonques", lotissement: "Lotissement des toits courbes (construire sa maison)",
      plage: "Berge fleurie de la rivière", commissariat: "Commissariat de Mizukaze", prison: "Maison d’arrêt de Mizukaze",
      animalerie: "Animalerie Chat Porte-Bonheur", electro: "Néo Electro (téléphones, ordinateurs)", garage: "Garage Scooter & Moteur (réparations)",
      galerie: "Galerie marchande Cent Lanternes", late: "Pavillon Jade · casino et club", marina: "Marina des Jonques (bateaux et yachts)",
      "ile-late": "Île Jade (fête sur l’eau)", "ile-palmes": "Île des Bambous", jeux: "Salle d’arcade Pixel Dragon",
    },
    glisse: 0.12,                                         // chaussee mouillee
    meteo: { pluie: 1400, mousson: true },
  },
  ameriques: {
    id: "ameriques", plan: "v1", pays: "mesaria", base: "ameriques", nom: "Rocamar", continent: "Amériques", emoji: "🌆", slogan: "Avenues géantes, gratte-ciel, désert et océan.",
    climat: "aride", prix: 1.5, decalageH: -5,
    monnaie: { nom: "roca", symbole: "rc", parF: 0.02 },                       // 1 rc = 50 F
    musique: "du blues du désert, de la country de la route et du jazz de la skyline",
    ambiance: "Ciel immense, soleil sec, poussière du désert à l’est, océan à l’ouest. Des avenues larges et des tours de verre.",
    couleurs: { accent: "#38BDF8" },
    rues: ["Boulevard de l’Océan", "Première Avenue", "Deuxième Avenue", "Troisième Avenue", "Quatrième Avenue", "Cinquième Avenue", "Sixième Avenue", "Grande Voie du Désert"],
    avenues: ["Rue Cactus", "Rue Mesa", "Rue Canyon", "Avenue des Tours", "Rue Sierra", "Rue Mirador", "Rue du Coyote"],
    lieux: {
      aerogare: "Aérogare Mirador (vols)", "gare-maritime": "Gare maritime du Pacifique (bateaux)", peage: "Péage du Pont du Détroit",
      "resto-bistro": "Diner du Soleil", "resto-terrasse": "Terrasse Sunset", "resto-grill": "Burger Route 9", "resto-gala": "Table du Mirador (gastronomie)",
      gare: "Terminal des autocars de Rocamar", alaba: "Saloon Cuivre & Cordes (musique live)", garba: "Grill du Cowboy chez Rosa",
      marche: "Marché fermier de Rocamar", supermarche: "Hypermarché Grand Horizon", concession: "Concession Route 66 Motors",
      station: "Station-service du Désert", banque: "Mairie et banque de Rocamar", "palais-sports": "Arène et palais des sports",
      piscine: "Piscine olympique du Soleil", culture: "Théâtre du Mirador", stade: "Terrain de baseball du quartier",
      chu: "Hôpital central de Rocamar", esatic: "Université de la Mesa (bibliothèque)", hippodrome: "Piste du Rodéo (piste cyclable)",
      "gare-lagunaire": "Quai de l’Océan", port: "Port de commerce", lotissement: "Lotissement des ranchs (construire sa maison)",
      plage: "Plage du Pacifique Sud (surf et volley)", commissariat: "Commissariat de Rocamar", prison: "Maison d’arrêt de Rocamar",
      animalerie: "Animalerie Ranch & Compagnie", electro: "Silicon Mesa (téléphones, ordinateurs)", garage: "Garage Hot Rod (réparations)",
      galerie: "Galerie marchande Skyline Mall", late: "Casino Étoile du Désert · club", marina: "Marina du Pacifique (bateaux et yachts)",
      "ile-late": "Île Étoile (fête sur la plage)", "ile-palmes": "Île des Pélicans", jeux: "Salle de jeux Route Arcade",
    },
    glisse: 0,
    meteo: { poussiere: 220 },
    gratteCiel: true,
  },
};

export const monnaieDe = (id) => villeDe(id).monnaie;
export const villeValide = (id) => (typeof id === "string" && Object.prototype.hasOwnProperty.call(VILLES, id) ? id : null);
export const villeDe = (id) => VILLES[villeValide(id) || VILLE_PAR_DEFAUT];
export const liste = () => ORDRE.map((id) => ({ id, nom: VILLES[id].nom, continent: VILLES[id].continent, emoji: VILLES[id].emoji, slogan: VILLES[id].slogan, pays: VILLES[id].pays }));

// L'heure locale d'une ville (le jour et la nuit suivent le fuseau de la ville).
export function heureLocale(id, maintenant = Date.now()) {
  const d = new Date(maintenant);
  const h = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 + villeDe(id).decalageH;
  return ((h % 24) + 24) % 24;
}
// Le jour de la ville : 0 = nuit, 1 = plein jour. En hiver nordique le jour est court (lever ~8 h 30, coucher ~15 h 50).
export function lumiere(id, h) {
  const [lever, coucher] = villeDe(id).climat === "neige" ? [8.6, 16.0] : [6.15, 18.35];
  if (h < lever - 0.6 || h > coucher + 0.6) return 0;
  if (h < lever + 0.6) return (h - (lever - 0.6)) / 1.2;
  if (h > coucher - 0.6) return 1 - (h - (coucher - 0.6)) / 1.2;
  return 1;
}


// ---------------------------------------------------------------- ce que chaque ville a et que les autres n'ont pas
// Quatre ilots du plan commun sont libres (aucun lieu, aucune maison a construire) : chaque ville y bati ses quartiers
// (villa-client/themes/*.js). Ici, leur DONNEE (nom, rectangle local, entree, service que l'on y rend) : le navigateur les
// ajoute au plan (carte, taxi, nom en haut de l'ecran), le serveur verifie la presence du joueur (jamais de module muté).
const quartier = (id, nom, x0, x1, z0, z1, entree, emoji, couleur, texte) => ({ id, nom, x0, x1, z0, z1, entree, type: "quartier", emoji, couleur, texte });
const PROPRES = {
  afrique: {
    lieuxPropres: [
      quartier("marche-artisans", "Marché des artisans (wax, poterie, masques)", 362, 397, 4, 92, { x: 361, z: 48 }, "🧵", "#F59E0B", "Étals de pagnes wax, de poterie et de masques sculptés : choisir un tissu sur mesure."),
      quartier("ateliers-artisans", "Cour des potières et des forgerons", 362, 397, 138, 178, { x: 361, z: 158 }, "🏺", "#C2410C", "Atelier de poterie : modeler un pot, regarder le forgeron."),
      quartier("place-baobab", "Place du Baobab (griot, contes et balafon)", 129, 156, 349, 446, { x: 142, z: 347 }, "🌳", "#16A34A", "Le griot raconte, le balafon joue : s’asseoir sous le baobab."),
      quartier("village-pecheurs", "Village des pêcheurs (fumoirs et pirogues)", 362, 397, 307, 446, { x: 361, z: 330 }, "🐟", "#0EA5E9", "Cases de chaume, fumoirs à poisson, pirogues et filets."),
      quartier("ponton", "Ponton des pirogues (pêche sur la lagune)", 12, 46, 154, 176, { x: 36, z: 165 }, "🎣", "#0284C7", "Pêcher à la ligne depuis le ponton, pirogues sur l’eau."),
      // (villes uniques) les lieux exclusifs de Soléra : themes/afrique-lieux.js
      quartier("cite-lacustre", "Cité lacustre d’Akwaba (marché flottant et pirogues)", -18, 30, 204, 262, { x: 34, z: 228 }, "🛶", "#0EA5E9", "Un village sur pilotis dans la lagune : marché flottant, pirogues, filets."),
      quartier("tour-soleil", "Tour du Soleil (belvédère et maison des griots)", -17, 6, 74, 106, { x: 34, z: 90 }, "☀️", "#F59E0B", "Le monument de Soléra : un belvédère à 34 m, la maison des griots et ses tam-tams."),
      quartier("arene-lutte", "Arène des lutteurs (tournoi et tam-tams)", 253, 303, 375, 419, { x: 278, z: 372 }, "🤼", "#B45309", "Tournoi de lutte traditionnelle, gradins de brique, tam-tams et danse."),
    ],
    services: {
      wax: { lieu: "marche-artisans", nom: "Pagne wax sur mesure au marché des artisans", emoji: "🧵", prix: 2500, besoins: { loisirs: 18, social: 8 }, xp: 12 },
      poterie: { lieu: "ateliers-artisans", nom: "Atelier de poterie des potières", emoji: "🏺", prix: 1200, besoins: { loisirs: 20, social: 6, energie: -4 }, xp: 12 },
      griot: { lieu: "place-baobab", nom: "Contes du griot sous le baobab", emoji: "📜", prix: 0, besoins: { loisirs: 18, social: 14 }, xp: 10 },
      fumoir: { lieu: "village-pecheurs", nom: "Poisson braisé au fumoir du village", emoji: "🐟", prix: 1500, besoins: { faim: 32, loisirs: 6 }, xp: 8 },
      peche: { lieu: "ponton", nom: "Pêche à la ligne depuis le ponton", emoji: "🎣", prix: 500, besoins: { loisirs: 20, energie: -4 }, xp: 10 },
      pirogue: { lieu: "cite-lacustre", nom: "Tour en pirogue sur la lagune", emoji: "🛶", prix: 1200, besoins: { loisirs: 22, social: 6, energie: -4 }, xp: 12 },
      "marche-flottant": { lieu: "cite-lacustre", nom: "Mangues et attiéké du marché flottant", emoji: "🥭", prix: 900, besoins: { faim: 26, loisirs: 6 }, xp: 5 },
      "tour-soleil": { lieu: "tour-soleil", nom: "Belvédère de la Tour du Soleil", emoji: "☀️", prix: 1500, besoins: { loisirs: 22 }, xp: 10 },
      djembe: { lieu: "tour-soleil", nom: "Atelier de djembé avec les griots", emoji: "🥁", prix: 700, besoins: { loisirs: 20, social: 10, energie: -4 }, xp: 10 },
      lutte: { lieu: "arene-lutte", nom: "Tournoi de lutte traditionnelle", emoji: "🤼", prix: 800, besoins: { loisirs: 24, social: 12 }, xp: 10 },
      "tam-tam": { lieu: "arene-lutte", nom: "Danse des tam-tams sur la place", emoji: "💃", prix: 0, besoins: { loisirs: 16, social: 16, energie: -4 }, xp: 8 },
    },
    metiers: {
      pecheur: { nom: "Pêcheur·se de la lagune", emoji: "🎣", lieu: "ponton", salaire: 600, xp: 7, pause: 60000, energie: 5, ou: "Ponton des pirogues" },
      batelier: { nom: "Batelier·ère du marché flottant", emoji: "🛶", lieu: "cite-lacustre", salaire: 610, xp: 7, pause: 60000, energie: 5, ou: "Cité lacustre d’Akwaba" },
      tambourinaire: { nom: "Tambourinaire de l’arène", emoji: "🥁", lieu: "arene-lutte", salaire: 620, xp: 7, pause: 60000, energie: 4, ou: "Arène des lutteurs" },
    },
  },
  neige: {
    lieuxPropres: [
      quartier("station-ski", "Station de ski (téléski et grande piste)", 362, 397, 4, 92, { x: 361, z: 86 }, "⛷️", "#38BDF8", "Prendre le téléski, monter en haut de la piste et descendre à ski."),
      quartier("marche-chalets", "Marché des chalets (gaufres et vin chaud)", 362, 397, 138, 178, { x: 361, z: 158 }, "🧇", "#B45309", "Gaufres, marrons chauds, sapins et lumières du marché d’hiver."),
      quartier("chalets", "Quartier des chalets (feu de camp et sauna)", 129, 156, 349, 446, { x: 142, z: 347 }, "🏔️", "#92400E", "Chalets de bois, cheminées qui fument, feu de camp et sauna."),
      quartier("patinoire", "Patinoire municipale", 362, 397, 307, 446, { x: 361, z: 330 }, "⛸️", "#7DD3FC", "Louer des patins et glisser sur la glace, musique de valse."),
      // (villes uniques) les lieux exclusifs de Givrelac : themes/neige-lieux.js
      quartier("palais-glace", "Palais de glace (trône, bar à glace, terrasse des aurores)", -17, 4, 74, 114, { x: 34, z: 90 }, "🏰", "#38BDF8", "Le monument de Givrelac : un palais de cristal sur le lac gelé, dont on visite le grand hall."),
      quartier("village-glace", "Village de pêche blanche et curling", -18, 30, 204, 262, { x: 34, z: 232 }, "🥌", "#67E8F9", "Cabanes de pêche sur la glace, deux pistes de curling et la maison de l’ours."),
      quartier("circuit-motoneige", "Circuit de motoneige", 253, 303, 375, 419, { x: 278, z: 372 }, "🛷", "#F97316", "Louer une motoneige et faire un tour de circuit dans la poudreuse."),
    ],
    services: {
      ski: { lieu: "station-ski", nom: "Descente à ski de la grande piste", emoji: "⛷️", prix: 2500, besoins: { loisirs: 28, energie: -12 }, xp: 20 },
      gaufre: { lieu: "marche-chalets", nom: "Gaufre et vin chaud au marché des chalets", emoji: "🧇", prix: 800, besoins: { faim: 22, loisirs: 6 }, xp: 5 },
      feu: { lieu: "chalets", nom: "Chocolat chaud au feu de camp", emoji: "☕", prix: 700, besoins: { energie: 22, social: 10, faim: 10 }, xp: 6 },
      sauna: { lieu: "chalets", nom: "Sauna du chalet", emoji: "🧖", prix: 1800, besoins: { hygiene: 30, energie: 12 }, xp: 8 },
      patins: { lieu: "patinoire", nom: "Patinoire : location des patins", emoji: "⛸️", prix: 900, besoins: { loisirs: 24, social: 8, energie: -8 }, xp: 14 },
      "bar-glace": { lieu: "palais-glace", nom: "Chocolat glacé au bar du Palais de glace", emoji: "🍫", prix: 900, besoins: { faim: 18, loisirs: 8 }, xp: 5 },
      trone: { lieu: "palais-glace", nom: "Trône de glace du Palais", emoji: "👑", prix: 1000, besoins: { loisirs: 20, social: 8 }, xp: 8 },
      aurores: { lieu: "palais-glace", nom: "Terrasse des aurores du Palais de glace", emoji: "🌌", prix: 1200, besoins: { loisirs: 22, energie: 6 }, xp: 10 },
      "peche-blanche": { lieu: "village-glace", nom: "Pêche blanche dans la cabane", emoji: "🎣", prix: 700, besoins: { loisirs: 20, energie: -4 }, xp: 8 },
      curling: { lieu: "village-glace", nom: "Curling sur le lac gelé", emoji: "🥌", prix: 1100, besoins: { loisirs: 24, social: 10, energie: -6 }, xp: 14 },
      motoneige: { lieu: "circuit-motoneige", nom: "Tour de circuit en motoneige", emoji: "🛷", prix: 2200, besoins: { loisirs: 30, energie: -14 }, xp: 22 },
    },
    metiers: {
      pisteur: { nom: "Pisteur·se-secouriste", emoji: "⛑️", lieu: "station-ski", salaire: 640, xp: 7, pause: 60000, energie: 5, ou: "Station de ski" },
      sculpteur: { nom: "Sculpteur·se sur glace", emoji: "🧊", lieu: "palais-glace", salaire: 640, xp: 7, pause: 60000, energie: 5, ou: "Palais de glace" },
      "guide-motoneige": { nom: "Guide de motoneige", emoji: "🛷", lieu: "circuit-motoneige", salaire: 630, xp: 7, pause: 60000, energie: 6, ou: "Circuit de motoneige" },
    },
  },
  asie: {
    lieuxPropres: [
      quartier("temples", "Quartier des temples (pagode, torii et jardin zen)", 362, 397, 4, 92, { x: 361, z: 48 }, "⛩️", "#DC2626", "Portique rouge, grand temple, pagode et jardin de pierres : prier et tirer sa fortune."),
      quartier("jardins", "Jardin des cerisiers (étang et maison de thé)", 362, 397, 138, 178, { x: 361, z: 158 }, "🌸", "#EC4899", "Étang aux carpes, pont arqué, maison de thé et lanternes flottantes."),
      quartier("marche-nuit", "Halle du marché de nuit (poissons rouges et lanternes)", 129, 156, 349, 446, { x: 142, z: 347 }, "🏮", "#F97316", "Halle aux mille lanternes : jeux de fête, brochettes, cerfs-volants."),
      quartier("ruelle-neons", "Ruelle des néons (izakayas et karaoké)", 362, 397, 307, 446, { x: 361, z: 330 }, "🍜", "#A855F7", "Une ruelle étroite sous les enseignes : ramen, saké et karaoké."),
      // (villes uniques) les lieux exclusifs de Mizukaze : themes/asie-lieux.js
      quartier("torii-flottant", "Grand Torii flottant (pavillon des danses sacrées)", -18, 4, 82, 98, { x: 34, z: 90 }, "⛩️", "#EF4444", "Le monument de Mizukaze : un portique rouge dans la rivière, au bout d’une passerelle."),
      quartier("marche-jonques", "Marché flottant des jonques et bateau-karaoké", -18, 30, 204, 262, { x: 34, z: 229 }, "🛶", "#F97316", "Étals sur un ponton, jonques amarrées, bateau-karaoké et croisière des lanternes."),
      quartier("onsen", "Onsen de la Source (bains chauds)", 253, 303, 375, 419, { x: 278, z: 372 }, "♨️", "#14B8A6", "Bains chauds de pierre sous les cerisiers, vestiaires de bois."),
    ],
    services: {
      temple: { lieu: "temples", nom: "Prière au temple et fortune (omikuji)", emoji: "⛩️", prix: 300, besoins: { loisirs: 14, energie: 6 }, xp: 8 },
      the: { lieu: "jardins", nom: "Cérémonie du thé au jardin", emoji: "🍵", prix: 1200, besoins: { energie: 15, loisirs: 14, social: 8 }, xp: 10 },
      lanterne: { lieu: "jardins", nom: "Lanterne flottante sur l’étang", emoji: "🏮", prix: 400, besoins: { loisirs: 16, social: 6 }, xp: 6 },
      "poissons-rouges": { lieu: "marche-nuit", nom: "Pêche aux poissons rouges de la fête", emoji: "🎏", prix: 500, besoins: { loisirs: 18 }, xp: 6 },
      izakaya: { lieu: "ruelle-neons", nom: "Ramen et karaoké dans la ruelle", emoji: "🍜", prix: 1500, besoins: { faim: 28, loisirs: 18, social: 14 }, xp: 10 },
      kagura: { lieu: "torii-flottant", nom: "Danse sacrée kagura au pavillon", emoji: "💃", prix: 600, besoins: { loisirs: 18, energie: 6, social: 6 }, xp: 8 },
      "karaoke-bateau": { lieu: "marche-jonques", nom: "Chanter au bateau-karaoké", emoji: "🎤", prix: 1800, besoins: { loisirs: 26, social: 16 }, xp: 12 },
      "brochettes-jonque": { lieu: "marche-jonques", nom: "Brochettes grillées du marché flottant", emoji: "🍢", prix: 900, besoins: { faim: 24, loisirs: 6 }, xp: 5 },
      croisiere: { lieu: "marche-jonques", nom: "Croisière des lanternes en jonque", emoji: "🏮", prix: 1400, besoins: { loisirs: 22, social: 8, energie: 4 }, xp: 12 },
      onsen: { lieu: "onsen", nom: "Bain à l’onsen de la Source", emoji: "♨️", prix: 1600, besoins: { hygiene: 30, energie: 20, social: 6 }, xp: 10 },
    },
    metiers: {
      jardinier: { nom: "Jardinier·ère de temple", emoji: "🌸", lieu: "temples", salaire: 600, xp: 7, pause: 60000, energie: 5, ou: "Quartier des temples" },
      "danseur-kagura": { nom: "Danseur·se de kagura", emoji: "💃", lieu: "torii-flottant", salaire: 630, xp: 7, pause: 60000, energie: 5, ou: "Grand Torii flottant" },
      "maitre-onsen": { nom: "Maître·sse d’onsen", emoji: "♨️", lieu: "onsen", salaire: 610, xp: 7, pause: 60000, energie: 4, ou: "Onsen de la Source" },
    },
  },
  ameriques: {
    lieuxPropres: [
      quartier("gratte-ciel", "Place des Tours (gratte-ciel et fontaine)", 362, 397, 4, 92, { x: 361, z: 48 }, "🏙️", "#38BDF8", "Le quartier d’affaires : tours de verre, grande fontaine, taxis jaunes."),
      quartier("observatoire", "Observatoire Skyline (ascenseur panoramique)", 362, 397, 138, 178, { x: 361, z: 158 }, "🗼", "#6366F1", "La plus haute tour : un ascenseur de verre mène à la vue sur la ville."),
      quartier("surf-park", "Plage de surf (bassin à vagues et surf shop)", 129, 156, 349, 446, { x: 142, z: 347 }, "🏄", "#0EA5E9", "Un bassin à vagues, des planches de surf, des tours de sauveteurs."),
      quartier("canyon", "Canyon des Mesas (sentier et belvédère)", 362, 397, 307, 446, { x: 361, z: 330 }, "🏜️", "#C2410C", "Un canyon de roche rouge, un sentier, un pont de corde et un belvédère."),
      // (villes uniques) les lieux exclusifs de Rocamar : themes/ameriques-lieux.js
      quartier("pier", "Pier de Rocamar (Grande roue, manège et kiosques)", -15, 33, 74, 106, { x: 34, z: 90 }, "🎡", "#F43F5E", "Le monument de Rocamar : un pier sur l’océan, sa Grande roue de 38 m, son manège et ses kiosques."),
      quartier("skate-pier", "Skatepark du Boardwalk", -12, 33, 208, 252, { x: 34, z: 229 }, "🛹", "#8B5CF6", "Un skatepark sur un ponton de la baie : bol, rails, boîtes, food-truck."),
      quartier("studios", "Studios Mirador (plateaux et cinéma en plein air)", 253, 303, 375, 419, { x: 278, z: 372 }, "🎬", "#FACC15", "Deux plateaux de tournage, un tapis rouge et un cinéma en plein air."),
    ],
    services: {
      surf: { lieu: "surf-park", nom: "Surf sur le bassin à vagues", emoji: "🏄", prix: 2500, besoins: { loisirs: 28, energie: -12 }, xp: 20 },
      ascenseur: { lieu: "observatoire", nom: "Observatoire : la vue depuis le sommet", emoji: "🏙️", prix: 1500, besoins: { loisirs: 22 }, xp: 10 },
      canyon: { lieu: "canyon", nom: "Randonnée du canyon jusqu’au belvédère", emoji: "🥾", prix: 800, besoins: { loisirs: 20, energie: -10 }, xp: 16 },
      taureau: { lieu: "canyon", nom: "Taureau mécanique du ranch", emoji: "🐂", prix: 1000, besoins: { loisirs: 22, social: 8, energie: -6 }, xp: 10 },
      "grande-roue": { lieu: "pier", nom: "Nacelle de la Grande roue du Pier", emoji: "🎡", prix: 1500, besoins: { loisirs: 22, social: 6 }, xp: 10 },
      "barbe-papa": { lieu: "pier", nom: "Barbe à papa du boardwalk", emoji: "🍭", prix: 500, besoins: { faim: 10, loisirs: 8 }, xp: 3 },
      "tir-boites": { lieu: "pier", nom: "Tir aux boîtes de conserve", emoji: "🎯", prix: 900, besoins: { loisirs: 18, social: 6 }, xp: 8 },
      skate: { lieu: "skate-pier", nom: "Session de skate au Boardwalk", emoji: "🛹", prix: 900, besoins: { loisirs: 24, energie: -10 }, xp: 14 },
      tacos: { lieu: "skate-pier", nom: "Tacos du food-truck Ruta 9", emoji: "🌮", prix: 800, besoins: { faim: 28, loisirs: 4 }, xp: 5 },
      plateau: { lieu: "studios", nom: "Visite des plateaux de tournage", emoji: "🎬", prix: 1200, besoins: { loisirs: 20, social: 6 }, xp: 10 },
      "avant-premiere": { lieu: "studios", nom: "Avant-première en plein air", emoji: "🍿", prix: 1800, besoins: { loisirs: 28, social: 12, faim: 8 }, xp: 12 },
    },
    metiers: {
      "moniteur-surf": { nom: "Moniteur·trice de surf", emoji: "🏄", lieu: "surf-park", salaire: 640, xp: 7, pause: 60000, energie: 5, ou: "Plage de surf" },
      figurant: { nom: "Figurant·e de cinéma", emoji: "🎬", lieu: "studios", salaire: 640, xp: 7, pause: 60000, energie: 5, ou: "Studios Mirador" },
      "forain-pier": { nom: "Forain·e du Pier", emoji: "🎡", lieu: "pier", salaire: 620, xp: 7, pause: 60000, energie: 5, ou: "Pier de Rocamar" },
    },
  },
};
for (const [id, p] of Object.entries(PROPRES)) Object.assign(VILLES[id], { lieuxPropres: p.lieuxPropres, servicesPropres: p.services, metiersPropres: p.metiers });

// ---------------------------------------------------------------- les quatre nouvelles villes : une par pays
// Chaque pays a une deuxieme ville, sur le MEME gabarit de plan (collisions et ids de lieux communs : le serveur n'a rien a dupliquer),
// mais autrement habillee : plus de nature, d'autres rues, d'autres quartiers, une variante de meteo. Elle herite de la capitale
// (monnaie, prix, fuseau, climat, noms de lieux communs) et surcharge ce qui la distingue. `base` = la capitale : c'est elle que lisent
// les tables indexees par ville (plats, vehicules typiques, radio, horizon) quand la nouvelle ville n'a pas la sienne.
// `roles` : quel lieu de la ville tient quel role (bijouterie, guichet de paris, ecurie, piste de quad ou de moto, stand de tir,
// hippodrome). Les activites de ces roles sont dans lib/jeux/bijoux.js, chevaux.js, hippodrome.js, courses-pays.js, stand-tir.js.
// Memes emplacements que les capitales : quatre ilots libres (A a D), le lieu de l'arene (G) et l'hippodrome du plan commun.
const QR = (id, nom, x0, x1, z0, z1, entree, emoji, couleur, texte, role) => ({ ...quartier(id, nom, x0, x1, z0, z1, entree, emoji, couleur, texte), role });
const A_ = [362, 397, 4, 92, { x: 361, z: 48 }], B_ = [362, 397, 138, 178, { x: 361, z: 158 }], C_ = [129, 156, 349, 446, { x: 142, z: 347 }];
// E3 : les emplacements propres a Sanbara (plan « sanbara », lib/jeux/plans/sanbara.js) ; remettre `plan: "v1"` pour la ville ramene
// aussi les emplacements de la capitale (PLAN_SANBARA pilote les deux). Le quartier C_ y est devenu les « Cases de l'Oasis » (maisons).
const PLAN_SANBARA = "sanbara";
const NEUF_SANBARA = PLAN_SANBARA !== "v1";
const E_SANBARA = [224, 332, 430, 447, { x: 278, z: 429 }];   // les ecuries : la bande sud de l'hippodrome
const E_FJORDHAVN = E_SANBARA;                                  // le fumoir du port : la meme bande sud de la piste
const D_ = [362, 397, 307, 446, { x: 361, z: 330 }], G_ = [253, 303, 375, 419, { x: 278, z: 372 }];
// E4 : les emplacements propres a Fjordhavn (plan « fjordhavn », lib/jeux/plans/fjordhavn.js) ; remettre `plan: "v1"` pour la ville ramene
// aussi les emplacements de la capitale (PLAN_FJORDHAVN pilote les deux). Le quartier C_ y est devenu le « Hameau des pecheurs » (maisons).
const PLAN_FJORDHAVN = "fjordhavn";
const NEUF_FJORDHAVN = PLAN_FJORDHAVN !== "v1";
// E5 : les emplacements propres a Ryuzan (plan « ryuzan », lib/jeux/plans/ryuzan.js) ; remettre `const PLAN_RYUZAN = "v1";` ramene aussi les
// emplacements de la capitale (PLAN_RYUZAN pilote les deux). Le quartier C_ y est devenu les « Terrasses de Ryuzan » (maisons).
const PLAN_RYUZAN = "ryuzan";
const NEUF_RYUZAN = PLAN_RYUZAN !== "v1";
const E_RYUZAN = E_SANBARA;                                     // les rizieres en terrasses (promenade) : la meme bande sud de la piste
// E6 : les emplacements propres a Sierra (plan « sierra », lib/jeux/plans/sierra.js) ; remettre `const PLAN_SIERRA = "v1";` ramene aussi les
// emplacements de la capitale (PLAN_SIERRA pilote les deux). Le quartier C_ y est devenu les « Haciendas de Sierra » (maisons).
const PLAN_SIERRA = "sierra";
const NEUF_SIERRA = PLAN_SIERRA !== "v1";
const E_SIERRA = E_SANBARA;                                     // le hangar de tir : la meme bande sud de la piste
const NOUVELLES = {
  sanbara: {
    plan: PLAN_SANBARA, nom: "Sanbara", slogan: "Dunes, souk et grand hippodrome : la ville des cavaliers du Sahel.",
    ambiance: "Soleil sec, vent d’harmattan, dunes dorées au bout des rues. Les cavaliers passent au trot, le souk sent le cuir et l’or.",
    musique: "des tambours du désert, du luth et des chants de caravane", couleurs: { accent: "#D97706" },
    rues: ["Quai des Dunes", "Rue du Souk", "Rue des Cavaliers", "Rue de l’Harmattan", "Rue de l’Acacia", "Rue des Caravanes", "Rue du Puits", "Grande Voie du Sahel"],
    avenues: ["Allée des Étriers", "Allée du Fennec", "Allée du Sable", "Avenue de l’Hippodrome", "Allée des Orfèvres", "Allée du Dromadaire", "Allée du Thé"],
    lieux: {
      aerogare: "Aérogare de Sanbara (vols)", "gare-maritime": "Embarcadère de la lagune sèche (bateaux)", peage: "Péage de la Piste du Sahel",
      hippodrome: "Grand hippodrome de Sanbara (courses de chevaux et paris)", marche: "Souk de Sanbara", "gare-lagunaire": "Quai de la lagune sèche",
      gare: "Gare de Sanbara (trains vers Soléra)", banque: "Mairie et banque de Sanbara", chu: "Hôpital de Sanbara", commissariat: "Commissariat de Sanbara",
      prison: "Maison d’arrêt de Sanbara", alaba: "Maquis de la Caravane (musique)", garba: "Garba chez Tantie Fanta", supermarche: "Supermarché du Sahel",
      concession: "Concession Désert Motors", station: "Station-service de la Piste", "palais-sports": "Palais des sports de Sanbara", piscine: "Piscine de l’Oasis",
      culture: "Palais des griots", stade: "Terrain de lutte du quartier", esatic: "Institut du Sahel (bibliothèque)", port: "Port des pirogues",
      lotissement: "Lotissement des cases (construire sa maison)", plage: "Berge de la lagune sèche", animalerie: "Animalerie Fennec & Compagnie",
      electro: "Électro Sahel (téléphones, ordinateurs)", garage: "Garage Sable & Moteur (réparations)", galerie: "Galerie marchande du Souk Couvert",
      late: "Oasis Club · casino", marina: "Marina de l’Oasis (bateaux)", "ile-late": "Île de l’Oasis (fête)", "ile-palmes": "Île des Dattiers", jeux: "Salle de jeux Dromadaire",
      "resto-bistro": "Café de l’Acacia", "resto-terrasse": "Terrasse des Dattiers", "resto-grill": "Grill du Fennec", "resto-gala": "Table du Caravansérail (gastronomie)",
    },
    meteo: { harmattan: true, poussiere: 160 },
    lieuxPropres: [
      QR("ecuries", "Écuries des cavaliers du Sahel (location de chevaux)", ...(NEUF_SANBARA ? E_SANBARA : A_), "🐎", "#B45309", "Louer un cheval du Sahel et partir au pas, au trot ou au galop dans toute la ville.", "ecurie"),
      QR("souk-orfevres", "Souk des orfèvres (or et perles)", ...B_, "💎", "#F59E0B", "Vitrines d’or, de perles et d’ambre : choisir un bijou qui se porte.", "bijouterie"),
      QR("place-puits", "Place du Puits (thé à la menthe et conteurs)", ...(NEUF_SANBARA ? A_ : C_), "🍵", "#16A34A", "Le thé se verse de haut, les conteurs racontent la caravane."),
      QR("dunes-quad", "Dunes de Sanbara (piste de quad)", ...D_, "🏍️", "#EA580C", "Louer un quad et courir les tours de la piste dans le sable.", "quad"),
      QR("caravanserail", "Caravansérail (étape des caravanes)", ...G_, "🐪", "#92400E", "Une cour à arcades, des dromadaires qui se reposent, des marchands de voyage."),
    ],
    services: {
      "the-menthe": { lieu: "place-puits", nom: "Thé à la menthe sous les acacias", emoji: "🍵", prix: 600, besoins: { energie: 14, social: 10, loisirs: 6 }, xp: 5 },
      conteur: { lieu: "place-puits", nom: "Conte de la grande caravane", emoji: "📜", prix: 0, besoins: { loisirs: 16, social: 12 }, xp: 8 },
      dromadaire: { lieu: "caravanserail", nom: "Tour de dromadaire dans la cour", emoji: "🐪", prix: 900, besoins: { loisirs: 22, social: 6 }, xp: 8 },
      couscous: { lieu: "caravanserail", nom: "Couscous de l’étape", emoji: "🍲", prix: 1100, besoins: { faim: 34, loisirs: 4 }, xp: 5 },
    },
    metiers: { palefrenier: { nom: "Palefrenier·ère des écuries", emoji: "🐎", lieu: "ecuries", salaire: 610, xp: 7, pause: 60000, energie: 5, ou: "Écuries des cavaliers du Sahel" } },
    roles: { cheval: "ecuries", bijouterie: "souk-orfevres", quad: "dunes-quad", hippodrome: "hippodrome", paris: "hippodrome" },
  },
  fjordhavn: {
    plan: PLAN_FJORDHAVN, nom: "Fjordhavn", slogan: "Un port au fond du fjord : biathlon, quads des neiges et speedway sur glace.",
    ambiance: "Falaises sombres, maisons de bois rouge, neige fine et brouillard de fjord. Le port ne dort jamais.",
    musique: "des violons nordiques, des cors de brume et du folk de marins", couleurs: { accent: "#38BDF8" },
    rues: ["Quai du Fjord", "Rue du Hareng", "Rue de l’Ancre", "Rue du Phare", "Rue des Saumons", "Rue du Cabestan", "Rue de la Brume", "Grand Quai Polaire"],
    avenues: ["Allée des Harpons", "Allée du Morse", "Allée de la Bouée", "Avenue du Biathlon", "Allée des Cristaux", "Allée du Narval", "Allée du Fumoir"],
    lieux: { hippodrome: "Piste cyclable du fjord", marche: "Marché du poisson de Fjordhavn", gare: "Gare de Fjordhavn (trains vers Givrelac)", banque: "Mairie et banque de Fjordhavn", chu: "Hôpital de Fjordhavn", commissariat: "Commissariat de Fjordhavn", prison: "Maison d’arrêt de Fjordhavn", port: "Port des chalutiers" },
    meteo: { flocons: 700, couverture: 0.7, brouillard: true },
    lieuxPropres: [
      QR("stand-biathlon", "Stand de biathlon de Fjordhavn (carabines à plombs)", ...A_, "🎯", "#0EA5E9", "Skier un tour de piste, puis tirer sur les cibles qui se rabattent.", "stand"),
      QR("joaillerie-fjord", "Joaillerie du Fjord (cristal et horlogerie)", ...B_, "💎", "#67E8F9", "Cristaux taillés, montres de précision, chaînes d’argent.", "bijouterie"),
      QR("fumoir-port", "Fumoir du port (hareng et saumon)", ...(NEUF_FJORDHAVN ? E_FJORDHAVN : C_), "🐟", "#B45309", "Des claies de saumon fumé et des harengs grillés sur le quai."),
      QR("quad-neiges", "Piste de quad des neiges", ...D_, "🛷", "#F97316", "Louer un quad à chenilles et courir les tours sur la neige damée.", "quad"),
      QR("speedway-glace", "Speedway sur glace (motos à clous)", ...G_, "🏍️", "#38BDF8", "Un anneau de glace, des motos à pneus cloutés : tours chronométrés.", "moto"),
    ],
    services: {
      hareng: { lieu: "fumoir-port", nom: "Hareng grillé et pommes de terre", emoji: "🐟", prix: 900, besoins: { faim: 30, loisirs: 4 }, xp: 5 },
      saumon: { lieu: "fumoir-port", nom: "Saumon fumé du jour", emoji: "🍣", prix: 1600, besoins: { faim: 38, loisirs: 6 }, xp: 6 },
    },
    metiers: {},
    roles: { bijouterie: "joaillerie-fjord", quad: "quad-neiges", moto: "speedway-glace", stand: "stand-biathlon" },
  },
  ryuzan: {
    plan: PLAN_RYUZAN, nom: "Ryuzan", slogan: "La ville de montagne : rizières en terrasses, route du col et tir à l’arc.",
    ambiance: "Brouillard dans les vallées le matin, rizières en terrasses, lanternes sur les lacets de la route. Un air frais et humide.",
    musique: "du shamisen, des flûtes de bambou et des tambours de montagne", couleurs: { accent: "#10B981" },
    rues: ["Quai de la Cascade", "Ruelle du Riz", "Ruelle du Thé Vert", "Ruelle de la Grue", "Rue des Mille Marches", "Ruelle du Brouillard", "Ruelle du Sanglier", "Grande Montée du Col"],
    avenues: ["Rue de l’Arc", "Rue du Cèdre", "Rue de l’Érable", "Avenue du Col", "Rue du Jade", "Rue du Torrent", "Rue des Terrasses"],
    lieux: { hippodrome: "Circuit des lacets (piste cyclable)", marche: "Marché des terrasses de Ryuzan", gare: "Gare de Ryuzan (trains vers Mizukaze)", banque: "Mairie et banque de Ryuzan", chu: "Hôpital de Ryuzan", commissariat: "Commissariat de Ryuzan", prison: "Maison d’arrêt de Ryuzan" },
    meteo: { pluie: 700, brouillard: true },
    lieuxPropres: [
      QR("dojo-arc", "Dojo de tir à l’arc (kyudo)", ...A_, "🏹", "#10B981", "Le tir à l’arc à la japonaise : posture, souffle, cible ronde au bout de la cour.", "stand"),
      QR("jade-perles", "Boutique de jade et de perles", ...B_, "💎", "#34D399", "Jade vert, perles de culture, peignes laqués : de quoi se parer.", "bijouterie"),
      QR("terrasses-riz", "Rizières en terrasses (promenade)", ...(NEUF_RYUZAN ? E_RYUZAN : C_), "🌾", "#65A30D", "Des gradins d’eau et de riz qui montent la colline : un sentier tranquille."),
      QR("col-moto", "Route du col (départ des motos)", ...D_, "🏍️", "#F43F5E", "La route en lacets qui monte au col : tours chronométrés à moto.", "moto"),
      QR("stand-plombs", "Stand de tir à plombs de Ryuzan", ...G_, "🎯", "#EF4444", "Six couloirs, des cibles de carton et des assiettes : un tir de fête foraine à l’ancienne.", "stand"),
    ],
    services: {
      riz: { lieu: "terrasses-riz", nom: "Bol de riz et thé vert aux terrasses", emoji: "🍚", prix: 700, besoins: { faim: 28, energie: 8 }, xp: 5 },
      sentier: { lieu: "terrasses-riz", nom: "Promenade dans les rizières", emoji: "🌾", prix: 0, besoins: { loisirs: 14, energie: -4 }, xp: 6 },
    },
    metiers: {},
    roles: { bijouterie: "jade-perles", moto: "col-moto", stand: "dojo-arc", stand2: "stand-plombs" },
  },
  sierra: {
    plan: PLAN_SIERRA, nom: "Sierra Dorada", slogan: "Ville du désert et du ranch : chevaux, hangar de tir, quads du canyon et rodéo.",
    ambiance: "Soleil de plomb, orages secs qui grondent sans pleuvoir, poussière rouge et bottes qui claquent sur les planches.",
    musique: "de la country de saloon, de la guitare slide et des harmonicas", couleurs: { accent: "#F59E0B" },
    rues: ["Quai de la Sierra", "Rue du Saloon", "Rue des Éperons", "Rue du Lasso", "Rue de la Mine d’Or", "Rue du Shérif", "Rue du Mustang", "Grande Piste Dorada"],
    avenues: ["Allée des Bottes", "Allée du Bison", "Allée du Rodéo", "Avenue du Ranch", "Allée de l’Argent", "Allée du Serpent à Sonnette", "Allée du Forgeron"],
    lieux: { hippodrome: "Hippodrome du rodéo (courses de chevaux et paris)", marche: "Marché des éleveurs de Sierra Dorada", gare: "Gare de Sierra Dorada (trains vers Rocamar)", banque: "Mairie et banque de Sierra Dorada", chu: "Hôpital de Sierra Dorada", commissariat: "Bureau du shérif de Sierra Dorada", prison: "Prison de Sierra Dorada" },
    meteo: { poussiere: 260, orageSec: true },
    lieuxPropres: [
      QR("ranch-dorado", "Ranch Dorado (location de chevaux)", ...A_, "🐎", "#B45309", "Seller un cheval du ranch et galoper dans toute la ville.", "ecurie"),
      QR("bijoux-turquoise", "Bijouterie Turquoise & Argent", ...B_, "💎", "#38BDF8", "Argent ciselé, turquoises, colliers de ranch et diamants de la mine.", "bijouterie"),
      QR("hangar-tir", "Hangar de tir de Sierra Dorada (cibles et ball-trap)", ...(NEUF_SIERRA ? E_SIERRA : C_), "🎯", "#DC2626", "Un grand hangar : couloirs de tir, cibles mobiles, plateaux d’argile.", "stand"),
      QR("canyon-quad", "Canyon des quads", ...D_, "🏍️", "#C2410C", "Louer un quad et courir le canyon : sable rouge, rochers, tours chronométrés.", "quad"),
      QR("saloon-rodeo", "Saloon du Rodéo (musique et taureau mécanique)", ...G_, "🤠", "#92400E", "Des portes battantes, un piano mécanique et un taureau à dompter."),
    ],
    services: {
      "bbq-ranch": { lieu: "saloon-rodeo", nom: "Côtes de bœuf du ranch", emoji: "🍖", prix: 2200, besoins: { faim: 45, loisirs: 4 }, xp: 6 },
      taureau: { lieu: "saloon-rodeo", nom: "Taureau mécanique du Saloon", emoji: "🐂", prix: 1000, besoins: { loisirs: 22, social: 8, energie: -6 }, xp: 10 },
    },
    metiers: { "garde-ranch": { nom: "Cow-boy du ranch", emoji: "🤠", lieu: "ranch-dorado", salaire: 640, xp: 7, pause: 60000, energie: 5, ou: "Ranch Dorado" } },
    roles: { cheval: "ranch-dorado", bijouterie: "bijoux-turquoise", quad: "canyon-quad", stand: "hangar-tir", hippodrome: "hippodrome", paris: "hippodrome" },
  },
};
const PAYS_DE = { sanbara: "akwabie", fjordhavn: "norvalie", ryuzan: "kazehon", sierra: "mesaria" };
const BASE_DE = { sanbara: "afrique", fjordhavn: "neige", ryuzan: "asie", sierra: "ameriques" };
const EMOJI_NV = { sanbara: "🏜️", fjordhavn: "⛰️", ryuzan: "🗻", sierra: "🌵" };
for (const [id, n] of Object.entries(NOUVELLES)) {
  const cap = VILLES[BASE_DE[id]];
  const { metiers, services, lieuxPropres, lieux, ...reste } = n;
  VILLES[id] = {
    ...cap, ...reste, id, pays: PAYS_DE[id], base: BASE_DE[id], continent: cap.continent, emoji: EMOJI_NV[id],
    lieux: { ...(cap.lieux || {}), ...lieux }, lieuxPropres, servicesPropres: services, metiersPropres: metiers,
  };
}
// les capitales aussi ont leurs roles : la bijouterie dans la galerie marchande, le guichet de paris a la salle de jeux (seulement en Akwabie et en Mesaria : les pays des courses de chevaux)
Object.assign(VILLES.afrique, { roles: { bijouterie: "galerie", paris: "jeux", quad: null } });
Object.assign(VILLES.neige, { roles: { bijouterie: "galerie" } });
Object.assign(VILLES.asie, { roles: { bijouterie: "galerie", moto: "hippodrome" } });
Object.assign(VILLES.ameriques, { roles: { bijouterie: "galerie", paris: "jeux" } });
export const rolesDe = (id) => villeDe(id).roles || {};


// un lieu de la ville (les lieux communs du plan, puis ses lieux propres) : sert au serveur, qui ne mute jamais le plan partage
export const lieuxPropresDe = (id) => VILLES[villeValide(id) || VILLE_PAR_DEFAUT].lieuxPropres || [];
export const servicesPropresDe = (id) => VILLES[villeValide(id) || VILLE_PAR_DEFAUT].servicesPropres || {};

// Le carnet de voyage de la ville : essayer UNE FOIS chaque activite propre a la ville rapporte une prime unique (par joueur et par
// ville), de l'ordre d'une « heure de travail de reference » (REF_HEURE = 30 000 F, lib/jeux/economie.js). Les activites ne rapportent
// pas d'argent : elles en coutent ; la prime paie la curiosite, pas la repetition.
export const PRIME_CARNET = { argent: 30000, xp: 150 };

// ---------------------------------------------------------------- les prix
export const prixVille = (id, prix) => Math.round((prix * villeDe(id).prix) / 50) * 50;

// ---------------------------------------------------------------- les vols entre les PAYS (FCFA, aller simple)
// Le prix depend des deux pays (via leurs capitales : les ids d'origine), pas des villes. Entre deux villes d'un MEME pays : pas
// d'avion, le train (lib/jeux/voyages.js).
const DUO = { "afrique|neige": 250000, "afrique|asie": 320000, "afrique|ameriques": 280000, "neige|asie": 300000, "neige|ameriques": 260000, "asie|ameriques": 350000 };
export const baseDe = (id) => villeDe(id).base || villeDe(id).id;                       // la capitale du pays de cette ville
export const paysDe = (id) => villeDe(id).pays;
export const memePays = (a, b) => Boolean(villeValide(a) && villeValide(b) && paysDe(a) === paysDe(b));
export const villesDuPays = (pays) => (PAYS[pays]?.villes || []).slice();
export function prixVol(de, vers) {
  if (!villeValide(de) || !villeValide(vers) || de === vers || memePays(de, vers)) return 0;
  return DUO[[baseDe(de), baseDe(vers)].sort((a, b) => ORDRE.indexOf(a) - ORDRE.indexOf(b)).join("|")] || 300000;
}
// la duree (fictive) du vol, en minutes : affichee au comptoir
export const dureeVol = (de, vers) => Math.round(prixVol(de, vers) / 10000) * 15;

// ---------------------------------------------------------------- les metiers de chaque ville
// Memes lieux et memes salaires que le jeu de base (l'economie reste equilibree), mais d'autres noms, d'autres endroits,
// et un metier propre a la ville. Un metier « extra » reprend un lieu existant.
const METIERS_VILLE = {
  neige: {
    caissier: { nom: "Caissier·ère à l’épicerie", emoji: "🛒", ou: "Épicerie Boréale" },
    serveur: { nom: "Serveur·se à la taverne", emoji: "🍺", ou: "Taverne du Feu de Bois" },
    cuisinier: { nom: "Cuisinier·ère de fondues", emoji: "🧀", ou: "Soupes et fondues chez Maman Ingrid" },
    marchand: { nom: "Marchand·e de bonnets et de laine", emoji: "🧶", ou: "Marché des Neiges" },
    pompiste: { nom: "Pompiste du col", emoji: "⛽", ou: "Station-service du Col" },
    infirmier: { nom: "Infirmier·ère (gelures et grippes)", emoji: "🩺", ou: "Hôpital de Givrelac" },
    mecanicien: { nom: "Mécanicien·ne (chaînes et pneus)", emoji: "🔧", ou: "Garage Chaînes & Pneus" },
    bibliothecaire: { nom: "Bibliothécaire au coin du feu", emoji: "📚", ou: "Institut du Nord" },
    extra: {
      deneigeur: { nom: "Déneigeur·se", emoji: "🚜", lieu: "station", salaire: 560, xp: 6, pause: 60000, energie: 5, ou: "Station-service du Col" },
      moniteur: { nom: "Moniteur·trice de patinage", emoji: "⛸️", lieu: "palais-sports", salaire: 620, xp: 7, pause: 60000, energie: 5, ou: "Patinoire et palais des sports" },
    },
  },
  asie: {
    caissier: { nom: "Caissier·ère de nuit", emoji: "🛒", ou: "Épicerie Nuit Blanche" },
    serveur: { nom: "Serveur·se à l’izakaya", emoji: "🍶", ou: "Izakaya du Tigre Bleu" },
    cuisinier: { nom: "Cuisinier·ère de nouilles", emoji: "🍜", ou: "Bouillons de nouilles Mama Linh" },
    marchand: { nom: "Marchand·e du marché de nuit", emoji: "🏮", ou: "Grand marché de nuit de Mizukaze" },
    pompiste: { nom: "Pompiste", emoji: "⛽", ou: "Station-service du Pont Rouge" },
    infirmier: { nom: "Infirmier·ère", emoji: "🩺", ou: "Hôpital de Mizukaze" },
    mecanicien: { nom: "Mécanicien·ne de scooters", emoji: "🛵", ou: "Garage Scooter & Moteur" },
    bibliothecaire: { nom: "Bibliothécaire de l’Académie", emoji: "📚", ou: "Académie des Lanternes" },
    extra: {
      "cuisinier-rue": { nom: "Cuistot de brochettes de rue", emoji: "🍢", lieu: "marche", salaire: 640, xp: 7, pause: 60000, energie: 5, ou: "Grand marché de nuit de Mizukaze" },
      arcade: { nom: "Animateur·trice d’arcade", emoji: "🕹️", lieu: "jeux", salaire: 560, xp: 6, pause: 60000, energie: 4, ou: "Salle d’arcade Pixel Dragon" },
    },
  },
  ameriques: {
    caissier: { nom: "Caissier·ère à l’hypermarché", emoji: "🛒", ou: "Hypermarché Grand Horizon" },
    serveur: { nom: "Serveur·se au saloon", emoji: "🥃", ou: "Saloon Cuivre & Cordes" },
    cuisinier: { nom: "Cuisinier·ère au grill", emoji: "🥩", ou: "Grill du Cowboy chez Rosa" },
    marchand: { nom: "Marchand·e fermier·ère", emoji: "🌽", ou: "Marché fermier de Rocamar" },
    pompiste: { nom: "Pompiste du désert", emoji: "⛽", ou: "Station-service du Désert" },
    infirmier: { nom: "Infirmier·ère", emoji: "🩺", ou: "Hôpital central de Rocamar" },
    mecanicien: { nom: "Mécanicien·ne de hot rods", emoji: "🔧", ou: "Garage Hot Rod" },
    bibliothecaire: { nom: "Bibliothécaire de l’Université", emoji: "📚", ou: "Université de la Mesa" },
    extra: {
      "sauveteur": { nom: "Sauveteur·se de plage", emoji: "🏊", lieu: "plage", salaire: 600, xp: 7, pause: 60000, energie: 5, ou: "Plage du Pacifique Sud" },
      "guide-tour": { nom: "Guide des gratte-ciel", emoji: "🏙️", lieu: "culture", salaire: 640, xp: 7, pause: 60000, energie: 4, ou: "Théâtre du Mirador" },
    },
  },
};
const cacheMetiers = {};
export function metiersDe(id) {
  const v = villeValide(id) || VILLE_PAR_DEFAUT;
  if (cacheMetiers[v]) return cacheMetiers[v];
  const T = METIERS_VILLE[v] || METIERS_VILLE[VILLES[v].base];
  const r = {};
  for (const [k, m] of Object.entries(METIERS_BASE)) r[k] = T?.[k] ? { ...m, ...T[k] } : m;
  if (T?.extra) Object.assign(r, T.extra);
  if (VILLES[v].metiersPropres) Object.assign(r, VILLES[v].metiersPropres);
  return (cacheMetiers[v] = r);
}

// ---------------------------------------------------------------- les noms de lieux et de rues
export function nomLieu(id, lieuId, defaut = "") {
  return VILLES[villeValide(id) || VILLE_PAR_DEFAUT].lieux?.[lieuId] || defaut;
}
