// Radio Soléra : de la musique africaine FABRIQUEE EN DIRECT par le navigateur (WebAudio), aucune chanson
// enregistree, aucun droit d'auteur. Cinq styles, chacun avec ses rythmes et ses instruments :
//  - coupe-decale (Soléra, ~126 BPM) : grosse caisse a chaque temps, roulements, guitare « sebene » en arpeges ;
//  - zouglou (~100 BPM) : guitare pincee sur les contretemps, shaker, basse qui marche ;
//  - afrobeat (~108 BPM) : basse syncopee, cuivres, orgue ;
//  - balafon (~116 BPM) : balafon pentatonique, djembe, tambour parlant ;
//  - rumba / sebene (~132 BPM) : guitares qui tournent vite, cloche, basse.
// La melodie et les variations sont tirees au hasard dans la gamme : on n'entend jamais deux fois le meme morceau.
import { nomVilleActive as NV, profilActif, villeActive } from "./ville-active.js";
import { h } from "./interface.js";
import { baseDeVille } from "../lib/jeux/pays.js";

let ctx = null;
let maitre = null;
let style = null;
let minuteur = null;
let prochaine = 0;
let pas = 0;
let mesure = 0;
let volumeAmbiance = 1;
let choisi = false;              // le joueur a choisi une station lui-meme (l'ambiance du maquis ne la remplace pas)
const cordes = new Map();        // tampons de guitare (Karplus-Strong) par frequence
const marimbas = new Map();
let bruit = null;

const STYLES = {
  coupe: { nom: "Coupé-décalé", bpm: 126, gamme: [0, 2, 4, 7, 9], tonique: 52, accords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]] },
  zouglou: { nom: "Zouglou", bpm: 100, gamme: [0, 2, 4, 5, 7, 9], tonique: 50, accords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] },
  afrobeat: { nom: "Afrobeat", bpm: 108, gamme: [0, 3, 5, 7, 10], tonique: 45, accords: [[0, 3, 7, 10], [5, 8, 12, 15], [0, 3, 7, 10], [7, 10, 14, 17]] },
  balafon: { nom: "Balafon & djembé", bpm: 116, gamme: [0, 2, 4, 7, 9], tonique: 55, accords: [[0, 4, 7], [0, 4, 7], [-3, 0, 4], [2, 7, 11]] },
  rumba: { nom: "Rumba · sébène", bpm: 132, gamme: [0, 2, 4, 5, 7, 9, 11], tonique: 52, accords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [5, 9, 12]] },
  kora: { nom: "Kora du griot", bpm: 84, gamme: [0, 2, 4, 7, 9], tonique: 53, accords: [[0, 4, 7], [-3, 0, 4], [2, 5, 9], [0, 4, 7]] },
};
// Les radios des autres villes : memes instruments synthetises, d'autres gammes, d'autres tempos (rien n'est enregistre)
const STYLES_VILLES = {
  neige: {
    folk: { nom: "Folk du feu de bois", bpm: 88, gamme: [0, 3, 5, 7, 10], tonique: 48, accords: [[0, 3, 7], [5, 8, 12], [7, 10, 14], [3, 7, 10]] },
    givre: { nom: "Berceuse de givre", bpm: 72, gamme: [0, 2, 3, 7, 8], tonique: 50, accords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]] },
    traineau: { nom: "Grelots de traîneau", bpm: 122, gamme: [0, 2, 4, 7, 9], tonique: 55, accords: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]] },
    valse: { nom: "Valse de la patinoire", bpm: 96, gamme: [0, 2, 4, 5, 7, 9, 11], tonique: 52, accords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] },
  },
  asie: {
    pont: { nom: "Pentatonique du Pont Rouge", bpm: 104, gamme: [0, 2, 4, 7, 9], tonique: 52, accords: [[0, 4, 7], [2, 7, 9], [4, 7, 11], [0, 4, 9]] },
    neon: { nom: "Pulsations de néon", bpm: 112, gamme: [0, 3, 5, 7, 10], tonique: 45, accords: [[0, 3, 7, 10], [8, 12, 15], [5, 8, 12], [7, 10, 14]] },
    the: { nom: "Thé et cordes pincées", bpm: 76, gamme: [0, 2, 3, 7, 8], tonique: 53, accords: [[0, 3, 7], [3, 7, 10], [8, 12, 15], [7, 10, 14]] },
    koto: { nom: "Koto des jardins et tambours du temple", bpm: 66, gamme: [0, 1, 5, 7, 8], tonique: 50, accords: [[0, 5, 7], [1, 5, 8], [0, 5, 7], [7, 12, 13]] },
  },
  ameriques: {
    blues: { nom: "Blues du désert", bpm: 92, gamme: [0, 3, 5, 6, 7, 10], tonique: 45, accords: [[0, 4, 7, 10], [5, 9, 12, 15], [0, 4, 7, 10], [7, 11, 14, 17]] },
    route: { nom: "Country de la route", bpm: 118, gamme: [0, 2, 4, 7, 9], tonique: 50, accords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] },
    jazz: { nom: "Jazz de la skyline", bpm: 100, gamme: [0, 2, 3, 5, 7, 9, 10], tonique: 48, accords: [[0, 3, 7, 10], [5, 9, 12, 15], [2, 5, 9, 12], [7, 10, 14, 17]] },
    surf: { nom: "Surf rock de la plage", bpm: 136, gamme: [0, 3, 5, 7, 10], tonique: 52, accords: [[0, 3, 7], [5, 8, 12], [7, 10, 14], [5, 8, 12]] },
  },
};
if (STYLES_VILLES[baseDeVille(villeActive())]) { for (const k of Object.keys(STYLES)) delete STYLES[k]; Object.assign(STYLES, STYLES_VILLES[baseDeVille(villeActive())]); }
const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

function demarrerAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return true; }
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    ctx = new C();
    maitre = ctx.createGain();
    maitre.gain.value = 0.22;
    // une legere compression : on entend tout sans que ca sature
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    maitre.connect(comp).connect(ctx.destination);
    bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- les instruments
function enveloppe(g, t, a, v, dec) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}

function grosseCaisse(t, v = 1) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  enveloppe(g, t, 0.003, 0.9 * v, 0.35);
  o.connect(g).connect(maitre);
  o.start(t);
  o.stop(t + 0.45);
}

function bruitFiltre(t, type, f, q, v, dec) {
  const s = ctx.createBufferSource();
  s.buffer = bruit;
  const fl = ctx.createBiquadFilter();
  fl.type = type;
  fl.frequency.value = f;
  fl.Q.value = q;
  const g = ctx.createGain();
  enveloppe(g, t, 0.002, v, dec);
  s.connect(fl).connect(g).connect(maitre);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dec + 0.05);
}

function caisseClaire(t, v = 1) {
  bruitFiltre(t, "bandpass", 1800, 0.8, 0.45 * v, 0.16);
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = 190;
  enveloppe(g, t, 0.002, 0.25 * v, 0.08);
  o.connect(g).connect(maitre);
  o.start(t);
  o.stop(t + 0.12);
}

const charleston = (t, v = 1, ouvert = false) => bruitFiltre(t, "highpass", 7500, 0.7, 0.16 * v, ouvert ? 0.18 : 0.04);
const shaker = (t, v = 1) => bruitFiltre(t, "bandpass", 5200, 1.2, 0.12 * v, 0.05);

// djembe / conga : un ton qui tombe vite et une claque
function djembe(t, hauteur = 1, v = 1) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(260 * hauteur, t);
  o.frequency.exponentialRampToValueAtTime(140 * hauteur, t + 0.08);
  enveloppe(g, t, 0.002, 0.5 * v, 0.18);
  o.connect(g).connect(maitre);
  o.start(t);
  o.stop(t + 0.25);
  bruitFiltre(t, "bandpass", 2500 * hauteur, 1.5, 0.12 * v, 0.03);
}

// le tambour parlant : une note qui glisse vers le haut ou vers le bas
function tambourParlant(t, monte = true, v = 1) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(monte ? 140 : 260, t);
  o.frequency.exponentialRampToValueAtTime(monte ? 260 : 130, t + 0.18);
  enveloppe(g, t, 0.004, 0.45 * v, 0.25);
  o.connect(g).connect(maitre);
  o.start(t);
  o.stop(t + 0.32);
}

function cloche(t, v = 1) {
  for (const f of [800, 1210]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.value = f;
    const fl = ctx.createBiquadFilter();
    fl.type = "bandpass";
    fl.frequency.value = f;
    enveloppe(g, t, 0.002, 0.05 * v, 0.12);
    o.connect(fl).connect(g).connect(maitre);
    o.start(t);
    o.stop(t + 0.16);
  }
}

