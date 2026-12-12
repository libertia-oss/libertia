// Les jeux de table a plusieurs : Puissance 4, Ludo, Huit americain, Quartiers de Soléra.
// Tout est arbitre par le serveur (lib/jeux/*.js) : ce module ne fait qu'afficher l'etat recu et envoyer
// des actions. Chacun ne voit que SA main (cartes).
import { nomVilleActive as NV } from "./ville-active.js";
import { ARRIVEE, caseAbsolue } from "../lib/jeux/ludo.js";
import { jouable } from "../lib/jeux/cartes.js";
import { PLATEAU, possedeGroupe } from "../lib/jeux/quartiers.js";
import { h } from "./interface.js";

let ouvert = null;     // { id, corps }
const COULEURS_JOUEURS = ["#E53E3E", "#38A169", "#D69E2E", "#3182CE"];
// la couleur d'un joueur a la table = celle de SES jetons (Puissance 4 : rouge puis jaune, comme la grille)
const COULEURS_JEU = { p4: ["#D11F1F", "#E0B000"] };
const couleurPlace = (jeu, i) => (COULEURS_JEU[jeu] || COULEURS_JOUEURS)[i] || COULEURS_JOUEURS[i];
// ce que chaque table affichait la derniere fois (pour annoncer la fin et les temps ecoules meme table fermee)
const vus = new Map();

export function ouvrirSalon(moteur, id) {
  moteur.reseau.envoyer({ t: "salon", salon: id, action: "voir" });
  const s = moteur.salons?.get(id);
  const corps = h("div", { class: "salon" }, h("p", { texte: "Chargement de la table…" }));
  ouvert = { id, corps };
  // filet : si la table ne repond pas, on redemande puis on le dit (au lieu de rester sur « Chargement » sans fin)
  setTimeout(() => { if (ouvert?.id === id && !moteur.salons?.get(id)) moteur.reseau.envoyer({ t: "salon", salon: id, action: "voir" }); }, 3000);
  setTimeout(() => { if (ouvert?.id === id && !moteur.salons?.get(id)) corps.replaceChildren(h("p", { class: "salon-erreur", role: "alert", texte: "La table ne répond pas. Fermez-la et rouvrez-la." })); }, 9000);
  moteur.ui.ouvrirPanneau(s?.nom || "Table de jeu", corps, { large: true, onFermer: () => { ouvert = null; } });
  if (s) dessiner(moteur, s);
}

export function majSalon(moteur, s) {
  // assis a cette table ? l'avatar s'assoit a cote
  const moi = moteur.moi.id;
  const assis = s.places.some((p) => p?.id === moi);
  if (assis && moteur.salonAssis !== s.id) {
    moteur.salonAssis = s.id;
    const o = moteur.monde.plan.objets.find((x) => x.table === s.id);
    // (en ville, on joue a distance : l'avatar ne part pas s'asseoir a la table de la villa)
    moteur.salonOu = null;
    if (o && !moteur.vieVille?.enVille) {
      moteur.salonOu = { x: o.x, z: o.z };
      const i = s.places.findIndex((p) => p?.id === moi);
      const a = (i / s.places.length) * Math.PI * 2 + Math.PI / 4;
      moteur.controles.teleporter(o.x + Math.cos(a) * 0.95, o.z + Math.sin(a) * 0.95, Math.atan2(o.x - (o.x + Math.cos(a)), o.z - (o.z + Math.sin(a))));
    }
  } else if (!assis && moteur.salonAssis === s.id) {
    moteur.salonAssis = null;
    moteur.salonOu = null;
  }
  annoncer(moteur, s, assis);
  if (ouvert?.id === s.id) dessiner(moteur, s);
}

