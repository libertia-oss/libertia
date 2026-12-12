// Entreprises, bourse et classements (Forbes) : trois applis du telephone. Les cours sont calcules (lib/jeux/finance.js),
// le navigateur les recalcule au meme rythme que le serveur ; les comptes (argent, portefeuille, caisses) sont au serveur.
import { nomVilleActive as NV } from "./ville-active.js";
import * as Vie from "../lib/jeux/vie.js";
import * as F from "../lib/jeux/finance.js";
import { h } from "./interface.js";
import { tuto } from "./metiers.js";
import { GENRES_APPS } from "./genres-apps.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });

// Une caisse NEGATIVE (les charges ont depasse les ventes) ne s'encaisse pas : on explique la dette et on la regle avec son argent
// (le serveur : « eco-renflouer » ; cet argent reste dans la caisse de l'entreprise). Rien d'autre ne change.
export function detteCaisse(m, vie, id, nom, caisse) {
  if (!((caisse || 0) < 0)) return [];
  const du = Math.ceil(-caisse);
  const champ = h("input", { type: "number", min: "1", value: String(Vie.localDe(du)), "aria-label": `Montant à verser en ${Vie.symboleMonnaie()}` });
  return [
    h("p", { class: "alerte", texte: `⚠️ Caisse à découvert : dette de ${f(du)}. Les charges et les sinistres ont dépassé les ventes : on ne peut rien encaisser tant que la caisse est négative. Versez de l’argent pour la remettre à zéro ; il reste dans la caisse de l’entreprise.` }),
    h("div", { class: "rangee" }, champ,
      h("button", { class: "b b-plein", type: "button", texte: "Régler la dette",
        onclick: () => { const montant = Vie.versFcfa(Number(champ.value)); if (montant > 0) m.ui.confirmerDebit({ objet: `Régler la dette de « ${nom} »`, prix: montant, solde: vie.argent, admin: vie.admin, onOk: () => envoyer(m, { action: "eco-renflouer", id, montant }) }); } }))];
}

