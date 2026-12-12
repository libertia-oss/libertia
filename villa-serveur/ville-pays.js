// Ce que les PAYS apportent cote serveur : l'aide commune (ou est le lieu d'un role : bijouterie, ecurie, piste, stand, guichet de
// paris) puis les bijouteries. Chaque activite signature a son propre module (ville-chevaux.js, ville-courses.js, ville-stand.js,
// ville-hippodrome.js) qui s'appuie sur cette aide. Regles de lib/jeux/bijoux.js ; roles de lib/jeux/villes.js (`roles`).
// Messages { t: "vie", action: "bij-etat" | "bij-acheter" | "bij-vendre" | "bij-porter" | "bij-retirer" } (prefixe « bij ») ; reponse { t: "bij", ... }.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as VV from "../lib/jeux/villes.js";
import * as B from "../lib/jeux/bijoux.js";
import * as Ch from "../lib/jeux/chevaux.js";
import { entree } from "../lib/jeux/surs.js";
import * as Eq from "../lib/jeux/cartes/equivalents.js";
import * as Regions from "../lib/jeux/cartes/regions.js";

const prixDe = (ville, b) => VV.prixVille(ville, b.prix);

export function installerPays(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), bij: actionBijoux, mon: actionMontures };

  // le lieu qui tient un role dans la ville de cette salle : un lieu du plan commun (« galerie », « jeux ») ou un quartier propre
  P.lieuDeRole = function (role) {
    const id = VV.rolesDe(this.villeId())[role];
    if (!id) return null;
    return this.pv.lieu(id) || VV.lieuxPropresDe(this.villeId()).find((q) => q.id === id) || null;
  };
  // le joueur est-il dans (ou a moins de `marge` m de) le lieu de ce role ?
  P.surRole = function (moi, role, marge = 4) {
    const L = this.lieuDeRole(role);
    if (!L || !V.dansZone(moi.x, moi.z)) return false;
    if (Eq.surActiviteDuRole(Regions.paysDeCapitale(this.villeId()), role, moi.x, moi.z)) return true;          // H4c : le repere d'activite de la carte tient le meme role
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    return l.x > L.x0 - marge && l.x < L.x1 + marge && l.z > L.z0 - marge && l.z < L.z1 + marge;
  };

  // ---------------------------------------------------------------- les bijoux : ce que les autres voient sur l'avatar
  // moi.bij : { emplacement: matiere }, calcule par le SERVEUR depuis la vie (l'avatar que le navigateur envoie est nettoye par
  // avatarPropre, qui ignore « bijoux » : personne ne peut s'en attribuer). index.js l'ajoute a l'avatar diffuse.
  P.majBijoux = function (ws, moi, v, diffuser = true) {
    v.bijoux = B.nettoyer(v.bijoux);
    const vus = B.visibles(v.bijoux);
    moi.bij = Object.keys(vus).length ? vus : null;
    try { ws.serializeAttachment(moi); } catch { /* connexion fermee */ }
    if (diffuser) this.diffuser({ t: "avatar", id: moi.id, avatar: { ...(moi.avatar || {}), bijoux: moi.bij || undefined } }, null);
  };
  P.entreePays = async function (ws, moi) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    if (v) this.majBijoux(ws, moi, v, true);
  };

  P.vueBijoux = function (moi, v) {
    const ville = this.villeId();
    const pays = VV.paysDe(ville);
    const bj = B.nettoyer(v.bijoux);
    const possede = new Set(bj.possedes);
    const porte = new Set(Object.values(bj.portes));
    return {
      t: "bij", type: "etat", ville, pays, argent: v.argent,
      boutique: this.surRole(moi, "bijouterie", 6),
      catalogue: B.catalogueDuPays(pays).map((b) => ({ id: b.id, nom: b.nom, emoji: b.emoji, emplacement: b.emplacement, matiere: b.matiere, rarete: b.rarete, prix: prixDe(ville, b), possede: possede.has(b.id), porte: porte.has(b.id) })),
      mes: bj.possedes.map((id) => { const b = B.BIJOUX[id]; return { id, nom: b.nom, emoji: b.emoji, emplacement: b.emplacement, matiere: b.matiere, porte: porte.has(id), revente: Math.round((prixDe(ville, b) * B.REVENTE) / 10) * 10 }; }),
    };
  };
}

