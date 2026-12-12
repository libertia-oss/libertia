// L'appli « 💳 Recharger » : acheter de la monnaie du JEU par paiement reel (ferme tant que ACHATS_ACTIFS n'est pas mis).
// Le navigateur ne credite jamais rien : il envoie vers la page de paiement, puis demande l'etat ; le site credite apres
// confirmation serveur-a-serveur du prestataire (functions/api/jeu/).
import * as Vie from "../lib/jeux/vie.js";
import { forfaitLibre, montantPour } from "../lib/paiement-jeu.js";
import { h } from "./interface.js";

const f = Vie.francs;

async function api(chemin, corps) {
  const r = await fetch(chemin, corps ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) } : {});
  return r.json().catch(() => ({ ok: false, message: "Réponse illisible." }));
}

export async function ouvrirAchats(m) {
  const corps = h("div", { class: "achats comptoir" }, h("p", { class: "note", texte: "Chargement…" }));
  m.ui.ouvrirPanneau("💳 Recharger (argent du jeu)", corps, {});
  const d = await api("/api/jeu/achat");
  if (!d.ok) { corps.replaceChildren(h("p", { class: "alerte", texte: d.message || "Indisponible." })); return; }
  if (!d.ouverts) { corps.replaceChildren(h("p", { class: "note", texte: "Les achats ne sont pas encore ouverts. L’argent du jeu se gagne aussi en jouant, en travaillant et en révisant !" })); return; }
  const caseOk = h("input", { type: "checkbox", "aria-label": "J’accepte les conditions de vente" });
  // un seul paiement a la fois : tous les boutons se grisent des le premier clic (et se rallument si le paiement ne part pas)
  const boutons = [];
  let enCours = false;
  const acheter = async (corpsAchat) => {
    if (enCours) return;
    if (!caseOk.checked) { m.ui.toast("💳", "Cochez d’abord les conditions de vente.", 2500); return; }
    enCours = true;
    for (const b of boutons) { b.disabled = true; }
    const r = await api("/api/jeu/achat", { ...corpsAchat, conditions: true });
    if (!r.ok) {
      enCours = false;
      for (const b of boutons) { b.disabled = false; }
      m.ui.toast("💳 Achat", r.message || "Impossible pour le moment.", 4000);
      return;
    }
    try { sessionStorage.setItem("achat-en-cours", r.reference); } catch { /* stockage bloque */ }
    location.href = r.url;                       // la page de paiement du prestataire (ou la simulation en essai)
  };
  const bouton = (texte, corpsAchat) => { const b = h("button", { class: "b b-or", type: "button", texte, onclick: () => acheter(corpsAchat()) }); boutons.push(b); return b; };
  // le montant libre : l'apercu utilise le meme calcul que le serveur (qui refait le sien et fait foi)
  const libre = d.libre || { mini: 200, maxi: 200000 };
  const saisie = h("input", { type: "number", min: String(libre.mini), max: String(libre.maxi), step: "1", inputmode: "numeric", placeholder: "Montant en FCFA", "aria-label": "Montant en FCFA" });
  const apercu = h("small", { texte: `Entre ${libre.mini.toLocaleString("fr-FR")} et ${libre.maxi.toLocaleString("fr-FR")} FCFA.` });
  const boutonLibre = bouton("Acheter", () => ({ forfait: "libre", prix: Number(saisie.value) }));
  const majLibre = () => {
    const x = forfaitLibre(Number(saisie.value), d.forfaits);
    apercu.textContent = x ? `= ${f(x.credits)} dans le jeu` : `Entre ${libre.mini.toLocaleString("fr-FR")} et ${libre.maxi.toLocaleString("fr-FR")} FCFA (nombre entier).`;
    if (!enCours) boutonLibre.disabled = x ? false : true;
  };
  saisie.addEventListener("input", majLibre);
  majLibre();
  corps.replaceChildren(
    h("p", { class: "note", texte: "Vous achetez de l’argent du JEU : il sert uniquement dans le jeu, ne se retire jamais en argent réel, ne s’échange pas contre de l’argent réel et n’est pas remboursable une fois crédité." }),
    ...(d.consignes || []).map((c) => h("p", { class: "note", texte: `ℹ️ ${c}` })),
    h("label", { class: "case" }, caseOk, " J’ai lu et j’accepte ces conditions de vente."),
    h("ul", { class: "articles" }, ...d.forfaits.map((x) => h("li", {},
      h("span", { texte: `${x.nom} · ${f(x.credits)} dans le jeu` }),
      h("b", { texte: `${x.prix.toLocaleString("fr-FR")} FCFA` }),
      bouton("Acheter", () => ({ forfait: x.id }))))),
    h("h4", { texte: "Ou choisissez votre montant" }),
    h("ul", { class: "articles" }, h("li", {}, saisie, apercu, boutonLibre)),
    d.achats?.length ? h("div", {}, h("h4", { texte: "Mes achats" }), h("ul", { class: "articles" }, ...d.achats.map((a) => h("li", {},
      h("span", { texte: String(a.forfait).startsWith("rue:") ? `🛣️ Nom de rue · ${a.prix.toLocaleString("fr-FR")} FCFA` : String(a.forfait).startsWith("pub:") ? `📣 Publicité · ${a.prix.toLocaleString("fr-FR")} FCFA` : `${a.forfait} · ${f(a.credits)}` }),
      h("small", { texte: a.credite ? "✅ crédité" : a.statut === "echoue" ? "❌ échoué" : a.statut === "expire" ? "⌛ expiré" : "⏳ en attente de confirmation" })))))
      : "");
}

