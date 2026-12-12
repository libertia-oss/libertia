// Les voyages entre les villes (ecrans cote navigateur) : gare maritime (bateau), peage (route, avec SA voiture), ecran de traversee,
// arrivee dans la ville. L'avion se prend au comptoir de l'aerogare (aeroport-ui.js, meme comptoir que l'aeroport international).
// Le serveur decide de tout (villa-serveur/ville-voyages.js) : ici on demande et on montre. Clavier, tactile et manette : tout est
// fait de vrais boutons (la manette et le clavier naviguent de bouton en bouton, le premier est deja selectionne).
// Charge a la demande (vieville.js : agir, ou message « voy » du serveur).
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Y from "../lib/jeux/voyages.js";
import { h } from "./interface.js";

const f = Vie.francs;
let vv = null;                       // la VieVille
let panneauMode = null;              // le moyen dont l'ecran est ouvert (« bateau » | « voiture »)
let redessiner = null;               // redessine le panneau ouvert
let etat = null;                     // le dernier voy-etat du serveur
let ecran = null;                    // l'ecran de traversee { el, fin, timer, demande }
let arrivee = false;                 // l'arrivee est deja prise en charge

const envoyer = (action, extra = {}) => vv.m.reseau.envoyer({ t: "vie", action, ...extra });
const duree = (s) => { s = Math.max(0, Math.round(s)); return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`; };

export function brancher(vieVille) { vv = vieVille; }

// ---------------------------------------------------------------- les messages du serveur
export function recevoir(msg) {
  if (!vv) return;
  switch (msg.type) {
    case "etat":
      etat = msg;
      if (msg.ticket && !ecran) traversee(msg.ticket);        // un billet est en cours : on reprend l'ecran
      redessiner?.();
      break;
    case "traversee": traversee(msg.ticket, msg.reprise); break;
    case "arrivee": arriver(msg); break;
    case "libre": fermerEcran(); break;
  }
}

// ---------------------------------------------------------------- les comptoirs
export function ouvrir(quoi) {
  if (!vv) return;
  if (quoi === "maritime") return comptoir("bateau", "🚢 Gare maritime");
  if (quoi === "peage") return comptoir("voiture", "🛣️ Péage de la route des villes");
  if (quoi === "train") return comptoir("train", "🚆 Gare : trains vers les villes du pays");
}

function comptoir(mode, titre) {
  const m = vv.m;
  panneauMode = mode;
  etat = null;
  const corps = h("div", { class: "comptoir voyage-comptoir" });
  const maj = () => {
    try {
      if (!etat || etat.mode !== mode) { corps.replaceChildren(h("p", { class: "note", texte: "Un instant…" })); return; }
      corps.replaceChildren(...contenu(mode));
      if (!corps.contains(document.activeElement)) corps.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
    } catch (e) { console.error("voyages", e); }
  };
  redessiner = maj;
  maj();
  m.ui.ouvrirPanneau(titre, corps, { onFermer: () => { if (redessiner === maj) { redessiner = null; panneauMode = null; } } });
  envoyer("voy-etat", { mode });
}

function contenu(mode) {
  const argent = vv.vie?.argent || 0;
  const bloque = Boolean(etat.ticket) || etat.attente > 0;
  const voiture = etat.voiture;
  const notes = [];
  if (mode === "train") notes.push(h("p", { class: "note", texte: `Votre argent : ${f(argent)}. Le train relie les villes d’un même pays : peu cher, quelques dizaines de secondes. Pour un autre pays : l’avion, le bateau ou la route.` }));
  else if (mode === "bateau") notes.push(h("p", { class: "note", texte: `Votre argent : ${f(argent)}. Le bateau coûte moins cher que l’avion, mais la traversée est plus longue. Chaque ville a ses joueurs, son argent et sa maison : le billet est une dépense.` }));
  else {
    notes.push(h("p", { class: "note", texte: `Votre argent : ${f(argent)}. Le péage se paie au volant de SA voiture : elle voyage avec vous et vous attend à l’arrivée (garage de la ville d’arrivée). Pas de moto, de vélo, de bateau ni d’avion.` }));
    notes.push(voiture
      ? h("p", { class: "note", texte: `${voiture.emoji} ${voiture.nom} : cette voiture voyage avec vous.` })
      : h("p", { class: "alerte", texte: "Montez d’abord dans votre voiture (téléphone > Garage), puis revenez au péage." }));
  }
  if (etat.ticket) notes.push(h("p", { class: "alerte", texte: "Un voyage est déjà en cours." }));
  else if (etat.attente > 0) notes.push(h("p", { class: "alerte", texte: `⏳ Prochain départ possible dans ${duree(etat.attente / 1000)} (délai entre deux voyages).` }));
  if (!etat.trajets.length) notes.push(h("p", { class: "alerte", texte: mode === "voiture" ? "Aucune route ne part d’ici." : mode === "train" ? "Aucun train ne part d’ici." : "Aucune traversée." }));
  const liste = h("ul", { class: "articles" }, ...etat.trajets.map((t) => {
    const trop = argent < t.prix;
    const off = bloque || trop || (mode === "voiture" && !voiture);
    return h("li", {},
      h("span", { texte: `${t.emoji || ""} ${t.nom}` }),
      h("small", { texte: `${t.continent || ""}${t.route ? ` · ${t.route}` : ""} · ${duree(t.secondes)}${trop ? " · pas assez d’argent" : ""}` }),
      h("b", { texte: f(t.prix) }),
      h("button", { class: "b b-plein", type: "button", texte: mode === "voiture" ? "Payer et partir" : "Acheter le billet", disabled: off ? true : undefined, onclick: () => vv.m.ui.confirmerDebit({ objet: `${mode === "voiture" ? "Péage" : "Billet"} vers ${t.nom || t.vers}`, prix: t.prix, solde: argent, admin: vv.vie?.admin, onOk: () => { vv.m.ui.fermerPanneau(); envoyer("voy-partir", { mode, vers: t.vers }); } }) }));
  }));
  const pied = mode === "train" ? h("p", { class: "note", texte: "🚆 Le train ne dessert que les villes de votre pays. Pour un autre pays : l’avion (aérogare du centre), le bateau ou la route." }) : mode === "voiture"
    ? h("p", { class: "note", texte: "🛣️ Dans un même pays, la route nationale relie ses villes. Entre pays, la route passe par Kazéhon (Mizukaze) : pour aller d’un pays à un autre sans passer par Kazéhon, prenez le bateau ou l’avion." })
    : h("p", { class: "note", texte: "✈️ Plus rapide : l’avion (aérogare du centre). 🛣️ Moins cher : la route, avec votre voiture (péage)." });
  return [...notes, liste, pied];
}

// ---------------------------------------------------------------- l'ecran de traversee
// Il reste jusqu'a l'arrivee ; si la page est rechargee, le serveur renvoie le billet et l'ecran reprend (voy-etat / entree dans la ville).
function traversee(t, reprise = false) {
  if (!t) return;
  const m = vv.m;
  if (ecran) fermerEcran();
  vv.m.ui.fermerPanneau?.();
  // la voiture du trajet a deja quitte le garage : on descend sans la garer
  if (vv.volant) { vv.volant.sansGarer = true; vv.descendre(true); }
  try { m.controles.bloque = true; } catch { /* sans controles */ }
  const scene = { avion: ["✈️", "avion"], bateau: ["🚢", "bateau"], voiture: ["🚗", "route"], train: ["🚆", "route"], route: [t.veh ? "🚗" : "🚶", "route"] }[t.mode] || ["🧭", "avion"];
  vv.m.voyageEnCours = performance.now();                 // (la frontiere sait que la route nationale a bien demarre)
  const barre = h("i", {});
  const compte = h("b", { texte: "" });
  const el = h("div", { class: `voyage-ecran ${scene[1]}`, role: "dialog", "aria-modal": "true", "aria-label": `Voyage vers ${t.nom}`, tabindex: "-1" },
    h("div", { class: "voyage-ciel" }),
    h("div", { class: "voyage-vehicule", texte: scene[0] }),
    h("div", { class: "voyage-sol" }),
    h("div", { class: "voyage-carte" },
      h("h2", { texte: `${Y.MODES[t.mode]?.verbe || "Voyage"} vers ${t.emoji || ""} ${t.nom}` }),
      t.route ? h("p", { texte: t.route }) : null,
      t.vehNom ? h("p", { texte: `🚙 ${t.vehNom} voyage avec vous.` }) : null,
      h("div", { class: "voyage-barre" }, barre),
      h("p", { class: "voyage-reste" }, "Arrivée dans ", compte),
      h("small", { texte: t.mode === "route" ? `Les deux villes sont sur la même carte du pays : vous entrez dans ${t.nom} par la route, ${t.veh ? "toujours au volant" : "à pied"}.` : "Si la connexion coupe, votre voyage est gardé : à votre retour vous reprenez le trajet. Rien n’est perdu." })));
  m.ui.hud.append(el);
  el.focus({ preventScroll: true });
  const fin = performance.now() + t.reste;
  const total = Math.max(1, t.duree || t.reste);
  const maj = () => {
    const reste = Math.max(0, fin - performance.now());
    barre.style.width = `${Math.min(100, (1 - reste / total) * 100)}%`;
    compte.textContent = duree(Math.ceil(reste / 1000));
    if (reste <= 0) demander();
  };
  const e = { el, fin, timer: setInterval(maj, 250), demande: 0 };
  ecran = e;
  maj();
  if (reprise) m.ui.toast("🧭 Voyage en cours", `Direction ${t.nom}.`, 2500);
}

// le temps est ecoule : on demande l'arrivee (le serveur verifie l'heure et envoie vers la ville) ; on reessaie si rien ne vient
function demander() {
  if (!ecran) return;
  const maintenant = performance.now();
  if (maintenant - ecran.demande < 3000) return;
  ecran.demande = maintenant;
  envoyer("voy-arriver");
}

function fermerEcran() {
  if (!ecran) return;
  clearInterval(ecran.timer);
  ecran.el.remove();
  ecran = null;
  try { vv.m.controles.bloque = false; } catch { /* sans controles */ }
}

// ---------------------------------------------------------------- l'arrivee (dans la ville d'arrivee, juste apres l'entree)
async function arriver(msg) {
  if (arrivee) return;
  arrivee = true;
  const m = vv.m;
  fermerEcran();
  const lieu = msg.lieu || Y.AEROGARE.entree;
  // le chargement de la ville se fait SOUS le voile, avec son texte (avant : un ecran noir muet de 30 a 45 s) ; s'il echoue, le voyage reste garde
  vv.fondu(async () => {
    try { await vv.preparerVille(); } catch (e) {
      console.error("voyages", e); arrivee = false;
      m.ui.toast("🧭 La ville n’a pas pu se charger.", "Votre voyage est gardé : rechargez la page pour le reprendre.", 8000);
      return;
    }
    m.quitterPlace?.();
    const p = V.versMonde(lieu.x, lieu.z);
    // (route nationale : on arrive dans le sens de la marche, tourne vers la ville, la camera derriere soi)
    const cap = Number.isFinite(lieu.cap) ? lieu.cap : Math.PI;
    m.controles.teleporter(p.x, p.z, cap);
    m.controles.lacet = Number.isFinite(lieu.cap) ? cap + Math.PI : 0;
    m.reseau.envoyer({ t: "vie", action: "arrivee-ville" });
    const moyen = { avion: "L’avion se pose", bateau: "Le bateau accoste", voiture: "Vous franchissez le péage", train: "Le train entre en gare", route: "Vous entrez par la route nationale (la carte du pays montre les deux villes)" }[msg.mode] || "Bienvenue";
    m.ui.banniere(`${Y.MODES[msg.mode]?.emoji || "🧭"} Bienvenue à ${msg.nom || "la ville"} !`, `${moyen}.${msg.vehNom ? ` ${msg.vehNom} est avec vous : il vous attend (téléphone > Garage).` : ""}`, { dore: true, duree: 7000 });
    // sa voiture est arrivee avec soi : on la prend au volant, quelques instants apres (le serveur doit connaitre notre position)
    if (msg.veh) setTimeout(() => m.reseau.envoyer({ t: "vie", action: "appeler-voiture", type: msg.veh }), msg.mode === "route" ? 450 : 900);
  }, `${Y.MODES[msg.mode]?.emoji || "🧭"} Chargement de ${msg.nom || "la ville"}…`);
}
