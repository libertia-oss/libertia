// Marcher dans la villa sans traverser les murs, aller la ou l'on clique (A*), et savoir a quelle
// hauteur poser les pieds (rampes du skatepark, ring, piste de danse) ou si l'on nage.
// Aucune dependance a three.js : le banc d'essai (node) s'en sert tel quel.

const R_JOUEUR = 0.32;
const CASE = 4; // cote des cases du tri spatial (m)

export function hauteurRampe(r, x, z) {
  // une ile : un sommet, du sable, une plage qui descend dans l'eau (r.x, r.z : le centre ; r.rLand, r.rSand, r.pic)
  if (r.type === "ile") {
    const d = Math.hypot(x - r.x, z - r.z);
    if (d >= r.rSand) return null;
    const pl = r.plateau || 0;
    if (d <= pl) return r.pic;
    if (d <= r.rLand) { const k = (d - pl) / (r.rLand - pl); return 0.25 + (r.pic - 0.25) * (1 - k * k); }
    return 0.25 - ((d - r.rLand) / (r.rSand - r.rLand)) * 1.15;
  }
  const c = Math.cos(r.rot);
  const s = Math.sin(r.rot);
  const dx = x - r.x;
  const dz = z - r.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  if (Math.abs(lx) > r.l / 2 || Math.abs(lz) > r.p / 2) return null;
  if (r.type === "estrade") return r.h;
  // une pente douce le long de l'axe x local (une plage qui descend dans l'eau) : r.h0 a l'ouest, r.h1 a l'est
  if (r.type === "pente") return r.h0 + (r.h1 - r.h0) * ((lx + r.l / 2) / r.l);
  if (r.type === "banc") return r.h * ((r.p / 2 - lz) / r.p);
  if (r.type === "funbox") {
    const haut = r.p / 2 - r.pente;
    const d = Math.abs(lz);
    return d <= haut ? r.h : r.h * ((r.p / 2 - d) / r.pente);
  }
  if (r.type === "quart") {
    const d = r.p / 2 - lz;
    const R = r.r;
    const y = R - Math.sqrt(Math.max(0, R * R - Math.min(d, R) ** 2));
    return d < R ? Math.min(r.h, y) : r.h;
  }
  return null;
}

// Le bord de la carte vu d'un point (x, z) : la distance au bord le plus proche et la direction qui mene dehors (vecteur unitaire).
// « zones » : les rectangles { x0, x1, z0, z1 } ou l'on peut etre (la ville ; la villa et le circuit). Un cote de rectangle qui donne
// sur un AUTRE rectangle (le portail de la villa vers le circuit) n'est pas un bord. Rend null si le point n'est dans aucune zone.
// Pur et sans three.js : c'est la mesure que le banc d'essai (node) et frontiere.js partagent.
export function bordDe(zones, x, z) {
  const dans = (px, pz) => zones.some((e) => px > e.x0 && px < e.x1 && pz > e.z0 && pz < e.z1);
  if (!Number.isFinite(x) || !Number.isFinite(z) || !dans(x, z)) return null;
  let meilleur = null;
  for (const e of zones) {
    if (!(x > e.x0 && x < e.x1 && z > e.z0 && z < e.z1)) continue;
    const cotes = [[x - e.x0, -1, 0, e.x0 - 0.5, z], [e.x1 - x, 1, 0, e.x1 + 0.5, z], [z - e.z0, 0, -1, x, e.z0 - 0.5], [e.z1 - z, 0, 1, x, e.z1 + 0.5]];
    for (const [d, nx, nz, px, pz] of cotes) {
      if (meilleur && d >= meilleur.d) continue;
      if (dans(px, pz)) continue;                  // ce cote donne sur une autre zone : on peut passer
      meilleur = { d, nx, nz };
    }
  }
  return meilleur;
}

