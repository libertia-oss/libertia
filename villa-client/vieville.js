// La vie en ville (cote navigateur) : la barre « argent · niveau · humeur », l'objectif en cours, les gains qui
// s'affichent, la navette villa <-> Soléra, le jour et la nuit, l'ivresse, les comptoirs (Espace Cascade, garba,
// marche, supermarche, concession, banque, CHU), et la conduite de ses vehicules dans les rues.
// Le serveur tient les comptes (villa-serveur/vie.js) : ici on ne fait que demander et montrer.
import * as Ch from "../lib/jeux/chocs.js";
import { tutoSiPremier } from "./fiches.js";
import { nomVilleActive as NV, profilActif, villeActive } from "./ville-active.js";
import * as VV from "../lib/jeux/villes.js";
import { AmbianceReelle, genreSous, jouerPas, Reels } from "./sons-reels.js";
import { Sons } from "./sport-outils.js";
import { actionsRelations } from "./relations.js";
import { Compagnons, ouvrirAnimalerie } from "./animaux.js";
import { Faune } from "./faune.js";
import { animerPattes } from "./montures.js";
import { PAYS } from "../lib/jeux/pays.js";
import * as Regions from "../lib/jeux/cartes/regions.js";
import * as Eq from "../lib/jeux/cartes/equivalents.js";
import { versCarte } from "../lib/jeux/cartes/placement.js";
import * as Y from "../lib/jeux/voyages.js";
// les activites des pays : le libelle du point d'interaction de chaque role (voir lib/jeux/villes.js, `roles`)
const ROLES_UI = {
  bijouterie: { libelle: "💎 Bijouterie : acheter, porter et revendre des bijoux" },
  cheval: { libelle: "🐎 Écuries : louer un cheval" },
  quad: { libelle: "🏁 Piste de quad : courses et location" },
  moto: { libelle: "🏁 Piste de moto : courses et location" },
  paris: { libelle: "🏇 Guichet des paris : courses de chevaux (argent du jeu)" },
  stand: { libelle: "🎯 Stand de tir : une séance de tir" },
  stand2: { libelle: "🎯 Stand de tir : une séance de tir" },
};
import { GaragesVille } from "./garages.js";
import { BoxGeometry, TorusGeometry } from "three";
import { CanvasTexture, Color, CylinderGeometry, DoubleSide, Fog, Group, Mesh, SphereGeometry, MeshStandardMaterial, MeshBasicMaterial, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from "three";
import * as V from "../lib/jeux/ville.js";
import { dansZone as dansCircuit } from "../lib/jeux/circuit.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Lux from "../lib/jeux/vehicules-luxe.js";
import * as Evt from "../lib/jeux/evenements.js";
import { Sillage, PhysiqueBateau, animerBateau, houle, NIVEAU_EAU, tempsEau } from "./bateaux.js";
import { AmbianceVille, animerVehicule, CODES_VEHICULES, contexteAudio, creerVehicule, Fumee, MODELES, modeleDeCode, Physique, PhysiqueAir, animerAeronef, SonMoteur, SonsAutres, Traces } from "./conduite.js";
import { h } from "./interface.js";
import { Releve } from "./releve.js";
import { apercuVehicule } from "./apercu-vehicule.js";
import { brancherDefilement, barreDefilement, indexVoisin } from "./defilement.js";
import { ActionVille } from "./action-ville.js";
import { Collisions } from "./collisions.js";
import { Marqueurs } from "./marqueurs.js";
import { brancherPostes } from "./postes-monde.js";
import { Cadran } from "./cadran.js";
import { imageProduit, photo } from "./produits.js";
import { LIVRAISONS, CHARIOT_MAX } from "../lib/jeux/electro.js";
import * as F from "../lib/jeux/finance.js";
import { brancherPaysCarte, creerRadar, GuideRepere, ICONES, ouvrirCarte } from "./carte-ville.js";
import { vibrerManette } from "./manette.js";
import { installerPluieRoutes } from "./pluie-routes.js";
import { niveauAffichage, ecouterAffichage } from "./affichage.js";
import { poserApresPassage, sortieVilla } from "./passage.js";

const f = Vie.francs;
// la classe de vehicule (ses performances) d'une voiture de la rue, d'apres son modele 3D
export const typeDeModele = (modele) => ({ "sedan-sports": "gt", "hatchback-sports": "gt", suv: "quatre", van: "quatre", delivery: "quatre", truck: "quatre", "race-future": "eclair", race: "course" }[modele] || "woro");
const VUES_VOLANT = ["Poursuite", "Proche", "Lointaine", "Capot", "Habitacle"];
const QUETES_SOLERA = new Set(["quiz5", "maths", "natation", "velo", "garba", "danse", "esatic", "ville", "reviser", "parcelle", "bloc10"]);
const TYPES_VOITURE = { has: (t) => t === "course" || Vie.VEHICULES[t]?.sorte === "voiture" };          // toute voiture du catalogue (la gamme de la concession comprise)
// l'arret de la navette dans la villa (dans le parc, pres du portail)
export const ARRET_VILLA = { x: -8.5, z: 58.2 };

// le pays dont la ville est la CAPITALE (la carte continue l'entoure) ; null pour l'autre ville du pays (elle garde sa ville seule)
const PAYS_DE_VILLE = (id) => Object.values(PAYS).find((p) => p.capitale === id)?.id || null;

export class VieVille {
  constructor(moteur) {
    this.m = moteur;
    this.vie = null;
    this.ville = null;          // construite a la premiere visite
    this.villeId = villeActive();        // afrique (Soléra), neige, asie, ameriques
    this.profil = profilActif();
    this.theme = null;          // le theme de la ville (meteo, glace, neons...) : voir villa-client/themes/
    this.routes = null;         // la chaussee mouillee des villes humides : voir villa-client/pluie-routes.js
    this.enVille = false;
    // les vrais sons (sons-reels.js) : coupes en economie, hors de la ville ou quand le joueur coupe le son
    Reels.regler({ qualite: () => this.m.qualite, enVille: () => this.enVille, coupe: () => Sons.coupe(), ville: this.villeId });
    this.ivresse = 0;
    this.tIvresse = 0;
    this.volant = null;         // le vehicule qu'on conduit en ville
    this.garages = new GaragesVille(this);      // les garages (entrees, menu, interieur 3D)
    this.vehiculesAutres = new Map();
    this.vueVoiture = 0;                 // la vue au volant : 0 poursuite, 1 proche, 2 lointaine, 3 capot, 4 habitacle (voir VUES_VOLANT)
    try { this.vueVoiture = Math.max(0, Math.min(VUES_VOLANT.length - 1, Number(localStorage.getItem("villa-vue-voiture-2")) || 0)); } catch { /* stockage bloque */ }
    this.action = new ActionVille(this);
    this.postes = brancherPostes(this);          // (M3) « Travailler ici » et « S'entrainer ici » dans le monde
    this.persosAutres = new Map();      // la personnalisation des vehicules des autres : "id:type" -> perso (ou null)
    this.garees = new Map();           // les voitures garees de la ville : id -> { ...voiture, groupe }
    this.decorPris = new Map();        // les voitures de la rue prises : id -> fin (ms)
    this.repere = null;                // la destination posee sur la carte : { x, z, nom } (local)
    this.autoVerrou = false;
    try { this.autoVerrou = localStorage.getItem("villa-verrou") === "1"; } catch { /* stockage bloque */ }
    this.attente = [];
    // ?heure=NN (essais seulement) ; sans le parametre, Number(null) valait 0 : minuit force pour tout le monde (nuit permanente)
    { const h = new URLSearchParams(location.search).get("heure"); this.heureForcee = h === null || h === "" ? NaN : Number(h); }
    this.construireHud();
    addEventListener("pagehide", () => this.garderPlace());
    this.ajouterNavette();
  }

  // ---------------------------------------------------------------- la barre du haut
  construireHud() {
    const m = this.m;
    const ui = m.ui;
    this.elArgent = h("span", { class: "vie-argent", texte: "…" });
    this.elNiveau = h("span", { class: "vie-niveau", texte: "" });
    this.elHumeur = h("span", { class: "vie-humeur", texte: "🙂" });
    this.elPuce = h("button", { class: "b vie-puce", type: "button", title: "Ma vie : argent, besoins, missions", "aria-label": "Ma vie", onclick: () => this.ouvrirMaVie() },
      this.elHumeur, this.elArgent, this.elNiveau);
    this.elTel = h("button", { class: "b b-rond tel-bouton", type: "button", title: "Mon téléphone", "aria-label": "Téléphone", texte: "📱", onclick: () => this.telephone() },
      h("b", { class: "pastille", hidden: true }));
    this.elEco = h("button", { class: "b b-rond carte-bouton", type: "button", title: "Carrière et revenus : postes, contrats, coursier, location, concours", "aria-label": "Carrière et revenus", texte: "💼", hidden: true, onclick: () => import("./revenus.js").then((x) => x.ouvrirRevenus(this.m)) });
    this.elCarte = h("button", { class: "b b-rond carte-bouton", type: "button", title: "Carte de la ville (M)", "aria-label": "Carte de la ville", texte: "🗺️", hidden: true, onclick: () => this.ouvrirCarte() });
    const outils = ui.hud.querySelector(".outils");
    outils?.prepend(this.elPuce);
    outils?.insertBefore(this.elTel, outils.querySelector(".jeux-bouton"));
    outils?.insertBefore(this.elCarte, this.elTel);
    outils?.insertBefore(this.elEco, this.elTel);
    // le radar rond (la carte du coin de l'ecran) et la fleche vers la destination
    this.radar = creerRadar();
    this.elRadar = h("button", { class: "radar-wrap", type: "button", hidden: true, title: "Ouvrir la grande carte (M)", "aria-label": "Radar : ouvrir la carte", onclick: () => this.ouvrirCarte() }, this.radar.el);
    ui.hud.append(this.elRadar);
    this.guide = new GuideRepere(this.m);
    addEventListener("keydown", (e) => {
      if (e.target.closest?.("input, textarea, select") || this.m.ui.panneauOuvert || !this.enVille) return;
      const k = e.key.toLowerCase();
      if (k === "m") this.ouvrirCarte();
      else if (k === "l") { if (this.volant) this.verrouRoule(); else this.basculerVerrou(); }
    });
    this.elObjectif = h("button", { class: "vie-objectif", type: "button", hidden: true, onclick: () => this.ouvrirMaVie() });
    ui.colonneGauche().append(this.elObjectif);
    this.elGains = h("div", { class: "vie-gains", "aria-live": "polite" });
    ui.hud.append(this.elGains);
    ui.enVoiture = () => Boolean(this.volant);        // la touche H : klaxon en voiture, affichage ailleurs (affichage.js)
    ecouterAffichage(() => { if (this.volant && this.elVolant) { this.hudVolant(false); this.hudVolant(true); } });   // boutons en icones selon le niveau
    // les besoins faibles : une alerte discrete, au plus une fois par minute
    this.alertes = {};
  }

  // missions et objectifs dont le lieu est a Solera (bibliotheque, piscine, lotissement...) : ailleurs, on le dit (les recompenses ne changent pas)
  lieuAilleurs(id) {
    return this.villeId !== VV.VILLE_PAR_DEFAUT && QUETES_SOLERA.has(id) ? ` (à ${VV.villeDe(VV.VILLE_PAR_DEFAUT).nom})` : "";
  }

  // le releve de la Banque (releve.js) : un par joueur, garde sur l'appareil
  releveBanque() {
    if (!this.releve) {
      this.releve = new Releve(`villa-releve-${this.m.moi?.id ?? "x"}`);
      this.releve.surChangement = () => this.m.telephoneOs?.surVie?.();           // l'appli Banque se redessine quand une ligne s'ajoute
      this.m.ui.surDebit = (montant, objet) => this.releve.indice(-montant, objet);     // un achat confirme (interface.js : confirmerDebit) donne son motif
    }
    return this.releve;
  }

  majHud() {
    const m = this.m;
    const v = this.vie;
    if (!v) return;
    this.elArgent.textContent = f(v.argent);
    const monnaie = Vie.ECHELLE_MONNAIE.courante;
    // « taux fixe » n'a de sens que si la monnaie de la ville n'est pas le franc : a Solera, 1 F = 1 F ne dit rien
    this.elArgent.title = monnaie && monnaie.parF !== 1 ? `${f(v.argent)} · taux fixe : ${Vie.tauxTexte(monnaie)} (${Math.round(v.argent).toLocaleString("fr-FR")} F au compte)` : f(v.argent);
    this.elNiveau.textContent = `Niv ${v.niveau}`;
    this.elHumeur.textContent = v.humeur?.emoji || "🙂";
    this.elPuce.title = `${v.humeur?.nom || ""} · ${f(v.argent)} · niveau ${v.niveau}`;
    const o = Vie.OBJECTIFS.find((x) => x.id === v.prochainObjectif);
    this.elObjectif.hidden = !o;
    if (o) this.elObjectif.replaceChildren(h("b", { texte: "🎯 " }), o.texte + this.lieuAilleurs(o.id), h("small", { texte: ` +${f(o.argent)}` }));
    const demandes = (m.rel ? m.rel.recues.length : (this.demandesAmis || []).length) + (this.appelEntrant ? 1 : 0);
    const p = this.elTel.querySelector(".pastille");
    p.hidden = !demandes;
    p.textContent = String(demandes);
    for (const [k, b] of Object.entries(Vie.BESOINS)) {
      const x = v.besoins?.[k] ?? 50;
      if (x < 15 && performance.now() - (this.alertes[k] || -1e9) > 90000) {
        this.alertes[k] = performance.now();
        const conseils = { faim: "Mangez : garba chez Tantie Awa, marché, supermarché, Espace Cascade.", energie: "Reposez-vous : un transat de la villa, votre lit, ou les soins du CHU.", hygiene: "Douchez-vous (chez vous) ou faites quelques longueurs à la Piscine d’État.", social: "Parlez aux autres, passez du temps avec vos amis.", loisirs: "Jouez, dansez à l’Espace Cascade, faites une course !" };
        m.ui.toast(`${b.emoji} ${b.nom} : presque à zéro`, conseils[k], 5000);
      }
    }
    // l'energie a plat : on ne court plus
    m.controles.fatigue = (v.besoins?.energie ?? 50) < 10;
  }

  // s'abonner a un type de message du serveur (une seule fois par cle : rouvrir une appli ne double pas l'abonnement)
  ecouter(type, cle, f) {
    this.ecouteurs = this.ecouteurs || {};
    this.cles = this.cles || {};
    const k = `${type}:${cle}`;
    if (this.cles[k]) this.ecouteurs[type] = this.ecouteurs[type].filter((x) => x !== this.cles[k]);
    this.cles[k] = f;
    (this.ecouteurs[type] = this.ecouteurs[type] || []).push(f);
  }

  // ---------------------------------------------------------------- les messages du serveur
  recevoir(msg) {
    if (msg.t === "boutique" && !msg.bid && this.pays?.lieux) { this.pays.lieux.recevoir(msg); return true; }          // (le menu d'une boutique de la ville neuve : pas une boutique de joueur)
    if (msg.t === "prop" || msg.t === "prop-carte" || msg.t === "business" || msg.t === "vie" || msg.t === "monde-activite" || msg.t === "monde-course") this.pays?.lieux?.recevoir(msg);          // (les biens de la capitale neuve : lieux-pays.js)
    const m = this.m;
    switch (msg.t) {
      case "police":
        this.action.recevoir(msg);
        return true;
      case "voy":
        this.voy().then((x) => x.recevoir(msg)).catch(() => {});
        return true;
      case "bij": case "monture": case "course": case "tir": case "hip":
        this.paysUi().then((x) => x.recevoir(msg)).catch(() => {});
        return true;
      // les relations : demandes, etat du couple, icones a cote des pseudos (voir relations.js)
      case "rel": case "rel-demande": case "rel-icones":
        import("./relations.js").then((x) => x.recevoir(m, msg));
        return true;
      // une offre de rachat ou d'investissement sur une de mes entreprises (voir villa-serveur/ville-immobilier.js)
      case "entr-offre": {
        const f = Vie.francs;
        const texte = msg.sorte === "rachat"
          ? `${msg.nom} veut racheter « ${msg.nomBiz} » pour ${f(msg.prix)}.`
          : `${msg.nom} veut investir ${f(msg.prix)} dans « ${msg.nomBiz} » (${msg.part} % des bénéfices).`;
        m.ui.demande(texte,
          () => m.reseau.envoyer({ t: "vie", action: "entr-reponse", sorte: msg.sorte, bid: msg.bid, de: msg.de, oui: true }),
          () => m.reseau.envoyer({ t: "vie", action: "entr-reponse", sorte: msg.sorte, bid: msg.bid, de: msg.de, oui: false }));
        return true;
      }
      case "passager-demande":
        m.ui.demande(`${msg.nom} vous propose une place dans sa voiture.`,
          () => m.reseau.envoyer({ t: "vie", action: "passager-reponse", de: msg.de, oui: true }),
          () => m.reseau.envoyer({ t: "vie", action: "passager-reponse", de: msg.de, oui: false }));
        return true;
      case "passager-ok": {
        const j = m.joueurs.get(msg.de);
        if (!j) return true;
        if (this.volant) this.descendre(true);
        const c = m.controles;
        this.enPassager = { de: msg.de, nom: msg.nom, absentDepuis: 0, camera: { tangage: c.tangage, distance: c.distance } };
        m.sInstaller({ x: j.cible.x, z: j.cible.z, rot: j.cible.r ?? 0, y: 0.25, code: 2, message: `🚗 Passager·ère de ${msg.nom}` });
        // a bord : on ne marche plus (le joystick ne fait plus descendre), la camera est celle du conducteur
        c.bloque = true;
        c.pilotage = true;
        m.joueur.groupe.visible = false;
        m.ui.toast(`🚗 À bord avec ${msg.nom}`, m.telephone ? "Le bouton en bas pour descendre." : "E ou Échap pour descendre.", 3500);
        return true;
      }
      case "passager-fin":
        if (this.enPassager) this.finPassager(msg.raison);
        return true;
      case "passager-monte":
        m.ui.toast(`🚪 ${msg.nom} monte dans votre voiture`, "Votre voiture est ouverte : L pour condamner les portières.", 3500);
        return true;
      case "perso-veh":
        this.persosAutres.set(`${msg.id}:${msg.type}`, msg.p && Object.keys(msg.p).length ? msg.p : null);
        if (msg.id === m.moi.id && this.vie) { this.vie.perso = { ...(this.vie.perso || {}), [msg.type]: msg.p || {} }; if (this.volant?.type === msg.type) this.repeindreMaVoiture(); }
        return true;
      case "passager-liste":
        this.passagers = msg.passagers || [];
        this.panneauPassagers?.();
        return true;
      case "choc-recu": {
        const degre = msg.force < 0.3 ? 0 : msg.force < 0.6 ? 1 : 2;
        m.ui.toast(`🚗💥 ${msg.nom} a percuté votre voiture`, `Choc ${["léger", "moyen", "violent"][degre]} : état ${100 - (msg.etat || 0)} %`, 3500);
        this.secousse = Math.max(this.secousse || 0, msg.force * 1.2);
        return true;
      }
      case "amende":
        m.ui.banniere(`🚨 Amende : ${f(msg.montant)}`, `Véhicule dans un espace privé (${msg.lieu}). Garez-vous dehors.`, { duree: 5000 });
        return true;
      case "chariot-ok":
        this.chariot = {};
        this.redessiner?.();
        m.ui.toast(msg.mode === "taxi" ? "🚕 Le taxi apporte vos courses" : msg.mode === "direct" ? "🏠 Courses livrées dans votre frigo" : "🛒 Chariot dans votre coffre", msg.mode === "voiture" ? "Rendez-vous devant votre maison : touchez votre parcelle > « Déposer mon chariot »." : msg.mode === "taxi" ? "Elles arrivent dans quelques instants." : "Bon appétit !", 5000);
        if (msg.mode === "taxi") setTimeout(() => m.reseau.envoyer({ t: "vie", action: "etat" }), msg.delai + 600);
        return true;
      case "galerie":
        this.galerie = msg;
        this.majGalerie();
        return true;
      case "boutique":
        if (this.panneauBoutique && this.boutiqueOuverte?.bid === msg.bid) { this.boutiqueOuverte = msg; this.panneauBoutique(); } else import("./commerce.js").then((x) => x.ouvrirBoutique(m, msg));
        return true;
      case "store":
        this.store = msg;
        this.panneauStore?.();
        return true;
      case "assoc-demande":
        m.ui.demande(`🤝 ${msg.de} vous propose ${msg.part} % de « ${msg.nom} » pour ${f(msg.prix)}.`,
          () => m.reseau.envoyer({ t: "vie", action: "assoc-reponse", bid: msg.bid, oui: true }),
          () => m.reseau.envoyer({ t: "vie", action: "assoc-reponse", bid: msg.bid, oui: false }));
        return true;
      case "revenus":
        this.revenus = msg;
        this.panneauRevenus?.();
        return true;
      case "eco":
        this.eco = msg;
        this.panneauRevenus?.();
        return true;
      case "business":
        this.business = msg;
        this.panneauBusiness?.();
        return true;
      case "bourse":
        if (msg.sous) (this.bourseAnnexes = this.bourseAnnexes || {})[msg.sous] = msg;       // bougies, lecon, quiz : voir bourse.js
        else this.bourse = msg;
        this.panneauBourse?.();
        return true;
      case "president":
      case "fete":
      case "virement-cible":
      case "idee-ok":
      case "idees":
        import("./evenements.js").then((x) => x.recevoir(m, msg));
        return true;
      case "casino":
        this.panneauCasino?.(msg);
        return true;
      case "classement":
        this.classement = msg;
        this.panneauClassement?.();
        return true;
      case "metiers":
        this.metiers = msg;
        this.metiersRecuLe = performance.now();
        this.panneauMetiers?.();
        return true;
      case "animal-ok":
        m.ui.toast(msg.texte, msg.trucs ? `Nouveau tour : ${msg.trucs}` : "");
        this.compagnons?.fete(msg.id);
        return true;
      case "animal-niveau":
        m.ui.banniere(`🐾 ${msg.nom} : lien niveau ${msg.niveau}`, "Votre complicité grandit : de nouveaux tours à apprendre !", { duree: 5000 });
        return true;
      case "vie":
        this.vie = msg.vie;
        this.vieRecue = Date.now();
        this.releveBanque().solde(msg.vie.argent);
        try { (this.compagnons ||= new Compagnons(m)).sync(msg.vie.animaux, msg.vie.parcelle); } catch (e) { console.warn("compagnons", e); }
        if (msg.clans) this.clans = msg.clans;
        if (!this.departFait) { this.departFait = true; this.departGTA(); }
        this.majHud();
        this.panneauVie?.();
        try { this.garages?.vieChangee(); } catch (e) { console.warn("garages", e); }
        this.redessiner?.();
        return true;
      case "clans":
        this.clans = msg.clans;
        this.redessiner?.();
        return true;
      case "gain":
        this.releveBanque().indice(msg.argent, msg.quoi);
        this.afficherGain(msg.argent, msg.xp, msg.quoi);
        return true;
      case "niveau":
        m.ui.banniere(`⭐ Niveau ${msg.niveau} !`, "De nouveaux véhicules et de nouvelles choses s’ouvrent à vous.", { dore: true, duree: 6000 });
        this.son("niveau");
        return true;
      case "mission":
        this.releveBanque().indice(msg.argent, `✅ Mission du jour : ${msg.texte}`);
        m.ui.banniere("✅ Mission du jour réussie", `${msg.texte} · +${f(msg.argent)} · +${msg.xp} XP`, { duree: 6000 });
        this.son("caisse");
        return true;
      case "objectif":
        this.releveBanque().indice(msg.argent, `🎯 Objectif atteint : ${msg.texte}`);
        m.ui.banniere("🎯 Objectif atteint !", `${msg.texte} · +${f(msg.argent)}`, { dore: true, duree: 6000 });
        this.son("niveau");
        return true;
      case "bonus-jour":
        this.releveBanque().indice(msg.argent, "🎁 Bonus du jour");
        setTimeout(() => m.ui.banniere(`🎁 Bonus du jour : +${f(msg.argent)}`, msg.serie > 1 ? `${msg.serie} jours de suite ! Revenez demain pour plus (jusqu’à 2 000 F par jour).` : "Revenez chaque jour : le bonus grandit avec la série.", { dore: true, duree: 7000 }), 2500);
        return true;
      case "achat":
        this.releveBanque().indice(-(msg.prix || 0), msg.texte);
        if (m.restoAttente) m.charger("restaurant").then((r) => r.servi(m));       // la commande est payee : on sert
        m.ui.toast(msg.texte, msg.prix ? `− ${f(msg.prix)}` : "", 2600);
        if (msg.prix) this.son("caisse");
        this.redessiner?.();
        return true;
      case "boisson":
        if (m.restoAttente) m.charger("restaurant").then((r) => r.servi(m));        // boisson commandee a table : on la sert (verre, gorgees)
        this.ivresse = msg.ivresse;
        this.tIvresse = performance.now();
        if (msg.ivresse >= Vie.IVRESSE_MAX) this.trouNoir();
        else if (msg.ivresse > 60) m.ui.toast("🥴 Ça tourne un peu…", "L’abus d’alcool est dangereux pour la santé. À consommer avec modération.", 4000);
        return true;
      case "course-taxi":
        this.courseTaxi(msg);
        return true;
      case "taxi-devis":
        this.panneauTaxi(msg);
        return true;
      case "location":
        m.ui.fermerPanneau();
        this.conduire("velo", { location: true });
        return true;
      case "taxi":
        m.ui.fermerPanneau();
        this.fondu(async () => {
          m.quitterPlace();
          // (depuis la villa, au debut de la partie) la ville et la carte du pays ne sont pas encore construites : on les prepare d'abord
          if (!this.ville || (msg.lieu === "pays" && !this.pays)) { try { await this.preparerVille(); } catch (e) { console.error(e); } }
          // (ville neuve) le point d'arrivee doit etre un sol libre hors de l'eau : sinon on cherche le plus proche, a moins de 25 m (le serveur tolere 30 m)
          let { x, z } = msg; const col = m.monde.collisions;
          if (msg.lieu === "pays" && !(col.libre(x, z, 0.4) && !col.dansLEau?.(x, z))) {
            cherche: for (let r = 2; r <= 25; r += 2) for (let a = 0; a < 16; a++) { const px = x + Math.cos((a * Math.PI) / 8) * r; const pz = z + Math.sin((a * Math.PI) / 8) * r; if (col.libre(px, pz, 0.4) && !col.dansLEau?.(px, pz)) { x = px; z = pz; break cherche; } }
          }
          // (ville neuve) le serveur explique ou il nous emmene : le lieu equivalent de la ville neuve, ou l'ancienne ville quand le lieu n'existe que la
          m.controles.teleporter(x, z); m.ui.toast("🚕 Vous êtes arrivé.", `${msg.note ? `${msg.note} · ` : ""}${Number.isFinite(msg.prix) ? `Course payée : ${f(msg.prix)}` : ""}`, msg.note ? 6000 : undefined); }, msg.lieu === "pays" ? "🚕 En route vers la ville neuve…" : "🚕 En route…");
        return true;
      case "amitie":
        m.ui.banniere(`${msg.emoji} ${msg.nom} : ${msg.niveau}`, "Plus vous passez de temps ensemble, plus votre amitié grandit.", { duree: 5000 });
        return true;
      case "ami-demande":
        this.demandesAmis = [...(this.demandesAmis || []).filter((d) => d.de !== msg.de), msg];
        m.ui.demande(`${msg.nom} veut devenir votre ami(e).`,
          () => { m.reseau.envoyer({ t: "vie", action: "ami-reponse", a: msg.de, oui: true }); this.demandesAmis = this.demandesAmis.filter((d) => d.de !== msg.de); this.majHud(); },
          () => { m.reseau.envoyer({ t: "vie", action: "ami-reponse", a: msg.de, oui: false }); this.demandesAmis = this.demandesAmis.filter((d) => d.de !== msg.de); this.majHud(); },
          { duree: 60000, cle: `ami:${msg.de}`, surExpiration: () => m.ui.toast("Demande d’ami en attente", `${msg.nom} : elle reste dans l’appli Amis.`) });
        this.majHud();
        return true;
      case "dit-groupe":
        m.ui.filGroupe?.(msg.portee, { nom: msg.nom, texte: msg.texte, couleur: msg.couleur, role: msg.role, moi: msg.id === m.moi.id });
        if (msg.id !== m.moi.id) m.joueurs.get(msg.id)?.avatar.dire(msg.texte, m.t);
        return true;
      case "parcelles":
      case "maison":
      case "maison-ok":
      case "blocs":
        this.maisons?.recevoir(msg);
        return true;
      case "quiz":
      case "quiz-resultat":
      case "caisse":
      case "epreuve":
      case "concours":
      case "concours-recu":
        m.charger("epreuves").then((e) => e.recevoir(m, msg));
        return true;
      case "garees":
        this.majGarees(msg);
        return true;
      case "prise":
        this.priseVoiture(msg);
        return true;
      case "transport":
        this.traversee(msg);
        return true;
      case "garage-ok":
        try { this.garages.rangee(msg); } catch (e) { console.warn("garage-ok", e); }
        return true;
      case "vol-garage-ok":
        if (this.volant) { this.volant.sansGarer = true; this.descendre(true); }
        m.ui.banniere(msg.mode === "casse" ? "♻️ Voiture revendue à la casse" : "🏠 Voiture volée : dans votre garage !", msg.mode === "casse" ? "Une partie du prix vous est versée." : "Retrouvez-la dans le téléphone (Garage) : « Appeler ici ».", { dore: true, duree: 6000 });
        return true;
      case "vol":
        m.ui.banniere(`🚨 ${msg.nom} a volé votre ${msg.voiture} !`, "Condamnez-la la prochaine fois (touche L, ou le téléphone). Rappelez-en une depuis le Garage.", { duree: 7000 });
        return true;
      case "tel":
      case "vocal":
      case "vocal-ok":
      case "photo":
      case "photo-ok":
        m.charger("telephone").then((t) => t.recevoir(m, msg));
        return true;
      default:
        if (msg.t === "achat-ok") m.ui.banniere("💳 Achat confirmé", `${Vie.francs(msg.credits)} ajoutés à votre compte. Merci !`, { dore: true, duree: 8000 });
        if (msg.t === "pari-offre") import("./paris.js").then((x) => x.offreRecue(m, msg.pari));
        if (msg.t === "pari-fin" && !msg.gagne) m.ui.toast("🎲 Pari perdu", `${Vie.francs(msg.mise)} pour votre adversaire. Revanche ?`, 4000);
        if (msg.t === "niveau-competence") m.ui.banniere(`🎯 Niveau ${msg.niveau} !`, "Votre compétence progresse : appli Compétences.", { dore: true, duree: 6000 });
        if (msg.t === "sims" && msg.fin && !this.ecouteurs?.sims?.length) m.ui.toast("🎯 Compétences", msg.fin, 3500);
        // pendant une seance, un joueur immobile n'envoie pas de position : un battement toutes les 20 s fait compter le temps
        if (msg.t === "sims") {
          clearInterval(this.battementSims);
          this.battementSims = msg.seance ? setInterval(() => m.reseau.envoyer({ t: "vie", action: "sims-tick" }), 20000) : null;
        }
        if (msg.t === "pubs") {
          this.pubs = msg.actives || [];
          if (this.ville) import("./publicite.js").then((x) => x.majPancartes(m, this.pubs)).catch(() => {});
        }
        // le nom de rue aux encheres (rues.js) : les noms choisis, l'etat des encheres, les messages du serveur
        if (msg.t === "rues") import("./rues.js").then((x) => x.majNomsRues(m, msg.noms)).catch(() => {});
        if (msg.t === "rues-etat") this.etatRues = msg;
        if (msg.t === "rues-note") m.ui.banniere(msg.titre, msg.texte, { dore: true, duree: 9000 });
        // les applis de la version commerciale s'abonnent a leurs messages (vv.ecouter("immo", fn))
        if (this.ecouteurs?.[msg.t]) { for (const f of this.ecouteurs[msg.t]) { try { f(msg); } catch (e) { console.error(msg.t, e); } } return true; }
        return ["pubs", "niveau-competence", "sims", "pari-offre", "pari-fin", "achat-ok", "rues", "rues-etat", "rues-note", "rues-admin"].includes(msg.t);
    }
  }

  // « +150 F » qui monte et s'efface (et l'XP)
  afficherGain(argent, xp, quoi) {
    if (!argent && !xp) return;
    const el = h("div", { class: `vie-gain${argent < 0 ? " perte" : ""}` },
      argent ? h("b", { texte: `${argent > 0 ? "+" : ""}${f(argent)}` }) : null, xp ? h("span", { texte: ` +${xp} XP` }) : null, quoi ? h("small", { texte: quoi }) : null);
    this.elGains.append(el);
    setTimeout(() => el.remove(), 2600);
    if (argent > 0) this.son("caisse");
  }

  // de petits sons (fabriques)
  son(sorte) {
    if (sorte === "caisse" && Reels.jouer("argent", { v: 0.7 })) return;          // le vrai son de monnaie, sinon la synthese
    try {
      this.audio = this.audio || contexteAudio();
      const a = this.audio;
      if (!a) return;
      if (a.state === "suspended") a.resume();
      const t = a.currentTime;
      const notes = sorte === "niveau" ? [[523, 0], [659, 0.1], [784, 0.2], [1046, 0.32]] : [[1318, 0], [1760, 0.07]];
      for (const [fr, d] of notes) {
        const o = a.createOscillator();
        const g = a.createGain();
        o.type = sorte === "niveau" ? "triangle" : "sine";
        o.frequency.value = fr;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.07, t + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
        o.connect(g).connect(a.destination);
        o.start(t + d);
        o.stop(t + d + 0.3);
      }
    } catch { /* sans son */ }
  }

  // ---------------------------------------------------------------- « Ma vie » : besoins, missions, objectifs, sac
  ouvrirMaVie() {
    const m = this.m;
    const corps = h("div", { class: "ma-vie" });
    const dessiner = () => {
      const v = this.vie;
      if (!v) { corps.replaceChildren(h("p", { texte: "Chargement…" })); return; }
      const xpN = Vie.xpPourNiveau(v.niveau);
      const xpS = Vie.xpPourNiveau(v.niveau + 1);
      const missions = v.missions?.liste || [];
      corps.replaceChildren(
        h("div", { class: "vie-resume" },
          h("div", {}, h("b", { texte: f(v.argent) }), h("small", { texte: "argent du jeu (fictif)" })),
          h("div", {}, h("b", { texte: `Niveau ${v.niveau}` }), h("div", { class: "jauge-vie" }, h("span", { style: { width: `${Math.round(((v.xp - xpN) / (xpS - xpN)) * 100)}%` } })), h("small", { texte: `${v.xp} / ${xpS} XP` })),
          h("div", {}, h("b", { texte: `${v.humeur.emoji} ${v.humeur.nom}` }), h("small", { texte: v.humeur.gain !== 1 ? `gains ×${String(v.humeur.gain).replace(".", ",")}` : "gains normaux" }))),
        // le patron de la ville : tout ce qui est depense dans ses lieux (hotels, casino, supermarche, taxis, garage, bars...) lui revient
        v.admin && v.recettes !== undefined ? h("p", { class: "note", texte: `🏛️ Recettes de la ville : ${f(v.recettes)} (hôtels, résidences, casino, bars, supermarché, taxis, garage… tout ce qui n’appartient pas à un joueur).` }) : "",
        h("h3", { texte: "Besoins" }),
        h("div", { class: "besoins" }, ...Object.entries(Vie.BESOINS).map(([k, b]) => {
          const x = v.besoins[k] ?? 0;
          return h("div", { class: `besoin${x < 25 ? " bas" : ""}` }, h("span", { texte: `${b.emoji} ${b.nom}` }), h("div", { class: "jauge-vie" }, h("span", { style: { width: `${x}%` } })));
        })),
        h("p", { class: "note", texte: "Plus vos besoins sont remplis, plus vous gagnez d’argent (jusqu’à ×1,2). Mal en point, vous gagnez moitié moins." }),
        h("h3", { texte: `Missions du jour${v.missions?.bonus ? " ✅" : ""}` }),
        h("ul", { class: "missions" }, ...missions.map((mi) => {
          const d = Vie.MISSIONS.find((x) => x.id === mi.id);
          if (!d) return "";
          const fini = mi.fait >= d.but;
          return h("li", { class: fini ? "fini" : "" }, h("span", { texte: `${fini ? "✅" : "⬜"} ${d.texte}${this.lieuAilleurs(d.id)}` }), h("small", { texte: `${Math.min(mi.fait, d.but)}/${d.but} · +${f(d.argent)}` }));
        })),
        h("p", { class: "note", texte: `Les 3 missions réussies : +${f(Vie.BONUS_MISSIONS.argent)} en plus. Nouvelles missions chaque jour à minuit (heure de ${NV()}).` }),
        h("h3", { texte: "Objectifs" }),
        h("ol", { class: "objectifs" }, ...Vie.OBJECTIFS.map((o) => h("li", { class: v.objectifs.includes(o.id) ? "fini" : o.id === v.prochainObjectif ? "courant" : "" }, `${v.objectifs.includes(o.id) ? "✅ " : ""}${o.texte}`, h("small", { texte: ` +${f(o.argent)}` })))),
        h("h3", { texte: "Mon sac" }),
        Object.keys(v.inventaire || {}).length
          ? h("div", { class: "rangee" }, ...Object.entries(v.inventaire).map(([k, n]) => {
            const a = Vie.NOURRITURE[k];
            return a ? h("button", { class: "b", type: "button", texte: `${a.emoji} ${a.nom} ×${n} · manger`, onclick: () => m.reseau.envoyer({ t: "vie", action: "manger", article: k }) }) : "";
          }))
          : h("p", { class: "note", texte: "Vide. Au marché ou au supermarché, « Garder » met un article dans le sac (à manger plus tard, ou dans votre frigo)." }),
        v.records && Object.keys(v.records).length ? h("p", { class: "note", texte: `Records : ${Object.entries(v.records).map(([k, t]) => `${k} ${(t / 1000).toFixed(1).replace(".", ",")} s`).join(" · ")}` }) : "",
        h("p", { class: "note", texte: `Série : ${v.serie?.n || 1} jour(s) de suite. Clan : ${m.moi.clan || "—"}.` }));
    };
    dessiner();
    this.panneauVie = dessiner;
    m.ui.ouvrirPanneau("Ma vie", corps, { onFermer: () => { this.panneauVie = null; } });
  }

  telephone() {
    const ouvrir = () => this.m.charger("telephone").then((t) => t.ouvrirTelephone(this.m)).catch(() => this.m.ui.toast("Téléphone indisponible pour l’instant."));
    // la toute premiere fois : un tutoriel court, puis le telephone s'ouvre
    if (!tutoSiPremier(this.m, "telephone", ouvrir)) ouvrir();
  }

  // ---------------------------------------------------------------- la navette (villa <-> Soléra)
  ajouterNavette() {
    const m = this.m;
    m.ajouterInteractif(ARRET_VILLA.x, ARRET_VILLA.z, 0, 2.2, 2.6, 1.6, `🚌 Navette pour ${NV()} (la ville)`, () => this.allerEnVille(), 2.6);
    m.monde.plan.lieux.push({ nom: `🚌 ${NV()} (la ville, en navette)`, x: ARRET_VILLA.x, z: ARRET_VILLA.z + 0.8, ville: true });
  }

  async preparerVille() {
    if (this.ville) return this.ville;
    if (!this.promesseVille) {
      this.promesseVille = (async () => {
        const mod = await import("./ville.js");
        // le theme de la ville (quartiers, meteo, flore) : son chunk est charge JUSTE avant, jamais ceux des autres villes
        {
          try { this.m.profilVille = await (await import("./themes/index.js")).chargerTheme(this.villeId); } catch (e) { console.warn("theme de la ville indisponible", e); this.m.profilVille = null; }
        }
        mod.nommerVille(this.profil.nom);
        const ville = mod.construireVille(this.m);
        try { this.theme = this.m.profilVille?.appliquer?.(this.m, ville) || null; } catch (e) { console.warn("theme de la ville", e); this.theme = null; }
        // la chaussee mouillee des villes humides (Mizukaze, Soléra) : voir pluie-routes.js
        try { this.routes = installerPluieRoutes(this.m, ville, this.theme); } catch (e) { console.warn("pluie sur les routes", e); this.routes = null; }
        this.modVille = mod;
        // la carte continue du pays autour de la ville (capitales : voir ville-pays.js) ; ses collisions prolongent celles de la ville
        if (!new URLSearchParams(location.search).has("sanspays") && PAYS_DE_VILLE(this.villeId)) {
          try { this.pays = await (await import("./ville-pays.js")).construirePays(this.m, PAYS_DE_VILLE(this.villeId), ville); if (this.pays) { this.pays.lieux = (await import("./lieux-pays.js")).brancherLieux(this.m, this.pays.monde, this, this.pays.C); brancherPaysCarte(this.pays); } } catch (e) { console.warn("carte du pays indisponible", e); this.pays = null; }
        }
        this.m.monde.collisions.ajouterMonde(this.pays ? V.ZONE_JEU : V.ZONE, ville.collisions);
        // (pays) un point d'interaction a l'entree du lieu de chaque role de la ville (bijouterie, ecurie, piste, stand, guichet de paris)
        for (const [role, lieuId] of Object.entries(VV.rolesDe(villeActive()))) {
          const L = lieuId && ROLES_UI[role] ? (V.lieu(lieuId) || null) : null;
          if (L?.entree) ville.interactifs.push({ x: L.entree.x, z: L.entree.z + 3, l: 3, h: 1.8, p: 3, libelle: ROLES_UI[role].libelle, action: "role", arg: { role }, portee: 5 });
        }
        for (const i of ville.interactifs) {
          this.m.ajouterInteractif(i.x + V.OX, i.z + V.OZ, i.rot || 0, i.l, i.h, i.p, i.libelle, () => this.agir(i), i.portee || 2.4, i.y ?? 0.12);
        }
        // les lumieres bleues au sol (en coordonnees du monde)
        this.m.reseau.envoyer({ t: "vie", action: "galerie" });
        this.marqueurs = new Marqueurs(this.m.scene, ville.interactifs.map((i) => ({ ...i, x: i.x + V.OX, z: i.z + V.OZ })), (i) => this.agir(i));
        this.ville = ville;
        // les plaques de rue (le nom choisi aux encheres : voir rues.js)
        import("./rues.js").then((x) => { this.panneauxRue?.liberer(); this.panneauxRue = x.installerPlaques(this.m, ville); if (this.nomsRues) this.panneauxRue?.peindre(); }).catch((e) => console.error("plaques de rue", e));
        // les pancartes publicitaires (annonces payees par les joueurs : voir publicite.js)
        import("./publicite.js").then((x) => x.majPancartes(this.m, this.pubs || [])).catch((e) => console.error("pancartes", e));
        this.carteVille = mod.planCarte(ville);
        this.preparerDecor();
        this.elCarte.hidden = !this.enVille;
        this.elEco.hidden = !this.enVille;
        // la camera ne traverse ni les immeubles ni les toits de la ville (comme les murs de la villa)
        const avant = this.m.monde.obstruction;
        let proches = [];
        let tProches = -1e9;
        this.m.monde.obstruction = (a, b) => {
          const f = avant(a, b);
          if (!V.dansZone(a.x, a.z)) return f;
          const t = performance.now();
          if (t - tProches > 400) {
            tProches = t;
            proches = ville.occultants.filter((o) => o.x1 > a.x - 30 && o.x0 < a.x + 30 && o.z1 > a.z - 30 && o.z0 < a.z + 30);
          }
          return Math.min(f, premierObstacle(a, b, proches));
        };
        // les maisons du lotissement
        try {
          const M = await import("./maison.js");
          this.maisons = new M.Maisons(this.m, ville);
        } catch (e) { console.warn("maisons indisponibles", e); }
        return ville;
      })();
    }
    return this.promesseVille;
  }

  async allerEnVille(lieu = null) {
    const m = this.m;
    if (this.enTrajet) return;      // un seul trajet a la fois (double clic, navette + telephone...)
    m.ui.fermerPanneau();
    // on retient ou l'on etait dans la villa : le retour y depose le joueur, pas a l'arret
    // (seulement un endroit ordinaire : ni l'eau, ni le circuit, ni un espace ferme dont l'acces peut changer d'ici la)
    const c0 = m.controles;
    if (c0 && !V.dansZone(c0.pos.x, c0.pos.z)) {
      const piece = m.monde?.piece?.(c0.pos.x, c0.pos.z);
      const ordinaire = c0.mode !== "nage" && !dansCircuit(c0.pos.x, c0.pos.z) && !["vip", "prive", "baddies"].includes(piece?.id);
      this.retourPos = ordinaire ? { x: c0.pos.x, z: c0.pos.z } : null;
      try {
        if (this.retourPos) sessionStorage.setItem("villa-retour-pos", JSON.stringify(this.retourPos));
        else sessionStorage.removeItem("villa-retour-pos");
      } catch { /* stockage bloque */ }
    }
    this.enTrajet = true;
    m.ui.toast(`🚌 En route pour ${NV()}…`, "La navette de la villa traverse le pont.", 2500);
    try {
      await this.preparerVille();
    } catch (e) {
      console.error(e);
      m.ui.toast("La navette ne peut pas partir pour l’instant.", "Réessayez dans un moment.");
      this.enTrajet = false;
      return;
    }
    this.fondu(() => {
      this.enTrajet = false;
      m.quitterPlace();
      // sortie de la villa (sans lieu voulu) : devant l'entree de la villa en ville, cote rue, libre de marcher (passage.js, plan 5 / L1)
      const p = lieu ? V.versMonde(lieu.x, lieu.z) : sortieVilla();
      // (verrou 1,5 s : la touche E tenue sur l'arret de la villa ne repart pas aussitot de la gare)
      poserApresPassage(m.controles, p.x, p.z, lieu ? Math.PI : p.cap, lieu ? [] : p.zones);
      m.controles.lacet = 0;
      m.reseau.envoyer({ t: "vie", action: "arrivee-ville" });
      // la monnaie de la ville : meme valeur, autre unite (taux fixe, affiche ici et sur le solde)
      if (Vie.ECHELLE_MONNAIE.courante && Vie.ECHELLE_MONNAIE.courante.parF !== 1) setTimeout(() => m.ui.toast(`💱 Monnaie : ${this.profil.monnaie.nom}`, `${Vie.tauxTexte(Vie.ECHELLE_MONNAIE.courante)} · votre argent garde la même valeur`, 6000), 1500);
      m.ui.banniere(`🏙️ Bienvenue à ${NV()} !`, `${V.lieu("gare").nom} · ${V.RUES[4].nom} et ${V.lieu("alaba").nom} au sud · ${V.lieu("esatic").nom} à l’est · ${V.lieu("lotissement").nom} à l’ouest.`, { duree: 8000 });
    });
  }

  retourVilla() {
    const m = this.m;
    if (this.action?.recherche) { m.ui.toast("🚨 La navette ne prend pas les recherchés.", "Semez d’abord la police en ville !"); return; }
    if (this.action?.enPrison) { m.ui.toast("⛓️ Vous êtes en prison.", "Purgez votre peine d’abord."); return; }
    if (this.enTrajet) return;
    this.enTrajet = true;
    this.descendre(true);
    // on revient la ou l'on avait pris la navette (sinon, a l'arret du parc)
    let retour = this.retourPos;
    if (!retour) { try { retour = JSON.parse(sessionStorage.getItem("villa-retour-pos") || "null"); } catch { retour = null; } }
    const valide = retour && Number.isFinite(retour.x) && Number.isFinite(retour.z) && !V.dansZone(retour.x, retour.z);
    this.fondu(() => {
      this.enTrajet = false;
      m.quitterPlace();
      // (la ou l'on a pris la navette est a moins de 2,6 m de l'arret : on recule hors de sa portee, dos a l'arret, passage.js)
      const zoneArret = [{ x: ARRET_VILLA.x, z: ARRET_VILLA.z, portee: 2.6 }];
      if (valide) poserApresPassage(m.controles, retour.x, retour.z, Math.PI, zoneArret);
      else poserApresPassage(m.controles, ARRET_VILLA.x, ARRET_VILLA.z - 1.6, Math.PI, zoneArret);
      m.controles.lacet = 0;
      m.ui.toast("🏠 De retour à la villa", valide ? "La navette vous a déposé là où vous l’avez prise." : "La navette vous a déposé dans le parc.");
    });
  }

  // Un fondu au noir pendant lequel `faire` (peut etre asynchrone : chargement d'une ville) s'execute. Le voile reste jusqu'a la fin, avec un texte
  // (jamais un ecran noir muet de 30 s), et si `faire` echoue on le dit au lieu de laisser le joueur devant un noir ou une scene a moitie changee.
  fondu(faire, texte = "") {
    const voile = h("div", { class: "fondu-noir" }, texte ? h("p", { texte }) : "");
    this.m.ui.hud.append(voile);
    requestAnimationFrame(() => voile.classList.add("noir"));
    setTimeout(async () => {
      const patience = texte ? setTimeout(() => { const p = voile.querySelector("p"); if (p) p.textContent = `${texte} Encore un instant, la ville se construit…`; }, 6000) : null;
      try { await faire(); } catch (e) {
        console.error("fondu", e);
        this.m.ui.toast("Le voyage n’a pas abouti.", "Rien n’est perdu : réessayez, ou rechargez la page.", 6000);
      } finally {
        clearTimeout(patience);
        setTimeout(() => { voile.classList.remove("noir"); setTimeout(() => voile.remove(), 600); }, 250);
      }
    }, 550);
  }

  // l'aeroport (aeroport-ui.js) : charge a la premiere utilisation (comptoir, hangar, ou premier vol d'un appareil)
  aero() {
    this.aeroPromesse = this.aeroPromesse || import("./aeroport-ui.js").then((x) => { x.brancher(this); this.aeroMod = x; return x; }).catch((e) => { console.error("aeroport", e); this.aeroPromesse = null; throw e; });
    return this.aeroPromesse;
  }

  // les voyages (voyages-ui.js) : gare maritime, peage, ecran de traversee, arrivee ; charge a la premiere utilisation ou au premier message « voy »
  voy() {
    this.voyPromesse = this.voyPromesse || import("./voyages-ui.js").then((x) => { x.brancher(this); return x; }).catch((e) => { console.error("voyages", e); this.voyPromesse = null; throw e; });
    return this.voyPromesse;
  }

  // les activites des pays (pays-ui.js) : bijouterie, ecurie, pistes, stand, guichet de paris ; charge a la premiere utilisation
  paysUi() {
    this.paysPromesse = this.paysPromesse || import("./pays-ui.js").then((x) => { x.brancher(this); return x; }).catch((e) => { console.error("pays", e); this.paysPromesse = null; throw e; });
    return this.paysPromesse;
  }

  // ---------------------------------------------------------------- ce qu'on fait aux comptoirs de la ville
  agir(i) {
    const m = this.m;
    const ep = (nom, ...a) => m.charger("epreuves").then((e) => e[nom](m, ...a));
    switch (i.action) {
      case "retourVilla": return this.retourVilla();
      case "aeroport": case "aerogare": case "hangar": case "tour": case "fret": case "casse": return this.aero().then((x) => x.ouvrir(i.action, i.arg || {}));
      case "role": return this.paysUi().then((x) => x.ouvrirRole(i.arg?.role));
      case "maritime": case "peage": case "train": return this.voy().then((x) => x.ouvrir(i.action));
      case "animalerie": return ouvrirAnimalerie(m);
      case "plongee": return m.charger("plongee").then((x) => x.ouvrirBoutique(m));
      case "garage": return import("./garage.js").then((x) => x.ouvrirGarage(m));
      case "kiosque": return this.kiosque(i.arg.i);
      case "electro": return import("./boutiques.js").then((x) => x.ouvrirElectro(m));
      case "taxi": return this.taxi();
      // la reception d'un hotel (reserver) ou un service de la chambre (dormir, se laver, manger)
      case "hotel":
        if (i.arg?.service) return m.reseau.envoyer({ t: "vie", action: "hotel-service", service: i.arg.service });
        return import("./immobilier.js").then((x) => x.ouvrirImmobilier(m, "hotels"));
      case "casino": return import("./casino.js").then((x) => x.ouvrirCasino(m, i.arg.jeu));
      case "bar": return this.bar(i.arg?.bar || "alaba");
      case "service": return this.service(i.arg.service);
      case "quartier": return import("./quartiers.js").then((x) => x.lancer(this, i.arg));
      case "transat": return this.transat(i.arg);
      case "blagues": return this.blagues();
      case "arcade": return this.salleDeJeux("arcade");
      case "rubik": return this.salleDeJeux("rubik");
      case "jeuxPlus": return this.salleDeJeux("jeux");
      case "salon": m.reseau.envoyer({ t: "vie", action: "service", service: "jeton" }); return m.charger("salons").then((x) => x.ouvrirSalon(m, i.arg.id));
      case "danser": return m.ui.menuDanses();
      case "radio": return m.charger("radio").then((r) => r.ouvrirRadio(m));
      case "asseoir":
        m.sInstaller({ x: i.arg.x + V.OX, z: i.arg.z + V.OZ, rot: i.arg.rot, y: 0.12, code: 2, message: i.arg.message || "Assis à une table de l’Espace Cascade : commandez à manger et à boire, c’est meilleur assis (+bien-être)." });
        if (i.arg.resto) m.charger("restaurant").then((r) => r.assis(m, i.arg.resto));          // un restaurant : la carte, l'assiette, les bouchees
        return;
      case "resto": return m.charger("restaurant").then((r) => r.ouvrirCarte(m, i.arg.id));
      case "garba": return this.comptoir("garba", `🍛 ${V.lieu("garba").nom}`);
      case "marche": return this.comptoir("marche", `🧺 Marché de ${NV()} (−15 %)`);
      case "courses": return this.comptoir("supermarche", `🛒 ${V.lieu("supermarche").nom} (+10 %)`);
      case "concession": return this.concession();
      case "marina": return this.marina();
      case "navette": return this.navette(i.arg?.depart || "marina");
      case "banque": return this.banque();
      case "commissariat": return this.action.commissariat();
      case "braquer": return this.action.braquer(i.arg?.cible);
      case "prisonActivite": return this.action.prisonActivite(i.arg?.type);
      case "soigner": return this.soigner();
      case "basketVille": return this.m.sports.basketVilleConcours();
      case "natation": return ep("ouvrirNatation");
      case "velo": return ep("ouvrirVelo");
      case "maths": return ep("ouvrirConcours");
      case "biblio": return ep("ouvrirBiblio");
      case "caissier": return ep("ouvrirCaisse");
      case "clans": return ep("ouvrirClans");
      default:
    }
  }

  // ---- la galerie marchande : les enseignes des kiosques et l'ouverture d'une boutique
  majGalerie() {
    const sig = this.ville?.kiosques;
    if (!sig || !this.galerie) return;
    const COULEURS = { animalerie: "#BE185D", telephones: "#1D4ED8", electro: "#0F766E", supermarche: "#B91C1C", bar: "#7E22CE", restaurant: "#C2410C", robotique: "#334155", studio: "#4338CA" };
    const pris = new Map(this.galerie.kiosques.map((k) => [k.i, k]));
    sig.forEach((s, i) => {
      const k = pris.get(i);
      if (k) s.dessiner(k.nom, `${F.ENTREPRISES[k.type].emoji} ${F.ENTREPRISES[k.type].nom} · ${k.proprio}`, COULEURS[k.type] || "#334155");
      else s.dessiner("À LOUER", "Lance ton entreprise · appli Business", "#475569");
    });
  }

  kiosque(i) {
    const k = this.galerie?.kiosques.find((x) => x.i === i);
    if (!k) {
      this.m.ui.toast(`🛍️ Kiosque ${i + 1} à louer`, "Lancez votre entreprise (téléphone : appli Business) : votre boutique ici !", 4000);
      return;
    }
    this.m.reseau.envoyer({ t: "vie", action: "boutique-voir", bid: k.bid });
  }

  // une voiture abimee : la peinture fonce, la caisse se tasse un peu
  teinterVehicule(groupe, degats) {
    const k = 1 - [0, 0.15, 0.32, 0.5][Ch.palierDegats(degats)];                // paliers 25 / 50 / 75 : la carrosserie s'assombrit
    groupe.traverse((o) => {
      if (!o.isMesh || !o.material?.color) return;
      o.userData.couleurBase = o.userData.couleurBase || o.material.color.clone();
      if (o.material.name === "verre" || o.material.transparent) return;
      o.material.color.copy(o.userData.couleurBase).multiplyScalar(k);
    });
    groupe.scale.set(1 + 0.02 * Math.min(1, degats / 100), 1 - 0.05 * Math.min(1, degats / 100), 1 - 0.04 * Math.min(1, degats / 100));
  }

  // ---------------------------------------------------------------- les vues au volant
  // 0 poursuite · 1 proche (bas, sensation de vitesse) · 2 lointaine (haute, cinema) · 3 capot · 4 habitacle (on est assis dedans :
  // tableau de bord, compteurs, volant qui tourne ; la tete suit les virages et les G). Le passage d'une vue a l'autre est un fondu
  // de camera (pas un saut). B (ou le bouton 👀) : regarder derriere.
  appliquerVue() {
    const m = this.m;
    const c = m.controles;
    const vo = this.volant;
    if (!vo) return;
    const v = this.vueVoiture;
    c.vueLibre = v >= 3;
    // en vue habitacle on cache SON personnage (on est dans sa tete), pas la voiture
    m.joueur.groupe.visible = true;
    for (const o of m.joueur.groupe.children) if (o !== vo.groupe && o !== m.joueur.tag) o.visible = v !== 4;
    c.tangage = [0.24, 0.13, 0.4, 0.24, 0.24][v];
    const cam = m.camera;
    const fov = v === 4 ? 72 : v === 3 ? 68 : this.fovBase || cam.fov;
    this.fovBase = this.fovBase || cam.fov;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.majBoutonVue?.();
  }

  changerVue() {
    const cam = this.m.camera;
    this.transVue = { t: 0, pos: cam.position.clone(), quat: cam.quaternion.clone() };
    this.vueVoiture = (this.vueVoiture + 1) % VUES_VOLANT.length;
    try { localStorage.setItem("villa-vue-voiture-2", String(this.vueVoiture)); } catch { /* stockage bloque */ }
    this.appliquerVue();
    this.m.ui.toast(`🎥 Vue : ${VUES_VOLANT[this.vueVoiture]}`, "C : changer de vue · B : regarder derrière", 1200);
  }

  // le fondu entre deux vues (appele en dernier, quand la camera de la nouvelle vue est placee)
  fonduVue(dt) {
    const tv = this.transVue;
    if (!tv) return;
    tv.t += dt / 0.45;
    if (tv.t >= 1) { this.transVue = null; return; }
    const e = tv.t * tv.t * (3 - 2 * tv.t);
    const cam = this.m.camera;
    cam.position.lerpVectors(tv.pos, cam.position, e);
    cam.quaternion.slerpQuaternions(tv.quat, cam.quaternion.clone(), e);
  }

  // cameras du capot et de l'habitacle : on place la camera nous-memes, au cap de la voiture
  placerCameraVoiture(dt) {
    const m = this.m;
    const vo = this.volant;
    const ph = vo.ph;
    const cam = m.camera;
    const v = this.vueVoiture;
    const fx = Math.sin(ph.rot); const fz = Math.cos(ph.rot);
    const lx = Math.cos(ph.rot); const lz = -Math.sin(ph.rot);
    const d = MODELES[vo.type];
    const L = d.longueur || 4.2;
    const deux = d.deuxRoues;
    const ck = vo.groupe.userData.cockpit;
    const echelleY = vo.groupe.scale?.y || 1;
    let avance; let cote; let haut;
    if (v === 4 && ck) { avance = ck.z; cote = ck.x; haut = ck.y * echelleY; }
    else if (v === 4) { avance = deux ? 0.1 : d.bateau ? d.barre * 0 : 0.15; cote = 0; haut = d.bateau ? 1.65 : d.air ? 2.2 : deux ? 1.35 : 1.2; }
    else { avance = L * 0.5 + 0.2; cote = 0; haut = deux ? 1.1 : 0.78; }
    // la tete du conducteur : elle se penche avec les G (virage, freinage) et regarde un peu dans le virage
    const tete = this.tete = this.tete || { x: 0, y: 0, lacet: 0 };
    const lat = v === 4 && !d.air && !d.bateau ? Math.max(-0.08, Math.min(0.08, -(ph.w || 0) * (ph.u || 0) * 0.004)) : 0;
    const lon = v === 4 && !d.air && !d.bateau ? Math.max(-0.05, Math.min(0.05, -(ph.ax || 0) * 0.004)) : 0;
    const lacet = v === 4 ? -(ph.delta || 0) * 0.55 : 0;
    const k = Math.min(1, dt * 6);
    tete.x += (lat - tete.x) * k; tete.y += (lon - tete.y) * k; tete.lacet += (lacet - tete.lacet) * Math.min(1, dt * 4);
    const x = ph.x + fx * (avance + tete.y) + lx * (cote + tete.x);
    const z = ph.z + fz * (avance + tete.y) + lz * (cote + tete.x);
    const y = ph.y + haut;
    cam.position.set(x, y, z);
    const derriere = this.regardArriere ? -1 : 1;
    const cap = ph.rot + tete.lacet * derriere;
    const vx = Math.sin(cap) * derriere; const vz = Math.cos(cap) * derriere;
    cam.lookAt(x + vx * 14, y - (v === 4 ? 0.9 : 0.55) - (vo.groupe.rotation.x || 0) * 3, z + vz * 14);
    cam.rotateZ(-(m.joueur.groupe.rotation.z || 0) * (v === 4 ? 0.9 : 0.6));
  }

  // passager : avant la camera, on se pose sur la voiture du conducteur telle qu'elle est dessinee a CETTE image
  collerPassager() {
    const p = this.enPassager;
    const g = p && this.m.place ? this.m.joueurs.get(p.de)?.groupe : null;
    if (!g) return;
    const c = this.m.controles;
    c.pos.x = g.position.x; c.pos.z = g.position.z; c.rot = g.rotation.y; c.y = g.position.y;
  }

  // le passager descend (a sa demande, ou parce que le conducteur s'arrete) : on le pose a cote de la voiture
  finPassager(raison) {
    const m = this.m;
    const c = m.controles;
    const p = this.enPassager;
    this.enPassager = null;
    c.bloque = false;
    c.pilotage = false;
    c.y = 0;
    c.vueLibre = false;
    if (p?.camera) { c.tangage = p.camera.tangage; c.distance = p.camera.distance; }
    m.joueur.groupe.visible = true;
    m.reseau.envoyer({ t: "vie", action: "passager-descendre" });
    if (m.place) { m.sortie = { x: c.pos.x + 1.8, z: c.pos.z + 0.4 }; m.quitterPlace(); }
    if (raison) m.ui.toast("🚗 Vous êtes descendu·e", raison);
  }

  // le conducteur choisit qui monter : les joueurs a moins de 10 m
  ouvrirPassagers() {
    const m = this.m;
    const corps = h("div", { class: "comptoir" });
    const dessiner = () => {
      const c = m.controles.pos;
      const proches = [...m.joueurs.values()].map((j) => ({ j, d: Math.hypot(j.cible.x - c.x, j.cible.z - c.z) })).filter((x) => x.d < 10).sort((a, b) => a.d - b.d);
      corps.replaceChildren(
        h("p", { class: "note", texte: "Invitez quelqu’un qui est tout près (10 m) : s’il accepte, il voyage assis dans votre voiture, jusqu’à ce que vous descendiez. 3 passagers au plus." }),
        h("h4", { texte: `🧍 À bord (${(this.passagers || []).length})` }),
        (this.passagers || []).length ? h("ul", { class: "articles" }, ...this.passagers.map((p) => h("li", {}, h("span", { texte: p.nom }), h("button", { class: "b", type: "button", texte: "🚪 Faire descendre", onclick: () => m.reseau.envoyer({ t: "vie", action: "passager-ejecter", a: p.id }) })))) : h("p", { class: "note", texte: "Personne pour l’instant." }),
        h("p", { class: "note", texte: this.autoVerrou ? "🔒 Vos portières sont condamnées : personne ne peut monter sans invitation." : "🔓 Vos portières sont ouvertes : quelqu’un tout près peut monter (touche E). L pour les condamner." }),
        h("h4", { texte: "À proximité" }),
        proches.length ? h("ul", { class: "articles" }, ...proches.map(({ j, d }) => h("li", {}, h("span", { texte: j.nom }), h("small", { texte: `${Math.round(d)} m` }),
          h("button", { class: "b b-plein", type: "button", texte: "Inviter", onclick: () => { m.reseau.envoyer({ t: "vie", action: "passager-inviter", a: j.id }); m.ui.fermerPanneau(); } }))))
          : h("p", { class: "note", texte: "Personne autour de vous : approchez la voiture d’un joueur." }));
    };
    dessiner();
    this.panneauPassagers = dessiner;
    m.ui.ouvrirPanneau("🧍 Prendre un passager", corps, { onFermer: () => { this.panneauPassagers = null; } });
  }

  // une fiche du catalogue : la photo de l'article, son nom, son prix et ses boutons
  fiche({ id, nom, prix, sous = "", verrou = false, boutons = [] }) {
    return h("div", { class: `fiche-produit${verrou ? " verrou" : ""}` },
      photo(h("img", { class: "photo-produit", src: imageProduit(id), alt: nom, loading: "lazy", width: 120, height: 150 }), id),
      h("b", { class: "nom-produit", texte: nom }),
      sous ? h("small", { texte: sous }) : "",
      h("span", { class: "prix-produit", texte: f(prix) }),
      h("div", { class: "rangee" }, ...boutons));
  }

  // les effets d'un article, en clair (« faim +20 · énergie +4 »)
  effets(a) {
    return [a.faim ? `faim +${a.faim}` : "", a.energie ? `énergie +${a.energie}` : "", a.loisirs ? `plaisir +${a.loisirs}` : "", a.hygiene ? `hygiène +${a.hygiene}` : "", a.social ? `social +${a.social}` : "", a.alcool ? `alcool · ivresse +${a.alcool}` : ""].filter(Boolean).join(" · ");
  }

  // Le marche, le garba et le supermarche. Au supermarche : le catalogue par rayons (boulangerie, fruits, epicerie, frais,
  // boissons, snacks, hygiene, cave), avec la photo et le nom de chaque article, comme dans un vrai magasin.
  comptoir(ou, titre) {
    const m = this.m;
    const facteur = ou === "marche" ? 0.85 : ou === "supermarche" ? 1.1 : 1;
    const corps = h("div", { class: "comptoir catalogue" });
    let rayon = null;
    const chariot = (this.chariot = this.chariot || {});
    const dessiner = () => {
      const majeur = this.vie?.majeur;
      const ligne = (k) => {
        const a = Vie.NOURRITURE[k];
        const verrou = a.alcool && !majeur;
        const prix = Math.round(a.prix * facteur * Vie.ECHELLE.prix);
        const boutons = a.faim && !a.alcool
          ? [h("button", { class: "b b-plein", type: "button", texte: "Manger", onclick: () => m.reseau.envoyer({ t: "vie", action: "acheter", article: k }) }),
            h("button", { class: "b", type: "button", texte: "Garder", onclick: () => m.reseau.envoyer({ t: "vie", action: "acheter", article: k, garder: true }) })]
          : [h("button", { class: "b b-plein", type: "button", texte: a.alcool ? "Acheter" : "Acheter", disabled: verrou ? true : undefined, onclick: () => m.reseau.envoyer({ t: "vie", action: "acheter", article: k, garder: true }) })];
        if (ou === "supermarche") boutons.push(h("button", { class: "b", type: "button", texte: `🛒${chariot[k] ? ` ×${chariot[k]}` : "+"}`, title: "Ajouter au chariot", disabled: verrou ? true : undefined, onclick: () => { if (Object.values(chariot).reduce((x, n) => x + n, 0) >= CHARIOT_MAX) return m.ui.toast("Chariot plein", `${CHARIOT_MAX} articles au plus.`); chariot[k] = Math.min(20, (chariot[k] || 0) + 1); dessiner(); } }));
        return this.fiche({ id: k, nom: a.nom + (a.alcool ? " (18+)" : ""), prix, sous: this.effets(a), verrou, boutons });
      };
      const nbChariot = Object.values(chariot).reduce((x, n) => x + n, 0);
      const vueChariot = () => {
        const total = Object.entries(chariot).reduce((t, [k, n]) => t + Vie.prixNourriture(k, 1.1) * n, 0);
        const maison = Boolean(this.vie?.parcelle);
        return [
          h("h3", { texte: "🛒 Mon chariot" }),
          nbChariot ? h("ul", { class: "articles" }, ...Object.entries(chariot).map(([k, n]) => h("li", {},
            h("img", { class: "mini-animal", src: imageProduit(k), alt: "" }),
            h("span", { texte: Vie.NOURRITURE[k].nom }),
            h("b", { texte: f(Vie.prixNourriture(k, 1.1) * n) }),
            h("div", { class: "rangee" },
              h("button", { class: "b", type: "button", texte: "−", onclick: () => { if (--chariot[k] <= 0) delete chariot[k]; dessiner(); } }),
              h("span", { texte: `×${n}` }),
              h("button", { class: "b", type: "button", texte: "+", onclick: () => { chariot[k] = Math.min(20, n + 1); dessiner(); } })))))
            : h("p", { class: "note", texte: "Le chariot est vide : ajoutez des articles avec le bouton 🛒 dans les rayons." }),
          h("h4", { texte: "Où vont les courses ?" }),
          h("div", { class: "livraisons" }, ...Object.entries(LIVRAISONS).map(([id, L]) => {
            const dispo = id === "voiture" || maison;
            return h("label", { class: `livraison${dispo ? "" : " verrou"}` },
              h("input", { type: "radio", name: "livraison", value: id, checked: (this.modeLivraison || "voiture") === id, disabled: dispo ? undefined : true, onchange: () => { this.modeLivraison = id; dessiner(); } }),
              h("b", { texte: `${L.emoji} ${L.nom}${L.frais ? ` (+${f(L.frais)})` : ""}` }), h("small", { texte: dispo ? L.texte : "Il faut une maison (parcelle)." }));
          })),
          h("p", { class: "rangee" },
            h("button", { class: "b b-plein", type: "button", texte: `Payer ${f(total + LIVRAISONS[this.modeLivraison || "voiture"].frais)}`, disabled: !nbChariot ? true : undefined, onclick: () => m.reseau.envoyer({ t: "vie", action: "chariot-payer", items: chariot, mode: this.modeLivraison || "voiture" }) }),
            h("button", { class: "b", type: "button", texte: "Vider", onclick: () => { for (const k of Object.keys(chariot)) delete chariot[k]; dessiner(); } })),
        ];
      };
      let blocs;
      if (ou === "supermarche" && rayon === "chariot") blocs = [h("div", { class: "rayons" }, h("button", { class: "b puce-rayon", type: "button", texte: "‹ Retour aux rayons", onclick: () => { rayon = Vie.RAYONS[0].id; dessiner(); } })), ...vueChariot()];
      else if (ou === "supermarche") {
        rayon = rayon || Vie.RAYONS[0].id;
        const R = Vie.RAYONS.find((x) => x.id === rayon) || Vie.RAYONS[0];
        blocs = [
          h("div", { class: "rayons" }, ...Vie.RAYONS.map((x) => h("button", { class: `puce-rayon${x.id === R.id ? " actif" : ""}`, type: "button", texte: `${x.emoji} ${x.nom}`, onclick: () => { rayon = x.id; dessiner(); } })),
            h("button", { class: "b b-plein puce-rayon", type: "button", texte: `🛒 Mon chariot (${nbChariot})`, onclick: () => { rayon = "chariot"; dessiner(); } })),
          h("h3", { texte: `${R.emoji} Rayon ${R.nom}` }),
          R.majeur && !majeur ? h("div", { class: "age" }, h("p", { texte: "La cave est réservée aux personnes de 18 ans et plus." }),
            h("button", { class: "b", type: "button", texte: "J’ai 18 ans ou plus", onclick: () => { m.reseau.envoyer({ t: "vie", action: "majeur", oui: true }); setTimeout(dessiner, 500); } })) : "",
          h("div", { class: "grille-produits" }, ...R.articles.map(ligne)),
          R.majeur ? h("p", { class: "note alerte", texte: "L’abus d’alcool est dangereux pour la santé. À consommer avec modération." }) : "",
        ];
      } else {
        const articles = Object.keys(Vie.NOURRITURE).filter((k) => Vie.NOURRITURE[k].ou.includes(ou) && Vie.venduDans(Vie.NOURRITURE[k], this.villeId));
        blocs = [h("div", { class: "grille-produits" }, ...articles.map(ligne))];
      }
      corps.replaceChildren(h("p", { class: "note", texte: `Votre argent : ${f(this.vie?.argent || 0)}. « Manger » tout de suite, ou « Garder » dans votre sac.` }), ...blocs);
    };
    dessiner();
    this.redessiner = dessiner;
    m.ui.ouvrirPanneau(titre, corps, { large: true, onFermer: () => { this.redessiner = null; } });
  }

  bar(id = "alaba") {
    const m = this.m;
    const B = Vie.BARS[id] || Vie.BARS.alaba;
    const corps = h("div", { class: "comptoir catalogue" });
    let section = "tout";
    const dessiner = () => {
      const majeur = this.vie?.majeur;
      const ligne = (k) => {
        const b = Vie.BOISSONS[k];
        const verrou = b.alcool && !majeur;
        return this.fiche({ id: k, nom: b.nom + (b.alcool ? " (18+)" : ""), prix: Vie.prixBoisson(k, id), sous: this.effets(b) || "sans alcool", verrou,
          boutons: [h("button", { class: "b b-plein", type: "button", texte: "Commander", disabled: verrou ? true : undefined, onclick: () => m.reseau.envoyer({ t: "vie", action: "boire", boisson: k, bar: id }) })] });
      };
      const sections = Vie.SECTIONS_BOISSONS.map(([cat, nom]) => [cat, nom, B.boissons.filter((k) => Vie.BOISSONS[k].cat === cat)]).filter(([, , l]) => l.length);
      const plats = Object.entries(Vie.NOURRITURE).filter(([, a]) => a.ou.includes(id) && Vie.venduDans(a, this.villeId)).map(([k]) => k);
      const facteurPlat = id === "plage" ? 1.15 : 1;
      const platFiche = (k) => { const a = Vie.NOURRITURE[k]; return this.fiche({ id: k, nom: a.nom, prix: Vie.prixNourriture(k, facteurPlat), sous: this.effets(a), boutons: [h("button", { class: "b b-plein", type: "button", texte: "Commander", onclick: () => m.reseau.envoyer({ t: "vie", action: "acheter", article: k }) })] }); };
      const visibles = section === "tout" ? sections : sections.filter(([cat]) => cat === section);
      corps.replaceChildren(
        h("p", { class: "note", texte: `Votre argent : ${f(this.vie?.argent || 0)}. ${B.nom} : les prix changent d’un bar à l’autre (comme dans la vraie vie).` }),
        h("div", { class: "rayons" },
          h("button", { class: `puce-rayon${section === "tout" ? " actif" : ""}`, type: "button", texte: "Toute la carte", onclick: () => { section = "tout"; dessiner(); } }),
          ...sections.map(([cat, nom]) => h("button", { class: `puce-rayon${section === cat ? " actif" : ""}`, type: "button", texte: nom, onclick: () => { section = cat; dessiner(); } })),
          plats.length ? h("button", { class: `puce-rayon${section === "plats" ? " actif" : ""}`, type: "button", texte: "🍽️ À manger", onclick: () => { section = "plats"; dessiner(); } }) : ""),
        ...(section === "plats" ? [] : visibles.flatMap(([cat, nom, liste]) => [h("h3", { texte: nom }), h("div", { class: "grille-produits" }, ...liste.map(ligne))])),
        plats.length && (section === "tout" || section === "plats") ? h("h3", { texte: "🍽️ À manger" }) : "",
        plats.length && (section === "tout" || section === "plats") ? h("div", { class: "grille-produits" }, ...plats.map(platFiche)) : "",
        majeur ? h("p", { class: "note alerte", texte: "L’abus d’alcool est dangereux pour la santé. À consommer avec modération. (Dans le jeu aussi : trop boire, c’est le trou noir… et le réveil au CHU.)" })
          : h("div", { class: "age" },
            h("p", { texte: "Les boissons alcoolisées sont réservées aux personnes de 18 ans et plus." }),
            h("button", { class: "b", type: "button", texte: "J’ai 18 ans ou plus", onclick: () => { m.reseau.envoyer({ t: "vie", action: "majeur", oui: true }); setTimeout(dessiner, 500); } })));
    };
    dessiner();
    this.redessiner = dessiner;
    m.ui.ouvrirPanneau(`🍹 ${B.nom}`, corps, { large: true, onFermer: () => { this.redessiner = null; } });
  }

  // ---------------------------------------------------------------- les services des lieux (sport, spectacle, plage, jeux...)
  service(id) {
    const m = this.m;
    const sv = Vie.SERVICES[id] || this.profil.servicesPropres?.[id];
    if (!sv) return;
    m.reseau.envoyer({ t: "vie", action: "service", service: id });
    if (id === "bateau") this.fondu(() => m.ui.toast("⛴️ Le bateau-bus glisse sur la lagune…", "Les tours du Plateau défilent, le vent est doux. Quelle vue !", 4000));
    else if (id === "baignade") m.ui.toast("🏊 Entrez dans l’eau : la lagune est surveillée.", "Allez vers l’ouest depuis le sable, jusqu’aux bouées.", 4000);
    else if (id === "karaoke") { m.joueur.geste("applaudit", m.t, 2); m.reseau.envoyer({ t: "geste", geste: "applaudit" }); }
    else if (id === "volley" || id === "foot" || id === "sport") { m.joueur.geste("saut", m.t, 1); m.reseau.envoyer({ t: "geste", geste: "saut" }); }
  }

  transat(arg) {
    const m = this.m;
    m.reseau.envoyer({ t: "vie", action: "service", service: "transat" });
    m.sInstaller({ x: arg.x + V.OX, z: arg.z + V.OZ, rot: arg.rot, y: 0.36, code: 17, message: "Allongé au soleil, face à la lagune. Détendez-vous !" });
  }

  // des blagues propres, pour rire ensemble ; on peut les raconter aux gens autour (la discussion « ici »)
  blagues() {
    const m = this.m;
    const JOKES = [
      "Pourquoi les ordinateurs ont-ils froid ? Parce qu’ils ont trop de fenêtres ouvertes !",
      "Que dit un câble à un autre câble ? « Reste connecté, on fait un super réseau ! »",
      "Quel est le comble pour un électricien ? De ne pas être au courant.",
      "Pourquoi le développeur est-il toujours calme ? Il gère les exceptions.",
      "Un garba sans attiéké, c’est comme un téléphone sans réseau : ça n’a pas de sens !",
      "Pourquoi le Wi-Fi est-il toujours heureux ? Parce qu’il a beaucoup d’amis connectés.",
      "Que dit le zéro au huit ? « Belle ceinture ! »",
      "Pourquoi les poissons détestent l’ordinateur ? À cause du Net !",
      "Quel est le sport préféré des informaticiens ? Le Ctrl + Z : on revient toujours en arrière.",
      "Mon frère est tellement lent qu’il charge encore le tutoriel de la vie !",
      "Pourquoi l’étudiant dort-il avec son cours sous l’oreiller ? Pour que ça rentre pendant la nuit !",
      "Un bug, c’est une fonctionnalité qu’on n’a pas encore expliquée.",
    ];
    const corps = h("div", { class: "blagues" });
    let k = Math.floor(Math.random() * JOKES.length);
    const dessiner = () => {
      corps.replaceChildren(
        h("p", { class: "blague", texte: `😂 ${JOKES[k]}` }),
        h("div", { class: "rangee" },
          h("button", { class: "b", type: "button", texte: "Une autre !", onclick: () => { k = (k + 1 + Math.floor(Math.random() * (JOKES.length - 1))) % JOKES.length; dessiner(); } }),
          h("button", { class: "b b-plein", type: "button", texte: "📣 La raconter aux gens autour", onclick: () => {
            const texte = JOKES[k];
            m.reseau.envoyer({ t: "dit", texte: `😂 ${texte}`, portee: "ici" });
            m.joueur.dire(texte, m.t);
            m.joueur.geste("rire", m.t, 2);
            m.reseau.envoyer({ t: "geste", geste: "rire" });
            m.reseau.envoyer({ t: "vie", action: "service", service: "blagues" });
            m.ui.fermerPanneau();
          } })),
        h("p", { class: "note", texte: "Rire ensemble, ça fait du bien (loisirs et social). Racontez-la aux gens autour de vous, ils la liront dans la discussion « ici »." }));
    };
    dessiner();
    m.ui.ouvrirPanneau("😂 Le coin des rigolos", corps);
  }

  // la salle de jeux : un jeton (300 F) puis le jeu s'ouvre (les jeux a plusieurs sont ceux de l'espace jeux)
  salleDeJeux(quoi) {
    const m = this.m;
    m.reseau.envoyer({ t: "vie", action: "service", service: "jeton" });
    if (quoi === "arcade") m.charger("arcade").then((a) => a.ouvrirArcade(m));
    else if (quoi === "rubik") m.charger("rubik").then((r) => r.ouvrirRubik(m));
    else m.charger("jeux").then((j) => j.ouvrirEspaceJeux(m));
  }

  // les vehicules d'un rayon de la vitrine (ceux d'une autre ville n'y sont que si on les a deja), du moins cher au plus cher
  vehiculesVitrine(cat) {
    const v = this.vie || { vehicules: [] };
    return Object.entries(Vie.VEHICULES).filter(([k, d]) => !d.cache && d.prix > 0 && d.cat === cat && (v.vehicules.includes(k) || Vie.venduEn(d, this.villeId))).sort((a, b) => a[1].prix - b[1].prix);
  }

  ongletVitrineActif(cats, voulu) {
    const onglets = cats.filter((c) => this.vehiculesVitrine(c).length);
    return onglets.includes(voulu) ? voulu : onglets[0];
  }

  // « Acheter » (ou « Conduire » si on l'a) d'un vehicule de la vitrine
  boutonVehicule(k, d) {
    const v = this.vie || { argent: 0, niveau: 1, vehicules: [] };
    const m = this.m;
    if (v.vehicules.includes(k)) return h("button", { class: "b", type: "button", texte: d.sorte === "air" ? "Piloter" : "Conduire", onclick: () => { m.ui.fermerPanneau(); this.conduire(k); } });
    if (v.niveau >= d.niveau && v.argent < d.prix && !v.admin) return h("button", { class: "b b-or", type: "button", texte: "📱 Payer par mobile", title: "Payer ce qui manque avec Wave, Orange, MTN ou une carte", onclick: () => import("./achats.js").then((x) => x.payerArticle(m, { nom: d.nom, prix: d.prix, action: { action: "vehicule", vehicule: k } })) });
    return h("button", { class: "b b-plein", type: "button", texte: `Acheter · ${Lux.francsCourt(d.prix)}`, disabled: v.niveau < d.niveau || v.argent < d.prix ? true : undefined, onclick: () => m.ui.confirmerDebit({ objet: d.nom, prix: d.prix, solde: v.argent, admin: v.admin, onOk: () => m.reseau.envoyer({ t: "vie", action: "vehicule", vehicule: k }) }) });
  }

  // L'apercu 3D d'une vitrine AVEC defilement : fleches, touches gauche/droite, doigt, manette passent d'un vehicule au suivant
  // du rayon (onglet) ouvert ; le bouton d'achat est celui du vehicule montre. Renvoie { el, maj(), demarrer(), fermer() } :
  // maj() est a appeler a chaque dessin de la vitrine, demarrer() une fois le panneau ouvert.
  apercuDefilant(cats, voulu = null) {
    const hote = h("div", { class: "apercu-vehicule" });
    const actions = h("div", { class: "rangee garage-actions" });
    const barre = barreDefilement({ precedent: () => aller(-1), suivant: () => aller(1) });
    const el = h("div", { class: "vitrine-apercu" }, hote, barre.el, actions);
    let apercu = null; let commandes = null; let vu = null;
    const cles = () => this.vehiculesVitrine(this.ongletVitrineActif(cats, this.ongletVitrine || voulu)).map(([k]) => k);
    const aller = (pas) => {
      const l = cles();
      if (l.length < 2) return;
      this.choisiVitrine = l[indexVoisin(l.indexOf(this.choisiVitrine), l.length, pas)];
      this.redessiner?.();
    };
    this.apercuVitrine = (k) => { this.choisiVitrine = k; this.redessiner?.(); };      // (toucher le nom d'un vehicule de la liste)
    const maj = () => {
      const l = cles();
      if (!l.includes(this.choisiVitrine)) this.choisiVitrine = l[0] || null;      // changement de rayon : on montre le premier
      const k = this.choisiVitrine;
      const d = k && Vie.VEHICULES[k];
      if (apercu && k && vu !== k) { vu = k; apercu.montrer(k, d.sorte); }
      barre.maj({ n: l.length, i: l.indexOf(k), texte: d ? `${d.emoji} ${d.nom}` : "", etat: d ? `${Lux.francsCourt(d.prix)} · niveau ${d.niveau}+ · ${l.indexOf(k) + 1}/${l.length}` : "" });
      actions.replaceChildren(...(d ? [this.boutonVehicule(k, d)] : []));
    };
    return {
      el, maj,
      demarrer: () => {
        apercu = apercuVehicule(hote);                         // apres l'ouverture : la largeur du panneau est connue
        commandes = brancherDefilement(hote, { precedent: () => aller(-1), suivant: () => aller(1) });
        vu = null;
        maj();
      },
      fermer: () => { commandes?.fermer(); apercu?.fermer(); apercu = null; commandes = null; this.apercuVitrine = null; this.choisiVitrine = null; },
    };
  }

  // Une vitrine du grand catalogue (lib/jeux/vehicules-luxe.js) : des onglets par rayon, chaque vehicule avec son badge de
  // rarete, son prix, son niveau, et sa fiche technique depliable (moteur, puissance, vitesse, 0-100, production, histoire).
  vitrine(cats, ongletVoulu) {
    const v = this.vie || { argent: 0, niveau: 1, vehicules: [] };
    const m = this.m;
    const L = Vie.VEHICULES;
    // (les vehicules typiques d'une ville, « seulementEn », ne sont en vitrine que dans leur ville, sauf si on les a deja)
    const liste = (cat) => this.vehiculesVitrine(cat);
    const onglets = cats.filter((c) => liste(c).length);
    const onglet = this.ongletVitrineActif(cats, ongletVoulu);
    const fiche = (d) => {
      const F = d.fiche;
      if (!F) return "";
      const lignes = [
        ["Marque", F.marque], ["Année", F.annee], ["Origine", F.origine], ["Moteur", F.moteur],
        ["Puissance", F.ch ? `${F.ch.toLocaleString("fr-FR")} ch` : null], ["Vitesse max", F.vmax ? `${F.vmax.toLocaleString("fr-FR")} km/h` : null],
        ["0 à 100 km/h", F.zero ? `${String(F.zero).replace(".", ",")} s` : null], ["Poids", F.poids ? `${F.poids.toLocaleString("fr-FR")} kg` : null],
        ["Longueur", F.longueur], ["Autonomie", F.autonomie], ["Places", F.places], ["Production", F.exemplaires],
      ].filter(([, x]) => x !== null && x !== undefined && x !== "");
      return h("details", { class: "fiche-vehicule" }, h("summary", { texte: "Fiche technique" }),
        h("dl", {}, ...lignes.flatMap(([k, x]) => [h("dt", { texte: k }), h("dd", { texte: String(x) })])),
        h("p", { texte: F.texte }));
    };
    const ligne = ([k, d]) => {
      const a = v.vehicules.includes(k);
      const bloque = !a && v.niveau < d.niveau;        // (une voiture qu'on a deja, volee ou gagnee, n'est pas « verrouillee par le niveau »)
      const xpManque = bloque ? Math.max(0, Vie.xpPourNiveau(d.niveau) - (v.xp || 0)) : 0;
      const R = Lux.RARETES[d.rarete];
      return h("li", { class: `${k === this.choisiVitrine ? "choisie " : ""}${bloque ? "verrou " : ""}${d.rarete && d.rarete !== "serie" ? `rarete-${d.rarete}` : ""}` },
        h("span", { texte: `${d.emoji} ${d.nom}`, ...(this.apercuVitrine ? { title: "Voir en 3D", style: { cursor: "pointer" }, onclick: () => this.apercuVitrine(k) } : {}) }),
        h("small", { texte: `${R && R.emoji ? `${R.emoji} ${R.nom} · ` : ""}${a ? "à vous" : bloque ? `niveau ${d.niveau} requis · il vous manque ${xpManque.toLocaleString("fr-FR")} XP` : `niveau ${d.niveau}+`}` }),
        h("b", { texte: Lux.francsCourt(d.prix), title: f(d.prix) }),
        this.boutonVehicule(k, d),
        fiche(d));
    };
    return [
      h("div", { class: "onglets-vitrine" }, ...onglets.map((c) => h("button", { class: `b${c === onglet ? " b-plein" : ""}`, type: "button", texte: `${Lux.CATEGORIES[c].emoji} ${Lux.CATEGORIES[c].nom}`, onclick: () => { this.ongletVitrine = c; this.redessiner?.(); } }))),
      h("ul", { class: "articles" }, ...liste(onglet).map(ligne)),
    ];
  }

  concession() {
    const m = this.m;
    const corps = h("div", { class: "comptoir" });
    const liste = h("div");
    const cats = Object.keys(Lux.CATEGORIES).filter((c) => Lux.CATEGORIES[c].boutique !== "marina");
    // on commence par la premiere voiture a vendre que l'on n'a pas encore (son rayon s'ouvre)
    const v0 = this.vie || { vehicules: [] };
    const premiere = Object.keys(Vie.VEHICULES).find((k) => Vie.enVente(Vie.VEHICULES[k]) && Vie.VEHICULES[k].sorte === "voiture" && !v0.vehicules.includes(k)) || "woro";
    this.choisiVitrine = premiere;
    this.ongletVitrine = Vie.VEHICULES[premiere]?.cat || this.ongletVitrine;
    const vit = this.apercuDefilant(cats, this.ongletVitrine);
    corps.append(vit.el, liste);
    import("./concessionnaire.js").then((x) => x.boutonOffres(m, corps)).catch(() => {});          // (L11 : les offres des joueurs)
    const dessiner = () => {
      const v = this.vie || { argent: 0, niveau: 1, vehicules: [] };
      liste.replaceChildren(
        h("p", { class: "note", texte: `Votre argent : ${f(v.argent)} · niveau ${v.niveau}. ${Object.values(Vie.VEHICULES).filter((d) => !d.cache && d.prix > 0 && d.sorte !== "bateau").length} véhicules, de la citadine à la pièce de musée. Flèches ◀ ▶ (ou touches gauche/droite, ou glissez le doigt) pour faire défiler les véhicules du rayon. Un véhicule acheté vous suit partout en ville : appelez-le depuis le téléphone (Garage). Les avions se sortent au hangar de l’aéroport.` }),
        ...this.vitrine(cats, this.ongletVitrine),
        h("p", { class: "note", texte: "💎 Les pièces rares, uniques et inestimables coûtent moins cher d’entretien (elles prennent de la valeur au garage). Toute la ville apprend quand quelqu’un en achète une. Pour essayer sans acheter : vélos de location à la gare routière (300 F le trajet)." }));
      vit.maj();
    };
    this.redessiner = dessiner;
    m.ui.ouvrirPanneau(`🚗 ${V.lieu("concession").nom}`, corps, { large: true, onFermer: () => { this.redessiner = null; vit.fermer(); } });
    dessiner();
    vit.demarrer();
  }

  // ---------------------------------------------------------------- la marina du port : bateaux et yachts, navettes
  marina() {
    const m = this.m;
    const corps = h("div", { class: "comptoir" });
    this.choisiVitrine = null;
    const vit = this.apercuDefilant(["bateau"], "bateau");
    const dessiner = () => {
      const v = this.vie || { argent: 0, niveau: 1, vehicules: [] };
      corps.replaceChildren(vit.el,
        h("p", { class: "note", texte: `Votre argent : ${f(v.argent)} · niveau ${v.niveau}. Un bateau acheté vous attend à la marina : « Conduire » le met à l’eau, ou appelez-le depuis le téléphone (Garage) quand vous êtes au port. Les voitures de luxe (limousine) sont à la concession.` }),
        ...this.vitrine(["bateau"], "bateau"),
        h("h3", { texte: "⛴️ Aller sur l’île Laté" }),
        h("p", { class: "note", texte: "Sans bateau : les navettes du port vous emmènent (payant). Départ au bout du quai est, au sud du chenal." }),
        h("button", { class: "b", type: "button", texte: "Voir les navettes", onclick: () => { m.ui.fermerPanneau(); this.navette("marina"); } }));
      vit.maj();
    };
    this.redessiner = dessiner;
    m.ui.ouvrirPanneau("⚓ Marina du Port", corps, { large: true, onFermer: () => { this.redessiner = null; vit.fermer(); } });
    dessiner();
    vit.demarrer();
  }

  // les navettes payantes : on choisit son bateau-taxi ; la traversee se fait pour de vrai, sur l'eau
  navette(depart) {
    const m = this.m;
    const E = V.EMBARQUEMENTS;
    const l = V.versLocal(m.controles.pos.x, m.controles.pos.z);
    const loin = Math.hypot(l.x - E[depart].x, l.z - E[depart].z) > 30;
    const vers = depart === "marina" ? "l’île Laté" : "la marina du port";
    const corps = h("div", { class: "comptoir" },
      h("p", { texte: `Départ : ${E[depart].nom} · destination : ${vers} (≈ ${Math.round(V.distanceTrajet())} m de mer).` }),
      loin ? h("p", { class: "alerte", texte: "Approchez-vous du quai d’embarquement." }) : "",
      h("ul", { class: "articles" }, ...Object.entries(V.TRANSPORTS).map(([k, T]) => h("li", {},
        h("span", { texte: `${T.emoji} ${T.nom}` }),
        h("small", { texte: `${T.texte} · ≈ ${Math.round(V.distanceTrajet() / T.vitesse)} s` }),
        h("b", { texte: f(T.prix) }),
        h("button", { class: "b b-plein", type: "button", texte: "Embarquer", disabled: loin ? true : undefined, onclick: () => { m.reseau.envoyer({ t: "vie", action: "transport", id: k, depart }); m.ui.fermerPanneau(); } })))));
    m.ui.ouvrirPanneau("⛴️ Navettes maritimes", corps);
  }

  // la traversee : un bateau-taxi suit le trajet sur l'eau, on est a bord (la camera suit), puis on debarque
  traversee(msg) {
    const m = this.m;
    const c = m.controles;
    const T = V.TRANSPORTS[msg.id];
    if (!T) return;
    this.descendre(true);
    m.quitterPlace();
    const trajet = msg.depart === "marina" ? V.TRAJET_ILE : [...V.TRAJET_ILE].reverse();
    const groupe = creerVehicule(T.modele, "#0EA5E9");
    m.scene.add(groupe);
    const d = MODELES[T.modele];
    let longueur = 0;
    const cumul = trajet.map((p, i) => (longueur += i ? Math.hypot(p.x - trajet[i - 1].x, p.z - trajet[i - 1].z) : 0));
    this.sillage = this.sillage || new Sillage(m.scene);
    this.trav = { T, groupe, d, trajet, cumul, longueur, t: 0, duree: longueur / T.vitesse + 4, depart: msg.depart, son: d.son ? new SonMoteur(d.son) : null };
    c.bloque = true;
    c.pilotage = true;
    c.vueLibre = false;
    this.camera = { tangage: c.tangage, distance: c.distance };
    c.tangage = 0.28;
    m.ui.banniere(`${T.emoji} ${T.nom}`, `En route vers ${msg.depart === "marina" ? "l’île Laté" : "la marina du port"}… profitez de la vue.`, { duree: 5000 });
  }

  majTraversee(dt) {
    const tr = this.trav;
    if (!tr) return;
    const m = this.m;
    const c = m.controles;
    tr.t += dt;
    // une marche douce : l'erre au depart et a l'arrivee
    const k = Math.min(1, tr.t / tr.duree);
    const lisse = k * k * (3 - 2 * k);
    const dist = Math.min(tr.longueur, lisse * tr.longueur);
    const point = (s) => {
      let i = 1;
      while (i < tr.cumul.length - 1 && tr.cumul[i] < s) i++;
      const a = tr.trajet[i - 1]; const b = tr.trajet[i];
      const u = Math.max(0, Math.min(1, (s - tr.cumul[i - 1]) / Math.max(0.001, tr.cumul[i] - tr.cumul[i - 1])));
      return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u };
    };
    const p = point(dist);
    const q = point(Math.min(tr.longueur, dist + 6));
    const cap = Math.atan2(q.x - p.x, q.z - p.z);
    tr.cap = tr.cap === undefined ? cap : tr.cap + Math.atan2(Math.sin(cap - tr.cap), Math.cos(cap - tr.cap)) * Math.min(1, dt * 2);
    const w = V.versMonde(p.x, p.z);
    const hh = houle(w.x, w.z, tempsEau.t);
    tr.groupe.position.set(w.x, NIVEAU_EAU + 0.2 + hh, w.z);
    tr.groupe.rotation.set(Math.sin(m.t * 0.9) * 0.02, tr.cap, Math.sin(m.t * 1.3) * 0.03, "YXZ");
    // le passager se tient sur le pont, un peu en arriere de la barre
    c.pos.x = w.x - Math.sin(tr.cap) * 1.5;
    c.pos.z = w.z - Math.cos(tr.cap) * 1.5;
    c.y = tr.d.pont + hh + NIVEAU_EAU + 0.2;
    c.rot = tr.cap;
    c.vitesse = 0;
    // l'avatar se tient sur le pont, avec le bateau (sinon il reste sur le quai pendant que le bateau s'eloigne)
    if (m.joueur?.groupe) { m.joueur.groupe.position.set(c.pos.x, c.y, c.pos.z); m.joueur.groupe.rotation.y = tr.cap; m.joueur.groupe.visible = true; }
    let dl = tr.cap + Math.PI - c.lacet; dl = Math.atan2(Math.sin(dl), Math.cos(dl));
    c.lacet += dl * Math.min(1, dt * 1.5);
    c.distance = 8 + tr.d.longueur * 0.45;
    if (performance.now() - (this.dernierSillage || 0) > 70 && lisse < 0.98) {
      this.dernierSillage = performance.now();
      const vit = tr.T.vitesse / 16;
      for (const cote of [-1, 1]) this.sillage.emettre(w.x - Math.sin(tr.cap) * tr.d.longueur * 0.48 + Math.cos(tr.cap) * cote * 0.7, w.z - Math.cos(tr.cap) * tr.d.longueur * 0.48 - Math.sin(tr.cap) * cote * 0.7, 0.3 + vit * 0.7, tr.d.longueur / 7);
    }
    this.sillage?.maj(dt);
    tr.son?.maj({ rapport: 1, regime: 900 + lisse * 2600, enLAir: false, glisse: 0 }, 0.4);
    if (tr.t >= tr.duree) {
      const fin = tr.trajet[tr.trajet.length - 1];
      const e = V.versMonde(fin.x, fin.z);
      tr.groupe.removeFromParent();
      tr.son?.fermer();
      this.trav = null;
      c.bloque = false;
      c.pilotage = false;
      if (this.camera) { c.tangage = this.camera.tangage; c.distance = this.camera.distance; }
      const cap = tr.depart === "marina" ? Math.PI / 2 : -Math.PI / 2;
      // on debarque sur le ponton (le bout du quai de l'arrivee)
      const cible = tr.depart === "marina" ? V.versMonde(V.EMBARQUEMENTS.ile.x + 1, V.EMBARQUEMENTS.ile.z) : V.versMonde(V.EMBARQUEMENTS.marina.x, V.EMBARQUEMENTS.marina.z - 1);
      c.teleporter(cible.x, cible.z, cap);
      void e;
      m.ui.banniere(tr.depart === "marina" ? "🏝️ Bienvenue sur l’île Laté" : "⚓ De retour à la marina", tr.depart === "marina" ? "Le ponton mène à la plage, aux bars et à la scène." : "À bientôt en mer !", { dore: true, duree: 6000 });
    }
  }

  banque() {
    const m = this.m;
    const corps = h("div", { class: "comptoir" });
    const dessiner = () => {
      const v = this.vie || { argent: 0, amis: [] };
      const montant = h("input", { type: "number", min: "0", value: String(Vie.localDe(1000)), "aria-label": "Montant" });
      const qui = h("select", { "aria-label": "Ami" }, ...(v.amis || []).map((a) => h("option", { value: String(a.id), texte: a.nom })));
      corps.replaceChildren(
        h("p", { texte: `Solde : ${f(v.argent)}` }),
        h("p", { class: "note", texte: "L’argent du jeu est fictif : il ne s’achète pas et ne se retire pas. On peut en envoyer à un ami (100 F au moins, sans plafond, à partir du niveau 3)." }),
        (v.amis || []).length
          ? h("div", { class: "rangee" }, qui, montant, h("button", { class: "b b-plein", type: "button", texte: "Envoyer", onclick: () => m.reseau.envoyer({ t: "vie", action: "envoyer", a: Number(qui.value), montant: Vie.versFcfa(Number(montant.value)) }) }))
          : h("p", { class: "note", texte: "Ajoutez d’abord des amis (approchez-vous de quelqu’un : « Ajouter en ami »)." }));
    };
    dessiner();
    this.redessiner = dessiner;
    m.ui.ouvrirPanneau("🏧 Banque de la mairie", corps, { onFermer: () => { this.redessiner = null; } });
  }

  // Les soins se jouent en 3D (soins-chu.js : lit, soignante, fondu) ; le prix est dit ici, le serveur decide de tout (3 000 F, energie).
  // Si la scene ne peut pas se charger, l'ancienne fenetre a un bouton reste le recours.
  soigner() {
    const m = this.m;
    const argent = this.vie?.argent || 0;
    if (!this.vie?.admin && argent < 3000) return m.ui.toast("🏥 CHU de " + NV(), `Les soins coûtent ${f(3000)} : il vous manque ${f(3000 - argent)}.`);
    if (!confirm(`Se faire soigner au CHU pour ${f(3000)} ? Vous serez allongé(e) dans un lit, une soignante s’occupe de vous, et votre énergie remonte au maximum.`)) return;
    import("./soins-chu.js").then((x) => x.jouerSoins(this)).catch((e) => {
      console.error("soins-chu", e);
      m.ui.ouvrirPanneau(`🏥 CHU de ${NV()}`, h("div", {},
        h("p", { texte: "Une consultation et du repos : votre énergie remonte au maximum." }),
        h("p", { class: "rangee" }, h("button", { class: "b b-plein", type: "button", texte: `Se faire soigner (${f(3000)})`, onclick: () => { m.reseau.envoyer({ t: "vie", action: "soigner" }); m.ui.fermerPanneau(); } }))));
    });
  }

  // Le panneau du taxi : les prix viennent du SERVEUR (message « taxi-devis »), calcules depuis la position reelle ; ils ne changent plus tant
  // que le panneau est ouvert (le serveur garde le devis 3 min). Un lieu impossible est grise, avec sa raison.
  taxi() {
    this.m.ui.ouvrirPanneau("🚕 Taxi compteur", h("div", {}, h("p", { class: "note", texte: "Le prix est calculé par le serveur depuis l’endroit où vous êtes…" })));
    this.m.reseau.envoyer({ t: "vie", action: "taxi-devis" });
  }

  panneauTaxi(msg) {
    const m = this.m;
    const bouton = (l) => h("button", { class: "b", style: l.ok ? undefined : { opacity: 0.55 }, type: "button", title: l.ok ? (l.note || "") : l.raison, onclick: () => (l.ok ? m.reseau.envoyer({ t: "vie", action: "taxi", lieu: l.id, prix: l.prix }) : m.ui.toast(`🚕 ${l.nom}`, l.raison)) },
      l.nom, h("small", { texte: l.ok ? ` · ${f(l.prix)}` : " · impossible" }));
    m.ui.ouvrirPanneau("🚕 Taxi compteur", h("div", {},
      h("p", { class: "note", texte: "Le taxi vous dépose devant le lieu choisi. Le prix dépend de la distance depuis votre position ; il est celui que vous payez." }),
      h("div", { class: "grille-lieux" }, ...(msg.lieux || []).map(bouton)),
      h("p", { class: "rangee" },
        h("button", { class: "b", type: "button", texte: `🚲 Louer un vélo (${f(Vie.LOCATION_VELO)})`, onclick: () => m.reseau.envoyer({ t: "vie", action: "location" }) }),
        h("button", { class: "b", type: "button", texte: "💼 Travailler : chauffeur de woro-woro", onclick: () => m.reseau.envoyer({ t: "vie", action: "course-taxi" }) })),
      h("p", { class: "note", texte: "Chauffeur : il faut sa propre voiture. On vous donne un client et une destination ; déposez-le à temps (la balise jaune), payé selon la distance." })));
  }

  // ---------------------------------------------------------------- chauffeur de woro-woro : une balise a la destination
  courseTaxi(msg) {
    const m = this.m;
    m.ui.fermerPanneau();
    this.balise?.removeFromParent();
    const g = new Group();
    const colonne = new Mesh(new CylinderGeometry(2.2, 2.2, 40, 24, 1, true), new MeshBasicMaterial({ color: "#FFD24A", transparent: true, opacity: 0.28, depthWrite: false, side: DoubleSide }));
    colonne.position.y = 20;
    g.add(colonne);
    g.position.set(msg.x, 0, msg.z);
    m.scene.add(g);
    this.balise = g;
    this.courseEnCours = { ...msg, fin: performance.now() + msg.limite };
    m.ui.banniere(`🚕 ${msg.client} monte : « ${msg.nom.replace(/\s*\(.*\)$/, "")}, s’il vous plaît ! »`, `${msg.distance} m · ${Math.round(msg.limite / 1000)} s pour arriver à temps · suivez la balise jaune`, { duree: 7000 });
    if (!this.volant || MODELES[this.volant.type].deuxRoues) {
      const voiture = (this.vie?.vehicules || []).find((k) => Vie.VEHICULES[k]?.sorte === "voiture");
      if (voiture) this.conduire(voiture);
    }
  }

  majTaxi() {
    const k = this.courseEnCours;
    if (!k) return;
    const c = this.m.controles;
    const d = Math.hypot(k.x - c.pos.x, k.z - c.pos.z);
    const reste = Math.max(0, Math.ceil((k.fin - performance.now()) / 1000));
    if (this.elVitesse) this.elVitesse.textContent += ` · 🚕 ${Math.round(d)} m · ⏱ ${reste} s`;
    if (d < 12 && !k.arrive) {
      k.arrive = true;
      this.m.reseau.envoyer({ t: "vie", action: "course-taxi-fin" });
      this.m.ui.toast(`🚕 ${k.client} descend. Merci chauffeur !`);
      this.balise?.removeFromParent();
      this.balise = null;
      this.courseEnCours = null;
    }
  }

  // ---------------------------------------------------------------- la carte et le repere (la destination)
  ouvrirCarte() {
    if (!this.ville) return;
    if (!this.enVille) { this.m.ui.toast("La carte de la ville s’ouvre en ville.", `Prenez la navette pour ${NV()}.`); return; }
    ouvrirCarte(this.m, this);
  }

  // (lx, lz) : coordonnees LOCALES de l'ancienne ville. Dans la ville NEUVE du pays, un lieu de l'ancienne ville (banque, garage, stade...) est
  // remplace par son equivalent le plus proche de la ville neuve (PYO : on n'est plus renvoye a l'ancienne ville). Rend le repere pose.
  poserRepere(lx, lz, nom, id = "point") {
    const eq = this.equivalentIci(id);
    if (eq) { const l = V.versLocal(eq.x, eq.z); lx = l.x; lz = l.z; nom = `${nom.replace(/\s*\(.*\)$/, "")} (${eq.ville})`; }
    this.repere = { x: lx, z: lz, nom, id };
    const p = V.versMonde(lx, lz);
    this.guide.poser(p.x, p.z, nom);
    const loin = !eq && this.dansVilleNeuve() && V.lieu(id) ? `${nom} n’existe que dans l’ancienne ville (${NV()}), de l’autre côté du pont. ` : "";
    this.m.ui.toast(`📍 Destination : ${nom}`, `${loin}Suivez la flèche, la colonne rouge et le radar.`, loin ? 6000 : 3500);
    return this.repere;
  }

  // ---------------------------------------------------------------- la ville NEUVE du pays (carte continue a l'est de l'ancienne ville)
  // le pays de la salle (capitale) quand le joueur est dans sa carte, sinon null
  dansVilleNeuve(x = this.m.controles?.pos.x, z = this.m.controles?.pos.z) {
    const pays = this.pays ? PAYS_DE_VILLE(this.villeId) : null;
    return pays && Number.isFinite(x) && Regions.regionDe(x, z, pays) ? pays : null;
  }

  // le nom de la ville neuve ou l'on est (Port-Akwa, Kedengo...) : la plus proche dont on est dans le rayon (sinon le pays, dans la campagne)
  nomVilleNeuve(x = this.m.controles?.pos.x, z = this.m.controles?.pos.z) {
    const pays = this.dansVilleNeuve(x, z);
    if (!pays) return null;
    const c = versCarte(x, z); let pres = null;
    for (const v of this.pays?.C?.villes || []) {
      const d = Math.hypot(c.x - v.centre.x, c.z - v.centre.z) / (v.rayon || 400);
      if (d < 1.15 && (!pres || d < pres.d)) pres = { d, nom: v.nom };
    }
    return pres?.nom || null;
  }

  // l'endroit pour l'etiquette du haut (principal.js) dans la carte du pays : { id, nom, couleur, ville, neuve, campagne } ou null hors de la carte
  endroitVilleNeuve() {
    const pays = this.dansVilleNeuve();
    if (!pays) return null;
    const nom = this.nomVilleNeuve();
    const P = PAYS[pays];
    if (nom) return { id: `pays:${nom}`, nom, couleur: "#34D399", ville: true, neuve: true };
    return { id: `pays:${pays}`, nom: `${P?.emoji || "🌍"} ${P?.nom || "Le pays"} · campagne`, couleur: "#A3E635", ville: true, neuve: true, campagne: true };
  }

  // la banniere d'accueil quand on entre dans une ville neuve (une fois par ville et par visite de la page, sauf apres en etre sorti)
  accueilVilleNeuve(p) {
    if (!p || p.campagne) return;
    this.villesNeuvesVues = this.villesNeuvesVues || new Set();
    if (this.villesNeuvesVues.has(p.nom)) return;
    this.villesNeuvesVues.add(p.nom);
    this.accueilPays = true;                       // (l'accueil de l'ancienne ville ne vient plus recouvrir celui-ci)
    const pays = this.dansVilleNeuve(); const P = PAYS[pays] || {};
    this.m.ui.banniere(`🏙️ Bienvenue à ${p.nom} !`, `Ville neuve ${P.nom ? `du pays ${P.emoji || ""} ${P.nom}` : "du pays"} : banque, garage, restaurants, boutiques, casino… approchez une porte (E). Le taxi et le GPS vous mènent aux lieux de ${p.nom}. ${NV()}, l’ancienne ville, est à l’ouest, de l’autre côté du pont.`, { duree: 9000 });
  }

  // le lieu equivalent de la ville neuve pour un lieu de l'ancienne ville (id), le plus proche de soi : { x, z (monde), ville } ou null
  equivalentIci(id) {
    const pays = this.dansVilleNeuve();
    if (!pays || typeof id !== "string") return null;
    const c = this.m.controles.pos;
    const e = Eq.equivalentProche(pays, id, c.x, c.z);
    return e ? { x: e.x, z: e.z, ville: this.nomVilleNeuve(e.x, e.z) || Eq.capitaleNeuve(pays) } : null;
  }

  effacerRepere() {
    this.repere = null;
    this.guide.effacer();
  }

  // ---------------------------------------------------------------- « Aller a... » a pied : la marche automatique (O1)
  // Part vers (x, z) (monde). Si l'avatar n'avance pas de 2 m en 5 s (un obstacle, pas de chemin), la marche s'arrete et le jeu propose le taxi ;
  // un lieu sur une ile dit « prenez le bateau a... » ; l'arrivee est annoncee. `id` : le lieu (pour le taxi), `nom` : son nom.
  marcherVers(x, z, nom, id = null) {
    const m = this.m; const c = m.controles; const court = (nom || "").replace(/\s*\(.*\)$/, "");
    this.finMarche?.();
    const L = id ? V.lieu(id) : null;
    if (L?.type === "ile") {
      const q = V.EMBARQUEMENTS?.marina?.nom || "la marina";
      m.ui.toast(`⛴️ ${court} est sur une île`, `On n’y va pas à pied : prenez le bateau à ${q}.`, 6000);
      const mar = V.EMBARQUEMENTS?.marina; if (mar) this.poserRepere(mar.x, mar.z, mar.nom, "marina");
      return false;
    }
    const proposerTaxi = (pourquoi) => {
      m.ui.toast(`🚶 ${pourquoi}`, id && id !== "point" ? "Le taxi vous y dépose devant la porte." : "", 5000);
      if (id && id !== "point") m.ui.demande(`Prendre un taxi jusqu’à « ${court} » ?`, () => this.taxiVers(id), () => {});
    };
    const arrivee = () => {
      this.finMarche?.();
      const d = Math.hypot(x - c.pos.x, z - c.pos.z);
      if (d < 12) m.ui.toast(`📍 Vous êtes arrivé : ${court}`, "", 3000);
      else proposerTaxi(`Pas de chemin à pied jusqu’à « ${court} » (${Math.round(d)} m)`);
    };
    c.allerVers(x, z, arrivee);
    if (!c.chemin) return false;                      // (pas de chemin : `arrivee` vient de repondre)
    m.ui.toast(`🚶 En route : ${court}`, `${Math.round(Math.hypot(x - c.pos.x, z - c.pos.z))} m`, 2500);
    let jalon = { x: c.pos.x, z: c.pos.z };
    const minuteur = setInterval(() => {
      if (!c.chemin) { this.finMarche?.(); return; }                                // arrive, ou le joueur a repris les commandes
      if (Math.hypot(c.pos.x - jalon.x, c.pos.z - jalon.z) < 2) {                   // moins de 2 m en 5 s : on est bloque
        c.chemin = null; c.arrivee = null; c.suivi = null; this.finMarche?.();
        proposerTaxi(`Vous êtes bloqué en route vers « ${court} »`);
        return;
      }
      jalon = { x: c.pos.x, z: c.pos.z };
    }, 5000);
    // (controles.js abandonne en silence apres trois recalculs : on le dit aussi)
    c.surBloque = () => { this.finMarche?.(); proposerTaxi(`Vous êtes bloqué en route vers « ${court} »`); };
    this.finMarche = () => { clearInterval(minuteur); c.surBloque = null; this.finMarche = null; };
    return true;
  }

  taxiVers(id) {
    this.m.reseau.envoyer({ t: "vie", action: "taxi", lieu: id });
  }

  // ---------------------------------------------------------------- les voitures garees (la mienne, celles des autres, celles de la rue)
  // Le serveur tient la liste (qui a garé quoi, condamné ou non). Chaque voiture garée est un modele 3D sur le trottoir,
  // avec une etiquette (le nom du proprietaire, un cadenas) et une action : monter dedans (la mienne) ou la voler (si elle
  // n'est pas condamnee).
  majGarees(msg) {
    this.decorPris = new Map(msg.decor || []);
    const vues = new Set();
    for (const g of msg.liste || []) { vues.add(g.id); this.placerGaree(g); }
    for (const id of [...this.garees.keys()]) if (!vues.has(id)) this.retirerGaree(id);
    this.majDecor();
    this.majGaragePhone?.();
    if (this.departEnAttente) setTimeout(() => this.garerDepart(), 300);
  }

  libelleGaree(g) {
    const moi = g.proprio === this.m.moi.id && !g.volee;
    const nom = (Vie.VEHICULES[g.type]?.nom || "voiture").replace(/\s*\(.*\)$/, "");
    if (moi) return g.verrou ? `🔒 Ma voiture (${nom}) : monter · L pour l’ouvrir` : `🚗 Ma voiture (${nom}) : monter · L pour la condamner`;
    if (g.verrou) return `🔒 Voiture de ${g.nom || "quelqu’un"} : condamnée`;
    return `🚗 Prendre la voiture de ${g.nom || "quelqu’un"} (vol !)`;
  }

  etiquetteGaree(g) {
    const moi = g.proprio === this.m.moi.id && !g.volee;
    const texte = `${g.verrou ? "🔒" : "🔓"} ${moi ? "Ma voiture" : g.nom || "Voiture"}`;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const x = c.getContext("2d");
    x.fillStyle = "rgba(10,20,35,0.78)";
    x.beginPath();
    x.roundRect?.(4, 8, 248, 48, 18);
    if (!x.roundRect) x.rect(4, 8, 248, 48);
    x.fill();
    x.font = "700 28px system-ui, \"Apple Color Emoji\", sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillStyle = g.verrou ? "#FCA5A5" : "#86EFAC";
    x.fillText(texte, 128, 34, 236);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    const sp = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
    sp.scale.set(2.8, 0.7, 1);
    sp.position.y = 2.3;
    return sp;
  }

  placerGaree(g) {
    const m = this.m;
    let e = this.garees.get(g.id);
    if (e && (e.type !== g.type || e.modele !== g.modele || JSON.stringify(e.perso || null) !== JSON.stringify(g.perso || null))) { this.retirerGaree(g.id); e = null; }
    if (!e) {
      const groupe = creerVehicule(g.type, g.perso?.peinture || g.couleur || "#2D9CF6", g.modele || null, g.perso || null);
      m.scene.add(groupe);
      const inter = m.ajouterInteractif?.(g.x, g.z, g.rot, 2.1, 1.6, 4.6, "", () => this.interagirGaree(g.id), 3.4);
      e = { groupe, inter, type: g.type, modele: g.modele };
      this.garees.set(g.id, e);
    }
    Object.assign(e, g);
    e.groupe.position.set(g.x, 0, g.z);
    e.groupe.rotation.y = g.rot;
    e.groupe.visible = this.enVille;
    if (e.inter) {
      e.inter.libelle = this.libelleGaree(g);
      e.inter.point = { x: g.x, z: g.z };
      e.inter.zone.position.set(g.x, 0.8, g.z);
      e.inter.zone.rotation.y = g.rot;
      e.inter.zone.updateMatrixWorld();
    }
    if (!e.etiquette || e.etiquetteVerrou !== g.verrou || e.etiquetteNom !== g.nom) {
      if (e.etiquette) { e.etiquette.removeFromParent(); e.etiquette.material.map.dispose(); e.etiquette.material.dispose(); }
      e.etiquette = this.etiquetteGaree(g);
      e.etiquetteVerrou = g.verrou;
      e.etiquetteNom = g.nom;
      e.groupe.add(e.etiquette);
    }
  }

  retirerGaree(id) {
    const e = this.garees.get(id);
    if (!e) return;
    this.garees.delete(id);
    e.groupe.removeFromParent();
    if (e.etiquette) { e.etiquette.material.map.dispose(); e.etiquette.material.dispose(); }
    this.retirerInteractif(e.inter);
  }

  // apres un passage a l'atelier : ma voiture (si je suis dedans) est redessinee avec sa nouvelle personnalisation
  repeindreMaVoiture() {
    const m = this.m;
    const vo = this.volant;
    if (!vo || vo.info?.volee) return;
    const perso = this.vie?.perso?.[vo.type] || null;
    const neuf = creerVehicule(vo.type, perso?.peinture || vo.couleur, vo.modele, perso);
    neuf.position.copy(vo.groupe.position);
    neuf.rotation.copy(vo.groupe.rotation);
    vo.groupe.parent?.add(neuf);
    vo.groupe.removeFromParent();
    vo.groupe = neuf;
    m.joueur.siege?.(this.siegeDe(neuf, vo.type));
    this.appliquerVue();
  }

  // le personnage s'assoit a la place du conducteur, la tete sous le toit (cockpit : les yeux du conducteur dans le vehicule)
  siegeDe(groupe, type) {
    const ck = groupe?.userData.cockpit;
    const d = MODELES[type];
    if (!ck || d?.air || d?.bateau || d?.deuxRoues) return null;
    return { x: ck.x, y: Math.min(0, ck.y - 1.42), z: ck.z - 0.05 };            // (le haut des cheveux reste sous le toit)
  }

  retirerVehiculeAutre(id) {
    const e = this.vehiculesAutres.get(id);
    if (!e) return;
    this.m.joueurs.get(id)?.avatar.siege?.(null);
    e.groupe.removeFromParent();
    this.retirerInteractif(e.inter);
    this.vehiculesAutres.delete(id);
  }

  retirerInteractif(inter) {
    if (!inter) return;
    const liste = this.m.controles.interactifs;
    const k = liste.indexOf(inter);
    if (k >= 0) liste.splice(k, 1);
    inter.zone?.removeFromParent();
  }

  interagirGaree(id) {
    const e = this.garees.get(id);
    if (!e) return;
    if (this.volant) { this.m.ui.toast("Descendez d’abord de votre véhicule."); return; }
    if (e.verrou && !(e.proprio === this.m.moi.id && !e.volee)) { this.m.ui.toast("🔒 Voiture condamnée.", "Impossible de la prendre : essayez-en une autre !"); return; }
    this.m.reseau.envoyer({ t: "vie", action: "prendre", id });
  }

  // les voitures de la rue : les identifiants viennent de leur position ; condamnees ou non selon l'identifiant
  preparerDecor() {
    const ville = this.ville;
    if (!ville?.voituresDecor || this.decorPrepare) return;
    this.decorPrepare = true;
    for (const v of ville.voituresDecor) {
      const id = V.idDecor(v.x, v.z);
      const condamnee = V.decorCondamnee(id);
      const wx = v.x + V.OX; const wz = v.z + V.OZ;
      const inter = this.m.ajouterInteractif?.(wx, wz, v.rot || 0, 1.9, 1.5, 4.4, condamnee ? "🔒 Voiture condamnée (impossible à voler)" : "🚗 Prendre cette voiture (vol !)", () => {
        if (this.volant) { this.m.ui.toast("Descendez d’abord de votre véhicule."); return; }
        if (condamnee) { this.m.ui.toast("🔒 Voiture condamnée.", "Les voitures au cadenas ne se volent pas. Essayez-en une autre !"); return; }
        this.m.reseau.envoyer({ t: "vie", action: "voler-decor", id, type: typeDeModele(v.modele), modele: v.modele, rot: v.rot || 0 });
      }, 3.2);
      v.inter = inter;
      v.id = id;
    }
    this.majDecor();
  }

  majDecor() {
    const ville = this.ville;
    if (!ville?.voituresDecor) return;
    const t = Date.now();
    for (const v of ville.voituresDecor) {
      const pris = (this.decorPris.get(v.id) || 0) > t;
      if (v.pris === pris) continue;
      v.pris = pris;
      ville.cacherVoiture(v, pris);
      if (v.inter) v.inter.visible = !pris;
    }
  }

  // monter dans une voiture : celle de la rue qu'on vient de voler, celle d'un autre, ou la mienne
  priseVoiture(msg) {
    const m = this.m;
    if (this.volant) return;
    if (msg.decor) {
      const v = this.ville?.voituresDecor?.find((q) => q.id === msg.id);
      if (v) { v.pris = true; this.ville.cacherVoiture(v, true); if (v.inter) v.inter.visible = false; }
    }
    m.ui.fermerPanneau();
    // la voiture garee qu'on prend n'est plus un obstacle (sinon on demarrerait « dans » sa propre voiture)
    if (!msg.decor && this.garees.has(msg.id)) {
      this.retirerGaree(msg.id);
      if (this.ville?.collisions) this.ville.collisions.dynamiques = this.ville.collisions.dynamiques.filter((d) => d.ref !== `garee:${msg.id}`);
    }
    const info = { volee: Boolean(msg.volee), proprio: msg.proprio || 0, nomProprio: msg.nomProprio || "", id: msg.id, perso: msg.perso || null };
    this.conduire(msg.type, msg.appelee ? { modele: msg.modele, couleur: msg.couleur, info } : { depuis: { x: msg.x, z: msg.z, rot: msg.rot }, modele: msg.modele, couleur: msg.couleur, info });
    if (msg.volee) {
      m.ui.banniere("🚨 Vol de voiture !", msg.decor ? "Une voiture de la rue est à vous. Elle reviendra à sa place dans quelques minutes." : `Vous avez pris la voiture de ${msg.nomProprio || "quelqu’un"}. Elle n’était pas condamnée !`, { duree: 5000 });
      m.joueur.geste("rire", m.t, 1.5);
    }
  }

  // la porte de Laté : ouverte à ceux qui ont 1 000 000 F (ou un soir de fête, ou déjà à l'intérieur) ; sinon, un mot à la porte
  majPorteLate() {
    const col = this.ville?.collisions;
    if (!col) return;
    const c = this.m.controles;
    const l = V.versLocal(c.pos.x, c.pos.z);
    const ok = Evt.accesLate(this.vie?.argent || 0, Date.now(), Boolean(this.vie?.admin));
    const dedans = V.dansLate(l.x, l.z);
    col.ouvrir("late", ok || dedans);
    if (!ok && !dedans && Math.abs(l.x - V.LATE.x1) < 4 && Math.abs(l.z - V.LATE.porte.z) < 5 && performance.now() - (this.dernierMotLate || -99999) > 9000) {
      this.dernierMotLate = performance.now();
      this.m.ui.toast("🔒 Laté : réservé aux membres qui ont au moins 1 000 000 F", "Un soir de fête, l’entrée est libre (téléphone > Fête).", 4500);
    }
  }

  // la voiture volee : la mettre dans son garage (si l'on n'a pas deja ce modele) ou la revendre a la casse
  menuVol() {
    const m = this.m;
    const vo = this.volant;
    if (!vo?.info?.volee) return;
    const D = Vie.VEHICULES[vo.type];
    const aDeja = this.vie?.admin || (this.vie?.vehicules || []).includes(vo.type);
    const corps = h("div", { class: "comptoir" },
      h("p", { texte: `Vous avez volé ${vo.info.nomProprio ? `la voiture de ${vo.info.nomProprio}` : "cette voiture"} : ${D?.emoji || "🚗"} ${D?.nom || vo.type}.` }),
      h("button", { class: "b b-plein", type: "button", texte: aDeja ? "🏠 Déjà dans mon garage (modèle identique)" : "🏠 La mettre dans mon garage", disabled: aDeja ? true : undefined, onclick: () => { m.reseau.envoyer({ t: "vie", action: "voler-garage", mode: "garage" }); m.ui.fermerPanneau(); } }),
      h("button", { class: "b", type: "button", texte: `♻️ La revendre à la casse (+${f(Math.round((D?.prix || 0) * 0.3 / 50) * 50)})`, onclick: () => { m.reseau.envoyer({ t: "vie", action: "voler-garage", mode: "casse" }); m.ui.fermerPanneau(); } }),
      h("p", { class: "note", texte: "Le propriétaire perd sa voiture. La police peut être prévenue : ne vous faites pas attraper !" }));
    m.ui.ouvrirPanneau("🏠 Voiture volée", corps);
  }

  // au volant : condamner / ouvrir ses portieres (personne ne peut monter si elles sont condamnees)
  verrouRoule() {
    this.autoVerrou = !this.autoVerrou;
    try { localStorage.setItem("villa-verrou", this.autoVerrou ? "1" : "0"); } catch { /* stockage bloque */ }
    this.m.reseau.envoyer({ t: "vie", action: "passager-verrou", verrou: this.autoVerrou });
    if (this.elVerrou) this.elVerrou.textContent = this.libVerrou?.() || this.elVerrou.textContent;
    this.m.ui.toast(this.autoVerrou ? "🔒 Portières condamnées" : "🔓 Portières ouvertes", this.autoVerrou ? "Personne ne peut monter, et la voiture restera condamnée quand vous descendrez." : "N’importe qui peut monter à côté de vous (et la prendre si vous la laissez).", 2500);
  }

  basculerVerrou() {
    const moi = this.m.moi.id;
    const g = [...this.garees.values()].find((q) => q.proprio === moi && !q.volee);
    if (!g) { this.m.ui.toast("Votre voiture n’est pas garée en ville.", "Appelez-la depuis le téléphone (Garage)."); return; }
    this.m.reseau.envoyer({ t: "vie", action: "verrou", verrou: !g.verrou });
  }

  maVoitureGaree() {
    const moi = this.m.moi.id;
    return [...this.garees.values()].find((q) => q.proprio === moi && !q.volee) || null;
  }

  // ---------------------------------------------------------------- le depart facon GTA : on arrive en ville, debout, a cote de sa voiture
  // Reprendre la place que le serveur a gardee (autre appareil, page rechargee) quand elle est en ville : on construit la ville (et la carte du
  // pays si la place y est) AVANT de placer le joueur, sous un fondu noir ; `degager` (via teleporter) le pose sur un sol libre hors de l'eau.
  async reprendre(x, z, r) {
    const m = this.m;
    const voile = h("div", { class: "fondu-noir noir" });
    m.ui.hud.append(voile);
    try {
      try { await this.preparerVille(); } catch (e) { console.error(e); return; }
      m.quitterPlace();
      m.controles.teleporter(x, z, r);
    } finally {
      setTimeout(() => { voile.classList.remove("noir"); setTimeout(() => voile.remove(), 600); }, 250);
    }
  }

  async departGTA() {
    const m = this.m;
    if (new URLSearchParams(location.search).get("depart") === "villa") return;
    const c = m.controles;
    // la place venue du serveur est en cours de reprise (construction de la ville) : c'est elle qui compte, pas un depart au hasard
    if (m.repriseEnCours) {
      await m.repriseEnCours;
      if (V.dansZone(c.pos.x, c.pos.z)) { m.reseau.envoyer({ t: "vie", action: "arrivee-ville" }); m.ui.toast("📍 Vous reprenez là où vous étiez.", "", 3000); }
      return;
    }
    // on revient apres un rechargement ou une courte absence : on reprend LA OU L'ON ETAIT (pas un depart au hasard)
    const place = this.dernierePlace();
    if (place) {
      if (V.dansZone(place.x, place.z)) { try { await this.preparerVille(); } catch (e) { console.error(e); } }
      if (Math.hypot(place.x - c.pos.x, place.z - c.pos.z) > 2) {
        m.quitterPlace();
        c.teleporter(place.x, place.z, place.r);
      }
      if (V.dansZone(c.pos.x, c.pos.z)) m.reseau.envoyer({ t: "vie", action: "arrivee-ville" });
      m.ui.toast("📍 Vous reprenez là où vous étiez.", "", 3000);
      return;
    }
    if (V.dansZone(c.pos.x, c.pos.z)) return;
    try { await this.preparerVille(); } catch (e) { console.error(e); return; }
    if (V.dansZone(c.pos.x, c.pos.z)) return;
    const d = V.DEPARTS[Math.floor(Math.random() * V.DEPARTS.length)];
    const p = V.versMonde(d.x, d.z);
    m.quitterPlace();
    c.teleporter(p.x, p.z, d.rot);
    c.lacet = -0.18;                 // la camera cote rue (jamais dans l'immeuble derriere le joueur)
    c.tangage = 0.36;
    c.distance = 10;
    m.reseau.envoyer({ t: "vie", action: "arrivee-ville" });
    this.departEnAttente = { voiture: V.versMonde(d.voiture.x, d.voiture.z), rot: d.voiture.rot, nom: d.nom };
    setTimeout(() => this.garerDepart(), 1200);
    m.ui.banniere(`🏙️ ${NV()} · ${d.nom}`, "Votre voiture vous attend : avancez et appuyez sur E (ou touchez-la) pour monter. 🗺️ ouvre la carte (touche M).", { duree: 9000 });
  }

  // sa voiture offerte (ou sa voiture habituelle) est garee a cote du joueur. Le serveur doit d'abord savoir ou l'on est
  // (la position part avec un leger retard) : on redemande jusqu'a ce que la voiture soit la.
  garerDepart() {
    const dep = this.departEnAttente;
    if (!dep) return;
    const m = this.m;
    const ex = this.maVoitureGaree();
    if (ex && Math.hypot(ex.x - dep.voiture.x, ex.z - dep.voiture.z) < 1.5) { this.departEnAttente = null; return; }
    dep.essais = (dep.essais || 0) + 1;
    if (dep.essais > 12) { this.departEnAttente = null; return; }
    const type = ex?.type || (this.vie?.vehicules || []).find((k) => Vie.VEHICULES[k]?.sorte === "voiture") || Vie.VEHICULE_OFFERT;
    m.reseau.envoyer({ t: "vie", action: "garer", type, modele: ex?.modele || null, couleur: m.moi.couleur || "#2D9CF6", x: dep.voiture.x, z: dep.voiture.z, rot: dep.rot, verrou: false });
    clearTimeout(this.minuteurDepart);
    this.minuteurDepart = setTimeout(() => this.garerDepart(), 1500);
  }

  // ---------------------------------------------------------------- conduire en ville
  conduire(type, { location = false, depuis = null, modele = null, couleur = null, info = null } = {}) {
    const m = this.m;
    const c = m.controles;
    if (!V.dansZone(c.pos.x, c.pos.z)) { m.ui.toast("Les véhicules roulent en ville.", `Prenez la navette pour ${NV()}.`); return; }
    if (m.course?.pilote) return;
    if (this.action?.enPrison) { m.ui.toast("⛓️ Vous êtes en prison.", "Pas de volant derrière les barreaux."); return; }
    if (this.action?.koActif) return;
    // une epave (detruite dans une poursuite) attend au garage : la reparation est payante
    if (!info?.volee && !location && (this.vie?.degats?.[type] || 0) >= 100 && type !== "velo") { m.ui.toast("🔧 Épave", `Ce véhicule est détruit : réparez-le au garage de ${NV()} (payant) ou prenez-en un autre.`, 4000); return; }
    this.descendre(true);
    m.quitterPlace();
    const d = MODELES[type];
    if (!d) return;
    // un bateau : on le met a l'eau, a la marina (ou la ou l'on est deja sur l'eau)
    if (d.bateau) {
      const lb = V.versLocal(c.pos.x, c.pos.z);
      const col0 = m.monde.collisions;
      // C3 : sur la carte du pays, la mer et les lacs sont navigables ; on met a l'eau au ponton de la capitale neuve s'il est a moins de 90 m
      const poste = !(col0.eauBateau ? col0.eauBateau(c.pos.x, c.pos.z, d.rayon) : V.eauNavigable(lb.x, lb.z)) ? col0.poste?.(c.pos.x, c.pos.z, 90, d.rayon) : null;
      if (poste) { c.pos.x = poste.x; c.pos.z = poste.z; c.rot = poste.rot; }
      else if (!(col0.eauBateau ? col0.eauBateau(c.pos.x, c.pos.z, d.rayon) : V.eauNavigable(lb.x, lb.z))) {
        if (Math.hypot(lb.x - 85, lb.z - 500) > 170) { m.ui.toast("⚓ Vos bateaux sont à la marina du port", "Allez au sud de la ville (le chenal s’ouvre au bout de la plage du port) ou au ponton de la capitale neuve.", 5000); return; }
        const pm = V.versMonde(85, 500);
        c.pos.x = pm.x; c.pos.z = pm.z; c.rot = 0;
      }
    }
    // une place ou le vehicule tient en entier (pas colle a un mur ni dans une voiture garee) : on cherche autour
    const col = m.monde.collisions;
    const r = d.deuxRoues ? 0.45 : 0.95;
    const L2 = d.longueur * 0.36;
    const tient = d.bateau ? () => true : (x, z) => col.libre(x + Math.sin(c.rot) * L2, z + Math.cos(c.rot) * L2, r) && col.libre(x - Math.sin(c.rot) * L2, z - Math.cos(c.rot) * L2, r) && col.libre(x, z, r);
    // une voiture prise dans la rue ou garee : on monte la ou elle est
    if (depuis) { c.pos.x = depuis.x; c.pos.z = depuis.z; c.rot = depuis.rot; }
    let place = tient(c.pos.x, c.pos.z) ? { x: c.pos.x, z: c.pos.z } : null;
    for (let rayon = 1; rayon <= 14 && !place; rayon += 1) {
      for (let k = 0; k < 16 && !place; k++) {
        const x = c.pos.x + Math.cos((k * Math.PI) / 8) * rayon;
        const z = c.pos.z + Math.sin((k * Math.PI) / 8) * rayon;
        if (tient(x, z)) place = { x, z };
      }
    }
    if (place) { c.pos.x = place.x; c.pos.z = place.z; }
    const ph = d.air ? new PhysiqueAir(type, c.pos.x, c.pos.z, c.rot) : d.bateau ? new PhysiqueBateau(type, c.pos.x, c.pos.z, c.rot) : new Physique(type, c.pos.x, c.pos.z, c.rot);
    if (!couleur && type === "limousine") couleur = "#14161C";                // une limousine noire (on la reconnait de loin)
    if (!couleur && Vie.VEHICULES[type]?.couleur) couleur = Vie.VEHICULES[type].couleur;   // le catalogue : sa peinture d'origine (la Fulmine rouge...)
    // ma voiture : avec la personnalisation faite a l'atelier (pas une voiture volee : elle garde celle de son proprietaire)
    const perso = info?.volee ? (info.perso || null) : this.vie?.perso?.[type] || null;
    const groupe = creerVehicule(type, perso?.peinture || couleur || m.moi.couleur || "#2D9CF6", modele, perso);
    if (d.bateau) groupe.position.set(0, -d.pont, -d.barre);                  // le pilote se tient a la barre, sur le pont
    m.joueur.groupe.add(groupe);
    m.joueur.siege?.(this.siegeDe(groupe, type));
    groupe.userData.quandPret = () => { if (this.volant?.groupe === groupe) m.joueur.siege?.(this.siegeDe(groupe, type)); };
    c.bloque = true;
    c.pilotage = true;
    this.camera = { tangage: c.tangage, distance: c.distance };
    c.tangage = 0.24;
    this.distRessort = undefined;
    // les portieres : condamnees ou non (comme en descendant) ; ouvertes, n'importe qui peut monter a cote de nous
    if (TYPES_VOITURE.has(type) || d.deuxRoues) m.reseau.envoyer({ t: "vie", action: "passager-verrou", verrou: Boolean(this.autoVerrou) });
    this.volant = { type, code: d.code, ph, groupe, location, modele, couleur: couleur || m.moi.couleur || "#2D9CF6", info, son: d.son ? new SonMoteur(d.son) : null, gaz: 0, frein: 0, freinMain: 0, saut: 0, monte: 0, descend: 0 };
    Reels.jouer("portiere", { v: 0.6 });                  // la portiere qui claque (vrai son s'il existe)
    this.traces = this.traces || new Traces(m.scene);
    m.ui.toast(`${d.nom}`, m.telephone ? "Joystick pour tourner, boutons pour les gaz et le frein." : `Z/↑ gaz · S/↓ frein et marche arrière · Q/D tourner · Espace frein à main${d.saut ? " · Maj : saut à propulseurs" : ""} · C changer de vue · H klaxon · E descendre`, 4500);
    this.hudVolant(true);
    this.appliquerVue();
    if (!d.bateau && !d.air) setTimeout(() => { if (this.volant?.type === type) tutoSiPremier(m, "conduite"); }, 900);   // la 1re fois : le tutoriel de conduite
  }

  descendre(silence = false) {
    const vo = this.volant;
    if (!vo) return;
    const m = this.m;
    const c = m.controles;
    if (MODELES[vo.type]?.air && !silence && vo.ph.y - (vo.ph.sy || 0) > 1.5) { m.ui.toast("🛬 Posez d’abord l’appareil", "Descendez doucement jusqu’au sol (ou sur un toit) avant de sortir.", 2500); return; }
    if (MODELES[vo.type]?.air && !silence && (vo.ph.sy || 0) > 1) { m.ui.toast("🏢 Vous êtes sur un toit", "On ne descend pas à pied d’un toit d’immeuble : décollez et posez-vous au sol.", 3500); return; }
    this.volant = null;
    if (!silence) Reels.jouer("portiere", { v: 0.6 });
    if ((this.passagers || []).length) { m.reseau.envoyer({ t: "vie", action: "passager-fin" }); this.passagers = []; }
    // une voiture reste la ou on la laisse (condamnee ou non, selon son choix) ; les autres peuvent la voir et, si elle est ouverte, la prendre
    if (TYPES_VOITURE.has(vo.type) && V.dansZone(vo.ph.x, vo.ph.z) && !vo.sansGarer) {
      m.reseau.envoyer({ t: "vie", action: "garer", type: vo.type, modele: vo.modele || null, couleur: vo.couleur, x: vo.ph.x, z: vo.ph.z, rot: vo.ph.rot, verrou: this.autoVerrou || vo.type === "police", volee: Boolean(vo.info?.volee), proprio: vo.info?.proprio || 0, nomProprio: vo.info?.nomProprio || "" });
      if (!silence) m.ui.toast(vo.info?.volee ? "Voiture volée abandonnée." : this.autoVerrou ? "🔒 Voiture garée et condamnée." : "🔓 Voiture garée, ouverte : n’importe qui peut la prendre.", vo.info?.volee ? "" : "Touche L pour la condamner ou l’ouvrir ; ou dans le téléphone (Garage).", 3500);
    }
    vo.groupe.removeFromParent();
    vo.son?.fermer();
    if (MODELES[vo.type]?.bateau && !silence) m.ui.toast("⚓ Bateau amarré", "Il vous attend à la marina du port : rappelez-le depuis le téléphone (Garage). Vous voilà à l’eau !", 4500);
    this.reinitialiserVue();
    c.bloque = false;
    c.pilotage = false;
    c.vueLibre = false;
    m.joueur.groupe.visible = true;
    for (const o of m.joueur.groupe.children) o.visible = true;
    m.joueur.siege?.(null);
    if (this.fovBase && m.camera.fov !== this.fovBase) { m.camera.fov = this.fovBase; m.camera.updateProjectionMatrix(); }
    this.transVue = null; this.regardArriere = false;
    m.joueur.groupe.rotation.z = 0;
    if (this.camera) { c.tangage = this.camera.tangage; c.distance = this.camera.distance; }
    // C3 : un bateau accoste a un ponton : le joueur descend SUR le tablier (sinon : dans l'eau, comme dans l'ancienne ville)
    const quai = MODELES[vo.type]?.bateau ? m.monde.collisions.debarquer?.(vo.ph.x, vo.ph.z, MODELES[vo.type].rayon) : null;
    if (quai) { c.teleporter(quai.x, quai.z); if (!silence) m.ui.toast("⚓ Accosté", "Vous voilà sur le ponton. Rappelez votre bateau depuis le téléphone (Garage) : il se met à l’eau ici."); }
    else c.teleporter(c.pos.x + Math.cos(c.rot) * 1.6, c.pos.z - Math.sin(c.rot) * 1.6);
    this.hudVolant(false);
    if (!silence && (vo.location || !TYPES_VOITURE.has(vo.type))) m.ui.toast(vo.location ? "Vélo rendu." : "Vous êtes descendu.", vo.location ? "Merci d’avoir roulé avec les vélos de la gare." : "Rappelez votre véhicule depuis le téléphone (Garage).");
  }

  // les moteurs des autres vehicules qui roulent pres de nous, et l'ambiance de la ville (rumeur, vent, grillons, oiseaux)
  sonsEtAmbiance(dt, t) {
    const m = this.m;
    const c = m.controles;
    this.sonsAutres = this.sonsAutres || new SonsAutres();
    // l'ambiance sonore de la ville (grillons, oiseaux, rumeur) est coupée : PYO la trouvait bizarre
    if (t - (this.dernierSon || -9) < 0.12) return;
    this.dernierSon = t;
    const liste = [];
    const yaw = c.lacet;
    for (const [id, vA] of this.vehiculesAutres) {
      const j = m.joueurs.get(id);
      if (!j?.cible) continue;
      const maintenant = performance.now();
      const av = vA.dernier || { x: j.cible.x, z: j.cible.z, t: maintenant };
      const dtm = Math.max(0.05, (maintenant - av.t) / 1000);
      const vit = Math.hypot(j.cible.x - av.x, j.cible.z - av.z) / dtm;
      vA.vitesse = (vA.vitesse ?? vit) * 0.7 + vit * 0.3;
      vA.dernier = { x: j.cible.x, z: j.cible.z, t: maintenant };
      const dx = j.cible.x - c.pos.x;
      const dz = j.cible.z - c.pos.z;
      // a gauche ou a droite de la camera (la camera regarde vers -(sin lacet, cos lacet))
      const droite = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      liste.push({ id, sorte: MODELES[vA.type]?.son || "ville", d: Math.hypot(dx, dz), vitesse: vA.vitesse, cote: Math.max(-1, Math.min(1, droite / 25)) });
    }
    this.sonsAutres.maj(this.m.ui.panneauOuvert ? [] : liste);
    const l = V.versLocal(c.pos.x, c.pos.z);
    const v = V.voieDe(l.x, l.z);
    const boulevard = v ? (v.l > 12 ? 1 : 0.4) : 0;
    const pres_lagune = Math.max(0, 1 - Math.abs(l.x - V.BORD_LAGUNE) / 60);
    this.ambiance?.maj(t, 1 - this.jour, boulevard, pres_lagune, this.enVille && !document.hidden, this.theme?.climatSonore?.() || null);
    // les vraies ambiances de la ville (marche, vent, cloches, pluie...) : seulement les fichiers presents (sons-reels.js)
    this.ambianceReelle = this.ambianceReelle || new AmbianceReelle(this.villeId);
    this.ambianceReelle.maj(t, 1 - this.jour, this.theme?.climatSonore?.() || null, this.enVille && !document.hidden);
  }

  // Le bruit des pas, selon le sol sous les pieds (un pas tous les ~1,2 m en marchant, ~1,9 m en courant)
  pasDuJoueur(dt) {
    const c = this.m.controles;
    if (!this.enVille || this.volant || this.enPassager || this.m.place || c.mode !== "marche" || c.enLAir || c.bloque || c.vitesse < 0.8) { this.distPas = 0; return; }
    const course = c.vitesse > 4.5;
    this.distPas = (this.distPas || 0) + c.vitesse * dt;
    if (this.distPas < (course ? 1.9 : 1.2)) return;
    this.distPas = 0;
    const l = V.versLocal(c.pos.x, c.pos.z);
    jouerPas(genreSous(this.ville?.surfaces, l.x, l.z), { course, ville: this.villeId });
  }

  // la vue redevient normale en descendant (le zoom de vitesse s'efface)
  reinitialiserVue() {
    const cam = this.m.camera;
    if (cam.zoom !== 1) { cam.zoom = 1; cam.updateProjectionMatrix(); }
    this.secousse = 0;
  }

  hudVolant(visible) {
    const m = this.m;
    if (!visible) { this.elVolant?.remove(); this.elVolantBoutons?.remove(); this.cadran?.canvas.remove(); this.cadran = null; this.elVolant = null; return; }
    const court = Boolean(m.telephone) || niveauAffichage() !== "complet";                       // sur telephone : une pastille compacte (la vue reste libre)
    const saut = Boolean(MODELES[this.volant.type].saut);
    // (pays) une monture louee (cheval, quad, moto de piste) : ni portieres a condamner, ni passager
    const monture = Boolean(Vie.VEHICULES[this.volant.type]?.monture);
    const cheval = Boolean(MODELES[this.volant.type]?.cheval);
    const velo = Boolean(MODELES[this.volant.type]?.pedales);       // un velo : ni klaxon (aucun son) ni portieres a condamner (O5, B28)
    const libVerrou = () => (court ? (this.autoVerrou ? "🔒" : "🔓") : this.autoVerrou ? "🔒 Portières condamnées (L)" : "🔓 Portières ouvertes (L)");
    this.libVerrou = libVerrou;
    this.elVitesse = h("b", { class: "score-foot" });
    // le saut a propulseurs (Eclair) : un bouton visible sur ordinateur aussi, a maintenir (ou Maj, ou Y a la manette)
    const boutonSaut = saut && !court ? h("button", { class: "b b-plein bouton-saut", type: "button", title: "Saut à propulseurs : maintenez (ou touche Maj)", texte: "🚀 Saut (Maj)" }) : null;
    if (boutonSaut) {
      boutonSaut.addEventListener("pointerdown", (e) => { e.preventDefault(); if (this.volant) this.volant.saut = 1; });
      for (const ev of ["pointerup", "pointerleave", "pointercancel"]) boutonSaut.addEventListener(ev, () => { if (this.volant) this.volant.saut = 0; });
    }
    this.elVolant = h("div", { class: `hud-foot hud-volant${court ? " compact" : ""}` }, this.elVitesse,
      h("div", { class: "rangee" },
        boutonSaut,
        cheval || velo ? null : h("button", { class: "b", type: "button", title: "Klaxon (H)", texte: court ? "📯" : "📯 Klaxon", onclick: () => this.volant?.son?.klaxon() }),
        monture || velo ? (this.elVerrou = null) : this.elVerrou = h("button", { class: "b", type: "button", title: "Condamner les portières : personne ne peut monter à côté de vous, et la voiture reste condamnée quand vous descendez (touche L)", texte: libVerrou(), onclick: () => this.verrouRoule() }),
        h("button", { class: "b", type: "button", title: "Changer de vue : poursuite, proche, lointaine, capot, habitacle (touche C)", texte: court ? "🎥" : "🎥 Vue (C)", onclick: () => this.changerVue() }),
        (() => {
          const b = h("button", { class: "b", type: "button", title: "Regarder derrière (maintenir B)", texte: court ? "👀" : "👀 Derrière (B)" });
          b.addEventListener("pointerdown", (e) => { e.preventDefault(); if (this.volant) this.volant.regardArriere = true; });
          for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, () => { if (this.volant) this.volant.regardArriere = false; });
          return b;
        })(),
        monture ? null : h("button", { class: "b", type: "button", title: "Inviter quelqu’un à monter dans la voiture", texte: court ? "🧍" : "🧍 Passager", onclick: () => this.ouvrirPassagers() }),
        // une voiture volee a un joueur : on peut la garder tout de suite (ou la revendre a la casse)
        this.volant?.info?.volee && this.volant.info.proprio && this.volant.info.proprio !== m.moi.id && this.volant.type !== Vie.VEHICULE_OFFERT
          ? h("button", { class: "b b-or", type: "button", title: "Mettre cette voiture volée dans votre garage", texte: court ? "🏠" : "🏠 Garder", onclick: () => this.menuVol() }) : null,
        m.telephone ? null : h("button", { class: "b", type: "button", title: "Descendre (E)", "aria-label": "Descendre", texte: court ? "🚪" : "Descendre", onclick: () => this.descendre() })));
    m.ui.hud.append(this.elVolant);
    // le compteur rond du mode voiture (petit sur telephone, plus grand sur ordinateur)
    this.cadran = new Cadran(m.telephone ? 84 : 138);
    this.cadran.canvas.classList.toggle("compact", court);
    m.ui.hud.append(this.cadran.canvas);
    if (m.telephone) {
      const tenir = (texte, cle) => {
        const b = h("button", { class: "b b-plein", type: "button", texte });
        b.addEventListener("pointerdown", (e) => { e.preventDefault(); if (this.volant) this.volant[cle] = 1; });
        for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, () => { if (this.volant) this.volant[cle] = 0; });
        return b;
      };
      this.elVolantBoutons = h("div", { class: "foot-actions" }, tenir("⬆ Gaz", "gaz"), tenir("⬇ Frein", "frein"), ...(MODELES[this.volant.type].air ? [tenir("🔼 Monter", "monte"), tenir("🔽 Descendre", "descend")] : [tenir("🌀", "freinMain")]), MODELES[this.volant.type].saut ? tenir("🚀", "saut") : "");
      m.ui.hud.append(this.elVolantBoutons);
    }
  }

  piloter(dt) {
    const vo = this.volant;
    const m = this.m;
    const c = m.controles;
    const t = c.touches;
    const g = c.manette?.etat;
    const cmd = {
      gaz: Math.max(t.has("z") || t.has("w") || t.has("arrowup") || vo.gaz || c.joy.y < -0.35 ? 1 : 0, g?.gaz || 0),
      frein: Math.max(t.has("s") || t.has("arrowdown") || vo.frein || c.joy.y > 0.55 ? 1 : 0, g?.frein || 0),
      braquage: 0,
      freinMain: t.has(" ") || vo.freinMain || g?.tenus.has("a") ? 1 : 0,
      saut: t.has("shift") || vo.saut || g?.tenus.has("y") ? 1 : 0,
      // aeronefs : Espace / Maj monte (cabre), X / Ctrl descend (pique)
      monte: t.has(" ") || t.has("shift") || vo.monte || g?.tenus.has("y") ? 1 : 0,
      descend: t.has("x") || t.has("control") || vo.descend || g?.tenus.has("x") ? 1 : 0,
    };
    // le volant : au clavier il tourne progressivement (et revient tout seul), au joystick il suit le doigt
    const clavier = (t.has("d") || t.has("arrowright") ? 1 : 0) - (t.has("q") || t.has("a") || t.has("arrowleft") ? 1 : 0);
    vo.volant = (vo.volant || 0) + (clavier - (vo.volant || 0)) * Math.min(1, dt * (clavier ? 7 : 11));
    cmd.braquage = Math.max(-1, Math.min(1, vo.volant + c.joy.x + (g?.x || 0)));
    if (g?.appuis.has("b")) { this.descendre(); return; }
    if (t.has("c") && !this.vueTouche) { this.vueTouche = true; this.changerVue(); } else if (!t.has("c")) this.vueTouche = false;
    this.regardArriere = t.has("b") || Boolean(vo.regardArriere) || Boolean(g?.tenus.has("rb"));
    if (t.has("h") && !this.klaxonne) { vo.son?.klaxon(); this.klaxonne = true; } else if (!t.has("h")) this.klaxonne = false;
    if (this.ivresseActuelle() > 30) cmd.braquage += Math.sin(m.t * 1.7) * 0.25 * (this.ivresseActuelle() / 100);
    const col = m.monde.collisions;
    const sol = (x, z) => {
      if (this.pays && !V.dansVilleSeule(x, z)) { const s = this.pays.surface(x, z); return { mu: s.mu, resistance: s.resistance, y: s.y }; }       // la campagne : route, piste, herbe, sable
      const l = V.versLocal(x, z);
      const route = V.surVoie(l.x, l.z) || l.x < V.BORD_LAGUNE;
      let k = this.theme?.adherence ? this.theme.adherence(l.x, l.z) : 1;        // neige, verglas, chaussee mouillee : les voitures glissent un peu
      if (MODELES[vo.type]?.neige) k = 1 - (1 - k) * 0.3;                         // le 4x4 spécial neige garde presque toute son adhérence
      return route ? { mu: 1 * k, resistance: 0.05, y: 0 } : { mu: 0.8 * k, resistance: 0.5, y: col.hauteur(x, z) };
    };
    // un vehicule ne roule pas dans l'eau : la rive de la plage lui est fermee
    // les pietons (joueurs a pied) sont des obstacles pour les vehicules
    const pietons = [];
    const aBord = new Set((this.passagers || []).map((p) => p.id));            // mes passagers sont assis dans la voiture
    for (const [jid, j] of m.joueurs) {
      if (!j.cible || (j.cible.a ?? 0) >= 22 || aBord.has(jid)) continue;
      if (Math.abs(j.cible.x - c.pos.x) < 30 && Math.abs(j.cible.z - c.pos.z) < 30) pietons.push(j.cible);
    }
    this.dernierObstacle = null;
    this.infractionPrive = null;
    const libre = (x, z, r, y) => {
      const l = V.versLocal(x, z);
      if (l.x < 35.5 && l.z > V.BAIGNADE.z0 - 1 && l.z < V.BAIGNADE.z1 + 1) return false;
      if (V.enMer(l.x, l.z) && col.dansLEau(x, z)) return false;                  // une voiture ne roule pas dans la mer
      if (col.eauVehicule?.(x, z)) return false;                                 // (carte du pays : ni dans la mer, ni dans un lac)
      // les espaces prives (bar, supermarche, banque...) sont interdits aux vehicules : on est arrete a la porte, et c'est une amende
      const prive = V.lieuPrive(l.x, l.z);
      if (prive) { this.infractionPrive = prive; return false; }
      for (const p of pietons) if ((x - p.x) ** 2 + (z - p.z) ** 2 < (r + 0.4) ** 2) { this.dernierObstacle = null; return false; }
      const ok = col.libre(x, z, r, y);
      if (!ok) {
        const d = col.autre(x, z)?.dynamiques?.find((q) => Collisions.touche(q, x, z, r));
        if (d) this.dernierObstacle = d.ref;
      }
      return ok;
    };
    const ph = vo.ph;
    ph.degats = this.vie?.degats?.[vo.type] || 0;
    // en poursuite, la barre de vie du vehicule est celle du serveur (balles, PIT, chocs) ; les pneus creves font tirer la voiture
    const pvServeur = this.action.pours.pvVehicule();
    if (pvServeur !== null) ph.degats = Math.max(ph.degats, 100 - pvServeur);
    ph.pneus = this.action.pours.pneus || 0;
    const avantChoc = ph.choc;
    const bateau = Boolean(MODELES[vo.type].bateau);
    // un aeronef : les immeubles sont des volumes pleins (on les survole, on se pose sur leur toit, on ne les traverse pas)
    let solAir = null; let libreAir = null;
    if (MODELES[vo.type].air) {
      if (performance.now() - (this.tOcc || 0) > 500) { this.tOcc = performance.now(); this.occProches = (this.ville?.occultants || []).filter((o) => o.x1 > ph.x - 90 && o.x0 < ph.x + 90 && o.z1 > ph.z - 90 && o.z0 < ph.z + 90); }
      const occ = this.occProches || [];
      solAir = (x, z, y) => { let hh = 0; for (const o of occ) if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && o.y1 <= y + 0.8 && o.y1 > hh) hh = o.y1; return hh; };
      libreAir = (x, z, r, y) => {
        for (const o of occ) if (x > o.x0 - r * 0.5 && x < o.x1 + r * 0.5 && z > o.z0 - r * 0.5 && z < o.z1 + r * 0.5 && y < o.y1 - 0.4 && y + 1.6 > o.y0) return false;
        return y >= 6 || libre(x, z, r, y);
      };
    }
    // un bateau navigue sur l'eau libre : ni plage, ni ponton, ni ile (voir lib/jeux/ville.js : eauNavigable)
    ph.maj(dt, cmd, solAir || sol, libreAir || (bateau ? (x, z, r) => { const l = V.versLocal(x, z); return (col.eauBateau ? col.eauBateau(x, z, r || 1.2) : V.eauNavigable(l.x, l.z)) && !(col.autre(x, z) || col).dynamiques.some((q) => Collisions.touche(q, x, z, r || 1)); } : libre));
    if (this.infractionPrive && performance.now() - (this.derniereAmende || 0) > 6000) {
      this.derniereAmende = performance.now();
      // PREMIER essai (dans les 3 minutes) : un simple avertissement, sans amende. Avant, un joueur qui sortait une moto devant un commerce, ou qui
      // gardait le doigt sur « Gaz » contre une porte, payait 2 500 F toutes les 6 secondes sans avoir rien compris.
      if (performance.now() - (this.avertiPrive || -1e9) > 180000) {
        this.avertiPrive = performance.now();
        m.ui.banniere("🚫 Interdit aux véhicules", "C’est un lieu privé : recule et gare-toi dehors, puis entre à pied. La prochaine fois : amende.", { duree: 5000 });
      } else {
        m.reseau.envoyer({ t: "vie", action: "amende", lieu: this.infractionPrive.id });
        m.ui.toast("🚫 Interdit aux véhicules", "Garez-vous dehors et entrez à pied. Amende en route…", 2500);
      }
    }
    if (ph.choc > avantChoc + 0.12 && performance.now() - (this.dernierChocEnvoye || 0) > 900) {
      this.dernierChocEnvoye = performance.now();
      m.reseau.envoyer({ t: "vie", action: "voiture-choc", force: Math.min(1, ph.choc), kmh: Math.round(ph.impactKmh || 0), cible: this.dernierObstacle || "" });
    }
    if (ph.choc > avantChoc + 0.12) {
      // trois degres : leger (frottement), moyen, violent (de face a pleine vitesse)
      const degre = ph.choc < 0.3 ? 0 : ph.choc < 0.6 ? 1 : 2;
      m.ui.toast(["💢 Choc léger", "💥 Choc moyen", "💥💥 Choc violent !"][degre], degre ? "Votre voiture est abîmée : le garage la répare." : "", 900);
      if (degre === 2) this.action.pours.ralentir(0.45, 0.55);
      vo.son?.choc(ph.choc);
      this.secousse = Math.max(this.secousse || 0, ph.choc * (degre + 1) * 0.6);
      try { navigator.vibrate?.(degre ? 60 + degre * 60 : 30); } catch { /* sans vibreur */ }
      vibrerManette(0.3 + degre * 0.3, 120 + degre * 100);
    }
    // la carrosserie noircit et se froisse avec les degats
    if (vo.degatsVus !== ph.degats || (ph.degats > 0 && performance.now() - (vo.teinteT || 0) > 3000)) { vo.degatsVus = ph.degats; vo.teinteT = performance.now(); this.teinterVehicule(vo.groupe, ph.degats); }
    const dB = MODELES[vo.type];
    c.pos.x = ph.x + (dB.bateau ? Math.sin(ph.rot) * dB.barre : 0);          // (a la barre : decale du centre du bateau)
    c.pos.z = ph.z + (dB.bateau ? Math.cos(ph.rot) * dB.barre : 0);
    c.rot = ph.rot;
    c.y = ph.y + (dB.bateau ? dB.pont : 0);
    c.vitesse = Math.abs(ph.u);
    const air = MODELES[vo.type].air;
    if (air) {
      animerAeronef(vo.groupe, ph, dt);
      const L = V.ZONE;                                              // on reste au-dessus de la ville : au bord, l'appareil est ramene
      if (ph.x < L.x0 + 4 || ph.x > L.x1 - 4 || ph.z < L.z0 + 4 || ph.z > L.z1 - 4) { ph.x = Math.min(L.x1 - 4, Math.max(L.x0 + 4, ph.x)); ph.z = Math.min(L.z1 - 4, Math.max(L.z0 + 4, ph.z)); ph.vx *= 0.5; ph.vz *= 0.5; if (ph.gaz !== undefined) ph.gaz *= 0.9; }
    }
    if (bateau) {
      animerBateau(vo.groupe, ph, dt);
      // le sillage : de l'ecume derriere (plus large et plus longue a grande vitesse)
      this.sillage = this.sillage || new Sillage(m.scene);
      const L = MODELES[vo.type].longueur;
      if (Math.abs(ph.u) > 1.2 && performance.now() - (this.dernierSillage || 0) > 55) {
        this.dernierSillage = performance.now();
        const k = Math.min(1, Math.abs(ph.u) / MODELES[vo.type].vmax);
        for (const cote of [-0.35, 0.35]) this.sillage.emettre(ph.x - Math.sin(ph.rot) * (L * 0.48) + Math.cos(ph.rot) * cote * L * 0.18, ph.z - Math.cos(ph.rot) * (L * 0.48) - Math.sin(ph.rot) * cote * L * 0.18, k, Math.max(0.8, L / 6));
        if (k > 0.5) this.sillage.emettre(ph.x + Math.sin(ph.rot) * (L * 0.45), ph.z + Math.cos(ph.rot) * (L * 0.45), k * 0.7, 0.7);
      }
    }
    this.sillage?.maj(dt);
    const { roulis, tangage } = air || bateau ? { roulis: 0, tangage: 0 } : animerVehicule(vo.groupe, ph, dt, { nuit: 1 - this.jour, frein: cmd.frein && ph.u > 1 ? 1 : 0 });
    if (!air && !bateau) { m.joueur.groupe.rotation.z = roulis; vo.groupe.rotation.x = tangage; }
    // (pays) le cheval s'essouffle au galop : on le dit au cavalier (une fois par essoufflement)
    if (ph.essouffle !== vo.essouffleVu) { vo.essouffleVu = ph.essouffle; if (ph.essouffle) m.ui.toast("🐎 Votre cheval est essoufflé", "Il trotte le temps de reprendre son souffle.", 3000); }
    if (!air && !bateau && ph.glisse > 0.45 && !ph.enLAir && Math.abs(ph.u) > 4 && !MODELES[vo.type].deuxRoues) {
      for (const cote of [-0.8, 0.8]) this.traces.poser(ph.x - Math.sin(ph.rot) * 1.3 + Math.cos(ph.rot) * cote, ph.y, ph.z - Math.cos(ph.rot) * 1.3 - Math.sin(ph.rot) * cote, ph.rot);
    }
    // la fumee des pneus qui crissent
    this.fumee = this.fumee || new Fumee(m.scene);
    if (!air && !bateau && ph.glisse > 0.5 && !ph.enLAir && Math.abs(ph.u) > 5 && !MODELES[vo.type].deuxRoues && Math.random() < dt * 40) {
      for (const cote of [-0.8, 0.8]) this.fumee.emettre(ph.x - Math.sin(ph.rot) * 1.3 + Math.cos(ph.rot) * cote, ph.y, ph.z - Math.cos(ph.rot) * 1.3 - Math.sin(ph.rot) * cote, -Math.sin(ph.rot) * ph.u * 0.2, -Math.cos(ph.rot) * ph.u * 0.2, 0.9);
    }
    // une voiture abimee fume par le capot ; en panne (100 %), elle ne repart presque plus
    if (Ch.fumeeDe(ph.degats) && !ph.enLAir && Math.random() < dt * (3 + ph.degats * 0.12)) {            // grise des 50, noire des 75
      this.fumee = this.fumee || new Fumee(m.scene);
      this.fumee.emettre(ph.x + Math.sin(ph.rot) * 1.6, ph.y + 1.0, ph.z + Math.cos(ph.rot) * 1.6, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 0.8 + ph.degats * 0.01, Ch.fumeeDe(ph.degats) === 2 ? 0.15 : 0.55);
    }
    if (ph.enPanne && !vo.panneDite) { vo.panneDite = true; m.ui.toast("🔧 Voiture en panne", "Garage ou attendre la réparation.", 4000); } else if (!ph.enPanne) vo.panneDite = false;
    vo.son?.maj(ph, cmd.gaz);
    // la camera suit le cap de la voiture, en prenant un peu d'avance dans les glissades (on voit ou l'on va)
    const glissade = Math.max(-0.5, Math.min(0.5, ph.v / (Math.abs(ph.u) + 4))) * 0.6;
    let d = ph.rot + Math.PI + glissade - c.lacet;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    c.lacet += d * Math.min(1, dt * 3);
    // la distance de la camera de poursuite : selon la vue, la taille du vehicule, et la vitesse (elle recule quand on accelere,
    // avec un leger retard, comme une camera tenue par un ressort)
    const Lv = MODELES[vo.type].longueur; const deux = MODELES[vo.type].deuxRoues;
    const vueP = this.vueVoiture;
    const base = bateau ? 3 + Lv * 0.9 : air ? (MODELES[vo.type].air === "jet" ? 24 : 16) + ph.y * 0.02 + Lv * 0.4
      : vueP === 1 ? (deux ? 3.1 : Math.max(4.1, Lv * 0.95)) : vueP === 2 ? (deux ? 9 : Math.max(11, Lv * 2.6 + 4)) : deux ? 4.5 : Math.max(6.5, Lv * 1.4);
    const elan = Math.max(0, ph.u) * (bateau ? 0.12 : vueP === 1 ? 0.045 : vueP === 2 ? 0.1 : 0.07) + Math.max(0, ph.ax || 0) * 0.06;
    this.distRessort = (this.distRessort ?? base) + (base + elan - (this.distRessort ?? base)) * Math.min(1, dt * 2.5);
    c.distance = this.distRessort;
    // regarder derriere (B, ou le bouton 👀) : la camera de poursuite passe devant le vehicule
    if (this.regardArriere && vueP < 3) { let dd = ph.rot - c.lacet; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); c.lacet += dd * Math.min(1, dt * 10); }
    // la vitesse se sent : le champ de vision s'elargit (un effet de tunnel), et un chaos leger aux tres grandes vitesses
    const vise = 1 - Math.min(0.2, Math.abs(ph.u) * 0.0045) - (this.secousse || 0) * 0.02;
    const cam = m.camera;
    if (Math.abs(cam.zoom - vise) > 0.002) { cam.zoom += (vise - cam.zoom) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
    if (this.secousse > 0.01 || Math.abs(ph.u) > 25) {
      const k = (this.secousse || 0) * 0.35 + Math.max(0, Math.abs(ph.u) - 25) * 0.0018;
      cam.position.x += (Math.random() - 0.5) * k;
      cam.position.y += (Math.random() - 0.5) * k;
      this.secousse = Math.max(0, (this.secousse || 0) - dt * 2.2);
    }
    this.cadran?.maj({ kmh: Math.abs(ph.u) * 3.6, vmax: MODELES[vo.type].vmax * 3.6, rapport: ph.rapport, regime: Math.max(0, Math.min(1, (ph.regime - 900) / 5600)), degats: ph.degats || 0, alt: air ? ph.y : null });
    if (this.elVitesse) {
      const infos = [m.telephone ? null : MODELES[vo.type].nom, air ? `⛰ ${Math.round(ph.y)} m` : null, ph.degats > 0 ? `🔧 état ${100 - ph.degats} %` : null, `${Math.round(Math.abs(ph.u) * 3.6)} km/h${air ? "" : ph.rapport > 0 ? ` · ${ph.rapport}e` : ph.rapport < 0 ? " · R" : ""}`, MODELES[vo.type].saut ? `🚀 ${Math.round(ph.reserve * 100)} %` : null].filter(Boolean);
      this.elVitesse.textContent = infos.join(m.telephone ? "\n" : " · ");
    }
    if (this.vueVoiture >= 3) this.placerCameraVoiture(dt);
    this.fonduVue(dt);
    this.majTaxi();
    // hors de la ville (le bout du pont) : on fait demi-tour
    if (!V.dansZone(c.pos.x, c.pos.z, -2)) { ph.u *= -0.3; }
  }

  // ---------------------------------------------------------------- l'ivresse (effets)
  ivresseActuelle() {
    if (!this.ivresse) return 0;
    return Math.max(0, this.ivresse - ((performance.now() - this.tIvresse) / 60000) * Vie.IVRESSE_BAISSE);
  }

  trouNoir() {
    const m = this.m;
    this.descendre(true);
    const voile = h("div", { class: "fondu-noir noir lent" }, h("p", { texte: "… trou noir …" }));
    m.ui.hud.append(voile);
    setTimeout(() => {
      m.reseau.envoyer({ t: "vie", action: "trou-noir" });
      const L = V.lieu("chu");
      // (dans la ville neuve : l'hopital de la ville neuve le plus proche)
      const eq = this.equivalentIci("chu");
      const p = eq || V.versMonde(L.entree.x, L.entree.z - 3);
      m.quitterPlace();
      m.controles.teleporter(p.x, p.z, Math.PI);
      this.ivresse = 0;
      voile.classList.remove("noir");
      setTimeout(() => voile.remove(), 900);
      m.ui.banniere(`🏥 Réveil au CHU de ${NV()}…`, `Trop bu hier soir ? Les frais d’hôpital : ${f(Vie.FRAIS_CHU)}. L’abus d’alcool est dangereux pour la santé.`, { duree: 9000 });
    }, 3500);
  }

  // ---------------------------------------------------------------- chaque image
  // La derniere place du joueur (a pied, endroit ordinaire), gardee sur l'appareil : au retour dans le jeu (moins de 30 min,
  // meme ville), on la reprend au lieu d'un depart au hasard.
  garderPlace() {
    const m = this.m;
    const c = m.controles;
    if (!c || !this.departFait || this.enTrajet || this.volant || this.enPassager || m.place || c.mode === "nage" || this.action?.enPrison) return;
    const piece = V.dansZone(c.pos.x, c.pos.z) ? null : m.monde?.piece?.(c.pos.x, c.pos.z);
    if (["vip", "prive", "baddies"].includes(piece?.id)) return;
    try { localStorage.setItem("villa-place", JSON.stringify({ x: +c.pos.x.toFixed(2), z: +c.pos.z.toFixed(2), r: +(c.rot || 0).toFixed(2), v: this.villeId, t: Date.now() })); } catch { /* stockage bloque */ }
  }
  dernierePlace() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem("villa-place") || "null"); } catch { return null; }
    if (!p || p.v !== this.villeId || !Number.isFinite(p.x) || !Number.isFinite(p.z) || !(Date.now() - p.t < 30 * 60_000)) return null;
    return { x: p.x, z: p.z, r: Number.isFinite(p.r) ? p.r : 0 };
  }

  maj(dt, t) {
    const m = this.m;
    const c = m.controles;
    const enVille = V.dansZone(c.pos.x, c.pos.z);
    this.tPlace = (this.tPlace || 0) + dt;
    if (this.tPlace > 2) { this.tPlace = 0; this.garderPlace(); }
    if (enVille !== this.enVille && this.ville) this.basculerMonde(enVille);
    if (this.volant) this.piloter(dt);
    if (this.aeroMod) this.aeroMod.maj(dt);
    else if (this.volant && MODELES[this.volant.type]?.air) this.aero().catch(() => {});
    this.action.maj(dt, t);
    this.postes?.maj();
    this.pasDuJoueur(dt);
    this.compagnons?.maj(dt);
    if (enVille) { try { (this.faune ||= new Faune(m)).maj(dt); } catch (e) { this.faune = { maj() {} }; console.warn("faune", e); } }
    this.marqueurs?.maj(c.pos.x, c.pos.z, t, !this.volant && !this.enPassager && !m.place && !c.bloque, this.enVille);
    // on ne traverse plus les autres voitures : celles garees et celles des autres joueurs deviennent des obstacles
    // ... et les autres joueurs : leurs vehicules (toutes tailles, bateaux et aeronefs poses compris) et eux-memes a pied
    const dyn = [];
    const aBord = new Set((this.passagers || []).map((p) => p.id));            // mes passagers sont assis dans ma voiture
    for (const [id, j] of m.joueurs) {
      if (aBord.has(id) || !j.avatar?.groupe) continue;
      const g = j.avatar.groupe.position;
      if (Math.abs(g.x - c.pos.x) > 45 || Math.abs(g.z - c.pos.z) > 45) continue;
      const rot = j.avatar.groupe.rotation.y;
      const a = j.cible?.a ?? 0;
      const type = a === 21 || a === 22 || a >= 27 ? modeleDeCode(a) : null;
      const d = type ? MODELES[type] : null;
      if (!d) { dyn.push({ forme: "cercle", x: g.x, z: g.z, r: 0.3, h: 1.7, ref: `pieton:${id}` }); continue; }
      if (d.air && g.y > 2) continue;                                          // en vol : rien a heurter au sol
      const larg = d.deuxRoues ? 0.8 : d.bateau ? d.rayon * 1.1 : d.air ? d.longueur * 0.5 : d.longueur > 5 ? 2.2 : 2.1;
      const long = d.deuxRoues ? 1.9 : d.longueur + (d.bateau || d.air ? 0 : 0.2);
      const dc = d.bateau ? -d.barre : 0;                                      // un bateau : le pilote est a la barre, pas au centre
      dyn.push({ forme: "rect", x: g.x + Math.sin(rot) * dc, z: g.z + Math.cos(rot) * dc, rot, l: larg, p: long, ref: `joueur:${id}` });
    }
    if (this.ville?.collisions) {
      const dv = dyn.slice();
      for (const [gid, e] of this.garees) if (Number.isFinite(e.x)) dv.push({ forme: "rect", x: e.x, z: e.z, rot: e.rot || 0, l: 2.1, p: 4.6, ref: `garee:${gid}` });
      for (const o of this.action.pours.obstacles()) dv.push(o);
      this.ville.collisions.dynamiques = dv;
    }
    if (m.monde?.collisions) m.monde.collisions.dynamiques = dyn;              // la villa (et son circuit) : on ne traverse personne non plus
    // passager : on reste assis sur la voiture du conducteur
    // On ne descend que si on le demande (E, Echap, bouton) ou si le conducteur s'arrete (message du serveur) ; un
    // conducteur absent un instant (reseau) ne fait pas descendre : seulement apres 8 s sans nouvelles.
    if (this.enPassager) {
      const p = this.enPassager;
      const j = m.joueurs.get(p.de);
      if (!m.place) this.finPassager("Vous êtes descendu·e.");
      else if (!j) {
        p.absentDepuis = p.absentDepuis || t;
        if (t - p.absentDepuis > 8) this.finPassager("Le conducteur est parti.");
      } else {
        p.absentDepuis = 0;
        const g = j.groupe || j.avatar?.groupe;
        const x = g ? g.position.x : j.cible.x;
        const z = g ? g.position.z : j.cible.z;
        const y = g ? g.position.y : (j.cible.y || 0);
        const rot = g ? g.rotation.y : (j.cible.r ?? c.rot);
        // assis sur le siege passager (a droite du conducteur), pas sur ses genoux
        const ckA = this.vehiculesAutres.get(p.de)?.groupe.userData.cockpit;
        const dx = -(ckA?.x || 0.42);
        c.pos.x = x + Math.cos(rot) * dx; c.pos.z = z - Math.sin(rot) * dx; c.rot = rot; c.y = y;
        m.place.y = y + 0.25;
        m.activite = 2;
        // la meme vue que le pilote : la camera de poursuite derriere le vehicule, a la distance de son modele
        const type = modeleDeCode(j.cible.a ?? 0);
        const d = type ? MODELES[type] : null;
        c.tangage = 0.24;
        c.distance = d?.air ? (d.air === "jet" ? 24 : 16) + y * 0.02 : d?.bateau ? 3 + d.longueur * 0.9 : d?.deuxRoues ? 4.5 : Math.max(6.5, (d?.longueur || 4.5) * 1.4);
        let ecart = rot + Math.PI - c.lacet;
        ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
        c.lacet += ecart * Math.min(1, dt * 3);
        // C : la vue de l'interieur, depuis le siege passager
        const tc = c.touches.has("c");
        if (tc && !this.vueToucheP) { this.vueToucheP = true; p.interieur = !p.interieur; m.joueur.groupe.visible = !p.interieur; c.vueLibre = Boolean(p.interieur); }
        else if (!tc) this.vueToucheP = false;
        if (p.interieur && ckA) {
          const cam = m.camera;
          const hx = x + Math.cos(rot) * dx; const hz = z - Math.sin(rot) * dx;
          cam.position.set(hx + Math.sin(rot) * ckA.z, y + ckA.y, hz + Math.cos(rot) * ckA.z);
          cam.lookAt(cam.position.x + Math.sin(rot) * 10, cam.position.y - 0.7, cam.position.z + Math.cos(rot) * 10);
        }
      }
    }
    // les vehicules des autres (velo, voitures de la ville)
    for (const [id, j] of m.joueurs) {
      const a = j.cible?.a;
      const type = a >= 27 ? modeleDeCode(a) : null;
      const deja = this.vehiculesAutres.get(id);
      // sa personnalisation (peinture, neons...) : demandee une fois au serveur, puis gardee
      const cleP = `${id}:${type}`;
      if (type && Lux.personnalisable(type) && !this.persosAutres.has(cleP)) { this.persosAutres.set(cleP, null); m.reseau.envoyer({ t: "vie", action: "perso-de", id, type }); }
      const perso = type ? this.persosAutres.get(cleP) || null : null;
      if (type && (deja?.type !== type || deja.perso !== perso)) {
        this.retirerVehiculeAutre(id);
        const groupe = creerVehicule(type, perso?.peinture || Vie.VEHICULES[type]?.couleur || j.couleur || "#F59E0B", null, perso);
        if (MODELES[type]?.bateau) groupe.position.set(0, -MODELES[type].pont, -MODELES[type].barre);      // le pilote est a la barre, sur le pont
        j.avatar.groupe.add(groupe);
        j.avatar.siege?.(this.siegeDe(groupe, type));
        groupe.userData.quandPret = () => { if (this.vehiculesAutres.get(id)?.groupe === groupe) j.avatar.siege?.(this.siegeDe(groupe, type)); };
        const e = { type, groupe, perso };
        // comme dans les jeux de ville : on peut ouvrir la portiere d'une voiture qui n'est pas condamnee et monter (passager)
        const route = !MODELES[type]?.air && !MODELES[type]?.bateau && type !== "velo";
        if (route) e.inter = m.ajouterInteractif?.(j.cible.x, j.cible.z, j.cible.r || 0, 2.2, 1.6, MODELES[type].longueur || 4.6, `🚗 Monter avec ${j.nom || "ce conducteur"}`, () => m.reseau.envoyer({ t: "vie", action: "passager-monter", a: id }), 3.4);
        this.vehiculesAutres.set(id, e);
      } else if (!type && deja) this.retirerVehiculeAutre(id);
      // la zone pour monter suit la voiture (sauf si l'on conduit soi-meme ou si l'on est deja passager)
      const e = this.vehiculesAutres.get(id);
      if (e?.inter) {
        const g = j.avatar.groupe;
        e.inter.point = { x: g.position.x, z: g.position.z };
        e.inter.zone.position.set(g.position.x, 0.8, g.position.z);
        e.inter.zone.rotation.y = g.rotation.y;
        e.inter.zone.updateMatrixWorld();
        e.inter.portee = this.volant || this.enPassager ? 0.001 : 3.4;
      }
    }
    for (const id of [...this.vehiculesAutres.keys()]) if (!m.joueurs.has(id)) this.retirerVehiculeAutre(id);
    // les roues des autres tournent selon leur vitesse reelle (celle des deux dernieres positions recues), pas a vitesse fixe
    for (const [id, v] of this.vehiculesAutres) {
      const T = m.joueurs.get(id)?.tampon;
      let vit = 0;
      if (T && T.length > 1) {
        const a = T[T.length - 2]; const b = T[T.length - 1]; const dtm = b.t - a.t;
        if (b.v && performance.now() - b.t < 600) vit = Math.hypot(b.v.vx, b.v.vz) * 1000;       // (vitesse annoncee par l'autre, en m/ms)
        else if (dtm > 0 && performance.now() - b.t < 600) vit = Math.hypot(b.x - a.x, b.z - a.z) / (dtm / 1000);
      }
      const sens = v.groupe.userData.retourne ? -1 : 1;
      for (const r of v.groupe.userData.roues || []) r.rotation.x += (Math.min(vit, 90) / 0.34) * dt * sens;
      if (v.groupe.userData.pattes) animerPattes(v.groupe.userData, vit, dt);
    }
    // l'ivresse : la vue tangue et se brouille un peu
    const iv = this.ivresseActuelle();
    const el = m.renderer.domElement;
    if (iv > 15) {
      c.lacet += Math.sin(t * 0.9) * (iv / 100) * 0.35 * dt;
      if (!c.bloque && (Math.hypot(c.joy.x, c.joy.y) > 0.2 || c.touches.size)) m.monde.collisions.deplacer(c.pos, Math.sin(t * 1.3) * (iv / 100) * 0.9 * dt, Math.cos(t * 1.1) * (iv / 100) * 0.9 * dt);
      el.style.filter = `blur(${Math.min(2.2, (iv - 15) / 40).toFixed(2)}px) saturate(${(1 + iv / 200).toFixed(2)}) hue-rotate(${Math.round(Math.sin(t * 0.5) * iv * 0.3)}deg)`;
    } else if (el.style.filter) el.style.filter = "";
    if (!this.ville || !enVille) return;
    // le jour et la nuit (toutes les 2 secondes)
    if (t - (this.dernierCiel || -9) > 2) { this.dernierCiel = t; this.majCiel(); }
    this.ville.ciel.position.copy(m.camera.position);
    this.ville.maj(dt, t);
    if (this.pays) { this.pays.maj(dt, t, m.camera); this.surveillerPorte(dt, t); { const c = m.controles; this.pays.lieux?.maj(t, c.pos.x, c.pos.z, !V.dansVilleSeule(c.pos.x, c.pos.z), !c.pilotage); } }
    // a la nage (ou en pataugeant) : de petits remous d'ecume autour du nageur, sur la vague
    if (!this.volant && (c.mode === "nage" || (c.mode === "marche" && c.y < NIVEAU_EAU - 0.15)) && c.vitesse > 0.4 && performance.now() - (this.dernierRemous || 0) > 140) {
      this.dernierRemous = performance.now();
      this.sillage = this.sillage || new Sillage(m.scene);
      this.sillage.emettre(c.pos.x - Math.sin(c.rot) * 0.5 + (Math.random() - 0.5) * 0.5, c.pos.z - Math.cos(c.rot) * 0.5 + (Math.random() - 0.5) * 0.5, 0.15, 0.55);
    }
    // le radar (le coin de l'ecran) et la fleche vers la destination
    {
      const lc = V.versLocal(c.pos.x, c.pos.z);
      const autres = [];
      for (const j of m.joueurs.values()) if (j.cible) { const q = V.versLocal(j.cible.x, j.cible.z); autres.push({ x: q.x, z: q.z, couleur: j.couleur }); }
      this.radar.maj(t, lc, c.lacet + Math.PI, this.repere, autres);
      if (this.guide.maj(t)) {
        const nom = this.repere?.nom || "";
        this.effacerRepere();
        m.ui.toast(`📍 Vous êtes arrivé : ${nom}`, "", 3000);
      }
      if (t - (this.dernierDecor || -9) > 3) { this.dernierDecor = t; this.majDecor(); }
    }
    this.maisons?.maj(dt, t);
    try { this.garages?.maj(dt, t); } catch (e) { if (!this.erreurGarages) { this.erreurGarages = true; console.warn("garages", e); } }
    this.majTraversee(dt);
    if (t - (this.dernierLate || -9) > 1) { this.dernierLate = t; this.majPorteLate(); }
    this.fumee?.maj(dt);
    this.sonsEtAmbiance(dt, t);
    this.theme?.maj(dt, t, { enVille: this.enVille, camera: m.camera, volant: this.volant });
    try { this.routes?.maj(dt, t, this); } catch (e) { if (!this.erreurRoutes) { this.erreurRoutes = true; console.warn("pluie sur les routes", e); this.routes = null; } }
    // la danse au maquis (mission), la visite de l'Institut Horizon (mission)
    const l = V.versLocal(c.pos.x, c.pos.z);
    const lieu = V.lieuDe(l.x, l.z);
    if (lieu?.id === "alaba" && m.activite >= 10 && m.activite <= 15) {
      this.danse = (this.danse || 0) + dt;
      if (this.danse >= 15) { m.reseau.envoyer({ t: "vie", action: "danse", s: 15 }); this.danse = 0; }
    }
    if (lieu?.id === "esatic" && !this.esaticVu) { this.esaticVu = true; m.reseau.envoyer({ t: "vie", action: "esatic" }); }
    // la musique du maquis s'entend en approchant
    const dAlaba = Math.hypot(l.x - 232, l.z - 265);
    if (dAlaba < 45 && !this.musiqueAlaba) { this.musiqueAlaba = true; m.charger("radio").then((r) => r.ambiance?.(m, true)); }
    else if (dAlaba > 60 && this.musiqueAlaba) { this.musiqueAlaba = false; m.charger("radio").then((r) => r.ambiance?.(m, false)); }
    if (this.musiqueAlaba) m.charger("radio").then((r) => r.volume?.(Math.max(0, 1 - dAlaba / 50)));
  }

  // la PORTE de l'autre ville du pays (dans la campagne) : en y arrivant, a pied ou en voiture, on entre dans l'autre ville par la route nationale
  // (le serveur verifie la position : lib/jeux/voyages.js). Sans voyage deja en cours, une demande toutes les 8 s au plus.
  surveillerPorte(dt, t) {
    const P = this.pays?.porte; const c = this.m.controles;
    if (!P || !c || this.enTrajet || this.m.voyageEnCours) return;
    const d = Math.hypot(c.pos.x - P.x, c.pos.z - P.z);
    if (d > P.rayon * 2.4) { this.porteAnnoncee = false; if (this.boutonPorte) this.boutonPorte.hidden = true; return; }
    const vers = Y.soeurDe(this.villeId);
    // (la nouvelle ville du pays s'explore sur la carte ; l'ANCIENNE ville du pays se prend par un bouton, plus automatiquement : on peut visiter la nouvelle sans en etre emporte)
    if (!this.boutonPorte) {
      const b = document.createElement("button"); b.className = "monde-bouton monde-porte"; b.hidden = true; document.body.append(b); this.boutonPorte = b;
      b.addEventListener("click", () => { const v = Y.soeurDe(this.villeId); if (v && this.m.reseau?.envoyer) this.m.reseau.envoyer({ t: "vie", action: "voy-partir", mode: "route", vers: v }); });
    }
    if (!this.porteAnnoncee) { this.porteAnnoncee = true; this.m.ui.banniere(`🛣️ ${P.ville?.nom || "L’autre ville"}`, "Vous êtes à l’entrée de la nouvelle ville du pays : explorez-la. La route nationale mène aussi à l’ancienne ville (bouton).", { duree: 6000 }); }
    const proche = d <= P.rayon && Boolean(vers);
    this.boutonPorte.hidden = !proche; if (proche) this.boutonPorte.textContent = `🛣️ Route nationale vers ${VV.villeDe(vers)?.nom || "l’ancienne ville"} (ancienne ville)`;
  }

  // On passe de la villa a la ville (ou l'inverse) : ce qu'on dessine, la brume, le ciel, la lumiere.
  basculerMonde(enVille) {
    const m = this.m;
    this.enVille = enVille;
    const v = this.ville;
    v.racine.visible = enVille;
    this.pays?.visible(enVille);
    v.ciel.visible = enVille;
    this.elRadar.hidden = !enVille;
    if (!enVille) { this.ambiance?.fermer(); this.ambianceReelle?.fermer(); this.sonsAutres?.fermer(); }
    this.elCarte.hidden = !enVille;
    this.elEco.hidden = !enVille;
    for (const g of this.garees.values()) g.groupe.visible = enVille;
    this.guide.el.hidden = !enVille || !this.repere;
    if (this.guide.colonne) this.guide.colonne.visible = enVille;
    m.monde.villa.visible = !enVille;
    m.monde.decor.visible = !enVille;
    if (m.course?.decor) m.course.decor.visible = !enVille;
    if (enVille) {
      this.fogVilla = this.fogVilla || m.scene.fog;
      this.fondVilla = this.fondVilla === undefined ? m.scene.background : this.fondVilla;
      m.scene.fog = v.brume;
      m.scene.background = null;
      // (pays) l'accueil du pays : ou l'on est, et ce qu'on y fait (une fois par visite de la page)
      const P = PAYS[profilActif().pays];
      if (P && !this.accueilPays) {
        this.accueilPays = true;
        // ce qu'on fait DANS cette ville (ses roles) puis ce que le pays offre ailleurs (l'autre ville : en train depuis la gare)
        const ICI = { bijouterie: "💎 bijouterie", cheval: "🐎 chevaux à louer", quad: "🏁 piste de quad", moto: "🏍️ piste de moto", stand: "🎯 stand de tir", stand2: "🏹 tir à l’arc", paris: "🏇 paris sur les chevaux" };
        const ici = Object.entries(VV.rolesDe(villeActive())).filter(([r, l]) => l && ICI[r]).map(([r]) => ICI[r]);
        const autre = P.villes.filter((v) => v !== villeActive()).map((v) => VV.villeDe(v).nom).join(", ");
        // (arrivee directement dans la ville neuve : taxi depuis la villa, reprise de place... : c'est elle qu'on accueille, voir accueilVilleNeuve)
        setTimeout(() => !this.dansVilleNeuve() && m.ui.banniere(`${P.emoji} ${NV()} · ${P.nom}`, `Ici : ${ici.join(" · ") || "la ville et ses quartiers"}. Dans le pays : ${P.activites.join(" · ")} (${autre} : tout droit par la route nationale, ou en train depuis la gare).`, { duree: 9000 }), 2500);
      }
      this.majCiel();
    } else {
      m.scene.fog = this.fogVilla || m.scene.fog;
      m.scene.background = this.fondVilla ?? m.scene.background;
      const s = m.monde.soleil;
      s.intensity = 2.2;
      s.color.set("#FFF0DA");
      this.hemi().intensity = 1.6;
      m.ombres?.()?.orienter?.(new Vector3(-0.55, 1.0, 0.7));
      m.renderer.domElement.style.filter = "";
      if (m.camera.far !== 500) { m.camera.far = 500; m.camera.updateProjectionMatrix(); }
    }
    this.m.ui.villeActive?.(enVille);
  }

  hemi() {
    if (!this.lumiereCiel) this.m.scene.traverse((o) => { if (o.isHemisphereLight && !this.lumiereCiel) this.lumiereCiel = o; });
    return this.lumiereCiel || { intensity: 0 };
  }

  // Le ciel selon l'heure de Soléra : soleil (ou lune), couleurs, brume, fenetres et enseignes allumees la nuit.
  majCiel() {
    const m = this.m;
    const v = this.ville;
    const hh = Number.isFinite(this.heureForcee) && this.heureForcee >= 0 && this.heureForcee < 24 ? this.heureForcee : VV.heureLocale(this.villeId);
    const j = VV.lumiere(this.villeId, hh);
    this.jour = j;
    this.heure = hh;
    const angle = ((hh - 6) / 12) * Math.PI;      // 6 h : a l'est, 12 h : au zenith, 18 h : a l'ouest
    const dir = new Vector3(Math.cos(angle), Math.max(0.12, Math.sin(angle)), 0.35).normalize();
    const nuit = 1 - j;
    const dirLumiere = j > 0.02 ? dir : new Vector3(-Math.cos(angle), Math.max(0.3, -Math.sin(angle)), -0.35).normalize();
    const s = m.monde.soleil;
    const aube = j > 0 && j < 1 ? 1 - Math.abs(j - 0.5) * 2 : 0;
    s.intensity = 0.16 + 2.45 * j;
    s.color.set(nuit > 0.9 ? "#9DB6FF" : aube > 0.3 ? "#FFB37A" : "#FFF0DA");
    this.hemi().intensity = 0.1 + 1.5 * j;
    v.flaques.opacity = nuit * 0.42;
    if (m.ombres?.()) m.ombres().orienter?.(dirLumiere);
    else { s.position.copy(dirLumiere).multiplyScalar(60).add(new Vector3(m.controles.pos.x, 0, m.controles.pos.z)); s.target.position.set(m.controles.pos.x, 0, m.controles.pos.z); s.target.updateMatrixWorld(); }
    const haut = new Color("#0B1530").lerp(new Color(aube > 0.3 ? "#5B78B8" : "#3F86D6"), j);
    const bas = new Color("#1B2440").lerp(new Color(aube > 0.3 ? "#F2A66B" : "#CFE3F2"), j);
    this.theme?.ajusterCiel?.({ haut, bas, brume: v.brume, ciel: v.ciel, j, nuit, aube, soleil: s, hemi: this.hemi() });
    const u = v.ciel.material.uniforms;
    u.haut.value.copy(haut);
    u.bas.value.copy(bas);
    u.soleil.value.copy(dir);
    u.nuit.value = nuit;
    v.brume.color.copy(bas);
    if (!m.sousEau && m.scene.fog !== v.brume) m.scene.fog = v.brume;     // (sous l'eau, plongee.js garde sa brume bleue)
    // telephone et vieux appareils : on voit moins loin (la brume cache de toute facon le lointain) et le lointain n'est pas dessine
    const portee = m.telephone || m.qualite === "economie" ? 0.72 : 1;
    const bm = this.theme?.brume ? this.theme.brume() : 1;       // neige, mousson : on voit moins loin
    // la carte du pays : dans la ville la vue reste celle d'avant (memes dessins par image) ; en campagne on voit la route et le relief de plus loin
    let horizon = 1;
    if (this.pays) {
      const c = m.controles.pos; const Z = V.ZONE; const d = Math.hypot(Math.max(Z.x0 - c.x, 0, c.x - Z.x1), Math.max(Z.z0 - c.z, 0, c.z - Z.z1));
      horizon = 1 + ((m.telephone ? 1.5 : 2.2) - 1) * Math.min(1, d / 250);
    }
    v.brume.near = (110 - nuit * 40) * portee * bm * (1 + (horizon - 1) * 0.5);
    v.brume.far = (430 - nuit * 170) * portee * (0.5 + 0.5 * bm) * horizon;
    const loin = v.brume.far + 25;
    if (Math.abs(m.camera.far - loin) > 1) { m.camera.far = loin; m.camera.updateProjectionMatrix(); }
    v.ciel.scale.setScalar((m.camera.far * 0.92) / 470);
    v.nuiter(nuit, aube);
    this.pays?.nuiter(nuit);
    this.maisons?.nuit(nuit);
    v.lampes.color.set(nuit > 0.5 ? "#FFE9A8" : "#5E5A50");
    v.materiaux.lumineux.color?.setScalar?.(1);
    for (const n of v.neons) n.material.color.setScalar(0.55 + nuit * 0.6);
    this.m.ui.heure?.(hh, j);
  }
}

