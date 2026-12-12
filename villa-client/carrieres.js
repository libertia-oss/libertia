// Les modes carriere (appli « Carrières » du telephone) : on incarne une profession sur la duree, comme dans un jeu de
// carriere. Policier, garde du corps des physiciens prix Nobel, professeur, star du football, star du basket.
// Entrer dans un mode = une partie SOLO personnalisee : une transition (ecran titre), les autres joueurs sont masques le
// temps du mode, des missions jouees en ville avec des personnages du jeu (voleur, client a proteger, eleves...). On en
// sort par une autre transition, et on retrouve sa vie en ligne (avec les primes gagnees).
// Les regles et les missions sont dans lib/jeux/carrieres.js ; le serveur (villa-serveur/ville-carrieres.js) tient la
// progression et verse les primes : ici, on joue et on montre.
import { AdditiveBlending, CylinderGeometry, DoubleSide, Group, Mesh, RingGeometry } from "three";
import * as C from "../lib/jeux/carrieres.js";
import * as Plus from "../lib/jeux/carrieres-plus.js";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Quiz from "../lib/jeux/quiz.js";
import { GRAPHE, routeVers, surAxe } from "../lib/jeux/poursuite.js";
import { PORTEE_PORTE } from "../lib/jeux/cartes/equivalents.js";
import { nomVilleActive as NV } from "./ville-active.js";
import { AVATAR_DEFAUT, creerAvatar } from "./avatar.js";
import { lumineux } from "./graphisme.js";
import { h } from "./interface.js";
import { tuto } from "./metiers.js";
import { creerActivitesMonde } from "./activites-monde.js";
import { bulle, tableauNoir } from "./carrieres-monde.js";
import { creerTirs } from "./carrieres-tir.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });
const hasard = (a, b) => a + Math.random() * (b - a);
const choisir = (liste) => liste[Math.floor(Math.random() * liste.length)];
const PEAUX = ["#7A4A2A", "#5A3520", "#A0663F", "#3E2516", "#C68B5E", "#8D5A3B"];
const etoilesTexte = (n) => "★".repeat(n) + "☆".repeat(C.ETOILES_MAX - n);
let redessiner = null;          // le panneau ouvert de l'appli (a redessiner quand la progression arrive)

// ---------------------------------------------------------------- les messages du serveur
export function recevoir(m, msg) {
  if (msg.t === "carriere-titres") {
    // les titres affiches a cote des pseudos (tout le monde, ou seulement ce qui change)
    m.titresCarriere = msg.delta ? { ...(m.titresCarriere || {}), ...msg.titres } : msg.titres || {};
    for (const k of Object.keys(m.titresCarriere)) if (!m.titresCarriere[k]) delete m.titresCarriere[k];
    import("./relations.js").then((r) => { for (const j of m.joueurs.values()) r.majEtiquette(m, j); }).catch(() => {});
    return;
  }
  if (msg.t === "carriere-classement") { montrerClassement(m, msg); return; }
  if (msg.t !== "carriere") return;
  const { dernier, ...vue } = msg.vue;
  m.carriereVue = vue;
  redessiner?.();
  majHud(m);
  if (dernier) annoncerBilan(m, dernier);
}

// L16 : ce que le serveur a vraiment verse pour la mission (evenement, objectifs du jour et de la semaine)
function annoncerBilan(m, d) {
  const evt = Plus.evenementDe(d.evenement);
  if (evt) m.ui.toast(`${evt.emoji} ${evt.titre}`, `+${d.xp} XP sur cette mission.`, 4500);
  for (const o of d.objectifs || []) m.ui.toast(o.quoi === "jour" ? "🎯 Objectif du jour atteint !" : "🏅 Objectif de la semaine atteint !", o.argent ? `+${f(o.argent)} et ${o.xp} XP (selon le plafond du jour et l’impôt).` : `+${o.xp} XP (limite de carrières payées atteinte).`, 5500);
  if (d.fin) finDeCarriere(m, d.mode);
}

// L16 : la vraie fin de partie : le resultat, ce que la carriere a rapporte, et la suite
function finDeCarriere(m, id) {
  const M = C.MODES[id];
  const p = m.carriereVue?.modes?.[id];
  if (!p) return;
  const b = Plus.bilanFin(id, C.MODES, p);
  const suite = b.suite ? C.MODES[b.suite] : null;
  setTimeout(() => montrerCarte(m, {
    couleur: M.couleur, sur: `${M.emoji} CARRIÈRE ACCOMPLIE`, titre: `🏆 ${b.rang}`,
    texte: "Tu es allé·e au bout de ta carrière : bravo !",
    lignes: [`💰 ${f(b.argent)} de primes et ${b.xp} XP gagnés sur toute la carrière.`, `⭐ ${b.etoiles} étoiles sur ${b.etoilesMax}${b.etoiles < b.etoilesMax ? " : rejoue tes missions pour décrocher les 3 étoiles." : " : parfait !"}`, suite ? `➡️ Prochaine étape : ${suite.emoji} ${suite.nom}.` : "➡️ Tu as terminé toutes les carrières. Garde ton rang au classement de la semaine !"],
    boutons: [["📋 Missions", () => ouvrirCarrieres(m)], ["🏆 Classement", () => envoyer(m, { action: "carriere-classement", mode: id })], ...(suite ? [[`${suite.emoji} ${suite.nom}`, () => entrer(m, b.suite), true]] : [])],
  }), 900);
}

// L16 : le classement de la semaine de la carriere
function montrerClassement(m, r) {
  const M = C.MODES[r.mode];
  if (!M) return;
  const lignes = r.haut.length ? r.haut.map((x, i) => `${["🥇", "🥈", "🥉"][i] || `${i + 1}.`} ${x.nom}${x.moi ? " (toi)" : ""} : ${x.pts} pts`) : ["Personne n’a encore de points cette semaine : sois le·la premier·ère !"];
  if (r.moi && !r.haut.some((x) => x.moi)) lignes.push(`… toi : ${r.moi.rang}e sur ${r.joueurs} (${r.moi.pts} pts)`);
  if (r.precedent?.length) lignes.push(`Semaine dernière : ${r.precedent.map((x, i) => `${["🥇", "🥈", "🥉"][i]} ${x.nom}`).join(" · ")}`);
  montrerCarte(m, { couleur: M.couleur, sur: `${M.emoji} CLASSEMENT DE LA SEMAINE`, titre: M.nom, texte: `Chaque mission rapporte des points (${Plus.POINTS_MISSION.base} + ${Plus.POINTS_MISSION.parEtoile} par étoile ; rejouée : ${Plus.POINTS_MISSION.rejouee} + ${Plus.POINTS_MISSION.parEtoileRejouee}). Aucun argent en jeu : l’honneur !`, lignes, boutons: [["Fermer", () => ouvrirCarrieres(m), true]] });
}

// L16 : le tutoriel de 30 secondes, la premiere fois dans une carriere (3 cartes, « Suivant » puis « À moi de jouer »)
function tutoriel(m, id, k = 0) {
  const M = C.MODES[id];
  const e = Plus.TUTORIEL[k];
  if (!e) return;
  const dernier = k === Plus.TUTORIEL.length - 1;
  montrerCarte(m, { couleur: M.couleur, sur: `${M.emoji} TUTORIEL ${k + 1} / ${Plus.TUTORIEL.length}`, titre: `${e.emoji} ${e.titre}`, texte: e.texte,
    boutons: [["Passer", () => { envoyer(m, { action: "carriere-tuto", mode: id }); ouvrirCarrieres(m); }], [dernier ? "À moi de jouer !" : "Suivant ▸", () => { if (dernier) { envoyer(m, { action: "carriere-tuto", mode: id }); ouvrirCarrieres(m); } else tutoriel(m, id, k + 1); }, true]] });
}

// le telephone (ou le panneau) se ferme entierement : on part en mission
function fermerTout(m) {
  if (m.telephoneOs && !m.telephoneOs.detruit) m.telephoneOs.fermerTout();
  else m.ui.fermerPanneau();
}

// ---------------------------------------------------------------- l'appli « Carrières »
export function ouvrirCarrieres(m) {
  const corps = h("div", { class: "carrieres" });
  const dessiner = () => {
    const vue = m.carriereVue;
    if (!vue) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    if (m.carriere?.actif) { corps.replaceChildren(...hubMode(m, m.carriere.mode, vue)); return; }
    const aide = tuto("carrieres", "Les modes carrière, comment ça marche ?", [
      "Choisis une profession et entre dans son mode : c’est une partie rien que pour toi. Les autres joueurs sont masqués, tu n’as pas à t’occuper d’eux.",
      "Chaque carrière a ses missions, de la première à la consécration. Chaque mission réussie te fait monter en grade et verse une prime sur ton compte (une seule fois ; rejouer une mission rapporte un peu d’XP).",
      "Quand tu veux, « Quitter le mode carrière » : tu retrouves ta vie en ligne, là où tu étais. Ta carrière t’attend pour la prochaine fois.",
      "Policier : le mode carrière s’entraîne contre des voleurs du jeu ; le service EN LIGNE (au commissariat) arrête de vrais joueurs.",
    ]);
    const carte = (id) => {
      const M = C.MODES[id];
      const p = vue.modes[id];
      const n = M.missions.length;
      return h("article", { class: "carte-carriere", style: { "--c": M.couleur } },
        h("div", { class: "cc-tete" },
          h("span", { class: "cc-emoji", texte: M.emoji }),
          h("div", {}, h("b", { texte: M.nom }), h("small", { texte: `${p.rang} · ${p.fait}/${n} missions${p.fait >= n ? " · 🏆 carrière accomplie" : ""}` }))),
        h("p", { class: "cc-accroche", texte: M.accroche }),
        h("div", { class: "cc-barre", "aria-hidden": "true" }, h("span", { style: { width: `${Math.round((p.fait / n) * 100)}%` } })),
        h("div", { class: "rangee" },
          h("button", { class: "b b-plein", type: "button", texte: p.fait ? "▶ Reprendre ma carrière" : "▶ Commencer la carrière", onclick: () => entrer(m, id) }),
          M.enLigne ? h("button", { class: "b", type: "button", texte: "🌐 Service en ligne", onclick: () => serviceEnLigne(m) }) : ""),
        M.enLigne ? h("small", { class: "note", texte: M.enLigne }) : "");
    };
    const metiers = C.ORDRE_MODES.filter((id) => !C.GRANDES.includes(id));
    corps.replaceChildren(aide, mesTitres(m, vue),
      h("h4", { texte: "⭐ Les grandes carrières" }), ...C.GRANDES.map(carte),
      h("h4", { texte: "🏙️ Les métiers de la ville" }), h("p", { class: "note", texte: "Chaque emploi du jeu a sa carrière : vis ta vie de caissier·ère, d’infirmier·ère, de développeur·se… jusqu’au sommet." }), ...metiers.map(carte));
  };
  dessiner();
  envoyer(m, { action: "carriere-etat" });
  redessiner = dessiner;
  m.ui.ouvrirPanneau(m.carriere?.actif ? `${C.MODES[m.carriere.mode].emoji} Ma carrière` : "🎬 Modes carrière", corps, { large: true, onFermer: () => { if (redessiner === dessiner) redessiner = null; } });
}

