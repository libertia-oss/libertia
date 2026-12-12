// Les BRAQUAGES de la ville, facon GTA V : plusieurs cibles, chacune en plusieurs PHASES (entree, alarme, coffre), une equipe
// jusqu'a 3 braqueurs qui se partage un butin plus gros, et un butin qui n'est a soi qu'une fois la police semee.
// Regles PARTAGEES : le serveur decide (villa-serveur/ville-action.js), le navigateur affiche la barre de phases.
//
// Une phase : { nom, ms, texte, etoiles?, alerte? }. `texte` : la phrase affichee quand la phase COMMENCE. `alerte` : le message envoye aux
// policiers a la FIN de la phase (la police est toujours prevenue au debut : alarme silencieuse). `etoiles` : le niveau de recherche garanti a ce moment.
import * as V from "./ville.js";

export const EQUIPE_MAX = 3;
export const BONUS_EQUIPIER = 0.2;               // chaque equipier de plus augmente le butin total de 20 % (partage entre tous)
export const REJOINDRE_MS = 9000;                // on ne rejoint une equipe que pendant les premieres secondes
export const RAYON_EQUIPE = 12;                  // et en etant sur place

// ce qu'il faut : `pirate` = savoir pirater (cybersecurite / IA) ; `policiers` = au moins un policier joueur en service (la banque seulement)
export const BRAQUAGES = {
  station: {
    id: "station", lieu: "station", nom: "Station-service", emoji: "⛽", butin: 3500, pause: 6 * 60000,
    etoilesFin: 2, pirate: false, policiers: 0,
    phases: [{ nom: "Menacer le pompiste", ms: 5000, texte: "Le pompiste lève les mains…" }, { nom: "Vider la caisse", ms: 3500, texte: "La caisse est ouverte !" }],
    resume: "Rapide et peu payé : une bonne première fois.",
  },
  superette: {
    id: "superette", lieu: "supermarche", nom: "Supermarché Treich’Prix", emoji: "🛒", butin: 6500, pause: 8 * 60000,
    etoilesFin: 2, pirate: false, policiers: 0,
    phases: [
      { nom: "Faire coucher les clients", ms: 4000, texte: "« Tout le monde à terre ! »" },
      { nom: "Vider les caisses", ms: 5000, texte: "Les caissières donnent tout.", etoiles: 2, alerte: "🚨 Alarme au supermarché Treich’Prix : braqueur armé !" },
      { nom: "Le coffre du gérant", ms: 4000, texte: "Un client a appuyé sur l’alarme… dépêchez-vous !" },
    ],
    resume: "Trois temps. Un client finit toujours par appuyer sur l'alarme.",
  },
  bijouterie: {
    id: "bijouterie", lieu: "galerie", nom: "Bijouterie de la galerie marchande (vitrine des bijoux et montres)", emoji: "💎", butin: 14000, pause: 12 * 60000,
    etoilesFin: 3, pirate: false, policiers: 0,
    phases: [
      { nom: "Casser les vitrines", ms: 5000, texte: "Les vitrines éclatent !", etoiles: 2, alerte: "🚨 Alarme à la bijouterie de la galerie marchande : vitrines brisées !" },
      { nom: "Embarquer les bijoux", ms: 6000, texte: "L’alarme hurle : vite !" },
      { nom: "Fuir par l'arrière", ms: 3000, texte: "La police est en route." },
    ],
    resume: "Plus lucratif ; l'alarme sonne dès que le verre éclate.",
  },
  banque: {
    id: "banque", lieu: "banque", nom: "Mairie et banque de Soléra", emoji: "🏦", butin: 25000, pause: 30 * 60000,
    etoilesFin: 3, pirate: true, policiers: 1,
    phases: [
      { nom: "Piratage du coffre numérique", ms: 7000, texte: "Les codes défilent à l'écran…" },
      { nom: "Ouverture du caisson", ms: 5000, texte: "Le caisson blindé résiste…", etoiles: 2, alerte: "🚨 Alarme générale à la banque de Soléra !" },
      { nom: "Charger les sacs", ms: 3000, texte: "Alarme générale ! Chargez et sortez !" },
    ],
    resume: "Le grand coup. Il faut savoir pirater, et un policier doit être en service.",
  },
};
export const ORDRE_BRAQUAGES = ["station", "superette", "bijouterie", "banque"];

// (une cle venue du navigateur ne se lit jamais directement : « constructor » rendrait la fonction Object)
export const braquage = (id) => (typeof id === "string" && Object.hasOwn(BRAQUAGES, id) ? BRAQUAGES[id] : null);
// quelle cible pour ce lieu ? (le lieu « galerie » (galerie marchande) abrite la bijouterie, « supermarche » la superette...)
export const braquageDuLieu = (lieuId) => ORDRE_BRAQUAGES.map((k) => BRAQUAGES[k]).find((b) => b.lieu === lieuId) || null;
export const dureeTotale = (b) => b.phases.reduce((s, p) => s + p.ms, 0);

