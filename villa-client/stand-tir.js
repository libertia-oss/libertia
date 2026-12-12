// Le stand / hangar de tir (cote navigateur) : une galerie de tir en 2D (canvas) ou l'on vise avec la souris, le doigt ou les fleches du
// clavier et tire d'un clic, d'un toucher ou de la barre d'espace. Le serveur decide de tout (villa-serveur/ville-stand.js) : il tire la
// graine, recalcule chaque coup et paie ; ici on dessine les cibles (memes formules que lib/jeux/stand-tir.js) et on envoie les coups.
// Tout public : des cibles de carton, des disques, des assiettes d'argile. Charge a la demande par pays-ui.js.
import * as Vie from "../lib/jeux/vie.js";
import * as S from "../lib/jeux/stand-tir.js";
import { h } from "./interface.js";

const f = Vie.francs;
let vv = null;
let etat = null;
let redessiner = null;
let seance = null;                   // { stand, graine, t0 (performance.now), cibles, touches:Set, score, coups, canvas, ctx, vise:{u,v}, flashs:[], minuteur, raf }
const envoyer = (action, extra = {}) => vv.m.reseau.envoyer({ t: "vie", action, ...extra });

export function brancher(vieVille) { vv = vieVille; }

export function recevoir(msg) {
  if (!vv) return;
  switch (msg.type) {
    case "etat": etat = msg; redessiner?.(); break;
    case "depart": demarrer(msg); break;
    case "coup": if (seance) { seance.score = msg.score; seance.coups = msg.coups; if (msg.cible >= 0) seance.touches.add(msg.cible); seance.flashs.push({ ...seance.derniere, points: msg.points, t: performance.now() }); majInfo(); } break;
    case "fin": terminer(msg); break;
    case "abandon": fermer(); break;
    default:
  }
}

export function ouvrirStand() {
  etat = null;
  const corps = h("div", { class: "comptoir stand-tir" });
  const maj = () => {
    try {
      if (!etat) { corps.replaceChildren(h("p", { class: "note", texte: "Un instant…" })); return; }
      if (!etat.stands.length) { corps.replaceChildren(h("p", { class: "note", texte: "Pas de stand ici." })); return; }
      corps.replaceChildren(h("p", { class: "note", texte: `Votre argent : ${f(etat.argent)}. Visez avec la souris, le doigt ou les flèches ; tirez d’un clic, d’un toucher ou de la barre d’espace. Des cibles de carton, des disques et des assiettes : aucune cible humaine. Primes selon le score, limitées par jour.` }),
        ...etat.stands.map((s) => {
          const trop = etat.argent < s.prix;
          return h("div", { class: "piste" },
            h("h3", { texte: `${s.emoji} ${s.nom}` }),
            h("p", { class: "note", texte: `${s.arme} · ${s.cibles} cibles · score maximal ${s.scoreMax}${s.moi !== null ? ` · votre meilleur : ${s.moi}` : ""}` }),
            h("ol", { class: "classement" }, ...(s.records.length ? s.records.map((r) => h("li", { texte: `${r.nom} — ${r.score}` })) : [h("li", { texte: "Aucun score : soyez le premier !" })])),
            h("button", { class: "b b-plein", type: "button", texte: `Tirer (${f(s.prix)})`, disabled: !s.present || trop || etat.enCours ? true : undefined, onclick: () => { envoyer("tir-partir", { stand: s.id }); } }),
            s.present ? null : h("p", { class: "alerte", texte: "Entrez dans le stand pour tirer." }));
        }));
      if (!corps.contains(document.activeElement)) corps.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
    } catch (e) { console.error("stand", e); }
  };
  redessiner = maj;
  maj();
  vv.m.ui.ouvrirPanneau("🎯 Stand de tir", corps, { onFermer: () => { if (redessiner === maj) redessiner = null; if (seance) abandonner(); } });
  envoyer("tir-etat");
}

