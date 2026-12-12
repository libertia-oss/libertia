// Le metier ARCHITECTE, cote navigateur (L10, voir lib/jeux/architecte.js, villa-serveur/ville-architecte.js, docs/L10_ARCHITECTE.md).
// Le client AFFICHE ; le serveur decide de tout (budget, sequestre, emplacement, notes, primes). Il montre : l'appli « Architecte » du
// telephone (commandes, mes chantiers, catalogue, mon ouvrage note), le mode « poser » (fantome vert si l'emplacement est valide, rouge sinon :
// la reponse vient du serveur, message « archi-tester »), et les ouvrages publics poses dans la ville.
// Messages envoyes { t: "vie", action: "archi-..." } ; recus { t: "archi", type: "etat" | "ouvrages" | "pose" | "retrait" | "test" }.
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial } from "three";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as A from "../lib/jeux/architecte.js";
import { h } from "./interface.js";
import { matiere, lumineux } from "./graphisme.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });
const etat = { vue: null, ouvrages: new Map(), groupes: new Map(), redessiner: null, poseur: null, ghost: null, test: null, minuterie: 0 };

// ---------------------------------------------------------------- les ouvrages dans la ville (matieres du moteur graphique : matiere(), lumineux())
function construire(m, modele) {
  const g = new Group();
  const mat = (color, extra = {}) => matiere(m, { color, roughness: 0.8, metalness: 0.1, ...extra });
  const bloc = (l, hh, p, color, x = 0, y = 0, z = 0) => { const e = new Mesh(new BoxGeometry(l, hh, p), mat(color)); e.position.set(x, y + hh / 2, z); g.add(e); return e; };
  const cyl = (r, hh, color, x = 0, y = 0, z = 0) => { const e = new Mesh(new CylinderGeometry(r, r, hh, 14), mat(color)); e.position.set(x, y + hh / 2, z); g.add(e); return e; };
  switch (modele) {
    case "banc": bloc(1.6, 0.08, 0.5, "#8B5A2B", 0, 0.45); bloc(1.6, 0.4, 0.06, "#8B5A2B", 0, 0.55, -0.22); bloc(0.08, 0.45, 0.45, "#334155", -0.7); bloc(0.08, 0.45, 0.45, "#334155", 0.7); break;
    case "lampadaire": { cyl(0.07, 4.2, "#1f2937"); const tete = new Mesh(new CylinderGeometry(0.28, 0.28, 0.18, 14), lumineux({ color: "#FDE68A", intensite: 1.4 })); tete.position.y = 4.3; g.add(tete); break; }
    case "fontaine": cyl(1.6, 0.5, "#94A3B8"); cyl(0.25, 1.2, "#CBD5E1", 0, 0.5); cyl(1.3, 0.1, "#38BDF8", 0, 0.42); break;
    case "abri-bus": bloc(3.4, 0.12, 1.6, "#475569", 0, 2.4); bloc(0.1, 2.4, 0.1, "#334155", -1.6, 0, -0.7); bloc(0.1, 2.4, 0.1, "#334155", 1.6, 0, -0.7); bloc(3.2, 1.6, 0.05, "#7DD3FC", 0, 0.5, -0.78); bloc(2.2, 0.08, 0.5, "#8B5A2B", 0, 0.45, -0.4); break;
    case "jardin": bloc(1.8, 0.5, 0.9, "#7C3F1D"); bloc(1.6, 0.18, 0.7, "#16A34A", 0, 0.5); for (const x of [-0.5, 0, 0.5]) cyl(0.1, 0.4, "#EC4899", x, 0.6); break;
    case "passage-pieton": for (let i = -3; i <= 3; i++) bloc(0.45, 0.02, 3, "#F8FAFC", i * 0.9); break;
    case "panneau": cyl(0.05, 2, "#1f2937"); bloc(1.1, 0.7, 0.06, "#2563EB", 0, 1.6); break;
    default: bloc(0.6, 0.6, 0.6, "#94A3B8");
  }
  return g;
}
function poser(m, o) {
  retirer(m, o.id);
  const g = construire(m, o.modele);
  const p = V.versMonde(o.x, o.z);
  g.position.set(p.x, 0, p.z);
  g.rotation.y = (o.rot || 0) * Math.PI / 2;
  g.userData.ouvrageArchi = o.id;
  m.scene.add(g);                                   // (par scene.add : le moteur graphique l'ameliore tout seul)
  etat.ouvrages.set(o.id, o); etat.groupes.set(o.id, g);
}
function retirer(m, id) { const g = etat.groupes.get(id); if (g) { m.scene.remove(g); etat.groupes.delete(id); } etat.ouvrages.delete(id); }

