// La VISEE facon jeu de tir : maintenir viser (clic droit, gachette gauche, bouton « Viser » du telephone) passe la camera par-dessus l'epaule
// droite, resserre le champ de vision (zoom doux en 0,15 s), montre un viseur fin au centre de l'ecran, tourne le personnage vers le viseur et
// ralentit la marche. Le tir part du CENTRE DE L'ECRAN : on lance un rayon depuis la camera, on regarde ce qu'il traverse, et le serveur recoit le
// point vise (il ne le croit que s'il est plausible : lib/jeux/visee.js). Le viseur devient rouge sur une cible touchable (les regles de qui peut
// etre touche sont celles du serveur : policiers contre recherches, rien d'autre) et le recul fait monter le viseur puis il revient.
// Regle n°1 du jeu : jamais de plantage. Une erreur est rapportee une fois ; apres 5 erreurs, la visee se desactive (comme frontiere.js).
import { Vector3 } from "three";
import * as Vi from "../lib/jeux/visee.js";
import * as V from "../lib/jeux/ville.js";
import { h } from "./interface.js";

const MAX_ERREURS = 5;

export class Viseur {
  constructor(action) {
    this.action = action;
    this.m = action.m;
    this.tenu = false;          // le joueur maintient « viser »
    this.t = 0;                 // 0 = hanche, 1 = visee (le zoom doux)
    this.recul = 0;             // le viseur est monte de tant (rad), il redescend
    this.erreurs = 0;
    this.cible = null;          // ce que le viseur montre : { x, z, touche, cible, s }
    this.dir = new Vector3();
    this.el = null;
    this.zoomPose = 1;
    this.tFlash = 0;
    // les reglages de la visee, lus par controles.js (la camera, la souris, la marche)
    this.sensibilite = Vi.VISEE.SOURIS;
    this.marche = Vi.VISEE.MARCHE;
    this.distance = Vi.VISEE.DISTANCE;
    this.epaule = Vi.VISEE.EPAULE;
    this.epauleHaut = Vi.VISEE.EPAULE_HAUT;
  }

  // peut-on viser ici ? (les memes conditions que tirer() : en ville, debout, ni prison ni K.-O. ; et pas au volant, ni en jeu)
  get permis() {
    const m = this.m;
    const c = m.controles;
    const vv = this.action.vv;
    return !this.coupe && vv.enVille && !c.bloque && !c.pilotage && !vv.volant && c.mode === "marche" && !m.pause && !m.cadre
      && !this.action.koActif && !this.action.enPrison && !vv.maisons?.mode && V.dansZone(c.pos.x, c.pos.z);   // (en construction, le clic droit POSE un bloc : pas de visee, sinon le clic est avale)
  }
  get actif() { return this.t > 0.02; }
  get enVisee() { return this.t > 0.6; }
  tenir(oui) { this.tenu = Boolean(oui); }

  // ---------------------------------------------------------------- chaque image
  maj(dt) {
    if (this.coupe) return;
    try {
      const veut = this.tenu && this.permis;
      if (!veut && this.t === 0 && !this.recul) { this.cacher(); return; }
      this.t = Vi.zoomApres(this.t, dt, veut);
      this.recul = Vi.reculRetombe(this.recul, dt);
      this.zoomer();
      if (this.t > 0.02) this.viser(); else this.cacher();
    } catch (e) {
      if (++this.erreurs >= MAX_ERREURS) { this.coupe = true; this.t = 0; this.zoomer(); this.cacher(); }
      if (this.erreurs === 1) console.error("viseur", e);
    }
  }

  // le zoom : camera.zoom (le champ de vision resserre a 70 %) ; la camera est rendue a 1 des qu'on ne vise plus
  zoomer() {
    const cam = this.m.camera;
    if (!cam) return;
    const z = 1 / Vi.fovVisee(1, this.t);
    if (Math.abs(z - this.zoomPose) < 1e-4) return;
    this.zoomPose = z;
    cam.zoom = z;
    cam.updateProjectionMatrix();
  }

