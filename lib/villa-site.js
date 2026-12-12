// Outils des fonctions /api/villa/... (cote site seulement).
import { erreur, origineAutorisee } from "./outils.js";
import { adoucir, profilJeuComplet, SECTIONS_INFO } from "./regles.js";
import { membreConnecte } from "./session.js";
import { avatarPropre } from "./villa.js";

// Dans la villa, on se presente par son prenom et l'initiale de son nom : « Awa K. ».
export function nomCourt(m) {
  const prenom = adoucir(m.prenom) || "Membre";
  const nom = String(m.nom || "").trim();
  return nom ? `${prenom} ${nom[0].toUpperCase()}.` : prenom;
}

export function sectionDe(m) {
  let sections = [];
  try {
    sections = JSON.parse(m.sections || "[]");
  } catch {
    sections = [];
  }
  const s = SECTIONS_INFO.find((x) => sections.includes(x.nom));
  return s ? s.slug : null;
}

export function avatarDe(m) {
  let a = null;
  try {
    a = JSON.parse(m.avatar || "null");
  } catch {
    a = null;
  }
  return avatarPropre(a, m.couleur, m.id);
}

// Membre connecte, fiche remplie, origine verifiee pour un envoi.
export async function visiteur(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD" && !origineAutorisee(request)) return { refus: erreur(403, "Origine refusée.") };
  const m = await membreConnecte(request, env);
  if (!m) return { refus: erreur(401, "Connectez-vous pour entrer dans la villa.") };
  // Periode d'essai : seuls les administrateurs (ADMIN_EMAILS) entrent, jusqu'a VILLA_OUVERTE = "1".
  if (String(env.VILLA_OUVERTE || "") !== "1" && m.role !== "admin") return { refus: erreur(403, "Libertia ouvre bientôt : seuls les testeurs entrent en ce moment.") };
  if (!profilJeuComplet(m)) return { refus: erreur(403, "Choisissez d’abord votre pseudo de joueur sur la page d’entrée : le jeu est réservé aux inscrits.") };
  return { m };
}
