// Les sports de la villa : le mini-foot (voir foot.js : ballon partage, equipes a chasubles, matchs arbitres), le ring
// du dojo (combat arbitre par le serveur) et le concours de basket (voir basket.js et matchbasket.js).
import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from "three";
import { concoursBasket } from "./basket.js";
import * as Basket from "../lib/jeux/basket.js";
import { defiFoot } from "./defifoot.js";
import { entrainementBoxe } from "./boxesolo.js";
import { fiche } from "./fiches.js";
import { EQUIPES, Foot } from "./foot.js";
import { MatchBasket } from "./matchbasket.js";
import { contexteAudio } from "./conduite.js";

// les bruits du ring (synthetises) : un impact sourd, plus lourd en cas de critique ; un souffle d'esquive
function bruitRing(sorte) {
  const ctx = contexteAudio();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.connect(ctx.destination);
    if (sorte === "esquive") {
      const n = Math.floor(ctx.sampleRate * 0.18);
      const b = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / n) * Math.PI);
      const s = ctx.createBufferSource(); s.buffer = b;
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1800;
      g.gain.value = 0.12;
      s.connect(f).connect(g); s.start(t);
      return;
    }
    const lourd = sorte === "critique";
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(lourd ? 150 : 110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.16);
    g.gain.setValueAtTime(lourd ? 0.5 : 0.32, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); o.start(t); o.stop(t + 0.22);
    const n = Math.floor(ctx.sampleRate * 0.06);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = ctx.createBufferSource(); s.buffer = b;
    const g2 = ctx.createGain(); g2.gain.value = lourd ? 0.3 : 0.18;
    s.connect(g2).connect(ctx.destination); s.start(t);
  } catch { /* pas de son */ }
}

// un nombre qui s'envole au-dessus du boxeur touche (les degats), rouge vif pour un critique
function spriteDegats(texte, couleur) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 128;
  const g = c.getContext("2d");
  g.font = "900 86px system-ui, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 12; g.strokeStyle = "rgba(0,0,0,0.75)"; g.strokeText(texte, 128, 66);
  g.fillStyle = couleur; g.fillText(texte, 128, 66);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
  s.scale.set(1.1, 0.55, 1);
  s.renderOrder = 9;
  return s;
}

import { Raquettes } from "./raquettes.js";
import { Disposition, retourTiming, Secousse, Sons, tutoSport, tutoSportAFaire, vibrer } from "./sport-outils.js";
import { h } from "./interface.js";

export { EQUIPES };

// La recharge de chaque coup (la meme que sur le serveur, villa-serveur/index.js › COMBAT) : un coup demande un peu trop tot est
// mis en file et part des qu'il est permis, comme dans les jeux de combat (les enchainements deviennent fluides).
const RECHARGE_COUP = { jab: 330, direct: 560, crochet: 680, uppercut: 820, pied: 900 };
const FILE_COUP_MS = 350;
const RING = { x0: 25.5, x1: 32.5, z0: -3.5, z1: 3.5, x: 29, z: 0 };

export class Sports {
  constructor(moteur) {
    this.m = moteur;
    Sons.lier(moteur);                                    // les fichiers audio de la salle : coupes en qualite « economie »
    moteur.secousse = new Secousse(moteur.camera);        // un choc : la camera tremble un instant (basket, boxe, foot)
    // ---- mini-foot
    this.f = new Foot(this);
    // ---- les memes sports sur les terrains de la VILLE (Terrain du quartier, Palais des sports) : memes regles, memes commandes
    this.fVille = new Foot(this, "ville");
    // ---- tennis, volley (sur le terrain de foot) et ping-pong
    this.rq = new Raquettes(this);
    // ---- basket a plusieurs (ballon partage, equipes Nord / Sud)
    this.basketMatch = new MatchBasket(moteur);
    this.basketVille = new MatchBasket(moteur, "ville");
    // la manette : le sport dont le tableau est a l'ecran prend les boutons A, B, X, Y
    moteur.controles.manetteSport = (g, dt) => this.manetteSolo(g) || this.manetteSkate(g) || this.m.plateaux?.manette(g) || this.f.manette(g, dt) || this.fVille.manette(g, dt) || this.rq.manette(g) || this.basketMatch.manette(g, dt) || this.basketVille.manette(g, dt) || this.manetteRing(g);
    // ---- ring, basket
    this.enCombat = false;
    this.garde = false;
    this.etatRing = null;
    this.concours = null;
    addEventListener("keydown", (e) => this.touche(e, true));
    addEventListener("keyup", (e) => this.touche(e, false));
  }

