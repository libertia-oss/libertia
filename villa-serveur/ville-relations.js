// Les relations entre joueurs, cote serveur : ami, meilleur ami (10 au plus), couple (1 au plus), avec DEMANDE puis
// ACCEPTATION ou REFUS ; le partage du couple (Ways, argent, maisons, entreprises, vehicules) et la rupture.
// Regles de securite (voir lib/jeux/relations.js) : un partage donne un acces, jamais la propriete ; il faut que les DEUX
// l'aient allume ; chacun peut le couper a tout instant ; l'argent de l'autre ne se prend que par un retrait plafonne et
// journalise, 24 h apres l'accord ; une rupture ne deplace rien (chacun garde SES biens et SON argent).
// Messages { t: "vie", action: "rel-etat" | "rel-demande" | "rel-reponse" | "rel-retirer" | "rel-partage" | "rel-retrait" |
// "rel-biz" | "rel-taxi" } ; les anciens « ami-demande », « ami-reponse » et « meilleur » passent aussi par ici.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as R from "../lib/jeux/relations.js";
import * as F from "../lib/jeux/finance.js";
import * as E from "../lib/jeux/evenements.js";
import { cleLien } from "./vie.js";
import * as T from "../lib/jeux/taxi.js";

export function installerRelations(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), rel: actionRel };

  // ------------------------------------------------------------------ outils
  const miroir = (v) => { v.meilleur = v.meilleurs[0] || null; };
  const message = (ws, texte) => ws && ws.send && ws.send(JSON.stringify({ t: "achat", texte, prix: 0 }));
  const erreur = function (ws, texte) { this.envoyer(ws, { t: "erreur", message: texte }); };
  const joueur = function (id, v) { return { id, v, admin: this.etats.get(id)?.role === "admin" || Boolean(v.admin) }; };
  const nomDe = function (id, v) { return this.etats.get(id)?.nom || v?.nom || "Membre"; };
  const rafraichir = function (...ids) { for (const id of ids) { this.garderVie(id); if (this.etats.has(id)) this.envoyerVie(id); } };

  // la vie de n'importe quel membre (en ligne ou non) ; `lacher` la libere si on l'avait chargee juste pour l'occasion
  P.relCharger = async function (id) {
    if (!Number.isInteger(id) || id <= 0) return null;
    const dejaLa = this.vieDe(id);
    if (dejaLa) return { v: dejaLa, lacher: async () => {} };
    if (!(await this.ctx.storage.get(`vie:${id}`))) return null;
    const v = await this.chargerVie(id);
    return { v, lacher: async () => { if (!this.etats.has(id)) { await this.viderVies(); this.vies?.delete(id); } } };
  };

  // ------------------------------------------------------------------ ce que les autres modules demandent (synchrone)
  P.conjointDe = function (id) { return this.vieDe(id)?.rel?.couple?.id || 0; };
  // le partage `categorie` est-il actif entre a et b (couple reciproque, les deux l'ont allume, 24 h pour l'argent) ?
  P.partage = function (a, b, categorie, maintenant = Date.now()) {
    const va = this.vieDe(a);
    const vb = this.vieDe(b);
    return Boolean(va && vb && a !== b && R.partageActif(va, vb, categorie, a, b, maintenant));
  };
  P.conjointsWays = function (a, b) { return this.partage(a, b, "ways"); };
  // les vehicules qu'un membre peut utiliser : les siens + ceux de son conjoint s'ils sont partages
  P.vehiculesPour = function (id) {
    const siens = this.vehiculesDe(id);
    const c = this.conjointDe(id);
    if (!c || !this.partage(id, c, "vehicules")) return siens;
    return [...new Set([...siens, ...this.vehiculesDe(c)])];
  };
  // a qui est vraiment ce vehicule quand `id` le gare : a lui, ou a son conjoint s'il le lui prete
  P.proprioVehicule = function (id, type) {
    if (this.vehiculesDe(id).includes(type)) return id;
    const c = this.conjointDe(id);
    return c && this.partage(id, c, "vehicules") && this.vehiculesDe(c).includes(type) ? c : id;
  };
  // `id` est-il le proprietaire, ou le conjoint autorise, d'un vehicule gare au nom de `proprio` ?
  P.estLeSien = function (id, proprio) { return id === proprio || Boolean(proprio && this.conjointDe(id) === proprio && this.partage(id, proprio, "vehicules")); };
  P.peutSurMaison = function (id, proprio) { return id === proprio || (this.conjointDe(id) === proprio && this.partage(id, proprio, "maisons")); };
  // deux conjoints qui ont partage leurs vies : on garde la vie de l'autre en memoire tant que l'un des deux est connecte
  P.chargerConjoint = async function (id) {
    const c = this.vieDe(id)?.rel?.couple?.id;
    if (c && !this.vieDe(c)) await this.relCharger(c);
  };
  P.relGarder = function (id) {
    const c = this.conjointDe(id);
    if (!c) return false;
    if (this.etats.has(c)) return true;           // le conjoint est la : on garde les deux vies
    this.vies?.delete(c);                          // sinon on libere aussi la sienne (deja sauvee par viderVies)
    return false;
  };
  // l'icone a cote du pseudo de chacun : { id: "❤️" | "💛" }
  P.iconesRelations = function () {
    const icones = {};
    for (const id of this.etats.keys()) { const i = R.iconeDe(this.vieDe(id)); if (i) icones[id] = i; }
    return icones;
  };
  // a tous, seulement ce qui change : { id: icone } (une icone vide = plus d'icone)
  P.diffuserIcones = function (ids) {
    const icones = {};
    for (const id of ids) icones[id] = R.iconeDe(this.vieDe(id)) || "";
    this.diffuser({ t: "rel-icones", delta: true, icones });
  };

  // ------------------------------------------------------------------ la vue envoyee au navigateur
  P.vueRelations = function (id, maintenant = Date.now()) {
    const v = this.vieDe(id);
    if (!v) return null;
    const jour = Vie.jourDe(maintenant);
    const c = v.rel.couple;
    const vc = c ? this.vieDe(c.id) : null;
    const reste = Math.max(0, R.DEMANDES_PAR_JOUR - (v.rel.jour.jour === jour ? v.rel.jour.n : 0));
    let couple = null;
    if (c) {
      const partage = {};
      for (const k of R.IDS_CATEGORIES) {
        const moi = v.rel.couple.partage[k] > 0;
        const lui = (vc?.rel?.couple?.partage?.[k] || 0) > 0;
        const depuis = moi && lui ? Math.max(v.rel.couple.partage[k], vc.rel.couple.partage[k]) : 0;
        partage[k] = { moi, lui, actif: this.partage(id, c.id, k, maintenant), dans: k === "argent" && depuis ? Math.max(0, depuis + R.ATTENTE_ARGENT_MS - maintenant) : 0 };
      }
      const pid = vc?.parcelle || null;
      const ent = (this.entreprises?.[c.id] || []).map((b) => ({ id: b.id, nom: b.nom, type: b.type, niveau: b.niveau, caisse: Math.floor(b.caisse || 0) }));
      couple = {
        id: c.id, nom: this.etats.get(c.id)?.nom || vc?.nom || c.nom, depuis: c.depuis, en: this.etats.has(c.id), partage,
        ways: partage.ways.actif ? { numero: E.numeroWays(c.id), compte: E.compteBancaire(c.id) } : null,
        // de l'argent de l'autre, on ne montre que ce qui peut etre pris
        retrait: partage.argent.actif && vc ? R.retraitRestant(vc, jour) : 0,
        maison: partage.maisons.actif && pid ? { pid } : null,
        entreprises: partage.entreprises.actif ? ent : [],
        vehicules: partage.vehicules.actif ? this.vehiculesDe(c.id).filter((k) => Vie.VEHICULES[k] && !Vie.VEHICULES[k].cache) : [],
        // fortune du couple : la somme des fortunes de chacun, chaque bien n'etant compte qu'une fois (il n'est qu'a un des deux)
        fortune: vc && this.fortuneDe ? this.fortuneDe(v, id, maintenant).total + this.fortuneDe(vc, c.id, maintenant).total : null,
      };
    }
    return {
      meilleurs: v.meilleurs.map((b) => ({ id: b.id, nom: this.etats.get(b.id)?.nom || b.nom, en: this.etats.has(b.id) })),
      max: { meilleurs: R.MAX_MEILLEURS, couple: R.MAX_COUPLE },
      recues: v.rel.recues.filter((d) => maintenant - d.quand < R.VALIDITE_DEMANDE_MS),
      envoyees: v.rel.envoyees.filter((d) => maintenant - d.quand < R.VALIDITE_DEMANDE_MS).map((d) => ({ ...d, nom: this.nomDe?.(d.a) || "Membre" })),
      demandesRestantes: reste,
      couple,
      rupture: v.rel.rupture && v.rel.rupture.jusqu > maintenant ? v.rel.rupture.jusqu - maintenant : 0,
      journal: v.rel.journal,
      majeur: v.majeur,
    };
  };
  P.envoyerRelations = function (id) {
    const vue = this.vueRelations(id);
    if (vue) this.envoyerA(id, { t: "rel", rel: vue });
  };

  // ------------------------------------------------------------------ les demandes
  P.relDemande = async function (ws, moi, a, type, maintenant = Date.now()) {
    const refus = (t) => erreur.call(this, ws, t);
    if (!Number.isInteger(a) || !R.TYPES[type]) return;
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const cible = await this.relCharger(a);
    if (!cible) return refus("Cette personne est introuvable.");
    try {
      const va = cible.v;
      const de = joueur.call(this, moi.id, v);
      const vers = joueur.call(this, a, va);
      const non = R.refusDemande(type, de, vers, maintenant);
      if (non) return refus(non);
      const jour = Vie.jourDe(maintenant);
      if (v.rel.jour.jour !== jour) v.rel.jour = { jour, n: 0 };
      if (v.rel.jour.n >= R.DEMANDES_PAR_JOUR) return refus(`Pas plus de ${R.DEMANDES_PAR_JOUR} demandes par jour : revenez demain.`);
      const refuse = v.rel.refus[`${a}:${type}`];
      if (refuse && maintenant - refuse < R.ATTENTE_REFUS_MS) return refus("Cette personne a refusé : attendez 24 h avant de redemander.");
      if (v.rel.envoyees.some((d) => d.a === a && d.type === type && maintenant - d.quand < R.VALIDITE_DEMANDE_MS)) return refus("Votre demande est déjà envoyée : patience.");
      if (va.rel.recues.some((d) => d.de === moi.id && d.type === type)) return refus("Votre demande est déjà envoyée : patience.");
      // elle vous a deja fait la meme demande : on l'accepte, simplement
      const croisee = v.rel.recues.find((d) => d.de === a && d.type === type);
      if (croisee) { cible.lacher && await cible.lacher(); return this.relReponse(ws, moi, a, type, true, maintenant); }
      if (va.rel.recues.length >= R.BOITE_MAX) return refus("Sa boîte de demandes est pleine.");
      v.rel.jour.n++;
      v.rel.envoyees.push({ a, type, quand: maintenant });
      if (v.rel.envoyees.length > R.BOITE_MAX) v.rel.envoyees.shift();
      va.rel.recues.push({ de: moi.id, nom: moi.nom, type, quand: maintenant });
      this.garderVie(moi.id);
      this.garderVie(a);
      // les amis gardent l'ancien message (fenetre « X veut devenir votre ami(e) »)
      this.envoyerA(a, type === "ami" ? { t: "ami-demande", de: moi.id, nom: moi.nom } : { t: "rel-demande", de: moi.id, nom: moi.nom, type });
      this.envoyerRelations(a);
      this.envoyer(ws, { t: "achat", texte: `${R.TYPES[type].emoji} Demande envoyée à ${nomDe.call(this, a, va)}.`, prix: 0 });
      this.envoyerRelations(moi.id);
    } finally { await cible.lacher(); }
  };

  P.relReponse = async function (ws, moi, a, type, oui, maintenant = Date.now()) {
    const refus = (t) => erreur.call(this, ws, t);
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    if (!v.rel.recues.some((d) => d.de === a && d.type === type)) return;
    const cible = await this.relCharger(a);
    try {
      const i = v.rel.recues.findIndex((d) => d.de === a && d.type === type);       // (apres l'attente : une autre reponse a pu passer)
      if (i < 0) return;
      const demande = v.rel.recues[i];
      // (plus d'attente possible entre les verifications et les changements ci-dessous : tout est fait d'un seul coup)
      v.rel.recues.splice(i, 1);
      if (cible) cible.v.rel.envoyees = cible.v.rel.envoyees.filter((d) => !(d.a === moi.id && d.type === type));
      this.garderVie(moi.id);
      if (!cible) return this.envoyerRelations(moi.id);
      const va = cible.v;
      this.garderVie(a);
      const nomA = nomDe.call(this, a, va) || demande.nom;
      if (maintenant - demande.quand > R.VALIDITE_DEMANDE_MS) { refus("Cette demande a expiré."); return this.envoyerRelations(moi.id); }
      if (!oui) {
        va.rel.refus[`${moi.id}:${type}`] = maintenant;
        this.envoyerA(a, { t: "erreur", message: `${moi.nom} a refusé votre demande (${R.TYPES[type].nom}).` });
        this.envoyerRelations(a);
        return this.envoyerRelations(moi.id);
      }
      // on re-verifie TOUT au moment d'accepter (blocage, limites, couple pris entre-temps...) : de = celui qui avait demande
      const non = R.refusDemande(type, joueur.call(this, a, va), joueur.call(this, moi.id, v), maintenant);
      if (non) { refus(non); this.envoyerRelations(moi.id); return; }
      if (type === "ami") {
        v.amis[a] = { nom: nomA, depuis: maintenant };
        va.amis[moi.id] = { nom: moi.nom, depuis: maintenant };
        this.liens = this.liens || new Map();
        const k = cleLien(moi.id, a);
        if (!this.liens.has(k)) this.liens.set(k, (await this.ctx.storage.get(`lien:${k}`)) || { points: 0, faneur: 0, t: 0 });
        this.objectif(moi.id, "ami");
        this.objectif(a, "ami");
      } else if (type === "meilleur") {
        v.meilleurs.push({ id: a, nom: nomA, depuis: maintenant });
        va.meilleurs.push({ id: moi.id, nom: moi.nom, depuis: maintenant });
        miroir(v); miroir(va);
        this.objectif(moi.id, "meilleur");
        this.objectif(a, "meilleur");
      } else {
        const neuf = (id, nom) => ({ id, nom, depuis: maintenant, partage: Object.fromEntries(R.IDS_CATEGORIES.map((k) => [k, 0])) });
        v.rel.couple = neuf(a, nomA);
        va.rel.couple = neuf(moi.id, moi.nom);
        v.rel.rupture = va.rel.rupture = null;
        // les autres demandes de couple, de part et d'autre, tombent
        for (const x of [v, va]) {
          x.rel.recues = x.rel.recues.filter((d) => d.type !== "couple");
          x.rel.envoyees = x.rel.envoyees.filter((d) => d.type !== "couple");
        }
      }
      const e = R.TYPES[type].emoji;
      this.envoyerA(a, { t: "amitie", nom: moi.nom, niveau: type === "ami" ? "Ami" : type === "meilleur" ? "est maintenant ton meilleur ami 💛" : "est maintenant en couple avec toi ❤️", emoji: e });
      this.envoyer(ws, { t: "amitie", nom: nomA, niveau: type === "ami" ? "Ami" : type === "meilleur" ? "est maintenant ton meilleur ami 💛" : "est maintenant en couple avec toi ❤️", emoji: e });
      rafraichir.call(this, moi.id, a);
      this.envoyerRelations(moi.id);
      this.envoyerRelations(a);
      if (type !== "ami") this.diffuserIcones([moi.id, a]);
    } finally { await cible?.lacher(); }
  };

  // ------------------------------------------------------------------ retirer, rompre
  // retire un meilleur ami (l'un ou l'autre, ca coupe des deux cotes) ou rompt le couple (confirmation obligatoire)
  P.relRetirer = async function (ws, moi, a, type, confirme, maintenant = Date.now()) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const cible = await this.relCharger(a);
    try {
      if (type === "meilleur") {
        if (!v.meilleurs.some((b) => b.id === a)) return;
        v.meilleurs = v.meilleurs.filter((b) => b.id !== a);
        miroir(v);
        if (cible) { cible.v.meilleurs = cible.v.meilleurs.filter((b) => b.id !== moi.id); miroir(cible.v); this.garderVie(a); }
      } else if (type === "couple") {
        if (v.rel.couple?.id !== a) return;
        if (!confirme) return erreur.call(this, ws, "Confirmez la rupture : cette action est définitive.");
        this.relRompre(moi.id, v, a, cible?.v, maintenant);
        this.envoyerA(a, { t: "erreur", message: `${moi.nom} a mis fin à votre relation de couple.` });
      } else return;
      this.garderVie(moi.id);
      rafraichir.call(this, moi.id, a);
      this.envoyerRelations(moi.id);
      this.envoyerRelations(a);
      this.diffuserIcones([moi.id, a]);
    } finally { await cible?.lacher(); }
  };

  // la rupture : le couple disparait des deux vies, les partages sont coupes. RIEN n'est deplace : les maisons, voitures,
  // entreprises et l'argent n'ont jamais change de proprietaire.
  P.relRompre = function (id, v, a, va, maintenant = Date.now()) {
    const fin = maintenant + R.ATTENTE_RUPTURE_MS;
    v.rel.couple = null;
    v.rel.rupture = { jusqu: fin };
    if (va && va.rel.couple?.id === id) { va.rel.couple = null; va.rel.rupture = { jusqu: fin }; }
    this.garderVie(id);
    this.garderVie(a);
  };

  // un ami retire ou bloque : meilleur ami et couple tombent aussi
  P.apresRetraitAmi = async function (id, a) {
    const v = this.vieDe(id);
    const cible = await this.relCharger(a);
    try {
      if (v) { v.meilleurs = v.meilleurs.filter((b) => b.id !== a); miroir(v); }
      if (cible) { cible.v.meilleurs = cible.v.meilleurs.filter((b) => b.id !== id); miroir(cible.v); }
      if (v?.rel.couple?.id === a) this.relRompre(id, v, a, cible?.v);
      for (const [x, y] of [[v, a], [cible?.v, id]]) if (x) { x.rel.recues = x.rel.recues.filter((d) => d.de !== y); x.rel.envoyees = x.rel.envoyees.filter((d) => d.a !== y); }
      this.garderVie(id); this.garderVie(a);
      rafraichir.call(this, id, a);
      this.envoyerRelations(id); this.envoyerRelations(a);
      this.diffuserIcones([id, a]);
    } finally { await cible?.lacher(); }
  };

  // ------------------------------------------------------------------ le partage
  P.relPartage = function (ws, moi, categorie, oui, maintenant = Date.now()) {
    const v = this.vieDe(moi.id);
    const c = v?.rel.couple;
    if (!c || !R.IDS_CATEGORIES.includes(categorie)) return erreur.call(this, ws, "Vous n’êtes pas en couple.");
    if (oui && categorie === "argent" && (moi.role === "admin" || v.admin)) return erreur.call(this, ws, "Le partage de l’argent n’est pas possible pour ce compte.");
    if (oui && !this.vieDe(c.id)?.rel.couple) return erreur.call(this, ws, "Votre conjoint n’est pas disponible.");
    c.partage[categorie] = oui ? (c.partage[categorie] || maintenant) : 0;          // couper est immediat ; rallumer relance le delai
    this.garderVie(moi.id);
    this.envoyer(ws, { t: "achat", texte: `${oui ? "✅" : "⛔"} ${R.CATEGORIES.find((k) => k.id === categorie).nom} : ${oui ? "vous avez accepté de partager (l’autre doit accepter aussi)" : "partage coupé"}.`, prix: 0 });
    this.envoyerRelations(moi.id);
    this.envoyerRelations(c.id);
  };

  // retrait sur le compte du conjoint : plafonne par jour (compte de CELUI QUI PERD l'argent), journalise des deux cotes
  P.relRetrait = function (ws, moi, montant, maintenant = Date.now()) {
    const refus = (t) => erreur.call(this, ws, t);
    const v = this.vieDe(moi.id);
    const c = v?.rel.couple?.id;
    const source = c && this.vieDe(c);
    if (!source) return refus("Vous n’êtes pas en couple.");
    montant = Math.floor(Number(montant) || 0);
    if (!this.partage(moi.id, c, "argent", maintenant)) {
      const depuis = R.partageDepuis(v, source, "argent", moi.id, c);
      return refus(depuis ? "Le partage de l’argent s’active 24 h après votre accord à tous les deux." : "Le partage de l’argent n’est pas activé des deux côtés.");
    }
    if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
    if (montant < R.RETRAIT_MIN) return refus(`Au moins ${R.euros(R.RETRAIT_MIN)}.`);
    const jour = Vie.jourDe(maintenant);
    const reste = R.retraitRestant(source, jour);
    if (montant > reste) return refus(reste ? `Vous ne pouvez prendre que ${R.euros(reste)} aujourd’hui sur son compte.` : "La limite du jour est atteinte (ou son compte est vide).");
    // d'un seul geste : ce qui sort de l'un entre chez l'autre (aucune creation ni perte d'argent)
    source.argent -= montant;
    v.argent += montant;
    if (source.rel.retrait.jour !== jour) source.rel.retrait = { jour, n: 0 };
    source.rel.retrait.n += montant;
    const nomSource = this.nomDe?.(c) || source.nom || "Conjoint";
    source.rel.journal.unshift({ quand: maintenant, sens: "pris", avec: moi.nom, montant });
    v.rel.journal.unshift({ quand: maintenant, sens: "recu", avec: nomSource, montant });
    source.rel.journal.length = Math.min(source.rel.journal.length, R.JOURNAL_MAX);
    v.rel.journal.length = Math.min(v.rel.journal.length, R.JOURNAL_MAX);
    this.garderVie(moi.id); this.garderVie(c);
    this.envoyerA(c, { t: "erreur", message: `💰 ${moi.nom} a pris ${R.euros(montant)} sur votre compte (partage de l’argent).` });
    this.envoyer(ws, { t: "achat", texte: `💰 Vous avez pris ${R.euros(montant)} sur le compte de ${nomSource}.`, prix: 0 });
    rafraichir.call(this, moi.id, c);
    this.envoyerRelations(moi.id); this.envoyerRelations(c);
  };

  // les entreprises du conjoint : encaisser pour lui (l'argent va chez LUI) ou les developper (paye par SOI)
  P.relBiz = async function (ws, moi, m, maintenant = Date.now()) {
    const c = this.conjointDe(moi.id);
    if (!c || !this.partage(moi.id, c, "entreprises", maintenant)) return erreur.call(this, ws, "Le partage des entreprises n’est pas activé des deux côtés.");
    const ent = await this.chargerEntreprises();
    const b = (ent[c] || []).find((x) => x.id === m.id);
    if (!b) return;
    if (m.sub === "ameliorer") {
      if (b.niveau >= F.NIVEAU_MAX) return erreur.call(this, ws, "Cette entreprise est au niveau maximum.");
      const cout = F.coutAmelioration(b.type, b.niveau);
      this.accumuler(b, maintenant);
      if (!this.payerVille(ws, moi.id, cout, `développer ${b.nom} (au profit de votre conjoint)`)) return;
      b.niveau++;
      this.garderEntreprises();
      this.envoyer(ws, { t: "achat", texte: `📈 ${b.nom} passe niveau ${b.niveau} !`, prix: cout });
      this.envoyerVie(moi.id);
      return this.envoyerRelations(moi.id);
    }
    // encaisser : le code habituel, mais AU NOM du proprietaire (sa caisse, son argent, ses associes, son impot)
    const vc = this.vieDe(c);
    const lui = { id: c, nom: this.nomDe?.(c) || vc.nom, role: "joueur" };
    await this.actionFinance(ws, lui, { action: "biz-encaisser", id: b.id }, maintenant);
    this.envoyerRelations(moi.id);
  };

  // un taxi jusqu'a la maison du conjoint
  P.relTaxi = function (ws, moi) {
    const c = this.conjointDe(moi.id);
    if (!c || !this.partage(moi.id, c, "maisons")) return erreur.call(this, ws, "Le partage des maisons n’est pas activé des deux côtés.");
    const L = this.pv.lieuMaison({ parcelle: this.vieDe(c).parcelle }, false);
    if (!L) return erreur.call(this, ws, "Votre conjoint n’a pas encore de maison.");
    if (!V.dansZone(moi.x, moi.z)) return erreur.call(this, ws, "Le taxi ne circule qu’en ville.");
    const ici = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    if (T.surLaMer(this.pv, ici.x, ici.z)) return erreur.call(this, ws, "Pas de taxi sur la mer.");
    if (this.act?.(moi.id).recherche > 0) return erreur.call(this, ws, "🚨 Aucun taxi ne prend un recherché.");
    if (this.enPrison?.(moi.id)) return erreur.call(this, ws, "Vous êtes en prison.");
    const prix = T.prixCourse(Math.hypot(L.entree.x - ici.x, L.entree.z - ici.z));
    if (!this.payerVille(ws, moi.id, prix, "le taxi")) return;
    // (depuis la ville neuve : les maisons ne sont que dans l'ancienne ville, on le dit)
    this.envoyer(ws, { t: "taxi", lieu: L.id, x: L.entree.x + V.OX, z: L.entree.z + V.OZ, prix, ...(this.dansVilleNeuve?.(moi) ? { note: "La maison de votre conjoint est dans l’ancienne ville : le taxi traverse le pont." } : {}) });
    this.envoyerVie(moi.id);
  };

  // le classement des couples les plus fortunes (appele par ville-finance.js avec les lignes du classement)
  P.classementCouples = function (lignes) {
    const parId = new Map(lignes.map((l) => [l.id, l]));
    const vus = new Set();
    const couples = [];
    for (const l of lignes) {
      const autre = l.conjoint && parId.get(l.conjoint);
      if (!autre || autre.conjoint !== l.id || vus.has(l.id)) continue;                  // il faut que ce soit reciproque
      vus.add(l.id); vus.add(autre.id);
      // chaque bien n'appartient qu'a un des deux : la somme des deux fortunes ne compte rien deux fois
      couples.push({ ids: [l.id, autre.id], noms: [l.nom, autre.nom], fortune: l.fortune + autre.fortune });
    }
    return couples.sort((x, y) => y.fortune - x.fortune).slice(0, 20).map((c, i) => ({ rang: i + 1, ...c }));
  };

  // a l'entree : on charge la vie du conjoint (pour que les partages marchent meme s'il est parti), on envoie l'etat et les icones
  P.entreeRelations = async function (ws, moi) {
    await this.chargerConjoint(moi.id);
    this.envoyerRelations(moi.id);
    this.envoyer(ws, { t: "rel-icones", icones: this.iconesRelations() });                  // les icones de tous ceux qui sont la
    if (R.iconeDe(this.vieDe(moi.id))) this.diffuserIcones([moi.id]);                       // et la mienne, pour les autres
  };

  // ------------------------------------------------------------------ les messages
  async function actionRel(ws, moi, m, maintenant) {
    await this.chargerVie(moi.id);
    switch (m.action) {
      case "rel-etat": return this.envoyerRelations(moi.id);
      case "rel-demande": return this.relDemande(ws, moi, Number(m.a), String(m.type), maintenant);
      case "rel-reponse": return this.relReponse(ws, moi, Number(m.a), String(m.type), Boolean(m.oui), maintenant);
      case "rel-retirer": return this.relRetirer(ws, moi, Number(m.a), String(m.type), Boolean(m.confirme), maintenant);
      case "rel-partage": return this.relPartage(ws, moi, String(m.categorie), Boolean(m.oui), maintenant);
      case "rel-retrait": return this.relRetrait(ws, moi, m.montant, maintenant);
      case "rel-biz": return this.relBiz(ws, moi, m, maintenant);
      case "rel-taxi": return this.relTaxi(ws, moi);
      default:
    }
  }
}
