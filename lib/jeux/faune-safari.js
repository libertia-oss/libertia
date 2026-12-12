// Les REGLES PURES de la faune du parc national de la Savane (L19) : aucune dependance (ni three.js, ni reseau), donc le meme code
// tourne dans le navigateur (villa-client/faune-safari.js) et dans le banc (outils/essai_faune_safari.mjs).
//
// Ces animaux sont du DECOR local : calcules par le navigateur de chaque joueur, sans nom, sans message, sans argent, jamais des joueurs.
//
// DETERMINISME. La vie d'un groupe est une fonction PURE de (graine, temps) : on ne simule rien pas a pas pour savoir ou il est.
// Le temps est coupe en « etapes » de duree fixe : a chaque etape le groupe part du lieu d'interet de l'etape d'avant et marche jusqu'a celui
// de cette etape (point d'eau, arbre a l'ombre, clairiere), puis y reste (brouter, se reposer, boire). Deux joueurs qui regardent au meme
// instant voient donc les groupes au meme endroit, sans aucun message. Ce qui reste LOCAL : un animal effraye par CE joueur s'ecarte, puis
// revient vers sa place (le suiveur lisse ci-dessous), jamais de teleportation.

export const PLAFONDS = { ultra: 40, haute: 40, moyenne: 16, economie: 8 };       // animaux simules et dessines en meme temps, par niveau de qualite
export const TR = 0.55;                                                             // part de chaque etape passee a marcher (le reste : sur place)

// hache entiere -> nombre entre 0 et 1 (stable d'un navigateur a l'autre)
export const hache = (a, b = 0) => { let h = (Math.imul(a | 0, 0x9E3779B1) ^ Math.imul(b | 0, 0x85EBCA6B)) >>> 0; h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); h = Math.imul(h ^ (h >>> 12), 0x297A2D39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const lisse = (x) => { const v = x < 0 ? 0 : x > 1 ? 1 : x; return v * v * (3 - 2 * v); };
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);
const angleDiff = (a, b) => { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); };
const dansPoly = (x, z, poly) => { let d = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i]; const [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) d = !d; } return d; };
const distSegment = (x, z, ax, az, bx, bz) => { const dx = bx - ax; const dz = bz - az; const L2 = dx * dx + dz * dz; const t = L2 > 0 ? borne(((x - ax) * dx + (z - az) * dz) / L2, 0, 1) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
export const distPoly = (x, z, poly) => { let m = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) m = Math.min(m, distSegment(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1])); return m; };
// dans le parc, a `marge` metres de la cloture au moins
export const dansParc = (poly, x, z, marge = 0) => dansPoly(x, z, poly) && (marge <= 0 || distPoly(x, z, poly) >= marge);

// ---------------------------------------------------------------- les especes
// modele (animaux-3d.js), nom, hauteur (m), teinte du pelage, marche (m/s), course (m/s), rayon de fuite (m), virage (rad/s), acceleration (m/s2)
export const ESPECES = {
  elephant: { modele: "elephant", nom: "Éléphant", hauteur: 3.2, teinte: null, marche: 1.3, course: 5.5, rayon: 16, virage: 1.0, accel: 0.9, gabarit: 2.2 },
  girafe: { modele: "giraffe", nom: "Girafe", hauteur: 4.6, teinte: null, marche: 1.5, course: 9, rayon: 26, virage: 1.4, accel: 1.6, gabarit: 1.6 },
  lion: { modele: "lion", nom: "Lion", hauteur: 1.2, teinte: null, marche: 1.2, course: 3.2, rayon: 14, virage: 2.0, accel: 2.5, gabarit: 1.1 },        // un lion s'ecarte au pas : jamais de panique ni de poursuite
  hippo: { modele: "hippo", nom: "Hippopotame", hauteur: 1.5, teinte: null, marche: 0.8, course: 2.0, rayon: 7, virage: 1.0, accel: 1.0, gabarit: 1.6 },
  crocodile: { modele: "crocodile", nom: "Crocodile", hauteur: 0.5, teinte: null, marche: 0.5, course: 1.8, rayon: 9, virage: 1.2, accel: 1.2, gabarit: 1.4 },
  impala: { modele: "deer", nom: "Impala", hauteur: 1.0, teinte: "#B5733A", marche: 2.0, course: 11, rayon: 38, virage: 3.0, accel: 5, gabarit: 0.8 },
  buffle: { modele: "bull", nom: "Buffle", hauteur: 1.5, teinte: "#3A2F29", marche: 1.6, course: 8, rayon: 26, virage: 1.8, accel: 2.5, gabarit: 1.3 },
};

