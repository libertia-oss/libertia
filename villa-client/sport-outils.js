// Les outils communs aux sports de la villa : sons fabriques par le code (aucune musique protegee), vibration,
// secousse de camera, petits tutoriels de 3 ecrans, et les boutons ronds sous le pouce droit. Pour la salle de basket
// (foule, ballon, filet, chaussures), de petits fichiers .ogg libres de droits (CC0, docs/CREDITS_SONS.md) sont charges a
// la demande ; s'ils manquent, ou en qualite « economie », la synthese ci-dessous joue a leur place.
import { h } from "./interface.js";
import { vibrerManette } from "./manette.js";

// ------------------------------------------------------------------ sons (WebAudio)
const CLE_SON = "villa-son-sport";
let ctx = null;
let sortie = null;
let bruitTampon = null;
let coupe = false;
try { coupe = localStorage.getItem(CLE_SON) === "0"; } catch { /* stockage indisponible : le son reste allume */ }

function audio() {
  if (coupe) return null;
  if (!ctx) {
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      sortie = ctx.createGain();
      sortie.gain.value = 0.55;
      sortie.connect(ctx.destination);
    } catch { return null; }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

// Les navigateurs n'autorisent le son qu'apres un geste du joueur : on le reveille au premier appui.
for (const ev of ["pointerdown", "keydown", "touchstart"]) addEventListener(ev, () => { if (!coupe) audio(); }, { once: true, passive: true });

function bruit(a) {
  if (!bruitTampon) {
    bruitTampon = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = bruitTampon.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return bruitTampon;
}

// Une note : forme, frequence de depart -> fin, duree, volume (enveloppe attaque courte, chute exponentielle).
function note(a, { forme = "sine", f0, f1 = f0, duree = 0.2, vol = 0.3, delai = 0, vibrato = 0 }) {
  const t = a.currentTime + delai;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = forme;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duree);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  if (vibrato) {
    const l = a.createOscillator();
    const lg = a.createGain();
    l.frequency.value = vibrato;
    lg.gain.value = f0 * 0.03;
    l.connect(lg).connect(o.frequency);
    l.start(t);
    l.stop(t + duree + 0.05);
  }
  o.connect(g).connect(sortie);
  o.start(t);
  o.stop(t + duree + 0.05);
}

// Un souffle de bruit filtre (filet, foule, glissade, public).
function souffle(a, { f = 1500, q = 1, type = "bandpass", duree = 0.3, vol = 0.3, delai = 0, montee = 0.01 }) {
  const t = a.currentTime + delai;
  const s = a.createBufferSource();
  s.buffer = bruit(a);
  s.loop = true;
  const fl = a.createBiquadFilter();
  fl.type = type;
  fl.frequency.value = f;
  fl.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + montee);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  s.connect(fl).connect(g).connect(sortie);
  s.start(t);
  s.stop(t + duree + 0.05);
}

// ------------------------------------------------------------------ fichiers audio de la salle (facultatifs, charges a la demande)
const BASE_FICHIERS = "/assets/villa/audio/salle/";
const FICHIERS = {
  "foule-ambiance": "foule-ambiance.ogg", "foule-acclamation": "foule-acclamation.ogg", "foule-dunk": "foule-dunk.ogg",
  "foule-souffle": "foule-souffle.ogg", "foule-applaudissements": "foule-applaudissements.ogg",
  "ballon-rebond": "ballon-rebond.ogg", "ballon-filet": "ballon-filet.ogg", "ballon-arceau": "ballon-arceau.ogg",
  "chaussures-grincement": "chaussures-grincement.ogg",
};
// un son existant joue plutot son fichier quand il est pret
const REMPLACE = { dribble: "ballon-rebond", swish: "ballon-filet", arceau: "ballon-arceau" };
const tampons = new Map();      // nom -> AudioBuffer, ou "charge" / "echec"
let moteurSons = null;          // pour lire la qualite (« economie » : on ne charge aucun fichier)
const fichiersPermis = () => {
  if (moteurSons?.qualite === "economie") return false;
  try { if (navigator.connection?.saveData) return false; } catch { /* tant pis */ }
  return true;
};
function chargerFichier(a, nom) {
  const etat = tampons.get(nom);
  if (etat) return etat;
  if (!FICHIERS[nom] || typeof fetch !== "function") return null;
  tampons.set(nom, "charge");
  fetch(BASE_FICHIERS + FICHIERS[nom])
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => new Promise((ok, ko) => { const p = a.decodeAudioData(b, ok, ko); p?.then?.(ok, ko); }))
    .then((buf) => tampons.set(nom, buf))
    .catch(() => tampons.set(nom, "echec"));
  return "charge";
}
// Joue le fichier s'il est pret (sinon lance son chargement et rend null : l'appelant retombe sur la synthese).
function jouerFichier(a, nom, { vol = 1, boucle = false, taux = 1 } = {}) {
  if (!fichiersPermis()) return null;
  const buf = chargerFichier(a, nom);
  if (!buf || typeof buf === "string") return null;
  const s = a.createBufferSource();
  s.buffer = buf;
  s.loop = boucle;
  s.playbackRate.value = taux;
  const g = a.createGain();
  g.gain.value = vol;
  s.connect(g).connect(sortie);
  s.start();
  return { s, g };
}
let ambiance = null;            // la foule de fond : { s, g } ou { attente: true }

