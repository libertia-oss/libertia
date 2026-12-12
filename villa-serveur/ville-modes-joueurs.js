// L15 : les MODES DES JOUEURS (cote serveur) : voir lib/jeux/modes-joueurs.js et docs/L15_MODES_JOUEURS.md.
// Un joueur compose un mode (une FICHE JSON : brique, curseurs bornes, titre et description filtres), jamais du code. Le serveur REVALIDE
// chaque champ, tient la cagnotte (aucun argent cree), fait jouer la brique DEJA verifiee (piste de course, stand de tir : memes controles de
// position, d'ordre, de temps et de coups que les activites normales) et rend le classement. Messages { t: "vie", action: "mj-..." } (prefixe « mj »),
// reponse { t: "modes-joueurs", type, ... }. Les fiches vivent dans des tables D1 PROPRES (SCHEMA_MODES, creees a la demande) ; les parties en cours
// (la cagnotte !) dans le stockage de la salle (« mj:parties »). Tout ce qui vient du navigateur est hostile : cles par entree(), argent par payer().
import * as M from "../lib/jeux/modes-joueurs.js";
import * as C from "../lib/jeux/courses-pays.js";
import * as S from "../lib/jeux/stand-tir.js";
import * as Ch from "../lib/jeux/chevaux.js";
import * as VV from "../lib/jeux/villes.js";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";

