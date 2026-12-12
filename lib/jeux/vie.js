// La vie en ville (facon Sims, dans l'esprit de Libertia) : l'argent du jeu, les besoins et l'humeur, les niveaux,
// les missions du jour, les objectifs, les amities, les clans de promotion, et tout ce qui s'achete.
// Le meme fichier sert au navigateur (affichage) et au serveur (qui seul tient les comptes : on ne triche pas).
//
// L'argent est FICTIF (des « F » du jeu) : il ne se retire jamais en argent reel. Il se gagne en jouant, en
// revisant, en travaillant ; il peut aussi s'acheter (voir lib/jeux/achats.js : desactive tant que ACHATS_ACTIFS
// n'est pas mis, et jamais credite sans confirmation du prestataire de paiement).

import { CAT_DE_BASE, CATALOGUE } from "./vehicules-luxe.js";
import { baseDeVille } from "./pays.js";
import { entree } from "./surs.js";
import { MONTURES } from "./chevaux.js";

// Chaque nouveau joueur recoit 300 000 F ; les joueurs deja inscrits recoivent une fois 300 000 F de plus
// (migration idempotente : la cle BONUS_LANCEMENT est gardee dans sa vie, voir villa-serveur/vie.js).
export const ARGENT_DEPART = 300000;
export const BONUS_LANCEMENT = { cle: "lancement-300k", montant: 300000 };
// L'administrateur (PYO) a un vrai compte : 10 000 000 F au depart, debite comme tout le monde, classe comme tout le monde.
export const FORTUNE_ADMIN = { cle: "admin-10M", montant: 10000000 };

// ---------------------------------------------------------------- les besoins (0 a 100) et l'humeur
export const BESOINS = {
  faim: { nom: "Faim", emoji: "🍛", baisse: 0.5 },        // points perdus par minute de jeu
  energie: { nom: "Énergie", emoji: "⚡", baisse: 0.4 },
  hygiene: { nom: "Hygiène", emoji: "🚿", baisse: 0.3 },
  social: { nom: "Social", emoji: "💬", baisse: 0.45 },
  loisirs: { nom: "Loisirs", emoji: "🎉", baisse: 0.45 },
};
export const BESOINS_DEPART = { faim: 80, energie: 85, hygiene: 80, social: 60, loisirs: 60 };
export function humeur(b) {
  const v = Object.keys(BESOINS).map((k) => b?.[k] ?? 50);
  const moyenne = v.reduce((a, x) => a + x, 0) / v.length;
  const pire = Math.min(...v);
  const n = Math.min(moyenne, pire + 35);
  if (n >= 75) return { n, nom: "Au top", emoji: "😄", gain: 1.2 };
  if (n >= 55) return { n, nom: "Ça va bien", emoji: "🙂", gain: 1 };
  if (n >= 35) return { n, nom: "Bof", emoji: "😐", gain: 0.85 };
  if (n >= 15) return { n, nom: "Pas bien", emoji: "😟", gain: 0.65 };
  return { n, nom: "Au bout du rouleau", emoji: "😫", gain: 0.5 };
}

// ---------------------------------------------------------------- niveaux (XP)
export const niveauDe = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 120)) + 1;
export const xpPourNiveau = (n) => 120 * (n - 1) ** 2;

// ---------------------------------------------------------------- les clans (les promotions)
// Le clan d'un membre : les codes L1..M2 sont gardes tels quels (anciennes sauvegardes), seuls les noms affiches sont neutres. Les points du clan : l'XP gagnee dans la semaine.
export const CLANS = {
  L1: { nom: "Colibris", couleur: "#22C55E" }, L2: { nom: "Hirondelles", couleur: "#3B82F6" }, L3: { nom: "Faucons", couleur: "#A855F7" },
  M1: { nom: "Aigles", couleur: "#F97316" }, M2: { nom: "Condors", couleur: "#EF4444" },
  "Prépa 1": { nom: "Prépa 1", couleur: "#14B8A6" }, "Prépa 2": { nom: "Prépa 2", couleur: "#06B6D4" },
  ING1: { nom: "Ingé 1", couleur: "#EAB308" }, ING2: { nom: "Ingé 2", couleur: "#F59E0B" },
  "★ Pépite": { nom: "Pépites", couleur: "#EC4899" },
};
export const clanDe = (niveau) => (CLANS[niveau] ? niveau : null);
// Libertia ne demande aucun niveau d'etudes : un joueur sans clan en recoit un, toujours le meme (tire de son numero).
// Les anciens membres du club gardent celui de leur fiche. Seuls les cinq clans « oiseaux » sont distribues.
const CLANS_DISTRIBUES = ["L1", "L2", "L3", "M1", "M2"];
export const clanPour = (niveau, id) => clanDe(niveau) || CLANS_DISTRIBUES[Math.abs(Number(id) || 0) % CLANS_DISTRIBUES.length];
// la semaine en cours (lundi a dimanche, heure de Soléra = GMT) : « 2026-W43 »
export function semaine(maintenant = Date.now()) {
  const d = new Date(maintenant);
  const jour = (d.getUTCDay() + 6) % 7;
  const lundi = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - jour));
  const debutAn = new Date(Date.UTC(lundi.getUTCFullYear(), 0, 1));
  const n = Math.floor((lundi - debutAn) / 86400000 / 7) + 1;
  return `${lundi.getUTCFullYear()}-S${String(n).padStart(2, "0")}`;
}
export const jourDe = (maintenant = Date.now()) => new Date(maintenant).toISOString().slice(0, 10);

// ---------------------------------------------------------------- amities
// Des points en passant du temps ensemble (pres l'un de l'autre), en jouant, en revisant, en se faisant un check...
export const AMITIE = [
  { min: 0, nom: "Connaissance", emoji: "🙂" },
  { min: 40, nom: "Pote", emoji: "🤝" },
  { min: 120, nom: "Bon pote", emoji: "😎" },
  { min: 250, nom: "Meilleur pote possible", emoji: "💛" },
];
export const niveauAmitie = (points) => [...AMITIE].reverse().find((a) => points >= a.min) || AMITIE[0];
export const MEILLEUR_POTE_MIN = 250;          // on choisit SON meilleur pote parmi ceux-la (un seul)
export const POTE_FANEUR_MIN = 10;              // « pote faneur » : 10 seances de revision ensemble (faneur = bosseur)

