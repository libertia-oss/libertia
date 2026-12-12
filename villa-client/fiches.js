// Les tutoriels courts et les fiches d'evenement des activites.
//  - tuto(m, cle) : 3 a 5 ecrans avec les touches du clavier, de la manette ET du tactile (le joueur peut passer de
//    l'un a l'autre : « Clavier / Manette / Tactile »). Il s'ouvre tout seul la PREMIERE fois seulement
//    (tutoSiPremier), se saute avec « Passer », et se rouvre depuis la fiche ou l'aide. Memorise par joueur.
//  - fiche(m, cle, lancer) : la carte qui s'ouvre avant une activite competitive (skate, course, defi de tirs, match de
//    foot) : regles, touches, meilleur score. « Jouer » lance l'activite ; « Ne plus afficher » la saute ensuite.
// Tout est du DOM tout simple (pas de 3D ni d'image) : leger sur telephone. Les marques « vu » et les records sont
// gardes dans le navigateur, par joueur (cle avec l'identifiant du compte) : un autre joueur sur le meme appareil
// retrouve son propre tutoriel.
import { h } from "./interface.js";

const GENRES = [["clavier", "⌨️ Clavier"], ["manette", "🎮 Manette"], ["tactile", "👆 Tactile"]];

// ce que le joueur utilise en ce moment (la manette gagne des qu'elle est branchee)
export function entree(m) {
  return m.controles?.manette?.active ? "manette" : m.telephone ? "tactile" : "clavier";
}

const cle = (m, type, nom) => `villa-${type}-${nom}-${m.moi?.id ?? "x"}`;
function lire(k) { try { return localStorage.getItem(k); } catch { return null; } }
function ecrire(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* stockage indisponible */ } }

