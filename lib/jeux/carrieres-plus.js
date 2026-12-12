// L16 : le contenu en plus des modes carriere (lib/jeux/carrieres.js) : missions de chapitre 2, objectif du jour et de la
// semaine, evenement aleatoire, tutoriel, fin de partie, classement. Partage navigateur + serveur : le serveur applique
// (villa-serveur/ville-carrieres.js), le navigateur affiche (villa-client/carrieres.js). Rien ici ne vient du navigateur.
// Regle d'argent : tout passe par gagner(..., { activite: true }) : plafond du jour et impot de la ville restent en vigueur.

// la duree que met un joueur a faire une mission (secondes), ESTIMEE d'apres le catalogue : jamais mesuree en jeu.
// patrouille / escorte : ~55 % du temps limite (on court) ; poursuite : ~60 % ; reste : duree minimale + 25 s de trajet et de lecture.
export function dureeEstimee(mi) {
  if (mi.type === "patrouille" || mi.type === "escorte") return Math.round(mi.temps * 0.55);
  if (mi.type === "poursuite") return Math.round(mi.temps * 0.6) + 20;
  return Math.round(mi.dureeMin / 1000) + 25;
}
// gain par heure (F) si on enchaine toute une carriere pour la premiere fois (primes uniques : voir XP_REJOUER)
export function gainParHeure(missions) {
  const s = missions.reduce((t, mi) => t + dureeEstimee(mi), 0);
  const argent = missions.reduce((t, mi) => t + mi.gain.argent, 0);
  return s ? Math.round((argent / s) * 3600) : 0;
}

// ---------------------------------------------------------------- 1. les missions du chapitre 2 (au moins 3 par carriere)
// Elles s'ajoutent APRES les missions d'origine : la progression deja gardee (« fait ») reste juste, on ne saute rien.
// Memes types, memes champs : le client sait deja les jouer, le serveur ne voit que carriere-debut puis carriere-fin.
// Prix : jamais plus que la derniere prime de la meilleure carriere (PRIME_MAX), et le gain par heure estime de la carriere
// ne monte pas (le banc essai_l16_carrieres le verifie, carriere par carriere).
export const PRIME_MAX = 120000;
export const CHAPITRE_2 = "Chapitre 2";

