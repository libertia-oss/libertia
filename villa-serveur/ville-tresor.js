// La tresorerie de la ville. PYO (l'administrateur) est proprietaire de tous les lieux qui n'ont pas ete crees par des
// joueurs : supermarche, bars, garage, concession, animalerie, Electro Plus, casino Late, taxis, bateau-bus, hotels...
// Ce qu'on y depense lui revient vraiment (moins les 20 % partages avec les entreprises des joueurs de la categorie),
// les taxes des boutiques et du Store aussi, et les frais de virement. Ses propres achats chez lui ne lui rapportent
// rien (sinon son solde ne bougerait jamais : c'etait le bogue du casino et de Ways).
// Si l'admin n'est encore jamais venu, les recettes attendent dans « tresorEnAttente » et lui sont versees a son entree.

const LOT_MS = 3000;          // les recettes sont versees par paquets (une ecriture toutes les 3 s au plus)

export function installerTresor(Villa) {
  const P = Villa.prototype;

  // l'identifiant de l'admin : celui qui est connecte, sinon celui retenu a sa derniere visite
  P.idAdmin = async function () {
    for (const e of this.etats.values()) if (e.role === "admin") { this.retenirAdmin(e.id); return e.id; }
    if (this._idAdmin === undefined) this._idAdmin = (await this.ctx.storage.get("adminId")) || null;
    return this._idAdmin;
  };
  P.retenirAdmin = function (id) {
    if (this._idAdmin === id) return;
    this._idAdmin = id;
    this.ctx.storage.put("adminId", id).catch(() => {});
  };

  // une recette (ou une depense, si negatif) de la ville
  P.recetteVille = function (montant) {
    const n = Math.round(Number(montant) || 0);
    if (!n) return;
    this.tresorAttente = (this.tresorAttente || 0) + n;
    if (!this.minuteurTresor) this.minuteurTresor = setTimeout(() => { this.verserTresor().catch((e) => console.error("tresor", e?.message)); }, LOT_MS);
  };

  P.verserTresor = async function () {
    clearTimeout(this.minuteurTresor);
    this.minuteurTresor = null;
    const n = Math.round(this.tresorAttente || 0);
    this.tresorAttente = 0;
    if (!n) return;
    const id = await this.idAdmin();
    if (!id) {
      const avant = (await this.ctx.storage.get("tresorEnAttente")) || 0;
      await this.ctx.storage.put("tresorEnAttente", avant + n);
      return;
    }
    const enLigne = this.etats.has(id);
    const v = this.vieDe(id) || await this.chargerVie(id);
    v.argent = Math.max(0, v.argent + n);
    v.recettes = Math.round((v.recettes || 0) + n);
    this.garderVie(id);
    if (enLigne) this.envoyerVie(id);
    else { await this.viderVies(); if (!this.etats.has(id)) this.vies?.delete(id); }
  };

  // a l'entree de l'admin : ce qui s'est accumule avant sa toute premiere visite
  P.recettesEnAttente = async function (v) {
    const n = (await this.ctx.storage.get("tresorEnAttente")) || 0;
    if (!n) return;
    await this.ctx.storage.delete("tresorEnAttente");
    v.argent = Math.max(0, v.argent + n);
    v.recettes = Math.round((v.recettes || 0) + n);
  };

  // payer dans un lieu de la ville (pas chez un joueur) : l'argent va au proprietaire, PYO
  P.payerVille = function (ws, id, prix, quoi) {
    if (!this.payer(ws, id, prix, quoi)) return false;
    const admin = this.etats.get(id)?.role === "admin";
    this._acheteurAdmin = admin;          // lu juste apres par venteBusiness (meme tour de boucle), puis oublie
    if (admin) queueMicrotask(() => { this._acheteurAdmin = false; });
    if (!admin) this.recetteVille(prix);
    return true;
  };
}
