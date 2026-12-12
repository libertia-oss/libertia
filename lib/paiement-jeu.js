// Achat de monnaie du JEU (des « F » fictifs) par paiement reel. Interface ISOLEE : tout ce qui parle au prestataire de
// paiement (GeniusPay) est ici ; le reste du site ne connait que creerPaiement / verifierSignature / etatPaiement.
//
// Principes :
//  - JAMAIS de credit sur la seule parole du navigateur ni du webhook : on credite apres (1) un webhook SIGNE puis
//    (2) une RELECTURE de l'etat aupres du prestataire (serveur-a-serveur), une seule fois par reference (idempotence) ;
//  - aucun appel n'est rejoue apres qu'une requete a abouti (pas de double debit) : creerPaiement ne reessaie jamais ;
//  - un journal de chaque transaction (table jeu_achats, colonne journal) ;
//  - des forfaits parametrables (FORFAITS_JEU) ;
//  - un mode simulation pour les bancs d'essai (PAIEMENT_SIMULATION = "1", seulement avec MODE_ESSAI = "1" et sans cle de paiement) ;
//  - un interrupteur general : ACHATS_ACTIFS = "1" (sinon tout est ferme).
//  - La monnaie du jeu ne se retire JAMAIS en argent reel.
//
// Variables d'environnement (Cloudflare Pages > Parametres > Variables et secrets) : voir docs/ville-commerciale/MISE_EN_SERVICE.md
//   ACHATS_ACTIFS, GENIUSPAY_CLE_PUBLIQUE (en-tete X-API-Key), GENIUSPAY_CLE_SECRETE (X-API-Secret), GENIUSPAY_WEBHOOK_SECRET,
//   GENIUSPAY_API_URL (defaut https://pay.genius.ci/api/v1/merchant), FORFAITS_JEU, DOMAINE,
//   et, seulement si GeniusPay le demande : GENIUSPAY_CHEMIN_CREER, GENIUSPAY_CHEMIN_ETAT, GENIUSPAY_ENTETE_SIGNATURE.
// Contrat d'API : recoupe avec la documentation publique de GeniusPay et des integrations tierces (voir PAIEMENTS.md,
// qui liste aussi les points restant a confirmer aupres du support GeniusPay).

export const URL_API_DEFAUT = "https://pay.genius.ci/api/v1/merchant";
export const MONTANT_MINI = 200;              // minimum d'un paiement GeniusPay (XOF)
export const DELAI_APPEL_MS = 15000;
export const TOLERANCE_HORODATAGE_S = 300;

export const FORFAITS_DEFAUT = [
  { id: "p500", nom: "Petit coup de pouce", prix: 500, credits: 150000 },
  { id: "p1000", nom: "Sac de billets", prix: 1000, credits: 350000 },
  { id: "p2500", nom: "Valise de billets", prix: 2500, credits: 1000000 },
  { id: "p5000", nom: "Coffre du Plateau", prix: 5000, credits: 2200000 },
  { id: "p10000", nom: "Fortune de Libertia", prix: 10000, credits: 4800000 },
];

// Le montant libre : le joueur tape son prix (en FCFA), le SERVEUR calcule l'argent du jeu au taux du plus gros forfait
// qu'il atteint (en dessous du plus petit : le taux du plus petit). Jamais un taux venu du navigateur.
export const MONTANT_LIBRE_MAX = 200000;                 // 200 000 FCFA = 96 M F du jeu : sous le plafond du serveur (100 M par credit, ville-achats.js)
export function forfaitLibre(prix, liste = FORFAITS_DEFAUT) {
  const p = Number(prix);
  if (!Number.isInteger(p) || p < MONTANT_MINI || p > MONTANT_LIBRE_MAX) return null;
  const tries = [...liste].filter((f) => f.prix > 0 && f.credits > 0).sort((a, b) => a.prix - b.prix);
  if (!tries.length) return null;
  const palier = tries.filter((f) => f.prix <= p).pop() || tries[0];
  return { id: "libre", nom: "Montant libre", prix: p, credits: Math.floor((p * palier.credits) / palier.prix) };
}

// Le plus petit montant (FCFA, entier) qui rapporte AU MOINS `credits` d'argent du jeu (pour payer un article qui manque : voiture,
// animal, bijou...). Le calcul est celui du serveur (forfaitLibre, croissant avec le montant) ; null si l'article depasse le plafond.
export function montantPour(credits, liste = FORFAITS_DEFAUT) {
  const c = Math.ceil(Number(credits));
  if (!Number.isFinite(c) || c <= 0) return null;
  if ((forfaitLibre(MONTANT_LIBRE_MAX, liste)?.credits || 0) < c) return null;
  let bas = MONTANT_MINI; let haut = MONTANT_LIBRE_MAX;
  while (bas < haut) { const mil = Math.floor((bas + haut) / 2); if ((forfaitLibre(mil, liste)?.credits || 0) >= c) haut = mil; else bas = mil + 1; }
  return bas;
}