const PLUS_GRANDES = {
  police: [
    { titre: "Contrôle des quais", type: "patrouille", recit: "Un trafic de marchandises est signalé entre la station, la galerie et la marina. Contrôle chaque point.", objectif: "Passe par les 4 points de contrôle", points: ["station", "galerie", "marina", "gare-maritime"], temps: 330, dureeMin: 40000, gain: { argent: 45000, xp: 100 } },
    { titre: "Le braqueur de la galerie", type: "poursuite", recit: "Un braqueur sort de la galerie marchande avec la caisse. Il connaît chaque ruelle du Plateau.", objectif: "Rattrape le braqueur", depart: "galerie", vitesse: 6.0, avance: 20, temps: 105, dureeMin: 8000, gain: { argent: 60000, xp: 130 } },
    { titre: "Le juge d’instruction", type: "escorte", recit: "Un juge menacé doit rejoindre la maison d’arrêt pour un interrogatoire. Ses ennemis le guettent.", objectif: "Protège le juge jusqu’à la maison d’arrêt", vip: { nom: "Juge Koné", badge: "Juge" }, depart: "culture", arrivee: "prison", menaces: 6, intervalle: 9, incidentsMax: 3, temps: 340, dureeMin: 35000, gain: { argent: 85000, xp: 170 } },
  ],
  garde: [
    { titre: "Repérage du yacht", type: "patrouille", recit: "Une star du rap arrive en yacht. Vérifie le quai, le port et la fête avant son arrivée.", objectif: "Inspecte les 4 lieux du parcours", points: ["marina", "port", "plage", "late"], temps: 330, dureeMin: 40000, gain: { argent: 40000, xp: 90 } },
    { titre: "La star du rap", type: "escorte", recit: "Des fans en folie entourent la star dès sa sortie de la fête. Frayez-vous un chemin jusqu’à la marina.", objectif: "Escorte la star jusqu’à la marina", vip: { nom: "DJ Soleil", badge: "Star" }, depart: "late", arrivee: "marina", menaces: 7, intervalle: 8, incidentsMax: 3, temps: 340, dureeMin: 35000, gain: { argent: 60000, xp: 130 } },
    { titre: "Le sommet des chercheurs", type: "escorte", recit: "Sommet scientifique à la gare lagunaire : la plus grosse mission de ta carrière. Aucun incident ne sera toléré.", objectif: "Escorte les chercheurs jusqu’au Palais de la culture", vip: { nom: "Les chercheurs", badge: "Sommet" }, depart: "gare-lagunaire", arrivee: "culture", menaces: 9, intervalle: 7, incidentsMax: 2, temps: 400, dureeMin: 40000, gain: { argent: 100000, xp: 190 } },
  ],
  prof: [
    { titre: "Cours d’électronique", type: "cours", lieu: "esatic", recit: "Travaux pratiques de signal : les élèves veulent comprendre ce que fait un oscilloscope.", objectif: "Réponds juste à 5 questions sur 7", matiere: "signal", questions: 7, reussite: 5, dureeMin: 30000, gain: { argent: 40000, xp: 100 } },
    { titre: "Stage en entreprise", type: "patrouille", recit: "Tes élèves sont en stage. Rends visite à leurs maîtres de stage pour valider les évaluations.", objectif: "Visite les 3 entreprises", points: ["electro", "banque", "galerie"], temps: 280, dureeMin: 35000, gain: { argent: 40000, xp: 100 } },
    { titre: "Le jury de thèse", type: "cours", lieu: "esatic", recit: "Tu présides le jury d’une soutenance de thèse : algorithmes et automatique, sans filet.", objectif: "Réponds juste à 7 questions sur 9", matiere: ["algo", "auto"], questions: 9, reussite: 7, dureeMin: 40000, gain: { argent: 85000, xp: 170 } },
  ],
  foot: [
    { titre: "Séance de penaltys", type: "entrainement", sport: "foot", lieu: "stade", recit: "Le sélectionneur veut ses tireurs de penalty : sept tirs, il en faut cinq.", objectif: "Marque 5 penaltys sur 7", tirs: 7, reussite: 5, difficulte: 0.55, dureeMin: 20000, gain: { argent: 50000, xp: 110 } },
    { titre: "Demi-finale de la Ligue", type: "match", sport: "foot", lieu: "stade", recit: "Demi-finale de la Ligue des champions contre les Rois du Nord, devant 60 000 personnes.", objectif: "Gagne la demi-finale", adversaire: "Rois du Nord", moments: 6, difficulte: 0.66, niveauAdverse: 0.85, dureeMin: 35000, gain: { argent: 75000, xp: 150 } },
    { titre: "La finale de légende", type: "match", sport: "foot", lieu: "stade", recit: "La finale du siècle : l’Étoile de Soléra contre le champion du monde. Tout se joue aux tirs.", objectif: "Gagne la finale de légende", adversaire: "Champions du Monde FC", moments: 7, difficulte: 0.7, niveauAdverse: 0.9, dureeMin: 40000, gain: { argent: 110000, xp: 200 } },
  ],
  basket: [
    { titre: "Le concours de dunks", type: "entrainement", sport: "basket", lieu: "palais-sports", recit: "Le concours de smashs du week-end des étoiles : tu as huit tentatives, il faut en réussir six.", objectif: "Réussis 6 tirs sur 8", tirs: 8, reussite: 6, difficulte: 0.55, dureeMin: 22000, gain: { argent: 50000, xp: 110 } },
    { titre: "La finale de conférence", type: "match", sport: "basket", lieu: "palais-sports", recit: "Finale de conférence contre les Requins de la Côte. Le public est déchaîné.", objectif: "Gagne la finale de conférence", adversaire: "Requins de la Côte", moments: 7, difficulte: 0.66, niveauAdverse: 0.84, dureeMin: 38000, gain: { argent: 75000, xp: 150 } },
    { titre: "Le match de la légende", type: "match", sport: "basket", lieu: "palais-sports", recit: "Dernier match de ta carrière, face à l’équipe des légendes. Le public te réclame un dernier tir.", objectif: "Gagne le match des légendes", adversaire: "Légendes de Libertia", moments: 7, difficulte: 0.7, niveauAdverse: 0.9, dureeMin: 40000, gain: { argent: 110000, xp: 200 } },
  ],
};