// la fin de partie et les temps ecoules sont annonces aux DEUX joueurs, table ouverte ou non
function annoncer(moteur, s, assis) {
  const avant = vus.get(s.id);
  const p = s.partie;
  vus.set(s.id, p ? { debut: p.debut, fin: Boolean(p.etat?.fin), avis: p.avis?.n || 0 } : null);
  if (!p || !assis || !p.joueurs.includes(moteur.moi.id)) return;
  const memePartie = avant && avant.debut === p.debut;
  if (memePartie && (p.avis?.n || 0) > avant.avis && !p.etat.fin) moteur.ui.toast("⏱️ " + p.avis.texte, "", 5000);
  if (memePartie && p.etat.fin && !avant.fin) {
    const e = p.etat.fin;
    const moi = p.joueurs.indexOf(moteur.moi.id);
    const gagne = e.gagnant === moi;
    if (memePartie && (p.avis?.n || 0) > avant.avis) moteur.ui.toast("⏱️ " + p.avis.texte, "", 5000);
    moteur.ui.toast(e.gagnant === null || e.gagnant === undefined ? "Partie nulle" : gagne ? "🏆 Victoire !" : "Défaite…", e.raison || "", 6000);
  }
  // « je vois la table » : le compte a rebours ne demarre que quand tous les joueurs ont leur table sous les yeux (une fois par partie)
  signalerPret(moteur, s);
}

function signalerPret(moteur, s) {
  const p = s.partie;
  if (!p || !p.attente || ouvert?.id !== s.id || !p.joueurs.includes(moteur.moi.id) || moteur.salonPret === `${s.id}:${p.debut}`) return;
  moteur.salonPret = `${s.id}:${p.debut}`;
  moteur.reseau.envoyer({ t: "salon", salon: s.id, action: "pret" });
}

export function erreur(moteur, m) {
  if (ouvert?.id !== m.salon) return;
  const e = ouvert.corps.querySelector(".salon-erreur");
  if (e) e.textContent = m.message;
}

const jouer = (moteur, s, coup) => moteur.reseau.envoyer({ t: "salon", salon: s.id, action: "jouer", coup });

function dessiner(moteur, s) {
  if (!ouvert) return;
  const moi = moteur.moi.id;
  const partie = s.partie;
  const e = partie?.etat;
  const monIndex = partie ? partie.joueurs.indexOf(moi) : -1;
  const maPlace = s.places.findIndex((p) => p?.id === moi);
  const enCours = e && !e.fin;
  signalerPret(moteur, s);          // (la table est a l'ecran : le compte a rebours peut demarrer)
  // les places
  const places = h("ul", { class: "places" }, ...s.places.map((p, i) => h("li", { style: { "--c": couleurPlace(s.jeu, i) } },
    h("i"), p ? h("span", { texte: `${p.nom}${p.id === moi ? " (vous)" : ""}${p.absent ? " · parti" : ""}` }) : h("span", { class: "vide", texte: "Libre" }),
    !p && maPlace < 0 && !enCours ? h("button", { class: "b", type: "button", texte: "S’asseoir", onclick: () => moteur.reseau.envoyer({ t: "salon", salon: s.id, action: "asseoir", place: i }) }) : "")));
  const actions = h("div", { class: "rangee" });
  if (maPlace >= 0 && !enCours) actions.append(h("button", { class: "b b-plein", type: "button", texte: `Commencer la partie (${s.places.filter(Boolean).length}/${s.max})`, disabled: s.places.filter(Boolean).length < s.min, onclick: () => moteur.reseau.envoyer({ t: "salon", salon: s.id, action: "commencer" }) }));
  // des places libres : un toucher appelle des joueurs (l'appel attend dans l'espace jeux de chacun)
  const libres = s.places.filter((p) => !p).length;
  if (maPlace >= 0 && !enCours && libres) {
    const dejaAppele = (moteur.appels || []).some((a) => a.moi && a.lieu === s.id);
    actions.append(h("button", {
      class: "b", type: "button", disabled: dejaAppele, texte: dejaAppele ? "📣 Appel envoyé" : "📣 Appeler des joueurs",
      onclick: () => moteur.reseau.envoyer({ t: "appel", action: "creer", jeu: s.jeu, lieu: s.id, places: libres }),
    }));
  }
  if (maPlace >= 0) actions.append(h("button", { class: "b", type: "button", texte: enCours ? "Quitter la partie" : "Se lever", onclick: () => moteur.reseau.envoyer({ t: "salon", salon: s.id, action: "lever" }) }));
  let statut = "";
  const assisN = s.places.filter(Boolean).length;
  if (!partie) statut = maPlace >= 0 ? (assisN >= s.min ? "Tout le monde est là : appuyez sur « Commencer la partie »." : `Il faut au moins ${s.min} joueurs pour commencer (${assisN} assis).`) : "Asseyez-vous pour jouer, ou regardez la partie.";
  else if (e.fin) statut = e.fin.gagnant !== null && e.fin.gagnant !== undefined ? `🏆 ${partie.noms[e.fin.gagnant]} gagne ! ${e.fin.raison}` : e.fin.raison;
  else {
    const reste = Math.max(0, Math.round((partie.echeance - Date.now()) / 1000));
    if (!partie.echeance) statut = "En attente que les joueurs voient la table… le temps démarre ensuite.";
    else statut = e.tour === monIndex ? `À vous de jouer ! (${reste} s)` : `Au tour de ${partie.noms[e.tour]} (${reste} s)`;
  }
  const jeu = h("div", { class: `jeu jeu-${s.jeu}` });
  if (e) {
    if (s.jeu === "p4") puissance4(moteur, s, e, monIndex, jeu);
    if (s.jeu === "ludo") ludo(moteur, s, e, monIndex, jeu);
    if (s.jeu === "cartes") cartes(moteur, s, e, monIndex, jeu);
    if (s.jeu === "quartiers") quartiers(moteur, s, e, monIndex, jeu, partie);
  } else {
    jeu.append(h("p", { class: "regles", texte: REGLES[s.jeu] }));
  }
  ouvert.corps.replaceChildren(places, h("p", { class: `statut${e && e.tour === monIndex && !e.fin ? " a-vous" : ""}`, texte: statut }), h("p", { class: "salon-erreur", role: "alert" }), jeu, actions);
  clearTimeout(ouvert.minuteur);
  if (enCours) ouvert.minuteur = setTimeout(() => ouvert && ouvert.id === s.id && dessiner(moteur, moteur.salons.get(s.id) || s), 1000);
}