// Le premier obstacle (boite) sur le segment a -> b : la fraction 0..1 (1 : rien).
function premierObstacle(a, b, boites) {
  let meilleur = 1;
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  for (const m of boites) {
    let t0 = 0;
    let t1 = meilleur;
    for (const [ax, min, max] of [["x", m.x0 - 0.3, m.x1 + 0.3], ["y", m.y0 - 0.1, m.y1 + 0.1], ["z", m.z0 - 0.3, m.z1 + 0.3]]) {
      if (Math.abs(d[ax]) < 1e-9) {
        if (a[ax] < min || a[ax] > max) { t0 = 2; break; }
      } else {
        let u0 = (min - a[ax]) / d[ax];
        let u1 = (max - a[ax]) / d[ax];
        if (u0 > u1) [u0, u1] = [u1, u0];
        t0 = Math.max(t0, u0);
        t1 = Math.min(t1, u1);
        if (t0 > t1) break;
      }
    }
    if (t0 <= t1 && t0 < meilleur && t0 > 0.02) meilleur = t0;
  }
  return meilleur;
}

// Inviter chez soi (la maison a deux) : meubles de vie et porte, sans pouvoir construire ni vendre. Seul celui qui y habite invite.
function actionsInvite(moteur, j) {
  const v = moteur.vieVille?.vie;
  const pid = v?.parcelle || v?.location;
  const p = pid && moteur.vieVille?.maisons?.parcelles?.[pid];
  if (!p || (p.id !== moteur.moi.id && p.locataire?.id !== moteur.moi.id) || j.id === p.id || j.id === p.locataire?.id) return [];
  if (p.invites?.some((i) => i.id === j.id)) return [["🚪 Retirer de ma maison", () => moteur.reseau.envoyer({ t: "vie", action: "maison-retirer-invite", cible: j.id }), "Il n’aura plus accès à vos meubles"]];
  return [["🏠 Inviter chez moi", () => moteur.reseau.envoyer({ t: "vie", action: "maison-inviter", cible: j.id }), "Lit, douche, frigo, porte… à deux"]];
}