  // ce que montre le viseur : le rayon part de la camera, passe par le centre de l'ecran
  viser() {
    const cam = this.m.camera;
    cam.getWorldDirection(this.dir);
    const orig = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    const dir = { x: this.dir.x, y: this.dir.y, z: this.dir.z };
    const c = this.m.controles.pos;
    // au moins une portee utile : le viseur montre loin meme sans rien devant (le rayon part de la camera, derriere le joueur)
    this.cible = Vi.pointVise(orig, dir, this.cibles(), 140);
    if (!this.cible.touche && this.cible.s < Vi.VISEE.PORTEE_MIN) {
      const p = Vi.pointVise(orig, { ...dir, y: 0 }, [], Vi.VISEE.PORTEE_MIN + Math.hypot(orig.x - c.x, orig.z - c.z));
      this.cible = p;
    }
    this.afficher(this.cible.touche && this.cible.cible.touchable);
  }

  // les cercles que le rayon peut traverser : (touchable) ceux que le serveur laisse toucher ; (caissier) ceux qu'on menace
  cibles() {
    const L = [];
    const a = this.action;
    const moi = a.moi;
    const tireur = Boolean(moi.arme) && !this.action.koActif;
    if (tireur) {
      if (a.policier) {
        for (const [id, j] of this.m.joueurs) if (a.statuts.recherches[id] && j.cible) L.push({ x: j.cible.x, z: j.cible.z, r: 0.7, h0: 0, h1: 2.1, touchable: true });
      } else {
        for (const u of a.pours.unites.values()) if (Number.isFinite(u.x) && u.kind !== "mort") L.push({ x: u.x, z: u.z, r: u.kind === "camion" ? 1.6 : 1.2, h0: 0, h1: 2.4, touchable: true });
        for (const [id, j] of this.m.joueurs) if (a.statuts.policiers.includes(id) && j.cible) L.push({ x: j.cible.x, z: j.cible.z, r: 0.7, h0: 0, h1: 2.1, touchable: true });
      }
    }
    for (const c of this.caissiers?.() || []) L.push(c);
    return L;
  }

  // ---------------------------------------------------------------- le tir : le point vise part avec le message
  pourTir() {
    const enVisee = this.enVisee;
    const msg = { visee: enVisee };
    if (this.actif && this.cible && Number.isFinite(this.cible.x)) { msg.vx = Math.round(this.cible.x * 100) / 100; msg.vz = Math.round(this.cible.z * 100) / 100; }
    return msg;
  }
  // un tir est parti : le viseur monte (recul), un tout petit flash de marque si la cible etait touchable
  apresTir(arme) {
    this.recul = Vi.reculApres(this.recul, arme, this.enVisee);
    if (this.cible?.touche && this.cible.cible?.touchable) { this.tFlash = performance.now() + 140; this.afficher(true); }
  }

  // ---------------------------------------------------------------- le viseur (un petit element au centre de l'ecran, regle dans villa.css)
  afficher(rouge) {
    if (!this.el) {
      this.el = h("div", { class: "viseur", "aria-hidden": "true" }, h("i", { class: "v-h" }), h("i", { class: "v-b" }), h("i", { class: "v-g" }), h("i", { class: "v-d" }), h("b", { class: "v-p" }));
      this.m.ui.hud.append(this.el);
    }
    this.el.classList.add("visible");
    this.el.classList.toggle("rouge", Boolean(rouge));
    this.el.classList.toggle("marque", performance.now() < this.tFlash);
    // l'ecartement des barres montre la dispersion (large a la hanche, serre en visant, un peu plus large juste apres un tir)
    this.el.dataset.ecart = this.enVisee ? (this.recul > 0.02 ? "moyen" : "serre") : "large";
  }
  cacher() { this.el?.classList.remove("visible", "rouge", "marque"); }
}
