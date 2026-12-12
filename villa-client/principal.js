// La villa de Libertia : point d'entree de la page /villa/.
// Elle relie le monde 3D (monde.js), les deplacements (controles.js), l'interface (interface.js) et le
// serveur temps reel (reseau.js), et range tout ce avec quoi on peut agir (sieges, appareils de sport,
// tables de jeu, bornes, ring, skate, piscine, salon VIP, pavillon prive, espace du Fondateur...).
import { ORDRE_PAYS, paysInfo } from "../lib/jeux/pays.js";
import { VILLES_NEUVES } from "../lib/jeux/cartes/regions.js";
import { nomVilleActive as NV } from "./ville-active.js";
import { grouperLieux } from "./lieux-ville.js";
import { Course } from "./course.js";
import { installerMatricesEconomes } from "./matrices.js";
installerMatricesEconomes();
import { NOM_DU_JEU } from "../lib/jeux/nom.js";
import { ajouterAppareils } from "./salle.js";
import * as Circuit from "../lib/jeux/circuit.js";
import { poserApresPassage, verrouille } from "./passage.js";
import * as BADDIES from "../lib/jeux/baddies.js";
// les espaces fermes ou la discussion reste entre ceux qui y sont (voir le serveur)
const ESPACES_FERMES = ["vip", "prive", "baddies"];
import { BoxGeometry, DirectionalLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from "three";
import { AVATAR_GARDIEN, creerAvatar } from "./avatar.js";
import { Controles } from "./controles.js";
import { h, Interface } from "./interface.js";
import { chargerMonde } from "./monde.js";
import { chargerPersonnages } from "./avatar-modele.js";
import { garderQualite, niveauQualite, ombresSoleil, QUALITES, qualiteChoisie, ultraChoisi } from "./rendu.js";
import { installerGraphisme } from "./graphisme.js";
import { installerSaisie } from "./saisie.js";
import { Reseau } from "./reseau.js";
import { recevoirPosition, interpoler } from "./interpolation.js";
import { Sports } from "./sports.js";
import { appliquerNoms, changerDeVille, lireChoix, nomVilleActive, planActif } from "./ville-active.js";
import { dansZone as dansVille, lieuMaison, versLocal } from "../lib/jeux/ville.js";

const ui = new Interface();
const tmp = new Vector3();
const VISIBLES_MAX = 30; // au-dela, les avatars lointains ne sont pas dessines (telephones)
const moteur = { joueurs: new Map(), t: 0, estAdmin: false, vip: false, invite: false, activite: 0, place: null, pause: false };
// Pour les essais (console, bancs automatiques) : l'etat de la villa est lisible, rien de secret dedans.
window.__villa = moteur;
// la ville choisie (menu ou vol) : Soléra (Afrique) tant qu'on n'a rien choisi ; ses noms de rues et de lieux remplacent ceux du plan
moteur.villeId = lireChoix();
moteur.plan = planActif();                 // le plan de la ville (v1 pour toutes pour l'instant) ; le serveur annonce le sien dans « bienvenue »
appliquerNoms();
const FIGE = new URLSearchParams(location.search).has("fige");

// Une demande au site qui ne repond pas en 15 s est abandonnee (sinon un ecran ou un bouton reste bloque).
async function lireJSON(url, options) {
  const arret = new AbortController();
  const minuteur = setTimeout(() => arret.abort(), 15000);
  try {
    const r = await fetch(url, { credentials: "same-origin", signal: arret.signal, headers: { accept: "application/json", ...(options?.body ? { "content-type": "application/json" } : {}) }, ...options });
    const d = await r.json().catch(() => ({ ok: false, message: "Réponse illisible." }));
    return { statut: r.status, ...d };
  } catch {
    return { statut: 0, ok: false, message: "Pas de connexion pour l’instant." };
  } finally {
    clearTimeout(minuteur);
  }
}
moteur.api = lireJSON;

function webglPossible() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

const modules = {};
const charger = (nom) => {
  const fichiers = {
    defis: () => import("./defis.js"), rubik: () => import("./rubik3d.js"), editeur: () => import("./editeur.js"), ecrans: () => import("./ecrans.js"),
    salons: () => import("./salons.js"), arcade: () => import("./arcade.js"), tp: () => import("./tp_reseau.js"), vip: () => import("./vip.js"),
    admin: () => import("./admin.js"), mime: () => import("./mime.js"), activites: () => import("./activites.js"), musique: () => import("./musique.js"),
    plateaux: () => import("./plateaux.js"), jeux: () => import("./espacejeux.js"), tutoriel: () => import("./tutoriel.js"), baddies: () => import("./baddiesdemande.js"), credits: () => import("./credits.js"),
    vie: () => import("./vieville.js"), epreuves: () => import("./epreuves.js"), telephone: () => import("./telephone.js"), radio: () => import("./radio.js"),
    achats: () => import("./achats.js"), plongee: () => import("./plongee.js"), fiches: () => import("./fiches.js"), restaurant: () => import("./restaurant.js"), villes: () => import("./villes-ui.js"),
  };
  modules[nom] = modules[nom] || fichiers[nom]();
  return modules[nom];
};
moteur.charger = charger;

async function ouvrirModule(nom, arg) {
  try {
    if (nom === "defis") (await charger("defis")).ouvrirDefis(moteur, arg);
    else if (nom === "rubik") (await charger("rubik")).ouvrirRubik(moteur);
    else if (nom === "editeur") (await charger("editeur")).ouvrirEditeur(moteur);
    else if (nom === "realisations") (await charger("ecrans")).ouvrirRealisations(moteur);
    else if (nom === "credits") (await charger("credits")).ouvrirCredits(moteur);
    else if (nom === "classements") (await charger("ecrans")).ouvrirClassements(moteur);
    else if (nom === "auriol") (await charger("ecrans")).ouvrirAuriol(moteur);
    else if (nom === "salon") (await charger("salons")).ouvrirSalon(moteur, arg);
    else if (nom === "arcade") (await charger("arcade")).ouvrirArcade(moteur, arg);
    else if (nom === "tp") (await charger("tp")).ouvrirTP(moteur, arg);
    else if (nom === "vip") (await charger("vip")).ouvrirVIP(moteur);
    else if (nom === "admin") (await charger("admin")).ouvrirAdmin(moteur);
    else if (nom === "mime") (await charger("mime")).ouvrirMime(moteur);
    else if (nom === "jeux") (await charger("jeux")).ouvrirEspaceJeux(moteur, arg);
    else if (nom === "tutoriel") (await charger("tutoriel")).ouvrirTutoriel(moteur);
    else if (nom === "baddies") (await charger("baddies")).ouvrirDemande(moteur);
  } catch (e) {
    console.error(e);
    ui.toast("Impossible d’ouvrir cela pour l’instant.", "Vérifiez votre connexion.");
  }
}
moteur.ouvrirModule = ouvrirModule;

async function demarrer() {
  ui.porte({ texte: "Vérification de votre compte…", progres: 0.04 });
  const moi = await lireJSON("/api/villa/avatar");
  if (moi.statut === 401) {
    ui.porte({ titre: "Bienvenue !", texte: "Entrez avec votre adresse e-mail et un pseudo pour jouer.", progres: 0, actions: [{ texte: "Jouer", href: "/jouer/", plein: true }] });
    return;
  }
  if (!moi.ok) {
    ui.porte({ titre: "Presque !", texte: moi.message || "La villa n’est pas disponible.", progres: 0, actions: [{ texte: "Se connecter", href: "/jouer/", plein: true }] });
    return;
  }
  if (!webglPossible()) {
    ui.porte({ titre: "Navigateur trop ancien", texte: "La villa a besoin de WebGL. Essayez avec Chrome, Edge, Firefox ou Safari à jour.", progres: 0, actions: [{ texte: "Retour à l’accueil", href: "/", plein: true }] });
    return;
  }
  moteur.moi = moi.moi;
  moteur.avatar = moi.avatar;
  moteur.choix = moi.choix;
  moteur.moi.clan = moi.moi.clan || null;       // le clan (L1..M2 : Colibris, Hirondelles, Faucons, Aigles, Condors), donne par le serveur
  moteur.estAdmin = Boolean(moi.moi.bureau);

  // ---------- rendu ----------
  const telephone = matchMedia("(hover: none)").matches || innerWidth < 720;
  // haute (ordinateur) : matieres physiques + post-traitement ; moyenne (telephone) : matieres physiques ;
  // economie : l'ancien rendu (voir rendu.js). Le joueur peut forcer son choix dans l'aide (?).
  const qualite = niveauQualite(telephone);
  const ultra = qualite === "haute" && ultraChoisi();
  const renderer = new WebGLRenderer({ antialias: (devicePixelRatio || 1) < 2, powerPreference: "high-performance" });
  let finesse = Math.min(devicePixelRatio || 1, telephone ? 1.5 : ultra ? 2 : 1.75);
  renderer.setPixelRatio(finesse);
  renderer.outputColorSpace = SRGBColorSpace;
  // « Neutral » (Khronos) : les couleurs moyennes restent celles choisies (un t-shirt jaune reste jaune),
  // seules les fortes lumieres sont adoucies. AgX delavait les tenues des avatars en couleur peau.
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  const conteneur = document.querySelector("#scene");
  conteneur.append(renderer.domElement);
  renderer.domElement.setAttribute("tabindex", "0");
  const scene = new Scene();
  const camera = new PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 500);
  let composition = null;   // le post-traitement (qualite haute), retire si l'appareil peine
  let ombres = null;        // les ombres du soleil en temps reel (qualite haute), idem
  const redimensionner = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    // Telephone tenu en hauteur : 52° de haut ne laissent que 25° de large, un teleobjectif ou l'avatar bouche
    // la vue. On garde ~48° de large (au plus 76° de haut), et l'avatar est centre.
    const a = camera.aspect;
    camera.fov = a >= 1 ? 52 : Math.min(76, Math.max(52, (2 * Math.atan(Math.tan((24 * Math.PI) / 180) / a) * 180) / Math.PI));
    // l'avatar reste AU MILIEU de l'image, quelle que soit la forme du telephone (portrait, paysage, grand ecran)
    if (moteur.controles) moteur.controles.relevement = 0;
    camera.updateProjectionMatrix();
    composition?.taille(innerWidth, innerHeight, finesse);
  };
  redimensionner();
  addEventListener("resize", redimensionner);
  Object.assign(moteur, { renderer, scene, camera, ui, telephone, qualite, ultra });
  moteur.composition = () => composition;
  // le moteur graphique (graphisme.js) : tout ce qui entre dans la scene, maintenant ou plus tard, en profite
  installerSaisie();      // le moteur de saisie (saisie.js) : tous les champs de texte gardent le curseur et passent au-dessus du clavier
  const graphisme = installerGraphisme(moteur);
  moteur.graphisme = graphisme;
  // pour les essais : les effets encore actifs (null = dessin direct, sans post-traitement)
  moteur.effets = () => ({ post: Boolean(composition), occlusion: Boolean(composition?.gtao.enabled), halo: Boolean(composition?.halo.enabled), ombres: Boolean(ombres) });

  ui.porte({ texte: "Construction de la ville…", progres: 0.1 });
  const [monde] = await Promise.all([chargerMonde(renderer, scene, (p) => ui.porte({ progres: 0.1 + p * 0.75 }), qualite), chargerPersonnages()]);
  moteur.monde = monde;
  if (qualite === "haute") {
    // Les effets sont un plus : s'ils ne se chargent pas (morceau introuvable apres une mise a jour, 12/10/2026),
    // la villa s'ouvre sans eux au lieu d'afficher « La porte est coincee ».
    try {
      composition = (await import("./composition.js")).creerComposition(renderer, scene, camera, { ultra });
    } catch (e) {
      console.warn("villa : effets indisponibles, rendu direct", e);
      composition = null;
    }
    ombres = ombresSoleil(renderer, scene, monde.soleil, ultra ? 4096 : 2048);
    redimensionner();
  }
  moteur.ombres = () => ombres;
  // Une lumiere douce qui suit la camera : tout visage tourne vers nous est lisible, meme a contre-jour.
  const face = new DirectionalLight("#FFF6EA", 0.9);
  scene.add(face, face.target);
  moteur.lumiereFace = face;      // (adoucie la nuit par graphisme.js)

  // ---------- mon avatar ----------
  moteur.joueur = creerAvatar(moteur.avatar, { nom: `${moteur.moi.nom} (moi)`, couleur: moteur.estAdmin ? "#FFD24A" : moteur.moi.couleur, badge: moteur.estAdmin ? "Admin" : "", admin: moteur.estAdmin });
  scene.add(moteur.joueur.groupe);

  const controles = new Controles(renderer.domElement, camera, monde, {
    surClicObjet: (i) => approcher(i),
    surSaut: (nom) => { moteur.joueur.geste(nom, moteur.t, 0.8); reseau.envoyer({ t: "geste", geste: nom }); },
  });
  moteur.controles = controles;
  // la manette de jeu : ses boutons
  controles.surAction = () => ui.actionCourante?.();
  controles.surArret = () => { if (moteur.vieVille?.volant) moteur.vieVille.descendre(); else if (moteur.place || moteur.activite) quitterPlace(); else ui.fermerPanneau(); };
  controles.surTelephone = () => moteur.vieVille?.telephone();
  controles.surMenu = () => aide();
  controles.surManette = (nom, ok) => ui.toast(ok ? "🎮 Manette connectée !" : "Manette débranchée.", ok ? "Stick gauche : bouger · stick droit : caméra · A : sauter · X : agir · B : arrêter · Y : téléphone · Menu : aide des commandes" : "", 6000);
  redimensionner();   // le releve de la vue sur telephone (il fallait les commandes)
  if (moteur.estAdmin) { monde.collisions.ouvrir("vip", true); monde.collisions.ouvrir("prive", true); monde.portes.vip?.ouvrir(true); monde.portes.prive?.ouvrir(true); }

  const zoneSkate = (monde.plan.zones || []).find((z) => z.id === "skatepark");
  const dansSkatepark = (p) => !zoneSkate || (p.x >= zoneSkate.x0 - 1.5 && p.x <= zoneSkate.x1 + 1.5 && p.z >= zoneSkate.z0 - 1.5 && p.z <= zoneSkate.z1 + 1.5);

  // ---------- le gardien du hall ----------
  const g = monde.plan.gardien;
  const gardien = creerAvatar(AVATAR_GARDIEN, { nom: "Gardien", couleur: "#FFD479", badge: "Gardien" });
  gardien.groupe.position.set(g.x, 0, g.z);
  gardien.groupe.rotation.y = g.rot;
  scene.add(gardien.groupe);
  moteur.gardien = { avatar: gardien, x: g.x, z: g.z, rotBase: g.rot, dernierSalut: -99, repliques: 0 };

  // ---------- la statue doree, dans l'espace du Fondateur ----------
  const socle = monde.plan.objets.find((o) => o.type === "piedestal");
  if (socle) {
    const statue = creerAvatar(AVATAR_GARDIEN, { nom: "", echelle: 1.15 });
    // de l'or poli : un metal qui reflete le vrai ciel photographie (sans ciel photo, un or plus mat)
    const ciel = scene.background?.isTexture ? scene.background : null;
    const or = ciel
      ? new MeshStandardMaterial({ color: "#F0C04A", metalness: 1, roughness: 0.3, envMap: ciel, envMapIntensity: 1.4 })
      : new MeshStandardMaterial({ color: "#E8B923", metalness: 0.55, roughness: 0.4, emissive: "#4A3300" });
    statue.groupe.traverse((o) => { if (o.isMesh && o.material?.vertexColors) o.material = or; });
    statue.groupe.position.set(socle.x, 0.73, socle.z);
    statue.groupe.rotation.y = Math.PI;
    statue.tag.visible = false;
    scene.add(statue.groupe);
    moteur.statue = statue;
  }

  // ---------- reseau ----------
  const reseau = new Reseau(recevoir, etatReseau);
  moteur.reseau = reseau;
  reseau.ville = moteur.villeId;
  ui.admin = moteur.estAdmin;
  ui.surEffacer = (n) => reseau.envoyer({ t: "admin", action: "effacer", n });

  // ---------- les sports (ballon, basket, ring) : charges tout de suite, le ballon doit etre visible ----------
  moteur.sports = new Sports(moteur);
  // le circuit de Libertia, au-dela du portail sud (voitures et motos)
  monde.collisions.enPlus.push({ x0: Circuit.ZONE.x0 + 1.2, x1: Circuit.ZONE.x1 - 1.2, z0: Circuit.ZONE.z0 + 1.6, z1: Circuit.ZONE.z1 - 1.2 });
  monde.plan.zones = [...(monde.plan.zones || []), { id: "circuit", nom: "Circuit Libertia", x0: Circuit.ZONE.x0, x1: Circuit.ZONE.x1, z0: Circuit.ZONE.z0, z1: Circuit.ZONE.z1 }];
  moteur.course = new Course(moteur);
  ajouterAppareils(moteur, monde);          // rameur, barre de traction, rack a squat

  // ---------- interface ----------
  ui.construire({
    estAdmin: moteur.estAdmin,
    parler: (texte) => {
      reseau.envoyer({ t: "dit", texte });
      moteur.joueur.dire(texte, moteur.t);
      ui.fil({ nom: moteur.moi.nom, texte, couleur: moteur.moi.couleur, role: moteur.estAdmin ? "admin" : "", moi: true });
    },
    parlerPrive: (a, texte) => reseau.envoyer({ t: "mp", a, texte }),
    // signaler un message prive RECU a l'admin (c'est le seul moyen pour l'admin de le voir)
    signaler: (x) => reseau.envoyer({ t: "signaler", n: x.n, de: x.de, nom: x.nom, texte: x.texte, motif: x.motif }),
    // « ici » (40 m autour de soi) ou « clan » (sa promo)
    parlerGroupe: (portee, texte) => {
      reseau.envoyer({ t: "dit", texte, portee });
      moteur.joueur.dire(texte, moteur.t);
    },
    // la discussion de l'espace ferme ou l'on se trouve : le serveur ne la montre qu'a ceux qui y sont
    parlerEspace: (texte) => {
      reseau.envoyer({ t: "dit", texte, espace: true });
      moteur.joueur.dire(texte, moteur.t);
    },
    geste: (nom) => {
      if (nom === "danse" && (moteur.salonAssis || moteur.plateaux?.assis || moteur.place)) quitterPlace();      // (danser assis : on se releve d'abord, sinon la danse reste invisible)
      moteur.joueur.geste(nom, moteur.t, nom === "danse" ? 4 : 2.4);
      reseau.envoyer({ t: "geste", geste: nom });
    },
    poser: (code) => poser(code),
    avatar: () => ouvrirModule("editeur"),
    aide: () => aide(),
    presents: () => presents(),
    lieux: () => lieux(),
    villes: () => charger("villes").then((x) => x.ouvrirVilles(moteur)).catch((e) => { console.error("pays et villes", e); ui.toast("🌍 La liste des villes n’a pas pu s’ouvrir.", "Vérifiez la connexion puis réessayez (ou rechargez la page)."); }),
    musique: async () => ui.musique((await charger("musique")).basculer(moteur)),
    admin: () => ouvrirModule("admin"),
    jeux: () => ouvrirModule("jeux"),
    tutoriel: () => ouvrirModule("tutoriel"),
    sauter: () => controles.sauter(),
    allerCarte: (x, z) => {
      if (moteur.estAdmin) { controles.teleporter(x, z); ui.toast("Téléporté."); }
      else controles.allerVers(x, z);
    },
  });
  ui.elPresents.title = `Qui est à ${nomVilleActive()} ?`;      // (le libelle dit la ville ou l on est, pas toujours « la villa »)
  controles.brancherJoystick(ui.joystick, ui.joyBase, ui.joyBase.firstChild);
  addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, textarea, select") || ui.panneauOuvert || moteur.modeSpecial) return;
    if (e.key.toLowerCase() === "e" && !e.repeat && ui.actionCourante) ui.actionCourante();      // (e.repeat : une touche tenue ne repasse pas la porte)
    if (e.key === "Escape") {
      if (moteur.vieVille?.volant) moteur.vieVille.descendre();
      else if (moteur.sports.concours) moteur.sports.concours.abandonner();
      else if (moteur.place || moteur.activite) quitterPlace();
    }
  });

  enregistrerInteractifs(monde, controles);
  reseau.ouvrir();

  // Les plateaux d'echecs et de dames arrivent juste apres (ils ne bloquent pas l'entree).
  charger("plateaux").then((m) => { moteur.plateaux = new m.Plateaux(moteur); moteur.plateaux.appliquer(moteur.tablesEnAttente || []); });
  charger("ecrans").then((m) => m.dessinerEcrans(moteur));
  charger("activites").then((m) => { moteur.activites = m; });
  // les limites de la carte, sans mur sec (facultatif : s'il ne se charge pas, le mur de collisions.js reste le filet)
  import("./frontiere.js").then((f) => { moteur.frontiere = f.creerFrontiere(moteur); }).catch((e) => console.warn("villa : la frontiere n'a pas pu se charger", e));
  // la vie en ville (argent, besoins, missions, telephone, navette pour Soléra) : juste apres l'entree
  charger("vie").then((v) => {
    moteur.vieVille = new v.VieVille(moteur);
    moteur.actionsProches = (j) => v.actionsProches(moteur, j);
    for (const m of moteur.messagesVie || []) moteur.vieVille.recevoir(m);
    moteur.messagesVie = null;
    // le guide fantome (facultatif : s'il ne se charge pas, le jeu continue sans lui)
    import("./guide.js").then((g) => { moteur.guide = new g.Guide(moteur); }).catch((e) => console.warn("villa : le guide n'a pas pu se charger", e));
  }).catch((e) => console.warn("villa : la vie en ville n'a pas pu se charger", e));
  // une nouvelle version de la ville est en ligne ? (un onglet reste parfois ouvert des heures sur l'ancienne : positions, voitures
  // et boutons n'y marchent plus comme le serveur) : toutes les 3 minutes (et au retour sur l'onglet) on compare ; si la page est ancienne,
  // un petit bandeau « Recharger » s'affiche et RESTE tant qu'on n'a pas recharge (Q2 : l'ancien avis de 18 s disparaissait et on
  // continuait a cliquer sur des boutons qui ne marchaient plus)
  try {
    const maVersion = (document.querySelector('script[src*="/villa/js/principal.js"]')?.src || "").match(/principal\.js\?v=([a-z0-9]+)/)?.[1];
    let propose = false;
    if (maVersion) {
      const verifierVersion = async () => {
        if (propose || document.hidden) return;
        try {
          const page = await (await fetch(location.pathname, { cache: "no-store" })).text();
          const nouvelle = page.match(/principal\.js\?v=([a-z0-9]+)/)?.[1];
          if (nouvelle && nouvelle !== maVersion) { propose = true; ui.avisVersion(); }
        } catch { /* hors ligne : on recompare plus tard */ }
      };
      moteur.verifierVersion = verifierVersion;
      setInterval(verifierVersion, 180000);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) verifierVersion(); });
    }
  } catch { /* sans verification de version, le jeu marche pareil */ }

  ui.porte({ progres: 1 });
  await ui.attendreJouer();      // le bouton Jouer (les robots d'essai entrent tout de suite)
  ui.fermerPorte();
  renderer.domElement.focus({ preventScroll: true });
  // L17 : l'introduction (15 s, passable) se joue sur la scene deja chargee ; l'accueil attend sa fin (jamais de blocage : intro.js a son garde-fou)
  const introFinie = /[?&]intro=0/.test(location.search) || (navigator.webdriver && !/[?&]intro=1/.test(location.search)) ? Promise.resolve() : import("./intro.js").then((m) => m.jouerIntro(moteur, camera)).catch((e) => console.warn("intro", e));
  introFinie.then(() => {
    if (!moi.choisi) setTimeout(() => { ui.toast("Bienvenue dans la villa !", "Commencez par choisir votre avatar.", 4000); ouvrirModule("editeur"); }, 900);
    else ui.toast("Bienvenue dans la villa !", moteur.estAdmin ? "Bonjour président : vos pouvoirs sont en haut à droite." : "Le gardien vous attend dans le hall.", 4000);
  });

  // ---------- boucle ----------
  // (THREE.Clock est deprecie dans three r186 et avertit a chaque lancement : on n'utilise que getDelta, une horloge de quelques lignes suffit)
  const horloge = { t: performance.now(), getDelta() { const n = performance.now(); const d = (n - this.t) / 1000; this.t = n; return d; } };
  let pieceVue = null;
  let masqueParCamera = false;
  let lentes = 0;
  let mesure = 0;
  let images = 0;
  // Limiteur « 30 images/s » (telephone seulement, enclenche tout seul quand l'appareil n'arrive pas a tenir 50) : un 30 stable est plus agreable
  // que 38-50 qui sautent, et le telephone chauffe presque deux fois moins (c'est le rendu qui chauffe, la logique du jeu tourne a plein regime).
  let cap30 = false; let rendus = 0; let tRendu = 0;
  renderer.setAnimationLoop(() => {
    // En pause (villa ouverte ailleurs, pleine, banni) : le voile couvre la scene, on ne la redessine plus
    // (la batterie du telephone et le processeur de l'ordinateur disent merci).
    if (moteur.pause) { horloge.getDelta(); return; }
    const dt = Math.min(0.05, horloge.getDelta()) * (moteur.vieVille?.action?.ralenti || 1);   // (ralenti court a la collision grave)
    moteur.t += dt;
    const t = moteur.t;
    if (moteur.modeSpecial) {          // le Rubik's cube occupe l'ecran
      moteur.modeSpecial.maj(dt, t);
      return;
    }
    // se lever d'une place (ou arreter une activite) des qu'on veut marcher
    const veutBouger = controles.touches.size && [...controles.touches].some((k) => ["z", "q", "s", "d", "w", "a", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k));
    // (passager d'un vehicule : on ne descend que sur demande, jamais en touchant le joystick)
    if ((moteur.place || moteur.activite || moteur.salonAssis) && (veutBouger || Math.hypot(controles.joy.x, controles.joy.y) > 0.3 || controles.chemin) && !moteur.sports.enCombat && !moteur.vieVille?.enPassager) quitterPlace();
    // assis a une table de jeu mais deplace (teleporte, « Aller a », voyage) : l'avatar se releve, il ne reste jamais assis ailleurs
    if (moteur.salonAssis && moteur.salonOu && Math.hypot(controles.pos.x - moteur.salonOu.x, controles.pos.z - moteur.salonOu.z) > 3) leverDeTable();
    if (moteur.plateaux?.assis && moteur.plateaux.assis.o && Math.hypot(controles.pos.x - moteur.plateaux.assis.o.x, controles.pos.z - moteur.plateaux.assis.o.z) > 3) moteur.plateaux.sortir(true, false);
    // les autres d'abord : un passager pose sa camera sur la voiture du conducteur de CETTE image (sinon elle a une image de retard et tremble)
    majAutres(dt, t);
    // un mode carriere (carrieres.js) : partie solo, les autres joueurs (et leurs vehicules, accroches a leur avatar) sont masques
    if (moteur.carriere) for (const j of moteur.joueurs.values()) j.groupe.visible = false;
    moteur.vieVille?.collerPassager?.();
    controles.maj(dt);
    moteur.intro?.maj();                  // L17 : l'introduction pose la camera apres les commandes (intro.js ; sans intro, rien)
    moteur.vieVille?.maj(dt, t);          // la ville : conduite, jour et nuit, ivresse...
    moteur.carriere?.maj(dt, t);          // la mission du mode carriere en cours (carrieres.js)
    moteur.frontiere?.maj(dt);            // le bord de la carte : decor lointain, message, fondu vers un point sur (frontiere.js)
    try { moteur.guide?.maj(dt, t); } catch { /* le guide ne doit jamais gener le jeu */ }
    moteur.epreuveEnCours?.(dt);         // une course de natation ou de velo
    const joueur = moteur.joueur;
    const y = moteur.place ? moteur.place.y : controles.y;
    joueur.groupe.position.set(controles.pos.x, y, controles.pos.z);
    joueur.groupe.rotation.y = controles.rot;
    // caméra collée à un mur : l'avatar s'efface (sinon son dos remplirait l'écran)
    if (controles.camTresPres && !masqueParCamera && joueur.groupe.visible && !moteur.vieVille?.volant && !moteur.vieVille?.enPassager && !moteur.place) { joueur.groupe.visible = false; masqueParCamera = true; }
    else if (masqueParCamera && !controles.camTresPres) { if (!moteur.vieVille?.volant && !moteur.vieVille?.enPassager && !moteur.place) joueur.groupe.visible = true; masqueParCamera = false; }
    const a = codeActivite();
    joueur.activite(a);   // (joueur.avatar = ses couleurs : l'activite doit aller a l'avatar lui-meme)
    if (a === 17) joueur.releve(...poseAllongee(controles.pos.x, controles.pos.z, y));
    joueur.animer(dt, t, a === 0 || a === 1 || a === 7 || a === 23 ? controles.vitesse : 0);
    if (!moteur.pause) reseau.position(controles.pos.x, controles.pos.z, controles.rot, a, y, performance.now());

    collerPassagers();                    // (apres notre propre place : nos passagers sont assis dans NOTRE voiture)
    majGardien(dt, t);
    moteur.statue?.animer(dt, t, 0);
    moteur.plateaux?.maj(dt, t);
    moteur.sports.maj(dt, t);
    moteur.course.maj(dt);
    try { moteur.plongee?.maj(dt, t); } catch (e) { console.error("plongee", e); }
    monde.maj(t, dt, camera);

    face.position.copy(camera.position);
    face.target.position.set(controles.pos.x, 1.2, controles.pos.z);
    // Les etiquettes gardent la meme taille a l'ecran, de pres comme de loin. Sur un telephone en hauteur, on ne
    // se lit pas soi-meme : l'etiquette de son propre avatar s'efface (place gagnee au centre de l'ecran).
    moteur.joueur.tag.visible = !(moteur.telephone && camera.aspect < 0.8);
    for (const tag of [joueur.tag, moteur.gardien.avatar.tag, ...[...moteur.joueurs.values()].filter((j) => j.groupe.visible).map((j) => j.avatar.tag)]) {
      tag.getWorldPosition(tmp);
      const hTag = Math.min(0.42, Math.max(0.12, camera.position.distanceTo(tmp) * 0.042));
      tag.scale.set(hTag * 4.57, hTag, 1);
    }
    const enVille = dansVille(controles.pos.x, controles.pos.z);
    const vv = moteur.vieVille;
    // (dans la carte du pays : le nom de la ville neuve, Port-Akwa, Kedengo..., ou du pays dans la campagne ; pas celui de l'ancienne ville)
    const p = enVille && vv?.ville ? (vv.endroitVilleNeuve?.() || vv.modVille.nomDeLEndroit(vv.ville, controles.pos.x, controles.pos.z)) : monde.piece(controles.pos.x, controles.pos.z);
    if (p?.id !== pieceVue?.id) {
      if (p?.neuve && !(pieceVue?.neuve && pieceVue.nom === p.nom)) vv.accueilVilleNeuve?.(p);
      pieceVue = p;
      ui.piece(p);
      ui.espace(p && (ESPACES_FERMES.includes(p.id) || (p.ville && p.lieu)) ? p : null);
      if (p && !(p.ville && !p.lieu)) ui.toast(p.nom, p.section ? "Asseyez-vous à un poste pour relever les défis de l’atelier." : p.id === "skatepark" && controles.mode !== "skate" ? "Touchez « Prendre un skate » (ou E) pour rouler." : "");
      if (p?.section) charger("ecrans").then((m) => m.ecranAtelier(moteur, p.section));
      modules.musique?.then((m) => m.piece?.(p?.id));
    }
    if (moteur.skate && controles.mode !== "skate") moteur.skate.fermer();
    // le skate reste au skatepark : en sortir (avec 1,5 m de marge), c'est le rendre
    if (controles.mode === "skate" && !controles.enLAir && !dansSkatepark(controles.pos)) {
      charger("activites").then((m) => { if (controles.mode === "skate") { m.skate(moteur); ui.toast("🛹 Skate rendu", "Le skate reste au skatepark."); } });
    }
    const proche = controles.bloque ? null : controles.prochain();
    if (moteur.vieVille?.volant) ui.action("🚪 Descendre du véhicule", () => moteur.vieVille.descendre());
    else if (moteur.vieVille?.enPassager) ui.action("🚪 Descendre", quitterPlace);
    else if (!controles.bloque && (moteur.place || moteur.activite || moteur.salonAssis)) ui.action(texteArret(moteur.activite || 2), quitterPlace);
    else if (!proche && !controles.bloque && (controles.mode === "skate" || pieceVue?.id === "skatepark")) {
      ui.action(controles.mode === "skate" ? "🛹 Descendre du skate" : "🛹 Prendre un skate", () => charger("activites").then((m) => m.skate(moteur)));
    } else ui.action(proche ? proche.libelle : null, proche ? () => agir(proche) : null);
    majProche();
    if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) {
      ui.dessinerCarte(enVille && vv?.carteVille ? vv.carteVille : monde.plan, [...moteur.joueurs.values()].map((j) => ({ x: j.cible.x, z: j.cible.z, couleur: j.couleur, admin: j.role === "admin" })), controles.pos);
    }
    ombres?.suivre(controles.pos.x, controles.pos.z);
    graphisme.avantRendu();
    let dessiner = true;
    if (cap30 && !moteur.apresRendu) { const maintenant = performance.now(); if (maintenant - tRendu < 29) dessiner = false; else tRendu = maintenant; }
    if (dessiner) {
      rendus++;
      if (composition) composition.rendre();
      else renderer.render(scene, camera);
    }
    if (moteur.apresRendu) { const f = moteur.apresRendu; moteur.apresRendu = null; try { f(); } catch (e) { console.warn("photo", e); } }   // l'appareil photo du telephone (tel-camera.js)

    // Si les images tardent : d'abord moins d'effets (occlusion, ombres en temps reel, halo, puis plus de
    // post-traitement du tout), ensuite seulement un dessin un peu moins fin.
    mesure += dt;
    images++;
    if (mesure > 2) {
      const ips = (cap30 ? rendus : images) / mesure;                                  // (avec le limiteur : ce qu'on DESSINE par seconde)
      if (telephone && !cap30 && !FIGE && ips < 50 && ips >= 20) { cap30 = true; console.info("[fluidite] limiteur 30 images/s enclenche (", Math.round(ips), "i/s mesurees )"); }
      lentes = ips < (cap30 ? 26 : 32) && !FIGE ? lentes + 1 : 0;   // ?fige=1 : pour les captures, on ne retire jamais les effets
      const routes = FIGE ? null : moteur.vieVille?.routes;       // la chaussee mouillee : haut -> normal d'abord, normal -> coupe en dernier
      if (lentes >= 2 && routes?.niveau === 2 && routes.baisser()) {
        lentes = 0;
      } else if (lentes >= 2 && (composition || ombres)) {
        if (composition?.gtao.enabled) composition.gtao.enabled = false;
        else if (ombres) { ombres.couper(); ombres = null; }
        else if (composition.halo.enabled) composition.halo.enabled = false;
        else composition = null;
        lentes = 0;
      } else if (lentes >= 2 && routes?.niveau === 1 && routes.baisser()) {
        lentes = 0;
      } else if (lentes >= 2 && finesse > 0.75) {
        finesse = Math.max(0.75, finesse - 0.25);
        renderer.setPixelRatio(finesse);
        redimensionner();
        lentes = 0;
      }
      mesure = 0;
      images = 0;
      rendus = 0;
    }
  });
}

