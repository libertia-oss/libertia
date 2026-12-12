// Premiers defis des ateliers de la villa, poses une seule fois quand la table est vide.
// Le bureau de chaque section en ajoute ensuite depuis l'espace de sa section.
// Les reponses ne partent JAMAIS vers le navigateur : seule leur empreinte est gardee en base.
import { empreintesReponses } from "./villa.js";

export const DEFIS_DEPART = [
  // ---------------- Cybersécurité
  { section: "cybersecurite", niveau: "Facile", points: 10, titre: "Le message de César",
    enonce: "Jules César décalait chaque lettre de 3 rangs dans l’alphabet (A devient D).\nDéchiffre ce message :\n\nOLEHUWLD",
    indice: "Recule chaque lettre de 3 : O devient L.", reponses: ["libertia"] },
  { section: "cybersecurite", niveau: "Facile", points: 10, titre: "Base64",
    enonce: "Ce texte est encodé en Base64. Que dit-il ?\n\nTGliZXJ0aWE=",
    indice: "Base64 n’est pas du chiffrement : n’importe qui peut le décoder (par exemple avec atob() dans la console du navigateur).", reponses: ["libertia"] },
  { section: "cybersecurite", niveau: "Facile", points: 10, titre: "Le maillon faible",
    enonce: "Lequel de ces mots de passe se casse en moins d’une seconde ?\n\na) Tr0ub4dor&3\nb) correct-cheval-pile-agrafe\nc) 123456\nd) Xq9!vL2#pR\n\nRéponds par la lettre.",
    indice: "C’est le mot de passe le plus utilisé au monde depuis des années.", reponses: ["c", "123456", "c)"] },
  { section: "cybersecurite", niveau: "Moyen", points: 20, titre: "La bonne porte",
    enonce: "Sur quel numéro de port un serveur web écoute-t-il par défaut en HTTPS ?",
    indice: "HTTP, c’est 80. HTTPS, c’est un autre nombre à trois chiffres.", reponses: ["443"] },
  { section: "cybersecurite", niveau: "Moyen", points: 20, titre: "Empreinte",
    enonce: "Quel algorithme de hachage produit une empreinte de 256 bits et sert notamment à Bitcoin ?",
    indice: "Famille SHA-2.", reponses: ["sha-256", "sha256", "sha 256", "sha2-256"] },
  { section: "cybersecurite", niveau: "Difficile", points: 30, titre: "Le OU exclusif",
    enonce: "La lettre « A » a le code ASCII 65. On la chiffre par un XOR avec la clé 32.\nQuel caractère obtient-on ?",
    indice: "65 = 1000001 en binaire, 32 = 0100000. XOR : 1 si les bits sont différents.", reponses: ["a", "97"] },

  // ---------------- IoT
  { section: "iot", niveau: "Facile", points: 10, titre: "Loi d’Ohm",
    enonce: "Une LED est alimentée en 5 V. La résistance en série doit faire chuter 3 V avec un courant de 15 mA.\nQuelle valeur de résistance, en ohms ?",
    indice: "R = U / I, avec I en ampères (15 mA = 0,015 A).", reponses: ["200", "200 ohms", "200 ohm", "200Ω"] },
  { section: "iot", niveau: "Facile", points: 10, titre: "Le facteur des objets",
    enonce: "Quel protocole léger, basé sur la publication et l’abonnement à des « topics » via un broker, est le plus utilisé en IoT ?",
    indice: "Quatre lettres, inventé par IBM en 1999.", reponses: ["mqtt"] },
  { section: "iot", niveau: "Facile", points: 10, titre: "Binaire",
    enonce: "Un capteur envoie la valeur 10110 en binaire.\nCombien vaut-elle en décimal ?",
    indice: "16 + 4 + 2.", reponses: ["22"] },
  { section: "iot", niveau: "Moyen", points: 20, titre: "Très loin, très peu",
    enonce: "Quelle technologie radio longue portée et basse consommation permet de relier des capteurs isolés à plusieurs kilomètres ?\n(On s’en sert, par exemple, pour surveiller des sites miniers isolés.)",
    indice: "Son nom vient de « Long Range ».", reponses: ["lora", "lorawan"] },
  { section: "iot", niveau: "Moyen", points: 20, titre: "Convertisseur",
    enonce: "Sur une carte Arduino Uno, combien de bits a le convertisseur analogique-numérique (analogRead) ?",
    indice: "analogRead() renvoie une valeur de 0 à 1023.", reponses: ["10", "10 bits"] },
  { section: "iot", niveau: "Difficile", points: 30, titre: "Autonomie",
    enonce: "Un capteur consomme 20 mA en continu. On l’alimente avec une batterie de 2 000 mAh.\nCombien d’heures tient-il (en théorie) ?",
    indice: "Capacité ÷ consommation.", reponses: ["100", "100 h", "100 heures"] },

  // ---------------- Développement web
  { section: "dev-web", niveau: "Facile", points: 10, titre: "Le lien",
    enonce: "Quelle balise HTML crée un lien vers une autre page ?\n(Réponds juste avec le nom de la balise.)",
    indice: "Une seule lettre, pour « anchor ».", reponses: ["a", "<a>", "<a></a>"] },
  { section: "dev-web", niveau: "Facile", points: 10, titre: "Perdu",
    enonce: "Quel code d’état HTTP un serveur renvoie-t-il quand la page demandée n’existe pas ?",
    indice: "Le plus célèbre de tous.", reponses: ["404"] },
  { section: "dev-web", niveau: "Moyen", points: 20, titre: "Mise en page",
    enonce: "Complète la ligne CSS qui transforme un conteneur en grille :\n\ndisplay: ____;",
    indice: "En anglais, grille se dit…", reponses: ["grid", "grid;"] },
  { section: "dev-web", niveau: "Moyen", points: 20, titre: "Le piège de JavaScript",
    enonce: "Que renvoie cette expression JavaScript ?\n\ntypeof null",
    indice: "C’est un bug historique du langage, jamais corrigé.", reponses: ["object", "\"object\""] },
  { section: "dev-web", niveau: "Moyen", points: 20, titre: "JSON",
    enonce: "Que vaut cette expression ?\n\nJSON.parse('[1, 2, 3]').length",
    indice: "JSON.parse transforme le texte en vrai tableau.", reponses: ["3"] },
  { section: "dev-web", niveau: "Difficile", points: 30, titre: "Addition étrange",
    enonce: "En JavaScript, que donne :\n\n[] + []\n\n(Si le résultat est une chaîne vide, écris « vide ».)",
    indice: "Un tableau vide converti en texte donne…", reponses: ["vide", "chaine vide", "une chaine vide"] },

  // ---------------- Développement mobile
  { section: "dev-mobile", niveau: "Facile", points: 10, titre: "Le langage de Flutter",
    enonce: "Dans quel langage écrit-on une application Flutter ?",
    indice: "Créé par Google, il porte le nom d’un jeu de fléchettes.", reponses: ["dart"] },
  { section: "dev-mobile", niveau: "Facile", points: 10, titre: "Android",
    enonce: "Quel langage Google recommande-t-il aujourd’hui pour les applications Android natives ?",
    indice: "Il porte le nom d’une île russe.", reponses: ["kotlin"] },
  { section: "dev-mobile", niveau: "Moyen", points: 20, titre: "iOS",
    enonce: "Quel langage d’Apple sert à écrire les applications iOS modernes ?",
    indice: "Un oiseau rapide.", reponses: ["swift"] },
  { section: "dev-mobile", niveau: "Moyen", points: 20, titre: "Les autorisations",
    enonce: "Dans un projet Android, quel fichier déclare les permissions de l’application (caméra, Internet…) ?",
    indice: "Android + « manifeste » en anglais, en XML.", reponses: ["androidmanifest.xml", "androidmanifest", "android manifest", "manifest"] },
  { section: "dev-mobile", niveau: "Difficile", points: 30, titre: "Pixels et dp",
    enonce: "Un téléphone a un écran de 1 080 pixels de large et une densité de 3 (xxhdpi).\nQuelle est sa largeur en dp ?",
    indice: "dp = pixels ÷ densité.", reponses: ["360", "360 dp", "360dp"] },

  // ---------------- IA et automatisation
  { section: "ia-automatisation", niveau: "Facile", points: 10, titre: "Avec les réponses",
    enonce: "On entraîne un modèle avec des photos déjà étiquetées « chat » ou « chien ».\nComment s’appelle ce type d’apprentissage ?",
    indice: "Quelqu’un a « surveillé » les exemples en leur donnant la bonne réponse.", reponses: ["supervise", "apprentissage supervise"] },
  { section: "ia-automatisation", niveau: "Facile", points: 10, titre: "Compréhension de liste",
    enonce: "Que vaut ce calcul en Python ?\n\nlen([x for x in range(10) if x % 2 == 0])",
    indice: "Les nombres pairs de 0 à 9.", reponses: ["5"] },
  { section: "ia-automatisation", niveau: "Moyen", points: 20, titre: "Trop bon élève",
    enonce: "Un modèle réussit 99 % sur ses données d’entraînement, mais seulement 60 % sur des données qu’il n’a jamais vues.\nComment s’appelle ce problème ?",
    indice: "Il a appris les exemples par cœur au lieu de comprendre. En anglais : overfitting.", reponses: ["surapprentissage", "sur-apprentissage", "sur apprentissage", "overfitting", "surajustement"] },
  { section: "ia-automatisation", niveau: "Moyen", points: 20, titre: "Précision",
    enonce: "Un filtre anti-spam signale 100 messages. Parmi eux, 80 sont vraiment des spams.\nQuelle est sa précision, en pourcentage ?",
    indice: "Vrais positifs ÷ tout ce qui a été signalé.", reponses: ["80", "80 %", "80%", "0.8", "0,8"] },
  { section: "ia-automatisation", niveau: "Difficile", points: 30, titre: "Réveil automatique",
    enonce: "Une tâche est programmée avec l’expression cron suivante :\n\n0 8 * * 1\n\nQuel jour de la semaine s’exécute-t-elle ?",
    indice: "Les cinq champs : minute, heure, jour du mois, mois, jour de la semaine (0 = dimanche).", reponses: ["lundi", "le lundi", "monday"] },

  // ---------------- Machine Learning (section ajoutee le 05/10/2026 ; en ligne, ses defis ont ete poses a part :
  // semerDefis ne remplit qu'une table vide)
  { section: "machine-learning", niveau: "Facile", points: 10, titre: "Sans étiquettes",
    enonce: "On regroupe automatiquement des clients qui se ressemblent, sans leur avoir donné la moindre étiquette au départ.\nComment s’appelle ce type d’apprentissage ?",
    indice: "Le contraire de l’apprentissage « supervisé ».", reponses: ["non supervise", "apprentissage non supervise", "non-supervise", "apprentissage non-supervise", "clustering", "unsupervised"] },
  { section: "machine-learning", niveau: "Facile", points: 10, titre: "La boîte à outils",
    enonce: "Quelle bibliothèque Python, très utilisée en Machine Learning, propose des modèles qui s’entraînent avec .fit() et prédisent avec .predict() ?",
    indice: "On l’importe souvent sous le nom « sklearn ».", reponses: ["scikit-learn", "sklearn", "scikit learn", "scikitlearn"] },
  { section: "machine-learning", niveau: "Moyen", points: 20, titre: "Mise de côté",
    enonce: "Un jeu de données compte 1 000 exemples. On en garde 80 % pour l’entraînement.\nCombien d’exemples reste-t-il pour le test ?",
    indice: "Le test, c’est ce qui n’a pas servi à l’entraînement.", reponses: ["200", "200 exemples"] },
  { section: "machine-learning", niveau: "Moyen", points: 20, titre: "Les k voisins",
    enonce: "Quel algorithme classe un nouveau point en regardant la classe majoritaire de ses k voisins les plus proches ?\nDonne son sigle.",
    indice: "« k-Nearest Neighbors » en anglais.", reponses: ["knn", "k-nn", "k nn", "k-ppv", "kppv", "k plus proches voisins", "k-plus proches voisins", "k nearest neighbors", "k-nearest neighbors"] },
  { section: "machine-learning", niveau: "Moyen", points: 20, titre: "Erreur quadratique",
    enonce: "Un modèle prédit 2 et 4. Les vraies valeurs sont 3 et 6.\nQuelle est l’erreur quadratique moyenne (MSE) ?",
    indice: "Moyenne des carrés des écarts : ((2 − 3)² + (4 − 6)²) ÷ 2.", reponses: ["2.5", "2,5"] },
  { section: "machine-learning", niveau: "Difficile", points: 30, titre: "Un pas de gradient",
    enonce: "Un poids vaut w = 1. Le gradient de l’erreur par rapport à w vaut 4 et le taux d’apprentissage est 0,1.\nQue vaut w après un pas de descente de gradient ?",
    indice: "w ← w − taux × gradient.", reponses: ["0.6", "0,6"] },
];

