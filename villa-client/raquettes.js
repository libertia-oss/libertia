// Tennis (petit court), volley et ping-pong. Un seul moteur partage (lib/jeux/rally.js) : le navigateur rejoue la meme physique que le
// serveur depuis la derniere frappe ; le serveur arbitre (filet, dehors, deux rebonds, touches, points, service, fin du match).
// Le court de tennis ou de volley, c'est le terrain de mini-foot (menu du foot : « Autre sport ») ; la table de ping-pong est dans le
// jardin, a l'ouest du terrain. Aucun bot : il faut un joueur de chaque cote pour lancer un match.
import { BoxGeometry, CanvasTexture, CircleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, RingGeometry, SphereGeometry, SRGBColorSpace } from "three";
import * as Rally from "../lib/jeux/rally.js";
import { EQUIPES } from "./foot.js";
import { h } from "./interface.js";
import { Commandes, Disposition, Sons, retourTiming, tutoSport, tutoSportAFaire, vibrer } from "./sport-outils.js";

const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;
const r2 = (n) => Math.round(n * 100) / 100;
const CHARGE_MS = 800;
const ATTENTE_MS = 1100;        // un coup demande avant que la balle soit a portee part tout seul a son arrivee (comme dans les jeux de tennis)
const AIMANT = 2.4;             // m/s : pendant qu'on prepare un coup, on glisse vers le point de frappe ideal