// les metiers de la ville : les memes trois missions pour tous, mais sur les lieux AUTOUR du lieu de travail de chacun
// (« outils » : { lieuxAutour, phrases, matiere } fournis par carrieres.js, qui connait la ville)
// (un metier ajoute apres L16, comme l'architecte ou le concessionnaire, a sa propre carriere : sans phrases de clients ni matiere
// connues ici, on n'y touche pas : liste vide)
export function plusMetier(id, M, outils) {
  if (M.lieu ? !outils.phrases : !outils.matiere) return [];
  if (M.lieu) {
    const ou = M.ou;
    const tournee = outils.lieuxAutour(M.lieu, 4, 60, 260);
    return [
      { titre: "L’inventaire de nuit", type: "patrouille", recit: `Fin de mois : le patron veut un inventaire de tous les partenaires de ${ou}, avant la fermeture.`, objectif: "Passe chez les 4 partenaires", points: tournee, temps: 300, dureeMin: 35000, gain: { argent: 25000, xp: 70 } },
      { titre: "Le client difficile", type: "service", lieu: M.lieu, recit: "Un client exigeant arrive avec toute sa famille. Chaque erreur se paie cher.", objectif: "Sers 7 clients sur 9", clients: 9, reussite: 7, patience: 14, intervalle: 3.4, phrases: outils.phrases, dureeMin: 28000, gain: { argent: 35000, xp: 100 } },
      { titre: "Le grand rush", type: "service", lieu: M.lieu, recit: "Jour de fête dans tout Soléra : la file n’en finit plus. Tiens bon jusqu’à la fermeture !", objectif: "Sers 9 clients sur 11", clients: 11, reussite: 9, patience: 12, intervalle: 3, phrases: outils.phrases, dureeMin: 32000, gain: { argent: 50000, xp: 140 } },
    ];
  }
  const mat = outils.matiere;
  return [
    { titre: "Le salon de la tech", type: "patrouille", recit: "Ton stand est au salon de la tech : fais le tour des partenaires et des clients de la ville.", objectif: "Passe chez les 4 partenaires", points: ["culture", "jeux", "plage", "electro"], temps: 300, dureeMin: 35000, gain: { argent: 60000, xp: 120 } },
    { titre: "Le débogage de nuit", type: "cours", lieu: "galerie", recit: "Un bug bloque la production à minuit. L’équipe t’interroge pour trouver la cause.", objectif: "Réponds juste à 5 questions sur 7", matiere: mat, questions: 7, reussite: 5, dureeMin: 30000, gain: { argent: 70000, xp: 150 } },
    { titre: "Le contrat international", type: "cours", lieu: "esatic", recit: "Un client étranger signe un contrat de plusieurs années : entretien technique en anglais.", objectif: "Réponds juste à 6 questions sur 8", matiere: [mat, "anglais"], questions: 8, reussite: 6, dureeMin: 35000, gain: { argent: 110000, xp: 200 } },
  ];
}

// carrieres.js appelle ceci une fois : ajoute le chapitre 2 a chaque carriere (et un grade de plus : « Légende de Soléra »)
export function ajouterChapitre2(MODES, outilsMetier) {
  for (const [id, M] of Object.entries(MODES)) {
    const plus = PLUS_GRANDES[id] || (M.metier ? plusMetier(M.metier, outilsMetier.metiers[M.metier], outilsMetier.outils(M.metier)) : []);
    if (!plus.length) continue;
    M.chapitre1 = M.missions.length;
    M.missions.push(...plus);
    M.rangs.push("Légende de Soléra");
  }
}

