// Connexion a LIBERTIA par e-mail : un code a 6 chiffres prouve que l'adresse est bien la sienne. Aucun mot de passe,
// aucun code d'association, aucune question scolaire.
// GET  /api/auth/courriel : dit si cette connexion est disponible (envoi d'e-mails configure).
// POST { action: "demander", email } : envoie le code a l'adresse.
// POST { action: "verifier", email, code } : compte connu avec un pseudo : session ouverte (redirection vers le jeu) ;
//      sinon : l'adresse est gardee 15 minutes et la page demande le pseudo (reponse { nouveau: true }).
// Garde-fous : code valable 10 minutes, 5 essais, 5 demandes par jour et par adresse, 20 par jour et par IP.
import { compter, maintenant, preparer } from "../../../lib/base.js";
import { configurationCourriel, envoyerUn, redigerCode } from "../../../lib/courriel.js";
import { erreur, estHttps, hexa, json, origineAutorisee, sha256 } from "../../../lib/outils.js";
import { emailValide, profilJeuComplet } from "../../../lib/regles.js";
import { connecter, ouvrirInscription } from "../../../lib/session.js";

const MINUTES = 10;
const ESSAIS = 5;
const DEMANDES_PAR_ADRESSE = 5;
const DEMANDES_PAR_IP = 20;

const empreinteCode = async (email, code) => hexa(await sha256(`${email}:${code}`));
const nettoyer = (v) => String(v || "").trim().toLowerCase().slice(0, 120);

export async function onRequestGet({ env }) {
  return json(200, { ok: true, disponible: Boolean(configurationCourriel(env)) });
}

export async function onRequestPost({ request, env }) {
  if (!origineAutorisee(request)) return erreur(403, "Origine refusée.");
  if (!configurationCourriel(env)) return erreur(503, "La connexion par e-mail n’est pas encore activée. Utilisez Google ou réessayez plus tard.");
  let d;
  try {
    d = JSON.parse((await request.text()).slice(0, 2000) || "{}");
  } catch {
    return erreur(400, "Données illisibles.");
  }
  const email = nettoyer(d.email);
  if (!emailValide(email)) return erreur(400, "Écrivez une adresse e-mail valide.");
  await preparer(env.DB);
  const ip = request.headers.get("cf-connecting-ip") || "local";

  if (d.action === "demander") {
    if (!(await compter(env.DB, `code-mail:${email}`, DEMANDES_PAR_ADRESSE))) {
      return erreur(429, "Trop de codes demandés aujourd’hui pour cette adresse. Réessayez demain ou connectez-vous avec Google.");
    }
    if (!(await compter(env.DB, `code-mail-ip:${ip}`, DEMANDES_PAR_IP))) {
      return erreur(429, "Trop de demandes aujourd’hui depuis cette connexion. Réessayez demain.");
    }
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    const t = maintenant();
    const fin = new Date(Date.now() + MINUTES * 60 * 1000).toISOString();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM codes WHERE expire_le < ?").bind(t),
      env.DB.prepare(
        `INSERT INTO codes (email, empreinte, essais, cree_le, expire_le) VALUES (?, ?, 0, ?, ?)
         ON CONFLICT(email) DO UPDATE SET empreinte = excluded.empreinte, essais = 0, cree_le = excluded.cree_le, expire_le = excluded.expire_le`,
      ).bind(email, await empreinteCode(email, code), t, fin),
    ]);
    const envoi = await envoyerUn(env, email, redigerCode(code, MINUTES, true));
    if (!envoi.ok) return erreur(502, "L’envoi du code a échoué. Réessayez dans un instant, ou connectez-vous avec Google.");
    return json(200, { ok: true, email, minutes: MINUTES, message: `Code envoyé à ${email}. Il est valable ${MINUTES} minutes.` });
  }

  if (d.action === "verifier") {
    const saisi = String(d.code || "").replace(/\D/g, "");
    const attente = await env.DB.prepare("SELECT * FROM codes WHERE email = ? AND expire_le > ?").bind(email, maintenant()).first();
    if (!attente) return erreur(410, "Ce code a expiré. Demandez-en un nouveau.");
    if (attente.essais >= ESSAIS) return erreur(429, "Trop d’essais pour ce code. Demandez-en un nouveau.");
    if (saisi.length !== 6 || (await empreinteCode(email, saisi)) !== attente.empreinte) {
      const essais = attente.essais + 1;
      await env.DB.prepare("UPDATE codes SET essais = ? WHERE email = ?").bind(essais, email).run();
      const reste = ESSAIS - essais;
      return erreur(400, reste > 0 ? `Code incorrect. Il vous reste ${reste} essai${reste > 1 ? "s" : ""}.` : "Code incorrect : trop d’essais. Demandez-en un nouveau.");
    }
    await env.DB.prepare("DELETE FROM codes WHERE email = ?").bind(email).run();
    const https = estHttps(request);
    const h = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    const existant = await env.DB.prepare("SELECT * FROM membres WHERE email = ?").bind(email).first();
    if (existant && profilJeuComplet(existant)) {
      h.append("set-cookie", await connecter(env, email, https));
      return new Response(JSON.stringify({ ok: true, message: "Bon retour !", redirection: "/villa/" }), { status: 200, headers: h });
    }
    // Adresse nouvelle (ou compte sans pseudo) : elle est verifiee, il reste a choisir un pseudo.
    h.append("set-cookie", await ouvrirInscription(env, { email }, https));
    return new Response(JSON.stringify({ ok: true, nouveau: true, message: "Adresse vérifiée. Choisissez maintenant votre pseudo." }), { status: 200, headers: h });
  }

  return erreur(400, "Action inconnue.");
}
