// Les COURSES de quad et de moto des pays (cote navigateur) : panneau des pistes (classements), compte a rebours, anneaux a traverser,
// chrono et tours, arrivee et primes. Le serveur decide de tout (villa-serveur/ville-courses.js, lib/jeux/courses-pays.js) : ici on
// demande, on montre, et on annonce au serveur les points traverses (il verifie la position, l'ordre et le temps). Charge a la demande
// par pays-ui.js. Que de vrais boutons (clavier, tactile, manette). Les anneaux sont des objets lumineux du moteur graphique.
import { Group, Mesh, TorusGeometry } from "three";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as C from "../lib/jeux/courses-pays.js";
import { lumineux } from "./graphisme.js";
import { h } from "./interface.js";

const f = Vie.francs;
let vv = null;
let etat = null;                     // le dernier « course » etat
let redessiner = null;
let course = null;                   // la course en cours : { piste, points, tours, t0, prochain, tour, anneaux, hud, minuteur }
const envoyer = (action, extra = {}) => vv.m.reseau.envoyer({ t: "vie", action, ...extra });

export function brancher(vieVille) { vv = vieVille; }

export function recevoir(msg) {
  if (!vv) return;
  switch (msg.type) {
    case "etat": etat = msg; redessiner?.(); break;
    case "depart": demarrer(msg); break;
    case "point": if (course) { course.prochain = msg.prochain; surligner(); } break;
    case "tour": if (course) { course.tour = msg.tour; course.prochain = 1; surligner(); vv.m.ui.toast(`🏁 Tour ${msg.tour}/${msg.tours}`, C.formatTemps(msg.ms), 2200); } break;
    case "arrivee": arrivee(msg); break;
    case "annulee": fin(); vv.m.ui.toast("🚫 Course annulée", msg.raison || "", 4000); break;
    case "abandon": fin(); break;
    default:
  }
}

// ---------------------------------------------------------------- le panneau des pistes (a l'entree d'une piste)
export function ouvrirPistes(role, quand) {
  etat = null;
  const corps = h("div", { class: "comptoir courses-pistes" });
  const maj = () => {
    try {
      if (!etat) { corps.replaceChildren(h("p", { class: "note", texte: "Un instant…" })); return; }
      const pistes = etat.pistes.filter((p) => p.role === role);
      if (!pistes.length) { corps.replaceChildren(h("p", { class: "note", texte: "Pas de course ici." })); return; }
      corps.replaceChildren(h("p", { class: "note", texte: `Votre argent : ${f(etat.argent)}. Le prix comprend le droit d’entrée et la location de la monture de la piste. Compte à rebours, anneaux à traverser dans l’ordre, tours chronométrés : le serveur vérifie tout. Primes d’arrivée, de podium du jour et de record (limitées par jour).` }),
        ...pistes.map((p) => {
          const total = p.entree + p.location;
          const trop = etat.argent < total;
          return h("div", { class: "piste" },
            h("h3", { texte: `${p.emoji} ${p.nom}` }),
            h("p", { class: "note", texte: `${p.tours} tours · ${p.longueur} m par tour · ${p.monture}${p.moi ? ` · votre meilleur : ${C.formatTemps(p.moi)}` : ""}` }),
            h("ol", { class: "classement" }, ...(p.records.length ? p.records.map((r) => h("li", { texte: `${r.nom} — ${C.formatTemps(r.ms)}` })) : [h("li", { texte: "Aucun temps : soyez le premier !" })])),
            h("button", { class: "b b-plein", type: "button", texte: `Courir (${f(total)})`, disabled: !p.ici || trop || etat.enCours ? true : undefined, onclick: () => { vv.m.ui.fermerPanneau(); envoyer("crs-partir", { piste: p.id }); } }),
            p.ici ? null : h("p", { class: "alerte", texte: "Rendez-vous à l’entrée de la piste." }));
        }));
      if (!corps.contains(document.activeElement)) corps.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
    } catch (e) { console.error("pistes", e); }
  };
  redessiner = maj;
  maj();
  vv.m.ui.ouvrirPanneau("🏁 Courses", corps, { onFermer: () => { if (redessiner === maj) redessiner = null; } });
  envoyer("crs-etat");
  void quand;
}

