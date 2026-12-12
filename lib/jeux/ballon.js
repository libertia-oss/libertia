// Le ballon du mini-foot : la meme physique (pas fixe de 1/60 s) tourne dans chaque navigateur et sur le
// serveur. Le serveur ne recoit que les frappes (celles des joueurs, et les parades des joueurs gardiens) ;
// tout le monde en deduit la meme suite : le ballon vole, rebondit, roule, touche un poteau ou la barre,
// et le serveur sait d'avance si la frappe finit au fond des filets.
// Terrain : le meme que TERRAIN_FOOT de 3d/villa_plan.py (a garder identiques) ; buts de 3 m sur 1,60 m.
// Une frappe peut porter un EFFET (« ef », -1 a 1 : le ballon s'incurve, positif = vers la droite du tireur) et la
// presence d'un gardien AUTOMATIQUE (« ga » : bit 1 = but ouest, bit 2 = but est). Ce gardien n'est qu'un decor :
// sa parade est une fonction de la frappe (aucun nom, aucun joueur), donc serveur et navigateurs la rejouent pareil.
export const TERRAIN = { x0: -36.6, x1: -15.4, z0: 42.9, z1: 55.1, zc: 49.0, but: 3.0, barre: 1.6 };
// Le terrain de la VILLE (Terrain du quartier, lieu « stade » de lib/jeux/ville.js, centre local 142,5 / 65), de la meme taille :
// meme physique, memes buts. Coordonnees MONDE (decalage OX = 400, OZ = -220 de la ville).
export const TERRAIN_VILLE = { x0: 531.9, x1: 553.1, z0: -161.1, z1: -148.9, zc: -155.0, but: 3.0, barre: 1.6 };
export const TERRAINS = { villa: TERRAIN, ville: TERRAIN_VILLE };
export const RAYON = 0.13;
export const VITESSE_MAX = 19;          // la frappe la plus forte (m/s, a l'horizontale)
export const VY_MAX = 8;                // le lob le plus haut (m/s vers le haut)
const PAS = 1 / 60;
const G = 9.81;
const FREIN = 1.6;                      // le ballon qui roule perd 1,6 m/s par seconde…
const FREIN_V = 0.12;                   // … plus 12 % de sa vitesse par seconde
const AIR = 0.08;                       // freinage en l'air, par seconde
const REBOND_SOL = 0.5;
const REBOND_MUR = 0.65;
const DUREE_MAX = 30;                   // secondes simulees au plus apres une frappe
const COURBE = 0.85;                    // rad/s de virage pour un effet de 1, ballon lance a 12 m/s ou plus
export const ZONE_GARDIEN = 1.3;        // le gardien automatique reste a moins de 1,3 m du centre de la cage

