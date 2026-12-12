// Les relations dans l'appli « Amis » du telephone : demander en ami / meilleur ami / en couple, les demandes recues, les
// icones a cote des pseudos (💛 ami proche, ❤️ couple) et la page « Mon couple » (reglages de partage, retrait d'argent,
// journal, rupture). Le serveur decide de tout (voir villa-serveur/ville-relations.js) : ici on n'affiche que son etat (m.rel).
import * as Vie from "../lib/jeux/vie.js";
import * as R from "../lib/jeux/relations.js";
import { h } from "./interface.js";
import { fabriquerEtiquette } from "./avatar.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });
const duree = (ms) => (ms >= 3600000 ? `${Math.ceil(ms / 3600000)} h` : `${Math.max(1, Math.ceil(ms / 60000))} min`);
const PHRASES = { ami: "veut devenir votre ami(e).", meilleur: "veut devenir votre meilleur(e) ami(e) 💛.", couple: "vous demande en couple ❤️." };

// ---------------------------------------------------------------- les messages du serveur
export function recevoir(m, msg) {
  if (msg.t === "rel") {
    m.rel = msg.rel;
    m.relRedessiner?.();
    m.vieVille?.majHud?.();
  } else if (msg.t === "rel-demande") {
    m.ui.demande(`${msg.nom} ${PHRASES[msg.type] || "vous fait une demande."}`,
      () => envoyer(m, { action: "rel-reponse", a: msg.de, type: msg.type, oui: true }),
      () => envoyer(m, { action: "rel-reponse", a: msg.de, type: msg.type, oui: false }),
      { cle: `rel:${msg.de}:${msg.type}` });
  } else if (msg.t === "rel-icones") {
    m.relIcones = msg.delta ? { ...(m.relIcones || {}), ...msg.icones } : msg.icones || {};
    for (const k of Object.keys(m.relIcones)) if (!m.relIcones[k]) delete m.relIcones[k];
    for (const j of m.joueurs.values()) majEtiquette(m, j);
  }
}

// le pseudo d'un joueur avec son icone (💛 / ❤️)
// (et son titre de carriere, s'il en affiche un : voir carrieres.js)
export const nomAvecIcone = (m, id, nom) => `${m.relIcones?.[id] ? `${nom} ${m.relIcones[id]}` : nom}${m.titresCarriere?.[id] ? ` · ${m.titresCarriere[id]}` : ""}`;
export function majEtiquette(m, j) {
  const voulu = nomAvecIcone(m, j.id, j.nom);
  if (!j.avatar?.groupe || j.etiquetteNom === voulu || (!j.etiquetteNom && voulu === j.nom)) return;
  const tag = j.avatar.groupe.children.find((o) => o.isSprite && o.renderOrder === 5);
  if (!tag) return;
  const neuve = fabriquerEtiquette(voulu, j.couleur, j.role === "admin" ? "Admin" : j.role === "bureau" ? "Bureau" : "");
  tag.material.map?.dispose();
  tag.material.map = neuve.material.map;
  tag.material.needsUpdate = true;
  j.etiquetteNom = voulu;
}

export const nbDemandes = (m) => m.rel?.recues?.length || 0;

// ---------------------------------------------------------------- dans l'appli Amis
// en haut de la liste : mes demandes recues (avec Accepter / Refuser) et le compte de meilleurs amis
export function sectionAmis(m, contenu) {
  const r = m.rel;
  if (!r) return;
  if (r.recues.length) {
    contenu.append(h("h3", { texte: `Demandes reçues (${r.recues.length})` }));
    for (const d of r.recues) {
      contenu.append(h("div", { class: "ami" },
        h("div", {}, h("b", { texte: `${R.TYPES[d.type].emoji} ${d.nom}` }), h("small", { texte: PHRASES[d.type] })),
        h("div", { class: "rangee" },
          h("button", { class: "b b-plein", type: "button", texte: "Accepter", onclick: () => envoyer(m, { action: "rel-reponse", a: d.de, type: d.type, oui: true }) }),
          h("button", { class: "b", type: "button", texte: "Refuser", onclick: () => envoyer(m, { action: "rel-reponse", a: d.de, type: d.type, oui: false }) }))));
    }
  }
  if (r.envoyees.length) contenu.append(h("p", { class: "note", texte: `Demandes envoyées en attente : ${r.envoyees.map((d) => `${R.TYPES[d.type].emoji} ${d.nom}`).join(", ")}.` }));
  contenu.append(h("p", { class: "note", texte: `💛 Meilleurs amis : ${r.meilleurs.length} sur ${r.max.meilleurs}${r.couple ? ` · ❤️ En couple avec ${r.couple.nom}` : ""} · Demandes possibles aujourd’hui : ${r.demandesRestantes}.` }));
}

