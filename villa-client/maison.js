// Les maisons du lotissement Libertia, bloc par bloc (facon Minecraft) : chacun reclame SA parcelle (12 x 12 m),
// pose des blocs de 1 m (terre, brique, bois, verre, wax, lampes...) et des meubles (lit, douche, frigo, tele...)
// qui servent vraiment (dormir, se doucher...). On marche dedans et on monte sur les blocs.
// Et l'on construit avec les MATHS : une fonction (y = f(x), h = f(x, z), ou une forme f(x, y, z) <= 0) pose les
// blocs toute seule — une arche en parabole, un mur en sinus, une pyramide, une sphere...
// Le serveur garde les blocs, fait payer chaque bloc et verifie que c'est bien votre parcelle.
import {
  BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial,
  Plane, PlaneGeometry, Raycaster, SphereGeometry, SRGBColorSpace, Vector2, Vector3,
} from "three";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import { MAISONS_PRETES } from "../lib/jeux/maisons_pretes.js";
import { h } from "./interface.js";
import { construireMaisonReelle, decorMaisonReelle, lireMoteur, materiauxLumineux, reglerMoteur } from "./maison-reel.js";
import { matiere } from "./graphisme.js";
import { cuisiniere3D, frigo3D } from "./maison-cuisine.js";
import { animerPortes, construirePieces, reglerStyleVille, solDePiece } from "./maison-pieces.js";
import { construireMaisonArchi } from "./maison-archi.js";
import { maisonPrete } from "../lib/jeux/maisons_pretes.js";

const SOL = 0.13;                 // le dessus du trottoir et des parcelles
const N = V.COTE_PARCELLE;
const HMAX = V.HAUTEUR_MAX;
const cle = (x, y, z) => `${x},${y},${z}`;
const ACTIONS_MEUBLES = { dormir: "Dormir", doucher: "Prendre une douche", frigo: "Ouvrir le frigo", cuisiner: "Cuisiner", tele: "Regarder la télé", canape: "S’asseoir sur le canapé", clim: "Profiter de la clim", sono: "Mettre de la musique", robotcuisine: "Faire cuisiner le robot", robotmajordome: "Appeler le robot majordome", robotcompagnon: "Jouer avec le robot compagnon", drone: "Piloter le drone", domotique: "Régler la domotique", ordinateur: "Utiliser l’ordinateur", console: "Jouer à la console", etudier: "Réviser au bureau" };

// ---------------------------------------------------------------- des meubles simples (une case chacun)
// UNE matiere par (couleur, reglages) pour tous les meubles de toutes les maisons : avant, chaque meuble creait la sienne (100 maisons =
// plus de 1 000 matieres, autant de changements d'etat pour la carte graphique, et autant de recompilations quand la vue en coupe change).
const matieresMeubles = new Map();
function matiereMeuble(c, o) {
  const cle = `${c}|${JSON.stringify(o)}`;
  let mt = matieresMeubles.get(cle);
  if (!mt) { mt = matiere(lireMoteur(), { color: c, roughness: 0.7, ...o }); matieresMeubles.set(cle, mt); }
  return mt;
}
function meuble(type) {
  const g = new Group();
  const m = (c, o = {}) => matiereMeuble(c, o);
  const b = (mat, l, hh, p, x, y, z) => { const k = new Mesh(new BoxGeometry(l, hh, p), mat); k.position.set(x, y, z); k.castShadow = true; g.add(k); return k; };
  switch (type) {
    case 40: b(m("#C9A15B"), 0.95, 0.04, 0.95, 0, 0.02, 0); break;                                   // natte
    case 41: b(m("#6B4226"), 0.98, 0.35, 0.98, 0, 0.17, 0); b(m("#F8FAFC"), 0.92, 0.12, 0.92, 0, 0.41, 0); b(m("#3B82F6"), 0.92, 0.05, 0.6, 0, 0.49, 0.15); b(m("#FFFFFF"), 0.5, 0.1, 0.22, 0, 0.52, -0.33); break;
    case 58: b(m("#6B4226"), 0.98, 0.35, 0.98, 0, 0.17, 0); b(m("#F8FAFC"), 0.92, 0.12, 0.92, 0, 0.41, 0); b(m("#EC4899"), 0.92, 0.05, 0.6, 0, 0.49, 0.15); for (const x of [-0.24, 0.24]) b(m("#FFFFFF"), 0.4, 0.1, 0.22, x, 0.52, -0.33); break;   // lit double : deux oreillers
    case 42: b(m("#E5E7EB"), 0.95, 0.06, 0.95, 0, 0.03, 0); b(matiere(lireMoteur(), { color: "#9FD3E8", transparent: true, opacity: 0.35 }), 0.95, 2, 0.03, 0, 1, 0.46); b(m("#9CA3AF", { metalness: 0.8 }), 0.05, 2.1, 0.05, -0.4, 1.05, -0.4); break;
    case 43: return frigo3D();                                                                           // la porte s'ouvre sur les etagères (maison-cuisine.js)
    case 44: b(m("#374151"), 0.9, 0.5, 0.4, 0, 0.25, 0); b(m("#0B0F19", { roughness: 0.2 }), 0.95, 0.56, 0.05, 0, 0.82, 0); break;
    case 45: b(m("#7C2D12"), 0.98, 0.42, 0.85, 0, 0.21, 0); b(m("#7C2D12"), 0.98, 0.45, 0.2, 0, 0.62, -0.32); break;
    case 46: b(m("#A16207"), 0.95, 0.05, 0.6, 0, 0.75, 0); for (const x of [-0.42, 0.42]) b(m("#4B5563"), 0.05, 0.75, 0.55, x, 0.37, 0); b(m("#1F2937"), 0.4, 0.28, 0.03, 0, 0.92, -0.15); break;
    case 47: { b(m("#92400E"), 0.4, 0.4, 0.4, 0, 0.2, 0); const f = new Mesh(new SphereGeometry(0.38, 10, 8), m("#15803D")); f.position.y = 0.8; g.add(f); break; }
    case 48: b(m("#F8FAFC"), 0.9, 0.3, 0.25, 0, 1.9, -0.35); break;
    case 49: for (const x of [-0.3, 0.3]) { b(m("#0F172A"), 0.36, 0.9, 0.36, x, 0.45, 0); const hp = new Mesh(new CylinderGeometry(0.1, 0.1, 0.02, 14), m("#64748B")); hp.rotation.x = Math.PI / 2; hp.position.set(x, 0.6, 0.19); g.add(hp); } break;
    case 50: return cuisiniere3D();                                                                      // four, poele et plat (maison-cuisine.js)                                          // cuisiniere
    case 51: b(m("#6B4F2A"), 0.95, 0.05, 0.6, 0, 0.75, 0); b(m("#1F2937"), 0.5, 0.32, 0.03, 0, 1.0, -0.12); b(m("#9CA3AF"), 0.1, 0.2, 0.06, 0, 0.87, -0.12); b(m("#111827"), 0.42, 0.02, 0.16, 0, 0.78, 0.12); break;   // ordinateur
    case 52: b(m("#6B4F2A"), 0.7, 0.4, 0.5, 0, 0.2, 0); b(m("#111827"), 0.34, 0.07, 0.22, 0, 0.44, 0); b(m("#2563EB"), 0.05, 0.03, 0.05, -0.1, 0.49, 0.02); b(m("#EF4444"), 0.05, 0.03, 0.05, 0.1, 0.49, 0.02); break; // console
    case 53: case 54: case 55: { const c = type === 55 ? "#F59E0B" : type === 54 ? "#64748B" : "#94A3B8"; b(m(c, { metalness: 0.5 }), 0.55, 0.9, 0.45, 0, 0.45, 0); b(m("#111827"), 0.4, 0.22, 0.05, 0, 0.78, 0.24); for (const x of [-0.12, 0.12]) { const e = new Mesh(new SphereGeometry(0.04, 8, 8), m("#38BDF8", { emissive: "#38BDF8" })); e.position.set(x, 0.78, 0.27); g.add(e); } break; }
    case 56: b(m("#0EA5E9"), 0.5, 0.12, 0.5, 0, 0.9, 0); for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) b(m("#111827"), 0.22, 0.03, 0.22, x, 0.95, z); b(m("#334155"), 0.06, 0.6, 0.06, 0, 0.3, 0); break;
    case 57: b(m("#E5E7EB"), 0.5, 0.7, 0.25, 0, 0.35, 0); b(m("#22C55E", { emissive: "#22C55E" }), 0.4, 0.08, 0.03, 0, 0.5, 0.14); break;
    default: b(m("#888888"), 0.9, 0.9, 0.9, 0, 0.45, 0);
  }
  return g;
}

