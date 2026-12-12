// Ce que partagent le site (fonctions Pages) et le serveur de la villa (Durable Object) :
// les choix d'avatar permis, les tables de la base, et la facon de comparer une reponse de defi.

import { HABITS, nomTenuePropre, SOULIERS_CHOIX, TENUE_CHAMPS, TENUES_MAX } from "./jeux/garde-robe.js";

// Un avatar n'est qu'une liste de choix connus : rien d'autre ne passe.
// (Les 7 premiers teints, coiffures, tenues… sont ceux de la premiere version : les avatars deja
// enregistres restent valables.)
export const CHOIX_AVATAR = {
  // le corps (genre : le modele du personnage ; absent = homme, comme avant)
  genre: ["homme", "femme"],
  peau: ["#F3D2B3", "#E0AC83", "#C68B59", "#A0673F", "#7A4A2A", "#5A3520", "#3D2416", "#F8E1CC", "#8C5A34", "#2B190F"],
  taille: ["moyenne", "petite", "grande"],
  corpulence: ["normale", "mince", "sportive", "forte"],
  // le visage
  yeux: ["#3B2416", "#15100C", "#6B4A2E", "#4E6B3A", "#3A5A8C"],
  sourcils: ["normaux", "fins", "epais"],
  barbe: ["aucune", "moustache", "bouc", "courte", "pleine"],
  levres: ["naturel", "rouge", "rose", "prune"],
  // les cheveux
  cheveux: ["court", "afro", "tresses", "chignon", "long", "rase", "locks", "degrade", "chauve", "boucles", "twists", "nattes", "queue", "bantu"],
  couleurCheveux: ["#1B1612", "#3B2A1E", "#6B4A2E", "#A8753A", "#D9B26A", "#8C8C8C", "#EDEDED", "#8E2B1E", "#2E86DE", "#E84393"],
  // la tenue
  tenue: ["tshirt", "sweat", "chemise", "costume", "robe", "polo", "debardeur", "veste", "maillot", "boubou"],
  motif: ["uni", "rayures", "carreaux", "wax"],
  bas: ["#1F2A44", "#2E2E2E", "#5B4636", "#D8D2C4", "#3A5F3A", "#2F5D8A", "#8B1E3F", "#F2F2F2"],
  typeBas: ["pantalon", "short", "jupe"],
  chaussures: ["#1B1D22", "#F4F4F2", "#C0392B", "#2D9CF6", "#8B5A2B", "#F1C40F"],
  // deux accessoires au plus
  accessoire: ["aucun", "lunettes", "casquette", "casque", "foulard", "lunettes-soleil", "bonnet", "bob", "bandeau", "collier", "boucles", "montre", "sac"],
  // des personnages complets (tenue, couvre-chef, objets) : des creations de Libertia, dans l'esprit des « skins » de jeux
  // la garde-robe (lib/jeux/garde-robe.js) : un ensemble complet et des souliers en plus ; « aucun » = la tenue de base ci-dessus
  habit: HABITS,
  souliers: SOULIERS_CHOIX,
  costume: ["aucun", "ninja", "astronaute", "super-heros", "chevalier", "pirate", "robot", "footballeur", "magicien", "cowboy", "justicier", "acrobate", "savant", "aventurier",
    "dragon", "fee", "vampire", "zombie", "elfe", "sorciere", "extraterrestre", "licorne", "squelette", "chat", "princesse"],
};

const COULEUR = /^#[0-9A-Fa-f]{6}$/;

// Les couleurs proposees pour la tenue (et la seconde couleur des motifs).
export const COULEURS_TENUE = ["#2D9CF6", "#0D2240", "#34D399", "#FBBF24", "#A78BFA", "#FB7185", "#F4F4F2", "#15171C", "#C0392B", "#E67E22", "#16A085", "#8E44AD", "#F39C12", "#1ABC9C", "#7F8C8D", "#D35400"];

