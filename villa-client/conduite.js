// Conduire pour de vrai : une physique de voiture (modele « bicyclette » : les pneus avant et arriere tiennent la
// route jusqu'a leur limite d'adherence, au-dela on glisse), une boite automatique, le frein a main qui fait
// deraper, des traces de pneus, le bruit du moteur, la caisse qui roule et tangue. Elle sert au circuit de la villa
// et aux rues de Soléra. Les voitures sont les modeles libres (CC0) du « Car Kit » de Kenney.
//
// Le roadster « Eclair » (une creation de Libertia, pas une marque) a des propulseurs : il saute et plane un instant.
import * as Ch from "../lib/jeux/chocs.js";
import {
  AudioListener, BoxGeometry, CanvasTexture, Sprite, SpriteMaterial, BufferAttribute, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, Box3, Vector3, ConeGeometry, AdditiveBlending, Color,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MODELES_AIR, PhysiqueAir, animerAeronef, construireAeronef } from "./aeronefs.js";
import { MODELES_BATEAUX, construireBateau } from "./bateaux.js";
import { construireMotoLuxe, construireVoitureLuxe, habitacleGenerique } from "./voitures-luxe.js";
import { CATALOGUE_ROUTE } from "../lib/jeux/vie.js";
import { reglagesRoute } from "../lib/jeux/vehicules-luxe.js";
import { Reels } from "./sons-reels.js";
import { MONTURES, REGLAGES } from "../lib/jeux/chevaux.js";
import { animerPattes, construireCheval, construireQuad } from "./montures.js";
export { PhysiqueAir, animerAeronef };

/* global __VERSIONS__ */
const VERSIONS = typeof __VERSIONS__ === "object" ? __VERSIONS__ : {};
const url = (nom) => `/assets/villa/${nom}${VERSIONS[nom] ? `?v=${VERSIONS[nom]}` : ""}`;

// ---------------------------------------------------------------- les vehicules
// masse (kg), empattement (a : centre -> avant, b : centre -> arriere), adherence, rigidite des pneus,
// force du moteur au demarrage (N), puissance (W), vitesse de pointe (m/s), freins (N), longueur du modele (m).
export const MODELES = {
  course: { nom: "Voiture de course", fichier: "race-future", code: 21, masse: 950, a: 1.25, b: 1.35, mu: 1.25, raideur: 72000, force: 9800, puissance: 180000, vmax: 45, frein: 14000, longueur: 4.3, son: "sport" },
  woro: { nom: "Woro-woro", fichier: "taxi", code: 28, masse: 1250, a: 1.3, b: 1.4, mu: 1.0, raideur: 55000, force: 6200, puissance: 70000, vmax: 42, frein: 11000, longueur: 4.4, son: "ville" },
  quatre: { nom: "4x4 Lagune", fichier: "suv", code: 29, masse: 1900, a: 1.4, b: 1.45, mu: 0.95, raideur: 70000, force: 9000, puissance: 120000, vmax: 46, frein: 15000, longueur: 4.7, son: "diesel" },
  gt: { nom: "Sportive Libertia GT", fichier: "sedan-sports", code: 30, masse: 1350, a: 1.3, b: 1.35, mu: 1.15, raideur: 68000, force: 9500, puissance: 260000, vmax: 70, frein: 16000, longueur: 4.5, son: "sport" },
  eclair: { nom: "Éclair Libertia (roadster à propulseurs)", fichier: "race-future", code: 31, masse: 1250, a: 1.3, b: 1.3, mu: 1.25, raideur: 80000, force: 14000, puissance: 400000, vmax: 80, frein: 17000, longueur: 4.4, son: "electrique", saut: true },
  // les vehicules typiques des villes (modeles du Car Kit, reglages propres : poids, adherence, puissance)
  gbaka: { nom: "Gbaka", fichier: "van", code: 84, masse: 2600, a: 1.6, b: 1.7, mu: 0.9, raideur: 60000, force: 7200, puissance: 90000, vmax: 36, frein: 13000, longueur: 5.2, son: "diesel" },
  neigeux: { nom: "4x4 des neiges", fichier: "suv", code: 85, masse: 2100, a: 1.4, b: 1.45, mu: 1.3, raideur: 72000, force: 9800, puissance: 140000, vmax: 44, frein: 16000, longueur: 4.7, son: "diesel" },
  kei: { nom: "Kei-car", fichier: "hatchback-sports", code: 86, masse: 800, a: 1.0, b: 1.05, mu: 1.0, raideur: 42000, force: 4200, puissance: 52000, vmax: 38, frein: 9000, longueur: 3.6, son: "ville" },
  mesa: { nom: "Pick-up Mesa V8", fichier: "truck", code: 87, masse: 2400, a: 1.6, b: 1.7, mu: 1.0, raideur: 78000, force: 10500, puissance: 230000, vmax: 54, frein: 15000, longueur: 5.4, son: "diesel" },
  police: { nom: "Voiture de police", fichier: "police", code: 32, masse: 1500, a: 1.35, b: 1.4, mu: 1.1, raideur: 66000, force: 8800, puissance: 170000, vmax: 56, frein: 15500, longueur: 4.6, son: "sport" },
  djakarta: { nom: "Moto djakarta", fichier: null, code: 22, masse: 220, a: 0.65, b: 0.7, mu: 0.9, raideur: 9000, force: 2600, puissance: 22000, vmax: 30, frein: 2400, longueur: 2, son: "moto", deuxRoues: true },
  // la gamme de la concession (codes 75 a 83 et 107, les memes que dans lib/jeux/vie.js) : les modeles du Car Kit, une teinte
  // (multipliee sur la carrosserie) et d'autres reglages. « neige » : garde son adherence sur la neige et le verglas.
  citadine: { nom: "Citadine Cauri", fichier: "sedan", teinte: "#9FE0C8", code: 75, masse: 980, a: 1.15, b: 1.2, mu: 1.0, raideur: 48000, force: 5200, puissance: 55000, vmax: 38, frein: 9500, longueur: 3.9, son: "ville" },
  scooter: { nom: "Scooter Néon", fichier: null, code: 107, masse: 140, a: 0.55, b: 0.6, mu: 0.9, raideur: 7000, force: 1900, puissance: 9000, vmax: 22, frein: 2000, longueur: 1.8, son: "moto", deuxRoues: true },
  taxi: { nom: "Taxi Jaune", fichier: "sedan", teinte: "#FFD43B", code: 76, masse: 1300, a: 1.3, b: 1.4, mu: 1.0, raideur: 56000, force: 6400, puissance: 75000, vmax: 43, frein: 11500, longueur: 4.5, son: "ville" },
  camionnette: { nom: "Camionnette Savane", fichier: "van", code: 77, masse: 2100, a: 1.5, b: 1.6, mu: 0.95, raideur: 62000, force: 7600, puissance: 85000, vmax: 38, frein: 12500, longueur: 5.4, son: "diesel" },
  pickup: { nom: "Pick-up Brousse", fichier: "delivery", teinte: "#E9C98B", code: 78, masse: 2000, a: 1.45, b: 1.5, mu: 0.95, raideur: 64000, force: 8200, puissance: 100000, vmax: 42, frein: 13000, longueur: 5.1, son: "diesel" },
  suv: { nom: "SUV Harmattan", fichier: "suv", teinte: "#C7B8F0", code: 79, masse: 1800, a: 1.4, b: 1.45, mu: 1.0, raideur: 68000, force: 8600, puissance: 115000, vmax: 48, frein: 14500, longueur: 4.7, son: "diesel" },
  neige: { nom: "Boréal 4x4 (spécial neige)", fichier: "suv", teinte: "#DCEBFA", code: 80, masse: 2000, a: 1.4, b: 1.45, mu: 1.1, raideur: 72000, force: 9400, puissance: 125000, vmax: 44, frein: 16000, longueur: 4.8, son: "diesel", neige: true },
  sportive: { nom: "Sportive Mistral", fichier: "hatchback-sports", teinte: "#FF8A7A", code: 81, masse: 1250, a: 1.25, b: 1.3, mu: 1.12, raideur: 66000, force: 9000, puissance: 220000, vmax: 62, frein: 15500, longueur: 4.2, son: "sport" },
  toutterrain: { nom: "Baroudeur 4x4 Dune", fichier: "suv", teinte: "#E8C77A", code: 82, masse: 2100, a: 1.45, b: 1.5, mu: 1.0, raideur: 74000, force: 10000, puissance: 140000, vmax: 50, frein: 16000, longueur: 4.9, son: "diesel" },
  supercar: { nom: "Supercar Zénith", fichier: "race-future", teinte: "#F2F4F8", code: 83, masse: 1150, a: 1.25, b: 1.3, mu: 1.22, raideur: 78000, force: 12500, puissance: 340000, vmax: 76, frein: 17000, longueur: 4.4, son: "sport" },
  // une limousine allongee (dessinee ici : 6,4 m, un empattement de 4,2 m : elle tourne large, elle glisse, elle en impose)
  limousine: { nom: "Limousine Prestige", fichier: null, code: 35, masse: 2800, a: 2.0, b: 2.2, mu: 1.0, raideur: 78000, force: 8200, puissance: 165000, vmax: 52, frein: 14500, longueur: 6.4, son: "diesel" },
  // le grand catalogue (lib/jeux/vehicules-luxe.js) : reglages deduits de la fiche technique de chaque voiture ou moto
  ...Object.fromEntries(Object.keys(CATALOGUE_ROUTE).map((k) => [k, reglagesRoute(k)])),
  ...MODELES_AIR,
  ...MODELES_BATEAUX,
  // les montures des pays (lib/jeux/chevaux.js) : chevaux et quads, dessines dans montures.js
  ...Object.fromEntries(Object.entries(MONTURES).map(([k, m]) => [k, { nom: m.nom, fichier: null, code: m.code, ...REGLAGES[m.role], robe: m.robe, teinte: m.couleur }])),
  velo: { nom: "Vélo", fichier: null, code: 27, masse: 90, a: 0.5, b: 0.55, mu: 0.85, raideur: 3200, force: 380, puissance: 600, vmax: 11, frein: 900, longueur: 1.8, son: null, deuxRoues: true, pedales: true },
};
export const modeleDeCode = (code) => Object.entries(MODELES).find(([, m]) => m.code === code)?.[0] || null;
// le circuit garde ses deux codes : 21 = voiture de course, 22 = moto
export const CODES_VEHICULES = new Set(Object.values(MODELES).map((m) => m.code));

