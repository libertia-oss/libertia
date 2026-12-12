// Restitution d'argent a un joueur (action d'administration). Deux portes internes, jamais ouvertes au navigateur : seul le site
// y arrive, par la liaison VILLA, APRES avoir verifie que l'appelant est l'administrateur (functions/api/admin/restitution.js).
//  - /admin-vie-lire     : ce que CETTE ville garde pour le joueur (memoire ou stockage), sans rien rapatrier ni ecrire ;
//  - /admin-vie-restituer: credite la vie VIVANTE (non « partie ») d'un montant deja calcule, une seule fois.
// L'idempotence vit DANS la vie (v.recomp, qui suit le joueur de ville en ville) : un identifiant d'operation deja applique, ou une
// restitution deja faite a ce joueur (MARQUE), refuse tout nouveau credit, meme si la vie a voyage ou le serveur a redemarre entre-temps.
// La logique de decision est dans lib/jeux/restitution.js (analyser) ; ici on ne fait que re-verifier au dernier moment.
import { MARQUE, PLAFOND_ABSOLU, cleOperation, operationValide } from "../lib/jeux/restitution.js";

const MAX_JOURNAL = 100;

export function installerRestitution(Villa) {
  const P = Villa.prototype;

  P.restitutionLire = async function ({ membre }) {
    const id = Number(membre);
    if (!Number.isInteger(id) || id <= 0) return Response.json({ ok: false, raison: "membre" }, { status: 400 });
    const v = this.vies?.get(id) || await this.ctx.storage.get(`vie:${id}`);
    const enLigne = this.etats?.has(id) && this.ctx.getWebSockets(String(id)).length > 0;
    return Response.json({
      ok: true, ville: this.villeId(), enLigne: Boolean(enLigne),
      copie: v ? {
        argent: Number.isFinite(v.argent) ? Math.floor(v.argent) : null, parti: v.parti || null, importe: Boolean(v.importe), xp: Number(v.xp) || 0,
        marque: v.recomp?.[MARQUE] || null,
        operations: Object.keys(v.recomp || {}).filter((k) => k.startsWith("restitution:op:")),
      } : null,
    });
  };

  // corps : { membre, operation, credit, argentVu, admin } ; reponses : 200 { ok, deja?, avant, apres } | 4xx { ok:false, raison }
  P.restitutionAppliquer = async function ({ membre, operation, credit, argentVu, admin }) {
    const refus = (raison, statut = 409) => Response.json({ ok: false, raison }, { status: statut });
    const id = Number(membre);
    if (!Number.isInteger(id) || id <= 0 || !operationValide(operation)) return refus("parametres", 400);
    if (!Number.isInteger(credit) || credit <= 0 || credit > PLAFOND_ABSOLU || !Number.isFinite(argentVu)) return refus("montant", 400);
    const enMemoire = this.vies?.get(id) || null;
    const v = enMemoire || await this.ctx.storage.get(`vie:${id}`);        // (la copie brute : on n'appelle PAS chargerVie, qui pourrait rapatrier une autre vie)
    if (!v) return refus("pas-de-vie-ici", 404);
    if (v.parti) return refus("vie-partie");                               // seule la vie vivante peut etre creditee
    v.recomp = v.recomp && typeof v.recomp === "object" ? v.recomp : {};
    if (v.recomp[cleOperation(operation)]) return Response.json({ ok: true, deja: true, avant: v.recomp[cleOperation(operation)].avant, apres: Math.floor(v.argent) });
    if (v.recomp[MARQUE]) return refus("deja-restitue");
    if (this.etats?.has(id) && this.ctx.getWebSockets(String(id)).length > 0) return refus("joueur-en-ligne");     // son argent bouge : on attend qu'il soit parti
    if (!Number.isFinite(v.argent)) return refus("argent-illisible");
    if (Math.floor(v.argent) !== Math.floor(argentVu)) return refus("argent-change");                                // la simulation n'est plus vraie : on la refait
    // tout ce qui suit est SYNCHRONE jusqu'a l'ecriture : rien ne peut s'intercaler
    const maintenant = Date.now();
    const avant = Math.floor(v.argent);
    v.argent += credit;
    v.recomp[cleOperation(operation)] = { t: maintenant, credit, avant };
    v.recomp[MARQUE] = { t: maintenant, operation, credit, avant };
    v.courrier = Array.isArray(v.courrier) ? v.courrier : [];
    v.courrier.unshift({ id: `m:${maintenant}`, de: "Administration", titre: "💶 Argent restitué", texte: `Un incident de changement de ville avait fait disparaître une partie de votre argent. ${credit.toLocaleString("fr-FR")} F vous ont été rendus. Désolé pour la gêne !`, argent: 0, quand: maintenant, lu: false });
    v.courrier.length = Math.min(v.courrier.length, 40);
    if (enMemoire) { this.garderVie(id); await this.viderVies(); }
    else await this.ctx.storage.put(`vie:${id}`, v);
    // le journal de ce serveur (en plus de celui du site) : qui, quoi, combien
    try {
      const j = (await this.ctx.storage.get("journalRestitutions")) || [];
      j.push({ t: maintenant, operation, membre: id, credit, avant, apres: Math.floor(v.argent), admin: Number(admin) || 0, ville: this.villeId() });
      await this.ctx.storage.put("journalRestitutions", j.slice(-MAX_JOURNAL));
    } catch (e) { console.error("journal de restitution", e?.message); }
    return Response.json({ ok: true, deja: false, avant, apres: Math.floor(v.argent) });
  };
}
