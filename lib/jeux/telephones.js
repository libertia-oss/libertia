// Les telephones du jeu : des modeles INVENTES (aucune vraie marque), de quatre gammes. Le modele choisi change vraiment
// ce que le telephone permet (voir docs/TELEPHONE.md) :
//  - photo : definition des images, zoom, mode nuit, selfie ;
//  - stockage : nombre de photos gardees dans la galerie ;
//  - batterie : autonomie ecran allume, vitesse de charge (en poche et branche) ;
//  - reseau : etiquette (4G, 4G+, 5G) et qualite de la voix des appels ;
//  - ecran : taille du telephone a l'ecran (colonnes et lignes d'applis).
// Le meme fichier sert au navigateur (affichage, comportement) et au serveur (prix, reprise, validation).

export const GAMMES = {
  entree: { nom: "Entrée de gamme", emoji: "🌱", ordre: 0 },
  milieu: { nom: "Milieu de gamme", emoji: "⚖️", ordre: 1 },
  haut: { nom: "Haut de gamme", emoji: "🚀", ordre: 2 },
  luxe: { nom: "Prestige", emoji: "👑", ordre: 3 },
};

// cadre : « ile » (pastille allongee en haut), « goutte » (petit rond), « fin » (cadre epais, entree de gamme)
// photo : mp (megapixels), larg (largeur maximale des images, en pixels), zoom (grossissement maximal), nuit (mode nuit),
//         selfie (0 = pas de camera avant, 1 = simple, 2 = nette)
// batterie : mah, w (puissance de charge) ; ecran : pouces
export const TELEPHONES = [
  { id: "koro-k1", marque: "Koro", nom: "Koro K1", gamme: "entree", cadre: "fin", prix: 65000, stockages: [32, 64], couleurs: ["#2B2B2E", "#4FC3F7", "#F4A261"], reseau: "4G",
    ecran: { pouces: 5.8 }, batterie: { mah: 3500, w: 10 }, photo: { mp: 8, larg: 640, zoom: 1, nuit: false, selfie: 1 }, info: "Le premier smartphone, à tout petit prix" },
  { id: "tamtam-t20", marque: "Tamtam", nom: "Tamtam T20", gamme: "entree", cadre: "goutte", prix: 85000, stockages: [32, 64, 128], couleurs: ["#2B2B2E", "#3FB6A8", "#F0C75E"], reseau: "4G",
    ecran: { pouces: 6.1 }, batterie: { mah: 4500, w: 10 }, photo: { mp: 12, larg: 720, zoom: 2, nuit: false, selfie: 1 }, info: "Le favori des étudiants, batterie costaude" },
  { id: "baobab-b3", marque: "Baobab", nom: "Baobab B3 Max", gamme: "entree", cadre: "goutte", prix: 110000, stockages: [64, 128], couleurs: ["#2B2B2E", "#3F8F5E", "#B07CFF"], reseau: "4G",
    ecran: { pouces: 6.6 }, batterie: { mah: 5000, w: 18 }, photo: { mp: 13, larg: 800, zoom: 2, nuit: false, selfie: 1 }, info: "Très grand écran, grosse batterie, petit prix" },
  { id: "kora-m5", marque: "Kora", nom: "Kora M5", gamme: "milieu", cadre: "goutte", prix: 190000, stockages: [64, 128, 256], couleurs: ["#3A3A3C", "#9CC6E8", "#C9A7E8"], reseau: "4G+",
    ecran: { pouces: 6.4 }, batterie: { mah: 4800, w: 33 }, photo: { mp: 48, larg: 1000, zoom: 3, nuit: false, selfie: 1 }, info: "Le milieu de gamme qui a presque tout" },
  { id: "lumina-l7", marque: "Lumina", nom: "Lumina L7", gamme: "milieu", cadre: "ile", prix: 270000, stockages: [128, 256], couleurs: ["#2B2B2E", "#F5C26B", "#7CC6E8"], reseau: "4G+",
    ecran: { pouces: 6.5 }, batterie: { mah: 5000, w: 45 }, photo: { mp: 50, larg: 1200, zoom: 3, nuit: true, selfie: 2 }, info: "Mode nuit, charge rapide, bel écran" },
  { id: "zephyr-z3", marque: "Zéphyr", nom: "Zéphyr Z3", gamme: "milieu", cadre: "ile", prix: 340000, stockages: [128, 256, 512], couleurs: ["#2B2B2E", "#E8E8E8", "#C2262E"], reseau: "5G",
    ecran: { pouces: 6.2 }, batterie: { mah: 4400, w: 30 }, photo: { mp: 48, larg: 1200, zoom: 3, nuit: true, selfie: 2 }, info: "Compact, rapide, déjà 5G" },
  { id: "orion-o9", marque: "Orion", nom: "Orion O9 Pro", gamme: "haut", cadre: "ile", prix: 480000, stockages: [128, 256, 512], couleurs: ["#2B2B2E", "#EDEDED", "#7B5EA7"], reseau: "5G",
    ecran: { pouces: 6.7 }, batterie: { mah: 5200, w: 67 }, photo: { mp: 64, larg: 1400, zoom: 5, nuit: true, selfie: 2 }, info: "Photographe de nuit, zoom 5x, 5G" },
  { id: "kora-m9", marque: "Kora", nom: "Kora M9 Ultra", gamme: "haut", cadre: "goutte", prix: 560000, stockages: [256, 512], couleurs: ["#3A3A3C", "#CFC8B8", "#6C5B9E"], reseau: "5G",
    ecran: { pouces: 6.8 }, batterie: { mah: 5400, w: 80 }, photo: { mp: 108, larg: 1600, zoom: 8, nuit: true, selfie: 2 }, info: "Zoom 8x, charge éclair 80 W" },
  { id: "lumina-l9", marque: "Lumina", nom: "Lumina L9 Studio", gamme: "haut", cadre: "ile", prix: 640000, stockages: [256, 512], couleurs: ["#2B2B2E", "#F2E6D5", "#E6A4B4"], reseau: "5G",
    ecran: { pouces: 6.6 }, batterie: { mah: 4900, w: 65 }, photo: { mp: 108, larg: 1600, zoom: 6, nuit: true, selfie: 2 }, info: "Le téléphone des créateurs de contenu" },
  { id: "zephyr-z9", marque: "Zéphyr", nom: "Zéphyr Z9 Pro", gamme: "luxe", cadre: "ile", prix: 780000, stockages: [256, 512, 1024], couleurs: ["#8B8B8E", "#2B2B2E", "#E8DFD0"], reseau: "5G",
    ecran: { pouces: 6.9 }, batterie: { mah: 5600, w: 90 }, photo: { mp: 200, larg: 1920, zoom: 10, nuit: true, selfie: 2 }, info: "Le meilleur de Zéphyr : zoom 10x, 200 Mpx, batterie énorme" },
  { id: "orion-o10", marque: "Orion", nom: "Orion O10 Prestige", gamme: "luxe", cadre: "ile", prix: 920000, stockages: [512, 1024], couleurs: ["#1F2937", "#D6C28F", "#9AA5B1"], reseau: "5G",
    ecran: { pouces: 7.1 }, batterie: { mah: 6000, w: 120 }, photo: { mp: 200, larg: 1920, zoom: 10, nuit: true, selfie: 2 }, info: "Écran géant, charge en quelques minutes, mode nuit" },
  { id: "baobab-b7", marque: "Baobab", nom: "Baobab B7 Pliable", gamme: "luxe", cadre: "ile", prix: 1250000, stockages: [512, 1024], couleurs: ["#2B2B2E", "#D4AF37", "#A8B5C2"], reseau: "5G",
    ecran: { pouces: 7.6 }, batterie: { mah: 5800, w: 100 }, photo: { mp: 108, larg: 1920, zoom: 8, nuit: true, selfie: 2 }, info: "Le pliable : deux fois plus d’écran" },
];

