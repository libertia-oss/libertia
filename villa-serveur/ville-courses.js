// Les courses de quad et de moto des pays (cote serveur) : voir lib/jeux/courses-pays.js. Le navigateur demande et montre, le serveur
// VERIFIE tout (ou l'on est, qu'on est bien sur la monture de la piste, l'ordre des points de passage, le temps minimum possible) et PAIE.
// Messages { t: "vie", action: "crs-etat" | "crs-partir" | "crs-point" | "crs-abandon" } (prefixe « crs ») ; reponse { t: "course", type, ... }.
// Classements : dans le stockage de la salle (« crs:<piste> » : les meilleurs temps de tous les temps ; « crsj:<piste>:<jour> » : ceux du jour).
import * as VV from "../lib/jeux/villes.js";
import * as C from "../lib/jeux/courses-pays.js";
import * as Ch from "../lib/jeux/chevaux.js";
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function installerCourses(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), crs: actionCourses };

  // la position d'un point de passage dans le MONDE (la ville est posee a (OX, OZ))
  P.pointMonde = function (geo, i) { return V_versMonde(geo.points[i]); };

  P.classement = async function (piste, jour = null) {
    const cle = jour ? `crsj:${piste.id}:${jour}` : `crs:${piste.id}`;
    const l = await this.ctx.storage.get(cle);
    return Array.isArray(l) ? l.filter((x) => x && Number.isFinite(x.ms)).slice(0, C.TOP) : [];
  };
  // l'arrivee : classement, primes (plafonnees par jour), message
  P.finirCourse = async function (ws, moi, v, p, ms, maintenant) {
    const jour = C.jourDe(maintenant);
    const avant = await this.classement(p);
    const recordAvant = avant[0]?.ms ?? Infinity;
    const aujour = await this.classement(p, jour);
    const ligne = { id: moi.id, nom: String(moi.nom || "").slice(0, 24), ms };
    await this.inscrire(p, jour, ligne);
    const apres = await this.classement(p, jour);
    const rang = apres.findIndex((x) => x.id === moi.id) + 1;                 // 1, 2, 3... (0 : hors du top du jour)
    v.courses = v.courses && typeof v.courses === "object" ? v.courses : {};
    if (v.courses.jour !== jour) { v.courses.jour = jour; v.courses.n = 0; v.courses.record = ""; }
    v.courses.best = v.courses.best && typeof v.courses.best === "object" ? v.courses.best : {};
    const perso = !(v.courses.best[p.id] <= ms);
    if (perso) v.courses.best[p.id] = ms;
    let prime = 0;
    const lignes = [];
    if (v.courses.n < C.PRIMES.maxParJour) {
      v.courses.n += 1;
      prime += C.PRIMES.arrivee; lignes.push(`arrivée ${Vie.francs(C.PRIMES.arrivee)}`);
      if (rang >= 1 && rang <= 3 && aujour.every((x) => x.id !== moi.id || x.ms > ms || rang <= 3)) { prime += C.PRIMES.podium[rang - 1]; lignes.push(`podium du jour (${rang}ᵉ) ${Vie.francs(C.PRIMES.podium[rang - 1])}`); }
      if (ms < recordAvant && v.courses.record !== jour) { v.courses.record = jour; prime += C.PRIMES.record; lignes.push(`record de la piste ${Vie.francs(C.PRIMES.record)}`); }
    }
    if (prime && moi.role !== "admin") { v.argent += prime; this.recetteVille(-prime); }
    if (prime) v.xp += C.PRIMES.xp;
    this.garderVie(moi.id);
    this.envoyer(ws, { t: "course", type: "arrivee", piste: p.id, nom: p.nom, ms, texte: C.formatTemps(ms), rang, record: ms < recordAvant, perso, prime, lignes, classement: apres });
    if (ms < recordAvant && recordAvant !== Infinity && moi.role !== "admin") this.diffuser({ t: "annonce", de: p.nom, quand: maintenant, texte: `🏁 ${moi.nom} bat le record de « ${p.nom} » : ${C.formatTemps(ms)} !` });
    this.envoyerVie(moi.id);
  };
  P.inscrire = async function (piste, jour, ligne) {
    for (const cle of [`crs:${piste.id}`, `crsj:${piste.id}:${jour}`]) {
      const l = (await this.classement(piste, cle.startsWith("crsj") ? jour : null)).filter((x) => x.id !== ligne.id || x.ms < ligne.ms);
      if (!l.some((x) => x.id === ligne.id)) l.push(ligne);
      l.sort((a, b) => a.ms - b.ms);
      await this.ctx.storage.put(cle, l.slice(0, C.TOP));
    }
  };
}

import * as V from "../lib/jeux/ville.js";
const V_versMonde = (p) => V.versMonde(p.x, p.z);

