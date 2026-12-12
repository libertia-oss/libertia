// L'espace Baddies de la villa (reserve aux filles de Libertia) : la demande d'acces.
// GET  /api/villa/baddies : ou en est ma demande (et ma ville/quartier deja donnee, pour pre-remplir le formulaire).
// POST /api/villa/baddies (formulaire : photo, ville ou quartier [champ « classe » : ancien nom de la colonne], telephone) : envoyer ou renvoyer sa demande.
// Seul l'administrateur principal (premiere adresse d'ADMIN_EMAILS) lit les demandes, sur la page /gestion/ de Libertia.
import { compter, maintenant, preparer } from "../../../lib/base.js";
import { erreur, json } from "../../../lib/outils.js";
import { analyserImage, TAILLE_MAX } from "../../../lib/photos.js";
import { ligne } from "../../../lib/regles.js";
import { visiteur } from "../../../lib/villa-site.js";

const MAX_PAR_JOUR = 5;

export async function onRequestGet({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  await preparer(env.DB);
  const d = await env.DB.prepare("SELECT statut, demande_le, traite_le, classe FROM villa_baddies WHERE membre_id = ?").bind(m.id).first();
  return json(200, { ok: true, classe: (d && d.classe) || "", demande: d ? { statut: d.statut, demande_le: d.demande_le, traite_le: d.traite_le } : null });
}

export async function onRequestPost({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  if (Number(request.headers.get("content-length") || 0) > TAILLE_MAX + 20_000) return erreur(413, "Photo trop lourde.");
  let f;
  try {
    f = await request.formData();
  } catch {
    return erreur(400, "Formulaire illisible.");
  }
  const classe = ligne(f.get("classe"), 40);
  const telephone = ligne(f.get("telephone"), 30);
  const photo = f.get("photo");
  if (!classe) return erreur(400, "Indiquez votre ville ou votre quartier.");
  if (!/^\+?[0-9 .-]{8,20}$/.test(telephone)) return erreur(400, "Numéro de téléphone invalide.");
  if (!photo || typeof photo === "string") return erreur(400, "Ajoutez une photo de vous.");
  const tampon = await photo.arrayBuffer();
  const image = analyserImage(tampon);
  if (image.erreur) return erreur(400, image.erreur);
  await preparer(env.DB);
  const avant = await env.DB.prepare("SELECT statut FROM villa_baddies WHERE membre_id = ?").bind(m.id).first();
  if (avant?.statut === "acceptee") return erreur(409, "Votre accès est déjà accepté : entrez dans l’espace Baddies !");
  if (!(await compter(env.DB, `baddies:${m.id}`, MAX_PAR_JOUR))) return erreur(429, "Trop de demandes aujourd’hui. Réessayez demain.");
  await env.DB.prepare(
    `INSERT INTO villa_baddies (membre_id, classe, telephone, photo, photo_type, statut, demande_le, traite_le)
     VALUES (?, ?, ?, ?, ?, 'en attente', ?, NULL)
     ON CONFLICT(membre_id) DO UPDATE SET classe = excluded.classe, telephone = excluded.telephone, photo = excluded.photo,
       photo_type = excluded.photo_type, statut = 'en attente', demande_le = excluded.demande_le, traite_le = NULL`,
  ).bind(m.id, classe, telephone, tampon, image.type, maintenant()).run();
  return json(200, { ok: true, message: "Demande envoyée ! Vous aurez l’accès dès qu’elle sera acceptée.", demande: { statut: "en attente" } });
}
