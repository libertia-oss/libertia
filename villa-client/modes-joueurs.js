// L15 : « Créer un mode » et « Modes des joueurs » (application du téléphone). On compose un mode à partir de briques DÉJÀ ÉCRITES
// (une piste de course, un stand de tir), avec des curseurs bornés, un titre et une description : jamais de code. Le serveur revalide TOUT
// (villa-serveur/ville-modes-joueurs.js) : ici on montre, on demande, on affiche ce que le serveur répond. Le jeu lui-même se déroule dans les
// écrans de course et de tir existants. Charge à la demande par tel-apps.js ; les messages arrivent par principal.js (t: "modes-joueurs").
import * as Vie from "../lib/jeux/vie.js";
import * as M from "../lib/jeux/modes-joueurs.js";
import { h } from "./interface.js";

const f = Vie.francs;
let m = null;                       // le moteur
let etat = { cat: null, modes: [], mes: [], partie: null, classement: null, moderation: null, apercu: null, retour: "" };
let onglet = "jouer";               // jouer | creer | mes | moderation
let etape = 0;                      // l'étape (0 à 3) du formulaire de création
let filtre = ""; let tri = "populaire";
let brouillon = null;
let redessiner = null;
const envoyer = (action, extra = {}) => m.reseau.envoyer({ t: "vie", action, ...extra });

const BROUILLON = () => ({ type: "course", lieu: "", tours: 1, essais: 1, joueursMin: 2, joueursMax: 4, mise: 1000, bareme: "60-30-10", commission: 0, fenetreMin: 5, attenteS: 60, titre: "", description: "" });

export function recevoir(moteur, msg) {
  m = moteur;
  switch (msg.type) {
    case "catalogue": etat.cat = msg; break;
    case "liste": etat.modes = msg.modes || []; etat.partie = msg.partie || null; break;
    case "mes": etat.mes = msg.modes || []; break;
    case "apercu": etat.apercu = msg; break;
    case "cree": etat.retour = "✅ Mode publié !"; onglet = "mes"; brouillon = null; etape = 0; envoyer("mj-mes"); break;
    case "partie": etat.partie = msg.partie || null; break;
    case "lancement": etat.partie = msg.partie; m.ui.toast("🎮 La partie commence !", "Rendez-vous sur place puis appuyez sur « Partir ».", 5000); break;
    case "annule": etat.partie = null; m.ui.toast("↩️ Mode annulé", msg.raison || "", 5000); break;
    case "fin": etat.partie = null; m.ui.banniere("🏆 Résultats du mode", (msg.classement || []).map((c) => `${c.rang}. ${c.nom}${c.gain ? ` (+${f(c.gain)})` : ""}`).join(" · ") || "Personne n’a terminé.", { dore: true, duree: 9000 }); break;
    case "classement": etat.classement = msg; break;
    case "note": etat.retour = `Merci ! Note moyenne : ${msg.note}/5 (${msg.notes}).`; envoyer("mj-liste", { filtre, tri }); break;
    case "signale": etat.retour = msg.masque ? "Signalé : le mode est masqué." : "Signalement envoyé. Merci."; envoyer("mj-liste", { filtre, tri }); break;
    case "supprime": case "retire": case "retabli": case "quitte": envoyer("mj-liste", { filtre, tri }); envoyer("mj-mes"); if (etat.cat?.admin) envoyer("mj-moderation"); break;
    case "moderation": etat.moderation = msg; break;
    default:
  }
  redessiner?.();
}

export function ouvrirModes(moteur) {
  m = moteur;
  const corps = h("div", { class: "modes-joueurs" });
  const dessiner = () => {
    try {
      corps.replaceChildren(...vue().flat().filter(Boolean));
    } catch (e) { console.error("modes-joueurs", e); corps.replaceChildren(h("p", { class: "note", texte: "Cette appli ne s’affiche pas pour l’instant." })); }
  };
  redessiner = dessiner;
  dessiner();
  m.ui.ouvrirPanneau("🕹️ Modes des joueurs", corps, { onFermer: () => { if (redessiner === dessiner) redessiner = null; } });
  envoyer("mj-catalogue");
  envoyer("mj-liste", { filtre, tri });
  envoyer("mj-mes");
}

