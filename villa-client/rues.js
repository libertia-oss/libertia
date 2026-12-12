// Le nom de rue aux encheres, cote navigateur : l'appli « 🛣️ Rues » (encherir, nommer sa rue, payer), les plaques de rue de la
// ville (qui montrent le nom choisi) et le nom sur la carte. Le navigateur ne decide de rien : il demande, le serveur de la villa
// (villa-serveur/ville-encheres.js) tranche, et le paiement passe par le circuit d'achat du site (functions/api/jeu/rue-payer.js).
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Mesh, SRGBColorSpace } from "three";
import * as V from "../lib/jeux/ville.js";
import * as R from "../lib/jeux/encheres-rues.js";
import { matiere } from "./graphisme.js";
import { h } from "./interface.js";

const F = (n) => `${Number(n).toLocaleString("fr-FR")} FCFA`;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });
async function api(chemin, corps) {
  const r = await fetch(chemin, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) });
  return r.json().catch(() => ({ ok: false, message: "Réponse illisible." }));
}

// ---------------------------------------------------------------- le nom affiche d'une rue
export const nomAffiche = (vv, nom) => vv?.nomsRues?.[R.identifiant(nom)]?.texte || nom;
export function majNomsRues(m, noms) {
  const vv = m.vieVille;
  if (!vv) return;
  vv.nomsRues = noms || {};
  vv.panneauxRue?.peindre();
  vv.majCarte?.();
}

