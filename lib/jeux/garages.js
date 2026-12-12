// Les garages (partage serveur / navigateur) : on y range ses voitures facon GTA V.
// - Chaque maison achetee a un garage integre : de 1 a 6 places selon le type de maison.
// - On peut aussi acheter un garage seul (un emplacement de la ville) ; revente a 60 %.
// - Un vehicule range n'est plus dans la rue : il ne peut ni etre vole ni subir de fourriere.
import * as V from "./ville.js";

export const REVENTE_GARAGE = 0.6;
export const MAX_GARAGES_SEULS = 3;
// places du garage integre selon la maison toute prete (id de maisons_pretes.js) ; maison construite bloc par bloc : 1 place
export const PLACES_MAISON = { case: 1, palmier: 2, duplex: 3, oasis: 4, prestige: 6 };
export const PLACES_SANS_MODELE = 1;
export const PLACES_PRESIDENT = 6;
// les garages seuls : un emplacement par site, un seul proprietaire a la fois (prix en FCFA)
export const SITES = [
  { id: "g1", nom: "Box du Lotissement", quartier: "lotissement", places: 2, prix: 12000000 },
  { id: "g2", nom: "Garage des Palmiers", quartier: "palmiers", places: 3, prix: 20000000 },
  { id: "g3", nom: "Garage des Flamboyants", quartier: "flamboyants", places: 4, prix: 30000000 },
  { id: "g4", nom: "Parking des Manguiers", quartier: "manguiers", places: 4, prix: 30000000 },
  { id: "g5", nom: "Garage de l’Institut Horizon", quartier: "esatic-nord", places: 6, prix: 55000000 },
  { id: "g6", nom: "Grand garage de la Cité Verte", quartier: "cite-verte", places: 6, prix: 55000000 },
  // H4d : le quartier neuf de chacune des 4 autres villes (plans E3 a E6) a son box, au prix du box du Lotissement (leur lotissement a le meme prix de parcelle).
  // Un site n'existe que dans la ville dont le plan a ce quartier (entreeSite rend null ailleurs : ni liste, ni achat).
  { id: "g7", nom: "Box des Cases de l’Oasis", quartier: "oasis", places: 2, prix: 12000000 },
  { id: "g8", nom: "Box du Hameau des pêcheurs", quartier: "hameau", places: 2, prix: 12000000 },
  { id: "g9", nom: "Box des Terrasses de Ryuzan", quartier: "terrasses", places: 2, prix: 12000000 },
  { id: "g10", nom: "Box des Haciendas de Sierra", quartier: "mesa", places: 2, prix: 12000000 },
];
export const site = (id) => SITES.find((s) => s.id === id) || null;
// l'entree d'un site : a cote de l'entree du quartier (decalee pour ne pas gener le taxi)
export function entreeSite(s, pv = V) {
  const q = pv.QUARTIERS.find((x) => x.id === s.quartier);
  return q ? { x: q.entree.x + 8, z: q.entree.z + 8, rot: 0 } : null;
}
export const prixRevente = (s) => Math.round((s?.prix || 0) * REVENTE_GARAGE);
export const placesMaison = (achetee, pid) => (pid === "pyo" ? PLACES_PRESIDENT : PLACES_MAISON[achetee] || PLACES_SANS_MODELE);
// l'entree d'un garage de maison : devant la parcelle (cote sud), sur le cote droit (07/11/2026 : elle etait pile devant la porte,
// et son arche bouchait la vue de celui qui rentrait chez lui)
export function entreeMaison(pid, pv = V) {
  const p = pv.parcelle(pid);
  return p ? { x: (p.x0 + p.x1) / 2 + 3.6, z: p.z1 + 3, rot: 0 } : null;
}
// un vehicule rangeable : une voiture (ni moto, velo, bateau, aeronef, ni vehicule cache)
export const rangeable = (d) => Boolean(d && !d.cache && (d.sorte === "voiture"));
export const PORTEE_ENTREE = 9;                   // metres autour de l'entree