// Un tirage pseudo-aleatoire qui ne depend que de la graine (le meme partout, en entiers).
function tirage(graine) {
  let s = (Number(graine) || 1) >>> 0 || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// L'avatar de depart d'un membre qui n'a encore rien choisi : different pour chacun (tire de son numero),
// toujours le meme pour lui. Pas de barbe ni de rouge a levres imposes : c'est a chacun de les choisir.
export function avatarAuHasard(graine, couleurProfil) {
  const r = tirage(graine);
  const un = (liste) => liste[Math.floor(r() * liste.length)];
  const C = CHOIX_AVATAR;
  return {
    peau: un(C.peau), taille: un(["moyenne", "moyenne", "petite", "grande"]), corpulence: un(["normale", "normale", "mince", "sportive", "forte"]),
    yeux: un(["#3B2416", "#3B2416", "#15100C", "#6B4A2E", "#4E6B3A", "#3A5A8C"]), sourcils: un(C.sourcils), barbe: "aucune", levres: "naturel",
    cheveux: un(C.cheveux.filter((c) => c !== "chauve")), couleurCheveux: un(["#1B1612", "#1B1612", "#3B2A1E", "#6B4A2E", "#A8753A", "#D9B26A", "#8E2B1E"]),
    tenue: un(["tshirt", "tshirt", "polo", "sweat", "chemise", "veste", "maillot", "debardeur"]), motif: un(["uni", "uni", "uni", "rayures", "carreaux", "wax"]),
    couleurTenue: COULEUR.test(couleurProfil || "") && r() < 0.4 ? couleurProfil : un(COULEURS_TENUE), couleur2: un(COULEURS_TENUE),
    bas: un(C.bas), typeBas: un(["pantalon", "pantalon", "pantalon", "short"]), chaussures: un(C.chaussures),
    accessoire: un(["aucun", "aucun", "aucun", "lunettes", "casquette", "casque", "lunettes-soleil", "bonnet", "collier", "montre", "sac"]), accessoire2: "aucun",
    costume: "aucun", habit: "aucun", souliers: "aucun",
    genre: un(C.genre),                       // tire en dernier : les autres choix d'un membre ne changent pas
  };
}

// Ce que prend un avatar enregistre pour un choix absent ou inconnu (les avatars de la premiere version
// n'ont pas les nouveaux choix) : le plus neutre possible.
const NEUTRE = {
  genre: "homme", peau: "#7A4A2A", taille: "moyenne", corpulence: "normale", yeux: "#3B2416", sourcils: "normaux", barbe: "aucune", levres: "naturel",
  cheveux: "court", couleurCheveux: "#1B1612", tenue: "tshirt", motif: "uni", couleurTenue: "#2D9CF6", couleur2: "#F4F4F2",
  bas: "#1F2A44", typeBas: "pantalon", chaussures: "#1B1D22", accessoire: "aucun", accessoire2: "aucun", costume: "aucun", habit: "aucun", souliers: "aucun",
};

// Avatar « d'apres photo » : seulement des couleurs exactes et des proportions (jamais la photo elle-meme).
// La date du consentement est celle de la creation ; une absence de bloc = pas d'avatar d'apres photo.
const PROPORTIONS = ["largeur", "machoire", "menton", "yeuxEcart", "yeuxTaille", "ouverture", "nezLargeur", "nezLong", "bouche", "levres"];
export function photoPropre(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const couleur = (c) => (typeof c === "string" && COULEUR.test(c) ? c.toUpperCase() : null);
  const peau = couleur(p.peau);
  if (!peau) return null;
  const visage = {};
  for (const k of PROPORTIONS) {
    const v = Number(p.visage?.[k]);
    visage[k] = Number.isFinite(v) ? Math.round(Math.min(1.6, Math.max(0.7, v)) * 100) / 100 : 1;
  }
  // la petite texture du visage (256 px au plus, deja deformee, jamais la photo) : une image JPEG/WebP/PNG en data URL, 30 Ko au plus
  const tex = typeof p.tex === "string" && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(p.tex) && p.tex.length <= 80000 ? p.tex : null;
  // le relief du visage : 478 points (x, y, z) en entiers 16 bits, encodes en base64 (exactement 3 824 caracteres)
  const geo = typeof p.geo === "string" && p.geo.length === 3824 && /^[A-Za-z0-9+/]+={0,2}$/.test(p.geo) ? p.geo : null;
  // cheveux (forme en volume), barbe, moustache, lunettes, carrure : des reglages (nombres, couleurs), jamais la photo
  const nb = (x, a, b, d) => { const v = Number(x); return Number.isFinite(v) ? Math.round(Math.min(b, Math.max(a, v)) * 1000) / 1000 : d; };
  const STYLES_CHEVEUX = ["chauve", "rase", "court", "degrade", "afro", "boucles", "long", "tresses", "locks", "nattes", "queue", "chignon"];
  const ch = p.cheveux && typeof p.cheveux === "object" && STYLES_CHEVEUX.includes(p.cheveux.style)
    ? { style: p.cheveux.style, longueur: nb(p.cheveux.longueur, 0, 1, 0), volume: nb(p.cheveux.volume, 0, 2.3, 1), ligne: nb(p.cheveux.ligne, -0.04, 0.04, 0), frisure: nb(p.cheveux.frisure, 0, 1, 0.2), haut: nb(p.cheveux.haut, 0, 0.15, 0), lat: nb(p.cheveux.lat, 0, 0.12, 0), ...(typeof p.cheveux.carte === "string" && /^[0-9a-f]{1536}$/.test(p.cheveux.carte) ? { carte: p.cheveux.carte } : {}), ...(typeof p.cheveux.epais === "string" && /^[0-9a-f]{1536}$/.test(p.cheveux.epais) ? { epais: p.cheveux.epais } : {}) } : null;
  const bb = p.barbe && typeof p.barbe === "object" && ["ombre", "courte", "pleine", "bouc"].includes(p.barbe.type) && typeof p.barbe.carte === "string" && /^[0-9a-f]{160}$/.test(p.barbe.carte)
    ? { type: p.barbe.type, densite: nb(p.barbe.densite, 0, 1, 0.6), ...(couleur(p.barbe.couleur) ? { couleur: couleur(p.barbe.couleur) } : {}), carte: p.barbe.carte } : null;
  const CLES_SIL = ["epaules", "poitrine", "poitrineProf", "taille", "tailleProf", "hanches", "fessesProf", "cuisses", "mollets", "bras", "avantbras", "cou", "ventre"];
  const silhouette = (x) => { if (!x || typeof x !== "object") return null; const o = {}; for (const k of CLES_SIL) o[k] = nb(x[k], 0.7, 1.9, 1); o.hauteur = nb(x.hauteur, 0.85, 1.15, 1); o.longBras = nb(x.longBras, 0.85, 1.15, 1); o.longJambes = nb(x.longJambes, 0.85, 1.15, 1); return o; };
  const corps = p.corps && typeof p.corps === "object"
    ? { carrure: nb(p.corps.carrure, 0.85, 1.2, 1), embonpoint: nb(p.corps.embonpoint, 0.85, 1.3, 1), cou: nb(p.corps.cou, 0.85, 1.25, 1), ...(silhouette(p.corps.silhouette) ? { silhouette: silhouette(p.corps.silhouette) } : {}), ...(typeof p.corps.archetype === "string" && /^[a-z]{3,12}$/.test(p.corps.archetype) ? { archetype: p.corps.archetype } : {}), ...(p.corps.genre === "fille" || p.corps.genre === "garcon" ? { genre: p.corps.genre } : {}), ...(Number.isFinite(Number(p.corps.tailleCm)) && p.corps.tailleCm ? { tailleCm: Math.round(nb(p.corps.tailleCm, 145, 195, 170)) } : {}) } : null;
  const consenti = typeof p.consenti === "string" && /^\d{4}-\d{2}-\d{2}/.test(p.consenti) ? p.consenti.slice(0, 10) : null;
  return {
    peau,
    yeux: couleur(p.yeux) || "#3B2416",
    levres: couleur(p.levres) || null,
    couleurCheveux: couleur(p.couleurCheveux) || "#1B1612",
    visage,
    lunettes: p.lunettes === true,
    ...(p.lunettes === true && couleur(p.lunettesCouleur) ? { lunettesCouleur: couleur(p.lunettesCouleur) } : {}),
    ...(ch ? { cheveux: ch } : {}),
    ...(bb ? { barbe: bb } : {}),
    ...(nb(p.moustache, 0, 1, 0) > 0 ? { moustache: nb(p.moustache, 0, 1, 0) } : {}),
    ...(corps ? { corps } : {}),
    ...(tex ? { tex } : {}),
    ...(geo ? { geo } : {}),
    consenti,
  };
}

// Les tenues enregistrees (garde-robe) : 6 au plus, chacune { nom, ...TENUE_CHAMPS } validee champ par champ comme l'avatar lui-meme.
// Un nom vide, un champ inconnu ou une tenue de trop disparait ; jamais d'erreur.
export function tenuesPropres(liste) {
  if (!Array.isArray(liste)) return [];
  const sortie = [];
  for (const t of liste) {
    if (sortie.length >= TENUES_MAX) break;
    if (!t || typeof t !== "object" || Array.isArray(t)) continue;
    const nom = nomTenuePropre(t.nom);
    if (!nom) continue;
    const une = { nom };
    for (const k of TENUE_CHAMPS) {
      if (k === "couleurTenue" || k === "couleur2") une[k] = COULEUR.test(t[k] || "") ? t[k] : NEUTRE[k];
      else if (k === "accessoire2") une[k] = CHOIX_AVATAR.accessoire.includes(t[k]) ? t[k] : NEUTRE[k];
      else une[k] = Object.hasOwn(CHOIX_AVATAR, k) && CHOIX_AVATAR[k].includes(t[k]) ? t[k] : NEUTRE[k];
    }
    sortie.push(une);
  }
  return sortie;
}

export function avatarPropre(a, couleurProfil, graine = 0) {
  const donne = a && typeof a === "object";
  const src = donne ? a : {};
  const base = donne ? NEUTRE : avatarAuHasard(graine, couleurProfil);
  const choix = (cle, liste = cle) => (CHOIX_AVATAR[liste].includes(src[cle]) ? src[cle] : base[cle]);
  const photo = photoPropre(src.photo);
  return {
    ...(photo ? { photo } : {}),
    // sans choix de genre : celui de la photo (avatar d'apres photo), sinon homme comme avant
    genre: CHOIX_AVATAR.genre.includes(src.genre) ? src.genre : photo?.corps?.genre === "fille" ? "femme" : base.genre, peau: choix("peau"), taille: choix("taille"), corpulence: choix("corpulence"),
    yeux: choix("yeux"), sourcils: choix("sourcils"), barbe: choix("barbe"), levres: choix("levres"),
    cheveux: choix("cheveux"), couleurCheveux: choix("couleurCheveux"),
    tenue: choix("tenue"), motif: choix("motif"),
    couleurTenue: COULEUR.test(src.couleurTenue || "") ? src.couleurTenue : donne && COULEUR.test(couleurProfil || "") ? couleurProfil : base.couleurTenue,
    couleur2: COULEUR.test(src.couleur2 || "") ? src.couleur2 : base.couleur2,
    bas: choix("bas"), typeBas: choix("typeBas"), chaussures: choix("chaussures"),
    accessoire: choix("accessoire"), accessoire2: choix("accessoire2", "accessoire"),
    costume: choix("costume"),
    habit: choix("habit"), souliers: choix("souliers"),
    ...(Array.isArray(src.tenues) ? { tenues: tenuesPropres(src.tenues) } : {}),      // absent = comme avant (aucune tenue enregistree)
  };
}

export const SCHEMA_VILLA = [
  // La salle de chaque joueur (un serveur temps reel = 200 joueurs connectes au plus) : on y reste pour toujours
  // (son argent, sa maison, ses amis y sont gardes). Salle 1 = la villa d'origine ; les suivantes s'ouvrent seules.
  `CREATE TABLE IF NOT EXISTS villa_salles (
    membre_id INTEGER PRIMARY KEY,
    salle INTEGER NOT NULL,
    cree_le TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS villa_salles_salle ON villa_salles (salle)`,
  // Les voyages entre les villes (lib/jeux/voyages.js) : UN billet en cours par membre (index unique), garde ici et non dans une
  // ville : si la connexion coupe, l'argent paye et la voiture du trajet attendent a l'arrivee, jamais perdus.
  `CREATE TABLE IF NOT EXISTS villa_voyages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    membre_id INTEGER NOT NULL,
    de TEXT NOT NULL,
    vers TEXT NOT NULL,
    mode TEXT NOT NULL,
    prix INTEGER NOT NULL,
    vehicule TEXT,
    depart_ms INTEGER NOT NULL,
    arrivee_ms INTEGER NOT NULL,
    etat TEXT NOT NULL
  )`,
  // La presence (villa-serveur/ville-presence.js) : ou joue chaque membre en ce moment, pour que ses amis des autres villes le voient « connecte ».
  `CREATE TABLE IF NOT EXISTS villa_presence (
    membre_id INTEGER PRIMARY KEY,
    ville TEXT NOT NULL,
    salle TEXT NOT NULL,
    vu_ms INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS villa_voyages_en_cours ON villa_voyages (membre_id) WHERE etat = 'route'`,
  `CREATE INDEX IF NOT EXISTS villa_voyages_membre ON villa_voyages (membre_id, depart_ms)`,
  // Le journal des restitutions d'argent (administrateur : functions/api/admin/restitution.js). « operation » est unique : la rejouer ne
  // credite jamais deux fois. etat : en_cours | appliquee | refusee.
  `CREATE TABLE IF NOT EXISTS villa_restitutions (
    operation TEXT PRIMARY KEY,
    membre_id INTEGER NOT NULL,
    admin_id INTEGER NOT NULL,
    montant_confirme INTEGER NOT NULL,
    credit INTEGER,
    etat TEXT NOT NULL,
    details TEXT,
    cree_le TEXT NOT NULL,
    maj_le TEXT NOT NULL
  )`,
  // Parties d'echecs et de dames terminees (ecrites par le serveur de la villa).
  `CREATE TABLE IF NOT EXISTS villa_parties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    jeu TEXT NOT NULL, table_id TEXT,
    blanc_id INTEGER, noir_id INTEGER,
    gagnant TEXT, raison TEXT, coups INTEGER,
    fini_le TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_villa_parties_jeu ON villa_parties (jeu)`,
  // Melanges de Rubik's cube distribues par le serveur : un temps n'est valable que sur l'un d'eux.
  `CREATE TABLE IF NOT EXISTS villa_melanges (
    id TEXT PRIMARY KEY,
    membre_id INTEGER NOT NULL,
    melange TEXT NOT NULL,
    cree_le TEXT NOT NULL,
    utilise INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS villa_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    membre_id INTEGER NOT NULL,
    jeu TEXT NOT NULL,
    valeur INTEGER NOT NULL,
    coups INTEGER,
    cree_le TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_villa_scores ON villa_scores (jeu, valeur)`,
  // Defis des ateliers : la reponse n'est gardee que sous forme d'empreinte (jamais envoyee au navigateur).
  `CREATE TABLE IF NOT EXISTS villa_defis (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    section TEXT NOT NULL,
    titre TEXT NOT NULL,
    enonce TEXT NOT NULL,
    indice TEXT,
    reponses TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 10,
    niveau TEXT,
    auteur_id INTEGER,
    cree_le TEXT NOT NULL,
    actif INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE INDEX IF NOT EXISTS idx_villa_defis_section ON villa_defis (section, actif)`,
  `CREATE TABLE IF NOT EXISTS villa_reponses (
    defi_id INTEGER NOT NULL,
    membre_id INTEGER NOT NULL,
    essais INTEGER NOT NULL DEFAULT 0,
    resolu_le TEXT,
    PRIMARY KEY (defi_id, membre_id)
  )`,
  // Victoires aux jeux a plusieurs (Ludo, cartes, quartiers, Puissance 4, combat, mimes...).
  `CREATE TABLE IF NOT EXISTS villa_victoires (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    jeu TEXT NOT NULL,
    membre_id INTEGER NOT NULL,
    joueurs INTEGER,
    fini_le TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_villa_victoires ON villa_victoires (jeu, membre_id)`,
  // Salon VIP : ceux qui ont resolu les trois enigmes.
  // Demandes d'acces a l'espace Baddies (reserve aux filles) : lues par le president seul (premiere adresse
  // d'ADMIN_EMAILS). La photo et le numero sont effaces si la demande est refusee.
  `CREATE TABLE IF NOT EXISTS villa_baddies (
    membre_id INTEGER PRIMARY KEY,
    classe TEXT NOT NULL,
    telephone TEXT,
    photo BLOB,
    photo_type TEXT,
    statut TEXT NOT NULL DEFAULT 'en attente',
    demande_le TEXT NOT NULL,
    traite_le TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS villa_vip (
    membre_id INTEGER PRIMARY KEY,
    obtenu_le TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS villa_enigmes (
    membre_id INTEGER NOT NULL,
    enigme INTEGER NOT NULL,
    essais INTEGER NOT NULL DEFAULT 0,
    jour TEXT,
    resolu_le TEXT,
    PRIMARY KEY (membre_id, enigme)
  )`,
  // Textes que l'admin ecrit depuis la villa (sa vision de l'annee, par exemple).
  `CREATE TABLE IF NOT EXISTS villa_textes (
    cle TEXT PRIMARY KEY,
    valeur TEXT NOT NULL,
    maj_le TEXT NOT NULL
  )`,
];

// Ce que fait un avatar (champ « a » des positions) : partage par la page et le serveur.
export const ACTIVITES = {
  debout: 0, marche: 1, assis: 2, course_tapis: 3, halteres: 4, sac: 5, velo: 6, nage: 7, skate: 8, yoga: 9,
  danse1: 10, danse2: 11, danse3: 12, danse4: 13, danse5: 14, danse6: 15, garde: 16, allonge: 17, tir: 18, course: 19, voiture: 21, moto: 22, boxe: 23, rameur: 24, traction: 25, squat: 26,
};

// Gestes et grimaces qu'on peut envoyer aux autres (le serveur refuse tout le reste).
export const GESTES = [
  "salut", "applaudit", "pouce", "coeur", "rire", "saut", "danse", "ollie", "kickflip", "shoveit", "grab", "grind", "chute", "boire", "manger",
  "plongeon", "poing", "pied", "jab", "direct", "crochet", "uppercut", "touche", "ko",
  "tacle", "tete", "feinte", "celebre", "dunk", "contre", "crossover", "swing", "smash",
  "grimace-langue", "grimace-surpris", "grimace-colere", "grimace-triste", "grimace-rire", "grimace-peur",
  "grimace-degout", "grimace-clin", "grimace-bisou", "grimace-fier", "grimace-fatigue", "grimace-amour",
];

// Une reponse se compare sans casse, sans accents, sans espaces en trop ni guillemets autour.
export function normaliserReponse(texte) {
  return String(texte || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[«»"'`“”‘’]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!;,]+$/, "");
}

export async function empreinte(texte) {
  const octets = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return [...new Uint8Array(octets)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Toutes les reponses acceptees d'un defi, en empreintes separees par « | ».
export async function empreintesReponses(reponses) {
  const liste = await Promise.all(reponses.map((r) => empreinte(normaliserReponse(r))));
  return [...new Set(liste)].join("|");
}