// ---------------------------------------------------------------- 2. l'objectif du jour et de la semaine (par carriere)
// Compte les missions REUSSIES de la carriere (nouvelles ou rejouees, apres la duree minimale du serveur). Une recompense par
// objectif, une fois ; payee comme toute prime de carriere (activite : plafond du jour et impot). Et pour qu'on ne tourne pas
// sur 19 carrieres : au plus JOUR_MAX_CARRIERES objectifs du jour et SEMAINE_MAX_CARRIERES objectifs de la semaine payes.
export const OBJECTIF_JOUR = { missions: 3, argent: 5000, xp: 60 };
export const OBJECTIF_SEMAINE = { missions: 12, jours: 3, argent: 25000, xp: 250 };
export const JOUR_MAX_CARRIERES = 3;
export const SEMAINE_MAX_CARRIERES = 3;
export const objectifsPropres = (o) => {
  const x = o && typeof o === "object" ? o : {};
  const ent = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  const txt = (v) => (typeof v === "string" ? v.slice(0, 10) : "");
  return {
    jour: txt(x.jour), n: ent(x.n, 1000), pris: Boolean(x.pris),
    semaine: txt(x.semaine), ns: ent(x.ns, 100000), jours: ent(x.jours, 7), dernierJour: txt(x.dernierJour), prisS: Boolean(x.prisS),
  };
};
// compte une mission reussie ; rend { jour: bool (objectif du jour atteint a l'instant), semaine: bool }
export function compterObjectifs(o, jourCourant, semaineCourante) {
  if (o.jour !== jourCourant) { o.jour = jourCourant; o.n = 0; o.pris = false; }
  if (o.semaine !== semaineCourante) { o.semaine = semaineCourante; o.ns = 0; o.jours = 0; o.dernierJour = ""; o.prisS = false; }
  o.n++;
  o.ns++;
  if (o.dernierJour !== jourCourant) { o.dernierJour = jourCourant; o.jours++; }
  return {
    jour: !o.pris && o.n >= OBJECTIF_JOUR.missions,
    semaine: !o.prisS && o.ns >= OBJECTIF_SEMAINE.missions && o.jours >= OBJECTIF_SEMAINE.jours,
  };
}
// ce que le joueur voit (remis a zero tout seul si le jour ou la semaine a change)
export function vueObjectifs(o, jourCourant, semaineCourante) {
  const j = o.jour === jourCourant ? o : { n: 0, pris: false };
  const s = o.semaine === semaineCourante ? o : { ns: 0, jours: 0, prisS: false };
  return { jour: { n: Math.min(j.n, OBJECTIF_JOUR.missions), but: OBJECTIF_JOUR.missions, pris: Boolean(j.pris), argent: OBJECTIF_JOUR.argent, xp: OBJECTIF_JOUR.xp },
    semaine: { n: Math.min(s.ns, OBJECTIF_SEMAINE.missions), but: OBJECTIF_SEMAINE.missions, jours: Math.min(s.jours, OBJECTIF_SEMAINE.jours), joursBut: OBJECTIF_SEMAINE.jours, pris: Boolean(s.prisS), argent: OBJECTIF_SEMAINE.argent, xp: OBJECTIF_SEMAINE.xp } };
}

// ---------------------------------------------------------------- 3. l'evenement aleatoire (de temps en temps, au debut d'une mission)
// Que de bonnes nouvelles, et seulement de l'XP : aucun evenement ne change la prime en argent (l'equilibre ne bouge pas).
export const CHANCE_EVENEMENT = 0.2;
export const EVENEMENTS = [
  { id: "journaliste", emoji: "📰", titre: "Un journaliste te suit", texte: "Un reportage sur ta carrière : fais bonne figure, ton XP est multipliée par 1,5 sur cette mission.", xp: 1.5 },
  { id: "mentor", emoji: "🎓", titre: "Ton mentor passe te voir", texte: "Ton mentor t’observe et te donne des conseils : XP doublée sur cette mission.", xp: 2 },
  { id: "jour-de-chance", emoji: "🍀", titre: "Jour de chance", texte: "Tout te réussit aujourd’hui : XP augmentée de 25 % sur cette mission.", xp: 1.25 },
];
export const evenementDe = (id) => EVENEMENTS.find((e) => e.id === id) || null;
// tire un evenement (ou rien) ; « hasard » : un nombre dans [0, 1[ (Math.random cote serveur, une valeur fixe dans les bancs)
export function tirerEvenement(hasard) {
  if (hasard >= CHANCE_EVENEMENT) return null;
  return EVENEMENTS[Math.min(EVENEMENTS.length - 1, Math.floor((hasard / CHANCE_EVENEMENT) * EVENEMENTS.length))].id;
}
export const XP_EVENEMENT_MAX = 400;       // une mission ne donne jamais plus de XP que ca, evenement compris

