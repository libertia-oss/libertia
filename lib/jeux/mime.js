// « Devine mon mime » : sur la scene pres du feu de camp, un joueur mime (gestes, danses, grimaces)
// un mot que lui seul voit ; les autres proposent dans la discussion. Le serveur choisit les mots et
// verifie les reponses : une bonne reponse n'est jamais affichee aux autres.
export const NOM = "Devine mon mime";
export const MIN = 2;
export const MAX = 16;
export const DUREE_MANCHE = 75; // secondes

export const MOTS = {
  "Une action": ["danser", "nager", "dormir", "courir", "cuisiner", "chanter", "pleurer", "rire", "éternuer", "se brosser les dents",
    "conduire", "pêcher", "coder", "taper au clavier", "faire du vélo", "jongler", "marcher sur la lune", "se maquiller", "prendre un selfie", "applaudir"],
  "Un métier": ["médecin", "pompier", "policier", "cuisinier", "photographe", "footballeur", "chanteur", "pilote", "coiffeur", "professeur",
    "informaticien", "technicien fibre", "boulanger", "magicien", "astronaute", "chauffeur de taxi", "dentiste", "jardinier", "serveur", "boxeur"],
  "Un sport": ["football", "basket", "tennis", "natation", "boxe", "karaté", "golf", "ski", "skateboard", "volley",
    "handball", "surf", "judo", "haltérophilie", "course à pied", "cyclisme", "ping-pong", "danse", "yoga", "escalade"],
  "Un animal": ["éléphant", "singe", "serpent", "lion", "poule", "chat", "chien", "girafe", "crocodile", "kangourou",
    "pingouin", "papillon", "lapin", "cheval", "grenouille", "requin", "perroquet", "tortue", "vache", "moustique"],
  "Une émotion (grimace !)": ["joie", "colère", "peur", "surprise", "tristesse", "dégoût", "fierté", "timidité", "fatigue", "ennui",
    "amour", "jalousie", "stress", "soulagement", "confusion"],
  "Un objet": ["téléphone", "guitare", "parapluie", "ordinateur", "routeur", "marteau", "brosse à dents", "appareil photo", "casque audio", "ballon",
    "lunettes", "clé", "livre", "micro", "télécommande", "valise", "montre", "ciseaux", "échelle", "drone"],
};

export function normaliser(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/['’`-]/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\b(le|la|les|un|une|des|du|de|l|d|se|faire|du)\b/g, " ")
    .replace(/\s+/g, " ").trim();
}

// Bonne reponse : le mot exact (sans accents ni articles), ou la phrase qui le contient.
export function trouve(proposition, mot) {
  const p = normaliser(proposition);
  const m = normaliser(mot);
  if (!p || !m) return false;
  if (p === m) return true;
  return ` ${p} `.includes(` ${m} `) || (m.endsWith("s") ? false : ` ${p} `.includes(` ${m}s `));
}

export function tirer(hasard = Math.random, deja = []) {
  const categories = Object.keys(MOTS);
  for (let essai = 0; essai < 20; essai++) {
    const c = categories[Math.floor(hasard() * categories.length)];
    const liste = MOTS[c];
    const mot = liste[Math.floor(hasard() * liste.length)];
    if (!deja.includes(mot)) return { categorie: c, mot };
  }
  return { categorie: categories[0], mot: MOTS[categories[0]][0] };
}
