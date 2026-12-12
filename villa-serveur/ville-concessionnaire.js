// Le metier de CONCESSIONNAIRE (L11), cote serveur : les offres des joueurs a la concession, leur stock, les ventes et les notes.
// Regles pures : lib/jeux/concessionnaire.js. Tout est decide ICI : le navigateur n'envoie que des identifiants (modele, couleur,
// serie : lus par entree()), un prix a l'interieur de la fourchette, et des nombres entiers ; il n'annonce jamais un montant a payer.
// Messages { t: "vie", action: "conc-etat" | "conc-creer" | "conc-modifier" | "conc-retirer" | "conc-acheter" | "conc-noter" } ;
// reponse { t: "conc", ... } (l'etat vu par ce joueur). Sans CONCESSIONNAIRE_ACTIF, rien n'est accepte.
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";
import * as K from "../lib/jeux/concessionnaire.js";
import { normaliserPerso, personnalisable } from "../lib/jeux/vehicules-luxe.js";

const francs = (n) => Vie.francs(n);

export function installerConcessionnaire(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), conc: actionConc };

  // (le banc seul peut l'ouvrir : MODE_ESSAI n'existe qu'en local, jamais en production)
  P.concActif = function () { return K.CONCESSIONNAIRE_ACTIF === true || (Boolean(this.env?.MODE_ESSAI) && this.env?.CONCESSIONNAIRE_ACTIF === "1"); };
  P.chargerConc = async function () {
    if (!this.conc) {
      const c = (await this.ctx.storage.get("concessionnaire")) || {};
      this.conc = { offres: c.offres || {}, ventes: c.ventes || [], notes: c.notes || {}, suivant: c.suivant || 1 };
    }
    return this.conc;
  };
  P.garderConc = async function () { await this.ctx.storage.put("concessionnaire", this.conc); };

  // l'etat vu par un joueur : les offres (avec nom, note et stock du vendeur), les siennes, ses ventes, les ventes qu'il peut noter
  P.vueConc = function (id) {
    const c = this.conc;
    const v = this.vieDe(id);
    const ville = this.villeId();
    const offres = Object.values(c.offres).filter((o) => o.stock > 0).map((o) => this.offreVue(o));
    const mes = Object.values(c.offres).filter((o) => o.vendeur === id).map((o) => this.offreVue(o));
    return {
      t: "conc", actif: this.concActif(), employe: Boolean(v && this.emploisDe(v).some((p) => p.id === K.METIER_ID)),
      offres, mesOffres: mes,
      mesVentes: c.ventes.filter((x) => x.vendeur === id).slice(-30).map((x) => ({ id: x.id, modele: x.modele, prix: x.prix, gain: x.gain, note: x.note || 0 })),
      aNoter: c.ventes.filter((x) => x.acheteur === id && !x.note).slice(-10).map((x) => ({ id: x.id, modele: x.modele, vendeur: x.nomVendeur })),
      maNote: K.reputation(c.notes[id]),
      modeles: K.modelesVendables(ville).map((k) => { const d = Vie.VEHICULES[k]; return { type: k, nom: d.nom, emoji: d.emoji, prix: d.prix, gros: K.prixGros(d), ...K.fourchetteDe(d), couleurs: personnalisable(k) }; }),
      regles: { plafond: K.PLAFOND_OFFRES.n, stockMax: K.STOCK_MAX.n, retrait: K.RETRAIT.part, taxe: K.taxeDe(1000) / 1000, seuilNotes: K.SEUIL_NOTES.n },
      palette: Object.fromEntries(Object.entries(K.PALETTE).map(([k, x]) => [k, x.nom])), series: Object.fromEntries(Object.entries(K.SERIES).map(([k, x]) => [k, x || "—"])),
    };
  };
  P.offreVue = function (o) {
    const d = Vie.VEHICULES[o.modele];
    return { id: o.id, vendeur: o.vendeur, nomVendeur: o.nomVendeur, note: K.reputation(this.conc.notes[o.vendeur]), modele: o.modele, nom: d?.nom || o.modele, emoji: d?.emoji || "🚗", couleur: o.couleur, serie: K.SERIES[o.serie] || "", prix: o.prix, stock: o.stock };
  };
  P.diffuserConc = function () {
    for (const ws of this.sockets()) { const e = this.etatDe(ws); if (e) this.envoyer(ws, this.vueConc(e.id)); }
  };
}

