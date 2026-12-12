// Les restaurants ou l'on mange ASSIS, aussi longtemps qu'on veut (seul, entre amis, ou en rendez-vous a deux). Le MEME fichier sert
// au navigateur (carte, tables) et au serveur (qui verifie qu'on est bien dans le restaurant et que le plat est a la carte).
// Chaque restaurant occupe un lieu du plan (lib/jeux/ville.js) ; sa carte change selon la ville (cuisine locale).
// Les noms de lieux viennent de villes.js : Soléra, Givrelac, Mizukaze et Rocamar ont chacune leurs adresses.
import { baseDeVille } from "./pays.js";
export const SUPPLEMENT_SALLE = 1.25;                // un plat servi a table coute 25 % de plus qu'au comptoir
export const BOUCHEES = 8;                           // un plat se mange en 8 bouchees (voir avatar.js, geste « manger »)
export const RENDEZ_VOUS = { distance: 3.5, points: 3, social: 6 };         // deux convives assis a la meme table : amitie en plus, chaque minute

// id du lieu -> la carte (plats communs + plats de la ville), l'ambiance, le bar (boissons servies a table)
export const RESTOS = {
  garba: { emoji: "🍛", style: "maquis", commun: [], parVille: { afrique: ["garba", "alloco", "eau", "riz"], neige: ["fondue", "soupepotiron", "rostis", "chocolatchaud"], asie: ["ramen", "dumplings", "riznuit", "bubbletea"], ameriques: ["burger", "tacos", "pancakes", "eau"] } },
  "resto-bistro": { emoji: "☕", style: "cafe", commun: ["croissant", "brioche", "gateau", "glace"], parVille: { afrique: ["alloco"], neige: ["chocolatchaud", "rostis"], asie: ["bubbletea", "dumplings"], ameriques: ["pancakes"] } },
  "resto-terrasse": { emoji: "🍖", style: "terrasse", commun: ["poulet", "brochettes", "riz"], parVille: { afrique: ["attieke"], neige: ["fondue", "saumonfume"], asie: ["ramen", "riznuit", "takoyaki"], ameriques: ["burger", "tacos", "cotes", "epimais"] } },
  "resto-grill": { emoji: "🍔", style: "rapide", commun: ["pain", "chips", "banane"], parVille: { afrique: ["alloco", "garba"], neige: ["soupepotiron", "rostis"], asie: ["dumplings", "takoyaki", "riznuit"], ameriques: ["tacos", "burger"] } },
  "resto-gala": { emoji: "🕯️", style: "gala", commun: ["gambas", "plateau", "wagyu"], parVille: { afrique: ["attieke"], neige: ["saumonfume", "fondue"], asie: ["ramen", "takoyaki"], ameriques: ["cotes"] } },
};
export const IDS_RESTOS = Object.keys(RESTOS);
export const estResto = (id) => Boolean(id && RESTOS[id]);
export const carte = (id, ville = "afrique") => {
  const r = RESTOS[id];
  if (!r) return [];
  return [...new Set([...r.commun, ...(r.parVille[ville] || r.parVille[baseDeVille(ville)] || r.parVille.afrique || [])])];
};
export const prixAssis = (prix) => Math.round((prix * SUPPLEMENT_SALLE) / 10) * 10;
// les boissons servies a table : le bar du meme nom (voir vie.js BARS)
export const barDe = (id) => (id === "garba" ? "alaba" : id);
