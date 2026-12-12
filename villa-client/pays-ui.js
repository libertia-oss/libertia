// Les ecrans des activites propres aux pays (cote navigateur) : bijouterie pour l'instant ; ecurie, pistes, stand et guichet de paris
// s'y ajoutent (chevaux-ui.js, courses-pays.js...). Le serveur decide de tout (villa-serveur/ville-pays.js) : ici on demande et on
// montre. Que de vrais boutons : clavier, tactile et manette naviguent de bouton en bouton. Charge a la demande (vieville.js : agir).
import * as Vie from "../lib/jeux/vie.js";
import * as B from "../lib/jeux/bijoux.js";
import * as Ch from "../lib/jeux/chevaux.js";
import { h } from "./interface.js";

const f = Vie.francs;
let vv = null;                       // la VieVille
let etat = null;                     // le dernier « bij » etat
let redessiner = null;
let onglet = "vitrine";
const envoyer = (action, extra = {}) => vv.m.reseau.envoyer({ t: "vie", action, ...extra });

export function brancher(vieVille) { vv = vieVille; }

// ce que le serveur renvoie : { t: "bij", type: "etat", ... }
export function recevoir(msg) {
  if (!vv) return;
  if (msg.t === "monture") return recevoirMonture(msg);
  if (msg.t === "hip") return import("./hippodrome.js").then((x) => { x.brancher(vv); x.recevoir(msg); });
  if (msg.t === "tir") return import("./stand-tir.js").then((x) => { x.brancher(vv); x.recevoir(msg); });
  if (msg.t === "course") return import("./courses-pays.js").then((x) => { x.brancher(vv); x.recevoir(msg); });
  if (msg.type === "etat") { etat = msg; redessiner?.(); }
}

// les points d'entree des roles (voir vieville.js : action « role »)
export function ouvrirRole(role) {
  if (role === "bijouterie") return bijouterie();
  if (role === "quad" || role === "moto") return import("./courses-pays.js").then((x) => { x.brancher(vv); x.ouvrirPistes(role); });
  if (role === "stand" || role === "stand2") return import("./stand-tir.js").then((x) => { x.brancher(vv); x.ouvrirStand(); });
  if (role === "paris" || role === "hippodrome") return import("./hippodrome.js").then((x) => { x.brancher(vv); x.ouvrirGuichet(); });
  if (role === "cheval") return location(role);
}

// une pastille de couleur pour la matiere du bijou
const pastille = (cle) => h("span", { class: "bij-pastille", style: { background: B.MATIERES[cle]?.couleur || "#D4AF37" }, "aria-hidden": "true" });
const RARETE = { rare: "★ rare", serie: "" };

function bijouterie() {
  etat = null;
  onglet = "vitrine";
  const corps = h("div", { class: "comptoir bijouterie" });
  const maj = () => {
    try {
      if (!etat) { corps.replaceChildren(h("p", { class: "note", texte: "Un instant…" })); return; }
      corps.replaceChildren(...contenu());
      if (!corps.contains(document.activeElement)) corps.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
    } catch (e) { console.error("bijouterie", e); }
  };
  redessiner = maj;
  maj();
  vv.m.ui.ouvrirPanneau("💎 Bijouterie", corps, { onFermer: () => { if (redessiner === maj) redessiner = null; } });
  envoyer("bij-etat");
}

