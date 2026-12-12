// La POURSUITE facon GTA (cote navigateur) : les voitures de police PNJ (decor, jamais des joueurs : etiquette « Police »),
// l'helicoptere et son projecteur, les camions, les barrages et les herses ; les VRAIES BALLES (traceurs, etincelles, douilles,
// bruit de tir genere par code) ; fumee, flammes, portieres, explosion ; sirenes, rotor, musique de tension ; ralenti court et
// camera qui tremble. Le serveur decide de tout (villa-serveur/ville-poursuite.js) : ici on montre et on fait du bruit.
import { AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, SRGBColorSpace, Sprite, SpriteMaterial } from "three";
import * as V from "../lib/jeux/ville.js";
import * as P from "../lib/jeux/poursuite.js";
import { animerVehicule, clignoter, contexteAudio, creerVehicule, gyrophare, MODELES } from "./conduite.js";
import { animerAeronef, habillerHelicoPolice } from "./aeronefs.js";

const norme = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------- les textures (dessinees par code)
let texDisque = null;
function disque() {
  if (texDisque) return texDisque;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, "rgba(255,255,255,1)"); d.addColorStop(0.4, "rgba(255,255,255,0.55)"); d.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  texDisque = new CanvasTexture(c);
  return texDisque;
}
let texEtiquette = null;
function etiquette() {
  if (!texEtiquette) {
    const c = document.createElement("canvas"); c.width = 128; c.height = 40;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(15,30,80,0.9)"; g.beginPath(); g.roundRect(2, 2, 124, 36, 10); g.fill();
    g.strokeStyle = "#60a5fa"; g.lineWidth = 2; g.stroke();
    g.fillStyle = "#fff"; g.font = "bold 22px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("POLICE", 64, 21);
    texEtiquette = new CanvasTexture(c); texEtiquette.colorSpace = SRGBColorSpace;
  }
  const s = new Sprite(new SpriteMaterial({ map: texEtiquette, depthWrite: false, transparent: true, toneMapped: false }));
  s.scale.set(1.1, 0.34, 1); s.renderOrder = 8;
  return s;
}
let texHerse = null;
function textureHerse() {
  if (texHerse) return texHerse;
  const c = document.createElement("canvas"); c.width = 256; c.height = 32;
  const g = c.getContext("2d");
  g.fillStyle = "#1c1f26"; g.fillRect(0, 0, 256, 32);
  g.fillStyle = "#d1d5db";
  for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 16, 32); g.lineTo(i * 16 + 8, 2); g.lineTo(i * 16 + 16, 32); g.fill(); }
  texHerse = new CanvasTexture(c); texHerse.colorSpace = SRGBColorSpace;
  return texHerse;
}

// ---------------------------------------------------------------- les bruits (synthetises)
function bruit(sorte, volume = 1, hauteur = 1) {
  const ctx = contexteAudio();
  if (!ctx || volume < 0.02) return;
  try {
    const t = ctx.currentTime;
    const sortie = ctx.createGain(); sortie.connect(ctx.destination);
    const tampon = (dur, puissance = 3) => {
      const n = Math.floor(ctx.sampleRate * dur); const b = ctx.createBuffer(1, n, ctx.sampleRate); const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, puissance);
      const s = ctx.createBufferSource(); s.buffer = b; return s;
    };
    if (sorte === "tir") {
      const s = tampon(0.2, 3); const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2600 * hauteur;
      sortie.gain.value = 0.5 * volume; s.connect(f).connect(sortie); s.start(t);
      const o = ctx.createOscillator(); o.type = "square"; o.frequency.setValueAtTime(170 * hauteur, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.13);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.32 * volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      o.connect(g).connect(sortie); o.start(t); o.stop(t + 0.18);
    } else if (sorte === "ricochet") {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(2600, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.22);
      sortie.gain.setValueAtTime(0.1 * volume, t); sortie.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(sortie); o.start(t); o.stop(t + 0.26);
    } else if (sorte === "metal") {
      const s = tampon(0.14, 4); const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 3;
      sortie.gain.value = 0.35 * volume; s.connect(f).connect(sortie); s.start(t);
      const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = 520; const g = ctx.createGain(); g.gain.setValueAtTime(0.12 * volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(sortie); o.start(t); o.stop(t + 0.2);
    } else if (sorte === "sifflement") {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(3000, t); o.frequency.exponentialRampToValueAtTime(1200, t + 0.12);
      sortie.gain.setValueAtTime(0.06 * volume, t); sortie.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(sortie); o.start(t); o.stop(t + 0.16);
    } else if (sorte === "explosion") {
      const s = tampon(1.6, 2); const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(120, t + 1.4);
      sortie.gain.value = 0.9 * volume; s.connect(f).connect(sortie); s.start(t);
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.9);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.7 * volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
      o.connect(g).connect(sortie); o.start(t); o.stop(t + 1.1);
    } else if (sorte === "crevaison") {
      const s = tampon(0.5, 1.5); const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 2500;
      sortie.gain.value = 0.3 * volume; s.connect(f).connect(sortie); s.start(t);
    } else if (sorte === "douille") {
      const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = 4200;
      sortie.gain.setValueAtTime(0.05 * volume, t); sortie.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      o.connect(sortie); o.start(t); o.stop(t + 0.08);
    } else if (sorte === "radio") {
      const s = tampon(0.18, 1); const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1500; f.Q.value = 1.2;
      sortie.gain.value = 0.12 * volume; s.connect(f).connect(sortie); s.start(t);
      const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = 1100; const g = ctx.createGain(); g.gain.setValueAtTime(0.05, t + 0.18); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      o.connect(g).connect(ctx.destination); o.start(t + 0.18); o.stop(t + 0.28);
    }
  } catch { /* pas de son */ }
}
export { bruit as bruitPoursuite };