// ---------------------------------------------------------------- les modeles 3D
const cache = new Map();
let chargeur = null;
function chargerGlb(fichier) {
  if (!cache.has(fichier)) {
    chargeur = chargeur || new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    cache.set(fichier, chargeur.loadAsync(url(`vehicules/${fichier}.glb`)).then((g) => g.scene).catch(() => null));
  }
  return cache.get(fichier);
}

// Les modeles du Car Kit regardent deja vers +z (l avant de nos vehicules) : verifie sur capture le 23/10.
const DEMI_TOUR = false;

// Un modele du Car Kit fondu en UNE geometrie (caisse et roues), a la bonne taille, regardant +z : pour les voitures
// garees de la ville, dessinees par centaines en un seul appel (InstancedMesh).
export async function geometrieVehicule(fichier, longueur = 4.3) {
  const scene = await chargerGlb(fichier);
  if (!scene) return null;
  const m = scene.clone(true);
  normaliser(m, longueur);
  const g = new Group();
  g.add(m);
  g.updateMatrixWorld(true);
  const geos = [];
  let materiau = null;
  m.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone();
    for (const nom of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(nom)) geo.deleteAttribute(nom);
    // les attributs quantifies (gltfpack) en nombres a virgule : sinon on ne peut pas les fondre ensemble
    for (const nom of ["position", "normal", "uv"]) {
      const a = geo.getAttribute(nom);
      if (a && (a.array.constructor !== Float32Array || a.isInterleavedBufferAttribute || a.normalized)) {
        const t = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) t[i * a.itemSize + k] = a.getComponent(i, k);
        geo.setAttribute(nom, new BufferAttribute(t, a.itemSize));
      }
    }
    geo.applyMatrix4(o.matrixWorld);
    geos.push(geo.index ? geo.toNonIndexed() : geo);
    materiau = materiau || o.material;
  });
  const fondue = geos.length ? mergeGeometries(geos, false) : null;
  return fondue ? { geometrie: fondue, materiau } : null;
}

function normaliser(m, longueur) {
  const boite = new Box3().setFromObject(m);
  const t = boite.getSize(new Vector3());
  const e = longueur / Math.max(t.x, t.z);
  m.scale.setScalar(e);
  m.rotation.y = (t.x > t.z ? Math.PI / 2 : 0) + (DEMI_TOUR ? Math.PI : 0);
  m.updateMatrixWorld(true);
  const b2 = new Box3().setFromObject(m);
  m.position.x -= (b2.min.x + b2.max.x) / 2;
  m.position.z -= (b2.min.z + b2.max.z) / 2;
  m.position.y -= b2.min.y;
}

// Une voiture du Car Kit, mise a l'echelle (sa longueur) et tournee pour regarder +z ; ses roues sont rangees a
// part (« roues ») pour tourner et braquer. En attendant le fichier : une silhouette.
// la longueur de certains modeles (une camionnette n'a pas la taille d'une berline)
const LONGUEURS = { van: 5.6, delivery: 5.4, truck: 7, ambulance: 5.4, police: 4.6, suv: 4.7 };
// perso : la personnalisation de l'atelier (peinture, finition, jantes, vitres, neons, kit, plaque), voir lib/jeux/vehicules-luxe.js
export function creerVehicule(type, couleur = "#2D9CF6", modele = null, perso = null) {
  const d = MODELES[type] || MODELES.woro;
  const lon = modele ? (LONGUEURS[modele] || d.longueur) : d.longueur;
  const g = new Group();
  g.userData = { type, roues: [], avant: [], phares: [], stops: [] };
  if (d.air) return construireAeronef(g, type, couleur);
  if (d.bateau) return construireBateau(g, type, couleur);
  if (type === "limousine") { construireLimousine(g, perso?.peinture || couleur); habitacleGenerique(g, 6.4, "#E6D7BC"); g.userData.cockpit = { x: 0.36, y: 1.25, z: 0.9 }; return g; }
  if (d.forme && d.forme !== "fichier" && !modele) {
    const C = CATALOGUE_ROUTE[type];
    const infos = { ...d, rarete: C?.rarete, places: typeof C?.fiche?.places === "number" ? C.fiche.places : 5, nom: C?.nom };
    if (d.deuxRoues) return construireMotoLuxe(g, infos, couleur, perso || {});
    construireVoitureLuxe(g, infos, couleur, perso || {});
    ajouterFaisceau(g, g.userData.demiLongueur || d.longueur / 2);
    return g;
  }
  if (d.cheval) return construireCheval(g, d.robe);
  if (d.quad) return construireQuad(g, d.teinte || couleur);
  if (d.moto) return construireMoto(g, d.teinte || couleur);
  if (type === "velo") return construireVelo(g, couleur);
  if (type === "djakarta" || type === "scooter") return construireMoto(g, couleur);
  const provisoire = new Mesh(new BoxGeometry(1.8, 1.2, lon), new MeshStandardMaterial({ color: couleur, roughness: 0.4, metalness: 0.3 }));
  provisoire.position.y = 0.75;
  g.add(provisoire);
  chargerGlb(modele || d.fichier).then((scene) => {
    if (!scene) return;
    const m = scene.clone(true);
    // la taille : les modeles Kenney mesurent quelques unites ; on les met a la longueur voulue, regardant +z
    normaliser(m, lon);
    m.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.material = o.material.clone();
        o.material.roughness = Math.min(o.material.roughness ?? 0.6, 0.45);
        o.material.metalness = 0.25;
        if (d.teinte && !/^wheel/.test(o.name || "") && o.material.color) o.material.color.multiply(new Color(d.teinte));
      }
      // seules les roues au sol (« wheel-front-left »...) tournent : la roue de secours du 4x4 (« wheel-back »,
      // accrochee au hayon) reste fixe
      if (/^wheel-(?:front|back)-(?:left|right)/.test(o.name || "")) {
        g.userData.retourne = DEMI_TOUR;
        g.userData.roues.push(o);
        if (/front/.test(o.name)) g.userData.avant.push(o);
      }
    });
    // des phares et des feux stop qui s'allument (la nuit, au freinage)
    const L = lon / 2 - 0.05;
    for (const x of [-0.55, 0.55]) {
      const phare = new Mesh(new PlaneGeometry(0.32, 0.14), new MeshBasicMaterial({ color: "#FFF5D6" }));
      phare.position.set(x, 0.62, L);
      g.add(phare);
      g.userData.phares.push(phare);
      const stop = new Mesh(new PlaneGeometry(0.3, 0.12), new MeshBasicMaterial({ color: "#5A0E0E" }));
      stop.position.set(x, 0.7, -L);
      stop.rotation.y = Math.PI;
      g.add(stop);
      g.userData.stops.push(stop);
    }
    ajouterFaisceau(g, L);
    // l'Eclair : deux tuyeres a l'arriere (elles crachent une flamme bleue quand on saute)
    if (d.saut) {
      const flammes = [];
      for (const x of [-0.45, 0.45]) {
        const f = new Mesh(new ConeGeometry(0.16, 0.9, 10), new MeshBasicMaterial({ color: "#7DD3FC", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
        f.rotation.x = -Math.PI / 2;
        f.position.set(x, 0.55, -L - 0.4);
        g.add(f);
        flammes.push(f);
      }
      g.userData.flammes = flammes;
    }
    if ((modele || d.fichier) === "police") { const gy = gyrophare(); g.add(gy); g.userData.gyroGroupe = gy; }
    provisoire.removeFromParent();
    provisoire.geometry.dispose();
    g.add(m);
    // un habitacle (tableau de bord, volant, compteurs, sieges) pour la vue « Habitacle »
    if (!d.deuxRoues) { habitacleGenerique(g, lon); g.userData.cockpit = g.userData.cockpit || { x: 0.36, y: 1.15, z: -0.1 }; }
    g.userData.quandPret?.();
  });
  return g;
}

