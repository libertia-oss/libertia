// Les defis d'un atelier : la liste, puis un defi (enonce, indice, reponse verifiee par le serveur).
import { h } from "./interface.js";

export async function ouvrirDefis(moteur, section) {
  const r = await moteur.api(`/api/villa/defis?section=${encodeURIComponent(section)}`);
  if (!r.ok) return moteur.ui.toast(r.message || "Défis indisponibles.");
  const couleur = r.section.couleur;
  const resolus = r.defis.filter((d) => d.resolu).length;
  const liste = h("ul", { class: "liste" }, ...r.defis.map((d) => h("li", {
    class: `defi${d.resolu ? " resolu" : ""}`, style: { "--c": couleur }, tabindex: "0", role: "button",
    onclick: () => ouvrirUn(moteur, section, d, couleur),
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvrirUn(moteur, section, d, couleur); } },
  },
  h("b", { texte: d.titre }), h("span", { class: "pts", texte: `${d.points} pts` }),
  h("small", { texte: `${d.niveau || ""} · ${d.resolus} membre${d.resolus > 1 ? "s l’ont" : " l’a"} résolu` }))));
  moteur.ui.ouvrirPanneau(`Atelier ${r.section.nom}`, h("div", {},
    h("p", { texte: r.defis.length
      ? `${r.defis.length} défis · vous en avez résolu ${resolus} (${r.mes_points} points). Choisissez-en un.`
      : "Aucun défi pour l’instant : le bureau de la section en prépare." }),
    liste,
    h("p", { class: "rangee" }, h("button", { class: "b", type: "button", onclick: () => moteur.ouvrirModule("classements"), texte: "Voir les classements" }))));
}

function ouvrirUn(moteur, section, d, couleur) {
  const champ = h("input", { type: "text", maxlength: "200", placeholder: "Votre réponse", "aria-label": "Votre réponse", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
  const retour = h("p", { class: "retour", role: "status" });
  const valider = h("button", { class: "b b-plein", type: "submit", texte: "Valider" });
  const indice = d.indice ? h("button", { class: "b", type: "button", texte: "Voir l’indice" }) : null;
  const zoneIndice = h("p", { hidden: true, texte: d.indice ? `Indice : ${d.indice}` : "" });
  indice?.addEventListener("click", () => { zoneIndice.hidden = false; indice.remove(); });
  const formulaire = h("form", { class: "reponse" }, champ, valider);
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!champ.value.trim()) return;
    valider.disabled = true;
    const r = await moteur.api("/api/villa/defis", { method: "POST", body: JSON.stringify({ id: d.id, reponse: champ.value }) });
    valider.disabled = false;
    retour.textContent = r.message || (r.ok ? "" : "Erreur.");
    retour.className = `retour ${r.ok && r.juste ? "ok" : "ko"}`;
    if (r.ok && r.juste) {
      d.resolu = true;
      champ.disabled = true;
      valider.disabled = true;
      moteur.joueur.geste("danse", moteur.t, 3);
      moteur.reseau.envoyer({ t: "geste", geste: "danse" });
      if (!r.deja) moteur.reseau.envoyer({ t: "dit", texte: `J’ai résolu « ${d.titre} » ! (+${r.points} pts)` });
    }
  });
  moteur.ui.ouvrirPanneau(d.titre, h("div", { style: { "--c": couleur } },
    h("p", { texte: `${d.niveau || ""} · ${d.points} points${d.resolu ? " · déjà résolu ✓" : ""}` }),
    h("div", { class: "enonce", texte: d.enonce }),
    zoneIndice,
    d.resolu ? h("p", { class: "retour ok", texte: "Vous avez déjà résolu ce défi." }) : formulaire,
    retour,
    h("p", { class: "rangee" }, indice, h("button", { class: "b", type: "button", onclick: () => ouvrirDefis(moteur, section), texte: "← Autres défis" }))));
}