const f = Vie.francs;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const TRIS = { note: "(CASE WHEN note_n = 0 THEN 0 ELSE CAST(note_somme AS REAL) / note_n END) DESC, note_n DESC", populaire: "parties DESC, cree_le DESC", recent: "cree_le DESC" };
const MAX_LISTE = 60;
const MOTIF_MAX = 80;
const nettoyer = (t, max) => String(t ?? "").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿<>`]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function installerModesJoueurs(Villa, { actif = M.MODES_JOUEURS_ACTIF } = {}) {
  const P = Villa.prototype;
  P.mjActif = actif;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), mj: actionModes };

  // la course et le tir d'un mode passent par les MEMES messages que les activites normales (le navigateur ne change pas) ; ces deux
  // envelopes prennent la main seulement pour une course ou une seance LANCEE par un mode (moi.course.modeJ, moi.tir.modeJ) : pas de prime,
  // pas de classement de piste, le resultat va a la partie. Le reste (moi.course normale) passe au module d'origine, intact.
  const crs = P.MODULES_VIE.crs;
  const tir = P.MODULES_VIE.tir;
  if (crs) P.MODULES_VIE.crs = async function (ws, moi, m, maintenant) { return moi.course?.modeJ && (m.action === "crs-point" || m.action === "crs-abandon") ? courseDuMode.call(this, ws, moi, m, maintenant) : crs.call(this, ws, moi, m, maintenant); };
  if (tir) P.MODULES_VIE.tir = async function (ws, moi, m, maintenant) { return moi.tir?.modeJ && m.action === "tir-fin" ? finDuTir.call(this, ws, moi, m, maintenant) : tir.call(this, ws, moi, m, maintenant); };

  // ---------------------------------------------------------------- la base et les parties
  P.mjSchema = async function () {
    if (this.mjSchemaPret) return true;
    if (!this.env?.DB) return false;
    await this.env.DB.batch(M.SCHEMA_MODES.map((q) => this.env.DB.prepare(q)));
    this.mjSchemaPret = true;
    return true;
  };
  P.mjCharger = async function () {
    if (this.mjP) return this.mjP;
    const g = await this.ctx.storage.get("mj:parties");
    this.mjP = g && typeof g === "object" && !Array.isArray(g) ? g : {};
    this.mjProgrammer();
    return this.mjP;
  };
  P.mjSauver = async function () { await this.ctx.storage.put("mj:parties", this.mjP); };
  // une minuterie par partie (la prochaine echeance) ; si la salle s'endort, chaque message « mj- » rattrape (comme les epreuves)
  P.mjProgrammer = function () {
    clearTimeout(this.mjMinuteur);
    let proche = Infinity;
    for (const p of Object.values(this.mjP || {})) proche = Math.min(proche, p.etat === "attente" ? p.lancement : p.fin);
    if (!Number.isFinite(proche)) return;
    this.mjMinuteur = setTimeout(() => { this.mjAvancer(Date.now()).catch((e) => console.error("mj", e?.message)); }, Math.max(50, Math.min(proche - Date.now() + 50, 2147000000)));
    this.mjMinuteur?.unref?.();
  };

  // la vue d'une partie pour ses joueurs
  P.mjVue = function (p) {
    const fiche = p.fiche;
    return {
      id: p.id, mode: p.mode, titre: fiche.titre, type: fiche.type, etat: p.etat, lancement: p.lancement, fin: p.fin || 0, pot: p.pot, mise: fiche.mise,
      essais: fiche.essais, joueursMin: fiche.joueursMin, joueursMax: fiche.joueursMax, bareme: fiche.bareme,
      joueurs: Object.entries(p.joueurs).map(([id, j]) => ({ id: Number(id), nom: j.nom, essais: j.essaisFaits, enCours: j.enCours, score: j.score })),
    };
  };
  P.mjDiffuser = function (p, type = "partie", extra = {}) {
    for (const id of Object.keys(p.joueurs)) this.envoyerA(Number(id), { t: "modes-joueurs", type, partie: this.mjVue(p), ...extra });
  };

  // avance les parties : fin de l'attente (lancement ou annulation + remboursement) ; fin du temps de jeu (cagnotte repartie)
  P.mjAvancer = async function (maintenant) {
    await this.mjCharger();
    for (const p of Object.values(this.mjP)) {
      if (p.etat === "attente" && maintenant >= p.lancement) await this.mjLancer(p, maintenant);
      else if (p.etat === "jeu" && (maintenant >= p.fin || tousFinis(p))) await this.mjClore(p, maintenant);
    }
    this.mjProgrammer();
    await this.mjPurger(maintenant);
  };

  P.mjLancer = async function (p, maintenant) {
    const n = Object.keys(p.joueurs).length;
    if (n < p.fiche.joueursMin) return this.mjRembourser(p, "Le mode n’a pas réuni assez de joueurs : mise remboursée.");
    p.etat = "jeu";
    p.fin = maintenant + p.fiche.fenetreMin * 60000;
    await this.mjSauver();
    this.mjDiffuser(p, "lancement");
  };

  // annulation : la mise de chacun revient (une seule fois : cle du courrier = partie + joueur)
  P.mjRembourser = async function (p, raison) {
    p.etat = "fini";
    delete this.mjP[p.id];
    await this.mjSauver();                          // d'abord : jamais deux remboursements
    for (const [id, j] of Object.entries(p.joueurs)) {
      if (j.paye > 0) await this.cadeau(Number(id), { cle: `mj:${p.id}`, argent: j.paye, titre: "↩️ Mode annulé", texte: `${p.fiche.titre} : ${raison} Vous retrouvez ${f(j.paye)}.` }).catch((e) => console.error("mj", e?.message));
    }
    this.mjDiffuser(p, "annule", { raison, rembourse: true });
    this.mjProgrammer();
  };

  // la fin : classement, taxe, commission du createur, parts. taxe + commission + parts = cagnotte (voir M.repartir)
  P.mjClore = async function (p, maintenant) {
    const arrives = M.classer(p.fiche.type, Object.entries(p.joueurs).filter(([, j]) => Number.isFinite(j.score)).map(([id, j]) => ({ id: Number(id), nom: j.nom, score: j.score, t: j.t })));
    if (p.pot > 0 && !arrives.length) return this.mjRembourser(p, "Personne n’a terminé : mises remboursées.");
    const r = M.repartir(p.pot, p.fiche.bareme, arrives.length, p.fiche.commission);
    p.etat = "fini";
    delete this.mjP[p.id];
    await this.mjSauver();                          // d'abord : jamais deux versements
    const gains = {};
    if (p.pot > 0) {
      if (r.taxe) this.recetteVille(r.taxe);
      if (r.commission) await this.cadeau(p.createur, { cle: `mjc:${p.id}`, argent: r.commission, titre: "🛠️ Commission de créateur", texte: `Votre mode « ${p.fiche.titre} » a rapporté ${f(r.commission)}.` }).catch((e) => console.error("mj", e?.message));
      for (const [i, part] of r.parts.entries()) {
        const a = arrives[i];
        gains[a.id] = part;
        if (part > 0) await this.cadeau(a.id, { cle: `mj:${p.id}`, argent: part, titre: `🏆 ${p.fiche.titre}`, texte: `Vous finissez ${i + 1}${i === 0 ? "er" : "e"} du mode « ${p.fiche.titre} » : ${f(part)}.` }).catch((e) => console.error("mj", e?.message));
      }
    }
    const classement = arrives.map((a, i) => ({ rang: i + 1, nom: a.nom, score: a.score, gain: gains[a.id] || 0 }));
    try { await this.env.DB.prepare("UPDATE villa_modes_joueurs SET parties = parties + 1, derniere_partie = ? WHERE id = ?").bind(maintenant, p.mode).run(); } catch (e) { console.error("mj", e?.message); }
    this.mjDiffuser(p, "fin", { classement, pot: p.pot, taxe: r.taxe, commission: r.commission });
    this.mjProgrammer();
  };

  // supprimer / retirer un mode : les parties en cours sont annulees et remboursees
  P.mjAnnulerParties = async function (modeId, raison) {
    await this.mjCharger();
    for (const p of Object.values(this.mjP)) if (p.mode === modeId) await this.mjRembourser(p, raison);
  };

  // un mode que personne n'a joue pendant 14 jours disparait (au plus une fois par heure)
  P.mjPurger = async function (maintenant) {
    if (this.mjPurge && maintenant - this.mjPurge < 3600000) return;
    this.mjPurge = maintenant;
    try {
      const vieux = maintenant - M.VIE_INUTILISE_MS;
      const lignes = (await this.env.DB.prepare("SELECT id FROM villa_modes_joueurs WHERE derniere_partie < ? AND parties = 0 AND etat != 'retire'").bind(vieux).all()).results || [];
      for (const { id } of lignes) {
        if (Object.values(this.mjP || {}).some((p) => p.mode === id)) continue;
        await this.env.DB.prepare("UPDATE villa_modes_joueurs SET etat = 'expire' WHERE id = ?").bind(id).run();
      }
    } catch (e) { console.error("mj", e?.message); }
  };

  // ---------------------------------------------------------------- les lectures D1
  P.mjMode = async function (id) {
    if (typeof id !== "string" || id.length > 40) return null;
    const r = await this.env.DB.prepare("SELECT * FROM villa_modes_joueurs WHERE id = ?").bind(id).first();
    if (!r) return null;
    let fiche = null;
    try { fiche = JSON.parse(r.fiche); } catch { return null; }
    return { ...r, fiche };
  };
  P.mjReputations = async function () {
    const rep = {};
    const l = (await this.env.DB.prepare("SELECT createur_id, SUM(note_somme) AS s, SUM(note_n) AS n FROM villa_modes_joueurs WHERE etat IN ('actif','masque') GROUP BY createur_id").bind().all()).results || [];
    for (const x of l) rep[x.createur_id] = { reputation: M.moyenne(x.s, x.n), notes: x.n };
    return rep;
  };
  // la fiche vue par un joueur (jamais de coordonnees, jamais l'identifiant de son createur)
  P.mjVueMode = function (r, moi, rep, parties, joue) {
    const fiche = r.fiche;
    const lieu = M.lieuDe(fiche.type, fiche.lieu);
    const p = Object.values(parties || {}).find((x) => x.mode === r.id);
    return {
      id: r.id, titre: fiche.titre, description: fiche.description, type: fiche.type, lieu: lieu?.nom || fiche.lieu, emoji: lieu?.emoji || "🎮", ville: fiche.ville, villeNom: VV.villeDe(fiche.ville)?.nom || fiche.ville,
      ici: fiche.ville === this.villeId(), tours: fiche.tours, essais: fiche.essais, joueursMin: fiche.joueursMin, joueursMax: fiche.joueursMax, mise: fiche.mise,
      bareme: fiche.bareme, commission: fiche.commission, fenetreMin: fiche.fenetreMin, attenteS: fiche.attenteS,
      createur: { nom: r.createur_nom, reputation: rep?.[r.createur_id]?.reputation || 0, notes: rep?.[r.createur_id]?.notes || 0 }, moi: r.createur_id === moi.id,
      note: M.moyenne(r.note_somme, r.note_n), notes: r.note_n, parties: r.parties, etat: r.etat, aJoue: Boolean(joue), signalements: r.signalements,
      enCours: p ? { etat: p.etat, joueurs: Object.keys(p.joueurs).length, lancement: p.lancement, fin: p.fin || 0 } : null,
    };
  };
}

// toutes les tentatives de tous les joueurs sont faites : inutile d'attendre la fin du temps
function tousFinis(p) {
  const l = Object.values(p.joueurs);
  return l.length > 0 && l.every((j) => !j.enCours && (j.essaisFaits >= p.fiche.essais || j.abandon));
}

// la partie d'un joueur (en attente ou en jeu), ou null
function partieDe(S, id) { return Object.values(S.mjP || {}).find((p) => Object.hasOwn(p.joueurs, id)) || null; }

// ================================================================ les actions
async function actionModes(ws, moi, m, maintenant) {
  const rep = (type, extra = {}) => this.envoyer(ws, { t: "modes-joueurs", type, ...extra });
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  try {
    if (m.action === "mj-catalogue") return rep("catalogue", catalogue.call(this, moi));
    if (!this.mjActif) return refus("Les modes des joueurs ouvrent bientôt.");
    if (!(await this.mjSchema())) return refus("Les modes des joueurs sont indisponibles pour l’instant.");
    await this.mjAvancer(maintenant);
    const admin = moi.role === "admin";
    switch (m.action) {
      case "mj-verifier": {
        const v = M.validerFiche(m.fiche, { noms: await noms.call(this, moi), pseudo: moi.nom });
        return rep("apercu", v.ok ? { ok: true, fiche: v.fiche } : { ok: false, erreur: v.erreur });
      }
      case "mj-creer": return creer.call(this, ws, moi, m, maintenant, rep, refus);
      case "mj-liste": {
        const type = entree(M.TYPES, typeof m.filtre === "string" ? m.filtre : "") ? m.filtre : null;
        const tri = entree(TRIS, typeof m.tri === "string" ? m.tri : "") || TRIS.populaire;
        const l = (await this.env.DB.prepare(`SELECT * FROM villa_modes_joueurs WHERE etat = 'actif' ORDER BY ${tri} LIMIT ${MAX_LISTE * 3}`).bind().all()).results || [];
        const reputations = await this.mjReputations();
        const joues = new Set(((await this.env.DB.prepare("SELECT mode_id FROM villa_modes_scores WHERE membre_id = ?").bind(moi.id).all()).results || []).map((x) => x.mode_id));
        const modes = [];
        for (const r of l) {
          let fiche = null;
          try { fiche = JSON.parse(r.fiche); } catch { continue; }
          if (type && fiche.type !== type) continue;
          modes.push(this.mjVueMode({ ...r, fiche }, moi, reputations, this.mjP, joues.has(r.id)));
          if (modes.length >= MAX_LISTE) break;
        }
        return rep("liste", { modes, partie: partieDe(this, moi.id) ? this.mjVue(partieDe(this, moi.id)) : null });
      }
      case "mj-mes": {
        const l = (await this.env.DB.prepare("SELECT * FROM villa_modes_joueurs WHERE createur_id = ? AND etat IN ('actif','masque') ORDER BY cree_le DESC LIMIT 20").bind(moi.id).all()).results || [];
        const reputations = await this.mjReputations();
        const modes = [];
        for (const r of l) { try { modes.push(this.mjVueMode({ ...r, fiche: JSON.parse(r.fiche) }, moi, reputations, this.mjP, false)); } catch { /* fiche illisible : ignoree */ } }
        return rep("mes", { modes });
      }
      case "mj-supprimer": {
        const r = await this.mjMode(m.id);
        if (!r || (r.createur_id !== moi.id && !admin)) return refus("Mode introuvable.");
        await this.env.DB.prepare("UPDATE villa_modes_joueurs SET etat = 'retire' WHERE id = ?").bind(r.id).run();
        await this.mjAnnulerParties(r.id, "Le mode a été retiré.");
        return rep("supprime", { id: r.id });
      }
      case "mj-jouer": return rejoindre.call(this, ws, moi, m, maintenant, rep, refus);
      case "mj-quitter": {
        const p = partieDe(this, moi.id);
        if (!p) return;
        const j = p.joueurs[moi.id];
        if (p.etat === "attente") {
          delete p.joueurs[moi.id];
          if (j.paye > 0) { p.pot -= j.paye; await this.mjSauver(); await this.cadeau(moi.id, { cle: `mjq:${p.id}`, argent: j.paye, titre: "↩️ Mode quitté", texte: `Vous quittez « ${p.fiche.titre} » avant le départ : mise rendue (${f(j.paye)}).` }); }
          if (!Object.keys(p.joueurs).length) { delete this.mjP[p.id]; this.mjProgrammer(); }
          await this.mjSauver();
          this.mjDiffuser(p);
          return rep("quitte", {});
        }
        j.abandon = true;                                    // en jeu : la mise reste dans la cagnotte
        await this.mjSauver();
        return rep("quitte", {});
      }
      case "mj-partie": { const p = partieDe(this, moi.id); return rep("partie", { partie: p ? this.mjVue(p) : null }); }
      case "mj-partir": return partir.call(this, ws, moi, m, maintenant, rep, refus);
      case "mj-classement": {
        const r = await this.mjMode(m.id);
        if (!r) return refus("Mode introuvable.");
        const sens = M.TYPES[r.fiche.type].sens === "bas" ? "ASC" : "DESC";
        const l = (await this.env.DB.prepare(`SELECT nom, score FROM villa_modes_scores WHERE mode_id = ? ORDER BY score ${sens}, quand ASC LIMIT 10`).bind(r.id).all()).results || [];
        return rep("classement", { id: r.id, titre: r.fiche.titre, typeMode: r.fiche.type, classement: l.map((x, i) => ({ rang: i + 1, nom: x.nom, score: x.score })) });
      }
      case "mj-noter": {
        const r = await this.mjMode(m.id);
        if (!r || r.etat === "retire") return refus("Mode introuvable.");
        if (r.createur_id === moi.id) return refus("Vous ne pouvez pas noter votre propre mode.");
        if (!M.noteValide(m.note)) return refus("Une note va de 1 à 5.");
        const a = await this.env.DB.prepare("SELECT 1 AS x FROM villa_modes_scores WHERE mode_id = ? AND membre_id = ?").bind(r.id, moi.id).first();
        if (!a) return refus("Terminez une partie de ce mode avant de le noter.");
        const dejaNote = await this.env.DB.prepare("SELECT 1 AS x FROM villa_modes_notes WHERE mode_id = ? AND membre_id = ?").bind(r.id, moi.id).first();
        if (dejaNote) return refus("Vous avez déjà noté ce mode.");
        await this.env.DB.prepare("INSERT INTO villa_modes_notes (mode_id, membre_id, note) VALUES (?, ?, ?)").bind(r.id, moi.id, m.note).run();
        await this.env.DB.prepare("UPDATE villa_modes_joueurs SET note_somme = note_somme + ?, note_n = note_n + 1 WHERE id = ?").bind(m.note, r.id).run();
        const apres = await this.mjMode(r.id);
        return rep("note", { id: r.id, note: M.moyenne(apres.note_somme, apres.note_n), notes: apres.note_n });
      }
      case "mj-signaler": {
        const r = await this.mjMode(m.id);
        if (!r || r.etat === "retire") return refus("Mode introuvable.");
        if (r.createur_id === moi.id) return refus("Vous ne pouvez pas signaler votre propre mode.");
        const motif = nettoyer(m.motif, MOTIF_MAX) || "Sans motif";
        const deja = await this.env.DB.prepare("SELECT 1 AS x FROM villa_modes_signalements WHERE mode_id = ? AND membre_id = ?").bind(r.id, moi.id).first();
        if (deja) return refus("Vous avez déjà signalé ce mode.");
        await this.env.DB.prepare("INSERT INTO villa_modes_signalements (mode_id, membre_id, motif, quand) VALUES (?, ?, ?, ?)").bind(r.id, moi.id, motif, maintenant).run();
        const n = (await this.env.DB.prepare("SELECT COUNT(*) AS n FROM villa_modes_signalements WHERE mode_id = ?").bind(r.id).first())?.n || 0;
        const masque = n >= M.SEUIL_SIGNALEMENTS && r.etat === "actif";
        await this.env.DB.prepare("UPDATE villa_modes_joueurs SET signalements = ?, etat = CASE WHEN ? THEN 'masque' ELSE etat END WHERE id = ?").bind(n, masque ? 1 : 0, r.id).run();
        if (masque) await this.mjAnnulerParties(r.id, "Le mode a été masqué après des signalements.");
        return rep("signale", { id: r.id, masque });
      }
      // ---- la moderation (administrateur)
      case "mj-moderation": {
        if (!admin) return refus("Réservé à l’administration.");
        const l = (await this.env.DB.prepare("SELECT * FROM villa_modes_joueurs WHERE signalements > 0 OR etat = 'masque' ORDER BY signalements DESC LIMIT 50").bind().all()).results || [];
        const reputations = await this.mjReputations();
        const modes = [];
        for (const r of l) {
          let fiche = null;
          try { fiche = JSON.parse(r.fiche); } catch { continue; }
          const motifs = ((await this.env.DB.prepare("SELECT motif FROM villa_modes_signalements WHERE mode_id = ? ORDER BY quand DESC LIMIT 10").bind(r.id).all()).results || []).map((x) => x.motif);
          modes.push({ ...this.mjVueMode({ ...r, fiche }, moi, reputations, this.mjP, false), motifs, createurId: r.createur_id });
        }
        const interdits = (await this.env.DB.prepare("SELECT membre_id, raison FROM villa_modes_interdits ORDER BY quand DESC LIMIT 50").bind().all()).results || [];
        return rep("moderation", { modes, interdits });
      }
      case "mj-retirer": case "mj-retablir": {
        if (!admin) return refus("Réservé à l’administration.");
        const r = await this.mjMode(m.id);
        if (!r) return refus("Mode introuvable.");
        if (m.action === "mj-retirer") {
          await this.env.DB.prepare("UPDATE villa_modes_joueurs SET etat = 'retire' WHERE id = ?").bind(r.id).run();
          await this.mjAnnulerParties(r.id, "Le mode a été retiré par l’administration.");
        } else await this.env.DB.prepare("UPDATE villa_modes_joueurs SET etat = 'actif' WHERE id = ? AND etat IN ('masque','retire')").bind(r.id).run();
        return rep(m.action === "mj-retirer" ? "retire" : "retabli", { id: r.id });
      }
      case "mj-interdire": case "mj-autoriser": {
        if (!admin) return refus("Réservé à l’administration.");
        const membre = Number(m.membre);
        if (!Number.isInteger(membre) || membre <= 0) return refus("Compte invalide.");
        if (m.action === "mj-interdire") await this.env.DB.prepare("INSERT OR REPLACE INTO villa_modes_interdits (membre_id, raison, quand) VALUES (?, ?, ?)").bind(membre, nettoyer(m.raison, MOTIF_MAX) || "Sanction", maintenant).run();
        else await this.env.DB.prepare("DELETE FROM villa_modes_interdits WHERE membre_id = ?").bind(membre).run();
        return rep("interdit", { membre, interdit: m.action === "mj-interdire" });
      }
      default:
    }
  } catch (e) {
    console.error("mj", e?.message);
    return refus("Les modes des joueurs ont rencontré un problème. Réessayez dans un instant.");
  }
}

function catalogue(moi) {
  return {
    actif: Boolean(this.mjActif), ville: this.villeId(), admin: moi.role === "admin",
    types: Object.values(M.TYPES).map((t) => ({ ...t, lieux: M.lieuxDe(t.id) })),
    baremes: Object.entries(M.BAREMES).map(([id, b]) => ({ id, nom: b.nom, parts: b.parts })),
    limites: M.LIMITES, commissionMax: M.COMMISSION_MAX, taxe: M.TAXE, maxActifs: M.MAX_ACTIFS, delaiCreationMs: M.DELAI_CREATION_MS, seuilSignalements: M.SEUIL_SIGNALEMENTS,
  };
}

// les noms des AUTRES joueurs : ceux qui sont en ligne et les createurs deja connus
async function noms(moi) {
  const s = new Set();
  for (const e of this.etats.values()) if (e?.id !== moi.id && e?.nom) s.add(String(e.nom));
  try {
    for (const r of (await this.env.DB.prepare("SELECT DISTINCT createur_nom AS n FROM villa_modes_joueurs WHERE createur_id != ? LIMIT 300").bind(moi.id).all()).results || []) s.add(String(r.n));
  } catch { /* table pas encore la */ }
  return [...s];
}

async function creer(ws, moi, m, maintenant, rep, refus) {
  if (this.muets?.[moi.id] > maintenant) return refus("Vous êtes en pause de discussion : vous ne pouvez pas créer de mode pour l’instant.");
  if (await this.env.DB.prepare("SELECT 1 AS x FROM villa_modes_interdits WHERE membre_id = ?").bind(moi.id).first()) return refus("Votre compte ne peut plus créer de mode.");
  const v = M.validerFiche(m.fiche, { noms: await noms.call(this, moi), pseudo: moi.nom });
  if (!v.ok) return refus(v.erreur);
  const delai = Number.isFinite(this.env?.MJ_DELAI_MS) && this.env.MODE_ESSAI ? this.env.MJ_DELAI_MS : M.DELAI_CREATION_MS;
  const etat = await this.env.DB.prepare("SELECT COUNT(*) AS n, MAX(cree_le) AS dernier FROM villa_modes_joueurs WHERE createur_id = ? AND etat IN ('actif','masque')").bind(moi.id).first();
  if ((etat?.n || 0) >= M.MAX_ACTIFS) return refus(`Vous avez déjà ${M.MAX_ACTIFS} modes actifs : supprimez-en un d’abord.`);
  if (etat?.dernier && maintenant - etat.dernier < delai) return refus(`Patientez ${Math.ceil((delai - (maintenant - etat.dernier)) / 60000)} min avant de créer un autre mode.`);
  const id = `m${maintenant.toString(36)}${crypto.randomUUID().slice(0, 6)}`;
  await this.env.DB.prepare("INSERT INTO villa_modes_joueurs (id, createur_id, createur_nom, fiche, etat, cree_le, derniere_partie) VALUES (?, ?, ?, ?, 'actif', ?, ?)")
    .bind(id, moi.id, String(moi.nom || "").slice(0, 24), JSON.stringify(v.fiche), maintenant, maintenant).run();
  return rep("cree", { id, fiche: v.fiche });
}

// rejoindre : la mise va dans la cagnotte (payer() : un prix non fini ou negatif ne passe jamais)
async function rejoindre(ws, moi, m, maintenant, rep, refus) {
  const r = await this.mjMode(m.id);
  if (!r || r.etat !== "actif") return refus("Ce mode n’est plus disponible.");
  const fiche = r.fiche;
  if (fiche.ville !== this.villeId()) return refus(`Ce mode se joue à ${VV.villeDe(fiche.ville)?.nom || fiche.ville} : rendez-vous dans cette ville.`);
  if (partieDe(this, moi.id)) return refus("Vous participez déjà à un mode : terminez-le ou quittez-le d’abord.");
  let p = Object.values(this.mjP).find((x) => x.mode === r.id);
  if (p && p.etat !== "attente") return refus("Une partie de ce mode est en cours : attendez la suivante.");
  if (!p) {
    if (Object.keys(this.mjP).length >= M.PARTIES_PAR_SALLE) return refus("Trop de parties en cours dans cette ville : réessayez dans un instant.");
    p = { id: `${r.id}.${maintenant.toString(36)}`, mode: r.id, fiche, createur: r.createur_id, etat: "attente", lancement: maintenant + fiche.attenteS * 1000, fin: 0, pot: 0, joueurs: {} };
  }
  if (Object.keys(p.joueurs).length >= fiche.joueursMax) return refus("Ce mode est complet.");
  if (fiche.mise > 0 && !this.payer(ws, moi.id, fiche.mise, `la mise de « ${fiche.titre} »`)) return;
  p.joueurs[moi.id] = { nom: String(moi.nom || "").slice(0, 24), paye: fiche.mise, essaisFaits: 0, enCours: false, abandon: false, score: null, t: 0 };
  p.pot += fiche.mise;
  this.mjP[p.id] = p;
  await this.mjSauver();                                  // la cagnotte est ecrite tout de suite
  this.envoyerVie?.(moi.id);
  if (Object.keys(p.joueurs).length >= fiche.joueursMax) await this.mjLancer(p, maintenant);
  else this.mjDiffuser(p);
  this.mjProgrammer();
}

// lancer MA tentative (partie en jeu) : memes conditions de lieu et de monture que l'activite normale, mais pas de droit d'entree au
// profit du joueur : la mise est deja dans la cagnotte ; la location de la monture / la seance se paient a la ville comme d'habitude
async function partir(ws, moi, m, maintenant, rep, refus) {
  const p = partieDe(this, moi.id);
  if (!p || p.etat !== "jeu") return refus("Aucune partie en cours : attendez le lancement.");
  const j = p.joueurs[moi.id];
  if (j.enCours) return refus("Une tentative est déjà en cours.");
  if (j.essaisFaits >= p.fiche.essais || j.abandon) return refus("Plus d’essai pour cette partie.");
  if (moi.volant) return refus("Descendez de votre véhicule d’abord.");
  const ville = this.villeId();
  const fiche = p.fiche;
  if (fiche.type === "course") {
    const piste = entree(C.PISTES, fiche.lieu);
    const geo = piste && C.geometrie(piste);
    if (!piste || !geo || piste.ville !== ville) return refus("Cette piste n’est pas dans cette ville.");
    if (!(this.surRole(moi, piste.role, 8) && this.lieuDeRole(piste.role)?.id === piste.lieu)) return refus("Rendez-vous à l’entrée de la piste pour partir.");
    if (moi.course) return refus("Une course est déjà en cours : terminez-la ou abandonnez.");
    if (moi.loue && moi.loue.fin > maintenant) return refus("Rendez d’abord la monture que vous louez.");
    const mont = Ch.MONTURES[piste.monture];
    const prix = VV.prixVille(ville, mont.prix);
    if (!this.payerVille(ws, moi.id, prix, `la monture du mode (${piste.nom})`)) return;
    moi.loue = { type: piste.monture, fin: maintenant + Math.min(Ch.DUREE_MAX_MS, mont.minutes * 60000) };
    const t0 = maintenant + C.COMPTE_A_REBOURS_MS;
    moi.course = { piste: piste.id, t0, prochain: 1, tour: 0, dernier: t0, ferme: Math.min(t0 + C.DUREE_MAX_MS, p.fin + 60000), modeJ: p.id, tours: fiche.tours };
    j.enCours = true; j.essaisFaits += 1;
    try { ws.serializeAttachment(moi); } catch { /* connexion fermee */ }
    await this.mjSauver();
    this.envoyer(ws, { t: "achat", texte: `${piste.emoji} ${fiche.titre}`, prix });
    this.envoyer(ws, { t: "course", type: "depart", piste: piste.id, nom: fiche.titre, ms: C.COMPTE_A_REBOURS_MS, monture: piste.monture, tours: fiche.tours, points: geo.points, longueur: Math.round(geo.longueur), rayon: C.RAYON_POINT });
    return this.envoyerVie(moi.id);
  }
  // tir
  const stand = entree(S.STANDS, fiche.lieu);
  const ici = stand && this.standsDeLaVille(moi).find((x) => x.stand.id === stand.id);
  if (!stand || !ici) return refus("Ce stand n’est pas dans cette ville.");
  if (!ici.present) return refus("Entrez dans le stand de tir pour tirer.");
  if (moi.tir && maintenant < moi.tir.fin) return refus("Une séance est déjà en cours.");
  const prix = VV.prixVille(ville, stand.prix);
  if (!this.payerVille(ws, moi.id, prix, `la séance du mode (${stand.nom})`)) return;
  const graine = crypto.getRandomValues(new Uint32Array(1))[0];
  moi.tir = { stand: stand.id, graine, t0: maintenant + 1500, deja: [], coups: 0, score: 0, dernier: -1e9, dernierT: -1, fin: maintenant + 1500 + S.dureeTotale(stand) + 4000, modeJ: p.id };
  j.enCours = true; j.essaisFaits += 1;
  try { ws.serializeAttachment(moi); } catch { /* connexion fermee */ }
  await this.mjSauver();
  this.envoyer(ws, { t: "achat", texte: `${stand.emoji} ${fiche.titre}`, prix });
  this.envoyer(ws, { t: "tir", type: "depart", stand: stand.id, nom: fiche.titre, type_stand: stand.type, graine, depart: 1500, cibles: stand.cibles, cadence: stand.cadenceMs, coupsMax: stand.cibles + S.TIRS_EN_PLUS, duree: S.dureeTotale(stand) });
  return this.envoyerVie(moi.id);
}

// le resultat d'une tentative va a la partie (jamais « annonce » par le navigateur : c'est le temps ou le score CALCULE ici)
async function resultat(S, moi, p, score, maintenant) {
  const j = p.joueurs[moi.id];
  if (!j) return;
  j.enCours = false;
  if (score !== null && Number.isFinite(score)) {
    const mieux = !Number.isFinite(j.score) || (p.fiche.type === "course" ? score < j.score : score > j.score);
    if (mieux) { j.score = score; j.t = maintenant; }
    try {
      const sens = M.TYPES[p.fiche.type].sens;
      const avant = await S.env.DB.prepare("SELECT score FROM villa_modes_scores WHERE mode_id = ? AND membre_id = ?").bind(p.mode, moi.id).first();
      if (!avant || (sens === "bas" ? score < avant.score : score > avant.score)) await S.env.DB.prepare("INSERT OR REPLACE INTO villa_modes_scores (mode_id, membre_id, nom, score, quand) VALUES (?, ?, ?, ?, ?)").bind(p.mode, moi.id, String(moi.nom || "").slice(0, 24), Math.round(score), maintenant).run();
    } catch (e) { console.error("mj", e?.message); }
  }
  await S.mjSauver();
  S.mjDiffuser(p);
  if (tousFinis(p)) await S.mjClore(p, maintenant);
}

// ---------------------------------------------------------------- la course du mode : memes controles que crs-point (ville-courses.js)
async function courseDuMode(ws, moi, m, maintenant) {
  const c = moi.course;
  const p = this.mjP?.[c.modeJ] || (await this.mjCharger(), this.mjP?.[c.modeJ]);
  const fin = async (type, extra = {}) => { moi.course = null; this.envoyer(ws, { t: "course", type, ...extra }); if (p) await resultat(this, moi, p, null, maintenant); };
  if (!p || p.etat !== "jeu") { moi.course = null; return this.envoyer(ws, { t: "course", type: "annulee", raison: "La partie est terminée." }); }
  if (m.action === "crs-abandon") return fin("abandon");
  const piste = C.PISTES[c.piste];
  const geo = C.geometrie(piste);
  if (maintenant > c.ferme) return fin("abandon", { raison: "temps" });
  if (maintenant < c.t0 - 200) return this.envoyer(ws, { t: "erreur", message: "Attendez le départ." });
  const i = Math.floor(Number(m.i));
  if (!Number.isInteger(i) || i !== c.prochain % C.POINTS) return;
  if (!(moi.loue && moi.loue.fin > maintenant && moi.a === Ch.MONTURES[piste.monture].code)) return fin("annulee", { raison: "Vous n’êtes plus sur la monture de la piste : course annulée." });
  const w = { x: V_x(geo.points[i]), z: V_z(geo.points[i]) };
  if (dist({ x: moi.x, z: moi.z }, w) > C.RAYON_SERVEUR) return;
  const prec = (i + C.POINTS - 1) % C.POINTS;
  if (maintenant - c.dernier < C.tempsMinSegment(piste, geo, prec)) return fin("annulee", { raison: "Temps impossible : course annulée." });
  c.dernier = maintenant;
  c.prochain = i + 1;
  if (i !== 0) return this.envoyer(ws, { t: "course", type: "point", i, prochain: c.prochain % C.POINTS, tour: c.tour });
  c.tour += 1;
  if (c.tour < c.tours) return this.envoyer(ws, { t: "course", type: "tour", tour: c.tour, tours: c.tours, ms: maintenant - c.t0 });
  const ms = maintenant - c.t0;
  if (ms < C.tempsMinimum({ ...piste, tours: c.tours }, geo)) return fin("annulee", { raison: "Temps impossible : course annulée." });
  moi.course = null;
  this.envoyer(ws, { t: "course", type: "arrivee", piste: piste.id, nom: p.fiche.titre, ms, texte: C.formatTemps(ms), rang: 0, record: false, perso: false, prime: 0, lignes: ["Résultat enregistré pour le mode : le classement tombe à la fin de la partie."], classement: [] });
  await resultat(this, moi, p, ms, maintenant);
}
const V_x = (pt) => V.versMonde(pt.x, pt.z).x;
const V_z = (pt) => V.versMonde(pt.x, pt.z).z;

// ---------------------------------------------------------------- la seance de tir du mode : le score est CELUI du serveur (T.score, coup par coup)
async function finDuTir(ws, moi, m, maintenant) {
  const T = moi.tir;
  const stand = S.STANDS[T.stand];
  const p = this.mjP?.[T.modeJ] || (await this.mjCharger(), this.mjP?.[T.modeJ]);
  moi.tir = null;
  if (!p || p.etat !== "jeu") return this.envoyer(ws, { t: "tir", type: "abandon" });
  if (maintenant < T.t0 + S.dureeTotale(stand) - S.FIN_MS - 500 && T.coups < stand.cibles + S.TIRS_EN_PLUS) {          // il part avant la fin : rien
    this.envoyer(ws, { t: "tir", type: "abandon" });
    return resultat(this, moi, p, null, maintenant);
  }
  this.envoyer(ws, { t: "tir", type: "fin", stand: stand.id, nom: p.fiche.titre, score: T.score, max: S.SCORE_MAX(stand), prime: 0, classement: [] });
  await resultat(this, moi, p, T.score, maintenant);
}