// Les anciens telephones (avec de vraies marques) ont ete remplaces : un compte qui en avait un reçoit son equivalent.
export const ANCIENS = {
  iphone16pro: "zephyr-z9", iphone15: "zephyr-z3", iphonese: "tamtam-t20",
  galaxys24: "orion-o10", galaxya55: "kora-m5", galaxya15: "baobab-b3",
  pixel9: "lumina-l9", xiaomi14: "orion-o9", redminote13: "baobab-b3", huaweip60: "kora-m9",
  oppoa78: "lumina-l7", tecnospark: "tamtam-t20", infinixhot: "baobab-b3", itel: "koro-k1",
};
export const idTelephone = (id) => (ANCIENS[id] || id);
export const telephone = (id) => TELEPHONES.find((t) => t.id === idTelephone(id)) || null;
export const TELEPHONE_DEPART = {
  id: "depart", marque: "Libertia", nom: "Téléphone de départ", gamme: "entree", cadre: "fin", prix: 0, stockages: [32], couleurs: ["#1F2937"], reseau: "4G",
  ecran: { pouces: 5.8 }, batterie: { mah: 3000, w: 10 }, photo: { mp: 5, larg: 560, zoom: 1, nuit: false, selfie: 0 }, info: "Offert à l’inscription",
};
// le nom complet sans repeter la marque (« Kora M5 », mais « Libertia Téléphone de départ »)
export const nomLong = (T) => (T.nom.startsWith(T.marque) ? T.nom : `${T.marque} ${T.nom}`);
export const modeleDe = (id) => (id && id !== "depart" && telephone(id)) || TELEPHONE_DEPART;

