// POST /api/auth/deconnexion : ferme la session de jeu.
import { estHttps, json, origineAutorisee, erreur } from "../../../lib/outils.js";
import { deconnecter } from "../../../lib/session.js";

export async function onRequestPost({ request, env }) {
  if (!origineAutorisee(request)) return erreur(403, "Origine refusée.");
  const c = await deconnecter(request, env, estHttps(request));
  return json(200, { ok: true }, { "set-cookie": c });
}
