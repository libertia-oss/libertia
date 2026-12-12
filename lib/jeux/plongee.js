// La plongee : equipement, jauge d'air, fond marin, tresors et revente. Le meme fichier sert au navigateur (affichage, hauteur du
// fond) et au serveur (qui valide tout : position, duree, cooldown). Coordonnees LOCALES de la ville (voir ville.js).
// Aucune marque reelle ; les « armes » des tresors sont des reliques de collection (le jeu ne vend aucune arme : elles ne servent pas).
import { RIVAGE, ILES, hauteurIle, LOCAL } from "./ville.js";

export const SURFACE_Y = -0.95;             // la hauteur d'un nageur en surface (voir controles.js)
export const SOUS_EAU_Y = -1.5;             // en dessous, la tete est sous l'eau : l'air baisse
export const RESPIRE_Y = -1.3;              // au-dessus, on respire
export const REMPLISSAGE_S = 6;             // secondes pour refaire le plein d'air en surface
export const AIR_SANS = 15;                 // secondes d'apnee sans equipement

// l'equipement (du moins cher au plus cher) : « air » = secondes sous l'eau
export const MATERIEL = {
  masque: { nom: "Masque à gaz de plongée", emoji: "😷", prix: 150000, air: 60, rang: 1 },
  bouteille: { nom: "Bouteille et masque", emoji: "🤿", prix: 1200000, air: 150, rang: 2 },
  scaphandre: { nom: "Scaphandre profond", emoji: "🧑‍🚀", prix: 9000000, air: 360, rang: 3 },
};
export const airMax = (mat) => MATERIEL[mat]?.air || AIR_SANS;
export const rangMateriel = (mat) => MATERIEL[mat]?.rang || 0;

// la boutique de plongee (sur la plage du port) : pour acheter, vendre ses trouvailles
export const BOUTIQUE = { x: 120, z: 468, portee: 24 };

// ---------------------------------------------------------------- le fond marin
// Du rivage (+0,06 m) a -1,4 m dix-huit metres plus loin (le meme sable que mer.js), puis il descend jusqu'a -9 m et reste plat.
// Autour des iles il remonte doucement jusqu'a leur plage.
export const LONG_PENTE = 18;
export const FOND_MAX = -9;
export function fondMer(lx, lz) {
  const d = lz - RIVAGE;
  let f;
  if (d <= 0) f = 0.06;
  else if (d <= LONG_PENTE) f = 0.06 + (-1.4 - 0.06) * (d / LONG_PENTE);
  else f = Math.max(FOND_MAX, -1.4 - (d - LONG_PENTE) * 0.07);
  for (const ile of ILES) {
    const h = hauteurIle(ile, lx, lz);
    if (h != null) { f = Math.max(f, h); continue; }
    const dist = Math.hypot(lx - ile.cx, lz - ile.cz) - ile.rSand;
    if (dist < 30) f = Math.max(f, -0.9 - dist * 0.18);
  }
  return f;
}
// la mer ouverte ou l'on peut plonger (hors plage, hors chenal du port)
export const dansMerPlongee = (lx, lz) => lx > 34 && lx < LOCAL.x1 - 2 && lz > RIVAGE + 2 && lz < LOCAL.z1 - 2 && !(lx > 56 && lx < 114 && lz < 560);

// ---------------------------------------------------------------- les tresors
export const NB_TRESORS = 14;
export const RAYON_RAMASSE = 3.5;           // m (horizontal)
export const HAUTEUR_RAMASSE = 2.6;         // m au-dessus du fond
export const SOUS_EAU_MIN_MS = 3000;        // au moins 3 s sous l'eau avant de pouvoir ouvrir un coffre
export const COOLDOWN_MS = 20000;           // entre deux coffres d'un meme joueur
export const MAX_PAR_HEURE = 8;
export const REAPPARITION_MS = [8 * 60000, 15 * 60000];
export const VUE_TRESOR_M = 45;             // le serveur n'envoie que les coffres proches

export const OBJETS = {
  // vehicules rares : une seule exemplaire dans toute la ville (collection a garer)
  cabriolet: { nom: "Cabriolet corail", emoji: "🚗", genre: "vehicule", valeur: 45000000 },
  roadster: { nom: "Roadster des abysses", emoji: "🏎️", genre: "vehicule", valeur: 90000000 },
  hydro: { nom: "Hydroglisseur doré", emoji: "🚤", genre: "vehicule", valeur: 60000000 },
  berline: { nom: "Berline de l’amiral", emoji: "🚘", genre: "vehicule", valeur: 120000000 },
  // reliques d'armes anciennes : de la collection, elles ne servent pas
  harpon: { nom: "Harpon ancien", emoji: "🔱", genre: "arme", valeur: 6000000 },
  sabre: { nom: "Sabre d’abordage", emoji: "🗡️", genre: "arme", valeur: 12000000 },
  arbalete: { nom: "Arbalète des fonds", emoji: "🏹", genre: "arme", valeur: 18000000 },
  epee: { nom: "Épée de l’amiral", emoji: "⚔️", genre: "arme", valeur: 30000000 },
};
export const VEHICULES_RARES = Object.keys(OBJETS).filter((k) => OBJETS[k].genre === "vehicule");
export const ARMES_RARES = Object.keys(OBJETS).filter((k) => OBJETS[k].genre === "arme");
export const POIDS = { argent: 78, arme: 16, vehicule: 6 };

// le tirage d'un coffre : { genre: "argent", montant } | { genre: "arme" | "vehicule", id }. alea() dans [0, 1[.
// « dejaVehicule(id) » : ce vehicule rare existe deja ; « dejaArme(id) » : le joueur a deja cette relique.
export function tirerButin(alea, dejaVehicule = () => false, dejaArme = () => false) {
  const total = POIDS.argent + POIDS.arme + POIDS.vehicule;
  let r = alea() * total;
  if (r < POIDS.vehicule) {
    const libres = VEHICULES_RARES.filter((k) => !dejaVehicule(k));
    if (libres.length) return { genre: "vehicule", id: libres[Math.floor(alea() * libres.length)] };
  } else if (r < POIDS.vehicule + POIDS.arme) {
    const libres = ARMES_RARES.filter((k) => !dejaArme(k));
    if (libres.length) return { genre: "arme", id: libres[Math.floor(alea() * libres.length)] };
  }
  r = alea();
  const montant = r < 0.7 ? 20000 + Math.floor(alea() * 40000) : r < 0.95 ? 80000 + Math.floor(alea() * 120000) : 250000 + Math.floor(alea() * 250000);
  return { genre: "argent", montant: Math.round(montant / 1000) * 1000 };
}

// ---------------------------------------------------------------- la revente a la boutique : 40 a 60 % de la valeur, fixe pour la journee
export function pourcentRevente(id, jour) {
  let n = 7;
  for (const c of `${id}|${jour}`) n = (n * 31 + c.charCodeAt(0)) % 9973;
  return 40 + (n % 21);
}
export const prixRevente = (id, jour) => Math.floor((OBJETS[id]?.valeur || 0) * pourcentRevente(id, jour) / 100);
