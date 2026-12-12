// L'espace jeux : appeler des joueurs pour jouer ENSEMBLE (a 2 ou plus), et accepter ou refuser les appels.
// Rien ne s'impose au milieu de l'ecran : les appels attendent ici, un compteur sur 🎮 dit combien. Seule une
// invitation adressee a quelqu'un le previent vraiment (notification « Voir / Plus tard »).
// Quand on accepte, on est emmene a la partie : assis a la table, dans l'equipe d'en face, sur le ring…
import { nomVilleActive as NV } from "./ville-active.js";
import { TERRAIN as FOOT } from "../lib/jeux/ballon.js";
import { TERRAIN as BASKET } from "../lib/jeux/basket.js";
import { h } from "./interface.js";

// [code, nom, emoji, joueurs qu'on peut attendre en plus de soi]
export const JEUX_APPEL = [
  ["dames", "Dames", "⚫", 1], ["echecs", "Échecs", "♞", 1], ["p4", "Puissance 4", "🔴", 1], ["ludo", "Ludo", "🎲", 3],
  ["cartes", "Huit américain", "🃏", 3], ["quartiers", `Quartiers de ${NV()}`, "🏙️", 3], ["basket", "Basket", "🏀", 9],
  ["foot", "Mini-foot", "⚽", 9], ["ring", "Combat au ring", "🥊", 1], ["mime", "Devine mon mime", "🎭", 15],
  ["serpent", "Serpent à deux", "🐍", 1],
];
const EMOJI = Object.fromEntries(JEUX_APPEL.map(([c, , e]) => [c, e]));
const MAX = Object.fromEntries(JEUX_APPEL.map(([c, , , m]) => [c, m]));
const TABLES = ["dames", "echecs"];
const SALONS = ["p4", "ludo", "cartes", "quartiers"];

function lieuLisible(a) {
  if (/-\d$/.test(a.lieu || "")) return `table ${a.lieu.slice(-1)}${SALONS.includes(a.jeu) && a.jeu !== "p4" ? " du jardin des jeux" : " de la salle de jeux"}`;
  return { basket: "terrain de basket", foot: "terrain de foot", ring: "ring du dojo", mime: "scène des mimes", serpent: "borne d’arcade (salle de jeux)" }[a.jeu] || "";
}

function depuis(quand) {
  const min = Math.max(0, Math.round((Date.now() - quand) / 60000));
  return min < 1 ? "à l’instant" : `il y a ${min} min`;
}

// Le nombre d'appels qui attendent une reponse de ma part (le compteur de 🎮) ; « cible » : l'un m'est adresse.
export function compterAppels(liste = []) {
  const attente = liste.filter((a) => !a.moi && !a.repondu);
  return { n: attente.length, cible: attente.some((a) => a.pourMoi) };
}

// Ou suis-je assis pour ce jeu ? (on appelle alors a SA table)
function maTable(m, jeu) {
  const t = m.plateaux?.assis;
  if (t && t.jeu === jeu) return t.id;
  for (const [id, s] of m.salons || []) if (s.jeu === jeu && s.places?.some((p) => p?.id === m.moi.id)) return id;
  return null;
}

