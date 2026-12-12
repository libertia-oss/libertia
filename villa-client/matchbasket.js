// Le basket a plusieurs : un ballon partage sur le terrain, arbitre par le serveur (qui rejoue chaque tir avec la meme
// physique que nous, lib/jeux/basket.js). On le ramasse en passant dessus ; on dribble (le ballon rebondit a la main,
// changement de main, crossover) ; on tire a la jauge de timing (vert / jaune / rouge : plus dur quand un defenseur colle) ;
// on smashe (dunk) pres du panier ; on passe a un coequipier ; on intercepte, on contre, on prend le rebond.
// Arbitrage : minuterie de 24 s par possession, faute sur une interception par derriere, balle sortie, 2 ou 3 points.
// Formats 1v1, 2v2, 3v3 ou 5v5, sur le terrain entier (deux paniers) ou en demi-terrain (un seul panier pour les deux equipes).
// Equipes Nord / Sud (chasubles) ; match de 5 minutes. AUCUN bot : on joue a deux ou plus ; seul, on s'entraine (concours).
import { CanvasTexture, Mesh, MeshStandardMaterial, SphereGeometry, SRGBColorSpace } from "three";
import * as Basket from "../lib/jeux/basket.js";
import { h } from "./interface.js";
import { Commandes, Disposition, Sons, retourTiming, tutoSport, tutoSportAFaire, vibrer } from "./sport-outils.js";
import { blasonCanvas, identite } from "./basket-identite.js";
import { CamerasBasket, VUES } from "./basket-cameras.js";
import { PalaisBasket } from "./basket-palais.js";

// Les equipes : Nord / Sud sur le terrain de la villa ; au Palais des sports, deux equipes inventees avec leur blason
// (basket-identite.js). Le serveur ne connait que le cote 0 (Nord) et 1 (Sud).
export const EQUIPES_BASKET = identite("villa");
const ANGLE = (52 * Math.PI) / 180;
const LACHER = 2.1;             // hauteur du lacher (au sommet du saut)
const IDEAL = 0.72;             // centre de la zone verte de la jauge
const DEMI_CYCLE = 0.8;         // la jauge monte en 0,8 s puis redescend
const TAILLES = [1, 2, 3, 5];
const FEINTE_MS = 170;          // un tir lache aussitot appuye (moins de 0,17 s) : feinte de tir, comme dans les jeux de basket
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;

