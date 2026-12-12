// GET /api/villa/rubik : un melange tire par le serveur (le temps ne comptera que sur lui).
// POST { id, coups: "R U R' ...", duree_ms } : le serveur REJOUE le melange puis les coups ; si le cube
// n'est pas resolu, le temps est refuse. Un melange ne sert qu'une fois.
import { compter, maintenant } from "../../../lib/base.js";
import { erreur, hasard, json } from "../../../lib/outils.js";
import { coupsEffectifs, lireSuite, melanger, verifier } from "../../../lib/jeux/rubik.js";
import { visiteur } from "../../../lib/villa-site.js";

export async function onRequestGet({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  if (!(await compter(env.DB, `rubik:${m.id}`, 200))) return erreur(429, "Assez de mélanges pour aujourd’hui !");
  const id = hasard(12);
  const melange = melanger(22);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM villa_melanges WHERE cree_le < ?").bind(new Date(Date.now() - 86400 * 1000).toISOString()),
    env.DB.prepare("INSERT INTO villa_melanges (id, membre_id, melange, cree_le) VALUES (?, ?, ?, ?)").bind(id, m.id, melange.join(" "), maintenant()),
  ]);
  return json(200, { ok: true, id, melange });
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
  const mel = await env.DB.prepare("SELECT * FROM villa_melanges WHERE id = ? AND membre_id = ?").bind(String(d.id || ""), m.id).first();
  if (!mel) return erreur(404, "Mélange inconnu : mélangez à nouveau.");
  if (mel.utilise) return erreur(409, "Ce mélange a déjà servi.");
  const coups = lireSuite(Array.isArray(d.coups) ? d.coups.join(" ") : d.coups).slice(0, 2000);
  const duree = Math.round(Number(d.duree_ms) || 0);
  let juste = false;
  try {
    juste = verifier(lireSuite(mel.melange), coups);
  } catch {
    juste = false;
  }
  if (!juste) return erreur(400, "Le cube n’est pas résolu avec ces coups.");
  // Le chrono ne peut pas etre plus long que le temps ecoule depuis le melange (a 10 s pres), ni irrealiste.
  const ecoule = Date.now() - Date.parse(mel.cree_le);
  // Les coups utiles (ceux qui ne s'annulent pas) : le melange a l'envers fait 22 coups, un humain en fait 40 et plus ; et on ne tourne pas
  // plus de ~10 coups par seconde (un chrono de 3 s pour 60 coups n'existe pas). Un navigateur ne peut pas PROUVER son chrono : ce
  // sont des garde-fous, pas une preuve (un classement fiable demanderait le chrono du serveur).
  const utiles = coupsEffectifs(coups);
  if (utiles < 30 || duree < Math.max(3000, utiles * 100) || duree > ecoule + 10000 || duree < coups.length * 60) return erreur(400, "Temps invraisemblable.");
  await env.DB.batch([
    env.DB.prepare("UPDATE villa_melanges SET utilise = 1 WHERE id = ?").bind(mel.id),
    env.DB.prepare("INSERT INTO villa_scores (membre_id, jeu, valeur, coups, cree_le) VALUES (?, 'rubik', ?, ?, ?)").bind(m.id, duree, coups.length, maintenant()),
  ]);
  const meilleur = await env.DB.prepare("SELECT MIN(valeur) AS v FROM villa_scores WHERE membre_id = ? AND jeu = 'rubik'").bind(m.id).first();
  return json(200, { ok: true, duree_ms: duree, coups: coups.length, record: meilleur.v === duree, meilleur_ms: meilleur.v });
}
