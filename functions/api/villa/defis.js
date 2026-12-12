// GET /api/villa/defis?section=iot : les defis d'un atelier (sans les reponses), et ceux que j'ai resolus.
// POST { id, reponse } : je propose une reponse. 10 essais par defi et par jour (sinon on devinerait
// un nombre en essayant tout).
import { compter, maintenant } from "../../../lib/base.js";
import { erreur, json } from "../../../lib/outils.js";
import { sectionParSlug } from "../../../lib/regles.js";
import { visiteur } from "../../../lib/villa-site.js";
import { empreinte, normaliserReponse } from "../../../lib/villa.js";

const ESSAIS_PAR_JOUR = 10;

export async function onRequestGet({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  const section = sectionParSlug(new URL(request.url).searchParams.get("section") || "");
  if (!section) return erreur(404, "Atelier inconnu.");
  const r = await env.DB.prepare(
    `SELECT d.id, d.titre, d.enonce, d.indice, d.points, d.niveau,
            (SELECT COUNT(*) FROM villa_reponses v WHERE v.defi_id = d.id AND v.resolu_le IS NOT NULL) AS resolus,
            (SELECT resolu_le FROM villa_reponses v WHERE v.defi_id = d.id AND v.membre_id = ?) AS resolu_le
     FROM villa_defis d WHERE d.section = ? AND d.actif = 1
     ORDER BY d.points, d.id`,
  ).bind(m.id, section.slug).all();
  const defis = r.results.map((d) => ({ ...d, resolu: Boolean(d.resolu_le) }));
  return json(200, {
    ok: true,
    section: { slug: section.slug, nom: section.nom, couleur: section.couleur },
    defis,
    mes_points: defis.filter((d) => d.resolu).reduce((n, d) => n + d.points, 0),
  });
}

export async function onRequestPost({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  let d = {};
  try {
    d = await request.json();
  } catch {
    return erreur(400, "Données illisibles.");
  }
  const reponse = normaliserReponse(String(d.reponse || "").slice(0, 200));
  if (!reponse) return erreur(400, "Écrivez une réponse.");
  const defi = await env.DB.prepare("SELECT id, section, points, reponses FROM villa_defis WHERE id = ? AND actif = 1").bind(Number(d.id) || 0).first();
  if (!defi) return erreur(404, "Défi introuvable.");
  const deja = await env.DB.prepare("SELECT resolu_le FROM villa_reponses WHERE defi_id = ? AND membre_id = ?").bind(defi.id, m.id).first();
  if (deja && deja.resolu_le) return json(200, { ok: true, juste: true, deja: true, message: "Vous avez déjà résolu ce défi." });
  if (!(await compter(env.DB, `defi:${defi.id}:${m.id}`, ESSAIS_PAR_JOUR))) {
    return erreur(429, `${ESSAIS_PAR_JOUR} essais par jour sur ce défi : revenez demain, ou demandez un coup de main dans la villa.`);
  }
  const juste = defi.reponses.split("|").includes(await empreinte(reponse));
  const t = maintenant();
  await env.DB.prepare(
    `INSERT INTO villa_reponses (defi_id, membre_id, essais, resolu_le) VALUES (?, ?, 1, ?)
     ON CONFLICT(defi_id, membre_id) DO UPDATE SET essais = essais + 1, resolu_le = COALESCE(resolu_le, excluded.resolu_le)`,
  ).bind(defi.id, m.id, juste ? t : null).run();
  return json(200, {
    ok: true,
    juste,
    points: juste ? defi.points : 0,
    message: juste ? `Bravo ! +${defi.points} points.` : "Ce n’est pas ça. Relisez l’énoncé, l’indice peut aider.",
  });
}