// la sirene des voitures de police autour (une seule voix, forte quand une voiture est proche) et le rotor de l'helicoptere
class SonsPolice {
  constructor() {
    this.ctx = contexteAudio();
    if (!this.ctx) return;
    try {
      const ctx = this.ctx;
      this.sortie = ctx.createGain(); this.sortie.gain.value = 0.0001; this.sortie.connect(ctx.destination);
      this.o = ctx.createOscillator(); this.o.type = "sawtooth"; this.o.frequency.value = 900;
      this.lfo = ctx.createOscillator(); this.lfo.type = "triangle"; this.lfo.frequency.value = 0.9;
      const prof = ctx.createGain(); prof.gain.value = 300; this.lfo.connect(prof).connect(this.o.frequency);
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2000;
      this.o.connect(f).connect(this.sortie); this.o.start(); this.lfo.start();
      // le rotor : un grondement grave qui bat
      this.rotor = ctx.createOscillator(); this.rotor.type = "square"; this.rotor.frequency.value = 46;
      this.bat = ctx.createOscillator(); this.bat.frequency.value = 11; const bg = ctx.createGain(); bg.gain.value = 0.5;
      this.gr = ctx.createGain(); this.gr.gain.value = 0.0001;
      this.bat.connect(bg).connect(this.gr.gain);
      const fr = ctx.createBiquadFilter(); fr.type = "lowpass"; fr.frequency.value = 220;
      this.rotor.connect(fr).connect(this.gr).connect(ctx.destination);
      this.rotor.start(); this.bat.start();
    } catch { this.ctx = null; }
  }
  maj(dSirene, dRotor) {
    if (!this.ctx) return;
    const k = (d, max) => Math.pow(Math.max(0, 1 - d / max), 1.6);
    try {
      this.sortie.gain.setTargetAtTime(0.0001 + 0.1 * k(dSirene, 170), this.ctx.currentTime, 0.15);
      this.gr.gain.setTargetAtTime(0.0001 + 0.12 * k(dRotor, 260), this.ctx.currentTime, 0.2);
    } catch { /* ferme */ }
  }
  fermer() {
    if (!this.ctx) return;
    try { this.sortie.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05); this.gr.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05); const { o, lfo, rotor, bat } = this; setTimeout(() => { for (const x of [o, lfo, rotor, bat]) try { x.stop(); } catch { /* arrete */ } }, 300); } catch { /* ferme */ }
  }
}