export function ouvrirEspaceJeux(moteur, { avec = null, jeu = null } = {}) {
  const m = moteur;
  const enJeu = TABLES.concat(SALONS).find((j) => maTable(m, j));
  const choix = { jeu: jeu || enJeu || "dames", pour: new Set(avec ? [avec.id] : []), places: 1 };
  const corps = h("div", { class: "espace-jeux" });
  const envoyer = (message) => m.reseau.envoyer({ t: "appel", ...message });

  const ligne = (a, titre, boutons) => h("li", { class: `appel${a.pourMoi ? " pour-moi" : ""}` },
    h("span", { class: "appel-emoji", "aria-hidden": "true", texte: EMOJI[a.jeu] || "🎮" }),
    h("div", { class: "appel-texte" },
      h("b", { texte: titre }),
      h("small", { texte: [lieuLisible(a), depuis(a.quand), a.oui.length ? `oui : ${a.oui.join(", ")}` : ""].filter(Boolean).join(" · ") })),
    h("div", { class: "appel-boutons" }, ...boutons));

  const formulaire = () => {
    const f = h("div", { class: "appel-form" });
    const puces = (liste, actif, choisir) => h("div", { class: "choix-mots" }, ...liste.map(([v, texte]) => h("button", {
      type: "button", "aria-pressed": String(actif(v)), texte, onclick: () => { choisir(v); dessiner(); },
    })));
    const autres = [...m.joueurs.values()].sort((x, y) => x.nom.localeCompare(y.nom));
    f.append(
      h("p", { class: "note", texte: "Choisissez un jeu et qui appeler : tout le monde (l’appel attend dans l’espace jeux de chacun) ou des personnes précises (elles sont prévenues)." }),
      h("b", { texte: "Jeu" }),
      puces(JEUX_APPEL.map(([c, nom, e]) => [c, `${e} ${nom}`]), (v) => v === choix.jeu, (v) => { choix.jeu = v; choix.places = Math.min(choix.places, MAX[v]); }),
      h("b", { texte: "Avec qui ?" }),
      puces([["*", "Tout le monde"], ...autres.map((j) => [j.id, j.nom])], (v) => (v === "*" ? !choix.pour.size : choix.pour.has(v)), (v) => {
        if (v === "*") choix.pour.clear();
        else if (choix.pour.has(v)) choix.pour.delete(v);
        else choix.pour.add(v);
      }));
    if (MAX[choix.jeu] > 1) {
      f.append(h("b", { texte: "Combien de joueurs attendez-vous ?" }),
        puces(Array.from({ length: Math.min(5, MAX[choix.jeu]) }, (_, i) => [i + 1, String(i + 1)]), (v) => v === choix.places, (v) => { choix.places = v; }));
    }
    const ici = maTable(m, choix.jeu);
    f.append(h("div", { class: "rangee" }, h("button", {
      class: "b b-plein", type: "button", texte: choix.pour.size ? "📨 Inviter" : "📣 Appeler tout le monde",
      onclick: () => envoyer({ action: "creer", jeu: choix.jeu, places: choix.places, pour: [...choix.pour], lieu: ici }),
    })), ici ? h("p", { class: "note", texte: "Vous êtes assis à cette table : on vous y rejoindra." }) : "");
    return f;
  };

  const dessiner = () => {
    const liste = m.appels || [];
    const pourMoi = liste.filter((a) => a.pourMoi && !a.repondu);
    const ouverts = liste.filter((a) => !a.moi && !a.cible && !a.repondu);
    const miens = liste.filter((a) => a.moi);
    const repondre = (a, oui) => envoyer({ action: "repondre", id: a.id, oui });
    corps.replaceChildren(
      ...(pourMoi.length ? [h("h3", { texte: "Pour vous" }), h("ul", { class: "liste" }, ...pourMoi.map((a) => ligne(a, `${a.de.nom} vous invite : ${a.nom}`, [
        h("button", { class: "b b-plein", type: "button", texte: "Accepter", onclick: () => repondre(a, true) }),
        h("button", { class: "b", type: "button", texte: "Refuser", onclick: () => repondre(a, false) }),
      ])))] : []),
      h("h3", { texte: "Parties ouvertes" }),
      ouverts.length
        ? h("ul", { class: "liste" }, ...ouverts.map((a) => ligne(a, `${a.de.nom} cherche ${a.places - a.oui.length > 1 ? `${a.places - a.oui.length} joueurs` : "un joueur"} : ${a.nom}`, [
          h("button", { class: "b b-plein", type: "button", texte: "Rejoindre", onclick: () => repondre(a, true) }),
          h("button", { class: "b", type: "button", texte: "Ignorer", onclick: () => repondre(a, false) }),
        ])))
        : h("p", { class: "note", texte: "Personne n’appelle pour l’instant. Lancez un appel ci-dessous !" }),
      ...(miens.length ? [h("h3", { texte: "Mes appels" }), h("ul", { class: "liste" }, ...miens.map((a) => ligne(a, `${a.nom} — ${a.cible ? `pour ${a.pour.join(", ")}` : "ouvert à tous"} (${a.oui.length}/${a.places})`, [
        h("button", { class: "b", type: "button", texte: "Annuler", onclick: () => envoyer({ action: "annuler", id: a.id }) }),
      ])))] : []),
      h("h3", { texte: "Appeler des joueurs" }),
      formulaire());
  };

  m.ui.ouvrirPanneau("🎮 Espace jeux", corps, { onFermer: () => { if (m.espaceJeux?.corps === corps) m.espaceJeux = null; } });
  m.espaceJeux = { corps, dessiner };
  dessiner();
}

