// Le choix de la ville (menu ☰ « Pays et villes ») : les quatre pays et leurs huit villes. Chacune a ses joueurs, son argent,
// sa maison et ses classements : on y change quand on veut, sans rien perdre dans les autres. Les vols de l'aeroport
// (billet payant) mènent aussi d'une ville a l'autre. Le code de la ville n'est telecharge qu'une fois choisie.
import { h } from "./interface.js";
import { liste, prixVol, memePays } from "../lib/jeux/villes.js";
import { PAYS, ORDRE_PAYS } from "../lib/jeux/pays.js";
import { changerDeVille, villeActive } from "./ville-active.js";
import * as Vie from "../lib/jeux/vie.js";
import { REGIONS, VILLES_NEUVES } from "../lib/jeux/cartes/regions.js";

export function ouvrirVilles(m) {
  const ici = villeActive();
  const carte = (c) => h("li", { class: c.id === ici ? "ville-ici" : "" },
    h("span", { style: { "font-size": "26px" }, texte: c.emoji }),
    h("span", { style: { flex: "1" } }, h("b", { texte: `${c.nom} · ${c.continent}` }), h("br"), h("small", { texte: c.slogan })),
    c.id === ici
      ? h("b", { texte: "Vous y êtes" })
      : h("span", {}, h("button", { class: "b b-plein", type: "button", texte: "Y aller", onclick: () => { m.ui.fermerPanneau(); m.ui.toast(`${c.emoji} ${c.nom}`, "Chargement de la ville…", 2000); setTimeout(() => changerDeVille(c.id), 400); } }),
        h("br"), h("small", { texte: memePays(ici, c.id) ? "Même pays : le train" : `Billet d’avion : ${Vie.francs(prixVol(ici, c.id))}` })));
  const toutes = liste();
  // (fusion, 11/11) les villes NEUVES du pays : sur la meme carte que l'ancienne capitale, a l'est (pont, route, ou taxi « Nouvelle ville »)
  const neuves = (pid) => {
    const R = Object.hasOwn(REGIONS, pid) ? REGIONS[pid] : null;
    if (!R) return [];
    const capitale = toutes.find((c) => c.id === R.capitale);
    return (VILLES_NEUVES[pid] || []).map((nom, k) => h("li", { class: "" },
      h("span", { style: { "font-size": "26px" }, texte: "🏙️" }),
      h("span", { style: { flex: "1" } }, h("b", { texte: `${nom} · nouvelle ville` }), h("br"), h("small", { texte: `Sur la carte de ${capitale?.nom || "la capitale"}, à l’est : même argent, même personnage, on y va en voiture par le pont.` })),
      ici === R.capitale
        ? h("span", {}, k === 0 ? h("button", { class: "b b-plein", type: "button", texte: "🚕 Y aller", onclick: () => { m.ui.fermerPanneau(); m.reseau?.envoyer({ t: "vie", action: "taxi", lieu: "pays" }); } }) : h("small", { texte: "En voiture depuis la capitale neuve (carte : M)" }),
          h("br"), h("small", { texte: k === 0 ? "Taxi : 2 500 F" : "" }))
        : h("span", {}, h("button", { class: "b", type: "button", texte: "Y aller", onclick: () => { m.ui.fermerPanneau(); m.ui.toast(`${capitale?.emoji || ""} ${capitale?.nom || ""}`, `Puis le bouton « Nouvelle ville » pour ${nom}.`, 4000); setTimeout(() => changerDeVille(R.capitale), 400); } }),
          h("br"), h("small", { texte: `Par ${capitale?.nom || "la capitale"}` }))));
  };
  const bloc = (pid) => {
    const P = PAYS[pid];
    return h("section", { class: "pays-bloc" },
      h("h3", { texte: `${P.emoji} ${P.nom} · ${P.continent}` }),
      h("p", { class: "note", texte: `${P.slogan} À faire : ${P.activites.join(" · ")}.` }),
      h("ul", { class: "articles" }, ...toutes.filter((c) => c.pays === pid).map((c) => carte(c)), ...neuves(pid)));
  };
  m.ui.ouvrirPanneau("🌍 Pays et villes", h("div", {},
    h("p", { class: "note", texte: "Quatre pays, huit villes, et dans chaque capitale ses villes neuves (même carte, à l’est). Chaque ville a ses joueurs, son argent, sa maison et ses classements. Ici, le changement est gratuit et immédiat. Pour voyager en vrai : le train entre les villes d’un même pays (gare), l’avion, le bateau ou la route entre pays." }),
    ...ORDRE_PAYS.map(bloc)));
}
