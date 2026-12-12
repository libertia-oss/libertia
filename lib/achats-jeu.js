// La confirmation d'un achat de monnaie du jeu (cote site) : verifier l'etat aupres du prestataire, passer l'achat a
// « paye » une seule fois (UPDATE conditionnel = idempotence), puis demander au serveur de la villa (salle du joueur) de
// crediter. Le serveur de la villa est lui aussi idempotent (il garde les references deja creditees).
import { etatPaiement, simulation } from "./paiement-jeu.js";
import { nomSalle, salleDe } from "./salles.js";

const ajouterJournal = (journal, evenement) => {
  let l = [];
  try { l = JSON.parse(journal || "[]"); } catch { l = []; }
  l.push({ t: new Date().toISOString(), ...evenement });
  return JSON.stringify(l.slice(-30));
};
export async function journaliser(env, reference, evenement) {
  const r = await env.DB.prepare("SELECT journal FROM jeu_achats WHERE reference = ?").bind(reference).first();
  if (r) await env.DB.prepare("UPDATE jeu_achats SET journal = ? WHERE reference = ?").bind(ajouterJournal(r.journal, evenement), reference).run();
}

// Un achat « rue:<id> » n'est pas de la monnaie du jeu : c'est le paiement du gagnant d'une enchere de nom de rue (lib/jeux/encheres-rues.js).
// Il n'y a rien a crediter : on previent la salle de Soléra, qui donne le nom a la rue (porte interne /rue-payee, idempotente).
export const rueDeAchat = (a) => /^rue:([a-z0-9-]{1,60})$/.exec(String(a?.forfait || ""))?.[1] || null;
// Un achat « pub:<id> » est une annonce publicitaire payee en argent reel (lib/jeux/publicite.js) : meme principe que la rue.
// Il n'y a rien a crediter : a la confirmation, la salle de la ville visee met l'annonce en ligne (porte /pub-payee, idempotente) ;
// si le paiement echoue, elle libere l'emplacement reserve (/pub-echec). La ville visee est gardee dans le journal de l'achat.
export const pubDeAchat = (a) => /^pub:([a-z0-9]{8,40})$/.exec(String(a?.forfait || ""))?.[1] || null;
export function villeDeAchat(a) {
  try {
    const v = JSON.parse(a?.journal || "[]").find((e) => e?.source === "creation")?.ville;
    return typeof v === "string" && /^[a-z]{3,12}$/.test(v) ? v : null;
  } catch { return null; }
}
async function salleVilla(env, membreId, ville = null) {
  const m = await env.DB.prepare("SELECT * FROM membres WHERE id = ?").bind(membreId).first();
  const salle = await salleDe(env, m || { id: membreId, role: "membre" });
  return env.VILLA.get(env.VILLA.idFromName(nomSalle(salle, ville || undefined)));
}
export async function dire(env, chemin, corps, membreId, ville = null) {
  const villa = await salleVilla(env, membreId, ville);
  return villa.fetch(new Request(`https://villa.interne${chemin}`, { method: "POST", headers: { "content-type": "application/json", ...(ville ? { "X-Villa-Ville": ville } : {}) }, body: JSON.stringify(corps) }))
    .catch((e) => ({ ok: false, status: 0, statusText: e?.message, json: async () => ({}) }));
}

export const EXPIRATION_MS = 3 * 3600 * 1000;      // un paiement jamais confirme au bout de 3 h est declare « expire » (sans credit)
export const EXPIRATION_CREATION_MS = 10 * 60 * 1000;   // un achat reste a « creation » (plantage entre deux etapes) : abandonne
const lire = (env, reference) => env.DB.prepare("SELECT * FROM jeu_achats WHERE reference = ?").bind(reference).first();

