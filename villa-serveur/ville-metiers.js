// Les competences (ateliers de la villa finis), les metiers de la ville et l'IA qu'on cree. Cote serveur : c'est ici qu'on
// verifie les diplomes (la base du site : defis resolus), qu'on paie les services et qu'on fait voyager l'IA.
// Messages : { t: "vie", action: "metier-liste" | "metier-postuler" | "metier-quitter" | "metier-travailler" | "ia-creer" |
// "ia-mission" | "ia-recolter" | "ia-ameliorer" } ; reponses { t: "metiers", ... } mis a jour a chaque changement.
import * as V from "../lib/jeux/ville.js";
import * as C from "../lib/jeux/competences.js";
import { entree } from "../lib/jeux/surs.js";
import * as Vie from "../lib/jeux/vie.js";
import * as E from "../lib/jeux/evenements.js";
import * as Eco from "../lib/jeux/economie.js";
import * as EL from "../lib/jeux/economie-libre.js";
import { lieuxPropresDe } from "../lib/jeux/villes.js";

const alea = ([a, b]) => a + Math.floor(Math.random() * (b - a + 1));

export function installerMetiers(Villa) {
  const P = Villa.prototype;

  // Les competences d'un membre : on interroge la base du site (au plus une fois par minute), et une competence gagnee
  // est gardee pour de bon (meme si le bureau ajoute de nouveaux defis plus tard).
  P.competencesDe = async function (id, force = false) {
    const v = this.vieDe(id) || await this.chargerVie(id);
    const admin = this.etats.get(id)?.role === "admin";
    const t = Date.now();
    this.cacheCompetences = this.cacheCompetences || new Map();
    const c = this.cacheCompetences.get(id);
    let progres = c?.progres;
    if (!progres || force || t - c.t > 60000) {
      progres = {};
      try {
        await this.schema();
        const r = await this.env.DB.prepare(
          `SELECT d.section AS section, COUNT(*) AS total, SUM(CASE WHEN r.resolu_le IS NOT NULL THEN 1 ELSE 0 END) AS fait
           FROM villa_defis d LEFT JOIN villa_reponses r ON r.defi_id = d.id AND r.membre_id = ?
           WHERE d.actif = 1 GROUP BY d.section`,
        ).bind(id).all();
        for (const x of r.results || []) progres[x.section] = { total: x.total, fait: x.fait || 0 };
      } catch (e) { console.warn("competences", e?.message); }
      this.cacheCompetences.set(id, { t, progres });
    }
    let nouveau = false;
    v.competences = v.competences || {};
    for (const [slug, p] of Object.entries(progres)) if (C.COMPETENCES[slug] && p.total > 0 && p.fait >= p.total && !v.competences[slug]) { v.competences[slug] = t; nouveau = true; }
    if (nouveau) this.garderVie(id);
    return { acquises: admin ? Object.fromEntries(Object.keys(C.COMPETENCES).map((k) => [k, true])) : { ...v.competences }, progres, nouveau };
  };

  P.aCompetence = async function (id, slugs) {
    const { acquises } = await this.competencesDe(id);
    return [].concat(slugs).some((s) => acquises[s]);
  };

  P.vueMetiers = async function (id) {
    const v = this.vieDe(id);
    if (!v) return null;
    const { acquises, progres } = await this.competencesDe(id);
    const t = Date.now();
    const ia = v.ia ? { nom: v.ia.nom, niveau: C.niveauIA(v.ia.xp), xp: v.ia.xp, mission: v.ia.mission ? { id: v.ia.mission.id, reste: Math.max(0, v.ia.mission.fin - t), pret: v.ia.mission.fin <= t } : null, prixAmelioration: C.IA.amelioration(C.niveauIA(v.ia.xp)) } : null;
    // qui est en poste en ce moment (joueurs connectes) : « au comptoir » dans les commerces
    const postes = {};
    for (const e of this.etats.values()) { const em = this.vieDe(e.id)?.emploi; if (em && this.metier(em.id)) (postes[em.id] = postes[em.id] || []).push(e.nom); }
    return {
      postes,
      t: "metiers", emploi: v.emploi || null, emplois: this.vuePostes(id, v, t), police: v.metier === "police", attente: Math.max(0, (v.quitteLe || 0) + C.DELAI_REEMBAUCHE_MS * this.echelle() - t),
      competences: Object.fromEntries(Object.keys(C.COMPETENCES).map((k) => [k, { acquise: Boolean(acquises[k]), fait: progres[k]?.fait || 0, total: progres[k]?.total || 0 }])),
      ia, prochain: v.emploi ? Math.max(0, (v.dernierService || 0) + (this.metier(v.emploi.id)?.pause || 0) * this.echelle() - t) : 0,
      ...this.vueEmploi(id, v),
    };
  };
  // le salaire du prochain service (grade, IA), le grade, le plafond du jour : ce que montre l'appli Emplois
  P.salaireDe = function (v, M, id) {
    const g = Eco.gradeDe(v.anciennete?.[id]);
    const bonus = v.ia && M.competence ? 1 + Eco.BONUS_IA_SALAIRE * C.niveauIA(v.ia.xp) : 1;
    return Math.round(M.salaire * g.coef * bonus);
  };
  P.vueEmploi = function (id, v) {
    const e = this.ecoDe(id);
    const admin = this.etats.get(id)?.role === "admin";
    const M = v.emploi && this.metier(v.emploi.id);
    const g = Eco.gradeDe(v.anciennete?.[v.emploi?.id]);
    return {
      paye: M ? this.salaireDe(v, M, v.emploi.id) : 0,
      grade: M ? { rang: g.rang, nom: g.nom, services: v.anciennete?.[v.emploi.id] || 0, suivant: g.suivant } : null,
      plafond: admin ? null : { gagne: e.gagne, max: Eco.plafondActivite(Vie.niveauDe(v.xp)), impot: e.impot },
      pauseMs: M ? Math.round(M.pause * this.echelle()) : 0,
    };
  };
  P.envoyerMetiers = async function (id) {
    const msg = await this.vueMetiers(id);
    if (msg) this.envoyerA(id, msg);
  };

  P.actionMetier = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const l = this.posLocale(moi);
    const pres = (id, marge = 8) => {
      const L = this.pv.lieu(id) || lieuxPropresDe(this.villeId()).find((q) => q.id === id);
      return Boolean(l && L && l.x > L.x0 - marge && l.x < L.x1 + marge && l.z > L.z0 - marge && l.z < L.z1 + marge);
    };
    const admin = moi.role === "admin";
    const fini = async () => { this.garderVie(moi.id); this.envoyerVie(moi.id); await this.envoyerMetiers(moi.id); };
    switch (m.action) {
      case "metier-liste": this.jugerPostes(moi.id, v, maintenant); return fini();
      // (essais en local seulement : accorde une competence, sans passer par les defis de la villa)
      case "competence-essai": {
        if (!this.env.MODE_ESSAI) return;
        // remet a zero les recompenses, le courrier, les virements, les vols (pour rejouer les essais)
        if (m.reinit) {
          // (les drapeaux de migration restent : jamais deux fois le bonus de lancement ni les 10 000 000 F de l'admin)
          v.recomp = Object.fromEntries(Object.entries(v.recomp || {}).filter(([k]) => k === Vie.BONUS_LANCEMENT.cle || k === Vie.FORTUNE_ADMIN.cle)); v.courrier = []; v.virements = []; v.virJour = { jour: "", ways: 0, banque: 0 }; v.activite = { jour: "", connexions: 0, ms: 0, vu: 0 };
          v.profil = {}; v.eco = null; v.anciennete = {}; v.dernierService = 0; v.emploi = null; v.emplois = []; v.quitteLe = 0; v.renvoyes = {}; v.faillite = null; v.hotel = null;
          v.volees = {}; v.vehicules = [Vie.VEHICULE_OFFERT]; v.degats = {}; v.inventaire = {}; v.frigo = {}; v.colis = {}; v.soinsAnimaux = {};
          const c = (await this.ctx.storage.get("campagnes")) || {};
          c.pionniers = (c.pionniers || []).filter((x) => x !== moi.id);
          await this.ctx.storage.put("campagnes", c);
          await this.ctx.storage.delete("idees");
          return fini();
        }
        if (m.xp) { v.xp = Math.max(0, Math.min(1e7, Number(m.xp) || 0)); return fini(); }
        // rejoue la campagne des numeros 1 (efface son drapeau, puis la relance)
        if (m.numero1) {
          const c = (await this.ctx.storage.get("campagnes")) || {};
          delete c[E.NUMERO1.cle];
          await this.ctx.storage.put("campagnes", c);
          for (const [k] of Object.entries(v.recomp)) if (k.startsWith(E.NUMERO1.cle)) delete v.recomp[k];
          await this.campagneNumero1(Date.now());
          return fini();
        }
        // decale l'heure de la fete : "avant" (heure reelle), "ouvert" (19 h 31), "encours" (20 h 02)
        if (m.fete) {
          this.decalageFete = m.fete === "reel" ? 0 : (m.fete === "encours" ? E.FETE.debut + 120000 : E.FETE.ouverture + 60000) - Date.now();
          await this.ctx.storage.delete("fetePhase");
          this.fetePhase = null;
          return fini();
        }
        if (m.entreprises) { await this.chargerEntreprises(); delete this.entreprises[moi.id]; this.garderEntreprises(); this.diffuserGalerie?.(); v.apps = {}; return fini(); }
        if (m.vehiculesInit) { v.vehicules = (v.vehicules || []).slice(0, 1); v.degats = {}; return fini(); }
        if (m.sacAnimaux) { v.soinsAnimaux = {}; return fini(); }      // (vide le sac de soins : le plafond de 60 par produit bloque les passages suivants d'un banc)
        if (m.vehicule) { if (!entree(Vie.VEHICULES, String(m.vehicule))) return; v.vehicules = [...new Set([...(v.vehicules || []), String(m.vehicule)])]; return fini(); }
        if (m.besoins) { const n = typeof m.besoins === "number" && m.besoins > 1 ? Math.min(100, m.besoins) : 90; for (const k of Object.keys(v.besoins)) v.besoins[k] = n; return fini(); }
        if (m.eco) { const e = this.ecoDe(moi.id); Object.assign(e, m.eco); return fini(); }
        if (m.anciennete) { v.anciennete = { ...(v.anciennete || {}), ...m.anciennete }; return fini(); }
        if (m.argent) { v.argent = Math.max(0, Math.min(1e10, Number(m.argent) || 0)); return fini(); }
        if (m.retirer) { v.competences = {}; v.emploi = null; v.emplois = []; v.ia = null; v.quitteLe = 0; return fini(); }
        if (!entree(C.COMPETENCES, String(m.competence))) return;
        v.competences = { ...(v.competences || {}), [String(m.competence)]: maintenant };
        return fini();
      }
      case "metier-postuler": {
        const M = this.metier(String(m.id));
        if (!M) return;
        if (v.metier === "police") return refus("Vous êtes policier : démissionnez d’abord (téléphone, appli Emplois).");
        // (plus de maximum de postes : on peut en cumuler autant qu'on veut, mais chacun a ses horaires et son objectif par jour)
        const postes = this.emploisDe(v);
        if (postes.some((p) => p.id === String(m.id))) return refus(`Vous êtes déjà ${M.nom.toLowerCase()}.`);
        { const reste = (v.quitteLe || 0) + C.DELAI_REEMBAUCHE_MS * this.echelle() - maintenant; if (reste > 0) return refus(`Vous avez quitté un poste il y a peu : attendez encore ${Math.ceil(reste >= 3600000 ? reste / 3600000 : reste / 60000)} ${reste >= 3600000 ? "h" : "min"} avant d’en prendre un autre.`); }
        { const reste = (v.renvoyes?.[String(m.id)] || 0) - maintenant; if (reste > 0) return refus(`Vous avez été licencié·e de ce poste : il est fermé pour vous encore ${Math.ceil(reste / 3600000)} h.`); }
        if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
        if (M.lieu && !pres(M.lieu) && !admin) return refus(`On postule sur place : ${M.ou}.`);
        if (M.competence && !(await this.aCompetence(moi.id, M.competence))) {
          return refus(`Il faut avoir fini l’atelier « ${C.COMPETENCES[M.competence].nom} » à la villa pour ce métier.`);
        }
        const h = EL.horaireDe(String(m.id), M);
        postes.push({ id: String(m.id), depuis: maintenant, faits: { jour: Vie.jourDe(maintenant), n: 0 }, avert: 0, serie: 0, dernier: 0 });
        this.syncEmploi(v);
        v.dernierService = 0;
        this.envoyer(ws, { t: "achat", texte: `${M.emoji} Vous êtes embauché(e) : ${M.nom} ! Horaires ${EL.texteHoraire(h)} · objectif ${EL.objectifDe(M)} service(s) par jour (3 jours manqués = licenciement).`, prix: 0 });
        this.objectif(moi.id, "emploi");
        this.premierEmploi(moi.id).catch((e) => console.error("premier emploi", e?.message));
        return fini();
      }
      case "metier-quitter": {
        const postes = this.emploisDe(v);
        if (!postes.length) return;
        // sans « id » (l'ancienne appli Emplois), on quitte le premier poste
        const p = (m.id && postes.find((x) => x.id === String(m.id))) || postes[0];
        v.emplois = postes.filter((x) => x !== p);
        this.syncEmploi(v);
        v.quitteLe = maintenant;
        this.envoyer(ws, { t: "achat", texte: `👋 Vous avez quitté votre poste (${this.metier(p.id)?.nom || p.id}).`, prix: 0 });
        return fini();
      }
      case "metier-travailler": {
        if (!this.emploisDe(v).length) return refus("Vous n’avez pas d’emploi : postulez (téléphone, appli Emplois).");
        const renvois = this.jugerPostes(moi.id, v, maintenant);
        const restants = this.emploisDe(v);
        if (renvois.length && !restants.length) return fini();
        // le poste : celui qu'on demande, sinon le premier qu'on peut tenir ici et maintenant (sur place, dans ses horaires)
        const tenable = (p) => { const M = this.metier(p.id); return M && (!M.lieu || admin || pres(M.lieu)) && (!this.horairesActifs() || EL.dansHoraire(EL.heureDe(maintenant), EL.horaireDe(p.id, M))); };
        const poste = (m.id && restants.find((x) => x.id === String(m.id))) || restants.find(tenable) || restants[0];
        const M = poste && this.metier(poste.id);
        if (!M) return refus("Vous n’avez pas d’emploi : postulez (téléphone, appli Emplois).");
        if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
        if (M.lieu && !pres(M.lieu) && !admin) return refus(`Votre poste est ici : ${M.ou}.`);
        if (this.horairesActifs()) { const h = EL.horaireDe(poste.id, M); if (!EL.dansHoraire(EL.heureDe(maintenant), h)) return refus(`Hors horaires : ${M.nom} travaille ${EL.texteHoraire(h)} (heure de Soléra).`); }
        if (M.competence && !(await this.aCompetence(moi.id, M.competence))) return refus("Votre compétence n’est plus valide.");
        // (toutes les verifications sont APRES le dernier await : deux clics presque en meme temps ne paient qu'une fois)
        if (maintenant - (poste.dernier || 0) < M.pause * this.echelle()) return refus("Un peu de patience avant le prochain service.");
        if (v.besoins.energie < Eco.ENERGIE_MIN_TRAVAIL) return refus("Vous êtes trop fatigué·e pour travailler : dormez, ou buvez un café d’abord.");
        if (v.besoins.faim < Eco.FAIM_MIN_TRAVAIL) return refus("Vous avez trop faim pour travailler : mangez d’abord.");
        const eco = this.ecoDe(moi.id);
        const plafond = Eco.plafondActivite(Vie.niveauDe(v.xp));
        if (!admin && !M.competence && eco.gagne >= plafond) return refus(`Plafond de revenus du jour atteint (${Vie.francs(plafond)}) : revenez demain, ou faites travailler vos entreprises.`);
        // les metiers du numerique : au plus 5 services payes par jour, tous postes confondus (cumuler les postes ne multiplie rien)
        if (M.competence && !admin && (eco.numeriques || 0) >= EL.SERVICES_NUMERIQUES_JOUR) return refus(`Vous avez déjà fait ${EL.SERVICES_NUMERIQUES_JOUR} services de métiers du numérique aujourd’hui : revenez demain.`);
        poste.dernier = maintenant;
        v.dernierService = maintenant;
        if (!poste.faits || poste.faits.jour !== Vie.jourDe(maintenant)) poste.faits = { jour: Vie.jourDe(maintenant), n: 0 };
        poste.faits.n++;
        if (M.competence) eco.numeriques = (eco.numeriques || 0) + 1;
        v.anciennete = v.anciennete || {};
        const avant = Eco.gradeDe(v.anciennete[poste.id]).rang;
        const salaire = this.salaireDe(v, M, poste.id);
        v.anciennete[poste.id] = (v.anciennete[poste.id] || 0) + 1;
        this.ajouterBesoins(moi.id, { energie: -(M.energie || 4), faim: -2 });
        // metiers du numerique : un service toutes les 5 h, paye en entier (ni plafond du jour ni impot), comme avant le 26/10
        const activite = !M.competence;
        const recu = this.gagner(moi.id, { argent: salaire, xp: M.xp, compte: "services", activite }, `${M.emoji} ${M.nom}`);
        const impot = admin || !activite ? 0 : eco.dernier?.impot || 0;
        this.envoyer(ws, { t: "achat", texte: `${M.emoji} Service terminé : +${recu.toLocaleString("fr-FR")} F${impot ? ` (impôt ${impot.toLocaleString("fr-FR")} F déjà retiré)` : ""}${activite && eco.dernier?.plafonne ? " · plafond du jour atteint" : ""} · objectif du jour ${poste.faits.n}/${EL.objectifDe(M)}`, prix: 0 });
        const apres = Eco.gradeDe(v.anciennete[poste.id]);
        if (apres.rang > avant) this.envoyer(ws, { t: "achat", texte: `🎖️ Promotion : ${apres.nom} (salaire ×${apres.coef})`, prix: 0 });
        return fini();
      }
      // ---------------- l'IA (ateliers IA et automatisation, machine learning)
      case "ia-creer": {
        if (v.ia) return refus("Vous avez déjà une IA.");
        if (!(await this.aCompetence(moi.id, C.CREATEURS_IA))) return refus("Pour créer une IA, finissez l’atelier « IA et automatisation » (ou « Machine Learning ») à la villa.");
        if (!this.payerVille(ws, moi.id, C.IA.prix, "créer votre IA")) return;
        const nom = String(m.nom || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").trim().slice(0, 16) || "Ciri";
        v.ia = { nom, xp: 0, mission: null, creee: maintenant };
        this.envoyer(ws, { t: "achat", texte: `🤖 ${nom}, votre IA, est en ligne !`, prix: C.IA.prix });
        return fini();
      }
      case "ia-ameliorer": {
        if (!v.ia) return;
        const n = C.niveauIA(v.ia.xp);
        if (n >= C.IA.niveauMax) return refus("Votre IA est au niveau maximum.");
        if (!this.payerVille(ws, moi.id, C.IA.amelioration(n), "améliorer votre IA")) return;
        v.ia.xp = Math.max(v.ia.xp, n * 80);
        this.envoyer(ws, { t: "achat", texte: `🤖 ${v.ia.nom} passe niveau ${C.niveauIA(v.ia.xp)} !`, prix: C.IA.amelioration(n) });
        return fini();
      }
      case "ia-mission": {
        if (!v.ia) return refus("Créez d’abord votre IA.");
        if (v.ia.mission) return refus("Votre IA est déjà en mission.");
        const mi = entree(C.IA.missions, String(m.mission));
        if (!mi) return;
        v.ia.mission = { id: String(m.mission), fin: maintenant + mi.duree * this.echelle() };
        this.envoyer(ws, { t: "achat", texte: `${mi.emoji} ${v.ia.nom} part en mission : ${mi.nom}`, prix: 0 });
        return fini();
      }
      case "ia-recolter": {
        const mi = v.ia?.mission && C.IA.missions[v.ia.mission.id];
        if (!mi) return;
        if (v.ia.mission.fin > maintenant) return refus("Votre IA n’a pas fini : patience.");
        v.ia.mission = null;
        const gain = Math.round(alea(mi.gain) * (1 + 0.15 * (C.niveauIA(v.ia.xp) - 1)));
        v.ia.xp += mi.xp;
        const recu = this.gagner(moi.id, { argent: gain, xp: mi.xp, activite: true }, `🤖 ${v.ia.nom} rapporte`);
        this.envoyer(ws, { t: "achat", texte: `🤖 ${v.ia.nom} est revenue : +${recu.toLocaleString("fr-FR")} F`, prix: 0 });
        return fini();
      }
      default:
    }
  };
}
