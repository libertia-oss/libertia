// Le GUIDE fantome : sa base de connaissances et sa facon de comprendre les questions (sans IA, gratuit et instantane).
// Tous les chiffres (prix, salaires, delais, plafonds) sont LUS dans les regles du jeu (lib/jeux/*.js) : quand une regle
// change, le guide change avec elle, aucun chiffre ecrit a la main ne se perime. Les noms de lieux viennent de ville.js.
// Le meme fichier sert au navigateur (villa-client/guide.js) et au serveur (functions/api/villa/guide.js : le contexte
// donne a l'IA, en option).
import * as Vie from "./vie.js";
import * as Eco from "./economie.js";
import * as Comp from "./competences.js";
import * as Fin from "./finance.js";
import * as EL from "./economie-libre.js";
import * as Bourse from "./bourse.js";
import * as Dette from "./dette.js";
import * as V from "./ville.js";
import * as Immo from "./immobilier.js";
import { PLANS } from "./plans/index.js";
import * as Rel from "./relations.js";
import * as Paris from "./paris.js";
import * as Evt from "./evenements.js";
import * as Groupes from "./groupes.js";
import * as Pub from "./publicite.js";
import * as Animaux from "./animaux.js";
import { CASINO } from "../../villa-serveur/ville-casino.js";

const f = Vie.francs;
const min = (ms) => Math.round(ms / 60000);
const heures = (ms) => Math.round(ms / 3600000);
const lieu = (id, defaut) => V.lieu(id)?.nom || defaut;
const pct = (x) => `${Math.round(x * 1000) / 10} %`;
const liste = (l) => l.filter(Boolean).join(", ");

// ---------------------------------------------------------------- quelques valeurs calculees
const QUARTIER = Object.entries(Comp.METIERS).filter(([, m]) => !m.competence);
const NUMERIQUE = Object.entries(Comp.METIERS).filter(([, m]) => m.competence);
const VEH = (sorte) => Object.entries(Vie.VEHICULES).filter(([, v]) => !v.cache && v.sorte === sorte);
// (le catalogue est long : on cite les 3 moins chers et le plus prestigieux, puis le nombre total)
const vehTexte = (sorte) => {
  const l = VEH(sorte).sort((a, b) => a[1].prix - b[1].prix);
  const cites = l.length > 5 ? [...l.slice(0, 3), l[l.length - 1]] : l;
  return cites.map(([, v]) => `${v.emoji} ${v.nom} ${f(v.prix)} (niveau ${v.niveau})`).join(" · ") + (l.length > 5 ? ` … ${l.length} modèles en tout` : "");
};
const prixParcelles = Object.values(Immo.PRIX_QUARTIER);
// H4d : le quartier neuf de chacune des 4 autres villes (au prix du lotissement) : leurs noms viennent des plans, jamais ecrits ici
const NOMS_QUARTIERS_NEUFS = ["oasis", "hameau", "terrasses", "mesa"].map((id) => Object.values(PLANS).flatMap((p) => p.QUARTIERS || []).find((q) => q.id === id)?.nom).filter(Boolean);
const GRADE_MAX = Eco.GRADES[Eco.GRADES.length - 1];

