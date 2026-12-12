// Les bateaux : un jet-ski, une vedette, un voilier, un yacht (et la navette du port). Dessines ici en formes simples (aucun
// fichier a telecharger) ; une physique « arcade » : l'elan, la derive, le virage qui demande de l'erre, la houle, le sillage.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, SRGBColorSpace, BoxGeometry, AdditiveBlending,
} from "three";
import { CATALOGUE } from "../lib/jeux/vehicules-luxe.js";

// codes reseau (comme les autres vehicules : voir conduite.js) et caracteristiques
export const MODELES_BATEAUX = {
  jetski: { nom: "Jet-ski", fichier: null, code: 36, bateau: true, pont: 0.62, barre: -0.35, masse: 380, vmax: 28, acc: 9, virage: 1.8, longueur: 3.2, rayon: 1.2, tirant: 0.2, son: "moto", tangage: 0.2 },
  vedette: { nom: "Vedette rapide", fichier: null, code: 37, bateau: true, pont: 1.2, barre: 0.5, masse: 2600, vmax: 24, acc: 6, virage: 1.15, longueur: 7.2, rayon: 2.2, tirant: 0.3, son: "sport", tangage: 0.16 },
  voilier: { nom: "Voilier", fichier: null, code: 38, bateau: true, pont: 1.2, barre: -2.0, masse: 6500, vmax: 8.5, acc: 1.3, virage: 0.55, longueur: 9.5, rayon: 2.8, tirant: 0.8, son: null, tangage: 0.05 },
  yacht: { nom: "Yacht de luxe", fichier: null, code: 39, bateau: true, pont: 4.1, barre: -2.4, masse: 60000, vmax: 15, acc: 1.6, virage: 0.38, longueur: 22, rayon: 5, tirant: 1.0, son: "diesel", tangage: 0.04 },
  navette: { nom: "Navette maritime", fichier: null, code: 40, bateau: true, pont: 1.7, barre: 1.0, masse: 30000, vmax: 8, acc: 1, virage: 0.4, longueur: 14, rayon: 4, tirant: 0.8, son: "diesel", tangage: 0.03 },
  // le catalogue (lib/jeux/vehicules-luxe.js) : pirogue, runabout en acajou, catamaran, offshore, foiler, superyacht, gigayacht
  ...Object.fromEntries(Object.entries(CATALOGUE).filter(([, d]) => d.sorte === "bateau").map(([k, d]) => [k, { nom: d.nom, fichier: null, code: d.code, bateau: true, forme: d.forme, ...d.jeu }])),
};

// la hauteur de l'eau en (x, z) a l'instant t : une houle douce (en metres)
export const houle = (x, z, t) => 0.1 * Math.sin(0.33 * x + 0.8 * t) + 0.07 * Math.sin(0.5 * z + 1.1 * t + 1.3) + 0.04 * Math.sin(0.9 * (x + z) + 1.7 * t);
export const NIVEAU_EAU = -0.6;
// l'horloge de l'eau (secondes), la meme pour la houle dessinee (eau.js) et pour les bateaux : ils montent et descendent avec les vagues
export const tempsEau = { t: 0 };

