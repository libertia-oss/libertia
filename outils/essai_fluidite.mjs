// Banc de fluidite reseau (sans navigateur). Un joueur simule (voiture, ou pieton qui demarre / s'arrete / tourne sans prevenir)
// envoie ses positions comme le vrai client (preparerEnvoi), elles montent au serveur, attendent le paquet groupe, redescendent
// vers l'autre joueur, avec delai et gigue. On compare ce que l'autre VOIT a la vraie place du joueur au meme instant.
// Usage : node outils/essai_fluidite.mjs   (affiche avant -> apres ; sort en erreur si ce n'est pas meilleur)
import { interpoler, recevoirPosition, preparerEnvoi } from "../villa-client/interpolation.js";

// ---- l'ANCIEN rejeu (villa-client/principal.js de main), recopie tel quel, avec l'ancien envoi (20/s, sans vitesse)
function recevoirAvant(j, x, z, r, a, y, t) {
  const T = j.tampon || (j.tampon = []);
  const der = T[T.length - 1];
  if (der) {
    const ecart = t - der.t;
    if (Math.hypot(x - der.x, z - der.z) > 12 + Math.min(ecart, 2500) * 0.09) T.length = 0;
    else if (ecart < 1500) j.ecart = j.ecart ? j.ecart * 0.8 + ecart * 0.2 : ecart;
    else der.t = t - (j.ecart || 100);
  }
  T.push({ t, x, z, r, y: y || 0 });
  if (T.length > 12) T.shift();
  j.cible.a = a;
  if (T.length === 1) Object.assign(j.cible, { x, z, r, y: y || 0 });
}
function interpolerAvant(j, maintenant) {
  const T = j.tampon;
  if (!T?.length) return;
  const veh = j.cible.a >= 21;
  const tR = maintenant - (veh ? Math.min(250, Math.max(45, (j.ecart || 60) * 1.1)) : Math.min(450, Math.max(100, (j.ecart || 100) * 1.8)));
  let p = T[T.length - 1];
  if (tR <= T[0].t) p = T[0];
  else if (tR < p.t) {
    let i = T.length - 2;
    while (i > 0 && T[i].t > tR) i--;
    const a = T[i], b = T[i + 1];
    const u = (tR - a.t) / Math.max(1, b.t - a.t);
    Object.assign(j.cible, { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, r: b.r, y: a.y + (b.y - a.y) * u });
    return;
  }
  const q = T[T.length - 2];
  if (q && p.t > q.t && maintenant - p.t < 1000 && tR > p.t) {
    const u = Math.min(veh ? 220 : 150, tR - p.t) / Math.max(30, p.t - q.t);
    Object.assign(j.cible, { x: p.x + (p.x - q.x) * u, z: p.z + (p.z - q.z) * u, r: p.r, y: p.y });
    return;
  }
  Object.assign(j.cible, { x: p.x, z: p.z, r: p.r, y: p.y });
}
function envoiAvant(e, x, z, r, a, y, maintenant) {
  const d = e.d || (e.d = { x: 0, z: 0, t: -1e9 });
  const bouge = Math.abs(x - d.x) > 0.02 || Math.abs(z - d.z) > 0.02;
  if (!bouge || maintenant - d.t < 50) return null;
  e.d = { x, z, t: maintenant };
  return { x, z, r, a, y };
}

// ---- les trajets (position exacte a chaque milliseconde)
function trajet(duree, vitesseA) {
  const pts = [];
  let x = 0, z = 0;
  for (let ms = 0; ms <= duree; ms++) {
    const { v, cap } = vitesseA(ms);
    x += Math.sin(cap) * v * 0.001; z += Math.cos(cap) * v * 0.001;
    pts[ms] = { x, z, r: cap, v };
  }
  return pts;
}
// voiture : slalom, freinage jusqu'a l'arret, depart (pointe ~25 m/s)
const voiture = (ms) => {
  const s = ms / 1000;
  const cap = 0.9 * Math.sin(s * 0.5) + 0.35 * Math.sin(s * 1.3);
  const v = s < 6 ? 25 * (1 - Math.exp(-s / 1.5)) : s < 9 ? Math.max(0, 25 * (1 - (s - 6) / 2)) : s < 11 ? 0 : 25 * (1 - Math.exp(-(s - 11) / 1.5));
  return { v, cap };
};
// pieton au clavier : marche / court / s'arrete net / change de direction d'un coup, toutes les 0,4 a 1,6 s
function pieton() {
  let g = 99;
  const h = () => ((g = (g * 1103515245 + 12345) % 2147483648) / 2147483648);
  const plan = [];
  for (let t = 0; t < 20000;) { const d = 400 + h() * 1200; plan.push({ t, d, v: h() < 0.25 ? 0 : h() < 0.5 ? 6 : 3.9, cap: h() * Math.PI * 2 }); t += d; }
  let vCour = 0;
  let k = 0;
  return (ms) => {
    while (k + 1 < plan.length && plan[k + 1].t <= ms) k++;
    vCour += (plan[k].v - vCour) * 0.03;     // ~30 ms pour atteindre l'allure (comme les controles)
    return { v: vCour, cap: plan[k].cap };
  };
}

let graine = 7;
const hasard = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);