// ---------------------------------------------------------------- ce que fait mon avatar (champ « a »)
function codeActivite() {
  const c = moteur.controles;
  if (moteur.vieVille?.volant) return moteur.vieVille.volant.code;
  if (moteur.vieVille?.volCode) return moteur.vieVille.volCode;             // a bord d'un avion de ligne (aeroport-ui.js)         // en ville : velo (27), voitures (28 a 31)
  if (moteur.codeForce) return moteur.codeForce;
  if (moteur.course?.pilote) return moteur.course.code;
  if (moteur.sports?.enCombat) return moteur.sports.garde ? 16 : 23;          // sur le ring : toujours en garde
  if (moteur.sports?.concours?.boxe) return 23;                                  // entrainement de boxe : en garde
  if (moteur.plateaux?.assis || moteur.salonAssis) return 2;
  if (c.mode === "nage") return 7;
  if (c.mode === "skate") return 8;
  if (moteur.activite) return moteur.activite;
  return c.vitesse > 0.3 ? 1 : 0;
}

function poser(code) {
  if (code !== 2 && (moteur.salonAssis || moteur.plateaux?.assis)) leverDeTable();      // (danser, s'allonger... assis : on se releve d'abord)
  if (code === 17 && moteur.place) {
    if (moteur.activite === 17) return;   // deja allonge (transat, hamac)
    quitterPlace();                       // assis sur un canape : on se leve d'abord, puis on s'allonge par terre
  }
  if (code === 17 && !orienterPourSAllonger()) {
    ui.toast("Pas assez de place ici", "Éloignez-vous un peu des murs et des meubles pour vous allonger.");
    return;
  }
  moteur.activite = code;
  moteur.controles.chemin = null;
  if (code === 17 || code === 2) moteur.joueur.geste("rien", moteur.t, 0.1);
}
moteur.poser = poser;

