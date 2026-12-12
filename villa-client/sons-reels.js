import { baseDeVille } from "../lib/jeux/pays.js";
// Les VRAIS sons du jeu (fichiers mp3/ogg libres de droits CC0, voir docs/CREDITS_SONS.md), en complement de la
// synthese WebAudio (sport-outils.js, conduite.js, radio.js, musique.js) qui reste le repli de chaque son.
//   - chargement paresseux : rien n'est telecharge avant qu'un son soit demande EN VILLE ; seuls les fichiers de
//     l'index (site/assets/villa/sons/index.json, fabrique par outils/sons-index.mjs) sont demandes ;
//   - coupes en qualite « economie », hors de la ville, et quand le joueur a coupe le son ;
//   - « jouer » rend false tant que le son n'est pas pret ou n'existe pas : l'appelant joue alors sa synthese.
// Ce module n'importe rien (conduite.js lui donne le contexte audio) : pas de cycle d'imports.
const BASE = "/assets/villa/sons/";

const etat = {
  contexte: () => null,          // () => AudioContext
  qualite: () => "haute",
  enVille: () => false,
  coupe: () => false,
  ville: "afrique",
};
let index = null;                // { "commun/pas-1": { f, v } }
let indexDemande = false;
const tampons = new Map();       // cle -> AudioBuffer | null (demande en cours ou echec)
const variantes = new Map();     // nom -> [cle]
let sortie = null;
let dernier = new Map();         // nom -> derniere variante jouee (pour ne pas la repeter)

function regler(o) { Object.assign(etat, o); variantes.clear(); }

// Le son est permis : un contexte audio, une qualite au-dessus de « economie », la ville, et le son non coupe.
function actif() {
  try { return etat.qualite() !== "economie" && etat.enVille() && !etat.coupe() && Boolean(etat.contexte()); } catch { return false; }
}

function demanderIndex() {
  if (indexDemande) return;
  indexDemande = true;
  fetch(`${BASE}index.json`).then((r) => (r.ok ? r.json() : null)).then((j) => { index = j?.fichiers || {}; variantes.clear(); }).catch(() => { index = {}; });
}

// Les fichiers d'un son : ceux de la ville (nom, nom-1, nom-2...) sinon ceux du dossier commun ; [] si aucun.
function cles(nom) {
  if (!index) return [];
  if (variantes.has(nom)) return variantes.get(nom);
  const re = new RegExp(`^${nom}(-\\d+)?$`);
  const dans = (dossier) => Object.keys(index).filter((k) => k.startsWith(`${dossier}/`) && re.test(k.slice(dossier.length + 1)));
  const liste = dans(baseDeVille(etat.ville)).length ? dans(baseDeVille(etat.ville)) : dans("commun");
  variantes.set(nom, liste);
  return liste;
}

function tampon(cle) {
  if (tampons.has(cle)) return tampons.get(cle);
  tampons.set(cle, null);
  const ctx = etat.contexte();
  const e = index?.[cle];
  if (!ctx || !e) return null;
  fetch(`${BASE}${e.f}?v=${e.v}`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((tab) => new Promise((ok, ko) => ctx.decodeAudioData(tab, ok, ko)))
    .then((b) => { tampons.set(cle, b); })
    .catch(() => { /* un son introuvable ou illisible : la synthese reste en repli */ });
  return null;
}

function sortieMaitre(ctx) {
  if (!sortie || sortie.context !== ctx) { sortie = ctx.createGain(); sortie.gain.value = 0.8; sortie.connect(ctx.destination); }
  return sortie;
}

// Un tampon pret parmi les fichiers d'un nom (ou de plusieurs noms, du plus precis au plus general : ["pas-herbe", "pas"]).
function choisir(noms) {
  for (const nom of Array.isArray(noms) ? noms : [noms]) {
    const liste = cles(nom);
    if (!liste.length) continue;
    const prets = liste.filter((c) => tampon(c));           // lance aussi le chargement des autres
    if (!prets.length) return { attente: true };
    const avant = dernier.get(nom);
    const autres = prets.length > 1 ? prets.filter((c) => c !== avant) : prets;
    const cle = autres[Math.floor(Math.random() * autres.length)];
    dernier.set(nom, cle);
    return { b: tampon(cle) };
  }
  return null;
}

// Jouer un son une fois. v : volume 0..1 ; rate : vitesse (hauteur) ; pan : -1 gauche .. 1 droite.
// Rend true si un vrai son joue ; false : l'appelant joue sa synthese.
function jouer(noms, { v = 1, rate = 1, pan = 0 } = {}) {
  if (!actif()) return false;
  demanderIndex();
  const c = choisir(noms);
  if (!c?.b) return false;
  try {
    const ctx = etat.contexte();
    const s = ctx.createBufferSource();
    s.buffer = c.b;
    s.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1, v));
    let fin = s.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); fin = fin.connect(p); }
    fin.connect(sortieMaitre(ctx));
    s.start();
    return true;
  } catch { return false; }
}

