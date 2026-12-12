// GET  /api/jeu/achat           : les forfaits, et si les achats sont ouverts
// GET  /api/jeu/achat?ref=...    : l'etat d'un de MES achats (et, s'il est en attente, une verification aupres du prestataire)
// POST /api/jeu/achat { forfait (ou « libre » + prix), conditions } : cree l'achat (en attente) et renvoie l'adresse de la page de paiement.
// Rien n'est credite ici : seulement apres confirmation serveur-a-serveur (voir lib/achats-jeu.js).
import { compter, maintenant, preparer } from "../../../lib/base.js";
import { confirmerAchat } from "../../../lib/achats-jeu.js";
import { erreur, json } from "../../../lib/outils.js";
import { achatsActifs, CONSIGNES_PAIEMENT, configure, creerPaiement, forfaitLibre, forfaits, MONTANT_LIBRE_MAX, MONTANT_MINI, simulation } from "../../../lib/paiement-jeu.js";
import { visiteur } from "../../../lib/villa-site.js";

const public_ = (a) => a && { reference: a.reference, forfait: a.forfait, prix: a.prix, credits: a.credits, statut: a.statut, credite: Boolean(a.credite_le), cree_le: a.cree_le };

export async function onRequestGet({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  await preparer(env.DB);
  const ref = new URL(request.url).searchParams.get("ref");
  const ouverts = achatsActifs(env) && (configure(env) || simulation(env));
  if (ref) {
    const a = await env.DB.prepare("SELECT * FROM jeu_achats WHERE reference = ? AND membre_id = ?").bind(ref, m.id).first();
    if (!a) return erreur(404, "Achat introuvable.");
    if (!(await compter(env.DB, `achat-etat:${m.id}`, 300))) return json(200, { ok: true, achat: public_(a) });
    return json(200, { ok: true, achat: public_(await confirmerAchat(env, ref, "retour")) });
  }
  const r = await env.DB.prepare("SELECT * FROM jeu_achats WHERE membre_id = ? ORDER BY cree_le DESC LIMIT 10").bind(m.id).all();
  return json(200, { ok: true, ouverts, simulation: simulation(env), forfaits: forfaits(env), libre: { mini: MONTANT_MINI, maxi: MONTANT_LIBRE_MAX }, consignes: CONSIGNES_PAIEMENT, achats: (r.results || []).map(public_) });
}

export async function onRequestPost({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  if (!achatsActifs(env)) return erreur(503, "Les achats sont fermés pour le moment.");
  if (!configure(env) && !simulation(env)) return erreur(503, "Le paiement n’est pas encore configuré.");
  let d;
  try { d = JSON.parse((await request.text()).slice(0, 2000) || "{}"); } catch { return erreur(400, "Données illisibles."); }
  // un forfait de la liste, ou le montant libre tape par le joueur (l'argent du jeu est calcule ici, jamais par le navigateur)
  const f = d.forfait === "libre" ? forfaitLibre(d.prix, forfaits(env)) : forfaits(env).find((x) => x.id === String(d.forfait));
  if (!f) return erreur(400, d.forfait === "libre" ? `Montant entre ${MONTANT_MINI} et ${MONTANT_LIBRE_MAX.toLocaleString("fr-FR")} FCFA (nombre entier).` : "Forfait inconnu.");
  if (d.conditions !== true) return erreur(400, "Acceptez les conditions de vente (monnaie du jeu, non remboursable, non retirable).");
  await preparer(env.DB);
  // clic double : un seul achat toutes les 15 secondes par joueur (pas de deuxieme page de paiement ouverte par erreur)
  // (verifie AVANT le compteur du jour : un clic refuse ne doit pas user les 10 achats quotidiens)
  const recent = await env.DB.prepare("SELECT 1 AS n FROM jeu_achats WHERE membre_id = ? AND cree_le > ? LIMIT 1").bind(m.id, new Date(Date.now() - 15000).toISOString()).first();
  if (recent) return erreur(429, "Un paiement vient d’être lancé : patientez quelques secondes.");
  const reference = `cv-${crypto.randomUUID()}`;
  const origine = env.DOMAINE ? `https://${env.DOMAINE}` : new URL(request.url).origin;
  await env.DB.prepare("INSERT INTO jeu_achats (reference, membre_id, forfait, prix, credits, statut, cree_le, journal) VALUES (?, ?, ?, ?, ?, 'creation', ?, ?)")
    .bind(reference, m.id, f.id, f.prix, f.credits, maintenant(), JSON.stringify([{ t: new Date().toISOString(), source: "creation", forfait: f.id }])).run();
  try {
    const p = await creerPaiement(env, { reference, forfait: f, email: m.email, origine });
    await env.DB.prepare("UPDATE jeu_achats SET statut = 'en_attente', fournisseur_id = ? WHERE reference = ?").bind(p.id, reference).run();
    return json(200, { ok: true, reference, url: p.url });
  } catch (e) {
    console.error("achat :", e?.message);
    await env.DB.prepare("UPDATE jeu_achats SET statut = 'echoue' WHERE reference = ?").bind(reference).run();
    return erreur(502, "Le paiement n’a pas pu démarrer. Réessayez plus tard.");
  }
}
