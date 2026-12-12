// GET /api/jeu/achat-simule?ref=... : la « page de paiement » du MODE SIMULATION (bancs d'essai, sur le PC uniquement :
// PAIEMENT_SIMULATION = "1" ET MODE_ESSAI = "1" ET adresse locale). Elle declenche la meme confirmation qu'un webhook.
import { preparer } from "../../../lib/base.js";
import { confirmerAchat } from "../../../lib/achats-jeu.js";
import { simulation } from "../../../lib/paiement-jeu.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!simulation(env) || !["127.0.0.1", "localhost"].includes(url.hostname)) return new Response("Introuvable", { status: 404 });
  await preparer(env.DB);
  const a = await confirmerAchat(env, String(url.searchParams.get("ref") || ""), "simulation");
  return Response.json({ ok: Boolean(a), achat: a && { reference: a.reference, statut: a.statut, credite: Boolean(a.credite_le) } });
}