// ---------------------------------------------------------------- stockage et prix
// Chaque cran de stockage au-dessus du premier coute 12 % du prix de base (arrondi au millier).
export const supplementStockage = (T) => Math.round((T.prix * 0.12) / 1000) * 1000;
export const stockageValide = (T, go) => (T.stockages.includes(Number(go)) ? Number(go) : T.stockages[0]);
export const prixAvecStockage = (T, go) => T.prix + T.stockages.indexOf(stockageValide(T, go)) * supplementStockage(T);

// La reprise (revente a Electro Plus) : 60 % de ce qu'on a paye, moins 3 % par jour de possession, jamais moins de 30 %.
export const REPRISE = { depart: 0.6, parJour: 0.03, plancher: 0.3 };
export function prixReprise(entree, maintenant = Date.now()) {
  const T = telephone(entree?.id);
  if (!T) return 0;
  // la reprise ne depasse JAMAIS 60 % du prix du catalogue, meme si l'on a paye plus cher chez un joueur (sinon : acheter 3 fois le prix
  // dans la boutique d'un autre compte puis revendre a Electro Plus fabriquait de l'argent, voir docs/AUDIT_FAILLES_31-10.md)
  const catalogue = prixAvecStockage(T, entree.stockage);
  const paye = Math.min(catalogue, Number(entree.paye) > 0 ? Number(entree.paye) : catalogue);
  const jours = Math.max(0, Math.floor((maintenant - (Number(entree.achete) || maintenant)) / 86400000));
  return Math.floor(paye * Math.max(REPRISE.plancher, REPRISE.depart - REPRISE.parJour * jours));
}

// ---------------------------------------------------------------- ce que le modele permet
// Les chiffres que le jeu utilise vraiment, tires du modele et du stockage choisi.
export function capacites(modele, stockage) {
  const T = modele || TELEPHONE_DEPART;
  const go = stockageValide(T, stockage);
  const autonomie = Math.round(T.batterie.mah / 60);                              // minutes d'ecran allume pour 100 %
  const charge = Math.max(1, Math.min(12, Math.round(T.batterie.w * 0.15 * 10) / 10));   // % par minute, telephone dans la poche
  const bitrates = { "4G": 16000, "4G+": 32000, "5G": 64000 };
  return {
    stockage: go,
    photosMax: go,                                                                // une photo par Go
    photoLarg: T.photo.larg,
    photoQualite: Math.min(0.9, 0.5 + T.photo.mp / 400),
    zoomMax: T.photo.zoom,
    nuit: T.photo.nuit,
    selfie: T.photo.selfie,
    autonomie,
    chargePoche: charge,
    chargeBranche: charge * 15,
    reseau: T.reseau,
    voixDebit: bitrates[T.reseau] || 16000,
    voixHD: T.reseau !== "4G",
    colonnes: 4,
    rangees: T.ecran.pouces >= 6.6 ? 6 : 5,
    pouces: T.ecran.pouces,
  };
}

// La comparaison : une ligne par caracteristique, avec la meilleure valeur (plus haute, ou plus basse pour le prix).
export const CARACTERISTIQUES = [
  { cle: "prix", nom: "Prix", valeur: (T, go) => prixAvecStockage(T, go), meilleur: "bas" },
  { cle: "gamme", nom: "Gamme", valeur: (T) => GAMMES[T.gamme].ordre, texte: (T) => `${GAMMES[T.gamme].emoji} ${GAMMES[T.gamme].nom}` },
  { cle: "ecran", nom: "Écran", valeur: (T) => T.ecran.pouces, texte: (T) => `${T.ecran.pouces} pouces` },
  { cle: "batterie", nom: "Batterie", valeur: (T) => T.batterie.mah, texte: (T) => `${T.batterie.mah} mAh · ${Math.round(T.batterie.mah / 60)} min d’écran` },
  { cle: "charge", nom: "Charge", valeur: (T) => T.batterie.w, texte: (T) => `${T.batterie.w} W` },
  { cle: "photo", nom: "Appareil photo", valeur: (T) => T.photo.mp, texte: (T) => `${T.photo.mp} Mpx` },
  { cle: "zoom", nom: "Zoom", valeur: (T) => T.photo.zoom, texte: (T) => `${T.photo.zoom}×` },
  { cle: "nuit", nom: "Mode nuit", valeur: (T) => (T.photo.nuit ? 1 : 0), texte: (T) => (T.photo.nuit ? "Oui" : "Non") },
  { cle: "selfie", nom: "Caméra avant", valeur: (T) => T.photo.selfie, texte: (T) => ["Aucune", "Simple", "Nette"][T.photo.selfie] },
  { cle: "reseau", nom: "Réseau", valeur: (T) => ["4G", "4G+", "5G"].indexOf(T.reseau), texte: (T) => T.reseau },
  { cle: "stockage", nom: "Stockage", valeur: (T, go) => stockageValide(T, go), texte: (T, go) => `${stockageValide(T, go)} Go (${stockageValide(T, go)} photos)` },
];
