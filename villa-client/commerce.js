// Les boutiques des joueurs (galerie marchande) et le Store d'applications. Un client voit les articles en rayon, leurs prix
// et le stock ; le gerant voit tout le catalogue de son type de boutique, fixe ses prix et reapprovisionne (au prix de gros).
import * as Vie from "../lib/jeux/vie.js";
import * as F from "../lib/jeux/finance.js";
import { h } from "./interface.js";
import { tuto } from "./metiers.js";
import { detteCaisse } from "./finance.js";
import { GENRES_APPS } from "./genres-apps.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });

// ---------------------------------------------------------------- une boutique
export function ouvrirBoutique(m, msg) {
  const vv = m.vieVille;
  const corps = h("div", { class: "comptoir catalogue boutique-joueur" });
  vv.boutiqueOuverte = msg;
  const dessiner = () => {
    const b = vv.boutiqueOuverte;
    const vie = vv.vie || {};
    const E = F.ENTREPRISES[b.type];
    const quantites = (vv.quantitesBoutique = vv.quantitesBoutique || {});
    const entete = h("p", { class: "note", texte: `${E.emoji} ${E.nom} · niveau ${b.niveau} · propriétaire : ${b.proprio}${b.gerant ? " (c’est vous)" : ""} · votre argent : ${f(vie.argent || 0)}` });
    let contenu;
    if (!b.gerant) {
      contenu = b.articles.length ? h("div", { class: "grille-produits" }, ...b.articles.map((a) => {
        const q = quantites[a.cle] || 1;
        const verrou = a.alcool && !vie.majeur;
        return h("div", { class: `fiche-produit${verrou ? " verrou" : ""}` },
          h("div", { class: "emoji-produit", texte: a.emoji }),
          h("b", { class: "nom-produit", texte: a.nom }),
          h("small", { texte: `${a.stock} en rayon${a.base !== a.prix ? ` · marché ${f(a.base)}` : ""}` }),
          h("span", { class: "prix-produit", texte: f(a.prix) }),
          h("div", { class: "rangee" },
            h("button", { class: "b", type: "button", texte: "−", onclick: () => { quantites[a.cle] = Math.max(1, q - 1); dessiner(); } }),
            h("span", { texte: `×${q}` }),
            h("button", { class: "b", type: "button", texte: "+", onclick: () => { quantites[a.cle] = Math.min(Math.min(10, a.stock), q + 1); dessiner(); } })),
          h("button", { class: "b b-plein", type: "button", texte: `Acheter · ${f(a.prix * q)}`, disabled: verrou || (!vie.admin && (vie.argent || 0) < a.prix * q) ? true : undefined, onclick: () => m.ui.confirmerDebit({ objet: `${q} × ${a.nom}`, prix: a.prix * q, solde: vie.argent, admin: vie.admin, onOk: () => envoyer(m, { action: "boutique-acheter", bid: b.bid, cle: a.cle, n: q }) }) }));
      })) : h("p", { class: "note", texte: "Le rayon est vide pour l’instant : le propriétaire n’a pas encore réapprovisionné." });
      if (b.rachats?.length) {
        contenu = h("div", {}, contenu, h("h4", { texte: "🔁 Revendre à la boutique (40 % du marché)" }),
          h("ul", { class: "articles" }, ...b.rachats.map((a) => h("li", {},
            h("span", { texte: `${a.emoji} ${a.nom}` }),
            h("small", { texte: `vous en avez ${a.dispo}` }),
            h("button", { class: "b", type: "button", texte: `Revendre 1 · ${f(a.prix)}`, onclick: () => envoyer(m, { action: "boutique-revendre", bid: b.bid, cle: a.cle, n: 1 }) })))));
      }
    } else {
      const enRayon = new Map(b.articles.map((a) => [a.cle, a]));
      contenu = h("div", {},
        tuto("boutique", "Gérer ma boutique", [
          "Choisis les articles de ton rayon : fixe ton prix (entre la moitié et 3 fois le prix du marché) et réapprovisionne-les au prix de gros (60 % du marché).",
          "Chaque fois qu’un joueur achète chez toi, tu reçois 90 % de la vente dans ta caisse (10 % de taxe). Récupère-la dans l’appli Business.",
          "Un bon prix attire les clients : trop cher, personne n’achète ; trop bas, tu gagnes peu. Ton kiosque est dans la galerie marchande.",
        ]),
        h("ul", { class: "articles gestion" }, ...b.catalogue.map((a) => {
          const x = enRayon.get(a.cle);
          const champ = h("input", { type: "number", min: "0", value: String(Vie.localDe(x?.prix || Math.round(a.prix * 1.2))), "aria-label": `Prix de ${a.nom}` });
          return h("li", {},
            h("span", { texte: `${a.emoji} ${a.nom}` }),
            h("small", { texte: `marché ${f(a.prix)} · gros ${f(a.gros)}${x ? ` · en rayon : ${x.stock}` : ""}` }),
            h("div", { class: "rangee" }, champ,
              h("button", { class: "b", type: "button", texte: x ? "Prix" : "Mettre en rayon", onclick: () => envoyer(m, { action: "boutique-prix", bid: b.bid, cle: a.cle, prix: Vie.versFcfa(Number(champ.value)) }) }),
              x ? h("button", { class: "b b-plein", type: "button", texte: `+10 · ${f(a.gros * 10)}`, onclick: () => envoyer(m, { action: "boutique-stocker", bid: b.bid, cle: a.cle, n: 10 }) }) : "",
              x ? h("button", { class: "b", type: "button", texte: "Retirer", onclick: () => envoyer(m, { action: "boutique-retirer", bid: b.bid, cle: a.cle }) }) : ""));
        })));
    }
    const caisse = b.gerant ? h("div", { class: "rangee" },
      h("b", { texte: `🧾 Caisse : ${f(b.caisse || 0)}` }),
      h("button", { class: "b b-plein", type: "button", texte: "Encaisser", disabled: (b.caisse || 0) < 1 ? true : undefined, onclick: () => { envoyer(m, { action: "biz-encaisser", id: b.bid }); setTimeout(() => envoyer(m, { action: "boutique-voir", bid: b.bid }), 600); } })) : "";
    corps.replaceChildren(entete, ...(b.gerant ? detteCaisse(m, vie, b.bid, b.nom, b.caisse) : []), caisse, contenu);
  };
  dessiner();
  vv.panneauBoutique = dessiner;
  m.ui.ouvrirPanneau(`🛍️ ${msg.nom}`, corps, { large: true, onFermer: () => { if (vv.panneauBoutique === dessiner) vv.panneauBoutique = null; vv.boutiqueOuverte = null; } });
}

