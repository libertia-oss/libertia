// Les regles PARTAGEES de la poursuite facon GTA : niveaux de recherche (1 a 5 etoiles), police controlee par le serveur,
// vraies balles (temps de vol), degats des vehicules, issues (BUSTED / ECHAPPE). Le MEME fichier sert au serveur
// (villa-serveur/ville-poursuite.js : il decide de tout) et au navigateur (dessin des balles et des voitures de police).
// Rien d'aleatoire ici sauf quand on passe une fonction « hasard » : les calculs sont testables sans reseau.
// Les policiers « PNJ » sont des personnages-decor : jamais des joueurs (ni classement, ni discussion, ni liste).
import * as V from "./ville.js";

// ---------------------------------------------------------------- les etoiles
// La police PNJ (voitures, camions, helico, barrages, herses commandes par le serveur) etait coupee depuis le 26/10 (decision de PYO) ;
// elle est rallumee avec l'arsenal facon GTA V (lib/jeux/armes.js : rafales, pistolet -> mitraillette -> carabine -> pompe).
// Remettre a false pour que seuls les policiers JOUEURS poursuivent.
export const POLICE_PNJ = true;
export const ETOILES_MAX = 5;
// ce que fait chaque crime : { min : le niveau qu'il garantit, plus : combien d'etoiles il ajoute (jusqu'a max) }
export const CRIMES = {
  braquage: { min: 1, plus: 0, max: 3 },
  butin: { min: 3, plus: 0, max: 3 },
  vol: { min: 1, plus: 0, max: 2 },            // une voiture volee sous les yeux d'un temoin
  collision: { min: 1, plus: 1, max: 3 },      // un choc violent avec un vehicule
  tir: { min: 2, plus: 1, max: 5 },            // tirer sur la police
  police: { min: 2, plus: 1, max: 4 },         // percuter une voiture de police
  fuite: { min: 2, plus: 1, max: 4 },          // fuir un controle
  evasion: { min: 3, plus: 0, max: 3 },
  alarme: { min: 2, plus: 0, max: 2 },         // l'alarme d'un braquage qui se deroule mal (niveau 2 garanti, sans aller plus haut)
};
export function etoilesApres(actuel, crime) {
  const c = CRIMES[crime];
  if (!c) return actuel;
  const monte = actuel <= 0 ? c.min : Math.min(c.max, Math.max(c.min, actuel + c.plus));
  return Math.max(actuel, Math.min(ETOILES_MAX, monte));
}

// ce que la police deploie selon le niveau (par SALLE, avec un plafond : le serveur reste leger)
export const DEPLOIEMENT = [
  null,
  { voitures: 1, camions: 0, helico: false, herses: false, barrage: false, tir: "air", cadence: 1800, vmax: 30, pit: false },
  { voitures: 2, camions: 0, helico: false, herses: false, barrage: false, tir: "pneus", cadence: 1300, vmax: 34, pit: true },
  { voitures: 3, camions: 0, helico: false, herses: true, barrage: true, tir: "caisse", cadence: 900, vmax: 38, pit: true },
  { voitures: 4, camions: 0, helico: true, herses: true, barrage: true, tir: "caisse", cadence: 700, vmax: 42, pit: true },
  { voitures: 4, camions: 2, helico: true, herses: true, barrage: true, tir: "caisse", cadence: 520, vmax: 46, pit: true },
];
export const MAX_UNITES = 9;                 // voitures + camions + helico + barrages en tout, pour une salle
export const MAX_BARRAGES = 2;               // deux voitures en travers = un barrage
export const MAX_HERSES = 2;

// combien d'unites PNJ restent quand des policiers (joueurs) sont en service : chacun en remplace deux
export function unitesNecessaires(etoiles, policiersJoueurs) {
  const d = DEPLOIEMENT[Math.max(0, Math.min(ETOILES_MAX, etoiles))];
  if (!d) return { voitures: 0, camions: 0, helico: false };
  const retire = Math.max(0, policiersJoueurs) * 2;
  const voitures = Math.max(0, d.voitures - retire);
  const restant = Math.max(0, retire - d.voitures);
  return { voitures, camions: Math.max(0, d.camions - restant), helico: d.helico && policiersJoueurs < 3 };
}

