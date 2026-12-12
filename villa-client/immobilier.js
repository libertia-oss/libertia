// L'appli « 🏘️ Immobilier » du telephone : sa parcelle (vendre, revendre, louer), les annonces des autres joueurs,
// les locations, les hotels et residences de PYO, et le coin des entrepreneurs (type, racheter, investir).
// Le serveur decide et paie (villa-serveur/ville-immobilier.js) ; ici on affiche et on demande.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as I from "../lib/jeux/immobilier.js";
import { MAISONS_PRETES } from "../lib/jeux/maisons_pretes.js";
import { h } from "./interface.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });
const ONGLETS = [["maison", "🏠 Ma maison"], ["acheter", "🔑 Acheter"], ["louer", "📃 Louer"], ["hotels", "🏨 Hôtels"], ["entreprendre", "🚀 Entreprendre"]];

export function ouvrirImmobilier(m, onglet = "maison") {
  const vv = m.vieVille;
  const corps = h("div", { class: "immo comptoir" });
  let etat = null;
  let annuaire = null;
  const dessiner = () => {
    const vie = vv.vie || {};
    const barre = h("div", { class: "rayons" }, ...ONGLETS.map(([k, t]) => h("button", { class: `puce-rayon${onglet === k ? " actif" : ""}`, type: "button", texte: t, onclick: () => { onglet = k; if (k === "entreprendre" && !annuaire) envoyer(m, { action: "entr-annuaire" }); dessiner(); } })));
    const zone = h("div", {});
    if (!etat) zone.append(h("p", { class: "note", texte: "Chargement…" }));
    else if (onglet === "maison") zone.append(...vueMaison(m, etat));
    else if (onglet === "acheter") zone.append(...vueAcheter(m, etat, vie));
    else if (onglet === "louer") zone.append(...vueLouer(m, etat, vie));
    else if (onglet === "hotels") zone.append(...vueHotels(m, etat));
    else zone.append(...vueEntreprendre(m, etat, annuaire));
    corps.replaceChildren(h("p", { class: "note", texte: `Solde : ${f(vie.argent || 0)}` }), barre, zone);
  };
  vv.ecouter("immo", "appli", (msg) => { etat = msg; dessiner(); });
  vv.ecouter("entr-annuaire", "appli", (msg) => { annuaire = msg.liste || []; dessiner(); });
  dessiner();
  envoyer(m, { action: "immo-liste" });
  if (onglet === "entreprendre") envoyer(m, { action: "entr-annuaire" });
  vv.redessiner = () => { if (!corps.contains(document.activeElement) || document.activeElement.tagName === "BUTTON") dessiner(); };
  m.ui.ouvrirPanneau("🏘️ Immobilier", corps, { onFermer: () => { vv.redessiner = null; } });
}

function champNombre(texte, valeur) {
  const placeholder = texte.replace("(F)", `(${Vie.symboleMonnaie()})`);
  return h("input", { type: "number", min: "0", placeholder, value: valeur ? String(Vie.localDe(valeur)) : "", "aria-label": placeholder });
}

function vueMaison(m, e) {
  const x = [];
  if (e.location) {
    x.push(h("h4", { texte: "🔑 Ma location" }),
      h("p", { texte: `Chez ${e.location.bailleur} · ${f(e.location.loyer)} par jour (payé automatiquement)` }),
      h("button", { class: "b", type: "button", texte: "Rendre les clés", onclick: () => { if (confirm("Quitter cette location ?")) envoyer(m, { action: "immo-quitter" }); } }));
  }
  const maisons = e.maisons || [];
  if (!maisons.length) {
    x.push(h("p", { class: "note", texte: `Vous n’avez pas de maison. ${e.libres} parcelles libres en ville : allez sur l’une d’elles (quartiers résidentiels) et touchez « Réclamer », ou achetez une maison (onglet Acheter). Prix des parcelles : de ${f(Math.min(...Object.values(e.prixQuartiers)))} à ${f(Math.max(...Object.values(e.prixQuartiers)))}. Vous pouvez en avoir ${e.max || 3} au plus.` }));
    return x;
  }
  x.push(h("h4", { texte: `🏘️ Mes maisons (${maisons.length}/${e.max || 3}) · valeur totale ${f(e.valeurTotale || 0)}` }),
    h("p", { class: "note", texte: "Revente à la ville : 60 % de la valeur (parcelle + maison). Les blocs de la maison reviennent dans votre stock." }));
  for (const p of maisons) x.push(...carteMaison(m, p, maisons.length));
  return x;
}

