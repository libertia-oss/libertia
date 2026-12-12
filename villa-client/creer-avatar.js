// La page « Creer mon avatar a partir d'une photo » (/villa/avatar/) : la photo est analysee sur l'appareil
// (visage-photo.js), l'avatar est dessine dans le nouveau style (style-avatar.js) et se retouche a la main.
// Page d'essai, a part de la villa : construite par outils/construire-avatar.mjs.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { eclairageDoux, COIFFURES, VISAGE_NEUTRE } from "./style-avatar.js";
import { creerAvatar } from "./avatar.js";
import { chargerPersonnages } from "./avatar-modele.js";
import { analyserPhoto } from "./visage-photo.js";
import { avatarDepuisAnalyse, blocForme } from "./avatar-photo.js";
import { reglagesCheveux } from "./cheveux-forme.js";
import { ARCHETYPES, archetype, silhouetteFinale } from "./corps-defaut.js";
import { analyserCorps } from "./analyse-corps.js";
import { CHOIX_AVATAR, COULEURS_TENUE } from "../lib/villa.js";

// ou trouver le moteur d'analyse (WebAssembly) et le modele du visage : sur le site, ou en local pour les essais
const ICI = document.body.dataset.visage || "/assets/villa/visage";
const BASE = { wasm: ICI, modele: document.body.dataset.modele || `${ICI}/face_landmarker.task`, segmenteur: document.body.dataset.segmenteur || `${ICI}/hair_segmenter.tflite`, pose: document.body.dataset.pose || `${ICI}/pose_landmarker_lite.task` };
const STYLES_CHOIX = { court: "Court", degrade: "Dégradé", afro: "Afro", boucles: "Bouclés", long: "Longs", tresses: "Tresses", locks: "Locks", nattes: "Nattes collées", queue: "Queue", chignon: "Chignon", rase: "Rasé", chauve: "Chauve" };
// une barbe type quand la photo n'en montrait pas et que la personne en veut une (carte 16 x 10 : le bas du visage)
const CARTE_BARBE = Array.from({ length: 10 }, (_, j) => Array.from({ length: 16 }, (_, i) => (j >= 4 && j <= 8 && i >= 3 && i <= 12 && !(j <= 5 && i >= 6 && i <= 9) ? "c" : "0")).join("")).join("");
// les accessoires de la villa (lib/villa.js) : ils se posent aussi sur un visage d'apres photo (chapeaux remis a l'echelle de la tete)
const ACCESSOIRES = { aucun: "Aucun", casquette: "Casquette", bonnet: "Bonnet", bob: "Bob", bandeau: "Bandeau", casque: "Casque", "lunettes-soleil": "Lunettes de soleil", foulard: "Foulard", collier: "Collier", boucles: "Boucles d'oreilles", montre: "Montre", sac: "Sac" };
let analyse = null;
const NOMS = { largeur: "Largeur du visage", machoire: "Mâchoire", menton: "Menton", yeuxEcart: "Écart des yeux", yeuxTaille: "Taille des yeux", ouverture: "Ouverture des yeux", nezLargeur: "Largeur du nez", nezLong: "Longueur du nez", bouche: "Largeur de la bouche", levres: "Épaisseur des lèvres" };
const $ = (id) => document.getElementById(id);

