// L'economie du jeu : la bourse (on investit, on trade), les entreprises des joueurs et la fortune (classement Forbes).
// Les cours sont CALCULES (pas stockes) a partir de l'heure et d'une GRAINE secrete gardee par le serveur : sans elle, personne
// ne peut calculer les cours a venir depuis son navigateur ; le serveur envoie les cours, les bougies et les nouvelles.
// Un cours bouge toutes les 30 s. Il suit une MARCHE ALEATOIRE (bruit de valeur a sept echelles, de 6 minutes a 17 jours : les
// periodes ne sont pas des sinusoides qu'on pourrait deviner en regardant le graphique), plus les actualites (bourse-actus.js)
// et les krachs. Toutes les societes sont inventees. Voir docs/ECONOMIE_LIBRE.md.
import { effetActus } from "./bourse-actus.js";

export const TICK_MS = 30000;
export const FRAIS_COURTAGE = 0.005;                       // 0,5 % a l'achat et a la vente (ordre au marche)

export const ACTIFS = [
  { id: "cacao", nom: "Cacao des Îles", emoji: "🍫", cat: "Matières", base: 1200, vol: 0.9, phase: 1.3 },
  { id: "cafe", nom: "Café de Man", emoji: "☕", cat: "Matières", base: 900, vol: 0.8, phase: 4.1 },
  { id: "cajou", nom: "Noix de cajou", emoji: "🥜", cat: "Matières", base: 700, vol: 0.9, phase: 2.2 },
  { id: "or", nom: "Or (once)", emoji: "🥇", cat: "Valeurs sûres", base: 20000, vol: 0.45, phase: 5.5 },
  { id: "obligation", nom: "Obligations d’État de Soléra", emoji: "🏛️", cat: "Obligations", base: 10000, vol: 0.08, phase: 0.9, rendement: 0.0003, liquidite: 8e8, ecart: 0.001 },
  { id: "banque", nom: "Banque du Plateau", emoji: "🏦", cat: "Actions", base: 2500, vol: 0.55, phase: 0.4, rendement: 0.0006 },
  { id: "port", nom: "Port de Soléra Logistics", emoji: "⚓", cat: "Actions", base: 3200, vol: 0.7, phase: 3.3, rendement: 0.0004 },
  { id: "telecom", nom: "Lagune Télécom", emoji: "📡", cat: "Actions", base: 4500, vol: 1.0, phase: 6.0, rendement: 0.0005 },
  { id: "immo", nom: "Immo Soléra", emoji: "🏘️", cat: "Actions", base: 6000, vol: 0.6, phase: 2.9, rendement: 0.0007 },
  { id: "tech", nom: "Horizon Tech", emoji: "💻", cat: "Actions", base: 8000, vol: 1.3, phase: 1.9 },
  { id: "indice", nom: "Fonds Soléra 5 (diversifié)", emoji: "📊", cat: "Fonds", base: 10000, vol: 0, phase: 0, indice: ["banque", "port", "telecom", "immo", "tech"], rendement: 0.00045, liquidite: 6e8, ecart: 0.0015 },
  { id: "voltaika", nom: "Voltaïka Motors (voitures électriques)", emoji: "🚗", cat: "Géants de la tech", base: 12000, vol: 1.5, phase: 7.1, liquidite: 6e8, ecart: 0.003 },
  { id: "baobabsearch", nom: "Baobab Search (moteur de recherche)", emoji: "🔎", cat: "Géants de la tech", base: 15000, vol: 0.9, phase: 3.7, rendement: 0.0003, liquidite: 8e8, ecart: 0.002 },
  { id: "cervodor", nom: "Cervo d’Or (intelligence artificielle)", emoji: "🧠", cat: "Géants de la tech", base: 9000, vol: 1.9, phase: 5.9, liquidite: 4e8, ecart: 0.004 },
  { id: "boussole", nom: "Boussole Lab (IA responsable)", emoji: "🧭", cat: "Géants de la tech", base: 7000, vol: 1.7, phase: 2.4, liquidite: 3e8, ecart: 0.004 },
  { id: "cicoin", nom: "CiCoin (crypto)", emoji: "🪙", cat: "Crypto", base: 500, vol: 2.4, phase: 4.8, liquidite: 8e7, ecart: 0.006 },
];
// Les JEUNES POUSSES : 3 societes cotees a la fois, qui changent toutes les 2 jours (une " generation "). Chacune a 35 % de chances de
// faire FAILLITE avant la fin de sa generation : le cours s'effondre alors a zero en dix minutes, les actions ne valent plus rien. Une
// depeche d'avertissement parait 45 minutes avant. Celles qui survivent sont rachetees : leur cours est fige a la fin de la generation.
export const POUSSES = { slots: 3, generation: 5760, mortalite: 0.35, preavis: 90, effondrement: 20, liquidite: 2e7, ecart: 0.008 };
const NOMS_POUSSES = [["Kaloum Drones", "🚁"], ["Baobab Bio-Énergie", "🌿"], ["Zéphyr Paiements", "💸"], ["Nabil Robotique", "🦾"], ["Lagune Orbitale", "🛰️"], ["Sahel Quantum", "🔬"], ["Cascade Santé", "🧬"], ["Harmattan Jeux", "🎮"], ["Griot Studio", "🎬"], ["Savane Mobilité", "🛴"]];
export const tickDe = (t) => Math.floor(t / TICK_MS);