const SONS = {
  sifflet: (a, v) => { note(a, { forme: "square", f0: 2900, duree: 0.38, vol: 0.12 * v, vibrato: 32 }); note(a, { forme: "square", f0: 3150, duree: 0.38, vol: 0.1 * v, vibrato: 38 }); },
  sifflet2: (a, v) => { for (const d of [0, 0.42, 0.84]) { note(a, { forme: "square", f0: 2900, duree: 0.3, vol: 0.12 * v, delai: d, vibrato: 32 }); note(a, { forme: "square", f0: 3150, duree: 0.3, vol: 0.1 * v, delai: d, vibrato: 38 }); } },
  frappe: (a, v, p = 0.6) => { note(a, { f0: 190, f1: 55, duree: 0.16, vol: (0.25 + p * 0.5) * v }); souffle(a, { f: 900, duree: 0.07, vol: 0.2 * v * p }); },
  passe: (a, v) => { note(a, { f0: 150, f1: 70, duree: 0.12, vol: 0.28 * v }); },
  touche: (a, v) => { note(a, { f0: 130, f1: 80, duree: 0.07, vol: 0.14 * v }); },
  rebond: (a, v) => { note(a, { f0: 240, f1: 110, duree: 0.1, vol: 0.2 * v }); },
  filet: (a, v) => { souffle(a, { f: 2200, q: 0.7, duree: 0.45, vol: 0.34 * v, montee: 0.02 }); note(a, { f0: 120, f1: 60, duree: 0.2, vol: 0.2 * v }); },
  poteau: (a, v) => { note(a, { forme: "triangle", f0: 1250, f1: 1100, duree: 0.5, vol: 0.28 * v }); note(a, { forme: "triangle", f0: 1900, f1: 1700, duree: 0.35, vol: 0.14 * v }); },
  but: (a, v) => { souffle(a, { f: 700, q: 0.5, duree: 2.2, vol: 0.34 * v, montee: 0.5 }); souffle(a, { f: 1500, q: 0.6, duree: 1.4, vol: 0.18 * v, montee: 0.3, delai: 0.2 }); for (const [i, f] of [523, 659, 784, 1046].entries()) note(a, { forme: "triangle", f0: f, duree: 0.28, vol: 0.14 * v, delai: i * 0.11 }); },
  parade: (a, v) => { souffle(a, { f: 1200, duree: 0.1, vol: 0.3 * v }); note(a, { f0: 160, f1: 90, duree: 0.12, vol: 0.3 * v }); },
  tacle: (a, v) => { souffle(a, { f: 600, q: 0.6, duree: 0.35, vol: 0.3 * v, montee: 0.12 }); note(a, { f0: 110, f1: 50, duree: 0.18, vol: 0.3 * v, delai: 0.18 }); },
  faute: (a, v) => { SONS.sifflet2(a, v); },
  foule: (a, v) => { souffle(a, { f: 500, q: 0.4, duree: 1.2, vol: 0.2 * v, montee: 0.3 }); },
  tick: (a, v) => { note(a, { forme: "square", f0: 880, duree: 0.09, vol: 0.1 * v }); },
  go: (a, v) => { note(a, { forme: "square", f0: 1320, duree: 0.35, vol: 0.12 * v }); },
  raquette: (a, v, p = 0.6) => { note(a, { f0: 780, f1: 300, duree: 0.09, vol: (0.18 + p * 0.25) * v }); souffle(a, { f: 2400, duree: 0.05, vol: 0.18 * v }); },
  tableping: (a, v) => { note(a, { forme: "triangle", f0: 1900, f1: 1500, duree: 0.07, vol: 0.2 * v }); },
  // basket
  dribble: (a, v) => { note(a, { f0: 170, f1: 85, duree: 0.09, vol: 0.28 * v }); },
  swish: (a, v) => { souffle(a, { f: 3200, q: 0.8, type: "highpass", duree: 0.28, vol: 0.2 * v, montee: 0.03 }); },
  arceau: (a, v) => { note(a, { forme: "triangle", f0: 760, f1: 700, duree: 0.45, vol: 0.3 * v }); note(a, { f0: 140, f1: 70, duree: 0.15, vol: 0.2 * v }); },
  planche: (a, v) => { note(a, { f0: 300, f1: 160, duree: 0.2, vol: 0.3 * v }); souffle(a, { f: 900, duree: 0.08, vol: 0.2 * v }); },
  buzzer: (a, v) => { note(a, { forme: "sawtooth", f0: 196, duree: 0.9, vol: 0.18 * v }); note(a, { forme: "square", f0: 200, duree: 0.9, vol: 0.1 * v }); },
  dunk: (a, v) => { note(a, { f0: 90, f1: 40, duree: 0.45, vol: 0.5 * v }); souffle(a, { f: 400, duree: 0.4, vol: 0.3 * v }); },
  contre: (a, v) => { souffle(a, { f: 1400, duree: 0.12, vol: 0.4 * v }); note(a, { f0: 200, f1: 80, duree: 0.12, vol: 0.4 * v }); },
  // boxe, skate, effort
  poing: (a, v) => { note(a, { f0: 120, f1: 45, duree: 0.14, vol: 0.5 * v }); souffle(a, { f: 700, duree: 0.08, vol: 0.3 * v }); },
  garde: (a, v) => { note(a, { f0: 260, f1: 200, duree: 0.1, vol: 0.3 * v }); },
  gong: (a, v) => { for (const [i, f] of [440, 880, 1320, 1760].entries()) note(a, { forme: "sine", f0: f, duree: 1.6 - i * 0.25, vol: (0.22 / (i + 1)) * v }); },
  roulette: (a, v) => { souffle(a, { f: 900, q: 0.5, duree: 0.25, vol: 0.12 * v, montee: 0.05 }); },
  reception: (a, v) => { note(a, { f0: 140, f1: 70, duree: 0.14, vol: 0.4 * v }); souffle(a, { f: 500, duree: 0.1, vol: 0.2 * v }); },
  succes: (a, v) => { for (const [i, f] of [660, 880, 1100].entries()) note(a, { forme: "triangle", f0: f, duree: 0.2, vol: 0.18 * v, delai: i * 0.09 }); },
  rame: (a, v) => { souffle(a, { f: 500, q: 0.5, duree: 0.4, vol: 0.2 * v, montee: 0.1 }); },
  eclaboussure: (a, v) => { souffle(a, { f: 1800, q: 0.5, duree: 0.35, vol: 0.25 * v, montee: 0.02 }); },
  // la salle de basket (repli quand les fichiers audio manquent)
  "foule-acclamation": (a, v) => { souffle(a, { f: 900, q: 0.5, duree: 2.4, vol: 0.3 * v, montee: 0.35 }); souffle(a, { f: 1800, q: 0.7, duree: 1.6, vol: 0.14 * v, montee: 0.25, delai: 0.15 }); },
  "foule-dunk": (a, v) => { SONS["foule-acclamation"](a, v * 1.2); souffle(a, { f: 400, q: 0.4, duree: 3, vol: 0.28 * v, montee: 0.5 }); },
  "foule-souffle": (a, v) => { souffle(a, { f: 700, q: 1, duree: 1.2, vol: 0.18 * v, montee: 0.2 }); note(a, { forme: "sawtooth", f0: 420, f1: 200, duree: 1, vol: 0.02 * v }); },
  "foule-applaudissements": (a, v) => { for (let i = 0; i < 40; i++) souffle(a, { f: 2200 + Math.random() * 2000, q: 1, duree: 0.03, vol: 0.12 * v, montee: 0.003, delai: Math.random() * 2.4 }); },
  "chaussures-grincement": (a, v) => { note(a, { forme: "square", f0: 1900, f1: 2500, duree: 0.14, vol: 0.04 * v, vibrato: 30 }); },
  pedale: (a, v) => { note(a, { f0: 320, f1: 260, duree: 0.05, vol: 0.12 * v }); },
};