// renvoie l'achat a jour ; « source » dit qui demande la confirmation (webhook, retour, simulation) pour le journal.
// Regle d'or : on ne passe a « paye » QUE si le prestataire, interroge par nous, dit « paye » pour CE paiement, au BON montant.
export async function confirmerAchat(env, reference, source, maintenantMs = Date.now()) {
  const a = await lire(env, reference);
  if (!a) return null;
  const age = maintenantMs - Date.parse(a.cree_le);
  if (a.statut === "creation" && age > EXPIRATION_CREATION_MS) {
    await env.DB.prepare("UPDATE jeu_achats SET statut = 'expire' WHERE reference = ? AND statut = 'creation'").bind(reference).run();
    return { ...a, statut: "expire" };
  }
  // (un paiement « expire » est relu : si l'argent a tout de meme ete encaisse plus tard, le joueur est credite)
  if ((a.statut === "en_attente" || a.statut === "expire") && a.fournisseur_id) {
    const e = await etatPaiement(env, a.fournisseur_id);
    await journaliser(env, reference, { source, verification: e.statut });
    if (e.statut === "echoue") {
      await env.DB.prepare("UPDATE jeu_achats SET statut = 'echoue' WHERE reference = ? AND statut IN ('en_attente', 'expire')").bind(reference).run();
      if (rueDeAchat(a) && env.VILLA) await dire(env, "/rue-echec", { rue: rueDeAchat(a), membre: a.membre_id, reference }, a.membre_id);   // le gagnant pourra reessayer dans son delai
      if (pubDeAchat(a) && env.VILLA) await dire(env, "/pub-echec", { reference, membre: a.membre_id }, a.membre_id, villeDeAchat(a));   // l'emplacement reserve est libere
      return { ...a, statut: "echoue" };
    }
    if (e.statut === "rembourse") { await journaliser(env, reference, { source, alerte: "paiement rembourse chez le prestataire" }); return a; }
    if (e.statut !== "paye") {
      if (a.statut === "en_attente" && age > EXPIRATION_MS) {
        await env.DB.prepare("UPDATE jeu_achats SET statut = 'expire' WHERE reference = ? AND statut = 'en_attente'").bind(reference).run();
        await journaliser(env, reference, { source, expire: true });
        return { ...a, statut: "expire" };
      }
      return a;
    }
    // le prestataire dit « paye » : il doit s'agir du bon paiement, du bon montant, en francs CFA
    const simule = simulation(env);
    const refOk = simule || ((!e.reference || e.reference === a.fournisseur_id) && (!e.referenceAchat || e.referenceAchat === a.reference));
    if (!refOk) { await journaliser(env, reference, { source, alerte: "reference du prestataire differente" }); return a; }
    if (!simule && e.montant !== a.prix) { await journaliser(env, reference, { source, alerte: `montant ${e.montant} different du forfait ${a.prix}` }); return a; }
    if (!simule && e.devise && e.devise !== "XOF") { await journaliser(env, reference, { source, alerte: `devise ${e.devise}` }); return a; }
    const r = await env.DB.prepare("UPDATE jeu_achats SET statut = 'paye', confirme_le = ? WHERE reference = ? AND statut IN ('en_attente', 'expire')").bind(new Date(maintenantMs).toISOString(), reference).run();
    if (!r.meta?.changes) return await lire(env, reference);
  }
  // paye mais pas encore credite (premier passage, ou le serveur de la villa n'avait pas repondu) : on credite
  const b = await env.DB.prepare("SELECT * FROM jeu_achats WHERE reference = ?").bind(reference).first();
  if (b.statut === "paye" && !b.credite_le && env.VILLA && rueDeAchat(b)) {
    const rep = await dire(env, "/rue-payee", { rue: rueDeAchat(b), membre: b.membre_id, reference }, b.membre_id);
    if (rep.ok) {
      await env.DB.prepare("UPDATE jeu_achats SET credite_le = ? WHERE reference = ? AND credite_le IS NULL").bind(new Date().toISOString(), reference).run();
      await journaliser(env, reference, { source, rue: rueDeAchat(b), nommee: true });
    } else if (rep.status === 409) {
      // paye trop tard (la rue est passee a un autre) : rien a rendre ici, mais de l'argent REEL a rembourser a la main
      await env.DB.prepare("UPDATE jeu_achats SET credite_le = ? WHERE reference = ? AND credite_le IS NULL").bind(new Date().toISOString(), reference).run();
      await journaliser(env, reference, { source, alerte: "A REMBOURSER : paiement recu mais la rue n'est plus a ce joueur" });
    } else await journaliser(env, reference, { source, erreur: `nom de rue non donne (${rep.status || rep.statusText || "?"})` });
  } else if (b.statut === "paye" && !b.credite_le && env.VILLA && pubDeAchat(b)) {
    const rep = await dire(env, "/pub-payee", { reference, membre: b.membre_id }, b.membre_id, villeDeAchat(b));
    if (rep.ok) {
      await env.DB.prepare("UPDATE jeu_achats SET credite_le = ? WHERE reference = ? AND credite_le IS NULL").bind(new Date().toISOString(), reference).run();
      await journaliser(env, reference, { source, pub: pubDeAchat(b), enLigne: true });
    } else if (rep.status === 409) {
      // paye mais l'emplacement n'est plus disponible (reservation expiree et place prise) : de l'argent REEL a rembourser a la main
      await env.DB.prepare("UPDATE jeu_achats SET credite_le = ? WHERE reference = ? AND credite_le IS NULL").bind(new Date().toISOString(), reference).run();
      await journaliser(env, reference, { source, alerte: "A REMBOURSER : paiement recu mais l'emplacement de pub n'est plus disponible" });
    } else await journaliser(env, reference, { source, erreur: `annonce non mise en ligne (${rep.status || rep.statusText || "?"})` });
  } else if (b.statut === "paye" && !b.credite_le && env.VILLA) {
    const m = await env.DB.prepare("SELECT * FROM membres WHERE id = ?").bind(b.membre_id).first();
    const salle = await salleDe(env, m || { id: b.membre_id, role: "membre" });
    const villa = env.VILLA.get(env.VILLA.idFromName(nomSalle(salle)));
    const rep = await villa.fetch(new Request("https://villa.interne/crediter-achat", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ reference, membre: b.membre_id, credits: b.credits, forfait: b.forfait }),
    })).catch((e) => ({ ok: false, statusText: e?.message }));
    if (rep.ok) {
      await env.DB.prepare("UPDATE jeu_achats SET credite_le = ? WHERE reference = ? AND credite_le IS NULL").bind(new Date().toISOString(), reference).run();
      await journaliser(env, reference, { source, credite: b.credits });
    } else await journaliser(env, reference, { source, erreur: `credit non fait (${rep.status || rep.statusText || "?"})` });
  }
  return await env.DB.prepare("SELECT * FROM jeu_achats WHERE reference = ?").bind(reference).first();
}
