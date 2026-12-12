// Le panneau " Carriere et revenus " (bouton 💼 du jeu, hors telephone) : mes postes (horaires, objectifs, avertissements), les contrats,
// le coursier, l'agence de location et le concours. Le serveur decide de tout (villa-serveur/ville-revenus.js, ville-economie.js).
import * as Vie from "../lib/jeux/vie.js";
import * as REV from "../lib/jeux/revenus.js";
import { h } from "./interface.js";

const f = Vie.francs;
const duree = (ms) => (ms >= 3600000 ? `${Math.floor(ms / 3600000)} h ${String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0")}` : ms >= 60000 ? `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s` : `${Math.max(0, Math.round(ms / 1000))} s`);

export function ouvrirRevenus(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "revenus" });
  const envoyer = (msg) => m.reseau.envoyer({ t: "vie", ...msg });
  let onglet = "postes";
  const dessiner = () => {
    const R = vv.revenus;
    const E = vv.eco;
    const vie = vv.vie || {};
    const onglets = h("div", { class: "rayons" }, ...[["postes", "💼 Mes postes"], ["contrats", "📋 Contrats"], ["coursier", "📦 Coursier"], ["agence", "🏘️ Location"], ["concours", "🏆 Concours"]].map(([id, nom]) => h("button", { class: `puce-rayon${onglet === id ? " actif" : ""}`, type: "button", texte: nom, onclick: () => { onglet = id; dessiner(); } })));
    const tete = h("p", { class: "note", texte: `Argent : ${f(vie.argent || 0)}` });
    let contenu;
    if (onglet === "postes") {
      const postes = E?.postes || [];
      contenu = [
        h("p", { class: "note", texte: "Tu peux cumuler autant de postes que tu veux, mais chacun a ses horaires et un objectif par jour. Un jour manqué = avertissement ; le 3e jour manqué = licenciement (poste fermé 24 h, ancienneté divisée par deux). Postule et travaille sur place (téléphone, appli Emplois)." }),
        E?.reprise > 0 ? h("p", { class: "note", texte: `🏚️ Faillite récente : pas de nouvelle entreprise pendant encore ${duree(E.reprise)}.` }) : "",
        postes.length ? h("ul", { class: "articles" }, ...postes.map((p) => h("li", {},
          h("span", { texte: `${p.emoji} ${p.nom}${p.lieu ? ` · ${p.lieu}` : " · de partout"}` }),
          h("small", { texte: `Horaires ${p.texteHoraire} ${p.ouvert ? "(ouvert)" : "(fermé en ce moment)"} · objectif ${p.faits}/${p.objectif} aujourd’hui · salaire ${f(p.salaire)}${p.prochain > 0 ? ` · prochain service dans ${duree(p.prochain)}` : ""}` }),
          h("b", { class: p.avert ? "baisse" : "", texte: p.avert === 0 ? "✅ en règle" : p.avert === 1 ? "⚠️ avertissement" : "⛔ dernier avertissement" }),
          h("div", { class: "rangee" },
            h("button", { class: "b b-plein", type: "button", texte: "Travailler", onclick: () => { envoyer({ action: "metier-travailler", id: p.id }); setTimeout(() => envoyer({ action: "eco-etat" }), 400); } }),
            h("button", { class: "b", type: "button", texte: "Quitter", onclick: () => { if (confirm("Quitter ce poste ?")) { envoyer({ action: "metier-quitter", id: p.id }); setTimeout(() => envoyer({ action: "eco-etat" }), 400); } } }))))) : h("p", { class: "note", texte: "Aucun poste pour l’instant." }),
      ];
    } else if (!R) {
      contenu = [h("p", { class: "note", texte: "Chargement…" })];
    } else if (onglet === "contrats") {
      const co = R.contrats;
      contenu = [
        h("p", { class: "note", texte: `Un contrat à la fois, ${co.max} par jour au plus (aujourd’hui : ${co.aujourdhui}). Plus c’est risqué, plus ça paie en moyenne ; un échec ne paie rien et coûte une pénalité. Les gains comptent dans ton plafond de revenus du jour.` }),
        co.actif ? h("section", { class: "carte-emploi" }, h("b", { texte: `En cours : ${co.offres.find((o) => o.id === co.actif.id)?.nom || co.actif.id}` }), h("small", { texte: co.actif.pret ? "Terminé : à rendre !" : `Reste ${duree(co.actif.reste)}` }),
          h("div", { class: "rangee" }, h("button", { class: "b b-plein", type: "button", disabled: co.actif.pret ? undefined : true, texte: "Rendre le contrat", onclick: () => envoyer({ action: "rev-contrat-rendre" }) }), h("button", { class: "b", type: "button", texte: "Abandonner", onclick: () => envoyer({ action: "rev-contrat-abandon" }) }))) : "",
        h("ul", { class: "articles" }, ...co.offres.map((o) => h("li", {}, h("span", { texte: `${o.emoji} ${o.nom}` }), h("small", { texte: `${o.duree} min · ${f(o.paie)} · échec ${Math.round(o.chanceEchec * 100)} %${o.amende ? ` (pénalité ${f(o.amende)})` : ""} · fatigue ${o.energie}` }),
          h("button", { class: "b b-plein", type: "button", disabled: co.actif ? true : undefined, texte: "Accepter", onclick: () => envoyer({ action: "rev-contrat-prendre", id: o.id }) })))),
      ];
    } else if (onglet === "coursier") {
      const c = R.coursier;
      contenu = [
        h("p", { class: "note", texte: "Va chercher un colis sur place, livre-le à l’autre bout de la ville dans le délai (à pied ; en voiture c’est plus facile). En retard : moitié de la paie ; beaucoup trop tard : le client refuse. Une livraison toutes les 4 minutes au plus." }),
        c.actif ? h("section", { class: "carte-emploi" }, h("b", { texte: `📦 Colis : ${c.actif.deNom} → ${c.actif.versNom}` }), h("small", { texte: `${c.actif.reste > 0 ? `Reste ${duree(c.actif.reste)}` : "En retard !"} · ${f(c.actif.paie)}` }),
          h("div", { class: "rangee" }, h("button", { class: "b b-plein", type: "button", texte: "Livrer ici", onclick: () => envoyer({ action: "rev-coursier-livrer" }) }), h("button", { class: "b", type: "button", texte: "Abandonner", onclick: () => envoyer({ action: "rev-coursier-abandon" }) }))) : "",
        c.prochainDans > 0 ? h("p", { class: "note", texte: `Prochaine livraison possible dans ${duree(c.prochainDans)}.` }) : "",
        h("ul", { class: "articles" }, ...c.offres.map((o) => h("li", {}, h("span", { texte: `${o.deNom} → ${o.versNom}` }), h("small", { texte: `${o.distance} m · délai ${duree(o.delai)} · ${f(o.paie)}` }),
          h("button", { class: "b b-plein", type: "button", disabled: c.actif ? true : undefined, texte: "Prendre le colis", onclick: () => envoyer({ action: "rev-coursier-prendre", offre: o.id }) })))),
      ];
    } else if (onglet === "agence") {
      const a = R.agence;
      contenu = [
        h("p", { class: "note", texte: `L’agence loue pour toi : maisons secondaires et véhicules. Loyer ≈ ${REV.AGENCE.tauxVehicule * 100} % (véhicule) ou ${REV.AGENCE.tauxMaison * 100} % (maison) du prix par jour quand c’est loué, commission ${Math.round(a.regles.commission * 100)} %, au plus ${f(a.regles.plafondObjetJour)} par objet et ${f(a.regles.plafondJour)} par jour. Risque : avarie (${Math.round(a.regles.chanceAvarie * 100)} % des jours, ${Math.round(a.regles.coutAvarie * 100)} % du prix du véhicule). Un véhicule loué n’est plus dans ton garage.` }),
        h("h4", { texte: "À l’agence" }),
        a.items.length ? h("ul", { class: "articles" }, ...a.items.map((e) => h("li", {}, h("span", { texte: `${e.emoji} ${e.nom}` }), h("small", { texte: `valeur ${f(e.prix)} · ≈ ${f(e.parJour)} par jour` }), h("button", { class: "b", type: "button", texte: "Retirer", onclick: () => envoyer({ action: "rev-agence-retirer", kind: e.kind, ref: e.ref }) })))) : h("p", { class: "note", texte: "Rien en location." }),
        h("h4", { texte: "Je peux louer" }),
        a.possibles.length ? h("ul", { class: "articles" }, ...a.possibles.map((e) => h("li", {}, h("span", { texte: `${e.emoji} ${e.nom}` }), h("small", { texte: `valeur ${f(e.prix)}` }), h("button", { class: "b b-plein", type: "button", texte: "Mettre en location", onclick: () => envoyer({ action: "rev-agence-mettre", kind: e.kind, ref: e.ref }) })))) : h("p", { class: "note", texte: "Rien à louer pour l’instant (la maison où tu vis et la voiture offerte ne se louent pas)." }),
      ];
    } else {
      const c = R.concours;
      const ouvert = !c.resolu && R.now < c.inscriptionJusqua;
      const q = c.moi?.question;
      contenu = [
        h("p", { class: "note", texte: `Grand quiz (${c.matiere}) toutes les 2 h : mise ${f(c.mise)}, ${c.questions} questions ; les 3 meilleurs (score puis rapidité) se partagent 90 % de la cagnotte (50/30/20). Moins de ${c.minimum} participants : tout le monde est remboursé. Résultat ${new Date(c.resultatA).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.` }),
        h("p", { class: "note", texte: `${c.participants} inscrit(s) · cagnotte ${f(c.cagnotte)} · ${ouvert ? `inscriptions jusqu’à ${new Date(c.inscriptionJusqua).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : c.resolu ? "terminé" : "inscriptions closes"}` }),
        !c.moi && ouvert ? h("button", { class: "b b-plein", type: "button", texte: `S’inscrire (${f(c.mise)})`, onclick: () => envoyer({ action: "rev-concours-inscrire" }) }) : "",
        c.moi && q ? h("section", { class: "carte-emploi" }, h("b", { texte: `Question ${c.moi.i + 1}/${c.questions}` }), h("p", { texte: q.q }), h("div", { class: "rangee" }, ...q.choix.map((x) => h("button", { class: "b", type: "button", texte: x, onclick: () => envoyer({ action: "rev-concours-repondre", choix: x }) })))) : "",
        c.moi?.fini ? h("p", { class: "note", texte: `Terminé : ${c.moi.score}/${c.questions}. Résultat à l’heure dite.` }) : "",
        c.resultat?.length ? h("div", {}, h("h4", { texte: "Dernier classement" }), h("ol", { class: "podium" }, ...c.resultat.slice(0, 8).map((x) => h("li", {}, h("b", { class: "rang", texte: String(x.rang) }), h("span", { class: "nom-rang", texte: x.nom }), h("small", { texte: `${x.score}/${c.questions}` }), h("b", { texte: x.gain ? `+${f(x.gain)}` : "" }))))) : "",
      ];
    }
    corps.replaceChildren(tete, onglets, ...contenu);
  };
  dessiner();
  envoyer({ action: "rev-liste" });
  envoyer({ action: "eco-etat" });
  vv.panneauRevenus = dessiner;
  const tic = setInterval(() => { envoyer({ action: "rev-liste" }); envoyer({ action: "eco-etat" }); }, 8000);
  m.ui.ouvrirPanneau("💼 Carrière et revenus", corps, { large: true, onFermer: () => { clearInterval(tic); if (vv.panneauRevenus === dessiner) vv.panneauRevenus = null; } });
}