// ---------------------------------------------------------------- le catalogue
// type : nourriture (faim +), boisson (avec ou sans alcool), vehicule, bloc, meuble, service
export const NOURRITURE = {
  pain: { nom: "Pain", emoji: "🥖", prix: 150, faim: 10, ou: ["supermarche", "marche"] },
  eau: { nom: "Sachet d’eau", emoji: "💧", prix: 50, faim: 3, energie: 2, ou: ["supermarche", "marche", "garba", "alaba"] },
  banane: { nom: "Bananes", emoji: "🍌", prix: 300, faim: 14, ou: ["marche", "supermarche"] },
  mangue: { nom: "Mangues", emoji: "🥭", prix: 400, faim: 16, loisirs: 2, ou: ["marche", "supermarche"] },
  alloco: { nom: "Alloco", emoji: "🍠", prix: 500, faim: 25, ou: ["garba", "marche"], villes: ["afrique"] },
  garba: { nom: "Garba (attiéké thon)", emoji: "🍛", prix: 700, faim: 40, ou: ["garba"], villes: ["afrique"] },
  attieke: { nom: "Attiéké poisson braisé", emoji: "🐟", prix: 1500, faim: 55, loisirs: 4, ou: ["alaba"], villes: ["afrique"] },
  gambas: { nom: "Gambas flambées", emoji: "🦐", prix: 18000, faim: 60, loisirs: 12, ou: ["late"] },
  plateau: { nom: "Plateau de fruits de mer", emoji: "🦞", prix: 45000, faim: 85, loisirs: 20, social: 6, ou: ["late"] },
  wagyu: { nom: "Filet de bœuf et truffe", emoji: "🥩", prix: 60000, faim: 90, loisirs: 25, ou: ["late"] },
  poulet: { nom: "Poulet braisé", emoji: "🍗", prix: 3000, faim: 70, loisirs: 8, ou: ["alaba"] },
  riz: { nom: "Riz (1 kg)", emoji: "🍚", prix: 900, faim: 30, ou: ["supermarche", "marche"] },
  yaourt: { nom: "Yaourt", emoji: "🥛", prix: 350, faim: 10, energie: 3, ou: ["supermarche"] },
  biscuits: { nom: "Biscuits", emoji: "🍪", prix: 250, faim: 8, loisirs: 2, ou: ["supermarche"] },
  savon: { nom: "Savon", emoji: "🧼", prix: 400, hygiene: 35, ou: ["supermarche", "marche"] },
  // ---- les cuisines des autres villes (voir lib/jeux/villes.js) : vendues seulement dans leur ville
  fondue: { nom: "Fondue au fromage", emoji: "🧀", prix: 2200, faim: 55, loisirs: 6, ou: ["garba"], villes: ["neige"] },
  soupepotiron: { nom: "Soupe de potiron", emoji: "🍲", prix: 900, faim: 35, energie: 3, ou: ["garba", "marche"], villes: ["neige"] },
  chocolatchaud: { nom: "Chocolat chaud", emoji: "☕", prix: 650, faim: 8, energie: 8, loisirs: 4, ou: ["garba", "alaba", "marche"], villes: ["neige"] },
  saumonfume: { nom: "Saumon fumé et pain de seigle", emoji: "🐟", prix: 2600, faim: 50, loisirs: 4, ou: ["marche"], villes: ["neige"] },
  rostis: { nom: "Galettes de pommes de terre", emoji: "🥔", prix: 1100, faim: 40, ou: ["garba", "marche"], villes: ["neige"] },
  ramen: { nom: "Bol de ramen", emoji: "🍜", prix: 1100, faim: 50, loisirs: 4, ou: ["garba", "marche"], villes: ["asie"] },
  dumplings: { nom: "Raviolis vapeur", emoji: "🥟", prix: 800, faim: 32, ou: ["marche", "garba"], villes: ["asie"] },
  takoyaki: { nom: "Boulettes de poulpe grillées", emoji: "🍡", prix: 700, faim: 24, loisirs: 4, ou: ["marche"], villes: ["asie"] },
  riznuit: { nom: "Riz sauté de nuit", emoji: "🍚", prix: 950, faim: 45, ou: ["marche", "garba"], villes: ["asie"] },
  bubbletea: { nom: "Thé glacé aux perles", emoji: "🧋", prix: 600, faim: 6, energie: 6, loisirs: 6, ou: ["marche", "garba", "alaba"], villes: ["asie"] },
  burger: { nom: "Burger maison", emoji: "🍔", prix: 1500, faim: 50, loisirs: 4, ou: ["garba", "alaba"], villes: ["ameriques"] },
  tacos: { nom: "Tacos au bœuf", emoji: "🌮", prix: 1200, faim: 40, loisirs: 4, ou: ["garba", "marche"], villes: ["ameriques"] },
  cotes: { nom: "Côtes de porc barbecue", emoji: "🍖", prix: 3500, faim: 70, loisirs: 8, ou: ["alaba"], villes: ["ameriques"] },
  epimais: { nom: "Épi de maïs grillé", emoji: "🌽", prix: 500, faim: 18, ou: ["marche"], villes: ["ameriques"] },
  pancakes: { nom: "Pancakes au sirop d’érable", emoji: "🥞", prix: 1000, faim: 35, loisirs: 4, ou: ["garba"], villes: ["ameriques"] },
  // la paillote de la plage
  coco: { nom: "Noix de coco fraîche", emoji: "🥥", prix: 500, faim: 8, energie: 4, loisirs: 4, ou: ["plage"] },
  brochettes: { nom: "Brochettes de bœuf", emoji: "🍢", prix: 1500, faim: 45, loisirs: 4, ou: ["plage", "alaba"] },
  crevettes: { nom: "Crevettes grillées", emoji: "🦐", prix: 3500, faim: 55, loisirs: 8, ou: ["plage"] },
  glace: { nom: "Glace", emoji: "🍦", prix: 600, faim: 6, loisirs: 8, ou: ["plage", "supermarche"] },
  // ---- le supermarche : les rayons (voir RAYONS), chaque article a son nom et sa photo dans le catalogue
  croissant: { nom: "Croissant", emoji: "🥐", prix: 300, faim: 9, ou: ["supermarche"] },
  brioche: { nom: "Brioche", emoji: "🍞", prix: 450, faim: 12, loisirs: 2, ou: ["supermarche"] },
  gateau: { nom: "Gâteau au chocolat (part)", emoji: "🍰", prix: 700, faim: 12, loisirs: 8, ou: ["supermarche"] },
  pates: { nom: "Spaghettis (500 g)", emoji: "🍝", prix: 600, faim: 30, ou: ["supermarche"] },
  haricots: { nom: "Haricots en boîte", emoji: "🥫", prix: 700, faim: 22, ou: ["supermarche"] },
  sardines: { nom: "Sardines à l’huile (boîte)", emoji: "🐟", prix: 800, faim: 22, ou: ["supermarche"] },
  thon: { nom: "Thon en boîte", emoji: "🐟", prix: 1100, faim: 26, ou: ["supermarche"] },
  mais: { nom: "Maïs doux (boîte)", emoji: "🌽", prix: 650, faim: 16, ou: ["supermarche"] },
  nouilles: { nom: "Nouilles instantanées", emoji: "🍜", prix: 300, faim: 22, ou: ["supermarche"] },
  cereales: { nom: "Céréales du matin", emoji: "🥣", prix: 1800, faim: 22, energie: 4, ou: ["supermarche"] },
  confiture: { nom: "Confiture de fruits", emoji: "🍓", prix: 900, faim: 12, loisirs: 2, ou: ["supermarche"] },
  cacao: { nom: "Chocolat en poudre", emoji: "🍫", prix: 2200, faim: 10, loisirs: 6, energie: 4, ou: ["supermarche"] },
  laitpoudre: { nom: "Lait en poudre", emoji: "🥛", prix: 1500, faim: 14, energie: 3, ou: ["supermarche"] },
  laitfrais: { nom: "Lait frais (1 L)", emoji: "🥛", prix: 900, faim: 12, energie: 4, ou: ["supermarche"] },
  fromage: { nom: "Fromage (portions)", emoji: "🧀", prix: 800, faim: 14, loisirs: 2, ou: ["supermarche"] },
  oeufs: { nom: "Œufs (boîte de 6)", emoji: "🥚", prix: 1200, faim: 24, ou: ["supermarche"] },
  jambon: { nom: "Jambon (4 tranches)", emoji: "🥓", prix: 1800, faim: 20, ou: ["supermarche"] },
  pommes: { nom: "Pommes", emoji: "🍎", prix: 900, faim: 13, ou: ["supermarche"] },
  oranges: { nom: "Oranges", emoji: "🍊", prix: 700, faim: 12, energie: 2, ou: ["supermarche"] },
  ananasfruit: { nom: "Ananas", emoji: "🍍", prix: 1200, faim: 16, loisirs: 2, ou: ["supermarche"] },
  papaye: { nom: "Papaye", emoji: "🍈", prix: 1000, faim: 14, ou: ["supermarche"] },
  tomates: { nom: "Tomates", emoji: "🍅", prix: 600, faim: 8, ou: ["supermarche"] },
  avocat: { nom: "Avocat", emoji: "🥑", prix: 800, faim: 14, ou: ["supermarche"] },
  eaugrande: { nom: "Eau minérale (1,5 L)", emoji: "💧", prix: 700, faim: 2, energie: 4, ou: ["supermarche"] },
  colagrand: { nom: "Cola (1 L)", emoji: "🥤", prix: 900, loisirs: 8, energie: 5, ou: ["supermarche"] },
  jusorange: { nom: "Jus d’orange (1 L)", emoji: "🧃", prix: 1500, faim: 6, loisirs: 4, energie: 4, ou: ["supermarche"] },
  jusananas: { nom: "Jus d’ananas (1 L)", emoji: "🧃", prix: 1500, faim: 6, loisirs: 4, energie: 4, ou: ["supermarche"] },
  maltabouteille: { nom: "Boisson maltée (bouteille)", emoji: "🥤", prix: 700, faim: 5, energie: 5, ou: ["supermarche"] },
  bierecave: { nom: "Bière blonde (33 cl)", emoji: "🍺", prix: 800, loisirs: 8, social: 3, alcool: 14, ou: ["supermarche"] },
  brunecave: { nom: "Bière brune (33 cl)", emoji: "🍺", prix: 900, loisirs: 8, social: 3, alcool: 15, ou: ["supermarche"] },
  vintable: { nom: "Vin rouge de table", emoji: "🍷", prix: 5500, loisirs: 18, social: 10, alcool: 42, ou: ["supermarche"] },
  bordeauxcave: { nom: "Bordeaux rouge (bouteille)", emoji: "🍷", prix: 12000, loisirs: 22, social: 12, alcool: 45, ou: ["supermarche"] },
  rosecave: { nom: "Rosé (bouteille)", emoji: "🍾", prix: 8500, loisirs: 20, social: 12, alcool: 40, ou: ["supermarche"] },
  chardocave: { nom: "Chardonnay (bouteille)", emoji: "🍾", prix: 9500, loisirs: 20, social: 12, alcool: 41, ou: ["supermarche"] },
  champcave: { nom: "Champagne brut (bouteille)", emoji: "🍾", prix: 38000, loisirs: 28, social: 22, alcool: 48, ou: ["supermarche"] },
  whiskycave: { nom: "Whisky écossais (70 cl)", emoji: "🥃", prix: 28000, loisirs: 24, social: 10, alcool: 60, ou: ["supermarche"] },
  rhumcave: { nom: "Rhum ambré (70 cl)", emoji: "🥃", prix: 15000, loisirs: 22, social: 10, alcool: 55, ou: ["supermarche"] },
  vodkacave: { nom: "Vodka (70 cl)", emoji: "🥃", prix: 14000, loisirs: 22, social: 10, alcool: 55, ou: ["supermarche"] },
  cognaccave: { nom: "Cognac (70 cl)", emoji: "🥃", prix: 45000, loisirs: 26, social: 12, alcool: 58, ou: ["supermarche"] },
  dentifrice: { nom: "Dentifrice", emoji: "🪥", prix: 800, hygiene: 20, ou: ["supermarche"] },
  shampoing: { nom: "Shampoing", emoji: "🧴", prix: 1500, hygiene: 30, ou: ["supermarche"] },
  geldouche: { nom: "Gel douche", emoji: "🧴", prix: 1400, hygiene: 38, ou: ["supermarche"] },
  deodorant: { nom: "Déodorant", emoji: "🧴", prix: 1200, hygiene: 15, social: 3, ou: ["supermarche"] },
  parfum: { nom: "Parfum", emoji: "🌸", prix: 6000, hygiene: 10, social: 10, ou: ["supermarche"] },
  chips: { nom: "Chips (sachet)", emoji: "🥔", prix: 400, faim: 8, loisirs: 3, ou: ["supermarche"] },
  tablette: { nom: "Tablette de chocolat", emoji: "🍫", prix: 600, faim: 6, loisirs: 8, ou: ["supermarche"] },
  bonbons: { nom: "Bonbons", emoji: "🍬", prix: 200, loisirs: 4, ou: ["supermarche"] },
  arachides: { nom: "Arachides grillées", emoji: "🥜", prix: 300, faim: 8, ou: ["supermarche"] },
  chewing: { nom: "Chewing-gum", emoji: "🫧", prix: 150, social: 2, ou: ["supermarche"] },
};
// Les rayons du supermarche (dans l'ordre du magasin) : chaque article y est range ; « 18+ » : la cave est reservee aux majeurs.
export const RAYONS = [
  { id: "boulangerie", nom: "Boulangerie", emoji: "🥖", articles: ["pain", "croissant", "brioche", "gateau"] },
  { id: "fruits", nom: "Fruits et légumes", emoji: "🍎", articles: ["banane", "mangue", "pommes", "oranges", "ananasfruit", "papaye", "tomates", "avocat"] },
  { id: "epicerie", nom: "Épicerie", emoji: "🥫", articles: ["riz", "pates", "nouilles", "haricots", "sardines", "thon", "mais", "cereales", "confiture", "cacao", "laitpoudre"] },
  { id: "frais", nom: "Produits frais", emoji: "🥛", articles: ["yaourt", "laitfrais", "fromage", "oeufs", "jambon", "glace"] },
  { id: "boissons", nom: "Boissons", emoji: "🥤", articles: ["eau", "eaugrande", "colagrand", "jusorange", "jusananas", "maltabouteille"] },
  { id: "snacks", nom: "Snacks et sucreries", emoji: "🍫", articles: ["biscuits", "chips", "tablette", "bonbons", "arachides", "chewing"] },
  { id: "hygiene", nom: "Hygiène et beauté", emoji: "🧼", articles: ["savon", "dentifrice", "shampoing", "geldouche", "deodorant", "parfum"] },
  { id: "cave", nom: "Cave (18+)", emoji: "🍷", majeur: true, articles: ["bierecave", "brunecave", "vintable", "bordeauxcave", "rosecave", "chardocave", "champcave", "whiskycave", "rhumcave", "vodkacave", "cognaccave"] },
];
// A l'Espace Cascade. « alcool » : degre d'ivresse ajoute (reserve aux 18 ans et plus). « cat » : le rayon de la carte.
const soft = (nom, emoji, prix, extra = {}) => ({ nom, emoji, prix, cat: "soft", loisirs: 4, energie: 2, ...extra });
const alc = (cat, nom, emoji, prix, alcool, extra = {}) => ({ nom, emoji, prix, cat, loisirs: 6 + Math.round(alcool / 4), social: 3 + Math.round(alcool / 8), alcool, ...extra });
export const BOISSONS = {
  // ---- les boissons fraiches (sans alcool)
  bissap: soft("Jus de bissap", "🌺", 400, { faim: 4 }),
  gnamakoudji: soft("Gnamakoudji (gingembre)", "🫚", 400, { faim: 4, energie: 4 }),
  baobab: soft("Jus de baobab (bouye)", "🥤", 450, { faim: 6, energie: 0 }),
  sucrerie: soft("Sucrerie (soda)", "🥤", 500, { loisirs: 5, energie: 3 }),
  eaumin: soft("Eau minérale (50 cl)", "💧", 500, { loisirs: 1, energie: 3 }),
  cola: soft("Cola (33 cl)", "🥤", 600, { loisirs: 6, energie: 4 }),
  orange: soft("Jus d’orange pressé", "🍊", 1200, { faim: 4, loisirs: 5, energie: 4 }),
  ananas: soft("Jus d’ananas frais", "🍍", 1200, { faim: 4, loisirs: 5, energie: 4 }),
  malta: soft("Boisson maltée", "🥫", 700, { faim: 5, energie: 5 }),
  citronnade: soft("Citronnade maison", "🍋", 800, { loisirs: 5, energie: 3 }),
  eaucoco: soft("Eau de coco", "🥥", 900, { faim: 3, energie: 4 }),
  cafe: soft("Café noir", "☕", 600, { loisirs: 3, energie: 9 }),
  thementhe: soft("Thé à la menthe", "🍵", 500, { loisirs: 5, energie: 4, social: 2 }),
  // ---- les bieres et boissons du pays
  biere: alc("biere", "Bière blonde (33 cl)", "🍺", 1000, 14),
  pression: alc("biere", "Pression (demi)", "🍺", 900, 10),
  brune: alc("biere", "Bière brune", "🍺", 1200, 15),
  stout: alc("biere", "Bière noire (stout)", "🍺", 1500, 17),
  panache: alc("biere", "Panaché", "🍻", 800, 6),
  cidre: alc("biere", "Cidre brut", "🍏", 1800, 10),
  bangui: alc("local", "Bangui (vin de palme)", "🥥", 800, 12),
  koutoukou: alc("local", "Koutoukou (eau-de-vie de palme)", "🥃", 1500, 28),
  // ---- les vins au verre
  vin: alc("vin", "Verre de vin rouge", "🍷", 2500, 18),
  vinblanc: alc("vin", "Verre de vin blanc", "🥂", 2800, 17),
  rose: alc("vin", "Verre de rosé", "🌸", 2600, 16),
  bordeaux: alc("vin", "Bordeaux rouge (verre)", "🍷", 3200, 18),
  bourgogne: alc("vin", "Bourgogne rouge (verre)", "🍷", 4200, 18),
  cotesdurhone: alc("vin", "Côtes-du-Rhône (verre)", "🍷", 3000, 18),
  chianti: alc("vin", "Chianti (verre)", "🍷", 3500, 17),
  chardonnay: alc("vin", "Chardonnay (verre)", "🥂", 3500, 17),
  sauvignon: alc("vin", "Sauvignon blanc (verre)", "🥂", 3300, 16),
  muscat: alc("vin", "Muscat doux (verre)", "🥂", 3000, 13),
  // ---- les bouteilles de vin (a partager)
  bouteillerouge: alc("bouteille", "Bouteille de vin rouge (à partager)", "🍾", 14000, 45, { loisirs: 22, social: 18 }),
  bouteilleblanc: alc("bouteille", "Bouteille de vin blanc (à partager)", "🍾", 12500, 42, { loisirs: 22, social: 18 }),
  boutrose: alc("bouteille", "Rosé de Provence (bouteille)", "🍾", 16000, 40, { loisirs: 22, social: 18 }),
  boutchianti: alc("bouteille", "Chianti Classico (bouteille)", "🍾", 22000, 45, { loisirs: 22, social: 18 }),
  boutrioja: alc("bouteille", "Rioja Reserva (bouteille)", "🍾", 24000, 46, { loisirs: 22, social: 18 }),
  boutchablis: alc("bouteille", "Chablis (bouteille)", "🍾", 28000, 42, { loisirs: 22, social: 18 }),
  boutsaintemilion: alc("bouteille", "Saint-Émilion grand cru (bouteille)", "🍾", 32000, 46, { loisirs: 24, social: 20 }),
  boutchateauneuf: alc("bouteille", "Châteauneuf-du-Pape (bouteille)", "🍾", 38000, 48, { loisirs: 24, social: 20 }),
  boutpommard: alc("bouteille", "Bourgogne Pommard (bouteille)", "🍾", 48000, 47, { loisirs: 26, social: 20 }),
  // ---- champagnes et bulles
  prosecco: alc("champagne", "Prosecco (verre)", "🥂", 4000, 15),
  coupe: alc("champagne", "Coupe de champagne", "🥂", 7000, 20, { loisirs: 14, social: 8 }),
  champagne: alc("champagne", "Bouteille de champagne (fête !)", "🍾", 55000, 50, { loisirs: 30, social: 25 }),
  champrose: alc("champagne", "Champagne rosé (bouteille)", "🍾", 75000, 50, { loisirs: 32, social: 26 }),
  cuvee: alc("champagne", "Grande cuvée (bouteille)", "🍾", 150000, 52, { loisirs: 40, social: 30 }),
  // ---- les spiritueux, au verre (4 cl)
  whisky: alc("spiritueux", "Whisky écossais", "🥃", 6000, 30),
  bourbon: alc("spiritueux", "Bourbon", "🥃", 6500, 30),
  vodka: alc("spiritueux", "Vodka", "🥃", 4500, 28),
  gin: alc("spiritueux", "Gin", "🥃", 5000, 27),
  rhumblanc: alc("spiritueux", "Rhum blanc", "🥃", 4000, 28),
  rhumambre: alc("spiritueux", "Rhum ambré", "🥃", 5500, 29),
  cognac: alc("spiritueux", "Cognac", "🥃", 9000, 30),
  tequila: alc("spiritueux", "Tequila", "🥃", 5000, 28),
  pastis: alc("spiritueux", "Pastis", "🥃", 3500, 18),
  liqueurcafe: alc("spiritueux", "Liqueur de café", "🥃", 4500, 20),
  // ---- les cocktails
  cocktail: alc("cocktail", "Cocktail de la maison", "🍹", 4500, 22, { loisirs: 14, social: 6 }),
  mojito: alc("cocktail", "Mojito", "🍹", 4800, 18),
  pinacolada: alc("cocktail", "Piña colada", "🍹", 5200, 18),
  caipirinha: alc("cocktail", "Caïpirinha", "🍹", 5000, 22),
  margarita: alc("cocktail", "Margarita", "🍸", 5200, 22),
  planteur: alc("cocktail", "Planteur", "🍹", 4500, 16),
  spritz: alc("cocktail", "Spritz", "🍹", 4800, 14),
  sunrise: alc("cocktail", "Tequila sunrise", "🍹", 5000, 20),
};
export const SECTIONS_BOISSONS = [
  ["soft", "🥤 Boissons fraîches"], ["biere", "🍺 Bières"], ["local", "🌴 Boissons du pays"], ["vin", "🍷 Vins au verre"],
  ["bouteille", "🍾 Bouteilles de vin"], ["champagne", "🥂 Champagnes et bulles"], ["spiritueux", "🥃 Spiritueux"], ["cocktail", "🍹 Cocktails"],
];
// Les bars de la ville : leur prix (un facteur sur le catalogue, comme dans la vraie vie) et ce qu'ils servent.
// Les boissons alcoolisees restent reservees aux 18 ans et plus, partout.
const TOUTES = Object.keys(BOISSONS);
const SANS_ALCOOL = TOUTES.filter((k) => !BOISSONS[k].alcool);
export const BARS = {
  alaba: { nom: "Bar de l’Espace Cascade", facteur: 1, boissons: TOUTES },
  plage: { nom: "Paillote de la plage", facteur: 1.2, boissons: [...SANS_ALCOOL, "biere", "pression", "panache", "bangui", "vin", "vinblanc", "rose", "muscat", "prosecco", "coupe", "cocktail", "mojito", "pinacolada", "caipirinha", "planteur", "spritz", "sunrise"] },
  late: { nom: "Bar Laté", facteur: 1.6, boissons: TOUTES },
  "ile-late": { nom: "Bar de l’île Laté", facteur: 1.4, boissons: TOUTES },
  "resto-bistro": { nom: "Boissons du café", facteur: 1.1, boissons: SANS_ALCOOL },
  "resto-terrasse": { nom: "Bar de la terrasse", facteur: 1.2, boissons: TOUTES },
  "resto-grill": { nom: "Boissons du grill", facteur: 1, boissons: [...SANS_ALCOOL, "biere", "pression"] },
  "resto-gala": { nom: "Cave de la table de gala", facteur: 1.9, boissons: TOUTES },
  vip: { nom: "Bar du salon VIP", facteur: 0.8, boissons: TOUTES, vip: true },
  jeux: { nom: "Comptoir de la salle de jeux", facteur: 0.9, boissons: [...SANS_ALCOOL.filter((k) => !["orange", "ananas"].includes(k)), "biere", "pression"] },
};
// ECHELLE.prix : le niveau de prix de la ville, pose UNE fois par le navigateur (une seule ville par page). Le serveur, lui, ne
// le touche jamais (plusieurs villes dans la meme isolate) : il passe le facteur de sa ville en dernier argument.
export const ECHELLE = { prix: 1 };
export const prixBoisson = (id, bar = "alaba", ville = 1) => Math.round((BOISSONS[id]?.prix || 0) * (BARS[bar]?.facteur || 1) * ville * ECHELLE.prix / 50) * 50;
export const prixNourriture = (id, facteur = 1, ville = 1) => Math.round((NOURRITURE[id]?.prix || 0) * facteur * ville * ECHELLE.prix);
// un plat vendu dans cette ville ? (sans « villes » : partout)
export const venduDans = (art, ville) => !art?.villes || art.villes.includes(baseDeVille(ville || "afrique"));      // un plat se vend dans tout le pays