// ------------------------------------------------------------------ les tutoriels
// etape : [emoji, titre, texte] ; le texte est une phrase pour tous, ou { clavier, manette, tactile }.
export const TUTOS = {
  skate: {
    titre: "Skate : le b.a.-ba",
    etapes: [
      ["🛹", "Prendre le skate", {
        clavier: "Approchez-vous d’un skate au skatepark et appuyez sur E (ou cliquez dessus). Roulez avec ZQSD ou les flèches.",
        manette: "Approchez-vous d’un skate et appuyez sur X. Le stick gauche fait rouler la planche.",
        tactile: "Touchez un skate au skatepark. Le joystick, en bas à gauche, fait rouler la planche.",
      }],
      ["⤒", "L’ollie et les rampes", {
        clavier: "Espace : ollie. Les bosses, le tremplin et les quarters (rampes) vous envoient en l’air.",
        manette: "A : ollie. Les bosses, le tremplin et les quarters (rampes) vous envoient en l’air.",
        tactile: "Le bouton ⤒ : ollie. Les bosses, le tremplin et les quarters (rampes) vous envoient en l’air.",
      }],
      ["🌀", "Les figures en l’air", {
        clavier: "En l’air : J kickflip · K pop shove-it · L (maintenu) grab. ← → font tourner : 180, 360, 540…",
        manette: "En l’air : le stick gauche ou droit fait tourner (180, 360…). Kickflip, shove-it et grab se jouent au clavier ou sur un écran tactile.",
        tactile: "En l’air : « Flip », « Shove » et « Grab » (maintenez). Le joystick à gauche ou à droite fait tourner : 180, 360, 540…",
      }],
      ["🏆", "Combos et score", "Retombez bien droit : un combo, ce sont toutes vos figures depuis le dernier contact propre avec le sol, multipliées par leur nombre. Une figure pas finie ou une réception de travers = chute, le combo est perdu. Sur le rail, retombez dans son axe pour un grind. Rendez le skate pour envoyer votre score au classement."],
    ],
  },
  conduite: {
    titre: "Conduite : le b.a.-ba",
    etapes: [
      ["🚗", "Monter à bord", {
        clavier: "Approchez-vous d’un véhicule et appuyez sur E (ou cliquez dessus). Pas de voiture ? Rappelez la vôtre depuis le Garage du téléphone.",
        manette: "Approchez-vous d’un véhicule et appuyez sur X. Pas de voiture ? Rappelez la vôtre depuis le Garage du téléphone.",
        tactile: "Touchez le véhicule pour monter. Pas de voiture ? Rappelez la vôtre depuis le Garage du téléphone 📱.",
      }],
      ["⚙️", "Accélérer et freiner", {
        clavier: "Z ou ↑ : accélérer · S ou ↓ : freiner, puis marche arrière.",
        manette: "Gâchette droite : accélérer · gâchette gauche : freiner, puis marche arrière.",
        tactile: "Les boutons de gaz et de frein sont sur la droite de l’écran.",
      }],
      ["🧭", "Tourner et déraper", {
        clavier: "Q / D ou ← → : tourner · Espace : frein à main pour déraper dans les virages.",
        manette: "Stick gauche : tourner · A : frein à main pour déraper dans les virages.",
        tactile: "Le joystick tourne le volant, il revient tout seul au centre quand vous le lâchez.",
      }],
      ["🎥", "Vue, klaxon, descendre", {
        clavier: "C : changer de vue (poursuite, capot, habitacle…) · H : klaxon · E : descendre. Une voiture non condamnée peut être volée : verrouillez-la.",
        manette: "Les boutons 🎥 et 📯 de l’écran changent la vue et klaxonnent · B : descendre. Une voiture non condamnée peut être volée.",
        tactile: "🎥 change la vue · 📯 klaxonne · « Descendre » vous fait sortir. Une voiture non condamnée peut être volée : verrouillez-la.",
      }],
    ],
  },
  foot: {
    titre: "Mini-foot : le b.a.-ba",
    etapes: [
      ["⚽", "Le ballon colle au pied", {
        clavier: "Passez sur le ballon : il se colle à votre pied. Courez avec lui, changez de direction avec ZQSD. R : feinte · T (maintenu) : protéger le ballon.",
        manette: "Passez sur le ballon : il se colle à votre pied. Stick gauche pour diriger, RT pour sprinter. RB (ou R3) : feinte du côté où pousse le stick · LT (maintenu) : protéger le ballon.",
        tactile: "Passez sur le ballon : il se colle à votre pied. Courez avec lui au joystick. « Feinte » déstabilise, « Protéger » cache le ballon.",
      }],
      ["🎯", "Passer", {
        clavier: "F : passe guidée vers le coéquipier visé (anneau jaune) · G : passe en profondeur · L : lob, ou centre depuis un côté. Appuyez avant que le ballon arrive : il repart en une touche.",
        manette: "Comme dans les grands jeux de foot : A passe guidée (anneau jaune) · Y profondeur · X lob, ou centre depuis un côté. Appuyez avant que le ballon arrive : il repart en une touche. (Menu ⚽ : « Manette classique » pour l’ancienne disposition.)",
        tactile: "Poussez le joystick vers un coéquipier puis « Passe » (anneau jaune). « Profond. » : passe en profondeur · « Lob » : passe lobée ou centre.",
      }],
      ["💥", "Tirer", {
        clavier: "Espace maintenu : tir ; relâchez dans le cadre blanc de la jauge pour une frappe parfaite. B maintenu : tir placé (enroulé, précis). Q ou D pendant la frappe : effet.",
        manette: "B maintenu : tir ; relâchez dans le cadre blanc de la jauge pour une frappe parfaite. RB + B : tir placé (enroulé, précis). Le stick de côté pendant la frappe donne de l’effet.",
        tactile: "« Tir » : maintenez, relâchez dans le cadre blanc de la jauge pour une frappe parfaite. « Tir placé » 🎯 : enroulé et précis. Le joystick de côté donne de l’effet.",
      }],
      ["🛡️", "Défendre", {
        clavier: "Sans ballon : Espace = tacle · C = tacle glissé (jamais par derrière : c’est faute) · X = presser (sprint). V change la vue.",
        manette: "Sans ballon : B = tacle · X = glissé (jamais par derrière : faute) · A maintenu ou RT = presser. LB change la vue.",
        tactile: "Sans ballon : « Tacle » (près du porteur) ou « Glissé » (de loin, jamais par derrière : faute). « Presser » pour sprinter.",
      }],
      ["👥", "Jouer à plusieurs", "Le bouton ⚽ en haut ouvre le menu : choisir son équipe, le format de 1v1 à 5v5, le tirage au sort, puis « ▶ Match (5 min) ». Seul, le « Défi de tirs » donne 10 tirs et un score au classement."],
    ],
  },
  telephone: {
    titre: "Votre téléphone",
    etapes: [
      ["📱", "Ouvrir et fermer", {
        clavier: "Le bouton 📱 en haut de l’écran l’ouvre. Échap (à l’accueil) ou ✕ le referme.",
        manette: "Y (ou Select) ouvre le téléphone. B ou ✕ le referme.",
        tactile: "Le bouton 📱 en haut de l’écran l’ouvre. ✕ le referme. Sur petit écran, il prend toute la place.",
      }],
      ["🖐️", "Se déplacer dedans", {
        clavier: "Cliquez sur une appli pour l’ouvrir. PageHaut / PageBas : changer de page · Échap ou « ‹ » : retour · Début ou « ● Accueil » : accueil.",
        manette: "Croix ou stick pour naviguer, A pour ouvrir une appli, B pour revenir en arrière.",
        tactile: "Touchez une appli pour l’ouvrir. Glissez à gauche ou à droite pour changer de page, depuis le bord gauche pour revenir, vers le haut depuis la barre du bas pour l’accueil.",
      }],
      ["💬", "Appeler, écrire, photographier", "Dans le dock : Appels (vocal direct avec un joueur connecté), Messages (bulles, photos, messages vocaux), Appareil photo (zoom, selfie, mode nuit) et Carte · GPS. La Galerie garde vos photos, que vous pouvez mettre en fond d’écran."],
      ["🧰", "Tout le reste", "Banque, Missions, Emplois, Immobilier, Garage, Maison, Radio, Réglages… Les applis s’ouvrent dans l’écran du téléphone. La batterie se vide : rechargez-la dans l’appli « Recharger »."],
    ],
  },
};

