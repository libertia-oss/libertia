// La physique d'un tir au panier : trajectoire, arceau (un tore), planche, filet, sol.
// Pure et deterministe (testable dans Node) : le navigateur la joue, un banc la verifie.
//
// Repere du panier (celui de 3d/villa.py) : l'arceau est a 0,10 m devant la position du panier, dans
// la direction du terrain u = (sin rot, cos rot) ; la face de la planche est a 0,125 m derriere
// la position du panier (soit 0,225 m derriere le centre de l'arceau) ; planche 1,80 × 1,05 m, bas a 2,375 m.
export const G = 9.81;
// Le terrain de basket de la villa (le meme que TERRAIN_BASKET et PANIERS de 3d/villa_plan.py).
export const TERRAIN = { x: -26, z: 30, largeur: 15, profondeur: 14 };
export const PANIERS = [{ id: "nord", x: -26, z: 23.55, rot: 0, hauteur: 3.05 }, { id: "sud", x: -26, z: 36.45, rot: Math.PI, hauteur: 3.05 }];
export const LIGNE_3PTS = 5.5;                  // au-dela (depuis le centre de l'arceau), un panier vaut 3 points
export const surTerrain = (x, z, marge = 0) => Math.abs(x - TERRAIN.x) < TERRAIN.largeur / 2 + marge && Math.abs(z - TERRAIN.z) < TERRAIN.profondeur / 2 + marge;
// Le point du terrain le plus proche (a 0,6 m a l'interieur des lignes) : la ou s'arrete un ballon sorti.
export const dansTerrain = (x, z) => {
  const bx = TERRAIN.largeur / 2 - 0.6;
  const bz = TERRAIN.profondeur / 2 - 0.6;
  return { x: TERRAIN.x + Math.max(-bx, Math.min(bx, x - TERRAIN.x)), z: TERRAIN.z + Math.max(-bz, Math.min(bz, z - TERRAIN.z)) };
};
// Le terrain de la VILLE (Palais des sports, lieu « palais-sports » de lib/jeux/ville.js, centre local 277,5 / 64) : memes
// dimensions et memes paniers, en coordonnees MONDE (decalage OX = 400, OZ = -220).
export const TERRAIN_VILLE = { x: 677.5, z: -156, largeur: 15, profondeur: 14 };
export const PANIERS_VILLE = [{ id: "nord", x: 677.5, z: -162.45, rot: 0, hauteur: 3.05 }, { id: "sud", x: 677.5, z: -149.55, rot: Math.PI, hauteur: 3.05 }];
export const SITES = { villa: { TERRAIN, PANIERS }, ville: { TERRAIN: TERRAIN_VILLE, PANIERS: PANIERS_VILLE } };
export const R_BALLE = 0.12;
export const R_ARCEAU = 0.23;
const TUBE = 0.015;
const PLANCHE = { recul: 0.225, demiLargeur: 0.9, bas: 2.375, haut: 3.425 };
const PAS = 1 / 240;

// Centre de l'arceau et axes du panier (u vers le terrain, p a sa droite).
export function repere(panier) {
  const ux = Math.sin(panier.rot);
  const uz = Math.cos(panier.rot);
  return { cx: panier.x + ux * 0.1, cz: panier.z + uz * 0.1, y: panier.hauteur, ux, uz, px: uz, pz: -ux };
}

// Vitesse de lancer pour que la balle passe par le centre de l'arceau (d : distance horizontale,
// dh : hauteur de l'arceau au-dessus du point de lancer, angle : angle de tir en radians).
export function vitesseIdeale(d, dh, angle) {
  const c = Math.cos(angle);
  const den = 2 * c * c * (d * Math.tan(angle) - dh);
  return den > 0 ? Math.sqrt((G * d * d) / den) : null;
}

