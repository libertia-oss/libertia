// Banc de la CONCESSION : chaque vehicule du catalogue doit etre affichable (modele client, code reseau, fichier 3D) et achetable
// (niveau, argent, lieu), puis revendable a 60 %, rangeable au garage, volable, et reconnu par les poursuites. Lance SEUL :
//   node outils/essai_concession.mjs
// Aucun site ni serveur local : les VRAIES fonctions du serveur tournent sur un faux « Durable Object » en memoire.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as G from "../lib/jeux/garages.js";
import * as E from "../lib/jeux/evenements.js";
import * as F from "../lib/jeux/finance.js";
import { installerVie, viePropre } from "../villa-serveur/vie.js";
import { installerVilles } from "../villa-serveur/ville-villes.js";
import { installerAction } from "../villa-serveur/ville-action.js";
import { installerMonde } from "../villa-serveur/ville-monde.js";
import { installerGarage } from "../villa-serveur/ville-garage.js";
import { installerFinance } from "../villa-serveur/ville-finance.js";
import { installerEconomie } from "../villa-serveur/ville-economie.js";
import { installerBourse } from "../villa-serveur/ville-bourse.js";
import { installerRevenus } from "../villa-serveur/ville-revenus.js";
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
import { installerDette } from "../villa-serveur/ville-dette.js";
import { installerPoursuite } from "../villa-serveur/ville-poursuite.js";
import { existsSync } from "node:fs";
import { MODELES, creerVehicule } from "../villa-client/conduite.js";

let ok = 0;
let total = 0;
const echecs = [];
const verifier = (nom, condition, detail = "") => {
  total++;
  if (condition) ok++;
  else echecs.push(nom);
  console.log(`${condition ? "✅" : "❌"} ${nom}${condition ? "" : `  → ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 300)}`}`);
};
const H = 3600000;
const JOUR = 24 * H;
let T0 = Date.UTC(2026, 5, 1, 8, 0, 0);          // l'horloge truquee

