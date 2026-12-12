// Droits dans l'espace d'une section, et petits outils communs aux fonctions /api/sections/...
//
// admin     : bureau du club (ADMIN_EMAILS) — tous les droits, dans toutes les sections ;
// president : nomme par le bureau du club (table equipes) — gere en plus l'equipe de sa section ;
// bureau    : membre de l'equipe de la section — candidatures, annonces, programme, demandes ;
// membre    : candidature acceptee (ou membre de l'equipe) — lit les annonces, ecrit au bureau ;
// connecte  : tout etudiant de l'ESATIC connecte — voit la section et peut candidater.
import { erreur, origineAutorisee } from "./outils.js";
import { sectionParSlug } from "./regles.js";
import { membreConnecte } from "./session.js";

const RANG = { connecte: 0, membre: 1, bureau: 2, president: 3 };

export async function droitsSection(env, m, section) {
  const [equipe, candidature] = await env.DB.batch([
    env.DB.prepare("SELECT role, fonction FROM equipes WHERE section = ? AND email = ?").bind(section.slug, m.email),
    env.DB.prepare(
      "SELECT id, statut, niveau_estime, niveau_retenu, points, points_max, cree_le FROM candidatures WHERE membre_id = ? AND section = ?",
    ).bind(m.id, section.slug),
  ]);
  const e = equipe.results[0] || null;
  const admin = m.role === "admin";
  let sections = [];
  try {
    sections = JSON.parse(m.sections || "[]");
  } catch {
    sections = [];
  }
  const president = admin || e?.role === "president";
  const bureau = president || Boolean(e);
  const membre = bureau || sections.includes(section.nom);
  return {
    niveau: president ? "president" : bureau ? "bureau" : membre ? "membre" : "connecte",
    admin,
    president,
    bureau,
    membre,
    equipe: e ? { role: e.role, fonction: e.fonction || "" } : null,
    candidature: candidature.results[0] || null,
  };
}

// Point d'entree commun : section connue, membre connecte, droits suffisants, origine verifiee pour un envoi.
export async function acces(request, env, params, exigence = "connecte") {
  const section = sectionParSlug(String(params.slug || ""));
  if (!section) return { refus: erreur(404, "Section inconnue.") };
  if (request.method !== "GET" && request.method !== "HEAD" && !origineAutorisee(request)) {
    return { refus: erreur(403, "Origine refusée.") };
  }
  const m = await membreConnecte(request, env);
  if (!m) return { refus: erreur(401, "Connectez-vous avec votre compte ESATIC.", { connexion: "/api/auth/connexion" }) };
  const d = await droitsSection(env, m, section);
  if (RANG[d.niveau] < RANG[exigence]) {
    const messages = {
      membre: "Réservé aux membres de la section.",
      bureau: "Réservé au bureau de la section.",
      president: "Réservé au président de la section et au bureau du club.",
    };
    return { refus: erreur(403, messages[exigence] || "Accès refusé.") };
  }
  return { m, section, d };
}

export async function lireCorps(request, max = 20000) {
  const texte = await request.text();
  if (texte.length > max) throw new Error("trop long");
  return JSON.parse(texte || "{}");
}

// Adresses des membres d'une section (candidature acceptee) et de son equipe, sans doublon.
export async function adressesSection(env, section) {
  const r = await env.DB.prepare(
    `SELECT email FROM membres WHERE sections LIKE ?
     UNION SELECT email FROM equipes WHERE section = ?`,
  ).bind(`%${JSON.stringify(section.nom)}%`, section.slug).all();
  return [...new Set(r.results.map((x) => String(x.email).toLowerCase()))];
}

// Cellule CSV sure : une valeur commencant par = + - @ serait executee comme formule par Excel.
export function celluleCSV(v) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export function reponseCSV(nom, lignes) {
  return new Response("﻿" + lignes.map((l) => l.map(celluleCSV).join(";")).join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${nom.replace(/[^\w.-]+/g, "-")}"`,
      "cache-control": "no-store",
    },
  });
}