// Une boucle (moteur, pluie, ambiance) : rend { regler(v, rate), arreter() } ou null tant que le son n'est pas pret.
function boucle(nom, { v = 0, rate = 1 } = {}) {
  if (!actif()) return null;
  demanderIndex();
  const c = choisir(nom);
  if (!c?.b) return null;
  try {
    const ctx = etat.contexte();
    const s = ctx.createBufferSource();
    s.buffer = c.b;
    s.loop = true;
    s.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = v;
    s.connect(g).connect(sortieMaitre(ctx));
    s.start(0, Math.random() * c.b.duration);
    return {
      regler(vol, vitesse = null, tau = 0.25) {
        const t = ctx.currentTime;
        g.gain.setTargetAtTime(Math.max(0, vol), t, tau);
        if (vitesse != null) s.playbackRate.setTargetAtTime(vitesse, t, 0.06);
      },
      arreter() { try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => { try { s.stop(); g.disconnect(); } catch { /* deja arrete */ } }, 700); } catch { /* deja arrete */ } },
    };
  } catch { return null; }
}

// Y a-t-il un vrai son de ce nom ? (sans le charger)
function existe(nom) { return cles(nom).length > 0; }

export const Reels = { regler, actif, jouer, boucle, existe };

// ------------------------------------------------------------------ pas
// Le sol sous les pieds : la liste de rectangles de ville.js (le plus haut gagne). Rend un genre de sol, ou null.
export function genreSous(surfaces, lx, lz) {
  let meilleur = null;
  for (const s of surfaces || []) {
    if (lx < s.x0 || lx > s.x1 || lz < s.z0 || lz > s.z1) continue;
    if (!meilleur || s.y >= meilleur.y) meilleur = s;
  }
  return meilleur?.genre || null;
}

// Les noms de sons cherches pour un genre de sol, du plus precis au plus general (le dernier, « pas », est commun).
const NOMS_PAS = {
  asphalte: ["pas-asphalte", "pas"], dalle: ["pas-dalle", "pas-asphalte", "pas"], herbe: ["pas-herbe", "pas"], terre: ["pas-terre", "pas-herbe", "pas"],
  sable: ["pas-sable", "pas"], neige: ["pas-neige", "pas"], bois: ["pas-bois", "pas"], interieur: ["pas-interieur", "pas"],
};
// Givrelac : la neige recouvre l'herbe, la terre et les dalles (pas la chaussee deneigee).
const SOUS_NEIGE = new Set(["herbe", "terre", "dalle"]);

// Un pas. genre : voir genreSous ; course : on court. Rend true si un vrai son a joue.
export function jouerPas(genre, { course = false, ville = "afrique" } = {}) {
  const g = baseDeVille(ville) === "neige" && SOUS_NEIGE.has(genre) ? "neige" : genre || "asphalte";
  const rate = (course ? 1.08 : 0.97) * (0.94 + Math.random() * 0.12);
  return Reels.jouer(NOMS_PAS[g] || NOMS_PAS.asphalte, { v: course ? 0.55 : 0.4, rate });
}

