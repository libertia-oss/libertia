// Le defi de tirs au mini-foot, seul : 5 postes face au but est, 2 tirs par poste (10 tirs).
// On vise avec la camera (glisser), on maintient pour lever le ballon (la jauge monte puis redescend) et on relache.
// Au ras du sol ou a mi-hauteur : 1 point ; dans une lucarne (coin haut du but) : 3 points ; 30 au plus.
// Le ballon suit la meme physique que le ballon partage (lib/jeux/ballon.js) : poteaux, barre, rebonds.
// Ce ballon-la n'est qu'a nous : le ballon du match reste ou il est.
import { Mesh, SphereGeometry } from "three";
import * as Ballon from "../lib/jeux/ballon.js";
import { h } from "./interface.js";
import { Disposition, retourTiming } from "./sport-outils.js";
import { noterRecord } from "./fiches.js";

const T = Ballon.TERRAIN;
// postes : [recul depuis la ligne de but est (m), decalage lateral (m)]
const POSTES = [[9, 0], [10, -3], [10, 3], [12, -1.5], [13, 1.5]];
const TIRS_PAR_POSTE = 2;
const VITESSE = 15;              // vitesse du tir, a l'horizontale (m/s)
const DEMI_CYCLE = 0.9;          // la jauge monte en 0,9 s puis redescend
const LUCARNE = { z: 0.85, y: 0.95 };   // au-dela (du centre du but, et du sol) : une lucarne
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;

