// Regles du club : qui peut entrer, ce qu'on demande a l'inscription, les sections et leurs espaces.

// Les six sections. « slug » sert dans les adresses (/sections/iot/) ; « nom » est ce qui est enregistre.
// Machine Learning : le Club Machine Learning de l'ESATIC a rejoint le club comme section (05/10/2026).
export const SECTIONS_INFO = [
  { slug: "cybersecurite", nom: "Cybersécurité", couleur: "#34D399", resume: "Protéger les systèmes, les réseaux et les données." },
  { slug: "iot", nom: "IoT", couleur: "#FBBF24", resume: "Relier capteurs et objets pour mesurer et agir sur le monde réel." },
  { slug: "dev-web", nom: "Développement web", couleur: "#2D9CF6", resume: "Concevoir des sites et des applications web." },
  { slug: "dev-mobile", nom: "Développement mobile", couleur: "#A78BFA", resume: "Créer des applications pour Android et iOS." },
  { slug: "ia-automatisation", nom: "IA et automatisation", couleur: "#FB7185", resume: "Modèles d’intelligence artificielle et automatisation de tâches." },
  { slug: "machine-learning", nom: "Machine Learning", couleur: "#22D3EE", resume: "Apprendre aux machines à partir des données : préparer, entraîner, évaluer des modèles." },
];
export const SECTIONS = SECTIONS_INFO.map((s) => s.nom);
export const sectionParSlug = (slug) => SECTIONS_INFO.find((s) => s.slug === slug) || null;

// Niveaux d'etudes demandes par le club (17/09/2026 ; Prepa 1, Prepa 2 et la case etoile le 21/09/2026).
// « ★ Pepite » : les jeunes HORS de l'ESATIC que le bureau invite (lyceens en terminale, autres ecoles).
// La valeur enregistree est aussi celle qu'on affiche partout (fiche, bureau, exports CSV).
export const PEPITE = "★ Pépite";
export const NIVEAUX = ["L1", "L2", "L3", "M1", "M2", "Prépa 1", "Prépa 2", "ING1", "ING2", PEPITE];
// « prepa 1 », « PRÉPA 1 » -> « Prépa 1 » : on compare sans casse ni accents. Inconnu -> tel quel (refuse ensuite).
const sansAccents = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
export const niveauCanonique = (v) => NIVEAUX.find((n) => sansAccents(n) === sansAccents(v)) || v.toUpperCase();
// Anciennes valeurs du formulaire (avant le 17/09/2026), converties une fois dans la base.
export const ANCIENS_NIVEAUX = { "Licence 1": "L1", "Licence 2": "L2", "Licence 3": "L3", "Master 1": "M1", "Master 2": "M2" };

export const BESOINS = ["Une équipe", "Une formation", "Du matériel", "Un accompagnement", "Je ne sais pas encore"];
export const STATUTS = ["nouvelle", "à l’étude", "présentée à la CID", "acceptée", "refusée", "réalisée"];

// Candidatures : un etudiant est membre d'UNE seule section et n'a qu'une candidature en cours.
// « annulée » : il a annule sa candidature, quitte la section, ou en a rejoint une autre.
export const STATUTS_CANDIDATURE = ["en attente", "acceptée", "refusée", "annulée"];
// Niveau technique : fixe par le bureau d'apres le test Google Forms de la section.
export const NIVEAUX_TECHNIQUES = ["Débutant", "Intermédiaire", "Avancé"];
export const A_EVALUER = "À évaluer";
export const GENRES_TEST = ["Test de niveau", "Exercice"];
export const EXPERIENCES = ["Jamais pratiqué", "Quelques tutoriels", "De petits projets personnels", "Des projets réalisés et montrables"];

// Ce que les membres ecrivent au bureau de leur section.
export const TYPES_REQUETE = ["Préoccupation", "Demande"];
export const STATUTS_REQUETE = ["nouvelle", "en cours", "traitée"];
export const TYPES_PROGRAMME = ["Formation", "Atelier", "Projet", "Conférence", "Compétition", "Sortie", "Autre"];

// Couleurs d'accent proposees pour personnaliser son espace (charte du club + couleurs des sections).
export const COULEURS = ["#2D9CF6", "#34D399", "#FBBF24", "#A78BFA", "#FB7185", "#22D3EE"];

// Depuis le 17/09/2026 : connexion Google (toute adresse), et c'est le code du club qui filtre les inscriptions.
export function emailValide(email) {
  return typeof email === "string" && email.length <= 120 && /^[^\s@<>"',;:()[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(email);
}

// Formulaires Google seulement (docs.google.com/forms ou forms.gle), en https.
export function lienGoogleForm(url) {
  return typeof url === "string" && url.length <= 600 && /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)[^\s"<>]+$/.test(url);
}

export function estAdmin(email, env) {
  return (env.ADMIN_EMAILS || "")
    .toLowerCase()
    .split(/[\s,;]+/)
    .filter(Boolean)
    .includes(email.toLowerCase());
}

// Le president : la PREMIERE adresse d'ADMIN_EMAILS (seul a voir les demandes de l'espace Baddies).
export function estPresident(email, env) {
  const premier = (env.ADMIN_EMAILS || "").toLowerCase().split(/[\s,;]+/).filter(Boolean)[0];
  return Boolean(premier && email && email.toLowerCase() === premier);
}

// Texte d'une seule ligne : pas de retour a la ligne (sujets d'e-mail, noms), espaces resserres.
export const ligne = (v, max) => (typeof v === "string" ? v.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max + 1) : "");
// Texte long : retours a la ligne gardes, caracteres de controle retires.
export const paragraphe = (v, max) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "").trim().slice(0, max + 1) : "");

