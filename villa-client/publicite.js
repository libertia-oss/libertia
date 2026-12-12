// La publicite payee : l'appli « 📣 Pub » (acheter une annonce), les ecrans geants en ville (ecrans-geants.js),
// la banniere du telephone, et l'outil de l'admin (valider, refuser, retirer). Le serveur : villa-serveur/ville-pub.js.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Pub from "../lib/jeux/publicite.js";
import { h } from "./interface.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });
const fcfa = (n) => `${Number(n).toLocaleString("fr-FR")} FCFA`;
async function api(chemin, corps) {
  const r = await fetch(chemin, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) });
  return r.json().catch(() => ({ ok: false, message: "Réponse illisible." }));
}

// ---------------------------------------------------------------- les ecrans geants de la ville
// Appele quand la liste des annonces arrive (et a l'entree en ville) : les ecrans sont crees une fois par ville construite
// (ecrans-geants.js : sur les facades des boulevards, jamais dans une rue) et repeints avec les annonces en cours.
export async function majPancartes(m, actives) {
  const vv = m.vieVille;
  if (!vv?.ville || !m.scene) return;
  const liste = (actives || []).filter((p) => p.genre === "pancarte");
  if (!vv.ecransPub || vv.ecransPub.ville !== vv.ville) {
    vv.ecransPub?.liberer();
    vv.ecransPub = null;
    const { installerEcrans } = await import("./ecrans-geants.js");
    if (vv.ecransPub) { vv.ecransPub.annonces(liste); return; }   // une autre demande l'a installe pendant le chargement
    const e = installerEcrans(m, vv.ville);
    e.ville = vv.ville;
    vv.ecransPub = e;
    const ancienne = vv.ville.maj;
    vv.ville.maj = (dt, t) => { ancienne(dt, t); e.maj(dt); };
  }
  vv.ecransPub.annonces(liste);
}

// la banniere du telephone (accueil) : une annonce au hasard parmi celles du genre « telephone »
export function banniereTelephone(m) {
  const liste = (m.vieVille?.pubs || []).filter((p) => p.genre === "telephone");
  if (!liste.length) return null;
  const a = liste[Math.floor(Date.now() / Pub.ROTATION_MS) % liste.length];
  return h("div", { class: "banniere-pub", style: { background: a.couleur } }, h("b", { texte: `${a.emoji ? `${a.emoji} ` : ""}${a.texte}` }), h("small", { texte: `Annonce · ${a.nom}` }));
}