// ---------------------------------------------------------------- le Store d'applications
export function ouvrirStore(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "comptoir store" });
  const dessiner = () => {
    const s = vv.store;
    const vie = vv.vie || {};
    if (!s) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement du Store…" })); return; }
    corps.replaceChildren(
      tuto("store", "Comment ça marche ?", [
        "Le Store propose les applications et les jeux créés par les studios des autres joueurs. Installe-en : une appli rapporte de l’argent à son studio (70 % du prix).",
        "Ouvre une application installée pour te détendre, jouer ou apprendre (une pause de 2 minutes entre deux fois). Les versions plus récentes font plus d’effet.",
        "Tu as fini un atelier de développement ? Ouvre ton propre studio (appli Business) et publie tes applications ici !",
      ]),
      h("p", { class: "note", texte: `Votre argent : ${f(vie.argent || 0)} · ${s.installees} application(s) installée(s)` }),
      s.apps.length ? h("ul", { class: "articles offres" }, ...s.apps.map((a) => {
        const G = GENRES_APPS[a.genre] || GENRES_APPS.jeu;
        return h("li", {},
          h("span", { texte: `${G.emoji} ${a.nom} · v${a.version}` }),
          h("small", { texte: `${G.nom} · ${a.studio} (${a.proprio}) · ${a.installs} installation(s)` }),
          h("b", { texte: a.prix ? f(a.prix) : "Gratuit" }),
          h("div", { class: "rangee" }, a.installee
            ? h("button", { class: "b b-plein", type: "button", texte: "▶ Ouvrir", onclick: () => envoyer(m, { action: "app-utiliser", id: a.id }) })
            : h("button", { class: "b b-plein", type: "button", texte: "Installer", disabled: !vie.admin && (vie.argent || 0) < a.prix ? true : undefined, onclick: () => envoyer(m, { action: "store-installer", id: a.id }) })));
      })) : h("p", { class: "note", texte: "Aucune application publiée pour l’instant : ouvrez un studio et soyez le premier !" }));
  };
  dessiner();
  envoyer(m, { action: "store-liste" });
  vv.panneauStore = dessiner;
  m.ui.ouvrirPanneau("📲 Store d’applications", corps, { large: true, onFermer: () => { if (vv.panneauStore === dessiner) vv.panneauStore = null; } });
}