export class Collisions {
  constructor(plan) {
    this.plan = plan;
    this.limites = plan.limites;
    this.enPlus = [];                 // zones hors de la villa ou l'on peut marcher (le circuit)
    this.mondes = [];                 // d'autres mondes (la ville) : leurs propres collisions, des qu'on y est
    this.dynamiques = [];             // les vehicules qui bougent ou se garent (voitures garees, vehicules des autres) : rectangles { x, z, rot, l, p }
    this.blocs = null;                // les maisons construites bloc par bloc (la ville) : { libre, hauteur }
    // Portes fermees par defaut : le salon VIP (enigmes resolues) et le pavillon prive (invites du Fondateur).
    this.portes = (plan.portes || []).map((d) => ({
      id: d.id, forme: "rect", x: d.x, z: d.z, rot: 0,
      l: d.axe === "x" ? 0.3 : d.largeur + 0.2, p: d.axe === "x" ? d.largeur + 0.2 : 0.3,
    }));
    this.ouvertes = new Set();
    // Tri spatial : chaque mur et chaque obstacle est range dans les cases qu'il touche.
    this.cases = new Map();
    const ranger = (o, x0, x1, z0, z1) => {
      for (let i = Math.floor(x0 / CASE); i <= Math.floor(x1 / CASE); i++) {
        for (let j = Math.floor(z0 / CASE); j <= Math.floor(z1 / CASE); j++) {
          const k = `${i},${j}`;
          if (!this.cases.has(k)) this.cases.set(k, []);
          this.cases.get(k).push(o);
        }
      }
    };
    for (const m of plan.murs) ranger({ forme: "mur", ...m }, m.x0 - 1, m.x1 + 1, m.z0 - 1, m.z1 + 1);
    for (const o of plan.obstacles) {
      const e = o.forme === "cercle" ? o.r + 1 : Math.hypot(o.l, o.p) / 2 + 1;
      ranger(o, o.x - e, o.x + e, o.z - e, o.z + e);
    }
    this.rampes = plan.rampes || [];
    this.eaux = plan.eaux || [];       // d'autres bassins ou l'on nage (la baignade de la plage)
    this.pasEau = plan.pasEau || [];   // dans une zone d'eau : ce qui n'est PAS de l'eau (pontons, plage du port)
    this.eau = plan.piscine
      ? { x0: plan.piscine.x - plan.piscine.largeur / 2, x1: plan.piscine.x + plan.piscine.largeur / 2, z0: plan.piscine.z - plan.piscine.profondeur / 2, z1: plan.piscine.z + plan.piscine.profondeur / 2 }
      : null;
    // Grille de marche (cases de 0,4 m) pour aller la ou l'on clique en contournant les obstacles. (La ville est plus
    // petite que sa zone : la mer, au sud, n'a pas de grille, on n'y va qu'au clavier, en bateau ou a la nage.)
    this.grille = plan.limitesGrille || this.limites;
    this.pas = plan.pas || 0.4;
    this.nx = Math.ceil((this.grille.x1 - this.grille.x0) / this.pas);
    this.nz = Math.ceil((this.grille.z1 - this.grille.z0) / this.pas);
    this.calculerGrille();
  }

  // Un obstacle ajoute apres coup (les appareils dessines hors de Blender) : range, puis la grille de marche recalculee.
  ajouterObstacle(o) {
    const e = o.forme === "cercle" ? o.r + 1 : Math.hypot(o.l, o.p) / 2 + 1;
    for (let i = Math.floor((o.x - e) / CASE); i <= Math.floor((o.x + e) / CASE); i++) {
      for (let j = Math.floor((o.z - e) / CASE); j <= Math.floor((o.z + e) / CASE); j++) {
        const k = `${i},${j}`;
        if (!this.cases.has(k)) this.cases.set(k, []);
        this.cases.get(k).push(o);
      }
    }
    clearTimeout(this.recalcul);
    this.recalcul = setTimeout(() => this.calculerGrille(), 0);
  }

  // Un autre monde (la ville de Soléra, loin de la villa) : ses collisions servent des qu'on est dans sa zone.
  ajouterMonde(zone, col) {
    this.mondes.push({ zone, col });
  }

  autre(x, z) {
    for (const m of this.mondes) if (x > m.zone.x0 && x < m.zone.x1 && z > m.zone.z0 && z < m.zone.z1) return m.col;
    return null;
  }