export function validerProfil(d) {
  const p = {
    nom: ligne(d.nom, 60),
    prenom: ligne(d.prenom, 60),
    matricule: ligne(d.matricule, 30).toUpperCase(),
    classe: ligne(d.classe, 40),
    niveau: niveauCanonique(ligne(d.niveau, 10)),
  };
  const erreurs = [];
  if (p.nom.length < 2) erreurs.push("Indiquez votre nom.");
  if (p.prenom.length < 2) erreurs.push("Indiquez votre prénom.");
  if (!/^[A-Z0-9][A-Z0-9/_-]{2,29}$/.test(p.matricule)) erreurs.push("Indiquez votre matricule ESATIC (lettres, chiffres, - ou /).");
  if (p.classe.length < 2) erreurs.push("Indiquez votre classe (ex. SRIT 3A).");
  if (!NIVEAUX.includes(p.niveau)) erreurs.push(`Choisissez votre niveau (${NIVEAUX.join(", ")}).`);
  for (const [cle, max] of [["nom", 60], ["prenom", 60], ["classe", 40]]) {
    if (p[cle].length > max) erreurs.push(`Le champ « ${cle} » est trop long.`);
  }
  return { profil: p, erreurs };
}

// Personnalisation de l'espace : bio, competences, liens, couleur. Tout est facultatif.
const HOTES_LIENS = {
  intevoo: /^https:\/\/(www\.)?intevoo\.app\//i,
  github: /^https:\/\/(www\.)?github\.com\//i,
  linkedin: /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\//i,
  site: /^https:\/\/[^\s/]+\.[^\s/]+/i,
};