export const Sons = {
  // jouer("frappe", { v: volume 0..1 (la distance), p: puissance 0..1 })
  jouer(nom, { v = 1, p = 0.6 } = {}) {
    const f = SONS[nom];
    if (!f || v < 0.03) return;
    const a = audio();
    if (!a) return;
    try {
      const fic = FICHIERS[nom] ? nom : REMPLACE[nom];
      if (fic && jouerFichier(a, fic, { vol: Math.min(1, v) * (FICHIERS[nom] ? 1 : 0.9), taux: 1 + (Math.random() - 0.5) * 0.06 })) return;
      f(a, Math.min(1, v), p);
    } catch { /* un son rate ne gene jamais le jeu */ }
  },
  // lie les sons au moteur (qualite) : en « economie », aucun fichier n'est charge, la synthese joue seule
  lier(moteur) { moteurSons = moteur; },
  // prepare les fichiers de la salle (on s'approche du Palais des sports) : ils seront prets au premier dunk
  precharger(noms = Object.keys(FICHIERS)) {
    if (coupe || !fichiersPermis()) return;
    const a = audio();
    if (a) for (const n of noms) chargerFichier(a, n);
  },
  // la foule de fond (boucle), reglee de 0 (rien) a 1 ; sans fichier ou en economie : silence
  ambiance(volume) {
    const a = coupe || volume < 0.02 ? null : audio();
    if (!a) {
      if (ambiance?.s) { try { ambiance.s.stop(); } catch { /* deja arrete */ } }
      ambiance = null;
      return;
    }
    if (ambiance?.s) { ambiance.g.gain.setTargetAtTime(volume * 0.35, a.currentTime, 0.4); return; }
    const r = jouerFichier(a, "foule-ambiance", { vol: 0.0001, boucle: true });
    if (r) { ambiance = r; r.g.gain.setTargetAtTime(volume * 0.35, a.currentTime, 0.8); }
  },
  // le volume qui baisse avec la distance a l'action (m)
  distance(d) { return Math.max(0, Math.min(1, 1.15 - d / 38)); },
  coupe: () => coupe,
  basculer() {
    coupe = !coupe;
    try { localStorage.setItem(CLE_SON, coupe ? "0" : "1"); } catch { /* tant pis */ }
    if (!coupe) audio();
    return !coupe;
  },
};

