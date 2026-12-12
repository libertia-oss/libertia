// Le circuit de Libertia, au-dela du portail sud de la villa : un anneau (deux lignes droites, deux virages)
// pour les courses de voitures et de motos. Le meme fichier sert au navigateur (dessin, tours) et au serveur
// (limites du terrain, vraisemblance des tours).
//
// Ligne de depart au milieu de la ligne droite du bas (z = 74), on roule vers +x (vers l'est),
// puis le virage est, la ligne droite du haut vers l'ouest, le virage ouest.

export const ZONE = { x0: -47, x1: 47, z0: 64, z1: 120 };        // le terrain du circuit (herbe, tribunes)
export const DROITE = 24;                                       // demi-longueur des lignes droites
export const RAYON = 18;                                        // rayon des virages (axe de la piste)
export const Z_BAS = 74;
export const Z_HAUT = Z_BAS + 2 * RAYON;                        // 110
export const Z_CENTRE = Z_BAS + RAYON;                          // 92
export const LARGEUR = 10;                                      // largeur de la piste (asphalte)
export const TOURS = 3;
export const TOUR_MIN_MS = 7000;                                // un tour plus rapide est impossible
export const LONGUEUR = 4 * DROITE + 2 * Math.PI * RAYON;       // ~209 m
export const DEPART = { x: 0, z: Z_BAS };
// le portail : cote villa (dans le parc, devant le mur sud) et cote circuit (derriere la ligne de depart)
export const PORTAIL_VILLA = { x: 0.5, z: 60.6 };
export const PORTAIL_CIRCUIT = { x: -12, z: 67.5 };
export const STAND = { x: -4, z: 67.5 };                        // la ou l'on choisit sa voiture ou sa moto

export const dansZone = (x, z, marge = 0) => x > ZONE.x0 - marge && x < ZONE.x1 + marge && z > ZONE.z0 - marge && z < ZONE.z1 + marge;

// Le point de l'axe de la piste le plus proche : { s (0..1, depuis la ligne de depart), ecart (m), cap (rad) }.
// cap : la direction de la course a cet endroit (convention three.js : avancer = (sin cap, cos cap)).
export function surPiste(x, z) {
  let s;
  let ecart;
  let cap;
  if (Math.abs(x) <= DROITE) {
    const bas = Math.abs(z - Z_BAS) <= Math.abs(z - Z_HAUT);
    if (bas) {
      ecart = Math.abs(z - Z_BAS);
      s = x >= 0 ? x : LONGUEUR + x;                            // de -24 a 0 : la fin du tour
      cap = Math.PI / 2;
    } else {
      ecart = Math.abs(z - Z_HAUT);
      s = DROITE + Math.PI * RAYON + (DROITE - x);
      cap = -Math.PI / 2;
    }
  } else {
    const est = x > 0;
    const cx = est ? DROITE : -DROITE;
    const a = Math.atan2(z - Z_CENTRE, x - cx);                // angle autour du centre du virage
    ecart = Math.abs(Math.hypot(x - cx, z - Z_CENTRE) - RAYON);
    if (est) {
      // de -pi/2 (bas) a +pi/2 (haut), en passant par 0 (le plus a l'est)
      const u = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, a));
      s = DROITE + (u + Math.PI / 2) * RAYON;
      cap = Math.atan2(-Math.sin(u), Math.cos(u));            // tangente dans le sens de la course
    } else {
      // de +pi/2 (haut) a 3pi/2 (bas), en passant par pi (le plus a l'ouest)
      let u = a < 0 ? a + 2 * Math.PI : a;
      u = Math.max(Math.PI / 2, Math.min(1.5 * Math.PI, u));
      s = 3 * DROITE + Math.PI * RAYON + (u - Math.PI / 2) * RAYON;
      cap = Math.atan2(-Math.sin(u), Math.cos(u));
    }
  }
  return { s: (((s / LONGUEUR) % 1) + 1) % 1, ecart, cap };
}

// Un point de l'axe (pour dessiner la piste) : s de 0 a 1.
export function pointAxe(s) {
  let d = (((s % 1) + 1) % 1) * LONGUEUR;
  if (d < DROITE) return { x: d, z: Z_BAS };
  d -= DROITE;
  if (d < Math.PI * RAYON) { const u = -Math.PI / 2 + d / RAYON; return { x: DROITE + Math.cos(u) * RAYON, z: Z_CENTRE + Math.sin(u) * RAYON }; }
  d -= Math.PI * RAYON;
  if (d < 2 * DROITE) return { x: DROITE - d, z: Z_HAUT };
  d -= 2 * DROITE;
  if (d < Math.PI * RAYON) { const u = Math.PI / 2 + d / RAYON; return { x: -DROITE + Math.cos(u) * RAYON, z: Z_CENTRE + Math.sin(u) * RAYON }; }
  d -= Math.PI * RAYON;
  return { x: -DROITE + d, z: Z_BAS };
}

// La grille de depart : deux files, derriere la ligne, face a l'est.
export function placeGrille(i) {
  const rang = Math.floor(i / 2);
  return { x: -5 - rang * 6, z: Z_BAS + (i % 2 ? 2.4 : -2.4), rot: Math.PI / 2 };
}

// Les vehicules : vitesse de pointe, accelerations, adherence (la moto va plus vite en ligne droite mais tient
// moins en virage), et ce qu'on perd dans l'herbe.
export const VEHICULES = {
  voiture: { nom: "Voiture", vmax: 27, accel: 9, frein: 16, virage: 1.9, adherence: 1, herbe: 11 },
  moto: { nom: "Moto", vmax: 30, accel: 11, frein: 13, virage: 2.2, adherence: 0.8, herbe: 9 },
};