function basse(t, midi, dur, v = 1) {
  const o = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  const g = ctx.createGain();
  const fl = ctx.createBiquadFilter();
  o.type = "sawtooth";
  o2.type = "sine";
  o.frequency.value = freq(midi);
  o2.frequency.value = freq(midi);
  fl.type = "lowpass";
  fl.frequency.setValueAtTime(900, t);
  fl.frequency.exponentialRampToValueAtTime(220, t + dur);
  enveloppe(g, t, 0.006, 0.42 * v, dur);
  o.connect(fl);
  o2.connect(fl);
  fl.connect(g).connect(maitre);
  o.start(t);
  o2.start(t);
  o.stop(t + dur + 0.05);
  o2.stop(t + dur + 0.05);
}

// Une corde pincee (algorithme de Karplus-Strong) : un tampon calcule une fois par note, puis rejoue.
function corde(midi) {
  if (cordes.has(midi)) return cordes.get(midi);
  const sr = ctx.sampleRate;
  const f = freq(midi);
  const n = Math.round(sr / f);
  const duree = 1.3;
  const sortie = ctx.createBuffer(1, Math.floor(sr * duree), sr);
  const d = sortie.getChannelData(0);
  const ligne = new Float32Array(n);
  for (let i = 0; i < n; i++) ligne[i] = Math.random() * 2 - 1;
  let k = 0;
  for (let i = 0; i < d.length; i++) {
    const a = ligne[k];
    const b = ligne[(k + 1) % n];
    const v = 0.4985 * (a + b);
    ligne[k] = v;
    d[i] = a;
    k = (k + 1) % n;
  }
  cordes.set(midi, sortie);
  return sortie;
}
function guitare(t, midi, v = 1) {
  const s = ctx.createBufferSource();
  s.buffer = corde(midi);
  const g = ctx.createGain();
  g.gain.value = 0.32 * v;
  const fl = ctx.createBiquadFilter();
  fl.type = "highpass";
  fl.frequency.value = 180;
  s.connect(fl).connect(g).connect(maitre);
  s.start(t);
}

// Le balafon : des lames de bois (partiels 1, 4 et 10 qui s'eteignent vite) et un petit choc de mailloche.
function balafon(t, midi, v = 1) {
  if (!marimbas.has(midi)) {
    const sr = ctx.sampleRate;
    const f = freq(midi);
    const b = ctx.createBuffer(1, Math.floor(sr * 0.9), sr);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const x = i / sr;
      d[i] = Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 7) + 0.35 * Math.sin(2 * Math.PI * f * 3.93 * x) * Math.exp(-x * 22) + 0.12 * Math.sin(2 * Math.PI * f * 9.7 * x) * Math.exp(-x * 45) + (i < 120 ? (Math.random() - 0.5) * 0.5 * (1 - i / 120) : 0);
      // le bourdonnement des calebasses (mirliton) : une legere modulation
      d[i] *= 1 + 0.08 * Math.sin(2 * Math.PI * 31 * x);
    }
    marimbas.set(midi, b);
  }
  const s = ctx.createBufferSource();
  s.buffer = marimbas.get(midi);
  const g = ctx.createGain();
  g.gain.value = 0.4 * v;
  s.connect(g).connect(maitre);
  s.start(t);
}

function cuivres(t, notes, dur, v = 1) {
  for (const n of notes) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const fl = ctx.createBiquadFilter();
    o.type = "sawtooth";
    o.frequency.value = freq(n);
    o.detune.value = (Math.random() - 0.5) * 12;
    fl.type = "lowpass";
    fl.frequency.setValueAtTime(600, t);
    fl.frequency.linearRampToValueAtTime(2400, t + 0.05);
    fl.frequency.exponentialRampToValueAtTime(800, t + dur);
    enveloppe(g, t, 0.02, 0.08 * v, dur);
    o.connect(fl).connect(g).connect(maitre);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

function synthe(t, midi, dur, v = 1) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const vib = ctx.createOscillator();
  const vg = ctx.createGain();
  o.type = "square";
  o.frequency.value = freq(midi);
  vib.frequency.value = 5.5;
  vg.gain.value = 6;
  vib.connect(vg).connect(o.frequency);
  const fl = ctx.createBiquadFilter();
  fl.type = "lowpass";
  fl.frequency.value = 2600;
  enveloppe(g, t, 0.01, 0.07 * v, dur);
  o.connect(fl).connect(g).connect(maitre);
  o.start(t);
  vib.start(t);
  o.stop(t + dur + 0.05);
  vib.stop(t + dur + 0.05);
}