// Les services des lieux de la ville : on paie une fois, les besoins (et l'XP) montent. Chaque service a son lieu.
export const SERVICES = {
  sport: { lieu: "palais-sports", nom: "Séance de sport au Palais des sports", emoji: "🏋️", prix: 1500, besoins: { loisirs: 25, energie: -12, hygiene: -10, social: 5 }, xp: 25 },
  spectacle: { lieu: "culture", nom: "Spectacle au Palais de la culture", emoji: "🎭", prix: 2000, besoins: { loisirs: 30, social: 10 }, xp: 20 },
  bateau: { lieu: "gare-lagunaire", nom: "Promenade en bateau-bus sur la lagune", emoji: "⛴️", prix: 1000, besoins: { loisirs: 22, social: 6 }, xp: 15 },
  foot: { lieu: "stade", nom: "Match de foot de quartier", emoji: "⚽", prix: 0, besoins: { loisirs: 18, energie: -8, social: 8 }, xp: 15 },
  transat: { lieu: "plage", nom: "Transat et parasol à la plage", emoji: "🏖️", prix: 500, besoins: { energie: 20, loisirs: 8 }, xp: 5 },
  baignade: { lieu: "plage", nom: "Baignade dans la lagune", emoji: "🏊", prix: 0, besoins: { loisirs: 15, hygiene: 15, energie: -4 }, xp: 8 },
  volley: { lieu: "plage", nom: "Volley de plage entre amis", emoji: "🏐", prix: 0, besoins: { loisirs: 20, social: 10, energie: -8 }, xp: 12 },
  blagues: { lieu: "plage", nom: "Soirée blagues et fous rires", emoji: "😂", prix: 0, besoins: { loisirs: 14, social: 14 }, xp: 6 },
  jeton: { lieu: "jeux", nom: "Jeton de la salle de jeux", emoji: "🪙", prix: 300, besoins: { loisirs: 12 }, xp: 5 },
  karaoke: { lieu: "jeux", nom: "Karaoké avec les amis", emoji: "🎤", prix: 800, besoins: { loisirs: 22, social: 14 }, xp: 10 },
};
export const PAUSE_SERVICE_MS = 20000;