// le policier en ligne : le vrai metier, au commissariat (voir action-ville.js et ville-action.js)
function serviceEnLigne(m) {
  fermerTout(m);
  const com = V.lieu("commissariat");
  if (m.vieVille?.vie?.metier === "police") { m.ui.toast("👮 Tu es déjà en service", "L’appli Police du téléphone : alertes, menottes, voiture de police.", 4500); return; }
  m.vieVille?.poserRepere(com.entree.x, com.entree.z, com.nom, com.id);
  m.ui.toast("👮 Service en ligne", `Postule au ${com.nom} (niveau ${V.BRAQUAGE.niveauPolice} minimum) : tu arrêteras les vrais joueurs qui volent et braquent.`, 6000);
}

// les titres gagnes : on en choisit un, que tout le monde voit a cote de son pseudo en ligne
function mesTitres(m, vue) {
  const liste = vue.titres || [];
  if (!liste.length) return h("section", { class: "carte-carriere titres" }, h("b", { texte: "🏅 Mes titres" }), h("small", { texte: "Réussis des missions de carrière pour gagner des titres (grades, « Marié·e »…) et les afficher à côté de ton pseudo, en ligne." }));
  const choix = h("select", { "aria-label": "Titre affiché" },
    h("option", { value: "", texte: "Aucun titre affiché" }),
    ...liste.map((t) => h("option", { value: t.cle, texte: t.texte, selected: t.cle === vue.titre ? true : undefined })));
  choix.addEventListener("change", () => envoyer(m, { action: "carriere-titre", cle: choix.value }));
  return h("section", { class: "carte-carriere titres" },
    h("b", { texte: `🏅 Mes titres (${liste.length})` }),
    h("small", { texte: "Le titre choisi s’affiche à côté de ton pseudo : tous les joueurs en ligne le voient." }),
    choix);
}

// la vie de la carriere : partenaire, mariage, enfants, et le prochain moment a vivre
function maVie(m, id, p) {
  const vie = p.vie || { conjoint: -1, marie: false, enfants: [] };
  const partenaire = vie.conjoint >= 0 ? C.PRENOMS_PARTENAIRE[vie.conjoint] : null;
  const etat = !partenaire ? "Célibataire, tout entier·ère à ta carrière." : vie.marie ? `💍 Marié·e à ${partenaire}${vie.enfants.length ? ` · 👶 ${vie.enfants.map((e) => C.PRENOMS_ENFANT[e]).join(", ")}` : ""}` : `❤️ En couple avec ${partenaire}`;
  const prochain = C.VIE.find((ev) => (ev.id === "rencontre" ? vie.conjoint < 0 : ev.id === "mariage" ? vie.conjoint >= 0 && !vie.marie : vie.marie && vie.enfants.length < 4));
  let bouton = "";
  if (prochain) {
    const besoin = C.missionsPour(id, prochain);
    bouton = p.fait >= besoin
      ? h("button", { class: "b b-plein", type: "button", texte: `${prochain.id === "rencontre" ? "❤️" : prochain.id === "mariage" ? "💍" : "👶"} ${prochain.titre}`, onclick: () => evenementVie(m, prochain) })
      : h("small", { texte: `Prochain moment de ta vie (${prochain.titre}) après ${besoin} mission(s) réussie(s).` });
  }
  return h("section", { class: "carte-carriere vie" }, h("b", { texte: "🏡 Ma vie" }), h("small", { texte: etat }), bouton);
}

// L16 : le grade suivant et la recompense annoncee a l'avance (la prime de la prochaine mission)
function prochainTexte(M, p) {
  const g = Plus.prochainGrade(M, p.fait);
  const mi = M.missions[p.fait];
  const t = [g ? `🎖️ Prochain grade : ${g.nom} dans ${g.restant} mission(s).` : "", mi ? `💰 Prochaine prime : ${f(mi.gain.argent)} · ${mi.gain.xp} XP.` : ""].filter(Boolean).join(" ");
  return t ? h("p", { class: "cc-accroche", texte: t }) : "";
}

// l'ecran d'un mode en cours : le grade, les missions (faites, la prochaine, celles a venir), quitter
function hubMode(m, id, vue) {
  const M = C.MODES[id];
  const p = vue.modes[id];
  const n = M.missions.length;
  const tete = h("section", { class: "carte-carriere hub", style: { "--c": M.couleur } },
    h("div", { class: "cc-tete" },
      h("span", { class: "cc-emoji", texte: M.emoji }),
      h("div", {}, h("b", { texte: `${M.nom} · ${p.rang}` }), h("small", { texte: `${p.fait}/${n} missions · ${p.reussites} réussite(s), ${p.echecs} échec(s)` }))),
    h("div", { class: "cc-barre", "aria-hidden": "true" }, h("span", { style: { width: `${Math.round((p.fait / n) * 100)}%` } })),
    p.fait >= n ? h("p", { class: "cc-accroche", texte: `🏆 Carrière accomplie : ${M.rangs.at(-1)} ! Rejoue tes missions pour décrocher les 3 étoiles.` }) : prochainTexte(M, p));
  const objectifs = p.obj ? h("section", { class: "carte-carriere objectifs" },
    h("b", { texte: "🎯 Objectifs" }),
    h("small", { texte: `Aujourd’hui : ${p.obj.jour.n}/${p.obj.jour.but} missions réussies${p.obj.jour.pris ? " ✅" : ` → ${f(p.obj.jour.argent)} + ${p.obj.jour.xp} XP`}` }),
    h("small", { texte: `Cette semaine : ${p.obj.semaine.n}/${p.obj.semaine.but} missions, sur ${p.obj.semaine.jours}/${p.obj.semaine.joursBut} jours${p.obj.semaine.pris ? " ✅" : ` → ${f(p.obj.semaine.argent)} + ${p.obj.semaine.xp} XP`}` }),
    h("button", { class: "b", type: "button", texte: "🏆 Classement de la semaine", onclick: () => envoyer(m, { action: "carriere-classement", mode: id }) })) : "";
  const liste = h("ol", { class: "missions-carriere" }, ...M.missions.map((mi, i) => {
    const faite = i < p.fait;
    const prochaine = i === p.fait;
    return h("li", { class: faite ? "faite" : prochaine ? "prochaine" : "verrou" },
      h("div", {},
        h("b", { texte: `${faite ? "✅" : prochaine ? "▶️" : "🔒"} ${i + 1}. ${mi.titre}${i === M.chapitre1 ? " · " + Plus.CHAPITRE_2 : ""}` }),
        h("small", { texte: prochaine || faite ? mi.objectif : "Réussis d’abord la mission précédente." }),
        faite ? h("small", { class: "etoiles", texte: etoilesTexte(p.etoiles[i] || 1) }) : h("small", { texte: `Prime : ${f(mi.gain.argent)} · ${mi.gain.xp} XP` })),
      faite || prochaine ? h("button", { class: `b${prochaine ? " b-plein" : ""}`, type: "button", texte: prochaine ? "Jouer" : "Rejouer", onclick: () => briefing(m, i) }) : "");
  }));
  const quitter = h("button", { class: "b", type: "button", texte: "🚪 Quitter le mode carrière (retour en ligne)", onclick: () => quitterMode(m) });
  return [tete, objectifs, maVie(m, id, p), liste, quitter];
}

// ---------------------------------------------------------------- entrer et sortir : les transitions
// un ecran titre plein ecran : il couvre le monde (la promesse est tenue quand il est couvert : on change ce qu'il y a
// dessous), puis il s'efface tout seul ou au bouton « Continuer »
function transition({ sur, titre, sous, texte, note, couleur, duree = 4600 }) {
  return new Promise((ok) => {
    const bouton = h("button", { class: "b b-plein", type: "button", texte: "Continuer ▸" });
    const el = h("div", { class: "carr-transition", role: "status", "aria-live": "polite" },
      h("div", { class: "ct-bandes", "aria-hidden": "true" }),
      h("div", { class: "ct-contenu" },
        h("small", { class: "ct-sur", texte: sur }),
        h("h1", { texte: titre }),
        sous ? h("b", { class: "ct-sous", texte: sous }) : "",
        texte ? h("p", { texte }) : "",
        note ? h("small", { class: "ct-note", texte: note }) : "",
        bouton));
    if (couleur) el.style.setProperty("--c", couleur);
    document.body.append(el);
    let fini = false;
    const finir = () => { if (fini) return; fini = true; el.classList.add("sortie"); setTimeout(() => el.remove(), 700); };
    bouton.addEventListener("click", finir);
    setTimeout(ok, 650);
    setTimeout(finir, duree);
    setTimeout(() => bouton.focus({ preventScroll: true }), 700);
  });
}

async function entrer(m, id) {
  const vv = m.vieVille;
  if (!vv?.enVille) { m.ui.toast("🎬 Les carrières se jouent en ville", "Prends la navette pour la ville, puis rouvre l’appli Carrières.", 4500); return; }
  if (m.vieVille?.action?.recherche) { m.ui.toast("🚨 Tu es recherché·e", "Débarrasse-toi d’abord de la police.", 3500); return; }
  const M = C.MODES[id];
  const p = m.carriereVue?.modes?.[id] || { fait: 0, rang: M.rangs[0] };
  fermerTout(m);
  if (m.carriere?.actif) await sortir(m, true);
  await transition({
    sur: "MODE CARRIÈRE", titre: `${M.emoji} ${M.nom}`, sous: `Rang : ${p.rang}`, couleur: M.couleur,
    texte: p.fait ? `Ta carrière reprend : mission ${Math.min(p.fait + 1, M.missions.length)} sur ${M.missions.length}.` : M.intro,
    note: "Partie solo personnalisée : les autres joueurs sont masqués le temps du mode.",
  });
  document.body.classList.add("en-carriere");          // (villa.css : la bulle du guide s'efface pendant la partie solo)
  m.carriere = { mode: id, actif: true, mission: null, el: null, maj: (dt, t) => majCarriere(m, dt, t) };
  if (M.missions[0].sport) m.joueur.chasuble?.(M.couleur);           // un maillot aux couleurs du club
  majHud(m);
  setTimeout(() => (p.tuto ? ouvrirCarrieres(m) : tutoriel(m, id)), 900);          // L16 : la premiere fois, le tutoriel de 30 secondes
}

async function quitterMode(m) {
  fermerTout(m);
  await transition({ sur: "FIN DE LA PARTIE SOLO", titre: "🌍 Retour à ta vie en ligne", texte: "Les autres joueurs réapparaissent. Tes primes de carrière sont sur ton compte ; ta carrière t’attend pour la prochaine fois.", couleur: "#0F766E", duree: 3800 });
  sortir(m);
}