// Un melange de bits : le meme nombre pour la meme frappe, ici comme dans les navigateurs.
function graine(f) {
  let h = 2166136261;
  for (const v of [f.x, f.z, f.vx, f.vz, f.vy]) {
    h = Math.imul(h ^ Math.round((Number(v) || 0) * 100), 16777619);
    h ^= h >>> 15;
  }
  return h >>> 0;
}
const alea = (g, n) => {
  let x = Math.imul((g ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0, 2246822519);
  x ^= x >>> 13;
  x = Math.imul(x, 3266489917);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

// Ou se tient le gardien (un joueur) : a 0,45 m devant sa ligne.
export const xGardien = (cote, T = TERRAIN) => (cote ? T.x1 - 0.45 : T.x0 + 0.45);

export function centre(T = TERRAIN) {
  return { x: (T.x0 + T.x1) / 2, y: RAYON, z: T.zc, vx: 0, vy: 0, vz: 0, t0: 0 };
}

// L'etat simule a l'instant de la frappe.
export function depart(frappe, T = TERRAIN) {
  const s = {
    T,
    x: frappe.x, y: Math.max(RAYON, Number(frappe.y) || RAYON), z: frappe.z,
    vx: frappe.vx || 0, vy: frappe.vy || 0, vz: frappe.vz || 0,
    dans: -1, t: 0, but: null, apres: 0, arrete: false,
    ef: Math.max(-1, Math.min(1, Number(frappe.ef) || 0)),
    ga: (frappe.ga | 0) & 3, graine: graine(frappe), gardes: 0, mur: false,
    evenements: [],                     // { t, type: "poteau" | "mur" | "gardien", cote, ... }
  };
  s.arrete = immobile(s);
  return s;
}

const immobile = (s) => !s.vx && !s.vz && !s.vy && s.y <= RAYON + 1e-6;

// Un pas de 1/60 s ; renvoie « ouest » / « est » quand le ballon est entierement dans un but.
function pas(s) {
  const TERRAIN = s.T;                    // le terrain de cette simulation (villa ou ville)
  s.t += PAS;
  s.x += s.vx * PAS;
  s.z += s.vz * PAS;
  if (s.ef) {
    // l'effet : la direction tourne (moins quand le ballon roule doucement)
    const v = Math.hypot(s.vx, s.vz);
    if (v > 1.2) {
      const th = s.ef * COURBE * PAS * Math.min(1, v / 12) * (s.y > RAYON + 1e-6 ? 1 : 0.35);
      const c = Math.cos(th);
      const sn = Math.sin(th);
      const vx = s.vx * c + s.vz * sn;
      s.vz = s.vz * c - s.vx * sn;
      s.vx = vx;
    }
  }
  if (s.y > RAYON + 1e-6 || s.vy > 0) {
    // en l'air
    s.vy -= G * PAS;
    s.y += s.vy * PAS;
    const k = Math.exp(-AIR * PAS);
    s.vx *= k;
    s.vz *= k;
    if (s.y <= RAYON) {
      s.y = RAYON;
      s.vy = -s.vy * REBOND_SOL;
      if (s.vy < 0.9) s.vy = 0;                              // il ne rebondit plus : il roule
      s.vx *= 0.9;
      s.vz *= 0.9;
    }
  } else {
    // il roule
    const v = Math.hypot(s.vx, s.vz);
    const nv = v - (FREIN + FREIN_V * v) * PAS;
    if (nv < 0.05) { s.vx = 0; s.vz = 0; }
    else { s.vx *= nv / v; s.vz *= nv / v; }
  }
  // les buts : on entre par la bouche (sous la barre, entre les poteaux) ; sinon le cadre ou la palissade renvoie
  const demi = TERRAIN.but / 2;
  const dz = Math.abs(s.z - TERRAIN.zc);
  for (const cote of [0, 1]) {
    const xl = cote ? TERRAIN.x1 : TERRAIN.x0;
    const sens = cote ? 1 : -1;
    if (s.dans === cote) {
      if ((s.x - xl) * sens > RAYON) return cote ? "est" : "ouest";
      continue;
    }
    // le gardien automatique (decor) : au passage de sa ligne, il lit la frappe ; il se trompe d'autant plus qu'elle est forte
    const bit = 1 << cote;
    if ((s.ga & bit) && !(s.gardes & bit) && (s.x - xGardien(cote, TERRAIN)) * sens >= 0 && Math.abs(s.vx) > 0.3 && s.vx * sens > 0) {
      s.gardes |= bit;
      const v = Math.hypot(s.vx, s.vz);
      const faute = (alea(s.graine, cote * 3) - 0.5) * 2 * (0.35 + 1.5 * Math.min(1, v / VITESSE_MAX));
      const kz = Math.max(-ZONE_GARDIEN, Math.min(ZONE_GARDIEN, (s.z - TERRAIN.zc) + faute));
      const portee = (0.5 + (v < 11 ? 0.3 : 0)) * (s.y > 1.15 ? 0.6 : 1) + RAYON;
      const arret = Math.abs(s.z - TERRAIN.zc - kz) < portee && s.y < 1.8 && dz < demi + 0.2;
      s.evenements.push({ t: s.t, type: "gardien", cote, kz: +kz.toFixed(2), arret });
      if (arret) {
        const cote_z = (s.z - TERRAIN.zc - kz) >= 0 ? 1 : -1;
        s.x = xGardien(cote, TERRAIN) - sens * 0.02;
        s.vx = -s.vx * 0.3;
        s.vy = Math.max(1.5, Math.abs(s.vy) * 0.3);
        s.vz = s.vz * 0.3 + cote_z * (2 + v * 0.12);
        s.ef = 0;
        continue;
      }
    }
    if ((s.x - xl) * sens > -RAYON) {
      if (dz < demi - RAYON && s.y < TERRAIN.barre - RAYON) { s.dans = cote; continue; }
      if (dz < demi + RAYON && s.y < TERRAIN.barre + RAYON) s.evenements.push({ t: s.t, type: "poteau", cote });
      else if (!s.mur) { s.mur = true; s.evenements.push({ t: s.t, type: "mur", cote, fond: true, x: xl, z: s.z, y: s.y }); }
      s.x = xl - sens * RAYON;
      s.vx = -sens * Math.abs(s.vx) * REBOND_MUR;
    }
  }
  // les grands cotes : palissade et filets hauts
  if (s.z < TERRAIN.z0 + RAYON) { s.z = TERRAIN.z0 + RAYON; s.vz = Math.abs(s.vz) * REBOND_MUR; if (!s.mur) { s.mur = true; s.evenements.push({ t: s.t, type: "mur", fond: false, x: s.x, z: TERRAIN.z0, y: s.y }); } }
  else if (s.z > TERRAIN.z1 - RAYON) { s.z = TERRAIN.z1 - RAYON; s.vz = -Math.abs(s.vz) * REBOND_MUR; if (!s.mur) { s.mur = true; s.evenements.push({ t: s.t, type: "mur", fond: false, x: s.x, z: TERRAIN.z1, y: s.y }); } }
  return null;
}

// Fait avancer une simulation jusqu'a « secondes » apres la frappe (elle s'arrete au but ou a l'arret du ballon).
export function avancer(s, secondes) {
  const fin = Math.min(DUREE_MAX, secondes);
  while (!s.but && !s.arrete && s.t + PAS <= fin + 1e-9) {
    const but = pas(s);
    if (but) { s.but = but; s.apres = s.t; }
    else s.arrete = immobile(s);
  }
  return s;
}

// Ou en est le ballon, « secondes » apres la frappe ? (x, y, z, vitesses, but)
export function position(frappe, secondes, T = TERRAIN) {
  return avancer(depart(frappe, T), secondes);
}

// Issue d'une frappe : but (et quand), ou arret du ballon.
export function issue(frappe, T = TERRAIN) {
  const s = avancer(depart(frappe, T), DUREE_MAX);
  return { but: s.but, apres: s.but ? s.apres : s.t };
}

export function dansTerrain(x, z, marge = 0, T = TERRAIN) {
  return x > T.x0 - marge && x < T.x1 + marge && z > T.z0 - marge && z < T.z1 + marge;
}

// Les memes fonctions, liees a un terrain (« villa » ou « ville ») : le serveur et le navigateur n'ont qu'a choisir le site.
export function pour(site = "villa") {
  const T = TERRAINS[site] || TERRAIN;
  return {
    site, TERRAIN: T, RAYON, VITESSE_MAX, VY_MAX, ZONE_GARDIEN,
    xGardien: (cote) => xGardien(cote, T),
    centre: () => centre(T),
    depart: (frappe) => depart(frappe, T),
    avancer, 
    position: (frappe, secondes) => position(frappe, secondes, T),
    issue: (frappe) => issue(frappe, T),
    dansTerrain: (x, z, marge = 0) => dansTerrain(x, z, marge, T),
  };
}