export function defiFoot(moteur, matiere, surFin) {
  const m = moteur;
  const cn = m.controles;
  const c = { debut: performance.now(), score: 0, buts: 0, lucarnes: 0, tir: 0, charge: null, vol: null, fini: false };
  const camera = { tangage: cn.tangage, distance: cn.distance, lacet: cn.lacet };
  const geo = new SphereGeometry(Ballon.RAYON, 20, 14);
  const balle = new Mesh(geo, matiere);
  m.scene.add(balle);

  // ---- l'ecran du defi
  const elTirs = h("div", { class: "basket-postes" });
  const jauge = h("div", { class: "jauge-tir" }, h("i", { class: "curseur" }));
  const tirer = h("button", { class: "b b-plein", type: "button", texte: "⚽ Maintenir pour tirer" });
  const quitter = h("button", { class: "b", type: "button", texte: "Quitter" });
  const el = h("div", { class: "hud-basket hud-defi-foot" },
    h("div", { class: "rangee basket-tete" }, h("b", { class: "chrono", texte: "⚽ Défi de tirs" }), h("b", { class: "score" })),
    elTirs, jauge, h("div", { class: "rangee" }, tirer, quitter),
    h("small", { texte: m.telephone ? "Glissez pour viser. Maintenez : plus longtemps, plus haut. Lucarne = 3 points." : "Souris pour viser · Espace maintenu : plus longtemps, plus haut · Lucarne = 3 points · Échap : quitter." }));
  m.ui.hud.append(el);
  const curseur = jauge.querySelector(".curseur");
  const dessiner = () => {
    elTirs.replaceChildren(...POSTES.map((_, i) => h("span", { class: `poste${Math.floor(c.tir / TIRS_PAR_POSTE) === i ? " actif" : ""}` },
      ...Array.from({ length: TIRS_PAR_POSTE }, (_, k) => h("i", { class: i * TIRS_PAR_POSTE + k < c.tir ? "tire" : "" })))));
    el.querySelector(".score").textContent = `${c.score} pt${c.score > 1 ? "s" : ""}`;
  };

  // ---- au poste : le ballon aux pieds, face au but, la camera derriere soi
  const poste = () => POSTES[Math.floor(c.tir / TIRS_PAR_POSTE)];
  const pied = { x: 0, z: 0 };
  const placer = () => {
    const [recul, cote] = poste();
    const x = T.x1 - recul;
    const z = T.zc + cote;
    const versBut = Math.atan2(T.x1 - x, T.zc - z);
    cn.teleporter(x - Math.sin(versBut) * 0.45, z - Math.cos(versBut) * 0.45, versBut);
    cn.bloque = true;
    cn.lacet = versBut + Math.PI;
    cn.tangage = 0.3;                             // assez haut pour voir le but par-dessus sa tete
    cn.distance = 4.8;
    pied.x = x;
    pied.z = z;
    balle.position.set(x, Ballon.RAYON, z);
    balle.visible = true;
    dessiner();
  };
  placer();

  const jaugeA = (t) => {
    const u = ((t - c.charge) / 1000) / DEMI_CYCLE;
    const k = u % 2;
    return k < 1 ? k : 2 - k;
  };
  const pret = () => !c.fini && !c.vol && c.tir < POSTES.length * TIRS_PAR_POSTE;
  const charger = () => {
    if (c.charge !== null || !pret()) return;
    c.charge = performance.now();
  };
  const lacher = () => {
    if (c.charge === null) return;
    const p = jaugeA(performance.now());
    c.charge = null;
    m.joueur.effort(null);
    // on tire la ou regarde la camera, avec un peu d'imprecision ; la jauge dit la hauteur
    const cap = cn.lacet + Math.PI + gauss() * (Math.PI / 180);
    const frappe = { x: pied.x, y: Ballon.RAYON, z: pied.z, vx: Math.sin(cap) * VITESSE, vy: (1 + 5 * p) * (1 + gauss() * 0.03), vz: Math.cos(cap) * VITESSE };
    // ou le ballon franchit-il la ligne ? (pour les lucarnes)
    const s = Ballon.depart(frappe);
    let passage = null;
    for (let t = 1 / 60; t <= 6 && !s.but && !s.arrete; t += 1 / 60) {
      Ballon.avancer(s, t);
      if (!passage && s.dans === 1) passage = { y: s.y, z: s.z };
    }
    c.vol = { frappe, sim: Ballon.depart(frappe), t0: performance.now(), but: s.but === "est", fin: s.but ? s.apres : Math.min(s.t, 3), passage };
    cn.rot = cap;
    m.joueur.geste("pied", m.t, 0.5);
    m.reseau.envoyer({ t: "geste", geste: "pied" });
  };
  const bilan = (v) => {
    c.tir++;
    if (v.but) {
      const lucarne = v.passage && Math.abs(v.passage.z - T.zc) > LUCARNE.z && v.passage.y > LUCARNE.y;
      c.buts++;
      if (lucarne) c.lucarnes++;
      c.score += lucarne ? 3 : 1;
      if (lucarne) retourTiming(m, "vert", "LUCARNE !", "+3 points");
      else retourTiming(m, "jaune", "BUT !", "+1 point");
    } else retourTiming(m, "rouge", "RATÉ");
    dessiner();
    if (c.tir >= POSTES.length * TIRS_PAR_POSTE) setTimeout(terminer, 700);
    else setTimeout(() => { if (!c.fini) placer(); }, 600);
  };

  tirer.addEventListener("pointerdown", (e) => { e.preventDefault(); charger(); });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) tirer.addEventListener(ev, lacher);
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
    m.scene.remove(balle);
    geo.dispose();
    el.remove();
    cn.bloque = false;
    cn.tangage = camera.tangage;
    cn.distance = camera.distance;
    m.joueur.effort(null);
    surFin();
  };
  const terminer = async () => {
    if (c.fini) return;
    nettoyer();
    const r = await m.api("/api/villa/scores", { method: "POST", body: JSON.stringify({ jeu: "foot", valeur: c.score, duree_ms: Math.round(performance.now() - c.debut) }) });
    if (r.ok) noterRecord(m, "foot", r.meilleur);
    m.ui.banniere(`⚽ ${c.score} point${c.score > 1 ? "s" : ""} (${c.buts} buts sur 10, ${c.lucarnes} lucarne${c.lucarnes > 1 ? "s" : ""})`, r.ok ? (r.record ? "Nouveau record personnel !" : `Votre record : ${r.meilleur} points.`) : r.message || "", { duree: 6500 });
    if (c.score >= 15) m.reseau.envoyer({ t: "dit", texte: `⚽ ${c.score} points au défi de tirs (${c.buts} buts, ${c.lucarnes} lucarnes) !` });
  };
  quitter.addEventListener("click", () => abandonner());
  function abandonner() {
    if (c.fini) return;
    nettoyer();
    m.ui.toast("Défi abandonné.", "Revenez quand vous voulez !", 1800);
  }

  return {
    abandonner,
    // la manette : B (style FC) ou A (classique) maintenu pour lever le ballon, relache pour tirer ; le stick droit vise
    manette(g) {
      const bouton = Disposition.pro() ? "b" : "a";
      if (g.appuis.has(bouton)) charger();
      if (!g.tenus.has(bouton) && c.charge !== null) lacher();
    },
    maj() {
      if (c.fini) return;
      const t = performance.now();
      if (c.charge !== null) {
        const p = jaugeA(t);
        curseur.style.left = `${p * 100}%`;
        m.joueur.effort(p);
      }
      const v = c.vol;
      if (!v) return;
      const s = (t - v.t0) / 1000;
      const avant = balle.position.clone();
      const p = Ballon.avancer(v.sim, Math.min(s, v.fin));
      balle.position.set(p.x, p.y, p.z);
      const d = balle.position.distanceTo(avant);
      if (d > 0.0001) balle.rotation.x += d / Ballon.RAYON;
      if (s >= v.fin + 0.35) { c.vol = null; bilan(v); }
    },
  };
}