function textureFilet() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 32;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 64, 32);
  g.strokeStyle = "rgba(255,255,255,0.85)";
  g.lineWidth = 2;
  for (let i = 0; i <= 64; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 32); g.stroke(); }
  for (let j = 0; j <= 32; j += 8) { g.beginPath(); g.moveTo(0, j); g.lineTo(64, j); g.stroke(); }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export class Raquettes {
  constructor(sports) {
    this.sports = sports;
    this.m = sports.m;
    const m = this.m;
    this.vues = { terrain: null, table: null };      // la derniere vue envoyee par le serveur
    this.sims = {};                                   // court -> { sim, tLocal, avenir, vus, sport }
    this.derniereFrappe = 0;
    this.charge = null;
    this.filet = textureFilet();
    this.decor = { terrain: {}, table: null };
    this.balles = { terrain: this.creerBalle("tennis"), table: this.creerBalle("ping") };
    for (const b of Object.values(this.balles)) m.scene.add(b.mesh, b.ombre);
    this.anneau = new Mesh(new RingGeometry(0.28, 0.4, 24), new MeshBasicMaterial({ color: "#FACC15", transparent: true, opacity: 0.85, depthWrite: false }));
    this.anneau.rotation.x = -Math.PI / 2;
    this.anneau.visible = false;
    m.scene.add(this.anneau);
    this.construireTable();
    addEventListener("keydown", (e) => this.touche(e, true), true);
    addEventListener("keyup", (e) => this.touche(e, false), true);
  }

  moi() { return this.m.moi?.id; }

  // ------------------------------------------------------------------ le decor : lignes, filets, table
  creerBalle(sport) {
    const sp = Rally.SPORTS[sport];
    const mesh = new Mesh(new SphereGeometry(sp.R * (sport === "ping" ? 1.1 : 1), 16, 12), new MeshStandardMaterial({ color: sp.couleur, roughness: 0.6 }));
    mesh.visible = false;
    const ombre = new Mesh(new CircleGeometry(sp.R * 1.2, 14), new MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.35, depthWrite: false }));
    ombre.rotation.x = -Math.PI / 2;
    ombre.visible = false;
    return { mesh, ombre, sport };
  }

  ligne(groupe, x0, z0, x1, z1, y = 0.06) {
    const l = Math.hypot(x1 - x0, z1 - z0);
    const m = new Mesh(new BoxGeometry(Math.abs(x1 - x0) > Math.abs(z1 - z0) ? l : 0.07, 0.015, Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 0.07 : l), new MeshBasicMaterial({ color: "#FFFFFF" }));
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    groupe.add(m);
  }

  // Le terrain de foot, version tennis ou version volley : lignes blanches par-dessus l'herbe et un filet.
  decorTerrain(sport) {
    if (this.decor.terrain[sport]) return this.decor.terrain[sport];
    const sp = Rally.SPORTS[sport];
    const c = Rally.COURTS.terrain;
    const g = new Group();
    const { cx, cz } = c;
    const { L, W } = sp;
    this.ligne(g, cx - L, cz - W, cx + L, cz - W);
    this.ligne(g, cx - L, cz + W, cx + L, cz + W);
    this.ligne(g, cx - L, cz - W, cx - L, cz + W);
    this.ligne(g, cx + L, cz - W, cx + L, cz + W);
    if (sport === "tennis") { this.ligne(g, cx - L * 0.55, cz, cx + L * 0.55, cz); this.ligne(g, cx - L * 0.55, cz - W, cx - L * 0.55, cz + W); this.ligne(g, cx + L * 0.55, cz - W, cx + L * 0.55, cz + W); }
    this.ajouterFilet(g, cx, cz, sp, W + 0.6);
    g.visible = false;
    this.m.scene.add(g);
    this.decor.terrain[sport] = g;
    return g;
  }

  ajouterFilet(g, cx, cz, sp, demi, sol = 0) {
    const poteau = new MeshStandardMaterial({ color: "#3A3F47", roughness: 0.6 });
    for (const s of [-1, 1]) {
      const p = new Mesh(new BoxGeometry(0.08, sp.netH + 0.15, 0.08), poteau);
      p.position.set(cx, sol + (sp.netH + 0.15) / 2, cz + s * demi);
      g.add(p);
    }
    const hauteur = sp.netH + (sp.table ? 0 : 0.0);
    const mat = new MeshBasicMaterial({ map: this.filet.clone(), transparent: true, side: DoubleSide, depthWrite: false });
    mat.map.repeat.set(Math.round(demi * 2 * 3), Math.max(1, Math.round(hauteur * 3)));
    mat.map.needsUpdate = true;
    const filet = new Mesh(new PlaneGeometry(demi * 2, hauteur), mat);
    filet.rotation.y = Math.PI / 2;
    filet.position.set(cx, sol + hauteur / 2, cz);
    g.add(filet);
    const bande = new Mesh(new BoxGeometry(0.03, 0.05, demi * 2), new MeshBasicMaterial({ color: "#FFFFFF" }));
    bande.position.set(cx, sol + hauteur, cz);
    g.add(bande);
  }

  construireTable() {
    const sp = Rally.SPORTS.ping;
    const c = Rally.COURTS.table;
    const g = new Group();
    const dessus = new Mesh(new BoxGeometry(sp.L * 2, 0.04, sp.W * 2), new MeshStandardMaterial({ color: "#1E5BD7", roughness: 0.5 }));
    dessus.position.set(c.cx, sp.sol - 0.02, c.cz);
    g.add(dessus);
    const blanc = new MeshBasicMaterial({ color: "#FFFFFF" });
    for (const [x, z, l, p] of [[0, sp.W, sp.L * 2, 0.03], [0, -sp.W, sp.L * 2, 0.03], [sp.L, 0, 0.03, sp.W * 2], [-sp.L, 0, 0.03, sp.W * 2], [0, 0, sp.L * 2, 0.012]]) {
      const b = new Mesh(new BoxGeometry(l, 0.006, p), blanc);
      b.position.set(c.cx + x, sp.sol + 0.004, c.cz + z);
      g.add(b);
    }
    const pied = new MeshStandardMaterial({ color: "#2B2F36", roughness: 0.7 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = new Mesh(new BoxGeometry(0.06, sp.sol, 0.06), pied);
      p.position.set(c.cx + sx * (sp.L - 0.15), sp.sol / 2, c.cz + sz * (sp.W - 0.12));
      g.add(p);
    }
    this.ajouterFilet(g, c.cx, c.cz, sp, sp.W + 0.1, sp.sol);
    this.m.scene.add(g);
    this.decor.table = g;
  }

  // ------------------------------------------------------------------ etat venu du serveur
  recevoirTout(r) {
    if (!r) return;
    for (const id of ["terrain", "table"]) if (r[id]) this.recevoir(r[id], null, false);
  }

  recevoir(r, evt, resync) {
    if (!r) return;
    const avant = this.vues[r.id];
    this.vues[r.id] = r;
    const f = r.balle?.frappe;
    const S = this.sims[r.id] || (this.sims[r.id] = {});
    if (r.balle?.etat === "jeu" && f && (f.t0 !== S.t0 || resync)) {
      const notre = !resync && f.par === this.moi() && performance.now() - this.derniereFrappe < 1500;
      if (!notre) {
        S.t0 = f.t0;
        S.frappe = f;
        S.sport = r.sport;
        S.sim = Rally.depart(r.sport, Rally.COURTS[r.id], f);
        S.tLocal = performance.now() - (evt?.type === "frappe" ? 0 : Math.max(0, Date.now() - f.t0));
        S.vus = 0;
        S.avenir = Rally.avancer(Rally.depart(r.sport, Rally.COURTS[r.id], f), 10).evenements;
        if (evt?.type === "frappe" && this.pres(r.id, 40)) this.sonFrappe(r, f);
      }
    }
    if (avant?.sport !== r.sport && r.id === "terrain") this.dessinerDecor();
    this.sports.chasubles();
    this.dessiner(true);
    if (!evt) return;
    const ui = this.m.ui;
    const proche = this.pres(r.id, 30);
    const sp = Rally.SPORTS[r.sport];
    const nom = (id) => (id === this.moi() ? "vous" : this.m.joueurs?.get(id)?.nom || "quelqu’un");
    if (evt.type === "sport" && proche) ui.toast(`${Rally.SPORTS[evt.sport]?.emoji || "⚽"} ${evt.sport === "foot" ? "Le terrain redevient un terrain de foot" : `Le terrain devient un court de ${Rally.SPORTS[evt.sport].nom.toLowerCase()}`}`, `Changé par ${evt.par}.`, 3500);
    if (evt.type === "debut" && proche) { ui.banniere(`${sp.emoji} ${sp.nom} : le match commence !`, `Lancé par ${evt.par}. ${this.texteService(r)}`, { duree: 3500 }); Sons.jouer("sifflet"); }
    if (evt.type === "point" && proche) {
      ui.banniere(`${sp.emoji} Point pour ${EQUIPES[evt.cote].nom} !`, `${evt.raison} · ${evt.score[0]} – ${evt.score[1]}`, { duree: 2600 });
      Sons.jouer(evt.raison === "Filet" ? "filet" : "succes", { v: 0.7 });
      this.m.secousse?.choc(0.03, 0.15);
      if (this.equipeDe(this.moi(), r) === evt.cote) vibrer(25);
    }
    if (evt.type === "fin" && proche) {
      const g = evt.gagnant >= 0 ? `Victoire de ${EQUIPES[evt.gagnant].nom} !` : evt.raison;
      ui.banniere(`🏁 Fin du match : ${evt.score ? `${evt.score[0]} – ${evt.score[1]}` : ""}`, g, { dore: true, duree: 6500 });
      Sons.jouer("sifflet2");
    }
    if (evt.type === "frappe" && evt.par !== this.moi()) this.m.joueurs?.get(evt.par)?.avatar.geste("swing", this.m.t, 0.45);
  }

  texteService(r) {
    const S = r.balle?.tenuPar;
    if (!S) return "";
    return S === this.moi() ? "À vous de servir : Espace (maintenu) puis relâchez." : `${this.m.joueurs?.get(S)?.nom || "Un joueur"} sert.`;
  }

  equipeDe(id, r) {
    return r.joueurs.find((j) => j[0] === id)?.[1];
  }

  couleur(id) {
    for (const r of Object.values(this.vues)) {
      if (!r || r.sport === "foot") continue;
      const e = this.equipeDe(id, r);
      if (e === 0 || e === 1) return EQUIPES[e].couleur;
    }
    return null;
  }

  pres(court, d) {
    const c = this.m.controles;
    const D = Rally.COURTS[court];
    return Math.hypot(c.pos.x - D.cx, c.pos.z - D.cz) < d;
  }

  dessinerDecor() {
    const r = this.vues.terrain;
    for (const [sport, g] of Object.entries(this.decor.terrain)) g.visible = r?.sport === sport;
    if (r && r.sport !== "foot") this.decorTerrain(r.sport).visible = true;
  }

  sonFrappe(r, f) {
    const D = Rally.COURTS[r.id];
    const d = Math.hypot(this.m.controles.pos.x - D.cx, this.m.controles.pos.z - D.cz);
    Sons.jouer(r.sport === "ping" ? "raquette" : r.sport === "volley" ? "passe" : "raquette", { v: Sons.distance(d), p: Math.min(1, Math.hypot(f.vx, f.vz) / Rally.SPORTS[r.sport].vmax) });
  }

  // ------------------------------------------------------------------ chaque image
  position(court) {
    const r = this.vues[court];
    if (!r || r.sport === "foot") return null;
    const sp = Rally.SPORTS[r.sport];
    const B = r.balle;
    if (B?.etat === "service") {
      const id = B.tenuPar;
      const P = id === this.moi() ? this.m.controles.pos : this.m.joueurs?.get(id)?.groupe.position;
      if (!P) return null;
      const sens = B.cote === 0 ? 1 : -1;
      return { x: P.x + sens * 0.35, y: sp.table ? sp.sol + 0.28 : 1.15, z: P.z + 0.2, vx: 0, vy: 0, vz: 0, service: true };
    }
    if (B?.etat === "jeu") {
      const S = this.sims[court];
      if (!S?.sim) return null;
      const p = Rally.avancer(S.sim, (performance.now() - S.tLocal) / 1000);
      return { x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz };
    }
    return null;
  }

  maj(dt, t) {
    for (const court of ["terrain", "table"]) {
      const b = this.balles[court];
      const r = this.vues[court];
      const actif = r && r.sport !== "foot" && this.pres(court, 60);
      const p = actif ? this.position(court) : null;
      b.mesh.visible = Boolean(p);
      b.ombre.visible = Boolean(p);
      if (r && b.sport !== r.sport && r.sport !== "foot") {
        // la balle change selon le sport (tennis jaune, volley blanc, ping blanche)
        const sp = Rally.SPORTS[r.sport];
        b.sport = r.sport;
        b.mesh.geometry.dispose();
        b.mesh.geometry = new SphereGeometry(sp.R * (r.sport === "ping" ? 1.1 : 1), 16, 12);
        b.mesh.material.color.set(sp.couleur);
        b.ombre.geometry.dispose();
        b.ombre.geometry = new CircleGeometry(sp.R * 1.2, 14);
      }
      if (p) {
        const sp = Rally.SPORTS[r.sport];
        b.mesh.position.set(p.x, p.y, p.z);
        b.ombre.position.set(p.x, (sp.table && Rally.dansCourt(sp, Rally.COURTS[court], p.x, p.z) ? sp.sol : 0) + 0.02, p.z);
        const h0 = Math.max(0, p.y - sp.R);
        b.ombre.scale.setScalar(1 + h0 * 0.25);
        // les sons du rebond et du filet, quand la simulation les croise
        const S = this.sims[court];
        if (S?.avenir && r.balle.etat === "jeu") {
          const s = (performance.now() - S.tLocal) / 1000;
          while (S.vus < S.avenir.length && S.avenir[S.vus].t <= s) {
            const e = S.avenir[S.vus++];
            if (this.pres(court, 35)) Sons.jouer(e.type === "filet" ? "filet" : r.sport === "ping" ? "tableping" : "rebond", { v: Sons.distance(Math.hypot(this.m.controles.pos.x - p.x, this.m.controles.pos.z - p.z)) });
          }
        }
      }
    }
    this.majJoueur(dt);
  }

  // Le terrain ou je joue : le court de tennis / volley (la ou je me tiens) ou la table.
  monCourt() {
    const c = this.m.controles;
    for (const id of ["terrain", "table"]) {
      const r = this.vues[id];
      if (!r || r.sport === "foot") continue;
      const D = Rally.COURTS[id];
      if (Math.hypot(c.pos.x - D.cx, c.pos.z - D.cz) < (id === "table" ? 4.5 : 11) && !this.m.place && !this.sports.concours && !this.sports.enCombat) return id;
    }
    return null;
  }

  majJoueur(dt) {
    const court = this.monCourt();
    this.hud(court);
    if (!court) { this.charge = null; this.anneau.visible = false; return; }
    if (tutoSportAFaire("raquettes") && !this.tutoMontre && !this.m.ui.panneauOuvert) { this.tutoMontre = true; this.tutoriel(); }
    const r = this.vues[court];
    // ou la balle va retomber de mon cote : un anneau jaune
    this.anneau.visible = false;
    const S = this.sims[court];
    const cote = this.equipeDe(this.moi(), r);
    if (cote !== undefined && r.balle.etat === "jeu" && S?.avenir) {
      const s = (performance.now() - S.tLocal) / 1000;
      const e = S.avenir.find((x) => x.type === "rebond" && x.t > s && x.cote === cote);
      if (e) { this.anneau.visible = true; this.anneau.position.set(e.x, (Rally.SPORTS[r.sport].table ? Rally.SPORTS[r.sport].sol : 0) + 0.04, e.z); this.anneau.scale.setScalar(1 + 0.1 * Math.sin(performance.now() / 120)); }
    }
    this.majAttente(court, dt);
    if (this.charge !== null) this.elJauge?.style.setProperty("--p", this.chargeVal().toFixed(3));
    this.elFoot?.classList.toggle("charge", this.charge !== null);
    this.majCommandes(court);
    void dt;
  }

  // Le point de frappe ideal de la balle qui vient vers nous : en haut du rebond chez nous (si ce sommet est loin derriere la
  // ligne de fond, on la prend plus tot, en montant, a 1,5 m derriere la ligne) ; au volley, quand elle redescend, avant le sol.
  // Calcule une fois par frappe, sur une copie de la simulation.
  pointIdeal(court) {
    const r = this.vues[court];
    const S = this.sims[court];
    const cote = this.equipeDe(this.moi(), r);
    if (!S?.frappe || cote === undefined || r.balle.etat !== "jeu" || S.frappe.par === this.moi()) return null;
    if (S.ideal?.frappe === S.frappe) return S.ideal.point;
    const sp = Rally.SPORTS[r.sport];
    const D = Rally.COURTS[court];
    const sim = Rally.depart(r.sport, D, S.frappe);
    const H = 1.5;                                                               // (volley)
    const loin = (x) => Math.abs(x - D.cx) > sp.L + (sp.table ? 0.6 : 1.5);     // trop loin derriere la ligne de fond
    let point = null;
    let rebond = null;
    let montee = null;                                                           // le dernier point du rebond pas trop loin
    for (let t = 0.02; t < 4 && !sim.arrete; t += 0.02) {
      Rally.avancer(sim, t);
      if (Rally.cote(D, sim.x) !== cote) continue;
      if (sp.regle === "volee") { if (sim.vy < 0 && sim.y < H) { point = { x: sim.x, z: sim.z, t }; break; } continue; }
      if (!rebond) { rebond = sim.evenements.find((e) => e.type === "rebond" && e.cote === cote) || null; continue; }
      if (!loin(sim.x)) montee = { x: sim.x, z: sim.z, t };
      if (sim.vy <= 0) { point = loin(sim.x) && montee ? montee : { x: sim.x, z: sim.z, t }; break; }   // le sommet du rebond
    }
    if (!point && montee) point = montee;
    if (!point && rebond) point = { x: rebond.x, z: rebond.z, t: rebond.t };
    S.ideal = { frappe: S.frappe, point };
    return point;
  }

  // Le coup demande trop tot part des que la balle est bien placee (ou au dernier moment, si elle nous depasse) ; pendant
  // qu'on prepare un coup (touche maintenue ou coup en attente), l'avatar glisse vers le point de frappe ideal.
  majAttente(court, dt) {
    const a = this.attente;
    const c = this.m.controles;
    const r = this.vues[court];
    if (a && (a.court !== court || performance.now() > a.jusqua || r?.balle.etat !== "jeu")) {
      if (r?.balle.etat === "jeu" && performance.now() > a.jusqua) this.m.ui.toast("Trop loin de la balle", "Suivez l’anneau jaune : il montre où elle rebondit.", 900);
      this.attente = null;
    }
    if (this.attente) {
      const sp = Rally.SPORTS[r.sport];
      const p = this.position(court);
      if (p) {
        const d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
        const s = this.attente;
        const bien = d < sp.reach * 0.7 && p.y < sp.reachH + Math.max(0, c.y);
        const sEnVa = s.dAvant !== undefined && d > s.dAvant && d < sp.reach + 0.3;   // la balle nous depasse : maintenant ou jamais
        s.dAvant = d;
        if (bien || sEnVa) { this.attente = null; this.frapper(court, s.type, s.charge, false); }
      }
    }
    if (this.charge === null && !this.attente) return;
    const P = this.pointIdeal(court);
    if (!P) return;
    const dx = P.x - c.pos.x;
    const dz = P.z - c.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.35 || d > 4.5) return;
    const pas = Math.min(d - 0.3, AIMANT * dt);
    this.m.monde.collisions.deplacer(c.pos, (dx / d) * pas, (dz / d) * pas);
  }

  chargeVal() {
    return this.charge === null ? 0 : Math.min(1, (performance.now() - this.charge.debut) / CHARGE_MS);
  }

  // ------------------------------------------------------------------ frapper
  // type : drive / lob / amorti / smash / service (tennis, ping-pong) ; attaque / passe / reception (volley)
  frapper(court, type, charge, attendre = true) {
    const r = this.vues[court];
    const cote = this.equipeDe(this.moi(), r);
    if (cote === undefined || !r.match) return;
    const sp = Rally.SPORTS[r.sport];
    const c = this.m.controles;
    const D = Rally.COURTS[court];
    const B = r.balle;
    let de;
    let service = false;
    let qualite = null;
    if (B.etat === "service") {
      if (B.tenuPar !== this.moi()) { this.m.ui.toast("Ce n’est pas à vous de servir.", "", 1100); return; }
      service = true;
      de = { x: c.pos.x, y: sp.table ? sp.sol + 0.3 : 2.1, z: c.pos.z };
      type = sp.regle === "volee" ? "attaque" : "service";
    } else if (B.etat === "jeu") {
      const p = this.position(court);
      if (!p) return;
      de = { x: p.x, y: p.y, z: p.z };
      const d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
      const horsPortee = d > sp.reach + 0.4 || de.y > sp.reachH + Math.max(0, c.y) + 0.3;
      // la balle vient vers nous mais n'est pas encore a portee : le coup est garde et partira a son arrivee
      if (horsPortee && attendre && (r.balle.dernierCote !== cote || (sp.regle === "volee" && r.balle.dernierId !== this.moi()))) { this.attente = { court, type, charge, jusqua: performance.now() + ATTENTE_MS }; return; }
      if (d > sp.reach + 0.4) { this.m.ui.toast("Trop loin du ballon", "Courez vers lui, l’anneau jaune montre où il rebondit.", 900); return; }
      if (de.y > sp.reachH + Math.max(0, c.y) + 0.3) { this.m.ui.toast("Trop haut", "", 700); return; }
      if (type === "smash" && de.y < sp.sol + 1.4) type = "drive";
      // la qualite du contact : bien place (balle pres du corps), le coup est precis ; etire au bout du bras, il l'est moins
      qualite = d < sp.reach * 0.55 ? "vert" : d > sp.reach * 0.95 ? "rouge" : "jaune";
    } else return;
    const e = c.entree();
    const lateral = e.n > 0.3 ? Math.max(-1, Math.min(1, e.z)) : 0;
    const bruit = gauss() * (0.04 + 0.1 * charge * charge) * (qualite === "vert" ? 0.4 : qualite === "rouge" ? 1.6 : 1);
    if (qualite === "vert") retourTiming(this.m, "vert", "PARFAIT");
    else if (qualite === "rouge") retourTiming(this.m, "rouge", "ÉTIRÉ", "Placez-vous mieux : le coup sera plus précis");
    const { frappe } = Rally.viser(r.sport, D, cote, de, type, charge, lateral + bruit);
    if (!frappe) return;
    const q = { x: r2(frappe.x), y: r2(frappe.y), z: r2(frappe.z), vx: r2(frappe.vx), vy: r2(frappe.vy), vz: r2(frappe.vz) };
    this.derniereFrappe = performance.now();
    // notre propre prevision : on ne retourne pas en arriere si le serveur est d'accord
    const S = this.sims[court] || (this.sims[court] = {});
    S.t0 = -1;
    S.frappe = { ...q, t0: Date.now(), par: this.moi(), cote };
    S.sport = r.sport;
    S.sim = Rally.depart(r.sport, D, q);
    S.tLocal = performance.now();
    S.vus = 0;
    S.avenir = Rally.avancer(Rally.depart(r.sport, D, q), 10).evenements;
    r.balle = { ...r.balle, etat: "jeu", frappe: S.frappe, dernierCote: cote };
    c.rot = Math.atan2(q.vx, q.vz);
    this.m.joueur.geste(type === "smash" || type === "attaque" ? "smash" : "swing", this.m.t, 0.45);
    this.m.reseau.envoyer({ t: "geste", geste: type === "smash" || type === "attaque" ? "smash" : "swing" });
    this.m.reseau.envoyer({ t: "rally", court, action: "frappe", ...q });
    this.sonFrappe(r, S.frappe);
    if (charge > 0.7) { vibrer(20); this.m.secousse?.choc(0.03, 0.12); }
    void service;
  }

  // ------------------------------------------------------------------ commandes
  situation(court) {
    const r = this.vues[court];
    if (!r) return "aucune";
    const cote = this.equipeDe(this.moi(), r);
    if (cote === undefined) return "spectateur";
    if (!r.match) return "attente";
    if (r.balle.etat === "service") return r.balle.tenuPar === this.moi() ? "service" : "recoit";
    return "jeu";
  }

  boutonA(bas) {
    const court = this.monCourt();
    if (!court) return false;
    const s = this.situation(court);
    if (s !== "service" && s !== "jeu") return false;
    if (bas) this.charge = { debut: performance.now(), court };
    else if (this.charge) {
      const ch = this.chargeVal();
      this.frapper(this.charge.court, "drive", ch);
      this.charge = null;
    }
    return true;
  }

  boutonType(type) {
    const court = this.monCourt();
    if (!court) return false;
    const s = this.situation(court);
    if (s !== "jeu" && s !== "service") return false;
    this.frapper(court, type, type === "smash" || type === "attaque" ? 0.8 : 0.5);
    return true;
  }

  types(court) {
    const r = this.vues[court];
    return r?.sport === "volley" ? { b: ["passe", "Passe", "🙌"], x: ["reception", "Réception", "🤲"], y: ["attaque", "Attaque", "💥"], a: "Frappe" }
      : { b: ["lob", "Lob", "⤴"], x: ["amorti", "Amorti", "🤏"], y: ["smash", "Smash", "💥"], a: r?.sport === "ping" ? "Coup" : "Frappe" };
  }

  touche(e, bas) {
    if (!this.elFoot || e.target.closest?.("input, textarea, select") || this.m.ui.panneauOuvert || this.sports.concours) return;
    const k = e.key.toLowerCase();
    if (!" fgl".includes(k) || k.length !== 1) return;
    const court = this.monCourt();
    if (!court) return;
    const T = this.types(court);
    const pris = k === " " ? this.boutonA(bas) : bas && !e.repeat && this.boutonType(k === "f" ? T.b[0] : k === "g" ? T.x[0] : T.y[0]);
    if (pris || (k === " " && this.situation(court) !== "attente")) { e.preventDefault(); if (k === " ") e.stopImmediatePropagation(); }
  }

  manette(g) {
    if (!this.elFoot || this.m.ui.panneauOuvert || this.sports.concours) return false;
    const court = this.monCourt();
    if (!court) return false;
    const T = this.types(court);
    if (g.appuis.has("a")) this.boutonA(true);
    if (!g.tenus.has("a") && this.manetteA) this.boutonA(false);
    this.manetteA = g.tenus.has("a");
    // disposition des jeux de tennis : Y lob, B amorti (coupe), X smash ; classique : B lob, X amorti, Y smash
    const pro = Disposition.pro();
    if (g.appuis.has("b")) this.boutonType(pro ? T.x[0] : T.b[0]);
    if (g.appuis.has("x")) this.boutonType(pro ? T.y[0] : T.x[0]);
    if (g.appuis.has("y")) this.boutonType(pro ? T.b[0] : T.y[0]);
    return true;
  }

  majCommandes(court) {
    if (!this.cmd) return;
    const T = this.types(court);
    const s = this.situation(court);
    const actif = s === "jeu" || s === "service";
    this.cmd.maj("a", { icone: Rally.SPORTS[this.vues[court].sport].emoji, libelle: s === "service" ? "Servir" : T.a, actif, charge: this.chargeVal() });
    this.cmd.maj("b", { icone: T.b[2], libelle: T.b[1], actif: s === "jeu", cache: s === "service" });
    this.cmd.maj("x", { icone: T.x[2], libelle: T.x[1], actif: s === "jeu", cache: s === "service" });
    this.cmd.maj("y", { icone: T.y[2], libelle: T.y[1], actif: s === "jeu", cache: s === "service" });
  }

  tutoriel() {
    const tel = this.m.telephone;
    tutoSport(this.m, "raquettes", "Tennis, volley, ping-pong", [
      ["🎾", "Trois sports, un court", "Le terrain de mini-foot devient un court de tennis ou de volley (menu ⚽ → « Autre sport »), la table de ping-pong est dans le jardin, à l’ouest. Choisissez votre côté ; un joueur de chaque côté suffit pour lancer le match."],
      ["🏓", "Servir et renvoyer", tel
        ? "« Servir / Frappe » : maintenez pour la puissance, relâchez. Poussez le joystick à gauche ou à droite pour viser. Un anneau jaune montre où la balle va rebondir de votre côté. Frappez en avance : le coup part tout seul quand la balle arrive, et vous glissez vers le bon endroit. Lob, amorti, smash : les trois autres boutons. Manette : A frappe, Y lob, B amorti, X smash."
        : "Espace (maintenu) : frappe, plus fort en tenant ; Q / D visent à gauche ou à droite. F lob, G amorti, L smash. Un anneau jaune montre où la balle rebondit de votre côté. Frappez en avance : le coup part tout seul quand la balle arrive, et vous glissez vers le bon endroit. Balle près du corps : PARFAIT ; au bout du bras : ÉTIRÉ. Au ping-pong, le service rebondit d’abord chez vous."],
      ["📏", "Les règles", "Tennis et ping-pong : la balle doit passer le filet, retomber dans le camp adverse, et l’adversaire doit la renvoyer avant le 2e rebond. Volley : la balle ne doit jamais toucher votre sol ; trois touches par équipe au plus, jamais le même joueur deux fois de suite. Le match se joue en 7 points au tennis, 11 au volley et au ping-pong, avec deux points d’écart."],
    ]);
  }

  // ------------------------------------------------------------------ le tableau
  hud(court) {
    const m = this.m;
    if (!court) {
      if (this.elFoot) {
        this.elFoot.remove(); this.elMenu?.remove(); this.cmd?.retirer(); this.elJauge?.remove(); this.elAide?.remove();
        this.elFoot = this.elMenu = this.cmd = this.elJauge = this.elAide = null;
        this.court = null;
      }
      return;
    }
    if (this.elFoot && this.court === court) return;
    if (this.elFoot) this.hud(null);
    this.court = court;
    this.elScore = h("b", { class: "score-foot" });
    this.elRoles = h("div", { class: "rangee roles-foot" });
    this.elFoot = h("div", { class: "hud-foot hud-rally" }, this.elScore,
      h("button", { class: "foot-menu-btn", type: "button", "aria-label": "Menu", texte: Rally.SPORTS[this.vues[court].sport].emoji, onclick: () => this.elMenu.classList.toggle("ouvert") }));
    this.elMenu = h("div", { class: "menu-foot menu-rally" }, this.elRoles);
    this.elJauge = h("div", { class: "jauge-foot" }, h("i", { class: "plein" }), h("small", { texte: "Puissance · visez avec le joystick" }));
    m.ui.hud.append(this.elFoot, this.elMenu, this.elJauge);
    if (m.telephone) {
      this.cmd = new Commandes(m.ui.hud, [
        { id: "a", icone: "🎾", libelle: "Frappe", taille: "gros", bas: () => this.boutonA(true), haut: () => this.boutonA(false) },
        { id: "b", icone: "⤴", libelle: "Lob", taille: "moyen", bas: () => this.boutonType(this.types(court).b[0]) },
        { id: "x", icone: "🤏", libelle: "Amorti", taille: "moyen", bas: () => this.boutonType(this.types(court).x[0]) },
        { id: "y", icone: "💥", libelle: "Smash", taille: "moyen", bas: () => this.boutonType(this.types(court).y[0]) },
      ], "cmd-foot cmd-basket");
    } else {
      this.elAide = h("div", { class: "aide-touches" }, h("small", { texte: "Espace frappe (maintenu = plus fort) · Q / D visent · F lob (volley : passe) · G amorti (réception) · L smash (attaque)" }));
      m.ui.hud.append(this.elAide);
    }
    this.dessiner(true);
  }

  dessiner(roles) {
    if (!this.elFoot || !this.court) return;
    const r = this.vues[this.court];
    if (!r) return;
    const sp = Rally.SPORTS[r.sport];
    if (!sp) return;
    const cote = this.equipeDe(this.moi(), r);
    const sc = r.match?.score;
    const etat = r.match ? (r.balle.etat === "service" ? ` · ${r.balle.tenuPar === this.moi() ? "à vous de servir" : "service"}` : "") : " · pas de match";
    this.elScore.textContent = `${sp.emoji} ${sp.nom} · Ouest ${sc ? sc[0] : 0} – ${sc ? sc[1] : 0} Est${etat}`;
    this.elFoot.classList.toggle("en-jeu", cote !== undefined);
    if (!roles) return;
    const envoyer = (action, extra = {}) => this.m.reseau.envoyer({ t: "rally", court: this.court, action, ...extra });
    const b = [];
    if (this.court === "terrain") {
      b.push(h("div", { class: "format-foot" }, ...["foot", "volley", "tennis"].map((s) => h("button", { class: `b petit${r.sport === s ? " actif" : ""}`, type: "button", "aria-pressed": String(r.sport === s), texte: `${s === "foot" ? "⚽ Foot" : `${Rally.SPORTS[s].emoji} ${Rally.SPORTS[s].nom}`}`, onclick: () => envoyer("sport", { sport: s }) }))));
    }
    for (const k of [0, 1]) b.push(h("button", { class: `b equipe${cote === k ? " actif" : ""}`, type: "button", style: { "--e": EQUIPES[k].couleur }, "aria-pressed": String(cote === k), texte: `👕 ${EQUIPES[k].nom}`, onclick: () => envoyer("cote", { cote: cote === k ? -1 : k }) }));
    if (!r.match) {
      b.push(h("div", { class: "format-foot" }, ...sp.tailles.map((n) => h("button", { class: `b petit${r.taille === n ? " actif" : ""}`, type: "button", "aria-pressed": String(r.taille === n), texte: `${n}v${n}`, onclick: () => envoyer("mode", { taille: n }) }))));
      b.push(h("button", { class: "b b-plein", type: "button", texte: "▶ Match", onclick: () => { this.elMenu.classList.remove("ouvert"); envoyer("match"); } }));
    }
    b.push(h("button", { class: "b", type: "button", texte: Sons.coupe() ? "🔇 Son coupé" : "🔊 Son", onclick: () => { Sons.basculer(); this.dessiner(true); } }));
    b.push(h("button", { class: "b", type: "button", texte: Disposition.libelle(), onclick: () => { Disposition.basculer(); this.dessiner(true); } }));
    b.push(h("button", { class: "b", type: "button", texte: "❓ Aide", onclick: () => { this.elMenu.classList.remove("ouvert"); this.tutoriel(); } }));
    this.elRoles.replaceChildren(...b);
  }
}