let avatar = { peau: "#8a5a36", yeux: "#4a3020", levres: "#7a4038", cheveux: "#1b1612", sourcils: "#1a1210", coiffure: "court", barbe: false, haut: "#2D9CF6", bas: "#1F2A44", chaussures: "#F4F4F2", tenue: "tshirt", typeBas: "pantalon", costume: "aucun", accessoire: "aucun", accessoire2: "aucun", visage: { ...VISAGE_NEUTRE } };
// les personnages (skins) de la villa : creations originales de Libertia, facon dessin anime
const PERSONNAGES = {
  aucun: ["🙂", "Mon avatar", "Ton visage et ta tenue"], dragon: ["🐉", "Petit dragon", "Ailes, queue et cornes"], licorne: ["🦄", "Licorne", "Corne dorée, crinière arc-en-ciel"],
  chat: ["🐱", "Chat", "Oreilles, moustaches et queue"], fee: ["🧚", "Fée", "Ailes et baguette magique"], princesse: ["👑", "Princesse", "Couronne, cape et sceptre"],
  sorciere: ["🧹", "Sorcière", "Chapeau pointu et balai"], magicien: ["🧙", "Magicien", "Chapeau étoilé et bâton"], vampire: ["🧛", "Vampire", "Grande cape et crocs"],
  zombie: ["🧟", "Zombie rigolo", "Bandage et habits déchirés"], squelette: ["💀", "Squelette", "Os peints et visage de crâne"], extraterrestre: ["👽", "Extraterrestre", "Antennes et grands yeux"],
  elfe: ["🏹", "Elfe archer", "Capuche, oreilles pointues, arc"], "super-heros": ["🦸", "Super-héros", "Cape et emblème"], justicier: ["🌙", "Justicier de la nuit", "Cagoule et cape"],
  ninja: ["🥷", "Ninja", "Cagoule et katana"], chevalier: ["🛡️", "Chevalier", "Armure, épée et bouclier"], pirate: ["🏴‍☠️", "Pirate", "Tricorne et sabre"],
  robot: ["🤖", "Robot", "Tête carrée et yeux lumineux"], astronaute: ["🧑‍🚀", "Astronaute", "Casque bulle et sac"], acrobate: ["🤸", "Héros acrobate", "Masque intégral"],
  savant: ["🧪", "Savant fou", "Blouse et fiole fluo"], cowboy: ["🤠", "Cow-boy", "Chapeau et foulard"], footballeur: ["⚽", "Footballeur star", "Maillot numéro 10"], aventurier: ["🎒", "Jeune aventurier", "Sac à dos et lampe"],
};
const TENUES = { tshirt: "T-shirt", sweat: "Sweat à capuche", chemise: "Chemise", polo: "Polo", veste: "Blouson", costume: "Costume", maillot: "Maillot", debardeur: "Débardeur", robe: "Robe", boubou: "Boubou" };

