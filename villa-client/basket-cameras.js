// Les cameras du match de basket du Palais des sports : une touche (K, ou le bouton 📷) change d'angle — la camera
// habituelle derriere le joueur, la TV (haut, le long de la ligne de touche), le bord du terrain, sous le panier, au-dessus —
// et un replay au ralenti du dernier dunk (N, ou le bouton 🎬).
// Rien ici ne parle au serveur : on regarde seulement les positions deja recues. Le replay rejoue un enregistrement de
// quelques secondes avec des silhouettes simples (couleur d'equipe) ; les vrais joueurs sont masques pendant ce temps.
import { CapsuleGeometry, Group, Mesh, SphereGeometry, Vector3 } from "three";
import { matiere } from "./graphisme.js";

export const VUES = [
  { id: "suivi", nom: "Caméra du joueur", icone: "🎮" },
  { id: "tv", nom: "Caméra TV", icone: "📺" },
  { id: "bord", nom: "Bord du terrain", icone: "🏟️" },
  { id: "panier", nom: "Sous le panier", icone: "🧺" },
  { id: "dessus", nom: "Vue de dessus", icone: "🦅" },
];
const CADENCE = 1 / 30;       // une image enregistree toutes les 33 ms
const MEMOIRE = 9;            // secondes gardees
const AVANT = 1.9;            // le replay commence 1,9 s avant le dunk
const APRES = 1.5;            // ... et finit 1,5 s apres

const lisse = (dt, v) => 1 - Math.exp(-dt * v);

export class CamerasBasket {
  // centre : { x, z } du terrain ; paniers : les deux paniers { x, z, rot } ; la fabrique de silhouettes vient du match
  constructor(match) {
    this.match = match;
    this.m = match.m;
    this.centre = { x: match.B.TERRAIN.x, z: match.B.TERRAIN.z };
    this.paniers = match.B.PANIERS;
    this.vue = 0;
    this.cam = new Vector3();
    this.vise = new Vector3();
    this.actif = false;
    this.images = [];             // l'enregistrement glissant : { t, b: [x, y, z], p: [[id, x, y, z, rot, equipe], ...] }
    this.tImage = 0;
    this.attente = null;          // un dunk vient d'avoir lieu : on attend la fin pour figer l'extrait
    this.dernierDunk = null;
    this.replay = null;
    this.sur = false;             // vrai tant qu'on est sur le terrain
  }

  get vueId() { return VUES[this.vue].id; }
  get enReplay() { return Boolean(this.replay); }

  suivante() {
    if (this.replay) { this.finReplay(); return VUES[this.vue]; }
    this.vue = (this.vue + 1) % VUES.length;
    this.match.m.ui.toast(`${VUES[this.vue].icone} ${VUES[this.vue].nom}`, this.vue === 0 ? "" : "K pour changer d’angle", 1300);
    if (this.vue === 0) this.rendre();
    return VUES[this.vue];
  }

  // la camera redevient celle des commandes
  rendre() {
    const c = this.m.controles;
    if (this.actif) { c.vueLibre = false; this.actif = false; }
  }

  // ------------------------------------------------------------------ enregistrement (chaque image, partout dans la salle)
  enregistrer(dt, joueurs) {
    this.tImage += dt;
    if (this.tImage < CADENCE) return;
    this.tImage = 0;
    const t = performance.now() / 1000;
    const b = this.match.balle.position;
    this.images.push({ t, b: [b.x, b.y, b.z], p: joueurs() });
    while (this.images.length && t - this.images[0].t > MEMOIRE) this.images.shift();
    const a = this.attente;
    if (a && t >= a.fin) {
      this.attente = null;
      const extrait = this.images.filter((i) => i.t >= a.debut && i.t <= a.fin);
      if (extrait.length >= 3) {
        this.dernierDunk = { images: extrait, tDunk: a.t, id: a.id, nom: a.nom, panier: a.panier };
        this.match.dunkPret?.(this.dernierDunk);
      }
    }
  }

