// Le metier ARCHITECTE (L10, voir lib/jeux/architecte.js et docs/L10_ARCHITECTE.md). Cote serveur : tout ce que le navigateur
// annonce est hostile. Rien n'est cru : ni prix, ni budget hors fourchette, ni position (validee par le plan de la ville), ni note.
// Les commandes, le sequestre, le fonds et les primes vivent dans le stockage de la salle ("architecte", atomique avec l'argent des
// joueurs) ; les OUVRAGES publics et leurs NOTES vivent dans des tables D1 propres (SCHEMA_ARCHITECTE), visibles par tous.
// Messages { t: "vie", action: "archi-..." } (prefixe « archi » de P.MODULES_VIE) ; reponses { t: "archi", type, ... }.
import * as A from "../lib/jeux/architecte.js";
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";
import { maisonPrete } from "../lib/jeux/maisons_pretes.js";

const nombre = (x) => (typeof x === "number" && Number.isFinite(x) ? x : NaN);
const francs = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
// l'interrupteur : la constante du lot ; en ESSAI LOCAL seulement (MODE_ESSAI n'existe jamais en ligne), le banc peut l'allumer
const actif = (salle) => A.ARCHITECTE_ACTIF || Boolean(salle.env?.MODE_ESSAI && salle.env?.ARCHI_ESSAI);
const idCourt = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function installerArchitecte(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), archi: actionArchi };

  // ---------------------------------------------------------------- etat de la salle
  P.chargerArchi = async function () {
    if (this.archi) return this.archi;
    const brut = (await this.ctx.storage.get("architecte")) || {};
    this.archi = { commandes: Array.isArray(brut.commandes) ? brut.commandes : [], fonds: Number(brut.fonds) || 0, primes: brut.primes && typeof brut.primes === "object" ? brut.primes : { jour: "", total: 0, par: {} } };
    return this.archi;
  };
  P.garderArchi = async function () { await this.ctx.storage.put("architecte", this.archi); };
  P.archiBD = async function () {
    if (!this.env?.DB) return null;
    if (!this.archiSchemaPret) { await this.env.DB.batch(A.SCHEMA_ARCHITECTE.map((q) => this.env.DB.prepare(q))); this.archiSchemaPret = true; }
    return this.env.DB;
  };
  // le profil d'architecte d'un joueur (v.architecte : absent = pas architecte), toujours propre
  const profil = (v) => {
    const b = v?.architecte;
    if (!b || typeof b !== "object") return null;
    const n = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
    v.architecte = { depuis: n(b.depuis), reputation: A.reputationBornee(Number.isFinite(b.reputation) ? b.reputation : A.REPUTATION_DEPART), nb: n(b.nb), somme: n(b.somme), lot: { nb: n(b.lot?.nb), somme: n(b.lot?.somme) }, jour: String(b.jour || ""), poses: n(b.poses), livres: n(b.livres) };
    return v.architecte;
  };
  P.profilArchi = function (id) { const v = this.vieDe(id); return v ? profil(v) : null; };
  const joursDe = (st, id) => { const jour = Vie.jourDe(); if (st.primes.jour !== jour) st.primes = { jour, total: 0, par: {} }; return st.primes; };

  // verser de l'argent a un joueur, en ligne ou non (jamais un montant non fini ou negatif)
  P.crediterArchi = async function (id, montant) {
    if (!Number.isFinite(montant) || montant < 0) return false;
    const v = this.vieDe(id) || await this.chargerVie(id);
    if (!v) return false;
    v.argent += Math.round(montant);
    this.garderVie(id);
    if (this.etats.has(id)) this.envoyerVie(id);
    return true;
  };
  const avertir = (salle, id, texte) => { if (salle.etats.has(id)) salle.envoyerA(id, { t: "achat", texte, prix: 0 }); else salle.courrierSimple?.(id, "🏗️ Architecte", texte); };

  // Les commandes dont le delai est passe : le client est rembourse (le sequestre revient en entier). Appele a chaque action.
  P.expirerArchi = async function (t = Date.now()) {
    const st = await this.chargerArchi();
    let change = false;
    for (const c of st.commandes) {
      if (c.statut === "en-cours" && c.echeance <= t) await rembourser(this, st, c, "delai", "Le délai de livraison est dépassé");
      else if (c.statut === "ouverte" && c.publiee + 7 * 86400_000 <= t) { c.statut = "annulee"; c.raison = "expiree"; change = true; }
    }
    // ce qui est fini depuis plus d'une semaine s'oublie (la liste ne grandit pas sans fin)
    const avant = st.commandes.length;
    st.commandes = st.commandes.filter((c) => c.statut === "ouverte" || c.statut === "en-cours" || c.statut === "livree" || (c.fin || 0) > t - 7 * 86400_000);
    if (change || st.commandes.length !== avant) await this.garderArchi();
  };
  async function rembourser(salle, st, c, raison, pourquoi) {
    const montant = c.sequestre || 0;
    c.sequestre = 0; c.statut = "remboursee"; c.raison = raison; c.fin = Date.now();
    if (montant > 0) await salle.crediterArchi(c.client, montant);
    avertir(salle, c.client, `🏗️ ${pourquoi} : ${francs(montant)} vous sont rendus.`);
    if (c.architecte) avertir(salle, c.architecte, `🏗️ La commande « ${c.nom} » est fermée (${pourquoi.toLowerCase()}).`);
    await salle.garderArchi();
  }

  // ---------------------------------------------------------------- les ouvrages publics
  P.ouvragesArchi = async function (force = false) {
    const bd = await this.archiBD();
    if (!bd) return [];
    if (!force && this.archiOuvrages && Date.now() - this.archiOuvragesT < 5000) return this.archiOuvrages;
    const r = await bd.prepare("SELECT id, architecte, nom, modele, x, z, rot, cree_le, notes, somme FROM villa_architecte_ouvrages WHERE ville = ? AND retire = 0 ORDER BY cree_le").bind(this.villeId()).all();
    this.archiOuvrages = (r.results || []).map((o) => ({ ...o, moyenne: A.moyenne(o.somme, o.notes) }));
    this.archiOuvragesT = Date.now();
    return this.archiOuvrages;
  };
  P.envoyerOuvragesArchi = async function (id) {
    const liste = await this.ouvragesArchi();
    this.envoyerA(id, { t: "archi", type: "ouvrages", ouvrages: liste.map((o) => ({ id: o.id, par: o.nom, modele: o.modele, x: o.x, z: o.z, rot: o.rot, notes: o.notes, moyenne: o.moyenne })) });
  };
  // les ouvrages arrivent au joueur avec ses metiers (une fois par connexion), sans rien demander au client
  const envoyerMetiers0 = P.envoyerMetiers;
  if (typeof envoyerMetiers0 === "function") {
    P.envoyerMetiers = async function (id) {
      await envoyerMetiers0.call(this, id);
      if (!actif(this) || !this.etats.has(id)) return;
      this.archiVus = this.archiVus || new Set();
      if (this.archiVus.has(id)) return;
      this.archiVus.add(id);
      this.envoyerOuvragesArchi(id).catch(() => {});
    };
  }

  // ---------------------------------------------------------------- la vue du joueur
  P.vueArchi = async function (id) {
    const st = await this.chargerArchi();
    const v = this.vieDe(id);
    if (!v) return null;
    const p = profil(v);
    const moi = (c) => c.client === id || c.architecte === id;
    const joli = (c) => ({ id: c.id, type: c.type, modele: c.modele, nom: c.nom, emoji: c.emoji, client: c.nomClient, architecte: c.nomArchitecte || "", budget: c.budget, honoraires: c.honoraires, statut: c.statut, echeance: c.echeance || 0, note: c.note || 0, raison: c.raison || "", mien: c.client === id, moi: c.architecte === id });
    const jour = Vie.jourDe();
    return {
      t: "archi", type: "etat", actif: actif(this),
      architecte: p ? { reputation: p.reputation, notes: p.nb, moyenne: A.moyenne(p.somme, p.nb), lot: p.lot.nb, seuil: A.SEUIL_NOTES, posesAujourdhui: p.jour === jour ? p.poses : 0, posesMax: A.OUVRAGES_JOUR_MAX, livres: p.livres } : null,
      niveauRequis: A.NIVEAU_ARCHITECTE, niveau: Vie.niveauDe(v.xp),
      ouvertes: st.commandes.filter((c) => c.statut === "ouverte" && c.client !== id).map(joli),
      mesCommandes: st.commandes.filter((c) => moi(c) && c.statut !== "remboursee" && c.statut !== "annulee" && c.statut !== "payee").map(joli),
      terminees: st.commandes.filter((c) => moi(c) && ["remboursee", "annulee", "payee"].includes(c.statut)).slice(-5).map(joli),
      catalogue: Object.fromEntries(Object.keys(A.TYPES).map((k) => [k, { nom: A.TYPES[k], modeles: A.catalogueDe(k) }])),
      infrastructures: A.INFRASTRUCTURES,
      limites: { delaiH: A.DELAI_LIVRAISON_MS / 3600_000, honorairesMin: A.HONORAIRES_MIN, seuil: A.SEUIL_NOTES },
    };
  };
  P.envoyerArchi = async function (id) { const m = await this.vueArchi(id); if (m) this.envoyerA(id, m); };

  // ---------------------------------------------------------------- notes et primes
  // une note de plus pour cet architecte : le total, et (commande privee) le lot de 100 qui declenche la prime de reputation
  async function compterNote(salle, archId, note, lot) {
    const v = salle.vieDe(archId) || await salle.chargerVie(archId);
    const p = profil(v);
    if (!p) return;
    p.nb++; p.somme += note;
    if (lot) {
      p.lot.nb++; p.lot.somme += note;
      if (p.lot.nb >= A.SEUIL_NOTES) { const moy = A.moyenne(p.lot.somme, p.lot.nb); p.lot = { nb: 0, somme: 0 }; await verserPrime(salle, archId, moy, `${A.SEUIL_NOTES} notes de vos clients`); }
    }
    salle.garderVie(archId);
  }
  // la prime : selon la moyenne, plafonnee par le FONDS (les materiaux paies par les architectes) et par jour ; sinon rien, jamais d'argent cree
  async function verserPrime(salle, archId, moy, quoi) {
    const st = await salle.chargerArchi();
    const v = salle.vieDe(archId) || await salle.chargerVie(archId);
    const p = profil(v);
    if (!p) return 0;
    const r = A.primeSelonMoyenne(moy);
    p.reputation = A.reputationBornee(p.reputation + r.reputation);
    const j = joursDe(st, archId);
    const deja = j.par[archId] || 0;
    const montant = Math.max(0, Math.min(r.prime, st.fonds, A.PRIME_JOUR_MAX - j.total, A.PRIME_ARCHITECTE_JOUR_MAX - deja));
    if (montant > 0) { st.fonds -= montant; j.total += montant; j.par[archId] = deja + montant; await salle.crediterArchi(archId, montant); }
    await salle.garderArchi();
    salle.garderVie(archId);
    avertir(salle, archId, r.niveau === "mauvais" ? `🏗️ ${quoi} : moyenne ${moy} / 5. Pas de prime, et votre réputation baisse (${p.reputation}).`
      : `🏗️ ${quoi} : moyenne ${moy} / 5. ${montant > 0 ? `Prime de ${francs(montant)}` : "Prime due mais la caisse d’architecture est vide aujourd’hui"} · réputation ${p.reputation}.`);
    return montant;
  }

  // ---------------------------------------------------------------- les actions
  async function actionArchi(ws, moi, m, maintenant) {
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    if (!v) return;
    if (m.action === "archi-etat") { await this.expirerArchi(maintenant); if (actif(this)) this.envoyerOuvragesArchi(moi.id).catch(() => {}); return this.envoyerArchi(moi.id); }
    if (!actif(this)) return refus("Le métier d’architecte n’est pas encore ouvert.");
    if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
    await this.expirerArchi(maintenant);
    const st = await this.chargerArchi();
    const admin = moi.role === "admin";
    const p = profil(v);
    const fini = async () => { this.garderVie(moi.id); await this.garderArchi(); await this.envoyerArchi(moi.id); };
    const trouver = (id, test) => st.commandes.find((c) => c.id === String(id) && test(c));
    const nomMoi = String(moi.nom || "Joueur").replace(/[\u0000-\u001f\u007f<>]/g, " ").slice(0, 30);

    switch (m.action) {
      // ---- devenir architecte : comme les autres metiers (un niveau de joueur, aucun achat)
      case "archi-devenir": {
        if (p) return refus("Vous êtes déjà architecte.");
        if (Vie.niveauDe(v.xp) < A.NIVEAU_ARCHITECTE && !admin) return refus(`Il faut être niveau ${A.NIVEAU_ARCHITECTE} pour devenir architecte.`);
        if (v.metier === "police") return refus("Vous êtes policier : démissionnez d’abord.");
        v.architecte = { depuis: maintenant, reputation: A.REPUTATION_DEPART, nb: 0, somme: 0, lot: { nb: 0, somme: 0 }, jour: "", poses: 0, livres: 0 };
        this.envoyer(ws, { t: "achat", texte: "🏗️ Vous êtes architecte : acceptez des commandes, posez des aménagements dans la ville.", prix: 0 });
        return fini();
      }
      // ---- le client publie une commande (le budget n'est PAS encore debite : il l'est a l'acceptation)
      case "archi-publier": {
        const type = String(m.type);
        const cat = entree(A.TYPES, type) ? A.catalogueDe(type) : null;
        const modele = cat ? entree(cat, String(m.modele)) : null;
        if (!modele) return refus("Prestation inconnue.");
        const budget = nombre(m.budget);
        const d = A.decouperBudget(modele.prix, budget);
        if (!d) return refus(`Budget refusé : le prix de « ${modele.nom} » (${francs(modele.prix)}) plus des honoraires de ${francs(A.HONORAIRES_MIN)} à ${francs(Math.round(modele.prix * A.HONORAIRES_MAX_PART))}.`);
        if (maintenant - (v.archiPublie || 0) < A.DELAI_PUBLICATION_MS) return refus("Patientez quelques secondes avant une nouvelle commande.");
        if (st.commandes.filter((c) => c.client === moi.id && (c.statut === "ouverte" || c.statut === "en-cours" || c.statut === "livree")).length >= A.COMMANDES_OUVERTES_MAX) return refus(`Vous avez déjà ${A.COMMANDES_OUVERTES_MAX} commandes en cours.`);
        let pid = "";
        if (type === "maison") {
          pid = String(m.pid || "");
          if (!this.pv.parcelle(pid) || !this.possede?.(moi.id, pid) || (await this.blocsDe(pid)).size) return refus("Choisissez votre parcelle encore vide : l’architecte y construira la maison.");
          if (st.commandes.some((c) => c.pid === pid && ["ouverte", "en-cours", "livree"].includes(c.statut))) return refus("Cette parcelle a déjà une commande.");
        }
        if (v.argent < budget) return refus(`Il vous faut ${francs(budget)} pour cette commande.`);
        v.archiPublie = maintenant;
        st.commandes.push({ id: idCourt(), type, modele: String(m.modele), nom: modele.nom, emoji: modele.emoji, client: moi.id, nomClient: nomMoi, architecte: 0, nomArchitecte: "", budget, prix: d.prix, honoraires: d.honoraires, sequestre: 0, pid, statut: "ouverte", publiee: maintenant, echeance: 0, note: 0 });
        this.envoyer(ws, { t: "achat", texte: `📐 Commande publiée : ${modele.nom} (budget ${francs(budget)}, bloqué quand un architecte l’accepte).`, prix: 0 });
        return fini();
      }
      case "archi-annuler": {
        const c = trouver(m.id, (x) => x.client === moi.id && (x.statut === "ouverte" || x.statut === "en-cours"));
        if (!c) return refus("Commande introuvable ou déjà livrée.");
        if (c.statut === "ouverte") { c.statut = "annulee"; c.raison = "client"; c.fin = maintenant; } else await rembourser(this, st, c, "client", "Commande annulée");
        return fini();
      }
      // ---- l'architecte accepte : le budget est BLOQUE (sequestre) chez le client, d'un seul coup (jamais deux fois)
      case "archi-accepter": {
        if (!p) return refus("Devenez architecte d’abord.");
        const c = trouver(m.id, (x) => x.statut === "ouverte");
        if (!c) return refus("Cette commande n’est plus disponible.");
        if (c.client === moi.id) return refus("Vous ne pouvez pas accepter votre propre commande.");
        if (st.commandes.filter((x) => x.architecte === moi.id && (x.statut === "en-cours" || x.statut === "livree")).length >= A.CHANTIERS_MAX) return refus(`Déjà ${A.CHANTIERS_MAX} chantiers en cours : livrez-en un d’abord.`);
        const vc = this.vieDe(c.client) || await this.chargerVie(c.client);
        // (tout ce qui suit est APRES le dernier await : deux acceptations en meme temps ne bloquent qu'une fois)
        if (c.statut !== "ouverte") return refus("Cette commande n’est plus disponible.");
        if (!vc || !(vc.argent >= c.budget) || !Number.isFinite(c.budget) || c.budget < 0) { c.statut = "annulee"; c.raison = "fonds"; c.fin = maintenant; await this.garderArchi(); avertir(this, c.client, `🏗️ Commande « ${c.nom} » annulée : vous n’aviez pas ${francs(c.budget)}.`); return refus("Le client n’a plus les fonds : commande annulée."); }
        vc.argent -= c.budget;
        c.sequestre = c.budget;
        Object.assign(c, { statut: "en-cours", architecte: moi.id, nomArchitecte: nomMoi, echeance: maintenant + A.DELAI_LIVRAISON_MS * this.echelle(), accepteeLe: maintenant });
        this.garderVie(c.client);
        if (this.etats.has(c.client)) this.envoyerVie(c.client);
        avertir(this, c.client, `🏗️ ${nomMoi} a accepté « ${c.nom} » : ${francs(c.budget)} sont bloqués (rendus si la commande n’est pas livrée à temps).`);
        return fini();
      }
      case "archi-refuser": {            // l'architecte abandonne : le client est rembourse
        const c = trouver(m.id, (x) => x.architecte === moi.id && x.statut === "en-cours");
        if (!c) return refus("Chantier introuvable.");
        await rembourser(this, st, c, "architecte", `${nomMoi} abandonne la commande « ${c.nom} »`);
        return fini();
      }
      case "archi-livrer": {
        const c = trouver(m.id, (x) => x.architecte === moi.id && x.statut === "en-cours");
        if (!c) return refus("Chantier introuvable.");
        if (c.echeance <= maintenant) return refus("Le délai est dépassé : le client est remboursé.");
        c.statut = "livree"; c.livreeLe = maintenant;
        avertir(this, c.client, `🏗️ ${c.nomArchitecte} a livré « ${c.nom} » : validez et notez le travail (téléphone, appli Architecte).`);
        return fini();
      }
      // ---- le client valide et note : paiement (prix a la ville, honoraires - taxe a l'architecte)
      case "archi-valider": {
        const c = trouver(m.id, (x) => x.client === moi.id && x.statut === "livree");
        if (!c) return refus("Aucune livraison à valider.");
        const note = nombre(m.note);
        if (!A.noteValide(note)) return refus("Notez le travail de 1 à 5.");
        if (c.type === "maison") {
          const modele = maisonPrete(c.modele);
          if (!modele || !this.possede?.(c.client, c.pid) || (await this.blocsDe(c.pid)).size) return refus("Votre parcelle n’est plus libre : impossible de construire.");
          if (c.statut !== "livree") return refus("Livraison déjà traitée.");
          const blocs = await this.blocsDe(c.pid);
          blocs.clear();
          for (const [x, y, z, t] of modele.blocs()) blocs.set(`${x},${y},${z}`, t);
          if (this.parcelles?.[c.pid]) Object.assign(this.parcelles[c.pid], { fini: true, achetee: modele.id });
          this.garderMaison?.(c.pid);
          await this.ctx.storage.put("parcelles", this.parcelles);
        }
        const argent = c.sequestre;
        c.sequestre = 0; c.statut = "payee"; c.note = note; c.fin = maintenant;
        const pay = A.paiementArchitecte(c.honoraires);
        this.recetteVille?.(c.prix + pay.taxe);
        await this.crediterArchi(c.architecte, pay.net);
        const va = this.vieDe(c.architecte); if (va && profil(va)) profil(va).livres++;
        avertir(this, c.architecte, `🏗️ « ${c.nom} » validé (${note} / 5) : +${francs(pay.net)} (taxe d’activité ${francs(pay.taxe)}).`);
        this.envoyer(ws, { t: "achat", texte: `${c.emoji} ${c.nom} : travail validé.`, prix: argent });
        await compterNote(this, c.architecte, note, true);
        return fini();
      }
      case "archi-reclamer": {           // le client ne repond pas : apres 72 h l'architecte reclame ; si la maison ne peut pas etre posee, le client est rembourse
        const c = trouver(m.id, (x) => x.architecte === moi.id && x.statut === "livree");
        if (!c) return refus("Chantier introuvable.");
        if (maintenant - c.livreeLe < 72 * 3600_000 * this.echelle()) return refus("Laissez 72 h au client pour valider.");
        await rembourser(this, st, c, "litige", "Livraison non validée");
        return fini();
      }
      // ---- les infrastructures
      case "archi-tester": {
        const r = this.validerEmplacementArchi(moi, nombre(m.x), nombre(m.z), String(m.modele));
        return this.envoyer(ws, { t: "archi", type: "test", ok: r.ok, raison: r.raison || "", x: nombre(m.x), z: nombre(m.z) });
      }
      case "archi-poser": {
        if (!p) return refus("Devenez architecte d’abord.");
        const modele = entree(A.INFRASTRUCTURES, String(m.modele));
        if (!modele) return refus("Aménagement inconnu.");
        const x = nombre(m.x), z = nombre(m.z);
        const jour = Vie.jourDe(maintenant);
        if (p.jour !== jour) { p.jour = jour; p.poses = 0; }
        if (p.poses >= A.OUVRAGES_JOUR_MAX) return refus(`Au plus ${A.OUVRAGES_JOUR_MAX} aménagements par jour.`);
        const bd = await this.archiBD();
        if (!bd) return refus("Base indisponible.");
        const liste = await this.ouvragesArchi(true);
        const r = this.validerEmplacementArchi(moi, x, z, String(m.modele), liste);
        if (!r.ok) return refus(r.raison);
        if (liste.length >= A.OUVRAGES_VILLE_MAX) return refus("La ville est pleine d’aménagements : attendez qu’on en retire.");
        // (apres le dernier await de lecture : on bloque le jour AVANT de payer, deux clics ne posent qu'une fois)
        if (p.poses >= A.OUVRAGES_JOUR_MAX) return refus("Plafond du jour atteint.");
        p.poses++;
        if (!this.payer(ws, moi.id, modele.cout, `poser : ${modele.nom}`)) { p.poses--; return; }
        const id = `o${idCourt()}`;
        const rot = Number.isInteger(m.rot) ? ((m.rot % 4) + 4) % 4 : 0;
        try {
          await bd.prepare("INSERT INTO villa_architecte_ouvrages (id, ville, architecte, nom, modele, x, z, rot, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, this.villeId(), moi.id, nomMoi, String(m.modele), Math.round(x * 2) / 2, Math.round(z * 2) / 2, rot, maintenant).run();
        } catch (e) { v.argent += modele.cout; p.poses--; console.warn("archi pose", e?.message); return refus("Pose impossible, vous êtes remboursé."); }
        st.fonds += modele.cout;            // les materiaux alimentent le fonds qui paie les primes (rien ne se perd, rien ne se cree)
        await this.ouvragesArchi(true);
        for (const e of this.etats.values()) this.envoyerA(e.id, { t: "archi", type: "pose", ouvrage: { id, par: nomMoi, modele: String(m.modele), x: Math.round(x * 2) / 2, z: Math.round(z * 2) / 2, rot, notes: 0, moyenne: 0 } });
        this.envoyer(ws, { t: "achat", texte: `${modele.emoji} ${modele.nom} posé(e) : merci pour la ville ! (matériaux ${francs(modele.cout)})`, prix: modele.cout });
        return fini();
      }
      case "archi-noter": {
        const bd = await this.archiBD();
        if (!bd) return;
        const note = nombre(m.note);
        if (!A.noteValide(note)) return refus("Notez de 1 à 5.");
        if (Vie.niveauDe(v.xp) < A.NIVEAU_NOTEUR && !admin) return refus(`Il faut être niveau ${A.NIVEAU_NOTEUR} pour noter.`);
        this.archiVotes = this.archiVotes || new Map();
        const vote = this.archiVotes.get(moi.id) || { t: 0, jour: "", n: 0 };
        const jour = Vie.jourDe(maintenant);
        if (vote.jour !== jour) { vote.jour = jour; vote.n = 0; }
        if (maintenant - vote.t < A.NOTES_PAUSE_MS * this.echelle()) return refus("Un instant avant la prochaine note.");
        if (vote.n >= A.NOTES_JOUR_MAX) return refus("Trop de notes aujourd’hui : revenez demain.");
        const o = (await this.ouvragesArchi()).find((x) => x.id === String(m.ouvrage));
        if (!o) return refus("Ouvrage introuvable.");
        if (o.architecte === moi.id) return refus("Vous ne pouvez pas noter votre propre ouvrage.");
        const l = this.posLocale(moi);
        if (!l || Math.hypot(l.x - o.x, l.z - o.z) > A.PORTEE_VUE) return refus("Approchez-vous de l’ouvrage pour le noter (vous devez l’avoir vu).");
        vote.t = maintenant; vote.n++; this.archiVotes.set(moi.id, vote);
        const r = await bd.prepare("INSERT OR IGNORE INTO villa_architecte_notes (ouvrage, votant, note, le) VALUES (?, ?, ?, ?)").bind(o.id, moi.id, note, maintenant).run();
        if (!r.meta?.changes) return refus("Vous avez déjà noté cet ouvrage.");
        await bd.prepare("UPDATE villa_architecte_ouvrages SET notes = notes + 1, somme = somme + ? WHERE id = ?").bind(note, o.id).run();
        const apres = await bd.prepare("SELECT notes, somme FROM villa_architecte_ouvrages WHERE id = ?").bind(o.id).first();
        await compterNote(this, o.architecte, note, false);
        if (apres && apres.notes >= A.SEUIL_NOTES) {
          // la prime de l'ouvrage : une seule fois (le « WHERE prime = 0 » decide, meme avec deux notes simultanees)
          const g = await bd.prepare("UPDATE villa_architecte_ouvrages SET prime = 1 WHERE id = ? AND prime = 0").bind(o.id).run();
          if (g.meta?.changes) await verserPrime(this, o.architecte, A.moyenne(apres.somme, apres.notes), `Votre ouvrage « ${entree(A.INFRASTRUCTURES, o.modele)?.nom || o.modele} » a ${apres.notes} notes`);
        }
        await this.ouvragesArchi(true);
        this.envoyer(ws, { t: "achat", texte: "⭐ Merci pour votre note.", prix: 0 });
        return this.garderArchi();
      }
      case "archi-signaler": {
        const bd = await this.archiBD();
        if (!bd) return;
        const o = (await this.ouvragesArchi()).find((x) => x.id === String(m.ouvrage));
        if (!o) return refus("Ouvrage introuvable.");
        const r = await bd.prepare("INSERT OR IGNORE INTO villa_architecte_signalements (ouvrage, votant, le) VALUES (?, ?, ?)").bind(o.id, moi.id, maintenant).run();
        if (!r.meta?.changes) return refus("Vous l’avez déjà signalé.");
        await bd.prepare("UPDATE villa_architecte_ouvrages SET signalements = signalements + 1 WHERE id = ?").bind(o.id).run();
        await bd.prepare("UPDATE villa_architecte_ouvrages SET retire = 1 WHERE id = ? AND signalements >= ?").bind(o.id, A.SIGNALEMENTS_MASQUE).run();
        await this.ouvragesArchi(true);
        this.envoyer(ws, { t: "achat", texte: "🚩 Signalement envoyé aux administrateurs.", prix: 0 });
        return;
      }
      case "archi-retirer": {            // administrateur seulement : l'ouvrage disparait pour tous (les notes restent, la prime deja versee aussi)
        if (!admin) return refus("Réservé aux administrateurs.");
        const bd = await this.archiBD();
        if (!bd) return;
        await bd.prepare("UPDATE villa_architecte_ouvrages SET retire = 1 WHERE id = ?").bind(String(m.ouvrage)).run();
        await this.ouvragesArchi(true);
        for (const e of this.etats.values()) this.envoyerA(e.id, { t: "archi", type: "retrait", id: String(m.ouvrage) });
        return;
      }
      default:
    }
  }

  // La validation complete d'un emplacement : modele du catalogue, joueur a portee, plan de la ville, espacement. Rend { ok } ou { ok:false, raison }.
  P.validerEmplacementArchi = function (moi, x, z, modele, liste = this.archiOuvrages || []) {
    if (!entree(A.INFRASTRUCTURES, modele)) return { ok: false, raison: "Aménagement inconnu." };
    const l = this.posLocale(moi);
    if (!l || !Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(l.x - x, l.z - z) > A.PORTEE_POSE) return { ok: false, raison: "Placez-vous à moins de 30 m de l’emplacement." };
    const r = A.emplacementValide(this.pv, x, z);
    if (!r.ok) return r;
    if (liste.some((o) => Math.hypot(o.x - x, o.z - z) < A.ESPACE_OUVRAGES)) return { ok: false, raison: "Il y a déjà un aménagement ici." };
    return { ok: true };
  };
}
