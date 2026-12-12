// La carte de Soléra, facon GTA : une grande carte qu'on deplace et qu'on zoome (souris, doigts), tous les lieux
// avec leur icone, la villa de Libertia (au bout de la navette), ma position et ma voiture, un repere (la destination) pose
// d'un toucher ; et le petit radar rond du coin de l'ecran, qui suit le joueur. Rien a telecharger : tout est dessine.
import { nomVilleActive as NV, villeActive } from "./ville-active.js";
import { endroitActuel } from "./lieux-ville.js";
import * as VV from "../lib/jeux/villes.js";
import { PAYS } from "../lib/jeux/pays.js";
import * as Courses from "../lib/jeux/courses-pays.js";
import * as Y from "../lib/jeux/voyages.js";
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Vector3 } from "three";
import * as V from "../lib/jeux/ville.js";
import { identifiant } from "../lib/jeux/encheres-rues.js";
import { h } from "./interface.js";
import { ANCRE, SORTIE_VILLE } from "../lib/jeux/cartes/placement.js";
import { RADAR, versRadar } from "./repere-carte.js";
import { creerReseau, itineraire } from "./itineraire.js";
import { creerCacheFond, dessinerPays, poserFondPays, TUILES_CARTE, MARGE_PAYS } from "./fond-carte.js";
import { COUL, OPACITE_BATIMENT, AXE_POINTILLES, AXE_LARGEUR, CONTOUR_BATIMENT, TEXTE, BADGE, POLICE_EMOJI, police, teinteDe } from "./style-carte.js";

export const ICONES = {
  commissariat: "🚓", prison: "⛓️", route: "🛣️",
  "ma-maison": "🏠",
  gare: "🚌", alaba: "🍹", garba: "🍛", "resto-bistro": "☕", "resto-terrasse": "🍖", "resto-grill": "🍔", "resto-gala": "🕯️", marche: "🧺", supermarche: "🛒", concession: "🚗", station: "⛽", banque: "🏦",
  "palais-sports": "🏟️", piscine: "🏊", culture: "🎭", stade: "⚽", chu: "🏥", esatic: "🎓", hippodrome: "🚴",
  "gare-lagunaire": "⛴️", port: "⚓", late: "🎰", marina: "⚓", "ile-late": "🏝️", "ile-palmes": "🌴", lotissement: "🏠", plage: "🏖️", jeux: "🎮", villa: "🏡", animalerie: "🐾", electro: "📱", garage: "🔧", galerie: "🛍️", aeroport: "✈️", aerogare: "✈️", "gare-maritime": "🚢", peage: "🛣️",
};
const COULEURS = {
  "ma-maison": "#22C55E",
  gare: "#16A34A", alaba: "#FF4FD8", garba: "#F59E0B", marche: "#DC2626", supermarche: "#EF4444", concession: "#38BDF8", station: "#DC2626",
  banque: "#1E3A8A", "palais-sports": "#0EA5E9", piscine: "#0EA5E9", culture: "#B45309", stade: "#16A34A", chu: "#DC2626", esatic: "#F97316",
  hippodrome: "#16A34A", "gare-lagunaire": "#0EA5E9", port: "#64748B", lotissement: "#F97316", plage: "#F2C230", jeux: "#A855F7", animalerie: "#EC4899", electro: "#2563EB", garage: "#F59E0B", galerie: "#6366F1", aerogare: "#38BDF8", "gare-maritime": "#0EA5E9", peage: "#F97316",
};
// ce qu'on y fait (une ligne par lieu, pour la fiche)
export const SERVICES = {
  "ma-maison": "Votre maison : dormir, vous laver, cuisiner, ranger vos affaires. Un taxi vous dépose devant.",
  gare: "Taxis, vélos de location, navette vers la villa de Libertia.",
  alaba: "Bar (boissons, vins, cocktails), danse, musique, tables.",
  garba: "Garba et plats de rue.",
  marche: "Fruits, légumes et plats à petit prix.",
  supermarche: "Courses, rayons, petit boulot de caissier.",
  concession: "Acheter et essayer des véhicules.",
  station: "Station-service du boulevard.",
  banque: "Distributeur, envoyer de l’argent à un ami.",
  "palais-sports": "Séance de sport, matchs.",
  piscine: "Natation : course de 50 m.",
  culture: "Spectacles et expositions.",
  stade: "Foot de quartier avec les amis.",
  chu: "Se faire soigner.",
  esatic: "Bibliothèque, amphi, concours de maths, guerre des clans.",
  hippodrome: "Course de vélo.",
  "gare-lagunaire": "Bateau-bus sur la lagune.",
  port: "Quais et conteneurs.",
  lotissement: "Réclamer une parcelle et construire sa maison.",
  plage: "Plage publique : baignade, transats, volley, paillote.",
  jeux: "Salle de jeux : arcade, Rubik, jeux à plusieurs.",
  galerie: "Boutiques des entrepreneurs : achetez chez les joueurs.",
  garage: "Réparer ses voitures abîmées (chocs). Entrée ouverte aux voitures.",
  electro: "Téléphones de toutes les gammes, ordinateurs, consoles, télévisions livrés à la maison.",
  animalerie: "Adopter un animal de compagnie, nourriture et jouets, vétérinaire.",
  villa: "La villa de Libertia : la navette part de la gare routière.",
  aerogare: "Comptoir des vols vers les autres villes (12 s d’embarquement), à deux pas du centre.",
  "gare-maritime": "Bateau vers les autres villes : moins cher que l’avion, traversée plus longue.",
  "resto-bistro": "Restaurant café : petit-déjeuner, gâteaux, glaces, boissons, à table.",
  "resto-terrasse": "Restaurant terrasse : poulet, brochettes, plats du pays, à table.",
  "resto-grill": "Restaurant grill rapide : sandwichs, chips, plats de rue, à table.",
  "resto-gala": "Restaurant de gala : repas raffiné, rendez-vous à deux, à table.",
  peage: "La route des villes : on paie le péage et on arrive avec SA voiture (Mizukaze est le carrefour).",
};
export const VILLA_CLUB = { id: "villa", nom: "Villa de Libertia", entree: { x: 177.5, z: 227 } };