// ---------------------------------------------------------------- les groupes (par ordre de priorite : au plafond le plus bas, chaque groupe garde d'abord son meneur)
// forme : file (les petits suivent les adultes), meute / troupeau (un nuage qui avance), bain (dans l'eau), rive (au bord de l'eau)
export const GROUPES = [
  { id: "elephants", espece: "elephant", min: 3, max: 5, forme: "file", ecart: 7, pois: ["eau", "ombre", "clairiere"] },
  { id: "girafes", espece: "girafe", min: 3, max: 5, forme: "file", ecart: 7.5, pois: ["clairiere", "ombre", "eau"] },
  { id: "lions", espece: "lion", min: 2, max: 4, forme: "meute", pois: ["ombre", "clairiere", "eau", "ombre"] },
  { id: "hippos", espece: "hippo", min: 3, max: 3, forme: "bain", pois: ["eau"] },
  { id: "crocodiles", espece: "crocodile", min: 3, max: 3, forme: "rive", pois: ["eau"] },
  { id: "impalas", espece: "impala", min: 8, max: 12, forme: "troupeau", pois: ["clairiere", "eau", "clairiere", "ombre"] },
  { id: "buffles", espece: "buffle", min: 8, max: 12, forme: "troupeau", pois: ["clairiere", "eau", "clairiere", "ombre"] },
  { id: "lion-seul", espece: "lion", min: 1, max: 1, forme: "meute", pois: ["ombre"] },
];

// ---------------------------------------------------------------- la scene : le point d'eau et les lieux d'interet, tout depuis la graine
// poly : le polygone du parc ; hauteur(x, z) : le sol ; surEau(x, z) : vrai pour l'eau de la carte ; graineNum : un entier (la graine du pays)
export function construireScene({ poly, hauteur = () => 0, surEau = () => false, graineNum = 1 }) {
  const b = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (const [x, z] of poly) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); }
  const R_ETANG = 24;
  // le point d'eau : le site le plus plat (la difference de hauteur la plus faible sur son pourtour), a l'interieur du parc, loin de la cloture
  let etang = null;
  for (let x = b.x0; x <= b.x1; x += 25) {
    for (let z = b.z0; z <= b.z1; z += 25) {
      if (!dansParc(poly, x, z, R_ETANG + 40)) continue;
      let lo = Infinity; let hi = -Infinity; let eau = false;
      for (let k = 0; k < 9; k++) { const px = k === 8 ? x : x + Math.sin((k * Math.PI) / 4) * (R_ETANG + 3); const pz = k === 8 ? z : z + Math.cos((k * Math.PI) / 4) * (R_ETANG + 3); const h = hauteur(px, pz); lo = Math.min(lo, h); hi = Math.max(hi, h); if (surEau(px, pz)) eau = true; }
      if (eau) continue;
      const score = hi - lo + hache(graineNum, Math.round(x * 31 + z)) * 0.05;
      if (!etang || score < etang.score) etang = { x, z, score, hi };
    }
  }
  if (!etang) { etang = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, hi: hauteur((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) }; }
  etang = { x: etang.x, z: etang.z, r: R_ETANG, y: etang.hi + 0.04 };
  // les lieux d'interet : des arbres a l'ombre (3) et des clairieres (4), a l'interieur du parc, loin les uns des autres et du point d'eau
  const pois = []; let essai = 0;
  const poser = (kind, n, ecartMin) => {
    let posees = 0;
    while (posees < n && essai < 4000) {
      essai++;
      const x = b.x0 + hache(graineNum + 7, essai * 2) * (b.x1 - b.x0); const z = b.z0 + hache(graineNum + 11, essai * 2 + 1) * (b.z1 - b.z0);
      if (!dansParc(poly, x, z, 38) || surEau(x, z) || Math.hypot(x - etang.x, z - etang.z) < etang.r + 45) continue;
      if (pois.some((p) => Math.hypot(p.x - x, p.z - z) < ecartMin)) continue;
      pois.push({ id: `${kind}${posees}`, kind, x, z }); posees++;
    }
  };
  poser("ombre", 3, 75); poser("clairiere", 4, 50);
  return { poly, bbox: b, etang, pois, graineNum, hauteur };
}

