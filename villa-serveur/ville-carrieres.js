// Les modes carriere (voir lib/jeux/carrieres.js) : le navigateur joue la mission en solo, le serveur garde la progression
// (v.carrieres) et verse la prime du catalogue. Ce que le navigateur annonce n'est cru que s'il est plausible : une mission
// commencee ici (carriere-debut), assez longue (dureeMin), finie sur place quand elle a un lieu ou une arrivee, et seule la
// prochaine mission (ou une deja reussie, rejouee pour un peu d'XP) peut se lancer.
// La vie de chaque carriere (rencontre, mariage, famille) suit les memes regles : debut ici, duree minimale, lieu, ordre.
// Les titres gagnes (grades, « Marie·e ») : le joueur en choisit un, que tous voient a cote de son pseudo (« carriere-titres »).
// Messages { t: "vie", action: "carriere-etat" | "carriere-debut" | "carriere-fin" | "carriere-abandon" | "carriere-vie-debut"
//   | "carriere-vie" | "carriere-titre" } ; reponses { t: "carriere", vue } et, a tous, { t: "carriere-titres", titres, delta }.
import * as C from "../lib/jeux/carrieres.js";
import * as V from "../lib/jeux/ville.js";
import { entree } from "../lib/jeux/surs.js";
import * as Plus from "../lib/jeux/carrieres-plus.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Regions from "../lib/jeux/cartes/regions.js";
import * as Eq from "../lib/jeux/cartes/equivalents.js";

// une mission commencee il y a plus longtemps que ca est perimee (page fermee en pleine mission)
const PERIME_MS = 30 * 60 * 1000;

// le joueur est-il dans ce lieu (marge en metres) ? moi.x / moi.z : la derniere position connue du serveur. Dans la ville NEUVE du pays (fusion,
// 11/11), la porte du meme genre compte comme le lieu (stade, palais des sports, restaurant, comptoir... : lib/jeux/cartes/equivalents.js).
function dansLieu(salle, moi, id, marge = C.RAYON_LIEU + 6) {
  const L = salle.pv.lieu(id);
  if (!L) return true;
  const pays = Regions.paysDeCapitale(salle.villeId?.());
  if (pays && Regions.regionDe(moi.x, moi.z, pays)) {
    const e = Eq.equivalentProche(pays, id, moi.x, moi.z);
    if (e && e.d <= Eq.PORTEE_PORTE + marge) return true;
  }
  const l = V.dansZone(moi.x, moi.z) ? V.versLocal(moi.x, moi.z) : null;
  return Boolean(l) && l.x > L.x0 - marge && l.x < L.x1 + marge && l.z > L.z0 - marge && l.z < L.z1 + marge;
}