// la phase en cours apres `ecoule` ms : { index, nom, reste (ms de la phase) } ou { fini: true }
export function phaseA(b, ecoule) {
  let t = 0;
  for (let i = 0; i < b.phases.length; i++) {
    t += b.phases[i].ms;
    if (ecoule < t) return { index: i, phase: b.phases[i], reste: t - ecoule, fini: false };
  }
  return { index: b.phases.length, phase: null, reste: 0, fini: true };
}
// les phases terminees entre deux instants (le serveur declenche les alarmes une seule fois)
export function phasesFinies(b, avant, apres) {
  const L = [];
  let t = 0;
  for (let i = 0; i < b.phases.length; i++) {
    t += b.phases[i].ms;
    if (t > avant && t <= apres) L.push({ index: i, phase: b.phases[i] });
  }
  return L;
}

// le butin total d'une equipe de n braqueurs, et la part de chacun (arrondie aux 50 F)
export const butinEquipe = (b, n, multiplicateur = 1) => Math.round(b.butin * (1 + BONUS_EQUIPIER * (Math.max(1, Math.min(EQUIPE_MAX, n)) - 1)) * multiplicateur);
export const partDe = (total, n) => Math.round(total / Math.max(1, n) / 50) * 50;

// le lieu est-il sur le plan ? (pour la verification des donnees)
export const lieuxValides = () => ORDRE_BRAQUAGES.every((k) => V.lieu(BRAQUAGES[k].lieu));

// ---------------------------------------------------------------- le braquage par la MENACE (on vise le caissier, il vide la caisse)
// Le caissier est un personnage FIXE du decor (pas un bot : il ne marche pas, n'a pas de nom de joueur). Le SERVEUR decide de tout :
// il croit la position et le cap annonces par le navigateur seulement s'ils sont plausibles, mesure lui-meme combien de temps on tient
// le caissier en joue et fait monter la jauge ; le navigateur ne dit jamais un montant.
export const MENACE = {
  PORTEE: 6,             // on doit etre a moins de 6 m du caissier
  TENUE_MS: 1000,        // il faut le tenir en joue 1 s avant que le braquage commence (et que la police soit prevenue)
  ANGLE: 0.38,           // ecart permis entre le cap de la visee et la direction du caissier (rad, environ 22 degres)
  TOLERANCE_M: 1.2,      // latence : la position du serveur retarde un peu sur celle du navigateur
  PERIME_MS: 1200,       // sans nouvelle de la visee depuis 1,2 s : on a baisse l'arme
  DESCENTE: 0.6,         // la jauge redescend a 60 % de la vitesse a laquelle elle monte
  SAC_MS: 30000,         // le sac reste 30 s sur le comptoir
  SAC_RAYON: 2.4,        // pour le ramasser : a moins de 2,4 m du sac
};
// le comptoir (donc le caissier) de chaque cible, en coordonnees LOCALES de la ville : L = le lieu du plan (x0, x1, z0, z1, entree).
// Ce sont les points de braquage deja poses dans le decor (ville.js) : la banque au centre du hall, les autres pres de l'entree.
export function comptoirDe(b, L) {
  if (!b || !L) return null;
  if (b.id === "banque") return { x: (L.x0 + L.x1) / 2, z: L.z1 - 4.8 };
  const E = L.entree;
  return E ? { x: E.x + 3.5, z: E.z - 3 } : { x: (L.x0 + L.x1) / 2, z: (L.z0 + L.z1) / 2 };
}
// le sac d'argent : pose a un metre du caissier, sur le comptoir
export const sacDe = (c) => (c ? { x: c.x + 1, z: c.z } : null);
// la jauge « Il vide la caisse » (ms) : elle monte tant qu'on tient le caissier en joue, s'arrete puis redescend sinon
export const jaugeApres = (jauge, dt, tient, total) => (tient ? Math.min(total, jauge + dt) : Math.max(0, jauge - dt * MENACE.DESCENTE));
// la direction (cap, comme moi.r : x = sin, z = cos) du joueur vers un point, et l'ecart d'angle entre deux caps
export const capVers = (de, vers) => Math.atan2(vers.x - de.x, vers.z - de.z);
export const ecartCap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// le joueur tient-il bien ce caissier en joue ? joueur et comptoir : { x, z } dans le MEME repere ; cap : la direction de sa visee
export function tientEnJoue(joueur, comptoir, cap) {
  if (!joueur || !comptoir || !Number.isFinite(joueur.x) || !Number.isFinite(joueur.z) || !Number.isFinite(cap)) return false;
  const d = Math.hypot(comptoir.x - joueur.x, comptoir.z - joueur.z);
  if (d > MENACE.PORTEE + MENACE.TOLERANCE_M) return false;
  return d < 0.6 || ecartCap(cap, capVers(joueur, comptoir)) <= MENACE.ANGLE;
}