// le point d'eau sert de lieu d'interet « eau » : chaque groupe a SA berge (un point du pourtour), pour ne pas marcher dans l'eau
const bergeDe = (S, g) => { const a = hache(g.num, 4242) * Math.PI * 2; const r = S.etang.r + 7; return { id: "eau", kind: "eau", x: S.etang.x + Math.sin(a) * r, z: S.etang.z + Math.cos(a) * r, angle: a }; };

// ---------------------------------------------------------------- le peuplement
// Les groupes (taille tiree de la graine) et la liste des animaux, dans l'ordre de priorite, coupee au plafond de la qualite.
// La place d'un animal ne depend que de son rang dans son groupe : couper la liste ne deplace personne.
export function peupler(S, qualite = "haute") {
  const plafond = PLAFONDS[qualite] ?? PLAFONDS.haute;
  const groupes = GROUPES.map((def, i) => {
    const num = S.graineNum * 131 + i * 17 + 5; const n = def.min + Math.floor(hache(num, 1) * (def.max - def.min + 1));
    const g = { ...def, num, n, esp: ESPECES[def.espece], tournage: null };
    // chaque entree « eau » devient la berge du groupe ; « ombre » et « clairiere » : un des lieux de ce genre, choisi par la graine
    const parGenre = (k) => S.pois.filter((p) => p.kind === k);
    g.cand = def.pois.map((k, j) => { if (k === "eau") return bergeDe(S, g); const l = parGenre(k); return l.length ? l[Math.floor(hache(num, 90 + j) * l.length) % l.length] : bergeDe(S, g); });
    // (sans doublon)
    g.cand = [...new Map(g.cand.map((p) => [p.id, p])).values()];
    // la duree d'une etape : assez longue pour que la marche d'un bout a l'autre reste sous la vitesse de marche du groupe (pointe = 1,5 x la moyenne)
    let dmax = 0; for (const p of g.cand) for (const q of g.cand) dmax = Math.max(dmax, Math.hypot(p.x - q.x, p.z - q.z));
    g.leg = Math.max(240, Math.ceil((1.5 * dmax) / (TR * g.esp.marche) / 10) * 10); g.decal = Math.floor(hache(num, 2) * g.leg);
    return g;
  });
  const animaux = [];
  for (const g of groupes) {
    for (let rang = 0; rang < g.n; rang++) {
      const jeune = (g.forme === "file") && rang === 1 && g.n >= 3;                // le petit : juste derriere le meneur
      animaux.push({ id: `${g.id}-${rang}`, groupe: g, rang, espece: g.espece, esp: g.esp, jeune, echelle: jeune ? 0.55 : 1, etat: "suivre", v: 0, x: 0, z: 0, cap: 0, init: false, immersion: 0, finFuite: 0, activite: "repos", pause: 0 });
    }
  }
  const ordreGroupe = new Map(groupes.map((g, i) => [g.id, i]));
  animaux.sort((a, b) => a.rang - b.rang || ordreGroupe.get(a.groupe.id) - ordreGroupe.get(b.groupe.id));
  return { groupes, animaux: animaux.slice(0, plafond), tous: animaux.length, plafond };
}

