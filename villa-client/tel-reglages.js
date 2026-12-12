// L'appli Reglages : mon telephone (ses caracteristiques), le fond d'ecran, la luminosite, les sons, la batterie et le
// chargeur, le mode avion, les personnes bloquees. Les reglages sont ceux de l'appareil (voir tel-etat.js).
import { h } from "./interface.js";
import { FONDS } from "./tel-os.js";
import { batterie, galerie, telActif } from "./tel-etat.js";
import { GAMMES, nomLong } from "../lib/jeux/telephones.js";
import * as V from "../lib/jeux/ville.js";
import { NIVEAUX, NOMS, niveauAffichage, fixerAffichage } from "./affichage.js";

const interrupteur = (texte, aide, actif, changer) => h("button", { class: "reglage-ligne", type: "button", role: "switch", "aria-checked": String(Boolean(actif)), onclick: () => changer(!actif) },
  h("span", { class: "reglage-texte" }, h("b", { texte }), aide ? h("small", { texte: aide }) : null), h("i", { class: `interrupteur${actif ? " actif" : ""}`, "aria-hidden": "true" }));

export function appReglages(os, corps) {
  const m = os.m;
  const dessiner = async () => {
    const { T, cap, couleur } = telActif(m);
    const r = os.reglages;
    const photos = await galerie.lister(m.moi.id);
    const bloques = m.vieVille?.vie?.bloques || [];
    const n = Math.round(os.niveau);
    const lum = h("input", { type: "range", min: "35", max: "100", value: String(r.lum), "aria-label": "Luminosité", oninput: (e) => { os.reglages = { ...os.reglages, lum: Number(e.target.value) }; os.appliquerLuminosite(); }, onchange: (e) => os.changerReglage({ lum: Number(e.target.value) }) });
    const maj = (patch) => { os.changerReglage(patch); dessiner(); };
    const fonds = h("div", { class: "fonds-grille", role: "radiogroup", "aria-label": "Fond d’écran" },
      ...Object.entries(FONDS).map(([id, [nom, css]]) => h("button", { class: `fond-choix${r.fond === id ? " actif" : ""}`, type: "button", role: "radio", "aria-checked": String(r.fond === id), "aria-label": nom, title: nom, style: { background: css }, onclick: () => maj({ fond: id }) })),
      r.fond === "photo" ? h("button", { class: "fond-choix actif photo", type: "button", role: "radio", "aria-checked": "true", "aria-label": "Photo choisie", texte: "🖼️" }) : null);
    const L = V.lieu("electro");
    corps.replaceChildren(
      h("div", { class: "reg-modele" },
        h("span", { class: "reg-pastille", style: { background: couleur } }),
        h("div", {}, h("b", { texte: nomLong(T) }), h("small", { texte: `${GAMMES[T.gamme].emoji} ${GAMMES[T.gamme].nom} · ${cap.pouces} pouces · ${cap.reseau}` }))),
      h("ul", { class: "reg-specs" },
        h("li", {}, h("span", { texte: "📷 Appareil photo" }), h("b", { texte: `${T.photo.mp} Mpx · zoom ${cap.zoomMax}×${cap.nuit ? " · mode nuit" : ""}${cap.selfie ? "" : " · pas de caméra avant"}` })),
        h("li", {}, h("span", { texte: "💾 Stockage" }), h("b", { texte: `${photos.length} / ${cap.photosMax} photos (${cap.stockage} Go)` })),
        h("li", {}, h("span", { texte: "🔋 Batterie" }), h("b", { texte: `${T.batterie.mah} mAh · ${cap.autonomie} min d’écran · charge ${T.batterie.w} W` })),
        h("li", {}, h("span", { texte: "📶 Voix" }), h("b", { texte: cap.voixHD ? `Appels en voix HD (${cap.reseau})` : "Appels en voix standard (4G)" }))),
      m.vieVille && L ? h("button", { class: "b", type: "button", texte: "🛒 Changer de téléphone : Electro Plus", onclick: () => { const l = V.dansZone(m.controles.pos.x, m.controles.pos.z); if (l) m.vieVille.poserRepere(L.entree.x, L.entree.z, "Electro Plus", "electro"); os.ouvrirApp("carte"); } }) : "",
      h("h3", { texte: "🖼️ Fond d’écran" }), fonds,
      h("label", { class: "reglage-lum" }, h("span", { texte: "☀️ Luminosité" }), lum),
      interrupteur("🔒 Écran verrouillé à l’ouverture", "Il faut le déverrouiller (glisser vers le haut) à chaque fois.", r.verrou, (x) => maj({ verrou: x })),
      h("h3", { texte: "👁 Affichage de l’écran" }),
      h("div", { class: "aff-choix", role: "radiogroup", "aria-label": "Affichage de l’écran" },
        ...NIVEAUX.map((x) => h("button", { class: `b${niveauAffichage() === x ? " b-plein" : ""}`, type: "button", role: "radio", "aria-checked": String(niveauAffichage() === x), texte: NOMS[x], onclick: () => { fixerAffichage(x); dessiner(); } }))),
      h("p", { class: "note", texte: "Complet : tout. Essentiel : l’argent, le téléphone, le radar. Aucun : seulement les commandes, les gains et les dangers. Touche H (ou le bouton 👁 en haut) pour changer ; l’argent, les dangers et les demandes des autres joueurs restent toujours visibles." }),
      h("h3", { texte: "🔔 Sons" }),
      interrupteur("🔕 Silencieux", "Plus de sonnerie ni de bip de notification.", r.silence, (x) => maj({ silence: x })),
      interrupteur("📳 Vibreur", "Le téléphone vibre aux notifications (si l’appareil le permet).", r.vibreur, (x) => maj({ vibreur: x })),
      h("h3", { texte: "🔋 Batterie" }),
      h("div", { class: "reg-batterie" }, h("div", { class: "jauge-vie" }, h("span", { style: { width: `${n}%` } })), h("b", { texte: `${n} %${os.branche ? " · ⚡ en charge" : ""}` })),
      interrupteur("🔋 Mode économie", "Consomme 30 % de moins.", r.econo, (x) => maj({ econo: x })),
      h("button", { class: "b", type: "button", texte: os.branche ? "🔌 Débrancher le chargeur" : "🔌 Brancher le chargeur", onclick: () => { os.branche = !os.branche; batterie.fixer(m, os.niveau, os.branche); dessiner(); } }),
      h("p", { class: "note", texte: `Rangé dans la poche, le téléphone se recharge de ${cap.chargePoche} % par minute ; branché, de ${Math.round(cap.chargeBranche)} % par minute.` }),
      h("h3", { texte: "✈️ Réseau" }),
      interrupteur("✈️ Mode avion", "Plus d’appels ni de messages (la photo, la galerie et la carte marchent toujours).", r.avion, (x) => maj({ avion: x })),
      h("h3", { texte: "🚫 Personnes bloquées" }),
      h("p", { class: "note", texte: "Une personne bloquée ne peut plus vous écrire, vous appeler, vous inviter ni vous demander quoi que ce soit. Pour bloquer quelqu’un : approchez-vous et touchez « Bloquer »." }),
      ...(bloques.length ? bloques.map((id2) => h("div", { class: "ami" }, h("b", { texte: m.joueurs.get(id2)?.nom || `Membre n° ${id2}` }), h("button", { class: "b", type: "button", texte: "Débloquer", onclick: () => m.reseau.envoyer({ t: "vie", action: "debloquer", a: id2 }) }))) : [h("p", { texte: "Personne." })]),
    );
  };
  corps.classList.add("reglages-tel");
  os.surVie = dessiner;
  dessiner();
  // la batterie baisse (ou monte) pendant que l'appli est ouverte : le pourcentage suit celui de la barre du telephone (avant : fige a l'ouverture)
  const suivre = setInterval(() => {
    const n = Math.round(os.niveau);
    const b = corps.querySelector(".reg-batterie b"); const jauge = corps.querySelector(".reg-batterie .jauge-vie span");
    if (b) b.textContent = `${n} %${os.branche ? " · ⚡ en charge" : ""}`;
    if (jauge) jauge.style.setProperty("width", `${n}%`);
  }, 2000);
  return () => { clearInterval(suivre); if (os.surVie === dessiner) os.surVie = null; };
}
