// La GARDE-ROBE du personnage : les habits en plus (ensembles et souliers), la grille de prix, et la forme d'une « tenue » enregistree
// (6 emplacements, nommes par le joueur). Le MEME fichier sert au navigateur (editeur, dessin) et au serveur (prix, validation).
//
// Un habit est un choix de l'avatar : `habit` (un ensemble complet) et `souliers` (chaussures), valeur « aucun » = on garde sa tenue de
// base (champs `tenue`, `typeBas`, `chaussures` de CHOIX_AVATAR, inchanges). Les couleurs et le motif de l'habit sont ceux de l'avatar
// (`couleurTenue`, `couleur2`, `motif`) : chaque piece a donc un motif et deux couleurs au choix.
// Une tenue enregistree = { nom, ...les champs de TENUE_CHAMPS } ; elle est validee champ par champ par avatarPropre (lib/villa.js).
//
// PRIX : tout est gratuit, SAUF les uniformes et la tenue de mariage, dont le prix est a decider par PYO (`aDecider: true`). Les nombres
// ci-dessous sont la grille PROPOSEE (a confirmer) ; une seule ligne a changer pour la modifier. Une piece achetee reste possedee
// (v.garderobe.possedes, garde avec la vie du joueur).
const h = (id, nom, emoji, prix = 0, aDecider = false) => ({ id, nom, emoji, prix, aDecider });

export const ENSEMBLES = {
  "pagne-camisole": h("pagne-camisole", "Pagne et camisole en wax", "👗"),
  "grand-boubou": h("grand-boubou", "Grand boubou trois pièces", "🧥"),
  dashiki: h("dashiki", "Dashiki", "👕"),
  kaftan: h("kaftan", "Kaftan long", "👘"),
  kimono: h("kimono", "Kimono", "👘"),
  kurta: h("kurta", "Kurta", "👕"),
  sari: h("sari", "Sari", "🥻"),
  kilt: h("kilt", "Kilt", "🏴"),
  djellaba: h("djellaba", "Djellaba", "🧥"),
  salopette: h("salopette", "Salopette", "👖"),
  "blouson-cuir": h("blouson-cuir", "Blouson en cuir", "🧥"),
  doudoune: h("doudoune", "Doudoune", "🧥"),
  sport: h("sport", "Tenue de sport", "🏃"),
  plage: h("plage", "Tenue de plage", "🏖️"),
  soiree: h("soiree", "Tenue de soirée", "✨"),
  mariage: h("mariage", "Tenue de mariage", "💍", 40000, true),
  cuisinier: h("cuisinier", "Uniforme de cuisinier", "🧑‍🍳", 12000, true),
  medecin: h("medecin", "Uniforme de médecin", "🧑‍⚕️", 15000, true),
  pompier: h("pompier", "Uniforme de pompier", "🧑‍🚒", 15000, true),
  pilote: h("pilote", "Uniforme de pilote", "🧑‍✈️", 20000, true),
  mecano: h("mecano", "Combinaison de mécano", "🧑‍🔧", 12000, true),
};
export const SOULIERS = {
  bottes: h("bottes", "Bottes", "🥾"),
  sandales: h("sandales", "Sandales", "🩴"),
  "baskets-montantes": h("baskets-montantes", "Baskets montantes", "👟"),
  talons: h("talons", "Talons", "👠"),
};
export const PIECES = { ...ENSEMBLES, ...SOULIERS };

export const HABITS = ["aucun", ...Object.keys(ENSEMBLES)];
export const SOULIERS_CHOIX = ["aucun", ...Object.keys(SOULIERS)];

export const TENUES_MAX = 6;                    // emplacements gratuits de tenues enregistrees
export const NOM_TENUE_MAX = 20;
export const POSSEDEES_MAX = 40;

// ce que garde une tenue enregistree (les choix de vetements, jamais le corps : teint, yeux, genre, taille restent ceux du joueur)
export const TENUE_CHAMPS = ["tenue", "motif", "couleurTenue", "couleur2", "bas", "typeBas", "chaussures", "accessoire", "accessoire2", "habit", "souliers"];

export const payant = (piece) => Boolean(piece) && piece.prix > 0;
// le nom d'une tenue : du texte simple (lettres, chiffres, espace, tiret, apostrophe), 1 a 20 signes, jamais une balise
export function nomTenuePropre(n) {
  if (typeof n !== "string") return "";
  const s = n.normalize("NFC").replace(/[^\p{L}\p{N} '’-]/gu, "").replace(/\s+/g, " ").trim().slice(0, NOM_TENUE_MAX);
  return s;
}

// la possession d'un joueur : { possedes: [ids payants] } ; tout ce qui n'est pas un id payant connu disparait
export function nettoyer(g) {
  const src = g && typeof g === "object" && !Array.isArray(g) ? g : {};
  const liste = Array.isArray(src.possedes) ? src.possedes : [];
  const possedes = [];
  for (const id of liste) {
    if (typeof id !== "string" || !Object.hasOwn(PIECES, id) || !payant(PIECES[id]) || possedes.includes(id)) continue;
    possedes.push(id);
    if (possedes.length >= POSSEDEES_MAX) break;
  }
  return { possedes };
}
// l'avatar (ou la tenue) avec « aucun » a la place de chaque piece payante non possedee
export function sansPiecesNonPossedees(donnees, g) {
  const poss = new Set(nettoyer(g).possedes);
  const filtre = (o) => {
    if (!o || typeof o !== "object") return o;
    const r = { ...o };
    for (const k of ["habit", "souliers"]) {
      const p = typeof r[k] === "string" && Object.hasOwn(PIECES, r[k]) ? PIECES[r[k]] : null;
      if (p && payant(p) && !poss.has(p.id)) r[k] = "aucun";
    }
    return r;
  };
  const sortie = filtre(donnees);
  if (Array.isArray(donnees?.tenues)) sortie.tenues = donnees.tenues.map(filtre);
  return sortie;
}
