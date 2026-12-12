// L'appli Banque du telephone : le solde, le compte, les derniers virements, envoyer de l'argent (Ways), vendre ses biens
// (vehicules, maisons) et le pret bancaire. L'argent du jeu est fictif.
import { h } from "./interface.js";
import * as Vie from "../lib/jeux/vie.js";
import { nomVilleActive as NV } from "./ville-active.js";
import { dateCourte } from "./releve.js";

const f = Vie.francs;

export function appBanque(os, corps) {
  const m = os.m;
  const dessiner = () => {
    const v = m.vieVille?.vie;
    const sommes = [];
    const dt = v?.dette;
    // la carte
    sommes.push(h("div", { class: "bq-carte" },
      h("small", { texte: "Solde disponible" }),
      h("b", { class: "bq-solde", texte: f(v?.argent || 0) }),
      h("small", { class: "bq-iban", texte: v?.compte || "" }),
      dt?.total > 0 ? h("small", { class: "bq-dette", texte: `Dette : ${f(dt.total)}` }) : null));
    sommes.push(h("div", { class: "rangee bq-actions" },
      h("button", { class: "b b-plein", type: "button", texte: "💸 Envoyer de l’argent", onclick: () => os.ouvrirApp("ways") }),
      h("button", { class: "b", type: "button", texte: "💳 Recharger", onclick: () => os.ouvrirApp("achats") })));
    sommes.push(h("p", { class: "note", texte: `Bonus du jour : ${f(Vie.GAINS.connexion[Math.min((v?.serie?.n || 1), 7) - 1])} (série de ${v?.serie?.n || 1} jour(s)). L’argent du jeu est fictif.` }));
    // les derniers mouvements
    const vir = v?.virements || [];
    sommes.push(h("h3", { texte: "Derniers virements" }),
      vir.length ? h("ul", { class: "articles" }, ...vir.slice(0, 6).map((x) => h("li", {}, h("span", { texte: `${x.sens === "entrant" ? "⬇️ de" : "⬆️ à"} ${x.avec}${x.note ? ` · ${x.note}` : ""}` }), h("b", { class: x.sens === "entrant" ? "gain" : "perte", texte: `${x.sens === "entrant" ? "+" : "−"}${f(x.montant)}` })))) : h("p", { class: "note", texte: "Aucun virement pour l’instant." }));
    // le releve : une ligne datee par mouvement (gain, achat, charge...), du plus recent au plus ancien
    const lignes = m.vieVille?.releveBanque?.().lire() || [];
    sommes.push(h("h3", { texte: "Relevé des mouvements" }),
      lignes.length ? h("ul", { class: "articles releve" }, ...lignes.slice(0, 30).map((x) => h("li", { class: x.vague ? "vague" : "" },
        h("small", { class: "releve-date", texte: dateCourte(x.t) }),
        h("span", { texte: x.motif }),
        h("b", { class: x.montant >= 0 ? "gain" : "perte", texte: `${x.montant >= 0 ? "+" : "−"}${f(Math.abs(x.montant))}` }))))
        : h("p", { class: "note", texte: "Aucun mouvement vu pour l’instant. Chaque gain, achat ou prélèvement s’ajoutera ici avec sa date (relevé gardé sur cet appareil)." }));
    // vendre ses biens
    const aVendre = (v?.vehicules || []).filter((k) => { const d = Vie.VEHICULES[k]; return d && !d.cache && d.prix > 0 && k !== Vie.VEHICULE_OFFERT && !v?.admin && !v?.volees?.[k]; });
    sommes.push(h("h3", { texte: "💸 Vendre mes biens" }),
      h("p", { class: "note", texte: "Véhicules : 60 % du prix, ici. Maisons : 60 % de leur valeur. Entreprises : appli Business › Fermer (50 %). Actions : appli Bourse › Vendre. Téléphones : reprise à Electro Plus." }),
      ...(aVendre.length ? aVendre.map((k) => { const d = Vie.VEHICULES[k]; const val = Math.floor(d.prix * 0.6); return h("div", { class: "ami" }, h("span", { texte: `${d.emoji} ${d.nom}` }), h("button", { class: "b", type: "button", texte: `Vendre · ${f(val)}`, onclick: () => { if (confirm(`Vendre ${d.nom} pour ${f(val)} ?`)) m.reseau.envoyer({ t: "vie", action: "vendre-vehicule", type: k }); } })); }) : [h("p", { class: "note", texte: "Aucun véhicule à vendre." })]));
    const maisons = v?.maisons || [];
    sommes.push(h("h3", { texte: `🏠 Mon immobilier (${maisons.length}/3${maisons.length ? ` · valeur ${f(maisons.reduce((a, x) => a + x.valeur, 0))}` : ""})` }),
      ...(maisons.length ? maisons.map((x) => h("div", { class: "ami" }, h("span", { texte: `${x.principale ? "⭐ " : ""}${x.quartier || "Parcelle"} · ${x.pid} · ${f(x.valeur)}` }),
        h("button", { class: "b", type: "button", texte: `Revendre · ${f(x.prixVille)}`, onclick: () => { if (confirm(`Revendre cette maison à la ville pour ${f(x.prixVille)} ? Elle sera démontée (les blocs vont dans votre stock).`)) m.reseau.envoyer({ t: "vie", action: "immo-revendre", pid: x.pid }); } })))
        : [h("p", { class: "note", texte: `Aucune maison. Réclamez une parcelle à ${NV()} ou achetez-en une (appli Immobilier).` })]));
    // le pret
    if (dt) {
      const champ = h("input", { type: "number", min: "0", placeholder: `Montant en ${Vie.symboleMonnaie()}`, class: "champ", "aria-label": "Montant du prêt" });
      const envoyerPret = (action) => { const montant = Vie.versFcfa(Number(champ.value)); if (montant > 0) { m.reseau.envoyer({ t: "vie", action, montant }); champ.value = ""; } };
      sommes.push(h("h3", { texte: "💳 Prêt bancaire" }),
        h("p", { texte: dt.total > 0 ? `Vous devez ${f(dt.total)} (capital ${f(dt.capital)} + intérêts ${f(dt.interets)}).` : "Vous ne devez rien." }),
        h("p", { class: "note", texte: `Intérêts : ${Math.round(dt.taux * 100)} % du capital par jour. La banque prélève ${Math.round(dt.prelevement * 100)} % de chacun de vos gains tant que vous devez. ${dt.niveauMin && (v?.niveau || 1) < dt.niveauMin ? `Les prêts s’ouvrent au niveau ${dt.niveauMin} (et on ne vire plus d’argent tant qu’on doit à la banque).` : `Emprunt possible : ${f(dt.plafond)}.`} Délai : 14 jours, passé ce délai la banque saisit votre argent puis vos véhicules les plus chers (rachetés à 60 %).${dt.echeance && dt.total > 0 ? ` Échéance : ${new Date(dt.echeance).toLocaleDateString("fr-FR")}.` : ""}` }),
        champ,
        h("div", { class: "rangee" },
          h("button", { class: "b", type: "button", texte: "Emprunter", onclick: () => envoyerPret("pret-emprunter") }),
          h("button", { class: "b", type: "button", texte: "Rembourser", onclick: () => envoyerPret("pret-rembourser") })));
    }
    // on garde le champ du pret et le defilement pendant les redessins
    const haut = corps.parentElement?.scrollTop || 0;
    const ancien = corps.querySelector("input")?.value;
    corps.replaceChildren(...sommes);
    if (ancien) { const n = corps.querySelector("input"); if (n) n.value = ancien; }
    if (corps.parentElement) corps.parentElement.scrollTop = haut;
  };
  os.surVie = dessiner;
  dessiner();
  return () => { if (os.surVie === dessiner) os.surVie = null; };
}