const REGLES = {
  p4: "Puissance 4 : à tour de rôle, faites tomber un jeton dans une colonne. Le premier qui aligne 4 jetons (ligne, colonne ou diagonale) gagne.",
  ludo: "Ludo (2 à 4 joueurs) : il faut un 6 pour sortir un pion. Faites le tour du plateau et rentrez vos 4 pions au centre. Tomber sur un adversaire le renvoie à la maison ; un 6, une prise ou une arrivée font rejouer.",
  cartes: "Huit américain (2 à 4 joueurs) : posez une carte de la même couleur ou de la même valeur que le talon. Le 8 change la couleur, le 2 fait piocher deux cartes au suivant, le valet fait passer son tour, l’as change de sens. Le premier sans cartes gagne.",
  quartiers: `Les Quartiers de ${NV()} (2 à 4 joueurs) : lancez les dés, achetez des quartiers, encaissez des loyers. Toute une couleur double les loyers et permet de construire des maisons. Ruiné = éliminé ; après 30 tours, le plus riche gagne.`,
};

// ---------------------------------------------------------------- Puissance 4
function puissance4(moteur, s, e, moi, zone) {
  const grille = h("div", { class: "p4" });
  for (let c = 0; c < 7; c++) {
    const col = h("button", { class: "p4-col", type: "button", "aria-label": `Colonne ${c + 1}`, disabled: e.fin || e.tour !== moi || e.grille[c].length >= 6, onclick: () => jouer(moteur, s, { colonne: c }) });
    for (let r = 5; r >= 0; r--) {
      const j = e.grille[c][r];
      const gagnant = e.ligne?.some(([x, y]) => x === c && y === r);
      col.append(h("i", { class: `${j === 0 ? "rouge" : j === 1 ? "jaune" : ""}${gagnant ? " gagne" : ""}${e.dernier?.colonne === c && e.dernier?.rang === r ? " dernier" : ""}` }));
    }
    grille.append(col);
  }
  zone.append(grille);
}

// ---------------------------------------------------------------- Ludo : le plateau en croix 15 x 15
const CHEMIN = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7], [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14], [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8],
  [12, 8], [13, 8], [14, 8], [14, 7], [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0], [6, 0],
];
const COULOIRS = { rouge: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], vert: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], jaune: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], bleu: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]] };
const MAISONS = { rouge: [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]], vert: [[1.5, 10.5], [1.5, 12.5], [3.5, 10.5], [3.5, 12.5]], jaune: [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]], bleu: [[10.5, 1.5], [10.5, 3.5], [12.5, 1.5], [12.5, 3.5]] };
const TEINTES = { rouge: "#E53E3E", vert: "#38A169", jaune: "#D69E2E", bleu: "#3182CE" };
const SVG = "http://www.w3.org/2000/svg";
const s_ = (tag, attrs = {}) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

