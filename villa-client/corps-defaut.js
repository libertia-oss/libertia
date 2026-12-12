// Les silhouettes par defaut : ce que reçoit un joueur qui n'envoie qu'un selfie (ou qui n'aime pas le resultat de la photo en pied). Neuf corps
// aux morphologies variees, calibres sur les mesures de 12 photos en pied de personnes inconnues (outils/banc/photos-corps.json) : sur ces
// photos, la carrure (epaules) va de 0,95 a 1,2 fois la moyenne, la largeur des hanches de 0,86 a 1,25, la corpulence de 0,83 a 1,4. Chaque
// silhouette est quatre nombres (carrure, hanches, corpulence, rapport taille/hanches) ; humain.js en deduit poitrine, taille, cuisses, mollets, bras.
import { morphologieDepuis } from "./analyse-corps.js";

export const ARCHETYPES = [
  { id: "mince", nom: "Mince", p: { ep: 0.97, hj: 0.94, E: 0.84, whr: 1 } },
  { id: "elance", nom: "Élancé", p: { ep: 1.06, hj: 0.88, E: 0.88, whr: 0.97 } },
  { id: "moyen", nom: "Moyen", p: { ep: 1, hj: 1, E: 1, whr: 1 } },
  { id: "athletique", nom: "Athlétique", p: { ep: 1.15, hj: 1, E: 1.08, whr: 0.9 } },
  { id: "carre", nom: "Carré", p: { ep: 1.1, hj: 1.05, E: 1.16, whr: 1.04 } },
  { id: "sablier", nom: "Sablier", p: { ep: 0.96, hj: 1.18, E: 1.04, whr: 0.84 } },
  { id: "poire", nom: "Poire", p: { ep: 0.91, hj: 1.2, E: 1.1, whr: 1 } },
  { id: "costaud", nom: "Costaud", p: { ep: 1.16, hj: 1.14, E: 1.3, whr: 1.1 } },
  { id: "rond", nom: "Rond", p: { ep: 1, hj: 1.1, E: 1.36, whr: 1.16 } },
];
export const archetype = (id) => ARCHETYPES.find((a) => a.id === id) || ARCHETYPES[2];
export const silhouetteDe = (a) => morphologieDepuis(a.p);
// Quand on n'a qu'un selfie : la silhouette dont la corpulence est la plus proche de celle que le visage laisse deviner (largeur et machoire).
export function choisirDefaut(embonpoint = 1) {
  let best = ARCHETYPES[2], bd = Infinity;
  for (const a of ARCHETYPES) {
    // la corpulence devinee n'est pas fiable : on ne choisit que parmi les silhouettes « sans parti pris » (ni sablier, ni poire, ni athletique)
    if (["sablier", "poire", "athletique"].includes(a.id)) continue;
    const d = Math.abs(a.p.E - (0.88 + (embonpoint - 0.88) * 1.1));
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

// Fille ou garcon : les memes silhouettes, nuancees (epaules, taille, hanches, poitrine, bras). Sans reponse, rien ne change.
export const GENRES = {
  fille: { epaules: 0.92, poitrine: 0.98, poitrineProf: 1.1, taille: 0.9, tailleProf: 0.94, hanches: 1.07, fessesProf: 1.08, cuisses: 1.04, mollets: 0.96, bras: 0.88, avantbras: 0.86, cou: 0.88 },
  garcon: { epaules: 1.03, poitrine: 1.02, taille: 1.02, hanches: 0.97, fessesProf: 0.97, bras: 1.04, avantbras: 1.04, cou: 1.04 },
};
// La taille du personnage : 1 = 1,70 m (le corps de base) ; de 1,45 m a 1,95 m
export const TAILLE_MIN = 145, TAILLE_MAX = 195;
export const hauteurDepuisCm = (cm) => Math.min(TAILLE_MAX, Math.max(TAILLE_MIN, Number(cm) || 170)) / 170;
// la silhouette finale d'un corps : morphologie (4 nombres) x genre, plus la hauteur
export function silhouetteFinale(p, { genre = null, tailleCm = null, cou = 1, longBras = 1, longJambes = 1 } = {}) {
  const m = { ...morphologieDepuis(p), cou, longBras, longJambes };
  const g = GENRES[genre];
  if (g) for (const [k, v] of Object.entries(g)) m[k] = (m[k] ?? 1) * v;
  if (tailleCm) m.hauteur = hauteurDepuisCm(tailleCm);
  return m;
}
