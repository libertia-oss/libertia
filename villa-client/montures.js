// Les MONTURES des pays : le cheval (location aux ecuries, vrai cheval qu'on monte et qui galope dans toute la ville) et le quad (location
// aux pistes). Tout est dessine ICI, en code (formes arrondies, aucune licence tierce) ; conduite.js les appelle comme les autres
// vehicules (creerVehicule : MODELES.cheval-*, quad-*). Le cheval marche sur ses pattes : `userData.pattes` (une liste de { pivot, genou,
// phase }) est animee par `animerPattes` selon la vitesse (pas, trot, galop) ; le quad a de vraies roues (`roues`, `avant`).
// Les regles (prix, duree, codes) sont dans lib/jeux/chevaux.js ; la physique reste celle de conduite.js (reglages du cheval, du quad).
import { instanceAnimal } from "./animaux-3d.js";
import { BoxGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from "three";

const HAUT = new Vector3(0, 1, 0);
const mat = (c, extra = {}) => new MeshStandardMaterial({ color: c, roughness: 0.78, metalness: 0, ...extra });
// un cylindre de a vers b, de rayons ra (en a) et rb (en b)
function segment(a, b, ra, rb, materiau, seg = 8) {
  const d = new Vector3().subVectors(b, a);
  const m = new Mesh(new CylinderGeometry(rb, ra, d.length(), seg), materiau);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(HAUT, d.clone().normalize());
  m.castShadow = true;
  return m;
}
const ombre = (m) => { m.castShadow = true; return m; };
// pose un maillage (la position d'un objet three ne se remplace pas : on la regle)
const P = (m, x, y, z, sx = 1, sy = 1, sz = 1) => { m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };

// ---------------------------------------------------------------- le cheval
// robes : couleur du corps, de la crinniere (crins), du bas des pattes
export const ROBES = {
  sable: { corps: "#C9A46B", crins: "#6B4B2A", bas: "#B58E55" },
  noir: { corps: "#1F1F22", crins: "#0E0E10", bas: "#161618" },
  blanc: { corps: "#E9E6DF", crins: "#C9C4B8", bas: "#DAD6CB" },
  alezan: { corps: "#B5651D", crins: "#4A2810", bas: "#9A5418" },
  pie: { corps: "#EFE6D6", crins: "#3A2616", bas: "#EFE6D6", taches: "#6B3F1F" },
};
export function construireCheval(g, robe = "alezan", sellerie = "#7A3B2A") {
  const R = ROBES[robe] || ROBES.alezan;
  const corps = mat(R.corps);
  const crins = mat(R.crins);
  const bas = mat(R.bas);
  const sabot = mat("#2A2420", { roughness: 0.5 });
  const cuir = mat(sellerie, { roughness: 0.55 });
  const tapis = mat("#C0392B");
  // le corps : une capsule couchee (poitrail a l'avant, croupe a l'arriere), plus un garrot et une croupe qui l'arrondissent
  const tronc = ombre(new Mesh(new CapsuleGeometry(0.3, 0.62, 6, 14), corps));
  tronc.rotation.x = Math.PI / 2; tronc.position.set(0, 1.0, 0); tronc.scale.set(1, 1, 0.9);
  g.add(tronc);
  g.add(P(ombre(new Mesh(new SphereGeometry(0.31, 12, 10), corps)), 0, 1.0, 0.5));      // le poitrail
  g.add(P(ombre(new Mesh(new SphereGeometry(0.32, 12, 10), corps)), 0, 1.02, -0.5));    // la croupe
  if (R.taches) for (const [x, y, z, r] of [[0.18, 1.12, 0.1, 0.16], [-0.2, 1.05, -0.3, 0.2], [0.22, 0.95, -0.42, 0.14]]) g.add(P(new Mesh(new SphereGeometry(r, 8, 6), mat(R.taches)), x, y, z, 0.5, 1, 1));
  // l'encolure, la tete, le museau, les oreilles
  g.add(segment(new Vector3(0, 1.12, 0.55), new Vector3(0, 1.58, 0.86), 0.2, 0.12, corps));
  const tete = new Group();
  tete.position.set(0, 1.6, 0.9);
  tete.rotation.x = 0.5;
  const crane = ombre(new Mesh(new CapsuleGeometry(0.1, 0.3, 5, 10), corps));
  crane.rotation.x = 0.0; crane.position.set(0, -0.08, 0.05);
  tete.add(crane);
  const museau = ombre(new Mesh(new SphereGeometry(0.095, 10, 8), bas));
  museau.position.set(0, -0.28, 0.07); museau.scale.set(1, 1.1, 1.05);
  tete.add(museau);
  for (const s of [-1, 1]) {
    const oreille = new Mesh(new ConeGeometry(0.035, 0.12, 5), corps);
    oreille.position.set(s * 0.065, 0.12, -0.02); oreille.rotation.z = -s * 0.15;
    tete.add(oreille);
    const oeil = new Mesh(new SphereGeometry(0.018, 6, 5), mat("#0B0B0C", { roughness: 0.2 }));
    oeil.position.set(s * 0.095, 0.0, 0.09);
    tete.add(oeil);
  }
  g.add(tete);
  // la crinniere (petits blocs le long de l'encolure) et la queue
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const p = new Vector3(0, 1.16 + t * 0.46 + 0.1, 0.52 + t * 0.34 - 0.1);
    const c = new Mesh(new BoxGeometry(0.05, 0.16, 0.08), crins);
    c.position.copy(p); c.rotation.x = -0.35;
    g.add(c);
  }
  const queue = new Group();
  queue.position.set(0, 1.05, -0.8);
  queue.rotation.x = 0.55;
  queue.add(P(new Mesh(new ConeGeometry(0.09, 0.62, 7), crins), 0, -0.3, 0));
  g.add(queue);
  // la selle : un tapis rouge, la selle de cuir, deux etriers
  g.add(P(ombre(new Mesh(new BoxGeometry(0.5, 0.05, 0.55), tapis)), 0, 1.3, 0.15));
  g.add(P(ombre(new Mesh(new BoxGeometry(0.38, 0.09, 0.42), cuir)), 0, 1.36, 0.12));
  g.add(P(ombre(new Mesh(new BoxGeometry(0.34, 0.12, 0.08), cuir)), 0, 1.42, -0.08));       // le troussequin
  for (const s of [-1, 1]) g.add(P(new Mesh(new BoxGeometry(0.03, 0.2, 0.03), cuir), s * 0.34, 1.12, 0.15));
  // les quatre pattes : un pivot a l'epaule / la hanche, une cuisse, un genou, un canon, un sabot
  g.userData.pattes = [];
  for (const [x, z, phase] of [[0.17, 0.46, 0], [-0.17, 0.46, Math.PI], [0.17, -0.46, Math.PI], [-0.17, -0.46, 0]]) {
    const pivot = new Group();
    pivot.position.set(x, 0.86, z);
    pivot.add(segment(new Vector3(0, 0, 0), new Vector3(0, -0.4, 0), 0.1, 0.065, corps));
    const genou = new Group();
    genou.position.set(0, -0.4, 0);
    genou.add(segment(new Vector3(0, 0, 0), new Vector3(0, -0.38, 0), 0.055, 0.045, bas));
    genou.add(P(ombre(new Mesh(new CylinderGeometry(0.055, 0.07, 0.08, 8), sabot)), 0, -0.42, 0));
    pivot.add(genou);
    g.add(pivot);
    g.userData.pattes.push({ pivot, genou, phase, avant: z > 0 });
  }
  g.userData.queue = queue;
  g.userData.tete = tete;
  // le vrai cheval anime (Quaternius, CC0) : il remplace le corps dessine des qu'il est charge ; la selle (tapis, selle, etriers)
  // reste et se pose sur son dos (dos a 1,3 m) ; ses animations (pas, galop) suivent la vitesse (animerPattes)
  const selle = g.children.filter((o) => o.material === tapis || o.material === cuir);
  const anim = instanceAnimal("horse", { dos: 1.3, teinte: R.corps });
  g.userData.anim = anim;
  anim.pret.then((gr) => {
    for (const o of [...g.children]) if (!selle.includes(o) && o !== gr) o.visible = false;
    g.add(gr);
    g.userData.pattesDessinees = g.userData.pattes;
    g.userData.pattes = [];
  }).catch(() => { g.userData.anim = null; });
  g.userData.cockpit = { x: 0, y: 1.75, z: -0.1 };
  g.userData.phase = 0;
  return g;
}