// ---- la vue 3D (portrait, qui tourne doucement)
const boite = $("vue3d");
const rendu = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
rendu.setPixelRatio(Math.min(2, devicePixelRatio));
boite.append(rendu.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#e3e6f5");
eclairageDoux(scene, rendu, RoomEnvironment);
const camera = new THREE.PerspectiveCamera(22, 1, 0.05, 50);
camera.position.set(0, 1.46, 2.0);
camera.lookAt(0, 1.36, 0);
let modele = null;
let vivant = null;
// l'avatar de la page, au format de la villa : c'est exactement ce que verront les autres joueurs
function versVilla() {
  if (analyse && analyse.geo) {
    // l'avatar d'apres photo : exactement ce que verront les autres joueurs (les reglages de la page par-dessus l'analyse)
    const r = { ...analyse, avatar: { ...analyse.avatar, peau: avatar.peau, yeux: avatar.yeux, cheveux: avatar.cheveux, sourcils: avatar.sourcils, levres: avatar.levres, coiffure: avatar.forme.cheveux.style, barbe: !!avatar.forme.barbe, lunettes: avatar.forme.lunettes === true }, forme: avatar.forme };
    return avatarDepuisAnalyse(r, { costume: avatar.costume, tenue: avatar.tenue, typeBas: avatar.typeBas, couleurTenue: avatar.haut, bas: avatar.bas, chaussures: avatar.chaussures, accessoire: avatar.accessoire, accessoire2: avatar.accessoire2 });
  }
  const V = { court: "court", degrade: "degrade", afro: "afro", tresses: "tresses", long: "long", chignon: "chignon", rase: "rase" };
  return {
    peau: avatar.peau, yeux: avatar.yeux, couleurCheveux: avatar.cheveux, pilosite: avatar.sourcils, cheveux: V[avatar.coiffure] || "court",
    barbe: avatar.barbe ? "courte" : "aucune", costume: avatar.costume, tenue: avatar.tenue, typeBas: avatar.typeBas, couleurTenue: avatar.haut, bas: avatar.bas, chaussures: avatar.chaussures, accessoire: avatar.accessoire, accessoire2: avatar.accessoire2,
    photo: { peau: avatar.peau, yeux: avatar.yeux, levres: avatar.levres, couleurCheveux: avatar.cheveux, visage: avatar.visage, lunettes: avatar.lunettes === true },
  };
}
function reconstruire() {
  if (modele) { scene.remove(modele); vivant?.liberer(); }
  vivant = creerAvatar(versVilla(), { nom: "" });
  vivant.tag.visible = false;
  modele = vivant.groupe;
  scene.add(modele);
}
const angle = new URLSearchParams(location.search).get("angle");
// le cadrage : le visage (portrait) ou le personnage en pied ; la vue tourne doucement (ou s'arrete)
let tourner = true;
const CADRES = { visage: { pos: [0, 1.46, 2.0], cible: [0, 1.36, 0] }, pied: { pos: [0, 1.0, 5.4], cible: [0, 0.92, 0] } };
function cadrer(nom) {
  const c = CADRES[nom];
  camera.position.set(...c.pos);
  camera.lookAt(...c.cible);
  document.querySelectorAll("[data-cadre]").forEach((b) => { if (b.dataset.cadre !== "tourner") b.classList.toggle("actif", b.dataset.cadre === nom); });
}
document.querySelectorAll("[data-cadre]").forEach((b) => b.addEventListener("click", () => {
  if (b.dataset.cadre === "tourner") { tourner = !tourner; b.classList.toggle("actif", tourner); b.setAttribute("aria-pressed", String(tourner)); return; }
  cadrer(b.dataset.cadre);
}));
document.querySelector('[data-cadre="tourner"]').classList.add("actif");
// les onglets
document.querySelectorAll("[data-onglet]").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll("[data-onglet]").forEach((o) => o.classList.toggle("actif", o === b));
  document.querySelectorAll("[data-panneau]").forEach((p) => p.classList.toggle("actif", p.dataset.panneau === b.dataset.onglet));
  // la tenue et le corps se jugent en pied, la coiffure et le visage de pres
  cadrer(["tenue", "corps", "personnages"].includes(b.dataset.onglet) ? "pied" : "visage");
  if (b.dataset.onglet === "personnages") vignettesPersonnages();
}));
function taille() {
  const l = boite.clientWidth;
  rendu.setSize(l, l, false);
}
addEventListener("resize", taille);
taille();
rendu.setAnimationLoop((t) => {
  if (modele) { if (tourner || angle !== null) modele.rotation.y = angle !== null ? Number(angle) : Math.sin(t / 2200) * 0.6; vivant?.animer(0.016, t / 1000, 0); }
  rendu.render(scene, camera);
});

