// Envoi des annonces de section par e-mail, en SMTP (compte Gmail du club par defaut).
//
// Pourquoi SMTP : le service d'e-mails de Cloudflare n'envoie a n'importe quelle adresse qu'avec
// l'offre payante (verifie le 17/09/2026). Gmail personnel : 500 destinataires par jour glissant,
// 100 au plus par message en SMTP ; mot de passe d'application obligatoire (validation en 2 etapes).
//
// Variables (Cloudflare Pages > Parametres > Variables ; le mot de passe en « secret ») :
//   SMTP_UTILISATEUR   adresse du compte d'envoi, ex. club.informatique.esatic@gmail.com
//   SMTP_MOT_DE_PASSE  mot de passe d'application Google (16 caracteres)
//   SMTP_HOTE (smtp.gmail.com)  SMTP_PORT (465)  EMAIL_QUOTA_JOUR (450)  EMAIL_PAR_LOT (50)
//
// ⚠️ Confidentialite : worker-mailer 1.2.1 ecrit la liste « bcc » dans les en-tetes du message.
// Les membres sont donc passes en destinataires d'ENVELOPPE seulement (option « to »), et l'en-tete
// « To » est force sur l'adresse du club : personne ne voit l'adresse des autres (verifie par le banc).
import { encodeHeader, WorkerMailer } from "./vendor/worker-mailer.mjs";
import { maintenant } from "./base.js";
import { adoucir, sectionParSlug } from "./regles.js";

export function configurationCourriel(env) {
  const utilisateur = String(env.SMTP_UTILISATEUR || "").trim();
  const motDePasse = String(env.SMTP_MOT_DE_PASSE || "");
  if (!utilisateur || !motDePasse) return null;
  const port = Number(env.SMTP_PORT || 465);
  return {
    host: env.SMTP_HOTE || "smtp.gmail.com",
    port,
    secure: String(env.SMTP_SECURISE ?? (port === 465 ? "1" : "0")) === "1",
    startTls: port !== 465 && String(env.SMTP_STARTTLS ?? "1") === "1",
    credentials: { username: utilisateur, password: motDePasse },
    expediteur: String(env.EMAIL_EXPEDITEUR || utilisateur).trim(),
    quotaJour: Math.max(1, Number(env.EMAIL_QUOTA_JOUR || 450)),
    parLot: Math.max(1, Math.min(90, Number(env.EMAIL_PAR_LOT || 50))),
  };
}

const ouvrir = (conf) => WorkerMailer.connect({
  host: conf.host,
  port: conf.port,
  secure: conf.secure,
  startTls: conf.startTls,
  credentials: conf.credentials,
  authType: ["plain", "login"],
  logLevel: 4,
  socketTimeoutMs: 20000,
  responseTimeoutMs: 20000,
});