function positionPion(couleur, rel, i) {
  if (rel === -1) return MAISONS[couleur][i];
  if (rel === ARRIVEE) return [7 + (i % 2 ? 0.25 : -0.25), 7 + (i < 2 ? -0.25 : 0.25)];
  if (rel > 50) return COULOIRS[couleur][rel - 51];
  return CHEMIN[caseAbsolue(couleur, rel)];
}

function ludo(moteur, s, e, moi, zone) {
  const svg = s_("svg", { viewBox: "0 0 15 15", class: "ludo", role: "img", "aria-label": "Plateau de Ludo" });
  svg.append(s_("rect", { x: 0, y: 0, width: 15, height: 15, fill: "#FBF7EE", rx: 0.3 }));
  for (const [c, [r0, c0]] of Object.entries({ rouge: [0, 0], vert: [0, 9], jaune: [9, 9], bleu: [9, 0] })) {
    svg.append(s_("rect", { x: c0 + 0.1, y: r0 + 0.1, width: 5.8, height: 5.8, fill: TEINTES[c], rx: 0.4, opacity: 0.9 }));
    svg.append(s_("rect", { x: c0 + 0.9, y: r0 + 0.9, width: 4.2, height: 4.2, fill: "#FFFFFF", rx: 0.3 }));
  }
  CHEMIN.forEach(([r, c], i) => {
    const depart = { 0: "rouge", 13: "vert", 26: "jaune", 39: "bleu" }[i];
    const etoile = [8, 21, 34, 47].includes(i);
    svg.append(s_("rect", { x: c + 0.04, y: r + 0.04, width: 0.92, height: 0.92, fill: depart ? TEINTES[depart] : "#FFFFFF", stroke: "#C9C2B2", "stroke-width": 0.04 }));
    if (etoile) {
      const etoileTexte = s_("text", { x: c + 0.5, y: r + 0.72, "text-anchor": "middle", "font-size": 0.6, fill: "#9A8F78" });
      etoileTexte.textContent = "★";
      svg.append(etoileTexte);
    }
  });
  for (const [c, cases] of Object.entries(COULOIRS)) for (const [r, cc] of cases) svg.append(s_("rect", { x: cc + 0.04, y: r + 0.04, width: 0.92, height: 0.92, fill: TEINTES[c], opacity: 0.75 }));
  svg.append(s_("polygon", { points: "6,6 9,6 7.5,7.5", fill: TEINTES.vert }), s_("polygon", { points: "9,6 9,9 7.5,7.5", fill: TEINTES.jaune }),
    s_("polygon", { points: "9,9 6,9 7.5,7.5", fill: TEINTES.bleu }), s_("polygon", { points: "6,9 6,6 7.5,7.5", fill: TEINTES.rouge }));
  const jouables = e.attend === "bouger" && e.tour === moi ? mouvementsLocaux(e, moi) : [];
  e.couleurs.forEach((couleur, j) => {
    e.pions[j].forEach((rel, i) => {
      const [r, c] = positionPion(couleur, rel, i);
      const g = s_("g", { class: jouables.includes(i) && j === moi ? "pion jouable" : "pion" });
      g.append(s_("circle", { cx: c + 0.5, cy: r + 0.5, r: 0.36, fill: TEINTES[couleur], stroke: "#1A202C", "stroke-width": 0.06 }));
      g.append(s_("circle", { cx: c + 0.42, cy: r + 0.4, r: 0.1, fill: "rgba(255,255,255,0.7)" }));
      if (jouables.includes(i) && j === moi) g.addEventListener("click", () => jouer(moteur, s, { type: "bouger", pion: i }));
      svg.append(g);
    });
  });
  const de = h("div", { class: "de" }, h("b", { texte: e.de ? ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"][e.de] : "🎲" }),
    e.tour === moi && e.attend === "lancer" && !e.fin ? h("button", { class: "b b-plein", type: "button", texte: "Lancer le dé", onclick: () => jouer(moteur, s, { type: "lancer" }) }) : "",
    e.tour === moi && e.attend === "bouger" ? h("small", { texte: "Touchez un pion qui brille." }) : "",
    e.dernier?.bloque ? h("small", { texte: `Dé : ${e.dernier.de}, aucun pion ne peut bouger.` }) : "",
    e.dernier?.prises?.length ? h("small", { texte: "Prise ! Le pion adverse rentre à la maison." }) : "");
  zone.append(svg, de);
}

function mouvementsLocaux(e, j) {
  const l = [];
  e.pions[j].forEach((p, i) => { if ((p === -1 && e.de === 6) || (p >= 0 && p + e.de <= ARRIVEE)) l.push(i); });
  return l;
}

// ---------------------------------------------------------------- Huit americain
const SYMBOLES = { p: "♠", c: "♥", k: "♦", t: "♣" };
const NOMS_COULEURS = { p: "Pique", c: "Cœur", k: "Carreau", t: "Trèfle" };
const carte = (code, props = {}) => {
  const couleur = code.slice(-1);
  return h("button", { class: `carte-jeu${couleur === "c" || couleur === "k" ? " rouge" : ""}`, type: "button", ...props }, h("b", { texte: code.slice(0, -1) }), h("span", { texte: SYMBOLES[couleur] }));
};

function cartes(moteur, s, e, moi, zone) {
  const talon = e.talon[e.talon.length - 1];
  // a mon tour sans aucune carte qui va : il faut piocher (puis passer si la carte piochee ne va pas non plus)
  const aMoi = e.tour === moi && !e.fin;
  const rienNeVa = aMoi && e.main && !e.main.some((c) => jouable(e, c));
  const autres = h("div", { class: "autres" }, ...e.nombres.map((n, j) => (j === moi ? "" : h("span", { class: j === e.tour ? "tour" : "", texte: `${s.partie.noms[j]} : ${n} carte${n > 1 ? "s" : ""}` }))));
  const table = h("div", { class: "table-cartes" },
    h("div", { class: "pile" }, h("small", { texte: `Pioche (${e.pioche})` }), h("button", {
      class: `carte-jeu dos${rienNeVa && !e.aPioche ? " jouable" : ""}`, type: "button", "aria-label": "Piocher", disabled: e.tour !== moi || e.aPioche || e.fin,
      onclick: () => jouer(moteur, s, { type: "piocher" }),
    })),
    h("div", { class: "pile" }, h("small", { texte: `Couleur : ${SYMBOLES[e.couleur]} ${NOMS_COULEURS[e.couleur]}` }), talon ? carte(talon, { disabled: true }) : ""));
  const main = h("div", { class: "main" });
  if (e.main) {
    for (const c of e.main) {
      const ok = e.tour === moi && !e.fin && jouable(e, c);
      main.append(carte(c, {
        class: `carte-jeu${c.slice(-1) === "c" || c.slice(-1) === "k" ? " rouge" : ""}${ok ? " jouable" : ""}`, disabled: !ok,
        onclick: () => {
          if (c.startsWith("8")) choisirCouleur(moteur, (couleur) => jouer(moteur, s, { type: "poser", carte: c, couleur }));
          else jouer(moteur, s, { type: "poser", carte: c });
        },
      }));
    }
  }
  const boutons = h("div", { class: "rangee" });
  if (e.tour === moi && e.aPioche && !e.fin) boutons.append(h("button", { class: `b${rienNeVa ? " b-plein" : ""}`, type: "button", texte: "Passer", onclick: () => jouer(moteur, s, { type: "passer" }) }));
  const aide = rienNeVa ? h("p", { class: "aide-cartes", texte: e.aPioche ? "La carte piochée ne va pas non plus : passez votre tour." : "Aucune carte ne va sur le talon : touchez la pioche pour prendre une carte." }) : "";
  zone.append(autres, table, e.main ? h("h3", { texte: "Votre main" }) : h("p", { texte: "Vous regardez la partie (les mains restent cachées)." }), aide, main, boutons);
}

function choisirCouleur(moteur, suite) {
  const d = h("div", { class: "demande" }, h("p", { texte: "Le 8 : choisissez la couleur demandée" }),
    h("div", {}, ...Object.entries(SYMBOLES).map(([k, sym]) => h("button", { class: `b${k === "c" || k === "k" ? " rouge" : ""}`, type: "button", texte: `${sym} ${NOMS_COULEURS[k]}`, onclick: () => { d.remove(); suite(k); } }))));
  moteur.ui.hud.append(d);
}

// ---------------------------------------------------------------- Quartiers de Soléra : 28 cases en carre (8 x 8)
const TEINTES_GROUPES = { marron: "#8B5A2B", ciel: "#7DD3FC", rose: "#F472B6", orange: "#FB923C", rouge: "#EF4444", jaune: "#FACC15", vert: "#22C55E", bleu: "#2563EB" };
function caseQuartier(i) {
  // 0 = coin bas droite, puis on tourne dans le sens des aiguilles d'une montre (comme les jeux de proprietes)
  if (i <= 7) return [7, 7 - i];
  if (i <= 14) return [7 - (i - 7), 0];
  if (i <= 21) return [0, i - 14];
  return [i - 21, 7];
}

function quartiers(moteur, s, e, moi, zone, partie) {
  const plateau = h("div", { class: "quartiers" });
  PLATEAU.forEach((c, i) => {
    const [r, col] = caseQuartier(i);
    const proprio = e.proprio[i];
    const pions = e.joueurs.map((j, k) => (j.pos === i && !e.sortis.includes(k) ? h("i", { class: "pion-q", style: { background: COULEURS_JOUEURS[k] } }) : "")).filter(Boolean);
    plateau.append(h("div", {
      class: `case-q${c.groupe ? "" : " speciale"}${proprio !== undefined ? " possedee" : ""}`,
      style: { "grid-row": r + 1, "grid-column": col + 1, "--g": TEINTES_GROUPES[c.groupe] || "transparent", "--p": proprio !== undefined ? COULEURS_JOUEURS[proprio] : "transparent" },
      title: `${c.nom}${c.prix ? ` · ${c.prix}` : ""}`,
    }, h("b", { texte: c.nom }), c.prix ? h("small", { texte: `${c.prix}${e.maisons[i] ? ` · ${"🏠".repeat(e.maisons[i])}` : ""}` }) : "", h("span", { class: "pions" }, ...pions)));
  });
  const centre = h("div", { class: "centre-q" },
    h("h3", { texte: `Les Quartiers de ${NV()}` }),
    h("div", { class: "fortunes" }, ...e.joueurs.map((j, k) => h("p", { style: { color: COULEURS_JOUEURS[k] }, class: e.sortis.includes(k) ? "sorti" : "" }, h("b", { texte: partie.noms[k] }), ` · ${j.argent} F${j.prison ? " · en prison" : ""}`))),
    e.des ? h("p", { class: "des", texte: `Dés : ${e.des[0]} + ${e.des[1]}${e.double ? " (double !)" : ""}` }) : "",
    e.carte ? h("p", { class: "carte-chance", texte: `🍀 ${e.carte}` }) : "",
    h("ul", { class: "journal" }, ...e.journal.slice(-5).map((l) => h("li", { texte: l }))));
  plateau.append(centre);
  const actions = h("div", { class: "rangee" });
  if (e.tour === moi && !e.fin) {
    if (e.attend === "lancer") actions.append(h("button", { class: "b b-plein", type: "button", texte: "Lancer les dés", onclick: () => jouer(moteur, s, { type: "lancer" }) }));
    if (e.attend === "achat") {
      const c = PLATEAU[e.joueurs[moi].pos];
      actions.append(h("button", { class: "b b-plein", type: "button", texte: `Acheter ${c.nom} (${c.prix} F)`, disabled: e.joueurs[moi].argent < c.prix, onclick: () => jouer(moteur, s, { type: "acheter" }) }),
        h("button", { class: "b", type: "button", texte: "Ne pas acheter", onclick: () => jouer(moteur, s, { type: "passer" }) }));
    }
    if (e.attend === "fin" || e.attend === "lancer") {
      // construire : les quartiers d'une couleur complete
      for (const [i, p] of Object.entries(e.proprio)) {
        const c = PLATEAU[i];
        if (p === moi && c.type === "quartier" && possedeGroupe(e, moi, c.groupe) && (e.maisons[i] || 0) < 3) {
          actions.append(h("button", { class: "b", type: "button", texte: `🏠 ${c.nom} (${c.prix / 2} F)`, disabled: e.joueurs[moi].argent < c.prix / 2, onclick: () => jouer(moteur, s, { type: "construire", case: Number(i) }) }));
        }
      }
    }
    if (e.attend === "fin") actions.append(h("button", { class: "b b-plein", type: "button", texte: "Finir mon tour", onclick: () => jouer(moteur, s, { type: "terminer" }) }));
  }
  zone.append(plateau, actions);
}