// ---------------------------------------------------------------- des fonctions mathematiques, sans eval
// Un petit analyseur : nombres, x, y, z, + - * / ^, parentheses, sin cos tan sqrt abs floor round exp log min max, pi, e.
export function compiler(texte) {
  const s = String(texte).toLowerCase().replace(/\s+/g, "").replace(/²/g, "^2").replace(/³/g, "^3").replace(/×/g, "*").replace(/÷/g, "/").replace(/,/g, ".");
  let i = 0;
  const F = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, round: Math.round, exp: Math.exp, log: Math.log, ln: Math.log, min: Math.min, max: Math.max, racine: Math.sqrt };
  const C = { pi: Math.PI, e: Math.E };
  const voir = () => s[i];
  const lire = (c) => { if (s[i] === c) { i++; return true; } return false; };
  function primaire() {
    if (lire("(")) { const v = somme(); if (!lire(")")) throw new Error("parenthèse"); return v; }
    if (lire("-")) { const v = puissance(); return (e) => -v(e); }
    const m = /^[0-9]*\.?[0-9]+/.exec(s.slice(i));
    if (m) { i += m[0].length; const n = Number(m[0]); return () => n; }
    const w = /^[a-z]+/.exec(s.slice(i));
    if (w) {
      i += w[0].length;
      const nom = w[0];
      if (nom === "x" || nom === "y" || nom === "z") return (e) => e[nom];
      if (C[nom] !== undefined) return () => C[nom];
      if (F[nom]) {
        if (!lire("(")) throw new Error(`« ${nom} » sans parenthèse`);
        const args = [somme()];
        while (lire(";") || lire("|")) args.push(somme());
        if (!lire(")")) throw new Error("parenthèse");
        return (e) => F[nom](...args.map((a) => a(e)));
      }
      throw new Error(`« ${nom} » inconnu`);
    }
    throw new Error("expression incomplète");
  }
  function puissance() {
    const a = primaire();
    if (lire("^")) { const b = facteurSigne(); return (e) => a(e) ** b(e); }
    return a;
  }
  function facteurSigne() { if (lire("-")) { const v = puissance(); return (e) => -v(e); } return puissance(); }
  function produit() {
    let a = facteurSigne();
    for (;;) {
      if (lire("*")) { const b = facteurSigne(); const k = a; a = (e) => k(e) * b(e); }
      else if (lire("/")) { const b = facteurSigne(); const k = a; a = (e) => k(e) / b(e); }
      else if (voir() && /[a-z0-9(]/.test(voir())) { const b = facteurSigne(); const k = a; a = (e) => k(e) * b(e); }   // « 2x »
      else return a;
    }
  }
  function somme() {
    let a = produit();
    for (;;) {
      if (lire("+")) { const b = produit(); const k = a; a = (e) => k(e) + b(e); }
      else if (lire("-")) { const b = produit(); const k = a; a = (e) => k(e) - b(e); }
      else return a;
    }
  }
  const f = somme();
  if (i < s.length) throw new Error(`« ${s.slice(i, i + 6)} » inattendu`);
  return (x = 0, y = 0, z = 0) => { const v = f({ x, y, z }); return Number.isFinite(v) ? v : NaN; };
}

// Les blocs que pose une fonction, en coordonnees de la parcelle (x, z de 0 a 11 ; y de 0 a 13). Le repere des maths :
// x et z centres sur la parcelle (de -5,5 a 5,5), y = la hauteur.
export function blocsDeFonction(sorte, texte, type, rangee = 6) {
  const f = compiler(texte);
  const liste = [];
  const c = (N - 1) / 2;
  if (sorte === "courbe") {
    // y = f(x) : un mur qui suit la courbe (une colonne pleine jusqu'a la courbe), dans la rangee choisie
    for (let x = 0; x < N; x++) {
      const hh = Math.round(f(x - c));
      if (!Number.isFinite(hh)) continue;
      for (let y = 0; y < Math.min(HMAX, hh); y++) liste.push([x, y, rangee, type]);
    }
  } else if (sorte === "arche") {
    // y = f(x) : seulement la courbe elle-meme (une arche, un pont), 1 bloc d'epaisseur
    for (let x = 0; x < N; x++) {
      const hh = Math.round(f(x - c));
      if (Number.isFinite(hh) && hh >= 0 && hh < HMAX) liste.push([x, hh, rangee, type]);
    }
  } else if (sorte === "surface") {
    // h = f(x, z) : une colonne par case (terrain, pyramide, cone...)
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
      const hh = Math.round(f(x - c, 0, z - c));
      if (!Number.isFinite(hh)) continue;
      for (let y = 0; y < Math.min(HMAX, hh); y++) liste.push([x, y, z, type]);
    }
  } else {
    // f(x, y, z) <= 0 : une forme pleine (sphere : x^2 + (y-5)^2 + z^2 - 25)
    for (let x = 0; x < N; x++) for (let y = 0; y < HMAX; y++) for (let z = 0; z < N; z++) {
      const v = f(x - c, y, z - c);
      if (Number.isFinite(v) && v <= 0) liste.push([x, y, z, type]);
    }
  }
  return liste.slice(0, 1500);
}

export const EXEMPLES = [
  { sorte: "arche", texte: "8 - 0.25x^2", nom: "Arche (parabole)" },
  { sorte: "courbe", texte: "3 + 2sin(x)", nom: "Mur en vague (sinus)" },
  { sorte: "surface", texte: "6 - abs(x) - abs(z)", nom: "Pyramide (valeurs absolues)" },
  { sorte: "surface", texte: "7 - sqrt(x^2 + z^2)", nom: "Cône" },
  { sorte: "forme", texte: "x^2 + (y-5)^2 + z^2 - 25", nom: "Sphère (rayon 5)" },
  { sorte: "courbe", texte: "floor(x + 6)", nom: "Escalier (partie entière)" },
  { sorte: "forme", texte: "max(abs(x); abs(z)) - 5 + 0*y", nom: "Murs d’enceinte (carré)" },
];