// Joue un tir. depart = { x, y, z } (monde) ; vitesse = { x, y, z } (m/s, monde).
// Rend { panier, propre (sans toucher l'arceau ni la planche), touches, trace: [[x, y, z], … toutes les 1/60 s],
//        tPanier (s, moment ou la balle passe l'arceau) }.
export function simuler(depart, vitesse, panier, dureeMax = 3.2) {
  const R = repere(panier);
  // passage en coordonnees du panier : lz le long de u (vers le terrain), lx le long de p
  const loc = (x, z) => ({ lx: (x - R.cx) * R.px + (z - R.cz) * R.pz, lz: (x - R.cx) * R.ux + (z - R.cz) * R.uz });
  const monde = (lx, lz) => [R.cx + lx * R.px + lz * R.ux, R.cz + lx * R.pz + lz * R.uz];
  const a = loc(depart.x, depart.z);
  const p = { lx: a.lx, lz: a.lz, y: depart.y };
  const v = { lx: vitesse.x * R.px + vitesse.z * R.pz, lz: vitesse.x * R.ux + vitesse.z * R.uz, y: vitesse.y };
  const trace = [];
  let touches = 0;
  let dedans = false;
  let tPanier = null;
  let rebonds = 0;
  const n = Math.round(dureeMax / PAS);
  for (let i = 0; i <= n; i++) {
    if (i % 4 === 0) { const [x, z] = monde(p.lx, p.lz); trace.push([+x.toFixed(3), +p.y.toFixed(3), +z.toFixed(3)]); }
    const yAvant = p.y;
    v.y -= G * PAS;
    p.lx += v.lx * PAS;
    p.lz += v.lz * PAS;
    p.y += v.y * PAS;
    // dans le filet : il guide la balle tout droit vers le bas (plus d'arceau ni de planche)
    if (dedans && p.y > R.y - 0.45) { v.lx = 0; v.lz = 0; }
    // la planche (sa face avant)
    if (!dedans && p.lz - R_BALLE < -PLANCHE.recul && p.lz > -PLANCHE.recul - 0.2 && v.lz < 0
      && Math.abs(p.lx) < PLANCHE.demiLargeur + R_BALLE * 0.5 && p.y > PLANCHE.bas - R_BALLE && p.y < PLANCHE.haut + R_BALLE) {
      p.lz = -PLANCHE.recul + R_BALLE;
      v.lz = -v.lz * 0.6;
      v.lx *= 0.85;
      v.y *= 0.9;
      touches++;
    }
    // l'arceau : le point du cercle le plus proche du centre de la balle
    const rh = Math.hypot(p.lx, p.lz);
    if (!dedans && rh > 1e-6 && Math.abs(p.y - R.y) < R_BALLE + TUBE) {
      const qx = (p.lx / rh) * R_ARCEAU;
      const qz = (p.lz / rh) * R_ARCEAU;
      const nx = p.lx - qx;
      const ny = p.y - R.y;
      const nz = p.lz - qz;
      const d = Math.hypot(nx, ny, nz);
      if (d < R_BALLE + TUBE && d > 1e-6) {
        const kx = nx / d;
        const ky = ny / d;
        const kz = nz / d;
        const vn = v.lx * kx + v.y * ky + v.lz * kz;
        if (vn < 0) {
          const e = 1.55;                                   // arceau : 55 % de rebond
          v.lx -= e * vn * kx;
          v.y -= e * vn * ky;
          v.lz -= e * vn * kz;
          touches++;
        }
        p.lx = qx + kx * (R_BALLE + TUBE);
        p.y = R.y + ky * (R_BALLE + TUBE);
        p.lz = qz + kz * (R_BALLE + TUBE);
      }
    }
    // dedans : le centre de la balle passe le plan de l'arceau en descendant, a l'interieur du cercle
    if (!dedans && yAvant >= R.y && p.y < R.y && v.y < 0 && Math.hypot(p.lx, p.lz) < R_ARCEAU - R_BALLE * 0.5) {
      dedans = true;
      tPanier = i * PAS;
      v.lx *= 0.3;                                            // le filet la freine
      v.lz *= 0.3;
      v.y *= 0.55;
    }
    // le sol
    if (p.y < R_BALLE) {
      p.y = R_BALLE;
      v.y = -v.y * 0.7;
      v.lx *= 0.82;
      v.lz *= 0.82;
      if (++rebonds >= 3) break;
    }
  }
  return { panier: dedans, propre: dedans && touches === 0, touches, trace, tPanier };
}

// Les fonctions de terrain liees a un site (« villa » ou « ville ») : TERRAIN, PANIERS, surTerrain, dansTerrain ; le reste est commun.
export function pour(site = "villa") {
  const S = SITES[site] || SITES.villa;
  const T = S.TERRAIN;
  return {
    site, TERRAIN: T, PANIERS: S.PANIERS, LIGNE_3PTS, R_BALLE, R_ARCEAU, G,
    surTerrain: (x, z, marge = 0) => Math.abs(x - T.x) < T.largeur / 2 + marge && Math.abs(z - T.z) < T.profondeur / 2 + marge,
    dansTerrain: (x, z) => {
      const bx = T.largeur / 2 - 0.6;
      const bz = T.profondeur / 2 - 0.6;
      return { x: T.x + Math.max(-bx, Math.min(bx, x - T.x)), z: T.z + Math.max(-bz, Math.min(bz, z - T.z)) };
    },
    repere, vitesseIdeale, simuler,
  };
}