// quitter le mode (sans transition) : la mission en cours est abandonnee
function sortir(m, silencieux = false) {
  const k = m.carriere;
  if (!k) return;
  if (k.mission) { k.mission.nettoyer(); k.mission = null; envoyer(m, { action: "carriere-abandon" }); }
  fermerCarte();
  m.vieVille?.effacerRepere();
  m.controles.bloque = false;
  m.joueur.chasuble?.(null);
  if (k.echap) removeEventListener("keydown", k.echap);
  k.monde?.arreter();
  k.el?.remove();
  document.body.classList.remove("en-carriere", "carr-jeu-actif");
  m.carriere = null;      // (les autres joueurs reapparaissent au prochain tri de principal.js)
  if (!silencieux) m.ui.toast("🌍 De retour en ligne", "Tu revois les autres joueurs.", 3000);
}

// ---------------------------------------------------------------- le bandeau du mode (en haut de l'ecran)
function majHud(m, info) {
  const k = m.carriere;
  if (!k) return;
  const M = C.MODES[k.mode];
  if (!k.el) {
    k.elTitre = h("b");
    k.elObjectif = h("span", { class: "ch-objectif" });
    k.elInfo = h("span", { class: "ch-info" });
    k.btnMenu = h("button", { class: "b", type: "button", texte: "📋 Missions", onclick: () => ouvrirCarrieres(m) });
    k.btnSortie = h("button", { class: "b", type: "button", texte: "🚪 Quitter", onclick: () => (k.mission ? abandonner(m) : quitterMode(m)) });
    k.el = h("div", { class: "carr-hud", style: { "--c": M.couleur } }, k.elTitre, k.elObjectif, k.elInfo, h("div", { class: "rangee" }, k.btnMenu, k.btnSortie));
    m.ui.hud.append(k.el);
  }
  const p = m.carriereVue?.modes?.[k.mode];
  const titre = `🎬 ${M.emoji} ${M.nom}${p ? ` · ${p.rang}` : ""}`;
  if (k.elTitre.textContent !== titre) k.elTitre.textContent = titre;
  const objectif = k.mission ? `🎯 ${k.mission.mi.objectif}` : "Mode carrière : choisis une mission (📋).";
  if (k.elObjectif.textContent !== objectif) k.elObjectif.textContent = objectif;
  const texteInfo = info ?? (k.mission ? k.elInfo.textContent : "Partie solo : les autres joueurs sont masqués.");
  if (k.elInfo.textContent !== texteInfo) k.elInfo.textContent = texteInfo;
  const sortie = k.mission ? "✖ Abandonner" : "🚪 Quitter";
  if (k.btnSortie.textContent !== sortie) k.btnSortie.textContent = sortie;
  k.btnMenu.hidden = Boolean(k.mission);
}

// chaque image (appele par la boucle de principal.js tant que le mode est actif)
function majCarriere(m, dt, t) {
  const k = m.carriere;
  if (!k?.mission || k.fin) return;
  const echec = (texte) => (k.mission.vie ? finirVie(m, false, -1, texte) : finir(m, false, 0, texte));
  if (!m.vieVille?.enVille) { echec("Tu as quitté la ville : la mission s’arrête."); return; }
  try { k.mission.maj(dt, t); } catch (e) { console.error("carriere", e); echec("Un problème est survenu pendant la mission."); }
}

// ---------------------------------------------------------------- une carte au centre de l'ecran (briefing, resultat)
let carte = null;
function fermerCarte() { carte?.remove(); carte = null; }
function montrerCarte(m, { couleur, sur, titre, texte, lignes = [], boutons = [] }) {
  fermerCarte();
  carte = h("div", { class: "carr-carte", role: "dialog", "aria-modal": "true", style: couleur ? { "--c": couleur } : undefined },
    h("div", { class: "cc-corps" },
      sur ? h("small", { class: "ct-sur", texte: sur }) : "",
      h("h2", { texte: titre }),
      texte ? h("p", { texte }) : "",
      ...lignes.map((l) => h("p", { class: "cc-ligne", texte: l })),
      h("div", { class: "rangee" }, ...boutons.map(([libelle, faire, plein]) => h("button", { class: `b${plein ? " b-plein" : ""}`, type: "button", texte: libelle, onclick: () => { fermerCarte(); faire(); } })))));
  m.ui.hud.append(carte);
  setTimeout(() => carte?.querySelector(".b-plein, .b")?.focus({ preventScroll: true }), 40);
}

function briefing(m, i) {
  const k = m.carriere;
  if (!k?.actif || k.mission) return;
  const M = C.MODES[k.mode];
  const mi = M.missions[i];
  const p = m.carriereVue?.modes?.[k.mode];
  const rejouee = p && i < p.fait;
  fermerTout(m);
  montrerCarte(m, {
    couleur: M.couleur, sur: `${M.emoji} MISSION ${i + 1} / ${M.missions.length}`, titre: mi.titre, texte: mi.recit,
    lignes: [`🎯 ${mi.objectif}`, rejouee ? `Mission déjà réussie : rejouer rapporte ${Math.round(mi.gain.xp * C.XP_REJOUER)} XP.` : `💰 Prime : ${f(mi.gain.argent)} · ${mi.gain.xp} XP`, aideType(mi)],
    boutons: [["Retour", () => ouvrirCarrieres(m)], ["C’est parti !", () => lancer(m, i), true]],
  });
}

const aideType = (mi) => ({
  service: "Va sur ton lieu de travail. Des clients arrivent : va vers chacun (touche-le) avant que sa patience ne s’épuise.",
  patrouille: "Suis la flèche et la colonne rouge jusqu’à chaque point, avant la fin du chrono.",
  poursuite: "Va au lieu indiqué ; quand le suspect s’enfuit, cours (Maj) ou prends une voiture et touche-le pour l’arrêter.",
  escorte: "Rejoins la personne à protéger, reste près d’elle (elle t’attend si tu t’éloignes) et touche ceux qui foncent sur elle pour les écarter.",
  cours: "Va à la salle de cours, puis réponds aux questions des élèves.",
  entrainement: "Va sur le terrain. Tire quand le curseur est dans la zone verte (bouton, Espace ou clic).",
  match: "Va sur le terrain. Aux moments décisifs, tire quand le curseur est dans la zone verte.",
}[mi.type] || "");

function lancer(m, i) {
  const k = m.carriere;
  if (!k?.actif || k.mission) return;
  const mi = C.MODES[k.mode].missions[i];
  const fabriques = { service: missionService, patrouille: missionPatrouille, poursuite: missionPoursuite, escorte: missionEscorte, cours: missionCours, entrainement: missionSport, match: missionSport };
  envoyer(m, { action: "carriere-debut", mode: k.mode, mission: i });
  k.debut = performance.now();
  // (ville neuve) les patrouilles, poursuites et escortes suivent les rues de l'ancienne ville : on le dit au joueur
  if (villeNeuve(m) && ["patrouille", "poursuite", "escorte"].includes(mi.type)) setTimeout(() => m.ui.toast("🗺️ Mission dans l’ancienne ville", `Cette mission suit les rues de ${NV()}, de l’autre côté du pont : la flèche t’y mène.`, 7000), 1200);
  k.mission = { i, mi, maj() {}, nettoyer() {} };
  Object.assign(k.mission, fabriques[mi.type](m, mi, i));
  majHud(m, "");
  if (!k.echap) {
    k.echap = (e) => { if (e.key === "Escape" && m.carriere?.mission && !carte && !m.ui.panneauOuvert) abandonner(m); };
    addEventListener("keydown", k.echap);
  }
}

function abandonner(m) {
  m.ui.demande("Abandonner la mission ? Elle comptera comme un échec.", () => {
    const mis = m.carriere?.mission;
    if (mis?.vie) finirVie(m, false, -1, "Ce sera pour une autre fois.");
    else if (mis) finir(m, false, 0, "Mission abandonnée.");
  }, () => {});
}

// la fin d'une mission : on attend la duree minimale (le serveur refuse une mission bouclee trop vite), on previent le
// serveur, puis l'ecran du resultat
async function finir(m, reussi, etoiles, recap) {
  const k = m.carriere;
  if (!k?.mission || k.fin) return;
  const { i, mi } = k.mission;
  k.fin = true;
  k.mission.nettoyer();
  m.vieVille?.effacerRepere();
  m.controles.bloque = false;
  const reste = mi.dureeMin + 400 - (performance.now() - k.debut);
  if (reussi && reste > 0) { majHud(m, "⏳ Validation de la mission…"); await new Promise((ok) => setTimeout(ok, reste)); }
  if (m.carriere !== k) return;
  k.mission = null;
  k.fin = false;
  envoyer(m, { action: "carriere-fin", mode: k.mode, mission: i, reussi: Boolean(reussi), etoiles });
  majHud(m);
  const M = C.MODES[k.mode];
  const p = m.carriereVue?.modes?.[k.mode];
  const nouvelle = reussi && p && i === p.fait;
  const derniere = i === M.missions.length - 1;
  const boutons = [["📋 Missions", () => ouvrirCarrieres(m)]];
  if (!reussi) boutons.push(["🔁 Réessayer", () => briefing(m, i), true]);
  else if (!derniere) boutons.push(["Mission suivante ▸", () => briefing(m, i + 1), true]);
  montrerCarte(m, {
    couleur: reussi ? M.couleur : "#7F1D1D",
    sur: `${M.emoji} ${mi.titre}`,
    titre: reussi ? `✅ Mission réussie ${etoilesTexte(etoiles)}` : "❌ Mission échouée",
    texte: recap,
    lignes: reussi ? [nouvelle ? `💰 ${f(mi.gain.argent)} et ${mi.gain.xp} XP versés (selon ton humeur, le plafond du jour et l’impôt).` : `Mission rejouée : +${Math.round(mi.gain.xp * C.XP_REJOUER)} XP.`, nouvelle && C.rangDe(k.mode, i + 1) !== C.rangDe(k.mode, i) ? `🎖️ Nouveau rang : ${C.rangDe(k.mode, i + 1)}` : ""].filter(Boolean) : ["Pas de prime cette fois. Tu peux réessayer autant que tu veux."],
    boutons,
  });
}

// ---------------------------------------------------------------- outils des missions
const ici = (m) => V.versLocal(m.controles.pos.x, m.controles.pos.z);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const enVoiture = (m) => Boolean(m.vieVille?.volant);
const villeNeuve = (m) => Boolean(m.vieVille?.dansVilleNeuve?.());
// (ville neuve) une mission de rue commence dans l'ANCIENNE ville, a plus de 900 m de l'autre cote du pont : le chrono est allonge du temps de
// marche pour y aller (au pas de course, 4 m/s). Avant, la premiere « Première patrouille » donnait 4 min pour 3 points dont le 1er etait
// a 915 m : impossible a gagner, sans que rien ne l'explique.
function bonusTrajet(m, lieuId) {
  if (!villeNeuve(m)) return 0;
  try {
    const L = V.lieu(lieuId); if (!L) return 0;
    const p = V.versLocal(m.controles.pos.x, m.controles.pos.z);
    const d = Math.hypot((L.entree?.x ?? (L.x0 + L.x1) / 2) - p.x, (L.entree?.z ?? (L.z0 + L.z1) / 2) - p.z);
    return Math.min(600, Math.ceil(d / 4));
  } catch { return 0; }
}
function dansLieu(m, id, marge = C.RAYON_LIEU) {
  const L = V.lieu(id);
  const p = ici(m);
  // (ville neuve du pays) la porte du meme genre compte comme le lieu (le serveur fait de meme : ville-carrieres.js)
  const eq = m.vieVille?.equivalentIci?.(id);
  if (eq && Math.hypot(m.controles.pos.x - eq.x, m.controles.pos.z - eq.z) < PORTEE_PORTE + marge) return true;
  return L && p.x > L.x0 - marge && p.x < L.x1 + marge && p.z > L.z0 - marge && p.z < L.z1 + marge;
}
const chrono = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

