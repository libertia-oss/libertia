// Les animaux de compagnie, cote navigateur : l'animalerie (adopter, acheter ses affaires, veterinaire), le panneau
// « Mes animaux » (les besoins facon Sims et les soins), et les compagnons en 3D : l'animal te suit partout, ou il reste
// a la maison, dans le jardin de ta parcelle. Les comptes sont tenus par le serveur (villa-serveur/ville-animaux.js).
import { nomVilleActive as NV } from "./ville-active.js";
import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace } from "three";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as A from "../lib/jeux/animaux.js";
import { baseDeVille } from "../lib/jeux/pays.js";
import { h } from "./interface.js";
import { tuto } from "./metiers.js";
import { instanceAnimal } from "./animaux-3d.js";
// les especes qui ont un vrai modele anime (animaux-3d.js) : le modele simple reste affiche le temps du chargement
const MODELE_3D = { chiot: { nom: "dog", hauteur: 0.62 }, chaton: { nom: "cat", hauteur: 0.36 }, lionceau: { nom: "lion", hauteur: 0.7 }, tigreau: { nom: "tiger", hauteur: 0.65 }, singe: { nom: "monkey", hauteur: 0.5 } };

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });

// ---------------------------------------------------------------- les portraits (dessines, rien a telecharger)
const clair = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};
const BOUCHES = { malade: "M-9 8 q9 -6 18 0", triste: "M-8 9 q8 -5 16 0", fatigue: "M-6 8 h12", faim: "M-5 7 q5 6 10 0", soif: "M-5 7 q5 6 10 0", sale: "M-7 8 q7 3 14 0", bof: "M-6 8 h12", content: "M-8 6 q8 7 16 0", heureux: "M-9 5 q9 10 18 0" };
export function portraitAnimal(espece, couleur, humeur = "content", taille = 110) {
  const c = couleur || "#C99A5B";
  const sombre = clair(c, 0.7);
  const yeux = humeur === "fatigue" || humeur === "malade" ? '<path d="M-16 -3 h8 M8 -3 h8" stroke="#222" stroke-width="3" stroke-linecap="round"/>'
    : '<circle cx="-12" cy="-3" r="4" fill="#222"/><circle cx="12" cy="-3" r="4" fill="#222"/><circle cx="-11" cy="-4.5" r="1.3" fill="#fff"/><circle cx="13" cy="-4.5" r="1.3" fill="#fff"/>';
  const bouche = `<path d="${BOUCHES[humeur] || BOUCHES.content}" stroke="#222" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  let corps = "";
  switch (espece) {
    case "chiot": corps = `<ellipse cx="-27" cy="-6" rx="11" ry="20" fill="${sombre}" transform="rotate(14 -27 -6)"/><ellipse cx="27" cy="-6" rx="11" ry="20" fill="${sombre}" transform="rotate(-14 27 -6)"/><circle r="30" fill="${c}"/><ellipse cy="12" rx="15" ry="11" fill="${clair(c, 1.25)}"/><ellipse cy="6" rx="6" ry="4.5" fill="#222"/>`; break;
    case "chaton": corps = `<path d="M-28 -12 L-24 -38 L-8 -24 Z M28 -12 L24 -38 L8 -24 Z" fill="${c}"/><circle r="29" fill="${c}"/><path d="M-18 -26 q0 -6 4 -8 M18 -26 q0 -6 -4 -8" stroke="${sombre}" stroke-width="3" fill="none"/><path d="M-4 5 l4 4 l4 -4 z" fill="#E88"/><path d="M-30 6 h-14 M-30 11 l-13 4 M30 6 h14 M30 11 l13 4" stroke="#444" stroke-width="1.5"/>`; break;
    case "lapin": corps = `<ellipse cx="-12" cy="-34" rx="8" ry="24" fill="${c}"/><ellipse cx="12" cy="-34" rx="8" ry="24" fill="${c}"/><ellipse cx="-12" cy="-34" rx="4" ry="18" fill="#F4B6C2"/><ellipse cx="12" cy="-34" rx="4" ry="18" fill="#F4B6C2"/><circle r="28" fill="${c}"/><path d="M-3 6 l3 4 l3 -4 z" fill="#E88"/>`; break;
    case "hamster": corps = `<circle cx="-20" cy="-22" r="9" fill="${sombre}"/><circle cx="20" cy="-22" r="9" fill="${sombre}"/><ellipse rx="31" ry="27" fill="${c}"/><ellipse cx="-20" cy="9" rx="11" ry="9" fill="${clair(c, 1.2)}"/><ellipse cx="20" cy="9" rx="11" ry="9" fill="${clair(c, 1.2)}"/><ellipse cy="4" rx="4" ry="3" fill="#E88"/>`; break;
    case "perruche": case "perroquet": corps = `<path d="M0 -36 q-24 4 -24 30 q0 26 24 30 q24 -4 24 -30 q0 -26 -24 -30 Z" fill="${c}"/><ellipse cy="2" rx="17" ry="20" fill="${clair(c, 1.3)}"/><path d="M-5 6 q5 -7 10 0 q-5 12 -10 0 Z" fill="${espece === "perroquet" ? "#222" : "#F5A623"}"/>`; break;
    case "tortue": corps = `<ellipse cy="-4" rx="34" ry="26" fill="${sombre}"/><path d="M-20 -14 l10 -8 l10 8 l10 -8 l10 8 M-20 -2 l10 8 l10 -8 l10 8 l10 -8" stroke="${clair(c, 1.3)}" stroke-width="2" fill="none"/><circle cy="14" r="14" fill="${c}"/>`; break;
    case "lionceau": corps = `<circle r="38" fill="${sombre}"/><circle r="28" fill="${c}"/><circle cx="-20" cy="-22" r="8" fill="${c}"/><circle cx="20" cy="-22" r="8" fill="${c}"/><ellipse cy="10" rx="13" ry="9" fill="#F2DDB0"/><path d="M-4 4 h8 l-4 4 Z" fill="#5A3B28"/>`; break;
    case "tigreau": corps = `<circle cx="-22" cy="-22" r="9" fill="${c}"/><circle cx="22" cy="-22" r="9" fill="${c}"/><circle r="30" fill="${c}"/><path d="M-8 -30 l4 10 M8 -30 l-4 10 M0 -31 v9 M-29 -4 l10 2 M29 -4 l-10 2 M-28 8 l10 -1 M28 8 l-10 -1" stroke="#222" stroke-width="3" stroke-linecap="round"/><ellipse cy="10" rx="13" ry="9" fill="#F4F4F4"/><path d="M-4 4 h8 l-4 4 Z" fill="#E88"/>`; break;
    case "singe": corps = `<circle cx="-30" cy="-2" r="11" fill="${c}"/><circle cx="30" cy="-2" r="11" fill="${c}"/><circle cx="-30" cy="-2" r="6" fill="#E9C9A3"/><circle cx="30" cy="-2" r="6" fill="#E9C9A3"/><circle r="29" fill="${c}"/><path d="M-20 -4 q0 -16 20 -14 q20 -2 20 14 q0 26 -20 26 q-20 0 -20 -26 Z" fill="#E9C9A3"/>`; break;
    default: corps = `<circle r="30" fill="${c}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -62 100 120" width="${taille}" height="${Math.round(taille * 1.2)}"><rect x="-50" y="-62" width="100" height="120" rx="14" fill="#E8F3FF"/><g transform="translate(0 4)">${corps}<g transform="translate(0 ${espece === "tortue" ? 6 : 0})">${yeux}${bouche}</g></g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// ---------------------------------------------------------------- les barres de besoins
const barres = (a) => h("div", { class: "besoins-animal" }, ...Object.entries(A.BESOINS).map(([k, d]) => {
  const x = a.besoins[k] ?? 0;
  const couleur = x < 25 ? "#EF4444" : x < 55 ? "#F59E0B" : "#22C55E";
  return h("div", { class: "besoin-animal", title: `${d.nom} : ${x} %` },
    h("span", { texte: d.emoji }),
    h("i", {}, h("b", { style: { width: `${x}%`, background: couleur } })));
}));

// ---------------------------------------------------------------- l'animalerie
export function ouvrirAnimalerie(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "comptoir animalerie" });
  let onglet = "adopter";
  let choix = null;                                       // { espece, nom, couleur }
  const dessiner = () => {
    const vie = vv.vie || {};
    const mes = vie.animaux?.liste || [];
    const argent = vie.argent || 0;
    const puces = h("div", { class: "rayons" }, ...[["adopter", "🐾 Adopter"], ["produits", "🛍️ Nourriture & jouets"], ["veto", "🩺 Vétérinaire"]].map(([id, nom]) =>
      h("button", { class: `b puce-rayon${onglet === id ? " b-plein" : ""}`, type: "button", texte: nom, onclick: () => { onglet = id; choix = null; dessiner(); } })));
    let contenu;
    if (onglet === "adopter") {
      if (choix) {
        const E = A.ESPECES[choix.espece];
        const champ = h("input", { type: "text", maxlength: "16", value: choix.nom, "aria-label": "Nom de l’animal", oninput: (e) => { choix.nom = e.target.value; } });
        contenu = h("div", { class: "adoption" },
          h("img", { class: "portrait-animal", src: portraitAnimal(choix.espece, choix.couleur, "heureux", 150), alt: E.nom }),
          h("b", { texte: `${E.emoji} ${E.nom} · ${f(E.prix)}` }),
          h("label", {}, "Son nom ", champ),
          h("div", { class: "rangee couleurs-animal" }, ...E.couleurs.map((c) => h("button", { class: `puce-couleur${choix.couleur === c ? " choisie" : ""}`, type: "button", style: { background: c }, "aria-label": `Couleur ${c}`, onclick: () => { choix.couleur = c; dessiner(); } }))),
          h("p", { class: "note", texte: `Un petit sac de bienvenue est offert : ${A.PRODUITS[E.aliment].nom.toLowerCase()}, friandises, jouets, shampoing. Ensuite, il faudra lui acheter de quoi manger et prendre soin de lui !` }),
          h("div", { class: "rangee" },
            !vie.admin && argent < E.prix ? h("button", { class: "b b-or", type: "button", texte: "📱 Payer par mobile", onclick: () => import("./achats.js").then((x) => x.payerArticle(m, { nom: `${E.nom} (${choix.nom.trim() || E.noms[0]})`, prix: E.prix, action: { action: "animal-adopter", espece: choix.espece, nom: choix.nom.trim() || E.noms[0], couleur: choix.couleur } })) }) : null,
            h("button", { class: "b b-plein", type: "button", texte: `Adopter pour ${f(E.prix)}`, disabled: !vie.admin && argent < E.prix ? true : undefined, onclick: () => { envoyer(m, { action: "animal-adopter", espece: choix.espece, nom: choix.nom.trim(), couleur: choix.couleur }); choix = null; onglet = "produits"; dessiner(); } }),
            h("button", { class: "b", type: "button", texte: "‹ Retour", onclick: () => { choix = null; dessiner(); } })));
      } else {
        contenu = h("div", {},
          h("p", { class: "note", texte: `Votre argent : ${f(argent)} · ${mes.length}/${A.MAX_ANIMAUX} animaux. Chaque animal demande des soins tous les jours (manger, boire, jouer, câlins…). Aucun ne meurt, mais un animal négligé est triste, puis malade.` }),
          h("div", { class: "grille-produits" }, ...Object.entries(A.ESPECES).filter(([id]) => A.especesVendues(baseDeVille(m.villeId || "afrique")).includes(id)).map(([id, E]) => h("div", { class: "fiche-produit" },
            h("img", { class: "photo-produit", src: portraitAnimal(id, E.couleurs[0], "content", 100), alt: E.nom, width: 100, height: 120 }),
            h("b", { class: "nom-produit", texte: `${E.emoji} ${E.nom}` }),
            h("small", { texte: `Mange : ${A.PRODUITS[E.aliment].nom.toLowerCase()}${E.promenade ? " · se promène" : ""}` }),
            h("span", { class: "prix-produit", texte: f(E.prix) }),
            h("button", { class: "b b-plein", type: "button", texte: "Choisir", disabled: mes.length >= A.MAX_ANIMAUX ? true : undefined, onclick: () => { choix = { espece: id, nom: E.noms[Math.floor(Math.random() * E.noms.length)], couleur: E.couleurs[0] }; dessiner(); } })))));
      }
    } else if (onglet === "produits") {
      const sac = vie.animaux?.soins || {};
      contenu = h("div", {},
        h("p", { class: "note", texte: `Votre argent : ${f(argent)}. Les produits vont dans votre sac à animaux (vous en avez : ${Object.entries(sac).map(([k, n]) => `${A.PRODUITS[k]?.emoji || ""}${n}`).join(" ") || "aucun"}).` }),
        h("div", { class: "grille-produits" }, ...Object.entries(A.PRODUITS).map(([id, p]) => {
          const utile = p.pour === "tous" || mes.some((a) => [].concat(p.pour).includes(a.espece));
          return h("div", { class: `fiche-produit${utile ? "" : " verrou"}` },
            h("div", { class: "emoji-produit", texte: p.emoji }),
            h("b", { class: "nom-produit", texte: p.nom }),
            h("small", { texte: `${p.lot} utilisations${utile ? "" : " · pour un autre animal"}` }),
            h("span", { class: "prix-produit", texte: f(p.prix) }),
            h("button", { class: "b b-plein", type: "button", texte: "Acheter", disabled: !vie.admin && argent < p.prix ? true : undefined, onclick: () => envoyer(m, { action: "animal-acheter", produit: id, lots: 1 }) }));
        })));
    } else {
      contenu = h("div", {},
        h("p", { class: "note", texte: `🩺 Le vétérinaire soigne un animal malade ou en mauvais état : ${f(A.SOIN_VETO.prix)}. Votre argent : ${f(argent)}.` }),
        mes.length ? h("ul", { class: "articles" }, ...mes.map((a) => h("li", {},
          h("img", { class: "mini-animal", src: portraitAnimal(a.espece, a.couleur, a.humeur.id, 44), alt: "" }),
          h("span", { texte: `${a.nom} · ${a.humeur.emoji} ${a.humeur.texte}` }),
          h("button", { class: "b b-plein", type: "button", texte: "Soigner", onclick: () => envoyer(m, { action: "animal-soigner", id: a.id }) }))))
          : h("p", { class: "note", texte: "Vous n’avez pas encore d’animal." }));
    }
    corps.replaceChildren(puces, contenu);
  };
  dessiner();
  vv.panneauVie = dessiner;                               // le panneau se met a jour quand l'argent ou le sac changent
  m.ui.ouvrirPanneau("🐾 Animalerie Poil & Plume", corps, { large: true, onFermer: () => { if (vv.panneauVie === dessiner) vv.panneauVie = null; } });
}

// ---------------------------------------------------------------- mes animaux : les soins
const SOINS = [
  ["nourrir", "🍖", "Nourrir"], ["boire", "💧", "Donner à boire"], ["caresser", "💗", "Câlin"], ["jouer", "🎾", "Jouer"],
  ["laver", "🧼", "Laver"], ["promener", "🦮", "Promener"], ["coucher", "😴", "Coucher"], ["dresser", "🎓", "Dresser"],
];
export function ouvrirMesAnimaux(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "mes-animaux" });
  const dessiner = () => {
    const vie = vv.vie || {};
    const liste = vie.animaux?.liste || [];
    const sac = vie.animaux?.soins || {};
    if (!liste.length) {
      corps.replaceChildren(h("p", { class: "note", texte: `Vous n’avez pas encore d’animal de compagnie. Rendez-vous à l’animalerie « Poil & Plume » (🐾 sur la carte de ${NV()}, au sud de la Mairie) pour en adopter un.` }),
        h("button", { class: "b b-plein", type: "button", texte: "🗺️ Voir la carte", onclick: () => { m.ui.fermerPanneau(); vv.ouvrirCarte(); } }));
      return;
    }
    corps.replaceChildren(
      tuto("animaux", "Comment prendre soin de mes animaux ?", [
        "Chaque animal a 6 besoins (🍖 faim, 💧 soif, 🧼 propreté, 😊 joie, ⚡ énergie, 💗 affection) qui baissent avec le temps, même quand tu n’es pas là.",
        "Touche un soin : il consomme un produit de ton sac (croquettes, jouet, shampoing…, à acheter à l’animalerie). Les câlins et l’eau sont gratuits.",
        "Plus tu t’en occupes, plus le lien monte : il apprend alors de nouveaux tours. « Me suit partout » ou « Reste à la maison » : à toi de choisir.",
      ]),
      h("p", { class: "note", texte: `Mon sac : ${Object.entries(sac).map(([k, n]) => `${A.PRODUITS[k]?.emoji || ""} ${n}`).join(" · ") || "vide — achetez à l’animalerie"} · ${f(vie.argent || 0)}` }),
      ...liste.map((a) => {
        const E = A.ESPECES[a.espece];
        const reste = (a.pauses || {});
        const bouton = ([id, e, nom]) => {
          const attente = (reste[id] || 0) > 0 && Date.now() < (vv.vieRecue || 0) + reste[id];
          return h("button", { class: "b", type: "button", title: nom, disabled: attente ? true : undefined, onclick: () => envoyer(m, { action: "animal-soin", id: a.id, soin: id }) }, `${e} `, h("small", { texte: nom }));
        };
        return h("section", { class: "carte-animal" },
          h("img", { class: "portrait-animal", src: portraitAnimal(a.espece, a.couleur, a.humeur.id, 96), alt: E.nom }),
          h("div", { class: "infos-animal" },
            h("b", { texte: `${E.emoji} ${a.nom}` }),
            h("small", { texte: `${E.nom} · ${a.humeur.emoji} ${a.humeur.texte} · lien niveau ${a.niveau}${a.malade ? " · 🤒 malade" : ""}` }),
            barres(a),
            h("small", { texte: a.trucs ? `Tours : ${E.trucs.slice(0, a.trucs).join(", ")}` : "Aucun tour appris (dressage dès le niveau 2)" })),
          h("div", { class: "soins-animal" }, ...SOINS.filter(([id]) => id !== "promener" || E.promenade).filter(([id]) => id !== "laver" || E.lave).map(bouton),
            h("button", { class: "b", type: "button", texte: "🍬 Friandise", onclick: () => envoyer(m, { action: "animal-soin", id: a.id, soin: "nourrir", friandise: true }) })),
          h("div", { class: "rangee" },
            h("button", { class: `b${a.mode === "maison" ? "" : " b-plein"}`, type: "button", texte: "🐾 Me suit partout", onclick: () => envoyer(m, { action: "animal-mode", id: a.id, mode: "suit" }) }),
            h("button", { class: `b${a.mode === "maison" ? " b-plein" : ""}`, type: "button", texte: "🏡 Reste à la maison", onclick: () => envoyer(m, { action: "animal-mode", id: a.id, mode: "maison" }) }),
            h("button", { class: "b", type: "button", texte: "✏️", title: "Renommer", onclick: () => { const n = prompt(`Nouveau nom pour ${a.nom} ?`, a.nom); if (n?.trim()) envoyer(m, { action: "animal-renommer", id: a.id, nom: n.trim() }); } })));
      }));
  };
  dessiner();
  vv.panneauVie = dessiner;
  m.ui.ouvrirPanneau("🐾 Mes animaux", corps, { large: true, onFermer: () => { if (vv.panneauVie === dessiner) vv.panneauVie = null; } });
}

// ---------------------------------------------------------------- les compagnons en 3D
const FORMES = {
  chiot: { corps: [0.34, 0.3, 0.7], tete: 0.2, oreilles: "tombantes", queue: true, pattes: 0.2, ech: 1 },
  chaton: { corps: [0.24, 0.22, 0.5], tete: 0.15, oreilles: "pointues", queue: true, pattes: 0.14, ech: 1 },
  lapin: { corps: [0.22, 0.22, 0.4], tete: 0.14, oreilles: "longues", queue: false, pattes: 0.1, ech: 1 },
  hamster: { corps: [0.16, 0.14, 0.22], tete: 0.09, oreilles: "rondes", queue: false, pattes: 0.04, ech: 1 },
  tortue: { corps: [0.34, 0.14, 0.44], tete: 0.07, oreilles: null, queue: false, pattes: 0.04, ech: 1, carapace: true },
  perruche: { corps: [0.1, 0.18, 0.1], tete: 0.07, oreilles: null, queue: true, pattes: 0, ech: 1, oiseau: true },
  perroquet: { corps: [0.14, 0.26, 0.14], tete: 0.1, oreilles: null, queue: true, pattes: 0, ech: 1, oiseau: true },
  lionceau: { corps: [0.34, 0.32, 0.7], tete: 0.2, oreilles: "rondes", queue: true, pattes: 0.2, ech: 1 },
  tigreau: { corps: [0.32, 0.3, 0.68], tete: 0.19, oreilles: "rondes", queue: true, pattes: 0.2, ech: 1 },
  singe: { corps: [0.22, 0.3, 0.22], tete: 0.14, oreilles: "rondes", queue: true, pattes: 0.16, ech: 1 },
};
function etiquette(texte) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(11,37,69,0.78)";
  g.beginPath(); g.roundRect(4, 8, 248, 48, 22); g.fill();
  g.fillStyle = "#fff"; g.font = "700 30px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(texte, 128, 34);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(1.2, 0.3, 1);
  s.renderOrder = 10;
  return s;
}
function modele(a) {
  const F = FORMES[a.espece] || FORMES.chiot;
  const g = new Group();
  const mat = (c) => new MeshStandardMaterial({ color: c, roughness: 0.85 });
  const peau = mat(a.couleur);
  const sombre = mat("#2d2118");
  const bloc = (l, hh, p, x, y, z, mt = peau) => { const k = new Mesh(new BoxGeometry(l, hh, p), mt); k.position.set(x, y, z); k.castShadow = true; g.add(k); return k; };
  const [w, hh, l] = F.corps;
  const base = F.oiseau ? 0.9 : F.pattes;
  if (F.carapace) { const d = new Mesh(new SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#5E8A3A")); d.scale.set(1.2, 0.8, 1.5); d.position.y = 0.06; g.add(d); }
  else { const c = new Mesh(new SphereGeometry(0.5, 12, 10), peau); c.scale.set(w, hh, l); c.position.y = base + hh / 2; c.castShadow = true; g.add(c); }
  const tete = new Mesh(new SphereGeometry(F.tete, 12, 10), peau);
  tete.position.set(0, base + hh + F.tete * (F.oiseau ? 0.4 : 0.1), l / 2 + F.tete * 0.3);
  if (F.carapace) tete.position.set(0, 0.1, 0.34);
  tete.castShadow = true; g.add(tete);
  for (const x of [-1, 1]) { const oeil = new Mesh(new SphereGeometry(F.tete * 0.14, 6, 6), sombre); oeil.position.set(x * F.tete * 0.45, tete.position.y + F.tete * 0.15, tete.position.z + F.tete * 0.85); g.add(oeil); }
  const nez = new Mesh(new SphereGeometry(F.tete * 0.16, 6, 6), a.espece === "perruche" ? mat("#F5A623") : sombre);
  nez.position.set(0, tete.position.y - F.tete * 0.1, tete.position.z + F.tete * 0.95); g.add(nez);
  const [tx, ty, tz] = [tete.position.x, tete.position.y, tete.position.z];
  if (F.oreilles === "tombantes") for (const x of [-1, 1]) bloc(0.05, 0.16, 0.1, x * F.tete * 0.85, ty - 0.02, tz - 0.02, mat("#5a4030"));
  if (F.oreilles === "pointues") for (const x of [-1, 1]) { const o = new Mesh(new CylinderGeometry(0, 0.05, 0.12, 4), peau); o.position.set(x * F.tete * 0.6, ty + F.tete * 0.9, tz); g.add(o); }
  if (F.oreilles === "longues") for (const x of [-1, 1]) bloc(0.05, 0.28, 0.05, x * F.tete * 0.5, ty + F.tete + 0.1, tz - 0.03);
  if (F.oreilles === "rondes") for (const x of [-1, 1]) { const o = new Mesh(new SphereGeometry(0.03, 6, 6), peau); o.position.set(x * F.tete * 0.7, ty + F.tete * 0.8, tz); g.add(o); }
  if (F.queue) { const q = bloc(F.oiseau ? 0.05 : 0.05, F.oiseau ? 0.05 : 0.05, F.oiseau ? 0.22 : 0.2, 0, base + hh * (F.oiseau ? 0.3 : 0.85), -l / 2 - 0.08); g.userData.queue = q; }
  const pattes = [];
  if (F.pattes > 0) for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const p = bloc(0.06, F.pattes, 0.06, x * w * 0.32, F.pattes / 2, z * l * 0.3, sombre); pattes.push(p); }
  g.userData.pattes = pattes;
  if (F.oiseau) for (const x of [-1, 1]) { const ail = bloc(0.03, hh * 0.7, l * 1.6, x * (w * 0.55), base + hh * 0.55, -0.02, mat(a.couleur)); ail.userData.aile = x; (g.userData.ailes = g.userData.ailes || []).push(ail); }
  g.userData.forme = F;
  return g;
}

export class Compagnons {
  constructor(moteur) {
    this.m = moteur;
    this.groupe = new Group();
    this.groupe.name = "compagnons";
    moteur.scene.add(this.groupe);
    this.liste = new Map();                // id animal -> { g, a, x, z, t... }
    this.signature = "";
  }

  // la liste des animaux a jour (a chaque message « vie »)
  sync(animaux, parcelle) {
    const liste = animaux?.liste || [];
    this.parcelle = parcelle || null;
    const sig = liste.map((a) => `${a.id}${a.espece}${a.couleur}${a.nom}${a.humeur.id}${a.mode}`).join("|");
    if (sig === this.signature) return;
    this.signature = sig;
    const ids = new Set(liste.map((a) => a.id));
    for (const [id, c] of this.liste) if (!ids.has(id)) { c.g.removeFromParent(); this.liste.delete(id); }
    const c0 = this.m.controles.pos;
    liste.forEach((a, k) => {
      let c = this.liste.get(a.id);
      if (!c || c.a.espece !== a.espece || c.a.couleur !== a.couleur) {
        c?.g.removeFromParent();
        const g = new Group();
        g.add(modele(a));
        // le vrai modele anime (chien, chat) : il remplace le modele simple des qu'il est charge
        const M3 = MODELE_3D[a.espece];
        let anim = null;
        if (M3 && this.m.qualite !== "economie") {
          anim = instanceAnimal(M3.nom, { hauteur: M3.hauteur, teinte: a.couleur });
          anim.pret.then((gr) => { if (!g.parent) return; g.children[0].visible = false; g.add(gr); }).catch(() => { anim = null; });
        }
        const nom = etiquette(a.nom);
        nom.position.y = (a.espece === "perroquet" ? 0.9 : 0.75);
        g.add(nom);
        this.groupe.add(g);
        c = { g, corps: g.children[0], nom, a, anim, x: c0.x - 1 - k, z: c0.z - 1, t: Math.random() * 6, saut: 0, cap: 0, but: null };
        this.liste.set(a.id, c);
      }
      c.a = a; c.rang = k;
      c.nom.material.map?.dispose();
      const e = etiquette(`${a.humeur.emoji} ${a.nom}`);
      c.nom.material.map = e.material.map;
    });
  }

  // un petit saut de joie (soin reussi, tour appris)
  fete(id) { const c = this.liste.get(id); if (c) { c.saut = 1; c.anim?.special("Jump_ToIdle"); } }

  maj(dt) {
    if (!this.liste.size) return;
    const ctl = this.m.controles;
    const joueur = ctl.pos;
    const enVille = V.dansZone(joueur.x, joueur.z);
    for (const c of this.liste.values()) {
      const F = c.corps.userData.forme || FORMES.chiot;
      const maison = c.a.mode === "maison" && this.parcelle && V.parcelle(this.parcelle);
      let cx; let cz; let allure = 1;
      if (maison) {
        // dans le jardin de la maison : il se promene tout doucement
        const p = V.parcelle(this.parcelle);
        const centre = V.versMonde((p.x0 + p.x1) / 2, p.z1 + 2.5);
        c.pause = (c.pause || 0) - dt;
        if (!c.but || c.pause <= 0) {
          if (!c.but) c.but = { x: centre.x + (Math.random() - 0.5) * 8, z: centre.z + (Math.random() - 0.5) * 2.5 };
          else { c.but = null; c.pause = 1.5 + Math.random() * 3; }
        }
        if (c.but) { cx = c.but.x; cz = c.but.z; allure = 0.5; if (Math.hypot(cx - c.x, cz - c.z) < 0.3) { c.but = null; c.pause = 2 + Math.random() * 3; } } else { cx = c.x; cz = c.z; }
      } else {
        // derriere moi, un peu sur le cote, a distance selon son rang
        const dir = ctl.rot ?? 0;
        const d = 1.5 + (c.rang || 0) * 0.9;
        cx = joueur.x - Math.sin(dir) * d + Math.cos(dir) * ((c.rang || 0) % 2 ? 0.8 : -0.8);
        cz = joueur.z - Math.cos(dir) * d - Math.sin(dir) * ((c.rang || 0) % 2 ? 0.8 : -0.8);
        if (Math.hypot(cx - c.x, cz - c.z) > 28) { c.x = cx; c.z = cz; }          // trop loin (taxi, navette) : il vous rejoint
      }
      const dx = cx - c.x; const dz = cz - c.z;
      const dist = Math.hypot(dx, dz);
      const vitesse = F.carapace ? 0.5 : Math.min(F.oiseau ? 9 : 7, dist * 2.2) * allure;
      const bouge = dist > (maison ? 0.15 : 0.35) && vitesse > 0.05;
      if (bouge) {
        const pas = Math.min(dist, vitesse * dt);
        c.x += (dx / dist) * pas; c.z += (dz / dist) * pas;
        const cap = Math.atan2(dx, dz);
        let da = cap - c.cap; da = Math.atan2(Math.sin(da), Math.cos(da));
        c.cap += da * Math.min(1, dt * 8);
      }
      c.t += dt * (bouge ? 10 : 1.5);
      c.saut = Math.max(0, c.saut - dt * 1.6);
      const sol = maison ? 0.13 : enVille ? Math.max(0.13, (ctl.y ?? 0) > 0.5 ? ctl.y - 1 : 0.13) : (ctl.y > 0.5 ? ctl.y - 1.7 : 0);
      const vole = F.oiseau ? (maison ? 0.5 + Math.sin(c.t * 0.4) * 0.15 : 1.35 + Math.sin(c.t * 0.5) * 0.08) : 0;
      c.g.position.set(c.x, sol + vole + Math.sin(c.saut * Math.PI) * 0.5 + (bouge && !F.carapace ? Math.abs(Math.sin(c.t)) * 0.04 : 0), c.z);
      c.g.rotation.y = c.cap;
      const mal = c.a.humeur.id === "malade" || c.a.humeur.id === "fatigue";
      c.corps.scale.y = mal ? 0.85 : 1;
      c.corps.userData.pattes?.forEach((p, i) => { p.rotation.x = bouge ? Math.sin(c.t + (i % 3 ? 0 : Math.PI)) * 0.6 : 0; });
      if (c.corps.userData.queue) c.corps.userData.queue.rotation.y = Math.sin(c.t * (c.a.humeur.id === "heureux" ? 1.6 : 0.8)) * 0.5;
      c.corps.userData.ailes?.forEach((a) => { a.rotation.z = a.userData.aile * (F.oiseau && !maison ? Math.sin(c.t * 3) * 0.7 : 0.1); });
      c.anim?.maj(dt, bouge ? vitesse : 0);
      c.g.visible = true;
    }
  }

  retirer() { this.groupe.removeFromParent(); }
}
