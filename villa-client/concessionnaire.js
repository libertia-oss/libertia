// L'appli « 🚘 Concessionnaire » du telephone (L11) : la vitrine des offres des joueurs, mes offres (creer, prix, stock, retirer),
// mes ventes et ma note, et la note qu'on donne a un vendeur apres un achat. Le serveur decide de tout
// (villa-serveur/ville-concessionnaire.js) : ici, on demande et on montre ; jamais un prix a payer envoye par le navigateur.
import * as Vie from "../lib/jeux/vie.js";
import * as K from "../lib/jeux/concessionnaire.js";
import { h } from "./interface.js";
import { apercuVehicule } from "./apercu-vehicule.js";
import { tuto } from "./metiers.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });
const etoiles = (n) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
const noteTexte = (r) => (r && r.n ? `${etoiles(r.moyenne)} ${r.moyenne} (${r.n} avis${r.provisoire ? ", provisoire" : ""})` : "Pas encore de note");

// le bouton de la concession du jeu : les offres des joueurs, a cote du catalogue
export function boutonOffres(m, hote) {
  if (!K.CONCESSIONNAIRE_ACTIF || !hote) return;
  hote.prepend(h("button", { class: "b b-plein conc-offres-btn", type: "button", texte: "🚘 Offres des concessionnaires (joueurs)", onclick: () => ouvrirConcessionnaire(m) }));
}