// la fleche et la colonne rouge du guide (carte-ville.js) : poser, puis deplacer sans tout refaire (cible qui bouge)
// (suivi : le repere ne s'efface pas quand on arrive dessus, la mission decide ; voir carte-ville.js)
function guide(m, lx, lz, nom) {
  const p = V.versMonde(lx, lz);
  const g = m.vieVille?.guide;
  if (!g) return;
  g.poser(p.x, p.z, nom);
  g.suivi = true;
}
function deplacerGuide(m, lx, lz) {
  const g = m.vieVille?.guide;
  if (!g?.colonne || !g.cible) return;
  const p = V.versMonde(lx, lz);
  g.colonne.position.set(p.x, 0, p.z);
  g.cible.x = p.x;
  g.cible.z = p.z;
}

// un anneau lumineux au sol (point de patrouille, salle de cours...) : il brille lui-meme (halo la nuit, graphisme.js)
function anneau(m, lx, lz, couleur = "#FACC15") {
  const g = new Group();
  const mat = lumineux({ color: couleur, transparent: true, opacity: 0.85, depthWrite: false, side: DoubleSide, blending: AdditiveBlending });
  const r = new Mesh(new RingGeometry(C.RAYON_POINT - 1.2, C.RAYON_POINT, 48), mat);
  r.rotation.x = -Math.PI / 2;
  r.position.y = 0.06;
  const mat2 = lumineux({ color: couleur, transparent: true, opacity: 0.16, depthWrite: false, side: DoubleSide, blending: AdditiveBlending });
  const fut = new Mesh(new CylinderGeometry(C.RAYON_POINT - 0.6, C.RAYON_POINT - 0.6, 4, 40, 1, true), mat2);
  fut.position.y = 2;
  g.add(r, fut);
  g.userData.sansOmbre = true;
  const p = V.versMonde(lx, lz);
  g.position.set(p.x, 0, p.z);
  m.scene.add(g);
  return {
    g,
    maj(t) { mat.opacity = 0.6 + Math.sin(t * 4) * 0.25; },
    retirer() { g.removeFromParent(); r.geometry.dispose(); fut.geometry.dispose(); mat.dispose(); mat2.dispose(); },
  };
}

// un personnage du jeu (voleur, client a proteger, eleve...) : un avatar du jeu qui marche ou court dans les rues
class Pnj {
  constructor(m, { nom = "", badge = "", couleur = "#94A3B8", avatar = {} }, lx, lz) {
    this.m = m;
    this.a = creerAvatar({ ...AVATAR_DEFAUT, peau: choisir(PEAUX), ...avatar }, { nom, couleur, badge });
    m.scene.add(this.a.groupe);
    this.x = lx; this.z = lz; this.rot = 0; this.v = 0;
    this.route = []; this.vitesse = 1.4;
    this.place();
  }
  place() {
    const p = V.versMonde(this.x, this.z);
    this.a.groupe.position.set(p.x, 0, p.z);
    this.a.groupe.rotation.y = this.rot;
  }
  // avancer vers un point ; rend la distance qui reste
  vers(tx, tz, vitesse, dt) {
    const dx = tx - this.x; const dz = tz - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) { this.v = 0; return 0; }
    const pas = Math.min(d, vitesse * dt);
    this.x += (dx / d) * pas; this.z += (dz / d) * pas;
    let e = Math.atan2(dx, dz) - this.rot;
    e = Math.atan2(Math.sin(e), Math.cos(e));
    this.rot += e * Math.min(1, dt * 8);
    this.v = vitesse;
    return d - pas;
  }
  // suivre sa route (points locaux) ; rend vrai a l'arrivee
  suivre(dt) {
    while (this.route.length && Math.hypot(this.route[0].x - this.x, this.route[0].z - this.z) < 0.6) this.route.shift();
    if (!this.route.length) { this.v = 0; return true; }
    this.vers(this.route[0].x, this.route[0].z, this.vitesse, dt);
    return false;
  }
  regarder(lx, lz, dt) {
    let e = Math.atan2(lx - this.x, lz - this.z) - this.rot;
    e = Math.atan2(Math.sin(e), Math.cos(e));
    this.rot += e * Math.min(1, dt * 5);
  }
  maj(dt, t) {
    this.place();
    this.a.activite(0);
    this.a.animer(dt, t, this.v);
    // l'etiquette garde la meme taille a l'ecran (comme celles des joueurs, voir principal.js)
    const cam = this.m.camera;
    const hTag = Math.min(0.42, Math.max(0.12, cam.position.distanceTo(this.a.groupe.position) * 0.042));
    this.a.tag.scale.set(hTag * 4.57, hTag, 1);
  }
  retirer() { if (this.parti) return; this.parti = true; this.a.groupe.removeFromParent(); this.a.liberer(); }
}

// un carrefour du graphe des rues loin d'un point (et plutot loin du joueur) : la ou fuit un voleur
function carrefourLoin(de, joueur, min = 110, max = 260) {
  const ok = GRAPHE.noeuds.filter((n) => { const d = dist(n, de); return d > min && d < max && dist(n, joueur) > d * 0.8; });
  const liste = ok.length ? ok : GRAPHE.noeuds.filter((n) => dist(n, de) > 60);
  return choisir(liste.length ? liste : GRAPHE.noeuds);
}

// ---------------------------------------------------------------- mission : patrouille (passer par des points)
function missionPatrouille(m, mi) {
  const points = mi.points.map((id) => { const L = V.lieu(id); const a = surAxe(L.entree.x, L.entree.z); return { id, nom: L.nom.replace(/\s*\(.*\)$/, ""), x: a.x, z: a.z }; });
  let k = 0;
  let reste = mi.temps + bonusTrajet(m, mi.points[0]);
  let mark = null;
  const suivant = () => {
    mark?.retirer();
    const p = points[k];
    mark = anneau(m, p.x, p.z);
    guide(m, p.x, p.z, `Point ${k + 1}/${points.length} : ${p.nom}`);
  };
  suivant();
  m.ui.toast(`🚩 ${mi.titre}`, `Premier point : ${points[0].nom}`, 3500);
  return {
    maj(dt, t) {
      reste -= dt;
      mark?.maj(t);
      const p = points[k];
      const d = dist(ici(m), p);
      majHud(m, `⏱️ ${chrono(reste)} · point ${k + 1}/${points.length} : ${p.nom} (${Math.round(d)} m)`);
      if (d < C.RAYON_POINT) {
        k++;
        if (k >= points.length) { finir(m, true, reste > mi.temps * 0.5 ? 3 : reste > mi.temps * 0.25 ? 2 : 1, `Tous les points visités, avec ${chrono(reste)} d’avance.`); return; }
        m.ui.toast(`✅ Point ${k}/${points.length}`, `Suivant : ${points[k].nom}`, 2500);
        suivant();
      }
      if (reste <= 0) finir(m, false, 0, `Temps écoulé : ${k}/${points.length} points visités.`);
    },
    nettoyer() { mark?.retirer(); mark = null; },
  };
}

// ---------------------------------------------------------------- mission : poursuite (rattraper un voleur)
function missionPoursuite(m, mi) {
  const L = V.lieu(mi.depart);
  const dep = surAxe(L.entree.x, L.entree.z);
  let phase = "approche";
  let voleur = null;
  let reste = mi.temps + bonusTrajet(m, mi.depart);
  let loinDepuis = 0;
  let mark = anneau(m, dep.x, dep.z, "#F87171");
  guide(m, dep.x, dep.z, `Signalement : ${L.nom}`);
  m.ui.toast(`🚨 ${mi.titre}`, `Rends-toi à ${L.nom}.`, 3500);
  const fuir = () => {
    const but = carrefourLoin(voleur, ici(m));
    voleur.route = routeVers(voleur.x, voleur.z, but.x, but.z);
  };
  return {
    maj(dt, t) {
      const moi = ici(m);
      if (phase === "approche") {
        mark?.maj(t);
        majHud(m, `📍 ${L.nom} : ${Math.round(dist(moi, dep))} m`);
        if (dist(moi, dep) < 30) {
          mark?.retirer(); mark = null;
          // le suspect apparait un peu plus loin, sur la chaussee, et s'enfuit
          const ang = Math.atan2(dep.x - moi.x, dep.z - moi.z) + hasard(-0.6, 0.6);
          const a = surAxe(dep.x + Math.sin(ang) * mi.avance, dep.z + Math.cos(ang) * mi.avance);
          voleur = new Pnj(m, { nom: "Suspect", badge: "Recherché", couleur: "#EF4444", avatar: { tenue: "sweat", couleurTenue: "#1F2937", bas: "#111827", accessoire: "casquette" } }, a.x, a.z);
          voleur.a.dire("Personne ne m’attrapera !", t, 3);
          fuir();
          phase = "fuite";
          guide(m, voleur.x, voleur.z, "Suspect");
          m.ui.banniere("🏃 Il s’enfuit !", "Cours (Maj) ou prends une voiture, et touche-le.", { duree: 3500 });
        }
        return;
      }
      reste -= dt;
      // il s'essouffle : de sa vitesse de depart a 70 % a la fin du chrono
      const souffle = 1 - 0.3 * Math.min(1, (mi.temps - reste) / (mi.temps * 0.7));
      voleur.vitesse = mi.vitesse * souffle;
      if (voleur.suivre(dt)) fuir();
      voleur.maj(dt, t);
      deplacerGuide(m, voleur.x, voleur.z);
      const d = dist(moi, voleur);
      majHud(m, `⏱️ ${chrono(reste)} · suspect à ${Math.round(d)} m${d > 70 ? " · il s’éloigne !" : ""}`);
      if (d < (enVoiture(m) ? 3.6 : 1.9)) {
        voleur.v = 0;
        voleur.a.dire("D’accord, d’accord… je me rends !", t, 3);
        voleur.a.geste("rien", t, 2);
        const temps = mi.temps - reste;
        finir(m, true, temps < mi.temps * 0.35 ? 3 : temps < mi.temps * 0.65 ? 2 : 1, `Suspect arrêté en ${chrono(temps)}.`);
        return;
      }
      loinDepuis = d > 95 ? loinDepuis + dt : 0;
      if (loinDepuis > 8) finir(m, false, 0, "Tu l’as perdu de vue : il s’est échappé.");
      else if (reste <= 0) finir(m, false, 0, "Temps écoulé : le suspect s’est échappé.");
    },
    nettoyer() { mark?.retirer(); voleur?.retirer(); mark = null; voleur = null; },
  };
}