export function validerPersonnalisation(d) {
  const erreurs = [];
  const bio = paragraphe(d.bio, 300);
  if (bio.length > 300) erreurs.push("La présentation fait au plus 300 caractères.");
  const brutes = Array.isArray(d.competences) ? d.competences : String(d.competences || "").split(",");
  const competences = [...new Set(brutes.map((c) => ligne(String(c), 30)).filter((c) => c.length >= 2))].slice(0, 12);
  if (competences.some((c) => c.length > 30)) erreurs.push("Une compétence fait au plus 30 caractères.");
  const liens = {};
  for (const [cle, motif] of Object.entries(HOTES_LIENS)) {
    const v = ligne((d.liens || {})[cle], 200);
    if (!v) continue;
    if (v.length > 200 || !motif.test(v) || /["<>\s]/.test(v)) erreurs.push(`Le lien ${cle === "site" ? "du site" : cle} doit être une adresse https valide.`);
    else liens[cle] = v;
  }
  const couleur = COULEURS.includes(d.couleur) ? d.couleur : COULEURS[0];
  // Photo visible par TOUT LE MONDE sur la page d'accueil : seulement si la personne coche la case,
  // et seulement si elle est au bureau du club. « undefined » = case absente du formulaire, on n'y touche pas.
  const photo_publique = d.photo_publique === undefined ? null : (d.photo_publique ? 1 : 0);
  return { perso: { bio, competences, liens, couleur, photo_publique }, erreurs };
}

export function profilComplet(m) {
  return Boolean(m && m.nom && m.prenom && m.matricule && m.classe && NIVEAUX.includes(m.niveau));
}

// Pour JOUER (villa, ville) : une fiche d'etudiant complete, ou un compte « joueur » qui a choisi son pseudo.
export function profilJeuComplet(m) {
  return profilComplet(m) || Boolean(m && m.type === "joueur" && m.prenom);
}

// Un pseudo de joueur : 2 a 20 caracteres, lettres (accents compris), chiffres, espace, tiret, point, souligne.
// Lettres LATINES seulement (accents compris) : ni cyrillique ni grec, dont les lettres ressemblent aux nôtres (« Аdmin » avec un A cyrillique,
// constate au banc du 01/11/2026). Normalise en NFC (un « é » ecrit en deux morceaux reste valable) ; chiffres 0-9 seulement.
export function pseudoValide(p) {
  const x = String(p || "").normalize("NFC").trim().replace(/\s+/g, " ");
  return /^[\p{Script=Latin}0-9 ._-]{2,20}$/u.test(x) ? x : null;
}
// Les pseudos qu'un joueur ne peut pas prendre : ceux qui se feraient passer pour l'administration, le president ou le jeu (arnaques par
// message prive : « donnez-moi votre mot de passe »). On compare sans accents, sans majuscules, chiffres et symboles courants remis en
// lettres (« Adm1n », « Aur.iol »), et sans separateurs.
const LEETS = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s" };
const RESERVES_CONTENUS = ["admin", "auriol", "auriool", "homplou", "libertia", "moderat", "fondateur", "president", "officiel", "esatic", "support", "lagunemotors"];
const RESERVES_EXACTS = ["pyo", "staff", "system", "systeme", "police", "gardien", "club", "bureau", "bot", "robot", "anonyme", "modo", "assistant", "guide", "fantome", "jeu", "jeux", "moi", "root", "owner", "sysop"];
const RESERVES_DEBUT = ["police", "policier", "casino"];          // « Police75 », « Casino Late » : au debut du pseudo
// La « cle » d'un pseudo : ce qui doit etre different d'un joueur a l'autre (« Éric », « eric », « E.r.i.c » et « ERIC » sont le MEME pseudo ;
// les chiffres comptent : « Fatou26 » et « Fatou29 » sont deux joueurs).
export const pseudoCle = (p) => String(p || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function pseudoReserve(p) {
  const n = String(p || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[01345 78@$]/g, (c) => LEETS[c] || "").replace(/[^a-z]/g, "");
  return RESERVES_EXACTS.includes(n) || RESERVES_CONTENUS.some((r) => n.includes(r)) || RESERVES_DEBUT.some((r) => n.startsWith(r));
}

const lireJSON = (texte, defaut) => {
  try {
    return texte ? JSON.parse(texte) : defaut;
  } catch {
    return defaut;
  }
};

export const urlPhoto = (m) => (m.photo_v ? `/api/photo/${m.id}?v=${m.photo_v}` : null);
// Bureau du club au 19/09/2026, tel qu'il est ecrit sur la page d'accueil. Cette liste ne sert
// qu'UNE FOIS, a remplir la table « bureau » d'une base vide. Ensuite tout se change depuis
// /admin/ (nom, fonction, adresse) et depuis l'espace de chaque membre (photo, liens, nom).
export const BUREAU_DEPART = [
  {
    nom: "Auriol HOMPLOU",
    fonction: "Président du club · section IA et automatisation",
    email: "auriolhomplou9@gmail.com",
    liens: { intevoo: "https://intevoo.app/fr/in/homplou-auriol-0014", linkedin: "https://www.linkedin.com/in/homplou-auriol-b22730412" },
  },
  { nom: "Kouamé Chris Marcel Ynouss", fonction: "Vice-président" },
  { nom: "N’Goran Lehenouin Sympathie Grâce", fonction: "Secrétaire" },
  { nom: "Diarrassouba Fandjo Zie Emmanuel", fonction: "Organisateur et superviseur des activités" },
  { nom: "Kessie Bamoriphing Eric-Uriel", fonction: "Président de la section IoT" },
  { nom: "Balogun Achiraf Atanda", fonction: "Président de la section Cybersécurité" },
  { nom: "Boka N’gbesso Jeremie Gildas", fonction: "Président de la section Développement web" },
  { nom: "Kouadio Ange Armel", fonction: "Président de la section Développement mobile" },
];

export const initiales = (m) => `${(m.prenom || "").trim()[0] || ""}${(m.nom || "").trim()[0] || ""}`.toUpperCase() || "?";

// Un prenom ecrit entierement en majuscules est rendu lisible ; les autres ne sont pas touches.
export const adoucir = (v) => {
  const t = String(v || "").trim();
  if (!t || /[a-zà-ÿ]/.test(t)) return t;
  return t.toLowerCase().replace(/(^|[\s'’-])([a-zà-ÿ])/g, (_, avant, lettre) => avant + lettre.toUpperCase());
};

// Ce que le navigateur du membre lui-meme a le droit de voir.
export function membrePublic(m) {
  return {
    id: m.id,
    email: m.email,
    nom: m.nom || "",
    prenom: m.prenom || "",
    matricule: m.matricule || "",
    classe: m.classe || "",
    niveau: m.niveau || "",
    sections: lireJSON(m.sections, []),
    role: m.role,
    inscrit_le: m.cree_le,
    complet: profilComplet(m),
    type: m.type === "joueur" ? "joueur" : "etudiant",
    bio: m.bio || "",
    competences: lireJSON(m.competences, []),
    liens: lireJSON(m.liens, {}),
    couleur: m.couleur || COULEURS[0],
    photo: urlPhoto(m),
    photo_publique: Boolean(m.photo_publique),
    initiales: initiales(m),
  };
}

// Carte de profil vue par les autres membres : ni matricule, ni e-mail.
export function carteProfil(m) {
  return {
    id: m.id,
    nom: m.nom || "",
    prenom: m.prenom || "",
    classe: m.classe || "",
    niveau: m.niveau || "",
    bio: m.bio || "",
    competences: lireJSON(m.competences, []),
    liens: lireJSON(m.liens, {}),
    couleur: m.couleur || COULEURS[0],
    photo: urlPhoto(m),
    initiales: initiales(m),
  };
}
