// Les paris entre joueurs (voir lib/jeux/paris.js) : proposition, acceptation des conditions, sequestre, reglement a la
// fin de la partie (reglerParis, appele par index.js a chaque fin de partie connue du serveur), remboursement a l'echeance.
// Le stockage « paris » garde les paris en cours (le sequestre survit au sommeil du serveur).
// Messages { t: "vie", action: "pari-proposer" | "pari-repondre" | "pari-annuler" | "pari-liste" }.
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";
import * as Pa from "../lib/jeux/paris.js";

export function installerParis(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), pari: actionPari };

  P.parisActifs = function () { return String(this.env?.PARIS_ACTIFS || "") === "1"; };
  P.chargerParis = async function () {
    if (!this.paris) this.paris = (await this.ctx.storage.get("paris")) || [];
    return this.paris;
  };
  P.garderParis = async function () { await this.ctx.storage.put("paris", this.paris); };

  // crediter un joueur (connecte ou non)
  P.crediterPari = async function (id, montant, quoi) {
    if (!montant) return;
    const enLigne = this.etats.has(id);
    const v = this.vieDe(id) || await this.chargerVie(id);
    v.argent += montant;
    this.garderVie(id);
    if (enLigne) { this.envoyerA(id, { t: "gain", argent: montant, xp: 0, quoi }); this.envoyerVie(id); }
    else { this.courrierSimple?.(id, "🎲 Pari", `${quoi} : ${Vie.francs(montant)}.`); await this.viderVies(); if (!this.etats.has(id)) this.vies?.delete(id); }
  };

  // les paris echus : propositions expirees (rien n'etait bloque), paris engages sans partie (remboursement)
  P.echeancesParis = async function (t = Date.now()) {
    const paris = await this.chargerParis();
    let change = false;
    for (const p of [...paris]) {
      if (p.etat === "propose" && t - p.quand > Pa.OFFRE_MS) { this.paris = this.paris.filter((x) => x !== p); change = true; }
      else if (p.etat === "engage" && t > p.fin) {
        this.paris = this.paris.filter((x) => x !== p);
        change = true;
        await this.crediterPari(p.de, p.mise, "🎲 Pari remboursé (pas de partie à temps)");
        await this.crediterPari(p.a, p.mise, "🎲 Pari remboursé (pas de partie à temps)");
      }
    }
    if (change) await this.garderParis();
  };

  // une partie vient de finir : jeu, gagnant (id, ou null pour un nul), participants (ids)
  P.reglerParis = async function (jeu, gagnant, participants) {
    const paris = await this.chargerParis();
    if (!paris.length) return;
    const ids = new Set((participants || []).map(Number));
    let change = false;
    for (const p of [...paris]) {
      if (p.etat !== "engage" || p.jeu !== jeu || !ids.has(p.de) || !ids.has(p.a)) continue;
      this.paris = this.paris.filter((x) => x !== p);
      change = true;
      if (gagnant === p.de || gagnant === p.a) {
        const pot = p.mise * 2;
        const commission = Math.round(pot * Pa.COMMISSION);
        this.recetteVille?.(commission);
        await this.crediterPari(gagnant, pot - commission, `🎲 Pari gagné (${Pa.JEUX_PARIS[jeu]?.nom || jeu})`);
        const perdant = gagnant === p.de ? p.a : p.de;
        this.envoyerA(perdant, { t: "pari-fin", gagne: false, mise: p.mise, jeu });
      } else {
        await this.crediterPari(p.de, p.mise, "🎲 Pari remboursé (match nul)");
        await this.crediterPari(p.a, p.mise, "🎲 Pari remboursé (match nul)");
      }
    }
    if (change) await this.garderParis();
  };

  P.vueParis = function (id) {
    return { t: "paris", actifs: this.parisActifs(), jeux: Pa.JEUX_PARIS, liste: (this.paris || []).filter((p) => p.de === id || p.a === id).map((p) => ({ ...p, moi: p.de === id ? "de" : "a" })) };
  };
}

