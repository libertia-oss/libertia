// Chocs entre vehicules (fonctions pures, partagees par le serveur et le navigateur) : obstacles pleins (boites orientees),
// degats selon la vitesse d'impact, panne a 100, reparation seule. Banc : outils/essai_chocs_voitures.mjs.
// Repere three.js : l'avant d'une voiture de cap rot est (sin rot, cos rot) ; larg = largeur, long = longueur (comme collisions.js : l, p).

const fin = (n) => (typeof n === "number" && Number.isFinite(n) ? n : 0);

export const SEUIL_CHOC_KMH = 15;            // en dessous : aucun degat
export const REPARATION_SEULE_S = 120;       // 100 -> 0 en 2 minutes (voiture a l'arret ou sans conducteur)
export const PORTEE_VOISINS = 30;            // on ne teste que les voitures a moins de 30 m (pas de n2)

export const boite = (x, z, rot, larg, long) => ({ forme: "rect", x, z, rot, l: larg, p: long });

// les 4 coins d'une boite (ou 4 points d'un carre pour un cercle)
function axes(b) { const c = Math.cos(b.rot || 0); const s = Math.sin(b.rot || 0); return [{ x: c, z: -s }, { x: s, z: c }]; }
function demi(b) { return b.forme === "cercle" ? [b.r, b.r] : [b.l / 2, b.p / 2]; }
function projeter(b, ax) {
  const [hl, hp] = demi(b);
  if (b.forme === "cercle") { const c = b.x * ax.x + b.z * ax.z; return [c - b.r, c + b.r]; }
  const a = axes(b);
  const c = b.x * ax.x + b.z * ax.z;
  const e = hl * Math.abs(a[0].x * ax.x + a[0].z * ax.z) + hp * Math.abs(a[1].x * ax.x + a[1].z * ax.z);
  return [c - e, c + e];
}
// recouvrement de deux formes (rect ou cercle) : null, ou { nx, nz, prof } = direction pour POUSSER a hors de b, profondeur
export function recouvre(a, b) {
  const liste = [];
  if (a.forme !== "cercle") liste.push(...axes(a));
  if (b.forme !== "cercle") liste.push(...axes(b));
  if (a.forme === "cercle" || b.forme === "cercle") {
    const ca = a.forme === "cercle" ? a : b; const autre = ca === a ? b : a;                   // le cercle : axe vers le coin le plus proche
    const c = Math.cos(autre.rot || 0); const s = Math.sin(autre.rot || 0);
    const dx = ca.x - autre.x; const dz = ca.z - autre.z;
    const lx = dx * c - dz * s; const lz = dx * s + dz * c;
    const px = Math.max(-autre.l / 2, Math.min(lx, autre.l / 2)); const pz = Math.max(-autre.p / 2, Math.min(lz, autre.p / 2));
    const ex = lx - px; const ez = lz - pz; const n = Math.hypot(ex, ez);
    if (n > 1e-6) liste.push({ x: (ex * c + ez * s) / n, z: (-ex * s + ez * c) / n });
  }
  let prof = Infinity; let nx = 0; let nz = 0;
  for (const ax of liste) {
    const [a0, a1] = projeter(a, ax); const [b0, b1] = projeter(b, ax);
    const o = Math.min(a1, b1) - Math.max(a0, b0);
    if (o <= 0) return null;
    if (o < prof) { prof = o; const sens = (a.x - b.x) * ax.x + (a.z - b.z) * ax.z >= 0 ? 1 : -1; nx = ax.x * sens; nz = ax.z * sens; }
  }
  if (!Number.isFinite(prof)) return null;
  return { nx, nz, prof };
}

// les formes a moins de `portee` metres de (x, z) : le seul parcours des voisins, jamais tous contre tous
export function voisins(liste, x, z, portee = PORTEE_VOISINS) {
  const p2 = portee * portee;
  return liste.filter((o) => (o.x - x) ** 2 + (o.z - z) ** 2 <= p2);
}