// La voiture offerte a tout le monde des l'arrivee (les autres s'achetent a la concession).
export const VEHICULE_OFFERT = "woro";
export const IVRESSE_MAX = 100;                 // au-dela : trou noir, on se reveille au CHU (et on paie)
export const IVRESSE_BAISSE = 3;                // points par minute
export const FRAIS_CHU = 5000;

// Les vehicules : prix, niveau minimal, et le comportement (voir villa-client/conduite.js).
export const VEHICULES = {
  velo: { nom: "Vélo de ville", emoji: "🚲", prix: 15000, niveau: 1, sorte: "velo", code: 27 },
  djakarta: { nom: "Moto djakarta", emoji: "🛵", prix: 450000, niveau: 3, sorte: "moto", code: 22 },
  woro: { nom: "Woro-woro (berline)", emoji: "🚕", prix: 9000000, niveau: 5, sorte: "voiture", code: 28 },
  quatre: { nom: "4x4 Lagune", emoji: "🚙", prix: 45000000, niveau: 8, sorte: "voiture", code: 29 },
  gt: { nom: "Sportive Libertia GT", emoji: "🏎️", prix: 120000000, niveau: 12, sorte: "voiture", code: 30 },
  // une creation de Libertia (aucune marque) : un roadster electrique a propulseurs, qui saute et plane un instant
  eclair: { nom: "Éclair Libertia (roadster à propulseurs)", emoji: "⚡", prix: 250000000, niveau: 20, sorte: "voiture", code: 31 },
  // la gamme de la concession (noms inventes, aucune marque) : memes modeles 3D que les autres, d'autres reglages et teintes.
  // « code » : le numero reseau du vehicule (le meme dans villa-client/conduite.js) ; « ville » : une indication (jamais un filtre).
  citadine: { nom: "Citadine Cauri", emoji: "🚗", prix: 3500000, niveau: 4, sorte: "voiture", code: 75, cat: "citadine" },
  scooter: { nom: "Scooter Néon", emoji: "🛵", prix: 1200000, niveau: 4, sorte: "moto", code: 107, cat: "moto", ville: "asie" },
  taxi: { nom: "Taxi Jaune", emoji: "🚖", prix: 12000000, niveau: 6, sorte: "voiture", code: 76, cat: "utilitaire" },
  camionnette: { nom: "Camionnette Savane", emoji: "🚐", prix: 18000000, niveau: 6, sorte: "voiture", code: 77, cat: "utilitaire" },
  pickup: { nom: "Pick-up Brousse", emoji: "🛻", prix: 26000000, niveau: 7, sorte: "voiture", code: 78, cat: "utilitaire" },
  suv: { nom: "SUV Harmattan", emoji: "🚙", prix: 32000000, niveau: 7, sorte: "voiture", code: 79, cat: "suv" },
  neige: { nom: "Boréal 4x4 (spécial neige)", emoji: "🏔️", prix: 55000000, niveau: 9, sorte: "voiture", code: 80, cat: "suv", ville: "neige" },
  sportive: { nom: "Sportive Mistral", emoji: "🏎️", prix: 75000000, niveau: 10, sorte: "voiture", code: 81, cat: "sport" },
  toutterrain: { nom: "Baroudeur 4x4 Dune", emoji: "🛻", prix: 62000000, niveau: 10, sorte: "voiture", code: 82, cat: "suv" },
  supercar: { nom: "Supercar Zénith", emoji: "🏁", prix: 190000000, niveau: 16, sorte: "voiture", code: 83, cat: "supercar" },
  // les vehicules typiques de chaque ville (pays-specifiques) : en vente seulement a SA concession (on peut les conduire partout ensuite)
  // codes 84-87 (41-44 etaient deja au grand catalogue) ; le pick-up de Rocamar s'appelle « mesa » (« pickup » est celui de la concession)
  gbaka: { nom: "Gbaka (minibus de quartier)", emoji: "🚐", prix: 18000000, niveau: 6, sorte: "voiture", code: 84, cat: "utilitaire", seulementEn: "afrique" },
  neigeux: { nom: "4x4 des neiges (pneus cloutés)", emoji: "🚙", prix: 38000000, niveau: 8, sorte: "voiture", code: 85, cat: "suv", seulementEn: "neige" },
  kei: { nom: "Kei-car de ruelle (mini-voiture)", emoji: "🚗", prix: 6000000, niveau: 4, sorte: "voiture", code: 86, cat: "citadine", seulementEn: "asie" },
  mesa: { nom: "Pick-up Mesa V8", emoji: "🛻", prix: 60000000, niveau: 10, sorte: "voiture", code: 87, cat: "utilitaire", seulementEn: "ameriques" },
  // le luxe : la limousine (a la concession) et les bateaux (a la marina du port, voir lib/jeux/ville.js : la mer)
  limousine: { nom: "Limousine Prestige", emoji: "🚘", prix: 150000000, niveau: 18, sorte: "voiture", code: 35 },
  jetski: { nom: "Jet-ski", emoji: "🌊", prix: 8000000, niveau: 10, sorte: "bateau", code: 36 },
  vedette: { nom: "Vedette rapide", emoji: "🚤", prix: 90000000, niveau: 14, sorte: "bateau", code: 37 },
  voilier: { nom: "Voilier", emoji: "⛵", prix: 180000000, niveau: 16, sorte: "bateau", code: 38 },
  yacht: { nom: "Yacht de luxe", emoji: "🛥️", prix: 4500000000, niveau: 22, sorte: "bateau", code: 39 },
  // les aeronefs (helicoptere, jet prive) : en vente a la concession ; prix en FCFA proches du reel (1 USD ~ 600 F)
  helico: { nom: "Hélicoptère", emoji: "🚁", prix: 1200000000, niveau: 24, sorte: "air", code: 33 },
  jet: { nom: "Jet privé", emoji: "🛩️", prix: 3600000000, niveau: 26, sorte: "air", code: 34 },
  // la voiture de police : pas en vente, donnee aux policiers en service (voir villa-serveur/ville-action.js)
  police: { nom: "Voiture de police", emoji: "🚓", prix: 0, niveau: 1, sorte: "voiture", code: 32, cache: true },
  // le grand catalogue (citadines, SUV, supercars, hypercars, collection, motos, bateaux, avions, helicos) : lib/jeux/vehicules-luxe.js
  ...CATALOGUE,
  // les montures des pays (chevaux, quads) : en LOCATION seulement (jamais a la concession : « cache »), voir lib/jeux/chevaux.js
  ...Object.fromEntries(Object.entries(MONTURES).map(([k, m]) => [k, { nom: m.nom, emoji: m.emoji, prix: 0, niveau: 1, sorte: "moto", code: m.code, cache: true, monture: true }])),
};
for (const [k, c] of Object.entries(CAT_DE_BASE)) if (VEHICULES[k]) VEHICULES[k].cat = c;
// le code d'activite (reseau) de chaque vehicule, et l'inverse : 22 moto, 27 velo, 28-32 voitures, 33-34 aeronefs, 35 limousine,
// 36-39 bateaux, puis le catalogue (41-74 voitures, 100-106 motos, 120-126 bateaux, 150-172 aeronefs) et la gamme de la
// concession (75-83 voitures, 107 scooter) : un code ne sert qu'a un seul vehicule (verifie par le banc essai_integration)
export const TYPE_DE_CODE = Object.fromEntries(Object.entries(VEHICULES).filter(([, d]) => d.code).map(([k, d]) => [d.code, k]));
export const VEHICULE_DE_CODE = TYPE_DE_CODE;
export const CODE_MAX_VEHICULE = Math.max(...Object.keys(TYPE_DE_CODE).map(Number));
export const CODE_MAX = 199;
export const estVoiture = (type) => ["voiture", "moto"].includes(VEHICULES[type]?.sorte);   // sur roues (ni velo, bateau, aeronef)
// la concession montre tout ce qui s'achete : voitures et motos (le serveur refuse ce que le niveau ou l'argent ne permet pas)
export const enVente = (d) => Boolean(d && !d.cache && d.prix > 0);
// les voitures et motos du catalogue (abimables, garables pour les voitures)
export const CATALOGUE_ROUTE = Object.fromEntries(Object.entries(CATALOGUE).filter(([, d]) => d.sorte === "voiture" || d.sorte === "moto"));
// la sorte d'un code d'activite (null : a pied, ou une activite qui n'est pas un vehicule)
export const sorteDeCode = (a) => VEHICULES[VEHICULE_DE_CODE[a]]?.sorte || null;
// au volant d'une voiture ou d'une moto (pas un velo, ni un bateau, ni un aeronef) ; 21 : la voiture du circuit de la villa
export const codeRoute = (a) => a === 21 || ["voiture", "moto"].includes(sorteDeCode(a));
export const codeAir = (a) => sorteDeCode(a) === "air";
// la famille de vol d'un aeronef : « helico » (vol stationnaire) ou « jet » (avions : il faut prendre de la vitesse pour decoller)
export const familleAir = (k) => (VEHICULES[k]?.sorte !== "air" ? null : k === "helico" || VEHICULES[k]?.cat === "helico" ? "helico" : "jet");
export const vmaxAir = (k) => VEHICULES[k]?.jeu?.vmax || (familleAir(k) === "helico" ? 38 : 85);
// l'entretien d'un vehicule de collection coute moins (il prend de la valeur au garage) : coefficient sur l'entretien journalier
export const coefEntretien = (k) => ({ unique: 0.25, inestimable: 0.15, "tres-rare": 0.4, rare: 0.6 })[VEHICULES[k]?.rarete] ?? 1;
// un vehicule est-il en vente dans cette ville ? (les vehicules typiques, « seulementEn », ne se vendent que chez eux ;
// « ville » de la gamme de la concession n'est qu'une indication, jamais un filtre)
export const venduEn = (d, ville) => !d.seulementEn || d.seulementEn === baseDeVille(ville);      // un vehicule typique se vend dans tout son pays
export const LOCATION_VELO = 300;               // un velo de location a la gare, le temps d'un trajet

