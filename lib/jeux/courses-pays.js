// Les COURSES de quad et de moto des pays : un anneau de points de passage, des tours chronometres, un classement par piste. Le MEME
// fichier sert au navigateur (anneaux a traverser, compte a rebours, chrono) et au serveur (qui verifie tout : ou l'on est, l'ordre des
// points, le temps minimum possible, et paie). Tous les lieux sont inventes.
//
// Une course : on paie le droit d'entree ET la location de la monture de la piste (une seule operation, `crs-partir`), compte a rebours de
// 3 secondes, puis N tours. Le serveur n'accepte un point que si le joueur est VRAIMENT a moins de RAYON_POINT m (sa position vient des
// messages de deplacement, deja bornes par deplacementPermis), dans l'ordre, et pas plus vite que la monture ne peut rouler.
// Primes (financees par les droits d'entree, jamais creees sans limite) : arrivee, podium du jour, record de la piste ; plafonnees par jour.
import * as V from "./ville.js";
import * as VV from "./villes.js";
import { MONTURES, REGLAGES } from "./chevaux.js";

// `lieu` : le lieu de la piste (un quartier de la ville ou « hippodrome » du plan) ; `forme` : « ellipse » (dans le rectangle du lieu, comme les
// bornes du theme) ou « stade » (la piste de l'hippodrome, V.PISTE_VELO)
export const PISTES = {
  "dunes-sanbara": { id: "dunes-sanbara", ville: "sanbara", role: "quad", lieu: "dunes-quad", forme: "ellipse", monture: "quad-sable", nom: "Piste des dunes", emoji: "🏜️", tours: 3, entree: 2500 },
  "neiges-fjordhavn": { id: "neiges-fjordhavn", ville: "fjordhavn", role: "quad", lieu: "quad-neiges", forme: "ellipse", monture: "quad-neige", nom: "Piste des neiges", emoji: "🛷", tours: 3, entree: 2500 },
  "canyon-sierra": { id: "canyon-sierra", ville: "sierra", role: "quad", lieu: "canyon-quad", forme: "ellipse", monture: "quad-canyon", nom: "Piste du canyon", emoji: "🏜️", tours: 3, entree: 2500 },
  "speedway-fjordhavn": { id: "speedway-fjordhavn", ville: "fjordhavn", role: "moto", lieu: "speedway-glace", forme: "ellipse", monture: "moto-glace", nom: "Speedway sur glace", emoji: "🧊", tours: 5, entree: 2500 },
  "col-ryuzan": { id: "col-ryuzan", ville: "ryuzan", role: "moto", lieu: "col-moto", forme: "lacets", monture: "moto-col", nom: "Route du col", emoji: "⛰️", tours: 3, entree: 2500 },
  "neons-mizukaze": { id: "neons-mizukaze", ville: "asie", role: "moto", lieu: "hippodrome", forme: "stade", monture: "moto-col", nom: "Circuit des néons", emoji: "🌃", tours: 3, entree: 2500 },
};
export const IDS_PISTES = Object.keys(PISTES);
export const pistesDe = (ville) => IDS_PISTES.filter((k) => PISTES[k].ville === ville);

export const POINTS = 8;                // points de passage par tour (le point 0 est la ligne de depart)
export const RAYON_POINT = 16;          // un point est « pris » a moins de 16 m (cote navigateur) ; le serveur tolere RAYON_SERVEUR
export const RAYON_SERVEUR = 26;
export const COMPTE_A_REBOURS_MS = 3500;
export const DUREE_MAX_MS = 10 * 60000;  // une course abandonnee se ferme toute seule
export const MARGE_VITESSE = 1.12;       // personne ne roule 12 % plus vite que la vitesse maximale de sa monture

// le rectangle d'un lieu de piste dans la ville (plan commun ou quartier propre)
export const rectDe = (piste) => V.lieu(piste.lieu) || VV.lieuxPropresDe(piste.ville).find((q) => q.id === piste.lieu) || null;

// la geometrie : { points: [{x, z}], longueur (un tour, m) }. Coordonnees LOCALES de la ville. Une ellipse a la meme taille que les bornes
// dessinees par le theme (nouvelles-villes.js : piste) ; « lacets » ondule le bord comme la route du col ; « stade » suit l'hippodrome.
export function geometrie(piste) {
  const r = rectDe(piste);
  if (!r) return null;
  const points = [];
  if (piste.forme === "stade") {
    for (let i = 0; i < POINTS; i++) { const p = V.pointVelo(i / POINTS); points.push({ x: p.x, z: p.z }); }
  } else {
    const cx = (r.x0 + r.x1) / 2; const cz = (r.z0 + r.z1) / 2;
    const rx = (r.x1 - r.x0) / 2 - 5; const rz = (r.z1 - r.z0) / 2 - 8;
    for (let i = 0; i < POINTS; i++) {
      const a = Math.PI + (i / POINTS) * Math.PI * 2;
      const k = piste.forme === "lacets" ? 1 + 0.18 * Math.sin(a * 3) : 1;
      points.push({ x: cx + Math.cos(a) * rx * k, z: cz + Math.sin(a) * rz });
    }
  }
  let longueur = 0;
  const segments = [];
  for (let i = 0; i < POINTS; i++) { const a = points[i]; const b = points[(i + 1) % POINTS]; const d = Math.hypot(b.x - a.x, b.z - a.z); segments.push(d); longueur += d; }
  return { points, longueur, segments };
}
// la vitesse maximale de la monture de la piste (m/s) ; sert au temps minimum possible
export const vmaxPiste = (piste) => REGLAGES[MONTURES[piste.monture].role].vmax;
// le temps minimum possible d'une course entiere (ms) : jamais plus vite que vmax sur la distance des tours (les cordes des segments)
export function tempsMinimum(piste, geo) {
  return Math.floor((piste.tours * geo.longueur) / (vmaxPiste(piste) * MARGE_VITESSE) * 1000);
}
// le temps minimum entre deux points consecutifs (ms), depuis le segment i vers i + 1
export const tempsMinSegment = (piste, geo, i) => Math.floor((Math.max(0, geo.segments[i] - 2 * RAYON_SERVEUR * 0.5)) / (vmaxPiste(piste) * MARGE_VITESSE) * 1000);

// ---------------------------------------------------------------- les primes (argent du jeu, plafonnees par jour)
export const PRIMES = {
  arrivee: 1500,                          // finir la course
  podium: [4000, 2500, 1500],             // classement DU JOUR de la piste : 1er, 2e, 3e
  record: 10000,                          // battre le record de la piste (une fois par jour et par joueur)
  xp: 40,
  maxParJour: 5,                          // au plus 5 courses primees par jour et par joueur
};
export const TOP = 5;                     // les meilleurs temps gardes par piste
export const jourDe = (maintenant) => new Date(maintenant).toISOString().slice(0, 10);
export const formatTemps = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.${String(Math.floor(ms % 1000)).padStart(3, "0")}`; };
