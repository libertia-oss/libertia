// Le pret de la banque : emprunter, rembourser, et la saisie sur les gains (voir lib/jeux/dette.js).
// Messages { t: "vie", action: "pret-emprunter" | "pret-rembourser", montant } ; la reponse est le message « achat » habituel.
import * as D from "../lib/jeux/dette.js";
import * as Vie from "../lib/jeux/vie.js";

export function installerDette(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), pret: actionPret, vendre: actionVendre };

  // la dette du joueur, interets courus (cree la dette vide si besoin)
  P.detteDe = function (v) {
    v.dette = D.propre(v.dette);
    return D.courir(v.dette, Date.now());
  };
  // l'echeance est passee : la banque saisit l'argent, puis les vehicules les plus chers (rachetes a 60 % de leur prix)
  P.saisieBancaire = function (id, v) {
    const d = v.dette;
    if (!d || !(d.capital > 0) || !d.echeance || Date.now() < d.echeance) return;
    if (this.etats.get(id)?.role === "admin") return;
    const dit = [];
    // les vehicules en location a l'agence reviennent au garage : la banque peut les saisir comme les autres (pas de fuite devant une dette)
    for (const e of v.revenus?.agence || []) if (e.kind === "vehicule" && !v.vehicules.includes(e.ref)) v.vehicules.push(e.ref);
    if (v.revenus?.agence) v.revenus.agence = v.revenus.agence.filter((e) => e.kind !== "vehicule");
    const cash = D.rembourser(d, Math.max(0, Math.floor(v.argent)));
    if (cash) { v.argent -= cash; dit.push(`${cash.toLocaleString("fr-FR")} F sur votre compte`); }
    const aSaisir = (v.vehicules || []).filter((k) => k !== Vie.VEHICULE_OFFERT && Vie.VEHICULES[k]?.prix > 0).sort((a, b) => Vie.VEHICULES[b].prix - Vie.VEHICULES[a].prix);
    for (const k of aSaisir) {
      if (D.total(d) <= 0) break;
      const valeur = Math.floor(Vie.VEHICULES[k].prix * D.VALEUR_SAISIE);
      const paye = D.rembourser(d, valeur);
      v.argent += valeur - paye;                       // le surplus de la vente revient au joueur
      v.vehicules = v.vehicules.filter((x) => x !== k);
      if (v.degats) delete v.degats[k];
      dit.push(`${Vie.VEHICULES[k].emoji} ${Vie.VEHICULES[k].nom}`);
    }
    d.echeance = D.total(d) > 0 ? Date.now() + D.JOUR_MS : 0;     // toujours endette : la banque repasse dans 24 h
    if (!(D.total(d) > 0)) { d.capital = 0; d.interets = 0; }
    if (dit.length) {
      this.envoyerA(id, { t: "achat", texte: `🏦 SAISIE : la banque a saisi ${dit.join(", ")}. Dette restante : ${D.total(d).toLocaleString("fr-FR")} F.`, prix: 0 });
      this.garderVie(id);
    }
  };
  // ce que la vue du joueur doit montrer
  P.vueDette = function (id, v) {
    const d = this.detteDe(v);
    this.saisieBancaire(id, v);
    const fortune = (this.fortuneDe ? this.fortuneDe(v, id, Date.now()).brut : v.argent) - D.total(d);      // (sans l'argent deja emprunte)
    return { capital: d.capital, interets: d.interets, echeance: d.echeance || 0, total: D.total(d), plafond: Vie.niveauDe(v.xp) < D.NIVEAU_PRET && this.etats.get(id)?.role !== "admin" ? 0 : Math.max(0, D.plafondPret(fortune) - D.total(d)), niveauMin: D.NIVEAU_PRET, taux: D.TAUX_JOUR, prelevement: D.PRELEVEMENT };
  };
  // la banque preleve sa part sur un gain ; rend ce qui est preleve
  P.saisirSurGain = function (id, v, gain) {
    if (!(gain > 0) || !v.dette || !(v.dette.capital > 0)) return 0;
    const d = this.detteDe(v);
    const prise = D.rembourser(d, Math.min(Math.floor(gain * D.PRELEVEMENT), Math.max(0, Math.floor(v.argent))));
    v.argent -= prise;
    if (prise) this.envoyerA(id, { t: "achat", texte: `🏦 La banque prélève ${prise.toLocaleString("fr-FR")} F sur votre gain (dette restante : ${D.total(d).toLocaleString("fr-FR")} F).`, prix: 0 });
    return prise;
  };

  // vendre un vehicule a la ville : 60 % du prix (voir aussi : revendre une maison 60 %, fermer une entreprise 50 %, vendre ses actions)
  async function actionVendre(ws, moi, m) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    if (!v || m.action !== "vendre-vehicule") return;
    if (moi.role === "admin") return refus("L’admin possède tous les véhicules : rien à vendre.");
    const type = String(m.type || "");
    const d = Vie.VEHICULES[type];
    if (!d || d.cache || !(d.prix > 0) || type === Vie.VEHICULE_OFFERT) return refus("Ce véhicule ne se vend pas.");
    if (!(v.vehicules || []).includes(type)) return refus("Vous n’avez pas ce véhicule.");
    if (v.volees?.[type]) return refus("Ce véhicule est volé : impossible de le vendre.");
    if (moi.volant === type) return refus("Descendez du véhicule avant de le vendre.");
    const valeur = Math.floor(d.prix * D.VALEUR_SAISIE);
    v.vehicules = v.vehicules.filter((k) => k !== type);        // retire d'abord : un double clic ne paie pas deux fois
    if (v.degats) delete v.degats[type];
    const g = this.garees?.().get(`p${moi.id}`);
    if (g?.type === type) { this.garees().delete(`p${moi.id}`); this.diffuserGarees?.(); }
    v.argent += valeur;
    this.recetteVille?.(-valeur);
    this.garderVie(moi.id);
    this.envoyer(ws, { t: "achat", texte: `💸 ${d.emoji} ${d.nom} vendu : +${valeur.toLocaleString("fr-FR")} F (60 % du prix)`, prix: 0 });
    return this.envoyerVie(moi.id);
  }

  async function actionPret(ws, moi, m) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    if (!v) return;
    if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison : la banque est fermée pour vous.");
    const montant = Math.floor(Number(m.montant));
    if (!Number.isFinite(montant) || montant <= 0) return refus("Montant invalide.");
    const d = this.detteDe(v);
    if (m.action === "pret-emprunter") {
      if (montant < D.PRET_MIN) return refus("Prêt minimum : 100 000 F.");
      if (moi.role !== "admin" && Vie.niveauDe(v.xp) < D.NIVEAU_PRET) return refus(`La banque ne prête qu’à partir du niveau ${D.NIVEAU_PRET} : jouez, travaillez, révisez d’abord.`);
      // la fortune SANS l'argent deja emprunte (sinon chaque pret gonflait la fortune et autorisait un pret plus gros : 43 % au lieu de 30 %)
      const fortune = (this.fortuneDe ? this.fortuneDe(v, moi.id, Date.now()).brut : v.argent) - D.total(d);
      const place = D.plafondPret(fortune) - D.total(d);
      if (montant > place) return refus(place > 0 ? `La banque ne vous prête pas plus de ${place.toLocaleString("fr-FR")} F en plus (votre dette actuelle compte).` : "La banque ne vous prête plus rien : remboursez d’abord.");
      if (d.capital === 0) d.maj = Date.now();
      d.capital += montant;
      d.echeance = Date.now() + D.ECHEANCE_MS;
      v.argent += montant;
      this.garderVie(moi.id);
      this.envoyer(ws, { t: "achat", texte: `🏦 Prêt accordé : +${montant.toLocaleString("fr-FR")} F. Intérêts : ${Math.round(D.TAUX_JOUR * 100)} % du capital par jour ; la banque prélève ${Math.round(D.PRELEVEMENT * 100)} % de vos gains. À rembourser sous 14 jours, sinon saisie de vos véhicules.`, prix: 0 });
      return this.envoyerVie(moi.id);
    }
    if (m.action === "pret-rembourser") {
      if (D.total(d) <= 0) return refus("Vous ne devez rien.");
      const prix = Math.min(montant, D.total(d), Math.floor(v.argent));
      if (prix <= 0) return refus("Pas assez d’argent pour rembourser.");
      const paye = D.rembourser(d, prix);
      v.argent -= paye;
      if (D.total(d) <= 0) { d.capital = 0; d.interets = 0; d.echeance = 0; }
      this.garderVie(moi.id);
      this.envoyer(ws, { t: "achat", texte: `🏦 Remboursé : ${paye.toLocaleString("fr-FR")} F. Reste à payer : ${D.total(d).toLocaleString("fr-FR")} F.`, prix: paye });
      return this.envoyerVie(moi.id);
    }
  }
}
