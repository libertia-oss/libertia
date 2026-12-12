// Le tutoriel rapide du premier passage : quelques cartes, « Suivant » ou « Passer ». Il s'ouvre tout seul la
// premiere fois (sur cet appareil) ; on le revoit depuis l'aide ou le menu ☰.
import { nomVilleActive as NV } from "./ville-active.js";
import { h } from "./interface.js";

const VU = "villa-tuto-vu";

export function tutorielAFaire() {
  try { return !localStorage.getItem(VU); } catch { return false; }
}

function etapes(tel) {
  return [
    ["👋", "Bienvenue dans la villa de Libertia !", "Ici, on retrouve les autres joueurs, on discute et on joue ensemble. Une minute pour tout savoir."],
    ["🕹️", "Se déplacer", tel
      ? "Posez le pouce n’importe où en bas à gauche : le joystick apparaît sous votre pouce. Poussez un peu pour marcher, à fond pour courir. Glissez ailleurs pour tourner la vue, pincez pour zoomer, touchez le sol pour y aller. ⤒ : sauter."
      : "ZQSD ou les flèches pour marcher (Maj pour courir), glisser la souris pour tourner la vue, la molette pour zoomer, un clic pour aller quelque part. Espace : sauter. E : agir avec l’objet proche."],
    ["💬", "Discuter", "Le bouton 💬 ouvre la discussion. Fermée, elle affiche le nombre de messages non lus : vous l’ouvrez quand vous voulez. Les messages privés sont comptés en rouge et une notification vous prévient, avec « Répondre »."],
    ["🤝", "Rencontrer", "Près de quelqu’un, une pastille « Interagir » apparaît : message privé, câlin, check, bise… (il ou elle accepte d’abord). Le bouton 😊 : saluer, applaudir, danser, grimaces, s’asseoir."],
    ["🎮", "Jouer ensemble", "Approchez-vous d’un jeu : un bouton apparaît (« Jouer aux dames », « Concours de basket »…). Dans l’espace jeux 🎮, appelez tout le monde ou invitez quelqu’un, et acceptez les parties des autres : on vous emmène à la table ou dans l’équipe."],
    ["🏆", "Les jeux en bref", `Échecs, dames, Puissance 4, Ludo, Huit américain, Quartiers de ${NV()} : asseyez-vous à une table. Basket : maintenez puis relâchez dans la zone verte. Foot : courez dans le ballon, maintenez pour frapper. Rubik’s cube : glissez sur une face. Skate : prenez un skate, ⤒ pour les figures. Borne d’arcade : Serpent seul ou à deux, 2048, Démineur. Et aussi le ring, les mimes, le sport, la piscine…`],
    ["🧍", "Votre avatar", tel
      ? "Menu ☰ → « Mon avatar » : taille, visage, coiffure, tenue, accessoires. « Voir » replie les réglages pour vous admirer. Bon jeu !"
      : "« Mon avatar » en haut : taille, visage, coiffure, tenue, accessoires. Glissez sur la scène pour vous voir de tous les côtés. Bon jeu !"],
  ];
}

export function ouvrirTutoriel(moteur) {
  const E = etapes(moteur.telephone);
  let i = 0;
  const corps = h("div", { class: "tuto" });
  const dessiner = () => {
    const [emoji, titre, texte] = E[i];
    const fin = i === E.length - 1;
    corps.replaceChildren(
      h("div", { class: "tuto-emoji", "aria-hidden": "true", texte: emoji }),
      h("h3", { texte: titre }),
      h("p", { texte }),
      h("div", { class: "tuto-points", "aria-label": `Étape ${i + 1} sur ${E.length}` }, ...E.map((_, k) => h("i", { class: k === i ? "actif" : null }))),
      h("div", { class: "rangee" },
        fin ? "" : h("button", { class: "b", type: "button", texte: "Passer", onclick: () => moteur.ui.fermerPanneau() }),
        i > 0 ? h("button", { class: "b", type: "button", texte: "Précédent", onclick: () => { i--; dessiner(); } }) : "",
        h("button", { class: "b b-plein", type: "button", texte: fin ? "C’est parti !" : "Suivant", onclick: () => { if (fin) moteur.ui.fermerPanneau(); else { i++; dessiner(); } } })));
  };
  moteur.ui.ouvrirPanneau("Tutoriel rapide", corps, { onFermer: () => { try { localStorage.setItem(VU, "1"); } catch { /* stockage indisponible */ } } });
  dessiner();
}