function vue() {
  const cat = etat.cat;
  if (!cat) return [h("p", { class: "note", texte: "Un instant…" })];
  if (!cat.actif) return [h("p", { class: "note", texte: "Les modes des joueurs ouvrent bientôt : vous pourrez créer vos propres défis avec les épreuves de la ville." })];
  const onglets = [["jouer", "🎮 Jouer"], ["creer", "✍️ Créer un mode"], ["mes", "📁 Mes modes"], ...(cat.admin ? [["moderation", "🛡️ Modération"]] : [])];
  return [
    h("div", { class: "mj-onglets", role: "tablist" }, ...onglets.map(([id, nom]) => h("button", { class: `puce-rayon${onglet === id ? " actif" : ""}`, type: "button", role: "tab", "aria-selected": onglet === id ? "true" : "false", texte: nom,
      onclick: () => { onglet = id; etat.retour = ""; if (id === "moderation") envoyer("mj-moderation"); if (id === "jouer") envoyer("mj-liste", { filtre, tri }); if (id === "mes") envoyer("mj-mes"); redessiner?.(); } }))),
    etat.retour ? h("p", { class: "note mj-retour", role: "status", texte: etat.retour }) : null,
    partieEnCours(),
    onglet === "jouer" ? vueJouer() : onglet === "creer" ? vueCreer() : onglet === "mes" ? vueMes() : vueModeration(),
  ];
}

// ---------------------------------------------------------------- la partie en cours
function partieEnCours() {
  const p = etat.partie;
  if (!p) return null;
  const reste = p.etat === "attente" ? Math.max(0, Math.ceil((p.lancement - Date.now()) / 1000)) : Math.max(0, Math.ceil((p.fin - Date.now()) / 1000));
  return h("div", { class: "mj-partie" },
    h("h3", { texte: `${p.titre}` }),
    h("p", { class: "note", texte: p.etat === "attente" ? `En attente des joueurs (${p.joueurs.length}/${p.joueursMax}) · départ dans ${reste} s · cagnotte ${f(p.pot)}` : `Partie lancée · ${Math.floor(reste / 60)} min ${reste % 60} s · cagnotte ${f(p.pot)}` }),
    h("ul", { class: "mj-joueurs" }, ...p.joueurs.map((j) => h("li", { texte: `${j.nom} — ${j.score === null ? (j.enCours ? "en course…" : `${j.essais}/${p.essais} essai(s)`) : `score ${j.score}`}` }))),
    h("div", { class: "mj-boutons" },
      p.etat === "jeu" ? h("button", { class: "b b-plein", type: "button", texte: "▶️ Partir", onclick: () => { m.ui.fermerPanneau(); envoyer("mj-partir"); } }) : null,
      h("button", { class: "b", type: "button", texte: p.etat === "attente" ? "Quitter (mise rendue)" : "Abandonner", onclick: () => envoyer("mj-quitter") }),
      h("button", { class: "b", type: "button", texte: "↻", "aria-label": "Actualiser", onclick: () => envoyer("mj-partie") })));
}

// ---------------------------------------------------------------- jouer
function carte(x, { gerer = false } = {}) {
  const e = x.enCours;
  return h("div", { class: "mj-carte" },
    h("h3", { texte: `${x.emoji} ${x.titre}` }),
    h("p", { class: "note", texte: `par ${x.createur.nom}${x.createur.notes ? ` (réputation ${x.createur.reputation}/5)` : ""} · ${x.villeNom}` }),
    x.description ? h("p", { texte: x.description }) : null,
    h("p", { class: "note", texte: `${M.TYPES[x.type]?.nom || x.type} · ${x.lieu}${x.tours ? ` · ${x.tours} tour(s)` : ""} · ${x.essais} essai(s) · ${x.joueursMin} à ${x.joueursMax} joueurs · ${x.mise ? `mise ${f(x.mise)} · ${M.BAREMES[x.bareme]?.nom}` : "sans mise, pour le plaisir"}` }),
    h("p", { class: "note", texte: `${x.notes ? `★ ${x.note}/5 (${x.notes})` : "pas encore noté"} · ${x.parties} partie(s)${e ? ` · ${e.joueurs} joueur(s) en attente` : ""}${x.etat === "masque" ? " · MASQUÉ" : ""}` }),
    h("div", { class: "mj-boutons" },
      gerer ? null : h("button", { class: "b b-plein", type: "button", disabled: !x.ici || etat.partie ? true : undefined, texte: x.ici ? `Rejoindre${x.mise ? ` (${f(x.mise)})` : ""}` : `À ${x.villeNom}`, onclick: () => envoyer("mj-jouer", { id: x.id }) }),
      h("button", { class: "b", type: "button", texte: "🏆 Classement", onclick: () => envoyer("mj-classement", { id: x.id }) }),
      gerer || x.moi ? null : h("button", { class: "b", type: "button", disabled: !x.aJoue ? true : undefined, title: x.aJoue ? "" : "Terminez une partie pour noter", texte: "★ Noter", onclick: () => { const n = Number(prompt("Votre note de 1 à 5 ?")); if (Number.isInteger(n)) envoyer("mj-noter", { id: x.id, note: n }); } }),
      gerer || x.moi ? null : h("button", { class: "b", type: "button", texte: "🚩 Signaler", onclick: () => { const motif = prompt("Pourquoi ? (court)"); if (motif) envoyer("mj-signaler", { id: x.id, motif }); } }),
      (gerer && x.moi) || etat.cat.admin ? h("button", { class: "b", type: "button", texte: etat.cat.admin && !x.moi ? "🛑 Retirer" : "Supprimer", onclick: () => envoyer(etat.cat.admin && !x.moi ? "mj-retirer" : "mj-supprimer", { id: x.id }) }) : null));
}
function vueJouer() {
  const c = etat.classement;
  return [
    h("div", { class: "mj-filtres" },
      h("select", { "aria-label": "Type de mode", onchange: (e) => { filtre = e.target.value; envoyer("mj-liste", { filtre, tri }); } }, h("option", { value: "", texte: "Tous les types" }), ...Object.values(M.TYPES).map((t) => h("option", { value: t.id, texte: `${t.emoji} ${t.nom}`, selected: filtre === t.id ? true : undefined }))),
      h("select", { "aria-label": "Trier", onchange: (e) => { tri = e.target.value; envoyer("mj-liste", { filtre, tri }); } }, ...[["populaire", "Plus joués"], ["note", "Mieux notés"], ["recent", "Récents"]].map(([v, n]) => h("option", { value: v, texte: n, selected: tri === v ? true : undefined })))),
    c ? h("div", { class: "mj-classement" }, h("h3", { texte: `🏆 ${c.titre}` }), h("ol", {}, ...(c.classement.length ? c.classement.map((x) => h("li", { texte: `${x.nom} — ${x.score}` })) : [h("li", { texte: "Personne encore." })])), h("button", { class: "b", type: "button", texte: "Fermer", onclick: () => { etat.classement = null; redessiner?.(); } })) : null,
    ...(etat.modes.length ? etat.modes.map((x) => carte(x)) : [h("p", { class: "note", texte: "Aucun mode pour l’instant : créez le premier !" })]),
  ];
}

