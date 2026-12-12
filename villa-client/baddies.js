// Le pavillon Baddies dessine ici (hors de Blender) : murs roses, porte, pergola, neons, canapes en velours,
// coiffeuse a miroir lumineux, tapis, plantes et boule a facettes. Le plan (murs, porte, places) vient de
// lib/jeux/baddies.js ; la porte s'ouvre pour les membres acceptees (et l'admin), comme au pavillon du Fondateur.
import { BoxGeometry, CapsuleGeometry, CircleGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry } from "three";
import { PAVILLON, PORTE } from "../lib/jeux/baddies.js";

const HAUT = 3.4;

export function construireBaddies(parent, plan) {
  const g = new Group();
  const { x0, x1, z0, z1 } = PAVILLON;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const m = (couleur, rugosite = 0.6, extra = {}) => new MeshStandardMaterial({ color: couleur, roughness: rugosite, ...extra });
  const boite = (mat, l, h, p, x, y, z, rot = 0) => { const b = new Mesh(new BoxGeometry(l, h, p), mat); b.position.set(x, y, z); b.rotation.y = rot; b.castShadow = b.receiveShadow = true; g.add(b); return b; };

  // ---- sol : un carrelage rose poudre, brillant
  const sol = new Mesh(new PlaneGeometry(x1 - x0, z1 - z0), m("#F6C9DD", 0.28, { metalness: 0.05 }));
  sol.rotation.x = -Math.PI / 2;
  sol.position.set(cx, 0.012, cz);
  sol.receiveShadow = true;
  g.add(sol);
  // ---- murs : blanc rose dehors, fuchsia doux dedans ; la porte a l'est
  const mur = m("#FBE3EE", 0.8);
  const e = 0.3;
  boite(mur, x1 - x0 + e, HAUT, e, cx, HAUT / 2, z0);
  boite(mur, x1 - x0 + e, HAUT, e, cx, HAUT / 2, z1);
  boite(mur, e, HAUT, z1 - z0, x0, HAUT / 2, cz);
  const bas = PORTE.z - PORTE.largeur / 2;
  const haut = PORTE.z + PORTE.largeur / 2;
  boite(mur, e, HAUT, bas - z0, x1, HAUT / 2, (z0 + bas) / 2);
  boite(mur, e, HAUT, z1 - haut, x1, HAUT / 2, (haut + z1) / 2);
  boite(mur, e, HAUT - 2.6, PORTE.largeur, x1, 2.6 + (HAUT - 2.6) / 2, PORTE.z);   // le linteau
  // un bandeau fuchsia a l'interieur, a hauteur d'epaule, et un neon qui fait le tour en haut des murs
  const fuchsia = m("#E64C9A", 0.5);
  const neon = new MeshBasicMaterial({ color: "#FF7AC8", toneMapped: false });
  for (const [l, p, x, z] of [[x1 - x0 - 0.3, 0.02, cx, z0 + 0.16], [x1 - x0 - 0.3, 0.02, cx, z1 - 0.16], [0.02, z1 - z0 - 0.3, x0 + 0.16, cz]]) {
    boite(fuchsia, l, 1.2, p, x, 0.6, z);
    boite(neon, l, 0.05, p + 0.02, x, HAUT - 0.12, z);
  }
  // dehors : une corniche rose tout autour, et le bas des murs fuchsia
  const rose = m("#FF7AC0", 0.45);
  boite(rose, x1 - x0 + 0.5, 0.22, z1 - z0 + 0.5, cx, HAUT - 0.05, cz).receiveShadow = false;
  for (const [l, p, x, z] of [[x1 - x0 + 0.34, 0.34, cx, z0], [x1 - x0 + 0.34, 0.34, cx, z1], [0.34, z1 - z0, x0, cz], [0.34, bas - z0, x1, (z0 + bas) / 2], [0.34, z1 - haut, x1, (haut + z1) / 2]]) {
    boite(fuchsia, l, 0.35, p, x, 0.175, z);
  }
  // ---- une pergola en guise de toit (on voit le ciel, la camera passe)
  const blanc = m("#FFFFFF", 0.4);
  for (let x = x0 + 0.8; x < x1; x += 1.6) boite(blanc, 0.12, 0.16, z1 - z0 + 0.3, x, HAUT + 0.08, cz);
  boite(blanc, x1 - x0 + 0.3, 0.16, 0.14, cx, HAUT + 0.08, z0);
  boite(blanc, x1 - x0 + 0.3, 0.16, 0.14, cx, HAUT + 0.08, z1);

  // ---- canapes en velours rose (le plan donne leur place)
  const velours = m("#FF4FA3", 0.95);
  const coussin = m("#FFD1E8", 0.9);
  for (const c of plan.objets.filter((o) => o.type === "canape_baddies")) {
    const s = new Group();
    const l = c.largeur;
    const assise = new Mesh(new BoxGeometry(l, 0.42, 0.9), velours);
    assise.position.y = 0.21;
    const dos = new Mesh(new CapsuleGeometry(0.2, l - 0.4, 6, 12), velours);
    dos.rotation.z = Math.PI / 2;
    dos.position.set(0, 0.7, 0.36);
    s.add(assise, dos);
    for (const cote of [-1, 1]) {
      const bras = new Mesh(new CapsuleGeometry(0.16, 0.6, 6, 12), velours);
      bras.rotation.x = Math.PI / 2;
      bras.position.set(cote * (l / 2 - 0.1), 0.5, 0);
      s.add(bras);
    }
    for (let k = 0; k < Math.round(l / 1.1); k++) {
      const cu = new Mesh(new SphereGeometry(0.2, 16, 10), coussin);
      cu.scale.set(1, 0.9, 0.45);
      cu.position.set((k - (Math.round(l / 1.1) - 1) / 2) * 0.9, 0.62, 0.2);
      s.add(cu);
    }
    s.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    s.position.set(c.x, 0, c.z);
    s.rotation.y = c.rot + Math.PI;   // le dossier contre le mur
    g.add(s);
  }
  // ---- tapis rond moelleux et table ronde doree
  const tapis = new Mesh(new CircleGeometry(1.6, 48), m("#FFF1F7", 1));
  tapis.rotation.x = -Math.PI / 2;
  tapis.position.set(-42.5, 0.02, 29.4);
  tapis.receiveShadow = true;
  g.add(tapis);
  const or = m("#E8B04B", 0.25, { metalness: 0.9 });
  const plateau = new Mesh(new CylinderGeometry(0.55, 0.55, 0.05, 32), m("#FFFFFF", 0.15));
  plateau.position.set(-42.5, 0.48, 29.6);
  const pied = new Mesh(new CylinderGeometry(0.06, 0.25, 0.46, 16), or);
  pied.position.set(-42.5, 0.23, 29.6);
  g.add(plateau, pied);
  // ---- la coiffeuse : un plateau blanc, un grand miroir entoure d'ampoules
  boite(blanc, 1.8, 0.06, 0.45, -40.6, 0.78, 24.45);
  for (const dx of [-0.8, 0.8]) boite(blanc, 0.06, 0.78, 0.4, -40.6 + dx, 0.39, 24.45);
  const miroir = new Mesh(new PlaneGeometry(1.2, 1.0), m("#DDE6EE", 0.04, { metalness: 1 }));
  miroir.position.set(-40.6, 1.55, 24.2);
  g.add(miroir);
  const ampoule = new MeshBasicMaterial({ color: "#FFF4DA", toneMapped: false });
  const bulbe = new SphereGeometry(0.045, 10, 8);
  for (let k = 0; k < 6; k++) {
    for (const [x, y] of [[-40.6 - 0.66, 1.1 + k * 0.18], [-40.6 + 0.66, 1.1 + k * 0.18], [-40.6 - 0.5 + k * 0.2, 2.1]]) {
      const b = new Mesh(bulbe, ampoule);
      b.position.set(x, y, 24.22);
      g.add(b);
    }
  }
  // ---- plantes (pots blancs, feuillage vert tendre)
  const feuille = m("#5FAE6E", 0.8);
  for (const [x, z] of [[-45.9, 24.6], [-39.1, 32.4]]) {
    const pot = new Mesh(new CylinderGeometry(0.3, 0.22, 0.5, 20), blanc);
    pot.position.set(x, 0.25, z);
    g.add(pot);
    for (let k = 0; k < 5; k++) {
      const f = new Mesh(new SphereGeometry(0.28, 12, 10), feuille);
      f.position.set(x + Math.cos(k * 1.3) * 0.15, 0.75 + k * 0.14, z + Math.sin(k * 1.3) * 0.15);
      f.castShadow = true;
      g.add(f);
    }
  }
  // ---- la boule a facettes, qui tourne sous la pergola
  const boule = new Mesh(new IcosahedronGeometry(0.32, 1), m("#F2F2F7", 0.08, { metalness: 1, flatShading: true }));
  boule.position.set(cx, HAUT - 0.55, cz);
  const fil = new Mesh(new CylinderGeometry(0.008, 0.008, 0.4), m("#AAAAAA"));
  fil.position.set(cx, HAUT - 0.2, cz);
  g.add(boule, fil);

  parent.add(g);
  return {
    maj(t) {
      boule.rotation.y = t * 0.6;
    },
  };
}