// ---------------------------------------------------------------- les maisons
export class Maisons {
  constructor(moteur, ville) {
    this.m = moteur;
    this.ville = ville;
    this.parcelles = {};            // pid -> { id, nom, fermee }
    this.blocs = new Map();         // pid -> Map(cle -> type)
    this.dessins = new Map();       // pid -> Group
    this.demandees = new Set();
    this.zones = new Map();         // pid -> les zones d'action des meubles
    this.racine = new Group();
    this.racine.name = "maisons";
    ville.racine.add(this.racine);
    reglerMoteur(moteur);            // les matieres des maisons suivent le niveau de qualite (graphisme.js)
    this.mode = null;                // le mode construction : { pid, type, retirer }
    this.raycaster = new Raycaster();
    // les collisions : on bute contre les blocs, on monte d'une marche (0,6 m), on se tient debout dessus
    ville.collisions.blocs = { libre: (x, z, r, y) => this.libre(x, z, r, y), hauteur: (x, z) => this.hauteur(x, z), niveauEau: (x, z) => this.niveauEau(x, z) };
    // une zone d'action par parcelle (son texte change selon qui la possede)
    for (const p of V.PARCELLES) {
      const self = this;
      const centre = V.versMonde((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2);
      const i = this.m.ajouterInteractif(centre.x, centre.z, 0, N, 0.4, N, "", () => this.agirParcelle(p.id), N / 2 + 1, 0.13);
      Object.defineProperty(i, "libelle", { get() { return self.libelle(p.id); } });
      // une parcelle speciale (la villa du President, ou une parcelle sous un restaurant) sans proprietaire : pas d'invite « Reclamer » (le serveur la
      // refuserait) ; si quelqu'un l'a deja reclamee avant la fermeture, l'invite reste pour lui
      if (p.speciale) Object.defineProperty(i, "visible", { get() { return Boolean(self.parcelles[p.id]); } });
    }
    moteur.reseau.envoyer({ t: "vie", action: "maisons" });
  }

  // ma maison, ou celle de mon conjoint quand nous partageons les maisons (voir relations.js)
  estLaMienne(p) { return Boolean(p) && (p.id === this.m.moi.id || (p.id === this.m.rel?.couple?.id && this.m.rel.couple.partage.maisons.actif)); }

  // invite a vivre dans cette maison (meubles de vie et porte, pas la construction)
  estInvite(p) { return Boolean(p?.invites?.some((i) => i.id === this.m.moi.id)); }
  // chez soi pour vivre : proprietaire, conjoint autorise, locataire, invite, admin
  peutVivre(p) { return this.estLaMienne(p) || this.estInvite(p) || p?.locataire?.id === this.m.moi.id || Boolean(this.m.estAdmin); }

  libelle(pid) {
    const p = this.parcelles[pid];
    const moi = this.m.moi.id;
    if (this.mode?.pid === pid) return "✋ Arrêter de construire";
    if (!p) return (this.m.vieVille?.vie?.parcelles || []).length >= 3 ? `Parcelle libre (${pid}) · 3 maisons : le maximum` : (this.m.vieVille?.vie?.parcelles || []).length ? `🏠 Parcelle libre (${pid}) : réclamer une maison de plus` : "🏠 Parcelle libre : la construire (gratuit) ou acheter une maison";
    if (p.id === moi && !p.fini && !(this.blocs.get(pid)?.size)) return "🏠 Ma parcelle vide : construire ou acheter une maison";
    if (this.estLaMienne(p)) return p.fini ? "🏡 Ma maison terminée : reprendre la construction" : "🏗️ Construire ma maison";
    if (this.estInvite(p)) return `🔑 Invité(e) chez ${p.nom} : lit, douche, frigo…`;
    return `${p.fermee ? "🔒" : "🏠"} Maison de ${p.nom}${p.fermee ? " (fermée)" : ""}`;
  }

  agirParcelle(pid) {
    const m = this.m;
    const p = this.parcelles[pid];
    if (this.mode?.pid === pid) return this.arreter();
    if (!p) {
      if ((m.vieVille?.vie?.parcelles || []).length >= 3) return m.ui.toast("Vous avez déjà 3 maisons.", "C’est le maximum : revendez-en une (appli Banque ou Immobilier).");
      return this.choixAchat(pid);
    }
    // sa parcelle encore vide : on peut toujours acheter une maison toute prete
    if (p.id === m.moi.id && !p.fini && !(this.blocs.get(pid)?.size)) return this.choixAchat(pid, true);
    if (this.estLaMienne(p)) return this.menuMaison(pid);
    if (this.estInvite(p)) {
      if (confirm(`Vous êtes invité(e) chez ${p.nom}. Quitter cette maison ?`)) m.reseau.envoyer({ t: "vie", action: "maison-quitter", id: pid });
      return;
    }
    m.ui.toast(`${p.fermee ? "🔒" : "🏠"} Maison de ${p.nom}`, p.fermee ? "Elle est fermée à clé : personne n’entre." : "Entrez, visitez, asseyez-vous sur le canapé… mais on ne construit que chez soi.");
  }

  // Une maison fermee a cle : personne d'autre que le proprietaire (ou son locataire) n'y entre, l'admin non plus.
  // Celui qui s'y trouve (ou qui y marche) est ramene au bord le plus proche de la parcelle.
  repousserSiFermee(c) {
    if (this.m.vieVille?.volant) return;
    const l = V.versLocal(c.pos.x, c.pos.z);
    const P = V.parcelleDe(l.x, l.z);
    const p = P && this.parcelles[P.id];
    if (!p?.fermee || this.estLaMienne(p) || this.estInvite(p) || this.m.vieVille?.vie?.location === P.id) return;
    const marge = 0.6;
    const sorties = [
      { d: l.x - P.x0, x: P.x0 - marge, z: l.z }, { d: P.x1 - l.x, x: P.x1 + marge, z: l.z },
      { d: l.z - P.z0, x: l.x, z: P.z0 - marge }, { d: P.z1 - l.z, x: l.x, z: P.z1 + marge },
    ].sort((a, b) => a.d - b.d)[0];
    const w = V.versMonde(sorties.x, sorties.z);
    c.pos.x = w.x;
    c.pos.z = w.z;
    c.chemin = null;
    c.arrivee = null;
    if (performance.now() - (this.avertiFermee || 0) > 4000) {
      this.avertiFermee = performance.now();
      this.m.ui.toast(`🔒 Maison de ${p.nom}`, "Elle est fermée à clé : vous ne pouvez pas entrer.", 2500);
    }
  }

  // Ma maison : la verrouiller (plus d'intrus) ou la reprendre en construction
  menuMaison(pid) {
    const m = this.m;
    const p = this.parcelles[pid];
    const corps = h("div", { class: "comptoir" },
      h("p", { class: "note", texte: p.fermee ? "🔒 Votre maison est FERMÉE : personne d’autre ne peut y entrer ni toucher à vos affaires." : "🔓 Votre maison est OUVERTE : tout le monde peut la visiter (canapé, télé, sono). Fermez-la à clé pour vos soirées tranquilles." }),
      h("button", { class: "b b-plein", type: "button", texte: p.fermee ? "🔓 Ouvrir ma maison" : "🔒 Fermer ma maison à clé", onclick: () => {
        m.reseau.envoyer({ t: "vie", action: "porte", fermee: !p.fermee });
        m.ui.fermerPanneau();
        m.ui.toast(p.fermee ? "🔓 Maison ouverte" : "🔒 Maison fermée", p.fermee ? "Les visiteurs peuvent entrer." : "Plus d’intrus : vous seul entrez (les visiteurs déjà là sont repoussés).");
      } }),
      Object.keys(this.m.vieVille?.vie?.colis || {}).length ? h("button", { class: "b b-or", type: "button", texte: "🛒 Déposer mon chariot à la maison", onclick: () => { m.reseau.envoyer({ t: "vie", action: "colis-deposer" }); m.ui.fermerPanneau(); } }) : "",
      h("button", { class: "b", type: "button", texte: p.fini ? "🏗️ Reprendre la construction" : "🏗️ Construire ma maison", onclick: () => {
        m.ui.fermerPanneau();
        if (p.fini) {
          m.reseau.envoyer({ t: "vie", action: "maison-finie", id: pid, fini: false });
          m.ui.toast("🏗️ Construction reprise", "Vous pouvez de nouveau poser et casser des blocs. Terminez-la pour retrouver la haie et l’allée.");
        }
        this.construire(pid);
      } }),
      h("p", { class: "note", texte: "Dans la maison : 🛏️ lit, lit double (à deux : bonus de couple) ou natte pour dormir, 🚿 douche, 🧊 frigo pour ranger vos courses, 🍳 cuisinière pour faire un bon plat, 🛋️ canapé, 📺 télé, 🔊 sono. Approchez-vous d’un meuble et appuyez sur l’action." }));
    // chez son conjoint : on construit, mais la porte et le chariot restent a son proprietaire
    if (p.id !== m.moi.id) { [...corps.children].forEach((e, i) => { if (i < 2 || /chariot/.test(e.textContent)) e.remove(); }); corps.prepend(h("p", { class: "note", texte: `🏠 Maison de ${p.nom} : vous y construisez avec son accord (vous pouvez couper ce partage dans « Mon couple »).` })); }
    m.ui.ouvrirPanneau(p.id === m.moi.id ? "🏡 Ma maison" : `🏡 Maison de ${p.nom}`, corps);
  }

  // ---- les meubles qui servent : une zone d'action sur chacun (dormir, douche, frigo, cuisiniere, canape, tele...)
  poserInteractifs(pid) {
    const p = V.parcelle(pid);
    const b = this.blocs.get(pid);
    if (!p || !b) return;
    const ctl = this.m.controles;
    for (const i of (this.zones.get(pid) || [])) { ctl.interactifs.splice(ctl.interactifs.indexOf(i), 1); i.zone?.removeFromParent(); }
    const liste = [];
    for (const [k, t] of b) {
      const d = Vie.MEUBLES[t];
      if (!d?.action) continue;
      const [x, y, z] = k.split(",").map(Number);
      const c = V.versMonde(p.x0 + x + 0.5, p.z0 + z + 0.5);
      const i = this.m.ajouterInteractif(c.x, c.z, 0, 1.1, 1.8, 1.1, `${d.emoji} ${ACTIONS_MEUBLES[d.action] || d.nom}`, () => this.agirMeuble(pid, t), 1.7, SOL + y);
      liste.push(i);
    }
    this.zones.set(pid, liste);
  }

  agirMeuble(pid, t) {
    const m = this.m;
    const d = Vie.MEUBLES[t];
    const p = this.parcelles[pid];
    if (!this.peutVivre(p) && !["tele", "canape", "sono", "clim"].includes(d.action)) return m.ui.toast("🙅 Chez quelqu’un d’autre", "Seuls le canapé, la télé et la sono sont à partager (ou demandez à être invité).");
    if (d.action === "frigo") return this.panneauFrigo(pid, t);
    if (d.action === "cuisiner") return this.panneauCuisine(pid, t);
    this.ecranVie(d.action);
    m.reseau.envoyer({ t: "vie", action: "maison-action", id: pid, meuble: t });
  }

  // un petit voile pour dormir / se laver, avec l'animation du temps qui passe
  ecranVie(action) {
    const txt = { dormir: "💤 Zzz… vous dormez", doucher: "🚿 Une bonne douche…", canape: "🛋️ Détente…", tele: "📺 Vous regardez la télé…" }[action];
    if (!txt) return;
    const el = h("div", { class: "voile-maison", texte: txt });
    this.m.ui.hud.append(el);
    setTimeout(() => el.remove(), action === "dormir" ? 3500 : 2200);
  }

  panneauFrigo(pid, t) {
    const m = this.m;
    const corps = h("div", { class: "comptoir" });
    const dessiner = () => {
      const v = m.vieVille?.vie || {};
      const frigo = Object.entries(v.frigo || {}).filter(([, n]) => n > 0);
      const sac = Object.entries(v.inventaire || {}).filter(([k, n]) => n > 0 && Vie.NOURRITURE[k]?.faim);
      const envoyer = (sous, article) => m.reseau.envoyer({ t: "vie", action: "maison-action", id: pid, meuble: t, sous, article });
      corps.replaceChildren(
        h("h4", { texte: "🧊 Dans le frigo" }),
        frigo.length ? h("ul", { class: "articles" }, ...frigo.map(([k, n]) => h("li", {}, h("span", { texte: `${Vie.NOURRITURE[k].emoji} ${Vie.NOURRITURE[k].nom}` }), h("b", { texte: `×${n}` }), h("button", { class: "b b-plein", type: "button", texte: "Manger", onclick: () => envoyer("manger", k) }))))
          : h("p", { class: "note", texte: "Le frigo est vide. Rangez-y vos courses : elles se gardent au frais et sont meilleures." }),
        h("h4", { texte: "🎒 Dans mon sac" }),
        sac.length ? h("ul", { class: "articles" }, ...sac.map(([k, n]) => h("li", {}, h("span", { texte: `${Vie.NOURRITURE[k].emoji} ${Vie.NOURRITURE[k].nom}` }), h("b", { texte: `×${n}` }), h("button", { class: "b", type: "button", texte: "Ranger", onclick: () => envoyer("ranger", k) }))))
          : h("p", { class: "note", texte: "Rien dans le sac : achetez à manger au supermarché ou au marché avec « Garder »." }));
    };
    const frigo = this.ouvrableProche(pid, 43);
    if (frigo) frigo.cible = 1;                                   // la porte du frigo s'ouvre dans le monde
    dessiner();
    this.majFrigo = () => { dessiner(); this.garnirFrigo(frigo); };
    this.garnirFrigo(frigo);
    m.ui.ouvrirPanneau("🧊 Mon frigo", corps, { onFermer: () => { this.majFrigo = null; if (frigo) frigo.cible = 0; } });
  }

  panneauCuisine(pid, t) {
    const m = this.m;
    const choisis = [];
    const corps = h("div", { class: "comptoir" });
    const dessiner = () => {
      const v = m.vieVille?.vie || {};
      const dispo = {};
      for (const [k, n] of Object.entries(v.frigo || {})) if (n > 0 && Vie.NOURRITURE[k]?.faim) dispo[k] = (dispo[k] || 0) + n;
      for (const [k, n] of Object.entries(v.inventaire || {})) if (n > 0 && Vie.NOURRITURE[k]?.faim) dispo[k] = (dispo[k] || 0) + n;
      const entrees = Object.entries(dispo);
      corps.replaceChildren(
        h("p", { class: "note", texte: "🍳 Choisissez jusqu’à 3 ingrédients (frigo et sac) : un plat varié nourrit bien plus que les ingrédients seuls." }),
        h("p", { class: "plat", texte: choisis.length ? `Au menu : ${choisis.map((k) => Vie.NOURRITURE[k].emoji).join(" + ")}` : "Au menu : (rien encore)" }),
        entrees.length ? h("ul", { class: "articles" }, ...entrees.map(([k, n]) => {
          const pris = choisis.filter((x) => x === k).length;
          return h("li", {}, h("span", { texte: `${Vie.NOURRITURE[k].emoji} ${Vie.NOURRITURE[k].nom}` }), h("b", { texte: `×${n - pris}` }),
            h("button", { class: "b", type: "button", texte: "Ajouter", disabled: pris >= n || choisis.length >= 3 ? true : undefined, onclick: () => { choisis.push(k); dessiner(); } }));
        })) : h("p", { class: "note", texte: "Rien à cuisiner : faites vos courses (marché, supermarché, avec « Garder »)." }),
        h("p", { class: "rangee" },
          h("button", { class: "b b-plein", type: "button", texte: "🍳 Cuisiner", disabled: choisis.length ? undefined : true, onclick: () => { m.reseau.envoyer({ t: "vie", action: "maison-action", id: pid, meuble: t, articles: [...choisis] }); choisis.length = 0; dessiner(); } }),
          h("button", { class: "b", type: "button", texte: "Vider", onclick: () => { choisis.length = 0; dessiner(); } })));
    };
    const four = this.ouvrableProche(pid, 50);
    this.cuisineActive = four;
    if (four) four.cible = 1;                                     // la porte du four s'abaisse ; « Cuisiner » met la poele sur le feu
    dessiner();
    this.majFrigo = dessiner;
    m.ui.ouvrirPanneau("🍳 La cuisinière", corps, { onFermer: () => { this.majFrigo = null; if (four) { four.cible = 0; } } });
  }

  // Deux options sur une parcelle libre : la construire soi-meme (bloc par bloc, gratuit) ou acheter une maison toute prete
  choixAchat(pid, reclamee = false) {
    const m = this.m;
    const v = m.vieVille?.vie || {};
    const liste = h("ul", { class: "articles" }, ...MAISONS_PRETES.map((x) => {
      const peut = v.admin || (v.argent || 0) >= x.prix;
      return h("li", {},
        h("span", { texte: `${x.emoji} ${x.nom}` }),
        h("small", { texte: x.resume }),
        h("b", { texte: Vie.francs(x.prix) }),
        h("button", {
          class: "b b-plein", type: "button", texte: "Acheter", disabled: peut ? undefined : true, title: peut ? "" : "Pas assez d’argent",
          onclick: () => m.ui.confirmerDebit({ objet: x.nom, prix: x.prix, solde: v.argent, admin: v.admin, onOk: () => { m.ui.fermerPanneau(); m.reseau.envoyer({ t: "vie", action: "maison-acheter", id: pid, modele: x.id }); } }),
        }));
    }));
    const corps = h("div", { class: "comptoir" },
      h("p", { class: "note", texte: `Votre argent : ${Vie.francs(v.argent || 0)}. Deux façons d’avoir sa maison : l’acheter toute prête (meublée, terminée), ou la construire vous-même, bloc par bloc.` }),
      h("h4", { texte: "🏗️ Je la construis moi-même" }),
      reclamee ? h("button", { class: "b", type: "button", texte: "Commencer à construire", onclick: () => { m.ui.fermerPanneau(); this.construire(pid); } })
        : h("button", { class: "b b-plein", type: "button", texte: "📍 Réclamer cette parcelle (gratuit) et construire", onclick: () => { m.ui.fermerPanneau(); m.reseau.envoyer({ t: "vie", action: "parcelle", id: pid }); } }),
      h("h4", { texte: "🔑 J’achète une maison toute prête" }), liste,
      h("p", { class: "note", texte: "Une maison achetée se modifie ensuite comme les autres : « Reprendre la construction »." }));
    m.ui.ouvrirPanneau("🏠 Cette parcelle est libre", corps, { large: true });
  }

  recevoir(msg) {
    if (msg.t === "maison-ok") { this.ecranVie(msg.action); this.majFrigo?.(); if (msg.action === "cuisiner") this.animerCuisson(); return; }
    if (msg.t === "parcelles") {
      const avant = this.parcelles;
      this.parcelles = msg.parcelles || {};
      for (const pid of Object.keys(this.parcelles)) if (Boolean(avant[pid]?.fini) !== Boolean(this.parcelles[pid].fini) && this.blocs.has(pid)) this.reconstruire(pid);
      this.dessinerPanneaux();
    } else if (msg.t === "maison") {
      this.blocs.set(msg.id, new Map((msg.blocs || []).map(([x, y, z, t]) => [cle(x, y, z), t])));
      this.reconstruire(msg.id);
    } else if (msg.t === "blocs") {
      const b = this.blocs.get(msg.id);
      if (!b) return;
      for (const [x, y, z, t] of msg.blocs) { if (t) b.set(cle(x, y, z), t); else b.delete(cle(x, y, z)); }
      this.planifier(msg.id);
      this.redessinerOutil?.();
    }
  }

  // les noms des proprietaires, sur un petit panneau a l'entree de chaque parcelle prise
  dessinerPanneaux() {
    for (const p of V.PARCELLES) {
      const prop = this.parcelles[p.id];
      const ancien = this.racine.getObjectByName(`panneau-${p.id}`);
      if (ancien?.userData.nom === `${prop?.nom || ""}${prop?.fermee ? "🔒" : ""}`) continue;
      ancien?.removeFromParent();
      if (!prop) continue;
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 64;
      const g = c.getContext("2d");
      g.fillStyle = "#0B2545";
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = "#FFD24A";
      g.font = "700 30px \"Bricolage Grotesque\", Arial, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(`${prop.fermee ? "🔒 " : ""}${prop.president ? "Villa du Président" : `Chez ${prop.nom}`}`.slice(0, 20), 128, 34);
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace;
      const panneau = new Mesh(new PlaneGeometry(1.8, 0.45), new MeshBasicMaterial({ map: t }));
      panneau.name = `panneau-${p.id}`;
      panneau.userData.nom = `${prop.nom}${prop.fermee ? "🔒" : ""}`;
      panneau.position.set((p.x0 + p.x1) / 2, 1.3, p.z1 + 0.3);
      this.racine.add(panneau);
    }
  }

  // l'herbe en 3D ne pousse pas sous la maison : ses brins (jusqu'a 40 cm) percent les sols, les nattes et l'eau de la piscine. Les
  // cases d'un bloc (sauf pelouse et plantes), et pour une maison toute prete (dalle d'assise de 14 cm, voir maison-archi.js) toute son
  // emprise avec le liseré de 0,5 m ; maison revendue (aucun bloc) : la pelouse revient
  majHerbe(pid, plan) {
    const herbe = this.ville.herbe;
    const p = V.parcelle(pid);
    const b = this.blocs.get(pid);
    if (!herbe || !p || !b) return;
    const cases = new Set();
    for (const [k, t] of b) {
      if (t === 16 || t === 47) continue;                    // (un bloc de pelouse, une plante)
      const [x, , z] = k.split(",").map(Number);
      cases.add(`${x},${z}`);
    }
    if (plan) {
      let x0 = 99; let x1 = -1; let z0 = 99; let z1 = -1;
      for (const k of plan.murs) { const [x, , z] = k.split(",").map(Number); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let x = Math.max(0, x0 - 1); x <= Math.min(N - 1, x1 + 1); x++) for (let z = Math.max(0, z0 - 1); z <= Math.min(N - 1, z1 + 1); z++) cases.add(`${x},${z}`);
    }
    herbe.sansHerbe(pid, [...cases].map((c) => { const [x, z] = c.split(",").map(Number); return [p.x0 + x, p.z0 + z]; }));
  }

  // plusieurs blocs recus dans la meme image (une fonction, un rafale de poses) : UNE seule reconstruction, a l'image suivante
  planifier(pid) {
    (this.aRefaire ||= new Set()).add(pid);
    if (this.refaitPlanifie) return;
    this.refaitPlanifie = true;
    const refaire = () => { this.refaitPlanifie = false; const l = [...this.aRefaire]; this.aRefaire.clear(); for (const id of l) this.reconstruire(id); };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(refaire); else setTimeout(refaire, 16);
  }

  // ---------------------------------------------------------------- dessiner une maison (faces visibles seulement)
  // UN SEUL rendu, en construction comme terminee : les blocs ont tout de suite leur vraie matiere (brique, bois, carrelage, vitres...),
  // les textures qui se prolongent d'un bloc a l'autre et la lumiere douce. « Terminer » ne change plus l'aspect : il ajoute la haie,
  // l'allee, la boite aux lettres, et (maison toute prete intacte) l'architecture fine de maison-archi.js.
  reconstruire(pid) {
    const p = V.parcelle(pid);
    const b = this.blocs.get(pid);
    if (!p || !b) return;
    this.poserInteractifs(pid);
    const fini = Boolean(this.parcelles[pid]?.fini);
    this.dessins.get(pid)?.removeFromParent();
    const g = new Group();
    const modele = fini ? maisonPrete(this.parcelles[pid]?.achetee) : null;      // une maison toute prete : architecture reelle (maison-archi.js)
    let corps = null;
    let plan = null;
    if (modele) {
      try {
        const intacte = modele.blocs();                                         // la maison n'a pas ete modifiee depuis l'achat : sinon rendu par blocs
        if (intacte.length === b.size && intacte.every(([x, y, z, t]) => b.get(cle(x, y, z)) === t)) { corps = construireMaisonArchi(b, p.x0, SOL, p.z0, meuble, N, HMAX, modele.id, intacte.plan); plan = intacte.plan; }
      } catch (e) { console.warn("maison-archi", e); }
    }
    this.majHerbe(pid, plan);
    reglerStyleVille(this.m.vieVille?.villeId);
    g.add(corps || construireMaisonReelle(b, p.x0, SOL, p.z0, meuble, N, HMAX));
    const pieces = construirePieces(b, p.x0, SOL, p.z0);                   // toits en pente, portes, fenetres a cadre, escaliers, balcons, clotures
    g.add(pieces);
    g.userData.portes = pieces.userData.portes;
    if (fini) g.add(decorMaisonReelle(p.x0, SOL, p.z0, N));
    g.userData.pid = pid;
    g.userData.reel = true;
    this.racine.add(g);
    this.dessins.set(pid, g);
    this.chercherOuvrables(pid, g);
    this.nuit(this.nuitActuelle || 0);
  }

  // ---- le frigo et la cuisiniere en 3D : on retrouve ceux de la maison (une porte qui s'ouvre, un feu) et on les anime
  chercherOuvrables(pid, g) {
    const liste = [];
    g.traverse((o) => { const u = o.userData?.ouvrable; if (u) liste.push({ g: o, u, x: o.position.x, z: o.position.z, cible: 0, etat: 0 }); });
    this.ouvrables ||= new Map();
    this.ouvrables.set(pid, liste);
  }

  // l'ouvrable d'un type le plus proche du joueur dans cette maison
  ouvrableProche(pid, type) {
    const c = this.m.controles; const l = V.versLocal(c.pos.x, c.pos.z);
    let meilleur = null; let dmin = 1e9;
    for (const o of this.ouvrables?.get(pid) || []) {
      if (o.u.type !== type) continue;
      const d = Math.hypot(o.x - l.x, o.z - l.z);
      if (d < dmin) { dmin = d; meilleur = o; }
    }
    return meilleur;
  }

  animerOuvrables(dt) {
    for (const liste of this.ouvrables?.values() || []) for (const o of liste) {
      if (Math.abs(o.cible - o.etat) < 0.002) { if (o.etat !== o.cible) { o.etat = o.cible; o.u.regler(o.etat); } continue; }
      o.etat += (o.cible - o.etat) * Math.min(1, dt * 8);
      o.u.regler(o.etat);
    }
  }

  // les provisions du frigo sur ses etagères (d'apres la vie du joueur, mise a jour par le serveur)
  garnirFrigo(o) {
    const v = this.m.vieVille?.vie || {};
    o?.u.garnir(Object.entries(v.frigo || {}).filter(([, n]) => n > 0).map(([cle, n]) => ({ cle, n })));
  }

  // la cuisson : la poele chauffe 2,5 s, puis le plat est pose ; il reste 12 s
  animerCuisson() {
    const o = this.cuisineActive;
    if (!o) return;
    clearTimeout(this.minuteurCuisson); clearTimeout(this.minuteurPlat);
    const v = this.m.vieVille?.vie || {};
    o.u.garnir(Object.entries(v.inventaire || {}).filter(([, n]) => n > 0).map(([cle]) => ({ cle })));
    o.u.cuire(true);
    this.minuteurCuisson = setTimeout(() => { o.u.servir(); this.minuteurPlat = setTimeout(() => o.u.ranger(), 12000); }, 2500);
  }

  // la nuit : les lampes de la maison s'allument
  nuit(n) {
    this.nuitActuelle = n;
    for (const m of materiauxLumineux()) m.emissiveIntensity = n * 1.2;
    for (const g of this.dessins.values()) g.traverse((o) => { if (o.userData?.lampeJardin) o.material.color.set(n > 0.5 ? "#FFE9A8" : "#9C9680"); });
  }

  // ---------------------------------------------------------------- marcher dans les maisons
  parcelleEn(x, z) {
    const l = V.versLocal(x, z);
    const p = V.parcelleDe(l.x, l.z);
    return p ? { p, lx: l.x - p.x0, lz: l.z - p.z0 } : null;
  }

  colonne(pid, ix, iz) {
    const b = this.blocs.get(pid);
    if (!b || !b.size) return null;
    const ys = [];
    for (let y = 0; y < HMAX; y++) {
      const t = b.get(cle(ix, y, iz));
      if (!t || t === 40 || t === 47 || Vie.BLOCS[t]?.eau) continue;
      const pc = Vie.pieceDe(t);
      if (pc && !pc.def.plein) continue;                    // une porte, un balcon, un toit, un escalier ne sont pas des cubes : on les traverse (leur sol : planchers())
      ys.push(y);
    }
    return ys;
  }

  // les pieces non pleines d'une colonne : [{ y, def, sens }] (sol des rampes, toits pour la vue en coupe)
  piecesColonne(pid, ix, iz) {
    const b = this.blocs.get(pid);
    const l = [];
    if (!b?.size) return l;
    for (let y = 0; y < HMAX; y++) { const pc = Vie.pieceDe(b.get(cle(ix, y, iz))); if (pc && !pc.def.plein) l.push({ y, def: pc.def, sens: pc.sens }); }
    return l;
  }

  // la hauteur du sol sous les pieds : le dessus du bloc le plus haut qu'on peut atteindre (une marche d’un bloc (1 m) : les escaliers se montent en marchant)
  hauteur(x, z) {
    const q = this.parcelleEn(x, z);
    if (!q) return -1;
    const ix = Math.floor(q.lx); const iz = Math.floor(q.lz);
    const ys = this.colonne(q.p.id, ix, iz) || [];
    const pieds = (this.m.controles?.y ?? 0) - SOL;
    let sol = -1;
    for (const y of ys) if (y + 1 <= pieds + 1.05 && !ys.includes(y + 1)) sol = Math.max(sol, y + 1);
    // les rampes (toit en pente, escalier) et dalles fines (balcon) : le sol suit la piece sous les pieds
    for (const pc of this.piecesColonne(q.p.id, ix, iz)) {
      const h = solDePiece(pc.def, pc.sens, q.lx - ix, q.lz - iz);
      if (h !== null && pc.y + h <= pieds + 1.05) sol = Math.max(sol, pc.y + h);
    }
    return sol < 0 ? -1 : SOL + sol;
  }

  // le coin nord-ouest d'une parcelle, en coordonnees du monde (pour s'y teleporter, les essais)
  coinMonde(pid) { const p = V.parcelle(pid); return p ? V.versMonde(p.x0, p.z0) : null; }

  // la piscine : un bloc d'eau sous les pieds (on nage) ; la surface est a 0,9 m au-dessus du sol de la case
  niveauEau(x, z) {
    const q = this.parcelleEn(x, z);
    const b = q && this.blocs.get(q.p.id);
    if (!b?.size) return null;
    const ix = Math.floor(q.lx); const iz = Math.floor(q.lz);
    for (let y = HMAX - 1; y >= 0; y--) if (Vie.BLOCS[b.get(cle(ix, y, iz))]?.eau) return SOL + y + 0.9;
    return null;
  }

  // la vue interieure : sous un toit, on « decoupe » la maison au-dessus de la tete pour voir toute la piece
  majCoupe() {
    const c = this.m.controles;
    const q = c && this.parcelleEn(c.pos.x, c.pos.z);
    let coupe = null;
    if (q && this.vueCoupe !== false && this.blocs.get(q.p.id)?.size) {
      const pieds = (c.y ?? 0) - SOL;
      let toit = false;
      const ix = Math.floor(q.lx); const iz = Math.floor(q.lz);
      for (const y of this.colonne(q.p.id, ix, iz) || []) if (y > pieds + 1.6) { toit = true; break; }
      if (!toit) for (const pc of this.piecesColonne(q.p.id, ix, iz)) if ((pc.def.forme === "toit" || pc.def.forme === "balcon") && pc.y > pieds + 1.6) { toit = true; break; }
      if (toit) coupe = (c.y ?? 0) + 2.2;
    }
    if (coupe === null && !this.plan) return;
    if (!this.plan) { this.plan = new Plane(new Vector3(0, -1, 0), 99); this.m.renderer.localClippingEnabled = true; }
    const actif = coupe !== null;
    if (actif) this.plan.constant = coupe;
    if (actif === Boolean(this.coupeActive) && !(actif && performance.now() - (this.tCoupe || 0) > 1500)) return;
    if (actif !== Boolean(this.coupeActive)) this.entreeSortie(actif, q);
    this.coupeActive = actif; this.tCoupe = performance.now();
    this.racine.traverse((o) => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const mt of ms) { mt.clippingPlanes = actif ? [this.plan] : null; mt.needsUpdate = true; }
    });
  }

  // Entrer chez soi facon GTA : un fondu au noir, la camera plonge dans la piece (plus pres, plus haute), un mot d'accueil ; en sortant,
  // la camera reprend sa place. Chez quelqu'un d'autre : seulement la vue en coupe (pas de fondu a chaque pas).
  entreeSortie(dedans, q) {
    const c = this.m.controles;
    const vv = this.m.vieVille;
    if (dedans) {
      const prop = q && this.parcelles[q.p.id];
      if (!prop || this.cameraMaison) return;
      this.cameraMaison = { distance: c.distance, tangage: c.tangage };
      const regler = () => { c.distance = Math.min(c.distance ?? 6, 4.2); c.tangage = Math.max(c.tangage ?? 0.3, 0.62); };
      if (this.estLaMienne(prop) && vv?.fondu) {
        vv.fondu(regler);
        this.m.ui.toast("🏠 Chez vous", "Lit, douche, frigo, télé : approchez-vous d’un meuble (E) pour l’utiliser.", 3500);
      } else regler();
    } else if (this.cameraMaison) {
      const avant = this.cameraMaison;
      this.cameraMaison = null;
      c.distance = avant.distance; c.tangage = avant.tangage;
    }
  }

  libre(x, z, r, y = 0) {
    const q = this.parcelleEn(x, z);
    if (!q) return true;
    // une maison FERMEE a clef : personne d'autre que son proprietaire (ou l'admin) n'entre sur la parcelle
    const prop = this.parcelles[q.p.id];
    if (prop?.fermee && !this.estLaMienne(prop) && !this.m.estAdmin) return false;
    if (!this.blocs.get(q.p.id)?.size) return true;
    const pieds = (y || this.m.controles?.y || 0) - SOL;
    for (let ix = Math.floor(q.lx - r); ix <= Math.floor(q.lx + r); ix++) {
      for (let iz = Math.floor(q.lz - r); iz <= Math.floor(q.lz + r); iz++) {
        if (ix < 0 || iz < 0 || ix >= N || iz >= N) continue;
        // le cercle du joueur touche-t-il cette case ?
        const px = Math.max(ix, Math.min(q.lx, ix + 1));
        const pz = Math.max(iz, Math.min(q.lz, iz + 1));
        if ((q.lx - px) ** 2 + (q.lz - pz) ** 2 >= r * r) continue;
        const ys = this.colonne(q.p.id, ix, iz);
        // un bloc entre les genoux (0,6 m au-dessus des pieds) et le haut de la tete (1,7 m) : on bute
        if (ys?.some((yb) => yb + 1 > pieds + 1.05 && yb < pieds + 2.1)) return false;
        // un meuble (lit, frigo, canape, plante...) ne se traverse pas et ne se monte pas : seule la natte, a plat, se foule
        const b = this.blocs.get(q.p.id);
        for (let yb = 0; yb < HMAX; yb++) {
          const t = b.get(cle(ix, yb, iz));
          if (t && t !== 40 && Vie.MEUBLES[t] && yb + 0.8 > pieds + 0.3 && yb < pieds + 2.1) return false;
        }
      }
    }
    return true;
  }

  // ---------------------------------------------------------------- charger les maisons proches
  maj() {
    this.majCoupe();
    const c = this.m.controles;
    const t = performance.now(); const dt = Math.min(0.1, (t - (this.tPortes || t)) / 1000); this.tPortes = t;
    if (this.dessins.size) { const lp = V.versLocal(c.pos.x, c.pos.z); animerPortes(this.dessins.values(), lp.x, lp.z, dt); this.animerOuvrables(dt); }
    this.repousserSiFermee(c);
    if (performance.now() - (this.dernier || 0) < 800) return;
    this.dernier = performance.now();
    const l = V.versLocal(c.pos.x, c.pos.z);
    this.majVisibilite(l);
    for (const p of V.PARCELLES) {
      if (this.demandees.has(p.id) || !this.parcelles[p.id]) continue;
      if (Math.hypot((p.x0 + p.x1) / 2 - l.x, (p.z0 + p.z1) / 2 - l.z) > 90) continue;
      this.demandees.add(p.id);
      this.m.reseau.envoyer({ t: "vie", action: "maison", id: p.id });
    }
  }

  // Seulement ce qu'on peut voir : une maison a plus de 150 m n'est pas dessinee (le brouillard la cache), et les meubles ne le sont qu'a moins
  // de 45 m (depuis la rue on ne voit pas l'interieur). Avant, les ~160 objets des meubles de toutes les maisons proches etaient dessines a chaque
  // image, soit pres de la moitie des appels de dessin de la ville : la cause principale des saccades sur telephone.
  majVisibilite(l) {
    for (const [pid, g] of this.dessins) {
      const p = V.parcelle(pid); if (!p) continue;
      const d = Math.hypot((p.x0 + p.x1) / 2 - l.x, (p.z0 + p.z1) / 2 - l.z);
      const loin = d > 150; const meubles = d <= 45;
      if (g.visible === loin) g.visible = !loin;
      if (g.userData.meublesVisibles === meubles) continue;
      g.userData.meublesVisibles = meubles;
      g.traverse((o) => { if (o.userData?.meuble) o.visible = meubles; });
    }
  }

  // ---------------------------------------------------------------- le stock (les materiaux achetes, comme l'inventaire de Minecraft)
  stock() {
    return this.m.vieVille?.vie?.stock || {};
  }

  // les emplacements de la barre : ce qu'on a en stock (9 au plus), l'objet choisi toujours present
  barre() {
    const st = this.stock();
    const types = Object.keys(st).map(Number).filter((t) => st[t] > 0 && Vie.baseDe(t) === t && Vie.defDe(t)).sort((a, b) => a - b);
    const choisi = this.mode?.type;
    const liste = types.slice(0, 16);                 // (les touches 1 a 9 : les neuf premiers ; la barre defile au-dela)
    if (choisi && !liste.includes(choisi) && Vie.defDe(choisi) && liste.length < 16) liste.push(choisi);
    return liste;
  }

  // tourner la piece qu'on va poser d'un quart de tour (les blocs et les meubles n'ont pas de sens)
  tourner() {
    if (!this.mode) return;
    this.mode.sens = ((this.mode.sens || 0) + 1) % Vie.SENS;
    this.outil();
    this.viser(this.dernierX ?? 0, this.dernierY ?? 0);
  }

  choisir(type) {
    if (!this.mode) return;
    this.mode.type = type;
    this.mode.retirer = false;
    this.outil();
  }

  // ---------------------------------------------------------------- le mode construction
  construire(pid) {
    const m = this.m;
    if (!this.blocs.has(pid)) { this.blocs.set(pid, new Map()); m.reseau.envoyer({ t: "vie", action: "maison", id: pid }); }
    const st = this.stock();
    const premier = Object.keys(st).map(Number).find((t) => st[t] > 0) || 2;
    this.mode = { pid, type: premier, retirer: false, sens: 0 };
    this.historique = [];
    this.visee = null;
    // le curseur : un cube fantome la ou le bloc va se poser
    const fantome = new Mesh(new BoxGeometry(1.02, 1.02, 1.02), new MeshBasicMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.35, depthWrite: false }));
    fantome.visible = false;
    const casse = new Mesh(new BoxGeometry(1.04, 1.04, 1.04), new MeshBasicMaterial({ color: "#EF4444", transparent: true, opacity: 0.3, depthWrite: false }));
    casse.visible = false;
    this.ville.racine.add(casse);
    this.fantomeCasse = casse;
    const fleche = new Mesh(new ConeGeometry(0.2, 0.4, 12), new MeshBasicMaterial({ color: "#FFD24A" }));      // le « devant » d'une piece : la pointe vers le sud (sens 0)
    fleche.rotation.x = Math.PI / 2; fleche.position.set(0, 0, 0.7); fleche.visible = false;
    fantome.add(fleche);
    this.flecheFantome = fleche;
    this.ville.racine.add(fantome);
    this.fantome = fantome;
    const c = m.controles;
    // Facon Minecraft : clic gauche = casser, clic droit = poser ; au doigt : toucher = poser, appui long = casser
    c.surClic = (x, y, bouton, genre) => {
      if (this.ignorerClic) { this.ignorerClic = false; return true; }
      const souris = genre === "mouse";
      if (souris) { if (bouton === 0) this.casser(x, y); else this.poser(x, y); return true; }
      // au DOIGT : toucher = viser (un cube clair montre la case, un cube rouge le bloc a casser), les boutons Poser / Casser agissent sur la
      // case visee ; toucher une 2e fois la meme case la pose. Glisser le doigt ne fait que bouger la camera (rien ne se pose par erreur).
      const pose = this.cible(x, y, false);
      const meme = this.visee?.pose && pose && this.visee.pose.x === pose.x && this.visee.pose.y === pose.y && this.visee.pose.z === pose.z;
      if (meme) { this.poserEn(pose); return true; }
      this.viserDoigt(x, y);
      return true;
    };
    this.survol = (e) => this.viser(e.clientX, e.clientY);
    this.appui = (e) => {
      if (e.pointerType === "mouse") return;
      clearTimeout(this.minuteurAppui);
      const x0 = e.clientX; const y0 = e.clientY;
      this.appuiPos = { x: x0, y: y0 };
      this.minuteurAppui = setTimeout(() => {
        if (!this.mode || Math.hypot((this.appuiPos?.x ?? x0) - x0, (this.appuiPos?.y ?? y0) - y0) > 8) return;
        this.ignorerClic = true;
        this.casser(x0, y0);
      }, 480);
    };
    this.appuiBouge = (e) => { if (this.appuiPos) this.appuiPos = { x: e.clientX, y: e.clientY }; };
    this.appuiFin = () => { clearTimeout(this.minuteurAppui); setTimeout(() => { this.ignorerClic = false; }, 700); };
    const el = m.renderer.domElement;
    el.addEventListener("pointermove", this.survol);
    el.addEventListener("pointerdown", this.appui);
    el.addEventListener("pointermove", this.appuiBouge);
    el.addEventListener("pointerup", this.appuiFin);
    el.addEventListener("pointercancel", this.appuiFin);
    // le clavier : 1 a 9 choisissent l'objet de la barre, la molette change d'objet
    this.touches = (e) => {
      if (!this.mode || e.target.closest?.("input, textarea, select")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 9) { const t = this.barre()[n - 1]; if (t) this.choisir(t); }
      else if (e.key === "b" || e.key === "B") this.boutique();
      else if (e.key === "r" || e.key === "R") this.tourner();
      else if (e.key === "z" || e.key === "Z") this.annuler();
    };
    this.molette = (e) => {
      if (!this.mode || !e.shiftKey) return;
      const b = this.barre();
      if (!b.length) return;
      e.preventDefault();
      const i = Math.max(0, b.indexOf(this.mode.type));
      this.choisir(b[(i + (e.deltaY > 0 ? 1 : b.length - 1)) % b.length]);
    };
    addEventListener("keydown", this.touches);
    el.addEventListener("wheel", this.molette, { passive: false });
    this.camera = { distance: c.distance, tangage: c.tangage };
    c.distance = 11;
    c.tangage = 0.75;
    this.outil();
    m.ui.toast("🏗️ Mode construction", m.telephone ? "Toucher : viser · ➕ Poser · ⛏️ Casser · ↩️ Annuler. Les matériaux s’achètent à la boutique 📦." : "Clic droit : poser · clic gauche : casser · 1 à 9 : choisir · B : boutique de matériaux.", 6000);
    if (!Object.values(st).some((n) => n > 0)) setTimeout(() => this.boutique(), 700);
  }

  arreter() {
    const m = this.m;
    if (!this.mode) return;
    this.mode = null;
    this.fantome?.removeFromParent();
    this.fantome = null;
    this.fantomeCasse?.removeFromParent();
    this.fantomeCasse = null;
    this.visee = null;
    this.historique = [];
    m.controles.surClic = null;
    const el = m.renderer.domElement;
    el.removeEventListener("pointermove", this.survol);
    el.removeEventListener("pointerdown", this.appui);
    el.removeEventListener("pointermove", this.appuiBouge);
    el.removeEventListener("pointerup", this.appuiFin);
    el.removeEventListener("pointercancel", this.appuiFin);
    el.removeEventListener("wheel", this.molette);
    removeEventListener("keydown", this.touches);
    clearTimeout(this.minuteurAppui);
    if (this.camera) Object.assign(m.controles, this.camera);
    this.elOutil?.remove();
    this.elOutil = null;
    this.redessinerOutil = null;
  }

  // la case visee a l'ecran : sur un bloc (on pose contre sa face, ou on casse ce bloc), ou sur le sol de la parcelle
  cible(cx, cy, retirer = this.mode.retirer) {
    const m = this.m;
    const p = V.parcelle(this.mode.pid);
    const r = m.renderer.domElement.getBoundingClientRect();
    const ndc = new Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, m.camera);
    const g = this.dessins.get(this.mode.pid);
    const touches = g ? this.raycaster.intersectObjects(g.children, true) : [];
    const t = touches[0];
    const O = V.versMonde(p.x0, p.z0);
    if (t && t.face) {
      const n = t.face.normal;
      const pt = t.point.clone().addScaledVector(n, retirer ? -0.5 : 0.5);
      return { x: Math.floor(pt.x - O.x), y: Math.floor(pt.y - SOL), z: Math.floor(pt.z - O.z) };
    }
    // le sol (plan y = SOL)
    const ray = this.raycaster.ray;
    if (Math.abs(ray.direction.y) < 1e-4) return null;
    const k = (SOL - ray.origin.y) / ray.direction.y;
    if (k < 0) return null;
    const pt = ray.origin.clone().addScaledVector(ray.direction, k);
    if (retirer) return null;
    return { x: Math.floor(pt.x - O.x), y: 0, z: Math.floor(pt.z - O.z) };
  }

  // viser au doigt : memorise la case ou la piece ira et le bloc qu'un « Casser » enleverait ; cube clair / cube rouge
  viserDoigt(cx, cy) {
    this.visee = { pose: this.cible(cx, cy, false), casse: this.cible(cx, cy, true) };
    this.viser(cx, cy);
    const p = V.parcelle(this.mode.pid);
    const c = this.visee.casse;
    const ok = c && c.x >= 0 && c.x < N && c.z >= 0 && c.z < N && c.y >= 0 && c.y < HMAX && this.blocs.get(this.mode.pid)?.has(cle(c.x, c.y, c.z));
    if (this.fantomeCasse) { this.fantomeCasse.visible = Boolean(ok); if (ok) this.fantomeCasse.position.set(p.x0 + c.x + 0.5, SOL + c.y + 0.5, p.z0 + c.z + 0.5); }
  }

  viser(cx, cy) {
    if (!this.mode || !this.fantome) return;
    this.dernierX = cx; this.dernierY = cy;
    const q = this.cible(cx, cy);
    const ok = q && q.x >= 0 && q.x < N && q.z >= 0 && q.z < N && q.y >= 0 && q.y < HMAX;
    this.fantome.visible = Boolean(ok);
    if (!ok) return;
    const p = V.parcelle(this.mode.pid);
    this.fantome.position.set(p.x0 + q.x + 0.5, SOL + q.y + 0.5, p.z0 + q.z + 0.5);
    this.fantome.material.color.set(this.mode.retirer ? "#EF4444" : Vie.defDe(this.mode.type)?.couleur || "#FFFFFF");
    this.fantome.rotation.y = -(this.mode.sens || 0) * Math.PI / 2;
    this.flecheFantome && (this.flecheFantome.visible = Boolean(Vie.PIECES[this.mode.type]) && !this.mode.retirer);
  }

  poser(cx, cy) { this.poserEn(this.cible(cx, cy, false)); }

  poserEn(q) {
    const m = this.m;
    if (!q) { m.ui.toast("👆 Touchez d’abord la case à viser", "Touchez le sol ou un bloc : un cube clair montre où la pièce ira."); return; }
    if (q.x < 0 || q.x >= N || q.z < 0 || q.z >= N || q.y < 0 || q.y >= HMAX) return;
    const d = Vie.defDe(this.mode.type);
    // il faut en avoir en stock (l'admin construit sans limite)
    if (!(this.stock()[this.mode.type] > 0) && !m.estAdmin) {
      m.ui.toast(`📦 Plus de ${d?.nom?.toLowerCase() || "matériau"} en stock`, "Achetez-en à la boutique de matériaux (touche B), ou cassez des blocs pour les récupérer.", 3500);
      this.boutique();
      return;
    }
    // pas de bloc sur soi-meme (on resterait coince dedans)
    const p = V.parcelle(this.mode.pid);
    const l = V.versLocal(m.controles.pos.x, m.controles.pos.z);
    const pieds = m.controles.y - SOL;
    if (Math.floor(l.x - p.x0) === q.x && Math.floor(l.z - p.z0) === q.z && q.y >= Math.floor(pieds) && q.y < pieds + 1.8) {
      m.ui.toast("Pas sur vous-même !", "Reculez un peu pour poser ce bloc.");
      return;
    }
    // une porte fait 2 m : la case du dessus doit etre libre (le serveur le verifie aussi)
    if (d?.haut > 1 && (q.y + 1 >= HMAX || this.blocs.get(this.mode.pid)?.has(cle(q.x, q.y + 1, q.z)))) { m.ui.toast("🚪 Une porte fait 2 m de haut", "Libérez la case au-dessus."); return; }
    const type = Vie.PIECES[this.mode.type] ? Vie.typePiece(this.mode.type, this.mode.sens || 0) : this.mode.type;     // une piece garde son sens dans son type
    this.noter([[q.x, q.y, q.z, type]]);
    m.reseau.envoyer({ t: "blocs", id: this.mode.pid, blocs: [[q.x, q.y, q.z, type]] });
  }

  // casser le bloc vise : il revient dans le stock (le nombre est restaure)
  casser(cx, cy) { this.casserEn(this.cible(cx, cy, true)); }

  casserEn(q) {
    if (!q) { this.m.ui.toast("👆 Touchez d’abord le bloc à casser", "Touchez un bloc de votre maison : un cube rouge le désigne."); return; }
    if (q.x < 0 || q.x >= N || q.z < 0 || q.z >= N || q.y < 0 || q.y >= HMAX) return;
    if (!this.blocs.get(this.mode.pid)?.has(cle(q.x, q.y, q.z))) return;
    this.noter([[q.x, q.y, q.z, 0]]);
    this.m.reseau.envoyer({ t: "blocs", id: this.mode.pid, blocs: [[q.x, q.y, q.z, 0]] });
  }

  // ---- annuler : on garde ce qu'on vient de poser ou casser (50 gestes) ; annuler remet la case comme avant.
  // Regle du SERVEUR (actionBlocs) : un bloc retire revient dans le STOCK (un materiau), jamais en argent. Annuler une pose rend donc
  // le materiau au stock et ne rembourse aucun franc ; annuler un bloc casse le reprend dans le stock. On le dit au joueur.
  noter(cases) {
    const b = this.blocs.get(this.mode?.pid);
    if (!b) return;
    (this.historique ||= []).push(cases.map(([x, y, z, type]) => ({ x, y, z, type, avant: b.get(cle(x, y, z)) || 0 })));
    if (this.historique.length > 50) this.historique.shift();
    this.redessinerOutil?.();
  }

  annuler() {
    const m = this.m;
    if (!this.mode) return;
    const b = this.blocs.get(this.mode.pid);
    while (this.historique?.length) {
      const geste = this.historique.pop();
      // seules les cases qui sont encore dans l'etat que ce geste a laisse (le serveur a pu refuser, ou on a deja change la case)
      const valides = geste.filter((c) => (b?.get(cle(c.x, c.y, c.z)) || 0) === c.type);
      if (!valides.length) continue;
      for (let k = 0; k < valides.length; k += 400) m.reseau.envoyer({ t: "blocs", id: this.mode.pid, blocs: valides.slice(k, k + 400).map((c) => [c.x, c.y, c.z, c.avant]) });
      m.ui.toast("↩️ Annulé", `${valides.length > 1 ? `${valides.length} blocs` : "Le bloc"} : le matériau revient dans votre stock (aucun remboursement en argent, le serveur rend des matériaux).`, 3500);
      this.redessinerOutil?.();
      return;
    }
    m.ui.toast("↩️ Rien à annuler", "Posez ou cassez un bloc d’abord.");
    this.redessinerOutil?.();
  }

  // la barre du bas : les materiaux en stock (avec leur nombre), les outils
  outil() {
    const m = this.m;
    this.elOutil?.remove();
    const st = this.stock();
    const admin = m.estAdmin;
    const emplacement = (t, i) => {
      const d = Vie.defDe(t);
      return h("button", {
        class: `b bloc-choix${this.mode?.type === t && !this.mode.retirer ? " actif" : ""}`, type: "button", title: `${d.nom} · ${st[t] || 0} en stock (${i + 1})`, "aria-label": `${d.nom}, ${st[t] || 0} en stock`,
        style: { "--c": d.couleur }, onclick: () => this.choisir(t),
      }, h("span", { class: "bloc-num", texte: String(i + 1) }), d.emoji || "", h("b", { class: "bloc-nombre", texte: admin ? "∞" : String(st[t] || 0) }));
    };
    const barre = this.barre();
    const choisi = Vie.defDe(this.mode.type);
    this.elOutil = h("div", { class: "outil-maison" },
      h("div", { class: "palette hotbar" }, ...(barre.length ? barre.map(emplacement) : [h("span", { class: "note", texte: "Stock vide : ouvrez la boutique 📦" })])),
      h("div", { class: "rangee" },
        h("button", { class: "b b-plein", type: "button", "aria-label": "Poser sur la case visée", title: "Poser sur la case visée (toucher une case pour viser)", onclick: () => this.poserEn(this.visee?.pose) }, "➕", h("span", { class: "mot-long", texte: "Poser" })),
        h("button", { class: "b", type: "button", "aria-label": "Casser le bloc visé", title: "Casser le bloc visé : il revient dans votre stock", onclick: () => this.casserEn(this.visee?.casse) }, "⛏️", h("span", { class: "mot-long", texte: "Casser" })),
        h("button", { class: "b", type: "button", "aria-label": "Annuler le dernier geste", title: "Annuler (Z) : le matériau revient dans votre stock, pas d’argent", disabled: this.historique?.length ? undefined : true, onclick: () => this.annuler() }, "↩️", h("span", { class: "mot-long", texte: "Annuler" })),
        Vie.PIECES[this.mode.type] ? h("button", { class: "b", type: "button", "aria-label": "Tourner la pièce", title: "Tourner la pièce d’un quart de tour (R)", onclick: () => this.tourner() }, "🔄", h("span", { class: "mot-long", texte: ` Tourner (${["S", "O", "N", "E"][this.mode.sens || 0]})` })) : "",
        h("button", { class: "b", type: "button", "aria-label": "Boutique de matériaux", title: "Boutique de matériaux (B)", onclick: () => this.boutique() }, "📦", h("span", { class: "mot-long", texte: "Boutique" })),
        h("button", { class: "b", type: "button", "aria-label": "Construire avec une fonction", onclick: () => this.panneauFonction() }, "📐", h("span", { class: "mot-long", texte: "Fonction" })),
        h("button", { class: "b b-or", type: "button", "aria-label": "Terminer", title: "Terminer : ajoute la haie et l’allée, et verrouille les blocs", onclick: () => this.terminer() }, "✅", h("span", { class: "mot-long", texte: "Terminer" })),
        h("button", { class: "b", type: "button", "aria-label": "Quitter la construction", onclick: () => this.arreter() }, "✋", h("span", { class: "mot-long", texte: "Quitter" }))),
      h("small", { class: "note", texte: `${this.mode.retirer ? "⛏️ Casser : chaque bloc cassé revient dans votre stock" : `${choisi?.nom || ""} · ${admin ? "illimité" : `${st[this.mode.type] || 0} en stock`}`} · ${this.blocs.get(this.mode.pid)?.size || 0} blocs posés · ${Vie.francs(m.vieVille?.vie?.argent || 0)}` }));
    m.ui.hud.append(this.elOutil);
    this.redessinerOutil = () => { if (this.mode) this.outil(); this.majBoutique?.(); };
  }

  // ---------------------------------------------------------------- la boutique de materiaux : on paie une quantite, elle rejoint le stock
  boutique() {
    const m = this.m;
    const corps = h("div", { class: "boutique-maison" });
    let quantite = 16;
    const dessiner = () => {
      const st = this.stock();
      const argent = m.vieVille?.vie?.argent || 0;
      const champ = h("input", { type: "number", min: "1", max: String(Vie.STOCK_MAX), value: String(quantite), "aria-label": "Quantité", onchange: (e) => { quantite = Math.max(1, Math.min(Vie.STOCK_MAX, Math.floor(Number(e.target.value) || 1))); dessiner(); } });
      const carte = (t, d, meuble) => {
        const prix = Vie.prixBloc(t);
        const q = meuble ? 1 : quantite;
        return h("li", { class: "article-maison" },
          h("i", { class: "pastille-bloc", style: { background: d.couleur } }, d.emoji || ""),
          h("span", { class: "nom", texte: d.nom }),
          h("small", { texte: `${Vie.francs(prix)} pièce · en stock : ${m.estAdmin ? "∞" : st[t] || 0}` }),
          h("button", { class: "b b-plein", type: "button", disabled: !m.estAdmin && argent < prix * q ? true : undefined, texte: `+${q} · ${Vie.francs(prix * q)}`, onclick: () => m.reseau.envoyer({ t: "vie", action: "stock-acheter", type: t, n: q }) }));
      };
      corps.replaceChildren(
        h("p", { class: "note", texte: `Votre argent : ${Vie.francs(argent)}. Facon Minecraft : on achète une quantité de matériaux (elle rejoint votre stock), chaque bloc posé en consomme un, et chaque bloc cassé revient dans le stock.` }),
        h("div", { class: "rangee" }, h("label", {}, "Quantité par achat ", champ), ...[1, 10, 64, 256].map((n) => h("button", { class: `b${quantite === n ? " b-plein" : ""}`, type: "button", texte: `×${n}`, onclick: () => { quantite = n; dessiner(); } }))),
        h("h3", { texte: "🧱 Blocs" }),
        h("ul", { class: "articles" }, ...Object.entries(Vie.BLOCS).map(([t, d]) => carte(Number(t), d, false))),
        h("h3", { texte: "🏗️ Pièces d’architecture" }),
        h("p", { class: "note", texte: "Toits en pente, portes qui s’ouvrent, fenêtres à cadre, escaliers, balcons, clôtures : on les tourne avec « Tourner » (R) en les posant." }),
        h("ul", { class: "articles" }, ...Object.entries(Vie.PIECES).map(([t, d]) => carte(Number(t), d, false))),
        h("h3", { texte: "🛋️ Meubles (un à la fois)" }),
        h("ul", { class: "articles" }, ...Object.entries(Vie.MEUBLES).map(([t, d]) => carte(Number(t), d, true))));
    };
    dessiner();
    this.majBoutique = dessiner;
    m.ui.ouvrirPanneau("📦 Boutique de matériaux", corps, { large: true, onFermer: () => { this.majBoutique = null; } });
  }

  // terminer : la maison est verrouillee (haie, allee, boite aux lettres ajoutees) pour tout le monde (on peut reprendre en y retournant)
  terminer() {
    const m = this.m;
    if (!this.mode) return;
    const pid = this.mode.pid;
    const n = this.blocs.get(pid)?.size || 0;
    if (n < 4) { m.ui.toast("Construisez un peu plus avant de terminer.", "Au moins quelques murs !"); return; }
    m.ui.ouvrirPanneau("✅ Terminer ma maison", h("div", {},
      h("p", { texte: "Votre maison est terminée : la haie, l’allée et la boîte aux lettres arrivent, et elle est verrouillée contre les erreurs. Les matériaux, vitres et ombres, vous les voyez déjà pendant que vous construisez." }),
      h("p", { class: "note", texte: "Pour la modifier plus tard, retournez sur la parcelle et choisissez « reprendre la construction » : vous pouvez de nouveau poser et casser des blocs." }),
      h("p", { class: "rangee" },
        h("button", { class: "b b-plein", type: "button", texte: "🏡 Oui, la voir en vrai", onclick: () => {
          m.ui.fermerPanneau();
          m.reseau.envoyer({ t: "vie", action: "maison-finie", id: pid, fini: true });
          this.arreter();
          const p = V.parcelle(pid);
          const g = V.versMonde((p.x0 + p.x1) / 2, p.z1 + 6);
          m.vieVille?.fondu(() => {
            m.controles.teleporter(g.x, g.z, Math.PI);
            m.controles.lacet = 0.5;
            m.controles.tangage = 0.3;
            m.controles.distance = 14;
            m.ui.banniere("🏡 Votre maison est terminée !", "Haie, allée et boîte aux lettres sont arrivées. Les autres joueurs la voient aussi.", { dore: true, duree: 7000 });
          });
        } }),
        h("button", { class: "b", type: "button", texte: "Continuer à construire", onclick: () => m.ui.fermerPanneau() }))));
  }

  panneauFonction() {
    const m = this.m;
    const sorte = h("select", { "aria-label": "Sorte de construction" },
      h("option", { value: "arche", texte: "Arche : y = f(x) (la courbe seule)" }),
      h("option", { value: "courbe", texte: "Mur : y = f(x) (rempli sous la courbe)" }),
      h("option", { value: "surface", texte: "Terrain : h = f(x, z)" }),
      h("option", { value: "forme", texte: "Forme pleine : f(x, y, z) ≤ 0" }));
    const champ = h("input", { type: "text", value: "8 - 0.25x^2", "aria-label": "Fonction", spellcheck: "false", autocomplete: "off" });
    const rangee = h("input", { type: "number", min: "0", max: String(N - 1), value: "6", "aria-label": "Rangée (z)" });
    const bloc = h("select", { "aria-label": "Bloc" }, ...Object.entries(Vie.BLOCS).map(([t, d]) => h("option", { value: t, texte: `${d.nom} (${Vie.francs(d.prix)})` })));
    bloc.value = String(this.mode?.type && Vie.BLOCS[this.mode.type] ? this.mode.type : 2);
    const apercu = h("p", { class: "note" });
    const stock = () => this.stock();
    const calculer = () => {
      try {
        const type = Number(bloc.value);
        const liste = blocsDeFonction(sorte.value, champ.value, type, Number(rangee.value) || 0);
        const b = this.blocs.get(this.mode?.pid) || new Map();
        const nouveaux = liste.filter(([x, y, z]) => !b.has(cle(x, y, z)));
        const manque = this.m.estAdmin ? 0 : Math.max(0, nouveaux.length - (stock()[type] || 0));
        apercu.textContent = `${nouveaux.length} blocs à poser · stock : ${this.m.estAdmin ? "∞" : stock()[type] || 0}${manque ? ` · il en manque ${manque} (${Vie.francs(manque * Vie.prixBloc(type))})` : ""}`;
        apercu.dataset.manque = String(manque);
        return nouveaux;
      } catch (e) {
        apercu.textContent = `Fonction incorrecte : ${e.message}`;
        return null;
      }
    };
    for (const el of [sorte, champ, rangee, bloc]) el.addEventListener("input", calculer);
    calculer();
    m.ui.ouvrirPanneau("📐 Construire avec une fonction", h("div", { class: "fonction-maison" },
      h("p", { texte: "Les maths construisent pour vous ! x et z vont de −5,5 à 5,5 (le centre de la parcelle), y est la hauteur (0 à 13)." }),
      h("label", {}, "Sorte ", sorte), h("label", {}, "f = ", champ), h("label", {}, "Rangée (pour y = f(x)) ", rangee), h("label", {}, "Bloc ", bloc),
      apercu,
      h("div", { class: "rangee" }, ...EXEMPLES.map((e) => h("button", { class: "b", type: "button", texte: e.nom, onclick: () => { sorte.value = e.sorte; champ.value = e.texte; calculer(); } }))),
      h("p", { class: "note", texte: "Fonctions : sin cos tan sqrt abs floor round exp log min max ; ^ pour les puissances ; « ; » entre deux arguments (max(a; b))." }),
      h("p", { class: "rangee" }, h("button", {
        class: "b b-plein", type: "button", texte: "🏗️ Construire", onclick: () => {
          const liste = calculer();
          if (!liste || !this.mode) return;
          if (!liste.length) { m.ui.fermerPanneau(); m.ui.toast("📐 Déjà construit", "Tous ces blocs sont déjà posés : changez la fonction."); return; }
          // ce qui manque au stock s'achete d'abord (le serveur traite les messages dans l'ordre)
          const type = Number(bloc.value);
          const manque = Number(apercu.dataset.manque || 0);
          if (manque > 0) m.reseau.envoyer({ t: "vie", action: "stock-acheter", type, n: manque });
          this.noter(liste);
          for (let k = 0; k < liste.length; k += 400) m.reseau.envoyer({ t: "blocs", id: this.mode.pid, blocs: liste.slice(k, k + 400) });
          m.ui.fermerPanneau();
          m.ui.toast("📐 La fonction construit…", manque > 0 ? `${manque} matériaux achetés pour l’occasion · ${apercu.textContent}` : apercu.textContent);
        },
      }))));
  }
}
void Vector3;