// le pas, le trot ou le galop selon la vitesse (m/s) ; la phase avance avec la distance parcourue : les pattes ne glissent pas
export function animerPattes(u, vitesse, dt) {
  if (u.anim?.etat.pret) { u.anim.maj(dt, vitesse); return; }      // le vrai cheval anime
  if (!u.pattes) return;
  const v = Math.abs(vitesse);
  u.phase = (u.phase || 0) + dt * (v < 0.3 ? 0 : v < 3 ? 5.5 : v < 8 ? 9 : 12.5);
  const amp = v < 0.3 ? 0 : v < 3 ? 0.42 : v < 8 ? 0.62 : 0.85;          // pas, trot, galop
  const galop = v >= 8;
  for (const p of u.pattes) {
    // au galop, les pattes de devant et de derriere vont par paires ; au trot, en diagonale
    const ph = u.phase + (galop ? (p.avant ? 0 : 0.9) + (p.phase ? 0.35 : 0) : p.phase);
    p.pivot.rotation.x = Math.sin(ph) * amp;
    p.genou.rotation.x = Math.max(0, Math.sin(ph + 1.1)) * amp * 1.3;
  }
  if (u.queue) u.queue.rotation.x = 0.55 + Math.sin(u.phase * 0.5) * 0.12 * (v > 0.3 ? 1 : 0.2) - Math.min(0.5, v * 0.04);
  if (u.tete) u.tete.rotation.x = 0.5 + Math.sin(u.phase * 0.5) * 0.06 * (v > 0.3 ? 1 : 0.2);
  // le dos monte et descend un peu (le cavalier suit : c'est le groupe de l'avatar, pose par vieville.js)
}