  // ------------------------------------------------------------------ mini-foot : tout est dans foot.js
  get balle() { return this.f.balle; }
  get sim() { return this.f.sim; }
  get foot() { return this.f.etat; }
  get score() { return this.f.score; }
  set score(v) { this.f.score = v; }
  // (un message du serveur porte « s » : le terrain de la ville ou celui de la villa)
  footDe(m) { return m?.s === "ville" ? this.fVille : this.f; }
  basketDe(m) { return m?.s === "ville" ? this.basketVille : this.basketMatch; }
  ballon(b, m) { this.footDe(m).ballon(b, m); }
  etatFoot(f, m) { this.footDe(m).etatFoot(f, m); }
  monPoste() { return this.f.monPoste(); }
  finPlongeon() { this.f.finPlongeon(); }
  couleurEquipe(id) { return this.f.couleurEquipe(id) || this.fVille?.couleurEquipe(id) || this.basketMatch?.couleur(id) || this.basketVille?.couleur(id) || this.rq?.couleur(id) || null; }
  chasubles() {
    this.m.joueur?.chasuble?.(this.couleurEquipe(this.m.moi?.id));
    for (const [id, j] of this.m.joueurs || []) j.avatar.chasuble?.(this.couleurEquipe(id));
  }

  // ------------------------------------------------------------------ ring
  ring(r, evt) {
    if (!r) return;
    this.etatRing = r;
    const moi = this.m.moi?.id;
    const coin = r.rouge?.id === moi ? "rouge" : r.bleu?.id === moi ? "bleu" : null;
    const avant = this.enCombat;
    this.enCombat = Boolean(coin);
    this.coin = coin;
    if (coin && !avant) {
      Sons.jouer("gong");
      if (tutoSportAFaire("boxe")) this.tutoBoxe();
      const c = this.m.controles;
      c.teleporter(coin === "rouge" ? RING.x - 2 : RING.x + 2, RING.z, coin === "rouge" ? Math.PI / 2 : -Math.PI / 2);
      this.m.ui.toast("Sur le ring !", this.m.telephone ? "Jab, Direct, Crochet, Uppercut, Pied ; Garde pour vous protéger ; Esquive puis contre." : "J jab · K direct · U crochet · I uppercut · O pied · L garde · N esquive (puis contre !). Enchaînez les coups : combo.", 6000);
    }
    // les gants : rouges et bleus pour les deux boxeurs, sur tous les ecrans
    const gants = (id, couleur) => {
      if (!id) return;
      if (id === moi) this.m.joueur.gants?.(couleur);
      else this.m.joueurs?.get(id)?.avatar.gants?.(couleur);
    };
    for (const ancien of this.gantes || []) if (ancien !== r.rouge?.id && ancien !== r.bleu?.id) gants(ancien, null);
    gants(r.rouge?.id, "#D7263D");
    gants(r.bleu?.id, "#1E5BD7");
    this.gantes = [r.rouge?.id, r.bleu?.id].filter(Boolean);
    const avatarDe = (cote) => (r[cote]?.id === moi ? this.m.joueur : this.m.joueurs?.get(r[cote]?.id)?.avatar);
    if (evt?.esquive && !evt.sur) {
      // une esquive : un pas de cote et un souffle
      bruitRing("esquive");
      if (evt.de === coin) {
        const c = this.m.controles;
        this.m.monde.collisions.deplacer(c.pos, 0, (coin === "rouge" ? 1 : -1) * 0.45);
        this.m.ui.toast("💨 Esquive !", "Contrez dans la seconde qui suit : coup renforcé.", 900);
      }
    }
    if (evt?.esquive && evt.sur) {
      bruitRing("esquive");
      if (r[evt.sur]?.id === moi) retourTiming(this.m, "vert", "ESQUIVE !", "Contrez maintenant : coup renforcé");
      else if (r[evt.de]?.id === moi) this.m.ui.toast("😵 Raté, il a esquivé !", "", 900);
    }
    if (evt?.de && evt.de === coin && !evt.degats) this.combo = { n: 0, t: 0 };
    if (evt?.degats) {
      const nom = r[evt.sur]?.nom || "";
      bruitRing(evt.crit ? "critique" : "coup");
      if (evt.de === coin) {
        this.combo = { n: evt.combo || 1, t: Date.now() };
        if (evt.contre) retourTiming(this.m, "vert", "CONTRE !");
        else if (evt.crit) retourTiming(this.m, "vert", "CRITIQUE !");
        else if (evt.combo >= 3) retourTiming(this.m, "jaune", `COMBO x${evt.combo}`);
      }
      else this.combo = { n: 0, t: 0 };
      // un seul message par coup (les toasts se remplacent) : le coup, puis ce qu'il a de special
      const extras = [evt.combo >= 2 ? `🔥 combo x${evt.combo} (+${Math.min(50, 10 * (evt.combo - 1))} %)` : "", evt.contre ? "⚡ contre !" : "", evt.crit ? "💥 CRITIQUE !" : "", evt.etourdi ? `💫 ${nom} est étourdi` : ""].filter(Boolean);
      if (r[evt.sur]?.id === moi) {
        // les coups qu'on encaisse : l'ecran tremble et rougit
        const e = h("div", { class: "flash-rouge" }); this.m.ui.hud.append(e); setTimeout(() => e.remove(), 350);
        const cv = this.m.renderer?.domElement;
        if (cv) { cv.classList.remove("secoue"); void cv.offsetWidth; cv.classList.add("secoue"); setTimeout(() => cv.classList.remove("secoue"), 300); }
      }
      const NOMS = { jab: "Jab", direct: "Direct", crochet: "Crochet", uppercut: "Uppercut", pied: "Coup de pied" };
      this.m.ui.toast(`${evt.type === "pied" ? "🦶" : "🥊"} ${NOMS[evt.type] || "Coup"} : ${evt.degats} sur ${nom}${evt.garde ? " (paré)" : ""}${evt.fatigue ? " · fatigué" : ""}`, extras.join(" · "), extras.length ? 1400 : 1100);
      if (evt.crit || evt.etourdi) avatarDe(evt.sur)?.geste("touche", this.m.t, 0.8);
      // les degats s'envolent au-dessus de la tete
      const cible = avatarDe(evt.sur)?.groupe;
      if (cible) {
        const sp = spriteDegats(`-${evt.degats}`, evt.crit ? "#FF3B3B" : evt.garde ? "#CBD5E1" : "#FDE047");
        sp.position.set(cible.position.x + (Math.random() - 0.5) * 0.4, 2.3, cible.position.z);
        this.m.scene.add(sp);
        (this.nombres = this.nombres || []).push({ sp, t: 0 });
      }
      // le son du coup, et le choc pour celui qui le prend
      Sons.jouer(evt.garde ? "garde" : "poing", { v: Sons.distance(Math.hypot(this.m.controles.pos.x - RING.x, this.m.controles.pos.z - RING.z)) });
      if (r[evt.sur]?.id === moi) { vibrer(evt.garde ? 20 : 60); if (!evt.garde) this.m.secousse?.choc(0.08, 0.22); }
      // celui qui est touche encaisse (la tete part en arriere) et recule un peu
      if (!evt.garde) avatarDe(evt.sur)?.geste("touche", this.m.t, 0.45);
      if (r[evt.sur]?.id === moi && !evt.garde) {
        const c = this.m.controles;
        const autre = this.m.joueurs?.get(r[evt.de]?.id)?.groupe.position;
        if (autre) {
          const dx = c.pos.x - autre.x;
          const dz = c.pos.z - autre.z;
          const d = Math.hypot(dx, dz) || 1;
          this.m.monde.collisions.deplacer(c.pos, (dx / d) * 0.28, (dz / d) * 0.28);
        }
      }
    }
    if (evt?.fin && r.fin) {
      const perdant = r.fin.gagnant === "rouge" ? "bleu" : r.fin.gagnant === "bleu" ? "rouge" : null;
      if (perdant && /K\.-O\./.test(r.fin.raison)) {
        avatarDe(perdant)?.geste("ko", this.m.t, 3.2);
        bruitRing("critique");
        const e = h("div", { class: "flash-blanc" }); this.m.ui.hud.append(e); setTimeout(() => e.remove(), 900);
      }
      Sons.jouer("gong");
      this.m.ui.banniere(r.fin.gagnant ? `🥊 ${r[r.fin.gagnant]?.nom || ""} gagne !` : "🥊 Égalité !", r.fin.raison, { dore: true, duree: 6000 });
    }
    this.hudRing();
  }

