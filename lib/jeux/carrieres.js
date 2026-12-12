// Les modes carriere (facon jeu de carriere) : on incarne une profession sur la duree, dans une partie SOLO personnalisee
// (les autres joueurs sont masques, rien a regler avec eux), puis on la quitte pour retrouver sa vie en ligne.
// Partage navigateur + serveur : le navigateur joue les missions (villa-client/carrieres.js), le serveur tient la
// progression et verse les primes (villa-serveur/ville-carrieres.js). Rien ici ne vient du navigateur : primes, durees
// minimales et lieux sont lus dans ce catalogue.
//
// Une mission : { titre, type, recit, objectif, lieu?, dureeMin (ms : on ne peut pas la finir plus vite), gain: { argent, xp }, ...reglages du type }
// Types : « patrouille » (passer par des points), « poursuite » (rattraper un voleur qui fuit), « escorte » (proteger
// quelqu'un qui marche jusqu'a sa destination), « cours » (faire cours : questions du quiz), « entrainement » et « match »
// (jauges de tir, foot ou basket).

// la part de la prime gardee quand on rejoue une mission deja reussie (de l'XP seulement : pas d'argent a rejouer en boucle)
export const XP_REJOUER = 0.25;
import { METIERS } from "./competences.js";
import * as V from "./ville.js";
import { ajouterChapitre2, objectifsPropres } from "./carrieres-plus.js";

// le nombre maximal d'etoiles d'une mission (affichage seulement)
export const ETOILES_MAX = 3;