// ---------------------------------------------------------------- mission : escorte (proteger quelqu'un jusqu'a sa destination)
function missionEscorte(m, mi) {
  const Ld = V.lieu(mi.depart);
  const La = V.lieu(mi.arrivee);
  const dep = surAxe(Ld.entree.x, Ld.entree.z);
  const arr = surAxe(La.entree.x, La.entree.z);
  const vip = new Pnj(m, { nom: mi.vip.nom, badge: mi.vip.badge, couleur: "#FACC15", avatar: { tenue: "costume", couleurTenue: "#15171C", bas: "#15171C", accessoire: "lunettes", cheveux: "court", couleurCheveux: "#8C8C8C" } }, dep.x, dep.z);
  vip.route = routeVers(dep.x, dep.z, arr.x, arr.z);
  vip.vitesse = 1.6;
  const menaces = [];
  let phase = "rejoindre";
  let reste = mi.temps + bonusTrajet(m, mi.depart);
  let prochaine = 6;
  let lancees = 0; let ecartees = 0; let incidents = 0;
  let mark = null;
  guide(m, dep.x, dep.z, `${mi.vip.nom} t’attend`);
  m.ui.toast(`🕶️ ${mi.titre}`, `Rejoins ${mi.vip.nom} devant ${Ld.nom}.`, 3500);
  const SORTES = [
    { nom: "Paparazzi", phrase: "Juste une photo !", tenue: "veste", couleurTenue: "#6B7280", vitesse: 3.4 },
    { nom: "Fan", phrase: "Un autographe !", tenue: "tshirt", couleurTenue: "#DB2777", vitesse: 3.1 },
    { nom: "Agresseur", phrase: "Pousse-toi !", tenue: "sweat", couleurTenue: "#111827", vitesse: 3.9 },
  ];
  const lancerMenace = (t) => {
    const s = lancees >= mi.menaces - 2 ? SORTES[2] : choisir(SORTES);
    const ang = hasard(0, Math.PI * 2);
    const r = hasard(22, 32);
    const a = surAxe(vip.x + Math.sin(ang) * r, vip.z + Math.cos(ang) * r);
    const p = new Pnj(m, { nom: s.nom, couleur: "#F97316", avatar: { tenue: s.tenue, couleurTenue: s.couleurTenue, accessoire: s.nom === "Paparazzi" ? "casquette" : "aucun" } }, a.x, a.z);
    p.sorte = s; p.etat = "fonce"; p.t = 0;
    p.a.dire(s.phrase, t, 2.5);
    menaces.push(p);
    lancees++;
  };
  return {
    maj(dt, t) {
      const moi = ici(m);
      const dVip = dist(moi, vip);
      if (phase === "rejoindre") {
        vip.regarder(moi.x, moi.z, dt);
        vip.v = 0;
        vip.maj(dt, t);
        majHud(m, `📍 ${mi.vip.nom} : ${Math.round(dVip)} m`);
        if (dVip < 9) {
          phase = "escorte";
          vip.a.geste("salut", t, 2);
          vip.a.dire(`Ravi de vous voir. Allons à ${La.nom.replace(/\s*\(.*\)$/, "")}.`, t, 4);
          mark = anneau(m, arr.x, arr.z, "#34D399");
          guide(m, arr.x, arr.z, La.nom);
        }
        return;
      }
      reste -= dt;
      // le client avance s'il est protege (on est pres de lui) ; sinon il attend et s'inquiete
      const pres = dVip < 12;
      if (pres) { if (vip.suivre(dt) || dist(vip, arr) < 2.5) { finir(m, true, incidents === 0 ? 3 : incidents === 1 ? 2 : 1, `${mi.vip.nom} est arrivé·e à bon port. ${ecartees} gêneur(s) écarté(s), ${incidents} incident(s).`); return; } }
      else { vip.v = 0; vip.regarder(moi.x, moi.z, dt); if (Math.random() < dt * 0.15) vip.a.dire("Où est passé mon garde du corps ?", t, 2.5); }
      vip.maj(dt, t);
      mark?.maj(t);
      // les gêneurs : un toutes les « intervalle » secondes, jusqu'au nombre prevu
      prochaine -= dt;
      if (prochaine <= 0 && lancees < mi.menaces) { lancerMenace(t); prochaine = mi.intervalle * hasard(0.75, 1.2); }
      for (let i = menaces.length - 1; i >= 0; i--) {
        const p = menaces[i];
        p.t += dt;
        if (p.etat === "fonce") {
          p.vers(vip.x, vip.z, p.sorte.vitesse, dt);
          if (dist(moi, p) < (enVoiture(m) ? 3.2 : 2.1)) {
            p.etat = "repousse"; p.t = 0; ecartees++;
            p.a.dire("D’accord, je m’en vais…", t, 2);
            m.ui.toast("🛡️ Écarté !", `${ecartees} gêneur(s) écarté(s)`, 1500);
          } else if (dist(vip, p) < 1.3) {
            incidents++;
            p.etat = "repousse"; p.t = 0;
            vip.a.dire(p.sorte.nom === "Agresseur" ? "Aïe ! Protégez-moi !" : "Laissez-moi passer !", t, 2.5);
            m.ui.banniere(`⚠️ Incident ${incidents}/${mi.incidentsMax}`, `Un ${p.sorte.nom.toLowerCase()} a atteint ${mi.vip.nom}.`, { duree: 2500 });
            if (incidents >= mi.incidentsMax) { finir(m, false, 0, `Trop d’incidents : ${mi.vip.nom} a annulé la sortie.`); return; }
          }
        } else {
          // il repart en courant, puis disparait
          const dx = p.x - vip.x; const dz = p.z - vip.z; const d = Math.hypot(dx, dz) || 1;
          p.vers(p.x + (dx / d) * 5, p.z + (dz / d) * 5, 4.2, dt);
          if (p.t > 3) { p.retirer(); menaces.splice(i, 1); continue; }
        }
        p.maj(dt, t);
      }
      majHud(m, `⏱️ ${chrono(reste)} · ${mi.vip.nom} à ${Math.round(dVip)} m${pres ? "" : " (il t’attend !)"} · incidents ${incidents}/${mi.incidentsMax} · arrivée à ${Math.round(dist(vip, arr))} m`);
      if (reste <= 0) finir(m, false, 0, "Temps écoulé : le rendez-vous est manqué.");
    },
    nettoyer() { vip.retirer(); for (const p of menaces) p.retirer(); menaces.length = 0; mark?.retirer(); mark = null; },
  };
}

// ---------------------------------------------------------------- un jeu dans le monde (cours, tirs, match, vie)
// (J2) plus de calque plein ecran : le monde reste visible. Un jeu de carriere s'affiche par l'affichage discret des activites du monde
// (activites-monde.js : une ligne en haut, le personnage reste en place) ; les choix sont dans une bulle pres d'un personnage (carrieres-monde.js)
// ou, pour les tirs (en attendant J3), dans une petite fenetre posee en bas. Rien ne part au serveur d'ici : la mission compte, le serveur verse.
function ouvrirJeu(m, { couleur, nom = "", emoji = "", panneau = false }) {
  const k = m.carriere;
  if (!k.monde) k.monde = creerActivitesMonde({ controles: m.controles, envoyer: null, fenetre: null });          // (Echap : voir k.echap)
  const s = k.monde.demarrer({ id: "carriere", nom, emoji, genre: "carriere", bloquer: true });
  const jeu = {
    s, el: null, bulle: null, tableau: null,
    ligne: (texte) => s.afficher(texte),
    fermer() { document.body.classList.remove("carr-jeu-actif"); jeu.bulle?.retirer(); jeu.tableau?.retirer(); jeu.el?.remove(); jeu.bulle = jeu.tableau = jeu.el = null; s.abandonner(); },
  };
  document.body.classList.add("carr-jeu-actif");          // (carrieres.css : le bandeau du mode se pose sous la ligne des activites du monde)
  if (panneau) { jeu.el = h("div", { class: "carr-jeu", style: { "--c": couleur } }); m.ui.hud.append(jeu.el); }
  return jeu;
}

// aller dans un lieu (salle de cours, terrain) avant que le jeu commence
function phaseLieu(m, mi, surArrivee) {
  const L = V.lieu(mi.lieu);
  // (fusion, 11/11) dans la ville neuve du pays : la mission se joue au lieu du meme genre de la ville neuve (stade, palais des sports, comptoir...) ;
  // un lieu qui n'existe que dans l'ancienne ville (Institut Horizon, galerie...) : on le dit
  const eq = m.vieVille?.equivalentIci?.(mi.lieu);
  const a = eq ? V.versLocal(eq.x, eq.z) : surAxe(L.entree.x, L.entree.z);
  const nom = eq ? `${L.nom.replace(/\s*\(.*\)$/, "")} (${eq.ville})` : L.nom;
  let mark = anneau(m, a.x, a.z, "#34D399");
  let arrive = false;
  guide(m, a.x, a.z, nom);
  if (!eq && villeNeuve(m)) m.ui.toast(`📍 ${mi.titre}`, `${L.nom} n’existe que dans l’ancienne ville (${NV()}), de l’autre côté du pont : la flèche t’y mène.`, 7000);
  else m.ui.toast(`📍 ${mi.titre}`, `Rends-toi à ${nom}.`, 3500);
  return {
    maj(dt, t) {
      if (arrive) return true;
      mark?.maj(t);
      majHud(m, `📍 ${nom} : ${Math.round(dist(ici(m), a))} m`);
      if (dansLieu(m, mi.lieu) || dist(ici(m), a) < C.RAYON_POINT) {
        if (enVoiture(m)) { majHud(m, "🚗 Descends de voiture (Échap ou bouton) pour commencer."); return false; }
        arrive = true; mark.retirer(); mark = null; m.vieVille?.effacerRepere(); surArrivee();
      }
      return arrive;
    },
    nettoyer() { mark?.retirer(); mark = null; },
  };
}