// ------------------------------------------------------------------ un faux Durable Object
class Villa {
  constructor() {
    this.env = { MODE_ESSAI: 1 };
    this.etats = new Map();
    this.vies = new Map();
    this.socks = new Map();
    this.disque = new Map();
    this.parcelles = {};
    this.liens = new Map();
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
}
for (const i of [installerVie, installerVilles, installerMonde, installerAction, installerAnimaux, installerMetiers, installerBoutiques, installerPassagers, installerGarage, installerFinance, installerEconomie, installerBourse, installerRevenus, installerCommerce, installerEvenements, installerCasino, installerMer, installerTresor, installerImmobilier, installerPub, installerGroupes, installerSims, installerParis, installerTournois, installerAchats, installerRelations, installerGarages, installerDette]) i(Villa);
// (integration 31/10) la ville du faux serveur : Solera (ville-villes.js n'est pas installe ici)
if (!Villa.prototype.villeId) Villa.prototype.villeId = () => "afrique";
Villa.prototype.diffuserGalerie = function () {};
const serveur = new Villa();
const parcellesLibres = V.PARCELLES.filter((p) => !p.speciale);

// ------------------------------------------------------------------ des joueurs
const joueurs = new Map();
async function nouveau(id, nom, { role = "membre", argent = 5e10, xp = 1e7 } = {}) {
  const ws = { id, recus: [], send(t) { this.recus.push(JSON.parse(t)); } };
  const moi = { id, nom, role, x: 0, z: 0, a: 0, r: 0, y: 0 };
  serveur.etats.set(id, moi);
  serveur.socks.set(id, [ws]);
  const v = await serveur.chargerVie(id);
  v.majeur = true; v.argent = argent; v.xp = xp; v.nom = nom;
  v.vehicules = [Vie.VEHICULE_OFFERT];
  const j = { id, nom, ws, moi, v };
  joueurs.set(id, j);
  return j;
}
const agir = (j, m, t = T0) => serveur.actionVie(j.ws, j.moi, m, t);
const erreur = (j) => j.ws.recus.filter((x) => x.t === "erreur").map((x) => x.message).at(-1) || "";
const donnerMaison = (j, pid, achetee) => { serveur.parcelles[pid] = { id: j.id, nom: j.nom, achetee }; serveur.ajouterBien(j.v, pid); };
const aller = (j, e) => { const p = V.versMonde(e.x, e.z); j.moi.x = p.x; j.moi.z = p.z; };
const garage = (j, gid) => serveur.garagesDe(j.id).find((g) => g.gid === gid);
const conduire = (j, type) => { j.moi.volant = type; j.moi.vol = null; };
const ranger = (j, gid, type) => { conduire(j, type); return agir(j, { action: "garage-ranger", gid, type }); };


const chef = (cond) => cond;
const centre = { x: (V.lieu("concession").x0 + V.lieu("concession").x1) / 2, z: (V.lieu("concession").z0 + V.lieu("concession").z1) / 2 };
// les bateaux et aeronefs dessinent leurs textures sur un canvas : un faux « document » suffit pour les construire sans navigateur
const toile = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, k) => (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {}) }) });
globalThis.document ||= { createElement: toile };
try {
  const vente = Object.entries(Vie.VEHICULES).filter(([, d]) => Vie.enVente(d));
  const voitures = vente.filter(([, d]) => d.sorte === "voiture");
  verifier("01-catalogue-assez-fourni", vente.length >= 22 && voitures.length >= 12, vente.length);
  // les nouveautes demandees
  for (const k of ["citadine", "suv", "pickup", "sportive", "supercar", "camionnette", "taxi", "toutterrain", "neige", "scooter"]) verifier(`02-nouveaute-${k}`, Boolean(Vie.VEHICULES[k]) && Vie.enVente(Vie.VEHICULES[k]), k);
  verifier("03-echelle-de-prix", Vie.VEHICULES.woro.prix === 9e6 && Vie.VEHICULES.gt.prix === 120e6 && Vie.VEHICULES.eclair.prix === 250e6 && vente.every(([, d]) => d.prix % 50 === 0));
  verifier("04-scooter-asie-neige-neige", Vie.VEHICULES.scooter.ville === "asie" && Vie.VEHICULES.neige.ville === "neige" && MODELES.neige.neige === true);
  const codes = Object.values(Vie.VEHICULES).map((d) => d.code).filter(Boolean);
  verifier("05-codes-reseau-uniques", new Set(codes).size === codes.length && codes.every((c) => c > 0 && c <= Vie.CODE_MAX), codes);   // (41-74 grand catalogue, 75-83 et 107 gamme de la concession)

  // 1. affichable : modele client, meme code que le catalogue, fichier .glb present, creerVehicule
  for (const [k, d] of vente) {
    const M = MODELES[k];
    verifier(`10-affichable-${k}-modele-et-code`, Boolean(M) && M.code === d.code, { M: M?.code, d: d.code });
    if (M?.fichier) verifier(`11-affichable-${k}-fichier-3d`, existsSync(new URL(`../site/assets/villa/vehicules/${M.fichier}.glb`, import.meta.url)), M.fichier);
    let groupe = null; let err = "";
    try { groupe = creerVehicule(k, "#2D9CF6"); } catch (e) { err = e.message; }
    verifier(`12-affichable-${k}-creerVehicule`, Boolean(groupe) && groupe.children.length > 0, err);
    verifier(`13-reglages-${k}`, !M?.fichier && !M ? false : [M.masse, M.vmax, M.longueur].every((x) => x > 0), k);
    verifier(`14-type-de-code-${k}`, Vie.TYPE_DE_CODE[d.code] === k);
  }

  // 2. achetable : trop bas = refus (et la vitrine le grise), niveau et argent suffisants = achat au prix exact
  const niv = (n) => Vie.xpPourNiveau(n);
  const pauvre = await nouveau(2, "Petit", { argent: 100, xp: 0 });
  const riche = await nouveau(1, "Riche", { argent: 5e12 });   // (le grand catalogue monte jusqu'a 450 milliards la piece)
  const concession = V.lieu("concession");
  const marina = V.lieu("marina");
  for (const j of [pauvre, riche]) aller(j, { x: (concession.x0 + concession.x1) / 2, z: (concession.z0 + concession.z1) / 2 });
  for (const [k, d] of vente) {
    if (d.sorte === "bateau") { aller(riche, marina.entree || { x: (marina.x0 + marina.x1) / 2, z: (marina.z0 + marina.z1) / 2 }); aller(pauvre, marina.entree || { x: (marina.x0 + marina.x1) / 2, z: (marina.z0 + marina.z1) / 2 }); }
    else { aller(riche, { x: (concession.x0 + concession.x1) / 2, z: (concession.z0 + concession.z1) / 2 }); aller(pauvre, { x: (concession.x0 + concession.x1) / 2, z: (concession.z0 + concession.z1) / 2 }); }
    if (k === Vie.VEHICULE_OFFERT) continue;              // offerte a l'arrivee
    pauvre.ws.recus.length = 0;
    await agir(pauvre, { action: "vehicule", vehicule: k });
    verifier(`20-refus-sans-niveau-ni-argent-${k}`, !pauvre.v.vehicules.includes(k), erreur(pauvre));
    riche.ws.recus.length = 0;
    const avant = riche.v.argent;
    // un vehicule typique d'une ville (pays-specifiques) ne s'achete que dans SA ville : on se place dans cette ville le temps de l'achat
    if (d.seulementEn) {
      serveur.villeId = () => (d.seulementEn === "afrique" ? "neige" : "afrique");
      await agir(riche, { action: "vehicule", vehicule: k });
      verifier(`22-vehicule-typique-refuse-hors-de-sa-ville-${k}`, !riche.v.vehicules.includes(k), erreur(riche));
    }
    serveur.villeId = () => d.seulementEn || "afrique";
    await agir(riche, { action: "vehicule", vehicule: k });
    delete serveur.villeId;
    // (l'objectif « premier velo / moto / voiture » rapporte jusqu'a 10 000 F : on les tolere)
    const paye = avant - riche.v.argent;
    verifier(`21-achat-${k}`, riche.v.vehicules.includes(k) && paye <= d.prix && paye >= d.prix - 10500, { paye, prix: d.prix, err: erreur(riche) });
  }
  // un niveau juste en dessous : refuse
  const moyen = await nouveau(3, "Moyen", { argent: 9e9, xp: niv(Vie.VEHICULES.supercar.niveau - 1) });
  aller(moyen, { x: (concession.x0 + concession.x1) / 2, z: (concession.z0 + concession.z1) / 2 });
  await agir(moyen, { action: "vehicule", vehicule: "supercar" });
  verifier("22-supercar-verrouillee-sous-le-niveau", !moyen.v.vehicules.includes("supercar") && /niveau/.test(erreur(moyen)), erreur(moyen));
  await agir(moyen, { action: "vehicule", vehicule: "sportive" });
  verifier("23-sportive-achetable-au-niveau", moyen.v.vehicules.includes("sportive"), erreur(moyen));
  aller(moyen, { x: 0, z: 0 });
  await agir(moyen, { action: "vehicule", vehicule: "citadine" });
  verifier("24-achat-loin-de-la-concession-refuse", !moyen.v.vehicules.includes("citadine"), erreur(moyen));

  // 3. revente a 60 %
  for (const [k, d] of vente) {
    if (k === Vie.VEHICULE_OFFERT) continue;
    riche.moi.volant = null;
    const avant = riche.v.argent;
    await agir(riche, { action: "vendre-vehicule", type: k });
    verifier(`30-revente-60-pour-cent-${k}`, riche.v.argent - avant === Math.floor(d.prix * 0.6) && !riche.v.vehicules.includes(k), { gain: riche.v.argent - avant, attendu: Math.floor(d.prix * 0.6), err: erreur(riche) });
  }

  // 4. garages : toutes les voitures se rangent et se ressortent (maison « prestige » : 6 places, deux maisons)
  const ps = V.PARCELLES.filter((p) => !p.speciale);
  const garagiste = await nouveau(4, "Garagiste");
  for (let h = 0; h < Math.ceil(voitures.length / 6); h++) donnerMaison(garagiste, ps[h].id, "prestige");
  const lot = voitures.map(([k]) => k);
  garagiste.v.vehicules = [Vie.VEHICULE_OFFERT, ...lot];
  verifier("40-voitures-rangeables", voitures.every(([, d]) => G.rangeable(d)) && !G.rangeable(Vie.VEHICULES.scooter) && !G.rangeable(Vie.VEHICULES.djakarta));
  let n = 0;
  for (const k of lot) {
    const pid = ps[Math.floor(n / 6)].id;
    aller(garagiste, garage(garagiste, pid));
    serveur.garees().set("p4", { id: "p4", proprio: 4, type: k, x: 0, z: 0 });
    conduire(garagiste, k);
    await agir(garagiste, { action: "garage-ranger", gid: pid, type: k });
    const rangee = garage(garagiste, pid).rangees.includes(k);
    await agir(garagiste, { action: "garage-sortir", gid: pid, type: k });
    verifier(`41-garage-ranger-sortir-${k}`, rangee && garagiste.moi.volant === k && !garage(garagiste, pid).rangees.includes(k), erreur(garagiste));
    garagiste.moi.volant = null; n++;
  }

  // 5. vol de voiture : garde au garage du voleur ; la victime perd la sienne (aucune copie)
  const victime = await nouveau(5, "Victime"); const voleur = await nouveau(6, "Voleur");
  aller(voleur, centre);
  for (const k of ["supercar", "neige", "citadine"]) {
    victime.v = serveur.vieDe(5); voleur.v = serveur.vieDe(6);            // la vie est rechargee apres chaque vol
    victime.v.vehicules = [Vie.VEHICULE_OFFERT, k]; victime.v.volees = {};
    voleur.v.vehicules = [Vie.VEHICULE_OFFERT];
    voleur.moi.volant = k; voleur.moi.vol = { type: k, proprio: 5, nom: "Victime" };
    await agir(voleur, { action: "voler-garage", mode: "garage" }, T0 + 1000 * (1 + ["supercar", "neige", "citadine"].indexOf(k)));
    verifier(`50-vol-${k}-passe-au-garage-du-voleur`, voleur.v.vehicules.includes(k) && !victime.v.vehicules.includes(k) && Boolean(victime.v.volees[k]), { voleur: voleur.v.vehicules, victime: victime.v.vehicules, volees: victime.v.volees, err: erreur(voleur) });
  }

  // 6. poursuites et degats : le code reseau de chaque vehicule est reconnu cote serveur
  verifier("60-codes-reconnus-par-le-serveur", Object.entries(Vie.TYPE_DE_CODE).every(([c, t]) => Vie.VEHICULES[t].code === Number(c)));
  const choc = await nouveau(7, "Chocs");
  aller(choc, centre);
  choc.v.vehicules = [Vie.VEHICULE_OFFERT, "supercar"];
  choc.moi.a = Vie.VEHICULES.supercar.code;
  await agir(choc, { action: "voiture-choc", force: 0.5, cible: "" }, T0);
  verifier("61-degats-supercar", (choc.v.degats?.supercar || 0) > 0, choc.v.degats);
  choc.v.vehicules.push("scooter"); choc.moi.a = Vie.VEHICULES.scooter.code;
  await agir(choc, { action: "voiture-choc", force: 0.5, cible: "" }, T0 + 5000);
  verifier("62-degats-scooter", (choc.v.degats?.scooter || 0) > 0, choc.v.degats);
  verifier("63-permis-code-vehicule", serveur.codePermis(choc.moi, Vie.VEHICULES.supercar.code) === Vie.VEHICULES.supercar.code, serveur.codePermis(choc.moi, Vie.VEHICULES.supercar.code));
  const sans = await nouveau(8, "SansPermis"); sans.moi.volant = null;
  verifier("64-pas-de-faux-vehicule", serveur.codePermis(sans.moi, Vie.VEHICULES.supercar.code) === 0);
  void chef;
} catch (e) {
  console.error(e);
  echecs.push("exception " + e.message);
}
console.log(`\n${ok}/${total} verifications`);
if (echecs.length || ok !== total) { console.log("ECHECS :", echecs.join(", ")); process.exit(1); }
