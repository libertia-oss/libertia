// Connexion « Continuer avec Google » (OpenID Connect) : l'etudiant tape son mot de passe chez Google,
// jamais chez nous ; Google renvoie un jeton signe qui prouve l'adresse e-mail.
// A la PREMIERE connexion, le site demande en plus le code du club (publie dans les groupes de classe) :
// c'est ce code, pas l'adresse, qui reserve l'inscription aux etudiants de l'ESATIC (voir /api/auth/code).
//
// Variables Cloudflare : GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (secret), CODE_INSCRIPTION (secret).
import { b64url, depuisB64url, sha256 } from "./outils.js";

const AUTORISATION = "https://accounts.google.com/o/oauth2/v2/auth";
const JETON = "https://oauth2.googleapis.com/token";
const CLES = "https://www.googleapis.com/oauth2/v3/certs";
const EMETTEURS = ["https://accounts.google.com", "accounts.google.com"];

export const googleConfigure = (env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

export async function adresseConnexion(env, { redirectUri, state, nonce, verifier }) {
  const p = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: b64url(await sha256(verifier)),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${AUTORISATION}?${p}`;
}

export async function echangerCode(env, { code, redirectUri, verifier }) {
  const r = await fetch(JETON, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.id_token) throw new Error(`jeton refusé par Google : ${d.error || r.status}`);
  return d.id_token;
}

// Verifie signature, emetteur, destinataire, dates, nonce et adresse verifiee.
// Renvoie { email, prenom, nom }.
export async function verifierJeton(env, jeton, nonce) {
  const [h, c, s] = String(jeton).split(".");
  const entete = JSON.parse(new TextDecoder().decode(depuisB64url(h)));
  const charge = JSON.parse(new TextDecoder().decode(depuisB64url(c)));
  if (entete.alg !== "RS256") throw new Error("algorithme inattendu");

  const cles = await fetch(CLES, { cf: { cacheTtl: 3600 } }).then((r) => r.json());
  const jwk = (cles.keys || []).find((k) => k.kid === entete.kid);
  if (!jwk) throw new Error("clé de signature inconnue");
  const cle = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valide = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cle, depuisB64url(s), new TextEncoder().encode(`${h}.${c}`));
  if (!valide) throw new Error("signature invalide");

  const t = Math.floor(Date.now() / 1000);
  if (!EMETTEURS.includes(charge.iss)) throw new Error("émetteur inattendu");
  if (charge.aud !== env.GOOGLE_CLIENT_ID) throw new Error("jeton destiné à une autre application");
  if (!charge.exp || charge.exp < t - 300 || (charge.iat && charge.iat > t + 300)) throw new Error("jeton expiré");
  if (charge.nonce !== nonce) throw new Error("nonce différent");
  if (charge.email_verified !== true && charge.email_verified !== "true") throw new Error("adresse e-mail non vérifiée par Google");
  return {
    email: String(charge.email || "").trim().toLowerCase(),
    prenom: String(charge.given_name || "").slice(0, 60),
    nom: String(charge.family_name || "").slice(0, 60),
  };
}

// Comparaison du code du club sans fuite par le temps de reponse (on compare deux empreintes).
export async function codeCorrect(saisi, attendu) {
  // Tolerant : on ignore la casse, les espaces et la ponctuation (tirets, points) — « sudo ci 2026 » = « SUDO-CI-2026 ».
  const propre = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]+/g, "");
  if (!propre(attendu)) return false;
  const [a, b] = await Promise.all([sha256(propre(saisi)), sha256(propre(attendu))]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x[i] ^ y[i];
  return difference === 0;
}
