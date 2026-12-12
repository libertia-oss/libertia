// Manger ASSIS dans un restaurant (lib/jeux/restos.js) : on s'installe a une table (a deux, face a face), on ouvre la carte, on commande,
// l'assiette arrive sur la table et le joueur la mange bouchee par bouchee (fourchette, tete penchee : tout le monde le voit).
// On reste assis aussi longtemps qu'on veut, on reprend un plat, un verre, on discute. A deux, c'est un rendez-vous : le serveur
// ajoute des points d'amitie (et de bien-etre) a chaque minute passee a la meme table (villa-serveur/vie.js, tickVie).
// Le serveur decide de tout (la carte, les prix, les besoins) : ici on demande et on montre.
import { CylinderGeometry, Group, Mesh, MeshLambertMaterial, SphereGeometry } from "three";
import { h } from "./interface.js";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Resto from "../lib/jeux/restos.js";
import { SPEC } from "./produits.js";

const f = Vie.francs;
const etat = { id: null, bouton: null, veille: null, assiette: null, bouchees: 0, minuteur: null, onglet: "plats", attente: null };

// la couleur d'un plat (celle de son illustration) pour la bouchee et le contenu de l'assiette
const couleurPlat = (k) => SPEC[k]?.[1] || "#C98B4B";
const couleurBoisson = (k) => SPEC[k]?.[1] || "#F2A93B";

export function assis(m, id) {
  etat.id = id;
  m.restoAssis = id;
  nettoyerBouton();
  etat.bouton = h("button", { class: "b b-plein bouton-carte", type: "button", texte: "🍽️ La carte", onclick: () => ouvrirCarte(m, id) });
  Object.assign(etat.bouton.style, { position: "fixed", left: "50%", bottom: "calc(env(safe-area-inset-bottom,0px) + 150px)", transform: "translateX(-50%)", zIndex: "25" });
  document.body.append(etat.bouton);
  m.ui.toast("🍽️ Bonne table !", "Ouvrez la carte, commandez, mangez aussi longtemps que vous voulez. À deux : rendez-vous 💞", 4200);
  clearInterval(etat.veille);
  // on se leve (bouger, Echap) : plus de table, plus d'assiette
  etat.veille = setInterval(() => { if (!m.place) leve(m); }, 600);
}

function nettoyerBouton() { etat.bouton?.remove(); etat.bouton = null; }
function leve(m) {
  clearInterval(etat.veille);
  clearInterval(etat.minuteur);
  etat.minuteur = null;
  nettoyerBouton();
  retirerAssiette(m);
  etat.id = null; etat.bouchees = 0; etat.attente = null;
  m.restoAssis = null;
}
function retirerAssiette(m) {
  if (!etat.assiette) return;
  m.scene.remove(etat.assiette.groupe);
  etat.assiette.groupe.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
  etat.assiette = null;
}

// ---------------------------------------------------------------- la carte
export function ouvrirCarte(m, id) {
  const vv = m.vieVille;
  const lieu = Resto.RESTOS[id];
  if (!lieu || !vv) return;
  const L = vv.villeId;
  const corps = h("div", { class: "comptoir catalogue restaurant" });
  const dessiner = () => {
    const majeur = vv.vie?.majeur;
    const assisIci = Boolean(m.restoAssis);
    const puces = h("div", { class: "rayons" }, ...[["plats", "🍽️ Plats"], ["boissons", "🥤 Boissons"]].map(([k, nom]) =>
      h("button", { class: `puce-rayon${etat.onglet === k ? " actif" : ""}`, type: "button", texte: nom, onclick: () => { etat.onglet = k; dessiner(); } })));
    let contenu;
    if (etat.onglet === "plats") {
      const plats = Resto.carte(id, L).filter((k) => Vie.NOURRITURE[k] && Vie.venduDans(Vie.NOURRITURE[k], L));
      contenu = h("div", { class: "grille-produits" }, ...plats.map((k) => {
        const a = Vie.NOURRITURE[k];
        return vv.fiche({ id: k, nom: a.nom, prix: Vie.prixNourriture(k, Resto.SUPPLEMENT_SALLE), sous: vv.effets(a),
          boutons: [h("button", { class: "b b-plein", type: "button", texte: "Commander", onclick: () => commander(m, "plat", k) })] });
      }));
    } else {
      const bar = Resto.barDe(id);
      const B = Vie.BARS[bar];
      const liste = (B?.boissons || []).filter((k) => Vie.BOISSONS[k] && (!Vie.BOISSONS[k].alcool || majeur));
      const soft = liste.filter((k) => !Vie.BOISSONS[k].alcool).slice(0, 10);
      const autres = liste.filter((k) => Vie.BOISSONS[k].alcool).slice(0, 12);
      contenu = h("div", {},
        h("div", { class: "grille-produits" }, ...[...soft, ...autres].map((k) => {
          const b = Vie.BOISSONS[k];
          return vv.fiche({ id: k, nom: b.nom + (b.alcool ? " (18+)" : ""), prix: Vie.prixBoisson(k, bar), sous: vv.effets(b) || "sans alcool",
            boutons: [h("button", { class: "b b-plein", type: "button", texte: "Commander", onclick: () => commander(m, "boisson", k, bar) })] });
        })),
        majeur ? h("p", { class: "note alerte", texte: "L’abus d’alcool est dangereux pour la santé. À consommer avec modération." }) : h("p", { class: "note", texte: "Boissons alcoolisées : réservées aux 18 ans et plus (à déclarer au bar de l’Espace Cascade)." }));
    }
    corps.replaceChildren(
      h("p", { class: "note", texte: `Votre argent : ${f(vv.vie?.argent || 0)}. ${assisIci ? "Vous êtes à table : l’assiette arrive devant vous, mangez à votre rythme." : "Asseyez-vous à une table pour voir votre joueur manger (service +25 % à table)."}` }),
      puces, contenu);
  };
  dessiner();
  vv.redessiner = dessiner;
  m.ui.ouvrirPanneau(`${lieu.emoji} ${restoNom(id)}`, corps, { large: true, onFermer: () => { if (vv.redessiner === dessiner) vv.redessiner = null; } });
}

