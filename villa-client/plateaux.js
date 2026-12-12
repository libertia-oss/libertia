// Echecs et dames sur les tables de la salle de jeux : plateaux et pieces en 3D (visibles de tous),
// places assises, et la partie elle-meme (le serveur arbitre ; ici on montre les coups permis).
import {
  BackSide, BoxGeometry, CanvasTexture, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, PMREMGenerator, Raycaster, RingGeometry, Shape, SphereGeometry, SRGBColorSpace, Vector2, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { h } from "./interface.js";
import * as Dames from "../lib/jeux/dames.js";

const HAUT_TABLE = 0.775;
const IVOIRE = new MeshStandardMaterial({ color: "#FFFBF0", roughness: 0.35, metalness: 0.02 });
const EBENE = new MeshStandardMaterial({ color: "#0C0C10", roughness: 0.28, metalness: 0.05 });
// Le lisere sombre autour de chaque piece (la meme piece un peu plus grosse, vue de l'interieur) : la silhouette
// se detache de toutes les cases, meme une piece claire sur une case claire.
const LISERE = new MeshBasicMaterial({ color: "#1B130C", side: BackSide });
const EP = 0.0024; // epaisseur du lisere (m)

// ---------------------------------------------------------------- pieces d'echecs (en metres ; une case = 10 cm)
// Chacune a sa silhouette ET sa hauteur, pour les reconnaitre d'un coup d'oeil, meme de haut et sur un telephone :
// pion 7 cm (boule), tour 7,6 cm (creneaux), cavalier 8,7 cm (tete de cheval, de profil pour les deux joueurs),
// fou 10 cm (mitre en pointe), dame 10,4 cm (couronne de perles), roi 12,6 cm (croix tournee vers les joueurs).
// Un morceau est une fonction de l'epaisseur e : e = 0 pour la piece, e = EP pour son lisere.
const SOCLE = [[0, 0], [0.033, 0], [0.033, 0.006], [0.03, 0.01], [0.031, 0.013], [0.026, 0.017]];
const tour = (pts) => (e) => gonfler(new LatheGeometry([...SOCLE, ...pts].map(([x, y]) => new Vector2(x, y)), 32), e);
const boule = (r, y, x = 0, z = 0) => (e) => new SphereGeometry(r + e, 16, 12).translate(x, y, z);
const boite = (l, hh, p, x, y, z, a = 0) => (e) => new BoxGeometry(l + 2 * e, hh + 2 * e, p + 2 * e).rotateY(a).translate(x, y, z);
// les surfaces de revolution (normales lisses) gonflent le long de leurs normales, sans fissure
function gonfler(g, e) {
  if (!e) return g;
  const p = g.attributes.position;
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * e, p.getY(i) + n.getY(i) * e, p.getZ(i) + n.getZ(i) * e);
  return g;
}
// la tete du cavalier : un profil extrude ; son lisere, la meme tete agrandie autour de son centre
function teteCheval(e) {
  const profil = [[-0.017, 0.022], [0.018, 0.022], [0.015, 0.04], [0.02, 0.052], [0.03, 0.06], [0.034, 0.066], [0.031, 0.072], [0.013, 0.078],
    [0.01, 0.087], [0.003, 0.08], [-0.004, 0.088], [-0.01, 0.078], [-0.018, 0.066], [-0.022, 0.048], [-0.02, 0.034]];
  const f = new Shape();
  f.moveTo(profil[0][0], profil[0][1]);
  for (const [x, y] of profil.slice(1)) f.lineTo(x, y);
  const g = new ExtrudeGeometry(f, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.002, bevelSegments: 2 }).translate(0, 0, -0.009);
  if (!e) return g;
  g.computeBoundingBox();
  const c = new Vector3();
  const d = new Vector3();
  g.boundingBox.getCenter(c);
  g.boundingBox.getSize(d);
  return g.translate(-c.x, -c.y, -c.z).scale((d.x + 2 * e) / d.x, (d.y + 2 * e) / d.y, (d.z + 2 * e) / d.z).translate(c.x, c.y, c.z);
}
const MORCEAUX = {
  p: [tour([[0.021, 0.017], [0.012, 0.038], [0.017, 0.041], [0.017, 0.043], [0.011, 0.045], [0, 0.046]]), boule(0.0125, 0.057)],
  r: [tour([[0.022, 0.017], [0.019, 0.05], [0.02, 0.054], [0.025, 0.058], [0.025, 0.066], [0.015, 0.066], [0.015, 0.062], [0, 0.062]]),
    ...[0, 1, 2, 3, 4, 5].map((k) => { const a = (k + 0.5) * Math.PI / 3; return boite(0.008, 0.01, 0.0105, Math.cos(a) * 0.021, 0.071, -Math.sin(a) * 0.021, a); })],
  n: [tour([[0.025, 0.017], [0.023, 0.022], [0, 0.022]]), teteCheval],
  b: [tour([[0.022, 0.017], [0.012, 0.052], [0.018, 0.055], [0.019, 0.057], [0.012, 0.06], [0.013, 0.062], [0.017, 0.071], [0.0155, 0.08], [0.0105, 0.088], [0.004, 0.094], [0, 0.095]]),
    boule(0.0052, 0.0995)],
  q: [tour([[0.024, 0.017], [0.014, 0.058], [0.02, 0.061], [0.021, 0.063], [0.014, 0.067], [0.016, 0.078], [0.02, 0.087], [0.017, 0.088], [0.011, 0.09], [0, 0.093]]),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => boule(0.0038, 0.0895, Math.cos((k * Math.PI) / 4) * 0.0185, Math.sin((k * Math.PI) / 4) * 0.0185)), boule(0.0055, 0.098)],
  k: [tour([[0.025, 0.017], [0.015, 0.063], [0.022, 0.066], [0.023, 0.068], [0.015, 0.072], [0.017, 0.086], [0.02, 0.094], [0.014, 0.097], [0, 0.099]]),
    boite(0.0065, 0.028, 0.0065, 0, 0.112, 0), boite(0.0065, 0.0065, 0.021, 0, 0.116, 0)],   // la croix face aux joueurs (axe Z)
};
function nettoyer(g) { g.deleteAttribute("uv"); return g.index ? g.toNonIndexed() : g; }
function fusion(gs) { return mergeGeometries(gs.map(nettoyer)); }

