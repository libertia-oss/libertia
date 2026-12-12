// Le skate de la villa : des figures en l'air, des combos et un score (a la maniere des jeux de skate).
//  - Espace : ollie (et on quitte le rail) ; les bosses, le tremplin et les quarters envoient en l'air.
//  - En l'air : J = kickflip, K = pop shove-it, L (maintenu) = grab, fleches = rotations (180, 360, 540…).
//  - Retomber sur le rail dans son axe : grind (des points a chaque metre).
//  - Atterrir pendant une figure, ou de travers : chute, le combo est perdu.
//  Un combo = toutes les figures depuis le dernier contact propre avec le sol, multipliees par leur nombre.
//  Comme dans les jeux de skate : une figure demandee juste avant l'ollie (0,3 s) part des qu'on decolle ; une reception
//  presque droite est redressee (tolerance de 0,8 rad), bien droite elle est « parfaite » (+20 % sur le combo).
//  Manette : A ollie, X kickflip, B pop shove-it (en l'air), Y ou RB (maintenu) grab, stick gauche en l'air : rotations.
// A la fin de la session (on descend du skate), le score part au classement du site.
import { h } from "./interface.js";
import { retourTiming, Sons } from "./sport-outils.js";
import { noterRecord } from "./fiches.js";

const FIGURES = {
  kickflip: { nom: "Kickflip", points: 200, duree: 0.42 },
  shoveit: { nom: "Pop shove-it", points: 180, duree: 0.42 },
};

