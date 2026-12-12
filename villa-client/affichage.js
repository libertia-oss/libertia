// Masquer l'affichage : trois niveaux (complet, essentiel, aucun), voir docs/G1_ECRAN.md.
// Le niveau est UNE classe sur la racine de la page (aff-essentiel, aff-aucun) : tout le reste est dans villa.css.
// Jamais masque, a aucun niveau : l'argent gagne ou perdu, le danger, la demande d'un joueur, les commandes, l'oeil.
import { h } from "./interface.js";

export const NIVEAUX = ["complet", "essentiel", "aucun"];
export const NOMS = { complet: "Complet", essentiel: "Essentiel", aucun: "Aucun" };
const CLE = "villa-affichage";
const ecouteurs = new Set();
let niveau = null;

const telephone = () => { try { return matchMedia("(hover: none), (max-width: 720px)").matches; } catch { return false; } };
const lire = () => { try { return localStorage.getItem(CLE); } catch { return null; } };
const ecrire = (v) => { try { localStorage.setItem(CLE, v); } catch { /* stockage indisponible : le choix vaut pour cette partie */ } };

// Un message de danger ou d'argent n'est jamais cache (toast et banniere recoivent la classe « danger »).
const DANGER = /recherch|prison|k\.?-?o\b|assomm|faim|soif|[ée]nergie|[ée]puis|sant[ée]|bless|danger|police|braqu|amende|affichage|[+\-−–]\s?\d[\d\s.,]*\s?(?:f\b|fcfa|€)|gagn[ée]|perd|d[ée]bit|pay[ée]/i;
export const estDanger = (texte) => DANGER.test(String(texte || ""));

export function niveauAffichage() {
  if (niveau === null) { const v = lire(); niveau = NIVEAUX.includes(v) ? v : telephone() ? "essentiel" : "complet"; }
  return niveau;
}

export function ecouterAffichage(f) { ecouteurs.add(f); return () => ecouteurs.delete(f); }

export function fixerAffichage(n, { retenir = true } = {}) {
  if (!NIVEAUX.includes(n)) return;
  niveau = n;
  if (retenir) ecrire(n);
  const racine = document.documentElement;
  for (const x of NIVEAUX) racine.classList.toggle(`aff-${x}`, x === n);
  const bouton = document.querySelector(".aff-oeil");
  if (bouton) {
    bouton.dataset.niveau = n;
    const texte = `Affichage : ${NOMS[n].toLowerCase()} (touche H ou ce bouton pour changer)`;
    bouton.title = texte;
    bouton.setAttribute("aria-label", texte);
    bouton.querySelector(".aff-n").textContent = String(NIVEAUX.indexOf(n) + 1);
  }
  for (const f of ecouteurs) f(n);
}

export function suivantAffichage() {
  const n = NIVEAUX[(NIVEAUX.indexOf(niveauAffichage()) + 1) % NIVEAUX.length];
  fixerAffichage(n);
  return n;
}

// Pose le bouton œil et la touche H. `ui` : l'Interface (hud, basculerChat, toast) ; ui.enVoiture() dit si on conduit.
export function installerAffichage(ui) {
  const oeil = h("button", { class: "b b-rond aff-oeil", type: "button", onclick: () => annoncer(suivantAffichage()) },
    h("span", { class: "aff-icone", texte: "👁" }), h("small", { class: "aff-n" }));
  const annoncer = (n) => ui.toast(`👁 Affichage : ${NOMS[n].toLowerCase()}`, n === "aucun" ? "Touche H ou bouton 👁 pour tout réafficher" : "", n === "aucun" ? 3600 : 1800);
  ui.hud.querySelector(".outils")?.append(oeil);
  // la discussion (ouverte d'office sur ordinateur) se range aux niveaux reduits, et se rouvre en revenant au complet
  let memoire = null;
  const chat = (n) => {
    if (telephone()) return;
    if (n !== "complet") { if (memoire === null) memoire = ui.chatOuvert; if (ui.chatOuvert) ui.basculerChat(false, false); }
    else if (memoire !== null) { if (memoire) ui.basculerChat(true, false); memoire = null; }
  };
  ecouterAffichage(chat);
  addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "h" || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest?.("input, textarea, select") || ui.panneauOuvert) return;
    if (ui.enVoiture?.()) return;                        // en voiture, H reste le klaxon
    e.stopImmediatePropagation();                        // H ne masque plus le guide : le guide a son bouton
    annoncer(suivantAffichage());
  }, true);
  fixerAffichage(niveauAffichage(), { retenir: false });
  chat(niveauAffichage());
}