// ---------------------------------------------------------------- le fond (dessine une fois)
export const PX = 2;
export const X0 = -45;
export const Z0 = -20;
const X1 = 425;
const Z1 = 1700;                                   // la ville (jusqu'a 450) et la mer au sud
let fond = null;
// (pays) chaque ville a SA carte : le sol, l'eau et les ilots suivent son climat (neige de Givrelac, sable de Sanbara, desert rouge de
// Sierra Dorada...), ses quartiers propres sont dessines a leur couleur, ses pistes de course et les badges de ses activites aussi
// la pastille d'une activite (meme dessin dans l'ancienne ville et dans le pays)
let ctxBadge = null;
const badge = (x, z, emoji) => {
  const g = ctxBadge;
  g.fillStyle = BADGE.fond; g.beginPath(); g.arc(x, z, BADGE.rayon, 0, 7); g.fill();
  g.strokeStyle = BADGE.contour; g.lineWidth = BADGE.contourLargeur; g.stroke();
  g.font = `${BADGE.taille}px ${POLICE_EMOJI}`; g.fillStyle = BADGE.encre; g.fillText(emoji, x, z + 5);
};
const ROLES_EMOJI = { bijouterie: "💎", cheval: "🐎", quad: "🏁", moto: "🏍️", stand: "🎯", stand2: "🏹", paris: "🏇" };
// (ville, px, zMax, lieux) : la ville jouee par defaut ; l'autre ville du pays se dessine aussi (plus petite, sans la mer : voir fondSoeur)
function creerFond(ville = villeActive(), PX = 2, Z1 = 1700, lieux = V.LIEUX) {
  const T = teinteDe(ville);
  const c = document.createElement("canvas");
  c.width = (X1 - X0) * PX;
  c.height = (Z1 - Z0) * PX;
  const g = c.getContext("2d");
  const R = (x0, x1, z0, z1, couleur) => { g.fillStyle = couleur; g.fillRect((x0 - X0) * PX, (z0 - Z0) * PX, (x1 - x0) * PX, (z1 - z0) * PX); };
  R(X0, X1, Z0, Z1, T.sol);
  // la lagune (ou le lac gele) et le pont ; la mer au sud, la plage du port, le chenal
  R(X0, V.BORD_LAGUNE, Z0, Z1, T.eau);
  R(X0, X1, V.SUD_VILLE, Z1, T.mer);
  R(V.BORD_LAGUNE, X1, V.SUD_VILLE, V.RIVAGE, COUL.sable);
  R(V.CHENAL.x0, V.CHENAL.x1, V.SUD_VILLE, V.RIVAGE, COUL.chenal);
  R(X0, V.BORD_LAGUNE, V.PONT.z - V.PONT.l / 2, V.PONT.z + V.PONT.l / 2, COUL.pont);
  // les ilots
  for (const [x0, x1] of V.COLONNES) {
    const rangees = x0 === 359 ? [[0, 181], [199, 300], [303, 450]] : V.RANGEES;
    for (const [z0, z1] of rangees) { R(x0, x1, z0, z1, T.ilot); R(x0 + 3, x1 - 3, z0 + 3, z1 - 3, T.coeur); }
  }
  // les rues
  for (const v of V.VOIES) { R(Math.max(v.x0, V.BORD_LAGUNE), v.x1, v.z0, v.z1, COUL.route); }
  g.strokeStyle = COUL.routeAxe;
  g.lineWidth = AXE_LARGEUR * PX;
  g.setLineDash(AXE_POINTILLES.map((u) => u * PX));
  for (const v of V.VOIES) {
    g.beginPath();
    if (v.sens === "ns") { g.moveTo(((v.x0 + v.x1) / 2 - X0) * PX, (v.z0 - Z0) * PX); g.lineTo(((v.x0 + v.x1) / 2 - X0) * PX, (v.z1 - Z0) * PX); }
    else { g.moveTo((Math.max(v.x0, V.BORD_LAGUNE) - X0) * PX, ((v.z0 + v.z1) / 2 - Z0) * PX); g.lineTo((v.x1 - X0) * PX, ((v.z0 + v.z1) / 2 - Z0) * PX); }
    g.stroke();
  }
  g.setLineDash([]);
  // les lieux
  for (const l of lieux) {
    const c0 = COULEURS[l.id] || l.couleur || COUL.batiment;
    g.fillStyle = `${c0}${OPACITE_BATIMENT}`;
    g.fillRect((l.x0 - X0) * PX, (l.z0 - Z0) * PX, (l.x1 - l.x0) * PX, (l.z1 - l.z0) * PX);
    g.strokeStyle = c0;
    g.lineWidth = CONTOUR_BATIMENT * PX;
    g.strokeRect((l.x0 - X0) * PX, (l.z0 - Z0) * PX, (l.x1 - l.x0) * PX, (l.z1 - l.z0) * PX);
  }
  // les iles (lagon turquoise, sable, herbe) et les pontons
  for (const i of V.ILES) {
    const disque = (r, couleur) => { g.fillStyle = couleur; g.beginPath(); g.arc((i.cx - X0) * PX, (i.cz - Z0) * PX, r * PX, 0, Math.PI * 2); g.fill(); };
    disque(i.rSand + 18, COUL.lagon);
    disque(i.rSand, COUL.sable);
    disque(i.rLand, i.id === "phare" ? COUL.roc : COUL.herbe);
  }
  for (const p of V.PONTONS) R(p.x0, p.x1, p.z0, p.z1, p.couleur || COUL.ponton);
  // la piste du velo et le bassin
  g.strokeStyle = COUL.piste;
  g.lineWidth = V.PISTE_VELO.largeur * PX;
  g.beginPath();
  for (let i = 0; i <= 120; i++) { const p = V.pointVelo(i / 120); const x = (p.x - X0) * PX; const z = (p.z - Z0) * PX; if (i) g.lineTo(x, z); else g.moveTo(x, z); }
  g.closePath();
  g.stroke();
  R(V.BASSIN.x0, V.BASSIN.x1, V.BASSIN.z0, V.BASSIN.z1, COUL.bassin);
  // les pistes de course de la ville (quad, moto) : un anneau en pointilles
  g.strokeStyle = COUL.piste2; g.lineWidth = 2.4 * PX; g.setLineDash([5 * PX, 3 * PX]);
  for (const id of Courses.pistesDe(ville)) {
    const geo = Courses.geometrie(Courses.PISTES[id]);
    if (!geo) continue;
    g.beginPath();
    geo.points.forEach((p, i) => { const x = (p.x - X0) * PX; const z = (p.z - Z0) * PX; if (i) g.lineTo(x, z); else g.moveTo(x, z); });
    g.closePath(); g.stroke();
  }
  g.setLineDash([]);
  return c;
}
export const fondVille = () => fond || (fond = creerFond());

