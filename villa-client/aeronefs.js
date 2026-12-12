// Les aeronefs (reserves a l'administrateur) : un helicoptere et un jet prive, en mode arcade (comme dans les jeux de vol grand
// public) : monter, descendre, virer, planer. Les modeles sont dessines avec des formes simples (aucun fichier a charger).
import { AdditiveBlending, BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry } from "three";
import { CATALOGUE } from "../lib/jeux/vehicules-luxe.js";

export const MODELES_AIR = {
  helico: { nom: "Hélicoptère", fichier: null, code: 33, air: "helico", masse: 1500, vmax: 38, longueur: 8, son: null, a: 2, b: 2 },
  jet: { nom: "Jet privé", fichier: null, code: 34, air: "jet", masse: 6000, vmax: 85, longueur: 13, son: null, a: 4, b: 4 },
  // le catalogue : avions (famille « jet » : il faut de la vitesse pour decoller) et helicos / autogires (famille « helico »)
  ...Object.fromEntries(Object.entries(CATALOGUE).filter(([, d]) => d.sorte === "air").map(([k, d]) => [k, {
    nom: d.nom, fichier: null, code: d.code, forme: d.forme, son: null, a: 2, b: 2, ...d.jeu,
  }])),
};

const mat = (c, o = {}) => new MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.35, ...o });
const verre = () => new MeshStandardMaterial({ color: "#9FD8F2", roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.62 });