const restoNom = (id) => V.lieu(id)?.nom || id;

function commander(m, sorte, k, bar) {
  if (sorte === "plat" && etat.bouchees > 0) { m.ui.toast("😋 Finissez d’abord votre assiette", "Une assiette à la fois : prenez votre temps."); return; }
  etat.attente = { sorte, k, jusqu: Date.now() + 5000 };
  m.restoAttente = true;
  if (sorte === "plat") m.reseau.envoyer({ t: "vie", action: "acheter", article: k });
  else m.reseau.envoyer({ t: "vie", action: "boire", boisson: k, bar });
}

// ---------------------------------------------------------------- le service
// appelee quand le serveur confirme le paiement
export function servi(m) {
  m.restoAttente = false;
  const a = etat.attente;
  etat.attente = null;
  if (!a || Date.now() > a.jusqu) return;
  m.ui.fermerPanneau();
  if (a.sorte === "boisson") {
    m.joueur.jus(couleurBoisson(a.k));
    m.joueur.geste("boire", m.t, 4.5);
    m.reseau.envoyer({ t: "geste", geste: "boire" });
    return;
  }
  etat.bouchees = m.restoAssis ? Resto.BOUCHEES : 3;
  const total = etat.bouchees;
  if (m.restoAssis) poserAssiette(m, a.k);
  m.joueur.plat(couleurPlat(a.k));
  clearInterval(etat.minuteur);
  const prochaine = () => {
    if (etat.bouchees <= 0) { fin(m); return; }
    m.joueur.geste("manger", m.t, 2.2);
    m.reseau.envoyer({ t: "geste", geste: "manger" });
    etat.bouchees--;
    if (etat.assiette) etat.assiette.nourriture.scale.setScalar(Math.max(0.05, etat.bouchees / total));
  };
  prochaine();
  etat.minuteur = setInterval(prochaine, 2600);
}
function fin(m) {
  clearInterval(etat.minuteur);
  etat.minuteur = null;
  etat.bouchees = 0;
  retirerAssiette(m);
  m.joueur.dire("😋 Délicieux !", m.t, 2.5);
}

// l'assiette sur la table, devant le convive (le siege regarde la table : « devant » = le cap du joueur)
function poserAssiette(m, k) {
  retirerAssiette(m);
  const c = m.controles;
  const g = new Group();
  const blanche = new Mesh(new CylinderGeometry(0.22, 0.19, 0.025, 20), new MeshLambertMaterial({ color: "#F8FAFC" }));
  const nourriture = new Mesh(new SphereGeometry(0.15, 12, 8), new MeshLambertMaterial({ color: couleurPlat(k) }));
  nourriture.scale.y = 0.45;
  nourriture.position.y = 0.05;
  g.add(blanche, nourriture);
  g.position.set(c.pos.x + Math.sin(c.rot) * 0.78, 0.86, c.pos.z + Math.cos(c.rot) * 0.78);
  m.scene.add(g);
  etat.assiette = { groupe: g, nourriture };
}