export function ouvrirConcessionnaire(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "concessionnaire comptoir" });
  let etat = null;
  let onglet = "vitrine";
  let apercu = null;
  const formulaire = { modele: null, couleur: "origine", serie: "aucune", prix: 0, stock: 1 };
  const dessiner = () => {
    if (!etat) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    if (!etat.actif) { corps.replaceChildren(h("p", { class: "note", texte: "Le métier de concessionnaire n’est pas encore ouvert. Pour ACHETER une voiture, va à la concession Lagune Motors, en ville (🚘 sur la carte)." })); return; }
    const barre = h("div", { class: "rangee conc-onglets" },
      ...[["vitrine", "🚘 Vitrine"], ["offres", "📦 Mes offres"], ["ventes", "💰 Mes ventes"]].map(([id, nom]) =>
        h("button", { class: `b${onglet === id ? " b-plein" : ""}`, type: "button", texte: nom, onclick: () => { onglet = id; dessiner(); } })));
    const aide = tuto("concessionnaire", "Comment ça marche ?", [
      "Pour vendre : prends le poste « Concessionnaire » (appli Emplois, à la concession Lagune Motors).",
      `Tu composes une offre avec un modèle existant, une couleur, un nom de série (dans la liste) et ton prix (de 90 % à 130 % du catalogue). Tu paies le prix de gros à la mise en stock (${Math.round(K.GROS.part * 100)} % du catalogue).`,
      `Quand un client achète, tu reçois le prix moins ${Math.round(etat.regles.taxe * 100)} % de taxe. Un invendu retiré rembourse ${Math.round(etat.regles.retrait * 100)} % du prix de gros.`,
      "Les acheteurs te notent de 1 à 5 étoiles : ta réputation est visible dans la vitrine.",
    ]);
    const aNoter = etat.aNoter.length ? h("section", { class: "conc-noter" },
      h("b", { texte: "⭐ Notez vos achats" }),
      ...etat.aNoter.map((a) => h("div", { class: "rangee" },
        h("span", { texte: `${Vie.VEHICULES[a.modele]?.nom || a.modele} · ${a.vendeur}` }),
        ...[1, 2, 3, 4, 5].map((n) => h("button", { class: "b conc-etoile", type: "button", "aria-label": `${n} étoile${n > 1 ? "s" : ""}`, texte: `${n}★`, onclick: () => envoyer(m, { action: "conc-noter", vente: a.id, etoiles: n }) }))))) : "";
    corps.replaceChildren(aide, aNoter, barre, onglet === "vitrine" ? vitrine() : onglet === "offres" ? mesOffres() : mesVentes());
    if (onglet !== "offres" && apercu) { apercu.fermer(); apercu = null; }
  };

  const vitrine = () => {
    if (!etat.offres.length) return h("p", { class: "note", texte: "Aucune offre de joueur pour l’instant." });
    return h("ul", { class: "articles conc-liste" }, ...etat.offres.map((o) => h("li", {},
      h("span", { texte: `${o.emoji} ${o.nom}${o.serie ? ` · ${o.serie}` : ""}` }),
      h("small", { texte: `${etat.palette[o.couleur] || ""} · ${o.nomVendeur} ${noteTexte(o.note)} · stock ${o.stock}` }),
      h("button", { class: "b b-plein", type: "button", texte: `Acheter ${f(o.prix)}`, disabled: o.vendeur === m.moi.id ? true : undefined, onclick: () => envoyer(m, { action: "conc-acheter", id: o.id }) }))));
  };

  const mesVentes = () => h("div", {},
    h("p", { class: "note", texte: `Ma note : ${noteTexte(etat.maNote)}` }),
    etat.mesVentes.length ? h("ul", { class: "articles conc-liste" }, ...etat.mesVentes.slice().reverse().map((x) => h("li", {},
      h("span", { texte: `${Vie.VEHICULES[x.modele]?.nom || x.modele}` }),
      h("small", { texte: `Vendu ${f(x.prix)} · reçu ${f(x.gain)} · ${x.note ? etoiles(x.note) : "pas encore noté"}` })))) : h("p", { class: "note", texte: "Aucune vente pour l’instant." }));

  const mesOffres = () => {
    const mod = etat.modeles.find((x) => x.type === formulaire.modele) || etat.modeles[0];
    if (!mod) return h("p", { class: "note", texte: "Aucun modèle disponible." });
    if (formulaire.modele !== mod.type) { formulaire.modele = mod.type; formulaire.prix = mod.prix; formulaire.couleur = "origine"; }
    const select = (nom, valeurs, courant, quand) => {
      const s = h("select", { "aria-label": nom }, ...valeurs.map(([k, t]) => h("option", { value: k, texte: t, selected: k === courant ? true : undefined })));
      s.addEventListener("change", () => quand(s.value));
      s.addEventListener("keydown", (e) => e.stopPropagation());
      return s;
    };
    const prix = h("input", { type: "number", inputmode: "numeric", min: String(mod.min), max: String(mod.max), step: "1", value: String(formulaire.prix), "aria-label": "Prix de vente en francs" });
    prix.addEventListener("input", () => { formulaire.prix = Math.round(Number(prix.value) || 0); });
    prix.addEventListener("keydown", (e) => e.stopPropagation());
    const stock = select("Stock", Array.from({ length: etat.regles.stockMax }, (_, i) => [String(i + 1), `${i + 1} exemplaire${i ? "s" : ""}`]), String(formulaire.stock), (v) => { formulaire.stock = Number(v); dessiner(); });
    const hote = h("div", { class: "conc-apercu" });
    const gros = mod.gros * formulaire.stock;
    const form = h("section", { class: "conc-form" },
      h("b", { texte: "Nouvelle offre" }),
      hote,
      select("Modèle", etat.modeles.map((x) => [x.type, `${x.emoji} ${x.nom} (${f(x.prix)})`]), mod.type, (v) => { formulaire.modele = v; formulaire.prix = etat.modeles.find((x) => x.type === v).prix; formulaire.couleur = "origine"; dessiner(); }),
      mod.couleurs ? select("Couleur", Object.entries(etat.palette), formulaire.couleur, (v) => { formulaire.couleur = v; }) : h("small", { texte: "Ce modèle n’existe que dans sa teinte d’origine." }),
      select("Série", Object.entries(etat.series), formulaire.serie, (v) => { formulaire.serie = v; }),
      h("label", { class: "conc-champ" }, h("span", { texte: `Prix (de ${f(mod.min)} à ${f(mod.max)})` }), prix),
      stock,
      h("small", { texte: `À payer maintenant : ${f(gros)} (prix de gros). Tu en retires ${f(Math.round(mod.gros * etat.regles.retrait) * formulaire.stock)} si tu retires l’invendu.` }),
      h("button", { class: "b b-plein", type: "button", texte: "Mettre en vitrine", disabled: !etat.employe ? true : undefined, onclick: () => envoyer(m, { action: "conc-creer", modele: formulaire.modele, couleur: formulaire.couleur, serie: formulaire.serie, prix: formulaire.prix, stock: formulaire.stock }) }),
      etat.employe ? "" : h("small", { class: "conc-alerte", texte: "Il faut d’abord être embauché·e comme concessionnaire (appli Emplois)." }));
    setTimeout(() => {
      try {
        if (!hote.isConnected) return;
        apercu?.fermer();
        apercu = apercuVehicule(hote);
        apercu.montrer(mod.type, Vie.VEHICULES[mod.type]?.sorte);
      } catch (e) { console.warn("apercu concessionnaire", e?.message); }
    }, 0);
    const liste = etat.mesOffres.length ? h("ul", { class: "articles conc-liste" }, ...etat.mesOffres.map((o) => {
      const d = etat.modeles.find((x) => x.type === o.modele);
      const nouveau = h("input", { type: "number", inputmode: "numeric", value: String(o.prix), min: String(d?.min || 0), max: String(d?.max || 0), "aria-label": `Nouveau prix de ${o.nom}` });
      nouveau.addEventListener("keydown", (e) => e.stopPropagation());
      return h("li", {},
        h("span", { texte: `${o.emoji} ${o.nom}${o.serie ? ` · ${o.serie}` : ""}` }),
        h("small", { texte: `${etat.palette[o.couleur] || ""} · ${f(o.prix)} · stock ${o.stock}` }),
        h("div", { class: "rangee" }, nouveau, h("button", { class: "b", type: "button", texte: "Prix", onclick: () => envoyer(m, { action: "conc-modifier", id: o.id, prix: Math.round(Number(nouveau.value) || 0) }) }),
          h("button", { class: "b", type: "button", texte: "+1 en stock", onclick: () => envoyer(m, { action: "conc-modifier", id: o.id, ajouter: 1 }) }),
          h("button", { class: "b b-danger", type: "button", texte: "Retirer", onclick: () => { if (confirm(`Retirer ${o.nom} ? Les invendus sont remboursés en partie.`)) envoyer(m, { action: "conc-retirer", id: o.id }); } })));
    })) : h("p", { class: "note", texte: `Aucune offre en vitrine (${etat.mesOffres.length}/${etat.regles.plafond}).` });
    return h("div", {}, h("p", { class: "note", texte: `Offres : ${etat.mesOffres.length}/${etat.regles.plafond}` }), liste, form);
  };

  vv.ecouter("conc", "appli", (msg) => { etat = msg; if (!corps.contains(document.activeElement) || document.activeElement.tagName === "BUTTON") dessiner(); });
  dessiner();
  envoyer(m, { action: "conc-etat" });
  m.ui.ouvrirPanneau("🚘 Concessionnaire", corps, { large: true, onFermer: () => { apercu?.fermer(); apercu = null; } });
}