// la musique qui monte avec le niveau de recherche : une pulsation grave, une ligne de basse, des charleston a partir de 3 etoiles
class Tension {
  constructor() {
    this.ctx = contexteAudio();
    this.niveau = 0;
    if (!this.ctx) return;
    this.sortie = this.ctx.createGain(); this.sortie.gain.value = 0.0001; this.sortie.connect(this.ctx.destination);
    this.pas = 0; this.suivant = this.ctx.currentTime + 0.1;
    this.minuteur = setInterval(() => this.planifier(), 120);
  }
  regler(niveau) {
    this.niveau = niveau;
    if (!this.ctx) return;
    try { this.sortie.gain.setTargetAtTime(niveau ? 0.05 + niveau * 0.022 : 0.0001, this.ctx.currentTime, 0.4); } catch { /* ferme */ }
  }
  planifier() {
    const ctx = this.ctx;
    if (!ctx || !this.niveau || ctx.state !== "running") { if (ctx) this.suivant = Math.max(this.suivant, ctx.currentTime); return; }
    const croche = 60 / (92 + this.niveau * 16) / 2;
    while (this.suivant < ctx.currentTime + 0.3) {
      const t = this.suivant; const i = this.pas % 16;
      if (i % 4 === 0) this.note(55, t, 0.22, "sine", 0.9);                                      // la grosse caisse
      const gamme = [55, 55, 65.4, 55, 73.4, 55, 65.4, 49];
      if (i % 2 === 0) this.note(gamme[(i / 2) % gamme.length] * (this.niveau >= 4 ? 2 : 1), t, croche * 1.6, "sawtooth", 0.35);
      if (this.niveau >= 3 && i % 2 === 1) this.charley(t);
      if (this.niveau >= 5 && i % 4 === 2) this.note(440 + (i % 8) * 20, t, 0.08, "square", 0.12);
      this.suivant += croche; this.pas++;
    }
  }
  note(f, t, dur, type, vol) {
    const ctx = this.ctx; const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 600 + this.niveau * 250;
    o.connect(fl).connect(g).connect(this.sortie); o.start(t); o.stop(t + dur + 0.02);
  }
  charley(t) {
    const ctx = this.ctx; const n = Math.floor(ctx.sampleRate * 0.04); const b = ctx.createBuffer(1, n, ctx.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(); s.buffer = b; const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 7000;
    const g = ctx.createGain(); g.gain.value = 0.18; s.connect(f).connect(g).connect(this.sortie); s.start(t);
  }
  fermer() { clearInterval(this.minuteur); this.regler(0); setTimeout(() => { try { this.sortie.disconnect(); } catch { /* deja */ } }, 1500); }
}

// ================================================================ la poursuite
export class PoursuiteVille {
  constructor(action) {
    this.a = action;
    this.vv = action.vv;
    this.m = action.m;
    this.unites = new Map();            // id -> { groupe, kind, x, z, rot, tx, tz, trot, v, pv, tSnap }
    this.balles = new Map();            // id -> { ... }
    this.groupeBalles = null;
    this.etincelles = [];
    this.flammes = [];
    this.douilles = [];
    this.explosions = [];
    this.veh = null;                    // l'etat de MON vehicule : { pv, pneus, etat }
    this.pneus = 0;
    this.sons = null;
    this.tension = null;
    this.ralenti = 1; this.ralentiFin = 0;
    this.tDernierRadio = 0;
    this.pourPas = 0;
  }

  pvVehicule() { return this.veh ? this.veh.pv : null; }

  // ---------------------------------------------------------------- les messages du serveur
  recevoir(msg) {
    switch (msg.type) {
      case "unites": this.majUnites(msg); return true;
      case "balle": this.nouvelleBalle(msg); return true;
      case "impact": this.impact(msg); return true;
      case "explosion": this.boom(msg); return true;
      case "vehicule": this.veh = { pv: msg.pv, pneus: msg.pneus, etat: msg.etat }; this.pneus = msg.pneus; this.a.majHud(); return true;
      case "crevaison": this.pneus = msg.pneus; if (this.vv.volant) this.vv.volant.ph.pneus = msg.pneus; bruit("crevaison"); this.a.m.ui.toast("🛞 Pneu crevé !", "La voiture tire d’un côté : changez de voiture ou filez au garage.", 2800); this.vv.secousse = Math.max(this.vv.secousse || 0, 1); return true;
      case "pit": this.pit(msg); return true;
      case "detruit": this.detruit(msg); return true;
      case "radio": this.radio(msg); return true;
      case "controle": this.a.controleFin = performance.now() + msg.ms; this.a.m.ui.banniere("🚔 CONTRÔLE DE POLICE", "Arrêtez-vous tout de suite ! Si vous filez, c’est une étoile de plus.", { duree: Math.min(6000, msg.ms) }); bruit("radio"); return true;
      case "etoiles": this.a.etoilesMontent(msg); return true;
      case "recherche": this.a.majRecherche(msg); return true;
      case "reprise": this.a.m.ui.toast("📶 Vous êtes de retour", "La poursuite continue…", 2500); return true;
      default: return false;
    }
  }

