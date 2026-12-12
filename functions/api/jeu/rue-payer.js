// POST /api/jeu/rue-payer { rue, conditions } : le GAGNANT d'une enchere de nom de rue paie, en vrai argent, par le circuit d'achat
// existant (lib/achats-jeu.js, lib/paiement-jeu.js). Rien n'est decide ici : le serveur de la villa dit si ce joueur doit payer cette
// rue, pour quel montant, et si son nom est valide (il ne paie jamais un nom que l'admin n'a pas accepte). Le nom n'est donne a la rue
// qu'apres confirmation serveur-a-serveur du paiement (webhook signe + relecture chez le prestataire, comme les achats de monnaie).
import { maintenant, preparer } from "../../../lib/base.js";
import { dire } from "../../../lib/achats-jeu.js";
import { erreur, json } from "../../../lib/outils.js";
import { achatsActifs, configure, creerPaiement, MONTANT_MINI, simulation } from "../../../lib/paiement-jeu.js";
import { visiteur } from "../../../lib/villa-site.js";

export async function onRequestPost({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  if (!achatsActifs(env)) return erreur(503, "Les achats sont fermés pour le moment.");
  if (!configure(env) && !simulation(env)) return erreur(503, "Le paiement n’est pas encore configuré.");
  if (!env.VILLA) return erreur(503, "Le serveur du jeu est injoignable.");
  let d;
  try { d = JSON.parse((await request.text()).slice(0, 1000) || "{}"); } catch { return erreur(400, "Données illisibles."); }
  const rue = String(d.rue || "");
  if (!/^[a-z0-9-]{1,60}$/.test(rue)) return erreur(400, "Rue inconnue.");
  if (d.conditions !== true) return erreur(400, "Acceptez les conditions : nom de rue payé en argent réel, non remboursable une fois affiché.");
  await preparer(env.DB);
  const recent = await env.DB.prepare("SELECT 1 AS n FROM jeu_achats WHERE membre_id = ? AND cree_le > ? LIMIT 1").bind(m.id, new Date(Date.now() - 15000).toISOString()).first();
  if (recent) return erreur(429, "Un paiement vient d’être lancé : patientez quelques secondes.");
  // le serveur du jeu decide : ce joueur doit-il payer cette rue, combien, et son nom est-il accepte ?
  const v = await dire(env, "/rue-verifier", { rue, membre: m.id }, m.id);
  const verdict = await v.json().catch(() => ({}));
  if (!v.ok) return erreur(502, "Le serveur du jeu ne répond pas. Réessayez.");
  if (!verdict.ok) return erreur(409, verdict.raison || "Vous ne pouvez pas payer cette rue pour le moment.");
  const montant = Math.floor(Number(verdict.montant));
  if (!Number.isInteger(montant) || montant < MONTANT_MINI) return erreur(409, "Montant invalide.");
  const reference = `cv-${crypto.randomUUID()}`;
  const origine = env.DOMAINE ? `https://${env.DOMAINE}` : new URL(request.url).origin;
  await env.DB.prepare("INSERT INTO jeu_achats (reference, membre_id, forfait, prix, credits, statut, cree_le, journal) VALUES (?, ?, ?, ?, 0, 'creation', ?, ?)")
    .bind(reference, m.id, `rue:${rue}`, montant, maintenant(), JSON.stringify([{ t: new Date().toISOString(), source: "creation", rue }])).run();
  try {
    const p = await creerPaiement(env, { reference, forfait: { id: "rue", nom: "Nom de rue", description: `Nom de rue « ${String(verdict.texte || "").slice(0, 40)} » (jeu)`, prix: montant }, email: m.email, origine });
    await env.DB.prepare("UPDATE jeu_achats SET statut = 'en_attente', fournisseur_id = ? WHERE reference = ?").bind(p.id, reference).run();
    const l = await dire(env, "/rue-lance", { rue, membre: m.id, reference }, m.id);
    if (!l.ok) {
      await env.DB.prepare("UPDATE jeu_achats SET statut = 'echoue' WHERE reference = ?").bind(reference).run();
      return erreur(409, "Votre enchère ne peut plus être payée (délai dépassé ?).");
    }
    return json(200, { ok: true, reference, url: p.url, montant });
  } catch (e) {
    console.error("rue-payer :", e?.message);
    await env.DB.prepare("UPDATE jeu_achats SET statut = 'echoue' WHERE reference = ?").bind(reference).run();
    return erreur(502, "Le paiement n’a pas pu démarrer. Réessayez plus tard.");
  }
}
