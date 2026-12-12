// Les appareils ajoutes a la salle de sport (dessines ici, sans passer par Blender) : un rameur, une barre de
// traction et un rack a squat. Chacun devient un objet du plan (pour « Interagir »), un obstacle (on ne le
// traverse pas) et une seance d'exercice (voir activites.js).
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from "three";

const NOIR = new MeshStandardMaterial({ color: "#1C1F24", roughness: 0.6, metalness: 0.3 });
const ACIER = new MeshStandardMaterial({ color: "#B8BEC6", roughness: 0.3, metalness: 0.85 });
const ROUGE = new MeshStandardMaterial({ color: "#C0392B", roughness: 0.5 });
const BOIS = new MeshStandardMaterial({ color: "#8B5A2B", roughness: 0.7 });

// ou on les pose (places libres de la salle de sport, verifiees sur le plan)
export const APPAREILS = [
  { type: "rameur", x: -31.5, z: 11.5, rot: Math.PI / 2 },
  { type: "traction", x: -28.8, z: 12.3, rot: Math.PI },
  { type: "squat", x: -28.8, z: 9.4, rot: Math.PI },
];

const boite = (g, mat, l, h, p, x, y, z) => { const m = new Mesh(new BoxGeometry(l, h, p), mat); m.position.set(x, y, z); g.add(m); return m; };
const cylindre = (g, mat, r, h, x, y, z, rx = 0, rz = 0) => { const m = new Mesh(new CylinderGeometry(r, r, h, 18), mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); g.add(m); return m; };

function rameur() {
  const g = new Group();
  boite(g, ACIER, 0.12, 0.06, 2.3, 0, 0.3, 0);                 // le rail
  boite(g, NOIR, 0.5, 0.1, 0.12, 0, 0.12, -1.05);              // pieds
  boite(g, NOIR, 0.5, 0.1, 0.12, 0, 0.12, 1.0);
  const siege = boite(g, NOIR, 0.36, 0.08, 0.4, 0, 0.38, -0.3);
  cylindre(g, NOIR, 0.3, 0.14, 0, 0.42, 1.0, 0, Math.PI / 2);   // le volant d'inertie
  boite(g, ROUGE, 0.44, 0.04, 0.24, 0, 0.36, 0.62);            // repose-pieds
  const poignee = boite(g, ACIER, 0.5, 0.04, 0.04, 0, 0.55, 0.75);
  g.userData = { siege, poignee };
  return { g, obstacle: { forme: "rect", l: 0.6, p: 2.4 } };
}

function traction() {
  const g = new Group();
  for (const x of [-0.65, 0.65]) boite(g, NOIR, 0.1, 2.45, 0.1, x, 1.22, 0);
  for (const x of [-0.65, 0.65]) boite(g, NOIR, 0.12, 0.06, 0.9, x, 0.03, 0);
  cylindre(g, ACIER, 0.025, 1.4, 0, 2.35, 0, 0, Math.PI / 2);   // la barre
  return { g, obstacles: [{ forme: "cercle", dx: -0.65, dz: 0, r: 0.12 }, { forme: "cercle", dx: 0.65, dz: 0, r: 0.12 }] };
}

function squat() {
  const g = new Group();
  for (const x of [-0.8, 0.8]) {
    boite(g, NOIR, 0.08, 2.0, 0.08, x, 1.0, -0.35);
    boite(g, NOIR, 0.08, 2.0, 0.08, x, 1.0, 0.35);
    boite(g, NOIR, 0.08, 0.06, 0.8, x, 0.03, 0);
    boite(g, ACIER, 0.12, 0.04, 0.12, x, 1.3, 0.3);            // les crochets
  }
  boite(g, BOIS, 1.9, 0.03, 1.6, 0, 0.015, 0);                 // le plateau
  // la barre chargee : elle descend et remonte avec le joueur (voir activites.js)
  const barre = new Group();
  cylindre(barre, ACIER, 0.018, 2.0, 0, 0, 0, 0, Math.PI / 2);
  for (const x of [-0.78, 0.78]) cylindre(barre, NOIR, 0.22, 0.06, x, 0, 0, 0, Math.PI / 2);
  for (const x of [-0.7, 0.7]) cylindre(barre, ROUGE, 0.17, 0.05, x, 0, 0, 0, Math.PI / 2);
  barre.position.set(0, 1.35, 0.3);
  g.add(barre);
  g.userData = { barre, hautBarre: 1.35 };
  return { g, obstacles: [-0.8, 0.8].flatMap((x) => [{ forme: "cercle", dx: x, dz: -0.35, r: 0.08 }, { forme: "cercle", dx: x, dz: 0.35, r: 0.08 }]) };
}

const FABRIQUES = { rameur, traction, squat };

// Pose les appareils dans la scene et dans le plan (a appeler avant l'inscription des objets interactifs).
export function ajouterAppareils(moteur, monde) {
  for (const a of APPAREILS) {
    const { g, obstacle, obstacles } = FABRIQUES[a.type]();
    g.position.set(a.x, 0, a.z);
    g.rotation.y = a.rot;
    g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });   // ombres du soleil (qualite haute)
    moteur.scene.add(g);
    const o = { ...a, appareil: true, modele: g };
    monde.plan.objets.push(o);
    const c = Math.cos(a.rot);
    const s = Math.sin(a.rot);
    if (obstacle) monde.collisions.ajouterObstacle({ ...obstacle, x: a.x, z: a.z, rot: a.rot });
    for (const ob of obstacles || []) {
      // decalage dans le repere de l'appareil -> repere du monde
      monde.collisions.ajouterObstacle({ forme: ob.forme, r: ob.r, x: a.x + ob.dx * c + ob.dz * s, z: a.z - ob.dx * s + ob.dz * c });
    }
  }
}
