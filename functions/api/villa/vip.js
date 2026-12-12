// GET  /api/villa/vip            : ou j'en suis des enigmes du salon VIP (enonces, sans les reponses).
// GET  /api/villa/vip?liste=1    : les membres VIP (ecran du salon).
// POST /api/villa/vip { n, reponse } : proposer une reponse (10 essais par jour et par enigme).
// Les enigmes se resolvent dans l'ordre ; la quatrieme ouvre le salon VIP pour de bon.
import { compter, maintenant, preparer } from "../../../lib/base.js";
import { ENIGMES, ESSAIS_PAR_JOUR } from "../../../lib/enigmes.js";
import { erreur, json } from "../../../lib/outils.js";
import { empreinte, normaliserReponse } from "../../../lib/villa.js";
import { nomCourt, visiteur } from "../../../lib/villa-site.js";

async function etat(env, m) {
  await preparer(env.DB);
  const [faites, vip] = await env.DB.batch([
    env.DB.prepare("SELECT enigme, resolu_le FROM villa_enigmes WHERE membre_id = ? AND resolu_le IS NOT NULL").bind(m.id),
    env.DB.prepare("SELECT obtenu_le FROM villa_vip WHERE membre_id = ?").bind(m.id),
  ]);
  const resolues = new Set(faites.results.map((x) => x.enigme));
  const estVip = m.role === "admin" || vip.results.length > 0;
  return {
    ok: true,
    vip: estVip,
    enigmes: ENIGMES.map((e, i) => ({
      n: e.n, titre: e.titre, genre: e.genre,
      resolue: resolues.has(e.n),
      // on ne voit l'enonce suivant qu'apres avoir resolu le precedent
      ouverte: i === 0 || resolues.has(ENIGMES[i - 1].n),
      enonce: i === 0 || resolues.has(ENIGMES[i - 1].n) ? e.enonce : null,
      indice: i === 0 || resolues.has(ENIGMES[i - 1].n) ? e.indice : null,
    })),
  };
}

export async function onRequestGet({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  if (new URL(request.url).searchParams.get("liste")) {
    await preparer(env.DB);
    const r = await env.DB.prepare(
      "SELECT m.prenom, m.nom, v.obtenu_le FROM villa_vip v JOIN membres m ON m.id = v.membre_id ORDER BY v.obtenu_le LIMIT 40",
    ).all();
    return json(200, { ok: true, membres: r.results.map((x) => ({ nom: nomCourt(x), le: x.obtenu_le.slice(0, 10).split("-").reverse().join("/") })) });
  }
  return json(200, await etat(env, m));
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
  const n = Number(d.n);
  const e = ENIGMES.find((x) => x.n === n);
  if (!e) return erreur(404, "Énigme inconnue.");
  const avant = await etat(env, m);
  const moi = avant.enigmes.find((x) => x.n === n);
  if (!moi.ouverte) return erreur(403, "Résolvez d’abord l’énigme précédente.");
  if (moi.resolue) return json(200, { ...avant, juste: true, deja: true });
  const reponse = String(d.reponse || "").slice(0, 120);
  if (!reponse.trim()) return erreur(400, "Écrivez une réponse.");
  if (!(await compter(env.DB, `enigme:${m.id}:${n}`, ESSAIS_PAR_JOUR))) return erreur(429, `Plus d’essais pour cette énigme aujourd’hui (${ESSAIS_PAR_JOUR} par jour). Revenez demain !`);
  const juste = e.empreintes.includes(await empreinte(normaliserReponse(reponse)));
  if (!juste) return json(200, { ...avant, juste: false });
  const t = maintenant();
  const requetes = [
    env.DB.prepare(`INSERT INTO villa_enigmes (membre_id, enigme, essais, resolu_le) VALUES (?, ?, 1, ?)
      ON CONFLICT(membre_id, enigme) DO UPDATE SET resolu_le = excluded.resolu_le`).bind(m.id, n, t),
  ];
  const derniere = n === ENIGMES[ENIGMES.length - 1].n;
  if (derniere) requetes.push(env.DB.prepare("INSERT OR IGNORE INTO villa_vip (membre_id, obtenu_le) VALUES (?, ?)").bind(m.id, t));
  await env.DB.batch(requetes);
  return json(200, { ...(await etat(env, m)), juste: true, vipObtenu: derniere });
}