  // ---------------------------------------------------------------- les unites de police
  fabriquer(kind) {
    const g = new Group();
    let corps;
    if (kind === 0 || kind === 3) { corps = creerVehicule("police", "#f5f7fa"); } else if (kind === 1) {
      corps = creerVehicule("police", "#1b2a4a", "van");
      const gy = gyrophare(); gy.position.set(0, 2.55, 0.9); gy.scale.setScalar(1.3); corps.add(gy); corps.userData.gyroGroupe = gy;
    } else if (kind === 2) {
      corps = creerVehicule("helico", "#10213f");
      habillerHelicoPolice(corps);
      const pj = corps.userData.projecteur;
      this.m.scene.add(pj.cone, pj.tache);
    } else if (kind === 4) {
      corps = new Group();
      const bande = new Mesh(new PlaneGeometry(1.5, 9), new MeshBasicMaterial({ map: textureHerse(), side: DoubleSide }));
      bande.rotation.x = -Math.PI / 2; bande.position.y = 0.04;
      corps.add(bande);
    }
    g.add(corps);
    if (kind !== 4) { const e = etiquette(); e.position.set(0, kind === 2 ? 4.4 : kind === 1 ? 3.3 : 2.45, 0); g.add(e); }
    g.userData.corps = corps;
    this.m.scene.add(g);
    return g;
  }
  majUnites(msg) {
    const t = performance.now();
    const vus = new Set();
    for (const [id, kind, x, z, rot, v, pv, flag] of msg.u) {
      vus.add(id);
      let u = this.unites.get(id);
      if (!u) {
        u = { id, kind, x, z, rot, groupe: this.fabriquer(kind), tx: x, tz: z, trot: rot, v, pv, flag, tSnap: t, age: 0, flamme: 0 };
        this.unites.set(id, u);
      }
      u.tx = x; u.tz = z; u.trot = rot; u.v = v; u.pv = pv; u.flag = flag; u.tSnap = t; u.vu = t;
    }
    for (const [id, u] of this.unites) if (!vus.has(id) && t - u.vu > 600) this.retirer(id);
  }
  retirer(id) {
    const u = this.unites.get(id);
    if (!u) return;
    const pj = u.groupe.userData.corps?.userData?.projecteur;
    if (pj) { pj.cone.removeFromParent(); pj.tache.removeFromParent(); }
    u.groupe.removeFromParent();
    this.unites.delete(id);
  }
  // les unites sont des obstacles pour ma voiture (collisions.dynamiques : voir vieville.js)
  obstacles() {
    const L = [];
    for (const u of this.unites.values()) {
      if (u.kind === 2 || u.kind === 4) continue;
      L.push({ forme: "rect", x: u.x, z: u.z, rot: u.rot, l: u.kind === 1 ? 1.4 : 1.1, p: u.kind === 1 ? 5.4 : 4.6, ref: `pnj:${u.id}` });
    }
    return L;
  }