// ---------------------------------------------------------------- le PAYS sur la meme carte (facon GTA)
// Les deux villes d'un pays sont sur la meme carte : la capitale a l'ouest, l'autre ville a l'est, reliees par la route nationale
// (le boulevard de la capitale continue vers l'est et arrive sur le Pont des Mouettes de l'autre ville). DX : le decalage (m) de
// l'autre ville dans les coordonnees de la ville jouee.
const ROUTE_CARTE = 320;                                      // la longueur dessinee de la route nationale (m)
const Z_SOEUR = 470;                                          // l'autre ville : sans la mer du sud (memoire du telephone)
export function paysCarte() {
  const ici = villeActive();
  const soeur = Y.soeurDe(ici);
  if (!soeur) return null;
  const largeur = V.LOCAL.x1 - V.LOCAL.x0;
  const DX = (Y.estCapitale(ici) ? 1 : -1) * (largeur + ROUTE_CARTE);
  return { ici, soeur, DX, nom: VV.VILLES[soeur].nom, emoji: VV.VILLES[soeur].emoji, sortie: Y.sortieNationale(ici).sortie,
    route: Y.estCapitale(ici) ? [V.LOCAL.x1, V.LOCAL.x1 + ROUTE_CARTE] : [V.LOCAL.x0 - ROUTE_CARTE, V.LOCAL.x0] };
}
// les lieux d'une autre ville que celle jouee : le plan commun, sans les quartiers propres de la ville jouee, avec les siens
function lieuxDeVille(ville) {
  const propresIci = new Set(VV.lieuxPropresDe(villeActive()).map((q) => q.id));
  const noms = VV.villeDe(ville).lieux || {};
  return [...V.LIEUX.filter((l) => !propresIci.has(l.id)), ...VV.lieuxPropresDe(ville)].filter((l) => l.x0 !== undefined && l.entree)
    .map((l) => ({ ...l, nom: noms[l.id] || l.nom }));
}
let fondS = null;
const fondSoeur = (p) => fondS || (fondS = creerFond(p.soeur, 1, Z_SOEUR, lieuxDeVille(p.soeur)));
let lieuxS = null;
const lieuxSoeur = (p) => lieuxS || (lieuxS = lieuxDeVille(p.soeur).map((l) => ({ id: l.id, nom: l.nom.replace(/\s*\(.*\)$/, ""), cx: (l.x0 + l.x1) / 2 + p.DX, cz: (l.z0 + l.z1) / 2, lieu: l })));

