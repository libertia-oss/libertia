// Les briques communes des CARTES de pays (donnees pures, aucun import) : une grille tournee, un anneau, un fjord, des lacets, un ovale...
// Chaque pays les assemble differemment (voir cartes/<pays>.js) ; les villes ne se ressemblent donc pas. Sorties en coordonnees du pays
// (metres, x vers l'est, z vers le sud). Un « bloc » est un polygone [[x,z]...] avec une hauteur (m) et un genre (couleur du quartier).
export const graine = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const rad = (d) => (d * Math.PI) / 180;

export const cercle = (cx, cz, r, n = 40) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, cz + Math.sin((i / n) * Math.PI * 2) * r]);
export const ovale = (cx, cz, rx, rz, angle = 0, n = 48) => { const a = rad(angle); return Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; const x = Math.cos(t) * rx; const z = Math.sin(t) * rz; return [cx + x * Math.cos(a) - z * Math.sin(a), cz + x * Math.sin(a) + z * Math.cos(a)]; }); };
export const rect = (cx, cz, w, d, rot = 0) => { const c = Math.cos(rot); const s = Math.sin(rot); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]); };
export const dansPoly = (x, z, poly) => { let d = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i]; const [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) d = !d; } return d; };
export const centreDe = (poly) => [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];

// une bande (fjord, riviere, canyon) autour d'une ligne : un polygone de largeur donnee (ou variable : larg(i) en metres)
export function bande(pts, larg) {
  const g = []; const d = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const nx = -(b[1] - a[1]) / l; const nz = (b[0] - a[0]) / l;
    const w = (typeof larg === "function" ? larg(i) : larg) / 2;
    g.push([pts[i][0] + nx * w, pts[i][1] + nz * w]); d.push([pts[i][0] - nx * w, pts[i][1] - nz * w]);
  }
  return [...g, ...d.reverse()];
}
// une ligne qui monte en lacets : de a vers b, `n` virages d'amplitude `amp` (metres)
export function lacets(a, b, n, amp) {
  const pts = [a]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const ux = (b[0] - a[0]) / L; const uz = (b[1] - a[1]) / L;
  for (let i = 1; i <= n * 2; i++) { const t = i / (n * 2 + 1); const s = i % 2 ? 1 : -1; pts.push([a[0] + ux * L * t - uz * amp * s, a[1] + uz * L * t + ux * amp * s]); }
  pts.push(b); return pts;
}

// une grille tournee de blocs dans une forme : `dans(x,z)` dit si un point est dans la ville. `saute(i,j)` retire un bloc (parc, place).
// Renvoie { rues:[[x0,z0,x1,z1,l]], blocs:[{poly,h,genre,i,j}] }.
export function grille({ cx, cz, angle = 0, pas = 50, rue = 9, n = 12, dans, hauteur = () => 8, genre = "ville", saute = null, grandeRue = 0, graineV = 1, forme = 0.82 }) {
  const rues = []; const blocs = []; const r = graine(graineV);
  const a = rad(angle); const ca = Math.cos(a); const sa = Math.sin(a);
  const xz = (u, v) => [cx + u * ca - v * sa, cz + u * sa + v * ca];
  for (let k = -n; k <= n; k++) {
    const t = (k - 0.5) * pas; const large = grandeRue && k % grandeRue === 0;
    for (let m = -n; m < n; m++) {
      const u0 = m * pas; const u1 = (m + 1) * pas; const mid = (u0 + u1) / 2;
      const [x0, z0] = xz(u0, t); const [x1, z1] = xz(u1, t);
      if (dans(...xz(mid, t))) rues.push([x0, z0, x1, z1, large ? rue * 1.6 : rue]);
      const [p0, q0] = xz(t, u0); const [p1, q1] = xz(t, u1);
      if (dans(...xz(t, mid))) rues.push([p0, q0, p1, q1, large ? rue * 1.6 : rue]);
    }
  }
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    const [x, z] = xz(i * pas, j * pas);
    if (!dans(x, z)) continue;
    if (saute && saute(i, j)) continue;
    const w = (pas - rue - 4) * (forme + (1 - forme) * r()); const d = (pas - rue - 4) * (forme + (1 - forme) * r());
    blocs.push({ poly: rect(x, z, w, d, a), h: Math.max(3, Math.round(hauteur(x, z, r))), genre, i, j });
  }
  return { rues, blocs };
}

