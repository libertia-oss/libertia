// TIR et TIR A L'ARC joues DANS le monde 3D (plan B3) : des cibles rondes (anneaux) ou des assiettes sur le pas de tir ; on vise avec la souris / le doigt
// (le reticule suit le pointeur), on tire (clic / toucher / Espace) ; l'impact reste visible (trou, fleche plantee). Arc : on BANDE (maintenir) puis on lache ;
// plus la corde est tendue, plus la fleche va vite et moins elle tombe. Le projectile suit une vraie chute (g) : on corrige en visant plus haut.
// 3 essais ; points par impact : centre 3, anneau du milieu 2, bord 1, hors cible 0 ; score = total / 3 arrondi (9 -> 3, 6 -> 2, 3 -> 1), 0 a 3, envoye par
// activites-monde.js (finir). Pas de fenetre, pas d'arme de marque, pas de cible humaine. Le banc (essai_tir_monde.mjs) le teste avec de faux objets.
import { Group, Mesh, CircleGeometry, RingGeometry, CylinderGeometry, ConeGeometry, Vector3 } from "three";
import { matiere } from "./graphisme.js";

const G = 9.81;
// distance : metres du joueur aux cibles ; rayon : de la cible ; vmin / vmax : vitesse du projectile (m/s) ; bande : secondes pour tendre la corde a fond
export const GENRES_TIR = {
  tir: { nom: "Tir", emoji: "🎯", distance: 18, rayon: 0.32, vmin: 260, vmax: 260, bande: 0, assiette: true },
  arc: { nom: "Tir à l'arc", emoji: "🏹", distance: 30, rayon: 0.6, vmin: 24, vmax: 62, bande: 1.2, assiette: false },
};
export const REGLAGES = { essais: 3, pause: 0.8, fin: 1.2, hauteurCible: 1.5, ecart: 2.4, pasClavier: 0.04 };
const BANDES = [[0.25, 3], [0.6, 2], [1, 1]];          // fraction du rayon -> points
export const pointsDe = (r, rayon) => { const f = r / rayon; for (const [m, p] of BANDES) if (f <= m) return p; return 0; };
export const scoreDe = (total) => Math.max(0, Math.min(3, Math.round(total / 3)));
// ou le projectile frappe le plan vertical des cibles : origine o, direction unitaire d, vitesse v ; renvoie le point d'impact (avec chute)
export function impactSur(o, d, v, plan) {
  const k = d.x * plan.nx + d.z * plan.nz; if (k <= 1e-6) return null;
  const L = ((plan.x - o.x) * plan.nx + (plan.z - o.z) * plan.nz) / k; if (L <= 0) return null;
  const t = L / v; return { x: o.x + d.x * L, y: o.y + d.y * L - 0.5 * G * t * t, z: o.z + d.z * L, t, L };
}

