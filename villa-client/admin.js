// Les pouvoirs de l'admin (l'administrateur de la ville) : annonce a toute la villa, aller vers quelqu'un, le
// convoquer, rassembler tout le monde, rendre muet, expulser, bannir et debannir, inviter dans le
// pavillon prive, liberer une table, arreter les matchs, aller plus vite. Le SERVEUR verifie a chaque fois que c'est l'admin.
import { h } from "./interface.js";

const TABLES = ["echecs-1", "echecs-2", "dames-1", "dames-2", "p4-1", "p4-2", "ludo-1", "ludo-2", "cartes-1", "cartes-2", "quartiers-1", "quartiers-2", "ring"];
let zoneListe = null;

export function ouvrirAdmin(moteur) {
  const envoyer = (action, extra = {}) => moteur.reseau.envoyer({ t: "admin", action, ...extra });
  const annonce = h("input", { type: "text", maxlength: "240", placeholder: "Votre annonce à toute la villa…", "aria-label": "Annonce" });
  const recherche = h("input", { type: "search", placeholder: "Chercher une personne…", "aria-label": "Chercher" });
  const liste = h("ul", { class: "admin-personnes" });
  const dessinerPersonnes = () => {
    const q = recherche.value.trim().toLowerCase();
    const gens = [...moteur.joueurs.values()].filter((j) => !q || j.nom.toLowerCase().includes(q)).slice(0, 60);
    liste.replaceChildren(...(gens.length ? gens.map((j) => h("li", {},
      h("b", { style: { color: j.couleur }, texte: j.nom }),
      h("div", { class: "admin-actions" },
        h("button", { class: "b", type: "button", texte: "Aller vers", onclick: () => envoyer("aller", { cible: j.id }) }),
        h("button", { class: "b", type: "button", texte: "Convoquer", onclick: () => envoyer("convoquer", { cible: j.id }) }),
        h("button", { class: "b", type: "button", texte: "Message", onclick: () => { moteur.ui.fermerPanneau(); moteur.ui.ouvrirConversation(j.id, j.nom, j.couleur); } }),
        h("button", { class: "b", type: "button", texte: "Muet 10 min", onclick: () => envoyer("muet", { cible: j.id, minutes: 10 }) }),
        h("button", { class: "b", type: "button", texte: "Rendre la parole", onclick: () => envoyer("demuet", { cible: j.id }) }),
        h("button", { class: "b", type: "button", texte: "Inviter au pavillon", onclick: () => envoyer("inviter", { cible: j.id }) }),
        h("button", { class: "b", type: "button", texte: "Retirer du pavillon", onclick: () => envoyer("retirer", { cible: j.id }) }),
        h("button", { class: "b b-danger", type: "button", texte: "Expulser 30 min", onclick: () => { if (confirm(`Expulser ${j.nom} de la villa pour 30 minutes ?`)) envoyer("expulser", { cible: j.id, minutes: 30, raison: "expulsé par l’admin" }); } }),
        h("button", { class: "b b-danger", type: "button", texte: "Bannir", onclick: () => { const raison = prompt(`Bannir ${j.nom} de la villa (jusqu’à ce que vous le débannissiez). Motif (facultatif) :`, ""); if (raison !== null) envoyer("bannir", { cible: j.id, raison }); } })))) : [h("li", { texte: "Personne d’autre dans la villa pour l’instant." })]));
  };
  recherche.addEventListener("input", dessinerPersonnes);
  const table = h("select", { "aria-label": "Table à libérer" }, ...TABLES.map((t) => h("option", { value: t, texte: t })));
  zoneListe = h("div", { class: "admin-listes" }, h("p", { texte: "Chargement…" }));
  const turbo = h("button", { class: `b${moteur.controles.turbo > 1 ? " b-plein" : ""}`, type: "button", texte: "Vitesse ×2", onclick: () => { moteur.controles.turbo = moteur.controles.turbo > 1 ? 1 : 2; turbo.classList.toggle("b-plein", moteur.controles.turbo > 1); moteur.ui.toast(moteur.controles.turbo > 1 ? "Vitesse ×2 activée." : "Vitesse normale."); } });
  const corps = h("div", { class: "admin" },
    h("h3", { texte: "📢 Annonce à toute la villa" }),
    h("div", { class: "rangee" }, annonce, h("button", { class: "b b-plein", type: "button", texte: "Annoncer", onclick: () => { if (annonce.value.trim()) { envoyer("annonce", { texte: annonce.value.trim() }); annonce.value = ""; } } })),
    h("h3", { texte: "👥 Les personnes présentes" }), recherche, liste,
    h("h3", { texte: "🏰 Toute la villa" }),
    h("div", { class: "rangee" },
      h("button", { class: "b", type: "button", texte: "Rassembler tout le monde autour de moi", onclick: () => { if (confirm("Faire venir tout le monde autour de vous ?")) envoyer("rassembler"); } }),
      turbo,
      h("button", { class: "b", type: "button", texte: "Écrire ma vision", onclick: () => moteur.ouvrirModule("auriol") })),
    h("div", { class: "rangee" }, table, h("button", { class: "b", type: "button", texte: "Libérer cette table", onclick: () => envoyer("liberer", { table: table.value }) })),
    h("div", { class: "rangee" }, h("button", { class: "b", type: "button", texte: "⏹ Arrêter les matchs (foot, basket) et libérer les terrains", onclick: () => envoyer("finir-matchs") })),
    h("h3", { texte: "💬 Discussion" }),
    h("div", { class: "rangee" },
      h("button", { class: "b", type: "button", texte: "🚩 Messages signalés", onclick: () => ouvrirSignalements(moteur) }),
      h("button", { class: "b", type: "button", texte: "🛣️ Noms de rue", onclick: () => import("./rues.js").then((x) => x.ouvrirRuesAdmin(moteur)) }),
      h("button", { class: "b", type: "button", texte: "📣 Publicités à valider", onclick: () => import("./publicite.js").then((x) => x.ouvrirPubAdmin(moteur)) }),
      h("button", { class: "b b-danger", type: "button", texte: "Vider la discussion générale", onclick: () => { if (confirm("Retirer tous les messages de la discussion générale, chez tout le monde ?")) envoyer("vider"); } })),
    h("p", { class: "note", texte: "Pour retirer un seul message, touchez 🗑 à côté de lui dans la discussion." }),
    h("h3", { texte: "🔒 Bannis, muets et invités" }), zoneListe);
  moteur.ui.ouvrirPanneau("👑 Pouvoirs de l’admin", corps, { large: true, onFermer: () => { zoneListe = null; } });
  dessinerPersonnes();
  envoyer("liste");
}

