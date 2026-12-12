// Les animaux de compagnie, facon Sims : on les ACHETE a l'animalerie de Soléra, puis on en prend soin (nourrir, donner a
// boire, caresser, jouer, laver, promener, coucher, soigner, dresser). Leurs besoins baissent avec le temps (meme quand on est
// parti, dans une limite) ; un animal negligé est triste, puis malade (il faut le veterinaire). Aucun animal ne meurt : le jeu
// reste un jeu. Le serveur tient tous les comptes (villa-serveur/ville-animaux.js) ; ici : les donnees et les calculs communs.

// taux : points perdus PAR HEURE (de 100 a 0) pour chaque besoin ; trucs : ce qu'on peut lui apprendre (un par niveau de lien)
export const ESPECES = {
  chiot: { nom: "Chiot", emoji: "🐶", prix: 150000, aliment: "croquettes-chien", promenade: true, lave: true,
    taux: { faim: 5, soif: 6, hygiene: 3, joie: 5, energie: 4, affection: 4 }, trucs: ["Assis", "Donne la patte", "Roule", "Fait le beau", "Rapporte la balle"],
    couleurs: ["#C99A5B", "#F2E3C6", "#3A2E28", "#8A8A8A"], noms: ["Rex", "Kouassi", "Bella", "Lolo", "Tigre"], cri: "Ouaf !" },
  chaton: { nom: "Chaton", emoji: "🐱", prix: 90000, aliment: "croquettes-chat", promenade: false, lave: true,
    taux: { faim: 4, soif: 4, hygiene: 2, joie: 4, energie: 5, affection: 3 }, trucs: ["Ronronne", "Saute sur tes genoux", "Attrape la souris", "Fait le gros dos", "Miaule sur commande"],
    couleurs: ["#E8A24A", "#2B2B2B", "#F4F4F4", "#8A8A8A"], noms: ["Mimi", "Filou", "Minette", "Nala", "Pacha"], cri: "Miaou !" },
  lapin: { nom: "Lapin nain", emoji: "🐰", prix: 40000, aliment: "granules", promenade: false, lave: true,
    taux: { faim: 5, soif: 5, hygiene: 3, joie: 4, energie: 4, affection: 3 }, trucs: ["Frotte son nez", "Saute", "Fait la roue", "Suit son maitre"],
    couleurs: ["#F4F4F4", "#B9A58A", "#7A6A5A", "#D9C4A8"], noms: ["Neige", "Biscotte", "Noisette", "Pompon"], cri: "…" },
  hamster: { nom: "Hamster", emoji: "🐹", prix: 15000, aliment: "granules", promenade: false, lave: false,
    taux: { faim: 6, soif: 5, hygiene: 2, joie: 5, energie: 5, affection: 3 }, trucs: ["Court dans sa roue", "Remplit ses joues", "Monte sur la main"],
    couleurs: ["#E3B777", "#F4F4F4", "#9A7B52"], noms: ["Pépito", "Caramel", "Rouky", "Boule"], cri: "Couic !" },
  perruche: { nom: "Perruche", emoji: "🦜", prix: 25000, aliment: "graines", promenade: false, lave: false,
    taux: { faim: 5, soif: 6, hygiene: 2, joie: 5, energie: 4, affection: 3 }, trucs: ["Siffle", "Monte sur le doigt", "Imite un mot", "Chante"],
    couleurs: ["#4FC3F7", "#7CCB5C", "#F5D547", "#F4F4F4"], noms: ["Coco", "Kiki", "Piou", "Sunny"], cri: "Cui-cui !" },
  tortue: { nom: "Tortue", emoji: "🐢", prix: 35000, aliment: "laitue", promenade: true, lave: true,
    taux: { faim: 3, soif: 3, hygiene: 2, joie: 3, energie: 3, affection: 2 }, trucs: ["Sort sa tête", "Prend le soleil", "Suit la laitue"],
    couleurs: ["#5E8A3A", "#8A7A3A", "#4A6A4A"], noms: ["Franklin", "Lenta", "Carapace", "Dodo"], cri: "…" },
  perroquet: { nom: "Perroquet gris", emoji: "🦜", prix: 250000, aliment: "graines", promenade: false, lave: false,
    taux: { faim: 4, soif: 5, hygiene: 2, joie: 5, energie: 4, affection: 5 }, trucs: ["Dit bonjour", "Imite le téléphone", "Raconte une blague", "Chante", "Parle avec tout le monde"],
    couleurs: ["#9AA0A8", "#7A8088"], noms: ["Jacquot", "Gris-gris", "Pharaon", "Zazou"], cri: "Salut !" },
  // les animaux SAUVAGES (« exotique » : le pays ou ils s'adoptent, d'apres la capitale) : seulement a l'animalerie d'Akwabie (ville ou monde du pays)
  lionceau: { nom: "Lionceau", emoji: "🦁", prix: 2500000, aliment: "viande", promenade: true, lave: true, exotique: "afrique",
    taux: { faim: 6, soif: 5, hygiene: 3, joie: 5, energie: 4, affection: 4 }, trucs: ["Rugit", "Se roule dans l'herbe", "Fait le guet", "Bondit", "Suit son maitre"],
    couleurs: ["#D9A441", "#C08A35"], noms: ["Simba", "Kouamé", "Nala", "Mufasa", "Sarabi"], cri: "Grrraou !" },
  tigreau: { nom: "Bébé tigre", emoji: "🐯", prix: 3000000, aliment: "viande", promenade: true, lave: true, exotique: "afrique",
    taux: { faim: 6, soif: 5, hygiene: 3, joie: 5, energie: 5, affection: 3 }, trucs: ["Rugit", "Grimpe", "Nage", "Bondit", "Ronronne fort"],
    couleurs: ["#E8862E", "#F4F4F4"], noms: ["Rajah", "Shere", "Tigrou", "Kali"], cri: "Grrr !" },
  singe: { nom: "Petit singe", emoji: "🐒", prix: 800000, aliment: "fruits", promenade: true, lave: true, exotique: "afrique",
    taux: { faim: 5, soif: 5, hygiene: 3, joie: 6, energie: 5, affection: 5 }, trucs: ["Fait des grimaces", "Monte sur l'épaule", "Applaudit", "Pèle une banane", "Fait la roue"],
    couleurs: ["#8A5A3B", "#5A3B28"], noms: ["Kiki", "Bongo", "Zazou", "Abou"], cri: "Hou hou ha ha !" },
};
// les especes qu'on peut adopter dans cette ville (un animal sauvage seulement dans son pays)
export const especesVendues = (base) => Object.keys(ESPECES).filter((e) => !ESPECES[e].exotique || ESPECES[e].exotique === base);