function ajouter(g, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const o = new Mesh(geo, m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = true;
  g.add(o);
  return o;
}

export function construireAeronef(g, type, couleur) {
  const corps = mat(couleur);
  const blanc = mat("#F4F6F8");
  const noir = mat("#1B1F24", { roughness: 0.7 });
  const forme = MODELES_AIR[type]?.forme;
  if (forme) { g.userData.rotors = []; (CONSTRUIRE[forme] || CONSTRUIRE.helice)(g, { corps, blanc, noir }, MODELES_AIR[type]); g.userData.air = type; return g; }
  if (type === "helico") {
    const cabine = ajouter(g, new SphereGeometry(1.25, 18, 14), corps, 0, 1.75, 0.5);
    cabine.scale.set(1, 0.95, 1.45);
    ajouter(g, new SphereGeometry(1.0, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), verre(), 0, 1.95, 1.55, -0.55, 0, 0).scale.set(1, 1, 1.05);
    ajouter(g, new CylinderGeometry(0.22, 0.45, 4.6, 10), corps, 0, 2.0, -3.1, Math.PI / 2, 0, 0);            // la poutre de queue
    ajouter(g, new BoxGeometry(0.1, 1.2, 0.8), blanc, 0, 2.55, -5.2);                                         // la derive
    // les patins
    for (const x of [-0.9, 0.9]) {
      ajouter(g, new CylinderGeometry(0.06, 0.06, 3.4, 8), noir, x, 0.22, 0.6, Math.PI / 2, 0, 0);
      for (const z of [-0.5, 1.7]) ajouter(g, new CylinderGeometry(0.05, 0.05, 0.9, 6), noir, x * 0.92, 0.65, z);
    }
    // le rotor principal (tourne) et le rotor de queue
    const rotor = new Group();
    rotor.position.set(0, 3.15, 0.3);
    ajouter(rotor, new CylinderGeometry(0.12, 0.12, 0.35, 8), noir, 0, 0, 0);
    for (let k = 0; k < 2; k++) { const pale = ajouter(rotor, new BoxGeometry(8.4, 0.05, 0.3), noir, 0, 0.17, 0); pale.rotation.y = k * Math.PI / 2; pale.castShadow = false; }
    const disque = ajouter(rotor, new CylinderGeometry(4.2, 4.2, 0.01, 28), new MeshBasicMaterial({ color: "#222", transparent: true, opacity: 0.12, depthWrite: false }), 0, 0.17, 0);
    disque.castShadow = false;
    g.add(rotor);
    const queue = new Group();
    queue.position.set(0.2, 2.6, -5.3);
    ajouter(queue, new BoxGeometry(0.04, 1.4, 0.16), noir, 0, 0, 0);
    ajouter(queue, new BoxGeometry(0.04, 0.16, 1.4), noir, 0, 0, 0);
    g.add(queue);
    g.userData.rotors = [{ o: rotor, axe: "y", vit: 38 }, { o: queue, axe: "x", vit: 60 }];
  } else {
    // le jet : fuselage, nez, ailes, empennage, deux reacteurs a l'arriere
    const fus = ajouter(g, new CylinderGeometry(0.85, 0.85, 8.5, 18), blanc, 0, 1.3, 0, Math.PI / 2, 0, 0);
    fus.castShadow = true;
    ajouter(g, new ConeGeometry(0.85, 2.6, 18), blanc, 0, 1.3, 5.5, Math.PI / 2, 0, 0);
    ajouter(g, new ConeGeometry(0.85, 2.2, 18), blanc, 0, 1.3, -5.3, -Math.PI / 2, 0, 0);
    ajouter(g, new BoxGeometry(0.06, 0.18, 8.6), corps, 0.86, 1.3, 0);                                        // le liseré
    ajouter(g, new BoxGeometry(0.06, 0.18, 8.6), corps, -0.86, 1.3, 0);
    ajouter(g, new SphereGeometry(0.7, 14, 10), verre(), 0, 1.8, 3.6).scale.set(0.9, 0.55, 1.6);
    for (const s of [-1, 1]) {
      const aile = ajouter(g, new BoxGeometry(5.6, 0.14, 2.3), blanc, s * 3.4, 1.0, -0.4);
      aile.rotation.z = s * -0.06;
      aile.rotation.y = s * 0.28;
      ajouter(g, new BoxGeometry(0.14, 0.5, 1.2), corps, s * 6.1, 1.3, -1.2);                                  // les winglets
      const reacteur = ajouter(g, new CylinderGeometry(0.34, 0.3, 1.9, 12), noir, s * 1.25, 1.55, -4.5, Math.PI / 2, 0, 0);
      reacteur.castShadow = true;
      const flamme = ajouter(g, new ConeGeometry(0.26, 1.4, 10), new MeshBasicMaterial({ color: "#7DD3FC", transparent: true, opacity: 0.0 }), s * 1.25, 1.55, -6.0, -Math.PI / 2, 0, 0);
      (g.userData.flammesJet = g.userData.flammesJet || []).push(flamme);
      ajouter(g, new BoxGeometry(2.4, 0.1, 1.2), blanc, s * 1.3, 1.45, -5.5);                                  // l'empennage horizontal
    }
    ajouter(g, new BoxGeometry(0.12, 1.9, 1.5), corps, 0, 2.5, -5.2).rotation.x = -0.35;                     // la derive
    // le train d'atterrissage
    for (const [x, z] of [[0, 3.6], [-1.0, -0.8], [1.0, -0.8]]) { ajouter(g, new CylinderGeometry(0.06, 0.06, 0.9, 6), noir, x, 0.55, z); ajouter(g, new CylinderGeometry(0.22, 0.22, 0.14, 12), noir, x, 0.22, z, 0, 0, Math.PI / 2); }
    g.userData.rotors = [];
  }
  g.userData.air = type;
  return g;
}

// ---------------------------------------------------------------- le vol (arcade)
// Memes champs que la Physique des voitures (x, z, y, rot, u, choc...) pour que le reste du jeu n'y voie que du feu.
export class PhysiqueAir {
  constructor(type, x, z, rot) {
    this.type = type;
    this.d = MODELES_AIR[type];
    this.x = x; this.z = z; this.rot = rot; this.y = 0;
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.u = 0; this.v = 0; this.w = 0; this.delta = 0;
    this.vitesse_ = 0;
    this.gaz = 0;                         // jet : la poussee (0..1)
    this.pitch = 0;                       // jet : l'assiette (rad)
    this.roulis = 0; this.tangage = 0;    // pour l'inclinaison de la caisse
    this.choc = 0; this.glisse = 0; this.enLAir = false; this.rapport = 1; this.regime = 900; this.ax = 0; this.az = 0; this.reserve = 1; this.plane = 0; this.degats = 0;
    this.sol_ = true;
  }

  get vitesse() { return Math.hypot(this.vx, this.vz); }

  // c : { gaz, frein, braquage, monte, descend } ; sol(x, z, y) : la hauteur du toit (ou du sol) sous l'appareil ; libre(x, z, r, y) :
  // faux si l'appareil est DANS un immeuble (ses murs), une voiture, un arbre : il s'arrete. Il se pose sur un toit.
  maj(dt, c, sol, libre) {
    this.choc = Math.max(0, this.choc - dt * 2);
    const avantX = this.x; const avantZ = this.z;
    this.sy = sol ? Math.max(0, sol(this.x, this.z, this.y)) : 0;           // le « sol » de l'appareil : le toit sous lui
    if (this.d.air === "helico") this.volHelico(dt, c); else this.volJet(dt, c);
    // les immeubles, les voitures et les arbres arretent l'appareil (a n'importe quelle altitude : plus de traversee des toits)
    if (libre && !libre(this.x, this.z, 2.2, this.y)) {
      this.x = avantX; this.z = avantZ;
      this.choc = Math.min(1, this.vitesse / 25);
      this.vx *= -0.2; this.vz *= -0.2;
      if (this.d.air === "jet") this.gaz = Math.max(0, this.gaz - 0.4);
    }
    const fx = Math.sin(this.rot); const fz = Math.cos(this.rot);
    this.u = this.vx * fx + this.vz * fz;
    this.v = 0;
    this.enLAir = this.y > (this.sy || 0) + 0.3;
    const s = Math.abs(this.u) / this.d.vmax;
    this.regime += ((900 + s * 5000) - this.regime) * Math.min(1, dt * 4);
  }

  volHelico(dt, c) {
    const fx = Math.sin(this.rot); const fz = Math.cos(this.rot);
    const avant = (c.gaz || 0) - (c.frein || 0);
    const cap = avant >= 0 ? this.d.vmax : 10;
    const dessin = this.y > (this.sy || 0) + 1.2 ? 1 : 0.12;                                 // au sol, les rotors montent en regime : on avance a peine
    const vx = fx * avant * cap * dessin; const vz = fz * avant * cap * dessin;
    const k = Math.min(1, dt * 1.4);
    this.vx += (vx - this.vx) * k; this.vz += (vz - this.vz) * k;
    this.vy += (((c.monte || 0) - (c.descend || 0)) * 11 - this.vy) * Math.min(1, dt * 2.2);
    this.rot += -(c.braquage || 0) * 1.5 * dt * (this.y > 0.5 ? 1 : 0.3);
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    if (this.y < (this.sy || 0)) { if (this.vy < -7) this.choc = 0.5; this.y = this.sy || 0; this.vy = 0; }
    if (this.y > 260) { this.y = 260; this.vy = Math.min(0, this.vy); }
    if (this.y < (this.sy || 0) + 0.05) { this.vx *= 1 - Math.min(1, dt * 4); this.vz *= 1 - Math.min(1, dt * 4); }     // posé (sur le sol ou sur un toit) : il s'arrete
    this.tangage += ((-avant * 0.28 * dessin) - this.tangage) * Math.min(1, dt * 3);
    this.roulis += ((-(c.braquage || 0) * 0.35 * Math.min(1, Math.hypot(this.vx, this.vz) / 15)) - this.roulis) * Math.min(1, dt * 3);
  }

  volJet(dt, c) {
    const vmax = this.d.vmax;
    this.gaz = Math.max(0, Math.min(1, this.gaz + ((c.gaz || 0) - (c.frein || 0)) * 0.55 * dt));
    const sol = this.y <= 0.05;
    let vit = this.vitesse;
    const cible = this.gaz * vmax;
    vit += (cible - vit) * Math.min(1, dt * (cible > vit ? 0.33 : 0.6));
    if (sol && c.frein > 0.5) vit *= 1 - Math.min(1, dt * 1.5);
    // l'assiette : « monte » cabre, « descend » pique (decollage a partir de 40 m/s)
    const ordre = ((c.monte || 0) - (c.descend || 0));
    if (sol) {
      this.pitch = 0;
      // la rotation : le nez se leve franchement (une voiture garee ou un obstacle bas ne doit plus arreter le decollage)
      if (ordre > 0.3 && vit > (this.d.decollage || 38)) { this.y = 1.1; this.pitch = 0.24; }
    } else {
      this.pitch += ((ordre * 0.65) - this.pitch) * Math.min(1, dt * 1.6);
      const dec = this.d.decroche || 30;
      if (vit < dec) this.pitch -= (dec - vit) * 0.02 * dt * 10;               // decrochage : le nez tombe
    }
    this.rot += -(c.braquage || 0) * (sol ? 0.35 : 1.0) * (this.d.roulis || 1) * dt * (0.4 + Math.min(1, vit / vmax) * 0.8);
    const fx = Math.sin(this.rot); const fz = Math.cos(this.rot);
    const hor = vit * Math.cos(this.pitch);
    this.vx = fx * hor; this.vz = fz * hor;
    const dec2 = this.d.decroche || 30;
    this.vy = sol ? 0 : vit * Math.sin(this.pitch) - (vit < dec2 ? (dec2 - vit) * 0.6 : 0);
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (!sol) {
      this.y += this.vy * dt;
      if (this.y <= 0) { if (this.vy < -14 || Math.abs(this.pitch) > 0.4) this.choc = 0.7; this.y = 0; this.pitch = 0; }
      if (this.y > 320) { this.y = 320; this.pitch = Math.min(this.pitch, 0); }
    } else if (this.y > 0.05) { this.y += 4 * dt; }
    this.roulis += ((-(c.braquage || 0) * 0.7 * (this.d.roulis || 1) * (sol ? 0 : 1)) - this.roulis) * Math.min(1, dt * 3);
    this.tangage += ((-this.pitch) - this.tangage) * Math.min(1, dt * 4);
  }
}

// l'animation des rotors et des flammes (appelee a chaque image)
// L'helicoptere de la police (un personnage-decor, jamais un joueur) : livrée bleu nuit et blanche, feux, et un PROJECTEUR :
// un cone de lumiere qui descend vers la cible et une tache lumineuse au sol. `viser(x, z, y)` oriente le cone.
export function habillerHelicoPolice(g) {
  g.userData.police = true;
  const bleu = new MeshBasicMaterial({ color: "#2563eb" });
  const rouge = new MeshBasicMaterial({ color: "#dc2626" });
  for (const [x, c] of [[-0.8, bleu], [0.8, rouge]]) { const f = new Mesh(new SphereGeometry(0.16, 8, 6), c); f.position.set(x, 3.15, 0.4); g.add(f); (g.userData.feux = g.userData.feux || []).push(f); }
  const cone = new Mesh(new ConeGeometry(5, 1, 20, 1, true), new MeshBasicMaterial({ color: "#fff7d6", transparent: true, opacity: 0.16, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }));
  cone.geometry.translate(0, -0.5, 0);
  cone.renderOrder = 4;
  const tache = new Mesh(new CircleGeometry(1, 28), new MeshBasicMaterial({ color: "#fff7d6", transparent: true, opacity: 0.22, depthWrite: false, blending: AdditiveBlending }));
  tache.rotation.x = -Math.PI / 2;
  tache.renderOrder = 4;
  g.userData.projecteur = { cone, tache };
  // viser : (x, z) monde de la cible, (hx, hy, hz) position monde de l'helicoptere
  g.userData.viser = (x, z, hx, hy, hz) => {
    const dx = x - hx; const dz = z - hz; const dy = hy;
    const L = Math.hypot(dx, dy, dz) || 1;
    cone.position.set(hx, hy - 0.8, hz);
    cone.lookAt(x, 0, z);
    cone.rotateX(Math.PI / 2);
    cone.scale.set(L * 0.13, L, L * 0.13);
    tache.position.set(x, 0.12, z);
    tache.scale.setScalar(L * 0.17);
  };
  return g.userData.projecteur;
}

export function animerAeronef(g, p, dt) {
  const u = g.userData;
  const regime = p.d.air === "helico" ? (p.y > (p.sy || 0) + 0.2 || p.vitesse > 0.5 ? 1 : 0.55) : 0;
  const gazHelice = p.d.air === "jet" ? 0.25 + (p.gaz || 0) : 0;            // les helices des avions tournent avec les gaz
  for (const r of u.rotors || []) r.o.rotation[r.axe] += r.vit * (r.helice ? gazHelice : regime) * dt;
  for (const f of u.flammesJet || []) { f.material.opacity = p.gaz > 0.05 ? 0.35 + p.gaz * 0.55 * (0.7 + Math.random() * 0.3) : 0; f.scale.set(1, 0.5 + p.gaz * 1.1 * (0.8 + Math.random() * 0.3), 1); }
  g.rotation.z = p.roulis; g.rotation.x = p.tangage;
}

// ---------------------------------------------------------------- les appareils du catalogue (lib/jeux/vehicules-luxe.js)
// Chaque silhouette est faite de formes simples ; l'avant regarde +z, les roues touchent y = 0.
function fuselage(g, m, r, L, y, z = 0, nez = 1.6, queue = 2.4, rq = 0.25) {
  ajouter(g, new CylinderGeometry(r, r, L, 18), m, 0, y, z, Math.PI / 2, 0, 0);
  ajouter(g, new SphereGeometry(r, 18, 12), m, 0, y, z + L / 2).scale.set(1, 1, nez / r);
  ajouter(g, new CylinderGeometry(rq, r, queue, 18), m, 0, y + (r - rq) * 0.5, z - L / 2 - queue / 2, -Math.PI / 2, 0, 0);
}
function helice(g, x, y, z, rayon, pales, m) {
  const h = new Group();
  h.position.set(x, y, z);
  ajouter(h, new ConeGeometry(0.16, 0.4, 12), m.blanc, 0, 0, 0.15, Math.PI / 2, 0, 0);
  for (let k = 0; k < pales; k++) { const p = ajouter(h, new BoxGeometry(0.14, rayon * 2, 0.04), m.noir, 0, 0, 0); p.rotation.z = (k * Math.PI) / pales; }
  ajouter(h, new CylinderGeometry(rayon, rayon, 0.01, 24), new MeshBasicMaterial({ color: "#222", transparent: true, opacity: 0.1, depthWrite: false }), 0, 0, 0, Math.PI / 2, 0, 0).castShadow = false;
  g.add(h);
  g.userData.rotors.push({ o: h, axe: "z", vit: 50, helice: true });
}
function train(g, m, pts, h = 0.9, r = 0.22) {
  for (const [x, z] of pts) { ajouter(g, new CylinderGeometry(0.05, 0.05, h, 6), m.noir, x, h / 2 + r * 0.6, z); ajouter(g, new CylinderGeometry(r, r, 0.14, 12), m.noir, x, r, z, 0, 0, Math.PI / 2); }
}
function aile(g, m, envergure, corde, y, z, fleche = 0, diedre = 0, ep = 0.12) {
  for (const s of [-1, 1]) {
    const a = ajouter(g, new BoxGeometry(envergure / 2, ep, corde), m, s * envergure / 4, y, z);
    a.rotation.y = s * fleche; a.rotation.z = s * diedre;
  }
}
function empennage(g, m, envergure, hDerive, y, z, enT = false) {
  ajouter(g, new BoxGeometry(0.12, hDerive, hDerive * 0.8), m.corps, 0, y + hDerive / 2, z).rotation.x = -0.3;
  ajouter(g, new BoxGeometry(envergure, 0.08, hDerive * 0.55), m.blanc, 0, enT ? y + hDerive * 0.95 : y + 0.05, z - (enT ? 0.25 : 0));
}
function hublots(g, n, y, z0, pas, x) {
  const v = verre();
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) ajouter(g, new CircleGeometry(0.13, 10), v, s * x, y, z0 - i * pas, 0, s * Math.PI / 2, 0);
}
function reacteur(g, m, x, y, z, r, L) {
  ajouter(g, new CylinderGeometry(r, r * 0.85, L, 14), m.blanc, x, y, z, Math.PI / 2, 0, 0);
  ajouter(g, new CircleGeometry(r * 0.85, 14), m.noir, x, y, z + L / 2 + 0.01);
  const f = ajouter(g, new ConeGeometry(r * 0.7, L * 0.8, 10), new MeshBasicMaterial({ color: "#7DD3FC", transparent: true, opacity: 0 }), x, y, z - L * 0.9, -Math.PI / 2, 0, 0);
  (g.userData.flammesJet = g.userData.flammesJet || []).push(f);
}
function rotorPrincipal(g, m, y, z, rayon, pales, vit = 38) {
  const r = new Group();
  r.position.set(0, y, z);
  ajouter(r, new CylinderGeometry(0.14, 0.14, 0.35, 8), m.noir, 0, 0, 0);
  for (let k = 0; k < pales; k++) { const p = ajouter(r, new BoxGeometry(rayon * 2, 0.05, 0.28), m.noir, 0, 0.17, 0); p.rotation.y = (k * Math.PI) / pales; p.castShadow = false; }
  ajouter(r, new CylinderGeometry(rayon, rayon, 0.01, 28), new MeshBasicMaterial({ color: "#222", transparent: true, opacity: 0.12, depthWrite: false }), 0, 0.17, 0).castShadow = false;
  g.add(r);
  g.userData.rotors.push({ o: r, axe: "y", vit });
}

