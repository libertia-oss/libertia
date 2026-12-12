// « Devine mon mime » : la scene pres du feu de camp. Le serveur choisit le mot (seul le mimeur le voit),
// les autres proposent dans la discussion ; une bonne reponse n'est jamais montree aux autres.
import { h } from "./interface.js";

const SCENE = { x: -7.5, z: 52.2 };
let panneau = null;
let secret = null;

export function ouvrirMime(moteur) {
  const corps = h("div", { class: "mime" });
  panneau = corps;
  moteur.ui.ouvrirPanneau("Devine mon mime", corps, { onFermer: () => { panneau = null; } });
  dessiner(moteur);
}

export function recevoir(moteur, m) {
  const moi = moteur.moi.id;
  if (m.t === "mime-secret") {
    secret = { mot: m.mot, categorie: m.categorie };
    moteur.controles.teleporter(SCENE.x, SCENE.z, Math.PI);
    moteur.ui.banniere(`🎭 À vous de mimer : « ${m.mot} »`, `${m.categorie} · gestes, danses et grimaces, sans parler !`, { dore: true, duree: 9000 });
  }
  if (m.t === "mime-bravo") moteur.ui.banniere(`🎉 Bravo ! C’était « ${m.mot} »`, "Vous marquez des points.", { duree: 5000 });
  if (m.t === "mime") {
    if (m.mime?.mimeur !== moi) secret = null;
    if (m.debut && m.mime?.mimeur !== moi && m.mime.joueurs.some((j) => j.id === moi)) {
      const nom = m.mime.joueurs.find((j) => j.id === m.mime.mimeur)?.nom || "Quelqu’un";
      moteur.ui.banniere(`🎭 ${nom} mime… ${m.mime.categorie}`, "Écrivez vos propositions dans la discussion générale.", { duree: 6000 });
    }
    if (m.trouve) moteur.ui.toast(`✅ ${m.trouve} a trouvé !`);
    if (m.fin?.mot) moteur.ui.toast(`Le mot était « ${m.fin.mot} »`, m.fin.raison, 5000);
  }
  if (panneau) dessiner(moteur);
}

function dessiner(moteur) {
  if (!panneau) return;
  const M = moteur.mime || { joueurs: [], scores: {} };
  const moi = moteur.moi.id;
  const inscrit = M.joueurs.some((j) => j.id === moi);
  const envoyer = (action) => moteur.reseau.envoyer({ t: "mime", action });
  const reste = M.finManche ? Math.max(0, Math.round((M.finManche - Date.now()) / 1000)) : 0;
  const mimeur = M.joueurs.find((j) => j.id === M.mimeur);
  const blocs = [
    h("p", { texte: "À tour de rôle, un joueur monte sur la scène et mime un mot que lui seul connaît : gestes, danses, grimaces. Les autres devinent dans la discussion. Le premier qui trouve marque 3 points, les suivants 2, le mimeur 1 par bonne réponse." }),
  ];
  if (mimeur) {
    blocs.push(h("div", { class: "manche" }, h("b", { texte: mimeur.id === moi ? "C’est vous qui mimez !" : `${mimeur.nom} mime` }), h("span", { texte: `${M.categorie || ""} · ${reste} s` })));
    if (mimeur.id === moi && secret) {
      blocs.push(h("p", { class: "secret", texte: `Votre mot : ${secret.mot}` }),
        h("div", { class: "rangee" },
          h("button", { class: "b", type: "button", texte: "😜 Grimaces", onclick: () => moteur.ui.menuGrimaces() }),
          h("button", { class: "b", type: "button", texte: "💃 Danses", onclick: () => moteur.ui.menuDanses() }),
          h("button", { class: "b", type: "button", texte: "Passer ce mot (2 fois max)", onclick: () => envoyer("passer") })));
    }
  } else if (M.prochaine) {
    blocs.push(h("p", { class: "manche", texte: `Prochaine manche dans ${Math.max(0, Math.round((M.prochaine - Date.now()) / 1000))} s…` }));
  } else {
    blocs.push(h("p", { class: "manche", texte: M.joueurs.length < 2 ? "Il faut au moins 2 joueurs pour commencer." : "La partie va commencer." }));
  }
  const scores = [...M.joueurs].sort((a, b) => (M.scores[b.id] || 0) - (M.scores[a.id] || 0));
  blocs.push(h("h3", { texte: `Joueurs (${M.joueurs.length})` }),
    h("ol", { class: "classement" }, ...scores.map((j) => h("li", {}, h("span", { texte: `${j.nom}${j.id === M.mimeur ? " 🎭" : ""}${(M.trouves || []).includes(j.id) ? " ✅" : ""}` }), h("span", { texte: `${M.scores[j.id] || 0} pts` })))),
    h("div", { class: "rangee" }, inscrit
      ? h("button", { class: "b", type: "button", texte: "Quitter le jeu", onclick: () => envoyer("quitter") })
      : h("button", { class: "b b-plein", type: "button", texte: "Rejoindre la partie", onclick: () => envoyer("rejoindre") })));
  panneau.replaceChildren(...blocs);
  clearTimeout(panneau.minuteur);
  if (M.finManche || M.prochaine) panneau.minuteur = setTimeout(() => dessiner(moteur), 1000);
}