// ---------------------------------------------------------------- l'appli « 📣 Pub »
export function ouvrirPub(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "pub comptoir" });
  let genre = "pancarte";
  let couleur = Pub.COULEURS[0];
  let miennes = [];
  const texte = h("input", { type: "text", maxlength: String(Pub.TEXTE_MAX), placeholder: "Votre annonce (ex. : Garba chez Koffi, le meilleur !)", "aria-label": "Texte de l’annonce" });
  const emoji = h("input", { type: "text", maxlength: "4", placeholder: "🍛", "aria-label": "Emoji", style: { width: "4em" } });
  const admin = Boolean(m.estAdmin);
  let duree = Pub.DUREES[0];
  const conditions = h("input", { type: "checkbox", "aria-label": "J’accepte les conditions" });
  const prix = h("b", {});
  // admin : argent du jeu (ancien circuit) ; joueur : prix FCFA du catalogue (le serveur le fixe, le navigateur ne l'envoie jamais)
  const majPrix = () => { prix.textContent = admin ? f(Pub.prixPub(genre, duree)) : fcfa(Pub.prixFcfa(genre, duree)); };
  // un seul paiement a la fois : le bouton se grise des le premier clic (il se rallume si le paiement ne part pas)
  const payer = async (bouton) => {
    if (bouton.disabled) return;
    if (!conditions.checked) { m.ui.toast("📣 Publicité", "Cochez d’abord que vous comprenez le paiement en argent réel.", 3500); return; }
    bouton.disabled = true;
    const rep = await api("/api/jeu/pub-payer", { genre, jours: duree, texte: texte.value, emoji: emoji.value, couleur, ville: m.villeId || "afrique", conditions: true });
    if (!rep.ok) { bouton.disabled = false; m.ui.toast("📣 Paiement", rep.message || "Impossible pour le moment.", 4500); return; }
    try { sessionStorage.setItem("achat-en-cours", rep.reference); } catch { /* stockage bloque */ }
    location.href = rep.url;                       // la page de paiement du prestataire (ou la simulation en essai)
  };
  const dessiner = () => {
    majPrix();
    corps.replaceChildren(
      h("p", { class: "note", texte: admin ? "Faites connaître votre entreprise, votre groupe ou votre événement. (Admin : payé en argent du jeu.)" : "Faites connaître votre entreprise, votre groupe ou votre événement. Paiement en argent réel (Wave, Orange Money, MTN, carte) ; l’annonce paraît dès que le paiement est confirmé." }),
      h("div", { class: "rayons" }, ...Object.entries(Pub.GENRES).map(([k, G]) => h("button", { class: `puce-rayon${genre === k ? " actif" : ""}`, type: "button", texte: admin ? `${G.emoji} ${G.nom} · ${f(G.parJour)}/j` : `${G.emoji} ${G.nom} · dès ${fcfa(Pub.prixFcfa(k, 1))}`, onclick: () => { genre = k; dessiner(); } }))),
      h("div", { class: "rangee" }, emoji, texte),
      h("div", { class: "rayons" }, ...Pub.COULEURS.map((c) => h("button", { class: `puce-rayon${couleur === c ? " actif" : ""}`, type: "button", title: c, style: { background: c, minWidth: "2.2em" }, texte: couleur === c ? "✓" : " ", onclick: () => { couleur = c; dessiner(); } }))),
      h("div", { class: "rayons" }, ...Pub.DUREES.map((j) => h("button", { class: `puce-rayon${duree === j ? " actif" : ""}`, type: "button", texte: `${j} jour${j > 1 ? "s" : ""} · ${admin ? f(Pub.prixPub(genre, j)) : fcfa(Pub.prixFcfa(genre, j))}`, onclick: () => { duree = j; dessiner(); } }))),
      h("div", { class: "rangee" }, h("span", {}, "Prix : ", prix)),
      admin ? h("button", { class: "b b-or", type: "button", texte: "📣 Publier (argent du jeu)", onclick: () => envoyer(m, { action: "pub-acheter", genre, texte: texte.value, emoji: emoji.value, couleur, jours: duree }) })
        : h("div", {},
          h("label", { class: "case" }, conditions, " Je comprends : l’annonce se paie en argent réel et n’est pas remboursable une fois en ligne."),
          h("button", { class: "b b-or", type: "button", texte: "💳 Payer et publier", onclick: (ev) => payer(ev.currentTarget) })),
      h("h4", { texte: "Mes annonces" }),
      miennes.length ? h("ul", { class: "articles" }, ...miennes.map((p) => h("li", {},
        h("span", { texte: `${Pub.GENRES[p.genre]?.emoji || ""} ${p.texte}` }),
        h("small", { texte: p.statut === "active" ? `en ligne jusqu’au ${new Date(p.fin).toLocaleDateString("fr-FR")}` : p.statut === "reservee" ? "en attente de paiement" : "en attente de validation" }),
        h("button", { class: "b", type: "button", texte: "Retirer", onclick: () => { if (p.statut !== "reservee" && confirm("Retirer cette annonce ? (pas de remboursement)")) envoyer(m, { action: "pub-retirer", id: p.id }); } }))))
        : h("p", { class: "note", texte: "Aucune annonce." }));
  };
  vv.ecouter("pubs", "appli", (msg) => { if (msg.miennes) miennes = msg.miennes; dessiner(); });
  dessiner();
  envoyer(m, { action: "pub-liste" });
  m.ui.ouvrirPanneau("📣 Publicité", corps, {});
}

// ---------------------------------------------------------------- l'outil de l'admin
export function ouvrirPubAdmin(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "pub comptoir" }, h("p", { texte: "Chargement…" }));
  vv.ecouter("pubs", "admin", (msg) => {
    if (!msg.admin) return;
    corps.replaceChildren(h("p", { class: "note", texte: "Validez les annonces (elles paraissent aussitôt) ou refusez-les (remboursées)." }),
      msg.admin.length ? h("ul", { class: "articles" }, ...msg.admin.map((p) => h("li", {},
        h("span", { texte: `${Pub.GENRES[p.genre]?.emoji || ""} « ${p.texte} » · ${p.nom} · ${p.jours} j · ${f(p.prix)}` }),
        p.statut === "attente"
          ? h("div", { class: "rangee" }, h("button", { class: "b b-plein", type: "button", texte: "Valider", onclick: () => envoyer(m, { action: "pub-valider", id: p.id }) }), h("button", { class: "b b-danger", type: "button", texte: "Refuser", onclick: () => envoyer(m, { action: "pub-refuser", id: p.id }) }))
          : h("button", { class: "b", type: "button", texte: "Retirer", onclick: () => envoyer(m, { action: "pub-retirer", id: p.id }) }))))
        : h("p", { texte: "Aucune annonce." }));
  });
  envoyer(m, { action: "pub-admin" });
  m.ui.ouvrirPanneau("📣 Publicités (admin)", corps, { large: true });
}
