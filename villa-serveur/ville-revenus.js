// Les NOUVEAUX REVENUS cote serveur : contrats, coursier, agence de location, concours (regles et chiffres : lib/jeux/revenus.js).
// Messages { t: "vie", action: "rev-liste" | "rev-contrat-prendre" | "rev-contrat-rendre" | "rev-contrat-abandon" | "rev-coursier-prendre" |
// "rev-coursier-livrer" | "rev-coursier-abandon" | "rev-agence-mettre" | "rev-agence-retirer" | "rev-agence-encaisser" |
// "rev-concours-inscrire" | "rev-concours-repondre" } ; reponse { t: "revenus", ... }.
// Rien ne cree d'argent sans risque ni plafond : les travaux (contrats, coursier) passent par gagner() (plafond et impot du jour), les loyers
// sont plafonnes par objet et par jour, le concours est un jeu a somme nulle (les mises des joueurs, moins 10 % pour la ville).
import * as R from "../lib/jeux/revenus.js";
import { entree } from "../lib/jeux/surs.js";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Eco from "../lib/jeux/economie.js";
import * as Q from "../lib/jeux/quiz.js";
import { valeurBien } from "../lib/jeux/immobilier.js";

const francs = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
const bruit = (k, s) => { const x = Math.sin(k * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };

export function installerRevenus(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), rev: actionRev };

  const etatDe = (v) => {
    const r = v.revenus = v.revenus && typeof v.revenus === "object" ? v.revenus : {};
    if (!Array.isArray(r.agence)) r.agence = [];
    if (!r.contratsJour) r.contratsJour = { jour: "", n: 0 };
    return r;
  };
  const centre = (pv, id) => { const L = pv.lieu(id); return L ? { x: (L.x0 + L.x1) / 2, z: (L.z0 + L.z1) / 2 } : null; };

  // ---------------------------------------------------------------- l'argent du a un joueur absent (gains de concours)
  P.crediter = function (id, montant, titre, texte) {
    const v = this.vieDe(id);
    if (v && !v.parti) { v.argent += montant; this.courrierSimple?.(id, titre, texte); this.garderVie(id); if (this.etats.has(id)) { this.envoyerA(id, { t: "achat", texte: `${titre} — ${texte}`, prix: 0 }); this.envoyerVie(id); } return; }
    this.ctx.storage.get(`dus:${id}`).then((a) => this.ctx.storage.put(`dus:${id}`, [...(Array.isArray(a) ? a : []), { montant, titre, texte }])).catch((e) => console.error("dus", e?.message));
  };
  P.reclamerDus = async function (id) {
    const a = await this.ctx.storage.get(`dus:${id}`);
    if (!Array.isArray(a) || !a.length) return;
    await this.ctx.storage.delete(`dus:${id}`);
    const v = this.vieDe(id);
    if (!v) return;
    for (const x of a) { v.argent += x.montant; this.courrierSimple?.(id, x.titre, x.texte); }
    this.garderVie(id);
  };

  // ---------------------------------------------------------------- les loyers de l'agence (rattrapes a la demande)
  P.prixAgence = function (e) {
    if (e.kind === "maison") return valeurBien(this.pv.parcelle(e.ref), this.parcelles?.[e.ref]?.achetee);
    return Vie.VEHICULES[e.ref]?.prix || 0;
  };
  P.reglerAgence = function (id, v, maintenant) {
    const r = etatDe(v);
    const JOUR = R.JOUR_MS * this.echelle();
    let net = 0; const dit = [];
    const parJour = new Map();
    for (const e of r.agence) {
      if (e.kind === "maison" && !(v.parcelles || []).includes(e.ref)) { e.perdu = true; continue; }      // la maison n'est plus a lui : fin de la location
      const jours = Math.min(R.AGENCE.accrualJours, Math.floor((maintenant - e.derniere) / JOUR));
      if (jours < 1) continue;
      const i0 = Math.floor(e.derniere / JOUR);
      const prix = this.prixAgence(e);
      for (let k = 1; k <= jours; k++) {
        const l = R.loyerAgence(e.kind, prix, e.ref, i0 + k);
        parJour.set(i0 + k, (parJour.get(i0 + k) || 0) + l.net);
        if (l.avarie) { net -= l.avarie; dit.push(`🔧 avarie sur ${Vie.VEHICULES[e.ref]?.nom || e.ref} : −${francs(l.avarie)}`); }
      }
      e.derniere += jours * JOUR;                                                      // (on garde le reste d'une journee entamee)
    }
    r.agence = r.agence.filter((e) => !e.perdu);
    for (const s of parJour.values()) net += Math.min(s, R.AGENCE.plafondJour);
    if (net > 0) { v.argent += net; this.recetteVille?.(-net); }
    else if (net < 0) { const du = Math.min(Math.floor(v.argent), -net); v.argent -= du; this.recetteVille?.(du); net = -du; }
    if (net) { this.garderVie(id); this.envoyerA(id, { t: "achat", texte: `🏘️ Agence de location : ${net >= 0 ? "+" : "−"}${francs(Math.abs(net))}${dit.length ? ` (${dit.join(", ")})` : ""}`, prix: 0 }); }
    return net;
  };

  // ---------------------------------------------------------------- le concours
  // (l'etat est en memoire sous « concoursRev » : « concours » est le concours de maths de l'amphi (vie.js), de forme differente ;
  //  les deux se partageaient le meme nom et se cassaient l'un l'autre. La cle de STOCKAGE « concours » ne change pas.)
  P.concoursEtat = async function (maintenant) {
    if (this.concoursRev === undefined) this.concoursRev = (await this.ctx.storage.get("concours")) || null;
    const c = R.creneauConcours(maintenant);
    if (!this.concoursRev || this.concoursRev.c !== c) {
      if (this.concoursRev && !this.concoursRev.resolu) await this.resoudreConcours(this.concoursRev, maintenant);
      const matieres = R.CONCOURS.matieres;
      this.concoursRev = { c, matiere: matieres[c % matieres.length], questions: Array.from({ length: R.CONCOURS.questions }, () => Q.question(matieres[c % matieres.length], Math.random)), inscrits: {}, resolu: false, precedent: this.concoursRev?.resultat || null };
      await this.ctx.storage.put("concours", this.concoursRev);
    }
    const etat = this.concoursRev;
    if (!etat.resolu && maintenant >= R.debutConcours(etat.c) + R.CONCOURS.duree) await this.resoudreConcours(etat, maintenant);
    return etat;
  };
  P.resoudreConcours = async function (etat, maintenant) {
    etat.resolu = true;
    const fin = R.debutConcours(etat.c) + R.CONCOURS.duree;
    const liste = Object.entries(etat.inscrits).map(([id, x]) => ({ id: Number(id), nom: x.nom, score: x.score, temps: (x.tFin || fin) - x.t0 }));
    liste.sort((a, b) => b.score - a.score || a.temps - b.temps);
    const cagnotte = liste.length * R.CONCOURS.mise;
    const gains = new Map();
    if (liste.length < R.CONCOURS.minimum) {
      for (const x of liste) gains.set(x.id, R.CONCOURS.mise);                       // pas assez de monde : tout le monde est rembourse
    } else {
      let verse = 0;
      R.CONCOURS.parts.forEach((p, i) => { const g = Math.floor(cagnotte * (1 - R.CONCOURS.ville) * p); gains.set(liste[i].id, g); verse += g; });
      this.recetteVille?.(cagnotte - verse);                                         // le reste (10 % + les arrondis) va a la ville
    }
    etat.resultat = liste.map((x, i) => ({ rang: i + 1, ...x, gain: gains.get(x.id) || 0 }));
    for (const x of etat.resultat) if (x.gain > 0) this.crediter(x.id, x.gain, "🏆 Concours", liste.length < R.CONCOURS.minimum ? `Pas assez de participants : votre mise de ${francs(R.CONCOURS.mise)} est remboursée.` : `Vous finissez ${x.rang}e au concours (${x.score}/${R.CONCOURS.questions}) : +${francs(x.gain)} !`);
    await this.ctx.storage.put("concours", etat);
  };

  // ---------------------------------------------------------------- ce que voit le joueur
  P.vueRevenus = async function (id, maintenant = Date.now()) {
    const v = this.vieDe(id);
    const r = etatDe(v);
    const n = Vie.niveauDe(v.xp);
    const jour = Vie.jourDe(maintenant);
    const co = r.contrat;
    const E = this.echelle();
    // coursier
    const s = Math.floor(maintenant / (R.COURSIER.rotation * E));
    const offresC = Array.from({ length: R.COURSIER.offres }, (_, i) => {
      const L = R.COURSIER.lieux;
      const a = Math.floor(bruit(s * 7 + i, 1.3) * L.length);
      const b = (a + 1 + Math.floor(bruit(s * 7 + i, 2.9) * (L.length - 1))) % L.length;
      const ca = centre(this.pv, L[a]); const cb = centre(this.pv, L[b]);
      if (!ca || !cb) return null;
      const dist = Math.round(Math.hypot(ca.x - cb.x, ca.z - cb.z));
      if (dist < R.COURSIER.distanceMin) return null;
      return { id: `${s}:${i}`, de: L[a], vers: L[b], deNom: this.pv.lieu(L[a]).nom, versNom: this.pv.lieu(L[b]).nom, distance: dist, paie: R.paieCoursier(dist), delai: R.delaiCoursier(dist) };
    }).filter(Boolean);
    const etat = await this.concoursEtat(maintenant);
    const dedans = etat.inscrits[id];
    const debut = R.debutConcours(etat.c);
    const q = dedans && dedans.i < R.CONCOURS.questions ? etat.questions[dedans.i] : null;
    return {
      t: "revenus", now: maintenant,
      contrats: { offres: R.offresContrats(maintenant).map((k) => ({ id: k, ...R.CONTRATS[k], chanceEchec: R.chanceEchec(k, n) })), actif: co ? { id: co.id, reste: Math.max(0, co.fin - maintenant), pret: co.fin <= maintenant } : null, aujourdhui: r.contratsJour.jour === jour ? r.contratsJour.n : 0, max: R.CONTRATS_PAR_JOUR },
      coursier: { offres: offresC, actif: r.coursier?.job ? { ...r.coursier.job, reste: Math.max(0, r.coursier.job.limite - maintenant) } : null, prochainDans: Math.max(0, (r.coursier?.dernier || 0) + R.COURSIER.pause * E - maintenant) },
      agence: {
        items: r.agence.map((e) => ({ kind: e.kind, ref: e.ref, nom: e.kind === "maison" ? `Maison ${e.ref}` : (Vie.VEHICULES[e.ref]?.nom || e.ref), emoji: e.kind === "maison" ? "🏠" : (Vie.VEHICULES[e.ref]?.emoji || "🚗"), prix: this.prixAgence(e), parJour: Math.round(Math.min(R.AGENCE.plafondObjetJour, this.prixAgence(e) * (e.kind === "maison" ? R.AGENCE.tauxMaison : R.AGENCE.tauxVehicule) * 0.65 * (1 - R.AGENCE.commission))) })),
        possibles: [
          ...(v.parcelles || []).filter((p) => p !== v.parcelle && !r.agence.some((e) => e.kind === "maison" && e.ref === p)).map((p) => ({ kind: "maison", ref: p, nom: `Maison ${p}`, emoji: "🏠", prix: valeurBien(this.pv.parcelle(p), this.parcelles?.[p]?.achetee) })),
          ...(v.vehicules || []).filter((k) => k !== Vie.VEHICULE_OFFERT && Vie.VEHICULES[k]?.prix > 0 && !v.volees?.[k]).map((k) => ({ kind: "vehicule", ref: k, nom: Vie.VEHICULES[k].nom, emoji: Vie.VEHICULES[k].emoji, prix: Vie.VEHICULES[k].prix })),
        ],
        regles: { commission: R.AGENCE.commission, plafondObjetJour: R.AGENCE.plafondObjetJour, plafondJour: R.AGENCE.plafondJour, chanceAvarie: R.AGENCE.chanceAvarie, coutAvarie: R.AGENCE.coutAvarie },
      },
      concours: {
        matiere: etat.matiere, mise: R.CONCOURS.mise, participants: Object.keys(etat.inscrits).length, cagnotte: Object.keys(etat.inscrits).length * R.CONCOURS.mise,
        inscriptionJusqua: debut + R.CONCOURS.ouvert, resultatA: debut + R.CONCOURS.duree, prochain: debut + R.CONCOURS.creneau, resolu: etat.resolu, questions: R.CONCOURS.questions, minimum: R.CONCOURS.minimum,
        moi: dedans ? { i: dedans.i, score: dedans.score, fini: dedans.i >= R.CONCOURS.questions, question: q ? Q.vueQuestion(q, dedans.i) : null } : null,
        resultat: (etat.resolu ? etat.resultat : etat.precedent) || null,
      },
    };
  };

  async function actionRev(ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const E = this.echelle();
    const admin = moi.role === "admin";
    const r = etatDe(v);
    const l = this.posLocale(moi);
    const pres = (id, marge = 8) => { const L = this.pv.lieu(id); return Boolean(l && L && l.x > L.x0 - marge && l.x < L.x1 + marge && l.z > L.z0 - marge && l.z < L.z1 + marge); };
    const fini = async () => { this.garderVie(moi.id); this.envoyerVie(moi.id); this.envoyer(ws, await this.vueRevenus(moi.id, Date.now())); };
    this.reglerAgence(moi.id, v, maintenant);
    switch (m.action) {
      case "rev-liste": return fini();
      // ---------------- les contrats
      case "rev-contrat-prendre": {
        const C = entree(R.CONTRATS, String(m.id));
        if (!C || !R.offresContrats(maintenant).includes(String(m.id))) return refus("Ce contrat n’est pas proposé en ce moment.");
        if (r.contrat) return refus("Vous avez déjà un contrat en cours : terminez-le ou abandonnez-le.");
        if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
        const jour = Vie.jourDe(maintenant);
        if (r.contratsJour.jour !== jour) r.contratsJour = { jour, n: 0 };
        if (r.contratsJour.n >= R.CONTRATS_PAR_JOUR) return refus(`Au plus ${R.CONTRATS_PAR_JOUR} contrats par jour.`);
        if (v.besoins.energie < C.energie + Eco.ENERGIE_MIN_TRAVAIL) return refus("Trop fatigué·e pour ce contrat : dormez ou buvez un café.");
        if (v.besoins.faim < Eco.FAIM_MIN_TRAVAIL) return refus("Vous avez trop faim : mangez d’abord.");
        this.ajouterBesoins(moi.id, { energie: -C.energie, faim: -2 });
        r.contratsJour.n++;
        r.contrat = { id: String(m.id), debut: maintenant, fin: maintenant + C.duree * 60000 * E };
        this.envoyer(ws, { t: "achat", texte: `${C.emoji} Contrat accepté : ${C.nom} (${C.duree} min, ${francs(C.paie)}). Risque d’échec ${Math.round(R.chanceEchec(String(m.id), Vie.niveauDe(v.xp)) * 100)} %.`, prix: 0 });
        return fini();
      }
      case "rev-contrat-rendre": {
        const co = r.contrat;
        if (!co) return refus("Aucun contrat en cours.");
        if (co.fin > maintenant) return refus("Le contrat n’est pas fini : patience.");
        const C = R.CONTRATS[co.id];
        r.contrat = null;                                                      // d'abord : un double clic ne paie pas deux fois
        if (Math.random() < R.chanceEchec(co.id, Vie.niveauDe(v.xp))) {
          const amende = admin ? 0 : Math.min(Math.floor(v.argent), C.amende);
          v.argent -= amende; this.recetteVille?.(amende);
          this.envoyer(ws, { t: "achat", texte: `💥 Contrat raté : ${C.nom}. Pas de paie${amende ? `, pénalité ${francs(amende)}` : ""}.`, prix: 0 });
          return fini();
        }
        const recu = this.gagner(moi.id, { argent: C.paie, xp: 8, compte: "contrats", activite: true }, `${C.emoji} ${C.nom}`);
        this.envoyer(ws, { t: "achat", texte: `${C.emoji} Contrat réussi : +${francs(recu)}`, prix: 0 });
        return fini();
      }
      case "rev-contrat-abandon":
        if (!r.contrat) return;
        r.contrat = null;
        this.envoyer(ws, { t: "achat", texte: "Contrat abandonné (la fatigue est perdue, pas de paie).", prix: 0 });
        return fini();
      // ---------------- le coursier
      case "rev-coursier-prendre": {
        r.coursier = r.coursier || {};
        if (r.coursier.job) return refus("Vous avez déjà un colis à livrer.");
        if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
        const reste = (r.coursier.dernier || 0) + R.COURSIER.pause * E - maintenant;
        if (reste > 0) return refus(`Une livraison toutes les ${Math.round(R.COURSIER.pause / 60000)} minutes : encore ${Math.ceil(reste / 1000)} s.`);
        const vue = await this.vueRevenus(moi.id, maintenant);
        const o = vue.coursier.offres.find((x) => x.id === String(m.offre));
        if (!o) return refus("Cette course n’est plus proposée.");
        if (!pres(o.de) && !admin) return refus(`Le colis est à prendre sur place : ${o.deNom}.`);
        r.coursier.job = { ...o, pris: maintenant, limite: maintenant + o.delai * E };
        this.envoyer(ws, { t: "achat", texte: `📦 Colis pris à ${o.deNom} : à livrer à ${o.versNom} avant ${Math.ceil(o.delai / 60000)} min (${francs(o.paie)}).`, prix: 0 });
        return fini();
      }
      case "rev-coursier-livrer": {
        const j = r.coursier?.job;
        if (!j) return refus("Vous n’avez pas de colis.");
        if (!pres(j.vers) && !admin) return refus(`Livrez à : ${j.versNom}.`);
        r.coursier.job = null;
        r.coursier.dernier = maintenant;
        const duree = maintenant - j.pris;
        const delai = (j.limite - j.pris);
        if (duree > delai * 2) {
          const amende = admin ? 0 : Math.min(Math.floor(v.argent), R.COURSIER.amende);
          v.argent -= amende; this.recetteVille?.(amende);
          this.envoyer(ws, { t: "achat", texte: `⌛ Colis livré beaucoup trop tard : le client refuse${amende ? ` (pénalité ${francs(amende)})` : ""}.`, prix: 0 });
          return fini();
        }
        const retard = maintenant > j.limite;
        const recu = this.gagner(moi.id, { argent: Math.round(j.paie * (retard ? R.COURSIER.retardPaie : 1)), xp: 6, compte: "livraisons", activite: true }, `📦 Livraison à ${j.versNom}${retard ? " (en retard)" : ""}`);
        this.envoyer(ws, { t: "achat", texte: `📦 Colis livré${retard ? " en retard (paie réduite de moitié)" : " dans les temps"} : +${francs(recu)}`, prix: 0 });
        return fini();
      }
      case "rev-coursier-abandon":
        if (!r.coursier?.job) return;
        r.coursier.job = null; r.coursier.dernier = maintenant;
        this.envoyer(ws, { t: "achat", texte: "Colis rendu : course abandonnée.", prix: 0 });
        return fini();
      // ---------------- l'agence de location
      case "rev-agence-mettre": {
        const kind = m.kind === "maison" ? "maison" : "vehicule";
        const ref = String(m.ref || "");
        if (r.agence.some((e) => e.kind === kind && e.ref === ref)) return refus("C’est déjà à l’agence.");
        if (kind === "maison") {
          if (!(v.parcelles || []).includes(ref)) return refus("Ce n’est pas votre maison.");
          if (ref === v.parcelle) return refus("Votre maison principale (celle où vous vivez) ne se loue pas à l’agence : mettez-y une maison secondaire.");
        } else {
          const d = Vie.VEHICULES[ref];
          if (!d || !(d.prix > 0) || ref === Vie.VEHICULE_OFFERT || d.cache) return refus("Ce véhicule ne se loue pas.");
          if (!(v.vehicules || []).includes(ref)) return refus("Vous n’avez pas ce véhicule.");
          if (v.volees?.[ref]) return refus("Ce véhicule est volé.");
          if (moi.volant === ref) return refus("Descendez du véhicule d’abord.");
          v.vehicules = v.vehicules.filter((k) => k !== ref);                 // il quitte le garage : introuvable, invendable, involable tant qu'il est loue
          const g = this.garees?.().get(`p${moi.id}`);
          if (g?.type === ref) { this.garees().delete(`p${moi.id}`); this.diffuserGarees?.(); }
        }
        r.agence.push({ kind, ref, depuis: maintenant, derniere: maintenant });
        this.envoyer(ws, { t: "achat", texte: `🏘️ Mis en location à l’agence (commission ${Math.round(R.AGENCE.commission * 100)} %, 3 jours de loyers au plus d’un coup, avaries possibles).`, prix: 0 });
        return fini();
      }
      case "rev-agence-retirer": {
        const e = r.agence.find((x) => x.kind === (m.kind === "maison" ? "maison" : "vehicule") && x.ref === String(m.ref));
        if (!e) return refus("Ce n’est pas à l’agence.");
        r.agence = r.agence.filter((x) => x !== e);
        if (e.kind === "vehicule" && !v.vehicules.includes(e.ref)) v.vehicules.push(e.ref);
        this.envoyer(ws, { t: "achat", texte: "Retiré de l’agence (loyers déjà réglés versés).", prix: 0 });
        return fini();
      }
      case "rev-agence-encaisser": return fini();                                // (regler() a deja tout verse en entrant dans la fonction)
      // ---------------- le concours
      case "rev-concours-inscrire": {
        const etat = await this.concoursEtat(maintenant);
        const debut = R.debutConcours(etat.c);
        if (maintenant > debut + R.CONCOURS.ouvert || etat.resolu) return refus("Les inscriptions sont closes : prochain concours dans quelques minutes.");
        if (etat.inscrits[moi.id]) return refus("Vous êtes déjà inscrit·e.");
        if (!this.payer(ws, moi.id, R.CONCOURS.mise, "vous inscrire au concours")) return;
        etat.inscrits[moi.id] = { nom: moi.nom, i: 0, score: 0, t0: maintenant, tFin: null };
        await this.ctx.storage.put("concours", etat);
        this.envoyer(ws, { t: "achat", texte: `🏆 Inscrit·e au concours (${francs(R.CONCOURS.mise)} de mise) : ${R.CONCOURS.questions} questions, les 3 meilleurs se partagent la cagnotte.`, prix: R.CONCOURS.mise });
        return fini();
      }
      case "rev-concours-repondre": {
        const etat = await this.concoursEtat(maintenant);
        const x = etat.inscrits[moi.id];
        if (!x || etat.resolu) return refus("Vous ne participez pas à ce concours.");
        if (x.i >= R.CONCOURS.questions) return refus("Vous avez terminé.");
        if (String(m.choix) === etat.questions[x.i].reponse) x.score++;
        x.i++;
        if (x.i >= R.CONCOURS.questions) x.tFin = maintenant;
        await this.ctx.storage.put("concours", etat);
        return fini();
      }
      default:
    }
  }
}