// ---------------------------------------------------------------- le sequenceur (16 pas par mesure)
const hasard = (p) => Math.random() < p;
let melodie = [];
function nouvelleMelodie(S) {
  // une phrase de 16 pas dans la gamme, qui revient (avec des variations) : c'est ce qui fait « chanter » la boucle
  melodie = [];
  let deg = 2;
  for (let i = 0; i < 16; i++) {
    if (hasard(i % 4 === 0 ? 0.8 : 0.45)) {
      deg = Math.max(0, Math.min(S.gamme.length * 2 - 1, deg + Math.floor(Math.random() * 5) - 2));
      melodie.push(deg);
    } else melodie.push(null);
  }
}
const noteGamme = (S, deg, octave = 0) => S.tonique + 12 + S.gamme[deg % S.gamme.length] + 12 * (Math.floor(deg / S.gamme.length) + octave);

function jouerPas(t, i) {
  const S = STYLES[style];
  const acc = S.accords[mesure % S.accords.length];
  const r = S.tonique - 12 + acc[0];
  const finMesure = mesure % 4 === 3 && i >= 12;
  switch (style) {
    case "coupe": {
      if (i % 4 === 0) grosseCaisse(t);
      if (i === 4 || i === 12) caisseClaire(t);
      if (finMesure && i % 1 === 0 && hasard(0.7)) caisseClaire(t, 0.5);           // le roulement avant la mesure suivante
      charleston(t, i % 2 ? 0.6 : 1, i % 4 === 2);
      if ([3, 6, 10, 11, 14].includes(i)) djembe(t, i % 2 ? 1.2 : 0.9, 0.8);
      if ([0, 3, 6, 8, 11, 14].includes(i)) basse(t, i === 0 || i === 8 ? r : r + 12, 0.18);
      // la guitare « sebene » : un arpege qui tourne sur les notes de l'accord
      guitare(t, S.tonique + 12 + acc[i % acc.length] + (i % 8 >= 4 ? 12 : 0), 0.8);
      if (melodie[i] !== null && mesure % 8 >= 4) synthe(t, noteGamme(S, melodie[i], 1), 0.2);
      break;
    }
    case "zouglou": {
      if (i === 0 || i === 7 || i === 8 || (i === 14 && hasard(0.5))) grosseCaisse(t, 0.9);
      if (i === 4 || i === 12) caisseClaire(t, 0.85);
      shaker(t, i % 2 ? 0.7 : 1);
      if (i % 4 === 2) for (const n of acc) guitare(t + Math.random() * 0.015, S.tonique + 12 + n, 0.55);
      if (i % 4 === 0) basse(t, r + [0, 7, 12, 7][i / 4], 0.3);
      if (melodie[i] !== null && hasard(0.6)) guitare(t, noteGamme(S, melodie[i], 1), 0.7);
      if (i === 10 && hasard(0.4)) tambourParlant(t, true, 0.6);
      break;
    }
    case "afrobeat": {
      if (i === 0 || i === 6 || i === 10) grosseCaisse(t);
      if (i === 4 || i === 12) caisseClaire(t);
      if (i === 9 || i === 15) caisseClaire(t, 0.25);
      charleston(t, 0.8, i % 4 === 2);
      if ([0, 3, 5, 8, 10, 13].includes(i)) basse(t, r + [0, 0, 3, 0, 5, 7][[0, 3, 5, 8, 10, 13].indexOf(i)], 0.2);
      if ((i === 3 || i === 7) && mesure % 2 === 1) cuivres(t, acc.map((n) => S.tonique + 12 + n), 0.22);
      if (i % 8 === 0) cuivres(t, acc.map((n) => S.tonique + n), 0.6, 0.35);   // l'orgue, doux
      if (melodie[i] !== null && mesure % 4 >= 2) guitare(t, noteGamme(S, melodie[i]), 0.6);
      if ([2, 7, 11].includes(i)) cloche(t, 0.6);
      break;
    }
    case "balafon": {
      if (i === 0 || i === 10) djembe(t, 0.6, 1);
      if ([3, 4, 7, 11, 12, 14].includes(i)) djembe(t, i % 2 ? 1.25 : 1, 0.75);
      shaker(t, 0.7);
      if (i === 8 || (finMesure && hasard(0.5))) tambourParlant(t, i % 2 === 0, 0.8);
      if (i % 8 === 0) basse(t, r, 0.4, 0.8);
      // le balafon joue la phrase et la double a l'octave
      if (melodie[i] !== null) { balafon(t, noteGamme(S, melodie[i])); if (hasard(0.3)) balafon(t + 0.06, noteGamme(S, melodie[i], 1), 0.5); }
      else if (i % 2 === 0 && hasard(0.5)) balafon(t, S.tonique + 12 + acc[0], 0.5);
      break;
    }
    case "rumba": {
      if (i % 4 === 0) grosseCaisse(t, 0.85);
      if (i === 4 || i === 12) caisseClaire(t, 0.7);
      if ([0, 3, 6, 10, 12].includes(i)) cloche(t, 0.8);
      charleston(t, 0.5);
      if (i % 2 === 0) basse(t, r + (i % 8 === 4 ? 7 : 0), 0.16);
      // deux guitares qui se repondent : arpeges rapides
      guitare(t, S.tonique + 12 + acc[(i * 2) % acc.length] + (i % 4 === 3 ? 12 : 0), 0.65);
      if (i % 2 === 1) guitare(t + 0.01, S.tonique + 24 + acc[(i + 1) % acc.length], 0.4);
      if (melodie[i] !== null && mesure % 8 >= 4) guitare(t, noteGamme(S, melodie[i], 1), 0.7);
      break;
    }
    // ---- les radios des autres villes (memes instruments, d'autres rythmes) et la kora de Soléra
    case "kora": {
      if (i === 0 || i === 8) djembe(t, 0.5, 1);
      shaker(t, 0.5);
      guitare(t, S.tonique + 12 + acc[i % acc.length] + (i % 8 >= 4 ? 12 : 0), 0.55);          // les arpeges de la kora
      if (i % 2 === 0) guitare(t + 0.01, S.tonique + 24 + acc[(i + 1) % acc.length], 0.35);
      if (melodie[i] !== null) guitare(t, noteGamme(S, melodie[i], 1), 0.7);
      if (i === 0) basse(t, r, 0.5, 0.7);
      break;
    }
    case "folk": case "givre": case "traineau": case "valse": {
      const vite = style === "traineau";
      const valse = style === "valse";
      if (valse ? [0, 5, 11].includes(i) : i % 8 === 0) grosseCaisse(t, 0.45);
      if (vite || valse ? i % 2 === 0 : i % 4 === 2) cloche(t, vite ? 0.5 : 0.3);               // les grelots
      if (valse ? [5, 11].includes(i) : vite && (i === 4 || i === 12)) shaker(t, 0.8);
      if (i % (valse ? 5 : 4) === 0 || (valse && i === 10)) for (const n of acc) guitare(t + Math.random() * 0.012, S.tonique + 12 + n, style === "givre" ? 0.3 : 0.5);
      if (i % 8 === 0) basse(t, r, style === "givre" ? 0.6 : 0.35, 0.7);
      if (melodie[i] !== null) (style === "givre" ? balafon : guitare)(t, noteGamme(S, melodie[i], 1), 0.6);
      break;
    }
    case "pont": case "the": case "koto": case "neon": {
      const neon = style === "neon";
      if (style === "koto" ? i === 0 || i === 10 : neon ? i % 4 === 0 : i === 0 || i === 8) grosseCaisse(t, neon ? 0.7 : 1.0);     // taiko du temple
      if (neon) { charleston(t, 0.6, i % 4 === 2); if (i % 4 === 2) synthe(t, S.tonique + 12 + acc[0], 0.12, 0.8); if (i % 8 === 0) basse(t, r, 0.3); }
      if (melodie[i] !== null) balafon(t, noteGamme(S, melodie[i], neon ? 0 : 1), neon ? 0.5 : 0.9);           // le koto : une corde pincee qui sonne
      if (!neon && i % 4 === 0) balafon(t + 0.015, S.tonique + 12 + acc[(i / 4) % acc.length], 0.45);
      if (style === "the" && i === 6) cloche(t, 0.3);
      break;
    }
    case "blues": case "route": case "jazz": case "surf": {
      const swing = style === "blues" || style === "jazz";
      if (style === "surf") { if (i % 4 === 0) grosseCaisse(t, 0.8); if (i === 4 || i === 12) caisseClaire(t, 0.8); charleston(t, 0.6); guitare(t, S.tonique + 12 + acc[i % acc.length] + (i % 2 ? 12 : 0), 0.65); if (i % 2 === 0) basse(t, r, 0.15); }
      else {
        if (i === 0 || i === 8 || (i === 10 && style === "route")) grosseCaisse(t, 0.8);
        if (i === 4 || i === 12) caisseClaire(t, style === "jazz" ? 0.3 : 0.7);
        charleston(t, swing ? 0.5 : 0.7, swing && i % 4 === 3);
        if (i % 4 === 0) basse(t, r + (style === "route" ? [0, 7, 12, 7][(i / 4) % 4] : [0, 4, 7, 10][(i / 4) % 4]), 0.3);          // basse qui marche
        if (i % 8 === 2 || (style === "route" && i % 4 === 2)) for (const n of acc) guitare(t, S.tonique + 12 + n, 0.4);
        if (melodie[i] !== null) (style === "jazz" ? synthe : guitare)(t, noteGamme(S, melodie[i], 1), style === "jazz" ? 0.25 : 0.7, 0.8);
      }
      break;
    }
    default:
  }
}