// ---------------------------------------------------------------- la course
function demarrer(msg) {
  fin();
  const type = msg.monture;
  vv.conduire(type, { location: true });
  const anneaux = new Group();
  const geo = new TorusGeometry(3.2, 0.18, 8, 28);
  const meshs = msg.points.map((p, i) => {
    const mesh = new Mesh(geo, lumineux({ color: i === 0 ? "#FFFFFF" : "#38BDF8", transparent: true, opacity: 0.85 }));
    const w = V.versMonde(p.x, p.z);
    mesh.position.set(w.x, 3.2, w.z);
    mesh.rotation.y = 0;
    mesh.userData.sansOmbre = true;
    anneaux.add(mesh);
    return mesh;
  });
  vv.m.scene.add(anneaux);
  const hud = h("div", { class: "course-hud", role: "status", "aria-live": "polite" });
  vv.m.ui.hud.append(hud);
  const t0 = performance.now() + msg.ms;
  course = { piste: msg.piste, nom: msg.nom, points: msg.points, tours: msg.tours, t0, prochain: 1, tour: 0, anneaux, meshs, hud, dernierPoint: -1 };
  surligner();
  course.minuteur = setInterval(tic, 90);
  vv.m.ui.toast(`🏁 ${msg.nom}`, `${msg.tours} tours : traversez les anneaux dans l’ordre.`, 3000);
}
function surligner() {
  if (!course) return;
  course.meshs.forEach((m, i) => { const prochain = i === course.prochain % course.points.length; m.material.color.set(prochain ? "#FDE047" : i === 0 ? "#FFFFFF" : "#38BDF8"); m.material.opacity = prochain ? 1 : 0.45; m.scale.setScalar(prochain ? 1.25 : 1); });
}
function tic() {
  if (!course) return;
  const reste = course.t0 - performance.now();
  if (reste > 0) { course.hud.textContent = `Départ dans ${Math.ceil(reste / 1000)}`; try { vv.m.controles.bloque = false; } catch { /* sans controles */ } return; }
  course.hud.textContent = `Tour ${Math.min(course.tour + 1, course.tours)}/${course.tours} · ${C.formatTemps(-reste)}`;
  const vo = vv.volant;
  if (!vo) { envoyer("crs-abandon"); fin(); vv.m.ui.toast("Course abandonnée", "Vous êtes descendu de la monture.", 3000); return; }
  const i = course.prochain % course.points.length;
  const p = course.points[i];
  const w = V.versMonde(p.x, p.z);
  const pos = vv.m.controles.pos;
  if (Math.hypot(pos.x - w.x, pos.z - w.z) < C.RAYON_POINT && course.dernierPoint !== course.tour * 100 + i) {
    course.dernierPoint = course.tour * 100 + i;
    envoyer("crs-point", { i });
  }
}
function arrivee(msg) {
  const lignes = msg.lignes?.length ? msg.lignes.join(" · ") : "Pas de prime (plafond du jour atteint).";
  vv.m.ui.banniere(`🏁 ${msg.nom} : ${msg.texte}`, `${msg.record ? "🏆 RECORD DE LA PISTE ! " : ""}${msg.rang ? `${msg.rang}ᵉ du jour. ` : ""}${lignes}`, { dore: Boolean(msg.record || msg.rang === 1), duree: 9000 });
  fin();
  setTimeout(() => { try { vv.descendre?.(true); envoyer("mon-rendre"); } catch { /* deja descendu */ } }, 2500);
}
export function fin() {
  if (!course) return;
  clearInterval(course.minuteur);
  vv.m.scene.remove(course.anneaux);
  for (const m of course.meshs) m.material.dispose();
  course.hud.remove();
  course = null;
}
