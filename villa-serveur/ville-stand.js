// Les stands et hangars de tir des pays (cote serveur) : voir lib/jeux/stand-tir.js. Tout public (cibles de carton, disques, assiettes).
// Le serveur tire la graine, RECALCULE chaque coup (instant, point vise, cible presente) et paie ; le navigateur ne fait que dessiner.
// Messages { t: "vie", action: "tir-etat" | "tir-partir" | "tir-coup" | "tir-fin" } (prefixe « tir ») ; reponse { t: "tir", type, ... }.
import * as V from "../lib/jeux/ville.js";
import * as VV from "../lib/jeux/villes.js";
import * as S from "../lib/jeux/stand-tir.js";
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";
import * as Eq from "../lib/jeux/cartes/equivalents.js";
import * as Regions from "../lib/jeux/cartes/regions.js";

const graineAlea = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; };
const jourDe = (t) => new Date(t).toISOString().slice(0, 10);

export function installerStand(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), tir: actionTir };
  // les stands de cette ville (ceux dont le lieu tient le role « stand » ou « stand2 ») ; present = le joueur est dans ce stand
  P.standsDeLaVille = function (moi) {
    const r = VV.rolesDe(this.villeId());
    const ids = [r.stand, r.stand2].filter((id) => id && Object.hasOwn(S.STANDS, id));
    const liste = ids.map((id) => {
      const L = VV.lieuxPropresDe(this.villeId()).find((q) => q.id === id);
      let present = false;
      if (L && moi) { const w = this.lieuLocal(moi); present = Boolean(w) && w.x > L.x0 - 8 && w.x < L.x1 + 8 && w.z > L.z0 - 8 && w.z < L.z1 + 8; }
      return { stand: S.STANDS[id], present };
    });
    // H4c : les stands de la carte du pays (la salle de la capitale n'a pas de stand a plan) : present = a moins de 20 m du repere de tir
    const pays = Regions.paysDeCapitale(this.villeId());
    for (const [repere, id] of Object.entries(Eq.standsDeCarte(pays))) {
      if (!Object.hasOwn(S.STANDS, id) || liste.some((x) => x.stand.id === id)) continue;
      liste.push({ stand: S.STANDS[id], present: Boolean(moi) && Eq.presDuRepere(pays, repere, moi.x, moi.z) });
    }
    return liste;
  };
  P.lieuLocal = function (moi) { return this.posLocale(moi); };
  P.classementTir = async function (id, jour = null) {
    const l = await this.ctx.storage.get(jour ? `tirj:${id}:${jour}` : `tir:${id}`);
    return Array.isArray(l) ? l.filter((x) => x && Number.isFinite(x.score)).slice(0, S.TOP) : [];
  };
  P.inscrireTir = async function (id, jour, ligne) {
    for (const [cle, j] of [[`tir:${id}`, null], [`tirj:${id}:${jour}`, jour]]) {
      const l = (await this.classementTir(id, j)).filter((x) => x.id !== ligne.id || x.score < ligne.score);
      if (!l.some((x) => x.id === ligne.id)) l.push(ligne);
      l.sort((a, b) => b.score - a.score);
      await this.ctx.storage.put(cle, l.slice(0, S.TOP));
    }
  };
}

