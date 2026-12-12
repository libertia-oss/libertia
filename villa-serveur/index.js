// Serveur de la villa de Libertia : un Durable Object Cloudflare.
//
// Une seule villa, donc un seul objet (« villa »). Chaque visiteur y tient une connexion WebSocket :
// positions, discussions (generale et privee), gestes et grimaces, et TOUS les jeux a plusieurs,
// arbitres ICI (echecs, dames, Puissance 4, Ludo, cartes, quartiers, combat, ballon, mimes) :
// un navigateur ne peut pas tricher.
//
// Tenir la charge (200 visiteurs) :
//  - les positions sont regroupees (un paquet toutes les 150 ms) et ne partent qu'aux 40 voisins les plus
//    proches (dans 400 m) ; tous les autres suivent par un paquet lent toutes les secondes ;
//  - un visiteur qui inonde (plus de 80 messages en 5 s) est deconnecte ;
//  - au-dela de 200, on repond « la villa est pleine » (l'admin entre toujours) ;
//  - aucune ecriture de stockage a chaque pas : seulement quand une partie change.
//
// Securite : ce Worker n'a AUCUNE adresse publique (workers_dev = false, aucune route). On n'y entre
// que par la fonction du site /api/villa/entrer, qui a verifie la session et pose l'en-tete
// X-Villa-Membre. Sans elle, personne ne peut se faire passer pour un autre.
import { DurableObject } from "cloudflare:workers";
import { Chess } from "chess.js";
import * as Dames from "../lib/jeux/dames.js";
import * as P4 from "../lib/jeux/puissance4.js";
import * as Ludo from "../lib/jeux/ludo.js";
import * as Cartes from "../lib/jeux/cartes.js";
import * as Quartiers from "../lib/jeux/quartiers.js";
import * as Mime from "../lib/jeux/mime.js";
import * as Ballon from "../lib/jeux/ballon.js";
import { CODE_MAX, codeAir } from "../lib/jeux/vie.js";
import * as Basket from "../lib/jeux/basket.js";
import * as Rally from "../lib/jeux/rally.js";
import * as Serpent from "../lib/jeux/serpent.js";
import * as Circuit from "../lib/jeux/circuit.js";
import { ZONE as ZONE_BADDIES } from "../lib/jeux/baddies.js";
import * as Regions from "../lib/jeux/cartes/regions.js";
import * as MiniActivites from "../lib/jeux/cartes/mini-activites.js";
import { distSegment } from "../lib/jeux/cartes/generateurs.js";
import { ACTIVITES as ActivitesMonde, CIRCUITS as CircuitsMonde } from "../lib/jeux/cartes/donnees/index.js";
import { avatarPropre, GESTES, SCHEMA_VILLA } from "../lib/villa.js";
import * as Ville from "../lib/jeux/ville.js";
import { clanPour } from "../lib/jeux/vie.js";
import { installerVie, RAYON_ICI } from "./vie.js";
import { installerPays } from "./ville-pays.js";
import { installerGardeRobe } from "./ville-garderobe.js";
import { installerCourses } from "./ville-courses.js";
import { installerStand } from "./ville-stand.js";
import { installerHippodrome } from "./ville-hippodrome.js";
import { installerMonde } from "./ville-monde.js";
import { installerAction } from "./ville-action.js";
import { installerAnimaux } from "./ville-animaux.js";
import { installerMetiers } from "./ville-metiers.js";
import { installerBoutiques } from "./ville-boutiques.js";
import { installerPassagers } from "./ville-passagers.js";
import { installerGarage } from "./ville-garage.js";
import { installerGarages } from "./ville-garages.js";
import { installerConcessionnaire } from "./ville-concessionnaire.js";
import { installerFinance } from "./ville-finance.js";
import { installerEconomie } from "./ville-economie.js";
import { installerBourse } from "./ville-bourse.js";
import { installerRevenus } from "./ville-revenus.js";
import { installerDette } from "./ville-dette.js";
import { installerCommerce } from "./ville-commerce.js";
import { installerEvenements } from "./ville-evenements.js";
import { installerCasino } from "./ville-casino.js";
import { installerMer } from "./ville-mer.js";
import { installerAeroport } from "./ville-aeroport.js";
import { installerVilles, OCCUPE } from "./ville-villes.js";
import { installerVoyages } from "./ville-voyages.js";
import { installerPresence } from "./ville-presence.js";
import { installerTresor } from "./ville-tresor.js";
import { installerPlongee } from "./ville-plongee.js";
import { installerImmobilier } from "./ville-immobilier.js";
import { installerBiens } from "./ville-biens.js";
import { installerArchitecte } from "./ville-architecte.js";
import { installerBoutiquesMonde } from "./ville-boutiques-monde.js";
import { installerCrimeMonde } from "./ville-crime-monde.js";
import { installerPub } from "./ville-pub.js";
import { installerEncheres } from "./ville-encheres.js";
import { installerGroupes } from "./ville-groupes.js";
import { installerSims } from "./ville-sims.js";
import { installerParis } from "./ville-paris.js";
import { installerTournois } from "./ville-tournois.js";
import { installerAchats } from "./ville-achats.js";
import { installerRestitution } from "./ville-restitution.js";
import { installerRelations } from "./ville-relations.js";
import { installerCarrieres } from "./ville-carrieres.js";
import { installerModesJoueurs } from "./ville-modes-joueurs.js";
import { entree, messageSur } from "../lib/jeux/surs.js";

const MAX_VISITEURS = 200;
const DUREE_MATCH_FOOT = 5 * 60000;    // un match de mini-foot : 5 minutes
const DUREE_MATCH_BASKET = 5 * 60000;  // un match de basket : 5 minutes
// courses au circuit : 15 s pour s'inscrire, 4 s de feux, 45 s pour finir apres le premier, 5 min au plus
// partage des terrains : un seul entrainement solo par panier (et par but de foot), jamais pendant un match ;
// 5 joueurs au plus par equipe
const RESERVATIONS = { "basket-nord": 90_000, "basket-sud": 90_000, "foot-est": 240_000 };
const PAR_EQUIPE = 5;
// un match de foot : 4 s de decompte, deux mi-temps de 2 min 30 (5 min en tout), 8 s de pause, prolongation de 60 s (but en or)
const FOOT_DEFAUT = { envoi: 4000, mt: 150000, pause: 8000, prol: 60000 };
// banc d'essai seulement (variable SPORT_RAPIDE=1 du fichier .dev.vars local, jamais en ligne) : des matchs de quelques secondes
const FOOT_RAPIDE = { envoi: 1500, mt: 5000, pause: 2000, prol: 4000 };
const COURSE = { attente: 15000, feux: 4000, apresPremier: 45000, duree: 5 * 60000, max: 8 };
// Messages prives : PERSONNE d'autre que les deux interesses ne les lit (ni l'admin, ni le stockage). Pour qu'un
// signalement soit credible, le serveur garde en MEMOIRE seulement l'empreinte (SHA-256) des messages de la derniere heure.
const EMPREINTES_MS = 3600_000;
const EMPREINTES_MAX = 5000;
const SIGNALEMENTS_MAX = 200;
const LIMITES = { x0: -48, x1: 48, z0: -24, z1: 62 };
const DEPART = { x: 0, z: 20 };
const RAYON_INTERET = 400;          // temps reel dans toute la ville (400 m) : au-dela de la portee, un joueur ne se mettait a jour qu une fois par seconde
const R2 = RAYON_INTERET * RAYON_INTERET;
const FLUSH_MS = 50;
const VOISINS_MAX = 40;
const LENT_MS = 1000;
const INONDATION = { n: 300, ms: 5000 };     // 30 positions par seconde (au volant) + le reste : 60 messages par seconde au plus
// Anti-teleportation : un budget de METRES qui se recharge a la vitesse maximale du joueur (a pied, en vehicule, en avion).
// Marcher ne le vide pas ; un saut de navette (~600 m), de taxi ou d'aeroport passe tant qu'il reste de la reserve ; un joueur RECHERCHE
// n'en a presque pas (on n'echappe pas a la police en se teleportant). Pas de limite pour l'admin, ni en essai local
// (les bancs sautent d'un lieu a l'autre) sauf si DEPLACEMENT_STRICT = "1".
// (reserve 2 400 m : le plus long saut permis du jeu fait 1 130 m, aeroport <-> terminal ; il en faut deux de suite sans fausse alerte)
const DEPLACEMENT = { pied: 18, vehicule: 160, air: 700, reserve: 2400, recherche: 40, passeMs: 15000, rappelMs: 1000 };
const FLUSH_BRUSQUE_MS = 8;                   // un demarrage, un arret ou un virage part presque tout de suite
const FLUSH_VEH_MS = 33;                     // paquet plus rapide quand une voiture (ou un engin) a bouge
const ABSENCE_MS = 60_000;
const ZONE_VIP = { x0: -7, x1: 7, z0: -16.5, z1: -5.5, sortie: { x: 0, z: -3.6 } };
const ZONE_PRIVEE = { x0: 38.5, x1: 46.5, z0: 24, z1: 33, sortie: { x: 36.6, z: 28.5 } };
const RING = { x0: 25.5, x1: 32.5, z0: -3.5, z1: 3.5 };
const TABLES = { "echecs-1": "echecs", "echecs-2": "echecs", "dames-1": "dames", "dames-2": "dames" };
const JEUX = { p4: P4, ludo: Ludo, cartes: Cartes, quartiers: Quartiers };
const SALONS = {
  "p4-1": "p4", "p4-2": "p4", "ludo-1": "ludo", "ludo-2": "ludo",
  "cartes-1": "cartes", "cartes-2": "cartes", "quartiers-1": "quartiers", "quartiers-2": "quartiers",
};
// L'espace jeux : on appelle des joueurs (tout le monde, ou des personnes choisies) pour jouer ENSEMBLE.
// « lieux » : ou se joue la partie ; « max » : combien de joueurs on peut attendre en plus de soi.
const JEUX_APPEL = {
  dames: { nom: "Dames", lieux: ["dames-1", "dames-2"], max: 1 },
  echecs: { nom: "Échecs", lieux: ["echecs-1", "echecs-2"], max: 1 },
  p4: { nom: "Puissance 4", lieux: ["p4-1", "p4-2"], max: 1 },
  ludo: { nom: "Ludo", lieux: ["ludo-1", "ludo-2"], max: 3 },
  cartes: { nom: "Huit américain", lieux: ["cartes-1", "cartes-2"], max: 3 },
  quartiers: { nom: "Quartiers de Soléra", lieux: ["quartiers-1", "quartiers-2"], max: 3 },
  basket: { nom: "Basket", lieux: ["basket"], max: 9 },
  foot: { nom: "Mini-foot", lieux: ["foot"], max: 9 },
  ring: { nom: "Combat au ring", lieux: ["ring"], max: 1 },
  mime: { nom: "Devine mon mime", lieux: ["mime"], max: 15 },
  serpent: { nom: "Serpent à deux", lieux: ["arcade"], max: 1 },
};
const APPEL_DUREE = 15 * 60_000;   // un appel sans reponse s'efface au bout d'un quart d'heure
const POS_SALONS = {
  "p4-1": [-24, -2.8], "p4-2": [-24, 2.8], "ludo-1": [6.5, 46], "ludo-2": [10.5, 46],
  "cartes-1": [6.5, 50.5], "cartes-2": [10.5, 50.5], "quartiers-1": [6.5, 55], "quartiers-2": [10.5, 55],
};
const DELAI_TOUR = { p4: 30_000, ludo: 25_000, cartes: 35_000, quartiers: 40_000 };
// Le compte a rebours d'une partie ne demarre que quand TOUS les joueurs ont dit « je vois la table » (action « pret ») ; passe ce delai on
// demarre quand meme (un navigateur qui ne repond pas ne bloque pas la table).
const PRET_MAX_MS = 20_000;
// Nombre de temps ecoules de suite apres lequel un joueur sort de la partie (la partie finit proprement).
const LENTEURS_MAX = 2;
// Une proposition de geste a deux (câlin, check, poignee, bise) reste valable ce temps ; apres, la reponse dit « expiree » aux deux.
const PROPOSITION_MS = 60_000;
// Les coups du ring : portee (m), temps avant le coup suivant (ms), degats, et ce qu'ils coutent en endurance.
// Le jab est rapide et leger ; le crochet et l'uppercut frappent fort mais de pres ; le pied porte loin.
const COMBAT = {
  jab: { portee: 1.65, recharge: 330, min: 4, max: 6, effort: 5 },
  direct: { portee: 1.75, recharge: 560, min: 8, max: 11, effort: 9 },
  crochet: { portee: 1.4, recharge: 680, min: 10, max: 13, effort: 11 },
  uppercut: { portee: 1.25, recharge: 820, min: 12, max: 16, effort: 13 },
  pied: { portee: 2.05, recharge: 900, min: 10, max: 14, effort: 15 },
};
const ESQUIVE = { recharge: 1100, effort: 8, fenetre: 420, contre: 1800 };
COMBAT.poing = COMBAT.jab;              // les anciens navigateurs envoient encore « poing »
const ENDURANCE_PAR_S = 14;             // l'endurance revient vite quand on souffle
const DUREE_COMBAT = 90_000;