// Destinataires servis sur 24 h glissantes (annonces + messages d'acceptation) : Gmail en accepte 500.
async function envoyesDepuis24h(env) {
  const depuis = new Date(Date.now() - 86400 * 1000).toISOString();
  const r = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM envois WHERE statut = 'envoyé' AND envoye_le > ?)
          + (SELECT COUNT(*) FROM candidatures WHERE bienvenue_le > ?) AS n`,
  ).bind(depuis, depuis).first();
  return Number(r?.n || 0);
}

const echapper = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function redigerCourriel({ section, sujet, corps, auteur, fonction, lien }) {
  const signature = `${auteur}${fonction ? ", " + fonction : ""} · section ${section.nom}`;
  const pied = `Vous recevez ce message parce que vous êtes membre de la section ${section.nom} du Club Informatique de l’ESATIC.`;
  const text = `${corps}\n\n--\n${signature}\nClub Informatique de l’ESATIC\n\n${pied}\nLire dans votre espace : ${lien}\n`;
  const paragraphes = echapper(corps).split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, "<br>")}</p>`).join("");
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#F5F8FC;font-family:Segoe UI,Arial,sans-serif;color:#0D2240">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F8FC;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #DCE4EE">
<tr><td style="background:#0D2240;padding:18px 24px;color:#ffffff;font-size:15px"><b style="font-family:Consolas,monospace;color:#2D9CF6">&gt;ci_</b>&nbsp; Club Informatique de l’ESATIC · <span style="color:${section.couleur}">${echapper(section.nom)}</span></td></tr>
<tr><td style="padding:24px 24px 8px;font-size:22px;font-weight:700">${echapper(sujet)}</td></tr>
<tr><td style="padding:8px 24px 4px;font-size:16px;line-height:1.55">${paragraphes}</td></tr>
<tr><td style="padding:4px 24px 20px;font-size:14px;color:#4A5A70">${echapper(signature)}</td></tr>
<tr><td style="padding:0 24px 24px"><a href="${echapper(lien)}" style="display:inline-block;background:#2D9CF6;color:#04111F;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:999px">Lire dans mon espace</a></td></tr>
<tr><td style="padding:14px 24px;background:#F5F8FC;font-size:12px;color:#4A5A70">${echapper(pied)}</td></tr>
</table></td></tr></table></body></html>`;
  return { sujet: `[${section.nom}] ${sujet}`, text, html };
}

async function marquer(env, messageId, emails, statut, erreur) {
  if (!emails.length) return;
  const t = maintenant();
  const trous = emails.map(() => "?").join(", ");
  await env.DB.prepare(
    `UPDATE envois SET statut = ?, essais = essais + 1, erreur = ?, envoye_le = CASE WHEN ? = 'envoyé' THEN ? ELSE envoye_le END
     WHERE message_id = ? AND email IN (${trous})`,
  ).bind(statut, erreur ? String(erreur).slice(0, 300) : null, statut, t, messageId, ...emails).run();
}

// Envoie ce qui reste « en attente » (ou en echec, moins de 5 essais) pour une annonce.
// Renvoie un resume ; ne jette jamais (appele en arriere-plan par waitUntil).
export async function envoyerAnnonce(env, messageId, origine) {
  const conf = configurationCourriel(env);
  if (!conf) return { statut: "non configuré", envoyes: 0 };
  const msg = await env.DB.prepare(
    `SELECT m.id, m.section, m.sujet, m.corps, a.prenom, a.nom, a.email AS auteur_email, e.fonction
     FROM messages m JOIN membres a ON a.id = m.auteur_id
     LEFT JOIN equipes e ON e.section = m.section AND e.email = a.email
     WHERE m.id = ?`,
  ).bind(messageId).first();
  const section = msg && sectionParSlug(msg.section);
  if (!section) return { statut: "introuvable", envoyes: 0 };

  const restant = conf.quotaJour - (await envoyesDepuis24h(env));
  if (restant <= 0) return { statut: "quota du jour atteint", envoyes: 0 };
  const attente = await env.DB.prepare(
    "SELECT email FROM envois WHERE message_id = ? AND statut != 'envoyé' AND essais < 5 ORDER BY email LIMIT ?",
  ).bind(messageId, Math.min(restant, conf.parLot * 8)).all();
  const emails = attente.results.map((x) => x.email);
  if (!emails.length) return { statut: "rien à envoyer", envoyes: 0 };

  const courriel = redigerCourriel({
    section,
    sujet: msg.sujet,
    corps: msg.corps,
    auteur: `${msg.prenom || ""} ${msg.nom || ""}`.trim() || "Le bureau",
    fonction: msg.fonction,
    lien: `${origine}/sections/${section.slug}/`,
  });
  let mailer;
  try {
    mailer = await ouvrir(conf);
  } catch (e) {
    await marquer(env, messageId, emails, "échec", "connexion SMTP : " + e.message);
    return { statut: "échec de connexion", envoyes: 0, erreur: e.message };
  }
  let envoyes = 0;
  const clubInfo = { name: `Club Informatique ESATIC · ${section.nom}`, email: conf.expediteur };
  for (let i = 0; i < emails.length; i += conf.parLot) {
    const lot = emails.slice(i, i + conf.parLot);
    try {
      await mailer.send({
        from: clubInfo,
        to: lot,                                        // enveloppe SMTP seulement (voir en-tete du fichier)
        // Nom encode (RFC 2047) : « · » et les accents des sections ne passent pas bruts dans un en-tete.
        headers: { To: `${encodeHeader(clubInfo.name.replace(/[",<>]/g, ""))} <${conf.expediteur}>` },
        reply: msg.auteur_email ? { name: `${msg.prenom || ""} ${msg.nom || ""}`.trim(), email: msg.auteur_email } : undefined,
        subject: courriel.sujet,
        text: courriel.text,
        html: courriel.html,
      });
      await marquer(env, messageId, lot, "envoyé", null);
      envoyes += lot.length;
    } catch (e) {
      await marquer(env, messageId, lot, "échec", e.message);
    }
  }
  try {
    await mailer.close();
  } catch {
    /* deja fermee */
  }
  return { statut: envoyes === emails.length ? "envoyé" : envoyes ? "partiel" : "échec", envoyes };
}

