// Les STANDS et HANGARS de tir des pays : biathlon (Fjordhavn), kyudo et tir a plombs (Ryuzan), hangar et ball-trap (Sierra Dorada). Tout
// public : des cibles de carton, des disques, des assiettes d'argile, des cibles rondes ; jamais de cible humaine, jamais de sang. Le MEME
// fichier sert au navigateur (dessin de la galerie de tir) et au serveur (qui tire la graine, RECALCULE chaque coup et paie).
//
// Principe : le serveur tire une graine au depart (crypto) ; la liste des cibles en decoule de facon DETERMINISTE (quand elles
// apparaissent, ou, comment elles bougent). Le navigateur envoie ses coups (instant depuis le depart, point vise dans l'ecran de tir) ;
// le serveur refuse un coup trop rapproche du precedent, hors du temps, ou sur une cible absente, puis calcule les touches lui-meme.
// L'armes du stand ne sort jamais du batiment : elle n'existe que dans la galerie, a part de l'arsenal des braquages (lib/jeux/armes.js).
// Espace de l'ecran de tir : u de -1 (gauche) a 1 (droite), v de 0 (sol) a 1 (haut) ; un rayon r est dans cette unite.
export const STANDS = {
  "stand-biathlon": { id: "stand-biathlon", nom: "Stand de biathlon", emoji: "🎯", type: "biathlon", arme: "Carabine à plombs", fond: "#E8F1F8", cibles: 20, cadenceMs: 450, prix: 1500 },
  "dojo-arc": { id: "dojo-arc", nom: "Dojo de tir à l’arc", emoji: "🏹", type: "kyudo", arme: "Arc", fond: "#F3EAD6", cibles: 12, cadenceMs: 1400, prix: 1500 },
  "stand-plombs": { id: "stand-plombs", nom: "Stand de tir à plombs", emoji: "🎯", type: "plombs", arme: "Carabine à plombs", fond: "#E9DFC6", cibles: 20, cadenceMs: 400, prix: 1500 },
  "hangar-tir": { id: "hangar-tir", nom: "Hangar de tir", emoji: "🎯", type: "hangar", arme: "Fusil de ball-trap et carabine", fond: "#D8DDE2", cibles: 20, cadenceMs: 500, prix: 1500 },
};
export const IDS_STANDS = Object.keys(STANDS);
export const MARGE_TEMPS_MS = 900;           // ecart tolere entre l'instant annonce par le navigateur et l'horloge du serveur (reseau)
export const FIN_MS = 2500;                  // la seance se ferme 2,5 s apres la derniere cible
export const DEPART_MS = 2000;               // la premiere cible apparait 2 s apres le depart
export const TIRS_EN_PLUS = 5;               // coups permis en plus du nombre de cibles

// un tirage deterministe (LCG) a partir de la graine
const alea = (graine) => { let s = graine >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };

// la cible n°i d'une seance : { ta, dur, forme, x0, y0, vx, vy, ay, r } (instants en ms depuis le depart)
export function cible(stand, graine, i) {
  const r = alea((graine ^ Math.imul(i + 1, 2654435761)) >>> 0);
  r(); r();
  const cx = (r() * 2 - 1) * 0.78;
  switch (stand.type) {
    case "biathlon": {                       // un portique de cinq cibles noires qui se rabattent : une apparait toutes les 1,9 s, a son rang
      const rang = i % 5;
      return { ta: DEPART_MS + i * 1900, dur: 2600, forme: "rabat", x0: -0.72 + rang * 0.36, y0: 0.5 + (i % 2) * 0.08, vx: 0, vy: 0, ay: 0, r: 0.075 };
    }
    case "kyudo":                            // une grande cible ronde, immobile mais « flottante » (le vent) : un seul coup chaque fois
      return { ta: DEPART_MS + i * 4200, dur: 3800, forme: "ronde", x0: cx * 0.5, y0: 0.45 + r() * 0.2, vx: (r() - 0.5) * 0.06, vy: (r() - 0.5) * 0.03, ay: 0, r: 0.2 };
    case "plombs": {                         // des disques de carton qui traversent l'ecran de gauche a droite ou de droite a gauche
      const sens = r() < 0.5 ? 1 : -1;
      return { ta: DEPART_MS + i * 2300, dur: 2400, forme: "glisse", x0: -sens * 1.1, y0: 0.28 + r() * 0.5, vx: sens * (0.9 + r() * 0.5) / 1.0, vy: 0, ay: 0, r: 0.1 };
    }
    default: {                               // le hangar : une assiette d'argile lancee en arc (et de temps en temps une cible fixe)
      const fixe = i % 5 === 4;
      if (fixe) return { ta: DEPART_MS + i * 2300, dur: 2400, forme: "carton", x0: cx, y0: 0.4 + r() * 0.3, vx: 0, vy: 0, ay: 0, r: 0.13 };
      const sens = r() < 0.5 ? 1 : -1;
      return { ta: DEPART_MS + i * 2300, dur: 2200, forme: "assiette", x0: -sens * (0.6 + r() * 0.25), y0: 0.15, vx: sens * (0.55 + r() * 0.3), vy: 1.25 + r() * 0.35, ay: -1.1, r: 0.085 };
    }
  }
}
export const toutesLesCibles = (stand, graine) => Array.from({ length: stand.cibles }, (_, i) => cible(stand, graine, i));
// la position d'une cible a l'instant t (ms depuis le depart) ; null si elle n'est pas la
export function position(c, t) {
  if (t < c.ta || t > c.ta + c.dur) return null;
  const s = (t - c.ta) / 1000;
  return { x: c.x0 + c.vx * s, y: c.y0 + c.vy * s + 0.5 * c.ay * s * s };
}
export const dureeTotale = (stand) => DEPART_MS + (stand.cibles - 1) * (stand.type === "kyudo" ? 4200 : stand.type === "biathlon" ? 1900 : 2300) + 3800 + FIN_MS;

// le resultat d'un coup : { points, cible } ; points 0 = rate. Un coup ne touche que la cible dont le centre est le plus proche. Une cible
// deja touchee ne compte plus (elle tombe, ou s'efface).
export function coup(stand, graine, deja, t, u, v) {
  if (!Number.isFinite(t) || !Number.isFinite(u) || !Number.isFinite(v) || Math.abs(u) > 1.2 || v < -0.1 || v > 1.2) return { points: 0, cible: -1 };
  let meilleur = { points: 0, cible: -1, d: Infinity };
  for (let i = 0; i < stand.cibles; i++) {
    if (deja.has(i)) continue;
    const p = position(cible(stand, graine, i), t);
    if (!p) continue;
    const c = cible(stand, graine, i);
    const d = Math.hypot(u - p.x, v - p.y);
    if (d <= c.r && d < meilleur.d) meilleur = { points: d <= c.r * 0.35 ? 10 : d <= c.r * 0.7 ? 7 : 4, cible: i, d };
  }
  return { points: meilleur.points, cible: meilleur.cible };
}
export const SCORE_MAX = (stand) => stand.cibles * 10;

// primes (argent du jeu, financees par les prix d'entree, plafonnees par jour)
export const PRIMES = { paliers: [[0.95, 7000], [0.8, 4000], [0.6, 2000]], maxParJour: 8, xp: 30 };   // part du score maximal -> prime
export const primeDe = (stand, score) => { for (const [part, prime] of PRIMES.paliers) if (score >= SCORE_MAX(stand) * part) return prime; return 0; };
export const TOP = 5;
