// L'ECONOMIE LIBRE cote serveur (regles : lib/jeux/economie-libre.js, doc : docs/ECONOMIE_LIBRE.md).
//  - les entreprises n'ont plus de maximum mais des CHARGES, une CONJONCTURE, des SINISTRES, une DETTE puis la FAILLITE ;
//  - les postes (emplois) n'ont plus de maximum mais des HORAIRES, un OBJECTIF par jour, des avertissements, le LICENCIEMENT.
// Tout est calcule ICI, par le serveur, et " a la demande " (au passage d'un joueur, d'une vente, d'un classement) : le temps ecoule
// depuis le dernier calcul est rattrape heure par heure, jamais deux fois. Rien ne cree d'argent : les charges sortent de la
// caisse de l'entreprise (une part va a la ville), la faillite saisit ce que l'entreprise possede.
// Messages { t: "vie", action: "eco-renflouer" | "eco-etat" } ; les autres actions sont dans ville-finance.js et ville-metiers.js.
import * as F from "../lib/jeux/finance.js";
import * as L from "../lib/jeux/economie-libre.js";
import * as Vie from "../lib/jeux/vie.js";
import * as C from "../lib/jeux/competences.js";

const francs = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
const MAX_AVIS = 12;

export function installerEconomie(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), eco: actionEco };

  // ---------------------------------------------------------------- les avis (courrier + message), meme si la vie est ailleurs
  // Si la vie du joueur est ici : un courrier et, s'il est connecte, un message a l'ecran. Sinon (il est parti dans une autre ville,
  // ou il n'est pas la) l'avis attend dans le stockage de cette ville et lui est remis a sa prochaine entree (entreeVie).
  P.avertirJoueur = function (id, titre, texte, effet = null) {
    const v = this.vieDe(id);
    if (v && !v.parti) {
      if (effet) effet(v);
      this.courrierSimple?.(id, titre, texte);
      this.garderVie(id);
      if (this.ctx.getWebSockets(String(id)).length) { this.envoyerA(id, { t: "achat", texte: `${titre} — ${texte}`, prix: 0 }); this.envoyerVie(id); }
      return;
    }
    this.ctx.storage.get(`avis:${id}`).then((a) => {
      const liste = Array.isArray(a) ? a : [];
      liste.push({ titre, texte, effet: effet ? effet.nom : null, t: Date.now() });
      return this.ctx.storage.put(`avis:${id}`, liste.slice(-MAX_AVIS));
    }).catch((e) => console.error("avis", e?.message));
  };
  // a l'entree : remet les avis gardes pendant l'absence (la faillite a aussi laisse une trace sur la vie)
  P.remettreAvis = async function (id) {
    const a = await this.ctx.storage.get(`avis:${id}`);
    if (!Array.isArray(a) || !a.length) return;
    await this.ctx.storage.delete(`avis:${id}`);
    const v = this.vieDe(id);
    if (!v) return;
    for (const x of a) {
      if (x.effet === "marquerFaillite") marquerFaillite(v, x.t);
      this.courrierSimple?.(id, x.titre, x.texte);
    }
    this.garderVie(id);
    this.envoyerA(id, { t: "achat", texte: `${a[a.length - 1].titre} — ${a[a.length - 1].texte}`, prix: 0 });
  };

  // ---------------------------------------------------------------- la vie d'une entreprise : charges, conjoncture, sinistres
  // Rattrape les heures ecoulees depuis b.derniere. Rend les evenements (sinistres) pour que l'appelant puisse prevenir le proprietaire.
  P.comptabiliser = function (b, t) {
    const E = F.ENTREPRISES[b.type];
    if (!E) return [];
    const H = L.HEURE_MS * this.echelle();
    if (!b.derniere) b.derniere = t;
    if (t - b.derniere > H * L.HEURES_MAX_RATTRAPAGE) b.derniere = t - H * L.HEURES_MAX_RATTRAPAGE;
    const graine = this.graine || 0;
    const nominal = F.revenuHoraire(b.type, b.niveau);
    const charges = L.chargesHoraires(E.capital, b.niveau);
    const plafond = F.CAISSE_MAX_HEURES * nominal;
    b.passif = b.passif || 0;
    b.caisse = b.caisse || 0;
    const c = b.compta = b.compta || { rev: 0, taxe: 0, salaires: 0, loyer: 0, entretien: 0, sinistres: 0 };
    const evenements = [];
    let vers = 0;                                             // ce qui va a la ville (loyer, taxe d'activite, controle fiscal)
    while (t - b.derniere >= H) {
      const debut = b.derniere;
      b.derniere += H;
      const i = Math.floor(debut / H);
      const gain = nominal * L.conjoncture(b.type, i, graine) * L.ecartPropre(b.id, i, graine);
      const avant = b.passif;
      // Le plafond de 12 h ne vise que les ventes NON ENCAISSEES qui s'ajoutent a une caisse saine. Ce qui sert a combler une dette n'est pas
      // plafonne : sinon (L12) une dette bloquait l'encaissement (biz-encaisser refuse sous zero), donc jamais de remise a zero du plafond,
      // donc plus aucune vente alors que les charges courent : spirale certaine vers la faillite, meme pour un joueur present.
      const pourDette = Math.min(gain, Math.max(0, -b.caisse));
      b.passif = Math.min(plafond, avant + gain - pourDette);
      const ajoute = b.passif - avant + pourDette;             // au-dela de 12 h de caisse non encaissee, plus rien ne rentre... mais les charges courent
      const taxe = ajoute * L.TAXE_ACTIVITE;
      b.caisse += ajoute - taxe - charges.total;
      c.rev += ajoute; c.taxe += taxe; c.salaires += charges.salaires; c.loyer += charges.loyer; c.entretien += charges.entretien;
      vers += taxe + charges.loyer;
      if (i % 24 === 0 && debut > (b.cree || 0)) {             // une fois par jour, jamais le jour de la creation
        const s = L.sinistre(b.id, Math.floor(i / 24), graine);
        if (s) {
          const cout = s.heures * nominal;
          b.caisse -= cout; c.sinistres += cout; vers += s.id === "controle" ? cout : 0;
          evenements.push({ ...s, cout: Math.round(cout), t: debut });
        }
      }
    }
    b.caisse = Math.round(b.caisse);
    b.passif = Math.round(b.passif);
    if (vers > 0) this.recetteVille?.(Math.round(vers));
    return evenements;
  };
  // (l'ancien nom, encore appele par ville-finance.js et ville-commerce.js)
  P.accumuler = function (b, t) { return this.comptabiliser(b, t); };

  // l'etat de sante d'une entreprise : ce que le proprietaire doit savoir
  P.santeEntreprise = function (b, t) {
    const E = F.ENTREPRISES[b.type];
    const charges = L.chargesHoraires(E.capital, b.niveau);
    const nominal = F.revenuHoraire(b.type, b.niveau);
    const seuil = L.seuilFaillite(E.capital, b.niveau);
    const dette = Math.max(0, -(b.caisse || 0));
    const i = Math.floor(t / (L.HEURE_MS * this.echelle()));
    const conj = L.conjoncture(b.type, i, this.graine || 0);
    return {
      dette, seuil, charges, conjoncture: Math.round(conj * 100) / 100, etat: L.etatConjoncture(conj),
      netHeure: Math.round(nominal * conj * (1 - L.TAXE_ACTIVITE) - charges.total),
      danger: dette >= seuil * L.ALERTE_FAILLITE ? "danger" : dette > 0 ? "dette" : "sain",
      compta: b.compta || null,
    };
  };

  // La FAILLITE : la dette depasse le seuil. Les biens (valeur de liquidation) et le compte de l'entreprise sont saisis par les
  // creanciers (la ville) ; l'entreprise disparait, son kiosque est libre ; les associes perdent leur mise. L'argent PERSONNEL du
  // proprietaire n'est pas touche (responsabilite limitee), mais il ne peut plus creer d'entreprise pendant 24 h.
  P.declarerFaillite = function (pid, b, t) {
    const E = F.ENTREPRISES[b.type];
    const liste = this.entreprises[pid] || [];
    this.entreprises[pid] = liste.filter((x) => x !== b);
    const dette = Math.max(0, -(b.caisse || 0));
    const bien = Math.round(F.valeurEntreprise(b.type, b.niveau) * L.LIQUIDATION);
    const saisi = bien + Math.max(0, b.caisse || 0);
    if (saisi > 0) this.recetteVille?.(saisi);
    const parts = (b.associes || []).reduce((a, x) => a + x.part, 0);
    for (const a of b.associes || []) {
      this.avertirJoueur(a.id, "🏚️ Faillite d’une entreprise où vous étiez associé·e", `« ${b.nom} » (${this.nomDe(pid)}) a fait faillite : vos ${a.part} % sont perdus. Investir, c’est accepter de pouvoir tout perdre.`);
    }
    const texte = `« ${b.nom} » (${E.nom}) a fait FAILLITE : elle ne pouvait plus payer ses charges (salaires, loyer, entretien, impôts) et sa dette de ${francs(dette)} dépassait le seuil de ${francs(L.seuilFaillite(E.capital, b.niveau))}. Les créanciers ont saisi ses biens (${francs(bien)}) et le compte de l’entreprise${parts ? `, et ${parts} % des parts étaient à des associés qui perdent leur mise` : ""}. Votre argent personnel n’est pas touché, mais vous ne pouvez pas créer d’entreprise pendant 24 h.`;
    this.avertirJoueur(pid, "🏚️ FAILLITE", texte, marquerFaillite);
    this.diffuserGalerie?.();
    this.cacheClassement = null;
    return { bien, dette, saisi, texte };
  };

  // Calcule toutes les entreprises (au plus une fois par minute, ou tout de suite si " force ") : sinistres, alertes, faillites.
  P.balayerEntreprises = async function (force = false) {
    const t = Date.now();
    if (!force && this._balayage && t - this._balayage < 60000) return;
    this._balayage = t;
    await this.chargerEntreprises();
    await this.graineBourse();
    let change = false;
    for (const [pid, liste] of Object.entries(this.entreprises)) {
      for (const b of [...liste]) {
        const admin = this.vieDe(Number(pid))?.admin || this.etats.get(Number(pid))?.role === "admin";
        if (admin) { b.derniere = t; continue; }                                  // l'admin (PYO) possede la ville : pas de charges
        const evs = this.comptabiliser(b, t);
        change = change || evs.length > 0 || t - (b.derniere || 0) < 1;
        for (const e of evs) this.avertirJoueur(Number(pid), `${e.emoji} ${e.nom}`, `« ${b.nom} » subit un sinistre : ${francs(e.cout)} de frais (${e.heures} h de revenu). Gardez de la trésorerie dans la caisse !`);
        const S = this.santeEntreprise(b, t);
        if (S.dette >= S.seuil) { this.declarerFaillite(Number(pid), b, t); change = true; continue; }
        if (S.danger === "danger" && t - (b.alerte || 0) > 6 * L.HEURE_MS * this.echelle()) {
          b.alerte = t; change = true;
          this.avertirJoueur(Number(pid), "⚠️ Entreprise en danger", `« ${b.nom} » doit ${francs(S.dette)} : à ${francs(S.seuil)} ce sera la faillite. Renflouez la caisse (appli Business) ou fermez-la avant.`);
        }
      }
    }
    if (change) this.garderEntreprises();
  };

  // ---------------------------------------------------------------- les postes (emplois multiples)
  // v.emplois : liste des postes ; v.emploi : le premier (compatibilite avec le reste du jeu qui lit v.emploi).
  P.emploisDe = function (v) {
    if (!Array.isArray(v.emplois)) v.emplois = v.emploi ? [{ id: v.emploi.id, depuis: v.emploi.depuis || Date.now() }] : [];
    return v.emplois;
  };
  P.syncEmploi = function (v) {
    const p = this.emploisDe(v)[0];
    v.emploi = p ? { id: p.id, depuis: p.depuis } : null;
  };
  // Juge les jours ecoules de chaque poste (le jour d'embauche n'est jamais juge) : avertissements, licenciements. Appelee a l'entree,
  // a chaque action sur les emplois ; rend les licenciements du moment.
  P.jugerPostes = function (id, v, t = Date.now()) {
    const postes = this.emploisDe(v);
    if (!postes.length) return [];
    const jour = Vie.jourDe(t);
    const renvois = [];
    for (const p of [...postes]) {
      const M = this.metier(p.id);
      if (!M) { postes.splice(postes.indexOf(p), 1); continue; }               // un poste qui n'existe plus dans cette ville
      const objectif = L.objectifDe(M);
      if (!p.faits) { p.faits = { jour, n: 0 }; continue; }
      if (p.faits.jour === jour) continue;
      // les jours entiers ecoules entre le dernier jour suivi et aujourd'hui (le dernier suivi + les jours sans un seul service)
      const jours = [];
      const debut = Date.parse(`${p.faits.jour}T00:00:00Z`);
      if (Number.isFinite(debut)) {
        jours.push({ jour: p.faits.jour, n: p.faits.jour === Vie.jourDe(p.depuis) ? objectif : p.faits.n });      // (le jour d'embauche compte comme tenu)
        for (let d = debut + L.JOUR_MS; Vie.jourDe(d) < jour && jours.length < 40; d += L.JOUR_MS) jours.push({ jour: Vie.jourDe(d), n: 0 });
      }
      p.faits = { jour, n: 0 };
      const r = L.jugerJours(p, jours, objectif);
      p.avert = r.avert; p.serie = r.serie;
      for (const e of r.evenements) {
        if (e.type === "avertissement") this.avertirJoueur(id, `⚠️ ${L.AVERTISSEMENTS[Math.min(e.rang, 2) - 1]} — ${M.nom}`, `Le ${e.jour} vous avez fait ${e.n} service(s) sur ${objectif} demandés. ${e.rang >= 2 ? "Encore un jour manqué et vous êtes LICENCIÉ·E." : "Tenez l’objectif chaque jour, ou vous serez licencié·e au 3e jour manqué."}`);
      }
      if (r.renvoye) renvois.push(this.licencier(id, v, p, M, t));
    }
    this.syncEmploi(v);
    return renvois;
  };
  P.licencier = function (id, v, p, M, t) {
    const postes = this.emploisDe(v);
    v.emplois = postes.filter((x) => x !== p);
    v.renvoyes = { ...(v.renvoyes || {}), [p.id]: t + L.RENVOI_DELAI_MS };
    v.quitteLe = t;
    if (v.anciennete?.[p.id]) v.anciennete[p.id] = Math.floor(v.anciennete[p.id] * L.GRADE_APRES_RENVOI);
    this.syncEmploi(v);
    this.avertirJoueur(id, `🔥 LICENCIÉ·E — ${M.nom}`, `Vous avez manqué ${L.MANQUES_AVANT_RENVOI} jours de suite l’objectif de ${L.objectifDe(M)} service(s) par jour : vous êtes licencié·e. Votre ancienneté est divisée par deux et vous ne pouvez pas reprendre ce poste avant 24 h (ni aucun autre avant 5 h).`);
    this.garderVie(id);
    return { id: p.id, nom: M.nom };
  };

  // ce que montre le panneau " carriere " : tous les postes avec horaires, objectifs, avertissements
  P.vuePostes = function (id, v, t = Date.now()) {
    const e = this.ecoDe(id);
    return this.emploisDe(v).map((p) => {
      const M = this.metier(p.id);
      if (!M) return null;
      const h = L.horaireDe(p.id, M);
      const faits = p.faits && p.faits.jour === Vie.jourDe(t) ? p.faits.n : 0;
      return {
        id: p.id, nom: M.nom, emoji: M.emoji, lieu: M.lieu ? M.ou : null, depuis: p.depuis, horaire: h, texteHoraire: L.texteHoraire(h), ouvert: this.horairesActifs() ? L.dansHoraire(L.heureDe(t), h) : true,
        objectif: L.objectifDe(M), faits, avert: p.avert || 0, serie: p.serie || 0, salaire: this.salaireDe(v, M, p.id),
        prochain: Math.max(0, (p.dernier || 0) + M.pause * this.echelle() - t),
        numeriquesAujourdhui: e.numeriques || 0,
      };
    }).filter(Boolean);
  };
  // (les horaires ne s'appliquent pas aux bancs d'essai, sauf si un banc le demande : sinon l'heure de la journee changerait les resultats)
  P.horairesActifs = function () { return !this.env?.MODE_ESSAI || Boolean(this.horairesEssai); };

  // ---------------------------------------------------------------- les actions " eco-... "
  async function actionEco(ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    switch (m.action) {
      case "eco-etat": {
        await this.chargerEntreprises();
        await this.graineBourse();
        this.jugerPostes(moi.id, v, maintenant);
        return this.envoyer(ws, { t: "eco", postes: this.vuePostes(moi.id, v, maintenant), reprise: Math.max(0, (v.faillite?.derniere || 0) + L.DELAI_APRES_FAILLITE_MS - maintenant), faillites: v.faillite?.n || 0, renvoyes: v.renvoyes || {} });
      }
      // verser de l'argent PERSONNEL dans la caisse d'une entreprise (renflouer une dette) : cet argent y reste, l'encaisser coute l'impot sur les societes
      case "eco-renflouer": {
        const ent = await this.chargerEntreprises();
        await this.graineBourse();
        const b = (ent[moi.id] || []).find((x) => x.id === m.id);
        if (!b) return refus("Entreprise introuvable.");
        const montant = Math.floor(Number(m.montant));
        if (!(montant > 0)) return refus("Montant invalide.");
        this.comptabiliser(b, maintenant);
        if (!this.payer(ws, moi.id, montant, `renflouer ${b.nom}`)) return;
        b.caisse = Math.round((b.caisse || 0) + montant);
        this.garderEntreprises();
        this.envoyer(ws, { t: "achat", texte: `💶 ${francs(montant)} versés dans la caisse de ${b.nom} (caisse : ${francs(b.caisse)})`, prix: montant });
        this.envoyerVie(moi.id);
        return this.envoyerBusiness(moi.id);
      }
      default:
    }
  }
}

// la faillite laisse une trace sur la vie du proprietaire (elle le suit de ville en ville)
function marquerFaillite(v, t = Date.now()) {
  v.faillite = { n: (v.faillite?.n || 0) + 1, derniere: t };
}