function essai(nom, { avant, mobile, a, monte, descend, gigue }) {
  graine = 7;
  const DUREE = 16000;
  const vrai = trajet(DUREE + 10, mobile());
  const j = { cible: { x: 0, z: 0, r: 0, a: 0, y: 0 } };
  const rttMoi = 2 * descend + gigue;        // ce que chaque client mesure avec ses pings
  const rttLui = 2 * monte + gigue;
  // 1. l'emetteur (60 images/s, son horloge decalee de 987 654 ms)
  const auServeur = [];
  const e = {};
  for (let t = 0; t < DUREE; t += 16) {
    const p = vrai[t];
    const m = avant ? envoiAvant(e, p.x, p.z, p.r, a, 0, t) : preparerEnvoi(e, p.x, p.z, p.r, a, 0, t + 987654, rttLui);
    if (m) auServeur.push({ m, t, arrive: t + monte + -Math.log(1 - hasard()) * gigue / 2 });
  }
  auServeur.sort((u, v) => u.arrive - v.arrive);
  // 2. le serveur : paquet groupe (avant : 50 ms ; apres : 50 a pied, 33 au volant, 8 pour un demarrage / arret / virage)
  const versLui = [];
  let prevu = null;
  let dernierPaquet = -1e9;
  let vPrec = { vx: 0, vz: 0 };
  let attente = [];
  const vider = (quand) => { for (const x of attente) versLui.push({ ...x, arrive: quand + descend + -Math.log(1 - hasard()) * gigue / 2 }); attente = []; dernierPaquet = quand; prevu = null; };
  for (const x of auServeur) {
    if (prevu !== null && prevu <= x.arrive) vider(prevu);
    attente.push(x);
    let delai = avant ? 50 : a >= 21 ? 33 : 50;
    if (!avant) {
      const brusque = Math.hypot(x.m.vx - vPrec.vx, x.m.vz - vPrec.vz) > Math.max(0.6, 0.12 * Math.hypot(x.m.vx, x.m.vz));
      vPrec = x.m;
      if (brusque) delai = 8;
      delai = Math.max(delai, 16 - (x.arrive - dernierPaquet));
    }
    const quand = x.arrive + delai;
    if (prevu === null || prevu > quand + 5) prevu = quand;
  }
  if (prevu !== null) vider(prevu);
  versLui.sort((u, v) => u.arrive - v.arrive);
  // 3. le receveur (60 images/s)
  let k = 0;
  const err = [];
  const retards = [];
  let cassures = 0;
  let prec = null;
  for (let t = 500; t < DUREE; t += 16) {
    while (k < versLui.length && versLui[k].arrive <= t) {
      const { m, arrive } = versLui[k++];
      if (avant) recevoirAvant(j, m.x, m.z, m.r, a, 0, arrive);
      else recevoirPosition(j, m.x, m.z, m.r, a, 0, arrive, m.s, m.vx, m.vz, m.p);
    }
    if (!j.tampon) continue;
    if (avant) interpolerAvant(j, t); else interpoler(j, t, rttMoi, 0.016);
    const p = vrai[t];
    const ecart = Math.hypot(j.cible.x - p.x, j.cible.z - p.z);
    err.push(ecart);
    if (p.v > 1) retards.push((ecart / p.v) * 1000);
    if (prec) {
      const vObs = Math.hypot(j.cible.x - prec.x, j.cible.z - prec.z) / 0.016;
      const vVrai = Math.hypot(p.x - vrai[t - 16].x, p.z - vrai[t - 16].z) / 0.016;
      if (Math.abs(vObs - vVrai) > (a >= 21 ? 12 : 4)) cassures++;     // un a-coup visible
    }
    prec = { x: j.cible.x, z: j.cible.z };
  }
  err.sort((u, v) => u - v);
  retards.sort((u, v) => u - v);
  const moy = err.reduce((s, x) => s + x, 0) / err.length;
  const p95 = err[Math.floor(err.length * 0.95)];
  const retard = retards[Math.floor(retards.length / 2)];
  console.log(`${nom.padEnd(8)} decalage moyen ${moy.toFixed(2)} m, p95 ${p95.toFixed(2)} m, retard percu ~${Math.round(retard)} ms, a-coups ${cassures}`);
  return { moy, p95, cassures, retard };
}

let ko = 0;
const reseaux = [["bon reseau (fibre/wifi : 25 ms, gigue 8)", 25, 25, 8], ["4G (50 ms, gigue 20)", 50, 50, 20], ["reseau mediocre (90 ms, gigue 50)", 90, 90, 50]];
for (const [quoi, mobile, a] of [["VOITURE", () => voiture, 25], ["PIETON", pieton, 1]]) {
  for (const [titre, monte, descend, gigue] of reseaux) {
    console.log(`\n== ${quoi} - ${titre}`);
    const av = essai("AVANT", { avant: true, mobile, a, monte, descend, gigue });
    const ap = essai("APRES", { avant: false, mobile, a, monte, descend, gigue });
    if (!(ap.moy < av.moy)) { ko++; console.log("❌ pas meilleur en moyenne"); }
    if (ap.cassures > av.cassures * 1.2 + 10) { ko++; console.log("❌ plus d'a-coups"); }
  }
}
console.log(ko ? `\n${ko} echec(s)` : "\n✅ meilleur partout");
process.exit(ko ? 1 : 0);
