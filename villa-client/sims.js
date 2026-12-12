// L'appli « 🎯 Compétences » (facon Sims) : 5 niveaux par competence, environ 2 heures de pratique par niveau, sur place.
// Le serveur compte le temps (villa-serveur/ville-sims.js) ; ici on lance et on arrete la seance, et on suit les progres.
import * as S from "../lib/jeux/competences-sims.js";
import * as V from "../lib/jeux/ville.js";
import { h } from "./interface.js";
import { dansLieu } from "./postes-monde.js";

const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });

export function ouvrirSims(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "sims comptoir" });
  let etat = null;
  const dessiner = () => {
    if (!etat) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    const s = etat.seance;
    corps.replaceChildren(
      h("p", { class: "note", texte: `Entraînez-vous sur place : environ ${S.MINUTES_PAR_NIVEAU / 60} heures de pratique par niveau, ${S.NIVEAUX} niveaux. La séance s’arrête si vous partez, et au bout de 45 minutes.` }),
      s ? h("p", { class: "succes", texte: `⏱️ Séance en cours : ${S.COMPETENCES[s.comp]?.nom} (depuis ${Math.max(0, Math.round((Date.now() - s.depuis) / 60000))} min)` }) : "",
      h("ul", { class: "articles" }, ...etat.liste.map((c) => h("li", {},
        h("span", { texte: `${c.emoji} ${c.nom} · niveau ${c.niveau}/${S.NIVEAUX}` }),
        h("progress", { max: "1", value: String(c.niveau >= S.NIVEAUX ? 1 : c.progres), "aria-label": `Progrès en ${c.nom}` }),
        h("small", { texte: `${c.texte} · Où : ${c.ou.map((o) => (o === "maison" ? "chez soi" : V.lieu(o)?.nom || o)).join(", ")}` }),
        s?.comp === c.id
          ? h("button", { class: "b", type: "button", texte: "⏹ Arrêter", onclick: () => envoyer(m, { action: "sims-fin" }) })
          : c.niveau >= S.NIVEAUX ? h("small", { texte: "Niveau maximum" })
          // (M3) on s'entraine SUR PLACE : le bouton ▶ a disparu des lieux ; au bon endroit, le bouton « S'entraîner » apparait dans le monde (E) ; ailleurs,
          // on est guide jusque-la. Chez soi (« maison »), le serveur reconnait la parcelle : le bouton reste, il n'y a pas de lieu a rejoindre.
          : h("span", { class: "rangee" },
            c.ou.includes("maison") ? h("button", { class: "b b-plein", type: "button", texte: "▶ S’entraîner chez moi", disabled: s ? true : undefined, onclick: () => envoyer(m, { action: "sims-debut", comp: c.id }) }) : "",
            c.ou.some((o) => o !== "maison" && dansLieu(vv, o)) ? h("small", { class: "succes", texte: "📍 Tu es au bon endroit : appuie sur E (ou le bouton « S’entraîner » à l’écran)." })
              : c.ou.find((o) => o !== "maison" && V.lieu(o)) ? h("button", { class: "b", type: "button", texte: "🗺️ Y aller", onclick: () => { const L = V.lieu(c.ou.find((o) => o !== "maison" && V.lieu(o))); m.ui.fermerPanneau(); vv.poserRepere(L.entree.x, L.entree.z, L.nom, L.id); vv.ouvrirCarte(); } }) : "")))));
  };
  vv.ecouter("sims", "appli", (msg) => { etat = msg; if (msg.fin) m.ui.toast("🎯 Compétences", msg.fin, 3500); dessiner(); });
  dessiner();
  envoyer(m, { action: "sims-liste" });
  m.ui.ouvrirPanneau("🎯 Compétences", corps, {});
}