// ---------------------------------------------------------------- (fusion, 11/11) la carte NEUVE du pays autour de l'ancienne ville
// La carte du pays (Port-Akwa, Kedengo, routes, foret, mer...) est a l'est de l'ancienne ville, dans le meme repere : un point (x, z) de la carte
// est en (x - ANCRE.x, z - ANCRE.z) dans les coordonnees locales de la ville. Elle se dessine sous la ville, sur la grande carte et le radar.
let paysActif = null;                                     // { C, monde } (vieville.js, une fois la carte construite)
// Le fond du pays est redessine a la resolution reelle de l'ecran, en tuiles dessinees a la demande (fond-carte.js) :
// un cache pour la grande carte, un pour le radar (memoire bornee).
const creerCanevas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function cacheFondPays(max = TUILES_CARTE) {
  const { C, monde } = paysActif;
  const t = C.taille || { x0: 0, z0: 0, x1: 3400, z1: 2450 };
  const limites = { x0: t.x0 - ANCRE.x - MARGE_PAYS, z0: t.z0 - ANCRE.z - MARGE_PAYS, x1: t.x1 - ANCRE.x + MARGE_PAYS, z1: t.z1 - ANCRE.z + MARGE_PAYS };
  return creerCacheFond({ limites, max, creer: creerCanevas, dessiner: (g, ech, x0, z0) => dessinerPays(g, C, monde?.routes, ANCRE, ech, x0, z0, teinteDe(villeActive())) });
}
let fondCarte = null; let fondRadar = null;
let reseau = null; let chemin = { cle: "", pts: null, x: 0, z: 0 };
export const brancherPaysCarte = (pays) => { paysActif = pays?.C ? pays : null; fondCarte = null; fondRadar = null; fondTel = null; reseau = null; chemin = { cle: "", pts: null, x: 0, z: 0 }; };
// (D3) le trajet du repere par les routes de la ville neuve, en coordonnees locales : null = ligne droite (pas de ville neuve, ou aucune route proche).
// Recalcule quand le repere change ou quand le joueur s'est deplace de plus de 25 m.
export function cheminRepere(pos, repere) {
  if (!paysActif || !repere) return null;
  const cle = `${repere.x},${repere.z}`;
  if (chemin.cle === cle && Math.hypot(pos.x - chemin.x, pos.z - chemin.z) < 25) return chemin.pts;
  reseau = reseau || creerReseau(paysActif.monde?.routes || paysActif.C.routes, ANCRE, { x: SORTIE_VILLE.x - ANCRE.x, z: SORTIE_VILLE.z - ANCRE.z }, paysActif.C.villes);
  const vieille = pos.x < SORTIE_VILLE.x - ANCRE.x - 5;       // (a l'ouest de la sortie : dans l'ancienne ville ; le trajet passe par sa sortie)
  chemin = { cle, x: pos.x, z: pos.z, pts: itineraire(reseau, pos, repere, { vieille }) };
  return chemin.pts;
}
// (telephone, tel-carte.js) le meme fond et les memes lieux du pays que la grande carte : cache de tuiles propre (6 = 6 Mo), sol hors des cartes
let fondTel = null;
export const paysCarteActif = () => !!paysActif;
export const solCarte = () => (paysActif ? teinteDe(villeActive()).sol : "#1B2A38");
export function poserFondPaysTel(ctx, vis, s, dpr) { if (!paysActif) return; fondTel = fondTel || cacheFondPays(6); poserFondPays(ctx, fondTel, vis, s, dpr); }
// les villes neuves et les lieux du pays, en coordonnees locales (les noms sur la carte, les puces, le toucher)
export function lieuxPays() {
  if (!paysActif) return [];
  const { C } = paysActif;
  const L = (C.lieux || []).map((l, k) => ({ id: `pays-${k}`, pays: true, nom: l.nom, emoji: l.emoji, x: l.x - ANCRE.x, z: l.z - ANCRE.z, cx: l.x - ANCRE.x, cz: l.z - ANCRE.z, lieu: { emoji: l.emoji, texte: `${l.emoji} ${l.nom} : un lieu de la ville neuve. Le repère vous y mène (à pied, en voiture, par le pont de l’est).` } }));
  return L;
}
const villesPays = () => (paysActif?.C.villes || []).filter((v) => v.centre).map((v) => ({ emoji: "🏙️", nom: v.nom, x: v.centre.x - ANCRE.x, z: v.centre.z - ANCRE.z, r: v.rayon || 200 }));

// ---------------------------------------------------------------- les lieux de la carte
export function lieuxCarte(vv) {
  const liste = V.LIEUX.map((l) => ({ id: l.id, nom: l.nom.replace(/\s*\(.*\)$/, ""), x: l.entree.x, z: l.entree.z, cx: (l.x0 + l.x1) / 2, cz: (l.z0 + l.z1) / 2, lieu: l }));
  liste.push({ ...VILLA_CLUB, nom: VILLA_CLUB.nom, x: VILLA_CLUB.entree.x, z: VILLA_CLUB.entree.z, cx: VILLA_CLUB.entree.x, cz: VILLA_CLUB.entree.z + 4, lieu: null });
  // ma maison (ma parcelle, ma location, ou la villa du President pour l'administrateur) : en premier, comme Cascade ou le bar
  const maison = V.lieuMaison(vv?.vie, vv?.vie?.admin);
  if (maison) liste.unshift({ id: "ma-maison", nom: maison.nom, x: maison.entree.x, z: maison.entree.z, cx: maison.cx, cz: maison.cz, lieu: maison });
  return liste;
}