// les boutons d'un ami : meilleur ami (demande ou retrait) et couple
export function boutonsAmi(m, a) {
  const r = m.rel;
  if (!r) return [];
  const meilleur = r.meilleurs.some((b) => b.id === a.id);
  const enAttente = (type) => r.envoyees.some((d) => d.a === a.id && d.type === type);
  const boutons = [];
  if (meilleur) boutons.push(h("button", { class: "b", type: "button", texte: "💔", title: "Retirer des meilleurs amis", onclick: () => { if (confirm(`Retirer ${a.nom} de vos meilleurs amis ?`)) envoyer(m, { action: "rel-retirer", a: a.id, type: "meilleur" }); } }));
  else boutons.push(h("button", { class: "b", type: "button", texte: enAttente("meilleur") ? "💛…" : "💛", title: enAttente("meilleur") ? "Demande envoyée" : "Demander en meilleur ami", disabled: enAttente("meilleur") || r.meilleurs.length >= r.max.meilleurs ? true : undefined, onclick: () => envoyer(m, { action: "rel-demande", a: a.id, type: "meilleur" }) }));
  if (r.couple?.id === a.id) boutons.push(h("button", { class: "b b-plein", type: "button", texte: "❤️", title: "Mon couple", onclick: () => ouvrirMonCouple(m) }));
  else if (!r.couple) boutons.push(h("button", { class: "b", type: "button", texte: enAttente("couple") ? "❤️…" : "❤️", title: enAttente("couple") ? "Demande envoyée" : "Demander en couple", disabled: enAttente("couple") ? true : undefined, onclick: () => envoyer(m, { action: "rel-demande", a: a.id, type: "couple" }) }));
  return boutons;
}

