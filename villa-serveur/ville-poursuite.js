// La POURSUITE facon GTA (cote serveur) : niveau de recherche (1 a 5 etoiles), voitures de police PNJ qui suivent les rues,
// controle, manoeuvre PIT, barrage, herses, helicoptere, camions d'intervention, vraies balles (temps de vol), degats des
// vehicules (pneus, fumee, flammes, explosion), issues BUSTED / ECHAPPE. Les regles partagees sont dans lib/jeux/poursuite.js.
//
// Les policiers PNJ sont des personnages-DECOR : ils n'existent que dans `this.pour` (memoire), jamais dans `this.etats` (la
// liste des joueurs), ni dans les classements, ni dans la discussion. Rien d'important n'est en memoire seule : les etoiles,
// les butins et les parties de cache sont dans `this.actions` (garde au stockage) ; les unites se redeploient toutes seules
// apres un reveil. Le calcul tourne a 10 Hz, SEULEMENT tant que quelqu'un est recherche (sinon aucune minuterie).
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as P from "../lib/jeux/poursuite.js";
import * as A from "../lib/jeux/armes.js";
import * as Ch from "../lib/jeux/chocs.js";

const PAS_MS = 100;
const DEPART_GRACE_MS = 25000;                    // une coupure de reseau en pleine poursuite : on a ce temps pour revenir
const TYPE_DE_CODE = Vie.TYPE_DE_CODE;
const VOITURE = (a) => a === 21 || Vie.estVoiture(TYPE_DE_CODE[a]);         // au volant d'une voiture ou d'une moto (pas un aeronef)
const r1 = (n) => Math.round(n * 10) / 10;
const norme = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const GRANDEUR = { voiture: 2.2, camion: 2.9, helico: 0, barrage: 2.2, herse: 0 };