// Aller a la partie et y prendre sa place. « createur » : c'est moi qui ai appele (mon partenaire arrive).
export async function rejoindre(moteur, a, { createur = false } = {}) {
  const m = moteur;
  const c = m.controles;
  const plan = m.monde.plan;
  const aller = (x, z) => {
    m.quitterPlace?.();
    c.teleporter(x, z);
    // le serveur doit connaitre la nouvelle place avant la demande (equipe, table…)
    m.reseau.envoyer({ t: "bouge", x: +c.pos.x.toFixed(2), z: +c.pos.z.toFixed(2), r: +c.rot.toFixed(2), a: 0, y: 0 });
  };
  const loin = (x, z, d) => Math.hypot(c.pos.x - x, c.pos.z - z) > d;
  // deja a la borne du Serpent, en duel ou en attente : le serveur nous met ensemble. Surtout ne pas fermer le
  // panneau de la borne (le fermer, c'est quitter le duel).
  if (a.jeu === "serpent" && m.arcadeSerpent?.duel) return;
  m.ui.fermerPanneau();
  if (TABLES.includes(a.jeu) || SALONS.includes(a.jeu)) {
    const o = plan.objets.find((x) => (x.type === "table_jeu" || x.type === "table_jardin") && x.table === a.lieu);
    if (TABLES.includes(a.jeu)) {
      if (m.plateaux?.assis?.id === a.lieu) return;
      if (m.plateaux?.assis) m.reseau.envoyer({ t: "table", table: m.plateaux.assis.id, action: "lever" });
      if (o) aller(o.x + 1.7, o.z);
      m.reseau.envoyer({ t: "table", table: a.lieu, action: "asseoir" });
    } else {
      if (o && loin(o.x, o.z, 3)) aller(o.x + 1.7, o.z);
      if (!m.salons?.get(a.lieu)?.places?.some((p) => p?.id === m.moi.id)) m.reseau.envoyer({ t: "salon", salon: a.lieu, action: "asseoir" });
      await m.ouvrirModule("salon", a.lieu);
    }
  } else if (a.jeu === "basket" || a.jeu === "foot") {
    const foot = a.jeu === "foot";
    const T = foot ? { x: (FOOT.x0 + FOOT.x1) / 2, z: FOOT.zc } : BASKET;
    const equipes = foot ? m.sports?.foot?.equipes : m.sports?.basketMatch?.etat?.equipes;
    const mienne = equipes?.get(m.moi.id);
    // on equilibre : celui qui arrive prend l'equipe la moins nombreuse (l'auteur de l'appel garde la sienne,
    // ou prend la 0 s'il n'en a pas encore : on le compte deja)
    const n = [0, 0];
    for (const v of equipes?.values() || []) if (v === 0 || v === 1) n[v]++;
    if (!createur && equipes?.get(a.de.id) === undefined) n[0]++;
    const cote = createur ? (mienne ?? 0) : n[1] <= n[0] ? 1 : 0;
    if (loin(T.x, T.z, 9)) aller(T.x + (cote ? 3.5 : -3.5), T.z);
    if (mienne !== cote) m.reseau.envoyer({ t: foot ? "foot" : "basket", action: "equipe", cote });
  } else if (a.jeu === "ring") {
    const o = plan.objets.find((x) => x.type === "ring");
    if (o && loin(o.x, o.z, o.cote / 2 + 3)) aller(o.x - o.cote / 2 - 1.2, o.z);
    m.sports?.entrerRing?.();
  } else if (a.jeu === "mime") {
    const o = plan.objets.find((x) => x.type === "scene_mime");
    if (o && loin(o.x, o.z, 5)) aller(o.x, o.z - 2.6);
    m.ouvrirModule("mime");
  } else if (a.jeu === "serpent") {
    const o = plan.objets.find((x) => x.type === "borne_arcade" && x.jeu === "serpent");
    if (o && loin(o.x, o.z, 3)) aller(o.x + Math.sin(o.rot || 0) * 1.1, o.z + Math.cos(o.rot || 0) * 1.1);
    (await m.charger("arcade")).ouvrirArcade(m, "serpent", { duel: true });
  }
}