// ---------------------------------------------------------------- les dessins
// (« o » mele des options de POSE (rx, ry, rz, seg, materiau) et de matiere : seules celles de la matiere vont au constructeur, sinon
//  three.js avertit « 'rx' is not a property of MeshStandardMaterial »)
const POSE = new Set(["rx", "ry", "rz", "seg", "materiau"]);
const mat = (couleur, o = {}) => new MeshStandardMaterial({ color: couleur, roughness: 0.45, metalness: 0.15, ...Object.fromEntries(Object.entries(o).filter(([k]) => !POSE.has(k))) });
const verre = () => new MeshStandardMaterial({ color: "#9CC8DD", roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.55, depthWrite: false });
function boite(g, l, h, p, couleur, x, y, z, o = {}) {
  const m = new Mesh(new BoxGeometry(l, h, p), o.materiau || mat(couleur, o));
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
  return m;
}
function cyl(g, r1, r2, h, couleur, x, y, z, o = {}) {
  const m = new Mesh(new CylinderGeometry(r1, r2, h, o.seg || 12), o.materiau || mat(couleur, o));
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.rz) m.rotation.z = o.rz;
  m.castShadow = true;
  g.add(m);
  return m;
}
// une coque : le plan (pointe a l'avant, +z) extrude en hauteur, bords arrondis. L : longueur, W : largeur maxi, H : hauteur
function coque(L, W, H, couleur, y0 = 0, finesse = 0.34) {
  const s = new Shape();
  const demi = W / 2;
  // contour vu de dessus, en (x, -z) : arriere plat, flancs, etrave
  const pts = [[-demi * 0.86, -L / 2], [demi * 0.86, -L / 2], [demi, -L * 0.28], [demi, L * 0.06], [demi * 0.72, L * 0.32], [demi * finesse * 0.5, L * 0.5], [0, L * 0.52], [-demi * finesse * 0.5, L * 0.5], [-demi * 0.72, L * 0.32], [-demi, L * 0.06], [-demi, -L * 0.28]];
  pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  const geo = new ExtrudeGeometry(s, { depth: H, bevelEnabled: true, bevelThickness: H * 0.18, bevelSize: W * 0.05, bevelSegments: 2, curveSegments: 4 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  const m = new Mesh(geo, mat(couleur, { roughness: 0.3, metalness: 0.2 }));
  m.castShadow = true;
  return m;
}
// une voile triangulaire (deux faces)
function voile(base, haut, couleur) {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array([0, 0, 0, 0, haut, 0, 0, 0, -base]), 3));
  geo.setIndex([0, 1, 2]);
  geo.computeVertexNormals();
  return new Mesh(geo, new MeshStandardMaterial({ color: couleur, roughness: 0.9, side: DoubleSide }));
}
function enseigneNom(g, texte, x, y, z, l = 3.2) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 48;
  const k = c.getContext("2d");
  k.fillStyle = "rgba(10,20,40,0)"; k.fillRect(0, 0, 256, 48);
  k.fillStyle = "#F8FAFC"; k.font = "800 30px system-ui, sans-serif"; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText(texte, 128, 26);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  const p = new Mesh(new PlaneGeometry(l, l * 48 / 256), new MeshBasicMaterial({ map: t, transparent: true, side: DoubleSide }));
  p.position.set(x, y, z);
  p.rotation.y = Math.PI;
  g.add(p);
}