// S'installer a une place (siege, transat, hamac, appareil de sport) : on y est pose jusqu'a ce qu'on bouge.
function sInstaller(p) {
  const c = moteur.controles;
  // on se relevera la ou l'on etait debout (jamais coince dans le meuble ou l'appareil)
  if (!moteur.place) moteur.sortie = { x: c.pos.x, z: c.pos.z, siege: { x: p.x, z: p.z, portee: 1.2 } };      // (siege : la zone qui redonnerait « S'asseoir »)
  c.pos.x = p.x;
  c.pos.z = p.z;
  c.rot = p.rot;
  c.chemin = null;
  moteur.place = { y: p.y || 0 };
  moteur.activite = p.code;
  ui.toast(p.message || "Installé !", moteur.telephone ? "Le bouton en bas pour arrêter." : "E ou Échap pour arrêter.", 2200);
}
moteur.sInstaller = sInstaller;

// S'allonger pour de vrai. Le plan donne le centre du meuble et « rot » = meuble + demi-tour. Couche, le point du
// joueur est a ses HANCHES (avatar.js : les pieds devant, la tete derriere) :
//  - transat : les hanches au pied du dossier (bout -z du transat), les jambes sur le coussin (0,36 m), le dos contre
//    le dossier incline ;
//  - hamac : les hanches au creux de la toile (0,71 m), dans son sens (axe x du hamac), buste et jambes un peu releves.
function coucher(p) {
  const hamac = (p.y || 0) > 0.6;
  const rotMeuble = p.rot - Math.PI;
  if (hamac) return { x: p.x, z: p.z, rot: rotMeuble + Math.PI / 2, y: 0.71, code: 17, message: "Bercé dans le hamac…" };
  const rot = rotMeuble;
  return { x: p.x - Math.sin(rot) * 0.47, z: p.z - Math.cos(rot) * 0.47, rot, y: 0.36, code: 17, message: "Allongé au soleil. Détendez-vous !" };
}

