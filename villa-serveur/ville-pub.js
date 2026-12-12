// La publicite payee : les joueurs achetent des annonces (pancartes en ville, bannieres du telephone) en VRAI argent (GeniusPay, FCFA).
// Le joueur passe par le site (functions/api/jeu/pub-payer.js), qui interroge les portes internes ci-dessous (jamais ouvertes au navigateur) :
//   /pub-verifier (la demande est-elle valable, a quel prix ?), /pub-lance (reserve l'emplacement 30 min), /pub-payee (paiement confirme :
//   l'annonce passe en ligne, une seule fois), /pub-echec (paiement echoue : la reservation est liberee).
// L'ancien achat en argent du jeu ne reste que pour l'admin. Le stockage « pubs » garde la liste.
// Messages { t: "vie", action: "pub-liste" | "pub-acheter" | "pub-admin" | "pub-valider" | "pub-refuser" | "pub-retirer" } ;
// la liste des annonces actives part a tous ({ t: "pubs", actives }) a l'entree et a chaque changement.
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";
import * as Pub from "../lib/jeux/publicite.js";

export function installerPub(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), pub: actionPub };

  P.chargerPubs = async function () {
    if (!this.pubs) this.pubs = (await this.ctx.storage.get("pubs")) || [];
    const t = Date.now();
    const avant = this.pubs.length;
    this.pubs = this.pubs.filter((p) => p.statut === "attente" || (p.statut === "active" && p.fin > t) || (p.statut === "reservee" && p.reserveJusqua + Pub.RESERVATION_CONSERVEE_MS - Pub.RESERVATION_MS > t));
    if (this.pubs.length !== avant) await this.ctx.storage.put("pubs", this.pubs);
    return this.pubs;
  };
  P.vuePubs = function () {
    const t = Date.now();
    return { t: "pubs", actives: (this.pubs || []).filter((p) => p.statut === "active" && p.fin > t).map((p) => ({ id: p.id, genre: p.genre, texte: p.texte, emoji: p.emoji, couleur: p.couleur, nom: p.nom })) };
  };
  P.envoyerPubs = async function (ws) { await this.chargerPubs(); this.envoyer(ws, this.vuePubs()); };

  // -------- les portes internes du site (voir functions/api/jeu/pub-payer.js et lib/achats-jeu.js)
  P.portePub = async function (chemin, d) {
    const pubs = await this.chargerPubs();
    const membre = Number(d.membre);
    const reference = String(d.reference || "");
    if (!Number.isInteger(membre)) return Response.json({ ok: false, raison: "Joueur inconnu." }, { status: 400 });
    const t = Date.now();
    if (chemin === "/pub-verifier") return Response.json(Pub.verifierDemande(pubs, membre, d, t));
    if (!/^cv-[0-9a-f-]{36}$/.test(reference)) return Response.json({ ok: false, raison: "Référence invalide." }, { status: 400 });
    if (chemin === "/pub-lance") {
      const id = String(d.id || "");
      if (!/^[a-z0-9]{8,40}$/.test(id) || pubs.some((p) => p.id === id || p.ref === reference)) return Response.json({ ok: false, raison: "Demande déjà enregistrée." }, { status: 409 });
      const v = Pub.verifierDemande(pubs, membre, d, t);
      if (!v.ok) return Response.json(v, { status: 409 });
      pubs.push({ id, ref: reference, par: membre, nom: String(d.nom || "Joueur").replace(/[\u0000-\u001f\u007f<>]/g, " ").slice(0, 30), genre: v.genre, texte: v.texte, jours: v.jours, prix: v.montant,
        emoji: v.emoji, couleur: v.couleur, statut: "reservee", quand: t, fin: 0, reserveJusqua: t + Pub.RESERVATION_MS, payeFcfa: true });
      await this.ctx.storage.put("pubs", this.pubs);
      return Response.json({ ok: true });
    }
    const p = pubs.find((x) => x.ref === reference && x.par === membre);
    if (chemin === "/pub-echec") {
      if (p && p.statut === "reservee") { this.pubs = pubs.filter((x) => x !== p); await this.ctx.storage.put("pubs", this.pubs); }   // une annonce deja en ligne n'est jamais retiree ici
      return Response.json({ ok: true });
    }
    if (chemin === "/pub-payee") {
      if (!p) return Response.json({ ok: false, raison: "Réservation introuvable (expirée)." }, { status: 409 });
      if (p.statut !== "reservee") return Response.json({ ok: true, deja: true });           // rejeu : deja en ligne, rien a refaire
      // reservation expiree : on l'honore seulement s'il reste de la place (l'argent est deja encaisse)
      if (p.reserveJusqua <= t && !Pub.verifierDemande(pubs, membre, p, t, reference).ok) return Response.json({ ok: false, raison: "Plus de place." }, { status: 409 });
      p.statut = "active"; p.fin = t + p.jours * 86400000; delete p.reserveJusqua;
      await this.ctx.storage.put("pubs", this.pubs);
      this.diffuser(this.vuePubs());
      this.courrierSimple?.(membre, "📣 Annonce en ligne", `Paiement confirmé : votre annonce « ${p.texte} » est en ligne pendant ${p.jours} jour(s). Merci !`);
      return Response.json({ ok: true });
    }
    return new Response("inconnu", { status: 404 });
  };
}