export const MODES = {
  police: {
    nom: "Policier·ère", emoji: "👮", couleur: "#1E3A8A",
    accroche: "De gardien de la paix stagiaire à commissaire : patrouilles, flagrants délits, courses-poursuites.",
    intro: "Premier jour à l’école de police de Soléra. Le commissaire t’attend : « Ici, on protège les gens. Montre-moi ce que tu vaux. »",
    enLigne: "En ligne, le vrai métier : postule au commissariat (niveau 2) et arrête les vrais joueurs qui volent une voiture ou braquent la banque.",
    rangs: ["Élève gardien", "Gardien de la paix", "Brigadier", "Lieutenant", "Capitaine", "Commissaire"],
    missions: [
      { titre: "Première patrouille", type: "patrouille", recit: "Ton tuteur te confie le quartier du marché. Fais le tour des points de contrôle.", objectif: "Passe par les 3 points de patrouille", points: ["marche", "banque", "gare"], temps: 240, dureeMin: 30000, gain: { argent: 15000, xp: 40 } },
      { titre: "Vol à l’arraché", type: "poursuite", recit: "Un voleur vient d’arracher le sac d’une passante devant le supermarché. Il s’enfuit à pied !", objectif: "Rattrape le voleur", depart: "supermarche", vitesse: 4.8, avance: 14, temps: 90, dureeMin: 8000, gain: { argent: 25000, xp: 60 } },
      { titre: "Ronde de nuit", type: "patrouille", recit: "Des cambriolages sont signalés près du port. Ronde complète avant la fin du quart.", objectif: "Passe par les 4 points de patrouille", points: ["plage", "port", "late", "hippodrome"], temps: 300, dureeMin: 40000, gain: { argent: 30000, xp: 70 } },
      { titre: "Le pickpocket du marché", type: "poursuite", recit: "Un pickpocket connu de nos services est repéré au marché. Il est rapide et connaît les rues.", objectif: "Rattrape le pickpocket", depart: "marche", vitesse: 5.4, avance: 18, temps: 100, dureeMin: 8000, gain: { argent: 40000, xp: 90 } },
      { titre: "Escorte du témoin", type: "escorte", recit: "Un témoin clé doit aller au commissariat pour témoigner. Des complices veulent l’intimider en chemin.", objectif: "Protège le témoin jusqu’au commissariat", vip: { nom: "Témoin", badge: "Témoin" }, depart: "marche", arrivee: "commissariat", menaces: 4, intervalle: 11, incidentsMax: 3, temps: 300, dureeMin: 30000, gain: { argent: 55000, xp: 110 } },
      { titre: "Le fugitif", type: "poursuite", recit: "Un braqueur s’est évadé de la maison d’arrêt. Il court vers le port : coupe-lui la route.", objectif: "Rattrape le fugitif", depart: "prison", vitesse: 5.9, avance: 22, temps: 110, dureeMin: 8000, gain: { argent: 80000, xp: 150 } },
    ],
  },
  garde: {
    nom: "Garde du corps", emoji: "🕶️", couleur: "#111827",
    accroche: "Protéger les grands physiciens, les prix Nobel, des fans trop collants, des paparazzis et des agresseurs.",
    intro: "L’agence Bouclier recrute. Ton premier client arrive à Soléra pour une conférence : un physicien célèbre, et beaucoup de monde veut l’approcher.",
    rangs: ["Recrue", "Agent", "Agent confirmé", "Chef d’équipe", "Chef de la sécurité"],
    missions: [
      { titre: "Le conférencier", type: "escorte", recit: "Le Dr Kouadio, physicien, doit rejoindre le Palais de la culture. Quelques fans veulent un autographe… de trop près.", objectif: "Escorte le physicien jusqu’au Palais de la culture", vip: { nom: "Dr Kouadio", badge: "Physicien" }, depart: "banque", arrivee: "culture", menaces: 3, intervalle: 13, incidentsMax: 3, temps: 300, dureeMin: 30000, gain: { argent: 20000, xp: 50 } },
      { titre: "Paparazzis", type: "escorte", recit: "La Pr Aya Traoré vient de recevoir le prix Nobel de physique. Les paparazzis la guettent à la sortie de l’Institut Horizon.", objectif: "Protège la prix Nobel jusqu’à la gare", vip: { nom: "Pr Aya Traoré", badge: "Prix Nobel" }, depart: "esatic", arrivee: "gare", menaces: 5, intervalle: 10, incidentsMax: 3, temps: 320, dureeMin: 35000, gain: { argent: 35000, xp: 80 } },
      { titre: "Repérage", type: "patrouille", recit: "Demain, le prix Nobel visite la ville. Vérifie le parcours avant son passage.", objectif: "Inspecte les 4 lieux du parcours", points: ["gare", "culture", "resto-gala", "esatic"], temps: 320, dureeMin: 40000, gain: { argent: 30000, xp: 70 } },
      { titre: "Le dîner de gala", type: "escorte", recit: "Dîner des lauréats à la Table de la Lagune. Un individu suspect rôde : reste au contact.", objectif: "Escorte le lauréat jusqu’au dîner de gala", vip: { nom: "Pr Diallo", badge: "Prix Nobel" }, depart: "culture", arrivee: "resto-gala", menaces: 6, intervalle: 9, incidentsMax: 2, temps: 340, dureeMin: 35000, gain: { argent: 50000, xp: 110 } },
      { titre: "Le voleur de brevets", type: "poursuite", recit: "Quelqu’un a volé la sacoche de recherche du professeur ! Des années de travail sont dedans.", objectif: "Rattrape le voleur de la sacoche", depart: "resto-gala", vitesse: 5.6, avance: 16, temps: 100, dureeMin: 8000, gain: { argent: 60000, xp: 130 } },
      { titre: "La grande conférence", type: "escorte", recit: "Trois prix Nobel, une foule immense, et une menace sérieuse. Tu diriges la sécurité.", objectif: "Escorte les lauréats jusqu’au Palais des sports", vip: { nom: "Les lauréats", badge: "Prix Nobel" }, depart: "gare", arrivee: "palais-sports", menaces: 8, intervalle: 8, incidentsMax: 2, temps: 380, dureeMin: 40000, gain: { argent: 90000, xp: 170 } },
    ],
  },
  prof: {
    nom: "Professeur·e", emoji: "👩‍🏫", couleur: "#047857",
    accroche: "Faire cours à l’Institut Horizon, faire réussir sa classe, devenir professeur·e de l’année.",
    intro: "Ton premier poste : professeur·e vacataire à l’Institut Horizon. Les élèves sont curieux… et attendent de voir si tu connais ton sujet.",
    rangs: ["Vacataire", "Professeur·e stagiaire", "Professeur·e titulaire", "Maître de conférences", "Professeur·e de l’année"],
    missions: [
      { titre: "Premier cours", type: "cours", lieu: "esatic", recit: "Ta classe de première année t’attend. Cours de maths : réponds juste aux questions des élèves.", objectif: "Réponds juste à 3 questions sur 5", matiere: "maths", questions: 5, reussite: 3, dureeMin: 20000, gain: { argent: 15000, xp: 40 } },
      { titre: "Les élèves en retard", type: "patrouille", recit: "Trois élèves traînent en ville au lieu d’être en cours. Va les chercher.", objectif: "Retrouve les élèves en ville", points: ["garba", "jeux", "plage"], temps: 260, dureeMin: 30000, gain: { argent: 20000, xp: 50 } },
      { titre: "Cours de réseau", type: "cours", lieu: "esatic", recit: "Cours de réseau en deuxième année : adresses, protocoles, routeurs.", objectif: "Réponds juste à 4 questions sur 6", matiere: "reseau", questions: 6, reussite: 4, dureeMin: 25000, gain: { argent: 30000, xp: 70 } },
      { titre: "Cours d’algorithmique", type: "cours", lieu: "esatic", recit: "Les structures de données : la classe la plus exigeante de l’Institut.", objectif: "Réponds juste à 5 questions sur 7", matiere: "algo", questions: 7, reussite: 5, dureeMin: 30000, gain: { argent: 45000, xp: 100 } },
      { titre: "Sortie scolaire", type: "escorte", recit: "Sortie au Palais de la culture avec la classe. Ne perds personne, et éloigne les vendeurs à la sauvette.", objectif: "Accompagne la classe au Palais de la culture", vip: { nom: "Ta classe", badge: "Élèves" }, depart: "esatic", arrivee: "culture", menaces: 5, intervalle: 14, incidentsMax: 3, temps: 480, dureeMin: 35000, gain: { argent: 50000, xp: 110 } },
      { titre: "L’examen final", type: "cours", lieu: "esatic", recit: "L’inspecteur assiste à ton cours. Culture générale et anglais : le titre de professeur·e de l’année se joue ici.", objectif: "Réponds juste à 6 questions sur 8", matiere: ["culture", "anglais"], questions: 8, reussite: 6, dureeMin: 35000, gain: { argent: 80000, xp: 160 } },
    ],
  },
  foot: {
    nom: "Star du football", emoji: "⚽", couleur: "#15803D",
    accroche: "Du centre de formation au Ballon d’or : entraînements, matchs, transferts et finale.",
    intro: "Tu as 16 ans. Un recruteur t’a vu jouer sur le terrain du quartier et t’offre un essai au centre de formation de l’Étoile de Soléra.",
    rangs: ["Espoir", "Joueur de réserve", "Titulaire", "Capitaine", "International", "Ballon d’or"],
    missions: [
      { titre: "L’essai", type: "entrainement", sport: "foot", lieu: "stade", recit: "Le coach veut te voir frapper. Cinq tirs, il en faut trois au fond.", objectif: "Marque 3 tirs sur 5", tirs: 5, reussite: 3, difficulte: 0.15, dureeMin: 15000, gain: { argent: 15000, xp: 40 } },
      { titre: "Premier match en réserve", type: "match", sport: "foot", lieu: "stade", recit: "Étoile de Soléra (réserve) contre Lagune FC. Tu entres à la mi-temps.", objectif: "Gagne le match", adversaire: "Lagune FC (réserve)", moments: 4, difficulte: 0.25, niveauAdverse: 0.35, dureeMin: 25000, gain: { argent: 25000, xp: 60 } },
      { titre: "Titulaire !", type: "match", sport: "foot", lieu: "stade", recit: "Le coach te fait confiance en équipe première. Derby contre les Requins du Port.", objectif: "Gagne le derby", adversaire: "Requins du Port", moments: 5, difficulte: 0.35, niveauAdverse: 0.5, dureeMin: 30000, gain: { argent: 40000, xp: 90 } },
      { titre: "Séance de coups francs", type: "entrainement", sport: "foot", lieu: "stade", recit: "Un grand club étranger t’observe. Montre ta frappe sur coups francs.", objectif: "Marque 4 coups francs sur 6", tirs: 6, reussite: 4, difficulte: 0.5, dureeMin: 18000, gain: { argent: 45000, xp: 100 } },
      { titre: "La sélection nationale", type: "match", sport: "foot", lieu: "stade", recit: "Convoqué en sélection de Libertia. Match de qualification pour la Coupe des continents.", objectif: "Qualifie ton pays", adversaire: "Sélection des Îles", moments: 5, difficulte: 0.5, niveauAdverse: 0.65, dureeMin: 30000, gain: { argent: 70000, xp: 140 } },
      { titre: "La finale", type: "match", sport: "foot", lieu: "stade", recit: "Finale de la Coupe des continents. Le Ballon d’or se joue ce soir.", objectif: "Gagne la finale", adversaire: "Atlantique United", moments: 6, difficulte: 0.62, niveauAdverse: 0.8, dureeMin: 35000, gain: { argent: 120000, xp: 200 } },
    ],
  },
  basket: {
    nom: "Star du basket", emoji: "🏀", couleur: "#C2410C",
    accroche: "Du lycée à la finale du championnat : draft, matchs, All-Star et titre de MVP.",
    intro: "Lycée Horizon, dernière année. Tu es le meilleur marqueur du championnat scolaire, et les recruteurs des Soléra Sharks sont dans les tribunes.",
    rangs: ["Lycéen", "Rookie", "Titulaire", "All-Star", "MVP", "Légende"],
    missions: [
      { titre: "Le camp d’essai", type: "entrainement", sport: "basket", lieu: "palais-sports", recit: "Les Soléra Sharks testent les lycéens. Cinq tirs, trois paniers pour être retenu.", objectif: "Réussis 3 tirs sur 5", tirs: 5, reussite: 3, difficulte: 0.15, dureeMin: 15000, gain: { argent: 15000, xp: 40 } },
      { titre: "Premier match pro", type: "match", sport: "basket", lieu: "palais-sports", recit: "Soléra Sharks contre les Panthères du Plateau. Le coach te fait entrer au 2e quart-temps.", objectif: "Gagne le match", adversaire: "Panthères du Plateau", moments: 5, difficulte: 0.25, niveauAdverse: 0.35, dureeMin: 25000, gain: { argent: 25000, xp: 60 } },
      { titre: "Concours à 3 points", type: "entrainement", sport: "basket", lieu: "palais-sports", recit: "Invité au concours à 3 points du week-end des étoiles.", objectif: "Réussis 5 tirs à 3 points sur 7", tirs: 7, reussite: 5, difficulte: 0.45, dureeMin: 18000, gain: { argent: 35000, xp: 80 } },
      { titre: "Le match des étoiles", type: "match", sport: "basket", lieu: "palais-sports", recit: "Tu es sélectionné pour le All-Star Game. Le public veut du spectacle.", objectif: "Gagne le All-Star Game", adversaire: "Étoiles de l’Ouest", moments: 6, difficulte: 0.4, niveauAdverse: 0.55, dureeMin: 30000, gain: { argent: 50000, xp: 110 } },
      { titre: "Demi-finale", type: "match", sport: "basket", lieu: "palais-sports", recit: "Demi-finale contre les champions en titre, les Aigles de la Lagune.", objectif: "Gagne la demi-finale", adversaire: "Aigles de la Lagune", moments: 6, difficulte: 0.52, niveauAdverse: 0.68, dureeMin: 30000, gain: { argent: 75000, xp: 150 } },
      { titre: "La finale du championnat", type: "match", sport: "basket", lieu: "palais-sports", recit: "Match 7 de la finale. Dernières minutes, et c’est à toi de prendre les tirs.", objectif: "Remporte le titre", adversaire: "Titans de Bassam-Plage", moments: 7, difficulte: 0.62, niveauAdverse: 0.8, dureeMin: 35000, gain: { argent: 120000, xp: 200 } },
    ],
  },
};

