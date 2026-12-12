// GET /api/villa/avatar : mon avatar (et ce que je peux choisir). POST : l'enregistrer.
import { maintenant } from "../../../lib/base.js";
import { json } from "../../../lib/outils.js";
import { avatarDe, nomCourt, sectionDe, visiteur } from "../../../lib/villa-site.js";
import { avatarPropre, CHOIX_AVATAR } from "../../../lib/villa.js";
import { clanPour } from "../../../lib/jeux/vie.js";

export async function onRequestGet({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  return json(200, {
    ok: true,
    moi: { id: m.id, nom: nomCourt(m), couleur: m.couleur || "#2D9CF6", section: sectionDe(m), bureau: m.role === "admin", niveau: m.niveau || null, clan: clanPour(m.niveau, m.id) },
    avatar: avatarDe(m),
    choisi: Boolean(m.avatar),
    choix: CHOIX_AVATAR,
  });
}

export async function onRequestPost({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  let d = {};
  try {
    d = await request.json();
  } catch {
    d = {};
  }
  // une ancienne page (sans garde-robe) n'efface pas les tenues enregistrees : sans champ « tenues », on garde celles qui existent
  const envoye = d.avatar;
  const avatar = avatarPropre(envoye && typeof envoye === "object" && !Array.isArray(envoye.tenues) ? { ...envoye, tenues: avatarDe(m).tenues } : envoye, m.couleur, m.id);
  await env.DB.prepare("UPDATE membres SET avatar = ?, maj_le = ? WHERE id = ?").bind(JSON.stringify(avatar), maintenant(), m.id).run();
  return json(200, { ok: true, avatar, message: "Avatar enregistré." });
}

// DELETE : retire tout ce qui vient de la photo (couleurs exactes, proportions) ; le reste de l'avatar est conserve.
export async function onRequestDelete({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  const { photo, ...reste } = avatarDe(m);
  const avatar = avatarPropre(reste, m.couleur, m.id);
  await env.DB.prepare("UPDATE membres SET avatar = ?, maj_le = ? WHERE id = ?").bind(JSON.stringify(avatar), maintenant(), m.id).run();
  return json(200, { ok: true, avatar, message: "L’avatar d’après photo a été supprimé." });
}