const bornes = (v, a, b) => Math.min(b, Math.max(a, Number(v) || 0));
const nettoyer = (t, max) => String(t || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
// l'empreinte SHA-256 (hexadecimale) d'un texte : de quoi reconnaitre un message sans le garder
async function empreinte(texte) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const dans = (z, x, y) => x > z.x0 && x < z.x1 && y > z.z0 && y < z.z1;
// La derniere position de chaque joueur (cle « pos:<id> » du stockage durable de la salle) : ecrite au depart du joueur et au plus
// une fois par minute pendant qu'il joue (un seul put groupe), jamais a chaque « bouge ». Oubliee apres 30 jours sans le voir.
const POS_PERIODE_MS = 60_000;
const POS_OUBLI_MS = 30 * 24 * 3600_000;
const POS_PURGE_MS = 3600_000;          // la purge des vieux joueurs : au plus une fois par heure et par reveil de la salle
const POS_MEMOIRE_MAX = 3000;
// Une position lue (memoire ou stockage) n'est crue que si elle est plausible : nombres (pas de texte), finis, dans les limites du monde
// (la villa, le circuit, la ville, ou la carte du pays de CETTE salle) ; sinon null (le joueur repart du depart).
function positionPlausible(p, pays) {
  if (!p || typeof p !== "object" || typeof p.x !== "number" || typeof p.z !== "number" || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
  const dedans = dans(LIMITES, p.x, p.z) || Circuit.dansZone(p.x, p.z) || Ville.dansZone(p.x, p.z) || Boolean(pays && Regions.regionDe(p.x, p.z, pays));
  if (!dedans) return null;
  return { x: p.x, z: p.z, r: typeof p.r === "number" && Number.isFinite(p.r) ? p.r : Math.PI };
}
// Les espaces fermes ou l'on parle entre soi : seuls ceux qui sont dedans lisent la discussion d'espace.
const ESPACES = { vip: ZONE_VIP, prive: ZONE_PRIVEE, baddies: ZONE_BADDIES };
const NOMS_ESPACES = { vip: "Salon VIP", prive: "Pavillon du Fondateur", baddies: "Espace Baddies" };
// l'« espace » de quelqu'un : un espace ferme de la villa, ou (en ville) l'endroit ou il se trouve (un canal par lieu)
const espaceDe = (e, pv = Ville) => {
  const ferme = Object.keys(ESPACES).find((k) => dans(ESPACES[k], e.x, e.z));
  if (ferme) return ferme;
  if (!Ville.dansZone(e.x, e.z)) return null;
  const l = Ville.versLocal(e.x, e.z);
  return pv.canalDe(l.x, l.z)?.id || null;
};
const nomEspace = (cle, pv = Ville) => NOMS_ESPACES[cle] || pv.nomCanal(cle);
const r2 = (v) => Math.round(v * 100) / 100;

function nouvelleTable(id) {
  return { id, jeu: TABLES[id], sieges: { blanc: null, noir: null }, partie: null, maj: Date.now(), delai: 0 };
}
// echecs et dames : sans limite de temps par defaut ; les joueurs peuvent choisir un temps par coup
// (qui le depasse perd la partie, comme avec une vraie pendule)
const DELAIS_COUP = [0, 30_000, 60_000, 120_000, 300_000];

function nouveauSalon(id) {
  const jeu = SALONS[id];
  return { id, jeu, places: Array(JEUX[jeu].MAX).fill(null), partie: null, maj: Date.now() };
}

function nouveauRing() {
  return { rouge: null, bleu: null, pv: { rouge: 100, bleu: 100 }, debut: 0, fin: null, enCours: false, echeance: 0 };
}

// champs de la fiche d'un joueur qui servent de delai d'attente entre deux actions (gardes d'une connexion a la suivante)
const CADENCES = ["dit", "mp", "signale", "geste", "inter", "appel", "vocal", "photoEnvoyee", "groupeDit", "finTaxi", "derniereAmende", "derniereVisite", "derniereMise", "derniereTraversee", "dernierChoc", "derniereVoiture", "location", "quizT", "prise", "frappe", "contre", "dunk", "course", "tacleJusqua", "protegeJusqua", "voyOrdreLe", "offB", "volB", "frapperR"];

export class Villa extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.etats = new EtatsParesseux(this);          // id -> etat du visiteur (miroir des pieces jointes ; se relit seul apres une mise en veille)
    this.idDe = new WeakMap();       // WebSocket -> id
    this.sales = new Set();          // ids bouges depuis le dernier paquet rapide
    this.salesLent = new Set();      // ids bouges depuis le dernier paquet lent
    this.dernierLent = 0;
    this.minuteur = null;
    this.debits = new Map();         // id -> { n, t0 } : garde-fou contre l'inondation
    this.positions = new Map();      // id -> derniere position connue (changer d'appareil sans se perdre)
    this.paysPos = new Map();        // id -> derniere position SUR LA CARTE DU PAYS (le taxi « Nouvelle ville » y ramene) ; stockage « paysPos:<id> »
    this.paysSale = new Set();       // les ids dont paysPos n'est pas encore ecrit dans le stockage (une ecriture groupee par minute, avec « pos: »)
    this.cadences = new Map();       // id -> delais d'attente des actions (un rechargement ne remet pas les delais a zero)
    this.tables = {};
    this.salons = {};
    this.historique = [];
    this.bannis = {};
    this.muets = {};
    this.invites = [];
    this.avatarsLourds = new Map();  // id -> avatar d'apres photo complet (la piece jointe de la connexion n'en garde qu'une version legere)
    this.empreintesMp = new Map();      // n -> { h, quand } : de quoi verifier un signalement, jamais le texte
    this.appels = [];                // l'espace jeux (garde dans le stockage : l'objet peut s'endormir)
    this.serpent = { attente: null, partie: null };   // le Serpent a deux (la partie tient l'objet eveille)
    this.ring = nouveauRing();
    this.ballon = { frappe: { ...Ballon.centre(), t0: Date.now(), par: null, ef: 0, ga: 0 }, score: { ouest: 0, est: 0 }, tenu: null, dernier: null, reserve: null };
    this.FOOT = env.SPORT_RAPIDE === "1" ? FOOT_RAPIDE : FOOT_DEFAUT;
    this.DUREE_BASKET = env.SPORT_RAPIDE === "1" ? 16000 : DUREE_MATCH_BASKET;
    this.H24 = env.SPORT_RAPIDE === "1" ? 4000 : 24000;       // la minuterie de possession (24 s ; 4 s au banc d'essai)
    this.reprises = new Map();           // id -> equipe de foot / basket d'un joueur reconnecte en plein match
    this.matchFoot = null;
    this.RALLY_RAPIDE = env.SPORT_RAPIDE === "1";            // banc d'essai : des matchs de 2 points
    this.rallyCourts = { terrain: this.nouveauCourt("terrain"), table: this.nouveauCourt("table") };
    this.footTaille = 5;                 // 1, 2, 3 ou 5 joueurs par equipe (hors gardien)
    this.footGardienAuto = true;         // gardien automatique (decor, sans nom) dans une cage sans gardien joueur
    this.basket = { balle: { etat: "libre", x: Basket.TERRAIN.x, z: Basket.TERRAIN.z }, score: { nord: 0, sud: 0 }, taille: 5, demi: false, horloge: null, reserve: null };
    this.matchBasket = null;
    this.installerSports();
    this.course = null;              // la course a plusieurs au circuit (voir actionCourse)
    this.reservations = {};          // entrainements solo en cours : { lieu: { id, nom, fin } }
    this.mime = { joueurs: [], scores: {}, mimeur: null, mot: null, categorie: null, finManche: 0, trouves: [], deja: [], prochaine: 0, passes: 0 };
    ctx.blockConcurrencyWhile(async () => {
      const [tables, salons, historique, bannis, muets, invites, mime, ring, veille, appels, ville] = await Promise.all(
        ["tables", "salons", "historique", "bannis", "muets", "invites", "mime", "ring", "veille", "appels", "ville"].map((k) => ctx.storage.get(k)),
      );
      this.ville = typeof ville === "string" ? ville : null;       // la ville de cette salle (voir ville-villes.js) ; null : Soléra, l'origine
      this.appels = (Array.isArray(appels) ? appels : []).filter((a) => Date.now() - a.quand < APPEL_DUREE);
      for (const id of Object.keys(TABLES)) this.tables[id] = tables?.[id] || nouvelleTable(id);
      for (const id of Object.keys(SALONS)) this.salons[id] = salons?.[id] || nouveauSalon(id);
      this.historique = historique || [];
      this.bannis = bannis || {};
      this.muets = muets || {};
      this.invites = invites || [];
      if (mime) this.mime = mime;
      if (ring) this.ring = ring;
      // l'ancienne veille des messages prives (copies de 24 h) est effacee pour de bon
      if (veille) ctx.storage.delete("veille").catch(() => {});
      // les avatars d'apres photo des joueurs encore connectes (trop lourds pour la piece jointe : voir garderEtat)
      const allege = [];
      for (const w of ctx.getWebSockets()) { const a = w.deserializeAttachment(); if (a?.avatar?.allege && Number.isInteger(a.id)) allege.push(`avatar:${a.id}`); }
      if (allege.length) for (const [k, v] of await ctx.storage.get(allege)) this.avatarsLourds.set(Number(k.slice(7)), v);
    });
    // Le « ping » de maintien est repondu sans reveiller l'objet.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  // ------------------------------------------------------------------ entree
  async fetch(requete) {
    // la porte interne des achats de monnaie du jeu (seul le site y arrive, par la liaison VILLA : voir lib/achats-jeu.js)
    if (requete.method === "POST" && new URL(requete.url).pathname === "/crediter-achat") {
      let d;
      try { d = await requete.json(); } catch { return new Response("illisible", { status: 400 }); }
      // sous le verrou du joueur (attente bornee) : « occupe » laisse l'achat non credite, le site le reprend (lib/achats-jeu.js)
      const r = Number.isInteger(Number(d?.membre)) ? await this.verrouVieBorne(Number(d.membre), () => this.crediterAchat(d), 8000) : await this.crediterAchat(d);
      return r === OCCUPE ? new Response("occupe", { status: 503 }) : r;
    }
    // les portes internes des encheres de noms de rue (seul le site y arrive : voir functions/api/jeu/rue-payer.js, lib/achats-jeu.js)
    if (requete.method === "POST" && /^\/rue-(verifier|lance|payee|echec)$/.test(new URL(requete.url).pathname)) {
      let d;
      try { d = await requete.json(); } catch { return new Response("illisible", { status: 400 }); }
      return this.porteRues(new URL(requete.url).pathname, d);
    }
    // les portes internes de la publicite payee en argent reel (seul le site y arrive : functions/api/jeu/pub-payer.js, lib/achats-jeu.js)
    if (requete.method === "POST" && /^\/pub-(verifier|lance|payee|echec)$/.test(new URL(requete.url).pathname)) {
      let d;
      try { d = await requete.json(); } catch { return new Response("illisible", { status: 400 }); }
      await this.apprendreVille(requete.headers.get("X-Villa-Ville"));
      return this.portePub(new URL(requete.url).pathname, d);
    }
    // les portes internes de la continuite entre les villes (seuls les autres objets y arrivent : voir ville-villes.js)
    const chemin = new URL(requete.url).pathname;
    if (requete.method === "POST" && (chemin === "/vie-recevoir" || chemin === "/vie-ceder")) {
      let d;
      try { d = await requete.json(); } catch { return new Response("illisible", { status: 400 }); }
      await this.apprendreVille(requete.headers.get("X-Villa-Ville"));
      const sauts = Math.min(9, Number(requete.headers.get("X-Villa-Sauts")) || 0);
      return chemin === "/vie-recevoir" ? this.recevoirVie(d) : this.cederVie(d, sauts);
    }
    // la restitution d'argent (administrateur) : lecture d'une copie de vie, credit unique (seul le site y arrive : ville-restitution.js)
    if (requete.method === "POST" && (chemin === "/admin-vie-lire" || chemin === "/admin-vie-restituer")) {
      let d;
      try { d = await requete.json(); } catch { return new Response("illisible", { status: 400 }); }
      await this.apprendreVille(requete.headers.get("X-Villa-Ville"));
      return chemin === "/admin-vie-lire" ? this.restitutionLire(d) : this.restitutionAppliquer(d);
    }
    // la graine de la bourse : une seule pour les quatre villes d'une meme salle (Solera, le registre, la donne ; voir graineBourse)
    if (requete.method === "POST" && chemin === "/graine-bourse") {
      await this.apprendreVille(requete.headers.get("X-Villa-Ville"));
      return this.donnerGraine();
    }
    if (requete.headers.get("Upgrade") !== "websocket") return new Response("WebSocket attendu", { status: 426 });
    // la premiere entree apres un reveil : l'alarme qui effacera les copies de messages prives a 24 h (pas au
    // demarrage : si c'est l'alarme elle-meme qui reveille l'objet, la reprogrammer l'annulerait)
    if (!this.alarmeVerifiee) { this.alarmeVerifiee = true; this.planifier(); }
    let membre;
    try {
      membre = JSON.parse(decodeURIComponent(requete.headers.get("X-Villa-Membre") || ""));
    } catch {
      return new Response("Visiteur inconnu", { status: 400 });
    }
    if (!Number.isInteger(membre.id)) return new Response("Visiteur inconnu", { status: 400 });
    await this.apprendreVille(requete.headers.get("X-Villa-Ville"));
    await this.apprendreSalle(requete.headers.get("X-Villa-Salle"));
    const admin = membre.role === "admin";
    const [client, serveur] = Object.values(new WebSocketPair());
    const refuser = (message, code, raison) => {
      this.ctx.acceptWebSocket(serveur, ["refuse"]);
      serveur.send(JSON.stringify(message));
      serveur.close(code, raison);
      return new Response(null, { status: 101, webSocket: client });
    };
    // Banni (ou expulse pour un temps) : on le lui dit, puis on ferme.
    const ban = this.bannis[membre.id];
    if (ban && !admin) {
      if (!ban.jusqu || ban.jusqu > Date.now()) {
        return refuser({ t: "banni", jusqu: ban.jusqu || null, raison: ban.raison || "" }, 4003, "Banni de la villa");
      }
      delete this.bannis[membre.id];
      await this.ctx.storage.put("bannis", this.bannis);
    }
    // Le meme membre ouvre la villa ailleurs : l'ancienne fenetre se met en pause.
    const anciens = this.ctx.getWebSockets(String(membre.id));
    for (const ancien of anciens) {
      const e = this.etatDe(ancien);
      if (e) { this.positions.set(membre.id, { x: e.x, z: e.z, r: e.r, t: Date.now() }); this.garderCadences(e); }
      try { ancien.close(4001, "Villa ouverte sur un autre appareil."); } catch { /* deja fermee */ }
    }
    // L'admin ne prend pas de place, et on ne refuse jamais celui qui reprend SA place (changement d'appareil).
    const presents = this.ctx.getWebSockets().filter((w) => !anciens.includes(w) && !this.ctx.getTags(w).includes("refuse") && this.etatDe(w)?.role !== "admin").length;
    if (presents >= MAX_VISITEURS && !admin && !anciens.length) {
      return refuser({ t: "pleine", n: presents, max: MAX_VISITEURS }, 4008, "La villa est pleine");
    }

    this.ctx.acceptWebSocket(serveur, [String(membre.id)]);
    // sa derniere place : la memoire, sinon le stockage durable (salle endormie ou repartie de zero) ; plausible, sans limite de duree
    const paysSalle = Regions.paysDeCapitale(this.villeId());
    let avant = this.positions.get(membre.id);
    if (!avant) {
      try {
        const lu = await this.ctx.storage.get(`pos:${membre.id}`);
        if (lu && typeof lu === "object" && Date.now() - Number(lu.t) < POS_OUBLI_MS) avant = lu;
      } catch (e) { console.error("lecture position", e?.message); }
    }
    avant = positionPlausible(avant, paysSalle);
    const recente = Boolean(avant);
    const etat = {
      id: membre.id, nom: nettoyer(membre.nom, 40), couleur: membre.couleur, section: membre.section,
      avatar: membre.avatar || null, role: admin ? "admin" : membre.role === "bureau" ? "bureau" : "membre", vip: Boolean(membre.vip) || admin, baddies: Boolean(membre.baddies),
      clan: clanPour(membre.niveau, membre.id),
      x: recente ? avant.x : DEPART.x + (Math.random() - 0.5) * 3, z: recente ? avant.z : DEPART.z + Math.random() * 1.5,
      r: recente ? avant.r : Math.PI, a: 0, y: 0, dit: 0, mp: 0, geste: 0, bouge: 0, sauve: 0, arrive: Date.now(),
    };
    // il revient en plein match (rechargement, reseau coupe) : il retrouve son equipe
    const rep = this.reprises.get(etat.id);
    if (rep) {
      this.reprises.delete(etat.id);
      const S = rep.site === "ville" ? this.siteVille : this;
      if (rep.foot !== undefined && S.matchFoot?.debut === rep.debutFoot) { etat.equipe = rep.foot; etat.siteSport = S.site; }
      if (rep.basket !== undefined && S.matchBasket?.debut === rep.debutBasket) { etat.equipeB = rep.basket; etat.siteSport = S.site; }
    }
    const cad = this.cadences.get(etat.id);
    if (cad && Date.now() - cad.vu < 10 * 60_000) {
      for (const k of CADENCES) if (cad[k]) etat[k] = cad[k];
      // (le budget de deplacement suit le joueur : se reconnecter ne le remplit pas, sinon 2 400 m de teleportation a chaque connexion)
      if (Number.isFinite(cad.reserveDep)) { etat.reserveDep = cad.reserveDep; etat.tReserve = cad.tReserve; }
    }
    this.garderEtat(serveur, etat);
    this.etats.set(etat.id, etat);
    this.presenceEcrire(etat.id);
    this.idDe.set(serveur, etat.id);
    // Il revient apres un rechargement : il retrouve sa place a la table ou au salon.
    let place = false;
    for (const t of Object.values(this.tables)) {
      for (const c of ["blanc", "noir"]) if (t.sieges[c]?.id === membre.id && t.sieges[c].absent) { delete t.sieges[c].absent; place = true; }
    }
    for (const s of Object.values(this.salons)) for (const p of s.places) if (p?.id === membre.id && p.absent) { delete p.absent; place = true; }
    if (place) await this.garder();
    // l'historique de la discussion sans les messages de ceux qu'il a bloques
    await this.verrouVie(membre.id, () => this.assurerVie(membre.id));          // (sous le verrou de sa vie : voir ville-villes.js)
    if (etat.avatar) etat.avatar = this.avatarGardeRobe(etat, etat.avatar).avatar;      // garde-robe : aucune piece payante non possedee n'est portee
    const historique = this.historique.filter((h) => !this.bloque(membre.id, h.id)).slice(-20);
    serveur.send(JSON.stringify({
      t: "bienvenue", villeId: this.villeId(), plan: this.plan.id, moi: membre.id, role: etat.role, vip: etat.vip, baddies: etat.baddies, invite: admin || this.invites.includes(membre.id),
      x: etat.x, z: etat.z, r: etat.r,
      joueurs: this.joueurs(), tables: Object.values(this.tables).map(vueTable),
      salons: Object.values(this.salons).map((s) => this.vueSalon(s, membre.id)),
      ring: this.vueRing(), ballon: this.ballon, foot: this.vueFoot(), rally: { terrain: this.vueRally(this.rallyCourts.terrain), table: this.vueRally(this.rallyCourts.table) }, basket: this.vueBasket(), ville: { ballon: this.siteVille.ballon, foot: this.siteVille.vueFoot(), basket: this.siteVille.vueBasket() }, course: this.vueCourse(), mime: this.vueMime(), historique,
      appels: this.appelsPour(membre.id),
      muet: this.muets[membre.id] > Date.now() ? this.muets[membre.id] : 0,
      max: MAX_VISITEURS,
    }));
    this.diffuser({ t: "arrive", joueur: publique(etat), admin }, serveur);
    // la vie en ville (argent, besoins, amis...) : apres l'accueil, pour ne pas retarder l'entree
    try { await this.verrouVie(membre.id, () => this.entreeVie(serveur, etat)); } catch (e) { console.error("vie", e?.message); }
    if (place) { this.diffuserTables(); for (const s of Object.values(this.salons)) this.diffuserSalon(s); }
    return new Response(null, { status: 101, webSocket: client });
  }

  etatDe(ws) {
    let id = this.idDe.get(ws);
    if (id === undefined) {
      const a = ws.deserializeAttachment();
      if (!a) return null;
      id = a.id;
      this.idDe.set(ws, id);
      if (a.avatar?.allege) a.avatar = this.avatarsLourds.get(id) || avatarSansPhoto(a.avatar);
      if (!this.etats.has(id)) this.etats.set(id, a);
    }
    return this.etats.get(id) || null;
  }

  // L'etat d'un joueur par son numero. Apres une mise en veille de la salle, `etats` ne revient qu'au fil des messages de chacun :
  // on le relit donc depuis ses connexions (sinon une reponse a une proposition tombait dans le vide).
  etatDeId(id) {
    const connu = this.etats.get(id);
    if (connu) return connu;
    for (const w of this.ctx.getWebSockets(String(id))) { const e = this.etatDe(w); if (e) return e; }
    return null;
  }

  // Garder l'etat du joueur dans la piece jointe de sa connexion (elle survit a la mise en veille de l'objet).
  // Cloudflare la limite a 16 384 octets : un avatar d'apres photo (texture et relief du visage, 15 a 80 Ko) la faisait
  // depasser, l'entree echouait et le joueur restait sur « Reconnexion… » pour toujours. L'avatar lourd va donc dans le
  // stockage (cle avatar:<id>) et la piece jointe n'en garde que la version legere ; une erreur ne casse plus rien.
  garderEtat(ws, e) {
    if (!e) return;
    let copie = e;
    if (e.avatar?.photo) {
      copie = { ...e, avatar: { ...avatarSansPhoto(e.avatar), allege: true } };
      if (this.avatarsLourds.get(e.id) !== e.avatar) {
        this.avatarsLourds.set(e.id, e.avatar);
        this.ctx.storage.put(`avatar:${e.id}`, e.avatar).catch((x) => console.error("avatar", x?.message));
      }
    }
    try { ws.serializeAttachment(copie); } catch (x) { console.error("piece jointe", e.id, x?.message); }
  }

  sockets() {
    return this.ctx.getWebSockets().filter((w) => !this.ctx.getTags(w).includes("refuse"));
  }

  // Une personne une seule fois, meme pendant les quelques instants ou son ancienne fenetre se ferme.
  joueurs() {
    const vus = new Set();
    const liste = [];
    for (const ws of this.sockets()) {
      const e = this.etatDe(ws);
      if (e && !vus.has(e.id)) { vus.add(e.id); liste.push(publique(e)); }
    }
    return liste;
  }

  envoyer(ws, message) {
    // (une consigne du serveur qui deplace le joueur autorise CE saut, vers CET endroit, pendant quelques secondes)
    if (message && typeof message === "object" && (message.t === "taxi" || message.t === "convoque" || message.t === "sortir") && Number.isFinite(message.x) && Number.isFinite(message.z)) {
      const e = this.etatDe(ws);
      if (e) e.passeSaut = { x: message.x, z: message.z, jusqu: Date.now() + DEPLACEMENT.passeMs };
    }
    try { ws.send(typeof message === "string" ? message : JSON.stringify(message)); } catch { /* en train de partir */ }
  }

  // Le deplacement demande (x, z) est-il possible ? Si oui il est consomme dans la reserve du joueur ; sinon le navigateur est
  // remis ou le serveur le tient (« aller »), au plus une fois par seconde, et la position n'est PAS acceptee.
  deplacementPermis(ws, moi, x, z, a, maintenant) {
    if (moi.role === "admin" || (this.env?.MODE_ESSAI && !this.env?.DEPLACEMENT_STRICT)) return true;
    const pilote = this.passagers?.get(moi.id);
    const aPilote = pilote !== undefined ? this.etats.get(pilote)?.a : null;
    const vmax = codeAir(a) || codeAir(aPilote) || this.aeroS?.get(moi.id)?.para ? DEPLACEMENT.air : (a >= 21 || (aPilote ?? 0) >= 21) ? DEPLACEMENT.vehicule : DEPLACEMENT.pied;
    const plafond = Math.max(DEPLACEMENT.reserve, 4 * vmax);
    const dt = Math.min(10, Math.max(0, (maintenant - (moi.tReserve || maintenant)) / 1000));
    let reserve = Math.min(plafond, (Number.isFinite(moi.reserveDep) ? moi.reserveDep : plafond) + vmax * dt);
    let recherche = false;
    try { recherche = this.act(moi.id).recherche > 0; } catch { /* pas encore de dossier : pas recherche */ }
    if (recherche) reserve = Math.min(reserve, DEPLACEMENT.recherche + vmax * dt);
    const dist = Math.hypot(x - moi.x, z - moi.z);
    moi.tReserve = maintenant;
    const passe = moi.passeSaut;
    if (passe && passe.jusqu > maintenant && Math.hypot(x - passe.x, z - passe.z) < 30) {
      moi.passeSaut = null;                    // le saut autorise par le serveur : il ne depense pas la reserve
      moi.reserveDep = reserve;
      return true;
    }
    if (dist > reserve) {
      moi.reserveDep = reserve;
      if (maintenant - (moi.rappelDep || 0) > DEPLACEMENT.rappelMs) { moi.rappelDep = maintenant; this.envoyer(ws, { t: "aller", x: moi.x, z: moi.z }); }
      return false;
    }
    moi.reserveDep = reserve - dist;
    return true;
  }

  envoyerA(id, message) {
    for (const ws of this.ctx.getWebSockets(String(id))) this.envoyer(ws, message);
  }

  diffuser(message, sauf) {
    const texte = JSON.stringify(message);
    for (const ws of this.sockets()) if (ws !== sauf) this.envoyer(ws, texte);
  }

  // A ceux qui sont pres d'un point (et a une liste d'ids en plus).
  diffuserPres(x, z, rayon, message, aussi = []) {
    const texte = JSON.stringify(message);
    const R = rayon * rayon;
    for (const ws of this.sockets()) {
      const e = this.etatDe(ws);
      if (e && ((e.x - x) ** 2 + (e.z - z) ** 2 < R || aussi.includes(e.id))) this.envoyer(ws, texte);
    }
  }

  // ------------------------------------------------------------------ positions regroupees
  planifierPaquet(delai = FLUSH_MS) {
    // (deja prevu, mais plus tard : on avance l'envoi - une voiture ne doit pas attendre le paquet des pietons)
    delai = Math.max(delai, 25 - (Date.now() - (this.dernierPaquet || 0)));     // jamais plus de 40 paquets par seconde
    const quand = Date.now() + delai;
    if (this.minuteur && this.minuteurQuand > quand + 5) { clearTimeout(this.minuteur); this.minuteur = null; }
    if (!this.minuteur) { this.minuteurQuand = quand; this.minuteur = setTimeout(() => this.paquet(), delai); }
  }

  // Chaque position n'est ecrite qu'UNE fois par paquet (puis recollee pour chaque destinataire).
  // Paquet rapide : les VOISINS_MAX voisins les plus proches qui ont bouge ; paquet lent (2 s) : tous.
  paquet() {
    this.minuteur = null;
    const maintenant = Date.now();
    this.dernierPaquet = maintenant;
    const lent = maintenant - this.dernierLent >= LENT_MS;
    const court = (e) => `[${e.id},${r2(e.x)},${r2(e.z)},${r2(e.r)},${e.a},${r2(e.y || 0)}]`;
    const code = (e) => (e.ts ? `[${e.id},${r2(e.x)},${r2(e.z)},${r2(e.r)},${e.a},${r2(e.y || 0)},${e.ts},${e.vx},${e.vz},${e.ping},${this.passagers?.get(e.id) ?? 0}]` : court(e));   // (dernier : le conducteur d'un passager)   // (ts : l'horloge de l'emetteur, pour un rejeu sans gigue ; sa vitesse et son ping, pour le montrer la ou il est MAINTENANT)
    const bouges = [];
    for (const id of lent ? this.salesLent : this.sales) {
      const e = this.etats.get(id);
      if (e) bouges.push(e);
    }
    this.sales.clear();
    if (lent) { this.salesLent.clear(); this.dernierLent = maintenant; }
    if (bouges.length) {
      const textes = bouges.map(code);
      const courts = lent ? bouges.map(court) : null;      // (paquet lent : les joueurs lointains sans vitesse ni horloge, plus leger)
      const n = bouges.length;
      const xs = new Float64Array(n);
      const zs = new Float64Array(n);
      for (let i = 0; i < n; i++) { xs[i] = bouges[i].x; zs[i] = bouges[i].z; }
      const d2 = new Float64Array(n);
      const hist = new Uint16Array(32);
      const choisis = [];
      const loin = [];     // (paquet lent : tous les autres, en version courte : n + i)
      // pendant une course, les pilotes se voient tous, meme a l'autre bout du circuit
      const pilotes = this.course?.phase === "course" ? new Set(this.course.joueurs.map((j) => j.id)) : null;
      for (const ws of this.sockets()) {
        const moi = this.etatDe(ws);
        if (!moi) continue;
        choisis.length = 0;
        loin.length = 0;
        for (let i = 0; i < n; i++) {
          if (bouges[i].id === moi.id) continue;
          const d = (xs[i] - moi.x) ** 2 + (zs[i] - moi.z) ** 2;
          if (d < R2) { d2[i] = d; choisis.push(i); }
          else if (pilotes?.has(moi.id) && pilotes.has(bouges[i].id)) { d2[i] = 0; choisis.push(i); }
          else if (lent) loin.push(n + i);
        }
        if (choisis.length > VOISINS_MAX) {
          // les VOISINS_MAX plus proches, en un passage : histogramme des distances, puis seuil
          hist.fill(0);
          for (const i of choisis) hist[Math.min(31, ((d2[i] / R2) * 32) | 0)]++;
          let seuil = 0;
          let cumul = 0;
          while (seuil < 32 && cumul + hist[seuil] <= VOISINS_MAX) cumul += hist[seuil++];
          let reste = VOISINS_MAX - cumul;
          let k = 0;
          for (const i of choisis) {
            const b = Math.min(31, ((d2[i] / R2) * 32) | 0);
            if (b < seuil || (b === seuil && reste-- > 0)) choisis[k++] = i;
            else if (lent) loin.push(n + i);
          }
          choisis.length = k;
        }
        for (const i of loin) choisis.push(i);
        if (!choisis.length) continue;
        let texte = '{"t":"pos","l":[';
        for (let k = 0; k < choisis.length; k++) texte += (k ? "," : "") + (choisis[k] < n ? textes[choisis[k]] : courts[choisis[k] - n]);
        this.envoyer(ws, `${texte}]}`);
      }
    }
    if (this.sales.size) this.planifierPaquet([...this.sales].some((id) => this.etats.get(id)?.a >= 21) ? FLUSH_VEH_MS : FLUSH_MS);
    else if (this.salesLent.size) this.planifierPaquet(Math.max(FLUSH_MS, LENT_MS - (Date.now() - this.dernierLent)));
  }

  // ------------------------------------------------------------------ messages
  async webSocketMessage(ws, brut) {
    // (les messages vocaux du telephone sont plus gros : jusqu'a ~120 Ko)
    if (typeof brut !== "string" || (brut.length > 4000 && !(brut.startsWith('{"t":"vocal"') && brut.length < 170000) && !(brut.startsWith('{"t":"photo"') && brut.length < 90000))) return;
    const moi = this.etatDe(ws);
    if (!moi) return;
    // Garde-fou : un navigateur qui envoie trop (bug ou malveillance) est coupe.
    const maintenant = Date.now();
    const d = this.debits.get(moi.id) || { n: 0, t0: maintenant };
    if (maintenant - d.t0 > INONDATION.ms) { d.n = 0; d.t0 = maintenant; }
    d.n++;
    this.debits.set(moi.id, d);
    if (d.n > INONDATION.n) {
      try { ws.close(4009, "Trop de messages"); } catch { /* deja fermee */ }
      return;
    }
    this.presenceBattre(moi, maintenant);
    let m;
    try { m = JSON.parse(brut); } catch { return; }
    if (!m || typeof m !== "object") return;
    // Un identifiant « constructor », « __proto__ »... n'est jamais legitime : le message est ecarte sans reponse (lib/jeux/surs.js).
    // Les catalogues sont en plus lus par entree() : c'est la seconde barriere.
    if (m.t !== "bouge" && !messageSur(m)) return;
    // Un message a la fois par joueur (sauf les positions) : une action qui attend la base (competences, D1) laisse
    // entrer le message suivant ; sans cette file, deux clics rapproches passeraient tous deux les verifications
    // (deux entreprises du meme type payees, deux IA payees, plafond d'envoi depasse...).
    // C'est aussi le verrou de sa vie (verrouVie, ville-villes.js) : une autre ville ne peut pas la lui prendre au milieu d'une action.
    if (m.t !== "bouge") return this.verrouVie(moi.id, () => this.traiterProtege(ws, moi, m, Date.now()));
    return this.traiterProtege(ws, moi, m, maintenant);
  }

  async traiterProtege(ws, moi, m, maintenant) {
    try {
      // reveille apres une hibernation : on recharge la vie du membre (argent, amis...) avant d'agir
      // (les messages « bouge » ne passent pas par la file : leur rapatriement de la vie y passe ; les autres y sont deja, et
      // reprendre le verrou de l'interieur s'attendrait soi-meme pour toujours)
      if (!this.vies?.has(moi.id) || !this.parcelles) await (m.t === "bouge" ? this.verrouVie(moi.id, () => this.assurerVie(moi.id)) : this.assurerVie(moi.id));
      await this.traiter(ws, moi, m, maintenant);
    } catch (e) {
      console.error("message", m?.t, e?.message);
      this.envoyer(ws, { t: "erreur", message: "Action impossible pour l’instant." });
    }
  }

  async traiter(ws, moi, m, maintenant) {
    switch (m.t) {
      // entrer dans le MONDE du pays (salle de la capitale seulement) : le saut jusqu'au depart est autorise une fois, au plus une fois par 30 s
      case "monde-entrer": {
        const pays = Regions.paysDeCapitale(this.villeId());
        if (!pays || m.pays !== pays) return this.envoyer(ws, { t: "erreur", message: "Le monde de ce pays s’ouvre depuis sa capitale." });
        if (maintenant - (moi.mondeEntre || 0) < 30000) return;
        moi.mondeEntre = maintenant; moi.monde = pays;
        const D = Regions.versRegion(pays, Regions.REGIONS[pays].depart.x, Regions.REGIONS[pays].depart.z);
        moi.passeSaut = { x: D.x, z: D.z, jusqu: maintenant + 15000 };
        this.envoyer(ws, { t: "monde-ok", pays, x: D.x, z: D.z });
        return;
      }
      // une voiture pour rouler dans le monde : un woro-woro loue 30 minutes (comme les chevaux et les quads : moi.loue, lu par codePermis) ; on la rend avant
      case "monde-voiture": {
        if (!moi.monde) return;
        if (moi.loue && moi.loue.fin > maintenant) return this.envoyer(ws, { t: "monde-voiture", fin: moi.loue.fin });
        if (!this.payerVille(ws, moi.id, 8000, "Woro-woro (30 min)")) return;
        moi.loue = { type: "woro", fin: maintenant + 30 * 60000 };
        try { ws.serializeAttachment(moi); } catch { /* connexion fermee */ }
        this.venteBusiness?.("transport", 8000);
        this.envoyer(ws, { t: "monde-voiture", fin: moi.loue.fin });
        return this.envoyerVie(moi.id);
      }
      case "monde-voiture-rendre": { if (moi.loue?.type === "woro") moi.loue = null; return this.envoyer(ws, { t: "monde-voiture", fin: 0 }); }
      // il quitte le monde (retour a la ville) : il n'y est plus
      case "monde-sortir": { moi.monde = null; return; }
      // une partie d'adresse a un repere d'activite du monde : on exige d'etre sur place, on borne le score, un delai separe deux parties, et le gain passe
      // par la limite de gains du jour (gagnerVictoire) : le navigateur n'annonce que son score (0 a 3), jamais un montant
      case "monde-activite": {
        if (!moi.monde) return;
        const reperes = entree(ActivitesMonde, moi.monde);
        const pos = reperes && typeof m.id === "string" && Object.hasOwn(reperes, m.id) ? reperes[m.id] : null;
        if (!pos) return;
        const P = Regions.versRegion(moi.monde, pos[0], pos[1]);
        if (Math.hypot(moi.x - P.x, moi.z - P.z) > MiniActivites.PORTEE) return this.envoyer(ws, { t: "monde-activite", ok: false, message: "Approchez-vous du repère de l’activité." });
        if (maintenant - (moi.activiteMonde || 0) < MiniActivites.DELAI_MS) return this.envoyer(ws, { t: "monde-activite", ok: false, message: "Reprenez votre souffle quelques secondes." });
        moi.activiteMonde = maintenant;
        const genre = MiniActivites.genreDe(m.id); const g = MiniActivites.gainDe(genre, m.score);
        if (g.argent > 0) this.gagnerVictoire(moi.id, { argent: g.argent, xp: g.xp }, `${MiniActivites.GENRES[genre].emoji} ${MiniActivites.GENRES[genre].titre}`);
        this.envoyer(ws, { t: "monde-activite", ok: true, score: g.score, argent: g.argent });
        return this.envoyerVie(moi.id);
      }
      // une COURSE chronometree sur un circuit du monde : le depart est donne pres du repere ; les portes passees sont suivies dans « bouge »
      case "monde-course-debut": {
        if (!moi.monde) return;
        const circuits = entree(CircuitsMonde, moi.monde); const c = circuits && typeof m.id === "string" && Object.hasOwn(circuits, m.id) ? circuits[m.id] : null; if (!c) return;
        const reperes = entree(ActivitesMonde, moi.monde) || {}; const R = Regions.REGIONS[moi.monde]; const pos = Object.hasOwn(reperes, m.id) ? reperes[m.id] : null;
        const lx = moi.x - R.x0; const lz = moi.z - R.z0;
        const pres = (pos && Math.hypot(lx - pos[0], lz - pos[1]) <= 120) || c.p.some(([x, z]) => Math.hypot(lx - x, lz - z) <= 60);
        if (!pres) return this.envoyer(ws, { t: "monde-course", etat: "refus", message: "Approchez-vous du circuit." });
        if (maintenant - (moi.activiteMonde || 0) < MiniActivites.DELAI_MS) return this.envoyer(ws, { t: "monde-course", etat: "refus", message: "Reprenez votre souffle quelques secondes." });
        this.etatMonde(moi.id).course = { id: m.id, t0: maintenant, vus: 0, depart: -1 }; this.garderEtatMonde(ws, moi);
        return this.envoyer(ws, { t: "monde-course", etat: "go", id: m.id, portes: c.p, ferme: c.f, longueur: c.L });
      }
      case "monde-course-fin": {
        const et = this.etatMonde(moi.id); const k = et.course; et.course = null; if (!k || !moi.monde) return;
        const c = entree(CircuitsMonde, moi.monde)?.[k.id]; if (!c) return;
        const tout = (1 << c.p.length) - 1;
        if (k.vus !== tout || !k.fini) return this.envoyer(ws, { t: "monde-course", etat: "fin", ok: false, message: `Course incomplète : ${[...Array(c.p.length).keys()].filter((i) => k.vus & (1 << i)).length}/${c.p.length} portes passées (masque ${k.vus}).` });
        const ms = k.fini - k.t0; const score = MiniActivites.scoreCourse(c.L, ms);
        moi.activiteMonde = maintenant;
        if (score < 0) return this.envoyer(ws, { t: "monde-course", etat: "fin", ok: false, message: "Temps impossible : course annulée." });
        const g = MiniActivites.gainDe("vitesse", score);
        if (g.argent > 0) this.gagnerVictoire(moi.id, { argent: g.argent, xp: g.xp }, "🏁 Course chronométrée");
        this.envoyer(ws, { t: "monde-course", etat: "fin", ok: true, ms, score, argent: g.argent });
        return this.envoyerVie(moi.id);
      }
      case "bouge": {
        if (maintenant - moi.bouge < 25) return;     // jusqu a 30 positions par seconde (20 a pied)
        // la villa, ou le circuit (au-dela du portail sud)
        const auCircuit = Circuit.dansZone(Number(m.x), Number(m.z));
        const enVille = Ville.dansZone(Number(m.x), Number(m.z));
        // le MONDE du pays (carte continue des deux villes) : une region eloignee de la salle de la capitale ; on n'y entre que par « monde-entrer »
        // (FUSION : la carte du pays est dans le repere du jeu ; le joueur y est des qu'il est dans la region du pays de CETTE salle, sans « monde-entrer »)
        const paysSalle = Regions.paysDeCapitale(this.villeId());
        const paysMonde = paysSalle && Regions.regionDe(Number(m.x), Number(m.z), paysSalle) ? paysSalle : null;
        moi.monde = paysMonde;
        const RM = paysMonde ? Regions.REGIONS[paysMonde] : null;
        const Z = paysMonde ? { x0: RM.x0, x1: RM.x0 + Regions.LARGEUR, z0: RM.z0, z1: RM.z0 + Regions.PROFONDEUR } : enVille ? Ville.ZONE_JEU : auCircuit ? Circuit.ZONE : LIMITES;
        const x = bornes(m.x, Z.x0, Z.x1);
        const z = bornes(m.z, Z.z0, Z.z1);
        // Salon VIP et pavillon prive : le serveur fait respecter les portes.
        const zone = dans(ZONE_VIP, x, z) && !moi.vip ? ZONE_VIP
          : dans(ZONE_PRIVEE, x, z) && moi.role !== "admin" && !this.invites.includes(moi.id) ? ZONE_PRIVEE
            : dans(ZONE_BADDIES, x, z) && !moi.baddies ? ZONE_BADDIES : null;
        if (zone) {
          const pourquoi = zone === ZONE_VIP ? "Le salon VIP s’ouvre en résolvant les énigmes de la borne."
            : zone === ZONE_BADDIES ? "L’espace Baddies est réservé : faites une demande d’accès près de la porte." : "Le pavillon privé est réservé aux invités du Fondateur.";
          this.envoyer(ws, { t: "sortir", x: zone.sortie.x, z: zone.sortie.z, message: pourquoi });
          return;
        }
        // l'espace Late : au moins 1 000 000 F (ou un soir de fete) ; une fois entre, on y reste meme si l'on perd au casino
        if (enVille) {
          const l = Ville.versLocal(x, z);
          if (this.pv.dansLate(l.x, l.z)) {
            if (!moi.passLate) {
              // un passager entre avec son conducteur s'il a lui-meme acces a Late
              const cond = this.passagers?.get(moi.id);
              if (this.accesLate(moi.id) || (cond !== undefined && this.etats.get(cond)?.passLate)) moi.passLate = true;
              else {
                const s = Ville.versMonde(this.pv.LATE.sortie.x, this.pv.LATE.sortie.z);
                this.envoyer(ws, { t: "sortir", x: s.x, z: s.z, message: "Laté est réservé aux membres qui ont au moins 1 000 000 F sur leur compte." });
                return;
              }
            }
          } else moi.passLate = false;
        }
        // anti-teleportation : le navigateur n'est cru que s'il est arrive la a une vitesse possible (voir deplacementPermis)
        if (!this.deplacementPermis(ws, moi, x, z, this.codePermis(moi, bornes(Math.round(m.a), 0, CODE_MAX)), maintenant)) return;
        // la vitesse du dernier pas (m/s) : les sports refusent un joueur dont la position « saute »
        moi.vit = maintenant > moi.bouge ? Math.hypot(x - moi.x, z - moi.z) / ((maintenant - moi.bouge) / 1000) : 0;
        moi.bouge = maintenant;
        moi.x = x;
        moi.z = z;
        // la course chronometree du monde : les portes passees (dans l'ordre libre ; un ovale finit a sa porte de depart, une piste ouverte a l'autre bout)
        if (moi.mon?.course && paysMonde) {
          const k = moi.mon.course; const c = CircuitsMonde[paysMonde]?.[k.id];
          if (c && !k.fini) {
            const lx = x - RM.x0; const lz = z - RM.z0; const dep = k.px !== undefined && Math.hypot(lx - k.px, lz - k.pz) < 250 ? [k.px, k.pz] : [lx, lz];        // (le segment parcouru depuis la derniere position : un telephone qui rame ne rate pas une porte)
            c.p.forEach(([px, pz], i) => { if (distSegment(px, pz, dep[0], dep[1], lx, lz) <= MiniActivites.PORTE_R) { if (k.depart < 0) k.depart = i; k.vus |= 1 << i; if (k.vus === (1 << c.p.length) - 1 && (c.f ? i === k.depart : i !== k.depart)) k.fini = maintenant; } });
            k.px = lx; k.pz = lz;
          }
        }
        moi.r = bornes(m.r, -10, 10);
        if (paysMonde) { this.paysPos.set(moi.id, { x, z, r: moi.r, t: maintenant }); this.paysSale.add(moi.id); }      // (memoire seulement ; ecrit avec les positions)
        moi.ts = Number.isFinite(m.s) && m.s > 0 && m.s < 1e6 ? Math.round(m.s) : 0;     // (horloge de l'emetteur, modulo 1 000 000 ms)
        const vx = Number.isFinite(m.vx) ? Math.round(bornes(m.vx, -400, 400) * 10) / 10 : 0;
        const vz = Number.isFinite(m.vz) ? Math.round(bornes(m.vz, -400, 400) * 10) / 10 : 0;
        // demarrage, arret, virage : relaye presque tout de suite (le reste attend le paquet groupe)
        const brusque = Math.hypot(vx - (moi.vx || 0), vz - (moi.vz || 0)) > Math.max(0.6, 0.12 * Math.hypot(vx, vz));
        moi.vx = vx;
        moi.vz = vz;
        moi.ping = Number.isFinite(m.p) ? Math.round(bornes(m.p, 0, 2000)) : 0;
        moi.a = this.codePermis(moi, bornes(Math.round(m.a), 0, CODE_MAX));
        // (en ville, on monte sur les toits de sa maison ; en helicoptere ou en jet, pilote ET passagers volent)
        const pilote = this.passagers?.get(moi.id);
        const aPilote = pilote !== undefined ? this.etats.get(pilote)?.a : null;
        moi.y = bornes(m.y, -16, codeAir(moi.a) || codeAir(aPilote) || this.aeroS?.get(moi.id)?.para ? 330 : 16);
        this.tickVie(moi, maintenant);
        try { this.tickEvenements(moi, maintenant); } catch (e) { console.error("evenements", e?.message); }
        try { this.tickSims?.(moi, maintenant); } catch (e) { console.error("sims", e?.message); }
        try { this.suiviAction(moi, maintenant); } catch (e) { console.error("action", e?.message); }
        try { this.tickPlongee(moi, maintenant); } catch (e) { console.error("plongee", e?.message); }
        try { this.tickReparation?.(moi, maintenant); } catch (e) { console.error("reparation", e?.message); }
        // premier passage en ville : l'objectif « prendre la navette »
        if (enVille && !moi.villeVue) { moi.villeVue = true; this.objectif(moi.id, "ville"); }
        // un gardien qui quitte sa cage n'est plus gardien ; loin du terrain, on n'est plus dans une equipe (villa ET ville)
        if (moi.rq) {
          const D = Rally.COURTS[moi.rq.court];
          if (Math.hypot(moi.x - D.cx, moi.z - D.cz) > D.rayon + 8) { const c = this.rallyCourts[moi.rq.court]; delete moi.rq; moi.sauve = 0; this.verifierCote(c); this.diffuserRally(c); }
        }
        this.suiviSport(ws, moi, maintenant);
        this.siteVille.suiviSport(ws, moi, maintenant);
        if (maintenant - moi.sauve > 2000) { moi.sauve = maintenant; this.garderEtat(ws, moi); }
        this.garderPositions(maintenant);
        this.sales.add(moi.id);
        this.salesLent.add(moi.id);
        this.planifierPaquet(brusque ? FLUSH_BRUSQUE_MS : moi.a >= 21 ? FLUSH_VEH_MS : FLUSH_MS);
        return;
      }
      case "dit": {
        const texte = nettoyer(m.texte, 200);
        if (!texte || maintenant - (moi.dit || 0) < 1200) return;
        if (this.muets[moi.id] > maintenant) return this.envoyer(ws, { t: "erreur", message: "L’admin vous a rendu muet pour un moment." });
        moi.dit = maintenant;
        // la discussion d'un espace ferme (VIP, pavillon, Baddies) : seuls ceux qui y sont la lisent, et elle n'est pas gardee
        if (m.espace) {
          const espace = espaceDe(moi, this.pv);
          if (!espace) return this.envoyer(ws, { t: "erreur", message: "Vous n’êtes plus dans un espace fermé : votre message n’est pas parti." });
          const message = { t: "dit-espace", espace, nomEspace: nomEspace(espace, this.pv), id: moi.id, nom: moi.nom, couleur: moi.couleur, role: moi.role, texte, quand: maintenant };
          for (const e of this.etats.values()) if (espaceDe(e, this.pv) === espace) this.envoyerA(e.id, message);
          return;
        }
        this.parlerA(moi);
        // « ici » : ceux qui sont autour (40 m, dans le meme monde) ; « clan » : ceux de son clan
        if (m.portee === "ici" || m.portee === "clan") {
          const message = { t: "dit-groupe", portee: m.portee, id: moi.id, nom: moi.nom, couleur: moi.couleur, role: moi.role, clan: moi.clan, texte, quand: maintenant };
          if (m.portee === "clan" && !moi.clan) return this.envoyer(ws, { t: "erreur", message: "Vous n’avez pas encore de clan." });
          for (const e of this.etats.values()) {
            const ok = m.portee === "ici" ? (e.x - moi.x) ** 2 + (e.z - moi.z) ** 2 < RAYON_ICI * RAYON_ICI : e.clan === moi.clan;
            if (ok && (e.id === moi.id || !this.bloque(e.id, moi.id))) this.envoyerA(e.id, message);
          }
          return;
        }
        if (this.devinerMime(moi, texte)) return;
        const message = { t: "dit", n: `${maintenant.toString(36)}${moi.id.toString(36)}`, id: moi.id, nom: moi.nom, couleur: moi.couleur, role: moi.role, clan: moi.clan, texte, quand: maintenant };
        this.historique = [...this.historique, message].slice(-30);
        this.ctx.storage.put("historique", this.historique);
        // ceux qui ont bloque l'auteur ne recoivent pas son message
        const texteMessage = JSON.stringify(message);
        for (const w of this.sockets()) { const e = this.etatDe(w); if (e && !this.bloque(e.id, moi.id)) this.envoyer(w, texteMessage); }
        return;
      }
      case "mp": {
        const texte = nettoyer(m.texte, 300);
        const a = Number(m.a);
        if (!texte || !Number.isInteger(a) || a === moi.id || maintenant - (moi.mp || 0) < 700) return;
        if (this.muets[moi.id] > maintenant) return this.envoyer(ws, { t: "erreur", message: "L’admin vous a rendu muet pour un moment." });
        const cible = this.etats.get(a);
        if (!cible || !this.ctx.getWebSockets(String(a)).length) return this.envoyer(ws, { t: "erreur", message: "Cette personne n’est plus dans la villa." });
        if (this.bloque(a, moi.id)) return this.envoyer(ws, { t: "erreur", message: "Cette personne ne reçoit pas vos messages." });
        this.parlerA(moi, a);
        moi.mp = maintenant;
        const n = `${maintenant.toString(36)}${moi.id.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
        const message = { t: "mp", n, de: moi.id, nom: moi.nom, couleur: moi.couleur, a, anom: cible.nom, texte, quand: maintenant };
        this.envoyerA(a, message);
        this.envoyer(ws, message);
        await this.retenirEmpreinte(n, message);
        return;
      }
      // Signaler un message prive recu (insulte, harcelement...) : c'est la personne qui le RECOIT qui choisit de le
      // montrer a l'admin. Le serveur verifie qu'il a bien ete envoye (empreinte) ; il ne garde que les signalements.
      case "signaler": {
        if (maintenant - (moi.signale || 0) < 5000) return this.envoyer(ws, { t: "erreur", message: "Un signalement à la fois : patientez quelques secondes." });
        const texte = nettoyer(m.texte, 300);
        const de = Number(m.de);
        if (!texte || !Number.isInteger(de) || de === moi.id) return;
        moi.signale = maintenant;
        const e = this.empreintesMp.get(String(m.n || ""));
        const verifie = Boolean(e && e.h === await empreinte(`${de}|${moi.id}|${texte}`));
        const liste = (await this.ctx.storage.get("signalements")) || [];
        liste.push({ id: `${maintenant.toString(36)}${moi.id.toString(36)}`, par: moi.id, parNom: moi.nom, de, deNom: nettoyer(m.nom, 40) || this.etats.get(de)?.nom || `Membre n°${de}`, texte, motif: nettoyer(m.motif, 60), verifie, quand: maintenant, traite: false });
        await this.ctx.storage.put("signalements", liste.slice(-SIGNALEMENTS_MAX));
        for (const w of this.sockets()) if (this.etatDe(w)?.role === "admin") this.envoyer(w, { t: "signalement-nouveau" });
        return this.envoyer(ws, { t: "achat", texte: "🚩 Merci : le message a été signalé à l’administrateur.", prix: 0 });
      }
      case "geste": {
        if (!GESTES.includes(m.geste) || maintenant - (moi.geste || 0) < 300) return;
        moi.geste = maintenant;
        this.diffuserPres(moi.x, moi.z, RAYON_INTERET + 8, { t: "geste", id: moi.id, geste: m.geste });
        return;
      }
      case "interaction":
        return this.interaction(ws, moi, m, maintenant);
      case "reglage":
        // garde dans la piece jointe de la connexion : l'objet peut s'endormir et oublier sa memoire
        moi.sansGifles = Boolean(m.sansGifles);
        this.garderEtat(ws, moi);
        return;
      case "avatar": {
        // (garde-robe : les tenues enregistrees restent, une piece payante non possedee est retiree : ville-garderobe.js)
        this.changerAvatar(ws, moi, m, (e) => this.diffuser({ t: "avatar", id: e.id, avatar: avecBijoux(e) }, ws));
        return;
      }
      case "table":
        return this.table(ws, moi, m);
      case "salon":
        return this.salon(ws, moi, m);
      case "combat":
        return this.combat(ws, moi, m, maintenant);
      case "ballon":
        return this.siteDe(m).frapper(ws, moi, m, maintenant);
      case "foot":
        return this.siteDe(m).actionFoot(ws, moi, m, maintenant);
      case "rally":
        return this.actionRally(ws, moi, m, maintenant);
      case "basket":
        return this.siteDe(m).actionBasket(ws, moi, m, maintenant);
      case "course":
        return this.actionCourse(ws, moi, m, maintenant);
      case "terrain":
        return this.siteDe(m).actionTerrain(ws, moi, m, maintenant);
      case "mime":
        return this.actionMime(ws, moi, m, maintenant);
      case "appel":
        return this.appel(ws, moi, m, maintenant);
      case "serpent":
        return this.actionSerpent(ws, moi, m, maintenant);
      case "vie":
        return this.actionVie(ws, moi, m, maintenant);
      case "blocs":
        return this.actionBlocs(ws, moi, m);
      case "epreuve":
        return this.actionEpreuve(ws, moi, m, maintenant);
      case "concours":
        return this.actionConcours(ws, moi, m, maintenant);
      case "tel":
        return this.actionTel(ws, moi, m);
      case "vocal":
        return this.actionVocal(ws, moi, m, maintenant);
      case "photo":
        return this.actionPhoto(ws, moi, m, maintenant);
      case "admin":
        if (moi.role !== "admin") return this.envoyer(ws, { t: "erreur", message: "Réservé à l’admin." });
        return this.pouvoir(ws, moi, m, maintenant);
      default:
    }
  }

  // Les propositions en cours vivent aussi au stockage : quand la salle s'endort (rien ne se passe quelques secondes), sa memoire est
  // perdue, et une reponse arrivait devant une demande « inconnue » : la proposition « expirait » en silence apres 10 a 60 s.
  async chargerDemandes() {
    if (this.demandes) return;
    const gardees = (await this.ctx.storage.get("demandes-gestes")) || {};
    this.demandes = new Map(Object.entries(gardees));
  }

  sauverDemandes() {
    const limite = Date.now() - 5 * 60_000;
    for (const [k, t] of this.demandes) if (t < limite) this.demandes.delete(k);
    this.ctx.storage.put("demandes-gestes", Object.fromEntries(this.demandes)).catch((e) => console.error("demandes", e?.message));
  }

  // ------------------------------------------------------------------ gestes a deux (calin, check, poignee de main, gifle)
  // Le calin, le check, la poignee de main et la bise se demandent : l'autre accepte ou refuse.
  // La gifle (pour rire) part tout de suite, sauf chez ceux qui les ont refusees.
  async interaction(ws, moi, m, maintenant) {
    const TYPES = { calin: "un câlin", check: "un check", poignee: "une poignée de main", bise: "une bise", gifle: "une gifle" };
    const type = m.type;
    const autre = this.etatDeId(Number(m.a));
    if (!TYPES[type] || !autre || autre.id === moi.id) return;
    await this.chargerDemandes();
    const pres = Math.hypot(autre.x - moi.x, autre.z - moi.z) < 3.2;
    if (m.reponse !== undefined) {
      // reponse a une demande recue
      const cle = `${autre.id}>${moi.id}:${type}`;
      const d = this.demandes.get(cle);
      this.demandes.delete(cle);
      this.sauverDemandes();
      if (!d || maintenant - d > PROPOSITION_MS) {
        // trop tard (ou jamais proposee) : les DEUX le savent, au lieu d'un silence
        this.envoyer(ws, { t: "erreur", message: `La proposition de ${autre.nom} a expiré.` });
        if (d) this.envoyerA(autre.id, { t: "interaction-expire", de: moi.id, nom: moi.nom, type, texte: `${moi.nom} n’a pas répondu à temps : proposition expirée.` });
        return;
      }
      if (!m.reponse) return this.envoyerA(autre.id, { t: "interaction-refus", de: moi.id, nom: moi.nom, type });
      this.diffuserPres(moi.x, moi.z, RAYON_INTERET, { t: "interaction", de: autre.id, a: moi.id, type });
      return;
    }
    if (maintenant - (moi.inter || 0) < 1500) return;
    moi.inter = maintenant;
    if (!pres) return this.envoyer(ws, { t: "erreur", message: "Approchez-vous d’abord de cette personne." });
    if (this.muets[moi.id] > maintenant) return this.envoyer(ws, { t: "erreur", message: "L’admin vous a mis en pause pour un moment." });
    if (type === "gifle") {
      if (autre.sansGifles || this.bloque(autre.id, moi.id)) return this.envoyer(ws, { t: "erreur", message: `${autre.nom} ne veut pas de gifles.` });
      this.diffuserPres(moi.x, moi.z, RAYON_INTERET, { t: "interaction", de: moi.id, a: autre.id, type });
      return;
    }
    if (this.bloque(autre.id, moi.id)) return this.envoyer(ws, { t: "erreur", message: "Cette personne ne reçoit pas vos demandes." });
    if (type === "check" || type === "poignee") this.compter(moi.id, "geste");
    this.demandes.set(`${moi.id}>${autre.id}:${type}`, maintenant);
    this.sauverDemandes();
    this.envoyerA(autre.id, { t: "interaction-demande", de: moi.id, nom: moi.nom, type, texte: `${moi.nom} vous propose ${TYPES[type]}.` });
  }

  // ------------------------------------------------------------------ l'espace jeux : les appels a jouer
  // Un appel : { id, de: { id, nom, couleur }, jeu, lieu, places, pour: [{ id, nom }] (vide = tout le monde),
  // oui: [{ id, nom }], non: [ids], quand }. Il n'apparait pas au milieu de l'ecran : il attend dans l'espace jeux
  // de chacun (un compteur sur 🎮). Seule une invitation adressee a quelqu'un le previent vraiment.
  // Il s'efface quand il est complet, annule, trop vieux, ou quand son auteur quitte la villa.
  vueAppel(a) {
    return { id: a.id, de: a.de, jeu: a.jeu, nom: JEUX_APPEL[a.jeu]?.nom || a.jeu, lieu: a.lieu, places: a.places, oui: a.oui.map((o) => o.nom), pour: a.pour.map((p) => p.nom), cible: a.pour.length > 0, quand: a.quand };
  }

  appelsPour(id) {
    return this.appels
      .filter((a) => a.de.id === id || !a.pour.length || a.pour.some((p) => p.id === id))
      .map((a) => ({ ...this.vueAppel(a), moi: a.de.id === id, pourMoi: a.pour.some((p) => p.id === id), repondu: a.oui.some((o) => o.id === id) || a.non.includes(id) }));
  }

  diffuserAppels() {
    for (const ws of this.sockets()) {
      const e = this.etatDe(ws);
      if (e) this.envoyer(ws, { t: "appels", liste: this.appelsPour(e.id) });
    }
  }

  present(id) {
    return this.ctx.getWebSockets(String(id)).some((w) => !this.ctx.getTags(w).includes("refuse"));
  }

  nettoyerAppels(maintenant = Date.now()) {
    const avant = this.appels.length;
    this.appels = this.appels.filter((a) => maintenant - a.quand < APPEL_DUREE && a.oui.length < a.places && this.present(a.de.id));
    return this.appels.length !== avant;
  }

  // Une table ou un salon libre pour ce jeu (sinon le premier : on y verra qui est assis).
  lieuLibre(jeu) {
    const J = JEUX_APPEL[jeu];
    const libre = (l) => (this.tables[l] ? !this.tables[l].sieges.blanc && !this.tables[l].sieges.noir : this.salons[l] ? !this.salons[l].places.some(Boolean) : true);
    return J.lieux.find(libre) || J.lieux[0];
  }

  async appel(ws, moi, m, maintenant) {
    const erreur = (texte) => this.envoyer(ws, { t: "erreur", message: texte });
    this.nettoyerAppels(maintenant);
    if (m.action === "creer") {
      const J = entree(JEUX_APPEL, m.jeu);
      if (!J) return erreur("Jeu inconnu.");
      if (this.muets[moi.id] > maintenant) return erreur("L’admin vous a mis en pause pour un moment.");
      if (maintenant - (moi.appel || 0) < 4000) return erreur("Doucement : attendez quelques secondes.");
      if (this.appels.filter((a) => a.de.id === moi.id).length >= 3) return erreur("Vous avez déjà 3 appels en cours : annulez-en un.");
      if (this.appels.length >= 60) return erreur("Trop d’appels en cours : réessayez dans un moment.");
      moi.appel = maintenant;
      const lieu = J.lieux.includes(m.lieu) ? m.lieu : this.lieuLibre(m.jeu);
      const places = Math.max(1, Math.min(J.max, Math.round(Number(m.places) || 1)));
      const pour = [];
      for (const id of new Set((Array.isArray(m.pour) ? m.pour : []).map(Number))) {
        if (id === moi.id || pour.length >= 12) continue;
        const w = this.ctx.getWebSockets(String(id)).find((x) => !this.ctx.getTags(x).includes("refuse"));
        const e = w && this.etatDe(w);
        if (e) pour.push({ id, nom: e.nom });
      }
      // la meme invitation (meme jeu, meme table, memes personnes) n'est jamais envoyee deux fois : on garde la premiere
      const cle = (x) => `${x.jeu}|${x.lieu}|${x.pour.map((p) => p.id).sort().join(",")}`;
      const deja = this.appels.find((x) => x.de.id === moi.id && cle(x) === cle({ jeu: m.jeu, lieu, pour }));
      if (deja) return this.envoyer(ws, { t: "appel-ok", appel: this.vueAppel(deja), message: "Cette invitation est déjà envoyée : elle attend leur réponse." });
      const a = { id: `${moi.id}-${maintenant.toString(36)}`, de: { id: moi.id, nom: moi.nom, couleur: moi.couleur }, jeu: m.jeu, lieu, places, pour, oui: [], non: [], quand: maintenant };
      this.appels.push(a);
      await this.ctx.storage.put("appels", this.appels);
      this.diffuserAppels();
      for (const p of pour) if (!this.bloque(p.id, moi.id)) this.envoyerA(p.id, { t: "appel-invitation", appel: { ...this.vueAppel(a), pourMoi: true } });
      return this.envoyer(ws, { t: "appel-ok", appel: this.vueAppel(a), message: pour.length ? `Invitation envoyée à ${pour.map((p) => p.nom).join(", ")}.` : "Votre appel attend dans l’espace jeux de tout le monde." });
    }
    const a = this.appels.find((x) => x.id === String(m.id));
    if (!a) {
      if (m.action === "repondre") this.envoyer(ws, { t: "appels", liste: this.appelsPour(moi.id) });
      return erreur("Cet appel n’existe plus (complet, annulé ou trop ancien).");
    }
    if (m.action === "annuler") {
      if (a.de.id !== moi.id) return;
      this.appels = this.appels.filter((x) => x !== a);
      for (const o of a.oui) this.envoyerA(o.id, { t: "appel-annule", appel: this.vueAppel(a) });
    } else if (m.action === "repondre") {
      if (a.de.id === moi.id) return;
      if (a.pour.length && !a.pour.some((p) => p.id === moi.id)) return erreur("Cette invitation ne vous est pas adressée.");
      if (a.oui.some((o) => o.id === moi.id) || a.non.includes(moi.id)) return;
      if (m.oui) {
        a.oui.push({ id: moi.id, nom: moi.nom });
        this.envoyer(ws, { t: "appel-go", appel: this.vueAppel(a), equipe: 1 });
        this.envoyerA(a.de.id, { t: "appel-reponse", appel: this.vueAppel(a), oui: true, id: moi.id, nom: moi.nom });
        if (a.oui.length >= a.places) this.appels = this.appels.filter((x) => x !== a);
      } else {
        a.non.push(moi.id);
        this.envoyerA(a.de.id, { t: "appel-reponse", appel: this.vueAppel(a), oui: false, id: moi.id, nom: moi.nom });
        if (a.pour.length && a.pour.every((p) => a.non.includes(p.id))) this.appels = this.appels.filter((x) => x !== a);
      }
    } else {
      return;
    }
    await this.ctx.storage.put("appels", this.appels);
    this.diffuserAppels();
  }

  // ------------------------------------------------------------------ le Serpent a deux (borne d'arcade)
  // Deux joueurs sur la meme grille (lib/jeux/serpent.js) ; la partie avance ICI, un pas toutes les PAS_MS, et
  // l'etat part aux deux joueurs. Un duel a la fois a la borne ; le premier qui demande attend (« attente »).
  vueSerpent() {
    const p = this.serpent.partie;
    if (!p) return null;
    return {
      ids: p.joueurs.map((j) => j.id), noms: p.joueurs.map((j) => j.nom), n: Serpent.N,
      reste: Math.max(0, Serpent.DUREE_MS - (Date.now() - p.debut)),
      etat: { serpents: p.etat.serpents.map((s) => ({ corps: s.corps, score: s.score, vivant: s.vivant })), pommes: p.etat.pommes, fin: p.etat.fin },
    };
  }

  diffuserSerpent() {
    const vue = this.vueSerpent();
    if (!vue) return;
    const texte = JSON.stringify({ t: "serpent", partie: vue });
    for (const id of vue.ids) this.envoyerA(id, texte);
  }

  async actionSerpent(ws, moi, m, maintenant) {
    const S = this.serpent;
    const p = S.partie && !S.partie.etat.fin ? S.partie : null;
    const idx = p ? p.joueurs.findIndex((j) => j.id === moi.id) : -1;
    if (m.action === "dir") {
      if (idx >= 0) Serpent.tourner(p.etat, idx, m.d);
      return;
    }
    if (m.action === "quitter") {
      if (S.attente?.id === moi.id) S.attente = null;
      if (idx >= 0) await this.finSerpent({ gagnant: 1 - idx, raison: `${moi.nom} a quitté la partie.` });
      return;
    }
    if (m.action !== "rejoindre" || idx >= 0) return;
    if (p) return this.envoyer(ws, { t: "erreur", jeu: "serpent", message: "Un duel est déjà en cours à la borne : attendez la fin." });
    if (S.attente && S.attente.id !== moi.id && this.present(S.attente.id)) {
      const autre = S.attente;
      S.attente = null;
      S.partie = { joueurs: [autre, { id: moi.id, nom: moi.nom }], etat: Serpent.nouvelle(Math.random), debut: maintenant };
      // les appels au Serpent de ces deux joueurs n'ont plus lieu d'etre
      const avant = this.appels.length;
      this.appels = this.appels.filter((a) => !(a.jeu === "serpent" && (a.de.id === autre.id || a.de.id === moi.id)));
      if (this.appels.length !== avant) { await this.ctx.storage.put("appels", this.appels); this.diffuserAppels(); }
      this.diffuserSerpent();
      this.pasSerpent();
      return;
    }
    S.attente = { id: moi.id, nom: moi.nom };
    this.envoyer(ws, { t: "serpent", attente: true });
  }

  pasSerpent() {
    clearTimeout(this.minuteurSerpent);
    const p = this.serpent.partie;
    if (!p || p.etat.fin) return;
    this.minuteurSerpent = setTimeout(async () => {
      if (this.serpent.partie !== p || p.etat.fin) return;
      Serpent.avancer(p.etat, Math.random, Date.now() - p.debut);
      if (p.etat.fin) return this.finSerpent(p.etat.fin);
      this.diffuserSerpent();
      this.pasSerpent();
    }, Serpent.PAS_MS);
  }

  async finSerpent(fin) {
    const p = this.serpent.partie;
    if (!p || p.fini) return;
    p.fini = true;
    clearTimeout(this.minuteurSerpent);
    if (!p.etat.fin) p.etat.fin = fin;
    this.diffuserSerpent();
    this.serpent.partie = null;
    const g = p.etat.fin.gagnant;
    if (g === 0 || g === 1) await this.victoire("serpent-duel", p.joueurs[g].id, 2);
    try { await this.reglerParis?.("serpent-duel", g === 0 || g === 1 ? p.joueurs[g].id : null, p.joueurs.map((j) => j.id)); } catch (e) { console.error("paris", e?.message); }
  }

  // ------------------------------------------------------------------ empreintes des messages prives (signalements)
  async retenirEmpreinte(n, message) {
    const t = message.quand;
    for (const [k, e] of this.empreintesMp) { if (e.quand > t - EMPREINTES_MS && this.empreintesMp.size < EMPREINTES_MAX) break; this.empreintesMp.delete(k); }
    this.empreintesMp.set(n, { h: await empreinte(`${message.de}|${message.a}|${message.texte}`), quand: t });
  }

  // ------------------------------------------------------------------ pouvoirs de l'admin
  async pouvoir(ws, moi, m, maintenant) {
    const cible = Number.isInteger(Number(m.cible)) ? this.etats.get(Number(m.cible)) : null;
    const ok = (texte) => this.envoyer(ws, { t: "admin-ok", message: texte });
    const presents = () => this.sockets().map((w) => this.etatDe(w)).filter(Boolean);
    switch (m.action) {
      case "annonce": {
        const texte = nettoyer(m.texte, 240);
        if (!texte) return;
        this.diffuser({ t: "annonce", texte, de: moi.nom, quand: maintenant });
        return ok("Annonce envoyée à toute la villa.");
      }
      case "convoquer":
        if (!cible) return ok("Personne introuvable.");
        this.envoyerA(cible.id, { t: "convoque", x: moi.x + 1.2, z: moi.z + 1.2, par: moi.nom, admin: true });
        return ok(`${cible.nom} arrive près de vous.`);
      case "rassembler": {
        const autres = presents().filter((e) => e.id !== moi.id);
        autres.forEach((e, i) => {
          const a = (i / Math.max(1, autres.length)) * Math.PI * 2;
          const r = 2 + Math.floor(i / 16) * 1.2;
          this.envoyerA(e.id, { t: "convoque", x: moi.x + Math.cos(a) * r, z: moi.z + Math.sin(a) * r, par: moi.nom, admin: true, tous: true });
        });
        return ok(`${autres.length} personne(s) rassemblée(s) autour de vous.`);
      }
      case "aller":
        if (!cible) return ok("Personne introuvable.");
        return this.envoyer(ws, { t: "aller", x: cible.x + 1, z: cible.z + 1 });
      case "muet": {
        if (!cible) return ok("Personne introuvable.");
        const minutes = bornes(m.minutes || 10, 1, 24 * 60);
        this.muets[cible.id] = maintenant + minutes * 60_000;
        await this.ctx.storage.put("muets", this.muets);
        this.envoyerA(cible.id, { t: "muet", jusqu: this.muets[cible.id] });
        return ok(`${cible.nom} est muet pendant ${minutes} min.`);
      }
      case "demuet":
        if (!cible) return ok("Personne introuvable.");
        delete this.muets[cible.id];
        await this.ctx.storage.put("muets", this.muets);
        this.envoyerA(cible.id, { t: "muet", jusqu: 0 });
        return ok(`${cible.nom} peut de nouveau parler.`);
      case "expulser":
      case "bannir": {
        if (!cible || cible.id === moi.id) return ok("Personne introuvable.");
        const definitif = m.action === "bannir";
        const minutes = bornes(m.minutes || 30, 1, 7 * 24 * 60);
        this.bannis[cible.id] = { nom: cible.nom, jusqu: definitif ? null : maintenant + minutes * 60_000, raison: nettoyer(m.raison, 120), par: moi.nom, le: maintenant };
        await this.ctx.storage.put("bannis", this.bannis);
        for (const w of this.ctx.getWebSockets(String(cible.id))) {
          this.envoyer(w, { t: "banni", jusqu: this.bannis[cible.id].jusqu, raison: this.bannis[cible.id].raison });
          try { w.close(4003, "Banni de la villa"); } catch { /* deja fermee */ }
        }
        return ok(definitif ? `${cible.nom} est banni de la villa.` : `${cible.nom} est expulsé pour ${minutes} min.`);
      }
      case "debannir": {
        const id = Number(m.id);
        if (!this.bannis[id]) return ok("Ce membre n’est pas banni.");
        const nom = this.bannis[id].nom;
        delete this.bannis[id];
        await this.ctx.storage.put("bannis", this.bannis);
        return ok(`${nom} peut revenir dans la villa.`);
      }
      case "inviter":
      case "retirer": {
        // retirer un invite absent de la villa : on le raye simplement de la liste
        if (!cible && m.action === "retirer" && this.invites.includes(Number(m.cible))) {
          this.invites = this.invites.filter((i) => i !== Number(m.cible));
          await this.ctx.storage.put("invites", this.invites);
          return ok("Invitation retirée.");
        }
        if (!cible) return ok("Personne introuvable.");
        if (m.action === "inviter" && !this.invites.includes(cible.id)) this.invites.push(cible.id);
        if (m.action === "retirer") this.invites = this.invites.filter((i) => i !== cible.id);
        await this.ctx.storage.put("invites", this.invites);
        const invite = this.invites.includes(cible.id);
        this.envoyerA(cible.id, { t: "invite", invite, par: moi.nom });
        if (!invite && dans(ZONE_PRIVEE, cible.x, cible.z)) this.envoyerA(cible.id, { t: "sortir", x: ZONE_PRIVEE.sortie.x, z: ZONE_PRIVEE.sortie.z, message: "Le Fondateur vous raccompagne à la sortie du pavillon." });
        return ok(invite ? `${cible.nom} peut entrer dans votre pavillon.` : `${cible.nom} n’a plus accès au pavillon.`);
      }
      case "effacer": {
        const n = String(m.n || "");
        const avant = this.historique.length;
        this.historique = this.historique.filter((x) => x.n !== n);
        if (this.historique.length !== avant) await this.ctx.storage.put("historique", this.historique);
        this.diffuser({ t: "efface", n });
        return ok("Message retiré de la discussion.");
      }
      case "vider":
        this.historique = [];
        await this.ctx.storage.put("historique", this.historique);
        this.diffuser({ t: "efface", tout: true });
        return ok("Discussion générale vidée.");
      // les messages signales par ceux qui les ont recus (les messages prives, eux, ne sont lisibles par personne)
      case "signalements": {
        const liste = (await this.ctx.storage.get("signalements")) || [];
        return this.envoyer(ws, { t: "admin-signalements", liste: liste.slice().reverse() });
      }
      case "signalement-traite": {
        const liste = (await this.ctx.storage.get("signalements")) || [];
        const x = liste.find((y) => y.id === String(m.id));
        if (x) { x.traite = true; await this.ctx.storage.put("signalements", liste); }
        return this.envoyer(ws, { t: "admin-signalements", liste: liste.slice().reverse() });
      }
      case "finir-matchs": {
        // l'admin arrete les matchs en cours (terrain a liberer, match abandonne) et les entrainements solo
        for (const c of Object.values(this.rallyCourts)) { for (const e of this.joueursRally(c)) delete e.rq; c.match = null; c.balle = { etat: "attente" }; c.taille = 1; if (c.id === "terrain") c.sport = "foot"; this.diffuserRally(c); }
        for (const S of [this, this.siteVille]) S.finirMatchsSport();
        this.reservations = {};
        this.siteVille.reservations = {};
        return ok("Matchs arrêtés : les terrains sont libres.");
      }
      case "liberer": {
        const id = String(m.table || "");
        if (this.tables[id]) { this.tables[id] = nouvelleTable(id); this.diffuserTables(id); }
        else if (this.salons[id]) { this.salons[id] = nouveauSalon(id); this.diffuserSalon(this.salons[id]); }
        else if (id === "ring") { this.ring = nouveauRing(); this.diffuserRing(); }
        else return ok("Table inconnue.");
        await this.garder();
        return ok("Table libérée.");
      }
      case "liste":
        return this.envoyer(ws, {
          t: "admin-liste", presents: presents().length, max: MAX_VISITEURS,
          bannis: Object.entries(this.bannis).map(([id, b]) => ({ id: Number(id), ...b })),
          muets: Object.entries(this.muets).filter(([, t]) => t > maintenant).map(([id, t]) => ({ id: Number(id), nom: this.etats.get(Number(id))?.nom || `Membre ${id}`, jusqu: t })),
          invites: this.invites.map((id) => ({ id, nom: this.etats.get(id)?.nom || `Membre ${id}` })),
        });
      default:
    }
  }

  // ------------------------------------------------------------------ echecs et dames (tables a deux)
  diffuserTables(id) {
    const liste = id ? [this.tables[id]] : Object.values(this.tables);
    for (const t of liste) this.diffuser({ t: "table", table: vueTable(t) });
  }

  assisAilleurs(id, sauf) {
    for (const t of Object.values(this.tables)) if (t.id !== sauf && ["blanc", "noir"].some((c) => t.sieges[c]?.id === id)) return true;
    for (const s of Object.values(this.salons)) if (s.id !== sauf && s.places.some((p) => p?.id === id)) return true;
    if (sauf !== "ring" && (this.ring.rouge?.id === id || this.ring.bleu?.id === id)) return true;
    return false;
  }

  async garder() {
    await this.ctx.storage.put({ tables: this.tables, salons: this.salons, ring: this.ring, mime: this.mime });
  }

  async table(ws, moi, m) {
    const t = entree(this.tables, m.table);
    const erreur = (texte) => this.envoyer(ws, { t: "erreur", table: m.table, message: texte });
    if (!t) return erreur("Table inconnue.");
    const monSiege = ["blanc", "noir"].find((c) => t.sieges[c] && t.sieges[c].id === moi.id);
    if (m.action === "asseoir") {
      if (monSiege) return;
      if (this.assisAilleurs(moi.id, t.id)) return erreur("Vous êtes déjà assis à une autre table.");
      const voulu = m.couleur === "noir" ? "noir" : m.couleur === "blanc" ? "blanc" : (t.sieges.blanc ? "noir" : "blanc");
      if (t.sieges[voulu]) return erreur("Cette place est prise.");
      t.sieges[voulu] = { id: moi.id, nom: moi.nom, couleur: moi.couleur };
      if (t.sieges.blanc && t.sieges.noir && (!t.partie || t.partie.fin)) this.commencer(t);
    } else if (m.action === "lever") {
      if (!monSiege) return;
      if (t.partie && !t.partie.fin && t.partie.coups.length) await this.finir(t, { gagnant: monSiege === "blanc" ? "noir" : "blanc", raison: `${moi.nom} a quitté la table.` });
      t.sieges[monSiege] = null;
      if (t.partie && !t.partie.fin) t.partie = null;
    } else if (m.action === "pret") {
      // « je vois l'echiquier » : la pendule demarre quand les deux joueurs l'ont dit
      const p = t.partie;
      if (!monSiege || !p || p.fin || !p.attente) return;
      if (!p.prets.includes(monSiege)) p.prets.push(monSiege);
      if (!(p.prets.includes("blanc") && p.prets.includes("noir"))) return;
      this.armerTable(t);
    } else if (m.action === "abandon") {
      if (!monSiege || !t.partie || t.partie.fin) return;
      await this.finir(t, { gagnant: monSiege === "blanc" ? "noir" : "blanc", raison: `${moi.nom} abandonne.` });
    } else if (m.action === "rejouer") {
      if (!monSiege || !t.partie || !t.partie.fin || !t.sieges.blanc || !t.sieges.noir) return;
      [t.sieges.blanc, t.sieges.noir] = [t.sieges.noir, t.sieges.blanc];
      this.commencer(t);
    } else if (m.action === "delai") {
      // on choisit le temps par coup avant de jouer (ou pour la prochaine partie)
      if (!monSiege) return;
      if (t.partie && !t.partie.fin && t.partie.coups.length) return erreur("Le temps se choisit avant le premier coup.");
      const ms = Number(m.ms);
      if (!DELAIS_COUP.includes(ms)) return;
      t.delai = ms;
      const pd = t.partie;
      if (pd && !pd.fin) {
        // un temps choisi : la pendule repart de zero et attend de nouveau que les deux joueurs voient la table
        pd.echeance = 0;
        pd.prets = [];
        pd.vague = (pd.vague || 0) + 1;
        pd.attente = Boolean(ms);
        pd.attenteJusque = ms ? Date.now() + PRET_MAX_MS : 0;
      }
    } else if (m.action === "jouer") {
      if (!monSiege || !t.partie || t.partie.fin) return erreur("Aucune partie en cours à cette table.");
      if (t.partie.tour !== monSiege) return erreur("Ce n’est pas votre tour.");
      try {
        if (t.jeu === "echecs") {
          const partie = new Chess(t.partie.fen);
          const coup = partie.move({ from: String(m.coup?.de || ""), to: String(m.coup?.vers || ""), promotion: ["q", "r", "b", "n"].includes(m.coup?.promotion) ? m.coup.promotion : "q" });
          t.partie.fen = partie.fen();
          t.partie.coups.push(coup.san);
          t.partie.dernier = { de: coup.from, vers: coup.to };
          t.partie.echec = partie.inCheck();
          t.partie.tour = partie.turn() === "w" ? "blanc" : "noir";
          if (partie.isGameOver()) {
            const gagnant = partie.isCheckmate() ? (partie.turn() === "w" ? "noir" : "blanc") : null;
            const raison = partie.isCheckmate() ? "Échec et mat."
              : partie.isStalemate() ? "Pat : partie nulle."
                : partie.isThreefoldRepetition() ? "Répétition de la position : partie nulle."
                  : partie.isInsufficientMaterial() ? "Matériel insuffisant : partie nulle." : "Partie nulle (règle des 50 coups).";
            await this.finir(t, { gagnant, raison });
          }
        } else {
          const etat = { plateau: t.partie.plateau, tour: t.partie.tour === "blanc" ? "b" : "n", coupsDames: t.partie.coupsDames, fin: null, historique: t.partie.coups };
          const { etat: suivant, coup } = Dames.jouer(etat, { chemin: m.coup?.chemin, prises: m.coup?.prises });
          t.partie.plateau = suivant.plateau;
          t.partie.coups = suivant.historique;
          t.partie.coupsDames = suivant.coupsDames;
          t.partie.dernier = { chemin: coup.chemin, prises: coup.prises };
          t.partie.tour = suivant.tour === "b" ? "blanc" : "noir";
          if (suivant.fin) await this.finir(t, { gagnant: suivant.fin.gagnant ? (suivant.fin.gagnant === "b" ? "blanc" : "noir") : null, raison: suivant.fin.raison });
        }
      } catch (e) {
        return erreur(e.message && e.message.length < 120 ? e.message.replace(/^Invalid move.*/, "Coup interdit.") : "Coup interdit.");
      }
    } else {
      return;
    }
    // la pendule : le temps du coup suivant repart a zero (sauf tant que les deux joueurs n'ont pas vu la table)
    if (t.partie && !t.partie.fin && !t.partie.attente) t.partie.echeance = t.delai ? Date.now() + t.delai : 0;
    t.maj = Date.now();
    await this.garder();
    this.diffuserTables(t.id);
    await this.planifier();
  }

  async schema() {
    if (this.schemaPret || !this.env.DB) return;
    await this.env.DB.batch(SCHEMA_VILLA.map((q) => this.env.DB.prepare(q)));
    this.schemaPret = true;
  }

  armerTable(t) {
    const p = t.partie;
    p.attente = false;
    p.attenteJusque = 0;
    p.echeance = t.delai ? Date.now() + t.delai : 0;
  }

  commencer(t) {
    t.partie = nouvellePartie(t.jeu);
    // le temps par coup ne demarre que quand les DEUX joueurs voient l'echiquier (action « pret ») ; sans temps choisi, rien a attendre
    t.partie.echeance = 0;
    t.partie.attente = Boolean(t.delai);
    t.partie.prets = [];
    t.partie.attenteJusque = t.delai ? Date.now() + PRET_MAX_MS : 0;
    const joueurs = [t.sieges.blanc?.id, t.sieges.noir?.id].filter(Boolean);
    this.diffuserPres(0, 0, 0, { t: "table-debut", table: t.id, blanc: t.sieges.blanc?.nom, noir: t.sieges.noir?.nom, delai: t.delai || 0 }, joueurs);
  }

  async finir(t, { gagnant, raison }) {
    t.partie.fin = { gagnant, raison };
    const blanc = t.sieges.blanc;
    const noir = t.sieges.noir;
    // la vie : la mission « jouer une partie » pour les deux, des gains pour le gagnant
    if (blanc && noir && t.partie.coups.length >= 2) {
      for (const s of [blanc, noir]) { try { this.compter(s.id, "partie"); this.ajouterBesoins(s.id, { loisirs: 15, social: 8 }); } catch { /* vie non chargee */ } }
      const g = gagnant === "blanc" ? blanc : gagnant === "noir" ? noir : null;
      if (g) { try { this.gagnerVictoire(g.id, { argent: 800, xp: 50 }, `Victoire aux ${t.jeu === "echecs" ? "échecs" : "dames"}`); } catch { /* vie non chargee */ } }
      try { await this.reglerParis?.(t.jeu, g ? g.id : null, [blanc.id, noir.id]); } catch (e) { console.error("paris", e?.message); }
      if (g) { try { await this.pointTournoi?.(t.jeu, g.id); } catch (e) { console.error("tournoi", e?.message); } }
    }
    if (!blanc || !noir || !this.env.DB || t.partie.coups.length < 2) return;
    try {
      await this.schema();
      await this.env.DB.prepare(
        `INSERT INTO villa_parties (jeu, table_id, blanc_id, noir_id, gagnant, raison, coups, fini_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(t.jeu, t.id, blanc.id, noir.id, gagnant || "nul", raison, t.partie.coups.length, new Date().toISOString()).run();
    } catch (e) {
      console.error("partie non enregistree", e.message);
    }
  }

  async victoire(jeu, membreId, joueurs) {
    // les jeux de la villa (salons, ring, mimes, serpent, circuit) : des gains et la mission « partie »
    if (membreId && !["natation", "velo", "maths"].includes(jeu)) {
      try {
        this.compter(membreId, "partie");
        this.gagnerVictoire(membreId, { argent: jeu === "course" ? 3000 : 800, xp: jeu === "course" ? 80 : 50 }, `Victoire : ${jeu}`);
      } catch { /* vie non chargee */ }
    }
    // le tournoi de la semaine : une victoire contre au moins un autre joueur = un point
    if (membreId && joueurs >= 2) { try { await this.pointTournoi?.(jeu, membreId); } catch (e) { console.error("tournoi", e?.message); } }
    if (!this.env.DB || !membreId) return;
    try {
      await this.schema();
      await this.env.DB.prepare(`INSERT INTO villa_victoires (jeu, membre_id, joueurs, fini_le) VALUES (?, ?, ?, ?)`)
        .bind(jeu, membreId, joueurs, new Date().toISOString()).run();
    } catch (e) {
      console.error("victoire non enregistree", e.message);
    }
  }

  // ------------------------------------------------------------------ jeux de salon (2 a 4 joueurs)
  vueSalon(s, pourId) {
    const J = JEUX[s.jeu];
    const p = s.partie;
    let vue = null;
    if (p) {
      const idx = p.joueurs.indexOf(pourId);
      vue = J.vue(p.etat, idx >= 0 ? idx : null);
    }
    return { id: s.id, jeu: s.jeu, nom: J.NOM, min: J.MIN, max: J.MAX, places: s.places, partie: p ? { joueurs: p.joueurs, noms: p.noms, echeance: p.echeance, debut: p.debut, attente: !p.echeance && !p.etat.fin, avis: p.avis || null, etat: vue } : null };
  }

  diffuserSalon(s) {
    const [x, z] = POS_SALONS[s.id];
    const ids = [...s.places.filter(Boolean).map((p) => p.id), ...(s.partie?.joueurs || [])];
    for (const ws of this.sockets()) {
      const e = this.etatDe(ws);
      if (!e) continue;
      if ((e.x - x) ** 2 + (e.z - z) ** 2 < 30 * 30 || ids.includes(e.id)) this.envoyer(ws, { t: "salon", salon: this.vueSalon(s, e.id) });
    }
  }

  async salon(ws, moi, m) {
    const s = entree(this.salons, m.salon);
    const erreur = (texte) => this.envoyer(ws, { t: "erreur", salon: m.salon, message: texte });
    if (!s) return erreur("Table inconnue.");
    const J = JEUX[s.jeu];
    const maPlace = s.places.findIndex((p) => p?.id === moi.id);
    const enCours = s.partie && !s.partie.etat.fin;
    if (m.action === "voir") return this.envoyer(ws, { t: "salon", salon: this.vueSalon(s, moi.id) });
    if (m.action === "asseoir") {
      if (maPlace >= 0) return;
      if (this.assisAilleurs(moi.id, s.id)) return erreur("Vous êtes déjà assis à une autre table.");
      if (enCours) return erreur("Une partie est en cours : attendez la suivante.");
      let i = Number.isInteger(m.place) ? m.place : s.places.findIndex((p) => !p);
      if (i < 0 || i >= s.places.length || s.places[i]) i = s.places.findIndex((p) => !p);
      if (i < 0) return erreur("Toutes les places sont prises.");
      s.places[i] = { id: moi.id, nom: moi.nom, couleur: moi.couleur };
      if (s.partie?.etat.fin) s.partie = null;
    } else if (m.action === "lever") {
      if (maPlace < 0) return;
      s.places[maPlace] = null;
      if (enCours) {
        const idx = s.partie.joueurs.indexOf(moi.id);
        if (idx >= 0) {
          const parti = J.abandon ? J.abandon(s.partie.etat, idx) : { ...s.partie.etat, fin: { gagnant: 1 - idx, raison: `${moi.nom} a quitté la table.` } };
          if (parti.fin?.raison === "Un joueur a quitté la partie.") parti.fin = { ...parti.fin, raison: `${moi.nom} a quitté la table.` };
          await this.appliquer(s, parti);
          if (!s.places.some(Boolean)) s.partie = null;
          await this.garder();
          this.diffuserSalon(s);
          return;
        }
      }
      if (!s.places.some(Boolean)) s.partie = null;
    } else if (m.action === "commencer") {
      if (maPlace < 0) return erreur("Asseyez-vous d’abord.");
      if (enCours) return;
      const assis = s.places.filter(Boolean);
      if (assis.length < J.MIN) return erreur(`Il faut au moins ${J.MIN} joueurs.`);
      s.partie = {
        etat: J.nouvelle(assis.length, Math.random), joueurs: assis.map((p) => p.id), noms: assis.map((p) => p.nom),
        debut: Date.now(), echeance: 0, prets: [], attenteJusque: Date.now() + PRET_MAX_MS, lenteurs: {}, avis: null,
      };
    } else if (m.action === "pret") {
      // « je vois la table » : le compte a rebours demarre quand tous les joueurs l'ont dit
      if (!enCours || s.partie.echeance) return;
      const idxPret = s.partie.joueurs.indexOf(moi.id);
      if (idxPret < 0) return;
      if (!s.partie.prets.includes(moi.id)) s.partie.prets.push(moi.id);
      if (s.partie.joueurs.every((id) => s.partie.prets.includes(id))) this.armerSalon(s);
      else return;
    } else if (m.action === "jouer") {
      if (!enCours) return erreur("Aucune partie en cours.");
      const idx = s.partie.joueurs.indexOf(moi.id);
      if (idx < 0) return erreur("Vous ne jouez pas à cette table.");
      let suivant;
      try {
        suivant = J.jouer(s.partie.etat, idx, m.coup || {}, Math.random);
      } catch (e) {
        return erreur(e.message && e.message.length < 140 ? e.message : "Coup interdit.");
      }
      s.partie.lenteurs[idx] = 0;
      await this.appliquer(s, suivant);
      return;
    } else {
      return;
    }
    s.maj = Date.now();
    await this.garder();
    this.diffuserSalon(s);
    await this.planifier();
  }

  armerSalon(s) {
    s.partie.echeance = Date.now() + DELAI_TOUR[s.jeu];
    s.partie.attenteJusque = 0;
  }

  async appliquer(s, etat) {
    s.partie.etat = etat;
    s.partie.echeance = Date.now() + DELAI_TOUR[s.jeu];
    if (etat.fin && !s.partie.enregistre) {
      s.partie.enregistre = true;
      const g = etat.fin.gagnant;
      if (g !== null && g !== undefined) await this.victoire(s.jeu, s.partie.joueurs[g], s.partie.joueurs.length);
      try { await this.reglerParis?.(s.jeu, g !== null && g !== undefined ? s.partie.joueurs[g] : null, s.partie.joueurs); } catch (e) { console.error("paris", e?.message); }
    }
    s.maj = Date.now();
    await this.garder();
    this.diffuserSalon(s);
    await this.planifier();
  }

  // ------------------------------------------------------------------ combat (ring du dojo)
  vueRing() {
    const r = this.ring;
    return { rouge: r.rouge, bleu: r.bleu, pv: r.pv, debut: r.debut, fin: r.fin, enCours: r.enCours, echeance: r.echeance, endurance: this.endurance(Date.now()) };
  }

  // L'endurance de chaque boxeur (0 a 100) : chaque coup en coute, elle revient avec le temps.
  endurance(maintenant) {
    const r = this.ring;
    const e = r.endurance || { rouge: 100, bleu: 100, t: maintenant };
    const gain = ((maintenant - (e.t || maintenant)) / 1000) * ENDURANCE_PAR_S;
    return { rouge: Math.min(100, Math.round(e.rouge + gain)), bleu: Math.min(100, Math.round(e.bleu + gain)) };
  }

  diffuserRing(evt) {
    this.diffuserPres(29, 0, 30, { t: "combat", ring: this.vueRing(), evt: evt || null }, [this.ring.rouge?.id, this.ring.bleu?.id].filter(Boolean));
  }

  async combat(ws, moi, m, maintenant) {
    const r = this.ring;
    const erreur = (texte) => this.envoyer(ws, { t: "erreur", message: texte });
    const coin = r.rouge?.id === moi.id ? "rouge" : r.bleu?.id === moi.id ? "bleu" : null;
    if (m.action === "entrer") {
      if (coin) return;
      if (this.assisAilleurs(moi.id, "ring")) return erreur("Quittez d’abord votre table.");
      const libre = !r.rouge ? "rouge" : !r.bleu ? "bleu" : null;
      if (!libre || r.enCours) return erreur("Le ring est occupé : attendez la fin du combat.");
      r[libre] = { id: moi.id, nom: moi.nom, couleur: moi.couleur };
      r.fin = null;
      if (r.rouge && r.bleu) {
        r.pv = { rouge: 100, bleu: 100 };
        r.debut = maintenant + 3000;
        r.echeance = r.debut + DUREE_COMBAT;
        r.enCours = true;
        r.recharge = {};
        r.combo = {}; r.contre = {}; r.esquive = {}; r.etourdi = {};
        r.endurance = { rouge: 100, bleu: 100, t: maintenant };
      }
    } else if (m.action === "quitter") {
      if (!coin) return;
      if (r.enCours) await this.finCombat(coin === "rouge" ? "bleu" : "rouge", `${moi.nom} quitte le ring.`);
      r[coin] = null;
      r.enCours = false;
    } else if (m.action === "revanche") {
      if (!coin || r.enCours || !r.rouge || !r.bleu) return;
      r.pv = { rouge: 100, bleu: 100 };
      r.debut = maintenant + 3000;
      r.echeance = r.debut + DUREE_COMBAT;
      r.enCours = true;
      r.fin = null;
      r.recharge = {};
      r.combo = {}; r.contre = {}; r.esquive = {}; r.etourdi = {};
      r.endurance = { rouge: 100, bleu: 100, t: maintenant };
    } else if (m.action === "esquive") {
      // une esquive : 0,42 s pendant lesquelles les coups ratent ; l'adversaire est deseguilibre et l'on contre plus fort
      if (!coin || !r.enCours || maintenant < r.debut) return;
      if ((r.etourdi?.[coin] || 0) > maintenant) return;                     // etourdi : pas d'esquive non plus
      r.esquive = r.esquive || {};
      if (maintenant - (r.esquive[coin] || 0) < ESQUIVE.recharge) return;
      const endu = this.endurance(maintenant);
      if (endu[coin] < ESQUIVE.effort) return;
      endu[coin] -= ESQUIVE.effort;
      r.endurance = { ...endu, t: maintenant };
      r.esquive[coin] = maintenant;
      this.diffuserPres(29, 0, 30, { t: "geste", id: moi.id, geste: "esquive" });
      this.diffuserRing({ esquive: true, de: coin });
      return;
    } else if (m.action === "coup") {
      const c = entree(COMBAT, m.type);
      if (!coin || !c || !r.enCours || maintenant < r.debut) return;
      r.recharge = r.recharge || {}; r.combo = r.combo || {}; r.contre = r.contre || {}; r.esquive = r.esquive || {}; r.etourdi = r.etourdi || {};
      if ((r.etourdi[coin] || 0) > maintenant) return;                       // etourdi : on ne frappe plus un instant
      if (maintenant - (r.recharge[coin] || 0) < c.recharge) return;
      // fatigue : sans endurance, on frappe plus lentement et moins fort
      const endu = this.endurance(maintenant);
      const fatigue = endu[coin] < c.effort;
      if (fatigue && maintenant - (r.recharge[coin] || 0) < c.recharge * 1.8) return;
      r.recharge[coin] = maintenant;
      endu[coin] = Math.max(0, endu[coin] - c.effort);
      r.endurance = { ...endu, t: maintenant };
      const autre = coin === "rouge" ? "bleu" : "rouge";
      const cible = this.etats.get(r[autre]?.id);
      const type = m.type === "poing" ? "jab" : m.type;
      this.diffuserPres(29, 0, 30, { t: "geste", id: moi.id, geste: type });
      if (!cible || !dans(RING, moi.x, moi.z) || !dans(RING, cible.x, cible.z)) return;
      const dx = cible.x - moi.x;
      const dz = cible.z - moi.z;
      const dist = Math.hypot(dx, dz);
      const face = Math.cos(Math.atan2(dx, dz) - moi.r);
      if (dist > c.portee || face < 0.35) { r.combo[coin] = { n: 0, t: 0 }; return this.diffuserRing({ type, de: coin, rate: true }); }
      // esquive de la cible : le coup rate, le frappeur est deseguilibre, la cible contre plus fort
      if (maintenant - (r.esquive[autre] || 0) < ESQUIVE.fenetre) {
        r.combo[coin] = { n: 0, t: 0 };
        r.recharge[coin] = maintenant + 450;
        r.contre[autre] = maintenant + ESQUIVE.contre;
        return this.diffuserRing({ type, de: coin, sur: autre, esquive: true });
      }
      const garde = cible.a === 16 && Math.cos(Math.atan2(-dx, -dz) - cible.r) > 0.3;
      let degats = c.min + Math.floor(Math.random() * (c.max - c.min + 1));
      if (fatigue) degats = Math.max(1, Math.round(degats * 0.5));
      if (garde) degats = Math.max(1, Math.round(degats * (type === "uppercut" ? 0.45 : 0.2)));   // l'uppercut passe sous la garde
      // les enchainements : des coups qui touchent a la suite (moins de 1,5 s entre deux) font monter le combo, jusqu'a +50 %
      const cb = r.combo[coin] || { n: 0, t: 0 };
      const combo = !garde && maintenant - cb.t < 1500 ? cb.n + 1 : garde ? 0 : 1;
      r.combo[coin] = { n: combo, t: maintenant };
      r.combo[autre] = { n: 0, t: 0 };
      if (combo > 1) degats = Math.round(degats * (1 + Math.min(0.5, 0.1 * (combo - 1))));
      // le contre (apres une esquive reussie) frappe 1,5 fois plus fort ; un coup critique (8 %) 1,6 fois, sauf s'il est pare
      const contre = (r.contre[coin] || 0) > maintenant;
      if (contre) { degats = Math.round(degats * 1.5); r.contre[coin] = 0; }
      const crit = !garde && Math.random() < 0.08;
      if (crit) degats = Math.round(degats * 1.6);
      r.pv[autre] = Math.max(0, r.pv[autre] - degats);
      // un coup lourd sur un adversaire a bout de souffle l'etourdit presque une seconde
      const etourdi = !garde && ["crochet", "uppercut", "pied"].includes(type) && this.endurance(maintenant)[autre] < 25;
      if (etourdi) r.etourdi[autre] = maintenant + 900;
      this.diffuserRing({ type, de: coin, sur: autre, degats, garde, fatigue, combo, crit, contre, etourdi });
      if (r.pv[autre] <= 0) await this.finCombat(coin, `K.-O. ! ${moi.nom} remporte le combat.`);
      await this.ctx.storage.put("ring", this.ring);
      await this.planifier();
      return;
    } else {
      return;
    }
    await this.ctx.storage.put("ring", this.ring);
    this.diffuserRing();
    await this.planifier();
  }

  async finCombat(gagnant, raison) {
    const r = this.ring;
    r.enCours = false;
    r.fin = { gagnant, raison };
    if (gagnant && r[gagnant]) await this.victoire("combat", r[gagnant].id, 2);
    try { await this.reglerParis?.("combat", gagnant && r[gagnant] ? r[gagnant].id : null, [r.rouge?.id, r.bleu?.id].filter(Boolean)); } catch (e) { console.error("paris", e?.message); }
    this.diffuserRing({ fin: true });
  }

  // ------------------------------------------------------------------ les terrains de sport : la villa et la ville
  // Le foot et le basket tournent sur DEUX terrains (memes regles, memes methodes) : « this » (la villa) et « siteVille », un objet
  // qui herite de ce serveur (sockets, joueurs, envois) mais a SON ballon, SES equipes, SES matchs. Les coordonnees sont celles du monde.
  installerSports() {
    this.site = "villa";
    this.B = Ballon.pour("villa");
    this.Bk = Basket.pour("villa");
    this.cx = -26;
    this.cz = 49;
    const v = Object.create(this);
    v.site = "ville";
    v.B = Ballon.pour("ville");
    v.Bk = Basket.pour("ville");
    v.cx = (v.B.TERRAIN.x0 + v.B.TERRAIN.x1) / 2;
    v.cz = v.B.TERRAIN.zc;
    v.ballon = { frappe: { ...v.B.centre(), t0: Date.now(), par: null, ef: 0, ga: 0 }, score: { ouest: 0, est: 0 }, tenu: null, dernier: null, reserve: null };
    v.simBallon = null;
    v.horlogeFoot = null;
    v.matchFoot = null;
    v.footTaille = 5;
    v.footGardienAuto = true;
    v.rallyCourts = { terrain: { id: "terrain", sport: "foot" } };       // (pas de volley ni de tennis en ville : le terrain reste du foot)
    v.basket = { balle: { etat: "libre", x: v.Bk.TERRAIN.x, z: v.Bk.TERRAIN.z }, score: { nord: 0, sud: 0 }, taille: 5, demi: false, horloge: null, reserve: null };
    v.matchBasket = null;
    v.minuterieB = null;
    v.minuterieFinB = null;
    v.reservations = {};
    this.siteVille = v;
  }

  siteDe(m) {
    return m?.s === "ville" ? this.siteVille : this;
  }

  estSite(e) {
    return (e.siteSport || "villa") === this.site;
  }

  joueursSite() {
    return [...this.etats.values()].filter((e) => this.estSite(e));
  }

  // L'admin arrete le foot et le basket de ce terrain.
  finirMatchsSport() {
    clearTimeout(this.horlogeFoot);
    this.matchFoot = null;
    this.ballon.score = { ouest: 0, est: 0 };
    this.poserBallon(this.B.centre().x, this.B.centre().z, Date.now());
    this.ballon.reserve = null;
    this.footTaille = 5;
    this.footGardienAuto = true;
    this.diffuserBallon();
    this.diffuserPres(this.cx, this.cz, 45, { s: this.site, t: "foot", foot: this.vueFoot() });
    clearTimeout(this.minuterieFinB);
    this.arreterHorlogeB();
    this.matchBasket = null;
    this.basket.taille = 5;
    this.basket.demi = false;
    this.basket.reserve = null;
    this.basket.balle = { etat: "libre", x: this.Bk.TERRAIN.x, z: this.Bk.TERRAIN.z };
    this.basket.score = { nord: 0, sud: 0 };
    this.diffuserBasket();
  }

  // Le joueur s'eloigne (ou lache le ballon) : gardien, equipe, ballon tenu.
  suiviSport(ws, moi, maintenant) {
    const B = this.B;
    const T = B.TERRAIN;
    if (this.ballon.tenu?.par === moi.id && !B.dansTerrain(moi.x, moi.z, 1.2)) this.lacherBallonFoot(moi.id, maintenant);
    if (this.estSite(moi)) {
      const loinDuBut = (moi.poste === 0 || moi.poste === 1) && Math.hypot(moi.x - B.xGardien(moi.poste), moi.z - T.zc) > 6;
      const loinDuTerrain = moi.equipe !== undefined && Math.hypot(moi.x - this.cx, moi.z - this.cz) > 35;
      if (loinDuBut || loinDuTerrain) {
        delete moi.poste;
        if (loinDuTerrain) delete moi.equipe;
        moi.sauve = 0;
        this.diffuserPres(this.cx, this.cz, 60, { s: this.site, t: "foot", foot: this.vueFoot() });
        if (loinDuTerrain) this.envoyer(ws, { s: this.site, t: "foot", foot: this.vueFoot() });
      }
    }
    const balle = this.balleBasket(maintenant);               // une passe a peut-etre fini sa course
    if (balle.etat === "tenu" && balle.par === moi.id && !this.Bk.surTerrain(moi.x, moi.z, 2)) {
      this.basket.balle = { etat: "libre", x: this.Bk.TERRAIN.x, z: this.Bk.TERRAIN.z };
      this.diffuserBasket({ type: "sortie", par: moi.id });
    }
    if (this.estSite(moi) && moi.equipeB !== undefined && Math.hypot(moi.x - this.Bk.TERRAIN.x, moi.z - this.Bk.TERRAIN.z) > 30) {
      delete moi.equipeB;
      moi.sauve = 0;
      this.diffuserBasket();
      this.envoyer(ws, { s: this.site, t: "basket", b: this.vueBasket() });
    }
  }

  // ------------------------------------------------------------------ ballon du mini-foot
  // Deux etats : le ballon VOLE/ROULE (chacun rejoue la meme suite depuis la derniere frappe : le serveur ne calcule
  // que ce qu'il faut, et rien du tout quand personne ne joue), ou il est TENU aux pieds d'un joueur (dribble : rien a
  // calculer, rien a envoyer ; chacun dessine le ballon aux pieds du porteur). Le serveur arbitre la possession, les
  // tacles, les fautes, les sorties de balle, les phases du match, et il borne tout ce que disent les navigateurs.
  etatBallon(maintenant) {
    const f = this.ballon.frappe;
    if (this.simBallon?.frappe !== f) this.simBallon = { frappe: f, s: this.B.depart(f) };
    return this.B.avancer(this.simBallon.s, (maintenant - f.t0) / 1000);
  }

  diffuserFoot(evt) {
    this.diffuserPres(this.cx, this.cz, 45, { s: this.site, t: "foot", foot: this.vueFoot(), evt });
  }

  diffuserBallon(extra = {}) {
    this.diffuserPres(this.cx, this.cz, 45, { s: this.site, t: "ballon", ballon: this.ballon, ...extra });
  }

  // On ne joue pas pendant le coup d'envoi (decompte) ni a la mi-temps.
  ballonJouable() {
    const m = this.matchFoot;
    return !m || m.phase === "mt1" || m.phase === "mt2" || m.phase === "prol";
  }

  // Un joueur dont la position saute (triche, ou « Aller a… » a l'instant meme) ne touche pas au ballon.
  tropVite(moi) {
    // (la vitesse du dernier pas ne vaut que juste apres ce pas : un joueur teleporte qui ne bouge plus n'est pas « trop vite »)
    return (moi.vit || 0) > 16 && Date.now() - (moi.bouge || 0) < 700;
  }

  // Le ballon retombe, immobile, la ou il est (ou a l'endroit dit).
  poserBallon(x, z, maintenant, par = null) {
    const b = this.ballon;
    b.tenu = null;
    b.frappe = { x: bornes(x, this.B.TERRAIN.x0 + 0.3, this.B.TERRAIN.x1 - 0.3), y: this.B.RAYON, z: bornes(z, this.B.TERRAIN.z0 + 0.3, this.B.TERRAIN.z1 - 0.3), vx: 0, vy: 0, vz: 0, ef: 0, ga: 0, t0: maintenant, par };
  }

  // Le porteur quitte le terrain (ou la villa) : le ballon reste la ou il etait.
  lacherBallonFoot(id, maintenant = Date.now()) {
    const b = this.ballon;
    if (b.tenu?.par !== id) return false;
    const e = this.etats.get(id);
    const c = this.B.centre();
    const off = b.tenu.off;
    this.poserBallon(e ? bornes(e.x + (off?.dx || 0), this.B.TERRAIN.x0, this.B.TERRAIN.x1) : c.x, e ? bornes(e.z + (off?.dz || 0), this.B.TERRAIN.z0, this.B.TERRAIN.z1) : c.z, maintenant);
    this.diffuserBallon();
    return true;
  }

  async frapper(ws, moi, m, maintenant) {
    const refus = () => this.envoyer(ws, { s: this.site, t: "ballon", ballon: this.ballon, resync: true });    // le navigateur reprend le vrai ballon
    if (maintenant - (moi.frappe || 0) < 220) return;
    if (this.tropVite(moi) || !this.ballonJouable() || this.rallyCourts.terrain.sport !== "foot") return refus();
    const b = this.ballon;
    const tient = b.tenu?.par === moi.id;
    if (b.tenu && !tient) return refus();                         // un autre le tient : on le lui prend par un tacle
    const ici = tient ? { x: moi.x, z: moi.z } : this.etatBallon(maintenant);
    const x = Number(m.x);
    const z = Number(m.z);
    // on frappe la ou est le ballon (a la latence pres) et depuis tout pres
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x - ici.x, z - ici.z) > (tient ? 3 : 2.5) || Math.hypot(moi.x - x, moi.z - z) > (tient ? 3 : 2.2)) return refus();
    // vitesses bornees (une valeur infinie ou absurde ne doit jamais casser le ballon de tout le monde)
    let vx = bornes(m.vx, -this.B.VITESSE_MAX, this.B.VITESSE_MAX);
    let vz = bornes(m.vz, -this.B.VITESSE_MAX, this.B.VITESSE_MAX);
    const v = Math.hypot(vx, vz);
    if (v > this.B.VITESSE_MAX) { vx *= this.B.VITESSE_MAX / v; vz *= this.B.VITESSE_MAX / v; }
    const r2 = (n) => Math.round(n * 100) / 100;
    const gardiens = this.gardiensFoot();
    const ga = this.footGardienAuto ? (gardiens[0] ? 0 : 1) | (gardiens[1] ? 0 : 2) : 0;
    moi.frappe = maintenant;
    b.tenu = null;
    b.dernier = { id: moi.id, equipe: moi.equipe ?? null };
    b.reserve = null;
    b.frappe = {
      x: r2(bornes(x, this.B.TERRAIN.x0, this.B.TERRAIN.x1)), y: r2(bornes(m.y, this.B.RAYON, 1.4)), z: r2(bornes(z, this.B.TERRAIN.z0, this.B.TERRAIN.z1)),
      vx: r2(vx), vy: r2(bornes(m.vy, 0, this.B.VY_MAX)), vz: r2(vz), ef: r2(bornes(m.ef, -1, 1)), ga,
      t0: maintenant, par: moi.id,
    };
    const sim = this.B.avancer(this.B.depart(b.frappe), 30);
    const t0 = b.frappe.t0;
    if (sim.but) {
      const nom = moi.nom;
      const equipe = moi.equipe ?? null;
      // un joueur garde ce but : on laisse a sa parade le temps d'arriver (latence) avant de valider
      const grace = gardiens[sim.but === "ouest" ? 0 : 1] ? 450 : 0;
      setTimeout(() => this.butFoot(t0, sim.but, nom, equipe), sim.apres * 1000 + grace);
    }
    // en match, le ballon qui touche la palissade est « sorti » : touche, corner ou six metres
    const mur = this.matchFoot && sim.evenements.find((e) => e.type === "mur");
    if (mur && (!sim.but || mur.t < sim.apres)) setTimeout(() => this.sortieFoot(t0, mur), mur.t * 1000 + 120);
    this.diffuserBallon();
  }

  butFoot(t0, but, nom, equipe) {
    const b = this.ballon;
    if (b.frappe.t0 !== t0 || !this.ballonJouable()) return;
    b.score[but === "ouest" ? "est" : "ouest"]++;
    const m = this.matchFoot;
    const mort = m?.phase === "prol";                               // but en or : le match s'arrete
    if (mort) { m.phase = "but-en-or"; clearTimeout(this.horlogeFoot); }
    this.diffuserBallon({ but, buteur: nom, equipeButeur: equipe });
    if (mort) { const debut = m.debut; this.horlogeFoot = setTimeout(() => this.finMatchFoot(debut), 3500); return; }
    // en match : 7,5 s de fete et de ralenti avant l'engagement ; sinon 2,5 s
    setTimeout(() => {
      if (this.ballon.frappe.t0 !== t0) return;
      this.ballon.tenu = null;
      this.ballon.frappe = { ...this.B.centre(), t0: Date.now(), par: null, ef: 0, ga: 0 };
      this.ballon.reserve = this.matchFoot ? { equipe: but === "ouest" ? 0 : 1, jusqua: Date.now() + 5000 } : null;      // l'equipe qui a encaisse engage
      this.diffuserBallon();
    }, this.matchFoot ? 7500 : 2500);
  }

  // Touche, corner ou six metres (balle sur le mur) : le ballon est pose a l'endroit, l'equipe qui a le droit joue en premier.
  sortieFoot(t0, ev) {
    const b = this.ballon;
    if (b.frappe.t0 !== t0 || !this.matchFoot || !this.ballonJouable()) return;
    const dernier = b.dernier?.equipe;
    const T = this.B.TERRAIN;
    let sorte;
    let equipe;
    let x;
    let z;
    if (ev.fond) {
      const defenseur = ev.cote;                                    // l'equipe Ouest (0) defend le but ouest
      const corner = dernier === defenseur;
      sorte = corner ? "corner" : "six";
      equipe = corner ? 1 - defenseur : defenseur;
      if (corner) { x = ev.cote ? T.x1 - 0.4 : T.x0 + 0.4; z = ev.z > T.zc ? T.z1 - 0.4 : T.z0 + 0.4; }
      else { x = ev.cote ? T.x1 - 2.5 : T.x0 + 2.5; z = T.zc; }
    } else {
      sorte = "touche";
      equipe = dernier === 0 ? 1 : dernier === 1 ? 0 : (b.score.ouest + b.score.est) % 2;
      x = bornes(ev.x, T.x0 + 1.5, T.x1 - 1.5);
      z = ev.z > T.zc ? T.z1 - 0.5 : T.z0 + 0.5;
    }
    this.poserBallon(x, z, Date.now(), null);
    b.reserve = { equipe, jusqua: Date.now() + 5000 };       // (en match seulement : sortieFoot n'y est appelee que la)
    this.diffuserBallon({ remise: { sorte, equipe } });
  }

  // ------------------------------------------------------------------ mini-foot : equipes, gardiens (des joueurs), match
  // Equipe et poste sont gardes dans l'etat de chaque joueur (ils survivent a l'hibernation de l'objet).
  gardiensFoot() {
    const g = [null, null];
    for (const w of this.sockets()) {
      const e = this.etatDe(w);
      if (e && this.estSite(e) && (e.poste === 0 || e.poste === 1) && !g[e.poste]) g[e.poste] = { id: e.id, nom: e.nom };
    }
    return g;
  }

  vueFoot() {
    const equipes = [];
    for (const w of this.sockets()) {
      const e = this.etatDe(w);
      if (e && this.estSite(e) && (e.equipe === 0 || e.equipe === 1)) equipes.push([e.id, e.equipe]);
    }
    return { gardiens: this.gardiensFoot(), equipes, match: this.matchFoot, score: this.ballon.score, taille: this.footTaille, gardienAuto: this.footGardienAuto, terrain: this.rallyCourts.terrain.sport };
  }

  // Les phases d'un match : coup d'envoi (decompte), 1re mi-temps, mi-temps, 2e mi-temps, prolongation (but en or) si egalite.
  planifierPhaseFoot(debut, ms) {
    clearTimeout(this.horlogeFoot);
    this.horlogeFoot = setTimeout(() => this.phaseFoot(debut), ms);
  }

  phaseFoot(debut) {
    const m = this.matchFoot;
    if (!m || m.debut !== debut) return;
    const maintenant = Date.now();
    // plus personne dans une equipe : le match s'arrete (rien ne tourne pour personne)
    if (!this.joueursSite().some((e) => e.equipe !== undefined)) {
      this.matchFoot = null;
      this.diffuserFoot({ type: "annule" });
      return;
    }
    const suite = (phase, duree) => { m.phase = phase; m.phaseFin = maintenant + duree; m.fin = m.phaseFin + (phase === "mt1" ? this.FOOT.pause + this.FOOT.mt : phase === "mitemps" ? this.FOOT.mt : 0); this.planifierPhaseFoot(debut, duree); };
    const centre = () => { this.poserBallon(this.B.centre().x, this.B.centre().z, maintenant); this.ballon.reserve = null; this.diffuserBallon(); };
    switch (m.phase) {
      case "envoi": suite("mt1", this.FOOT.mt); centre(); break;
      case "mt1": suite("mitemps", this.FOOT.pause); centre(); break;
      case "mitemps": suite("mt2", this.FOOT.mt); centre(); break;
      case "mt2":
        if (this.ballon.score.ouest === this.ballon.score.est) { suite("prol", this.FOOT.prol); m.fin = m.phaseFin; centre(); }
        else return this.finMatchFoot(debut);
        break;
      default: return this.finMatchFoot(debut);
    }
    this.diffuserFoot({ type: "phase", phase: m.phase });
  }

  finMatchFoot(debut) {
    const m = this.matchFoot;
    if (!m || m.debut !== debut) return;
    clearTimeout(this.horlogeFoot);
    this.matchFoot = null;
    const S = this.ballon.score;
    const gagnant = S.ouest > S.est ? 0 : S.est > S.ouest ? 1 : -1;
    const humains = this.joueursSite().filter((e) => e.equipe === 0 || e.equipe === 1);
    // une victoire ne rapporte que si l'on a joue contre quelqu'un : au moins un humain de chaque cote
    if (gagnant >= 0 && humains.some((e) => e.equipe === 0) && humains.some((e) => e.equipe === 1)) {
      for (const e of humains) if (e.equipe === gagnant) this.victoire("foot-match", e.id, humains.length);
    }
    this.diffuserPres(this.cx, this.cz, 45, { s: this.site, t: "foot", foot: this.vueFoot(), finMatch: { ...S, debut, prolongation: m.phase === "but-en-or" || m.phase === "prol" } });
    this.poserBallon(this.B.centre().x, this.B.centre().z, Date.now());
    this.diffuserBallon();
  }

  actionFoot(ws, moi, m, maintenant) {
    const cote = m.cote === 0 || m.cote === 1 ? m.cote : -1;
    const erreur = (texte) => this.envoyer(ws, { t: "erreur", message: texte });
    if (this.rallyCourts.terrain.sport !== "foot") return erreur("Le terrain sert au " + Rally.SPORTS[this.rallyCourts.terrain.sport].nom + " : repassez-le en foot dans le menu.");
    if (!this.B.dansTerrain(moi.x, moi.z, 4)) return erreur("Venez sur le terrain de foot.");
    const b = this.ballon;
    switch (m.action) {
      case "gardien": {
        if (cote < 0) return;
        const pris = this.gardiensFoot()[cote];
        if (pris && pris.id !== moi.id) return erreur(`${pris.nom} garde déjà ce but.`);
        if (Math.hypot(moi.x - this.B.xGardien(cote), moi.z - this.B.TERRAIN.zc) > 7) return erreur("Approchez-vous de la cage pour la garder.");
        moi.siteSport = this.site;
        moi.poste = cote;
        moi.equipe = cote;                                  // le gardien du but ouest joue pour l'equipe Ouest
        this.lacherBallonFoot(moi.id, maintenant);
        break;
      }
      case "sortir":
        delete moi.poste;
        break;
      case "equipe":
        if (this.matchFoot && cote >= 0 && moi.equipe !== cote) return erreur("Le match est lancé : attendez la fin pour changer d’équipe.");
        if (cote >= 0 && moi.equipe !== cote && this.joueursSite().filter((e) => e.equipe === cote && e.poste === undefined).length >= this.footTaille) {
          return erreur(`L’équipe ${cote ? "Est" : "Ouest"} est complète (${this.footTaille} joueur${this.footTaille > 1 ? "s" : ""}, plus le gardien).`);
        }
        if (cote < 0) { delete moi.equipe; this.lacherBallonFoot(moi.id, maintenant); } else { moi.equipe = cote; moi.siteSport = this.site; }
        if (moi.poste !== undefined && moi.poste !== moi.equipe) delete moi.poste;
        if (cote >= 0 && moi.equipeB !== undefined) { delete moi.equipeB; this.diffuserBasket(); }
        break;
      case "mode": {
        if (this.matchFoot) return erreur("Le match est lancé : le format ne change plus.");
        const n = Number(m.taille);
        if (![1, 2, 3, 5].includes(n)) return;
        this.footTaille = n;
        break;
      }
      case "gardienauto":
        this.footGardienAuto = Boolean(m.actif);
        break;
      case "tirage": {
        if (this.matchFoot) return erreur("Le match est lancé : le tirage se fait avant le coup d’envoi.");
        // tous ceux qui sont sur le terrain (gardiens exceptes) : melanges, puis repartis une equipe sur deux
        const ici = [];
        for (const w of this.sockets()) {
          const e = this.etatDe(w);
          if (e && e.poste === undefined && this.B.dansTerrain(e.x, e.z, 6)) ici.push({ w, e });
        }
        for (let i = ici.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ici[i], ici[j]] = [ici[j], ici[i]]; }
        ici.forEach(({ w, e }, i) => {
          if (i < this.footTaille * 2) { e.equipe = i % 2; e.siteSport = this.site; delete e.equipeB; } else delete e.equipe;
          this.garderEtat(w, e);
        });
        this.diffuserBasket();
        this.diffuserFoot({ type: "tirage", n: Math.min(ici.length, this.footTaille * 2) });
        return;
      }
      case "match": {
        if (this.matchFoot) return erreur("Un match est déjà en cours.");
        const soloFoot = this.reservation("foot-est", maintenant);
        if (soloFoot && soloFoot.id !== moi.id) return erreur(`${soloFoot.nom} fait le défi de tirs (encore ${Math.ceil((soloFoot.fin - maintenant) / 1000)} s au plus) : le match pourra commencer ensuite.`);
        const debut = maintenant;
        const total = this.FOOT.envoi + 2 * this.FOOT.mt + this.FOOT.pause;
        this.matchFoot = { debut, fin: debut + total, phase: "envoi", phaseFin: debut + this.FOOT.envoi, par: moi.nom, taille: this.footTaille };
        b.score = { ouest: 0, est: 0 };
        this.poserBallon(this.B.centre().x, this.B.centre().z, maintenant);
        b.reserve = null;
        this.diffuserBallon();
        this.diffuserPres(this.cx, this.cz, 45, { s: this.site, t: "foot", foot: this.vueFoot(), debutMatch: moi.nom });
        this.planifierPhaseFoot(debut, this.FOOT.envoi);
        return;
      }
      case "prendre": {
        // le ballon est a nos pieds (et pas trop vite, pas trop haut) : on le controle
        if (b.tenu || !this.ballonJouable() || this.tropVite(moi) || maintenant < (moi.bloqueBalle || 0)) return;
        if (maintenant - (moi.prise || 0) < 120) return;
        moi.prise = maintenant;
        const r = b.reserve;
        if (r && r.jusqua > maintenant && (r.id !== undefined ? r.id !== moi.id : r.equipe !== moi.equipe)) return;
        const ici = this.etatBallon(maintenant);
        if (Math.hypot(ici.x - moi.x, ici.z - moi.z) > 1.5 || ici.y > 1.0 || Math.hypot(ici.vx, ici.vz) > 11) return;
        // une frappe qui allait au but : l'attraper l'annule (c'est un arret) ; l'ancienne minuterie ne trouve plus sa frappe
        this.poserBallon(ici.x, ici.z, maintenant, moi.id);
        b.tenu = { par: moi.id, depuis: maintenant };
        b.dernier = { id: moi.id, equipe: moi.equipe ?? null };
        b.reserve = null;
        this.diffuserBallon();
        return;
      }
      case "balle": {
        // ou est mon ballon aux pieds (les autres le dessinent la : le serveur ne calcule rien)
        if (b.tenu?.par !== moi.id || maintenant - (moi.offB || 0) < 100) return;
        moi.offB = maintenant;
        const dx = bornes(m.dx, -2.9, 2.9);
        const dz = bornes(m.dz, -2.9, 2.9);
        b.tenu.off = { dx, dz };
        this.diffuserPres(this.cx, this.cz, 45, { s: this.site, t: "balleoff", id: moi.id, dx, dz });
        return;
      }
      case "proteger":
        moi.protegeJusqua = maintenant + 1200;
        return;
      case "tacle": {
        const glisse = Boolean(m.glisse);
        const p = b.tenu && b.tenu.par !== moi.id ? this.etats.get(b.tenu.par) : null;
        if (!p || !this.ballonJouable() || this.tropVite(moi) || maintenant < (moi.tacleJusqua || 0)) return;
        if (p.equipe !== undefined && moi.equipe !== undefined && p.equipe === moi.equipe) return;           // pas contre un coequipier
        moi.tacleJusqua = maintenant + (glisse ? 2200 : 1000);
        const d = Math.hypot(p.x - moi.x, p.z - moi.z);
        const evt = { type: "tacle", par: moi.id, sur: p.id, glisse, ok: false };
        if (d > (glisse ? 2.7 : 1.7)) return this.diffuserFoot(evt);
        // par derriere (le porteur nous tourne le dos) : un tacle glisse y est une faute
        const ux = (p.x - moi.x) / (d || 1);
        const uz = (p.z - moi.z) / (d || 1);
        const derriere = Math.sin(p.r || 0) * ux + Math.cos(p.r || 0) * uz > 0.5;
        if (glisse && derriere && Math.random() < 0.75) {
          moi.tacleJusqua = maintenant + 3500;
          return this.diffuserFoot({ ...evt, faute: true });
        }
        const chance = (glisse ? 0.68 : 0.5) * (maintenant < (p.protegeJusqua || 0) ? 0.5 : 1);
        if (Math.random() >= chance) return this.diffuserFoot(evt);
        // le ballon saute devant le tacleur ; le porteur ne peut pas le reprendre tout de suite
        const a = Math.atan2(moi.x - p.x, moi.z - p.z) + (Math.random() - 0.5) * 1.6;      // vers le tacleur, plus ou moins de cote
        const v = glisse ? 4.2 : 3;
        const off = b.tenu?.off;
        this.poserBallon(p.x + (off ? off.dx : Math.sin(p.r || 0) * 0.4), p.z + (off ? off.dz : Math.cos(p.r || 0) * 0.4), maintenant, moi.id);
        b.frappe = { ...b.frappe, vx: Math.round(Math.sin(a) * v * 100) / 100, vz: Math.round(Math.cos(a) * v * 100) / 100, vy: 0.6 };
        b.dernier = { id: moi.id, equipe: moi.equipe ?? null };
        b.reserve = { id: moi.id, jusqua: maintenant + 550 };
        p.bloqueBalle = maintenant + 900;
        this.diffuserBallon();
        return this.diffuserFoot({ ...evt, ok: true });
      }
      default:
        return;
    }
    this.garderEtat(ws, moi);
    this.diffuserFoot();
  }

  // ------------------------------------------------------------------ tennis, volley, ping-pong (lib/jeux/rally.js)
  // Deux courts : le terrain de foot qui se transforme (volley ou tennis, un sport a la fois) et la table de ping-pong. Le serveur
  // recoit les frappes, borne leurs vitesses, rejoue la suite avec la physique commune et dit le point (filet, dehors, deux rebonds,
  // contact au sol, touches du volley). Rien ne tourne quand on ne joue pas.
  nouveauCourt(id) {
    return { id, sport: id === "table" ? "ping" : "foot", taille: 1, match: null, balle: { etat: "attente" } };
  }

  joueursRally(c) {
    const l = [];
    for (const e of this.etats.values()) if (e.rq?.court === c.id) l.push(e);
    return l;
  }

  vueRally(c) {
    return { id: c.id, sport: c.sport, taille: c.taille, match: c.match, balle: c.balle, joueurs: this.joueursRally(c).map((e) => [e.id, e.rq.cote]) };
  }

  diffuserRally(c, evt) {
    const d = Rally.COURTS[c.id];
    this.diffuserPres(d.cx, d.cz, 45, { t: "rally", r: this.vueRally(c), evt });
  }

  // Le service : un joueur du cote qui sert tient le ballon, le point suivant c'est le suivant de son equipe.
  preparerService(c, maintenant) {
    const m = c.match;
    const membres = this.joueursRally(c).filter((e) => e.rq.cote === m.serveur).sort((a, b) => a.id - b.id);
    if (!membres.length) return false;
    m.rotation[m.serveur] = (m.rotation[m.serveur] || 0) + 1;
    const e = membres[(m.rotation[m.serveur] - 1) % membres.length];
    c.balle = { etat: "service", tenuPar: e.id, cote: m.serveur, pret: maintenant + (this.RALLY_RAPIDE ? 400 : 1600) };
    return true;
  }

  finMatchRally(c, raison, gagnant = -1) {
    const m = c.match;
    c.match = null;
    c.balle = { etat: "attente" };
    if (gagnant >= 0 && m) {
      const humains = this.joueursRally(c);
      if (humains.some((e) => e.rq.cote === 0) && humains.some((e) => e.rq.cote === 1)) {
        for (const e of humains) if (e.rq.cote === gagnant) this.victoire(`${c.sport}-match`, e.id, humains.length);
      }
    }
    this.diffuserRally(c, { type: "fin", raison, gagnant, score: m?.score });
  }

  pointRally(c, t0, jug) {
    const m = c.match;
    if (!m || c.balle.frappe?.t0 !== t0) return;
    const sp = Rally.SPORTS[c.sport];
    m.score[jug.point]++;
    m.points++;
    const [a, b] = m.score;
    const cible = this.RALLY_RAPIDE ? 2 : sp.points;
    const fini = (Math.max(a, b) >= cible && Math.abs(a - b) >= 2) || Math.max(a, b) >= cible + 4;
    if (fini) return this.finMatchRally(c, jug.raison, a > b ? 0 : 1);
    // qui sert : au volley, celui qui vient de gagner le point ; au tennis et au ping-pong, on change tous les 2 points
    m.serveur = c.sport === "volley" ? jug.point : Math.floor(m.points / 2) % 2 === 0 ? m.premier : 1 - m.premier;
    if (!this.preparerService(c, Date.now())) return this.finMatchRally(c, "Plus de joueur", -1);
    this.diffuserRally(c, { type: "point", cote: jug.point, raison: jug.raison, score: m.score });
  }

  actionRally(ws, moi, m, maintenant) {
    const c = entree(this.rallyCourts, m.court);
    const erreur = (texte) => this.envoyer(ws, { t: "erreur", message: texte });
    if (!c) return;
    const D = Rally.COURTS[c.id];
    if (Math.hypot(moi.x - D.cx, moi.z - D.cz) > D.rayon) return erreur("Venez sur le court.");
    switch (m.action) {
      case "sport": {
        if (c.id !== "terrain" || !["foot", "volley", "tennis"].includes(m.sport)) return;
        if (c.match) return erreur("Un match est en cours sur ce terrain.");
        if (this.matchFoot) return erreur("Un match de foot est en cours : attendez sa fin.");
        const soloFoot = this.reservation("foot-est", maintenant);
        if (soloFoot && soloFoot.id !== moi.id) return erreur(`${soloFoot.nom} fait le défi de tirs : le terrain est pris.`);
        if (c.sport === m.sport) return;
        for (const e of this.joueursRally(c)) { delete e.rq; }
        for (const w of this.sockets()) { const e = this.etatDe(w); if (e && e.rq === undefined) this.garderEtat(w, e); }
        c.sport = m.sport;
        c.taille = 1;
        c.match = null;
        c.balle = { etat: "attente" };
        if (this.ballon.tenu) this.lacherBallonFoot(this.ballon.tenu.par, maintenant);
        this.diffuserRally(c, { type: "sport", sport: m.sport, par: moi.nom });
        this.diffuserFoot();
        return;
      }
      case "cote": {
        if (c.sport === "foot") return;
        const k = m.cote === 0 || m.cote === 1 ? m.cote : -1;
        if (c.match && k >= 0 && moi.rq?.cote !== k) return erreur("Le match est lancé : attendez la fin pour changer de côté.");
        if (k >= 0 && moi.rq?.cote !== k && this.joueursRally(c).filter((e) => e.rq.cote === k).length >= c.taille) return erreur(`Ce côté est complet (${c.taille} joueur${c.taille > 1 ? "s" : ""}).`);
        if (k < 0) { delete moi.rq; this.verifierCote(c); }
        else moi.rq = { court: c.id, cote: k };
        this.garderEtat(ws, moi);
        return this.diffuserRally(c);
      }
      case "mode": {
        const sp = Rally.SPORTS[c.sport];
        if (!sp || c.match || !sp.tailles.includes(Number(m.taille))) return;
        c.taille = Number(m.taille);
        return this.diffuserRally(c);
      }
      case "match": {
        if (c.sport === "foot" || c.match) return c.match ? erreur("Un match est déjà en cours.") : undefined;
        const J = this.joueursRally(c);
        if (!J.some((e) => e.rq.cote === 0) || !J.some((e) => e.rq.cote === 1)) return erreur("Il faut au moins un joueur de chaque côté.");
        const premier = Math.random() < 0.5 ? 0 : 1;
        c.match = { debut: maintenant, score: [0, 0], serveur: premier, premier, points: 0, rotation: {} };
        this.preparerService(c, maintenant);
        return this.diffuserRally(c, { type: "debut", par: moi.nom });
      }
      case "quitter":
        delete moi.rq;
        this.garderEtat(ws, moi);
        this.verifierCote(c);
        return this.diffuserRally(c);
      case "frappe": {
        if (!c.match || !moi.rq || moi.rq.court !== c.id || this.tropVite(moi)) return;
        if (maintenant - (moi.frapperR || 0) < 250) return;
        const sp = Rally.SPORTS[c.sport];
        const B = c.balle;
        const refus = () => this.envoyer(ws, { t: "rally", r: this.vueRally(c), resync: true });
        const x = Number(m.x), y = Number(m.y), z = Number(m.z);
        if (![x, y, z].every(Number.isFinite)) return refus();
        const cote = moi.rq.cote;
        const court = { cx: D.cx, cz: D.cz };
        // la vitesse, bornee (une valeur absurde ne doit jamais casser le jeu des autres)
        let vx = bornes(m.vx, -sp.vmax, sp.vmax), vy = bornes(m.vy, -sp.vmax, sp.vmax), vz = bornes(m.vz, -sp.vmax, sp.vmax);
        const v = Math.hypot(vx, vy, vz);
        if (v > sp.vmax) { vx *= sp.vmax / v; vy *= sp.vmax / v; vz *= sp.vmax / v; }
        let service = false;
        if (B.etat === "service") {
          if (B.tenuPar !== moi.id || maintenant < B.pret) return refus();
          if (Math.hypot(x - moi.x, z - moi.z) > 1.4 || y < sp.sol + 0.1 || y > 2.8) return refus();
          service = true;
        } else if (B.etat === "jeu") {
          if (B.fautif) return refus();
          const cur = Rally.position(c.sport, court, B.frappe, (maintenant - B.frappe.t0) / 1000);
          if (Math.hypot(x - cur.x, z - cur.z) > 1.6 || Math.abs(y - cur.y) > 1.3) return refus();
          if (Math.hypot(moi.x - x, moi.z - z) > sp.reach + 1 || y > sp.reachH + (moi.y || 0) + 0.6) return refus();
          if (Rally.cote(court, cur.x) !== cote && Math.abs(cur.x - court.cx) > 0.7) return refus();      // on ne frappe pas de l'autre cote du filet
          // les regles : on ne frappe pas deux fois de suite (sauf au volley : trois touches d'equipe, jamais le meme joueur deux fois)
          if (cote === B.dernierCote) {
            if (c.sport !== "volley" || B.touches >= sp.touches || B.dernierId === moi.id) {
              if (c.sport === "volley") { return this.pointDirect(c, 1 - cote, B.touches >= sp.touches ? "Quatre touches" : "Double touche"); }
              return refus();
            }
          }
        } else return refus();
        moi.frapperR = maintenant;
        const frappe = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, z: Math.round(z * 100) / 100, vx: Math.round(vx * 100) / 100, vy: Math.round(vy * 100) / 100, vz: Math.round(vz * 100) / 100, t0: maintenant, par: moi.id, cote };
        const jug = Rally.jugement(c.sport, court, frappe, cote, service);
        c.balle = { etat: "jeu", frappe, dernierCote: cote, dernierId: moi.id, touches: cote === B.dernierCote ? (B.touches || 1) + 1 : 1, fautif: c.sport !== "volley" && jug.point !== cote };
        setTimeout(() => this.pointRally(c, frappe.t0, jug), jug.t * 1000 + 160);
        return this.diffuserRally(c, { type: "frappe", par: moi.id });
      }
      default:
    }
  }

  // Un match sans joueur d'un des deux cotes s'arrete ; le serveur du service qui est parti passe la balle a un autre.
  verifierCote(c) {
    if (!c.match) return;
    const J = this.joueursRally(c);
    if (!J.some((e) => e.rq.cote === 0) || !J.some((e) => e.rq.cote === 1)) { this.finMatchRally(c, "Un côté est vide", -1); return; }
    if (c.balle.etat === "service" && !this.etats.has(c.balle.tenuPar)) this.preparerService(c, Date.now());
  }

  // Un point donne tout de suite (double touche, quatre touches…).
  pointDirect(c, cote, raison) {
    const t0 = c.balle.frappe?.t0 ?? Date.now();
    c.balle.frappe = { ...(c.balle.frappe || {}), t0 };
    this.pointRally(c, t0, { point: cote, raison });
  }

  // ------------------------------------------------------------------ courses au circuit (voitures, motos)
  // On s'inscrit au stand (15 s pour que d'autres viennent), 4 s de feux, 3 tours. Chaque navigateur pilote son
  // vehicule et annonce ses tours ; le serveur refuse un tour trop rapide ou annonce loin de la ligne, tient le
  // classement et inscrit la victoire. Seul, on fait un contre-la-montre (sans serveur : score du site).
  vueCourse() {
    const c = this.course;
    if (!c) return null;
    return {
      id: c.id, phase: c.phase, finAttente: c.finAttente, t0: c.t0 || 0, tours: Circuit.TOURS,
      joueurs: c.joueurs.map((j) => ({ id: j.id, nom: j.nom, vehicule: j.vehicule, place: j.place, tours: j.tours, fin: j.fin, meilleur: j.meilleur || 0 })),
      ordre: c.ordre || [],
    };
  }

  diffuserCourse(evt) {
    this.diffuser({ t: "course", c: this.vueCourse(), evt });
  }

  actionCourse(ws, moi, m, maintenant) {
    const erreur = (texte) => this.envoyer(ws, { t: "erreur", message: texte });
    if (maintenant - (moi.course || 0) < 300) return;
    moi.course = maintenant;
    const c = this.course;
    switch (m.action) {
      case "rejoindre": {
        if (!Circuit.dansZone(moi.x, moi.z, 2)) return erreur("Venez au circuit (portail sud du parc).");
        const vehicule = m.vehicule === "moto" ? "moto" : "voiture";
        if (c && c.phase !== "attente") return erreur("Une course est en cours : attendez la suivante, ou faites un contre-la-montre.");
        if (!c) {
          const id = maintenant;
          this.course = { id, phase: "attente", finAttente: maintenant + COURSE.attente, joueurs: [], ordre: [] };
          setTimeout(() => this.lancerCourse(id), COURSE.attente);
        }
        const C = this.course;
        const deja = C.joueurs.find((j) => j.id === moi.id);
        if (deja) deja.vehicule = vehicule;
        else {
          if (C.joueurs.length >= COURSE.max) return erreur(`La grille est complète (${COURSE.max} pilotes).`);
          C.joueurs.push({ id: moi.id, nom: moi.nom, vehicule, place: C.joueurs.length, tours: 0, fin: null });
        }
        return this.diffuserCourse({ type: "inscrit", nom: moi.nom });
      }
      case "quitter":
        return this.quitterCourse(moi.id);
      case "tour": {
        if (!c || c.phase !== "course") return;
        const j = c.joueurs.find((x) => x.id === moi.id);
        if (!j || j.fin || Number(m.n) !== j.tours + 1) return;
        const depuis = maintenant - j.dernier;
        if (depuis < Circuit.TOUR_MIN_MS) return erreur("Tour refusé : impossible d’aller si vite.");
        if (Math.hypot(moi.x - Circuit.DEPART.x, moi.z - Circuit.DEPART.z) > 16) return erreur("Tour refusé : passez la ligne d’arrivée.");
        j.tours++;
        j.dernier = maintenant;
        j.meilleur = Math.min(j.meilleur || Infinity, depuis);
        if (j.tours >= Circuit.TOURS) {
          j.fin = maintenant - c.t0;
          c.ordre.push(j.id);
          if (c.ordre.length === 1) setTimeout(() => this.finirCourse(c.id), COURSE.apresPremier);
        }
        if (c.joueurs.every((x) => x.fin)) return this.finirCourse(c.id);
        return this.diffuserCourse({ type: j.fin ? "arrivee" : "tour", id: j.id, nom: j.nom, n: j.tours, place: j.fin ? c.ordre.length : 0 });
      }
      default:
    }
  }

  quitterCourse(id) {
    const c = this.course;
    if (!c) return;
    const avant = c.joueurs.length;
    c.joueurs = c.joueurs.filter((j) => j.id !== id);
    if (c.joueurs.length === avant) return;
    if (!c.joueurs.length) { this.course = null; this.diffuser({ t: "course", c: null }); return; }
    if (c.phase === "course" && c.joueurs.every((x) => x.fin)) { this.finirCourse(c.id); return; }
    this.diffuserCourse();
  }

  lancerCourse(id) {
    const c = this.course;
    if (!c || c.id !== id || c.phase !== "attente") return;
    if (c.joueurs.length < 2) {
      this.course = null;
      this.diffuser({ t: "course", c: null, evt: { type: "annulee", raison: "Personne d’autre n’est venu. Faites un contre-la-montre en attendant !" } });
      return;
    }
    c.phase = "course";
    c.t0 = Date.now() + COURSE.feux;
    c.ordre = [];
    c.joueurs.forEach((j, i) => { j.place = i; j.tours = 0; j.fin = null; j.dernier = c.t0; });
    setTimeout(() => this.finirCourse(id), COURSE.feux + COURSE.duree);
    this.diffuserCourse({ type: "depart" });
  }

  async finirCourse(id) {
    const c = this.course;
    if (!c || c.id !== id || c.phase !== "course") return;
    c.phase = "fini";
    this.diffuserCourse({ type: "fin" });
    setTimeout(() => { if (this.course?.id === id) { this.course = null; this.diffuser({ t: "course", c: null }); } }, 12000);
    if (c.ordre.length) await this.victoire("course", c.ordre[0], c.joueurs.length);
  }

  // ------------------------------------------------------------------ partage des terrains (entrainements solo)
  reservation(lieu, maintenant) {
    const r = this.reservations[lieu];
    if (!r) return null;
    if (r.fin <= maintenant || !this.etats.has(r.id)) { delete this.reservations[lieu]; return null; }
    return r;
  }

  actionTerrain(ws, moi, m, maintenant) {
    const lieu = String(m.lieu || "");
    if (!RESERVATIONS[lieu]) return;
    const repondre = (ok, message = "") => this.envoyer(ws, { t: "terrain", lieu, ok, message });
    if (m.action === "liberer") {
      if (this.reservations[lieu]?.id === moi.id) delete this.reservations[lieu];
      return;
    }
    if (m.action !== "reserver") return;
    const basket = lieu.startsWith("basket");
    const match = basket ? this.matchBasket : this.matchFoot;
    if (match && match.fin > maintenant) return repondre(false, `Un match ${basket ? "de basket" : "de foot"} occupe le terrain (encore ${Math.ceil((match.fin - maintenant) / 60000)} min au plus).`);
    const r = this.reservation(lieu, maintenant);
    if (r && r.id !== moi.id) return repondre(false, `${r.nom} s’entraîne déjà ici (encore ${Math.ceil((r.fin - maintenant) / 1000)} s au plus).`);
    // un seul entrainement a la fois par joueur
    for (const [l, x] of Object.entries(this.reservations)) if (x.id === moi.id && l !== lieu) delete this.reservations[l];
    this.reservations[lieu] = { id: moi.id, nom: moi.nom, fin: maintenant + RESERVATIONS[lieu] };
    return repondre(true);
  }

  // ------------------------------------------------------------------ basket a plusieurs : ballon partage, equipes, match
  // L'equipe Nord (0) defend le panier nord et attaque le panier sud ; l'equipe Sud (1), l'inverse. En « demi-terrain », les
  // deux equipes tirent dans le meme panier (le nord). Le serveur arbitre la possession ; un tir est rejoue ici avec la meme
  // physique que dans les navigateurs (lib/jeux/basket.js) : on sait d'avance s'il rentre, et ou le ballon retombe.
  // Arbitrage simple : minuterie de 24 s par possession, faute sur une interception par derriere, ballon sorti, dunk, contre.
  vueBasket() {
    const equipes = [];
    for (const w of this.sockets()) {
      const e = this.etatDe(w);
      if (e && this.estSite(e) && (e.equipeB === 0 || e.equipeB === 1)) equipes.push([e.id, e.equipeB]);
    }
    if (this.matchBasket && this.matchBasket.fin < Date.now() - 5000) this.matchBasket = null;
    return { balle: this.balleBasket(Date.now()), score: this.basket.score, equipes, match: this.matchBasket, taille: this.basket.taille, demi: this.basket.demi, horloge: this.basket.horloge };
  }

  diffuserBasket(evt) {
    this.diffuserPres(this.Bk.TERRAIN.x, this.Bk.TERRAIN.z, 45, { s: this.site, t: "basket", b: this.vueBasket(), evt });
  }

  // Le ballon dans les mains de quelqu'un : la minuterie de 24 s court pour son equipe (elle continue entre coequipiers).
  donnerBalleB(id, maintenant = Date.now()) {
    this.basket.balle = { etat: "tenu", par: id };
    const eq = this.etats.get(id)?.equipeB;
    if (!this.matchBasket || eq === undefined) { this.arreterHorlogeB(); return; }
    const H = this.basket.horloge;
    if (H && H.equipe === eq && H.fin > maintenant) return;
    clearTimeout(this.minuterieB);
    const debut = maintenant;
    this.basket.horloge = { equipe: eq, debut, fin: debut + this.H24 };
    this.minuterieB = setTimeout(() => this.violationB(eq, debut), this.H24 + 80);
  }

  arreterHorlogeB() {
    clearTimeout(this.minuterieB);
    this.basket.horloge = null;
  }

  // 24 secondes sans tir : le ballon revient au centre, l'autre equipe engage.
  violationB(equipe, debut) {
    const H = this.basket.horloge;
    if (!H || H.debut !== debut || !this.matchBasket) return;
    this.arreterHorlogeB();
    const B = this.balleBasket(Date.now());
    if (B.etat !== "tenu" && B.etat !== "passe") return;
    this.basket.balle = { etat: "libre", x: this.Bk.TERRAIN.x, z: this.Bk.TERRAIN.z };
    this.basket.reserve = { equipe: 1 - equipe, jusqua: Date.now() + 4000 };
    this.diffuserBasket({ type: "violation", equipe });
  }

  finMatchBasket(debut) {
    if (this.matchBasket?.debut !== debut) return;
    clearTimeout(this.minuterieFinB);
    this.arreterHorlogeB();
    this.matchBasket = null;
    this.basket.reserve = null;
    const S = this.basket.score;
    const gagnant = S.nord > S.sud ? 0 : S.sud > S.nord ? 1 : -1;
    const humains = this.joueursSite().filter((e) => e.equipeB === 0 || e.equipeB === 1);
    if (gagnant >= 0 && humains.some((e) => e.equipeB === 0) && humains.some((e) => e.equipeB === 1)) {
      for (const e of humains) if (e.equipeB === gagnant) this.victoire("basket-match", e.id, humains.length);
    }
    this.diffuserBasket({ type: "fin", score: { ...S }, debut });
  }

  // Le ballon a l'instant present : un tir ou une passe finit sa course.
  balleBasket(maintenant) {
    const B = this.basket.balle;
    // un ballon qui retombe hors du terrain (dans le jardin) roule jusqu'a la ligne : on peut toujours le reprendre
    if (B.etat === "vol" && maintenant >= B.fin) this.basket.balle = { etat: "libre", ...this.Bk.dansTerrain(B.finX, B.finZ), rebond: !B.marque, depuis: maintenant };
    else if (B.etat === "passe" && maintenant >= B.fin) {
      const r = this.etats.get(B.a);
      if (r && Math.hypot(r.x - B.vers.x, r.z - B.vers.z) < 3) this.donnerBalleB(B.a, maintenant);
      else this.basket.balle = { etat: "libre", x: B.vers.x, z: B.vers.z };
    } else if (B.etat === "tenu" && !this.etats.has(B.par)) this.basket.balle = { etat: "libre", x: this.Bk.TERRAIN.x, z: this.Bk.TERRAIN.z };
    return this.basket.balle;
  }

  actionBasket(ws, moi, m, maintenant) {
    const erreur = (texte) => this.envoyer(ws, { t: "erreur", message: texte });
    if (!this.Bk.surTerrain(moi.x, moi.z, 3)) return erreur("Venez sur le terrain de basket.");
    // anti-rafale : les gestes de jeu d'un cote, les boutons (equipe, match) de l'autre (un clic n'est jamais avale)
    const bouton = ["equipe", "match", "mode", "tirage"].includes(m.action);
    const cle = bouton ? "basketBouton" : "basket";
    if (maintenant - (moi[cle] || 0) < (bouton ? 400 : 150)) return;
    moi[cle] = maintenant;
    const B = this.balleBasket(maintenant);
    const cote = m.cote === 0 || m.cote === 1 ? m.cote : -1;
    const jeu = !bouton && !this.tropVite(moi);                  // un joueur dont la position « saute » ne touche pas au ballon
    if (!bouton && !jeu) return;
    switch (m.action) {
      case "prendre": {
        if (B.etat !== "libre" || Math.hypot(moi.x - B.x, moi.z - B.z) > 1.8) return;
        const rs = this.basket.reserve;
        if (rs && rs.jusqua > maintenant && moi.equipeB !== rs.equipe) return;      // l'autre equipe engage d'abord
        const rebond = Boolean(B.rebond) && maintenant - (B.depuis || 0) < 3500;
        this.basket.reserve = null;
        this.donnerBalleB(moi.id, maintenant);
        return this.diffuserBasket({ type: "prise", par: moi.id, rebond });
      }
      case "tir": {
        if (B.etat !== "tenu" || B.par !== moi.id) return;
        const panier = this.Bk.PANIERS.find((p) => p.id === m.panier);
        const d = m.depart || {};
        const v = m.vitesse || {};
        const depart = { x: Number(d.x), y: bornes(d.y, 1.4, 3.2), z: Number(d.z) };
        if (!panier || !Number.isFinite(depart.x) || !Number.isFinite(depart.z) || Math.hypot(depart.x - moi.x, depart.z - moi.z) > 1.6) return;
        if (this.basket.demi && panier.id !== "nord") return;
        const vitesse = { x: bornes(v.x, -14, 14), y: bornes(v.y, -14, 14), z: bornes(v.z, -14, 14) };
        const r = this.Bk.simuler(depart, vitesse, panier);
        const dernier = r.trace[r.trace.length - 1];
        const R = this.Bk.repere(panier);
        const points = Math.hypot(depart.x - R.cx, depart.z - R.cz) > this.Bk.LIGNE_3PTS ? 3 : 2;
        const t0 = maintenant;
        this.arreterHorlogeB();
        this.basket.balle = { etat: "vol", par: moi.id, depart, vitesse, panier: panier.id, t0, fin: t0 + (r.trace.length / 60) * 1000, finX: dernier[0], finZ: dernier[2], marque: Boolean(r.panier) };
        if (r.panier) {
          const equipe = moi.equipeB;
          const nom = moi.nom;
          const attaque = panier.id === "sud" ? 0 : 1;           // l'equipe qui marque dans ce panier (en demi-terrain : les deux)
          const compte = this.basket.demi ? equipe === 0 || equipe === 1 : equipe === attaque;
          setTimeout(() => {
            if (this.basket.balle.t0 !== t0) return;
            if (compte) this.basket.score[equipe === 0 ? "nord" : "sud"] += points;
            if (compte && this.matchBasket) this.basket.reserve = { equipe: 1 - equipe, jusqua: Date.now() + 4500 };
            this.diffuserBasket({ type: "panier", par: nom, points, compte, propre: r.propre });
          }, r.tPanier * 1000);
        }
        return this.diffuserBasket({ type: "tir", par: moi.id });
      }
      case "dunk": {
        // un smash : tout pres du panier qu'on attaque, le ballon en main, on s'envole (2 points, sans jauge)
        if (B.etat !== "tenu" || B.par !== moi.id || maintenant - (moi.dunk || 0) < 1500) return;
        const equipe = moi.equipeB;
        const panier = this.basket.demi ? this.Bk.PANIERS[0] : equipe === 0 ? this.Bk.PANIERS[1] : equipe === 1 ? this.Bk.PANIERS[0] : this.Bk.PANIERS.slice().sort((p, q) => Math.hypot(p.x - moi.x, p.z - moi.z) - Math.hypot(q.x - moi.x, q.z - moi.z))[0];
        const R = this.Bk.repere(panier);
        if (Math.hypot(moi.x - R.cx, moi.z - R.cz) > 2.5) return erreur("Trop loin du panier pour un dunk.");
        moi.dunk = maintenant;
        this.arreterHorlogeB();
        const t0 = maintenant;
        this.basket.balle = { etat: "libre", x: R.cx + R.ux * 0.6, z: R.cz + R.uz * 0.6, depuis: maintenant };
        const compte = this.basket.demi ? equipe === 0 || equipe === 1 : equipe === (panier.id === "sud" ? 0 : 1);
        if (compte) this.basket.score[equipe === 0 ? "nord" : "sud"] += 2;
        if (compte && this.matchBasket) this.basket.reserve = { equipe: 1 - equipe, jusqua: maintenant + 4500 };
        void t0;
        return this.diffuserBasket({ type: "dunk", par: moi.nom, id: moi.id, points: 2, compte, panier: panier.id });
      }
      case "contre": {
        // un contre : on est en l'air (la hauteur de notre dernier pas), tout pres du tireur, tout au debut de son tir
        if (B.etat !== "vol" || B.par === moi.id || maintenant - B.t0 > 700 || maintenant - (moi.contre || 0) < 1200) return;
        const tireur = this.etats.get(B.par);
        if (!tireur || (tireur.equipeB !== undefined && tireur.equipeB === moi.equipeB)) return;
        if (Math.hypot(B.depart.x - moi.x, B.depart.z - moi.z) > 2.2 || (moi.y || 0) < 0.2) return;
        moi.contre = maintenant;
        if (Math.random() > 0.6) return this.diffuserBasket({ type: "contre-rate", par: moi.id, sur: B.par });
        this.basket.balle = { etat: "libre", x: B.depart.x + (Math.random() - 0.5) * 2, z: B.depart.z + (Math.random() - 0.5) * 2, depuis: maintenant };
        const c = this.Bk.dansTerrain(this.basket.balle.x, this.basket.balle.z);
        this.basket.balle.x = c.x;
        this.basket.balle.z = c.z;
        return this.diffuserBasket({ type: "contre", par: moi.id, sur: B.par });
      }
      case "passe": {
        if (B.etat !== "tenu" || B.par !== moi.id) return;
        const cible = this.etats.get(Number(m.a));
        if (!cible || cible.id === moi.id) return;
        const d = Math.hypot(cible.x - moi.x, cible.z - moi.z);
        if (d > 14) return erreur("Trop loin pour une passe.");
        this.basket.balle = { etat: "passe", par: moi.id, a: cible.id, de: { x: moi.x, z: moi.z }, vers: { x: cible.x, z: cible.z }, t0: maintenant, fin: maintenant + (d / 9) * 1000 + 60 };
        return this.diffuserBasket({ type: "passe", par: moi.id, a: cible.id });
      }
      case "voler": {
        if (B.etat !== "tenu" || B.par === moi.id || maintenant - (moi.volB || 0) < 1200) return;
        const porteur = this.etats.get(B.par);
        if (!porteur || Math.hypot(porteur.x - moi.x, porteur.z - moi.z) > 1.5) return;
        moi.volB = maintenant;
        // par derriere (le porteur nous tourne le dos) : une interception ratee est une faute
        const d = Math.hypot(porteur.x - moi.x, porteur.z - moi.z) || 1;
        const derriere = (Math.sin(porteur.r || 0) * (porteur.x - moi.x) + Math.cos(porteur.r || 0) * (porteur.z - moi.z)) / d > 0.5;
        const reussi = Math.random() < 0.35;
        if (reussi) this.donnerBalleB(moi.id, maintenant);
        else if (derriere && this.matchBasket && Math.random() < 0.5) { moi.volB = maintenant + 2500; return this.diffuserBasket({ type: "faute", par: moi.id, sur: porteur.id }); }
        return this.diffuserBasket({ type: reussi ? "interception" : "vol-rate", par: moi.id, sur: porteur.id });
      }
      case "equipe": {
        if (this.matchBasket && cote >= 0 && moi.equipeB !== cote) return erreur("Le match est lancé : attendez la fin pour changer d’équipe.");
        if (cote >= 0 && moi.equipeB !== cote && this.joueursSite().filter((e) => e.equipeB === cote).length >= this.basket.taille) {
          return erreur(`L’équipe ${cote ? "Sud" : "Nord"} est complète (${this.basket.taille} joueur${this.basket.taille > 1 ? "s" : ""}).`);
        }
        if (cote < 0) delete moi.equipeB;
        else { moi.equipeB = cote; moi.siteSport = this.site; }
        // une equipe a la fois : on quitte celle du foot
        if (cote >= 0 && (moi.equipe !== undefined || moi.poste !== undefined)) {
          delete moi.equipe;
          delete moi.poste;
          this.lacherBallonFoot(moi.id, maintenant);
          this.diffuserPres(this.cx, this.cz, 45, { s: this.site, t: "foot", foot: this.vueFoot() });
        }
        this.garderEtat(ws, moi);
        return this.diffuserBasket();
      }
      case "mode": {
        if (this.matchBasket) return erreur("Le match est lancé : le format ne change plus.");
        const n = Number(m.taille);
        if (![1, 2, 3, 5].includes(n)) return;
        this.basket.taille = n;
        this.basket.demi = Boolean(m.demi);
        return this.diffuserBasket();
      }
      case "tirage": {
        if (this.matchBasket) return erreur("Le match est lancé : le tirage se fait avant l’entre-deux.");
        const ici = [];
        for (const w of this.sockets()) {
          const e = this.etatDe(w);
          if (e && this.Bk.surTerrain(e.x, e.z, 3)) ici.push({ w, e });
        }
        for (let i = ici.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ici[i], ici[j]] = [ici[j], ici[i]]; }
        ici.forEach(({ w, e }, i) => {
          if (i < this.basket.taille * 2) { e.equipeB = i % 2; e.siteSport = this.site; delete e.equipe; delete e.poste; } else delete e.equipeB;
          this.garderEtat(w, e);
        });
        this.diffuserPres(this.cx, this.cz, 45, { s: this.site, t: "foot", foot: this.vueFoot() });
        return this.diffuserBasket({ type: "tirage", n: Math.min(ici.length, this.basket.taille * 2) });
      }
      case "match": {
        if (this.matchBasket && this.matchBasket.fin > maintenant) return erreur("Un match est déjà en cours.");
        const solo = ["basket-nord", "basket-sud"].map((l) => this.reservation(l, maintenant)).find((r) => r && r.id !== moi.id);
        if (solo) return erreur(`${solo.nom} fait un concours solo (encore ${Math.ceil((solo.fin - maintenant) / 1000)} s au plus) : le match pourra commencer ensuite.`);
        const debut = maintenant;
        this.matchBasket = { debut, fin: debut + this.DUREE_BASKET, par: moi.nom, taille: this.basket.taille, demi: this.basket.demi };
        this.basket.score = { nord: 0, sud: 0 };
        this.basket.balle = { etat: "libre", x: this.Bk.TERRAIN.x, z: this.Bk.TERRAIN.z };
        this.basket.reserve = null;
        this.arreterHorlogeB();
        clearTimeout(this.minuterieFinB);
        this.minuterieFinB = setTimeout(() => this.finMatchBasket(debut), this.DUREE_BASKET);
        return this.diffuserBasket({ type: "debut", par: moi.nom });
      }
      default:
    }
  }

  // ------------------------------------------------------------------ devine mon mime
  vueMime() {
    const M = this.mime;
    return {
      joueurs: M.joueurs.map((id) => ({ id, nom: this.etats.get(id)?.nom || "…" })), scores: M.scores,
      mimeur: M.mimeur, categorie: M.mimeur ? M.categorie : null, finManche: M.finManche, trouves: M.trouves, prochaine: M.prochaine,
    };
  }

  diffuserMime(extra = {}) {
    this.diffuserPres(-7.5, 50, 35, { t: "mime", mime: this.vueMime(), ...extra }, this.mime.joueurs);
  }

  async actionMime(ws, moi, m, maintenant) {
    const M = this.mime;
    if (m.action === "rejoindre") {
      if (!M.joueurs.includes(moi.id)) M.joueurs.push(moi.id);
      M.scores[moi.id] = M.scores[moi.id] || 0;
      if (!M.mimeur && M.joueurs.length >= Mime.MIN && !M.prochaine) M.prochaine = maintenant + 4000;
    } else if (m.action === "quitter") {
      M.joueurs = M.joueurs.filter((i) => i !== moi.id);
      if (M.mimeur === moi.id) this.finManche("Le mimeur est parti.");
      if (M.joueurs.length < Mime.MIN) { M.prochaine = 0; if (M.mimeur) this.finManche("Pas assez de joueurs."); }
    } else if (m.action === "passer") {
      if (M.mimeur !== moi.id || M.passes >= 2) return;
      M.passes++;
      M.deja.push(M.mot);
      Object.assign(M, Mime.tirer(Math.random, M.deja));
      this.envoyer(ws, { t: "mime-secret", mot: M.mot, categorie: M.categorie });
    } else {
      return;
    }
    await this.ctx.storage.put("mime", M);
    this.diffuserMime();
    await this.planifier();
  }

  nouvelleManche() {
    const M = this.mime;
    M.joueurs = M.joueurs.filter((id) => this.ctx.getWebSockets(String(id)).length);
    if (M.joueurs.length < Mime.MIN) { M.prochaine = 0; return; }
    const i = M.dernierMimeur ? (M.joueurs.indexOf(M.dernierMimeur) + 1) % M.joueurs.length : 0;
    M.mimeur = M.joueurs[i];
    M.dernierMimeur = M.mimeur;
    Object.assign(M, Mime.tirer(Math.random, M.deja));
    M.deja = [...M.deja, M.mot].slice(-40);
    M.finManche = Date.now() + Mime.DUREE_MANCHE * 1000;
    M.trouves = [];
    M.passes = 0;
    M.prochaine = 0;
    this.envoyerA(M.mimeur, { t: "mime-secret", mot: M.mot, categorie: M.categorie });
    this.diffuserMime({ debut: true });
  }

  finManche(raison) {
    const M = this.mime;
    const mot = M.mot;
    M.mimeur = null;
    M.mot = null;
    M.finManche = 0;
    M.prochaine = M.joueurs.length >= Mime.MIN ? Date.now() + 6000 : 0;
    this.diffuserMime({ fin: { mot, raison } });
  }

  // Une proposition dans la discussion : si elle est juste, on ne la montre pas aux autres.
  devinerMime(moi, texte) {
    const M = this.mime;
    if (!M.mimeur || !M.mot || !M.joueurs.includes(moi.id) || moi.id === M.mimeur) return false;
    if (M.trouves.includes(moi.id)) return Mime.trouve(texte, M.mot); // deja trouve : on ne revele pas le mot
    if (!Mime.trouve(texte, M.mot)) return false;
    M.trouves.push(moi.id);
    // le premier qui trouve remporte la manche (classement des mimes)
    if (M.trouves.length === 1) this.victoire("mime", moi.id, M.joueurs.length);
    M.scores[moi.id] = (M.scores[moi.id] || 0) + (M.trouves.length === 1 ? 3 : 2);
    M.scores[M.mimeur] = (M.scores[M.mimeur] || 0) + 1;
    this.envoyerA(moi.id, { t: "mime-bravo", mot: M.mot });
    this.diffuserMime({ trouve: moi.nom });
    if (M.trouves.length >= M.joueurs.length - 1) this.finManche("Tout le monde a trouvé !");
    this.ctx.storage.put("mime", M);
    this.planifier();
    return true;
  }

  // ------------------------------------------------------------------ minuteries (une seule alarme)
  async planifier() {
    const dates = [];
    try { await this.chargerRues?.(); const r = this.prochaineEcheanceRues?.(); if (r) dates.push(r); } catch (e) { console.error("rues", e?.message); }
    for (const t of Object.values(this.tables)) {
      for (const c of ["blanc", "noir"]) if (t.sieges[c]?.absent) dates.push(t.sieges[c].absent);
      if (t.partie && !t.partie.fin && t.partie.echeance) dates.push(t.partie.echeance);
      else if (t.partie && !t.partie.fin && t.partie.attente && t.partie.attenteJusque) dates.push(t.partie.attenteJusque);
    }
    for (const s of Object.values(this.salons)) {
      for (const p of s.places) if (p?.absent) dates.push(p.absent);
      if (s.partie && !s.partie.etat.fin) dates.push(s.partie.echeance || s.partie.attenteJusque || Date.now() + 1000);
    }
    if (this.ring.enCours) dates.push(this.ring.echeance);
    if (this.mime.finManche) dates.push(this.mime.finManche);
    if (this.mime.prochaine) dates.push(this.mime.prochaine);
    const partis = this.prochainPartis?.();
    if (partis) dates.push(partis);
    try { if (this.paysMonde?.()) await this.chargerPropMonde(); } catch (e) { console.error("biens", e?.message); }
    const loyer = this.prochainLoyer?.();
    if (loyer) dates.push(loyer);
    if (!dates.length) return;
    const prochaine = Math.max(Date.now() + 500, Math.min(...dates));
    const actuelle = await this.ctx.storage.getAlarm();
    if (!actuelle || actuelle > prochaine + 250 || actuelle < Date.now()) await this.ctx.storage.setAlarm(prochaine);
  }

  async alarm() {
    const maintenant = Date.now();
    try { await this.verifierPartis?.(); } catch (e) { console.error("partis", e?.message); }
    await this.alarmeRues?.();
    await this.balayerLoyers?.();
    // la pendule des echecs et des dames : le joueur qui n'a pas joue a temps perd
    for (const t of Object.values(this.tables)) {
      const p = t.partie;
      // personne n'a encore vu l'echiquier : la pendule demarre quand meme apres PRET_MAX_MS
      if (p && !p.fin && p.attente && p.attenteJusque && p.attenteJusque <= maintenant) { this.armerTable(t); await this.garder(); this.diffuserTables(t.id); continue; }
      if (!p || p.fin || !p.echeance || p.echeance > maintenant) continue;
      const lent = t.sieges[p.tour];
      await this.finir(t, { gagnant: p.tour === "blanc" ? "noir" : "blanc", raison: `Temps écoulé : ${lent?.nom || "le joueur"} n’a pas joué à temps.` });
      await this.garder();
      this.diffuserTables(t.id);
    }
    // places liberees une minute apres un depart
    for (const t of Object.values(this.tables)) {
      for (const c of ["blanc", "noir"]) {
        const s = t.sieges[c];
        if (!s?.absent || s.absent > maintenant) continue;
        if (t.partie && !t.partie.fin && t.partie.coups.length) await this.finir(t, { gagnant: c === "blanc" ? "noir" : "blanc", raison: `${s.nom} est parti : victoire par forfait.` });
        if (t.partie && !t.partie.fin) t.partie = null;
        t.sieges[c] = null;
        this.diffuserTables(t.id);
      }
    }
    for (const s of Object.values(this.salons)) {
      const J = JEUX[s.jeu];
      let change = false;
      s.places.forEach((p, i) => {
        if (!p?.absent || p.absent > maintenant) return;
        s.places[i] = null;
        change = true;
        if (s.partie && !s.partie.etat.fin) {
          const idx = s.partie.joueurs.indexOf(p.id);
          if (idx >= 0) s.partie.etat = J.abandon ? J.abandon(s.partie.etat, idx) : { ...s.partie.etat, fin: { gagnant: 1 - idx, raison: `${p.nom} est parti.` } };
        }
      });
      // personne n'a encore vu la table : on demarre quand meme apres PRET_MAX_MS
      if (s.partie && !s.partie.etat.fin && !s.partie.echeance && s.partie.attenteJusque && s.partie.attenteJusque <= maintenant) { this.armerSalon(s); change = true; }
      // tour trop long : on joue a sa place (au deuxieme retard de suite, il est sorti de la partie) ; les DEUX joueurs en sont prevenus
      else if (s.partie && !s.partie.etat.fin && s.partie.echeance && s.partie.echeance <= maintenant) {
        const idx = s.partie.etat.tour;
        const lent = s.partie.noms[idx] || "Le joueur";
        s.partie.lenteurs[idx] = (s.partie.lenteurs[idx] || 0) + 1;
        const sorti = s.partie.lenteurs[idx] >= LENTEURS_MAX && J.abandon;
        try {
          s.partie.etat = sorti ? J.abandon(s.partie.etat, idx) : J.auto(s.partie.etat, idx, Math.random);
          if (sorti && s.partie.etat.fin) s.partie.etat = { ...s.partie.etat, fin: { ...s.partie.etat.fin, raison: `${lent} a laissé passer son temps ${LENTEURS_MAX} fois de suite : partie terminée.` } };
        } catch (e) {
          console.error("auto", s.id, e.message);
        }
        s.partie.avis = { n: (s.partie.avis?.n || 0) + 1, texte: sorti ? `Temps écoulé : ${lent} sort de la partie.` : `Temps écoulé : ${lent} n’a pas joué, le jeu a joué pour lui.` };
        s.partie.echeance = maintenant + DELAI_TOUR[s.jeu];
        change = true;
      }
      if (s.partie?.etat.fin && !s.partie.enregistre) {
        s.partie.enregistre = true;
        const g = s.partie.etat.fin.gagnant;
        if (g !== null && g !== undefined) await this.victoire(s.jeu, s.partie.joueurs[g], s.partie.joueurs.length);
        try { await this.reglerParis?.(s.jeu, g !== null && g !== undefined ? s.partie.joueurs[g] : null, s.partie.joueurs); } catch (e) { console.error("paris", e?.message); }
      }
      if (change) this.diffuserSalon(s);
    }
    if (this.ring.enCours && this.ring.echeance <= maintenant) {
      const r = this.ring;
      const g = r.pv.rouge === r.pv.bleu ? null : r.pv.rouge > r.pv.bleu ? "rouge" : "bleu";
      await this.finCombat(g, g ? `Temps écoulé : ${r[g]?.nom || g} gagne aux points.` : "Temps écoulé : égalité parfaite !");
    }
    if (this.mime.finManche && this.mime.finManche <= maintenant) this.finManche("Temps écoulé !");
    if (this.mime.prochaine && this.mime.prochaine <= maintenant) this.nouvelleManche();
    await this.garder();
    await this.planifier();
  }

  // ------------------------------------------------------------------ depart
  async webSocketClose(ws) {
    await this.depart(ws);
  }

  async webSocketError(ws) {
    await this.depart(ws);
  }

  // Les delais entre deux actions (chat, appel, geste, visite...) vivent sur la fiche de la connexion : sans cette memoire, se
  // reconnecter toutes les secondes les remettait a zero (contournement du delai de 1,2 s entre deux messages).
  // Positions durables : au plus un put groupe par minute (la position de tous les joueurs connectes, par lots de 100 cles), jamais un
  // par message « bouge ». Le depart d'un joueur ecrit la sienne tout de suite (c'est ce qui sert quand la salle est repartie de zero).
  garderPositions(maintenant) {
    if (maintenant - (this.posEcrit || 0) < POS_PERIODE_MS) return;
    this.posEcrit = maintenant;
    this.ecrirePositions([...this.etats.keys()]);
  }

  ecrirePositions(ids) {
    const maintenant = Date.now();
    const lots = {};
    let n = 0;
    for (const id of ids) {
      const e = this.etats.get(id);
      const p = e && Number.isFinite(e.x) && Number.isFinite(e.z) ? { x: e.x, z: e.z, r: Number.isFinite(e.r) ? e.r : Math.PI } : this.positions.get(id);
      if (!p) continue;
      lots[`pos:${id}`] = { x: p.x, z: p.z, r: p.r, t: maintenant };
      this.positions.set(id, { x: p.x, z: p.z, r: p.r, t: maintenant });
      n++;
    }
    if (this.positions.size > POS_MEMOIRE_MAX) {
      for (const [id, p] of this.positions) { if (this.positions.size <= POS_MEMOIRE_MAX / 2) break; if (!this.etats.has(id) && maintenant - p.t > 10 * 60_000) this.positions.delete(id); }
    }
    // la derniere place sur la carte du pays : ecrite dans le MEME lot de la minute (jamais un put de plus par message)
    for (const id of this.paysSale) {
      const q = this.paysPos.get(id);
      if (q) lots[`paysPos:${id}`] = { x: q.x, z: q.z, r: q.r, t: maintenant };
    }
    this.paysSale.clear();
    if (this.paysPos.size > POS_MEMOIRE_MAX) {
      for (const [id, q] of this.paysPos) { if (this.paysPos.size <= POS_MEMOIRE_MAX / 2) break; if (!this.etats.has(id) && maintenant - q.t > 10 * 60_000) this.paysPos.delete(id); }
    }
    const cles = Object.keys(lots);
    for (let i = 0; i < cles.length; i += 100) {
      const lot = {};
      for (const k of cles.slice(i, i + 100)) lot[k] = lots[k];
      this.ctx.storage.put(lot).catch((x) => console.error("position", x?.message));
    }
    if (n && maintenant - (this.posPurge || 0) >= POS_PURGE_MS) { this.posPurge = maintenant; this.purgerPositions(maintenant).catch((x) => console.error("purge position", x?.message)); }
  }

  // Les joueurs pas revus depuis 30 jours sont oublies : la taille du stockage reste bornee.
  async purgerPositions(maintenant) {
    const vieux = [];
    for (const prefixe of ["pos:", "paysPos:"]) {
      const tout = await this.ctx.storage.list({ prefix: prefixe });
      for (const [k, v] of tout) if (!(maintenant - Number(v?.t) < POS_OUBLI_MS) && !this.etats.has(Number(k.slice(prefixe.length)))) vieux.push(k);
    }
    for (let i = 0; i < vieux.length; i += 128) await this.ctx.storage.delete(vieux.slice(i, i + 128));
  }

  // La derniere place du joueur sur la carte du pays `pays` (memoire, sinon stockage durable) ; null si jamais venu ou si elle n'est plus
  // plausible (hors region) : l'appelant prend alors le point de depart.
  async dernierePosPays(id, pays) {
    let q = this.paysPos.get(id);
    if (!q) {
      try { const lu = await this.ctx.storage.get(`paysPos:${id}`); if (lu && typeof lu === "object" && Date.now() - Number(lu.t) < POS_OUBLI_MS) q = lu; } catch (e) { console.error("lecture position pays", e?.message); }
    }
    if (!q || typeof q.x !== "number" || typeof q.z !== "number" || !Number.isFinite(q.x) || !Number.isFinite(q.z) || !Regions.regionDe(q.x, q.z, pays)) return null;
    return { x: q.x, z: q.z };
  }

  garderCadences(moi) {
    const c = { vu: Date.now() };
    for (const k of CADENCES) if (moi[k]) c[k] = moi[k];
    if (Number.isFinite(moi.reserveDep)) { c.reserveDep = moi.reserveDep; c.tReserve = moi.tReserve; }
    this.cadences.set(moi.id, c);
    if (this.cadences.size > 3000) for (const [id, x] of this.cadences) if (Date.now() - x.vu > 10 * 60_000) this.cadences.delete(id);
  }

  async depart(ws) {
    if (this.ctx.getTags(ws).includes("refuse")) return;
    const moi = this.etatDe(ws);
    if (!moi) return;
    this.positions.set(moi.id, { x: moi.x, z: moi.z, r: moi.r, t: Date.now() });
    this.ecrirePositions([moi.id]);
    this.garderCadences(moi);
    // Si le meme membre a une autre fenetre ouverte, il n'est pas parti.
    if (this.ctx.getWebSockets(String(moi.id)).some((autre) => autre !== ws)) return;
    // (l'action d'abord : un recherche qui part va en prison, ce qui s'ecrit dans sa vie avant qu'elle soit rangee)
    try { await this.chargerActions(); this.departAction(moi); } catch (e) { console.error("action depart", e?.message); }
    try { await this.verrouVie(moi.id, () => this.departVie(moi)); } catch (e) { console.error("vie depart", e?.message); }
    this.passagers?.delete(moi.id);
    this.actionPassager?.({ send() {} , deserializeAttachment() {} }, moi, { action: "passager-fin" });
    const SS = this.estSite(moi) ? this : this.siteVille;          // le terrain (villa ou ville) ou il jouait
    if ((moi.equipe !== undefined && SS.matchFoot) || (moi.equipeB !== undefined && SS.matchBasket)) {
      this.reprises.set(moi.id, { site: SS.site, foot: SS.matchFoot ? moi.equipe : undefined, debutFoot: SS.matchFoot?.debut, basket: SS.matchBasket ? moi.equipeB : undefined, debutBasket: SS.matchBasket?.debut });
    }
    this.etats.delete(moi.id);
    this.presenceEffacer(moi.id);
    this.sales.delete(moi.id);
    this.salesLent.delete(moi.id);
    this.debits.delete(moi.id);
    this.diffuser({ t: "part", id: moi.id }, ws);
    // au Serpent a deux : il ne fait plus la queue ; s'il jouait, l'autre gagne
    if (this.serpent.attente?.id === moi.id) this.serpent.attente = null;
    const duel = this.serpent.partie;
    if (duel && !duel.etat.fin) {
      const i = duel.joueurs.findIndex((j) => j.id === moi.id);
      if (i >= 0) await this.finSerpent({ gagnant: 1 - i, raison: `${moi.nom} a quitté la villa.` });
    }
    // ses appels a jouer s'effacent (on ne rejoint pas quelqu'un qui est parti)
    if (this.appels.some((a) => a.de.id === moi.id)) {
      this.appels = this.appels.filter((a) => a.de.id !== moi.id);
      await this.ctx.storage.put("appels", this.appels);
      this.diffuserAppels();
    }
    this.lacherBallonFoot(moi.id);
    this.siteVille.lacherBallonFoot(moi.id);
    if (moi.rq) { const c = this.rallyCourts[moi.rq.court]; delete moi.rq; this.verifierCote(c); this.diffuserRally(c); }
    if (moi.poste !== undefined || moi.equipe !== undefined) SS.diffuserPres(SS.cx, SS.cz, 45, { s: SS.site, t: "foot", foot: SS.vueFoot() });
    if (this.course?.joueurs.some((j) => j.id === moi.id)) this.quitterCourse(moi.id);
    for (const S of [this, this.siteVille]) {
      const balleB = S.basket.balle;
      if ((balleB.etat === "tenu" && balleB.par === moi.id) || (balleB.etat === "passe" && balleB.a === moi.id)) {
        S.basket.balle = { etat: "libre", x: S.Bk.TERRAIN.x, z: S.Bk.TERRAIN.z };
        S.diffuserBasket({ type: "sortie", par: moi.id });
      } else if (moi.equipeB !== undefined && S.estSite(moi)) S.diffuserBasket();
    }
    let change = false;
    const absent = Date.now() + ABSENCE_MS;
    for (const t of Object.values(this.tables)) for (const c of ["blanc", "noir"]) if (t.sieges[c]?.id === moi.id) { t.sieges[c].absent = absent; change = true; }
    for (const s of Object.values(this.salons)) for (const p of s.places) if (p?.id === moi.id) { p.absent = absent; change = true; }
    const r = this.ring;
    const coin = r.rouge?.id === moi.id ? "rouge" : r.bleu?.id === moi.id ? "bleu" : null;
    if (coin) {
      if (r.enCours) await this.finCombat(coin === "rouge" ? "bleu" : "rouge", `${moi.nom} a quitté la villa.`);
      r[coin] = null;
      change = true;
      this.diffuserRing();
    }
    if (this.mime.joueurs.includes(moi.id)) {
      this.mime.joueurs = this.mime.joueurs.filter((i) => i !== moi.id);
      if (this.mime.mimeur === moi.id) this.finManche(`${moi.nom} est parti.`);
      change = true;
      this.diffuserMime();
    }
    if (change) {
      await this.garder();
      this.diffuserTables();
      await this.planifier();
    }
  }
}