async function actionPub(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const pubs = await this.chargerPubs();
  const garder = async () => { await this.ctx.storage.put("pubs", this.pubs); this.diffuser(this.vuePubs()); };
  const mesPubs = () => pubs.filter((p) => p.par === moi.id).map((p) => ({ ...p }));
  switch (m.action) {
    case "pub-liste":
      return this.envoyer(ws, { ...this.vuePubs(), miennes: mesPubs() });
    case "pub-acheter": {
      // en vrai argent, un joueur passe par le site (bouton « Payer ») ; l'argent du jeu ne sert plus qu'a l'admin
      if (moi.role !== "admin") return refus("La publicité se paie en argent réel : utilisez le bouton « Payer ».");
      const genre = entree(Pub.GENRES, m.genre) ? m.genre : null;
      const texte = Pub.nettoyerPub(m.texte);
      const jours = Math.max(1, Math.min(Pub.JOURS_MAX, Math.floor(Number(m.jours) || 1)));
      if (!genre) return refus("Choisissez un emplacement.");
      if (texte.length < 4) return refus("Écrivez votre annonce (4 caractères au moins).");
      if (pubs.length >= Pub.ACTIVES_MAX) return refus("Tous les emplacements sont pris : revenez plus tard.");
      if (pubs.filter((p) => p.par === moi.id).length >= Pub.PAR_JOUEUR) return refus(`${Pub.PAR_JOUEUR} annonces en cours au plus.`);
      const prix = Pub.prixPub(genre, jours);
      if (!this.payerVille(ws, moi.id, prix, `cette annonce (${jours} j)`)) return;
      const admin = moi.role === "admin";
      pubs.push({
        id: `${maintenant.toString(36)}${moi.id.toString(36)}`, par: moi.id, nom: moi.nom, genre, texte, jours, prix,
        emoji: String(m.emoji || "").slice(0, 4), couleur: Pub.COULEURS.includes(m.couleur) ? m.couleur : Pub.COULEURS[0],
        statut: admin ? "active" : "attente", quand: maintenant, fin: admin ? maintenant + jours * 86400000 : 0,
      });
      await garder();
      for (const w of this.sockets()) if (this.etatDe(w)?.role === "admin" && !admin) this.envoyer(w, { t: "achat", texte: "📣 Une annonce attend votre validation (bureau de l’admin > Publicités)", prix: 0 });
      this.envoyer(ws, { t: "achat", texte: admin ? "📣 Annonce publiée" : "📣 Annonce envoyée : elle paraîtra dès que l’admin l’aura validée (remboursée sinon).", prix });
      return this.envoyer(ws, { ...this.vuePubs(), miennes: mesPubs() });
    }
    case "pub-retirer": {
      const p = pubs.find((x) => x.id === String(m.id) && x.statut !== "reservee" && (x.par === moi.id || moi.role === "admin"));
      if (!p) return;
      this.pubs = pubs.filter((x) => x !== p);
      await garder();
      return this.envoyer(ws, { ...this.vuePubs(), miennes: mesPubs() });
    }
    // -------- l'outil de l'admin
    case "pub-admin":
      if (moi.role !== "admin") return refus("Réservé à l’admin.");
      return this.envoyer(ws, { ...this.vuePubs(), admin: pubs });
    case "pub-valider": case "pub-refuser": {
      if (moi.role !== "admin") return refus("Réservé à l’admin.");
      const p = pubs.find((x) => x.id === String(m.id) && x.statut === "attente");
      if (!p) return;
      if (m.action === "pub-valider") { p.statut = "active"; p.fin = maintenant + p.jours * 86400000; }
      else {
        // refusee : remboursee (l'argent sort de la caisse de la ville)
        this.pubs = pubs.filter((x) => x !== p);
        const enLigne = this.etats.has(p.par);
        const v = this.vieDe(p.par) || await this.chargerVie(p.par);
        v.argent += p.prix;
        this.recetteVille?.(-p.prix);
        this.garderVie(p.par);
        this.courrierSimple?.(p.par, "📣 Annonce refusée", `Votre annonce « ${p.texte} » n’a pas été acceptée : ${Vie.francs(p.prix)} vous sont rendus.`);
        if (enLigne) this.envoyerVie(p.par); else { await this.viderVies(); this.vies?.delete(p.par); }
      }
      await garder();
      return this.envoyer(ws, { ...this.vuePubs(), admin: this.pubs });
    }
    default:
  }
}