async function actionCourses(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  if (!v) return;
  const ville = this.villeId();
  switch (m.action) {
    case "crs-etat": {
      const jour = C.jourDe(maintenant);
      const liste = [];
      for (const id of C.pistesDe(ville)) {
        const p = C.PISTES[id];
        const geo = C.geometrie(p);
        if (!geo) continue;
        liste.push({ id, nom: p.nom, emoji: p.emoji, role: p.role, tours: p.tours, longueur: Math.round(geo.longueur), entree: VV.prixVille(ville, p.entree), location: VV.prixVille(ville, Ch.MONTURES[p.monture].prix),
          ici: this.surRole(moi, p.role, 8) && this.lieuDeRole(p.role)?.id === p.lieu, monture: Ch.MONTURES[p.monture].nom,
          records: await this.classement(p), jour: await this.classement(p, jour), moi: v.courses?.best?.[id] || null });
      }
      return this.envoyer(ws, { t: "course", type: "etat", pistes: liste, argent: v.argent, enCours: moi.course ? moi.course.piste : null });
    }
    case "crs-partir": {
      const p = entree(C.PISTES, String(m.piste || ""));
      if (!p || p.ville !== ville) return refus("Cette piste n’est pas dans cette ville.");
      const geo = C.geometrie(p);
      if (!geo) return refus("Piste indisponible.");
      if (!(this.surRole(moi, p.role, 8) && this.lieuDeRole(p.role)?.id === p.lieu)) return refus("Rendez-vous à l’entrée de la piste pour partir.");
      if (moi.course) return refus("Une course est déjà en cours : terminez-la ou abandonnez.");
      if (moi.loue && moi.loue.fin > maintenant) return refus("Rendez d’abord la monture que vous louez.");
      if (moi.volant) return refus("Descendez de votre véhicule d’abord.");
      const mont = Ch.MONTURES[p.monture];
      const prix = VV.prixVille(ville, p.entree) + VV.prixVille(ville, mont.prix);
      if (!this.payerVille(ws, moi.id, prix, `la course (${p.nom})`)) return;
      moi.loue = { type: p.monture, fin: maintenant + Math.min(Ch.DUREE_MAX_MS, mont.minutes * 60000) };
      const t0 = maintenant + C.COMPTE_A_REBOURS_MS;
      moi.course = { piste: p.id, t0, prochain: 1, tour: 0, dernier: t0, ferme: t0 + C.DUREE_MAX_MS };
      try { ws.serializeAttachment(moi); } catch { /* connexion fermee */ }
      this.envoyer(ws, { t: "achat", texte: `${p.emoji} Course : ${p.nom}`, prix });
      this.venteBusiness?.("transport", prix);
      this.envoyer(ws, { t: "course", type: "depart", piste: p.id, nom: p.nom, ms: C.COMPTE_A_REBOURS_MS, monture: p.monture, tours: p.tours, points: geo.points, longueur: Math.round(geo.longueur), rayon: C.RAYON_POINT });
      return this.envoyerVie(moi.id);
    }
    case "crs-abandon": {
      moi.course = null;
      return this.envoyer(ws, { t: "course", type: "abandon" });
    }
    case "crs-point": {
      const c = moi.course;
      if (!c) return;
      const p = C.PISTES[c.piste];
      const geo = C.geometrie(p);
      if (maintenant > c.ferme) { moi.course = null; return this.envoyer(ws, { t: "course", type: "abandon", raison: "temps" }); }
      if (maintenant < c.t0 - 200) return refus("Attendez le départ.");
      const i = Math.floor(Number(m.i));
      if (!Number.isInteger(i) || i !== c.prochain % C.POINTS) return;                          // pas le bon point : on ignore
      // il est bien sur sa monture, et pres du point
      if (!(moi.loue && moi.loue.fin > maintenant && moi.a === Ch.MONTURES[p.monture].code)) { moi.course = null; return this.envoyer(ws, { t: "course", type: "annulee", raison: "Vous n’êtes plus sur la monture de la piste : course annulée." }); }
      const w = V_versMonde(geo.points[i]);
      if (dist({ x: moi.x, z: moi.z }, w) > C.RAYON_SERVEUR) return;                              // trop loin du point : ce n'est pas valide
      // pas plus vite que la monture ne peut rouler (depuis le point precedent)
      const prec = (i + C.POINTS - 1) % C.POINTS;
      if (maintenant - c.dernier < C.tempsMinSegment(p, geo, prec)) { moi.course = null; return this.envoyer(ws, { t: "course", type: "annulee", raison: "Temps impossible : course annulée." }); }
      c.dernier = maintenant;
      c.prochain = i + 1;
      if (i !== 0) return this.envoyer(ws, { t: "course", type: "point", i, prochain: c.prochain % C.POINTS, tour: c.tour });
      // le point 0 : un tour de plus
      c.tour += 1;
      if (c.tour < p.tours) return this.envoyer(ws, { t: "course", type: "tour", tour: c.tour, tours: p.tours, ms: maintenant - c.t0 });
      // l'arrivee
      const ms = maintenant - c.t0;
      moi.course = null;
      if (ms < C.tempsMinimum(p, geo)) return this.envoyer(ws, { t: "course", type: "annulee", raison: "Temps impossible : course annulée." });
      return this.finirCourse(ws, moi, v, p, ms, maintenant);
    }
    default:
  }
}
