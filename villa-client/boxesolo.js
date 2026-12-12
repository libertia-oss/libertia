// L'entrainement de boxe, seul, sur le ring : un partenaire invisible tient des pattes d'ours (cibles).
// Une cible s'allume : rouge en haut (a gauche ou a droite) = POING, bleue en bas = PIED. On frappe la bonne,
// a temps. Plus on enchaine, plus les cibles vont vite ; une erreur casse la serie. 45 secondes.
// Pas de bot adversaire : on s'entraine contre la montre et son record.
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { h } from "./interface.js";
import { Disposition, Sons, retourTiming, vibrer } from "./sport-outils.js";

const DUREE = 45000;
// ou se tiennent les cibles, devant le boxeur (a droite +, en hauteur, en profondeur)
const CIBLES = [
  { id: "g", type: "poing", x: -0.5, y: 1.45, z: 0.75 },
  { id: "d", type: "poing", x: 0.5, y: 1.45, z: 0.75 },
  { id: "b", type: "pied", x: 0, y: 0.75, z: 0.9 },
  { id: "e", type: "esquive", x: 0, y: 1.75, z: 0.8 },      // une pate qui balance : il faut esquiver (N)
];

export function entrainementBoxe(moteur, ring, surFin) {
  const m = moteur;
  const cn = m.controles;
  const c = { debut: performance.now(), score: 0, serie: 0, meilleureSerie: 0, touches: 0, ratees: 0, cible: null, fini: false };
  const camera = { tangage: cn.tangage, distance: cn.distance };

  // ---- le boxeur au centre du ring, face au nord ; les cibles devant lui
  cn.teleporter(ring.x, ring.z + 0.6, Math.PI);
  cn.bloque = true;
  cn.lacet = 0.75;
  cn.tangage = 0.25;
  cn.distance = 3.6;
  m.joueur.gants?.("#D7263D");
  const geo = new CylinderGeometry(0.16, 0.16, 0.08, 20);
  const eteint = new MeshStandardMaterial({ color: "#3A3F47", roughness: 0.6 });
  const rouge = new MeshStandardMaterial({ color: "#EF4444", emissive: "#B91C1C", emissiveIntensity: 0.9, roughness: 0.5 });
  const bleu = new MeshStandardMaterial({ color: "#3B82F6", emissive: "#1D4ED8", emissiveIntensity: 0.9, roughness: 0.5 });
  const vert = new MeshStandardMaterial({ color: "#22C55E", emissive: "#15803D", emissiveIntensity: 0.9, roughness: 0.5 });
  const groupe = new Group();
  const pads = CIBLES.map((d) => {
    const p = new Mesh(geo, eteint);
    p.rotation.x = Math.PI / 2;
    p.position.set(d.x, d.y, d.z);
    groupe.add(p);
    return p;
  });
  // devant le boxeur (qui regarde vers -z) : on tourne le groupe avec lui
  groupe.position.set(cn.pos.x, ring.h || 0, cn.pos.z);
  groupe.rotation.y = Math.PI;
  m.scene.add(groupe);

  // ---- l'ecran
  const elScore = h("b", { class: "score" });
  const elChrono = h("b", { class: "chrono" });
  const elSerie = h("small", { class: "serie-boxe" });
  const boutons = h("div", { class: "rangee" },
    h("button", { class: "b b-plein", type: "button", texte: "👊 Poing", onpointerdown: (e) => { e.preventDefault(); frapper("poing"); } }),
    h("button", { class: "b b-plein", type: "button", texte: "🦶 Pied", onpointerdown: (e) => { e.preventDefault(); frapper("pied"); } }),
    h("button", { class: "b b-plein", type: "button", texte: "💨 Esquive", onpointerdown: (e) => { e.preventDefault(); frapper("esquive"); } }));
  const quitter = h("button", { class: "b", type: "button", texte: "Quitter", onclick: () => abandonner() });
  const el = h("div", { class: "hud-basket hud-boxe-solo" },
    h("div", { class: "rangee basket-tete" }, elChrono, elScore), elSerie, boutons, h("div", { class: "rangee" }, quitter),
    h("small", { texte: m.telephone ? "Rouge en haut : Poing. Bleue en bas : Pied. Verte : Esquive. Vite et sans erreur !" : "Rouge : J (poing). Bleue : K (pied). Verte : N (esquive). Enchaînez : le combo multiplie les points. Échap : quitter." }));
  m.ui.hud.append(el);

  // une nouvelle cible, un peu plus vite a chaque serie (0,95 s au debut, 0,45 s au mieux)
  const delai = () => Math.max(450, 950 - c.serie * 25);
  const allumer = () => {
    if (c.fini) return;
    const i = Math.floor(Math.random() * CIBLES.length);
    c.cible = { i, t0: performance.now(), fin: performance.now() + delai() };
    pads.forEach((p, k) => { p.material = k === i ? (CIBLES[i].type === "poing" ? rouge : CIBLES[i].type === "pied" ? bleu : vert) : eteint; });
  };
  const eteindre = () => { c.cible = null; for (const p of pads) p.material = eteint; };
  let prochaine = setTimeout(allumer, 900);

  let bras = 0;
  function frapper(type) {
    if (c.fini) return;
    // les poings alternent jab et direct, comme a l'entrainement
    const geste = type === "pied" ? "pied" : (bras++ % 2 ? "direct" : "jab");
    if (type === "esquive") m.monde.collisions.deplacer(cn.pos, (bras % 2 ? 0.35 : -0.35), 0);
    else {
      m.joueur.geste(geste, m.t, geste === "jab" ? 0.3 : geste === "pied" ? 0.55 : 0.42);
      m.reseau.envoyer({ t: "geste", geste });
    }
    const cible = c.cible;
    if (!cible) return;                             // frapper dans le vide ne coute rien
    if (CIBLES[cible.i].type === type) {
      const vite = 1 - (performance.now() - cible.t0) / (cible.fin - cible.t0);
      c.touches++;
      c.serie++;
      Sons.jouer("poing", { v: 0.9 });
      if (c.serie % 5 === 0) { Sons.jouer("succes", { v: 0.7 }); vibrer(25); }
      c.meilleureSerie = Math.max(c.meilleureSerie, c.serie);
      // le combo : +10 % par touche de la serie, jusqu'a +50 %
      c.score += Math.round((10 + Math.round(vite * 10) + Math.min(20, c.serie)) * (1 + Math.min(0.5, 0.1 * (c.serie - 1))));
      if (c.serie >= 2 && c.serie % 5 === 0) retourTiming(m, "vert", `COMBO x${c.serie}`);
      else if (vite > 0.6) retourTiming(m, "vert", "RÉFLEXE !");
    } else {
      c.ratees++;
      c.serie = 0;
      Sons.jouer("garde", { v: 0.8 });
      retourTiming(m, "rouge", "MAUVAIS COUP", { poing: "C’était un poing.", pied: "C’était un pied.", esquive: "C’était une esquive." }[CIBLES[cible.i].type]);
    }
    eteindre();
    clearTimeout(prochaine);
    prochaine = setTimeout(allumer, 220 + Math.random() * 280);
  }

  const clavier = (e) => {
    if (e.target.closest?.("input, textarea") || e.repeat || e.type !== "keydown") return;
    const k = e.key.toLowerCase();
    if (k !== "j" && k !== "k" && k !== "n") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    frapper(k === "j" ? "poing" : k === "k" ? "pied" : "esquive");
  };
  addEventListener("keydown", clavier, true);

  const nettoyer = () => {
    c.fini = true;
    clearTimeout(prochaine);
    removeEventListener("keydown", clavier, true);
    m.scene.remove(groupe);
    geo.dispose();
    for (const x of [eteint, rouge, bleu, vert]) x.dispose();
    el.remove();
    m.joueur.gants?.(null);
    cn.bloque = false;
    cn.tangage = camera.tangage;
    cn.distance = camera.distance;
    // on redescend du ring, du cote de l'entrainement
    cn.teleporter(ring.x, ring.z - ring.cote / 2 - 1.2, 0);
    surFin();
  };
  const terminer = async () => {
    if (c.fini) return;
    nettoyer();
    const r = await m.api("/api/villa/scores", { method: "POST", body: JSON.stringify({ jeu: "boxe", valeur: c.score, duree_ms: DUREE }) });
    m.ui.banniere(`🥊 ${c.score} points (${c.touches} touches, série de ${c.meilleureSerie})`, r.ok ? (r.record ? "Nouveau record personnel !" : `Votre record : ${r.meilleur} points.`) : r.message || "", { duree: 6500 });
  };
  function abandonner() {
    if (c.fini) return;
    nettoyer();
    m.ui.toast("Entraînement arrêté.", "Revenez quand vous voulez !", 1800);
  }

  return {
    boxe: true,                                      // en garde, poings leves (voir codeActivite)
    abandonner,
    // la manette, comme sur le ring : X / Y poing, B pied, A ou LB esquive (style jeux de boxe) ; classique : A poing, B pied, X esquive
    manette(g) {
      const ap = g.appuis;
      if (Disposition.pro()) {
        if (ap.has("x") || ap.has("y")) frapper("poing");
        if (ap.has("b") || ap.has("rb")) frapper("pied");
        if (ap.has("a") || ap.has("lb")) frapper("esquive");
      } else {
        if (ap.has("a")) frapper("poing");
        if (ap.has("b")) frapper("pied");
        if (ap.has("x") || ap.has("lb")) frapper("esquive");
      }
    },
    maj() {
      if (c.fini) return;
      const t = performance.now();
      const reste = Math.max(0, DUREE - (t - c.debut));
      elChrono.textContent = `🥊 ${Math.ceil(reste / 1000)} s`;
      elScore.textContent = `${c.score} pts`;
      elSerie.textContent = c.serie >= 3 ? `🔥 Série de ${c.serie}` : `Touches : ${c.touches} · erreurs : ${c.ratees}`;
      // une cible pas frappee a temps : la serie est perdue
      if (c.cible && t > c.cible.fin) {
        c.ratees++;
        c.serie = 0;
        eteindre();
        clearTimeout(prochaine);
        prochaine = setTimeout(allumer, 300);
      }
      // la cible allumee palpite un peu
      if (c.cible) pads[c.cible.i].scale.setScalar(1 + Math.sin(t / 60) * 0.06);
      if (reste <= 0) terminer();
    },
  };
}