// moteur : { scene, camera, qualite } ; controles : { pos, rot, bloque, y } ; doc / fenetre : le navigateur (ou des faux)
export function brancherTir({ enMonde, moteur, controles, doc = globalThis.document, fenetre = globalThis, reglages = {} }) {
  const R = { ...REGLAGES, ...reglages };
  let e = null;

  const construire = (def, plan) => {
    const g = new Group(); g.name = "tir"; const cibles = [];
    const rayon = def.rayon; const couleurs = [0xf4f1e8, 0xd9352b, 0xf5c518];          // bord blanc, milieu rouge, centre or
    const decalages = [-R.ecart, 0, R.ecart]; const hauts = [0.15, 0, -0.1];
    for (let i = 0; i < 3; i++) {
      const c = new Group(); const cx = plan.x + plan.tx * decalages[i]; const cz = plan.z + plan.tz * decalages[i]; const cy = (controles.y || 0) + R.hauteurCible + hauts[i];
      c.position.set(cx, cy, cz); c.rotation.y = Math.atan2(-plan.nx, -plan.nz);
      const fond = new Mesh(new CircleGeometry(rayon, 28), matiere(moteur, { color: couleurs[0], roughness: 0.9, side: 2 })); c.add(fond);
      [[0.6, 1], [0.25, 2]].forEach(([f, ci], j) => { const a = new Mesh(new CircleGeometry(rayon * f, 28), matiere(moteur, { color: couleurs[ci], roughness: 0.9, side: 2 })); a.position.z = 0.004 * (j + 1); c.add(a); });
      const pied = new Mesh(new CylinderGeometry(0.03, 0.03, cy - (controles.y || 0), 6), matiere(moteur, { color: 0x6b4a2b, roughness: 0.85 })); pied.position.set(0, -(cy - (controles.y || 0)) / 2 - 0.0, -0.05);
      c.add(pied); g.add(c); cibles.push({ x: cx, y: cy, z: cz, c });
    }
    moteur.scene.add(g);
    return { g, cibles, impacts: [] };
  };

  const nettoyer = () => {
    if (!e) return; const m = e; e = null;
    for (const [t, f] of m.ecoutes) fenetre?.removeEventListener?.(t, f);
    m.reticule?.remove(); m.mat.g.parent?.remove(m.mat.g);
    m.mat.g.traverse?.((c) => { c.geometry?.dispose?.(); const mt = c.material; if (mt) (Array.isArray(mt) ? mt : [mt]).forEach((x) => x.dispose?.()); });
  };

  // le rayon de visee : de la camera a travers le point (nx, ny) de l'ecran (-1..1)
  const rayon = () => {
    const cam = moteur.camera; const o = new Vector3(); const d = new Vector3(e.nx, e.ny, 0.5);
    if (!cam) { o.set(controles.pos.x, (controles.y || 0) + 1.6, controles.pos.z); d.set(e.nx * 0.5 + 0, e.ny * 0.4, 1); const c = Math.cos(e.cap); const s = Math.sin(e.cap); d.set(d.z * s + d.x * c, d.y, d.z * c - d.x * s); return { o, d: d.normalize() }; }
    cam.updateMatrixWorld?.(); cam.getWorldPosition(o); d.unproject(cam).sub(o).normalize(); return { o, d };
  };

  const placer = () => { const r = e.reticule; if (!r) return; r.style.left = `${((e.nx + 1) / 2) * 100}%`; r.style.top = `${((1 - e.ny) / 2) * 100}%`; r.classList?.toggle?.("monde-reticule-bande", e.tension > 0); };
  const viser = (nx, ny) => { if (!e) return; e.nx = Math.max(-1, Math.min(1, nx)); e.ny = Math.max(-1, Math.min(1, ny)); placer(); };
  const tension = () => (e.def.bande > 0 ? Math.min(1, e.tension) : 1);
  const texteEssai = () => { const t = e.def.bande > 0 && e.bande ? ` · corde ${Math.round(tension() * 100)} %` : ""; return `Essai ${Math.min(e.s.fait + 1, e.s.essais)}/${e.s.essais} · ${e.points} pt${e.points > 1 ? "s" : ""}${t}`; };

  // le coup part : le projectile vole, tombe, et on lit ou il frappe
  const tirer = () => {
    if (!e || e.phase !== "vise") return false;
    const def = e.def; const k = tension(); const v = def.vmin + (def.vmax - def.vmin) * k; const { o, d } = rayon();
    const im = impactSur(o, d, v, e.plan); e.bande = false; e.tension = 0; e.s.fait++;
    let pts = 0; let msg = "Raté : hors cible !"; let atteint = null;
    if (im) {
      let meilleur = Infinity;
      for (const c of e.mat.cibles) { const r = Math.hypot((im.x - c.x) * e.plan.tx + (im.z - c.z) * e.plan.tz, im.y - c.y); if (r < meilleur) { meilleur = r; atteint = c; } }
      pts = pointsDe(meilleur, def.rayon);
      msg = pts === 3 ? "En plein centre !" : pts === 2 ? "Bien touché !" : pts === 1 ? "Sur le bord…" : "Raté : hors cible !";
      if (pts > 0) marquer(def, im, d, atteint); else e.mat.impacts.push(null);
    }
    e.points += pts; e.dernier = pts; e.phase = "pause"; e.t = 0; e.s.afficher(`${msg} +${pts} · total ${e.points}/${e.s.essais * 3}`);
    return { pts, im };
  };
  const marquer = (def, im, d, cible) => {          // l'impact visible : un trou sombre (tir) ou une fleche plantee (arc)
    let m;
    if (def.assiette) { m = new Mesh(new CircleGeometry(0.035, 10), matiere(moteur, { color: 0x15151a, roughness: 1 })); m.position.set(im.x, im.y, im.z).addScaledVector(e.plan.n3, -0.02); m.rotation.y = cible.c.rotation.y; }
    else {
      m = new Group(); const hampe = new Mesh(new CylinderGeometry(0.008, 0.008, 0.8, 5), matiere(moteur, { color: 0xb08a55, roughness: 0.7 })); hampe.rotation.x = Math.PI / 2; hampe.position.z = -0.4;
      const pointe = new Mesh(new ConeGeometry(0.02, 0.06, 5), matiere(moteur, { color: 0x8a8f96, roughness: 0.4, metalness: 0.6 })); pointe.rotation.x = Math.PI / 2; pointe.position.z = 0.03;
      const penne = new Mesh(new ConeGeometry(0.04, 0.12, 4), matiere(moteur, { color: 0xd9352b, roughness: 0.8 })); penne.rotation.x = -Math.PI / 2; penne.position.z = -0.8; m.add(hampe, pointe, penne);
      m.position.set(im.x, im.y, im.z); m.lookAt(im.x + d.x, im.y + d.y, im.z + d.z);
    }
    m.userData.sansOmbre = true; e.mat.g.add(m); e.mat.impacts.push(m);
  };

  const fabrique = (s, ac) => {
    const genre = s.genre === "arc" ? "arc" : "tir"; const def = GENRES_TIR[genre];
    // cap : la direction que regarde la camera (les cibles se posent devant elle) ; sans camera : le cap du personnage
    let cap = controles.rot || 0; const cam = moteur.camera;
    if (cam?.getWorldDirection) { const w = cam.getWorldDirection(new Vector3()); if (Math.hypot(w.x, w.z) > 0.2) cap = Math.atan2(w.x, w.z); }
    const nx = Math.sin(cap); const nz = Math.cos(cap);
    const plan = { x: controles.pos.x + nx * def.distance, z: controles.pos.z + nz * def.distance, nx, nz, tx: nz, tz: -nx, n3: new Vector3(nx, 0, nz) };
    controles.rot = cap;
    const ancien = e; if (ancien) nettoyer();
    const mat = construire(def, plan); s.surFin = nettoyer; s.surAbandon = nettoyer;
    e = { s, def, plan, mat, cap, phase: "vise", t: 0, nx: 0, ny: 0.05, tension: 0, bande: false, points: 0, dernier: 0, ecoutes: [], reticule: null };
    s.essais = R.essais;
    const ecoute = (t, f) => { fenetre?.addEventListener?.(t, f); e.ecoutes.push([t, f]); };
    const surHud = (ev) => Boolean(ev?.target?.closest?.(".monde-activite-score"));
    const ecran = (ev) => { const w = fenetre?.innerWidth || 1; const h = fenetre?.innerHeight || 1; if (ev?.clientX != null) viser((ev.clientX / w) * 2 - 1, 1 - (ev.clientY / h) * 2); };
    const appui = () => { if (def.bande > 0) { if (e.phase === "vise") { e.bande = true; e.tension = 0; } } else tirer(); };
    const relache = () => { if (def.bande > 0 && e.bande) tirer(); };
    ecoute("pointermove", (ev) => ecran(ev));
    ecoute("pointerdown", (ev) => { if (surHud(ev)) return; ecran(ev); appui(); });
    ecoute("pointerup", (ev) => { if (surHud(ev)) return; relache(); });
    ecoute("keydown", (ev) => {
      if (ev?.repeat) return;
      if (ev?.code === "Space" || ev?.key === " ") { ev.preventDefault?.(); appui(); }
      else if (ev?.code === "ArrowLeft") viser(e.nx - R.pasClavier, e.ny); else if (ev?.code === "ArrowRight") viser(e.nx + R.pasClavier, e.ny);
      else if (ev?.code === "ArrowUp") viser(e.nx, e.ny + R.pasClavier); else if (ev?.code === "ArrowDown") viser(e.nx, e.ny - R.pasClavier);
    });
    ecoute("keyup", (ev) => { if (ev?.code === "Space" || ev?.key === " ") relache(); });
    if (doc) { const r = doc.createElement("div"); r.className = "monde-reticule"; r.setAttribute?.("aria-hidden", "true"); doc.body.append(r); e.reticule = r; placer(); }
    e.s.afficher(`${def.emoji} ${def.nom} · ${e.s.essais} essais · centre 3, milieu 2, bord 1`);
  };
  enMonde.enregistrer("tir", fabrique); enMonde.enregistrer("arc", fabrique);

  let dernier = null;
  const maj = (t) => { const dt = dernier == null ? 0 : Math.max(0, Math.min(0.25, t - dernier)); dernier = t; if (e) avancer(dt); };
  const avancer = (dt) => {
    if (e.phase === "vise" && e.bande) { e.tension = Math.min(1, e.tension + dt / e.def.bande); e.s.afficher(texteEssai()); placer(); }
    else if (e.phase === "pause") {
      e.t += dt;
      if (e.t >= R.pause) { if (e.s.fait >= e.s.essais) { e.phase = "fini"; e.t = 0; e.s.afficher(`Terminé · ${e.points}/${e.s.essais * 3} · score ${scoreDe(e.points)}/3`); } else { e.phase = "vise"; e.t = 0; e.s.afficher(texteEssai()); } }
    } else if (e.phase === "fini") { e.t += dt; if (e.t >= R.fin) e.s.finir(scoreDe(e.points)); }
  };

  return {
    maj, tirer, viser, appui: () => { if (e) { if (e.def.bande > 0) { if (e.phase === "vise") { e.bande = true; e.tension = 0; } } else tirer(); } }, relache: () => { if (e?.def.bande > 0 && e.bande) return tirer(); return false; },
    actif: () => Boolean(e), phase: () => e?.phase ?? null, points: () => e?.points ?? 0, plan: () => e?.plan ?? null, cibles: () => e?.mat.cibles ?? [], tension: () => (e ? tension() : 0),
    rayon: () => (e ? rayon() : null), avancer: (dt) => { if (e) avancer(dt); },
  };
}
