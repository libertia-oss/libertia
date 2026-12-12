// L'appli « 👥 Groupes » du telephone : rejoindre, quitter, creer un groupe, et discuter dans ceux dont on fait partie.
// Le serveur tient les groupes (villa-serveur/ville-groupes.js).
import * as G from "../lib/jeux/groupes.js";
import * as Vie from "../lib/jeux/vie.js";
import { h } from "./interface.js";

const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });
const fils = new Map();          // id du groupe -> messages recus

export function ouvrirGroupes(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "groupes comptoir" });
  let etat = null;
  let ouvert = null;             // le groupe dont on lit la discussion
  const dessiner = () => {
    if (!etat) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    if (ouvert) {
      const g = etat.liste.find((x) => x.id === ouvert);
      const fil = fils.get(ouvert) || [];
      const champ = h("input", { type: "text", maxlength: String(G.MESSAGE_MAX), placeholder: `Écrire au groupe ${g?.nom || ""}…`, "aria-label": "Message au groupe" });
      const dire = () => { const t = champ.value.trim(); if (!t) return; envoyer(m, { action: "groupe-dire", id: ouvert, texte: t }); champ.value = ""; };
      champ.addEventListener("keydown", (e) => { if (e.key === "Enter") dire(); e.stopPropagation(); });
      const liste = h("ul", { class: "fil" }, ...(fil.length ? fil.map((x) => h("li", { class: x.de === m.moi.id ? "moi" : null }, h("b", { texte: `${x.nom} : ` }), x.texte)) : [h("li", { class: "systeme", texte: "Pas encore de message. Lancez la discussion !" })]));
      corps.replaceChildren(
        h("button", { class: "b", type: "button", texte: "‹ Tous les groupes", onclick: () => { ouvert = null; dessiner(); } }),
        h("h4", { texte: `${g?.emoji || "👥"} ${g?.nom || ""} · ${g?.n || 0} membre(s)` }),
        liste,
        h("div", { class: "rangee" }, champ, h("button", { class: "b b-plein", type: "button", texte: "Envoyer", onclick: dire })),
        h("button", { class: "b b-danger", type: "button", texte: "Quitter ce groupe", onclick: () => { if (confirm(`Quitter ${g?.nom} ?`)) { envoyer(m, { action: "groupe-quitter", id: ouvert }); ouvert = null; } } }));
      liste.scrollTop = liste.scrollHeight;
      return;
    }
    const nom = h("input", { type: "text", maxlength: "24", placeholder: "Nom du nouveau groupe", "aria-label": "Nom du groupe" });
    const emoji = h("input", { type: "text", maxlength: "4", placeholder: "👥", "aria-label": "Emoji", style: { width: "4em" } });
    corps.replaceChildren(
      h("p", { class: "note", texte: `Rejoignez jusqu’à ${G.MAX_PAR_JOUEUR} groupes et discutez avec leurs membres.` }),
      h("ul", { class: "articles" }, ...etat.liste.map((g) => h("li", {},
        h("span", { texte: `${g.emoji} ${g.nom}${g.officiel ? "" : ` · créé par ${g.createur || "un joueur"}`}` }),
        h("small", { texte: `${g.n} membre(s)${g.texte ? ` · ${g.texte}` : ""}` }),
        g.moi
          ? h("button", { class: "b b-plein", type: "button", texte: "💬 Discuter", onclick: () => { ouvert = g.id; envoyer(m, { action: "groupe-fil", id: g.id }); dessiner(); } })
          : h("button", { class: "b", type: "button", texte: "Rejoindre", onclick: () => envoyer(m, { action: "groupe-rejoindre", id: g.id }) })))),
      h("h4", { texte: `Créer un groupe (${Vie.francs(G.PRIX_CREATION)})` }),
      h("div", { class: "rangee" }, emoji, nom, h("button", { class: "b b-plein", type: "button", texte: "Créer", onclick: () => envoyer(m, { action: "groupe-creer", nom: nom.value, emoji: emoji.value }) })));
  };
  vv.ecouter("groupes", "appli", (msg) => { etat = msg; if (ouvert && !msg.miens.includes(ouvert)) ouvert = null; dessiner(); });
  vv.ecouter("groupe-msg", "appli", (msg) => {
    if (msg.fil) fils.set(msg.id, msg.fil);
    if (msg.nouveau) { const l = fils.get(msg.id) || []; l.push(msg.nouveau); fils.set(msg.id, l.slice(-G.FIL_MAX)); if (msg.id !== ouvert && msg.nouveau.de !== m.moi.id) m.ui.toast(`👥 ${msg.nouveau.nom}`, msg.nouveau.texte, 3000); }
    if (msg.id === ouvert) dessiner();
  });
  dessiner();
  envoyer(m, { action: "groupe-liste" });
  vv.redessiner = () => { if (!corps.contains(document.activeElement) || document.activeElement.tagName === "BUTTON") dessiner(); };
  m.ui.ouvrirPanneau("👥 Groupes", corps, { onFermer: () => { vv.redessiner = null; } });
}
