// VITESSE jouee DANS le monde 3D (plan B4) : un petit parcours de bornes lumineuses balise depuis le repere de l'activite, a franchir DANS L'ORDRE,
// au volant si le joueur conduit, sinon a pied. Chrono dans le petit affichage de B1 ; score 0 a 3 selon le temps, envoye par activites-monde.js (finir).
// Les circuits chronometres existants (`circuits`, monde-course-*, juge par le serveur) ne sont pas touches : ce genre ne sert que les reperes de vitesse sans circuit.
// Le serveur borne le score, exige la place, le delai et le plafond du jour (monde-activite) ; ici une borne sautee ne compte jamais : la course ne finit pas.
import { Group, Mesh, CylinderGeometry, BoxGeometry } from "three";
import { matiere, lumineux } from "./graphisme.js";

export const REGLAGES = { nb: 5, pas: 26, lateral: 12, rayon: 6, vitessePied: 6.5, vitesseVolant: 16, vitesseMax: 45, limite: 90, fin: 1.4 };
// temps de reference = longueur / vitesse ; 3 etoiles dans le temps de reference, 2 jusqu'a 1,4 fois, 1 jusqu'a 2,2 fois, sinon 0
export const SEUILS = [1, 1.4, 2.2];
export function scoreTemps(longueur, secondes, volant = false, R = REGLAGES) {
  if (!(secondes > 0) || !(longueur > 0)) return 0;
  if (secondes < longueur / R.vitesseMax) return 0;          // plus vite que possible : rien
  const par = longueur / (volant ? R.vitesseVolant : R.vitessePied);
  return secondes <= par * SEUILS[0] ? 3 : secondes <= par * SEUILS[1] ? 2 : secondes <= par * SEUILS[2] ? 1 : 0;
}
// les bornes : depuis (x, z) dans la direction cap (0 = +z), en S doux ; renvoie { bornes: [{x, z}], longueur }
export function tracerParcours(x, z, cap, R = REGLAGES) {
  const sx = Math.sin(cap); const sz = Math.cos(cap); const bornes = []; let longueur = 0; let px = x; let pz = z;
  for (let i = 1; i <= R.nb; i++) {
    const d = i * R.pas; const l = Math.sin(i * 1.3) * R.lateral;
    const bx = x + sx * d + sz * l; const bz = z + sz * d - sx * l; bornes.push({ x: bx, z: bz }); longueur += Math.hypot(bx - px, bz - pz); px = bx; pz = bz;
  }
  return { bornes, longueur };
}

// moteur : { scene, qualite } ; controles : { pos, rot, bloque } ; auVolant() : le joueur conduit-il ? ; hauteur(x, z) : le sol (monde)
export function brancherVitesse({ enMonde, moteur, controles, auVolant = () => false, hauteur = () => 0, reglages = {} }) {
  const R = { ...REGLAGES, ...reglages };
  let e = null;

  const nettoyer = () => {
    if (!e) return; const m = e; e = null;
    const g = m.mat.g; g.parent?.remove(g); g.traverse?.((c) => { c.geometry?.dispose?.(); });
    for (const k of Object.values(m.mat.mats)) k.dispose?.();
  };

  const construire = (bornes, cap) => {
    const mats = { courant: lumineux({ color: 0x35e07a, intensite: 1.6 }), attente: lumineux({ color: 0xffa626, intensite: 0.7 }), passe: matiere(moteur, { color: 0x6b7280, roughness: 0.8 }), pied: matiere(moteur, { color: 0x2b2f36, roughness: 0.6, metalness: 0.4 }) };
    const g = new Group(); g.name = "vitesse"; const portes = [];
    bornes.forEach((b, i) => {
      const p = new Group(); const y = hauteur(b.x, b.z); p.position.set(b.x, y, b.z);
      const [nx, nz] = i + 1 < bornes.length ? [bornes[i + 1].x - b.x, bornes[i + 1].z - b.z] : [Math.sin(cap), Math.cos(cap)]; p.rotation.y = Math.atan2(nx, nz);
      const d = new Mesh(new CylinderGeometry(0.12, 0.16, 3, 8), mats.pied); d.position.set(-R.rayon * 0.5, 1.5, 0);
      const f = new Mesh(new CylinderGeometry(0.12, 0.16, 3, 8), mats.pied); f.position.set(R.rayon * 0.5, 1.5, 0);
      const barre = new Mesh(new BoxGeometry(R.rayon, 0.35, 0.35), mats.attente); barre.position.y = 3.1; barre.userData.sansOmbre = true;
      p.add(d, f, barre); g.add(p); portes.push({ barre });
    });
    moteur.scene.add(g); return { g, mats, portes };
  };
  const colorier = () => { e.mat.portes.forEach((p, i) => { p.barre.material = i < e.suivante ? e.mat.mats.passe : i === e.suivante ? e.mat.mats.courant : e.mat.mats.attente; }); };

  const fabrique = (s) => {
    if (e) nettoyer();
    const cap = controles.rot || 0; const { x, z } = controles.pos; const { bornes, longueur } = tracerParcours(x, z, cap, R);
    s.surFin = nettoyer; s.surAbandon = nettoyer;
    if (controles) controles.bloque = false;          // on COURT : le personnage (ou la voiture) reste libre
    e = { s, bornes, longueur, volant: Boolean(auVolant()), suivante: 0, t0: null, fini: false, tFin: 0, mat: construire(bornes, cap) };
    colorier(); s.afficher(`${e.volant ? "Au volant" : "À pied"} · borne 1/${bornes.length} · foncez !`);
  };
  enMonde.enregistrer("vitesse", fabrique);

  // chaque image : t = temps du jeu (secondes), x / z = position du joueur (monde)
  const maj = (t, x = controles.pos.x, z = controles.pos.z) => {
    if (!e) return; if (e.t0 == null) e.t0 = t; const s = t - e.t0;
    if (e.fini) { if (t - e.tFin >= R.fin) e.s.finir(e.score); return; }
    if (s > R.limite) { e.s.abandonner(); return; }          // trop long : rien n'est envoye
    const b = e.bornes[e.suivante];
    if (Math.hypot(x - b.x, z - b.z) <= R.rayon) {          // seule la borne attendue compte (une borne sautee ne valide rien)
      e.suivante++;
      if (e.suivante >= e.bornes.length) { e.fini = true; e.tFin = t; e.score = scoreTemps(e.longueur, s, e.volant, R); e.s.afficher(`Arrivée en ${s.toFixed(1)} s · score ${e.score}/3`); colorier(); return; }
      colorier();
    }
    e.s.afficher(`⏱️ ${s.toFixed(1)} s · borne ${Math.min(e.suivante + 1, e.bornes.length)}/${e.bornes.length}`);
  };
  return { maj, actif: () => Boolean(e), bornes: () => e?.bornes ?? [], suivante: () => e?.suivante ?? 0, longueur: () => e?.longueur ?? 0, volant: () => Boolean(e?.volant), fini: () => Boolean(e?.fini) };
}