const CONSTRUIRE = {
  // l'avion ecole a aile haute, helice a l'avant, train fixe
  helice(g, m) {
    fuselage(g, m.blanc, 0.62, 3.4, 1.4, 0.6, 0.9, 2.6, 0.18);
    ajouter(g, new BoxGeometry(1.3, 0.06, 4.2), m.corps, 0, 1.4, 0.4);                         // la bande de couleur
    ajouter(g, new BoxGeometry(1.18, 0.5, 1.4), verre(), 0, 1.82, 1.0);
    aile(g, m.blanc, 11, 1.5, 2.15, 0.6, 0, 0.02);
    for (const s of [-1, 1]) ajouter(g, new CylinderGeometry(0.04, 0.04, 1.7, 6), m.blanc, s * 1.2, 1.55, 0.7, 0, 0, s * 0.85);   // les haubans
    empennage(g, m, 3.4, 1.4, 1.5, -3.3);
    helice(g, 0, 1.4, 3.05, 0.95, 2, m);
    train(g, m, [[0, 2.4], [-1.1, 0.3], [1.1, 0.3]], 0.8);
  },
  // l'avion de voltige : aile basse, verriere bulle, livree a damier
  voltige(g, m) {
    fuselage(g, m.corps, 0.55, 3.0, 1.25, 0.4, 0.8, 2.4, 0.15);
    ajouter(g, new SphereGeometry(0.5, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), verre(), 0, 1.6, 0.0).scale.set(1, 0.9, 1.8);
    aile(g, m.blanc, 7.5, 1.6, 0.95, 0.5);
    for (let i = -3; i <= 3; i++) ajouter(g, new BoxGeometry(0.5, 0.13, 0.5), i % 2 ? m.corps : m.blanc, i * 0.53, 0.97, 0.5);
    empennage(g, m, 2.8, 1.2, 1.35, -2.9);
    helice(g, 0, 1.25, 2.65, 0.95, 3, m);
    train(g, m, [[-0.9, 0.9], [0.9, 0.9], [0, -2.9]], 0.7, 0.2);
  },
  // l'hydravion : turbopropulseur a aile haute, deux grands flotteurs
  hydravion(g, m) {
    fuselage(g, m.blanc, 0.85, 5.6, 2.3, 0.8, 1.2, 3.6, 0.25);
    ajouter(g, new BoxGeometry(1.75, 0.18, 7), m.corps, 0, 2.0, 0.6);
    hublots(g, 4, 2.5, 1.4, 0.75, 0.86);
    ajouter(g, new BoxGeometry(1.4, 0.5, 1.0), verre(), 0, 2.85, 2.9);
    aile(g, m.blanc, 15, 2.0, 3.25, 1.0, 0, 0.01);
    empennage(g, m, 4.6, 2.0, 2.5, -4.9);
    helice(g, 0, 2.3, 4.7, 1.25, 3, m);
    for (const s of [-1, 1]) {
      ajouter(g, new CylinderGeometry(0.42, 0.42, 6.5, 12), m.corps, s * 1.5, 0.45, 0.6, Math.PI / 2, 0, 0).scale.set(1, 1, 0.75);
      ajouter(g, new ConeGeometry(0.42, 1.0, 12), m.corps, s * 1.5, 0.45, 4.35, Math.PI / 2, 0, 0).scale.set(1, 1, 0.75);
      for (const z of [-0.5, 1.8]) ajouter(g, new CylinderGeometry(0.05, 0.05, 1.6, 6), m.noir, s * 1.1, 1.25, z, 0, 0, s * 0.5);
    }
  },
  // le chasseur de collection : aile elliptique basse, long capot, verriere, helice quadripale
  warbird(g, m) {
    fuselage(g, m.corps, 0.6, 4.2, 1.6, 0.4, 1.4, 3.0, 0.15);
    ajouter(g, new SphereGeometry(0.45, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), verre(), 0, 2.05, -0.5).scale.set(1, 0.9, 2.2);
    for (const s of [-1, 1]) { const a = ajouter(g, new SphereGeometry(1, 20, 6), m.corps, s * 2.6, 1.2, 0.3); a.scale.set(2.6, 0.08, 1.15); }
    ajouter(g, new CircleGeometry(0.4, 16), mat("#1E3A8A"), 3.5, 1.29, 0.3, -Math.PI / 2, 0, 0);
    ajouter(g, new CircleGeometry(0.4, 16), mat("#1E3A8A"), -3.5, 1.29, 0.3, -Math.PI / 2, 0, 0);
    empennage(g, m, 3.2, 1.3, 1.65, -4.1);
    helice(g, 0, 1.6, 3.65, 1.4, 4, m);
    train(g, m, [[-1.4, 0.9], [1.4, 0.9], [0, -4.0]], 1.0, 0.32);
  },
  // le bimoteur d'affaires a turbopropulseurs, empennage en T
  turboprop(g, m) {
    fuselage(g, m.blanc, 0.85, 7.5, 1.9, 0.6, 1.6, 3.5, 0.25);
    ajouter(g, new BoxGeometry(1.75, 0.16, 9.5), m.corps, 0, 1.5, 0.3);
    hublots(g, 5, 2.05, 2.4, 0.9, 0.86);
    ajouter(g, new SphereGeometry(0.8, 14, 10), verre(), 0, 2.15, 4.3).scale.set(0.9, 0.5, 1.2);
    aile(g, m.blanc, 16, 2.2, 1.45, 0.5);
    for (const s of [-1, 1]) {
      ajouter(g, new CylinderGeometry(0.45, 0.4, 3.2, 12), m.blanc, s * 2.8, 1.55, 1.2, Math.PI / 2, 0, 0);
      helice(g, s * 2.8, 1.55, 2.95, 1.3, 4, m);
    }
    empennage(g, m, 5.2, 2.4, 2.3, -6.4, true);
    train(g, m, [[0, 4.2], [-2.8, 0.5], [2.8, 0.5]], 0.8);
  },
  // le jet ultra-long-courrier : fuselage long, aile en fleche, deux reacteurs a l'arriere, empennage en T
  jetlong(g, m) {
    fuselage(g, m.blanc, 1.15, 11, 2.2, 0.5, 2.6, 3.6, 0.3);
    ajouter(g, new BoxGeometry(2.33, 0.2, 13.5), m.corps, 0, 1.75, 0.2);
    hublots(g, 8, 2.5, 4.2, 1.1, 1.16);
    ajouter(g, new SphereGeometry(0.8, 14, 10), verre(), 0, 2.65, 6.6).scale.set(1, 0.5, 1.2);
    aile(g, m.blanc, 18, 3.0, 1.55, -0.2, 0.42, 0.06);
    for (const s of [-1, 1]) { ajouter(g, new BoxGeometry(0.12, 1.2, 1.4), m.corps, s * 8.6, 2.15, -2.1).rotation.x = -0.3; reacteur(g, m, s * 1.9, 2.75, -4.8, 0.62, 3.0); }
    empennage(g, m, 6, 3.2, 2.8, -8.0, true);
    train(g, m, [[0, 5.5], [-1.6, -0.8], [1.6, -0.8]], 1.0, 0.32);
  },
  // l'avion de ligne VIP : quatre reacteurs sous les ailes, la bosse du pont superieur
  ligne(g, m) {
    fuselage(g, m.blanc, 2.2, 22, 3.6, 0, 4.0, 7, 0.5);
    ajouter(g, new BoxGeometry(4.45, 0.4, 26), m.corps, 0, 2.9, -0.5);
    ajouter(g, new SphereGeometry(1.7, 18, 12), m.blanc, 0, 4.9, 6.6).scale.set(1, 0.75, 4.2);   // la bosse
    hublots(g, 18, 4.2, 9.5, 1.1, 2.21);
    ajouter(g, new SphereGeometry(1.0, 14, 10), verre(), 0, 5.9, 11.8).scale.set(1, 0.4, 1.0);
    aile(g, m.blanc, 46, 7, 2.6, -1.0, 0.5, 0.08, 0.35);
    for (const s of [-1, 1]) for (const e of [7, 13.5]) reacteur(g, m, s * e, 1.6, 1.8 - e * 0.45, 1.1, 4.2);
    empennage(g, m, 16, 8, 4.2, -17.5);
    train(g, m, [[0, 13], [-2.6, -1.5], [2.6, -1.5], [-1.2, -1.5], [1.2, -1.5]], 1.4, 0.5);
  },
  // le supersonique : aile delta, nez basculant, quatre reacteurs en nacelles sous l'aile
  supersonique(g, m) {
    ajouter(g, new CylinderGeometry(1.25, 1.25, 20, 18), m.blanc, 0, 3.6, -1, Math.PI / 2, 0, 0);
    ajouter(g, new ConeGeometry(1.25, 6.5, 18), m.blanc, 0, 3.4, 12.2, Math.PI / 2 + 0.06, 0, 0);      // le nez (legerement baisse)
    ajouter(g, new ConeGeometry(1.25, 3, 18), m.blanc, 0, 3.6, -12.5, -Math.PI / 2, 0, 0);
    hublots(g, 14, 3.9, 6.5, 1.1, 1.26);
    ajouter(g, new BoxGeometry(2.55, 0.12, 20), m.corps, 0, 3.15, -1);
    for (const s of [-1, 1]) {
      const d = ajouter(g, new CylinderGeometry(0.01, 9, 18, 3), m.blanc, s * 0.01, 2.6, -4, Math.PI / 2, 0, 0);
      d.scale.set(1, 1, 0.03); d.rotation.y = 0;
      for (const e of [2.2, 3.6]) reacteur(g, m, s * e, 2.1, -7, 0.55, 5);
    }
    ajouter(g, new BoxGeometry(0.15, 4.8, 5.5), m.blanc, 0, 6.2, -10.5).rotation.x = -0.45;
    train(g, m, [[0, 7], [-3, -4], [3, -4]], 2.0, 0.5);
  },
  // l'helicoptere ecole a bulle, deux pales, poutre en treillis
  helileger(g, m) {
    ajouter(g, new SphereGeometry(0.9, 18, 14), verre(), 0, 1.5, 0.5).scale.set(1, 1, 1.1);
    ajouter(g, new BoxGeometry(1.2, 0.6, 1.3), m.corps, 0, 1.05, -0.3);
    ajouter(g, new CylinderGeometry(0.08, 0.06, 4, 8), m.corps, 0, 1.55, -2.6, Math.PI / 2, 0, 0);
    ajouter(g, new BoxGeometry(0.08, 0.7, 0.5), m.corps, 0, 1.8, -4.6);
    for (const x of [-0.8, 0.8]) { ajouter(g, new CylinderGeometry(0.05, 0.05, 2.6, 8), m.noir, x, 0.15, 0.2, Math.PI / 2, 0, 0); ajouter(g, new CylinderGeometry(0.04, 0.04, 0.9, 6), m.noir, x * 0.9, 0.55, 0.2); }
    rotorPrincipal(g, m, 2.45, 0.1, 3.85, 2);
    const q = new Group(); q.position.set(0.15, 1.75, -4.6); ajouter(q, new BoxGeometry(0.03, 1.0, 0.12), m.noir, 0, 0, 0); g.add(q);
    g.userData.rotors.push({ o: q, axe: "x", vit: 60 });
  },
  // l'helicoptere VIP biturbine : long, elance, rotor a 5 pales, fenestron, train rentre
  helivip(g, m) {
    ajouter(g, new SphereGeometry(1.4, 18, 14), m.corps, 0, 1.9, 0.6).scale.set(1, 0.95, 2.4);
    ajouter(g, new SphereGeometry(1.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), verre(), 0, 2.15, 2.6, -0.6, 0, 0).scale.set(1, 1, 1.2);
    hublots(g, 3, 2.1, 0.8, 0.9, 1.38);
    ajouter(g, new BoxGeometry(2.4, 0.08, 3), mat("#E0B43A", { metalness: 1, roughness: 0.25 }), 0, 1.55, 0.6);   // le filet dore
    ajouter(g, new CylinderGeometry(0.3, 0.55, 5.6, 12), m.corps, 0, 2.3, -4.2, Math.PI / 2, 0, 0);
    ajouter(g, new CylinderGeometry(0.75, 0.75, 0.32, 20), m.corps, 0, 2.7, -7.1, 0, 0, Math.PI / 2);         // le fenestron
    ajouter(g, new BoxGeometry(2.0, 0.08, 0.6), m.corps, 0, 2.3, -5.6);
    ajouter(g, new BoxGeometry(1.4, 0.55, 1.6), m.corps, 0, 3.15, 0.2);
    for (const [x, z] of [[-0.9, 1.6], [0.9, 1.6], [0, -1.2]]) ajouter(g, new CylinderGeometry(0.2, 0.2, 0.14, 10), m.noir, x, 0.22, z, 0, 0, Math.PI / 2);
    rotorPrincipal(g, m, 3.55, 0.2, 6.6, 5);
  },
  // l'autogire : cadre ouvert, deux sieges en tandem, rotor libre, helice propulsive
  autogire(g, m) {
    ajouter(g, new SphereGeometry(0.55, 14, 10), m.corps, 0, 1.15, 0.6).scale.set(1, 0.9, 2.0);
    ajouter(g, new BoxGeometry(0.5, 0.06, 0.4), verre(), 0, 1.65, 1.4).rotation.x = -0.6;
    ajouter(g, new CylinderGeometry(0.06, 0.06, 2.4, 8), m.noir, 0, 0.9, -1.4, Math.PI / 2, 0, 0);
    ajouter(g, new BoxGeometry(0.06, 1.0, 0.7), m.corps, 0, 1.3, -2.6);
    ajouter(g, new CylinderGeometry(0.06, 0.06, 1.7, 8), m.noir, 0, 1.95, -0.2);
    helice(g, 0, 1.25, -0.75, 0.8, 3, m);
    g.userData.rotors[g.userData.rotors.length - 1].o.rotation.y = Math.PI;
    for (const [x, z] of [[-0.8, 0.0], [0.8, 0.0], [0, 1.6]]) { ajouter(g, new CylinderGeometry(0.2, 0.2, 0.12, 10), m.noir, x, 0.2, z, 0, 0, Math.PI / 2); ajouter(g, new CylinderGeometry(0.03, 0.03, 0.8, 6), m.noir, x * 0.6, 0.55, z); }
    rotorPrincipal(g, m, 2.85, -0.2, 4.2, 2, 30);
  },
};
