// L'immobilier (acheter, revendre, vendre a un joueur, louer sa parcelle), les hotels de PYO et les entrepreneurs
// (types, rachat d'entreprises, investir chez un autre). Le serveur verifie et tient les comptes ; l'appli
// « 🏘️ Immobilier » du telephone ne fait qu'afficher (villa-client/immobilier.js).
// Messages { t: "vie", action: "immo-..." | "hotel-..." | "entr-..." } ; reponse { t: "immo", ... }.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as I from "../lib/jeux/immobilier.js";
import { entree } from "../lib/jeux/surs.js";
import * as F from "../lib/jeux/finance.js";
import * as Eco from "../lib/jeux/economie.js";
import * as EL from "../lib/jeux/economie-libre.js";

const entier = (x) => Math.floor(Number(x) || 0);

export function installerImmobilier(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), immo: actionImmo, hotel: actionImmo, entr: actionImmo };

  // qui habite une parcelle (proprietaire ou locataire) : il y dort, s'y lave, cuisine, la ferme a cle
  P.habite = function (pid, id) {
    const p = this.parcelles?.[pid];
    return Boolean(p && (p.id === id || p.locataire?.id === id));
  };

  // ses maisons (3 au plus) : `v.parcelles` ; `v.parcelle` reste la maison principale (frigo, lit, livraisons, telephone)
  P.possede = function (id, pid) { return Boolean(pid && this.vieDe(id)?.parcelles?.includes(pid) && this.parcelles?.[pid]?.id === id); };
  P.ajouterBien = function (v, pid) {
    v.parcelles = Array.isArray(v.parcelles) ? v.parcelles : [];
    if (!v.parcelles.includes(pid)) v.parcelles.push(pid);
    if (!v.parcelle || !v.parcelles.includes(v.parcelle)) v.parcelle = pid;
  };
  P.retirerBien = function (v, pid) {
    v.parcelles = (v.parcelles || []).filter((k) => k !== pid);
    if (v.parcelle === pid) v.parcelle = v.parcelles[0] || null;
  };
  // la valeur de revente d'un bien a la ville : 60 % de (parcelle + maison toute prete)
  P.prixRevente = function (pid) {
    return Math.round(I.valeurBien(this.pv.parcelle(pid), this.parcelles?.[pid]?.achetee) * I.REVENTE_VILLE);
  };
  // la maison visee par une action : `pid` si c'est une des siennes, sinon la principale
  P.pidDe = function (v, m) { return m?.pid && v.parcelles?.includes(String(m.pid)) ? String(m.pid) : v.parcelle; };
  P.maisonsDe = function (id) {
    const v = this.vieDe(id);
    return (v?.parcelles || []).filter((pid) => this.parcelles?.[pid]?.id === id).map((pid) => {
      const p = this.parcelles[pid];
      const d = this.pv.parcelle(pid);
      return { pid, ...p, quartier: this.pv.QUARTIERS.find((x) => x.id === d?.quartier)?.nom || d?.quartier || "", principale: v.parcelle === pid, valeur: I.valeurBien(d, p.achetee), prixVille: this.prixRevente(pid), modele: p.achetee || null };
    });
  };

  P.typeEntrepreneur = function (id) { return this.vieDe(id)?.profil?.entrepreneur || null; };

  P.vueImmo = function (id) {
    const v = this.vieDe(id);
    const parcelles = this.parcelles || {};
    const annonces = [];
    const locations = [];
    for (const [pid, p] of Object.entries(parcelles)) {
      const d = this.pv.parcelle(pid);
      if (!d || d.speciale) continue;
      const q = this.pv.QUARTIERS.find((x) => x.id === d.quartier);
      if (p.vente) annonces.push({ pid, quartier: q?.nom || d.quartier, prix: p.vente.prix, vendeur: p.nom, fini: Boolean(p.fini), moi: p.id === id });
      if (p.location && !p.locataire) locations.push({ pid, quartier: q?.nom || d.quartier, loyer: p.location.loyer, bailleur: p.nom, fini: Boolean(p.fini), moi: p.id === id });
    }
    const libres = this.pv.PARCELLES.filter((d) => !d.speciale && !parcelles[d.id]).length;
    const maisons = this.maisonsDe(id);
    const mienne = maisons.find((x) => x.principale) || maisons[0] || null;
    const location = v?.location && parcelles[v.location]?.locataire?.id === id ? { pid: v.location, loyer: parcelles[v.location].locataire.loyer, bailleur: parcelles[v.location].nom, payeJusqu: parcelles[v.location].locataire.payeJusqu } : null;
    const hotel = v?.hotel && v.hotel.jusqu > Date.now() ? { ...v.hotel, ...I.HOTELS[v.hotel.id] } : null;
    return { t: "immo", annonces, locations, libres, mienne, maisons, max: I.MAX_MAISONS, valeurTotale: maisons.reduce((a, x) => a + x.valeur, 0), location, hotel, entrepreneur: v?.profil?.entrepreneur || null, prixQuartiers: I.PRIX_QUARTIER, maintenant: Date.now() };
  };

  // les loyers : a chaque entree (et a chaque passage dans l'appli), le locataire paie les jours echus ; s'il ne peut pas, le bail s'arrete
  P.payerLoyers = async function (id) {
    const v = this.vieDe(id);
    const p = v?.location ? this.parcelles?.[v.location] : null;
    if (!p?.locataire || p.locataire.id !== id) { if (v?.location) { v.location = null; this.garderVie(id); } return; }
    const t = Date.now();
    let change = false;
    while (p.locataire && p.locataire.payeJusqu <= t) {
      const loyer = p.locataire.loyer;
      if (v.argent < loyer) {
        this.courrierSimple?.(id, "🏘️ Fin de location", `Vous n’aviez plus de quoi payer le loyer (${Vie.francs(loyer)}) : la location chez ${p.nom} s’arrête.`);
        delete p.locataire; delete p.invites;
        v.location = null;
        change = true;
        break;
      }
      v.argent -= loyer;
      p.locataire.payeJusqu += I.JOUR_MS;
      await this.verserLoyer(p.id, loyer);
      change = true;
    }
    if (change) { this.garderVie(id); await this.ctx.storage.put("parcelles", this.parcelles); }
  };

  P.verserLoyer = async function (bailleur, loyer) {
    const enLigne = this.etats.has(bailleur);
    const vb = this.vieDe(bailleur) || await this.chargerVie(bailleur);
    // le bonus du bailleur est offert par la ville, dans la limite du jour (anti-allers-retours entre comptes amis)
    const bonusVille = this.typeEntrepreneur(bailleur) === "bailleur" ? this.bonusVille(bailleur, Math.round(loyer * I.AVANTAGE)) : 0;
    const recu = loyer + bonusVille;
    vb.argent += recu;
    vb.loyers = Math.round((vb.loyers || 0) + recu);
    this.garderVie(bailleur);
    if (enLigne) { this.envoyerA(bailleur, { t: "gain", argent: recu, xp: 0, quoi: "🏘️ Loyer reçu" }); this.envoyerVie(bailleur); }
    else { await this.viderVies(); if (!this.etats.has(bailleur)) this.vies?.delete(bailleur); }
  };

  // le joueur quitte sa parcelle (vente, revente) : les blocs sont rendus (revente) ou restent avec la maison (vente)
  P.libererParcelle = async function (pid, { rendreBlocs = false } = {}) {
    const p = this.parcelles?.[pid];
    if (!p) return;
    if (p.locataire) {
      const vl = this.vieDe(p.locataire.id) || await this.chargerVie(p.locataire.id);
      vl.location = null;
      this.garderVie(p.locataire.id);
      this.courrierSimple?.(p.locataire.id, "🏘️ Fin de location", `La maison de ${p.nom} a changé de propriétaire : votre location s’arrête.`);
    }
    if (rendreBlocs) {
      const blocs = await this.blocsDe(pid);
      const v = this.vieDe(p.id) || await this.chargerVie(p.id);
      for (const t of blocs.values()) { const c = Vie.baseDe(t) || t; v.stock[c] = Math.min(Vie.STOCK_MAX, (v.stock[c] || 0) + 1); }
      blocs.clear();
      this.garderMaison(pid);
    }
    const proprio = this.vieDe(p.id);
    if (proprio) this.retirerBien(proprio, pid);
    delete this.parcelles[pid];
  };
}