  calculerGrille() {
    // la grille ne voit que le decor fixe : les vehicules et les joueurs qui passent n'y sont pas graves
    const dyn = this.dynamiques;
    this.dynamiques = [];
    this.bloque = new Uint8Array(this.nx * this.nz);
    for (let i = 0; i < this.nx; i++) {
      for (let j = 0; j < this.nz; j++) {
        const x = this.grille.x0 + (i + 0.5) * this.pas;
        const z = this.grille.z0 + (j + 0.5) * this.pas;
        this.bloque[j * this.nx + i] = this.libre(x, z, R_JOUEUR + 0.05) ? 0 : 1;
      }
    }
    this.dynamiques = dyn;
    // les cases reliees a l'entree par des passages (portes fermees comprises) : un joueur degage d'un creux n'est
    // jamais repose dans une piece fermee (salon VIP, pavillon), meme si elle est juste derriere le mur
    this.relie = new Uint8Array(this.nx * this.nz);
    if (!this.plan.depart) return;
    const [i0, j0] = this.caseDe(this.plan.depart.x, this.plan.depart.z);
    const ok = (i, j) => i >= 0 && j >= 0 && i < this.nx && j < this.nz && !this.bloque[j * this.nx + i];
    const depart = this.plusProche(i0, j0, ok);
    if (!depart) return;
    const file = [depart[1] * this.nx + depart[0]];
    this.relie[file[0]] = 1;
    while (file.length) {
      const k = file.pop();
      const i = k % this.nx;
      const j = (k / this.nx) | 0;
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          if ((!di && !dj) || !ok(i + di, j + dj)) continue;
          if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue;
          const nk = (j + dj) * this.nx + i + di;
          if (!this.relie[nk]) { this.relie[nk] = 1; file.push(nk); }
        }
      }
    }
  }

  ouvrir(id, ouvert) {
    if (this.ouvertes.has(id) === Boolean(ouvert)) return;
    if (ouvert) this.ouvertes.add(id); else this.ouvertes.delete(id);
    this.calculerGrille();
  }

  ouvrirVIP(ouvert) {
    this.ouvrir("vip", ouvert);
  }

  static touche(o, x, z, r) {
    if (o.forme === "mur") {
      const px = Math.max(o.x0, Math.min(x, o.x1));
      const pz = Math.max(o.z0, Math.min(z, o.z1));
      return (x - px) ** 2 + (z - pz) ** 2 < r * r;
    }
    if (o.forme === "cercle") return (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + r) ** 2;
    const c = Math.cos(o.rot);
    const s = Math.sin(o.rot);
    const dx = x - o.x;
    const dz = z - o.z;
    const lx = dx * c - dz * s; // inverse de la rotation three.js autour de Y
    const lz = dx * s + dz * c;
    const px = Math.max(-o.l / 2, Math.min(lx, o.l / 2));
    const pz = Math.max(-o.p / 2, Math.min(lz, o.p / 2));
    return (lx - px) ** 2 + (lz - pz) ** 2 < r * r;
  }

  // « y » : la hauteur des pieds (ou du bas d'un vehicule) ; un obstacle bas (« h », une voiture garee) se franchit
  // par-dessus quand on saute assez haut.
  libre(x, z, r = R_JOUEUR, y = 0) {
    const o = this.autre(x, z);
    if (o) return o.libre(x, z, r, y);
    if (this.blocs && !this.blocs.libre(x, z, r)) return false;
    const L = this.limites;
    if (!(x > L.x0 + r && x < L.x1 - r && z > L.z0 + r && z < L.z1 - r)) {
      // hors de la villa : seulement dans une zone ajoutee (le circuit), sans obstacle
      return this.enPlus.some((e) => x > e.x0 + r && x < e.x1 - r && z > e.z0 + r && z < e.z1 - r);
    }
    const liste = this.cases.get(`${Math.floor(x / CASE)},${Math.floor(z / CASE)}`);
    // (un arbre ou un poteau, sans hauteur declaree, mesure 8 m : un avion ou un helico qui vole plus haut passe au-dessus)
    if (liste) for (const o of liste) if (!o.off && !((o.h ?? (o.forme === "cercle" ? 8 : undefined)) !== undefined && y > (o.h ?? 8)) && Collisions.touche(o, x, z, r)) return false;
    for (const d of this.dynamiques) if (!(d.h !== undefined && y > d.h) && Collisions.touche(d, x, z, r)) return false;
    for (const d of this.portes) if (!this.ouvertes.has(d.id) && Collisions.touche(d, x, z, r)) return false;
    return true;
  }

  // Les rectangles ou l'on peut se trouver : la villa et ses zones en plus (le circuit) ; en ville, ceux de la ville.
  zones(x, z) {
    const o = this.autre(x, z);
    if (o) return o.zones(x, z);
    return [this.limites, ...this.enPlus];
  }

  // Distance au bord de la carte et direction vers l'exterieur (voir bordDe) ; null hors de la carte.
  bord(x, z) {
    return bordDe(this.zones(x, z), x, z);
  }

  // Vrai si le point est sur la carte (villa, circuit ou ville) : le filet de securite de frontiere.js s'en sert.
  surLaCarte(x, z) {
    return bordDe(this.zones(x, z), x, z) !== null;
  }

  // Hauteur du sol sous les pieds (rampes, ring, piste) ; 0 ailleurs.
  hauteur(x, z) {
    const o = this.autre(x, z);
    if (o) return o.hauteur(x, z);
    let y = 0;
    for (const r of this.rampes) {
      const h = hauteurRampe(r, x, z);
      if (h === null) continue;
      if (r.type === "pente") return h;        // une pente descend sous le niveau de la rue (0)
      if (h > y) y = h;
    }
    if (this.blocs) y = Math.max(y, this.blocs.hauteur(x, z));
    return y;
  }

  dansLEau(x, z) {
    const o = this.autre(x, z);
    if (o) return o.dansLEau(x, z);
    if (this.blocs?.niveauEau?.(x, z) != null) return true;     // la piscine d'une maison
    const e = this.eau;
    if (e && x > e.x0 + 0.15 && x < e.x1 - 0.15 && z > e.z0 + 0.15 && z < e.z1 - 0.15) return true;
    if (!this.eaux.some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1)) return false;
    if (this.pasEau.some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1)) return false;
    // la mer est a -0,6 m (NIVEAU_EAU de bateaux.js) : sur un fond de sable (une ile, la plage qui descend, la baignade) qui reste
    // au-dessus de -1,2 m, l'eau n'a pas 60 cm : on y marche (on patauge). On ne nage que lorsque l'eau est plus profonde.
    for (const r of this.rampes) if ((r.type === "ile" || r.type === "pente") && (hauteurRampe(r, x, z) ?? -9) > -1.2) return false;
    return true;
  }

  // Le point d'un obstacle le plus proche de (x, z) (null pour une porte ouverte ou un obstacle inconnu).
  static pointProche(o, x, z) {
    if (o.forme === "mur") return { x: Math.max(o.x0, Math.min(x, o.x1)), z: Math.max(o.z0, Math.min(z, o.z1)) };
    if (o.forme === "cercle") {
      const dx = x - o.x;
      const dz = z - o.z;
      const d = Math.hypot(dx, dz) || 1e-9;
      return { x: o.x + (dx / d) * o.r, z: o.z + (dz / d) * o.r };
    }
    const c = Math.cos(o.rot);
    const s = Math.sin(o.rot);
    const dx = x - o.x;
    const dz = z - o.z;
    const px = Math.max(-o.l / 2, Math.min(dx * c - dz * s, o.l / 2));
    const pz = Math.max(-o.p / 2, Math.min(dx * s + dz * c, o.p / 2));
    return { x: o.x + px * c + pz * s, z: o.z - px * s + pz * c };
  }

  // La direction qui repousse le joueur place en (x, z) : de chaque obstacle touche vers son centre (la somme s'il y
  // en a plusieurs). Null si rien ne touche.
  normale(x, z, r = R_JOUEUR) {
    const o = this.autre(x, z);
    if (o) return o.normale(x, z, r);
    let nx = 0;
    let nz = 0;
    const liste = this.cases.get(`${Math.floor(x / CASE)},${Math.floor(z / CASE)}`) || [];
    for (const o of [...liste, ...this.dynamiques, ...this.portes.filter((d) => !this.ouvertes.has(d.id))]) {
      if (o.off || !Collisions.touche(o, x, z, r)) continue;
      const q = Collisions.pointProche(o, x, z);
      const dx = x - q.x;
      const dz = z - q.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-6) { nx += dx / d; nz += dz / d; }
    }
    const L = this.limites;
    if (!this.enPlus.some((e) => x > e.x0 && x < e.x1 && z > e.z0 && z < e.z1)) {
      if (x < L.x0 + r) nx += 1;
      if (x > L.x1 - r) nx -= 1;
      if (z < L.z0 + r) nz += 1;
      if (z > L.z1 - r) nz -= 1;
    }
    const n = Math.hypot(nx, nz);
    return n > 1e-6 ? { x: nx / n, z: nz / n } : null;
  }

  // Deplacement par petits pas (0,12 m au plus). Un pas bloque glisse le long de ce qui le bloque (on retire la part
  // du pas qui entre dans l'obstacle, meme en biais), sinon on essaie x et z separement.
  // Deja DANS un obstacle (pose par un jeu, une porte refermee, un appareil ajoute apres coup), aucun pas ne serait
  // libre et l'on resterait coince pour de bon : on en ressort d'abord, au point libre le plus proche.
  deplacer(pos, dx, dz) {
    const o = this.autre(pos.x, pos.z);
    if (o) return o.deplacer(pos, dx, dz);
    if (!this.libre(pos.x, pos.z)) {
      const q = this.sortir(pos.x, pos.z);
      pos.x = q.x;
      pos.z = q.z;
    }
    const pas = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    const ex = dx / pas;
    const ez = dz / pas;
    for (let k = 0; k < pas; k++) {
      if (this.libre(pos.x + ex, pos.z + ez)) { pos.x += ex; pos.z += ez; continue; }
      const n = this.normale(pos.x + ex, pos.z + ez);
      const entre = n ? ex * n.x + ez * n.z : 0;
      if (entre < 0) {
        const tx = ex - entre * n.x;
        const tz = ez - entre * n.z;
        if (Math.hypot(tx, tz) > 1e-4 && this.libre(pos.x + tx, pos.z + tz)) { pos.x += tx; pos.z += tz; continue; }
      }
      if (this.libre(pos.x + ex, pos.z)) pos.x += ex;
      else if (this.libre(pos.x, pos.z + ez)) pos.z += ez;
    }
    return pos;
  }

  // Le point libre le plus proche, cherche finement tout pres (on ressort d'un meuble sans sauter), puis plus loin.
  sortir(x, z) {
    const o = this.autre(x, z);
    if (o) return o.sortir(x, z);
    for (let r = 0.04; r <= 1.2; r += 0.04) {
      for (let a = 0; a < 24; a++) {
        const px = x + Math.cos((a * Math.PI) / 12) * r;
        const pz = z + Math.sin((a * Math.PI) / 12) * r;
        if (this.libre(px, pz)) return { x: px, z: pz };
      }
    }
    return this.degager(x, z);
  }

  // Coince pour de bon : libre, mais aucun petit pas possible, dans aucune direction (un creux entre deux meubles).
  coince(x, z) {
    const o = this.autre(x, z);
    if (o) return o.coince(x, z);
    for (let a = 0; a < 16; a++) if (this.libre(x + Math.cos((a * Math.PI) / 8) * 0.06, z + Math.sin((a * Math.PI) / 8) * 0.06)) return false;
    return true;
  }

  // Le centre de la case de marche libre la plus proche (la grille garde 5 cm de marge : on y a toujours la place),
  // de preference une ou l'on va en ligne droite, et toujours reliee a l'entree (jamais dans une piece fermee).
  caseLibreProche(x, z) {
    const o = this.autre(x, z);
    if (o) return o.caseLibreProche(x, z);
    const ok = (i, j) => i >= 0 && j >= 0 && i < this.nx && j < this.nz && !this.bloque[j * this.nx + i] && this.relie?.[j * this.nx + i] !== 0;
    const pres = this.plusProcheAtteignable({ x, z }, ok, 14) || this.plusProche(...this.caseDe(x, z), ok, 14);
    return pres ? this.centre(pres[0], pres[1]) : this.degager(x, z);
  }

  // Un depart ou la grille (cases de 0,4 m, avec sa marge) ne voit pas de place : on cherche finement (pas de 0,1 m,
  // la vraie largeur du joueur), a 4 m au plus, le chemin jusqu'a la premiere case de la grille ou l'on tient.
  // Rend { cellule: [i, j], points: [...] } ou null (un creux ferme : il faudra degager le joueur).
  sortieFine(de, ok, portee = 4) {
    const f = 0.1;
    const m = Math.round(portee / f);
    const n = 2 * m + 1;
    const x0 = de.x - portee;
    const z0 = de.z - portee;
    const venu = new Int32Array(n * n).fill(-2);   // -2 : pas encore vu ; -1 : le depart
    const essai = new Int8Array(n * n);            // 1 : libre ; -1 : bloque ; 0 : pas encore teste
    const libreEn = (k) => {
      if (!essai[k]) essai[k] = this.libre(x0 + (k % n) * f, z0 + ((k / n) | 0) * f) ? 1 : -1;
      return essai[k] === 1;
    };
    const debut = m * n + m;
    venu[debut] = -1;
    const file = [debut];
    for (let q = 0; q < file.length; q++) {
      const k = file[q];
      const a = k % n;
      const b = (k / n) | 0;
      const x = x0 + a * f;
      const z = z0 + b * f;
      const [ci, cj] = this.caseDe(x, z);
      const c = ok(ci, cj) ? this.centre(ci, cj) : null;
      if (c && this.ligneLibre({ x, z }, c)) {
        const points = [c];
        for (let kk = k; venu[kk] !== -1; kk = venu[kk]) points.push({ x: x0 + (kk % n) * f, z: z0 + ((kk / n) | 0) * f });
        return { cellule: [ci, cj], points: points.reverse() };
      }
      for (let da = -1; da <= 1; da++) {
        for (let db = -1; db <= 1; db++) {
          if (!da && !db) continue;
          const na = a + da;
          const nb = b + db;
          if (na < 0 || nb < 0 || na >= n || nb >= n) continue;
          const nk = nb * n + na;
          if (venu[nk] !== -2 || !libreEn(nk)) continue;
          if (da && db && (!libreEn(b * n + na) || !libreEn(nb * n + a))) continue;   // pas de coin coupe
          venu[nk] = k;
          file.push(nk);
        }
      }
    }
    return null;
  }

  // La case « ok » la plus proche ou l'on va EN LIGNE DROITE depuis p (pas celle qui est derriere un meuble).
  plusProcheAtteignable(p, ok, rayon = 10) {
    const [i0, j0] = this.caseDe(p.x, p.z);
    for (let r = 0; r < rayon; r++) {
      const anneau = [];
      for (let di = -r; di <= r; di++) {
        for (let dj = -r; dj <= r; dj++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !ok(i0 + di, j0 + dj)) continue;
          const c = this.centre(i0 + di, j0 + dj);
          anneau.push([i0 + di, j0 + dj, Math.hypot(c.x - p.x, c.z - p.z), c]);
        }
      }
      anneau.sort((a, b) => a[2] - b[2]);
      for (const a of anneau) if (this.ligneLibre(p, a[3])) return a;
    }
    return null;
  }

  plusProche(i0, j0, ok, rayon = 8) {
    if (ok(i0, j0)) return [i0, j0];
    let meilleur = null;
    for (let r = 1; r < rayon && !meilleur; r++) {
      for (let di = -r; di <= r; di++) {
        for (let dj = -r; dj <= r; dj++) {
          if (ok(i0 + di, j0 + dj) && (!meilleur || Math.hypot(di, dj) < meilleur[2])) meilleur = [i0 + di, j0 + dj, Math.hypot(di, dj)];
        }
      }
    }
    return meilleur;
  }

  // « Je suis coince » : la case de marche la plus proche (60 m au plus) qui est libre ET reliee au reste du monde ou l'on est
  // (jamais une poche fermee par des arbres ou des murs), meme si l'on est pose dans un arbre, un mur ou hors de la grille.
  // Rend { x, z } ; sans grille utile, le point libre le plus proche.
  pointDeSortie(x, z, portee = 60) {
    const o = this.autre(x, z);
    if (o) return o.pointDeSortie(x, z, portee);
    const ok = (i, j) => i >= 0 && j >= 0 && i < this.nx && j < this.nz && !this.bloque[j * this.nx + i] && this.relie?.[j * this.nx + i] !== 0;
    let [i0, j0] = this.caseDe(x, z);
    i0 = Math.max(0, Math.min(this.nx - 1, i0));          // hors de la grille (la mer au sud, sous la carte) : on part du bord
    j0 = Math.max(0, Math.min(this.nz - 1, j0));
    const pres = this.plusProche(i0, j0, ok, Math.ceil(portee / this.pas));
    if (pres) {
      const c = this.centre(pres[0], pres[1]);
      if (this.libre(c.x, c.z)) return c;
    }
    return this.degager(x, z);
  }

  // Le point libre le plus proche (apres une teleportation, ou si l'on apparait dans un meuble).
  degager(x, z) {
    const o = this.autre(x, z);
    if (o) return o.degager(x, z);
    if (this.libre(x, z)) return { x, z };
    for (let r = 0.3; r < 6; r += 0.3) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        if (this.libre(px, pz)) return { x: px, z: pz };
      }
    }
    return { x: this.plan.depart.x, z: this.plan.depart.z };
  }

  caseDe(x, z) {
    return [Math.floor((x - this.grille.x0) / this.pas), Math.floor((z - this.grille.z0) / this.pas)];
  }

  centre(i, j) {
    return { x: this.grille.x0 + (i + 0.5) * this.pas, z: this.grille.z0 + (j + 0.5) * this.pas };
  }

  // A* sur la grille ; renvoie une liste de points (lisses), ou null.
  chemin(de, vers) {
    const o = this.autre(de.x, de.z);
    if (o || this.autre(vers.x, vers.z)) return o && o === this.autre(vers.x, vers.z) ? o.chemin(de, vers) : null;
    let [ai, aj] = this.caseDe(de.x, de.z);
    let [bi, bj] = this.caseDe(vers.x, vers.z);
    const ok = (i, j) => i >= 0 && j >= 0 && i < this.nx && j < this.nz && !this.bloque[j * this.nx + i];
    if (!ok(bi, bj)) {
      const meilleur = this.plusProche(bi, bj, ok);
      if (!meilleur) return null;
      [bi, bj] = meilleur;
    }
    // le depart dans une case trop etroite (entre deux meubles, contre un mur) : on part de la case libre la plus
    // proche (avant, on filait tout droit vers la cible... et l'on marchait sur place contre l'obstacle)
    let premiers = [];
    if (!ok(ai, aj)) {
      const sortie = this.sortieFine(de, ok);
      if (sortie) {
        [ai, aj] = sortie.cellule;
        premiers = sortie.points;
      } else {
        const pres = this.plusProcheAtteignable(de, ok) || this.plusProche(ai, aj, ok);
        if (!pres) return [{ x: vers.x, z: vers.z }];
        [ai, aj] = pres;
        premiers = [this.centre(ai, aj)];
      }
    }
    const n = this.nx * this.nz;
    const g = new Float32Array(n).fill(Infinity);
    const venu = new Int32Array(n).fill(-1);
    const ferme = new Uint8Array(n);
    const tas = [];
    const pousser = (k, f) => { tas.push([f, k]); let i = tas.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (tas[p][0] <= tas[i][0]) break; [tas[p], tas[i]] = [tas[i], tas[p]]; i = p; } };
    const tirer = () => { const haut = tas[0]; const fin = tas.pop(); if (tas.length) { tas[0] = fin; let i = 0; for (;;) { const a = 2 * i + 1; const b = a + 1; let m = i; if (a < tas.length && tas[a][0] < tas[m][0]) m = a; if (b < tas.length && tas[b][0] < tas[m][0]) m = b; if (m === i) break; [tas[m], tas[i]] = [tas[i], tas[m]]; i = m; } } return haut; };
    const h = (i, j) => Math.hypot(i - bi, j - bj);
    const depart = aj * this.nx + ai;
    const cible = bj * this.nx + bi;
    g[depart] = 0;
    pousser(depart, h(ai, aj));
    let tours = 0;
    while (tas.length && tours++ < 150000) {
      const [, k] = tirer();
      if (k === cible) break;
      if (ferme[k]) continue;
      ferme[k] = 1;
      const i = k % this.nx;
      const j = (k / this.nx) | 0;
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          if (!di && !dj) continue;
          const ni = i + di;
          const nj = j + dj;
          if (!ok(ni, nj)) continue;
          if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue; // pas de coin coupe
          const nk = nj * this.nx + ni;
          const cout = g[k] + (di && dj ? 1.4142 : 1);
          if (cout < g[nk]) { g[nk] = cout; venu[nk] = k; pousser(nk, cout + h(ni, nj)); }
        }
      }
    }
    if (venu[cible] === -1 && cible !== depart) return null;
    const cases = [];
    for (let k = cible; k !== -1 && k !== depart; k = venu[k]) cases.push(k);
    cases.reverse();
    const points = [...premiers, ...cases.map((k) => this.centre(k % this.nx, (k / this.nx) | 0))];
    const lisse = [];
    let de_ = { x: de.x, z: de.z };
    let i = 0;
    while (i < points.length) {
      let j = points.length - 1;
      while (j > i && !this.ligneLibre(de_, points[j])) j--;
      lisse.push(points[j]);
      de_ = points[j];
      i = j + 1;
    }
    return lisse;
  }

  ligneLibre(a, b) {
    const o = this.autre(a.x, a.z);
    if (o) return o.ligneLibre(a, b);
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.ceil(d / 0.2);
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      if (!this.libre(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, R_JOUEUR)) return false;
    }
    return true;
  }
}
