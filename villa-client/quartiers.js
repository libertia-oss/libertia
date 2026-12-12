// Les activites des quartiers propres a chaque ville (ski, patinoire, temples, canyon, surf, pirogues...). Le serveur
// debite le service et donne les besoins (voir lib/jeux/villes.js) ; ici, le navigateur joue la scene : une descente, un
// tour de glace, une cerémonie assise, une montee en ascenseur. Chaque quartier declare son activite dans un interactif
// { action: "quartier", arg: { service, mode, ... } } (voir villa-client/themes/*.js).
import * as V from "../lib/jeux/ville.js";
import { armerVerrou } from "./passage.js";

const lisse = (u) => u * u * (3 - 2 * u);

export function lancer(vv, a) {
  const m = vv.m;
  if (a.service) vv.service(a.service);
  if (a.mode === "parcours") return parcourir(vv, a);
  if (a.mode === "assis") return m.sInstaller({ x: a.x + V.OX, z: a.z + V.OZ, rot: a.rot || 0, y: a.y || 0, code: a.code || 2, message: a.message || "Installé !" });
  if (a.mode === "monter") return monter(vv, a);
  if (a.mode === "geste") {
    m.joueur.geste(a.geste || "applaudit", m.t, a.duree || 2);
    m.reseau.envoyer({ t: "geste", geste: a.geste || "applaudit" });
    if (a.message) m.ui.toast(a.message, a.detail || "", 3500);
    return;
  }
  if (a.message) m.ui.toast(a.message, a.detail || "", 3500);
}

// Un parcours scenarise : on glisse le long d'une ligne brisee (points en LOCAL ville), l'avatar prend la pose « code »
// (20 = glisse : ski, patins, surf). La hauteur du sol (pente de la piste) est suivie par les contrôles tout seuls.
function parcourir(vv, a) {
  const m = vv.m;
  const c = m.controles;
  if (vv.parcoursEnCours) return;
  const pts = a.chemin.map(([x, z]) => ({ x: x + V.OX, z: z + V.OZ }));
  const long = [0];
  for (let i = 1; i < pts.length; i++) long.push(long[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const total = long[long.length - 1] || 1;
  const code = a.code ?? 20;
  const duree = (a.duree || 6) * 1000;
  vv.parcoursEnCours = true;
  m.quitterPlace?.();
  c.teleporter(pts[0].x, pts[0].z, 0);
  c.bloque = true;
  c.chemin = null;
  m.activite = code;
  if (a.message) m.ui.toast(a.message, a.detail || "", 2500);
  const t0 = performance.now();
  const fin = (complet) => {
    vv.parcoursEnCours = false;
    c.bloque = false;
    if (m.activite === code) m.activite = 0;
    if (complet && a.fin) m.ui.toast(a.fin, "", 3000);
  };
  const image = () => {
    if (m.activite !== code || !vv.enVille) return fin(false);          // le joueur s'est arrete (Echap) ou a quitte la ville
    const u = Math.min(1, (performance.now() - t0) / duree);
    const d = (a.lisse === false ? u : lisse(u)) * total;
    let i = 1;
    while (i < pts.length - 1 && long[i] < d) i++;
    const k = (d - long[i - 1]) / Math.max(0.0001, long[i] - long[i - 1]);
    const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k;
    const z = pts[i - 1].z + (pts[i].z - pts[i - 1].z) * k;
    c.pos.x = x;
    c.pos.z = z;
    c.rot = Math.atan2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    c.cible.x = x;
    c.cible.z = z;
    if (u >= 1) return fin(true);
    requestAnimationFrame(image);
  };
  requestAnimationFrame(image);
}

// L'ascenseur d'un gratte-ciel : un fondu, puis on arrive sur la terrasse (une estrade en haut de la tour) ; le meme
// interactif sur la terrasse redescend.
function monter(vv, a) {
  const m = vv.m;
  vv.fondu(() => {
    m.quitterPlace?.();
    m.controles.teleporter(a.vers.x + V.OX, a.vers.z + V.OZ, a.rot || 0);
    armerVerrou(m.controles);      // l'ascenseur de retour est sur la plate-forme meme : 1,5 s sans redeclenchement (passage.js)
    m.controles.lacet = a.lacet ?? 0;
    m.controles.tangage = a.tangage ?? 0.35;
    m.controles.distance = a.distance ?? 9;
    if (a.message) m.ui.toast(a.message, a.detail || "", 4500);
  });
}

// La musique d'un quartier : elle monte quand on s'approche (comme celle du maquis) et se tait quand on s'eloigne.
// « lieux » : [{ x, z, rayon, style }] en LOCAL ; a appeler a chaque image avec la position locale du joueur.
export function musiqueDesLieux(m, lieux) {
  let actuel = null;
  let dernier = -9;
  return (lx, lz, t) => {
    if (t - dernier < 0.5) return;
    dernier = t;
    let meilleur = null;
    for (const l of lieux) {
      const d = Math.hypot(lx - l.x, lz - l.z);
      if (d < l.rayon && (!meilleur || d < meilleur.d)) meilleur = { l, d };
    }
    const style = meilleur?.l.style || null;
    if (!style && !actuel) return;
    const niveau = meilleur ? Math.max(0, 1 - meilleur.d / meilleur.l.rayon) : 0;
    const quoi = style || actuel;
    m.charger("radio").then((r) => r.ambianceLieu?.(m, quoi, niveau * 0.9));
    actuel = style;
  };
}
