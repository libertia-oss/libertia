// La physique des tirs de carriere (plan J3), SANS navigateur : memes lois que le jeu libre (lib/jeux/ballon.js pour le foot, lib/jeux/basket.js
// pour le basket). Une jauge u (0..1) donne la puissance ; la zone verte vient de la simulation ; le ballon vole, rebondit, touche les poteaux ou
// l'arceau, et le gardien automatique ne se trompe pas toujours : but ou panier = ce que cette physique decide. Banc : outils/essai_carrieres_tir.mjs.
import * as Ballon from "./ballon.js";
import * as Basket from "./basket.js";

const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;

// ---------------------------------------------------------------- physique du foot (pure)
// Terrain de la ville : meme decalage dans les cinq villes a plan (400, -220), le but « est » (x1) est celui que l'on vise.
export const TERRAIN_FOOT = Ballon.TERRAIN_VILLE;
export const Y_HERBE = 0.13;          // l'herbe du Terrain du quartier est posee a 13 cm (voir foot.js)
const V_IDEAL_FOOT = 14;              // la frappe « normale » (m/s) : l'elevation est choisie pour la tenir
export const GA_EST = 2;                     // bit du gardien automatique du but est (lib/jeux/ballon.js)

// l'angle d'elevation pour qu'une frappe de V_IDEAL_FOOT passe par (d, hauteur) : balayage, la vitesse ideale est decroissante en l'angle jusqu'a un minimum
export function elevation(d, dh, vise = V_IDEAL_FOOT) {
  let meilleur = null;
  for (let a = 2; a <= 50; a += 0.5) {
    const r = (a * Math.PI) / 180;
    const v = Basket.vitesseIdeale(d, dh, r);
    if (v && (meilleur === null || Math.abs(v - vise) < Math.abs(meilleur.v - vise))) meilleur = { a: r, v };
  }
  return meilleur || { a: 0.3, v: vise };
}

// Un tir de foot depuis (x, z) (monde) vers le but est, point vise (zCible, yCible). Rend de quoi jouer le tir selon la jauge u (0..1).
export function planFoot({ x, z, zCible, yCible = 0.7, T = TERRAIN_FOOT }) {
  const dx = T.x1 - x; const dz = zCible - z;
  const d = Math.hypot(dx, dz);
  const cap = Math.atan2(dz, dx);                                    // direction dans le plan (x, z)
  const { a, v: vIdeal } = elevation(d, yCible - Ballon.RAYON);
  // la frappe pour une jauge u : la vitesse va de 60 % a 140 % de la frappe ideale (u = 0,5), l'elevation est celle du plan ; `ecartCap` : erreur de direction (rad)
  const frappe = (u, ecartCap = 0, ga = 0) => {
    const v = vIdeal * (0.6 + 0.8 * u);
    const vh = v * Math.cos(a);
    const c = cap + ecartCap;
    return { x, y: Ballon.RAYON, z, vx: Math.cos(c) * vh, vz: Math.sin(c) * vh, vy: v * Math.sin(a), ef: 0, ga, t0: 0 };
  };
  return { d, cap, vIdeal, angle: a, frappe, T };
}

// But sans gardien (la physique seule) ?
export const butSansGardien = (plan, u) => Ballon.issue(plan.frappe(u, 0, 0), plan.T).but === "est";

// La zone verte : l'intervalle de jauge ou la frappe entre dans le but (sans gardien), autour du centre de cet intervalle ; `serre` (0..1) le rapetisse
// (difficulte). Rend { u0, u1 } ou null si le tir ne peut jamais entrer.
// La puissance compte : en dessous de U_MIN le tir est trop mou (le gardien automatique le cueille : portee plus grande sous 11 m/s dans ballon.js),
// au dessus de U_MAX il est incontrolable ; la zone verte est l'intersection de cette bande et de ce qui entre dans le but.
export const U_MIN_FOOT = 0.3;
export const U_MAX_FOOT = 0.75;
export function zoneFoot(plan, serre = 1) {
  const bon = [];
  for (let k = 0; k <= 100; k++) { const u = k / 100; if (u >= U_MIN_FOOT && u <= U_MAX_FOOT && butSansGardien(plan, u)) bon.push(u); }
  return zoneDepuis(bon, serre, 0.01);
}

// la zone : le plus long intervalle continu de `bon` (jauges testees tous les `pas`), un `pas` de marge de chaque cote, resserre autour de son centre
function zoneDepuis(bon, serre, pas) {
  if (!bon.length) return null;
  let meilleur = [bon[0], bon[0]]; let debut = bon[0]; let prec = bon[0];
  for (const u of bon.slice(1)) { if (u - prec > pas * 1.1) debut = u; prec = u; if (prec - debut > meilleur[1] - meilleur[0]) meilleur = [debut, prec]; }
  const centre = (meilleur[0] + meilleur[1]) / 2;
  const demi = Math.max(pas * 1.5, ((meilleur[1] - meilleur[0]) / 2 - pas) * serre);
  return { u0: centre - demi, u1: centre + demi, centre };
}

// l'erreur de direction quand on relache hors du vert : plus on s'eloigne, plus le ballon part de travers (radians)
export const erreurDirection = (u, zone) => {
  const dehors = Math.max(0, Math.abs(u - zone.centre) - (zone.u1 - zone.u0) / 2);
  return gauss() * ((0.4 + dehors * 28) * Math.PI) / 180;
};

// ---------------------------------------------------------------- physique du basket (pure)
export const ANGLE_BASKET = (52 * Math.PI) / 180;
export const MAIN = 2.1;               // hauteur du lacher (basket.js)
export const PANIERS = Basket.PANIERS_VILLE;

// Un tir de basket depuis (x, z) (monde, sol a la hauteur sol) vers le panier.
export function planBasket({ x, z, panier, sol = 0 }) {
  const R = Basket.repere(panier);
  const depart = { x, y: sol + MAIN, z };
  const d = Math.hypot(R.cx - depart.x, R.cz - depart.z);
  const vIdeal = Basket.vitesseIdeale(d, R.y - depart.y, ANGLE_BASKET);
  const cap = Math.atan2(R.cx - depart.x, R.cz - depart.z);
  // jauge u : de 90 % a 110 % de la vitesse ideale (u = 0,5) : un panier se joue dans quelques pour cent de la vitesse
  const tir = (u, ecartCap = 0) => {
    const v = vIdeal * (0.9 + 0.2 * u);
    const vh = v * Math.cos(ANGLE_BASKET); const c = cap + ecartCap;
    return Basket.simuler(depart, { x: Math.sin(c) * vh, y: v * Math.sin(ANGLE_BASKET), z: Math.cos(c) * vh }, panier);
  };
  return { d, vIdeal, depart, panier, tir, R };
}
export function zoneBasket(plan, serre = 1) {
  if (!plan.vIdeal) return null;
  const bon = [];
  for (let k = 0; k <= 200; k++) { const u = k / 200; if (plan.tir(u).panier) bon.push(u); }
  return zoneDepuis(bon, serre, 0.005);
}

