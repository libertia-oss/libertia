// Electro Plus : le magasin d'electronique de Soléra. Une vraie vitrine de telephones (modeles inventes de quatre gammes, apercu
// 3D qu'on fait tourner, coloris et stockage au choix, comparaison de trois modeles, achat et reprise), puis des ordinateurs,
// consoles, televisions... livres dans le stock de la maison. « Mes telephones » : on change de telephone quand on veut, ou on le revend.
import * as Vie from "../lib/jeux/vie.js";
import * as E from "../lib/jeux/electro.js";
import * as TEL from "../lib/jeux/telephones.js";
import { h } from "./interface.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });

// le dessin plat d'un telephone (vu de dos : le dos colore avec ses objectifs) : cartes, comparaison, et repli sans WebGL
export function imageTelephone(T, couleur, taille = 100) {
  const c = couleur || T.couleurs[0];
  const n = T.photo.mp <= 13 ? 1 : T.photo.mp <= 50 ? 2 : T.photo.mp <= 108 ? 3 : 4;
  const lentilles = n >= 3
    ? `<rect x="12" y="12" width="40" height="40" rx="11" fill="rgba(0,0,0,0.28)"/><circle cx="25" cy="25" r="8" fill="#111"/><circle cx="41" cy="25" r="8" fill="#111"/><circle cx="25" cy="41" r="8" fill="#111"/>${n === 4 ? '<circle cx="41" cy="41" r="8" fill="#111"/>' : '<circle cx="43" cy="42" r="3" fill="#FFE9A8"/>'}`
    : n === 2
      ? `<rect x="12" y="12" width="28" height="42" rx="12" fill="rgba(0,0,0,0.25)"/><circle cx="26" cy="26" r="8" fill="#111"/><circle cx="26" cy="43" r="8" fill="#111"/><circle cx="46" cy="22" r="2.5" fill="#FFE9A8"/>`
      : `<rect x="12" y="12" width="24" height="24" rx="10" fill="rgba(0,0,0,0.25)"/><circle cx="24" cy="24" r="7" fill="#111"/><circle cx="44" cy="20" r="2.5" fill="#FFE9A8"/>`;
  const rond = T.cadre === "fin" ? 10 : 16;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150" width="${taille}" height="${Math.round(taille * 1.5)}"><rect x="12" y="4" width="76" height="142" rx="${rond}" fill="${c}"/><rect x="12" y="4" width="76" height="142" rx="${rond}" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="2"/><g transform="translate(24 18)">${lentilles}</g><text x="50" y="128" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="rgba(255,255,255,0.85)" text-anchor="middle">${T.marque}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const maxi = (cle) => Math.max(...E.TELEPHONES.map((t) => ({ mah: t.batterie.mah, mp: t.photo.mp, zoom: t.photo.zoom, w: t.batterie.w, go: Math.max(...t.stockages) })[cle]));
const barre = (nom, texte, part) => h("div", { class: "spec-barre" }, h("span", { class: "spec-nom", texte: nom }), h("div", { class: "spec-jauge", "aria-hidden": "true" }, h("i", { style: { width: `${Math.max(6, Math.min(100, Math.round(part * 100)))}%` } })), h("b", { texte }));

export function ouvrirElectro(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "comptoir catalogue electro" });
  let onglet = "telephones"; let gamme = "toutes";
  let choisi = E.TELEPHONES[3].id;
  const couleurs = {};                                       // coloris choisis (id -> couleur)
  const stockages = {};                                      // stockages choisis (id -> Go)
  let compare = [];                                          // jusqu'a trois modeles a comparer
  let vitrine = null;                                        // l'apercu 3D (cree une fois)
  let vitrineCle = "";
  let vitrineEssayee = false;

  const creerVitrine = async (T, col) => {
    if (vitrineEssayee) return;
    vitrineEssayee = true;
    try {
      const x = await import("./tel-apercu3d.js");
      vitrine = x.apercu3D(T, col, { largeur: 300, hauteur: 270 });
      vitrineCle = `${T.id}|${col}`;
      if (vitrine) dessiner();
    } catch (e) { console.warn("apercu 3D", e); }
  };

  const dessiner = () => {
    const vie = vv.vie || {};
    const argent = vie.argent || 0;
    const mes = vie.telephones || [];
    const nbComparer = compare.length;
    const puces = h("div", { class: "rayons" }, ...[["telephones", "📱 Téléphones"], ["comparer", `⚖️ Comparer${nbComparer ? ` (${nbComparer})` : ""}`], ["appareils", "💻 Appareils de la maison"], ["mes", `🎒 Mes téléphones (${mes.length + 1})`]].map(([id, nom]) =>
      h("button", { class: `puce-rayon${onglet === id ? " actif" : ""}`, type: "button", texte: nom, onclick: () => { onglet = id; dessiner(); } })));
    let contenu;
    if (onglet === "telephones") {
      const T = TEL.telephone(choisi) || E.TELEPHONES[0];
      const col = couleurs[T.id] || T.couleurs[0];
      const go = TEL.stockageValide(T, stockages[T.id]);
      const prix = TEL.prixAvecStockage(T, go);
      const possede = mes.some((x) => x.id === T.id);
      const cap = TEL.capacites(T, go);
      if (!vitrineEssayee) creerVitrine(T, col);
      else if (vitrine && vitrineCle !== `${T.id}|${col}`) { vitrine.maj(T, col); vitrineCle = `${T.id}|${col}`; }
      const scene = vitrine
        ? h("div", { class: "vitrine-scene" }, vitrine.el,
          h("div", { class: "vitrine-commandes rangee" },
            h("button", { class: "b", type: "button", "aria-label": "Tourner à gauche", texte: "⟲", onclick: () => vitrine.tourner(-0.7) }),
            h("button", { class: "b", type: "button", texte: "Face", onclick: () => vitrine.face() }),
            h("button", { class: "b", type: "button", texte: "Dos", onclick: () => vitrine.dos() }),
            h("button", { class: "b", type: "button", "aria-label": "Tourner à droite", texte: "⟳", onclick: () => vitrine.tourner(0.7) })))
        : h("div", { class: "vitrine-scene plat" }, h("img", { class: "photo-produit", src: imageTelephone(T, col, 120), alt: TEL.nomLong(T), width: 120, height: 180 }));
      const vitrineFiche = h("div", { class: "vitrine" },
        scene,
        h("div", { class: "vitrine-fiche" },
          h("small", { class: `badge-gamme gamme-${T.gamme}`, texte: `${TEL.GAMMES[T.gamme].emoji} ${TEL.GAMMES[T.gamme].nom}` }),
          h("h3", { texte: TEL.nomLong(T) }),
          h("p", { class: "note", texte: T.info }),
          barre("📷 Photo", `${T.photo.mp} Mpx · zoom ${T.photo.zoom}×${T.photo.nuit ? " · nuit" : ""}`, T.photo.mp / maxi("mp")),
          barre("🔋 Batterie", `${T.batterie.mah} mAh · ${cap.autonomie} min`, T.batterie.mah / maxi("mah")),
          barre("⚡ Charge", `${T.batterie.w} W`, T.batterie.w / maxi("w")),
          barre("💾 Stockage", `${go} Go · ${go} photos`, go / maxi("go")),
          h("p", { class: "note petit", texte: `Écran ${T.ecran.pouces}″ · ${T.reseau}${cap.voixHD ? " · voix HD" : ""}${T.photo.selfie ? "" : " · pas de caméra avant"}` })),
        h("div", { class: "vitrine-achat" },
          h("div", { class: "rangee", role: "group", "aria-label": "Coloris" }, ...T.couleurs.map((c) => h("button", { class: `puce-couleur${col === c ? " choisie" : ""}`, type: "button", style: { background: c }, "aria-label": `Coloris ${c}`, "aria-pressed": String(col === c), onclick: () => { couleurs[T.id] = c; dessiner(); } }))),
          h("div", { class: "rangee", role: "group", "aria-label": "Stockage" }, ...T.stockages.map((g) => h("button", { class: `puce-rayon${go === g ? " actif" : ""}`, type: "button", texte: `${g} Go`, "aria-pressed": String(go === g), onclick: () => { stockages[T.id] = g; dessiner(); } }))),
          h("span", { class: "prix-produit", texte: f(prix) }),
          h("div", { class: "rangee" },
            h("button", { class: "b b-plein", type: "button", texte: possede ? "Déjà à vous" : "Acheter", disabled: possede || (!vie.admin && argent < prix) ? true : undefined, onclick: () => envoyer(m, { action: "electro-telephone", id: T.id, couleur: col, stockage: go }) }),
            h("button", { class: `b${compare.includes(T.id) ? " b-plein" : ""}`, type: "button", "aria-pressed": String(compare.includes(T.id)), texte: compare.includes(T.id) ? "⚖️ Retirer" : "⚖️ Comparer", onclick: () => { compare = compare.includes(T.id) ? compare.filter((x) => x !== T.id) : [...compare.slice(-2), T.id]; dessiner(); } }),
            !possede && !vie.admin && argent < prix ? h("small", { class: "note", texte: `Il vous manque ${f(prix - argent)}.` }) : null)));
      contenu = h("div", {},
        h("p", { class: "note", texte: `Votre argent : ${f(argent)}. Le modèle choisi change vraiment votre téléphone : appareil photo, nombre de photos gardées, batterie, qualité des appels.` }),
        vitrineFiche,
        h("div", { class: "rayons", role: "group", "aria-label": "Gamme" }, ...["toutes", ...Object.keys(TEL.GAMMES)].map((g) => h("button", { class: `puce-rayon${gamme === g ? " actif" : ""}`, type: "button", texte: g === "toutes" ? "Toutes les gammes" : `${TEL.GAMMES[g].emoji} ${TEL.GAMMES[g].nom}`, onclick: () => { gamme = g; dessiner(); } }))),
        h("div", { class: "grille-produits" }, ...E.TELEPHONES.filter((t) => gamme === "toutes" || t.gamme === gamme).sort((a, b) => a.prix - b.prix).map((t) => {
          const own = mes.some((x) => x.id === t.id);
          return h("button", { class: `fiche-produit carte-tel${t.id === choisi ? " choisie" : ""}`, type: "button", "aria-pressed": String(t.id === choisi), "aria-label": `${t.marque} ${t.nom}, ${f(t.prix)}`, onclick: () => { choisi = t.id; dessiner(); } },
            h("img", { class: "photo-produit", src: imageTelephone(t, couleurs[t.id] || t.couleurs[0], 58), alt: "", width: 58, height: 87 }),
            h("b", { class: "nom-produit", texte: t.nom }),
            h("small", { texte: `${t.marque} · ${t.reseau}` }),
            h("span", { class: "prix-produit", texte: f(t.prix) }),
            own ? h("small", { class: "possede", texte: "✅ À vous" }) : null);
        })));
    } else if (onglet === "comparer") {
      const modeles = compare.map((id) => TEL.telephone(id)).filter(Boolean);
      if (modeles.length < 2) {
        contenu = h("div", {}, h("p", { class: "note", texte: "Choisissez 2 ou 3 modèles dans l’onglet Téléphones (bouton « ⚖️ Comparer ») : leurs caractéristiques s’affichent côte à côte, la meilleure valeur est surlignée." }),
          h("button", { class: "b b-plein", type: "button", texte: "← Voir les téléphones", onclick: () => { onglet = "telephones"; dessiner(); } }));
      } else {
        const colonnes = modeles.map((T) => ({ T, go: TEL.stockageValide(T, stockages[T.id]) }));
        const ligne = (c) => {
          const vals = colonnes.map(({ T, go }) => c.valeur(T, go));
          const meilleur = c.meilleur === "bas" ? Math.min(...vals) : Math.max(...vals);
          const egaux = vals.every((x) => x === vals[0]);
          return h("tr", {}, h("th", { scope: "row", texte: c.nom }), ...colonnes.map(({ T, go }, i) => h("td", { class: !egaux && vals[i] === meilleur ? "meilleur" : "" }, c.texte ? c.texte(T, go) : f(vals[i]))));
        };
        contenu = h("div", {},
          h("div", { class: "table-tel" }, h("table", { class: "comparaison" },
            h("thead", {}, h("tr", {}, h("th", { texte: "" }), ...colonnes.map(({ T }) => h("th", { scope: "col" }, h("img", { src: imageTelephone(T, couleurs[T.id] || T.couleurs[0], 46), alt: "", width: 46, height: 69 }), h("b", { texte: T.nom }), h("small", { texte: T.marque }))))),
            h("tbody", {}, ...TEL.CARACTERISTIQUES.map(ligne)),
            h("tfoot", {}, h("tr", {}, h("td", {}), ...colonnes.map(({ T, go }) => h("td", {}, h("button", { class: "b b-plein", type: "button", texte: mes.some((x) => x.id === T.id) ? "Déjà à vous" : "Choisir", disabled: mes.some((x) => x.id === T.id) ? true : undefined, onclick: () => { choisi = T.id; onglet = "telephones"; dessiner(); } }), h("button", { class: "b", type: "button", "aria-label": `Retirer ${T.nom}`, texte: "✕", onclick: () => { compare = compare.filter((x) => x !== T.id); dessiner(); } }))))))),
          h("p", { class: "note", texte: "Le prix suit le stockage choisi (chaque cran coûte 12 % du prix de base). Les valeurs en surbrillance sont les meilleures." }));
      }
    } else if (onglet === "appareils") {
      contenu = h("div", {},
        h("p", { class: "note", texte: `Votre argent : ${f(argent)}. ${vie.parcelle ? "Les appareils sont livrés dans le stock de votre maison : posez-les en mode construction (touchez votre parcelle > Construire)." : "⚠️ Il vous faut une maison (parcelle) pour recevoir des appareils."}` }),
        h("div", { class: "grille-produits" }, ...E.APPAREILS.map((t) => {
          const d = Vie.MEUBLES[t];
          return h("div", { class: "fiche-produit" },
            h("div", { class: "emoji-produit", texte: d.emoji }),
            h("b", { class: "nom-produit", texte: d.nom }),
            h("small", { texte: `En stock à la maison : ${vie.stock?.[t] || 0}` }),
            h("span", { class: "prix-produit", texte: f(d.prix) }),
            h("button", { class: "b b-plein", type: "button", texte: "Acheter et faire livrer", disabled: !vie.parcelle || (!vie.admin && argent < d.prix) ? true : undefined, onclick: () => envoyer(m, { action: "electro-appareil", type: t }) }));
        })));
    } else {
      const actif = vie.telephone || "depart";
      const liste = [{ ...E.TELEPHONE_DEPART, couleur: E.TELEPHONE_DEPART.couleurs[0], depart: true }, ...mes.map((x) => ({ ...E.telephone(x.id), couleur: x.couleur, stockage: x.stockage, entree: x })).filter((x) => x.id)];
      contenu = h("div", {},
        h("p", { class: "note", texte: "La reprise : Electro Plus rachète votre téléphone 60 % de ce que vous l’avez payé, moins 3 % par jour. Le téléphone de départ ne se revend pas." }),
        h("div", { class: "grille-produits" }, ...liste.map((t) => {
          const reprise = t.entree ? TEL.prixReprise(t.entree) : 0;
          return h("div", { class: "fiche-produit" },
            h("img", { class: "photo-produit", src: imageTelephone(t, t.couleur, 70), alt: t.nom, width: 70, height: 105 }),
            h("b", { class: "nom-produit", texte: t.nom }),
            h("small", { texte: `${t.marque} · ${TEL.GAMMES[t.gamme].nom}${t.stockage ? ` · ${t.stockage} Go` : ""}` }),
            h("button", { class: `b${actif === t.id ? "" : " b-plein"}`, type: "button", disabled: actif === t.id ? true : undefined, texte: actif === t.id ? "✅ Utilisé" : "Utiliser", onclick: () => envoyer(m, { action: "telephone-choisir", id: t.id }) }),
            t.depart ? null : h("button", { class: "b", type: "button", texte: `Revendre · ${f(reprise)}`, onclick: () => { if (confirm(`Revendre ${t.nom} à Electro Plus pour ${f(reprise)} ?`)) envoyer(m, { action: "telephone-vendre", id: t.id }); } }));
        })));
    }
    corps.replaceChildren(puces, contenu);
  };
  dessiner();
  vv.panneauVie = dessiner;
  m.ui.ouvrirPanneau("📱 Electro Plus", corps, { large: true, onFermer: () => { if (vv.panneauVie === dessiner) vv.panneauVie = null; vitrine?.detruire(); vitrine = null; } });
}
