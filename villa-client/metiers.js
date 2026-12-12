// Les emplois de la ville, les competences gagnees a la villa (ateliers finis) et l'IA qu'on cree : deux applis du telephone,
// chacune avec son petit tutoriel (montre une fois, on peut le rouvrir avec « ? »). Les comptes sont tenus par le serveur
// (villa-serveur/ville-metiers.js) : ici, on demande et on montre.
import { metiersDe, ORDRE } from "../lib/jeux/villes.js";
import { villeActive } from "./ville-active.js";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as C from "../lib/jeux/competences.js";
import { h } from "./interface.js";
import { dansLieu } from "./postes-monde.js";
const METIERS_V = metiersDe(villeActive());
// l'emploi qu'on garde en changeant de ville peut etre propre a une AUTRE ville (deneigeur, sauveteur...) : on le retrouve quand meme
// (sinon l'appli plantait et on ne pouvait plus le quitter)
const metierDe = (id) => METIERS_V[id] || ORDRE.map((v) => metiersDe(v)[id]).find(Boolean) || { nom: "Poste d’une autre ville", emoji: "💼", salaire: 0, lieu: "ailleurs", ou: "dans la ville où vous l’avez pris" };      // les metiers de la ville choisie (memes salaires, autres noms et lieux)

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });

// un petit tutoriel : une carte repliable en haut de l'appli, ouverte la premiere fois seulement
export function tuto(id, titre, lignes) {
  let vu = false;
  try { vu = localStorage.getItem(`villa-tuto-${id}`) === "1"; } catch { /* stockage indisponible */ }
  const d = h("details", { class: "tuto-tel", open: vu ? undefined : true },
    h("summary", { texte: `💡 ${titre}` }),
    h("ol", {}, ...lignes.map((l) => h("li", { texte: l }))));
  d.addEventListener("toggle", () => { try { localStorage.setItem(`villa-tuto-${id}`, "1"); } catch { /* ignore */ } });
  return d;
}

const cadence = (pause) => (pause >= 3600000 ? `1 service toutes les ${Math.round(pause / 3600000)} h` : `1 service toutes les ${Math.max(1, Math.round(pause / 60000))} min`);
const duree = (ms) => (ms >= 3600000 ? `${Math.floor(ms / 3600000)} h ${String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0")} min` : ms >= 60000 ? `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s` : `${Math.max(1, Math.round(ms / 1000))} s`);

