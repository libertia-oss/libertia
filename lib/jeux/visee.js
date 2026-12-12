// La VISEE facon jeu de tir (regles PARTAGEES, fonctions pures : le navigateur les utilise pour la camera et le viseur, le serveur
// pour croire ou non ce que le navigateur annonce). Le tir part du CENTRE DE L'ECRAN : le navigateur lance un rayon depuis la camera,
// cherche ce que le viseur montre, et annonce le point vise ; le serveur ne le croit que s'il est plausible.
//
// Repere : x et z comme partout dans la ville ; un cap est l'angle de `moi.r` (direction = sin(cap), cos(cap)).

export const VISEE = {
  EPAULE: 0.62,          // la camera passe par-dessus l'epaule DROITE : decalage lateral (m)
  EPAULE_HAUT: 0.12,     // et un peu plus haut (m)
  DISTANCE: 2.3,         // distance de la camera au joueur en visee (m)
  FOV: 0.7,              // champ de vision resserre : 70 % de l'ordinaire
  ZOOM_S: 0.15,          // le zoom s'etablit en 0,15 s
  MARCHE: 0.5,           // on marche a moitie vitesse en visant
  SOURIS: 0.5,           // sensibilite de la souris reduite de moitie en visee
  HANCHE: 1.7,           // tir a la hanche : dispersion x 1,7
  EN_VISEE: 0.55,        // tir en visant : dispersion x 0,55
  RECUL_MAX: 0.09,       // le viseur ne monte jamais de plus de 0,09 rad (5 degres)
  RECUL_ECHELLE: 2.2,    // un tir fait monter le viseur de « recul de l'arme » x 2,2
  RECUL_RETOUR: 0.35,    // et il redescend de 0,35 rad par seconde
  PORTEE_MIN: 12,        // sans rien sous le viseur : on tire a cette distance au moins
};

// la direction (unitaire) du regard de la camera, d'apres son lacet et son tangage (voir controles.js : la camera est derriere et
// au-dessus du joueur, elle regarde vers lui)
export function directionRegard(lacet, tangage) {
  const c = Math.cos(tangage);
  return { x: -Math.sin(lacet) * c, y: -Math.sin(tangage), z: -Math.cos(lacet) * c };
}

// ce que montre le viseur. orig/dir : le rayon (dir unitaire) ; cibles : [{ x, z, r, h0, h1, ...}] (cercle au sol, de la hauteur h0 a h1) ;
// portee (m). Rend { x, z, touche, cible, s } : le premier cercle traverse, sinon le point du rayon a la portee (ou au sol).
export function pointVise(orig, dir, cibles = [], portee = 60) {
  let fin = portee;
  if (dir.y < -0.02) { const sol = -orig.y / dir.y; if (sol > 0) fin = Math.min(fin, sol); }
  let meilleur = null;
  const h = Math.hypot(dir.x, dir.z);
  if (h > 1e-6) {
    for (const c of cibles) {
      // distance (le long du rayon, en 3D) du point d'entree dans le cercle (resolution de |o + s*d - c|^2 = r^2 en x, z)
      const ox = orig.x - c.x; const oz = orig.z - c.z;
      const a = dir.x * dir.x + dir.z * dir.z;
      const b = 2 * (ox * dir.x + oz * dir.z);
      const k = ox * ox + oz * oz - c.r * c.r;
      const disc = b * b - 4 * a * k;
      if (disc < 0) continue;
      const racine = Math.sqrt(disc);
      let s = (-b - racine) / (2 * a);
      if (s < 0) s = (-b + racine) / (2 * a);
      if (s < 0 || s > fin) continue;
      const y = orig.y + dir.y * s;
      if (y < (c.h0 ?? 0) || y > (c.h1 ?? 2.2)) continue;
      if (!meilleur || s < meilleur.s) meilleur = { s, cible: c };
    }
  }
  const s = meilleur ? meilleur.s : fin;
  return { x: orig.x + dir.x * s, z: orig.z + dir.z * s, touche: Boolean(meilleur), cible: meilleur ? meilleur.cible : null, s };
}

// le cap d'un joueur vers un point
export const capVersPoint = (de, vers) => Math.atan2(vers.x - de.x, vers.z - de.z);

// la dispersion : un facteur a multiplier a celle de l'arme (voir armes.js). visee : null = comportement d'avant (ancien navigateur)
export const facteurDispersion = (visee) => (visee === true ? VISEE.EN_VISEE : visee === false ? VISEE.HANCHE : 1);

// le recul du viseur (rad) apres un tir, et son retour avec le temps
export const reculApres = (recul, arme, enVisee = true) => Math.min(VISEE.RECUL_MAX, recul + (arme?.recul || 0) * VISEE.RECUL_ECHELLE * (enVisee ? 0.6 : 1));
export const reculRetombe = (recul, dt) => Math.max(0, recul - VISEE.RECUL_RETOUR * dt);

// le zoom doux : « t » (0 = hanche, 1 = visee) avance vers sa valeur en ZOOM_S secondes
export const zoomApres = (t, dt, enVisee) => (enVisee ? Math.min(1, t + dt / VISEE.ZOOM_S) : Math.max(0, t - dt / VISEE.ZOOM_S));
export const fovVisee = (fov, t) => fov * (1 - (1 - VISEE.FOV) * t);

// SERVEUR : le point vise annonce par le navigateur est-il plausible ? Rend { x, z, cap } ou null (on tire alors dans la direction du joueur)
export function validerVise(joueur, vx, vz, portee = 100) {
  if (!joueur || !Number.isFinite(vx) || !Number.isFinite(vz) || !Number.isFinite(joueur.x) || !Number.isFinite(joueur.z)) return null;
  const d = Math.hypot(vx - joueur.x, vz - joueur.z);
  if (d < 0.5 || d > portee * 1.6 + 5) return null;
  return { x: vx, z: vz, cap: Math.atan2(vx - joueur.x, vz - joueur.z) };
}