  tutoBoxe() {
    const tel = this.m.telephone;
    tutoSport(this.m, "boxe", "Boxe : le b.a.-ba", [
      ["🥊", "Les coups", tel ? "Touchez Jab (rapide), Direct, Crochet, Uppercut (fort) ou Pied. Chaque coup fatigue : la barre d’endurance se vide." : "J jab (rapide) · K direct · U crochet · I uppercut (fort) · O pied. Chaque coup fatigue : la barre d’endurance se vide."],
      ["🛡️", "La garde", tel ? "Maintenez « Garde » pour parer : les coups font bien moins mal, mais ne vous reposent pas." : "Maintenez L pour parer : les coups font bien moins mal. N : esquive, puis contre. Appuyez juste avant la fin d’un coup : le suivant part tout de suite (enchaînements). Manette (style jeux de boxe) : X jab, Y direct, A crochet, B uppercut, RB pied, LB esquive, LT garde."],
      ["🏆", "Gagner", "Mettez l’adversaire K.-O. ou finissez avec plus de points de vie. Les victoires comptent au classement du combat. Pas d’adversaire ? L’entraînement solo vous attend à côté du ring."],
    ]);
  }

  // Manette sur le ring, disposition des jeux de boxe : X jab, Y direct, A crochet, B uppercut, RB pied, LB esquive, LT garde.
  // Classique : A jab, B direct, X crochet, Y uppercut, RB pied, LB esquive, LT garde.
  manetteRing(g) {
    if (!this.enCombat) return false;
    const ap = g.appuis;
    const pro = Disposition.pro();
    if (ap.has(pro ? "x" : "a")) this.coup("jab");
    if (ap.has(pro ? "y" : "b")) this.coup("direct");
    if (ap.has(pro ? "a" : "x")) this.coup("crochet");
    if (ap.has(pro ? "b" : "y")) this.coup("uppercut");
    if (ap.has("rb")) this.coup("pied");
    if (ap.has("lb") || ap.has("r3")) this.esquiver();
    this.garde = g.frein > 0.4;
    return true;
  }