function carteMaison(m, p, nb) {
  const x = [h("h4", { texte: `${p.principale ? "⭐" : "🏠"} ${p.quartier || "Parcelle"} · ${p.pid}${p.fini ? " · terminée" : ""} · valeur ${f(p.valeur)}` })];
  if (!p.principale && nb > 1) x.push(h("button", { class: "b", type: "button", texte: "⭐ En faire ma maison principale (frigo, lit, livraisons)", onclick: () => envoyer(m, { action: "immo-principale", pid: p.pid }) }));
  if (p.locataire) x.push(h("p", { texte: `Louée à ${p.locataire.nom} · ${f(p.locataire.loyer)} par jour` }), h("button", { class: "b", type: "button", texte: "Mettre fin à la location", onclick: () => envoyer(m, { action: "immo-fin-location", pid: p.pid }) }));
  const prix = champNombre("Prix de vente (F)", p.vente?.prix);
  x.push(h("p", { class: "note", texte: p.vente ? `En vente à ${f(p.vente.prix)}` : "Vendre à un joueur" }),
    h("div", { class: "rangee" }, prix,
      h("button", { class: "b b-plein", type: "button", texte: p.vente ? "Changer le prix" : "Mettre en vente", onclick: () => envoyer(m, { action: "immo-vendre", pid: p.pid, prix: Vie.versFcfa(Number(prix.value)) }) }),
      p.vente ? h("button", { class: "b", type: "button", texte: "Retirer", onclick: () => envoyer(m, { action: "immo-vendre", pid: p.pid, retirer: true }) }) : ""));
  const loyer = champNombre("Loyer par jour (F)", p.location?.loyer);
  x.push(h("p", { class: "note", texte: "Louer cette maison" }),
    h("div", { class: "rangee" }, loyer,
      h("button", { class: "b b-plein", type: "button", texte: p.location ? "Changer le loyer" : "Proposer à la location", onclick: () => envoyer(m, { action: "immo-louer", pid: p.pid, loyer: Vie.versFcfa(Number(loyer.value)) }) }),
      p.location && !p.locataire ? h("button", { class: "b", type: "button", texte: "Retirer", onclick: () => envoyer(m, { action: "immo-louer", pid: p.pid, retirer: true }) }) : ""));
  x.push(h("button", { class: "b b-danger", type: "button", texte: `Revendre à la ville (${f(p.prixVille)})`, onclick: () => { if (confirm(`Revendre cette maison à la ville pour ${f(p.prixVille)} (60 %) ? Elle sera démontée (les blocs vont dans votre stock).`)) envoyer(m, { action: "immo-revendre", pid: p.pid }); } }));
  return x;
}

// Une maison neuve, toute prete et meublee, achetee depuis le telephone : posee sur sa parcelle encore vide, sinon sur
// la premiere parcelle libre du quartier choisi (la parcelle se paie en plus).
function vueMaisonsNeuves(m, e, vie) {
  const complet = (e.maisons || []).length >= (e.max || 3);
  if (complet) return [h("p", { class: "note", texte: `Vous avez déjà ${e.max || 3} maisons : le maximum. Revendez-en une pour en acheter une autre.` })];
  const quartiers = Object.keys(e.prixQuartiers || {});
  let quartier = quartiers[0];
  const choix = h("select", { "aria-label": "Quartier", onchange: (ev) => { quartier = ev.target.value; } },
    ...quartiers.map((q) => h("option", { value: q, texte: `${V.lieu(q)?.nom || q} · parcelle ${f(e.prixQuartiers[q])}` })));
  return [h("h4", { texte: "🏡 Maisons neuves (toutes prêtes, meublées)" }),
    h("p", { class: "note", texte: "Choisissez le quartier : la maison est posée sur une parcelle libre (le prix de la parcelle s’ajoute)." }),
    choix,
    h("ul", { class: "articles" }, ...MAISONS_PRETES.map((x) => h("li", {},
      h("span", { texte: `${x.emoji} ${x.nom} · ${x.resume}` }),
      h("b", { texte: f(x.prix) }),
      h("button", { class: "b b-plein", type: "button", texte: "Acheter", disabled: vie.location ? true : undefined, onclick: () => {
        const total = x.prix + (e.prixQuartiers[quartier] || 0);
        m.ui.confirmerDebit({ objet: `${x.nom} (parcelle comprise)`, prix: total, solde: vie.argent, admin: vie.admin, onOk: () => envoyer(m, { action: "maison-acheter", modele: x.id, quartier, aDistance: true }) });
      } }))))];
}