// Consignes affichees au joueur : la page de choix GeniusPay propose tous les moyens, mais certains sont caches ou
// refuses selon l'operateur (constats faits en production sur un autre site avec la meme passerelle).
export const CONSIGNES_PAIEMENT = [
  "Sur la page de paiement, choisissez votre moyen : Wave, Orange Money ou MTN Money (MTN : utilisez un vrai numéro MTN).",
  "Carte bancaire : choisissez « Carte Internationale (Stripe) » sur la page de paiement.",
  "Moov Money : si Moov n’est pas proposé, payez avec Wave, Orange ou MTN, ou par carte.",
];

export const achatsActifs = (env) => String(env.ACHATS_ACTIFS || "") === "1";
// la simulation ne s'allume jamais s'il y a une vraie cle de paiement : impossible de la laisser par erreur en production
export const simulation = (env) => String(env.PAIEMENT_SIMULATION || "") === "1" && String(env.MODE_ESSAI || "") === "1" && !env.GENIUSPAY_CLE_SECRETE;
export const configure = (env) => Boolean(env.GENIUSPAY_CLE_PUBLIQUE && env.GENIUSPAY_CLE_SECRETE && env.GENIUSPAY_WEBHOOK_SECRET && baseApi(env));

// adresse de base de l'API : https obligatoire (http seulement vers la machine locale, pour les bancs d'essai)
export function baseApi(env) {
  const u = String(env.GENIUSPAY_API_URL || URL_API_DEFAUT).trim().replace(/\/+$/, "");
  return /^https:\/\//i.test(u) || /^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(u) ? u : "";
}

export function forfaits(env) {
  try {
    const l = JSON.parse(env.FORFAITS_JEU || "null");
    if (Array.isArray(l) && l.length) {
      const bons = l.filter((f) => f && /^[a-z0-9-]{1,20}$/.test(f.id) && Number.isInteger(f.prix) && f.prix >= MONTANT_MINI && Number.isInteger(f.credits) && f.credits > 0 && f.credits <= 100000000)
        .map((f) => ({ id: f.id, nom: String(f.nom || f.id).slice(0, 40), prix: f.prix, credits: f.credits }));
      if (bons.length) return bons;
    }
  } catch { /* JSON invalide : forfaits par defaut */ }
  return FORFAITS_DEFAUT;
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function hmac(secret, texte) {
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(texte)));
}
// comparaison a temps constant (pas de fuite par la duree)
function egal(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const entete = (request, noms) => { for (const n of noms) { const v = n && request.headers.get(n); if (v) return String(v); } return ""; };

// Le webhook est-il bien signe par le prestataire ? Le schema exact n'est pas tranche par la documentation publique
// (voir PAIEMENTS.md) : on accepte les DEUX formes connues, toutes deux en HMAC SHA-256 hexadecimal avec le secret du webhook :
//   a) signature du corps brut seul ;  b) signature de « horodatage.corps » (fenetre de 5 minutes).
// Un faussaire ne sait fabriquer ni l'une ni l'autre sans le secret ; et de toute facon le credit exige ensuite la relecture de l'etat.
export async function verifierSignature(env, request, corpsBrut, maintenantMs = Date.now()) {
  if (simulation(env)) return true;
  if (!env.GENIUSPAY_WEBHOOK_SECRET) return false;
  let recue = entete(request, [env.GENIUSPAY_ENTETE_SIGNATURE, "x-geniuspay-signature", "x-webhook-signature", "x-signature"]).trim();
  const v1 = recue.match(/(?:^|[,\s])v1=([0-9a-fA-F]+)/);              // forme « t=...,v1=... »
  recue = (v1 ? v1[1] : recue.replace(/^sha256=/i, "")).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(recue)) return false;
  const secret = env.GENIUSPAY_WEBHOOK_SECRET;
  if (egal(recue, await hmac(secret, corpsBrut))) return true;
  const horo = entete(request, ["x-geniuspay-timestamp", "x-webhook-timestamp", "x-timestamp"]).trim();
  if (/^\d{9,16}$/.test(horo)) {
    let t = Number(horo);
    if (t > 1e11) t /= 1000;                                            // millisecondes -> secondes
    if (Math.abs(maintenantMs / 1000 - t) <= TOLERANCE_HORODATAGE_S) return egal(recue, await hmac(secret, `${horo}.${corpsBrut}`));
  }
  return false;
}

const enteteApi = (env) => ({ accept: "application/json", "x-api-key": env.GENIUSPAY_CLE_PUBLIQUE, "x-api-secret": env.GENIUSPAY_CLE_SECRETE });