// ---------------------------------------------------------------- Emplois
export function ouvrirEmplois(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "emplois" });
  const dessiner = () => {
    const vie = vv.vie || {};
    const me = vv.metiers;
    if (!me) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    const poste = me.police ? { nom: "Policier·ère", emoji: "👮" } : me.emploi ? metierDe(me.emploi.id) : null;
    const aide = tuto("emplois", "Comment ça marche ?", [
      "Les métiers de quartier (caissier, serveur…) se prennent SUR PLACE : va au lieu, ouvre cette appli, « Postuler ». Ils rapportent peu (environ 30 000 à 48 000 F par heure) mais n’ont pas besoin de diplôme.",
      "Les métiers du numérique rapportent gros : ils demandent d’avoir FINI un atelier à la villa (tous les défis de l’atelier). Va à la villa, ouvre l’atelier, résous les défis.",
      "Un seul emploi à la fois. « Travailler » donne un salaire (une pause entre deux services, et il faut avoir de l’énergie et ne pas avoir faim). Plus tu travailles, plus tu montes en grade (jusqu’à +75 % de salaire). Un plafond de revenus par jour et un impôt progressif s’appliquent. Cybersécurité ou IA et automatisation permettent aussi de pirater la banque.",
    ]);
    const monPoste = h("section", { class: "carte-emploi" },
      h("b", { texte: poste ? `${poste.emoji} Mon poste : ${poste.nom}` : "💼 Je n’ai pas d’emploi" }),
      me.police ? h("small", { texte: "Menottes, arme, voiture de police : voir l’appli Police. Pour changer d’emploi, démissionne." })
        : me.emploi ? h("small", { texte: metierDe(me.emploi.id).lieu ? `À faire sur place : ${metierDe(me.emploi.id).ou} · salaire ${f(me.paye || metierDe(me.emploi.id).salaire)} par service` : `Depuis ton téléphone, de partout · salaire ${f(me.paye || METIERS_V[me.emploi.id].salaire)} par service` })
          : h("small", { texte: me.attente > 0 ? `⏳ Tu as quitté un poste : tu pourras en prendre un autre dans ${duree(me.attente)}.` : "Choisis un poste dans la liste ci-dessous." }),
      me.emploi && me.grade ? h("small", { texte: `🎖️ ${me.grade.nom} · ${me.grade.services} service(s)${me.grade.suivant ? ` (prochain grade à ${me.grade.suivant}, salaire plus haut)` : " (grade maximum)"}${me.prochain > 0 ? ` · prochain service dans ${duree(me.prochain)}` : ""}` }) : "",
      me.plafond ? h("small", { texte: `Revenus d’activité du jour : ${f(me.plafond.gagne)} sur ${f(me.plafond.max)} (impôt déjà payé : ${f(me.plafond.impot)})` }) : "",
      me.emploi ? h("div", { class: "rangee" },
        // (M3) un poste sur place se travaille SUR PLACE : loin du poste, le bouton mene au poste ; au poste, il lance le service (le serveur decide de tout)
        (() => {
          const P = metierDe(me.emploi.id);
          const surPlace = P.lieu && V.lieu(P.lieu) && !dansLieu(vv, P.lieu);
          if (!surPlace) return h("button", { class: "b b-plein", type: "button", texte: "🛠️ Travailler", onclick: () => { envoyer(m, { action: "metier-travailler" }); if (P.lieu) { m.joueur.geste?.("check", m.t, 1.8); m.ui.fermerPanneau(); } } });
          const L = V.lieu(P.lieu);
          return h("button", { class: "b b-plein", type: "button", texte: `🗺️ Aller au poste (${P.ou})`, onclick: () => { m.ui.fermerPanneau(); vv.poserRepere(L.entree.x, L.entree.z, L.nom, L.id); vv.ouvrirCarte(); } });
        })(),
        h("button", { class: "b", type: "button", texte: "Quitter ce poste", onclick: () => envoyer(m, { action: "metier-quitter" }) })) : "",
      me.police ? h("button", { class: "b", type: "button", texte: "Démissionner de la police", onclick: () => { envoyer(m, { action: "police-demissionner" }); setTimeout(() => envoyer(m, { action: "metier-liste" }), 600); } }) : "");
    const comp = h("section", {},
      h("h4", { texte: "🎓 Mes compétences (ateliers de la villa)" }),
      h("div", { class: "grille-competences" }, ...Object.entries(C.COMPETENCES).map(([slug, d]) => {
        const c = me.competences[slug] || {};
        return h("div", { class: `competence${c.acquise ? " acquise" : ""}`, style: { "--c": d.couleur } },
          h("b", { texte: `${d.emoji} ${d.nom}` }),
          h("small", { texte: c.acquise ? "✅ Compétence acquise" : c.total ? `Défis résolus : ${c.fait}/${c.total}` : "Atelier à finir à la villa" }),
          h("small", { class: "pouvoir", texte: d.pouvoir }));
      })));
    const offre = ([id, M]) => {
      const dispo = M.competence ? Boolean(me.competences[M.competence]?.acquise) : true;
      const lieu = M.lieu && V.lieu(M.lieu);
      return h("li", { class: dispo ? "" : "verrou" },
        h("span", { texte: `${M.emoji} ${M.nom}` }),
        h("small", { texte: `${M.lieu ? `Sur place : ${M.ou}` : dispo ? "Depuis ton téléphone" : `Il faut l’atelier « ${C.COMPETENCES[M.competence].nom} »`}${me.postes?.[id]?.length ? ` · 👤 En poste : ${me.postes[id].join(", ")}` : M.lieu ? " · Poste à pourvoir" : ""}` }),
        h("b", { texte: `${f(M.salaire)} / service · ${cadence(M.pause)} · ≈ ${f(Math.round(M.salaire * 3600000 / M.pause))} / h` }),
        h("div", { class: "rangee" },
          lieu ? h("button", { class: "b", type: "button", texte: "🗺️", title: "Voir sur la carte", onclick: () => { m.ui.fermerPanneau(); vv.poserRepere(lieu.entree.x, lieu.entree.z, lieu.nom, lieu.id); vv.ouvrirCarte(); } }) : "",
          h("button", { class: "b b-plein", type: "button", texte: "Postuler", disabled: !dispo || me.emploi || me.police || me.attente > 0 ? true : undefined, onclick: () => envoyer(m, { action: "metier-postuler", id }) })));
    };
    const com = V.lieu("commissariat");
    const police = h("li", {},
      h("span", { texte: "👮 Policier·ère" }),
      h("small", { texte: `Au commissariat · niveau ${V.BRAQUAGE.niveauPolice} minimum (vous : ${vie.niveau || 1}) · arme, menottes, voiture de police` }),
      h("b", { texte: "Primes d’arrestation" }),
      h("div", { class: "rangee" },
        h("button", { class: "b", type: "button", texte: "🗺️", title: "Voir sur la carte", onclick: () => { m.ui.fermerPanneau(); vv.poserRepere(com.entree.x, com.entree.z, com.nom, com.id); vv.ouvrirCarte(); } }),
        h("span", { class: "note", texte: "Postuler sur place" })));
    corps.replaceChildren(aide, monPoste, comp,
      h("h4", { texte: "📋 Offres d’emploi" }),
      h("ul", { class: "articles offres" }, police, ...Object.entries(METIERS_V).map(offre)));
  };
  dessiner();
  envoyer(m, { action: "metier-liste" });
  vv.panneauMetiers = dessiner;
  m.ui.ouvrirPanneau("💼 Emplois et compétences", corps, { large: true, onFermer: () => { if (vv.panneauMetiers === dessiner) vv.panneauMetiers = null; } });
}