export function construireBateau(g, type, couleur = "#2D9CF6") {
  g.userData = { type, roues: [], avant: [], phares: [], stops: [], bateau: true, anims: [] };
  const blanc = "#F4F6F8";
  const forme = MODELES_BATEAUX[type]?.forme;
  if (forme && BATEAUX_LUXE[forme]) { BATEAUX_LUXE[forme](g, couleur, MODELES_BATEAUX[type]); return g; }
  if (type === "jetski") {
    g.add(coque(3.2, 1.05, 0.38, couleur, 0.12));
    boite(g, 0.9, 0.12, 2.2, "#F8FAFC", 0, 0.54, -0.1);                         // le pont
    boite(g, 0.42, 0.2, 1.05, "#111827", 0, 0.7, -0.35);                        // la selle
    boite(g, 0.7, 0.34, 0.5, "#1F2937", 0, 0.74, 0.55);                         // le carenage de guidon
    cyl(g, 0.025, 0.025, 0.8, "#6B7280", 0, 0.98, 0.5, { rz: Math.PI / 2 });    // le guidon
    boite(g, 0.5, 0.26, 0.04, null, 0, 1.0, 0.72, { materiau: verre() });
    boite(g, 0.34, 0.1, 0.4, "#EF4444", 0, 0.56, -1.4);                         // le feu arriere
    return g;
  }
  if (type === "vedette") {
    g.add(coque(7.2, 2.5, 0.9, "#E5E7EB", 0.15));
    g.add(coque(7.24, 2.52, 0.18, couleur, 0.15));                              // le bandeau de couleur
    boite(g, 2.2, 0.12, 4.4, "#C9B48A", 0, 1.1, -0.3);                          // le pont en teck
    boite(g, 1.6, 0.7, 0.18, "#111827", 0, 1.5, 0.95);                          // la console
    boite(g, 1.5, 0.7, 0.04, null, 0, 1.78, 1.25, { materiau: verre() });
    for (const z of [-0.5, -1.4]) boite(g, 1.6, 0.4, 0.5, "#F8FAFC", 0, 1.35, z);   // les banquettes
    for (const x of [-0.5, 0.5]) { boite(g, 0.5, 0.9, 0.4, "#111827", x, 1.0, -3.6); boite(g, 0.4, 0.16, 0.5, "#6B7280", x, 0.5, -3.9); }   // deux hors-bord
    for (const x of [-1.15, 1.15]) cyl(g, 0.02, 0.02, 3.5, "#D1D5DB", x, 1.55, 0.4, { rx: Math.PI / 2 });            // les mains courantes
    return g;
  }
  if (type === "voilier") {
    g.add(coque(9.5, 2.9, 1.0, blanc, 0.1, 0.3));
    g.add(coque(9.54, 2.92, 0.14, "#1E3A8A", 0.12));
    boite(g, 2.2, 0.1, 5.8, "#B08D57", 0, 1.1, -0.4);
    boite(g, 1.6, 0.55, 2.4, "#F8FAFC", 0, 1.45, -1.1);                         // le rouf
    boite(g, 1.4, 0.26, 0.04, null, 0, 1.55, 0.12, { materiau: verre() });
    cyl(g, 0.07, 0.09, 11, "#D1D5DB", 0, 6.6, 0.9);                             // le mat
    cyl(g, 0.05, 0.05, 4.4, "#D1D5DB", 0, 2.2, -1.2, { rx: Math.PI / 2 });      // la bome
    const grand = voile(4.2, 8.6, "#F8FAFC"); grand.position.set(0, 2.3, 0.88); g.add(grand);
    const foc = voile(3.4, 7.8, "#E2E8F0"); foc.position.set(0, 1.5, 4.1); foc.rotation.y = Math.PI; foc.scale.set(1, 1, 1); g.add(foc);
    return g;
  }
  if (type === "navette") {
    g.add(coque(14, 4.2, 1.4, "#F8FAFC", 0.1));
    g.add(coque(14.04, 4.22, 0.28, "#0EA5E9", 0.1));
    boite(g, 3.6, 0.12, 9.6, "#A8A29E", 0, 1.6, -0.6);
    boite(g, 3.2, 1.7, 3.2, "#F8FAFC", 0, 2.55, 2.4);
    boite(g, 3.0, 0.7, 0.04, null, 0, 2.9, 4.02, { materiau: verre() });
    cyl(g, 0.5, 0.5, 1.4, "#EF4444", 0, 3.8, 1.6);
    for (const x of [-1.2, 1.2]) for (const z of [-3.4, -1.6, 0.2]) boite(g, 0.8, 0.12, 1.3, "#0EA5E9", x, 1.95, z);
    return g;
  }
  // le yacht : trois ponts, une coque blanche, une bande bleue, vitres teintees, radar, bassin, annexe
  g.add(coque(22, 5.6, 1.7, "#FAFAFA", 0.1, 0.3));
  g.add(coque(22.05, 5.62, 0.22, "#0B1F4A", 0.1));
  boite(g, 4.6, 0.14, 15, "#D8C8A4", 0, 1.9, -1.2);                              // le pont principal
  boite(g, 4.2, 1.7, 8.6, "#FAFAFA", 0, 2.85, -1.8);                             // la superstructure
  boite(g, 4.25, 0.7, 8.4, null, 0, 2.95, -1.8, { materiau: verre() });          // ses baies vitrees
  boite(g, 3.8, 0.14, 7.4, "#F1F5F9", 0, 3.78, -2.0);                            // le toit / pont superieur
  boite(g, 3.2, 1.2, 3.6, "#FAFAFA", 0, 4.45, -2.4);                             // la timonerie du pont superieur
  boite(g, 3.25, 0.6, 3.4, null, 0, 4.55, -2.4, { materiau: verre() });
  cyl(g, 0.05, 0.05, 3.4, "#9CA3AF", 0, 6.3, -2.6);                              // le mat radar
  const radar = boite(g, 1.4, 0.06, 0.26, "#E5E7EB", 0, 8.0, -2.6);
  g.userData.anims.push((dt) => { radar.rotation.y += dt * 2; });
  boite(g, 2.6, 0.4, 2.4, "#38BDF8", 0, 2.05, 6.2, { transparent: true, opacity: 0.85 });   // le bassin a l'avant
  for (const x of [-0.9, 0.9]) boite(g, 0.8, 0.16, 2.0, "#F8FAFC", x, 2.05, 3.2);          // des bains de soleil
  boite(g, 2.2, 0.8, 3.4, "#9CA3AF", 0, 1.35, -8.6);                                       // l'annexe a l'arriere
  for (const x of [-2.55, 2.55]) cyl(g, 0.025, 0.025, 15, "#E5E7EB", x, 2.5, -1.2, { rx: Math.PI / 2 });
  enseigneNom(g, "LATÉ ONE", 0, 1.25, -11.15, 4);
  return g;
}