async function actionTir(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  if (!v) return;
  const ville = this.villeId();
  switch (m.action) {
    case "tir-etat": {
      const jour = jourDe(maintenant);
      const liste = [];
      for (const { stand, present } of this.standsDeLaVille(moi)) liste.push({ id: stand.id, nom: stand.nom, emoji: stand.emoji, type: stand.type, arme: stand.arme, cibles: stand.cibles, prix: VV.prixVille(ville, stand.prix), present, scoreMax: S.SCORE_MAX(stand), records: await this.classementTir(stand.id), jour: await this.classementTir(stand.id, jour), moi: v.tir?.best?.[stand.id] ?? null });
      return this.envoyer(ws, { t: "tir", type: "etat", stands: liste, argent: v.argent, enCours: moi.tir ? moi.tir.stand : null });
    }
    case "tir-partir": {
      const s = entree(S.STANDS, String(m.stand || ""));
      const ici = s && this.standsDeLaVille(moi).find((x) => x.stand.id === s.id);
      if (!s || !ici) return refus("Ce stand n’est pas dans cette ville.");
      if (!ici.present) return refus("Entrez dans le stand de tir pour tirer.");
      if (moi.tir && maintenant < moi.tir.fin) return refus("Une séance est déjà en cours.");
      if (moi.volant) return refus("Descendez de votre véhicule d’abord.");
      if (!this.payerVille(ws, moi.id, VV.prixVille(ville, s.prix), `la séance (${s.nom})`)) return;
      const graine = graineAlea();
      moi.tir = { stand: s.id, graine, t0: maintenant + 1500, deja: [], coups: 0, score: 0, dernier: -1e9, dernierT: -1, fin: maintenant + 1500 + S.dureeTotale(s) + 4000 };
      try { ws.serializeAttachment(moi); } catch { /* connexion fermee */ }
      this.envoyer(ws, { t: "achat", texte: `${s.emoji} ${s.nom}`, prix: VV.prixVille(ville, s.prix) });
      this.venteBusiness?.("loisirs", VV.prixVille(ville, s.prix));
      this.envoyer(ws, { t: "tir", type: "depart", stand: s.id, nom: s.nom, type_stand: s.type, graine, depart: 1500, cibles: s.cibles, cadence: s.cadenceMs, coupsMax: s.cibles + S.TIRS_EN_PLUS, duree: S.dureeTotale(s) });
      return this.envoyerVie(moi.id);
    }
    case "tir-coup": {
      const T = moi.tir;
      if (!T) return;
      const s = S.STANDS[T.stand];
      if (maintenant > T.fin) { moi.tir = null; return; }
      const t = Number(m.t); const u = Number(m.u); const vv = Number(m.v);
      if (![t, u, vv].every(Number.isFinite)) return;
      // l'instant annonce doit coller a l'horloge du serveur (jamais de coup « dans le passe »), respecter la cadence et ne pas reculer
      const reel = maintenant - T.t0;
      if (Math.abs(t - reel) > S.MARGE_TEMPS_MS) return refus("Coup refusé : horloge incohérente.");
      if (t <= T.dernierT || maintenant - T.dernier < s.cadenceMs * 0.8) return;
      if (T.coups >= s.cibles + S.TIRS_EN_PLUS) return;
      T.dernier = maintenant; T.dernierT = t; T.coups += 1;
      const r = S.coup(s, T.graine, new Set(T.deja), t, u, vv);
      if (r.cible >= 0) { T.deja.push(r.cible); T.score += r.points; }
      this.envoyer(ws, { t: "tir", type: "coup", points: r.points, cible: r.cible, score: T.score, coups: T.coups });
      return;
    }
    case "tir-fin": {
      const T = moi.tir;
      if (!T) return;
      const s = S.STANDS[T.stand];
      if (maintenant < T.t0 + S.dureeTotale(s) - S.FIN_MS - 500 && T.coups < s.cibles + S.TIRS_EN_PLUS) { moi.tir = null; return this.envoyer(ws, { t: "tir", type: "abandon" }); }      // il part avant la fin : rien
      moi.tir = null;
      const jour = jourDe(maintenant);
      v.tir = v.tir && typeof v.tir === "object" ? v.tir : {};
      if (v.tir.jour !== jour) { v.tir.jour = jour; v.tir.n = 0; }
      v.tir.best = v.tir.best && typeof v.tir.best === "object" ? v.tir.best : {};
      if (!(v.tir.best[s.id] >= T.score)) v.tir.best[s.id] = T.score;
      let prime = 0;
      if (v.tir.n < S.PRIMES.maxParJour) { v.tir.n += 1; prime = S.primeDe(s, T.score); }
      if (prime && moi.role !== "admin") { v.argent += prime; this.recetteVille(-prime); v.xp += S.PRIMES.xp; }
      await this.inscrireTir(s.id, jour, { id: moi.id, nom: String(moi.nom || "").slice(0, 24), score: T.score });
      this.garderVie(moi.id);
      this.envoyer(ws, { t: "tir", type: "fin", stand: s.id, nom: s.nom, score: T.score, max: S.SCORE_MAX(s), prime, classement: await this.classementTir(s.id, jour) });
      return this.envoyerVie(moi.id);
    }
    default:
  }
  void Vie;
}
