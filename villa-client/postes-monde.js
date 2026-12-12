// « Travailler » et « S'entrainer » DANS le monde (plan M3, B14) : plus de bouton qui lance un service depuis n'importe ou.
// On va au poste (le supermarche du caissier, le CHU de l'infirmier...) ou a l'endroit de la competence (salle de sport, bibliotheque...) :
// un bouton « Travailler ici » ou « S'entrainer ici » (touche E) y apparait, le personnage fait le geste, une ligne discrete en haut montre le service
// ou la seance. Le CLIENT AFFICHE : le salaire, le delai entre deux services, les horaires, l'energie, le plafond du jour et la progression des
// competences sont decides par le serveur (metier-travailler dans villa-serveur/ville-metiers.js, sims-debut / sims-fin dans ville-sims.js).
// Rien d'envoye ici n'est nouveau : memes messages { t: "vie", action: "metier-travailler" | "sims-debut" | "sims-fin" } qu'avant.
import * as V from "../lib/jeux/ville.js";
import * as S from "../lib/jeux/competences-sims.js";
import { metiersDe } from "../lib/jeux/villes.js";
import { PORTEE_PORTE } from "../lib/jeux/cartes/equivalents.js";
import { villeActive } from "./ville-active.js";
import { h } from "./interface.js";

const MARGE = 2.5;                 // le serveur accepte jusqu'a 3 m autour du lieu (ville-sims.js, ville-metiers.js)
const f = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;

// le joueur est-il dans ce lieu ? (ville a plan : la zone du lieu ; ville neuve du pays : la porte du meme genre)
export function dansLieu(vv, id, marge = MARGE) {
  const c = vv.m.controles.pos;
  const eq = vv.equivalentIci?.(id);
  if (eq && Math.hypot(c.x - eq.x, c.z - eq.z) < PORTEE_PORTE + marge) return true;
  const L = V.lieu(id);
  if (!L || !V.dansZone(c.x, c.z)) return false;
  const p = V.versLocal(c.x, c.z);
  return p.x > L.x0 - marge && p.x < L.x1 + marge && p.z > L.z0 - marge && p.z < L.z1 + marge;
}

const duree = (ms) => (ms >= 60000 ? `${Math.floor(ms / 60000)} min ${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")} s` : `${Math.max(1, Math.ceil(ms / 1000))} s`);

export function brancherPostes(vv) {
  const m = vv.m;
  const envoyer = (msg) => { try { m.reseau?.envoyer?.({ t: "vie", ...msg }); } catch { /* reseau ferme */ } };
  const bouton = h("button", { class: "b b-plein poste-bouton", type: "button", hidden: true });
  bouton.addEventListener("click", () => agir());
  document.body.append(bouton);
  let sims = null;                 // la derniere reponse du serveur { liste, seance }
  let actuel = null;               // ce que fait le bouton : { type, ... }
  let derniereDemande = 0;
  let travail = null;              // { fin } : le geste en cours
  vv.ecouter("sims", "postes", (msg) => { sims = msg; });

  const catalogue = () => { try { return metiersDe(villeActive()); } catch { return {}; } };

  // ce que le joueur peut faire ICI : travailler (un de ses postes est dans ce lieu) ou s'entrainer (une competence s'y pratique)
  const chercher = () => {
    if (!vv.enVille || m.carriere || m.place || m.controles.bloque || vv.volant || vv.enPassager || m.ui.panneauOuvert || document.querySelector(".carr-bulle")) return null;
    const cat = catalogue();
    for (const e of vv.metiers?.emplois || []) {
      const M = cat[e.id];
      if (M?.lieu && dansLieu(vv, M.lieu)) return { type: "travail", id: e.id, M, e };
    }
    if (sims?.seance) return null;
    for (const [id, C] of Object.entries(S.COMPETENCES)) {
      const ici = C.ou.find((o) => o !== "maison" && dansLieu(vv, o));
      const c = sims?.liste?.find((x) => x.id === id);
      if (ici && !(c && c.niveau >= S.NIVEAUX)) return { type: "sims", comp: id, C };
    }
    return null;
  };

  const agir = () => {
    if (!actuel || bouton.hidden) return;
    const t = m.t;
    if (actuel.type === "travail") {
      envoyer({ action: "metier-travailler", id: actuel.id });
      m.joueur.geste?.("check", t, 1.8);
      travail = { fin: performance.now() + 1800, texte: `${actuel.M.emoji} ${actuel.M.nom} · service en cours…` };
      setTimeout(() => envoyer({ action: "metier-liste" }), 700);
    } else if (actuel.type === "sims") {
      envoyer({ action: "sims-debut", comp: actuel.comp });
      m.joueur.geste?.("check", t, 1.4);
    }
  };

  const touche = (e) => {
    // Echap pendant une seance : on s'arrete (le serveur compte le temps passe sur place)
    if (e.key === "Escape" && sims?.seance && !m.ui.panneauOuvert) { envoyer({ action: "sims-fin" }); return; }
    if (e.code !== "KeyE" || bouton.hidden || m.ui.panneauOuvert || e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA") return;
    e.preventDefault();
    agir();
  };
  addEventListener("keydown", touche);

  // la ligne discrete en haut pendant une seance d'entrainement (et un service) : meme affichage que les activites du monde
  const ligne = h("div", { class: "monde-activite-score poste-ligne", hidden: true });
  document.body.append(ligne);
  const dessinerLigne = () => {
    const s = sims?.seance;
    let texte = "";
    if (travail && performance.now() < travail.fin) texte = travail.texte;
    else if (s) {
      const C = S.COMPETENCES[s.comp];
      const minutes = Math.max(0, Math.round((Date.now() - s.depuis) / 60000));
      texte = `${C?.emoji || "🎯"} Séance : ${C?.nom || s.comp} · ${minutes} min · reste sur place`;
    }
    ligne.hidden = !texte;
    if (texte && ligne.textContent !== texte) ligne.textContent = texte;
  };

  return {
    // chaque image (appele par vieville.js)
    maj() {
      const maintenant = performance.now();
      const nouveau = chercher();
      if (nouveau && maintenant - derniereDemande > 15000) { derniereDemande = maintenant; envoyer({ action: "metier-liste" }); envoyer({ action: "sims-liste" }); }
      actuel = nouveau;
      let texte = "";
      if (nouveau?.type === "travail") {
        const reste = Math.max(0, (nouveau.e.prochain || 0) - (maintenant - (vv.metiersRecuLe || maintenant)));
        texte = reste > 1000 ? `🛠️ ${nouveau.M.nom} · prochain service dans ${duree(reste)}` : `🛠️ Travailler ici (E) · ${f(nouveau.e.salaire || nouveau.M.salaire)}`;
      } else if (nouveau?.type === "sims") texte = `${nouveau.C.emoji} S’entraîner : ${nouveau.C.nom} (E)`;
      bouton.hidden = !texte;
      if (texte && bouton.textContent !== texte) bouton.textContent = texte;
      dessinerLigne();
    },
    // l'etat actuel (pour le banc)
    etat: () => ({ actuel, ligne: ligne.hidden ? "" : ligne.textContent, bouton: bouton.hidden ? "" : bouton.textContent }),
    arreter() { removeEventListener("keydown", touche); bouton.remove(); ligne.remove(); },
  };
}