export function tutoAFaire(m, nom) {
  return Boolean(TUTOS[nom]) && !lire(cle(m, "tuto", nom));
}

// Ouvre le tutoriel (a la demande, ou la premiere fois) ; surFin est appele quand il se ferme (vu ou passe).
export function tuto(m, nom, surFin) {
  const T = TUTOS[nom];
  if (!T) { surFin?.(); return; }
  let i = 0;
  let genre = entree(m);
  const corps = h("div", { class: "tuto" });
  const dessiner = () => {
    const [emoji, titre, texte] = T.etapes[i];
    const fin = i === T.etapes.length - 1;
    const phrase = typeof texte === "string" ? texte : texte[genre] || texte.clavier;
    corps.replaceChildren(
      h("div", { class: "tuto-emoji", "aria-hidden": "true", texte: emoji }),
      h("h3", { texte: titre }),
      typeof texte === "string" ? "" : h("div", { class: "rangee tuto-genres", role: "group", "aria-label": "Touches pour" },
        ...GENRES.map(([g, nomGenre]) => h("button", { class: `b petit${g === genre ? " actif" : ""}`, type: "button", "aria-pressed": String(g === genre), texte: nomGenre, onclick: () => { genre = g; dessiner(); } }))),
      h("p", { texte: phrase }),
      h("div", { class: "tuto-points", "aria-label": `Étape ${i + 1} sur ${T.etapes.length}` }, ...T.etapes.map((_, k) => h("i", { class: k === i ? "actif" : null }))),
      h("div", { class: "rangee" },
        fin ? "" : h("button", { class: "b", type: "button", texte: "Passer", onclick: () => m.ui.fermerPanneau() }),
        i > 0 ? h("button", { class: "b", type: "button", texte: "Précédent", onclick: () => { i--; dessiner(); } }) : "",
        h("button", { class: "b b-plein", type: "button", texte: fin ? "C’est parti !" : "Suivant", onclick: () => { if (fin) m.ui.fermerPanneau(); else { i++; dessiner(); } } })));
  };
  m.ui.ouvrirPanneau(T.titre, corps, { onFermer: () => { ecrire(cle(m, "tuto", nom), "1"); surFin?.(); } });
  dessiner();
}