// ---------------------------------------------------------------- la grande carte
export function ouvrirCarte(moteur, vv) {
  const ui = moteur.ui;
  const c = moteur.controles;
  const lieux = [...lieuxCarte(vv), ...lieuxPays()];
  const canvas = h("canvas", { class: "carte-gta", "aria-label": `Carte de ${endroitActuel(vv, NV())}` });
  const fiche = h("div", { class: "carte-fiche" });
  const puces = h("div", { class: "carte-puces" });
  // deux raccourcis au meme niveau : ma maison et le retour a la villa
  const maisonMoi = V.lieuMaison(vv?.vie, vv?.vie?.admin);
  const rapide = h("div", { class: "rangee" },
    maisonMoi ? h("button", { class: "b b-plein", type: "button", texte: `🏠 ${maisonMoi.nom}`, onclick: () => { const l = lieux.find((x) => x.id === "ma-maison"); if (l) { vue.x = l.x; vue.z = l.z; poser(l); } } }) : "",
    V.dansZone(c.pos.x, c.pos.z) ? h("button", { class: "b b-plein", type: "button", texte: "🚌 Retour à la villa", onclick: () => { ui.fermerPanneau(); vv.retourVilla(); } }) : "");
  const corps = h("div", { class: "carte-boite" }, canvas, rapide, fiche, puces);
  const moi = () => V.versLocal(c.pos.x, c.pos.z);
  const enVille = V.dansZone(c.pos.x, c.pos.z);
  const vue = { x: enVille ? moi().x : 187, z: enVille ? moi().z : 227, s: paysActif && !V.dansVilleSeule(c.pos.x, c.pos.z) ? 0.5 : 1.05 };
  let choisi = null;
  let actif = true;
  const pays = paysActif ? null : paysCarte();          // (fusion) la carte neuve remplace le dessin de l'autre ville au bout de la route nationale
  const zMin = paysActif ? 0.08 : 0.3;

  const poser = (l) => {
    vv.poserRepere(l.x, l.z, l.nom, l.id);
    choisi = l;
    dessinerFiche();
  };
  const dessinerFiche = () => {
    const l = choisi;
    if (!l) { fiche.replaceChildren(h("p", { class: "note", texte: "Touchez un lieu ou un point de la carte pour poser une destination (le repère s’affiche à l’écran et sur le radar). Déplacez la carte au doigt, zoomez avec deux doigts ou la molette." })); return; }
    const m = moi();
    const d = Math.round(Math.hypot(l.x - m.x, l.z - m.z));
    fiche.replaceChildren(
      h("div", { class: "carte-fiche-tete" }, h("b", { texte: `${ICONES[l.id] || l.lieu?.emoji || "📍"} ${l.nom}` }), h("small", { texte: enVille ? ` · ${d} m` : "" })),
      h("p", { class: "note", texte: SERVICES[l.id] || l.lieu?.texte || "Un point sur la carte." }),
      h("div", { class: "rangee" },
        h("button", { class: "b b-plein", type: "button", texte: "📍 Repère posé · suivre", onclick: () => ui.fermerPanneau() }),
        enVille && l.id !== "villa" && l.id !== "route" && !l.pays && l.id !== "point" ? h("button", { class: "b", type: "button", texte: "🚕 Taxi jusque-là", onclick: () => { ui.fermerPanneau(); vv.taxiVers(l.id); } }) : "",
        l.id === "villa" && enVille ? h("button", { class: "b", type: "button", texte: "🚌 Rentrer à la villa", onclick: () => { ui.fermerPanneau(); vv.retourVilla(); } }) : "",
        h("button", { class: "b", type: "button", texte: "Annuler le repère", onclick: () => { vv.effacerRepere(); choisi = null; dessinerFiche(); } })));
  };
  dessinerFiche();
  for (const l of lieux) puces.append(h("button", { class: "b puce-lieu", type: "button", title: l.nom, onclick: () => { vue.x = l.x; vue.z = l.z; poser(l); } }, `${ICONES[l.id] || l.lieu?.emoji || "📍"} `, h("span", { texte: l.nom.replace("Espace ", "").replace(` de ${NV()}`, "") })));

  // -------- le dessin
  const ctx = canvas.getContext("2d");
  const dessiner = () => {
    if (!actif) return;
    requestAnimationFrame(dessiner);
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = paysActif ? teinteDe(villeActive()).sol : "#1B2A38";      // (pays) hors des deux cartes : le sol de la ville, pas un bord sombre entre elles
    ctx.fillRect(0, 0, W, H);
    const s = vue.s;
    const P = (lx, lz) => [W / 2 + (lx - vue.x) * s, H / 2 + (lz - vue.z) * s];
    const k = s / PX;
    if (paysActif) {
      fondCarte = fondCarte || cacheFondPays();
      ctx.save(); ctx.translate(W / 2 - vue.x * s, H / 2 - vue.z * s);
      poserFondPays(ctx, fondCarte, { x0: vue.x - W / 2 / s, z0: vue.z - H / 2 / s, x1: vue.x + W / 2 / s, z1: vue.z + H / 2 / s }, s, dpr);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(W / 2 + (X0 - vue.x) * s, H / 2 + (Z0 - vue.z) * s);
    ctx.scale(k, k);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(fondVille(), 0, 0);
    ctx.restore();
    // l'autre ville du pays et la route nationale qui y mene
    if (pays) {
      const [r0, r1] = pays.route;
      const [ax, az] = P(r0, 181); const [bx, bz] = P(r1, 199);
      ctx.fillStyle = "#5C636E"; ctx.fillRect(ax, az, bx - ax, bz - az);
      ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 1.5; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(ax, (az + bz) / 2); ctx.lineTo(bx, (az + bz) / 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.save();
      ctx.translate(W / 2 + (X0 + pays.DX - vue.x) * s, H / 2 + (Z0 - vue.z) * s);
      ctx.scale(s, s);
      ctx.drawImage(fondSoeur(pays), 0, 0);
      ctx.restore();
      ctx.font = police(TEXTE.lieu);
      ctx.lineWidth = TEXTE.contourLargeur; ctx.strokeStyle = TEXTE.contour; ctx.fillStyle = TEXTE.couleur;
      const [mx, mz] = P((r0 + r1) / 2, 178);
      ctx.strokeText("🛣️ Route nationale", mx, mz); ctx.fillText("🛣️ Route nationale", mx, mz);
      // les noms des deux villes, au-dessus de chacune
      ctx.font = police(TEXTE.ville);
      for (const [nom, cx] of [[`${VV.VILLES[pays.ici].emoji} ${NV()}`, 190], [`${pays.emoji} ${pays.nom}`, 190 + pays.DX]]) {
        const [x, z] = P(cx, -8);
        ctx.strokeText(nom, x, z); ctx.fillStyle = TEXTE.couleur; ctx.fillText(nom, x, z);
      }
      for (const l of lieuxSoeur(pays)) {
        const [x, z] = P(l.cx, l.cz);
        if (x < -30 || z < -30 || x > W + 30 || z > H + 30) continue;
        ctx.font = `${TEXTE.icone}px ${POLICE_EMOJI}`;
        ctx.fillStyle = TEXTE.couleur;
        ctx.fillText(ICONES[l.id] || l.lieu?.emoji || "📍", x, z + TEXTE.decalIcone);
      }
    }
    // les icones et les noms
    ctx.textAlign = "center";
    if (paysActif) {
      ctx.font = police(TEXTE.ville); ctx.lineWidth = TEXTE.contourLargeur; ctx.strokeStyle = TEXTE.contour;
      for (const v of villesPays()) { const [x, z] = P(v.x, v.z - v.r * 0.85); ctx.strokeText(`${v.emoji} ${v.nom}`, x, z); ctx.fillStyle = TEXTE.couleur; ctx.fillText(`${v.emoji} ${v.nom}`, x, z); }
      const [x, z] = P(190, -8); const nom = `${VV.VILLES[villeActive()]?.emoji || ""} ${NV()} (ancienne ville)`; ctx.strokeText(nom, x, z); ctx.fillStyle = TEXTE.couleur; ctx.fillText(nom, x, z);
    }
    for (const l of lieux) {
      const [x, z] = P(l.cx, l.cz);
      if (x < -30 || z < -30 || x > W + 30 || z > H + 30) continue;
      const choix = choisi?.id === l.id;
      ctx.font = `${choix ? TEXTE.iconeChoisie : TEXTE.icone}px ${POLICE_EMOJI}`;
      ctx.fillStyle = TEXTE.couleur;
      ctx.fillText(ICONES[l.id] || l.lieu?.emoji || "📍", x, z + TEXTE.decalIcone);
      if (s > 1.35 || choix) {
        ctx.font = police(TEXTE.lieu);
        ctx.lineWidth = TEXTE.contourLargeur;
        ctx.strokeStyle = TEXTE.contour;
        const nom = l.nom.replace("Espace ", "").replace(` de ${NV()}`, "");
        ctx.strokeText(nom, x, z + TEXTE.lieu.decal);
        ctx.fillStyle = TEXTE.couleur;
        ctx.fillText(nom, x, z + TEXTE.lieu.decal);
      }
    }
    // les activites du pays (bijouterie, ecuries, pistes, stands, paris) : un badge a l'entree du lieu
    ctxBadge = ctx;
    for (const ac of paysActif?.C.activites || []) { const [x, z] = P(ac.x - ANCRE.x, ac.z - ANCRE.z); if (x < -20 || z < -20 || x > W + 20 || z > H + 20) continue; badge(x, z, ac.emoji); }
    for (const [role, id] of Object.entries(VV.rolesDe(villeActive()))) {
      const L = id && ROLES_EMOJI[role] ? V.lieu(id) : null;
      if (!L?.entree) continue;
      const [x, z] = P(L.entree.x, L.entree.z);
      if (x < -20 || z < -20 || x > W + 20 || z > H + 20) continue;
      badge(x, z, ROLES_EMOJI[role]);
    }
    // les noms des grandes rues
    if (s > 1.2) {
      ctx.font = "600 10px system-ui, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      // (le nom choisi aux encheres, en dore : voir rues.js)
      const choisi = (nom) => vv.nomsRues?.[identifiant(nom)]?.texte || null;
      for (const a of V.AVENUES) {
        const [x, z] = P(a.x0 + 30, a.z);
        const nom = choisi(a.nom);
        ctx.fillStyle = nom ? "#FFD84D" : "rgba(255,255,255,0.75)";
        ctx.fillText((nom ? `★ ${nom}` : a.nom).replace("Boulevard Giscard-d’Estaing", "Bd Giscard-d’Estaing"), x + 40, z + 3);
      }
      for (const ru of V.RUES) {
        const nom = choisi(ru.nom);
        if (!nom || s < 1.2) continue;
        const [x, z] = P(ru.x, 215);
        ctx.save(); ctx.translate(x - 7, z); ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = "#FFD84D"; ctx.textAlign = "center";
        ctx.fillText(`★ ${nom}`, 0, 0);
        ctx.restore();
      }
    }
    // mes amis
    for (const j of moteur.joueurs.values()) {
      if (!j.cible) continue;
      const l = V.versLocal(j.cible.x, j.cible.z);
      const [x, z] = P(l.x, l.z);
      ctx.fillStyle = j.couleur || "#8FCBFF";
      ctx.beginPath(); ctx.arc(x, z, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // ma voiture garee
    for (const g of vv.garees?.values() || []) {
      if (g.proprio !== moteur.moi.id) continue;
      const l = V.versLocal(g.x, g.z);
      const [x, z] = P(l.x, l.z);
      ctx.font = "18px system-ui, sans-serif";
      ctx.fillText(g.verrou ? "🔒" : "🚗", x, z + 6);
    }
    // le repere
    if (vv.repere) {
      const [x, z] = P(vv.repere.x, vv.repere.z);
      const m = moi();
      if (enVille) { ctx.strokeStyle = "rgba(255,210,74,0.9)"; ctx.setLineDash([8, 6]); ctx.lineWidth = 2; const [mx, mz] = P(m.x, m.z); ctx.beginPath(); ctx.moveTo(mx, mz); ctx.lineTo(x, z); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = "#E11D48";
      ctx.beginPath(); ctx.arc(x, z - 12, 9, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 5, z - 7); ctx.lineTo(x + 5, z - 7); ctx.lineTo(x, z); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, z - 12, 3.4, 0, 7); ctx.fill();
    }
    // moi : une fleche dans mon sens de marche (avancer = (sin rot, cos rot) ; la pointe va vers le bas de l'ecran quand rot = 0)
    if (enVille) {
      const m = moi();
      const [x, z] = P(m.x, m.z);
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(Math.PI - c.rot);
      ctx.fillStyle = "#2D9CF6";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(-7, 8); ctx.lineTo(0, 3); ctx.lineTo(7, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else {
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.fillStyle = "#fff";
      ctx.fillText("Vous êtes à la villa de Libertia (la navette vous emmène en ville).", W / 2, 22);
    }
    // l'echelle
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(12, H - 18, 100 * s, 3);
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("100 m", 12, H - 24);
    ctx.textAlign = "center";
  };

  // -------- le toucher : deplacer, zoomer, toucher un lieu
  const pts = new Map();
  let depart = null;
  let dernierPince = 0;
  const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, W: r.width, H: r.height }; };
  const versLocal = (px, py, W, H) => ({ x: vue.x + (px - W / 2) / vue.s, z: vue.z + (py - H / 2) / vue.s });
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = local(e);
    pts.set(e.pointerId, p);
    depart = { x: p.x, y: p.y, t: performance.now(), bouge: false };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; dernierPince = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener("pointermove", (e) => {
    const avant = pts.get(e.pointerId);
    if (!avant) return;
    const p = local(e);
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (dernierPince) vue.s = Math.min(4, Math.max(zMin, vue.s * (d / dernierPince)));
      dernierPince = d;
      depart && (depart.bouge = true);
      return;
    }
    if (Math.hypot(p.x - depart.x, p.y - depart.y) > 6) depart.bouge = true;
    vue.x -= (p.x - avant.x) / vue.s;
    vue.z -= (p.y - avant.y) / vue.s;
  });
  const fin = (e) => {
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!p || !depart || depart.bouge || pts.size) { if (!pts.size) depart = null; return; }
    // un simple toucher : le lieu le plus proche (a 22 px) ou un point libre
    const q = versLocal(p.x, p.y, p.W, p.H);
    let meilleur = null;
    let dm = 24 / vue.s;
    for (const l of lieux) {
      const d = Math.hypot(l.cx - q.x, l.cz - q.z);
      if (d < dm || (l.lieu && q.x >= l.lieu.x0 && q.x <= l.lieu.x1 && q.z >= l.lieu.z0 && q.z <= l.lieu.z1)) { dm = Math.min(dm, d); meilleur = l; }
    }
    // un lieu de l'autre ville : le repere va a la sortie de la route nationale (le GPS y mene), la fiche dit ou l'on arrivera
    if (pays && !meilleur && q.x - pays.DX > X0 && q.x - pays.DX < X1 && q.z > Z0 && q.z < Z_SOEUR) {
      let proche = null; let dmin = 40 / vue.s;
      for (const l of lieuxSoeur(pays)) { const d = Math.hypot(l.cx - q.x, l.cz - q.z); if (d < dmin) { dmin = d; proche = l; } }
      const sortie = pays.sortie;
      poser({ id: "route", nom: `Route nationale → ${pays.nom}${proche ? ` (${proche.nom})` : ""}`, x: sortie.x, z: sortie.z,
        lieu: { texte: `${proche ? `${ICONES[proche.id] || proche.lieu?.emoji || "📍"} ${proche.nom} est à ${pays.nom}. ` : ""}Le repère vous mène à la sortie de la route nationale : continuez tout droit, vous entrez dans ${pays.nom} sans vous arrêter (au volant, à pied ou à cheval). Gratuit.` } });
    } else if (meilleur) poser(meilleur);
    else { const l = { id: "point", nom: "Point choisi", x: q.x, z: q.z }; poser(l); }
    depart = null;
  };
  canvas.addEventListener("pointerup", fin);
  canvas.addEventListener("pointercancel", fin);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); vue.s = Math.min(4, Math.max(zMin, vue.s * (e.deltaY < 0 ? 1.12 : 0.89))); }, { passive: false });

  ui.ouvrirPanneau(`🗺 Carte de ${endroitActuel(vv, NV())} · ${PAYS[VV.paysDe(villeActive())]?.emoji || ""} ${PAYS[VV.paysDe(villeActive())]?.nom || ""}`, corps, { large: true, onFermer: () => { actif = false; } });
  requestAnimationFrame(dessiner);
}