function textureBallon() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  const d = g.createRadialGradient(128, 64, 10, 128, 64, 150);
  d.addColorStop(0, "#E0782E");
  d.addColorStop(1, "#B8521A");
  g.fillStyle = d;
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "#1A1410";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, 64); g.lineTo(256, 64);
  for (const x of [64, 192]) { g.moveTo(x, 0); g.lineTo(x, 128); }
  g.moveTo(0, 20); g.bezierCurveTo(90, 44, 166, 44, 256, 20);
  g.moveTo(0, 108); g.bezierCurveTo(90, 84, 166, 84, 256, 108);
  g.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export class MatchBasket {
  constructor(moteur, site = "villa") {
    this.m = moteur;
    this.site = site;
    this.B = Basket.pour(site);
    this.eq = identite(site);
    this.salle = site === "ville";          // le Palais des sports : foule, tableau, projecteurs, cameras de match
    this.palais = null;
    this.dernierAmbiance = 0;
    this.etat = { balle: { etat: "libre", x: this.B.TERRAIN.x, z: this.B.TERRAIN.z }, score: { nord: 0, sud: 0 }, equipes: new Map(), match: null, taille: 5, demi: false, horloge: null };
    this.tLocal = performance.now();
    this.trace = null;              // la trajectoire du tir en cours (calculee ici, comme sur le serveur)
    this.resTir = null;
    this.charge = null;             // tir en preparation (debut de la jauge)
    this.derniereDemande = 0;
    this.finAnnoncee = null;
    this.main = 1;                  // 1 : la main droite dribble, -1 : la gauche
    this.crossover = null;
    this.phase = 0;                 // le rythme du dribble
    this.saut = null;
    this.presse = false;
    this.endurance = 1;
    this.balle = new Mesh(new SphereGeometry(this.B.R_BALLE, 20, 14), new MeshStandardMaterial({ map: textureBallon(), roughness: 0.75 }));
    this.balle.rotation.order = "YXZ";
    moteur.scene.add(this.balle);
    this.cameras = new CamerasBasket(this);
    addEventListener("keydown", (e) => this.touche(e, true), true);
    addEventListener("keyup", (e) => this.touche(e, false), true);
  }

  // ------------------------------------------------------------------ etat venu du serveur
  recevoir(b, evt) {
    if (!b) return;
    const avant = this.etat.balle;
    const scoreAvant = this.etat.score;
    this.etat = { balle: b.balle, score: b.score || this.etat.score, equipes: new Map(b.equipes || []), match: b.match || null, taille: b.taille || 5, demi: Boolean(b.demi), horloge: b.horloge || null };
    const balle = b.balle;
    if ((balle.etat === "vol" || balle.etat === "passe") && (avant.t0 !== balle.t0 || avant.etat !== balle.etat)) {
      // le tir (ou la passe) a eu lieu a peu pres maintenant pour nous (a la latence pres)
      this.tLocal = performance.now() - Math.min(400, Math.max(0, Date.now() - balle.t0));
      const panier = this.B.PANIERS.find((p) => p.id === balle.panier);
      this.resTir = balle.etat === "vol" && panier ? this.B.simuler(balle.depart, balle.vitesse, panier) : null;
      this.trace = this.resTir ? this.resTir.trace : null;
      this.sonsTir = this.resTir ? this.programmerSons(this.resTir, balle) : null;
      if (balle.etat === "passe" && this.pres(30)) Sons.jouer("passe", { v: Sons.distance(this.distance(balle.de.x, balle.de.z)) });
      if (balle.etat === "vol" && this.pres(30)) Sons.jouer("passe", { v: Sons.distance(this.distance(balle.depart.x, balle.depart.z)), p: 0.6 });
    }
    this.m.sports?.chasubles();
    this.dessiner(true);
    if (!evt) return;
    const nom = (id) => (id === this.m.moi?.id ? "vous" : this.m.joueurs?.get(id)?.nom || "quelqu’un");
    const pres = this.pres(26);
    const ui = this.m.ui;
    // l'equipe qui vient de marquer, lue sur le score (le serveur ne la donne pas) : 0 Nord, 1 Sud
    const cote = this.etat.score.nord > (scoreAvant?.nord ?? 0) ? 0 : this.etat.score.sud > (scoreAvant?.sud ?? 0) ? 1 : null;
    if (evt.type === "panier" && pres) {
      if (evt.compte) ui.banniere(`🏀 ${evt.points} points de ${evt.par} !`, this.score(), { duree: 3000 });
      else ui.toast(evt.propre ? "🏀 Swish !" : "🏀 Panier !", evt.par, 1200);
      Sons.jouer("succes", { v: 0.6 });
      this.m.secousse?.choc(0.03, 0.15);
      if (evt.compte) this.foule(evt.points >= 3 ? "foule-dunk" : "foule-acclamation", cote, evt.points >= 3);
    }
    if (evt.type === "dunk") this.cameras.dunkAnnonce(evt, this.B.PANIERS.find((p) => p.id === evt.panier) || this.B.PANIERS[0]);
    if (evt.type === "dunk" && pres) {
      ui.banniere(`🔥 DUNK de ${evt.par} !`, `${evt.compte ? `+${evt.points} points · ` : ""}${this.score()}`, { duree: 3200 });
      Sons.jouer("dunk", { v: Sons.distance(this.distance(this.B.PANIERS[0].x, this.B.PANIERS[0].z)) });
      this.foule("foule-dunk", evt.compte ? cote : null, true);
      this.m.secousse?.choc(0.1, 0.35);
      vibrer([30, 30, 70]);
      if (evt.id !== this.m.moi?.id) this.m.joueurs?.get(evt.id)?.avatar.geste("dunk", this.m.t, 0.9);
    }
    if (evt.type === "contre" && pres) {
      ui.banniere("✋ CONTRE !", `${nom(evt.par)} ${evt.par === this.m.moi?.id ? "contrez" : "contre"} ${nom(evt.sur)}.`, { duree: 2200 });
      Sons.jouer("contre", { v: 0.9 });
      this.m.secousse?.choc(0.07, 0.25);
      vibrer(60);
      if (evt.par !== this.m.moi?.id) this.m.joueurs?.get(evt.par)?.avatar.geste("contre", this.m.t, 0.7);
    }
    if (evt.type === "contre-rate" && evt.par === this.m.moi?.id) ui.toast("Contre raté", "Trop tôt, trop tard ou trop loin du tireur.", 1100);
    if (evt.type === "interception" && pres) { ui.toast("🖐 Interception !", `${nom(evt.par)} vole le ballon à ${nom(evt.sur)}.`, 1600); Sons.jouer("reception", { v: 0.7 }); }
    if (evt.type === "vol-rate" && (evt.par === this.m.moi?.id || evt.sur === this.m.moi?.id)) ui.toast("🖐 Raté…", "Le ballon est resté dans les mains du porteur.", 1100);
    if (evt.type === "faute" && pres) {
      ui.banniere("🟨 Faute !", `${nom(evt.par)} ${evt.par === this.m.moi?.id ? "avez poussé" : "a poussé"} ${nom(evt.sur)} par derrière.`, { duree: 2600 });
      Sons.jouer("faute");
      if (evt.sur === this.m.moi?.id) vibrer(60);
    }
    if (evt.type === "violation" && pres) {
      ui.banniere("⏱ 24 secondes !", `L’équipe ${this.eq[evt.equipe]?.nom || ""} n’a pas tiré à temps : le ballon change de camp.`, { duree: 3000 });
      Sons.jouer("buzzer", { v: 0.8 });
      this.m.secousse?.choc(0.05, 0.2);
    }
    if (evt.type === "prise" && evt.rebond && pres && evt.par === this.m.moi?.id) ui.toast("💪 Rebond !", "", 900);
    if (evt.type === "tirage" && pres) ui.toast("🎲 Tirage au sort fait", `${evt.n} joueur${evt.n > 1 ? "s" : ""} réparti${evt.n > 1 ? "s" : ""} dans les deux équipes.`, 3000);
    if (evt.type === "debut" && this.pres(40)) {
      if (this.salle) this.presentation(evt);
      else ui.banniere("🏀 Entre-deux !", `Match de 5 minutes lancé par ${evt.par}. Le ballon est au centre.`, { duree: 4000 });
      Sons.jouer("sifflet");
      if (this.salle) this.foule("foule-acclamation", null, false);
    }
    if (evt.type === "fin") this.annoncerFin(evt.score, evt.debut);
  }

  // Les sons d'un tir : le ballon touche la planche / l'arceau / traverse le filet, quand la trajectoire le dit.
  programmerSons(r, balle) {
    const sons = [];
    const panier = this.B.PANIERS.find((p) => p.id === balle.panier);
    if (!panier) return sons;
    const R = this.B.repere(panier);
    // l'instant ou le ballon est au plus pres de l'arceau
    let meilleur = null;
    r.trace.forEach((p, i) => {
      const d = Math.hypot(p[0] - R.cx, p[1] - R.y, p[2] - R.cz);
      if (!meilleur || d < meilleur.d) meilleur = { d, t: i / 60 };
    });
    if (!meilleur || meilleur.d > 0.8) return sons;
    if (this.salle && !r.panier) sons.push({ t: meilleur.t + 0.35, nom: "foule-souffle", salle: true });      // la foule gemit sur un tir rate
    if (r.propre && r.panier) sons.push({ t: r.tPanier ?? meilleur.t, nom: "swish" });
    else if (r.panier) { sons.push({ t: Math.max(0, meilleur.t - 0.05), nom: r.touches > 1 ? "arceau" : "planche" }, { t: (r.tPanier ?? meilleur.t) + 0.05, nom: "swish" }); }
    else sons.push({ t: meilleur.t, nom: r.touches ? "arceau" : "planche" });
    return sons.map((s) => ({ ...s, fait: false })).sort((a, b) => a.t - b.t);
  }

  distance(x, z) {
    const c = this.m.controles;
    return Math.hypot(c.pos.x - x, c.pos.z - z);
  }

  pres(d) {
    const c = this.m.controles;
    return Math.hypot(c.pos.x - this.B.TERRAIN.x, c.pos.z - this.B.TERRAIN.z) < d;
  }

  annoncerFin(s, debut) {
    if (this.finAnnoncee === debut) return;
    this.finAnnoncee = debut;
    if (!this.pres(40)) return;
    const gagnant = s.nord > s.sud ? `Victoire : ${this.eq[0].nom}` : s.sud > s.nord ? `Victoire : ${this.eq[1].nom}` : "Match nul";
    this.m.ui.banniere(`🏁 Fin du match : ${this.score(s)}`, `${gagnant}. Bravo à tous !`, { dore: true, duree: 7000 });
    Sons.jouer("buzzer");
    if (this.salle) { setTimeout(() => this.foule("foule-applaudissements", s.nord === s.sud ? null : s.nord > s.sud ? 0 : 1, true, 0.9), 700); }
    this.m.secousse?.choc(0.06, 0.3);
  }

  couleur(id) {
    const e = this.etat.equipes.get(id);
    return e === 0 || e === 1 ? this.eq[e].couleur : null;
  }

  // « Lions de Soléra 12 – 10 Panthères du Port » (ou « Nord 12 – 10 Sud » a la villa)
  score(s = this.etat.score) { return `${this.eq[0].court} ${s.nord} – ${s.sud} ${this.eq[1].court}`; }

  // La reaction de la salle (Palais des sports seulement) : le bruit de foule et les projecteurs qui s'emballent.
  foule(nom, cote, fort, v = 0.85) {
    if (!this.salle || !this.pres(45)) return;
    Sons.jouer(nom, { v });
    if (nom !== "foule-applaudissements") setTimeout(() => this.pres(45) && Sons.jouer("foule-applaudissements", { v: 0.55 }), fort ? 1700 : 1300);
    if (cote === 0 || cote === 1) this.palais?.celebrer(cote, fort);
  }

  // L'ecran de presentation de l'entre-deux : les deux blasons face a face. Il ne retarde rien (le match est deja lance).
  presentation(evt) {
    const m = this.m;
    // (la couleur passe par style.setProperty : un attribut style en ligne est refuse par la politique de securite du site)
    const fiche = (eq) => { const f = h("div", { class: "pres-equipe" }, blasonCanvas(eq, 160), h("b", { texte: eq.nom })); f.style.setProperty("--e", eq.couleur); return f; };
    const el = h("div", { class: "pres-basket", role: "status" },
      h("small", { texte: "🏟️ PALAIS DES SPORTS" }),
      h("div", { class: "pres-duel" }, fiche(this.eq[0]), h("span", { class: "pres-vs", texte: "VS" }), fiche(this.eq[1])),
      h("small", { texte: `${this.etat.taille} contre ${this.etat.taille} · 5 minutes · coup d’envoi de ${evt.par}` }));
    m.ui.hud.append(el);
    setTimeout(() => el.classList.add("fin"), 4200);
    setTimeout(() => el.remove(), 5000);
  }

  // Un dunk vient d'etre enregistre : on le dit, le replay est pret.
  dunkPret(d) {
    if (this.elReplay) this.elReplay.hidden = false;
    if (this.el) this.m.ui.toast("🎬 Replay du dunk prêt", this.m.telephone ? "Bouton 🎬" : "Touche N", 2600);
    void d;
  }

  // ------------------------------------------------------------------ chaque image
  maj(dt, t) {
    const m = this.m;
    const c = m.controles;
    const moi = m.moi?.id;
    const balle = this.etat.balle;
    const s = (performance.now() - this.tLocal) / 1000;
    const sol = (x, z) => m.monde.collisions.hauteur(x, z);
    const proche = this.pres(60);
    if (this.salle) this.majSalle(dt, proche);
    // ou est le ballon ?
    if (balle.etat === "libre") {
      this.balle.position.set(balle.x, sol(balle.x, balle.z) + this.B.R_BALLE, balle.z);
    } else if (balle.etat === "tenu") {
      const porteur = balle.par === moi ? { x: c.pos.x, y: Math.max(0, c.y), z: c.pos.z, r: c.rot, v: c.vitesse } : this.porteur(balle.par);
      if (porteur) {
        if (balle.par === moi && this.charge !== null) {
          // on arme le tir : le ballon au-dessus du front
          this.balle.position.set(porteur.x + Math.sin(porteur.r) * 0.25, porteur.y + 1.5, porteur.z + Math.cos(porteur.r) * 0.25);
        } else this.dribbler(porteur, balle.par === moi, sol, dt);
      }
    } else if (balle.etat === "vol" && this.trace) {
      const i = Math.floor(s * 60);
      const p = this.trace[Math.min(this.trace.length - 1, i)];
      this.balle.position.set(p[0], p[1], p[2]);
      this.balle.rotation.x -= dt * 14;
      for (const son of this.sonsTir || []) if (!son.fait && s >= son.t) { son.fait = true; if (proche) Sons.jouer(son.nom, { v: son.salle ? (this.pres(30) ? 0.75 : 0.3) : Sons.distance(this.distance(p[0], p[2])) }); }
      if (i >= this.trace.length) this.etat.balle = { etat: "libre", x: p[0], z: p[2] };
    } else if (balle.etat === "passe") {
      const u = Math.min(1, (s * 1000) / Math.max(1, balle.fin - balle.t0));
      const x = balle.de.x + (balle.vers.x - balle.de.x) * u;
      const z = balle.de.z + (balle.vers.z - balle.de.z) * u;
      this.balle.position.set(x, sol(x, z) + 1.25 + Math.sin(u * Math.PI) * 0.45, z);
      if (u >= 1) {
        // la passe arrive : le receveur l'attrape s'il est la (comme le decide le serveur), sinon elle tombe
        const r = balle.a === moi ? { x: c.pos.x, z: c.pos.z } : this.porteur(balle.a);
        this.etat.balle = r && Math.hypot(r.x - balle.vers.x, r.z - balle.vers.z) < 3 ? { etat: "tenu", par: balle.a } : { etat: "libre", x: balle.vers.x, z: balle.vers.z };
        if (proche) Sons.jouer("reception", { v: Sons.distance(this.distance(balle.vers.x, balle.vers.z)) });
        this.dessiner(true);
      }
    }
    // on quitte le terrain avec le ballon : il retombe au centre (le serveur fait de meme)
    if (this.etat.balle.etat === "tenu" && this.etat.balle.par === moi && !this.B.surTerrain(c.pos.x, c.pos.z, 2)) {
      this.etat.balle = { etat: "libre", x: this.B.TERRAIN.x, z: this.B.TERRAIN.z };
    }
    const surTerrain = this.B.surTerrain(c.pos.x, c.pos.z, 0.8) && !m.sports?.concours && !m.place && !m.carriere;          // (mode carriere : le tir est celui de carrieres-tir.js)
    this.hud(surTerrain);
    if (this.salle) this.cameras.maj(dt, surTerrain);
    if (!surTerrain) { this.charge = null; this.relacher(); return; }
    if (tutoSportAFaire("basket") && !this.tutoMontre && !m.ui.panneauOuvert) { this.tutoMontre = true; this.tutoriel(); }
    const maintenant = performance.now();
    if (balle.etat === "libre" && Math.hypot(c.pos.x - balle.x, c.pos.z - balle.z) < 1.0 && maintenant - this.derniereDemande > 500) {
      this.derniereDemande = maintenant;
      m.reseau.envoyer({ s: this.site, t: "basket", action: "prendre" });
    }
    if (this.charge !== null) {
      const p = this.jauge(maintenant);
      this.elCurseur?.style.setProperty("left", `${p * 100}%`);
      m.joueur.effort(p);
      if (balle.etat !== "tenu" || balle.par !== moi) { this.charge = null; m.joueur.effort(null); if (m.activite === 18) m.activite = 0; }
    }
    const tiens = balle.etat === "tenu" && balle.par === moi;
    c.frein = tiens ? 0.92 : 1;
    this.freinActif = true;
    this.majSprint(dt);
    this.majDunk(dt);
    this.el?.classList.toggle("porteur", tiens);
    if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) this.dessiner(false);
    this.majCommandes(tiens);
    const mt = this.etat.match;
    if (mt && Date.now() > mt.fin + 3000) {
      this.annoncerFin(this.etat.score, mt.debut);
      this.etat.match = null;
      this.dessiner(true);
    }
  }

  // Le Palais des sports : le tableau et les projecteurs (construits au premier passage), la foule de fond, la memoire du replay.
  majSalle(dt, proche) {
    const m = this.m;
    if (this.palais === null && this.pres(90)) {
      try { this.palais = new PalaisBasket(m, { x: this.B.TERRAIN.x, z: this.B.TERRAIN.z }, this.eq); } catch (e) { console.error("palais basket", e); this.palais = false; }
      Sons.precharger();
    }
    if (this.palais) this.palais.maj(this.etat);
    if (proche) {
      const joueurs = () => {
        const c = m.controles;
        const liste = [[m.moi?.id, c.pos.x, Math.max(0, c.y), c.pos.z, c.rot, this.etat.equipes.get(m.moi?.id)]];
        for (const [id, j] of m.joueurs || []) if (this.B.surTerrain(j.groupe.position.x, j.groupe.position.z, 3)) liste.push([id, j.groupe.position.x, j.groupe.position.y, j.groupe.position.z, j.groupe.rotation.y, this.etat.equipes.get(id)]);
        return liste;
      };
      this.cameras.enregistrer(dt, joueurs);
    }
    // la foule de fond : discrete a l'approche, plus forte en match
    const now = performance.now();
    if (now - this.dernierAmbiance > 250) {
      this.dernierAmbiance = now;
      const enMatch = Boolean(this.etat.match) && Date.now() < this.etat.match.fin;
      Sons.ambiance(this.pres(22) ? (enMatch ? 1 : 0.35) : this.pres(40) && enMatch ? 0.3 : 0);
    }
  }

  relacher() {
    const c = this.m.controles;
    if (this.freinActif) { c.frein = 1; this.freinActif = false; }
    if (this.turboAvant !== undefined) { c.turbo = this.turboAvant; this.turboAvant = undefined; }
  }

  porteur(id) {
    const j = this.m.joueurs?.get(id);
    return j ? { x: j.groupe.position.x, y: j.groupe.position.y, z: j.groupe.position.z, r: j.groupe.rotation.y, v: this.vitesses?.get(id) || 0 } : null;
  }

  // Le dribble : le ballon rebondit entre la main et le sol, plus vite quand on court ; on change de main d'un coup de
  // crossover (il passe devant le corps). Les autres joueurs voient la meme chose.
  dribbler(p, moi, sol, dt) {
    if (!moi) {
      // les autres : leur vitesse se lit sur leur deplacement
      this.vitesses = this.vitesses || new Map();
      const a = this.dernierePos?.get(this.etat.balle.par);
      this.dernierePos = this.dernierePos || new Map();
      if (a && dt > 0) this.vitesses.set(this.etat.balle.par, Math.min(8, Math.hypot(p.x - a.x, p.z - a.z) / dt));
      this.dernierePos.set(this.etat.balle.par, { x: p.x, z: p.z });
      p = { ...p, v: this.vitesses.get(this.etat.balle.par) || 0 };
    }
    const cadence = 2.1 + Math.min(2.2, p.v * 0.5);
    const avant = this.phase;
    this.phase += dt * cadence;
    if (Math.floor(this.phase) !== Math.floor(avant) && this.pres(30)) Sons.jouer("dribble", { v: Sons.distance(this.distance(p.x, p.z)) * (moi ? 1 : 0.8) });
    const h0 = Math.abs(Math.sin(this.phase * Math.PI));
    let lat = this.main * 0.3;
    let fwd = 0.28 + Math.min(0.3, p.v * 0.06);
    let haut = 0.78;
    if (moi && this.crossover) {
      const k = Math.min(1, (performance.now() - this.crossover.debut) / 380);
      lat = this.crossover.de * 0.3 * (1 - 2 * k);
      fwd = 0.5;
      haut = 0.45;
      if (k >= 1) { this.main = -this.crossover.de; this.crossover = null; }
    }
    const rx = Math.cos(p.r);
    const rz = -Math.sin(p.r);
    const x = p.x + rx * lat + Math.sin(p.r) * fwd;
    const z = p.z + rz * lat + Math.cos(p.r) * fwd;
    this.balle.position.set(x, sol(x, z) + this.B.R_BALLE + h0 * haut, z);
  }

  // ------------------------------------------------------------------ tirer, passer, voler, smasher, contrer
  // Le panier vise : celui qu'attaque notre equipe (en demi-terrain : le nord) ; sans equipe, le plus proche.
  panierVise() {
    if (this.etat.demi) return this.B.PANIERS[0];
    const e = this.etat.equipes.get(this.m.moi?.id);
    if (e === 0) return this.B.PANIERS[1];
    if (e === 1) return this.B.PANIERS[0];
    const c = this.m.controles;
    return [...this.B.PANIERS].sort((a, b) => Math.hypot(a.x - c.pos.x, a.z - c.pos.z) - Math.hypot(b.x - c.pos.x, b.z - c.pos.z))[0];
  }

  // Un defenseur colle (a moins de 1,3 m, devant nous) : tir conteste, la zone verte se resserre.
  conteste() {
    const c = this.m.controles;
    const monEquipe = this.etat.equipes.get(this.m.moi?.id);
    for (const [id, j] of this.m.joueurs || []) {
      const e = this.etat.equipes.get(id);
      if (monEquipe !== undefined && e === monEquipe) continue;
      const dx = j.groupe.position.x - c.pos.x;
      const dz = j.groupe.position.z - c.pos.z;
      if (Math.hypot(dx, dz) < 1.3 && dx * Math.sin(c.rot) + dz * Math.cos(c.rot) > 0) return true;
    }
    return false;
  }

  // La zone verte : plus etroite de loin, et quand un defenseur conteste (hw0 : sans defenseur).
  demiVert() {
    const R = this.B.repere(this.panierVise());
    const c = this.m.controles;
    const d = Math.hypot(R.cx - c.pos.x, R.cz - c.pos.z);
    const hw0 = Math.min(0.09, Math.max(0.035, (0.055 * 6) / Math.max(1, d)));
    return { hw0, hw: hw0 * (this.conteste() ? 0.6 : 1) };
  }

  jauge(t) {
    const u = ((t - this.charge) / 1000) / DEMI_CYCLE;
    const k = u % 2;
    return k < 1 ? k : 2 - k;
  }

  armer() {
    const b = this.etat.balle;
    if (b.etat !== "tenu" || b.par !== this.m.moi?.id || this.charge !== null) return;
    const panier = this.panierVise();
    const R = this.B.repere(panier);
    const c = this.m.controles;
    // on fonce vers le cercle et on tire : c'est un dunk (comme une penetration dans les jeux de basket)
    if (Math.hypot(c.pos.x - R.cx, c.pos.z - R.cz) < 2.4 && c.vitesse > 2.2) { this.dunk(); return; }
    c.rot = Math.atan2(R.cx - c.pos.x, R.cz - c.pos.z);            // on se met face au panier
    this.charge = performance.now();
    this.m.activite = 18;                                          // la pose du tireur (on flechit en chargeant)
    const { hw } = this.demiVert();
    this.elVert?.style.setProperty("left", `${(IDEAL - hw) * 100}%`);
    this.elVert?.style.setProperty("width", `${hw * 200}%`);
    this.el?.classList.add("charge");
  }

  lacher() {
    if (this.charge === null) return;
    const maintenant = performance.now();
    const p = this.jauge(maintenant);
    const monte = (((maintenant - this.charge) / 1000) / DEMI_CYCLE) % 2 < 1;   // le curseur montait-il ?
    const tenu = maintenant - this.charge;
    const { hw0, hw } = this.demiVert();
    this.charge = null;
    this.el?.classList.remove("charge");
    const m = this.m;
    m.joueur.effort(null);
    if (m.activite === 18) m.activite = 0;
    // feinte de tir : on se releve sans tirer, le defenseur qui saute pour contrer est battu
    if (tenu < FEINTE_MS) {
      m.joueur.geste("feinte", m.t, 0.4);
      m.reseau.envoyer({ t: "geste", geste: "feinte" });
      retourTiming(m, "jaune", "FEINTE DE TIR");
      return;
    }
    const c = m.controles;
    const panier = this.panierVise();
    const R = this.B.repere(panier);
    const sol = m.monde.collisions.hauteur(c.pos.x, c.pos.z);
    const depart = { x: c.pos.x + Math.sin(c.rot) * 0.3, y: sol + LACHER, z: c.pos.z + Math.cos(c.rot) * 0.3 };
    const d = Math.hypot(R.cx - depart.x, R.cz - depart.z);
    // hors de la zone verte, le tir part trop court ou trop long ; conteste, la meme erreur de timing pese plus
    const ecart = (p - IDEAL) * (hw0 / hw);
    const v0 = this.B.vitesseIdeale(d, R.y - depart.y, ANGLE) * (1 + ecart * 0.3);
    const cap = Math.atan2(R.cx - depart.x, R.cz - depart.z) + gauss() * ((0.25 + Math.abs(ecart) * 6) * Math.PI) / 180;
    const vh = v0 * Math.cos(ANGLE);
    m.reseau.envoyer({ s: this.site, t: "basket", action: "tir", panier: panier.id, depart, vitesse: { x: Math.sin(cap) * vh, y: v0 * Math.sin(ANGLE), z: Math.cos(cap) * vh } });
    c.enLAir = true;
    c.vy = 3.4;
    m.joueur.geste("tir", m.t, 0.8);
    // le retour de la jauge, comme dans les jeux de basket : parfait, un peu tot / tard, tres tot / tard
    const q = Math.abs(ecart) < hw0 * 0.5 ? "vert" : Math.abs(ecart) < hw0 * 1.4 ? "jaune" : "rouge";
    const tot = monte ? p < IDEAL : p > IDEAL;
    const mot = q === "vert" ? "PARFAIT" : `${q === "jaune" ? "UN PEU" : "TRÈS"} ${tot ? "TÔT" : "TARD"}`;
    retourTiming(m, q, mot, hw < hw0 ? "Tir contesté" : d > 5.5 ? "Tir à 3 points" : "");
  }

  passer() {
    const b = this.etat.balle;
    const moi = this.m.moi?.id;
    if (b.etat !== "tenu" || b.par !== moi) return;
    const c = this.m.controles;
    const monEquipe = this.etat.equipes.get(moi);
    const e = c.entree();
    const dir = e.n > 0.35 ? Math.atan2(e.x, e.z) : c.rot;
    // le coequipier le mieux place dans la direction du stick (sans equipe : le joueur le plus proche dans cette direction)
    let meilleur = null;
    for (const [id, j] of this.m.joueurs || []) {
      if (monEquipe !== undefined && this.etat.equipes.get(id) !== monEquipe) continue;
      const dx = j.groupe.position.x - c.pos.x;
      const dz = j.groupe.position.z - c.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 14 || d < 0.5) continue;
      const devant = (dx * Math.sin(dir) + dz * Math.cos(dir)) / d;
      const note = devant * 2 - d / 7;
      if (!meilleur || note > meilleur.note) meilleur = { id, note };
    }
    if (!meilleur) { this.m.ui.toast("Personne à qui passer.", monEquipe !== undefined ? "Aucun coéquipier sur le terrain." : "", 1400); return; }
    this.m.reseau.envoyer({ s: this.site, t: "basket", action: "passe", a: meilleur.id });
    this.m.joueur.geste("check", this.m.t, 0.5);
  }

  voler() {
    const b = this.etat.balle;
    if (b.etat !== "tenu" || b.par === this.m.moi?.id) return;
    this.m.reseau.envoyer({ s: this.site, t: "basket", action: "voler" });
    this.m.joueur.geste("poing", this.m.t, 0.5);
  }

  // Changement de main : le ballon passe devant le corps (un crossover), et on esquive un peu de cote.
  crossoverMain() {
    const b = this.etat.balle;
    if (b.etat !== "tenu" || b.par !== this.m.moi?.id || this.crossover || this.charge !== null) return;
    this.crossover = { debut: performance.now(), de: this.main };
    this.m.joueur.geste("crossover", this.m.t, 0.5);
    this.m.reseau.envoyer({ t: "geste", geste: "crossover" });
    const c = this.m.controles;
    const a = c.rot - this.main * Math.PI / 2;
    this.m.monde.collisions.deplacer(c.pos, Math.sin(a) * 0.35, Math.cos(a) * 0.35);
    Sons.jouer(this.salle ? "chaussures-grincement" : "dribble", { v: 0.8 });
  }

  // Les cameras de match (Palais des sports seulement)
  changerVue() {
    if (!this.salle) return;
    const v = this.cameras.suivante();
    if (this.elCam) this.elCam.textContent = v.icone;
  }

  replay() {
    if (!this.salle) return;
    if (this.cameras.enReplay) { this.cameras.finReplay(); return; }
    if (!this.cameras.lancerReplay()) this.m.ui.toast("🎬 Pas encore de replay", "Un dunk est nécessaire.", 1400);
  }

  // Un smash : tres pres du panier qu'on attaque, le ballon en main. On s'envole vers l'arceau.
  dunk() {
    const b = this.etat.balle;
    const moi = this.m.moi?.id;
    if (b.etat !== "tenu" || b.par !== moi || this.saut) return;
    const c = this.m.controles;
    const panier = this.panierVise();
    const R = this.B.repere(panier);
    if (Math.hypot(c.pos.x - R.cx, c.pos.z - R.cz) > 2.4) { this.m.ui.toast("🏀 Trop loin pour un dunk", "Approchez-vous du panier.", 1100); return; }
    this.charge = null;
    this.m.reseau.envoyer({ s: this.site, t: "basket", action: "dunk" });
    c.rot = Math.atan2(R.cx - c.pos.x, R.cz - c.pos.z);
    c.enLAir = true;
    c.vy = 6.4;
    this.m.joueur.geste("dunk", this.m.t, 0.9);
    this.m.reseau.envoyer({ t: "geste", geste: "dunk" });
    this.saut = { debut: performance.now(), cx: R.cx + R.ux * 0.55, cz: R.cz + R.uz * 0.55 };
  }

  majDunk(dt) {
    const s = this.saut;
    if (!s) return;
    const c = this.m.controles;
    const u = (performance.now() - s.debut) / 1000;
    const dx = s.cx - c.pos.x;
    const dz = s.cz - c.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.08 && u < 0.6) this.m.monde.collisions.deplacer(c.pos, (dx / d) * Math.min(d, 5 * dt), (dz / d) * Math.min(d, 5 * dt));
    if (u > 0.8) this.saut = null;
  }

  // Un contre : on saute, et si le tireur est tout pres au debut de son tir, le serveur dit si on touche le ballon.
  contre() {
    const b = this.etat.balle;
    const c = this.m.controles;
    c.sauter();
    this.m.joueur.geste("contre", this.m.t, 0.7);
    this.m.reseau.envoyer({ t: "geste", geste: "contre" });
    // (on laisse notre position « en l'air » arriver au serveur avant de dire qu'on a contre)
    setTimeout(() => { if (this.etat.balle.etat === "vol" || b.etat === "vol") this.m.reseau.envoyer({ s: this.site, t: "basket", action: "contre" }); }, 260);
  }

  // Une demande tenue dans la fenetre d'un tir adverse tout proche : c'est un contre, sinon c'est un saut ordinaire.
  contrable() {
    const b = this.etat.balle;
    if (b.etat !== "vol" || b.par === this.m.moi?.id) return false;
    if (Date.now() - b.t0 > 500) return false;
    const c = this.m.controles;
    return Math.hypot(b.depart.x - c.pos.x, b.depart.z - c.pos.z) < 2.6;
  }

  majSprint(dt) {
    const c = this.m.controles;
    if (this.presse && this.endurance > 0.02) {
      if (this.turboAvant === undefined) this.turboAvant = c.turbo;
      c.turbo = this.turboAvant * 1.25;
      this.endurance = Math.max(0, this.endurance - dt / 2.4);
    } else {
      if (this.turboAvant !== undefined) { c.turbo = this.turboAvant; this.turboAvant = undefined; }
      this.endurance = Math.min(1, this.endurance + dt / 3.5);
    }
  }

  // ------------------------------------------------------------------ commandes : clavier, manette, boutons ronds
  situation() {
    const b = this.etat.balle;
    const moi = this.m.moi?.id;
    if (b.etat === "tenu" && b.par === moi) return "porteur";
    if (b.etat === "tenu") return "defenseur";
    if (b.etat === "vol") return "vol";
    return "libre";
  }

  actionA(bas) {
    const s = this.situation();
    if (s === "porteur") { if (bas) this.armer(); else this.lacher(); return true; }
    if (s === "defenseur" || s === "vol" || s === "libre") { if (bas) { if (s === "defenseur") this.voler(); else if (this.contrable()) this.contre(); else return false; return true; } }
    return false;
  }

  touche(e, bas) {
    const k = e.key.toLowerCase();
    if (!this.el || e.target.closest?.("input, textarea, select") || this.m.ui.panneauOuvert || this.m.sports?.concours) return;
    if (this.salle && bas && !e.repeat && (k === "k" || k === "n")) { e.preventDefault(); if (k === "k") this.changerVue(); else this.replay(); return; }
    if (!" fvrgcx".includes(k) || k.length !== 1) return;
    if (k === " ") {
      const prise = this.situation() === "porteur" || this.charge !== null || (bas && (this.contrable() || this.situation() === "defenseur"));
      if (!prise) return;                                       // sinon Espace fait sauter
      e.preventDefault();
      e.stopImmediatePropagation();
      if (bas && e.repeat) return;
      if (this.situation() === "porteur" || this.charge !== null) { if (bas) this.armer(); else this.lacher(); } else if (bas) this.actionA(true);
      return;
    }
    if (e.repeat && bas) return;
    if (k === "x") { this.presse = bas; return; }
    if (!bas) return;
    if (k === "f") this.passer();
    if (k === "v") this.voler();
    if (k === "r") this.crossoverMain();
    if (k === "g") this.dunk();
    if (k === "c") this.contre();
  }

  // Manette : A tir (maintenu) / voler, B passe, X crossover, Y dunk, RB voler, LB contre, RT presser.
  manette(g) {
    if (!this.el || this.m.ui.panneauOuvert || this.m.sports?.concours) return false;
    const ap = g.appuis;
    const te = g.tenus;
    if (Disposition.pro()) return this.manettePro(g);
    if (ap.has("a")) { if (!this.actionA(true)) this.m.controles.sauter(); }
    if (!te.has("a") && this.manetteA) this.actionA(false);
    this.manetteA = te.has("a");
    if (ap.has("b")) this.passer();
    if (ap.has("x")) this.crossoverMain();
    if (ap.has("y")) this.dunk();
    if (this.salle && ap.has("select")) this.changerVue();
    if (this.salle && ap.has("l3")) this.replay();
    if (ap.has("rb")) this.voler();
    if (ap.has("lb")) this.contre();
    const rt = g.gaz > 0.4;
    if (rt !== this.manetteRT) { this.manetteRT = rt; this.presse = rt; }
    return true;
  }

  // Manette, disposition des jeux de basket (NBA 2K) : X tir (maintenu ; tape : feinte ; en fonçant au cercle : dunk),
  // A passe, B crossover, Y dunk ; sans ballon : X voler, Y contre, A sauter ; RT sprint, LB contre, RB voler.
  manettePro(g) {
    const ap = g.appuis;
    const te = g.tenus;
    const s = this.situation();
    if (ap.has("x")) { if (s === "porteur") this.armer(); else if (s === "defenseur") this.voler(); else if (this.contrable()) this.contre(); }
    if (!te.has("x") && this.manetteX && this.charge !== null) this.lacher();
    this.manetteX = te.has("x");
    if (ap.has("a")) { if (s === "porteur") this.passer(); else this.m.controles.sauter(); }
    if (ap.has("b") && s === "porteur") this.crossoverMain();
    if (ap.has("y")) { if (s === "porteur") this.dunk(); else this.contre(); }
    if (this.salle && ap.has("select")) this.changerVue();
    if (this.salle && ap.has("l3")) this.replay();
    if (ap.has("rb")) this.voler();
    if (ap.has("lb")) this.contre();
    const rt = g.gaz > 0.4;
    if (rt !== this.manetteRT) { this.manetteRT = rt; this.presse = rt; }
    return true;
  }

  majCommandes(tiens) {
    if (!this.cmd) return;
    const s = this.situation();
    const set = (id, o) => this.cmd.maj(id, o);
    const ch = this.charge !== null ? 1 : 0;
    if (s === "porteur") {
      const R = this.B.repere(this.panierVise());
      const c = this.m.controles;
      set("a", { icone: "🏀", libelle: "Tir", charge: ch });
      set("b", { icone: "➜", libelle: "Passe" });
      set("x", { icone: "↔", libelle: "Crossover" });
      set("y", { icone: "🔥", libelle: "Dunk", cache: Math.hypot(c.pos.x - R.cx, c.pos.z - R.cz) > 2.6 });
    } else {
      set("a", { icone: s === "defenseur" ? "🖐" : "✋", libelle: s === "defenseur" ? "Voler" : "Contre", actif: s === "defenseur" || s === "vol" });
      set("b", { icone: "🦘", libelle: "Saut" });
      set("x", { icone: "💨", libelle: "Presser", charge: 1 - this.endurance });
      set("y", { cache: true });
    }
    void tiens;
  }

  tutoriel() {
    const tel = this.m.telephone;
    tutoSport(this.m, "basket", "Basket : le b.a.-ba", [
      ["🏀", "Prendre le ballon et dribbler", tel
        ? "Passez sur le ballon pour le prendre. Courez : il rebondit à votre main. « Crossover » change de main d’un coup (et déstabilise le défenseur)."
        : "Passez sur le ballon pour le prendre. Courez avec ZQSD : il rebondit à votre main. R : crossover, il change de main d’un coup."],
      ["🎯", "Tirer dans le vert", tel
        ? "« Tir » : maintenez, la jauge monte et redescend ; relâchez dans la zone verte (PARFAIT, UN PEU TÔT / TARD…). Plus loin, ou avec un défenseur collé, la zone se resserre. Un simple tapotement : feinte de tir. En fonçant vers le cercle, « Tir » devient un dunk !"
        : "Espace maintenu : la jauge monte et redescend ; relâchez dans la zone verte (PARFAIT, UN PEU TÔT / TARD…). Plus loin, ou avec un défenseur collé, elle se resserre. Un simple tapotement : feinte de tir. En fonçant vers le cercle, le tir devient un dunk (ou G). F : passe au coéquipier visé."],
      ["⏱️", "Défendre, 24 secondes, formats", tel
        ? "Sans ballon : « Voler » (jamais par derrière : faute), « Contre » juste quand l’adversaire tire. Une équipe a 24 secondes pour tirer. Le bouton 🏀 en haut : équipes, 1v1 à 5v5, demi-terrain, tirage au sort, match."
        : "Sans ballon : V voler (jamais par derrière : faute), C ou Espace contre au moment du tir. Une équipe a 24 secondes pour tirer. Le bouton 🏀 en haut : équipes, 1v1 à 5v5, demi-terrain, tirage au sort, match. Manette (comme NBA 2K) : X tir / voler, A passe, B crossover, Y dunk / contre, RT sprint ; menu 🏀 pour la disposition classique."],
    ]);
  }

  // ------------------------------------------------------------------ le tableau
  hud(visible) {
    const m = this.m;
    if (!visible) {
      if (this.el) { if (this.salle) this.cameras.arreter(); this.el.remove(); this.elMenu?.remove(); this.cmd?.retirer(); this.elJauge?.remove(); this.elAide?.remove(); this.el = this.elMenu = this.cmd = this.elJauge = this.elAide = this.elCam = this.elReplay = null; this.charge = null; m.joueur.effort(null); this.relacher(); }
      return;
    }
    if (this.el) return;
    this.elScore = h("b", { class: "score-foot" });
    this.elHorloge = h("b", { class: "horloge-b", hidden: true, texte: "24" });
    this.elVert = h("b", { class: "vert" });
    this.elCurseur = h("i", { class: "curseur" });
    this.elRoles = h("div", { class: "rangee roles-foot" });
    this.el = h("div", { class: "hud-foot hud-basket-match" }, this.elScore, this.elHorloge,
      h("button", { class: "foot-menu-btn", type: "button", "aria-label": "Menu du basket", texte: "🏀", onclick: () => this.elMenu.classList.toggle("ouvert") }));
    if (this.salle) {
      // Palais des sports : changer d'angle de camera, revoir le dernier dunk
      this.elCam = h("button", { class: "foot-menu-btn", type: "button", "aria-label": "Changer d’angle de caméra", title: "Caméra (K)", texte: VUES[this.cameras.vue].icone, onclick: () => this.changerVue() });
      this.elReplay = h("button", { class: "foot-menu-btn", type: "button", "aria-label": "Replay du dernier dunk", title: "Replay du dunk (N)", texte: "🎬", hidden: !this.cameras.dernierDunk, onclick: () => this.replay() });
      this.el.append(this.elCam, this.elReplay);
    }
    this.elMenu = h("div", { class: "menu-foot menu-basket" }, this.elRoles);
    this.elJauge = h("div", { class: "jauge-foot jauge-basket" }, h("div", { class: "jauge-tir" }, this.elVert, this.elCurseur), h("small", { texte: "Relâchez dans le vert" }));
    m.ui.hud.append(this.el, this.elMenu, this.elJauge);
    if (m.telephone) {
      this.cmd = new Commandes(m.ui.hud, [
        { id: "a", icone: "🏀", libelle: "Tir", taille: "gros", bas: () => { if (!this.actionA(true) && this.situation() !== "porteur") m.controles.sauter(); }, haut: () => this.actionA(false) },
        { id: "b", icone: "➜", libelle: "Passe", taille: "moyen", bas: () => { if (this.situation() === "porteur") this.passer(); else m.controles.sauter(); } },
        { id: "x", icone: "↔", libelle: "Crossover", taille: "moyen", bas: () => { if (this.situation() === "porteur") this.crossoverMain(); else this.presse = true; }, haut: () => { this.presse = false; } },
        { id: "y", icone: "🔥", libelle: "Dunk", taille: "moyen", bas: () => this.dunk() },
      ], "cmd-foot cmd-basket");
    } else {
      this.elAide = h("div", { class: "aide-touches" }, h("small", { texte: `Espace tir (maintenu) / contre · F passe · R crossover · G dunk · V voler · C contre · X presser${this.salle ? " · K caméra · N replay" : ""}` }));
      m.ui.hud.append(this.elAide);
    }
    this.dessiner(true);
  }

  dessiner(roles) {
    if (!this.el) return;
    const mt = this.etat.match;
    const reste = mt ? Math.max(0, mt.fin - Date.now()) : 0;
    const chrono = mt ? ` · ⏱ ${Math.floor(reste / 60000)}:${String(Math.floor((reste % 60000) / 1000)).padStart(2, "0")}` : "";
    const moi = this.m.moi?.id;
    const equipe = this.etat.equipes.get(moi);
    this.el.classList.toggle("en-jeu", equipe !== undefined || Boolean(mt));
    this.elScore.textContent = `🏀 ${this.score()}${chrono}`;
    // la minuterie de 24 s
    const H = this.etat.horloge;
    const r24 = H ? Math.max(0, Math.ceil((H.fin - Date.now()) / 1000)) : null;
    this.elHorloge.hidden = r24 === null;
    if (r24 !== null) {
      this.elHorloge.textContent = String(r24);
      this.elHorloge.classList.toggle("alerte", r24 <= 5);
      if (r24 <= 5 && r24 > 0 && r24 !== this.dernier24 && this.pres(40)) { this.dernier24 = r24; Sons.jouer("tick", { v: 0.6 }); }
    }
    if (!roles) return;
    const envoyer = (action, extra = {}) => this.m.reseau.envoyer({ s: this.site, t: "basket", action, ...extra });
    const b = [0, 1].map((cote) => h("button", { class: `b equipe${equipe === cote ? " actif" : ""}`, type: "button", style: { "--e": this.eq[cote].couleur }, "aria-pressed": String(equipe === cote), texte: `👕 ${this.eq[cote].nom}`, onclick: () => envoyer("equipe", { cote: equipe === cote ? -1 : cote }) }));
    if (!mt) {
      b.push(h("button", { class: "b", type: "button", texte: "🎲 Tirage", title: "Répartit au hasard tous ceux qui sont sur le terrain", onclick: () => envoyer("tirage") }));
      b.push(h("div", { class: "format-foot" }, ...TAILLES.map((n) => h("button", { class: `b petit${this.etat.taille === n ? " actif" : ""}`, type: "button", "aria-pressed": String(this.etat.taille === n), texte: `${n}v${n}`, onclick: () => envoyer("mode", { taille: n, demi: this.etat.demi }) }))));
      b.push(h("button", { class: "b", type: "button", "aria-pressed": String(this.etat.demi), texte: this.etat.demi ? "▭ Demi-terrain : oui" : "▭ Demi-terrain : non", title: "Un seul panier pour les deux équipes", onclick: () => envoyer("mode", { taille: this.etat.taille, demi: !this.etat.demi }) }));
      b.push(h("button", { class: "b b-plein", type: "button", texte: "▶ Match (5 min)", onclick: () => { this.elMenu.classList.remove("ouvert"); envoyer("match"); } }));
    }
    // seul, on peut toujours faire le concours de tirs (5 postes, 60 s), a cote du match en equipe
    const panierNord = this.m.monde.plan.objets.find((o) => o.type === "panier" && o.panier === "nord");
    if (panierNord) b.push(h("button", { class: "b concours-solo", type: "button", texte: "🎯 Concours solo", onclick: () => { this.elMenu.classList.remove("ouvert"); this.m.sports.basket(panierNord); } }));
    b.push(h("button", { class: "b", type: "button", texte: Sons.coupe() ? "🔇 Son coupé" : "🔊 Son", onclick: () => { Sons.basculer(); this.dessiner(true); } }));
    b.push(h("button", { class: "b", type: "button", texte: Disposition.libelle(), onclick: () => { Disposition.basculer(); this.dessiner(true); } }));
    b.push(h("button", { class: "b", type: "button", texte: "❓ Aide", onclick: () => { this.elMenu.classList.remove("ouvert"); this.tutoriel(); } }));
    const porteur = this.etat.balle.etat === "tenu" ? this.etat.balle.par : null;
    if (porteur) b.push(h("small", { class: "gardiens-foot", texte: `🏀 Ballon : ${porteur === moi ? "vous" : this.m.joueurs?.get(porteur)?.nom || "…"}` }));
    this.elRoles.replaceChildren(...b);
  }
}