// ---------------------------------------------------------------- les sujets
// id, emoji, titre, mots (mots-cles et synonymes FR/EN, sans accents ; une expression peut avoir plusieurs mots),
// texte (court, lu a voix haute), suite (sujets proposes ensuite), app (l'appli du telephone a ouvrir, s'il y en a une).
export const SUJETS = [
  {
    id: "but", emoji: "🎯", titre: "Le but du jeu", general: true,
    mots: ["but", "objectif", "goal", "quoi faire", "que faire", "comment jouer", "how to play", "principe", "jeu", "sert a quoi", "commencer", "debut", "debutant", "nouveau", "aide", "help", "tutoriel"],
    texte: () => `Tu vis ta vie dans une ville 3D avec les autres joueurs : travaille, crée des entreprises, investis, achète voitures et maisons, fais-toi des amis et grimpe au classement Forbes. Tu commences avec ${f(Vie.ARGENT_DEPART)} et une voiture offerte. L’argent du jeu est fictif : il ne se retire jamais en vrai argent.`,
    suite: ["argent", "deplacement", "telephone", "objectifs"],
  },
  {
    id: "argent", emoji: "💰", titre: "Gagner de l’argent",
    mots: ["argent", "gagner", "money", "cash", "riche", "fortune", "thune", "gagner de l argent", "earn", "revenu", "revenus", "income", "pauvre", "fauche"],
    texte: () => `Toutes les façons de gagner : 1) un emploi de quartier (${f(Math.min(...QUARTIER.map(([, m]) => m.salaire)))} à ${f(Math.max(...QUARTIER.map(([, m]) => m.salaire)))} par service, chaque minute) ; 2) un métier du numérique (${f(Math.min(...NUMERIQUE.map(([, m]) => m.salaire)))} à ${f(Math.max(...NUMERIQUE.map(([, m]) => m.salaire)))} toutes les ${heures(NUMERIQUE[0][1].pause)} h) ; 3) tes entreprises (autant que tu veux, mais elles ont des charges et peuvent faire faillite) ; 4) la bourse ; 5) les courses, les sports et les jeux de table ; 6) les missions du jour et le bonus de connexion ; 7) le casino et les paris (attention, on peut perdre) ; 8) la police (solde de ${f(V.SOLDE_POLICE)}) ; 9) les loyers de tes maisons ; 10) les contrats (risque d’échec), la livraison de colis (coursier), la location de ta maison secondaire et de tes véhicules à l’agence, et le grand quiz toutes les 2 h (bouton 💼 Carrière et revenus).`,
    suite: ["emplois", "numerique", "entreprises", "bourse", "courses", "missions"],
  },
  {
    id: "emplois", emoji: "💼", titre: "Les emplois de quartier", app: "emplois",
    mots: ["emploi", "emplois", "travail", "travailler", "job", "boulot", "work", "metier", "metiers", "salaire", "salary", "embauche", "postuler", "caissier", "serveur", "cuisinier", "pompiste", "infirmier", "mecanicien", "bibliothecaire", "marchand", "demission", "demissionner", "quitter"],
    texte: () => `Appli Emplois du téléphone, puis va sur place. Postes sans diplôme : ${QUARTIER.map(([, m]) => `${m.emoji} ${m.nom} ${f(m.salaire)}`).join(", ")} (par service, une minute entre deux). L’ancienneté monte ton salaire jusqu’à +${Math.round((GRADE_MAX.coef - 1) * 100)} % (grade ${GRADE_MAX.nom}). Gains d’activité plafonnés à ${f(Eco.PLAFOND_ACTIVITE.base)} par jour au niveau 1 (+${f(Eco.PLAFOND_ACTIVITE.parNiveau)} par niveau, ${f(Eco.PLAFOND_ACTIVITE.max)} au plus). Tu peux cumuler autant de postes que tu veux, mais chacun a ses horaires et un objectif par jour (${EL.OBJECTIF_JOUR.quartier} services pour un poste de quartier, ${EL.OBJECTIF_JOUR.numerique} pour le numérique) : un jour manqué = avertissement, le 3e jour manqué = licenciement (poste fermé 24 h, ancienneté divisée par deux). Au plus ${EL.SERVICES_NUMERIQUES_JOUR} services du numérique payés par jour, tous postes confondus. Après une démission ou un licenciement, il faut attendre ${heures(Comp.DELAI_REEMBAUCHE_MS)} h avant un nouveau poste.`,
    suite: ["numerique", "impots", "besoins"],
  },
  {
    id: "numerique", emoji: "🌐", titre: "Les métiers du numérique (toutes les 5 h)", app: "emplois",
    mots: ["numerique", "digital", "developpeur", "developer", "dev", "web", "mobile", "iot", "cyber", "cybersecurite", "data", "scientist", "ingenieur", "engineer", "diplome", "qualifie", "5h", "5 h", "cinq heures", "gros salaire"],
    texte: () => `Les métiers qualifiés paient gros : ${NUMERIQUE.map(([, m]) => `${m.emoji} ${m.nom} ${f(m.salaire)}`).join(", ")}, un service toutes les ${heures(NUMERIQUE[0][1].pause)} h, depuis n’importe où (téléphone). Ce salaire est hors plafond du jour et sans impôt. Il faut la compétence : termine tous les défis de l’atelier correspondant à la villa du club.`,
    suite: ["competences", "ia", "emplois"],
  },
  {
    id: "competences", emoji: "🎓", titre: "Les compétences", app: "sims",
    mots: ["competence", "competences", "skill", "skills", "atelier", "ateliers", "defi", "defis", "apprendre", "formation", "learn", "villa", "diplome"],
    texte: () => `Finis tous les défis d’un atelier à la villa de Libertia pour gagner sa compétence, pour toujours : ${Object.values(Comp.COMPETENCES).map((c) => `${c.emoji} ${c.nom} (${c.pouvoir})`).join(" ; ")}.`,
    suite: ["numerique", "ia"],
  },
  {
    id: "ia", emoji: "🤖", titre: "Mon IA", app: "ia",
    mots: ["mon ia", "intelligence artificielle", "robot", "assistant ia", "creer ia", "ia"],
    texte: () => `Avec la compétence IA et automatisation ou Machine Learning, crée ton IA (${f(Comp.IA.prix)}) : elle part en mission (${Object.values(Comp.IA.missions).map((x) => `${x.nom} ${min(x.duree)} min, ${f(x.gain[0])} à ${f(x.gain[1])}`).join(" ; ")}) et monte jusqu’au niveau ${Comp.IA.niveauMax}. Chaque niveau ajoute +${Math.round(Eco.BONUS_IA_SALAIRE * 100)} % aux salaires du numérique.`,
    suite: ["numerique", "competences"],
  },
  {
    id: "entreprises", emoji: "🏢", titre: "Les entreprises", app: "business",
    mots: ["entreprise", "entreprises", "business", "societe", "company", "boutique", "shop", "magasin", "commerce", "creer", "lancer", "caisse", "kiosque", "galerie", "studio", "saas", "patron", "entrepreneur", "associe", "investir"],
    texte: () => `Appli Business : autant d’entreprises que tu veux, même plusieurs du même type. Attention au risque : chaque heure elle paie des charges (salaires, loyer, entretien : ${pct(EL.CHARGES.salaires + EL.CHARGES.loyer + EL.CHARGES.entretien)} de son revenu nominal, plus ${pct(EL.TAXE_ACTIVITE)} de taxe), ses ventes suivent la conjoncture (crises et booms), un sinistre peut la frapper. Si la caisse passe sous zéro c’est une dette ; au-delà de ${EL.SEUIL_FAILLITE_H} h de revenu, c’est la FAILLITE : ses biens et son compte sont saisis (ton argent personnel reste à toi). Garde de la trésorerie dans la caisse. ${Object.values(Fin.ENTREPRISES).map((e) => `${e.emoji} ${e.nom} ${f(e.capital)} (≈ ${f(Fin.revenuHoraire(Object.keys(Fin.ENTREPRISES).find((k) => Fin.ENTREPRISES[k] === e), 1))}/h)`).join(", ")}. La caisse se remplit ${Fin.CAISSE_MAX_HEURES} h au plus : encaisse-la souvent (impôt de ${pct(Eco.IMPOT_SOCIETES)}). Améliore-la jusqu’au niveau ${Fin.NIVEAU_MAX}. Les boutiques tiennent un kiosque à ${lieu("galerie", "la galerie marchande")}.`,
    suite: ["bourse", "maisons", "argent"],
  },
  {
    id: "bourse", emoji: "📈", titre: "La bourse", app: "bourse",
    mots: ["bourse", "action", "actions", "stock", "stocks", "trading", "crypto", "cicoin", "cours", "acheter actions", "investissement", "portefeuille", "krach", "or", "cacao"],
    texte: () => `Appli Bourse : ${Fin.cotes(0).length} sociétés inventées (${Fin.ACTIFS.map((a) => a.nom).join(", ")} + 3 jeunes pousses qui peuvent faire faillite). Les cours bougent toutes les ${Math.round(Fin.TICK_MS / 1000)} s ; graphique en chandeliers. Ordre au marché (frais ${pct(Bourse.FRAIS.marche)} + un petit écart) ou à cours limité (frais ${pct(Bourse.FRAIS.limite)}, il attend 24 h même si tu es parti). Dividendes toutes les 2 h pour certaines sociétés (plafond ${f(Bourse.DIVIDENDE_PLAFOND_JOUR)} nets par jour), impôt de ${pct(Eco.BOURSE.impotPlusValue)} sur la plus-value. Les actualités font bouger les cours mais peuvent être fausses. Mode école : 7 leçons (action, obligation, diversification, risque, intérêt composé, faillite, dette) avec quiz payés une fois, et un compte d’entraînement sans risque. Pas de plafond d’investissement : on peut tout perdre.`,
    suite: ["entreprises", "banque"],
  },
  {
    id: "courses", emoji: "🏁", titre: "Les courses",
    mots: ["course", "courses", "race", "natation", "nager", "piscine", "velo", "hippodrome", "circuit", "karting", "competition"],
    texte: () => `Courses payées : natation à ${lieu("piscine", "la piscine")} et vélo à ${lieu("hippodrome", "l’hippodrome")} (victoire ${f(Vie.GAINS.natation.victoire)}, podium ${f(Vie.GAINS.natation.podium)}, finir ${f(Vie.GAINS.natation.finir)}), circuit de la villa (victoire ${f(Vie.GAINS.course.victoire)}). Chaque course donne aussi de l’XP.`,
    suite: ["sports", "missions"],
  },
  {
    id: "sports", emoji: "⚽", titre: "Les sports",
    mots: ["sport", "sports", "foot", "football", "soccer", "basket", "basketball", "tennis", "volley", "volleyball", "ping", "ping-pong", "tennis de table", "boxe", "ring", "match", "ballon", "skate"],
    texte: () => `Foot, basket, tennis, volley et ping-pong se jouent sur les terrains (approche-toi : un bouton apparaît). Il y a aussi la boxe sur le ring et le skate. Une victoire rapporte de l’argent et de l’XP (${Eco.VICTOIRES_PAYEES_JOUR} victoires payées par jour), et tu peux parier avec un adversaire.`,
    suite: ["jeux", "paris", "courses"],
  },
  {
    id: "jeux", emoji: "♟️", titre: "Les jeux de table",
    mots: ["echecs", "chess", "dames", "puissance 4", "ludo", "cartes", "huit americain", "quartiers", "jeu de societe", "table", "serpent", "2048", "demineur", "arcade", "salle de jeux"],
    texte: () => `Échecs, dames, Puissance 4, Ludo, Huit américain, Quartiers : assieds-toi à une table ou utilise le bouton 🎮 Jeux pour inviter quelqu’un. Une partie gagnée : ${f(Vie.GAINS.partie.victoire)} et ${Vie.GAINS.partie.xp} XP (${Eco.VICTOIRES_PAYEES_JOUR} victoires payées par jour). Bornes d’arcade à ${lieu("jeux", "la salle de jeux")}.`,
    suite: ["paris", "sports"],
  },
  {
    id: "missions", emoji: "✅", titre: "Missions, objectifs et bonus du jour", app: "missions",
    mots: ["mission", "missions", "quete", "quest", "bonus", "connexion", "quotidien", "daily", "recompense", "serie", "chaque jour"],
    texte: () => `Chaque jour : 3 missions tirées au sort (les 3 réussies : +${f(Vie.BONUS_MISSIONS.argent)} et ${Vie.BONUS_MISSIONS.xp} XP) et un bonus de connexion de ${f(Vie.GAINS.connexion[0])} à ${f(Vie.GAINS.connexion[Vie.GAINS.connexion.length - 1])} selon ta série de jours. En plus, un fil d’objectifs (${Vie.OBJECTIFS.length} étapes) te guide, affiché en haut de l’écran.`,
    suite: ["objectifs", "niveau"],
  },
  {
    id: "objectifs", emoji: "🧭", titre: "Les objectifs (fil rouge)",
    mots: ["objectifs", "etape", "etapes", "prochaine etape", "next", "suite", "progression"],
    texte: () => `Les objectifs se font dans l’ordre : ${Vie.OBJECTIFS.slice(0, 6).map((o) => o.texte).join(" → ")}… (${Vie.OBJECTIFS.length} en tout, de ${f(Math.min(...Vie.OBJECTIFS.map((o) => o.argent)))} à ${f(Math.max(...Vie.OBJECTIFS.map((o) => o.argent)))} chacun). Touche l’objectif en haut de l’écran pour le revoir.`,
    suite: ["missions", "niveau"],
  },
  {
    id: "niveau", emoji: "⭐", titre: "Niveaux et XP",
    mots: ["niveau", "level", "xp", "experience", "monter", "level up", "debloquer", "unlock", "grade"],
    texte: () => `Tout ce que tu fais donne de l’XP. Niveau 2 : ${Vie.xpPourNiveau(2)} XP, niveau 5 : ${Vie.xpPourNiveau(5)} XP, niveau 10 : ${Vie.xpPourNiveau(10)} XP. Chaque niveau débloque des véhicules et monte ton plafond de gains du jour (+${f(Eco.PLAFOND_ACTIVITE.parNiveau)}).`,
    suite: ["vehicules", "argent"],
  },
  {
    id: "impots", emoji: "🧾", titre: "Plafond et impôts",
    mots: ["impot", "impots", "taxe", "taxes", "tax", "plafond", "limite", "cap", "maximum"],
    texte: () => `Les gains d’activité (petits boulots, courses, jeux, IA) sont plafonnés chaque jour : ${f(Eco.plafondActivite(1))} au niveau 1, ${f(Eco.PLAFOND_ACTIVITE.max)} au plus. Impôt progressif : ${Eco.IMPOT_TRANCHES.map((t) => `${pct(t.taux)} ${t.jusqua === Infinity ? "au-delà" : `jusqu’à ${f(t.jusqua)}`}`).join(", ")}. Les métiers du numérique et la solde de police sont hors plafond.`,
    suite: ["emplois", "numerique"],
  },
  {
    id: "telephone", emoji: "📱", titre: "Le téléphone",
    mots: ["telephone", "phone", "portable", "smartphone", "appli", "applis", "app", "apps", "application", "menu"],
    texte: () => `Le bouton 📱 (touche Y à la manette) ouvre ton téléphone : Amis, Mon couple, Appeler, Messages, Missions, Banque, Garage, Taxi, Groupes, Pub, Compétences, Emplois, Business, Immobilier, Store, Bourse, Forbes, Ways (argent mobile), Courrier, Mon IA, Animaux… Tout se gère de là.`,
    suite: ["banque", "garage", "relations"],
  },
  {
    id: "banque", emoji: "🏦", titre: "Banque, prêts et virements", app: "banque",
    mots: ["banque", "bank", "pret", "prets", "loan", "emprunt", "emprunter", "credit", "dette", "debt", "rembourser", "interet", "interets", "virement", "envoyer argent", "ways", "transfert", "saisie"],
    texte: () => `Appli Banque : emprunte de ${f(Dette.PRET_MIN)} jusqu’à ${pct(Dette.PART_FORTUNE)} de ta fortune (entre ${f(Dette.PLAFOND_MIN)} et ${f(Dette.PLAFOND_MAX)}). Intérêts ${pct(Dette.TAUX_JOUR)} par jour, ${pct(Dette.PRELEVEMENT)} de tes gains remboursent automatiquement, échéance ${Math.round(Dette.ECHEANCE_MS / Dette.JOUR_MS)} jours puis saisie (argent, puis véhicules repris à ${pct(Dette.VALEUR_SAISIE)}). Virements : Ways (frais ${pct(Evt.CANAUX.ways.frais)}, ${f(Evt.CANAUX.ways.max)} max) ou virement bancaire (frais ${pct(Evt.CANAUX.banque.frais)}).`,
    suite: ["vendre", "argent"],
  },
  {
    id: "vendre", emoji: "💸", titre: "Vendre ses véhicules",
    mots: ["vendre", "vente", "sell", "revendre", "liquider"],
    texte: () => `Dans l’appli Banque, tu peux vendre un véhicule à ${pct(Dette.VALEUR_SAISIE)} de son prix. Une maison se revend à la ville (${pct(Immo.REVENTE_VILLE)} de la parcelle) ou à un joueur (appli Immobilier).`,
    suite: ["banque", "maisons"],
  },
  {
    id: "vehicules", emoji: "🚗", titre: "Voitures et véhicules",
    mots: ["voiture", "voitures", "car", "cars", "vehicule", "vehicules", "acheter voiture", "concession", "supercar", "hypercar", "luxe", "collection", "rare", "ferrari", "lamborghini", "bugatti", "moto", "velo", "4x4", "sportive", "limousine", "eclair", "conduire", "drive", "permis", "rouler"],
    texte: () => `Tu as une ${Vie.VEHICULES[Vie.VEHICULE_OFFERT].nom} offerte. Les autres s’achètent à ${lieu("concession", "la concession")} : ${vehTexte("velo")} · ${vehTexte("moto")} · ${vehTexte("voiture")}. Appelle-les depuis l’appli Garage du téléphone.`,
    suite: ["garage", "bateaux", "aviation"],
  },
  {
    id: "garage", emoji: "🔧", titre: "Le garage et les réparations", app: "garage",
    mots: ["garage", "reparer", "reparer voiture", "reparer moto", "reparation", "repair", "panne", "degats", "abime", "casse", "accident", "volee", "vol de voiture", "appeler voiture", "voiture volee"],
    texte: () => `Appli Garage : appelle tes véhicules où que tu sois. Abîmé ? Entre en voiture dans ${lieu("garage", "le garage")} : la réparation coûte au moins ${f(Vie.coutReparation("velo", 0))}, selon les dégâts et le prix du véhicule. Si on te vole ta voiture, « Signaler à la police » dans le Garage : tu vois où elle est.`,
    suite: ["vehicules", "police"],
  },
  {
    id: "bateaux", emoji: "🛥️", titre: "Bateaux et mer",
    mots: ["bateau", "bateaux", "boat", "yacht", "jet-ski", "jetski", "voilier", "vedette", "mer", "marina", "port", "ile", "iles", "plage", "nager", "plongee"],
    texte: () => `À ${lieu("marina", "la marina")} : ${vehTexte("bateau")}. Les îles se rejoignent en bateau (ou en navette), on s’y baigne et on y fait la fête.`,
    suite: ["vehicules", "aviation"],
  },
  {
    id: "aviation", emoji: "🚁", titre: "Hélicoptère et jet privé",
    mots: ["avion", "avions", "plane", "jet", "jet prive", "helico", "helicoptere", "helicopter", "voler", "fly", "piloter", "aviation"],
    texte: () => `Aviation privée à ${lieu("concession", "la concession")} : ${vehTexte("air")}. Pour piloter : Espace ou Maj pour monter, X ou Ctrl pour descendre.`,
    suite: ["aeroport", "vehicules"],
  },
  {
    id: "aeroport", emoji: "🛫", titre: "L’aéroport et les voyages",
    mots: ["aeroport", "airport", "vol", "billet", "voyage", "voyager", "travel", "autre ville", "pays", "continent", "partir"],
    texte: () => "Chaque ville a son aérogare (✈️ avion, 12 s), sa gare maritime (🚢 bateau, moins cher, traversée plus longue) et son péage (🛣️ route : on arrive avec SA voiture ; Mizukaze est le carrefour). Le serveur vérifie le prix et impose 5 min entre deux voyages. Tout est sur la carte 🗺️ (touche M) et dans le GPS du téléphone. Détail : docs/VOYAGES.md.",
    suite: ["villes", "aviation"],
  },
  {
    id: "villes", emoji: "🗺️", titre: "Les villes et la carte",
    mots: ["ville", "villes", "city", "carte", "map", "lieu", "lieux", "ou est", "where", "aller", "taxi", "navette", "gare", "trouver", "quartier", "gps", "itineraire"],
    texte: () => `Ouvre la carte 🗺️ (touche M) ou l’appli Taxi pour aller partout. Lieux à connaître : ${liste(["concession", "banque", "garage", "galerie", "commissariat", "late", "marina", "lotissement"].map((id) => V.lieu(id)?.nom))}. La navette relie la villa du club et la ville.`,
    suite: ["aeroport", "maisons"],
  },
  {
    id: "maisons", emoji: "🏠", titre: "Maisons et immobilier", app: "immobilier",
    mots: ["maison", "maisons", "house", "home", "parcelle", "terrain", "construire", "build", "bloc", "blocs", "meuble", "meubles", "immobilier", "louer", "loyer", "rent", "hotel", "habiter", "acheter maison", "lotissement"],
    texte: () => `Réclame ta parcelle au ${lieu("lotissement", "lotissement")} (de ${f(Math.min(...prixParcelles))} à ${f(Math.max(...prixParcelles))} selon le quartier ; dans les autres villes, le quartier neuf coûte comme le lotissement : ${liste(NOMS_QUARTIERS_NEUFS)}) et construis bloc par bloc, puis meuble (lit, douche…). Appli Immobilier : vends-la à un joueur (${pct(Immo.VENTE_MIN)} à ${pct(Immo.VENTE_MAX)} du prix) ou loue-la (${f(Immo.LOYER_MIN)} à ${f(Immo.LOYER_MAX)} par jour). Pas encore de maison ? Les hôtels : ${Object.values(Immo.HOTELS).map((x) => `${x.nom} ${f(x.nuit)} la nuit`).join(", ")}.`,
    suite: ["besoins", "vendre"],
  },
  {
    id: "besoins", emoji: "🍛", titre: "Besoins et humeur",
    mots: ["besoin", "besoins", "faim", "manger", "eat", "food", "energie", "fatigue", "dormir", "sleep", "hygiene", "douche", "social", "loisirs", "humeur", "mood", "sante", "hopital", "chu", "boire", "ivre"],
    texte: () => `Tes besoins (${Object.values(Vie.BESOINS).map((b) => `${b.emoji} ${b.nom}`).join(", ")}) baissent avec le temps. Bien remplis, tu gagnes jusqu’à ×1,2 ; à plat, moitié moins, et sous ${Eco.ENERGIE_MIN_TRAVAIL} d’énergie tu ne peux plus travailler. Mange (${lieu("garba", "le garba")}, marché, supermarché), dors (lit, hôtel), douche-toi, vois du monde, amuse-toi.`,
    suite: ["maisons", "relations"],
  },
  {
    id: "relations", emoji: "❤️", titre: "Amis, meilleurs amis et couple", app: "amis",
    mots: ["ami", "amis", "friend", "friends", "copain", "pote", "meilleur ami", "best friend", "couple", "amour", "love", "copine", "copain", "mariage", "marier", "relation", "relations", "rupture", "partage"],
    texte: () => `Approche-toi de quelqu’un : « Interagir » puis demande en ami (${Rel.MAX_AMIS} au plus), en meilleur ami (${Rel.MAX_MEILLEURS}) ou en couple (${Rel.MAX_COUPLE}). En couple, vous choisissez ce que vous partagez : ${Rel.CATEGORIES.map((c) => c.nom).join(", ")} (argent : ${f(Rel.RETRAIT_JOUR_MAX)} par jour au plus, actif ${heures(Rel.ATTENTE_ARGENT_MS)} h après votre accord).`,
    suite: ["discuter", "telephone"],
  },
  {
    id: "discuter", emoji: "💬", titre: "Discuter et se faire des amis",
    mots: ["discuter", "chat", "parler", "talk", "message", "messages", "prive", "dm", "ecrire", "groupe", "groupes", "appel", "appeler", "call", "vocal", "geste", "danser", "saluer"],
    texte: () => `Le bouton 💬 ouvre la discussion (Général, Ici, Privé). Les gestes 😊 : saluer, danser, s’asseoir. Appli Groupes : rejoins-en jusqu’à ${Groupes.MAX_PAR_JOUEUR} ou crée le tien (${f(Groupes.PRIX_CREATION)}). Appli Appeler pour un appel vocal.`,
    suite: ["relations", "guide"],
  },
  {
    id: "prison", emoji: "⛓️", titre: "La prison et la caution",
    mots: ["prison", "jail", "cellule", "arrete", "arrestation", "busted", "caution", "bail", "sortir", "liberer", "peine", "parloir", "detenu", "enferme"],
    texte: () => `Un braqueur arrêté fait ${min(V.PEINE_BRAQUAGE_MS)} min de prison, un voleur de voiture ${min(V.PEINE_VOL_VOITURE_MS)} min. Pour sortir plus vite : fais du sport ou lis en cellule (la peine baisse), ou paie la caution sur l’écran de prison (${f(V.CAUTION_PAR_MIN)} par minute restante). Tes amis peuvent te rendre visite au parloir (${Math.round(V.PARLOIR_MS / 1000)} s, depuis ${lieu("commissariat", "le commissariat")}).`,
    suite: ["police", "argent"],
  },
  {
    id: "police", emoji: "👮", titre: "Devenir policier",
    mots: ["police", "policier", "cop", "flic", "commissariat", "arreter", "recherche", "wanted", "etoiles", "service", "solde", "braquage", "braquer", "voleur", "vol", "crime"],
    texte: () => `Postule au ${lieu("commissariat", "commissariat")} (niveau ${V.BRAQUAGE.niveauPolice} au moins). En service tu as une voiture de police, ta solde de ${f(V.SOLDE_POLICE)} toutes les ${heures(V.PAUSE_SOLDE_MS)} h (hors plafond) et une prime par arrestation (${Eco.ARRESTATIONS_PAYEES_JOUR} payées par jour). Il n’y a pas de police automatique : ce sont les joueurs policiers qui arrêtent les braqueurs et les voleurs.`,
    suite: ["prison", "emplois"],
  },
  {
    id: "casino", emoji: "🎰", titre: "Le casino",
    mots: ["casino", "late", "roulette", "machine a sous", "slot", "slots", "des", "pile ou face", "jackpot", "miser", "mise", "gamble", "jeu d argent"],
    texte: () => `${lieu("late", "Le casino")} : machines à sous, roulette, dés, pile ou face, mises de ${f(CASINO.miseMin)} à ${f(CASINO.miseMax)}. Entrée réservée à ceux qui ont au moins ${f(Evt.LATE_MIN)} sur leur compte (sauf les soirs de fête). Argent du jeu seulement : on peut gagner gros mais aussi tout perdre, joue raisonnablement.`,
    suite: ["paris", "argent"],
  },
  {
    id: "paris", emoji: "🎲", titre: "Les paris entre joueurs", app: "paris",
    mots: ["pari", "paris", "bet", "parier", "wager", "defier", "duel"],
    texte: () => `Appli Paris : défie quelqu’un sur votre prochaine partie (${Object.values(Paris.JEUX_PARIS).map((j) => j.nom).join(", ")}). Mise de ${f(Paris.MISE_MIN)} à ${f(Paris.MISE_MAX)}, bloquée par le serveur ; le gagnant prend le pot moins ${pct(Paris.COMMISSION)}. Pas de partie dans les ${min(Paris.DUREE_MS)} min ou match nul : remboursé.`,
    suite: ["jeux", "casino"],
  },
  {
    id: "tresors", emoji: "💎", titre: "Trésors et événements",
    mots: ["tresor", "tresors", "treasure", "coffre", "chasse", "cache", "secret", "evenement", "evenements", "fete", "president", "concours", "idee", "idees", "prime"],
    texte: () => `Ouvre l’œil : des trésors et des événements apparaissent en ville (annoncés dans la discussion et l’appli Fête). Les grandes fêtes ouvrent ${lieu("late", "le club")} à tous. Une bonne idée pour le jeu (appli Idées) peut rapporter jusqu’à ${f(Evt.IDEE.prime)}.`,
    suite: ["argent", "casino"],
  },
  {
    id: "animaux", emoji: "🐾", titre: "Les animaux de compagnie", app: "animaux",
    mots: ["animal", "animaux", "pet", "pets", "chien", "chiot", "dog", "chat", "chaton", "cat", "adopter", "animalerie", "veterinaire"],
    texte: () => `À ${lieu("animalerie", "l’animalerie")} : ${Object.values(Animaux.ESPECES).map((e) => `${e.emoji} ${e.nom} ${f(e.prix)}`).join(", ")} (${Animaux.MAX_ANIMAUX} au plus). Nourris-le, promène-le, apprends-lui des tours ; vétérinaire ${f(Animaux.SOIN_VETO.prix)}.`,
    suite: ["besoins", "maisons"],
  },
  {
    id: "pub", emoji: "📣", titre: "La publicité", app: "pub",
    mots: ["pub", "publicite", "annonce", "ad", "ads", "pancarte", "promouvoir", "marketing"],
    texte: () => `Appli Pub (payée en argent réel) : ${Object.entries(Pub.GENRES).map(([k, g]) => `${g.emoji} ${g.nom} dès ${Pub.prixFcfa(k, 1).toLocaleString("fr-FR")} FCFA`).join(", ")}, de 1 à ${Pub.JOURS_MAX} jours, ${Pub.PAR_JOUEUR} annonces à la fois. Pratique pour faire connaître ta boutique.`,
    suite: ["entreprises"],
  },
  {
    id: "forbes", emoji: "🏆", titre: "Le classement Forbes", app: "forbes",
    mots: ["forbes", "classement", "ranking", "leaderboard", "top", "premier", "meilleur joueur", "plus riche", "richest"],
    texte: () => "Forbes classe les joueurs par fortune : argent + entreprises + bourse + véhicules + maison, moins les dettes. Il y a aussi le classement des couples. Pour monter : diversifie (numérique, entreprises, bourse) et évite les dettes.",
    suite: ["argent", "entreprises"],
  },
  {
    id: "deplacement", emoji: "🕹️", titre: "Se déplacer (PC, mobile, manette)",
    mots: ["deplacer", "bouger", "move", "marcher", "courir", "run", "sauter", "jump", "controle", "controles", "controls", "touches", "clavier", "keyboard", "souris", "manette", "gamepad", "joystick", "camera", "zoom", "mobile", "tactile"],
    texte: () => "PC : ZQSD ou flèches pour marcher (Maj pour courir), souris pour la vue, Espace pour sauter, E pour agir. Mobile : pouce en bas à gauche (joystick), glisse ailleurs pour la vue. Manette : stick gauche marcher, stick droit vue, A sauter, X agir, B descendre, Y téléphone, Select : moi, ton guide.",
    suite: ["telephone", "vehicules"],
  },
  {
    id: "recharger", emoji: "💳", titre: "Argent réel et recharges", app: "achats",
    mots: ["argent reel", "vrai argent", "real money", "retirer", "retrait", "payer", "paiement", "acheter des f", "recharger", "recharge", "mobile money", "carte bancaire", "cash out"],
    texte: () => "L’argent du jeu (les « F ») est fictif : il ne se retire jamais en argent réel. Si la recharge est ouverte, elle se fait seulement dans l’appli Recharger. Ne donne jamais ton code ni ton mot de passe à quelqu’un.",
    suite: ["argent"],
  },
  {
    id: "guide", emoji: "👻", titre: "Qui suis-je ?", general: true,
    mots: ["qui es tu", "qui es-tu", "who are you", "fantome", "ghost", "guide", "toi", "ton nom", "bot", "masquer", "cacher", "voix", "parle", "silence"],
    texte: () => "Je suis ton guide, un fantôme qui te suit pour t’expliquer le jeu. Je ne suis pas un joueur : je ne joue pas et je ne vois pas tes comptes. Touche 👻 (touche H, ou Select à la manette) pour me cacher ou me rappeler, 🔊 pour ma voix. Pose-moi n’importe quelle question sur le jeu !",
    suite: ["but", "argent"],
  },
];