  // Les jeux solo (concours de basket, defi de tirs, entrainement de boxe) lisent la manette eux-memes.
  manetteSolo(g) {
    if (!this.concours?.manette || this.m.ui.panneauOuvert) return false;
    if (g.appuis.has("start")) return false;
    this.concours.manette(g);
    return true;
  }

  // Le skate : sa session lit la manette (A ollie, X kickflip, B shove-it, Y ou RB grab).
  manetteSkate(g) {
    return Boolean(this.m.skate?.manette && !this.m.ui.panneauOuvert && this.m.skate.manette(g));
  }

  entrerRing() {
    this.m.reseau.envoyer({ t: "combat", action: "entrer" });
    this.m.ui.toast("Vous montez sur le ring…", "Le combat commence quand un adversaire arrive.");
  }

  coup(type) {
    if (!this.enCombat) return;
    const maintenant = performance.now();
    const reste = (this.coupPermis || 0) - maintenant;
    if (reste > 0) {
      // trop tot : le coup attend son tour (un seul en file : le dernier demande)
      if (reste > FILE_COUP_MS) return;
      clearTimeout(this.fileCoup);
      this.fileCoup = setTimeout(() => { this.fileCoup = null; this.coup(type); }, reste + 15);
      return;
    }
    this.coupPermis = maintenant + (RECHARGE_COUP[type] || 400);
    this.m.joueur.geste(type, this.m.t, type === "jab" ? 0.3 : type === "pied" ? 0.55 : 0.42);
    this.m.reseau.envoyer({ t: "combat", action: "coup", type });
  }

