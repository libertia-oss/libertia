// Les LIEUX de la capitale neuve dans le jeu (fusion des deux villes, etape 2) : les portes des biens de la carte du pays (maisons, immeubles, locaux, services),
// leur fiche (acheter, louer, revendre, creer son entreprise, verrouiller sa porte) et les enseignes. Tout se decide sur le SERVEUR (vrai argent,
// vrais voisins : villa-serveur/ville-biens.js, messages « prop-* » et « biz-* ») ; ici on demande, il repond, on redessine.
// Les regles sont celles du monde des pays (monde-pays-page.js) ; la liaison avec le jeu : l'argent est celui de la vie du joueur (vieville.js), les
// messages passent par le reseau du jeu, la position est celle des controles.
import { Mesh, TorusGeometry } from "three";
import { lumineux } from "./graphisme.js";
import { construireInterieur, POCHE } from "./interieurs-monde.js";
import { ENTREPRISES } from "../lib/jeux/finance.js";
import { DECALAGE, versCarte } from "../lib/jeux/cartes/placement.js";
import { standsDeCarte } from "../lib/jeux/cartes/equivalents.js";
import { paysDeCapitale } from "../lib/jeux/cartes/regions.js";
import { GENRES, genreDe, gainDe, PORTE_R } from "../lib/jeux/cartes/mini-activites.js";
import * as A from "../lib/jeux/animaux.js";
import { creerActivitesMonde } from "./activites-monde.js";
import { brancherPeche } from "./peche-monde.js";
import { brancherTir } from "./tir-monde.js";
import { brancherVitesse } from "./vitesse-monde.js";
import { brancherSaut } from "./saut-monde.js";
import { brancherEau } from "./eau-monde.js";
import { brancherBalade } from "./balade-monde.js";
import { brancherSpectacle } from "./spectacle-monde.js";
import { AVATAR_DEFAUT, creerAvatar } from "./avatar.js";

const el = (tag, classe, texte) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };
const fmt = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
const BOUTIQUES = ["restaurant", "maquis", "supermarche", "marche", "concession", "hopital", "animalerie"];          // les services de la ville qui ont un menu ou un catalogue
const NOM_MENU = { restaurant: "🍽️ Ouvrir le menu", maquis: "🍻 Ouvrir le comptoir", supermarche: "🛒 Ouvrir les rayons", marche: "🧺 Ouvrir les étals", concession: "🚗 Ouvrir le catalogue", hopital: "🏥 Se faire soigner", animalerie: "🐾 Ouvrir l'animalerie" };
// les services de l'ancienne ville qu'on retrouve devant la porte equivalente de la capitale neuve (le serveur compte alors le joueur « a l'entree » : posLocale, vie.js)
const SERVICES = (vv) => ({
  banque: ["🏦 Ouvrir la banque", () => vv.banque()],
  bourse: ["📈 Ouvrir la bourse", () => import("./bourse.js").then((x) => x.ouvrirBourse(vv.m))],
  garage: ["🔧 Ouvrir le garage", () => import("./garage.js").then((x) => x.ouvrirGarage(vv.m))],
  electro: ["📱 Ouvrir le magasin d'électronique", () => import("./boutiques.js").then((x) => x.ouvrirElectro(vv.m))],
  casino: ["🎰 Entrer au casino", () => import("./casino.js").then((x) => x.ouvrirCasino(vv.m, "machine"))],
  jeux: ["🎮 Salle de jeux", () => vv.salleDeJeux("arcade")],
  commissariat: ["🚓 Commissariat", () => vv.action?.commissariat?.()],
  bijouterie: ["💎 Entrer à la bijouterie", () => vv.paysUi().then((x) => x.ouvrirRole("bijouterie"))],
  prison: ["⛓️ Parloir de la maison d'arrêt", () => vv.action?.commissariat?.()],
  immobilier: ["🏠 Agence immobilière", () => import("./immobilier.js").then((x) => x.ouvrirImmobilier(vv.m, "maison"))],
});
import { poserApresPassage, verrouille } from "./passage.js";
// les reperes d'activite de la carte qui ouvrent l'activite de l'ancienne ville (le serveur les compte « sur le role » : equivalents.js ACTIVITE_DU_ROLE)
const ROLE_DE_ACTIVITE = { hippodrome: "paris" };
const PORTEE = 3.2;                     // a moins de 3,2 m de la porte : « Voir » (E)