export function installerCarrieres(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), carriere: actionCarriere };

  // la progression du joueur, toujours propre (une vie ancienne n'a pas de champ « carrieres »)
  P.carrieresDe = function (v) {
    const brut = v.carrieres && typeof v.carrieres === "object" ? v.carrieres : {};
    const modes = {};
    for (const id of C.ORDRE_MODES) modes[id] = C.progresPropre(brut.modes?.[id], id);
    const frais = (e) => e && entree(C.MODES, e.mode) && Date.now() - e.t < PERIME_MS;
    const e = brut.enCours;
    const enCours = frais(e) && Number.isInteger(e.i) ? { mode: e.mode, i: e.i, t: e.t, ev: Plus.evenementDe(e.ev) ? e.ev : "" } : null;
    const ve = brut.vieEnCours;
    const vieEnCours = frais(ve) && C.VIE.some((x) => x.id === ve.ev) ? { mode: ve.mode, ev: ve.ev, t: ve.t } : null;
    const titre = typeof brut.titre === "string" && C.titresDe(modes).some((x) => x.cle === brut.titre) ? brut.titre : "";
    // les objectifs payes aujourd'hui / cette semaine, toutes carrieres confondues (plafond contre le tourisme de carrieres)
    const b = brut.bonus && typeof brut.bonus === "object" ? brut.bonus : {};
    const bonus = { jour: b.jour === Vie.jourDe() ? b.jour : "", n: b.jour === Vie.jourDe() ? Math.max(0, Math.min(99, Math.floor(Number(b.n) || 0))) : 0, semaine: b.semaine === Vie.semaine() ? b.semaine : "", ns: b.semaine === Vie.semaine() ? Math.max(0, Math.min(99, Math.floor(Number(b.ns) || 0))) : 0 };
    v.carrieres = { modes, enCours, vieEnCours, titre, bonus };
    return v.carrieres;
  };

  P.vueCarrieres = function (v) {
    const c = this.carrieresDe(v);
    const modes = {};
    const jour = Vie.jourDe();
    const sem = Vie.semaine();
    for (const id of C.ORDRE_MODES) { const p = c.modes[id]; modes[id] = { ...p, rang: C.rangDe(id, p.fait), obj: Plus.vueObjectifs(p.obj, jour, sem) }; }
    return { modes, enCours: c.enCours ? { mode: c.enCours.mode, i: c.enCours.i, ev: c.enCours.ev || "" } : null, titres: C.titresDe(c.modes), titre: c.titre };
  };

  // L16 : le classement de la semaine de chaque carriere (points, jamais d'argent). Stockage « carrieres-classement » : la semaine
  // en cours et le podium de la precedente.
  P.chargerClassementCarrieres = async function () {
    if (!this.classementCarrieres) this.classementCarrieres = (await this.ctx.storage.get("carrieres-classement")) || { semaine: Vie.semaine(), modes: {}, noms: {}, precedent: null };
    const K = this.classementCarrieres;
    if (K.semaine !== Vie.semaine()) {
      const podium = {};
      for (const [mode, pts] of Object.entries(K.modes)) podium[mode] = Object.entries(pts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ nom: K.noms[id] || `Joueur n°${id}`, pts: n }));
      this.classementCarrieres = { semaine: Vie.semaine(), modes: {}, noms: {}, precedent: { semaine: K.semaine, podium } };
      await this.ctx.storage.put("carrieres-classement", this.classementCarrieres);
    }
    return this.classementCarrieres;
  };
  P.pointCarriere = async function (mode, id, points) {
    if (!entree(C.MODES, mode) || !Number.isInteger(id) || !(points > 0)) return;
    const K = await this.chargerClassementCarrieres();
    const t = (K.modes[mode] = K.modes[mode] || {});
    t[id] = (t[id] || 0) + points;
    K.noms[id] = this.etats.get(id)?.nom || K.noms[id] || `Joueur n°${id}`;
    if (!this.minuteurClassementCarrieres) this.minuteurClassementCarrieres = setTimeout(() => { this.minuteurClassementCarrieres = null; this.ctx.storage.put("carrieres-classement", this.classementCarrieres).catch(() => {}); }, 5000);
  };
  P.vueClassementCarriere = async function (mode, id) {
    const K = await this.chargerClassementCarrieres();
    const tri = Object.entries(K.modes[mode] || {}).sort((a, b) => b[1] - a[1]);
    const rang = tri.findIndex(([x]) => Number(x) === id);
    return { mode, semaine: K.semaine, haut: tri.slice(0, Plus.CLASSEMENT_TAILLE).map(([x, n]) => ({ nom: K.noms[x] || `Joueur n°${x}`, pts: n, moi: Number(x) === id })), moi: rang >= 0 ? { rang: rang + 1, pts: tri[rang][1] } : null, joueurs: tri.length, precedent: K.precedent?.podium?.[mode] || null };
  };

  // le titre affiche d'un joueur (texte) : « 👮 Commissaire », « 💍 Marie·e (Star du basket) »...
  P.titreCarriere = function (id) {
    const v = this.vieDe(id);
    if (!v?.carrieres?.titre) return "";
    const c = this.carrieresDe(v);
    return C.titresDe(c.modes).find((x) => x.cle === c.titre)?.texte || "";
  };
  // a l'entree : les titres de tous ceux qui sont la, et le mien pour les autres
  P.entreeCarrieres = function (ws, moi) {
    const titres = {};
    for (const id of this.etats.keys()) { const t = this.titreCarriere(id); if (t) titres[id] = t; }
    this.envoyer(ws, { t: "carriere-titres", titres });
    const mien = this.titreCarriere(moi.id);
    if (mien) this.diffuser({ t: "carriere-titres", delta: true, titres: { [moi.id]: mien } });
  };
}