// ---------------------------------------------------------------- les metiers de la ville deviennent aussi des carrieres
// Chaque emploi du jeu (competences.js) a sa carriere, fabriquee ici : les metiers de quartier se jouent sur place (des clients
// a servir, une tournee, un client important a accompagner), les metiers du numerique en entretiens et projets (questions du quiz).
const POOL = ["marche", "supermarche", "gare", "banque", "station", "garba", "alaba", "chu", "culture", "plage", "jeux", "electro", "animalerie", "garage"];
const CLIENTS = {
  caissier: ["Vous pouvez encaisser ?", "J’ai juste du pain !", "Vous rendez la monnaie ?"],
  serveur: ["Un jus de bissap, svp !", "L’addition !", "Une table pour deux ?"],
  cuisinier: ["Un garba bien pimenté !", "De l’alloco, svp !", "C’est prêt ?"],
  marchand: ["Combien les mangues ?", "Un kilo de tomates !", "Vous avez du piment ?"],
  pompiste: ["Le plein, svp !", "Vous vérifiez les pneus ?", "Vingt litres !"],
  infirmier: ["J’ai mal à la tête…", "Mon pansement !", "Ma prise de sang ?"],
  mecanicien: ["Ma voiture fait un bruit !", "Un pneu crevé…", "La vidange, svp !"],
  bibliothecaire: ["Je cherche un livre de réseau.", "Je rends ce livre !", "Où sont les romans ?"],
};
const MATIERE_NUM = { "dev-web": "algo", "dev-mobile": "algo", iot: "signal", cyber: "reseau", "ingenieur-ia": "auto", "data-scientist": "maths" };
const COULEURS_METIER = ["#0369A1", "#7C3AED", "#B45309", "#0F766E", "#BE123C", "#4D7C0F", "#1D4ED8", "#9333EA", "#C2410C", "#0E7490", "#A21CAF", "#15803D", "#B91C1C", "#334155"];
const distLieux = (a, b) => Math.hypot(a.entree.x - b.entree.x, a.entree.z - b.entree.z);
function lieuxAutour(id, n, min, max) {
  const L = V.lieu(id);
  const liste = POOL.filter((x) => x !== id && V.lieu(x)).map((x) => V.lieu(x)).sort((a, b) => distLieux(L, a) - distLieux(L, b));
  const ok = liste.filter((q) => { const d = distLieux(L, q); return d >= min && d <= max; });
  return (ok.length >= n ? ok : liste).slice(0, n).map((q) => q.id);
}
function carriereMetier(id, M, k) {
  const nom = M.nom;
  if (M.lieu) {
    const ou = M.ou;
    const tournee = lieuxAutour(M.lieu, 3, 40, 200);
    const vers = lieuxAutour(M.lieu, 1, 120, 260)[0];
    return {
      nom, emoji: M.emoji, couleur: COULEURS_METIER[k % COULEURS_METIER.length], metier: id,
      accroche: `Ta vie de ${nom.toLowerCase()} : des clients, des coups de feu, de l’ambition, jusqu’au titre de meilleur·e de Soléra.`,
      intro: `Premier jour comme ${nom.toLowerCase()} à ${ou}. Le patron te tend ton badge : « Les clients d’abord, toujours. »`,
      rangs: ["Apprenti·e", "Employé·e", "Chef d’équipe", "Responsable", `Meilleur·e ${nom.toLowerCase()} de Soléra`],
      missions: [
        { titre: "Premier jour", type: "service", lieu: M.lieu, recit: `Ton premier service à ${ou}. Va vers chaque client avant qu’il ne s’impatiente.`, objectif: "Sers 3 clients sur 4", clients: 4, reussite: 3, patience: 22, intervalle: 6, phrases: CLIENTS[id], dureeMin: 18000, gain: { argent: 10000, xp: 30 } },
        { titre: "La tournée", type: "patrouille", recit: "Le patron t’envoie chez les fournisseurs et les partenaires du quartier.", objectif: "Passe chez les 3 partenaires", points: tournee, temps: 240, dureeMin: 30000, gain: { argent: 15000, xp: 40 } },
        { titre: "Le coup de feu", type: "service", lieu: M.lieu, recit: "Heure de pointe ! Tout le quartier arrive en même temps.", objectif: "Sers 5 clients sur 6", clients: 6, reussite: 5, patience: 18, intervalle: 4.5, phrases: CLIENTS[id], dureeMin: 22000, gain: { argent: 25000, xp: 60 } },
        { titre: "Le client important", type: "escorte", recit: "Un gros client veut visiter un partenaire. Accompagne-le et éloigne les vendeurs trop insistants.", objectif: "Accompagne le client", vip: { nom: "Client important", badge: "VIP" }, depart: M.lieu, arrivee: vers, menaces: 3, intervalle: 12, incidentsMax: 3, temps: 320, dureeMin: 30000, gain: { argent: 35000, xp: 80 } },
        { titre: "Le concours du quartier", type: "service", lieu: M.lieu, recit: `Le jury du concours du meilleur ${nom.toLowerCase()} de Soléra est dans la file. Pas une erreur !`, objectif: "Sers 7 clients sur 8", clients: 8, reussite: 7, patience: 15, intervalle: 3.8, phrases: CLIENTS[id], dureeMin: 26000, gain: { argent: 60000, xp: 130 } },
      ],
    };
  }
  const mat = MATIERE_NUM[id] || "algo";
  return {
    nom, emoji: M.emoji, couleur: COULEURS_METIER[k % COULEURS_METIER.length], metier: id,
    accroche: `De stagiaire à directeur·rice technique : entretiens, projets, clients et une start-up à toi.`,
    intro: `Tu sors de l’Institut Horizon avec ton diplôme. Une start-up du Plateau Mall t’appelle pour un entretien de ${nom.toLowerCase()}.`,
    rangs: ["Stagiaire", "Junior", "Confirmé·e", "Senior", "Lead", "Directeur·rice technique"],
    missions: [
      { titre: "L’entretien d’embauche", type: "cours", lieu: "galerie", recit: "Le jury technique te pose ses questions.", objectif: "Réponds juste à 3 questions sur 5", matiere: mat, questions: 5, reussite: 3, dureeMin: 20000, gain: { argent: 20000, xp: 50 } },
      { titre: "Rencontre des clients", type: "patrouille", recit: "Fais le tour des clients de la boîte en ville.", objectif: "Passe chez les 3 clients", points: ["banque", "electro", "gare"], temps: 260, dureeMin: 30000, gain: { argent: 30000, xp: 60 } },
      { titre: "Le projet critique", type: "cours", lieu: "galerie", recit: "Mise en production ce soir. Les collègues te posent les questions qui bloquent.", objectif: "Réponds juste à 4 questions sur 6", matiere: mat, questions: 6, reussite: 4, dureeMin: 25000, gain: { argent: 45000, xp: 90 } },
      { titre: "L’investisseur", type: "escorte", recit: "Un investisseur veut financer ton projet. Accompagne-le au dîner, loin des concurrents.", objectif: "Accompagne l’investisseur au dîner", vip: { nom: "Investisseur", badge: "VIP" }, depart: "galerie", arrivee: "resto-gala", menaces: 4, intervalle: 11, incidentsMax: 3, temps: 340, dureeMin: 30000, gain: { argent: 60000, xp: 110 } },
      { titre: "La conférence", type: "cours", lieu: "esatic", recit: "Tu es invité·e à parler devant les étudiants de l’Institut Horizon. Ils posent des questions difficiles.", objectif: "Réponds juste à 5 questions sur 7", matiere: [mat, "anglais"], questions: 7, reussite: 5, dureeMin: 30000, gain: { argent: 80000, xp: 140 } },
      { titre: "Ta propre start-up", type: "cours", lieu: "galerie", recit: "Levée de fonds devant le jury des investisseurs. Tout se joue maintenant.", objectif: "Réponds juste à 6 questions sur 8", matiere: [mat, "culture"], questions: 8, reussite: 6, dureeMin: 35000, gain: { argent: 120000, xp: 200 } },
    ],
  };
}
Object.entries(METIERS).forEach(([id, M], k) => { MODES[`metier-${id}`] = carriereMetier(id, M, k); });
// L16 : le chapitre 2 (3 missions de plus par carriere, lib/jeux/carrieres-plus.js)
ajouterChapitre2(MODES, { metiers: METIERS, outils: (id) => ({ lieuxAutour, phrases: CLIENTS[id], matiere: MATIERE_NUM[id] }) });