// ---------------------------------------------------------------- le quad
// couleur : la carrosserie (selon le pays : sable, neige, rouge de canyon...). Quatre vraies roues larges : `roues` tournent, `avant` braquent.
export function construireQuad(g, couleur = "#EA580C") {
  const carro = mat(couleur, { roughness: 0.4, metalness: 0.25 });
  const noir = mat("#17191C", { roughness: 0.85 });
  const gris = mat("#6B7280", { roughness: 0.4, metalness: 0.6 });
  for (const [x, z] of [[0.52, 0.62], [-0.52, 0.62], [0.52, -0.62], [-0.52, -0.62]]) {
    const roue = new Group();
    const pneu = ombre(new Mesh(new CylinderGeometry(0.34, 0.34, 0.26, 18), noir));
    pneu.rotation.z = Math.PI / 2;
    roue.add(pneu);
    for (let k = 0; k < 6; k++) { const crampon = new Mesh(new BoxGeometry(0.28, 0.05, 0.08), noir); crampon.rotation.x = (k * Math.PI) / 3; crampon.position.set(0, 0, 0); roue.add(crampon); }
    const jante = new Mesh(new CylinderGeometry(0.17, 0.17, 0.28, 10), gris); jante.rotation.z = Math.PI / 2; roue.add(jante);
    roue.position.set(x, 0.34, z);
    g.add(roue);
    g.userData.roues.push(roue);
    if (z > 0) g.userData.avant.push(roue);
  }
  g.add(P(ombre(new Mesh(new BoxGeometry(0.62, 0.22, 1.5), carro)), 0, 0.5, 0));          // le chassis
  g.add(P(ombre(new Mesh(new BoxGeometry(0.5, 0.3, 0.5), carro)), 0, 0.72, 0.5));          // le capot
  g.add(P(ombre(new Mesh(new BoxGeometry(0.4, 0.1, 0.62), noir)), 0, 0.72, -0.18));       // la selle
  g.add(P(ombre(new Mesh(new BoxGeometry(0.7, 0.04, 0.04), gris)), 0, 1.0, 0.32));         // le guidon
  g.add(P(new Mesh(new CylinderGeometry(0.02, 0.02, 0.3, 6), gris), 0, 0.88, 0.34));
  for (const s of [-1, 1]) {
    g.add(P(ombre(new Mesh(new BoxGeometry(0.14, 0.05, 0.62), carro)), s * 0.55, 0.68, 0.62));     // garde-boue
    g.add(P(ombre(new Mesh(new BoxGeometry(0.14, 0.05, 0.62), carro)), s * 0.55, 0.68, -0.62));
  }
  g.add(P(ombre(new Mesh(new BoxGeometry(0.5, 0.05, 0.4), gris)), 0, 0.78, -0.62));        // porte-bagages
  g.userData.cockpit = { x: 0, y: 1.45, z: -0.1 };
  return g;
}
