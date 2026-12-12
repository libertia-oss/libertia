// GET /api/auth/connexion : part vers la page de connexion Google (facultative : l'e-mail avec code suffit pour jouer).
import { cookie, estHttps, hasard, pageJeu, redirection } from "../../../lib/outils.js";
import { adresseConnexion, googleConfigure } from "../../../lib/google.js";

export async function onRequestGet({ request, env }) {
  if (!googleConfigure(env)) {
    return pageJeu(503, "Connexion Google indisponible", "Utilisez votre adresse e-mail : un code vous sera envoyé.", { href: "/jouer/", texte: "Retour" });
  }
  const origine = new URL(request.url).origin;
  const state = hasard(16);
  const nonce = hasard(16);
  const verifier = hasard(32);
  const adresse = await adresseConnexion(env, { redirectUri: `${origine}/api/auth/retour`, state, nonce, verifier });
  return redirection(adresse, [cookie("lib_oidc", `${state}.${nonce}.${verifier}`, { maxAge: 600, https: estHttps(request) })]);
}