async function actionPari(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  await this.echeancesParis(maintenant);
  const paris = await this.chargerParis();
  switch (m.action) {
    case "pari-liste": return this.envoyer(ws, this.vueParis(moi.id));
    case "pari-proposer": {
      if (!this.parisActifs()) return refus("Les paris sont fermés pour le moment.");
      const jeu = entree(Pa.JEUX_PARIS, m.jeu) ? String(m.jeu) : null;
      const mise = Math.floor(Number(m.mise) || 0);
      const a = Number(m.a);
      const cible = this.etats.get(a);
      if (!jeu) return refus("Choisissez un jeu.");
      if (mise < Pa.MISE_MIN || mise > Pa.MISE_MAX) return refus(`Mise : de ${Vie.francs(Pa.MISE_MIN)} à ${Vie.francs(Pa.MISE_MAX)}.`);
      if (!cible || a === moi.id || !this.ctx.getWebSockets(String(a)).length) return refus("Cette personne n’est pas connectée.");
      if (this.bloque(a, moi.id)) return refus("Cette personne ne reçoit pas vos propositions.");
      if (paris.filter((p) => p.de === moi.id || p.a === moi.id).length >= Pa.MAX_EN_COURS) return refus(`${Pa.MAX_EN_COURS} paris en cours au plus.`);
      if (paris.some((p) => p.jeu === jeu && [p.de, p.a].includes(moi.id) && [p.de, p.a].includes(a))) return refus("Vous avez déjà un pari sur ce jeu avec cette personne.");
      if ((this.vieDe(moi.id)?.argent || 0) < mise) return refus("Pas assez d’argent pour cette mise.");
      const p = { id: `${maintenant.toString(36)}${moi.id.toString(36)}`, de: moi.id, deNom: moi.nom, a, aNom: cible.nom, jeu, mise, etat: "propose", quand: maintenant, conditions: Pa.conditions(jeu, mise) };
      paris.push(p);
      await this.garderParis();
      this.envoyerA(a, { t: "pari-offre", pari: p });
      this.envoyer(ws, { t: "achat", texte: `🎲 Pari proposé à ${cible.nom} (${Vie.francs(mise)})`, prix: 0 });
      return this.envoyer(ws, this.vueParis(moi.id));
    }
    // l'adversaire repond ; « conditions: true » est obligatoire pour accepter (il a lu et coche les conditions)
    case "pari-repondre": {
      const p = paris.find((x) => x.id === String(m.id) && x.a === moi.id && x.etat === "propose");
      if (!p) return refus("Ce pari n’existe plus.");
      if (!m.oui) { this.paris = paris.filter((x) => x !== p); await this.garderParis(); this.envoyerA(p.de, { t: "achat", texte: `${moi.nom} refuse le pari.`, prix: 0 }); return this.envoyer(ws, this.vueParis(moi.id)); }
      if (!this.parisActifs()) return refus("Les paris sont fermés pour le moment.");
      if (m.conditions !== true) return refus("Lisez et acceptez les conditions du pari.");
      p.etat = "verif";                                       // pris tout de suite : un double clic ne bloque pas deux fois la mise
      const vDe = this.vieDe(p.de) || await this.chargerVie(p.de);
      if (vDe.argent < p.mise) { this.paris = paris.filter((x) => x !== p); await this.garderParis(); return refus(`${p.deNom} n’a plus assez d’argent : le pari est annulé.`); }
      if (!this.payer(ws, moi.id, p.mise, "votre mise")) { p.etat = "propose"; return; }
      vDe.argent -= p.mise;                                   // le sequestre : les deux mises sont bloquees
      this.garderVie(p.de);
      p.etat = "engage";
      p.accepte = maintenant;
      p.fin = maintenant + Pa.DUREE_MS;
      await this.garderParis();
      this.envoyerVie(p.de);
      this.envoyerVie(moi.id);
      const texte = `🎲 Pari engagé : ${Vie.francs(p.mise * 2)} en jeu sur votre prochaine partie de ${Pa.JEUX_PARIS[p.jeu].nom}. À vous de jouer (30 min) !`;
      this.envoyerA(p.de, { t: "achat", texte, prix: p.mise });
      this.envoyer(ws, { t: "achat", texte, prix: p.mise });
      for (const id of [p.de, p.a]) this.envoyerA(id, this.vueParis(id));
      return;
    }
    // bancs d'essai seulement : regler un pari comme si la partie venait de finir
    case "pari-essai-regler":
      if (!this.env?.MODE_ESSAI) return;
      await this.reglerParis(String(m.jeu), m.gagnant === null ? null : Number(m.gagnant), [Number(m.de), Number(m.a)]);
      return this.envoyer(ws, this.vueParis(moi.id));
    case "pari-annuler": {
      const p = paris.find((x) => x.id === String(m.id) && x.de === moi.id && x.etat === "propose");
      if (!p) return refus("Seule une proposition pas encore acceptée s’annule.");
      this.paris = paris.filter((x) => x !== p);
      await this.garderParis();
      this.envoyerA(p.a, { t: "achat", texte: `${moi.nom} a retiré sa proposition de pari.`, prix: 0 });
      return this.envoyer(ws, this.vueParis(moi.id));
    }
    default:
  }
}