function boucle() {
  const S = STYLES[style];
  if (!S || !ctx) return;
  const duree = 60 / S.bpm / 4;
  while (prochaine < ctx.currentTime + 0.12) {
    // un leger « swing » sur les doubles croches paires : ca groove
    const swing = pas % 2 ? duree * 0.08 : 0;
    jouerPas(prochaine + swing, pas);
    prochaine += duree;
    pas++;
    if (pas >= 16) {
      pas = 0;
      mesure++;
      if (mesure % 8 === 0) nouvelleMelodie(S);
    }
  }
}

export function jouer(nouveau) {
  if (!demarrerAudio()) return false;
  arreter(false);
  style = nouveau;
  pas = 0;
  mesure = 0;
  nouvelleMelodie(STYLES[style]);
  prochaine = ctx.currentTime + 0.08;
  minuteur = setInterval(boucle, 25);
  return true;
}

export function arreter(tout = true) {
  clearInterval(minuteur);
  minuteur = null;
  if (tout) { style = null; choisi = false; }
}

export const enMarche = () => Boolean(minuteur);

// L'ambiance de l'Espace Cascade : la musique monte quand on approche (si l'on n'a pas choisi sa propre station).
export function ambiance(m, on) {
  if (on && !minuteur) { { const ks = Object.keys(STYLES); jouer(ks[Math.floor(Math.random() * ks.length)]); } volume(0.3); }
  else if (!on && minuteur && !choisi) arreter();
  void m;
}
// La musique d'un quartier (temple, patinoire, plage de surf...) : monte quand on approche, comme celle du maquis.
export function ambianceLieu(m, voulu, niveau) {
  if (choisi || !STYLES[voulu]) return;
  if (niveau > 0.03) { if (!minuteur || style !== voulu) jouer(voulu); volume(niveau); }
  else if (minuteur && style === voulu) arreter();
  void m;
}
export function volume(v) {
  volumeAmbiance = v;
  if (maitre && !choisi) maitre.gain.setTargetAtTime(0.22 * Math.max(0.05, v), ctx.currentTime, 0.3);
}

export function ouvrirRadio(m) {
  const corps = h("div", { class: "radio" });
  const dessiner = () => corps.replaceChildren(
    h("p", { texte: `Radio ${NV()} : ${profilActif().musique || "des rythmes d’Afrique de l’Ouest et centrale"}, composés en direct par votre appareil (chaque morceau est unique).` }),
    h("div", { class: "grille-lieux" }, ...Object.entries(STYLES).map(([k, s]) => h("button", {
      class: `b${style === k && minuteur ? " b-plein" : ""}`, type: "button", texte: `${style === k && minuteur ? "🔊 " : "▶ "}${s.nom}`,
      onclick: () => { choisi = true; jouer(k); if (maitre) maitre.gain.value = 0.22; dessiner(); },
    }))),
    h("p", { class: "rangee" }, h("button", { class: "b", type: "button", texte: "⏹ Couper la radio", onclick: () => { arreter(); dessiner(); } })));
  dessiner();
  m.ui.ouvrirPanneau(`🎶 Radio ${NV()}`, corps);
}
void volumeAmbiance;