let modeles = null;
function modelesEchecs() {
  if (modeles) return modeles;
  modeles = {};
  for (const [type, morceaux] of Object.entries(MORCEAUX)) {
    modeles[type] = { geo: fusion(morceaux.map((f) => f(0))), lisere: fusion(morceaux.map((f) => f(EP))) };
  }
  return modeles;
}

const DISQUE = new CylinderGeometry(0.031, 0.031, 0.012, 28);
const COURONNE = new CylinderGeometry(0.02, 0.02, 0.006, 20);

// Le cube expose sur son socle, qui tourne doucement (a demi melange, pour donner envie).
function cubeVitrine(scene, socle) {
  const g = new Group();
  const couleurs = ["#FFFFFF", "#FFD500", "#009E60", "#0051BA", "#C41E3A", "#FF5800"];
  const corps = new BoxGeometry(0.097, 0.097, 0.097);
  const noir = new MeshStandardMaterial({ color: "#111214", roughness: 0.4 });
  const mats = couleurs.map((c) => new MeshStandardMaterial({ color: c, roughness: 0.25 }));
  const faceGeo = new PlaneGeometry(0.082, 0.082);
  let k = 0;
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    const q = new Mesh(corps, noir);
    q.position.set(x * 0.1, y * 0.1, z * 0.1);
    g.add(q);
    const normales = [[x, 0, 0], [0, y, 0], [0, 0, z]].filter((n) => n[0] || n[1] || n[2]);
    for (const n of normales) {
      const f = new Mesh(faceGeo, mats[(k++ * 7 + x * 3 + y * 5 + z) % 6 < 0 ? 0 : (k * 7 + x * 3 + y * 5 + z + 30) % 6]);
      f.position.set(x * 0.1 + n[0] * 0.049, y * 0.1 + n[1] * 0.049, z * 0.1 + n[2] * 0.049);
      f.lookAt(f.position.x + n[0], f.position.y + n[1], f.position.z + n[2]);
      g.add(f);
    }
  }
  g.position.set(socle.x, 1.36, socle.z);
  g.rotation.x = 0.35;
  g.scale.setScalar(1.5);
  scene.add(g);
  return g;
}

// ---------------------------------------------------------------- lecture d'une position FEN
function lireFen(fen) {
  const cases = {};
  const rangees = fen.split(" ")[0].split("/");
  rangees.forEach((ligne, i) => {
    let f = 0;
    for (const ch of ligne) {
      if (/\d/.test(ch)) f += Number(ch);
      else { cases[`${"abcdefgh"[f]}${8 - i}`] = ch; f++; }
    }
  });
  return cases;
}

// ---------------------------------------------------------------- une table
class Table {
  constructor(plateaux, o) {
    this.p = plateaux;
    this.id = o.table;
    this.jeu = o.jeu;
    this.o = o;
    this.n = o.jeu === "echecs" ? 8 : 10;
    this.s = o.jeu === "echecs" ? 0.1 : 0.08;
    this.groupe = new Group();
    this.groupe.position.set(o.x, HAUT_TABLE, o.z);
    this.groupe.rotation.y = o.rot;
    this.pieces = new Group();
    this.marques = new Group();
    this.groupe.add(this.plateau(), this.pieces, this.marques);
    plateaux.moteur.scene.add(this.groupe);
    this.etat = null;
    this.selection = null;
    this.anim = null;
  }

  // Coordonnees locales d'une case (echecs : "e4" ; dames : numero 1..50). Les blancs sont a +X.
  local(c) {
    if (this.jeu === "echecs") {
      const f = "abcdefgh".indexOf(c[0]);
      const r = Number(c[1]) - 1;
      return new Vector3((3.5 - r) * this.s, 0, (3.5 - f) * this.s);
    }
    const [R, C] = Dames.caseVersRC(c);
    return new Vector3((R - 4.5) * this.s, 0, (4.5 - C) * this.s);
  }