// les besoins (de 0 a 100 : 100 = au mieux)
export const BESOINS = {
  faim: { nom: "Faim", emoji: "🍖" }, soif: { nom: "Soif", emoji: "💧" }, hygiene: { nom: "Propreté", emoji: "🧼" },
  joie: { nom: "Joie", emoji: "😊" }, energie: { nom: "Énergie", emoji: "⚡" }, affection: { nom: "Affection", emoji: "💗" },
};

// Les produits de l'animalerie : « soins » = ce qu'on garde dans son sac a animaux (n utilisations)
export const PRODUITS = {
  "croquettes-chien": { nom: "Croquettes pour chien", emoji: "🥩", prix: 2500, lot: 5, pour: "chiot" },
  "croquettes-chat": { nom: "Croquettes pour chat", emoji: "🐟", prix: 2000, lot: 5, pour: "chaton" },
  granules: { nom: "Granulés (lapin, hamster)", emoji: "🌾", prix: 1200, lot: 5, pour: ["lapin", "hamster"] },
  graines: { nom: "Graines pour oiseaux", emoji: "🌻", prix: 1000, lot: 5, pour: ["perruche", "perroquet"] },
  laitue: { nom: "Laitue fraîche", emoji: "🥬", prix: 800, lot: 5, pour: "tortue" },
  viande: { nom: "Viande fraîche (fauves)", emoji: "🥩", prix: 6000, lot: 5, pour: ["lionceau", "tigreau"] },
  fruits: { nom: "Fruits et bananes", emoji: "🍌", prix: 1500, lot: 5, pour: "singe" },
  friandise: { nom: "Friandises", emoji: "🍬", prix: 600, lot: 4, pour: "tous" },
  jouet: { nom: "Jouet (balle, souris, miroir…)", emoji: "🎾", prix: 1500, lot: 5, pour: "tous" },
  shampoing: { nom: "Shampoing pour animaux", emoji: "🧴", prix: 1800, lot: 3, pour: "tous" },
};
export const SOIN_VETO = { prix: 5000 };
export const MAX_ANIMAUX = 3;
export const PAUSES = { nourrir: 6000, boire: 4000, caresser: 3000, jouer: 7000, laver: 15000, promener: 45000, coucher: 40000, dresser: 20000 };
export const MAX_RATTRAPAGE_H = 10;               // au plus 10 h de besoins perdus d'un coup quand on revient

