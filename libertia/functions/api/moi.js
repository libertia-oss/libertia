// GET /api/moi : suis-je deja connecte au jeu (avec un pseudo) ? La page d'entree s'en sert pour passer directement au jeu.
// Ne rend rien d'autre que le pseudo : pas de fiche, pas de niveau, pas d'adresse.
import { erreur, json } from "../../lib/outils.js";
import { profilJeuComplet } from "../../lib/regles.js";
import { nomCourt } from "../../lib/villa-site.js";
import { membreConnecte } from "../../lib/session.js";

export async function onRequestGet({ request, env }) {
  const m = await membreConnecte(request, env);
  if (!m || !profilJeuComplet(m)) return erreur(401, "Pas connecté.", { connexion: "/jouer/" });
  return json(200, { ok: true, pseudo: nomCourt(m) });
}