async function actionConc(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const c = await this.chargerConc();
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  // ---- tout ce qui suit est SYNCHRONE : aucun « await » entre une verification et l'ecriture (deux clics rapides ne passent pas deux fois)
  if (m.action === "conc-etat") return this.envoyer(ws, this.vueConc(moi.id));          // (coupe : { actif: false }, l'appli le dit)
  if (!this.concActif()) return refus("Le métier de concessionnaire n’est pas encore ouvert.");
  // un delai entre deux ecritures d'un meme joueur
  const delai = m.action === "conc-noter" ? K.DELAI_VOTE_MS : K.DELAI_ACTION_MS;
  if (maintenant - (moi.tConc || 0) < delai * this.echelle()) return refus("Doucement : un instant entre deux actions.");
  moi.tConc = maintenant;
  const fini = () => { this.garderVie(moi.id); this.envoyerVie(moi.id); this.garderConc().catch((e) => console.error("conc", e?.message)); this.diffuserConc(); };
  const employe = () => this.emploisDe(v).some((p) => p.id === K.METIER_ID) || moi.role === "admin";
  const ville = this.villeId();

  switch (m.action) {
    case "conc-creer": {
      if (!employe()) return refus("Il faut être embauché·e comme concessionnaire (téléphone, appli Emplois).");
      const type = String(m.modele ?? "");
      const d = entree(Vie.VEHICULES, type);
      const r = K.offreValide(type, d, ville, m);
      if (!r.ok) return refus(r.erreur);
      if (Object.values(c.offres).filter((o) => o.vendeur === moi.id).length >= K.PLAFOND_OFFRES.n) return refus(`Vous avez déjà ${K.PLAFOND_OFFRES.n} offres : retirez-en une d’abord.`);
      const gros = K.prixGros(d) * r.offre.stock;
      if (!this.payerVille(ws, moi.id, gros, `le stock de ${d.nom} (prix de gros)`)) return;       // le constructeur : l'argent sort du jeu des joueurs
      const id = `o${c.suivant++}`;
      c.offres[id] = { id, vendeur: moi.id, nomVendeur: moi.nom, modele: type, ...r.offre, cree: maintenant };
      this.envoyer(ws, { t: "achat", texte: `🚘 Offre en vitrine : ${d.nom} × ${r.offre.stock} (gros ${francs(gros)})`, prix: gros });
      return fini();
    }
    case "conc-modifier": {
      const o = entree(c.offres, String(m.id));
      if (!o || o.vendeur !== moi.id) return refus("Cette offre n’est pas à vous.");
      const d = Vie.VEHICULES[o.modele];
      if (m.prix !== undefined) {
        const f = K.fourchetteDe(d);
        if (!Number.isInteger(m.prix) || m.prix < f.min || m.prix > f.max) return refus("Prix hors de la fourchette autorisée.");
        o.prix = m.prix;
      }
      const plus = m.ajouter === undefined ? 0 : m.ajouter;
      if (!Number.isInteger(plus) || plus < 0 || o.stock + plus > K.STOCK_MAX.n) return refus(`Le stock ne peut pas dépasser ${K.STOCK_MAX.n}.`);
      if (plus > 0) {
        const gros = K.prixGros(d) * plus;
        if (!this.payerVille(ws, moi.id, gros, `${plus} exemplaire(s) de ${d.nom} (prix de gros)`)) return;
        o.stock += plus;
      }
      return fini();
    }
    case "conc-retirer": {
      const o = entree(c.offres, String(m.id));
      if (!o || o.vendeur !== moi.id) return refus("Cette offre n’est pas à vous.");
      const d = Vie.VEHICULES[o.modele];
      const rendu = K.remboursementRetrait(d, o.stock);
      delete c.offres[o.id];
      if (rendu > 0) { v.argent += rendu; this.recetteVille(-rendu); }          // le remboursement sort de la caisse de la ville (qui avait recu le gros)
      this.envoyer(ws, { t: "achat", texte: `↩️ Offre retirée : ${rendu > 0 ? `${francs(rendu)} remboursés (invendus)` : "rien à rembourser"}.`, prix: 0 });
      return fini();
    }
    case "conc-acheter": {
      const o = entree(c.offres, String(m.id));
      if (!o || !(o.stock > 0)) return refus("Cette offre n’existe plus ou n’a plus de stock.");
      const d = entree(Vie.VEHICULES, o.modele);
      if (!d || !K.modeleVendable(d, ville)) return refus("Ce modèle n’est plus en vente ici.");
      if (o.vendeur === moi.id) return refus("C’est votre offre : un client viendra.");
      // les memes conditions que l'achat au catalogue (vie.js, action « vehicule ») : sur place, niveau, deja possede
      const l = this.posLocale(moi);
      const L = this.pv.lieu("concession");
      if (!(l && L && l.x > L.x0 - 6 && l.x < L.x1 + 6 && l.z > L.z0 - 6 && l.z < L.z1 + 6)) return refus("Les offres se prennent à la concession Lagune Motors.");
      if (v.vehicules.includes(o.modele)) return refus("Vous l’avez déjà : appelez-le depuis votre téléphone (Garage).");
      if (Vie.niveauDe(v.xp) < d.niveau) return refus(`Il faut être niveau ${d.niveau} pour ${d.nom}.`);
      const prix = o.prix;                                             // relu ICI (base du serveur), jamais celui du navigateur
      if (typeof m.prix === "number" && m.prix !== prix) return refus(`Le prix a changé (${francs(prix)}) : rouvrez la vitrine.`);
      if (!this.payer(ws, moi.id, prix, d.nom)) return;
      o.stock--;
      v.vehicules.push(o.modele);
      const peinture = K.PALETTE[o.couleur]?.hex;
      if (peinture && personnalisable(o.modele)) { v.perso = v.perso || {}; v.perso[o.modele] = normaliserPerso({ ...(v.perso[o.modele] || {}), peinture }); }
      const gain = K.partVendeur(prix);
      this.recetteVille(prix - gain);                                  // la taxe d'activite : a la ville
      const vente = { id: `v${c.suivant++}`, offre: o.id, vendeur: o.vendeur, nomVendeur: o.nomVendeur, acheteur: moi.id, modele: o.modele, prix, gain, quand: maintenant, note: 0 };
      c.ventes.push(vente);
      if (c.ventes.length > K.HISTORIQUE_MAX) c.ventes.splice(0, c.ventes.length - K.HISTORIQUE_MAX);
      if (o.stock <= 0) delete c.offres[o.id];
      this.crediter(o.vendeur, gain, "🚘 Vente à la concession", `${moi.nom} a acheté ${d.nom} : +${francs(gain)} (taxe ${francs(prix - gain)}).`);
      this.envoyer(ws, { t: "achat", texte: `${d.emoji} ${d.nom} (${o.nomVendeur}) : il est à vous !`, prix });
      if (d.sorte === "voiture") this.objectif(moi.id, "voiture");
      return fini();
    }
    case "conc-noter": {
      const vente = c.ventes.find((x) => x.id === String(m.vente));
      const e = K.voteValide(vente, moi.id, m.etoiles);
      if (e) return refus(e);
      vente.note = m.etoiles;
      const n = (c.notes[vente.vendeur] = c.notes[vente.vendeur] || { somme: 0, n: 0 });
      n.somme += m.etoiles; n.n++;
      this.envoyer(ws, { t: "achat", texte: `⭐ Merci : ${vente.nomVendeur} reçoit ${m.etoiles} étoile(s).`, prix: 0 });
      return fini();
    }
    default:
  }
}
