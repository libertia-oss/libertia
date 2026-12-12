// Chaine de fournisseurs d'IA du guide fantome : module PUR (aucun acces a la base ni au reseau en dur : tout est injectable,
// banc sans reseau outils/essai_ia_chaine.mjs). Utilise par functions/api/villa/guide.js.
// - Les fournisseurs sont appeles dans l'ordre (GUIDE_CHAINE, defaut groq,gemini,workersai,openrouter) jusqu'a une reponse valable.
// - Un fournisseur sans secret / sans liaison est saute. Claude (payant) n'est appele que s'il est NOMME dans GUIDE_CHAINE.
// - Chacun a : un plafond du jour (compteur injecte), un disjoncteur (3 echecs de suite = coupe 10 min, en memoire de l'instance),
//   un temps maximum (le temps restant de la chaine, 8 s au total), un modele reglable (GUIDE_<NOM>_MODELE).
// - 429 / limite annoncee par les en-tetes : on passe au suivant, sans compter d'echec grave ; le fournisseur se repose.
// - La fiche du joueur n'est JAMAIS transmise a Gemini (son offre gratuite sert a entrainer Google).
// - Aucun message d'erreur ne remonte : seulement des codes (panne, delai, limite...). Ni texte du joueur ni cle dans les journaux.
import { filtrerReponse, MODELE_PLANTON } from "./planton-ia.js";

export const ORDRE_DEFAUT = ["groq", "gemini", "workersai", "openrouter"];
export const DELAI_TOTAL_MS = 8000;
export const DELAI_FOURNISSEUR_MS = 5000;   // un seul fournisseur ne mange pas toute la chaine (GUIDE_DELAI_FOURNISSEUR)
export const DELAI_MIN_MS = 300;            // sous ce temps restant, inutile de lancer un appel
export const ECHECS_MAX = 3;
export const COUPURE_MS = 10 * 60 * 1000;
export const REPOS_MAX_MS = 60 * 60 * 1000;
export const JETONS_REPONSE = 300;
export const SANS_FICHE = new Set(["gemini"]);   // fournisseurs qui n'ont jamais la fiche du joueur

export const HORS_JEU = "HORS_JEU";

// l'erreur d'un fournisseur : jamais de texte libre venant du reseau, seulement un code
export class ErreurFournisseur extends Error {
  constructor(code, { limite = false, reposMs = 0 } = {}) {
    super(code);
    this.code = code;
    this.limite = limite;
    this.reposMs = reposMs;
  }
}

// ---------------------------------------------------------------- outils d'en-tetes
// « 17m16.8s », « 1.5s », « 250ms », « 30 » (secondes) -> millisecondes ; 0 si illisible
export function dureeEnMs(texte) {
  const t = String(texte ?? "").trim();
  if (!t) return 0;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(Number(t) * 1000);
  let ms = 0, vu = false;
  for (const [, n, u] of t.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) { vu = true; ms += Number(n) * { ms: 1, s: 1000, m: 60000, h: 3600000 }[u]; }
  return vu ? Math.round(ms) : 0;
}
const entete = (rep, nom) => (rep?.headers && typeof rep.headers.get === "function" ? rep.headers.get(nom) : null);

// le fournisseur annonce-t-il qu'il n'a plus de requetes ? (en-tetes de Groq, OpenRouter : x-ratelimit-remaining-requests)
export function reposAnnonce(rep) {
  const reste = entete(rep, "x-ratelimit-remaining-requests");
  if (reste === null || reste === undefined || reste === "" || Number(reste) > 0) return 0;
  return Math.min(REPOS_MAX_MS, dureeEnMs(entete(rep, "x-ratelimit-reset-requests")) || 60_000);
}

// ---------------------------------------------------------------- les reponses brutes -> texte final
// Les modeles « raisonneurs » (Qwen sur Groq) peuvent renvoyer leur reflexion : on ne garde que la reponse finale.
export function sansRaisonnement(texte) {
  let t = String(texte ?? "");
  t = t.replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, "");
  if (/<(think|thinking|reasoning)>/i.test(t)) return "";   // reflexion coupee en plein vol : pas de reponse
  return t.replace(/<\/(think|thinking|reasoning)>/gi, "").trim();
}

