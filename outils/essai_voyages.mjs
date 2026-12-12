// Banc des VOYAGES (aerogare, gare maritime, peage ; avion, bateau, voiture) : lance SEUL.
//   node outils/essai_voyages.mjs
// Il fait tourner les VRAIES fonctions du serveur (ville-voyages.js, ville-aeroport.js, vie.js...) sur de faux « Durable Objects » en
// memoire (un par ville, qui partagent UNE base) et sur une vraie base SQLite (node:sqlite) avec le schema de lib/villa.js
// (index unique : un seul billet en cours). Il verifie le catalogue (prix, lieux, liaisons), la validation serveur (lieu, prix,
// delai, billet unique, voiture) et surtout qu'AUCUN argent ni aucune voiture ne se perd ni ne se duplique, meme si la connexion coupe.
import * as V from "../lib/jeux/ville.js";
import { porteLocale } from "../lib/jeux/cartes/placement.js";
import * as G from "../lib/jeux/garages.js";
import * as Vie from "../lib/jeux/vie.js";
import * as E from "../lib/jeux/evenements.js";
import * as F from "../lib/jeux/finance.js";
import { installerVie, viePropre } from "../villa-serveur/vie.js";
import { installerAction } from "../villa-serveur/ville-action.js";
import { installerMonde } from "../villa-serveur/ville-monde.js";
import { installerGarage } from "../villa-serveur/ville-garage.js";
import { installerFinance } from "../villa-serveur/ville-finance.js";
import { installerEvenements } from "../villa-serveur/ville-evenements.js";
import { installerTresor } from "../villa-serveur/ville-tresor.js";
import { installerImmobilier } from "../villa-serveur/ville-immobilier.js";
import { installerAnimaux } from "../villa-serveur/ville-animaux.js";
import { installerMetiers } from "../villa-serveur/ville-metiers.js";
import { installerBoutiques } from "../villa-serveur/ville-boutiques.js";
import { installerPassagers } from "../villa-serveur/ville-passagers.js";
import { installerCommerce } from "../villa-serveur/ville-commerce.js";
import { installerCasino } from "../villa-serveur/ville-casino.js";
import { installerMer } from "../villa-serveur/ville-mer.js";
import { installerPub } from "../villa-serveur/ville-pub.js";
import { installerGroupes } from "../villa-serveur/ville-groupes.js";
import { installerSims } from "../villa-serveur/ville-sims.js";
import { installerParis } from "../villa-serveur/ville-paris.js";
import { installerTournois } from "../villa-serveur/ville-tournois.js";
import { installerAchats } from "../villa-serveur/ville-achats.js";
import { installerRelations } from "../villa-serveur/ville-relations.js";
import { installerGarages } from "../villa-serveur/ville-garages.js";
import { installerAeroport } from "../villa-serveur/ville-aeroport.js";
import { installerVilles } from "../villa-serveur/ville-villes.js";
import { installerVoyages } from "../villa-serveur/ville-voyages.js";
import * as VV from "../lib/jeux/villes.js";
import { nomSalle } from "../lib/salles.js";
import * as Y from "../lib/jeux/voyages.js";
import * as EC from "../lib/jeux/economie.js";
import * as A from "../lib/jeux/aeroport.js";
import { SCHEMA_VILLA } from "../lib/villa.js";
import { DatabaseSync } from "node:sqlite";

let ok = 0;
let total = 0;
const echecs = [];
const verifier = (nom, condition, detail = "") => {
  total++;
  if (condition) ok++;
  else echecs.push(nom);
  console.log(`${condition ? "✅" : "❌"} ${nom}${condition ? "" : `  → ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 300)}`}`);
};
let T0 = Date.UTC(2026, 5, 1, 8, 0, 0);