// La pose d'un avatar allonge (angle du buste, des jambes) d'apres ce qu'il y a sous lui : sa hauteur et sa place
// suffisent, et chaque joueur fait le meme calcul, pour que tous le voient couche de la meme facon.
const POSES_ALLONGE = { transat: [0.88, 0], hamac: [0.3, 0.2], sol: [0.1, 0] };
function poseAllongee(x, z, y) {
  if (y > 0.15) {
    for (const p of moteur.monde.plan.places) {
      if (p.type === "allonge" && Math.hypot(p.x - x, p.z - z) < 1.2) return (p.y || 0) > 0.6 ? POSES_ALLONGE.hamac : POSES_ALLONGE.transat;
    }
  }
  return POSES_ALLONGE.sol;
}

// Par terre, le corps couche prend pres de 2 m (la tete a 1 m derriere les hanches, les pieds a 0,75 m devant) :
// on cherche une direction ou il ne traverse ni mur ni meuble, d'abord celle ou l'on regarde. Faux s'il n'y en a pas.
function orienterPourSAllonger() {
  const c = moteur.controles;
  const col = moteur.monde.collisions;
  for (let k = 0; k < 8; k++) {
    const rot = c.rot + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4);
    const sx = Math.sin(rot);
    const sz = Math.cos(rot);
    let libre = true;
    for (let d = -1.05; d <= 0.76 && libre; d += 0.3) libre = col.libre(c.pos.x + sx * d, c.pos.z + sz * d, 0.2);
    if (libre) { c.rot = rot; return true; }
  }
  return false;
}

// Assis a une table de jeu (Puissance 4, Ludo... ou echiquier) : on se leve pour de vrai (le serveur libere la place, l'avatar se releve)
function leverDeTable() {
  let leve = false;
  if (moteur.salonAssis) { moteur.reseau.envoyer({ t: "salon", salon: moteur.salonAssis, action: "lever" }); moteur.salonAssis = null; moteur.salonOu = null; leve = true; }
  if (moteur.plateaux?.assis) { moteur.plateaux.sortir(true); leve = true; }
  return leve;
}

function quitterPlace() {
  // passager : on descend a cote du vehicule (et le serveur est prevenu), pas a l'endroit ou l'on est monte
  if (moteur.vieVille?.enPassager) {
    if (moteur.controles.y > 1.5) { ui.toast("🛬 Attendez l’atterrissage", "On ne saute pas d’un appareil en vol : le pilote doit se poser.", 2500); return; }
    moteur.vieVille.finPassager("Vous êtes descendu·e.");
    return;
  }
  leverDeTable();
  moteur.seance?.fermer();
  const etaitPose = Boolean(moteur.place);
  moteur.place = null;
  moteur.activite = 0;
  if (etaitPose && moteur.sortie) {
    // on se releve a 2 m au moins hors de la zone du siege, dos au siege, et rien ne se redeclenche 1,5 s (passage.js)
    const s = moteur.sortie; const c = moteur.controles;
    const cap = s.siege ? Math.atan2(s.x - s.siege.x, s.z - s.siege.z) : c.rot;
    poserApresPassage(c, s.x, s.z, Number.isFinite(cap) ? cap : c.rot, s.siege ? [s.siege] : []);
  }
  moteur.sortie = null;
}
moteur.quitterPlace = quitterPlace;

// Ce que dit le bouton pour sortir de chaque activite (E ou Echap).
const ARRETS = { 2: "Se lever", 17: "Se relever", 3: "Arrêter la course", 4: "Poser les haltères", 5: "Arrêter la boxe", 6: "Descendre du vélo", 9: "Finir le yoga", 24: "Lâcher les avirons", 25: "Lâcher la barre", 26: "Reposer la barre", 20: "Arrêter de glisser" };
const texteArret = (a) => (a >= 10 && a <= 15 ? "Arrêter de danser" : ARRETS[a] || "Arrêter");

// Sortie de secours : on arrete tout ce qui retient l'avatar et on le pose sur la place libre la plus proche.
function debloquer() {
  // en prison ou recherche, ce bouton ne sert pas a s'echapper : on le dit
  if (moteur.vieVille?.action?.enPrison) { ui.toast("⛓️ Vous êtes en prison.", "Purgez votre peine : ce bouton ne fait pas sortir."); return; }
  if (moteur.vieVille?.action?.recherche) { ui.toast("🚨 Vous êtes recherché.", "Semez d’abord la police : ce bouton ne sert pas à fuir."); return; }
  moteur.vieVille?.descendre(true);
  moteur.sports.concours?.abandonner?.();
  if (moteur.plateaux?.assis || moteur.plateaux?.regarde) moteur.plateaux.sortir(true);   // la vue de l'echiquier aussi
  quitterPlace();
  const c = moteur.controles;
  c.bloque = false;
  moteur.duo = null;
  moteur.sports.finPlongeon?.();
  c.chemin = null;
  c.enLAir = false;
  c.vy = 0;
  c.y = 0;
  // le sol libre le plus proche, relie au reste de la ville (jamais une poche d'arbres), dans le monde ou l'on est
  const de = { x: c.pos.x, z: c.pos.z };
  const sortie = moteur.monde.collisions.pointDeSortie(de.x, de.z);
  c.teleporter(sortie.x, sortie.z);
  ui.toast("Vous voilà libre !", `Déposé à ${Math.round(Math.hypot(sortie.x - de.x, sortie.z - de.z))} m. Si besoin, « Aller à… » vous emmène ailleurs.`);
}
moteur.debloquer = debloquer;

// ---------------------------------------------------------------- les autres membres
function ajouterJoueur(j) {
  if (j.id === moteur.moi.id) return;
  if (j.x >= 19000 || j.z >= 19000) return;      // dans le MONDE d'un pays (region eloignee de cette salle) : pas dans la ville
  retirerJoueur(j.id);
  const admin = j.role === "admin";
  const avatar = creerAvatar(j.avatar, { nom: `${moteur.relIcones?.[j.id] ? `${j.nom} ${moteur.relIcones[j.id]}` : j.nom}${moteur.titresCarriere?.[j.id] ? ` · ${moteur.titresCarriere[j.id]}` : ""}`, couleur: admin ? "#FFD24A" : j.couleur, badge: admin ? "Admin" : j.role === "bureau" ? "Bureau" : "", admin });
  avatar.groupe.position.set(j.x, j.y || 0, j.z);
  avatar.groupe.rotation.y = j.r || 0;
  avatar.chasuble(moteur.sports?.couleurEquipe(j.id) || null);     // son equipe de foot
  moteur.scene.add(avatar.groupe);
  moteur.joueurs.set(j.id, { id: j.id, nom: j.nom, couleur: j.couleur, role: j.role, clan: j.clan, avatar, groupe: avatar.groupe, cible: { x: j.x, z: j.z, r: j.r || 0, a: j.a || 0, y: j.y || 0 } });
  ui.presents(moteur.joueurs.size + 1);
}

function retirerJoueur(id) {
  const j = moteur.joueurs.get(id);
  if (!j) return;
  moteur.scene.remove(j.groupe);
  j.avatar.liberer();
  moteur.joueurs.delete(id);
  ui.presents(moteur.joueurs.size + 1);
}

// ---- mouvements des autres : un petit tampon des dernieres positions recues (le rejeu est dans interpolation.js)
let triVisibles = 0;
function majAutres(dt, t) {
  const c = moteur.controles;
  // on ne dessine que les VISIBLES_MAX plus proches (recalcule 2 fois par seconde)
  if (t - triVisibles > 0.5) {
    triVisibles = t;
    const tous = [...moteur.joueurs.values()];
    tous.sort((a, b) => ((a.cible.x - c.pos.x) ** 2 + (a.cible.z - c.pos.z) ** 2) - ((b.cible.x - c.pos.x) ** 2 + (b.cible.z - c.pos.z) ** 2));
    // les 6 plus proches gardent la tete detaillee (~6 000 triangles) ; les autres une tete reduite (~1 500)
    tous.forEach((j, i) => { j.groupe.visible = i < VISIBLES_MAX || j.role === "admin"; j.avatar?.detail?.(i < 6 ? 0 : 1); });
  }
  // les positions recues sont rejouees avec un leger retard, en glissant de l'une a la suivante : un mouvement
  // regulier, sans a-coups, quelle que soit la cadence du reseau
  const maintenant = performance.now();
  moteur.tImage = maintenant;               // l'instant rejoue a cette image (lu par le banc de fluidite)
  const k = 1 - Math.exp(-dt * 12);
  for (const autre of moteur.joueurs.values()) {
    const g = autre.groupe;
    const ax = g.position.x;
    const az = g.position.z;
    if (!(autre.fige > maintenant)) interpoler(autre, maintenant, moteur.reseau?.rtt || 0, dt);
    // teleporte (convocation, « Aller a ») : on ne le fait pas glisser a travers les murs
    if (Math.hypot(autre.cible.x - ax, autre.cible.z - az) > 40) g.position.set(autre.cible.x, autre.cible.y, autre.cible.z);
    if (autre.fige > maintenant) {
      // un calin, une bise... : l'avatar marche (a allure normale) jusqu'a la place ou le geste l'attend
      const dx = autre.cible.x - ax;
      const dz = autre.cible.z - az;
      const d = Math.hypot(dx, dz);
      const pas = Math.min(d, 3.9 * dt);
      if (d > 0.001) { g.position.x += (dx / d) * pas; g.position.z += (dz / d) * pas; }
    } else {
      g.position.x = autre.cible.x;
      g.position.z = autre.cible.z;
    }
    g.position.y += (autre.cible.y - g.position.y) * k;
    let d = autre.cible.r - g.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    g.rotation.y += d * Math.min(1, dt * (autre.cible.a >= 21 ? 30 : 14));     // (au volant, le cap est deja prevu : presque pas de lissage)
    if (!g.visible) continue;
    const vBrute = Math.hypot(g.position.x - ax, g.position.z - az) / Math.max(dt, 0.001);
    autre.vLisse = (autre.vLisse || 0) + (Math.min(12, vBrute) - (autre.vLisse || 0)) * Math.min(1, dt * 8);
    const v = autre.vLisse;
    const a = autre.cible.a;
    autre.avatar.activite?.(a);
    if (a === 17) autre.avatar.releve?.(...poseAllongee(g.position.x, g.position.z, g.position.y));
    autre.avatar.animer(dt, t, a === 1 ? Math.max(v, 1.2) : a === 0 ? v * 0.5 : a === 7 || a === 23 ? v : 0);
  }
}

// Un passager est assis dans la voiture de son conducteur : on le pose exactement sur la voiture telle qu'on la VOIT
// (ses propres positions arrivent par un autre chemin, avec un autre retard : il flotterait a cote de la voiture).
function collerPassagers() {
  for (const autre of moteur.joueurs.values()) {
    if (!autre.conducteur) continue;
    const v = autre.conducteur === moteur.moi.id ? moteur.joueur.groupe : moteur.joueurs.get(autre.conducteur)?.groupe;
    if (!v) continue;
    autre.groupe.position.x = v.position.x;
    autre.groupe.position.z = v.position.z;
    autre.groupe.rotation.y = v.rotation.y;
  }
}

// L'espace jeux a change : le compteur de 🎮, le panneau s'il est ouvert, les boutons « Appeler » des tables.
function majAppels() {
  const attente = (moteur.appels || []).filter((a) => !a.moi && !a.repondu);
  ui.majJeux(attente.length, attente.some((a) => a.pourMoi));
  moteur.espaceJeux?.dessiner();
  moteur.plateaux?.majHud?.();
  const salon = [...(moteur.salons?.values() || [])].find((s) => s.places?.some((p) => p?.id === moteur.moi.id));
  if (salon) modules.salons?.then((s) => s.majSalon(moteur, salon));
}

// Les propositions qu'on a envoyees (câlin, check...) : sans reponse en 60 s, on le dit, au lieu de les laisser disparaitre en silence.
const NOMS_PROPOSITIONS = { calin: "un câlin", check: "un check", poignee: "une poignée de main", bise: "une bise" };
const propositions = new Map();
function finProposition(a, type) {
  clearTimeout(propositions.get(`${a}:${type}`));
  propositions.delete(`${a}:${type}`);
}
function suivreProposition(a, nom, type) {
  finProposition(a, type);
  propositions.set(`${a}:${type}`, setTimeout(() => {
    propositions.delete(`${a}:${type}`);
    ui.toast("Proposition expirée", `${nom} n’a pas répondu à temps (${NOMS_PROPOSITIONS[type] || "geste"}).`);
  }, 60000));
}

// Le joueur le plus proche (2,5 m) : message prive, jouer ensemble, calin, check, poignee de main, bise, gifle.
function majProche() {
  const c = moteur.controles;
  let meilleur = null;
  for (const j of moteur.joueurs.values()) {
    const d = Math.hypot(j.cible.x - c.pos.x, j.cible.z - c.pos.z);
    if (d < 2.5 && (!meilleur || d < meilleur.d)) meilleur = { j, d };
  }
  if (!meilleur || ui.panneauOuvert || moteur.sports.enCombat || moteur.modeSpecial) { ui.proche(null); return; }
  const j = meilleur.j;
  const envoyer = (type) => { moteur.reseau.envoyer({ t: "interaction", a: j.id, type }); if (type !== "gifle") { ui.toast(`Demande envoyée à ${j.nom}.`, "Elle reste valable 60 s."); suivreProposition(j.id, j.nom, type); } };
  ui.proche(j, [
    ["💬 Message privé", () => ui.ouvrirConversation(j.id, j.nom, j.couleur)],
    ["🎮 Inviter à jouer", () => ouvrirModule("jeux", { avec: j })],
    ...(moteur.actionsProches?.(j) || []),
    ["🤗 Câlin", () => envoyer("calin")],
    ["🙌 Check", () => envoyer("check")],
    ["🤝 Poignée de main", () => envoyer("poignee")],
    ["😘 Bise", () => envoyer("bise")],
    ["💥 Gifle", () => envoyer("gifle"), "Pour rire !"],
  ]);
}

