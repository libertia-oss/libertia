// Le trajet du repere (GPS) sur la ville neuve : il SUIT LES ROUTES de la carte du pays au lieu d'une ligne droite.
// Un graphe est fait des routes (points lisses de la carte, en coordonnees LOCALES de la ville) ; deux routes se rejoignent quand leurs points se
// touchent (carrefour). Depuis l'ancienne ville le trajet passe par la sortie (bout du boulevard) puis la chaussee. Pur, sans navigateur.
import { courbe } from "../lib/jeux/cartes/generateurs.js";

const JOINT = 12;            // m : deux points de routes differentes a moins de JOINT se rejoignent (carrefour)
const PONT = 300;            // m : deux morceaux de reseau separes de moins de PONT sont relies (la route finit pres des rues d'une ville)
const ATTACHE = 160;        // m : plus loin que ca d'une route, pas de trajet par la route (ligne droite)

export function creerReseau(routes, ancre, sortie = null, villes = []) {
  const noeuds = [];                                  // { x, z, adj: [[j, d]] }
  const grille = new Map(); const C = JOINT;
  const cle = (x, z) => `${Math.floor(x / C)},${Math.floor(z / C)}`;
  const ajouter = (x, z) => { const n = { x, z, adj: [] }; noeuds.push(n); const k = cle(x, z); (grille.get(k) || grille.set(k, []).get(k)).push(noeuds.length - 1); return noeuds.length - 1; };
  const lier = (a, b) => { const d = Math.hypot(noeuds[a].x - noeuds[b].x, noeuds[a].z - noeuds[b].z); noeuds[a].adj.push([b, d]); noeuds[b].adj.push([a, d]); };
  // les rues des villes neuves (segments [ax, az, bx, bz, l] et lignes de points), redecoupees tous les 6 m pour que les carrefours se touchent
  const decoupe = (pts) => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); const n = Math.max(1, Math.ceil(L / 6)); for (let k = 0; k < n; k++) o.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k / n, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k / n]); } o.push(pts[pts.length - 1]); return o; };
  const toutes = [...routes];
  for (const v of villes) { for (const q of v.rues || []) toutes.push({ ligne: decoupe([[q[0], q[1]], [q[2], q[3]]]) }); for (const li of v.lignes || []) toutes.push({ ligne: decoupe(li) }); }
  toutes.forEach((ro, r) => {
    const ligne = ro.ligne || courbe(ro.pts, 6);
    let prec = -1;
    for (const [x, z] of ligne) {
      const i = ajouter(x - ancre.x, z - ancre.z); noeuds[i].r = r;
      if (prec >= 0) lier(prec, i);
      prec = i;
    }
  });
  // carrefours : les points de deux routes voisines se rejoignent
  noeuds.forEach((n, i) => {
    const gx = Math.floor(n.x / C); const gz = Math.floor(n.z / C);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of grille.get(`${gx + dx},${gz + dz}`) || []) {
      if (j <= i || noeuds[j].r === n.r) continue;
      if (Math.hypot(noeuds[j].x - n.x, noeuds[j].z - n.z) <= JOINT) lier(i, j);
    }
  });
  // morceaux separes (une route nationale qui s'arrete a 100 m des rues d'une ville) : on relie les deux points les plus proches, s'ils sont a moins de PONT
  const comp = new Int32Array(noeuds.length).fill(-1); let nc = 0;
  for (let i = 0; i < noeuds.length; i++) { if (comp[i] >= 0) continue; const pile = [i]; comp[i] = nc; while (pile.length) { const k = pile.pop(); for (const [j] of noeuds[k].adj) if (comp[j] < 0) { comp[j] = nc; pile.push(j); } } nc++; }
  for (let essai = 0; essai < nc; essai++) {
    let m = null;
    for (let i = 0; i < noeuds.length; i++) for (let j = i + 1; j < noeuds.length; j++) { if (comp[i] === comp[j]) continue; const d = Math.hypot(noeuds[i].x - noeuds[j].x, noeuds[i].z - noeuds[j].z); if (d <= PONT && (!m || d < m.d)) m = { d, i, j }; }
    if (!m) break;
    lier(m.i, m.j); const de = comp[m.j]; const vers = comp[m.i]; for (let k = 0; k < comp.length; k++) if (comp[k] === de) comp[k] = vers;
  }
  const res = { noeuds, grille, sortie: null };
  // la sortie de l'ancienne ville : reliee au debut de la chaussee (le noeud de route le plus proche)
  if (sortie) { const i = ajouter(sortie.x, sortie.z); res.sortie = i; const p = plusProche(res, sortie.x, sortie.z, 400, i); if (p) lier(i, p.i); }
  return res;
}

function plusProche(res, x, z, max, sauf = -1) {
  let m = null;
  for (let i = 0; i < res.noeuds.length; i++) { if (i === sauf) continue; const n = res.noeuds[i]; const d = Math.hypot(n.x - x, n.z - z); if (d <= max && (!m || d < m.d)) m = { i, d }; }
  return m;
}

// trajet de a={x,z} a b={x,z} (locaux) : liste de points [x,z], ou null s'il n'y a pas de route utile (le dessin retombe sur la ligne droite)
export function itineraire(res, a, b, { vieille = false } = {}) {
  if (!res || !res.noeuds.length) return null;
  const debut = vieille && res.sortie !== null ? { i: res.sortie, d: Math.hypot(res.noeuds[res.sortie].x - a.x, res.noeuds[res.sortie].z - a.z) } : plusProche(res, a.x, a.z, ATTACHE);
  const fin = plusProche(res, b.x, b.z, ATTACHE);
  if (!debut || !fin) return null;
  const n = res.noeuds.length; const dist = new Float64Array(n).fill(Infinity); const pere = new Int32Array(n).fill(-1);
  const tas = [[0, debut.i]]; dist[debut.i] = 0;
  const monter = (k) => { while (k > 0) { const p = (k - 1) >> 1; if (tas[p][0] <= tas[k][0]) break; [tas[p], tas[k]] = [tas[k], tas[p]]; k = p; } };
  const descendre = (k) => { for (;;) { let m = k; const g = 2 * k + 1; const d = g + 1; if (g < tas.length && tas[g][0] < tas[m][0]) m = g; if (d < tas.length && tas[d][0] < tas[m][0]) m = d; if (m === k) break; [tas[m], tas[k]] = [tas[k], tas[m]]; k = m; } };
  while (tas.length) {
    const [dc, i] = tas[0]; const dernier = tas.pop(); if (tas.length) { tas[0] = dernier; descendre(0); }
    if (dc > dist[i]) continue;
    if (i === fin.i) break;
    for (const [j, w] of res.noeuds[i].adj) { const nd = dc + w; if (nd < dist[j]) { dist[j] = nd; pere[j] = i; tas.push([nd, j]); monter(tas.length - 1); } }
  }
  if (!Number.isFinite(dist[fin.i])) return null;
  const chemin = [];
  for (let i = fin.i; i !== -1; i = pere[i]) chemin.push([res.noeuds[i].x, res.noeuds[i].z]);
  chemin.reverse();
  return [[a.x, a.z], ...chemin, [b.x, b.z]];
}