// ---------------------------------------------------------------- ou est un groupe (fonction pure du temps)
const poiDe = (g, k) => g.cand[Math.floor(hache(g.num, k + 100000) * g.cand.length) % g.cand.length];
export function etatGroupe(S, g, t) {
  if (g.tournage) {                                                           // le plan de tournage : le groupe traverse le cadre en ligne droite
    const T = g.tournage; const d = Math.max(0, t - T.t0) * T.v;
    return { x: T.x + Math.sin(T.cap) * d, z: T.z + Math.cos(T.cap) * d, cap: T.cap, u: 0, ew: 1, marche: true, poi: null, activite: "marche" };
  }
  const T = t + g.decal; const k = Math.floor(T / g.leg); const u = (T - k * g.leg) / g.leg;
  const pa = poiDe(g, k - 1); const pb = poiDe(g, k);
  const dx = pb.x - pa.x; const dz = pb.z - pa.z; const D = Math.hypot(dx, dz);
  const s = D > 1 ? lisse(u / TR) : 1; const capLeg = D > 1 ? Math.atan2(dx, dz) : hache(g.num, k) * Math.PI * 2;
  const ew = lisse(u / 0.05) * (1 - lisse((u - TR) / 0.08));                  // 1 : en marche (en file), 0 : sur place (en nuage)
  const marche = D > 1 && u < TR;
  const activite = marche ? "marche" : pb.kind === "eau" ? "boire" : pb.kind === "clairiere" ? (g.espece === "lion" ? "guet" : "brouter") : "repos";
  return { x: pa.x + dx * s, z: pa.z + dz * s, cap: capLeg, u, ew, marche, poi: pb, activite, k };
}

// la place voulue d'un animal a l'instant t : { x, z, cap, activite } (le but que le suiveur cherche a rejoindre)
export function fente(S, a, t) {
  const g = a.groupe; const i = a.rang; const e = S.etang;
  if (g.forme === "bain") {                                                     // les hippopotames : dans l'eau, ils derivent tout doucement
    const ang = hache(g.num, i + 5) * 6.283; const r = (0.12 + hache(g.num, i + 9) * 0.5) * e.r; const ph = hache(g.num, i + 13) * 6.283;
    return { x: e.x + Math.sin(ang) * r + Math.sin(t * 0.045 + ph) * 3.2, z: e.z + Math.cos(ang) * r + Math.cos(t * 0.037 + ph) * 3.2, cap: ang + Math.sin(t * 0.05 + ph) * 0.8, activite: "bain" };
  }
  if (g.forme === "rive") {                                                     // les crocodiles : sur la berge, a fleur d'eau, immobiles au soleil
    const ang = hache(g.num, 31) * 6.283 + i * 1.6; const r = e.r * 0.97;
    return { x: e.x + Math.sin(ang) * r, z: e.z + Math.cos(ang) * r, cap: ang + Math.PI / 2 + (hache(g.num, i + 3) - 0.5) * 0.6, activite: "rive" };
  }
  const G = etatGroupe(S, g, t);
  // l'ecart « en nuage » (sur place) et « en file » (en marche) ; le petit suit juste derriere le meneur
  const R = 4 + g.n * (g.forme === "troupeau" ? 1.7 : 1.2); const ang = hache(g.num, i * 3 + 1) * 6.283; const rr = Math.sqrt(hache(g.num, i * 3 + 2)) * R; const ph = hache(g.num, i + 21) * 6.283;
  const cx = Math.sin(ang) * rr + Math.sin(t * 0.07 + ph) * 2.2; const cz = Math.cos(ang) * rr + Math.cos(t * 0.06 + ph) * 2.2;
  const back = g.forme === "file" ? (a.jeune ? 4 : i === 0 ? 0 : (i - 0.5) * (g.ecart || 7)) : g.forme === "meute" ? i * 3.5 : i * 0.8;
  const fx = -Math.sin(G.cap) * back + Math.cos(G.cap) * Math.sin(i * 2.3) * 1.3; const fz = -Math.cos(G.cap) * back - Math.sin(G.cap) * Math.sin(i * 2.3) * 1.3;
  let x = G.x + fx * G.ew + cx * (1 - G.ew); let z = G.z + fz * G.ew + cz * (1 - G.ew); let cap = G.cap; let activite = G.activite;
  if (activite === "boire" && g.forme !== "bain") {                              // boire : en arc le long de la berge, la tete vers l'eau
    const aBerge = G.poi.angle; const a2 = aBerge + (i - (g.n - 1) / 2) * 0.16 / Math.max(0.5, e.r / 24);
    const rx = e.x + Math.sin(a2) * (e.r + 2.6 + (i % 2) * 2.6); const rz = e.z + Math.cos(a2) * (e.r + 2.6 + (i % 2) * 2.6);
    x = G.x * G.ew + rx * (1 - G.ew); z = G.z * G.ew + rz * (1 - G.ew);
    if (G.ew < 0.02) { cap = Math.atan2(e.x - rx, e.z - rz); }
  } else if (G.ew < 0.02) {
    cap = activite === "brouter" ? hache(g.num, i + 70 + (G.k | 0) * 3) * 6.283 : G.cap + (hache(g.num, i + 80) - 0.5) * 1.4;
  }
  return { x, z, cap, activite };
}