// Deux avatars se tournent l'un vers l'autre et jouent le geste.
// Les gestes a deux sont physiques : celui qui propose rejoint l'autre et s'arrete a la bonne distance
// (torse contre torse pour un calin, a bout de bras pour une poignee de main), face a face ; puis les deux
// avatars jouent le geste ensemble. Chacun deplace SON avatar ; les autres, on les place nous-memes.
const DUO = {
  calin: { distance: 0.44, duree: 3.2 },
  bise: { distance: 0.46, duree: 2.6 },
  poignee: { distance: 0.76, duree: 2.2 },
  check: { distance: 0.8, duree: 1.6 },
  gifle: { distance: 0.7, duree: 1.4 },
};

function acteur(id) {
  if (id === moteur.moi.id) return { groupe: moteur.joueur.groupe, avatar: moteur.joueur, moi: true };
  const j = moteur.joueurs.get(id);
  return j ? { groupe: j.groupe, avatar: j.avatar, joueur: j } : null;
}

function jouerInteraction(de, a, type) {
  const A = acteur(de);
  const B = acteur(a);
  const d = DUO[type];
  if (!A || !B || !d) return;
  const pa = A.groupe.position;
  const pb = B.groupe.position;
  const ecart = Math.hypot(pa.x - pb.x, pa.z - pb.z) || 1;
  const ux = (pa.x - pb.x) / ecart;
  const uz = (pa.z - pb.z) / ecart;
  const arrivee = { x: pb.x + ux * d.distance, z: pb.z + uz * d.distance };
  const versB = Math.atan2(-ux, -uz);                         // A regarde B…
  const versA = versB + Math.PI;                               // … et B regarde A
  const approche = Math.max(0.15, (ecart - d.distance) / (3.4 * 1.15));
  const c = moteur.controles;
  const duo = { fin: 0 };
  moteur.duo = duo;
  // on ne bouge plus pendant le geste (quelques secondes au plus ; « Je suis coince » libere aussi)
  const bloquer = (ms) => {
    c.bloque = true;
    duo.fin = performance.now() + ms;
    setTimeout(() => { if (moteur.duo === duo) { c.bloque = false; moteur.duo = null; } }, ms);
  };
  if (A.moi) {
    c.chemin = [arrivee];
    c.arrivee = () => { c.rot = versB; };
    setTimeout(() => { c.rot = versB; bloquer(d.duree * 1000); }, approche * 1000);
  } else {
    Object.assign(A.joueur.cible, { x: arrivee.x, z: arrivee.z, r: versB });     // il vient vers nous tout de suite
    A.joueur.fige = performance.now() + (approche + d.duree) * 1000 + 300;
  }
  if (B.moi) {
    c.rot = versA;
    bloquer((approche + d.duree) * 1000);
  } else {
    B.joueur.cible.r = versA;
    B.joueur.fige = performance.now() + (approche + d.duree) * 1000 + 300;
  }
  setTimeout(() => {
    // au moment du geste, chacun est a sa place (pour les avatars des autres, on corrige l'ecart du reseau)
    if (A.joueur) Object.assign(A.joueur.cible, { x: arrivee.x, z: arrivee.z, r: versB });
    if (B.joueur) B.joueur.cible.r = versA;
    A.avatar.geste(type, moteur.t, d.duree, { role: 0 });
    B.avatar.geste(type === "gifle" ? "gifle-recue" : type, moteur.t, d.duree, { role: 1 });
  }, approche * 1000);
}

// Duree de chaque geste vu chez les autres (le meme rythme que chez celui qui le fait).
const DUREES_GESTES = { swing: 0.45, smash: 0.5, tacle: 0.8, tete: 0.6, feinte: 0.45, celebre: 2.2, dunk: 0.9, contre: 0.7, crossover: 0.5, danse: 4, poing: 0.7, pied: 0.7, saut: 0.7, ollie: 0.7, kickflip: 0.42, shoveit: 0.42, grab: 0.9, grind: 1.5, chute: 1, boire: 4.5, manger: 2.2 };