export const ORDRE_MODES = Object.keys(MODES);
export const GRANDES = ["police", "garde", "prof", "foot", "basket"];

// ---------------------------------------------------------------- la vie dans une carriere : rencontre, mariage, famille
// Chaque carriere a sa vie (comme dans un jeu de carriere) : apres quelques missions, une rencontre (rendez-vous au restaurant),
// puis le mariage, puis la famille. Les prenoms sont choisis dans ces listes (aucun texte libre : rien a moderer).
export const PRENOMS_PARTENAIRE = ["Aïcha", "Kofi", "Mariam", "Yao", "Fatou", "Ismaël", "Grâce", "Junior", "Nadia", "Serge", "Inès", "Moussa"];
export const PRENOMS_ENFANT = ["Awa", "Kouadio", "Lina", "Noah", "Salimata", "Ange", "Emma", "Adama"];
export const VIE = [
  { id: "rencontre", titre: "Une rencontre", apres: 0.34, lieu: "resto-terrasse", recit: "Un ami t’a arrangé un rendez-vous à la Terrasse des Flamboyants. Sois toi-même… et trouve les bons mots.", xp: 40 },
  { id: "mariage", titre: "Le mariage", apres: 0.67, lieu: "plage", recit: "Le grand jour. Famille et amis t’attendent sur la plage de la lagune.", xp: 80 },
  { id: "famille", titre: "La famille s’agrandit", apres: 1, recit: "Une bonne nouvelle : un bébé arrive ! Choisis son prénom.", xp: 60 },
];
// le nombre de missions reussies qu'il faut pour un evenement de vie
// (L16 : sur les missions du chapitre 1, comme avant : le chapitre 2 ne retarde pas la rencontre, le mariage ni la famille)
export const missionsPour = (mode, ev) => Math.max(1, Math.ceil((MODES[mode]?.chapitre1 || MODES[mode]?.missions.length || 1) * ev.apres));
export const RENDEZ_VOUS_MIN = 15000;          // un rendez-vous (dialogue) ne se boucle pas plus vite
export const MARIAGE_MIN = 8000;