// Les ANNONCES de maisons neuves : chaque parcelle libre de la ville est une vraie annonce (une maison toute prete, son quartier, son
// prix parcelle comprise), de la plus proche a la plus lointaine ; « Visiter » pose un repere, « Acheter » la pose sur CETTE parcelle.
// (07/11/2026 : « il n'y a pas assez de maisons en vente » ; il y en avait 76 par ville, mais aucune ne se voyait comme annonce)
function vueAnnoncesNeuves(m, e, vie) {
  if ((e.maisons || []).length >= (e.max || 3)) return [];
  const prises = m.vieVille?.maisons?.parcelles || {};
  const ici = V.versLocal(m.controles.pos.x, m.controles.pos.z);
  const libres = V.PARCELLES.filter((p) => !p.speciale && !p.occupee && !prises[p.id] && e.prixQuartiers?.[p.quartier] !== undefined)
    .map((p) => ({ p, d: Math.hypot((p.x0 + p.x1) / 2 - ici.x, (p.z0 + p.z1) / 2 - ici.z) }))
    .sort((a, b) => a.d - b.d).slice(0, 30);
  if (!libres.length) return [h("p", { class: "note", texte: "Toutes les parcelles de la ville sont prises." })];
  const nomQ = (q) => V.QUARTIERS.find((x) => x.id === q)?.nom || q;
  return [h("h4", { texte: `🏡 Maisons neuves à vendre (${libres.length} annonces près de vous)` }),
    h("ul", { class: "articles" }, ...libres.map(({ p, d }, i) => {
      const x = MAISONS_PRETES[(p.id.length * 7 + i) % MAISONS_PRETES.length];
      const total = x.prix + (e.prixQuartiers[p.quartier] || 0);
      const trop = !vie.admin && (vie.argent || 0) < total;
      return h("li", {},
        h("span", { texte: `${x.emoji} ${x.nom} · ${nomQ(p.quartier)} (parcelle ${p.id})` }),
        h("small", { texte: `${x.resume} · à ${Math.round(d)} m` }),
        h("b", { texte: f(total) }),
        h("button", { class: "b", type: "button", texte: "📍 Visiter", onclick: () => { m.ui.fermerPanneau(); m.vieVille?.poserRepere?.((p.x0 + p.x1) / 2, p.z1 + 2, `${x.nom} à vendre`); } }),
        trop
          ? h("button", { class: "b b-or", type: "button", texte: "📱 Payer par mobile", onclick: () => import("./achats.js").then((a) => a.payerArticle(m, { nom: `${x.nom} (parcelle ${p.id})`, prix: total, action: { action: "maison-acheter", id: p.id, modele: x.id, aDistance: true } })) })
          : h("button", { class: "b b-plein", type: "button", texte: "Acheter", disabled: vie.location ? true : undefined, onclick: () => m.ui.confirmerDebit({ objet: `${x.nom} (parcelle ${p.id})`, prix: total, solde: vie.argent, admin: vie.admin, onOk: () => envoyer(m, { action: "maison-acheter", id: p.id, modele: x.id, aDistance: true }) }) }));
    }))];
}

function vueAcheter(m, e, vie) {
  const remise = e.entrepreneur === "repreneur" ? 1 - I.AVANTAGE : 1;
  const neuves = [...vueAnnoncesNeuves(m, e, vie), ...vueMaisonsNeuves(m, e, vie)];
  if (!e.annonces.length) return [...neuves, h("h4", { texte: "🔑 Maisons des joueurs" }), h("p", { class: "note", texte: "Aucune maison en vente pour l’instant." })];
  return [...neuves, h("h4", { texte: "🔑 Maisons des joueurs" }), h("ul", { class: "articles" }, ...e.annonces.map((a) => h("li", {},
    h("span", { texte: `${a.quartier} · ${a.vendeur}${a.fini ? " · maison terminée" : ""}` }),
    h("b", { texte: f(Math.round(a.prix * remise)) }),
    a.moi ? h("small", { texte: "votre annonce" }) : h("button", { class: "b b-plein", type: "button", texte: "Acheter", disabled: (vie.parcelles || []).length >= (e.max || 3) ? true : undefined, onclick: () => m.ui.confirmerDebit({ objet: `Maison de ${a.vendeur} (${a.quartier})`, prix: Math.round(a.prix * remise), solde: vie.argent, admin: vie.admin, onOk: () => envoyer(m, { action: "immo-acheter", pid: a.pid }) }) }))))];
}

function vueLouer(m, e, vie) {
  if (!e.locations.length) return [h("p", { class: "note", texte: "Aucune maison à louer pour l’instant." })];
  return [h("p", { class: "note", texte: "Le loyer est payé chaque jour automatiquement. Le locataire est chez lui : il y dort, s’y lave, y cuisine." }),
    h("ul", { class: "articles" }, ...e.locations.map((a) => h("li", {},
      h("span", { texte: `${a.quartier} · chez ${a.bailleur}${a.fini ? " · maison terminée" : ""}` }),
      h("b", { texte: `${f(a.loyer)} / jour` }),
      a.moi ? h("small", { texte: "votre maison" }) : h("button", { class: "b b-plein", type: "button", texte: "Louer", disabled: (vie.parcelles || []).length || e.location ? true : undefined, onclick: () => envoyer(m, { action: "immo-prendre", pid: a.pid }) }))))];
}

