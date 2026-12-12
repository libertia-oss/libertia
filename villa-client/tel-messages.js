// L'appli Messages du telephone : la liste des conversations privees, une conversation en bulles, un nouveau message,
// l'envoi d'une photo de la galerie a un ami et d'un message vocal. Les messages passent par le meme canal prive que la
// discussion du jeu (m.ui.prives) : ce qu'on ecrit ici apparait aussi dans l'onglet « Privé », et inversement.
import { h } from "./interface.js";
import { galerie } from "./tel-etat.js";

const heure = (t) => (t ? new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "");
// connecte = ici dans la meme ville, ou ailleurs (le serveur le dit dans la fiche de l'ami : en)
const enLigne = (m, id) => m.joueurs.has(id) || Boolean(m.vieVille?.vie?.amis?.find((a) => a.id === id)?.en);
const amisDe = (m) => m.vieVille?.vie?.amis || [];

const rond = (nom, couleur) => h("span", { class: "msg-rond", style: { background: couleur || "#3B82F6" }, texte: (nom || "?").trim().slice(0, 1).toUpperCase(), "aria-hidden": "true" });

// ---------------------------------------------------------------- la liste
export function appMessages(os, corps) {
  const m = os.m;
  const liste = h("ul", { class: "msg-liste" });
  const dessiner = () => {
    const convs = [...m.ui.prives.entries()].map(([id, c]) => ({ id, ...c, dernier: c.messages.at(-1) })).sort((a, b) => (b.dernier?.t || 0) - (a.dernier?.t || 0));
    liste.replaceChildren(...(convs.length ? convs.map((c) => h("li", {}, h("button", { class: `msg-ligne${c.nonLus ? " non-lu" : ""}`, type: "button", onclick: () => ouvrirConversation(os, c.id, c.nom, c.couleur) },
      rond(c.nom, c.couleur),
      h("span", { class: "msg-texte" }, h("b", { texte: `${enLigne(m, c.id) ? "🟢 " : ""}${c.nom}` }), h("small", { texte: c.dernier ? `${c.dernier.moi ? "Vous : " : ""}${c.dernier.texte}` : "" })),
      h("span", { class: "msg-cote" }, h("small", { texte: heure(c.dernier?.t) }), c.nonLus ? h("i", { class: "pastille", texte: String(c.nonLus) }) : null))))
      : [h("li", { class: "note", texte: "Aucune conversation. Touchez « Nouveau message » pour écrire à un ami ou à quelqu’un qui est connecté." })]));
  };
  corps.classList.add("msg-corps");
  corps.replaceChildren(h("button", { class: "b b-plein msg-nouveau", type: "button", texte: "✍️ Nouveau message", onclick: () => nouveau(os) }), liste);
  dessiner();
  os.surMessage = () => { if (liste.isConnected) dessiner(); };
  return () => { if (os.surMessage) os.surMessage = null; };
}

// le choix du destinataire : mes amis (connectes d'abord) puis les autres personnes connectees
function nouveau(os, titre = "Nouveau message", choisir = null) {
  const m = os.m;
  const amis = amisDe(m);
  const presents = [...m.joueurs.values()];
  const tous = new Map();
  for (const a of amis) tous.set(a.id, { id: a.id, nom: a.nom, ami: true, en: enLigne(m, a.id), couleur: m.joueurs.get(a.id)?.couleur });
  if (!choisir) for (const j of presents) if (!tous.has(j.id)) tous.set(j.id, { id: j.id, nom: j.nom, ami: false, en: true, couleur: j.couleur });
  const rangs = [...tous.values()].sort((a, b) => Number(b.en) - Number(a.en) || Number(b.ami) - Number(a.ami) || a.nom.localeCompare(b.nom));
  const vue = h("div", { class: "contenu-tel" }, h("ul", { class: "msg-liste" }, ...(rangs.length ? rangs.map((c) => h("li", {}, h("button", { class: "msg-ligne", type: "button", disabled: c.en ? undefined : true, onclick: () => { os.retirerVue(); if (choisir) choisir(c); else ouvrirConversation(os, c.id, c.nom, c.couleur); } },
    rond(c.nom, c.couleur), h("span", { class: "msg-texte" }, h("b", { texte: `${c.en ? "🟢" : "⚪"} ${c.nom}${c.ami ? " · ami" : ""}` }), h("small", { texte: c.en ? "Connecté(e)" : "Hors ligne" })))))
    : [h("li", { class: "note", texte: choisir ? "Aucun ami pour l’instant : ajoutez quelqu’un en ami (appli Amis)." : "Personne d’autre n’est connecté." })])));
  os.pousserVue(titre, vue);
}