export function demarrerSkate(moteur) {
  if (moteur.skate) return moteur.skate;
  const c = moteur.controles;
  const av = moteur.joueur;
  const s = { score: 0, meilleurCombo: 0, combo: [], figure: null, grab: null, envol: null, t0: performance.now() };
  const elScore = h("b", { class: "skate-score", texte: "0" });
  const elCombo = h("span", { class: "skate-combo" });
  const elFigure = h("span", { class: "skate-figure", "aria-live": "polite" });
  const boutons = moteur.telephone
    ? h("div", { class: "rangee" },
      h("button", { class: "b", type: "button", texte: "Flip", onpointerdown: () => figure("kickflip") }),
      h("button", { class: "b", type: "button", texte: "Shove", onpointerdown: () => figure("shoveit") }),
      h("button", { class: "b", type: "button", texte: "Grab", onpointerdown: () => grab(true), onpointerup: () => grab(false), onpointerleave: () => grab(false) }))
    : h("small", { texte: "Espace : ollie · J kickflip, K shove-it (même juste avant l’ollie), L grab, ← → rotations · manette : A ollie, X flip, B shove-it, Y grab" });
  const el = h("div", { class: "hud-skate", role: "status" }, h("span", { class: "skate-titre", texte: "🛹 Session skate" }), elScore, elCombo, elFigure, boutons);
  moteur.ui.hud.append(el);

  let minuteurFigure = 0;
  const annoncer = (texte, classe = "") => {
    elFigure.textContent = texte;
    elFigure.className = `skate-figure ${classe}`;
    clearTimeout(minuteurFigure);
    minuteurFigure = setTimeout(() => { elFigure.textContent = ""; }, 1600);
  };
  const ajouter = (nom, points) => {
    s.combo.push({ nom, points: Math.round(points) });
    const total = s.combo.reduce((a, f) => a + f.points, 0);
    elCombo.textContent = `${s.combo.map((f) => f.nom).join(" + ")} · ${total} × ${Math.min(5, s.combo.length)}`;
  };
  const geste = (nom, duree) => {
    av.geste(nom, moteur.t, duree);
    moteur.reseau.envoyer({ t: "geste", geste: nom });
  };

  // ---- les figures en l'air
  function figure(id) {
    // pas encore en l'air : la figure est gardee et part au decollage (voir suivre)
    if (!c.enLAir && !c.grind) { s.tampon = { id, t: performance.now() }; return; }
    if (!c.enLAir || s.figure || c.grind) return;
    s.figure = { id, t0: performance.now() };
    ajouter(FIGURES[id].nom, FIGURES[id].points);
    annoncer(`${FIGURES[id].nom} !`);
    geste(id, FIGURES[id].duree);
    setTimeout(() => { if (s.figure?.id === id) s.figure = null; }, FIGURES[id].duree * 1000);
  }
  function grab(oui) {
    if (oui && c.enLAir && !s.grab && !c.grind) {
      s.grab = { t0: performance.now() };
      geste("grab", 3);
    } else if (!oui && s.grab) {
      const tenu = (performance.now() - s.grab.t0) / 1000;
      s.grab = null;
      av.geste("rien", moteur.t, 0.01);
      if (tenu > 0.15) { ajouter("Grab", Math.min(400, 60 + tenu * 220)); annoncer(`Grab ${tenu.toFixed(1).replace(".", ",")} s`); }
    }
  }
  const touches = (e) => {
    if (e.target.closest?.("input, textarea") || moteur.ui.panneauOuvert) return;
    const k = e.key.toLowerCase();
    if (e.type === "keydown" && !e.repeat && k === "j") figure("kickflip");
    if (e.type === "keydown" && !e.repeat && k === "k") figure("shoveit");
    if (k === "l") grab(e.type === "keydown");
  };
  addEventListener("keydown", touches);
  addEventListener("keyup", touches);

  // ---- ce que la physique nous dit
  c.surEnvol = (type) => {
    Sons.jouer("roulette", { v: 0.8 });
    s.envol = { type, y0: c.y, max: c.y };
    ajouter(type === "rampe" ? "Air" : type === "bosse" ? "Saut" : "Ollie", type === "rampe" ? 120 : type === "bosse" ? 60 : 30);
  };
  c.surGrind = (debut, metres = 0) => {
    if (debut) { annoncer("50-50 Grind !"); geste("grind", 5); return; }
    av.geste("rien", moteur.t, 0.01);
    if (metres > 0.5) ajouter(`Grind ${metres.toFixed(1).replace(".", ",")} m`, metres * 70);
  };
  c.surAtterrissage = (spin) => {
    Sons.jouer("reception", { v: 0.8 });
    const env = s.envol;
    s.envol = null;
    if (s.grab) grab(false);
    const f = s.figure;
    const tropTot = f && (performance.now() - f.t0) / 1000 < FIGURES[f.id].duree * 0.7;
    const n = Math.round(Math.abs(spin) / Math.PI);
    const reste = Math.abs(Math.abs(spin) - n * Math.PI);
    const travers = reste > 0.8;
    if (tropTot || travers) return chute(tropTot ? "Figure pas finie !" : "Réception de travers !");
    s.figure = null;
    // une reception bien droite apres de vraies figures : parfaite, le combo gagne 20 %
    s.parfaite = reste < 0.25 && s.combo.length >= 2;
    if (n >= 1) ajouter(`${n * 180}`, n * 150 * (n >= 3 ? 1.4 : 1));
    if (env && env.max - env.y0 > 0.8) ajouter(`Hauteur ${(env.max - env.y0).toFixed(1).replace(".", ",")} m`, (env.max - env.y0) * 60);
    encaisser();
  };
  function encaisser() {
    if (!s.combo.length) return;
    const total = s.combo.reduce((a, f) => a + f.points, 0);
    const mult = Math.min(5, s.combo.length);
    const gain = Math.round(total * mult * (s.parfaite ? 1.2 : 1));
    // un simple ollie ne compte presque rien : ce sont les figures qui paient
    s.score += gain;
    s.meilleurCombo = Math.max(s.meilleurCombo, gain);
    elScore.textContent = s.score.toLocaleString("fr-FR");
    if (s.combo.length > 1) annoncer(`+${gain.toLocaleString("fr-FR")} ${mult > 1 ? `(× ${mult})` : ""}`, "gain");
    if (s.parfaite) retourTiming(moteur, "vert", "RÉCEPTION PARFAITE", `+${gain.toLocaleString("fr-FR")} (+20 %)`);
    else if (mult >= 3) retourTiming(moteur, "jaune", `COMBO × ${mult}`, `+${gain.toLocaleString("fr-FR")}`);
    s.parfaite = false;
    s.combo = [];
    elCombo.textContent = "";
  }
  function chute(pourquoi) {
    s.combo = [];
    s.figure = null;
    elCombo.textContent = "";
    annoncer(`💥 Chute — ${pourquoi}`, "chute");
    geste("chute", 1);
    c.elan = { x: 0, z: 0 };
    c.bloque = true;
    setTimeout(() => { if (moteur.skate === session && c.mode === "skate") c.bloque = false; }, 900);
  }

  // hauteur atteinte (pour le bonus) : on la releve a chaque image
  let image = 0;
  const suivre = () => {
    if (s.envol && c.y > s.envol.max) s.envol.max = c.y;
    // la figure demandee juste avant l'ollie part au decollage
    if (s.tampon && (c.enLAir || performance.now() - s.tampon.t > 300)) {
      const t = s.tampon;
      s.tampon = null;
      if (c.enLAir && performance.now() - t.t <= 300) figure(t.id);
    }
    // on ne garde pas un combo en roulant : il s'encaisse au premier contact propre (deja fait) ;
    // ici on nettoie un combo reste en suspens (sortie du rail sans saut, par exemple)
    if (!c.enLAir && !c.grind && s.combo.length && !s.envol) encaisser();
    image = requestAnimationFrame(suivre);
  };
  image = requestAnimationFrame(suivre);

  let grabManette = false;
  const session = {
    // la manette (rend vrai : les boutons sont pris) : A ollie, X kickflip, B pop shove-it, Y ou RB grab (maintenu)
    manette(g) {
      if (c.mode !== "skate") return false;
      if (g.appuis.has("a")) c.sauter();
      if (g.appuis.has("x")) figure("kickflip");
      // au sol, B et Y gardent leur role habituel (descendre, telephone)
      if (g.appuis.has("b")) { if (c.enLAir || c.grind) figure("shoveit"); else c.surArret?.(); }
      if (g.appuis.has("y") && !c.enLAir && !c.grind) c.surTelephone?.();
      const tenu = (g.tenus.has("y") || g.tenus.has("rb")) && (c.enLAir || grabManette);
      if (tenu !== grabManette) { grabManette = tenu; grab(tenu); }
      return true;
    },
    async fermer() {
      cancelAnimationFrame(image);
      removeEventListener("keydown", touches);
      removeEventListener("keyup", touches);
      clearTimeout(minuteurFigure);
      c.surEnvol = null;
      c.surGrind = null;
      c.surAtterrissage = null;
      if (c.grind) c.quitterGrind(0);
      c.bloque = false;
      el.remove();
      moteur.skate = null;
      const duree = Math.round(performance.now() - s.t0);
      if (s.score < 100) return;
      const r = await moteur.api("/api/villa/scores", { method: "POST", body: JSON.stringify({ jeu: "skate", valeur: s.score, duree_ms: duree }) });
      if (r.ok) noterRecord(moteur, "skate", r.meilleur);
      moteur.ui.banniere(`🛹 Session : ${s.score.toLocaleString("fr-FR")} points`, r.ok ? (r.record ? "Nouveau record personnel !" : `Votre record : ${Number(r.meilleur).toLocaleString("fr-FR")}.`) : r.message || "", { duree: 6000 });
    },
  };
  moteur.skate = session;
  return session;
}