// La liste des choses a faire avec le joueur le plus proche (completee par principal.js).
export function actionsProches(moteur, j) {
  const vv = moteur.vieVille;
  const v = vv?.vie;
  const ami = v?.amis?.some((a) => a.id === j.id);
  const bloque = v?.bloques?.includes(j.id);
  const admin = j.role === "admin";
  return [
    ami ? ["🤝 Ami", () => moteur.charger("telephone").then((t) => t.ouvrirTelephone(moteur, "amis")), "Voir mes amis"] : ["➕ Ajouter en ami", () => moteur.reseau.envoyer({ t: "vie", action: "ami-demande", a: j.id })],
    ...actionsRelations(moteur, j),
    ...actionsInvite(moteur, j),
    ["📞 Appeler", () => moteur.charger("telephone").then((t) => t.appeler(moteur, j.id, j.nom))],
    ...(moteur.estAdmin ? [["👑 Donner de l’argent", () => {
      const n = Number(prompt(`Combien de F (argent du jeu) donner à ${j.nom} ? (négatif pour retirer)`, "1000"));
      if (n) moteur.reseau.envoyer({ t: "vie", action: "admin-argent", a: j.id, montant: n });
    }, "Récompenser un membre (concours, événement)"]] : []),
    ...(admin ? [] : [[bloque ? "✅ Débloquer" : "🚫 Bloquer", () => {
      if (bloque) moteur.reseau.envoyer({ t: "vie", action: "debloquer", a: j.id });
      else if (confirm(`Bloquer ${j.nom} ? Vous ne recevrez plus ses messages, appels, invitations ni demandes.`)) moteur.reseau.envoyer({ t: "vie", action: "bloquer", a: j.id });
    }, "Ne plus rien recevoir de cette personne"]]),
  ];
}
void CODES_VEHICULES;
void Fog;