const ENTREE_LIBRE = (e) => String(e.question);

// message utilisateur d'un fournisseur : la question (et la fiche du joueur, si le fournisseur y a droit)
export function messageUtilisateur(entree, nom) {
  const fiche = SANS_FICHE.has(nom) ? "" : String(entree.fiche || "").trim();
  return fiche ? `Fiche du joueur (à utiliser sans la répéter) : ${fiche}\n\nQuestion : ${ENTREE_LIBRE(entree)}` : ENTREE_LIBRE(entree);
}

// ---------------------------------------------------------------- les fournisseurs reels
async function postJson(ctx, url, entetes, corps) {
  const rep = await ctx.fetch(url, { method: "POST", headers: { "content-type": "application/json", ...entetes }, body: JSON.stringify(corps), signal: ctx.signal });
  if (rep.status === 429) {
    const repos = dureeEnMs(entete(rep, "retry-after")) || dureeEnMs(entete(rep, "x-ratelimit-reset-requests")) || 60_000;
    throw new ErreurFournisseur("limite", { limite: true, reposMs: Math.min(REPOS_MAX_MS, repos) });
  }
  if (!rep.ok) throw new ErreurFournisseur(`http-${rep.status}`);
  let r;
  try { r = await rep.json(); } catch { throw new ErreurFournisseur("illisible"); }
  return { r, reposMs: reposAnnonce(rep) };
}

const compatibleOpenAI = (url, cleEnv, extra = () => ({}), enteteExtra = () => ({})) => async (ctx) => {
  const { r, reposMs } = await postJson(ctx, url, { authorization: `Bearer ${ctx.env[cleEnv]}`, ...enteteExtra(ctx) }, {
    model: ctx.modele,
    messages: [{ role: "system", content: ctx.systeme }, { role: "user", content: ctx.utilisateur }],
    max_tokens: JETONS_REPONSE,
    temperature: 0.6,
    ...extra(ctx),
  });
  return { texte: sansRaisonnement(r?.choices?.[0]?.message?.content), reposMs };   // jamais message.reasoning
};