// Le miroir des etats des visiteurs. Apres une mise en veille de la salle, il est vide et ne se remplit qu'au fil des messages de
// chacun : « cette personne n'est plus dans la villa » alors qu'elle y est, propositions et messages perdus (N4, N5). Un id absent
// est donc relu depuis les connexions encore ouvertes (get et has), une seule fois par appel.
class EtatsParesseux extends Map {
  constructor(salle) { super(); this.salle = salle; this.enCours = false; }
  get(id) {
    const v = super.get(id);
    if (v !== undefined || this.enCours || typeof id !== "number") return v;
    this.enCours = true;
    try { for (const w of this.salle.ctx.getWebSockets(String(id))) this.salle.etatDe(w); } finally { this.enCours = false; }
    return super.get(id);
  }
  has(id) { return super.has(id) || (!this.enCours && this.get(id) !== undefined); }
}

function nouvellePartie(jeu) {
  if (jeu === "echecs") return { fen: new Chess().fen(), tour: "blanc", coups: [], dernier: null, echec: false, fin: null, debut: Date.now() };
  const d = Dames.nouvellePartie();
  return { plateau: d.plateau, tour: "blanc", coups: [], coupsDames: 0, dernier: null, fin: null, debut: Date.now() };
}

function vueTable(t) {
  return { id: t.id, jeu: t.jeu, sieges: t.sieges, partie: t.partie, delai: t.delai || 0 };
}