  esquiver() {
    if (!this.enCombat || !this.etatRing?.enCours) return;
    this.m.reseau.envoyer({ t: "combat", action: "esquive" });
  }

  touche(e, bas) {
    if (!this.enCombat || e.target.closest?.("input, textarea")) return;
    const k = e.key.toLowerCase();
    const coups = { j: "jab", k: "direct", u: "crochet", i: "uppercut", o: "pied" };
    if (bas && !e.repeat && coups[k]) this.coup(coups[k]);
    if (k === "l") this.garde = bas;
    if (k === "n" && bas && !e.repeat) this.esquiver();
  }

  // Sur le ring, on fait toujours face a son adversaire (on se deplace en pas chasses).
  faceAdversaire() {
    const r = this.etatRing;
    if (!this.enCombat || !r) return;
    const autre = r[this.coin === "rouge" ? "bleu" : "rouge"];
    const p = autre && this.m.joueurs?.get(autre.id)?.groupe.position;
    if (!p) return;
    const c = this.m.controles;
    c.rot = Math.atan2(p.x - c.pos.x, p.z - c.pos.z);
  }

  hudRing() {
    const r = this.etatRing;
    const ui = this.m.ui;
    const visible = r && (r.rouge || r.bleu) && (this.enCombat || Math.hypot(this.m.controles.pos.x - RING.x, this.m.controles.pos.z - RING.z) < 14);
    if (!visible) { this.elRing?.remove(); this.elRing = null; return; }
    if (!this.elRing) {
      this.elRing = h("div", { class: "hud-ring" });
      ui.hud.append(this.elRing);
    }
    const jauge = (coin) => {
      const j = r[coin];
      const pv = r.pv?.[coin] ?? 100;
      const endu = r.endurance?.[coin] ?? 100;
      return h("div", { class: `pv ${coin}` }, h("b", { texte: j ? j.nom : "place libre" }), h("div", { class: "barre" }, h("i", { style: { width: `${pv}%` } })),
        h("div", { class: "barre endurance" }, h("i", { style: { width: `${endu}%` } })), h("small", { texte: `${pv} PV · endurance ${endu}` }));
    };
    const boutons = [];
    if (this.enCombat) {
      if (r.enCours) {
        for (const [type, nom] of [["jab", "Jab"], ["direct", "Direct"], ["crochet", "Crochet"], ["uppercut", "Uppercut"], ["pied", "🦶 Pied"]]) {
          boutons.push(h("button", { class: "b b-plein coup-boxe", type: "button", texte: nom, onpointerdown: (e) => { e.preventDefault(); this.coup(type); } }));
        }
        const garde = h("button", { class: "b", type: "button", texte: "🛡 Garde" });
        garde.addEventListener("pointerdown", () => { this.garde = true; });
        for (const ev of ["pointerup", "pointerleave", "pointercancel"]) garde.addEventListener(ev, () => { this.garde = false; });
        boutons.push(garde);
        boutons.push(h("button", { class: "b", type: "button", texte: "💨 Esquive", onpointerdown: (e) => { e.preventDefault(); this.esquiver(); } }));
      } else if (r.fin && r.rouge && r.bleu) {
        boutons.push(h("button", { class: "b b-plein", type: "button", texte: "Revanche", onclick: () => this.m.reseau.envoyer({ t: "combat", action: "revanche" }) }));
      }
      boutons.push(h("button", { class: "b", type: "button", texte: "Quitter le ring", onclick: () => { this.m.reseau.envoyer({ t: "combat", action: "quitter" }); this.enCombat = false; this.m.controles.teleporter(23.5, 0); } }));
    }
    const debut = r.enCours && r.debut > Date.now() ? `Le combat commence dans ${Math.ceil((r.debut - Date.now()) / 1000)} s` : r.enCours ? "Combat en cours" : r.fin ? r.fin.raison : "En attente d’un adversaire";
    const combo = this.combo && this.combo.n >= 2 && Date.now() - this.combo.t < 1500 ? h("p", { class: "combo-boxe", texte: `🔥 COMBO x${this.combo.n}` }) : "";
    this.elRing.replaceChildren(h("div", { class: "pvs" }, jauge("rouge"), h("span", { class: "vs", texte: "VS" }), jauge("bleu")), h("p", { texte: debut }), combo, h("div", { class: "rangee" }, ...boutons));
  }

