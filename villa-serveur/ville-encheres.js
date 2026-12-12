// Le nom de rue aux encheres, cote serveur de la villa : tout est decide ici (lib/jeux/encheres-rues.js fait la logique, ce
// fichier la garde en memoire durable, previent les joueurs et recoit les ordres de l'admin et du site).
// Messages { t: "vie", action: "rue-liste" | "rue-encherir" | "rue-nom" | "rue-admin" | "rue-ouvrir" | "rue-juger" | "rue-annuler" | "rue-effacer" } ;
// l'etat part a chaque joueur ({ t: "rues-etat" }) et les noms de rue a tous ({ t: "rues", noms }).
// Portes internes pour le site (lib/achats-jeu.js, functions/api/jeu/rue-payer.js) : /rue-verifier, /rue-lance, /rue-payee, /rue-echec.
// Seule la ville d'origine (Soléra, « afrique ») a ces rues.
import * as R from "../lib/jeux/encheres-rues.js";

const francs = (n) => `${Number(n).toLocaleString("fr-FR")} FCFA`;

export function installerEncheres(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), rue: actionRue };

  P.chargerRues = async function () {
    if (!this.rues) {
      this.rues = (await this.ctx.storage.get("rues")) || R.etatVide();
      this.rues.encheres ||= {}; this.rues.noms ||= {}; this.rues.impayes ||= {}; this.rues.historique ||= [];
      this.derniereOffre = new Map();
    }
    return this.rues;
  };
  P.garderRues = async function () { await this.ctx.storage.put("rues", this.rues); await this.planifier?.(); };
  // (les bancs d'essai avancent le temps a la main ; en essai local seulement (MODE_ESSAI), l'action « rue-essai » decale l'horloge)
  if (!P.horloge) P.horloge = function () { return Date.now() + (this.decalageEssai || 0); };
  P.ruesPermises = function () { return this.villeId() === "afrique"; };
  P.prochaineEcheanceRues = function () { return this.rues ? R.prochaineEcheance(this.rues) : null; };

  // previent un joueur (en ligne : message + courrier ; hors ligne : courrier seulement)
  P.prevenirRue = async function (id, titre, texte) {
    try {
      const enLigne = this.etats.has(id);
      const v = this.vieDe(id) || await this.chargerVie(id);
      if (!v) return;
      this.courrierSimple?.(id, titre, texte);
      this.garderVie(id);
      if (enLigne) { this.envoyerA(id, { t: "rues-note", titre, texte }); this.envoyerVie(id); }
      else { await this.viderVies(); this.vies?.delete(id); }
    } catch (e) { console.error("prevenir rue", e?.message); }
  };

  P.envoyerEtatRues = function (ws, moi) {
    this.envoyer(ws, { t: "rues-etat", ...R.vuePublique(this.rues, moi.id, this.horloge()), dossier: R.monDossier(this.rues, moi.id), regles: reglesPubliques() });
  };
  P.vueAdminRues = function () {
    const etat = this.rues;
    return { t: "rues-admin", encheres: Object.values(etat.encheres).map((e) => ({
      rue: e.rue, nomRue: R.rueDe(e.rue)?.nom, statut: e.statut, fin: e.fin, offres: e.offres.length, tete: R.meilleure(e)?.montant || 0,
      courant: e.courant && { nom: e.courant.nom, montant: e.courant.montant, echeance: e.courant.echeance, nomRue: { ...e.courant.nomRue }, paiement: e.courant.paiement?.statut || null },
    })), noms: etat.noms, impayes: etat.impayes, historique: etat.historique.slice(-20) };
  };
  P.diffuserRues = function () {
    for (const ws of this.sockets()) {
      const e = this.etatDe(ws);
      if (!e) continue;
      this.envoyerEtatRues(ws, e);
      if (e.role === "admin") this.envoyer(ws, this.vueAdminRues());       // l'outil de l'admin reste a jour (nom propose, paiement...)
    }
    this.diffuser({ t: "rues", noms: R.nomsAffiches(this.rues, this.horloge()) });
  };
  P.envoyerRues = async function (ws, moi) {
    if (!this.ruesPermises()) return;
    await this.chargerRues();
    await this.avancerRues();
    this.envoyer(ws, { t: "rues", noms: R.nomsAffiches(this.rues, this.horloge()) });
    this.envoyerEtatRues(ws, moi);
  };

  // le temps passe : fin des encheres, paiements en retard, noms expires ; previent qui il faut. Renvoie vrai si quelque chose a change.
  P.avancerRues = async function () {
    await this.chargerRues();
    const evenements = R.avancer(this.rues, this.horloge());
    for (const ev of evenements) {
      const nomRue = R.rueDe(ev.rue)?.nom || ev.rue;
      if (ev.type === "gagnant") {
        const reste = ev.rang > 1 ? " Le gagnant précédent n’a pas payé : la rue vous revient." : "";
        await this.prevenirRue(ev.membre, "🛣️ Vous avez gagné une rue !", `Vous avez remporté l’enchère de « ${nomRue} » à ${francs(ev.montant)}.${reste} Choisissez le nom de la rue (appli 🛣️ Rues), attendez la validation de l’admin, puis payez avant le ${new Date(ev.echeance).toLocaleString("fr-FR")}.`);
      } else if (ev.type === "impaye") {
        await this.prevenirRue(ev.membre, "🛣️ Enchère non payée", `Vous n’avez pas payé « ${nomRue} » (${francs(ev.montant)}) à temps : la rue passe au deuxième enchérisseur.${ev.impayes >= R.IMPAYES_MAX ? " Vous ne pouvez plus enchérir." : ` (${ev.impayes}/${R.IMPAYES_MAX} impayé : au deuxième, plus d’enchère.)`}`);
      } else if (ev.type === "admin-trop-long") {
        await this.prevenirRue(ev.membre, "🛣️ Nom non examiné", `L’admin n’a pas examiné votre nom pour « ${nomRue} » dans le délai : la rue passe au suivant, sans pénalité pour vous.`);
      }
    }
    if (evenements.length) { await this.garderRues(); this.diffuserRues(); }
    return evenements.length > 0;
  };
  P.alarmeRues = async function () { try { await this.avancerRues(); } catch (e) { console.error("rues", e?.message); } };

  // -------- les portes internes du site (jamais ouvertes au navigateur)
  P.porteRues = async function (chemin, d) {
    await this.chargerRues();
    await this.avancerRues();
    const membre = Number(d.membre);
    const rue = String(d.rue || "");
    if (!Number.isInteger(membre) || !R.rueDe(rue)) return Response.json({ ok: false, raison: "Rue inconnue." }, { status: 400 });
    if (chemin === "/rue-verifier") return Response.json(R.paiementPossible(this.rues, rue, membre, this.horloge()));
    if (chemin === "/rue-lance") {
      const r = R.paiementLance(this.rues, rue, membre, String(d.reference || ""), this.horloge());
      if (r.ok) await this.garderRues();
      return Response.json(r);
    }
    if (chemin === "/rue-echec") { R.paiementEchoue(this.rues, rue, String(d.reference || "")); await this.garderRues(); return Response.json({ ok: true }); }
    if (chemin === "/rue-payee") {
      const r = R.paiementConfirme(this.rues, rue, String(d.reference || ""), this.horloge());
      if (r.ok && !r.deja) {
        await this.garderRues();
        this.diffuserRues();
        await this.prevenirRue(r.membre, "🛣️ Votre rue a un nom !", `Paiement confirmé : « ${r.texte} » s’affiche maintenant sur les panneaux de ${R.rueDe(rue).nom} et sur la carte pendant ${Math.round(R.DUREE_NOM_MS / 86400000)} jours. Merci !`);
      }
      return Response.json(r, { status: r.ok ? 200 : 409 });
    }
    return new Response("inconnu", { status: 404 });
  };
}