// ---------------------------------------------------------------- mission : cours (professeur)
// (J2) la classe est dans le monde : les eleves en demi-cercle, un tableau noir 3D derriere eux ou s'ecrit la question, et les reponses
// dans une bulle collee a l'eleve qui la pose. Le personnage reste a sa place (il faut finir le cours dans la salle : serveur).
function missionCours(m, mi) {
  let jeu = null;
  let eleves = [];
  let minuterie = 0;
  let fini = false;
  const matieres = Array.isArray(mi.matiere) ? mi.matiere : [mi.matiere];
  const demarrer = () => {
    // la classe : quelques eleves en demi-cercle devant le professeur, le tableau noir plus loin dans la meme direction
    const moi = ici(m);
    const rot = m.controles.rot;
    for (let k = 0; k < 5; k++) {
      const ang = rot + (k - 2) * 0.38;
      const e = new Pnj(m, { nom: `Élève ${k + 1}`, couleur: "#60A5FA", avatar: { tenue: choisir(["polo", "chemise", "tshirt"]), couleurTenue: choisir(["#F4F4F2", "#2D9CF6", "#F59E0B", "#10B981"]), cheveux: choisir(["court", "degrade"]) } }, moi.x + Math.sin(ang) * 3.4, moi.z + Math.cos(ang) * 3.4);
      e.rot = Math.atan2(moi.x - e.x, moi.z - e.z);
      eleves.push(e);
    }
    const M = C.MODES.prof;
    jeu = ouvrirJeu(m, { couleur: M.couleur, nom: mi.titre, emoji: "👩‍🏫" });
    const pos = m.controles.pos;
    jeu.tableau = tableauNoir(m, pos.x + Math.sin(rot) * 6.2, pos.z + Math.cos(rot) * 6.2, rot, m.controles.y || 0);
    let n = 0; let justes = 0;
    const question = () => {
      if (fini) return;
      if (n >= mi.questions) {
        fini = true;
        const ok = justes >= mi.reussite;
        for (const e of eleves) e.a.geste(ok ? "applaudit" : "rien", m.t, 2.5);
        jeu.fermer(); jeu = null;
        finir(m, ok, justes === mi.questions ? 3 : justes >= mi.reussite + 1 ? 2 : 1, `${justes} bonne(s) réponse(s) sur ${mi.questions} (il en fallait ${mi.reussite}).`);
        return;
      }
      const q = Quiz.question(choisir(matieres));
      const eleve = eleves[n % eleves.length];
      eleve.a.geste("salut", m.t, 1.5);
      eleve.a.dire("Madame, Monsieur… une question !", m.t, 2.5);
      let temps = 20;
      const entete = `Question ${n + 1}/${mi.questions}`;
      const matiere = `${Quiz.MATIERES[q.matiere]?.emoji || ""} ${Quiz.MATIERES[q.matiere]?.nom || ""}`.trim();
      jeu.tableau.dessiner({ entete: `${entete} · ${matiere} · ✅ ${justes}`, question: q.q });
      jeu.ligne(`${entete} · ✅ ${justes} · ${temps} s`);
      jeu.bulle?.retirer();
      const b = bulle(m, {
        couleur: M.couleur, ancre: "bas", entete: `Élève ${(n % eleves.length) + 1} demande`, cible: () => { const g = eleve.a.groupe.position; return { x: g.x, y: g.y + 2.3, z: g.z }; },
        choix: q.choix.map((c) => ({ texte: c })),
        surChoix: (i, bouton) => repondre(q.choix[i], i, bouton),
      });
      jeu.bulle = b;
      b.temps(`${temps} s`);
      b.focus();
      function repondre(choix, i, bouton) {
        clearInterval(minuterie);
        const bon = choix === q.reponse;
        if (bon) justes++;
        b.marquer(q.choix.indexOf(q.reponse), bon ? -1 : i);
        jeu.tableau.dessiner({ entete: `${entete} · ${matiere} · ✅ ${justes}`, question: q.q, reponses: q.choix, bonne: q.choix.indexOf(q.reponse) });
        eleve.a.dire(bon ? "Merci, c’est clair !" : "Hmm… je crois que ce n’est pas ça.", m.t, 2.2);
        if (bon) eleve.a.geste("applaudit", m.t, 1.5);
        n++;
        setTimeout(question, 1900);
      }
      minuterie = setInterval(() => {
        temps--;
        b.temps(`${Math.max(0, temps)} s`);
        jeu?.ligne(`${entete} · ✅ ${justes} · ${Math.max(0, temps)} s`);
        if (temps <= 0) repondre(null, -1, null);
      }, 1000);
    };
    question();
  };
  const lieu = phaseLieu(m, mi, demarrer);
  return {
    maj(dt, t) {
      if (!lieu.maj(dt, t)) return;
      for (const e of eleves) e.maj(dt, t);
    },
    nettoyer() { fini = true; clearInterval(minuterie); lieu.nettoyer(); jeu?.fermer(); jeu = null; for (const e of eleves) e.retirer(); eleves = []; m.controles.bloque = false; },
  };
}

// ---------------------------------------------------------------- la jauge de tir (foot et basket)
// Un curseur va et vient ; on tire quand il est dans la zone verte. `largeur` (0..1) et `vitesse` (allers-retours/s)
// font la difficulte. Rend une promesse : vrai si le tir est dans la zone.
function jauge(el, { titre, sous, largeur, vitesse, choixCote = false, gardien = 0 }) {
  return new Promise((ok) => {
    const zone = h("span", { class: "cj-zone" });
    const curseur = h("span", { class: "cj-curseur" });
    const barre = h("div", { class: "cj-jauge" }, zone, curseur);
    const message = h("p", { class: "cj-message", texte: choixCote ? "Choisis ton côté :" : "Tire quand le curseur est dans le vert !" });
    const tirer = h("button", { class: "b b-plein cj-tirer", type: "button", texte: "🎯 Tirer (Espace)" });
    const cotes = choixCote ? h("div", { class: "cj-choix cotes" }, ...[["⬅️ Gauche", 0], ["⬆️ Milieu", 1], ["➡️ Droite", 2]].map(([l, c]) => h("button", { class: "b", type: "button", texte: l, onclick: () => choisirCote(c) }))) : null;
    el.replaceChildren(h("div", { class: "cj-tete" }, h("b", { texte: titre }), sous ? h("small", { texte: sous }) : ""), message, cotes || "", barre, tirer);
    let cote = choixCote ? -1 : 1;
    let largeurZone = largeur;
    let debut = 0;
    let anim = 0;
    let fini = false;
    const placerZone = () => {
      const g = hasard(0.08, 0.92 - largeurZone);
      zone.style.left = `${(g * 100).toFixed(1)}%`;
      zone.style.width = `${(largeurZone * 100).toFixed(1)}%`;
      zone.dataset.g = String(g);
    };
    const position = () => { const u = ((performance.now() - debut) / 1000) * vitesse; const p = u % 2; return p < 1 ? p : 2 - p; };
    const boucle = () => { if (fini || !barre.isConnected) return; curseur.style.left = `${(position() * 100).toFixed(2)}%`; anim = requestAnimationFrame(boucle); };
    const demarrer = () => { placerZone(); debut = performance.now(); tirer.disabled = false; barre.classList.add("active"); boucle(); tirer.focus({ preventScroll: true }); };
    function choisirCote(c) {
      cote = c;
      for (const b of cotes.querySelectorAll("button")) b.disabled = true;
      // le gardien plonge : du bon cote (probabilite « gardien »), la zone se resserre (il faut un tir parfait)
      const plongeon = Math.random() < gardien ? c : choisir([0, 1, 2].filter((x) => x !== c));
      const lu = plongeon === c;
      if (lu) largeurZone *= 0.5;
      message.textContent = lu ? "🧤 Le gardien a lu ton tir : il faut une frappe parfaite !" : "Le gardien part de l’autre côté… frappe !";
      demarrer();
    }
    const tir = () => {
      if (fini || cote < 0 || !debut) return;
      fini = true;
      cancelAnimationFrame(anim);
      removeEventListener("keydown", touche);
      const p = position();
      const g = Number(zone.dataset.g);
      const dedans = p >= g && p <= g + largeurZone;
      tirer.disabled = true;
      barre.classList.add(dedans ? "reussi" : "rate");
      setTimeout(() => ok(dedans), 650);
    };
    // (le jeu ferme pendant la jauge : mission abandonnee) l'ecoute du clavier s'en va avec lui
    const touche = (e) => { if (!barre.isConnected) { removeEventListener("keydown", touche); return; } if (e.key === " " || e.key === "Enter") { e.preventDefault(); tir(); } };
    tirer.addEventListener("click", tir);
    tirer.disabled = true;
    addEventListener("keydown", touche);
    if (!choixCote) setTimeout(demarrer, 500);
    else cotes.querySelector("button")?.focus({ preventScroll: true });
  });
}

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

