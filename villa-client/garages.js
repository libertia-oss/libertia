// Les garages facon GTA V : l'entree (arche lumineuse) devant chaque maison et sur les sites a vendre, le menu (ranger / sortir /
// acheter / revendre) et l'interieur en 3D (voitures alignees, lumiere). Le serveur decide (villa-serveur/ville-garages.js).
// Clavier : E sur l'entree ; tactile : toucher l'entree ; manette : bouton d'action. En voiture, entrer sous l'arche, a petite vitesse, range le vehicule.
import { AmbientLight, BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight, Raycaster, RingGeometry, Scene, Vector2, Vector3, WebGLRenderer, PlaneGeometry } from "three";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as G from "../lib/jeux/garages.js";
import { creerVehicule } from "./conduite.js";
import { h } from "./interface.js";
import { balayage, barreDefilement, clavierManette, indexVoisin } from "./defilement.js";

const f = Vie.francs;
const PORTEE_AUTO = 6.5;                      // en voiture : a moins de 6,5 m de l'entree
const VITESSE_AUTO = 7;                       // m/s au plus : on entre doucement

export class GaragesVille {
  constructor(vv) {
    this.vv = vv;
    this.m = vv.m;
    this.pads = new Map();                    // id -> { groupe, inter, signature }
    this.signature = "";
    this.dernierEssai = 0;
  }

  get donnees() { return this.vv.vie?.garages || { mes: [], sites: [], max: G.MAX_GARAGES_SEULS }; }

  // les entrees visibles : mes garages (maisons et sites) et les sites encore libres
  entrees() {
    const d = this.donnees;
    const liste = d.mes.map((g) => ({ id: g.gid, x: g.x, z: g.z, nom: g.nom, mien: true, g }));
    for (const s of d.sites) if (s.libre) liste.push({ id: s.id, x: s.x, z: s.z, nom: s.nom, mien: false, site: s });
    return liste;
  }

  sync() {
    const entrees = this.entrees();
    const sig = JSON.stringify(entrees.map((e) => [e.id, e.mien, e.g?.rangees?.length || 0, e.g?.places || 0]));
    if (sig === this.signature) return;
    this.signature = sig;
    const vus = new Set();
    for (const e of entrees) {
      vus.add(e.id);
      let p = this.pads.get(e.id);
      if (p && p.mien !== e.mien) { this.retirer(e.id); p = null; }
      if (!p) p = this.creer(e);
      const libelle = e.mien ? `🅿️ ${e.nom} · ${e.g.rangees.length}/${e.g.places} · entrer` : `🅿️ ${e.nom} à vendre · ${f(e.site.prix)} · voir`;
      p.inter.libelle = libelle;
      p.entree = e;
    }
    for (const id of [...this.pads.keys()]) if (!vus.has(id)) this.retirer(id);
  }

  creer(e) {
    const m = this.m;
    const w = V.versMonde(e.x, e.z);
    const groupe = new Group();
    const couleur = e.mien ? "#22C55E" : "#F59E0B";
    // l'arche : deux poteaux fins et un bandeau lumineux HAUT (4,4 m) ; tout s'efface quand la camera s'en approche (maj), pour que
    // personne n'ait plus jamais l'ecran bouche en passant dessous (bug du 07/11/2026 : « je vais vers ma maison, je ne vois rien »)
    const transparent = (mat) => { mat.transparent = true; return mat; };
    const dalle = new Mesh(new BoxGeometry(5.6, 0.04, 4.6), transparent(new MeshStandardMaterial({ color: "#2B2F36", roughness: 0.9 })));
    dalle.position.y = 0.03;
    const marque = new Mesh(new BoxGeometry(5, 0.05, 0.16), transparent(new MeshBasicMaterial({ color: couleur })));
    marque.position.set(0, 0.07, 2.1);
    const lueur = transparent(new MeshBasicMaterial({ color: couleur }));
    const metal = transparent(new MeshStandardMaterial({ color: "#9CA3AF" }));
    const poteauG = new Mesh(new BoxGeometry(0.16, 4.4, 0.16), metal);
    poteauG.position.set(-2.8, 2.2, -2.1);
    const poteauD = poteauG.clone();
    poteauD.position.x = 2.8;
    const poutre = new Mesh(new BoxGeometry(5.8, 0.28, 0.16), lueur);
    poutre.position.set(0, 4.4, -2.1);
    groupe.add(dalle, marque, poteauG, poteauD, poutre);
    groupe.position.set(w.x, 0, w.z);
    groupe.visible = this.vv.enVille !== false;
    m.scene.add(groupe);
    const inter = m.ajouterInteractif?.(w.x, w.z, 0, 6.4, 2.5, 5, "", () => this.ouvrir(e.id), 5);
    const p = { groupe, inter, mien: e.mien, entree: e, w, matieres: [dalle.material, marque.material, lueur, metal], opacite: 1 };
    this.pads.set(e.id, p);
    return p;
  }

