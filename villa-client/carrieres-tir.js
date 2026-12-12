// Le vrai tir des carrieres de sport (plan J3, B11) : un ballon qui part, un gardien qui plonge (foot), un arceau (basket).
// La physique est celle du jeu libre, partagee navigateur + serveur : lib/jeux/ballon.js (foot.js) et lib/jeux/basket.js (basket.js).
// La jauge n'est plus un jeu a part : elle donne la PUISSANCE du tir. Le ballon vole selon la physique (poteau, barre, gardien automatique,
// cercle, planche) ; but ou panier = ce que la physique decide, pas un curseur. Les primes ne changent pas : la mission s'annonce au serveur
// comme avant (carriere-fin), qui verifie l'ordre, la duree minimale et le lieu (villa-serveur/ville-carrieres.js).
// La physique pure (jauge, zones, plans de tir) est dans lib/jeux/tir-carriere.js (sans navigateur : banc `outils/essai_carrieres_tir.mjs`).
import { CanvasTexture, Mesh, RingGeometry, SphereGeometry, SRGBColorSpace } from "three";
import * as Ballon from "../lib/jeux/ballon.js";
import * as Basket from "../lib/jeux/basket.js";
import { GA_EST, PANIERS, TERRAIN_FOOT, Y_HERBE, erreurDirection, planBasket, planFoot, zoneBasket, zoneFoot } from "../lib/jeux/tir-carriere.js";
import { lumineux, matiere } from "./graphisme.js";
import { h } from "./interface.js";

const borne = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------------------------------------------------------------- le decor : ballon, cible, gardien (navigateur)
function texBallon() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#F4F4F2"; g.fillRect(0, 0, 128, 64);
  g.fillStyle = "#1F2937";
  for (const [x, y] of [[16, 16], [64, 12], [110, 18], [38, 46], [90, 48]]) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
function texBasket() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#D2691E"; g.fillRect(0, 0, 128, 64);
  g.strokeStyle = "#1A1410"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 32); g.lineTo(128, 32); g.moveTo(32, 0); g.lineTo(32, 64); g.moveTo(96, 0); g.lineTo(96, 64); g.stroke();
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

