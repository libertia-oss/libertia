// La borne du salon VIP : quatre enigmes a resoudre dans l'ordre. Les reponses sont verifiees par le
// site (empreintes) ; la derniere ouvre la porte doree pour de bon.
import { h } from "./interface.js";

export async function ouvrirVIP(moteur) {
  const corps = h("div", { class: "vip" }, h("p", { texte: "Chargement des énigmes…" }));
  moteur.ui.ouvrirPanneau("Énigmes du salon VIP", corps);
  const r = await moteur.api("/api/villa/vip");
  dessiner(moteur, corps, r);
}

function dessiner(moteur, corps, r) {
  if (!r.ok) { corps.replaceChildren(h("p", { texte: r.message || "Énigmes indisponibles pour l’instant." })); return; }
  if (r.vip) {
    corps.replaceChildren(h("p", { class: "vip-ok", texte: "👑 Vous êtes membre VIP : la porte dorée du salon vous est ouverte." }),
      h("p", { texte: "Le salon est au nord du patio, derrière les potelets dorés." }));
    return;
  }
  corps.replaceChildren(
    h("p", { texte: "Résolvez les quatre énigmes, dans l’ordre, pour entrer au salon VIP. 10 essais par jour et par énigme." }),
    ...r.enigmes.map((e) => {
      if (e.resolue) return h("div", { class: "enigme faite" }, h("b", { texte: `✅ ${e.n}. ${e.titre}` }));
      if (!e.ouverte) return h("div", { class: "enigme fermee" }, h("b", { texte: `🔒 ${e.n}. ${e.titre}` }));
      const champ = h("input", { type: "text", maxlength: "120", placeholder: "Votre réponse", "aria-label": "Votre réponse" });
      const retour = h("p", { class: "retour", role: "status" });
      const indice = h("p", { class: "indice", hidden: true, texte: `💡 ${e.indice}` });
      const envoyer = async () => {
        const reponse = champ.value.trim();
        if (!reponse) return;
        retour.textContent = "Vérification…";
        const x = await moteur.api("/api/villa/vip", { method: "POST", body: JSON.stringify({ n: e.n, reponse }) });
        if (!x.ok) { retour.textContent = x.message || "Impossible pour l’instant."; return; }
        if (!x.juste) { retour.textContent = "Ce n’est pas ça… Réessayez !"; champ.select(); return; }
        if (x.vipObtenu) {
          moteur.ui.banniere("👑 Bienvenue au salon VIP !", "La porte dorée s’ouvre pour vous.", { dore: true, duree: 8000 });
          moteur.vip = true;
          moteur.monde.collisions.ouvrir("vip", true);
          moteur.monde.portes.vip?.ouvrir(true);
          moteur.reseau.reprendre();   // le serveur relit le statut VIP
        } else moteur.ui.toast("✅ Bonne réponse !", "L’énigme suivante est ouverte.");
        dessiner(moteur, corps, x);
      };
      champ.addEventListener("keydown", (ev) => { if (ev.key === "Enter") envoyer(); });
      return h("div", { class: "enigme ouverte" },
        h("b", { texte: `${e.n}. ${e.titre} · ${e.genre}` }), h("p", { texte: e.enonce }),
        h("div", { class: "rangee" }, champ, h("button", { class: "b b-plein", type: "button", texte: "Valider", onclick: envoyer }),
          h("button", { class: "b", type: "button", texte: "Indice", onclick: () => { indice.hidden = false; } })),
        indice, retour);
    }));
}
