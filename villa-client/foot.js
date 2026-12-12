// Le mini-foot de la villa, façon jeu de foot sur téléphone : ballon collé au pied (petites touches selon la vitesse),
// feinte et protection, passes guidées (au sol, en profondeur, lobées), tir à jauge de puissance avec effet, tête,
// tacle debout et glissé, pressing, gardien joueur ET gardien automatique (un décor sans nom), arbitre (coup d'envoi,
// mi-temps, prolongation, touche / corner / six mètres, fautes), répétition ralentie des buts, caméra de retransmission.
//
// Le ballon reste PARTAGE par rejeu (voir lib/jeux/ballon.js : chaque navigateur et le serveur rejouent la même suite à
// pas fixe depuis la dernière frappe) ; quand un joueur le « tient » aux pieds, le serveur ne calcule plus rien et
// chacun dessine le ballon aux pieds du porteur. Le serveur arbitre la possession, les tacles et les buts.
// AUCUN faux joueur : les équipes sont faites de vraies personnes ; le gardien automatique n'est qu'un décor.
import { CanvasTexture, CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, SphereGeometry, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from "three";
import * as Ballon from "../lib/jeux/ballon.js";
import { h } from "./interface.js";
import { Commandes, Disposition, Sons, retourTiming, vibrer } from "./sport-outils.js";
import { fiche, tuto, tutoAFaire } from "./fiches.js";

export const EQUIPES = [{ nom: "Ouest", couleur: "#2563EB" }, { nom: "Est", couleur: "#DC2626" }];
const CHARGE_MS = 900;          // une frappe atteint sa pleine puissance apres 0,9 s de touche maintenue
// la zone ideale de la jauge (facon « frappe chronometree » des jeux de foot) : relacher dedans = frappe parfaite, bien plus precise
const ZONE0 = 0.62;
const ZONE_L = 0.16;
const COURBE = 0.85;            // (lib/jeux/ballon.js) rad/s de virage pour un effet de 1
const PRISE = 1.05;             // a moins de 1,05 m on controle le ballon (le serveur accepte jusqu'a 1,5 m)
const G = 9.81;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;
const r2 = (n) => Math.round(n * 100) / 100;
const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const TAILLES = [1, 2, 3, 5];
const AXE = new Vector3();

function textureBallon() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#F7F7F7";
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = "#1A1A1A";
  for (let i = 0; i < 12; i++) {
    const x = (i % 6) * 44 + (Math.floor(i / 6) % 2) * 22 + 10;
    const y = Math.floor(i / 6) * 62 + 30;
    g.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(x + Math.cos(a) * 13, y + Math.sin(a) * 13);
    }
    g.fill();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// Le gardien automatique : une silhouette de carton orange avec l'etiquette « GARDIEN AUTO ». Ce n'est pas un joueur.
function mannequin() {
  const g = new Group();
  const m = new MeshStandardMaterial({ color: "#F59E0B", roughness: 0.8 });
  const corps = new Mesh(new CylinderGeometry(0.26, 0.3, 0.95, 12), m);
  corps.position.y = 0.95;
  const tete = new Mesh(new SphereGeometry(0.17, 12, 10), m);
  tete.position.y = 1.62;
  const bras = new Mesh(new CylinderGeometry(0.06, 0.06, 1.15, 8), m);
  bras.rotation.z = Math.PI / 2;
  bras.position.y = 1.3;
  const jambes = new Mesh(new CylinderGeometry(0.22, 0.2, 0.5, 10), new MeshStandardMaterial({ color: "#92400E", roughness: 0.9 }));
  jambes.position.y = 0.25;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = "rgba(0,0,0,0.65)";
  x.fillRect(0, 8, 256, 48);
  x.fillStyle = "#fff";
  x.font = "bold 30px system-ui, sans-serif";
  x.textAlign = "center";
  x.fillText("GARDIEN AUTO", 128, 42);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  const etiq = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  etiq.scale.set(1.5, 0.375, 1);
  etiq.position.y = 2.15;
  g.add(corps, tete, bras, jambes, etiq);
  g.userData.corps = [corps, tete, bras];
  return g;
}

export class Foot {
  constructor(sports, site = "villa") {
    this.sports = sports;
    this.site = site;
    this.B = Ballon.pour(site);
    this.T = this.B.TERRAIN;
    this.MILIEU = { x: (this.T.x0 + this.T.x1) / 2, z: this.T.zc };
    this.y0 = site === "ville" ? 0.13 : 0;          // la hauteur du gazon (en ville, l'herbe du Terrain du quartier est posee a 13 cm)
    this.m = sports.m;
    const m = this.m;
    // ---- le ballon partage
    this.frappe = { ...this.B.centre(), t0: Date.now(), ef: 0, ga: 0 };
    this.dernierT0 = null;
    this.tLocal = performance.now();
    this.sim = this.B.depart(this.frappe);
    this.pos = this.sim;
    this.avenir = [];
    this.vus = 0;
    this.score = { ouest: 0, est: 0 };
    this.tenu = null;                      // { par, depuis } : le ballon est aux pieds de ce joueur
    this.derniereFrappe = 0;
    this.dernierePrise = 0;
    this.bloqueJusqua = 0;                 // un tacle subi : on ne reprend pas le ballon tout de suite
    this.etat = { gardiens: [null, null], equipes: new Map(), match: null, taille: 5, gardienAuto: true };
    this.phaseVue = null;
    this.finAnnoncee = null;
    this.balle = new Mesh(new SphereGeometry(this.B.RAYON, 20, 14), new MeshStandardMaterial({ map: textureBallon(), roughness: 0.55 }));
    this.ombre = new Mesh(new CircleGeometry(this.B.RAYON * 1.15, 18), new MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.35, depthWrite: false }));
    this.ombre.rotation.x = -Math.PI / 2;
    m.scene.add(this.balle, this.ombre);
    // ---- les gardiens automatiques (decor) et l'anneau de la passe visee
    this.gardes = [mannequin(), mannequin()];
    for (const g of this.gardes) { g.visible = false; m.scene.add(g); }
    this.anneau = new Mesh(new RingGeometry(0.5, 0.64, 28), new MeshBasicMaterial({ color: "#FACC15", transparent: true, opacity: 0.85, depthWrite: false }));
    this.anneau.rotation.x = -Math.PI / 2;
    this.anneau.visible = false;
    m.scene.add(this.anneau);
    // ---- ce que fait le joueur
    this.tir = null;                       // { debut, type, aim }
    this.plongeon = null;
    this.glisse = null;                    // tacle glisse en cours
    this.feinte = null;
    this.protege = false;
    this.presse = false;
    this.endurance = 1;
    this.phaseDribble = 0;
    this.garde = { enPlace: false };
    this.vue = "epaule";
    this.vit = new Map();                  // les vitesses des autres joueurs (pour les passes en profondeur)
    this.offs = new Map();                 // ou est le ballon aux pieds des autres (envoye par leur porteur)
    this.bp = null;                        // mon ballon aux pieds : { x, z, vx, vz }
    this.rejeu = null;
    this.derniereTouche = 0;
    this.derniereCible = null;
    this.tacleJusqua = 0;
    // ---- clavier : Espace/F/G/L/R/T/C/X/V (capture : Espace n'y fait pas sauter) ; la manette est branchee par Sports
    addEventListener("keydown", (e) => this.touche(e, true), true);
    addEventListener("keyup", (e) => this.touche(e, false), true);
  }

  // ------------------------------------------------------------------ etat venu du serveur
  moi() { return this.m.moi?.id; }

  pres(d) {
    const c = this.m.controles;
    return Math.hypot(c.pos.x - this.MILIEU.x, c.pos.z - this.MILIEU.z) < d;
  }

  ballon(b, m = {}) {
    if (!b?.frappe) return;
    this.score = b.score || this.score;
    this.tenu = b.tenu || null;
    if (this.tenu?.par !== this.moi()) this.bp = null;
    if (m.resync) this.dernierT0 = null;             // le serveur n'a pas pris notre frappe : on reprend son ballon
    if (b.frappe.t0 !== this.dernierT0) {
      this.dernierT0 = b.frappe.t0;
      // notre propre frappe, renvoyee par le serveur : on garde notre prevision (pas de retour en arriere), sauf si le serveur
      // la voit autrement (gardien automatique present ou non)
      const notre = !m.resync && b.frappe.par === this.moi() && performance.now() - this.derniereFrappe < 1500 && (b.frappe.ga | 0) === ((this.frappe.ga | 0));
      if (!notre) {
        this.frappe = b.frappe;
        this.tLocal = m.t === "ballon" && !m.resync ? performance.now() : performance.now() - Math.max(0, Date.now() - b.frappe.t0);
        this.nouvelleFrappe(m.t === "ballon");
      }
    }
    this.dessinerFoot();
    if (m.but && this.pres(30)) this.but(m);
    if (m.remise && this.pres(35)) {
      const e = m.remise.equipe === 0 || m.remise.equipe === 1 ? EQUIPES[m.remise.equipe].nom : "";
      const sorte = { touche: "Touche", corner: "Corner", six: "Six mètres" }[m.remise.sorte] || "Remise en jeu";
      this.m.ui.banniere(`${sorte} pour ${e}`, "Le ballon est sorti : l’équipe désignée joue en premier.", { duree: 3000 });
      Sons.jouer("sifflet", { v: Sons.distance(0) });
    }
  }

  but(m) {
    const csc = m.equipeButeur === (m.but === "ouest" ? 0 : 1);          // il a marque dans le but de son equipe
    const nomButeur = m.buteur || "";
    this.m.ui.banniere(csc ? `⚽ But contre son camp… ${nomButeur}` : `⚽ BUT ! ${nomButeur}`, `Ouest ${this.score.ouest} – ${this.score.est} Est`, { duree: 4200 });
    Sons.jouer("but", { v: 1 });
    vibrer([40, 40, 90]);
    this.m.secousse?.choc(0.1, 0.4);
    // la fete : tout le monde dans l'equipe qui a marque saute de joie
    const marque = m.but === "ouest" ? 1 : 0;
    if (this.etat.equipes.get(this.moi()) === marque && !csc) { this.m.joueur.geste("celebre", this.m.t, 2.2); this.m.reseau.envoyer({ t: "geste", geste: "celebre" }); }
    if (this.etat.match && !this.rejeu) this.lancerRejeu(m.but);
  }

  etatFoot(f, m = {}) {
    if (!f) return;
    const avant = this.monPoste();
    const phaseAvant = this.etat.match?.phase || null;
    this.etat = { gardiens: f.gardiens || [null, null], equipes: new Map(f.equipes || []), match: f.match || null, taille: f.taille || 5, gardienAuto: f.gardienAuto !== false, terrain: f.terrain || "foot" };
    if (f.score) this.score = f.score;
    const poste = this.monPoste();
    if (poste !== avant) {
      if (poste >= 0) this.prendrePosteGardien(poste);
      else { this.finPlongeon(); this.garde.enPlace = false; }
    }
    this.sports.chasubles();
    this.dessinerFoot(true);
    const phase = this.etat.match?.phase || null;
    if (phase && phase !== phaseAvant && this.pres(45)) this.phaseChangee(phase);
    if (m.debutMatch && this.pres(40)) this.m.ui.banniere("⚽ Match lancé !", `Lancé par ${m.debutMatch} : coup d’envoi dans quelques secondes.`, { duree: 3500 });
    if (m.evt) this.evenement(m.evt);
    if (m.finMatch) this.annoncerFin(m.finMatch, m.finMatch.debut);
  }

  phaseChangee(phase) {
    const ui = this.m.ui;
    const S = `Ouest ${this.score.ouest} – ${this.score.est} Est`;
    if (phase === "mt1") { ui.banniere("⚽ Coup d’envoi !", "1re mi-temps.", { duree: 2500 }); Sons.jouer("sifflet"); }
    else if (phase === "mitemps") { ui.banniere("⏸ Mi-temps", S, { duree: 5000 }); Sons.jouer("sifflet2"); }
    else if (phase === "mt2") { ui.banniere("⚽ 2e mi-temps !", S, { duree: 2500 }); Sons.jouer("sifflet"); }
    else if (phase === "prol") { ui.banniere("⏱ Prolongation", "Égalité : le prochain but gagne !", { dore: true, duree: 4000 }); Sons.jouer("sifflet2"); }
  }

  evenement(e) {
    const proche = this.pres(35);
    if (e.type === "annule" && proche) { this.m.ui.toast("Match arrêté", "Plus personne dans une équipe.", 2800); return; }
    if (e.type === "tirage" && proche) { this.m.ui.toast("🎲 Tirage au sort fait", `${e.n} joueur${e.n > 1 ? "s" : ""} réparti${e.n > 1 ? "s" : ""} dans les deux équipes.`, 3200); return; }
    if (e.type !== "tacle" || !proche) return;
    const nom = (id) => (id === this.moi() ? "vous" : this.m.joueurs?.get(id)?.nom || "quelqu’un");
    const moi = this.moi();
    // l'avatar du tacleur joue le geste (le sien est deja joue chez nous)
    if (e.par !== moi) this.m.joueurs?.get(e.par)?.avatar.geste(e.glisse ? "tacle" : "pied", this.m.t, e.glisse ? 0.8 : 0.5);
    if (e.faute) {
      Sons.jouer("faute");
      this.m.ui.banniere("🟨 Faute !", `${nom(e.par)} ${e.par === moi ? "avez fauché" : "a fauché"} ${nom(e.sur)} par derrière.`, { duree: 2800 });
      if (e.sur === moi) { this.m.joueur.geste("touche", this.m.t, 0.5); vibrer(60); }
      return;
    }
    Sons.jouer("tacle", { v: Sons.distance(Math.hypot(this.m.controles.pos.x - this.MILIEU.x, 0) / 2) });
    if (e.ok) {
      if (e.sur === moi) { this.m.ui.toast("😤 Ballon perdu !", `${nom(e.par)} vous a pris le ballon.`, 1500); vibrer(50); this.m.secousse?.choc(0.06, 0.2); }
      else if (e.par === moi) { this.m.ui.toast("💪 Tacle réussi !", "", 1000); vibrer(30); }
    } else if (e.par === moi) this.m.ui.toast("Tacle raté", e.glisse ? "Trop loin, ou le porteur a protégé la balle." : "Pas assez près.", 900);
    if (e.glisse && !e.ok && e.par === moi) this.tacleJusqua = performance.now() + 700;
  }

  // On prend la place du gardien : on marche jusqu'a la cage (jamais de teleportation), sans toucher a la camera.
  prendrePosteGardien(poste) {
    const c = this.m.controles;
    this.garde.enPlace = false;
    const x = this.B.xGardien(poste);
    const arrive = () => { this.garde.enPlace = true; c.rot = poste ? -Math.PI / 2 : Math.PI / 2; };
    if (Math.hypot(c.pos.x - x, c.pos.z - this.T.zc) < 1.2) arrive();
    else c.allerVers(x, this.T.zc, arrive);
    this.m.ui.toast("🧤 Vous gardez le but !", this.m.telephone ? "Déplacez-vous devant la cage ; « Plonger » quand le ballon arrive." : "Déplacez-vous devant la cage ; Espace pour plonger quand le ballon arrive.", 4500);
  }

  monPoste() {
    const moi = this.moi();
    return this.etat.gardiens.findIndex((g) => g && g.id === moi);
  }

  annoncerFin(s, debut) {
    if (this.finAnnoncee === debut) return;
    this.finAnnoncee = debut;
    if (!this.pres(45)) return;
    const gagnant = s.ouest > s.est ? "Victoire de l’équipe Ouest" : s.est > s.ouest ? "Victoire de l’équipe Est" : "Match nul";
    this.m.ui.banniere(`🏁 Fin du match : Ouest ${s.ouest} – ${s.est} Est`, `${gagnant}${s.prolongation ? " (but en or)" : ""}. Bravo à tous !`, { dore: true, duree: 7000 });
    Sons.jouer("sifflet2");
    this.finRejeu();
  }

  couleurEquipe(id) {
    const e = this.etat.equipes.get(id);
    return e === 0 || e === 1 ? EQUIPES[e].couleur : null;
  }

  // Une nouvelle frappe : on repart de son etat, et l'on connait d'avance la suite (poteaux, parades du gardien automatique…).
  nouvelleFrappe(sonner = true) {
    this.sim = this.B.depart(this.frappe);
    this.avenir = this.B.position(this.frappe, 30).evenements;
    const s = (performance.now() - this.tLocal) / 1000;
    this.vus = this.avenir.filter((e) => e.t < s - 0.1).length;
    const v = Math.hypot(this.frappe.vx, this.frappe.vz);
    if (sonner && v > 1.5 && this.pres(45)) {
      const d = Math.hypot(this.m.controles.pos.x - this.frappe.x, this.m.controles.pos.z - this.frappe.z);
      Sons.jouer(v > 12 ? "frappe" : "passe", { v: Sons.distance(d), p: Math.min(1, v / 19) });
    }
  }

  // ------------------------------------------------------------------ le ballon, chaque image
  // Ou est le pied qui dribble ? { x, z, rot, v } pour moi ou pour un autre joueur.
  porteur(id) {
    if (id === this.moi()) {
      const c = this.m.controles;
      return { x: c.pos.x, z: c.pos.z, rot: c.rot, v: c.vitesse };
    }
    const j = this.m.joueurs?.get(id);
    if (!j) return null;
    return { x: j.groupe.position.x, z: j.groupe.position.z, rot: j.groupe.rotation.y, v: this.vit.get(id)?.v || 0 };
  }

  // Le ballon colle au pied : en courant, il part un peu devant puis revient (une touche par foulee) ; au repos il reste
  // tout pres ; on le change de pied a chaque touche. Protege : il passe de l'autre cote du corps. Feinte : il balaie le corps.
  piedDe(p, id) {
    const vn = Math.min(1, p.v / 5.2);
    const u = id === this.moi() ? this.phaseDribble : this.phaseAutres?.get(id) || 0;
    const th = Math.PI * u;
    let avant = 0.36 + 0.34 * vn * (1 - Math.cos(2 * th)) / 2;
    let cote = 0.1 * Math.sin(th);
    if (id === this.moi()) {
      if (this.protege) { avant = 0.18; cote = 0.34 * (this.coteProtege || 1); }
      if (this.feinte) {
        const k = Math.min(1, (performance.now() - this.feinte.debut) / 320);
        cote = this.feinte.sens * (0.34 - 0.68 * k);
        avant = 0.3;
      }
    }
    const s = Math.sin(p.rot);
    const c = Math.cos(p.rot);
    return { x: p.x + s * avant + c * cote, z: p.z + c * avant - s * cote };
  }

  majBallon(dt, t) {
    const s = (performance.now() - this.tLocal) / 1000;
    const moi = this.moi();
    const avant = this.balle.position.clone();
    let x;
    let y;
    let z;
    let p = null;
    const tenant = this.tenu ? this.porteur(this.tenu.par) : null;
    if (this.tenu && tenant) {
      // aux pieds du porteur : rien n'est calcule par le serveur. Pour le porteur, le ballon a sa propre vie (il roule, on le
      // retouche) ; les autres le voient suivre ses touches (le porteur leur envoie ou est son ballon).
      const r = this.tenu.par === moi ? this.piedMien(dt) : this.piedAutre(dt, tenant, this.tenu.par);
      x = r.x;
      z = r.z;
      y = this.B.RAYON + 0.02;
      p = { x, y, z, vx: 0, vy: 0, vz: 0 };
    } else {
      p = this.B.avancer(this.sim, s);
      x = p.x;
      y = p.y;
      z = p.z;
    }
    // le ballon (il roule, ou tourne sur lui-meme en l'air) et son ombre, qui dit sa hauteur
    this.balle.position.set(x, y + 0.035 + this.y0, z);
    const d = Math.hypot(this.balle.position.x - avant.x, this.balle.position.z - avant.z);
    if (d > 0.0001 && d < 2) {
      const ax = this.balle.position.z - avant.z;
      const az = -(this.balle.position.x - avant.x);
      const n = Math.hypot(ax, az) || 1;
      this.balle.rotateOnWorldAxis(AXE.set(ax / n, 0, az / n), d / this.B.RAYON);
    }
    const haut = Math.max(0, y - this.B.RAYON);
    this.ombre.position.set(x, 0.045 + this.y0, z);
    this.ombre.scale.setScalar(1 + haut * 0.4);
    this.ombre.material.opacity = Math.max(0.08, 0.35 - haut * 0.12);
    this.pos = p;
    return { s, p };
  }

  // ---- mon ballon aux pieds : petites touches a mon rythme, comme dans un jeu de foot. Il part devant a chaque foulee
  // (un peu plus vite que moi), roule, ralentit ; je le rattrape et je le retouche. A l'arret, il se pose a mes pieds.
  piedMien(dt) {
    const c = this.m.controles;
    let bp = this.bp;
    if (!bp) {
      // la prise : on repart du ballon tel qu'il roule (aucun saut), amorti par un premier controle
      const q = this.pos || { vx: 0, vz: 0 };
      bp = this.bp = { x: this.balle.position.x, z: this.balle.position.z, vx: (q.vx || 0) * 0.35, vz: (q.vz || 0) * 0.35, tTouche: 0, envoi: 0 };
    }
    this.tj = (this.tj || 0) + dt;           // le temps du jeu (les touches suivent le rythme du jeu, pas l'horloge)
    const now = performance.now();
    const sx = Math.sin(c.rot);
    const cz = Math.cos(c.rot);
    const v = c.vitesse;
    // il roule et ralentit
    const sp = Math.hypot(bp.vx, bp.vz);
    if (sp > 0) {
      const n = Math.max(0, sp - (1.9 + 0.35 * sp) * dt);
      bp.vx *= n / sp;
      bp.vz *= n / sp;
    }
    const ressort = (tx, tz) => {          // le ballon revient se poser (ressort amorti)
      bp.vx += ((tx - bp.x) * 60 - bp.vx * 15.5) * dt;
      bp.vz += ((tz - bp.z) * 60 - bp.vz * 15.5) * dt;
    };
    let dx = bp.x - c.pos.x;
    let dz = bp.z - c.pos.z;
    let d = Math.hypot(dx, dz);
    const devant = dx * sx + dz * cz;
    if (this.feinte) {
      // la feinte : un toucher de cote, vif, qui passe d'un pied a l'autre
      if (!this.feinte.fait) {
        this.feinte.fait = true;
        const a = c.rot + this.feinte.sens * (Math.PI / 2);
        bp.vx = Math.sin(a) * 3.6;
        bp.vz = Math.cos(a) * 3.6;
      }
    } else if (this.protege) {
      ressort(c.pos.x + sx * 0.14 + Math.cos(c.rot) * 0.42 * (this.coteProtege || 1), c.pos.z + cz * 0.14 - Math.sin(c.rot) * 0.42 * (this.coteProtege || 1));
    } else if (v > 0.55) {
      // une touche : le ballon est a portee de pied (devant, ou tout pres) ; on le relance dans le sens de la course
      if (d < 0.72 && this.tj - bp.tTouche > 0.17 && (devant > -0.15 || d < 0.46)) {
        const vt = Math.max(2, Math.min(8, v * 1.14 + 0.9));
        const a = c.rot + (Math.random() - 0.5) * 0.12;
        bp.vx = Math.sin(a) * vt;
        bp.vz = Math.cos(a) * vt;
        bp.tTouche = this.tj;
        if (this.pres(40)) Sons.jouer("touche", { v: 0.8 });
      }
    } else if (d < 1.4) {
      ressort(c.pos.x + sx * 0.42, c.pos.z + cz * 0.42);
    }
    bp.x += bp.vx * dt;
    bp.z += bp.vz * dt;
    // le grillage
    const R = this.B.RAYON;
    if (bp.x < this.T.x0 + R) { bp.x = this.T.x0 + R; bp.vx = Math.abs(bp.vx) * 0.5; }
    if (bp.x > this.T.x1 - R) { bp.x = this.T.x1 - R; bp.vx = -Math.abs(bp.vx) * 0.5; }
    if (bp.z < this.T.z0 + R) { bp.z = this.T.z0 + R; bp.vz = Math.abs(bp.vz) * 0.5; }
    if (bp.z > this.T.z1 - R) { bp.z = this.T.z1 - R; bp.vz = -Math.abs(bp.vz) * 0.5; }
    dx = bp.x - c.pos.x;
    dz = bp.z - c.pos.z;
    d = Math.hypot(dx, dz);
    // trop loin : on a perdu le ballon (il continue de rouler, libre)
    if (d > 2.7) {
      const f = { x: bp.x, y: this.B.RAYON + 0.02, z: bp.z, vx: bp.vx, vy: 0, vz: bp.vz, ef: 0 };
      this.bp = null;
      this.envoyerFrappe(f);
      return { x: f.x, z: f.z };
    }
    // les autres voient ou est mon ballon (6 fois par seconde au plus)
    if (now - bp.envoi > 160) {
      bp.envoi = now;
      this.m.reseau.envoyer({ s: this.site, t: "foot", action: "balle", dx: r2(dx), dz: r2(dz) });
    }
    return { x: bp.x, z: bp.z };
  }

  // Le ballon d'un autre : il glisse vers l'endroit que son porteur annonce (jamais de saut).
  piedAutre(dt, tenant, id) {
    const o = this.offs.get(id);
    let tx;
    let tz;
    if (o && performance.now() - o.t < 900) { tx = tenant.x + o.dx; tz = tenant.z + o.dz; }
    else {
      this.phaseAutres = this.phaseAutres || new Map();
      this.phaseAutres.set(id, (this.phaseAutres.get(id) || 0) + dt * (0.9 + tenant.v * 0.62));
      const pied = this.piedDe(tenant, id);
      tx = pied.x;
      tz = pied.z;
    }
    const cx = this.balle.position.x;
    const cz = this.balle.position.z;
    const k = 1 - Math.exp(-dt * 16);
    return { x: cx + (tx - cx) * k, z: cz + (tz - cz) * k };
  }

  offsetRecu(m) {
    this.offs.set(m.id, { dx: m.dx, dz: m.dz, t: performance.now() });
  }

  majGardiensAuto(s, p, dt) {
    const actif = this.etat.gardienAuto && this.pres(70);
    for (const cote of [0, 1]) {
      const g = this.gardes[cote];
      const visible = actif && !this.etat.gardiens[cote];
      g.visible = visible;
      if (!visible) continue;
      const sens = cote ? 1 : -1;
      const x = this.B.xGardien(cote);
      // au repos : il suit le ballon, doucement, devant sa cage
      let vise = 0;
      if ((p.x - x) * sens > -9) vise = Math.max(-1, Math.min(1, (p.z - this.T.zc) * 0.5));
      let plonge = 0;
      for (const e of this.avenir) {
        if (e.type !== "gardien" || e.cote !== cote) continue;
        if (s > e.t - 0.32 && s < e.t + 1.1) {
          vise = e.kz;
          if (s > e.t - 0.1) plonge = Math.min(1, (s - (e.t - 0.1)) / 0.2) * (s < e.t + 0.7 ? 1 : Math.max(0, 1 - (s - e.t - 0.7) / 0.4)) * Math.sign(e.kz || 1);
        }
      }
      const cible = this.T.zc + vise;
      const zNouveau = g.userData.zInit ? g.position.z + (cible - g.position.z) * Math.min(1, dt * (plonge ? 14 : 4)) : cible;
      g.userData.zInit = true;
      g.position.set(x, this.y0, zNouveau);
      g.rotation.y = cote ? -Math.PI / 2 : Math.PI / 2;
      g.rotation.x = plonge * 1.2;
    }
  }

  // ------------------------------------------------------------------ chaque image
  maj(dt, t) {
    // le terrain sert au tennis ou au volley : le ballon de foot, les gardiens et le tableau s'effacent
    if (this.etat.terrain !== "foot") {
      this.balle.visible = false;
      this.ombre.visible = false;
      for (const g of this.gardes) g.visible = false;
      this.anneau.visible = false;
      this.hudFoot(false);
      this.relacherTout();
      this.cacheLe = true;
      return;
    }
    if (this.cacheLe) { this.cacheLe = false; this.balle.visible = true; this.ombre.visible = true; }
    const { s, p } = this.majBallon(dt, t);
    this.majGardiensAuto(s, p, dt);
    if (this.rejeu) this.majRejeu(dt);
    else this.majCamera(dt);
    if (!this.pres(55)) { this.hudFoot(false); this.quitterVue(); return; }
    while (this.vus < this.avenir.length && this.avenir[this.vus].t <= s) {
      const e = this.avenir[this.vus++];
      const v = Sons.distance(Math.hypot(this.m.controles.pos.x - p.x, this.m.controles.pos.z - p.z));
      if (e.type === "poteau" && this.pres(30)) { this.m.ui.toast("🥅 Poteau !", "", 1100); Sons.jouer("poteau", { v }); this.m.secousse?.choc(0.04, 0.15); }
      else if (e.type === "gardien" && e.arret && this.pres(35)) { Sons.jouer("parade", { v }); this.m.ui.toast("🧤 Arrêt du gardien !", "", 900); }
    }
    this.majVitesses(dt);
    this.majJoueur(p, s, dt);
    // fin du match : le serveur l'annonce ; si son message se perd, on l'annonce nous-memes
    const mt = this.etat.match;
    if (mt && Date.now() > mt.fin + 4000) {
      this.annoncerFin(this.score, mt.debut);
      this.etat.match = null;
      this.dessinerFoot(true);
    }
    if (mt && mt.phase === "envoi") {
      const n = Math.ceil((mt.phaseFin - Date.now()) / 1000);
      if (n > 0 && n !== this.decompte) { this.decompte = n; Sons.jouer(n === 1 ? "go" : "tick"); }
    }
  }

  majVitesses(dt) {
    if (dt <= 0) return;
    for (const [id, j] of this.m.joueurs || []) {
      const a = this.vit.get(id);
      const x = j.groupe.position.x;
      const z = j.groupe.position.z;
      if (!a) { this.vit.set(id, { x, z, vx: 0, vz: 0, v: 0 }); continue; }
      const k = Math.min(1, dt * 6);
      const vx = (x - a.x) / dt;
      const vz = (z - a.z) / dt;
      if (Math.hypot(vx, vz) < 14) { a.vx += (vx - a.vx) * k; a.vz += (vz - a.vz) * k; }
      a.v = Math.hypot(a.vx, a.vz);
      a.x = x;
      a.z = z;
    }
  }

  majJoueur(p, s, dt) {
    const m = this.m;
    const c = m.controles;
    const poste = this.monPoste();
    const surTerrain = poste >= 0 || (this.B.dansTerrain(c.pos.x, c.pos.z, 0.6) && !m.place && !this.sports.concours && !this.sports.enCombat && !m.carriere);          // (mode carriere : partie solo, le foot libre se tait ; le tir est celui de carrieres-tir.js)
    this.hudFoot(surTerrain);
    const xAvant = this.xBallon ?? p.x;
    this.xBallon = p.x;
    if (!surTerrain) { if (this.actif) { this.actif = false; this.relacherTout(); } return; }
    this.actif = true;
    if (!this.tutoMontre && tutoAFaire(m, "foot") && !m.ui.panneauOuvert) { this.tutoMontre = true; this.tutoriel(); }
    const maintenant = performance.now();
    const moi = this.moi();
    const tiens = this.tenu?.par === moi;
    c.frein = tiens ? (this.protege ? 0.55 : 0.93) : 1;
    if (this.tir && !this.tir.arme) c.frein *= 0.6;
    if (poste >= 0) this.garderLeBut(poste, p, xAvant, maintenant);
    this.majSprint(dt);
    this.majGlisse(dt);
    // prendre le ballon : il est a nos pieds, pas trop vite, pas trop haut ; on s'efface si un adversaire vient de nous le prendre
    const jouable = !this.etat.match || ["mt1", "mt2", "prol"].includes(this.etat.match.phase);
    if (!this.tenu && jouable && !this.plongeon && !this.glisse && maintenant > this.bloqueJusqua && maintenant - this.derniereFrappe > 320 && maintenant - this.dernierePrise > 300) {
      const dist = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
      if (dist < PRISE && p.y < 0.9 && Math.hypot(p.vx, p.vz) < 10 && !this.tir?.arme) {
        this.dernierePrise = maintenant;
        m.reseau.envoyer({ s: this.site, t: "foot", action: "prendre" });
      }
    }
    // la frappe armee part des que le ballon est a portee (ballon libre) ; sinon c'est une frappe depuis les pieds
    if (this.tir?.arme) {
      if (tiens) { this.executerTir(); }
      else if (!this.tenu && Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 1.25 && p.y < 1.7 && maintenant - this.derniereFrappe > 260) { this.executerTir(true); }
      else if (maintenant - this.tir.arme > (this.ballonArrive() ? 900 : 450)) this.tir = null;   // ballon qui arrive : reprise de volee
    }
    // la passe en une touche : le ballon est arrive
    if (this.passeAttente) {
      const libre = !this.tenu && Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 1.25 && p.y < 1.2;
      if (tiens || libre) this.passer(this.passeAttente.type);
      else if (maintenant > this.passeAttente.jusqua || this.tenu) this.passeAttente = null;
    }
    // le tir qu'on arme : on garde sa direction, l'avatar la montre
    if (this.tir && !this.tir.arme) { c.rot = this.tir.aim; m.joueur.groupe.rotation.y = c.rot; }
    // protection
    if (tiens && this.protege && maintenant - (this.dernierEnvoiProtege || 0) > 700) { this.dernierEnvoiProtege = maintenant; m.reseau.envoyer({ s: this.site, t: "foot", action: "proteger" }); }
    if (this.protege && !tiens) this.protege = false;
    if (this.feinte && maintenant - this.feinte.debut > 380) this.feinte = null;
    // jauge de tir et commandes
    const charge = Boolean(this.tir && !this.tir.arme);
    this.elFoot?.classList.toggle("charge", charge);
    if (charge) {
      const ch = this.chargeTir();
      this.elJauge?.style.setProperty("--p", ch.toFixed(3));
      this.elEffet?.style.setProperty("--e", this.effetCourant().toFixed(2));
    }
    // le menu se referme tout seul quand on se remet a courir
    if (this.elMenuFoot?.classList.contains("ouvert")) {
      this.menuTemps = (this.menuTemps || 0) + (c.vitesse > 1 ? dt : -this.menuTemps);
      if (this.menuTemps > 1.2) { this.elMenuFoot.classList.remove("ouvert"); this.menuTemps = 0; }
    }
    this.majAnneau();
    this.majCommandes(tiens);
  }

  relacherTout() {
    this.tir = null;
    this.protege = false;
    this.presse = false;
    this.m.controles.frein = 1;
    this.m.controles.turbo = this.turboAvant ?? this.m.controles.turbo;
    this.anneau.visible = false;
  }

  // ------------------------------------------------------------------ gardien joueur
  // Je garde un but : devant la ligne, dans ma surface ; le ballon qui passe a portee de mes bras (ou de mon plongeon) est
  // repousse. C'est une frappe comme une autre : le serveur l'accepte et annule le but s'il n'est pas encore valide.
  garderLeBut(cote, p, xAvant, maintenant) {
    const c = this.m.controles;
    const sens = cote ? 1 : -1;                                   // vers mon but
    // je suis arrive a ma place : desormais je reste dans ma surface ; parti plus loin (« Aller a… »), on laisse le but
    if (!this.garde.enPlace) { if (Math.hypot(c.pos.x - this.B.xGardien(cote), c.pos.z - this.T.zc) < 1.4) this.garde.enPlace = true; else return; }
    if (Math.hypot(c.pos.x - this.B.xGardien(cote), c.pos.z - this.T.zc) > 5) {
      this.m.reseau.envoyer({ s: this.site, t: "foot", action: "sortir" });
      this.etat.gardiens[cote] = null;
      this.finPlongeon();
      this.garde.enPlace = false;
      this.dessinerFoot(true);
      return;
    }
    c.pos.x = cote ? Math.min(this.T.x1 - 0.25, Math.max(this.T.x1 - 2, c.pos.x)) : Math.max(this.T.x0 + 0.25, Math.min(this.T.x0 + 2, c.pos.x));
    c.pos.z = Math.min(this.T.zc + 2.2, Math.max(this.T.zc - 2.2, c.pos.z));
    const pl = this.plongeon;
    let decale = 0;
    if (pl) {
      // le plongeon : on se jette sur le cote, on reste au sol un instant, on se releve
      const u = (maintenant - pl.debut) / 1000;
      const a = u < 0.18 ? u / 0.18 : u < 0.7 ? 1 : Math.max(0, 1 - (u - 0.7) / 0.35);
      const g = this.m.joueur.groupe;
      decale = pl.sens * 0.5 * a;
      g.rotation.z = pl.sens * (cote ? -1 : 1) * 1.25 * a;
      g.position.z += decale;
      g.position.y += 0.3 * a;
      if (u > 1.05) this.finPlongeon();
    }
    if (this.tenu) return;
    // le ballon passe ma position, vers mon but : est-il a ma portee ?
    const passe = (xAvant - c.pos.x) * sens < 0 && (p.x - c.pos.x) * sens >= 0;
    if (!passe || maintenant - this.derniereFrappe < 200) return;
    const plonge = Boolean(pl) && maintenant - pl.debut < 750;
    const ecartZ = p.z - (c.pos.z + decale);
    if (Math.abs(ecartZ) > (plonge ? 0.75 : 0.5) + this.B.RAYON || p.y > (plonge ? 1.3 : 1.95)) return;
    const v = Math.hypot(p.vx, p.vz);
    // parade : repousse sur le cote, devant le but ; un ballon lent meurt a mes pieds
    const f = v < 7
      ? { vx: -sens * 1.2, vy: 0, vz: ecartZ * 2 }
      : { vx: -p.vx * 0.35, vy: Math.max(1.5, Math.abs(p.vy) * 0.3), vz: p.vz * 0.3 + (ecartZ >= 0 ? 1 : -1) * (2 + v * 0.12) };
    this.envoyerFrappe({ x: p.x, y: p.y, z: p.z, ...f, ef: 0 });
    this.m.ui.toast("🧤 Arrêt !", "", 900);
    Sons.jouer("parade");
    vibrer(40);
  }

  plonger(p) {
    if (this.plongeon) return;
    const c = this.m.controles;
    const zVise = Math.abs(p.vx) > 0.5 ? p.z + p.vz * ((c.pos.x - p.x) / p.vx) : p.z;
    this.plongeon = { debut: performance.now(), sens: zVise >= c.pos.z ? 1 : -1 };
    c.bloque = true;
    this.m.joueur.geste("saut", this.m.t, 0.9);
    this.m.reseau.envoyer({ t: "geste", geste: "plongeon" });
  }

  finPlongeon() {
    if (!this.plongeon) return;
    this.plongeon = null;
    this.m.controles.bloque = false;
    this.m.joueur.groupe.rotation.z = 0;
  }

  // ------------------------------------------------------------------ les gestes : tir, passe, feinte, protection, tacle
  // Qui vise-t-on, que vise-t-on ?
  equipe() { return this.etat.equipes.get(this.moi()); }

  but_attaque() {
    const e = this.equipe();
    if (e === 0) return 1;
    if (e === 1) return 0;
    const c = this.m.controles;
    return c.pos.x > this.MILIEU.x ? 1 : 0;                  // sans equipe : le but du cote ou l'on se trouve
  }

  // Un coup de pouce vers le but : si l'on tire a moins de 40° de la cage, la visee se rapproche de la lucarne la plus proche.
  assistBut(a, p, force = 0.55) {
    const cote = this.but_attaque();
    const xb = cote ? this.T.x1 : this.T.x0;
    const dx = xb - p.x;
    if (Math.abs(dx) < 0.5 || Math.sin(a) * dx <= 0) return a;               // on tourne le dos au but
    const zAim = p.z + (dx / Math.sin(a)) * Math.cos(a);                      // ou le tir croise la ligne de but
    if (Math.abs(zAim - this.T.zc) > 3.4) return a;
    const zVise = this.T.zc + Math.max(-1.25, Math.min(1.25, zAim - this.T.zc));
    const ideal = Math.atan2(dx, zVise - p.z);
    return a + ecart(ideal, a) * force;
  }

  pied() {
    return { x: this.balle.position.x, y: Math.max(this.B.RAYON, this.balle.position.y - 0.035 - this.y0), z: this.balle.position.z };
  }

  // La direction visee : le stick (ou les touches), sinon le regard de l'avatar.
  directionVisee() {
    const c = this.m.controles;
    const e = c.entree();
    return e.n > 0.35 ? Math.atan2(e.x, e.z) : c.rot;
  }

  // L'effet : la composante laterale du stick par rapport a la visee (a droite : le ballon s'incurve a droite).
  effetCourant() {
    if (!this.tir) return 0;
    const e = this.m.controles.entree();
    if (e.n < 0.3) return 0;
    const a = this.tir.aim;
    return Math.max(-1, Math.min(1, e.x * Math.cos(a) - e.z * Math.sin(a)));
  }

  chargeTir() {
    if (!this.tir) return 0;
    return Math.min(1, (performance.now() - this.tir.debut) / CHARGE_MS);
  }

  armerTir(type = "tir") {
    if (this.tir || this.glisse || this.plongeon) return;
    const c = this.m.controles;
    this.tir = { debut: performance.now(), type, aim: this.directionVisee() };
    this.m.joueur.effort?.(0);
    this.elFoot?.classList.add("charge");
    void c;
  }

  lacherTir() {
    if (!this.tir || this.tir.arme) return;
    this.tir.charge = this.chargeTir();
    this.tir.ef = this.effetCourant();
    this.tir.arme = performance.now();
    this.m.joueur.effort?.(null);
    this.elFoot?.classList.remove("charge");
    // si le ballon est deja a nos pieds, il part tout de suite
    if (this.tenu?.par === this.moi() || (!this.tenu && Math.hypot(this.pos.x - this.m.controles.pos.x, this.pos.z - this.m.controles.pos.z) < 1.25)) this.executerTir(!(this.tenu?.par === this.moi()));
  }

  executerTir(libre = false) {
    const tir = this.tir;
    if (!tir) return;
    this.tir = null;
    const c = this.m.controles;
    const p = libre ? this.pos : this.pied();
    const ch = tir.charge ?? 0;
    const lob = tir.type === "lob";
    const place = tir.type === "place";
    const haut = p.y > 0.85;                                                   // ballon en l'air a hauteur de tete : une tete
    // un lob depuis un cote, pas trop loin du but : c'est un centre dans la surface (vers le coequipier vise s'il y en a un)
    if (lob && !haut && Math.abs(p.z - this.T.zc) > 3.8 && Math.abs((this.but_attaque() ? this.T.x1 : this.T.x0) - p.x) < 16) { this.passer("lob"); return; }
    // la zone ideale de la jauge : frappe parfaite (trois fois moins d'erreur) ; trop appuye : le ballon s'envole
    const parfaite = !lob && !haut && ch >= ZONE0 && ch <= ZONE0 + ZONE_L;
    let bruit = (lob ? 1.2 : 0.45) + 2.1 * ch * ch + (ch > 0.98 ? 0.6 : 0);
    if (place) bruit = 0.3 + 0.9 * ch * ch;                                   // le tir place (brosse) : precis, moins puissant
    if (parfaite) bruit *= 0.35;
    let a = this.assistBut(tir.aim, p, lob ? 0.25 : place ? 0.85 : 0.55) + (gauss() * bruit * Math.PI) / 180;
    let v = lob ? 4 + 7 * ch : place ? 7 + 8 * ch : 6 + 13 * ch;
    let vy = (lob ? 4.5 + 3 * ch : place ? 1.6 + 1.2 * ch : 0.5 + 2.4 * ch * ch) * (1 + gauss() * 0.06);
    let ef = tir.ef || 0;
    if (place && !haut && !ef) {
      // le ballon part a l'exterieur et revient vers le centre du but (enroule) : on vise le meme point d'arrivee,
      // en partant de travers de la moitie du virage total (un arc a courbure constante arrive selon sa direction moyenne)
      const xb = this.but_attaque() ? this.T.x1 : this.T.x0;
      const d = Math.hypot(xb - p.x, this.T.zc - p.z);
      const versCentre = ecart(Math.atan2(xb - p.x, this.T.zc - p.z), a);
      if (Math.abs(versCentre) > 0.02 && d > 6) {
        ef = 0.45 * Math.sign(versCentre);
        a -= (ef * COURBE * Math.min(1, v / 12) * (d / v) * 0.75) / 2;
      }
    }
    if (!haut && ch > 0.3 && tir.type !== "lob") {
      if (parfaite) retourTiming(this.m, "vert", place ? "TIR PLACÉ PARFAIT" : "FRAPPE PARFAITE");
      else if (ch > 0.95) retourTiming(this.m, "rouge", "TROP APPUYÉ", "Relâchez dans le cadre blanc de la jauge");
    }
    if (haut) { v = 4 + 8 * ch; vy = Math.max(-0.5, 0.8 - 2 * ch); this.m.joueur.geste("tete", this.m.t, 0.6); this.m.reseau.envoyer({ t: "geste", geste: "tete" }); }
    else { this.m.joueur.geste("pied", this.m.t, 0.5); this.m.reseau.envoyer({ t: "geste", geste: "pied" }); }
    c.rot = a;
    this.envoyerFrappe({ x: p.x, y: haut ? Math.min(1.35, p.y) : this.B.RAYON + 0.02, z: p.z, vx: Math.sin(a) * v, vy: Math.max(0, vy), vz: Math.cos(a) * v, ef });
    if (ch > 0.75) { vibrer(25); this.m.secousse?.choc(0.04 + ch * 0.04, 0.18); }
  }

  // ---- passes : on vise le coequipier le plus proche dans la direction du stick (ou devant soi)
  candidats() {
    const moi = this.moi();
    const mon = this.equipe();
    const c = this.m.controles;
    const l = [];
    for (const [id, j] of this.m.joueurs || []) {
      if (id === moi) continue;
      const e = this.etat.equipes.get(id);
      if (mon !== undefined && e !== mon) continue;                             // dans une equipe : seulement ses coequipiers
      if (!this.B.dansTerrain(j.groupe.position.x, j.groupe.position.z, 0.5)) continue;
      const d = Math.hypot(j.groupe.position.x - c.pos.x, j.groupe.position.z - c.pos.z);
      if (d < 1 || d > 28) continue;
      l.push({ id, x: j.groupe.position.x, z: j.groupe.position.z, d, v: this.vit.get(id) });
    }
    return l;
  }

  choisirCible(avance = 0) {
    const c = this.m.controles;
    const dir = this.directionVisee();
    let meilleur = null;
    for (const k of this.candidats()) {
      let tx = k.x;
      let tz = k.z;
      if (avance && k.v) { tx += k.v.vx * avance; tz += k.v.vz * avance; }
      const a = Math.atan2(tx - c.pos.x, tz - c.pos.z);
      const cone = Math.abs(ecart(a, dir));
      if (cone > 1.0) continue;                                                 // hors d'un cone de 57°
      const note = (1 - cone / 1.0) * 2 - k.d / 22;
      if (!meilleur || note > meilleur.note) meilleur = { ...k, tx, tz, note };
    }
    return meilleur;
  }

  passer(type) {
    const moi = this.moi();
    const tiens = this.tenu?.par === moi;
    const libre = !this.tenu && Math.hypot(this.pos.x - this.m.controles.pos.x, this.pos.z - this.m.controles.pos.z) < 1.25;
    if (!tiens && !libre) {
      // le ballon arrive vers nous : la passe est retenue et part en une touche des qu'il est a nos pieds (passe en une touche)
      if (this.ballonArrive()) this.passeAttente = { type, jusqua: performance.now() + 700 };
      return;
    }
    this.passeAttente = null;
    const c = this.m.controles;
    const p = tiens ? this.pied() : this.pos;
    const cible = this.choisirCible(type === "profondeur" ? 0.75 : 0);
    const dir = this.directionVisee();
    let tx;
    let tz;
    let marque = "";
    if (cible) { tx = cible.tx; tz = cible.tz; marque = cible.id; }
    else {
      // personne : on joue dans la direction visee ; un lob depuis la ligne de touche devient un centre dans la surface
      const L = type === "lob" ? 11 : type === "profondeur" ? 12 : 8;
      tx = p.x + Math.sin(dir) * L;
      tz = p.z + Math.cos(dir) * L;
      if (type === "lob" && Math.abs(p.z - this.T.zc) > 3.8) { const cote = this.but_attaque(); tx = (cote ? this.T.x1 : this.T.x0) + (cote ? -3.2 : 3.2); tz = this.T.zc + gauss() * 0.5; this.m.ui.toast("↗ Centre !", "", 700); }
    }
    tx = Math.max(this.T.x0 + 0.5, Math.min(this.T.x1 - 0.5, tx));
    tz = Math.max(this.T.z0 + 0.5, Math.min(this.T.z1 - 0.5, tz));
    const dx = tx - p.x;
    const dz = tz - p.z;
    const d = Math.max(0.5, Math.hypot(dx, dz));
    let v;
    let vy = 0;
    if (type === "lob") {
      const tf = Math.max(0.7, Math.min(1.55, 0.45 + d * 0.07));
      v = d / (tf * 0.97);
      vy = Math.min(this.B.VY_MAX, (G * tf) / 2);
    } else {
      v = Math.max(5.5, Math.min(17.5, Math.sqrt(25 + 2 * (1.6 + 0.12 * 8) * d))) * (type === "profondeur" ? 1.12 : 1);
      vy = d > 14 ? 0.5 : 0.1;
    }
    v = Math.min(v, this.B.VITESSE_MAX - 0.5);
    const a = Math.atan2(dx, dz) + (gauss() * 1.1 * Math.PI) / 180;
    c.rot = a;
    this.m.joueur.geste("pied", this.m.t, 0.4);
    this.m.reseau.envoyer({ t: "geste", geste: "pied" });
    this.envoyerFrappe({ x: p.x, y: this.B.RAYON + 0.02, z: p.z, vx: Math.sin(a) * v, vy, vz: Math.cos(a) * v, ef: 0 });
    this.derniereCible = marque;
  }

  // Le ballon libre roule vers nous, a moins de 9 m : une passe ou un tir demande maintenant partira en une touche.
  ballonArrive() {
    const p = this.pos;
    if (this.tenu || !p) return false;
    const c = this.m.controles;
    const dx = c.pos.x - p.x;
    const dz = c.pos.z - p.z;
    const d = Math.hypot(dx, dz);
    return d < 9 && p.y < 2 && ((p.vx || 0) * dx + (p.vz || 0) * dz) / Math.max(0.1, d) > 1.5;
  }

  // Un petit anneau jaune sous le coequipier qu'une passe viserait.
  majAnneau() {
    if (this.tenu?.par !== this.moi()) { this.anneau.visible = false; return; }
    const k = this.choisirCible(0);
    if (!k) { this.anneau.visible = false; return; }
    this.anneau.visible = true;
    this.anneau.position.set(k.x, 0.07 + this.y0, k.z);
    this.anneau.scale.setScalar(1 + 0.08 * Math.sin(performance.now() / 120));
  }

  feinter() {
    if (this.tenu?.par !== this.moi() || this.feinte) return;
    // le cote de la feinte : celui ou l'on pousse le stick (comme un crochet dans les jeux de foot), sinon au hasard
    const e = this.m.controles.entree();
    const lat = e.n > 0.3 ? e.x * Math.cos(this.m.controles.rot) - e.z * Math.sin(this.m.controles.rot) : 0;
    const sens = Math.abs(lat) > 0.25 ? Math.sign(lat) : Math.random() < 0.5 ? 1 : -1;
    this.feinte = { debut: performance.now(), sens };
    this.m.joueur.geste("feinte", this.m.t, 0.45);
    this.m.reseau.envoyer({ t: "geste", geste: "feinte" });
    // un decrochage : on file de cote une fraction de seconde
    const c = this.m.controles;
    const a = c.rot + sens * Math.PI / 2;
    this.m.monde.collisions.deplacer(c.pos, Math.sin(a) * 0.45, Math.cos(a) * 0.45);
  }

  proteger(actif) {
    if (actif && this.tenu?.par !== this.moi()) return;
    this.protege = actif;
    if (actif) {
      // le ballon se met du cote oppose a l'adversaire le plus proche
      const c = this.m.controles;
      let pire = null;
      for (const [id, j] of this.m.joueurs || []) {
        const e = this.etat.equipes.get(id);
        const mon = this.equipe();
        if (mon !== undefined && e === mon) continue;
        const d = Math.hypot(j.groupe.position.x - c.pos.x, j.groupe.position.z - c.pos.z);
        if (d < 8 && (!pire || d < pire.d)) pire = { d, x: j.groupe.position.x - c.pos.x, z: j.groupe.position.z - c.pos.z };
      }
      this.coteProtege = pire ? (pire.x * Math.cos(c.rot) - pire.z * Math.sin(c.rot) > 0 ? -1 : 1) : 1;
    }
  }

  // ---- tacle : debout (pied) ou glisse
  tacler(glisse) {
    const maintenant = performance.now();
    if (maintenant < this.tacleJusqua || this.glisse || this.plongeon || this.tenu?.par === this.moi()) return;
    this.tacleJusqua = maintenant + (glisse ? 2200 : 1000);
    const c = this.m.controles;
    // vers le porteur le plus proche (l'avatar se tourne vers lui)
    if (this.tenu) {
      const j = this.m.joueurs?.get(this.tenu.par);
      if (j) c.rot = Math.atan2(j.groupe.position.x - c.pos.x, j.groupe.position.z - c.pos.z);
    }
    this.m.reseau.envoyer({ s: this.site, t: "foot", action: "tacle", glisse });
    if (glisse) {
      this.glisse = { debut: maintenant, dir: c.rot };
      c.bloque = true;
      this.m.joueur.geste("tacle", this.m.t, 0.8);
      this.m.reseau.envoyer({ t: "geste", geste: "tacle" });
      Sons.jouer("tacle", { v: 0.8 });
    } else {
      this.m.joueur.geste("pied", this.m.t, 0.5);
      this.m.reseau.envoyer({ t: "geste", geste: "pied" });
      this.m.monde.collisions.deplacer(c.pos, Math.sin(c.rot) * 0.4, Math.cos(c.rot) * 0.4);
    }
  }

  majGlisse(dt) {
    const g = this.glisse;
    if (!g) return;
    const c = this.m.controles;
    const u = (performance.now() - g.debut) / 1000;
    const v = Math.max(0, 7.5 * (1 - u / 0.62));
    this.m.monde.collisions.deplacer(c.pos, Math.sin(g.dir) * v * dt, Math.cos(g.dir) * v * dt);
    c.rot = g.dir;
    if (u > 0.78) { this.glisse = null; if (!this.plongeon) c.bloque = false; }
  }

  // ---- pressing : un sprint qui se vide en 2 s et se recharge
  majSprint(dt) {
    const c = this.m.controles;
    if (this.presse && this.endurance > 0.02) {
      if (this.turboAvant === undefined) this.turboAvant = c.turbo;
      c.turbo = this.turboAvant * 1.28;
      this.endurance = Math.max(0, this.endurance - dt / 2.2);
    } else {
      if (this.turboAvant !== undefined) { c.turbo = this.turboAvant; this.turboAvant = undefined; }
      this.endurance = Math.min(1, this.endurance + dt / 3.5);
    }
    this.elEndurance?.style.setProperty("--p", this.endurance.toFixed(2));
  }

  envoyerFrappe(f) {
    const q = { x: r2(f.x), y: r2(f.y), z: r2(f.z), vx: r2(f.vx), vy: r2(f.vy), vz: r2(f.vz), ef: r2(f.ef || 0) };
    const gardiens = this.etat.gardiens;
    q.ga = this.etat.gardienAuto ? (gardiens[0] ? 0 : 1) | (gardiens[1] ? 0 : 2) : 0;
    this.derniereFrappe = performance.now();
    this.tenu = null;
    this.frappe = { ...q, t0: Date.now(), par: this.moi() };
    this.tLocal = performance.now();
    this.nouvelleFrappe();
    this.m.reseau.envoyer({ s: this.site, t: "ballon", ...q });
  }

  // ------------------------------------------------------------------ commandes : clavier, manette, boutons ronds
  toucheFoot(k, bas, e) {
    // (rendu vrai quand la touche est prise)
    switch (k) {
      case " ": this.actionA(bas); return true;
      case "b": if (bas ? this.attaque() : this.tir) { if (bas) this.armerTir("place"); else this.lacherTir(); } return true;
      case "f": if (bas) this.actionB(); return true;
      case "g": if (bas) this.actionX(true); else this.actionX(false); return true;
      case "l": if (bas) this.actionY(true); else this.actionY(false); return true;
      case "r": if (bas) this.feinter(); return true;
      case "t": this.proteger(bas); return true;
      case "c": if (bas) this.tacler(true); return true;
      case "x": this.presse = bas; return true;
      case "v": if (bas && !e.repeat) this.changerVue(); return true;
      default: return false;
    }
  }

  touche(e, bas) {
    if (!this.elFoot || e.target.closest?.("input, textarea, select")) return;
    const k = e.key.toLowerCase();
    if (!" fglrtcxvb".includes(k) || k.length !== 1) return;
    if (this.m.ui.panneauOuvert || this.concoursActif()) return;
    if (bas && e.repeat) { if (k === " " || k === "l" || k === "b") { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (this.toucheFoot(k, bas, e)) { e.preventDefault(); if (k === " " || k === "l" || k === "g" || k === "b") e.stopImmediatePropagation(); }
  }

  concoursActif() { return Boolean(this.sports.concours); }

  // Les boutons A, B, X, Y s'adaptent a la situation : avec le ballon (tir, passe, profondeur, lob), sans lui (tacle, tacle glisse, presser).
  situation() {
    const moi = this.moi();
    if (this.monPoste() >= 0 && this.tenu?.par !== moi) return "gardien";
    if (this.tenu?.par === moi) return "porteur";
    if (this.tenu) return "defenseur";
    const proche = Math.hypot(this.pos.x - this.m.controles.pos.x, this.pos.z - this.m.controles.pos.z) < 1.9;
    return proche ? "libre" : "poursuite";
  }

  actionA(bas) {
    const s = this.situation();
    if (s === "gardien") { if (bas) this.plonger(this.sim); return; }
    if (s === "defenseur") { if (bas) this.tacler(false); return; }
    if (bas) this.armerTir("tir"); else this.lacherTir();
  }

  // Avec le ballon, ou quand il roule vers nous (jeu en une touche : le geste part des qu'il arrive au pied).
  attaque(s = this.situation()) {
    return s === "porteur" || s === "libre" || (s === "poursuite" && this.ballonArrive());
  }

  actionB() {
    const s = this.situation();
    if (s === "gardien") return;
    if (s === "defenseur") { this.tacler(true); return; }
    if (this.attaque(s)) this.passer("sol");
  }

  actionX(bas) {
    const s = this.situation();
    if (this.attaque(s)) { if (bas) this.passer("profondeur"); return; }
    this.presse = bas;
  }

  actionY(bas) {
    const s = this.situation();
    if (this.attaque(s) || this.tir?.type === "lob") { if (bas) this.armerTir("lob"); else this.lacherTir(); }
  }

  // Manette : A tir/tacle, B passe/glisse, X profondeur/presser, Y lob, RB feinte, LT proteger, RT presser, LB vue.
  manette(g, dt) {
    if (!this.elFoot || this.m.ui.panneauOuvert || this.concoursActif()) return false;
    if (Disposition.pro()) return this.manettePro(g);
    const ap = g.appuis;
    const te = g.tenus;
    if (ap.has("a")) this.actionA(true);
    if (!te.has("a") && this.manetteA) this.actionA(false);
    this.manetteA = te.has("a");
    if (ap.has("b")) this.actionB();
    if (ap.has("x")) this.actionX(true);
    if (!te.has("x") && this.manetteX) this.actionX(false);
    this.manetteX = te.has("x");
    if (ap.has("y")) this.actionY(true);
    if (!te.has("y") && this.manetteY) this.actionY(false);
    this.manetteY = te.has("y");
    if (ap.has("rb")) this.feinter();
    if (ap.has("lb")) this.changerVue();
    const lt = g.frein > 0.4;
    if (lt !== this.manetteLT) { this.manetteLT = lt; this.proteger(lt); }
    const rt = g.gaz > 0.4;
    if (rt !== this.manetteRT) { this.manetteRT = rt; this.presse = rt; }
    void dt;
    return true;
  }

  // Manette, disposition des jeux de foot (FC, eFootball) : A passe, B tir (RB + B : tir place), X lob / centre,
  // Y profondeur, R3 feinte, LT proteger, RT sprint, LB vue ; sans ballon : B tacle, X glisse, A (maintenu) presser.
  manettePro(g) {
    const ap = g.appuis;
    const te = g.tenus;
    const s = this.situation();
    const attaque = s === "porteur" || s === "libre";
    const ballonVient = !attaque && s !== "gardien" && s !== "defenseur" && this.ballonArrive();   // en une touche : demande avant l'arrivee
    if (ap.has("b")) {
      if (attaque || ballonVient) this.armerTir(te.has("rb") ? "place" : "tir");
      else if (s === "gardien") this.plonger(this.sim);
      else this.tacler(false);
    }
    if (!te.has("b") && this.manetteB && this.tir && !this.tir.arme) this.lacherTir();
    this.manetteB = te.has("b");
    if (ap.has("a")) {
      if (attaque || ballonVient) this.passer("sol");
      else if (s === "gardien") this.plonger(this.sim);
    }
    if (ap.has("x")) {
      if (attaque || ballonVient) this.armerTir("lob");
      else if (s !== "gardien") this.tacler(true);
    }
    if (!te.has("x") && this.manetteX && this.tir?.type === "lob" && !this.tir.arme) this.lacherTir();
    this.manetteX = te.has("x");
    if (ap.has("y") && (attaque || ballonVient)) this.passer("profondeur");
    if (ap.has("r3") || (ap.has("rb") && !te.has("b") && s === "porteur" && !this.tir)) this.feinter();
    if (ap.has("lb")) this.changerVue();
    const lt = g.frein > 0.4;
    if (lt !== this.manetteLT) { this.manetteLT = lt; this.proteger(lt); }
    const presse = g.gaz > 0.4 || (!attaque && s !== "gardien" && te.has("a"));
    if (presse !== this.manetteRT) { this.manetteRT = presse; this.presse = presse; }
    return true;
  }

  majCommandes(tiens) {
    if (!this.cmd) return;
    const s = this.situation();
    const set = (id, o) => this.cmd.maj(id, o);
    const ch = this.tir && !this.tir.arme ? this.chargeTir() : 0;
    if (s === "porteur" || s === "libre") {
      set("a", { icone: "⚽", libelle: "Tir", charge: ch });
      set("b", { icone: "➜", libelle: "Passe" });
      set("x", { icone: "⇗", libelle: "Profond." });
      set("y", { icone: "⤴", libelle: "Lob", charge: this.tir?.type === "lob" ? ch : 0 });
      set("f", { icone: "↔", libelle: "Feinte", cache: !tiens });
      set("p", { icone: "🛡", libelle: "Protéger", cache: !tiens });
      set("z", { icone: "🎯", libelle: "Tir placé", charge: this.tir?.type === "place" ? ch : 0 });
    } else if (s === "gardien") {
      set("a", { icone: "🧤", libelle: "Plonger" });
      set("b", { cache: true });
      set("x", { cache: true });
      set("y", { cache: true });
      set("f", { cache: true });
      set("p", { cache: true });
      set("z", { cache: true });
    } else {
      set("a", { icone: "🦶", libelle: "Tacle", actif: s === "defenseur" || s === "poursuite", cache: false });
      set("b", { icone: "🛷", libelle: "Glissé", actif: s === "defenseur" });
      set("x", { icone: "💨", libelle: "Presser", charge: 1 - this.endurance });
      set("y", { cache: true });
      set("f", { cache: true });
      set("p", { cache: true });
      set("z", { cache: true });
    }
  }

  // ------------------------------------------------------------------ la vue : epaule, retransmission, du dessus
  changerVue() {
    const ordre = ["epaule", "tele", "haut"];
    this.vue = ordre[(ordre.indexOf(this.vue) + 1) % ordre.length];
    this.m.ui.toast(this.vue === "epaule" ? "🎥 Vue épaule" : this.vue === "tele" ? "📺 Vue retransmission" : "🛰 Vue du dessus", "", 1100);
    if (this.vue === "epaule") this.quitterVue();
    this.dessinerFoot(true);
  }

  quitterVue() {
    const c = this.m.controles;
    if (c.vueLibre && this.vueActive) { c.vueLibre = false; this.vueActive = false; }
  }

  majCamera(dt) {
    const c = this.m.controles;
    if (this.vue === "epaule" || !this.elFoot || !this.pres(40) || this.m.place) { this.quitterVue(); return; }
    this.vueActive = true;
    c.vueLibre = true;
    c.lacet = 0;                                       // les directions du stick restent justes : « haut » = vers le nord
    const b = this.balle.position;
    this.camX = (this.camX ?? b.x) + (Math.max(this.T.x0 + 3, Math.min(this.T.x1 - 3, b.x)) - (this.camX ?? b.x)) * Math.min(1, dt * 2.5);
    const cam = this.m.camera;
    if (this.vue === "tele") {
      cam.position.set(this.camX, 6.2, this.T.z1 + 8.5);
      cam.lookAt(this.camX + (b.x - this.camX) * 0.6, 0.4, this.T.zc - 0.5);
    } else {
      cam.position.set(this.MILIEU.x, 21, this.T.zc + 4);
      cam.lookAt(this.MILIEU.x, 0, this.T.zc - 0.2);
    }
  }

  // ------------------------------------------------------------------ la repetition ralentie d'un but
  lancerRejeu(but) {
    const f = this.frappe;
    if (!f || !this.pres(40)) return;
    const sim = this.B.avancer(this.B.depart(f), 30);
    if (!sim.but) return;
    const tBut = sim.apres;
    const debut = Math.max(0, tBut - 1.9);
    const mat = new MeshStandardMaterial({ color: "#FDE68A", emissive: "#F59E0B", emissiveIntensity: 0.6 });
    const fantome = new Mesh(new SphereGeometry(this.B.RAYON * 1.25, 14, 10), mat);
    this.m.scene.add(fantome);
    this.rejeu = { f, tBut, debut, fantome, but, lance: performance.now() + 900, vitesse: 0.4, sim: null };
    this.m.ui.toast("🎬 Ralenti du but", this.m.telephone ? "Touchez pour passer." : "Cliquez ou Échap pour passer.", 2000);
    this.m.controles.bloque = true;
    this.clicRejeu = () => this.finRejeu();
    this.m.controles.el?.addEventListener("pointerdown", this.clicRejeu, { once: true });
  }

  majRejeu(dt) {
    const r = this.rejeu;
    const c = this.m.controles;
    const now = performance.now();
    if (now < r.lance) return;
    if (!r.sim) { r.sim = this.B.depart(r.f); r.t0 = now; this.vueActive = true; c.vueLibre = true; }
    const s = r.debut + ((now - r.t0) / 1000) * r.vitesse;
    const p = this.B.avancer(r.sim, Math.min(s, r.tBut + 0.6));
    r.fantome.position.set(p.x, p.y + 0.035 + this.y0, p.z);
    // la camera : devant le but, un peu de cote et haut, regardant le ballon
    const sens = r.but === "est" ? 1 : -1;
    const cam = this.m.camera;
    cam.position.set((r.but === "est" ? this.T.x1 : this.T.x0) - sens * 7, 2.4, this.T.zc + 4.2);
    cam.lookAt(p.x, Math.max(0.3, p.y), p.z);
    if (s > r.tBut + 0.6 || now - r.t0 > 8000) this.finRejeu();
    void dt;
  }

  finRejeu() {
    const r = this.rejeu;
    if (!r) return;
    this.rejeu = null;
    r.fantome.removeFromParent();
    r.fantome.geometry.dispose();
    r.fantome.material.dispose();
    const c = this.m.controles;
    c.bloque = false;
    if (this.vue === "epaule") this.quitterVue();
    c.el?.removeEventListener("pointerdown", this.clicRejeu);
  }

  // ------------------------------------------------------------------ le tableau, les commandes, le menu
  tutoriel() {
    tuto(this.m, "foot");      // cinq ecrans avec les touches du clavier, de la manette et du tactile (fiches.js)
  }

  hudFoot(visible) {
    if (!visible) {
      if (this.elFoot) {
        this.elFoot.remove(); this.elMenuFoot?.remove(); this.cmd?.retirer(); this.elAide?.remove(); this.elJauge?.remove();
        this.elFoot = this.elMenuFoot = this.cmd = this.elAide = this.elJauge = this.elEndurance = null;
        this.tir = null;
        this.m.controles.frein = 1;
      }
      return;
    }
    if (this.elFoot) return;
    const m = this.m;
    this.elScoreFoot = h("b", { class: "score-foot" });
    this.elMenuBtn = h("button", { class: "foot-menu-btn", type: "button", "aria-label": "Menu du mini-foot", texte: "⚽", onclick: () => this.elMenuFoot.classList.toggle("ouvert") });
    this.elRoles = h("div", { class: "rangee roles-foot" });
    this.elFoot = h("div", { class: "hud-foot" }, this.elScoreFoot, this.elMenuBtn);
    this.elMenuFoot = h("div", { class: "menu-foot" }, this.elRoles);
    this.elJauge = h("div", { class: "jauge-foot" }, h("span", { class: "barre" }, h("i", { class: "plein" }), h("b", { class: "zone-ideale", style: { "--z0": String(ZONE0), "--zl": String(ZONE_L) } })), h("b", { class: "effet" }, h("i")), h("small", { texte: "Relâchez dans le cadre blanc · effet ↔" }));
    this.elEndurance = h("i");
    m.ui.hud.append(this.elFoot, this.elMenuFoot, this.elJauge);
    this.elEffet = this.elJauge.querySelector(".effet");
    if (m.telephone) {
      this.cmd = new Commandes(m.ui.hud, [
        { id: "a", icone: "⚽", libelle: "Tir", taille: "gros", bas: () => this.actionA(true), haut: () => this.actionA(false) },
        { id: "b", icone: "➜", libelle: "Passe", taille: "moyen", bas: () => this.actionB() },
        { id: "x", icone: "⇗", libelle: "Profond.", taille: "moyen", bas: () => this.actionX(true), haut: () => this.actionX(false) },
        { id: "y", icone: "⤴", libelle: "Lob", taille: "moyen", bas: () => this.actionY(true), haut: () => this.actionY(false) },
        { id: "f", icone: "↔", libelle: "Feinte", taille: "petit", bas: () => this.feinter() },
        { id: "p", icone: "🛡", libelle: "Protéger", taille: "petit", bas: () => this.proteger(true), haut: () => this.proteger(false) },
        { id: "z", icone: "🎯", libelle: "Tir placé", taille: "petit", bas: () => this.armerTir("place"), haut: () => this.lacherTir() },
      ], "cmd-foot");
    } else {
      this.elAide = h("div", { class: "aide-touches" }, h("small", { texte: "Espace tir (maintenu) / tacle · B tir placé · F passe · G profondeur · L lob / centre · R feinte (+ Q/D : côté) · T protéger · C glissé · X presser · V vue" }));
      m.ui.hud.append(this.elAide);
    }
    this.dessinerFoot(true);
  }

  dessinerFoot(roles = false) {
    if (!this.elFoot) return;
    const mt = this.etat.match;
    const reste = mt ? Math.max(0, (mt.phaseFin || mt.fin) - Date.now()) : 0;
    const chrono = mt ? ` · ⏱ ${Math.floor(reste / 60000)}:${String(Math.floor((reste % 60000) / 1000)).padStart(2, "0")}` : "";
    const phase = mt ? { envoi: "Coup d’envoi", mt1: "1re MT", mitemps: "Mi-temps", mt2: "2e MT", prol: "Prolongation", "but-en-or": "But en or" }[mt.phase] || "" : "";
    this.elFoot.classList.toggle("en-jeu", this.etat.equipes.has(this.moi()) || Boolean(mt));
    this.elScoreFoot.textContent = `⚽ Ouest ${this.score.ouest} – ${this.score.est} Est${chrono}${phase ? ` · ${phase}` : ""}`;
    if (!roles) return;
    const moi = this.moi();
    const poste = this.monPoste();
    const equipe = this.etat.equipes.get(moi);
    const envoyer = (action, extra = {}) => this.m.reseau.envoyer({ s: this.site, t: "foot", action, ...extra });
    const b = [];
    // gardien : on marche jusqu'a la cage puis on prend le poste (aucune teleportation)
    if (poste >= 0) b.push(h("button", { class: "b", type: "button", texte: "✋ Sortir du but", onclick: () => envoyer("sortir") }));
    else {
      for (const cote of [0, 1]) {
        if (!this.etat.gardiens[cote]) {
          b.push(h("button", { class: "b", type: "button", texte: `🧤 Garder le but ${cote ? "est" : "ouest"}`, onclick: () => this.demanderBut(cote) }));
        }
      }
    }
    for (const cote of [0, 1]) {
      b.push(h("button", { class: `b equipe${equipe === cote ? " actif" : ""}`, type: "button", style: { "--e": EQUIPES[cote].couleur }, "aria-pressed": String(equipe === cote), texte: `👕 ${EQUIPES[cote].nom}`, onclick: () => envoyer("equipe", { cote: equipe === cote ? -1 : cote }) }));
    }
    if (!mt) {
      b.push(h("button", { class: "b", type: "button", texte: "🎲 Tirage", title: "Répartit au hasard tous ceux qui sont sur le terrain", onclick: () => envoyer("tirage") }));
      b.push(h("div", { class: "format-foot" }, ...TAILLES.map((n) => h("button", { class: `b petit${this.etat.taille === n ? " actif" : ""}`, type: "button", "aria-pressed": String(this.etat.taille === n), texte: `${n}v${n}`, onclick: () => envoyer("mode", { taille: n }) }))));
      b.push(h("button", { class: "b b-plein", type: "button", texte: "▶ Match (5 min)", onclick: () => { this.elMenuFoot.classList.remove("ouvert"); fiche(this.m, "match-foot", () => envoyer("match")); } }));
    }
    if (poste < 0 && this.site === "villa") b.push(h("button", { class: "b defi-foot", type: "button", texte: "🎯 Défi de tirs (solo)", onclick: () => { this.elMenuFoot.classList.remove("ouvert"); this.sports.defiFoot(); } }));
    if (this.site === "villa") b.push(h("div", { class: "format-foot" }, h("button", { class: "b petit actif", type: "button", texte: "⚽ Foot", "aria-pressed": "true" }), h("button", { class: "b petit", type: "button", texte: "🏐 Volley", onclick: () => { this.elMenuFoot.classList.remove("ouvert"); this.m.reseau.envoyer({ t: "rally", court: "terrain", action: "sport", sport: "volley" }); } }), h("button", { class: "b petit", type: "button", texte: "🎾 Tennis", onclick: () => { this.elMenuFoot.classList.remove("ouvert"); this.m.reseau.envoyer({ t: "rally", court: "terrain", action: "sport", sport: "tennis" }); } })));
    b.push(h("button", { class: "b", type: "button", texte: `🧤 Gardien auto : ${this.etat.gardienAuto ? "oui" : "non"}`, title: "Un décor sans nom qui garde une cage vide : ce n’est pas un joueur", "aria-pressed": String(this.etat.gardienAuto), onclick: () => envoyer("gardienauto", { actif: !this.etat.gardienAuto }) }));
    b.push(h("button", { class: "b", type: "button", texte: this.vue === "epaule" ? "🎥 Vue épaule" : this.vue === "tele" ? "📺 Vue retransmission" : "🛰 Vue du dessus", onclick: () => this.changerVue() }));
    b.push(h("button", { class: "b", type: "button", texte: Sons.coupe() ? "🔇 Son coupé" : "🔊 Son", onclick: () => { Sons.basculer(); this.dessinerFoot(true); } }));
    b.push(h("button", { class: "b", type: "button", texte: Disposition.libelle(), title: "Style FC / eFootball : A passe, B tir, X lob, Y profondeur, RB + B tir placé, RT sprint", onclick: () => { Disposition.basculer(); this.dessinerFoot(true); } }));
    b.push(h("button", { class: "b", type: "button", texte: "❓ Aide", onclick: () => { this.elMenuFoot.classList.remove("ouvert"); this.tutoriel(); } }));
    const gardiens = this.etat.gardiens.map((g, cote) => (g ? `${cote ? "Est" : "Ouest"} : ${g.nom}` : null)).filter(Boolean);
    if (gardiens.length) b.push(h("small", { class: "gardiens-foot", texte: `🧤 ${gardiens.join(" · ")}` }));
    this.elRoles.replaceChildren(...b);
  }

  // On va jusqu'a la cage, puis on demande le poste (le serveur veut qu'on soit a moins de 7 m).
  demanderBut(cote) {
    const c = this.m.controles;
    const x = this.B.xGardien(cote);
    this.elMenuFoot?.classList.remove("ouvert");
    const envoyer = () => this.m.reseau.envoyer({ s: this.site, t: "foot", action: "gardien", cote });
    if (Math.hypot(c.pos.x - x, c.pos.z - this.T.zc) < 6) envoyer();
    else { this.m.ui.toast("🧤 En route vers la cage…", "", 1600); c.allerVers(x, this.T.zc, envoyer); }
  }
}