// ---------------------------------------------------------------- la physique du bateau
export class PhysiqueBateau {
  constructor(type, x, z, rot) {
    this.type = type;
    this.d = MODELES_BATEAUX[type];
    this.x = x; this.z = z; this.rot = rot; this.y = NIVEAU_EAU + 0.2;
    this.u = 0; this.v = 0; this.w = 0; this.delta = 0;
    this.enLAir = false; this.rapport = 1; this.regime = 900; this.glisse = 0; this.choc = 0; this.degats = 0;
    this.ax = 0; this.az = 0; this.reserve = 1; this.plane = 0;
    this.roulis = 0; this.tangage = 0; this.t = 0;
  }

  get vitesse() { return Math.hypot(this.u, this.v); }

  // c : { gaz 0..1, frein 0..1 (marche arriere), braquage -1..1 (droite +) } ; libre(x, z, r) : de l'eau navigable ?
  maj(dt, c, _sol, libre) {
    const d = this.d;
    this.t += dt;
    this.choc = Math.max(0, this.choc - dt * 2);
    const gaz = c.gaz || 0; const frein = c.frein || 0;
    // la poussee : l'helice (en avant), la marche arriere (frein), la traînee de l'eau (carree : on plafonne a vmax)
    const poussee = gaz * d.acc - frein * d.acc * 0.4;
    const trainee = (d.acc / (d.vmax * d.vmax)) * this.u * Math.abs(this.u);
    this.u += (poussee - trainee) * dt - (gaz === 0 && frein === 0 ? this.u * 0.12 * dt : 0);
    // le virage : il faut de l'elan (la barre n'agit que si l'eau passe), et il dure un peu
    const effet = Math.min(1, Math.abs(this.u) / (d.vmax * 0.28)) * Math.sign(this.u || 1);
    const visee = -(c.braquage || 0) * d.virage * effet;
    this.w += (visee - this.w) * Math.min(1, dt * 2.6);
    this.delta += ((-(c.braquage || 0)) * 0.5 - this.delta) * Math.min(1, dt * 6);
    this.rot += this.w * dt;
    // la derive : la trajectoire garde un peu de l'ancien cap (on glisse dans les virages serres)
    this.v += (-this.w * this.u * 0.12 - this.v * 1.1) * dt;
    this.glisse = Math.min(1, Math.abs(this.v) / 4);
    const fx = Math.sin(this.rot); const fz = Math.cos(this.rot);
    const vx = fx * this.u + fz * this.v;
    const vz = fz * this.u - fx * this.v;
    const nx = this.x + vx * dt; const nz = this.z + vz * dt;
    if (!libre || libre(nx, nz, d.rayon)) { this.x = nx; this.z = nz; }
    else {
      // la terre, un ponton, une ile : on s'arrete net (un choc, l'erre s'inverse un peu)
      if (Math.abs(this.u) > 1.5) this.choc = Math.min(1, Math.abs(this.u) / d.vmax + 0.25);
      this.u *= -0.25; this.v *= -0.25; this.w *= -0.5;
      if (libre(this.x + fx * -0.6, this.z + fz * -0.6, d.rayon)) { this.x -= fx * 0.5; this.z -= fz * 0.5; }
    }
    // la houle : le bateau suit la MEME vague que l'eau dessinee (eau.js) : il monte et descend avec elle, penche selon la pente
    // de la vague (l'avant / l'arriere, bâbord / tribord), roule dans les virages et releve le nez a grande vitesse
    const tw = tempsEau.t;
    const fx2 = Math.sin(this.rot); const fz2 = Math.cos(this.rot);
    const L2 = d.longueur * 0.45; const W2 = Math.max(0.7, d.longueur * 0.16);
    const hh = houle(this.x, this.z, tw);
    const hAv = houle(this.x + fx2 * L2, this.z + fz2 * L2, tw); const hAr = houle(this.x - fx2 * L2, this.z - fz2 * L2, tw);
    const hG = houle(this.x + fz2 * W2, this.z - fx2 * W2, tw); const hD = houle(this.x - fz2 * W2, this.z + fx2 * W2, tw);
    const vise = NIVEAU_EAU + 0.2 - d.tirant * 0.12 + hh + (this.plane ? 0.08 : 0);
    this.y += (vise - this.y) * Math.min(1, dt * 10);
    const penteAv = Math.atan2(hAr - hAv, L2 * 2) * 0.9; const penteTr = Math.atan2(hG - hD, W2 * 2) * 0.9;
    this.roulis += ((-this.w * 0.28 * Math.min(1, Math.abs(this.u) / 6)) + penteTr - this.roulis) * Math.min(1, dt * 5);
    const rapide = Math.min(1, Math.abs(this.u) / d.vmax);
    this.tangage += ((-(rapide * d.tangage) * (rapide < 0.8 ? 1 : 0.7)) + penteAv - this.tangage) * Math.min(1, dt * 4);
    this.regime += ((900 + rapide * 5200 + gaz * 700) - this.regime) * Math.min(1, dt * 4);
    this.plane = rapide > 0.55 && d.tangage > 0.1 ? 1 : 0;
  }
}