  retirer(id) {
    const p = this.pads.get(id);
    if (!p) return;
    this.pads.delete(id);
    p.groupe.removeFromParent();
    p.groupe.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    this.vv.retirerInteractif?.(p.inter);
  }

  // a chaque image : visibilite, et l'entree en voiture
  maj(dt, t) {
    const enVille = V.dansZone(this.m.controles.pos.x, this.m.controles.pos.z);
    if (t - (this.derniereSync || -9) > 1) { this.derniereSync = t; this.sync(); }
    const cam = this.m.camera?.position;
    for (const p of this.pads.values()) {
      p.groupe.visible = enVille;
      // la camera passe pres de l'arche : elle s'efface (fondu), puis revient
      const voulu = cam && Math.hypot(cam.x - p.w.x, cam.z - p.w.z) < 6.5 ? 0.12 : 1;
      if (Math.abs(p.opacite - voulu) > 0.01) { p.opacite += (voulu - p.opacite) * 0.25; for (const mt of p.matieres) mt.opacity = p.opacite; }
    }
    const vo = this.vv.volant;
    if (!vo || !enVille || vo.info?.volee || vo.location || t - this.dernierEssai < 2.5) return;
    if (!G.rangeable(Vie.VEHICULES[vo.type])) return;
    for (const p of this.pads.values()) {
      if (!p.entree.mien) continue;
      if (Math.hypot(vo.ph.x - p.w.x, vo.ph.z - p.w.z) > PORTEE_AUTO || vo.ph.vitesse > VITESSE_AUTO) continue;
      if (p.entree.g.rangees.length >= p.entree.g.places) { this.dernierEssai = t + 6; this.m.ui.toast(`🅿️ ${p.entree.nom} est plein`, "Sortez une voiture avant d’en ranger une autre.", 3000); return; }
      this.dernierEssai = t;
      this.m.reseau.envoyer({ t: "vie", action: "garage-ranger", gid: p.entree.id, type: vo.type });
      return;
    }
  }

  // le serveur a range la voiture : on descend sans la laisser dans la rue
  rangee(msg) {
    const vv = this.vv;
    if (vv.volant) { vv.volant.sansGarer = true; vv.descendre(true); }
    this.m.ui.toast("🅿️ Véhicule rangé", `${Vie.VEHICULES[msg.type]?.nom || "Votre voiture"} est en sécurité : ni vol, ni fourrière.`, 3500);
    this.dernierEssai = performance.now() / 1000 + 3;
    // facon GTA : on se retrouve DANS le garage, devant la voiture qu'on vient de garer (la vie arrive juste apres : on l'attend un peu)
    setTimeout(() => {
      const g = this.donnees.mes.find((x) => x.gid === msg.gid);
      if (g) this.entrer(g, { type: msg.type, arrivee: true });
    }, 600);
  }