export function installerPoursuite(Villa) {
  const PR = Villa.prototype;

  PR.pourEtat = function () {
    if (!this.pour) this.pour = { unites: new Map(), balles: [], suivant: 1, suivantBalle: 1, timer: null, t: 0, dernierSpawn: 0, radio: new Map(), stats: { pas: 0, total: 0, max: 0, balles: 0 }, herseUsees: new Set() };
    return this.pour;
  };
  PR.nuit = function () { return 1 - V.lumiereDuJour(V.heureVille()); };

  // ------------------------------------------------------------------ les crimes -> les etoiles
  PR.crime = function (id, type, texte) {
    const a = this.act(id);
    const v = this.vieDe(id);
    if (!v || this.enPrison(id)) return;
    // un policier en service qui percute pendant une poursuite n'est pas un delinquant ; un vol, une fuite, un tir sur ses collegues, si
    if (this.policierEnService(id) && (type === "collision" || type === "police")) return;
    const avant = a.recherche;
    const apres = P.etoilesApres(avant, type);
    if (apres === avant) { a.vuDernier = Date.now(); return; }
    a.recherche = apres;
    a.arme = true;
    if (!avant) { a.debutPoursuite = Date.now(); a.argentAvant = v.argent; a.vuDernier = Date.now() + 6000; a.loinDepuis = 0; a.controle = null; a.fuiteFaite = false; }
    a.vuDernier = Math.max(a.vuDernier || 0, Date.now());
    this.diffuserStatuts();
    this.envoyerA(id, { t: "police", type: "etoiles", etoiles: apres, avant, raison: texte || type });
    this.envoyerMonEtat(id);
    this.garderActions();
    this.assurerPoursuite();
  };
  // une voiture volee : la police n'est prevenue que s'il y a un temoin (un policier joueur en service a moins de 120 m, ou le proprietaire en ligne)
  PR.crimeVol = function (moi, proprio) {
    if (moi.role === "admin" && !this.env?.MODE_ESSAI) return;
    const temoinPolice = this.policiers().some((p) => p.id !== moi.id && Math.hypot(p.x - moi.x, p.z - moi.z) < 120);      // (un policier n'est pas son propre temoin)
    const temoinProprio = proprio && proprio !== moi.id && this.etats.has(proprio);
    if (temoinPolice || temoinProprio) this.crime(moi.id, "vol", "Vol de voiture");
  };

  // ------------------------------------------------------------------ l'etat du vehicule conduit (barre de vie, pneus)
  PR.vehiculeDe = function (moi) {
    const a = this.act(moi.id);
    const type = VOITURE(moi.a) ? TYPE_DE_CODE[moi.a] || "woro" : null;
    if (!type) { a.veh = null; return null; }
    if (!a.veh || a.veh.type !== type) {
      const v = this.vieDe(moi.id);
      const mien = this.vehiculesDe(moi.id).includes(type) && !moi.vol;
      a.veh = { type, pv: mien ? 100 - Math.min(100, (v?.degats?.[type]) || 0) : 100, pneus: 0, mien };
      if (a.recherche > 0) this.envoyerEtatVehicule(moi.id);
    }
    return a.veh;
  };
  PR.envoyerEtatVehicule = function (id) {
    const a = this.act(id);
    if (!a.veh) return;
    this.envoyerA(id, { t: "police", type: "vehicule", pv: Math.round(a.veh.pv), pneus: a.veh.pneus, etat: P.etatVehicule(100 - a.veh.pv) });
  };
  // reparation (garage) : la barre de vie remonte, les pneus sont changes
  PR.reparerVehicule = function (id, type) {
    const a = this.actions?.get(id);
    if (a?.veh && (!type || a.veh.type === type)) { a.veh.pv = 100; a.veh.pneus = 0; this.envoyerEtatVehicule(id); }
  };
  PR.degatsVehicule = function (cible, pts, { pneus = 0, de = "" } = {}) {
    const a = this.act(cible.id);
    const veh = this.vehiculeDe(cible);
    if (!veh) return false;
    veh.pv = Math.max(a.immortel && this.env?.MODE_ESSAI ? 6 : 0, veh.pv - pts);
    if (pneus) veh.pneus = Math.min(P.PNEUS_MAX, veh.pneus + pneus);
    if (veh.mien && pts > 0) this.abimer(cible.id, veh.type, pts).catch(() => {});
    a.dernierDegat = Date.now();
    this.envoyerEtatVehicule(cible.id);
    if (veh.pv <= 0) this.explosion(cible, de);
    return true;
  };
  // le vehicule explose : le conducteur est ejecte (secoue, jamais blesse pour de vrai), le vehicule disparait
  PR.explosion = function (cible, de) {
    const a = this.act(cible.id);
    const veh = a.veh;
    if (!veh || veh.explose) return;
    veh.explose = true;
    this.diffuserPres(cible.x, cible.z, 220, { t: "police", type: "explosion", x: r1(cible.x), z: r1(cible.z), id: cible.id });
    this.envoyerA(cible.id, { t: "police", type: "detruit", type_vehicule: veh.type, dir: r1(cible.r || 0) });
    // un vehicule a soi retourne au garage en epave : la reparation est payante (comme un choc violent)
    if (veh.mien) this.abimer(cible.id, veh.type, 100).catch(() => {});
    this.garees().delete(`p${cible.id}`);
    this.diffuserGarees?.();
    cible.volant = null;
    a.veh = null;
    a.pv = Math.max(8, a.pv - 30);
    this.envoyerMonEtat(cible.id);
    void de;
  };

  // ------------------------------------------------------------------ la minuterie a 10 Hz (seulement s'il y a des recherches)
  PR.recherchesEnLigne = function () {
    const liste = [];
    if (!this.actions) return liste;
    for (const [id, a] of this.actions) {
      if (a.recherche <= 0 || a.partiLe) continue;
      const e = this.etats.get(id);
      if (e && V.dansZone(e.x, e.z) && !this.enPrison(id)) liste.push(e);
    }
    return liste;
  };
  PR.assurerPoursuite = function () {
    const S = this.pourEtat();
    if (S.timer) return;
    if (!this.recherchesEnLigne().length) return;
    S.t = Date.now();
    const boucle = () => {
      S.timer = null;
      let encore = false;
      try { encore = this.tickPoursuite(); } catch (e) { console.error("poursuite", e?.message, e?.stack?.split("\n")[1]); encore = false; this.viderPoursuite(); }
      if (encore) S.timer = setTimeout(boucle, PAS_MS);
    };
    S.timer = setTimeout(boucle, PAS_MS);
  };
  PR.viderPoursuite = function () {
    const S = this.pourEtat();
    S.unites.clear(); S.balles.length = 0; S.herseUsees.clear();
  };

  PR.radio = function (cle, texte, cibles) {
    const S = this.pourEtat();
    const t = Date.now();
    if (t - (S.radio.get(cle) || 0) < 6000) return;
    S.radio.set(cle, t);
    const ids = new Set(cibles.map((e) => e.id));
    for (const p of this.policiers()) ids.add(p.id);
    for (const id of ids) this.envoyerA(id, { t: "police", type: "radio", texte, quand: t });
  };

  // ------------------------------------------------------------------ le tick
  PR.tickPoursuite = function () {
    const S = this.pourEtat();
    const debut = performance.now();
    const maintenant = Date.now();
    const dt = Math.min(0.25, Math.max(0.02, (maintenant - S.t) / 1000));
    S.t = maintenant;
    const cibles = this.recherchesEnLigne();
    if (!cibles.length && !S.unites.size && !S.balles.length) return false;
    const nuit = this.nuit();
    const policiers = this.policiers();
    // ---- les unites : deploiement, retrait
    const maxEtoiles = cibles.reduce((m, e) => Math.max(m, this.act(e.id).recherche), 0);
    if (cibles.length) this.deployer(cibles, maxEtoiles, policiers.length, maintenant);
    else {
      // plus personne n'est recherche : tout se disperse (les voitures s'eloignent, les obstacles sont enleves) en quelques secondes
      for (const u of S.unites.values()) {
        if (u.mode !== "retrait") { u.mode = "retrait"; u.finRetrait = maintenant; }
        if (u.fin) u.fin = Math.min(u.fin, maintenant + 800);
        if (!u.fin) u.fin = maintenant + 1500;
      }
    }
    // ---- la vue des policiers (joueurs et PNJ) sur chaque recherche
    const voyeurs = [...S.unites.values()].filter((u) => u.kind === "voiture" || u.kind === "camion" || u.kind === "helico");
    const joueursVoyeurs = policiers.map((p) => ({ x: p.x, z: p.z, rot: p.r, kind: "joueur" }));
    const sorties = [];
    for (const e of cibles) {
      const a = this.act(e.id);
      const veh = this.vehiculeDe(e);
      const vu = [...voyeurs, ...joueursVoyeurs].some((u) => P.voitDepuis(u, e, nuit, this.pv));
      const l = V.versLocal(e.x, e.z);
      if (vu) {
        if (!a.vuDernier || maintenant - a.vuDernier > 2500) { const dir = P.pointCardinal(e.r || 0); this.radio("vu" + e.id, P.RADIO.vu(P.nomRue(l.x, l.z, this.pv), dir), [e]); }
        a.vuDernier = maintenant;
        a.vuPos = { x: e.x, z: e.z, r: e.r, vit: e.vit || 0 };
      }
      a.vu = vu;
      // ---- plonger, se cacher dans un garage
      if (P.dansEau(l.x, l.z, this.pv) && e.a < 21) {
        if (!a.eauDepuis) a.eauDepuis = maintenant;
        if (maintenant - a.eauDepuis > P.EAU_MS && !this.estKO(e.id)) { this.echappe(e, "eau"); continue; }
      } else a.eauDepuis = 0;
      if (P.dansGarage(l.x, l.z, this.pv) && !this.unitePres(e, 14)) { this.echappe(e, "garage"); continue; }
      // ---- l'hibernation ou la distance : la police perd la trace
      const reste = P.CACHE_MS * (this.env?.MODE_ESSAI ? 0.5 : 1) - (maintenant - (a.vuDernier || maintenant));
      if (!vu && reste <= 0 && !this.estKO(e.id) && !(a.sansArret && this.env?.MODE_ESSAI)) { this.echappe(e, "cache"); continue; }
      // ---- le controle (une seule fois, pour un petit delit)
      if (!a.sansArret && !this.controle(e, a, maintenant, vu)) continue;
      // ---- l'arret : a l'arret, coince par la police
      if (!this.estKO(e.id) && this.coince(e, a, maintenant)) continue;
      a.pv = Math.max(0, a.pv);
      // ---- ce que le joueur recherche voit de lui-meme (4 fois par seconde)
      if (maintenant - (a.dernierEnvoi || 0) > 230) {
        a.dernierEnvoi = maintenant;
        sorties.push([e.id, { t: "police", type: "recherche", etoiles: a.recherche, vu, cache: vu ? 0 : Math.max(0, Math.min(P.CACHE_MS, Math.round(reste))), controle: a.controle ? Math.max(0, a.controle.fin - maintenant) : 0, pneus: veh?.pneus || 0, pv: veh ? Math.round(veh.pv) : null }]);
      }
    }
    // ---- bouger les unites
    try { S.obst = this.obstaclesPoursuite(); } catch (e) { S.obst = null; console.error("obstacles", e?.message); }
    for (const u of [...S.unites.values()]) this.bougerUnite(u, dt, cibles, maintenant);
    this.separer();
    // ---- les balles
    this.avancerBalles(dt, cibles, maintenant);
    // ---- diffusion : aux recherches, aux policiers joueurs et a ceux qui sont tout pres
    if (S.unites.size) {
      const u = [...S.unites.values()].map((x) => [x.id, x.kind === "voiture" ? 0 : x.kind === "camion" ? 1 : x.kind === "helico" ? 2 : x.kind === "barrage" ? 3 : 4, r1(x.x), r1(x.z), Math.round(x.rot * 100) / 100, r1(x.v), Math.round(x.pv), x.mode === "retrait" ? 1 : x.mode === "pit" ? 2 : x.mode === "stop" ? 3 : 0]);
      const texte = JSON.stringify({ t: "police", type: "unites", n: S.stats.pas, u });
      const ids = new Set(cibles.map((e) => e.id));
      for (const p of policiers) ids.add(p.id);
      for (const e of this.etats.values()) if (!ids.has(e.id) && u.some((x) => Math.abs(x[2] - e.x) < 200 && Math.abs(x[3] - e.z) < 200)) ids.add(e.id);
      for (const id of ids) for (const ws of this.ctx.getWebSockets(String(id))) this.envoyer(ws, texte);
    }
    for (const [id, m] of sorties) this.envoyerA(id, m);
    const cout = performance.now() - debut;
    S.stats.pas++; S.stats.total += cout; S.stats.max = Math.max(S.stats.max, cout);
    return true;
  };

  PR.unitePres = function (e, rayon) {
    for (const u of this.pourEtat().unites.values()) if ((u.kind === "voiture" || u.kind === "camion") && Math.hypot(u.x - e.x, u.z - e.z) < rayon) return true;
    return false;
  };

  // ------------------------------------------------------------------ deploiement
  PR.deployer = function (cibles, etoiles, nbPoliciers, maintenant) {
    const S = this.pourEtat();
    if (!P.POLICE_PNJ) return;                       // pas de police PNJ : aucune unite n'est deployee
    const besoin = P.unitesNecessaires(etoiles, nbPoliciers);
    const d = P.DEPLOIEMENT[etoiles];
    const extra = Math.min(2, Math.max(0, cibles.length - 1));          // plusieurs recherches : un peu plus de monde
    const voulu = { voiture: Math.min(6, besoin.voitures + (besoin.voitures ? extra : 0)), camion: besoin.camions, helico: besoin.helico };
    const compte = (k) => [...S.unites.values()].filter((u) => u.kind === k && u.mode !== "retrait").length;
    const total = S.unites.size;
    // trop d'unites (des policiers joueurs sont arrives, ou le niveau a baisse) : les extras se retirent
    for (const k of ["voiture", "camion", "helico"]) {
      const trop = compte(k) - (k === "helico" ? (voulu.helico ? 1 : 0) : voulu[k]);
      if (trop > 0) {
        if (nbPoliciers > 0 && k === "voiture") this.radio("retrait", P.RADIO.retrait(), cibles);
        for (const u of [...S.unites.values()].filter((x) => x.kind === k && x.mode !== "retrait").slice(0, trop)) { u.mode = "retrait"; u.finRetrait = maintenant + 14000; }
      }
    }
    if (total >= P.MAX_UNITES || maintenant - S.dernierSpawn < 1200) return;
    const cible = cibles[0];
    const quoi = compte("voiture") < Math.min(2, voulu.voiture) ? "voiture" : voulu.helico && !compte("helico") ? "helico" : compte("camion") < voulu.camion ? "camion" : compte("voiture") < voulu.voiture ? "voiture" : null;
    if (quoi) {
      // un carrefour loin du joueur (hors de vue), sinon le plus eloigne
      const lc = V.versLocal(cible.x, cible.z);
      let meilleur = null; let md = -1;
      for (const n of P.grapheDe(this.pv).noeuds) {
        const dd = Math.hypot(n.x - lc.x, n.z - lc.z);
        if (dd < 110 || dd > 300) continue;
        const sc = -Math.abs(dd - 150) + Math.random() * 45;
        if (sc > md && !(this.pourEtat().unites.size && [...S.unites.values()].some((u) => Math.hypot(u.x - (n.x + V.OX), u.z - (n.z + V.OZ)) < 14))) { md = sc; meilleur = n; }
      }
      if (!meilleur) meilleur = P.grapheDe(this.pv).noeuds[P.noeudProche(lc.x, lc.z, this.pv)];
      const w = V.versMonde(meilleur.x, meilleur.z);
      S.dernierSpawn = maintenant;
      const u = { id: S.suivant++, kind: quoi, x: w.x, z: w.z, rot: Math.atan2(cible.x - w.x, cible.z - w.z), v: 0, vmax: d.vmax * (quoi === "camion" ? 0.85 : 1), pv: quoi === "camion" ? 180 : quoi === "helico" ? 999 : 100, mode: "poursuite", cible: cible.id, route: [], ri: 0, tRoute: 0, tTir: maintenant + 1800, tPit: 0, coince: 0, balles: P.BALLE.chargeur, recharge: 0, naissance: maintenant };
      S.unites.set(u.id, u);
      if (quoi === "helico") { u.x = w.x; u.z = w.z; this.radio("helico", P.RADIO.helico(), cibles); }
      if (quoi === "camion") this.radio("camions", P.RADIO.camions(), cibles);
    }
    // barrage et herses : devant le joueur, quand il roule vite sur une chaussee
    if (d.barrage || d.herses) this.poserObstacles(cible, d, cibles, maintenant);
  };

  PR.poserObstacles = function (cible, d, cibles, maintenant) {
    const S = this.pourEtat();
    const a = this.act(cible.id);
    if (!VOITURE(cible.a) || (cible.vit || 0) < 9 || maintenant - (a.dernierObstacle || 0) < 18000) return;
    const lc = V.versLocal(cible.x, cible.z);
    if (!this.pv.surVoie(lc.x, lc.z, 1)) return;
    const cap = Number.isFinite(cible.vx) ? Math.atan2(cible.vx, cible.vz) : cible.r;
    const barrages = [...S.unites.values()].filter((u) => u.kind === "barrage").length;
    const herses = [...S.unites.values()].filter((u) => u.kind === "herse").length;
    const faireHerse = d.herses && herses < P.MAX_HERSES && (barrages >= 2 || !d.barrage || Math.random() < 0.5);
    if (!faireHerse && !(d.barrage && barrages < 2 * P.MAX_BARRAGES && S.unites.size + 2 <= P.MAX_UNITES)) return;
    const dist = faireHerse ? 110 + Math.random() * 40 : 150 + Math.random() * 40;
    const pt = P.devantSurRoute(lc.x, lc.z, cap, dist, this.pv);
    if (Math.hypot(pt.x - lc.x, pt.z - lc.z) < 70) return;
    const w = V.versMonde(pt.x, pt.z);
    const travers = P.capEnTravers(pt.x, pt.z, this.pv);
    a.dernierObstacle = maintenant;
    const fin = maintenant + 28000;
    if (faireHerse) {
      S.unites.set(S.suivant, { id: S.suivant++, kind: "herse", x: w.x, z: w.z, rot: travers + Math.PI / 2, v: 0, pv: 1, mode: "fixe", fin, cible: cible.id });
      this.radio("herse", P.RADIO.herse(P.nomRue(pt.x, pt.z, this.pv)), cibles);
    } else {
      // deux voitures en travers, de part et d'autre de l'axe : la rue est fermee
      const lx = Math.cos(travers); const lz = -Math.sin(travers);
      void lx; void lz;
      const ox = Math.sin(travers + Math.PI / 2) * 2.5; const oz = Math.cos(travers + Math.PI / 2) * 2.5;
      for (const s of [-1, 1]) S.unites.set(S.suivant, { id: S.suivant++, kind: "barrage", x: w.x + ox * s, z: w.z + oz * s, rot: travers, v: 0, pv: 60, mode: "fixe", fin, cible: cible.id });
      this.radio("barrage", P.RADIO.barrage(P.nomRue(pt.x, pt.z, this.pv)), cibles);
    }
  };

  // ------------------------------------------------------------------ le mouvement d'une unite
  PR.bougerUnite = function (u, dt, cibles, maintenant) {
    const S = this.pourEtat();
    if (u.kind === "herse" || u.kind === "barrage") {
      if (u.fin <= maintenant || u.pv <= 0) S.unites.delete(u.id);
      else if (u.kind === "herse") this.testerHerse(u, cibles);
      return;
    }
    if (u.mode === "mort") { u.v *= 0.9; if (maintenant > u.fin) S.unites.delete(u.id); return; }
    const cible = cibles.find((e) => e.id === u.cible) || cibles[0];
    if (u.mode === "retrait") {
      // elle s'eloigne vers le carrefour le plus loin puis disparait
      if (!u.route.length || maintenant - u.tRoute > 3000) { this.itineraire(u, cible ? this.loinDe(cible) : { x: u.x, z: u.z }, maintenant); }
      this.suivre(u, dt, 0.7);
      if (u.fin && maintenant > u.fin) S.unites.delete(u.id);
      else if (!cible || Math.hypot(u.x - cible.x, u.z - cible.z) > 190 || maintenant > (u.finRetrait || 0) + 12000) S.unites.delete(u.id);
      return;
    }
    if (!cible) { S.unites.delete(u.id); return; }
    u.cible = cible.id;
    const a = this.act(cible.id);
    const d = P.DEPLOIEMENT[Math.max(1, a.recherche)];
    const dx = cible.x - u.x; const dz = cible.z - u.z;
    const dist = Math.hypot(dx, dz);
    // l'helicoptere : il suit en vol, le projecteur sur le joueur
    if (u.kind === "helico") {
      const cx = a.vu || maintenant - (a.vuDernier || 0) < 4000 ? cible.x : (a.vuPos?.x ?? cible.x);
      const cz = a.vu || maintenant - (a.vuDernier || 0) < 4000 ? cible.z : (a.vuPos?.z ?? cible.z);
      const ex = cx - u.x; const ez = cz - u.z; const dd = Math.hypot(ex, ez);
      const vise = Math.min(34, dd * 0.7);
      u.v += (vise - u.v) * Math.min(1, dt * 1.6);
      const cap = Math.atan2(ex, ez);
      u.rot += norme(cap - u.rot) * Math.min(1, dt * 1.4);
      if (dd > 3) { u.x += Math.sin(cap) * u.v * dt; u.z += Math.cos(cap) * u.v * dt; }
      return;
    }
    const connu = a.vu || maintenant - (a.vuDernier || 0) < 7000;
    const but = connu ? { x: cible.x + (cible.vx || 0) * 0.5, z: cible.z + (cible.vz || 0) * 0.5 } : (a.vuPos || { x: cible.x, z: cible.z });
    const vc = cible.vit || 0;
    // ---- l'encerclement : quand le suspect est lent et que nous sommes proches, on s'arrete autour de lui
    if (connu && dist < 11 && vc < 4.5) { u.mode = "stop"; u.coince += dt; } else if (u.mode === "stop" && (dist > 16 || vc > 7)) { u.mode = "poursuite"; u.coince = 0; }
    // ---- la manoeuvre PIT : derriere et sur le cote d'un vehicule qui roule vite
    if (d.pit && connu && VOITURE(cible.a) && vc > 8 && dist < 16 && maintenant > u.tPit) {
      const arriere = Math.atan2(u.x - cible.x, u.z - cible.z);
      const ecartArr = Math.abs(norme(arriere - (cible.r + Math.PI)));
      if (ecartArr < 0.9) {
        u.mode = "pit";
        const cote = Math.sign(norme(arriere - (cible.r + Math.PI))) || 1;
        const px = cible.x - Math.sin(cible.r) * 1.8 + Math.cos(cible.r) * 1.15 * -cote;
        const pz = cible.z - Math.cos(cible.r) * 1.8 - Math.sin(cible.r) * 1.15 * -cote;
        const ex = px - u.x; const ez = pz - u.z;
        const cap = Math.atan2(ex, ez);
        u.rot += norme(cap - u.rot) * Math.min(1, dt * 5);
        u.v += (Math.min(u.vmax, vc + 7) - u.v) * Math.min(1, dt * 3);
        this.poser(u, u.x + Math.sin(u.rot) * u.v * dt, u.z + Math.cos(u.rot) * u.v * dt);
        const cx = Math.hypot(u.x - cible.x, u.z - cible.z);
        if (cx < 3.1) {
          u.tPit = maintenant + 7000; u.mode = "poursuite";
          this.envoyerA(cible.id, { t: "police", type: "pit", cote, force: Math.min(1, vc / 30) });
          this.degatsVehicule(cible, 5 + Math.round(vc / 6), { de: "pit" });
          u.pv -= 5;
          this.radio("pit", P.RADIO.pit(), cibles);
        }
        this.tirer_unite(u, cible, a, d, dist, maintenant);
        return;
      } else if (u.mode === "pit") u.mode = "poursuite";
    }
    if (u.mode === "stop") {
      u.v = Math.max(0, u.v - 24 * dt);
      const cap = Math.atan2(dz, dx === 0 ? 0 : dx);
      void cap;
      u.rot += norme(Math.atan2(dx, dz) - u.rot) * Math.min(1, dt * 2);
      this.poser(u, u.x + Math.sin(u.rot) * u.v * dt, u.z + Math.cos(u.rot) * u.v * dt);
      this.tirer_unite(u, cible, a, d, dist, maintenant);
      return;
    }
    // ---- la route : A* sur le graphe des rues, recalculee toutes les 1,2 s
    if (!u.route.length || maintenant - u.tRoute > 1200) this.itineraire(u, but, maintenant);
    // en vue directe sur la meme chaussee : on fonce droit sur lui
    let tx; let tz; let vitesse = u.vmax;
    const lu = V.versLocal(u.x, u.z);
    const direct = connu && dist < 90 && P.ligneDeVue(u.x, u.z, but.x, but.z, this.pv) && this.pv.surVoie(lu.x, lu.z, 2);
    if (direct) { tx = but.x; tz = but.z; if (dist < 40) vitesse = Math.min(vitesse, vc + 10 + dist * 0.35); } else {
      this.suivre(u, dt, 1);
      this.tirer_unite(u, cible, a, d, dist, maintenant);
      return;
    }
    const cap = Math.atan2(tx - u.x, tz - u.z);
    const diff = norme(cap - u.rot);
    const vVise = vitesse * (1 - 0.55 * Math.min(1, Math.abs(diff) / 1.3));
    u.v += (vVise - u.v) * Math.min(1, dt * (vVise > u.v ? 1.6 : 3.4));
    u.rot += Math.max(-1, Math.min(1, diff)) * Math.min(1, dt * (2.4 - Math.min(1.1, u.v / 28)));
    this.avancer(u, dt);
    this.tirer_unite(u, cible, a, d, dist, maintenant);
  };

  PR.itineraire = function (u, but, maintenant) {
    const lu = V.versLocal(u.x, u.z); const lb = V.versLocal(but.x, but.z);
    u.route = P.routeVers(lu.x, lu.z, lb.x, lb.z, this.pv).map((p) => V.versMonde(p.x, p.z));
    u.ri = 0; u.tRoute = maintenant;
  };
  PR.loinDe = function (cible) {
    const lc = V.versLocal(cible.x, cible.z);
    let m = null; let dm = -1;
    for (const n of P.grapheDe(this.pv).noeuds) { const d = Math.hypot(n.x - lc.x, n.z - lc.z); if (d > dm) { dm = d; m = n; } }
    return V.versMonde(m.x, m.z);
  };
  // suit la route (liste de points en coordonnees monde)
  PR.suivre = function (u, dt, fac) {
    let p = u.route[u.ri];
    while (p && Math.hypot(p.x - u.x, p.z - u.z) < 7 && u.ri < u.route.length - 1) { u.ri++; p = u.route[u.ri]; }
    if (!p) { u.v = Math.max(0, u.v - 20 * dt); return; }
    const cap = Math.atan2(p.x - u.x, p.z - u.z);
    const diff = norme(cap - u.rot);
    const proche = Math.hypot(p.x - u.x, p.z - u.z);
    const virage = u.ri < u.route.length - 1 ? 1 - 0.5 * Math.min(1, Math.abs(diff) / 1.2) : Math.min(1, proche / 25);
    const vVise = u.vmax * fac * Math.max(0.2, virage);
    u.v += (vVise - u.v) * Math.min(1, dt * (vVise > u.v ? 1.6 : 3.4));
    u.rot += Math.max(-1.2, Math.min(1.2, diff)) * Math.min(1, dt * (2.6 - Math.min(1.2, u.v / 28)));
    this.avancer(u, dt);
  };
  // L3 : la police ne traverse ni une voiture ni un joueur a pied (boites orientees, voisins a moins de 30 m : lib/jeux/chocs.js)
  PR.poser = function (u, nx, nz) {
    const S = this.pourEtat();
    if (!S.obst) { u.x = nx; u.z = nz; return; }
    u.larg = u.kind === "camion" ? 2.6 : 2.1; u.long = u.kind === "camion" ? 6 : 4.6;
    Ch.poserSansTraverser(u, nx, nz, S.obst);
  };
  // les obstacles du pas : voitures et joueurs a pied (recalcules une fois par pas de 100 ms, pas par unite)
  PR.obstaclesPoursuite = function () {
    const L = [];
    for (const e of this.etats.values()) {
      if (!Number.isFinite(e.x) || !Number.isFinite(e.z) || !V.dansZone(e.x, e.z)) continue;
      const t = TYPE_DE_CODE[e.a];
      if (VOITURE(e.a)) { const moto = Vie.VEHICULES[t]?.sorte === "moto"; L.push(Ch.boite(e.x, e.z, Number(e.r) || 0, moto ? 0.8 : 2.1, moto ? 1.9 : 4.6)); } else if (!e.a) L.push({ forme: "cercle", x: e.x, z: e.z, r: 0.4 });
    }
    return L;
  };

  // avance en restant sur la chaussee (sinon : arret net et nouvel itineraire)
  PR.avancer = function (u, dt) {
    const nx = u.x + Math.sin(u.rot) * u.v * dt; const nz = u.z + Math.cos(u.rot) * u.v * dt;
    const l = V.versLocal(nx, nz);
    if (this.pv.surVoie(l.x, l.z, 1.2)) { this.poser(u, nx, nz); u.bloque = 0; } else {
      u.v *= 0.4; u.bloque = (u.bloque || 0) + dt; u.tRoute = 0;
      if (u.bloque > 2.5) {                         // coincee : elle se replace sur l'axe de la rue
        const s = P.surAxe(V.versLocal(u.x, u.z).x, V.versLocal(u.x, u.z).z, this.pv); const w = V.versMonde(s.x, s.z);
        u.x = w.x; u.z = w.z; u.bloque = 0;
      }
    }
  };
  PR.separer = function () {
    const L = [...this.pourEtat().unites.values()].filter((u) => u.kind === "voiture" || u.kind === "camion");
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const p = L[i]; const q = L[j];
      const dx = q.x - p.x; const dz = q.z - p.z; const d = Math.hypot(dx, dz);
      const mini = 4.4;
      if (d > 0 && d < mini) {
        const k = (mini - d) / 2 / d;
        // (la poussee ne sort jamais une voiture de la chaussee)
        const ok = (u, x, z) => { const l = V.versLocal(x, z); return this.pv.surVoie(l.x, l.z, 1.2); };
        if (ok(p, p.x - dx * k, p.z - dz * k)) { p.x -= dx * k; p.z -= dz * k; }
        if (ok(q, q.x + dx * k, q.z + dz * k)) { q.x += dx * k; q.z += dz * k; }
        p.v *= 0.97; q.v *= 0.97;
      }
    }
  };

  // un policier PNJ tire, facon GTA V : en l'air d'abord (sommation), puis sur les pneus, puis sur le vehicule (a partir de 3 etoiles).
  // L'arme monte avec les etoiles (pistolet, mitraillette, carabine, fusil a pompe a bout portant), les agents tirent en RAFALES
  // separees par des pauses, rechargent, visent un peu devant la cible (de plus en plus juste) et ecartent leur tir quand ils roulent vite.
  PR.tirer_unite = function (u, cible, a, d, dist, maintenant) {
    if (maintenant < u.tTir || dist < 6 || dist > 70 || !(a.vu || maintenant - (a.vuDernier || 0) < 1500)) return;
    const etoiles = Math.max(1, a.recherche);
    const pol = A.armePolice(etoiles, dist);
    const ar = pol.arme;
    if (u.arme !== ar.id) { u.arme = ar.id; u.balles = ar.chargeur; u.recharge = 0; u.salve = pol.rafale.n; }
    if (u.balles <= 0) { if (!u.recharge) u.recharge = maintenant + A.rechargePolice(ar); if (maintenant < u.recharge) return; u.balles = ar.chargeur; u.recharge = 0; u.salve = pol.rafale.n; }
    if (a.controle || maintenant - u.naissance < 2500) return;
    if (!P.ligneDeVue(u.x, u.z, cible.x, cible.z, this.pv)) return;
    u.balles--;
    // la salve : n tirs rapproches, puis une pause (un peu aleatoire : ils ne tirent jamais tous ensemble)
    u.salve = (u.salve ?? pol.rafale.n) - 1;
    if (u.salve > 0) u.tTir = maintenant + Math.max(PAS_MS, pol.rafale.entre);
    else { u.salve = pol.rafale.n; u.tTir = maintenant + pol.rafale.pause * (0.8 + Math.random() * 0.5); }
    const S = this.pourEtat();
    const avance = (dist / ar.vitesse) * (0.6 + 0.4 * pol.justesse);        // ils visent devant la cible, de mieux en mieux
    const cap = Math.atan2(cible.x + (cible.vx || 0) * avance - u.x, cible.z + (cible.vz || 0) * avance - u.z);
    const mode = d.tir;
    const x = u.x + Math.sin(u.rot + 1.2) * 1.0 + Math.sin(cap) * 1.5; const z = u.z + Math.cos(u.rot + 1.2) * 1.0 + Math.cos(cap) * 1.5;
    if (mode === "air") {
      const capH = cap + (Math.random() - 0.5) * 0.9;
      this.diffuserBalle({ id: S.suivantBalle++, x, z, y: 1.4, vx: Math.sin(capH) * 60, vz: Math.cos(capH) * 60, vy: 35, haut: true, de: -u.id, pnj: true, arme: ar.id });
      if (maintenant - (S.radioTir || 0) > 15000) { S.radioTir = maintenant; this.radio("tirs", P.RADIO.tirs(), [cible]); }
      return;
    }
    const spread = A.dispersionPolice(etoiles, ar, { distance: dist, vitesseCible: cible.vit || 0, vitesseUnite: u.v, aPied: u.kind === "helico" });
    for (let k = 0; k < ar.plombs; k++) {
      const b = P.nouvelleBalle(S.suivantBalle++, x, z, cap, { vitesse: ar.vitesse * 0.9, dispersion: spread, de: -u.id, equipe: "police" });
      b.vise = mode === "pneus" ? "pneus" : "caisse"; b.pnj = true; b.camion = u.kind === "camion"; b.arme = ar.id; b.portee = ar.portee;
      S.balles.push(b);
      this.diffuserBalle({ id: b.id, x: b.x, z: b.z, y: b.y, vx: b.vx, vz: b.vz, vy: 0, de: -u.id, pnj: true, arme: ar.id });
    }
    if (mode === "caisse" && maintenant - (S.radioTir || 0) > 20000) { S.radioTir = maintenant; this.radio("corps", P.RADIO.corps(), [cible]); }
  };

  PR.diffuserBalle = function (b) {
    this.diffuserPres(b.x, b.z, 230, { t: "police", type: "balle", id: b.id, x: r1(b.x), z: r1(b.z), y: r1(b.y), vx: r1(b.vx), vz: r1(b.vz), vy: r1(b.vy || 0), haut: b.haut ? 1 : 0, de: b.de, pnj: b.pnj ? 1 : 0, arme: b.arme || "pistolet", recul: b.recul || 0 });
  };

  // les herses : un vehicule qui les traverse crève les pneus (une seule fois)
  PR.testerHerse = function (u, cibles) {
    for (const e of cibles) {
      if (!VOITURE(e.a) || this.pourEtat().herseUsees.has(`${u.id}:${e.id}`)) continue;
      const dx = e.x - u.x; const dz = e.z - u.z;
      // la herse est un rectangle long de 9 m (rot + 90 deg), large de 1,6 m
      const ax = Math.sin(u.rot); const az = Math.cos(u.rot);
      const long = dx * ax + dz * az; const large = dx * az - dz * ax;
      if (Math.abs(long) < 4.6 && Math.abs(large) < 1.6) {
        this.pourEtat().herseUsees.add(`${u.id}:${e.id}`);
        this.degatsVehicule(e, 4, { pneus: 4 });
        this.diffuserPres(u.x, u.z, 150, { t: "police", type: "impact", x: r1(e.x), z: r1(e.z), sur: "herse", id: 0 });
        this.envoyerA(e.id, { t: "police", type: "crevaison", pneus: 4 });
      }
    }
  };

  // ------------------------------------------------------------------ les balles
  PR.avancerBalles = function (dt, cibles, maintenant) {
    const S = this.pourEtat();
    if (!S.balles.length) return;
    const vivants = [];
    const policiers = this.policiers();
    const finir = (b, sur, x, z, id = 0) => this.diffuserPres(x, z, 230, { t: "police", type: "impact", id: b.id, x: r1(x), z: r1(z), sur, cible: id });
    for (const b of S.balles) {
      const seg = P.avancerBalle(b, dt);
      let fin = false;
      // ---- les cibles de la balle
      if (b.equipe === "police") {
        for (const e of cibles) {
          if (this.estKO(e.id) || this.enPrison(e.id)) continue;
          const enVoiture = VOITURE(e.a);
          const r = enVoiture ? P.BALLE.rayonVehicule : P.BALLE.rayonCorps;
          if (P.distSegment(seg[0], seg[1], seg[2], seg[3], e.x, e.z) > r) continue;
          this.balleSurJoueur(b, e, enVoiture, maintenant);
          finir(b, enVoiture ? "voiture" : "corps", e.x, e.z, e.id);
          fin = true; break;
        }
      } else {
        // une balle du joueur (policier ou recherche) : contre les unites PNJ (si recherche) ou contre les recherches (si policier)
        if (b.equipe === "suspect") {
          for (const u of this.pourEtat().unites.values()) {
            if (u.kind === "helico" || u.kind === "herse" || u.mode === "mort") continue;
            if (P.distSegment(seg[0], seg[1], seg[2], seg[3], u.x, u.z) > GRANDEUR[u.kind]) continue;
            u.pv -= A.degats(A.arme(b.arme), "vehicule", b.parcouru) + 1;
            finir(b, "voiture", u.x, u.z, 0);
            if (u.pv <= 0) { u.mode = "mort"; u.fin = maintenant + 4000; u.v = 0; this.diffuserPres(u.x, u.z, 220, { t: "police", type: "explosion", x: r1(u.x), z: r1(u.z), id: -u.id, douce: 1 }); }
            fin = true; break;
          }
          if (!fin) for (const p of policiers) {
            if (p.id === b.de || this.estKO(p.id)) continue;
            if (P.distSegment(seg[0], seg[1], seg[2], seg[3], p.x, p.z) > (VOITURE(p.a) ? P.BALLE.rayonVehicule : P.BALLE.rayonCorps)) continue;
            this.balleSurJoueur(b, p, VOITURE(p.a), maintenant);
            finir(b, "corps", p.x, p.z, p.id); fin = true; break;
          }
        } else {
          for (const e of cibles) {
            if (e.id === b.de || this.estKO(e.id) || this.enPrison(e.id)) continue;
            const enVoiture = VOITURE(e.a);
            if (P.distSegment(seg[0], seg[1], seg[2], seg[3], e.x, e.z) > (enVoiture ? P.BALLE.rayonVehicule : P.BALLE.rayonCorps)) continue;
            this.balleSurJoueur(b, e, enVoiture, maintenant);
            finir(b, enVoiture ? "voiture" : "corps", e.x, e.z, e.id); fin = true; break;
          }
        }
      }
      // ---- les murs et la portee
      if (!fin) {
        let mur = false;
        for (let k = 1; k <= 4 && !mur; k++) { const t = k / 4; const px = seg[0] + (seg[2] - seg[0]) * t; const pz = seg[1] + (seg[3] - seg[1]) * t; if (P.muretTouche(px, pz, this.pv)) { finir(b, "mur", px, pz); mur = true; } }
        if (mur) fin = true;
        else if (b.parcouru > (b.portee || P.BALLE.portee)) { finir(b, "sol", b.x, b.z); fin = true; }
      }
      if (!fin) vivants.push(b);
    }
    S.stats.balles += S.balles.length;
    S.balles = vivants;
  };

  // une balle touche un joueur : sa voiture (pv, pneus) ou son corps (indicateur d'etat)
  PR.balleSurJoueur = function (b, cible, enVoiture, maintenant) {
    const a = this.act(cible.id);
    if (enVoiture) {
      if (b.vise === "pneus") {
        const touche = Math.random() < 0.6;
        this.degatsVehicule(cible, touche ? 1 : 2, { pneus: touche ? 1 : 0 });
        if (touche) this.envoyerA(cible.id, { t: "police", type: "crevaison", pneus: this.act(cible.id).veh?.pneus || 0 });
      } else {
        this.degatsVehicule(cible, A.degats(A.arme(b.arme), "vehicule", b.parcouru) + (b.camion ? 2 : 0), { de: "balle" });
      }
      this.envoyerA(cible.id, { t: "police", type: "touche", de: b.pnj ? "la police" : this.etats.get(b.de)?.nom || "", pv: a.pv, vehicule: 1 });
      return;
    }
    if (a.sansArret && this.env?.MODE_ESSAI) return;
    a.pv = Math.max(0, a.pv - A.degats(A.arme(b.arme), "corps", b.parcouru));
    this.envoyerA(cible.id, { t: "police", type: "touche", de: b.pnj ? "la police" : this.etats.get(b.de)?.nom || "", pv: a.pv });
    this.envoyerMonEtat(cible.id);
    if (a.pv <= 0) this.horsJeu(cible, maintenant);
  };
  // K.-O. : un suspect est « Arrete » s'il y a de la police autour, sinon « Hors-jeu » (il se reveille) ; un policier est « Hors-jeu »
  PR.horsJeu = function (cible, maintenant) {
    const a = this.act(cible.id);
    if (a.recherche > 0 && this.unitePres(cible, 45) && !this.policiers().some((p) => Math.hypot(p.x - cible.x, p.z - cible.z) < 45)) { this.arreter(cible.id, 0, { pnj: true, ko: true }); return; }
    a.koFin = maintenant + 8000;
    this.diffuserStatuts();
    this.envoyerMonEtat(cible.id);
    this.garderActions();
  };

  // ------------------------------------------------------------------ les issues
  PR.controle = function (e, a, maintenant, vu) {
    // un controle de police ne concerne qu'un delit mineur (une etoile, sans butin) : s'arreter = une amende, fuir = une etoile de plus
    if (!a.controle && !a.fuiteFaite && a.recherche === 1 && !a.butin && vu && this.unitePres(e, 45)) {
      a.controle = { fin: maintenant + P.CONTROLE_MS, arret: 0 };
      this.radio("controle" + e.id, P.RADIO.controle(), [e]);
      this.envoyerA(e.id, { t: "police", type: "controle", ms: P.CONTROLE_MS });
    }
    const c = a.controle;
    if (!c) return true;
    if ((e.vit || 0) < P.ARRET_VITESSE) c.arret += PAS_MS; else c.arret = 0;
    if (c.arret > 1500) {
      a.controle = null; a.fuiteFaite = true;
      const v = this.vieDe(e.id);
      const amende = e.role === "admin" ? 0 : P.amendeBusted(1, v?.argent || 0);
      if (v) v.argent -= amende;
      this.finPoursuite(e, "controle", { amende });
      return false;
    }
    if (maintenant > c.fin) { a.controle = null; a.fuiteFaite = true; this.crime(e.id, "fuite", "Fuite d’un contrôle"); }
    return true;
  };
  // coince : a l'arret, avec de la police tout pres, assez longtemps
  PR.coince = function (e, a, maintenant) {
    if (a.sansArret && this.env?.MODE_ESSAI) return false;          // (captures et bancs : on regarde la poursuite sans etre arrete)
    const proches = [...this.pourEtat().unites.values()].filter((u) => (u.kind === "voiture" || u.kind === "camion") && u.mode !== "retrait" && Math.hypot(u.x - e.x, u.z - e.z) < 9).length;
    const joueurPres = this.policiers().some((p) => Math.hypot(p.x - e.x, p.z - e.z) < 40);
    const lent = (e.vit || 0) < P.ARRET_VITESSE || this.estKO(e.id);
    if (lent && (proches >= 1 || joueurPres)) {
      a.coinceDepuis = a.coinceDepuis || maintenant;
      // un policier joueur a moins de 40 m menotte lui-meme (priorite) : les PNJ lui laissent 20 s avant d'arreter a sa place
      const delai = joueurPres ? P.ARRET_MS + 20000 : P.ARRET_MS;
      if (maintenant - a.coinceDepuis > delai) { a.coinceDepuis = 0; this.arreter(e.id, 0, { pnj: true }); return true; }
    } else a.coinceDepuis = 0;
    return false;
  };
  PR.echappe = function (e, comment) {
    const a = this.act(e.id);
    const v = this.vieDe(e.id);
    const duree = Date.now() - (a.debutPoursuite || Date.now());
    const etoiles = a.recherche;
    const butin = a.butin;
    const xp = P.xpEchappe(etoiles, duree);
    a.recherche = 0; a.butin = 0; a.arme = false; a.loinDepuis = 0; a.pv = 100; a.controle = null; a.vu = false; a.eauDepuis = 0; a.coinceDepuis = 0;
    if (butin || xp) this.gagner(e.id, { argent: butin, xp, sansHumeur: true }, butin ? "💰 Butin du braquage : la police est semée !" : "😎 Police semée !");
    if (butin) this.compter(e.id, "braquages");
    this.compter(e.id, "fuites");
    this.envoyerA(e.id, { t: "police", type: "seme", butin, comment, recap: { duree, etoiles, butin, xp, argentApres: v?.argent || 0 } });
    this.envoyerA(e.id, { t: "police", type: "radio", texte: P.RADIO.perdu(P.nomRue(...Object.values(V.versLocal(e.x, e.z)), this.pv)), quand: Date.now() });
    this.diffuserStatuts();
    this.envoyerMonEtat(e.id);
    this.garderVie(e.id);
    this.garderActions();
    void v;
  };
  PR.finPoursuite = function (e, comment, extra) {
    const a = this.act(e.id);
    const duree = Date.now() - (a.debutPoursuite || Date.now());
    const etoiles = a.recherche;
    a.recherche = 0; a.butin = 0; a.arme = false; a.controle = null; a.vu = false;
    this.envoyerA(e.id, { t: "police", type: "seme", butin: 0, comment, recap: { duree, etoiles, butin: 0, xp: 0, ...extra } });
    this.diffuserStatuts(); this.envoyerMonEtat(e.id); this.garderVie(e.id); this.garderActions();
  };

  // ------------------------------------------------------------------ un tir de joueur : de vraies balles (policier ou recherche)
  // `ar` : l'arme tenue (lib/jeux/armes.js). La dispersion grandit a la course, au volant et en rafale ; le fusil a pompe tire 7 plombs.
  PR.tirerBalle = function (moi, maintenant, ar = A.arme()) {
    const a = this.act(moi.id);
    const police = this.policierEnService(moi.id);
    const S = this.pourEtat();
    const dirx = Math.sin(moi.r); const dirz = Math.cos(moi.r);
    let cap = moi.r;
    // visee assistee (comme avant) : la cible eligible la plus proche dans le cone ; on anticipe son mouvement (temps de vol)
    let cible = null; const portee = ar.portee * 1.6; let dm = portee;
    const cherche = (x, z, vx, vz) => {
      const dx = x - moi.x; const dz = z - moi.z; const d = Math.hypot(dx, dz);
      if (d > portee || d < 0.5) return;
      const ecart = Math.abs(norme(Math.atan2(dx, dz) - moi.r));
      if (ecart > V.ARME.cone * 2.2 + 1.2 / Math.max(2, d)) return;
      if (d < dm) { dm = d; cible = { x, z, vx, vz }; }
    };
    if (police) { for (const e of this.recherchesEnLigne()) if (e.id !== moi.id && !this.estKO(e.id)) cherche(e.x, e.z, e.vx || 0, e.vz || 0); } else {
      for (const u of S.unites.values()) if ((u.kind === "voiture" || u.kind === "camion") && u.mode !== "mort") cherche(u.x, u.z, Math.sin(u.rot) * u.v, Math.cos(u.rot) * u.v);
      for (const p of this.policiers()) cherche(p.x, p.z, p.vx || 0, p.vz || 0);
    }
    if (cible) {
      const t = dm / ar.vitesse;
      cap = Math.atan2(cible.x + cible.vx * t - moi.x, cible.z + cible.vz * t - moi.z);
    }
    const dispersion = A.dispersion(ar, { vitesse: moi.vit || 0, enVoiture: VOITURE(moi.a), bloom: a.bloom || 0 });
    let premiere = null;
    for (let k = 0; k < ar.plombs; k++) {
      const b = P.nouvelleBalle(S.suivantBalle++, moi.x + dirx * 0.8, moi.z + dirz * 0.8, cap, { vitesse: ar.vitesse, dispersion, de: moi.id, equipe: police ? "policier" : "suspect" });
      b.pnj = false; b.arme = ar.id; b.portee = ar.portee; b.recul = k === 0 ? ar.recul : 0;
      S.balles.push(b);
      this.diffuserBalle({ id: b.id, x: b.x, z: b.z, y: b.y, vx: b.vx, vz: b.vz, vy: 0, de: moi.id, pnj: false, arme: ar.id, recul: b.recul });
      premiere = premiere || b;
    }
    // un recherche qui tire sur la police s'attire des ennuis (au plus une fois toutes les 4 s)
    if (!police && (this.unitePres(moi, 90) || this.policiers().some((p) => Math.hypot(p.x - moi.x, p.z - moi.z) < 90)) && maintenant - (a.dernierCrimeTir || 0) > 4000) { a.dernierCrimeTir = maintenant; this.crime(moi.id, "tir", "Tirs sur la police"); }
    this.assurerPoursuite();
    return premiere;
  };

  // un choc violent d'un joueur : contre une unite de police (elle s'abime, une etoile de plus) ou un autre vehicule (temoin)
  PR.chocVehicule = function (moi, cible, force, maintenant) {
    const a = this.act(moi.id);
    if (cible.startsWith("pnj:")) {
      const u = this.pourEtat().unites.get(Number(cible.slice(4)));
      if (!u || Math.hypot(u.x - moi.x, u.z - moi.z) > 12) return;
      u.pv -= Math.round(8 + force * 40);
      u.v *= 0.5;
      if (u.pv <= 0 && u.kind !== "herse") { u.mode = "mort"; u.fin = maintenant + 4000; u.v = 0; this.diffuserPres(u.x, u.z, 220, { t: "police", type: "explosion", x: r1(u.x), z: r1(u.z), id: -u.id, douce: 1 }); }
      if (a.recherche > 0) this.crime(moi.id, "police", "Collision avec la police");
      this.diffuserPres(u.x, u.z, 180, { t: "police", type: "impact", x: r1(u.x), z: r1(u.z), sur: "voiture", id: 0 });
    } else if (force >= 0.6 && a.recherche <= 0 && (this.policiers().some((p) => Math.hypot(p.x - moi.x, p.z - moi.z) < 100))) this.crime(moi.id, "collision", "Collision violente");
  };

  // ------------------------------------------------------------------ la coupure de reseau en pleine poursuite
  PR.depart_en_cavale = function (moi) {
    const a = this.actions?.get(moi.id);
    if (!a || a.recherche <= 0) return false;
    a.partiLe = Date.now();
    a.partiFin = Date.now() + (this.env?.MODE_ESSAI ? 8000 : DEPART_GRACE_MS);
    this.garderActions();
    this.diffuserStatuts();
    return true;
  };
  PR.retourAction = function (moi) {
    const a = this.actions?.get(moi.id);
    if (!a?.partiLe) return;
    a.partiLe = 0; a.partiFin = 0; a.vuDernier = Date.now();
    this.envoyerA(moi.id, { t: "police", type: "reprise", etoiles: a.recherche });
    this.garderActions();
    this.assurerPoursuite();
  };
  // appelee par l'alarme : ceux qui ne sont pas revenus a temps vont en prison, comme avant
  PR.verifierPartis = async function () {
    await this.chargerActions();
    const t = Date.now();
    let change = false;
    for (const [id, a] of this.actions) {
      if (!a.partiLe || a.partiFin > t) continue;
      change = true;
      if (this.etats.has(id)) { a.partiLe = 0; continue; }
      const v = this.vieDe(id) || await this.chargerVie(id);
      if (v && !v.prison) {
        // fuir en coupant sa connexion ne sauve pas : un braqueur purge sa peine de braqueur (1 h, reductible), les autres une courte peine
        const braqueur = a.butin > 0;
        const peine = (braqueur ? V.PEINE_BRAQUAGE_MS : 60000) * this.echelle();
        v.prison = { debut: t, fin: t + peine, total: peine, cellule: id % this.pv.CELLULES.length, reduit: 0, dernierSport: 0 };
        this.garderVie(id);
      }
      this.actions.delete(id);
    }
    if (change) { this.garderActions(); this.diffuserStatuts(); }
  };
  PR.prochainPartis = function () {
    let m = Infinity;
    for (const a of this.actions?.values() || []) if (a.partiLe && a.partiFin) m = Math.min(m, a.partiFin);
    return m === Infinity ? null : m;
  };

  PR.perfPoursuite = function () {
    const s = this.pourEtat().stats;
    return { pas: s.pas, moyenneMs: s.pas ? s.total / s.pas : 0, maxMs: s.max, unites: this.pourEtat().unites.size, balles: this.pourEtat().balles.length };
  };
}
void Vie;