// ---------------------------------------------------------------- Entreprises
export function ouvrirEntreprises(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "entreprises" });
  let nomChoisi = {};
  const dessiner = () => {
    const vie = vv.vie || {};
    const b = vv.business;
    if (!b) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    // boutique (kiosque a la galerie), associes (SARL) et studio (applications) de chaque entreprise
    const extras = (x) => {
      const E = F.ENTREPRISES[x.type];
      const l = [];
      if (E.boutique) {
        l.push(h("div", { class: "rangee" },
          h("button", { class: "b b-plein", type: "button", texte: `🛍️ Gérer ma boutique (kiosque n°${Number.isInteger(x.kiosque) ? x.kiosque + 1 : "…"})`, onclick: () => envoyer(m, { action: "boutique-voir", bid: x.id }) }),
          h("small", { texte: `${Object.keys(x.articles || {}).length} article(s) en rayon` })));
      }
      // les associes
      const champPart = h("input", { type: "number", min: "5", max: "49", value: "20", "aria-label": "Part en %" });
      const choix = h("select", { "aria-label": "Associé" }, h("option", { value: "", texte: "Choisir un joueur connecté…" }), ...[...m.joueurs.values()].map((j) => h("option", { value: String(j.id), texte: j.nom })));
      l.push(h("details", { class: "assoc" },
        h("summary", { texte: `🤝 Associés (${(x.associes || []).length}/3)${(x.associes || []).length ? ` : ${x.associes.map((a) => `${a.nom} ${a.part} %`).join(", ")}` : ""}` }),
        h("small", { texte: "Une SARL : vous gardez au moins 51 %. L’associé achète sa part (valeur de l’entreprise × part) et touche autant des bénéfices à chaque encaissement." }),
        h("div", { class: "rangee" }, choix, champPart,
          h("button", { class: "b b-plein", type: "button", texte: "Proposer", onclick: () => { if (choix.value) envoyer(m, { action: "assoc-inviter", bid: x.id, a: Number(choix.value), part: Number(champPart.value) }); } }))));
      // le studio : les applications
      if (E.studio) {
        const nom = h("input", { type: "text", maxlength: "24", placeholder: "Nom de l’application", "aria-label": "Nom de l’application" });
        const genre = h("select", { "aria-label": "Genre" }, ...Object.entries(GENRES_APPS).map(([id, g]) => h("option", { value: id, texte: `${g.emoji} ${g.nom}` })));
        l.push(h("div", { class: "studio" },
          h("b", { texte: "🧑‍💻 Mes applications" }),
          (x.apps || []).length ? h("ul", { class: "articles" }, ...x.apps.map((a) => {
            const G = GENRES_APPS[a.genre] || GENRES_APPS.jeu;
            const prete = !(a.pretDans > 0);
            const prix = h("input", { type: "number", min: "0", value: String(Vie.localDe(a.prix || 0)), "aria-label": "Prix" });
            return h("li", {},
              h("span", { texte: `${G.emoji} ${a.nom} · v${a.version}` }),
              h("small", { texte: !prete ? `⏳ En développement : encore ${Math.ceil(a.pretDans / 1000)} s` : a.publie ? `✅ Publiée · ${a.installs} installation(s) · ${f(a.revenus || 0)} gagnés` : "Prête : à publier" }),
              h("div", { class: "rangee" }, prete ? [prix,
                h("button", { class: "b b-plein", type: "button", texte: a.publie ? "Prix" : "🚀 Publier", onclick: () => envoyer(m, { action: "app-publier", bid: x.id, id: a.id, prix: Vie.versFcfa(Number(prix.value)) }) }),
                a.version < 5 ? h("button", { class: "b", type: "button", texte: `⬆️ v${a.version + 1} · ${f(60000 * a.version)}`, onclick: () => envoyer(m, { action: "app-ameliorer", bid: x.id, id: a.id }) }) : ""] : ""));
          })) : h("small", { texte: "Aucune application : développez-en une (40 000 F, quelques minutes de développement)." }),
          h("div", { class: "rangee" }, nom, genre, h("button", { class: "b b-plein", type: "button", texte: "Développer · 40 000 F", onclick: () => { envoyer(m, { action: "app-creer", bid: x.id, nom: nom.value, genre: genre.value }); } }))));
      }
      return l;
    };
    corps.replaceChildren(
      tuto("business", "Comment ça marche ?", [
        "Lance ton entreprise : une boutique (animalerie, téléphones, électronique, supermarché, bar, restaurant, robotique) a son kiosque à la galerie marchande Plateau Mall. Tu y mets des articles en rayon, tu fixes tes prix : chaque achat d’un joueur revient à ta caisse (90 %).",
        "Elle rapporte aussi toute seule chaque heure (jusqu’à 12 h) et touche une part des ventes des magasins de la ville. « Encaisser » récupère la caisse ; « Développer » monte de niveau.",
        "Associe-toi (SARL : tu gardes 51 %) pour partager mise et bénéfices. Les experts ont des entreprises à eux : robotique avec l’atelier IoT, studio d’applis et de jeux avec un atelier de développement ou d’IA. Aucun maximum, mais des charges chaque heure : sous zéro c’est la dette, puis la faillite.",
      ]),
      h("p", { class: "note", texte: `Votre argent : ${f(vie.argent || 0)}.` }),
      h("h4", { texte: `🏢 Mes entreprises (${b.mes.length})` }),
      b.mes.length ? h("div", {}, ...b.mes.map((x) => {
        const E = F.ENTREPRISES[x.type];
        return h("section", { class: "carte-emploi" },
          h("b", { texte: `${E.emoji} ${x.nom}` }),
          h("small", { texte: `${E.nom} · niveau ${x.niveau}/${F.NIVEAU_MAX} · +${f(x.revenu)} / h · valeur ${f(x.valeur)} · ventes partagées : ${f(x.ventes || 0)}` }),
          ...detteCaisse(m, vie, x.id, x.nom, x.caisse),
          h("div", { class: "rangee" },
            h("button", { class: "b b-or", type: "button", texte: (x.caisse || 0) < 0 ? `💰 Caisse à découvert : ${f(x.caisse)}` : `💰 Encaisser ${f(x.caisse || 0)}`, disabled: (x.caisse || 0) < 1 ? true : undefined, onclick: () => envoyer(m, { action: "biz-encaisser", id: x.id }) }),
            x.niveau < F.NIVEAU_MAX ? h("button", { class: "b b-plein", type: "button", texte: `📈 Développer ${f(x.prixAmelioration)}`, disabled: !vie.admin && (vie.argent || 0) < x.prixAmelioration ? true : undefined, onclick: () => envoyer(m, { action: "biz-ameliorer", id: x.id }) }) : h("small", { texte: "Niveau max" }),
            h("button", { class: "b", type: "button", texte: "Fermer", onclick: () => { if (confirm(`Fermer « ${x.nom} » ? Vous récupérez la moitié de sa valeur.`)) envoyer(m, { action: "biz-fermer", id: x.id }); } })),
          ...extras(x));
      })) : h("p", { class: "note", texte: "Vous n’avez pas encore d’entreprise." }),
      h("div", {}, h("h4", { texte: "➕ Créer une entreprise" }),
        h("ul", { class: "articles offres" }, ...Object.entries(F.ENTREPRISES).map(([id, E]) => {
          const champ = h("input", { type: "text", maxlength: "24", placeholder: `Nom (ex. ${E.nom} de ${m.moi.nom || "toi"})`, value: nomChoisi[id] || "", "aria-label": "Nom de l’entreprise", oninput: (e) => { nomChoisi[id] = e.target.value; } });
          return h("li", {},
            h("span", { texte: `${E.emoji} ${E.nom}` }),
            h("small", { texte: `Vend : ${E.vend}${E.competence ? " · 🎓 atelier requis" : ""} · ${(b.annuaire.filter((a) => a.type === id).length)} entreprise(s) en ville` }),
            h("b", { texte: f(E.capital) }),
            h("div", { class: "rangee" }, champ, h("button", { class: "b b-plein", type: "button", texte: "Lancer", disabled: (!vie.admin && (vie.argent || 0) < E.capital) ? true : undefined, onclick: () => m.ui.confirmerDebit({ objet: `Créer : ${E.nom}`, prix: E.capital, solde: vie.argent, admin: vie.admin, onOk: () => envoyer(m, { action: "biz-creer", type: id, nom: nomChoisi[id] || "" }) }) })));
        }))),
      (b.associeDe || []).length ? h("div", {}, h("h4", { texte: "🤝 Mes parts d’associé" }), h("ul", { class: "articles" }, ...b.associeDe.map((a) => h("li", {}, h("span", { texte: `${F.ENTREPRISES[a.type].emoji} ${a.nom}` }), h("small", { texte: `${a.part} % · propriétaire ${a.proprio} · valeur de votre part ${f(Math.round(a.valeur * a.part / 100))}` }), h("button", { class: "b", type: "button", texte: "Revendre (80 %)", onclick: () => { if (confirm("Quitter l’association ? Vous récupérez 80 % de la valeur de votre part.")) envoyer(m, { action: "assoc-quitter", bid: a.bid }); } }))))) : "",
      h("h4", { texte: "🏙️ Les entreprises de la ville" }),
      // (les miennes sont déjà au-dessus : on ne les répète pas ici ; le propriétaire est dit après un « par » pour ne pas se coller au nom)
      b.annuaire.some((a) => !a.a) ? h("ul", { class: "articles" }, ...b.annuaire.filter((a) => !a.a).map((a) => h("li", {}, h("span", { texte: `${F.ENTREPRISES[a.type].emoji} ${a.nom}` }), h("small", { texte: `par ${a.proprio} · niveau ${a.niveau}` })))) : h("p", { class: "note", texte: b.annuaire.length ? "Aucune autre entreprise en ville pour l’instant." : "Aucune entreprise pour l’instant : sois le premier !" }));
  };
  dessiner();
  envoyer(m, { action: "biz-liste" });
  vv.panneauBusiness = dessiner;
  const relance = setInterval(() => envoyer(m, { action: "biz-liste" }), 20000);
  m.ui.ouvrirPanneau("🏢 Mes entreprises", corps, { large: true, onFermer: () => { clearInterval(relance); if (vv.panneauBusiness === dessiner) vv.panneauBusiness = null; } });
}

