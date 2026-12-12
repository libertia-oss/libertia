// L'appli « 🎲 Paris & tournois » : proposer un pari a un joueur present (sur votre prochaine partie l'un contre l'autre),
// accepter les conditions d'un pari recu, suivre ses paris, et les classements des tournois de la semaine.
// Le serveur bloque les mises et regle le pari (villa-serveur/ville-paris.js, ville-tournois.js).
import * as Pa from "../lib/jeux/paris.js";
import * as Vie from "../lib/jeux/vie.js";
import { h } from "./interface.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });

// une proposition recue : les conditions a lire et a cocher avant d'accepter
export function offreRecue(m, p) {
  const caseOk = h("input", { type: "checkbox", "aria-label": "J’accepte les conditions" });
  const corps = h("div", { class: "paris comptoir" },
    h("p", { texte: `${p.deNom} vous propose un pari : ${Pa.JEUX_PARIS[p.jeu]?.emoji || ""} ${Pa.JEUX_PARIS[p.jeu]?.nom || p.jeu}, ${f(p.mise)} chacun.` }),
    h("ul", {}, ...p.conditions.map((c) => h("li", { texte: c }))),
    h("label", { class: "case" }, caseOk, " J’ai lu et j’accepte les conditions de ce pari."),
    h("div", { class: "rangee" },
      h("button", { class: "b b-or", type: "button", texte: `Accepter (${f(p.mise)})`, onclick: () => { if (!caseOk.checked) { m.ui.toast("🎲 Pari", "Cochez d’abord les conditions.", 2500); return; } envoyer(m, { action: "pari-repondre", id: p.id, oui: true, conditions: true }); m.ui.fermerPanneau(); } }),
      h("button", { class: "b", type: "button", texte: "Refuser", onclick: () => { envoyer(m, { action: "pari-repondre", id: p.id, oui: false }); m.ui.fermerPanneau(); } })));
  m.ui.ouvrirPanneau("🎲 Proposition de pari", corps, {});
}

export function ouvrirParis(m, onglet = "paris") {
  const vv = m.vieVille;
  const corps = h("div", { class: "paris comptoir" });
  let paris = null;
  let tournois = null;
  let jeu = "echecs";
  const dessiner = () => {
    const barre = h("div", { class: "rayons" },
      h("button", { class: `puce-rayon${onglet === "paris" ? " actif" : ""}`, type: "button", texte: "🎲 Paris", onclick: () => { onglet = "paris"; dessiner(); } }),
      h("button", { class: `puce-rayon${onglet === "tournois" ? " actif" : ""}`, type: "button", texte: "🏆 Tournois", onclick: () => { onglet = "tournois"; envoyer(m, { action: "tournoi-liste" }); dessiner(); } }));
    const zone = h("div", {});
    if (onglet === "paris") {
      if (!paris) zone.append(h("p", { class: "note", texte: "Chargement…" }));
      else if (!paris.actifs) zone.append(h("p", { class: "note", texte: "Les paris sont fermés pour le moment." }));
      else {
        const presents = [...m.joueurs.values()];
        const mise = h("input", { type: "number", min: "0", value: String(Vie.localDe(5000)), "aria-label": "Mise" });
        zone.append(
          h("p", { class: "note", texte: "Argent du jeu seulement. Le pari porte sur votre prochaine partie l’un contre l’autre ; les mises sont bloquées par le serveur jusqu’au résultat." }),
          h("div", { class: "rayons" }, ...Object.entries(Pa.JEUX_PARIS).map(([k, J]) => h("button", { class: `puce-rayon${jeu === k ? " actif" : ""}`, type: "button", texte: `${J.emoji} ${J.nom}`, onclick: () => { jeu = k; dessiner(); } }))),
          h("label", {}, `Mise (${Vie.symboleMonnaie()}) : `, mise),
          presents.length ? h("ul", { class: "articles" }, ...presents.slice(0, 20).map((j) => h("li", {}, h("span", { texte: j.nom }), h("button", { class: "b b-plein", type: "button", texte: "Proposer", onclick: () => envoyer(m, { action: "pari-proposer", a: j.id, jeu, mise: Vie.versFcfa(Number(mise.value)) }) }))))
            : h("p", { class: "note", texte: "Personne d’autre n’est connecté." }),
          h("h4", { texte: "Mes paris" }),
          paris.liste.length ? h("ul", { class: "articles" }, ...paris.liste.map((p) => h("li", {},
            h("span", { texte: `${Pa.JEUX_PARIS[p.jeu]?.emoji || ""} ${p.moi === "de" ? `contre ${p.aNom}` : `de ${p.deNom}`} · ${f(p.mise)}` }),
            h("small", { texte: p.etat === "engage" ? `engagé · à jouer avant ${new Date(p.fin).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : "en attente de réponse" }),
            p.etat === "propose" && p.moi === "de" ? h("button", { class: "b", type: "button", texte: "Retirer", onclick: () => envoyer(m, { action: "pari-annuler", id: p.id }) }) : "",
            p.etat === "propose" && p.moi === "a" ? h("button", { class: "b b-plein", type: "button", texte: "Voir", onclick: () => offreRecue(m, p) }) : "")))
            : h("p", { class: "note", texte: "Aucun pari en cours." }));
      }
    } else if (!tournois) zone.append(h("p", { class: "note", texte: "Chargement…" }));
    else {
      zone.append(h("p", { class: "note", texte: `Chaque victoire contre un autre joueur = 1 point. Fin de semaine : ${tournois.recompenses.map(f).join(", ")} aux trois premiers de chaque jeu (au moins ${tournois.minimum} participants).` }));
      for (const J of tournois.jeux) {
        zone.append(h("details", {}, h("summary", { texte: `${J.nom} · ${J.joueurs} joueur(s)${J.moi ? ` · vous : ${J.moi.rang}e (${J.moi.pts} pts)` : ""}` }),
          J.top.length ? h("ol", {}, ...J.top.map((x) => h("li", { texte: `${x.nom} · ${x.pts} pts` }))) : h("p", { class: "note", texte: "Pas encore de victoire cette semaine." })));
      }
      const pal = tournois.precedent?.palmares || {};
      if (Object.keys(pal).length) zone.append(h("h4", { texte: "Palmarès de la semaine passée" }), h("ul", {}, ...Object.entries(pal).map(([jeuP, podium]) => h("li", { texte: `${tournois.jeux.find((x) => x.jeu === jeuP)?.nom || jeuP} : ${podium.map((x) => x.nom).join(", ")}` }))));
    }
    corps.replaceChildren(barre, zone);
  };
  vv.ecouter("paris", "appli", (msg) => { paris = msg; if (onglet === "paris") dessiner(); });
  vv.ecouter("tournois", "appli", (msg) => { tournois = msg; if (onglet === "tournois") dessiner(); });
  dessiner();
  envoyer(m, { action: "pari-liste" });
  if (onglet === "tournois") envoyer(m, { action: "tournoi-liste" });
  m.ui.ouvrirPanneau("🎲 Paris & tournois", corps, {});
}