// ---------------------------------------------------------------- la vue des policiers
export const VUE = { portee: 78, demi: 1.15, proximite: 16, helico: 70, nuit: 0.8 };
export const CACHE_MS = 20000;               // se cacher 20 s hors de leur vue = echapper
export const EAU_MS = 4500;                  // plonger dans l'eau
export const ARRET_VITESSE = 2.2;            // m/s : « a l'arret » pour etre arrete
export const ARRET_MS = 2500;                // coince a moins de 9 m de deux policiers (ou d'un) pendant ce temps
export const CONTROLE_MS = 6500;             // le controle : on a ce temps pour s'arreter avant que la fuite soit un crime

// ---------------------------------------------------------------- les balles : de vrais projectiles
export const BALLE = {
  vitesse: 82,              // m/s : 30 m en 0,37 s, il faut anticiper
  vitesseJoueur: 95,
  portee: 95,               // au-dela : elle retombe
  dispersion: 0.045,        // radians (cone aleatoire) : plus la cadence monte, plus c'est large
  chargeur: 12,             // balles avant rechargement
  rechargeMs: 2200,
  rayonVehicule: 1.35,      // une voiture en cercle (m)
  rayonCorps: 0.55,
  degatsVehicule: [3, 6],   // points de degats sur 100
  degatsPneus: 1,           // une balle « pneus » qui touche : un pneu
  degatsCorps: [9, 15],     // indicateur d'etat (pas de sang : « Arrete » ou « Hors-jeu »)
};
export const PNEUS_MAX = 4;

// une balle tiree : position, direction (cap), vitesse. dir : cap en radians (avancer = sin, cos).
export function nouvelleBalle(id, x, z, cap, { vitesse = BALLE.vitesse, dispersion = BALLE.dispersion, hasard = Math.random, y = 1.2, vy = 0, de = 0, equipe = "police" } = {}) {
  const ecart = (hasard() + hasard() - 1) * dispersion;       // plus souvent au centre
  const c = cap + ecart;
  return { id, x, z, y, vy, vx: Math.sin(c) * vitesse, vz: Math.cos(c) * vitesse, parcouru: 0, de, equipe };
}
// avance la balle de dt secondes ; retourne le segment parcouru [x0, z0, x1, z1]
export function avancerBalle(b, dt) {
  const x0 = b.x; const z0 = b.z;
  b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt;
  b.parcouru += Math.hypot(b.vx, b.vz) * dt;
  return [x0, z0, b.x, b.z];
}
// distance minimale entre un point et le segment (pour savoir si la balle a traverse un cercle en un pas)
export function distSegment(x0, z0, x1, z1, px, pz) {
  const dx = x1 - x0; const dz = z1 - z0;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / l2)) : 0;
  return Math.hypot(x0 + t * dx - px, z0 + t * dz - pz);
}
// la balle touche-t-elle un mur ? Les ilots (batiments) sont hors des chaussees : un tir qui quitte la rue frappe le mur.
// (on tolere les trottoirs : 4 m autour des chaussees ; les balles « en l'air » (vy > 0) passent par-dessus)
export function muretTouche(x, z, pv = V) {
  const l = V.versLocal(x, z);
  if (!V.dansZone(x, z)) return true;
  return !pv.surVoie(l.x, l.z, 4.5) && l.x > V.BORD_LAGUNE && l.z < V.SUD_VILLE;
}

// ---------------------------------------------------------------- la vue : un cone, une portee, des murs
// A vol d'oiseau mais pas a travers les batiments : on echantillonne le segment (les chaussees + trottoirs sont libres).
export function ligneDeVue(x0, z0, x1, z1, pv = V) {
  const d = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.ceil(d / 5);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const px = x0 + (x1 - x0) * t; const pz = z0 + (z1 - z0) * t;
    const l = V.versLocal(px, pz);
    if (pv.surVoie(l.x, l.z, 4) || l.x < V.BORD_LAGUNE || l.z >= V.SUD_VILLE) continue;
    return false;
  }
  return true;
}
export function voitDepuis(u, cible, nuit = 0, pv = V) {
  const dx = cible.x - u.x; const dz = cible.z - u.z;
  const d = Math.hypot(dx, dz);
  if (u.kind === "helico") return d < VUE.helico;
  const portee = VUE.portee * (1 - nuit * (1 - VUE.nuit));
  if (d < VUE.proximite * 0.6) return true;
  if (d > portee) return false;
  // l'ecart entre le cap de l'unite et la direction de la cible
  let ecart = Math.atan2(dx, dz) - u.rot;
  ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
  // (une voiture de police qui poursuit voit aussi sur les cotes et derriere, par ses retros et ses agents)
  if (Math.abs(ecart) > VUE.demi && d > VUE.proximite) return false;
  return ligneDeVue(u.x, u.z, cible.x, cible.z, pv);
}

