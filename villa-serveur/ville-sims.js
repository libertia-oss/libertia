// Les competences facon Sims (lib/jeux/competences-sims.js) : une seance d'entrainement se lance sur place, le serveur
// ajoute le temps a chaque position recue tant qu'on reste au bon endroit (au plus 25 s par ecart), et la seance
// s'arrete seule si l'on s'en va, apres 45 minutes, ou a la deconnexion.
// Messages { t: "vie", action: "sims-liste" | "sims-debut" | "sims-fin" } ; reponse { t: "sims", ... }.
import * as V from "../lib/jeux/ville.js";
import * as S from "../lib/jeux/competences-sims.js";

export function installerSims(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), sims: actionSims };

  // est-on au bon endroit pour cette competence ?
  P.lieuSims = function (moi, comp) {
    const C = S.COMPETENCES[comp];
    if (!C || !V.dansZone(moi.x, moi.z)) return false;
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    for (const ou of C.ou) {
      if (ou === "maison") {
        const p = this.pv.parcelleDe(l.x, l.z);
        if (p && this.habite?.(p.id, moi.id)) return true;
      } else {
        const L = this.pv.lieu(ou);
        if (L && l.x > L.x0 - 3 && l.x < L.x1 + 3 && l.z > L.z0 - 3 && l.z < L.z1 + 3) return true;
      }
    }
    return false;
  };

  P.vueSims = function (id) {
    const v = this.vieDe(id);
    const c = v?.competencesSims || {};
    const seance = this.etats.get(id)?.seanceSims || null;
    return {
      t: "sims",
      liste: Object.entries(S.COMPETENCES).map(([k, C]) => ({ id: k, nom: C.nom, emoji: C.emoji, texte: C.texte, ou: C.ou, minutes: Math.floor(c[k] || 0), niveau: S.niveauDe(c[k]), progres: S.progres(c[k]) })),
      seance: seance ? { comp: seance.comp, depuis: seance.debut } : null,
    };
  };

  // appele a chaque position recue (index.js) : le temps de la seance en cours
  P.tickSims = function (moi, t) {
    const s = moi.seanceSims;
    if (!s) return;
    const v = this.vieDe(moi.id);
    if (!v) return;
    if (!this.lieuSims(moi, s.comp)) { this.finSims(moi, "Vous êtes parti·e : la séance s’arrête."); return; }
    const dt = t - (s.vu || t);
    s.vu = t;
    if (dt > 0 && dt <= S.PAS_MAX_MS) {
      v.competencesSims = v.competencesSims || {};
      const avant = S.niveauDe(v.competencesSims[s.comp]);
      v.competencesSims[s.comp] = (v.competencesSims[s.comp] || 0) + dt / 60000;
      const apres = S.niveauDe(v.competencesSims[s.comp]);
      this.garderVie(moi.id);
      if (apres > avant) {
        const C = S.COMPETENCES[s.comp];
        this.envoyerA(moi.id, { t: "niveau-competence", comp: s.comp, niveau: apres });
        this.gagner(moi.id, { ...S.recompense(apres), sansHumeur: true }, `${C.emoji} ${C.nom} : niveau ${apres} !`);
      }
    }
    if (t - s.debut > S.SEANCE_MAX_MS) this.finSims(moi, "45 minutes d’entraînement : une pause s’impose ! Relancez une séance quand vous voulez.");
  };

  P.finSims = function (moi, raison) {
    if (!moi.seanceSims) return;
    moi.seanceSims = null;
    this.envoyerA(moi.id, { ...this.vueSims(moi.id), fin: raison || "" });
  };

  // le bonus d'une competence (1 = aucun)
  P.bonusSims = function (id, comp) { return S.bonus(this.vieDe(id)?.competencesSims?.[comp]); };
}

async function actionSims(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  // un joueur immobile n'envoie pas de position : sa vie a pu quitter la memoire (tickSims ne compte rien sans elle)
  if (!this.vieDe(moi.id)) await this.chargerVie(moi.id);
  switch (m.action) {
    case "sims-liste": return this.envoyer(ws, this.vueSims(moi.id));
    case "sims-debut": {
      const comp = String(m.comp);
      const C = S.COMPETENCES[comp];
      if (!C) return;
      if (S.niveauDe(this.vieDe(moi.id)?.competencesSims?.[comp]) >= S.NIVEAUX) return refus(`${C.nom} : niveau maximum atteint !`);
      if (!this.lieuSims(moi, comp)) return refus(`On s’entraîne en ${C.nom.toLowerCase()} : ${C.ou.map((o) => (o === "maison" ? "chez soi" : this.pv.lieu(o)?.nom || o)).join(", ")}.`);
      moi.seanceSims = { comp, debut: maintenant, vu: maintenant };
      this.garderEtat(ws, moi);   // la seance survit a la mise en veille du serveur
      return this.envoyer(ws, this.vueSims(moi.id));
    }
    case "sims-fin":
      return this.finSims(moi, "Séance terminée.");
    // le battement du navigateur pendant une seance (un joueur immobile n'envoie pas de position)
    case "sims-tick":
      this.tickSims(moi, maintenant);
      this.garderEtat(ws, moi);
      return;
    default:
  }
}