async function actionImmo(ws, moi, m, maintenant) {
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  this.parcelles = this.parcelles || (await this.ctx.storage.get("parcelles")) || {};
  const fini = async (texte, prix = 0) => {
    await this.ctx.storage.put("parcelles", this.parcelles);
    this.garderVie(moi.id);
    if (texte) this.envoyer(ws, { t: "achat", texte, prix });
    this.envoyerVie(moi.id);
    this.envoyer(ws, this.vueImmo(moi.id));
    this.diffuser({ t: "parcelles", parcelles: this.parcelles });
  };
  const remise = (type) => (this.typeEntrepreneur(moi.id) === type ? 1 - I.AVANTAGE : 1);
  switch (m.action) {
    case "immo-liste":
      await this.payerLoyers(moi.id);
      return this.envoyer(ws, this.vueImmo(moi.id));

    // -------- vendre sa parcelle (avec sa maison) a un autre joueur, ou retirer l'annonce
    case "immo-vendre": {
      const vpid = this.pidDe(v, m);
      const p = vpid && this.parcelles[vpid];
      if (!p || p.id !== moi.id || p.president) return refus("Vous n’avez pas de maison à vendre.");
      if (m.retirer) { delete p.vente; return fini("🏘️ Annonce retirée"); }
      const base = I.valeurBien(this.pv.parcelle(vpid), p.achetee);
      const prix = entier(m.prix);
      if (prix < base * I.VENTE_MIN || prix > base * I.VENTE_MAX) return refus(`Prix : de ${Vie.francs(base * I.VENTE_MIN)} à ${Vie.francs(base * I.VENTE_MAX)}.`);
      p.vente = { prix, depuis: maintenant };
      return fini(`🏘️ Votre maison est en vente à ${Vie.francs(prix)}`);
    }
    case "immo-acheter": {
      const pid = String(m.pid || "");
      const p = this.parcelles[pid];
      if (!p?.vente) return refus("Cette maison n’est plus en vente.");
      if (p.id === moi.id) return refus("C’est déjà la vôtre.");
      if ((v.parcelles || []).length >= I.MAX_MAISONS) return refus(`Vous avez déjà ${I.MAX_MAISONS} maisons : le maximum. Revendez-en une d’abord.`);
      // la vie du vendeur est chargee AVANT de payer (injoignable : personne n'est debite, la maison reste en vente)
      let vv;
      try { vv = this.vieDe(p.id) || await this.chargerVie(p.id); } catch (e) { console.error("immo : vie du vendeur", e?.message); return refus("Le vendeur est injoignable pour l’instant : rien n’a été débité, réessayez dans un instant."); }
      if (this.parcelles[pid] !== p || !p.vente) return refus("Cette maison n’est plus en vente.");
      const prixAffiche = p.vente.prix;
      // la remise du repreneur : plafonnee par jour, et pas sur un bien achete il y a moins de 3 jours
      const remiseVoulue = remise("repreneur") < 1 && maintenant - (p.acquis || 0) >= Eco.ANTI_REVENTE_MS ? prixAffiche - Math.round(prixAffiche * remise("repreneur")) : 0;
      const remiseOk = this.bonusVille(moi.id, remiseVoulue);
      const prix = prixAffiche - remiseOk;
      if (!this.payer(ws, moi.id, prix, "cette maison")) { if (remiseOk) this.ecoDe(moi.id).bonus -= remiseOk; return; }
      delete p.vente;                                  // vendue : un second acheteur au meme instant est refuse (pas de double paiement du vendeur)
      const vendeur = p.id;
      const nomVendeur = p.nom;
      const enLigne = this.etats.has(vendeur);
      vv.argent += prixAffiche;                        // le vendeur touche son prix (la remise du repreneur est offerte par la ville)
      if (prix < prixAffiche) this.recetteVille?.(prix - prixAffiche);
      this.garderVie(vendeur);
      await this.libererParcelle(pid);                 // retire aussi la maison de la liste du vendeur
      this.parcelles[pid] = { id: moi.id, nom: moi.nom, fermee: false, fini: Boolean(p.fini), achetee: p.achetee || null, acquis: maintenant };
      this.ajouterBien(v, pid);
      if (enLigne) { this.envoyerA(vendeur, { t: "achat", texte: `🏘️ ${moi.nom} a acheté votre maison : +${Vie.francs(prixAffiche)}`, prix: 0 }); this.envoyerVie(vendeur); }
      else { this.courrierSimple?.(vendeur, "🏘️ Maison vendue", `${moi.nom} a acheté votre maison pour ${Vie.francs(prixAffiche)}.`); await this.viderVies(); this.vies?.delete(vendeur); }
      this.objectif(moi.id, "parcelle");
      return fini(`🏘️ Les clés sont à vous ! (achetée à ${nomVendeur})`, prix);
    }
    // -------- revendre une maison a la ville (60 % de la valeur ; les blocs reviennent au stock) : pour changer de parcelle
    case "immo-revendre": {
      const pid = this.pidDe(v, m);
      const p = pid && this.parcelles[pid];
      if (!p || p.id !== moi.id || p.president) return refus("Vous n’avez pas de maison à revendre.");
      const montant = this.prixRevente(pid);
      await this.libererParcelle(pid, { rendreBlocs: true });
      v.argent += montant;
      this.recetteVille?.(-montant);
      return fini(`🏘️ Maison revendue à la ville (60 %) : +${Vie.francs(montant)} (vos blocs sont dans votre stock)`);
    }
    // -------- choisir sa maison principale (frigo, lit, livraisons, telephone)
    case "immo-principale": {
      const pid = String(m.pid || "");
      if (!this.possede(moi.id, pid)) return refus("Ce n’est pas votre maison.");
      v.parcelle = pid;
      return fini("🏠 Maison principale changée");
    }
    // -------- louer sa maison (offre) ; prendre une location ; la quitter ; y mettre fin
    case "immo-louer": {
      const lpid = this.pidDe(v, m);
      const p = lpid && this.parcelles[lpid];
      if (!p || p.id !== moi.id || p.president) return refus("Vous n’avez pas de maison à louer.");
      if (m.retirer) { if (p.locataire) return refus("Un locataire y habite : mettez d’abord fin à la location."); delete p.location; return fini("🏘️ Offre de location retirée"); }
      const loyer = entier(m.loyer);
      if (loyer < I.LOYER_MIN || loyer > I.LOYER_MAX) return refus(`Loyer : de ${Vie.francs(I.LOYER_MIN)} à ${Vie.francs(I.LOYER_MAX)} par jour.`);
      p.location = { loyer, depuis: maintenant };
      return fini(`🏘️ Maison proposée à la location : ${Vie.francs(loyer)} par jour`);
    }
    case "immo-prendre": {
      const pid = String(m.pid || "");
      const p = this.parcelles[pid];
      if (!p?.location || p.locataire) return refus("Cette location n’est plus libre.");
      if (p.id === moi.id) return refus("C’est votre propre maison.");
      if ((v.parcelles || []).length) return refus("Vous avez déjà une maison.");
      if (v.location) return refus("Vous louez déjà une maison : quittez-la d’abord.");
      const loyer = p.location.loyer;
      if (!this.payer(ws, moi.id, loyer, "le premier jour de loyer")) return;
      delete p.invites; p.locataire = { id: moi.id, nom: moi.nom, loyer, depuis: maintenant, payeJusqu: maintenant + I.JOUR_MS };
      v.location = pid;
      await this.verserLoyer(p.id, loyer);
      return fini(`🔑 Vous louez la maison de ${p.nom} : ${Vie.francs(loyer)} par jour`, loyer);
    }
    case "immo-quitter": {
      const p = v.location && this.parcelles[v.location];
      if (p?.locataire?.id === moi.id) { delete p.locataire; delete p.invites; }
      v.location = null;
      return fini("🏘️ Vous avez rendu les clés.");
    }
    case "immo-fin-location": {
      const fpid = this.pidDe(v, m);
      const p = fpid && this.parcelles[fpid];
      if (!p || p.id !== moi.id || !p.locataire) return refus("Personne ne loue votre maison.");
      const loc = p.locataire;
      delete p.locataire; delete p.invites;
      const vl = this.vieDe(loc.id) || await this.chargerVie(loc.id);
      vl.location = null;
      this.garderVie(loc.id);
      this.courrierSimple?.(loc.id, "🏘️ Fin de location", `${moi.nom} a mis fin à votre location.`);
      if (this.etats.has(loc.id)) this.envoyerVie(loc.id);
      return fini(`🏘️ Location de ${loc.nom} terminée`);
    }

    // -------- les hotels et residences de PYO
    case "hotel-reserver": {
      const H = entree(I.HOTELS, String(m.hotel));
      if (!H) return;
      if (v.hotel && v.hotel.jusqu > maintenant && v.hotel.id !== m.hotel) return refus(`Vous avez déjà une chambre (${I.HOTELS[v.hotel.id]?.nom}).`);
      if (!this.payerVille(ws, moi.id, H.nuit, `une nuit à l’${H.nom}`)) return;
      const depuis = v.hotel?.id === m.hotel && v.hotel.jusqu > maintenant ? v.hotel.jusqu : maintenant;
      v.hotel = { id: String(m.hotel), jusqu: depuis + I.JOUR_MS };
      return fini(`${H.emoji} Chambre réservée : ${H.nom} (24 h)`, H.nuit);
    }
    case "hotel-service": {
      const S = entree(I.SERVICES_HOTEL, String(m.service));
      if (!S) return;
      if (!v.hotel || v.hotel.jusqu <= maintenant) return refus("Réservez d’abord une chambre (appli Immobilier > Hôtels).");
      const H = I.HOTELS[v.hotel.id];
      const ici = this.posLocale(moi);
      // il faut etre DANS l'hotel (ou juste devant sa porte) : la chambre, la salle de bain, le restaurant
      const surPlace = ici && ici.x > H.x0 - I.PORTEE_HOTEL && ici.x < H.x1 + I.PORTEE_HOTEL && ici.z > H.z0 - I.PORTEE_HOTEL && ici.z < H.z1 + I.PORTEE_HOTEL;
      if (moi.role !== "admin" && !surPlace) return refus(`Votre chambre est à l’${H.nom} : entrez dans le bâtiment.`);
      moi.recharges = moi.recharges || {};
      if (maintenant - (moi.recharges[`h${m.service}`] || 0) < 20000) return refus("Un peu de patience (20 s entre deux fois).");
      if (m.service === "manger" && !this.payerVille(ws, moi.id, H.repas, "le service en chambre")) return;
      moi.recharges[`h${m.service}`] = maintenant;
      this.ajouterBesoins(moi.id, S.effets);
      return fini(`${S.emoji} ${S.nom} à l’${H.nom}`, m.service === "manger" ? H.repas : 0);
    }

    // -------- les entrepreneurs
    case "entr-type": {
      const T = entree(I.TYPES_ENTREPRENEUR, String(m.type));
      if (!T) return;
      v.profil = v.profil || {};
      // (plus de limite d'un changement par jour : seulement 3 s entre deux changements pour ne pas saturer le serveur)
      if (v.profil.entrepreneurDepuis && maintenant - v.profil.entrepreneurDepuis < EL.ANTI_SPAM_TYPE_MS && v.profil.entrepreneur) return refus("Un instant avant de changer à nouveau de type.");
      v.profil.entrepreneur = String(m.type);
      v.profil.entrepreneurDepuis = maintenant;
      return fini(`${T.emoji} Vous êtes désormais ${T.nom.toLowerCase()}`);
    }
    // racheter l'entreprise d'un autre : une offre, que le proprietaire accepte ou refuse
    case "entr-racheter": {
      const r = await this.trouverBiz(String(m.bid));
      if (!r || r.proprio === moi.id) return refus("Entreprise introuvable.");
      const valeur = F.valeurEntreprise(r.b.type, r.b.niveau);
      const prix = entier(m.prix);
      if (prix < valeur * I.RACHAT_MIN || prix > valeur * I.RACHAT_MAX) return refus(`Offre : de ${Vie.francs(valeur * I.RACHAT_MIN)} à ${Vie.francs(valeur * I.RACHAT_MAX)}.`);
      const ent = await this.chargerEntreprises();
      const mes = ent[moi.id] || [];
      if (v.argent < Math.round(prix * remise("repreneur"))) return refus("Pas assez d’argent pour cette offre.");
      if (!this.ctx.getWebSockets(String(r.proprio)).length) return refus("Le propriétaire n’est pas connecté : réessayez quand il sera là.");
      this.offresEntr = this.offresEntr || new Map();
      this.offresEntr.set(`r:${r.b.id}:${moi.id}`, { type: "rachat", bid: r.b.id, de: moi.id, nom: moi.nom, prix, quand: maintenant });
      this.envoyerA(r.proprio, { t: "entr-offre", sorte: "rachat", bid: r.b.id, nomBiz: r.b.nom, de: moi.id, nom: moi.nom, prix });
      return this.envoyer(ws, { t: "achat", texte: `🔁 Offre de rachat envoyée (${Vie.francs(prix)})`, prix: 0 });
    }
    // investir chez un autre : on propose d'acheter des parts (le proprietaire garde 51 %)
    case "entr-investir": {
      const r = await this.trouverBiz(String(m.bid));
      if (!r || r.proprio === moi.id) return refus("Entreprise introuvable.");
      const part = entier(m.part);
      const deja = (r.b.associes || []).reduce((s, x) => s + x.part, 0);
      if (part < I.INVEST_MIN || deja + part > I.INVEST_MAX) return refus(`Parts de ${I.INVEST_MIN} % au moins ; ${I.INVEST_MAX - deja} % au plus encore disponibles.`);
      if ((r.b.associes || []).length >= 3 || (r.b.associes || []).some((x) => x.id === moi.id)) return refus("Plus de place parmi les associés (3 au plus, une fois chacun).");
      const prix = Math.round(F.valeurEntreprise(r.b.type, r.b.niveau) * part / 100);
      if (v.argent < prix) return refus(`Il faut ${Vie.francs(prix)} pour ${part} %.`);
      if (!this.ctx.getWebSockets(String(r.proprio)).length) return refus("Le propriétaire n’est pas connecté : réessayez quand il sera là.");
      this.offresEntr = this.offresEntr || new Map();
      this.offresEntr.set(`i:${r.b.id}:${moi.id}`, { type: "invest", bid: r.b.id, de: moi.id, nom: moi.nom, part, prix, quand: maintenant });
      this.envoyerA(r.proprio, { t: "entr-offre", sorte: "invest", bid: r.b.id, nomBiz: r.b.nom, de: moi.id, nom: moi.nom, part, prix });
      return this.envoyer(ws, { t: "achat", texte: `💼 Proposition d’investissement envoyée (${part} % pour ${Vie.francs(prix)})`, prix: 0 });
    }
    // le proprietaire repond a une offre
    case "entr-reponse": {
      const cle = `${m.sorte === "invest" ? "i" : "r"}:${String(m.bid)}:${entier(m.de)}`;
      const o = this.offresEntr?.get(cle);
      if (!o || maintenant - o.quand > I.OFFRE_MS) return refus("Cette offre a expiré.");
      this.offresEntr.delete(cle);
      const r = await this.trouverBiz(o.bid);
      if (!r || r.proprio !== moi.id) return refus("Ce n’est plus votre entreprise.");
      const wsAcheteur = this.ctx.getWebSockets(String(o.de))[0];
      if (!m.oui) { this.envoyerA(o.de, { t: "achat", texte: `${moi.nom} refuse votre offre pour ${r.b.nom}.`, prix: 0 }); return; }
      const va = this.vieDe(o.de) || await this.chargerVie(o.de);
      if (o.type === "rachat") {
        const ent = await this.chargerEntreprises();
        const ses = ent[o.de] || [];
        const remiseVoulue = this.typeEntrepreneur(o.de) === "repreneur" && maintenant - (r.b.acquis || 0) >= Eco.ANTI_REVENTE_MS ? Math.round(o.prix * I.AVANTAGE) : 0;
        const paye = o.prix - this.bonusVille(o.de, remiseVoulue);
        if (va.argent < paye) return refus("L’acheteur n’a plus assez d’argent.");
        va.argent -= paye;
        v.argent += o.prix;
        if (paye < o.prix) this.recetteVille?.(paye - o.prix);
        ent[moi.id] = (ent[moi.id] || []).filter((b) => b.id !== r.b.id);
        r.b.associes = (r.b.associes || []).filter((x) => x.id !== o.de);
        r.b.acquis = maintenant;
        ses.push(r.b);
        ent[o.de] = ses;
        this.garderEntreprises();
        this.garderVie(o.de);
        this.envoyerA(o.de, { t: "achat", texte: `🔁 ${r.b.nom} est à vous !`, prix: paye });
        this.envoyerVie(o.de);
        if (wsAcheteur) await this.envoyerBusiness(o.de);
        await this.envoyerBusiness(moi.id);
        return fini(`🔁 ${r.b.nom} vendue à ${o.nom} : +${Vie.francs(o.prix)}`);
      }
      const deja = (r.b.associes || []).reduce((s, x) => s + x.part, 0);
      if (deja + o.part > I.INVEST_MAX || (r.b.associes || []).length >= 3) return refus("Plus de parts disponibles.");
      if (va.argent < o.prix) return refus("L’investisseur n’a plus assez d’argent.");
      va.argent -= o.prix;
      v.argent += o.prix;
      r.b.associes = [...(r.b.associes || []), { id: o.de, nom: o.nom, part: o.part, depuis: maintenant, investisseur: true }];
      this.garderEntreprises();
      this.garderVie(o.de);
      this.envoyerA(o.de, { t: "achat", texte: `💼 Vous êtes associé·e de ${r.b.nom} : ${o.part} % des bénéfices`, prix: o.prix });
      this.envoyerVie(o.de);
      await this.envoyerBusiness(moi.id);
      return fini(`💼 ${o.nom} investit ${Vie.francs(o.prix)} dans ${r.b.nom} (${o.part} %)`);
    }
    // l'annuaire des entreprises des autres (pour racheter ou investir)
    case "entr-annuaire": {
      const ent = await this.chargerEntreprises();
      const liste = [];
      for (const [pid, l] of Object.entries(ent)) for (const b of l) if (Number(pid) !== moi.id) liste.push({ bid: b.id, nom: b.nom, type: b.type, niveau: b.niveau, proprio: this.nomDe(Number(pid)), enLigne: this.ctx.getWebSockets(String(pid)).length > 0, valeur: F.valeurEntreprise(b.type, b.niveau), partsLibres: I.INVEST_MAX - (b.associes || []).reduce((s, x) => s + x.part, 0) });
      liste.sort((a, b) => b.valeur - a.valeur);
      return this.envoyer(ws, { t: "entr-annuaire", liste: liste.slice(0, 60) });
    }
    default:
  }
}
