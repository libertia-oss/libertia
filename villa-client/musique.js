// La musique d'ambiance de la villa, fabriquee EN DIRECT par le navigateur (WebAudio) : aucun fichier a
// telecharger, aucun droit d'auteur. « chill » (lo-fi douce) dans la villa, « club » (house) au club de danse.
// Elle ne demarre que si le visiteur la demande (les navigateurs l'exigent) et reste discrete.

let ctx = null;
let maitre = null;
let actif = false;
let style = "chill";
let minuteur = null;
let prochaine = 0;
let pas = 0;
let bruit = null;

const NOTES = { A2: 110, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196, A3: 220, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, E5: 659.25 };
// Am7 - Dm7 - G7 - Cmaj7 : la grille classique du lo-fi
const ACCORDS = [["A3", "C4", "E4", "G4"], ["D3", "F3", "A3", "C4"], ["G3", "B3", "D4", "F4"], ["C3", "E3", "G3", "B3"]];
const BASSES = ["A2", "D3", "G3", "C3"];

function tampon() {
  if (bruit) return bruit;
  bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = bruit.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return bruit;
}

function note(freq, t, duree, volume, type = "triangle", filtre = 1800) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const f = ctx.createBiquadFilter();
  o.type = type;
  o.frequency.value = freq;
  f.type = "lowpass";
  f.frequency.value = filtre;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  o.connect(f).connect(g).connect(maitre);
  o.start(t);
  o.stop(t + duree + 0.05);
}

function grosseCaisse(t, volume) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(maitre);
  o.start(t);
  o.stop(t + 0.32);
}

function souffle(t, duree, volume, frequence, type = "highpass") {
  const s = ctx.createBufferSource();
  s.buffer = tampon();
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequence;
  const g = ctx.createGain();
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  s.connect(f).connect(g).connect(maitre);
  s.start(t, Math.random() * 0.5, duree + 0.05);
}

// Un pas = une double-croche. On programme toujours un peu d'avance (sans a-coup meme si la page rame).
function programmer() {
  const bpm = style === "club" ? 118 : 76;
  const duree = 60 / bpm / 4;
  while (prochaine < ctx.currentTime + 0.25) {
    const t = prochaine;
    const mesure = Math.floor(pas / 16) % 4;
    const p = pas % 16;
    if (style === "club") {
      if (p % 4 === 0) grosseCaisse(t, 0.55);
      if (p % 4 === 2) souffle(t, 0.05, 0.12, 7000);
      if (p === 4 || p === 12) souffle(t, 0.12, 0.16, 1800, "bandpass");
      if (p % 2 === 1) note(NOTES[BASSES[mesure]] / 2, t, duree * 0.9, 0.16, "sawtooth", 500);
      if (p === 2 || p === 10) for (const n of ACCORDS[mesure]) note(NOTES[n] * 2, t, duree * 1.6, 0.05, "square", 2400);
    } else {
      if (p === 0 || p === 10) grosseCaisse(t, 0.32);
      if (p === 8) souffle(t, 0.14, 0.1, 1500, "bandpass");
      if (p % 2 === 0) souffle(t, 0.03, 0.03, 8000);
      if (p === 0) for (const n of ACCORDS[mesure]) note(NOTES[n], t + Math.random() * 0.03, duree * 15, 0.045, "triangle", 1200);
      if (p === 0 || p === 7) note(NOTES[BASSES[mesure]] / 2, t, duree * 6, 0.12, "sine", 400);
      if (p === 6 || p === 14) { const n = ACCORDS[mesure][(pas / 2) % 4 | 0]; note(NOTES[n] * 2, t, duree * 3, 0.03, "sine", 2500); }
    }
    prochaine += duree;
    pas++;
  }
}

export function basculer(moteur, voulu) {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    maitre = ctx.createGain();
    maitre.gain.value = 0.35;
    maitre.connect(ctx.destination);
  }
  if (voulu && voulu !== style) { style = voulu; if (!actif) actif = false; else return true; }
  actif = !actif;
  if (actif) {
    ctx.resume();
    prochaine = ctx.currentTime + 0.05;
    minuteur = setInterval(programmer, 60);
    moteur?.ui.toast(style === "club" ? "🎧 Musique du club" : "🎵 Musique d’ambiance", "Touchez ♫ pour l’arrêter.");
  } else {
    clearInterval(minuteur);
  }
  return actif;
}

// Changement de piece : le club de danse passe en « club », le reste en « chill ».
export function piece(id) {
  const voulu = id === "danse" ? "club" : "chill";
  if (voulu !== style) { style = voulu; pas = 0; }
}
