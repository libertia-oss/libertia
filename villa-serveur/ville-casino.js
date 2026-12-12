// Le casino de Laté : machines a sous, roulette, des et pile ou face. Jeux d'argent VIRTUELS (aucun vrai argent). C'est le
// serveur qui tire au sort (et qui paie) : le navigateur ne fait qu'afficher. Les mises se jouent dans l'espace Laté.
// Messages : { t: "vie", action: "casino-jouer", jeu, mise, choix } ; reponse { t: "casino", ... }.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";
import * as Eq from "../lib/jeux/cartes/equivalents.js";
import * as Regions from "../lib/jeux/cartes/regions.js";

export const CASINO = {
  miseMin: 1000,
  miseMax: 200000,
  pauseMs: 700,
  gros: 1000000,                                           // un gain a partir de ce montant est annonce a tous
};
// les rouleaux : symbole, poids ; trois identiques paient (x la mise)
export const SYMBOLES = [
  { s: "🍒", poids: 30, triple: 6 }, { s: "🍋", poids: 25, triple: 10 }, { s: "🔔", poids: 20, triple: 18 },
  { s: "⭐", poids: 12, triple: 35 }, { s: "💎", poids: 8, triple: 70 }, { s: "7️⃣", poids: 5, triple: 180 },
];
const ROUGES = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const couleurRoulette = (n) => (n === 0 ? "vert" : ROUGES.has(n) ? "rouge" : "noir");

// un entier au hasard (cryptographique) dans [0, n[
const alea = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return Math.floor((a[0] / 4294967296) * n); };
const tirerSymbole = () => { let t = alea(SYMBOLES.reduce((a, x) => a + x.poids, 0)); for (const x of SYMBOLES) { if (t < x.poids) return x; t -= x.poids; } return SYMBOLES[0]; };

// le gain (mise comprise) d'une partie ; 0 = perdu
export function jouerMachine() {
  const r = [tirerSymbole(), tirerSymbole(), tirerSymbole()];
  let facteur = 0;
  if (r[0].s === r[1].s && r[1].s === r[2].s) facteur = r[0].triple;
  else if (r.filter((x) => x.s === "🍒").length === 2) facteur = 1.8;
  return { rouleaux: r.map((x) => x.s), facteur };
}
export function jouerRoulette(choix) {
  const n = alea(37);
  const c = couleurRoulette(n);
  let facteur = 0;
  if (/^\d+$/.test(String(choix))) { if (Number(choix) === n) facteur = 36; }
  else if (n !== 0) {
    if (choix === "rouge" || choix === "noir") facteur = c === choix ? 2 : 0;
    else if (choix === "pair") facteur = n % 2 === 0 ? 2 : 0;
    else if (choix === "impair") facteur = n % 2 === 1 ? 2 : 0;
    else if (choix === "manque") facteur = n <= 18 ? 2 : 0;
    else if (choix === "passe") facteur = n >= 19 ? 2 : 0;
    else if (choix === "d1") facteur = n <= 12 ? 3 : 0;
    else if (choix === "d2") facteur = n > 12 && n <= 24 ? 3 : 0;
    else if (choix === "d3") facteur = n > 24 ? 3 : 0;
  }
  return { numero: n, couleur: c, facteur };
}
export function jouerDes(choix) {
  const d = [1 + alea(6), 1 + alea(6)];
  const somme = d[0] + d[1];
  const facteur = choix === "moins" ? (somme < 7 ? 2.2 : 0) : choix === "plus" ? (somme > 7 ? 2.2 : 0) : choix === "sept" ? (somme === 7 ? 5.5 : 0) : 0;
  return { des: d, somme, facteur };
}
export function jouerPile() {
  const pile = alea(2) === 0;
  return { face: pile ? "pile" : "face", pile };
}
const CHOIX_VALIDES = {
  roulette: (c) => /^(?:[0-9]|[12][0-9]|3[0-6])$/.test(String(c)) || ["rouge", "noir", "pair", "impair", "manque", "passe", "d1", "d2", "d3"].includes(c),
  des: (c) => ["moins", "plus", "sept"].includes(c),
  pile: (c) => ["pile", "face"].includes(c),
  machine: () => true,
};

export function installerCasino(Villa) {
  const P = Villa.prototype;
  P.actionCasino = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const l = this.posLocale(moi);
    // (H4c : dans la carte du pays, la porte « casino » de la ville neuve vaut l'espace Laté ; position du serveur, jamais celle annoncee)
    const devantPorte = Eq.devantPorte(Regions.paysDeCapitale(this.villeId()), "casino", moi.x, moi.z);
    if (!devantPorte && (!l || !this.pv.dansLate(l.x, l.z))) return refus("Le casino est dans l’espace Laté (boulevard des Alizés).");
    const jeu = String(m.jeu);
    const valide = entree(CHOIX_VALIDES, jeu);          // (jamais CHOIX_VALIDES[jeu] : « constructor » rend la fonction Object)
    if (!valide) return;
    if (!valide(m.choix)) return refus("Choix de mise invalide.");
    const mise = Math.floor(Number(m.mise) || 0);
    if (mise < CASINO.miseMin || mise > CASINO.miseMax) return refus(`Mise : de ${Vie.francs(CASINO.miseMin)} à ${Vie.francs(CASINO.miseMax)}.`);
    if (maintenant - (moi.derniereMise || 0) < CASINO.pauseMs * this.echelle()) return refus("Un instant : la partie précédente se termine.");
    if (!this.payerVille(ws, moi.id, mise, "cette mise")) return;
    moi.derniereMise = maintenant;
    let r; let facteur;
    if (jeu === "machine") { r = jouerMachine(); facteur = r.facteur; }
    else if (jeu === "roulette") { r = jouerRoulette(String(m.choix)); facteur = r.facteur; }
    else if (jeu === "des") { r = jouerDes(m.choix); facteur = r.facteur; }
    else { r = jouerPile(); facteur = r.face === m.choix ? 1.94 : 0; }
    const gain = Math.floor(mise * facteur);
    if (gain) v.argent += gain;
    // le casino est a PYO : il encaisse la mise (payerVille) et paie les gains (sauf quand il joue lui-meme)
    if (gain && moi.role !== "admin") this.recetteVille(-gain);
    v.casino = { parties: (v.casino?.parties || 0) + 1, gagne: (v.casino?.gagne || 0) + gain, mise: (v.casino?.mise || 0) + mise };
    this.garderVie(moi.id);
    this.envoyer(ws, { t: "casino", jeu, mise, gain, net: gain - mise, ...r, facteur });
    this.envoyerVie(moi.id);
    // un gros lot : toute la ville l'apprend
    if (gain >= CASINO.gros && moi.role !== "admin") {
      this.diffuser({ t: "annonce", de: "Casino Laté", quand: maintenant, texte: `🎰 ${moi.nom} vient de gagner ${Vie.francs(gain)} au casino Laté !` });
    }
  };
}