// ------------------------------------------------------------------ vibration et secousse de camera
export function vibrer(motif) {
  try { navigator.vibrate?.(motif); } catch { /* pas de vibreur */ }
  vibrerManette(0.6, Array.isArray(motif) ? motif.reduce((a, b) => a + b, 0) : Number(motif) || 100);
}

// Un choc : la camera tremble un instant. A appeler chaque image (apres controles.maj) : « moteur.secousse.appliquer(dt) ».
export class Secousse {
  constructor(camera) {
    this.camera = camera;
    this.force = 0;
    this.reste = 0;
    this.reduit = false;
    try { this.reduit = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { /* par defaut : on secoue */ }
  }

  choc(force = 0.12, duree = 0.25) {
    if (this.reduit) return;
    this.force = Math.max(this.force * (this.reste > 0 ? 1 : 0), force);
    this.reste = Math.max(this.reste, duree);
    this.duree = duree;
  }

  appliquer(dt) {
    if (this.reste <= 0) return;
    this.reste -= dt;
    const k = Math.max(0, this.reste / (this.duree || 0.25));
    const a = this.force * k;
    this.camera.position.x += (Math.random() - 0.5) * 2 * a;
    this.camera.position.y += (Math.random() - 0.5) * 2 * a;
    this.camera.position.z += (Math.random() - 0.5) * 2 * a;
    if (this.reste <= 0) this.force = 0;
  }
}

// ------------------------------------------------------------------ tutoriels de 3 ecrans
export function tutoSportAFaire(cle) {
  try { return !localStorage.getItem(`villa-tuto-${cle}`); } catch { return false; }
}

export function tutoSport(moteur, cle, titre, ecrans) {
  let i = 0;
  const corps = h("div", { class: "tuto" });
  const vu = () => { try { localStorage.setItem(`villa-tuto-${cle}`, "1"); } catch { /* stockage indisponible */ } };
  const dessiner = () => {
    const [emoji, sousTitre, texte] = ecrans[i];
    const fin = i === ecrans.length - 1;
    corps.replaceChildren(
      h("div", { class: "tuto-emoji", "aria-hidden": "true", texte: emoji }),
      h("h3", { texte: sousTitre }),
      h("p", { texte }),
      h("div", { class: "tuto-points", "aria-label": `Écran ${i + 1} sur ${ecrans.length}` }, ...ecrans.map((_, k) => h("i", { class: k === i ? "actif" : null }))),
      h("div", { class: "rangee" },
        fin ? "" : h("button", { class: "b", type: "button", texte: "Passer", onclick: () => moteur.ui.fermerPanneau() }),
        i > 0 ? h("button", { class: "b", type: "button", texte: "Précédent", onclick: () => { i--; dessiner(); } }) : "",
        h("button", { class: "b b-plein", type: "button", texte: fin ? "C’est parti !" : "Suivant", onclick: () => { if (fin) moteur.ui.fermerPanneau(); else { i++; dessiner(); } } })));
  };
  moteur.ui.ouvrirPanneau(titre, corps, { onFermer: vu });
  dessiner();
}

// ------------------------------------------------------------------ boutons ronds sous le pouce droit
// defs : [{ id, icone, libelle, taille: "gros" | "moyen" | "petit", bas(), haut() }] ; maj(id, { icone, libelle, actif, cache, charge })
export class Commandes {
  constructor(parent, defs, classe = "") {
    this.boutons = new Map();
    this.el = h("div", { class: `cmd-sport ${classe}`, "aria-label": "Boutons d’action" });
    for (const d of defs) {
      const b = h("button", { class: `cmd-rond ${d.taille || "moyen"} cmd-${d.id}`, type: "button", "aria-label": d.libelle },
        h("span", { class: "cmd-icone", texte: d.icone }), h("small", { texte: d.libelle }));
      let appuye = false;
      const bas = (e) => { e.preventDefault(); if (appuye || b.disabled) return; appuye = true; b.classList.add("presse"); try { b.setPointerCapture?.(e.pointerId); } catch { /* ignore */ } d.bas?.(); };
      const haut = () => { if (!appuye) return; appuye = false; b.classList.remove("presse"); d.haut?.(); };
      b.addEventListener("pointerdown", bas);
      for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, haut);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      this.boutons.set(d.id, { b, d });
      this.el.append(b);
    }
    parent.append(this.el);
  }