// ---------------------------------------------------------------- le radar (le coin de l'ecran)
// Rond, la carte tourne : « devant » est toujours en haut. pos et cap en coordonnees LOCALES de la ville.
export function creerRadar() {
  const canvas = h("canvas", { class: "radar-ville", width: "300", height: "300", "aria-hidden": "true" });
  const ctx = canvas.getContext("2d");
  let derniere = -1;
  const { R, rayonM, s } = RADAR;      // 150 px, 80 m visibles autour du joueur
  return {
    el: canvas,
    // repere : { x, z } local ou null ; autres : liste de { x, z, couleur } locaux
    maj(t, pos, cap, repere, autres = []) {
      if (t - derniere < 0.08) return;
      derniere = t;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, 300, 300);
      ctx.save();
      ctx.beginPath();
      ctx.arc(R, R, R - 3, 0, 7);
      ctx.clip();
      ctx.fillStyle = paysActif ? teinteDe(villeActive()).sol : "#1B2A38";
      ctx.fillRect(0, 0, 300, 300);
      // le fond tourne autour du joueur : devant lui = vers le haut de l'ecran
      ctx.translate(R, R);
      ctx.rotate(cap + Math.PI);
      if (paysActif) {
        fondRadar = fondRadar || cacheFondPays(6);
        ctx.save(); ctx.translate(-pos.x * s, -pos.z * s);
        poserFondPays(ctx, fondRadar, { x0: pos.x - rayonM, z0: pos.z - rayonM, x1: pos.x + rayonM, z1: pos.z + rayonM }, s, 1);
        ctx.restore();
      }
      ctx.translate(-(pos.x - X0) * s, -(pos.z - Z0) * s);
      ctx.scale(s / PX, s / PX);
      ctx.drawImage(fondVille(), 0, 0);
      ctx.restore();
      // les points (amis, repere) : meme rotation, a la main (repere-carte.js : la meme maniere que le fond)
      const P = (lx, lz) => versRadar(lx, lz, pos, cap, R, s);
      ctx.save();
      ctx.beginPath();
      ctx.arc(R, R, R - 3, 0, 7);
      ctx.clip();
      for (const a of autres) { const [x, z] = P(a.x, a.z); ctx.fillStyle = a.couleur || "#8FCBFF"; ctx.beginPath(); ctx.arc(x, z, 5, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); }
      if (repere) {
        const tr = cheminRepere(pos, repere);               // (ville neuve) le trajet suit les routes
        if (tr && tr.length > 1) {
          ctx.strokeStyle = "rgba(255,210,74,0.95)"; ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.setLineDash([8, 6]); ctx.beginPath();
          tr.forEach(([lx, lz], k) => { const [x, z] = P(lx, lz); if (k) ctx.lineTo(x, z); else ctx.moveTo(x, z); });
          ctx.stroke(); ctx.setLineDash([]);
        }
        let [x, z] = P(repere.x, repere.z);
        const dx = x - R; const dz = z - R;
        const d = Math.hypot(dx, dz);
        const lim = R - 14;
        if (d > lim) { x = R + (dx / d) * lim; z = R + (dz / d) * lim; }
        ctx.fillStyle = "#E11D48";
        ctx.beginPath(); ctx.arc(x, z, 9, 0, 7); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke();
      }
      ctx.restore();
      // moi : une pointe au centre, toujours vers le haut
      ctx.fillStyle = "#2D9CF6";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(R, R - 13); ctx.lineTo(R - 9, R + 10); ctx.lineTo(R, R + 4); ctx.lineTo(R + 9, R + 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(R, R, R - 3, 0, 7); ctx.stroke();
    },
  };
}