// ---- les reglages
const coiffure = $("coiffure");
for (const [k, n] of Object.entries(STYLES_CHOIX)) coiffure.append(new Option(n, k));
void COIFFURES;
const curseurs = {};
for (const [k, n] of Object.entries(NOMS)) {
  const c = Object.assign(document.createElement("input"), { type: "range", min: 0.7, max: 2, step: 0.01, value: 1 });
  c.oninput = () => { avatar.visage[k] = Number(c.value); reconstruire(); };
  const l = document.createElement("label");
  l.append(n, c);
  $("reglages").append(l);
  curseurs[k] = c;
}
function afficherReglages() {
  coiffure.value = avatar.forme ? avatar.forme.cheveux.style : avatar.coiffure;
  $("barbe").checked = avatar.forme ? !!avatar.forme.barbe : !!avatar.barbe;
  $("lunettes").checked = avatar.forme ? avatar.forme.lunettes === true : avatar.lunettes === true;
  for (const k of ["peau", "yeux", "cheveux"]) $(k).value = avatar[k];
  $("accessoire").value = avatar.accessoire || "aucun"; $("accessoire2").value = avatar.accessoire2 || "aucun";
  afficherTuiles();
  // avec une photo, le visage vient de son vrai relief : les curseurs ne servent qu'au visage dessine (sans photo)
  for (const [k, c] of Object.entries(curseurs)) { c.value = avatar.visage[k]; c.disabled = Boolean(avatar.geo); c.title = avatar.geo ? "Le visage vient de votre photo (relief 3D)" : ""; }
}
coiffure.onchange = () => {
  avatar.coiffure = coiffure.value;
  // un autre style : ses reglages de depart (longueur, volume, frisure), en gardant la ligne du front de la personne
  if (avatar.forme) avatar.forme.cheveux = { ...reglagesCheveux({ cheveux: coiffure.value }), ligne: avatar.forme.cheveux.ligne || 0, style: coiffure.value };
  reconstruire();
};
$("barbe").onchange = () => {
  avatar.barbe = $("barbe").checked;
  if (avatar.forme) {
    if (!avatar.barbe) { delete avatar.forme.barbe; delete avatar.forme.moustache; }
    else if (!avatar.forme.barbe) avatar.forme.barbe = { type: "courte", densite: 0.7, carte: CARTE_BARBE };
  }
  reconstruire();
};
// ---- tuiles (coiffures, tenues) et nuanciers de couleurs
function tuiles(boite, choix, actuel, quand) {
  boite.replaceChildren(...Object.entries(choix).map(([k, n]) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "tuile" + (k === actuel ? " actif" : ""), textContent: n });
    b.dataset.valeur = k;
    b.onclick = () => { boite.querySelectorAll(".tuile").forEach((x) => x.classList.toggle("actif", x === b)); quand(k); };
    return b;
  }));
}
function nuancier(boite, couleurs, actuelle, quand) {
  boite.replaceChildren(...couleurs.map((c) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "teinte" + (c.toLowerCase() === String(actuelle).toLowerCase() ? " actif" : ""), title: c });
    b.style.background = c;
    b.onclick = () => { boite.querySelectorAll(".teinte").forEach((x) => x.classList.toggle("actif", x === b)); quand(c); };
    return b;
  }));
}
function afficherTuiles() {
  tuiles($("tuilesCoiffure"), STYLES_CHOIX, avatar.forme ? avatar.forme.cheveux.style : avatar.coiffure, (k) => { coiffure.value = k; coiffure.onchange(); });
  tuiles($("tuilesTenue"), TENUES, avatar.tenue, (k) => { avatar.tenue = k; reconstruire(); });
  nuancier($("nuancierCheveux"), CHOIX_AVATAR.couleurCheveux, avatar.cheveux, (c) => { avatar.cheveux = avatar.sourcils = c; $("cheveux").value = c; reconstruire(); });
  nuancier($("nuancierHaut"), COULEURS_TENUE, avatar.haut, (c) => { avatar.haut = c; reconstruire(); });
  nuancier($("nuancierBas"), CHOIX_AVATAR.bas, avatar.bas, (c) => { avatar.bas = c; reconstruire(); });
  nuancier($("nuancierChaussures"), CHOIX_AVATAR.chaussures, avatar.chaussures, (c) => { avatar.chaussures = c; reconstruire(); });
  $("typeBas").value = avatar.typeBas;
}
// ---- les personnages : des cartes avec une petite image 3D de chacun (dessinees une fois, a la demande)
function cartesPersonnages() {
  $("cartesPerso").replaceChildren(...Object.entries(PERSONNAGES).map(([k, [emoji, nom, desc]]) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "perso" + ((avatar.costume || "aucun") === k ? " actif" : "") });
    b.dataset.perso = k;
    // (des elements et du texte, jamais du HTML ecrit : aucun innerHTML dans le client, voir outils/audit/exploits.mjs)
    const vignette = Object.assign(document.createElement("span"), { className: "vignette" });
    vignette.append(Object.assign(document.createElement("span"), { className: "emoji", textContent: emoji }));
    b.append(vignette, Object.assign(document.createElement("b"), { textContent: nom }), Object.assign(document.createElement("small"), { textContent: desc }));
    b.onclick = () => {
      avatar.costume = k;
      $("cartesPerso").querySelectorAll(".perso").forEach((x) => x.classList.toggle("actif", x === b));
      reconstruire();
    };
    return b;
  }));
}
let vignettesFaites = false;
function vignettesPersonnages() {
  if (vignettesFaites) return;
  vignettesFaites = true;
  try {
    const r2 = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r2.setPixelRatio(1);
    r2.setSize(120, 160, false);
    const sc = new THREE.Scene();
    eclairageDoux(sc, r2, RoomEnvironment);
    sc.background = null;
    const cam = new THREE.PerspectiveCamera(24, 120 / 160, 0.1, 50);
    cam.position.set(0, 0.9, 4.2); cam.lookAt(0, 0.82, 0);
    const liste = Object.keys(PERSONNAGES);
    const suivant = (i) => {
      if (i >= liste.length) { r2.dispose(); return; }
      const k = liste[i];
      try {
        const base = { peau: avatar.peau, yeux: avatar.yeux, couleurCheveux: avatar.cheveux, cheveux: "court", tenue: avatar.tenue, couleurTenue: avatar.haut, bas: avatar.bas, chaussures: avatar.chaussures, costume: k };
        const v = k === "aucun" ? creerAvatar(versVilla(), { nom: "" }) : creerAvatar(base, { nom: "" });
        v.tag.visible = false;
        v.groupe.rotation.y = -0.35;
        sc.add(v.groupe);
        r2.render(sc, cam);
        const img = new Image();
        img.src = r2.domElement.toDataURL("image/png");
        img.alt = "";
        const place = $("cartesPerso").querySelector(`[data-perso="${k}"] .vignette`);
        if (place) place.replaceChildren(img);
        sc.remove(v.groupe); v.liberer();
      } catch { /* la carte garde son emoji */ }
      setTimeout(() => suivant(i + 1), 16);
    };
    suivant(0);
  } catch { /* pas de WebGL de plus : les emojis restent */ }
}
cartesPersonnages();
$("typeBas").onchange = () => { avatar.typeBas = $("typeBas").value; reconstruire(); };
for (const id of ["accessoire", "accessoire2"]) {
  for (const [k, n] of Object.entries(ACCESSOIRES)) $(id).append(new Option(n, k));
  $(id).onchange = () => {
    avatar[id] = $(id).value;
    // deux fois le meme accessoire : le second s'efface
    if (avatar.accessoire2 === avatar.accessoire && avatar.accessoire !== "aucun") { avatar.accessoire2 = "aucun"; $("accessoire2").value = "aucun"; }
    reconstruire();
  };
}
for (const k of ["peau", "yeux", "cheveux"]) $(k).oninput = () => { avatar[k] = $(k).value; if (k === "cheveux") avatar.sourcils = $(k).value; reconstruire(); };