// le lien entre l'animal et son maitre : des points de lien -> un niveau (1, 2, 3...)
export const niveauLien = (pts) => Math.floor(Math.sqrt(Math.max(0, pts) / 12)) + 1;
export const ptsPourNiveau = (n) => (n - 1) ** 2 * 12;

// un animal neuf
export function nouvelAnimal(espece, nom, couleur, id, t = Date.now()) {
  return { id, espece, nom, couleur, ne: t, t, besoins: { faim: 80, soif: 80, hygiene: 90, joie: 70, energie: 90, affection: 60 }, malade: false, lien: 0, trucs: 0, pauses: {} };
}

// Fait « vieillir » l'animal jusqu'a maintenant : les besoins baissent selon l'espece (et plus vite s'il est malade).
export function majAnimal(a, maintenant = Date.now()) {
  const E = ESPECES[a.espece];
  if (!E) return a;
  const heures = Math.min(MAX_RATTRAPAGE_H, Math.max(0, (maintenant - (a.t || maintenant)) / 3600000));
  a.t = maintenant;
  if (heures > 0) {
    for (const k of Object.keys(BESOINS)) {
      const taux = E.taux[k] * (a.malade ? 1.4 : 1);
      a.besoins[k] = Math.max(0, a.besoins[k] - taux * heures);
    }
    // un animal qui a faim ou soif perd aussi sa joie, un animal sale devient triste
    if (a.besoins.faim < 15 || a.besoins.soif < 15) a.besoins.joie = Math.max(0, a.besoins.joie - 3 * heures);
  }
  // malade : tout au fond de la faim ou de la soif, ou la proprete a zero
  if (!a.malade && (a.besoins.faim <= 0 || a.besoins.soif <= 0 || a.besoins.hygiene <= 0)) a.malade = true;
  return a;
}

// l'humeur affichee : ce qui compte le plus
export function humeurAnimal(a) {
  const b = a.besoins;
  if (a.malade) return { id: "malade", emoji: "🤒", texte: "malade" };
  const pire = Object.entries(b).sort((x, y) => x[1] - y[1])[0];
  const moy = Object.values(b).reduce((s, v) => s + v, 0) / 6;
  if (b.energie < 15) return { id: "fatigue", emoji: "😴", texte: "épuisé" };
  if (b.faim < 20) return { id: "faim", emoji: "🍖", texte: "affamé" };
  if (b.soif < 20) return { id: "soif", emoji: "💧", texte: "assoiffé" };
  if (b.hygiene < 20) return { id: "sale", emoji: "🧼", texte: "très sale" };
  if (moy > 75) return { id: "heureux", emoji: "😍", texte: "heureux" };
  if (moy > 50) return { id: "content", emoji: "🙂", texte: "content" };
  if (pire[1] < 35) return { id: "triste", emoji: "😞", texte: "triste" };
  return { id: "bof", emoji: "😐", texte: "bof" };
}
