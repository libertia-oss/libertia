// Les PROPRIETES d'un pays : chaque lot de chaque ville (maison, immeuble, commerce, service public) est un bien qu'on peut visiter, acheter ou
// louer, et chaque entreprise du jeu occupe un LOCAL reel (plus rien n'est decor). Donnees pures, partagees par le navigateur (affichage, visite)
// et le serveur (a venir : propriete, loyers, entreprises, faillites ; voir docs/MONDES_PAYS.md §9).
//  - maison : achat ou location (loyer par jour), on y habite (lit, frigo...), on peut y vivre ou la revendre.
//  - immeuble : une tour ou un grand batiment = des UNITES (appartements ou bureaux) qu'on loue ou achete une par une ; un studio d'applications
//    s'installe dans un bureau.
//  - local : un commerce d'un type que le jeu sait exploiter (restaurant, bar, supermarche, electro, telephones, robotique, animalerie, garage) :
//    on l'achete ou on le loue, puis on y cree l'entreprise correspondante (son enseigne remplace celle du lieu). Fermer ou faire faillite le libere.
//  - ville : un commerce ou un service public tenu par la ville (hopital, commissariat, prison, gare, bourse, banque, concession, bijouterie, casino,
//    salle de jeux, boxe, agence immobilière, marche) : on y entre, on y achete ; il ne se vend pas.
export const MAISONS = new Set(["bois", "brique", "rouge", "jaune", "bleu", "chalet", "machiya", "western", "marina", "terre", "terre-rouge"]);
// le type de lieu -> les entreprises du jeu (lib/jeux/finance.js ENTREPRISES) qui peuvent s'y installer
export const ACCUEIL_ENTREPRISE = {
  restaurant: ["restaurant"], maquis: ["bar"], supermarche: ["supermarche"], electro: ["electro", "telephones", "robotique"], animalerie: ["animalerie"], garage: ["garage"],
};
export const PUBLICS = new Set(["hopital", "commissariat", "prison", "gare", "bourse", "banque", "concession", "bijouterie", "casino", "jeux", "boxe", "immobilier", "marche"]);
export const LOYER_MIN = 1000; export const LOYER_MAX = 100000;
const arrondi = (x, pas = 1000) => Math.round(x / pas) * pas;

// la classe d'un lot et ses prix (deterministes : meme pays, memes prix pour tous)
export function proprieteDe(lot, ville, ton = "tropical") {
  const capitale = ville.capitale ? 1.35 : 1; const aire = lot.aire || 200; const cherte = { tropical: 1, neige: 1.25, mousson: 1.1, aride: 1.2 }[ton] || 1;
  const lieu = lot.lieu;
  if (lieu) {
    if (ACCUEIL_ENTREPRISE[lieu.type]) {
      const prix = arrondi((160000 + aire * 1400) * capitale * cherte, 5000);
      return { cat: "local", usage: lieu.type, accueil: ACCUEIL_ENTREPRISE[lieu.type], prix, loyer: Math.max(LOYER_MIN, arrondi(prix * 0.012)), nom: lieu.nom };
    }
    return { cat: "ville", usage: lieu.type, nom: lieu.nom };
  }
  const h = lot.h || 8;
  if (MAISONS.has(lot.genre) && h <= 13) {
    const prix = arrondi((280000 + aire * 1100) * capitale * cherte, 5000);
    return { cat: "maison", prix, loyer: Math.max(LOYER_MIN, arrondi(prix * 0.011)), pieces: 3 + Math.floor(aire / 90), nom: "Maison" };
  }
  const etages = Math.max(2, Math.round(h / 3.2)); const unites = Math.max(2, etages * (aire > 300 ? 3 : 2));
  const prix = arrondi((90000 + etages * 9000) * capitale * cherte, 5000);                // le prix d'UNE unite (appartement ou bureau)
  return { cat: "immeuble", etages, unites, prix, loyer: Math.max(LOYER_MIN, arrondi(prix * 0.01)), accueil: ["studio"], nom: h > 20 ? "Tour" : "Immeuble" };
}
// donne un identifiant stable et ses caracteristiques a chaque lot de chaque ville de la carte
export function attribuerProprietes(C) {
  for (const v of C.villes) (v.lots || []).forEach((lot, k) => { lot.id = `${v.id}:${k}`; lot.prop = proprieteDe(lot, v, C.ton); });
  return C;
}
export const tousLesLots = (C) => C.villes.flatMap((v) => (v.lots || []).map((l) => ({ ...l, ville: v.id })));
// un resume par categorie (pour verifier qu'aucun lot n'est sans usage)
export function resumeProprietes(C) {
  const r = {};
  for (const v of C.villes) { const c = r[v.id] = { maison: 0, immeuble: 0, local: 0, ville: 0, unites: 0 }; for (const l of v.lots || []) { c[l.prop.cat]++; if (l.prop.cat === "immeuble") c.unites += l.prop.unites; } }
  return r;
}