export function recevoir(m, msg) {
  try {
    if (msg.type === "etat") { etat.vue = msg; etat.redessiner?.(); }
    else if (msg.type === "ouvrages") { for (const id of [...etat.ouvrages.keys()]) retirer(m, id); for (const o of msg.ouvrages || []) poser(m, o); etat.redessiner?.(); }
    else if (msg.type === "pose") { poser(m, msg.ouvrage); etat.redessiner?.(); }
    else if (msg.type === "retrait") { retirer(m, msg.id); etat.redessiner?.(); }
    else if (msg.type === "test") { etat.test = msg; majFantome(m); }
  } catch (e) { console.error("architecte", e); }
}

// ---------------------------------------------------------------- le mode poser : fantome vert (valide) ou rouge (invalide)
let barre = null;
function majFantome(m) {
  if (!etat.ghost) return;
  const bon = Boolean(etat.test?.ok);
  etat.ghost.traverse((e) => { if (e.isMesh) { e.material.transparent = true; e.material.opacity = 0.55; e.material.color?.set(bon ? "#22C55E" : "#EF4444"); } });
  if (barre) { barre.querySelector(".archi-etat").textContent = bon ? "✅ Emplacement valide" : `⛔ ${etat.test?.raison || "Déplacez-vous : cherchez un trottoir"}`; barre.querySelector(".archi-poser").disabled = !bon; }
}
function arreterPose(m) {
  clearInterval(etat.minuterie); etat.minuterie = 0;
  if (etat.ghost) { m.scene.remove(etat.ghost); etat.ghost = null; }
  barre?.remove(); barre = null; etat.poseur = null; etat.test = null;
}
function lancerPose(m, modele) {
  arreterPose(m);
  etat.poseur = { modele, rot: 0 };
  etat.ghost = construire(m, modele);
  etat.ghost.userData.sansOmbre = true; etat.ghost.userData.sansGraphisme = true;
  m.scene.add(etat.ghost);
  const place = () => {
    const c = m.controles.pos;
    if (!etat.ghost || !V.dansZone(c.x, c.z)) return;
    etat.ghost.position.set(c.x, 0, c.z);
    etat.ghost.rotation.y = etat.poseur.rot * Math.PI / 2;
    const l = V.versLocal(c.x, c.z);
    envoyer(m, { action: "archi-tester", modele, x: l.x, z: l.z });
  };
  barre = h("div", { class: "archi-barre" },
    h("b", { texte: `${A.INFRASTRUCTURES[modele].emoji} ${A.INFRASTRUCTURES[modele].nom} · ${f(A.INFRASTRUCTURES[modele].cout)} de matériaux` }),
    h("span", { class: "archi-etat", texte: "Déplacez-vous…" }),
    h("div", { class: "rangee" },
      h("button", { class: "b", type: "button", texte: "↻", "aria-label": "Tourner", onclick: () => { etat.poseur.rot = (etat.poseur.rot + 1) % 4; place(); } }),
      h("button", { class: "b b-plein archi-poser", type: "button", texte: "Poser ici", disabled: true, onclick: () => { const l = V.versLocal(m.controles.pos.x, m.controles.pos.z); envoyer(m, { action: "archi-poser", modele, x: l.x, z: l.z, rot: etat.poseur.rot }); arreterPose(m); } }),
      h("button", { class: "b", type: "button", texte: "Annuler", onclick: () => arreterPose(m) })));
  document.body.append(barre);
  etat.minuterie = setInterval(() => { try { place(); } catch (e) { console.error("architecte", e); arreterPose(m); } }, 400);
  place();
}

