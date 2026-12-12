// Le defilement des vehicules (garages, garage auto, atelier) : fleches a l'ecran, touches gauche/droite, balayage du doigt
// et manette (croix directionnelle ou stick gauche). Un seul code pour les trois ecrans.
import { h } from "./interface.js";

// l'index suivant (pas = +1) ou precedent (pas = -1), en boucle ; -1 si la liste est vide
export function indexVoisin(i, n, pas) {
  if (!n) return -1;
  return (((i + pas) % n) + n) % n;
}

const CHAMPS = new Set(["INPUT", "SELECT", "TEXTAREA"]);

// Le doigt (ou la souris) : un glisse net a l'horizontale sur « zone » change de voiture. Renvoie une fonction qui debranche.
export function balayage(zone, { precedent, suivant, actif = () => true }) {
  let depart = null;
  const bas = (e) => { depart = { x: e.clientX, y: e.clientY, t: performance.now() }; };
  const haut = (e) => {
    if (!depart) return;
    const dx = e.clientX - depart.x;
    const dy = e.clientY - depart.y;
    const vite = performance.now() - depart.t < 900;
    depart = null;
    if (vite && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5 && actif()) (dx > 0 ? precedent : suivant)();
  };
  const annuler = () => { depart = null; };
  zone.addEventListener("pointerdown", bas);
  zone.addEventListener("pointerup", haut);
  zone.addEventListener("pointercancel", annuler);
  return () => { zone.removeEventListener("pointerdown", bas); zone.removeEventListener("pointerup", haut); zone.removeEventListener("pointercancel", annuler); };
}

// Touches gauche/droite et manette (croix ou stick gauche, ~8 fois par seconde, un appui = un pas).
// « actif() » dit si ce defilement doit repondre (plusieurs garages dans un meme menu). Renvoie une fonction qui debranche.
export function clavierManette({ precedent, suivant, actif = () => true }) {
  const clavier = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (e.altKey || e.ctrlKey || e.metaKey || !actif()) return;
    if (CHAMPS.has(e.target?.tagName) || e.target?.isContentEditable) return;   // pas de vol de fleches a un champ
    e.preventDefault();
    (e.key === "ArrowLeft" ? precedent : suivant)();
  };
  document.addEventListener("keydown", clavier);
  let avant = 0;
  const minuteur = setInterval(() => {
    let pads = [];
    try { pads = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { pads = []; }
    const pad = pads.find((p) => p && p.connected);
    if (!pad || !actif()) { avant = 0; return; }
    const x = pad.axes?.[0] || 0;
    const etat = pad.buttons?.[14]?.pressed || x < -0.6 ? -1 : pad.buttons?.[15]?.pressed || x > 0.6 ? 1 : 0;
    if (etat && etat !== avant) (etat < 0 ? precedent : suivant)();
    avant = etat;
  }, 120);
  return () => { document.removeEventListener("keydown", clavier); clearInterval(minuteur); };
}

// Tout ensemble (un seul vehicule affiche a la fois : atelier, garage auto). Renvoie { fermer }.
export function brancherDefilement(zone, commandes) {
  const a = balayage(zone, commandes);
  const b = clavierManette(commandes);
  return { fermer: () => { a(); b(); } };
}

// La barre « ◀ nom · etat ▶ » + points + (option) bouton de vue d'ensemble. Renvoie { el, maj({ n, i, titre, detail, ensemble }) }.
export function barreDefilement({ precedent, suivant, ensemble = null }) {
  const gauche = h("button", { class: "b defile-fleche", type: "button", title: "Voiture précédente", "aria-label": "Voiture précédente", texte: "◀", onclick: precedent });
  const droite = h("button", { class: "b defile-fleche", type: "button", title: "Voiture suivante", "aria-label": "Voiture suivante", texte: "▶", onclick: suivant });
  const titre = h("strong", { class: "defile-titre" });
  const detail = h("small", { class: "defile-detail" });
  const points = h("div", { class: "defile-points", "aria-hidden": "true" });
  const vue = ensemble ? h("button", { class: "b defile-vue", type: "button", texte: "🔭 Vue d’ensemble", onclick: ensemble }) : null;
  const el = h("div", { class: "defile-barre", role: "group", "aria-label": "Choisir un véhicule" },
    gauche, h("div", { class: "defile-info", "aria-live": "polite" }, titre, detail, points), droite, ...(vue ? [vue] : []));
  const maj = ({ n, i, texte, etat, vueEnsemble = false }) => {
    el.hidden = n < 1;
    gauche.disabled = droite.disabled = n < 2;
    titre.textContent = texte;
    detail.textContent = etat;
    points.replaceChildren(...Array.from({ length: Math.min(n, 12) }, (_, k) => h("i", { class: !vueEnsemble && k === i ? "on" : "" })));
    points.hidden = n < 2;
    if (vue) { vue.hidden = n < 2; vue.classList.toggle("b-plein", vueEnsemble); vue.setAttribute("aria-pressed", vueEnsemble ? "true" : "false"); }
  };
  return { el, maj };
}