  // entrer dans SON garage (interieur en 3D, choisir une voiture, la sortir) ; charge a la demande
  entrer(g, { type = null, arrivee = false } = {}) {
    const selection = Math.max(0, type ? g.rangees.indexOf(type) : 0);
    import("./garage-interieur.js").then((x) => x.ouvrirInterieur(this, g, { selection, arrivee })).catch((e) => { console.error("garage", e); this.menu(g.gid); });
  }

  ouvrir(id) {
    const vv = this.vv;
    if (vv.volant) { this.m.ui.toast("🅿️ Entrez doucement sous l’arche pour ranger votre véhicule.", "", 3000); return; }
    const g = this.donnees.mes.find((x) => x.gid === id);
    if (g) return this.entrer(g);          // son garage : on entre dedans
    this.menu(id);                         // un garage a vendre : le menu (acheter)
  }

  // ------------------------------------------------------------ le menu
  menu(focus = null) {
    const m = this.m;
    const corps = h("div", { class: "comptoir" });
    // fleches du clavier et manette : elles defilent les voitures du garage touche en dernier (le premier par defaut)
    this.cartes = new Map();
    this.carteActive = null;
    const actifs = () => this.cartes.get(this.carteActive) || [...this.cartes.values()][0] || null;
    const debrancher = clavierManette({ precedent: () => actifs()?.defiler(-1), suivant: () => actifs()?.defiler(1), actif: () => Boolean(actifs()) });
    const dessiner = () => {
      this.fermerApercu();
      this.cartes.clear();
      const vie = this.vv.vie || {};
      const d = this.donnees;
      const mes = focus ? [...d.mes.filter((g) => g.gid === focus), ...d.mes.filter((g) => g.gid !== focus)] : d.mes;
      const enVille = V.dansZone(m.controles.pos.x, m.controles.pos.z);
      const lm = enVille ? V.versLocal(m.controles.pos.x, m.controles.pos.z) : null;
      const noeuds = [h("p", { class: "note", texte: `Votre argent : ${f(vie.argent || 0)}. Un véhicule rangé ne peut être ni volé ni mis en fourrière. Pour ranger : entrez doucement sous l’arche en voiture.` })];
      if (!mes.length) noeuds.push(h("p", { class: "note", texte: "Vous n’avez pas encore de garage : chaque maison en a un, et vous pouvez en acheter un ci-dessous." }));
      for (const g of mes) {
        const pres = lm && Math.hypot(lm.x - g.x, lm.z - g.z) <= G.PORTEE_ENTREE + 2;
        noeuds.push(this.carteGarage(g, pres, vie));
      }
      const libres = d.sites.filter((s) => s.libre);
      noeuds.push(h("h3", { texte: `Garages à vendre (${(d.mes.filter((g) => g.genre === "seul").length)}/${d.max} possédés)` }));
      if (!libres.length) noeuds.push(h("p", { class: "note", texte: "Tous les garages sont vendus pour l’instant." }));
      noeuds.push(h("ul", { class: "articles" }, ...libres.map((s) => h("li", {},
        h("span", { texte: `🅿️ ${s.nom} · ${s.places} places · ${f(s.prix)}` }),
        h("button", { class: "b", type: "button", texte: "📍", onclick: () => { m.ui.fermerPanneau(); this.vv.poserRepere?.(s.x, s.z, s.nom); } }),
        h("button", { class: "b b-plein", type: "button", texte: "Acheter", disabled: !vie.admin && (vie.argent || 0) < s.prix ? true : undefined, onclick: () => m.ui.confirmerDebit({ objet: `Garage : ${s.nom}`, prix: s.prix, solde: vie.argent, admin: vie.admin, onOk: () => m.reseau.envoyer({ t: "vie", action: "garage-acheter", site: s.id }) }) })))));
      corps.replaceChildren(...noeuds);
    };
    dessiner();
    this.redessiner = dessiner;
    m.ui.ouvrirPanneau("🅿️ Mes garages", corps, { large: true, onFermer: () => { debrancher(); this.fermerApercu(); this.cartes.clear(); if (this.redessiner === dessiner) this.redessiner = null; } });
  }

