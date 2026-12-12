// Sessions des membres : un cookie aleatoire cote navigateur, seulement son empreinte dans la base
// (une copie de la base ne permettrait pas de se faire passer pour un membre).

import { cookie, hasard, hexa, lireCookies, sha256 } from "./outils.js";
import { maintenant, preparer } from "./base.js";
import { estAdmin } from "./regles.js";

// Les cookies portent un prefixe reglable (variable PREFIXE_COOKIE) : « ci » sur le site du club (inchange), « libertia » sur le jeu.
const prefixe = (env) => String(env?.PREFIXE_COOKIE || "ci").replace(/[^a-z]/gi, "").slice(0, 12) || "ci";
const nomSession = (env) => `${prefixe(env)}_session`;
const DUREE_JOURS = 30;

const empreinte = async (id) => hexa(await sha256(id));

export async function membreConnecte(request, env) {
  const id = lireCookies(request)[nomSession(env)];
  if (!id || !/^[0-9a-f]{64}$/.test(id) || !env.DB) return null;
  await preparer(env.DB);
  const m = await env.DB.prepare(
    "SELECT m.* FROM sessions s JOIN membres m ON m.id = s.membre_id WHERE s.id = ? AND s.expire_le > ?",
  ).bind(await empreinte(id), maintenant()).first();
  if (!m) return null;
  // ⚠️ Le bureau du club est TOUJOURS la liste ADMIN_EMAILS du moment : une adresse retiree de la liste
  // perd ses droits tout de suite, sans attendre une reconnexion (la colonne « role » n'est qu'une copie).
  const role = estAdmin(m.email, env) ? "admin" : "membre";
  if (role !== m.role) {
    await env.DB.prepare("UPDATE membres SET role = ? WHERE id = ?").bind(role, m.id).run();
  }
  return { ...m, role };
}

// Cree (ou retrouve) le membre, ouvre une session, renvoie l'en-tete Set-Cookie.
export async function connecter(env, email, https) {
  await preparer(env.DB);
  const t = maintenant();
  const role = estAdmin(email, env) ? "admin" : "membre";
  await env.DB.prepare(
    `INSERT INTO membres (email, role, cree_le, maj_le, derniere_connexion) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET derniere_connexion = excluded.derniere_connexion,
       role = excluded.role`,
  ).bind(email, role, t, t, t).run();
  const membre = await env.DB.prepare("SELECT id FROM membres WHERE email = ?").bind(email).first();
  const id = hasard(32);
  const fin = new Date(Date.now() + DUREE_JOURS * 86400 * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expire_le < ?").bind(t),
    env.DB.prepare("INSERT INTO sessions (id, membre_id, cree_le, expire_le) VALUES (?, ?, ?, ?)").bind(await empreinte(id), membre.id, t, fin),
  ]);
  return cookie(nomSession(env), id, { maxAge: DUREE_JOURS * 86400, https });
}

// ---------- premiere connexion : en attente du code du club ----------
const nomInscription = (env) => `${prefixe(env)}_inscription`;
const INSCRIPTION_MINUTES = 15;

export const membreExiste = async (env, email) => {
  await preparer(env.DB);
  return Boolean(await env.DB.prepare("SELECT id FROM membres WHERE email = ?").bind(email).first());
};

// Garde l'identite verifiee par Google le temps de saisir le code ; renvoie l'en-tete Set-Cookie.
export async function ouvrirInscription(env, { email, prenom, nom }, https) {
  await preparer(env.DB);
  const t = maintenant();
  const jeton = hasard(32);
  const fin = new Date(Date.now() + INSCRIPTION_MINUTES * 60 * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM inscriptions WHERE expire_le < ? OR email = ?").bind(t, email),
    env.DB.prepare("INSERT INTO inscriptions (id, email, prenom, nom, cree_le, expire_le) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(await empreinte(jeton), email, prenom || null, nom || null, t, fin),
  ]);
  return cookie(nomInscription(env), jeton, { maxAge: INSCRIPTION_MINUTES * 60, https });
}

export async function lireInscription(request, env) {
  const jeton = lireCookies(request)[nomInscription(env)];
  if (!jeton || !/^[0-9a-f]{64}$/.test(jeton) || !env.DB) return null;
  await preparer(env.DB);
  const id = await empreinte(jeton);
  const r = await env.DB.prepare("SELECT * FROM inscriptions WHERE id = ? AND expire_le > ?").bind(id, maintenant()).first();
  return r ? { ...r, id } : null;
}

export const fermerInscription = async (env, id, https) => {
  if (id) await env.DB.prepare("DELETE FROM inscriptions WHERE id = ?").bind(id).run();
  return cookie(nomInscription(env), "", { maxAge: 0, https });
};

export async function deconnecter(request, env, https) {
  const id = lireCookies(request)[nomSession(env)];
  if (id && env.DB) {
    await preparer(env.DB);
    await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await empreinte(id)).run();
  }
  return cookie(nomSession(env), "", { maxAge: 0, https });
}