// les titres qu'un joueur a gagnes (et peut afficher a cote de son pseudo, en ligne) : les grades atteints de chaque carriere,
// et « Marie·e » ; { cle, texte }
export function titresDe(modes) {
  const r = [];
  for (const id of ORDRE_MODES) {
    const p = modes?.[id];
    if (!p?.fait) continue;
    const M = MODES[id];
    const n = M.rangs.length;
    const max = Math.min(n - 1, Math.floor((p.fait / M.missions.length) * (n - 1) + 1e-9));
    for (let i = 1; i <= max; i++) r.push({ cle: `${id}:${i}`, texte: `${M.emoji} ${M.rangs[i]}` });
    if (p.vie?.marie) r.push({ cle: `${id}:marie`, texte: `💍 Marié·e (${M.nom})` });
  }
  return r;
}

// le rang (titre) d'apres le nombre de missions reussies
export function rangDe(mode, faites) {
  const M = MODES[mode];
  if (!M) return "";
  const n = M.rangs.length;
  const i = Math.min(n - 1, Math.floor((faites / M.missions.length) * (n - 1) + 1e-9));
  return M.rangs[i];
}

// une progression propre (ce que le serveur garde) : { fait (missions reussies d'affilee), etoiles[], reussites, echecs }
export function progresPropre(p, mode) {
  const M = MODES[mode];
  const n = M ? M.missions.length : 0;
  const ent = (x, max) => Math.max(0, Math.min(max, Math.floor(Number(x) || 0)));
  const o = p && typeof p === "object" ? p : {};
  return {
    fait: ent(o.fait, n),
    etoiles: Array.from({ length: n }, (_, i) => ent(Array.isArray(o.etoiles) ? o.etoiles[i] : 0, ETOILES_MAX)),
    reussites: ent(o.reussites, 1e6),
    echecs: ent(o.echecs, 1e6),
    vie: viePropre(o.vie),
    obj: objectifsPropres(o.obj),          // L16 : objectif du jour et de la semaine
    tuto: Boolean(o.tuto),                 // L16 : le tutoriel de 30 secondes a deja ete vu
  };
}
function viePropre(x) {
  const o = x && typeof x === "object" ? x : {};
  const idx = (v, liste) => (Number.isInteger(v) && v >= 0 && v < liste.length ? v : -1);
  const conjoint = idx(o.conjoint, PRENOMS_PARTENAIRE);
  return { conjoint, marie: conjoint >= 0 && Boolean(o.marie), enfants: (Array.isArray(o.enfants) ? o.enfants : []).map((e) => idx(e, PRENOMS_ENFANT)).filter((e) => e >= 0).slice(0, 4) };
}

// la marge autour d'un point de patrouille, et autour d'un lieu (arrivee d'une escorte, salle de cours, stade) : metres
export const RAYON_POINT = 7;
export const RAYON_LIEU = 8;