const bruit = (k, s) => { const x = Math.sin(k * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
const lisse = (x, s) => { const i = Math.floor(x); const f = x - i; const u = f * f * (3 - 2 * f); const a = bruit(i, s) * 2 - 1; const b = bruit(i + 1, s) * 2 - 1; return a + (b - a) * u; };
// echelles (ticks) et amplitudes du bruit de valeur : de 6 minutes a 17 jours
const OCTAVES = [[12, 0.0015], [48, 0.003], [192, 0.006], [768, 0.02], [3072, 0.05], [12288, 0.085], [49152, 0.13]];
const derive = (phase, tick, graine) => {
  const s = phase * 7.31 + (graine % 100003) * 0.0137;
  let x = 0;
  for (const [p, amp] of OCTAVES) x += amp * lisse(tick / p, s + p * 0.001);
  return x;
};

// une jeune pousse designee par son identifiant " pousse:<case>:<generation> " (null si l'identifiant n'en est pas une)
export function pousse(id, graine = 0) {
  if (typeof id !== "string" || !id.startsWith("pousse:")) return null;
  const [, c, g] = id.split(":");
  const slot = Number(c); const gen = Number(g);
  if (!Number.isInteger(slot) || !Number.isInteger(gen) || slot < 0 || slot >= POUSSES.slots || gen < 0) return null;
  const k = gen * POUSSES.slots + slot;
  const gr = (graine % 100003) * 0.0137;
  const debut = gen * POUSSES.generation;
  const meurt = bruit(k, 41.7 + gr) < POUSSES.mortalite;
  const mort = meurt ? debut + Math.floor((0.3 + 0.55 * bruit(k, 43.1 + gr)) * POUSSES.generation) : null;
  const [nom, emoji] = NOMS_POUSSES[k % NOMS_POUSSES.length];
  return { id, slot, gen, nom: `${nom} ${1 + (Math.floor(k / NOMS_POUSSES.length) % 99)}`, emoji, cat: "Jeunes pousses (risque de faillite)", base: Math.round(1500 + 2500 * bruit(k, 45.9 + gr)), vol: 2.2, phase: 8 + k * 1.37, debut, fin: debut + POUSSES.generation, mort, liquidite: POUSSES.liquidite, ecart: POUSSES.ecart, pousse: true };
}
export const poussesDe = (tick, graine = 0) => { const gen = Math.floor(tick / POUSSES.generation); return Array.from({ length: POUSSES.slots }, (_, c) => pousse(`pousse:${c}:${gen}`, graine)); };
export const actif = (id, graine = 0) => ACTIFS.find((a) => a.id === id) || pousse(id, graine) || null;
// tous les actifs que l'on peut acheter maintenant
export const cotes = (tick, graine = 0) => [...ACTIFS, ...poussesDe(tick, graine)];
// les identifiants cotes a un tick donne (pour tirer la cible d'une nouvelle)
const ciblesDe = (graine) => (tick) => [...ACTIFS.filter((a) => !a.indice).map((a) => a.id), ...poussesDe(tick, graine).map((p) => p.id)];
const nomDe = (graine) => (id) => actif(id, graine)?.nom || id;

// Le KRACH : de temps en temps (jour tire avec la graine secrete, environ 1 jour sur 9), la bourse chute pendant 2 h puis remonte.
// L'or est une valeur refuge (il monte un peu), la crypto chute deux fois plus fort, les obligations tiennent. " force " : un debut
// de krach impose (tick), pour les essais en local seulement.
export const KRACH = { bloc: 2880, chance: 0.11, duree: 240, profondeur: 0.3 };
const SENS_ACTUS = { obligation: 0.2, or: 0.5, indice: 0.5, cicoin: 1.5 };      // les nouvelles font plus ou moins bouger selon l'actif
const SENSIBILITE = { or: -0.15, cicoin: 1.8, obligation: 0.1, indice: 1 };
export function krachDe(tick, graine = 0, force = null) {
  const debuts = [];
  const bloc = Math.floor(tick / KRACH.bloc);
  for (const b of [bloc - 1, bloc]) {
    if (bruit(b, 99.5 + graine) < KRACH.chance) debuts.push(b * KRACH.bloc + Math.floor(bruit(b, 7.7 + graine) * (KRACH.bloc - KRACH.duree)));
  }
  if (force !== null && force !== undefined) debuts.push(force);
  let p = 0;
  for (const d of debuts) {
    const x = (tick - d) / KRACH.duree;
    if (x < 0 || x >= 1) continue;
    p = Math.max(p, x < 0.1 ? x / 0.1 : 1 - (x - 0.1) / 0.9);       // chute en 12 min, remontee en ~1 h 48
  }
  return p;                                                          // 0 (rien) a 1 (fond du krach)
}
// le cours d'un actif au tick donne (en francs, arrondi) ; 0 = la societe a fait faillite
export function cours(id, tick, graine = 0, force = null) {
  const a = actif(id, graine);
  if (!a) return 0;
  if (a.indice) {
    let s = 0;
    for (const m of a.indice) s += cours(m, tick, graine, force) / actif(m).base;
    return Math.max(1, Math.round(a.base * s / a.indice.length));
  }
  let t = tick;
  if (a.pousse) {
    t = Math.min(tick, a.fin);                                       // rachetee a la fin de sa generation : cours fige
    if (a.mort !== null && t >= a.mort + POUSSES.effondrement) return 0;
  }
  const krach = krachDe(t, graine, force) * KRACH.profondeur * (SENSIBILITE[id] ?? 1);
  const actus = effetActus(id, t, graine, ciblesDe(graine), nomDe(graine)) * (SENS_ACTUS[id] ?? 1);
  let x = derive(a.phase, t, graine) * a.vol - krach + actus;
  if (a.pousse && a.mort !== null && t >= a.mort - POUSSES.preavis) {
    // la societe coule : glissade pendant le preavis, puis effondrement en dix minutes
    x -= 0.6 * Math.min(1, (t - (a.mort - POUSSES.preavis)) / POUSSES.preavis);
    const fin = Math.min(1, Math.max(0, (t - a.mort) / POUSSES.effondrement));
    return Math.max(0, Math.round(a.base * Math.exp(x) * (1 - fin)));
  }
  return Math.max(1, Math.round(a.base * Math.exp(x)));
}
// le cours est-il celui d'une faillite ?
export const enFaillite = (id, tick, graine = 0) => { const a = pousse(id, graine); return Boolean(a && a.mort !== null && tick >= a.mort + POUSSES.effondrement); };
// n cours de suite (un toutes les " pas " ticks), jusqu'au tick donne
export function historique(id, tick, n = 40, pas = 2, graine = 0, force = null) {
  const l = [];
  for (let i = n - 1; i >= 0; i--) l.push(cours(id, tick - i * pas, graine, force));
  return l;
}
export const variation = (id, tick, ecart = 120, graine = 0, force = null) => { const avant = cours(id, tick - ecart, graine, force); return avant ? (cours(id, tick, graine, force) - avant) / avant : 0; };

// ---------------------------------------------------------------- les entreprises des joueurs
// capital : prix pour creer ; " sources " : les ventes du jeu dont l'entreprise touche une part (voir ville-finance.js)
export const ENTREPRISES = {
  animalerie: { nom: "Animalerie", emoji: "🐾", capital: 400000, vend: "animaux et croquettes" },
  telephones: { nom: "Boutique de téléphones", emoji: "📱", capital: 300000, vend: "smartphones" },
  electro: { nom: "Magasin d’électronique", emoji: "💻", capital: 600000, vend: "ordinateurs, consoles, télés" },
  supermarche: { nom: "Supermarché", emoji: "🛒", capital: 800000, vend: "courses" },
  bar: { nom: "Bar", emoji: "🍹", capital: 500000, vend: "boissons" },
  restaurant: { nom: "Restaurant (garba)", emoji: "🍛", capital: 250000, vend: "plats" },
  garage: { nom: "Garage auto", emoji: "🔧", capital: 450000, vend: "réparations" },
};
// types de boutique : " boutique " = a un kiosque a la galerie et un catalogue ; " competence " = atelier a avoir fini ;
// " studio " : pas de kiosque, on y developpe des applications et des jeux (SAAS)
Object.assign(ENTREPRISES, {
  robotique: { nom: "Boutique de robotique", emoji: "🤖", capital: 700000, vend: "robots, drones, domotique", competence: "iot" },
  studio: { nom: "Studio d’applis et de jeux (SaaS)", emoji: "🧑‍💻", capital: 350000, vend: "applications et jeux", competence: ["dev-web", "dev-mobile", "ia-automatisation", "machine-learning", "cybersecurite", "iot"], studio: true },
});
for (const k of ["animalerie", "telephones", "electro", "supermarche", "bar", "restaurant", "robotique"]) ENTREPRISES[k].boutique = true;
export const NIVEAU_MAX = 5;
export const PART_VENTES = 0.2;                            // 20 % des ventes du jeu dans la categorie, partagees entre les entreprises
export const revenuHoraire = (type, niveau) => Math.round((ENTREPRISES[type]?.capital || 0) * 0.004 * niveau);
export const coutAmelioration = (type, niveau) => Math.round((ENTREPRISES[type]?.capital || 0) * 0.6 * niveau);
export const valeurEntreprise = (type, niveau) => Math.round((ENTREPRISES[type]?.capital || 0) * (1 + 0.6 * (niveau - 1)));
export const CAISSE_MAX_HEURES = 12;

// la fortune : l'argent, les entreprises et le portefeuille de la bourse
export function valeurPortefeuille(portefeuille, tick, graine = 0, force = null) {
  let v = 0;
  for (const [id, p] of Object.entries(portefeuille || {})) v += (p?.n || 0) * cours(id, tick, graine, force);
  return v;
}
// valeur d'un portefeuille a partir de cours deja connus (cote navigateur : les cours viennent du serveur)
export function valeurAuxCours(portefeuille, prix) {
  let v = 0;
  for (const [id, p] of Object.entries(portefeuille || {})) v += (p?.n || 0) * (prix[id] || 0);
  return v;
}

// ---------------------------------------------------------------- les boutiques des joueurs (galerie marchande)
export const KIOSQUES = 16;                    // emplacements a la galerie (voir lib/jeux/ville.js : GALERIE)
export const TAXE_VENTE = 0.1;                 // 10 % des ventes d'une boutique de joueur vont a l'Etat (le reste a l'entreprise)
export const GROS = 0.6;                       // reapprovisionnement : 60 % du prix de base
export const MAX_ARTICLES = 24;
export const MAX_STOCK = 200;

// les robots vendus par les boutiques de robotique (types de MEUBLES, lib/jeux/vie.js)
export const ROBOTS = [53, 54, 55, 56, 57];

// Un article se designe par " genre:id " ; le catalogue d'une boutique vient du jeu (les memes articles que les magasins de la ville).
// Retourne [{ cle, nom, emoji, prix (de base), genre }]
export function catalogue(type, { NOURRITURE, BOISSONS, MEUBLES, PRODUITS, TELEPHONES, APPAREILS, BARS }) {
  const l = [];
  if (type === "animalerie") for (const [id, p] of Object.entries(PRODUITS)) l.push({ cle: `prod:${id}`, nom: p.nom, emoji: p.emoji, prix: p.prix * p.lot, genre: "prod", lot: p.lot });
  if (type === "telephones") for (const t of TELEPHONES) l.push({ cle: `tel:${t.id}`, nom: t.nom, emoji: "📱", prix: t.prix, genre: "tel" });
  if (type === "electro") for (const t of APPAREILS) l.push({ cle: `app:${t}`, nom: MEUBLES[t].nom, emoji: MEUBLES[t].emoji, prix: MEUBLES[t].prix, genre: "app" });
  if (type === "robotique") for (const t of ROBOTS) l.push({ cle: `robot:${t}`, nom: MEUBLES[t].nom, emoji: MEUBLES[t].emoji, prix: MEUBLES[t].prix, genre: "robot" });
  if (type === "supermarche") for (const [id, a] of Object.entries(NOURRITURE)) if (a.ou.includes("supermarche")) l.push({ cle: `nour:${id}`, nom: a.nom, emoji: a.emoji, prix: Math.round(a.prix * 1.1), genre: "nour", alcool: Boolean(a.alcool) });
  if (type === "restaurant") for (const [id, a] of Object.entries(NOURRITURE)) if (a.faim && !a.alcool && (a.ou.includes("garba") || a.ou.includes("alaba") || a.ou.includes("plage"))) l.push({ cle: `nour:${id}`, nom: a.nom, emoji: a.emoji, prix: a.prix, genre: "nour" });
  if (type === "bar") for (const id of BARS.alaba.boissons) { const b = BOISSONS[id]; l.push({ cle: `bois:${id}`, nom: b.nom, emoji: b.emoji || "🍹", prix: Math.round(b.prix / 50) * 50, genre: "bois", alcool: Boolean(b.alcool) }); }
  return l;
}