// ------------------------------------------------------------------ une base D1 en memoire (vraie SQL)
class D1 {
  constructor() { this.db = new DatabaseSync(":memory:"); this.panne = false; }
  prepare(sql) {
    const st = { run: (...a) => this.db.prepare(sql).run(...a), get: (...a) => this.db.prepare(sql).get(...a), all: (...a) => this.db.prepare(sql).all(...a) };       // compile au moment d'agir (comme D1 : le schema vient apres)
    return {
      _sql: sql,
      bind: (...a) => ({
        run: async () => { if (this.panne && /INSERT/.test(sql)) throw new Error("D1 indisponible"); const r = st.run(...a); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
        first: async () => st.get(...a) ?? null,
        all: async () => ({ results: st.all(...a) }),
      }),
    };
  }
  async batch(liste) { for (const p of liste) this.db.exec(p._sql); }
}
const DB = new D1();
const lignes = () => DB.db.prepare("SELECT * FROM villa_voyages ORDER BY id").all();

// ------------------------------------------------------------------ de faux Durable Objects (un par ville, une base commune)
const SERVEURS = [installerVie, installerMonde, installerAction, installerAnimaux, installerMetiers, installerBoutiques, installerPassagers, installerGarage, installerFinance, installerCommerce, installerEvenements, installerCasino, installerMer, installerTresor, installerImmobilier, installerPub, installerGroupes, installerSims, installerParis, installerTournois, installerAchats, installerRelations, installerGarages, installerAeroport, installerVilles, installerVoyages];
class Villa {
  constructor(ville) {
    this.ville = ville;
    // pas de MODE_ESSAI : les delais sont les vrais (echelle 1) ; VILLA : les autres villes (la continuite de la vie, voir
    // ville-villes.js) : un « nom de salle » mene a l'objet de la ville, dont on appelle les memes portes internes que index.js
    this.env = { DB, VILLA: { idFromName: (nom) => nom, get: (nom) => ({ fetch: async (req) => {
      const id = Object.keys(villes).find((c) => nomSalle(1, c) === nom);
      const cible = villes[id];
      const d = await req.json();
      const sauts = Math.min(9, Number(req.headers.get("X-Villa-Sauts")) || 0);
      const chemin = new URL(req.url).pathname;
      if (chemin === "/graine-bourse") return cible.donnerGraine();          // (economie-libre : une graine de bourse pour les 4 villes)
      return chemin === "/vie-recevoir" ? cible.recevoirVie(d) : cible.cederVie(d, sauts);
    } }) } };
    this.etats = new Map(); this.vies = new Map(); this.socks = new Map(); this.disque = new Map(); this.parcelles = {}; this.liens = new Map();
    this.ctx = {
      storage: {
        get: async (k) => {
          if (Array.isArray(k)) return new Map(k.filter((c) => this.disque.has(c)).map((c) => [c, structuredClone(this.disque.get(c))]));
          return this.disque.has(k) ? structuredClone(this.disque.get(k)) : undefined;
        },
        put: async (k, v) => { if (typeof k === "string") this.disque.set(k, structuredClone(v)); else for (const [c, x] of Object.entries(k)) this.disque.set(c, structuredClone(x)); },
        list: async ({ prefix }) => new Map([...this.disque].filter(([c]) => c.startsWith(prefix)).map(([c, x]) => [c, structuredClone(x)])),
      },
      getWebSockets: (tag) => this.socks.get(Number(tag)) || [],
    };
  }
  sockets() { return [...this.socks.values()].flat(); }
  etatDe(ws) { return this.etats.get(ws.id); }
  envoyer(ws, m) { ws.send(typeof m === "string" ? m : JSON.stringify(m)); }
  envoyerA(id, m) { for (const ws of this.ctx.getWebSockets(String(id))) this.envoyer(ws, m); }
  diffuser(m) { for (const ws of this.sockets()) this.envoyer(ws, m); }
  diffuserPres() {}
  tFete() { return Date.now(); }
  async schema() { if (this.schemaPret) return; await this.env.DB.batch(SCHEMA_VILLA.map((q) => this.env.DB.prepare(q))); this.schemaPret = true; }
}
for (const i of SERVEURS) i(Villa);
Villa.prototype.diffuserGalerie = function () {};
const villes = { afrique: new Villa("afrique"), asie: new Villa("asie"), neige: new Villa("neige"), ameriques: new Villa("ameriques") };

// ------------------------------------------------------------------ des joueurs (un meme membre a un compte par ville)
const DEJA = new Set();
async function entrer(ville, id, nom, { role = "membre", argent = 400000000, vehicules } = {}) {
  const S = villes[ville];
  const ws = { id, recus: [], send(t) { this.recus.push(JSON.parse(t)); } };
  const moi = { id, nom, role, x: 0, z: 0, a: 0, r: 0, y: 0 };
  S.etats.set(id, moi);
  S.socks.set(id, [ws]);
  const v = await S.chargerVie(id);          // (un joueur deja venu : sa vie le suit de ville en ville, on n'y touche pas)
  v.majeur = true; v.nom = nom;
  if (!DEJA.has(id)) { v.xp = 50000; if (argent !== null) v.argent = argent; }
  else if (argent !== null && argent !== 400000000) v.argent = argent;
  DEJA.add(id);
  if (vehicules) v.vehicules = vehicules;
  return { S, id, nom, ws, moi, v };
}
const agir = (j, m, t = T0) => j.S.actionVie(j.ws, j.moi, m, t);
const erreur = (j) => j.ws.recus.filter((x) => x.t === "erreur").map((x) => x.message).at(-1) || "";
const dernier = (j, type) => j.ws.recus.filter((x) => x.t === "voy" && x.type === type).at(-1);
const aller = (j, p) => { const w = V.versMonde(p.x, p.z); j.moi.x = w.x; j.moi.z = w.z; };
const conduire = (j, type) => { j.moi.volant = type; j.moi.vol = null; };
const vider = (j) => { j.ws.recus.length = 0; };
const voyage = (j) => j.ws.recus.filter((x) => x.t === "voyage").at(-1);
const flotte = ["woro", "quatre", "gt", "eclair", "djakarta", "velo"];

try {
  // ============================================================ 1. le catalogue
  const paires = [];                                           // les paires de villes de PAYS differents (avion, bateau, route)
  const memes = [];                                            // les paires de villes d'un MEME pays (train, route nationale)
  for (const a of VV.ORDRE) for (const b of VV.ORDRE) if (a < b) (VV.memePays(a, b) ? memes : paires).push([a, b]);
  verifier("01-24-paires-entre-pays-et-4-dans-un-meme-pays", paires.length === 24 && memes.length === 4);
  verifier("01b-train-et-route-nationale-dans-un-meme-pays-seulement", memes.every(([a, b]) => Y.trajetExiste("train", a, b) && Y.trajetExiste("train", b, a) && Y.trajetExiste("voiture", a, b) && !Y.trajetExiste("avion", a, b) && !Y.trajetExiste("bateau", a, b)) && paires.every(([a, b]) => !Y.trajetExiste("train", a, b)));
  verifier("01c-train-moins-cher-que-la-route-nationale-et-court", memes.every(([a, b]) => Y.prixTrajet("train", a, b) < Y.prixTrajet("voiture", a, b) && Y.secondesTrajet("train", a, b) <= 60));
  verifier("02-avion-et-bateau-relient-toutes-les-villes", paires.every(([a, b]) => Y.trajetExiste("avion", a, b) && Y.trajetExiste("bateau", a, b) && Y.trajetExiste("avion", b, a) && Y.trajetExiste("bateau", b, a)));
  verifier("03-prix-aller-retour-identiques", [...paires, ...memes].every(([a, b]) => ["avion", "bateau", "voiture", "train"].every((m) => Y.prixTrajet(m, a, b) === Y.prixTrajet(m, b, a))));
  const routes = paires.filter(([a, b]) => Y.trajetExiste("voiture", a, b));
  verifier("04-routes-entre-pays-seulement-via-le-Kazehon (12 paires)", routes.length === 12 && routes.every(([a, b]) => VV.paysDe(a) === "kazehon" || VV.paysDe(b) === "kazehon"), routes);
  verifier("05-chaque-ville-a-une-route-qui-sort", VV.ORDRE.every((v) => Y.trajetsDepuis("voiture", v).length >= 1));
  verifier("06-route-moins-chere-que-bateau-moins-cher-que-avion", routes.every(([a, b]) => Y.prixTrajet("voiture", a, b) < Y.prixTrajet("bateau", a, b)) && paires.every(([a, b]) => Y.prixTrajet("bateau", a, b) < Y.prixTrajet("avion", a, b)));
  verifier("07-bateau-plus-long-que-avion", paires.every(([a, b]) => Y.secondesTrajet("bateau", a, b) > Y.secondesTrajet("avion", a, b) * 5));
  verifier("07b-duree-avion-puis-route-puis-bateau", routes.every(([x, y]) => Y.secondesTrajet("avion", x, y) < Y.secondesTrajet("voiture", x, y) && Y.secondesTrajet("voiture", x, y) < Y.secondesTrajet("bateau", x, y)));
  verifier("08-prix-avion-inchanges-lib-villes", paires.every(([a, b]) => Y.prixTrajet("avion", a, b) === VV.prixVol(a, b)));
  verifier("09-peage-en-heures-de-reference-economie", routes.every(([a, b]) => { const p = Y.prixPeage(a, b); return p >= EC.REF_HEURE && p <= 2 * EC.REF_HEURE; }), routes.map(([a, b]) => Y.prixPeage(a, b)));
  verifier("10-avion-moins-de-12-h-de-travail-et-pas-gratuit", paires.every(([a, b]) => VV.prixVol(a, b) >= 5 * EC.REF_HEURE && VV.prixVol(a, b) <= 12 * EC.REF_HEURE));
  verifier("11-un-trajet-vers-soi-ou-une-ville-inconnue-est-gratuit-donc-refuse", Y.prixTrajet("avion", "asie", "asie") === 0 && Y.prixTrajet("bateau", "asie", "mars") === 0 && Y.prixTrajet("train", "asie", "neige") === 0);

  // ============================================================ 2. les lieux : sur la carte, au GPS, a moins d'une minute
  const gare = V.ARRIVEE;
  for (const L of Y.LIEUX_VOYAGES) {
    const dansLesLieux = V.lieu(L.id) === L;
    const d = Math.hypot(L.entree.x - gare.x, L.entree.z - gare.z);
    verifier(`12-${L.id}-dans-V.LIEUX-donc-carte-et-gps`, dansLesLieux && L.entree.x >= L.x0 && L.entree.x <= L.x1 && L.entree.z >= L.z0 && L.entree.z <= L.z1, L);
    verifier(`13-${L.id}-a-moins-d-une-minute-du-centre (${Math.round(d)} m)`, d <= 250, d);          // 250 m : 45 s a pied (5,5 m/s), 15 s en voiture
  }
  const autres = V.LIEUX.filter((l) => !Y.LIEUX_VOYAGES.includes(l));
  const chevauche = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
  verifier("14-aucun-lieu-ne-recouvre-un-autre", Y.LIEUX_VOYAGES.every((L) => !autres.some((l) => chevauche(L, l))), Y.LIEUX_VOYAGES.map((L) => [L.id, autres.filter((l) => chevauche(L, l)).map((l) => l.id)]));
  verifier("15-ni-sur-un-quartier-de-maisons", V.QUARTIERS.every((q) => q.ilots.every(([x0, x1, z0, z1]) => !Y.LIEUX_VOYAGES.some((L) => chevauche(L, { x0, x1, z0, z1 })))));
  verifier("16-aerogare-et-gare-maritime-hors-des-chaussees", [Y.AEROGARE, Y.GARE_MARITIME].every((L) => !V.VOIES.some((w) => chevauche(L, w))));
  verifier("17-peage-sur-le-boulevard-du-bout-est", Y.PEAGE.z0 >= 181 && Y.PEAGE.z1 <= 199 && Y.PEAGE.x1 <= V.LOCAL.x1 && V.surVoie(Y.PEAGE.point.x, Y.PEAGE.point.z));
  verifier("18-arrivees-marchables", Object.values(Y.ARRIVEES).every((p) => V.dansZone(...Object.values(V.versMonde(p.x, p.z)))));
  verifier("19-id-des-lieux-uniques", new Set(V.LIEUX.map((l) => l.id)).size === V.LIEUX.length);

  await villes.afrique.schema();
  // ============================================================ 3. l'avion a l'aerogare
  T0 += 3600000;
  const a = await entrer("afrique", 1, "Awa");
  a.v.vehicules = flotte;
  vider(a); a.moi.x = 0; a.moi.z = 0;
  await agir(a, { action: "voy-partir", mode: "avion", vers: "asie" });
  verifier("20-avion-loin-du-comptoir-refuse", /aérogare/.test(erreur(a)) && !lignes().length && a.v.argent === 400000000, erreur(a));
  aller(a, Y.AEROGARE.comptoir);
  vider(a);
  await agir(a, { action: "voy-partir", mode: "avion", vers: "afrique" });
  verifier("21-avion-vers-sa-propre-ville-refuse", /n’existe pas/.test(erreur(a)) && !lignes().length);
  await agir(a, { action: "voy-partir", mode: "avion", vers: "mars" });
  verifier("22-destination-inconnue-refusee", /n’existe pas/.test(erreur(a)) && !lignes().length);
  await agir(a, { action: "voy-partir", mode: "train", vers: "asie" });
  verifier("23-moyen-inconnu-refuse", /n’existe pas/.test(erreur(a)) && !lignes().length);
  const pauvre = await entrer("afrique", 2, "Pauvre", { argent: 1000 }); aller(pauvre, Y.AEROGARE.comptoir);
  await agir(pauvre, { action: "voy-partir", mode: "avion", vers: "asie" });
  verifier("24-sans-argent-pas-de-billet-pas-de-voyage", !lignes().some((l) => l.membre_id === 2) && pauvre.v.argent === 1000 && !voyage(pauvre) && !dernier(pauvre, "traversee"), erreur(pauvre));
  const avant = a.v.argent;
  await agir(a, { action: "voy-partir", mode: "avion", vers: "asie" });
  const prixAvion = VV.prixVol("afrique", "asie");
  verifier("25-avion-paye-le-prix-serveur", avant - a.v.argent === prixAvion, avant - a.v.argent);
  verifier("26-billet-ecrit-en-base-a-l-etat-route", lignes().length === 1 && lignes()[0].etat === "route" && lignes()[0].prix === prixAvion && lignes()[0].vers === "asie" && lignes()[0].mode === "avion", lignes());
  verifier("27-ecran-d-embarquement-12-s", dernier(a, "traversee")?.ticket?.duree === 12000 && dernier(a, "traversee").ticket.nom === "Mizukaze", dernier(a, "traversee"));
  verifier("28-pas-de-teleportation-avant-la-fin", !voyage(a));
  await agir(a, { action: "voy-arriver" }, T0 + 3000);
  verifier("29-arriver-trop-tot-ne-teleporte-pas", !voyage(a) && dernier(a, "traversee")?.reprise === true);
  const avant2 = a.v.argent;
  await agir(a, { action: "voy-partir", mode: "bateau", vers: "neige" }, T0 + 4000);
  verifier("30-un-seul-billet-a-la-fois", /déjà un voyage/.test(erreur(a)) && a.v.argent === avant2 && lignes().length === 1, erreur(a));
  vider(a);
  await agir(a, { action: "voy-arriver" }, T0 + 13000);
  verifier("31-a-l-heure-le-serveur-envoie-vers-la-ville", voyage(a)?.ville === "asie" && voyage(a).mode === "avion", a.ws.recus);

  // arrivee a Mizukaze (autre serveur, meme membre) : le billet est ferme, l'argent n'est pas rendu, pas de voiture
  const a2 = await entrer("asie", 1, "Awa");
  await a2.S.entreeVoyage(a2.ws, a2.moi);
  verifier("32-arrivee-a-l-aerogare-de-la-ville-d-arrivee", dernier(a2, "arrivee")?.lieu?.x === Y.AEROGARE.entree.x && dernier(a2, "arrivee").mode === "avion", a2.ws.recus);
  verifier("33-billet-livre-une-seule-fois", lignes()[0].etat === "livre");
  vider(a2);
  await a2.S.entreeVoyage(a2.ws, a2.moi);
  verifier("34-reconnexion-apres-arrivee-ne-rejoue-rien", !a2.ws.recus.length);

  // ============================================================ 4. le delai entre deux voyages
  aller(a2, Y.AEROGARE.comptoir);
  a2.v.argent = 400000000;
  vider(a2);
  await agir(a2, { action: "voy-partir", mode: "avion", vers: "afrique" }, T0 + 20000);
  verifier("35-delai-entre-deux-voyages", /prochain départ/.test(erreur(a2)) && lignes().length === 1 && a2.v.argent === 400000000, [erreur(a2), lignes().length, a2.v.argent, a2.ws.recus.map((x) => x.t + (x.type || ""))]);
  await agir(a2, { action: "voy-partir", mode: "avion", vers: "afrique" }, T0 + Y.DELAI_VOYAGE_MS + 5000);
  verifier("36-apres-le-delai-le-retour-est-possible", lignes().length === 2 && lignes()[1].de === "asie" && lignes()[1].vers === "afrique", erreur(a2));
  verifier("37-delai-aussi-pour-un-autre-moyen", (await (async () => { vider(a2); await agir(a2, { action: "voy-partir", mode: "bateau", vers: "neige" }, T0 + Y.DELAI_VOYAGE_MS + 6000); return /déjà un voyage/.test(erreur(a2)); })()));
  // on termine ce retour
  await agir(a2, { action: "voy-arriver" }, T0 + Y.DELAI_VOYAGE_MS + 5000 + 13000);
  const a3 = await entrer("afrique", 1, "Awa");
  await a3.S.entreeVoyage(a3.ws, a3.moi);
  verifier("38-retour-livre", lignes()[1].etat === "livre");

  // ============================================================ 5. le bateau
  T0 += 3 * 3600000;
  const b = await entrer("neige", 3, "Boreal"); b.v.vehicules = flotte; aller(b, Y.GARE_MARITIME.comptoir);
  vider(b);
  b.moi.x = 0; b.moi.z = 0;
  await agir(b, { action: "voy-partir", mode: "bateau", vers: "asie" }, T0);
  verifier("39-bateau-loin-de-la-gare-maritime-refuse", /gare maritime/.test(erreur(b)));
  aller(b, Y.GARE_MARITIME.comptoir);
  const argB = b.v.argent;
  await agir(b, { action: "voy-partir", mode: "bateau", vers: "ameriques" }, T0);
  const tB = dernier(b, "traversee")?.ticket;
  verifier("40-bateau-moins-cher-que-l-avion", argB - b.v.argent === Y.prixBateau("neige", "ameriques") && Y.prixBateau("neige", "ameriques") < VV.prixVol("neige", "ameriques"), argB - b.v.argent);
  verifier("41-traversee-plus-longue-que-l-avion", tB && tB.duree > 60000 && tB.mode === "bateau", tB);
  vider(b);
  await agir(b, { action: "voy-arriver" }, T0 + tB.duree - 30000);
  verifier("42-bateau-pas-d-arrivee-avant-la-fin", !voyage(b));
  await agir(b, { action: "voy-arriver" }, T0 + tB.duree + 100);
  verifier("43-bateau-arrive-a-l-heure", voyage(b)?.ville === "ameriques" && voyage(b).mode === "bateau");

  // la connexion coupe pendant la traversee : le billet attend, rien n'est perdu ni rejoue
  T0 += 3 * 3600000;
  const c = await entrer("afrique", 4, "Coupure"); c.v.vehicules = flotte; aller(c, Y.GARE_MARITIME.comptoir);
  await agir(c, { action: "voy-partir", mode: "bateau", vers: "asie" }, T0);
  const argC = c.v.argent;
  const c2 = await entrer("afrique", 4, "Coupure", { argent: null });        // il se reconnecte 20 s plus tard : meme compte
  c2.v.argent = argC;
  const vrai = Date.now; Date.now = () => T0 + 20000;
  await c2.S.entreeVoyage(c2.ws, c2.moi);
  verifier("44-reconnexion-pendant-la-traversee-reprend-l-ecran", dernier(c2, "traversee")?.reprise === true && dernier(c2, "traversee").ticket.reste > 0 && argC === c2.v.argent);
  Date.now = () => T0 + 200000;
  vider(c2);
  await c2.S.entreeVoyage(c2.ws, c2.moi);
  verifier("45-reconnexion-apres-la-traversee-l-envoie-a-destination", voyage(c2)?.ville === "asie");
  // il se connecte directement a Mizukaze (menu des villes) : le billet y arrive
  const c3 = await entrer("asie", 4, "Coupure");
  await c3.S.entreeVoyage(c3.ws, c3.moi);
  Date.now = vrai;
  verifier("46-billet-livre-dans-la-ville-d-arrivee", dernier(c3, "arrivee")?.lieu?.x === Y.GARE_MARITIME.entree.x && lignes().filter((l) => l.membre_id === 4)[0].etat === "livre");
  verifier("47-argent-debite-une-seule-fois", lignes().filter((l) => l.membre_id === 4).length === 1);

  // ============================================================ 6. la voiture : le peage, SA voiture, la route
  T0 += 3 * 3600000;
  const d = await entrer("afrique", 5, "Driver", { vehicules: flotte });
  aller(d, Y.PEAGE.point);
  d.moi.volant = null;
  await agir(d, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  verifier("48-route-a-pied-refusee", /voiture/.test(erreur(d)) && !lignes().some((l) => l.membre_id === 5), erreur(d));
  conduire(d, "djakarta");
  await agir(d, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  verifier("49-moto-refusee", /voiture/.test(erreur(d)) && !lignes().some((l) => l.membre_id === 5));
  conduire(d, "quatre"); d.moi.x = 0; d.moi.z = 0;
  await agir(d, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  verifier("50-loin-du-peage-refuse", /péage/.test(erreur(d)) && !lignes().some((l) => l.membre_id === 5));
  aller(d, Y.PEAGE.point);
  await agir(d, { action: "voy-partir", mode: "voiture", vers: "neige" }, T0);
  verifier("51-pas-de-route-afrique-neige", /Pas de route/.test(erreur(d)) && !lignes().some((l) => l.membre_id === 5), erreur(d));
  await agir(d, { action: "voy-partir", mode: "voiture", vers: "ameriques" }, T0);
  verifier("52-pas-de-route-afrique-ameriques", /Pas de route/.test(erreur(d)) && !lignes().some((l) => l.membre_id === 5));
  d.moi.vol = { type: "quatre", proprio: 99 };
  await agir(d, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  verifier("53-voiture-volee-ne-voyage-pas", /pas à vous/.test(erreur(d)) && !lignes().some((l) => l.membre_id === 5));
  d.moi.vol = null; d.v.vehicules = d.v.vehicules.filter((k) => k !== "quatre");
  await agir(d, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  verifier("54-voiture-qu-on-ne-possede-pas-refusee", /pas à vous/.test(erreur(d)));
  d.v.vehicules.push("quatre");
  d.v.rangees = { g1: ["gt"] };
  const argD = d.v.argent;
  villes.afrique.garees().set("p5", { id: "p5", proprio: 5, type: "quatre", x: 0, z: 0 });
  await agir(d, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  const peage = Y.prixPeage("afrique", "asie");
  verifier("55-peage-paye", argD - d.v.argent === peage && peage === 45000, argD - d.v.argent);
  verifier("56-voiture-retiree-du-garage-de-depart", !d.v.vehicules.includes("quatre") && d.v.vehicules.includes("gt") && d.moi.volant === null && ![...villes.afrique.garees().values()].some((g) => g.type === "quatre"), d.v.vehicules);
  verifier("57-billet-porte-la-voiture", lignes().some((l) => l.membre_id === 5 && l.vehicule === "quatre" && l.mode === "voiture" && l.etat === "route"), lignes());
  verifier("58-temps-de-trajet-60-s", dernier(d, "traversee")?.ticket?.duree === 60000 && dernier(d, "traversee").ticket.vehNom, dernier(d, "traversee"));
  // la voiture n'existe plus au depart : impossible de la rappeler ou de la garer
  d.moi.volant = null; vider(d);
  await agir(d, { action: "appeler-voiture", type: "quatre" }, T0 + 1000);
  verifier("59-pas-de-copie-au-depart", /garage/.test(erreur(d)) && d.moi.volant !== "quatre");
  // arrivee : le 4x4 est dans le garage de Mizukaze
  vider(d);
  await agir(d, { action: "voy-arriver" }, T0 + 61000);
  verifier("60-route-arrivee-envoie-vers-mizukaze", voyage(d)?.ville === "asie" && voyage(d).mode === "voiture");
  const d2 = await entrer("asie", 5, "Driver", { vehicules: [Vie.VEHICULE_OFFERT] });
  await d2.S.entreeVoyage(d2.ws, d2.moi);
  const arrD = dernier(d2, "arrivee");
  verifier("61-arrive-avec-SA-voiture-au-peage-d-arrivee", d2.v.vehicules.includes("quatre") && arrD?.veh === "quatre" && arrD.lieu.x === Y.PEAGE.arrivee.x, arrD);
  verifier("62-voiture-compatible-garages", G.rangeable({ sorte: "voiture" }) && Y.voyageable(Vie.VEHICULES.quatre) && d2.S.vehiculesDe(5).includes("quatre") && !d2.S.estRange(5, "quatre"));
  vider(d2); d2.moi.volant = null; aller(d2, Y.PEAGE.arrivee);
  await agir(d2, { action: "appeler-voiture", type: "quatre" }, T0 + 62000);
  verifier("63-on-peut-la-prendre-au-volant-a-l-arrivee", d2.moi.volant === "quatre" && d2.ws.recus.some((x) => x.t === "prise" && x.type === "quatre"), [d2.moi.volant, erreur(d2), d2.ws.recus.map((x) => x.t)]);
  verifier("64-la-voiture-n-existe-qu-en-un-exemplaire", !d.v.vehicules.includes("quatre") && d2.v.vehicules.filter((k) => k === "quatre").length === 1);
  vider(d2);
  await d2.S.entreeVoyage(d2.ws, d2.moi);
  verifier("65-reconnexion-ne-duplique-pas", !d2.ws.recus.length && d2.v.vehicules.filter((k) => k === "quatre").length === 1);

  // et on peut la ramener : le garage d'arrivee -> le peage de depart
  aller(d2, Y.PEAGE.point); conduire(d2, "quatre"); d2.v.argent = 400000000;
  await agir(d2, { action: "voy-partir", mode: "voiture", vers: "afrique" }, T0 + Y.DELAI_VOYAGE_MS + 70000);
  verifier("66-retour-par-la-route", lignes().filter((l) => l.membre_id === 5).length === 2 && !d2.v.vehicules.includes("quatre"), erreur(d2));

  // ============================================================ 7. la voiture offerte, l'admin, la panne de base
  T0 += 3 * 3600000;
  const e = await entrer("neige", 6, "Woro"); e.v.vehicules = [Vie.VEHICULE_OFFERT]; aller(e, Y.PEAGE.point); conduire(e, "woro");
  await agir(e, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  verifier("67-la-voiture-offerte-voyage-sans-etre-perdue", lignes().some((l) => l.membre_id === 6 && l.vehicule === "woro") && e.v.vehicules.includes("woro"), erreur(e));
  T0 += 3 * 3600000;
  const f = await entrer("neige", 7, "Admin", { role: "admin" }); aller(f, Y.PEAGE.point); conduire(f, "eclair");
  await agir(f, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  verifier("68-admin-garde-tous-ses-vehicules", f.S.vehiculesDe(7).includes("eclair") && lignes().some((l) => l.membre_id === 7));
  // la base tombe en panne au moment d'ecrire le billet : l'argent revient, la voiture reste
  T0 += 3 * 3600000;
  const g = await entrer("neige", 8, "Panne", { vehicules: flotte }); aller(g, Y.PEAGE.point); conduire(g, "gt");
  const argG = g.v.argent;
  DB.panne = true;
  vider(g);
  await agir(g, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  DB.panne = false;
  verifier("69-panne-de-base-argent-rendu-voiture-gardee", g.v.argent === argG && g.v.vehicules.includes("gt") && !lignes().some((l) => l.membre_id === 8) && !dernier(g, "traversee") && /vous n’avez pas été débité/.test(erreur(g)), erreur(g));
  // plantage entre la sauvegarde de la voiture a l'arrivee et la fermeture du billet : la reprise ne duplique pas
  T0 += 3 * 3600000;
  await agir(g, { action: "voy-partir", mode: "voiture", vers: "asie" }, T0);
  const billetG = lignes().find((l) => l.membre_id === 8);
  const g2 = await entrer("asie", 8, "Panne", { vehicules: [Vie.VEHICULE_OFFERT, "gt"] });
  g2.v.voyLivres = [billetG.id];                                       // la voiture avait deja ete ajoutee, le billet n'a pas ete ferme
  const vrai2 = Date.now; Date.now = () => T0 + 100000;
  await g2.S.entreeVoyage(g2.ws, g2.moi);
  Date.now = vrai2;
  verifier("70-reprise-apres-plantage-sans-doublon", g2.v.vehicules.filter((k) => k === "gt").length === 1 && lignes().find((l) => l.membre_id === 8).etat === "livre");
  verifier("71-marqueur-survit-a-la-sauvegarde", viePropre(JSON.parse(JSON.stringify(g2.v))).voyLivres?.length >= 1);
  // les voyageurs sans billet n'ont rien a l'entree
  const h = await entrer("asie", 9, "Neuf");
  await h.S.entreeVoyage(h.ws, h.moi);
  verifier("72-sans-billet-rien-ne-se-passe", !h.ws.recus.length);
  // les deux requetes simultanees d'un double clic ne font qu'un billet
  T0 += 3 * 3600000;
  const Ti = T0;
  const i = await entrer("afrique", 10, "Double"); aller(i, Y.AEROGARE.comptoir);
  const avI = i.v.argent;
  await Promise.all([agir(i, { action: "voy-partir", mode: "avion", vers: "asie" }, T0), agir(i, { action: "voy-partir", mode: "avion", vers: "asie" }, T0)]);
  verifier("73-double-clic-un-seul-billet-un-seul-paiement", lignes().filter((l) => l.membre_id === 10).length === 1 && avI - i.v.argent === prixAvion, [lignes().filter((l) => l.membre_id === 10).length, avI - i.v.argent]);
  // prison / recherche : pas de voyage
  T0 += 3 * 3600000;
  const j = await entrer("afrique", 11, "Taulard"); aller(j, Y.AEROGARE.comptoir);
  j.S.enPrison = () => true;
  await agir(j, { action: "voy-partir", mode: "avion", vers: "asie" }, T0);
  verifier("74-prisonnier-ne-voyage-pas", /prison/.test(erreur(j)) && !lignes().some((l) => l.membre_id === 11));
  j.S.enPrison = () => false;
  // l'ancien message aero-ville passe par le meme chemin (meme controle)
  const k = await entrer("afrique", 12, "Ancien"); k.moi.x = 0; k.moi.z = 0;
  await agir(k, { action: "aero-ville", ville: "asie" }, T0);
  verifier("75-aero-ville-meme-validation-serveur", /aérogare|comptoir/.test(erreur(k)) && !lignes().some((l) => l.membre_id === 12), erreur(k));
  aller(k, A.TERMINAL.comptoir);
  await agir(k, { action: "aero-ville", ville: "asie" }, T0);
  verifier("76-comptoir-de-l-aeroport-international-toujours-valable", lignes().some((l) => l.membre_id === 12 && l.mode === "avion"), erreur(k));
  // l'etat pour les ecrans
  vider(i);
  await agir(i, { action: "voy-etat", mode: "bateau" }, Ti + 1000);
  const et = dernier(i, "etat");
  verifier("77-etat-bateau-6-destinations-des-autres-pays-avec-prix-et-duree", et?.trajets?.length === 6 && et.trajets.every((x) => x.prix > 0 && x.secondes > 60) && et.ticket && et.attente > 0, [et?.trajets?.length, et?.ticket, et?.attente]);
  vider(i);
  await agir(i, { action: "voy-etat", mode: "voiture" }, Ti + 1000);
  verifier("78-etat-route-afrique-asie-et-les-villes-du-pays", dernier(i, "etat")?.trajets?.map((x) => x.vers).join() === "asie,sanbara,ryuzan");
} catch (err) {
  console.error(err);
  echecs.push("exception " + err.message);
}
// ------------------------------------------------------------ la carte continue du pays (docs/FUSION_MONDES.md)
// la capitale est entouree de la carte : la route nationale part aussi de la PORTE de l'autre ville, dans la campagne, et de nulle part ailleurs
{
  T0 += 3600000;
  const r = await entrer("afrique", 9, "Routard");
  const campagne = { x: 1200, z: -500 };                                     // un champ de la carte, loin de la porte
  aller(r, campagne); vider(r);
  verifier("80-la-campagne-est-dans-la-zone-du-jeu", V.dansZone(r.moi.x, r.moi.z) && !V.dansVilleSeule(r.moi.x, r.moi.z));
  await agir(r, { action: "voy-partir", mode: "route", vers: "sanbara" });
  verifier("81-route-nationale-refusee-en-pleine-campagne", /bout de la ville/.test(erreur(r)) && !lignes().some((l) => l.membre_id === 9), erreur(r));
  const P = porteLocale("akwabie");
  aller(r, { x: P.x + 10, z: P.z }); vider(r);
  await agir(r, { action: "voy-partir", mode: "route", vers: "sanbara" });
  verifier("82-route-nationale-acceptee-a-la-porte-de-l-autre-ville", lignes().some((l) => l.membre_id === 9 && l.mode === "route" && l.vers === "sanbara"), erreur(r));
  verifier("83-pas-de-porte-pour-l-autre-ville-du-pays", !Y.surSortieNationale("sanbara", P.x, P.z));
}

console.log(`\n${ok}/${total} verifications`);
if (echecs.length || ok !== total) { console.log("ECHECS :", echecs.join(", ")); process.exit(1); }