  // ------------------------------------------------------------------ concours de basket (solo, 60 s) : voir basket.js
  // Un entrainement solo demande sa place au serveur : un seul joueur par panier (ou par but), jamais pendant
  // un match. (Sans reponse en 1,5 s — ancien serveur — on commence quand meme.)
  reserver(lieu, site = "villa") {
    return new Promise((ok) => {
      const fin = setTimeout(() => { this.attenteTerrain = null; ok({ ok: true }); }, 1500);
      this.attenteTerrain = { lieu, ok: (r) => { clearTimeout(fin); this.attenteTerrain = null; ok(r); } };
      this.m.reseau.envoyer({ s: site, t: "terrain", action: "reserver", lieu });
    });
  }

  reponseTerrain(m) {
    if (this.attenteTerrain?.lieu === m.lieu) this.attenteTerrain.ok(m);
  }

  liberer(lieu, site = "villa") {
    this.m.reseau.envoyer({ s: site, t: "terrain", action: "liberer", lieu });
  }

  async basket(panier) {
    if (this.concours || this.reservation) return;
    this.reservation = true;
    // le panier demande, sinon l'autre s'il est libre
    const paniers = this.m.monde.plan.objets.filter((o) => o.type === "panier");
    const ordre = [panier, ...paniers.filter((p) => p.panier !== panier.panier)];
    let choisi = null;
    let refus = null;
    for (const p of ordre) {
      const r = await this.reserver(`basket-${p.panier}`);
      if (r.ok) { choisi = p; break; }
      refus = r.message;
      if (/match/.test(r.message || "")) break;                 // un match : aucun panier n'est libre
    }
    this.reservation = false;
    if (!choisi) { this.m.ui.toast("🏀 Concours impossible pour l’instant", refus || "", 4000); return; }
    if (choisi !== panier) this.m.ui.toast("🏀 Panier nord occupé", "Votre concours se fait au panier sud.", 2500);
    this.concours = concoursBasket(this.m, choisi, () => { this.concours = null; this.liberer(`basket-${choisi.panier}`); });
  }

  // Le concours de basket du Palais des sports de la ville : meme concours, sur les paniers de la ville.
  async basketVilleConcours() {
    if (this.concours || this.reservation) return;
    this.reservation = true;
    const c = this.m.controles;
    const ordre = Basket.SITES.ville.PANIERS.slice().sort((a, b) => Math.hypot(a.x - c.pos.x, a.z - c.pos.z) - Math.hypot(b.x - c.pos.x, b.z - c.pos.z));
    let choisi = null;
    let refus = null;
    for (const p of ordre) {
      const r = await this.reserver(`basket-${p.id}`, "ville");
      if (r.ok) { choisi = p; break; }
      refus = r.message;
      if (/match/.test(r.message || "")) break;
    }
    this.reservation = false;
    if (!choisi) { this.m.ui.toast("🏀 Concours impossible pour l’instant", refus || "", 4000); return; }
    this.concours = concoursBasket(this.m, choisi, () => { this.concours = null; this.liberer(`basket-${choisi.id}`, "ville"); });
  }

  // ------------------------------------------------------------------ defi de tirs au foot (solo, 10 tirs) : voir defifoot.js
  defiFoot() {
    if (this.concours || this.reservation || this.monPoste() >= 0) return;
    fiche(this.m, "defi-foot", () => this.lancerDefiFoot());      // regles, touches et meilleur score d'abord
  }