// au retour de la page de paiement (/villa/?achat=REF) : on demande l'etat (le site verifie aupres du prestataire)
export async function suivreRetour(m) {
  const ref = new URLSearchParams(location.search).get("achat");
  if (!ref || ref === "annule") { if (ref === "annule") m.ui.toast("💳 Paiement annulé", "Rien n’a été débité.", 4000); return; }
  for (let essai = 0; essai < 6; essai++) {
    const r = await api(`/api/jeu/achat?ref=${encodeURIComponent(ref)}`);
    if (r.ok && r.achat?.credite && String(r.achat.forfait).startsWith("pub:")) { m.ui.banniere("📣 Paiement confirmé", "Votre annonce est en ligne. Merci !", { dore: true, duree: 8000 }); return; }
    if (r.ok && r.achat?.credite && String(r.achat.forfait).startsWith("rue:")) { m.ui.banniere("🛣️ Paiement confirmé", "Votre nom de rue s’affiche sur les plaques et la carte. Merci !", { dore: true, duree: 8000 }); return; }
    if (r.ok && r.achat?.credite) { m.ui.banniere("💳 Achat confirmé", `${f(r.achat.credits)} ajoutés à votre compte. Merci !`, { dore: true, duree: 8000 }); achatApres(m, ref); return; }
    if (r.ok && (r.achat?.statut === "echoue" || r.achat?.statut === "expire")) { m.ui.toast("💳 Paiement refusé", "Rien n’a été crédité.", 5000); return; }
    await new Promise((res) => setTimeout(res, 3000 + essai * 2000));
  }
  m.ui.toast("💳 Paiement en cours de confirmation", "Le crédit arrivera dès que le paiement sera confirmé (appli Recharger).", 6000);
}

// ---------------------------------------------------------------- payer un ARTICLE par Mobile Money (Wave, Orange, MTN, carte)
// Il manque de l'argent pour une voiture, un animal, un bijou : on paie juste ce qui manque (le plus petit montant qui le couvre, calcule
// comme le serveur), l'argent du jeu arrive, puis l'achat se fait tout seul au retour (le serveur reverifie TOUT : lieu, niveau, prix).
// article : { nom, prix (F du jeu), action (le message « vie » de l'achat, ex. { action: "vehicule", vehicule: "gt" }) }
const CLE_APRES = "villa-achat-apres";
export async function payerArticle(m, article) {
  const argent = m.vieVille?.vie?.argent || 0;
  const manque = Math.max(0, article.prix - argent);
  const corps = h("div", { class: "achats comptoir" }, h("p", { class: "note", texte: "Chargement…" }));
  m.ui.ouvrirPanneau(`📱 Payer : ${article.nom}`, corps, {});
  const d = await api("/api/jeu/achat");
  if (!d.ok || !d.ouverts) { corps.replaceChildren(h("p", { class: "note", texte: d.message || "Le paiement mobile n’est pas encore ouvert. L’argent du jeu se gagne aussi en jouant et en travaillant !" })); return; }
  const fcfa = montantPour(manque, d.forfaits);
  if (!fcfa) { corps.replaceChildren(h("p", { class: "alerte", texte: "Cet article dépasse le plafond d’un paiement : gagnez d’abord une partie de son prix dans le jeu." })); return; }
  const x = forfaitLibre(fcfa, d.forfaits);
  const caseOk = h("input", { type: "checkbox", "aria-label": "J’accepte les conditions de vente" });
  const bouton = h("button", { class: "b b-or", type: "button", texte: `Payer ${fcfa.toLocaleString("fr-FR")} FCFA` });
  bouton.onclick = async () => {
    if (!caseOk.checked) { m.ui.toast("💳", "Cochez d’abord les conditions de vente.", 2500); return; }
    bouton.disabled = true;
    const r = await api("/api/jeu/achat", { forfait: "libre", prix: fcfa, conditions: true });
    if (!r.ok) { bouton.disabled = false; m.ui.toast("💳 Paiement", r.message || "Impossible pour le moment.", 4000); return; }
    try { localStorage.setItem(CLE_APRES, JSON.stringify({ nom: article.nom, action: article.action, ref: r.reference, t: Date.now() })); sessionStorage.setItem("achat-en-cours", r.reference); } catch { /* stockage bloque */ }
    location.href = r.url;
  };
  corps.replaceChildren(
    h("p", { class: "note", texte: `Il vous manque ${f(manque)} pour « ${article.nom} ». Payez ${fcfa.toLocaleString("fr-FR")} FCFA avec votre téléphone : ${f(x.credits)} arrivent dans le jeu, puis l’achat se fait automatiquement à votre retour.` }),
    h("p", { class: "note", texte: "Argent du JEU uniquement : il ne se retire jamais en argent réel et n’est pas remboursable une fois crédité." }),
    ...(d.consignes || []).map((c) => h("p", { class: "note", texte: `ℹ️ ${c}` })),
    h("label", { class: "case" }, caseOk, " J’ai lu et j’accepte ces conditions de vente."),
    bouton);
}
// au retour d'un paiement confirme : l'achat en attente part (une seule fois, s'il a moins de 2 heures)
export function achatApres(m, ref) {
  let a = null;
  try { a = JSON.parse(localStorage.getItem(CLE_APRES) || "null"); localStorage.removeItem(CLE_APRES); } catch { /* stockage bloque */ }
  if (!a || a.ref !== ref || Date.now() - a.t > 2 * 3600000 || !a.action || typeof a.action !== "object") return;
  setTimeout(() => {
    m.reseau.envoyer({ t: "vie", ...a.action });
    m.ui.toast(`🛒 ${a.nom}`, "Achat en cours… (s’il faut être au magasin, retournez-y : votre argent est sur votre compte)", 5000);
  }, 2500);
}