// Le tutoriel de la premiere fois seulement (ne fait rien si le joueur l'a deja vu ou si un panneau est ouvert).
// Rend vrai s'il s'est ouvert.
export function tutoSiPremier(m, nom, surFin) {
  if (!tutoAFaire(m, nom) || m.ui.panneauOuvert) return false;
  tuto(m, nom, surFin);
  return true;
}

// ------------------------------------------------------------------ les records (gardes sur l'appareil, par joueur)
export function noterRecord(m, jeu, valeur) {
  if (!Number.isFinite(Number(valeur))) return;
  ecrire(cle(m, "record", jeu), String(valeur));
}
const lireRecord = (m, jeu) => { const v = lire(cle(m, "record", jeu)); return v === null ? null : Number(v); };

const temps = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}.${String(Math.round(ms % 1000)).padStart(3, "0")}`;
const nombre = (v) => `${Number(v).toLocaleString("fr-FR")} points`;

// ------------------------------------------------------------------ les fiches d'evenement
// jeu : le nom du score sur le site (pour le meilleur score) ; touches : une liste par appareil.
export const FICHES = {
  skate: {
    emoji: "🛹", titre: "Session skate", sous: "Figures, combos et grinds", jeu: "skate", format: nombre, tuto: "skate",
    regles: ["Enchaînez les figures sans toucher le sol : chaque figure s’ajoute au combo, multiplié par leur nombre.", "Une figure pas finie ou une réception de travers fait chuter : le combo est perdu.", "Rendez le skate pour envoyer votre score au classement."],
    touches: {
      clavier: [["Espace", "ollie"], ["J · K · L", "kickflip · shove-it · grab"], ["← →", "tourner en l’air"]],
      manette: [["A", "ollie"], ["Stick", "rouler · tourner en l’air"]],
      tactile: [["⤒", "ollie"], ["Flip · Shove · Grab", "figures en l’air"], ["Joystick", "rouler · tourner"]],
    },
  },
  "course-voiture": {
    emoji: "🏁", titre: "Contre-la-montre", sous: "Circuit · 3 tours", jeu: "course-voiture", format: temps, meilleurPetit: true,
    regles: ["Trois tours de circuit, seul contre le chrono.", "Le départ est donné après un décompte de quelques secondes.", "Votre temps total part au classement ; le plus petit gagne."],
    touches: {
      clavier: [["Z · S", "gaz · frein et marche arrière"], ["Q · D", "tourner"], ["Espace", "frein à main"]],
      manette: [["Gâchettes", "gaz · frein"], ["Stick gauche", "tourner"], ["A", "frein à main"]],
      tactile: [["Boutons droite", "gaz · frein"], ["Joystick", "tourner"]],
    },
  },
  "course-multi": {
    emoji: "🏁", titre: "Course à plusieurs", sous: "Circuit · 3 tours · vrais pilotes", jeu: "course-voiture", format: temps, meilleurPetit: true,
    regles: ["Inscrivez-vous : 15 secondes d’attente pour que d’autres pilotes arrivent.", "Départ aux feux, trois tours, classement à l’arrivée.", "Les véhicules se traversent : pas d’accrochage injuste."],
    touches: {
      clavier: [["Z · S", "gaz · frein et marche arrière"], ["Q · D", "tourner"], ["Espace", "frein à main"]],
      manette: [["Gâchettes", "gaz · frein"], ["Stick gauche", "tourner"], ["A", "frein à main"]],
      tactile: [["Boutons droite", "gaz · frein"], ["Joystick", "tourner"]],
    },
  },
  "defi-foot": {
    emoji: "🎯", titre: "Défi de tirs", sous: "10 tirs · seul", jeu: "foot", format: nombre, tuto: "foot",
    regles: ["Dix tirs depuis plusieurs postes : un but vaut 1 point, une lucarne 3 points.", "Maintenez pour armer le tir : plus longtemps, plus haut.", "Le score maximal est de 30 points."],
    touches: {
      clavier: [["Souris", "viser"], ["Espace maintenu", "tirer (plus long = plus haut)"]],
      manette: [["Stick", "viser"], ["A maintenu", "tirer"]],
      tactile: [["Glisser", "viser"], ["Maintenir le bouton", "tirer"]],
    },
  },
  "match-foot": {
    emoji: "⚽", titre: "Match de mini-foot", sous: "5 minutes · de 1v1 à 5v5", jeu: null, tuto: "foot",
    regles: ["Les joueurs sur le terrain sont répartis en deux équipes ; le coup d’envoi est donné quelques secondes après le lancement.", "Le match dure 5 minutes ; la meilleure équipe gagne, sinon c’est nul.", "Les victoires du mois comptent au classement de la saison."],
    touches: {
      clavier: [["Espace", "tir (maintenu) · tacle sans ballon"], ["F · G · L", "passe · profondeur · lob"], ["R · T", "feinte · protéger"]],
      manette: [["A", "tir · tacle"], ["B · X · Y", "passe · profondeur · lob"], ["RB · LT", "feinte · protéger"]],
      tactile: [["Tir", "maintenir puis relâcher"], ["Passe · Profond. · Lob", "passes"], ["Tacle · Glissé · Presser", "défense"]],
    },
  },
};

// La fiche se saute si le joueur l'a demande (« Ne plus afficher »).
export function ficheMasquee(m, nom) { return Boolean(lire(cle(m, "fiche", nom))); }

// Ouvre la fiche puis lance l'activite avec « Jouer ». Ne fait rien d'autre : l'activite reste decidee par l'appelant.
export function fiche(m, nom, lancer, { jeu } = {}) {
  const F = { ...FICHES[nom], ...(jeu ? { jeu } : {}) };
  if (!FICHES[nom] || ficheMasquee(m, nom) || m.ui.panneauOuvert) { lancer(); return; }
  let genre = entree(m);
  let lance = false;
  const corps = h("div", { class: "fiche" });
  const jouer = () => { if (lance) return; lance = true; m.ui.fermerPanneau(); lancer(); };
  const dessiner = () => {
    const record = F.jeu ? lireRecord(m, F.jeu) : null;
    corps.replaceChildren(
      h("div", { class: "fiche-tete" },
        h("div", { class: "tuto-emoji", "aria-hidden": "true", texte: F.emoji }),
        h("div", {}, h("h3", { texte: F.titre }), h("p", { class: "note", texte: F.sous }))),
      h("h4", { texte: "Les règles" }),
      h("ul", { class: "fiche-regles" }, ...F.regles.map((r) => h("li", { texte: r }))),
      h("h4", { texte: "Les touches" }),
      h("div", { class: "rangee tuto-genres", role: "group", "aria-label": "Touches pour" },
        ...GENRES.map(([g, nomGenre]) => h("button", { class: `b petit${g === genre ? " actif" : ""}`, type: "button", "aria-pressed": String(g === genre), texte: nomGenre, onclick: () => { genre = g; dessiner(); } }))),
      h("ul", { class: "classement" }, ...(F.touches[genre] || F.touches.clavier).map(([a, b]) => h("li", {}, h("span", { texte: a }), h("span", { texte: b })))),
      F.jeu ? h("p", { class: "fiche-record", texte: record === null ? "🏅 Meilleur score : pas encore de score. Le premier est à prendre !" : `🏅 Votre meilleur score : ${F.format(record)}` }) : "",
      h("div", { class: "rangee" },
        h("button", { class: "b b-plein", type: "button", texte: "▶ Jouer", onclick: jouer }),
        F.tuto ? h("button", { class: "b", type: "button", texte: "📘 Comment jouer", onclick: () => { lance = true; tuto(m, F.tuto, () => fiche(m, nom, lancer, { jeu })); } }) : "",
        h("button", { class: "b", type: "button", texte: "Annuler", onclick: () => { lance = true; m.ui.fermerPanneau(); } })),
      h("p", { class: "rangee" }, h("button", { class: "b petit", type: "button", texte: "Ne plus afficher cette fiche", onclick: () => { ecrire(cle(m, "fiche", nom), "1"); jouer(); } })));
  };
  m.ui.ouvrirPanneau("Fiche de l’activité", corps);
  dessiner();
}

// « Revoir les tutoriels » : le joueur retrouve tutoriels et fiches comme au premier jour.
export function reinitialiser(m) {
  for (const nom of Object.keys(TUTOS)) ecrire(cle(m, "tuto", nom), null);
  for (const nom of Object.keys(FICHES)) ecrire(cle(m, "fiche", nom), null);
}