// ---------------------------------------------------------------- le graphe des rues (pour que la police suive les routes)
// Un graphe par PLAN (une salle de Sanbara n'a pas les rues de Solera) : construit une fois, garde par vue de plan. `pv` : la vue du
// plan (lib/jeux/plans/index.js : vueDe) ; sans argument, le plan actif de ce module (v1 sur le serveur, le plan de la page au navigateur).
const GRAPHES = new Map();
function construireGraphe(pv) {
  const noeuds = []; const voisins = [];
  const parRue = new Map(); const parAv = new Map();
  for (const a of pv.AVENUES) {
    for (const r of pv.RUES) {
      if (r.x < a.x0 || r.x > a.x1 || a.z < r.z0 || a.z > r.z1) continue;
      const id = noeuds.length;
      noeuds.push({ id, x: r.x, z: a.z, rue: r.nom, av: a.nom });
      voisins.push([]);
      if (!parRue.has(r.nom)) parRue.set(r.nom, []);
      parRue.get(r.nom).push(id);
      if (!parAv.has(a.nom)) parAv.set(a.nom, []);
      parAv.get(a.nom).push(id);
    }
  }
  const relier = (liste, cle) => {
    liste.sort((p, q) => noeuds[p][cle] - noeuds[q][cle]);
    for (let i = 1; i < liste.length; i++) {
      const p = liste[i - 1]; const q = liste[i];
      const d = Math.hypot(noeuds[p].x - noeuds[q].x, noeuds[p].z - noeuds[q].z);
      voisins[p].push({ a: q, d }); voisins[q].push({ a: p, d });
    }
  };
  for (const l of parRue.values()) relier(l, "z");
  for (const l of parAv.values()) relier(l, "x");
  return { noeuds, voisins };
}
export const grapheDe = (pv = V) => { let g = GRAPHES.get(pv); if (!g) { g = construireGraphe(pv); GRAPHES.set(pv, g); } return g; };
export const GRAPHE = grapheDe(V);
const { noeuds, voisins } = GRAPHE;

export function noeudProche(lx, lz, pv = V) {
  let m = 0; let dm = Infinity;
  for (const n of grapheDe(pv).noeuds) {
    const d = (n.x - lx) ** 2 + (n.z - lz) ** 2;
    if (d < dm) { dm = d; m = n.id; }
  }
  return m;
}
// A* (le graphe est tout petit : ~56 carrefours)
export function itineraire(de, vers, pv = V) {
  const { noeuds, voisins } = grapheDe(pv);
  if (de === vers) return [de];
  const g = new Map([[de, 0]]); const pere = new Map(); const ouvert = new Set([de]); const f = new Map([[de, 0]]);
  const h = (i) => Math.hypot(noeuds[i].x - noeuds[vers].x, noeuds[i].z - noeuds[vers].z);
  while (ouvert.size) {
    let cur = -1; let fm = Infinity;
    for (const i of ouvert) { const v = f.get(i); if (v < fm) { fm = v; cur = i; } }
    if (cur === vers) {
      const chemin = [cur];
      while (pere.has(chemin[0])) chemin.unshift(pere.get(chemin[0]));
      return chemin;
    }
    ouvert.delete(cur);
    for (const { a, d } of voisins[cur]) {
      const ng = g.get(cur) + d;
      if (ng < (g.get(a) ?? Infinity)) { pere.set(a, cur); g.set(a, ng); f.set(a, ng + h(a)); ouvert.add(a); }
    }
  }
  return [de];
}
// le point de chaussee le plus proche d'un point local (l'axe de la rue)
export function surAxe(lx, lz, pv = V) {
  let best = null; let dm = Infinity;
  for (const r of pv.RUES) {
    const z = Math.max(r.z0, Math.min(r.z1, lz));
    const d = Math.abs(lx - r.x);
    if (d < dm) { dm = d; best = { x: r.x, z }; }
  }
  for (const a of pv.AVENUES) {
    const x = Math.max(a.x0, Math.min(a.x1, lx));
    const d = Math.abs(lz - a.z);
    if (d < dm) { dm = d; best = { x, z: a.z }; }
  }
  return best || { x: lx, z: lz };
}
// la route a suivre de (lx, lz) vers (tx, tz) : une liste de points (locaux) le long des axes des rues
export function routeVers(lx, lz, tx, tz, pv = V) {
  const { noeuds } = grapheDe(pv);
  const a = noeudProche(lx, lz, pv); const b = noeudProche(tx, tz, pv);
  const p = itineraire(a, b, pv).map((i) => ({ x: noeuds[i].x, z: noeuds[i].z }));
  const fin = surAxe(tx, tz, pv);
  // le premier carrefour est parfois derriere : on le saute si on est deja entre lui et le suivant
  if (p.length >= 2) {
    const [p0, p1] = [p[0], p[1]];
    const dx = p1.x - p0.x; const dz = p1.z - p0.z;
    const t = ((lx - p0.x) * dx + (lz - p0.z) * dz) / (dx * dx + dz * dz || 1);
    if (t > 0.05 && t < 1 && Math.abs((lx - p0.x) * dz - (lz - p0.z) * dx) / Math.hypot(dx, dz) < 12) p.shift();
  }
  p.push(fin);
  return p;
}
export const nomRue = (lx, lz, pv = V) => pv.voieDe(lx, lz)?.nom || "la ville";
// un point de chaussee a `dist` metres devant un cap, en suivant la route (pour poser un barrage ou une herse)
export function devantSurRoute(lx, lz, cap, dist, pv = V) {
  const route = routeVers(lx, lz, lx + Math.sin(cap) * dist, lz + Math.cos(cap) * dist, pv);
  return route[route.length - 1];
}
// l'orientation d'un barrage : en travers de la rue (perpendiculaire a l'axe de la chaussee)
export function capEnTravers(lx, lz, pv = V) {
  const v = pv.voieDe(lx, lz);
  return v && v.sens === "ns" ? Math.PI / 2 : 0;          // sens nord-sud : voiture tournee d'est en ouest
}