async function actionCarriere(ws, moi, m) {
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  const c = this.carrieresDe(v);
  const vue = (extra) => this.envoyer(ws, { t: "carriere", vue: { ...this.vueCarrieres(v), ...extra } });
  const refus = (message) => { this.envoyer(ws, { t: "erreur", message }); vue(); };
  if (m.action === "carriere-etat") return vue();
  if (m.action === "carriere-abandon") {
    if (c.enCours) { c.modes[c.enCours.mode].echecs++; c.enCours = null; }
    c.vieEnCours = null;
    this.garderVie(moi.id);
    return vue();
  }
  // le titre affiche (une cle de titresDe, ou "" pour aucun)
  if (m.action === "carriere-titre") {
    const cle = typeof m.cle === "string" ? m.cle : "";
    if (cle && !C.titresDe(c.modes).some((x) => x.cle === cle)) return refus("Ce titre n’est pas encore gagné.");
    c.titre = cle;
    this.garderVie(moi.id);
    this.diffuser({ t: "carriere-titres", delta: true, titres: { [moi.id]: this.titreCarriere(moi.id) } });
    return vue();
  }
  const M = entree(C.MODES, m.mode);
  if (!M) return refus("Ce mode carrière n’existe pas.");
  const p = c.modes[m.mode];

  // L16 : le tutoriel de 30 secondes est vu (une fois par carriere)
  if (m.action === "carriere-tuto") { p.tuto = true; this.garderVie(moi.id); return vue(); }
  // L16 : le classement de la semaine de cette carriere
  if (m.action === "carriere-classement") return this.envoyer(ws, { t: "carriere-classement", ...(await this.vueClassementCarriere(m.mode, moi.id)) });

  // -------- la vie de la carriere : rencontre, mariage, famille (dans cet ordre)
  if (m.action === "carriere-vie-debut" || m.action === "carriere-vie") {
    const ev = C.VIE.find((x) => x.id === m.evenement);
    if (!ev) return refus("Cet événement n’existe pas.");
    if (p.fait < C.missionsPour(m.mode, ev)) return refus(`Réussis d’abord ${C.missionsPour(m.mode, ev)} mission(s) de cette carrière.`);
    const vie = p.vie;
    const permis = ev.id === "rencontre" ? vie.conjoint < 0 : ev.id === "mariage" ? vie.conjoint >= 0 && !vie.marie : vie.marie && vie.enfants.length < 4;
    if (!permis) return refus(ev.id === "famille" ? "La famille est déjà au complet." : "Ce moment de ta vie est déjà passé (ou pas encore venu).");
    if (m.action === "carriere-vie-debut") {
      c.vieEnCours = { mode: m.mode, ev: ev.id, t: Date.now() };
      this.garderVie(moi.id);
      return vue();
    }
    const e = c.vieEnCours;
    if (ev.id !== "famille") {
      if (!e || e.mode !== m.mode || e.ev !== ev.id) return refus("Ce moment n’a pas commencé.");
      if (Date.now() - e.t < (ev.id === "rencontre" ? C.RENDEZ_VOUS_MIN : C.MARIAGE_MIN)) return refus("Trop rapide : prends le temps de vivre ce moment.");
      if (ev.lieu && !dansLieu(this, moi, ev.lieu)) return refus(`Ce moment se vit à ${this.pv.lieu(ev.lieu).nom}.`);
    }
    c.vieEnCours = null;
    const choix = typeof m.choix === "number" ? m.choix : -1;
    const premier = ev.id !== "famille" || vie.enfants.length === 0;
    if (ev.id === "rencontre") {
      if (!Number.isInteger(choix) || choix < 0 || choix >= C.PRENOMS_PARTENAIRE.length) return refus("Choisis un prénom de la liste.");
      vie.conjoint = choix;
    } else if (ev.id === "mariage") vie.marie = true;
    else {
      if (!Number.isInteger(choix) || choix < 0 || choix >= C.PRENOMS_ENFANT.length) return refus("Choisis un prénom de la liste.");
      vie.enfants.push(choix);
    }
    this.garderVie(moi.id);
    if (premier) this.gagner(moi.id, { xp: ev.xp }, `${M.emoji} ${ev.titre}`);
    return vue();
  }

  const i = typeof m.mission === "number" ? m.mission : NaN;
  if (!Number.isInteger(i) || i < 0 || i >= M.missions.length) return refus("Cette mission n’existe pas.");
  const mi = M.missions[i];

  if (m.action === "carriere-debut") {
    if (i > p.fait) return refus("Réussis d’abord les missions précédentes.");
    c.enCours = { mode: m.mode, i, t: Date.now(), ev: this.env?.MODE_ESSAI ? (Plus.evenementDe(m.evenementEssai) ? m.evenementEssai : "") : (Plus.tirerEvenement(Math.random()) || "") };      // en essai local : jamais d'evenement, sauf si le banc en demande un
    this.garderVie(moi.id);
    return vue();
  }

  if (m.action === "carriere-fin") {
    const e = c.enCours;
    if (!e || e.mode !== m.mode || e.i !== i) return refus("Aucune mission en cours.");
    c.enCours = null;
    this.garderVie(moi.id);
    if (!m.reussi) { p.echecs++; return vue(); }
    if (Date.now() - e.t < mi.dureeMin) { p.echecs++; return refus("Mission trop rapide : elle n’a pas été comptée."); }
    // une mission qui se finit dans un lieu (salle de cours, stade, comptoir, arrivee d'une escorte) : il faut y etre
    const ou = mi.lieu || (mi.type === "escorte" ? mi.arrivee : null);
    if (ou && !dansLieu(this, moi, ou)) { p.echecs++; return refus(`Mission non comptée : il faut la finir à ${this.pv.lieu(ou).nom}.`); }
    const etoiles = Math.max(1, Math.min(C.ETOILES_MAX, Math.floor(Number(m.etoiles) || 1)));
    p.etoiles[i] = Math.max(p.etoiles[i], etoiles);
    p.reussites++;
    const nouvelle = i === p.fait;
    if (nouvelle) p.fait++;
    const quoi = `${M.emoji} Carrière ${M.nom} : ${mi.titre}`;
    // L16 : l'evenement du debut de mission (XP seulement) ; une mission ne donne jamais plus de Plus.XP_EVENEMENT_MAX
    const evt = Plus.evenementDe(e.ev);
    const xpBase = nouvelle ? mi.gain.xp : Math.round(mi.gain.xp * C.XP_REJOUER);
    const xp = Math.min(Math.max(xpBase, Plus.XP_EVENEMENT_MAX), Math.round(xpBase * (evt?.xp || 1)));
    const dernier = { mode: m.mode, i, nouvelle, argent: nouvelle ? mi.gain.argent : 0, xp, evenement: evt?.id || "", objectifs: [], points: Plus.pointsMission(etoiles, nouvelle), fin: nouvelle && p.fait >= M.missions.length };
    this.garderVie(moi.id);
    if (nouvelle) this.gagner(moi.id, { argent: mi.gain.argent, xp, activite: true }, quoi);
    else this.gagner(moi.id, { xp }, `${quoi} (rejouée)`);
    // L16 : objectif du jour et de la semaine (limites : Plus.JOUR_MAX_CARRIERES et Plus.SEMAINE_MAX_CARRIERES par jour / semaine)
    const atteint = Plus.compterObjectifs(p.obj, Vie.jourDe(), Vie.semaine());
    const b = c.bonus;
    b.jour = Vie.jourDe(); b.semaine = Vie.semaine();
    if (atteint.jour) {
      p.obj.pris = true;
      const paye = b.n < Plus.JOUR_MAX_CARRIERES;
      if (paye) b.n++;
      this.gagner(moi.id, { argent: paye ? Plus.OBJECTIF_JOUR.argent : 0, xp: Plus.OBJECTIF_JOUR.xp, activite: true }, `🎯 Objectif du jour (${M.nom})${paye ? "" : " : XP seulement, limite de carrières payées atteinte"}`);
      dernier.objectifs.push({ quoi: "jour", argent: paye ? Plus.OBJECTIF_JOUR.argent : 0, xp: Plus.OBJECTIF_JOUR.xp });
    }
    if (atteint.semaine) {
      p.obj.prisS = true;
      const paye = b.ns < Plus.SEMAINE_MAX_CARRIERES;
      if (paye) b.ns++;
      this.gagner(moi.id, { argent: paye ? Plus.OBJECTIF_SEMAINE.argent : 0, xp: Plus.OBJECTIF_SEMAINE.xp, activite: true }, `🏅 Objectif de la semaine (${M.nom})${paye ? "" : " : XP seulement, limite de carrières payées atteinte"}`);
      dernier.objectifs.push({ quoi: "semaine", argent: paye ? Plus.OBJECTIF_SEMAINE.argent : 0, xp: Plus.OBJECTIF_SEMAINE.xp });
    }
    this.garderVie(moi.id);
    await this.pointCarriere(m.mode, moi.id, dernier.points);
    vue({ dernier });
    return;
  }
}