// ---------------------------------------------------------------- la page « Mon couple »
export function ouvrirMonCouple(m) {
  const corps = h("div", { class: "couple" });
  let montant = String(Vie.localDe(10000));
  const dessiner = () => {
    const r = m.rel;
    if (!r) { corps.replaceChildren(h("p", { class: "note", texte: "Chargement…" })); return; }
    const c = r.couple;
    if (!c) {
      const amis = (m.vieVille?.vie?.amis || []);
      corps.replaceChildren(
        h("p", { texte: "Vous n’êtes pas en couple. Demandez en couple un ami : il faut qu’il accepte." }),
        !r.majeur ? h("div", { class: "age" }, h("p", { class: "note", texte: "Le couple est réservé aux personnes de 18 ans et plus." }),
          h("button", { class: "b", type: "button", texte: "J’ai 18 ans ou plus", onclick: () => { envoyer(m, { action: "majeur", oui: true }); setTimeout(() => envoyer(m, { action: "rel-etat" }), 500); } })) : "",
        r.rupture ? h("p", { class: "note alerte", texte: `Après une rupture, il faut attendre : encore ${duree(r.rupture)}.` }) : "",
        ...r.recues.filter((d) => d.type === "couple").map((d) => h("div", { class: "ami" }, h("b", { texte: `❤️ ${d.nom} vous demande en couple` }),
          h("div", { class: "rangee" }, h("button", { class: "b b-plein", type: "button", texte: "Accepter", onclick: () => envoyer(m, { action: "rel-reponse", a: d.de, type: "couple", oui: true }) }),
            h("button", { class: "b", type: "button", texte: "Refuser", onclick: () => envoyer(m, { action: "rel-reponse", a: d.de, type: "couple", oui: false }) })))),
        h("h3", { texte: "Mes amis" }),
        amis.length ? h("div", {}, ...amis.map((a) => h("div", { class: "ami" }, h("b", { texte: a.nom }),
          h("button", { class: "b", type: "button", texte: "❤️ Demander en couple", onclick: () => envoyer(m, { action: "rel-demande", a: a.id, type: "couple" }) })))) : h("p", { class: "note", texte: "Ajoutez d’abord quelqu’un en ami (appli Amis)." }));
      return;
    }
    const interrupteur = (cat) => {
      const p = c.partage[cat.id];
      const etat = p.actif ? "✅ Actif" : p.moi && p.lui ? `⏳ Dans ${duree(p.dans)}` : p.moi ? "⌛ Vous avez accepté, l’autre doit accepter aussi" : p.lui ? "L’autre a accepté, à vous de choisir" : "⛔ Coupé";
      return h("div", { class: "ami" },
        h("div", {}, h("b", { texte: `${cat.emoji} ${cat.nom}` }), h("small", { texte: cat.aide }), h("small", { texte: etat })),
        h("button", { class: p.moi ? "b" : "b b-plein", type: "button", texte: p.moi ? "Couper" : "Partager", onclick: () => envoyer(m, { action: "rel-partage", categorie: cat.id, oui: !p.moi }) }));
    };
    const details = [];
    if (c.ways) details.push(h("p", { class: "note", texte: `📲 Ways de ${c.nom} : ${c.ways.numero} · compte ${c.ways.compte}. Vos virements entre vous sont sans frais.` }));
    if (c.partage.argent.actif) {
      const champ = h("input", { type: "number", min: "0", value: montant, "aria-label": "Montant à prendre", oninput: () => { montant = champ.value; } });
      details.push(h("div", { class: "ami" }, h("div", {}, h("b", { texte: "💰 Prendre sur son compte" }), h("small", { texte: `Vous pouvez encore prendre ${f(c.retrait)} aujourd’hui (la limite protège son compte).` })),
        h("div", { class: "rangee" }, champ, h("button", { class: "b b-plein", type: "button", texte: "Prendre", disabled: c.retrait < R.RETRAIT_MIN ? true : undefined, onclick: () => envoyer(m, { action: "rel-retrait", montant: Vie.versFcfa(Number(champ.value)) }) }))));
    }
    if (c.maison) details.push(h("div", { class: "ami" }, h("div", {}, h("b", { texte: `🏠 Maison de ${c.nom}` }), h("small", { texte: "Vous pouvez y entrer et y construire." })),
      h("button", { class: "b", type: "button", texte: "🚕 Y aller en taxi", onclick: () => { m.ui.fermerPanneau(); envoyer(m, { action: "rel-taxi" }); } })));
    for (const b of c.entreprises) details.push(h("div", { class: "ami" }, h("div", {}, h("b", { texte: `🏢 ${b.nom}` }), h("small", { texte: `Niveau ${b.niveau} · caisse ${f(b.caisse)} (l’argent va chez ${c.nom})` })),
      h("div", { class: "rangee" },
        h("button", { class: "b", type: "button", texte: "Encaisser pour lui", onclick: () => envoyer(m, { action: "rel-biz", sub: "encaisser", id: b.id }) }),
        h("button", { class: "b", type: "button", texte: "Développer", onclick: () => envoyer(m, { action: "rel-biz", sub: "ameliorer", id: b.id }) }))));
    if (c.vehicules.length) details.push(h("p", { class: "note", texte: `🚗 Vous pouvez appeler et conduire : ${c.vehicules.map((k) => `${Vie.VEHICULES[k].emoji} ${Vie.VEHICULES[k].nom}`).join(", ")} (appli Garage).` }));
    const jour = (t) => new Date(t).toLocaleDateString("fr-FR");
    corps.replaceChildren(
      h("h3", { texte: `❤️ En couple avec ${c.nom} ${c.en ? "🟢" : "⚪"}` }),
      h("p", { class: "note", texte: `Depuis le ${jour(c.depuis)}.${c.fortune != null ? ` Fortune du couple : ${f(c.fortune)} (chaque bien n’est compté qu’une fois).` : ""}` }),
      h("p", { class: "note", texte: "Chacun garde ses biens et son argent. Un partage ne marche que si vous l’avez accepté tous les deux, et chacun peut le couper quand il veut." }),
      h("h3", { texte: "Ce que vous partagez" }),
      ...R.CATEGORIES.map(interrupteur),
      ...details,
      h("h3", { texte: "Journal de l’argent" }),
      r.journal.length ? h("ul", { class: "articles" }, ...r.journal.slice(0, 15).map((j) => h("li", {}, h("span", { texte: j.sens === "pris" ? `${j.avec} a pris ${f(j.montant)} sur votre compte` : `Vous avez pris ${f(j.montant)} à ${j.avec}` }), h("small", { texte: new Date(j.quand).toLocaleString("fr-FR") })))) : h("p", { class: "note", texte: "Aucun mouvement pour l’instant." }),
      h("h3", { texte: "Rupture" }),
      h("p", { class: "note", texte: "Si vous rompez, chacun garde ses biens et son argent, et tous les partages s’arrêtent. Il faut ensuite attendre 24 h avant de se remettre en couple." }),
      h("button", { class: "b", type: "button", texte: "💔 Rompre", onclick: () => { if (confirm(`Rompre avec ${c.nom} ? C’est définitif.`) && confirm("Vraiment ? Chacun garde ses biens, mais vous ne serez plus en couple.")) envoyer(m, { action: "rel-retirer", a: c.id, type: "couple", confirme: true }); } }));
  };
  dessiner();
  m.relRedessiner = dessiner;
  envoyer(m, { action: "rel-etat" });
  m.ui.ouvrirPanneau("❤️ Mon couple", corps, { large: true, onFermer: () => { if (m.relRedessiner === dessiner) m.relRedessiner = null; } });
}