function recevoir(m) {
  const t = moteur.t;
  const c = moteur.controles;
  switch (m.t) {
    case "voyage":
      // le serveur a vendu le billet : on rejoint la salle de la ville choisie (la page se recharge, memoire propre)
      ui.toast({ bateau: `🚢 Traversée vers ${m.nom || "la ville"}…`, voiture: `🚗 En route vers ${m.nom || "la ville"}…`, train: `🚆 En route vers ${m.nom || "la ville"}…`, route: `🛣️ Route nationale : ${m.nom || "la ville"} en vue…` }[m.mode] || `✈️ Vol vers ${m.nom || "la ville"}…`, { bateau: "Bon voyage !", voiture: "Bonne route !", train: "Bon voyage !", route: "Bonne route !" }[m.mode] || "Attachez votre ceinture !", 2500);
      setTimeout(() => changerDeVille(m.ville), m.mode === "route" ? 400 : 1800);
      break;
    case "bienvenue": {
      if (m.plan && m.plan !== moteur.plan.id) console.warn(`plan different : serveur ${m.plan}, navigateur ${moteur.plan.id}`);   // une version du navigateur en retard sur le serveur
      ui.retirerVoile();
      moteur.pause = false;
      // retour de la page de paiement (achat de monnaie du jeu) : on suit la confirmation une fois
      if (!moteur.achatSuivi && new URLSearchParams(location.search).has("achat")) { moteur.achatSuivi = true; charger("achats").then((x) => x.suivreRetour(moteur)); }
      if (reglages().sansGifles) moteur.reseau.envoyer({ t: "reglage", sansGifles: true });   // le serveur l'oublie a chaque connexion
      for (const id of [...moteur.joueurs.keys()]) retirerJoueur(id);
      for (const j of m.joueurs) ajouterJoueur(j);
      ui.presents(m.joueurs.length);
      moteur.vip = Boolean(m.vip);
      moteur.invite = Boolean(m.invite);
      moteur.monde.collisions.ouvrir("vip", moteur.vip);
      moteur.monde.collisions.ouvrir("prive", moteur.invite);
      moteur.monde.portes.vip?.ouvrir(moteur.vip);
      moteur.monde.portes.prive?.ouvrir(moteur.invite);
      moteur.baddies = Boolean(m.baddies);
      moteur.monde.collisions.ouvrir("baddies", moteur.baddies);
      moteur.monde.portes.baddies?.ouvrir(moteur.baddies);
      // premiere entree : on reprend la place gardee par le serveur (changement d'appareil)
      if (!moteur.dejaEntre) {
        moteur.dejaEntre = true;
        if (Math.hypot(m.x - c.pos.x, m.z - c.pos.z) > 1) {
          if (dansVille(m.x, m.z)) {
            // la place gardee est en ville (ancienne ville ou carte du pays) : elles ne sont construites qu'a la demande ; on les prepare
            // AVANT de placer le joueur (sinon il atterrit dans le vide, ou la villa le garde au point de depart), sous un fondu noir
            const x = m.x; const z = m.z; const r = m.r;
            moteur.repriseEnCours = (async () => {
              for (let i = 0; i < 600 && !moteur.vieVille; i++) await new Promise((ok) => setTimeout(ok, 100));      // (le module de la vie charge juste apres l'entree)
              if (moteur.vieVille) await moteur.vieVille.reprendre(x, z, r);
              else c.teleporter(x, z, r);
            })().catch((e) => console.error("reprise de la place", e));
          } else c.teleporter(m.x, m.z, m.r);
        }
        for (const d of (m.historique || []).slice(-8)) ui.fil({ nom: d.nom, texte: d.texte, couleur: d.couleur, role: d.role, n: d.n, ancien: true });
        // premiere visite sur cet appareil : le tutoriel rapide
        let tutoVu = true;
        try { tutoVu = Boolean(localStorage.getItem("villa-tuto-vu")); } catch { /* stockage indisponible : on ne l'impose pas */ }
        if (!tutoVu) {
          // apres l'ecran de lancement (le joueur n'a peut-etre pas encore touche Jouer)
          const lancer = () => { if (document.getElementById("porte")) setTimeout(lancer, 500); else if (!ui.panneauOuvert) ouvrirModule("tutoriel"); };
          setTimeout(lancer, 1800);
        }
      }
      moteur.appels = m.appels || [];
      majAppels();
      if (moteur.plateaux) moteur.plateaux.appliquer(m.tables); else moteur.tablesEnAttente = m.tables;
      moteur.salons = new Map((m.salons || []).map((s) => [s.id, s]));
      moteur.sports.ring(m.ring);
      moteur.sports.ballon(m.ballon);
      moteur.sports.etatFoot(m.foot);
      moteur.sports.rq.recevoirTout(m.rally);
      moteur.sports.basketMatch.recevoir(m.basket);
      if (m.ville) {
        moteur.sports.ballon(m.ville.ballon, { s: "ville" });
        moteur.sports.etatFoot(m.ville.foot, { s: "ville" });
        moteur.sports.basketVille.recevoir(m.ville.basket);
      }
      moteur.course.recevoir(m.course);
      moteur.mime = m.mime;
      if (m.muet) ui.toast("L’admin vous a mis en pause de discussion.", `Jusqu’à ${new Date(m.muet).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.`);
      break;
    }
    case "arrive":
      ajouterJoueur(m.joueur);
      if (m.admin) {
        ui.banniere(`👑 ${m.joueur.nom}, l’admin, vient d’entrer dans la villa !`, "Le fondateur est parmi nous.", { dore: true, duree: 8000 });
        moteur.gardien.avatar.dire("Le président est arrivé ! Bienvenue, Fondateur !", t, 6);
        moteur.gardien.avatar.geste("applaudit", t, 3);
      }
      ui.fil({ systeme: true, texte: `${m.joueur.nom} entre dans la villa.` });
      break;
    case "part": {
      const j = moteur.joueurs.get(m.id);
      if (j) ui.fil({ systeme: true, texte: `${j.nom} est parti.` });
      retirerJoueur(m.id);
      break;
    }
    case "pos":
      for (const [id, x, z, r, a, y, ts, vx, vz, ping, cond] of m.l) {
        const j = moteur.joueurs.get(id);
        if (!j) continue;
        recevoirPosition(j, x, z, r, a, y, performance.now(), ts, vx, vz, ping);
        if (ts !== undefined) j.conducteur = cond || 0;      // (passager : l'id de son conducteur)
      }
      break;
    case "dit": {
      if (m.id === moteur.moi.id) break;
      moteur.joueurs.get(m.id)?.avatar.dire(m.texte, t);
      ui.fil({ nom: m.nom, texte: m.texte, couleur: m.couleur, role: m.role, n: m.n });
      break;
    }
    case "dit-espace": {
      if (m.id !== moteur.moi.id) moteur.joueurs.get(m.id)?.avatar.dire(m.texte, t);
      ui.filEspace({ nom: m.nom, texte: m.texte, couleur: m.couleur, role: m.role, moi: m.id === moteur.moi.id });
      break;
    }
    case "efface":
      ui.effacer(m.n, m.tout);
      break;
    // les messages prives signales par ceux qui les ont recus (l'admin ne lit aucun message prive)
    case "signalement-nouveau":
    case "admin-signalements":
      if (moteur.estAdmin) charger("admin").then((a) => a.signalements?.(moteur, m));
      break;
    // ---- l'espace jeux : les appels a jouer
    case "appels":
      moteur.appels = m.liste || [];
      majAppels();
      break;
    case "appel-invitation":
      // jamais deux fois la meme invitation (meme numero d'appel) : une seule notification
      if (moteur.invitesVues?.has(m.appel.id)) break;
      (moteur.invitesVues = moteur.invitesVues || new Set()).add(m.appel.id);
      ui.notifier(`🎮 ${m.appel.de.nom} vous invite : ${m.appel.nom}`, "Acceptez ou refusez dans l’espace jeux.", "Voir", () => ouvrirModule("jeux"));
      break;
    case "appel-ok":
      ui.toast("📣 C’est envoyé !", m.message, 3500);
      break;
    case "appel-go":
      charger("jeux").then((j) => j.rejoindre(moteur, m.appel));
      break;
    case "appel-reponse":
      if (m.oui) {
        ui.toast(`🎮 ${m.nom} a accepté !`, `${m.appel.nom} : on se retrouve à la partie.`, 4500);
        charger("jeux").then((j) => j.rejoindre(moteur, m.appel, { createur: true }));
      } else {
        ui.toast(`${m.nom} ne peut pas jouer maintenant`, "Jouez seul, ou appelez quelqu’un d’autre depuis l’espace jeux 🎮.", 4500);
      }
      break;
    case "serpent":
      modules.arcade?.then((a) => a.recevoirSerpent(moteur, m));
      break;
    case "appel-annule":
      ui.toast("Partie annulée", `${m.appel.de.nom} a annulé son appel (${m.appel.nom}).`, 4000);
      break;
    case "mp": {
      const moi = m.de === moteur.moi.id;
      // hors de vue, ui.prive() previent vraiment (notification « Répondre », son, vibration, compteur rouge)
      ui.prive({ avec: moi ? m.a : m.de, nom: moi ? m.anom : m.nom, couleur: m.couleur, texte: m.texte, moi, n: m.n });
      break;
    }
    case "geste":
      moteur.joueurs.get(m.id)?.avatar.geste(m.geste, t, DUREES_GESTES[m.geste] || 2.4);
      break;
    case "interaction-demande": {
      const noms = { calin: "un câlin", check: "un check", poignee: "une poignée de main", bise: "une bise" };
      ui.demande(`${m.nom} vous propose ${noms[m.type] || "un geste"}.`,
        () => moteur.reseau.envoyer({ t: "interaction", a: m.de, type: m.type, reponse: true }),
        () => { moteur.reseau.envoyer({ t: "interaction", a: m.de, type: m.type, reponse: false }); ui.toast("Proposition refusée", `Vous avez refusé ${noms[m.type] || "le geste"} de ${m.nom}.`); },
        { duree: 60000, cle: `geste:${m.de}:${m.type}`, surExpiration: () => ui.toast("Proposition expirée", `${m.nom} vous proposait ${noms[m.type] || "un geste"} : plus de réponse possible.`) });
      break;
    }
    case "interaction":
      finProposition(m.de === moteur.moi.id ? m.a : m.de, m.type);
      jouerInteraction(m.de, m.a, m.type);
      break;
    case "interaction-refus":
      finProposition(m.de, m.type);
      ui.toast("Proposition refusée", `${m.nom} a refusé, cette fois.`);
      break;
    case "interaction-expire":
      finProposition(m.de, m.type);
      ui.toast("Proposition expirée", m.texte || `${m.nom} n’a pas répondu à temps.`);
      break;
    case "avatar": {
      // (garde-robe) le serveur renvoie MON avatar quand il a retire une piece que je ne possede pas
      if (m.id === moteur.moi.id) { moteur.avatar = { ...m.avatar, ...(moteur.avatar?.tenues ? { tenues: moteur.avatar.tenues } : {}) }; import("./garderobe.js").then((g) => g.reappliquer(moteur)).catch(() => {}); break; }
      const j = moteur.joueurs.get(m.id);
      if (j) ajouterJoueur({ id: j.id, nom: j.nom, couleur: j.couleur, role: j.role, clan: j.clan, avatar: m.avatar, x: j.cible.x, z: j.cible.z, r: j.cible.r, a: j.cible.a, y: j.cible.y });
      break;
    }
    case "table":
      if (moteur.plateaux) moteur.plateaux.appliquer([m.table]);
      else moteur.tablesEnAttente = [...(moteur.tablesEnAttente || []).filter((x) => x.id !== m.table.id), m.table];
      break;
    case "salon":
      moteur.salons?.set(m.salon.id, m.salon);
      modules.salons?.then((s) => s.majSalon(moteur, m.salon));
      break;
    case "combat":
      moteur.sports.ring(m.ring, m.evt);
      break;
    case "ballon":
      moteur.sports.ballon(m.ballon, m);
      break;
    case "rally":
      moteur.sports.rq.recevoir(m.r, m.evt, m.resync);
      break;
    case "balleoff":
      moteur.sports.footDe(m).offsetRecu(m);
      break;
    case "foot":
      moteur.sports.etatFoot(m.foot, m);
      break;
    case "basket":
      moteur.sports.basketDe(m).recevoir(m.b, m.evt);
      break;
    case "terrain":
      moteur.sports.reponseTerrain(m);
      break;
    case "table-debut":
      moteur.plateaux?.debut(m);
      break;
    case "course":
      moteur.course.recevoir(m.c, m.evt);
      break;
    case "mime":
    case "mime-secret":
    case "mime-bravo":
      if (m.t === "mime") moteur.mime = m.mime;
      charger("mime").then((x) => x.recevoir(moteur, m));
      break;
    case "annonce":
      ui.banniere(`📢 ${m.texte}`, `Annonce de ${m.de}`, { dore: true, duree: 10000 });
      ui.fil({ systeme: true, texte: `Annonce de l’admin : ${m.texte}` });
      break;
    case "convoque":
      c.teleporter(m.x, m.z);
      quitterPlace();
      if (m.admin) ui.banniere(m.tous ? "👑 L’administrateur rassemble tout le monde" : "👑 L’administrateur vous a convoqué", `${m.par}, administrateur de la ville, vous a fait venir près de lui.`, { dore: true, duree: 7000 });
      else ui.toast(`${m.par} vous a fait venir près de lui.`);
      break;
    case "aller":
      c.teleporter(m.x, m.z);
      break;
    case "sortir":
      c.teleporter(m.x, m.z);
      quitterPlace();
      ui.toast(m.message || "Cet endroit est fermé pour vous.");
      break;
    case "invite":
      moteur.invite = m.invite;
      moteur.monde.collisions.ouvrir("prive", m.invite);
      moteur.monde.portes.prive?.ouvrir(m.invite);
      ui.banniere(m.invite ? "🔑 Vous êtes invité dans le pavillon privé du Fondateur !" : "Le pavillon privé vous est de nouveau fermé.", m.invite ? "Il est au bord de la piscine." : "", { dore: m.invite, duree: 6000 });
      break;
    case "muet":
      ui.toast(m.jusqu ? "L’admin vous a mis en pause de discussion." : "Vous pouvez de nouveau parler.", m.jusqu ? `Jusqu’à ${new Date(m.jusqu).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.` : "");
      break;
    case "admin-ok":
      ui.toast("👑 " + m.message);
      break;
    case "admin-liste":
      modules.admin?.then((a) => a.liste?.(moteur, m));
      break;
    case "prop": case "prop-carte": case "monde-activite": case "monde-course":
    case "aero": case "vie": case "police": case "garees": case "prise": case "vol": case "gain": case "niveau": case "mission": case "objectif": case "bonus-jour": case "achat": case "boisson": case "location": case "taxi":
    case "amitie": case "ami-demande": case "dit-groupe": case "parcelles": case "maison": case "maison-ok": case "animal-ok": case "animal-niveau": case "metiers": case "galerie": case "boutique": case "store": case "assoc-demande": case "business": case "revenus": case "eco": case "bourse": case "classement": case "chariot-ok": case "choc-recu": case "amende": case "passager-demande": case "passager-ok": case "passager-fin": case "passager-liste": case "blocs": case "quiz": case "quiz-resultat": case "caisse":
    case "epreuve": case "concours": case "concours-recu": case "tel": case "vocal": case "vocal-ok": case "photo": case "photo-ok": case "clans":
    case "conc":          // (L11 : concessionnaire)
    // la version commerciale : immobilier, entrepreneurs, groupes, publicite, competences, paris, tournois, assistant, achats
    case "immo": case "entr-offre": case "entr-annuaire": case "groupes": case "groupe-msg": case "pubs": case "sims": case "paris": case "pari-offre": case "pari-fin":
    case "tournois": case "tournoi-fin": case "assistant": case "achats": case "achat-ok": case "niveau-competence":
    // Ways, casino, recompenses du President, fete, idees, taxis, transports, garage, marina (oublies depuis le 24/10)
    case "rel": case "rel-demande": case "rel-icones": case "virement-cible": case "casino": case "president": case "fete": case "idee-ok": case "idees": case "course-taxi": case "transport": case "vol-garage-ok": case "garage-ok": case "marina": case "voy":
      if (moteur.vieVille) moteur.vieVille.recevoir(m);
      else (moteur.messagesVie = moteur.messagesVie || []).push(m);
      break;
    case "modes-joueurs": import("./modes-joueurs.js").then((x) => x.recevoir(moteur, m)).catch((e) => console.error("modes-joueurs", e)); break;          // L15
    case "carriere": case "carriere-titres":
      // les modes carriere (progression tenue par le serveur, voir carrieres.js)
      import("./carrieres.js").then((x) => x.recevoir(moteur, m)).catch((e) => console.error("carrieres", e));
      break;
    case "archi": import("./architecte.js").then((x) => x.recevoir(moteur, m)).catch((e) => console.error("architecte", e)); break;      // le metier architecte (L10)
    case "crime": moteur.vieVille?.pays?.lieux?.recevoir(m); moteur.surCrime?.(m); break;          // (la barre du cambriolage dans la capitale neuve ; le dark web du telephone)
    case "plongee": {
      // la plongee de la capitale neuve (epaves de la carte du pays) : lieux-pays.js ; sinon, la plongee de la ville
      if ((m.type === "monde-debut" || m.type === "monde-fin") && moteur.vieVille?.pays?.lieux) { moteur.vieVille.pays.lieux.recevoir(m); break; }
      // la plongee (air, coffres, boutique) : le module se charge a la premiere utilisation
      if (moteur.plongee) moteur.plongee.recevoir(m);
      else {
        (moteur.messagesPlongee = moteur.messagesPlongee || []).push(m);
        charger("plongee").then((x) => x.obtenir(moteur)).catch((e) => console.error("plongee", e));
      }
      break;
    }
    case "erreur":
      if (m.salon) modules.salons?.then((s) => s.erreur?.(moteur, m));
      if (m.jeu === "serpent") modules.arcade?.then((a) => a.serpentRefuse(moteur, m));
      ui.toast(m.message || "Action impossible.");
      break;
    default:
  }
}