// pose une unite (u : { x, z, rot, v, larg, long }) en (nx, nz) SANS traverser les obstacles : en cas de contact elle reste au bord
// (sortie par la poussee minimale), perd sa vitesse ; si elle est deja dedans, on l'ecarte doucement (jamais coincee).
// Retourne { contact, obstacle }.
export function poserSansTraverser(u, nx, nz, obstacles) {
  const proches = voisins(obstacles, u.x, u.z, PORTEE_VOISINS);
  const forme = (x, z) => boite(x, z, u.rot, u.larg, u.long);
  let contact = false; let touche = null;
  // deja dedans : on sort a petits pas (au plus 0,25 m par appel), sans autre mouvement
  for (const o of proches) {
    const p = recouvre(forme(u.x, u.z), o);
    if (p) { const k = Math.min(0.25, p.prof + 0.02); u.x += p.nx * k; u.z += p.nz * k; u.v *= 0.5; return { contact: true, obstacle: o }; }
  }
  let x = nx; let z = nz;
  for (let i = 0; i < 3; i++) {                                     // quelques passes : un obstacle repousse, un autre peut toucher
    let rien = true;
    for (const o of proches) {
      const p = recouvre(forme(x, z), o);
      if (p) { x += p.nx * (p.prof + 0.01); z += p.nz * (p.prof + 0.01); rien = false; contact = true; touche = o; }
    }
    if (rien) break;
  }
  // jamais plus loin que le pas voulu (pas de teleportation par poussee)
  const pas = Math.hypot(nx - u.x, nz - u.z) + 0.3;
  const d = Math.hypot(x - u.x, z - u.z);
  if (d > pas) { x = u.x + (x - u.x) * pas / d; z = u.z + (z - u.z) * pas / d; }
  // ne rentre pas : si le point final recouvre encore, on reste en place
  for (const o of proches) if (recouvre(forme(x, z), o)?.prof > 0.05) { x = u.x; z = u.z; contact = true; touche = o; }
  u.x = x; u.z = z;
  if (contact) u.v *= 0.3;
  return { contact, obstacle: touche };
}

// ---------------------------------------------------------------- les degats
// points de degats (0 a 100) d'un choc a `kmh` : rien sous 15, leger jusqu'a 40, moyen jusqu'a 80, fort au-dela, 100 des 120 km/h
export function degatsImpact(kmh) {
  const v = fin(kmh);
  if (v < SEUIL_CHOC_KMH) return 0;
  if (v >= 120) return 100;
  if (v < 40) return Math.round(1 + (v - SEUIL_CHOC_KMH) * 0.32);                 // 1 .. 9
  if (v < 80) return Math.round(9 + (v - 40) * 0.55);                              // 9 .. 31
  return Math.round(50 + (v - 80) * 1.25);                                         // 50 .. 100 (saut net a 80 : « fort »)
}
// le serveur ne croit l'impact annonce que s'il est plausible pour ce vehicule (vmax en m/s)
export function vitesseCrediblede(kmh, vmax) {
  const v = fin(kmh);
  return Math.max(0, Math.min(v, fin(vmax) * 3.6 * 1.15));
}
export const enPanne = (degats) => fin(degats) >= 100;
// en panne : la voiture roule au pas
export const plafondVitesse = (degats, vmax) => (enPanne(degats) ? Math.min(2, vmax) : vmax);
// 0 neuve, 1 (>= 25), 2 (>= 50), 3 (>= 75) : paliers de la carrosserie qui s'assombrit
export const palierDegats = (d) => { const v = fin(d); return v >= 75 ? 3 : v >= 50 ? 2 : v >= 25 ? 1 : 0; };
// 0 rien, 1 fumee grise (>= 50), 2 fumee noire (>= 75)
export const fumeeDe = (d) => { const v = fin(d); return v >= 75 ? 2 : v >= 50 ? 1 : 0; };
// la voiture se repare seule : les degats baissent de 100 a 0 en REPARATION_SEULE_S secondes
export function reparerAuTemps(degats, secondes) {
  const s = Math.max(0, fin(secondes));
  return Math.max(0, fin(degats) - s * 100 / REPARATION_SEULE_S);
}