// l'avatar vu par les autres : celui du joueur (nettoye) + les bijoux qu'il porte, poses par le serveur (lib/jeux/bijoux.js)
// (les tenues enregistrees de la garde-robe ne regardent que leur proprietaire : elles ne sont pas diffusees)
const avecBijoux = (e) => {
  if (!e.avatar) return e.avatar;
  const { tenues, ...a } = e.avatar;
  return e.bij ? { ...a, bijoux: e.bij } : a;
};

// L'avatar sans sa photo (texture, relief) : ce qui tient dans la piece jointe d'une connexion.
function avatarSansPhoto(a) {
  if (!a || typeof a !== "object") return a;
  const { photo, allege, ...reste } = a;
  return reste;
}

function publique(e) {
  return { id: e.id, nom: e.nom, couleur: e.couleur, section: e.section, avatar: avecBijoux(e), role: e.role, clan: e.clan || null, x: r2(e.x), z: r2(e.z), r: r2(e.r), a: e.a, y: r2(e.y || 0) };
}

installerVie(Villa);
installerMonde(Villa);
installerAction(Villa);
installerAnimaux(Villa);
installerMetiers(Villa);
installerBoutiques(Villa);
installerPassagers(Villa);
installerGarage(Villa);
installerGarages(Villa);
installerConcessionnaire(Villa);
installerFinance(Villa);
installerEconomie(Villa);
installerBourse(Villa);
installerRevenus(Villa);
installerDette(Villa);
installerCommerce(Villa);
installerEvenements(Villa);
installerCasino(Villa);
installerMer(Villa);
installerVilles(Villa);
installerAeroport(Villa);
installerVoyages(Villa);
installerPresence(Villa);
installerPays(Villa);
installerGardeRobe(Villa);
installerCourses(Villa);
installerStand(Villa);
installerHippodrome(Villa);
installerTresor(Villa);
installerPlongee(Villa);
installerImmobilier(Villa);
installerBiens(Villa);
installerArchitecte(Villa);
installerBoutiquesMonde(Villa);
installerCrimeMonde(Villa);
installerPub(Villa);
installerEncheres(Villa);
installerGroupes(Villa);
installerSims(Villa);
installerParis(Villa);
installerTournois(Villa);
installerAchats(Villa);
installerRestitution(Villa);
installerRelations(Villa);
installerCarrieres(Villa);
installerModesJoueurs(Villa);          // L15 : modes des joueurs (apres installerCourses et installerStand, qu'il enveloppe)
Villa.prototype.espaceDe = function (e) { return espaceDe(e, this.pv); };

// les « discussions avec 3 personnes differentes » (mission du jour)
Villa.prototype.parlerA = function (moi, a = null) {
  const v = this.vieDe(moi.id);
  if (!v) return;
  const jour = new Date().toISOString().slice(0, 10);
  if (v.parle.jour !== jour) v.parle = { jour, ids: [] };
  const voisins = a ? [a] : [...this.etats.values()].filter((e) => e.id !== moi.id && (e.x - moi.x) ** 2 + (e.z - moi.z) ** 2 < 100).map((e) => e.id);
  for (const id of voisins) if (!v.parle.ids.includes(id) && v.parle.ids.length < 50) { v.parle.ids.push(id); this.compter(moi.id, "parler"); }
  this.ajouterBesoins(moi.id, { social: 2 });
};

// Ce Worker ne repond a rien directement : on n'entre dans la villa que par le site.
export default {
  async fetch() {
    return new Response("Introuvable", { status: 404 });
  },
};
