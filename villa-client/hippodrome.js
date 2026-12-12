// Les courses de chevaux et le guichet de paris (cote navigateur), argent du JEU uniquement : programme, formes, cotes, mise, course en 2D
// (barres de progression), resultat et gains. Le serveur decide de tout (villa-serveur/ville-hippodrome.js, lib/jeux/hippodrome.js) : le
// classement n'est envoye qu'apres la cloture des paris. Que de vrais boutons (clavier, tactile, manette). Charge par pays-ui.js.
import * as Vie from "../lib/jeux/vie.js";
import * as H from "../lib/jeux/hippodrome.js";
import { h } from "./interface.js";

const f = Vie.francs;
let vv = null;
let etat = null;
let redessiner = null;
let minuteur = null;
let recu = 0;                        // performance.now() a la reception de l'etat (pour le compte a rebours entre deux messages)
let choix = { type: "gagnant", n: 1, mise: 2000 };
const envoyer = (action, extra = {}) => vv.m.reseau.envoyer({ t: "vie", action, ...extra });
const duree = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`; };

export function brancher(vieVille) { vv = vieVille; }

export function recevoir(msg) {
  if (!vv) return;
  if (msg.type === "etat" || msg.type === "ferme") { etat = msg; recu = performance.now(); redessiner?.(); }
  else if (msg.type === "regle") {
    const total = msg.resultats.reduce((a, r) => a + r.gain, 0);
    const mises = msg.resultats.reduce((a, r) => a + r.mise, 0);
    vv.m.ui.toast(total > 0 ? `🏇 Gains : ${f(total)}` : "🏇 Pari perdu", `${msg.resultats.length} pari(s) réglé(s) · mises ${f(mises)}`, 5000);
    envoyer("hip-etat");
  }
}

export function ouvrirGuichet() {
  etat = null;
  const corps = h("div", { class: "comptoir hippodrome" });
  const maj = () => {
    try { corps.replaceChildren(...contenu()); } catch (e) { console.error("hippodrome", e); }
  };
  redessiner = maj;
  maj();
  vv.m.ui.ouvrirPanneau("🏇 Courses de chevaux", corps, { onFermer: () => { if (redessiner === maj) redessiner = null; clearInterval(minuteur); minuteur = null; } });
  envoyer("hip-etat");
  clearInterval(minuteur);
  // le compte a rebours est vivant ; l'etat est redemande a chaque changement de phase et toutes les 6 s pendant la course
  minuteur = setInterval(() => {
    if (!etat || etat.type !== "etat") return;
    const reste = etat.reste - (performance.now() - recu);
    if (reste <= 0 || (etat.phase === "course" && Math.round(performance.now()) % 6000 < 400)) envoyer("hip-etat");
    maj();
  }, 400);
}

function contenu() {
  if (!etat) return [h("p", { class: "note", texte: "Un instant…" })];
  if (etat.type === "ferme") return [h("p", { class: "note", texte: etat.raison || "Les courses sont fermées." })];
  const reste = Math.max(0, etat.reste - (performance.now() - recu));
  const note = h("p", { class: "note", texte: `Argent du jeu seulement : rien ne s’échange en argent réel, rien ne se retire. Votre argent : ${f(etat.argent)}. La ville garde ${Math.round(etat.marge * 100)} % : en moyenne, un pari rend ${Math.round((1 - etat.marge) * 100)} % de la mise.` });
  const titre = h("h3", { texte: `Course n°${etat.numero} · ${etat.phase === "paris" ? `paris ouverts : ${duree(reste)}` : etat.phase === "course" ? "paris clos : la course se court !" : "résultat"}` });
  const parts = [note, titre];
  if (etat.phase === "course" || etat.phase === "resultat") {
    const t = etat.phase === "course" ? etat.depuis / 1000 + (performance.now() - recu) / 1000 : 60;
    const lignes = etat.partants.map((p) => ({ p, x: etat.ordre ? H.progression(etat.ordre, p.n, t, etat.pays, etat.numero) : 0 })).sort((a, b) => b.x - a.x);
    parts.push(h("div", { class: "piste-hippo", role: "img", "aria-label": "La course en direct" },
      ...lignes.map(({ p, x }) => h("div", { class: "couloir" }, h("span", { class: "nom", texte: `${p.n} ${p.nom}` }), h("div", { class: "barre" }, h("i", { style: { width: `${Math.round(x * 100)}%` } }))))));
    if (etat.ordre && etat.phase === "resultat") parts.push(h("ol", { class: "classement" }, ...etat.ordre.slice(0, 3).map((n) => h("li", { texte: `${etat.partants.find((p) => p.n === n)?.nom}` }))));
  }
  parts.push(h("table", { class: "programme" },
    h("thead", {}, h("tr", {}, ...["N°", "Partant", "Forme", "Gagnant", "Placé"].map((x) => h("th", { texte: x })))),
    h("tbody", {}, ...etat.partants.map((p) => h("tr", { class: choix.n === p.n ? "choisi" : "" },
      h("td", { texte: String(p.n) }), h("td", { texte: p.nom }), h("td", { texte: `${"★".repeat(Math.round(p.forme))} ${p.forme}` }), h("td", { texte: `×${p.gagnant.toFixed(1)}` }), h("td", { texte: `×${p.place.toFixed(1)}` }))))));
  if (etat.phase === "paris") {
    const champ = h("input", { type: "number", min: String(etat.miseMin), max: String(etat.miseMax), step: "500", value: String(choix.mise), "aria-label": "Mise", oninput: (e) => { choix.mise = Number(e.target.value); } });
    parts.push(h("div", { class: "pari" },
      h("label", {}, "Partant ", h("select", { onchange: (e) => { choix.n = Number(e.target.value); redessiner?.(); } }, ...etat.partants.map((p) => h("option", { value: String(p.n), selected: choix.n === p.n ? "" : undefined, texte: `${p.n} · ${p.nom}` })))),
      h("label", {}, "Pari ", h("select", { onchange: (e) => { choix.type = e.target.value; } }, ...Object.entries(H.TYPES_PARI).map(([k, nom]) => h("option", { value: k, selected: choix.type === k ? "" : undefined, texte: nom })))),
      h("label", {}, `Mise (${f(etat.miseMin)} à ${f(etat.miseMax)}) `, champ),
      h("button", { class: "b b-plein", type: "button", texte: "Parier", disabled: etat.guichet ? undefined : true, onclick: () => envoyer("hip-parier", { type: choix.type, n: choix.n, mise: Math.round(choix.mise) }) }),
      etat.guichet ? null : h("p", { class: "alerte", texte: "Rendez-vous au guichet de l’hippodrome (ou à la salle de jeux de la ville) pour parier." })));
  }
  if (etat.mesParis.length) parts.push(h("p", { class: "note", texte: `Vos paris sur cette course : ${etat.mesParis.map((p) => `${p.type === "gagnant" ? "gagnant" : "placé"} n°${p.n} (${f(p.mise)})`).join(" · ")}. Les gains sont versés dès la fin de la course, même si vous êtes parti.` }));
  if (etat.dernieres?.length) parts.push(h("p", { class: "note", texte: `Dernières courses : ${etat.dernieres.map((d) => `n°${d.numero} ${d.gagnant}, ${d.second}, ${d.troisieme}`).join(" | ")}` }));
  return parts;
}