// Les blocs de construction (1 m) : prix a l'unite. « lum » : il eclaire la nuit ; « verre » : transparent.
export const BLOCS = {
  1: { nom: "Terre", couleur: "#9A6B43", prix: 10 },
  2: { nom: "Brique", couleur: "#B5523B", prix: 25 },
  3: { nom: "Parpaing", couleur: "#A8A49C", prix: 20 },
  4: { nom: "Bois", couleur: "#9C6B3C", prix: 30 },
  5: { nom: "Béton blanc", couleur: "#E8E6E1", prix: 30 },
  6: { nom: "Verre", couleur: "#9FD3E8", prix: 60, verre: true },
  7: { nom: "Tôle", couleur: "#8E949A", prix: 20 },
  8: { nom: "Carrelage", couleur: "#DCE7EF", prix: 40 },
  9: { nom: "Wax orange", couleur: "#F97316", prix: 50 },
  10: { nom: "Wax bleu", couleur: "#2563EB", prix: 50 },
  11: { nom: "Wax vert", couleur: "#16A34A", prix: 50 },
  12: { nom: "Peinture jaune", couleur: "#FACC15", prix: 35 },
  13: { nom: "Peinture rose", couleur: "#F472B6", prix: 35 },
  14: { nom: "Noir", couleur: "#1F2937", prix: 35 },
  15: { nom: "Lampe", couleur: "#FFF3B0", prix: 300, lum: true },
  16: { nom: "Herbe", couleur: "#4E9A3A", prix: 15 },
  17: { nom: "Marbre", couleur: "#F1EDE6", prix: 120 },
  18: { nom: "Or (déco)", couleur: "#E0B43A", prix: 800 },
  19: { nom: "Eau de piscine (on y nage)", couleur: "#38BDF8", prix: 400, verre: true, eau: true },
};
// Les meubles : poses comme des blocs (leur case), ils donnent des actions a la maison.
export const MEUBLES = {
  40: { nom: "Natte", emoji: "🧺", prix: 2000, action: "dormir", energie: 35, couleur: "#C9A15B" },
  41: { nom: "Lit", emoji: "🛏️", prix: 45000, action: "dormir", energie: 80, couleur: "#3B82F6" },
  42: { nom: "Douche", emoji: "🚿", prix: 20000, action: "doucher", hygiene: 70, couleur: "#93C5FD" },
  43: { nom: "Frigo", emoji: "🧊", prix: 60000, action: "frigo", couleur: "#E5E7EB" },
  44: { nom: "Télé", emoji: "📺", prix: 80000, action: "tele", loisirs: 30, couleur: "#111827" },
  45: { nom: "Canapé", emoji: "🛋️", prix: 50000, action: "canape", loisirs: 15, energie: 10, couleur: "#7C2D12" },
  46: { nom: "Bureau d’étude", emoji: "🪑", prix: 25000, action: "etudier", couleur: "#A16207" },
  47: { nom: "Plante", emoji: "🪴", prix: 5000, action: null, couleur: "#15803D" },
  48: { nom: "Climatiseur", emoji: "❄️", prix: 250000, action: "clim", energie: 20, loisirs: 10, couleur: "#F8FAFC" },
  50: { nom: "Cuisinière", emoji: "🍳", prix: 40000, action: "cuisiner", couleur: "#9CA3AF" },
  51: { nom: "Ordinateur", emoji: "💻", prix: 180000, action: "ordinateur", loisirs: 18, couleur: "#475569" },
  52: { nom: "Console de jeux", emoji: "🎮", prix: 120000, action: "console", loisirs: 35, energie: -5, social: 5, couleur: "#1E3A8A" },
  53: { nom: "Robot cuisinier", emoji: "🤖", prix: 150000, action: "robotcuisine", faim: 35, loisirs: 5, couleur: "#94A3B8" },
  54: { nom: "Robot majordome", emoji: "🦾", prix: 120000, action: "robotmajordome", energie: 15, hygiene: 15, couleur: "#64748B" },
  55: { nom: "Robot compagnon", emoji: "🧸", prix: 90000, action: "robotcompagnon", social: 25, loisirs: 15, couleur: "#F59E0B" },
  56: { nom: "Drone-caméra", emoji: "🛸", prix: 200000, action: "drone", loisirs: 30, couleur: "#0EA5E9" },
  57: { nom: "Station domotique", emoji: "🏠", prix: 60000, action: "domotique", energie: 10, loisirs: 10, hygiene: 10, couleur: "#22C55E" },
  58: { nom: "Lit double", emoji: "🛏️", prix: 90000, action: "dormir", energie: 90, double: true, couleur: "#EC4899" },     // deux personnes peuvent y dormir ensemble (bonus a deux)
  49: { nom: "Sono", emoji: "🔊", prix: 70000, action: "sono", loisirs: 25, social: 10, couleur: "#0F172A" },
};
// Les PIECES d'architecture (I3) : posees sur la grille de 1 m, tournees dans 4 sens, achetees et payees comme un bloc.
// On achete la piece par sa BASE (60 a 65 : le stock, le prix) ; la piece POSEE garde son sens dans le type :
// base + 100 x sens (sens 0 a 3 : 60-65, 160-165, 260-265, 360-365). Les blocs (1-19) et les meubles (40-58) ne changent pas :
// une maison deja construite se recharge a l'identique, aucune migration. `forme` : voir maison-pieces.js ; `sol` : le plancher
// que la piece offre au joueur ("rampe" = monte de 0 a 1 m dans son sens ; un nombre = hauteur fixe) ; `plein` : on ne la traverse pas.
export const PIECES = {
  60: { nom: "Toit en pente", emoji: "🏠", prix: 90, couleur: "#B5523B", forme: "toit", sol: "rampe" },
  61: { nom: "Porte", emoji: "🚪", prix: 600, couleur: "#7C4A21", forme: "porte", haut: 2 },
  62: { nom: "Fenêtre à cadre", emoji: "🪟", prix: 150, couleur: "#E5E7EB", forme: "fenetre", plein: true },
  63: { nom: "Escalier", emoji: "🪜", prix: 120, couleur: "#9C6B3C", forme: "escalier", sol: "rampe" },
  64: { nom: "Balcon", emoji: "🏖️", prix: 200, couleur: "#D6D3CC", forme: "balcon", sol: 0.15 },
  65: { nom: "Clôture", emoji: "🚧", prix: 60, couleur: "#8B5E34", forme: "cloture", plein: true },
};
export const SENS = 4;
export const typePiece = (base, sens = 0) => base + 100 * sens;
// la piece qu'un type pose : { base, sens, def } ou null. Un type venu du navigateur se lit par entree() (jamais directement).
export function pieceDe(t) {
  const n = Number(t);
  if (!Number.isInteger(n) || n < 0 || n >= 100 * SENS) return null;
  const base = n % 100;
  const def = entree(PIECES, base);
  return def ? { base, sens: (n - base) / 100, def } : null;
}
// la definition d'un type POSE (bloc, meuble ou piece orientee) et sa BASE (la cle du stock) ; 0 / undefined si ce n'est rien du catalogue
export const defDe = (t) => entree(BLOCS, t) || entree(MEUBLES, t) || pieceDe(t)?.def;
export const baseDe = (t) => (entree(BLOCS, t) || entree(MEUBLES, t) ? Number(t) : pieceDe(t)?.base || 0);
export const estPiece = (t) => Boolean(pieceDe(t));