const reglesPubliques = () => ({
  prixDepart: R.PRIX_DEPART, prixMax: R.PRIX_MAX, delaiPaiementH: R.DELAI_PAIEMENT_MS / 3600000, dureeNomJours: R.DUREE_NOM_MS / 86400000,
  impayesMax: R.IMPAYES_MAX, enTeteMax: R.RUES_EN_TETE_MAX, nomMax: R.NOM_MAX, prolongationMin: R.PROLONGATION_MS / 60000,
});

async function actionRue(ws, moi, m) {
  const maintenant = this.horloge();                // (l'heure des encheres : celle du serveur, decalable en essai local seulement)
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  if (!this.ruesPermises()) return refus("Les enchères de rues ont lieu à Soléra.");
  await this.chargerRues();
  await this.avancerRues();
  const etat = this.rues;
  const admin = moi.role === "admin";
  const maj = async () => { await this.garderRues(); this.diffuserRues(); };
  switch (m.action) {
    case "rue-liste":
      return this.envoyerEtatRues(ws, moi);
    case "rue-encherir": {
      if (m.conditions !== true) return refus("Cochez d’abord : une enchère gagnée se paie en vrai argent.");
      const id = String(m.rue || "");
      const r = R.encherir(etat, id, moi.id, moi.nom, m.montant, maintenant, this.derniereOffre);
      if (!r.ok) return refus(r.raison);
      await maj();
      const nomRue = R.rueDe(id).nom;
      this.envoyer(ws, { t: "rues-note", titre: "🛣️ Offre enregistrée", texte: `Vous menez l’enchère de « ${nomRue} » à ${francs(R.meilleure(etat.encheres[id]).montant)}.${r.prolonge ? " (L’enchère est prolongée de quelques minutes.)" : ""} Rappel : si vous gagnez, vous devrez payer en vrai argent.` });
      if (r.tete) this.prevenirRue(r.tete.membre, "🛣️ Vous êtes dépassé", `Quelqu’un a surenchéri sur « ${nomRue} » (${francs(R.meilleure(etat.encheres[id]).montant)}).`);
      return;
    }
    case "rue-nom": {
      const r = R.proposerNom(etat, String(m.rue || ""), moi.id, m.texte, maintenant);
      await maj();
      if (!r.ok) return refus(r.raison);
      for (const w of this.sockets()) if (this.etatDe(w)?.role === "admin") this.envoyer(w, { t: "rues-note", titre: "🛣️ Un nom de rue attend votre validation", texte: `« ${r.texte} » pour ${R.rueDe(String(m.rue)).nom} (appli 🛣️ Rues > admin).` });
      return this.envoyer(ws, { t: "rues-note", titre: "🛣️ Nom envoyé", texte: "L’admin va le valider. Vous pourrez payer dès qu’il sera accepté." });
    }
    // -------- banc d'essai local seulement : avancer l'horloge des encheres (jamais en ligne : MODE_ESSAI n'y est pas defini)
    case "rue-essai":
      if (!this.env?.MODE_ESSAI || !admin) return;
      this.decalageEssai = (this.decalageEssai || 0) + Math.max(0, Math.min(40 * 86400000, Number(m.avancer) || 0));
      await this.avancerRues();
      return this.envoyer(ws, { t: "rues-note", titre: "Essai", texte: "Horloge avancée." });
    // -------- l'admin
    case "rue-admin":
      if (!admin) return refus("Réservé à l’admin.");
      return this.envoyer(ws, this.vueAdminRues());
    case "rue-ouvrir": {
      if (!admin) return refus("Réservé à l’admin.");
      const r = R.ouvrir(etat, String(m.rue || ""), { duree: Number(m.heures) > 0 ? Number(m.heures) * 3600000 : R.DUREE_DEFAUT_MS, depart: m.depart }, maintenant);
      if (!r.ok) return refus(r.raison);
      await maj();
      return this.envoyer(ws, { t: "rues-note", titre: "🛣️ Enchère ouverte", texte: `${R.rueDe(String(m.rue)).nom} : jusqu’au ${new Date(r.enchere.fin).toLocaleString("fr-FR")}.` });
    }
    case "rue-juger": {
      if (!admin) return refus("Réservé à l’admin.");
      const r = R.jugerNom(etat, String(m.rue || ""), m.accepte === true, m.raison, maintenant);
      if (!r.ok) return refus(r.raison);
      await maj();
      this.prevenirRue(r.membre, r.statut === "ok" ? "🛣️ Nom accepté" : "🛣️ Nom refusé",
        r.statut === "ok" ? `Votre nom « ${r.texte} » est accepté : vous pouvez payer (appli 🛣️ Rues).` : `Votre nom « ${r.texte} » est refusé. Proposez-en un autre (appli 🛣️ Rues).`);
      return;
    }
    case "rue-annuler": {
      if (!admin) return refus("Réservé à l’admin.");
      const e = etat.encheres[String(m.rue || "")];
      if (!e || e.statut !== "ouverte") return refus("Seule une enchère ouverte peut être annulée.");
      e.statut = "close";
      etat.historique.push({ t: maintenant, texte: `${R.rueDe(e.rue).nom} : enchère annulée par l’admin` });
      return maj();
    }
    case "rue-effacer": {
      if (!admin) return refus("Réservé à l’admin.");
      const id = String(m.rue || "");
      if (!etat.noms[id]) return refus("Cette rue n’a pas de nom choisi.");
      delete etat.noms[id];
      etat.historique.push({ t: maintenant, texte: `${R.rueDe(id).nom} : nom retiré par l’admin` });
      return maj();
    }
    default:
  }
}