  async lancerDefiFoot() {
    if (this.concours || this.reservation || this.monPoste() >= 0) return;
    this.reservation = true;
    const r = await this.reserver("foot-est");
    this.reservation = false;
    if (!r.ok) { this.m.ui.toast("⚽ Défi de tirs impossible pour l’instant", r.message || "", 4000); return; }
    this.f.relacherTout();
    this.concours = defiFoot(this.m, this.balle.material, () => { this.concours = null; this.liberer("foot-est"); });
  }

  // ------------------------------------------------------------------ entrainement de boxe (solo, 45 s) : voir boxesolo.js
  boxeSolo() {
    if (this.concours || this.enCombat) return;
    const r = this.etatRing;
    if (r && (r.rouge || r.bleu)) { this.m.ui.toast("Le ring est occupé.", "Attendez la fin du combat pour vous entraîner.", 2200); return; }
    const plan = this.m.monde.plan.ring;
    this.concours = entrainementBoxe(this.m, { x: plan.x, z: plan.z, cote: plan.cote, h: plan.h }, () => { this.concours = null; });
  }

  // ------------------------------------------------------------------ chaque image
  basculerVueStade() {
    const c = this.m.controles;
    this.vueStade = !this.vueStade;
    if (this.vueStade) { this.avantStade = { lacet: c.lacet, tangage: c.tangage, distance: c.distance }; c.lacet = Math.PI; }
    else { c.vueLibre = false; if (this.avantStade) Object.assign(c, this.avantStade); }
    this.m.ui.toast(this.vueStade ? "📺 Vue stade" : "🎥 Vue derrière soi", this.vueStade ? "Les déplacements suivent la caméra de la tribune." : "", 1500);
  }

  // en vue stade, on place la camera nous-memes : en tribune (cote sud), a hauteur, elle suit le ballon le long du terrain
  majVueStade(dt) {
    if (!this.vueStade) return;
    const c = this.m.controles;
    const p = this.sim;
    if (!this.elFoot || !p) { this.vueStade = false; c.vueLibre = false; if (this.avantStade) Object.assign(c, this.avantStade); return; }
    const T = Ballon.TERRAIN;
    c.vueLibre = true;
    c.lacet = Math.PI;                                   // « devant » = vers le terrain, vu de la tribune
    const cam = this.m.camera;
    const vx = Math.min(T.x1 - 2, Math.max(T.x0 + 2, p.x));
    const k = 1 - Math.exp(-dt * 3);
    this.camStade = this.camStade || { x: vx, z: T.z0 - 9 };
    this.camStade.x += (vx - this.camStade.x) * k;
    cam.position.set(this.camStade.x, 9.5, T.z0 - 9);
    cam.lookAt(this.camStade.x, 0.4, (p.z + T.zc) / 2);
  }

  maj(dt, t) {
    for (let i = (this.nombres?.length || 0) - 1; i >= 0; i--) {
      const n = this.nombres[i];
      n.t += dt;
      n.sp.position.y += dt * 0.9;
      n.sp.material.opacity = Math.max(0, 1 - n.t / 0.9);
      if (n.t > 0.9) { n.sp.removeFromParent(); n.sp.material.map.dispose(); n.sp.material.dispose(); this.nombres.splice(i, 1); }
    }
    this.f.maj(dt, t);
    this.fVille.maj(dt, t);
    this.rq.maj(dt, t);
    this.basketMatch.maj(dt, t);
    this.basketVille.maj(dt, t);
    if (this.f.elFoot && Math.floor(t) !== Math.floor(t - dt)) this.f.dessinerFoot();
    if (this.fVille.elFoot && Math.floor(t) !== Math.floor(t - dt)) this.fVille.dessinerFoot();
    if (this.enCombat) {
      this.faceAdversaire();
      const c = this.m.controles;
      c.pos.x = Math.min(RING.x1 - 0.4, Math.max(RING.x0 + 0.4, c.pos.x));
      c.pos.z = Math.min(RING.z1 - 0.4, Math.max(RING.z0 + 0.4, c.pos.z));
      if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) this.hudRing();
    } else if (this.etatRing && Math.floor(t) !== Math.floor(t - dt)) this.hudRing();
    this.concours?.maj();
    this.m.secousse?.appliquer(dt);
  }
}
