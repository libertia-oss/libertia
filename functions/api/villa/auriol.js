// GET  /api/villa/auriol : les textes de l'espace du Fondateur que l'administrateur ecrit lui-meme (sa vision).
// POST /api/villa/auriol { vision } : le president (admin) publie sa vision. Personne d'autre.
import { maintenant, preparer } from "../../../lib/base.js";
import { erreur, json } from "../../../lib/outils.js";
import { visiteur } from "../../../lib/villa-site.js";

const nettoyer = (t) => String(t || "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").replace(/[ \t]+/g, " ").trim().slice(0, 900);

export async function onRequestGet({ request, env }) {
  const { refus } = await visiteur(request, env);
  if (refus) return refus;
  await preparer(env.DB);
  const r = await env.DB.prepare("SELECT valeur, maj_le FROM villa_textes WHERE cle = 'vision'").first();
  return json(200, { ok: true, vision: r ? r.valeur : null, maj_le: r ? r.maj_le : null });
}

export async function onRequestPost({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  if (m.role !== "admin") return erreur(403, "Seul le président écrit ici.");
  let d = {};
  try {
    d = await request.json();
  } catch {
    return erreur(400, "Données illisibles.");
  }
  const vision = nettoyer(d.vision);
  await preparer(env.DB);
  if (!vision) {
    await env.DB.prepare("DELETE FROM villa_textes WHERE cle = 'vision'").run();
    return json(200, { ok: true, vision: null });
  }
  await env.DB.prepare(`INSERT INTO villa_textes (cle, valeur, maj_le) VALUES ('vision', ?, ?)
    ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur, maj_le = excluded.maj_le`).bind(vision, maintenant()).run();
  return json(200, { ok: true, vision });
}