// ---------------------------------------------------------------- le menu d'un joueur proche : demander, ou ne plus l'etre
// (partout ou l'on voit un ami, un meilleur ami ou son conjoint, on peut mettre fin a la relation)
export function actionsRelations(m, j) {
  const r = m.rel;
  const amis = m.vieVille?.vie?.amis?.some((a) => a.id === j.id);
  if (!r || !amis) return [];
  const meilleur = r.meilleurs.some((b) => b.id === j.id);
  const conjoint = r.couple?.id === j.id;
  const liste = [];
  if (!meilleur) liste.push(["💛 Demander en meilleur ami", () => envoyer(m, { action: "rel-demande", a: j.id, type: "meilleur" }), "Il faut qu’il accepte"]);
  else liste.push(["💔 Ne plus être meilleur ami", () => { if (confirm(`Ne plus être meilleur ami avec ${j.nom} ?`)) envoyer(m, { action: "rel-retirer", a: j.id, type: "meilleur" }); }, "Vous restez amis"]);
  if (conjoint) liste.push(["💔 Divorcer", () => { if (confirm(`Rompre avec ${j.nom} ? C’est définitif.`) && confirm("Vraiment ? Chacun garde ses biens et son argent.")) envoyer(m, { action: "rel-retirer", a: j.id, type: "couple", confirme: true }); }, "Chacun garde ses biens"]);
  else if (!r.couple) liste.push(["❤️ Demander en couple", () => envoyer(m, { action: "rel-demande", a: j.id, type: "couple" }), "Il faut qu’il accepte"]);
  liste.push(["✕ Ne plus être ami", () => { if (confirm(`Ne plus être ami avec ${j.nom} ?${conjoint ? " Cela met aussi fin à votre couple." : ""}`)) envoyer(m, { action: "ami-retirer", a: j.id }); }, "Retire aussi le meilleur ami et le couple"]);
  return liste;
}
