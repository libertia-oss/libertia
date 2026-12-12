// Gestion de Libertia (administrateur principal seulement) : les demandes d'acces a l'espace Baddies.
// Tout texte venu du serveur passe par textContent. Le serveur refuse tout autre que l'administrateur principal.
import { api } from "./api.js";

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, enfants = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...enfants); return e; };
const STATUTS = { "en attente": "⏳ En attente", acceptee: "✅ Acceptée", refusee: "✖ Refusée", retiree: "⛔ Accès retiré" };
const date = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });

async function charger() {
  const r = await api("/api/admin/baddies");
  if (!r.ok) {
    $("#message").textContent = r.statut === 401 ? "Connectez-vous d’abord depuis la page « Jouer »." : (r.message || "Accès refusé.");
    return;
  }
  $("#message").hidden = true;
  $("#baddies").hidden = false;
  const attente = r.demandes.filter((d) => d.statut === "en attente").length;
  $("#nombre").textContent = attente ? `(${attente} en attente)` : `(${r.demandes.length})`;
  const decider = async (id, decision) => {
    const x = await api("/api/admin/baddies", { methode: "POST", corps: { id, decision } });
    $("#etat").textContent = x.message || "";
    $("#etat").className = `etat ${x.ok ? "ok" : "erreur"}`;
    charger();
  };
  const bouton = (texte, id, decision) => el("button", { type: "button", className: "lien", textContent: texte, onclick: () => decider(id, decision) });
  $("#liste").replaceChildren(...(r.demandes.length ? r.demandes.map((d) => el("li", {}, [
    d.a_photo ? el("img", { src: `/api/admin/baddies?photo=${d.id}`, alt: "Photo de la demande", width: 96, height: 96, loading: "lazy" }) : el("span", {}),
    el("div", {}, [
      el("b", { textContent: `${d.prenom || ""} ${d.nom || ""}`.trim() || d.email }),
      el("p", { textContent: `Ville ou quartier : ${d.classe}` }),
      el("p", { textContent: d.telephone ? `Téléphone : ${d.telephone}` : "Numéro effacé" }),
      el("p", { className: "aide", textContent: `${STATUTS[d.statut] || d.statut} · demandée le ${date(d.demande_le)}` }),
      el("div", {}, [
        ...(d.statut !== "acceptee" ? [bouton("Accepter", d.id, "accepter")] : [bouton("Retirer l’accès", d.id, "retirer")]),
        ...(d.statut === "en attente" ? [bouton("Refuser", d.id, "refuser")] : []),
        bouton("Effacer", d.id, "effacer"),
      ]),
    ]),
  ])) : [el("li", { textContent: "Aucune demande pour l’instant." })]));
}
charger();