// ---------------------------------------------------------------- mission : entrainement et match (foot, basket)
function missionSport(m, mi) {
  const foot = mi.sport === "foot";
  const M = C.MODES[mi.sport];
  let el = null;
  let jeu = null;
  let annule = false;
  const largeur = (d) => Math.max(0.07, 0.32 - d * 0.3);
  const vitesse = (d) => 0.7 + d * 1.1;
  const gestes = (reussi) => m.joueur.geste?.(reussi ? (foot ? "tir" : "dunk") : "rien", m.t, 1.6);
  // (J3) le vrai tir : ballon, gardien ou arceau, la jauge donne la puissance (carrieres-tir.js). Dans une ville neuve du pays (terrain
  // different), on garde la jauge d'avant. `tirs` n'existe qu'une fois arrive au stade ou au Palais des sports.
  let tirs = null;
  const POINTS_FOOT = { "Contre-attaque !": [10, 0], "Coup franc aux 20 mètres": [11, 0], "Penalty !": [6.5, 0], "Centre au second poteau": [6.5, 3.5], "Face au gardien": [8, 1], decisif: [6.5, 0] };
  const POINTS_BASKET = { "Tir à 3 points": [0, 5.9], "Lancer franc": [0, 4.6], "Pénétration": [1.2, 2], "Dunk !": [1, 1.8], "Tir à mi-distance": [-2.2, 3.7], decisif: [0, 4.6] };
  const POSTES_BASKET = [[0, 4.6], [-3.9, 4.1], [0, 5.9], [3.9, 4.1], [-5, 1.3]];
  const POSTES_FOOT = [[8, 0], [9, -2], [8.5, 2], [10, -1.5], [9.5, 1.5], [9, 0]];
  // un tir : `lieuTir` = le moment (clef des tables ci-dessus) ou le numero du tir d'entrainement ; `gardien` : chance que le gardien soit de la partie
  const tirer = (o) => {
    if (!tirs) return jauge(el, { titre: o.titre, sous: o.sous, largeur: largeur(Math.min(0.95, o.d)), vitesse: vitesse(mi.difficulte), choixCote: foot, gardien: foot ? o.gardienLu : 0 });
    const [a, b] = typeof o.lieuTir === "number" ? (foot ? POSTES_FOOT : POSTES_BASKET)[o.lieuTir % (foot ? POSTES_FOOT : POSTES_BASKET).length] : (foot ? POINTS_FOOT : POINTS_BASKET)[o.lieuTir] || (foot ? POINTS_FOOT : POINTS_BASKET).decisif;
    // le gardien automatique de ballon.js arrete environ 63 % des frappes bien placees : sa presence redonne la chance de parade d'avant
    const present = Math.random() < Math.min(1, o.gardienLu / 0.63);
    return tirs.tirer(foot ? { el, titre: o.titre, sous: o.sous, difficulte: Math.min(0.95, o.d), gardienPresent: present, dist: a, lateral: b } : { el, titre: o.titre, sous: o.sous, difficulte: Math.min(0.95, o.d), lx: a, lz: b });
  };

  const entrainement = async () => {
    let reussis = 0;
    for (let k = 0; k < mi.tirs && !annule; k++) {
      const ok = await tirer({
        titre: `${M.emoji} ${mi.titre} · tir ${k + 1}/${mi.tirs}`, sous: `✅ ${reussis} réussi(s) · il en faut ${mi.reussite}`,
        d: mi.difficulte, gardienLu: foot ? 0.2 + mi.difficulte * 0.4 : 0, lieuTir: k,
      });
      if (annule) return;
      if (!tirs) gestes(ok);
      if (ok) reussis++;
      const verdict = ok ? (foot ? "⚽ BUT !" : "🏀 PANIER !") : "Raté…";
      const msg = el.querySelector(".cj-message"); if (msg) msg.textContent = verdict;
      jeu?.ligne(verdict);
      await pause(900);
    }
    if (annule) return;
    jeu.fermer(); jeu = null; el = null;
    finir(m, reussis >= mi.reussite, reussis === mi.tirs ? 3 : reussis > mi.reussite ? 2 : 1, `${reussis} tir(s) réussi(s) sur ${mi.tirs} (il en fallait ${mi.reussite}).`);
  };

  const match = async () => {
    let nous = 0; let eux = 0;
    // au basket, les equipes marquent aussi sans toi : un score de depart, l'adversaire un peu devant selon son niveau
    if (!foot) { nous = 60 + Math.floor(hasard(0, 8)); eux = 60 + Math.floor(mi.niveauAdverse * 1.5 * mi.moments + hasard(0, 8)); }
    const club = foot ? "Étoile de Soléra" : "Soléra Sharks";
    const tableau = () => `${club} ${nous} – ${eux} ${mi.adversaire}`;
    const MOMENTS_FOOT = [["Contre-attaque !", "Tu files seul·e vers le but."], ["Coup franc aux 20 mètres", "Le mur est en place."], ["Penalty !", "Faute sur toi dans la surface."], ["Centre au second poteau", "Reprise de volée !"], ["Face au gardien", "Un contre un."]];
    const MOMENTS_BASKET = [["Tir à 3 points", "Ballon dans le coin.", 3, 1], ["Lancer franc", "Deux lancers.", 2, 0.8], ["Pénétration", "Tu passes ton défenseur.", 2, 0.9], ["Dunk !", "Le contre-attaque est lancée.", 2, 0.7], ["Tir à mi-distance", "Le défenseur recule.", 2, 1]];
    for (let k = 0; k < mi.moments && !annule; k++) {
      // entre deux moments : le match avance (l'adversaire peut marquer, tes coequipiers aussi)
      if (foot) { if (Math.random() < mi.niveauAdverse * 0.42) eux++; if (Math.random() < 0.12) nous++; }
      else { eux += Math.floor(hasard(0, 3 + mi.niveauAdverse * 4)); nous += Math.floor(hasard(0, 4)); }
      const minute = foot ? `${Math.round(((k + 1) / (mi.moments + 1)) * 90)}e minute` : `${Math.min(4, 1 + Math.floor((k / mi.moments) * 4))}e quart-temps`;
      el.replaceChildren(h("div", { class: "cj-tete" }, h("b", { texte: tableau() }), h("small", { texte: minute })), h("p", { class: "cj-message", texte: "Le match continue…" }));
      await pause(1300);
      if (annule) return;
      const mo = foot ? choisir(MOMENTS_FOOT) : choisir(MOMENTS_BASKET);
      const d = mi.difficulte * (foot ? 1 : 1 / (mo[3] || 1));
      const ok = await tirer({ titre: `${tableau()} · ${minute}`, sous: `${mo[0]} ${mo[1]}`, d, gardienLu: foot ? 0.15 + mi.niveauAdverse * 0.35 : 0, lieuTir: mo[0] });
      if (annule) return;
      if (!tirs) gestes(ok);
      if (ok) nous += foot ? 1 : mo[2];
      const verdict = ok ? (foot ? "⚽ BUUUT !" : `🏀 +${mo[2]} !`) : foot ? "À côté…" : "Raté, rebond adverse.";
      const msg = el.querySelector(".cj-message"); if (msg) msg.textContent = verdict;
      jeu?.ligne(`${tableau()} · ${verdict}`);
      await pause(1000);
    }
    if (annule) return;
    // egalite : le moment decisif (penalty / dernier tir), jusqu'a ce que ca se decide
    let mortSubite = 0;
    while (nous === eux && !annule && mortSubite < 4) {
      mortSubite++;
      el.replaceChildren(h("div", { class: "cj-tete" }, h("b", { texte: tableau() }), h("small", { texte: foot ? "Tirs au but" : "Dernière seconde" })), h("p", { class: "cj-message", texte: "Égalité ! Tout se joue maintenant." }));
      await pause(1300);
      if (annule) return;
      const ok = await tirer({ titre: tableau(), sous: foot ? "Tir au but décisif" : "Le tir de la victoire", d: mi.difficulte, gardienLu: foot ? 0.3 : 0, lieuTir: "decisif" });
      if (annule) return;
      if (!tirs) gestes(ok);
      const eux2 = Math.random() < 0.35 + mi.niveauAdverse * 0.3;
      if (ok) nous += foot ? 1 : 2;
      if (eux2) eux += foot ? 1 : 2;
    }
    if (annule) return;
    jeu.fermer(); jeu = null; el = null;
    const ecart = nous - eux;
    finir(m, ecart > 0, ecart >= (foot ? 3 : 10) ? 3 : ecart >= (foot ? 2 : 5) ? 2 : 1, `Score final : ${tableau()}.`);
  };

  const lieu = phaseLieu(m, mi, () => { jeu = ouvrirJeu(m, { couleur: M.couleur, nom: mi.titre, emoji: M.emoji, panneau: true }); el = jeu.el;
    tirs = creerTirs(m, { sport: mi.sport, Pnj, ici, V, enVilleNeuve: villeNeuve(m) });
    (mi.type === "match" ? match : entrainement)().catch((e) => { console.error("carriere sport", e); }); });
  return {
    maj(dt, t) { lieu.maj(dt, t); tirs?.maj(dt, t); },
    nettoyer() { annule = true; lieu.nettoyer(); tirs?.nettoyer(); tirs = null; jeu?.fermer(); jeu = null; el = null; m.controles.bloque = false; },
  };
}

// ---------------------------------------------------------------- mission : service (les metiers de quartier)
// Des clients arrivent l'un apres l'autre pres du comptoir ; on va vers chacun (on le touche) avant que sa patience ne s'epuise.
function missionService(m, mi) {
  const clients = [];
  let servis = 0; let perdus = 0; let lances = 0; let prochain = 1.2;
  const lieu = phaseLieu(m, mi, () => m.ui.toast("🧾 Les clients arrivent !", "Va vers chacun avant qu’il ne s’impatiente.", 3000));
  const arrivee = (t) => {
    const moi = ici(m);
    const ang = hasard(0, Math.PI * 2);
    // (ville neuve : pas de rues de l'ancienne ville ici, les clients arrivent autour du comptoir)
    const bx = moi.x + Math.sin(ang) * hasard(5, 9); const bz = moi.z + Math.cos(ang) * hasard(5, 9);
    const a = villeNeuve(m) ? { x: bx, z: bz } : surAxe(bx, bz);
    const p = new Pnj(m, { nom: `Client ${lances + 1}`, couleur: "#38BDF8", avatar: { tenue: choisir(["tshirt", "polo", "chemise", "boubou", "robe"]), couleurTenue: choisir(["#F59E0B", "#10B981", "#EF4444", "#6366F1", "#F4F4F2"]), cheveux: choisir(["court", "degrade"]) } }, a.x, a.z);
    p.etat = "attend"; p.t = 0; p.relance = false;
    p.a.dire(choisir(mi.phrases || ["Bonjour !"]), t, 3);
    clients.push(p);
    lances++;
  };
  return {
    maj(dt, t) {
      if (!lieu.maj(dt, t)) return;
      const moi = ici(m);
      prochain -= dt;
      if (prochain <= 0 && lances < mi.clients) { arrivee(t); prochain = mi.intervalle * hasard(0.8, 1.2); }
      let presse = Infinity;
      for (let i = clients.length - 1; i >= 0; i--) {
        const p = clients[i];
        p.t += dt;
        if (p.etat === "attend") {
          p.v = 0;
          p.regarder(moi.x, moi.z, dt);
          presse = Math.min(presse, mi.patience - p.t);
          if (dist(moi, p) < 2) { p.etat = "part"; p.t = 0; servis++; p.a.dire(choisir(["Merci, à bientôt !", "Parfait, merci !", "Super service !"]), t, 2); p.a.geste("salut", t, 1.5); }
          else if (p.t > mi.patience) { p.etat = "part"; p.t = 0; perdus++; p.a.dire("Trop long ! Je vais ailleurs.", t, 2.2); p.a.geste("grimace-colere", t, 2); }
          else if (!p.relance && p.t > mi.patience * 0.6) { p.relance = true; p.a.dire("Alors, ça vient ?", t, 2); }
        } else {
          const dx = p.x - moi.x; const dz = p.z - moi.z; const d = Math.hypot(dx, dz) || 1;
          p.vers(p.x + (dx / d) * 4, p.z + (dz / d) * 4, 1.8, dt);
          if (p.t > 3) { p.retirer(); clients.splice(i, 1); continue; }
        }
        p.maj(dt, t);
      }
      majHud(m, `🧾 Servis ${servis} · perdus ${perdus} · ${lances}/${mi.clients} clients${presse < Infinity ? ` · ⏳ le plus pressé : ${Math.ceil(presse)} s` : ""}`);
      if (perdus > mi.clients - mi.reussite) { finir(m, false, 0, `${perdus} client(s) perdu(s) : le patron n’est pas content.`); return; }
      if (lances >= mi.clients && !clients.some((p) => p.etat === "attend")) finir(m, servis >= mi.reussite, perdus === 0 ? 3 : servis > mi.reussite ? 2 : 1, `${servis} client(s) servi(s) sur ${mi.clients}.`);
    },
    nettoyer() { lieu.nettoyer(); for (const p of clients) p.retirer(); clients.length = 0; },
  };
}

// ---------------------------------------------------------------- la vie de la carriere : rencontre, mariage, famille
const QUESTIONS_RDV = [
  ["Alors, qu’est-ce qui te plaît dans ton métier ?", [["Rendre les gens heureux, c’est ma fierté.", 1], ["L’argent, surtout.", -1], ["Bof, je fais ça en attendant.", 0]]],
  ["Et le week-end, tu fais quoi ?", [["Plage et grillades avec les amis !", 1], ["Je travaille encore…", 0], ["Je dors toute la journée.", 0]]],
  ["Tu m’emmènes danser au maquis, un de ces jours ?", [["Avec plaisir, dès samedi !", 1], ["Je ne danse pas, désolé·e.", 0], ["Seulement si c’est toi qui paies.", -1]]],
  ["C’est quoi ton plus grand rêve ?", [["Fonder une famille et réussir ma carrière.", 1], ["Être célèbre, peu importe comment.", -1], ["Je n’y ai jamais pensé.", 0]]],
];