// La maison a deux (facon Sims) : le lit double accueille 2 dormeurs, le proprietaire peut inviter quelques personnes a vivre chez lui.
export const MAISON_INVITES_MAX = 3;                 // au plus par maison (en plus du proprietaire et du locataire)
export const COUCHAGE_MS = 25000;                    // on est « dans le lit » pendant la duree de la sieste
export const BONUS_A_DEUX = { energie: 15, social: 25, loisirs: 10 };   // pour CHACUN des deux dormeurs, une fois par couchage
export const STOCK_MAX = 2000;                      // au plus par materiau
export const estMeuble = (t) => Boolean(entree(MEUBLES, t));
export const prixBloc = (t) => (defDe(t) || { prix: 0 }).prix;

// ---------------------------------------------------------------- les gains (le serveur les applique)
export const GAINS = {
  connexion: [300, 500, 700, 900, 1200, 1500, 2000],     // bonus du jour, selon la serie de jours (7 et plus : 2 000)
  quiz: { argent: 150, xp: 15, max: 40 },                  // une bonne reponse a la bibliotheque (40 payees par jour)
  maths: { victoire: 3000, podium: 1000, bonne: 120, xp: 25 }, // concours de maths : par bonne reponse, et le classement
  natation: { victoire: 2500, podium: 800, finir: 300, xp: 60 },
  velo: { victoire: 2500, podium: 800, finir: 300, xp: 60 },
  course: { victoire: 3000, podium: 1000, finir: 400, xp: 80 }, // le circuit de la villa (a plusieurs)
  caissier: { parArticle: 22, max: 2000, xp: 40 },         // petit boulot : par article bien passe en caisse
  taxi: { parMetre: 4, max: 3000, xp: 50 },              // chauffeur de woro-woro (il faut une voiture)
  partie: { victoire: 800, xp: 50 },                       // une partie gagnee a la villa (echecs, dames, P4…)
};