// un anneau de blocs autour d'un centre (ville en etoile) : renvoie { anneaux:[polylignes], rues, blocs } ; irregulier (rayons et anneaux bruites)
export function radial({ cx, cz, place = 45, anneaux = [95, 160, 220, 270], rayons = 9, hauteur = () => 8, genre = "ville", graineV = 1, jardins = 0.12 }) {
  const r = graine(graineV); const rues = []; const blocs = []; const lignes = [];
  const ang = Array.from({ length: rayons }, (_, i) => ((i + (r() - 0.5) * 0.4) / rayons) * Math.PI * 2);
  const bornes = [place + 8, ...anneaux];
  const P = (rr, aa) => [cx + Math.cos(aa) * rr, cz + Math.sin(aa) * rr];
  for (const rr of anneaux) lignes.push(Array.from({ length: 49 }, (_, i) => P(rr + Math.sin(i * 0.9 + rr) * 3, (i / 48) * Math.PI * 2)));
  for (const a of ang) rues.push([...P(place, a), ...P(anneaux[anneaux.length - 1] + 8, a), 11]);
  for (let b = 0; b < bornes.length - 1; b++) for (let i = 0; i < rayons; i++) {
    const a0 = ang[i] + 0.05; const a1 = ang[(i + 1) % rayons] + (i === rayons - 1 ? Math.PI * 2 : 0) - 0.05;
    const r0 = bornes[b] + 6; const r1 = bornes[b + 1] - 6; const poly = [];
    for (let s = 0; s <= 6; s++) poly.push(P(r1, a0 + ((a1 - a0) * s) / 6));
    for (let s = 6; s >= 0; s--) poly.push(P(r0, a0 + ((a1 - a0) * s) / 6));
    const [mx, mz] = P((r0 + r1) / 2, (a0 + a1) / 2); const jardin = b > 0 && r() < jardins;
    blocs.push({ poly, h: jardin ? 0 : Math.max(3, Math.round(hauteur(mx, mz, r))), genre: jardin ? "parc" : genre });
  }
  return { rues, blocs, lignes };
}

// des maisons posees en terrasses le long d'une pente : rangees paralleles (angle), espacees de `esp` ; `dans` filtre
export function terrasses({ cx, cz, angle = 0, largeur = 400, rangs = 8, esp = 30, taille = 14, dans, hauteur = () => 6, genres = ["bois"], graineV = 1 }) {
  const r = graine(graineV); const a = rad(angle); const blocs = []; const rues = [];
  const xz = (u, v) => [cx + u * Math.cos(a) - v * Math.sin(a), cz + u * Math.sin(a) + v * Math.cos(a)];
  for (let k = 0; k < rangs; k++) {
    const v = (k - rangs / 2) * esp;
    const [x0, z0] = xz(-largeur / 2, v + esp / 2); const [x1, z1] = xz(largeur / 2, v + esp / 2);
    if (dans(...xz(0, v))) rues.push([x0, z0, x1, z1, 6]);
    for (let u = -largeur / 2; u < largeur / 2; u += taille + 3 + r() * 5) {
      const [x, z] = xz(u, v); if (!dans(x, z)) continue;
      const w = taille * (0.7 + 0.5 * r()); blocs.push({ poly: rect(x, z, w, taille * 0.8, a), h: Math.round(hauteur(x, z, r)), genre: genres[Math.floor(r() * genres.length)] });
    }
  }
  return { rues, blocs };
}