  // le serveur annonce un dunk : on garde ce qui s'est passe juste avant et on attend la fin du geste
  dunkAnnonce(evt, panier) {
    const t = performance.now() / 1000;
    this.attente = { t, debut: t - AVANT, fin: t + APRES, id: evt.id, nom: evt.par, panier };
  }

  // ------------------------------------------------------------------ chaque image
  maj(dt, surTerrain) {
    const c = this.m.controles;
    if (this.replay) { this.majReplay(dt); return; }
    if (!surTerrain || this.vue === 0) { this.rendre(); return; }
    // une autre activite (menu, concours...) reprend la main : on lui rend la camera
    if (c.vueLibre && !this.actif) return;
    const b = this.match.balle.position;
    const moi = c.pos;
    // ce qu'on regarde : le ballon, un peu tire vers le joueur
    const foc = new Vector3(b.x * 0.7 + moi.x * 0.3, Math.max(0.8, b.y * 0.6 + 0.6), b.z * 0.7 + moi.z * 0.3);
    const { x: cx, z: cz } = this.centre;
    const voulue = new Vector3();
    switch (this.vueId) {
      case "tv": voulue.set(cx - 11.5, 7.4, cz + (foc.z - cz) * 0.8); break;
      case "bord": voulue.set(cx + 9.4, 1.5, cz + (foc.z - cz) * 0.9); break;
      case "panier": {
        const p = this.paniers.reduce((a, q) => (Math.hypot(q.x - foc.x, q.z - foc.z) < Math.hypot(a.x - foc.x, a.z - foc.z) ? q : a));
        const sens = Math.sign(p.z - cz) || 1;
        voulue.set(cx + (foc.x - cx) * 0.25, 2.4, p.z + sens * 2.9);
        break;
      }
      default: voulue.set(cx + (foc.x - cx) * 0.4, 7.5, cz + (foc.z - cz) * 0.4 + 2.5); break;     // dessus : sous la voute
    }
    if (!this.actif) { this.cam.copy(this.m.camera.position); this.vise.copy(foc); this.actif = true; }
    c.vueLibre = true;
    this.cam.lerp(voulue, lisse(dt, 2.6));
    this.vise.lerp(foc, lisse(dt, 5));
    this.m.camera.position.copy(this.cam);
    this.m.camera.lookAt(this.vise);
    // les commandes restent « vers l'ecran » : haut = loin de la camera
    c.lacet = Math.atan2(this.cam.x - moi.x, this.cam.z - moi.z);
  }

  // ------------------------------------------------------------------ le replay du dernier dunk
  lancerReplay() {
    const d = this.dernierDunk;
    if (!d || this.replay) return false;
    const m = this.m;
    const g = new Group();
    const silhouettes = new Map();
    const ballon = new Mesh(new SphereGeometry(this.match.B.R_BALLE, 16, 12), this.match.balle.material);
    g.add(ballon);
    const fabrique = (id, equipe) => {
      const couleur = equipe === 0 || equipe === 1 ? this.match.eq[equipe].couleur : "#CBD5E1";
      const mat = matiere(m, { color: couleur, roughness: 0.6, metalness: 0.1, transparent: true, opacity: 0.92 });
      const corps = new Mesh(new CapsuleGeometry(0.26, 0.95, 4, 10), mat);
      const tete = new Mesh(new SphereGeometry(0.17, 12, 10), matiere(m, { color: "#E8B890", roughness: 0.7 }));
      const bras = new Mesh(new CapsuleGeometry(0.08, 0.6, 3, 6), mat);
      const s = new Group();
      corps.position.y = 0.95;
      tete.position.y = 1.78;
      bras.position.set(0, 1.5, 0.3);
      s.add(corps, tete, bras);
      s.userData.bras = bras;
      g.add(s);
      silhouettes.set(id, s);
      return s;
    };
    m.scene.add(g);
    // le vrai ballon et les vrais joueurs sont masques pendant le replay
    this.replay = { d, g, silhouettes, fabrique, ballon, t: 0, vitesse: 0.9, masques: [] };
    this.match.balle.visible = false;
    for (const j of m.joueurs?.values() || []) { if (j.groupe.visible) { j.groupe.visible = false; this.replay.masques.push(j.groupe); } }
    if (m.joueur.groupe.visible) { m.joueur.groupe.visible = false; this.replay.masques.push(m.joueur.groupe); }
    this.cam.copy(m.camera.position);
    this.vise.copy(this.match.balle.position);
    m.controles.vueLibre = true;
    this.actif = true;
    this.match.m.ui.banniere("🎬 REPLAY", `Dunk de ${d.nom || "…"} au ralenti — K ou N pour sortir.`, { duree: 2400 });
    return true;
  }

