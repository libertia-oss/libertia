// Les BOUTIQUES du monde d'un pays (restaurant, maquis, supermarche, marche, concession, hopital) : le menu, la caisse et le catalogue qu'on ouvre en etant
// DANS une salle. Memes catalogues, memes prix et memes effets que la ville (lib/jeux/vie.js) ; le joueur doit etre dans le monde et pres d'un lieu de ce type
// (table lib/jeux/cartes/donnees/lieux-<pays>.json). Tout vient du navigateur est hostile : cles par entree(), prix calcules ici, argent par payerVille().
// Messages { t: "vie", action: "boutique-menu" | "boutique-acheter", type, article, garder } ; reponses { t: "boutique", ... } et { t: "achat", ... }.
import * as Vie from "../lib/jeux/vie.js";
import * as Regions from "../lib/jeux/cartes/regions.js";
import { LIEUX } from "../lib/jeux/cartes/donnees/index.js";
import { entree } from "../lib/jeux/surs.js";

export const PROXIMITE_BOUTIQUE = 90;
export const TYPES_BOUTIQUE = ["restaurant", "maquis", "supermarche", "marche", "concession", "hopital"];
const OU = { restaurant: ["alaba", "late", "garba", "plage"], supermarche: ["supermarche"], marche: ["marche"] };
const SOIN = { nom: "Consultation et soins", emoji: "🏥", prix: 3000, besoins: { energie: 30, hygiene: 20, faim: 10 }, xp: 10 };
const BARS_MONDE = "alaba";

// le menu d'un type, avec les prix reels (celui de la ville : profil().prix) : [{ id, nom, emoji, prix, info, garder? }]
export function menuDe(villa, type, capitale) {
  const prix = villa.profil().prix; const l = [];
  if (type === "restaurant" || type === "supermarche" || type === "marche") {
    const fact = type === "marche" ? 0.85 : type === "supermarche" ? 1.1 : 1.15;
    for (const [id, a] of Object.entries(Vie.NOURRITURE)) if (a.ou?.some((o) => OU[type].includes(o)) && Vie.venduDans(a, capitale) && !a.alcool) l.push({ id, nom: a.nom, emoji: a.emoji, prix: Vie.prixNourriture(id, fact, prix), info: a.faim ? `+${a.faim} faim` : "", garder: type !== "restaurant" });
  } else if (type === "maquis") {
    for (const id of Vie.BARS[BARS_MONDE].boissons) { const b = Vie.BOISSONS[id]; if (b && Vie.venduDans(b, capitale)) l.push({ id, nom: b.nom, emoji: b.emoji, prix: Vie.prixBoisson(id, BARS_MONDE, prix), info: b.alcool ? "alcool (18 ans et plus)" : "" }); }
  } else if (type === "concession") {
    for (const [id, d] of Object.entries(Vie.VEHICULES)) if (!d.cache && (d.sorte === "voiture" || d.sorte === "moto" || d.sorte === "velo") && Vie.venduEn(d, capitale)) l.push({ id, nom: d.nom, emoji: d.emoji, prix: d.prix, info: d.niveau > 1 ? `niveau ${d.niveau}` : "" });
  } else if (type === "hopital") l.push({ id: "soin", nom: SOIN.nom, emoji: SOIN.emoji, prix: SOIN.prix, info: "énergie, hygiène, faim" });
  return l;
}

export function installerBoutiquesMonde(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), boutique: actionBoutique };
}

async function actionBoutique(ws, moi, m, maintenant) {
  // Le prefixe « boutique » attrape AUSSI les actions des boutiques de joueurs de la galerie (boutique-voir, -prix, -stocker, -retirer, -revendre,
  // et -acheter avec bid/cle/n) : elles gardent leur module (ville-commerce.js). Les boutiques du monde n'ont que boutique-menu et
  // boutique-acheter avec un « type » et un « article ». Avant : « Gérer ma boutique » et tout le kiosque répondaient « boutiques du monde ».
  const duMonde = m.action === "boutique-menu" || (m.action === "boutique-acheter" && typeof m.article === "string");
  if (!duMonde) return this.actionCommerce(ws, moi, m, maintenant);
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const pays = this.paysMonde?.();
  if (!pays || moi.monde !== pays) return refus("Les boutiques du monde s’ouvrent dans le monde de ce pays.");
  const type = typeof m.type === "string" && TYPES_BOUTIQUE.includes(m.type) ? m.type : null; if (!type) return;
  const lieux = entree(LIEUX, pays) || [];
  const R = Regions.REGIONS[pays];
  if (!lieux.some(([t, x, z]) => t === type && Math.hypot(moi.x - (x + R.x0), moi.z - (z + R.z0)) <= PROXIMITE_BOUTIQUE)) return refus("Il faut être devant la porte de cette boutique.");
  const capitale = R.capitale; const v = this.vieDe(moi.id); if (!v) return;
  const menu = menuDe(this, type, capitale);
  if (m.action === "boutique-menu") return this.envoyer(ws, { t: "boutique", type, menu });
  if (m.action !== "boutique-acheter") return;
  const art = typeof m.article === "string" ? menu.find((x) => x.id === m.article) : null; if (!art) return refus("Ce n’est pas vendu ici.");
  const info = (type === "maquis" ? entree(Vie.BOISSONS, art.id) : type === "concession" ? entree(Vie.VEHICULES, art.id) : type === "hopital" ? SOIN : entree(Vie.NOURRITURE, art.id)); if (!info) return;
  if (info.alcool && !v.majeur) return refus("Réservé aux 18 ans et plus (déclarez-le au bar de l’Espace Cascade).");
  if (type === "concession") {
    if (v.vehicules.includes(art.id)) return refus("Vous l’avez déjà : appelez-le depuis votre téléphone (Garage).");
    if (Vie.niveauDe(v.xp) < info.niveau) return refus(`Il faut être niveau ${info.niveau} pour ${info.nom}.`);
  }
  if (!this.payerVille(ws, moi.id, art.prix, art.nom)) return;
  this.venteBusiness?.(type === "supermarche" ? "supermarche" : type === "restaurant" || type === "maquis" ? "restaurant" : null, art.prix);
  if (type === "concession") v.vehicules.push(art.id);
  else if (type === "hopital") { this.ajouterBesoins(moi.id, SOIN.besoins); this.gagner(moi.id, { xp: SOIN.xp, sansHumeur: true }, "🏥 Soins"); }
  else if (type === "maquis") { this.ajouterBesoins(moi.id, info); if (info.alcool) v.ivresse = { v: (v.ivresse?.v || 0) + info.alcool, t: Date.now() }; }
  else if (art.garder && m.garder) v.inventaire[art.id] = Math.min(20, (v.inventaire[art.id] || 0) + 1);
  else this.consommer(moi.id, info, art.id);
  this.garderVie(moi.id);
  this.envoyer(ws, { t: "achat", texte: `${art.emoji} ${art.nom}`, prix: art.prix });
  return this.envoyerVie(moi.id);
}