// ---------------------------------------------------------------- les plaques de rue (dans la ville)
// Une plaque par rue, sur un atlas (une ligne par rue) ; les poteaux sont poses par ville.js (ville.panneauxRue), sans emprise utile
// et avec leur collision. Deux plaques par poteau (la rue et l'avenue), vues des deux cotes. Un nom choisi : plaque doree.
export function installerPlaques(m, ville) {
  const liste = ville.panneauxRue || [];
  if (!liste.length || !m.scene) return null;
  const lignes = R.LISTE_RUES;
  const L = 512; const H = 64;
  const toile = document.createElement("canvas");
  toile.width = L; toile.height = H * lignes.length;
  const tex = new CanvasTexture(toile);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  const ctx = toile.getContext("2d");
  const peindre = () => {
    const vv = m.vieVille;
    lignes.forEach((r, i) => {
      const nom = vv?.nomsRues?.[r.id];
      const y = i * H;
      ctx.fillStyle = nom ? "#14213D" : "#0B5CAD";
      ctx.fillRect(0, y, L, H);
      ctx.strokeStyle = nom ? "#F2B705" : "#FFFFFF"; ctx.lineWidth = 4;
      ctx.strokeRect(5, y + 5, L - 10, H - 10);
      ctx.fillStyle = nom ? "#FFD84D" : "#FFFFFF";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const texte = nom ? nom.texte : r.nom;
      let t = 38;
      ctx.font = `700 ${t}px system-ui, sans-serif`;
      while (ctx.measureText(texte).width > L - 36 && t > 14) { t -= 2; ctx.font = `700 ${t}px system-ui, sans-serif`; }
      ctx.fillText(texte, L / 2, y + H / 2 + 2);
    });
    tex.needsUpdate = true;
  };
  const rang = new Map(lignes.map((r, i) => [r.id, i]));
  const pos = []; const uv = []; const idx = []; const nor = [];
  const W = 1.5; const HH = 0.28;
  const quad = (cx, cy, cz, nx, nz, ligne) => {
    const tx = -nz; const tz = nx;                                // la tangente de la plaque
    const k = pos.length / 3;
    const v0 = 1 - (ligne + 1) / lignes.length; const v1 = 1 - ligne / lignes.length;
    // vu du cote +n, la droite du lecteur est -t : bas-gauche = c + t*w/2
    for (const [s, dy, u, v] of [[1, -1, 0, v0], [-1, -1, 1, v0], [-1, 1, 1, v1], [1, 1, 0, v1]]) {
      pos.push(cx + tx * s * W / 2, cy + dy * HH / 2, cz + tz * s * W / 2);
      nor.push(nx, 0, nz); uv.push(u, v);
    }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  for (const p of liste) {
    const l = { x: p.x + V.OX, z: p.z + V.OZ };
    const dx = -1 / Math.SQRT2; const dz = -1 / Math.SQRT2;       // les plaques regardent le carrefour (le poteau est a son coin sud-est)
    const a = rang.get(R.identifiant(p.ru)); const b = rang.get(R.identifiant(p.av));
    if (a === undefined || b === undefined) continue;
    for (const [y, ligne] of [[3.0, a], [2.66, b]]) {
      quad(l.x + dx * 0.06, y, l.z + dz * 0.06, dx, dz, ligne);
      quad(l.x - dx * 0.06, y, l.z - dz * 0.06, -dx, -dz, ligne);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  const mesh = new Mesh(g, matiere(m, { map: tex, roughness: 0.5, metalness: 0.1, side: DoubleSide }));
  mesh.userData.sansOmbre = true;
  mesh.frustumCulled = false;
  m.scene.add(mesh);
  peindre();
  return { mesh, peindre, liberer() { m.scene.remove(mesh); g.dispose(); tex.dispose(); mesh.material.dispose(); } };
}

// ---------------------------------------------------------------- l'appli « Rues »
const dans = (fin) => {
  const s = Math.max(0, Math.round((fin - Date.now()) / 1000));
  const j = Math.floor(s / 86400); const hh = Math.floor((s % 86400) / 3600); const mm = Math.floor((s % 3600) / 60);
  return j ? `${j} j ${hh} h` : hh ? `${hh} h ${String(mm).padStart(2, "0")}` : `${mm} min ${String(s % 60).padStart(2, "0")} s`;
};

export function ouvrirRues(m, { admin = false } = {}) {
  const vv = m.vieVille;
  const corps = h("div", { class: "rues comptoir" });
  let etat = vv.etatRues || null;
  let conditions = false;
  const saisies = new Map();                       // ce que le joueur est en train de taper (survit aux repeints)
  const dessiner = () => {
    if (!etat) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    const r = etat.regles || {};
    const caseOk = h("input", { type: "checkbox", "aria-label": "J’ai compris : une enchère gagnée se paie en vrai argent" });
    caseOk.checked = conditions;
    caseOk.onchange = () => { conditions = caseOk.checked; };
    const dossier = etat.dossier || [];
    corps.replaceChildren(
      h("p", { class: "note", texte: `Les rues de la ville se mettent aux enchères. Les offres sont en vrais FCFA : seul le gagnant paie, à la fin. Son nom de rue, validé par l’admin, s’affiche sur les plaques et la carte pendant ${r.dureeNomJours || 30} jours.` }),
      etat.mesImpayes ? h("p", { class: "alerte", texte: `⚠️ ${etat.mesImpayes} enchère(s) gagnée(s) non payée(s) : à ${r.impayesMax || 2}, vous ne pouvez plus enchérir.` }) : "",
      ...dossier.map((d) => carteGagnant(m, d, r)),
      h("label", { class: "case" }, caseOk, " Je comprends : si je gagne, je paie en argent réel (aucun remboursement une fois le nom affiché)."),
      h("ul", { class: "articles" }, ...(etat.rues || []).map((x) => ligneRue(x, r, caseOk, saisies))),
      admin ? h("button", { class: "b", type: "button", texte: "👑 Outils de l’admin", onclick: () => ouvrirRuesAdmin(m) }) : "");
  };
  function carteGagnant(mm, d, r) {
    const nom = d.nom || {};
    const saisie = h("input", { type: "text", maxLength: r.nomMax || 28, placeholder: "Nom de la rue", value: saisies.get(`nom-${d.rue}`) || "", "aria-label": "Nom de la rue", oninput: (e) => saisies.set(`nom-${d.rue}`, e.target.value) });
    const etatNom = nom.statut === "ok" ? `✅ « ${nom.texte} » est accepté`
      : nom.statut === "attente" ? `⏳ « ${nom.texte} » attend la validation de l’admin`
        : nom.statut === "refuse" ? `❌ « ${nom.texte} » refusé : ${nom.raison || "autre nom, s’il vous plaît"}` : "Choisissez le nom de votre rue.";
    return h("div", { class: "carte-gain" },
      h("b", { texte: `🏆 Vous avez gagné ${d.nomRue} à ${F(d.montant)}` }),
      h("small", { texte: `À payer avant le ${new Date(d.echeance).toLocaleString("fr-FR")}` }),
      h("p", { texte: etatNom }),
      nom.statut === "ok" || nom.statut === "attente" ? "" : h("div", { class: "rangee" }, saisie, h("button", { class: "b", type: "button", texte: "Proposer ce nom", onclick: () => envoyer(mm, { action: "rue-nom", rue: d.rue, texte: saisie.value }) })),
      nom.statut === "ok" ? h("button", { class: "b b-or", type: "button", texte: `💳 Payer ${F(d.montant)}`, onclick: async (ev) => {
        // un seul paiement a la fois : le bouton se grise des le premier clic (il se rallume si le paiement ne part pas)
        const bouton = ev.currentTarget;
        if (bouton.disabled) return;
        bouton.disabled = true;
        const rep = await api("/api/jeu/rue-payer", { rue: d.rue, conditions: true });
        if (!rep.ok) { bouton.disabled = false; mm.ui.toast("🛣️ Paiement", rep.message || "Impossible pour le moment.", 4500); return; }
        try { sessionStorage.setItem("achat-en-cours", rep.reference); } catch { /* stockage bloque */ }
        location.href = rep.url;                       // la page de paiement du prestataire (ou la simulation en essai)
      } }) : "");
  }
  function ligneRue(x, r, caseOk, saisies) {
    const e = x.enchere;
    const montant = h("input", { type: "number", min: e?.mini || 0, step: 500, placeholder: e?.mini ? String(e.mini) : "FCFA", value: saisies.get(`offre-${x.id}`) || "", "aria-label": `Offre pour ${x.nom}`, oninput: (ev) => saisies.set(`offre-${x.id}`, ev.target.value) });
    let detail;
    if (x.nomChoisi) detail = h("small", { texte: `✨ « ${x.nomChoisi.texte} » (par ${x.nomChoisi.auteur}) · encore ${dans(x.nomChoisi.fin)}` });
    else if (!e) detail = h("small", { texte: "Pas aux enchères" });
    else if (e.statut === "a_payer") detail = h("small", { texte: `Adjugée à ${e.aPayer?.moi ? "vous" : e.aPayer?.nom} (${F(e.aPayer?.montant)}) : en attente du paiement` });
    else detail = h("small", { texte: `${e.tete ? `Meilleure offre : ${F(e.tete.montant)} (${e.tete.moi ? "vous" : e.tete.nom})` : `Départ : ${F(e.depart)}`} · ${e.offres} offre(s) · fin dans ${dans(e.fin)}` });
    return h("li", {}, h("span", { texte: `🛣️ ${x.nom}` }), detail,
      e?.statut === "ouverte" ? h("div", { class: "rangee" }, montant, h("button", { class: "b b-plein", type: "button", texte: "Enchérir", onclick: () => {
        if (!caseOk.checked) { m.ui.toast("🛣️", "Cochez d’abord que vous comprenez le paiement en argent réel.", 3500); return; }
        envoyer(m, { action: "rue-encherir", rue: x.id, montant: Number(montant.value), conditions: true });
      } })) : "");
  }
  vv.ecouter("rues-etat", "appli", (msg) => { etat = msg; vv.etatRues = msg; if (!corps.contains(document.activeElement) || document.activeElement?.tagName !== "INPUT") dessiner(); });
  dessiner();
  envoyer(m, { action: "rue-liste" });
  const minuterie = setInterval(() => { if (!corps.isConnected) clearInterval(minuterie); else if (document.activeElement?.tagName !== "INPUT") dessiner(); }, 15000);
  m.ui.ouvrirPanneau("🛣️ Nom de rue aux enchères", corps, { large: true, onFermer: () => clearInterval(minuterie) });
}

// ---------------------------------------------------------------- l'outil de l'admin
export function ouvrirRuesAdmin(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "rues comptoir" }, h("p", { texte: "Chargement…" }));
  const choix = h("select", { "aria-label": "Rue" }, ...R.LISTE_RUES.map((r) => h("option", { value: r.id, texte: r.nom })));
  const heures = h("input", { type: "number", min: 1, max: 168, value: 24, "aria-label": "Durée en heures" });
  const depart = h("input", { type: "number", min: 1000, step: 500, value: R.PRIX_DEPART, "aria-label": "Prix de départ" });
  vv.ecouter("rues-admin", "admin", (d) => {
    const attente = d.encheres.filter((e) => e.courant?.nomRue?.statut === "attente");
    corps.replaceChildren(
      h("h4", { texte: "Ouvrir une enchère" }),
      h("div", { class: "rangee" }, choix, h("label", {}, "Durée (h) : ", heures), h("label", {}, "Départ (FCFA) : ", depart),
        h("button", { class: "b b-plein", type: "button", texte: "Ouvrir", onclick: () => envoyer(m, { action: "rue-ouvrir", rue: choix.value, heures: Number(heures.value), depart: Number(depart.value) }) })),
      h("h4", { texte: `Noms à valider (${attente.length})` }),
      attente.length ? h("ul", { class: "articles" }, ...attente.map((e) => h("li", {},
        h("span", { texte: `${e.nomRue} · « ${e.courant.nomRue.texte} » · ${e.courant.nom} (${F(e.courant.montant)})` }),
        h("div", { class: "rangee" },
          h("button", { class: "b b-plein", type: "button", texte: "Valider", onclick: () => envoyer(m, { action: "rue-juger", rue: e.rue, accepte: true }) }),
          h("button", { class: "b b-danger", type: "button", texte: "Refuser", onclick: () => { const raison = prompt("Raison du refus (affichée au joueur) :", "Nom non accepté"); if (raison !== null) envoyer(m, { action: "rue-juger", rue: e.rue, accepte: false, raison }); } }))))) : h("p", { class: "note", texte: "Aucun nom en attente." }),
      h("h4", { texte: "Toutes les enchères" }),
      d.encheres.length ? h("ul", { class: "articles" }, ...d.encheres.map((e) => h("li", {},
        h("span", { texte: `${e.nomRue} · ${e.statut}${e.statut === "ouverte" ? ` · ${e.offres} offre(s), tête ${F(e.tete)} · fin dans ${dans(e.fin)}` : e.courant ? ` · ${e.courant.nom} ${F(e.courant.montant)} · nom ${e.courant.nomRue.statut}${e.courant.paiement ? ` · paiement ${e.courant.paiement}` : ""}` : ""}` }),
        e.statut === "ouverte" ? h("button", { class: "b", type: "button", texte: "Annuler", onclick: () => { if (confirm("Annuler cette enchère ?")) envoyer(m, { action: "rue-annuler", rue: e.rue }); } }) : ""))) : h("p", { class: "note", texte: "Aucune enchère." }),
      h("h4", { texte: "Noms affichés" }),
      Object.keys(d.noms).length ? h("ul", { class: "articles" }, ...Object.entries(d.noms).map(([id, n]) => h("li", {},
        h("span", { texte: `${R.rueDe(id)?.nom || id} → « ${n.texte} » (${n.auteur}) · encore ${dans(n.fin)}` }),
        h("button", { class: "b b-danger", type: "button", texte: "Retirer le nom", onclick: () => { if (confirm("Retirer ce nom ? (le joueur a payé : à rembourser à la main)")) envoyer(m, { action: "rue-effacer", rue: id }); } })))) : h("p", { class: "note", texte: "Aucun nom." }),
      h("h4", { texte: "Journal" }), h("ul", { class: "articles" }, ...d.historique.slice().reverse().map((x) => h("li", {}, h("small", { texte: `${new Date(x.t).toLocaleString("fr-FR")} · ${x.texte}` })))));
  });
  envoyer(m, { action: "rue-admin" });
  m.ui.ouvrirPanneau("🛣️ Rues (admin)", corps, { large: true });
}