export function liste(moteur, m) {
  if (!zoneListe) return;
  const envoyer = (action, extra = {}) => moteur.reseau.envoyer({ t: "admin", action, ...extra });
  const quand = (t) => new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  zoneListe.replaceChildren(
    h("p", { texte: `${m.presents} personne(s) dans la villa sur ${m.max} places.` }),
    h("h4", { texte: "Bannis et expulsés" }),
    m.bannis.length ? h("ul", { class: "classement" }, ...m.bannis.map((b) => h("li", {}, h("span", { texte: `${b.nom}${b.jusqu ? ` · jusqu’au ${quand(b.jusqu)}` : " · banni"}${b.raison ? ` · ${b.raison}` : ""}` }),
      h("button", { class: "b", type: "button", texte: "Débannir", onclick: () => { envoyer("debannir", { id: b.id }); setTimeout(() => envoyer("liste"), 400); } })))) : h("p", { texte: "Personne." }),
    h("h4", { texte: "Muets" }),
    m.muets.length ? h("ul", { class: "classement" }, ...m.muets.map((x) => h("li", {}, h("span", { texte: `${x.nom} · jusqu’à ${quand(x.jusqu)}` })))) : h("p", { texte: "Personne." }),
    h("h4", { texte: "Invités du pavillon privé" }),
    m.invites.length ? h("ul", { class: "classement" }, ...m.invites.map((x) => h("li", {}, h("span", { texte: x.nom }),
      h("button", { class: "b", type: "button", texte: "Retirer", onclick: () => { envoyer("retirer", { cible: x.id }); setTimeout(() => envoyer("liste"), 400); } })))) : h("p", { texte: "Personne pour l’instant." }));
}

// ---------------------------------------------------------------- messages signales
// Les messages prives ne sont lisibles par personne d'autre que les deux interesses. Seul celui qui RECOIT un message
// peut choisir de le signaler (bouton 🚩) : l'admin voit alors ce message-la, et si le serveur a pu verifier qu'il a
// bien ete envoye (« vérifié »).
let zoneSignalements = null;

export function signalements(moteur, m) {
  if (m.t === "signalement-nouveau") { moteur.ui.toast("🚩 Nouveau message signalé", "Bureau de l’admin > Messages signalés", 4000); if (zoneSignalements) moteur.reseau.envoyer({ t: "admin", action: "signalements" }); return; }
  moteur.signalements = m.liste || [];
  if (zoneSignalements) dessinerSignalements(moteur);
}

function ouvrirSignalements(moteur) {
  zoneSignalements = h("div", { class: "admin-prives" }, h("p", { texte: "Chargement…" }));
  moteur.ui.ouvrirPanneau("🚩 Messages signalés", h("div", {},
    h("p", { class: "note", texte: "Les messages privés restent privés : vous ne voyez que ceux qu’un joueur a choisi de vous signaler, depuis sa propre conversation." }),
    zoneSignalements), { large: true, onFermer: () => { zoneSignalements = null; } });
  moteur.reseau.envoyer({ t: "admin", action: "signalements" });
}

function dessinerSignalements(moteur) {
  const liste = moteur.signalements || [];
  if (!liste.length) { zoneSignalements.replaceChildren(h("p", { texte: "Aucun signalement." })); return; }
  const heure = (t) => new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  zoneSignalements.replaceChildren(h("ul", { class: "classement" }, ...liste.map((x) => h("li", {},
    h("span", {}, h("b", { texte: `${x.deNom} → ${x.parNom} : ` }), x.texte, x.motif ? h("small", { texte: ` · motif : ${x.motif}` }) : ""),
    h("small", { texte: `${x.verifie ? "✅ vérifié" : "⚠️ non vérifié"} · ${heure(x.quand)}${x.traite ? " · traité" : ""}` }),
    x.traite ? "" : h("button", { class: "b", type: "button", texte: "Marquer traité", onclick: () => moteur.reseau.envoyer({ t: "admin", action: "signalement-traite", id: x.id }) })))));
}