// ---------------------------------------------------------------- l'appli « Architecte »
export function ouvrirArchitecte(m) {
  const corps = h("div", { class: "archi" });
  let onglet = "commandes";
  const bouton = (texte, action, extra = {}, classe = "b") => h("button", { class: classe, type: "button", texte, onclick: () => envoyer(m, { action, ...extra }) });
  const ligne = (c, boutons) => h("section", { class: "carte-emploi" },
    h("b", { texte: `${c.emoji} ${c.nom}` }),
    h("small", { texte: `${c.mien ? `Architecte : ${c.architecte || "en attente"}` : `Client : ${c.client}`} · budget ${f(c.budget)} (dont honoraires ${f(c.honoraires)}) · ${statut(c)}` }),
    h("div", { class: "rangee" }, ...boutons));
  const statut = (c) => ({ ouverte: "ouverte", "en-cours": `en chantier (budget bloqué, délai ${Math.max(0, Math.round((c.echeance - Date.now()) / 3600000))} h)`, livree: "livrée, à valider", payee: "payée", remboursee: "remboursée", annulee: "annulée" }[c.statut] || c.statut);
  const noter = (id) => h("div", { class: "rangee" }, ...[1, 2, 3, 4, 5].map((n) => bouton(`${n}⭐`, "archi-valider", { id, note: n }, "b b-plein")));
  const dessiner = () => {
    const vue = etat.vue;
    if (!vue) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    if (!vue.actif) { corps.replaceChildren(h("p", { class: "note", texte: "🏗️ Le métier d’architecte ouvre bientôt." })); return; }
    const a = vue.architecte;
    const onglets = h("div", { class: "rangee" }, ...[["commandes", "📐 Commandes"], ["chantiers", "🏗️ Chantiers"], ["catalogue", "📚 Catalogue"], ["ouvrage", "⭐ Mon ouvrage"]].map(([id, nom]) => h("button", { class: `b${onglet === id ? " b-plein" : ""}`, type: "button", texte: nom, onclick: () => { onglet = id; dessiner(); } })));
    let contenu;
    if (onglet === "commandes") {
      const type = h("select", { "aria-label": "Type" }, ...Object.entries(vue.catalogue).map(([k, c]) => h("option", { value: k, texte: c.nom })));
      const modele = h("select", { "aria-label": "Modèle" });
      const rempli = () => modele.replaceChildren(...Object.entries(vue.catalogue[type.value].modeles).map(([k, c]) => h("option", { value: k, texte: `${c.emoji} ${c.nom} · ${f(c.prix)}` })));
      type.addEventListener("change", rempli); rempli();
      const honoraires = h("input", { type: "number", min: String(vue.limites.honorairesMin), step: "1000", value: String(vue.limites.honorairesMin), "aria-label": "Honoraires" });
      const parcelle = (m.vieVille?.vie?.parcelles || [])[0] || "";
      contenu = [
        h("section", { class: "carte-emploi" }, h("b", { texte: "📐 Commander un architecte" }), type, modele,
          h("label", {}, "Honoraires ", honoraires),
          h("small", { texte: "Le budget (prix du modèle + honoraires) n’est bloqué que quand un architecte accepte. Rendu si la commande n’est pas livrée à temps. Pour une maison : sur votre parcelle encore vide." }),
          bouton("Publier la commande", "archi-publier", {}, "b b-plein")),
        ...(vue.mesCommandes.filter((c) => c.mien).map((c) => ligne(c, [c.statut === "livree" ? noter(c.id) : "", c.statut === "ouverte" || c.statut === "en-cours" ? bouton("Annuler", "archi-annuler", { id: c.id }) : ""]))),
        ...(a ? [h("h4", { texte: "Commandes ouvertes (à accepter)" }), ...vue.ouvertes.map((c) => ligne(c, [bouton("Accepter", "archi-accepter", { id: c.id }, "b b-plein")]))] : []),
      ];
      contenu[0].querySelector("button").onclick = () => envoyer(m, { action: "archi-publier", type: type.value, modele: modele.value, budget: (vue.catalogue[type.value].modeles[modele.value]?.prix || 0) + Math.round(Number(honoraires.value) || 0), pid: type.value === "maison" ? parcelle : "" });
    } else if (onglet === "chantiers") {
      contenu = a ? vue.mesCommandes.filter((c) => c.moi).map((c) => ligne(c, [c.statut === "en-cours" ? bouton("Livrer", "archi-livrer", { id: c.id }, "b b-plein") : "", c.statut === "en-cours" ? bouton("Abandonner", "archi-refuser", { id: c.id }) : "", c.statut === "livree" ? bouton("Réclamer (72 h)", "archi-reclamer", { id: c.id }) : ""]))
        : [h("section", { class: "carte-emploi" }, h("b", { texte: "🏗️ Devenir architecte" }), h("small", { texte: `Il faut être niveau ${vue.niveauRequis} (vous : ${vue.niveau}). C’est gratuit.` }), bouton("Devenir architecte", "archi-devenir", {}, "b b-plein"))];
      if (!contenu.length) contenu = [h("p", { class: "note", texte: "Aucun chantier. Acceptez une commande dans l’onglet Commandes." })];
    } else if (onglet === "catalogue") {
      contenu = a ? [h("p", { class: "note", texte: `Aménagements publics (${a.posesAujourdhui} / ${a.posesMax} aujourd’hui). Posés sur un trottoir, jamais sur la route ni près d’une porte. Les matériaux sont à votre charge.` }),
        ...Object.entries(vue.infrastructures).map(([id, i]) => h("section", { class: "carte-emploi" }, h("b", { texte: `${i.emoji} ${i.nom}` }), h("small", { texte: `Matériaux : ${f(i.cout)}` }), h("button", { class: "b b-plein", type: "button", texte: "Poser dans la ville", onclick: () => { m.ui.fermerPanneau(); lancerPose(m, id); } })))]
        : [h("p", { class: "note", texte: "Devenez architecte (onglet Chantiers) pour poser des aménagements." })];
    } else {
      const proche = [...etat.ouvrages.values()].map((o) => ({ o, d: V.dansZone(m.controles.pos.x, m.controles.pos.z) ? Math.hypot(V.versMonde(o.x, o.z).x - m.controles.pos.x, V.versMonde(o.x, o.z).z - m.controles.pos.z) : 1e9 })).filter((x) => x.d < A.PORTEE_VUE).sort((x, y) => x.d - y.d).slice(0, 5);
      contenu = [
        a ? h("section", { class: "carte-emploi" }, h("b", { texte: `⭐ Votre réputation : ${a.reputation} / 100` }), h("small", { texte: `${a.notes} notes · moyenne ${a.moyenne} / 5 · prime au bout de ${a.seuil} notes (encore ${Math.max(0, a.seuil - a.lot)} de vos clients)` })) : "",
        h("h4", { texte: "Ouvrages près de vous (à noter)" }),
        ...(proche.length ? proche.map(({ o }) => h("section", { class: "carte-emploi" }, h("b", { texte: `${A.INFRASTRUCTURES[o.modele]?.emoji || "🏗️"} ${A.INFRASTRUCTURES[o.modele]?.nom || o.modele} · par ${o.par}` }), h("small", { texte: `${o.notes} note(s) · moyenne ${o.moyenne} / 5` }),
          h("div", { class: "rangee" }, ...[1, 2, 3, 4, 5].map((n) => bouton(`${n}⭐`, "archi-noter", { ouvrage: o.id, note: n })), bouton("🚩", "archi-signaler", { ouvrage: o.id })))) : [h("p", { class: "note", texte: "Approchez-vous d’un aménagement pour le noter." })]),
      ];
    }
    corps.replaceChildren(onglets, ...contenu.flat());
  };
  etat.redessiner = dessiner;
  dessiner();
  envoyer(m, { action: "archi-etat" });
  m.ui.ouvrirPanneau("🏗️ Architecte", corps, { large: true, onFermer: () => { if (etat.redessiner === dessiner) etat.redessiner = null; } });
}