  // un garage du menu : l'interieur en 3D, le defilement des voitures (fleches, touches, doigt, manette), les boutons de la voiture choisie
  carteGarage(g, pres, vie) {
    const m = this.m;
    const degats = vie.degats || {};
    const occ = g.rangees.map((type, place) => ({ type, place })).filter((x) => x.type && Vie.VEHICULES[x.type]);
    const memo = this.choixGarage ||= new Map();           // la voiture choisie survit a un redessin du menu
    const dernier = memo.get(g.gid);
    const etat = { i: occ.length ? Math.min(dernier?.i ?? 0, occ.length - 1) : -1, ensemble: Boolean(dernier?.ensemble) && occ.length > 1 };
    const toile = h("div", { class: "garage-toile" });
    const cadre = h("div", { class: "garage-apercu" }, toile);
    const infoVide = occ.length ? "" : h("p", { class: "garage-vide", texte: "Garage vide : rangez une voiture sous l’arche." });
    if (infoVide) cadre.append(infoVide);
    const actions = h("div", { class: "rangee garage-actions" });
    const lignes = Array.from({ length: g.places }, (_, place) => {
      const type = g.rangees[place];
      const dv = type && Vie.VEHICULES[type];
      const li = h("li", { class: dv ? "garage-ligne" : "" },
        h("span", { texte: dv ? `${dv.emoji} ${dv.nom}` : `Place ${place + 1} · libre` }),
        dv ? h("button", { class: "b b-plein", type: "button", texte: pres ? "🚗 Sortir" : "📍 Y aller", onclick: (e) => { e.stopPropagation(); this.sortir(g, type, pres); } }) : "");
      if (dv) li.addEventListener("click", () => { const k = occ.findIndex((x) => x.place === place); if (k >= 0) choisir(k, false); });
      return li;
    });
    let apercu = null;
    const barre = barreDefilement({ precedent: () => defiler(-1), suivant: () => defiler(1), ensemble: () => choisir(etat.i, !etat.ensemble) });
    const etatVoiture = (type) => { const d = Math.round(degats[type] || 0); return d ? `État : ${Math.max(0, 100 - d)} % (abîmée)` : "État : neuve ✅"; };
    // met l'ecran d'accord avec la voiture choisie : barre, ligne en surbrillance, boutons, camera
    const afficher = () => {
      const x = etat.ensemble ? null : occ[etat.i];
      if (x) barre.maj({ n: occ.length, i: etat.i, texte: `${Vie.VEHICULES[x.type].emoji} ${Vie.VEHICULES[x.type].nom}`, etat: `${etatVoiture(x.type)} · ${etat.i + 1}/${occ.length}` });
      else barre.maj({ n: occ.length, i: etat.i, texte: "🔭 Vue d’ensemble", etat: `${occ.length} véhicules rangés · touchez une voiture pour la choisir`, vueEnsemble: true });
      lignes.forEach((li, place) => li.classList.toggle("choisie", Boolean(x) && occ[etat.i]?.place === place));
      actions.replaceChildren(...(x ? [h("button", { class: "b b-plein", type: "button", texte: pres ? `🚗 Sortir ${Vie.VEHICULES[x.type].nom}` : `📍 Aller au garage de ${g.nom}`, onclick: () => this.sortir(g, x.type, pres) })] : []));
      apercu?.regarder(x ? x.place : null);
    };
    const choisir = (i, ensemble) => { etat.i = i; etat.ensemble = ensemble && occ.length > 1; memo.set(g.gid, { i: etat.i, ensemble: etat.ensemble }); afficher(); };
    const defiler = (pas) => {
      if (!occ.length) return;
      // en vue d'ensemble, une fleche entre dans les voitures (droite : la premiere, gauche : la derniere)
      if (etat.ensemble) { choisir(pas > 0 ? 0 : occ.length - 1, false); return; }
      choisir(indexVoisin(etat.i, occ.length, pas), false);
    };
    const carte = h("section", { class: "garage-carte", "aria-label": g.nom },
      h("h4", { texte: `🅿️ ${g.nom} · ${g.rangees.length}/${g.places} places` }), cadre, barre.el, actions, h("ul", { class: "articles" }, ...lignes));
    const reperer = () => { this.carteActive = g.gid; };
    carte.addEventListener("pointerdown", reperer);
    carte.addEventListener("focusin", reperer);
    balayage(cadre, { precedent: () => defiler(-1), suivant: () => defiler(1) });
    this.cartes.set(g.gid, { defiler });
    if (g.genre === "seul") carte.append(h("button", { class: "b", type: "button", texte: `Revendre · ${f(g.valeur)} (60 %)`, onclick: () => { if (confirm(`Revendre ${g.nom} pour ${f(g.valeur)} ? Vos voitures rangées ressortent dans la rue.`)) this.m.reseau.envoyer({ t: "vie", action: "garage-revendre", site: g.gid }); } }));
    afficher();
    setTimeout(() => {
      apercu = this.apercu(toile, g, { place: etat.ensemble || !occ.length ? null : occ[etat.i].place, surChoix: (place) => { const k = occ.findIndex((x) => x.place === place); if (k >= 0) choisir(k, false); } });
      afficher();
    }, 30);
    return carte;
  }

