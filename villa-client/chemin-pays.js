// Le chemin a pied sur la carte du pays (O1) : l'ancienne ville a sa grille de marche (collisions.js), pas la carte du pays : « Aller a... » y
// rendait `null` et la marche ne partait pas. Ici un A* sur des cases de 2 m, evaluees a la demande (jamais toute la carte) avec les memes
// regles que le jeu (`libre` du joueur, pas d'eau profonde), puis le trajet est raccourci en lignes droites libres.
// Donnees pures : on passe { libre(x, z, r), eau(x, z), ligneLibre(a, b) } ; le banc outils/essai_arrivees.mjs s'en sert aussi.
const CASE = 1;
const R = 0.4;
const MAX_TOURS = 1200000;          // au plus : une marche de plusieurs centaines de metres autour des batiments
const MARGE = 300;                 // m de chaque cote du depart et de l'arrivee

export function cheminPays({ libre, eau, ligneLibre }, de, vers) {
  const x0 = Math.min(de.x, vers.x) - MARGE; const z0 = Math.min(de.z, vers.z) - MARGE;
  const nx = Math.ceil((Math.max(de.x, vers.x) + MARGE - x0) / CASE); const nz = Math.ceil((Math.max(de.z, vers.z) + MARGE - z0) / CASE);
  if (nx * nz > 4e6) return null;
  const centre = (i, j) => ({ x: x0 + (i + 0.5) * CASE, z: z0 + (j + 0.5) * CASE });
  const cache = new Int8Array(nx * nz);        // 0 inconnu, 1 libre, 2 bloque
  const ok = (i, j) => {
    if (i < 0 || j < 0 || i >= nx || j >= nz) return false;
    const k = j * nx + i; if (cache[k]) return cache[k] === 1;
    const c = centre(i, j); const bon = libre(c.x, c.z, R) && !eau(c.x, c.z);
    cache[k] = bon ? 1 : 2; return bon;
  };
  const caseDe = (p) => [Math.floor((p.x - x0) / CASE), Math.floor((p.z - z0) / CASE)];
  // la case libre la plus proche (le depart ou l'arrivee peut etre contre un mur, dans un massif...)
  const proche = (i0, j0, rayon) => {
    if (ok(i0, j0)) return [i0, j0];
    let m = null;
    for (let r = 1; r <= rayon; r++) {
      for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !ok(i0 + di, j0 + dj)) continue;
        const d = Math.hypot(di, dj); if (!m || d < m[2]) m = [i0 + di, j0 + dj, d];
      }
      if (m) return m;
    }
    return null;
  };
  const a = proche(...caseDe(de), 4); const b = proche(...caseDe(vers), 6);
  if (!a || !b) return null;
  const n = nx * nz; const g = new Float32Array(n).fill(Infinity); const venu = new Int32Array(n).fill(-1); const ferme = new Uint8Array(n);
  const tas = [];
  const pousser = (k, f) => { tas.push([f, k]); let i = tas.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (tas[p][0] <= tas[i][0]) break; [tas[p], tas[i]] = [tas[i], tas[p]]; i = p; } };
  const tirer = () => { const haut = tas[0]; const fin = tas.pop(); if (tas.length) { tas[0] = fin; let i = 0; for (;;) { const l = 2 * i + 1; const r = l + 1; let m = i; if (l < tas.length && tas[l][0] < tas[m][0]) m = l; if (r < tas.length && tas[r][0] < tas[m][0]) m = r; if (m === i) break; [tas[m], tas[i]] = [tas[i], tas[m]]; i = m; } } return haut; };
  const h = (i, j) => { const dx = Math.abs(i - b[0]); const dz = Math.abs(j - b[1]); return (dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz)); };
  const depart = a[1] * nx + a[0]; const cible = b[1] * nx + b[0];
  g[depart] = 0; pousser(depart, h(a[0], a[1]));
  let tours = 0; let trouve = false;
  while (tas.length && tours++ < MAX_TOURS) {
    const [, k] = tirer();
    if (k === cible) { trouve = true; break; }
    if (ferme[k]) continue;
    ferme[k] = 1;
    const i = k % nx; const j = (k / nx) | 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const ii = i + di; const jj = j + dj; if (!ok(ii, jj)) continue;
      if (di && dj && !(ok(i + di, j) && ok(i, j + dj))) continue;          // pas de coin coupe
      const kk = jj * nx + ii; const c = g[k] + (di && dj ? Math.SQRT2 : 1);
      if (c < g[kk]) { g[kk] = c; venu[kk] = k; pousser(kk, c + h(ii, jj)); }
    }
  }
  if (!trouve) return null;
  const points = [];
  for (let k = cible; k !== -1 && k !== depart; k = venu[k]) points.push(centre(k % nx, (k / nx) | 0));
  points.reverse();
  // l'arrivee exacte (si elle est libre) remplace le centre de la derniere case
  if (libre(vers.x, vers.z, R) && !eau(vers.x, vers.z)) points.push({ x: vers.x, z: vers.z });
  // raccourci : le plus loin possible en ligne droite libre
  const lisse = []; let cur = { x: de.x, z: de.z }; let i = 0;
  while (i < points.length) { let j = points.length - 1; while (j > i && !ligneLibre(cur, points[j])) j--; lisse.push(points[j]); cur = points[j]; i = j + 1; }
  return lisse;
}