// ---- le corps : une silhouette par defaut (d'apres le visage), reglable, ou celle d'une photo en pied (facultative)
const sil = $("silhouette");
for (const a of ARCHETYPES) sil.append(new Option(a.nom, a.id));
sil.append(new Option("D'après ma photo en pied", "photo"));
sil.append(new Option("Réglé à la main", "perso"));
let paramsCorps = { ...archetype("moyen").p };
let paramsPhotoPied = null;
function appliquerCorps(garderId = false) {
  if (!avatar.forme) return;
  const c = avatar.forme.corps || (avatar.forme.corps = { carrure: 1, embonpoint: 1, cou: 1 });
  c.genre = $("genre").value || undefined;
  c.tailleCm = Number($("tailleCm").value);
  c.silhouette = silhouetteFinale(paramsCorps, { genre: c.genre, tailleCm: c.tailleCm, cou: c.cou || 1, longBras: Number($("longBras").value), longJambes: Number($("longJambes").value) });
  if (!garderId) c.archetype = sil.value;
  reconstruire();
}
function afficherCorps() {
  const c = avatar.forme && avatar.forme.corps;
  if (!c) return;
  if (c.archetype && [...sil.options].some((o) => o.value === c.archetype)) sil.value = c.archetype;
  $("corpulence").value = paramsCorps.E; $("carrure").value = paramsCorps.ep; $("hanches").value = paramsCorps.hj;
  if (c.genre) $("genre").value = c.genre;
  document.querySelectorAll("#choixGenre button").forEach((b) => b.classList.toggle("actif", b.dataset.genre === ($("genre").value || "")));
  if (c.silhouette && c.silhouette.longBras) $("longBras").value = c.silhouette.longBras;
  if (c.silhouette && c.silhouette.longJambes) $("longJambes").value = c.silhouette.longJambes;
  document.querySelectorAll("#formes .forme").forEach((b) => b.classList.toggle("actif", b.dataset.forme === sil.value));
  if (c.tailleCm) $("tailleCm").value = c.tailleCm;
  $("tailleTexte").textContent = `${$("tailleCm").value} cm`;
}
$("genre").onchange = () => appliquerCorps(true);
document.querySelectorAll("#choixGenre button").forEach((b) => b.addEventListener("click", () => {
  $("genre").value = b.dataset.genre;
  document.querySelectorAll("#choixGenre button").forEach((x) => x.classList.toggle("actif", x === b));
  appliquerCorps(true);
}));
for (const id of ["longBras", "longJambes"]) $(id).oninput = () => appliquerCorps(true);
// les formes : de petites silhouettes dessinees (epaules, taille, hanches) qu'on touche
function dessinForme(p) {
  const ep = 15 * p.ep, ta = 11 * p.E * (p.whr || 1) ** 0.6, ha = 14 * p.hj * Math.sqrt(p.E), j = 5 * Math.sqrt(p.E);
  return `<svg viewBox="0 0 60 100" aria-hidden="true"><circle cx="30" cy="12" r="8"/><path d="M${30 - ep} 26 Q30 22 ${30 + ep} 26 L${30 + ta} 50 L${30 + ha} 62 L${30 + ha - 2} 64 L${32 + j} 96 L${32} 96 L30 66 L${28} 96 L${28 - j} 96 L${30 - ha + 2} 64 L${30 - ha} 62 L${30 - ta} 50 Z"/><path d="M${30 - ep} 27 L${30 - ep - 4} 58 M${30 + ep} 27 L${30 + ep + 4} 58" stroke-width="5" stroke-linecap="round" fill="none"/></svg>`;
}
$("formes").replaceChildren(...ARCHETYPES.map((a) => {
  const b = Object.assign(document.createElement("button"), { type: "button", className: "forme", innerHTML: `${dessinForme(a.p)}<span>${a.nom}</span>` });
  b.dataset.forme = a.id;
  b.onclick = () => { sil.value = a.id; sil.onchange(); };
  return b;
}));
let archetypeDepart = "moyen";
$("corpsDepart").onclick = () => {
  sil.value = archetypeDepart; $("longBras").value = 1; $("longJambes").value = 1;
  sil.onchange();
};
$("tailleCm").oninput = () => { $("tailleTexte").textContent = `${$("tailleCm").value} cm`; appliquerCorps(true); };
sil.onchange = () => {
  if (sil.value === "photo") { if (paramsPhotoPied) paramsCorps = { ...paramsPhotoPied }; }
  else if (sil.value !== "perso") paramsCorps = { ...archetype(sil.value).p };
  appliquerCorps(); afficherCorps();       // d'abord enregistrer le choix, puis mettre la page a jour (sinon l'ancien choix revenait)
};
for (const [id, cle] of [["corpulence", "E"], ["carrure", "ep"], ["hanches", "hj"]]) {
  $(id).oninput = () => { paramsCorps[cle] = Number($(id).value); sil.value = "perso"; appliquerCorps(); afficherCorps(); };
}
function verifierConsentementCorps() {
  const ok = $("age").checked && $("accord").checked;
  $("fichierCorps").disabled = !ok;
  $("choisirCorps").classList.toggle("inactif", !ok);
}
$("age").addEventListener("change", verifierConsentementCorps);
$("accord").addEventListener("change", verifierConsentementCorps);
$("fichierCorps").onchange = async () => {
  const f = $("fichierCorps").files[0];
  if (!f) return;
  $("etatCorps").textContent = "Analyse de la silhouette…";
  const img = new Image();
  img.onload = async () => {
    try {
      const r = await analyserCorps(img, BASE);
      if (!r.ok) { $("etatCorps").textContent = r.message; return; }
      paramsPhotoPied = { ...r.parametres };
      paramsCorps = { ...r.parametres };
      sil.value = "photo";
      appliquerCorps(); afficherCorps();
      $("etatCorps").textContent = r.avertissement || "✅ Silhouette prise sur votre photo en pied. Vous pouvez l'ajuster.";
    } catch (e) { $("etatCorps").textContent = "L'analyse du corps n'a pas marché sur cet appareil : on garde la silhouette choisie."; }
    URL.revokeObjectURL(img.src);
  };
  img.onerror = () => { $("etatCorps").textContent = "Image illisible."; };
  img.src = URL.createObjectURL(f);
};