// ---------------------------------------------------------------- Bourse (voir bourse.js : chandeliers, ordres, ecole)
export function ouvrirBourse(m) {
  import("./bourse.js").then((x) => x.ouvrirBourse(m));
}

// ---------------------------------------------------------------- Forbes
export function ouvrirClassement(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "forbes" });
  let onglet = "forbes";
  const dessiner = () => {
    const c = vv.classement;
    if (!c) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement du classement…" })); return; }
    const TITRES = { forbes: [`💎 Forbes ${NV()}`, "fortune"], entrepreneurs: ["🏢 Entrepreneurs", "valeurEntreprises"], traders: ["📈 Traders", "pnl"], couples: ["❤️ Couples", "fortune"] };
    const liste = c[onglet] || [];
    corps.replaceChildren(
      h("p", { class: "note", texte: `${c.joueurs} joueur(s) classés. Votre fortune : ${f(c.ma.total)} (argent ${f(c.ma.argent)} · entreprises ${f(c.ma.entreprises)} · bourse ${f(c.ma.bourse)} · véhicules ${f(c.ma.vehicules || 0)} · maisons ${f(c.ma.maisons || 0)}${c.ma.nbMaisons ? ` (${c.ma.nbMaisons}/3)` : ""}${c.ma.dette ? ` · dette −${f(c.ma.dette)}` : ""}).` }),
      h("div", { class: "rayons" }, ...Object.entries(TITRES).map(([id, [nom]]) => h("button", { class: `puce-rayon${onglet === id ? " actif" : ""}`, type: "button", texte: `${nom}${c.mien[id] ? ` · vous : n°${c.mien[id]}` : ""}`, onclick: () => { onglet = id; dessiner(); } }))),
      liste.length ? h("ol", { class: "podium" }, ...liste.map((x) => h("li", { class: x.id === c.moi || x.ids?.includes(c.moi) ? "moi" : "" },
        h("b", { class: "rang", texte: x.rang === 1 ? "🥇" : x.rang === 2 ? "🥈" : x.rang === 3 ? "🥉" : `${x.rang}` }),
        h("span", { class: "nom-rang", texte: onglet === "couples" ? `${x.noms[0]} ❤️ ${x.noms[1]}` : x.nom }),
        h("small", { texte: onglet === "couples" ? "fortune des deux" : onglet === "entrepreneurs" ? `${x.entreprises} entreprise(s) · ventes ${f(x.ventes)}` : onglet === "traders" ? "plus-values" : `${x.entreprises} entreprise(s)` }),
        h("b", { texte: f(onglet === "forbes" || onglet === "couples" ? x.fortune : onglet === "entrepreneurs" ? x.valeurEntreprises : x.pnl) }))))
        : h("p", { class: "note", texte: onglet === "couples" ? "Aucun couple pour l’instant : demandez un ami en couple (appli Mon couple)." : onglet === "forbes" ? "Personne dans le classement pour l’instant." : onglet === "entrepreneurs" ? "Aucun entrepreneur pour l’instant : lancez votre entreprise (appli Business) !" : "Aucun trader pour l’instant : tentez votre chance à la bourse !" }),
      h("p", { class: "rangee" }, h("button", { class: "b", type: "button", texte: "Actualiser", onclick: () => envoyer(m, { action: "classement" }) })));
  };
  dessiner();
  envoyer(m, { action: "classement" });
  vv.panneauClassement = dessiner;
  m.ui.ouvrirPanneau("🏆 Classements", corps, { large: true, onFermer: () => { if (vv.panneauClassement === dessiner) vv.panneauClassement = null; } });
}
