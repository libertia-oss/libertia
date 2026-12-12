// Le MONDE d'un pays, cote serveur : les BIENS (maisons, immeubles, locaux commerciaux) qu'on achete ou qu'on loue avec l'argent du jeu, et le lien avec les
// entreprises (chaque entreprise du monde occupe un local reel : `b.lot`). La table des biens vient de lib/jeux/cartes/donnees (ecrite par
// outils/generer-proprietes.mjs : le serveur ne calcule jamais la carte). Tout vient du navigateur est hostile : l'identifiant du bien est cherche par entree(),
// les prix et loyers sont CEUX de la table, le joueur doit etre dans le monde de ce pays et pres du bien, l'argent passe par payerVille() (jamais d'argent negatif).
// Messages { t: "vie", action: "prop-etat" | "prop-mes" | "prop-acheter" | "prop-louer" | "prop-revendre" | "prop-resilier", lot } ; reponse { t: "prop", ... }.
import { TABLES } from "../lib/jeux/cartes/donnees/index.js";
import * as Regions from "../lib/jeux/cartes/regions.js";
import { entree } from "../lib/jeux/surs.js";

export const MAX_BIENS = 12;                 // au plus 12 biens (lots) par joueur
export const REVENTE = 0.6;                  // revente a la ville : 60 % du prix paye
export const AVANCE_JOURS = 7;               // une location se paie 7 jours d'avance
export const JOUR_MS = 24 * 3600_000;
export const PROXIMITE = 70;                 // le joueur est a moins de 70 m du bien (sa porte)
export const MAX_IMPAYES = 3;                // trois jours de loyer impayes : bail resilie
const entier = (x) => Math.floor(Number(x) || 0);

const occupants = (r) => Object.entries(r?.o || {});
const totalUnites = (r) => occupants(r).reduce((a, [, o]) => a + o.n, 0);
// les lots d'un joueur
const biensDe = (propMonde, id) => Object.entries(propMonde).filter(([, r]) => r.o?.[id]?.n > 0);

