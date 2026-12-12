// Le concours de basket, facon concours a trois points de la NBA : 5 postes autour de l'arceau,
// 5 ballons par poste poses sur un rack (le 5e, multicolore, vaut 2 points), 60 secondes.
// On maintient (Espace ou le bouton) : on flechit, la jauge monte et redescend ; on relache dans la zone verte.
// On saute, le ballon part au sommet du saut. La zone verte se resserre avec la distance.
// La balle suit une vraie trajectoire (lib/jeux/basket.js) : elle peut toucher l'arceau,
// rebondir sur la planche, rentrer… ou ressortir.
import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, SRGBColorSpace } from "three";
import * as B from "../lib/jeux/basket.js";
import { h } from "./interface.js";
import { Disposition, retourTiming } from "./sport-outils.js";

// postes (repere du panier) : lx a droite de l'arceau, lz vers le terrain (metres)
const POSTES = [[-5.0, 1.3], [-3.9, 4.1], [0, 5.9], [3.9, 4.1], [5.0, 1.3]];
const ANGLE = (52 * Math.PI) / 180;
const MAIN = 2.1;                // hauteur du lacher : au sommet du saut, bras tendus
const DELAI = 0.22;              // le ballon quitte les mains 0,22 s apres l'impulsion
const SAUT = 3.4;                // impulsion du saut (m/s) : une soixantaine de centimetres
const IDEAL = 0.72;              // centre de la zone verte sur la jauge
const DEMI_CYCLE = 0.8;          // la jauge monte en 0,8 s puis redescend
const RECHARGE = 450;            // ms au moins avant de prendre le ballon suivant sur le rack

