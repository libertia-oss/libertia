// GET /api/villa/entrer (WebSocket) : la porte de la villa.
// La session est verifiee ICI ; le serveur de la villa (Durable Object, sans adresse publique) recoit
// l'identite du visiteur dans l'en-tete X-Villa-Membre et ne peut etre joint par aucun autre chemin.
import { erreur } from "../../../lib/outils.js";
import { estPresident } from "../../../lib/regles.js";
import { avatarDe, nomCourt, sectionDe, visiteur } from "../../../lib/villa-site.js";
import { nomSalle, salleDe } from "../../../lib/salles.js";
import { villeValide, VILLE_PAR_DEFAUT } from "../../../lib/jeux/villes.js";

export async function onRequestGet({ request, env }) {
  if (request.headers.get("Upgrade") !== "websocket") return erreur(426, "Connexion WebSocket attendue.");
  // Un WebSocket ouvert depuis un autre site emporterait le cookie : l'origine doit etre la notre.
  if (request.headers.get("Origin") !== new URL(request.url).origin) return erreur(403, "Origine refusée.");
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  if (!env.VILLA) return erreur(503, "La villa n’est pas encore ouverte.");
  // Le salon VIP : ceux qui ont resolu les trois enigmes (la table peut ne pas exister encore).
  let vip = false;
  try {
    vip = Boolean(await env.DB.prepare("SELECT 1 FROM villa_vip WHERE membre_id = ?").bind(m.id).first());
  } catch {
    vip = false;
  }
  // L'espace Baddies : une demande acceptee par le president (lui seul y entre aussi, pour veiller sur l'espace).
  let baddies = estPresident(m.email, env);
  if (!baddies) {
    try {
      baddies = Boolean(await env.DB.prepare("SELECT 1 FROM villa_baddies WHERE membre_id = ? AND statut = 'acceptee'").bind(m.id).first());
    } catch {
      baddies = false;
    }
  }
  const infos = {
    id: m.id,
    nom: nomCourt(m),
    couleur: m.couleur || "#2D9CF6",
    section: sectionDe(m),
    niveau: m.niveau || "",            // (ancienne fiche du club, gardee pour les comptes existants : le serveur de jeu en tire le clan, ou en donne un)
    avatar: avatarDe(m),
    role: m.role === "admin" ? "admin" : "membre",
    vip,
    baddies,
  };
  const entetes = new Headers(request.headers);
  entetes.set("X-Villa-Membre", encodeURIComponent(JSON.stringify(infos)));
  entetes.delete("Cookie"); // le serveur de la villa n'a pas besoin de la session
  // la ville choisie (menu ou vol) : une salle par ville ; sans choix (ou choix inconnu) : Soléra, la ville d'origine
  const url = new URL(request.url);
  const ville = villeValide(url.searchParams.get("ville")) || VILLE_PAR_DEFAUT;
  entetes.set("X-Villa-Ville", ville);
  const salle = await salleDe(env, m, url);
  entetes.set("X-Villa-Salle", String(salle));       // (la salle : pour que la vie suive le joueur d'une ville a l'autre)
  const villa = env.VILLA.get(env.VILLA.idFromName(nomSalle(salle, ville)));
  return villa.fetch(new Request("https://villa.interne/entrer", { headers: entetes }));
}