// ---------------------------------------------------------------- le suiveur : chaque animal rejoint sa place, s'ecarte des menaces, revient
// menaces : [{ x, z, v (vitesse en m/s), predateur (vrai : un lion), }] ; env : { libre(x, z, r), dansEtang }. Retourne rien : l'animal `a` est mis a jour.
// Jamais de saut : la vitesse change d'au plus `accel` par seconde, le cap d'au plus `virage` par seconde, la vitesse reste sous `course`.
export function pas(S, a, t, dt, menaces = [], env = {}) {
  const esp = a.esp; const e = S.etang; const g = a.groupe;
  const place = fente(S, a, t);
  if (!a.init) {                                                                // (premiere place : sur la place voulue, ou au plus pres si un arbre ou un mur l'occupe)
    let x = place.x; let z = place.z; const eauA = a.groupe.forme === "bain" || a.groupe.forme === "rive";
    if (!eauA && env.libre && !env.libre(x, z, a.esp.gabarit * 0.5)) {
      let trouve = false;
      for (let d = 2; d <= 30 && !trouve; d += 2) for (let k = 0; k < 12 && !trouve; k++) { const ang = (k / 12) * 6.283 + d; const px = place.x + Math.sin(ang) * d; const pz = place.z + Math.cos(ang) * d; if (dansParc(S.poly, px, pz, 3) && env.libre(px, pz, a.esp.gabarit * 0.5) && Math.hypot(px - e.x, pz - e.z) > e.r + 2) { x = px; z = pz; trouve = true; } }
    }
    a.x = x; a.z = z; a.cap = place.cap; a.v = 0; a.init = true; a.etat = "suivre"; a.activite = place.activite; return;
  }
  if (dt <= 0) return;
  dt = Math.min(dt, 0.1);
  const eauAnimal = g.forme === "bain" || g.forme === "rive";
  // 1) les menaces : le joueur (ou sa voiture : plus vite, plus loin) et, pour les herbivores, les lions
  let fx = 0; let fz = 0; let panique = false; let menace = false;
  for (const m of menaces) {
    if (m.predateur && (esp.modele === "lion" || eauAnimal || a.groupe.espece === "elephant")) continue;           // un lion n'effraie ni un autre lion, ni les gros, ni l'eau
    const rayon = esp.rayon * (m.predateur ? 0.8 : m.v > 4.5 ? 2.2 : 1);
    const dx = a.x - m.x; const dz = a.z - m.z; const d = Math.hypot(dx, dz);
    if (d < rayon) { const w = 1 - d / rayon; fx += (dx / (d || 1)) * (0.4 + w); fz += (dz / (d || 1)) * (0.4 + w); menace = true; if (!m.predateur) panique = true; }
  }
  if (menace) { a.etat = "fuite"; a.finFuite = t + (panique ? 5 : 2.5); }
  else if (a.etat === "fuite" && t > a.finFuite) a.etat = "retour";
  // 2) le but et l'allure
  let bx = place.x; let bz = place.z; let vmax = esp.marche * 1.35;
  if (a.etat === "fuite") {
    const L = Math.hypot(fx, fz) || 1;
    if (eauAnimal) { bx = e.x; bz = e.z; vmax = esp.course; }                                                   // l'eau : on s'y enfonce (hippopotame) ou on glisse dedans (crocodile)
    else { bx = a.x + (fx / L) * 40; bz = a.z + (fz / L) * 40; vmax = panique ? esp.course : esp.marche * 2; }
  } else if (a.etat === "retour") {
    vmax = esp.marche * 1.8;
    if (Math.hypot(place.x - a.x, place.z - a.z) < 2.5) a.etat = "suivre";
  }
  const dx = bx - a.x; const dz = bz - a.z; const L = Math.hypot(dx, dz);
  let vDes = L < 0.7 ? 0 : Math.min(vmax, L * 1.2 + 0.2);
  const capVoulu = L > 0.7 ? Math.atan2(dx, dz) : place.cap;
  const dc = angleDiff(capVoulu, a.cap);
  // 3) virage progressif (a l'arret, on se tourne vers la direction de la place) puis vitesse progressive
  const biais = a.bloque > 0 ? (hache(g.num, a.rang) > 0.5 ? 0.8 : -0.8) * esp.virage : 0;           // (bloque a l'image d'avant : on se detourne)
  a.cap += borne(dc + biais * dt, -esp.virage * dt, esp.virage * dt);
  if (Math.abs(dc) > 1.3) vDes *= 0.25;
  a.v += borne(vDes - a.v, -esp.accel * 2 * dt, esp.accel * dt);
  a.v = Math.min(a.v, esp.course);
  // 4) le deplacement : reste dans le parc, evite les arbres et les batiments (libre), contourne le point d'eau (sauf hippopotames et crocodiles)
  let nx = a.x + Math.sin(a.cap) * a.v * dt; let nz = a.z + Math.cos(a.cap) * a.v * dt;
  const r = esp.gabarit * 0.5;
  const ok = (x, z) => {
    if (!dansParc(S.poly, x, z, 3) && !g.tournage) return false;
    if (eauAnimal) return Math.hypot(x - e.x, z - e.z) < e.r * (g.forme === "rive" ? 1.02 : 0.88);
    if (env.libre && !env.libre(x, z, r)) return false;
    return true;
  };
  if (!eauAnimal && a.activite !== "boire") {                                    // (le point d'eau : on le contourne en glissant sur son bord)
    const ex = nx - e.x; const ez = nz - e.z; const de = Math.hypot(ex, ez);
    if (de < e.r + 1.5 && !(place.activite === "boire" && Math.hypot(place.x - nx, place.z - nz) < 3)) {
      // (on glisse le long du bord sans jamais depasser le pas de ce tour : pas de saut)
      const px = e.x + (ex / (de || 1)) * (e.r + 1.5); const pz = e.z + (ez / (de || 1)) * (e.r + 1.5); const pasMax = Math.max(a.v * dt, 0.05); const dp = Math.hypot(px - a.x, pz - a.z);
      if (dp > pasMax) { nx = a.x + ((px - a.x) / dp) * pasMax; nz = a.z + ((pz - a.z) / dp) * pasMax; } else { nx = px; nz = pz; }
    }
  }
  if (ok(nx, nz)) { a.x = nx; a.z = nz; }
  else if (ok(nx, a.z)) a.x = nx;
  else if (ok(a.x, nz)) a.z = nz;
  else { a.v = Math.max(0, a.v - esp.accel * 2 * dt); a.bloque = 8; }                       // bloque : ralentir (progressivement) et se detourner
  if (a.bloque > 0) a.bloque--;
  a.activite = a.etat === "suivre" ? place.activite : a.etat === "fuite" ? "fuite" : "retour";
  // 5) la tete : on s'enfonce dans l'eau quand on est effraye
  const cibleImm = eauAnimal ? (a.etat === "fuite" ? 0.95 : g.forme === "bain" ? 0.4 + Math.sin(t * 0.3 + a.rang * 2) * 0.1 : 0.1) : 0;
  a.immersion += (cibleImm - a.immersion) * Math.min(1, dt * 1.5);
}

// ---------------------------------------------------------------- la garde : une boucle d'image qui plante 5 fois s'eteint (comme frontiere.js)
export function garde(fn, { max = 5, surArret = () => {} } = {}) {
  let erreurs = 0; let eteint = false;
  const f = (...args) => { if (eteint) return; try { fn(...args); } catch (e) { erreurs++; if (erreurs >= max) { eteint = true; try { surArret(e); } catch { /* rien */ } } } };
  f.etat = () => ({ erreurs, eteint });
  return f;
}

// l'ensemble des places a l'instant t (sert au banc : meme graine et meme instant = memes positions)
export function instantane(S, P, t) { return P.animaux.map((a) => { const f = fente(S, a, t); return [a.id, Math.round(f.x * 100) / 100, Math.round(f.z * 100) / 100, f.activite]; }); }