async function actionBijoux(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  if (!v) return;
  v.bijoux = B.nettoyer(v.bijoux);
  const ville = this.villeId();
  const pays = VV.paysDe(ville);
  const fin = () => { this.garderVie(moi.id); this.majBijoux(ws, moi, v, true); this.envoyer(ws, this.vueBijoux(moi, v)); this.envoyerVie(moi.id); };
  switch (m.action) {
    case "bij-etat": return this.envoyer(ws, this.vueBijoux(moi, v));
    case "bij-acheter": {
      const b = entree(B.BIJOUX, String(m.id));
      if (!b || !B.vendu(b, pays)) return refus("Cette bijouterie ne vend pas ce bijou.");
      if (!this.surRole(moi, "bijouterie", 6)) return refus("Les bijoux s’achètent à la bijouterie de la ville.");
      if (v.bijoux.possedes.includes(b.id)) return refus("Vous possédez déjà ce bijou.");
      if (v.bijoux.possedes.length >= B.MAX_POSSEDES) return refus("Votre écrin est plein : revendez un bijou.");
      if (!this.payerVille(ws, moi.id, prixDe(ville, b), b.nom)) return;
      v.bijoux.possedes.push(b.id);
      if (!v.bijoux.portes[b.emplacement]) v.bijoux.portes[b.emplacement] = b.id;       // on le met tout de suite s'il n'y a rien a cet endroit
      this.envoyer(ws, { t: "achat", texte: `${b.emoji} ${b.nom}`, prix: prixDe(ville, b) });
      this.venteBusiness?.("bijoux", prixDe(ville, b));
      return fin();
    }
    case "bij-vendre": {
      const b = entree(B.BIJOUX, String(m.id));
      if (!b || !v.bijoux.possedes.includes(b.id)) return refus("Vous ne possédez pas ce bijou.");
      if (!this.surRole(moi, "bijouterie", 6)) return refus("On revend ses bijoux à la bijouterie de la ville.");
      const prix = Math.round((prixDe(ville, b) * B.REVENTE) / 10) * 10;
      if (!Number.isFinite(prix) || prix < 0) return refus("Prix invalide.");
      v.bijoux.possedes = v.bijoux.possedes.filter((k) => k !== b.id);
      for (const [emp, id] of Object.entries(v.bijoux.portes)) if (id === b.id) delete v.bijoux.portes[emp];
      v.argent += prix;
      if (moi.role !== "admin") this.recetteVille(-prix);
      this.envoyer(ws, { t: "achat", texte: `${b.emoji} ${b.nom} (revendu)`, prix: -prix });
      return fin();
    }
    case "bij-porter": {
      const b = entree(B.BIJOUX, String(m.id));
      if (!b || !v.bijoux.possedes.includes(b.id)) return refus("Vous ne possédez pas ce bijou.");
      v.bijoux.portes[b.emplacement] = b.id;
      return fin();
    }
    case "bij-retirer": {
      const emp = String(m.emplacement || "");
      if (!Object.hasOwn(B.EMPLACEMENTS, emp)) return;
      delete v.bijoux.portes[emp];
      return fin();
    }
    default:
  }
}

// ---------------------------------------------------------------- la location des montures (chevaux aux ecuries, quads aux pistes)
// Messages { action: "mon-etat" | "mon-louer" | "mon-rendre" } ; reponse { t: "monture", ... }. La location est tenue par le SERVEUR
// (moi.loue = { type, fin }) : codePermis (vie.js) ne laisse afficher le code d'une monture qu'a celui qui la loue.
async function actionMontures(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  if (!v) return;
  const ville = this.villeId();
  const pays = VV.paysDe(ville);
  switch (m.action) {
    case "mon-etat": {
      const role = ["quad", "moto"].includes(String(m.role)) ? String(m.role) : "cheval";
      return this.envoyer(ws, { t: "monture", type: "etat", role, ici: this.surRole(moi, role, 8), loue: moi.loue && moi.loue.fin > maintenant ? { type: moi.loue.type, reste: moi.loue.fin - maintenant } : null, argent: v.argent,
        montures: Ch.monturesDuPays(pays, role).map((k) => ({ id: k, nom: Ch.MONTURES[k].nom, emoji: Ch.MONTURES[k].emoji, prix: VV.prixVille(ville, Ch.MONTURES[k].prix), minutes: Ch.MONTURES[k].minutes })) });
    }
    case "mon-louer": {
      const type = String(m.id || "");
      const d = entree(Ch.MONTURES, type);
      if (!d || !Ch.loueDans(type, pays)) return refus("Cette monture ne se loue pas ici.");
      const role = Ch.lieuDeLocation(type);
      if (!role || !this.surRole(moi, role, 8)) return refus(d.role === "cheval" ? "Les chevaux se louent aux écuries de la ville." : d.role === "moto" ? "Les motos de piste se louent à la piste de moto de la ville." : "Les quads se louent à la piste de quad de la ville.");
      if (moi.loue && moi.loue.fin > maintenant) return refus("Vous louez déjà une monture : rendez-la d’abord.");
      if (moi.volant) return refus("Descendez de votre véhicule d’abord.");
      if (!this.payerVille(ws, moi.id, VV.prixVille(ville, d.prix), d.nom)) return;
      moi.loue = { type, fin: maintenant + Math.min(Ch.DUREE_MAX_MS, d.minutes * 60000) };
      try { ws.serializeAttachment(moi); } catch { /* connexion fermee */ }
      this.envoyer(ws, { t: "achat", texte: `${d.emoji} Location : ${d.nom}`, prix: VV.prixVille(ville, d.prix) });
      this.venteBusiness?.("transport", VV.prixVille(ville, d.prix));
      this.envoyer(ws, { t: "monture", type: "louee", id: type, ms: moi.loue.fin - maintenant, nom: d.nom });
      return this.envoyerVie(moi.id);
    }
    case "mon-rendre": {
      moi.loue = null;
      moi.volant = null;
      return this.envoyer(ws, { t: "monture", type: "rendue" });
    }
    default:
  }
}