// ------------------------------------------------------------------ ambiances par ville
// Chaque couche est une boucle : { nom, v: volume 0..1 d'apres (nuit 0..1, clim) }. Une couche dont le fichier n'existe pas est
// simplement absente (aucune synthese : PYO a coupe l'ancienne ambiance synthetique, elle sonnait faux).
const jour = (nuit) => 1 - nuit;
const COUCHES = {
  afrique: [
    { nom: "ville", v: () => 0.2 },
    { nom: "marche", v: (nuit) => 0.28 * jour(nuit) },
    { nom: "tamtam", v: (nuit) => 0.18 * (0.35 + 0.65 * nuit) },
    { nom: "oiseaux", v: (nuit, clim) => 0.2 * jour(nuit) * (1 - Math.min(1, (clim.pluie || 0) * 1.5)) },
  ],
  neige: [
    { nom: "ville", v: () => 0.12 },
    { nom: "vent", v: (nuit, clim) => 0.16 + 0.3 * (clim.vent || 0) },
    { nom: "cloches", v: (nuit) => 0.12 * jour(nuit) },
  ],
  asie: [
    { nom: "ville", v: () => 0.18 },
    { nom: "cloches", v: (nuit, clim) => 0.12 * (1 - (clim.pluie || 0)) },
    { nom: "train", v: () => 0.1 },
  ],
  ameriques: [
    { nom: "ville", v: () => 0.24 },
    { nom: "circulation", v: () => 0.22 },
    { nom: "mouettes", v: (nuit) => 0.2 * jour(nuit) },
    { nom: "musique-pier", v: () => 0.1 },
  ],
};
// La pluie et l'orage suivent la meteo de la ville (clim.pluie 0..1), quelle que soit la ville.
const PLUIE = { nom: "pluie", v: (nuit, clim) => Math.min(1, (clim.pluie || 0) * 1.1) * 0.7 };

export class AmbianceReelle {
  constructor(villeId) {
    this.ville = villeId in COUCHES ? villeId : "afrique";
    this.boucles = new Map();        // nom -> boucle
    this.prochainTonnerre = 0;
  }

  // nuit 0..1 ; clim : { vent, pluie } de la ville (theme.climatSonore) ; permis : en ville, page visible, aucun panneau ouvert
  maj(t, nuit, clim, permis) {
    if (!permis || !Reels.actif()) { this.fermer(); return; }
    const c = clim || {};
    for (const couche of [...COUCHES[this.ville], PLUIE]) {
      const vol = couche.v(nuit, c);
      let b = this.boucles.get(couche.nom);
      if (!b && vol > 0.01 && Reels.existe(couche.nom)) { b = Reels.boucle(couche.nom); if (b) this.boucles.set(couche.nom, b); }
      b?.regler(vol, null, 0.8);
    }
    // l'orage : un grondement de temps en temps quand il pleut fort (le vrai son « tonnerre » s'il existe, sinon un grondement fabrique)
    if ((c.pluie || 0) > 0.7 && t > this.prochainTonnerre) {
      this.prochainTonnerre = t + 18 + Math.random() * 30;
      if (!Reels.jouer("tonnerre", { v: 0.6, rate: 0.9 + Math.random() * 0.2, pan: Math.random() * 2 - 1 })) this.grondement();
    }
  }

  // Repli sans fichier : un bruit grave qui monte et s'eteint (tonnerre lointain).
  grondement() {
    try {
      const ctx = this.contexte();
      if (!ctx) return;
      const n = ctx.sampleRate * 3;
      const tab = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = tab.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource(); s.buffer = tab;
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 160;
      const g = ctx.createGain();
      const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      s.connect(f).connect(g).connect(ctx.destination);
      s.start(t);
    } catch { /* un grondement rate ne gene jamais */ }
  }

  contexte() { try { return etat.contexte(); } catch { return null; } }

  fermer() {
    for (const b of this.boucles.values()) b.arreter();
    this.boucles.clear();
  }
}