// ---------------------------------------------------------------- Mon IA
export function ouvrirIA(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "mon-ia" });
  let minuterie = 0;
  const dessiner = () => {
    const vie = vv.vie || {};
    const me = vv.metiers;
    clearTimeout(minuterie);
    if (!me) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    const aide = tuto("ia", "Comment ça marche ?", [
      "Pour créer ton IA, il faut avoir fini l’atelier « IA et automatisation » (ou « Machine Learning ») à la villa.",
      "Envoie-la en mission (elle travaille pour toi pendant que tu joues), puis récupère son gain. Plus son niveau monte, plus elle rapporte.",
      "Elle augmente aussi le butin quand tu pirates la banque, et le salaire des métiers du numérique.",
    ]);
    const peut = Boolean(me.competences["ia-automatisation"]?.acquise || me.competences["machine-learning"]?.acquise);
    let contenu;
    if (!me.ia) {
      const nom = h("input", { type: "text", maxlength: "16", value: "Ciri", "aria-label": "Nom de l’IA" });
      contenu = peut ? h("section", { class: "carte-emploi" },
        h("b", { texte: "🤖 Crée ton IA" }),
        h("label", {}, "Son nom ", nom),
        h("button", { class: "b b-plein", type: "button", texte: `Créer pour ${f(C.IA.prix)}`, disabled: !vie.admin && (vie.argent || 0) < C.IA.prix ? true : undefined, onclick: () => envoyer(m, { action: "ia-creer", nom: nom.value }) }))
        : h("p", { class: "note", texte: "🔒 Finis l’atelier « IA et automatisation » (ou « Machine Learning ») à la villa pour pouvoir créer ton IA." });
    } else {
      const ia = me.ia;
      const mission = ia.mission;
      const enCours = mission && !mission.pret;
      if (enCours) minuterie = setTimeout(() => envoyer(m, { action: "metier-liste" }), Math.min(5000, Math.max(800, mission.reste + 200)));
      contenu = h("section", { class: "carte-emploi" },
        h("b", { texte: `🤖 ${ia.nom} · niveau ${ia.niveau}` }),
        mission ? h("small", { texte: mission.pret ? `${C.IA.missions[mission.id].emoji} Mission terminée !` : `${C.IA.missions[mission.id].emoji} En mission : encore ${duree(mission.reste)}` }) : h("small", { texte: "Disponible : choisis une mission." }),
        mission?.pret ? h("button", { class: "b b-plein", type: "button", texte: "💰 Récupérer le gain", onclick: () => envoyer(m, { action: "ia-recolter" }) }) : "",
        !mission ? h("div", { class: "rangee" }, ...Object.entries(C.IA.missions).map(([id, mi]) => h("button", { class: "b b-plein", type: "button", texte: `${mi.emoji} ${mi.nom} (${duree(mi.duree)} · ~${f(Math.round((mi.gain[0] + mi.gain[1]) / 2))})`, onclick: () => envoyer(m, { action: "ia-mission", mission: id }) }))) : "",
        ia.niveau < C.IA.niveauMax ? h("button", { class: "b", type: "button", texte: `⬆️ Améliorer (${f(ia.prixAmelioration)})`, onclick: () => envoyer(m, { action: "ia-ameliorer" }) }) : h("small", { texte: "Niveau maximum" }));
    }
    corps.replaceChildren(aide, contenu);
  };
  dessiner();
  envoyer(m, { action: "metier-liste" });
  vv.panneauMetiers = dessiner;
  m.ui.ouvrirPanneau("🤖 Mon IA", corps, { onFermer: () => { clearTimeout(minuterie); if (vv.panneauMetiers === dessiner) vv.panneauMetiers = null; } });
}