export const FOURNISSEURS = {
  groq: {
    secret: "GROQ_API_KEY",
    modele: "qwen/qwen3.8-27b",   // mediane mesuree 300 ms ; gpt-oss-20b refuse trop a tort (docs/IA_MESURES.md)
    plafond: 800,
    appeler: compatibleOpenAI("https://api.groq.com/openai/v1/chat/completions", "GROQ_API_KEY", (ctx) => (/gpt-oss/.test(ctx.modele) ? { reasoning_effort: "low" } : {})),
  },
  gemini: {
    secret: "GEMINI_API_KEY",
    modele: "gemini-3.5-flash-lite",   // mediane mesuree 833 ms
    plafond: 600,
    async appeler(ctx) {
      const { r, reposMs } = await postJson(
        ctx,
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(ctx.modele)}:generateContent`,
        { "x-goog-api-key": ctx.env.GEMINI_API_KEY },   // en-tete et non dans l'adresse : la cle ne peut pas finir dans un journal
        {
          systemInstruction: { parts: [{ text: ctx.systeme }] },
          contents: [{ role: "user", parts: [{ text: ctx.utilisateur }] }],
          generationConfig: { maxOutputTokens: JETONS_REPONSE, temperature: 0.6 },
        },
      );
      const parties = r?.candidates?.[0]?.content?.parts || [];
      return { texte: sansRaisonnement(parties.filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("\n")), reposMs };
    },
  },
  workersai: {
    liaison: "AI",
    modele: MODELE_PLANTON,
    plafond: 1500,
    async appeler(ctx) {
      const sortie = await Promise.race([
        ctx.env.AI.run(ctx.modele, { messages: [{ role: "system", content: ctx.systeme }, { role: "user", content: ctx.utilisateur }], max_tokens: 120, temperature: 0.6 }),
        new Promise((_, non) => ctx.signal.addEventListener("abort", () => non(new ErreurFournisseur("delai")), { once: true })),
      ]);
      return { texte: sansRaisonnement(sortie?.response), reposMs: 0 };
    },
  },
  openrouter: {
    secret: "OPENROUTER_API_KEY",
    modele: "meta-llama/llama-3.3-70b-instruct:free",
    plafond: 40,   // 50 requetes/jour seulement pour un compte sans credit
    appeler: compatibleOpenAI("https://openrouter.ai/api/v1/chat/completions", "OPENROUTER_API_KEY"),
  },
  // payant : seulement s'il est nomme dans GUIDE_CHAINE
  claude: {
    secret: "ANTHROPIC_API_KEY",
    modele: "claude-haiku-5-5",
    plafond: 300,
    async appeler(ctx) {
      const adresse = String(ctx.env.MODE_ESSAI || "") === "1" && ctx.env.ASSISTANT_API_URL ? String(ctx.env.ASSISTANT_API_URL) : "https://api.anthropic.com/v1/messages";   // (faux serveur : bancs seulement)
      const corps = {
        model: ctx.modele,
        max_tokens: JETONS_REPONSE,
        system: [{ type: "text", text: ctx.systeme, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: ctx.utilisateur }],
      };
      if (/^claude-(haiku|sonnet|opus|fable)-5/.test(ctx.modele)) corps.output_config = { effort: "low" };
      const { r } = await postJson(ctx, adresse, { "x-api-key": ctx.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, corps);
      if (r?.stop_reason === "refusal") return { texte: "REFUS", reposMs: 0 };
      return { texte: sansRaisonnement((r?.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n")), reposMs: 0 };
    },
  },
};

// ---------------------------------------------------------------- reglages (variables)
const NOM_VALIDE = /^[a-z][a-z0-9]{1,15}$/;
const MAJ = (nom) => nom.toUpperCase();

// l'ordre voulu : GUIDE_CHAINE (« groq,gemini »), sans doublon, sans nom inconnu
export function ordreDeLaChaine(env, catalogue = FOURNISSEURS) {
  const brut = String(env?.GUIDE_CHAINE ?? "").trim();
  if (!brut) return [...ORDRE_DEFAUT].filter((n) => Object.hasOwn(catalogue, n));
  const vus = new Set();
  for (const n of brut.toLowerCase().split(/[\s,;]+/)) if (NOM_VALIDE.test(n) && Object.hasOwn(catalogue, n)) vus.add(n);
  return [...vus];
}

// le fournisseur a-t-il son secret / sa liaison ? (sinon il est saute)
export function disponible(f, env) {
  if (f.secret) return typeof env?.[f.secret] === "string" && env[f.secret].length > 0;
  if (f.liaison) return Boolean(env?.[f.liaison]);
  return true;
}
export const fournisseursDisponibles = (env, catalogue = FOURNISSEURS) => ordreDeLaChaine(env, catalogue).filter((n) => disponible(catalogue[n], env));

export const plafondDe = (nom, f, env) => Math.max(1, Number(env?.[`GUIDE_${MAJ(nom)}_PLAFOND`]) || f.plafond);
export const modeleDe = (nom, f, env) => String(env?.[`GUIDE_${MAJ(nom)}_MODELE`] || f.modele).slice(0, 80);

// ---------------------------------------------------------------- l'etat des disjoncteurs (en memoire de l'instance)
export const creerEtat = () => ({});
const dossier = (etat, nom) => (etat[nom] ??= { echecs: 0, coupeJusqua: 0, reposJusqua: 0 });

export function etatDuFournisseur(etat, nom, maintenant) {
  const d = dossier(etat, nom);
  if (d.coupeJusqua && maintenant >= d.coupeJusqua) { d.coupeJusqua = 0; d.echecs = ECHECS_MAX - 1; }   // refermé : un seul nouvel echec le recoupe
  if (d.coupeJusqua) return "coupe";
  if (d.reposJusqua && maintenant < d.reposJusqua) return "repos";
  return "libre";
}
const succes = (etat, nom) => { const d = dossier(etat, nom); d.echecs = 0; d.coupeJusqua = 0; };
const echec = (etat, nom, maintenant) => { const d = dossier(etat, nom); d.echecs++; if (d.echecs >= ECHECS_MAX) d.coupeJusqua = maintenant + COUPURE_MS; };
const repose = (etat, nom, maintenant, ms) => { if (ms > 0) dossier(etat, nom).reposJusqua = maintenant + Math.min(ms, REPOS_MAX_MS); };

// ---------------------------------------------------------------- la chaine
// options : { env, systeme, question, fiche?, compterJour(cle, max) -> Promise<bool>, etat, maintenant?, fetch?, catalogue?, journal? }
// rend { ok: true, reponse, fournisseur, horsJeu?, refus? }  ou  { ok: false, essais: [{ nom, issue }] }   (issue : un code, jamais un message)
export async function executerChaine(o) {
  const env = o.env || {};
  const catalogue = o.catalogue || FOURNISSEURS;
  const maintenant = o.maintenant || Date.now;
  const journal = o.journal || ((nom, code) => console.error("guide-ia :", nom, code));
  const compterJour = o.compterJour || (async () => true);
  const etat = o.etat || creerEtat();
  const debut = maintenant();
  const total = Math.max(1000, Number(env.GUIDE_DELAI_TOTAL) || DELAI_TOTAL_MS);
  const parFournisseur = Math.max(500, Number(env.GUIDE_DELAI_FOURNISSEUR) || DELAI_FOURNISSEUR_MS);
  const essais = [];

  for (const nom of ordreDeLaChaine(env, catalogue)) {
    const f = catalogue[nom];
    if (!disponible(f, env)) { essais.push({ nom, issue: "absent" }); continue; }
    const s = etatDuFournisseur(etat, nom, maintenant());
    if (s !== "libre") { essais.push({ nom, issue: s }); continue; }
    const restant = total - (maintenant() - debut);
    if (restant < DELAI_MIN_MS) { essais.push({ nom, issue: "delai" }); break; }
    let permis = false;
    try { permis = await compterJour(`guide-ia:${nom}`, plafondDe(nom, f, env)); } catch { permis = false; }   // base en panne : prudence (Workers AI est facture au-dela)
    if (!permis) { essais.push({ nom, issue: "plafond" }); continue; }

    const delai = Math.min(restant, parFournisseur);
    const controle = new AbortController();
    const minuteur = setTimeout(() => controle.abort(), delai);
    try {
      const { texte, reposMs } = await f.appeler({
        env, modele: modeleDe(nom, f, env), systeme: o.systeme, utilisateur: messageUtilisateur(o, nom), signal: controle.signal, fetch: o.fetch || globalThis.fetch,
      });
      repose(etat, nom, maintenant(), reposMs);
      const brut = sansRaisonnement(texte);   // filet : meme si un fournisseur oublie de le faire
      if (!brut) throw new ErreurFournisseur("vide");
      succes(etat, nom);
      if (brut.includes(HORS_JEU)) { essais.push({ nom, issue: "ok" }); return { ok: true, fournisseur: nom, horsJeu: true, essais }; }
      const fin = filtrerReponse(brut);   // REFUS / fuite de la consigne : pas une panne, le guide repond par son refus ou par la base
      essais.push({ nom, issue: "ok" });
      if (fin.repli) return { ok: true, fournisseur: nom, refus: true, essais };
      return { ok: true, fournisseur: nom, reponse: fin.reponse, essais };
    } catch (e) {
      const delaiDepasse = controle.signal.aborted || e?.name === "AbortError" || e?.name === "TimeoutError" || e?.code === "delai";
      let code;
      if (e instanceof ErreurFournisseur && e.limite) { code = "limite"; repose(etat, nom, maintenant(), e.reposMs || 60_000); }   // pas un echec grave
      else {
        code = delaiDepasse ? "delai" : e instanceof ErreurFournisseur ? e.code : "panne";
        echec(etat, nom, maintenant());
      }
      essais.push({ nom, issue: code });
      journal(nom, code);   // un code seulement
    } finally {
      clearTimeout(minuteur);
    }
  }
  return { ok: false, essais };
}