// ---------------------------------------------------------------- une conversation
export function ouvrirConversation(os, id, nom, couleur) {
  const m = os.m;
  if (!m.ui.prives.has(id)) m.ui.prives.set(id, { nom, couleur, messages: [], nonLus: 0 });
  const conv = () => m.ui.prives.get(id);
  const fil = h("div", { class: "msg-fil", role: "log", "aria-live": "polite" });
  const champ = h("input", { type: "text", class: "champ", maxlength: "200", placeholder: "Message…", "aria-label": `Message pour ${nom}`, autocomplete: "off", enterkeyhint: "send" });
  const note = h("small", { class: "note msg-etat" });
  const envoyer = (e) => {
    e.preventDefault();
    const t = champ.value.trim();
    if (!t) return;
    if (os.reglages.avion) { m.ui.toast("✈️ Mode avion", "Désactivez-le pour écrire."); return; }
    m.reseau.envoyer({ t: "mp", a: id, texte: t });
    champ.value = "";
  };
  const dessiner = () => {
    const c = conv();
    c.nonLus = 0;
    m.ui.majPastille();
    fil.replaceChildren(...c.messages.map((x) => h("div", { class: `bulle${x.moi ? " moi" : ""}` }, x.img ? h("img", { class: "bulle-photo", src: x.img, alt: "Photo reçue", loading: "lazy" }) : null, x.img && x.texte === "📷 Photo" ? null : h("span", { texte: x.texte }), h("small", { texte: heure(x.t) }))));
    fil.scrollTop = fil.scrollHeight;
    const en = enLigne(m, id);
    champ.disabled = !en;
    note.textContent = en ? "" : `${nom} n’est pas connecté(e) : écrivez-lui quand il ou elle revient.`;
  };
  const vocal = h("button", { class: "b", type: "button", "aria-label": "Message vocal", texte: "🎙️", onclick: () => import("./telephone.js").then((x) => x.enregistrerVocal(m, id)) });
  const photo = h("button", { class: "b", type: "button", "aria-label": "Envoyer une photo de la galerie", texte: "🖼️", onclick: () => choisirPhoto(os, id, nom) });
  const form = h("form", { class: "msg-saisie", onsubmit: envoyer }, photo, champ, vocal, h("button", { class: "b b-plein", type: "submit", texte: "➤", "aria-label": "Envoyer" }));
  const vue = h("div", { class: "msg-conv" }, fil, note, form);
  const vueNav = os.pousserVue(nom, vue);
  const ancien = os.surMessage;
  os.surMessage = (avec) => { if (avec === undefined || avec === id) dessiner(); else ancien?.(avec); };
  dessiner();
  vueNav.onFermer = () => { os.surMessage = ancien || null; ancien?.(); };
  setTimeout(() => champ.focus(), 80);
}

// ---------------------------------------------------------------- les photos
// Reduit une photo pour la faire tenir dans un message (60 000 caracteres au plus) : 480 px, qualite decroissante.
async function reduire(url) {
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
  const largeur = Math.min(480, img.width);
  const c = document.createElement("canvas");
  c.width = largeur; c.height = Math.round(largeur * img.height / img.width);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  for (const q of [0.7, 0.55, 0.42, 0.3]) { const d = c.toDataURL("image/jpeg", q); if (d.length <= 58000) return d; }
  return null;
}

export const dernieresEnvoyees = new Map();       // destinataire -> la photo envoyee (pour l'afficher quand le serveur confirme)

export async function envoyerPhoto(os, id, url) {
  const m = os.m;
  if (os.reglages.avion) { m.ui.toast("✈️ Mode avion", "Désactivez-le pour envoyer."); return; }
  const img = await reduire(url).catch(() => null);
  if (!img) { m.ui.toast("Photo trop lourde pour un message."); return; }
  dernieresEnvoyees.set(id, img);
  m.reseau.envoyer({ t: "photo", a: id, img });
}

function choisirPhoto(os, id, nom) {
  const corps = h("div", { class: "contenu-tel" });
  import("./tel-camera.js").then((x) => {
    x.appGalerie(os, corps, { choisir: async (p) => {
      const entiere = await galerie.lire(p.id);
      os.retirerVue();
      if (entiere) envoyerPhoto(os, id, entiere.url);
    } });
  });
  os.pousserVue(`Photo pour ${nom}`, corps);
}

// depuis la galerie : « Envoyer » une photo a un ami connecte
export function choisirDestinataire(os, photo) {
  nouveau(os, "Envoyer à…", (c) => envoyerPhoto(os, c.id, photo.url));
}

// ---------------------------------------------------------------- ce qui arrive du reseau
export function recevoirPhoto(m, msg) {
  m.ui.prive({ avec: msg.de, nom: msg.nom, couleur: msg.couleur, texte: "📷 Photo", moi: false, img: msg.img });
}

export function photoEnvoyee(m, msg) {
  const img = dernieresEnvoyees.get(msg.a);
  if (!img) return;
  dernieresEnvoyees.delete(msg.a);
  const nom = m.joueurs.get(msg.a)?.nom || m.ui.prives.get(msg.a)?.nom || "ami";
  m.ui.prive({ avec: msg.a, nom, texte: "📷 Photo", moi: true, img });
  m.ui.toast("📷 Photo envoyée.");
}