// ---------------------------------------------------------------- missions du jour (3 tirees au sort chaque jour)
export const MISSIONS = [
  { id: "quiz5", texte: "Réponds juste à 5 questions à la bibliothèque de l’Institut Horizon", but: 5, compte: "quiz", argent: 1500, xp: 80 },
  { id: "maths", texte: "Participe à un concours de maths (amphi A)", but: 1, compte: "maths", argent: 1200, xp: 60 },
  { id: "natation", texte: "Fais une course de natation à la Piscine d’État", but: 1, compte: "natation", argent: 1000, xp: 60 },
  { id: "velo", texte: "Fais une course de vélo à l’hippodrome", but: 1, compte: "velo", argent: 1000, xp: 60 },
  { id: "garba", texte: "Mange un garba chez Tantie Awa", but: 1, compte: "garba", argent: 500, xp: 30 },
  { id: "danse", texte: "Danse 60 secondes à l’Espace Cascade", but: 60, compte: "danse", argent: 800, xp: 40 },
  { id: "blocs", texte: "Pose 30 blocs dans ta maison", but: 30, compte: "blocs", argent: 1000, xp: 50 },
  { id: "parler", texte: "Discute avec 3 personnes différentes", but: 3, compte: "parler", argent: 800, xp: 40 },
  { id: "partie", texte: "Joue une partie à la villa (échecs, dames, Puissance 4…)", but: 1, compte: "partie", argent: 1000, xp: 60 },
  { id: "appel", texte: "Appelle un ami au téléphone", but: 1, compte: "appel", argent: 600, xp: 30 },
  { id: "caissier", texte: "Travaille comme caissier au supermarché", but: 1, compte: "caissier", argent: 800, xp: 40 },
  { id: "geste", texte: "Fais un check ou une poignée de main à quelqu’un", but: 1, compte: "geste", argent: 400, xp: 20 },
  { id: "esatic", texte: "Passe à l’Institut Horizon (Km 4, boulevard des Alizés)", but: 1, compte: "esatic", argent: 300, xp: 20 },
  { id: "courses", texte: "Fais des courses au marché ou au supermarché", but: 1, compte: "courses", argent: 400, xp: 20 },
];
export const BONUS_MISSIONS = { argent: 2000, xp: 150 };
export function missionsDuJour(id, jour) {
  // tirage reproductible (le meme toute la journee pour ce membre)
  let s = 0;
  for (const c of `${id}:${jour}`) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  const liste = [...MISSIONS];
  const choisies = [];
  while (choisies.length < 3 && liste.length) {
    s = (s * 1103515245 + 12345) >>> 0;
    choisies.push(liste.splice(s % liste.length, 1)[0]);
  }
  return choisies.map((m) => ({ id: m.id, fait: 0 }));
}

