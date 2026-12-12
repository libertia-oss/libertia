// PECHE jouee DANS le monde 3D (plan B2) : le personnage se tourne vers l'eau, lance la ligne ; un flotteur flotte, plonge apres un delai au hasard ;
// on ferre (Espace / E / toucher) pendant la touche ; le poisson sort de l'eau. 3 essais, score 0 a 3 envoye par activites-monde.js (finir).
// Pas de fenetre : seul le petit affichage du score (B1) et, au telephone, un gros bouton « Ferrer ». Le banc (essai_peche_monde.mjs) le teste avec de faux objets.
import { Group, Mesh, CylinderGeometry, SphereGeometry, ConeGeometry, BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial } from "three";
import { matiere, lumineux } from "./graphisme.js";

export const REGLAGES = { lancer: 0.9, attenteMin: 1.5, attenteMax: 4.5, fenetre: 0.9, sortie: 0.9, pause: 0.9, fin: 1.1, portee: 5.5 };

// moteur : { scene, qualite } ; controles : { pos, rot, bloque } ; surEau(x, z) en repere du MONDE ; niveauEau : hauteur de la mer (monde)
// hasard() : 0..1 (le banc le fixe) ; doc / fenetre : le navigateur (ou des faux)
export function brancherPeche({ enMonde, moteur, controles, surEau, niveauEau = -0.6, hasard = Math.random, doc = globalThis.document, fenetre = globalThis, reglages = {} }) {
  const R = { ...REGLAGES, ...reglages };
  let e = null;          // l'etat de la partie en cours (null : rien)

  // le plus proche de la direction du regard : une eau a portee (d'abord devant, puis de plus en plus de cote)
  const chercherEau = () => {
    const { x, z } = controles.pos; const cap = controles.rot || 0;
    for (const dec of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5, Math.PI]) {
      const a = cap + dec; const sx = Math.sin(a); const sz = Math.cos(a);
      for (const d of [R.portee, R.portee + 1.5, R.portee + 3]) { if (surEau(x + sx * d, z + sz * d) && surEau(x + sx * (d + 1.2), z + sz * (d + 1.2))) return { a, d, x: x + sx * d, z: z + sz * d }; }
    }
    return null;
  };

  // le materiel 3D : canne, fil, flotteur (lumineux : il se voit la nuit), poisson
  const construire = (cible, a) => {
    const g = new Group(); g.name = "peche";
    const canne = new Mesh(new CylinderGeometry(0.015, 0.03, 2.2, 6), matiere(moteur, { color: 0x6b4a2b, roughness: 0.8 }));
    const fil = new Line(new BufferGeometry(), new LineBasicMaterial({ color: 0xf2f2f2 }));
    const flotteur = new Group(); const corps = new Mesh(new SphereGeometry(0.1, 10, 8), lumineux({ color: 0xff3b30, intensite: 1.2 }));
    const tete = new Mesh(new SphereGeometry(0.06, 8, 6), matiere(moteur, { color: 0xffffff, roughness: 0.6 })); tete.position.y = 0.09; flotteur.add(corps, tete);
    const poisson = new Group(); const chair = new Mesh(new SphereGeometry(0.22, 12, 8), matiere(moteur, { color: 0x7fb2d6, roughness: 0.35, metalness: 0.3 })); chair.scale.set(1.7, 0.7, 0.6);
    const queue = new Mesh(new ConeGeometry(0.16, 0.3, 6), matiere(moteur, { color: 0x5e93b8, roughness: 0.4 })); queue.rotation.z = Math.PI / 2; queue.position.x = -0.46;
    poisson.add(chair, queue); poisson.visible = false;
    for (const o of [canne, fil, flotteur, poisson]) o.userData.sansOmbre = true;
    fil.frustumCulled = false; g.add(canne, fil, flotteur, poisson); flotteur.visible = false; moteur.scene.add(g);
    return { g, canne, fil, flotteur, poisson, a, cible };
  };

  const tracerFil = (fil, creux, main, bout) => {          // fil tendu de la pointe de la canne au flotteur, avec un leger creux
    const p = []; const N = 8;
    for (let i = 0; i <= N; i++) { const t = i / N; p.push(main.x + (bout.x - main.x) * t, main.y + (bout.y - main.y) * t - Math.sin(Math.PI * t) * 0.35 * (1 - creux), main.z + (bout.z - main.z) * t); }
    fil.geometry.setAttribute("position", new Float32BufferAttribute(p, 3)); fil.geometry.computeBoundingSphere();
  };

  const enleverBouton = () => { e?.bouton?.remove(); };
  const nettoyer = () => {
    if (!e) return; const m = e; e = null;
    fenetre?.removeEventListener?.("keydown", m.touche); fenetre?.removeEventListener?.("pointerdown", m.pointeur);
    m.bouton?.remove(); m.mat.g.parent?.remove(m.mat.g);
    for (const o of m.mat.g.children) { o.geometry?.dispose?.(); const mt = o.material; if (mt) (Array.isArray(mt) ? mt : [mt]).forEach((x) => x.dispose?.()); o.traverse?.((c) => { c.geometry?.dispose?.(); c.material?.dispose?.(); }); }
  };

  const lancerEssai = () => { e.phase = "lance"; e.t = 0; e.attente = R.attenteMin + hasard() * (R.attenteMax - R.attenteMin); e.mat.flotteur.visible = false; e.mat.poisson.visible = false; e.s.afficher(`Essai ${e.s.fait + 1}/${e.s.essais} · lancez…`); };
  const resultat = (reussi, texte) => {
    e.reussi = reussi; e.phase = reussi ? "sortie" : "rate"; e.t = 0;
    e.s.marquer(reussi, texte);
  };
  // l'action du joueur (Espace, E, toucher) : ferrer
  const ferrer = () => {
    if (!e) return false;
    if (e.phase === "attente") { resultat(false, "Trop tôt, le poisson s'est méfié !"); return true; }
    if (e.phase === "touche") { resultat(true, "Ferré ! Un poisson !"); return true; }
    return false;
  };

  const fabrique = (s) => {
    const cible = chercherEau(); if (!cible) throw new Error("pas d'eau devant");          // (activites-monde.js retombe alors sur la jauge)
    controles.rot = cible.a;          // le personnage se tourne vers l'eau
    const mat = construire(cible, cible.a); const surFin = () => nettoyer();
    s.surFin = surFin; s.surAbandon = surFin;
    const ancien = e; if (ancien) nettoyer();
    e = { s, mat, phase: "lance", t: 0, attente: 0, reussi: false, tFin: 0 };
    e.touche = (ev) => { if (ev?.code === "Space" || ev?.code === "KeyE" || ev?.key === " ") { ev.preventDefault?.(); ferrer(); } };
    e.pointeur = (ev) => { if (ev?.target?.closest?.(".monde-activite-score")) return; ferrer(); };
    fenetre?.addEventListener?.("keydown", e.touche); fenetre?.addEventListener?.("pointerdown", e.pointeur);
    if (doc) {          // le gros bouton du telephone (aucun style ecrit par le code : la classe est dans villa.css)
      const b = doc.createElement("button"); b.className = "monde-bouton monde-bouton-large monde-bouton-plein monde-peche-bouton"; b.textContent = "🎣 Ferrer"; b.addEventListener?.("click", (ev) => { ev.stopPropagation?.(); ferrer(); }); doc.body.append(b); e.bouton = b;
    }
    lancerEssai();
  };
  enMonde.enregistrer("peche", fabrique);

  // chaque image : t en secondes (temps du jeu, croissant)
  let dernier = null;
  const maj = (t) => {
    const dt = dernier == null ? 0 : Math.max(0, Math.min(0.25, t - dernier)); dernier = t; if (!e) return; avancer(dt, t);
  };
  const avancer = (dt, t = 0) => {
    const m = e.mat; const { cible } = m; e.t += dt;
    const main = { x: controles.pos.x + Math.sin(cible.a) * 0.5, y: (controles.y || 0) + 1.6, z: controles.pos.z + Math.cos(cible.a) * 0.5 };
    m.canne.position.set(controles.pos.x + Math.sin(cible.a) * 0.45, (controles.y || 0) + 1.0, controles.pos.z + Math.cos(cible.a) * 0.45);
    m.canne.rotation.set(Math.cos(cible.a) * -0.9, 0, Math.sin(cible.a) * 0.9);          // inclinee vers l'eau
    const bout = { x: cible.x, y: niveauEau, z: cible.z }; const flot = m.flotteur; const poisson = m.poisson;
    if (e.phase === "lance") {          // le flotteur part en arc de la main a l'eau
      const k = Math.min(1, e.t / R.lancer); flot.visible = true;
      flot.position.set(main.x + (cible.x - main.x) * k, main.y + (niveauEau - main.y) * k + Math.sin(Math.PI * k) * 1.6, main.z + (cible.z - main.z) * k);
      tracerFil(m.fil, k, main, flot.position); m.canne.rotation.x += Math.sin(Math.PI * k) * 0.35 * Math.cos(cible.a);
      if (k >= 1) { e.phase = "attente"; e.t = 0; e.s.afficher(`Essai ${e.s.fait + 1}/${e.s.essais} · patience… ferrez quand ça plonge`); }
    } else if (e.phase === "attente") {
      flot.position.set(bout.x, niveauEau + 0.04 + Math.sin(t * 3 + e.s.fait) * 0.02, bout.z); tracerFil(m.fil, 0.5, main, flot.position);
      if (e.t >= e.attente) { e.phase = "touche"; e.t = 0; e.s.afficher("Ça mord ! Ferrez !"); }
    } else if (e.phase === "touche") {          // le flotteur plonge par saccades
      flot.position.set(bout.x, niveauEau - 0.12 - Math.abs(Math.sin(e.t * 18)) * 0.08, bout.z); tracerFil(m.fil, 0.9, main, flot.position);
      if (e.t >= R.fenetre) resultat(false, "Trop tard, il s'est échappé !");
    } else if (e.phase === "sortie") {          // le poisson jaillit de l'eau, en arc, vers le personnage
      const k = Math.min(1, e.t / R.sortie); flot.visible = false; poisson.visible = true;
      poisson.position.set(cible.x + (main.x - cible.x) * k * 0.8, niveauEau + Math.sin(Math.PI * k) * 1.7 + k * 0.9, cible.z + (main.z - cible.z) * k * 0.8);
      poisson.rotation.set(0, cible.a + Math.PI / 2, Math.sin(k * 12) * 0.4); tracerFil(m.fil, 1, main, poisson.position);
      if (k >= 1) { e.phase = "pause"; e.t = 0; poisson.visible = false; }
    } else if (e.phase === "rate") {
      if (e.t >= R.pause) e.phase = "pause", e.t = 0;
    }
    if (e.phase === "pause") {
      flot.visible = false; poisson.visible = false;
      if (e.s.fait >= e.s.essais) { e.phase = "fini"; e.t = 0; e.s.afficher(`Pêche terminée · score ${e.s.score}/3`); }
      else if (e.t >= 0.3) lancerEssai();
    } else if (e.phase === "fini" && e.t >= R.fin) e.s.finir();
  };

  return { maj, ferrer, actif: () => Boolean(e), phase: () => e?.phase ?? null, avancer: (dt) => { if (e) avancer(dt); } };
}
