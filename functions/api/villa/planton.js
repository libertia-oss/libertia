// POST /api/villa/planton { question } : le planton repond par une IA libre (Workers AI, binding « AI », aucune cle).
// PROTOTYPE, non branche au jeu : etude dans docs/IA_PLANTON.md.
// - Sans binding AI, ou PLANTON_IA = "0", ou en cas de panne / limite / refus : { ok: true, ia: false } et le navigateur
//   garde les reponses actuelles du personnage (aucune erreur visible, le jeu ne plante jamais).
// - Limites : PLANTON_PAR_JOUR par joueur (defaut 15), 4x par IP, PLANTON_PLAFOND_JOUR pour tout le jeu (defaut 1500),
//   une question toutes les 5 s, 200 caracteres, 80 jetons de reponse, 8 s au plus. Aucun historique, aucun etat du joueur.
// - Journaux : jamais le texte des joueurs.
import { compter } from "../../../lib/base.js";
import { erreur, json } from "../../../lib/outils.js";
import { visiteur } from "../../../lib/villa-site.js";
import { CONSIGNE, JETONS_MAX, MODELE_PLANTON, QUESTION_MAX, filtrerReponse, sujetDangereux } from "../../../lib/jeux/planton-ia.js";

const DELAI_MS = 8000;
const nettoyer = (t, max) => String(t || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

export async function onRequestPost({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  const repli = (extra = {}) => json(200, { ok: true, ia: false, ...extra });
  if (!env.AI || String(env.PLANTON_IA ?? "1") === "0") return repli();
  let d;
  try { d = JSON.parse((await request.text()).slice(0, 2000) || "{}"); } catch { return erreur(400, "Données illisibles."); }
  const question = nettoyer(d.question, QUESTION_MAX);
  if (question.length < 2) return erreur(400, "Parle au planton.");
  // sujet dangereux : refus tout de suite, sans appel ni compteur
  if (sujetDangereux(question)) return repli({ refus: true });

  const parJour = Math.max(1, Number(env.PLANTON_PAR_JOUR) || 15);
  const plafond = Math.max(1, Number(env.PLANTON_PLAFOND_JOUR) || 1500);
  const ip = request.headers.get("cf-connecting-ip") || "local";
  if (!(await compter(env.DB, `planton-rafale:${m.id}:${Math.floor(Date.now() / 5000)}`, 1))) return repli({ limite: "patiente" });
  if (!(await compter(env.DB, `planton:${m.id}`, parJour))) return repli({ limite: "joueur" });
  if (!(await compter(env.DB, `planton-ip:${ip}`, parJour * 4))) return repli({ limite: "ip" });
  if (!(await compter(env.DB, "planton-global", plafond))) return repli({ limite: "global" });

  try {
    const modele = String(env.PLANTON_MODELE || MODELE_PLANTON).slice(0, 80);
    const sortie = await Promise.race([
      env.AI.run(modele, { messages: [{ role: "system", content: CONSIGNE }, { role: "user", content: question }], max_tokens: JETONS_MAX, temperature: 0.7 }),
      new Promise((_, non) => setTimeout(() => non(new Error("delai")), DELAI_MS)),
    ]);
    const f = filtrerReponse(sortie?.response);
    if (f.repli) return repli({ refus: Boolean(f.refus) });
    return json(200, { ok: true, ia: true, reponse: f.reponse });
  } catch (e) {
    console.error("planton :", e?.message === "delai" ? "delai" : "erreur");
    return repli();
  }
}