const PAR_ID = new Map(SUJETS.map((s) => [s.id, s]));
export const sujet = (id) => PAR_ID.get(id) || null;

// ---------------------------------------------------------------- comprendre une question
// minuscules, sans accents, sans ponctuation
export function normaliser(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’'`]/g, " ").replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
}
const VIDES = new Set("le la les un une des de du d l a au aux et ou en est c ce ca cet cette je j tu il elle on nous vous ils me te se mon ma mes ton ta tes son sa ses pour par sur dans avec sans que qui quoi quel quelle quels quelles comment combien pourquoi quand est-ce y peux peut puis faire fait faut il-y-a the a an is are do does how what where when why can i you to of in on for my me it".split(" "));
const mots = (t) => normaliser(t).split(" ").filter((m) => m && !VIDES.has(m));

// distance d'edition (fautes de frappe), arretee des qu'elle depasse « max »
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    let mini = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(avant[j] + 1, ligne[j - 1] + 1, avant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      ligne.push(v);
      if (v < mini) mini = v;
    }
    if (mini > max) return max + 1;
    avant = ligne;
  }
  return avant[b.length];
}
// deux mots se ressemblent-ils ? 1 : identiques ; 0,85 : meme racine (pluriel, conjugaison) ; 0,6 : une faute de frappe
function ressemble(m, cle) {
  if (m === cle) return 1;
  if (m.length >= 4 && cle.length >= 4 && (m.startsWith(cle) || cle.startsWith(m)) && Math.abs(m.length - cle.length) <= 3) return 0.85;
  if (m.length >= 4 && cle.length >= 4) {
    const tol = cle.length >= 8 ? 2 : 1;
    if (distance(m, cle, tol) <= tol) return 0.6;
  }
  return 0;
}

