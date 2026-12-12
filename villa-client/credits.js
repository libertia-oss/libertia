// Le generique et les credits de Libertia : un panneau unique, sans aucune reference a un club ni a une ecole.
// Les noms ecrits ici sont ceux de l'equipe du jeu : a completer par PYO (voir EQUIPE ci-dessous).
import { h } from "./interface.js";
import { NOM_DU_JEU } from "../lib/jeux/nom.js";

// A completer : un nom (ou un pseudo) et son role. Les lignes vides sont ignorees.
export const EQUIPE = [
  ["Conception et direction", "Libertia"],
  ["Programmation", "L’équipe de Libertia"],
  ["Univers, villes et personnages", "Fictifs : toute ressemblance avec une personne réelle serait fortuite"],
];

export const REMERCIEMENTS = [
  "Aux joueuses et joueurs qui testent, signalent et proposent.",
  "Aux créateurs des logiciels libres utilisés : three.js, chess.js, Motion et les modèles 3D sous licence libre.",
  // (obligatoire : licence CC-BY 3.0) modèles « Lion », « Elephant », « Giraffe », « Zebra » de Poly by Google, https://poly.pizza ; modèles « Hippo » et « Rhino » de Gobkit (CC0) ; animaux et poissons de Quaternius (CC0)
  "Animaux 3D : « Lion », « Éléphant », « Girafe » et « Zèbre » par Poly by Google (CC BY 3.0, poly.pizza) ; « Hippopotame » et « Rhinocéros » par Gobkit (CC0) ; animaux et poissons par Quaternius (CC0) ; « Tigre », « Singe » et « Crocodile » par 3moji / Jeremy (CC BY-SA 4.0, github.com/jeremytoys/3moji) ; « Dauphin » et « Baleine » : Animated Fish Pack de Quaternius (CC0).",
];

export function ouvrirCredits(moteur) {
  moteur.ui.ouvrirPanneau(`${NOM_DU_JEU} · Crédits`, h("div", { class: "credits" },
    h("p", { class: "credits-titre" }, h("b", { texte: NOM_DU_JEU }), " — le jeu"),
    h("ul", { class: "liste" }, ...EQUIPE.filter(([a, b]) => a && b).map(([role, nom]) => h("li", {}, h("b", { texte: `${role} · ` }), nom))),
    h("h3", { texte: "Remerciements" }),
    h("ul", { class: "liste" }, ...REMERCIEMENTS.map((t) => h("li", { texte: t }))),
    h("p", { class: "note", texte: "L’argent du jeu est fictif et ne se retire jamais. Les marques et les personnes citées dans le jeu sont imaginaires." }),
    h("p", { class: "rangee" },
      h("a", { class: "b", href: "/credits/", target: "_blank", rel: "noopener", texte: "Page des crédits" }),
      h("a", { class: "b", href: "/conditions/", target: "_blank", rel: "noopener", texte: "Conditions" }),
      h("a", { class: "b", href: "/confidentialite/", target: "_blank", rel: "noopener", texte: "Vie privée" }))));
}