function etatReseau(etat, info) {
  if (etat === "ouvert") { ui.etatReseau(null); return; }
  if (etat === "coupe") { ui.etatReseau("Reconnexion…"); return; }
  if (etat === "bloque") {
    ui.etatReseau("Connexion bloquée…");
    if (!moteur.avertiReseau) {
      moteur.avertiReseau = true;
      ui.toast("Connexion impossible sur ce réseau", "Essayez en Wi‑Fi ou en 4G, coupez le VPN, le Relais privé iCloud ou le bloqueur de pub, puis rechargez.", 12000);
    }
    return;
  }
  if (etat === "ailleurs") {
    moteur.pause = true;
    ui.voile({
      titre: "Villa ouverte sur un autre appareil",
      texte: "Vous êtes entré dans la villa depuis un autre appareil ou une autre fenêtre. Celle-ci est en pause pour que vous ne soyez pas à deux endroits à la fois.",
      actions: [{ texte: "Reprendre ici", plein: true, onclick: () => { ui.retirerVoile(); moteur.reseau.reprendre(); } }, { texte: "Accueil", href: "/" }],
    });
    return;
  }
  if (etat === "pleine") {
    moteur.pause = true;
    ui.voile({
      titre: "La villa est pleine",
      texte: `${info?.max || 200} membres sont déjà dans la villa. Une place se libère souvent en quelques minutes.`,
      compteur: info?.attente || 30000,
      actions: [{ texte: "Réessayer maintenant", plein: true, onclick: () => { ui.retirerVoile(); moteur.reseau.reprendre(); } }, { texte: "Accueil", href: "/" }],
    });
    return;
  }
  if (etat === "banni") {
    moteur.pause = true;
    const quand = info?.jusqu ? `jusqu’à ${new Date(info.jusqu).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : "";
    ui.voile({
      titre: info?.jusqu ? "Vous avez été expulsé de la villa" : "Accès à la villa retiré",
      texte: `${info?.jusqu ? `L’admin vous a fait sortir de la villa ${quand}.` : "L’admin a retiré votre accès à la villa."}${info?.raison ? ` Motif : ${info.raison}.` : ""} Le reste du site reste ouvert.`,
      actions: [{ texte: "Accueil", href: "/", plein: true }],
    });
  }
}

// ---------------------------------------------------------------- objets interactifs
const zoneInvisible = new MeshBasicMaterial({ visible: false });
const SECTIONS = { cybersecurite: "Cybersécurité", iot: "IoT", "dev-web": "Développement web", "dev-mobile": "Développement mobile", "ia-automatisation": "IA et automatisation", "machine-learning": "Machine Learning" };
const NOMS_SALONS = { p4: "Jouer au Puissance 4", ludo: "Jouer au Ludo", cartes: "Jouer aux cartes (Huit américain)", quartiers: `Jouer aux Quartiers de ${NV()}` };

function enregistrerInteractifs(monde, controles) {
  const ajouter = (x, z, rot, l, hauteur, p, libelle, action, portee = 2.2, y = 0) => {
    const zone = new Mesh(new BoxGeometry(l, hauteur, p), zoneInvisible);
    zone.position.set(x, y + hauteur / 2, z);
    zone.rotation.y = rot;
    zone.updateMatrixWorld();
    moteur.scene.add(zone);
    return controles.ajouterInteractif({ zone, point: { x, z }, libelle, action, portee });
  };
  moteur.ajouterInteractif = ajouter;
  const devant = (o, d) => ({ x: o.x + Math.sin(o.rot) * d, z: o.z + Math.cos(o.rot) * d });
  const act = (nom, ...a) => () => charger("activites").then((m) => m[nom](moteur, ...a));
  for (const o of monde.plan.objets) {
    const t = o.type;
    if (t === "poste") {
      const c = devant(o, 0.62);
      ajouter(o.x, o.z, o.rot, 1.5, 1.4, 1.3, `Défis de l’atelier ${SECTIONS[o.section]}`, () => ouvrirModule("defis", o.section), 1.9).point = c;
    } else if (t === "table_jeu" && (o.jeu === "echecs" || o.jeu === "dames")) {
      ajouter(o.x, o.z, o.rot, 2.6, 1.2, 1.3, o.jeu === "echecs" ? "Jouer aux échecs" : "Jouer aux dames", () => moteur.plateaux?.ouvrirTable(o.table), 2.3);
    } else if (t === "table_jeu" || t === "table_jardin") {
      ajouter(o.x, o.z, 0, 2.2, 1.2, 2.2, NOMS_SALONS[o.jeu], () => ouvrirModule("salon", o.table), 2.4);
    } else if (t === "socle_rubik") {
      ajouter(o.x, o.z, 0, 0.9, 1.6, 0.9, "Résoudre le Rubik’s cube", () => ouvrirModule("rubik"), 2.0);
    } else if (t === "borne_arcade") {
      ajouter(o.x, o.z, o.rot, 0.9, 1.9, 0.9, o.jeu === "serpent" ? "Arcade : Serpent seul ou à deux, Blocs, Memory…" : "Arcade : Casse-briques, 2048, Démineur…", () => ouvrirModule("arcade", o.jeu), 1.9).point = devant(o, 0.9);
    } else if (t === "ecran_mural" && o.role === "realisations") {
      ajouter(o.x, o.z + 0.4, o.rot, o.largeur, 2.6, 0.4, "Voir les temps forts de la ville", () => ouvrirModule("realisations"), 4.2, 0.5).point = devant(o, 3.4);
    } else if (t === "ecran_mural" && o.role === "jeux") {
      ajouter(o.x, o.z + 0.3, o.rot, o.largeur, 1.6, 0.4, "Voir les classements", () => ouvrirModule("classements"), 3.5, 1.3).point = devant(o, 1.6);
    } else if (t === "panneau_auriol") {
      ajouter(o.x, o.z, o.rot, o.largeur, o.hauteur + 1, 0.5, "Découvrir le Fondateur (liens et parcours)", () => ouvrirModule("auriol"), 3.2, 0.5).point = devant(o, 1.6);
    } else if (t === "plaque_createur") {
      ajouter(o.x, o.z, o.rot, o.largeur, o.hauteur + 1, 0.5, "Lire la plaque du créateur", () => ouvrirModule("auriol"), 3.0, 0.6).point = devant(o, 1.4);
    } else if (t === "piedestal") {
      ajouter(o.x, o.z, 0, 1.8, 2.6, 1.8, "La statue du président", () => ouvrirModule("auriol"), 2.6);
    } else if (t === "paillasse") {
      ajouter(o.x, o.z, o.rot, 2.6, 1.3, 1.0, "Faire le TP réseau", () => ouvrirModule("tp", o.poste), 2.1).point = devant(o, 0.9);
    } else if (t === "baie_fibre" || t === "table_fusion" || t === "touret" || t === "boitier_pb") {
      ajouter(o.x, o.z, o.rot, 1.0, 2, 1.0, "Découvrir la fibre optique (FTTH)", act("fibre"), 2.2).point = devant(o, 1.0);
    } else if (t === "baie_reseau") {
      ajouter(o.x, o.z, o.rot, 0.8, 2.1, 1.0, "Regarder la baie réseau", act("baie"), 2.0).point = devant(o, 1.0);
    } else if (t === "terminal_vip") {
      ajouter(o.x, o.z, o.rot, 0.7, 1.4, 0.6, "Énigmes du salon VIP", () => ouvrirModule("vip"), 2.0).point = devant(o, 0.8);
    } else if (t === "totem") {
      ajouter(o.x, o.z, o.rot, 0.8, 2.2, 0.5, "Où aller ?", () => lieux(), 2.2).point = devant(o, 0.9);
    } else if (t === "tapis_course" || t === "velo" || t === "banc_muscu" || t === "tapis_yoga" || (t === "sac_frappe" && o.appareil) || t === "rameur" || t === "traction" || t === "squat") {
      const noms = { tapis_course: "Courir sur le tapis", velo: "Pédaler sur le vélo", banc_muscu: "Soulever des haltères", tapis_yoga: "Faire du yoga", sac_frappe: "Frapper le sac", rameur: "Ramer", traction: "Faire des tractions", squat: "Faire des squats" };
      const zone = ajouter(o.x, o.z, o.rot, 1, 1.6, 1.6, noms[t], act("sport", o), 1.8);
      // on les aborde par leur bon cote : le siege du rameur, l'arriere du rack a squat, sous la barre de traction
      if (t === "rameur") zone.point = devant(o, -1.5);
      if (t === "squat") zone.point = devant(o, -0.7);
    } else if (t === "piste_danse") {
      ajouter(o.x, o.z, 0, o.cote, 0.4, o.cote, "Danser sur la piste", () => ui.menuDanses(), o.cote / 2 + 0.5);
    } else if (t === "dj") {
      ajouter(o.x, o.z, o.rot, 2.6, 1.3, 1.0, "Mettre la musique du club", async () => ui.musique((await charger("musique")).basculer(moteur, "club")), 2.4).point = devant(o, 1.0);
    } else if (t === "ring") {
      ajouter(o.x - o.cote / 2 - 0.9, o.z, 0, 1.6, 1.4, 1.8, "Monter sur le ring (combat)", () => moteur.sports.entrerRing(), 2.2);
      // de l'autre cote : l'entrainement seul (des cibles a frapper contre la montre)
      ajouter(o.x, o.z - o.cote / 2 - 0.9, 0, 1.8, 1.4, 1.6, "Entraînement de boxe (solo)", () => moteur.sports.boxeSolo(), 2.2);
    } else if (t === "panier" && o.panier === "nord") {
      ajouter(o.x, o.z + 5, 0, 3, 1, 3, "Concours de basket (60 secondes)", () => moteur.sports.basket(o), 3.0);
    } else if (t === "porte_skates") {
      ajouter(o.x, o.z, o.rot, 1.6, 1.4, 0.6, "Prendre ou rendre un skate", act("skate"), 2.0).point = devant(o, 0.9);
    } else if (t === "plongeoir") {
      ajouter(o.x, o.z, o.rot, 1.0, 1.0, 1.4, "Plonger", act("plonger", o), 2.0);
    } else if (t === "paillote") {
      ajouter(o.x, o.z, o.rot, 3.0, 1.4, 2.0, "Commander un jus", act("jus"), 2.6).point = devant(o, 1.6);
    } else if (t === "bar") {
      // le bar du salon VIP sert toute la carte des boissons (tarif VIP) ; les autres bars de la villa, des jus
      if (Math.abs(o.x) < 7 && o.z < -5.5) ajouter(o.x, o.z, o.rot, o.largeur, 1.3, 1.0, "🍾 Bar du salon VIP : la carte des boissons", () => moteur.vieVille?.bar("vip"), 2.4).point = devant(o, 1.1);
      else ajouter(o.x, o.z, o.rot, o.largeur, 1.3, 1.0, "Commander un jus", act("jus"), 2.2).point = devant(o, 1.1);
    } else if (t === "scene_mime") {
      ajouter(o.x, o.z, 0, o.largeur, 1.4, o.profondeur, "Jouer à « Devine mon mime »", () => ouvrirModule("mime"), 3.4);
    } else if (t === "feu_camp") {
      ajouter(o.x, o.z, 0, 1.6, 1.0, 1.6, "Raconter une histoire au coin du feu", act("feu"), 3.2);
    }
  }
  // la porte de l'espace Baddies : la demande d'acces (ou, acceptee, un mot d'accueil)
  ajouter(BADDIES.PORTE.x + 0.9, BADDIES.PORTE.z, 0, 1.2, 2.4, 2.0, "💅 Espace Baddies (accès sur demande)", () => ouvrirModule("baddies"), 2.2);
  // le circuit : le portail du parc, le portail du retour, le stand
  ajouter(Circuit.PORTAIL_VILLA.x, Circuit.PORTAIL_VILLA.z, 0, 3.2, 3, 1, "🏁 Aller au circuit (voitures et motos)", () => moteur.course.allerAuCircuit(), 2.4);
  ajouter(Circuit.PORTAIL_CIRCUIT.x, Circuit.PORTAIL_CIRCUIT.z, 0, 3.2, 3, 1, "🏠 Retour à la villa", () => moteur.course.retourVilla(), 2.4);
  ajouter(Circuit.STAND.x, Circuit.STAND.z, 0, 3, 1.4, 1.4, "🏁 Stand : voiture, moto, courses", () => moteur.course.ouvrirStand(), 2.4);
  for (const p of monde.plan.places) {
    const libelle = p.type === "allonge" ? "S’allonger" : "S’asseoir";
    ajouter(p.x, p.z, p.rot, 0.7, 1.0, 0.7, libelle, () => sInstaller(p.type === "allonge" ? coucher(p) : { x: p.x, z: p.z, rot: p.rot, y: p.y || 0, code: 2, message: "Assis." }), 1.2);
  }
  const g = monde.plan.gardien;
  ajouter(g.x, g.z, 0, 0.8, 1.9, 0.8, "Parler au gardien", () => parlerAuGardien(), 2.4);
}

// Clic sur un objet : on marche jusqu'a lui, puis on agit.
function approcher(i) {
  const c = moteur.controles;
  const d = Math.hypot(i.point.x - c.pos.x, i.point.z - c.pos.z);
  if (d < (i.portee || 2.2)) agir(i);
  else c.allerVers(i.point.x, i.point.z, () => agir(i));
}

function agir(i) {
  if (verrouille(moteur.controles)) return;      // 1,5 s apres un passage de porte, rien ne se redeclenche (passage.js)
  i.action();
}

// ---------------------------------------------------------------- le gardien
const REPLIQUES = [
  `Bienvenue dans la villa de ${NOM_DU_JEU} ! Je suis le gardien.`,
  "Les ateliers vous attendent : asseyez-vous à un poste pour relever leurs défis.",
  "Envie de jouer ? Salle de jeux à l’ouest, jardin des jeux au sud, près du feu de camp.",
  "La piscine, le skatepark et le terrain de basket sont dans la cour. On peut nager !",
  "Le salon VIP s’ouvre avec quatre énigmes : la borne est dans le patio.",
  "Touchez « Aller à… » en haut pour vous rendre n’importe où. Bonne visite !",
  `Envie de sortir ? La navette pour ${NV()} vous attend dans le parc, près du portail. La ville, l’Institut Horizon, l’Espace Cascade…`,
  "En ville, tout se gagne : révisez à la bibliothèque de l’Institut Horizon, faites des courses, travaillez… et construisez votre maison !",
];

function majGardien(dt, t) {
  const g = moteur.gardien;
  const c = moteur.controles;
  const d = Math.hypot(c.pos.x - g.x, c.pos.z - g.z);
  const voulu = d < 9 ? Math.atan2(c.pos.x - g.x, c.pos.z - g.z) : g.rotBase;
  let e = voulu - g.avatar.groupe.rotation.y;
  e = Math.atan2(Math.sin(e), Math.cos(e));
  g.avatar.groupe.rotation.y += e * Math.min(1, dt * 3);
  if (d < 5.5 && t - g.dernierSalut > 25) {
    g.dernierSalut = t;
    g.avatar.geste("salut", t, 2.2);
    g.avatar.dire(REPLIQUES[g.repliques % REPLIQUES.length], t, 7);
    g.repliques++;
  }
  g.avatar.animer(dt, t, 0);
}

function parlerAuGardien() {
  const g = moteur.gardien;
  g.avatar.geste("salut", moteur.t, 2);
  g.avatar.dire(REPLIQUES[g.repliques % REPLIQUES.length], moteur.t, 7);
  g.repliques++;
  aide();
}

function aide() {
  const manette = Boolean(moteur.controles?.manette?.active);
  const ps = moteur.controles?.manette?.genre === "ps";
  const [bA, bB, bX, bY] = ps ? ["✕", "○", "□", "△"] : ["A", "B", "X", "Y"];
  const touches = moteur.telephone
    ? [["Joystick (pouce en bas à gauche)", "se déplacer ; à fond : courir"], ["⤒", "sauter"], ["Glisser", "tourner la caméra"], ["Pincer", "zoomer"], ["Toucher", "aller à un endroit ou agir"]]
    : [["ZQSD / WASD / flèches", "se déplacer (Maj pour courir)"], ["Espace", "sauter (figure en skate)"], ["Glisser la souris", "tourner la caméra"], ["Molette", "zoomer"], ["Clic", "aller à un endroit ou agir"], ["E", "agir avec l’objet proche"], ["M · L", "carte · verrouiller la voiture"], ["Entrée", "parler"], ["Échap", "fermer un panneau"]];
  const touchesManette = [["Stick gauche", "se déplacer (ou braquer)"], ["Stick droit", "caméra · faire défiler un menu"], [bA, "sauter · choisir dans un menu"], [bX, "agir avec l’objet proche"], [bB, "arrêter · descendre · fermer un menu"], [bY, "téléphone"], ["Gâchettes", "gaz et frein en voiture"], ["LB / RB", "zoomer"], ["Croix", "naviguer dans les menus"], [ps ? "Options" : "Menu", "cette aide"], [ps ? "Pavé tactile" : "Vue", "téléphone"]];
  const corps = h("div", {},
    h("p", { texte: "Je suis le gardien de la villa. Voici comment elle fonctionne :" }),
    h("p", { class: "rangee" }, h("button", { class: "b b-plein", type: "button", texte: "📘 Revoir le tutoriel rapide", onclick: () => ouvrirModule("tutoriel") }),
      h("button", { class: "b", type: "button", texte: "🔁 Revoir les tutoriels des activités", onclick: async () => { (await charger("fiches")).reinitialiser(moteur); ui.toast("C’est noté", "Les tutoriels et les fiches des activités s’afficheront de nouveau.", 3500); } }), h("button", { class: "b", type: "button", texte: "🎬 Crédits", onclick: () => ouvrirModule("credits") })),
    h("ul", { class: "classement" }, ...touches.map(([a, b]) => h("li", {}, h("span", { texte: a }), h("span", { texte: b })))),
    ...(manette || !moteur.telephone ? [h("h3", { texte: manette ? "🎮 Manette détectée" : "🎮 Manette (si vous en branchez une)" }), h("ul", { class: "classement" }, ...touchesManette.map(([a, b]) => h("li", {}, h("span", { texte: a }), h("span", { texte: b }))))] : []),
    h("h3", { texte: "Où aller ?" }),
    h("ul", { class: "liste" },
      h("li", { texte: "Les 5 ateliers et la salle TP réseau : des défis, une console de routeur, le coin fibre optique." }),
      h("li", { texte: `Salle de jeux : échecs, dames, Puissance 4, Rubik’s cube, arcade solo (Serpent, Casse-briques, 2048, Memory, Blocs, Démineur). Jardin des jeux : Ludo, cartes, Quartiers de ${NV()}.` }),
      h("li", { texte: "Club de danse, dojo (combat au ring, entraînement solo), salle de sport, piscine, skatepark, basket, mini-foot." }),
      h("li", { texte: "Scène des mimes près du feu de camp, salon VIP (énigmes), espace du Fondateur." })),
    h("h3", { texte: `La ville : ${NV()}` }),
    h("p", { texte: `La navette du parc (près du portail) vous emmène à ${NV()} : rues numérotées, l’Institut Horizon au Km 4 du boulevard des Alizés (bibliothèque, concours de maths), l’Espace Cascade (maquis de la Rue 12), le marché, le supermarché, la Piscine d’État, l’hippodrome, la concession, le lotissement où construire votre maison. Le jour et la nuit suivent l’heure de ${NV()}.` }),
    h("p", { texte: "Tout se gagne en jouant : révisez, travaillez, gagnez des courses et des concours. Vos besoins (faim, énergie, hygiène, social, loisirs) font votre humeur… et vos gains. 📱 Le téléphone : amis, appels, missions, garage, taxi, promo, radio." }),
    h("h3", { texte: "Avec les autres" }),
    h("p", { texte: "Approchez-vous de quelqu’un : message privé, câlin, check, poignée de main, bise… Le câlin et la poignée de main se demandent : l’autre accepte ou non. Restez courtois, comme entre voisins." }),
    h("p", { texte: "Pour jouer ensemble : l’espace jeux 🎮. Appelez tout le monde ou invitez quelqu’un ; acceptez les parties des autres, on vous emmène à la table ou dans l’équipe." }));
  const gifles = h("input", { type: "checkbox" });
  gifles.checked = Boolean(reglages().sansGifles);
  gifles.addEventListener("change", () => {
    garderReglages({ ...reglages(), sansGifles: gifles.checked });
    moteur.reseau.envoyer({ t: "reglage", sansGifles: gifles.checked });
    ui.toast(gifles.checked ? "Plus personne ne peut vous gifler." : "Les gifles (pour rire) sont de nouveau permises.");
  });
  // les graphismes : Auto, ou forces (le changement se voit apres rechargement : les matieres se font a l'entree)
  const graphismes = h("select", { class: "reglage-choix", "aria-label": "Graphismes" }, ...Object.entries(QUALITES).map(([k, v]) => h("option", { value: k, texte: v })));
  graphismes.value = qualiteChoisie();
  graphismes.addEventListener("change", () => {
    garderQualite(graphismes.value);
    ui.toast("Graphismes changés : la villa se recharge…");
    setTimeout(() => location.reload(), 900);
  });
  corps.append(h("h3", { texte: "Réglages" }), h("label", { class: "reglage" }, gifles, " Refuser les gifles (pour rire) des autres joueurs"),
    h("label", { class: "reglage" }, "🎨 Graphismes ", graphismes, h("small", { texte: ` (en ce moment : ${QUALITES[moteur.ultra ? "ultra" : moteur.qualite] || moteur.qualite})` })),
    h("h3", { texte: "Coincé ?" }),
    h("p", { class: "rangee" }, h("button", { class: "b", type: "button", texte: "Je suis coincé", onclick: () => { ui.fermerPanneau(); debloquer(); } })));
  ui.ouvrirPanneau("Bienvenue dans la villa", corps);
}

// Reglages personnels, gardes dans CE navigateur (un confort : si le stockage est bloque, on fait sans).
function reglages() {
  try { return JSON.parse(localStorage.getItem("villa-reglages") || "{}") || {}; } catch { return {}; }
}
function garderReglages(r) {
  try { localStorage.setItem("villa-reglages", JSON.stringify(r)); } catch { /* stockage bloque : tant pis */ }
}

function presents() {
  const liste = [{ id: moteur.moi.id, nom: `${moteur.moi.nom} (vous)`, couleur: moteur.moi.couleur, role: moteur.estAdmin ? "admin" : "" }, ...[...moteur.joueurs.values()]];
  liste.sort((a, b) => Number(b.role === "admin") - Number(a.role === "admin"));
  moteur.ui.ouvrirPanneau(`À ${nomVilleActive()} (${liste.length})`, h("ul", { class: "classement" },
    ...liste.map((j) => h("li", {}, h("span", {}, h("b", { style: { color: j.role === "admin" ? "#FFD24A" : j.couleur }, texte: j.role === "admin" ? "👑 " : "● " }), j.nom),
      j.id !== moteur.moi.id ? h("button", { class: "b", type: "button", texte: "Message privé", onclick: () => { ui.fermerPanneau(); ui.ouvrirConversation(j.id, j.nom, j.couleur); } }) : ""))));
}

// « Aller a » : on apparait aussitot dans le lieu choisi.
function lieux() {
  const L = [...moteur.monde.plan.lieux];
  // le pavillon prive du Fondateur : tout le monde peut aller devant sa porte (on n'y entre que sur invitation)
  const porte = (moteur.monde.plan.portes || []).find((d) => d.id === "prive");
  if (porte && !L.some((l) => /Pavillon/.test(l.nom))) L.push({ nom: "Pavillon privé du Fondateur (devant la porte)", x: porte.x - 1.9, z: porte.z });
  const vv = moteur.vieVille;
  if (dansVille(moteur.controles.pos.x, moteur.controles.pos.z) && vv?.carteVille) {
    // en ville : on y va a pied (l'admin, lui, y apparait) ; ou en taxi, ou retour a la villa en navette
    moteur.ui.ouvrirPanneau(`Aller à… (${NV()})`, h("div", {},
      h("p", { class: "rangee" },
        h("button", { class: "b b-plein", type: "button", texte: "🚌 Retour à la villa (navette)", onclick: () => { ui.fermerPanneau(); vv.retourVilla(); } }),
        // ma maison : au meme niveau que le retour a la villa (taxi jusque devant la porte)
        lieuMaison(vv.vie, vv.vie?.admin) ? h("button", { class: "b b-plein", type: "button", texte: `🏠 ${lieuMaison(vv.vie, vv.vie?.admin).nom} (taxi)`, onclick: () => { ui.fermerPanneau(); vv.taxiVers("ma-maison"); } }) : "",
        h("button", { class: "b", type: "button", texte: "🚕 Prendre un taxi", onclick: () => vv.taxi() }),
        // la ville neuve du pays (de l'autre cote du pont) : une course a prix fixe
        vv.pays?.C?.capitale ? h("button", { class: "b b-plein", type: "button", texte: `🌍 ${vv.pays.C.capitale.nom} (nouvelle ville) · taxi 2 500 F`, onclick: () => { ui.fermerPanneau(); moteur.reseau.envoyer({ t: "vie", action: "taxi", lieu: "pays" }); } }) : ""),
      h("p", { class: "note", texte: moteur.estAdmin ? "Admin : vous y apparaissez." : "Votre avatar y marche tout seul (ou prenez un taxi)." }),
      // les lieux rangés sous l'en-tête de LEUR ville (dans la ville neuve : ceux d'ici, puis ceux de l'ancienne ville de l'autre côté du pont)
      ...grouperLieux(vv.carteVille.lieux, { dansNeuve: Boolean(vv.dansVilleNeuve?.()), nomNeuve: vv.nomVilleNeuve?.(), nomAncienne: NV(), equivalent: (id) => vv.equivalentIci?.(id) }).flatMap((g) => [
        g.titre ? h("h4", { class: "lieux-ville", texte: g.titre }) : "",
        h("div", { class: "grille-lieux" }, ...g.lieux.map(({ lieu: l, eq }) => h("button", {
          class: "b", type: "button", texte: eq ? `${l.nom} · ${eq.ville}` : l.nom,
          onclick: () => {
            ui.fermerPanneau(); quitterPlace();
            // (dans la ville neuve du pays) le lieu du meme genre de la ville neuve, le plus proche ; un lieu qui n'existe que dans l'ancienne ville : on le dit
            // et on pose seulement le repere (pas de marche automatique de plusieurs kilometres)
            if (!eq && vv.dansVilleNeuve?.()) { const lc = versLocal(l.x, l.z); vv.poserRepere(lc.x, lc.z, l.nom, l.id); return; }
            const x = eq ? eq.x : l.x; const z = eq ? eq.z : l.z;
            const nomAff = eq ? `${l.nom.replace(/\s*\(.*\)$/, "")} (${eq.ville})` : l.nom;
            if (moteur.estAdmin) { moteur.controles.teleporter(x, z); ui.toast(nomAff); }
            else vv.marcherVers(x, z, nomAff, l.id);       // (O1) bloque en route : le jeu propose le taxi ; ile : le bateau
          },
        })))])));
    return;
  }
  moteur.ui.ouvrirPanneau("Aller à…", h("div", { class: "grille-lieux" }, ...L.map((l) => h("button", {
    class: "b", type: "button", texte: l.nom,
    onclick: () => { ui.fermerPanneau(); quitterPlace(); if (l.ville) { vv?.allerEnVille(); return; } moteur.controles.teleporter(l.x, l.z); ui.toast(l.nom); },
  }))));
}

// Deux entrees, RIEN n'est supprime (decision de PYO, 10/11) :
//  - le jeu complet (ci-dessus) : la capitale du pays est l'ancienne ville, entouree de la carte continue du pays (villa-client/ville-pays.js) ;
//  - le NOUVEAU MONDE du pays (/villa/?monde=akwabie ...) : la carte continue avec ses villes neuves (Port-Akwa, Kedengo...) ; en attendant de
//    fusionner les deux villes avec le jeu complet, un bouton y mene depuis la ville, et un bouton ramene dans la ville.
// 11/11 (PYO : « je tourne en rond », « les memes fonctionnalites que dans l'ancienne ville ») : /villa/?monde=... ouvre desormais le JEU
// COMPLET (memes commandes, meme personnage) ; la ville neuve s'y rejoint par le pont ou le taxi. L'ancienne page de visite reste : ?monde=...&visite=1.
const PARAMS = new URLSearchParams(location.search);
const MONDE_DEMANDE = PARAMS.get("visite") ? PARAMS.get("monde") : null;
if (PARAMS.get("monde") && !MONDE_DEMANDE) { PARAMS.delete("monde"); history.replaceState(null, "", location.pathname + (PARAMS.toString() ? "?" + PARAMS : "") + location.hash); }
if (!MONDE_DEMANDE) {
  const idPays = ORDRE_PAYS.find((p) => paysInfo(p).villes.includes(moteur.villeId));
  if (idPays) { const P = paysInfo(idPays); const a = document.createElement("a"); a.className = "monde-entree"; a.href = "#"; a.textContent = `${P.emoji} Nouvelle ville : ${VILLES_NEUVES[idPays]?.[0] || P.nom}`; a.title = `La ville neuve de ${P.nom}, de l'autre côté du pont (taxi 2 500 F depuis l'ancienne ville)`; a.addEventListener("click", (e) => { e.preventDefault(); const vv = moteur.vieVille; if (vv && moteur.reseau) moteur.reseau.envoyer({ t: "vie", action: "taxi", lieu: "pays" }); else ui.toast("La ville neuve est à l’est, de l’autre côté du pont.", "Prenez le boulevard vers le péage, ou un taxi depuis l’ancienne ville."); }); const poser = () => (ui.hud ? ui.colonneGauche().append(a) : setTimeout(poser, 250)); poser(); }   // (dans la colonne de gauche du HUD, sous l'objectif : sous les panneaux et les menus, jamais par-dessus un bouton)
}
(MONDE_DEMANDE ? import("./monde-pays-page.js").then((m) => { document.getElementById("porte")?.remove(); return m.lancerMondePays(MONDE_DEMANDE); }) : demarrer()).catch((e) => {
  console.error(e);
  window.__villaErreur = String(e && (e.stack || e));
  ui.porte({ titre: "La porte est coincée", texte: "Un problème empêche la villa de s’ouvrir. Rechargez la page ; si cela continue, écrivez-nous depuis la page d’accueil.", progres: 0, actions: [{ texte: "Recharger", onclick: () => location.reload(), plein: true }, { texte: "Accueil", href: "/" }] });
});