// l'animation (radar du yacht...) et l'inclinaison du modele ; appelee a chaque image
export function animerBateau(g, p, dt) {
  for (const a of g.userData.anims || []) a(dt);
  g.rotation.z = p.roulis;
  g.rotation.x = p.tangage;
}

// ---------------------------------------------------------------- le sillage : de l'ecume derriere le bateau et des embruns a l'avant
export class Sillage {
  constructor(scene) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const k = c.getContext("2d");
    const d = k.createRadialGradient(32, 32, 2, 32, 32, 30);
    d.addColorStop(0, "rgba(255,255,255,0.95)"); d.addColorStop(0.6, "rgba(255,255,255,0.45)"); d.addColorStop(1, "rgba(255,255,255,0)");
    k.fillStyle = d; k.fillRect(0, 0, 64, 64);
    const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace;
    this.scene = scene;
    this.liste = [];
    for (let i = 0; i < 70; i++) {
      const m = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.liste.push({ m, vie: 0, duree: 1, taille: 1, vx: 0, vz: 0 });
    }
    this.k = 0;
  }
  // x, z : le point d'emission (monde) ; intensite 0..1
  emettre(x, z, intensite, taille = 1) {
    const p = this.liste[this.k = (this.k + 1) % this.liste.length];
    p.vie = p.duree = 1.6 + intensite;
    p.taille = (0.9 + intensite * 1.3) * Math.min(1.8, taille);
    p.vx = (Math.random() - 0.5) * 0.6; p.vz = (Math.random() - 0.5) * 0.6;
    p.m.position.set(x, NIVEAU_EAU + 0.06, z);
    p.m.visible = true;
    p.m.scale.set(p.taille * 0.5, p.taille * 0.5, 1);
  }
  maj(dt) {
    for (const p of this.liste) {
      if (p.vie <= 0) continue;
      p.vie -= dt;
      const k = Math.max(0, p.vie / p.duree);
      p.m.material.opacity = k * 0.4;
      const s = p.taille * (0.5 + (1 - k) * 1.1);
      p.m.scale.set(s, s, 1);
      p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt;
      p.m.position.y = NIVEAU_EAU + 0.07 + houle(p.m.position.x, p.m.position.z, tempsEau.t);          // l'ecume reste sur la vague
      if (p.vie <= 0) p.m.visible = false;
    }
  }
  liberer() { for (const p of this.liste) { p.m.removeFromParent(); p.m.material.dispose(); } this.liste = []; }
}