function texture(argent) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  if (argent) {
    const couleurs = ["#C8102E", "#FFFFFF", "#1D4E9E"];
    for (let i = 0; i < 6; i++) { g.fillStyle = couleurs[i % 3]; g.fillRect(i * 43, 0, 44, 128); }
  } else {
    const d = g.createRadialGradient(128, 64, 10, 128, 64, 150);
    d.addColorStop(0, "#E0782E");
    d.addColorStop(1, "#B8521A");
    g.fillStyle = d;
    g.fillRect(0, 0, 256, 128);
    // grain du cuir
    g.fillStyle = "rgba(0,0,0,0.07)";
    for (let i = 0; i < 900; i++) g.fillRect(Math.random() * 256, Math.random() * 128, 1.5, 1.5);
  }
  g.strokeStyle = "#1A1410";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, 64); g.lineTo(256, 64);                                  // equateur
  for (const x of [64, 192]) { g.moveTo(x, 0); g.lineTo(x, 128); }      // meridiens
  g.moveTo(0, 20); g.bezierCurveTo(90, 44, 166, 44, 256, 20);           // courbes
  g.moveTo(0, 108); g.bezierCurveTo(90, 84, 166, 84, 256, 108);
  g.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function concoursBasket(moteur, panier, surFin) {
  const m = moteur;
  const cn = m.controles;
  const R = B.repere({ x: panier.x, z: panier.z, rot: panier.rot, hauteur: panier.hauteur });
  const c = {
    debut: performance.now(), duree: 60000, score: 0, poste: 0, ballon: 0, serie: 0, paniers: 0, tirs: 0,
    charge: null, dernierTir: 0, vols: [], fini: false, auPoste: false,
  };
  const camera = { tangage: cn.tangage, distance: cn.distance };
  const sol = (x, z) => m.monde.collisions.hauteur(x, z);

  // les ballons : trois qui volent a tour de role, un dans les mains, cinq sur le rack du poste
  const matieres = [new MeshStandardMaterial({ map: texture(false), roughness: 0.75 }), new MeshStandardMaterial({ map: texture(true), roughness: 0.6 })];
  const metal = new MeshStandardMaterial({ color: "#2B2F36", roughness: 0.45, metalness: 0.6 });
  const geo = new SphereGeometry(B.R_BALLE, 20, 14);
  const geoRack = [new BoxGeometry(0.34, 0.04, 1.3), new BoxGeometry(0.03, 0.05, 1.3), new CylinderGeometry(0.02, 0.02, 0.8, 8)];
  const balles = [0, 1, 2].map(() => {
    const b = new Mesh(geo, matieres[0]);
    b.visible = false;
    b.rotation.order = "YXZ";                      // cap, puis la rotation arriere du ballon
    m.scene.add(b);
    return b;
  });
  let prochaineBalle = 0;
  const enMain = new Mesh(geo, matieres[0]);
  enMain.visible = false;
  m.scene.add(enMain);
  const rack = new Group();
  const plateau = new Mesh(geoRack[0], metal);
  plateau.position.y = 0.78;
  rack.add(plateau);
  for (const x of [-0.16, 0.16]) { const r = new Mesh(geoRack[1], metal); r.position.set(x, 0.825, 0); rack.add(r); }
  for (const [x, z] of [[-0.14, -0.58], [0.14, -0.58], [-0.14, 0.58], [0.14, 0.58]]) { const p = new Mesh(geoRack[2], metal); p.position.set(x, 0.38, z); rack.add(p); }
  const surRack = [0, 1, 2, 3, 4].map((k) => { const b = new Mesh(geo, matieres[k === 4 ? 1 : 0]); b.position.set(0, 0.8 + B.R_BALLE, 0.5 - k * 0.25); rack.add(b); return b; });
  m.scene.add(rack);

  // ---- l'ecran du concours
  const elPostes = h("div", { class: "basket-postes" });
  const jauge = h("div", { class: "jauge-tir" }, h("b", { class: "vert" }), h("i", { class: "curseur" }));
  const tirer = h("button", { class: "b b-plein", type: "button", texte: "Maintenir pour tirer" });
  const quitter = h("button", { class: "b", type: "button", texte: "Quitter" });
  const el = h("div", { class: "hud-basket" },
    h("div", { class: "rangee basket-tete" }, h("b", { class: "chrono" }), h("b", { class: "score" })),
    elPostes, jauge, h("div", { class: "rangee" }, tirer, quitter),
    h("small", { texte: m.telephone ? "Maintenez, relâchez dans la zone verte. Le ballon multicolore vaut 2 points." : "Espace (maintenu) : relâchez dans la zone verte. Le ballon multicolore vaut 2 points. Échap : quitter." }));
  m.ui.hud.append(el);

  const distancePoste = () => { const [lx, lz] = POSTES[c.poste]; return Math.hypot(lx, lz); };
  const demiVert = () => Math.min(0.09, Math.max(0.04, (0.055 * 6) / distancePoste()));
  const vert = jauge.querySelector(".vert");
  const curseur = jauge.querySelector(".curseur");
  const dessinerPostes = () => {
    elPostes.replaceChildren(...POSTES.map((_, i) => h("span", { class: `poste${i === c.poste ? " actif" : ""}` },
      ...[0, 1, 2, 3, 4].map((k) => h("i", { class: `${k === 4 ? "argent " : ""}${i < c.poste || (i === c.poste && k < c.ballon) ? "tire" : ""}` })))));
    if (c.poste >= POSTES.length) return;
    const hw = demiVert();
    vert.style.left = `${(IDEAL - hw) * 100}%`;
    vert.style.width = `${hw * 200}%`;
  };

  // ---- se placer au poste, face a l'arceau, le rack a cote ; la camera derriere l'epaule, assez basse
  //      pour suivre toute la cloche du tir
  const placer = () => {
    const [lx, lz] = POSTES[c.poste];
    const x = R.cx + R.px * lx + R.ux * lz;
    const z = R.cz + R.pz * lx + R.uz * lz;
    const versPanier = Math.atan2(R.cx - x, R.cz - z);
    cn.teleporter(x, z, versPanier);
    cn.bloque = true;
    cn.lacet = Math.atan2(x - R.cx, z - R.cz) + 0.3;
    cn.tangage = 0.12;
    cn.distance = 4.6;
    const rx = cn.pos.x + Math.cos(versPanier) * 0.8;
    const rz = cn.pos.z - Math.sin(versPanier) * 0.8;
    rack.position.set(rx, sol(rx, rz), rz);
    rack.rotation.y = versPanier;
    c.auPoste = true;
    dessinerPostes();
  };
  placer();
  m.activite = 18;

  const jaugeA = (t) => {
    const u = ((t - c.charge) / 1000) / DEMI_CYCLE;
    const k = u % 2;
    return k < 1 ? k : 2 - k;                                   // monte puis redescend
  };
  // pret a tirer : au poste, les pieds au sol, le ballon suivant pris sur le rack, le temps pas ecoule
  const pret = (t) => !c.fini && c.auPoste && c.poste < POSTES.length && !cn.enLAir && t - c.dernierTir > RECHARGE && t - c.debut < c.duree;
  // le ballon tenu, entre les mains devant le front ; il descend un peu vers la poitrine quand on flechit
  const tenir = (e) => {
    const av = 0.32 - 0.21 * e;
    enMain.position.set(cn.pos.x + Math.sin(cn.rot) * av, Math.max(0, cn.y) + 1.46, cn.pos.z + Math.cos(cn.rot) * av);
  };
  const charger = () => {
    const t = performance.now();
    if (c.charge !== null || !pret(t)) return;
    c.charge = t;
  };
  const lacher = () => {
    if (c.charge === null) return;
    const t = performance.now();
    const p = jaugeA(t);
    const monte = (((t - c.charge) / 1000) / DEMI_CYCLE) % 2 < 1;          // le curseur montait-il ?
    c.charge = null;
    c.dernierTir = t;
    // le retour, comme dans les jeux de basket : parfait, un peu tot / tard, tres tot / tard
    {
      const hw = demiVert();
      const e = Math.abs(p - IDEAL);
      const q = e < hw * 0.5 ? "vert" : e < hw * 1.4 ? "jaune" : "rouge";
      retourTiming(m, q, q === "vert" ? "PARFAIT" : `${q === "jaune" ? "UN PEU" : "TRÈS"} ${(monte ? p < IDEAL : p > IDEAL) ? "TÔT" : "TARD"}`);
    }
    m.joueur.effort(null);
    // la force : l'ecart a la zone verte ; la direction : un peu de hasard, beaucoup si le lacher est mauvais
    const ecart = p - IDEAL;
    const de = enMain.position.clone();
    const depart = { x: cn.pos.x + Math.sin(cn.rot) * 0.3, y: sol(cn.pos.x, cn.pos.z) + MAIN, z: cn.pos.z + Math.cos(cn.rot) * 0.3 };
    const d = Math.hypot(R.cx - depart.x, R.cz - depart.z);
    const v0 = B.vitesseIdeale(d, R.y - depart.y, ANGLE) * (1 + ecart * 0.3);
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;
    const cap = Math.atan2(R.cx - depart.x, R.cz - depart.z) + gauss() * ((0.25 + Math.abs(ecart) * 6) * Math.PI) / 180;
    const vh = v0 * Math.cos(ANGLE);
    const r = B.simuler(depart, { x: Math.sin(cap) * vh, y: v0 * Math.sin(ANGLE), z: Math.cos(cap) * vh }, { x: panier.x, z: panier.z, rot: panier.rot, hauteur: panier.hauteur });
    const argent = c.ballon === 4;
    const balle = balles[prochaineBalle++ % balles.length];
    balle.material = matieres[argent ? 1 : 0];
    balle.position.copy(de);
    balle.visible = true;
    enMain.visible = false;
    c.vols.push({ balle, de, trace: r.trace, cap, t0: t, r, argent, compte: false });
    c.tirs++;
    // le saut du tireur, bras tendus vers l'arceau
    cn.enLAir = true;
    cn.vy = SAUT;
    m.joueur.geste("tir", m.t, 0.8);
    // ballon suivant, ou poste suivant
    c.ballon++;
    if (c.ballon >= 5) {
      c.ballon = 0;
      c.poste++;
      c.auPoste = false;
      if (c.poste < POSTES.length) setTimeout(() => { if (!c.fini) placer(); }, 700);
    }
    dessinerPostes();
  };
  tirer.addEventListener("pointerdown", charger);
  tirer.addEventListener("pointerup", lacher);
  tirer.addEventListener("pointerleave", lacher);
  const clavier = (e) => {
    if (e.key !== " " || e.target.closest?.("input, textarea")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === "keydown" && !e.repeat) charger();
    if (e.type === "keyup") lacher();
  };
  addEventListener("keydown", clavier, true);
  addEventListener("keyup", clavier, true);

  const nettoyer = () => {
    c.fini = true;
    removeEventListener("keydown", clavier, true);
    removeEventListener("keyup", clavier, true);
    for (const b of balles) m.scene.remove(b);
    m.scene.remove(enMain, rack);
    geo.dispose();
    for (const g of geoRack) g.dispose();
    for (const x of matieres) { x.map.dispose(); x.dispose(); }
    metal.dispose();
    el.remove();
    cn.bloque = false;
    cn.tangage = camera.tangage;
    cn.distance = camera.distance;
    m.activite = 0;
    m.joueur.effort(null);
    surFin();
  };
  const terminer = async () => {
    nettoyer();
    const r = await m.api("/api/villa/scores", { method: "POST", body: JSON.stringify({ jeu: "basket", valeur: c.score, duree_ms: Math.round(performance.now() - c.debut) }) });
    m.ui.banniere(`🏀 ${c.score} point${c.score > 1 ? "s" : ""} (${c.paniers}/${c.tirs} paniers)`, r.ok ? (r.record ? "Nouveau record personnel !" : `Votre record : ${r.meilleur} points.`) : r.message || "", { duree: 6500 });
    if (c.score >= 15) m.reseau.envoyer({ t: "dit", texte: `🏀 ${c.score} points au concours de basket (${c.paniers} paniers sur ${c.tirs}) !` });
  };
  quitter.addEventListener("click", () => abandonner());
  function abandonner() {
    if (c.fini) return;
    nettoyer();
    m.ui.toast("Concours abandonné.", "Revenez quand vous voulez !", 1800);
  }

  return {
    abandonner,
    // la manette : X (style 2K) ou A (classique) maintenu, relache dans le vert ; B quitte
    manette(g) {
      const bouton = Disposition.pro() ? "x" : "a";
      if (g.appuis.has(bouton)) charger();
      if (!g.tenus.has(bouton) && c.charge !== null) lacher();
    },
    maj() {
      if (c.fini) return;
      const t = performance.now();
      // la jauge (le joueur flechit en chargeant)
      if (c.charge !== null) {
        const p = jaugeA(t);
        curseur.style.left = `${p * 100}%`;
        m.joueur.effort(p);
      }
      const reste = Math.max(0, c.duree - (t - c.debut));
      el.querySelector(".chrono").textContent = `${Math.ceil(reste / 1000)} s`;
      el.querySelector(".score").textContent = `${c.score} pt${c.score > 1 ? "s" : ""}`;
      // le ballon dans les mains, et ceux qui restent sur le rack
      const enJeu = c.charge !== null || pret(t);
      enMain.visible = enJeu;
      if (enJeu) {
        enMain.material = matieres[c.ballon === 4 ? 1 : 0];
        tenir(c.charge !== null ? jaugeA(t) : 0);
      }
      surRack.forEach((b, k) => { b.visible = c.auPoste && k >= c.ballon + (enJeu ? 1 : 0); });
      // les ballons en vol : ils montent avec le saut jusqu'au lacher, puis suivent leur trajectoire en tournant sur eux-memes
      for (const v of c.vols) {
        const s = (t - v.t0) / 1000 - DELAI;
        if (s < 0) {
          const k = 1 + s / DELAI;
          const [x, y, z] = v.trace[0];
          v.balle.position.set(v.de.x + (x - v.de.x) * k, v.de.y + (y - v.de.y) * k, v.de.z + (z - v.de.z) * k);
        } else {
          const i = Math.floor(s * 60);
          if (i < v.trace.length) {
            v.balle.position.set(...v.trace[i]);
            v.balle.rotation.set(-s * 14, v.cap, 0);
          } else v.balle.visible = false;
        }
        if (!v.compte && v.r.panier && s >= v.r.tPanier) {
          v.compte = true;
          c.paniers++;
          c.serie++;
          c.score += v.argent ? 2 : 1;
          m.ui.toast(v.r.propre ? "🏀 Swish !" : v.argent ? "🏀 Ballon à 2 points !" : "🏀 Panier !", c.serie >= 3 ? "🔥 En feu !" : "", 900);
        } else if (!v.compte && !v.r.panier && s > 1.4) {
          v.compte = true;
          c.serie = 0;
        }
      }
      c.vols = c.vols.filter((v) => !v.compte || (t - v.t0) / 1000 - DELAI < v.trace.length / 60);
      // fin : le temps est ecoule (ou tous les ballons tires) et plus rien ne vole
      const plusDeBallon = c.poste >= POSTES.length;
      if ((reste <= 0 || plusDeBallon) && c.charge === null && c.vols.every((v) => v.compte)) terminer();
      else if (reste <= 0 && c.charge !== null) lacher();
    },
  };
}