  // ---------------------------------------------------------------- les balles : de vrais projectiles (memes regles que le serveur : lib/jeux/poursuite.js)
  nouvelleBalle(msg) {
    const c = this.m.controles.pos;
    const d = Math.hypot(msg.x - c.x, msg.z - c.z);
    const police = Boolean(msg.pnj);
    const b = { id: msg.id, x: msg.x, z: msg.z, y: msg.y, vx: msg.vx, vz: msg.vz, vy: msg.vy, haut: Boolean(msg.haut), parcouru: 0, police, de: msg.de };
    // le trait lumineux (un traceur) : un segment, plus long et plus clair quand il va vite
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(6), 3));
    b.ligne = new LineSegments(geo, new LineBasicMaterial({ color: police ? "#ffd27a" : "#9be7ff", transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false }));
    b.ligne.frustumCulled = false; b.ligne.renderOrder = 6;
    // l'eclair de bouche et le bruit (selon la distance)
    b.flash = this.eclair(police ? "#ffb347" : "#bfe9ff", 1.3, 0.07);
    b.flash.position.set(msg.x, msg.y, msg.z);
    this.m.scene.add(b.ligne);
    this.balles.set(b.id, b);
    if (this.balles.size > 60) { const k = this.balles.keys().next().value; this.finBalle(k); }
    bruit("tir", Math.max(0.1, 1 - d / 150), police ? 0.85 : 1);
    this.douille(msg);
    // le recul de l'arme : un coup de camera pour MES tirs
    if (msg.de === this.m.moi?.id && msg.recul) this.a.recul(msg.recul);
    // le tireur tend le bras
    const tireur = msg.de === this.m.moi?.id ? this.m.joueur : this.m.joueurs.get(msg.de)?.avatar;
    tireur?.geste?.("direct", this.m.t, 0.28);
  }
  finBalle(id) {
    const b = this.balles.get(id);
    if (!b) return;
    b.ligne.removeFromParent(); b.ligne.geometry.dispose(); b.ligne.material.dispose();
    this.balles.delete(id);
  }
  douille(msg) {
    // une douille de cuivre ejectee sur le cote du tireur
    if (this.douilles.length > 14) { const q = this.douilles.shift(); q.mesh.removeFromParent(); }
    const mesh = new Mesh(new BoxGeometry(0.03, 0.03, 0.09), new MeshBasicMaterial({ color: "#d9a441" }));
    const cap = Math.atan2(msg.vx, msg.vz) + Math.PI / 2;
    mesh.position.set(msg.x, msg.y - 0.05, msg.z);
    this.m.scene.add(mesh);
    this.douilles.push({ mesh, vx: Math.sin(cap) * (1.5 + Math.random()), vz: Math.cos(cap) * (1.5 + Math.random()), vy: 2.4, t: 0, son: false });
  }
  impact(msg) {
    this.finBalle(msg.id);
    const c = this.m.controles.pos;
    const d = Math.hypot(msg.x - c.x, msg.z - c.z);
    const y = msg.sur === "voiture" ? 0.9 : msg.sur === "mur" ? 1.6 : 0.15;
    this.etincelle(msg.x, y, msg.z, msg.sur === "sol" ? 4 : 9, msg.sur === "voiture" ? "#ffe9a8" : "#ffd27a");
    if (msg.sur === "voiture" || msg.sur === "herse") bruit("metal", Math.max(0, 1 - d / 90));
    else if (msg.sur === "mur") bruit("ricochet", Math.max(0, 1 - d / 90));
    if (msg.sur === "voiture" && msg.cible === this.m.moi?.id) { this.vv.secousse = Math.max(this.vv.secousse || 0, 0.9); this.a.flashRouge(); }
    if (msg.sur === "corps" && msg.cible === this.m.moi?.id) { this.vv.secousse = Math.max(this.vv.secousse || 0, 0.7); }
  }
  eclair(couleur, taille, vie) {
    const s = new Sprite(new SpriteMaterial({ map: disque(), color: couleur, blending: AdditiveBlending, transparent: true, depthWrite: false }));
    s.scale.set(taille, taille, 1); s.renderOrder = 7;
    this.m.scene.add(s);
    this.flammes.push({ s, t: 0, vie, vy: 0, grandit: 3, depart: taille });
    return s;
  }
  etincelle(x, y, z, n, couleur) {
    for (let i = 0; i < n; i++) {
      if (this.etincelles.length > 70) { const q = this.etincelles.shift(); q.s.removeFromParent(); q.s.material.dispose(); }
      const s = new Sprite(new SpriteMaterial({ map: disque(), color: couleur, blending: AdditiveBlending, transparent: true, depthWrite: false }));
      s.scale.set(0.16, 0.16, 1); s.position.set(x, y, z); s.renderOrder = 7;
      this.m.scene.add(s);
      const a = Math.random() * Math.PI * 2; const v = 2 + Math.random() * 6;
      this.etincelles.push({ s, vx: Math.cos(a) * v, vy: 1 + Math.random() * 5, vz: Math.sin(a) * v, t: 0, vie: 0.25 + Math.random() * 0.3 });
    }
  }

  // ---------------------------------------------------------------- explosion, ejection, PIT, ralenti
  boom({ x, z, id, douce }) {
    const c = this.m.controles.pos;
    const d = Math.hypot(x - c.x, z - c.z);
    const k = douce ? 0.6 : 1;
    for (let i = 0; i < 6; i++) {
      const e = this.eclair(i % 2 ? "#ff8a2a" : "#ffd27a", (3.5 + Math.random() * 3) * k, 0.45 + Math.random() * 0.3);
      e.position.set(x + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 1.8, z + (Math.random() - 0.5) * 2);
      this.flammes.at(-1).vy = 1.5 + Math.random() * 2; this.flammes.at(-1).grandit = 2.2;
    }
    const anneau = new Mesh(new RingGeometry(0.4, 0.9, 32).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#ffd9a0", transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false }));
    anneau.position.set(x, 0.15, z);
    this.m.scene.add(anneau);
    this.explosions.push({ anneau, t: 0 });
    this.etincelle(x, 1, z, 24, "#ffb347");
    for (let i = 0; i < 12; i++) this.vv.fumee?.emettre(x + (Math.random() - 0.5) * 3, 0.8, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, 2 + Math.random() * 1.6);
    bruit("explosion", Math.max(0.1, 1 - d / 240));
    if (d < 40) { this.vv.secousse = Math.max(this.vv.secousse || 0, 2.2 * (1 - d / 40)); this.ralentir(0.45, 0.7); }
    if (id < 0) { const u = this.unites.get(-id); if (u) u.pv = 0; }
  }
  detruit() {
    const vv = this.vv; const vo = vv.volant;
    if (!vo) return;
    const ph = vo.ph;
    const x = ph.x; const z = ph.z; const rot = ph.rot;
    vo.sansGarer = true;
    vv.descendre(true);
    // ejecte : projete a quelques metres, sonne un instant
    this.m.controles.teleporter(x + Math.sin(rot) * 3.5 + Math.cos(rot) * 1.4, z + Math.cos(rot) * 3.5 - Math.sin(rot) * 1.4);
    this.veh = null; this.pneus = 0;
    this.m.ui.banniere("💥 Véhicule détruit !", "Vous êtes éjecté. Si c’était la vôtre, l’épave attend au garage : la réparation est payante. Volez une autre voiture et filez !", { duree: 6500 });
    this.ralentir(0.35, 1.0);
    this.vv.secousse = Math.max(this.vv.secousse || 0, 2.5);
    this.a.flashBlanc?.();
    this.a.majHud();
  }
  pit({ cote, force }) {
    const vo = this.vv.volant;
    if (!vo) return;
    vo.ph.w += -cote * (1.8 + 2.4 * force);
    vo.ph.v += -cote * (2 + 4 * force);
    vo.ph.u *= 0.82;
    this.vv.secousse = Math.max(this.vv.secousse || 0, 1.6);
    bruit("metal", 1);
    this.ralentir(0.5, 0.45);
    this.a.m.ui.toast("🚔 Manœuvre PIT !", "Contre-braquez et accélérez pour vous dégager.", 1600);
  }
  ralentir(facteur, duree) { this.ralenti = Math.min(this.ralenti, facteur); this.ralentiFin = performance.now() + duree * 1000; }

  radio(msg) {
    this.a.ajouterRadio(msg.texte);
    bruit("radio", 0.8);
  }

  // ---------------------------------------------------------------- chaque image
  maj(dt, t) {
    const now = performance.now();
    const vv = this.vv;
    const c = this.m.controles.pos;
    this.a.ralenti = now < this.ralentiFin ? this.ralenti : (this.ralenti = 1);
    // les unites : interpolation vers le dernier point connu (avec l'avance de la vitesse)
    let dSirene = Infinity; let dRotor = Infinity;
    const nuit = vv.jour !== undefined ? 1 - vv.jour : 0;
    for (const u of this.unites.values()) {
      const e = Math.min(0.25, (now - u.tSnap) / 1000);
      const avance = u.v * e * (u.pv > 0 ? 1 : 0);
      const px = u.tx + Math.sin(u.trot) * avance; const pz = u.tz + Math.cos(u.trot) * avance;
      const k = Math.min(1, dt * 11);
      u.x += (px - u.x) * k; u.z += (pz - u.z) * k;
      u.rot += norme(u.trot - u.rot) * k;
      const g = u.groupe;
      g.position.set(u.x, u.kind === 2 ? 30 : 0, u.z);
      g.rotation.y = u.rot;
      const corps = g.userData.corps;
      const mort = u.pv <= 0;
      if (u.kind === 2) {
        animerAeronef(corps, { d: MODELES.helico, y: 1, sy: 0, vitesse: 5, gaz: 0, roulis: Math.max(-0.3, Math.min(0.3, norme(u.trot - u.rot) * 0.8)), tangage: Math.min(0.25, u.v * 0.006) }, dt);
        // le projecteur suit celui qui est recherche le plus proche (ou, a defaut, ma position)
        const cible = this.cibleProjecteur(u);
        corps.userData.viser?.(cible.x, cible.z, u.x, 30, u.z);
        const feux = corps.userData.feux || []; feux.forEach((f, i) => { f.visible = Math.floor(t * 4) % 2 === i; });
        dRotor = Math.min(dRotor, Math.hypot(u.x - c.x, u.z - c.z));
      } else if (u.kind === 4) { /* la herse ne bouge pas */ } else {
        animerVehicule(corps, { d: MODELES.police, u: u.v, delta: Math.max(-0.4, Math.min(0.4, norme(u.trot - u.rot) * 1.2)), w: 0, az: 0, ax: 0, plane: 0 }, dt, { nuit, frein: u.flag === 3 ? 1 : 0 });
        if (corps.userData.gyroGroupe) clignoter(corps.userData.gyroGroupe, t + u.id * 0.17, !mort);
        if (!mort) dSirene = Math.min(dSirene, Math.hypot(u.x - c.x, u.z - c.z));
        else if (Math.random() < dt * 12) { this.vv.fumee?.emettre(u.x, 1.1, u.z, 0, 0, 1.3); if (Math.random() < 0.5) this.flamme(u.x + (Math.random() - 0.5), 1.2, u.z + (Math.random() - 0.5)); }
        else if (u.pv < 30 && u.pv > 0 && Math.random() < dt * 5) this.vv.fumee?.emettre(u.x + Math.sin(u.rot) * 1.5, 1.0, u.z + Math.cos(u.rot) * 1.5, 0, 0, 0.9);
      }
    }
    // les sons de la police
    if (this.unites.size && !this.sons) this.sons = new SonsPolice();
    if (this.sons) { this.sons.maj(dSirene, dRotor); if (!this.unites.size) { this.sons.fermer(); this.sons = null; } }
    // la musique de tension
    const niveau = this.a.moi.recherche || 0;
    if (niveau && !this.tension) this.tension = new Tension();
    if (this.tension && this.tension.niveau !== niveau) this.tension.regler(niveau);
    if (!niveau && this.tension && !this.tension.sortieFin) { const tn = this.tension; tn.sortieFin = true; tn.regler(0); setTimeout(() => { tn.fermer(); if (this.tension === tn) this.tension = null; }, 1600); }
    // les balles
    for (const [id, b] of this.balles) {
      b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt;
      if (b.haut) b.vy -= 22 * dt;
      b.parcouru += Math.hypot(b.vx, b.vz) * dt;
      const v = Math.hypot(b.vx, b.vz) || 1;
      const p = b.ligne.geometry.attributes.position;
      const L = b.haut ? 4 : 7;
      p.setXYZ(0, b.x, b.y, b.z); p.setXYZ(1, b.x - (b.vx / v) * L, b.y - (b.vy / v) * L, b.z - (b.vz / v) * L);
      p.needsUpdate = true;
      // une balle qui passe tout pres de moi : un sifflement
      if (!b.siffle && !b.haut && Math.hypot(b.x - c.x, b.z - c.z) < 7) { b.siffle = true; bruit("sifflement", 1); }
      if (b.y < 0 || b.parcouru > P.BALLE.portee + 12) this.finBalle(id);
    }
    // eclairs, flammes, etincelles
    for (let i = this.flammes.length - 1; i >= 0; i--) {
      const f = this.flammes[i]; f.t += dt;
      const u = f.t / f.vie;
      if (u >= 1) { f.s.removeFromParent(); f.s.material.dispose(); this.flammes.splice(i, 1); continue; }
      f.s.material.opacity = 1 - u; f.s.scale.setScalar(f.depart * (1 + u * f.grandit * 0.3)); f.s.position.y += f.vy * dt;
    }
    for (let i = this.etincelles.length - 1; i >= 0; i--) {
      const e = this.etincelles[i]; e.t += dt;
      if (e.t > e.vie) { e.s.removeFromParent(); e.s.material.dispose(); this.etincelles.splice(i, 1); continue; }
      e.vy -= 14 * dt; e.s.position.x += e.vx * dt; e.s.position.y = Math.max(0.02, e.s.position.y + e.vy * dt); e.s.position.z += e.vz * dt;
      e.s.material.opacity = 1 - e.t / e.vie;
    }
    for (let i = this.douilles.length - 1; i >= 0; i--) {
      const d = this.douilles[i]; d.t += dt;
      d.vy -= 12 * dt; d.mesh.position.x += d.vx * dt; d.mesh.position.z += d.vz * dt; d.mesh.position.y += d.vy * dt; d.mesh.rotation.x += 12 * dt;
      if (d.mesh.position.y < 0.03) { d.mesh.position.y = 0.03; d.vy = Math.abs(d.vy) * 0.3; d.vx *= 0.5; d.vz *= 0.5; if (!d.son && Math.hypot(d.mesh.position.x - c.x, d.mesh.position.z - c.z) < 14) { d.son = true; bruit("douille", 0.7); } }
      if (d.t > 2.2) { d.mesh.removeFromParent(); d.mesh.geometry.dispose(); d.mesh.material.dispose(); this.douilles.splice(i, 1); }
    }
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i]; e.t += dt;
      e.anneau.scale.setScalar(1 + e.t * 22); e.anneau.material.opacity = Math.max(0, 0.8 - e.t * 1.6);
      if (e.t > 0.55) { e.anneau.removeFromParent(); e.anneau.geometry.dispose(); e.anneau.material.dispose(); this.explosions.splice(i, 1); }
    }
    this.majMonVehicule(dt, t);
  }
  cibleProjecteur(u) {
    const c = this.m.controles.pos;
    // le projecteur reste sur moi si je suis recherche, sinon sur le suspect le plus proche (statuts)
    if (this.a.moi.recherche > 0) return c;
    let meilleur = null; let dm = Infinity;
    for (const s of this.a.suspects || []) { const d = Math.hypot(s.x - u.x, s.z - u.z); if (d < dm) { dm = d; meilleur = s; } }
    return meilleur || { x: u.x + Math.sin(u.rot) * 20, z: u.z + Math.cos(u.rot) * 20 };
  }
  flamme(x, y, z) {
    const e = this.eclair(Math.random() < 0.5 ? "#ff6a10" : "#ffb030", 0.45 + Math.random() * 0.5, 0.3 + Math.random() * 0.25);
    e.position.set(x, y, z);
    this.flammes.at(-1).vy = 1.6 + Math.random();
  }

  // ---------------------------------------------------------------- mon vehicule : portieres, flammes, etincelles de jante
  majMonVehicule(dt, t) {
    const vo = this.vv.volant;
    if (!vo || MODELES[vo.type]?.air || MODELES[vo.type]?.bateau) return;
    const ph = vo.ph;
    const degats = ph.degats || 0;
    if (vo.groupe) {
      // les portieres : a partir de 70 % de degats elles s'ouvrent et battent
      if (P.portieresOuvertes(degats) && !vo.portieres) {
        vo.portieres = [-1, 1].map((s) => {
          const pivot = new Group(); pivot.position.set(0.93 * s, 0.75, 0.45);
          const porte = new Mesh(new BoxGeometry(0.06, 0.62, 1.05), new MeshStandardMaterial({ color: "#2b2f38", roughness: 0.6, metalness: 0.3 }));
          porte.position.z = -0.52; pivot.add(porte); pivot.userData.s = s; vo.groupe.add(pivot);
          return pivot;
        });
      } else if (!P.portieresOuvertes(degats) && vo.portieres) { for (const p of vo.portieres) p.removeFromParent(); vo.portieres = null; }
      if (vo.portieres) for (const p of vo.portieres) p.rotation.y = p.userData.s * (0.85 + Math.sin(t * 7 + p.userData.s) * 0.12 * Math.min(1, Math.abs(ph.u) / 10));
    }
    // des flammes au capot (82 %+), un panache de fumee noire
    if (degats >= 82 && Math.random() < dt * 12) this.flamme(ph.x + Math.sin(ph.rot) * 1.5 + (Math.random() - 0.5) * 0.8, ph.y + 1.0 + Math.random() * 0.4, ph.z + Math.cos(ph.rot) * 1.5 + (Math.random() - 0.5) * 0.8);
    // un pneu creve : des etincelles de jante
    if ((ph.pneus || 0) > 0 && Math.abs(ph.u) > 4 && Math.random() < dt * 14) {
      const cote = Math.random() < 0.5 ? -0.8 : 0.8;
      this.etincelle(ph.x - Math.sin(ph.rot) * 1.2 + Math.cos(ph.rot) * cote, ph.y + 0.1, ph.z - Math.cos(ph.rot) * 1.2 - Math.sin(ph.rot) * cote, 2, "#ffb347");
    }
  }

  nettoyer() {
    for (const id of [...this.unites.keys()]) this.retirer(id);
    for (const id of [...this.balles.keys()]) this.finBalle(id);
    this.sons?.fermer(); this.sons = null;
    this.tension?.fermer(); this.tension = null;
  }
}
void Float32BufferAttribute;