// ---------------------------------------------------------------- la seance
const L = 640; const H = 360;
let info = null;
function demarrer(msg) {
  const stand = S.STANDS[msg.stand];
  const canvas = h("canvas", { width: String(L), height: String(H), tabindex: "0", role: "img", "aria-label": `Galerie de tir : ${stand.nom}` });
  info = h("p", { class: "note", role: "status", "aria-live": "polite", texte: "Préparez-vous…" });
  const corps = h("div", { class: "comptoir stand-tir" }, info, canvas, h("button", { class: "b", type: "button", texte: "Quitter la séance", onclick: () => { abandonner(); vv.m.ui.fermerPanneau(); } }));
  seance = { stand, graine: msg.graine, t0: performance.now() + msg.depart, cibles: S.toutesLesCibles(stand, msg.graine), touches: new Set(), score: 0, coups: 0, coupsMax: msg.coupsMax, canvas, ctx: canvas.getContext("2d"), vise: { u: 0, v: 0.5 }, flashs: [], derniere: null, fini: false };
  vv.m.ui.ouvrirPanneau(`${stand.emoji} ${stand.nom}`, corps, { onFermer: () => { if (seance && !seance.fini) abandonner(); } });
  const pos = (e) => { const r = canvas.getBoundingClientRect(); seance.vise = { u: ((e.clientX - r.left) / r.width) * 2 - 1, v: 1 - (e.clientY - r.top) / r.height }; };
  canvas.addEventListener("pointermove", pos);
  canvas.addEventListener("pointerdown", (e) => { pos(e); tirer(); });
  canvas.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, 0.04], ArrowDown: [0, -0.04] }[e.key];
    if (k) { seance.vise.u = Math.max(-1, Math.min(1, seance.vise.u + k[0])); seance.vise.v = Math.max(0, Math.min(1, seance.vise.v + k[1])); e.preventDefault(); }
    else if (e.key === " " || e.key === "Enter") { tirer(); e.preventDefault(); }
  });
  canvas.focus({ preventScroll: true });
  const boucle = () => { if (!seance) return; dessiner(); const t = performance.now() - seance.t0; if (t > S.dureeTotale(seance.stand) - 200 && !seance.fini) { seance.fini = true; envoyer("tir-fin"); } seance.raf = requestAnimationFrame(boucle); };
  seance.raf = requestAnimationFrame(boucle);
  majInfo();
}
function majInfo() { if (seance && info) info.textContent = `Score ${seance.score} · coups ${seance.coups}/${seance.coupsMax} · cibles touchées ${seance.touches.size}/${seance.stand.cibles}`; }
function tirer() {
  if (!seance || seance.fini) return;
  const t = performance.now() - seance.t0;
  if (t < 0 || seance.coups >= seance.coupsMax) return;
  if (performance.now() - (seance.dernierTir || 0) < seance.stand.cadenceMs) return;
  seance.dernierTir = performance.now();
  seance.derniere = { u: seance.vise.u, v: seance.vise.v };
  seance.flashs.push({ ...seance.derniere, points: -1, t: performance.now() });
  envoyer("tir-coup", { t: Math.round(t), u: Math.round(seance.vise.u * 1000) / 1000, v: Math.round(seance.vise.v * 1000) / 1000 });
}
const X = (u) => ((u + 1) / 2) * L;
const Y = (v) => (1 - v) * H;
function dessiner() {
  const s = seance; const g = s.ctx; const t = performance.now() - s.t0;
  g.fillStyle = s.stand.fond; g.fillRect(0, 0, L, H);
  g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(0, Y(0.08), L, H - Y(0.08));                    // le sol
  if (t < 0) { g.fillStyle = "#1F2937"; g.font = "700 40px sans-serif"; g.textAlign = "center"; g.fillText(`${Math.ceil(-t / 1000)}`, L / 2, H / 2); }
  s.cibles.forEach((c, i) => {
    const p = S.position(c, t);
    if (!p || s.touches.has(i)) return;
    const x = X(p.x); const y = Y(p.y); const r = c.r * (L / 2);
    g.beginPath();
    if (c.forme === "ronde") { for (const [k, col] of [[1, "#F8FAFC"], [0.7, "#111827"], [0.4, "#2563EB"], [0.16, "#DC2626"]]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); } }
    else if (c.forme === "rabat") { g.fillStyle = "#111827"; g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = "#F8FAFC"; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r * 0.55, 0, 7); g.stroke(); }
    else if (c.forme === "assiette") { g.fillStyle = "#EA580C"; g.beginPath(); g.ellipse(x, y, r, r * 0.45, 0, 0, 7); g.fill(); }
    else if (c.forme === "carton") { g.fillStyle = "#D6B98C"; g.fillRect(x - r, y - r, r * 2, r * 2); g.strokeStyle = "#7C5A2B"; g.lineWidth = 2; g.strokeRect(x - r, y - r, r * 2, r * 2); g.fillStyle = "#B91C1C"; g.beginPath(); g.arc(x, y, r * 0.4, 0, 7); g.fill(); }
    else { g.fillStyle = "#B8895A"; g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = "#F4F1E4"; g.beginPath(); g.arc(x, y, r * 0.45, 0, 7); g.fill(); }       // disque de carton
  });
  for (const fl of s.flashs) { const age = performance.now() - fl.t; if (age > 700) continue; g.fillStyle = fl.points > 0 ? "rgba(34,197,94,0.9)" : fl.points === 0 ? "rgba(107,114,128,0.8)" : "rgba(250,204,21,0.9)"; g.beginPath(); g.arc(X(fl.u), Y(fl.v), 5 + age / 80, 0, 7); g.fill(); if (fl.points > 0) { g.fillStyle = "#14532D"; g.font = "800 20px sans-serif"; g.textAlign = "center"; g.fillText(`+${fl.points}`, X(fl.u), Y(fl.v) - 14 - age / 25); } }
  s.flashs = s.flashs.filter((fl) => performance.now() - fl.t < 700);
  g.strokeStyle = "#111827"; g.lineWidth = 2; const cx = X(s.vise.u); const cy = Y(s.vise.v);
  g.beginPath(); g.arc(cx, cy, 14, 0, 7); g.moveTo(cx - 22, cy); g.lineTo(cx - 6, cy); g.moveTo(cx + 6, cy); g.lineTo(cx + 22, cy); g.moveTo(cx, cy - 22); g.lineTo(cx, cy - 6); g.moveTo(cx, cy + 6); g.lineTo(cx, cy + 22); g.stroke();
}
function abandonner() { if (!seance) return; envoyer("tir-fin"); fermer(); }
function fermer() { if (!seance) return; cancelAnimationFrame(seance.raf); seance = null; info = null; }
function terminer(msg) {
  fermer();
  vv.m.ui.fermerPanneau?.();
  vv.m.ui.banniere(`🎯 ${msg.nom} : ${msg.score}/${msg.max}`, msg.prime ? `Prime : ${f(msg.prime)}.` : "Pas de prime cette fois : visez le centre des cibles !", { dore: msg.score >= msg.max * 0.95, duree: 8000 });
}