// le faisceau des phares : une tache de lumiere douce posee sur la route devant la voiture (visible la nuit)
function ajouterFaisceau(g, L) {
  const faisceau = new Mesh(new PlaneGeometry(3.6, 10), new MeshBasicMaterial({ map: textureFaisceau(), color: "#FFF1C4", transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
  faisceau.rotation.x = -Math.PI / 2;
  faisceau.position.set(0, 0.05, L + 5.2);
  faisceau.renderOrder = 2;
  g.add(faisceau);
  g.userData.faisceau = faisceau;
}

let texFaisceau = null;
function textureFaisceau() {
  if (texFaisceau) return texFaisceau;
  const c = document.createElement("canvas");
  c.width = 64; c.height = 128;
  const g = c.getContext("2d");
  const d = g.createLinearGradient(0, 128, 0, 0);          // fort pres de la voiture, s'eteint au loin
  d.addColorStop(0, "rgba(255,255,255,0.85)"); d.addColorStop(0.6, "rgba(255,255,255,0.25)"); d.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = d;
  g.beginPath(); g.moveTo(24, 128); g.lineTo(40, 128); g.lineTo(62, 0); g.lineTo(2, 0); g.closePath(); g.fill();
  texFaisceau = new CanvasTexture(c);
  return texFaisceau;
}

// Le velo de ville : cadre, deux roues a rayons, guidon, selle (l'avatar pedale : code 27).
function construireVelo(g, couleur) {
  const cadre = new MeshStandardMaterial({ color: couleur, roughness: 0.35, metalness: 0.5 });
  const noir = new MeshStandardMaterial({ color: "#16181B", roughness: 0.8 });
  const acier = new MeshStandardMaterial({ color: "#C8CDD3", roughness: 0.3, metalness: 0.9 });
  for (const z of [0.55, -0.55]) {
    const roue = new Group();
    const pneu = new Mesh(new CylinderGeometry(0.34, 0.34, 0.05, 24, 1, true), noir);
    pneu.rotation.z = Math.PI / 2;
    roue.add(pneu);
    for (let k = 0; k < 6; k++) { const r = new Mesh(new BoxGeometry(0.01, 0.64, 0.01), acier); r.rotation.x = (k * Math.PI) / 6; roue.add(r); }
    roue.position.set(0, 0.34, z);
    g.add(roue);
    g.userData.roues.push(roue);
    if (z > 0) g.userData.avant.push(roue);
  }
  const barre = (l, x, y, z, rx) => { const b = new Mesh(new CylinderGeometry(0.025, 0.025, l, 8), cadre); b.position.set(x, y, z); b.rotation.x = rx; g.add(b); };
  barre(0.95, 0, 0.62, 0, Math.PI / 2 - 0.25);
  barre(0.6, 0, 0.5, -0.25, 0.5);
  barre(0.55, 0, 0.62, 0.42, -0.35);
  const guidon = new Mesh(new BoxGeometry(0.55, 0.03, 0.03), acier);
  guidon.position.set(0, 0.95, 0.38);
  g.add(guidon);
  const selle = new Mesh(new BoxGeometry(0.14, 0.05, 0.26), noir);
  selle.position.set(0, 0.86, -0.3);
  g.add(selle);
  return g;
}

// La limousine Prestige : caisse allongee, vitres teintees, chrome, trois essieux (six roues dont deux directrices).
function construireLimousine(g, couleur) {
  const caisse = new MeshStandardMaterial({ color: couleur, roughness: 0.22, metalness: 0.55 });
  const noir = new MeshStandardMaterial({ color: "#111418", roughness: 0.7 });
  const chrome = new MeshStandardMaterial({ color: "#D4D9E0", roughness: 0.18, metalness: 0.95 });
  const vitre = new MeshStandardMaterial({ color: "#0C1722", roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.82 });
  const boite = (mat, l, hh, p, x, y, z, rx = 0) => { const m = new Mesh(new BoxGeometry(l, hh, p), mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; g.add(m); return m; };
  boite(caisse, 1.95, 0.62, 6.2, 0, 0.66, 0);                       // la caisse
  boite(caisse, 1.9, 0.3, 1.5, 0, 0.98, 2.35, 0.08);                // le capot
  boite(caisse, 1.82, 0.12, 3.9, 0, 1.52, -0.55);                   // le toit
  boite(vitre, 1.86, 0.52, 3.9, 0, 1.2, -0.55);                     // les vitres teintees
  for (const z of [-2.0, -1.2, -0.4, 0.4, 1.2]) boite(caisse, 1.9, 0.54, 0.06, 0, 1.2, z - 0.55);   // les montants
  boite(vitre, 1.7, 0.42, 0.06, 0, 1.18, 1.52, 0.5);                // le pare-brise
  boite(chrome, 1.97, 0.05, 6.22, 0, 0.98, 0);                      // la baguette chromee
  boite(chrome, 1.1, 0.26, 0.06, 0, 0.72, 3.12);                    // la calandre
  boite(noir, 1.7, 0.2, 0.08, 0, 0.45, 3.13);                       // le bouclier
  boite(new MeshBasicMaterial({ color: "#FFF7D6" }), 0.34, 0.14, 0.05, -0.7, 0.78, 3.14);
  boite(new MeshBasicMaterial({ color: "#FFF7D6" }), 0.34, 0.14, 0.05, 0.7, 0.78, 3.14);
  boite(new MeshBasicMaterial({ color: "#C81E1E" }), 0.4, 0.14, 0.05, -0.68, 0.8, -3.12);
  boite(new MeshBasicMaterial({ color: "#C81E1E" }), 0.4, 0.14, 0.05, 0.68, 0.8, -3.12);
  boite(chrome, 0.9, 0.05, 0.04, 0, 0.9, -3.12);
  // un petit drapeau-fanion sur l'aile : une limousine d'apparat
  boite(chrome, 0.02, 0.3, 0.02, 0.7, 1.15, 2.7);
  boite(new MeshBasicMaterial({ color: "#FBBF24" }), 0.2, 0.12, 0.02, 0.8, 1.28, 2.7);
  // trois essieux : les deux roues de l'avant braquent
  const pneu = new CylinderGeometry(0.37, 0.37, 0.26, 20);
  const jante = new CylinderGeometry(0.2, 0.2, 0.28, 12);
  for (const z of [2.15, -1.2, -2.3]) {
    for (const x of [-0.92, 0.92]) {
      const roue = new Group();
      const p = new Mesh(pneu, noir); p.rotation.z = Math.PI / 2; roue.add(p);
      const j = new Mesh(jante, chrome); j.rotation.z = Math.PI / 2; roue.add(j);
      roue.position.set(x, 0.37, z);
      g.add(roue);
      g.userData.roues.push(roue);
      if (z > 0) g.userData.avant.push(roue);
    }
  }
  return g;
}

function construireMoto(g, couleur) {
  const carenage = new MeshStandardMaterial({ color: couleur, roughness: 0.35, metalness: 0.35 });
  const noir = new MeshStandardMaterial({ color: "#15171A", roughness: 0.8 });
  const chrome = new MeshStandardMaterial({ color: "#C9CED6", roughness: 0.25, metalness: 0.9 });
  for (const z of [0.78, -0.72]) {
    const r = new Mesh(new CylinderGeometry(0.36, 0.36, 0.16, 18), noir);
    r.rotation.z = Math.PI / 2;
    r.position.set(0, 0.36, z);
    g.add(r);
    g.userData.roues.push(r);
  }
  const boite = (mat, l, hh, p, x, y, z, rx = 0) => { const m = new Mesh(new BoxGeometry(l, hh, p), mat); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); };
  boite(carenage, 0.38, 0.32, 0.8, 0, 0.78, 0.25);
  boite(noir, 0.32, 0.12, 0.7, 0, 0.8, -0.35);
  boite(carenage, 0.34, 0.4, 0.35, 0, 0.85, 0.72, 0.35);
  boite(chrome, 0.7, 0.05, 0.05, 0, 1.05, 0.55);
  boite(chrome, 0.06, 0.6, 0.06, 0, 0.62, 0.78, 0.35);
  return g;
}

// ---------------------------------------------------------------- la physique
// Etat : position (x, z), cap (rot ; avancer = (sin rot, cos rot)), vitesse dans le repere de la voiture (u : en avant,
// v : vers la gauche), vitesse de lacet (w), braquage (delta), hauteur (y, vy) pour les sauts.
export class Physique {
  constructor(type, x, z, rot) {
    this.d = MODELES[type] || MODELES.woro;
    this.type = type;
    this.x = x; this.z = z; this.rot = rot;
    this.u = 0; this.v = 0; this.w = 0; this.delta = 0;
    this.y = 0; this.vy = 0; this.enLAir = false;
    this.rapport = 1; this.regime = 900;
    this.glisse = 0;            // 0..1 : combien les pneus arriere glissent (traces, crissement)
    this.ax = 0; this.az = 0;   // accelerations (pour le roulis et le tangage de la caisse)
    this.choc = 0;              // un choc recent (camera qui tremble, bruit)
    this.reserve = 1;           // l'Eclair : la reserve des propulseurs (0..1)
    this.plane = 0;
    this.degats = 0;            // 0 (neuve) a 100 (en panne) : la voiture abimee perd de la puissance
    this.pneus = 0;             // pneus creves (0 a 4, par des balles ou des herses) : la voiture tire d'un cote, adhere moins, plafonne en vitesse
    this.cotePneu = Math.random() < 0.5 ? -1 : 1;
  }

  get vitesse() { return Math.hypot(this.u, this.v); }

  // c : { gaz 0..1, frein 0..1, braquage -1..1 (droite +), frainMain, saut } ; sol(x, z) -> { mu, resistance, y } ;
  // libre(x, z, r, y) -> collision
  maj(dt, c, sol, libre) {
    const d = this.d;
    const pas = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / pas;
    this.choc = Math.max(0, this.choc - dt * 2);
    for (let i = 0; i < pas; i++) this.etape(h, c, sol, libre);
    // la boite automatique (5 rapports) et le regime moteur (pour le son)
    const vr = Math.abs(this.u) / d.vmax;
    const seuils = [0, 0.2, 0.38, 0.56, 0.74];
    let r = 1;
    for (let k = seuils.length - 1; k >= 0; k--) if (vr >= seuils[k]) { r = k + 1; break; }
    this.rapport = this.u < -0.5 ? -1 : r;
    const dans = r === 1 ? vr / 0.2 : (vr - seuils[r - 1]) / ((seuils[r] ?? 1) - seuils[r - 1]);
    const vise = 900 + Math.min(1, Math.max(0, dans)) * 5600 + (c.gaz ? 600 : 0);
    this.regime += (vise - this.regime) * Math.min(1, dt * 8);
  }

  etape(h, c, sol, libre) {
    const d = this.d;
    const s = sol(this.x, this.z);
    // le braquage : progressif, et moins grand a haute vitesse (comme une vraie direction)
    const vit = Math.abs(this.u);
    const maxBraq = (d.deuxRoues ? 0.5 : 0.62) / (1 + (vit / 18) ** 2 * 1.4);
    const vise = -c.braquage * maxBraq;
    this.delta += Math.max(-2.6 * h, Math.min(2.6 * h, vise - this.delta));
    const L = d.a + d.b;
    // en l'air (saut de l'Eclair, ou bosse) : on garde son elan, la gravite fait le reste
    if (this.enLAir) {
      const propulse = d.saut && c.saut && this.reserve > 0;
      if (propulse) { this.reserve = Math.max(0, this.reserve - h * 0.55); this.vy += 13 * h; this.plane = 1; } else this.plane = Math.max(0, this.plane - h * 3);
      this.vy -= 16 * h;
      this.y += this.vy * h;
      this.w += (-c.braquage * 1.2 - this.w) * Math.min(1, h * 2);   // un peu de controle en l'air
      this.rot += this.w * h;
      this.u -= this.u * 0.02 * h;
      if (this.y <= s.y && this.vy <= 0) {
        this.y = s.y;
        this.enLAir = false;
        if (this.vy < -7) this.choc = 0.6;
        this.vy = 0;
      }
    } else {
      this.reserve = Math.min(1, this.reserve + h * 0.18);
      // le decollage, facon GTA : au bout d'un tremplin (le sol qui montait se derobe d'un coup), on part en l'air avec la vitesse
      // verticale qu'on avait en montant ; « vMont » est la vitesse a laquelle le sol nous soulevait (lissee)
      const vSol = (s.y - (this.ySol ?? s.y)) / Math.max(h, 1e-3);
      this.ySol = s.y;
      if (s.y < this.y - 0.3 && (this.vMont || 0) > 1.2 && vit > 6) {
        this.enLAir = true;
        this.vy = Math.min(9, this.vMont * 1.15);
        this.vMont = 0;
      } else this.vMont = Math.max(0, (this.vMont || 0) * 0.7 + vSol * 0.3);
      if (!this.enLAir) this.y += (s.y - this.y) * Math.min(1, h * 20);
      if (d.saut && c.saut && this.reserve > 0.35 && !this.sauteDeja) {
        this.enLAir = true;
        this.vy = 7.5;
        this.reserve -= 0.25;
        this.sauteDeja = true;
      }
      if (!c.saut) this.sauteDeja = false;
      const m = d.masse;
      const Iz = m * (d.a * d.a + d.b * d.b) * 0.55;
      const g = 9.81;
      // charge sur chaque essieu (avec le transfert de masse quand on accelere ou freine)
      const transfert = (m * this.ax * 0.5) / L * 0.45;
      const Nf = Math.max(m * g * 0.15, (m * g * d.b) / L - transfert);
      const Nr = Math.max(m * g * 0.15, (m * g * d.a) / L + transfert);
      const mu = d.mu * s.mu * (1 - 0.13 * (this.pneus || 0));
      // derive des pneus (angles de glissement) ; a tres basse vitesse, on passe au modele « sans glissement »
      const uAbs = Math.max(1.5, Math.abs(this.u));
      const af = Math.atan2(this.v + d.a * this.w, uAbs) - Math.sign(this.u || 1) * this.delta;
      const ar = Math.atan2(this.v - d.b * this.w, uAbs);
      const muArriere = c.freinMain ? mu * 0.42 : mu;
      let Fyf = Math.max(-mu * Nf, Math.min(mu * Nf, -d.raideur * af));
      let Fyr = Math.max(-muArriere * Nr, Math.min(muArriere * Nr, -d.raideur * ar));
      // le moteur (force limitee par la puissance), les freins, l'air, le roulement
      let Fx = 0;
      // facon jeu de voiture : « gaz » freine si l'on recule encore (puis repart en avant sans attendre), « frein » freine
      // en roulant puis, a l'arret, passe tout de suite la marche arriere (rien a changer, rien d'a-coups)
      let sante = (1 - 0.75 * Math.min(1, (this.degats || 0) / 100)) * (1 - 0.09 * (this.pneus || 0));          // une voiture abimee : moins de puissance, moins vite
      // en panne (100) : le moteur cale, la voiture roule au pas (on peut toujours descendre) ; la vitesse retombe en douceur
      this.enPanne = Ch.enPanne(this.degats) && !d.cheval;
      if (this.enPanne) { sante = 0.02; if (Math.abs(this.u) > 2) this.u -= Math.sign(this.u) * Math.min(Math.abs(this.u) - 2, h * 14); }
      // le cheval s'essouffle : au galop (plus de 9 m/s) son souffle baisse (~25 s de galop), au pas et au trot il revient ; essouffle (sous
      // 15 %), il ne depasse plus le trot tant qu'il n'a pas repris la moitie de son souffle
      if (d.cheval) {
        this.souffle = this.souffle ?? 1;
        this.souffle = Math.max(0, Math.min(1, this.souffle + (Math.abs(this.u) > 9 ? -0.04 : 0.07) * h));
        if (this.souffle < 0.15) this.essouffle = true; else if (this.souffle > 0.5) this.essouffle = false;
        if (this.essouffle) sante = Math.min(sante, 0.0);          // vmax x 0,55 : le trot
      }
      if (c.gaz > 0) {
        if (this.u > -0.5) Fx += c.gaz * (d.cheval ? Math.max(0.35, sante) : sante) * Math.min(d.force, d.puissance / Math.max(1, Math.abs(this.u))) * (Math.abs(this.u) < d.vmax * (0.55 + 0.45 * sante) ? 1 : 0);
        else Fx += c.gaz * d.frein * 0.9;
      }
      if (c.frein > 0) {
        if (this.u > 0.6) Fx -= c.frein * d.frein;
        else Fx -= c.frein * d.force * 0.75;                  // a l'arret, « frein » = marche arriere
      }
      if (c.freinMain && Math.abs(this.u) > 0.2) Fx -= Math.sign(this.u) * d.frein * 0.35;
      // traction limitee par l'adherence : en ville une voiture ne patine pas, la sportive si
      Fx = Math.max(-mu * (Nf + Nr), Math.min(mu * Nr * 1.6, Fx));
      const air = 0.38 * (d.deuxRoues ? 0.5 : 1);
      Fx -= air * this.u * Math.abs(this.u) + s.resistance * m * this.u * 0.06 + 18 * Math.sign(this.u) * (Math.abs(this.u) > 0.05 ? 1 : 0);
      if (this.u < -8) this.u += (-8 - this.u) * Math.min(1, h * 6);   // marche arriere : 29 km/h au plus
      const cos = Math.cos(this.delta);
      const sin = Math.sin(this.delta);
      const du = (Fx - Fyf * sin) / m + this.v * this.w;
      const dv = (Fyr + Fyf * cos) / m - this.u * this.w;
      const dw = (d.a * Fyf * cos - d.b * Fyr) / Iz;
      this.ax += (du - this.ax) * Math.min(1, h * 6);
      this.az += (dv + this.u * this.w - this.az) * Math.min(1, h * 6);
      this.u += du * h;
      this.v += dv * h;
      this.w += dw * h;
      // aide a la conduite (comme dans un jeu de voiture) : la caisse se redresse toute seule, pas de tete-a-queue au moindre coup de volant
      if (this.pneus > 0) this.w += this.cotePneu * Math.min(1, Math.abs(this.u) / 12) * (0.18 + 0.12 * this.pneus) * h * 6;     // la voiture tire d'un cote
      if (!c.freinMain && !d.deuxRoues) this.w -= this.w * Math.min(1, h * (0.9 + Math.min(1.5, Math.abs(this.u) / 25)));
      if (Math.abs(this.u) < 2) {
        // a basse vitesse : la voiture suit ses roues (pas de toupie a l'arret)
        const k = 1 - Math.abs(this.u) / 2;
        this.w += ((this.u * Math.tan(this.delta)) / L - this.w) * Math.min(1, h * 12 * k);
        this.v *= 1 - Math.min(1, h * 10 * k);
      }
      if (Math.abs(this.u) < 0.05 && !c.gaz && !c.frein) { this.u = 0; this.v *= 0.9; }
      this.glisse = Math.min(1, Math.max(Math.abs(ar) * 3.2, Math.abs(af) * 1.6) * Math.min(1, Math.abs(this.u) / 8) + (c.freinMain && Math.abs(this.u) > 5 ? 0.6 : 0));
      void Fyr; void Fyf;
      Fyr = 0; Fyf = 0;
      this.rot += this.w * h;
    }
    // le deplacement, et les murs : on rebondit (un peu) le long de ce qu'on touche
    const fx = Math.sin(this.rot);
    const fz = Math.cos(this.rot);
    const lx = Math.cos(this.rot);
    const lz = -Math.sin(this.rot);
    const vx = this.u * fx + this.v * lx;
    const vz = this.u * fz + this.v * lz;
    const nx = this.x + vx * h;
    const nz = this.z + vz * h;
    const L2 = d.longueur * 0.36;
    const r = d.deuxRoues ? 0.45 : 0.95;
    const ok = (x, z) => libre(x + fx * L2, z + fz * L2, r, this.y) && libre(x - fx * L2, z - fz * L2, r, this.y) && libre(x, z, r, this.y);
    // deja pris dans un obstacle (pose contre un mur, voiture d'un autre qui arrive dessus) : on laisse sortir, lentement
    // et pas plus de 0,6 s (on ne traverserait pas un mur entier) ; au-dela, retour au dernier endroit libre
    if (ok(this.x, this.z)) { this.xOk = this.x; this.zOk = this.z; this.rotOk = this.rot; this.coince = 0; }
    else if (ok(nx, nz)) this.coince = 0;
    else {
      this.coince = (this.coince || 0) + h;
      if (this.coince > 0.6 && this.xOk !== undefined && Math.hypot(this.x - this.xOk, this.z - this.zOk) < 8) { this.x = this.xOk; this.z = this.zOk; this.rot = this.rotOk; this.u = 0; this.v = 0; this.w = 0; this.coince = 0; return; }
      const k = Math.min(1, 3 / (Math.hypot(vx, vz) || 1));
      this.x += vx * h * k; this.z += vz * h * k;
      return;
    }
    if (ok(nx, nz)) { this.x = nx; this.z = nz; return; }
    // on glisse le long de l'obstacle si l'on peut, sinon on s'arrete (en perdant de la vitesse)
    const choc = Math.hypot(vx, vz);
    if (ok(nx, this.z)) { this.x = nx; this.amortir(0, 1, choc); return; }
    if (ok(this.x, nz)) { this.z = nz; this.amortir(1, 0, choc); return; }
    this.u *= -0.25;
    this.v *= 0.3;
    this.w *= 0.3;
    if (choc > 4) { this.choc = Math.min(1, choc / 15); this.impactKmh = choc * 3.6; }
  }

  // un choc contre un mur (normale nx, nz) : on perd la vitesse qui entrait dans le mur
  amortir(nx, nz, choc) {
    const fx = Math.sin(this.rot);
    const fz = Math.cos(this.rot);
    const lx = Math.cos(this.rot);
    const lz = -Math.sin(this.rot);
    let vx = this.u * fx + this.v * lx;
    let vz = this.u * fz + this.v * lz;
    const vn = vx * nx + vz * nz;
    vx -= 1.25 * vn * nx;
    vz -= 1.25 * vn * nz;
    vx *= 0.92;
    vz *= 0.92;
    this.u = vx * fx + vz * fz;
    this.v = vx * lx + vz * lz;
    this.w *= 0.7;
    if (Math.abs(vn) > 4) { this.choc = Math.min(1, Math.abs(vn) / 15); this.impactKmh = Math.abs(vn) * 3.6; }       // (vitesse qui entrait dans l'obstacle : un frottement abime peu)
    void choc;
  }
}

// ---------------------------------------------------------------- les traces de pneus (des petits rectangles recycles)
export class Traces {
  constructor(scene, n = 500) {
    this.n = n;
    this.i = 0;
    const geo = new PlaneGeometry(0.22, 0.5);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new InstancedMesh(geo, new MeshBasicMaterial({ color: "#111111", transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), n);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const o = new Object3D();
    o.scale.setScalar(0);
    o.updateMatrix();
    for (let k = 0; k < n; k++) this.mesh.setMatrixAt(k, o.matrix);
    this.o = new Object3D();
    scene.add(this.mesh);
  }
  poser(x, y, z, rot) {
    this.o.position.set(x, y + 0.03, z);
    this.o.rotation.set(0, rot, 0);
    this.o.scale.setScalar(1);
    this.o.updateMatrix();
    this.mesh.setMatrixAt(this.i, this.o.matrix);
    this.i = (this.i + 1) % this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- le son (fabrique, aucun fichier)
// Un seul contexte audio pour toute la page (les navigateurs en limitent le nombre) ; il demarre au premier geste.
let ctxAudio = null;
export function contexteAudio() {
  if (ctxAudio) return ctxAudio;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    ctxAudio = new C();
    const reveiller = () => { if (ctxAudio.state === "suspended") ctxAudio.resume().catch(() => {}); };
    for (const e of ["pointerdown", "keydown", "touchstart"]) addEventListener(e, reveiller, { passive: true });
  } catch { ctxAudio = null; }
  return ctxAudio;
}
Reels.regler({ contexte: () => contexteAudio() });       // les vrais sons (sons-reels.js) partagent ce contexte audio
let tampon = null;
function bruitBlanc(ctx) {
  if (tampon && tampon.sampleRate === ctx.sampleRate) return tampon;
  const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  tampon = n;
  return n;
}

// Un moteur : trois oscillateurs (fondamentale, harmonique, grave), un filtre qui s'ouvre avec les gaz, des « boites »
// qui font retomber le regime a chaque rapport, un souffle d'air qui grandit avec la vitesse, le crissement des pneus,
// le claquement d'un choc. Chaque type de vehicule a son caractere (sport rageur, diesel grave, electrique qui siffle...).
const CARACTERES = {
  sport: { base: 0.9, forme: "sawtooth", aigu: 1.5, filtre: 1.0, grave: 0.35 },
  ville: { base: 0.75, forme: "sawtooth", aigu: 1.0, filtre: 0.8, grave: 0.4 },
  diesel: { base: 0.55, forme: "square", aigu: 0.8, filtre: 0.65, grave: 0.55 },
  moto: { base: 1.35, forme: "sawtooth", aigu: 1.6, filtre: 1.1, grave: 0.2 },
  electrique: { base: 2.6, forme: "sine", aigu: 2.0, filtre: 1.3, grave: 0.0 },
};
export class SonMoteur {
  constructor(sorte) {
    this.sorte = sorte;
    this.car = CARACTERES[sorte] || CARACTERES.ville;
    this.ctx = contexteAudio();
    if (!this.ctx) return;
    try {
      const ctx = this.ctx;
      this.sortie = ctx.createGain();
      this.sortie.gain.value = 1;
      this.sortie.connect(ctx.destination);
      this.gain = ctx.createGain();
      this.gain.gain.value = 0;
      this.filtre = ctx.createBiquadFilter();
      this.filtre.type = "lowpass";
      this.filtre.frequency.value = 900;
      this.filtre.Q.value = 1.4;
      this.o1 = ctx.createOscillator();
      this.o2 = ctx.createOscillator();
      this.o3 = ctx.createOscillator();
      this.o1.type = this.car.forme;
      this.o2.type = "triangle";
      this.o3.type = "sine";
      const g2 = ctx.createGain(); g2.gain.value = 0.3 * this.car.aigu;
      const g3 = ctx.createGain(); g3.gain.value = 0.55 * this.car.grave;
      this.o1.connect(this.filtre);
      this.o2.connect(g2).connect(this.filtre);
      this.o3.connect(g3).connect(this.filtre);
      this.filtre.connect(this.gain).connect(this.sortie);
      // le crissement des pneus, le souffle du vent : du bruit filtre
      this.bruit = ctx.createBufferSource();
      this.bruit.buffer = bruitBlanc(ctx);
      this.bruit.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2200; bp.Q.value = 3;
      this.crisse = ctx.createGain(); this.crisse.gain.value = 0;
      this.bruit.connect(bp).connect(this.crisse).connect(this.sortie);
      this.vent = ctx.createBufferSource();
      this.vent.buffer = bruitBlanc(ctx);
      this.vent.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = "bandpass"; hp.frequency.value = 700; hp.Q.value = 0.6;
      this.gainVent = ctx.createGain(); this.gainVent.gain.value = 0;
      this.vent.connect(hp).connect(this.gainVent).connect(this.sortie);
      this.o1.start(); this.o2.start(); this.o3.start(); this.bruit.start(); this.vent.start();
      this.rapportAvant = 1;
      this.creux = 0;
    } catch { this.ctx = null; }
  }
  maj(p, gaz) {
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    const t = this.ctx.currentTime;
    // un changement de rapport : le regime retombe un instant
    if (p.rapport !== this.rapportAvant) { if (p.rapport > this.rapportAvant && p.rapport > 0) this.creux = 1; this.rapportAvant = p.rapport; }
    this.creux = Math.max(0, this.creux - 0.09);
    const f = (p.regime / 60) * 2 * this.car.base * 0.5 * (1 - this.creux * 0.12);
    this.o1.frequency.setTargetAtTime(Math.max(20, f), t, 0.04);
    this.o2.frequency.setTargetAtTime(Math.max(20, f * 0.5), t, 0.04);
    this.o3.frequency.setTargetAtTime(Math.max(18, f * 0.25), t, 0.04);
    this.filtre.frequency.setTargetAtTime((500 + gaz * 1700 + p.regime * 0.16) * this.car.filtre, t, 0.07);
    this.gain.gain.setTargetAtTime((0.03 + gaz * 0.05) * (1 - this.creux * 0.5), t, 0.07);
    this.crisse.gain.setTargetAtTime(p.enLAir ? 0 : Math.max(0, p.glisse - 0.35) * 0.1, t, 0.05);
    this.gainVent.gain.setTargetAtTime(Math.min(0.045, Math.abs(p.u) * 0.0012) * (p.enLAir ? 1.4 : 1), t, 0.2);
    this.majReel(p, gaz, t);
  }
  // Les vrais sons (si les fichiers sont la, en ville, hors qualite economie) prennent la place du moteur et du crissement synthetises.
  majReel(p, gaz, t) {
    // on ne cherche le vrai son que toutes les 20 images, tant qu'il n'est pas pret
    this.essaiReel = (this.essaiReel || 0) + 1;
    if (!this.reel && this.essaiReel % 20 === 0 && Reels.actif()) {
      const moteur = Reels.boucle(this.sorte === "moto" ? "moto" : "moteur");
      if (moteur) this.reel = { moteur, derapage: Reels.boucle("derapage") };
    }
    if (!this.reel) return;
    if (!Reels.actif()) { this.fermerReel(); return; }
    const regime = Math.max(0.6, Math.min(2.0, 0.6 + p.regime / 5000));
    this.reel.moteur.regler(0.1 + gaz * 0.28, regime, 0.08);
    this.reel.derapage?.regler(p.enLAir ? 0 : Math.max(0, p.glisse - 0.35) * 0.9, null, 0.08);
    this.gain.gain.setTargetAtTime(0, t, 0.05);                         // la synthese se tait
    if (this.reel.derapage) this.crisse.gain.setTargetAtTime(0, t, 0.05);
  }
  fermerReel() {
    if (!this.reel) return;
    this.reel.moteur.arreter();
    this.reel.derapage?.arreter();
    this.reel = null;
  }
  // un choc : un claquement sourd
  choc(force = 0.5) {
    if (!this.ctx) return;
    if (Reels.jouer("choc", { v: 0.35 + Math.min(1, force) * 0.6, rate: 0.9 + Math.random() * 0.2 })) return;
    const t = this.ctx.currentTime;
    const b = this.ctx.createBufferSource();
    b.buffer = bruitBlanc(this.ctx);
    const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 700;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18 * Math.min(1, force + 0.3), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    b.connect(f).connect(g).connect(this.sortie);
    b.start(t, Math.random());
    b.stop(t + 0.4);
  }
  klaxon() {
    if (!this.ctx) return;
    if (Reels.jouer("klaxon", { v: 0.7 })) return;
    const t = this.ctx.currentTime;
    for (const f of [392, 494]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "square";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.06, t);
      g.gain.setValueAtTime(0.0001, t + 0.45);
      o.connect(g).connect(this.sortie);
      o.start(t);
      o.stop(t + 0.5);
    }
  }
  fermer() {
    if (!this.ctx) return;
    this.fermerReel();
    for (const n of [this.o1, this.o2, this.o3, this.bruit, this.vent]) { try { n.stop(); } catch { /* deja arrete */ } }
    try { this.sortie.disconnect(); } catch { /* deja detache */ }
    this.ctx = null;
  }
}

// Les moteurs des AUTRES vehicules (les voitures des autres joueurs qui roulent en ville) : on les entend de loin, plus
// fort en s'approchant, a gauche ou a droite selon ou ils sont. Au plus 4 moteurs a la fois (les plus proches).
export class SonsAutres {
  constructor() {
    this.ctx = contexteAudio();
    this.voix = new Map();           // id -> { o1, o2, gain, pan, filtre }
  }
  creer(sorte) {
    const ctx = this.ctx;
    const car = CARACTERES[sorte] || CARACTERES.ville;
    const o1 = ctx.createOscillator(); const o2 = ctx.createOscillator();
    o1.type = car.forme; o2.type = "triangle";
    const filtre = ctx.createBiquadFilter(); filtre.type = "lowpass"; filtre.frequency.value = 700; filtre.Q.value = 1.2;
    const gain = ctx.createGain(); gain.gain.value = 0;
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    o1.connect(filtre); o2.connect(g2).connect(filtre);
    filtre.connect(gain);
    if (pan) gain.connect(pan).connect(ctx.destination); else gain.connect(ctx.destination);
    o1.start(); o2.start();
    return { o1, o2, gain, pan, filtre, car };
  }
  // entrees : [{ id, sorte, d (m), vitesse (m/s), cote (-1 gauche .. 1 droite) }]
  maj(liste) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const proches = liste.filter((e) => e.d < 70).sort((a, b) => a.d - b.d).slice(0, 4);
    const gardes = new Set(proches.map((e) => e.id));
    for (const [id, v] of this.voix) {
      if (gardes.has(id)) continue;
      v.gain.gain.setTargetAtTime(0, t, 0.1);
      setTimeout(() => { try { v.o1.stop(); v.o2.stop(); v.gain.disconnect(); } catch { /* deja arrete */ } }, 400);
      this.voix.delete(id);
    }
    for (const e of proches) {
      let v = this.voix.get(e.id);
      if (!v) { v = this.creer(e.sorte); this.voix.set(e.id, v); }
      const rapide = Math.min(1, Math.abs(e.vitesse) / 28);
      const f = (80 + rapide * 330) * v.car.base * 0.6;
      v.o1.frequency.setTargetAtTime(f, t, 0.1);
      v.o2.frequency.setTargetAtTime(f * 0.5, t, 0.1);
      v.filtre.frequency.setTargetAtTime(500 + rapide * 1400, t, 0.1);
      const proche = Math.max(0, 1 - e.d / 70);
      v.gain.gain.setTargetAtTime((0.012 + rapide * 0.028) * proche * proche * 2, t, 0.1);
      v.pan?.pan.setTargetAtTime(Math.max(-1, Math.min(1, e.cote)), t, 0.1);
    }
  }
  fermer() {
    for (const v of this.voix.values()) { try { v.o1.stop(); v.o2.stop(); v.gain.disconnect(); } catch { /* deja arrete */ } }
    this.voix.clear();
  }
}

// L'ambiance de la ville : la rumeur des rues (plus forte pres des grands boulevards), le vent de la lagune, des grillons
// la nuit et des oiseaux le jour. Tres discret ; coupe quand on est dans un panneau ou quand la page est cachee.
export class AmbianceVille {
  constructor() {
    this.ctx = contexteAudio();
    if (!this.ctx) return;
    const ctx = this.ctx;
    this.sortie = ctx.createGain();
    this.sortie.gain.value = 0;
    this.sortie.connect(ctx.destination);
    const bruit = (freq, q, gain) => {
      const s = ctx.createBufferSource(); s.buffer = bruitBlanc(ctx); s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      s.connect(f).connect(g).connect(this.sortie);
      s.start(0, Math.random());
      return { f, g };
    };
    this.rue = bruit(260, 0.7, 0.55);        // la circulation lointaine
    this.vent = bruit(900, 0.5, 0.0);        // le vent
    // la pluie de mousson : un souffle aigu et continu (utile seulement dans les villes ou il pleut)
    { const s = ctx.createBufferSource(); s.buffer = bruitBlanc(ctx); s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 2600;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f).connect(g).connect(this.sortie); s.start(0, Math.random()); this.pluie = { g }; }
    // des grillons : une porteuse aigue modulee
    this.grillon = ctx.createOscillator(); this.grillon.type = "sine"; this.grillon.frequency.value = 4300;
    const mod = ctx.createOscillator(); mod.type = "square"; mod.frequency.value = 22;
    const gm = ctx.createGain(); gm.gain.value = 0.5;
    this.gGrillon = ctx.createGain(); this.gGrillon.gain.value = 0;
    mod.connect(gm).connect(this.gGrillon.gain);
    this.grillon.connect(this.gGrillon).connect(this.sortie);
    this.grillon.start(); mod.start();
    this.oiseau = ctx.createOscillator(); this.oiseau.type = "sine"; this.oiseau.frequency.value = 2400;
    this.gOiseau = ctx.createGain(); this.gOiseau.gain.value = 0;
    this.oiseau.connect(this.gOiseau).connect(this.sortie);
    this.oiseau.start();
    this.prochainOiseau = 0;
  }
  // t : temps du jeu (s) ; nuit : 0..1 ; boulevard : 0..1 (proche d'un grand axe) ; actif : le son est permis
  // clim : le climat de la ville ({ vent, pluie, grillons, oiseaux }) ; sans lui, Soléra : lagune, grillons et oiseaux
  maj(t, nuit, boulevard, vent, actif, clim = null) {
    if (!this.ctx) return;
    const c = this.ctx.currentTime;
    if (clim) { vent = Math.max(clim.sansLagune ? 0 : vent, clim.vent || 0); this.pluie.g.gain.setTargetAtTime((clim.pluie || 0) * 0.55, c, 0.6); } else this.pluie.g.gain.setTargetAtTime(0, c, 0.6);
    this.sortie.gain.setTargetAtTime(actif ? 0.05 : 0, c, 0.4);
    this.rue.f.frequency.setTargetAtTime(220 + boulevard * 260, c, 0.5);
    this.rue.g.gain.setTargetAtTime(0.35 + boulevard * 0.65, c, 0.5);
    this.vent.g.gain.setTargetAtTime(vent * 0.5, c, 0.6);
    this.gGrillon.gain.setTargetAtTime(clim && clim.grillons === false ? 0 : nuit * 0.035, c, 0.6);
    // un oiseau de temps en temps, le jour : un petit chant qui monte
    if (t > this.prochainOiseau && nuit < 0.4 && !(clim && clim.oiseaux === false)) {
      this.prochainOiseau = t + 4 + Math.random() * 9;
      const f0 = 1800 + Math.random() * 1600;
      this.oiseau.frequency.cancelScheduledValues(c);
      this.oiseau.frequency.setValueAtTime(f0, c);
      this.oiseau.frequency.exponentialRampToValueAtTime(f0 * 1.5, c + 0.12);
      this.oiseau.frequency.exponentialRampToValueAtTime(f0 * 1.1, c + 0.22);
      this.gOiseau.gain.cancelScheduledValues(c);
      this.gOiseau.gain.setValueAtTime(0.0001, c);
      this.gOiseau.gain.linearRampToValueAtTime(0.22 * (1 - nuit), c + 0.03);
      this.gOiseau.gain.exponentialRampToValueAtTime(0.0001, c + 0.28);
    }
  }
  fermer() {
    if (!this.ctx) return;
    this.sortie.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
  }
}

void AudioListener;

// ---------------------------------------------------------------- la fumee des pneus (un petit lot de sprites recycles)
let texFumee = null;
function textureFumee() {
  if (texFumee) return texFumee;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, "rgba(255,255,255,0.9)");
  d.addColorStop(0.5, "rgba(240,240,240,0.4)");
  d.addColorStop(1, "rgba(240,240,240,0)");
  g.fillStyle = d;
  g.fillRect(0, 0, 64, 64);
  texFumee = new CanvasTexture(c);
  return texFumee;
}
export class Fumee {
  constructor(scene, n = 36) {
    this.i = 0;
    this.p = [];
    for (let k = 0; k < n; k++) {
      const s = new Sprite(new SpriteMaterial({ map: textureFumee(), transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      scene.add(s);
      this.p.push({ s, age: 9, vie: 1, vx: 0, vz: 0 });
    }
  }
  // couleur : null (blanc, fumee grise des pneus) ou un nombre 0..1 (gris fonce : 0.15 = fumee noire du moteur en feu)
  emettre(x, y, z, vx, vz, taille = 0.8, teinte = 1) {
    const q = this.p[this.i];
    q.s.material.color.setScalar(teinte);
    this.i = (this.i + 1) % this.p.length;
    q.s.position.set(x, y + 0.15, z);
    q.age = 0;
    q.vie = 0.9 + Math.random() * 0.5;
    q.vx = vx * 0.3 + (Math.random() - 0.5) * 0.6;
    q.vz = vz * 0.3 + (Math.random() - 0.5) * 0.6;
    q.taille = taille;
    q.s.visible = true;
  }
  maj(dt) {
    for (const q of this.p) {
      if (q.age >= q.vie) { if (q.s.visible) { q.s.visible = false; } continue; }
      q.age += dt;
      const u = q.age / q.vie;
      q.s.position.x += q.vx * dt;
      q.s.position.z += q.vz * dt;
      q.s.position.y += 0.7 * dt;
      q.s.scale.setScalar(q.taille * (1 + u * 2.4));
      q.s.material.opacity = 0.5 * (1 - u);
    }
  }
}

// ---------------------------------------------------------------- l'allure de la caisse (roues, roulis, feux)
export function animerVehicule(g, p, dt, { nuit = 0, frein = 0 } = {}) {
  const u = g.userData;
  const d = p.d;
  // (les roues des modeles Kenney sont dans le modele retourne : elles tournent dans l'autre sens)
  // la roue avant braque (y) PUIS tourne sur son essieu (x) : l'ordre « YXZ » ; avec l'ordre par defaut elle se mettait a loucher en roulant
  for (const r of u.roues) { if (r.rotation.order !== "YXZ") r.rotation.order = "YXZ"; r.rotation.x += (p.u / 0.34) * dt * (u.retourne ? -1 : 1); }
  for (const r of u.avant) r.rotation.y = p.delta;
  if (u.pattes) animerPattes(u, p.u, dt);               // le cheval marche, trotte, galope
  // l'habitacle : le volant suit les roues, les aiguilles suivent la vitesse et le regime
  if (u.volantInt) u.volantInt.rotation.z = p.delta * 6;
  if (u.aiguilles) for (const a of u.aiguilles) {
    const x = a.sorte === "vitesse" ? Math.min(1, Math.abs(p.u) * 3.6 / 400) : Math.min(1, Math.max(0, (p.regime - 600) / 7400));
    a.o.rotation.z = Math.PI * 0.75 - x * Math.PI * 1.5;
  }
  for (const ph of u.phares) ph.material.color.set(nuit > 0.3 ? "#FFF8E1" : "#D9DCE0");
  if (u.faisceau) u.faisceau.material.opacity = Math.max(0, nuit - 0.25) * 0.8;
  for (const s of u.stops) s.material.color.set(frein > 0 ? "#FF2B2B" : nuit > 0.3 ? "#8A1616" : "#5A0E0E");
  if (u.flammes) for (const f of u.flammes) { f.material.opacity = p.plane * (0.6 + Math.random() * 0.4); f.scale.set(1, 0.6 + p.plane * (0.8 + Math.random() * 0.5), 1); }
  // roulis (dans les virages) et tangage (freinage, acceleration) ; les deux-roues se penchent
  const roulis = d.deuxRoues ? Math.max(-0.6, Math.min(0.6, -p.w * Math.abs(p.u) * 0.045)) * (d.cheval ? 0.25 : 1) : Math.max(-0.07, Math.min(0.07, p.az * 0.012));
  const tangage = d.deuxRoues ? 0 : Math.max(-0.05, Math.min(0.05, -p.ax * 0.008));
  return { roulis, tangage };
}

// ---------------------------------------------------------------- le gyrophare d'une voiture de police
export function gyrophare() {
  const g = new Group();
  const bleu = new Mesh(new BoxGeometry(0.42, 0.14, 0.26), new MeshBasicMaterial({ color: "#1d4ed8" }));
  const rouge = new Mesh(new BoxGeometry(0.42, 0.14, 0.26), new MeshBasicMaterial({ color: "#dc2626" }));
  bleu.position.x = -0.24; rouge.position.x = 0.24;
  g.add(bleu, rouge);
  const halo = (couleur, x) => {
    const s = new Sprite(new SpriteMaterial({ color: couleur, blending: AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, map: textureHalo() }));
    s.scale.set(2.4, 2.4, 1); s.position.set(x, 0.1, 0);
    g.add(s);
    return s;
  };
  g.userData.gyro = { bleu, rouge, haloB: halo("#3b82f6", -0.24), haloR: halo("#ef4444", 0.24) };
  g.position.set(0, 1.5, -0.1);
  return g;
}
let texHalo = null;
function textureHalo() {
  if (texHalo) return texHalo;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, "rgba(255,255,255,1)"); d.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  texHalo = new CanvasTexture(c);
  return texHalo;
}
export function clignoter(g, t, allume) {
  const { bleu, rouge, haloB, haloR } = g.userData.gyro;
  const phase = Math.floor(t * 6) % 2 === 0;
  bleu.visible = allume ? phase : true;
  rouge.visible = allume ? !phase : true;
  haloB.material.opacity = allume && phase ? 0.9 : 0;
  haloR.material.opacity = allume && !phase ? 0.9 : 0;
}