export const couleurEcume = new Color("#EAF7FB");
void SphereGeometry; void couleurEcume;

// ---------------------------------------------------------------- les bateaux du catalogue
// (le pilote se tient en (0, pont, barre) : les ponts et la barre sont dessines a ces cotes)
const BATEAUX_LUXE = {
  // la pirogue en bois peinte, longue et fine, avec son hors-bord a l'arriere
  pirogue(g, couleur) {
    g.add(coque(9, 1.3, 0.45, "#7C4A1E", 0.0, 0.12));
    g.add(coque(9.02, 1.32, 0.12, couleur, 0.36, 0.12));
    for (const [c, z] of [["#16A34A", 2.6], ["#DC2626", 1.2], ["#2563EB", -0.4], ["#FACC15", -1.8]]) boite(g, 1.0, 0.05, 0.5, c, 0, 0.42, z);
    for (const z of [2.0, 0.4, -1.2, -2.7]) boite(g, 1.05, 0.05, 0.22, "#5B3416", 0, 0.38, z);      // les bancs
    boite(g, 0.3, 0.5, 0.3, "#111827", 0, 0.55, -4.45); cyl(g, 0.04, 0.04, 0.7, "#6B7280", 0, 0.2, -4.5);
    enseigneNom(g, "DIEU MERCI", 0, 0.3, -4.52, 1.6);
  },
  // le runabout des annees 60 : coque en acajou vernie, filets clairs, pare-brise chrome, banquettes en cuir
  runabout(g, couleur) {
    g.add(coque(8.8, 2.5, 0.85, couleur, 0.12, 0.36));
    for (let i = -5; i <= 5; i++) boite(g, 0.02, 0.02, 7.4, "#F5E6C8", i * 0.2, 1.1, 0.2);                 // les filets du pont
    boite(g, 2.3, 0.06, 7.4, couleur, 0, 1.06, 0.2, { roughness: 0.15, metalness: 0.15 });
    for (const z of [0.2, -1.2]) { boite(g, 2.0, 0.22, 0.75, "#E8DCC4", 0, 1.12, z); boite(g, 2.0, 0.45, 0.14, "#E8DCC4", 0, 1.3, z - 0.42); }
    boite(g, 2.0, 0.3, 0.04, null, 0, 1.3, 1.4, { materiau: verre() });
    cyl(g, 0.03, 0.03, 2.05, "#D1D5DB", 0, 1.45, 1.4, { rz: Math.PI / 2 });
    boite(g, 2.1, 0.08, 2.6, "#E8DCC4", 0, 1.1, -3.0);                                                     // le bain de soleil
    cyl(g, 0.02, 0.02, 0.6, "#D1D5DB", 0, 1.4, -4.3); boite(g, 0.5, 0.3, 0.02, "#DC2626", 0.25, 1.55, -4.3);  // le pavillon
  },
  // le catamaran : deux coques, une nacelle vitree, un mat, un trampoline
  catamaran(g, couleur) {
    for (const x of [-3.3, 3.3]) { const c = coque(16.8, 1.9, 1.3, couleur, 0.0, 0.25); c.position.x = x; g.add(c); }
    boite(g, 8.4, 0.3, 10.5, "#F8FAFC", 0, 1.45, -1.8);                                                    // la nacelle
    boite(g, 6.6, 1.6, 5.5, "#F8FAFC", 0, 2.4, 0.2); boite(g, 6.65, 0.9, 5.3, null, 0, 2.5, 0.2, { materiau: verre() });
    boite(g, 6.2, 0.1, 4.2, "#334155", 0, 1.5, 5.3, { transparent: true, opacity: 0.8 });                 // le trampoline
    cyl(g, 0.12, 0.14, 21, "#D1D5DB", 0, 11.5, 2.2);
    const grand = voile(5.6, 18, "#F8FAFC"); grand.position.set(0, 3.4, 2.1); g.add(grand);
    const foc = voile(6, 16, "#E2E8F0"); foc.position.set(0, 2.0, 8.0); foc.rotation.y = Math.PI; g.add(foc);
    boite(g, 1.2, 0.9, 0.6, "#111827", 0, 1.95, -4.5);                                                      // la barre
  },
  // l'offshore : coque en V tres fine, cockpit carbone, quatre hors-bord geants, bandes de course
  offshore(g, couleur) {
    g.add(coque(15.2, 2.7, 0.8, "#F8FAFC", 0.15, 0.2));
    g.add(coque(15.24, 2.72, 0.26, couleur, 0.2, 0.2));
    boite(g, 2.4, 0.08, 9, couleur, 0, 0.98, 1.6, { roughness: 0.1, metalness: 0.4 });
    boite(g, 2.0, 0.5, 2.2, "#111827", 0, 1.1, -0.2);                                                      // le cockpit
    boite(g, 1.9, 0.35, 0.04, null, 0, 1.45, 0.9, { materiau: verre() });
    for (const x of [-0.45, 0.45]) boite(g, 0.6, 0.6, 0.6, "#E8DCC4", x, 1.05, -0.6);
    for (const x of [-0.9, -0.3, 0.3, 0.9]) { boite(g, 0.5, 1.2, 0.5, "#0F172A", x, 1.05, -7.9); boite(g, 0.32, 0.12, 0.7, "#6B7280", x, 0.35, -8.0); }
    enseigneNom(g, "FUSÉE", 0, 0.65, -7.65, 2.4);
  },
  // le foiler : coque noire en carbone, aile rigide geante, bras de foils
  foiler(g, couleur) {
    g.add(coque(22.8, 4.6, 0.9, couleur, 0.4, 0.2));
    boite(g, 3.8, 0.06, 18, "#334155", 0, 1.33, -0.5);
    const aileRigide = new Mesh(new BoxGeometry(0.4, 26, 3.6), mat("#F8FAFC", { roughness: 0.3 }));
    aileRigide.position.set(0, 14.4, 1.5); aileRigide.castShadow = true; g.add(aileRigide);
    boite(g, 0.42, 22, 0.06, "#DC2626", 0, 13, 3.25);
    for (const s of [-1, 1]) { const bras = boite(g, 0.3, 3.2, 0.9, "#111827", s * 2.6, 0.1, 1.5); bras.rotation.z = s * 0.6; boite(g, 2.6, 0.08, 0.7, "#111827", s * 3.3, -1.3, 1.5); }
    for (const x of [-1.2, 1.2]) boite(g, 0.6, 0.5, 0.6, "#0EA5E9", x, 1.5, -5.5);
  },
  // le superyacht : coque bleu nuit, quatre ponts blancs, baies teintees, heliport, piscine, mat radar
  superyacht(g) {
    g.add(coque(32, 7, 2.6, "#0B1F4A", 0.0, 0.28));
    g.add(coque(32.05, 7.02, 0.3, "#F8FAFC", 2.3));
    boite(g, 6.2, 0.16, 24, "#D8C8A4", 0, 2.75, -1.5);
    const ponts = [[5.8, 1.9, 18, 3.75, -2.5], [5.2, 1.6, 13.5, 5.5, -3.2], [4.4, 1.4, 8, 7.0, -3.8]];
    for (const [l, h, p, y, z] of ponts) { boite(g, l, h, p, "#F8FAFC", 0, y, z); boite(g, l + 0.05, h * 0.5, p - 0.4, null, 0, y + 0.1, z, { materiau: verre() }); boite(g, l + 0.6, 0.12, p + 0.8, "#F1F5F9", 0, y + h / 2 + 0.06, z); }
    boite(g, 1.4, 0.9, 0.6, "#111827", 0, 6.87, 2.8);                                                     // la barre, sur le toit du 2e pont
    for (const x of [-2.5, 2.5]) cyl(g, 0.025, 0.025, 4, "#E5E7EB", x, 6.9, 1.6, { rx: Math.PI / 2 });
    boite(g, 5.6, 0.12, 6.5, "#475569", 0, 2.9, 10.5); const h = cyl(g, 2.2, 2.2, 0.02, "#FACC15", 0, 2.98, 10.5); h.scale.set(1, 1, 1);  // l'heliport
    boite(g, 3.2, 0.4, 3.0, "#38BDF8", 0, 2.9, -12.5, { transparent: true, opacity: 0.85 });            // la piscine
    cyl(g, 0.08, 0.1, 5, "#E5E7EB", 0, 10.2, -4.4);
    const radar = boite(g, 2.0, 0.08, 0.3, "#E5E7EB", 0, 12.4, -4.4);
    g.userData.anims.push((dt) => { radar.rotation.y += dt * 2; });
    enseigneNom(g, "HORIZON", 0, 1.6, -16.1, 6);
  },
  // le gigayacht : immense, blanc, une coque effilee de destroyer, cinq ponts vitres, deux mats
  gigayacht(g) {
    g.add(coque(42, 7.6, 3.4, "#F8FAFC", 0.0, 0.18));
    g.add(coque(42.05, 7.62, 0.3, "#E0B43A", 3.0));
    boite(g, 6.8, 0.16, 34, "#D8C8A4", 0, 3.5, -2);
    const ponts = [[6.6, 2.0, 28, 4.6, -3], [6.0, 1.8, 23, 6.5, -3.8], [5.2, 1.5, 15, 8.2, -4.2], [4.2, 1.3, 9, 9.6, -4.6]];
    for (const [l, h, p, y, z] of ponts) { boite(g, l, h, p, "#F8FAFC", 0, y, z); boite(g, l + 0.05, h * 0.55, p - 0.4, null, 0, y + 0.1, z, { materiau: verre() }); }
    boite(g, 1.6, 0.9, 0.6, "#111827", 0, 6.11, 10.0);                                                     // la barre, a la proue du 1er pont
    for (const x of [-3.0, 3.0]) cyl(g, 0.025, 0.025, 3, "#E5E7EB", x, 6.1, 9.3, { rx: Math.PI / 2 });
    for (const z of [-2.2, -9]) { cyl(g, 0.12, 0.16, 7, "#F8FAFC", 0, 13.5, z); boite(g, 2.6, 0.1, 0.4, "#E5E7EB", 0, 16, z); }
    boite(g, 6.2, 0.12, 7, "#475569", 0, 3.7, 14); cyl(g, 2.4, 2.4, 0.02, "#FACC15", 0, 3.78, 14);
    boite(g, 3.8, 0.4, 4.2, "#38BDF8", 0, 4.0, -18.5, { transparent: true, opacity: 0.85 });
    enseigneNom(g, "AZURA", 0, 2.1, -21.1, 7);
  },
};