export async function etatEnvois(env, messageIds) {
  if (!messageIds.length) return {};
  const r = await env.DB.prepare(
    `SELECT message_id, statut, COUNT(*) AS n FROM envois WHERE message_id IN (${messageIds.map(() => "?").join(",")}) GROUP BY message_id, statut`,
  ).bind(...messageIds).all();
  const etat = {};
  for (const x of r.results) {
    etat[x.message_id] = etat[x.message_id] || { "en attente": 0, "envoyé": 0, "échec": 0 };
    etat[x.message_id][x.statut] = x.n;
  }
  return etat;
}

// ---------- envoi d'un seul message (code de connexion) ----------
export function redigerCode(code, minutes, jeu = false) {
  // jeu : code demande depuis la page /jouer/ (public) : aucun mot sur l'ecole ni sur le club
  const sujet = jeu ? "Votre code pour jouer à Libertia" : "Votre code de connexion au Club Informatique";
  const lieu = jeu ? "dans Libertia" : "dans l'espace du Club Informatique de l'ESATIC";
  const text = `Voici votre code pour entrer ${lieu} :\n\n${code}\n\n`
    + `Il est valable ${minutes} minutes et ne sert qu'une fois.\n\n`
    + `Si vous n'avez rien demandé, ignorez ce message : personne ne peut entrer sans ce code.\n`;
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#F5F8FC;font-family:Segoe UI,Arial,sans-serif;color:#0D2240">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F8FC;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #DCE4EE">
<tr><td style="background:#0D2240;padding:18px 24px;color:#ffffff;font-size:15px">${jeu ? `<b style="font-family:Segoe UI,Arial,sans-serif;font-size:20px;letter-spacing:1px;color:#FFFFFF">Libertia</b>` : `<b style="font-family:Consolas,monospace;color:#2D9CF6">&gt;ci_</b>&nbsp; Club Informatique de l’ESATIC`}</td></tr>
<tr><td style="padding:24px 24px 6px;font-size:20px;font-weight:700">Votre code de connexion</td></tr>
<tr><td style="padding:6px 24px 4px;font-size:16px;line-height:1.55">Entrez ce code dans la page de connexion${jeu ? " du jeu" : ""}&nbsp;:</td></tr>
<tr><td style="padding:10px 24px 6px"><div style="font-family:Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:10px;background:#F5F8FC;border:1px solid #DCE4EE;border-radius:12px;padding:16px;text-align:center">${code}</div></td></tr>
<tr><td style="padding:10px 24px 20px;font-size:14px;color:#4A5A70">Valable ${minutes} minutes, une seule fois. Si vous n’avez rien demandé, ignorez ce message.</td></tr>
</table></td></tr></table></body></html>`;
  return { sujet, text, html };
}

export async function envoyerUn(env, destinataire, { sujet, text, html }) {
  const conf = configurationCourriel(env);
  if (!conf) return { ok: false, raison: "non configuré" };
  let mailer;
  try {
    mailer = await ouvrir(conf);
    await mailer.send({
      from: { name: String(env.EMAIL_NOM_EXPEDITEUR || "Club Informatique ESATIC").replace(/[",<>]/g, "").slice(0, 60), email: conf.expediteur },
      to: [destinataire],
      subject: sujet,
      text,
      html,
    });
    return { ok: true };
  } catch (e) {
    console.error("envoi du code :", e.message);
    return { ok: false, raison: e.message };
  } finally {
    try {
      if (mailer) await mailer.close();
    } catch {
      /* deja fermee */
    }
  }
}

// ---------- message d'acceptation : « votre demande est acceptée » ----------
// Part tout seul quand le bureau d'une section accepte une candidature. Depuis /admin/, le bureau du club
// previent d'un coup ceux qui avaient ete acceptes avant (ou dont l'envoi a echoue).
// Une personne seule recoit un message a son prenom ; plusieurs personnes de la meme section recoivent un
// message commun (« Bonjour, ») en destinataires d'ENVELOPPE, comme les annonces : personne ne voit les autres.
export function redigerBienvenue({ section, prenom, lien, site }) {
  const sujet = `[${section.nom}] Votre demande est acceptée`;
  const paragraphes = [
    prenom ? `Bonjour ${prenom},` : "Bonjour,",
    `Bonne nouvelle : le bureau de la section ${section.nom} a accepté votre demande. Vous faites maintenant partie de la section ${section.nom} du Club Informatique de l’ESATIC.`,
    `Toutes les informations de la section seront publiées sur le site du club, dans l’onglet « Annonces » de la section. Chaque nouvelle annonce vous sera aussi envoyée par e-mail, à cette adresse.`,
  ];
  const acces = `Pour y accéder : connectez-vous sur ${site}, ouvrez « Mon espace », puis votre section. Une question ? Écrivez au bureau depuis l’onglet « Écrire au bureau » de la section.`;
  const signature = `Le bureau de la section ${section.nom} · Club Informatique de l’ESATIC`;
  const pied = `Vous recevez ce message parce que votre demande pour rejoindre la section ${section.nom} a été acceptée.`;
  const text = [...paragraphes, `Voir les annonces de la section : ${lien}`, acces, "Bienvenue parmi nous !", `--\n${signature}`, pied].join("\n\n") + "\n";
  const p = (t) => `<p style="margin:0 0 14px">${echapper(t)}</p>`;
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#F5F8FC;font-family:Segoe UI,Arial,sans-serif;color:#0D2240">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F8FC;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #DCE4EE">
<tr><td style="background:#0D2240;padding:18px 24px;color:#ffffff;font-size:15px"><b style="font-family:Consolas,monospace;color:#2D9CF6">&gt;ci_</b>&nbsp; Club Informatique de l’ESATIC · <span style="color:${section.couleur}">${echapper(section.nom)}</span></td></tr>
<tr><td style="padding:24px 24px 8px;font-size:22px;font-weight:700">Votre demande est acceptée</td></tr>
<tr><td style="padding:8px 24px 4px;font-size:16px;line-height:1.55">${paragraphes.map(p).join("")}</td></tr>
<tr><td style="padding:0 24px 20px"><a href="${echapper(lien)}" style="display:inline-block;background:#2D9CF6;color:#04111F;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:999px">Voir les annonces de la section</a></td></tr>
<tr><td style="padding:0 24px 4px;font-size:15px;line-height:1.55;color:#4A5A70">${p(acces)}</td></tr>
<tr><td style="padding:0 24px 20px;font-size:16px;line-height:1.55">${p("Bienvenue parmi nous !")}<span style="font-size:14px;color:#4A5A70">${echapper(signature)}</span></td></tr>
<tr><td style="padding:14px 24px;background:#F5F8FC;font-size:12px;color:#4A5A70">${echapper(pied)}</td></tr>
</table></td></tr></table></body></html>`;
  return { sujet, text, html };
}