// monde : ce que rend construireMondePays (portes, lots, statutLot, enseigneLot, retirerEnseigne) ; vv : la vie en ville (vie, m.reseau, m.controles, m.ui)
export function brancherLieux(moteur, monde, vv, C = null) {
  const circuits = new Set((C?.circuits || []).map((c) => c.id));          // (les circuits : des courses, pas des parties d adresse)
  const envoyer = (m) => { try { vv.m.reseau?.envoyer?.(m); } catch { /* reseau ferme */ } };
  const vie = (action, extra = {}) => envoyer({ t: "vie", action, ...extra });
  const argentEnLigne = () => Number(vv.vie?.argent) || 0;
  let serv = null; let mesEnt = []; let refFiche = null; let portePres = null; let ouverte = false; let dernierEtat = -99;
  let menuBoutique = null; let refBoutique = null; let activitePres = null; let partie = null;
  const lotsEnseigne = new Set(); const lotsMiens = new Set();
  // les activites jouees dans le monde 3D (B1) : la peche (B2), le tir et l'arc (B3) sont faits, les autres genres retombent sur la jauge ; B4 a B8 s'enregistrent ici
  const enMonde = creerActivitesMonde({ controles: vv.m.controles, envoyer, surChangement: (s) => { ouverte = Boolean(s); } });
  const peche = brancherPeche({ enMonde, moteur, controles: vv.m.controles, surEau: (x, z) => { const c = versCarte(x, z); return monde.surEau(c.x, c.z); } });          // (B2 : la peche se joue au bord de l'eau)
  const tir = brancherTir({ enMonde, moteur, controles: vv.m.controles });          // (B3 : tir et tir a l'arc, cibles sur le pas de tir)
  const vitesse = brancherVitesse({ enMonde, moteur, controles: vv.m.controles, auVolant: () => Boolean(vv.m.controles.pilotage), hauteur: (x, z) => { const c = versCarte(x, z); return monde.hauteur(c.x, c.z); } });          // (B4 : parcours de bornes ; les circuits gardent monde-course)
  const saut = brancherSaut({ enMonde, moteur, controles: vv.m.controles });          // (B5 : plongeoir, falaise, tremplin, parachute ; cible au sol ou dans l'eau)
  const eau = brancherEau({ enMonde, moteur, controles: vv.m.controles });          // (B6 : planche, jet-ski, kayak entre des bouees ; sans plan d'eau a 30 m : la jauge)
  const balade = brancherBalade({ enMonde, moteur, controles: vv.m.controles, terrain: { libre: (x, z, r) => col.libre(x, z, r), hauteur: (x, z) => col.hauteur(x, z), dansLEau: (x, z) => col.dansLEau(x, z) } });          // (B7 : sentier balise sur le terrain reel, bornes dans l'ordre, point de vue ; sans sentier : la jauge)
  const spectacle = brancherSpectacle({ enMonde, moteur, controles: vv.m.controles, terrain: { libre: (x, z, r) => col.libre(x, z, r), hauteur: (x, z) => col.hauteur(x, z), dansLEau: (x, z) => col.dansLEau(x, z), degager: (x, z) => col.degager(x, z) }, figure: (i, role) => { const a = creerAvatar({ ...AVATAR_DEFAUT, couleurTenue: ["#c0392b", "#2D9CF6", "#2e8b57", "#d4a017", "#8e44ad", "#e67e22"][i % 6], cheveux: i % 3 ? "court" : AVATAR_DEFAUT.cheveux }, { nom: "" }); return { groupe: a.groupe, animer: (dt, t, v) => a.animer(dt, t, v) }; } });          // (B8 : place assise, scene / table dans le lieu ; decors animes avec les avatars du jeu, jamais un bot)

  // le bouton « Voir » qui apparait devant une porte (E ou toucher)
  const bouton = el("button", "monde-bouton monde-porte", ""); bouton.hidden = true; document.body.append(bouton);
  bouton.addEventListener("click", () => { if (verrouille(vv.m.controles)) return; if (dedans) sortir(); else agir(); });
  addEventListener("keydown", (e) => { if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA") return; if (e.code === "KeyE" && e.repeat) return; if (e.code === "KeyE" && verrouille(vv.m.controles)) return; if (e.code === "KeyE" && dedans && !ouverte) { const I = dedans.int; const c = vv.m.controles.pos; if (Math.hypot(c.x - (POCHE.x + I.sortie.x), c.z - (POCHE.z + I.sortie.z)) < 2.6) sortir(); else toast("La porte est devant vous", "approchez-vous, puis appuyez sur E.", 2500); return; } if (e.code === "KeyE" && (portePres || activitePres) && !ouverte) agir(); });

  const fermerFiche = () => { document.querySelector(".monde-carte")?.remove(); refFiche = null; refBoutique = null; menuBoutique = null; if (partie) partie.stop = true; partie = null; enMonde.abandonner(); ouverte = false; };
  const agir = () => { if (ouverte) return; if (portePres) ouvrirFiche(portePres); else if (activitePres) { const a = activitePres; if (String(a.id).startsWith("plongee")) ouvrirPlongee(a); else if (Object.hasOwn(ROLE_DE_ACTIVITE, a.id)) vv.paysUi().then((x) => x.ouvrirRole(ROLE_DE_ACTIVITE[a.id])); else if (circuits.has(a.id)) ouvrirCourse(a); else if (Object.hasOwn(standsDeCarte(paysDeCapitale(vv.villeId)), a.id)) choisirTir(a); else ouvrirActivite(a); } };

  // H4c : au repere de tir d'un pays qui a un stand, deux choix : la partie d'adresse gratuite (B3) ou le vrai stand (seance payee, classement ; le serveur tire la graine et recalcule chaque coup)
  const choisirTir = (a) => {
    fermerFiche(); ouverte = true;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche");
    const btn = (texte, f, plein = true) => { const x = el("button", `monde-bouton monde-bouton-large${plein ? " monde-bouton-plein" : ""}`, texte); x.addEventListener("click", f); carte.append(x); };
    carte.append(el("div", "monde-fiche-titre", `🎯 ${a.nom}`), el("div", "monde-ligne", "Deux façons de tirer ici."));
    btn("🎯 Partie d'adresse (gratuite, 3 essais)", () => { fermerFiche(); ouvrirActivite(a); });
    btn("🔫 Stand de tir (séance payante, classement)", () => { fermerFiche(); vv.paysUi().then((x) => x.ouvrirRole("stand")); });
    btn("Fermer", fermerFiche, false);
    voile.append(carte); document.body.append(voile);
  };

  // la fiche d'un bien (en ligne : tout vient du serveur)
  const ouvrirFiche = (porte) => {
    fermerFiche(); ouverte = true;
    const lot = porte.lot; const prop = lot?.prop;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche");
    if (!lot || !prop || prop.cat === "ville") {            // un service ou un commerce tenu par la ville : seulement l'info (les menus viendront avec les interieurs)
      const l1 = el("div", "monde-fiche-titre", `${porte.lieu.emoji} ${prop?.nom || porte.lieu.nom}`); const l2 = el("div", "monde-ligne", `${porte.ville.nom} · ${prop?.cat === "ville" ? "commerce ou service de la ville" : "lieu"}`);
      const boutique = BOUTIQUES.includes(porte.lieu.type);
      const l3 = el("div", "monde-ligne", boutique ? "Tenu par la ville : le menu et les prix sont ceux de la ville." : "Tenu par la ville.");
      const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer"); fermer.addEventListener("click", fermerFiche);
      carte.append(l1, l2, l3);
      const svc = SERVICES(vv)[porte.lieu.type];
      if (svc) { const o = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", svc[0]); o.addEventListener("click", () => { fermerFiche(); svc[1](); }); carte.append(o); }
      if (boutique) { const o = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", NOM_MENU[porte.lieu.type]); o.addEventListener("click", () => ouvrirBoutique(porte)); carte.append(o); }
      const entrer0 = el("button", "monde-bouton monde-bouton-large", "🚪 Entrer"); entrer0.addEventListener("click", () => entrerDans(porte)); carte.append(entrer0);
      carte.append(fermer); voile.append(carte); document.body.append(voile); return;
    }
    serv = null;
    const dessiner = () => {
      carte.textContent = "";
      const lib = (t, c = "monde-ligne") => { const d = el("div", c, t); carte.append(d); return d; };
      lib(`${porte.lieu.emoji} ${prop.nom || porte.lieu.nom}`, "monde-fiche-titre"); lib(`${porte.ville.nom} · ${{ maison: "maison", immeuble: "immeuble", local: "local commercial" }[prop.cat]} · 🟢 en ligne`);
      const btn = (texte, f, off = false) => { const x = el("button", "monde-bouton monde-bouton-large", texte); if (off) x.disabled = true; x.addEventListener("click", f); carte.append(x); };
      if (!serv || serv.lot !== lot.id || !serv.bien) lib("Chargement…");
      else {
        const B = serv.bien; const mien = B.mien; const argent = argentEnLigne(); const libre = B.pris < (B.cat === "immeuble" ? B.unites : 1);
        lib(B.cat === "immeuble" ? `${prop.etages} étages · ${B.unites} unités (${B.pris} prises). Une unité : ${fmt(B.prix)} ou ${fmt(B.loyer)} par jour.` : `${B.cat === "maison" ? `${prop.pieces} pièces · ` : ""}Prix ${fmt(B.prix)} · loyer ${fmt(B.loyer)} par jour.`);
        lib(mien ? `${mien.n} unité(s) à vous (${mien.mode === "achat" ? "achetées" : "louées"}).` : libre ? "Libre : à vendre ou à louer." : "Occupé par d'autres joueurs.", "monde-ligne monde-statut");
        if (!mien || mien.mode === "achat") btn(`Acheter${B.cat === "immeuble" ? " une unité" : ""} · ${fmt(B.prix)}`, () => vie("prop-acheter", { lot: lot.id }), !libre || argent < B.prix || (mien && mien.mode !== "achat"));
        if (!mien || mien.mode === "location") btn(`Louer${B.cat === "immeuble" ? " une unité" : ""} · ${fmt(B.loyer)} / jour (7 jours d'avance)`, () => vie("prop-louer", { lot: lot.id }), !libre || argent < B.loyer * 7 || (mien && mien.mode !== "location"));
        if (mien) btn(mien.mode === "achat" ? `Revendre${B.cat === "immeuble" ? " une unité" : ""} · ${fmt(B.prix * 0.6)}` : "Résilier le bail", () => vie(mien.mode === "achat" ? "prop-revendre" : "prop-resilier", { lot: lot.id }));
        if (mien && (B.cat === "maison" || B.cat === "immeuble")) btn(mien.ferme ? "🔓 Déverrouiller ma porte" : "🔒 Verrouiller ma porte (contre les cambrioleurs)", () => vie("crime-verrou", { lot: lot.id, ferme: !mien.ferme }));
        if (!mien && B.autres > 0 && (B.cat === "maison" || B.cat === "immeuble")) btn("🕵️ Cambrioler (7 s, la police sera alertée)", () => lancerCrime("crime-cambrioler", lot.id));
        if (!mien && B.cat === "local" && B.entAutre) btn("🔫 Braquer l'entreprise (10 s, la police sera alertée)", () => lancerCrime("crime-braquer", lot.id));
        const miennes = mesEnt.filter((e) => e.lot === lot.id);
        for (const e of miennes) { lib(`${ENTREPRISES[e.type]?.emoji || "🏪"} « ${e.nom} » occupe une unité.`, "monde-ligne monde-statut"); btn("Fermer l'entreprise (la place est libérée)", () => vie("biz-fermer", { id: e.id })); }
        if (mien && B.accueil?.length && miennes.length < mien.n) for (const t of B.accueil) { const E = ENTREPRISES[t]; if (E) btn(`${E.emoji} Créer : ${E.nom} · ${fmt(E.capital)}`, () => vie("biz-creer", { type: t, nom: `${E.nom.split(" (")[0]} ${porte.ville.nom}`, lot: lot.id }), argent < E.capital); }
      }
      { const svc = SERVICES(vv)[porte.lieu.type]; if (svc) { const o = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", svc[0]); o.addEventListener("click", () => { fermerFiche(); svc[1](); }); carte.append(o); } }
      if (BOUTIQUES.includes(porte.lieu.type)) { const o = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", NOM_MENU[porte.lieu.type]); o.addEventListener("click", () => ouvrirBoutique(porte)); carte.append(o); }          // (le service du lieu : menu, rayons, catalogue)
      const entrer1 = el("button", "monde-bouton monde-bouton-large", "🚪 Entrer"); entrer1.addEventListener("click", () => entrerDans(porte)); carte.append(entrer1);
      const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer"); fermer.addEventListener("click", fermerFiche); carte.append(fermer);
    };
    refFiche = dessiner; dessiner(); voile.append(carte); document.body.append(voile);
    vie("prop-etat", { lot: lot.id }); vie("biz-liste"); vie("etat");
  };

  // le menu / la caisse / le catalogue : le serveur donne la liste (prix de la ville) et encaisse
  const ouvrirBoutique = (porte) => {
    const type = porte.lieu.type;
    fermerFiche(); ouverte = true; menuBoutique = null;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    const v = (action, extra = {}) => vie(action, { type, ...extra });
    const titre = () => el("div", "monde-fiche-titre", `${porte.lieu.emoji || ""} ${porte.lieu.nom || ""}`);
    const fermer = () => { const f = el("button", "monde-bouton monde-bouton-large", "Fermer"); f.addEventListener("click", fermerFiche); carte.append(f); };
    if (type === "animalerie") {
      const base = vv.villeId || "afrique";          // (la capitale de cette salle)
      const dessinerA = () => {
        carte.textContent = ""; carte.append(titre(), el("div", "monde-ligne", `💰 ${fmt(argentEnLigne())} · ${A.MAX_ANIMAUX} animaux au plus`));
        for (const e of A.especesVendues(base)) {
          const E = A.ESPECES[e]; const ligne = el("div", "monde-boutique-ligne"); ligne.append(el("span", "", `${E.emoji} ${E.nom}${E.exotique ? " · sauvage" : ""}`));
          const b = el("button", "monde-bouton", fmt(E.prix)); if (argentEnLigne() < E.prix) b.disabled = true; b.addEventListener("click", () => vie("animal-adopter", { espece: e, couleur: E.couleurs[0] })); ligne.append(b); carte.append(ligne);
        }
        for (const [id, P] of Object.entries(A.PRODUITS)) {
          const pour = [].concat(P.pour); if (!pour.includes("tous") && !pour.some((e) => A.especesVendues(base).includes(e))) continue;
          const ligne = el("div", "monde-boutique-ligne"); ligne.append(el("span", "", `${P.emoji} ${P.nom} ×${P.lot}`));
          const b = el("button", "monde-bouton", fmt(P.prix)); if (argentEnLigne() < P.prix) b.disabled = true; b.addEventListener("click", () => vie("animal-acheter", { produit: id, lots: 1 })); ligne.append(b); carte.append(ligne);
        }
        fermer();
      };
      refBoutique = dessinerA; dessinerA(); vie("etat"); return;
    }
    const dessiner = () => {
      carte.textContent = ""; carte.append(titre(), el("div", "monde-ligne", `💰 ${fmt(argentEnLigne())}`));
      if (!menuBoutique || menuBoutique.type !== type) carte.append(el("div", "monde-ligne", "Chargement…"));
      else for (const a of menuBoutique.menu) {
        const ligne = el("div", "monde-boutique-ligne"); ligne.append(el("span", "", `${a.emoji} ${a.nom}${a.info ? ` · ${a.info}` : ""}`));
        const b = el("button", "monde-bouton", fmt(a.prix)); if (argentEnLigne() < a.prix) b.disabled = true; b.addEventListener("click", () => v("boutique-acheter", { article: a.id }));
        ligne.append(b); if (a.garder) { const g = el("button", "monde-bouton", "🎒"); g.title = "Garder dans le sac"; g.disabled = b.disabled; g.addEventListener("click", () => v("boutique-acheter", { article: a.id, garder: true })); ligne.append(g); }
        carte.append(ligne);
      }
      fermer();
    };
    refBoutique = dessiner; dessiner(); v("boutique-menu"); vie("etat");
  };
  // une activite : elle se joue DANS le monde (activites-monde.js et les genres *-monde.js) ; sans genre jouable ici (lieu sans acces valable, ex. pas de plan d'eau),
  // une petite fiche « arrive bientot » : rien n'est paye, rien n'est envoye au serveur
  const ouvrirActivite = (ac) => {
    fermerFiche(); if (enMonde.lancer(ac, genreDe(ac.id))) return;
    ouverte = true;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer"); fermer.addEventListener("click", fermerFiche);
    carte.append(el("div", "monde-fiche-titre", `${ac.emoji} ${ac.nom}`), el("div", "monde-ligne", "Cette activité arrive bientôt."), fermer);
  };

  const toast = (titre, texte = "", ms = 4500) => { try { vv.m.ui.toast(titre, texte, ms); } catch { /* interface fermee */ } };

  // la COURSE chronometree : des arches lumineuses aux portes du circuit, un chrono ; le serveur suit les portes d'apres les positions recues et paie
  let refCourse = null; let course = null;
  const geoPorte = new TorusGeometry(PORTE_R * 0.5, 0.35, 8, 32); const matPorte = lumineux({ color: "#3BD16F", intensite: 1.6 }); const matPasse = lumineux({ color: "#FFC93C", intensite: 1.2 });
  const elChrono = el("div", "monde-chrono", ""); elChrono.hidden = true; document.body.append(elChrono);
  const finirCourse = () => { if (!course) return; for (const a of course.arches) moteur.scene.remove(a); course = null; elChrono.hidden = true; };
  const ouvrirCourse = (ac) => {
    const ci = C?.circuits.find((q) => q.id === ac.id); if (!ci) return;
    fermerFiche(); ouverte = true;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    const texte = el("div", "monde-ligne", `Passez toutes les portes ${ci.poly.length > 20 ? "et revenez à la porte de départ" : "jusqu'au bout de la piste"}. Plus c'est rapide, plus ça paie (jusqu'à ${fmt(gainDe("vitesse", 3).argent)}). Au volant, c'est mieux !`);
    const go = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", "🏁 Départ"); const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer");
    carte.append(el("div", "monde-fiche-titre", `${ac.emoji} ${ac.nom}`), texte, go, fermer); fermer.addEventListener("click", fermerFiche);
    const lancer = (portes, ferme, longueur) => {
      finirCourse(); fermerFiche();
      const arches = portes.map(([x, z], i) => { const a = new Mesh(geoPorte, matPorte); const [nx, nz] = portes[(i + 1) % portes.length]; a.position.set(x + DECALAGE.x, monde.hauteur(x, z) + PORTE_R * 0.25, z + DECALAGE.z); a.rotation.y = Math.atan2(nx - x, nz - z); a.userData.sansGraphisme = true; moteur.scene.add(a); return a; });
      course = { id: ac.id, portes, ferme, longueur, arches, t0: performance.now(), vus: 0, depart: -1, fini: false }; elChrono.hidden = false;
    };
    refCourse = (m) => {
      if (m.etat === "go") lancer(m.portes, m.ferme, m.longueur);
      else if (m.etat === "refus") { texte.textContent = m.message; }
      else if (m.etat === "fin") { finirCourse(); toast("🏁 Course", m.ok ? `${(m.ms / 1000).toFixed(1)} s · ${"⭐".repeat(m.score) || "pas d'étoile"}${m.argent ? ` · +${fmt(m.argent)}` : ""}` : m.message, 6000); refCourse = null; }
    };
    go.addEventListener("click", () => envoyer({ t: "monde-course-debut", id: ac.id }));
  };
  // chaque image : les portes passees, le chrono, l'arrivee (le serveur a son propre compte)
  const majCourse = (cx, cz) => {
    if (!course) return; const s = (performance.now() - course.t0) / 1000; const n = course.portes.length;
    course.portes.forEach(([x, z], i) => { if (Math.hypot(cx - x, cz - z) <= PORTE_R) { if (course.depart < 0) course.depart = i; if (!(course.vus & (1 << i))) { course.vus |= 1 << i; course.arches[i].material = matPasse; } if (course.vus === (1 << n) - 1 && (course.ferme ? i === course.depart : i !== course.depart)) course.fini = true; } });
    const nb = [...Array(n).keys()].filter((i) => course.vus & (1 << i)).length; elChrono.textContent = `⏱️ ${s.toFixed(1)} s · portes ${nb}/${n}`;
    if (course.fini) { course.fini = false; setTimeout(() => envoyer({ t: "monde-course-fin" }), 500); }
    if (s > 600) { finirCourse(); toast("Course abandonnée", "trop longue."); }
  };

  // la PLONGEE sur l'epave (sites 🤿) : on descend (le serveur compte le temps et loue le masque si besoin), l'air baisse, on fouille au moins 8 s, puis on remonte
  let refPlongee = null;
  const ouvrirPlongee = (ac) => {
    fermerFiche(); ouverte = true;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    let etat = "surface"; let air = 30; let t0 = 0; const texte = el("div", "monde-ligne", ""); const jauge = el("div", "monde-jeu-jauge"); const remplie = el("div", "monde-jeu-zone"); jauge.append(remplie);
    const bouton = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", "🤿 Plonger"); const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer");
    carte.append(el("div", "monde-fiche-titre", `${ac.emoji} ${ac.nom}`), el("div", "monde-ligne", "Fouillez l'épave au moins 8 secondes, et remontez avant d'être à court d'air. Sans équipement à vous : masque et tuba loués 2 500 F."), texte, jauge, bouton, fermer);
    const boucle = () => {
      if (etat !== "fond") return; const s = (performance.now() - t0) / 1000; const reste = Math.max(0, air - s);
      remplie.style.left = "0%"; remplie.style.width = `${(reste / air) * 100}%`; remplie.classList.toggle("monde-air-bas", reste < air * 0.25);
      texte.textContent = s < 8 ? `🔦 Vous fouillez l'épave… ${Math.ceil(8 - s)} s` : `💨 Air : ${Math.ceil(reste)} s — remontez !`;
      if (reste <= 0) { remonter(); return; } requestAnimationFrame(boucle);
    };
    const descendre = (a) => { etat = "fond"; air = a; t0 = performance.now(); voile.classList.add("monde-sous-eau"); bouton.textContent = "⬆️ Remonter"; bouton.disabled = false; boucle(); };
    const remonter = () => { if (etat !== "fond") return; etat = "remonte"; voile.classList.remove("monde-sous-eau"); bouton.disabled = true; bouton.textContent = "…"; vie("plongee-monde-fin"); };
    refPlongee = (m) => {
      if (m.type === "monde-debut") descendre(m.air);
      else if (m.type === "monde-fin") { texte.textContent = m.texte; etat = "surface"; bouton.textContent = "🤿 Replonger"; bouton.disabled = false; }
      else if (m.type === "butin") { texte.textContent = m.texte; }
    };
    bouton.addEventListener("click", () => { if (etat === "surface") { bouton.disabled = true; setTimeout(() => { if (etat === "surface") bouton.disabled = false; }, 3000); vie("plongee-monde-debut"); } else if (etat === "fond") remonter(); });
    fermer.addEventListener("click", () => { if (etat === "fond") remonter(); refPlongee = null; fermerFiche(); });
  };

  // le CRIME : une barre de progression pendant que le serveur compte le temps (cambriolage 7 s, braquage 10 s), puis le butin ; le dark web (revente) est dans le telephone
  let refCrime = null;
  const lancerCrime = (base, lot) => {
    fermerFiche(); ouverte = true;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    const texte = el("div", "monde-ligne", "…"); const jauge = el("div", "monde-jeu-jauge"); const remplie = el("div", "monde-jeu-zone"); jauge.append(remplie); const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer");
    carte.append(el("div", "monde-fiche-titre", base.includes("cambr") ? "🕵️ Cambriolage" : "🔫 Braquage"), texte, jauge, fermer);
    let t0 = 0; let ms = 0; let actif = false; fermer.addEventListener("click", () => { actif = false; refCrime = null; fermerFiche(); });
    const boucle = () => { if (!actif) return; const f = Math.min(1, (performance.now() - t0) / ms); remplie.style.left = "0%"; remplie.style.width = `${f * 100}%`; if (f >= 1) { actif = false; vie(`${base}-fin`, { lot }); } else requestAnimationFrame(boucle); };
    refCrime = (m) => {
      if (m.type === "debut") { texte.textContent = m.texte; ms = m.ms; t0 = performance.now(); actif = true; boucle(); }
      else if (m.type === "fin" || m.type === "refus") { actif = false; texte.textContent = m.texte || m.message; remplie.style.width = m.type === "refus" ? "0%" : "100%"; }
    };
    vie(`${base}-debut`, { lot });
  };

  // les INTERIEURS : on pousse la porte, on entre dans la salle du lieu (posee loin de tout, a la « poche » du monde), on y marche, on y retrouve le menu, la caisse
  // ou le service, et l'on ressort par la porte. Dedans, la position n'est plus envoyee au serveur (il garde celle de la porte : ses verifications de proximite
  // restent vraies) ; les collisions de la salle sont celles de la salle.
  const col = vv.m.monde.collisions; const reseau = vv.m.reseau;
  const salles = new Map(); let dedans = null; let positionOrigine = null;
  const dansPoche = (x, z) => x < POCHE.x + 40 && x > POCHE.x - 40 && z < POCHE.z + 40 && z > POCHE.z - 40;
  { const base = { libre: col.libre.bind(col), hauteur: col.hauteur.bind(col), dansLEau: col.dansLEau.bind(col), normale: col.normale.bind(col) };
    col.libre = (x, z, r = 0.3, y = 0) => {
      if (!dansPoche(x, z)) return base.libre(x, z, r, y);
      const I = dedans?.int; if (!I) return false; const L = I.limites;
      if (!(x > POCHE.x + L.x0 + r * 0.5 && x < POCHE.x + L.x1 - r * 0.5 && z > POCHE.z + L.z0 + r * 0.5 && z < POCHE.z + L.z1 - r * 0.5)) return false;
      for (const q of I.solides || []) if (x > POCHE.x + q.x0 - 0.3 && x < POCHE.x + q.x1 + 0.3 && z > POCHE.z + q.z0 - 0.3 && z < POCHE.z + q.z1 + 0.3) return false;
      return true;
    };
    col.hauteur = (x, z) => (dansPoche(x, z) ? POCHE.y : base.hauteur(x, z));
    col.dansLEau = (x, z) => (dansPoche(x, z) ? false : base.dansLEau(x, z));
    col.normale = (x, z, r = 0.3) => (dansPoche(x, z) ? null : base.normale(x, z, r));
    col.enPlus.push({ x0: POCHE.x - 12, x1: POCHE.x + 12, z0: POCHE.z - 10, z1: POCHE.z + 10 }); }
  const boutonDedans = el("button", "monde-bouton monde-porte monde-caisse", ""); boutonDedans.hidden = true; document.body.append(boutonDedans);
  boutonDedans.addEventListener("click", () => { if (!dedans) return; const svc = SERVICES(vv)[dedans.porte.lieu.type]; if (BOUTIQUES.includes(dedans.porte.lieu.type)) ouvrirBoutique(dedans.porte); else if (svc) svc[1](); });
  const entrerDans = (porte) => {
    const l = porte.lieu; let int = salles.get(l.type);
    if (!int) { int = construireInterieur(moteur, l); moteur.scene.add(int.g); salles.set(l.type, int); }
    fermerFiche();
    int.g.visible = true; dedans = { int, porte };
    if (!positionOrigine) { positionOrigine = reseau.position; reseau.position = () => {}; }
    poserApresPassage(vv.m.controles, POCHE.x + int.spawn.x, POCHE.z + int.spawn.z, int.spawn.cap, [{ x: POCHE.x + int.sortie.x, z: POCHE.z + int.sortie.z, portee: 2.6 }]);      // (2 m hors de la zone de la porte de sortie, passage.js)
    toast(`${l.emoji} ${l.nom}`, "Appuyez sur E devant la porte pour ressortir.", 4500);
  };
  const sortir = () => {
    if (!dedans) return; const { int, porte } = dedans;
    int.g.visible = false; dedans = null; boutonDedans.hidden = true;
    if (positionOrigine) { reseau.position = positionOrigine; positionOrigine = null; }
    // dehors : 2 m hors de la portee de la porte (3,2 m), le dos a la porte (cap = vers la rue)
    const cap = porte.cap || 0;
    poserApresPassage(vv.m.controles, porte.x + DECALAGE.x + Math.sin(cap) * 1.8, porte.z + DECALAGE.z + Math.cos(cap) * 1.8, cap, [{ x: porte.x + DECALAGE.x, z: porte.z + DECALAGE.z, portee: PORTEE }]);
    toast("Vous êtes ressorti.", "", 2500);
  };

  // les messages du serveur sur les biens et les entreprises
  const recevoir = (m) => {
    if (m.t === "prop") { serv = m; for (const b of m.biens || []) { lotsMiens.add(b.lot); monde.statutLot(b.lot, "vous"); } refFiche?.(); }
    else if (m.t === "prop-carte") {
      const miens = new Set(m.miens); for (const l of lotsMiens) if (!miens.has(l)) lotsMiens.delete(l);
      for (const l of m.pris) monde.statutLot(l, miens.has(l) ? "vous" : "pris");
      for (const l of m.ent) { monde.enseigneLot(l.lot, ENTREPRISES[l.type]?.emoji || "🏪", l.nom, l.type); lotsEnseigne.add(l.lot); }
      const vus = new Set(m.ent.map((x) => x.lot)); for (const l of [...lotsEnseigne]) if (!vus.has(l)) { lotsEnseigne.delete(l); monde.retirerEnseigne(l); }
      const pris = new Set(m.pris); for (const [id, e] of monde.lots) if (e.statut !== "ville" && !pris.has(id)) monde.statutLot(id, "libre");
    } else if (m.t === "business") { mesEnt = m.mes || []; vie("prop-carte"); refFiche?.(); }
    else if (m.t === "boutique" && !m.bid) { menuBoutique = m; refBoutique?.(); }
    else if (m.t === "monde-activite") { try { vv.m.ui.toast(m.ok ? "🎯 Partie terminée" : "🎯 Activité", m.ok ? (m.argent ? `Gain : ${fmt(m.argent)} (score ${m.score}/3).` : `Score ${m.score}/3 : pas de gain.`) : (m.message || "Impossible pour l’instant."), 4500); } catch { /* interface fermee */ } }
    else if (m.t === "monde-course") refCourse?.(m);
    else if (m.t === "plongee" && (m.type === "monde-debut" || m.type === "monde-fin" || m.type === "butin")) refPlongee?.(m);
    else if (m.t === "crime") refCrime?.(m);
    else if (m.t === "vie") { refFiche?.(); refBoutique?.(); }
  };

  // chaque image (le jeu l'appelle) : la porte la plus proche, a pied, dans la carte (pas dans la ville seule)
  const maj = (t, x, z, dansCarte, aPied) => {
    peche.maj(t); tir.maj(t); vitesse.maj(t, x, z); saut.maj(t); eau.maj(t); balade.maj(t, x, z); spectacle.maj(t);
    if (dedans) {      // dans une salle : la porte de sortie et le service du lieu
      const I = dedans.int; const pres = Math.hypot(x - (POCHE.x + I.sortie.x), z - (POCHE.z + I.sortie.z)) < 2.6;
      bouton.hidden = !pres || ouverte; if (pres) bouton.textContent = "🚪 Sortir (E)";
      const tp = dedans.porte.lieu.type; const svc = SERVICES(vv)[tp]; const ok = !ouverte && (BOUTIQUES.includes(tp) || svc);
      boutonDedans.hidden = !ok; if (ok) boutonDedans.textContent = BOUTIQUES.includes(tp) ? NOM_MENU[tp] : svc[0];
      return;
    }
    boutonDedans.hidden = true;
    if (!dansCarte) { if (portePres || activitePres) { portePres = null; activitePres = null; bouton.hidden = true; } if (ouverte) fermerFiche(); dernierEtat = -99; return; }
    if (t - dernierEtat > 45) { dernierEtat = t; vie("prop-carte"); vie("biz-liste"); }
    const c = versCarte(x, z);
    majCourse(c.x, c.z);
    if (ouverte && !enMonde.actif() && !document.querySelector(".monde-carte")) { refFiche = null; refBoutique = null; refCrime = null; refPlongee = null; if (partie) partie.stop = true; partie = null; ouverte = false; }          // (une fiche fermee de l'exterieur)
    let meilleure = null; let d2 = PORTEE * PORTEE;
    for (const p of monde.proches(c.x, c.z)) { const e = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (e < d2) { d2 = e; meilleure = p; } }
    if (meilleure !== portePres) { portePres = meilleure; }
    // les reperes d'activite (adresse) a moins de 9 m ; la plongee et les circuits viendront ensuite
    let act = null; for (const { a: ac } of monde.reperes) if (Math.hypot(ac.x - c.x, ac.z - c.z) < 9) act = ac;
    activitePres = act;
    const montrer = (Boolean(portePres) || Boolean(act)) && aPied && !ouverte;
    if (montrer) bouton.textContent = portePres ? `${portePres.lieu.emoji} ${portePres.lot?.prop?.nom || portePres.lieu.nom} — Voir (E)` : `${String(act.id).startsWith("plongee") ? "🤿" : circuits.has(act.id) ? "🏁" : GENRES[genreDe(act.id)].emoji} ${act.nom} — ${Object.hasOwn(ROLE_DE_ACTIVITE, act.id) ? "Parier" : Object.hasOwn(standsDeCarte(paysDeCapitale(vv.villeId)), act.id) ? "Tirer" : circuits.has(act.id) ? "Course" : String(act.id).startsWith("plongee") ? "Plonger" : "Jouer"} (E)`;
    bouton.hidden = !montrer;
  };

  return { maj, recevoir, fermer: fermerFiche, enMonde };
}