// ---- la photo
async function traiter(img) {
  $("etat").textContent = "Analyse du visage…";
  const toile = document.createElement("canvas");
  toile.width = img.naturalWidth;
  toile.height = img.naturalHeight;
  const ctx = toile.getContext("2d");
  ctx.drawImage(img, 0, 0);
  $("photo").replaceChildren(toile);
  try {
    const r = await analyserPhoto(img, BASE);
    analyse = r.ok ? r : null;
    window.resultat = r.ok ? { ok: true, avatar: r.avatar, mesures: r.mesures, avertissement: r.avertissement, forme: r.forme } : r;
    document.body.dataset.resultat = JSON.stringify(window.resultat);
    if (!r.ok) { $("etat").textContent = r.message; return; }
    // on montre les points trouves, pour qu'on voie que la photo a ete comprise
    ctx.fillStyle = "#3ee07f";
    const t = Math.max(1.5, toile.width / 500);
    for (const p of r.points) ctx.fillRect(p.x - t / 2, p.y - t / 2, t, t);
    avatar = { ...avatar, ...r.avatar, visage: { ...VISAGE_NEUTRE, ...r.avatar.visage }, tex: r.texStock || null, geo: r.geo || null, forme: r.forme && r.geo ? JSON.parse(JSON.stringify({ ...r.forme, cheveux: r.forme.cheveux || { style: "court" } })) : null };
    {
      const c = avatar.forme && avatar.forme.corps;
      const ar = c && c.archetype ? archetype(c.archetype) : null;
      if (ar) { paramsCorps = { ...ar.p }; archetypeDepart = ar.id; }
      afficherCorps();
      if (avatar.forme) appliquerCorps(true);       // la fille / le garcon et la taille deja choisis s'appliquent au nouveau visage
    }
    afficherReglages();
    reconstruire();
    $("etat").textContent = r.avertissement || "✅ Avatar créé ! Retouchez ce que vous voulez.";
  } catch (e) {
    window.resultat = { ok: false, message: String(e) };
    document.body.dataset.resultat = JSON.stringify(window.resultat);
    $("etat").textContent = "L'analyse n'a pas marché sur cet appareil : " + e.message;
  }
}
function charger(url) {
  const img = new Image();
  img.onload = () => traiter(img);
  img.onerror = () => { $("etat").textContent = "Image illisible."; window.resultat = { ok: false, message: "image" }; };
  img.src = url;
}
// ---- consentement : rien ne s'ouvre avant d'avoir coche les deux cases (13 ans minimum, accord pour l'analyse)
function verifierConsentement() {
  const ok = $("age").checked && $("accord").checked;
  $("fichier").disabled = !ok;
  $("choisir").classList.toggle("inactif", !ok);
  $("choisir").setAttribute("aria-disabled", String(!ok));
}
$("age").onchange = $("accord").onchange = verifierConsentement;
verifierConsentement();
$("fichier").onchange = () => { const f = $("fichier").files[0]; if (f) charger(URL.createObjectURL(f)); };