export function installerBiens(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), prop: actionProp };

  // l'etat PASSAGER d'un joueur dans le monde (course, plongee, coup en cours) : un petit objet `mon` pose sur son etat de connexion, donc sauve avec lui
  // dans la piece jointe du WebSocket (il survit a une mise en veille de la salle ; quelques dizaines d'octets, la limite est de 2 Ko)
  P.etatMonde = function (id) { const e = this.etats?.get(id); if (e) return (e.mon ||= {}); this.mondeEtats = this.mondeEtats || new Map(); let t = this.mondeEtats.get(id); if (!t) { t = {}; this.mondeEtats.set(id, t); } return t; };
  // a appeler apres avoir pose un etat passager : la piece jointe du WebSocket est sauvee tout de suite (sinon une mise en veille de la salle l'efface avant la prochaine position)
  P.garderEtatMonde = function (ws, moi) { try { ws.serializeAttachment(moi); } catch { /* connexion fermee ou piece trop grosse */ } };
  P.paysMonde = function () { return Regions.paysDeCapitale(this.villeId()); };
  P.tableMonde = function () { const p = this.paysMonde(); return p ? TABLES[p] : null; };
  P.chargerPropMonde = async function () {
    if (!this.propMonde) {
      const brut = (await this.ctx.storage.get("propmonde")) || {};
      const table = this.tableMonde() || {};
      this.propMonde = {};
      for (const [lot, r] of Object.entries(brut)) if (Object.hasOwn(table, lot) && r && typeof r.o === "object") this.propMonde[lot] = r;          // (un bien qui n'existe plus est oublie)
    }
    return this.propMonde;
  };
  P.garderPropMonde = function () { this.ctx.storage.put("propmonde", this.propMonde).catch((e) => console.error("biens non gardes", e?.message)); this.planifier?.(); };
  // combien d'entreprises du joueur occupent ce lot
  P.entreprisesAuLot = function (id, lot) { return (this.entreprises?.[id] || []).filter((b) => b.lot === lot).length; };

  // ce que le joueur peut faire d'une entreprise qu'il veut installer dans un bien (appele par biz-creer)
  P.lotPourEntreprise = async function (moi, lot, type) {
    const table = this.tableMonde(); const b = entree(table, lot);
    if (!moi.monde || !b) return { refus: "Ce local n’existe pas." };
    await this.chargerPropMonde(); await this.chargerEntreprises();
    const occ = this.propMonde[lot]?.o?.[moi.id];
    if (!occ || occ.n < 1) return { refus: "Ce bien n’est pas à vous : achetez-le ou louez-le d’abord." };
    if (!b.a.includes(type)) return { refus: "Ce local n’accueille pas ce type d’entreprise." };
    if (this.entreprisesAuLot(moi.id, lot) >= occ.n) return { refus: occ.n > 1 ? "Toutes vos unités ici sont occupées par une entreprise." : "Une entreprise occupe déjà ce local." };
    return { lot };
  };

  // les loyers du jour : prelevent sur l'argent du joueur ; impaye trois jours de suite = bail resilie (et l'entreprise qui y etait fait faillite)
  P.reglerLoyers = async function (id, now) {
    const v = this.vieDe(id) || await this.chargerVie(id); if (!v) return [];
    const table = this.tableMonde(); const dits = []; let change = false;
    for (const [lot, r] of biensDe(this.propMonde, id)) {
      const o = r.o[id]; if (o.m !== "location") continue;
      const b = entree(table, lot); if (!b) continue;
      let jours = Math.min(10, Math.floor((now - o.paye) / JOUR_MS) + (now >= o.paye ? 1 : 0)); if (now < o.paye) continue;
      while (jours > 0) {
        const du = b.l * o.n;
        if (v.argent >= du) { v.argent -= du; this.recetteVille?.(du); o.paye += JOUR_MS; o.imp = 0; } else { o.imp = (o.imp || 0) + 1; o.paye += JOUR_MS; if (o.imp >= MAX_IMPAYES) break; }
        jours--; change = true;
      }
      if ((o.imp || 0) >= MAX_IMPAYES) {
        for (const e of [...(this.entreprises?.[id] || [])]) if (e.lot === lot) this.declarerFaillite?.(id, e, now);
        delete r.o[id]; if (!occupants(r).length) delete this.propMonde[lot];
        dits.push(`🔑 Bail résilié : ${b.n} (3 jours de loyer impayés).`); change = true;
      }
    }
    if (change) { this.garderPropMonde(); this.garderVie?.(id); this.envoyerVie?.(id); this.garderEntreprises?.(); }
    return dits;
  };

  // la prochaine echeance de loyer (pour l'alarme) et le balayage qui prelevent les loyers meme si le locataire n'agit pas ni n'est connecte
  P.prochainLoyer = function () {
    if (!this.propMonde) return 0; let min = 0;
    for (const r of Object.values(this.propMonde)) for (const o of Object.values(r.o || {})) if (o.m === "location" && (!min || o.paye < min)) min = o.paye;
    return min ? Math.max(Date.now() + 1000, min) : 0;
  };
  P.balayerLoyers = async function () {
    if (!this.paysMonde()) return; await this.chargerPropMonde(); await this.chargerEntreprises(); const now = Date.now(); const ids = new Set();
    for (const r of Object.values(this.propMonde)) for (const [id, o] of Object.entries(r.o || {})) if (o.m === "location" && o.paye <= now) ids.add(id);
    for (const id of ids) { try { const dits = await this.reglerLoyers(id, now); for (const d of dits) this.avertirJoueur?.(id, "🔑 Location", d); } catch (e) { console.error("loyers", e?.message); } }
  };

  P.vueBiens = function (id) {
    const table = this.tableMonde() || {};
    return biensDe(this.propMonde || {}, id).map(([lot, r]) => { const b = table[lot]; const o = r.o[id]; return { lot, nom: b?.n, ville: b?.v, cat: b?.c, mode: o.m, n: o.n, paye: o.m === "location" ? o.paye : null, loyer: b?.l, prix: b?.p, ent: this.entreprisesAuLot(id, lot) }; });
  };
}