// les cles de chaque sujet, preparees une fois
const CLES = SUJETS.map((s) => ({ s, cles: s.mots.map((x) => { const n = normaliser(x); return { n, parts: n.split(" ").filter((p) => p && !VIDES.has(p)) }; }).filter((c) => c.parts.length) }));

// Le sujet de la question (ou null) : { sujet, score, confiance (0..1), autres: [ids] }
export function comprendre(question) {
  const q = normaliser(question);
  const ms = mots(question);
  if (!ms.length) return null;
  const scores = [];
  for (const { s, cles } of CLES) {
    let score = 0;
    let fort = false;              // au moins un mot reconnu pour de bon (pas seulement une faute de frappe proche)
    for (const c of cles) {
      if (c.parts.length > 1) {
        // une expression : toute entiere dans la question (ou presque)
        if (q.includes(c.n)) { score += 2.5 * c.parts.length; fort = true; }
        else {
          const ok = c.parts.filter((p) => ms.some((m) => ressemble(m, p) >= 0.85)).length;
          if (ok === c.parts.length) score += 1.5 * c.parts.length;
        }
      } else {
        let best = 0;
        for (const m of ms) best = Math.max(best, ressemble(m, c.parts[0]));
        score += best * 2;
        if (best >= 0.85) fort = true;
      }
    }
    if (s.general) score *= 0.7;      // les sujets generaux (« but », « guide ») cedent la place a un sujet precis
    if (score > 0) scores.push({ s, score, fort });
  }
  if (!scores.length) return null;
  scores.sort((a, b) => b.score - a.score);
  const [premier, second] = scores;
  // la confiance : assez de mots reconnus, et un sujet qui se detache des autres
  const ecart = second ? (premier.score - second.score) / premier.score : 1;
  const confiance = (premier.fort ? 1 : 0.6) * Math.min(1, premier.score / 2.4) * (0.6 + 0.4 * ecart);
  return { sujet: premier.s, score: premier.score, confiance, autres: scores.slice(1, 4).map((x) => x.s.id) };
}

// La reponse de l'algorithme : { texte, sujet, suggestions: [{ id, titre, emoji }], app, sur (assez sur de soi ?) }
export const SEUIL = 0.45;
export function repondre(question) {
  const c = comprendre(question);
  if (!c) return { texte: null, sujet: null, sur: false, suggestions: suggestions(["but", "argent", "telephone", "vehicules"]) };
  const s = c.sujet;
  return { texte: s.texte(), sujet: s.id, titre: s.titre, emoji: s.emoji, app: s.app || null, sur: c.confiance >= SEUIL, confiance: c.confiance, suggestions: suggestions([...(s.suite || []), ...c.autres].filter((id) => id !== s.id)) };
}
export const suggestions = (ids) => [...new Set(ids)].map(sujet).filter(Boolean).slice(0, 4).map((s) => ({ id: s.id, titre: s.titre, emoji: s.emoji }));

// ---------------------------------------------------------------- le parcours d'accueil (pas a pas)
export const ACCUEIL = ["but", "deplacement", "telephone", "argent", "guide"];

// ---------------------------------------------------------------- la base entiere en texte (le contexte de l'IA)
export function baseTexte() {
  return SUJETS.map((s) => `## ${s.titre}\n${s.texte()}`).join("\n\n");
}