// ---------------------------------------------------------------- les objectifs (une fois, dans l'ordre : un fil rouge)
export const OBJECTIFS = [
  { id: "ville", texte: "Prends la navette jusqu’à Soléra", argent: 500, xp: 30 },
  { id: "manger", texte: "Mange quelque chose (garba, alloco, pain…)", argent: 300, xp: 20 },
  { id: "reviser", texte: "Réponds juste à une question à la bibliothèque de l’Institut Horizon", argent: 500, xp: 40 },
  { id: "parcelle", texte: "Réclame ta parcelle au lotissement Libertia", argent: 1000, xp: 50 },
  { id: "bloc10", texte: "Pose 10 blocs sur ta parcelle", argent: 800, xp: 50 },
  { id: "ami", texte: "Ajoute un ami (approche-toi de quelqu’un : « Ajouter en ami »)", argent: 800, xp: 50 },
  { id: "emploi", texte: "Trouve un emploi (téléphone : appli Emplois)", argent: 3000, xp: 80 },
  { id: "course", texte: "Termine une course (natation, vélo ou circuit)", argent: 1000, xp: 60 },
  { id: "velo", texte: "Achète ton propre vélo (concession)", argent: 2000, xp: 100 },
  { id: "meuble", texte: "Installe un meuble chez toi (natte, lit…)", argent: 1500, xp: 80 },
  { id: "pote", texte: "Deviens « Pote » avec quelqu’un (passez du temps ensemble)", argent: 2000, xp: 120 },
  { id: "animal", texte: "Adopte un animal de compagnie à l’animalerie", argent: 2000, xp: 60 },
  { id: "moto", texte: "Achète une moto djakarta", argent: 5000, xp: 200 },
  { id: "meilleur", texte: "Choisis ton meilleur pote", argent: 5000, xp: 250 },
  { id: "voiture", texte: "Achète ta première voiture", argent: 10000, xp: 400 },
  { id: "entreprise", texte: "Lance ton entreprise (téléphone : appli Business)", argent: 5000, xp: 120 },
];

// Ce qu'un nombre d'argent devient a l'ecran : « 12 500 F ».
// La monnaie de la ville (lib/jeux/villes.js : monnaieDe). Le serveur ne garde qu'UNE valeur, en francs (F) ; la monnaie locale n'est
// qu'un AFFICHAGE : valeur locale = francs x parF (taux fixe, jamais de calcul en sens inverse sur le compte). Les montants que le
// joueur TAPE sont reconvertis en francs une seule fois, a la saisie (versFcfa) : aucun aller-retour ne rapporte.
export const ECHELLE_MONNAIE = { courante: null };
const espace = (t) => t.replace(/[\u202f\u00a0]/g, " ");
const nombre = (x, dec) => espace(x.toLocaleString("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec }));
export function formaterMonnaie(n, m) {
  if (!m || m.parF === 1) return `${espace(Math.round(n).toLocaleString("fr-FR"))} F`;
  const v = n * m.parF;
  const a = Math.abs(v);
  const entier = Math.round(v * 100) % 100 === 0;
  return `${nombre(v, entier ? 0 : a >= 1000 ? 0 : a >= 100 ? 1 : 2)} ${m.symbole}`;
}
// le taux, a montrer a cote du solde : « 1 cg = 100 F » ou « 1 F = 4 lt »
export const tauxTexte = (m) => (!m || m.parF === 1 ? "1 F = 1 F" : m.parF > 1 ? `1 F = ${nombre(m.parF, 0)} ${m.symbole}` : `1 ${m.symbole} = ${nombre(1 / m.parF, 0)} F`);
// ce que le joueur a tape (dans la monnaie de la ville) devient des francs entiers
export const versFcfa = (local, m = ECHELLE_MONNAIE.courante) => (!m || m.parF === 1 ? Math.round(local) : Math.round(local / m.parF));
export const francs = (n) => formaterMonnaie(n, ECHELLE_MONNAIE.courante);
export const symboleMonnaie = (m = ECHELLE_MONNAIE.courante) => (m ? m.symbole : "F");
// un montant en francs, tel qu'on le montre dans un champ de saisie (monnaie de la ville, 2 decimales au plus)
export const localDe = (f, m = ECHELLE_MONNAIE.courante) => (!m || m.parF === 1 ? f : Math.round(f * m.parF * 100) / 100);
// « 12 500 F » dans un texte venu du serveur (ou ecrit en dur) devient « 125 cg » : seulement les nombres suivis d'un F isole
export function convertirTexte(texte, m = ECHELLE_MONNAIE.courante) {
  if (!m || m.parF === 1 || typeof texte !== "string" || !texte.includes("F")) return texte;
  return texte.replace(/(\d[\d\u202f\u00a0 ]*)\s?F(?![\p{L}\p{N}])/gu, (tout, num) => {
    const n = Number(num.replace(/[\u202f\u00a0 ]/g, ""));
    return Number.isFinite(n) ? formaterMonnaie(n, m) : tout;
  });
}

// ---------------------------------------------------------------- les degats des voitures et le garage
// degats : 0 (neuve) a 100 (en panne). La reparation se paie au garage, en proportion du prix du vehicule.
export const coutReparation = (type, degats) => Math.max(500, Math.round((degats / 100) * (VEHICULES[type]?.prix || 0) * 0.03 / 50) * 50);