  // Toutes les cases ou une piece peut se poser (echecs : les 64 ; dames : les 50 cases sombres).
  toutesLesCases() {
    if (this.cases) return this.cases;
    const l = [];
    if (this.jeu === "echecs") for (const f of "abcdefgh") for (let r = 1; r <= 8; r++) l.push(`${f}${r}`);
    else for (let R = 0; R <= 10; R++) for (let C = 0; C <= 10; C++) { const c = Dames.rcVersCase(R, C); if (c && !l.includes(c)) l.push(c); }
    this.cases = l;
    return l;
  }

  caseEn(localPoint) {
    const s = this.s;
    if (this.jeu === "echecs") {
      const r = Math.round(3.5 - localPoint.x / s);
      const f = Math.round(3.5 - localPoint.z / s);
      if (r < 0 || r > 7 || f < 0 || f > 7) return null;
      return `${"abcdefgh"[f]}${r + 1}`;
    }
    const R = Math.round(localPoint.x / s + 4.5);
    const C = Math.round(4.5 - localPoint.z / s);
    return Dames.rcVersCase(R, C) || null;
  }

  plateau() {
    const n = this.n;
    const bord = 0.035;
    const cote = n * this.s + bord * 2;
    const c = document.createElement("canvas");
    c.width = c.height = 1024;
    const g = c.getContext("2d");
    const u = 1024 / cote;
    g.fillStyle = "#3B2416";
    g.fillRect(0, 0, 1024, 1024);
    const clair = this.jeu === "echecs" ? "#F0D9B5" : "#EBD3A8";
    const fonce = this.jeu === "echecs" ? "#B58863" : "#7A4E2E";
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        g.fillStyle = (i + j) % 2 ? fonce : clair;
        g.fillRect((bord + j * this.s) * u, (bord + i * this.s) * u, this.s * u + 1, this.s * u + 1);
      }
    }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    const m = new Mesh(new PlaneGeometry(cote, cote), new MeshBasicMaterial({ map: t }));
    m.rotation.x = -Math.PI / 2;
    // Le dessin : ligne i (du haut de l'image) = -Z local ... on le tourne pour que la case a1 (sombre) soit a gauche des blancs.
    m.rotation.z = this.jeu === "echecs" ? -Math.PI / 2 : -Math.PI / 2;
    m.position.y = 0.002;
    this.surface = m;
    return m;
  }

  appliquer(vue) {
    const ancien = this.etat;
    this.etat = vue;
    this.pieces.clear();
    // Sans partie, les pieces attendent en position de depart : une table de jeu n'est jamais vide.
    const partie = vue.partie || (this.jeu === "echecs"
      ? { fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", attente: true }
      : { plateau: Dames.nouvellePartie().plateau, attente: true });
    if (this.jeu === "echecs") {
      const cases = lireFen(partie.fen);
      const m = modelesEchecs();
      for (const [c, ch] of Object.entries(cases)) {
        const blanc = ch === ch.toUpperCase();
        const modele = m[ch.toLowerCase()];
        const piece = new Mesh(modele.geo, blanc ? IVOIRE : EBENE);
        piece.add(new Mesh(modele.lisere, LISERE));
        piece.position.copy(this.local(c));
        if (ch.toLowerCase() === "n") piece.rotation.y = blanc ? Math.PI / 2 : -Math.PI / 2;   // le cavalier de profil : chacun voit la tete de cheval
        piece.userData.case = c;
        this.pieces.add(piece);
      }
    } else {
      partie.plateau.forEach((p, s) => {
        if (!p || !s) return;
        const blanc = p.toLowerCase() === "b";
        const d = new Mesh(DISQUE, blanc ? IVOIRE : EBENE);
        d.position.copy(this.local(s));
        d.position.y = 0.006;
        d.userData.case = s;
        this.pieces.add(d);
        if (p === "B" || p === "N") {
          const d2 = new Mesh(DISQUE, blanc ? IVOIRE : EBENE);
          d2.position.copy(this.local(s));
          d2.position.y = 0.019;
          this.pieces.add(d2);
          const cour = new Mesh(COURONNE, new MeshStandardMaterial({ color: "#D4A017", roughness: 0.3, metalness: 0.6 }));
          cour.position.copy(this.local(s));
          cour.position.y = 0.0275;
          this.pieces.add(cour);
        }
      });
    }
    // Le dernier coup glisse de sa case de depart a sa case d'arrivee.
    const dernier = partie.dernier;
    if (dernier && ancien?.partie && JSON.stringify(ancien.partie.dernier) !== JSON.stringify(dernier)) {
      const de = this.jeu === "echecs" ? dernier.de : dernier.chemin[0];
      const vers = this.jeu === "echecs" ? dernier.vers : dernier.chemin[dernier.chemin.length - 1];
      const piece = this.pieces.children.find((x) => x.userData.case === vers);
      if (piece) this.anim = { piece, de: this.local(de), vers: piece.position.clone(), t: 0 };
    }
    this.marquer();
  }

  marquer() {
    this.marques.clear();
    const partie = this.etat?.partie;
    if (!partie || partie.attente) return;
    const carre = (c, couleur, opacite = 0.45) => {
      const m = new Mesh(new PlaneGeometry(this.s * 0.98, this.s * 0.98), new MeshBasicMaterial({ color: couleur, transparent: true, opacity: opacite, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(this.local(c));
      m.position.y = 0.004;
      this.marques.add(m);
    };
    const point = (c) => {
      const m = new Mesh(new RingGeometry(this.s * 0.16, this.s * 0.26, 24), new MeshBasicMaterial({ color: "#2D9CF6", transparent: true, opacity: 0.85, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(this.local(c));
      m.position.y = 0.005;
      this.marques.add(m);
    };
    const d = partie.dernier;
    if (d) {
      if (this.jeu === "echecs") { carre(d.de, "#F6E05E", 0.4); carre(d.vers, "#F6E05E", 0.5); }
      else for (const c of d.chemin) carre(c, "#F6E05E", 0.35);
    }
    if (this.selection) {
      carre(this.selection.depuis, "#2D9CF6", 0.5);
      for (const c of this.selection.cibles) point(c);
    }
  }

  maj(dt) {
    if (!this.anim) return;
    this.anim.t = Math.min(1, this.anim.t + dt / 0.28);
    const k = 1 - (1 - this.anim.t) ** 3;
    this.anim.piece.position.lerpVectors(this.anim.de, this.anim.vers, k);
    this.anim.piece.position.y = (this.jeu === "echecs" ? 0 : 0.006) + Math.sin(k * Math.PI) * 0.03;
    if (this.anim.t >= 1) this.anim = null;
  }

  monSiege() {
    const id = this.p.moteur.moi.id;
    return ["blanc", "noir"].find((c) => this.etat?.sieges?.[c]?.id === id) || null;
  }

  // Place de la chaise d'une couleur (monde) : blancs a +X local, noirs a -X.
  chaise(couleur) {
    const sens = couleur === "blanc" ? 1 : -1;
    const c = Math.cos(this.o.rot);
    const s = Math.sin(this.o.rot);
    return { x: this.o.x + sens * 1.0 * c, z: this.o.z - sens * 1.0 * s, rot: this.o.rot + (sens > 0 ? -Math.PI / 2 : Math.PI / 2) };
  }
}

// ---------------------------------------------------------------- l'ensemble des tables
export class Plateaux {
  constructor(moteur) {
    this.moteur = moteur;
    const pmrem = new PMREMGenerator(moteur.renderer);
    moteur.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    moteur.scene.environmentIntensity = 0.55;
    this.tables = new Map();
    for (const o of moteur.monde.plan.objets) if (o.type === "table_jeu" && (o.jeu === "echecs" || o.jeu === "dames")) this.tables.set(o.table, new Table(this, o));
    for (const t of this.tables.values()) t.appliquer({ id: t.id, jeu: t.jeu, sieges: {}, partie: null });
    const socle = moteur.monde.plan.objets.find((o) => o.type === "socle_rubik");
    if (socle) this.cubeVitrine = cubeVitrine(moteur.scene, socle);
    this.assis = null;       // la table ou je joue
    this.regarde = null;     // la table que je regarde sans jouer
    this.raycaster = new Raycaster();
    this.ecouterClics();
  }

  // ---- la manette : un curseur sur les cases (croix ou stick gauche : la case voisine DANS LA DIRECTION A L'ECRAN, quelle que soit
  // la place ou l'on est assis), A choisit la piece puis la case d'arrivee, B annule la selection, LB / Y se leve.
  manette(g) {
    const t = this.assis;
    if (!t || this.moteur.ui.panneauOuvert) { this.curseurMesh && (this.curseurMesh.visible = false); return false; }
    if (!this.curseurMesh) {
      this.curseurMesh = new Mesh(new RingGeometry(0.042, 0.05, 4, 1, Math.PI / 4), new MeshBasicMaterial({ color: 0x34D399, side: DoubleSide, depthTest: false, transparent: true, opacity: 0.95 }));
      this.curseurMesh.rotation.x = -Math.PI / 2;
      this.curseurMesh.renderOrder = 9;
      this.curseurMesh.userData.sansOmbre = true;
    }
    const m = this.moteur;
    const cam = m.camera;
    const cases = t.toutesLesCases();
    const ecran = (c) => { const v = t.local(c); v.y = 0.01; return t.groupe.localToWorld(v).project(cam); };
    if (this.curseurMesh.parent !== t.groupe) t.groupe.add(this.curseurMesh);
    if (!t.curseur || !cases.includes(t.curseur)) {
      // au debut : la case la plus proche du centre de l'ecran
      let meilleur = null;
      for (const c of cases) { const e = ecran(c); const d = Math.hypot(e.x, e.y); if (!meilleur || d < meilleur.d) meilleur = { c, d }; }
      t.curseur = meilleur.c;
    }
    const dx = g.tenus.has("droite") || g.x > 0.6 ? 1 : g.tenus.has("gauche") || g.x < -0.6 ? -1 : 0;
    const dy = g.tenus.has("haut") || g.y < -0.6 ? 1 : g.tenus.has("bas") || g.y > 0.6 ? -1 : 0;   // (y de l'ecran : vers le haut = positif)
    const dir = dx || dy ? `${dx},${dy}` : "";
    const maintenant = performance.now();
    let bouger = false;
    if (dir && dir !== this.dirPlateau) { bouger = true; this.reprisePlateau = maintenant + 320; }
    else if (dir && maintenant >= this.reprisePlateau) { bouger = true; this.reprisePlateau = maintenant + 150; }
    this.dirPlateau = dir;
    if (bouger) {
      const de = ecran(t.curseur);
      let meilleur = null;
      for (const c of cases) {
        if (c === t.curseur) continue;
        const e = ecran(c);
        const ax = e.x - de.x;
        const ay = e.y - de.y;
        const avant = ax * dx + ay * dy;                       // distance dans la direction demandee
        if (avant <= 0.01) continue;
        const cote = Math.abs(dx ? ay : ax);                   // ecart sur l'autre axe (compte double)
        const cout = avant + cote * 2;
        if (!meilleur || cout < meilleur.cout) meilleur = { c, cout };
      }
      if (meilleur) t.curseur = meilleur.c;
    }
    const pos = t.local(t.curseur);
    this.curseurMesh.position.set(pos.x, 0.012, pos.z);
    this.curseurMesh.visible = true;
    this.curseurMesh.scale.setScalar(1 + 0.06 * Math.sin(maintenant / 150));
    if (g.appuis.has("a")) this.cliquerCase(t, t.curseur);
    if (g.appuis.has("b") && t.selection) { t.selection = null; t.marquer(); }
    if (g.appuis.has("lb") || g.appuis.has("y")) this.sortir(true);
    return true;
  }

  appliquer(vues) {
    for (const v of vues || []) {
      const t = this.tables.get(v.id);
      if (!t) continue;
      const avant = t.etat;
      t.appliquer(v);
      this.suivreEtat(t, avant);
    }
    this.majHud();
  }

  maj(dt, t) {
    const c = this.moteur.controles;
    // la pendule defile a l'ecran (deux fois par seconde)
    if (this.hud && this.tableHud?.etat?.partie?.echeance && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) this.majHud();
    if (this.cubeVitrine) {
      this.cubeVitrine.rotation.y = t * 0.5;
      this.cubeVitrine.position.y = 1.36 + Math.sin(t * 1.3) * 0.03;
    }
    for (const t of this.tables.values()) {
      // Les pieces ne se dessinent que si on est assez pres (economie pour les petits telephones).
      t.pieces.visible = Math.hypot(t.o.x - c.pos.x, t.o.z - c.pos.z) < 22;
      t.maj(dt);
    }
  }

  // Mon siege a-t-il change ? (je viens de m'asseoir, on m'a leve, la partie commence ou finit)
  suivreEtat(t, avant) {
    const siege = t.monSiege();
    const moteur = this.moteur;
    if (siege && this.assis !== t) this.entrer(t, siege);
    if (!siege && this.assis === t) this.sortir(false);
    const p = t.etat.partie;
    const pa = avant?.partie;
    if (this.assis === t && p) {
      if (!pa || pa.coups?.length !== p.coups?.length) t.selection = null;
      if (p.fin && !pa?.fin) {
        const moi = t.monSiege();
        const gagne = p.fin.gagnant === moi;
        moteur.ui.toast(p.fin.gagnant ? (gagne ? "Victoire !" : "Défaite…") : "Partie nulle", p.fin.raison, 5000);
        if (gagne) { moteur.joueur.geste("danse", moteur.t, 3.5); moteur.reseau.envoyer({ t: "geste", geste: "danse" }); }
      }
      // « je vois la table » : la pendule ne demarre que quand les deux joueurs l'ont dit (une seule fois par partie)
      if (!p.fin && p.attente && t.pretPour !== `${p.debut}:${p.vague || 0}`) { t.pretPour = `${p.debut}:${p.vague || 0}`; moteur.reseau.envoyer({ t: "table", table: t.id, action: "pret" }); }
    }
  }

  // la partie commence : les deux joueurs sont prevenus
  debut(m) {
    const temps = m.delai ? `${m.delai >= 60000 ? `${m.delai / 60000} min` : `${m.delai / 1000} s`} par coup` : "sans limite de temps";
    this.moteur.ui.banniere("♟ La partie commence !", `Blancs : ${m.blanc || "?"} · Noirs : ${m.noir || "?"} · ${temps}`, { duree: 4000 });
  }

  ouvrirTable(id) {
    const t = this.tables.get(id);
    if (!t) return;
    if (this.assis === t) return;
    const e = t.etat || { sieges: {} };
    const jeu = t.jeu === "echecs" ? "Échecs" : "Dames internationales";
    const siege = (couleur, libelle) => {
      const s = e.sieges?.[couleur];
      if (s) return h("li", {}, h("span", { texte: `${libelle} : ${s.nom}${s.absent ? " (absent)" : ""}` }));
      return h("li", {}, h("span", { texte: `${libelle} : place libre` }), h("button", { class: "b b-plein", type: "button", onclick: () => this.asseoir(t, couleur), texte: "S’asseoir" }));
    };
    const partie = e.partie;
    const attend = (e.sieges?.blanc && !e.sieges?.noir) ? e.sieges.blanc : (!e.sieges?.blanc && e.sieges?.noir) ? e.sieges.noir : null;
    this.moteur.ui.ouvrirPanneau(`${jeu} · table ${id.slice(-1)}`, h("div", {},
      attend ? h("p", { class: "note", texte: `${attend.nom} attend un adversaire : asseyez-vous en face, la partie commence tout de suite.` }) : null,
      h("p", { class: "note", texte: `Temps par coup : ${e.delai ? `${e.delai >= 60000 ? `${e.delai / 60000} min` : `${e.delai / 1000} s`} (qui le dépasse perd)` : "sans limite"}.` }),
      h("p", { texte: t.jeu === "echecs"
        ? "Deux joueurs, un échiquier. Le serveur vérifie chaque coup : impossible de tricher. Les blancs commencent."
        : "Dames internationales sur 10 × 10 : la prise est obligatoire, et il faut prendre le plus de pièces possible. Les dames volent. Les blancs commencent." }),
      h("ul", { class: "classement" }, siege("blanc", "Blancs"), siege("noir", "Noirs")),
      partie ? h("p", { texte: partie.fin ? `Dernière partie : ${partie.fin.raison}` : `Partie en cours : ${partie.coups.length} coup${partie.coups.length > 1 ? "s" : ""} joué${partie.coups.length > 1 ? "s" : ""}.` }) : null,
      h("p", { class: "rangee" }, h("button", { class: "b", type: "button", onclick: () => this.regarder(t), texte: "Regarder la table" }))));
  }

  asseoir(t, couleur) {
    this.moteur.ui.fermerPanneau();
    this.moteur.reseau.envoyer({ t: "table", table: t.id, action: "asseoir", couleur });
  }

  // Assis : la camera plonge sur le plateau, l'avatar s'assoit, on ne se deplace plus.
  entrer(t, siege) {
    const m = this.moteur;
    if (this.regarde) this.regarde = null;
    this.assis = t;
    const ch = t.chaise(siege);
    m.controles.pos.x = ch.x;
    m.controles.pos.z = ch.z;
    m.controles.rot = ch.rot;
    m.controles.chemin = null;
    m.controles.bloque = true;
    m.joueur.asseoir(true);
    m.reseau.envoyer({ t: "bouge", x: ch.x, z: ch.z, r: ch.rot, a: 2 });
    this.vue(t, siege);
    this.construireHud(t);
  }

  regarder(t) {
    this.moteur.ui.fermerPanneau();
    this.regarde = t;
    this.moteur.controles.bloque = true;
    this.vue(t, "blanc", true);
    this.construireHud(t);
  }

  vue(t, cote, dessus = false) {
    const m = this.moteur;
    m.controles.vueLibre = true;
    // devant l'echiquier, on ne voit pas son propre avatar (la camera reculee sur un telephone serait dans sa tete) ;
    // et aucun cadrage laisse par l'editeur d'avatar ne decale l'image
    m.joueur.groupe.visible = false;
    m.controles.cadre = false;
    m.camera.zoom = 1;
    m.camera.clearViewOffset();
    m.camera.updateProjectionMatrix();
    const centre = new Vector3(t.o.x, HAUT_TABLE, t.o.z);
    const sens = cote === "blanc" ? 1 : -1;
    const c = Math.cos(t.o.rot);
    const s = Math.sin(t.o.rot);
    // l'echiquier entier a l'ecran, meme sur un telephone tenu en hauteur (vue etroite) : on recule la camera
    // jusqu'a ce que la rangee la plus proche (0,45 m de part et d'autre du centre) tienne en largeur
    const cam = m.camera;
    const tanLarge = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect;
    const [r0, h0] = dessus ? [0.25, 1.25] : [0.72, 0.82];
    let k = 1;
    while (k < 2.2 && 0.45 / Math.hypot(Math.max(0.05, r0 * k - (dessus ? 0 : 0.35)), h0 * k) > tanLarge) k += 0.05;
    const recul = r0 * k;
    const haut = h0 * k;
    m.camera.position.set(centre.x + sens * recul * c, centre.y + haut, centre.z - sens * recul * s);
    m.camera.lookAt(centre.x - sens * 0.06 * c, centre.y, centre.z + sens * 0.06 * s);
  }

  sortir(prevenir = true, replacer = true) {
    const m = this.moteur;
    const t = this.assis || this.regarde;
    if (prevenir && this.assis) m.reseau.envoyer({ t: "table", table: this.assis.id, action: "lever" });
    if (this.assis) {
      // on se releve a cote de la chaise, hors de la table
      const siege = ["blanc", "noir"].find((c) => t.chaise(c).x === m.controles.pos.x) || "blanc";
      const ch = t.chaise(siege);
      const sens = siege === "blanc" ? 1 : -1;
      // (teleporter : si un meuble ou un joueur occupe la place, on se releve sur la place libre la plus proche)
      if (replacer) m.controles.teleporter(ch.x + sens * 0.7 * Math.cos(t.o.rot), ch.z - sens * 0.7 * Math.sin(t.o.rot));      // (deja deplace ailleurs : on ne le ramene pas a la table)
      m.joueur.asseoir(false);
    }
    if (t) t.selection = null;
    if (this.curseurMesh) this.curseurMesh.visible = false;
    this.assis = null;
    this.regarde = null;
    m.controles.bloque = false;
    m.controles.vueLibre = false;
    m.joueur.groupe.visible = true;
    this.hud?.remove();
    this.hud = null;
    m.ui.hud.classList.remove("en-partie");
  }

  construireHud(t) {
    this.hud?.remove();
    const m = this.moteur;
    this.elJoueurs = h("div", { class: "partie-joueurs" });
    this.elInfo = h("div", { class: "partie-info", role: "status" });
    this.elBas = h("div", { class: "partie-bas" });
    this.hud = h("div", {}, h("div", { class: "partie" }, this.elJoueurs, this.elInfo), this.elBas);
    m.ui.hud.append(this.hud);
    m.ui.hud.classList.add("en-partie");
    this.tableHud = t;
    this.majHud();
  }

  majHud() {
    const t = this.tableHud;
    if (!this.hud || !t || !t.etat) return;
    const e = t.etat;
    const p = e.partie;
    const moi = t.monSiege();
    const joueur = (c) => {
      const s = e.sieges[c];
      return h("div", { class: p && !p.fin && p.tour === c ? "trait" : "" }, h("i", { style: { background: c === "blanc" ? "#EFE4CC" : "#26262C" } }), h("span", { texte: s ? `${s.nom}${s.id === m().moi.id ? " (vous)" : ""}${s.absent ? " · absent" : ""}` : "Place libre" }));
    };
    const m = () => this.moteur;
    this.elJoueurs.replaceChildren(joueur("blanc"), joueur("noir"));
    let info;
    if (!p) info = moi ? "En attente d’un adversaire… Appelez des joueurs avec 📣 : l’appel attend dans leur espace jeux." : "Personne ne joue à cette table.";
    else if (p.fin) info = p.fin.raison;
    else if (p.attente) info = "En attente que les deux joueurs voient la table… le temps démarre ensuite.";
    else if (moi) info = p.tour === moi ? `À vous de jouer${p.echec ? " — échec !" : ""}` : "Votre adversaire réfléchit…";
    else info = `Aux ${p.tour === "blanc" ? "blancs" : "noirs"} de jouer${p.echec ? " — échec !" : ""}`;
    // la pendule (si les joueurs ont choisi un temps par coup)
    if (p && !p.fin && p.echeance) {
      const reste = Math.max(0, Math.ceil((p.echeance - Date.now()) / 1000));
      info += ` · ⏱ ${Math.floor(reste / 60)}:${String(reste % 60).padStart(2, "0")}`;
    }
    this.elInfo.textContent = info;
    this.elInfo.classList.toggle("presse", Boolean(p && !p.fin && p.echeance && p.echeance - Date.now() < 10000));
    const boutons = [];
    // le temps par coup : choisi avant le premier coup (sans limite par defaut)
    if (moi && (!p || p.fin || !p.coups.length)) {
      const choix = h("select", { class: "b delai-coup", "aria-label": "Temps par coup" },
        ...[[0, "⏱ Sans limite de temps"], [30000, "⏱ 30 s par coup"], [60000, "⏱ 1 min par coup"], [120000, "⏱ 2 min par coup"], [300000, "⏱ 5 min par coup"]]
          .map(([v, nom]) => h("option", { value: String(v), texte: nom, selected: (e.delai || 0) === v ? true : undefined })));
      choix.addEventListener("change", () => this.moteur.reseau.envoyer({ t: "table", table: t.id, action: "delai", ms: Number(choix.value) }));
      boutons.push(choix);
    }
    // seul a la table : un toucher appelle tout le monde (l'appel attend dans l'espace jeux de chacun)
    if (moi && !p && (!e.sieges.blanc || !e.sieges.noir)) {
      const dejaAppele = (m().appels || []).some((a) => a.moi && a.lieu === t.id);
      boutons.push(h("button", {
        class: "b b-plein", type: "button", disabled: dejaAppele, texte: dejaAppele ? "📣 Appel envoyé" : "📣 Appeler un adversaire",
        onclick: () => m().reseau.envoyer({ t: "appel", action: "creer", jeu: t.jeu, lieu: t.id, places: 1 }),
      }));
    }
    if (moi && p && !p.fin && p.coups.length) boutons.push(h("button", { class: "b b-danger", type: "button", texte: "Abandonner", onclick: () => { if (confirm("Abandonner la partie ?")) this.moteur.reseau.envoyer({ t: "table", table: t.id, action: "abandon" }); } }));
    if (moi && p && p.fin && e.sieges.blanc && e.sieges.noir) boutons.push(h("button", { class: "b b-plein", type: "button", texte: "Revanche", onclick: () => this.moteur.reseau.envoyer({ t: "table", table: t.id, action: "rejouer" }) }));
    boutons.push(h("button", { class: "b", type: "button", texte: moi ? "Se lever" : "Quitter la table", onclick: () => this.sortir(true) }));
    this.elBas.replaceChildren(...boutons);
  }

  ecouterClics() {
    const el = this.moteur.renderer.domElement;
    let depart = null;
    el.addEventListener("pointerdown", (e) => { depart = { x: e.clientX, y: e.clientY }; });
    el.addEventListener("pointerup", (e) => {
      if (!this.assis || !depart || Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 8) return;
      const r = el.getBoundingClientRect();
      const ndc = new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.moteur.camera);
      const t = this.assis;
      // une piece touchee designe SA case (une piece haute cache la case de derriere)
      const piece = this.raycaster.intersectObjects(t.pieces.children, true)[0];
      const surCase = piece && (piece.object.userData.case || piece.object.parent?.userData.case);
      if (surCase) { this.cliquerCase(t, surCase); return; }
      const touche = this.raycaster.intersectObject(t.surface, false)[0];
      if (!touche) return;
      const local = t.groupe.worldToLocal(touche.point.clone());
      const c = t.caseEn(local);
      if (c) this.cliquerCase(t, c);
    });
  }

  async cliquerCase(t, c) {
    const p = t.etat?.partie;
    const moi = t.monSiege();
    if (!p || p.fin || p.tour !== moi) return;
    // Une cible de la selection : on joue.
    if (t.selection && t.selection.cibles.includes(c)) {
      const coup = t.selection.coups.find((x) => (t.jeu === "echecs" ? x.to === c : x.chemin[x.chemin.length - 1] === c));
      if (t.jeu === "echecs") {
        let promotion = "q";
        if (coup.promotion) promotion = await this.choisirPromotion();
        if (!promotion) return;
        this.moteur.reseau.envoyer({ t: "table", table: t.id, action: "jouer", coup: { de: coup.from, vers: coup.to, promotion } });
      } else {
        this.moteur.reseau.envoyer({ t: "table", table: t.id, action: "jouer", coup: { chemin: coup.chemin, prises: coup.prises } });
      }
      t.selection = null;
      t.marquer();
      return;
    }
    // Sinon : on selectionne une de ses pieces et on montre ou elle peut aller.
    let coups = [];
    if (t.jeu === "echecs") {
      const { Chess } = await import("chess.js");
      const jeu = new Chess(p.fen);
      coups = jeu.moves({ square: c, verbose: true });
    } else {
      const etat = { plateau: p.plateau, tour: p.tour === "blanc" ? "b" : "n", coupsDames: p.coupsDames, fin: null, historique: p.coups };
      coups = Dames.coupsPermis(etat).filter((x) => x.chemin[0] === c);
    }
    t.selection = coups.length ? { depuis: c, coups, cibles: [...new Set(coups.map((x) => (t.jeu === "echecs" ? x.to : x.chemin[x.chemin.length - 1])))] } : null;
    if (!coups.length && t.jeu === "dames") {
      const etat = { plateau: p.plateau, tour: p.tour === "blanc" ? "b" : "n", coupsDames: p.coupsDames, fin: null, historique: p.coups };
      const tous = Dames.coupsPermis(etat);
      if (tous.length && tous[0].prises.length && p.plateau[c]) this.moteur.ui.toast("Prise obligatoire !", `Il faut prendre avec : ${[...new Set(tous.map((x) => x.chemin[0]))].join(", ")}`);
    }
    t.marquer();
  }

  choisirPromotion() {
    return new Promise((ok) => {
      const choix = [["q", "Dame"], ["r", "Tour"], ["b", "Fou"], ["n", "Cavalier"]];
      this.moteur.ui.ouvrirPanneau("Promotion du pion", h("div", {},
        h("p", { texte: "Votre pion arrive au bout : en quoi le transformer ?" }),
        h("p", { class: "rangee" }, ...choix.map(([v, nom]) => h("button", { class: "b b-plein", type: "button", texte: nom, onclick: () => { this.moteur.ui.panneauOuvert.onFermer = null; this.moteur.ui.fermerPanneau(); ok(v); } })))), { onFermer: () => ok(null) });
    });
  }
}