// Le terrain de tir d'une mission de sport. `Pnj` et `ici` viennent de carrieres.js (le gardien est un personnage du jeu, jamais un bot).
// Rend null quand le terrain n'est pas celui d'une ville a plan (ville neuve du pays) : on retombe alors sur la jauge de carrieres.js.
export function creerTirs(m, { sport, Pnj, ici, V, enVilleNeuve }) {
  if (enVilleNeuve) return null;
  const foot = sport === "foot";
  const cn = m.controles;
  const camera = { lacet: cn.lacet, tangage: cn.tangage, distance: cn.distance };
  const sol = (x, z) => (foot ? Y_HERBE : (m.monde?.collisions?.hauteur?.(x, z) ?? 0));
  const balle = new Mesh(new SphereGeometry(foot ? Ballon.RAYON : Basket.R_BALLE, 18, 12), matiere(m, { map: foot ? texBallon() : texBasket(), roughness: 0.6, metalness: 0 }));
  balle.visible = false;
  balle.name = "balle-carriere";
  m.scene.add(balle);
  const cible = new Mesh(new RingGeometry(0.16, 0.24, 24), lumineux({ color: "#FACC15", transparent: true, opacity: 0.9, depthWrite: false }));
  cible.userData.sansOmbre = true; cible.visible = false;
  m.scene.add(cible);
  let gardien = null;                     // le gardien de but (foot)
  let vol = null;                         // le ballon en vol : { suite(t) -> { x, y, z } | null, fin, ... }
  let annule = false;
  const panier = PANIERS.reduce((a, b) => (Math.hypot(a.x - cn.pos.x, a.z - cn.pos.z) <= Math.hypot(b.x - cn.pos.x, b.z - cn.pos.z) ? a : b));          // basket : le panier le plus proche

  const regarder = (x, z, versX, versZ) => {
    cn.teleporter(x, z, Math.atan2(versX - x, versZ - z));
    cn.bloque = true;
    cn.lacet = Math.atan2(x - versX, z - versZ) + 0.28;
    cn.tangage = 0.2;
    cn.distance = 5.2;
  };

  // la barre de tir : un curseur qui va et vient, une zone verte. Rend une promesse de u (0..1) au moment du tir.
  const jauge = (el, { zone, vitesse }) => new Promise((ok) => {
    const z = h("span", { class: "cj-zone" });
    const curseur = h("span", { class: "cj-curseur" });
    const barre = h("div", { class: "cj-jauge" }, z, curseur);
    const bouton = h("button", { class: "b b-plein cj-tirer", type: "button", texte: "🎯 Tirer (Espace)" });
    el.append(barre, bouton);
    z.style.left = `${(zone.u0 * 100).toFixed(1)}%`;
    z.style.width = `${((zone.u1 - zone.u0) * 100).toFixed(1)}%`;
    let debut = performance.now(); let anim = 0; let fini = false;
    const position = () => { const u = ((performance.now() - debut) / 1000) * vitesse; const p = u % 2; return p < 1 ? p : 2 - p; };
    const boucle = () => { if (fini || !barre.isConnected) return; curseur.style.left = `${(position() * 100).toFixed(2)}%`; anim = requestAnimationFrame(boucle); };
    const tir = () => {
      if (fini) return;
      fini = true; cancelAnimationFrame(anim); removeEventListener("keydown", touche);
      const u = position();
      bouton.disabled = true;
      barre.classList.add(u >= zone.u0 && u <= zone.u1 ? "reussi" : "rate");
      ok(u);
    };
    const touche = (e) => { if (!barre.isConnected) { removeEventListener("keydown", touche); return; } if (e.key === " " || e.key === "Enter") { e.preventDefault(); tir(); } };
    bouton.addEventListener("click", tir);
    addEventListener("keydown", touche);
    boucle();
    bouton.focus({ preventScroll: true });
  });

  // ---- le foot : placer le tireur, viser un cote, la jauge donne la puissance, le ballon part
  const tirFoot = async ({ el, titre, sous, difficulte, gardienPresent, dist, lateral = 0 }) => {
    const T = TERRAIN_FOOT;
    const x = T.x1 - dist; const z = T.zc + lateral;
    regarder(x - 0.9, z, T.x1, T.zc);
    balle.position.set(x, sol(x, z) + Ballon.RAYON, z); balle.visible = true; vol = null;
    if (!gardien) {
      const g = V.versLocal(Ballon.xGardien(1, T), T.zc);
      gardien = new Pnj(m, { nom: "Gardien", couleur: "#F97316", avatar: { tenue: "tshirt", couleurTenue: "#F97316" } }, g.x, g.z);
      gardien.rot = -Math.PI / 2;
    }
    // le gardien reprend sa place au centre du but ; sans gardien automatique dans la physique de ce tir, il n'est pas la
    gardien.z = V.versLocal(Ballon.xGardien(1, T), T.zc).z;
    gardien.a.groupe.visible = Boolean(gardienPresent);
    // 1. le cote (le « vrai » choix : la cible est dans le but)
    const message = h("p", { class: "cj-message", texte: "Choisis où tirer :" });
    const cotes = h("div", { class: "cj-choix cotes" });
    el.replaceChildren(h("div", { class: "cj-tete" }, h("b", { texte: titre }), sous ? h("small", { texte: sous }) : ""), message, cotes);
    const OFFSETS = [["⬅️ Gauche", 1.05, 0.95], ["⬆️ Milieu", 0, 0.6], ["➡️ Droite", -1.05, 0.95]];          // « gauche » du tireur = +z (il regarde vers +x)
    const choix = await new Promise((ok) => {
      OFFSETS.forEach(([libelle, dz, dy], i) => cotes.append(h("button", { class: "b", type: "button", texte: libelle, onclick: () => ok(i) })));
      cotes.querySelector("button")?.focus({ preventScroll: true });
    });
    if (annule) return false;
    for (const b of cotes.querySelectorAll("button")) b.disabled = true;
    const [, dz, dy] = OFFSETS[choix];
    const plan = planFoot({ x, z, zCible: T.zc + dz, yCible: dy });
    // le but est plus facile quand la cible est au milieu bas, plus dur dans la lucarne : la zone se resserre avec la difficulte (et avec le coin)
    const serre = borne(1 - difficulte * 0.75 - (choix === 1 ? 0 : 0.1), 0.25, 1);
    const zone = zoneFoot(plan, serre) || { u0: 0.4, u1: 0.6, centre: 0.5 };
    cible.position.set(T.x1 - 0.06, sol(T.x1, T.zc) + dy, T.zc + dz); cible.rotation.y = Math.PI / 2; cible.visible = true;
    message.textContent = "Tire quand le curseur est dans le vert !";
    const u = await jauge(el, { zone, vitesse: 0.7 + difficulte * 1.1 });
    if (annule) return false;
    // 2. le tir : la physique decide
    const ecart = erreurDirection(u, zone);
    const frappe = plan.frappe(u, ecart, gardienPresent ? GA_EST : 0);
    cn.enLAir = false; m.joueur.geste?.("tir", m.t, 0.9);
    const issue = Ballon.issue(frappe, plan.T);
    const parades = Ballon.position(frappe, 3).evenements.filter((e) => e.type === "gardien");
    return new Promise((ok) => {
      vol = { frappe, T: plan.T, debut: performance.now(), duree: Math.min(2.8, (issue.but ? issue.apres : issue.apres) + 0.6), parade: parades[0] || null, but: issue.but === "est", ok, gardeFait: false };
      message.textContent = "";
    });
  };

  // ---- le basket : placer le tireur face au panier, la jauge donne la puissance, la balle suit la trace de la physique
  const tirBasket = async ({ el, titre, sous, difficulte, lx = 0, lz = 4.6 }) => {
    const R = Basket.repere(panier);
    const x = R.cx + R.px * lx + R.ux * lz; const z = R.cz + R.pz * lx + R.uz * lz;
    regarder(x, z, R.cx, R.cz);
    const plan = planBasket({ x: cn.pos.x, z: cn.pos.z, panier, sol: sol(cn.pos.x, cn.pos.z) });
    const serre = borne(1 - difficulte * 0.8, 0.25, 1);
    const zone = zoneBasket(plan, serre) || { u0: 0.4, u1: 0.6, centre: 0.5 };
    balle.position.set(cn.pos.x + Math.sin(cn.rot) * 0.3, plan.depart.y - 0.35, cn.pos.z + Math.cos(cn.rot) * 0.3); balle.visible = true; vol = null;
    const message = h("p", { class: "cj-message", texte: "Tire quand le curseur est dans le vert !" });
    el.replaceChildren(h("div", { class: "cj-tete" }, h("b", { texte: titre }), sous ? h("small", { texte: sous }) : ""), message);
    const u = await jauge(el, { zone, vitesse: 0.7 + difficulte * 1.1 });
    if (annule) return false;
    const r = plan.tir(u, erreurDirection(u, zone));
    cn.enLAir = true; cn.vy = 3.4; m.joueur.geste?.("tir", m.t, 0.8);
    return new Promise((ok) => {
      vol = { trace: r.trace, debut: performance.now(), duree: Math.max(0.4, r.trace.length / 60), but: Boolean(r.panier), ok };
    });
  };

  // chaque image : le ballon avance sur sa trajectoire, le gardien plonge, puis le resultat part
  const maj = (dt, t) => {
    if (gardien) { gardien.maj(dt, t); }
    if (!vol) return;
    const s = (performance.now() - vol.debut) / 1000;
    if (foot) {
      const p = Ballon.position(vol.frappe, Math.min(s, vol.duree), vol.T);
      balle.position.set(p.x, p.y + sol(p.x, p.z), p.z);
      // le gardien : il plonge vers l'endroit de son parade au moment ou il lit la frappe
      if (vol.parade && s >= vol.parade.t - 0.25 && gardien) {
        const l = V.versLocal(Ballon.xGardien(1, vol.T), vol.T.zc + vol.parade.kz);
        gardien.z += (l.z - gardien.z) * Math.min(1, dt * 9);
        if (!vol.gardeFait) { vol.gardeFait = true; gardien.a.geste?.(vol.parade.arret ? "salut" : "rien", t, 1.2); }
      }
    } else {
      const i = Math.min(vol.trace.length - 1, Math.floor(s * 60));
      const q = vol.trace[i];
      if (q) balle.position.set(q[0], q[1], q[2]);
    }
    if (s >= vol.duree) {
      const fin = vol; vol = null;
      m.joueur.geste?.(fin.but ? (foot ? "tir" : "dunk") : "rien", t, 1.4);
      fin.ok(fin.but);
    }
  };

  return {
    foot, maj,
    // un tir : options selon le sport (voir missionSport). Rend vrai si but ou panier.
    tirer: (o) => (foot ? tirFoot(o) : tirBasket(o)),
    terrain: foot ? TERRAIN_FOOT : null,
    nettoyer() {
      annule = true;
      balle.removeFromParent(); balle.geometry.dispose(); balle.material.map?.dispose(); balle.material.dispose();
      cible.removeFromParent(); cible.geometry.dispose(); cible.material.dispose();
      gardien?.retirer(); gardien = null;
      cn.lacet = camera.lacet; cn.tangage = camera.tangage; cn.distance = camera.distance;
      vol?.ok?.(false); vol = null;
    },
    cacherCible: () => { cible.visible = false; },
    reposer: () => { balle.visible = false; cible.visible = false; },
  };
}