// ---------------------------------------------------------------- le guide du repere (fleche a l'ecran + colonne dans le monde)
export class GuideRepere {
  constructor(moteur) {
    this.m = moteur;
    this.el = h("div", { class: "guide-repere", hidden: true }, h("i", { class: "fleche" }), h("b", { class: "nom" }), h("small", { class: "dist" }));
    this.fleche = this.el.querySelector(".fleche");
    this.elNom = this.el.querySelector(".nom");
    this.elDist = this.el.querySelector(".dist");
    moteur.ui.hud.append(this.el);
    this.colonne = null;
    this.v = new Vector3();
  }

  poser(xMonde, zMonde, nom) {
    this.effacer();
    const g = new Group();
    g.add(new Mesh(new CylinderGeometry(1.4, 1.4, 120, 20, 1, true), new MeshBasicMaterial({ color: "#E11D48", transparent: true, opacity: 0.3, depthWrite: false, side: DoubleSide, fog: false })));
    g.children[0].position.y = 60;
    g.add(new Mesh(new CylinderGeometry(0.35, 0.35, 120, 8, 1, true), new MeshBasicMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.35, depthWrite: false, side: DoubleSide, fog: false })));
    g.children[1].position.y = 60;
    g.position.set(xMonde, 0, zMonde);
    this.m.scene.add(g);
    this.colonne = g;
    this.cible = { x: xMonde, z: zMonde, nom };
    this.elNom.textContent = nom;
  }

  effacer() {
    this.suivi = false;
    this.colonne?.removeFromParent();
    this.colonne = null;
    this.cible = null;
    this.el.hidden = true;
  }

  // chaque image : la fleche pointe vers le repere (au bord de l'ecran s'il est hors champ)
  maj(t) {
    if (!this.cible) return false;
    const m = this.m;
    const c = m.controles;
    const d = Math.hypot(this.cible.x - c.pos.x, this.cible.z - c.pos.z);
    // arrive (un repere « suivi », pose par une mission de carriere sur une cible qui bouge, ne s'efface pas : la fleche se cache de pres)
    if (d < 7) { if (!this.suivi) return true; this.el.hidden = true; return false; }
    this.colonne.visible = d > 15;
    this.colonne.children[0].material.opacity = 0.22 + Math.sin(t * 3) * 0.06;
    this.el.hidden = false;
    this.elDist.textContent = d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`;
    this.v.set(this.cible.x, 2, this.cible.z).project(m.camera);
    const W = innerWidth;
    const H = innerHeight;
    let x = (this.v.x * 0.5 + 0.5) * W;
    let y = (-this.v.y * 0.5 + 0.5) * H;
    const derriere = this.v.z > 1;
    if (derriere) { x = W - x; y = H; }
    const marge = 54;
    const dedans = !derriere && x > marge && x < W - marge && y > 110 && y < H - marge;
    x = Math.min(W - marge, Math.max(marge, x));
    y = Math.min(H - marge, Math.max(110, y));
    this.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    const ang = dedans ? Math.PI : Math.atan2(y - H / 2, x - W / 2) + Math.PI / 2;
    this.fleche.style.transform = `rotate(${ang}rad)`;
    return false;
  }
}