  majReplay(dt) {
    const r = this.replay;
    const d = r.d;
    const im = d.images;
    const t0 = im[0].t;
    const tFin = im[im.length - 1].t;
    // le ralenti : fort autour de l'instant du dunk, plus doux avant et apres
    const t = t0 + r.t;
    const prox = Math.min(1, Math.abs(t - d.tDunk) / 0.9);
    r.vitesse = 0.28 + 0.62 * prox;
    r.t += dt * r.vitesse;
    if (t0 + r.t >= tFin) { this.finReplay(); return; }
    const T = t0 + r.t;
    let i = im.findIndex((x) => x.t >= T);
    if (i < 1) i = 1;
    const a = im[i - 1]; const b = im[i];
    const u = Math.min(1, Math.max(0, (T - a.t) / Math.max(1e-4, b.t - a.t)));
    const L = (p, q) => p + (q - p) * u;
    r.ballon.position.set(L(a.b[0], b.b[0]), L(a.b[1], b.b[1]), L(a.b[2], b.b[2]));
    const vus = new Set();
    let smasheur = null;
    for (const q of b.p) {
      const p = a.p.find((x) => x[0] === q[0]) || q;
      const s = r.silhouettes.get(q[0]) || r.fabrique(q[0], q[5]);
      s.visible = true;
      s.position.set(L(p[1], q[1]), L(p[2], q[2]), L(p[3], q[3]));
      s.rotation.y = q[4];
      s.userData.bras.position.y = q[2] > 0.5 ? 2.0 : 1.5;                 // en l'air : le bras monte vers l'arceau
      s.userData.bras.position.z = q[2] > 0.5 ? 0.1 : 0.3;
      vus.add(q[0]);
      if (q[0] === d.id) smasheur = s.position;
    }
    for (const [id, s] of r.silhouettes) if (!vus.has(id)) s.visible = false;
    // la camera tourne lentement autour du panier, vers le smasheur
    const P = d.panier;
    const sens = Math.sign(P.z - this.centre.z) || 1;
    const k = r.t / (tFin - t0);
    const ang = -0.9 + 1.8 * k;
    const cible = smasheur ? new Vector3(smasheur.x * 0.5 + P.x * 0.5, 2.4, smasheur.z * 0.5 + P.z * 0.5) : new Vector3(P.x, 2.6, P.z);
    const cam = new Vector3(P.x + Math.sin(ang) * 6.2, 2.1 + 0.8 * k, P.z - sens * Math.cos(ang) * 6.2);
    this.cam.lerp(cam, lisse(dt, 4));
    this.vise.lerp(cible, lisse(dt, 6));
    this.m.camera.position.copy(this.cam);
    this.m.camera.lookAt(this.vise);
  }

  finReplay() {
    const r = this.replay;
    if (!r) return;
    this.replay = null;
    this.m.scene.remove(r.g);
    r.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== this.match.balle.material) o.material.dispose?.(); } });
    for (const g of r.masques) g.visible = true;
    this.match.balle.visible = true;
    this.m.controles.vueLibre = false;
    this.actif = false;
    if (this.vue !== 0) this.actif = false;                 // maj() reprendra la vue choisie a l'image suivante
  }

  // on quitte le terrain / le match : tout redevient normal
  arreter() {
    if (this.replay) this.finReplay();
    this.rendre();
    this.vue = 0;
    this.attente = null;
  }
}
