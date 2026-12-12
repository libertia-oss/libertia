// POST /api/jeu/pub-payer { genre, jours, texte, emoji, couleur, ville, conditions } : un joueur paie une ANNONCE PUBLICITAIRE en vrai argent
// (ecran geant en ville ou banniere du telephone), par le circuit d'achat existant (lib/achats-jeu.js, lib/paiement-jeu.js), sur le modele de rue-payer.js.
// Rien n'est decide ici : le serveur de la villa verifie la demande (emplacement, duree, texte modere, place libre) et fixe le prix en FCFA
// (catalogue de lib/jeux/publicite.js) ; le navigateur n'envoie jamais de montant. L'annonce n'est mise en ligne qu'apres confirmation
// serveur-a-serveur du paiement (webhook signe + relecture chez le prestataire) ; entre-temps l'emplacement est reserve 30 minutes.
import { maintenant, preparer } from "../../../lib/base.js";
import { dire } from "../../../lib/achats-jeu.js";
import { villeValide } from "../../../lib/jeux/villes.js";
import { PRIX_FCFA } from "../../../lib/jeux/publicite.js";
import { erreur, json } from "../../../lib/outils.js";
import { achatsActifs, configure, creerPaiement, MONTANT_MINI, simulation } from "../../../lib/paiement-jeu.js";
import { nomCourt, visiteur } from "../../../lib/villa-site.js";

// GET : le catalogue des prix (le joueur voit ce qu'il paiera)
export async function onRequestGet({ request, env }) {
  const { refus } = await visiteur(request, env);
  if (refus) return refus;
  return json(200, { ok: true, prix: PRIX_FCFA, ouverts: achatsActifs(env) && (configure(env) || simulation(env)) });
}

export async function onRequestPost({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  if (!achatsActifs(env)) return erreur(503, "Les achats sont fermés pour le moment.");
  if (!configure(env) && !simulation(env)) return erreur(503, "Le paiement n’est pas encore configuré.");
  if (!env.VILLA) return erreur(503, "Le serveur du jeu est injoignable.");
  let d;
  try { d = JSON.parse((await request.text()).slice(0, 2000) || "{}"); } catch { return erreur(400, "Données illisibles."); }
  if (d.conditions !== true) return erreur(400, "Acceptez les conditions : annonce payée en argent réel, non remboursable une fois en ligne.");
  const ville = villeValide(d.ville) || "afrique";
  await preparer(env.DB);
  const recent = await env.DB.prepare("SELECT 1 AS n FROM jeu_achats WHERE membre_id = ? AND cree_le > ? LIMIT 1").bind(m.id, new Date(Date.now() - 15000).toISOString()).first();
  if (recent) return erreur(429, "Un paiement vient d’être lancé : patientez quelques secondes.");
  // le serveur du jeu decide : emplacement, duree, texte, place libre, prix. Seuls ces champs sont transmis (jamais un montant).
  const demande = { genre: d.genre, jours: d.jours, texte: d.texte, emoji: d.emoji, couleur: d.couleur };
  const v = await dire(env, "/pub-verifier", { ...demande, membre: m.id }, m.id, ville);
  const verdict = await v.json().catch(() => ({}));
  if (!v.ok) return erreur(502, "Le serveur du jeu ne répond pas. Réessayez.");
  if (!verdict.ok) return erreur(409, verdict.raison || "Cette annonce n’est pas possible pour le moment.");
  const montant = Math.floor(Number(verdict.montant));
  if (!Number.isInteger(montant) || montant < MONTANT_MINI) return erreur(409, "Montant invalide.");
  const reference = `cv-${crypto.randomUUID()}`;
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const origine = env.DOMAINE ? `https://${env.DOMAINE}` : new URL(request.url).origin;
  await env.DB.prepare("INSERT INTO jeu_achats (reference, membre_id, forfait, prix, credits, statut, cree_le, journal) VALUES (?, ?, ?, ?, 0, 'creation', ?, ?)")
    .bind(reference, m.id, `pub:${id}`, montant, maintenant(), JSON.stringify([{ t: new Date().toISOString(), source: "creation", pub: id, ville }])).run();
  try {
    const p = await creerPaiement(env, { reference, forfait: { id: "pub", nom: "Publicité", description: `Annonce « ${String(verdict.texte || "").slice(0, 40)} » ${verdict.jours} j (jeu)`, prix: montant }, email: m.email, origine });
    await env.DB.prepare("UPDATE jeu_achats SET statut = 'en_attente', fournisseur_id = ? WHERE reference = ?").bind(p.id, reference).run();
    const l = await dire(env, "/pub-lance", { ...demande, membre: m.id, reference, id, nom: nomCourt(m) }, m.id, ville);
    if (!l.ok) {
      await env.DB.prepare("UPDATE jeu_achats SET statut = 'echoue' WHERE reference = ?").bind(reference).run();
      const r = await l.json().catch(() => ({}));
      return erreur(409, r.raison || "L’emplacement vient d’être pris. Réessayez.");
    }
    return json(200, { ok: true, reference, url: p.url, montant });
  } catch (e) {
    console.error("pub-payer :", e?.message);
    await env.DB.prepare("UPDATE jeu_achats SET statut = 'echoue' WHERE reference = ?").bind(reference).run();
    return erreur(502, "Le paiement n’a pas pu démarrer. Réessayez plus tard.");
  }
}