// ---------------------------------------------------------------- 4. le tutoriel de 30 secondes (la premiere fois dans une carriere)
export const TUTORIEL = [
  { emoji: "🎬", titre: "Ta carrière en 30 secondes", texte: "Tu joues des missions les unes après les autres. Chaque mission réussie verse sa prime (une seule fois) et te fait monter vers le grade suivant." },
  { emoji: "🧭", titre: "Comment jouer une mission", texte: "Lis le briefing, appuie sur « C’est parti ! » et suis la flèche et la colonne de couleur. Échap abandonne : ce n’est qu’un échec, rejoue quand tu veux." },
  { emoji: "🎯", titre: "Les objectifs", texte: `Chaque jour : ${OBJECTIF_JOUR.missions} missions réussies = ${OBJECTIF_JOUR.argent.toLocaleString("fr-FR")} F. Chaque semaine : ${OBJECTIF_SEMAINE.missions} missions sur ${OBJECTIF_SEMAINE.jours} jours = ${OBJECTIF_SEMAINE.argent.toLocaleString("fr-FR")} F. Le classement de la semaine compte tes étoiles.` },
];

// ---------------------------------------------------------------- 5. la progression : prochain grade, fin de partie
// le numero (1..) de la mission qui donne le grade suivant, et son nom ; null au sommet
export function prochainGrade(M, fait) {
  const n = M.missions.length;
  const g = M.rangs.length;
  const actuel = Math.min(g - 1, Math.floor((fait / n) * (g - 1) + 1e-9));
  if (actuel >= g - 1) return null;
  const k = Math.ceil(((actuel + 1) / (g - 1)) * n - 1e-9);          // missions reussies qu'il faut pour le grade suivant
  return { nom: M.rangs[actuel + 1], apres: k, restant: Math.max(0, k - fait) };
}
// le bilan d'une carriere terminee : ce qu'elle a rapporte, les etoiles, la suite a proposer
export function bilanFin(mode, MODES, p) {
  const M = MODES[mode];
  const argent = M.missions.reduce((t, mi) => t + mi.gain.argent, 0);
  const xp = M.missions.reduce((t, mi) => t + mi.gain.xp, 0);
  const etoiles = p.etoiles.reduce((t, e) => t + e, 0);
  return { argent, xp, etoiles, etoilesMax: M.missions.length * 3, rang: M.rangs.at(-1), suite: carriereSuivante(mode, MODES, p) };
}
// la prochaine carriere a proposer apres une fin : la premiere non terminee dans l'ordre du catalogue (la meme famille d'abord)
export function carriereSuivante(mode, MODES, modes) {
  const ids = Object.keys(MODES).filter((id) => id !== mode);
  const fini = (id) => (modes?.[id]?.fait || 0) >= MODES[id].missions.length;
  const grande = (id) => !id.startsWith("metier-");
  const meme = ids.filter((id) => grande(id) === grande(mode));
  return [...meme, ...ids].find((id) => !fini(id)) || null;
}

// ---------------------------------------------------------------- 6. le classement de la semaine, par carriere
// Des points, pas d'argent (le classement ne cree aucun gain) : une mission reussie vaut 10 points + 5 par etoile, rejouee elle vaut
// 2 points + 1 par etoile. Le serveur garde la semaine et le podium de la precedente.
export const POINTS_MISSION = { base: 10, parEtoile: 5, rejouee: 2, parEtoileRejouee: 1 };
export const pointsMission = (etoiles, nouvelle) => (nouvelle ? POINTS_MISSION.base + POINTS_MISSION.parEtoile * etoiles : POINTS_MISSION.rejouee + POINTS_MISSION.parEtoileRejouee * etoiles);
export const CLASSEMENT_TAILLE = 10;
