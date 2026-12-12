// La vie en ville, cote serveur (le Durable Object de la villa) : l'argent, les besoins, les missions, les
// objectifs, les amis et le blocage, les clans de promotion, les maisons bloc par bloc, les epreuves
// (natation, velo), le concours de maths, la bibliotheque, le petit boulot de caissier, le telephone (appels).
// Tout ce qui compte est decide ICI : le navigateur demande, le serveur verifie (ou l'on est, ce qu'on a,
// si c'est vraisemblable) et tient les comptes. Ces methodes s'ajoutent a la classe Villa (voir index.js).
import * as V from "../lib/jeux/ville.js";
import * as Resto from "../lib/jeux/restos.js";
import * as Vie from "../lib/jeux/vie.js";
import * as E from "../lib/jeux/evenements.js";
import { question, vueQuestion } from "../lib/jeux/quiz.js";
import { blocsVillaPresident } from "../lib/jeux/villa_president.js";
import { maisonPrete } from "../lib/jeux/maisons_pretes.js";
import * as I from "../lib/jeux/immobilier.js";
import { prixParcelle } from "../lib/jeux/immobilier.js";
import * as Eco from "../lib/jeux/economie.js";
import * as VV from "../lib/jeux/villes.js";
import { PRIME_CARNET, lieuxPropresDe, servicesPropresDe } from "../lib/jeux/villes.js";
import { relationsPropres } from "../lib/jeux/relations.js";
import { idTelephone, telephone as modeleTelephone, stockageValide } from "../lib/jeux/telephones.js";
import { entree, cleDePrototype } from "../lib/jeux/surs.js";
import * as Regions from "../lib/jeux/cartes/regions.js";
import { pontonDe, distPonton } from "../lib/jeux/cartes/pontons.js";
import * as Eq from "../lib/jeux/cartes/equivalents.js";
import * as T from "../lib/jeux/taxi.js";

