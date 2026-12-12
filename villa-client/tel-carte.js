// L'appli Carte · GPS du telephone : la carte de la ville (qu'on deplace et qu'on zoome), la recherche d'un lieu, la
// destination avec la distance, le temps estime et la fleche qui dit « tout droit », « a gauche »... en direct.
// Le repere pose ici est celui de la grande carte : il s'affiche aussi dans le monde (colonne) et sur le radar.
import { endroitActuel } from "./lieux-ville.js";
import { nomVilleActive as NV } from "./ville-active.js";
import * as V from "../lib/jeux/ville.js";
import { h } from "./interface.js";
import { versTel, capTel, suivreVue } from "./repere-carte.js";
import { fondVille, lieuxCarte, lieuxPays, paysCarteActif, solCarte, poserFondPaysTel, cheminRepere, ICONES, SERVICES, PX, X0, Z0 } from "./carte-ville.js";
import { TEXTE, police, POLICE_EMOJI } from "./style-carte.js";

const MARCHE = 4.5;       // metres par seconde, a pied
const VOITURE = 14;       // en voiture ou en taxi

const temps = (d, v) => { const s = d / v; return s < 50 ? "moins d’une minute" : `environ ${Math.max(1, Math.round(s / 60))} min`; };

export function appCarte(os, corps) {
  const m = os.m;
  const vv = m.vieVille;
  const c = m.controles;
  const enVille = () => V.dansZone(c.pos.x, c.pos.z);
  const lieux = [...lieuxCarte(vv), ...lieuxPays()];                 // (pays) les lieux de la ville neuve aussi : cherchables, cliquables
  const zMin = paysCarteActif() ? 0.08 : 0.5;
  const moi = () => V.versLocal(c.pos.x, c.pos.z);
  const vue = { x: enVille() ? moi().x : 187, z: enVille() ? moi().z : 227, s: 1.0, suivre: true };
  let choisi = vv?.repere ? (lieux.find((l) => l.id === vv.repere.id) || { id: "point", nom: vv.repere.nom, x: vv.repere.x, z: vv.repere.z }) : null;
  let actif = true;

  const canvas = h("canvas", { class: "gps-carte", "aria-label": `Carte de ${endroitActuel(vv, NV())}`, tabindex: "0" });
  const recherche = h("input", { class: "champ gps-recherche", type: "search", placeholder: "🔎 Où allez-vous ?", "aria-label": "Rechercher un lieu", autocomplete: "off", oninput: () => dessinerListe() });
  const liste = h("ul", { class: "gps-liste", hidden: true });
  const fleche = h("div", { class: "gps-fleche", "aria-hidden": "true", texte: "⬆" });
  const titre = h("b", { class: "gps-titre" });
  const detail = h("small", { class: "gps-detail" });
  const consigne = h("span", { class: "gps-consigne" });
  const actions = h("div", { class: "rangee gps-actions" });
  const carte = h("div", { class: "gps-carte-boite" }, canvas,
    h("div", { class: "gps-zoom" },
      h("button", { class: "b b-rond", type: "button", "aria-label": "Zoom avant", texte: "＋", onclick: () => { vue.s = Math.min(4, vue.s * 1.3); } }),
      h("button", { class: "b b-rond", type: "button", "aria-label": "Zoom arrière", texte: "－", onclick: () => { vue.s = Math.max(zMin, vue.s / 1.3); } }),
      h("button", { class: "b b-rond", type: "button", "aria-label": "Me recentrer", texte: "◎", onclick: () => { vue.suivre = true; } })));
  const fiche = h("div", { class: "gps-fiche" }, fleche, h("div", { class: "gps-texte" }, titre, detail, consigne), actions);
  corps.classList.add("gps-corps");
  corps.replaceChildren(h("div", { class: "gps-haut" }, recherche, liste), carte, fiche);

  const poser = (l) => {
    // (dans la ville neuve, le repere est pose sur le lieu equivalent : la fiche suit le repere reellement pose)
    const r = vv?.poserRepere(l.x, l.z, l.nom, l.id);
    choisi = r ? { ...l, x: r.x, z: r.z, nom: r.nom } : l;
    liste.hidden = true;
    recherche.value = "";
    maj();
  };
  const effacer = () => { choisi = null; vv?.effacerRepere(); maj(); };
  function dessinerListe() {
    const q = recherche.value.trim().toLowerCase();
    if (!q) { liste.hidden = true; return; }
    const trouves = lieux.filter((l) => l.nom.toLowerCase().includes(q) || (SERVICES[l.id] || "").toLowerCase().includes(q)).slice(0, 7);
    liste.hidden = false;
    liste.replaceChildren(...(trouves.length ? trouves.map((l) => h("li", {}, h("button", { type: "button", class: "gps-resultat", onclick: () => { vue.x = l.x; vue.z = l.z; vue.suivre = false; poser(l); } }, `${ICONES[l.id] || l.lieu?.emoji || "📍"} ${l.nom}`, h("small", { texte: enVille() ? ` · ${Math.round(Math.hypot(l.x - moi().x, l.z - moi().z))} m` : "" })))) : [h("li", { class: "note", texte: "Aucun lieu de ce nom." })]));
  }

  // la fiche du bas : destination, distance, temps, fleche
  const maj = () => {
    if (!enVille()) {
      fleche.textContent = "🏡";
      fleche.style.transform = "";
      titre.textContent = "Vous êtes à la villa de Libertia";
      detail.textContent = `La navette vous emmène à ${NV()}.`;
      consigne.textContent = "";
      actions.replaceChildren(h("button", { class: "b b-plein", type: "button", texte: `🚌 Navette pour ${NV()}`, onclick: () => vv?.allerEnVille() }));
      return;
    }
    if (!choisi) {
      fleche.textContent = "📍";
      fleche.style.transform = "";
      titre.textContent = "Aucune destination";
      detail.textContent = "Cherchez un lieu ou touchez la carte pour poser un repère.";
      consigne.textContent = "";
      actions.replaceChildren(vv?.maVoitureGaree?.() ? h("button", { class: "b", type: "button", texte: "🚗 Ma voiture", onclick: () => { const g = vv.maVoitureGaree(); const l = V.versLocal(g.x, g.z); poser({ id: "point", nom: "Ma voiture", x: l.x, z: l.z }); } }) : "");
      return;
    }
    const p = moi();
    const dx = choisi.x - p.x;
    const dz = choisi.z - p.z;
    const d = Math.hypot(dx, dz);
    // le cap : positif = a gauche (on avance vers (sin rot, cos rot) ; la carte a le sud en bas)
    let rel = Math.atan2(dx, dz) - c.rot;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    fleche.textContent = d < 8 ? "✅" : "⬆";
    fleche.style.transform = d < 8 ? "" : `rotate(${-rel}rad)`;
    titre.textContent = `${ICONES[choisi.id] || choisi.lieu?.emoji || "📍"} ${choisi.nom}`;
    detail.textContent = d < 8 ? "Vous êtes arrivé." : `${d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`} · à pied ${temps(d, MARCHE)} · en voiture ${temps(d, VOITURE)}`;
    consigne.textContent = d < 8 ? "" : Math.abs(rel) < 0.35 ? "Tout droit" : Math.abs(rel) > 2.6 ? "Faites demi-tour" : rel > 0 ? (rel > 1.2 ? "Tournez à gauche" : "Légèrement à gauche") : (rel < -1.2 ? "Tournez à droite" : "Légèrement à droite");
    if (!actions.dataset.pour || actions.dataset.pour !== choisi.id) {
      actions.dataset.pour = choisi.id;
      actions.replaceChildren(
        choisi.id !== "villa" && !choisi.pays ? h("button", { class: "b b-plein", type: "button", texte: "🚕 Taxi", onclick: () => { os.fermerTout(); vv.taxiVers(choisi.id === "point" ? undefined : choisi.id); } }) : h("button", { class: "b b-plein", type: "button", texte: "🚌 Rentrer à la villa", onclick: () => vv.retourVilla() }),
        h("button", { class: "b", type: "button", texte: "✕ Annuler", onclick: () => { actions.dataset.pour = ""; effacer(); } }));
    }
  };
  maj();
  const minuteur = setInterval(maj, 400);

  // ------------------------------------------------ le dessin
  const ctx = canvas.getContext("2d");
  const dessiner = () => {
    if (!actif) return;
    requestAnimationFrame(dessiner);
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    if (vue.suivre && enVille()) suivreVue(vue, moi(), Math.min(W, H));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = solCarte();
    ctx.fillRect(0, 0, W, H);
    const s = vue.s;
    const P = (lx, lz) => versTel(lx, lz, vue, W, H, s);
    ctx.save(); ctx.translate(W / 2 - vue.x * s, H / 2 - vue.z * s);
    poserFondPaysTel(ctx, { x0: vue.x - W / 2 / s, z0: vue.z - H / 2 / s, x1: vue.x + W / 2 / s, z1: vue.z + H / 2 / s }, s, dpr);
    ctx.restore();
    ctx.save();
    ctx.translate(W / 2 + (X0 - vue.x) * s, H / 2 + (Z0 - vue.z) * s);
    ctx.scale(s / PX, s / PX);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(fondVille(), 0, 0);
    ctx.restore();
    ctx.textAlign = "center";
    for (const l of lieux) {
      const [x, z] = P(l.cx, l.cz);
      if (x < -30 || z < -30 || x > W + 30 || z > H + 30) continue;
      const choix = choisi?.id === l.id;
      ctx.font = `${choix ? TEXTE.iconeChoisie : TEXTE.icone}px ${POLICE_EMOJI}`;
      ctx.fillStyle = TEXTE.couleur;
      ctx.fillText(ICONES[l.id] || l.lieu?.emoji || "📍", x, z + TEXTE.decalIcone);
      if (s > 1.4 || choix) {
        ctx.font = police(TEXTE.lieu);
        ctx.lineWidth = TEXTE.contourLargeur; ctx.strokeStyle = TEXTE.contour;
        const nom = l.nom.replace("Espace ", "").replace(` de ${NV()}`, "");
        ctx.strokeText(nom, x, z + TEXTE.lieu.decal); ctx.fillStyle = TEXTE.couleur; ctx.fillText(nom, x, z + TEXTE.lieu.decal);
      }
    }
    for (const j of m.joueurs.values()) {
      if (!j.cible) continue;
      const l = V.versLocal(j.cible.x, j.cible.z);
      const [x, z] = P(l.x, l.z);
      ctx.fillStyle = j.couleur || "#8FCBFF"; ctx.beginPath(); ctx.arc(x, z, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
    }
    for (const g of vv?.garees?.values() || []) {
      if (g.proprio !== m.moi.id) continue;
      const l = V.versLocal(g.x, g.z);
      const [x, z] = P(l.x, l.z);
      ctx.font = "16px system-ui, sans-serif"; ctx.fillText(g.verrou ? "🔒" : "🚗", x, z + 6);
    }
    if (vv?.repere) {
      const [x, z] = P(vv.repere.x, vv.repere.z);
      if (enVille()) {
        const p = moi(); const [mx, mz] = P(p.x, p.z);
        const tr = cheminRepere(p, vv.repere);               // (ville neuve) le trajet suit les routes, sinon ligne droite
        ctx.strokeStyle = "rgba(255,210,74,0.95)"; ctx.setLineDash([8, 6]); ctx.lineWidth = 2.5; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(mx, mz);
        if (tr && tr.length > 1) for (const [lx, lz] of tr) { const [tx, tz] = P(lx, lz); ctx.lineTo(tx, tz); } else ctx.lineTo(x, z);
        ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.fillStyle = "#E11D48"; ctx.beginPath(); ctx.arc(x, z - 12, 9, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 5, z - 7); ctx.lineTo(x + 5, z - 7); ctx.lineTo(x, z); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, z - 12, 3.4, 0, 7); ctx.fill();
    }
    if (enVille()) {
      const p = moi();
      const [x, z] = P(p.x, p.z);
      ctx.save(); ctx.translate(x, z); ctx.rotate(capTel(c.rot));
      ctx.fillStyle = "#2D9CF6"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(-7, 8); ctx.lineTo(0, 3); ctx.lineTo(7, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else {
      ctx.font = "600 12px system-ui, sans-serif"; ctx.fillStyle = "#fff";
      ctx.fillText("Vous êtes à la villa de Libertia.", W / 2, 20);
    }
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(10, H - 16, 100 * s, 3);
    ctx.font = "600 10px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.fillText("100 m", 10, H - 22); ctx.textAlign = "center";
  };
  requestAnimationFrame(dessiner);

  // ------------------------------------------------ toucher, souris, clavier
  const pts = new Map();
  let depart = null;
  let pince = 0;
  const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, W: r.width, H: r.height }; };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = local(e);
    pts.set(e.pointerId, p);
    depart = { x: p.x, y: p.y, bouge: false };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pince = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener("pointermove", (e) => {
    const avant = pts.get(e.pointerId);
    if (!avant) return;
    const p = local(e);
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pince) vue.s = Math.min(4, Math.max(zMin, vue.s * (d / pince)));
      pince = d;
      if (depart) depart.bouge = true;
      return;
    }
    if (depart && Math.hypot(p.x - depart.x, p.y - depart.y) > 6) { depart.bouge = true; vue.suivre = false; }
    if (depart?.bouge) { vue.x -= (p.x - avant.x) / vue.s; vue.z -= (p.y - avant.y) / vue.s; }
  });
  const fin = (e) => {
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!p || !depart || depart.bouge || pts.size) { if (!pts.size) depart = null; return; }
    const q = { x: vue.x + (p.x - p.W / 2) / vue.s, z: vue.z + (p.y - p.H / 2) / vue.s };
    let meilleur = null;
    let dm = 22 / vue.s;
    for (const l of lieux) {
      const d = Math.hypot(l.cx - q.x, l.cz - q.z);
      if (d < dm || (l.lieu && q.x >= l.lieu.x0 && q.x <= l.lieu.x1 && q.z >= l.lieu.z0 && q.z <= l.lieu.z1)) { dm = Math.min(dm, d); meilleur = l; }
    }
    actions.dataset.pour = "";
    poser(meilleur || { id: "point", nom: "Point choisi", x: q.x, z: q.z });
    depart = null;
  };
  canvas.addEventListener("pointerup", fin);
  canvas.addEventListener("pointercancel", fin);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); vue.s = Math.min(4, Math.max(zMin, vue.s * (e.deltaY < 0 ? 1.12 : 0.89))); }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    const pas = 40 / vue.s;
    if (e.key === "ArrowLeft") vue.x -= pas; else if (e.key === "ArrowRight") vue.x += pas; else if (e.key === "ArrowUp") vue.z -= pas; else if (e.key === "ArrowDown") vue.z += pas;
    else if (e.key === "+" || e.key === "=") vue.s = Math.min(4, vue.s * 1.2); else if (e.key === "-") vue.s = Math.max(zMin, vue.s / 1.2);
    else if (e.key === "c" || e.key === "C") vue.suivre = true; else return;
    if (e.key.startsWith("Arrow")) vue.suivre = false;
    e.preventDefault();
  });
  return () => { actif = false; clearInterval(minuteur); };
}