// ---------------------------------------------------------------- créer, en 4 étapes
const ETAPES = ["1. Type de jeu", "2. Réglages", "3. Titre et description", "4. Aperçu et publication"];
function champ(nom, controle, aide) { return h("label", { class: "mj-champ" }, h("span", { texte: nom }), controle, aide ? h("small", { class: "note", texte: aide }) : null); }
const nombre = (cle, min, max, pas = 1) => h("input", { type: "number", min: String(min), max: String(max), step: String(pas), inputmode: "numeric", value: String(brouillon[cle]), oninput: (e) => { brouillon[cle] = Number(e.target.value); } });

function vueCreer() {
  const cat = etat.cat;
  if (!brouillon) { brouillon = BROUILLON(); brouillon.lieu = cat.types.find((t) => t.id === brouillon.type)?.lieux[0]?.id || ""; }
  const type = cat.types.find((t) => t.id === brouillon.type);
  const lieu = type?.lieux.find((l) => l.id === brouillon.lieu);
  const L = cat.limites;
  let contenu;
  if (etape === 0) {
    contenu = [
      h("p", { class: "note", texte: "Un mode utilise une épreuve qui existe déjà dans la ville : vous choisissez les règles, pas le code." }),
      champ("Type de jeu", h("select", { onchange: (e) => { brouillon.type = e.target.value; brouillon.lieu = cat.types.find((t) => t.id === e.target.value).lieux[0].id; brouillon.tours = 1; redessiner?.(); } }, ...cat.types.map((t) => h("option", { value: t.id, texte: `${t.emoji} ${t.nom}`, selected: brouillon.type === t.id ? true : undefined }))), type?.aide),
      champ("Lieu", h("select", { onchange: (e) => { brouillon.lieu = e.target.value; brouillon.tours = Math.min(brouillon.tours, cat.types.find((t) => t.id === brouillon.type).lieux.find((l) => l.id === e.target.value).tours || 1); } }, ...type.lieux.map((l) => h("option", { value: l.id, texte: `${l.emoji} ${l.nom}`, selected: brouillon.lieu === l.id ? true : undefined }))), "Le mode se joue dans la ville de ce lieu."),
    ];
  } else if (etape === 1) {
    contenu = [
      lieu?.tours ? champ(`Nombre de tours (1 à ${lieu.tours})`, nombre("tours", 1, lieu.tours)) : null,
      champ(`Essais par joueur (${L.essais.min} à ${L.essais.max})`, nombre("essais", L.essais.min, L.essais.max), "La meilleure tentative compte."),
      champ(`Joueurs minimum (${L.joueurs.min} à ${L.joueurs.max})`, nombre("joueursMin", L.joueurs.min, L.joueurs.max)),
      champ(`Joueurs maximum (${L.joueurs.min} à ${L.joueurs.max})`, nombre("joueursMax", L.joueurs.min, L.joueurs.max)),
      champ(`Mise d’entrée (0, ou ${f(L.mise.min)} à ${f(L.mise.max)})`, nombre("mise", 0, L.mise.max, 100), "Les mises forment une cagnotte tenue par le serveur : aucun argent n’est créé. Avec une mise, au moins 2 joueurs."),
      champ("Répartition de la cagnotte", h("select", { onchange: (e) => { brouillon.bareme = e.target.value; } }, ...cat.baremes.map((b) => h("option", { value: b.id, texte: b.nom, selected: brouillon.bareme === b.id ? true : undefined }))), `Une taxe d’activité de ${Math.round(cat.taxe * 100)} % va à la ville.`),
      champ(`Votre commission (0 à ${cat.commissionMax} %)`, nombre("commission", 0, cat.commissionMax), "Prise sur la cagnotte, seulement s’il y a une mise."),
      champ(`Durée de jeu (${L.fenetreMin.min} à ${L.fenetreMin.max} min)`, nombre("fenetreMin", L.fenetreMin.min, L.fenetreMin.max)),
      champ(`Attente des joueurs (${L.attenteS.min} à ${L.attenteS.max} s)`, nombre("attenteS", L.attenteS.min, L.attenteS.max, 10)),
    ];
  } else if (etape === 2) {
    contenu = [
      champ(`Titre (${L.titre.min} à ${L.titre.max} signes)`, h("input", { type: "text", maxlength: String(L.titre.max), value: brouillon.titre, oninput: (e) => { brouillon.titre = e.target.value; } })),
      champ(`Description, la règle en mots (${L.description.max} signes)`, h("textarea", { rows: "4", maxlength: String(L.description.max), oninput: (e) => { brouillon.description = e.target.value; } }, brouillon.description), "Pas de lien, pas de numéro de téléphone, pas d’insulte, pas le nom d’un autre joueur."),
    ];
  } else {
    const a = etat.apercu;
    contenu = [
      a?.ok === false ? h("p", { class: "alerte", role: "alert", texte: a.erreur }) : null,
      a?.ok ? carte({ id: "apercu", emoji: lieu?.emoji || "🎮", titre: a.fiche.titre, description: a.fiche.description, type: a.fiche.type, lieu: lieu?.nom || "", villeNom: a.fiche.ville, tours: a.fiche.tours, essais: a.fiche.essais, joueursMin: a.fiche.joueursMin, joueursMax: a.fiche.joueursMax, mise: a.fiche.mise, bareme: a.fiche.bareme, createur: { nom: "vous", notes: 0 }, notes: 0, note: 0, parties: 0, ici: false, moi: true }, { gerer: true }) : h("p", { class: "note", texte: "Appuyez sur « Vérifier » pour voir l’aperçu : le serveur contrôle chaque champ." }),
      h("div", { class: "mj-boutons" },
        h("button", { class: "b", type: "button", texte: "Vérifier", onclick: () => envoyer("mj-verifier", { fiche: brouillon }) }),
        h("button", { class: "b b-plein", type: "button", disabled: a?.ok ? undefined : true, texte: "Publier", onclick: () => envoyer("mj-creer", { fiche: brouillon }) })),
    ];
  }
  return [
    h("p", { class: "note", texte: ETAPES[etape] }),
    ...contenu,
    h("div", { class: "mj-boutons" },
      etape > 0 ? h("button", { class: "b", type: "button", texte: "← Précédent", onclick: () => { etape -= 1; redessiner?.(); } }) : null,
      etape < 3 ? h("button", { class: "b b-plein", type: "button", texte: "Suivant →", onclick: () => { etape += 1; if (etape === 3) { etat.apercu = null; envoyer("mj-verifier", { fiche: brouillon }); } redessiner?.(); } }) : null),
  ];
}

function vueMes() {
  return etat.mes.length ? etat.mes.map((x) => carte(x, { gerer: true })) : [h("p", { class: "note", texte: "Vous n’avez pas encore créé de mode." })];
}

function vueModeration() {
  const d = etat.moderation;
  if (!d) return [h("p", { class: "note", texte: "Un instant…" })];
  return [
    h("p", { class: "note", texte: `${d.modes.length} mode(s) signalé(s) ou masqué(s).` }),
    ...d.modes.map((x) => h("div", { class: "mj-carte" }, carte(x), h("p", { class: "note", texte: `Motifs : ${x.motifs.join(" · ") || "—"} · compte n°${x.createurId}` }),
      h("div", { class: "mj-boutons" },
        h("button", { class: "b", type: "button", texte: "Rétablir", onclick: () => { envoyer("mj-retablir", { id: x.id }); envoyer("mj-moderation"); } }),
        h("button", { class: "b", type: "button", texte: "Interdire de créer", onclick: () => envoyer("mj-interdire", { membre: x.createurId, raison: "Mode signalé" }) })))),
  ];
}