  // sortir la voiture (a l'entree) ou poser un repere pour y aller (loin)
  sortir(g, type, pres) {
    const m = this.m;
    m.ui.fermerPanneau();
    if (pres) m.reseau.envoyer({ t: "vie", action: "garage-sortir", gid: g.gid, type });
    else this.vv.poserRepere?.(g.x, g.z, g.nom);
  }

  // la vie a change (achat, rangement) : le menu ouvert se redessine
  vieChangee() { this.sync(); this.redessiner?.(); }

  // ------------------------------------------------------------ l'interieur en 3D (un SEUL petit rendu par garage, ferme avec le menu)
  fermerApercu() {
    for (const a of this.apercus || []) a.fermer();
    this.apercus = [];
  }

  // Renvoie { regarder(place|null) } : la camera glisse doucement vers la voiture de cette place, ou revient a la vue d'ensemble.
  apercu(hote, g, { place = null, surChoix = null } = {}) {
    let rendu;
    try {
      const canvas = document.createElement("canvas");
      hote.replaceChildren(canvas);
      const larg = Math.max(220, hote.clientWidth || 320);
      const haut = Math.max(180, hote.clientHeight || 220);
      rendu = new WebGLRenderer({ canvas, antialias: true, alpha: false });
      rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      rendu.setSize(larg, haut, false);
      canvas.className = "garage-canvas";
      const { scene, camera, cible, animer, regarder, placeSous } = construireInterieur(g, larg / haut);
      regarder(place);
      let actif = true;
      let visible = true;
      let t0 = performance.now();
      const obs = typeof IntersectionObserver === "function" ? new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); }) : null;
      obs?.observe(canvas);
      const boucle = () => {
        if (!actif || !canvas.isConnected) { rendu.dispose(); rendu.forceContextLoss?.(); obs?.disconnect(); actif = false; return; }
        if (visible && !document.hidden) { animer((performance.now() - t0) / 1000); rendu.render(scene, camera); }
        requestAnimationFrame(boucle);
      };
      requestAnimationFrame(boucle);
      // un toucher (sans glisser) sur une voiture la choisit
      let bas = null;
      canvas.addEventListener("pointerdown", (e) => { bas = { x: e.clientX, y: e.clientY }; });
      canvas.addEventListener("pointerup", (e) => {
        if (!bas || !surChoix || Math.hypot(e.clientX - bas.x, e.clientY - bas.y) > 8) return;
        const r = canvas.getBoundingClientRect();
        const p = placeSous(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
        if (p !== null) surChoix(p);
      });
      const ctl = { regarder, fermer: () => { actif = false; try { rendu.dispose(); rendu.forceContextLoss?.(); } catch { /* deja ferme */ } cible?.dispose?.(); }, canvas };
      (this.apercus ||= []).push(ctl);
      return ctl;
    } catch (e) {
      hote.replaceChildren(h("p", { class: "note", texte: "Aperçu 3D indisponible sur cet appareil." }));
      console.warn("apercu garage", e);
      return null;
    }
  }
}