// ---------------------------------------------------------------- courbes, lots, terrains libres (partages carte / 3D / verification)
// une courbe de Catmull-Rom echantillonnee tous les `pas` metres (les routes de la carte en image et du monde 3D)
export function courbe(pts, pas = 4) {
  if (pts.length < 2) return pts.slice();
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[i + 2] || p2;
    const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); const n = Math.max(1, Math.ceil(L / pas));
    for (let k = 0; k < n; k++) {
      const t = k / n; const t2 = t * t; const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
export const distSegment = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax; const dz = bz - az; const L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
export const distPolygone = (x, z, poly) => { let d = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, distSegment(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1])); return d; };
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// un point a la fraction t (0..1) le long d'une polyligne
function pointLe(ligne, t) {
  const L = []; let tot = 0; for (let i = 0; i < ligne.length - 1; i++) { const d = Math.hypot(ligne[i + 1][0] - ligne[i][0], ligne[i + 1][1] - ligne[i][1]); L.push(d); tot += d; }
  let s = Math.max(0, Math.min(1, t)) * tot; for (let i = 0; i < L.length; i++) { if (s <= L[i] || i === L.length - 1) return lerp2(ligne[i], ligne[i + 1], L[i] ? s / L[i] : 0); s -= L[i]; }
  return ligne[ligne.length - 1];
}
const longueur = (l) => l.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
// un bloc (polygone) decoupe en lots de 14 a 24 m de facade, avec un passage de 2,4 m entre deux lots. Renvoie [{ poly, cx, cz, aire }].
export function lotir(bloc) {
  const p = bloc.poly; const lots = [];
  const mettre = (poly) => { const c = centreDe(poly); const aire = Math.abs(poly.reduce((a, q, i) => { const n = poly[(i + 1) % poly.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0) / 2); if (aire > 40) lots.push({ poly, cx: c[0], cz: c[1], aire }); };
  const reduire = (poly, e) => { const c = centreDe(poly); return poly.map(([x, z]) => { const d = Math.hypot(x - c[0], z - c[1]) || 1; return [x - ((x - c[0]) / d) * e, z - ((z - c[1]) / d) * e]; }); };
  if (p.length === 4) {                                                       // un rectangle (grille)
    const L = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]); const D = Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]);
    const nu = L > 52 ? 3 : L > 26 ? 2 : 1; const nv = D > 52 ? 3 : D > 26 ? 2 : 1;
    const at = (u, v) => [p[0][0] + (p[1][0] - p[0][0]) * u + (p[3][0] - p[0][0]) * v, p[0][1] + (p[1][1] - p[0][1]) * u + (p[3][1] - p[0][1]) * v];
    for (let a = 0; a < nu; a++) for (let c = 0; c < nv; c++) mettre(reduire([at(a / nu, c / nv), at((a + 1) / nu, c / nv), at((a + 1) / nu, (c + 1) / nv), at(a / nu, (c + 1) / nv)], 2.2));
    return lots;
  }
  const m = p.length / 2; const ext = p.slice(0, m); const int = p.slice(m).reverse();       // un secteur d'anneau : arc exterieur, arc interieur
  const arc = longueur(ext); const prof = Math.hypot(ext[0][0] - int[0][0], ext[0][1] - int[0][1]);
  const nu = Math.max(1, Math.round(arc / 19)); const nv = prof > 40 ? 2 : 1;
  for (let a = 0; a < nu; a++) for (let c = 0; c < nv; c++) {
    const e0 = pointLe(ext, a / nu); const e1 = pointLe(ext, (a + 1) / nu); const i0 = pointLe(int, a / nu); const i1 = pointLe(int, (a + 1) / nu);
    mettre(reduire([lerp2(e0, i0, c / nv), lerp2(e1, i1, c / nv), lerp2(e1, i1, (c + 1) / nv), lerp2(e0, i0, (c + 1) / nv)], 3.4));
  }
  return lots;
}
export const rectDe = (cx, cz, w, d, a = 0) => rect(cx, cz, w, d, a);
