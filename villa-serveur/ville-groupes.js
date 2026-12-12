// Les groupes (voir lib/jeux/groupes.js) : rejoindre, quitter, creer, discuter. Le stockage « groupes » garde les groupes
// et leurs membres ; « groupeFil:<id> » les derniers messages de chacun.
// Messages { t: "vie", action: "groupe-liste" | "groupe-rejoindre" | "groupe-quitter" | "groupe-creer" | "groupe-dire" | "groupe-fil" }.
import * as G from "../lib/jeux/groupes.js";
import { entree, squelette } from "../lib/jeux/surs.js";

const nettoyer = (t, max) => String(t || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function installerGroupes(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), groupe: actionGroupe };

  P.chargerGroupes = async function () {
    if (this.groupes) return this.groupes;
    const g = (await this.ctx.storage.get("groupes")) || {};
    for (const o of G.OFFICIELS) if (!g[o.id]) g[o.id] = { ...o, officiel: true, membres: [] };
    this.groupes = g;
    return g;
  };
  P.garderGroupes = function () { this.ctx.storage.put("groupes", this.groupes).catch(() => {}); };
  P.vueGroupes = function (id) {
    const v = this.vieDe(id);
    const miens = new Set(v?.groupes || []);
    return {
      t: "groupes",
      liste: Object.values(this.groupes || {}).map((g) => ({ id: g.id, nom: g.nom, emoji: g.emoji, texte: g.texte || "", officiel: Boolean(g.officiel), n: g.membres.length, moi: miens.has(g.id), createur: g.createurNom || null }))
        .sort((a, b) => Number(b.moi) - Number(a.moi) || Number(b.officiel) - Number(a.officiel) || b.n - a.n),
      miens: [...miens],
    };
  };
}

async function actionGroupe(ws, moi, m, maintenant) {
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const groupes = await this.chargerGroupes();
  v.groupes = Array.isArray(v.groupes) ? v.groupes.filter((g) => groupes[g]) : [];
  const fini = (texte) => { this.garderGroupes(); this.garderVie(moi.id); if (texte) this.envoyer(ws, { t: "achat", texte, prix: 0 }); return this.envoyer(ws, this.vueGroupes(moi.id)); };
  const g = entree(groupes, String(m.id || ""));
  switch (m.action) {
    case "groupe-liste": return this.envoyer(ws, this.vueGroupes(moi.id));
    case "groupe-rejoindre": {
      if (!g) return;
      if (v.groupes.includes(g.id)) return refus("Vous êtes déjà dans ce groupe.");
      if (v.groupes.length >= G.MAX_PAR_JOUEUR) return refus(`${G.MAX_PAR_JOUEUR} groupes au plus : quittez-en un d’abord.`);
      if (g.membres.length >= G.MAX_MEMBRES) return refus("Ce groupe est complet.");
      g.membres.push(moi.id);
      v.groupes.push(g.id);
      return fini(`${g.emoji} Bienvenue dans le groupe ${g.nom} !`);
    }
    case "groupe-quitter": {
      if (!g || !v.groupes.includes(g.id)) return;
      g.membres = g.membres.filter((x) => x !== moi.id);
      v.groupes = v.groupes.filter((x) => x !== g.id);
      // un groupe de joueur vide disparait
      if (!g.officiel && !g.membres.length) { delete groupes[g.id]; this.ctx.storage.delete(`groupeFil:${g.id}`).catch(() => {}); }
      return fini(`Vous avez quitté ${g.nom}.`);
    }
    case "groupe-creer": {
      const nom = G.nomValide(m.nom);
      if (!nom) return refus("Nom du groupe : de 3 à 24 caractères.");
      const id = `j-${G.idDeNom(nom)}`;
      if (id === "j-" || entree(groupes, id) || Object.values(groupes).some((x) => squelette(x.nom) === squelette(nom))) return refus("Ce nom de groupe existe déjà.");
      if (Object.values(groupes).filter((x) => !x.officiel).length >= G.MAX_CREES) return refus("Trop de groupes pour l’instant : rejoignez-en un.");
      if (v.groupes.length >= G.MAX_PAR_JOUEUR) return refus(`${G.MAX_PAR_JOUEUR} groupes au plus : quittez-en un d’abord.`);
      if (!this.payerVille(ws, moi.id, G.PRIX_CREATION, "créer un groupe")) return;
      groupes[id] = { id, nom, emoji: String(m.emoji || "👥").slice(0, 4), texte: nettoyer(m.texte, 80), officiel: false, createur: moi.id, createurNom: moi.nom, membres: [moi.id], cree: maintenant };
      v.groupes.push(id);
      return fini(`👥 Groupe « ${nom} » créé !`);
    }
    case "groupe-fil": {
      if (!g || !v.groupes.includes(g.id)) return refus("Rejoignez d’abord ce groupe.");
      const fil = (await this.ctx.storage.get(`groupeFil:${g.id}`)) || [];
      return this.envoyer(ws, { t: "groupe-msg", id: g.id, fil: fil.filter((x) => !this.bloque(moi.id, x.de)) });
    }
    case "groupe-dire": {
      if (!g || !v.groupes.includes(g.id)) return refus("Rejoignez d’abord ce groupe.");
      if (this.muets?.[moi.id] > maintenant) return refus("L’admin vous a rendu muet pour un moment.");
      if (maintenant - (moi.groupeDit || 0) < G.PAUSE_MS) return;
      const texte = nettoyer(m.texte, G.MESSAGE_MAX);
      if (!texte) return;
      moi.groupeDit = maintenant;
      const message = { de: moi.id, nom: moi.nom, texte, quand: maintenant };
      const fil = [...((await this.ctx.storage.get(`groupeFil:${g.id}`)) || []), message].slice(-G.FIL_MAX);
      await this.ctx.storage.put(`groupeFil:${g.id}`, fil);
      const membres = new Set(g.membres);
      for (const w of this.sockets()) { const e = this.etatDe(w); if (e && membres.has(e.id) && !this.bloque(e.id, moi.id)) this.envoyer(w, { t: "groupe-msg", id: g.id, nouveau: message }); }
      return;
    }
    default:
  }
}