function contenu() {
  const onglets = h("div", { class: "onglets", role: "tablist" },
    ...[["vitrine", "💎 La vitrine"], ["ecrin", `👑 Mon écrin (${etat.mes.length})`]].map(([id, nom]) =>
      h("button", { class: `b ${onglet === id ? "b-plein" : ""}`, type: "button", role: "tab", "aria-selected": onglet === id ? "true" : "false", texte: nom, onclick: () => { onglet = id; redessiner?.(); } })));
  const note = h("p", { class: "note", texte: `Votre argent : ${f(etat.argent)}. Un bijou acheté se porte tout de suite sur votre avatar et vous suit dans tous les pays. Revente : la moitié du prix.` });
  const alerte = etat.boutique ? null : h("p", { class: "alerte", texte: "Pour acheter ou revendre, rendez-vous à la bijouterie de la ville." });
  if (onglet === "ecrin") {
    if (!etat.mes.length) return [onglets, note, h("p", { class: "note", texte: "Votre écrin est vide. Passez à la vitrine !" })];
    return [onglets, note, alerte, h("ul", { class: "articles" }, ...etat.mes.map((b) => h("li", {},
      h("span", {}, pastille(b.matiere), ` ${b.emoji} ${b.nom}`),
      h("small", { texte: `${B.EMPLACEMENTS[b.emplacement]?.nom || ""} · ${B.MATIERES[b.matiere]?.nom || ""}${b.porte ? " · porté" : ""}` }),
      b.porte
        ? h("button", { class: "b", type: "button", texte: "Retirer", onclick: () => envoyer("bij-retirer", { emplacement: b.emplacement }) })
        : h("button", { class: "b b-plein", type: "button", texte: "Porter", onclick: () => envoyer("bij-porter", { id: b.id }) }),
      h("button", { class: "b", type: "button", texte: `Revendre ${f(b.revente)}`, disabled: etat.boutique ? undefined : true, onclick: () => envoyer("bij-vendre", { id: b.id }) }))))];
  }
  return [onglets, note, alerte, h("ul", { class: "articles" }, ...etat.catalogue.map((b) => {
    const trop = etat.argent < b.prix;
    return h("li", {},
      h("span", {}, pastille(b.matiere), ` ${b.emoji} ${b.nom}`),
      h("small", { texte: `${B.EMPLACEMENTS[b.emplacement]?.nom || ""} · ${B.MATIERES[b.matiere]?.nom || ""} ${RARETE[b.rarete] || ""}${trop && !b.possede ? " · pas assez d’argent" : ""}` }),
      h("b", { texte: b.possede ? "Dans votre écrin" : f(b.prix) }),
      trop && !b.possede && etat.boutique
        ? h("button", { class: "b b-or", type: "button", texte: "📱 Payer par mobile", onclick: () => import("./achats.js").then((x) => x.payerArticle(vv.m, { nom: b.nom, prix: b.prix, action: { action: "bij-acheter", id: b.id } })) })
        : h("button", { class: "b b-plein", type: "button", texte: "Acheter", disabled: b.possede || trop || !etat.boutique ? true : undefined, onclick: () => envoyer("bij-acheter", { id: b.id }) }));
  }))];
}

// ---------------------------------------------------------------- la location des montures (chevaux, quads)
let monture = null;                  // le dernier etat « monture »
let redessinerMon = null;
function recevoirMonture(msg) {
  if (msg.type === "etat") { monture = msg; redessinerMon?.(); return; }
  if (msg.type === "louee") {
    vv.m.ui.fermerPanneau?.();
    // on monte tout de suite ; au bout du temps loue, la monture est rendue (le serveur ne laisse plus afficher son code)
    vv.conduire(msg.id, { location: true });
    vv.m.ui.toast(`${Ch.MONTURES[msg.id]?.emoji || "🐎"} ${msg.nom}`, "En selle ! Touchez E ou le bouton pour descendre.", 3500);
    clearTimeout(vv.finMonture);
    vv.finMonture = setTimeout(() => { if (vv.volant?.type === msg.id) { vv.descendre(true); vv.m.reseau.envoyer({ t: "vie", action: "mon-rendre" }); vv.m.ui.toast("Monture rendue.", "Le temps de location est écoulé.", 3000); } }, msg.ms);
  }
  if (msg.type === "rendue") { clearTimeout(vv.finMonture); }
}
function location(role) {
  monture = null;
  const titre = role === "cheval" ? "🐎 Écuries : louer un cheval" : role === "moto" ? "🏍️ Location de motos de piste" : "🏍️ Location de quads";
  const corps = h("div", { class: "comptoir location-montures" });
  const maj = () => {
    try {
      if (!monture) { corps.replaceChildren(h("p", { class: "note", texte: "Un instant…" })); return; }
      const note = h("p", { class: "note", texte: `Votre argent : ${f(monture.argent)}. ${role === "cheval" ? "Un cheval se loue pour une promenade libre : pas, trot, galop, dans toute la ville. Il s’essouffle au galop." : "Un quad se loue pour rouler librement ou pour courir sur la piste."} La location est limitée dans le temps.` });
      const alerte = monture.ici ? null : h("p", { class: "alerte", texte: role === "cheval" ? "Rendez-vous aux écuries de la ville pour louer." : "Rendez-vous à la piste de quad de la ville pour louer." });
      const loue = monture.loue ? h("p", { class: "note", texte: "Vous louez déjà une monture." }) : null;
      corps.replaceChildren(note, alerte, loue, h("ul", { class: "articles" }, ...monture.montures.map((x) => {
        const trop = monture.argent < x.prix;
        return h("li", {}, h("span", { texte: `${x.emoji} ${x.nom}` }), h("small", { texte: `${x.minutes} min${trop ? " · pas assez d’argent" : ""}` }), h("b", { texte: f(x.prix) }),
          h("button", { class: "b b-plein", type: "button", texte: "Louer et monter", disabled: !monture.ici || trop || monture.loue ? true : undefined, onclick: () => envoyer("mon-louer", { id: x.id }) }));
      })));
      if (!corps.contains(document.activeElement)) corps.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
    } catch (e) { console.error("location", e); }
  };
  redessinerMon = maj;
  maj();
  vv.m.ui.ouvrirPanneau(titre, corps, { onFermer: () => { if (redessinerMon === maj) redessinerMon = null; } });
  envoyer("mon-etat", { role });
}
