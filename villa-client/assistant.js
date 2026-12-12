// L'appli « 🤖 Assistant » du telephone : poser une question sur le jeu a l'assistant IA (functions/api/villa/assistant.js).
// La conversation reste dans le navigateur (les 6 derniers echanges sont renvoyes avec chaque question).
import { h } from "./interface.js";

const conversation = [];

export function ouvrirAssistant(m) {
  const corps = h("div", { class: "assistant comptoir" });
  const champ = h("input", { type: "text", maxlength: "500", placeholder: "Ex. : comment acheter une maison ?", "aria-label": "Votre question" });
  let enCours = false;
  const dessiner = () => {
    const liste = h("ul", { class: "fil" }, ...(conversation.length ? conversation.map((x) => h("li", { class: x.role === "user" ? "moi" : null, texte: x.texte })) : [h("li", { class: "systeme", texte: "Posez vos questions sur le jeu : lieux, applis, métiers, maisons, règles. L’assistant ne donne pas les réponses des énigmes et des quiz !" })]));
    corps.replaceChildren(liste, h("div", { class: "rangee" }, champ, h("button", { class: "b b-plein", type: "button", texte: enCours ? "…" : "Demander", disabled: enCours ? true : undefined, onclick: demander })));
    liste.scrollTop = liste.scrollHeight;
  };
  const demander = async () => {
    const question = champ.value.trim();
    if (!question || enCours) return;
    enCours = true;
    const historique = conversation.slice(-6);
    conversation.push({ role: "user", texte: question });
    champ.value = "";
    dessiner();
    try {
      const r = await fetch("/api/villa/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, historique }) });
      const d = await r.json().catch(() => ({}));
      conversation.push({ role: "assistant", texte: d.reponse || d.message || "🤖 Pas de réponse pour le moment." });
    } catch {
      conversation.push({ role: "assistant", texte: "🤖 Pas de connexion : réessayez." });
    }
    if (conversation.length > 40) conversation.splice(0, conversation.length - 40);
    enCours = false;
    dessiner();
  };
  champ.addEventListener("keydown", (e) => { if (e.key === "Enter") demander(); e.stopPropagation(); });
  dessiner();
  m.ui.ouvrirPanneau("🤖 Assistant du jeu", corps, {});
}