function evenementVie(m, ev) {
  const k = m.carriere;
  if (!k?.actif || k.mission) return;
  const M = C.MODES[k.mode];
  const p = m.carriereVue?.modes?.[k.mode];
  fermerTout(m);
  if (ev.id === "famille") {
    const noms = C.PRENOMS_ENFANT.map((n, i) => [n, i]).sort(() => Math.random() - 0.5).slice(0, 4);
    montrerCarte(m, {
      couleur: "#DB2777", sur: `${M.emoji} TA VIE`, titre: `👶 ${ev.titre}`, texte: `${ev.recit} (avec ${C.PRENOMS_PARTENAIRE[p.vie.conjoint]})`,
      boutons: [["Plus tard", () => ouvrirCarrieres(m)], ...noms.map(([n, i]) => [n, () => {
        envoyer(m, { action: "carriere-vie", mode: k.mode, evenement: "famille", choix: i });
        m.joueur.geste?.("coeur", m.t, 2.5);
        transition({ sur: "TA FAMILLE S’AGRANDIT", titre: `👶 Bienvenue, ${n} !`, texte: `${C.PRENOMS_PARTENAIRE[p.vie.conjoint]} et toi êtes les parents les plus heureux de Soléra.`, couleur: "#DB2777", duree: 4500 });
      }, true])],
    });
    return;
  }
  // rencontre : on choisit qui l'on rencontre (trois prenoms de la liste) ; mariage : avec son ou sa partenaire
  const candidats = C.PRENOMS_PARTENAIRE.map((n, i) => [n, i]).sort(() => Math.random() - 0.5).slice(0, 3);
  const partir = (choix) => lancerVie(m, ev, choix);
  montrerCarte(m, {
    couleur: "#DB2777", sur: `${M.emoji} TA VIE`, titre: `${ev.id === "rencontre" ? "❤️" : "💍"} ${ev.titre}`, texte: ev.recit,
    lignes: [ev.id === "rencontre" ? "Avec qui as-tu rendez-vous ?" : `${C.PRENOMS_PARTENAIRE[p.vie.conjoint]} t’attend.`],
    boutons: ev.id === "rencontre"
      ? [["Plus tard", () => ouvrirCarrieres(m)], ...candidats.map(([n, i]) => [n, () => partir(i), true])]
      : [["Plus tard", () => ouvrirCarrieres(m)], ["J’y vais 💍", () => partir(p.vie.conjoint), true]],
  });
}

function lancerVie(m, ev, choix) {
  const k = m.carriere;
  if (!k?.actif || k.mission) return;
  const nom = C.PRENOMS_PARTENAIRE[choix];
  const mi = { titre: ev.titre, lieu: ev.lieu, objectif: ev.id === "rencontre" ? `Rendez-vous avec ${nom} à ${V.lieu(ev.lieu).nom}` : `Ton mariage avec ${nom}, ${V.lieu(ev.lieu).nom}`, dureeMin: ev.id === "rencontre" ? C.RENDEZ_VOUS_MIN : C.MARIAGE_MIN };
  envoyer(m, { action: "carriere-vie-debut", mode: k.mode, evenement: ev.id });
  k.debut = performance.now();
  k.mission = { vie: true, ev, choix, mi, maj() {}, nettoyer() {} };
  Object.assign(k.mission, (ev.id === "rencontre" ? vieRencontre : vieMariage)(m, mi, nom, choix));
  majHud(m, "");
}

// la fin d'un moment de vie : comme une mission (duree minimale, puis le serveur), avec sa carte
async function finirVie(m, ok, choix, recap) {
  const k = m.carriere;
  if (!k?.mission?.vie || k.fin) return;
  const { ev, mi } = k.mission;
  k.fin = true;
  k.mission.nettoyer();
  m.vieVille?.effacerRepere();
  m.controles.bloque = false;
  const reste = mi.dureeMin + 400 - (performance.now() - k.debut);
  if (ok && reste > 0) { majHud(m, "⏳ …"); await new Promise((r) => setTimeout(r, reste)); }
  if (m.carriere !== k) return;
  k.mission = null;
  k.fin = false;
  if (ok) envoyer(m, { action: "carriere-vie", mode: k.mode, evenement: ev.id, choix });
  else envoyer(m, { action: "carriere-abandon" });
  majHud(m);
  const nom = C.PRENOMS_PARTENAIRE[choix] || "";
  if (ok && ev.id === "mariage") await transition({ sur: "JUST MARRIED", titre: `💍 ${nom} et toi`, texte: "Félicitations ! Tu peux afficher le titre « Marié·e » à côté de ton pseudo (appli Carrières, Mes titres).", couleur: "#DB2777", duree: 5000 });
  montrerCarte(m, {
    couleur: ok ? "#DB2777" : "#7F1D1D", sur: `${C.MODES[k.mode].emoji} TA VIE`,
    titre: ok ? (ev.id === "rencontre" ? `❤️ Tu es en couple avec ${nom} !` : `💍 Marié·e à ${nom} !`) : "💔 Pas cette fois…",
    texte: recap,
    boutons: [["📋 Ma carrière", () => ouvrirCarrieres(m), true]],
  });
}

// (J2) la rencontre et le mariage se jouent sur place : le partenaire parle (bulle de dialogue du personnage) et les choix sont dans une
// bulle collee a lui, le monde reste visible. Les choix envoyes au serveur (finirVie) sont les memes qu'avant.
const surTete = (p) => () => { const g = p.a.groupe.position; return { x: g.x, y: g.y + 2.3, z: g.z }; };

function vieRencontre(m, mi, nom, choix) {
  let jeu = null; let partenaire = null; let fini = false;
  const demarrer = () => {
    const moi = ici(m);
    const rot = m.controles.rot;
    partenaire = new Pnj(m, { nom, badge: "Rendez-vous", couleur: "#F472B6", avatar: { tenue: choisir(["robe", "chemise", "veste"]), couleurTenue: choisir(["#DB2777", "#7C3AED", "#F59E0B", "#0EA5E9"]), cheveux: choisir(["court", "degrade"]), accessoire: "boucles" } }, moi.x + Math.sin(rot) * 1.8, moi.z + Math.cos(rot) * 1.8);
    partenaire.rot = Math.atan2(moi.x - partenaire.x, moi.z - partenaire.z);
    partenaire.a.geste("salut", m.t, 2);
    jeu = ouvrirJeu(m, { couleur: "#DB2777", nom: `Rendez-vous avec ${nom}`, emoji: "❤️" });
    const questions = QUESTIONS_RDV.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    let n = 0; let score = 0;
    const coeurs = () => `${"💗".repeat(Math.max(0, score))}${"🤍".repeat(Math.max(0, 3 - Math.max(0, score)))}`;
    const suivante = () => {
      if (fini) return;
      jeu.bulle?.retirer(); jeu.bulle = null;
      if (n >= questions.length) {
        fini = true;
        const ok = score >= 2;
        partenaire.a.geste(ok ? "coeur" : "rien", m.t, 3);
        partenaire.a.dire(ok ? "J’ai passé une super soirée… on se revoit ?" : "C’était sympa, mais… restons amis.", m.t, 4);
        jeu.fermer(); jeu = null;
        finirVie(m, ok, choix, ok ? `${nom} a le coup de foudre. Une belle histoire commence.` : `${nom} n’a pas été convaincu·e. Retente ta chance quand tu veux.`);
        return;
      }
      const [q, reponses] = questions[n];
      partenaire.a.dire(q, m.t, 4);
      jeu.ligne(`❤️ ${nom} · ${coeurs()} · question ${n + 1}/${questions.length}`);
      const melange = reponses.slice().sort(() => Math.random() - 0.5);
      const b = bulle(m, {
        couleur: "#DB2777", entete: `❤️ ${nom} · ${coeurs()}`, texte: `« ${q} »`, cible: surTete(partenaire),
        choix: melange.map(([r]) => ({ texte: r })),
        surChoix: (i) => {
          const pts = melange[i][1];
          score += pts;
          b.marquer(melange.findIndex(([, p2]) => p2 > 0), pts > 0 ? -1 : i);
          partenaire.a.dire(pts > 0 ? "J’adore !" : pts < 0 ? "Ah… d’accord." : "Hmm, je vois.", m.t, 2);
          if (pts > 0) partenaire.a.geste("rire", m.t, 1.5);
          n++;
          setTimeout(suivante, 1700);
        },
      });
      jeu.bulle = b;
      b.focus();
    };
    suivante();
  };
  const lieu = phaseLieu(m, mi, demarrer);
  return {
    maj(dt, t) { if (lieu.maj(dt, t)) partenaire?.maj(dt, t); },
    nettoyer() { fini = true; lieu.nettoyer(); jeu?.fermer(); jeu = null; partenaire?.retirer(); partenaire = null; m.controles.bloque = false; },
  };
}

function vieMariage(m, mi, nom) {
  let jeu = null; let gens = [];
  const demarrer = () => {
    const moi = ici(m);
    const rot = m.controles.rot;
    const conjoint = new Pnj(m, { nom, badge: "💍", couleur: "#F472B6", avatar: { tenue: choisir(["robe", "costume"]), couleurTenue: "#F4F4F2", couleur2: "#F4F4F2", bas: "#F4F4F2" } }, moi.x + Math.sin(rot + 0.5) * 1.4, moi.z + Math.cos(rot + 0.5) * 1.4);
    conjoint.rot = rot + Math.PI;
    gens.push(conjoint);
    for (let i = 0; i < 6; i++) {
      const ang = rot + (i - 2.5) * 0.4;
      const g = new Pnj(m, { nom: i < 2 ? "Famille" : "Invité·e", couleur: "#FDE68A", avatar: { tenue: choisir(["boubou", "costume", "robe", "chemise"]), couleurTenue: choisir(["#B45309", "#7C3AED", "#0F766E", "#BE123C"]) } }, moi.x + Math.sin(ang) * 5, moi.z + Math.cos(ang) * 5);
      g.rot = Math.atan2(moi.x - g.x, moi.z - g.z);
      gens.push(g);
    }
    jeu = ouvrirJeu(m, { couleur: "#DB2777", nom: "Le mariage", emoji: "💍" });
    jeu.ligne(`💍 Le mariage · ${nom}`);
    conjoint.a.dire(`${nom} : veux-tu m’épouser ?`, m.t, 5);
    const b = bulle(m, {
      couleur: "#DB2777", entete: "💍 Le mariage", texte: `L’officier : « Acceptez-vous de prendre ${nom} pour époux·se ? »`, cible: surTete(conjoint),
      choix: [{ texte: "Oui, je le veux 💍" }, { texte: "Pas encore…" }],
      surChoix: (i) => {
        b.marquer(i === 0 ? 0 : -1);
        if (i === 1) { jeu.fermer(); jeu = null; finirVie(m, false, -1, "Le mariage est reporté. Prends ton temps."); return; }
        for (const g of gens) g.a.geste(g === conjoint ? "coeur" : "applaudit", m.t, 3);
        conjoint.a.dire("Oui, je le veux !", m.t, 3);
        m.joueur.geste?.("coeur", m.t, 3);
        setTimeout(() => { jeu?.fermer(); jeu = null; finirVie(m, true, m.carriere?.mission?.choix, `Toute la famille applaudit. ${nom} et toi êtes unis pour la vie.`); }, 2500);
      },
    });
    jeu.bulle = b;
    b.focus();
  };
  const lieu = phaseLieu(m, mi, demarrer);
  return {
    maj(dt, t) { if (lieu.maj(dt, t)) for (const g of gens) g.maj(dt, t); },
    nettoyer() { lieu.nettoyer(); jeu?.fermer(); jeu = null; for (const g of gens) g.retirer(); gens = []; m.controles.bloque = false; },
  };
}
