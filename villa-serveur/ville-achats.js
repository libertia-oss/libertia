// Le credit d'un achat de monnaie du jeu, cote serveur de la villa. Appele UNIQUEMENT par le site (lib/achats-jeu.js),
// apres confirmation serveur-a-serveur du paiement. Idempotent : une reference deja creditee ne l'est jamais deux fois
// (« achats » dans la vie du joueur garde les 100 dernieres references).
export function installerAchats(Villa) {
  const P = Villa.prototype;
  P.crediterAchat = async function ({ reference, membre, credits, forfait }) {
    const id = Number(membre);
    const n = Math.floor(Number(credits) || 0);
    if (!/^cv-[0-9a-f-]{36}$/.test(String(reference || "")) || !Number.isInteger(id) || n <= 0 || n > 100000000) return new Response("refuse", { status: 400 });
    // le joueur est dans une autre ville (sa vie y est) : le credit lui est transmis la-bas, sans rapatrier sa vie
    const brut = this.vies?.get(id) || await this.ctx.storage.get(`vie:${id}`);
    if (brut?.parti && brut.parti !== this.villeId?.() && this.salleSoeur) {
      const rep = await (await this.salleSoeur(brut.parti)).fetch(new Request("https://villa.interne/crediter-achat", {
        method: "POST", headers: { "content-type": "application/json", "X-Villa-Ville": brut.parti }, body: JSON.stringify({ reference, membre, credits, forfait }),
      })).catch(() => null);
      return rep || new Response("ville injoignable", { status: 502 });
    }
    await this.assurerVie?.(id);
    const enLigne = this.etats.has(id);
    const v = this.vieDe(id) || await this.chargerVie(id);
    v.achats = v.achats && typeof v.achats === "object" ? v.achats : {};
    if (v.achats[reference]) return new Response("deja", { status: 200 });
    v.achats[reference] = { t: Date.now(), credits: n, forfait: String(forfait || "") };
    const cles = Object.keys(v.achats);
    if (cles.length > 100) for (const k of cles.sort((a, b) => v.achats[a].t - v.achats[b].t).slice(0, cles.length - 100)) delete v.achats[k];
    v.argent += n;
    this.garderVie(id);
    await this.viderVies();                                   // tout de suite : c'est de l'argent paye
    if (enLigne) { this.envoyerA(id, { t: "achat-ok", credits: n, reference }); this.envoyerVie(id); }
    else { this.courrierSimple?.(id, "💳 Achat confirmé", `Votre achat a été confirmé : ${n.toLocaleString("fr-FR")} F d’argent du jeu ont été ajoutés à votre compte. Merci !`); await this.viderVies(); this.vies?.delete(id); }
    return new Response("ok", { status: 200 });
  };
}
