// POST /api/jeu/webhook-geniuspay : le prestataire de paiement (GeniusPay) previent qu'un paiement a change d'etat.
// Adresse a declarer chez GeniusPay : https://<DOMAINE>/api/jeu/webhook-geniuspay
// 1) la signature doit etre bonne (HMAC SHA-256 avec GENIUSPAY_WEBHOOK_SECRET : voir verifierSignature) ;
// 2) on ne croit pas le contenu : on relit l'etat du paiement aupres du prestataire (confirmerAchat) avant de crediter ;
// 3) idempotence : un meme webhook recu dix fois ne credite qu'une fois.
import { preparer } from "../../../lib/base.js";
import { confirmerAchat, journaliser } from "../../../lib/achats-jeu.js";
import { verifierSignature } from "../../../lib/paiement-jeu.js";

const texte = (v) => (typeof v === "string" || typeof v === "number" ? String(v).slice(0, 120) : "");

export async function onRequestPost({ request, env }) {
  const brut = (await request.text()).slice(0, 20000);
  if (!(await verifierSignature(env, request, brut))) return new Response("signature invalide", { status: 401 });
  let d;
  try { d = JSON.parse(brut || "{}"); } catch { return new Response("illisible", { status: 400 }); }
  const p = d && typeof d.data === "object" && d.data ? d.data : d || {};
  // on retrouve l'achat par NOTRE reference (metadata) ou par la reference GeniusPay ; le contenu n'est qu'un signal
  const candidats = [p.metadata?.reference, p.external_reference, p.reference].map(texte).filter(Boolean);
  if (!candidats.length) return new Response("ok", { status: 200 });
  await preparer(env.DB);
  let achat = null;
  for (const c of candidats) {
    achat = await env.DB.prepare("SELECT reference, statut, credite_le FROM jeu_achats WHERE reference = ? OR fournisseur_id = ?").bind(c, c).first();
    if (achat) break;
  }
  if (!achat) return new Response("ok", { status: 200 });   // pas un achat du jeu : rien a faire
  await journaliser(env, achat.reference, { source: "webhook", evenement: texte(d.event || d.type || p.status) });
  const fin = await confirmerAchat(env, achat.reference, "webhook");
  // paye mais pas encore credite (serveur de la villa injoignable) : on repond une erreur pour que le prestataire reessaie
  if (fin && fin.statut === "paye" && !fin.credite_le) return new Response("credit en attente", { status: 503 });
  return new Response("ok", { status: 200 });
}