// Creer un paiement chez le prestataire : renvoie { id, url } (id = la reference GeniusPay, url = la page de choix du moyen de paiement).
// On NE FORCE PAS la passerelle ni le moyen de paiement (« stripe » est refuse par l'API ; Moov est mal servi) : la page de choix s'en charge.
// Jamais de nouvel essai automatique : une requete peut avoir abouti meme si la reponse s'est perdue (risque de double paiement).
export async function creerPaiement(env, { reference, forfait, email, origine }) {
  if (simulation(env)) return { id: `sim-${reference}`, url: `${origine}/api/jeu/achat-simule?ref=${encodeURIComponent(reference)}` };
  if (!configure(env)) throw new Error("paiement non configure");
  const r = await fetch(`${baseApi(env)}${env.GENIUSPAY_CHEMIN_CREER || "/payments"}`, {
    method: "POST",
    headers: { ...enteteApi(env), "content-type": "application/json", "idempotency-key": reference },
    body: JSON.stringify({
      amount: forfait.prix, currency: "XOF", description: (forfait.description || `${forfait.nom} (monnaie du jeu)`).slice(0, 200),
      customer: { email },
      success_url: `${origine}/villa/?achat=${encodeURIComponent(reference)}`, error_url: `${origine}/villa/?achat=annule`,
      metadata: { reference, forfait: forfait.id },
    }),
    redirect: "manual",
    signal: AbortSignal.timeout(DELAI_APPEL_MS),
  });
  const d = await r.json().catch(() => ({}));
  // la raison donnee par le prestataire (code et message, jamais de cle) : pour comprendre un refus dans les journaux
  if (!r.ok) throw new Error(`creation refusee (${r.status}) ${JSON.stringify(d?.error || d?.message || d?.errors || "").slice(0, 300)}`);
  const p = d.data || d;
  const id = p.reference || p.id;
  const url = String(p.checkout_url || p.payment_url || "");
  if (!id || !/^https:\/\//i.test(url) && !(simulationLocale(url))) throw new Error("reponse du prestataire incomplete");
  return { id: String(id).slice(0, 120), url };
}
const simulationLocale = (u) => /^http:\/\/(127\.0\.0\.1|localhost)[:/]/i.test(u);

const PAYE = ["completed", "success", "succeeded", "successful", "paid"];
const ECHOUE = ["failed", "cancelled", "canceled", "expired", "refused", "declined", "rejected"];

// Lire l'etat d'un paiement aupres du prestataire (serveur-a-serveur) :
// { statut: "paye" | "echoue" | "rembourse" | "en_attente" | "inconnu", montant, devise, reference, referenceAchat }
// « inconnu » = on n'a pas pu lire (reseau, 5xx) : jamais de credit dans ce cas.
export async function etatPaiement(env, idFournisseur) {
  if (simulation(env)) return { statut: String(idFournisseur).startsWith("sim-") ? "paye" : "echoue" };
  if (!configure(env) || !idFournisseur) return { statut: "inconnu" };
  const chemin = (env.GENIUSPAY_CHEMIN_ETAT || "/payments/{id}").replace("{id}", encodeURIComponent(idFournisseur));
  let r;
  try { r = await fetch(`${baseApi(env)}${chemin}`, { headers: enteteApi(env), redirect: "manual", signal: AbortSignal.timeout(DELAI_APPEL_MS) }); }
  catch { return { statut: "inconnu" }; }
  if (!r.ok) return { statut: "inconnu" };
  const d = await r.json().catch(() => ({}));
  const p = d.data || d;
  const s = String(p.status || p.statut || "").toLowerCase();
  const montant = typeof p.amount === "number" ? p.amount : /^\d+(\.\d{1,2})?$/.test(String(p.amount ?? "")) ? Number(p.amount) : null;
  const infos = { montant, devise: p.currency ? String(p.currency).toUpperCase() : null, reference: p.reference ? String(p.reference) : null, referenceAchat: p.metadata?.reference ? String(p.metadata.reference) : null };
  if (PAYE.includes(s)) return { statut: "paye", ...infos };
  if (ECHOUE.includes(s)) return { statut: "echoue", ...infos };
  if (s === "refunded") return { statut: "rembourse", ...infos };
  return { statut: "en_attente", ...infos };
}

export const SCHEMA_ACHATS = [
  `CREATE TABLE IF NOT EXISTS jeu_achats (
    reference TEXT PRIMARY KEY,
    membre_id INTEGER NOT NULL,
    forfait TEXT NOT NULL,
    prix INTEGER NOT NULL,
    credits INTEGER NOT NULL,
    statut TEXT NOT NULL,
    fournisseur_id TEXT,
    cree_le TEXT NOT NULL,
    confirme_le TEXT,
    credite_le TEXT,
    journal TEXT NOT NULL DEFAULT '[]'
  )`,
  `CREATE INDEX IF NOT EXISTS jeu_achats_membre ON jeu_achats (membre_id)`,
];