// la disposition : 1 rangee jusqu'a 3 places, 2 rangees au-dela (2x2, 3x2)
export function dispositionPlaces(n) {
  const colonnes = n <= 3 ? n : Math.ceil(n / 2);
  const rangees = n <= 3 ? 1 : 2;
  const ecart = 3.4;
  const profondeur = 6.2;
  const places = [];
  for (let i = 0; i < n; i++) {
    const c = i % colonnes;
    const r = Math.floor(i / colonnes);
    places.push({ x: (c - (colonnes - 1) / 2) * ecart, z: (r - (rangees - 1) / 2) * profondeur });
  }
  return { places, largeur: colonnes * ecart + 1.2, longueur: rangees * profondeur + 1.5 };
}

export function construireInterieur(g, ratio) {
  const scene = new Scene();
  scene.background = new Color("#0B1220");
  const { places, largeur, longueur } = dispositionPlaces(g.places);
  const hauteur = 3.6;
  const voitures = [];
  const sol = new Mesh(new PlaneGeometry(largeur, longueur), new MeshStandardMaterial({ color: "#3A3F47", roughness: 0.55, metalness: 0.15 }));
  sol.rotation.x = -Math.PI / 2;
  scene.add(sol);
  const mur = new MeshStandardMaterial({ color: "#C9CED6", roughness: 0.9, side: 2 });
  const fond = new Mesh(new PlaneGeometry(largeur, hauteur), mur);
  fond.position.set(0, hauteur / 2, -longueur / 2);
  const gauche = new Mesh(new PlaneGeometry(longueur, hauteur), mur);
  gauche.rotation.y = Math.PI / 2;
  gauche.position.set(-largeur / 2, hauteur / 2, 0);
  const droite = gauche.clone();
  droite.rotation.y = -Math.PI / 2;
  droite.position.x = largeur / 2;
  const plafond = new Mesh(new PlaneGeometry(largeur, longueur), new MeshStandardMaterial({ color: "#E5E7EB", side: 2 }));
  plafond.rotation.x = Math.PI / 2;
  plafond.position.y = hauteur;
  scene.add(fond, gauche, droite, plafond);
  // les places : une ligne jaune par emplacement, la voiture centree, le nez vers le fond
  const ligne = new MeshBasicMaterial({ color: "#FACC15" });
  places.forEach((p, i) => {
    for (const dx of [-1.5, 1.5]) {
      const l = new Mesh(new BoxGeometry(0.08, 0.02, 5.2), ligne);
      l.position.set(p.x + dx, 0.02, p.z);
      scene.add(l);
    }
    const type = g.rangees[i];
    if (!type || !Vie.VEHICULES[type]) return;
    const voiture = creerVehicule(type, i % 2 ? "#E5E7EB" : "#2D9CF6");
    voiture.position.set(p.x, 0, p.z);
    voiture.rotation.y = Math.PI;
    voiture.userData.place = i;
    voitures.push(voiture);
    scene.add(voiture);
  });
  // l'anneau lumineux sous la voiture choisie
  const anneau = new Mesh(new RingGeometry(1.3, 1.6, 48), new MeshBasicMaterial({ color: "#22C55E", side: 2, transparent: true, opacity: 0.9 }));
  anneau.rotation.x = -Math.PI / 2;
  anneau.position.y = 0.04;
  anneau.visible = false;
  scene.add(anneau);
  // la lumiere : des neons au plafond (un par colonne) et une lumiere d'ambiance
  scene.add(new HemisphereLight("#FFFFFF", "#2A3140", 0.9), new AmbientLight("#FFFFFF", 0.35));
  const neonMat = new MeshBasicMaterial({ color: "#FFFFFF" });
  const cols = [...new Set(places.map((p) => p.x))];
  const lampes = [];
  for (const x of cols) {
    const neon = new Mesh(new BoxGeometry(0.25, 0.08, longueur - 1), neonMat);
    neon.position.set(x, hauteur - 0.1, 0);
    scene.add(neon);
    const pl = new PointLight("#FFF6E0", 14, 12, 1.6);
    pl.position.set(x, hauteur - 0.4, 0);
    scene.add(pl);
    lampes.push(pl);
  }
  const sun = new DirectionalLight("#FFFFFF", 0.35);
  sun.position.set(2, 5, 6);
  scene.add(sun);
  const camera = new PerspectiveCamera(48, ratio, 0.1, 60);
  // recul de la vue d'ensemble : toute la largeur du garage doit tenir dans l'image (10 voitures = grand garage, mais pas minuscule)
  const demiChamp = Math.tan((48 / 2) * Math.PI / 180) * Math.max(0.6, ratio);
  const rayon = Math.max(largeur / 2 / demiChamp + longueur / 2 + 1, longueur / 2 + 4.5);
  // la camera glisse vers la pose voulue : vue d'ensemble (va-et-vient devant l'entree) ou gros plan sur la voiture choisie
  let choisie = null;
  const pos = new Vector3();
  const vise = new Vector3();
  const posVoulue = new Vector3();
  const viseVoulue = new Vector3();
  let tPrec = 0;
  let initialise = false;
  const poseVoulue = (t) => {
    const p = choisie === null ? null : places[choisie];
    if (!p) {
      const a = Math.sin(t * 0.35) * 0.55;
      posVoulue.set(Math.sin(a) * rayon, 2.4, Math.cos(a) * rayon);
      viseVoulue.set(0, 0.9, 0);
      return;
    }
    const derriere = places.length > 3 && p.z < 0;                      // rangee du fond : on passe entre les colonnes, un peu plus haut
    const bord = largeur / 2 - 0.35;
    const x = derriere ? p.x + (p.x <= 0 ? 1.7 : -1.7) : p.x + Math.sin(t * 0.5) * 0.7;
    posVoulue.set(Math.max(-bord, Math.min(bord, x)), derriere ? 3.3 : places.length > 3 ? 2.1 : 1.7, p.z + (derriere ? 4.4 : 5.2));
    viseVoulue.set(p.x, 0.6, p.z);
  };
  const animer = (t) => {
    const dt = Math.min(0.1, Math.max(0, t - tPrec));
    tPrec = t;
    poseVoulue(t);
    if (!initialise) { pos.copy(posVoulue); vise.copy(viseVoulue); initialise = true; }
    else { const k = 1 - Math.exp(-dt * 4.5); pos.lerp(posVoulue, k); vise.lerp(viseVoulue, k); }     // animation douce
    camera.position.copy(pos);
    camera.lookAt(vise);
    anneau.material.opacity = 0.65 + 0.3 * Math.sin(t * 3);
  };
  const regarder = (place) => {
    choisie = place === null || place === undefined || !voitures.some((v) => v.userData.place === place) ? null : place;
    anneau.visible = choisie !== null;
    if (choisie !== null) anneau.position.set(places[choisie].x, 0.04, places[choisie].z);
  };
  // la voiture sous un point de l'image (-1..1) : sa place, ou null
  const tir = new Raycaster();
  const placeSous = (nx, ny) => {
    camera.updateMatrixWorld();
    tir.setFromCamera(new Vector2(nx, ny), camera);
    const touche = tir.intersectObjects(voitures, true)[0];
    for (let o = touche?.object; o; o = o.parent) if (o.userData?.place !== undefined) return o.userData.place;
    return null;
  };
  animer(0);
  return { scene, camera, animer, regarder, placeSous, voitures, cible: { dispose: () => scene.traverse((o) => { o.geometry?.dispose?.(); }) } };
}
