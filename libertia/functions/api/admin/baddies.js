// Les demandes d'acces a l'espace Baddies, lues par l'administrateur principal SEUL (premiere adresse d'ADMIN_EMAILS).
// GET  /api/admin/baddies            : les demandes (sans les photos).
// GET  /api/admin/baddies?photo=ID   : la photo d'une demande (jamais mise en cache).
// POST /api/admin/baddies { id, decision: "accepter" | "refuser" | "retirer" | "effacer" }
//   refuser : la photo et le numero sont effaces ; retirer : l'acces est repris ; effacer : la demande disparait.
import { maintenant, preparer } from "../../../lib/base.js";
import { erreur, json, origineAutorisee } from "../../../lib/outils.js";
import { estPresident } from "../../../lib/regles.js";
import { membreConnecte } from "../../../lib/session.js";

async function president(request, env) {
  const m = await membreConnecte(request, env);
  if (!m) return [null, erreur(401, "Connectez-vous.")];
  if (!estPresident(m.email, env)) return [null, erreur(403, "Réservé à l’administrateur principal.")];
  await preparer(env.DB);
  return [m, null];
}

export async function onRequestGet({ request, env }) {
  const [, refus] = await president(request, env);
  if (refus) return refus;
  const id = Number(new URL(request.url).searchParams.get("photo"));
  if (id) {
    const p = await env.DB.prepare("SELECT photo, photo_type FROM villa_baddies WHERE membre_id = ?").bind(id).first();
    if (!p?.photo) return erreur(404, "Pas de photo.");
    // D1 rend un BLOB sous forme de tableau d'octets (ou d'ArrayBuffer selon la version)
    const octets = p.photo instanceof ArrayBuffer ? new Uint8Array(p.photo) : Uint8Array.from(p.photo);
    return new Response(octets, { headers: { "Content-Type": p.photo_type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  }
  const r = await env.DB.prepare(
    `SELECT b.membre_id AS id, b.classe, b.telephone, b.statut, b.demande_le, b.traite_le, b.photo IS NOT NULL AS a_photo,
            m.nom, m.prenom, m.email
     FROM villa_baddies b JOIN membres m ON m.id = b.membre_id
     ORDER BY CASE b.statut WHEN 'en attente' THEN 0 WHEN 'acceptee' THEN 1 ELSE 2 END, b.demande_le DESC`,
  ).all();
  return json(200, { ok: true, demandes: r.results.map((d) => ({ ...d, a_photo: Boolean(d.a_photo) })) }, { "Cache-Control": "private, no-store" });
}

export async function onRequestPost({ request, env }) {
  if (!origineAutorisee(request)) return erreur(403, "Origine refusée.");
  const [, refus] = await president(request, env);
  if (refus) return refus;
  let d = {};
  try {
    d = await request.json();
  } catch {
    return erreur(400, "Données illisibles.");
  }
  const id = Number(d.id);
  if (!Number.isInteger(id)) return erreur(400, "Demande inconnue.");
  const t = maintenant();
  const requetes = {
    accepter: ["UPDATE villa_baddies SET statut = 'acceptee', traite_le = ? WHERE membre_id = ?", [t, id]],
    refuser: ["UPDATE villa_baddies SET statut = 'refusee', photo = NULL, photo_type = NULL, telephone = NULL, traite_le = ? WHERE membre_id = ?", [t, id]],
    retirer: ["UPDATE villa_baddies SET statut = 'retiree', traite_le = ? WHERE membre_id = ?", [t, id]],
    effacer: ["DELETE FROM villa_baddies WHERE membre_id = ?", [id]],
  };
  const q = requetes[d.decision];
  if (!q) return erreur(400, "Décision inconnue.");
  const r = await env.DB.prepare(q[0]).bind(...q[1]).run();
  if (!r.meta.changes) return erreur(404, "Demande introuvable.");
  const messages = { accepter: "Accès accepté : elle entre dans l’espace Baddies à sa prochaine arrivée dans la villa.", refuser: "Demande refusée : sa photo et son numéro sont effacés.", retirer: "Accès retiré.", effacer: "Demande effacée." };
  return json(200, { ok: true, message: messages[d.decision] });
}
