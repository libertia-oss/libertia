// Les MONTURES des pays : chevaux (aux ecuries de Sanbara et du ranch de Sierra Dorada) et quads (aux pistes de quad). On les LOUE (le
// temps d'une promenade ou d'une course), on ne les achete pas : le meme fichier sert au navigateur (modele, conduite) et au serveur
// (prix, duree, ou on les loue, quel code d'activite les montre aux autres). Tous les noms sont inventes.
//
// Code d'activite (reseau) : 108 a 112 les chevaux, 113 a 115 les quads, 116 et 117 les motos de piste (la plage 108-119 est celle des motos : le rendu du cavalier
// assis penche en avant la reprend). Un code ne sert qu'a un seul vehicule (verifie par outils/essai_integration.mjs).
// Reglages de physique : lus par villa-client/conduite.js (MODELES) ; un cheval galope a ~17 m/s (60 km/h) et s'essouffle.
export const MONTURES = {
  "cheval-sable": { nom: "Cheval du Sahel", emoji: "🐎", code: 108, role: "cheval", robe: "sable", prix: 3000, minutes: 20, pays: ["akwabie"] },
  "cheval-noir": { nom: "Étalon noir", emoji: "🐴", code: 109, role: "cheval", robe: "noir", prix: 4000, minutes: 20, pays: ["akwabie", "mesaria"] },
  "cheval-blanc": { nom: "Jument blanche", emoji: "🐎", code: 110, role: "cheval", robe: "blanc", prix: 3500, minutes: 20, pays: ["akwabie", "mesaria"] },
  "cheval-alezan": { nom: "Alezan du ranch", emoji: "🐎", code: 111, role: "cheval", robe: "alezan", prix: 3000, minutes: 20, pays: ["mesaria"] },
  "cheval-pie": { nom: "Mustang pie", emoji: "🐴", code: 112, role: "cheval", robe: "pie", prix: 3500, minutes: 20, pays: ["mesaria"] },
  "quad-sable": { nom: "Quad des dunes", emoji: "🏍️", code: 113, role: "quad", couleur: "#EA580C", prix: 4000, minutes: 20, pays: ["akwabie"] },
  "quad-neige": { nom: "Quad à chenilles des neiges", emoji: "🛷", code: 114, role: "quad", couleur: "#2563EB", prix: 4500, minutes: 20, pays: ["norvalie"] },
  "quad-canyon": { nom: "Quad du canyon", emoji: "🏍️", code: 115, role: "quad", couleur: "#B91C1C", prix: 4000, minutes: 20, pays: ["mesaria"] },
  // les motos de piste (speedway sur glace, route du col, circuit de nuit) : louees a la piste, rendues a la fin
  "moto-glace": { nom: "Moto de speedway (pneus cloutés)", emoji: "🏍️", code: 116, role: "moto", couleur: "#38BDF8", prix: 4000, minutes: 20, pays: ["norvalie"] },
  "moto-col": { nom: "Moto de col", emoji: "🏍️", code: 117, role: "moto", couleur: "#F43F5E", prix: 4000, minutes: 20, pays: ["kazehon"] },
};
export const IDS_MONTURES = Object.keys(MONTURES);
// reglages de physique (voir conduite.js) : poids, empattement, adherence, puissance... un cheval est « deux roues » pour la conduite
export const REGLAGES = {
  cheval: { masse: 480, a: 0.8, b: 0.9, mu: 0.95, raideur: 15000, force: 4600, puissance: 36000, vmax: 17, frein: 4200, longueur: 2.4, son: null, deuxRoues: true, cheval: true },
  moto: { masse: 190, a: 0.62, b: 0.68, mu: 0.95, raideur: 8500, force: 2700, puissance: 24000, vmax: 30, frein: 2600, longueur: 2, son: "moto", deuxRoues: true, moto: true },
  quad: { masse: 330, a: 0.62, b: 0.65, mu: 1.05, raideur: 16000, force: 4200, puissance: 30000, vmax: 26, frein: 3600, longueur: 2.0, son: "moto", quad: true },
};
// la ou on loue : le role du lieu (ecurie pour les chevaux, quad pour les quads ; voir lib/jeux/villes.js, `roles`)
export const lieuDeLocation = (type) => ({ cheval: "cheval", quad: "quad", moto: "moto" })[MONTURES[type]?.role] || null;
export const loueDans = (type, pays) => Boolean(MONTURES[type]) && MONTURES[type].pays.includes(pays);
export const monturesDuPays = (pays, role) => IDS_MONTURES.filter((k) => MONTURES[k].role === role && MONTURES[k].pays.includes(pays));
export const DUREE_MAX_MS = 30 * 60000;              // aucune location ne depasse 30 minutes