const nettoyer = (t, max) => String(t || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const borne = (v, a, b) => Math.min(b, Math.max(a, Number(v) || 0));
const SAUVE_MS = 4000;
const RAYON_ICI = 40;                     // « ici » : la discussion de ceux qui sont autour (40 m)
const MAX_BLOCS = 5000;                   // par parcelle
const EPREUVE = { attente: 15000, feux: 5000, duree: 4 * 60000, max: 8 };
// les temps les plus courts vraisemblables (un record du monde ferait mieux, pas un pouce sur un ecran)
const TEMPS_MIN = { natation: 24000, velo: 40000 };
const CONCOURS = { attente: 20000, questions: 10, duree: 15000, pause: 3500 };

// La vie d'un membre telle qu'on la garde (stockage « vie:<id> »), completee si elle vient d'une version ancienne.
// Les migrations (bonus de lancement) sont appliquees ici, une seule fois grace a leur cle dans « recomp » ;
// « migree » (non enregistre) dit a l'appelant qu'il faut la garder.
// Les telephones d'un compte : les anciens (vraies marques) deviennent leur equivalent invente, sans doublon, avec un stockage valide.
function telephonesPropres(liste) {
  const vus = new Set();
  const sortie = [];
  for (const t of Array.isArray(liste) ? liste : []) {
    if (!t || typeof t.id !== "string") continue;
    const T = modeleTelephone(t.id);
    if (!T || vus.has(T.id)) continue;
    vus.add(T.id);
    sortie.push({ id: T.id, couleur: T.couleurs.includes(t.couleur) ? t.couleur : T.couleurs[0], stockage: stockageValide(T, t.stockage), paye: Math.max(0, Math.floor(Number(t.paye) || 0)), achete: Number(t.achete) || 0 });
  }
  return sortie.slice(0, 30);
}

// une table « cle -> quantite » (inventaire, frigo, stock) : sans cle de prototype ni quantite qui n'est pas un nombre (une vie
// abimee par la faille « constructor » du 01/11/2026 est nettoyee a la lecture)
function tablePropre(t) {
  const r = {};
  if (!t || typeof t !== "object") return r;
  for (const [k, n] of Object.entries(t)) if (!cleDePrototype(k) && Number.isFinite(n) && n > 0) r[k] = n;
  return r;
}

export function viePropre(v) {
  const neuve = !(v && typeof v === "object");
  const x = neuve ? {} : v;
  const r = {
    argent: Number.isFinite(x.argent) ? x.argent : Vie.ARGENT_DEPART,
    xp: Number.isFinite(x.xp) ? x.xp : 0,
    besoins: { ...Vie.BESOINS_DEPART, ...(x.besoins || {}) },
    tBesoins: x.tBesoins || Date.now(),
    inventaire: tablePropre(x.inventaire),
    // la voiture offerte a tout le monde (Vie.VEHICULE_OFFERT) est toujours dans le garage
    vehicules: [...new Set([Vie.VEHICULE_OFFERT, ...(Array.isArray(x.vehicules) ? x.vehicules : []).filter((k) => typeof k === "string" && !cleDePrototype(k))])],
    serie: x.serie || { jour: "", n: 0 },
    missions: x.missions || { jour: "", liste: [], bonus: false },
    objectifs: Array.isArray(x.objectifs) ? x.objectifs : [],
    compteurs: x.compteurs || {},              // pour les objectifs et les statistiques
    amis: x.amis || {},                        // id -> { nom, depuis }
    bloques: Array.isArray(x.bloques) ? x.bloques : [],
    meilleur: x.meilleur || null,              // { id, nom }
    majeur: Boolean(x.majeur),
    ivresse: x.ivresse || { v: 0, t: 0 },
    quiz: x.quiz || { jour: "", n: 0 },
    parcelle: x.parcelle || null,                // la maison principale (celle du telephone, du frigo, du lit)
    parcelles: Array.isArray(x.parcelles) ? x.parcelles.filter((k) => typeof k === "string").slice(0, I.MAX_MAISONS) : (x.parcelle && x.parcelle !== "pyo" ? [x.parcelle] : []),   // toutes ses maisons (3 au plus)
    frigo: tablePropre(x.frigo),           // ce qu'on a range dans le frigo de sa maison (article -> quantite)
    stock: tablePropre(x.stock),          // les materiaux achetes (type de bloc -> quantite), comme l'inventaire de Minecraft
    records: x.records || {},
    parle: x.parle || { jour: "", ids: [] },
    caisse: x.caisse || 0,                     // fin du dernier service de caissier
    transferts: x.transferts || { jour: "", n: 0 },
    metier: x.metier === "police" ? "police" : null,
    arrestations: x.arrestations || 0,
    braquages: x.braquages || 0,
    prison: x.prison && x.prison.fin ? x.prison : null,
    emplois: postesPropres(x),                                                                                    // ses postes (aucun maximum : voir lib/jeux/economie-libre.js)
    emploi: null,                                                                                                   // le premier poste (rempli juste apres : le reste du jeu lit encore v.emploi)
    renvoyes: x.renvoyes && typeof x.renvoyes === "object" ? Object.fromEntries(Object.entries(x.renvoyes).filter(([, t]) => Number.isFinite(t))) : {},     // poste -> date jusqu'a laquelle on ne peut pas le reprendre (licencie)
    faillite: x.faillite && x.faillite.n > 0 ? { n: Math.floor(x.faillite.n), derniere: Number(x.faillite.derniere) || 0 } : null,
    competences: x.competences && typeof x.competences === "object" ? x.competences : {},                          // ateliers finis : slug -> date
    ia: x.ia && x.ia.nom ? { nom: String(x.ia.nom).slice(0, 16), xp: x.ia.xp || 0, mission: x.ia.mission || null, creee: x.ia.creee || 0 } : null,
    dernierService: x.dernierService || 0,
    voles: Array.isArray(x.voles) ? x.voles.slice(0, 20) : [],              // les voitures volees a d'autres joueurs et gardees dans son garage : rendues a l'arrestation
    signale: Boolean(x.signale),                                              // signale a la police par une victime : recherche a sa prochaine connexion
    dette: x.dette && x.dette.capital > 0 ? { capital: Math.floor(x.dette.capital), interets: Math.floor(x.dette.interets || 0), maj: x.dette.maj || 0, echeance: x.dette.echeance || 0 } : null,           // le pret de la banque (voir lib/jeux/dette.js)
    quitteLe: Number(x.quitteLe) || 0,                                                                                         // date de la derniere demission : 5 h d'attente avant un nouveau poste
    apps: x.apps && typeof x.apps === "object" ? x.apps : {},                                                                  // les applications installees (Store)
    portefeuille: x.portefeuille && typeof x.portefeuille === "object" ? x.portefeuille : {},                                  // la bourse : actif -> { n, cout } (voir lib/jeux/finance.js)
    pnl: Number(x.pnl) || 0,                                                                                                   // les plus-values realisees en bourse
    nom: typeof x.nom === "string" ? x.nom : "",                                                                               // pour les classements (rempli a chaque vue)
    admin: Boolean(x.admin),
    degats: x.degats && typeof x.degats === "object" ? x.degats : {},                                                          // l'etat de ses voitures : type -> 0..100 (voir ville-garage.js)
    perso: x.perso && typeof x.perso === "object" ? x.perso : {},                                                              // la personnalisation de ses vehicules : type -> perso (voir ville-garage.js)
    telephones: telephonesPropres(x.telephones),                                                                                // les telephones achetes chez Electro Plus (voir lib/jeux/telephones.js)
    telephone: typeof x.telephone === "string" ? idTelephone(x.telephone) : null,                                               // celui qu'on utilise
    colis: x.colis && typeof x.colis === "object" ? x.colis : {},                                                               // le chariot qu'on transporte (article -> n)
    livraisons: Array.isArray(x.livraisons) ? x.livraisons.slice(0, 5) : [],                                                    // les taxis de courses en route
    animaux: Array.isArray(x.animaux) ? x.animaux.slice(0, 3) : [],                     // les animaux de compagnie (voir lib/jeux/animaux.js)
    soinsAnimaux: x.soinsAnimaux && typeof x.soinsAnimaux === "object" ? x.soinsAnimaux : {},
    courrier: Array.isArray(x.courrier) ? x.courrier.slice(0, 40) : [],                                                          // les messages du President (voir ville-evenements.js)
    recomp: x.recomp && typeof x.recomp === "object" ? x.recomp : {},                                                            // les cadeaux deja recus : cle -> date (jamais deux fois)
    activite: x.activite && typeof x.activite.jour === "string" ? x.activite : { jour: "", connexions: 0, ms: 0, vu: 0 },       // connexions et temps passe aujourd'hui
    virements: Array.isArray(x.virements) ? x.virements.slice(0, 15) : [],
    volees: x.volees && typeof x.volees === "object" ? x.volees : {},                                                           // ses voitures volees : type -> { par, quand, definitif }
    virJour: x.virJour && typeof x.virJour === "object" ? x.virJour : { jour: "", ways: 0, banque: 0 },
    casino: x.casino && typeof x.casino === "object" ? x.casino : { parties: 0, gagne: 0, mise: 0 },
  };
  r.emploi = r.emplois[0] ? { id: r.emplois[0].id, depuis: r.emplois[0].depuis } : null;
  Object.assign(r, relationsPropres(x));      // meilleurs amis (liste, migre l'ancien « meilleur »), demandes, couple (voir lib/jeux/relations.js)
  for (const champ of CHAMPS_EN_PLUS) if (x[champ] !== undefined) r[champ] = x[champ];
  if (!r.recomp[Vie.BONUS_LANCEMENT.cle]) {
    if (!neuve) r.argent += Vie.BONUS_LANCEMENT.montant;        // les nouveaux ont deja ARGENT_DEPART (300 000 F)
    r.recomp[Vie.BONUS_LANCEMENT.cle] = Date.now();
    Object.defineProperty(r, "migree", { value: true, enumerable: false });
  }
  return r;
}
// les postes d'un joueur : la liste « emplois » (ancienne vie : le seul « emploi » devient un poste)
function postesPropres(x) {
  const brut = Array.isArray(x.emplois) ? x.emplois : x.emploi && typeof x.emploi.id === "string" ? [x.emploi] : [];
  const vus = new Set();
  const r = [];
  for (const p of brut) {
    if (!p || typeof p.id !== "string" || cleDePrototype(p.id) || vus.has(p.id)) continue;
    vus.add(p.id);
    r.push({
      id: p.id, depuis: Number(p.depuis) || 0,
      faits: p.faits && typeof p.faits.jour === "string" ? { jour: p.faits.jour, n: Math.max(0, Math.floor(p.faits.n) || 0) } : null,
      avert: Math.max(0, Math.floor(p.avert) || 0), serie: Math.max(0, Math.floor(p.serie) || 0), dernier: Number(p.dernier) || 0,
    });
    if (r.length >= 40) break;
  }
  return r;
}
// les champs ajoutes par les modules de la version commerciale (groupes, immobilier, competences...) : gardes tels quels
const CHAMPS_EN_PLUS = ["bijoux", "courses", "tir", "hip", "voyLivres", "voyBillet", "recettes", "location", "groupes", "profil", "loyers", "hotel", "competencesSims", "paris", "tournois", "achats", "ia2", "investissements", "hygiene", "eco", "anciennete", "bourse", "revenus", "garderobe", "rangees", "garagesSeuls", "parti", "importe", "carrieres"];

export function installerVie(Villa) {
  const P = Villa.prototype;

  // ------------------------------------------------------------------ charger, garder, montrer
  P.vieDe = function (id) {
    this.vies = this.vies || new Map();
    return this.vies.get(id) || null;
  };

  // (la vie suit le joueur de ville en ville : si elle est ailleurs, on la rapatrie, voir ville-villes.js)
  P.chargerVie = async function (id, sauts = 0) {
    this.vies = this.vies || new Map();
    if (this.vies.has(id) && !this.vies.get(id).parti) return this.vies.get(id);
    const brut = await this.ctx.storage.get(`vie:${id}`);
    const ailleurs = this.vieAilleurs ? await this.vieAilleurs(id, brut, sauts) : null;
    if (this.vies.has(id) && !this.vies.get(id).parti) return this.vies.get(id);      // (chargee pendant l'attente)
    const v = viePropre(ailleurs || brut);
    this.vies.set(id, v);
    if (ailleurs) { this.garderVie(id); await this.viderVies(); }
    else if (v.migree) this.garderVie(id);
    return v;
  };

  // Le carnet de voyage (villes uniques) : chaque activite propre a la ville est cochee une fois (cle « carnet:ville:service » dans
  // « recomp », donc gardee avec la vie du joueur) ; la derniere case cochee verse la prime unique de la ville (PRIME_CARNET).
  P.carnetVille = function (ws, id, v, service) {
    const ville = this.villeId();
    const propres = servicesPropresDe(ville);
    if (!propres[service] || v.recomp[`carnet:${ville}:${service}`]) return;
    v.recomp[`carnet:${ville}:${service}`] = Date.now();
    const cles = Object.keys(propres);
    const faits = cles.filter((k) => v.recomp[`carnet:${ville}:${k}`]).length;
    this.envoyer(ws, { t: "achat", texte: `📔 Carnet de voyage : ${faits}/${cles.length} activités essayées`, prix: 0 });
    if (faits < cles.length || v.recomp[`carnet:${ville}:fini`]) return;
    v.recomp[`carnet:${ville}:fini`] = Date.now();
    this.gagner(id, { argent: PRIME_CARNET.argent, xp: PRIME_CARNET.xp, sansHumeur: true }, "📔 Carnet de voyage complet : toute la ville essayée !");
    this.garderVie(id);
  };

  P.garderVie = function (id, tout = false) {
    this.aGarder = this.aGarder || new Set();
    this.aGarder.add(id);
    if (tout) return this.viderVies();
    if (!this.minuteurVie) this.minuteurVie = setTimeout(() => this.viderVies(), SAUVE_MS);
  };

  P.viderVies = async function () {
    clearTimeout(this.minuteurVie);
    this.minuteurVie = null;
    const ids = [...(this.aGarder || [])];
    this.aGarder?.clear();
    if (!ids.length) return;
    const lot = {};
    for (const id of ids) { const v = this.vies?.get(id); if (v) lot[`vie:${id}`] = v; }
    try { await this.ctx.storage.put(lot); } catch (e) { console.error("vie non gardee", e?.message); }
  };

  // ce que le navigateur voit de sa vie
  P.vueVie = function (id) {
    const v = this.vieDe(id);
    if (!v) return null;
    this.majBesoins(id);
    this.livrerEnAttente?.(id);
    const eta = this.etats.get(id);
    if (eta) { v.nom = eta.nom; v.admin = eta.role === "admin"; }
    // l'admin possede tous les vehicules (garage complet, rien ne peut lui etre vole pour de bon) : on lui rend ceux qu'on lui a pris
    if (v.admin) {
      const tous = Object.entries(Vie.VEHICULES).filter(([, d]) => !d.cache && d.prix > 0).map(([k]) => k);
      if (tous.some((k) => !v.vehicules.includes(k)) || Object.keys(v.volees || {}).length) { v.vehicules = [...new Set([...v.vehicules, ...tous])]; v.volees = {}; this.garderVie(id); }
    }
    const jour = Vie.jourDe();
    if (v.missions.jour !== jour) v.missions = { jour, liste: Vie.missionsDuJour(id, jour), bonus: false };
    const amis = Object.entries(v.amis).map(([aid, a]) => {
      const lien = this.liens?.get(cleLien(id, Number(aid)));
      const ici = this.ctx.getWebSockets(String(aid)).length > 0;
      const ailleurs = ici ? null : this.presenceAilleurs?.(Number(aid));           // il joue dans une AUTRE ville (ville-presence.js)
      return { id: Number(aid), nom: a.nom, points: lien?.points || 0, faneur: lien?.faneur || 0, en: ici || Boolean(ailleurs), ou: ici ? this.ouEst(Number(aid)) : ailleurs?.ou || null };
    });
    // l'administrateur a l'argent illimite et tous les vehicules (pour essayer tous les lieux de la ville)
    const admin = this.etats.get(id)?.role === "admin";
    return {
      argent: Math.floor(v.argent), xp: v.xp, niveau: admin ? Math.max(Vie.niveauDe(v.xp), 20) : Vie.niveauDe(v.xp), besoins: roundBesoins(v.besoins), humeur: Vie.humeur(v.besoins),
      inventaire: v.inventaire, vehicules: admin ? Object.keys(Vie.VEHICULES) : this.vehiculesDe(id), metier: v.metier, admin, recettes: admin ? Math.round(v.recettes || 0) : undefined, serie: v.serie, missions: v.missions, objectifs: v.objectifs,
      prochainObjectif: Vie.OBJECTIFS.find((o) => !v.objectifs.includes(o.id))?.id || null,
      dette: this.vueDette?.(id, v), voleurs: this.voleursDe?.(v), amis, bloques: v.bloques, meilleur: v.meilleur, meilleurs: v.meilleurs, majeur: v.majeur, ivresse: Math.round(ivresseDe(v)), quiz: v.quiz,
      parcelle: v.parcelle, parcelles: v.parcelles || [], maisons: this.maisonsDe(id).map((x) => ({ pid: x.pid, quartier: x.quartier, valeur: x.valeur, prixVille: x.prixVille, modele: x.modele, principale: x.principale })), records: v.records, stock: v.stock, frigo: v.frigo, animaux: this.vueAnimaux(id), emploi: v.emploi, emplois: (v.emplois || []).map((p) => ({ id: p.id, depuis: p.depuis })), competences: v.competences, ia: v.ia ? { nom: v.ia.nom } : null,
      garages: this.vueGarages?.(id), volees: v.volees, courrier: v.courrier.slice(0, 20), nonLus: v.courrier.filter((c) => !c.lu).length, virements: v.virements, ways: E.numeroWays(id), compte: E.compteBancaire(id), accesLate: E.accesLate(v.argent, this.tFete?.() ?? Date.now(), admin),
      garderobe: { possedes: (v.garderobe?.possedes || []).slice(0, 40) },
      portefeuille: v.portefeuille, pnl: v.pnl, degats: v.degats, perso: v.perso, apps: Object.keys(v.apps || {}), telephones: v.telephones, telephone: v.telephone, colis: v.colis, livraisons: (v.livraisons || []).map((l) => ({ reste: Math.max(0, l.fin - Date.now()), nb: Object.values(l.items).reduce((a, n) => a + n, 0) })),
    };
  };

  P.envoyerVie = function (id) {
    const vue = this.vueVie(id);
    if (vue) this.envoyerA(id, { t: "vie", vie: vue });
  };

  // ou se trouve un membre (pour les amis : « a la villa », « Soléra · Rue 12 »...)
  P.ouEst = function (id) {
    const e = this.etats.get(id);
    if (!e || !this.ctx.getWebSockets(String(id)).length) return null;
    if (!V.dansZone(e.x, e.z)) return "À la villa";
    const l = V.versLocal(e.x, e.z);
    const lieu = this.pv.lieuDe(l.x, l.z);
    return lieu ? lieu.nom.replace(/\s*\(.*\)$/, "") : this.pv.voieDe(l.x, l.z)?.nom || "Soléra";
  };

  // ------------------------------------------------------------------ besoins
  P.majBesoins = function (id) {
    const v = this.vieDe(id);
    const e = this.etats.get(id);
    if (!v) return;
    const maintenant = Date.now();
    const debut = Math.max(v.tBesoins || maintenant, e?.arrive || maintenant);
    const minutes = Math.max(0, (maintenant - debut) / 60000);
    v.tBesoins = maintenant;
    if (!minutes) return;
    for (const [k, b] of Object.entries(Vie.BESOINS)) v.besoins[k] = Math.max(0, (v.besoins[k] ?? 50) - b.baisse * minutes);
  };

  // vrai quand TOUS les effets positifs d'un plat sont deja au maximum (jauge a 100) : le manger ne servirait a rien
  P.inutileMaintenant = function (id, art) {
    const v = this.vieDe(id);
    if (!v) return false;
    this.majBesoins(id);
    const touches = Object.keys(Vie.BESOINS).filter((k) => art[k] > 0);
    return touches.length > 0 && touches.every((k) => (v.besoins[k] ?? 0) >= 99.5);
  };

  P.ajouterBesoins = function (id, effets) {
    const v = this.vieDe(id);
    if (!v) return;
    this.majBesoins(id);
    for (const k of Object.keys(Vie.BESOINS)) if (effets[k]) v.besoins[k] = Math.max(0, Math.min(100, v.besoins[k] + effets[k]));
  };

  // ------------------------------------------------------------------ gagner : argent, XP, clan, missions, objectifs
  // g : { argent, xp, compte, n, sansHumeur }. L'humeur multiplie l'argent gagne (de x0,5 a x1,2).
  P.gagner = function (id, g = {}, quoi = "") {
    const v = this.vieDe(id);
    if (!v) return 0;
    const h = Vie.humeur(v.besoins);
    let argent = Math.round((g.argent || 0) * (g.sansHumeur ? 1 : h.gain));
    const niveauAvant = Vie.niveauDe(v.xp);
    // revenus d'activite (emplois, courses, jeux, IA, primes) : plafond du jour, puis impot progressif de la ville (jamais l'admin)
    let impot = 0;
    let plafonne = false;
    if (g.activite && argent > 0 && this.etats.get(id)?.role !== "admin") {
      const eco = this.ecoDe(id);
      const reste = Math.max(0, Eco.plafondActivite(niveauAvant) - eco.gagne);
      if (argent > reste) { argent = reste; plafonne = true; }
      impot = Eco.impotActivite(eco.gagne, argent);
      eco.gagne += argent;
      eco.impot += impot;
      eco.dernier = { brut: argent, impot, plafonne };
      argent -= impot;
      if (impot) this.recetteVille?.(impot);
    }
    v.argent += argent;
    if (argent > 0) this.saisirSurGain?.(id, v, argent);       // une dette : la banque preleve sa part
    v.xp += g.xp || 0;
    if (g.xp) this.pointsClan(id, g.xp);
    if (g.compte) this.compter(id, g.compte, g.n || 1);
    this.garderVie(id);
    const libelle = plafonne ? `${quoi} (plafond du jour atteint)` : impot ? `${quoi} (impôt −${impot.toLocaleString("fr-FR")} F)` : quoi;
    if (argent || g.xp) this.envoyerA(id, { t: "gain", argent, xp: g.xp || 0, quoi: libelle, humeur: h.gain !== 1 ? h : null });
    const niveau = Vie.niveauDe(v.xp);
    if (niveau > niveauAvant) this.envoyerA(id, { t: "niveau", niveau });
    this.envoyerVie(id);
    return argent;
  };

  // la comptabilite du jour d'un joueur : ce qu'il a gagne (activite), l'impot paye, les bonus de la ville, les compteurs du jour
  P.ecoDe = function (id) {
    const v = this.vieDe(id);
    const jour = Vie.jourDe();
    if (!v.eco || typeof v.eco !== "object") v.eco = { depuis: Date.now(), charges: Date.now(), jour: "" };
    const e = v.eco;
    if (e.jour !== jour) Object.assign(e, { jour, gagne: 0, impot: 0, bonus: 0, victoires: 0, arrestations: 0, micro: 0, numeriques: 0, dernier: null });
    return e;
  };
  // combien de la remise / du bonus offert par la ville ce joueur peut-il encore recevoir aujourd'hui ?
  P.bonusVille = function (id, montant) {
    if (!(montant > 0) || !this.vieDe(id)) return 0;
    const e = this.ecoDe(id);
    const ok = Math.max(0, Math.min(Math.floor(montant), Eco.BONUS_VILLE_JOUR - e.bonus));
    e.bonus += ok;
    return ok;
  };
  // une victoire de jeu de table ou de salon : payee dans la limite du jour, sinon l'XP seulement
  P.gagnerVictoire = function (id, g, quoi) {
    const v = this.vieDe(id);
    if (!v) return 0;
    const e = this.ecoDe(id);
    if (e.victoires >= Eco.VICTOIRES_PAYEES_JOUR) return this.gagner(id, { ...g, argent: 0 }, `${quoi} (limite de gains du jour)`);
    e.victoires++;
    return this.gagner(id, { ...g, activite: true }, quoi);
  };
  // les charges de la vie : taxe fonciere de la ville et entretien / assurance des vehicules, par jour ecoule (3 jours au plus),
  // jamais plus de 40 % de l'argent en poche d'un coup, et rien avant la mise en place (migration douce)
  // COUPE le 29/10 sur decision de PYO (des joueurs se plaignaient d'un prelevement chaque jour) : remettre CHARGES_ACTIVES a true pour rallumer
  P.chargesDuJour = function (id) {
    if (!Eco.CHARGES_ACTIVES) return 0;
    const v = this.vieDe(id);
    if (!v || this.etats.get(id)?.role === "admin") return 0;
    const e = this.ecoDe(id);
    const t = Date.now();
    const jours = Math.min(Eco.CHARGES.joursMax, Math.floor((t - (e.charges || t)) / Eco.JOUR_MS));
    if (jours < 1) return 0;
    e.charges = t;
    let jour = 0;
    if (v.parcelle && !this.parcelles?.[v.parcelle]?.president) jour += Eco.foncierJour(prixParcelle(this.pv.parcelle(v.parcelle)));
    for (const k of this.vehiculesDe(id)) if (!Eco.SANS_ENTRETIEN.has(k) && !Vie.VEHICULES[k]?.cache) jour += Eco.entretienJour(Vie.VEHICULES[k]?.prix) * Vie.coefEntretien(k);
    const du = Math.min(jour * jours, Math.floor(v.argent * Eco.CHARGES.plafondPrelevement));
    if (du < 1) return 0;
    v.argent -= du;
    this.recetteVille?.(du);
    this.courrierSimple?.(id, "🏛️ Charges de la ville", `Taxe foncière et entretien de vos véhicules (${jours} jour${jours > 1 ? "s" : ""}) : ${Vie.francs(du)}.`);
    this.garderVie(id);
    return du;
  };

  // l'admin paie comme tout le monde (il a un vrai compte, voir Vie.FORTUNE_ADMIN)
  P.payer = function (ws, id, prix, quoi) {
    const v = this.vieDe(id);
    // un prix qui n'est pas un nombre fini et positif (catalogue mal lu, valeur trafiquee) ne se paie jamais : avec NaN ou
    // « undefined », « argent < prix » est faux, l'achat passait gratuitement et l'argent du joueur devenait NaN
    if (!Number.isFinite(prix) || prix < 0) {
      this.envoyer(ws, { t: "erreur", message: "Prix invalide : achat annulé." });
      return false;
    }
    if (!v || !(v.argent >= prix)) {
      this.envoyer(ws, { t: "erreur", message: `Pas assez d’argent pour ${quoi} (${Vie.francs(prix)}). Révisez, jouez, travaillez : ça rapporte !` });
      return false;
    }
    v.argent -= prix;
    this.garderVie(id);
    return true;
  };

  // les compteurs de missions et d'objectifs
  P.compter = function (id, compte, n = 1) {
    const v = this.vieDe(id);
    if (!v) return;
    v.compteurs[compte] = (v.compteurs[compte] || 0) + n;
    const jour = Vie.jourDe();
    if (v.missions.jour !== jour) v.missions = { jour, liste: Vie.missionsDuJour(id, jour), bonus: false };
    for (const m of v.missions.liste) {
      const def = Vie.MISSIONS.find((x) => x.id === m.id);
      if (!def || def.compte !== compte || m.fait >= def.but) continue;
      m.fait = Math.min(def.but, m.fait + n);
      if (m.fait >= def.but) {
        this.envoyerA(id, { t: "mission", texte: def.texte, argent: def.argent, xp: def.xp });
        this.gagner(id, { argent: def.argent, xp: def.xp, sansHumeur: true }, "Mission du jour");
      }
    }
    if (!v.missions.bonus && v.missions.liste.length && v.missions.liste.every((m) => m.fait >= (Vie.MISSIONS.find((x) => x.id === m.id)?.but || 1))) {
      v.missions.bonus = true;
      this.gagner(id, { ...Vie.BONUS_MISSIONS, sansHumeur: true }, "Les 3 missions du jour !");
    }
    this.garderVie(id);
    this.verifierParticipation?.(id);
  };

  P.objectif = function (id, oid) {
    const v = this.vieDe(id);
    if (!v || v.objectifs.includes(oid)) return;
    const def = Vie.OBJECTIFS.find((o) => o.id === oid);
    if (!def) return;
    v.objectifs.push(oid);
    this.envoyerA(id, { t: "objectif", texte: def.texte, argent: def.argent, xp: def.xp });
    this.gagner(id, { argent: def.argent, xp: def.xp, sansHumeur: true }, "Objectif atteint");
  };

  // ------------------------------------------------------------------ les clans (guerre des clans, par semaine)
  P.pointsClan = function (id, n) {
    const e = this.etats.get(id);
    const clan = e?.clan;
    if (!clan) return;
    const s = Vie.semaine();
    if (!this.clans || this.clans.semaine !== s) {
      // la semaine passee : on garde le vainqueur pour l'afficher
      const avant = this.clans;
      const gagnant = avant ? Object.entries(avant.points || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || null : null;
      this.clans = { semaine: s, points: {}, membres: {}, precedent: avant ? { semaine: avant.semaine, gagnant } : this.clans?.precedent || null };
    }
    this.clans.points[clan] = (this.clans.points[clan] || 0) + n;
    this.clans.membres[clan] = this.clans.membres[clan] || {};
    this.clans.membres[clan][id] = { nom: e.nom, pts: (this.clans.membres[clan][id]?.pts || 0) + n };
    if (!this.minuteurClans) this.minuteurClans = setTimeout(() => { this.minuteurClans = null; this.ctx.storage.put("clans", this.clans).catch(() => {}); }, 6000);
  };

  P.vueClans = function () {
    const c = this.clans || { semaine: Vie.semaine(), points: {}, membres: {} };
    return {
      semaine: c.semaine,
      classement: Object.keys(Vie.CLANS).map((k) => ({ clan: k, nom: Vie.CLANS[k].nom, couleur: Vie.CLANS[k].couleur, points: c.points?.[k] || 0, meilleurs: Object.values(c.membres?.[k] || {}).sort((a, b) => b.pts - a.pts).slice(0, 3) })).sort((a, b) => b.points - a.points),
      precedent: c.precedent || null,
    };
  };

  // ------------------------------------------------------------------ entree et depart
  // Tout ce dont un membre a besoin (sa vie, ses liens d'amitie, les parcelles, les clans). Appele a l'entree ET a
  // chaque message s'il manque quelque chose : l'objet peut s'endormir (hibernation) et se reveiller sans memoire,
  // alors que les connexions, elles, restent ouvertes.
  P.assurerVie = async function (id) {
    await this.chargerActions?.();
    if (!this.clans) this.clans = (await this.ctx.storage.get("clans")) || null;
    if (!this.parcelles) this.parcelles = (await this.ctx.storage.get("parcelles")) || {};
    await this.sitesGarage?.();
    this.liens = this.liens || new Map();
    // reveil apres hibernation : on recharge d'un coup la vie de tous les connectes (leurs blocages comptent pour les autres).
    // Leur etat (position, nom...) aussi : sinon un joueur n'existe a nouveau qu'apres son prochain message (un policier
    // immobile ne recevrait plus la poursuite, un recherche immobile ne serait plus vu)
    if (!this.vies) {
      for (const ws of this.sockets()) this.etatDe(ws);
      this.vies = new Map();
      const ids = [...this.etats.keys()];
      for (let i = 0; i < ids.length; i += 128) {
        const lus = await this.ctx.storage.get(ids.slice(i, i + 128).map((k) => `vie:${k}`));
        for (const k of ids.slice(i, i + 128)) {
          // seulement les vies qui font foi ICI. Les autres (rien ici, vie « partie » ailleurs, ancienne vie separee d'une autre
          // ville que Soléra) passent par chargerVie, qui va chercher la vraie vie. Sans ce tri, le joueur qui ENTRE dans une
          // ville endormie (deja compte parmi les connectes) recevait une vie neuve a 300 000 F : l'argent « repartait au depart ».
          const brut = lus.get(`vie:${k}`);
          if (!brut || brut.parti || (!brut.importe && this.villeId() !== VV.VILLE_PAR_DEFAUT)) continue;
          const v = viePropre(brut);
          this.vies.set(k, v);
          if (v.migree) this.garderVie(k);
        }
      }
    }
    if (this.vies.has(id) && !this.vies.get(id).parti) return this.vies.get(id);
    const v = await this.chargerVie(id);
    // les liens d'amitie de ce membre (points, revisions ensemble), charges une fois
    const cles = Object.keys(v.amis).map((a) => cleLien(id, Number(a))).filter((k) => !this.liens.has(k));
    if (cles.length) {
      const lus = await this.ctx.storage.get(cles.map((k) => `lien:${k}`));
      for (const k of cles) this.liens.set(k, lus.get(`lien:${k}`) || { points: 0, faneur: 0, t: 0 });
    }
    return v;
  };

  P.entreeVie = async function (ws, moi) {
    const v = await this.assurerVie(moi.id);
    // l'administrateur : 10 000 000 F, une seule fois (puis il gagne et depense comme les autres)
    if (moi.role === "admin" && !v.recomp[Vie.FORTUNE_ADMIN.cle]) {
      v.argent = Math.max(v.argent, Vie.FORTUNE_ADMIN.montant);
      v.recomp[Vie.FORTUNE_ADMIN.cle] = Date.now();
    }
    try { await this.payerLoyers?.(moi.id); } catch (e) { console.error("loyers", e?.message); }
    try { this.chargesDuJour(moi.id); } catch (e) { console.error("charges", e?.message); }
    // l'economie libre : avis recus pendant l'absence, entreprises (charges, faillites) et postes (objectifs, licenciements) rattrapes
    try { await this.remettreAvis?.(moi.id); } catch (e) { console.error("avis", e?.message); }
    try { await this.reclamerDus?.(moi.id); } catch (e) { console.error("dus", e?.message); }
    try { await this.balayerEntreprises?.(); } catch (e) { console.error("balayage", e?.message); }
    try { this.jugerPostes?.(moi.id, v); } catch (e) { console.error("postes", e?.message); }
    if (moi.role === "admin") {
      v.admin = true;
      this.retenirAdmin?.(moi.id);
      await this.recettesEnAttente?.(v);
    }
    // le bonus du jour et la serie de jours
    const jour = Vie.jourDe();
    if (v.serie.jour !== jour) {
      const hier = Vie.jourDe(Date.now() - 86400000);
      v.serie = { jour, n: v.serie.jour === hier ? v.serie.n + 1 : 1 };
      const g = Vie.GAINS.connexion[Math.min(v.serie.n, Vie.GAINS.connexion.length) - 1];
      v.argent += g;
      this.envoyer(ws, { t: "bonus-jour", argent: g, serie: v.serie.n });
    }
    v.tBesoins = Date.now();
    this.garderVie(moi.id);
    this.envoyer(ws, { t: "vie", vie: this.vueVie(moi.id), clans: this.vueClans() });
    await this.envoyerGarees?.(ws);
    try { this.envoyerStatuts(ws); this.retourAction?.(moi); this.envoyerMonEtat(moi.id); } catch (e) { console.error("statuts", e?.message); }
    try { await this.assurerVillaPresident(moi); } catch (e) { console.error("villa du president", e?.message); }
    try { await this.entreeRelations?.(ws, moi); } catch (e) { console.error("relations", e?.message); }
    try { this.entreeCarrieres?.(ws, moi); } catch (e) { console.error("carrieres", e?.message); }             // les titres de carriere a cote des pseudos
    try { await this.entreeEvenements(ws, moi); } catch (e) { console.error("evenements", e?.message); }
    try { await this.envoyerPubs?.(ws); } catch (e) { console.error("pubs", e?.message); }
    try { await this.entreeHippodrome?.(ws, moi); } catch (e) { console.error("hippodrome", e?.message); }
    try { await this.entreePays?.(ws, moi); } catch (e) { console.error("pays", e?.message); }
    try { await this.entreeVoyage?.(ws, moi); } catch (e) { console.error("voyages", e?.message); }       // un billet en cours reprend (ou arrive) ici
    try { await this.envoyerRues?.(ws, moi); } catch (e) { console.error("rues", e?.message); }
  };

  P.departVie = async function (moi) {
    if (!this.vieDe(moi.id)) return;
    // chaque rangement est protege : une exception dans l'un d'eux ne doit jamais empecher d'ecrire la vie (derniers gains perdus)
    for (const etape of [() => this.majBesoins(moi.id), () => this.raccrocherTout?.(moi.id), () => this.quitterEpreuves?.(moi)]) {
      try { etape(); } catch (e) { console.error("depart vie", e?.message); }
    }
    this.garderVie(moi.id);
    await this.viderVies();
    if (!this.relGarder?.(moi.id)) this.vies.delete(moi.id);      // on garde la vie du conjoint tant que l'autre est la
  };

  // ------------------------------------------------------------------ chaque pas : amities, humeur sociale
  // Appele quand un membre bouge (au plus une fois par minute) : les amis a moins de 10 m gagnent un point
  // d'amitie, et l'on n'est pas seul (social).
  P.tickVie = function (moi, maintenant) {
    if (maintenant - (moi.tickVie || 0) < 60000) return;
    moi.tickVie = maintenant;
    const v = this.vieDe(moi.id);
    if (!v) return;
    let entoure = 0;
    for (const e of this.etats.values()) {
      if (e.id === moi.id || (e.x - moi.x) ** 2 + (e.z - moi.z) ** 2 > 100) continue;
      entoure++;
      if (!v.amis[e.id]) continue;
      // un repas a deux, assis a la meme table d'un restaurant : l'amitie (ou l'amour) avance plus vite
      const aTable = moi.a === 2 && e.a === 2 && (e.x - moi.x) ** 2 + (e.z - moi.z) ** 2 <= Resto.RENDEZ_VOUS.distance ** 2 && Resto.IDS_RESTOS.some((id) => { const L = this.pv.lieu(id); const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z); return L && l.x > L.x0 - 8 && l.x < L.x1 + 8 && l.z > L.z0 - 8 && l.z < L.z1 + 8; });
      const k = cleLien(moi.id, e.id);
      const lien = this.liens?.get(k) || { points: 0, faneur: 0, t: 0 };
      if (maintenant - lien.t < 55000) continue;
      lien.t = maintenant;
      const avant = Vie.niveauAmitie(lien.points);
      lien.points += aTable ? 1 + Resto.RENDEZ_VOUS.points : 1;
      if (aTable) this.ajouterBesoins(moi.id, { social: Resto.RENDEZ_VOUS.social });
      this.liens.set(k, lien);
      this.ctx.storage.put(`lien:${k}`, lien).catch(() => {});
      const apres = Vie.niveauAmitie(lien.points);
      if (apres !== avant) {
        for (const [a, b] of [[moi, e], [e, moi]]) this.envoyerA(a.id, { t: "amitie", nom: b.nom, niveau: apres.nom, emoji: apres.emoji });
        if (lien.points >= 40) { this.objectif(moi.id, "pote"); this.objectif(e.id, "pote"); }
      }
    }
    if (entoure) this.ajouterBesoins(moi.id, { social: Math.min(4, entoure) });
    // allonge (transat, hamac, par terre) : on se repose un peu, gratuitement
    if (moi.a === 17) this.ajouterBesoins(moi.id, { energie: 3 });
    // en dansant : des loisirs ; au maquis, la mission « danser »
    if (moi.a >= 10 && moi.a <= 15) {
      this.ajouterBesoins(moi.id, { loisirs: 4 });
    }
    this.garderVie(moi.id);
  };

  // La POSITION LOCALE d'un joueur pour les lieux de l'ancienne ville (banque, concession, gare, garage, casino...) : dans la carte du pays, devant une porte
  // de la capitale neuve qui a son equivalent dans l'ancienne ville, on compte le joueur « a l'entree » de ce lieu (fusion des deux villes) ; ailleurs, sa
  // position locale ordinaire (ou null hors de la zone de jeu).
  P.posLocale = function (moi) {
    if (!V.dansZone(moi.x, moi.z)) return null;
    // (la porte la plus proche a moins de 40 m : plusieurs lieux peuvent etre proches l'un de l'autre ; table des equivalents : lib/jeux/cartes/equivalents.js)
    const id = Eq.lieuEquivalentIci(Regions.paysDeCapitale(this.villeId()), moi.x, moi.z);
    const L = id ? this.pv.lieu(id) : null;
    if (L) return { x: L.entree.x, z: L.entree.z };
    return V.versLocal(moi.x, moi.z);
  };
  // OU ENVOYER le joueur pour le lieu `id` de l'ancienne ville (taxi, reveil au CHU, commissariat) : dans la carte du pays, la porte equivalente de la
  // ville neuve la plus proche (PYO : on n'est plus renvoye a l'ancienne ville) ; sinon l'entree du lieu (monde). { x, z, neuve } ou null.
  P.lieuPourMoi = function (moi, id) {
    const pays = Regions.paysDeCapitale(this.villeId());
    if (pays && Regions.regionDe(moi.x, moi.z, pays)) {
      const e = Eq.equivalentProche(pays, id, moi.x, moi.z);
      if (e) return { x: e.x, z: e.z, neuve: true, d: e.d };
    }
    const L = this.pv.lieu(id) || lieuxPropresDe(this.villeId()).find((q) => q.id === id);
    return L ? { x: L.entree.x + V.OX, z: L.entree.z + V.OZ, neuve: false } : null;
  };
  // le joueur est-il dans la carte du pays (la ville neuve et sa campagne) ?
  P.dansVilleNeuve = function (moi) {
    const pays = Regions.paysDeCapitale(this.villeId());
    return Boolean(pays && Regions.regionDe(moi.x, moi.z, pays));
  };

  // Une course de taxi : { refus } (message clair) ou { prix, course: { lieu, x, z, note? } }. Ne debite rien : « taxi » et « taxi-devis » l'appellent.
  P.devisTaxi = async function (moi, v, lieuId) {
    const refus = (message) => ({ refus: message });
    const ici = this.posLocale(moi);
    if (this.act?.(moi.id).recherche > 0) return refus("🚨 Aucun taxi ne prend un recherché : fuyez par vos propres moyens !");
    if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
    // la CAPITALE NEUVE du pays (de l'autre cote du pont) : une course a prix fixe jusqu'a son depart, ou la ou l'on etait sur sa carte
    if (lieuId === "pays") {
      const pays = Regions.paysDeCapitale(this.villeId());
      if (!pays) return refus("La ville neuve est dans la capitale du pays : prenez d'abord le train ou la route nationale jusqu'à elle.");
      if (ici && T.surLaMer(this.pv, ici.x, ici.z)) return refus("Pas de taxi sur la mer.");
      const dep = Regions.versRegion(pays, Regions.REGIONS[pays].depart.x, Regions.REGIONS[pays].depart.z);
      const D = this.dansVilleNeuve(moi) ? dep : (await this.dernierePosPays(moi.id, pays)) || dep;
      return { prix: T.PRIX_PAYS, course: { lieu: "pays", x: D.x, z: D.z } };
    }
    // un taxi compteur : le prix suit la distance (le navigateur emmene a l'arrivee)
    const propre = typeof lieuId === "string" ? lieuxPropresDe(this.villeId()).find((q) => q.id === lieuId) : null;
    const L = lieuId === "ma-maison" ? this.pv.lieuMaison(v, moi.role === "admin") : (typeof lieuId === "string" ? this.pv.lieu(lieuId) : null) || propre;
    if (!L && lieuId === "ma-maison") return refus("Vous n’avez pas encore de maison : réclamez une parcelle ou achetez-en une (appli Immobilier).");
    if (!L) return refus("Ce lieu n’existe pas dans cette ville.");
    if (!ici) return refus("Le taxi ne circule qu’en ville : vous êtes trop loin de ses rues.");
    if (L.type === "ile") return refus("Pas de taxi sur la mer : prenez une navette au port (téléphone ou quai est de la marina).");
    if (T.surLaMer(this.pv, ici.x, ici.z)) return refus("Pas de taxi sur la mer : prenez une navette au port (téléphone ou quai est de la marina).");
    // dans la ville NEUVE : le taxi va au lieu du meme genre de la ville neuve le plus proche ; un lieu sans equivalent : on le dit
    let note = "";
    if (this.dansVilleNeuve(moi)) {
      const pres = lieuId !== "ma-maison" ? this.lieuPourMoi(moi, L.id) : null;
      if (pres?.neuve) return { prix: T.prixCourse(pres.d), course: { lieu: "pays", x: pres.x, z: pres.z, note: `${L.nom.replace(/\s*\(.*\)$/, "")} : le plus proche, dans la ville neuve.` } };
      note = lieuId === "ma-maison" ? "Votre maison est dans l’ancienne ville : le taxi traverse le pont." : `${L.nom.replace(/\s*\(.*\)$/, "")} n’existe que dans l’ancienne ville : le taxi traverse le pont.`;
    }
    const d = Math.hypot(L.entree.x - ici.x, L.entree.z - ici.z);
    return { prix: T.prixCourse(d), course: { lieu: L.id, x: L.entree.x + V.OX, z: L.entree.z + V.OZ, ...(note ? { note } : {}) } };
  };

  // ------------------------------------------------------------------ les messages « vie »
  P.actionVie = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    if (v.rel.couple && !this.vieDe(v.rel.couple.id)) await this.chargerConjoint?.(moi.id);      // la vie du conjoint (partages) reste en memoire
    const ici = this.posLocale(moi);
    const lieuIci = ici ? this.pv.lieuDe(ici.x, ici.z) : null;
    const dans = (id, marge = 6) => {
      if (!ici) return false;
      const L = this.pv.lieu(id) || lieuxPropresDe(this.villeId()).find((q) => q.id === id);      // les quartiers propres a la ville (villes.js)
      return L && ici.x > L.x0 - marge && ici.x < L.x1 + marge && ici.z > L.z0 - marge && ici.z < L.z1 + marge;
    };
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    // les modules de la version commerciale (immobilier, groupes, publicite, competences, paris, tournois, assistant, achats) :
    // chacun s'enregistre par le debut du nom de l'action (« immo-... », « groupe-... ») dans P.MODULES_VIE
    const prefixe = String(m.action || "").split("-")[0];
    if (entree(this.MODULES_VIE, prefixe)) return this.MODULES_VIE[prefixe].call(this, ws, moi, m, maintenant);
    switch (m.action) {
      case "etat":
        this.presenceLire?.(Date.now(), true);
        return this.envoyer(ws, { t: "vie", vie: this.vueVie(moi.id), clans: this.vueClans() });
      case "arrivee-ville":
        if (!ici) return;
        this.objectif(moi.id, "ville");
        return;
      case "esatic":
        if (dans("esatic", 2)) this.compter(moi.id, "esatic");
        return;
      // -------- manger, boire
      case "acheter": {
        const art = entree(Vie.NOURRITURE, m.article);
        if (!art || !Vie.venduDans(art, this.villeId())) return;
        let ou = art.ou.find((o) => dans(o));
        // servi a table dans un restaurant (lib/jeux/restos.js) : la carte de la ville, avec le supplement de service
        const resto = ou ? null : Resto.IDS_RESTOS.find((id) => dans(id) && Resto.carte(id, this.villeId()).includes(m.article));
        if (resto) ou = resto;
        if (!ou) return refus("Ce n’est pas vendu ici.");
        // le marche est moins cher que le supermarche ; tout se mange tout de suite (ou va au sac si « garder »)
        const prix = Vie.prixNourriture(m.article, resto ? Resto.SUPPLEMENT_SALLE : ou === "marche" ? 0.85 : ou === "supermarche" ? 1.1 : ou === "plage" ? 1.15 : 1, this.profil().prix);
        // la cave du supermarche : reservee aux 18 ans et plus, et pas de verre de trop (comme au bar)
        if (art.alcool) {
          if (!v.majeur) return refus("Rayon réservé aux 18 ans et plus (déclarez-le au bar de l’Espace Cascade).");
          if (!m.garder && ivresseDe(v) > 85) return refus("Doucement : vous avez assez bu pour ce soir.");
        }
        // rassasie (jauge a 100) : acheter pour le manger tout de suite = de l'argent jete ; on propose de le garder pour plus tard
        if (!m.garder && !art.alcool && this.inutileMaintenant(moi.id, art)) return refus("Vous n’avez plus faim ni soif : touchez « Garder » pour le mettre dans votre sac pour plus tard.");
        if (!this.payerVille(ws, moi.id, prix, art.nom)) return;
        this.venteBusiness?.(ou === "supermarche" ? "supermarche" : ou === "garba" ? "restaurant" : null, prix);
        if (m.garder) v.inventaire[m.article] = Math.min(20, (v.inventaire[m.article] || 0) + 1);
        else this.consommer(moi.id, art, m.article);
        this.compter(moi.id, m.article === "garba" ? "garba" : "courses");
        if (m.article === "garba") this.compter(moi.id, "courses");
        this.envoyer(ws, { t: "achat", texte: `${art.emoji} ${art.nom}`, prix, garde: Boolean(m.garder) });
        this.envoyerVie(moi.id);
        return;
      }
      case "manger": {
        const art = entree(Vie.NOURRITURE, m.article);
        if (!art || !(v.inventaire[m.article] > 0)) return refus("Vous n’en avez pas dans votre sac.");
        if (art.alcool && !v.majeur) return refus("Réservé aux 18 ans et plus.");
        if (art.alcool && ivresseDe(v) > 85) return refus("Doucement : vous avez assez bu pour ce soir.");
        if (!art.alcool && this.inutileMaintenant(moi.id, art)) return refus("Vous n’avez plus faim ni soif : gardez-le pour plus tard.");
        v.inventaire[m.article]--;
        if (!v.inventaire[m.article]) delete v.inventaire[m.article];
        this.consommer(moi.id, art, m.article);
        this.envoyerVie(moi.id);
        return;
      }
      case "majeur":
        // une declaration (comme dans tous les jeux) : l'alcool du jeu est reserve aux 18 ans et plus
        v.majeur = Boolean(m.oui);
        this.garderVie(moi.id);
        return this.envoyerVie(moi.id);
      case "boire": {
        const b = entree(Vie.BOISSONS, m.boisson);
        if (!b) return;
        const bar = entree(Vie.BARS, m.bar) ? m.bar : "alaba";
        if (Vie.BARS[bar].vip) { if (this.espaceDe(moi) !== "vip") return refus("Le bar du salon VIP est dans le salon VIP (tarif membre VIP)."); }
        else if (!dans(bar)) return refus(`On commande au comptoir : ${Vie.BARS[bar].nom}.`);
        if (!Vie.BARS[bar].boissons.includes(m.boisson)) return refus("Ce bar ne sert pas ça.");
        if (b.alcool && !v.majeur) return refus("Boisson réservée aux 18 ans et plus.");
        const iv = ivresseDe(v);
        if (b.alcool && iv > 85) return refus("Le serveur refuse : « Doucement, tu as assez bu pour ce soir. »");
        if (!this.payerVille(ws, moi.id, Vie.prixBoisson(m.boisson, bar, this.profil().prix), b.nom)) return;
        this.venteBusiness?.("bar", Vie.prixBoisson(m.boisson, bar, this.profil().prix));
        this.ajouterBesoins(moi.id, b);
        if (b.alcool) v.ivresse = { v: iv + b.alcool, t: Date.now() };
        this.compter(moi.id, "courses");
        this.envoyer(ws, { t: "boisson", boisson: m.boisson, ivresse: Math.round(ivresseDe(v)) });
        this.envoyerVie(moi.id);
        return;
      }
      // -------- les services des lieux (sport, spectacle, plage, salle de jeux...)
      case "service": {
        const sv = entree(Vie.SERVICES, m.service) || entree(servicesPropresDe(this.villeId()), m.service);
        if (!sv) return;
        if (!dans(sv.lieu, 4)) return refus(`C’est au lieu « ${(this.pv.lieu(sv.lieu) || lieuxPropresDe(this.villeId()).find((q) => q.id === sv.lieu))?.nom || sv.lieu} ».`);
        moi.pausesService = moi.pausesService || {};
        if (maintenant - (moi.pausesService[m.service] || 0) < Vie.PAUSE_SERVICE_MS) return refus("Un peu de patience : reprenez votre souffle quelques secondes.");
        if (sv.prix && !this.payerVille(ws, moi.id, sv.prix, sv.nom)) return;
        moi.pausesService[m.service] = maintenant;
        this.ajouterBesoins(moi.id, sv.besoins);
        this.compter(moi.id, "courses");
        // la competence Sport (facon Sims) : +5 % d'XP par niveau aux seances d'un lieu de sport
        const sport = ["palais-sports", "stade", "piscine"].includes(sv.lieu) ? (this.bonusSims?.(moi.id, "sport") || 1) : 1;
        this.gagner(moi.id, { xp: Math.round(sv.xp * sport) }, `${sv.emoji} ${sv.nom}`);
        if (sv.prix) this.envoyer(ws, { t: "achat", texte: `${sv.emoji} ${sv.nom}`, prix: sv.prix });
        this.carnetVille(ws, moi.id, v, m.service);
        return this.envoyerVie(moi.id);
      }
      // -------- les voitures garees, le vol, le verrou (voir ville-monde.js)
      // -------- la police, le braquage, les armes, la prison (voir ville-action.js)
      case "police-etat": case "police-postuler": case "police-demissionner": case "police-service": case "police-liste": case "prison-caution": case "police-solde": case "police-visiter": case "braquer": case "viser-caissier": case "braquer-fin": case "braquage-rejoindre": case "arme-choisir": case "recharger": case "tirer": case "menotter": case "prison-activite": case "poursuite-essai": case "poursuite-perf":
        return this.actionPolice(ws, moi, m, maintenant);
      case "garer": case "verrou": case "prendre": case "voler-decor": case "appeler-voiture": case "voler-garage": case "signaler-vol":
        return this.actionVoiture(ws, moi, m, maintenant);
      case "trou-noir": {
        // trop bu : le navigateur fait le fondu, le serveur fait payer le CHU (s'il le faut vraiment)
        if (ivresseDe(v) < 70) return;
        v.ivresse = { v: 0, t: Date.now() };
        v.argent = Math.max(0, v.argent - Vie.FRAIS_CHU);
        this.ajouterBesoins(moi.id, { energie: -20, hygiene: -20 });
        // on se reveille au CHU : celui de la ville neuve le plus proche si l'on y etait (A4), sinon celui de l'ancienne ville. C'est le SERVEUR qui deplace
        // le joueur (consigne « sortir » : elle autorise ce saut) : sinon le deplacement decide par le navigateur etait refuse (anti-teleportation) et il etait
        // ramene la ou il s'etait effondre.
        const chu = this.lieuPourMoi(moi, "chu");
        if (chu) {
          const d = chu.neuve ? { x: chu.x, z: chu.z } : V.versMonde(this.pv.lieu("chu").entree.x, this.pv.lieu("chu").entree.z - 3);
          moi.x = d.x; moi.z = d.z; moi.lx = undefined;
          this.envoyer(ws, { t: "sortir", x: d.x, z: d.z, message: "🏥 Vous reprenez connaissance au CHU." });
        }
        this.garderVie(moi.id);
        this.envoyerVie(moi.id);
        return;
      }
      case "soigner": {
        if (!dans("chu")) return refus("Les soins se font au CHU de Soléra.");
        if (!this.payerVille(ws, moi.id, 3000, "les soins")) return;
        this.ajouterBesoins(moi.id, { energie: 100, hygiene: 30 });
        this.envoyer(ws, { t: "achat", texte: "🏥 Soins au CHU : énergie au maximum", prix: 3000 });
        return this.envoyerVie(moi.id);
      }
      // -------- vehicules
      case "vehicule": {
        const d = entree(Vie.VEHICULES, m.vehicule);
        if (!d || d.cache) return;
        if (!Vie.venduEn(d, this.villeId())) return refus(`${d.nom} : on ne le trouve qu’à la concession de ${VV.VILLES[d.seulementEn]?.nom || d.seulementEn}.`);
        // (C3 : les bateaux s'achetent aussi a la capitainerie du ponton de la capitale neuve : lib/jeux/cartes/pontons.js)
        const pontonIci = d.sorte === "bateau" ? pontonDe(Regions.paysDeCapitale(this.villeId())) : null;
        const auPonton = Boolean(pontonIci) && Number.isFinite(moi.x) && Number.isFinite(moi.z) && distPonton(pontonIci, moi.x, moi.z) < 14;
        if (d.sorte === "bateau" ? !(dans("marina", 4) || auPonton) : !dans("concession")) return refus(d.sorte === "bateau" ? "Les bateaux s’achètent à la capitainerie de la marina du port." : "Les véhicules (et les avions) s’achètent à la concession Lagune Motors.");
        if (v.vehicules.includes(m.vehicule)) return refus("Vous l’avez déjà : appelez-le depuis votre téléphone (Garage).");
        if (Vie.niveauDe(v.xp) < d.niveau) return refus(`Il faut être niveau ${d.niveau} pour ${d.nom}.`);
        if (!this.payerVille(ws, moi.id, d.prix, d.nom)) return;
        v.vehicules.push(m.vehicule);
        this.envoyer(ws, { t: "achat", texte: `${d.emoji} ${d.nom} : il est à vous !`, prix: d.prix });
        if (d.sorte === "velo") this.objectif(moi.id, "velo");
        if (m.vehicule === "djakarta") this.objectif(moi.id, "moto");
        if (d.sorte === "voiture") this.objectif(moi.id, "voiture");
        if (d.sorte === "bateau") this.compter(moi.id, "bateau");
        // une piece rare, unique ou inestimable : toute la ville l'apprend
        if (["unique", "inestimable"].includes(d.rarete)) this.diffuser({ t: "annonce", de: "Lagune Motors", quand: Date.now(), texte: `${d.emoji} ${moi.nom} vient d’acquérir ${d.nom} pour ${Vie.francs(d.prix)} !` });
        return this.envoyerVie(moi.id);
      }
      case "location": {
        if (!dans("gare")) return refus("Les vélos de location sont à la gare routière.");
        if (!this.payerVille(ws, moi.id, Vie.LOCATION_VELO, "un vélo de location")) return;
        moi.location = Date.now() + 30 * 60000;
        this.envoyer(ws, { t: "location", vehicule: "velo" });
        return this.envoyerVie(moi.id);
      }
      case "taxi-devis": {
        // les prix montres dans le panneau : calcules ICI, par le meme code que la course (le navigateur n'affiche que cela)
        const lieux = [];
        const maison = this.pv.lieuMaison(v, moi.role === "admin");
        const ids = [...(maison ? ["ma-maison"] : []), ...(this.plan.LIEUX || V.LIEUX).filter((l) => l.id !== "gare" && l.type !== "ile").map((l) => l.id), ...lieuxPropresDe(this.villeId()).map((l) => l.id)];
        if (Regions.paysDeCapitale(this.villeId())) ids.push("pays");
        for (const id of ids) {
          const d = await this.devisTaxi(moi, v, id);
          const L = id === "pays" ? null : id === "ma-maison" ? maison : this.pv.lieu(id) || lieuxPropresDe(this.villeId()).find((q) => q.id === id);
          lieux.push({ id, nom: id === "pays" ? "Nouvelle ville" : (L?.nom || id).replace(/\s*\(.*\)$/, ""), prix: d.refus ? null : d.prix, ok: !d.refus, ...(d.refus ? { raison: d.refus } : {}), ...(d.course?.note ? { note: d.course.note } : {}) });
        }
        moi.devisTaxi = { x: moi.x, z: moi.z, jusqua: maintenant + T.DEVIS_DUREE, prix: Object.fromEntries(lieux.filter((l) => l.ok).map((l) => [l.id, l.prix])) };
        return this.envoyer(ws, { t: "taxi-devis", lieux });
      }
      case "taxi": {
        const d = await this.devisTaxi(moi, v, m.lieu);
        if (d.refus) return refus(d.refus);
        // le prix montre a l'ouverture du panneau reste valable (3 min, moins de 40 m parcourus) : jamais un prix different du prix affiche
        const dv = moi.devisTaxi;
        const garde = dv && maintenant < dv.jusqua && Math.hypot(moi.x - dv.x, moi.z - dv.z) <= T.DEVIS_PORTEE && typeof m.lieu === "string" && Object.hasOwn(dv.prix, m.lieu);
        const prix = garde ? dv.prix[m.lieu] : d.prix;
        if (!garde && Number.isFinite(m.prix) && m.prix !== prix) return refus(`Le prix a changé (${prix.toLocaleString("fr-FR")} F au lieu de ${Math.round(m.prix).toLocaleString("fr-FR")} F) : rouvrez le taxi.`);
        if (!this.payerVille(ws, moi.id, prix, "le taxi")) return;
        moi.devisTaxi = null;
        this.envoyer(ws, { t: "taxi", ...d.course, prix });
        return this.envoyerVie(moi.id);
      }
      // -------- chauffeur de woro-woro : une course (il faut sa voiture), payee a la distance
      case "course-taxi": {
        if (!dans("gare")) return refus("Les courses de woro-woro se prennent à la gare routière.");
        if (!v.vehicules.some((k) => Vie.VEHICULES[k]?.sorte === "voiture")) return refus("Il faut une voiture (la concession vend des woro-woro).");
        if (maintenant - (moi.finTaxi || 0) < 60000 * this.echelle()) return refus("Une minute de pause entre deux courses.");
        const lieux = this.pv.LIEUX.filter((l) => !["gare", "lotissement", "port"].includes(l.id));
        const L = lieux[Math.floor(Math.random() * lieux.length)];
        const d = Math.hypot(L.entree.x - ici.x, L.entree.z - ici.z);
        moi.taxi = { lieu: L.id, debut: maintenant, d, limite: maintenant + Math.max(60000, (d / 8) * 1000) };
        const client = ["Tantie Rose", "Koffi", "Aya", "Moussa", "Grâce", "Yao", "Fatou", "Serge", "Adjoua", "Ibrahim"][Math.floor(Math.random() * 10)];
        return this.envoyer(ws, { t: "course-taxi", client, lieu: L.id, nom: L.nom, x: L.entree.x + V.OX, z: L.entree.z + V.OZ, limite: moi.taxi.limite - maintenant, distance: Math.round(d) });
      }
      case "course-taxi-fin": {
        const c = moi.taxi;
        if (!c || !ici) return;
        const L = this.pv.lieu(c.lieu);
        if (Math.hypot(L.entree.x - ici.x, L.entree.z - ici.z) > 14) return refus("Le client n’est pas encore arrivé : rapprochez-vous de sa destination.");
        moi.taxi = null;
        moi.finTaxi = maintenant;
        // pas plus vite que 40 m/s en moyenne (une voiture en ville) : sinon la course n'est pas payee
        if (maintenant - c.debut < (c.d / 40) * 1000) return refus("Course trop rapide pour être vraie : non payée.");
        const aTemps = maintenant <= c.limite;
        const argent = Math.min(Vie.GAINS.taxi.max, Math.round(c.d * Vie.GAINS.taxi.parMetre * (aTemps ? 1 : 0.4)));
        this.ajouterBesoins(moi.id, { energie: -5, social: 6 });
        this.gagner(moi.id, { argent, xp: Vie.GAINS.taxi.xp, compte: "courses", activite: true }, aTemps ? "🚕 Course de woro-woro" : "🚕 Course en retard (client mécontent)");
        return;
      }
      // -------- la bibliotheque de l'Institut Horizon
      case "quiz": {
        if (!dans("esatic", 2) && !this.aMeuble(moi, 46) && !this.aMeuble(moi, 51)) return refus("On révise à la bibliothèque de l’Institut Horizon (ou à son bureau d’étude, chez soi).");
        const q = question(typeof m.matiere === "string" && Object.hasOwn({ maths: 1, reseau: 1, signal: 1, algo: 1, auto: 1, anglais: 1, culture: 1 }, m.matiere) ? m.matiere : "maths");
        moi.quiz = { ...q, id: `${maintenant.toString(36)}`, t: maintenant };
        return this.envoyer(ws, { t: "quiz", question: vueQuestion(q, moi.quiz.id) });
      }
      case "quiz-reponse": {
        const q = moi.quiz;
        if (!q || q.id !== m.id) return;
        moi.quiz = null;
        const juste = String(m.choix) === q.reponse;
        const jour = Vie.jourDe();
        if (v.quiz.jour !== jour) v.quiz = { jour, n: 0 };
        let argent = 0;
        // trop vite (moins de 1,2 s) : on n'a pas lu la question, rien n'est paye
        if (juste && maintenant - q.t > 1200) {
          const paye = v.quiz.n < Vie.GAINS.quiz.max;
          v.quiz.n++;
          argent = this.gagner(moi.id, { argent: paye ? Vie.GAINS.quiz.argent : 0, xp: Vie.GAINS.quiz.xp, compte: "quiz", activite: true }, "Bonne réponse");
          this.objectif(moi.id, "reviser");
          this.ajouterBesoins(moi.id, { energie: -1 });
          this.reviserEnsemble(moi, maintenant);
        }
        this.envoyer(ws, { t: "quiz-resultat", juste, reponse: q.reponse, aide: q.aide || "", argent, restant: Math.max(0, Vie.GAINS.quiz.max - v.quiz.n) });
        return;
      }
      // -------- le petit boulot de caissier
      case "caisse-debut": {
        if (!dans("supermarche")) return refus("Le service de caisse se prend au supermarché.");
        const pauseCaisse = 3 * 60000 * this.echelle();
        if (maintenant - v.caisse < pauseCaisse) return refus(`Pause obligatoire : revenez dans ${Math.max(1, Math.ceil((pauseCaisse - (maintenant - v.caisse)) / 60000))} min.`);
        if (v.besoins.energie < 10) return refus("Vous êtes trop fatigué pour travailler. Reposez-vous d’abord.");
        moi.caisse = { debut: maintenant, n: 0 };
        return this.envoyer(ws, { t: "caisse", debut: maintenant, duree: 60000 * this.echelle() });
      }
      case "caisse-fin": {
        const c = moi.caisse;
        if (!c) return;
        moi.caisse = null;
        const duree = maintenant - c.debut;
        // au plus un article toutes les 0,7 s ; un service dure 60 s au plus
        const articles = Math.min(Math.floor(borne(m.articles, 0, 200)), Math.floor(Math.min(duree, 65000 * this.echelle()) / (700 * this.echelle())));
        v.caisse = maintenant;
        const argent = Math.min(Vie.GAINS.caissier.max, articles * Vie.GAINS.caissier.parArticle - borne(m.erreurs, 0, 100) * 20);
        this.ajouterBesoins(moi.id, { energie: -12, faim: -6 });
        this.gagner(moi.id, { argent: Math.max(0, argent), xp: Vie.GAINS.caissier.xp, compte: "caissier", activite: true }, `Service de caisse : ${articles} articles`);
        return;
      }
      // -------- la danse au maquis (60 s pour la mission)
      case "danse":
        if (dans("alaba") && moi.a >= 10 && moi.a <= 15) this.compter(moi.id, "danse", Math.min(15, borne(m.s, 0, 15)));
        return;
      // -------- la banque : envoyer de l'argent a un ami (100 F au moins, sans plafond par jour)
      case "envoyer": {
        if (!dans("banque")) return refus("Les envois d’argent se font au distributeur de la mairie.");
        const a = Number(m.a);
        const montant = Math.floor(borne(m.montant, 0, 1e12));
        if (!v.amis[a]) return refus("On n’envoie de l’argent qu’à ses amis.");
        if (Vie.niveauDe(v.xp) < 3) return refus("Les envois d’argent s’ouvrent au niveau 3.");
        if (moi.role !== "admin" && (v.dette?.capital || 0) > 0) return refus("Remboursez d’abord votre prêt : on ne vire pas d’argent tant qu’on doit de l’argent à la banque.");
        const jour = Vie.jourDe();
        if (v.transferts.jour !== jour) v.transferts = { jour, n: 0 };            // (le total du jour reste compte, sans plafond : choix de PYO, 02/11)
        if (montant < 100) return refus("100 F au moins par envoi.");
        // la vie de l'ami est chargee AVANT de payer : si elle est injoignable (une autre ville ne repond pas), personne n'est debite
        let autre;
        try { autre = this.vieDe(a) || await this.chargerVie(a); } catch (e) { console.error("envoyer : vie de l'ami", e?.message); return refus("La vie de votre ami est injoignable pour l’instant : rien n’a été débité, réessayez dans un instant."); }
        if (!this.payer(ws, moi.id, montant, "cet envoi")) return;
        autre.argent += montant;
        v.transferts.n += montant;
        this.garderVie(a);
        this.envoyerA(a, { t: "gain", argent: montant, xp: 0, quoi: `Envoi de ${moi.nom}` });
        this.envoyerVie(a);
        this.envoyer(ws, { t: "achat", texte: `Envoyé à ${v.amis[a].nom}`, prix: montant });
        return this.envoyerVie(moi.id);
      }
      // -------- amis, meilleur pote, blocage
      case "ami-demande": return this.relDemande(ws, moi, Number(m.a), "ami", maintenant);                 // (ville-relations.js)
      case "ami-reponse": return this.relReponse(ws, moi, Number(m.a), "ami", Boolean(m.oui), maintenant);
      case "ami-retirer": return this.retirerAmi(ws, moi, Number(m.a));
      case "meilleur": return this.relDemande(ws, moi, Number(m.a), "meilleur", maintenant);
      case "bloquer": return this.bloquer(ws, moi, Number(m.a), true);
      case "debloquer": return this.bloquer(ws, moi, Number(m.a), false);
      // -------- la maison
      case "parcelle": return this.reclamerParcelle(ws, moi, m.id);
      case "maison-acheter": return this.acheterMaison(ws, moi, m);
      // -------- les competences, les metiers et l'IA (voir ville-metiers.js)
      case "metier-liste": case "competence-essai": case "metier-postuler": case "metier-quitter": case "metier-travailler": case "ia-creer": case "ia-ameliorer": case "ia-mission": case "ia-recolter":
        return this.actionMetier(ws, moi, m, maintenant);
      // -------- le courrier du President, les idees, les virements, la fete (voir ville-evenements.js)
      case "casino-jouer": return this.actionCasino(ws, moi, m, maintenant);
      case "transport": return this.actionTransport(ws, moi, m, maintenant);
      case "courrier-lu": case "fete-info": case "idee-envoyer": case "idee-liste": case "virement": case "virement-chercher":
        return this.actionEvenements(ws, moi, m, maintenant);
      // -------- entreprises, bourse, classements (voir ville-finance.js)
      case "biz-liste": case "biz-creer": case "biz-ameliorer": case "biz-encaisser": case "biz-fermer": case "bourse-liste": case "bourse-essai-krach": case "bourse-acheter": case "bourse-vendre": case "classement":
        return this.actionFinance(ws, moi, m, maintenant);
      // -------- boutiques des joueurs, associes, studios et Store (voir ville-commerce.js)
      case "galerie": case "boutique-voir": case "boutique-prix": case "boutique-stocker": case "boutique-retirer": case "boutique-acheter": case "boutique-revendre":
      case "assoc-inviter": case "assoc-reponse": case "assoc-quitter": case "app-creer": case "app-publier": case "app-ameliorer": case "store-liste": case "store-installer": case "app-utiliser":
        return this.actionCommerce(ws, moi, m, maintenant);
      // -------- amendes, chocs, garage (voir ville-garage.js)
      case "amende": case "voiture-choc": case "voiture-reparer": case "perso-acheter": case "perso-de":
        return this.actionGarage(ws, moi, m, maintenant);
      // -------- prendre un passager (voir ville-passagers.js)
      case "passager-inviter": case "passager-reponse": case "passager-descendre": case "passager-fin": case "passager-monter": case "passager-verrou": case "passager-ejecter":
        return this.actionPassager(ws, moi, m);
      // -------- Electro Plus, le chariot et la livraison a la maison (voir ville-boutiques.js)
      case "electro-telephone": case "electro-appareil": case "telephone-choisir": case "telephone-vendre": case "chariot-payer": case "colis-deposer":
        return this.actionBoutique(ws, moi, m, maintenant);
      // -------- les animaux de compagnie (voir ville-animaux.js)
      case "animal-adopter": case "animal-acheter": case "animal-renommer": case "animal-soigner": case "animal-soin": case "animal-mode":
        return this.actionAnimal(ws, moi, m, maintenant);
      case "maison": return this.envoyerMaison(ws, m.id);
      case "maisons": return this.envoyer(ws, { t: "parcelles", parcelles: this.parcelles || {} });
      case "maison-action": return this.actionMaison(ws, moi, m.id, Number(m.meuble), m);
      case "maison-inviter": case "maison-retirer-invite": case "maison-quitter": return this.invitesMaison(ws, moi, m);
      case "stock-acheter": return this.stockAcheter(ws, moi, m);
      case "maison-finie": return this.maisonFinie(ws, moi, m);
      case "porte": {
        const pid = m.pid && this.possede?.(moi.id, String(m.pid)) ? String(m.pid) : v.parcelle;
        const p = pid && this.parcelles?.[pid];
        if (!p || p.id !== moi.id) return;
        p.fermee = Boolean(m.fermee);
        await this.ctx.storage.put("parcelles", this.parcelles);
        return this.diffuserPres(moi.x, moi.z, 120, { t: "parcelles", parcelles: this.parcelles });
      }
      case "clans": return this.envoyer(ws, { t: "clans", clans: this.vueClans() });
      // l'admin recompense (concours, evenement) : de l'argent du jeu pour un membre connecte
      case "admin-argent": {
        if (moi.role !== "admin") return refus("Réservé à l’admin.");
        const a = Number(m.a);
        const montant = Math.floor(borne(m.montant, -1e6, 1e6));
        if (!this.etats.get(a) || !montant) return;
        // une recompense de l'admin sort de SON compte (une amende, elle, y rentre)
        const va = await this.chargerVie(a);
        const retire = montant > 0 ? montant : -Math.min(va.argent, -montant);
        if (montant > 0 && !this.payer(ws, moi.id, montant, "cette récompense")) return;
        va.argent = Math.max(0, va.argent + montant);
        if (montant < 0) { v.argent += -retire; this.garderVie(moi.id); this.envoyerVie(moi.id); }
        this.garderVie(a);
        this.envoyerA(a, { t: "gain", argent: montant, xp: 0, quoi: "👑 De la part de l’administrateur" });
        this.envoyerVie(a);
        return this.envoyer(ws, { t: "achat", texte: `👑 ${Vie.francs(montant)} pour ${this.etats.get(a).nom}`, prix: 0 });
      }
      default:
    }
    void lieuIci;
  };

  // Le vehicule affiche (code d'activite) doit etre a soi : velo (27), voitures de la ville (28 a 32), moto en ville (22), et tout le
  // catalogue (41 et plus : voir lib/jeux/vehicules-luxe.js). Un navigateur triche depuis la console ? Les autres le voient a pied.
  P.codePermis = function (moi, a) {
    const COD = Vie.TYPE_DE_CODE;
    if (!COD[a] || moi.role === "admin") return a;
    if (a === 22 && !V.dansZone(moi.x, moi.z)) return a;                 // la moto du circuit de la villa
    if (moi.volant === COD[a]) return a;                                   // une voiture prise dans la rue (vol, ou la sienne garee)
    if (moi.loue && moi.loue.fin > Date.now() && COD[a] === moi.loue.type) return a;      // une monture louee (cheval, quad : lib/jeux/chevaux.js)
    const v = this.vieDe(moi.id);
    if (a === 27 && (moi.location > Date.now() || this.epreuves?.velo?.joueurs.some((j) => j.id === moi.id))) return a;
    return this.vehiculesPour(moi.id).includes(COD[a]) ? a : 0;
  };

  P.consommer = function (id, art, cle) {
    this.ajouterBesoins(id, art);
    // manger ASSIS a une table (activite « assis ») : on profite mieux de son repas
    if (art.faim && this.etats.get(id)?.a === 2) this.ajouterBesoins(id, { loisirs: 6, social: 2, faim: Math.round(art.faim * 0.2) });
    const v = this.vieDe(id);
    if (art.alcool && v) v.ivresse = { v: ivresseDe(v) + art.alcool, t: Date.now() };
    this.objectif(id, "manger");
    void cle;
    this.garderVie(id);
  };

  // reviser a deux (ou plus) a la bibliotheque : les amis presents deviennent « potes faneurs »
  P.reviserEnsemble = function (moi, maintenant) {
    const v = this.vieDe(moi.id);
    for (const e of this.etats.values()) {
      if (e.id === moi.id || !v.amis[e.id] || (e.x - moi.x) ** 2 + (e.z - moi.z) ** 2 > 225) continue;
      if (!e.quizT || maintenant - e.quizT > 120000) continue;
      const k = cleLien(moi.id, e.id);
      const lien = this.liens.get(k) || { points: 0, faneur: 0, t: 0 };
      if (maintenant - (lien.tf || 0) < 30000) continue;
      lien.tf = maintenant;
      lien.faneur++;
      lien.points += 2;
      this.liens.set(k, lien);
      this.ctx.storage.put(`lien:${k}`, lien).catch(() => {});
      if (lien.faneur === Vie.POTE_FANEUR_MIN) for (const [a, b] of [[moi, e], [e, moi]]) this.envoyerA(a.id, { t: "amitie", nom: b.nom, niveau: "Pote faneur 📚", emoji: "📚" });
    }
    moi.quizT = maintenant;
  };

  // ------------------------------------------------------------------ amis
  P.demandeAmi = async function (ws, moi, a) {
    const autre = this.etats.get(a);
    const v = this.vieDe(moi.id);
    if (!autre || a === moi.id) return;
    if (v.amis[a]) return this.envoyer(ws, { t: "erreur", message: "Vous êtes déjà amis." });
    const va = await this.chargerVie(a);
    if (va.bloques.includes(moi.id)) return this.envoyer(ws, { t: "erreur", message: "Cette personne n’accepte pas de demandes de votre part." });
    if (Object.keys(v.amis).length >= 100) return this.envoyer(ws, { t: "erreur", message: "100 amis au plus." });
    this.demandesAmis = this.demandesAmis || new Map();
    this.demandesAmis.set(`${moi.id}>${a}`, Date.now());
    this.envoyerA(a, { t: "ami-demande", de: moi.id, nom: moi.nom });
    this.envoyer(ws, { t: "achat", texte: `Demande d’ami envoyée à ${autre.nom}.`, prix: 0 });
  };

  P.reponseAmi = async function (ws, moi, a, oui) {
    const cle = `${a}>${moi.id}`;
    const quand = this.demandesAmis?.get(cle);
    this.demandesAmis?.delete(cle);
    if (!quand || Date.now() - quand > 5 * 60000) return;
    const autre = this.etats.get(a);
    if (!oui) return this.envoyerA(a, { t: "erreur", message: `${moi.nom} a refusé votre demande d’ami.` });
    const v = this.vieDe(moi.id);
    const va = await this.chargerVie(a);
    v.amis[a] = { nom: autre?.nom || "Membre", depuis: Date.now() };
    va.amis[moi.id] = { nom: moi.nom, depuis: Date.now() };
    const k = cleLien(moi.id, a);
    if (!this.liens.has(k)) this.liens.set(k, (await this.ctx.storage.get(`lien:${k}`)) || { points: 0, faneur: 0, t: 0 });
    this.garderVie(moi.id);
    this.garderVie(a);
    this.objectif(moi.id, "ami");
    this.objectif(a, "ami");
    this.envoyerA(a, { t: "amitie", nom: moi.nom, niveau: "Ami", emoji: "🤝" });
    this.envoyer(ws, { t: "amitie", nom: autre?.nom || "", niveau: "Ami", emoji: "🤝" });
    this.envoyerVie(moi.id);
    this.envoyerVie(a);
  };

  P.retirerAmi = async function (ws, moi, a) {
    const v = this.vieDe(moi.id);
    if (!v.amis[a]) return;
    delete v.amis[a];
    if (v.meilleur?.id === a) v.meilleur = null;
    const va = await this.chargerVie(a);
    delete va.amis[moi.id];
    if (va.meilleur?.id === moi.id) va.meilleur = null;
    this.garderVie(moi.id);
    this.garderVie(a);
    this.envoyerVie(moi.id);
    this.envoyerVie(a);
    this.apresRetraitAmi?.(moi.id, a);        // meilleur ami et couple tombent aussi (ville-relations.js)
  };

  P.choisirMeilleur = function (ws, moi, a) {
    const v = this.vieDe(moi.id);
    if (!v.amis[a]) return;
    const lien = this.liens.get(cleLien(moi.id, a));
    if (!lien || lien.points < Vie.MEILLEUR_POTE_MIN) return this.envoyer(ws, { t: "erreur", message: `Passez encore du temps ensemble : il faut ${Vie.MEILLEUR_POTE_MIN} points d’amitié (vous en avez ${lien?.points || 0}).` });
    v.meilleur = { id: a, nom: v.amis[a].nom };
    this.garderVie(moi.id);
    this.objectif(moi.id, "meilleur");
    this.envoyerA(a, { t: "amitie", nom: moi.nom, niveau: "t’a choisi comme meilleur pote 💛", emoji: "💛" });
    this.envoyerVie(moi.id);
  };

  // Bloquer : la personne ne peut plus nous ecrire, nous appeler, nous inviter, nous demander quoi que ce soit, et
  // ses messages de la discussion ne nous parviennent plus. On ne bloque jamais l'administrateur.
  P.bloquer = async function (ws, moi, a, oui) {
    const v = this.vieDe(moi.id);
    if (!Number.isInteger(a) || a === moi.id) return;
    const autre = this.etats.get(a);
    if (oui) {
      if (autre?.role === "admin" || this.admins?.has(a)) return this.envoyer(ws, { t: "erreur", message: "On ne peut pas bloquer l’administrateur de la ville." });
      if (!v.bloques.includes(a)) v.bloques.push(a);
      if (v.bloques.length > 200) v.bloques.shift();
    } else v.bloques = v.bloques.filter((x) => x !== a);
    if (oui) await this.apresRetraitAmi?.(moi.id, a);          // bloquer rompt aussi meilleur ami / couple
    this.garderVie(moi.id);
    this.envoyer(ws, { t: "achat", texte: oui ? `${autre?.nom || "Cette personne"} est bloqué(e) : vous ne recevez plus rien de sa part.` : "Débloqué(e).", prix: 0 });
    this.envoyerVie(moi.id);
  };

  // a bloque b ? (l'admin n'est jamais bloque)
  P.bloque = function (a, b) {
    const e = this.etats.get(b);
    if (e?.role === "admin") return false;
    return Boolean(this.vieDe(a)?.bloques.includes(b));
  };

  // ------------------------------------------------------------------ les maisons (bloc par bloc)
  P.reclamerParcelle = async function (ws, moi, pid) {
    const p = this.pv.parcelle(pid);
    const v = this.vieDe(moi.id);
    if (!p) return;
    if (p.speciale) return this.envoyer(ws, { t: "erreur", message: V.raisonParcelleFermee(p) });
    if ((v.parcelles || []).length >= I.MAX_MAISONS) return this.envoyer(ws, { t: "erreur", message: `Vous avez déjà ${I.MAX_MAISONS} maisons : le maximum. Revendez-en une (appli Banque ou Immobilier).` });
    if (this.parcelles[pid]) return this.envoyer(ws, { t: "erreur", message: "Cette parcelle est déjà prise." });
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    if (l.x < p.x0 - 4 || l.x > p.x1 + 4 || l.z < p.z0 - 4 || l.z > p.z1 + 4) return this.envoyer(ws, { t: "erreur", message: "Placez-vous sur la parcelle." });
    if (v.location) return this.envoyer(ws, { t: "erreur", message: "Vous louez déjà une maison : rendez d’abord les clés (appli Immobilier)." });
    // la parcelle s'achete a la ville (a PYO) ; 3 au plus par joueur
    if (!this.payerVille(ws, moi.id, prixParcelle(p), "cette parcelle")) return;
    this.parcelles[pid] = { id: moi.id, nom: moi.nom, fermee: false };
    this.ajouterBien(v, pid);
    await this.ctx.storage.put("parcelles", this.parcelles);
    this.garderVie(moi.id);
    this.objectif(moi.id, "parcelle");
    this.diffuserPres(moi.x, moi.z, 150, { t: "parcelles", parcelles: this.parcelles });
    this.envoyerVie(moi.id);
  };

  // Acheter une maison toute prete (deuxieme option, a cote de « construire soi-meme ») : sur une parcelle libre, pour qui n'a
  // pas encore de parcelle. On paie, la maison est posee meublee et terminee (rendu reel) ; on peut ensuite la modifier
  // en reprenant la construction, comme n'importe quelle maison.
  P.acheterMaison = async function (ws, moi, m) {
    const erreur = (message) => this.envoyer(ws, { t: "erreur", message });
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    // achat a distance (appli Immobilier) : sa parcelle encore vide, sinon la premiere parcelle libre du quartier choisi
    const aDistance = Boolean(m.aDistance);
    let pid = String(m.id || "");
    if (aDistance && !pid) {
      const vide = m.pid && this.possede(moi.id, String(m.pid)) ? String(m.pid) : "";
      if (vide) pid = vide;
      else {
        const libre = this.pv.PARCELLES.find((x) => x.quartier === String(m.quartier || "") && !x.speciale && !this.parcelles[x.id]);
        if (!libre) return erreur("Plus de parcelle libre dans ce quartier : choisissez-en un autre.");
        pid = libre.id;
      }
    }
    const p = this.pv.parcelle(pid);
    const modele = maisonPrete(String(m.modele || ""));
    if (!p || !modele || !v) return;
    if (p.speciale) return erreur(V.raisonParcelleFermee(p));
    // soit une parcelle libre (si l'on n'en a pas), soit SA parcelle encore vide
    const sienneVide = this.possede(moi.id, pid) && this.parcelles[pid]?.id === moi.id && !(await this.blocsDe(pid)).size;
    if (!sienneVide) {
      if ((v.parcelles || []).length >= I.MAX_MAISONS) return erreur(`Vous avez déjà ${I.MAX_MAISONS} maisons : le maximum. Revendez-en une d’abord.`);
      if (this.parcelles[pid]) return erreur("Cette parcelle est déjà prise.");
    }
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    if (!aDistance && (l.x < p.x0 - 6 || l.x > p.x1 + 6 || l.z < p.z0 - 6 || l.z > p.z1 + 6)) return erreur("Placez-vous devant la parcelle pour acheter.");
    if (!sienneVide && v.location) return erreur("Vous louez déjà une maison : rendez d’abord les clés (appli Immobilier).");
    // une parcelle libre se paie en plus de la maison
    const prix = modele.prix + (sienneVide ? 0 : prixParcelle(p));
    if (!this.payerVille(ws, moi.id, prix, `${modele.nom}${sienneVide ? "" : " et sa parcelle"}`)) return;
    this.parcelles[pid] = { id: moi.id, nom: moi.nom, fermee: false, fini: true, achetee: modele.id };
    this.ajouterBien(v, pid);
    const blocs = await this.blocsDe(pid);
    blocs.clear();
    for (const [x, y, z, t] of modele.blocs()) blocs.set(`${x},${y},${z}`, t);
    this.garderMaison(pid);
    await this.ctx.storage.put("parcelles", this.parcelles);
    this.garderVie(moi.id);
    this.objectif(moi.id, "parcelle");
    this.envoyer(ws, { t: "achat", texte: `${modele.emoji} ${modele.nom} : les clés sont à vous !${aDistance ? ` Parcelle ${pid} (${p.quartier}) : prenez un taxi pour y aller.` : ""}`, prix });
    const centre = V.versMonde((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
    this.diffuserPres(centre.x, centre.z, 150, { t: "parcelles", parcelles: this.parcelles });
    if (aDistance) this.envoyer(ws, { t: "parcelles", parcelles: this.parcelles });
    this.envoyerMaison(ws, pid);
    this.envoyerVie(moi.id);
  };

  // La villa du Président : la parcelle « pyo » revient au premier administrateur qui entre ; sa grande maison est deja
  // construite (terminee : rendu reel). Elle ne se refait pas si elle existe.
  P.assurerVillaPresident = async function (moi) {
    if (moi.role !== "admin") return;
    this.parcelles = this.parcelles || {};
    if (this.parcelles.pyo) return;
    this.parcelles.pyo = { id: moi.id, nom: moi.nom, fermee: false, fini: true, president: true };
    const blocs = await this.blocsDe("pyo");
    if (!blocs.size) {
      for (const [x, y, z, t] of blocsVillaPresident()) blocs.set(`${x},${y},${z}`, t);
      this.garderMaison("pyo");
    }
    await this.ctx.storage.put("parcelles", this.parcelles);
    this.diffuser({ t: "parcelles", parcelles: this.parcelles });
  };

  P.blocsDe = async function (pid) {
    this.maisons = this.maisons || new Map();
    if (!this.maisons.has(pid)) {
      const brut = await this.ctx.storage.get(`maison:${pid}`);
      this.maisons.set(pid, new Map(Array.isArray(brut) ? brut.map(([x, y, z, t]) => [`${x},${y},${z}`, t]) : []));
    }
    return this.maisons.get(pid);
  };

  P.envoyerMaison = async function (ws, pid) {
    if (!this.pv.parcelle(pid)) return;
    const b = await this.blocsDe(pid);
    this.envoyer(ws, { t: "maison", id: pid, blocs: [...b].map(([k, t]) => [...k.split(",").map(Number), t]) });
  };

  P.garderMaison = function (pid) {
    this.maisonsAGarder = this.maisonsAGarder || new Set();
    this.maisonsAGarder.add(pid);
    if (this.minuteurMaisons) return;
    this.minuteurMaisons = setTimeout(async () => {
      this.minuteurMaisons = null;
      const lot = {};
      for (const id of this.maisonsAGarder) lot[`maison:${id}`] = [...this.maisons.get(id)].map(([k, t]) => [...k.split(",").map(Number), t]);
      this.maisonsAGarder.clear();
      try { await this.ctx.storage.put(lot); } catch (e) { console.error("maison non gardee", e?.message); }
    }, 3000);
  };

  // Poser ou retirer des blocs : [[x, y, z, type]] (type 0 = retirer). Coordonnees dans la parcelle (0..11, 0..13).
  // Facon Minecraft : on ACHETE d'abord une quantite de materiaux (« stock-acheter »), chaque bloc pose en consomme un,
  // et chaque bloc retire revient dans le stock (le nombre est restaure). Le proprietaire seul construit, et pas une
  // maison terminee (il faut d'abord reprendre la construction).
  P.actionBlocs = async function (ws, moi, m) {
    await this.chargerConjoint?.(moi.id);
    const v = this.vieDe(moi.id);
    const pid = String(m.id || "");
    const p = this.pv.parcelle(pid);
    const proprio = this.parcelles?.[pid];
    if (!p || !proprio || (!this.peutSurMaison(moi.id, proprio.id) && moi.role !== "admin")) return this.envoyer(ws, { t: "erreur", message: "On ne construit que sur sa parcelle." });
    if (proprio.fini) return this.envoyer(ws, { t: "erreur", message: "Votre maison est terminée : « Reprendre la construction » pour la modifier." });
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    if (l.x < p.x0 - 14 || l.x > p.x1 + 14 || l.z < p.z0 - 14 || l.z > p.z1 + 14) return this.envoyer(ws, { t: "erreur", message: "Approchez-vous de votre parcelle pour construire." });
    const liste = Array.isArray(m.blocs) ? m.blocs.slice(0, 600) : [];
    const blocs = await this.blocsDe(pid);
    const admin = moi.role === "admin";
    // un conjoint qui construit pose avec SES materiaux, mais ce qu'il retire revient au PROPRIETAIRE (jamais de vol de blocs)
    const vp = proprio.id === moi.id || moi.role === "admin" ? v : (this.vieDe(proprio.id) || v);
    const stock = v.stock;
    const stockRendu = vp.stock;
    const faits = [];
    let manque = 0;
    for (const b of liste) {
      if (!Array.isArray(b) || b.length < 4) continue;
      const [x, y, z, t] = b.map((n) => Math.floor(Number(n)));
      if (!(x >= 0 && x < V.COTE_PARCELLE && z >= 0 && z < V.COTE_PARCELLE && y >= 0 && y < V.HAUTEUR_MAX)) continue;
      const k = `${x},${y},${z}`;
      const avant = blocs.get(k) || 0;
      if (t === 0) {
        // casser : le bloc revient dans le stock
        if (!avant) continue;
        blocs.delete(k);
        const ca = Vie.baseDe(avant) || avant;
        stockRendu[ca] = Math.min(Vie.STOCK_MAX, (stockRendu[ca] || 0) + 1);
        faits.push([x, y, z, 0]);
      } else {
        const cle = Vie.baseDe(t);                                 // la cle du stock : le bloc, le meuble ou la BASE d'une piece (le sens ne coute rien de plus)
        if (!cle) continue;
        if (avant === t || (!avant && blocs.size >= MAX_BLOCS)) continue;
        // une porte a 2 m de haut : la case du dessus doit rester libre (et on ne pose rien sous un battant)
        if (Vie.pieceDe(t)?.def.haut > 1 && (y + 1 >= V.HAUTEUR_MAX || blocs.get(`${x},${y + 1},${z}`))) continue;
        if (Vie.pieceDe(blocs.get(`${x},${y - 1},${z}`))?.def.haut > 1) continue;
        if (!admin && !(stock[cle] > 0)) { manque++; continue; }
        if (!admin) stock[cle]--;
        if (avant) { const ca = Vie.baseDe(avant); if (ca) stockRendu[ca] = Math.min(Vie.STOCK_MAX, (stockRendu[ca] || 0) + 1); }
        blocs.set(k, t);
        faits.push([x, y, z, t]);
      }
    }
    for (const t of Object.keys(stock)) if (!(stock[t] > 0)) delete stock[t];
    if (vp !== v) { for (const t of Object.keys(stockRendu)) if (!(stockRendu[t] > 0)) delete stockRendu[t]; this.garderVie(proprio.id); }
    if (manque) this.envoyer(ws, { t: "erreur", message: `Il vous manque des matériaux (${manque} blocs) : achetez-les à la boutique de matériaux.` });
    if (!faits.length) return this.envoyerVie(moi.id);
    this.garderVie(moi.id);
    this.garderMaison(pid);
    const poses = faits.filter((f) => f[3]).length;
    if (poses) {
      this.compter(moi.id, "blocs", poses);
      if ((v.compteurs.blocs || 0) >= 10) this.objectif(moi.id, "bloc10");
      if (faits.some((f) => Vie.MEUBLES[f[3]])) this.objectif(moi.id, "meuble");
    }
    this.diffuserPres(moi.x, moi.z, 160, { t: "blocs", id: pid, blocs: faits });
    this.envoyerVie(moi.id);
  };

  // La boutique de materiaux : on paie une quantite (prix unitaire x quantite), elle rejoint le stock.
  P.stockAcheter = function (ws, moi, m) {
    const v = this.vieDe(moi.id);
    const t = Math.floor(Number(m.type));
    const n = Math.floor(Number(m.n));
    // on n'achete que la BASE d'une piece (60-65) : un type deja tourne (160...) n'est pas un article de la boutique
    if (!v || !Vie.defDe(t) || Vie.baseDe(t) !== t || !(n >= 1)) return;
    const quantite = Math.min(n, Vie.STOCK_MAX - (v.stock[t] || 0));
    if (quantite < 1) return this.envoyer(ws, { t: "erreur", message: `Stock plein pour ce matériau (${Vie.STOCK_MAX} au plus).` });
    const nom = Vie.defDe(t).nom;
    if (!this.payerVille(ws, moi.id, Vie.prixBloc(t) * quantite, `${quantite} × ${nom}`)) return;
    v.stock[t] = (v.stock[t] || 0) + quantite;
    this.garderVie(moi.id);
    this.envoyer(ws, { t: "achat", texte: `📦 ${quantite} × ${nom} ajoutés à votre stock`, prix: Vie.prixBloc(t) * quantite });
    this.envoyerVie(moi.id);
  };

  // Terminer sa maison : le rendu devient « reel » pour tout le monde (materiaux, ombres douces, vitres) ; on peut reprendre.
  P.maisonFinie = async function (ws, moi, m) {
    const pid = String(m.id || "");
    const proprio = this.parcelles?.[pid];
    if (!proprio || (!this.peutSurMaison(moi.id, proprio.id) && moi.role !== "admin")) return this.envoyer(ws, { t: "erreur", message: "Ce n’est pas votre maison." });
    proprio.fini = Boolean(m.fini);
    await this.ctx.storage.put("parcelles", this.parcelles);
    this.diffuserPres(moi.x, moi.z, 200, { t: "parcelles", parcelles: this.parcelles }, [moi.id]);
    this.envoyer(ws, { t: "parcelles", parcelles: this.parcelles });
  };

  // un meuble de sa maison (a moins de 3 m) : dormir, se doucher, regarder la tele...
  // Y a-t-il un meuble de ce type pres de moi, dans la maison de la parcelle pid ? (3,2 m)
  P.meubleProche = function (moi, pid, type) { return this.meublePlusProche(moi, pid, type) !== null; };
  // la case (« x,y,z ») du meuble de ce type le plus proche de `moi` (a moins de 3,2 m), ou null
  P.meublePlusProche = function (moi, pid, type) {
    const p = pid && this.pv.parcelle(pid);
    const blocs = pid && this.maisons?.get(pid);
    if (!p || !blocs) return null;
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    let meilleur = null;
    let dmin = 3.2;
    for (const [k, t] of blocs) {
      if (t !== type) continue;
      const [x, , z] = k.split(",").map(Number);
      const d = Math.hypot(p.x0 + x + 0.5 - l.x, p.z0 + z + 0.5 - l.z);
      if (d < dmin) { dmin = d; meilleur = k; }
    }
    return meilleur;
  };
  // son propre meuble (le bureau d'etude sert aux revisions)
  P.aMeuble = function (moi, type) {
    return this.meubleProche(moi, this.vieDe(moi.id)?.parcelle, type);
  };

  // La vie dans la maison, facon Sims : dormir, se laver, ranger et manger ce qu'il y a au frigo, cuisiner, se detendre.
  // Chez soi (ou en admin) on peut tout faire ; chez les autres (maison ouverte) seulement s'asseoir, regarder la tele,
  // mettre la musique. Une maison FERMEE (verrou du proprietaire) n'est ouverte a personne d'autre.
  const COMMUN = ["tele", "canape", "sono", "clim"];
  const PAUSE_MAISON = { dormir: 25000, doucher: 20000, frigo: 1500, cuisiner: 12000 };
  P.actionMaison = async function (ws, moi, pid, type, m = {}) {
    const d = entree(Vie.MEUBLES, type);
    const v = this.vieDe(moi.id);
    const erreur = (message) => this.envoyer(ws, { t: "erreur", message });
    const prop = this.pv.parcelle(pid) && this.parcelles?.[pid];
    if (!d?.action || !prop) return;
    const chezSoi = prop.id === moi.id || prop.locataire?.id === moi.id || moi.role === "admin" || this.peutSurMaison(moi.id, prop.id);      // le locataire est chez lui
    const invite = Boolean(prop.invites?.some((i) => i.id === moi.id));      // invite a vivre ici : meubles de vie et porte, comme chez soi (mais pas construire, vendre ni fermer)
    if (prop.fermee && !chezSoi && !invite) return erreur("🔒 Cette maison est fermée à clé.");
    if (!chezSoi && !invite && !COMMUN.includes(d.action)) return erreur(`Chez ${prop.nom}, on ne touche qu’au canapé, à la télé et à la sono (ou demandez à être invité).`);
    await this.blocsDe(pid);
    if (!this.meubleProche(moi, pid, type)) return erreur(`Approchez-vous : ${d.emoji} ${d.nom.toLowerCase()}.`);
    const maintenant = Date.now();
    moi.recharges = moi.recharges || {};
    const cle = `m${type}`;
    const pause = PAUSE_MAISON[d.action] ?? 8000;
    if (maintenant - (moi.recharges[cle] || 0) < pause) return erreur(`Un peu de patience (${Math.ceil(pause / 1000)} s entre deux fois).`);
    // un lit n'accueille que ses dormeurs : 1 (lit, natte), 2 (lit double). Le second qui s'y couche forme un duo (bonus a deux).
    let duo = null;
    let couchage = null;
    if (d.action === "dormir") {
      const lit = `${pid}|${this.meublePlusProche(moi, pid, type)}`;
      this.couchages = this.couchages || new Map();
      couchage = this.couchages.get(lit);
      if (!couchage) this.couchages.set(lit, couchage = new Map());
      for (const [i, c] of couchage) {
        const e = this.etats.get(i);
        if (c.fin <= maintenant || i === moi.id || !e || !this.meubleProche(e, pid, type)) couchage.delete(i);      // reveille, parti ou deconnecte
      }
      const capacite = d.double ? 2 : 1;
      if (couchage.size >= capacite) return erreur(d.double ? "🛏️ Le lit double est complet." : "🛏️ Ce lit est déjà occupé.");
      if (d.double && couchage.size === 1) duo = [...couchage.keys()][0];
    }
    const frigo = v.frigo;
    const vide = (k) => { if (!(frigo[k] > 0)) delete frigo[k]; };
    const sacMange = (k) => { v.inventaire[k]--; if (!v.inventaire[k]) delete v.inventaire[k]; };
    let texte = "";
    if (d.action === "frigo") {
      const art = String(m.article || "");
      if (m.sous === "ranger") {
        if (!(v.inventaire[art] > 0) || !Vie.NOURRITURE[art]) return erreur("Vous n’avez pas cela dans votre sac.");
        if (Object.values(frigo).reduce((a, n) => a + n, 0) >= 60) return erreur("Le frigo est plein (60 articles).");
        sacMange(art);
        frigo[art] = (frigo[art] || 0) + 1;
        texte = `🧊 ${Vie.NOURRITURE[art].nom} rangé(e) au frais`;
      } else if (m.sous === "manger") {
        if (!(frigo[art] > 0) || !Vie.NOURRITURE[art]) return erreur("Il n’y en a plus dans le frigo.");
        frigo[art]--; vide(art);
        this.consommer(moi.id, { ...Vie.NOURRITURE[art], faim: (Vie.NOURRITURE[art].faim || 0) + 6 }, art);   // frais : un peu meilleur
        texte = `${Vie.NOURRITURE[art].emoji} ${Vie.NOURRITURE[art].nom} bien frais : miam !`;
      } else return erreur("Ouvrez le frigo pour ranger ou prendre quelque chose.");
    } else if (d.action === "cuisiner") {
      // un vrai petit plat : jusqu'a 3 ingredients (frigo d'abord, puis le sac), cuits : bien plus nourrissants
      const choix = (Array.isArray(m.articles) ? m.articles : []).map(String).slice(0, 3);
      if (!choix.length) return erreur("Choisissez des ingrédients.");
      const effets = { faim: 0, energie: 0, loisirs: 0 };
      const utilises = [];
      const reste = { ...v.inventaire };
      for (const k of choix) {
        const A = Vie.NOURRITURE[k];
        if (!A?.faim) return erreur("On ne cuisine que de la nourriture.");
        const origine = frigo[k] > 0 ? "frigo" : reste[k] > 0 ? "sac" : null;
        if (!origine) return erreur(`Il vous manque : ${A.nom}.`);
        if (origine === "frigo") frigo[k]--; else reste[k]--;
        utilises.push([k, origine]);
        effets.faim += A.faim; effets.energie += A.energie || 0; effets.loisirs += A.loisirs || 0;
      }
      for (const [k, o] of utilises) if (o === "frigo") vide(k); else sacMange(k);
      const bonus = (1 + 0.25 * (utilises.length - 1)) * (this.bonusSims?.(moi.id, "cuisine") || 1);   // plus c'est varie (et mieux on cuisine), meilleur c'est
      this.ajouterBesoins(moi.id, { faim: Math.round(effets.faim * 1.3 * bonus), energie: effets.energie + 4, loisirs: effets.loisirs + 8 + utilises.length * 3 });
      this.compter(moi.id, "plats", 1);
      this.gagner(moi.id, { xp: 6 * utilises.length }, "👩🏾‍🍳 Bon plat fait maison");
      texte = `🍳 Un bon plat maison avec ${utilises.map(([k]) => Vie.NOURRITURE[k].nom.toLowerCase()).join(", ")} !`;
    } else {
      this.ajouterBesoins(moi.id, d);
      texte = `${d.emoji} ${{ dormir: "Bien dormi !", doucher: "Tout propre !", tele: "Bon programme !", canape: "Détente…", clim: "Au frais !", sono: "Ambiance !", etudier: "Révision", ordinateur: "Un peu de code, un peu de vidéos…", console: "Manette en main : quelle partie !", robotcuisine: "Le robot a préparé un bon plat !", robotmajordome: "Tout est rangé, tout est propre.", robotcompagnon: "Le robot compagnon vous tient compagnie.", drone: "Des images de drone de toute beauté !", domotique: "La maison s’adapte à vous." }[d.action] || d.nom}`;
    }
    if (couchage) {
      couchage.set(moi.id, { fin: maintenant + Vie.COUCHAGE_MS, duo: Boolean(duo) });
      if (duo) {
        const autre = couchage.get(duo);
        const nomAutre = this.etats.get(duo)?.nom || "votre moitié";
        this.ajouterBesoins(moi.id, Vie.BONUS_A_DEUX);
        texte = `${d.emoji} Dormir à deux avec ${nomAutre} : bonus de couple (énergie, social, loisirs) !`;
        if (autre && !autre.duo) {
          autre.duo = true;
          this.ajouterBesoins(duo, Vie.BONUS_A_DEUX);
          this.garderVie(duo);
          this.envoyerA(duo, { t: "achat", texte: `${d.emoji} ${moi.nom} vous rejoint dans le lit : bonus à deux !`, prix: 0 });
          this.envoyerVie(duo);
        }
      }
    }
    moi.recharges[cle] = maintenant;
    this.garderVie(moi.id);
    this.envoyer(ws, { t: "achat", texte, prix: 0 });
    this.envoyerVie(moi.id);
    this.envoyer(ws, { t: "maison-ok", meuble: type, action: d.action });
  };

  // Inviter quelqu'un a vivre chez soi (facon Sims) : ses meubles de vie (lit, douche, frigo...) et sa porte, sans pouvoir construire,
  // vendre, louer ni fermer. Seul celui qui habite la maison (proprietaire ou locataire) invite et retire ; l'invite peut partir quand il veut.
  P.invitesMaison = async function (ws, moi, m) {
    const erreur = (message) => this.envoyer(ws, { t: "erreur", message });
    const v = this.vieDe(moi.id);
    const action = String(m.action);
    if (!v) return;
    if (action === "maison-quitter") {
      const pid = String(m.id || "");
      const p = this.parcelles?.[pid];
      if (!p?.invites?.some((i) => i.id === moi.id)) return erreur("Vous n’êtes pas invité(e) dans cette maison.");
      p.invites = p.invites.filter((i) => i.id !== moi.id);
      await this.ctx.storage.put("parcelles", this.parcelles);
      this.envoyer(ws, { t: "achat", texte: `🚪 Vous avez quitté la maison de ${p.nom}`, prix: 0 });
      return this.envoyer(ws, { t: "parcelles", parcelles: this.parcelles });
    }
    const pid = v.parcelle || (v.location && this.parcelles?.[v.location]?.locataire?.id === moi.id ? v.location : null);
    const p = pid && this.parcelles?.[pid];
    if (!p || !this.habite(pid, moi.id)) return erreur("Vous n’avez pas de maison où inviter.");
    const cible = Math.floor(Number(m.cible));
    if (action === "maison-retirer-invite") {
      if (!p.invites?.some((i) => i.id === cible)) return erreur("Cette personne n’est pas invitée.");
      p.invites = p.invites.filter((i) => i.id !== cible);
    } else {
      const e = this.etats.get(cible);
      if (!e || cible === moi.id) return erreur("Choisissez un joueur connecté.");
      if (this.bloque(cible, moi.id) || this.bloque(moi.id, cible)) return erreur("Vous ne pouvez pas inviter cette personne.");
      if (cible === p.id || cible === p.locataire?.id) return erreur("Cette personne habite déjà ici.");
      p.invites = Array.isArray(p.invites) ? p.invites : [];
      if (p.invites.some((i) => i.id === cible)) return erreur("Cette personne est déjà invitée.");
      if (p.invites.length >= Vie.MAISON_INVITES_MAX) return erreur(`Au plus ${Vie.MAISON_INVITES_MAX} invités par maison.`);
      p.invites.push({ id: cible, nom: e.nom, depuis: Date.now() });
      this.courrierSimple?.(cible, "🏠 Invitation à la maison", `${moi.nom} vous invite à vivre chez lui/elle : lit, douche, frigo, canapé… et la porte restent ouverts pour vous. Vous pouvez partir quand vous voulez.`);
      this.envoyerA(cible, { t: "achat", texte: `🏠 ${moi.nom} vous invite chez lui/elle !`, prix: 0 });
    }
    await this.ctx.storage.put("parcelles", this.parcelles);
    this.envoyer(ws, { t: "achat", texte: action === "maison-inviter" ? "🏠 Invitation envoyée" : "🚪 Invité retiré", prix: 0 });
    this.diffuserPres(moi.x, moi.z, 200, { t: "parcelles", parcelles: this.parcelles });
    this.envoyer(ws, { t: "parcelles", parcelles: this.parcelles });
  };

  // ------------------------------------------------------------------ epreuves : natation et velo (a plusieurs)
  P.vueEpreuve = function (sorte) {
    const E = this.epreuves?.[sorte];
    if (!E) return null;
    return { sorte, phase: E.phase, joueurs: E.joueurs.map((j) => ({ id: j.id, nom: j.nom, place: j.place, fin: j.fin || 0, abandon: Boolean(j.abandon) })), finAttente: E.finAttente, t0: E.t0, ordre: E.ordre };
  };

  P.diffuserEpreuve = function (sorte, evt) {
    const E = this.epreuves?.[sorte];
    const vue = this.vueEpreuve(sorte);
    const L = this.pv.lieu(sorte === "natation" ? "piscine" : "hippodrome");
    const c = V.versMonde((L.x0 + L.x1) / 2, (L.z0 + L.z1) / 2);
    this.diffuserPres(c.x, c.z, 120, { t: "epreuve", sorte, e: vue, evt }, E?.joueurs.map((j) => j.id) || []);
  };

  P.actionEpreuve = async function (ws, moi, m, maintenant) {
    const sorte = m.sorte === "velo" ? "velo" : "natation";
    this.epreuves = this.epreuves || {};
    let E = this.epreuves[sorte];
    if (E && (E.phase === "fini" || maintenant - (E.t0 || maintenant) > EPREUVE.duree + 60000)) E = this.epreuves[sorte] = null;
    // la minuterie du depart a pu se perdre (l'objet s'est endormi pendant l'attente) : on rattrape
    if (E && E.phase === "attente" && maintenant > E.finAttente + 1500) { this.departEpreuve(sorte); E = this.epreuves[sorte]; }
    if (m.action === "etat") return;                                      // un signe de vie du navigateur, rien d'autre
    const L = this.pv.lieu(sorte === "natation" ? "piscine" : "hippodrome");
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    const pres = l.x > L.x0 - 10 && l.x < L.x1 + 10 && l.z > L.z0 - 10 && l.z < L.z1 + 10;
    if (m.action === "rejoindre") {
      if (!pres) return this.envoyer(ws, { t: "erreur", message: "Approchez-vous du départ." });
      const v = this.vieDe(moi.id);
      if (v && v.besoins.energie < 8) return this.envoyer(ws, { t: "erreur", message: "Trop fatigué pour courir : reposez-vous ou mangez d’abord." });
      if (E && E.phase !== "attente") return this.envoyer(ws, { t: "erreur", message: "Une course est en cours : attendez la suivante." });
      if (!E) {
        E = this.epreuves[sorte] = { phase: "attente", joueurs: [], finAttente: maintenant + EPREUVE.attente, t0: 0, ordre: [] };
        setTimeout(() => this.departEpreuve(sorte), EPREUVE.attente);
      }
      if (E.joueurs.some((j) => j.id === moi.id)) return;
      if (E.joueurs.length >= (sorte === "natation" ? this.pv.BASSIN.couloirs : EPREUVE.max)) return this.envoyer(ws, { t: "erreur", message: "C’est complet pour cette course." });
      E.joueurs.push({ id: moi.id, nom: moi.nom, place: E.joueurs.length });
      this.diffuserEpreuve(sorte, { type: "inscrit", nom: moi.nom });
      return;
    }
    if (!E) return;
    const j = E.joueurs.find((x) => x.id === moi.id);
    if (!j) return;
    if (m.action === "quitter") {
      if (E.phase === "attente") E.joueurs = E.joueurs.filter((x) => x.id !== moi.id);
      else j.abandon = true;
      this.diffuserEpreuve(sorte, { type: "quitte", nom: moi.nom });
      return this.finEpreuveSiFini(sorte);
    }
    if (m.action === "fini" && E.phase === "course" && !j.fin && !j.abandon) {
      const temps = maintenant - E.t0;
      if (temps < TEMPS_MIN[sorte]) {
        j.abandon = true;
        this.envoyer(ws, { t: "erreur", message: "Temps impossible : course non validée." });
        return this.finEpreuveSiFini(sorte);
      }
      j.fin = temps;
      E.ordre.push(moi.id);
      const g = Vie.GAINS[sorte];
      const place = E.ordre.length;
      const multi = E.joueurs.length >= 2;
      const argent = multi && place === 1 ? g.victoire : multi && place <= 3 ? g.podium : g.finir;
      this.ajouterBesoins(moi.id, { energie: -15, faim: -8, loisirs: 15, hygiene: sorte === "natation" ? 30 : -10 });
      this.gagner(moi.id, { argent, xp: g.xp + (multi && place === 1 ? 60 : 0), compte: sorte, activite: true }, `${sorte === "natation" ? "Natation" : "Vélo"} : ${place}${place === 1 ? "er" : "e"}`);
      this.objectif(moi.id, "course");
      const v = this.vieDe(moi.id);
      if (v && (!v.records[sorte] || temps < v.records[sorte])) { v.records[sorte] = temps; this.garderVie(moi.id); }
      if (multi && place === 1) this.victoire(sorte, moi.id, E.joueurs.length);
      this.diffuserEpreuve(sorte, { type: "arrivee", nom: moi.nom, place, temps });
      return this.finEpreuveSiFini(sorte);
    }
  };

  P.departEpreuve = function (sorte) {
    const E = this.epreuves?.[sorte];
    if (!E || E.phase !== "attente") return;
    E.joueurs = E.joueurs.filter((j) => this.ctx.getWebSockets(String(j.id)).length);
    if (!E.joueurs.length) { this.epreuves[sorte] = null; return; }
    E.phase = "course";
    E.t0 = Date.now() + EPREUVE.feux;
    this.diffuserEpreuve(sorte, { type: "depart" });
    setTimeout(() => { if (this.epreuves?.[sorte] === E && E.phase === "course") { for (const j of E.joueurs) if (!j.fin) j.abandon = true; this.finEpreuveSiFini(sorte); } }, EPREUVE.feux + EPREUVE.duree);
  };

  P.finEpreuveSiFini = function (sorte) {
    const E = this.epreuves?.[sorte];
    if (!E || E.phase !== "course") { if (E && E.phase === "attente" && !E.joueurs.length) this.epreuves[sorte] = null; return; }
    if (E.joueurs.every((j) => j.fin || j.abandon)) {
      E.phase = "fini";
      this.diffuserEpreuve(sorte, { type: "fin" });
      this.epreuves[sorte] = null;
    }
  };

  P.quitterEpreuves = function (moi) {
    for (const sorte of ["natation", "velo"]) {
      const E = this.epreuves?.[sorte];
      const j = E?.joueurs.find((x) => x.id === moi.id);
      if (!j) continue;
      if (E.phase === "attente") E.joueurs = E.joueurs.filter((x) => x.id !== moi.id);
      else j.abandon = true;
      this.finEpreuveSiFini(sorte);
    }
    const C = this.concours;
    if (C?.joueurs instanceof Map && C.joueurs.has(moi.id)) C.joueurs.delete(moi.id);
  };

  // ------------------------------------------------------------------ le concours de maths (amphi A)
  // 10 questions de 15 s pour tous ceux qui sont dans l'amphi ; 100 points par bonne reponse + un bonus de vitesse.
  P.actionConcours = function (ws, moi, m, maintenant) {
    const A = this.pv.INSTITUT.amphi;
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    const dansAmphi = l.x > A.x0 - 8 && l.x < A.x1 + 2 && l.z > A.z0 - 2 && l.z < A.z1 + 2;
    // les minuteries du concours se perdent si l'objet s'endort : on rattrape les etapes en retard a chaque message
    this.rattraperConcours(maintenant);
    let C = this.concours;
    if (m.action === "etat") {
      // le navigateur donne signe de vie pendant le concours (l'objet ne s'endort pas) ; concours perdu : on le relance
      if (!C && dansAmphi) m = { action: "rejoindre" };
      else return this.envoyer(ws, { t: "concours", c: C && C.joueurs.has(moi.id) ? this.vueConcours() : null });
    }
    if (m.action === "rejoindre") {
      if (!dansAmphi) return this.envoyer(ws, { t: "erreur", message: "Le concours a lieu dans l’amphi A de l’Institut Horizon." });
      if (!C || C.phase === "fini") {
        C = this.concours = { phase: "attente", joueurs: new Map(), debut: maintenant + CONCOURS.attente, n: 0, q: null };
        setTimeout(() => this.questionConcours(), CONCOURS.attente);
      }
      if (!C.joueurs.has(moi.id)) C.joueurs.set(moi.id, { nom: moi.nom, points: 0, bonnes: 0 });
      return this.diffuserConcours({ type: "inscrit", nom: moi.nom });
    }
    if (m.action === "quitter" && C) { C.joueurs.delete(moi.id); return this.envoyer(ws, { t: "concours", c: null }); }
    if (m.action === "reponse" && C?.phase === "question" && C.q && C.joueurs.has(moi.id) && m.id === C.q.id) {
      if (C.reponses.has(moi.id)) return;
      C.reponses.set(moi.id, { choix: String(m.choix), t: maintenant });
      this.envoyer(ws, { t: "concours-recu" });
      if (C.reponses.size >= C.joueurs.size) { clearTimeout(C.minuteur); this.corrigerConcours(); }
    }
  };

  P.vueConcours = function () {
    const C = this.concours;
    if (!C) return null;
    return {
      phase: C.phase, n: C.n, total: CONCOURS.questions, debut: C.debut, fin: C.fin || 0,
      question: C.phase === "question" && C.q ? vueQuestion(C.q, C.q.id) : null,
      joueurs: [...C.joueurs].map(([id, j]) => ({ id, nom: j.nom, points: j.points, bonnes: j.bonnes })).sort((a, b) => b.points - a.points),
    };
  };

  P.diffuserConcours = function (evt) {
    const C = this.concours;
    const vue = this.vueConcours();
    const message = { t: "concours", c: vue, evt };
    const A = this.pv.INSTITUT.amphi;
    const c = V.versMonde((A.x0 + A.x1) / 2, (A.z0 + A.z1) / 2);
    this.diffuserPres(c.x, c.z, 40, message, C ? [...C.joueurs.keys()] : []);
  };

  P.rattraperConcours = function (t) {
    const C = this.concours;
    if (!C) return;
    if (C.phase === "attente" && t > C.debut + 1500) this.questionConcours();
    else if (C.phase === "question" && t > C.fin + 1500) this.corrigerConcours();
    else if (C.phase === "correction" && t > (C.fin || 0) + CONCOURS.pause + 2500) this.questionConcours();
  };

  P.questionConcours = function () {
    const C = this.concours;
    if (!C || C.phase === "question" || C.phase === "fini") return;      // (une minuterie en retard ne saute pas de question)
    for (const id of [...C.joueurs.keys()]) if (!this.ctx.getWebSockets(String(id)).length) C.joueurs.delete(id);
    if (!C.joueurs.size) { this.concours = null; return; }
    if (C.n >= CONCOURS.questions) return this.finConcours();
    C.n++;
    C.phase = "question";
    // les premieres questions sont des maths ; ensuite on melange avec l'informatique et le signal
    const matiere = C.n <= 6 ? "maths" : ["reseau", "algo", "signal", "maths"][C.n % 4];
    C.q = { ...question(matiere), id: `c${Date.now().toString(36)}` };
    C.reponses = new Map();
    C.t = Date.now();
    C.fin = C.t + CONCOURS.duree;
    this.diffuserConcours({ type: "question" });
    const id = C.q.id;
    C.minuteur = setTimeout(() => this.corrigerConcours(id), CONCOURS.duree);
  };

  P.corrigerConcours = function (id = null) {
    const C = this.concours;
    if (!C || C.phase !== "question" || (id && C.q?.id !== id)) return;
    C.phase = "correction";
    const bons = [];
    for (const [id, r] of C.reponses) {
      const j = C.joueurs.get(id);
      if (!j || r.choix !== C.q.reponse) continue;
      const vite = Math.max(0, 1 - (r.t - C.t) / CONCOURS.duree);
      j.points += 100 + Math.round(50 * vite);
      j.bonnes++;
      bons.push(j.nom);
      this.gagner(id, { argent: Vie.GAINS.maths.bonne, xp: Vie.GAINS.maths.xp, activite: true }, "Concours : bonne réponse");
    }
    const message = { t: "concours", c: this.vueConcours(), evt: { type: "correction", reponse: C.q.reponse, aide: C.q.aide || "", bons } };
    const A = this.pv.INSTITUT.amphi;
    const c = V.versMonde((A.x0 + A.x1) / 2, (A.z0 + A.z1) / 2);
    this.diffuserPres(c.x, c.z, 40, message, [...C.joueurs.keys()]);
    setTimeout(() => this.questionConcours(), CONCOURS.pause);
  };

  P.finConcours = function () {
    const C = this.concours;
    if (!C) return;
    C.phase = "fini";
    const classement = [...C.joueurs].sort((a, b) => b[1].points - a[1].points);
    const multi = classement.length >= 2;
    classement.forEach(([id, j], i) => {
      this.compter(id, "maths");
      if (multi && i === 0 && j.points > 0) { this.gagner(id, { argent: Vie.GAINS.maths.victoire, xp: 150, activite: true }, "🏆 Vainqueur du concours de maths"); this.victoire("maths", id, classement.length); }
      else if (multi && i < 3 && j.points > 0) this.gagner(id, { argent: Vie.GAINS.maths.podium, xp: 60, activite: true }, "Podium du concours de maths");
      this.ajouterBesoins(id, { energie: -6, loisirs: 8 });
    });
    this.diffuserConcours({ type: "fin" });
    this.concours = null;
  };

  // ------------------------------------------------------------------ le telephone : appels (WebRTC) et messages vocaux
  // Le serveur ne fait que passer les messages de signalisation (offre, reponse, candidats) entre deux membres
  // connectes qui ne se sont pas bloques. La voix passe en direct entre les deux navigateurs.
  P.actionTel = function (ws, moi, m) {
    const a = Number(m.a);
    const autre = this.etats.get(a);
    this.appelsTel = this.appelsTel || new Map();   // id -> { avec, depuis, decroche }
    const enLigne = autre && this.ctx.getWebSockets(String(a)).length;
    switch (m.type) {
      case "appel": {
        if (!enLigne) return this.envoyer(ws, { t: "tel", type: "absent", a });
        if (this.bloque(a, moi.id)) return this.envoyer(ws, { t: "tel", type: "refus", a, raison: "indisponible" });
        if (this.appelsTel.has(a)) return this.envoyer(ws, { t: "tel", type: "occupe", a });
        this.appelsTel.set(moi.id, { avec: a, depuis: Date.now(), decroche: false });
        this.appelsTel.set(a, { avec: moi.id, depuis: Date.now(), decroche: false });
        return this.envoyerA(a, { t: "tel", type: "sonne", de: moi.id, nom: moi.nom, couleur: moi.couleur });
      }
      case "decroche": {
        const c = this.appelsTel.get(moi.id);
        if (!c || c.avec !== a) return;
        c.decroche = true;
        const d = this.appelsTel.get(a);
        if (d) d.decroche = true;
        this.compter(a, "appel");
        this.compter(moi.id, "appel");
        this.ajouterBesoins(a, { social: 10 });
        this.ajouterBesoins(moi.id, { social: 10 });
        return this.envoyerA(a, { t: "tel", type: "decroche", de: moi.id, nom: moi.nom });
      }
      case "raccroche":
      case "refus": {
        const c = this.appelsTel.get(moi.id);
        if (c) { this.appelsTel.delete(moi.id); if (this.appelsTel.get(c.avec)?.avec === moi.id) this.appelsTel.delete(c.avec); }
        // (la salle peut s'etre endormie pendant l'appel : la memoire des appels est alors vide ; on previent quand meme l'autre,
        //  qui ne reagit que si c'est bien son correspondant — voir telephone.js)
        const autre = c?.avec ?? (Number.isInteger(a) && a !== moi.id && this.ctx.getWebSockets(String(a)).length ? a : null);
        if (autre) this.envoyerA(autre, { t: "tel", type: m.type, de: moi.id, nom: moi.nom });
        return;
      }
      case "signal": {
        // offre, reponse, candidats ICE : seulement entre deux membres en appel l'un avec l'autre
        const c = this.appelsTel.get(moi.id);
        if (!c || c.avec !== a) return;
        const d = m.donnees;
        if (!d || JSON.stringify(d).length > 12000) return;
        return this.envoyerA(a, { t: "tel", type: "signal", de: moi.id, donnees: d });
      }
      default:
    }
  };

  P.raccrocherTout = function (id) {
    const c = this.appelsTel?.get(id);
    if (!c) return;
    this.appelsTel.delete(id);
    if (this.appelsTel.get(c.avec)?.avec === id) this.appelsTel.delete(c.avec);
    this.envoyerA(c.avec, { t: "tel", type: "raccroche", de: id });
  };

  // un message vocal (talkie-walkie) : quand l'appel direct ne passe pas (reseaux trop fermes)
  P.actionVocal = function (ws, moi, m, maintenant) {
    const a = Number(m.a);
    const son = String(m.son || "");
    if (!this.etats.get(a) || !this.ctx.getWebSockets(String(a)).length) return this.envoyer(ws, { t: "erreur", message: "Cette personne n’est plus connectée." });
    if (this.bloque(a, moi.id)) return this.envoyer(ws, { t: "erreur", message: "Message non distribué." });
    // comme le texte (dit, mp, photo) : un joueur rendu muet par l'admin n'envoie plus de message vocal
    if (this.muets[moi.id] > maintenant) return this.envoyer(ws, { t: "erreur", message: "L’admin vous a rendu muet pour un moment." });
    if (son.length > 160000 || !/^[A-Za-z0-9+/=]+$/.test(son)) return;
    // ce doit etre du son (conteneur WebM, Ogg, MP4, WAV, MP3, FLAC), pas n'importe quels octets envoyes a quelqu'un d'autre
    if (!sonValide(son)) return this.envoyer(ws, { t: "erreur", message: "Message vocal illisible." });
    if (maintenant - (moi.vocal || 0) < 2500) return;
    moi.vocal = maintenant;
    const type = /^audio\/(webm|ogg|mp4|mpeg|wav|x-m4a|flac)(;\s*codecs=[\w.,-]+)?$/i.test(String(m.type || "")) ? String(m.type).slice(0, 40) : "audio/webm";      // (le type annonce est celui d'un son connu, jamais « text/html »)
    this.envoyerA(a, { t: "vocal", de: moi.id, nom: moi.nom, son, type, duree: borne(m.duree, 0, 20) });
    this.envoyer(ws, { t: "vocal-ok" });
  };

  // une photo du telephone, envoyee a un AMI en ligne (JPEG reduit, 60 000 caracteres au plus) : ni inconnus, ni personnes qui nous ont bloque
  P.actionPhoto = function (ws, moi, m, maintenant) {
    const a = Number(m.a);
    const img = String(m.img || "");
    const v = this.vieDe(moi.id);
    if (!Number.isInteger(a) || a === moi.id) return;
    if (!this.etats.get(a) || !this.ctx.getWebSockets(String(a)).length) return this.envoyer(ws, { t: "erreur", message: "Cette personne n’est plus connectée." });
    if (this.bloque(a, moi.id)) return this.envoyer(ws, { t: "erreur", message: "Photo non distribuée." });
    if (this.muets[moi.id] > maintenant) return this.envoyer(ws, { t: "erreur", message: "L’admin vous a rendu muet pour un moment." });
    if (moi.role !== "admin" && !(v?.amis && v.amis[a])) return this.envoyer(ws, { t: "erreur", message: "On n’envoie des photos qu’à ses amis : ajoutez-le d’abord en ami." });
    if (img.length > 60000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img)) return this.envoyer(ws, { t: "erreur", message: "Photo trop lourde ou illisible." });
    if (maintenant - (moi.photoEnvoyee || 0) < 3000) return this.envoyer(ws, { t: "erreur", message: "Doucement : une photo toutes les 3 secondes." });
    moi.photoEnvoyee = maintenant;
    this.envoyerA(a, { t: "photo", de: moi.id, nom: moi.nom, couleur: moi.couleur, img, quand: maintenant });
    this.envoyer(ws, { t: "photo-ok", a });
  };
}

// ------------------------------------------------------------------ outils
// les premiers octets d'un message vocal (base64) sont-ils ceux d'un fichier son ? (EBML/WebM, Ogg, MP4/M4A, WAV, MP3, FLAC)
function sonValide(b64) {
  let o;
  try { o = atob(b64.slice(0, 24)); } catch { return false; }
  const c = (i) => o.charCodeAt(i);
  return (c(0) === 0x1a && c(1) === 0x45 && c(2) === 0xdf && c(3) === 0xa3)
    || o.startsWith("OggS") || o.startsWith("RIFF") || o.startsWith("ID3") || o.startsWith("fLaC")
    || o.slice(4, 8) === "ftyp" || (c(0) === 0xff && (c(1) & 0xe0) === 0xe0);
}
function cleLien(a, b) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}
function ivresseDe(v) {
  const iv = v.ivresse || { v: 0, t: 0 };
  return Math.max(0, iv.v - ((Date.now() - (iv.t || 0)) / 60000) * Vie.IVRESSE_BAISSE);
}
function roundBesoins(b) {
  return Object.fromEntries(Object.entries(b).map(([k, x]) => [k, Math.round(x)]));
}
export { RAYON_ICI, ivresseDe, cleLien };
