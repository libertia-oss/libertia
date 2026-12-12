// GET /api/auth/retour : Google revient ici. Compte connu avec pseudo : direction le jeu. Sinon : choix du pseudo (/jouer/).
import { cookie, estHttps, lireCookies, pageJeu, redirection } from "../../../lib/outils.js";
import { echangerCode, verifierJeton } from "../../../lib/google.js";
import { emailValide, profilJeuComplet } from "../../../lib/regles.js";
import { connecter, ouvrirInscription } from "../../../lib/session.js";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const https = estHttps(request);
  const effacer = cookie("lib_oidc", "", { maxAge: 0, https });
  const retour = { href: "/jouer/", texte: "Réessayer" };

  if (url.searchParams.get("error")) return pageJeu(400, "Connexion annulée", "La connexion Google n’a pas abouti. Vous pouvez réessayer.", retour, { "set-cookie": effacer });
  const [state, nonce, verifier] = (lireCookies(request).lib_oidc || "").split(".");
  if (!state || state !== url.searchParams.get("state") || !url.searchParams.get("code")) {
    return pageJeu(400, "Lien expiré", "La tentative de connexion a expiré (plus de 10 minutes) ou vient d’un autre onglet. Recommencez.", retour, { "set-cookie": effacer });
  }
  let identite;
  try {
    const jeton = await echangerCode(env, { code: url.searchParams.get("code"), redirectUri: `${url.origin}/api/auth/retour`, verifier });
    identite = await verifierJeton(env, jeton, nonce);
  } catch (e) {
    console.error("connexion Google refusée :", e.message);
    return pageJeu(403, "Connexion refusée", "Ce compte Google n’a pas pu être vérifié.", retour, { "set-cookie": effacer });
  }
  if (!emailValide(identite.email)) return pageJeu(403, "Adresse refusée", "Google n’a pas fourni d’adresse e-mail utilisable.", retour, { "set-cookie": effacer });

  const existant = await env.DB.prepare("SELECT * FROM membres WHERE email = ?").bind(identite.email).first();
  if (existant && profilJeuComplet(existant)) return redirection("/villa/", [effacer, await connecter(env, identite.email, https)]);
  return redirection("/jouer/", [effacer, await ouvrirInscription(env, identite, https)]);
}
