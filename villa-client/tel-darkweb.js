// L'appli « Dark web » du telephone de la ville : le meme dark web que dans le monde des pays (voir lib/jeux/crime-monde.js), pour revendre
// le butin garde dans CETTE salle (les coups se font dans le monde du pays ; le butin reste dans la salle de sa capitale). Le serveur decide de tout.
import { h } from "./interface.js";

const f = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
export function appDarkWeb(os, corps) {
  const m = os.m; let etat = null;
  const envoyer = (action, extra = {}) => m.reseau.envoyer({ t: "vie", action, ...extra });
  const dessiner = () => {
    const l = [h("h3", { texte: "🕶️ Dark web" }), h("p", { texte: `💰 ${f(m.vieVille?.vie?.argent ?? 0)}` })];
    if (!etat) l.push(h("p", { texte: "Connexion au réseau…" }));
    else {
      if (etat.recherche > 0) l.push(h("p", { texte: `🚨 Vous êtes recherché encore ${Math.ceil(etat.recherche / 60000)} min.` }));
      l.push(h("p", { texte: `Blanchi aujourd’hui : ${f(etat.venduAujourdhui)} / ${f(etat.plafond)}` }));
      if (!etat.butin.length) l.push(h("p", { texte: "Votre sac est vide. Les coups se font dans le monde des pays (cambriolage, braquage, vol de voiture)." }));
      for (const o of etat.butin) l.push(h("div", { class: "tel-ligne" }, h("span", { texte: `${o.emoji} ${o.nom} ×${o.n} · ${o.id === "liasse" ? "payé 70 %" : `${f(o.prix)} l’unité`}` }),
        h("button", { texte: "Vendre 1", onclick: () => envoyer("crime-dark-vendre", { id: o.id, n: 1 }) }), h("button", { texte: "Tout", onclick: () => envoyer("crime-dark-vendre", { id: o.id, n: o.n }) })));
      for (const a of etat.catalogue) l.push(h("div", { class: "tel-ligne" }, h("span", { texte: `${a.emoji} ${a.nom} (${etat.crochets} en stock)` }), h("button", { texte: f(a.prix), onclick: () => envoyer("crime-dark-acheter", { id: a.id }) })));
    }
    corps.replaceChildren(...l);
  };
  m.surCrime = (msg) => { if (msg.type === "etat") { etat = msg; dessiner(); } else if (msg.type === "refus") m.ui?.toast?.(msg.message); };
  os.surVie = dessiner; dessiner(); envoyer("crime-dark-etat");
  return () => { if (os.surVie === dessiner) os.surVie = null; m.surCrime = null; };
}