// ---- garder cet avatar pour la villa (22/10/2026 : il n'y avait aucun bouton pour finir)
// L'avatar de la villa est fait de choix connus (lib/villa.js) : on prend, pour le teint, les yeux et les cheveux, la
// couleur permise la plus proche de celle de la photo ; les autres choix (tenue, accessoires...) restent les siens.
const proche = (hex, liste) => {
  const c = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const [r, g, b] = c(hex);
  let meilleur = liste[0];
  let d0 = Infinity;
  for (const x of liste) { const [r2, g2, b2] = c(x); const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2; if (d < d0) { d0 = d; meilleur = x; } }
  return meilleur;
};
const COIFFURE_VILLA = { court: "court", degrade: "degrade", afro: "afro", tresses: "tresses", long: "long", chignon: "chignon", rase: "rase", chauve: "chauve", boucles: "boucles", locks: "locks", nattes: "nattes", queue: "queue" };
async function utiliser() {
  const bouton = $("utiliser");
  const etat = $("etat");
  bouton.disabled = true;
  etat.textContent = "Enregistrement…";
  try {
    const lire = await fetch("/api/villa/avatar", { credentials: "same-origin", headers: { accept: "application/json" } });
    const d = await lire.json().catch(() => ({}));
    if (lire.status === 401) { etat.replaceChildren(); etat.append("Connectez-vous d’abord : ", Object.assign(document.createElement("a"), { href: "/jouer/", textContent: "la page d’entrée" })); return; }
    if (!d.ok) { etat.textContent = d.message || "Impossible de lire votre avatar."; return; }
    const C = d.choix;
    const neuf = {
      ...d.avatar,
      peau: proche(avatar.peau, C.peau),
      yeux: proche(avatar.yeux, C.yeux),
      couleurCheveux: proche(avatar.cheveux, C.couleurCheveux),
      cheveux: COIFFURE_VILLA[avatar.forme ? avatar.forme.cheveux.style : avatar.coiffure] || d.avatar.cheveux,
      barbe: avatar.barbe ? (d.avatar.barbe !== "aucune" ? d.avatar.barbe : "courte") : "aucune",
      accessoire: avatar.accessoire || "aucun", accessoire2: avatar.accessoire2 || "aucun",
      tenue: avatar.tenue, typeBas: avatar.typeBas, couleurTenue: avatar.haut, bas: avatar.bas, chaussures: avatar.chaussures, costume: avatar.costume || "aucun",
      // les couleurs exactes et les proportions (jamais la photo) : c'est ce qui rend l'avatar ressemblant dans la villa
      photo: {
        peau: avatar.peau, yeux: avatar.yeux, levres: avatar.levres, couleurCheveux: avatar.cheveux,
        visage: avatar.visage, lunettes: $("lunettes").checked, ...(avatar.forme ? blocForme(avatar.forme) : {}), ...(avatar.tex ? { tex: avatar.tex } : {}), ...(avatar.geo ? { geo: avatar.geo } : {}), consenti: new Date().toISOString().slice(0, 10),
      },
    };
    const r = await fetch("/api/villa/avatar", { method: "POST", credentials: "same-origin", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ avatar: neuf }) });
    const res = await r.json().catch(() => ({}));
    if (!res.ok) { etat.textContent = res.message || "Enregistrement impossible."; return; }
    etat.replaceChildren();
    etat.append("✅ C’est enregistré ! ", Object.assign(document.createElement("a"), { href: "/villa/", textContent: "Entrer dans la villa avec mon avatar →" }));
  } catch {
    etat.textContent = "Pas de connexion pour l’instant.";
  } finally {
    bouton.disabled = false;
  }
}
$("utiliser")?.addEventListener("click", utiliser);
$("lunettes").onchange = () => { avatar.lunettes = $("lunettes").checked; if (avatar.forme) avatar.forme.lunettes = avatar.lunettes; reconstruire(); };

// ---- supprimer : retire de mon profil tout ce qui vient de la photo (le reste de l'avatar est gardé)
async function supprimer() {
  const etat = $("etat");
  if (!confirm("Supprimer mon avatar d'après photo ? Les autres joueurs verront de nouveau un avatar ordinaire.")) return;
  try {
    const r = await fetch("/api/villa/avatar", { method: "DELETE", credentials: "same-origin", headers: { accept: "application/json" } });
    const res = await r.json().catch(() => ({}));
    etat.textContent = res.ok ? "✅ Avatar d'après photo supprimé de votre profil." : r.status === 401 ? "Connectez-vous d'abord (page d'entrée)." : res.message || "Suppression impossible.";
  } catch {
    etat.textContent = "Pas de connexion pour l’instant.";
  }
}
$("supprimer")?.addEventListener("click", supprimer);

afficherReglages();
reconstruire();
// l'avatar d'apres photo a le style de la villa (modeles Quaternius) : des qu'ils sont charges, on le refait ; s'ils ne se chargent pas, l'ancien rendu reste
chargerPersonnages().then((ok) => { if (ok) reconstruire(); }).catch(() => {});
const test = new URLSearchParams(location.search).get("test");
if (test) charger(test);
else window.resultat = null;
