// Le CRIME dans le monde des pays : cambrioler une maison dont la porte n'est pas fermee, braquer une entreprise installee dans un local, revendre le butin
// sur le DARK WEB. Regles PARTAGEES : le serveur decide (villa-serveur/ville-crime-monde.js), le navigateur affiche. Donnees pures.
export const DUREE_CAMBRIOLAGE_MS = 7000;
export const DUREE_BRAQUAGE_MS = 10000;
export const PAUSE_JOUEUR_MS = 4 * 60000;        // un joueur : un coup toutes les 4 minutes
export const PAUSE_CIBLE_MS = 30 * 60000;        // une cible (maison ou entreprise) : un coup toutes les 30 minutes
export const RECHERCHE_MS = 8 * 60000;           // « recherche » apres un coup : la police (les joueurs policiers) est alertee, on peut etre arrete
export const PAUSE_VOITURE_MS = 10 * 60000;      // un vol de voiture toutes les 10 minutes
export const DUREE_VOL_VOITURE_MS = 20 * 60000;  // la voiture volee roule 20 minutes (comme une location), puis elle est « brulee »
export const PROXIMITE = 70;                     // en metres, de la porte du bien
export const PART_CAISSE = 0.2;                  // un braquage prend 20 % de la caisse de l'entreprise...
export const BUTIN_MAX = 30000;                  // ... au plus 30 000 F
export const CAISSE_MIN = 2000;                  // une caisse presque vide n'interesse personne
export const VENTE_JOUR_MAX = 600000;            // ce qu'un joueur peut blanchir par jour sur le dark web
export const AMENDE = 5000;                      // une arrestation : le butin saisi + cette amende
export const PRIME_POLICE = 0.1;                 // le policier touche 10 % de la valeur saisie (au plus 40 000 F)
export const CROCHET = { id: "crochet", nom: "Kit de crochetage", emoji: "🗝️", prix: 8000, reussite: 0.65 };

// ce qu'on peut emporter dans une maison : valeur de revente de reference (le dark web paie 38 a 65 % selon le jour)
export const OBJETS = {
  bijoux: { nom: "Bijoux de famille", emoji: "💍", valeur: 18000, poids: 30 },
  tv: { nom: "Télévision 4K", emoji: "📺", valeur: 42000, poids: 25 },
  console: { nom: "Console de jeux", emoji: "🎮", valeur: 28000, poids: 20 },
  ordinateur: { nom: "Ordinateur portable", emoji: "💻", valeur: 75000, poids: 15 },
  montre: { nom: "Montre de luxe", emoji: "⌚", valeur: 140000, poids: 8 },
  tableau: { nom: "Tableau de maître", emoji: "🖼️", valeur: 320000, poids: 2 },
  voiture: { nom: "Voiture volée (à démonter)", emoji: "🚗", valeur: 90000, poids: 0 },
  liasse: { nom: "Liasses de billets (argent sale)", emoji: "💵", valeur: 1, poids: 0 },
};
// le butin d'un cambriolage : 1 a 3 objets, plus riche dans une grande maison (prix du bien)
export function butinCambriolage(alea, prixBien) {
  const n = 1 + (alea() < 0.55 ? 1 : 0) + (prixBien > 2_000_000 && alea() < 0.5 ? 1 : 0); const total = Object.values(OBJETS).reduce((s, o) => s + o.poids, 0); const sortie = {};
  for (let k = 0; k < n; k++) { let t = alea() * total; for (const [id, o] of Object.entries(OBJETS)) { t -= o.poids; if (t <= 0 && o.poids) { sortie[id] = (sortie[id] || 0) + 1; break; } } }
  return sortie;
}
// le prix d'achat du dark web pour un objet ce jour-la (38 a 65 % de la valeur ; les liasses : 70 %, c'est le blanchiment)
export function tauxDark(id, jour) {
  if (id === "liasse") return 0.7; let h = 0; const s = `${id}:${jour}`; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return 0.38 + 0.27 * ((h % 1000) / 1000);
}
export const prixDark = (id, jour) => (id === "liasse" ? tauxDark(id, jour) : Math.floor((OBJETS[id]?.valeur || 0) * tauxDark(id, jour)));        // (une liasse : 1 F de valeur, payee 70 %)