// Etat de l'e-mail d'acceptation d'une candidature, pour le bureau.
export function etatBienvenue(c) {
  if (c.bienvenue_le) return { etat: "envoyé", le: c.bienvenue_le };
  if (c.statut !== "acceptée") return null;
  return { etat: c.bienvenue_erreur ? "échec" : "à envoyer", essais: c.bienvenue_essais || 0 };
}

// Envoie les e-mails d'acceptation qui ne sont pas encore partis (une candidature precise, ou toutes).
// Chaque ligne est d'abord « reservee » par un jeton : si le bureau d'une section accepte pendant que le
// bureau du club previent tout le monde, personne ne recoit le message deux fois. Ne jette jamais.
export async function envoyerBienvenues(env, origine, { candidatureId } = {}) {
  const conf = configurationCourriel(env);
  if (!conf) return { statut: "non configuré", envoyes: 0 };
  const restant = conf.quotaJour - (await envoyesDepuis24h(env));
  if (restant <= 0) return { statut: "quota du jour atteint", envoyes: 0 };
  const jeton = `${maintenant()}|${crypto.randomUUID()}`;
  const perime = new Date(Date.now() - 10 * 60 * 1000).toISOString(); // un envoi interrompu est repris apres 10 min
  await env.DB.prepare(
    `UPDATE candidatures SET bienvenue_verrou = ?
     WHERE id IN (SELECT id FROM candidatures
                  WHERE statut = 'acceptée' AND bienvenue_le IS NULL AND bienvenue_essais < 5
                    AND (bienvenue_verrou IS NULL OR bienvenue_verrou < ?)${candidatureId ? " AND id = ?" : ""}
                  ORDER BY section, id LIMIT ?)`,
  ).bind(jeton, perime, ...(candidatureId ? [candidatureId] : []), restant).run();
  const r = await env.DB.prepare(
    `SELECT c.id, c.section, m.email, m.prenom FROM candidatures c JOIN membres m ON m.id = c.membre_id
     WHERE c.bienvenue_verrou = ? ORDER BY c.section, c.id`,
  ).bind(jeton).all();
  if (!r.results.length) return { statut: "rien à envoyer", envoyes: 0 };

  const marquer = async (ids, erreur) => {
    for (let i = 0; i < ids.length; i += 90) {
      const lot = ids.slice(i, i + 90);
      const trous = lot.map(() => "?").join(",");
      await env.DB.prepare(erreur
        ? `UPDATE candidatures SET bienvenue_essais = bienvenue_essais + 1, bienvenue_erreur = ?, bienvenue_verrou = NULL WHERE id IN (${trous})`
        : `UPDATE candidatures SET bienvenue_le = ?, bienvenue_essais = bienvenue_essais + 1, bienvenue_erreur = NULL, bienvenue_verrou = NULL WHERE id IN (${trous})`,
      ).bind(erreur ? String(erreur).slice(0, 300) : maintenant(), ...lot).run();
    }
  };

  const groupes = new Map();
  for (const x of r.results) {
    const section = sectionParSlug(x.section);
    if (!section) continue;
    if (!groupes.has(section)) groupes.set(section, []);
    groupes.get(section).push(x);
  }
  let mailer;
  try {
    mailer = await ouvrir(conf);
  } catch (e) {
    await marquer(r.results.map((x) => x.id), "connexion SMTP : " + e.message);
    return { statut: "échec de connexion", envoyes: 0, erreur: e.message };
  }
  const site = new URL(origine).host;
  let envoyes = 0;
  let echecs = 0;
  for (const [section, liste] of groupes) {
    const expediteur = { name: `Club Informatique ESATIC · ${section.nom}`, email: conf.expediteur };
    for (let i = 0; i < liste.length; i += conf.parLot) {
      const lot = liste.slice(i, i + conf.parLot);
      const seul = lot.length === 1;
      const courriel = redigerBienvenue({ section, prenom: seul ? adoucir(lot[0].prenom) : "", lien: `${origine}/sections/${section.slug}/#annonces`, site });
      const entetes = { "X-Club-Message": "acceptation" };
      // Plusieurs destinataires : l'en-tete « To » montre l'adresse du club, jamais celle des autres.
      if (!seul) entetes.To = `${encodeHeader(expediteur.name.replace(/[",<>]/g, ""))} <${conf.expediteur}>`;
      try {
        await mailer.send({ from: expediteur, to: lot.map((x) => x.email), headers: entetes, subject: courriel.sujet, text: courriel.text, html: courriel.html });
        await marquer(lot.map((x) => x.id), null);
        envoyes += lot.length;
      } catch (e) {
        await marquer(lot.map((x) => x.id), e.message || "envoi refusé");
        echecs += lot.length;
      }
    }
  }
  try {
    await mailer.close();
  } catch {
    /* deja fermee */
  }
  return { statut: !echecs ? "envoyé" : envoyes ? "partiel" : "échec", envoyes, echecs };
}
