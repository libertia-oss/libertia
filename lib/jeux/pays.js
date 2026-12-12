// Les quatre PAYS du jeu : le niveau au-dessus des villes. Le MEME fichier sert au navigateur et au serveur. Donnees seules
// (aucun import) : lib/jeux/villes.js y rattache chaque ville (champ `pays`) et lit le climat, le nom et la liste des villes.
// Tous les noms sont INVENTES : aucune marque, aucun lieu protege.
//
// Un pays = une capitale (l'ancienne « ville », dont l'id ne change JAMAIS : c'est le nom des salles et des vies des joueurs)
// + une ou plusieurs autres villes. Les villes d'un meme pays partagent la monnaie, le climat general et le fuseau ; chacune a
// sa variante de meteo, ses quartiers et ses activites. Entre villes d'un meme pays : le train ; entre pays : avion, bateau, route.
export const PAYS = {
  akwabie: {
    id: "akwabie", nom: "Akwabie", continent: "Afrique", emoji: "🌍", capitale: "afrique", villes: ["afrique", "sanbara"], climat: "tropical",
    slogan: "Lagune, savane et Sahel : chevaux, quads et bijoux d’or.",
    activites: ["🏇 courses de chevaux et paris", "🐎 balades à cheval", "🏍️ quad dans les dunes", "💎 or et perles"],
  },
  norvalie: {
    id: "norvalie", nom: "Norvalie", continent: "Europe du Nord", emoji: "❄️", capitale: "neige", villes: ["neige", "fjordhavn"], climat: "neige",
    slogan: "Neige, fjords et lacs gelés : biathlon, glace et cristal.",
    activites: ["🎯 biathlon", "🏍️ moto sur glace", "🛷 quad des neiges", "💎 cristal et horlogerie"],
  },
  kazehon: {
    id: "kazehon", nom: "Kazéhon", continent: "Asie", emoji: "🏮", capitale: "asie", villes: ["asie", "ryuzan"], climat: "mousson",
    slogan: "Néons, temples et routes de col : tir à l’arc et moto de nuit.",
    activites: ["🏍️ route du col en moto", "🏹 tir à l’arc", "🎯 stand de tir", "💎 jade et perles"],
  },
  mesaria: {
    id: "mesaria", nom: "Mesaria", continent: "Amériques", emoji: "🌆", capitale: "ameriques", villes: ["ameriques", "sierra"], climat: "aride",
    slogan: "Gratte-ciel, désert et ranchs : rodéo, hangar de tir et diamants.",
    activites: ["🐎 ranch et chevaux", "🏇 courses du rodéo et paris", "🎯 hangar de tir", "🏍️ quad dans le canyon", "💎 diamants et argent"],
  },
};
export const ORDRE_PAYS = ["akwabie", "norvalie", "kazehon", "mesaria"];
export const paysValide = (id) => (typeof id === "string" && Object.prototype.hasOwnProperty.call(PAYS, id) ? id : null);
export const paysInfo = (id) => PAYS[paysValide(id) || ORDRE_PAYS[0]];
// la capitale du pays d'une ville (sa « base ») : les tables indexees par ville (plats, vehicules typiques, radio, horizon) la lisent
// quand la ville n'a pas la sienne. Une ville inconnue ou une capitale se renvoie elle-meme.
export const baseDeVille = (ville) => {
  for (const p of Object.values(PAYS)) if (p.villes.includes(ville)) return p.capitale;
  return ville;
};