// Les bases deja semees (du temps du club) portent des defis qui parlaient du club : on les remplace par la version
// de Libertia, une seule fois (la condition « enonce LIKE '%club%' / titre ancien » rend l'operation sans effet ensuite).
async function neutraliserDefis(db) {
  const anciens = ["Le message de César", "Base64", "Très loin, très peu"];
  const neufs = DEFIS_DEPART.filter((d) => anciens.includes(d.titre));
  await db.batch(await Promise.all(neufs.map(async (d) => db.prepare(
    "UPDATE villa_defis SET enonce = ?, indice = ?, reponses = ? WHERE section = ? AND titre = ? AND (enonce LIKE '%club%' OR enonce LIKE '%FOXE LQIRUPDWLTXH%' OR enonce LIKE '%Q2x1YkluZm8=%')",
  ).bind(d.enonce, d.indice || null, await empreintesReponses(d.reponses), d.section, d.titre))));
}

export async function semerDefis(db, maintenant) {
  const n = await db.prepare("SELECT COUNT(*) AS n FROM villa_defis").first();
  if (Number(n && n.n)) { await neutraliserDefis(db); return; }
  const lignes = await Promise.all(DEFIS_DEPART.map(async (d) => [d, await empreintesReponses(d.reponses)]));
  await db.batch(lignes.map(([d, reponses]) => db.prepare(
    `INSERT INTO villa_defis (section, titre, enonce, indice, reponses, points, niveau, cree_le)
     SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM villa_defis WHERE section = ? AND titre = ?)`,
  ).bind(d.section, d.titre, d.enonce, d.indice || null, reponses, d.points, d.niveau, maintenant, d.section, d.titre)));
}