async function actionProp(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const pays = this.paysMonde();
  if (!pays || moi.monde !== pays) return refus("Les biens se gèrent dans le monde de ce pays.");
  const table = this.tableMonde(); const R = Regions.REGIONS[pays];
  await this.chargerPropMonde(); await this.chargerEntreprises();
  const dits = await this.reglerLoyers(moi.id, maintenant);
  for (const d of dits) this.avertirJoueur?.(moi.id, "🔑 Location", d);
  const envoyerEtat = (lot) => {
    const b = entree(table, lot); const r = this.propMonde[lot];
    this.envoyer(ws, { t: "prop", lot: lot || null, biens: this.vueBiens(moi.id), bien: b ? { lot, cat: b.c, prix: b.p, loyer: b.l, unites: b.u, accueil: b.a, mien: r?.o?.[moi.id] ? { mode: r.o[moi.id].m, n: r.o[moi.id].n, ferme: Boolean(r.o[moi.id].ferme) } : null, autres: Object.keys(r?.o || {}).filter((q) => Number(q) !== moi.id).length, entAutre: Object.entries(this.entreprises || {}).some(([pid, l]) => Number(pid) !== moi.id && l.some((e) => e.lot === lot)), pris: totalUnites(r), ent: this.entreprisesAuLot(moi.id, lot) } : null });
  };
  // la carte des biens pris et des entreprises installees (pour les panneaux et les enseignes de tout le monde)
  if (m.action === "prop-carte") {
    const pris = Object.keys(this.propMonde); const miens = biensDe(this.propMonde, moi.id).map(([l]) => l); const ent = [];
    for (const liste of Object.values(this.entreprises || {})) for (const e of liste) if (e.lot) ent.push({ lot: e.lot, type: e.type, nom: e.nom });
    return this.envoyer(ws, { t: "prop-carte", pris, miens, ent });
  }
  if (m.action === "prop-mes") return envoyerEtat(null);
  const lot = String(m.lot || "");
  const b = entree(table, lot);
  if (!b) return refus("Ce bien n’existe pas.");
  if (m.action === "prop-etat") return envoyerEtat(lot);
  const loc = Regions.depuisRegion(pays, moi.x, moi.z);
  if (Math.hypot(loc.x - b.x, loc.z - b.z) > PROXIMITE) return refus("Approchez-vous du bien pour le gérer.");
  const r = this.propMonde[lot] || (this.propMonde[lot] = { o: {} });
  const mien = r.o[moi.id];
  const fini = () => { if (!occupants(r).length) delete this.propMonde[lot]; this.garderPropMonde(); this.garderVie?.(moi.id); this.envoyerVie?.(moi.id); envoyerEtat(lot); };
  const places = b.c === "immeuble" ? b.u : 1;
  switch (m.action) {
    case "prop-acheter": case "prop-louer": {
      const achat = m.action === "prop-acheter";
      if (mien && mien.m !== (achat ? "achat" : "location")) return refus(mien.m === "achat" ? "Vous possédez déjà ici : vendez d’abord." : "Vous louez ici : résiliez d’abord.");
      if (totalUnites(r) >= places) return refus(b.c === "immeuble" ? "Il n’y a plus d’unité libre dans cet immeuble." : "Ce bien est déjà pris par un autre joueur.");
      if (!mien && biensDe(this.propMonde, moi.id).length >= MAX_BIENS) return refus(`Vous avez déjà ${MAX_BIENS} biens : c’est le maximum.`);
      const prix = achat ? b.p : b.l * AVANCE_JOURS;
      if (!(prix > 0) || !Number.isFinite(prix)) return;
      if (!this.payerVille(ws, moi.id, prix, `${achat ? "Achat" : "Location"} : ${b.n}`)) { if (!occupants(r).length) delete this.propMonde[lot]; return; }
      if (mien) mien.n += 1; else r.o[moi.id] = { m: achat ? "achat" : "location", n: 1, depuis: maintenant, paye: maintenant + (achat ? 0 : AVANCE_JOURS * JOUR_MS), imp: 0 };
      this.envoyer(ws, { t: "achat", texte: `🔑 ${achat ? "Vous avez acheté" : "Vous louez"} : ${b.n}`, prix });
      return fini();
    }
    case "prop-revendre": case "prop-resilier": {
      if (!mien) return refus("Ce bien n’est pas à vous.");
      const vente = m.action === "prop-revendre";
      if (vente !== (mien.m === "achat")) return refus(vente ? "Ce bien est loué : résiliez le bail." : "Ce bien est acheté : revendez-le.");
      if (this.entreprisesAuLot(moi.id, lot) > mien.n - 1) return refus("Une de vos entreprises occupe ce bien : fermez-la d’abord.");
      if (vente) {
        const montant = Math.round(b.p * REVENTE); const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
        v.argent += montant; this.recetteVille?.(-montant);
        this.envoyer(ws, { t: "achat", texte: `🏷️ Revendu à la ville : ${b.n}`, prix: -montant });
      }
      mien.n -= 1; if (mien.n <= 0) delete r.o[moi.id];
      return fini();
    }
    default:
  }
}