function vueHotels(m, e) {
  const x = [h("p", { class: "note", texte: "Les hôtels et résidences de PYO : une nuit (24 h) donne une chambre où l’on dort, se lave et mange (service en chambre). Il faut être sur place pour en profiter." })];
  if (e.hotel) {
    const reste = Math.max(0, Math.round((e.hotel.jusqu - Date.now()) / 3600000));
    x.push(h("h4", { texte: `${e.hotel.emoji} Ma chambre : ${e.hotel.nom} (encore ${reste} h)` }),
      h("div", { class: "rangee" }, ...Object.entries(I.SERVICES_HOTEL).map(([k, s]) => h("button", { class: "b b-plein", type: "button", texte: `${s.emoji} ${s.nom}${k === "manger" ? ` (${f(e.hotel.repas)})` : ""}`, onclick: () => envoyer(m, { action: "hotel-service", service: k }) }))));
  }
  x.push(h("ul", { class: "articles" }, ...Object.entries(I.HOTELS).map(([k, H]) => h("li", {},
    h("span", { texte: `${H.emoji} ${H.nom} · ${"★".repeat(H.etoiles)}` }),
    h("b", { texte: `${f(H.nuit)} / nuit` }),
    h("button", { class: "b", type: "button", texte: e.hotel?.id === k ? "Prolonger" : "Réserver", onclick: () => envoyer(m, { action: "hotel-reserver", hotel: k }) }),
    h("button", { class: "b", type: "button", texte: "🗺️", title: "Y aller", onclick: () => { m.ui.fermerPanneau(); m.vieVille?.poserRepere(H.entree.x, H.entree.z, H.nom, H.lieu); } })))));
  return x;
}

function vueEntreprendre(m, e, annuaire) {
  const x = [h("h4", { texte: "Mon type d’entrepreneur" }),
    h("div", { class: "rayons" }, ...Object.entries(I.TYPES_ENTREPRENEUR).map(([k, T]) => h("button", { class: `puce-rayon${e.entrepreneur === k ? " actif" : ""}`, type: "button", title: T.texte, texte: `${T.emoji} ${T.nom}`, onclick: () => envoyer(m, { action: "entr-type", type: k }) }))),
    h("p", { class: "note", texte: e.entrepreneur ? I.TYPES_ENTREPRENEUR[e.entrepreneur].texte : "Choisissez un type : il donne un petit avantage (on en change une fois par jour)." }),
    h("h4", { texte: "Racheter ou investir" })];
  if (!annuaire) { x.push(h("p", { class: "note", texte: "Chargement des entreprises…" })); return x; }
  if (!annuaire.length) { x.push(h("p", { class: "note", texte: "Aucune entreprise d’autres joueurs pour l’instant." })); return x; }
  x.push(h("p", { class: "note", texte: "Le propriétaire doit être connecté pour accepter. Rachat : au moins 80 % de la valeur. Investir : des parts des bénéfices (il garde 51 %)." }),
    h("ul", { class: "articles" }, ...annuaire.map((b) => {
      const offre = champNombre(`Offre (≥ ${f(Math.ceil(b.valeur * I.RACHAT_MIN))})`, Math.ceil(b.valeur * I.RACHAT_MIN));
      const part = h("input", { type: "number", min: String(I.INVEST_MIN), max: String(Math.max(I.INVEST_MIN, b.partsLibres)), step: "1", value: String(I.INVEST_MIN), "aria-label": "Parts (%)" });
      return h("li", {},
        h("span", { texte: `${b.enLigne ? "🟢" : "⚪"} ${b.nom} · niv. ${b.niveau} · ${b.proprio}` }),
        h("b", { texte: f(b.valeur) }),
        h("div", { class: "rangee" }, offre, h("button", { class: "b", type: "button", texte: "🔁 Racheter", disabled: b.enLigne ? undefined : true, onclick: () => envoyer(m, { action: "entr-racheter", bid: b.bid, prix: Vie.versFcfa(Number(offre.value)) }) })),
        b.partsLibres >= I.INVEST_MIN ? h("div", { class: "rangee" }, part, h("small", { texte: "%" }), h("button", { class: "b", type: "button", texte: "💼 Investir", disabled: b.enLigne ? undefined : true, onclick: () => envoyer(m, { action: "entr-investir", bid: b.bid, part: Number(part.value) }) })) : "");
    })));
  return x;
}
