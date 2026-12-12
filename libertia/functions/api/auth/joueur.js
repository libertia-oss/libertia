// GET  /api/auth/joueur : une inscription est-elle en cours (adresse deja verifiee) ?
// POST /api/auth/joueur { pseudo, conditions, age } : apres la verification de l'adresse (Google ou code par e-mail), cree le
//      compte de joueur de Libertia : un pseudo, rien d'autre. Un compte existant (meme adresse) garde son argent et ses biens.
// Ouvert a tout le monde, sauf si INSCRIPTION_JOUEURS = "0" (variable Cloudflare). Pas de limite de nombre : le jeu
// repartit les joueurs entre plusieurs salles (voir functions/api/villa/entrer.js).
// Garde-fous : identite deja verifiee (cookie d'inscription de 15 minutes), 10 comptes par jour et par adresse IP.
import { compter, maintenant } from "../../../lib/base.js";
import { erreur, estHttps, json, origineAutorisee } from "../../../lib/outils.js";
import { profilComplet, pseudoValide } from "../../../lib/regles.js";
import { connecter, fermerInscription, lireInscription } from "../../../lib/session.js";

const ouvertes = (env) => String(env.INSCRIPTION_JOUEURS ?? "1") !== "0";

export async function onRequestGet({ request, env }) {
  const attente = await lireInscription(request, env);
  if (!attente) return erreur(404, "Aucune inscription en cours : connectez-vous d’abord.", { connexion: "/api/auth/connexion" });
  return json(200, { ok: true, email: attente.email, ouvertes: ouvertes(env) });
}

export async function onRequestPost({ request, env }) {
  if (!origineAutorisee(request)) return erreur(403, "Origine refusée.");
  if (!ouvertes(env)) return erreur(503, "Les inscriptions des joueurs sont fermées pour le moment.");
  const https = estHttps(request);
  const attente = await lireInscription(request, env);
  if (!attente) return erreur(401, "La tentative d’inscription a expiré (15 minutes). Reconnectez-vous.", { connexion: "/api/auth/connexion" });
  let d;
  try {
    d = JSON.parse((await request.text()).slice(0, 2000) || "{}");
  } catch {
    return erreur(400, "Données illisibles.");
  }
  const pseudo = pseudoValide(d.pseudo);
  if (!pseudo) return erreur(400, "Pseudo : de 2 à 20 caractères (lettres, chiffres, espace, point, tiret).");
  if (d.conditions !== true) return erreur(400, "Acceptez les conditions d’utilisation pour créer votre compte.");
  if (d.age === false) return erreur(400, "Le jeu est réservé aux personnes de 13 ans et plus.");
  // un pseudo = une seule personne (sans tenir compte des majuscules) ; le compte de cette adresse ne se bloque pas lui-même
  const pris = await env.DB.prepare("SELECT 1 FROM membres WHERE lower(prenom) = lower(?) AND email != ?").bind(pseudo, attente.email).first();
  if (pris) return erreur(409, "Ce pseudo est déjà pris. Essayez-en un autre (ajoutez un chiffre, par exemple).");
  const ip = request.headers.get("cf-connecting-ip") || "local";
  // (les bancs d'essai creent des dizaines de joueurs : la limite saute, mais seulement en essai local, comme /api/auth/essai)
  const essaiLocal = env.MODE_ESSAI === "1" && ["127.0.0.1", "localhost"].includes(new URL(request.url).hostname);
  if (!essaiLocal && !(await compter(env.DB, `joueur-ip:${ip}`, 10))) return erreur(429, "Trop de comptes créés aujourd’hui depuis cette connexion. Réessayez demain.");

  const session = await connecter(env, attente.email, https);
  // Le pseudo devient le nom affiche dans le jeu. Un ancien membre du club dont la fiche est complete garde son nom
  // (il joue deja : on ne change pas ce que ses amis connaissent) ; tous les autres deviennent « joueur ».
  const actuel = await env.DB.prepare("SELECT * FROM membres WHERE email = ?").bind(attente.email).first();
  if (!profilComplet(actuel)) {
    await env.DB.prepare("UPDATE membres SET type = 'joueur', prenom = ?, nom = NULL, maj_le = ? WHERE email = ?").bind(pseudo, maintenant(), attente.email).run();
  }
  const h = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  h.append("set-cookie", session);
  h.append("set-cookie", await fermerInscription(env, attente.id, https));
  return new Response(JSON.stringify({ ok: true, message: `Bienvenue, ${pseudo} !`, redirection: "/villa/" }), { status: 200, headers: h });
}