// ---------------------------------------------------------------- les degats et les issues
// l'etat d'un vehicule d'apres ses points de degats (0 neuf .. 100 detruit)
export function etatVehicule(degats) {
  if (degats >= 100) return "detruit";
  if (degats >= 82) return "flammes";
  if (degats >= 55) return "fumee";
  if (degats >= 30) return "abime";
  return "sain";
}
export const portieresOuvertes = (degats) => degats >= 70;
// BUSTED : ce qu'on perd (l'amende reste modeste : 400 F par etoile, 10 % de l'argent au plus 4000 F) + le butin
export function amendeBusted(etoiles, argent) {
  return Math.max(0, Math.min(Math.floor(argent), 400 * etoiles, Math.max(500, Math.floor(argent * 0.1)), 4000));
}
// ECHAPPE : une prime d'XP seulement (pas d'argent facile : le butin est deja la recompense)
export const xpEchappe = (etoiles, duree) => Math.min(260, 30 * etoiles + Math.floor(duree / 5000) * 2);
// un controle : combien de temps avant la premiere sommation ; la radio de la police (messages courts)
export const RADIO = {
  vu: (rue, dir) => `Suspect repéré ${rue}, direction ${dir}.`,
  perdu: (rue) => `Contact perdu près de ${rue}. Ratissage en cours.`,
  helico: () => "Hélicoptère en route, projecteur allumé.",
  barrage: (rue) => `Barrage en place sur ${rue}.`,
  herse: (rue) => `Herses déployées sur ${rue}.`,
  camions: () => "Camions d’intervention engagés !",
  pit: () => "Manœuvre PIT, on le pousse !",
  controle: () => "Contrôle de police ! Rangez-vous sur le côté !",
  retrait: () => "Assez d’agents sur place : les unités se retirent.",
  tirs: () => "Tirs de sommation. Visez les pneus.",
  corps: () => "Feu autorisé sur le véhicule.",
  arret: () => "Suspect arrêté. Fin de l’opération.",
};
export function pointCardinal(cap) {
  const a = ((cap % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return ["sud", "sud-ouest", "ouest", "nord-ouest", "nord", "nord-est", "est", "sud-est"][Math.round(a / (Math.PI / 4)) % 8];
}

// plonger : dans la lagune ou en mer (hors bateau) la police ne suit pas
export function dansEau(lx, lz, pv = V) {
  if (lx < V.BORD_LAGUNE - 3) return true;
  if (lz >= V.RIVAGE + 2 && !pv.ponton(lx, lz) && !pv.ILES.some((i) => (pv.hauteurIle(i, lx, lz) ?? -1) >= 0)) return true;
  return false;
}
export const dansGarage = (lx, lz, pv = V) => { const g = pv.lieu("garage"); return Boolean(g) && lx > g.x0 && lx < g.x1 && lz > g.z0 && lz < g.z1; };
