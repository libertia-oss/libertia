// Entreprises des joueurs, bourse (investir, trader) et classements (Forbes), cote serveur.
// Messages { t: "vie", action: "biz-liste" | "biz-creer" | "biz-ameliorer" | "biz-encaisser" | "biz-fermer" |
// "bourse-liste" | "bourse-acheter" | "bourse-vendre" | "classement" }.
import * as F from "../lib/jeux/finance.js";
import * as C from "../lib/jeux/competences.js";
import * as D from "../lib/jeux/dette.js";
import * as L from "../lib/jeux/economie-libre.js";
import * as VV from "../lib/jeux/villes.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Eco from "../lib/jeux/economie.js";
import * as V from "../lib/jeux/ville.js";
import { maisonPrete } from "../lib/jeux/maisons_pretes.js";
import { prixParcelle } from "../lib/jeux/immobilier.js";
import { viePropre } from "./vie.js";
import { cleDePrototype, entree } from "../lib/jeux/surs.js";

const nettoyer = (t, max) => String(t || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function installerFinance(Villa) {
  const P = Villa.prototype;

  // ---------------------------------------------------------------- les entreprises (une cle de stockage pour tout le monde)
  P.chargerEntreprises = async function () {
    if (!this.entreprises) {
      this.entreprises = (await this.ctx.storage.get("entreprises")) || {};
      // (une entreprise « fantome » creee avec un type comme « constructor » avant la correction du 01/11/2026 est retiree)
      for (const k of Object.keys(this.entreprises)) this.entreprises[k] = (Array.isArray(this.entreprises[k]) ? this.entreprises[k] : []).filter((b) => b && typeof b.type === "string" && !cleDePrototype(b.type));
    }
    await this.graineBourse();                      // (les charges et la conjoncture des entreprises en dependent)
    return this.entreprises;
  };
  // la graine secrete des cours de la bourse (tiree une fois, gardee) : sans elle, impossible de prevoir les cours. Elle est la MEME
  // dans les quatre villes d'une salle (Solera la tire, les autres la lui demandent : voir graineRegistre) pour qu'aucun aller-retour
  // entre villes ne rapporte (acheter bas dans l'une, vendre haut dans l'autre).
  P.graineLocale = async function () {
    let g = await this.ctx.storage.get("graineBourse");
    if (!g) { g = 1 + Math.floor(Math.random() * 999983); await this.ctx.storage.put("graineBourse", g); }
    return g;
  };
  P.graineBourse = async function () {
    if (this.graine) return this.graine;
    const registre = this.env?.VILLA && this.villeId() !== VV.VILLE_PAR_DEFAUT;
    this.graine = registre ? await this.graineRegistre() : await this.graineLocale();
    return this.graine;
  };
  P.garderEntreprises = function () {
    this.ctx.storage.put("entreprises", this.entreprises).catch((e) => console.error("entreprises non gardees", e?.message));
  };
  // la caisse d'une entreprise : revenus, charges, conjoncture, sinistres (voir ville-economie.js : comptabiliser)
  // une vente du jeu dans une categorie : 20 % vont aux entreprises de cette categorie, au prorata de leur niveau
  P.venteBusiness = function (type, montant) {
    if (!type || !(montant > 0)) return;
    if (!this.entreprises) { this.chargerEntreprises().then(() => this.venteBusiness(type, montant)).catch((e) => console.error("ventes des entreprises", e?.message)); return; }   // (graine injoignable : la vente est perdue, jamais d'erreur non rattrapee)
    const toutes = [];
    for (const liste of Object.values(this.entreprises)) for (const b of liste) if (b.type === type) toutes.push(b);
    const poids = toutes.reduce((a, b) => a + b.niveau, 0);
    if (!poids) return;
    const part = montant * F.PART_VENTES;
    for (const b of toutes) { const g = part * b.niveau / poids; b.caisse = Math.round((b.caisse || 0) + g); b.ventes = Math.round((b.ventes || 0) + g); }
    // cette part sort de la recette du proprietaire du lieu (PYO), sauf quand c'est lui qui achetait
    if (!this._acheteurAdmin) this.recetteVille?.(-part);
    this._acheteurAdmin = false;
    this.garderEntreprises();
  };

  P.vueBusiness = async function (id) {
    const ent = await this.chargerEntreprises();
    await this.graineBourse();
    await this.balayerEntreprises?.(true);          // charges, sinistres, faillites rattrapes avant de montrer quoi que ce soit
    const t = Date.now();
    // les kiosques manquants (entreprises creees avant la galerie) : on en attribue un
    for (const b of ent[id] || []) if (F.ENTREPRISES[b.type]?.boutique && !b.lot && !Number.isInteger(b.kiosque)) { const k = await this.kiosqueLibre(); if (k !== null) { b.kiosque = k; b.articles = b.articles || {}; this.garderEntreprises(); this.diffuserGalerie?.(); } }
    const associeDe = [];
    for (const [pid, liste] of Object.entries(ent)) for (const b of liste) { const a = (b.associes || []).find((x) => x.id === id); if (a) associeDe.push({ bid: b.id, nom: b.nom, type: b.type, part: a.part, proprio: this.nomDe(Number(pid)), valeur: F.valeurEntreprise(b.type, b.niveau) }); }
    const mes = (ent[id] || []).map((b) => { this.accumuler(b, t); return { ...b, sante: this.santeEntreprise(b, t), apps: (b.apps || []).map((a) => ({ ...a, pretDans: Math.max(0, a.pret - t) })), revenu: F.revenuHoraire(b.type, b.niveau), prixAmelioration: b.niveau < F.NIVEAU_MAX ? F.coutAmelioration(b.type, b.niveau) : 0, valeur: F.valeurEntreprise(b.type, b.niveau) }; });
    const annuaire = [];
    for (const [pid, liste] of Object.entries(ent)) for (const b of liste) annuaire.push({ type: b.type, nom: b.nom, niveau: b.niveau, proprio: this.nomDe(Number(pid)), a: Number(pid) === id, lot: b.lot || null });
    annuaire.sort((a, b) => b.niveau - a.niveau);
    return { t: "business", mes, annuaire: annuaire.slice(0, 30), associeDe, maintenant: t, faillites: this.vieDe(id)?.faillite?.n || 0 };
  };
  P.envoyerBusiness = async function (id) { this.envoyerA(id, await this.vueBusiness(id)); };

  P.nomDe = function (id) { return this.etats.get(id)?.nom || this.vies?.get(id)?.nom || `Joueur n°${id}`; };

  // (la bourse : voir ville-bourse.js)

  // ---------------------------------------------------------------- les classements
  P.fortuneDe = function (v, id, t) {
    const ent = this.entreprises?.[id] || [];
    const entreprises = ent.reduce((a, b) => a + F.valeurEntreprise(b.type, b.niveau), 0);
    const bourse = F.valeurPortefeuille(v.portefeuille, F.tickDe(t), this.graine || 0, this.krachForce) + (v.bourse?.ordres || []).reduce((a, o) => a + (o.reserve || 0), 0);       // + l'argent bloque dans des ordres limite
    // ce que l'on possede compte aussi : voitures, bateaux, avions (prix d'achat) et maisons (parcelle + maison toute prete)
    const admin = Boolean(v.admin) || this.etats?.get(id)?.role === "admin";
    // (la voiture offerte a tout le monde ne compte pas : elle ne se vend pas et la banque ne la saisit pas ; comptee, un compte neuf
    //  « valait » 9,3 M F au classement et empruntait 2,79 M F sans garantie : la ferme a prets du 01/11/2026)
    const possedes = (admin ? Object.keys(Vie.VEHICULES) : [...(v.vehicules || []), ...(v.revenus?.agence || []).filter((e) => e.kind === "vehicule").map((e) => e.ref)]).filter((k) => k !== Vie.VEHICULE_OFFERT);       // (ceux en location a l'agence comptent aussi)                 // l'admin possede tous les vehicules en vente
    const vehicules = possedes.reduce((a, k) => a + (Vie.VEHICULES[k]?.prix || 0), 0);
    const maisons = (v.parcelles || []).reduce((a, pid) => { const d = this.pv.parcelle(pid); return a + (d && !d.speciale ? prixParcelle(d) + (maisonPrete(this.parcelles?.[pid]?.achetee)?.prix || 0) : 0); }, 0);
    const nbMaisons = (v.parcelles || []).length;
    const biens = vehicules + maisons;
    const brut = Math.floor(v.argent || 0) + entreprises + bourse + biens;
    const dette = v.dette?.capital > 0 ? D.total(D.courir(D.propre(v.dette), t)) : 0;      // la fortune nette : on peut etre a moins que zero
    return { argent: Math.floor(v.argent || 0), entreprises, bourse, vehicules, maisons, nbMaisons, biens, brut, dette, total: brut - dette };
  };
  P.classements = async function (t) {
    if (this.cacheClassement && t - this.cacheClassement.t < 20000) return this.cacheClassement;
    await this.chargerEntreprises();
    const g = await this.graineBourse();
    const toutes = await this.ctx.storage.list({ prefix: "vie:" });
    const lignes = [];
    for (const [cle, brut] of toutes) {
      const id = Number(cle.slice(4));
      // l'admin (PYO) est classe comme tout le monde ; une vie jamais revue recoit ici aussi son bonus de lancement
      const v = this.vies?.get(id) || (brut && viePropre(brut));
      if (!v || v.parti) continue;           // (la copie « partie » n'est qu'une coquille : le joueur est classe dans la ville ou sa vie se trouve)
      const f = this.fortuneDe(v, id, t);
      const ent = this.entreprises?.[id] || [];
      const pnlLatent = Object.entries(v.portefeuille || {}).reduce((a, [aid, p]) => a + (p.n || 0) * F.cours(aid, F.tickDe(t), g, this.krachForce) - (p.cout || 0) * (p.n || 0), 0);
      lignes.push({ conjoint: v.rel?.couple?.id || 0, xp: v.xp || 0, id, nom: this.etats.get(id)?.nom || v.nom || `Joueur n°${id}`, fortune: f.total, entreprises: ent.length, valeurEntreprises: f.entreprises, ventes: ent.reduce((a, b) => a + (b.ventes || 0), 0), pnl: Math.round((v.pnl || 0) + pnlLatent) });
    }
    const top = (cle, filtre = () => true) => lignes.filter(filtre).sort((a, b) => b[cle] - a[cle]).slice(0, 20).map((x, i) => ({ rang: i + 1, ...x }));
    const rangDe = (cle, filtre = () => true) => { const tri = lignes.filter(filtre).sort((a, b) => b[cle] - a[cle]); return Object.fromEntries(tri.map((x, i) => [x.id, i + 1])); };
    this.cacheClassement = {
      t, forbes: top("fortune"), entrepreneurs: top("valeurEntreprises", (x) => x.entreprises > 0), traders: top("pnl", (x) => x.pnl !== 0), xp: top("xp", (x) => x.xp > 0),
      couples: this.classementCouples?.(lignes) || [],
      rangs: { forbes: rangDe("fortune"), entrepreneurs: rangDe("valeurEntreprises", (x) => x.entreprises > 0), traders: rangDe("pnl", (x) => x.pnl !== 0) }, total: lignes.length,
    };
    return this.cacheClassement;
  };

  P.actionFinance = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const ent = await this.chargerEntreprises();
    const fini = async () => { this.garderVie(moi.id); this.envoyerVie(moi.id); await this.envoyerBusiness(moi.id); };
    switch (m.action) {
      case "biz-liste": return this.envoyerBusiness(moi.id);
      case "biz-liste-test": return;
      case "biz-creer": {
        const E = entree(F.ENTREPRISES, String(m.type));
        if (!E) return;
        // garde-fou du double clic : plus de maximum d'entreprises, mais pas deux creations d'un coup (3 s entre deux, par joueur)
        this.bizCreees = this.bizCreees || new Map();
        if (Math.abs(maintenant - (this.bizCreees.get(moi.id) ?? -Infinity)) < 3000) return refus("Un instant : une entreprise est déjà en cours de création.");
        this.bizCreees.set(moi.id, maintenant);
        { const reste = (v.faillite?.derniere || 0) + L.DELAI_APRES_FAILLITE_MS - maintenant; if (reste > 0) return refus(`Votre dernière entreprise a fait faillite : attendez encore ${Math.ceil(reste / 3600000)} h avant d’en créer une autre.`); }
        if (E.competence && !(await this.aCompetence(moi.id, E.competence))) return refus(`Il faut avoir fini l’atelier ${[].concat(E.competence).length > 1 ? "de développement ou d’IA" : "« " + (C.COMPETENCES[E.competence]?.nom || E.competence) + " »"} (à la villa) pour ouvrir cette entreprise.`);
        // dans le monde d'un pays, une entreprise s'installe dans un LOCAL reel (un bien a soi, du bon type) ; elle ne prend alors pas de kiosque de galerie
        let lot = null;
        if (moi.monde) {
          const lp = await this.lotPourEntreprise?.(moi, String(m.lot || ""), String(m.type));
          if (!lp || lp.refus) return refus(lp?.refus || "Choisissez un local pour votre entreprise.");
          lot = lp.lot;
        } else if (m.lot) return refus("Les locaux se choisissent dans le monde du pays.");
        let kiosque = null;
        if (E.boutique && !lot) {
          kiosque = await this.kiosqueLibre();
          if (kiosque === null) return refus("La galerie marchande est complète (16 boutiques) : revenez plus tard.");
        }
        // le fondateur : -10 % sur le capital (voir lib/jeux/immobilier.js, TYPES_ENTREPRENEUR)
        if (!this.payerVille(ws, moi.id, Math.round(E.capital * (this.typeEntrepreneur?.(moi.id) === "fondateur" ? 0.9 : 1)), `créer votre entreprise (${E.nom})`)) return;
        const nom = nettoyer(m.nom, 24) || `${E.nom} de ${moi.nom}`;
        // (relue ici, apres les attentes : une autre action a pu changer la liste entre-temps, elle ne doit pas etre ecrasee)
        ent[moi.id] = [...(ent[moi.id] || []), { id: `b${maintenant.toString(36)}${Math.floor(Math.random() * 1000).toString(36)}`, type: String(m.type), nom, niveau: 1, cree: maintenant, derniere: maintenant, caisse: 0, ventes: 0, kiosque, lot, articles: {}, associes: [], apps: [] }];
        this.garderEntreprises();
        this.diffuserGalerie?.();
        this.compter(moi.id, "entreprises");
        this.objectif(moi.id, "entreprise");
        this.envoyer(ws, { t: "achat", texte: `${E.emoji} « ${nom} » est lancée !`, prix: E.capital });
        return fini();
      }
      case "biz-ameliorer": {
        const b = (ent[moi.id] || []).find((x) => x.id === m.id);
        if (!b) return;
        if (b.niveau >= F.NIVEAU_MAX) return refus("Cette entreprise est au niveau maximum.");
        const cout = F.coutAmelioration(b.type, b.niveau);
        this.accumuler(b, maintenant);
        if (!this.payerVille(ws, moi.id, Math.round(cout * (this.typeEntrepreneur?.(moi.id) === "fondateur" ? 0.9 : 1)), `développer ${b.nom}`)) return;
        b.niveau++;
        this.garderEntreprises();
        this.envoyer(ws, { t: "achat", texte: `📈 ${b.nom} passe niveau ${b.niveau} !`, prix: cout });
        return fini();
      }
      case "biz-encaisser": {
        const b = (ent[moi.id] || []).find((x) => x.id === m.id);
        if (!b) return;
        await this.graineBourse();
        this.accumuler(b, maintenant);
        if ((b.caisse || 0) < 0) return refus(`La caisse est à découvert (dette de ${Vie.francs(-b.caisse)}) : renflouez-la (versez de l’argent) ou attendez de meilleurs jours.`);
        // « garder » : de la trésorerie laissée dans la caisse pour payer les charges et les sinistres
        const garder = Math.max(0, Math.floor(Number(m.garder) || 0));
        const somme = Math.floor(b.caisse || 0) - garder;
        if (somme < 1) return refus(garder ? "Il n’y a rien au-dessus de la trésorerie à garder." : "La caisse est vide pour l’instant.");
        // les associes sont charges AVANT de toucher a la caisse : l'un d'eux injoignable (autre ville) = rien n'est encaisse, rien n'est perdu
        const vies = new Map();
        try { for (const a of b.associes || []) vies.set(a.id, this.vieDe(a.id) || await this.chargerVie(a.id)); } catch (e) { console.error("encaisser : vie d'un associe", e?.message); return refus("Un de vos associés est injoignable pour l’instant : rien n’a été encaissé, réessayez dans un instant."); }
        b.caisse -= somme;
        b.passif = 0;
        // les associes touchent leur part des benefices
        let aMoi = somme;
        for (const a of b.associes || []) {
          const part = Math.floor(somme * a.part / 100);
          if (part < 1) continue;
          aMoi -= part;
          const va = vies.get(a.id);
          // l'investisseur touche 10 % de plus (offerts par la ville)
          const bonus = va.profil?.entrepreneur === "investisseur" ? this.bonusVille(a.id, Math.floor(part * 0.1)) : 0;
          if (bonus) this.recetteVille?.(-bonus);
          va.argent += part + bonus;
          this.garderVie(a.id);
          this.envoyerA(a.id, { t: "achat", texte: `🤝 Votre part de ${b.nom} : +${part.toLocaleString("fr-FR")} F`, prix: 0 });
          if (this.etats.get(a.id)) this.envoyerVie(a.id);
        }
        // le gestionnaire : +10 % sur ce qu'il encaisse (offerts par la ville)
        if (this.typeEntrepreneur?.(moi.id) === "gestionnaire") { const bonus = this.bonusVille(moi.id, Math.floor(aMoi * 0.1)); aMoi += bonus; this.recetteVille?.(-bonus); }
        // l'impot sur les societes : 10 % de ce que l'entreprise verse a son proprietaire (l'admin n'en paie pas)
        const impotSoc = moi.role === "admin" ? 0 : Math.floor(aMoi * Eco.IMPOT_SOCIETES);
        if (impotSoc) { aMoi -= impotSoc; this.recetteVille?.(impotSoc); }
        v.argent += aMoi;
        this.garderEntreprises();
        this.envoyer(ws, { t: "achat", texte: `💰 Caisse de ${b.nom} : +${aMoi.toLocaleString("fr-FR")} F${impotSoc ? ` (impôt sur les sociétés ${impotSoc.toLocaleString("fr-FR")} F)` : ""}${aMoi + impotSoc !== somme ? ` (après la part des associés, total ${somme.toLocaleString("fr-FR")} F)` : ""}`, prix: 0 });
        return fini();
      }
      case "biz-fermer": {
        const liste = ent[moi.id] || [];
        const b = liste.find((x) => x.id === m.id);
        if (!b) return;
        this.accumuler(b, maintenant);
        // les associes sont charges AVANT de fermer : l'un d'eux injoignable (autre ville) = l'entreprise reste ouverte, rien n'est perdu
        const vies = new Map();
        try { for (const a of b.associes || []) vies.set(a.id, this.vieDe(a.id) || await this.chargerVie(a.id)); } catch (e) { console.error("fermer : vie d'un associe", e?.message); return refus("Un de vos associés est injoignable pour l’instant : l’entreprise reste ouverte, réessayez dans un instant."); }
        if (!liste.includes(b)) return;                    // (fermee entre-temps)
        const valeur = Math.max(0, F.valeurEntreprise(b.type, b.niveau) * 0.5 + (b.caisse || 0));        // la dette est payee par la liquidation
        ent[moi.id] = liste.filter((x) => x !== b);        // retiree tout de suite : un double clic ne paie pas deux fois
        let partsAssocies = 0;
        for (const a of b.associes || []) {                      // les associes recuperent leur part (de la valeur et de la caisse)
          partsAssocies += a.part;
          const va = vies.get(a.id);
          const du = Math.floor(valeur * a.part / 100);
          va.argent += du; this.garderVie(a.id);
          this.envoyerA(a.id, { t: "achat", texte: `🏁 ${b.nom} ferme : votre part ${du.toLocaleString("fr-FR")} F`, prix: 0 });
          if (this.etats.get(a.id)) this.envoyerVie(a.id);
        }
        const retour = Math.floor(valeur * (1 - partsAssocies / 100));
        ent[moi.id] = liste.filter((x) => x !== b);
        this.diffuserGalerie?.();
        v.argent += retour;
        this.garderEntreprises();
        this.envoyer(ws, { t: "achat", texte: `🏁 ${b.nom} fermée : ${retour.toLocaleString("fr-FR")} F récupérés (la moitié de sa valeur et la caisse)`, prix: 0 });
        return fini();
      }
      case "classement": {
        const c = await this.classements(maintenant);
        const mien = { forbes: c.rangs.forbes[moi.id] || null, entrepreneurs: c.rangs.entrepreneurs[moi.id] || null, traders: c.rangs.traders[moi.id] || null };
        await this.graineBourse();
        const f = this.fortuneDe(v, moi.id, maintenant);
        return this.envoyer(ws, { t: "classement", forbes: c.forbes, entrepreneurs: c.entrepreneurs, traders: c.traders, couples: c.couples || [], mien, ma: f, joueurs: c.total, moi: moi.id });
      }
      default:
    }
  };
}
