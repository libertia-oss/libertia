// Les recompenses du President (numeros 1, assidus, premiers emplois, participation, idees), le courrier, les virements
// (Ways et banque), l'espace Late (acces) et la giga fete. Cote serveur : c'est ici qu'on decide et qu'on paie, une seule
// fois par personne (chaque cadeau a une « cle » gardee dans la vie du membre).
// Messages : { t: "vie", action: "courrier-lu" | "idee-envoyer" | "idee-liste" | "virement" | "virement-chercher" | "fete-info" }.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";
import * as E from "../lib/jeux/evenements.js";

const nettoyer = (t, max) => String(t || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const MAX_COURRIER = 40;
const MAX_IDEES = 300;

export function installerEvenements(Villa) {
  const P = Villa.prototype;

  // l'heure de la fete (en essai local, on peut la decaler pour tester l'ouverture et le debut)
  P.tFete = function () { return Date.now() + (this.decalageFete || 0); };

  // ---------------------------------------------------------------- le courrier et les cadeaux
  // Un cadeau du President : l'argent est credite (membre connecte ou non), un courrier l'accompagne, et la cle empeche
  // de le recevoir deux fois. Retourne true s'il a ete donne.
  P.cadeau = async function (id, { cle, argent, titre, texte }) {
    const v = this.vieDe(id) || await this.chargerVie(id);
    if (cle) { if (v.recomp[cle]) return false; v.recomp[cle] = Date.now(); }
    v.argent += argent;
    v.courrier.unshift({ id: `${cle || "c"}:${Date.now()}`, de: E.PRESIDENT, titre, texte, argent, quand: Date.now(), lu: false });
    v.courrier.length = Math.min(v.courrier.length, MAX_COURRIER);
    this.garderVie(id);
    if (this.ctx.getWebSockets(String(id)).length) {
      this.envoyerA(id, { t: "president", titre, texte, argent });
      this.envoyerVie(id);
    }
    return true;
  };

  // un message sans argent (annonces personnelles)
  P.courrierSimple = function (id, titre, texte) {
    const v = this.vieDe(id);
    if (!v) return;
    v.courrier.unshift({ id: `m:${Date.now()}`, de: E.PRESIDENT, titre, texte, argent: 0, quand: Date.now(), lu: false });
    v.courrier.length = Math.min(v.courrier.length, MAX_COURRIER);
    this.garderVie(id);
  };

  // ---------------------------------------------------------------- les numeros 1 (une fois, a la premiere connexion apres la mise en ligne)
  P.campagneNumero1 = async function (t) {
    if (this.campagneEnCours) return;
    const fait = (await this.ctx.storage.get("campagnes")) || {};
    if (fait[E.NUMERO1.cle]) return;
    this.campagneEnCours = true;
    try {
      fait[E.NUMERO1.cle] = t;
      await this.ctx.storage.put("campagnes", fait);                 // d'abord : jamais deux fois, meme si la suite plante
      this.cacheClassement = null;
      const c = await this.classements(t);
      const gagnants = {};                                           // id -> [categories]
      for (const cat of E.NUMERO1.categories) {
        const premier = c[cat.id]?.[0];
        if (!premier) continue;
        const note = { forbes: premier.fortune, entrepreneurs: premier.valeurEntreprises, traders: premier.pnl, xp: premier.xp }[cat.id] || 0;
        if (note <= 0) continue;
        (gagnants[premier.id] = gagnants[premier.id] || []).push(cat);
      }
      for (const [sid, cats] of Object.entries(gagnants)) {
        const id = Number(sid);
        const titres = cats.map((k) => `${k.emoji} ${k.nom}`).join(" et ");
        await this.cadeau(id, {
          cle: `${E.NUMERO1.cle}:${id}`, argent: E.NUMERO1.prime * cats.length,
          titre: "🏆 Félicitations, numéro 1 !",
          texte: `Bravo ! Vous êtes ${titres} de Soléra. Le Président vous offre ${Vie.francs(E.NUMERO1.prime * cats.length)} pour vous féliciter. Continuez comme ça, toute la ville vous regarde !`,
        });
        if (!this.etats.has(id)) await this.viderVies();
      }
      await this.viderVies();
      for (const sid of Object.keys(gagnants)) if (!this.etats.has(Number(sid))) this.vies?.delete(Number(sid));
    } catch (e) { console.error("campagne numero 1", e?.message); } finally { this.campagneEnCours = false; }
  };

  // ---------------------------------------------------------------- l'assiduite (3 connexions et 30 minutes dans la journee, aujourd'hui seulement)
  P.entreeEvenements = async function (ws, moi) {
    const v = this.vieDe(moi.id);
    if (!v) return;
    const t = Date.now();
    const jour = Vie.jourDe(t);
    if (v.activite.jour !== jour) v.activite = { jour, connexions: 0, ms: 0, vu: 0 };
    if (t - (v.activite.vu || 0) > E.ASSIDU.ecartMs) v.activite.connexions++;
    v.activite.vu = t;
    moi.tAct = t;
    this.garderVie(moi.id);
    this.envoyer(ws, this.vueFete());
    this.campagneNumero1(t).catch(() => {});
  };

  // appele a chaque position recue (au plus toutes les 20 s) : le temps passe en jeu, les recompenses, la fete
  P.tickEvenements = function (moi, t) {
    if (t - (moi.tAct || 0) < 20000) return;
    const v = this.vieDe(moi.id);
    if (!v) return;
    const dt = moi.tAct ? Math.min(t - moi.tAct, 60000) : 0;
    moi.tAct = t;
    const jour = Vie.jourDe(t);
    if (v.activite.jour !== jour) v.activite = { jour, connexions: 1, ms: 0, vu: t };
    v.activite.ms += dt;
    v.activite.vu = t;
    const a = v.activite;
    if (jour === E.ASSIDU.jour && a.connexions >= E.ASSIDU.connexions && a.ms >= E.ASSIDU.minutes * 60000) {
      this.cadeau(moi.id, {
        cle: `assidu:${E.ASSIDU.jour}`, argent: E.ASSIDU.prime, titre: "🎁 Merci pour votre fidélité",
        texte: `Vous vous êtes connecté·e ${a.connexions} fois aujourd’hui et vous avez passé plus de ${E.ASSIDU.minutes} minutes en ville. Le Président vous offre ${Vie.francs(E.ASSIDU.prime)} : merci d’être là !`,
      }).catch(() => {});
    }
    this.tickFete(this.tFete());
  };

  // ---------------------------------------------------------------- les premiers emplois et la participation
  P.premierEmploi = async function (id) {
    const fait = (await this.ctx.storage.get("campagnes")) || {};
    const pris = fait.pionniers || [];
    if (pris.includes(id) || pris.length >= E.PIONNIERS.max) return;
    pris.push(id);
    fait.pionniers = pris;
    await this.ctx.storage.put("campagnes", fait);
    await this.cadeau(id, {
      cle: "pionnier", argent: E.PIONNIERS.prime, titre: "💼 Premier emploi : bravo !",
      texte: `Vous faites partie des ${E.PIONNIERS.max} premiers à prendre un emploi en ville (vous êtes le n°${pris.length}). Le Président vous offre ${Vie.francs(E.PIONNIERS.prime)} pour vous encourager à travailler.`,
    });
  };

  P.verifierParticipation = function (id) {
    const v = this.vieDe(id);
    if (!v) return;
    // le score : des objectifs atteints, des jours de suite, des ateliers finis, des amis (pas de simples achats a repetition)
    const total = v.objectifs.length * 15 + (v.serie?.n || 0) * 10 + Object.keys(v.competences || {}).length * 20 + Object.keys(v.amis || {}).length * 5;
    for (const p of E.PARTICIPATION) {
      if (total >= p.n && !v.recomp[`participation:${p.n}`]) {
        this.cadeau(id, {
          cle: `participation:${p.n}`, argent: p.prime, titre: `🌟 ${p.titre}`,
          texte: `Vous participez beaucoup à la vie de la ville (objectifs, jours de suite, ateliers, amis) : le Président vous récompense de ${Vie.francs(p.prime)}. Merci !`,
        }).catch(() => {});
      }
    }
  };

  // ---------------------------------------------------------------- les idees (remarques sur le jeu)
  P.actionEvenements = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    switch (m.action) {
      case "courrier-lu":
        for (const c of v.courrier) c.lu = true;
        this.garderVie(moi.id);
        return this.envoyerVie(moi.id);
      case "fete-info":
        return this.envoyer(ws, this.vueFete());
      case "idee-envoyer": {
        const texte = nettoyer(m.texte, E.IDEE.maxCar);
        const categorie = E.IDEE.categories.includes(m.categorie) ? m.categorie : "Autre";
        if (texte.length < E.IDEE.minCar) return refus(`Dites-nous en un peu plus (au moins ${E.IDEE.minCar} caractères) : qu’est-ce qui serait à améliorer, et pourquoi ?`);
        if (maintenant - (v.derniereIdee || 0) < 30000) return refus("Une idée à la fois : patientez quelques secondes.");
        const liste = (await this.ctx.storage.get("idees")) || [];
        if (liste.some((x) => x.id === moi.id && x.texte.toLowerCase() === texte.toLowerCase())) return refus("Vous nous avez déjà envoyé cette remarque.");
        v.derniereIdee = maintenant;
        liste.push({ id: moi.id, nom: moi.nom, categorie, texte, quand: maintenant });
        await this.ctx.storage.put("idees", liste.slice(-MAX_IDEES));
        const prime = await this.cadeau(moi.id, {
          cle: "idee", argent: E.IDEE.prime, titre: "💡 Merci pour votre remarque",
          texte: `Votre idée nous aide à améliorer le jeu. Pour vous remercier, le Président vous offre ${Vie.francs(E.IDEE.prime)}. N’hésitez pas à en envoyer d’autres !`,
        });
        this.envoyer(ws, { t: "idee-ok", prime: prime ? E.IDEE.prime : 0 });
        return;
      }
      case "idee-liste": {
        if (moi.role !== "admin") return;
        const liste = (await this.ctx.storage.get("idees")) || [];
        return this.envoyer(ws, { t: "idees", liste: liste.slice(-100).reverse() });
      }
      // ---------------------------------------------------------------- les virements : Ways (par numero de telephone) et banque (par numero de compte)
      case "virement-chercher": {
        const cible = E.idDeNumero(m.numero);
        if (!cible || cible === moi.id) return this.envoyer(ws, { t: "virement-cible", ok: false });
        const brut = await this.ctx.storage.get(`vie:${cible}`);
        if (!brut) return this.envoyer(ws, { t: "virement-cible", ok: false });
        return this.envoyer(ws, { t: "virement-cible", ok: true, id: cible, nom: this.etats.get(cible)?.nom || brut.nom || `Membre n°${cible}`, numero: m.numero });
      }
      case "virement": {
        const canal = entree(E.CANAUX, m.canal) ? m.canal : "ways";
        const C = E.CANAUX[canal];
        const cible = E.idDeNumero(m.numero) || (Number.isInteger(Number(m.a)) && Number(m.a) > 0 ? Number(m.a) : null);
        const montant = Math.floor(Number(m.montant) || 0);
        const admin = moi.role === "admin";
        if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison : pas de virement.");
        if (!cible || cible === moi.id) return refus("Destinataire introuvable : vérifiez le numéro.");
        if (montant < 100) return refus("Le montant minimum est de 100 F.");
        // (un compte neuf ou endette ne fait pas sortir d'argent : l'argent d'un pret ne se vire pas a un autre compte)
        if (!admin && Vie.niveauDe(v.xp) < 3) return refus("Les virements s’ouvrent au niveau 3.");
        if (!admin && (v.dette?.capital || 0) > 0) return refus("Remboursez d’abord votre prêt : on ne vire pas d’argent tant qu’on doit de l’argent à la banque.");
        if (montant > C.max) return refus(`${C.nom} : ${Vie.francs(C.max)} au maximum par envoi.`);
        const brut = await this.ctx.storage.get(`vie:${cible}`);
        if (!brut && !this.vieDe(cible)) return refus("Aucun compte à ce numéro.");
        const jour = Vie.jourDe(maintenant);
        if (v.virJour.jour !== jour) v.virJour = { jour, ways: 0, banque: 0 };
        if (!admin && v.virJour[canal] + montant > C.jour) return refus(`Limite du jour atteinte pour ${C.nom} (${Vie.francs(C.jour)}).`);
        const frais = this.conjointsWays?.(moi.id, cible) ? 0 : E.fraisVirement(canal, montant);        // sans frais entre conjoints qui partagent leur Ways
        // la vie du destinataire est chargee AVANT de payer : injoignable (une autre ville ne repond pas) = personne n'est debite
        let autre;
        try { autre = this.vieDe(cible) || await this.chargerVie(cible); } catch (e) { console.error("virement : vie du destinataire", e?.message); return refus("Le compte du destinataire est injoignable pour l’instant : rien n’a été débité, réessayez dans un instant."); }
        if (!this.payer(ws, moi.id, montant + frais, `ce virement ${C.nom}`)) return;
        if (frais && moi.role !== "admin") this.recetteVille(frais);                   // les frais : a la ville (Ways, banque) ; pas a soi-meme
        v.virJour[canal] += montant;
        autre.argent += montant;
        const note = nettoyer(m.note, 40);
        const nomMoi = moi.nom;
        const nomAutre = this.etats.get(cible)?.nom || autre.nom || `Membre n°${cible}`;
        v.virements.unshift({ sens: "sortant", avec: nomAutre, montant, frais, canal, quand: maintenant, note });
        v.virements.length = Math.min(v.virements.length, 15);
        autre.virements.unshift({ sens: "entrant", avec: nomMoi, montant, frais: 0, canal, quand: maintenant, note });
        autre.virements.length = Math.min(autre.virements.length, 15);
        this.garderVie(moi.id);
        this.garderVie(cible);
        if (this.ctx.getWebSockets(String(cible)).length) {
          this.envoyerA(cible, { t: "gain", argent: montant, xp: 0, quoi: `${C.emoji} ${C.nom} de ${nomMoi}${note ? ` : ${note}` : ""}` });
          this.envoyerVie(cible);
        } else this.courrierSimple(cible, `${C.emoji} Argent reçu`, `${nomMoi} vous a envoyé ${Vie.francs(montant)} par ${C.nom}${note ? ` : « ${note} »` : ""}.`);
        if (!this.etats.has(cible)) { await this.viderVies(); this.vies?.delete(cible); }
        this.envoyer(ws, { t: "achat", texte: `${C.emoji} ${Vie.francs(montant)} envoyés à ${nomAutre}${frais ? ` (frais ${Vie.francs(frais)})` : ""}`, prix: montant + frais });
        this.envoyerVie(moi.id);
        return;
      }
      default:
    }
  };

  // ---------------------------------------------------------------- l'acces a l'espace Late et la giga fete
  P.accesLate = function (id, t = this.tFete()) {
    const v = this.vieDe(id);
    const admin = this.etats.get(id)?.role === "admin";
    return E.accesLate(v?.argent || 0, t, admin);
  };

  P.vueFete = function (t = this.tFete()) {
    return { t: "fete", phase: E.phaseFete(t), ouverture: E.FETE.ouverture, debut: E.FETE.debut, fin: E.FETE.fin, prime: E.FETE.prime, nom: E.FETE.nom, lieux: E.LIEUX_FETE, maintenant: t };
  };

  // la fete : les annonces (ouverture des portes, debut) une fois chacune, et les 300 000 F pour chaque personne presente
  P.tickFete = function (t) {
    const phase = E.phaseFete(t);
    if (phase === "avant" || phase === "finie") return;
    if (this.fetePhase !== phase) {
      this.fetePhase = phase;
      this.ctx.storage.get("fetePhase").then((deja) => {
        if (deja === phase) return;
        this.ctx.storage.put("fetePhase", phase).catch(() => {});
        this.diffuser(this.vueFete(t));
        this.diffuser({
          t: "annonce", de: E.PRESIDENT, quand: t,
          texte: phase === "ouvert"
            ? `🎉 Les portes de la ${E.FETE.nom} s’ouvrent ! Casino, île, bars, musique : tout le monde est invité, entrée libre ce soir. À 20 h, ${Vie.francs(E.FETE.prime)} offerts à chaque personne présente !`
            : `🎆 La ${E.FETE.nom} COMMENCE ! ${Vie.francs(E.FETE.prime)} offerts à chaque personne présente au casino Laté ou sur l’île Laté.`,
        });
      }).catch(() => {});
    }
    if (phase !== "encours") return;
    for (const e of this.etats.values()) {
      const v = this.vieDe(e.id);
      if (!v || v.recomp[`fete:${E.FETE.jour}`]) continue;
      const lieu = V.lieuFete(e.x, e.z);
      if (!lieu) continue;
      this.cadeau(e.id, {
        cle: `fete:${E.FETE.jour}`, argent: E.FETE.prime, titre: "🎆 Giga fête : votre cadeau !",
        texte: `Vous êtes à la ${E.FETE.nom} : le Président vous offre ${Vie.francs(E.FETE.prime)}. Profitez de la soirée !`,
      }).catch(() => {});
    }
  };

  // les presents a la fete en ce moment (pour l'affichage)
  P.presentsFete = function () {
    let n = 0;
    for (const e of this.etats.values()) if (V.lieuFete(e.x, e.z)) n++;
    return n;
  };
}