  maj(id, { icone, libelle, actif = true, cache = false, charge } = {}) {
    const x = this.boutons.get(id);
    if (!x) return;
    const { b } = x;
    if (icone !== undefined) b.querySelector(".cmd-icone").textContent = icone;
    if (libelle !== undefined) { b.querySelector("small").textContent = libelle; b.setAttribute("aria-label", libelle); }
    b.disabled = !actif;
    b.hidden = cache;
    if (charge !== undefined) b.style.setProperty("--charge", String(Math.max(0, Math.min(1, charge))));
  }

  retirer() { this.el.remove(); this.boutons.clear(); }
}

// ------------------------------------------------------------------ disposition des boutons de la manette
// « pro » (par defaut) : la disposition des grands jeux de sport, pour que leurs joueurs se sentent chez eux.
//   Foot (facon FC / eFootball) : A passe, B tir, X lob / centre, Y profondeur, RB + B tir place (brosse), R3 feinte,
//     LT proteger, RT sprint ; sans ballon : B tacle, X tacle glisse, A (maintenu) presser.
//   Basket (facon NBA 2K) : X tir (maintenu) / voler, A passe, B crossover, Y dunk / contre, RT sprint.
//   Tennis (facon jeux de tennis) : A frappe, Y lob, B amorti, X smash (volley : Y passe, B reception, X attaque).
// « classique » : l'ancienne disposition de la villa (A tir, B passe, X profondeur, Y lob...). Le choix est garde.
const CLE_DISPO = "villa-manette-sport";
let dispo = "pro";
try { if (localStorage.getItem(CLE_DISPO) === "classique") dispo = "classique"; } catch { /* stockage indisponible : pro */ }
export const Disposition = {
  pro: () => dispo === "pro",
  libelle: () => (dispo === "pro" ? "🎮 Manette : style FC / 2K" : "🎮 Manette : classique"),
  basculer() {
    dispo = dispo === "pro" ? "classique" : "pro";
    try { localStorage.setItem(CLE_DISPO, dispo); } catch { /* tant pis */ }
    return dispo;
  },
};

// ------------------------------------------------------------------ retour de timing (facon jeux de basket et de tennis)
// Un mot qui saute au centre de l'ecran juste apres un geste : « PARFAIT », « UN PEU TOT »... q : "vert" | "jaune" | "rouge".
let dernierRetour = null;
export function retourTiming(moteur, q, texte, detail = "") {
  const hud = moteur?.ui?.hud;
  if (!hud) return;
  dernierRetour?.remove();
  const el = h("div", { class: `retour-timing ${q}`, role: "status" }, h("b", { texte }), detail ? h("small", { texte: detail }) : null);
  hud.append(el);
  dernierRetour = el;
  setTimeout(() => { el.remove(); if (dernierRetour === el) dernierRetour = null; }, 1100);
  if (q === "vert") { vibrer(18); Sons.jouer("succes", { v: 0.25 }); }
}
