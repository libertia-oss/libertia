// La ville de Soléra, au bout de la navette de la villa : rues numerotees, boulevard des Alizés, boulevard de
// Marseille et l'Institut Horizon, lagune d’Azur et pont des Mouettes, marche, supermarche, maquis « Espace Cascade »,
// Piscine d'Etat, hippodrome, CHU, gare routiere, lotissement ou chacun construit sa maison.
//
// Tout est dessine ici (aucun fichier a telecharger) : des boites et des toiles peintes, regroupees par matiere
// (quelques dizaines d'appels de dessin pour toute la ville). Le jour et la nuit suivent l'heure reelle de Soléra.
// Ce morceau n'est charge qu'a la premiere visite en ville : la villa s'ouvre aussi vite qu'avant.
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Fog,
  Group, InstancedMesh, LineBasicMaterial, RingGeometry, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial,
  Object3D, PlaneGeometry, RepeatWrapping, ShaderMaterial, SphereGeometry, TorusGeometry, SRGBColorSpace, CanvasTexture, Vector3,
} from "three";
import * as V from "../lib/jeux/ville.js";
import { convertirTexte } from "../lib/jeux/vie.js";
import { TERRAIN_VILLE as FOOT_VILLE } from "../lib/jeux/ballon.js";
import { TERRAIN_VILLE as BASKET_VILLE, PANIERS_VILLE, R_ARCEAU } from "../lib/jeux/basket.js";
import * as BR from "../lib/jeux/braquages.js";
import * as I from "../lib/jeux/immobilier.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Collisions } from "./collisions.js";
import { creerShowroom } from "./showroom.js";
import { creerCasino3D } from "./casino-monde.js";
import { construireMer } from "./mer.js";
import { creerEauHoule, teinteEau } from "./eau.js";
import { tempsEau } from "./bateaux.js";
import {
  geoAbribus, geoBanc, geoBananier, geoBuisson, geoFeu, geoFlamboyant, geoHaie, geoLampadaire, geoLampe, geoManguier, geoMotoGaree, geoNeem, geoPalmier,
  geoPanneauStop, geoParasolPied, geoParasolToile, geoPoubelle, geoPoteau,
} from "./ville-decor.js";
import {
  grain, STYLES_FACADE, textureAsphalte, textureAuvent, textureEau, textureHalo, textureHerbe, textureOmbre, textureOmbreMur, textureTerre, textureToit,
  textureTrottoir, texturesBoutiques, texturesFacade, tirage, toile, textureSable, texturePaille, textureMoquette,
} from "./ville-textures.js";
import { chargerArbres, majVent } from "./arbres.js";
import { habillerVille } from "./ville-matieres.js";
import { creerHerbe, geosBananier, geosPalmier as geosPalmierReel, matieresPalmiers } from "./vegetation.js";

const { OX, OZ } = V;

// ---------------------------------------------------------------- le chantier : des quadrilateres ranges par matiere
class Chantier {
  constructor() { this.seaux = new Map(); this.occultants = []; }
  // un seau par matiere ET par cellule de 140 m : la camera ne dessine que les cellules qu'elle voit
  seau(cle, pt) {
    const k = pt ? `${cle}|${Math.floor(pt[0] / 240)},${Math.floor(pt[2] / 240)}` : cle;
    if (!this.seaux.has(k)) this.seaux.set(k, { cle, p: [], n: [], uv: [], c: [], i: [] });
    return this.seaux.get(k);
  }
  // un quadrilatere a, b, c, d (sens direct vu de l'exterieur), ses UV et sa couleur
  quad(cle, a, b, c, d, uv, couleur = [1, 1, 1]) {
    const s = this.seau(cle, a);
    const k = s.p.length / 3;
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = d[0] - a[0]; const vy = d[1] - a[1]; const vz = d[2] - a[2];
    let nx = uy * vz - uz * vy; let ny = uz * vx - ux * vz; let nz = ux * vy - uy * vx;
    const nn = Math.hypot(nx, ny, nz) || 1;
    nx /= nn; ny /= nn; nz /= nn;
    // une couleur par sommet (degrade) ou une seule pour tout le quadrilatere
    const parSommet = Array.isArray(couleur[0]);
    [a, b, c, d].forEach((p, i) => { const k = parSommet ? couleur[i] : couleur; s.p.push(p[0], p[1], p[2]); s.n.push(nx, ny, nz); s.c.push(k[0], k[1], k[2]); });
    s.uv.push(...uv);
    s.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // une boite (sans dessous). uvs : « facade » (travees et etages), « monde » (metres / echelle), ou une fonction
  boite(cle, x0, x1, y0, y1, z0, z1, { couleur = [1, 1, 1], uv = "monde", echelle = 4, toit = null, couleurToit = null, sansToit = false, ao = null, decor = false } = {}) {
    const U = (u0, u1, v0, v1) => [u0, v0, u1, v0, u1, v1, u0, v1];
    const cote = (lx, hy, y) => {
      if (uv === "facade") return U(0, lx / 14, (y - y0) / 12.8, (y - y0 + hy) / 12.8);
      if (uv === "boutique") return U(0, lx / 14, 0, 1);
      return U(0, lx / echelle, y / echelle, (y + hy) / echelle);
    };
    const h = y1 - y0;
    // ce qui cache la vue (murs, toits, auvents) : la camera ne passe pas au travers (voir vieville.js)
    if (!decor && y1 > 2.2 && cle !== "verre" && cle !== "lumineux") this.occultants.push({ x0, x1, y0, y1, z0, z1 });
    if (globalThis.__AUDIT_BOITES__) globalThis.__AUDIT_BOITES__.push({ cle, x0, x1, y0, y1, z0, z1, decor, ligne: (new Error().stack.split("\n").find((l) => /(ville|mer|aeroport)\.js:\d+/.test(l) && !/boite/.test(l)) || "").match(/((?:ville|mer|aeroport)\.js:\d+)/)?.[1] });   // outils/audit_collisions.mjs
    // « ao » : [bas, haut] = l'assombrissement du pied et de la tete du mur (la lumiere ambiante bouchee, peinte dans les sommets)
    const cb = ao ? couleur.map((c) => c * ao[0]) : couleur;
    const ch = ao ? couleur.map((c) => c * ao[1]) : couleur;
    const cc = ao ? [cb, cb, ch, ch] : couleur;
    // sud (+z), nord (-z), est (+x), ouest (-x)
    this.quad(cle, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], cote(x1 - x0, h, y0), cc);
    this.quad(cle, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], cote(x1 - x0, h, y0), cc);
    this.quad(cle, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], cote(z1 - z0, h, y0), cc);
    this.quad(cle, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], cote(z1 - z0, h, y0), cc);
    if (!sansToit) {
      const e = 4;
      this.quad(toit || cle, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [x0 / e, z1 / e, x1 / e, z1 / e, x1 / e, z0 / e, x0 / e, z0 / e], couleurToit || couleur);
    }
  }
  // un sol (rectangle horizontal)
  sol(cle, x0, x1, z0, z1, y, echelle = 4, couleur = [1, 1, 1]) {
    this.quad(cle, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0 / echelle, z1 / echelle, x1 / echelle, z1 / echelle, x1 / echelle, z0 / echelle, x0 / echelle, z0 / echelle], couleur);
  }
  // un panneau vertical (face vers « rot »), UV donnes (pour l'atlas des enseignes)
  panneau(cle, x, y, z, rot, l, hh, uv = [0, 0, 1, 0, 1, 1, 0, 1], couleur = [1, 1, 1]) {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const px = (dx) => [x + dx * c, z - dx * s];
    const [ax, az] = px(-l / 2);
    const [bx, bz] = px(l / 2);
    this.quad(cle, [ax, y, az], [bx, y, bz], [bx, y + hh, bz], [ax, y + hh, az], uv, couleur);
  }
  maillages(materiaux, parent) {
    for (const s of this.seaux.values()) {
      const cle = s.cle;
      const m = materiaux[cle];
      if (!m || !s.i.length) continue;
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array(s.p), 3));
      g.setAttribute("normal", new BufferAttribute(new Float32Array(s.n), 3));
      g.setAttribute("uv", new BufferAttribute(new Float32Array(s.uv), 2));
      g.setAttribute("color", new BufferAttribute(new Float32Array(s.c), 3));
      g.setIndex(s.i);
      g.computeBoundingSphere();
      const mesh = new Mesh(g, m);
      mesh.name = `ville-${cle}`;
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      mesh.castShadow = cle.startsWith("facade") || cle === "boutique" || cle === "uni";
      parent.add(mesh);
    }
  }
}

const hex = (c) => { const k = new Color(c); return [k.r, k.g, k.b]; };
// les couleurs des immeubles de Soléra : blanc casse, ocre, saumon, vert d'eau, bleu ciel, jaune paille, brique
const TEINTES = ["#F4EFE6", "#E8C9A0", "#E7B59A", "#BFD8C8", "#BFD3E6", "#EEDC9A", "#D9A07A", "#F2F2F2", "#D6C3E0", "#C9E3A8", "#F0C987"].map(hex);
// les enseignes des boutiques (des commerces de quartier, sans marque)
const BOUTIQUES = [
  ["CABINE · TRANSFERT", "#F59E0B"], ["COIFFURE BEL AMI", "#DB2777"], ["PRESSING LA PROPRETÉ", "#2563EB"], ["QUINCAILLERIE DU 12", "#6B7280"],
  ["PHARMACIE", "#16A34A"], ["ALLOCODROME", "#EA580C"], ["COUTURE WAX & MODE", "#7C3AED"], ["CYBER CAFÉ LIBERTIA", "#0EA5E9"],
  ["BOUTIQUE TANTIE", "#CA8A04"], ["ATTIÉKÉ POISSON", "#0891B2"], ["RÉPARATION TÉLÉPHONES", "#DC2626"], ["LIBRAIRIE LE SAVOIR", "#4F46E5"],
  ["BOULANGERIE DU QUAI", "#B45309"], ["ÉLECTRONIQUE SOLÉRA", "#334155"], ["MAQUIS LE PALMIER", "#15803D"], ["SALON MAMAN BÉNI", "#BE185D"],
  ["IMPRIMERIE RAPIDE", "#1D4ED8"], ["DÉPÔT DE GAZ", "#A16207"], ["CHAUSSURES SAPEUR", "#9333EA"], ["GLACES & JUS BISSAP", "#E11D48"],
];

// L'atlas des enseignes : 4 colonnes x 8 rangees de 512 x 128 (une seule texture pour toute la ville).
function atlasEnseignes(textes) {
  const C = 4;
  const R = 8;
  const pos = new Map();
  const tex = toile(2048, 1024, (g) => {
    textes.slice(0, C * R).forEach(([texte, fond], k) => {
      const x = (k % C) * 512;
      const y = Math.floor(k / C) * 128;
      g.fillStyle = fond;
      g.fillRect(x, y, 512, 128);
      g.fillStyle = "rgba(255,255,255,0.12)";
      g.fillRect(x, y, 512, 10);
      g.fillStyle = "#FFFFFF";
      g.font = "800 52px \"Bricolage Grotesque\", Arial, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      let taille = 52;
      while (g.measureText(texte).width > 480 && taille > 22) { taille -= 2; g.font = `800 ${taille}px "Bricolage Grotesque", Arial, sans-serif`; }
      g.fillText(texte, x + 256, y + 68);
      pos.set(texte, k);
    });
  }, false);
  const uv = (texte) => {
    const k = pos.get(texte) ?? 0;
    const u0 = (k % C) / C;
    const u1 = u0 + 1 / C;
    const v1 = 1 - Math.floor(k / C) / R;
    const v0 = v1 - 1 / R;
    return [u0, v0, u1, v0, u1, v1, u0, v1];
  };
  return { tex, uv };
}

// Un grand texte peint (enseignes des lieux) : une texture a part.
function texteLieu(texte, fond, couleur = "#FFFFFF", { l = 1024, hh = 192, police = 800, neon = false } = {}) {
  return toile(l, hh, (g) => {
    g.fillStyle = fond;
    g.fillRect(0, 0, l, hh);
    g.font = `${police} ${Math.round(hh * 0.5)}px "Bricolage Grotesque", Arial, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    let t = Math.round(hh * 0.5);
    while (g.measureText(texte).width > l * 0.92 && t > 16) { t -= 2; g.font = `${police} ${t}px "Bricolage Grotesque", Arial, sans-serif`; }
    if (neon) { g.shadowColor = couleur; g.shadowBlur = 24; }
    g.fillStyle = couleur;
    g.fillText(texte, l / 2, hh / 2 + 4);
  }, false);
}

// ---------------------------------------------------------------- le ciel (degrade, soleil, etoiles)
function creerCiel() {
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: { haut: { value: new Color("#3F86D6") }, bas: { value: new Color("#CFE3F2") }, soleil: { value: new Vector3(0, 1, 0) }, nuit: { value: 0 }, temps: { value: 0 }, lueur: { value: new Color("#FFB37A") }, aube: { value: 0 } },
    vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 haut; uniform vec3 bas; uniform vec3 soleil; uniform float nuit; uniform float temps; uniform vec3 lueur; uniform float aube; varying vec3 d;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float bruit(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0; float a = 0.5; for (int k = 0; k < 4; k++) { v += a * bruit(p); p *= 2.03; a *= 0.5; } return v; }
      void main(){
        vec3 dn = normalize(d);
        vec3 c = mix(bas, haut, pow(smoothstep(-0.05, 0.6, dn.y), 0.8));
        float s = max(dot(dn, normalize(soleil)), 0.0);
        // la lueur du soleil bas (aube, crepuscule) et la brume claire a l'horizon
        c = mix(c, lueur, aube * pow(s, 3.0) * 0.85 * (1.0 - nuit));
        c += vec3(1.0, 0.9, 0.7) * (pow(s, 700.0) * 3.0 + pow(s, 10.0) * 0.15) * (1.0 - nuit);
        // des nuages qui derivent (plus lumineux du cote du soleil)
        vec2 q = dn.xz / (dn.y + 0.22) * 1.1 + vec2(temps * 0.006, temps * 0.002);
        float n = fbm(q * 1.6);
        float nuage = smoothstep(0.52, 0.8, n) * smoothstep(0.03, 0.28, dn.y);
        vec3 tonNuage = mix(vec3(0.55, 0.6, 0.7), vec3(1.0, 0.98, 0.95), 0.55 + 0.45 * s);
        tonNuage = mix(tonNuage, lueur, aube * 0.5);
        tonNuage *= 1.0 - nuit * 0.82;
        c = mix(c, tonNuage, nuage * 0.8);
        // la lune, a l'oppose du soleil
        float l = max(dot(dn, -normalize(soleil)), 0.0);
        c += vec3(0.85, 0.9, 1.0) * pow(l, 1600.0) * 2.0 * nuit;
        // les etoiles
        vec3 qs = floor(dn * 260.0);
        float e = step(0.9975, h(qs)) * smoothstep(0.05, 0.3, dn.y) * (1.0 - nuage);
        c += vec3(e) * nuit * 0.9;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new Mesh(new SphereGeometry(470, 32, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

// ---------------------------------------------------------------- les objets repetes (arbres, lampadaires...)
const CELLULE = 140;
// Dessine des objets repetes en InstancedMesh, un par cellule de 140 m : ce qui est derriere la camera n'est pas dessine.
function instances(parent, geometrie, materiau, liste, ombre = true, lien = null) {
  if (!liste.length) return null;
  const groupe = new Group();
  const cellules = new Map();
  for (const p of liste) {
    const k = `${Math.floor(p.x / CELLULE)},${Math.floor(p.z / CELLULE)}`;
    if (!cellules.has(k)) cellules.set(k, []);
    cellules.get(k).push(p);
  }
  const o = new Object3D();
  for (const l of cellules.values()) {
    const im = new InstancedMesh(geometrie, materiau, l.length);
    l.forEach((p, i) => {
      o.position.set(p.x, p.y || 0, p.z);
      o.rotation.set(0, p.rot || 0, 0);
      o.scale.setScalar(p.s || 1);
      if (p.sy) o.scale.y = p.sy;
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      if (p.couleur && im.setColorAt) im.setColorAt(i, new Color(p.couleur));
      lien?.(p, im, i, o.matrix.clone());
    });
    im.castShadow = ombre;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    im.userData.cellule = `${Math.floor(l[0].x / CELLULE)},${Math.floor(l[0].z / CELLULE)}`;
    groupe.add(im);
  }
  parent.add(groupe);
  return groupe;
}

// Une voiture garee, en quelques boites (les vehicules qu'on conduit sont dans conduite.js).
function geoVoiture() {
  const g = new BoxGeometry(1.75, 0.7, 4.1);
  g.translate(0, 0.62, 0);
  return g;
}


// Les objets repetes (arbres, mobilier...) sont « cuits » : leurs copies sont fondues en UN maillage par cellule de 200 m
// et par matiere (au lieu d'un appel de dessin par type et par cellule) ; la camera ne dessine que les cellules visibles.
const CELLULE_CUIT = 200;
function creerCuisson(cellule = CELLULE_CUIT) {
  const lots = new Map();
  const o = new Object3D();
  return {
    ajouter(geometrie, materiau, liste) {
      for (const p of liste) {
        const c = `${Math.floor(p.x / cellule)},${Math.floor(p.z / cellule)}`;
        const k = `${materiau.uuid}|${c}`;
        if (!lots.has(k)) lots.set(k, { materiau, geos: [], cellule: c });
        const g = geometrie.clone();
        o.position.set(p.x, p.y || 0, p.z);
        o.rotation.set(0, p.rot || 0, 0);
        o.scale.setScalar(p.s || 1);
        if (p.sy) o.scale.y = p.sy;
        o.updateMatrix();
        g.applyMatrix4(o.matrix);
        // la teinte de chaque copie (un peu plus sombre, un peu plus claire) est multipliee dans les couleurs des sommets
        if (p.couleur) {
          const t = new Color(p.couleur);
          const c = g.getAttribute("color");
          for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * t.r, c.getY(i) * t.g, c.getZ(i) * t.b);
        }
        lots.get(k).geos.push(g);
      }
    },
    finir(parent) {
      for (const { materiau, geos, cellule: c } of lots.values()) {
        const g = mergeGeometries(geos, false);
        g.computeBoundingSphere();
        const m = new Mesh(g, materiau);
        m.matrixAutoUpdate = false;
        m.castShadow = true;
        m.receiveShadow = true;
        m.userData.cellule = c;
        parent.add(m);
        for (const q of geos) q.dispose();
      }
      lots.clear();
    },
  };
}

// ---------------------------------------------------------------- la construction de la ville
// Le nom de la ville affichee (Soléra, Givrelac...) : pose par vieville.js avant la construction
let NOM_VILLE = "Soléra";
export const nommerVille = (n) => { NOM_VILLE = n || "Soléra"; };

// Le « genre » de sol d'un rectangle pose avec B.sol : asphalte, herbe, terre, sable, interieur, bois, dalle (ou null)
function genreDeSol(cle, couleur) {
  if (cle === "asphalte" || cle === "trottoir") return cle === "asphalte" ? "asphalte" : "dalle";
  if (cle === "herbe" || cle === "terre" || cle === "sable") return cle;
  if (cle === "moquette") return "interieur";
  if (cle !== "uni") return null;
  const [r, g, b] = Array.isArray(couleur) && !Array.isArray(couleur[0]) ? couleur : [1, 1, 1];
  return r > g * 1.1 && g > b * 1.15 && r < 0.85 ? "bois" : "dalle";       // un brun chaud = du parquet ou des planches
}

export function construireVille(moteur) {
  // le theme de la ville choisie (neige, asie, ameriques : voir villa-client/themes/) ; null pour Soléra, inchangee
  const PV = moteur.profilVille || null;
  const scene = moteur.scene;
  const racine = new Group();
  racine.name = "ville";
  racine.position.set(OX, 0, OZ);
  racine.visible = false;
  scene.add(racine);
  const qualite = moteur.qualite;
  const Mat = qualite === "economie"
    ? (o) => new MeshLambertMaterial(Object.fromEntries(Object.entries(o).filter(([k]) => !["roughness", "metalness", "envMapIntensity"].includes(k))))
    : (o) => new MeshStandardMaterial(o);
  const r = tirage(2026);
  const B = new Chantier();
  // les pelouses (pour l'herbe en 3D autour du joueur, voir vegetation.js)
  const zonesHerbe = [];
  const surfaces = [];
  const solChantier = B.sol.bind(B);
  B.sol = (cle, x0, x1, z0, z1, y, ...reste) => {
    if (cle === "herbe") zonesHerbe.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y });
    // le type de sol sous les pieds (pour le bruit des pas, voir sons-reels.js) ; les marquages et lumieres ne comptent pas
    const genre = genreDeSol(cle, reste[1]);
    if (genre) surfaces.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y, genre });
    return solChantier(cle, x0, x1, z0, z1, y, ...reste);
  };
  let drapeau = null;

  // ---------- les textures ----------
  const facades = STYLES_FACADE.map((st, k) => texturesFacade(st, 7 + k * 5));
  const tole = toile(128, 128, (g, l, hh) => { g.fillStyle = "#8E8A84"; g.fillRect(0, 0, l, hh); for (let k = 0; k < l; k += 8) { g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(k, 0, 3, hh); g.fillStyle = "rgba(0,0,0,0.2)"; g.fillRect(k + 4, 0, 3, hh); } grain(g, l, hh, 800, 0.04, 0.2); });
  const marquage = toile(64, 64, (g) => { g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, 64, 64); });
  const asphalte = textureAsphalte();
  const trottoir = textureTrottoir();
  const terre = textureTerre();
  const herbe = textureHerbe();
  const toitTex = textureToit();
  const auventTex = textureAuvent();
  const eauTex = textureEau(teinteEau(PV?.gele ? "neige" : null));      // (teinte de l'eau : eau.js, la meme logique que les cartes de pays)
  const haloTex = textureHalo();
  const ombreTex = textureOmbre();
  const ombreMurTex = textureOmbreMur();
  const boutiques = texturesBoutiques();
  const sableTex = textureSable();
  const pailleTex = texturePaille();
  const moquetteTex = textureMoquette();
  const boutiquesV = PV?.boutiques || BOUTIQUES;
  const atlas = atlasEnseignes([...boutiquesV]);
  const pisteRouge = toile(128, 128, (g, l, hh) => { g.fillStyle = "#B4483A"; g.fillRect(0, 0, l, hh); grain(g, l, hh, 4000, 0.05, 0.1); });
  const carrelageBleu = toile(128, 128, (g, l, hh) => { g.fillStyle = "#3BA7D6"; g.fillRect(0, 0, l, hh); g.strokeStyle = "rgba(255,255,255,0.35)"; for (let k = 0; k <= l; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, hh); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(l, k); g.stroke(); } });

  const materiaux = {
    ...Object.fromEntries(facades.map((f, k) => [k ? `facade${k}` : "facade", Mat({ map: f.c, vertexColors: true, roughness: 0.92, ...(qualite === "economie" ? {} : { roughnessMap: f.verre, metalnessMap: f.verre, metalness: 1 }), emissiveMap: f.nuit, emissive: new Color("#FFFFFF"), emissiveIntensity: 0 })])),
    boutique: Mat({ map: boutiques.c, vertexColors: true, roughness: 0.85, emissiveMap: boutiques.nuit, emissive: new Color("#FFFFFF"), emissiveIntensity: 0 }),
    sable: Mat({ map: sableTex, vertexColors: true, roughness: 1 }),
    moquette: Mat({ map: moquetteTex, roughness: 0.95 }),
    auvent: Mat({ map: auventTex, vertexColors: true, roughness: 0.8, side: DoubleSide }),
    ombre: new MeshBasicMaterial({ map: ombreTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, fog: true }),
    ombreMur: new MeshBasicMaterial({ map: ombreMurTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, opacity: 0.8, fog: true }),
    toit: Mat({ map: toitTex, vertexColors: true, roughness: 0.95 }),
    tole: Mat({ map: tole, vertexColors: true, roughness: 0.6, metalness: 0.3 }),
    asphalte: Mat({ map: asphalte, roughness: 0.95 }),
    // (eclaire comme la chaussee : en MeshBasic, les passages pietons restaient blancs comme des neons en pleine nuit)
    marquage: Mat({ map: marquage, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.7 }),
    trottoir: Mat({ map: trottoir, vertexColors: true, roughness: 0.9 }),
    terre: Mat({ map: terre, vertexColors: true, roughness: 1 }),
    herbe: Mat({ map: herbe, vertexColors: true, roughness: 1 }),
    uni: Mat({ vertexColors: true, roughness: 0.7 }),
    metal: Mat({ vertexColors: true, roughness: 0.35, metalness: 0.7 }),
    verre: new MeshStandardMaterial({ color: "#9CC3D8", roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.45, depthWrite: false }),
    enseignes: new MeshBasicMaterial({ map: atlas.tex, vertexColors: true, side: DoubleSide }),
    lumineux: new MeshBasicMaterial({ vertexColors: true }),
    pisteRouge: Mat({ map: pisteRouge, roughness: 0.9 }),
    carrelage: Mat({ map: carrelageBleu, roughness: 0.4 }),
  };
  materiaux.lumineux.userData.nuit = true;
  // les vraies photos de matieres (pavés, gazon, gravier du bitume, crepi des murs), posees des qu'elles arrivent
  if (qualite !== "economie") habillerVille(materiaux, moteur.renderer).catch((e) => console.warn("ville : matieres photo indisponibles", e));

  // ---------- le sol ----------
  B.sol("terre", V.LOCAL.x0 + V.BORD_LAGUNE + 20, V.LOCAL.x1 + 40, V.LOCAL.z0 - 40, V.SUD_VILLE + 0.4, -0.02, 6);
  for (const v of V.VOIES) B.sol("asphalte", Math.max(v.x0, V.BORD_LAGUNE), v.x1, v.z0, v.z1, 0.02, 8);
  // les ilots : un trottoir de 3 m en dalles autour (0,12 m de haut, bordure comprise)
  const ilots = [];
  const ajoutIlot = (x0, x1, z0, z1) => ilots.push({ x0, x1, z0, z1 });
  for (const [x0, x1] of V.COLONNES) {
    const rangees = x0 === 359 ? [[0, 181], [199, 300], [303, 450]] : V.RANGEES;
    for (const [z0, z1] of rangees) ajoutIlot(x0, x1, z0, z1);
  }
  for (const i of ilots) {
    const Pq = V.BASSIN;
    if (i.x0 <= Pq.x0 && Pq.x1 <= i.x1 && i.z0 <= Pq.z0 && Pq.z1 <= i.z1) {
      // l'ilot de la piscine : le trottoir contourne le bassin (sinon la dalle cacherait l'eau)
      for (const [a, b, c, d] of [[i.x0, Pq.x0, i.z0, i.z1], [Pq.x1, i.x1, i.z0, i.z1], [Pq.x0, Pq.x1, i.z0, Pq.z0], [Pq.x0, Pq.x1, Pq.z1, i.z1]]) B.sol("trottoir", a, b, c, d, 0.12, 3);
    } else B.sol("trottoir", i.x0, i.x1, i.z0, i.z1, 0.12, 3);
    // la bordure (cote de 12 cm)
    B.quad("uni", [i.x0, 0, i.z1], [i.x1, 0, i.z1], [i.x1, 0.12, i.z1], [i.x0, 0.12, i.z1], [0, 0, 1, 0, 1, 1, 0, 1], hex("#9A958C"));
    B.quad("uni", [i.x1, 0, i.z0], [i.x0, 0, i.z0], [i.x0, 0.12, i.z0], [i.x1, 0.12, i.z0], [0, 0, 1, 0, 1, 1, 0, 1], hex("#9A958C"));
    B.quad("uni", [i.x1, 0, i.z1], [i.x1, 0, i.z0], [i.x1, 0.12, i.z0], [i.x1, 0.12, i.z1], [0, 0, 1, 0, 1, 1, 0, 1], hex("#9A958C"));
    B.quad("uni", [i.x0, 0, i.z0], [i.x0, 0, i.z1], [i.x0, 0.12, i.z1], [i.x0, 0.12, i.z0], [0, 0, 1, 0, 1, 1, 0, 1], hex("#9A958C"));
  }
  // marquages : pointilles au milieu des rues, double ligne continue sur les boulevards, passages pietons
  const jaune = hex("#F2C230");
  const blanc = hex("#F4F4F4");
  for (const v of V.VOIES) {
    const ns = v.sens === "ns";
    const long0 = ns ? v.z0 : Math.max(v.x0, V.BORD_LAGUNE);
    const long1 = ns ? v.z1 : v.x1;
    const milieu = ns ? (v.x0 + v.x1) / 2 : (v.z0 + v.z1) / 2;
    const bande = (a, b, c0, c1, couleur) => (ns ? B.sol("marquage", c0, c1, a, b, 0.035, 1, couleur) : B.sol("marquage", a, b, c0, c1, 0.035, 1, couleur));
    if (v.l > 12) {
      bande(long0, long1, milieu - 0.35, milieu - 0.2, jaune);
      bande(long0, long1, milieu + 0.2, milieu + 0.35, jaune);
      // les voies : pointilles blancs a mi-chaussee de chaque cote
      for (const c of [milieu - v.l / 4, milieu + v.l / 4]) for (let a = long0; a < long1 - 3; a += 9) bande(a, a + 4, c - 0.08, c + 0.08, blanc);
    } else {
      for (let a = long0; a < long1 - 3; a += 7) bande(a, a + 3, milieu - 0.09, milieu + 0.09, blanc);
    }
  }
  // passages pietons au debut de chaque ilot, sur les boulevards
  for (const a of V.AVENUES) {
    if (a.l < 12) continue;
    for (const ru of V.RUES) {
      for (const cote of [-1, 1]) {
        const x = ru.x + cote * (ru.l / 2 + 2.5);
        for (let k = -a.l / 2 + 0.6; k < a.l / 2 - 0.4; k += 1.1) B.sol("marquage", x - 1.6, x + 1.6, a.z + k, a.z + k + 0.55, 0.036, 1, blanc);
      }
    }
  }

  // ---------- la lagune, le quai, le pont ----------
  eauTex.repeat.set(900 / 18, 2300 / 18);
  const eau = new Mesh(new PlaneGeometry(900, 2300, 1, 1), new MeshStandardMaterial({ map: eauTex, roughness: 0.14, metalness: 0.3 }));
  eau.rotation.x = -Math.PI / 2;
  eau.position.set(V.BORD_LAGUNE - 450, qualite === "economie" ? -0.6 : -0.9, 825);       // (sous le creux des vagues, -0,81 m : la grille a vagues, autour de la camera, se pose dessus)               // la lagune, qui se prolonge jusqu'a la mer (z de -325 a 1975)
  eau.receiveShadow = true;
  racine.add(eau);
  // la houle visible autour de la camera (la meme que celle des bateaux) ; en mode economie, l'eau reste plate
  const eauHoule = qualite === "economie" ? null : creerEauHoule(eauTex, { rayon: qualite === "haute" ? 150 : 110, segments: qualite === "haute" ? 64 : 44 });
  if (eauHoule) racine.add(eauHoule.mesh);
  // l'ecume le long du quai (une bande claire qui respire)
  const ecumeTex = toile(64, 8, (g) => { const d = g.createLinearGradient(0, 0, 64, 0); d.addColorStop(0, "rgba(255,255,255,0)"); d.addColorStop(0.7, "rgba(255,255,255,0.55)"); d.addColorStop(1, "rgba(255,255,255,0.9)"); g.fillStyle = d; g.fillRect(0, 0, 64, 8); }, false);
  const ecume = new Mesh(new PlaneGeometry(3.2, 450), new MeshBasicMaterial({ map: ecumeTex, transparent: true, depthWrite: false, opacity: 0.6, fog: true }));
  ecume.rotation.x = -Math.PI / 2;
  ecume.position.set(V.BORD_LAGUNE - 1.9, -0.58, 225);
  ecume.visible = !PV?.gele;                      // (pas d'ecume sur la glace)
  racine.add(ecume);
  // le mur du quai et sa promenade
  // (lac gele, Givrelac : la glace prolonge la chaussee et on la traverse, sans collision de quai : un mur de 50 cm que la voiture et le joueur traversaient en etait un faux)
  if (!PV?.gele) {
    B.boite("uni", V.BORD_LAGUNE - 0.6, V.BORD_LAGUNE, -0.8, 0.5, 0, 298, { couleur: hex("#8F8A80") });
    B.boite("uni", V.BORD_LAGUNE - 0.6, V.BORD_LAGUNE, -0.8, 0.5, 332, 450, { couleur: hex("#8F8A80") });
  }
  // le pont des Mouettes : un tablier sur piles, des garde-corps, il file vers le Plateau (on s'arrete a la barriere)
  const P = V.PONT;
  B.boite("uni", -230, V.BORD_LAGUNE, -0.2, 0.15, P.z - P.l / 2, P.z + P.l / 2, { couleur: hex("#8A8E94") });
  B.sol("asphalte", -230, V.BORD_LAGUNE, P.z - P.l / 2 + 1, P.z + P.l / 2 - 1, 0.16, 8);
  for (const cote of [-1, 1]) B.boite("metal", -230, V.BORD_LAGUNE, 0.15, 1.15, P.z + cote * (P.l / 2 - 0.15) - 0.1, P.z + cote * (P.l / 2 - 0.15) + 0.1, { couleur: hex("#C9CDD2") });
  const gardeCorpsPont = [-1, 1].map((cote) => ({ x0: -230, x1: V.BORD_LAGUNE, z0: P.z + cote * (P.l / 2 - 0.15) - 0.1, z1: P.z + cote * (P.l / 2 - 0.15) + 0.1 }));   // les garde-corps du pont (ajoutes aux murs plus bas)
  for (let x = -220; x < V.BORD_LAGUNE - 5; x += 24) B.boite("uni", x - 1.2, x + 1.2, -3, -0.2, P.z - 4, P.z + 4, { couleur: hex("#7E8289") });
  B.boite("uni", V.LOCAL.x0 + 1, V.LOCAL.x0 + 1.5, 0.15, 1.3, P.z - P.l / 2, P.z + P.l / 2, { couleur: hex("#D7263D") });
  // de l'autre cote de la lagune : les tours du Plateau, dans la brume
  for (let k = 0; k < 22; k++) {
    const hh = 30 + r() * 95;
    const x = -300 - r() * 120;
    const z = -40 + k * 26 + r() * 10;
    const l = 14 + r() * 18;
    const dz = 14 + r() * 10;
    B.boite(k % 3 ? "facade3" : "facade1", x, x + l, 0, hh, z, z + dz, { uv: "facade", couleur: hex(["#C9D6E3", "#E8E4DA", "#9FB5C9", "#DDE3E8"][k % 4]), toit: "toit", ao: [0.8, 1.05], decor: true });
    // un couronnement : un etage technique et une antenne
    B.boite("uni", x + 2, x + l - 2, hh, hh + 3, z + 2, z + dz - 2, { couleur: hex("#B7BDC4"), decor: true });
    if (k % 2) B.boite("metal", x + l / 2 - 0.15, x + l / 2 + 0.15, hh + 3, hh + 3 + 12 + (k % 5) * 3, z + dz / 2 - 0.15, z + dz / 2 + 0.15, { couleur: hex("#D7263D"), decor: true });
  }

  // ---------- les immeubles des ilots ordinaires ----------
  const murs = [...gardeCorpsPont];            // pour les collisions (rectangles locaux)
  const obstacles = [];
  const arbres = [];
  const palmiers = [];
  const lampadaires = [];
  const voitures = [];
  const citernes = [];
  let enseigne = 0;
  const r2 = tirage(4242);                // le hasard du decor (separe du plan : la disposition des immeubles ne change pas)
  const teintesV = PV?.teintes ? PV.teintes.map(hex) : TEINTES;
  const auvents = [];
  const ombresMur = [];
  const antennes = [];
  const facadesPub = [];                 // les facades d'au moins 2 etages : candidates aux ecrans geants (ecrans-geants.js)
  const surBoulevard = (face, x0, x1, z0, z1) => (face === "s" ? V.AVENUES.some((a) => a.l > 12 && Math.abs(z1 + 3 - (a.z - a.l / 2)) < 0.6)
    : face === "n" ? V.AVENUES.some((a) => a.l > 12 && Math.abs(z0 - 3 - (a.z + a.l / 2)) < 0.6)
    : face === "e" ? V.RUES.some((u) => u.l > 12 && Math.abs(x1 + 3 - (u.x - u.l / 2)) < 0.6)
    : V.RUES.some((u) => u.l > 12 && Math.abs(x0 - 3 - (u.x + u.l / 2)) < 0.6));
  const batiments = [];                  // les immeubles ordinaires construits (le theme de la ville leur pose ses toits)
  const immeuble = (x0, x1, z0, z1, etages, face) => {
    const couleur = teintesV[Math.floor(r() * teintesV.length)];
    const H = 3.2;
    const cleFacade = ["facade", "facade1", "facade2", "facade3"][Math.floor(r2() * 4)];
    // rez-de-chaussee (boutiques sur la rue), etages ; le pied des murs est plus sombre (ombre ambiante peinte)
    B.boite("boutique", x0, x1, 0, H, z0, z1, { uv: "boutique", couleur: couleur.map((c) => c * 0.92), sansToit: etages > 0, ao: [0.72, 1] });
    const haut = H + etages * H;
    if (etages >= 2) facadesPub.push({ face, x0, x1, z0, z1, haut, boulevard: surBoulevard(face, x0, x1, z0, z1) });
    if (etages > 0) {
      B.boite(cleFacade, x0, x1, H, haut, z0, z1, { uv: "facade", couleur, toit: "toit", couleurToit: hex("#BDB8AE"), ao: [0.88, 1.02] });
      // la corniche (un bandeau qui deborde) et l'acrotere (le muret du toit)
      const clair = couleur.map((c) => Math.min(1, c * 1.06 + 0.04));
      B.boite("uni", x0 - 0.18, x1 + 0.18, haut - 0.32, haut + 0.04, z0 - 0.18, z1 + 0.18, { couleur: clair, sansToit: false, decor: true });
      const e = 0.2; const ha = 0.55;
      const mur = hex("#CFC9BD");
      B.boite("uni", x0, x1, haut, haut + ha, z0, z0 + e, { couleur: mur, decor: true });
      B.boite("uni", x0, x1, haut, haut + ha, z1 - e, z1, { couleur: mur, decor: true });
      B.boite("uni", x0, x0 + e, haut, haut + ha, z0 + e, z1 - e, { couleur: mur, decor: true });
      B.boite("uni", x1 - e, x1, haut, haut + ha, z0 + e, z1 - e, { couleur: mur, decor: true });
      // un local d'escalier sur le toit, parfois
      if (r2() < 0.45 && x1 - x0 > 8) B.boite("uni", x0 + 1.5, x0 + 4, haut, haut + 2.5, z0 + 1.5, z0 + 4, { couleur: hex("#D9D3C6"), decor: true });
      if (r2() < 0.35) antennes.push({ x: x0 + 1 + r2() * (x1 - x0 - 2), y: haut + ha, z: z0 + 1 + r2() * (z1 - z0 - 2), rot: r2() * 6 });
    }
    // l'acrotere et une citerne noire sur le toit (comme partout a Soléra)
    if (etages > 0 && r() < 0.6) citernes.push({ x: x0 + 1.2 + r() * (x1 - x0 - 2.4), y: haut, z: z0 + 1.2 + r() * (z1 - z0 - 2.4) });
    if (etages === 0) B.boite("tole", x0 - 0.3, x1 + 0.3, haut, haut + 0.18, z0 - 0.3, z1 + 0.3, { couleur: hex("#C1BCB4") });
    // un auvent sur la rue, au-dessus de la devanture (toile rayee)
    const largeurFace = face === "n" || face === "s" ? x1 - x0 : z1 - z0;
    if (largeurFace > 6 && r2() < 0.55) {
      const l = largeurFace - 2;
      const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
      const col = hex(["#D7263D", "#F59E0B", "#16A34A", "#2563EB", "#9333EA", "#EA580C", "#0EA5E9"][Math.floor(r2() * 7)]);
      auvents.push({ face, cx, cz, x0, x1, z0, z1, l, col });
    }
    // l'ombre du batiment sur le trottoir, au pied de la facade sur rue
    ombresMur.push({ face, x0, x1, z0, z1 });
    // l'enseigne de la boutique, au-dessus de l'entree, sur la face qui donne sur la rue
    if (r() < 0.55) {
      const [texte, fond] = boutiquesV[enseigne++ % boutiquesV.length];
      void fond;
      const l = Math.min(7, (face === "n" || face === "s" ? x1 - x0 : z1 - z0) - 1);
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const pos = { s: [cx, z1 + 0.06, 0], n: [cx, z0 - 0.06, Math.PI], e: [x1 + 0.06, cz, Math.PI / 2], o: [x0 - 0.06, cz, -Math.PI / 2] }[face];
      B.panneau("enseignes", pos[0], 3.25, pos[1], pos[2], l, l / 4, atlas.uv(texte));
    }
    murs.push({ x0, x1, z0, z1 });
    batiments.push({ x0, x1, z0, z1, etages, haut, face });        // pour les toits propres a la ville (themes/*-lieux.js)
  };
  const estLieu = (i) => V.ilotResidentiel(i.x0, i.x1, i.z0, i.z1) || V.LIEUX.some((l) => (i.x0 + i.x1) / 2 >= l.x0 && (i.x0 + i.x1) / 2 <= l.x1 && (i.z0 + i.z1) / 2 >= l.z0 && (i.z0 + i.z1) / 2 <= l.z1);
  for (const i of ilots) {
    if (i.x0 === 45) continue;                   // le quai
    if (estLieu(i)) continue;
    const T = 3;                                 // le trottoir
    const x0 = i.x0 + T; const x1 = i.x1 - T; const z0 = i.z0 + T; const z1 = i.z1 - T;
    const P2 = 11;                               // profondeur des immeubles
    const etages = PV?.etages ? () => PV.etages(r()) : () => { const u = r(); return u < 0.15 ? 0 : u < 0.45 ? 1 : u < 0.7 ? 2 : u < 0.88 ? 3 : u < 0.97 ? 4 : 6; };
    // nord et sud : sur toute la largeur ; est et ouest : entre les deux
    for (const [za, zb, face] of [[z0, z0 + P2, "n"], [z1 - P2, z1, "s"]]) {
      let x = x0;
      while (x < x1 - 4) {
        const l = Math.min(x1 - x, 8 + r() * 7);
        if (r() < 0.12 && x > x0 + 5 && x1 - x > 12) { x += 4; continue; }   // une ruelle
        immeuble(x, x + l, za, zb, etages(), face);
        x += l;
      }
    }
    for (const [xa, xb, face] of [[x0, x0 + P2, "o"], [x1 - P2, x1, "e"]]) {
      let z = z0 + P2;
      while (z < z1 - P2 - 4) {
        const l = Math.min(z1 - P2 - z, 8 + r() * 7);
        immeuble(xa, xb, z, z + l, etages(), face);
        z += l;
      }
    }
    // la cour au milieu : un manguier
    if (x1 - x0 > 26 && z1 - z0 > 26) { arbres.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, s: 1.3 }); obstacles.push({ forme: "cercle", x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: 0.45 }); }
  }
  // la promenade du quai : palmiers, bancs, kiosques
  for (let z = 6; z < 450; z += 14) {
    if (Math.abs(z - 190) < 12) continue;
    const p = { x: 47 + (Math.floor(z / 14) % 2) * 20, z, s: 0.9 + r() * 0.3, rot: r() * 6 };
    if (p.x > 44 && p.x < 67.5 && p.z > 253 && p.z < 273) continue;          // le jardin de la villa du President
    palmiers.push(p);
    obstacles.push({ forme: "cercle", x: p.x, z, r: 0.35 });
  }
  // arbres et lampadaires le long des rues (sur les trottoirs)
  // (rien devant l'entree d'un lieu : un arbre ne cache pas le portail de la prison ni la porte de la banque)
  const devantEntree = (x, z) => V.LIEUX.some((l) => Math.hypot(l.entree.x - x, l.entree.z - z) < 4.5);
  for (const i of ilots) {
    if (i.x0 === 45) continue;
    for (let x = i.x0 + 6; x < i.x1 - 4; x += 12) {
      for (const z of [i.z0 + 1.2, i.z1 - 1.2]) {
        if (r() < 0.45) { const s = 0.7 + r() * 0.4; if (!devantEntree(x, z)) { arbres.push({ x, z, s }); obstacles.push({ forme: "cercle", x, z, r: 0.3 }); } }
        else if (r() < 0.5 && !devantEntree(x, z)) { lampadaires.push({ x, z, rot: z < (i.z0 + i.z1) / 2 ? Math.PI : 0 }); obstacles.push({ forme: "cercle", x, z, r: 0.15 }); }
      }
    }
  }
  // des voitures garees le long des trottoirs (des formes simples, couleurs de la vie courante)
  for (const v of V.VOIES) {
    if (v.l > 12 || r() < 0.3) continue;
    const ns = v.sens === "ns";
    const long0 = ns ? v.z0 : Math.max(v.x0, 45);
    const long1 = ns ? v.z1 : v.x1;
    for (let a = long0 + 8; a < long1 - 8; a += 14 + r() * 30) {
      if (r() < 0.5) continue;
      const cote = r() < 0.5 ? -1 : 1;
      const c = (ns ? (v.x0 + v.x1) / 2 : (v.z0 + v.z1) / 2) + cote * (v.l / 2 - 1.3);
      const couleur = ["#E8E8E8", "#1F2937", "#B91C1C", "#F59E0B", "#9CA3AF", "#1D4ED8", "#F97316"][Math.floor(r() * 7)];
      const p = ns ? { x: c, z: a, rot: 0 } : { x: a, z: c, rot: Math.PI / 2 };
      // pas devant les carrefours
      if (V.VOIES.some((w) => w !== v && p.x > w.x0 - 3 && p.x < w.x1 + 3 && p.z > w.z0 - 3 && p.z < w.z1 + 3)) continue;
      // de vrais modeles (Kenney, CC0) : berlines, citadines, 4x4, utilitaires ; les taxis compteurs sont orange
      const modele = (PV?.trafic || ["sedan", "sedan", "hatchback-sports", "suv", "sedan-sports", "delivery", "taxi", "van"])[Math.floor(r() * 8)];       // la circulation typique de la ville (themes/*.js)
      const auto = { ...p, couleur: modele === "taxi" ? "#FF8A2A" : "#FFFFFF", modele, vol: true };
      voitures.push(auto);
      obstacles.push({ forme: "rect", x: p.x, z: p.z, rot: p.rot, l: 1.9, p: 4.2, h: 1.6, voiture: auto });
    }
  }

  // ---------- les lieux ----------
  const interactifs = [];     // { x, z, rot, l, h, p, libelle, action: nom, arg, portee } en LOCAL
  const enseignesLieux = [];
  const ajouterEnseigne = (texte, fond, couleur, x, y, z, rot, l, hh, opts) => enseignesLieux.push({ tex: texteLieu(convertirTexte(PV?.enseignes?.[texte] ?? texte), fond, couleur, opts), x, y, z, rot, l, hh, neon: opts?.neon });
  const pieces = [];          // des « pieces » (pour le nom affiche en haut et la carte)
  const bassinsVilla = [];    // les piscines privees (l'eau est dessinee avec celle de la Piscine d'Etat)

  // un batiment ou l'on entre : 4 murs (epaisseur 0,3) avec une porte, un toit
  const salle = (x0, x1, z0, z1, hh, porte, { couleur = hex("#EDE7DC"), toit = "toit", cleMur = "uni" } = {}) => {
    const e = 0.3;
    const segs = [];
    const cote = (nom, a0, a1, fixe) => {
      const p = porte.filter((d) => d.cote === nom);
      let a = a0;
      for (const d of p.sort((u, w) => u.a - w.a)) { if (d.a - d.l / 2 > a) segs.push([nom, a, d.a - d.l / 2, fixe]); a = d.a + d.l / 2; }
      if (a < a1) segs.push([nom, a, a1, fixe]);
    };
    cote("n", x0, x1, z0); cote("s", x0, x1, z1); cote("o", z0, z1, x0); cote("e", z0, z1, x1);
    for (const [nom, a, b, f] of segs) {
      const rect = nom === "n" || nom === "s" ? { x0: a, x1: b, z0: f - e / 2, z1: f + e / 2 } : { x0: f - e / 2, x1: f + e / 2, z0: a, z1: b };
      B.boite(cleMur, rect.x0, rect.x1, 0, hh, rect.z0, rect.z1, { couleur, sansToit: true });
      murs.push(rect);
    }
    // le linteau au-dessus des portes
    for (const d of porte) {
      const n = d.cote === "n" || d.cote === "s";
      const f = d.cote === "n" ? z0 : d.cote === "s" ? z1 : d.cote === "o" ? x0 : x1;
      if (n) B.boite(cleMur, d.a - d.l / 2, d.a + d.l / 2, Math.min(hh - 0.3, 2.8), hh, f - e / 2, f + e / 2, { couleur, sansToit: true });
      else B.boite(cleMur, f - e / 2, f + e / 2, Math.min(hh - 0.3, 2.8), hh, d.a - d.l / 2, d.a + d.l / 2, { couleur, sansToit: true });
    }
    if (toit) B.boite(toit, x0 - 0.4, x1 + 0.4, hh, hh + 0.3, z0 - 0.4, z1 + 0.4, { couleur: hex("#B9B4AB") });
  };

  // le detail d'une facade de commerce : soubassement, corniche coloree, parapet, grandes vitrines a meneaux, groupes de clim sur le toit
  const facadeCommerce = (x0, x1, z0, z1, hh, cx, accent) => {
    const e = 0.3;
    B.boite("uni", x0 - 0.1, x1 + 0.1, 0.13, 0.55, z1 - e / 2 - 0.08, z1 + e / 2 + 0.08, { couleur: hex("#374151"), decor: true });          // soubassement
    B.boite("uni", x0 - 0.15, x1 + 0.15, hh - 0.55, hh - 0.15, z1 - e / 2 - 0.12, z1 + e / 2 + 0.12, { couleur: hex(accent), decor: true });     // corniche
    for (const [a, b, c, d] of [[x0 - 0.4, x1 + 0.4, z0 - 0.4, z0 - 0.2], [x0 - 0.4, x1 + 0.4, z1 + 0.2, z1 + 0.4], [x0 - 0.4, x0 - 0.2, z0 - 0.4, z1 + 0.4], [x1 + 0.2, x1 + 0.4, z0 - 0.4, z1 + 0.4]]) {
      B.boite("uni", a, b, hh + 0.3, hh + 0.9, c, d, { couleur: hex("#E5E7EB"), decor: true });                                                  // parapet
    }
    // deux grandes vitrines de part et d'autre de la porte (meneaux tous les 1,8 m)
    for (const [a, b] of [[x0 + 1.2, cx - 3], [cx + 3, x1 - 1.2]]) {
      B.boite("verre", a, b, 0.7, 3.0, z1 + 0.16, z1 + 0.22, { sansToit: true });
      for (let x = a; x <= b + 0.01; x += 1.8) B.boite("metal", x - 0.06, x + 0.06, 0.6, 3.1, z1 + 0.14, z1 + 0.26, { couleur: hex("#1F2937"), decor: true });
      B.boite("metal", a, b, 0.6, 0.72, z1 + 0.14, z1 + 0.26, { couleur: hex("#1F2937"), decor: true });
      B.boite("metal", a, b, 2.95, 3.1, z1 + 0.14, z1 + 0.26, { couleur: hex("#1F2937"), decor: true });
    }
    // des fenetres sur les cotes
    for (const fx of [x0, x1]) for (let z = z0 + 4; z < z1 - 3; z += 6) {
      B.boite("verre", fx - 0.22, fx + 0.22, 1.2, 2.8, z, z + 2.6, { sansToit: true });
      B.boite("metal", fx - 0.25, fx + 0.25, 1.1, 1.22, z - 0.1, z + 2.7, { couleur: hex("#1F2937"), decor: true });
    }
    // les groupes de clim et un petit local technique sur le toit
    for (const dx of [-6, 6]) B.boite("metal", cx + dx - 1, cx + dx + 1, hh + 0.3, hh + 1.3, (z0 + z1) / 2 - 1, (z0 + z1) / 2 + 1, { couleur: hex("#9CA3AF"), decor: true });
    B.boite("uni", x1 - 5, x1 - 1.5, hh + 0.3, hh + 2.2, z0 + 1.5, z0 + 4.5, { couleur: hex("#D1D5DB"), decor: true });
  };

  // -- la gare routiere : un grand auvent, des gbakas et des taxis orange, le guichet, la navette de la villa
  {
    const L = V.lieu("gare");
    B.sol("asphalte", L.x0, L.x1, L.z0, L.z1, 0.13, 8);
    for (let x = L.x0 + 4; x <= L.x1 - 4; x += 9) for (const z of [L.z0 + 14, L.z0 + 26]) { B.boite("metal", x - 0.15, x + 0.15, 0.13, 5, z - 0.15, z + 0.15, { couleur: hex("#5E6670") }); obstacles.push({ forme: "cercle", x, z, r: 0.25 }); }
    B.boite("tole", L.x0 + 2, L.x1 - 2, 5, 5.3, L.z0 + 10, L.z0 + 30, { couleur: hex("#2E7D32") });
    // les gbakas (minibus peints) et les taxis compteurs orange de Soléra
    const gbaka = ["#16A34A", "#F59E0B", "#DC2626", "#2563EB"];
    for (let k = 0; k < 4; k++) {
      const x = L.x0 + 6 + k * 7.5;
      voitures.push({ x, z: L.z0 + 20, rot: 0, couleur: gbaka[k], modele: "van", longueur: 5.6 });
      murs.push({ x0: x - 1.2, x1: x + 1.2, z0: L.z0 + 17, z1: L.z0 + 23 });
    }
    for (let k = 1; k < 3; k++) {          // (le 1er taxi etait a l'emplacement de l'hotel de la gare)
      const auto = { x: L.x1 - 4, z: L.z0 + 6 + k * 5.5, rot: Math.PI / 2, couleur: "#FF8A2A", modele: "taxi", vol: true };
      voitures.push(auto);
      obstacles.push({ forme: "rect", x: auto.x, z: auto.z, rot: Math.PI / 2, l: 1.9, p: 4.2, voiture: auto });
    }
    // la navette de la villa (bleue, Libertia) et son arret
    voitures.push({ x: L.x0 + 4.3, z: L.z1 - 8, rot: 0, couleur: "#3B82F6", modele: "van", longueur: 9 });
    murs.push({ x0: L.x0 + 3, x1: L.x0 + 5.6, z0: L.z1 - 13, z1: L.z1 - 3 });
    ajouterEnseigne("LIBERTIA  NAVETTE VILLA", "#0B2545", "#FFD24A", L.x0 + 7.4, 2.6, L.z1 - 8, Math.PI / 2, 5, 0.8);
    interactifs.push({ x: L.x0 + 7.5, z: L.z1 - 8, l: 2, h: 2.5, p: 6, libelle: "🚌 Navette : retour à la villa", action: "retourVilla", portee: 3 });
    B.boite("uni", L.x0 + 14, L.x0 + 20, 0.13, 2.8, L.z1 - 6, L.z1 - 2, { couleur: hex("#F2E7D5") });
    murs.push({ x0: L.x0 + 14, x1: L.x0 + 20, z0: L.z1 - 6, z1: L.z1 - 2 });
    ajouterEnseigne("GARE ROUTIÈRE DE SOLÉRA", "#14532D", "#FFFFFF", (L.x0 + L.x1) / 2, 5.4, L.z0 + 9.9, Math.PI, 20, 1.6);
    interactifs.push({ x: L.x0 + 17, z: L.z1 - 1, l: 6, h: 2.5, p: 2, libelle: "🚕 Prendre un taxi (aller vite ailleurs)", action: "taxi", portee: 3 });
    pieces.push({ ...L, couleur: "#16A34A" });
  }

  // -- l'Espace Cascade, le maquis de la Rue 12 : terrasse, bar, piste, sono, guirlandes
  {
    const L = V.lieu("alaba");
    B.sol("uni", L.x0 + 1, L.x1 - 1, L.z0 + 1, L.z1 - 1, 0.14, 4, hex("#B08850"));
    // le fond et les cotes (on entre par la Rue 12, a l'ouest)
    salle(L.x0 + 1, L.x1 - 1, L.z0 + 1, L.z1 - 1, 3.6, [{ cote: "o", a: (L.z0 + L.z1) / 2, l: 16 }], { couleur: hex("#7C2D12"), toit: null });
    // un toit de paillote sur poteaux
    for (const [x, z] of [[L.x0 + 6, L.z0 + 6], [L.x1 - 6, L.z0 + 6], [L.x0 + 6, L.z1 - 6], [L.x1 - 6, L.z1 - 6], [(L.x0 + L.x1) / 2, L.z0 + 6], [(L.x0 + L.x1) / 2, L.z1 - 6]]) {
      B.boite("uni", x - 0.2, x + 0.2, 0.14, 4.2, z - 0.2, z + 0.2, { couleur: hex("#5B3A1E") });
      obstacles.push({ forme: "cercle", x, z, r: 0.3 });
    }
    B.boite("uni", L.x0 + 1, L.x1 - 1, 4.2, 4.5, L.z0 + 1, L.z1 - 1, { couleur: hex("#C9A15B") });
    // le bar (comptoir) contre le mur du fond (est)
    B.boite("uni", L.x1 - 7, L.x1 - 5.8, 0.14, 1.15, L.z0 + 8, L.z1 - 8, { couleur: hex("#3B1F0E") });
    B.boite("uni", L.x1 - 7.2, L.x1 - 5.6, 1.15, 1.25, L.z0 + 8, L.z1 - 8, { couleur: hex("#D4A64A") });
    murs.push({ x0: L.x1 - 7.2, x1: L.x1 - 5.6, z0: L.z0 + 8, z1: L.z1 - 8 });
    // les frigos lumineux derriere le bar
    for (let k = 0; k < 3; k++) B.boite("lumineux", L.x1 - 2.2, L.x1 - 1.4, 0.14, 2.1, L.z0 + 14 + k * 4, L.z0 + 16.5 + k * 4, { couleur: hex(["#38BDF8", "#F43F5E", "#FACC15"][k]) });
    // la cave a vins derriere le comptoir : des bouteilles rangees sur trois etageres
    for (let e = 0; e < 3; e++) {
      B.boite("uni", L.x1 - 1.6, L.x1 - 1.0, 0.14 + 0.7 + e * 0.5, 0.14 + 0.74 + e * 0.5, L.z0 + 9, L.z1 - 9, { couleur: hex("#4A2A10"), decor: true });
      for (let n = 0; n < 14; n++) B.boite("lumineux", L.x1 - 1.45, L.x1 - 1.2, 0.14 + 0.74 + e * 0.5, 0.14 + 1.1 + e * 0.5, L.z0 + 9.4 + n * 1.5, L.z0 + 9.7 + n * 1.5, { couleur: hex(["#14532D", "#7F1D1D", "#CA8A04", "#4C1D95"][(n + e) % 4]), decor: true });
    }
    interactifs.push({ x: L.x1 - 8.2, z: (L.z0 + L.z1) / 2, l: 1.4, h: 1.3, p: 18, libelle: `🍹 Commander au bar : ${V.lieu("alaba").nom} (vins, cocktails…)`, action: "bar", arg: { bar: "alaba" }, portee: 2.6 });
    // la piste de danse au milieu et la sono
    B.sol("lumineux", L.x0 + 12, L.x0 + 22, L.z0 + 15, L.z0 + 25, 0.16, 2, hex("#3B0764"));
    interactifs.push({ x: L.x0 + 17, z: L.z0 + 20, l: 10, h: 0.5, p: 10, libelle: "💃 Danser au maquis", action: "danser", portee: 5 });
    for (const z of [L.z0 + 13, L.z0 + 27]) { B.boite("uni", L.x0 + 23, L.x0 + 24.2, 0.14, 2.2, z - 0.6, z + 0.6, { couleur: hex("#111111") }); murs.push({ x0: L.x0 + 23, x1: L.x0 + 24.2, z0: z - 0.6, z1: z + 0.6 }); }
    interactifs.push({ x: L.x0 + 23.6, z: L.z0 + 20, l: 1.4, h: 1.5, p: 3, libelle: "🎶 Choisir la musique (radio afro)", action: "radio", portee: 2.6 });
    // tables et chaises en plastique (rouges et blanches)
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const x = L.x0 + 6 + i * 6;
        const z = L.z0 + (j ? 33 : 7);
        B.boite("uni", x - 0.55, x + 0.55, 0.85, 0.9, z - 0.55, z + 0.55, { couleur: hex(j ? "#DC2626" : "#F4F4F4") });
        B.boite("uni", x - 0.05, x + 0.05, 0.14, 0.85, z - 0.05, z + 0.05, { couleur: hex("#DDDDDD") });
        obstacles.push({ forme: "cercle", x, z, r: 0.6 });
        // (07/11/2026) les chaises en plastique : on s'asseyait dans le vide ; une de chaque cote, assise a 0,5 m, dossier vers l'exterieur
        for (const cote of [-1, 1]) {
          const sx = x + cote * 1.05;
          B.boite("uni", sx - 0.25, sx + 0.25, 0.45, 0.5, z - 0.25, z + 0.25, { couleur: hex(j ? "#DC2626" : "#F4F4F4") });
          for (const [dx, dz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) B.boite("uni", sx + dx - 0.025, sx + dx + 0.025, 0.14, 0.45, z + dz - 0.025, z + dz + 0.025, { couleur: hex("#BBBBBB") });
          B.boite("uni", cote < 0 ? sx - 0.27 : sx + 0.22, cote < 0 ? sx - 0.22 : sx + 0.27, 0.5, 0.95, z - 0.25, z + 0.25, { couleur: hex(j ? "#DC2626" : "#F4F4F4") });
          obstacles.push({ forme: "cercle", x: sx, z, r: 0.28, h: 0.5 });
          interactifs.push({ x: sx, z, l: 1, h: 1, p: 1, libelle: "🪑 S’asseoir à une table", action: "asseoir", arg: { x: x + cote * 1.0, z, rot: cote < 0 ? Math.PI / 2 : -Math.PI / 2 }, portee: 1.4 });
        }
      }
    }
    ajouterEnseigne("ESPACE CASCADE", "#1A0B2E", "#FF4FD8", (L.x0 + L.x1) / 2 - 17.4, 4.9, (L.z0 + L.z1) / 2, -Math.PI / 2, 12, 2.2, { neon: true });
    ajouterEnseigne("MAQUIS · RUE 12 · AMBIANCE", "#1A0B2E", "#FFD24A", L.x0 + 0.8, 3.1, (L.z0 + L.z1) / 2, -Math.PI / 2, 8, 0.8, { neon: true });
    pieces.push({ ...L, couleur: "#FF4FD8" });
  }

  // -- Garba chez Tantie Awa (un kiosque, des bancs) dans l'ilot en face
  {
    const L = V.lieu("garba");
    const x = L.x1 - 6.9;                          // (O1 : le kiosque touchait l'entree du lieu, a x1 - 4 : 0,8 m de passage devant la porte)
    const z = (L.z0 + L.z1) / 2 - 8;
    B.boite("uni", x - 2, x + 2, 0.12, 2.6, z - 2, z + 2, { couleur: hex("#F59E0B"), toit: "tole", couleurToit: hex("#B0ABA3") });
    murs.push({ x0: x - 2, x1: x + 2, z0: z - 2, z1: z + 2 });
    ajouterEnseigne("GARBA CHEZ TANTIE AWA", "#B45309", "#FFFFFF", x + 2.06, 2.0, z, Math.PI / 2, 3.8, 0.6);
    interactifs.push({ x: x + 3, z, l: 1.2, h: 1.5, p: 4, libelle: `🍛 Manger : ${V.lieu("garba").nom}`, action: "garba", portee: 2.4 });
    // la terrasse du garba : des tables et des tabourets pour manger assis, comme dans la vraie vie
    for (const [tx, tz] of [[x - 9, z + 6], [x - 15, z + 6], [x - 9, z - 6], [x - 15, z - 6]]) {
      B.boite("uni", tx - 0.55, tx + 0.55, 0.85, 0.9, tz - 0.55, tz + 0.55, { couleur: hex("#F59E0B") });
      B.boite("uni", tx - 0.05, tx + 0.05, 0.14, 0.85, tz - 0.05, tz + 0.05, { couleur: hex("#E5E7EB") });
      B.boite("uni", tx - 1.5, tx - 0.9, 0.14, 0.5, tz - 0.3, tz + 0.3, { couleur: hex("#7C2D12") });
      B.boite("uni", tx + 0.9, tx + 1.5, 0.14, 0.5, tz - 0.3, tz + 0.3, { couleur: hex("#7C2D12") });
      obstacles.push({ forme: "cercle", x: tx, z: tz, r: 0.6 }, { forme: "cercle", x: tx - 1.2, z: tz, r: 0.3, h: 0.5 }, { forme: "cercle", x: tx + 1.2, z: tz, r: 0.3, h: 0.5 });
      interactifs.push({ x: tx - 1.2, z: tz, l: 1.2, h: 1, p: 1.2, libelle: "🪑 S’asseoir pour manger", action: "asseoir", arg: { x: tx - 1.15, z: tz, rot: Math.PI / 2, resto: "garba", message: "Assis à une table du garba : mangez sur place (+bien-être)." }, portee: 1.8 });
      interactifs.push({ x: tx + 1.2, z: tz, l: 1.2, h: 1, p: 1.2, libelle: "🪑 S’asseoir pour manger", action: "asseoir", arg: { x: tx + 1.15, z: tz, rot: -Math.PI / 2, resto: "garba", message: "Assis à une table du garba : mangez sur place (+bien-être)." }, portee: 1.8 });
    }
    // le reste de l'ilot : quelques immeubles
    immeuble(L.x0 + 3, L.x0 + 14, L.z0 + 3, L.z0 + 14, 2, "n");
    immeuble(L.x0 + 3, L.x0 + 14, L.z1 - 14, L.z1 - 3, 1, "s");
    immeuble(L.x0 + 16, L.x0 + 27, L.z1 - 14, L.z1 - 3, 3, "s");
    pieces.push({ ...L, x0: x - 4, x1: L.x1, z0: z - 4, z1: z + 4, couleur: "#F59E0B" });
  }

  // -- les restaurants ou l'on mange ASSIS (lib/jeux/restos.js) : salle, tables a deux, comptoir ; on s'installe, on commande, on mange
  // aussi longtemps qu'on veut, et deux convives a la meme table font un rendez-vous (voir vieville.js, restaurant.js)
  {
    const STYLES = {
      "resto-bistro": { mur: "#F3E3C8", sol: "#C9A66B", accent: "#7C2D12", nappe: "#B45309", porte: "s", bougie: false },
      "resto-terrasse": { mur: "#FDE9C8", sol: "#D8B98A", accent: "#B45309", nappe: "#DC2626", porte: "n", bougie: false },
      "resto-grill": { mur: "#FEE2E2", sol: "#9C9CA6", accent: "#B91C1C", nappe: "#F4F4F5", porte: "n", bougie: false },      // (le sol gris clair d'origine « grillait » au soleil : blanc pur au milieu des tables)
      "resto-gala": { mur: "#1F1A2E", sol: "#3B2F2F", accent: "#C9A227", nappe: "#F8FAFC", porte: "s", bougie: true },
    };
    for (const [id, S] of Object.entries(STYLES)) {
      const L = V.lieu(id);
      const cx = (L.x0 + L.x1) / 2;
      const bx0 = L.x0 + 4; const bx1 = L.x1 - 4;
      const sud = S.porte === "s";
      const bz0 = sud ? L.z1 - 3.5 - 25 : L.z0 + 3.5;
      const bz1 = bz0 + 25;
      const hh = 5;
      salle(bx0, bx1, bz0, bz1, hh, [{ cote: S.porte, a: cx, l: 3.4 }], { couleur: hex(S.mur) });
      B.sol("uni", bx0 + 0.3, bx1 - 0.3, bz0 + 0.3, bz1 - 0.3, 0.14, 3, hex(S.sol));
      // un bandeau de couleur et l'enseigne sur la facade de la rue
      const zf = sud ? bz1 : bz0;
      B.boite("uni", bx0 - 0.15, bx1 + 0.15, hh - 0.7, hh - 0.15, zf - 0.45, zf + 0.45, { couleur: hex(S.accent), decor: true });
      ajouterEnseigne(L.nom.toUpperCase(), S.accent, "#FFFFFF", cx, hh - 1.3, sud ? zf + 0.5 : zf - 0.5, sud ? 0 : Math.PI, Math.min(18, bx1 - bx0 - 2), 1.2, S.bougie ? { neon: true } : undefined);
      // les tables a deux : un convive de chaque cote, face a face (chaises en bois, nappe, bougie au gala)
      const dir = sud ? -1 : 1;
      const base = sud ? bz1 : bz0;
      let n = 0;
      for (let r = 0; r < 3; r++) {
        for (let i = 0; i < 4; i++) {
          const tx = bx0 + 5 + i * 6;
          const tz = base + dir * (8 + r * 5.5);
          B.boite("uni", tx - 0.55, tx + 0.55, 0.76, 0.82, tz - 0.55, tz + 0.55, { couleur: hex(S.nappe) });
          B.boite("uni", tx - 0.06, tx + 0.06, 0.14, 0.76, tz - 0.06, tz + 0.06, { couleur: hex("#6B7280") });
          if (S.bougie) B.boite("lumineux", tx - 0.04, tx + 0.04, 0.82, 0.96, tz - 0.04, tz + 0.04, { couleur: hex("#FFD27A") });
          obstacles.push({ forme: "cercle", x: tx, z: tz, r: 0.62 });
          for (const cote of [-1, 1]) {
            const sx = tx + cote * 1.2;
            B.boite("uni", sx - 0.28, sx + 0.28, 0.14, 0.5, tz - 0.28, tz + 0.28, { couleur: hex("#7C2D12") });
            B.boite("uni", cote < 0 ? sx - 0.28 : sx + 0.2, cote < 0 ? sx - 0.2 : sx + 0.28, 0.5, 0.95, tz - 0.28, tz + 0.28, { couleur: hex("#7C2D12") });
            obstacles.push({ forme: "cercle", x: sx, z: tz, r: 0.3, h: 0.5 });
            interactifs.push({ x: sx, z: tz, l: 1.1, h: 1, p: 1.1, libelle: "🪑 S’asseoir à table (manger sur place)", action: "asseoir", arg: { x: tx + cote * 1.15, z: tz, rot: cote < 0 ? Math.PI / 2 : -Math.PI / 2, resto: id, table: n, message: "Assis à table : ouvrez la carte 🍽️ et mangez aussi longtemps que vous voulez. À deux, c’est un rendez-vous 💞." }, portee: 1.8 });
          }
          n++;
        }
      }
      // le comptoir, au fond : la carte du restaurant
      const cz = base + dir * 23.2;
      B.boite("uni", cx - 5, cx + 5, 0.14, 1.1, cz - 0.6, cz + 0.6, { couleur: hex(S.accent) });
      murs.push({ x0: cx - 5, x1: cx + 5, z0: cz - 0.6, z1: cz + 0.6 });
      interactifs.push({ x: cx, z: cz - dir * 1.4, l: 6, h: 1.5, p: 2, libelle: `🍽️ La carte · ${L.nom}`, action: "resto", arg: { id }, portee: 3.4 });
      pieces.push({ ...L, couleur: S.accent });
    }
  }

  // -- le marche : une grande halle de tole, des etals sous parasols
  {
    const L = V.lieu("marche");
    B.sol("uni", L.x0 + 3, L.x1 - 3, L.z0 + 3, L.z1 - 3, 0.13, 4, hex("#B9A88C"));
    for (let x = L.x0 + 4; x <= L.x1 - 4; x += 9) for (const z of [L.z0 + 4, L.z1 - 4]) { B.boite("metal", x - 0.12, x + 0.12, 0.13, 6, z - 0.12, z + 0.12, { couleur: hex("#4B5563") }); obstacles.push({ forme: "cercle", x, z, r: 0.2 }); }
    B.boite("tole", L.x0 + 3, L.x1 - 3, 6, 6.3, L.z0 + 3, L.z1 - 3, { couleur: hex("#A8A29E") });
    const couleurs = ["#DC2626", "#F59E0B", "#16A34A", "#2563EB", "#9333EA", "#EA580C"];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const x = L.x0 + 9 + i * 9;
        const z = L.z0 + 10 + j * 9;
        B.boite("uni", x - 1.6, x + 1.6, 0.13, 0.95, z - 0.9, z + 0.9, { couleur: hex("#7C5A3A") });
        // fruits et legumes sur l'etal
        for (let k = 0; k < 6; k++) B.boite("uni", x - 1.4 + k * 0.5, x - 1.05 + k * 0.5, 0.95, 1.15, z - 0.6, z + 0.6, { couleur: hex(["#F97316", "#FACC15", "#16A34A", "#DC2626", "#84CC16", "#A16207"][(i + j + k) % 6]) });
        B.boite("uni", x - 0.05, x + 0.05, 0.13, 2.6, z - 0.05, z + 0.05, { couleur: hex("#DDDDDD") });
        B.boite("uni", x - 1.9, x + 1.9, 2.6, 2.7, z - 1.4, z + 1.4, { couleur: hex(couleurs[(i * 3 + j) % 6]) });
        murs.push({ x0: x - 1.6, x1: x + 1.6, z0: z - 0.9, z1: z + 0.9 });
      }
    }
    ajouterEnseigne("MARCHÉ DE SOLÉRA", "#7F1D1D", "#FDE68A", (L.x0 + L.x1) / 2, 6.4, L.z1 - 2.9, 0, 18, 1.6);
    interactifs.push({ x: L.x0 + 18, z: L.z1 - 6, l: 4, h: 1.5, p: 2, libelle: "🧺 Acheter au marché (moins cher)", action: "marche", portee: 3 });
    pieces.push({ ...L, couleur: "#DC2626" });
  }

  // -- le supermarche : une boite vitree, des rayons, des caisses
  {
    const L = V.lieu("supermarche");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 4; const z1 = L.z1 - 6;
    B.sol("uni", x0, x1, z0, z1, 0.14, 2, hex("#E5E7EB"));
    salle(x0, x1, z0, z1, 5, [{ cote: "s", a: (x0 + x1) / 2, l: 6 }], { couleur: hex("#F8FAFC") });
    B.boite("verre", x0 + 1, x1 - 1, 0.3, 3.2, z1 - 0.2, z1 + 0.05, { sansToit: true });
    for (let k = 0; k < 4; k++) {
      const x = x0 + 4 + k * 5.5;
      B.boite("uni", x - 0.5, x + 0.5, 0.14, 2.0, z0 + 4, z1 - 9, { couleur: hex("#CBD5E1") });
      for (let e = 0; e < 3; e++) for (let n = 0; n < 8; n++) B.boite("uni", x - 0.55, x + 0.55, 0.5 + e * 0.6, 0.85 + e * 0.6, z0 + 4.4 + n * 2.1, z0 + 5.6 + n * 2.1, { couleur: hex(["#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#A855F7", "#F97316"][(k + e + n) % 6]) });
      murs.push({ x0: x - 0.5, x1: x + 0.5, z0: z0 + 4, z1: z1 - 9 });
      // le panneau du rayon, au bout de l'allee
      ajouterEnseigne(["BOISSONS · CAVE", "ÉPICERIE · SNACKS", "FRAIS · FRUITS", "HYGIÈNE · BOULANGERIE"][k], "#0F4C81", "#FFFFFF", x, 2.5, z1 - 8.85, 0, 4.6, 0.6);
    }
    for (let k = 0; k < 3; k++) {
      const x = x0 + 5 + k * 7;
      B.boite("uni", x - 0.4, x + 0.4, 0.14, 1.0, z1 - 6, z1 - 3.5, { couleur: hex("#1F2937") });
      murs.push({ x0: x - 0.4, x1: x + 0.4, z0: z1 - 6, z1: z1 - 3.5 });
    }
    ajouterEnseigne("SUPERMARCHÉ TREICH’PRIX", "#B91C1C", "#FFFFFF", (x0 + x1) / 2, 5.1, z1 + 0.25, 0, 16, 1.4);
    interactifs.push({ x: x0 + 9.5, z: z0 + 10, l: 2, h: 2, p: 10, libelle: "🛒 Faire ses courses", action: "courses", portee: 3 });
    interactifs.push({ x: x0 + 5, z: z1 - 4.75, l: 1.2, h: 1.2, p: 2.6, libelle: "💼 Petit boulot : caissier (gagner de l’argent)", action: "caissier", portee: 2 });
    pieces.push({ ...L, couleur: "#EF4444" });
  }

  // -- la concession : un showroom vitre et des voitures sur des podiums
  const plateauxShowroom = [];
  {
    const L = V.lieu("concession");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 4; const z1 = L.z1 - 5;
    B.sol("uni", x0, x1, z0, z1, 0.14, 2, hex("#F1F5F9"));
    salle(x0, x1, z0, z1, 5.5, [{ cote: "s", a: (x0 + x1) / 2, l: 10 }], { couleur: hex("#E2E8F0") });
    B.boite("verre", x0 + 0.5, (x0 + x1) / 2 - 5, 0.3, 4.5, z1 - 0.2, z1 + 0.05, { sansToit: true });
    B.boite("verre", (x0 + x1) / 2 + 5, x1 - 0.5, 0.3, 4.5, z1 - 0.2, z1 + 0.05, { sansToit: true });
    for (let k = 0; k < 4; k++) {
      const x = x0 + 4.5 + (k % 2) * 13;
      const z = z0 + 6 + Math.floor(k / 2) * 10;
      B.boite("lumineux", x - 2.4, x + 2.4, 0.14, 0.3, z - 2.8, z + 2.8, { couleur: hex("#E5E7EB") });
      plateauxShowroom.push({ x, z, y: 0.3 });                 // la voiture tourne sur son plateau (showroom.js)
      murs.push({ x0: x - 2.4, x1: x + 2.4, z0: z - 2.8, z1: z + 2.8 });
    }
    ajouterEnseigne("LAGUNE MOTORS · CONCESSION", "#0F172A", "#38BDF8", (x0 + x1) / 2, 5.6, z1 + 0.25, 0, 18, 1.4);
    interactifs.push({ x: (x0 + x1) / 2, z: z1 - 2, l: 3, h: 2, p: 2, libelle: "🚗 Acheter un véhicule (concession)", action: "concession", portee: 3 });
    pieces.push({ ...L, couleur: "#38BDF8" });
  }

  // -- la station-service
  {
    const L = V.lieu("station");
    B.sol("asphalte", L.x0 + 3, L.x1 - 3, L.z0 + 3, L.z1 - 3, 0.13, 8);
    for (const x of [L.x0 + 10, L.x1 - 10]) { B.boite("uni", x - 0.4, x + 0.4, 0.13, 1.8, (L.z0 + L.z1) / 2 - 0.6, (L.z0 + L.z1) / 2 + 0.6, { couleur: hex("#DC2626") }); murs.push({ x0: x - 0.4, x1: x + 0.4, z0: (L.z0 + L.z1) / 2 - 0.6, z1: (L.z0 + L.z1) / 2 + 0.6 }); }
    for (const [x, z] of [[L.x0 + 6, L.z0 + 8], [L.x1 - 6, L.z0 + 8], [L.x0 + 6, L.z1 - 8], [L.x1 - 6, L.z1 - 8]]) { B.boite("metal", x - 0.2, x + 0.2, 0.13, 5.5, z - 0.2, z + 0.2, { couleur: hex("#E5E7EB") }); obstacles.push({ forme: "cercle", x, z, r: 0.3 }); }
    B.boite("uni", L.x0 + 4, L.x1 - 4, 5.5, 6.2, L.z0 + 5, L.z1 - 5, { couleur: hex("#F8FAFC") });
    B.boite("lumineux", L.x0 + 4, L.x1 - 4, 5.5, 5.75, L.z1 - 5.05, L.z1 - 4.95, { couleur: hex("#DC2626"), sansToit: true });
    ajouterEnseigne("STATION · CARBURANT", "#B91C1C", "#FFFFFF", (L.x0 + L.x1) / 2, 6.3, L.z1 - 4.9, 0, 10, 1);
    pieces.push({ ...L, couleur: "#DC2626" });
  }

  // -- mairie et banque : un batiment a colonnes, le distributeur
  {
    const L = V.lieu("banque");
    const x0 = L.x0 + 5; const x1 = L.x1 - 5; const z0 = L.z0 + 4; const z1 = L.z1 - 9;
    B.boite("facade", x0, x1, 0.12, 9.6, z0, z1, { uv: "facade", couleur: hex("#F5EFE0"), toit: "toit" });
    murs.push({ x0, x1, z0, z1 });
    for (let x = x0 + 1.5; x <= x1 - 1.5; x += 3.2) { B.boite("uni", x - 0.35, x + 0.35, 0.12, 8, z1 + 2, z1 + 2.7, { couleur: hex("#FFFFFF") }); obstacles.push({ forme: "cercle", x, z: z1 + 2.35, r: 0.4 }); }
    B.boite("uni", x0, x1, 8, 8.8, z1, z1 + 3, { couleur: hex("#FFFFFF") });
    ajouterEnseigne("MAIRIE DE SOLÉRA · BANQUE", "#1E3A8A", "#FDE68A", (x0 + x1) / 2, 8.85, z1 + 3.05, 0, 18, 1.2);
    // le distributeur
    B.boite("uni", x1 + 1.5, x1 + 2.6, 0.12, 2.1, z1 + 4, z1 + 4.8, { couleur: hex("#0F766E") });
    murs.push({ x0: x1 + 1.5, x1: x1 + 2.6, z0: z1 + 4, z1: z1 + 4.8 });
    interactifs.push({ x: x1 + 2.05, z: z1 + 5.6, l: 1.2, h: 2, p: 1, libelle: "🏧 Banque : mon argent, envoyer de l’argent", action: "banque", portee: 2 });
    interactifs.push({ x: (x0 + x1) / 2, z: z1 + 4.2, l: 4, h: 2, p: 1.6, libelle: "🔫 Braquer la banque (très risqué : la police arrive !)", action: "braquer", arg: { cible: "banque" }, portee: 3 });
    // les autres cibles (voir lib/jeux/braquages.js) : un point de braquage a l'interieur de chaque lieu, pres de l'entree
    for (const k of BR.ORDRE_BRAQUAGES) {
      const b = BR.BRAQUAGES[k];
      if (k === "banque") continue;
      const E = V.lieu(b.lieu).entree;
      interactifs.push({ x: E.x + 3.5, z: E.z - 3, l: 2.6, h: 2, p: 2.4, libelle: `${b.emoji} Braquer : ${b.nom} (la police arrive !)`, action: "braquer", arg: { cible: k }, portee: 3.2 });
    }
    pieces.push({ ...L, couleur: "#1E3A8A" });
  }

  // -- le Palais des sports : une grande salle au toit arrondi, un parquet, des gradins, deux paniers
  {
    const L = V.lieu("palais-sports");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 4; const z1 = L.z1 - 6;
    const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
    salle(x0, x1, z0, z1, 8, [{ cote: "s", a: cx, l: 6 }], { couleur: hex("#E2E8F0"), toit: null });
    B.sol("uni", x0 + 0.2, x1 - 0.2, z0 + 0.2, z1 - 0.2, 0.15, 2, hex("#C98A4B"));
    // le terrain : le meme que le basket de la villa (lib/jeux/basket.js, TERRAIN_VILLE : 15 x 14 m, paniers a 3,05 m), au centre du parquet
    const TB = { x: BASKET_VILLE.x - OX, z: BASKET_VILLE.z - OZ, l: BASKET_VILLE.largeur, p: BASKET_VILLE.profondeur };
    const ligne = (a0, a1, b0, b1) => B.sol("marquage", a0, a1, b0, b1, 0.17, 1, blanc);
    const w = 0.05;
    const xa = TB.x - TB.l / 2; const xb = TB.x + TB.l / 2; const za = TB.z - TB.p / 2; const zb = TB.z + TB.p / 2;
    ligne(xa, xb, za, za + 2 * w); ligne(xa, xb, zb - 2 * w, zb); ligne(xa, xa + 2 * w, za, zb); ligne(xb - 2 * w, xb, za, zb);
    ligne(xa, xb, TB.z - w, TB.z + w);                                           // ligne mediane
    for (const [z0, z1, sens] of [[za, za + 5.8, 1], [zb - 5.8, zb, -1]]) {      // les raquettes (4,9 x 5,8 m)
      ligne(TB.x - 2.45, TB.x + 2.45, sens > 0 ? z1 - w : z0, sens > 0 ? z1 + w : z0 + w);
      ligne(TB.x - 2.45 - w, TB.x - 2.45 + w, z0, z1); ligne(TB.x + 2.45 - w, TB.x + 2.45 + w, z0, z1);
    }
    const matLigne = new MeshBasicMaterial({ color: "#F4F4F4", transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide });
    const arc = (cx, cz, r, debut, longueur) => {
      const m = new Mesh(new RingGeometry(r - w, r + w, 48, 1, debut, longueur), matLigne);
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx, 0.172, cz);
      racine.add(m);
    };
    arc(TB.x, TB.z, 1.0, 0, Math.PI * 2);                                         // le rond central
    // les paniers : mat derriere la planche, planche (1,80 x 1,05 m, bas a 2,375 m), arceau de 23 cm de rayon a 3,05 m, filet
    const matFiletB = new MeshBasicMaterial({ color: "#F8FAFC", transparent: true, opacity: 0.7, side: DoubleSide, wireframe: true });
    for (const pn of PANIERS_VILLE) {
      const lx = pn.x - OX; const lz = pn.z - OZ;
      const ux = Math.sin(pn.rot); const uz = Math.cos(pn.rot);           // vers le terrain
      const cxA = lx + ux * 0.1; const czA = lz + uz * 0.1;                    // le centre de l'arceau
      // la trois points : 5,50 m autour de l'arceau, du cote du terrain
      arc(cxA, czA, 5.5, uz > 0 ? Math.PI : 0, Math.PI);
      arc(cxA, czA + uz * 4.1, 1.2, 0, Math.PI * 2);                          // le cercle des lancers francs
      // planche : face a 12,5 cm derriere la position du panier
      const zp = lz - uz * 0.125;
      B.boite("verre", lx - 0.9, lx + 0.9, 2.375, 3.425, Math.min(zp, zp - uz * 0.04) - 0.0, Math.max(zp, zp - uz * 0.04), { decor: true, sansToit: true });
      B.boite("uni", lx - 0.3, lx + 0.3, 2.6, 3.0, zp - uz * 0.04 - 0.01, zp - uz * 0.04 + 0.01, { couleur: hex("#EF4444"), decor: true, sansToit: true });   // le cadre rouge
      // le mat : un pied lourd derriere, un bras jusqu'a la planche
      const zm = lz - uz * 1.4;
      B.boite("metal", lx - 0.1, lx + 0.1, 0.15, 3.35, zm - 0.1, zm + 0.1, { couleur: hex("#475569"), decor: true });
      B.boite("metal", lx - 0.05, lx + 0.05, 3.15, 3.25, Math.min(zm, zp), Math.max(zm, zp), { couleur: hex("#475569"), decor: true });
      B.boite("uni", lx - 0.4, lx + 0.4, 0.15, 0.75, zm - 0.4 * 1 - 0.1, zm + 0.4 + 0.1, { couleur: hex("#EF4444"), decor: true });                      // la mousse du pied
      obstacles.push({ forme: "cercle", x: lx, z: zm, r: 0.35, h: 3.4 });
      // arceau et filet
      const tore = new Mesh(new TorusGeometry(R_ARCEAU, 0.015, 8, 28), new MeshStandardMaterial({ color: "#F97316", roughness: 0.4, metalness: 0.5 }));
      tore.rotation.x = Math.PI / 2;
      tore.position.set(cxA, pn.hauteur, czA);
      racine.add(tore);
      B.boite("metal", lx - 0.04, lx + 0.04, pn.hauteur - 0.02, pn.hauteur + 0.02, Math.min(zp, czA - uz * R_ARCEAU), Math.max(zp, czA - uz * R_ARCEAU), { couleur: hex("#F97316"), decor: true, sansToit: true });   // la patte qui relie l'arceau
      const filetB = new Mesh(new CylinderGeometry(R_ARCEAU, R_ARCEAU * 0.62, 0.4, 14, 3, true), matFiletB);
      filetB.position.set(cxA, pn.hauteur - 0.2, czA);
      racine.add(filetB);
    }
    // les gradins au nord (4 rangs) et un tableau d'affichage
    for (let k = 0; k < 4; k++) { B.boite("uni", x0 + 2, x1 - 2, 0.15, 0.5 + k * 0.45, z0 + 0.6 + k * 0.7, z0 + 1.3 + k * 0.7, { couleur: hex(k % 2 ? "#0EA5E9" : "#E2E8F0"), decor: true }); }
    murs.push({ x0: x0 + 2, x1: x1 - 2, z0: z0 + 0.4, z1: z0 + 3.2 });
    B.boite("lumineux", cx - 3, cx + 3, 5.2, 6.4, z0 + 0.4, z0 + 0.6, { couleur: hex("#111827"), decor: true });
    const voute = new Mesh(new CylinderGeometry((z1 - z0) / 2, (z1 - z0) / 2, x1 - x0, 24, 1, false, 0, Math.PI), materiaux.metal);
    voute.rotation.z = Math.PI / 2;
    voute.position.set(cx, 8, cz);
    voute.scale.set(1, 1, 0.35);
    racine.add(voute);
    ajouterEnseigne("PALAIS DES SPORTS", "#0C4A6E", "#FFFFFF", cx, 6.5, z1 + 0.06, 0, 18, 1.8);
    interactifs.push({ x: cx, z: z1 - 4, l: 3, h: 2, p: 3, libelle: "🏋️ Séance de sport (1 500 F) : énergie, forme, plaisir", action: "service", arg: { service: "sport" }, portee: 4 });
    interactifs.push({ x: BASKET_VILLE.x - OX, z: BASKET_VILLE.z - OZ + 3.5, l: 3, h: 2, p: 2, libelle: "🏀 Concours de basket (60 secondes, seul)", action: "basketVille", portee: 3.5 });
    pieces.push({ ...L, couleur: "#0EA5E9" });
  }

  // -- la Piscine d'Etat : un bassin de 25 m, 6 couloirs, des plots, des gradins
  {
    const L = V.lieu("piscine");
    const Bq = V.BASSIN;
    // la dalle autour du bassin (pas dessus : sinon elle cacherait l'eau)
    for (const [a, b, c, d] of [[L.x0 + 2, Bq.x0, L.z0 + 2, L.z1 - 2], [Bq.x1, L.x1 - 2, L.z0 + 2, L.z1 - 2], [Bq.x0, Bq.x1, L.z0 + 2, Bq.z0], [Bq.x0, Bq.x1, Bq.z1, L.z1 - 2]]) B.sol("uni", a, b, c, d, 0.13, 2, hex("#E7E5E4"));
    // les parois du bassin (le fond et l'eau sont dessines a part)
    B.quad("carrelage", [Bq.x0, -1.9, Bq.z1], [Bq.x1, -1.9, Bq.z1], [Bq.x1, -1.9, Bq.z0], [Bq.x0, -1.9, Bq.z0], [0, 0, 6, 0, 6, 4, 0, 4]);
    for (const [a, b, c, d] of [
      [[Bq.x0, -1.9, Bq.z0], [Bq.x1, -1.9, Bq.z0], [Bq.x1, 0.13, Bq.z0], [Bq.x0, 0.13, Bq.z0]],
      [[Bq.x1, -1.9, Bq.z1], [Bq.x0, -1.9, Bq.z1], [Bq.x0, 0.13, Bq.z1], [Bq.x1, 0.13, Bq.z1]],
      [[Bq.x1, -1.9, Bq.z0], [Bq.x1, -1.9, Bq.z1], [Bq.x1, 0.13, Bq.z1], [Bq.x1, 0.13, Bq.z0]],
      [[Bq.x0, -1.9, Bq.z1], [Bq.x0, -1.9, Bq.z0], [Bq.x0, 0.13, Bq.z0], [Bq.x0, 0.13, Bq.z1]],
    ]) B.quad("carrelage", a, b, c, d, [0, 0, 6, 0, 6, 1, 0, 1]);
    // les lignes d'eau (bouees rouges et blanches) et les plots de depart
    for (let i = 1; i < Bq.couloirs; i++) {
      const z = Bq.z0 + (i * (Bq.z1 - Bq.z0)) / Bq.couloirs;
      for (let x = Bq.x0; x < Bq.x1; x += 0.5) B.boite("uni", x, x + 0.4, -0.12, 0.02, z - 0.07, z + 0.07, { couleur: hex(Math.floor(x * 2) % 4 < 2 ? "#DC2626" : "#F8FAFC") });
    }
    for (let i = 0; i < Bq.couloirs; i++) {
      const z = V.couloirZ(i);
      B.boite("uni", Bq.x0 - 0.9, Bq.x0 - 0.1, 0.13, 0.75, z - 0.3, z + 0.3, { couleur: hex("#F8FAFC") });
      obstacles.push({ forme: "rect", x: Bq.x0 - 0.5, z, rot: 0, l: 0.8, p: 0.6 });
    }
    // les gradins, au nord
    for (let k = 0; k < 4; k++) B.boite("uni", Bq.x0, Bq.x1, 0.13, 0.5 + k * 0.45, L.z0 + 3 + k * 0.9, L.z0 + 3.9 + k * 0.9, { couleur: hex(k % 2 ? "#0EA5E9" : "#E2E8F0") });
    murs.push({ x0: Bq.x0, x1: Bq.x1, z0: L.z0 + 3, z1: L.z0 + 6.6 });
    ajouterEnseigne("PISCINE D’ÉTAT", "#075985", "#FFFFFF", (Bq.x0 + Bq.x1) / 2, 2.6, L.z0 + 6.7, 0, 12, 1.2);
    interactifs.push({ x: Bq.x0 - 1.6, z: (Bq.z0 + Bq.z1) / 2, l: 1.4, h: 1.5, p: 4, libelle: "🏊 Course de natation (50 m)", action: "natation", portee: 3 });
    pieces.push({ ...L, couleur: "#0EA5E9" });
  }

  // -- le Palais de la culture : une salle de spectacle (scene, rideau, fauteuils) sous des toits obliques
  {
    const L = V.lieu("culture");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 4; const z1 = L.z1 - 8;
    const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
    salle(x0, x1, z0, z1, 7, [{ cote: "s", a: cx, l: 5 }], { couleur: hex("#F1E3C8") });
    B.sol("uni", x0 + 0.2, x1 - 0.2, z0 + 0.2, z1 - 0.2, 0.15, 2, hex("#7F1D1D"));
    B.boite("uni", x0 + 1, x1 - 1, 0.15, 1.0, z0 + 0.6, z0 + 5, { couleur: hex("#5B3A1E"), decor: true });
    murs.push({ x0: x0 + 1, x1: x1 - 1, z0: z0 + 0.4, z1: z0 + 5 });
    B.boite("uni", x0 + 1, x1 - 1, 1.0, 6, z0 + 0.35, z0 + 0.6, { couleur: hex("#B91C1C"), decor: true });
    for (let k = 0; k < 4; k++) B.boite("lumineux", x0 + 3 + k * ((x1 - x0 - 6) / 3), x0 + 3.5 + k * ((x1 - x0 - 6) / 3), 5.6, 5.9, z0 + 4, z0 + 4.5, { couleur: hex("#FDE68A"), decor: true });
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
      const x = x0 + 3 + c * ((x1 - x0 - 6) / 5);
      const z = z0 + 8 + r * 2.2;
      B.boite("uni", x - 0.4, x + 0.4, 0.15, 0.5, z - 0.4, z + 0.4, { couleur: hex("#1E3A8A"), decor: true });
      B.boite("uni", x - 0.4, x + 0.4, 0.5, 1.0, z + 0.3, z + 0.4, { couleur: hex("#1E3A8A"), decor: true });
      obstacles.push({ forme: "cercle", x, z, r: 0.4 });
    }
    for (let k = 0; k < 4; k++) {
      const x = x0 + 2 + k * 7.5;
      const toit = new Mesh(new ConeGeometry(4.2, 6, 4), materiaux.uni);
      toit.geometry = toit.geometry.toNonIndexed();
      const n = toit.geometry.getAttribute("position").count;
      toit.geometry.setAttribute("color", new BufferAttribute(new Float32Array(n * 3).map((_, i) => hex("#B45309")[i % 3]), 3));
      toit.position.set(x + 2, 10, cz);
      toit.rotation.y = Math.PI / 4;
      racine.add(toit);
    }
    ajouterEnseigne("PALAIS DE LA CULTURE", "#78350F", "#FEF3C7", cx, 5, z1 + 0.06, 0, 16, 1.4);
    interactifs.push({ x: cx, z: z1 - 4, l: 3, h: 2, p: 3, libelle: "🎭 Voir un spectacle (2 000 F)", action: "service", arg: { service: "spectacle" }, portee: 4 });
    pieces.push({ ...L, couleur: "#B45309" });
  }

  // -- le terrain du quartier (foot) : de l'herbe pelee, deux cages, un grillage. Le meme terrain que le mini-foot de la villa
  // (lib/jeux/ballon.js, TERRAIN_VILLE : 21,2 x 12,2 m, buts de 3 m sur 1,60 m) : le ballon partage rebondit sur le grillage,
  // heurte les poteaux et la barre, et finit dans les filets.
  {
    const L = V.lieu("stade");
    const F = { x0: FOOT_VILLE.x0 - OX, x1: FOOT_VILLE.x1 - OX, z0: FOOT_VILLE.z0 - OZ, z1: FOOT_VILLE.z1 - OZ, zc: FOOT_VILLE.zc - OZ, demi: FOOT_VILLE.but / 2, barre: FOOT_VILLE.barre };
    const Y = 0.13;                                   // le gazon
    B.sol("herbe", L.x0 + 3, L.x1 - 3, L.z0 + 3, L.z1 - 3, Y, 6);
    // les lignes : touche, ligne de but, ligne mediane, surfaces
    const tr = (a0, a1, b0, b1) => B.sol("marquage", a0, a1, b0, b1, Y + 0.012, 1, blanc);
    const e = 0.06;
    tr(F.x0, F.x1, F.z0, F.z0 + 2 * e); tr(F.x0, F.x1, F.z1 - 2 * e, F.z1);
    tr(F.x0, F.x0 + 2 * e, F.z0, F.z1); tr(F.x1 - 2 * e, F.x1, F.z0, F.z1);
    const xm = (F.x0 + F.x1) / 2;
    tr(xm - e, xm + e, F.z0, F.z1);
    for (const [xa, sens] of [[F.x0, 1], [F.x1, -1]]) {
      const xb = xa + sens * 3.2;
      tr(Math.min(xa, xb), Math.max(xa, xb), F.zc - 3 - e, F.zc - 3 + e); tr(Math.min(xa, xb), Math.max(xa, xb), F.zc + 3 - e, F.zc + 3 + e);
      tr(xb - e, xb + e, F.zc - 3, F.zc + 3);
    }
    const rond = new Mesh(new RingGeometry(1.75, 1.85, 40), new MeshBasicMaterial({ color: "#F4F4F4", transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    rond.rotation.x = -Math.PI / 2;
    rond.position.set(xm, Y + 0.014, F.zc);
    racine.add(rond);
    // le filet : un quadrillage clair, transparent
    const matFilet = new MeshBasicMaterial({ map: toile(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64); }), transparent: true, side: DoubleSide, depthWrite: false, opacity: 0.8 });
    const filet = (x, y, z, w, hh, rotY, rotX = 0, maille = 0.14) => {
      const g = new PlaneGeometry(w, hh);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / maille, uv.getY(k) * hh / maille);
      const mesh = new Mesh(g, matFilet);
      mesh.rotation.set(rotX, rotY, 0, "YXZ");
      mesh.position.set(x, y, z);
      racine.add(mesh);
    };
    // les buts : poteaux et barre blancs (de la taille de la physique), filets derriere
    for (const [xa, sens] of [[F.x0, -1], [F.x1, 1]]) {
      const prof = 1.0;
      const xf = xa + sens * prof;
      for (const dz of [-F.demi, F.demi]) B.boite("uni", xa - 0.06, xa + 0.06, Y, Y + F.barre + 0.06, F.zc + dz - 0.06, F.zc + dz + 0.06, { couleur: hex("#F8FAFC"), decor: true });
      B.boite("uni", xa - 0.06, xa + 0.06, Y + F.barre - 0.06, Y + F.barre + 0.06, F.zc - F.demi, F.zc + F.demi, { couleur: hex("#F8FAFC"), decor: true });
      // l'armature arriere : deux montants et une barre au fond
      for (const dz of [-F.demi, F.demi]) B.boite("uni", xf - 0.03, xf + 0.03, Y, Y + 0.9, F.zc + dz - 0.03, F.zc + dz + 0.03, { couleur: hex("#CBD5E1"), decor: true });
      B.boite("uni", xf - 0.03, xf + 0.03, Y + 0.87, Y + 0.93, F.zc - F.demi, F.zc + F.demi, { couleur: hex("#CBD5E1"), decor: true });
      filet(xf, Y + 0.45, F.zc, 2 * F.demi, 0.9, Math.PI / 2);                                                         // le fond
      for (const dz of [-F.demi, F.demi]) filet((xa + xf) / 2, Y + F.barre / 2, F.zc + dz, prof, F.barre, 0);          // les cotes
      filet((xa + xf) / 2, Y + F.barre, F.zc, prof, 2 * F.demi, Math.PI / 2, -Math.PI / 2);                            // le dessus
      // on ne marche pas dans les filets : la cage est pleine pour les joueurs, les deux poteaux aussi
      murs.push({ x0: sens < 0 ? xf - 0.05 : xa, x1: sens < 0 ? xa : xf + 0.05, z0: F.zc - F.demi - 0.1, z1: F.zc + F.demi + 0.1 });
      for (const dz of [-F.demi, F.demi]) obstacles.push({ forme: "cercle", x: xa, z: F.zc + dz, r: 0.12, h: F.barre + 0.1 });
    }
    // le grillage : 2,6 m de haut tout autour, poteaux metalliques, une entree ouverte au milieu de chaque grand cote
    const HG = 2.6;
    const epais = 0.08;
    const entree = 1.3;                                // demi-largeur du passage
    const dx0 = F.x0 - 0.12; const dx1 = F.x1 + 0.12; const dz0 = F.z0 - 0.15; const dz1 = F.z1 + 0.15;
    // fond (derriere les buts) : des deux cotes de la cage seulement
    for (const xa of [dx0, dx1]) {
      for (const [a, b] of [[dz0, F.zc - F.demi - 0.1], [F.zc + F.demi + 0.1, dz1]]) {
        murs.push({ x0: xa - epais, x1: xa + epais, z0: a, z1: b });
        filet(xa, Y + HG / 2, (a + b) / 2, b - a, HG, Math.PI / 2, 0, 0.2);
      }
    }
    // grands cotes : de chaque cote de l'entree
    for (const zz of [dz0, dz1]) {
      for (const [a, b] of [[dx0, xm - entree], [xm + entree, dx1]]) {
        murs.push({ x0: a, x1: b, z0: zz - epais, z1: zz + epais });
        filet((a + b) / 2, Y + HG / 2, zz, b - a, HG, 0, 0, 0.2);
      }
    }
    // les poteaux du grillage
    const poteau = (x, z) => B.boite("metal", x - 0.05, x + 0.05, Y, Y + HG + 0.1, z - 0.05, z + 0.05, { couleur: hex("#64748B"), decor: true });
    for (const zz of [dz0, dz1]) for (let x = dx0; x <= dx1 + 0.01; x += 2.65) poteau(x, zz);
    for (const zz of [dz0, dz1]) { poteau(xm - entree, zz); poteau(xm + entree, zz); }
    for (const xx of [dx0, dx1]) for (const z of [dz0, F.zc - F.demi - 0.1, F.zc + F.demi + 0.1, dz1]) poteau(xx, z);
    // des bancs de touche
    for (const zz of [dz0 - 1.2, dz1 + 1.2]) { B.boite("uni", xm - 2, xm + 2, 0.12, 0.5, zz - 0.25, zz + 0.25, { couleur: hex("#92400E"), decor: true }); obstacles.push({ forme: "rect", x: xm, z: zz, rot: 0, l: 4, p: 0.5, h: 0.5 }); }
    interactifs.push({ x: xm, z: L.z1 - 2.5, l: 2, h: 1.5, p: 2, libelle: "⚽ Jouer un match de foot de quartier (équipes, gardien, tirs)", action: "service", arg: { service: "foot" }, portee: 3 });
    pieces.push({ ...L, couleur: "#16A34A" });
  }

  // -- le CHU de Soléra
  {
    const L = V.lieu("chu");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 9; const z1 = L.z1 - 4;
    B.boite("facade", x0, x1, 0.12, 16, z0, z1, { uv: "facade", couleur: hex("#F8FAFC"), toit: "toit" });
    murs.push({ x0, x1, z0, z1 });
    ajouterEnseigne("CHU DE SOLÉRA", "#FFFFFF", "#DC2626", (x0 + x1) / 2, 13, z0 - 0.06, Math.PI, 16, 1.6);
    ajouterEnseigne("✚", "#DC2626", "#FFFFFF", x0 + 3, 9, z0 - 0.07, Math.PI, 2.4, 2.4, { l: 256, hh: 256 });
    interactifs.push({ x: (x0 + x1) / 2, z: z0 - 2, l: 4, h: 2.5, p: 1.5, libelle: "🏥 Se faire soigner · 3 000 F (lit, soignante, énergie au maximum)", action: "soigner", portee: 3 });
    pieces.push({ ...L, couleur: "#DC2626" });
  }

  // -- l'Institut Horizon, Km 4 du boulevard des Alizés : le grand batiment, le hall traversant, l'amphi, la bibliotheque,
  // la cour avec le drapeau
  {
    const E = V.INSTITUT;
    const b = E.batiment;
    // les etages (R+3) au-dessus de tout le batiment
    B.boite("facade", b.x0, b.x1, 4, 16.8, b.z0, b.z1, { uv: "facade", couleur: hex("#E8F1FB"), toit: "toit" });
    // le rez-de-chaussee : la bibliotheque (nord), le hall (milieu), l'amphi (sud), avec leurs portes sur la cour
    B.sol("uni", b.x0, b.x1, b.z0, b.z1, 0.14, 2, hex("#D6D3D1"));
    salle(b.x0, b.x1, E.biblio.z0, E.biblio.z1, 4, [{ cote: "o", a: (E.biblio.z0 + E.biblio.z1) / 2, l: 3 }, { cote: "s", a: (b.x0 + E.hall.x1) / 2, l: 3 }], { couleur: hex("#DCE7F3"), toit: null });
    salle(b.x0, b.x1, E.amphi.z0, E.amphi.z1, 4, [{ cote: "o", a: (E.amphi.z0 + E.amphi.z1) / 2, l: 3 }, { cote: "n", a: (b.x0 + E.hall.x1) / 2, l: 3 }], { couleur: hex("#DCE7F3"), toit: null });
    // le hall : deux murs de cote pleins (bureaux au-dela), ouvert sur la cour
    murs.push({ x0: E.hall.x1, x1: b.x1, z0: E.biblio.z1, z1: E.amphi.z0 });
    B.boite("uni", E.hall.x1, b.x1, 0.14, 4, E.biblio.z1, E.amphi.z0, { couleur: hex("#DCE7F3"), sansToit: true });
    // le reste du rez-de-chaussee (bureaux fermes) au nord et au sud
    for (const [z0, z1] of [[b.z0, E.biblio.z0], [E.amphi.z1, b.z1]]) {
      if (z1 - z0 < 1) continue;
      B.boite("uni", b.x0, b.x1, 0.14, 4, z0, z1, { couleur: hex("#DCE7F3"), sansToit: true });
      murs.push({ x0: b.x0, x1: b.x1, z0, z1 });
    }
    // l'amphi : des gradins et un grand ecran
    for (let k = 0; k < 6; k++) {
      const x = b.x0 + 6 + k * 2.6;
      B.boite("uni", x, x + 1.6, 0.14, 0.5 + k * 0.12, E.amphi.z0 + 3, E.amphi.z1 - 3, { couleur: hex("#1E40AF") });
      murs.push({ x0: x, x1: x + 1.6, z0: E.amphi.z0 + 3, z1: E.amphi.z1 - 3 });
    }
    B.boite("lumineux", b.x1 - 0.4, b.x1 - 0.25, 1.2, 3.6, E.amphi.z0 + 5, E.amphi.z1 - 5, { couleur: hex("#E0F2FE"), sansToit: true });
    interactifs.push({ x: b.x0 + 3.5, z: (E.amphi.z0 + E.amphi.z1) / 2, l: 2, h: 2, p: 6, libelle: "🧮 Concours de maths (amphi A)", action: "maths", portee: 3.2 });
    // la bibliotheque : des rayons de livres et des tables
    for (let k = 0; k < 4; k++) {
      const x = b.x0 + 10 + k * 3.4;
      B.boite("uni", x, x + 0.6, 0.14, 2.3, E.biblio.z0 + 2, E.biblio.z0 + 12, { couleur: hex("#7C4A1E") });
      for (let n = 0; n < 4; n++) B.boite("uni", x - 0.02, x + 0.62, 0.4 + n * 0.5, 0.75 + n * 0.5, E.biblio.z0 + 2.2, E.biblio.z0 + 11.8, { couleur: hex(["#1D4ED8", "#B91C1C", "#047857", "#CA8A04"][(k + n) % 4]) });
      murs.push({ x0: x, x1: x + 0.6, z0: E.biblio.z0 + 2, z1: E.biblio.z0 + 12 });
    }
    for (let k = 0; k < 3; k++) {
      const x = b.x0 + 6 + k * 5;
      B.boite("uni", x - 1.1, x + 1.1, 0.8, 0.88, E.biblio.z1 - 9, E.biblio.z1 - 6, { couleur: hex("#A16207") });
      murs.push({ x0: x - 1.1, x1: x + 1.1, z0: E.biblio.z1 - 9, z1: E.biblio.z1 - 6 });
      interactifs.push({ x, z: E.biblio.z1 - 5, l: 2, h: 1.2, p: 1, libelle: "📚 Réviser (questions des cours, gagner de l’argent)", action: "biblio", portee: 2.2 });
    }
    // le tableau de la guerre des clans, dans le hall
    B.boite("lumineux", E.hall.x1 - 0.16, E.hall.x1 - 0.02, 1.0, 3.2, E.hall.z0 + 2, E.hall.z1 - 2, { couleur: hex("#0F172A"), sansToit: true });
    interactifs.push({ x: E.hall.x1 - 1.5, z: (E.hall.z0 + E.hall.z1) / 2, l: 1.5, h: 2, p: 6, libelle: "🏆 Guerre des clans (Colibris, Hirondelles, Faucons…)", action: "clans", portee: 2.6 });
    // le nom sur la facade et sur le boulevard
    ajouterEnseigne("Institut Horizon", "#0B3B8C", "#FFFFFF", b.x0 - 0.07, 12.5, (b.z0 + b.z1) / 2, -Math.PI / 2, 16, 3.2);
    ajouterEnseigne("ÉCOLE SUPÉRIEURE AFRICAINE DES TIC", "#F97316", "#FFFFFF", b.x0 - 0.07, 9.6, (b.z0 + b.z1) / 2, -Math.PI / 2, 26, 1.6);
    ajouterEnseigne("AMPHI A · CONCOURS DE MATHS", "#1E3A8A", "#FFFFFF", b.x0 - 0.17, 3.2, (E.amphi.z0 + E.amphi.z1) / 2, -Math.PI / 2, 9, 0.7);
    ajouterEnseigne("BIBLIOTHÈQUE", "#1E3A8A", "#FFFFFF", b.x0 - 0.17, 3.2, (E.biblio.z0 + E.biblio.z1) / 2, -Math.PI / 2, 6, 0.7);
    // la cour : le mat et le drapeau de Soléra, des bancs, des arbres
    const xm = E.cour.x0 + 5;
    const zm = (E.cour.z0 + E.cour.z1) / 2;
    B.boite("metal", xm - 0.07, xm + 0.07, 0.12, 9, zm - 0.07, zm + 0.07, { couleur: hex("#E5E7EB") });
    obstacles.push({ forme: "cercle", x: xm, z: zm, r: 0.2 });
    drapeau = new Group();
    ["#F77F00", "#FFFFFF", "#009E60"].forEach((c, k) => {
      const bande = new Mesh(new PlaneGeometry(0.9, 1.2), new MeshStandardMaterial({ color: c, side: DoubleSide, roughness: 0.8 }));
      bande.position.set(0, 0, 0.45 + k * 0.9);
      bande.rotation.y = Math.PI / 2;
      drapeau.add(bande);
    });
    drapeau.position.set(xm, 8.3, zm);
    racine.add(drapeau);
    for (const z of [E.cour.z0 + 12, E.cour.z0 + 30, E.cour.z1 - 30, E.cour.z1 - 12]) arbres.push({ x: E.cour.x0 + 6, z, s: 1.1 }), obstacles.push({ forme: "cercle", x: E.cour.x0 + 6, z, r: 0.35 });
    pieces.push({ x0: E.biblio.x0, x1: E.biblio.x1, z0: E.biblio.z0, z1: E.biblio.z1, id: "biblio", nom: "Institut Horizon · Bibliothèque", couleur: "#F97316" });
    pieces.push({ x0: E.amphi.x0, x1: E.amphi.x1, z0: E.amphi.z0, z1: E.amphi.z1, id: "amphi", nom: "Institut Horizon · Amphi A", couleur: "#F97316" });
    pieces.push({ ...V.lieu("esatic"), couleur: "#F97316" });
  }

  // -- l'hippodrome : la piste (velo), l'herbe au milieu, une tribune
  {
    const L = V.lieu("hippodrome");
    const Pv = V.PISTE_VELO;
    B.sol("herbe", L.x0 + 1, L.x1 - 1, L.z0 + 1, L.z1 - 1, 0.13, 6);
    // la piste : un ruban le long de l'axe
    const N = 160;
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const p = V.pointVelo(s);
      const q = V.pointVelo(s + 0.001);
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const n = Math.hypot(dx, dz) || 1;
      const nx = dz / n;
      const nz = -dx / n;
      const w = Pv.largeur / 2;
      pos.push(p.x + nx * w, 0.15, p.z + nz * w, p.x - nx * w, 0.15, p.z - nz * w);
      uv.push(0, s * 60, 1, s * 60);
      if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const piste = new Mesh(geo, materiaux.pisteRouge);
    piste.material.side = DoubleSide;
    piste.receiveShadow = true;
    racine.add(piste);
    // la ligne de depart (blanche) et la tribune au sud
    const d = V.pointVelo(0);
    B.sol("marquage", d.x - 0.3, d.x + 0.3, d.z - Pv.largeur / 2, d.z + Pv.largeur / 2, 0.17, 1, blanc);
    for (let k = 0; k < 4; k++) B.boite("uni", Pv.cx - 25, Pv.cx + 25, 0.13, 0.5 + k * 0.45, L.z1 - 9 + k * 0.9, L.z1 - 8.1 + k * 0.9, { couleur: hex(k % 2 ? "#F97316" : "#E5E7EB") });
    murs.push({ x0: Pv.cx - 25, x1: Pv.cx + 25, z0: L.z1 - 9, z1: L.z1 - 5.4 });
    ajouterEnseigne("HIPPODROME · PISTE CYCLABLE", "#14532D", "#FFFFFF", Pv.cx, 2.8, L.z1 - 9.1, Math.PI, 18, 1.2);
    interactifs.push({ x: d.x - 4, z: d.z + 5.5, l: 2, h: 2, p: 2, libelle: "🚴 Course de vélo (hippodrome)", action: "velo", portee: 3 });
    B.boite("uni", d.x - 4.6, d.x - 3.4, 0.13, 1.5, d.z + 5, d.z + 6, { couleur: hex("#F97316") });
    murs.push({ x0: d.x - 4.6, x1: d.x - 3.4, z0: d.z + 5, z1: d.z + 6 });
    pieces.push({ ...L, couleur: "#16A34A" });
  }

  // -- la gare lagunaire et le port
  {
    const L = V.lieu("gare-lagunaire");
    B.boite("tole", L.x0 + 2, L.x1 - 2, 3.5, 3.8, L.z0 + 6, L.z1 - 6, { couleur: hex("#0EA5E9") });
    for (const z of [L.z0 + 7, L.z1 - 7]) for (const x of [L.x0 + 3, L.x1 - 3]) { B.boite("metal", x - 0.12, x + 0.12, 0.12, 3.5, z - 0.12, z + 0.12, { couleur: hex("#64748B") }); obstacles.push({ forme: "cercle", x, z, r: 0.2 }); }
    // un ponton et un bateau-bus amarre
    B.boite("uni", 18, V.BORD_LAGUNE, -0.3, 0.1, 110, 120, { couleur: hex("#8B6B4A") });
    const bateau = new Mesh(new BoxGeometry(14, 2.2, 4.5), new MeshStandardMaterial({ color: "#F8FAFC", roughness: 0.5 }));
    bateau.position.set(12, -0.1, 126);
    racine.add(bateau);
    const cabine = new Mesh(new BoxGeometry(9, 1.6, 3.6), new MeshStandardMaterial({ color: "#0369A1", roughness: 0.5 }));
    cabine.position.set(12, 1.8, 126);
    racine.add(cabine);
    ajouterEnseigne("GARE LAGUNAIRE", "#0369A1", "#FFFFFF", (L.x0 + L.x1) / 2, 3.9, L.z1 - 5.9, 0, 10, 0.9);
    interactifs.push({ x: 24, z: 115, l: 3, h: 2, p: 3, libelle: "⛴️ Promenade en bateau-bus sur la lagune (1 000 F)", action: "service", arg: { service: "bateau" }, portee: 5 });
    pieces.push({ ...L, couleur: "#0EA5E9" });
    const Pt = V.lieu("port");
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 4; j++) {
        const x = Pt.x0 + 8 + i * 9;
        const z = Pt.z0 + 12 + j * 22;
        const n = 1 + Math.floor(r() * 3);
        for (let k = 0; k < n; k++) B.boite("tole", x - 1.25, x + 1.25, 0.12 + k * 2.6, 2.72 + k * 2.6, z - 6, z + 6, { couleur: hex(["#B91C1C", "#1D4ED8", "#047857", "#CA8A04", "#7C3AED", "#EA580C"][(i + j + k) % 6]) });
        murs.push({ x0: x - 1.25, x1: x + 1.25, z0: z - 6, z1: z + 6 });
      }
    }
    // deux grues de quai
    for (const z of [Pt.z0 + 30, Pt.z0 + 80]) {
      for (const dx of [0, 6]) for (const dz of [-3, 3]) { B.boite("metal", 35 + dx, 35.6 + dx, 0, 22, z + dz, z + dz + 0.6, { couleur: hex("#F59E0B") }); murs.push({ x0: 35 + dx, x1: 35.6 + dx, z0: z + dz, z1: z + dz + 0.6 }); }
      B.boite("metal", 10, 48, 22, 23.4, z - 3, z + 3.6, { couleur: hex("#F59E0B") });
    }
    pieces.push({ ...Pt, couleur: "#64748B" });
  }

  // -- le lotissement Libertia : les parcelles bornees (les maisons sont dessinees par maison.js)
  {
    const L = V.lieu("lotissement");
    for (const p of V.PARCELLES) {
      if (p.occupee) continue;       // (un restaurant occupe l'ilot : pas d'herbe ni de bornes au milieu des tables)
      B.sol("herbe", p.x0, p.x1, p.z0, p.z1, 0.13, 4);
      for (const [x, z] of [[p.x0, p.z0], [p.x1, p.z0], [p.x0, p.z1], [p.x1, p.z1]]) B.boite("uni", x - 0.1, x + 0.1, 0.13, 0.6, z - 0.1, z + 0.1, { couleur: hex("#F97316"), decor: true });
    }
    ajouterEnseigne("LOTISSEMENT LIBERTIA · CONSTRUIS TA MAISON", "#0B2545", "#FFD24A", L.x0 - 0.1, 3.2, 240, -Math.PI / 2, 14, 1.1);
    pieces.push({ ...L, couleur: "#F97316" });
    // les autres quartiers : chacun son panneau et son nom en haut de l'ecran ; la parcelle du president a sa grille doree
    for (const q of V.QUARTIERS.slice(1)) {
      const libres = q.ilots.filter(V.ilotLibre);          // (le panneau du quartier et son nom ne vont pas sur la facade d'un restaurant)
      const [x0, x1, z0, z1] = libres[0];
      ajouterEnseigne(`${q.icone} ${q.nom.toUpperCase()}`, "#0B2545", "#FFD24A", (x0 + x1) / 2, 3.4, z1 - 0.4, 0, 14, 1.1);
      for (const [a0, a1, b0, b1] of libres) pieces.push({ x0: a0, x1: a1, z0: b0, z1: b1, id: q.id, nom: q.nom, couleur: "#F97316" });
    }
    // la propriete du President, face a la lagune : un jardin clos de murets blancs a chaperon dore, un portail encadre de
    // deux piliers et de lanternes, une piscine a debordement en marbre (a l'ouest), une allee dallee jusqu'a la porte
    const py = V.parcelle("pyo");
    const E = { x0: 45.4, x1: 66.4, z0: 254, z1: 272 };
    for (const [a0, a1, b0, b1] of [[E.x0, py.x0, E.z0, E.z1], [py.x1, E.x1, E.z0, E.z1], [py.x0, py.x1, E.z0, py.z0], [py.x0, py.x1, py.z1, E.z1]]) B.sol("herbe", a0, a1, b0, b1, 0.135, 4, [0.92, 1, 0.9]);
    B.sol("trottoir", (py.x0 + py.x1) / 2 - 1.6, (py.x0 + py.x1) / 2 + 1.6, py.z1, E.z1, 0.145, 2, hex("#F3EBDD"));
    const porte = (py.x0 + py.x1) / 2;
    const muret = (x0, x1, z0, z1) => {
      B.boite("uni", x0, x1, 0.12, 0.95, z0, z1, { couleur: hex("#F8F5EE") });
      B.boite("uni", x0 - 0.06, x1 + 0.06, 0.95, 1.05, z0 - 0.06, z1 + 0.06, { couleur: hex("#D4A63A"), decor: true });
      murs.push({ x0, x1, z0, z1 });
    };
    muret(E.x0, E.x1, E.z0 - 0.2, E.z0);                                  // nord
    muret(E.x0, E.x0 + 0.2, E.z0, E.z1);                                  // ouest (cote boulevard de la lagune)
    muret(E.x1 - 0.2, E.x1, E.z0, E.z1);                                  // est
    muret(E.x0, porte - 2.2, E.z1, E.z1 + 0.2);                           // sud, de part et d'autre du portail
    muret(porte + 2.2, E.x1, E.z1, E.z1 + 0.2);
    for (const dx of [-2.5, 2.5]) {
      B.boite("uni", porte + dx - 0.3, porte + dx + 0.3, 0.12, 2.2, E.z1 - 0.2, E.z1 + 0.4, { couleur: hex("#F8F5EE") });
      B.boite("uni", porte + dx - 0.36, porte + dx + 0.36, 2.2, 2.32, E.z1 - 0.26, E.z1 + 0.46, { couleur: hex("#D4A63A"), decor: true });
      B.boite("lumineux", porte + dx - 0.16, porte + dx + 0.16, 2.32, 2.75, E.z1 - 0.06, E.z1 + 0.26, { couleur: hex("#FFE7A3"), decor: true });
      murs.push({ x0: porte + dx - 0.3, x1: porte + dx + 0.3, z0: E.z1 - 0.2, z1: E.z1 + 0.4 });
    }
    B.boite("uni", porte - 2.86, porte + 2.86, 2.32, 2.5, E.z1 + 0.02, E.z1 + 0.22, { couleur: hex("#D4A63A"), decor: true });   // l'arche
    ajouterEnseigne("VILLA DU PRÉSIDENT", "#0B2545", "#FFD24A", porte, 2.05, E.z1 + 0.24, 0, 4.2, 0.42);
    // la piscine (relevee, bord de marbre ; son eau est dessinee plus bas avec celle de la Piscine d'Etat)
    const PV = { x0: 46.2, x1: 50.4, z0: 256.6, z1: 269.4 };
    for (const [a0, a1, b0, b1] of [[PV.x0 - 0.35, PV.x1 + 0.35, PV.z0 - 0.35, PV.z0], [PV.x0 - 0.35, PV.x1 + 0.35, PV.z1, PV.z1 + 0.35], [PV.x0 - 0.35, PV.x0, PV.z0, PV.z1], [PV.x1, PV.x1 + 0.35, PV.z0, PV.z1]]) B.boite("uni", a0, a1, 0.12, 0.5, b0, b1, { couleur: hex("#F1EDE4") });
    B.sol("uni", PV.x0, PV.x1, PV.z0, PV.z1, 0.14, 2, hex("#2B8DB8"));                  // le fond (vu a travers l'eau)
    murs.push({ x0: PV.x0 - 0.35, x1: PV.x1 + 0.35, z0: PV.z0 - 0.35, z1: PV.z1 + 0.35 });
    bassinsVilla.push(PV);
    // des transats, des lanternes dans le jardin, un massif de fleurs
    for (const z of [258.5, 262, 265.5]) { B.boite("uni", py.x0 - 0.15, py.x0 + 0.05, 0.13, 0.42, z - 0.9, z + 0.9, { couleur: hex("#FFFFFF"), decor: true }); }
    for (const [x, z] of [[E.x0 + 1, E.z0 + 1], [E.x1 - 1, E.z0 + 1], [E.x0 + 1, E.z1 - 1], [E.x1 - 1, E.z1 - 1], [py.x1 + 1.6, py.z1 + 1.4]]) {
      B.boite("metal", x - 0.05, x + 0.05, 0.13, 1.5, z - 0.05, z + 0.05, { couleur: hex("#3F3F46"), decor: true });
      B.boite("lumineux", x - 0.15, x + 0.15, 1.5, 1.85, z - 0.15, z + 0.15, { couleur: hex("#FFE7A3"), decor: true });
    }
    B.boite("uni", py.x1 + 0.7, py.x1 + 2.5, 0.13, 0.3, py.z0 + 1, py.z1 - 1, { couleur: hex("#5B3A1E"), decor: true });
    for (let k = 0; k < 18; k++) {
      const fx = py.x1 + 0.95 + (k % 3) * 0.6; const fz = py.z0 + 1.4 + Math.floor(k / 3) * 1.8 + (k % 2) * 0.4;
      B.boite("uni", fx - 0.06, fx + 0.06, 0.3, 0.55, fz - 0.06, fz + 0.06, { couleur: hex("#2F6B2A"), decor: true });
      B.boite("uni", fx - 0.17, fx + 0.17, 0.55, 0.78, fz - 0.17, fz + 0.17, { couleur: hex(["#DC2626", "#F59E0B", "#EC4899", "#FDE047", "#F97316", "#A855F7"][k % 6]), decor: true });
    }
    pieces.push({ x0: E.x0, x1: E.x1, z0: E.z0, z1: E.z1, id: "pyo", nom: "Villa du Président", couleur: "#FFD24A" });
  }

  // -- le commissariat : un batiment de deux etages a fenetres, bande bleue et damier police, un auvent sur l'entree
  // (l'accueil : on postule et on lit les avis de recherche), le drapeau de Soléra, un parking de voitures de police
  {
    const L = V.lieu("commissariat");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 6; const z1 = L.z1 - 12;
    const cx = (x0 + x1) / 2;
    B.sol("uni", L.x0 + 2, L.x1 - 2, L.z0 + 2, z0, 0.13, 2, hex("#D6D3CD"));                 // le parvis
    B.boite("facade2", x0, x1, 0.12, 7.4, z0, z1, { uv: "facade", couleur: hex("#E9EEF6"), toit: "toit", ao: [0.82, 1.04] });
    murs.push({ x0, x1, z0, z1 });
    // le soubassement bleu nuit et le bandeau a damier bleu et blanc (comme sur les voitures)
    B.boite("uni", x0 - 0.06, x1 + 0.06, 0.12, 1.0, z0 - 0.06, z1 + 0.06, { couleur: hex("#1E3A8A"), decor: true, sansToit: true });
    for (let x = x0, k = 0; x < x1 - 0.01; x += 0.9, k++) {
      for (const [ligne, y] of [[0, 3.05], [1, 3.35]]) B.boite("uni", x, Math.min(x1, x + 0.9), y, y + 0.3, z0 - 0.08, z0 - 0.02, { couleur: hex((k + ligne) % 2 ? "#F8FAFC" : "#1D4ED8"), decor: true, sansToit: true });
    }
    // l'acrotere
    B.boite("uni", x0 - 0.15, x1 + 0.15, 7.4, 7.9, z0 - 0.15, z0 + 0.15, { couleur: hex("#CBD5E1"), decor: true });
    // l'entree : un auvent porte par deux poteaux, une porte vitree, un gyrophare au-dessus
    B.boite("uni", cx - 4.5, cx + 4.5, 3.0, 3.25, z0 - 3.4, z0, { couleur: hex("#F8FAFC"), decor: true });
    B.boite("lumineux", cx - 4.5, cx + 4.5, 2.96, 3.0, z0 - 3.4, z0 - 3.3, { couleur: hex("#93C5FD"), decor: true, sansToit: true });
    for (const dx of [-4.1, 4.1]) { B.boite("metal", cx + dx - 0.12, cx + dx + 0.12, 0.13, 3.0, z0 - 3.2, z0 - 2.96, { couleur: hex("#E5E7EB") }); obstacles.push({ forme: "cercle", x: cx + dx, z: z0 - 3.08, r: 0.22 }); }
    B.boite("metal", cx - 1.6, cx + 1.6, 0.13, 2.7, z0 - 0.1, z0 - 0.04, { couleur: hex("#1F2A44"), decor: true, sansToit: true });
    B.boite("lumineux", cx - 1.5, cx + 1.5, 0.3, 2.6, z0 - 0.12, z0 - 0.1, { couleur: hex("#BFDBFE"), decor: true, sansToit: true });
    B.boite("lumineux", cx - 0.5, cx, 3.25, 3.55, z0 - 1.9, z0 - 1.5, { couleur: hex("#2563EB"), decor: true });
    B.boite("lumineux", cx, cx + 0.5, 3.25, 3.55, z0 - 1.9, z0 - 1.5, { couleur: hex("#DC2626"), decor: true });
    ajouterEnseigne("COMMISSARIAT · POLICE", "#1E3A8A", "#FFFFFF", cx, 5.5, z0 - 0.08, Math.PI, 14, 1.3);
    interactifs.push({ x: cx, z: z0 - 1.7, l: 4, h: 2.4, p: 2.4, libelle: "👮 Commissariat : devenir policier, avis de recherche", action: "commissariat", portee: 3.2 });
    // des bancs et des jardinieres sur le parvis, le mat et le drapeau de Soléra
    for (const dx of [-9, 9]) { B.boite("uni", cx + dx - 1.4, cx + dx + 1.4, 0.13, 0.55, z0 - 2.2, z0 - 1.6, { couleur: hex("#475569") }); murs.push({ x0: cx + dx - 1.4, x1: cx + dx + 1.4, z0: z0 - 2.2, z1: z0 - 1.6 }); }
    for (const dx of [-6.2, 6.2]) { B.boite("uni", cx + dx - 0.8, cx + dx + 0.8, 0.13, 0.6, z0 - 1.2, z0 - 0.3, { couleur: hex("#9CA3AF") }); B.boite("uni", cx + dx - 0.7, cx + dx + 0.7, 0.6, 1.15, z0 - 1.1, z0 - 0.4, { couleur: hex("#3F7D3A"), decor: true }); murs.push({ x0: cx + dx - 0.8, x1: cx + dx + 0.8, z0: z0 - 1.2, z1: z0 - 0.3 }); }
    const xm = x0 + 1.2; const zm = L.z0 + 3;
    B.boite("metal", xm - 0.06, xm + 0.06, 0.13, 8, zm - 0.06, zm + 0.06, { couleur: hex("#E5E7EB") });
    obstacles.push({ forme: "cercle", x: xm, z: zm, r: 0.18 });
    ["#F77F00", "#FFFFFF", "#009E60"].forEach((c, k) => B.boite("uni", xm + 0.07 + k * 0.6, xm + 0.67 + k * 0.6, 6.9, 7.8, zm - 0.02, zm + 0.02, { couleur: hex(c), decor: true }));
    // le parking : des voitures de police (le decor ; les vraies sont celles des agents)
    B.sol("asphalte", L.x0 + 2, L.x1 - 2, L.z1 - 10, L.z1 - 1.5, 0.13, 8);
    for (let k = 0; k < 4; k++) {
      const vx = L.x0 + 8 + k * 6.5;
      voitures.push({ x: vx, z: L.z1 - 5.2, rot: 0, couleur: "#FFFFFF", modele: "police" });
      // le gyrophare (eteint) sur le toit
      B.boite("lumineux", vx - 0.45, vx - 0.03, 1.43, 1.57, L.z1 - 5.43, L.z1 - 5.17, { couleur: hex("#1D4ED8"), decor: true });
      B.boite("lumineux", vx + 0.03, vx + 0.45, 1.43, 1.57, L.z1 - 5.43, L.z1 - 5.17, { couleur: hex("#DC2626"), decor: true });
      obstacles.push({ forme: "rect", x: vx, z: L.z1 - 5.2, rot: 0, l: 1.9, p: 4.4 });
      B.sol("marquage", vx - 3.2, vx - 3.08, L.z1 - 8.5, L.z1 - 2, 0.15, 1, hex("#F8FAFC"));
    }
    pieces.push({ ...L, couleur: "#2563EB" });
  }

  // -- la maison d'arret : un mur d'enceinte, six cellules a barreaux au nord, une cour au sud
  {
    const L = V.lieu("prison");
    const P = V.PRISON;
    salle(P.x0, P.x1, P.z0, P.z1, 6, [], { couleur: hex("#A8A29E"), toit: null });
    // le chaperon du mur d'enceinte, une bande sombre a mi-hauteur (les traces de pluie), les barbeles (poteaux et fils)
    for (const [a0, a1, b0, b1] of [[P.x0 - 0.3, P.x1 + 0.3, P.z0 - 0.3, P.z0 + 0.3], [P.x0 - 0.3, P.x1 + 0.3, P.z1 - 0.3, P.z1 + 0.3], [P.x0 - 0.3, P.x0 + 0.3, P.z0, P.z1], [P.x1 - 0.3, P.x1 + 0.3, P.z0, P.z1]]) {
      B.boite("uni", a0, a1, 6, 6.18, b0, b1, { couleur: hex("#D6D3D1"), decor: true });
      B.boite("uni", a0 + 0.12, a1 - 0.12, 0.12, 0.9, b0 + 0.12, b1 - 0.12, { couleur: hex("#78716C"), decor: true, sansToit: true });
      const long = a1 - a0 > b1 - b0;
      const n = Math.floor((long ? a1 - a0 : b1 - b0) / 3);
      for (let k = 0; k <= n; k++) {
        const x = long ? a0 + 0.3 + k * ((a1 - a0 - 0.6) / n) : (a0 + a1) / 2;
        const z = long ? (b0 + b1) / 2 : b0 + k * ((b1 - b0) / n);
        B.boite("metal", x - 0.03, x + 0.03, 6.18, 6.95, z - 0.03, z + 0.03, { couleur: hex("#3F3F46"), decor: true });
      }
      for (const y of [6.45, 6.75]) B.boite("metal", long ? a0 : (a0 + a1) / 2 - 0.015, long ? a1 : (a0 + a1) / 2 + 0.015, y, y + 0.025, long ? (b0 + b1) / 2 - 0.015 : b0, long ? (b0 + b1) / 2 + 0.015 : b1, { couleur: hex("#52525B"), decor: true, sansToit: true });
    }
    B.sol("uni", P.x0 + 0.2, P.x1 - 0.2, P.z0 + 0.2, P.z1 - 0.2, 0.15, 2, hex("#6B7280"));
    // le toit du bloc des cellules (vu du dehors, c'est un batiment) et la cour en beton clair, terrain trace
    B.boite("toit", P.x0, P.x1, 3.45, 3.65, P.z0, P.z0 + 5.4, { couleur: hex("#9A948C"), decor: true });
    B.sol("asphalte", P.x0 + 1, P.x1 - 1, P.z0 + 7, P.z1 - 1, 0.16, 8);
    B.sol("marquage", P.x0 + 6, P.x0 + 14, P.z1 - 12, P.z1 - 11.9, 0.17, 1, hex("#F8FAFC"));
    B.sol("marquage", P.x0 + 6, P.x0 + 6.1, P.z1 - 12, P.z1 - 3, 0.17, 1, hex("#F8FAFC"));
    B.sol("marquage", P.x0 + 14, P.x0 + 14.1, P.z1 - 12, P.z1 - 3, 0.17, 1, hex("#F8FAFC"));
    for (const c of V.CELLULES) {
      // murs mitoyens, barreaux sur la face sud (la cour), un lit et des toilettes
      B.boite("uni", c.x0 - 0.1, c.x0 + 0.1, 0.15, 3.4, c.z0, c.z1, { couleur: hex("#9CA3AF"), decor: true });
      murs.push({ x0: c.x0 - 0.1, x1: c.x0 + 0.1, z0: c.z0, z1: c.z1 });
      // la grille de la cellule, avec sa porte ouverte en journee (on sort dans la cour, l'enceinte, elle, reste fermee)
      for (let b = 0; b <= 9; b++) if (b !== 4 && b !== 5) B.boite("metal", c.x0 + 0.1 + b * 0.38, c.x0 + 0.17 + b * 0.38, 0.15, 3.2, c.z1 - 0.06, c.z1 + 0.06, { couleur: hex("#1F2937"), decor: true });
      B.boite("metal", c.x0, c.x1 + 0.1, 3.1, 3.3, c.z1 - 0.08, c.z1 + 0.08, { couleur: hex("#1F2937"), decor: true });
      B.boite("metal", c.x0 + 2.4, c.x0 + 2.47, 0.15, 3.1, c.z1 + 0.1, c.z1 + 1.0, { couleur: hex("#1F2937"), decor: true });   // la porte entrouverte
      murs.push({ x0: c.x0, x1: c.x0 + 1.35, z0: c.z1 - 0.1, z1: c.z1 + 0.1 }, { x0: c.x0 + 2.35, x1: c.x1 + 0.1, z0: c.z1 - 0.1, z1: c.z1 + 0.1 });
      B.boite("uni", c.x0 + 0.3, c.x0 + 1.0, 0.15, 0.6, c.z0 + 0.3, c.z0 + 2.3, { couleur: hex("#475569"), decor: true });
      B.boite("uni", c.x1 - 0.7, c.x1 - 0.2, 0.15, 0.55, c.z0 + 0.3, c.z0 + 0.8, { couleur: hex("#E5E7EB"), decor: true });
      murs.push({ x0: c.x0 + 0.3, x1: c.x0 + 1.0, z0: c.z0 + 0.3, z1: c.z0 + 2.3 });
      interactifs.push({ x: c.cx + 0.4, z: c.cz + 0.6, l: 1.4, h: 1.5, p: 1.4, libelle: "💪 Faire des pompes (la peine raccourcit un peu)", action: "prisonActivite", arg: { type: "pompes" }, portee: 1.6, cellule: c.id });
    }
    // la cour : un panier, un banc, une table de lecture
    B.boite("metal", P.x0 + 10, P.x0 + 10.12, 0.15, 3.1, P.z1 - 8, P.z1 - 7.88, { couleur: hex("#6B7280"), decor: true });
    B.boite("uni", P.x0 + 9.4, P.x0 + 10.6, 3.0, 3.6, P.z1 - 7.9, P.z1 - 7.85, { couleur: hex("#F8FAFC"), decor: true });
    obstacles.push({ forme: "cercle", x: P.x0 + 10.06, z: P.z1 - 7.94, r: 0.3 });
    // la table de lecture (beton) et ses deux bancs, quelques livres poses dessus
    B.boite("uni", P.x1 - 7, P.x1 - 5, 0.15, 0.78, P.z1 - 6, P.z1 - 5, { couleur: hex("#A8A29E"), decor: true });
    for (const dz of [-0.85, 0.85]) B.boite("uni", P.x1 - 7, P.x1 - 5, 0.15, 0.45, P.z1 - 5.5 + dz - 0.2, P.z1 - 5.5 + dz + 0.2, { couleur: hex("#8A857E"), decor: true });
    for (const [dx, c] of [[0.3, "#B91C1C"], [0.75, "#1D4ED8"], [1.3, "#CA8A04"]]) B.boite("uni", P.x1 - 7 + dx, P.x1 - 7 + dx + 0.3, 0.78, 0.85, P.z1 - 5.7, P.z1 - 5.3, { couleur: hex(c), decor: true });
    murs.push({ x0: P.x1 - 7, x1: P.x1 - 5, z0: P.z1 - 6.6, z1: P.z1 - 4.4 });
    interactifs.push({ x: P.x0 + 10, z: P.z1 - 10, l: 3, h: 2, p: 3, libelle: "🏀 Tirer au panier dans la cour (la peine raccourcit un peu)", action: "prisonActivite", arg: { type: "sport" }, portee: 3.5 });
    interactifs.push({ x: P.x1 - 6, z: P.z1 - 7.5, l: 3, h: 1.4, p: 1.6, libelle: "📖 Lire à la table de la cour (la peine raccourcit un peu)", action: "prisonActivite", arg: { type: "lecture" }, portee: 2.6 });
    // des miradors aux coins : un fut de beton, une guerite vitree, un toit qui deborde, un projecteur
    for (const [x, z] of [[P.x0 - 1.5, P.z0 - 1.5], [P.x1 + 1.5, P.z0 - 1.5], [P.x0 - 1.5, P.z1 + 1.5], [P.x1 + 1.5, P.z1 + 1.5]]) {
      B.boite("uni", x - 0.8, x + 0.8, 0.13, 6.6, z - 0.8, z + 0.8, { couleur: hex("#8B857D") });
      B.boite("uni", x - 1.3, x + 1.3, 6.6, 6.85, z - 1.3, z + 1.3, { couleur: hex("#A8A29E"), decor: true });
      B.boite("uni", x - 1.25, x + 1.25, 6.85, 7.4, z - 1.25, z + 1.25, { couleur: hex("#D6D3D1"), decor: true });
      B.boite("metal", x - 1.2, x + 1.2, 7.4, 8.3, z - 1.2, z + 1.2, { couleur: hex("#1E293B"), decor: true, sansToit: true });
      B.boite("toit", x - 1.6, x + 1.6, 8.3, 8.55, z - 1.6, z + 1.6, { couleur: hex("#57534E"), decor: true });
      B.boite("lumineux", x - 0.25, x + 0.25, 8.0, 8.25, z - 1.45, z - 1.25, { couleur: hex("#FEF3C7"), decor: true });
      murs.push({ x0: x - 0.8, x1: x + 0.8, z0: z - 0.8, z1: z + 0.8 });
    }
    // le grand portail au sud (ferme), la guerite du gardien et deux lampadaires rouges
    const gx = (P.x0 + P.x1) / 2;
    B.boite("metal", gx - 3, gx + 3, 0.13, 4.6, P.z1 + 0.16, P.z1 + 0.3, { couleur: hex("#27272A"), decor: true });
    for (let k = -2.6; k <= 2.61; k += 0.52) B.boite("metal", gx + k - 0.05, gx + k + 0.05, 0.13, 4.6, P.z1 + 0.3, P.z1 + 0.4, { couleur: hex("#3F3F46"), decor: true });
    for (const dx of [-3.3, 3.3]) { B.boite("uni", gx + dx - 0.35, gx + dx + 0.35, 0.13, 6.4, P.z1 - 0.1, P.z1 + 0.6, { couleur: hex("#78716C") }); murs.push({ x0: gx + dx - 0.35, x1: gx + dx + 0.35, z0: P.z1 - 0.1, z1: P.z1 + 0.6 }); }
    B.boite("uni", gx + 5, gx + 7.4, 0.13, 2.7, P.z1 + 0.6, P.z1 + 2.6, { couleur: hex("#E7E5E4") });
    B.boite("metal", gx + 5.1, gx + 7.3, 1.2, 2.2, P.z1 + 2.55, P.z1 + 2.62, { couleur: hex("#1E293B"), decor: true, sansToit: true });
    B.boite("toit", gx + 4.8, gx + 7.6, 2.7, 2.9, P.z1 + 0.4, P.z1 + 2.9, { couleur: hex("#7F1D1D"), decor: true });
    murs.push({ x0: gx + 5, x1: gx + 7.4, z0: P.z1 + 0.6, z1: P.z1 + 2.6 });
    ajouterEnseigne("MAISON D’ARRÊT · SOLÉRA", "#7F1D1D", "#FFFFFF", (P.x0 + P.x1) / 2, 5.3, P.z1 + 0.62, 0, 14, 1.3);
    pieces.push({ ...L, couleur: "#B91C1C" });
  }

  // ---------- le decor de rue (r2 : le hasard du decor, separe de celui du plan) ----------
  const poteaux = [];
  const feux = [];
  const bancs = [];
  const poubelles = [];
  const stops = [];
  const abribus = [];
  const parasols = [];
  const motos = [];
  const buissons = [];
  const bananiers = [];
  const obs = (x, z, rr) => obstacles.push({ forme: "cercle", x, z, r: rr });
  const obsRect = (x, z, rot, l, p) => obstacles.push({ forme: "rect", x, z, rot, l, p });
  // ---------- la plage publique de la lagune : du sable, une paillote, des transats, du volley, la baignade ----------
  {
    const L = V.lieu("plage");
    const sable = [1, 1, 1];
    B.sol("sable", 45, 70, 296, 334, 0.14, 4, sable);
    // la descente dans l'eau : le sable s'assombrit (mouille) en descendant, comme la rive
    const mouille = [0.62, 0.58, 0.5];
    B.quad("sable", [21, -0.9, 330], [35, 0.14, 330], [35, 0.14, 300], [21, -0.9, 300], [21 / 4, 330 / 4, 35 / 4, 330 / 4, 35 / 4, 300 / 4, 21 / 4, 300 / 4], [mouille, sable, sable, mouille]);
    B.sol("sable", 33, 35, 300, 330, 0.12, 4, sable);
    // des bouees (la limite de baignade)
    const bouees = [];
    for (let z = 302; z <= 328; z += 6.5) bouees.push({ x: 5, z });
    for (let x = 6; x <= 24; x += 6) { bouees.push({ x, z: 301 }); bouees.push({ x, z: 329 }); }
    const geoBouee = new SphereGeometry(0.28, 10, 8);
    geoBouee.translate(0, -0.5, 0);
    const matBouee = new MeshStandardMaterial({ color: "#E11D48", roughness: 0.5 });
    for (const b of bouees) { const m = new Mesh(geoBouee, matBouee); m.position.set(b.x, 0, b.z); racine.add(m); }
    // le poste de secours (sur pilotis) au nord de la plage
    B.boite("uni", 63, 69, 0.14, 2.6, 296.5, 301, { couleur: hex("#FFFFFF"), decor: false });
    B.boite("lumineux", 63.2, 68.8, 2.6, 2.9, 296.7, 300.8, { couleur: hex("#DC2626"), decor: true });
    murs.push({ x0: 63, x1: 69, z0: 296.5, z1: 301 });
    ajouterEnseigne("POSTE DE SECOURS", "#B91C1C", "#FFFFFF", 66, 2.9, 301.06, 0, 5, 0.6);
    // la paillote : un comptoir, un toit de paille sur poteaux, des tabourets
    const bx = 58; const bz = 322;
    for (const [px, pz] of [[bx - 3.6, bz - 3], [bx + 3.6, bz - 3], [bx - 3.6, bz + 3], [bx + 3.6, bz + 3]]) { B.boite("uni", px - 0.14, px + 0.14, 0.14, 3.2, pz - 0.14, pz + 0.14, { couleur: hex("#6B4A2B"), decor: true }); obstacles.push({ forme: "cercle", x: px, z: pz, r: 0.25 }); }
    B.boite("uni", bx - 2.6, bx + 2.6, 0.14, 1.1, bz - 0.8, bz + 0.2, { couleur: hex("#8A5A32") });
    B.boite("uni", bx - 2.8, bx + 2.8, 1.1, 1.18, bz - 1.0, bz + 0.4, { couleur: hex("#D4A64A"), decor: true });
    murs.push({ x0: bx - 2.8, x1: bx + 2.8, z0: bz - 1.0, z1: bz + 0.4 });
    for (let k = 0; k < 4; k++) B.boite("lumineux", bx - 2.2 + k * 1.4, bx - 1.8 + k * 1.4, 1.2, 1.9, bz - 0.9, bz - 0.7, { couleur: hex(["#14532D", "#7F1D1D", "#CA8A04", "#38BDF8"][k]), decor: true });
    for (let k = 0; k < 4; k++) { const sx = bx - 2 + k * 1.3; B.boite("uni", sx - 0.2, sx + 0.2, 0.14, 0.7, bz + 0.9, bz + 1.3, { couleur: hex("#C2410C"), decor: true }); obstacles.push({ forme: "cercle", x: sx, z: bz + 1.1, r: 0.25 }); }
    const toitPaille = new Mesh(new ConeGeometry(5.6, 2.4, 4), new MeshStandardMaterial({ map: pailleTex, roughness: 1, flatShading: true }));
    toitPaille.rotation.y = Math.PI / 4;
    toitPaille.position.set(bx, 4.4, bz);
    racine.add(toitPaille);
    ajouterEnseigne("PAILLOTE · LA PLAGE", "#7C2D12", "#FDE68A", bx, 3.3, bz + 3.2, 0, 6, 0.8);
    interactifs.push({ x: bx, z: bz + 2.4, l: 4, h: 1.6, p: 2, libelle: "🍹 Commander à la paillote (vins, cocktails, brochettes…)", action: "bar", arg: { bar: "plage" }, portee: 3 });
    // les transats sous parasols, en deux rangees face a la lagune
    const couleursParasol = ["#D7263D", "#F59E0B", "#2563EB", "#16A34A", "#9333EA", "#0EA5E9"];
    for (let k = 0; k < 6; k++) {
      const x = 48.5 + (k % 3) * 6.2;
      const z = 303.5 + Math.floor(k / 3) * 5;
      for (const dz of [-0.7, 0.7]) {
        B.boite("uni", x - 0.35, x + 0.35, 0.14, 0.4, z + dz - 0.8, z + dz + 0.8, { couleur: hex(k % 2 ? "#F8FAFC" : "#38BDF8"), decor: true });
        B.boite("uni", x - 0.35, x + 0.35, 0.4, 0.95, z + dz - 0.85, z + dz - 0.7, { couleur: hex(k % 2 ? "#F8FAFC" : "#38BDF8"), decor: true });
        obstacles.push({ forme: "rect", x, z: z + dz, rot: 0, l: 0.7, p: 1.7 });
        interactifs.push({ x, z: z + dz, l: 0.9, h: 1, p: 1.9, libelle: "🏖️ Louer un transat (500 F) : se reposer", action: "transat", arg: { x, z: z + dz + 0.1, rot: Math.PI }, portee: 1.8 });
      }
      parasols.push({ x: x + 1.6, z, rot: 0, couleur: couleursParasol[k] });
      obs(x + 1.6, z, 0.4);
    }
    // le filet de volley et son terrain
    {
      const vx = 62; const vz0 = 308; const vz1 = 318;
      B.boite("metal", vx - 0.07, vx + 0.07, 0.14, 2.5, vz0 - 0.07, vz0 + 0.07, { couleur: hex("#E5E7EB"), decor: true });
      B.boite("metal", vx - 0.07, vx + 0.07, 0.14, 2.5, vz1 - 0.07, vz1 + 0.07, { couleur: hex("#E5E7EB"), decor: true });
      B.boite("verre", vx - 0.02, vx + 0.02, 1.5, 2.45, vz0, vz1, { sansToit: true, decor: true });
      B.boite("uni", vx - 0.05, vx + 0.05, 2.4, 2.5, vz0, vz1, { couleur: hex("#F8FAFC"), decor: true });
      obstacles.push({ forme: "cercle", x: vx, z: vz0, r: 0.25 }, { forme: "cercle", x: vx, z: vz1, r: 0.25 });
      B.sol("marquage", vx - 4.5, vx + 4.5, vz0 - 1.5, vz0 - 1.4, 0.15, 1, blanc);
      B.sol("marquage", vx - 4.5, vx + 4.5, vz1 + 1.4, vz1 + 1.5, 0.15, 1, blanc);
      B.sol("marquage", vx - 4.5, vx - 4.4, vz0 - 1.5, vz1 + 1.5, 0.15, 1, blanc);
      B.sol("marquage", vx + 4.4, vx + 4.5, vz0 - 1.5, vz1 + 1.5, 0.15, 1, blanc);
      interactifs.push({ x: vx, z: (vz0 + vz1) / 2, l: 3, h: 2, p: 3, libelle: "🏐 Jouer au volley de plage", action: "service", arg: { service: "volley" }, portee: 4 });
    }
    // le coin des rigolos : un kiosque coloré (blagues)
    B.boite("uni", 66, 69, 0.14, 2.4, 325, 328, { couleur: hex("#FACC15"), toit: "tole", couleurToit: hex("#F97316") });
    murs.push({ x0: 66, x1: 69, z0: 325, z1: 328 });
    ajouterEnseigne("COIN DES RIGOLOS 😂", "#9D174D", "#FFFFFF", 67.5, 2.45, 324.94, Math.PI, 3, 0.6);
    interactifs.push({ x: 67.5, z: 323.6, l: 2, h: 1.6, p: 1.5, libelle: "😂 Le coin des rigolos : blagues et fous rires", action: "blagues", portee: 2.6 });
    // la baignade
    interactifs.push({ x: 34.2, z: 315, l: 2, h: 1.6, p: 6, libelle: "🏊 Se baigner dans la lagune (gratuit) : entrez dans l’eau !", action: "service", arg: { service: "baignade" }, portee: 4 });
    ajouterEnseigne("BAIGNADE SURVEILLÉE ➜", "#075985", "#FFFFFF", 36.2, 2.4, 301.8, -Math.PI / 2, 5, 0.7);
    // des palmiers sur la plage
    for (const [x, z] of [[47, 299], [47, 331], [69, 331], [52, 312], [66, 305], [47.5, 318]]) { palmiers.push({ x, z, s: 1, rot: x * 3 }); obstacles.push({ forme: "cercle", x, z, r: 0.3 }); }
    pieces.push({ ...L, couleur: "#F2C230" });
  }

  // ---------- la salle de jeux Treich'Game : bornes d'arcade, Rubik, jeux a plusieurs, karaoke, comptoir ----------
  {
    const L = V.lieu("jeux");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 5; const z1 = L.z1 - 5;
    const cx = (x0 + x1) / 2;
    salle(x0, x1, z0, z1, 5, [{ cote: "s", a: cx, l: 5 }], { couleur: hex("#2A1F55") });
    B.sol("moquette", x0 + 0.2, x1 - 0.2, z0 + 0.2, z1 - 0.2, 0.15, 1.6);
    // les bornes d'arcade, dos au mur nord (ecrans lumineux)
    for (let k = 0; k < 7; k++) {
      const x = x0 + 3 + k * 3.4;
      B.boite("uni", x - 0.5, x + 0.5, 0.15, 1.9, z0 + 0.5, z0 + 1.4, { couleur: hex(["#7C3AED", "#DB2777", "#0891B2", "#CA8A04"][k % 4]), decor: true });
      B.boite("lumineux", x - 0.38, x + 0.38, 1.2, 1.7, z0 + 1.4, z0 + 1.46, { couleur: hex(["#22D3EE", "#F472B6", "#A3E635", "#FDE047"][k % 4]), decor: true });
      murs.push({ x0: x - 0.5, x1: x + 0.5, z0: z0 + 0.5, z1: z0 + 1.4 });
      interactifs.push({ x, z: z0 + 2.4, l: 1.2, h: 1.8, p: 1.2, libelle: "🕹️ Borne d’arcade (jeton 300 F) : Serpent et autres jeux", action: "arcade", portee: 1.8 });
    }
    // la table Rubik et ses cubes
    B.boite("uni", cx - 6.5, cx - 3.5, 0.15, 0.85, z0 + 6, z0 + 8, { couleur: hex("#5B21B6") });
    murs.push({ x0: cx - 6.5, x1: cx - 3.5, z0: z0 + 6, z1: z0 + 8 });
    for (let k = 0; k < 3; k++) B.boite("uni", cx - 6 + k, cx - 5.3 + k, 0.85, 1.3, z0 + 6.6, z0 + 7.3, { couleur: hex(["#EF4444", "#3B82F6", "#22C55E"][k]), decor: true });
    interactifs.push({ x: cx - 5, z: z0 + 9.3, l: 3, h: 1.4, p: 1.6, libelle: "🧊 Rubik’s cube 3D (jeton 300 F)", action: "rubik", portee: 2.2 });
    // le coin « jeux a plusieurs » : un grand ecran
    B.boite("lumineux", cx + 3.5, cx + 8.5, 1.4, 3.6, z0 + 0.4, z0 + 0.55, { couleur: hex("#1E1B4B"), decor: true });
    interactifs.push({ x: cx + 6, z: z0 + 3, l: 3, h: 2, p: 2, libelle: "🎮 Jeux à plusieurs : inviter des amis (jeton 300 F)", action: "jeuxPlus", portee: 3 });
    // les tables de jeux a plusieurs (les memes tables que dans la villa : on joue avec ceux qui y sont aussi)
    [["p4-1", "Puissance 4", "#2563EB"], ["ludo-1", "Ludo", "#16A34A"], ["cartes-1", "Huit américain", "#DC2626"], ["quartiers-1", "Quartiers de Soléra", "#F59E0B"]].forEach(([id, nom, couleur], k) => {
      const tx = x0 + 4.5 + k * 6;
      const tz = z0 + 17;
      B.boite("uni", tx - 1, tx + 1, 0.15, 0.8, tz - 1, tz + 1, { couleur: hex(couleur) });
      B.boite("lumineux", tx - 0.6, tx + 0.6, 0.8, 0.84, tz - 0.6, tz + 0.6, { couleur: hex("#F8FAFC"), decor: true });
      murs.push({ x0: tx - 1, x1: tx + 1, z0: tz - 1, z1: tz + 1 });
      interactifs.push({ x: tx, z: tz + 1.7, l: 2.4, h: 1.4, p: 2.4, libelle: `🎲 ${nom} (jeton 300 F) : jouer avec les autres`, action: "salon", arg: { id }, portee: 2.2 });
    });
    // la scene de karaoke
    B.boite("uni", x1 - 7, x1 - 1, 0.15, 0.6, z1 - 6, z1 - 1, { couleur: hex("#9D174D") });
    murs.push({ x0: x1 - 7, x1: x1 - 1, z0: z1 - 6, z1: z1 - 1 });
    B.boite("lumineux", x1 - 7, x1 - 1, 3.4, 3.7, z1 - 1.3, z1 - 1.1, { couleur: hex("#F472B6"), decor: true });
    interactifs.push({ x: x1 - 4, z: z1 - 7.5, l: 4, h: 1.6, p: 1.6, libelle: "🎤 Chanter au karaoké (800 F) avec les amis", action: "service", arg: { service: "karaoke" }, portee: 3 });
    // le comptoir (boissons sans alcool et une biere) a l'est
    B.boite("uni", x1 - 2.2, x1 - 1.2, 0.15, 1.1, z0 + 5, z0 + 14, { couleur: hex("#3B1F0E") });
    B.boite("uni", x1 - 2.4, x1 - 1.0, 1.1, 1.18, z0 + 5, z0 + 14, { couleur: hex("#D4A64A"), decor: true });
    murs.push({ x0: x1 - 2.4, x1: x1 - 1.0, z0: z0 + 5, z1: z0 + 14 });
    interactifs.push({ x: x1 - 3.4, z: z0 + 9.5, l: 1.4, h: 1.3, p: 9, libelle: "🥤 Commander au comptoir de la salle de jeux", action: "bar", arg: { bar: "jeux" }, portee: 2.4 });
    ajouterEnseigne("TREICH’GAME · SALLE DE JEUX", "#1E1B4B", "#22D3EE", cx, 4.4, z1 + 0.25, 0, 14, 1.2, { neon: true });
    pieces.push({ ...L, couleur: "#A855F7" });
  }

  // ---------- la galerie marchande Plateau Mall : 16 kiosques (boutiques des joueurs), deux rangees face a face ----------
  const kiosquesSignes = [];
  {
    const L = V.lieu("galerie");
    const Gl = V.GALERIE;
    salle(Gl.x0, Gl.x1, Gl.z0, Gl.z1, 5.3, [{ cote: "o", a: Gl.porte.z, l: Gl.porte.l }], { couleur: hex("#DDE3EC") });
    B.sol("uni", Gl.x0 + 0.2, Gl.x1 - 0.2, Gl.z0 + 0.2, Gl.z1 - 0.2, 0.15, 4, hex("#E2E8F0"));
    B.boite("uni", Gl.x0 + 0.3, Gl.x1 - 0.3, 4.4, 4.7, Gl.z0 + 0.3, Gl.z1 - 0.3, { couleur: hex("#CBD5E1"), decor: true });
    for (const k of V.KIOSQUES_GALERIE) {
      const dz = k.sud ? -1 : 1;                                     // vers le couloir
      const cx = k.x; const zc = k.zComptoir;
      B.boite("uni", cx - 1.7, cx + 1.7, 0.15, 1.1, zc - 0.4, zc + 0.4, { couleur: hex("#475569") });                 // le comptoir
      B.boite("uni", cx - 1.8, cx + 1.8, 1.1, 1.18, zc - 0.5, zc + 0.5, { couleur: hex("#F8FAFC"), decor: true });
      B.boite("uni", cx - 1.7, cx + 1.7, 0.15, 2.9, zc + dz * 1.3, zc + dz * 1.5, { couleur: hex("#94A3B8"), decor: true }); // le fond (etageres)
      murs.push({ x0: cx - 1.8, x1: cx + 1.8, z0: zc - 0.5, z1: zc + 0.5 });
      interactifs.push({ x: cx, z: k.zClient, l: 3, h: 1.6, p: 1.6, libelle: `🛍️ Kiosque ${k.i + 1}`, action: "kiosque", arg: { i: k.i }, portee: 2.4 });
    }
    // les enseignes (texture dessinee a la demande : nom de la boutique ou « A LOUER »)
    const dessiner = (s, texte, sous, couleur) => {
      const g = s.canvas.getContext("2d");
      g.fillStyle = couleur; g.fillRect(0, 0, 512, 128);
      g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, 0, 512, 10);
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "800 46px system-ui, sans-serif"; g.fillText(texte.length > 22 ? `${texte.slice(0, 21)}…` : texte, 256, 52);
      g.font = "600 26px system-ui, sans-serif"; g.fillStyle = "rgba(255,255,255,0.85)"; g.fillText(sous, 256, 100);
      s.tex.needsUpdate = true;
    };
    for (const k of V.KIOSQUES_GALERIE) {
      const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 128;
      const tex = new CanvasTexture(canvas); tex.colorSpace = SRGBColorSpace;
      const mesh = new Mesh(new PlaneGeometry(3.5, 0.875), new MeshBasicMaterial({ map: tex }));
      mesh.position.set(k.x, 3.35, k.zComptoir + (k.sud ? -1.25 : 1.25));          // (en local : le groupe de la ville porte deja le decalage)
      mesh.rotation.y = k.sud ? Math.PI : 0;                          // l'enseigne regarde le couloir
      racine.add(mesh);
      const s = { canvas, tex, mesh };
      dessiner(s, "À LOUER", "Lance ton entreprise · appli Business", "#475569");
      kiosquesSignes[k.i] = { ...s, dessiner: (nom, sous, couleur) => dessiner(s, nom, sous, couleur) };
    }
    // la facade ouest (sur le boulevard) : soubassement, bandeau colore, grandes baies vitrees a meneaux, marquise sur la porte,
    // piliers, parapet et clim sur le toit
    {
      const xf = Gl.x0; const pz = Gl.porte.z; const pl = Gl.porte.l / 2;
      B.boite("uni", xf - 0.42, xf - 0.12, 0.13, 0.6, Gl.z0 - 0.1, Gl.z1 + 0.1, { couleur: hex("#334155"), decor: true });
      B.boite("uni", xf - 0.45, xf - 0.12, 4.1, 4.55, Gl.z0 - 0.15, Gl.z1 + 0.15, { couleur: hex("#6366F1"), decor: true });
      for (const [a, b] of [[Gl.z0 + 1.2, pz - pl - 1.2], [pz + pl + 1.2, Gl.z1 - 1.2]]) {
        B.boite("verre", xf - 0.24, xf - 0.18, 0.7, 3.6, a, b, { sansToit: true });
        for (let z = a; z <= b + 0.01; z += 2.2) B.boite("metal", xf - 0.3, xf - 0.16, 0.6, 3.7, z - 0.07, z + 0.07, { couleur: hex("#1F2937"), decor: true });
        B.boite("metal", xf - 0.3, xf - 0.16, 3.6, 3.72, a, b, { couleur: hex("#1F2937"), decor: true });
      }
      for (const z of [pz - pl - 0.6, pz + pl + 0.6]) B.boite("uni", xf - 0.7, xf - 0.1, 0.13, 4.1, z - 0.3, z + 0.3, { couleur: hex("#E2E8F0"), decor: true });
      B.boite("uni", xf - 2.4, xf - 0.12, 3.15, 3.35, pz - pl - 1, pz + pl + 1, { couleur: hex("#312E81"), decor: true });                // la marquise
      B.boite("lumineux", xf - 2.42, xf - 2.36, 3.17, 3.33, pz - pl - 1, pz + pl + 1, { couleur: hex("#A5B4FC"), decor: true });
      for (const [a, b, c, d] of [[Gl.x0 - 0.4, Gl.x1 + 0.4, Gl.z0 - 0.4, Gl.z0 - 0.2], [Gl.x0 - 0.4, Gl.x1 + 0.4, Gl.z1 + 0.2, Gl.z1 + 0.4], [Gl.x0 - 0.4, Gl.x0 - 0.2, Gl.z0 - 0.4, Gl.z1 + 0.4], [Gl.x1 + 0.2, Gl.x1 + 0.4, Gl.z0 - 0.4, Gl.z1 + 0.4]]) {
        B.boite("uni", a, b, 5.3, 5.9, c, d, { couleur: hex("#E5E7EB"), decor: true });
      }
      for (const dz of [-7, 7]) B.boite("metal", Gl.x0 + 8, Gl.x0 + 10, 5.3, 6.3, pz + dz - 1, pz + dz + 1, { couleur: hex("#9CA3AF"), decor: true });
      for (const z of [Gl.z0 + 2, Gl.z1 - 2]) { palmiers.push({ x: xf - 1.6, z, s: 0.7, rot: z }); obstacles.push({ forme: "cercle", x: xf - 1.6, z, r: 0.3 }); }
    }
    pieces.push({ ...L, couleur: "#6366F1" });
    ajouterEnseigne("🛍️ PLATEAU MALL · BOUTIQUES DES ENTREPRENEURS", "#312E81", "#C7D2FE", Gl.x0 - 0.6, 6.5, Gl.porte.z, -Math.PI / 2, 14, 1.2, { neon: true });
  }

  // ---------- Laté : le casino et le club des riches (marbre noir, or, neons ; scene, piste de danse, bars, machines, tables) ----------
  const animFete = [];
  let casino3D = null;                  // (M6 : les rouleaux et la bille montrent le tirage du serveur ; casino-monde.js)
  {
    const L = V.lieu("late");
    const T = V.LATE;
    const NOIR = hex("#23232F"); const OR = hex("#D4A62A"); const ROUGE = hex("#9B1C1C"); const MARBRE = hex("#34344A");
    salle(T.x0, T.x1, T.z0, T.z1, 7, [{ cote: "e", a: T.porte.z, l: T.porte.l }], { couleur: NOIR });
    // le sol : marbre noir, tapis rouge du hall au casino, filets d'or
    B.sol("uni", T.x0 + 0.2, T.x1 - 0.2, T.z0 + 0.2, T.z1 - 0.2, 0.15, 4, MARBRE);
    B.sol("uni", T.x1 - 9, T.x1 - 0.2, T.porte.z - 1.6, T.porte.z + 1.6, 0.16, 4, ROUGE);
    B.sol("uni", T.x0 + 13, T.x1 - 0.2, T.z0 + 6.2, T.z0 + 14.6, 0.16, 4, hex("#3B0A12"));                      // la moquette du casino
    for (const z of [T.z0 + 6, T.z0 + 14.8]) B.boite("uni", T.x0 + 13, T.x1 - 0.2, 0.15, 0.2, z, z + 0.15, { couleur: OR, decor: true });
    // le plafond noir, des bandes lumineuses dorees, des colonnes
    // (une boite n'a pas de dessous : le plafond est un quadrilatere tourne vers le bas)
    B.quad("uni", [T.x0 + 0.3, 6.6, T.z0 + 0.3], [T.x1 - 0.3, 6.6, T.z0 + 0.3], [T.x1 - 0.3, 6.6, T.z1 - 0.3], [T.x0 + 0.3, 6.6, T.z1 - 0.3], [0, 0, 1, 0, 1, 1, 0, 1], hex("#1A1A26"));
    for (let x = T.x0 + 3; x < T.x1 - 1; x += 4.5) B.boite("lumineux", x, x + 0.3, 6.5, 6.6, T.z0 + 1, T.z1 - 1, { couleur: hex("#FFDC8A"), decor: true });
    for (const [px, pz] of [[T.x0 + 14, T.z0 + 6], [T.x1 - 6, T.z0 + 6], [T.x0 + 14, T.z1 - 6], [T.x1 - 6, T.z1 - 6]]) {
      B.boite("uni", px - 0.45, px + 0.45, 0.15, 6.6, pz - 0.45, pz + 0.45, { couleur: NOIR });
      B.boite("metal", px - 0.5, px + 0.5, 0.15, 0.5, pz - 0.5, pz + 0.5, { couleur: OR, decor: true });
      B.boite("metal", px - 0.5, px + 0.5, 6.0, 6.4, pz - 0.5, pz + 0.5, { couleur: OR, decor: true });
      murs.push({ x0: px - 0.5, x1: px + 0.5, z0: pz - 0.5, z1: pz + 0.5 });
    }
    // les machines a sous : dos au mur nord, ecran allume vers le sud
    for (const mc of V.MACHINES_LATE) {
      const x = mc.x; const z = mc.z;
      const teinte = [["#7C2D12", "#F59E0B"], ["#4C1D95", "#C084FC"], ["#831843", "#F472B6"], ["#134E4A", "#2DD4BF"]][mc.i % 4];
      B.boite("uni", x - 0.5, x + 0.5, 0.15, 1.95, z - 0.45, z + 0.45, { couleur: hex(teinte[0]) });
      B.boite("lumineux", x - 0.4, x + 0.4, 1.15, 1.75, z + 0.45, z + 0.5, { couleur: hex(teinte[1]), decor: true });
      B.boite("metal", x - 0.45, x + 0.45, 1.0, 1.1, z + 0.45, z + 0.8, { couleur: hex("#D4A62A"), decor: true });
      B.boite("lumineux", x - 0.45, x + 0.45, 1.95, 2.1, z - 0.4, z + 0.4, { couleur: hex("#FFE08A"), decor: true });
      murs.push({ x0: x - 0.55, x1: x + 0.55, z0: z - 0.5, z1: z + 0.85 });
      interactifs.push({ x, z: z + 1.9, l: 1.1, h: 1.8, p: 1.4, libelle: "🎰 Machine à sous Laté (jeu d’argent virtuel)", action: "casino", arg: { jeu: "machine" }, portee: 1.8 });
    }
    // les tables : feutre vert, rebord de bois, une mise en lumiere
    for (const tb of V.TABLES_LATE) {
      const l = tb.id === "roulette" ? 4.6 : 3.6;
      B.boite("uni", tb.x - l / 2, tb.x + l / 2, 0.15, 0.95, tb.z - 1.1, tb.z + 1.1, { couleur: hex("#3B1F0E") });
      B.boite("uni", tb.x - l / 2 + 0.2, tb.x + l / 2 - 0.2, 0.95, 1.0, tb.z - 0.9, tb.z + 0.9, { couleur: hex("#0F6B3A"), decor: true });
      B.boite("metal", tb.x - l / 2, tb.x + l / 2, 0.93, 0.97, tb.z - 1.12, tb.z - 0.92, { couleur: OR, decor: true });
      murs.push({ x0: tb.x - l / 2, x1: tb.x + l / 2, z0: tb.z - 1.1, z1: tb.z + 1.1 });
      B.boite("lumineux", tb.x - 0.5, tb.x + 0.5, 4.6, 4.7, tb.z - 0.5, tb.z + 0.5, { couleur: hex("#FFE9B0"), decor: true });
      interactifs.push({ x: tb.x, z: tb.z + 2.1, l: 3.2, h: 1.6, p: 1.6, libelle: `${tb.id === "roulette" ? "🎡" : tb.id === "des" ? "🎲" : "🪙"} ${tb.nom} Laté (jeu d’argent virtuel)`, action: "casino", arg: { jeu: tb.id }, portee: 2.4 });
    }
    // la roulette : un plateau tournant, une bille, des jetons
    let roulette3D = null;
    {
      const rt = V.TABLES_LATE.find((q) => q.id === "roulette");
      const plateau = new Mesh(new CylinderGeometry(0.72, 0.72, 0.06, 28), new MeshStandardMaterial({ color: "#5B2A12", roughness: 0.5, metalness: 0.2 }));
      plateau.position.set(rt.x - 1.2, 1.04, rt.z);
      const disque = new Mesh(new CylinderGeometry(0.55, 0.55, 0.05, 28), new MeshStandardMaterial({ color: "#B91C1C", roughness: 0.4 }));
      disque.position.set(0, 0.04, 0);
      const bille = new Mesh(new SphereGeometry(0.04, 8, 6), new MeshBasicMaterial({ color: "#F8FAFC" }));
      bille.position.set(0.45, 0.09, 0);
      disque.add(bille);
      plateau.add(disque);
      racine.add(plateau);
      animFete.push((dt) => { disque.rotation.y += dt * 1.6; });
      roulette3D = { disque, bille };
      for (let k = 0; k < 6; k++) {
        const pile = new Mesh(new CylinderGeometry(0.1, 0.1, 0.04 + (k % 3) * 0.03, 12), new MeshStandardMaterial({ color: ["#DC2626", "#1D4ED8", "#16A34A", "#111827", "#D4A62A", "#7C3AED"][k], roughness: 0.4 }));
        pile.position.set(rt.x + 0.4 + (k % 3) * 0.3, 1.03, rt.z - 0.4 + Math.floor(k / 3) * 0.5);
        racine.add(pile);
      }
    }
    // M6 : les rouleaux des machines et la bille de la roulette montrent le tirage du serveur (jamais un tirage du navigateur)
    casino3D = creerCasino3D({ moteur, racine, machines: V.MACHINES_LATE, disque: roulette3D?.disque, bille: roulette3D?.bille, ox: OX, oz: OZ });
    animFete.push((dt) => casino3D.maj(dt));
    // le bar Laté : comptoir de marbre, etageres de bouteilles eclairees, tabourets dores
    for (const br of V.BARS_LATE) {
      const x0 = br.x - br.l / 2; const x1 = br.x + br.l / 2;
      B.boite("uni", x0, x1, 0.15, 1.1, br.z - 0.6, br.z + 0.6, { couleur: hex("#0E0E14") });
      B.boite("metal", x0 - 0.1, x1 + 0.1, 1.1, 1.2, br.z - 0.7, br.z + 0.7, { couleur: hex("#E5C46B"), decor: true });
      B.boite("lumineux", x0, x1, 0.2, 0.3, br.z - 0.66, br.z - 0.62, { couleur: hex("#F59E0B"), decor: true });
      B.boite("uni", x0, x1, 0.15, 3.4, T.z1 - 0.7, T.z1 - 0.3, { couleur: hex("#1B1B25"), decor: true });           // le mur-etagere
      for (let y = 1.2; y < 3.2; y += 0.7) {
        B.boite("lumineux", x0 + 0.2, x1 - 0.2, y, y + 0.05, T.z1 - 0.9, T.z1 - 0.7, { couleur: hex("#FFD27A"), decor: true });
        for (let x = x0 + 0.6; x < x1 - 0.4; x += 0.55) B.boite("uni", x, x + 0.18, y + 0.05, y + 0.5, T.z1 - 0.85, T.z1 - 0.7, { couleur: hex(["#14532D", "#7F1D1D", "#92400E", "#1E3A8A", "#D4A62A", "#0F172A"][Math.floor((x * 7) % 6)]), decor: true });
      }
      murs.push({ x0, x1, z0: br.z - 0.7, z1: br.z + 0.7 });
      for (let x = x0 + 0.8; x < x1 - 0.4; x += 1.5) {
        const tab = new Mesh(new CylinderGeometry(0.22, 0.22, 0.08, 14), new MeshStandardMaterial({ color: "#D4A62A", metalness: 0.7, roughness: 0.3 }));
        tab.position.set(x, 0.78, br.z - 1.5);
        const pied = new Mesh(new CylinderGeometry(0.05, 0.05, 0.62, 8), new MeshStandardMaterial({ color: "#6B7280", metalness: 0.8, roughness: 0.3 }));
        pied.position.set(x, 0.47, br.z - 1.5);
        racine.add(tab, pied);
      }
      interactifs.push({ x: br.x, z: br.z - 1.9, l: br.l, h: 1.6, p: 1.6, libelle: "🍸 Bar Laté : champagne, cocktails, gambas…", action: "bar", arg: { bar: "late" }, portee: 2.6 });
    }
    // la scene (a l'ouest) : estrade, cabine du DJ, haut-parleurs, grand ecran, projecteurs
    {
      const sx0 = T.x0 + 0.4; const sx1 = T.x0 + 6.2; const sz0 = T.z0 + 17; const sz1 = T.z1 - 0.6;
      B.boite("uni", sx0, sx1, 0.15, 1.1, sz0, sz1, { couleur: hex("#0B0B10") });
      B.boite("metal", sx1 - 0.05, sx1 + 0.12, 0.15, 1.15, sz0, sz1, { couleur: OR, decor: true });
      B.boite("uni", sx0 + 1.6, sx0 + 3.4, 1.1, 2.0, (sz0 + sz1) / 2 - 1.4, (sz0 + sz1) / 2 + 1.4, { couleur: hex("#1F2937") });                  // la cabine du DJ
      B.boite("lumineux", sx0 + 3.38, sx0 + 3.46, 1.4, 1.8, (sz0 + sz1) / 2 - 1.2, (sz0 + sz1) / 2 + 1.2, { couleur: hex("#38BDF8"), decor: true });
      for (const z of [sz0 + 0.8, sz1 - 0.8]) B.boite("uni", sx0 + 0.3, sx0 + 1.4, 1.1, 3.4, z - 0.6, z + 0.6, { couleur: hex("#111827") });          // haut-parleurs
      // le grand ecran anime derriere la scene
      const toile2 = document.createElement("canvas"); toile2.width = 512; toile2.height = 160;
      const tex = new CanvasTexture(toile2); tex.colorSpace = SRGBColorSpace;
      const ecran = new Mesh(new PlaneGeometry(11, 3.4), new MeshBasicMaterial({ map: tex }));
      ecran.position.set(T.x0 + 0.5, 4.7, (sz0 + sz1) / 2);
      ecran.rotation.y = Math.PI / 2;
      racine.add(ecran);
      let tEcran = 1;
      animFete.push((dt, t) => {
        tEcran += dt; if (tEcran < 0.12) return; tEcran = 0;
        const g = toile2.getContext("2d");
        g.fillStyle = "#07040F"; g.fillRect(0, 0, 512, 160);
        for (let i = 0; i < 32; i++) {
          const hb = 20 + (Math.sin(t * 5 + i * 0.7) * 0.5 + 0.5) * 100 * (0.5 + Math.sin(t * 1.3 + i) * 0.3 + 0.3);
          g.fillStyle = `hsl(${(i * 11 + t * 60) % 360}, 90%, 55%)`;
          g.fillRect(i * 16 + 2, 150 - hb, 12, hb);
        }
        g.fillStyle = "#FDE68A"; g.font = "800 44px system-ui, sans-serif"; g.textAlign = "center";
        g.fillText("LATÉ · CASINO & CLUB", 256, 56);
        tex.needsUpdate = true;
      });
      // la piste de danse : un sol de dalles qui changent de couleur au rythme de la musique
      const piste = document.createElement("canvas"); piste.width = piste.height = 64;
      const pTex = new CanvasTexture(piste); pTex.colorSpace = SRGBColorSpace;
      const sol = new Mesh(new PlaneGeometry(sz1 - sz0 - 0.2, 9), new MeshBasicMaterial({ map: pTex }));
      sol.rotation.x = -Math.PI / 2;
      sol.rotation.z = Math.PI / 2;
      sol.position.set(sx1 + 4.8, 0.19, (sz0 + sz1) / 2);
      racine.add(sol);
      let tPiste = 1;
      animFete.push((dt, t) => {
        tPiste += dt; if (tPiste < 0.22) return; tPiste = 0;
        const g = piste.getContext("2d");
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
          g.fillStyle = `hsl(${(i * 23 + j * 31 + t * 90) % 360}, 85%, ${28 + 24 * (Math.sin(t * 4 + i * 1.3 + j * 0.9) * 0.5 + 0.5)}%)`;
          g.fillRect(i * 8, j * 8, 7, 7);
        }
        pTex.needsUpdate = true;
      });
      // la boule a facettes et les faisceaux des projecteurs
      const boule = new Mesh(new SphereGeometry(0.6, 14, 10), new MeshStandardMaterial({ color: "#F8FAFC", metalness: 1, roughness: 0.12, emissive: "#6B7280", flatShading: true }));
      boule.position.set(sx1 + 4.8, 5.6, (sz0 + sz1) / 2);
      racine.add(boule);
      animFete.push((dt) => { boule.rotation.y += dt * 0.8; });
      const faisceaux = [];
      for (let k = 0; k < 5; k++) {
        const cone = new Mesh(new ConeGeometry(0.9, 6.2, 14, 1, true), new MeshBasicMaterial({ color: ["#22D3EE", "#F472B6", "#A3E635", "#FDE047", "#C084FC"][k], transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
        cone.geometry.translate(0, -3.1, 0);
        cone.position.set(sx1 + 1.5 + k * 2, 6.4, (sz0 + sz1) / 2 + (k - 2) * 2.4);
        racine.add(cone);
        faisceaux.push(cone);
      }
      animFete.push((dt, t) => { faisceaux.forEach((c, k) => { c.rotation.z = Math.sin(t * 0.9 + k * 1.3) * 0.6; c.rotation.x = Math.cos(t * 0.7 + k * 1.1) * 0.5; }); });
      murs.push({ x0: sx0, x1: sx1 + 0.1, z0: sz0, z1: sz1 });
      interactifs.push({ x: sx1 + 5, z: (sz0 + sz1) / 2, l: 6, h: 1.6, p: 10, libelle: "💃 Piste de danse Laté : danser", action: "danser", portee: 6 });
    }
    // le coin salon (au nord-est) : canapes de velours et tables basses
    for (let k = 0; k < 2; k++) {
      const sz = T.z0 + 8 + k * 5.6;
      B.boite("uni", T.x1 - 4.4, T.x1 - 1.2, 0.15, 0.65, sz, sz + 1.2, { couleur: hex(k ? "#4C1D95" : "#7F1D1D") });
      B.boite("uni", T.x1 - 1.6, T.x1 - 1.2, 0.65, 1.3, sz, sz + 1.2, { couleur: hex(k ? "#3B0F7A" : "#6B1717"), decor: true });
      B.boite("metal", T.x1 - 6.4, T.x1 - 5.2, 0.15, 0.55, sz + 0.1, sz + 1.1, { couleur: OR });
      murs.push({ x0: T.x1 - 6.4, x1: T.x1 - 1.1, z0: sz - 0.1, z1: sz + 1.3 });
      interactifs.push({ x: T.x1 - 3, z: sz + 0.6, l: 3.2, h: 1.4, p: 1.4, libelle: "🛋️ S’asseoir au salon Laté", action: "asseoir", arg: { x: T.x1 - 2.8, z: sz + 0.6, rot: Math.PI / 2, message: "Salon Laté : détendez-vous, la fête est juste à côté." }, portee: 2 });
    }
    // la facade sur le boulevard : marbre noir, filets d'or, vitres teintees, marquise eclairee, tapis rouge, cordons
    {
      const xf = T.x1; const pz = T.porte.z; const pl = T.porte.l / 2;
      B.boite("uni", xf - 0.1, xf + 0.45, 0.13, 0.9, T.z0 - 0.15, T.z1 + 0.15, { couleur: hex("#0B0B10"), decor: true });
      B.boite("metal", xf - 0.1, xf + 0.5, 0.9, 1.0, T.z0 - 0.15, T.z1 + 0.15, { couleur: OR, decor: true });
      B.boite("metal", xf - 0.1, xf + 0.5, 5.8, 5.95, T.z0 - 0.15, T.z1 + 0.15, { couleur: OR, decor: true });
      for (const [a, b] of [[T.z0 + 1.2, pz - pl - 1.4], [pz + pl + 1.4, T.z1 - 1.2]]) {
        B.boite("verre", xf + 0.14, xf + 0.2, 1.05, 5.7, a, b, { sansToit: true });
        for (let z = a; z <= b + 0.01; z += 2.4) B.boite("metal", xf + 0.1, xf + 0.26, 1.0, 5.8, z - 0.06, z + 0.06, { couleur: OR, decor: true });
      }
      for (const z of [pz - pl - 0.5, pz + pl + 0.5]) { B.boite("uni", xf - 0.1, xf + 0.9, 0.13, 6.2, z - 0.35, z + 0.35, { couleur: hex("#0B0B10"), decor: true }); B.boite("metal", xf + 0.85, xf + 0.95, 0.13, 6.2, z - 0.3, z + 0.3, { couleur: OR, decor: true }); }
      B.boite("uni", xf + 0.1, xf + 3.2, 3.6, 3.85, pz - pl - 1.2, pz + pl + 1.2, { couleur: hex("#0B0B10"), decor: true });                    // la marquise
      B.boite("lumineux", xf + 0.1, xf + 3.15, 3.56, 3.6, pz - pl - 1.1, pz + pl + 1.1, { couleur: hex("#FFE9A8"), decor: true });
      for (const z of [pz - pl - 1.2, pz + pl + 1.2]) B.boite("metal", xf + 3.05, xf + 3.2, 0.13, 3.6, z - 0.06, z + 0.06, { couleur: OR, decor: true });
      B.sol("uni", xf + 0.1, xf + 3.3, pz - 1.5, pz + 1.5, 0.14, 4, ROUGE);                                                                     // le tapis rouge
      for (const dz of [-1.9, 1.9]) {
        for (let x = xf + 0.6; x <= xf + 3.2; x += 1.3) B.boite("metal", x - 0.05, x + 0.05, 0.14, 1.0, pz + dz - 0.05, pz + dz + 0.05, { couleur: OR, decor: true });
        B.boite("uni", xf + 0.6, xf + 3.2, 0.8, 0.88, pz + dz - 0.02, pz + dz + 0.02, { couleur: hex("#B91C1C"), decor: true });              // le cordon de velours
      }
      B.boite("lumineux", T.x0 + 4, T.x1 - 4, 6.3, 6.5, T.z0 - 0.35, T.z0 - 0.2, { couleur: hex("#FBBF24"), decor: true });
      for (const [a, b, c, d] of [[T.x0 - 0.4, T.x1 + 0.4, T.z0 - 0.4, T.z0 - 0.2], [T.x0 - 0.4, T.x1 + 0.4, T.z1 + 0.2, T.z1 + 0.4], [T.x0 - 0.4, T.x0 - 0.2, T.z0 - 0.4, T.z1 + 0.4], [T.x1 + 0.2, T.x1 + 0.4, T.z0 - 0.4, T.z1 + 0.4]]) {
        B.boite("uni", a, b, 7.3, 7.9, c, d, { couleur: hex("#0B0B10"), decor: true });
      }
      for (const z of [T.z0 + 2, T.z1 - 2, T.z0 + 9, T.z1 - 9]) { palmiers.push({ x: xf + 2.4, z, s: 0.85, rot: z }); obstacles.push({ forme: "cercle", x: xf + 2.4, z, r: 0.3 }); }
      // la lame verticale « LATÉ » qui se voit de loin
      B.boite("lumineux", xf + 0.15, xf + 0.55, 7.9, 12, T.z0 + 0.4, T.z0 + 1.6, { couleur: hex("#FBBF24"), decor: true });
    }
    pieces.push({ ...L, couleur: "#FBBF24" });
    ajouterEnseigne("LATÉ · CASINO & CLUB", "#0B0B10", "#FBBF24", T.x1 + 0.7, 6.9, T.porte.z, Math.PI / 2, 12, 1.2, { neon: true });
    ajouterEnseigne("ENTRÉE : 1 000 000 F SUR VOTRE COMPTE", "#1F0A0A", "#FDE68A", T.x1 + 0.7, 5.2, T.porte.z + 7.5, Math.PI / 2, 8, 0.7, { neon: true });
  }

  // ---------- les hotels et residences de PYO : on y entre, on reserve a la reception, puis on dort, on se lave, on mange ----------
  // (coordonnees : lib/jeux/immobilier.js ; les services se paient et se rechargent cote serveur, voir ville-immobilier.js)
  try {
    // un pan de mur interieur (axe "x" : le mur court le long de z a x = fixe ; axe "z" : le long de x a z = fixe) avec ses portes
    const cloison = (axe, fixe, a0, a1, portes, hh, couleur) => {
      const ps = [...portes].sort((p, q) => p.a - q.a);
      const segs = [];
      let a = a0;
      for (const p of ps) { if (p.a - p.l / 2 > a) segs.push([a, p.a - p.l / 2]); a = p.a + p.l / 2; }
      if (a < a1) segs.push([a, a1]);
      for (const [s0, s1] of segs) {
        const r = axe === "x" ? { x0: fixe - 0.09, x1: fixe + 0.09, z0: s0, z1: s1 } : { x0: s0, x1: s1, z0: fixe - 0.09, z1: fixe + 0.09 };
        B.boite("uni", r.x0, r.x1, 0.15, hh - 0.2, r.z0, r.z1, { couleur, sansToit: true });
        murs.push(r);
      }
      for (const p of ps) {
        if (axe === "x") B.boite("uni", fixe - 0.09, fixe + 0.09, 2.6, hh - 0.2, p.a - p.l / 2, p.a + p.l / 2, { couleur, sansToit: true });
        else B.boite("uni", p.a - p.l / 2, p.a + p.l / 2, 2.6, hh - 0.2, fixe - 0.09, fixe + 0.09, { couleur, sansToit: true });
      }
    };
    const lit = (cx, cz, sens, draps, bois) => {
      const [dx, dz] = sens === "z" ? [0.8, 1.05] : [1.05, 0.8];
      B.boite("uni", cx - dx, cx + dx, 0.15, 0.45, cz - dz, cz + dz, { couleur: bois });
      B.boite("uni", cx - dx + 0.04, cx + dx - 0.04, 0.45, 0.7, cz - dz + 0.04, cz + dz - 0.04, { couleur: draps, decor: true });
      // la tete de lit (cote negatif de l'axe long) et deux oreillers
      if (sens === "z") {
        B.boite("uni", cx - dx - 0.05, cx + dx + 0.05, 0.15, 1.3, cz + dz, cz + dz + 0.12, { couleur: bois });
        for (const o of [-0.4, 0.4]) B.boite("uni", cx + o - 0.28, cx + o + 0.28, 0.7, 0.82, cz + dz - 0.5, cz + dz - 0.05, { couleur: hex("#F8FAFC"), decor: true });
      } else {
        B.boite("uni", cx - dx - 0.12, cx - dx, 0.15, 1.3, cz - dz - 0.05, cz + dz + 0.05, { couleur: bois });
        for (const o of [-0.4, 0.4]) B.boite("uni", cx - dx + 0.05, cx - dx + 0.5, 0.7, 0.82, cz + o - 0.28, cz + o + 0.28, { couleur: hex("#F8FAFC"), decor: true });
      }
      murs.push({ x0: cx - dx - 0.1, x1: cx + dx + 0.1, z0: cz - dz - 0.1, z1: cz + dz + 0.1 });
    };
    // une cabine de douche : receveur carrele, deux vitres, une pomme de douche
    const douche = (x0, z0, carre = 1.1) => {
      B.boite("uni", x0, x0 + carre, 0.15, 0.25, z0, z0 + carre, { couleur: hex("#E2E8F0") });
      B.boite("uni", x0 - 0.04, x0 + 0.04, 0.25, 2.3, z0, z0 + carre, { couleur: hex("#BAE6FD"), decor: true });
      B.boite("verre", x0, x0 + carre, 0.25, 2.3, z0 - 0.03, z0 + 0.03, { sansToit: true });
      B.boite("verre", x0, x0 + carre, 0.25, 2.3, z0 + carre - 0.03, z0 + carre + 0.03, { sansToit: true });
      B.boite("metal", x0 + carre - 0.25, x0 + carre - 0.1, 2.0, 2.3, z0 + carre / 2 - 0.05, z0 + carre / 2 + 0.05, { couleur: hex("#9CA3AF"), decor: true });
      murs.push({ x0: x0 - 0.05, x1: x0 + carre + 0.05, z0: z0 - 0.05, z1: z0 + carre + 0.05 });
    };
    const canape = (x0, x1, z0, z1, couleur, dos) => {
      B.boite("uni", x0, x1, 0.15, 0.5, z0, z1, { couleur });
      if (dos === "n") B.boite("uni", x0, x1, 0.5, 0.95, z0, z0 + 0.25, { couleur });
      else if (dos === "s") B.boite("uni", x0, x1, 0.5, 0.95, z1 - 0.25, z1, { couleur });
      else if (dos === "o") B.boite("uni", x0, x0 + 0.25, 0.5, 0.95, z0, z1, { couleur });
      else B.boite("uni", x1 - 0.25, x1, 0.5, 0.95, z0, z1, { couleur });
      murs.push({ x0, x1, z0, z1 });
    };
    const table = (cx, cz, couleur) => {
      B.boite("uni", cx - 0.06, cx + 0.06, 0.15, 0.78, cz - 0.06, cz + 0.06, { couleur: hex("#3F2F1B") });
      B.boite("uni", cx - 0.6, cx + 0.6, 0.78, 0.86, cz - 0.6, cz + 0.6, { couleur });
      for (const [dx, dz] of [[-0.9, 0], [0.9, 0], [0, -0.9], [0, 0.9]]) B.boite("uni", cx + dx - 0.25, cx + dx + 0.25, 0.15, 0.5, cz + dz - 0.25, cz + dz + 0.25, { couleur: hex("#7C5A36"), decor: true });
      murs.push({ x0: cx - 0.7, x1: cx + 0.7, z0: cz - 0.7, z1: cz + 0.7 });
    };
    const comptoir = (x0, x1, z0, z1, couleur, dessus) => {
      B.boite("uni", x0, x1, 0.15, 1.05, z0, z1, { couleur });
      B.boite("uni", x0 - 0.08, x1 + 0.08, 1.05, 1.13, z0 - 0.08, z1 + 0.08, { couleur: dessus, decor: true });
      murs.push({ x0: x0 - 0.1, x1: x1 + 0.1, z0: z0 - 0.1, z1: z1 + 0.1 });
    };
    const plafond = (H, hh, couleur) => {
      B.quad("uni", [H.x0 + 0.3, hh - 0.2, H.z0 + 0.3], [H.x1 - 0.3, hh - 0.2, H.z0 + 0.3], [H.x1 - 0.3, hh - 0.2, H.z1 - 0.3], [H.x0 + 0.3, hh - 0.2, H.z1 - 0.3], [0, 0, 1, 0, 1, 1, 0, 1], couleur);
      for (let x = H.x0 + 2; x < H.x1 - 1.5; x += 4) B.boite("lumineux", x, x + 0.25, hh - 0.26, hh - 0.2, H.z0 + 1, H.z1 - 1, { couleur: hex("#FFEFC2"), decor: true });
    };
    const fenetres = (H, hh, murCote) => {
      for (const cote of murCote) {
        const long = cote === "n" || cote === "s";
        const fixe = cote === "n" ? H.z0 : cote === "s" ? H.z1 : cote === "o" ? H.x0 : H.x1;
        const sens = cote === "n" || cote === "o" ? -1 : 1;
        const a0 = long ? H.x0 : H.z0; const a1 = long ? H.x1 : H.z1;
        for (let a = a0 + 2.2; a < a1 - 3; a += 4.2) {
          if (long) { B.boite("verre", a, a + 2.4, 1.1, hh - 0.9, fixe + sens * 0.16, fixe + sens * 0.22, { sansToit: true }); B.boite("metal", a - 0.06, a + 2.46, 1.0, 1.1, fixe + sens * 0.14, fixe + sens * 0.26, { couleur: hex("#1F2937"), decor: true }); }
          else { B.boite("verre", fixe + sens * 0.16, fixe + sens * 0.22, 1.1, hh - 0.9, a, a + 2.4, { sansToit: true }); B.boite("metal", fixe + sens * 0.14, fixe + sens * 0.26, 1.0, 1.1, a - 0.06, a + 2.46, { couleur: hex("#1F2937"), decor: true }); }
        }
      }
    };
    const reception = (id, x, z, l = 2.4) => interactifs.push({ x, z, l, h: 1.8, p: 1.4, libelle: "🛎️ Réception : réserver une chambre", action: "hotel", arg: { id }, portee: 2.4 });
    const service = (id, service, x, z, libelle) => interactifs.push({ x, z, l: 1.6, h: 1.6, p: 1.6, libelle, action: "hotel", arg: { id, service }, portee: 2.2 });
    const bois = hex("#6B4A2E");

    // ---- l'Hotel de la Gare : un petit hotel de passage (hall, une chambre, une douche, un coin repas)
    {
      const H = I.HOTELS.gare; const hh = 3.4; const MUR = hex("#FDF3D9"); const CL = hex("#F1E3C0");
      salle(H.x0, H.x1, H.z0, H.z1, hh, [{ cote: "o", a: 205, l: 3 }, { cote: "s", a: 197, l: 2.4 }], { couleur: MUR });
      B.sol("uni", H.x0 + 0.2, H.x1 - 0.2, H.z0 + 0.2, H.z1 - 0.2, 0.15, 4, hex("#D9C9A3"));
      plafond(H, hh, hex("#FAF6EA"));
      fenetres(H, hh, ["n"]);
      B.boite("uni", H.x0 - 0.1, H.x1 + 0.1, hh - 0.5, hh - 0.1, H.z0 - 0.12, H.z0 + 0.12, { couleur: hex("#15803D"), decor: true });
      cloison("x", 196.2, H.z0 + 0.15, H.z1 - 0.15, [{ a: 204.5, l: 1.6 }], hh, CL);
      // le hall : la reception, un canape, une plante
      comptoir(191.2, 195.2, 200.6, 201.7, hex("#14532D"), hex("#F8FAFC"));
      reception("gare", 193.2, 203, 4);
      canape(190.5, 192.7, 207.2, 208.7, hex("#B45309"), "s");
      B.boite("uni", 194.6, 195.4, 0.15, 0.6, 207.6, 208.4, { couleur: hex("#7C4A21") });
      murs.push({ x0: 194.6, x1: 195.4, z0: 207.6, z1: 208.4 });
      B.boite("uni", 194.45, 195.55, 0.6, 1.7, 207.45, 208.55, { couleur: hex("#15803D"), decor: true });
      // la chambre : le lit (tete a l'est), la douche, la table du service en chambre
      lit(202.4, 202.9, "x", hex("#F8FAFC"), bois);
      service("gare", "dormir", 202.2, 205, "🛏️ Dormir (chambre de l’hôtel)");
      douche(196.6, 206.9);
      service("gare", "doucher", 198.6, 207.5, "🚿 Se laver (salle de bain de la chambre)");
      table(200.4, 207.4, hex("#F1E3C0"));
      service("gare", "manger", 200.4, 205.8, "🍽️ Service en chambre (repas)");
      ajouterEnseigne("🏨 HÔTEL DE LA GARE ★★", "#14532D", "#FEF3C7", H.x0 - 0.45, 3.0, 205, -Math.PI / 2, 5.4, 0.5);
      pieces.push({ ...H, id: "hotel-gare", couleur: "#F59E0B", type: "hotel" });
    }

    // ---- la Residence Lagune (marina) : un hall, un restaurant, trois chambres cote plage
    {
      const H = I.HOTELS.lagune; const hh = 3.8; const MUR = hex("#EAF4FB"); const CL = hex("#D6E9F5");
      salle(H.x0, H.x1, H.z0, H.z1, hh, [{ cote: "n", a: 172, l: 4 }], { couleur: MUR });
      B.sol("uni", H.x0 + 0.2, H.x1 - 0.2, H.z0 + 0.2, H.z1 - 0.2, 0.15, 4, hex("#CBD5E1"));
      B.sol("uni", H.x0 + 0.2, H.x1 - 0.2, 462.1, H.z1 - 0.2, 0.16, 4, hex("#B8A98A"));
      plafond(H, hh, hex("#F8FAFC"));
      fenetres(H, hh, ["o", "e", "s"]);
      B.boite("uni", H.x0 - 0.1, H.x1 + 0.1, hh - 0.55, hh - 0.1, H.z0 - 0.12, H.z0 + 0.12, { couleur: hex("#0EA5E9"), decor: true });
      // les trois chambres : cloison du hall (trois portes) et deux cloisons de separation
      cloison("z", 462, H.x0 + 0.15, H.x1 - 0.15, [{ a: 165, l: 1.8 }, { a: 172.2, l: 1.8 }, { a: 179.2, l: 1.8 }], hh, CL);
      cloison("x", 168.7, 462.1, H.z1 - 0.15, [], hh, CL);
      cloison("x", 175.7, 462.1, H.z1 - 0.15, [], hh, CL);
      for (const [rx0, rx1] of [[161.3, 168.7], [168.7, 175.7], [175.7, 182.7]]) {
        const cx = (rx0 + rx1) / 2;
        lit(cx + 0.8, 470.6, "z", hex("#F8FAFC"), hex("#8B6B43"));
        service("lagune", "dormir", cx + 0.8, 467.7, "🛏️ Dormir (chambre de la résidence)");
        douche(rx0 + 0.45, 463.0);
        service("lagune", "doucher", rx0 + 2.4, 463.6, "🚿 Se laver (salle de bain de la chambre)");
        B.boite("uni", cx - 2.4, cx - 1.2, 0.15, 1.9, 470.9, 472.6, { couleur: hex("#E5E7EB"), decor: true });     // une armoire
        murs.push({ x0: cx - 2.4, x1: cx - 1.2, z0: 470.9, z1: 472.6 });
      }
      // le hall : la reception, un salon, le restaurant (trois tables)
      comptoir(177.6, 181.4, 454.2, 455.3, hex("#0F3460"), hex("#F8FAFC"));
      reception("lagune", 179.5, 457, 4);
      canape(161.7, 165.3, 454.2, 455.4, hex("#0EA5E9"), "n");
      canape(161.7, 162.9, 456.2, 459.6, hex("#0EA5E9"), "o");
      for (const [tx, c] of [[166.5, "#FDE68A"], [172, "#FDE68A"], [177.5, "#FDE68A"]]) table(tx, 459.4, hex(c));
      service("lagune", "manger", 172, 457.3, "🍽️ Service en chambre / restaurant");
      ajouterEnseigne("🛎️ RÉSIDENCE LAGUNE ★★★★", "#0F3460", "#7DD3FC", 172, 3.35, H.z0 - 0.45, Math.PI, 6, 0.7, { neon: true });
      pieces.push({ ...H, id: "hotel-lagune", couleur: "#0EA5E9", type: "hotel" });
    }

    // ---- la Residence du President (Late) : marbre, or, trois suites
    {
      const H = I.HOTELS.president; const hh = 4.4; const NOIR = hex("#23232F"); const OR = hex("#D4A62A"); const CL = hex("#2E2E40");
      salle(H.x0, H.x1, H.z0, H.z1, hh, [{ cote: "e", a: 405, l: 4 }], { couleur: NOIR });
      B.sol("uni", H.x0 + 0.2, H.x1 - 0.2, H.z0 + 0.2, H.z1 - 0.2, 0.15, 4, hex("#34344A"));
      B.sol("uni", 190, H.x1 - 0.2, 403.4, 406.6, 0.16, 4, hex("#9B1C1C"));
      plafond(H, hh, hex("#1A1A26"));
      fenetres(H, hh, ["n", "s"]);
      B.boite("metal", H.x0 - 0.1, H.x1 + 0.1, hh - 0.45, hh - 0.2, H.z0 - 0.14, H.z0 + 0.14, { couleur: OR, decor: true });
      B.boite("metal", H.x0 - 0.1, H.x1 + 0.1, hh - 0.45, hh - 0.2, H.z1 - 0.14, H.z1 + 0.14, { couleur: OR, decor: true });
      cloison("x", 190, H.z0 + 0.15, H.z1 - 0.15, [{ a: 396.6, l: 1.8 }, { a: 405, l: 1.8 }, { a: 413.4, l: 1.8 }], hh, CL);
      cloison("z", 401, H.x0 + 0.15, 189.9, [], hh, CL);
      cloison("z", 410, H.x0 + 0.15, 189.9, [], hh, CL);
      for (const [rz0, rz1] of [[392.3, 401], [401, 410], [410, 417.7]]) {
        const cz = (rz0 + rz1) / 2;
        lit(177.4, cz - 0.5, "x", hex("#7F1D1D"), hex("#3B2A14"));
        service("president", "dormir", 180.2, cz - 0.5, "🛏️ Dormir (suite de la résidence)");
        douche(187.6, rz1 - 1.6, 1.2);
        service("president", "doucher", 187.3, rz1 - 2.3, "🚿 Se laver (salle de bain de la suite)");
        B.boite("uni", 175.4, 177.4, 0.15, 0.55, rz1 - 1.4, rz1 - 0.4, { couleur: hex("#4B5563"), decor: true });
        murs.push({ x0: 175.4, x1: 177.4, z0: rz1 - 1.4, z1: rz1 - 0.4 });
      }
      // le hall dore : la reception, un salon, deux tables de restaurant
      comptoir(192, 197.5, 393.2, 394.4, hex("#111827"), OR);
      reception("president", 194.7, 396.2, 5);
      canape(192, 196, 412.4, 413.9, hex("#7F1D1D"), "s");
      for (const [tx, tz] of [[194.5, 400], [194.5, 409.5]]) table(tx, tz, OR);
      service("president", "manger", 192.5, 404.2, "🍽️ Service en chambre / restaurant");
      for (const px of [193, 198]) for (const pz of [393, 417]) { B.boite("uni", px - 0.3, px + 0.3, 0.15, hh - 0.2, pz - 0.3, pz + 0.3, { couleur: OR }); murs.push({ x0: px - 0.3, x1: px + 0.3, z0: pz - 0.3, z1: pz + 0.3 }); }
      ajouterEnseigne("👑 RÉSIDENCE DU PRÉSIDENT ★★★★★", "#0B0B10", "#FBBF24", H.x1 + 0.45, 3.9, 405, Math.PI / 2, 7.5, 0.7, { neon: true });
      pieces.push({ ...H, id: "hotel-president", couleur: "#FBBF24", type: "hotel" });
    }
  } catch (e) { console.error("hotels", e); }      // une erreur ici ne doit jamais empecher la ville de s'ouvrir

  // ---------- le garage : deux baies ou l'on entre en voiture, ponts elevateurs, pneus, comptoir ; on y repare ses voitures ----------
  {
    const L = V.lieu("garage");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 5; const z1 = L.z1 - 5;
    const cx = (x0 + x1) / 2;
    salle(x0, x1, z0, z1, 5.2, [{ cote: "s", a: cx - 7, l: 6 }, { cote: "s", a: cx + 7, l: 6 }], { couleur: hex("#E2E8F0") });
    B.sol("asphalte", x0 + 0.2, x1 - 0.2, z0 + 0.2, z1 - 0.2, 0.15, 6);
    // les ponts elevateurs (deux colonnes et un bras) dans chaque baie, et des pneus empiles
    for (const dx of [-7, 7]) {
      for (const sx of [-2.2, 2.2]) { B.boite("metal", cx + dx + sx - 0.15, cx + dx + sx + 0.15, 0.15, 3.4, z0 + 7, z0 + 7.3, { couleur: hex("#F59E0B") }); murs.push({ x0: cx + dx + sx - 0.2, x1: cx + dx + sx + 0.2, z0: z0 + 6.9, z1: z0 + 7.4 }); }
      B.boite("metal", cx + dx - 2.2, cx + dx + 2.2, 1.0, 1.2, z0 + 7, z0 + 7.3, { couleur: hex("#94A3B8"), decor: true });
    }
    for (let k = 0; k < 4; k++) { B.boite("uni", x0 + 1, x0 + 2.2, 0.15 + k * 0.4, 0.55 + k * 0.4, z0 + 1, z0 + 2.2, { couleur: hex("#1F2937"), decor: true }); }
    murs.push({ x0: x0 + 1, x1: x0 + 2.2, z0: z0 + 1, z1: z0 + 2.2 });
    // l'etabli et le comptoir d'accueil au fond
    B.boite("uni", cx - 3, cx + 3, 0.15, 1.05, z0 + 1, z0 + 2.4, { couleur: hex("#B45309") });
    murs.push({ x0: cx - 3, x1: cx + 3, z0: z0 + 1, z1: z0 + 2.4 });
    interactifs.push({ x: cx, z: z0 + 3.4, l: 6, h: 1.6, p: 1.6, libelle: "🔧 Garage : réparer ma voiture", action: "garage", portee: 3.2 });
    interactifs.push({ x: cx - 7, z: z0 + 11, l: 5, h: 1.6, p: 5, libelle: "🔧 Baie de réparation : réparer ma voiture", action: "garage", portee: 4 });
    interactifs.push({ x: cx + 7, z: z0 + 11, l: 5, h: 1.6, p: 5, libelle: "🔧 Baie de réparation : réparer ma voiture", action: "garage", portee: 4 });
    B.boite("uni", x0 - 0.15, x1 + 0.15, 4.5, 5.0, z1 - 0.3, z1 + 0.3, { couleur: hex("#F59E0B"), decor: true });
    ajouterEnseigne("🔧 GARAGE AUTO · RÉPARATIONS", "#1F2937", "#FBBF24", cx, 6.7, z1 + 0.45, 0, 15, 1.2, { neon: true });
    pieces.push({ ...L, couleur: "#F59E0B" });
  }

  // ---------- Electro Plus : telephones de toutes les marques, ordinateurs, consoles, televisions ----------
  {
    const L = V.lieu("electro");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 5; const z1 = L.z1 - 5;
    const cx = (x0 + x1) / 2;
    salle(x0, x1, z0, z1, 4.4, [{ cote: "s", a: cx, l: 4 }], { couleur: hex("#C3D5F0") });
    B.sol("uni", x0 + 0.2, x1 - 0.2, z0 + 0.2, z1 - 0.2, 0.15, 4, hex("#E5E9F0"));
    // les vitrines de telephones le long du mur nord (ecrans lumineux), la rangee de televisions a l'ouest
    for (let k = 0; k < 6; k++) {
      const x = x0 + 2.5 + k * 3.7;
      B.boite("uni", x - 1.2, x + 1.2, 0.15, 1.0, z0 + 0.6, z0 + 1.9, { couleur: hex("#1E3A8A") });
      for (let j = 0; j < 5; j++) B.boite("lumineux", x - 1.0 + j * 0.45, x - 0.7 + j * 0.45, 1.0, 1.5, z0 + 1.0, z0 + 1.1, { couleur: hex(["#38BDF8", "#F472B6", "#A3E635", "#FDE047", "#C084FC"][(j + k) % 5]), decor: true });
      murs.push({ x0: x - 1.2, x1: x + 1.2, z0: z0 + 0.6, z1: z0 + 1.9 });
    }
    interactifs.push({ x: cx, z: z0 + 3.8, l: x1 - x0 - 4, h: 1.8, p: 2, libelle: "📱 Téléphones et appareils : le magasin", action: "electro", portee: 3.2 });
    for (let k = 0; k < 3; k++) B.boite("lumineux", x0 + 0.5, x0 + 0.7, 1.2, 3.0, z0 + 6 + k * 4, z0 + 9 + k * 4, { couleur: hex("#0F172A"), decor: true });
    // le comptoir de vente
    B.boite("uni", cx - 4, cx + 4, 0.15, 1.1, z1 - 7, z1 - 5.6, { couleur: hex("#1D4ED8") });
    B.boite("uni", cx - 4.2, cx + 4.2, 1.1, 1.18, z1 - 7.2, z1 - 5.4, { couleur: hex("#E5E7EB"), decor: true });
    murs.push({ x0: cx - 4.2, x1: cx + 4.2, z0: z1 - 7.2, z1: z1 - 5.4 });
    interactifs.push({ x: cx, z: z1 - 4.6, l: 8, h: 1.4, p: 1.8, libelle: "📱 Caisse d’Electro Plus : téléphones, ordinateurs, consoles", action: "electro", portee: 2.6 });
    for (let k = 0; k < 8; k++) B.boite("uni", cx - 4 + k, cx - 3 + k, 3.2, 3.5, z1 - 0.1, z1 + 1.9, { couleur: hex(k % 2 ? "#FFFFFF" : "#2563EB"), decor: true });
    facadeCommerce(x0, x1, z0, z1, 4.4, cx, "#2563EB");
    ajouterEnseigne("📱 ELECTRO PLUS", "#1E3A8A", "#93C5FD", cx, 6.1, z1 + 0.45, 0, 14, 1.2, { neon: true });
    pieces.push({ ...L, couleur: "#2563EB" });
  }

  // ---------- l'animalerie Poil & Plume : cages, aquarium, comptoir ; on y adopte, on y achete tout pour ses animaux ----------
  {
    const L = V.lieu("animalerie");
    const x0 = L.x0 + 4; const x1 = L.x1 - 4; const z0 = L.z0 + 5; const z1 = L.z1 - 5;
    const cx = (x0 + x1) / 2;
    salle(x0, x1, z0, z1, 4.2, [{ cote: "s", a: cx, l: 4 }], { couleur: hex("#F3C7DB") });
    B.sol("uni", x0 + 0.2, x1 - 0.2, z0 + 0.2, z1 - 0.2, 0.15, 4, hex("#F6E7EE"));
    // les cages le long du mur nord : une par espece, avec un petit habitant
    const couleurs = ["#C99A5B", "#E8A24A", "#F4F4F4", "#E3B777", "#4FC3F7", "#5E8A3A", "#9AA0A8"];
    for (let k = 0; k < 7; k++) {
      const x = x0 + 2.4 + k * 3.4;
      B.boite("uni", x - 1.2, x + 1.2, 0.15, 0.7, z0 + 0.6, z0 + 2.4, { couleur: hex("#F9A8D4") });
      B.boite("verre", x - 1.2, x + 1.2, 0.7, 1.9, z0 + 0.6, z0 + 2.4, { couleur: hex("#BAE6FD"), decor: true });
      B.boite("uni", x - 0.35, x + 0.35, 0.7, 1.1, z0 + 1.1, z0 + 1.9, { couleur: hex(couleurs[k]), decor: true });
      murs.push({ x0: x - 1.2, x1: x + 1.2, z0: z0 + 0.6, z1: z0 + 2.4 });
    }
    interactifs.push({ x: cx, z: z0 + 4, l: x1 - x0 - 4, h: 1.8, p: 2, libelle: "🐾 Adopter un animal de compagnie", action: "animalerie", portee: 3.2 });
    // l'aquarium lumineux a l'ouest et les etageres de croquettes
    B.boite("lumineux", x0 + 0.5, x0 + 1.1, 0.8, 2.4, z0 + 8, z0 + 15, { couleur: hex("#38BDF8"), decor: true });
    for (const z of [z0 + 8, z0 + 11, z0 + 14]) { B.boite("uni", x1 - 1.6, x1 - 0.6, 0.15, 2.2, z, z + 2, { couleur: hex("#BE185D") }); murs.push({ x0: x1 - 1.6, x1: x1 - 0.6, z0: z, z1: z + 2 }); }
    // le comptoir (caisse, produits, veterinaire)
    B.boite("uni", cx - 4, cx + 4, 0.15, 1.1, z1 - 7, z1 - 5.6, { couleur: hex("#9D174D") });
    B.boite("uni", cx - 4.2, cx + 4.2, 1.1, 1.18, z1 - 7.2, z1 - 5.4, { couleur: hex("#FDE68A"), decor: true });
    murs.push({ x0: cx - 4.2, x1: cx + 4.2, z0: z1 - 7.2, z1: z1 - 5.4 });
    interactifs.push({ x: cx, z: z1 - 4.6, l: 8, h: 1.4, p: 1.8, libelle: "🛍️ Comptoir : nourriture, jouets, vétérinaire", action: "animalerie", portee: 2.6 });
    // l'auvent a rayures roses et blanches au-dessus de l'entree, deux vitrines et des bacs de fleurs
    for (let k = 0; k < 8; k++) B.boite("uni", cx - 4 + k, cx - 3 + k, 3.1, 3.4, z1 - 0.1, z1 + 1.9, { couleur: hex(k % 2 ? "#FFFFFF" : "#EC4899"), decor: true });
    for (const dx of [-8, 8]) B.boite("uni", cx + dx - 2.6, cx + dx + 2.6, 0.15, 0.7, z1 + 0.3, z1 + 1.1, { couleur: hex("#16A34A"), decor: true });   // bacs de plantes sous les vitrines
    facadeCommerce(x0, x1, z0, z1, 4.2, cx, "#EC4899");
    ajouterEnseigne("🐾 ANIMALERIE POIL & PLUME", "#9D174D", "#FDE68A", cx, 5.9, z1 + 0.45, 0, 14, 1.2, { neon: true });
    pieces.push({ ...L, couleur: "#EC4899" });
  }

  for (const i of ilots) {
    if (i.x0 === 45) continue;
    const lieuIlot = estLieu(i);
    // les cotes des ilots qui longent les rues nord-sud : arbres, lampadaires, buissons
    for (let z = i.z0 + 8; z < i.z1 - 6; z += 14) {
      for (const [x, rot] of [[i.x0 + 1.2, Math.PI / 2], [i.x1 - 1.2, -Math.PI / 2]]) {
        const u = r2();
        if (u < 0.28) { const s = 0.7 + r2() * 0.4; if (!devantEntree(x, z)) { arbres.push({ x, z, s }); obs(x, z, 0.3); } }      // (O1 : jamais un arbre devant la porte d'un lieu ; le tirage est le meme)
        else if (u < 0.4) { lampadaires.push({ x, z, rot }); obs(x, z, 0.15); }
        else if (lieuIlot) continue;                 // les lieux (gare, maquis...) ont leur propre amenagement
        else if (u < 0.47) { const b = { x, z, s: 0.8 + r2() * 0.5, rot: r2() * 6 }; buissons.push(b); obs(x, z, 0.5 * b.s); }
        else if (u < 0.5) { const rb = rot === Math.PI / 2 ? -Math.PI / 2 : Math.PI / 2; bancs.push({ x, z, rot: rb }); obsRect(x, z, rb, 1.7, 0.6); }
        else if (u < 0.54) { poubelles.push({ x, z }); obs(x, z, 0.25); }
      }
    }
    // le long des rues est-ouest : du mobilier de temps en temps (pas devant les lieux)
    for (let x = i.x0 + 9; !lieuIlot && x < i.x1 - 6; x += 15) {
      for (const [z, rot] of [[i.z0 + 1.1, Math.PI], [i.z1 - 1.1, 0]]) {
        const u = r2();
        if (u < 0.05) { bancs.push({ x, z, rot }); obsRect(x, z, rot, 1.7, 0.6); }
        else if (u < 0.1) { poubelles.push({ x, z }); obs(x, z, 0.25); }
        else if (u < 0.14) { const rp = r2() * 6.28; parasols.push({ x, z, rot: rp, couleur: ["#D7263D", "#F59E0B", "#16A34A", "#2563EB", "#9333EA", "#EA580C"][Math.floor(r2() * 6)] }); obs(x, z, 0.45); obs(x + Math.cos(rp) * 0.9, z - Math.sin(rp) * 0.9, 0.55); }
        else if (u < 0.17) { const rm = Math.PI / 2 + (r2() < 0.5 ? 0 : Math.PI); motos.push({ x, z, rot: rm }); obsRect(x, z, rm, 0.6, 1.9); }
        else if (u < 0.22) { const b = { x, z, s: 0.8 + r2() * 0.5, rot: r2() * 6 }; buissons.push(b); obs(x, z, 0.5 * b.s); }
      }
    }
    // un poteau electrique par ilot, au bord sud (les fils courent de poteau en poteau)
    if (!lieuIlot && r2() < 0.8) {
      const x = (i.x0 + i.x1) / 2 + (r2() - 0.5) * 12;
      const z = i.z1 - 0.8;
      poteaux.push({ x, z, rot: Math.PI / 2 });
      obs(x, z, 0.22);
    }
    // les bananiers de la cour (a cote du manguier)
    if (!estLieu(i) && i.x1 - i.x0 - 6 > 26 && i.z1 - i.z0 - 6 > 26) {
      const cx = (i.x0 + i.x1) / 2; const cz = (i.z0 + i.z1) / 2;
      for (let k = 0; k < 4; k++) { const b = { x: cx + Math.cos(k * 1.7 + 0.5) * 3.5, z: cz + Math.sin(k * 1.7 + 0.5) * 3.5, s: 0.55 + r2() * 0.25, rot: r2() * 6 }; bananiers.push(b); obs(b.x, b.z, 0.3); }
    }
  }
  // les carrefours : des feux sur les boulevards, des panneaux « stop » ailleurs, un poteau de plaques de rue (rues.js les peint)
  const panneauxRue = [];
  for (const ru of V.RUES) {
    for (const av of V.AVENUES) {
      if (ru.x < av.x0 || ru.x > av.x1 || av.z < ru.z0 || av.z > ru.z1) continue;
      {
        // au coin sud-est, a 2 m du bord de la chaussee ; si ce coin est DANS un lieu (le poteau se retrouvait au milieu du maquis
        // ou d'une boutique), un autre coin du carrefour, sur le trottoir
        const coins = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => [ru.x + sx * (ru.l / 2 + 2.1), av.z + sz * (av.l / 2 + 2.1)]);
        const [px, pz] = coins.find(([x, z]) => !V.lieuDe(x, z)) || coins[0];
        panneauxRue.push({ x: px, z: pz, ru: ru.nom, av: av.nom });
        B.boite("metal", px - 0.05, px + 0.05, 0, 3.2, pz - 0.05, pz + 0.05, { couleur: hex("#5E6670"), decor: true });
        obs(px, pz, 0.1);
      }
      const grand = ru.l > 12 || av.l > 12;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const x = ru.x + sx * (ru.l / 2 + 0.9);
          const z = av.z + sz * (av.l / 2 + 0.9);
          if (grand) { feux.push({ x, z, rot: Math.atan2(-sx, -sz), groupe: sx * sz > 0 ? 0 : 1 }); obs(x, z, 0.15); }
          else if (r2() < 0.3) { stops.push({ x, z, rot: Math.atan2(-sx, -sz) }); obs(x, z, 0.1); }
        }
      }
    }
  }
  // quatre abribus sur le boulevard Giscard-d'Estaing
  for (const [x, z, rot] of [[222, 180.1, 0], [131, 180.1, 0], [100, 199.9, Math.PI], [270, 199.9, Math.PI]]) {
    abribus.push({ x, z, rot });
    murs.push({ x0: x - 1.8, x1: x + 1.8, z0: z - 0.8, z1: z + 0.8 });
  }

  // les auvents (toile rayee) au-dessus des devantures, et l'ombre des immeubles sur les trottoirs
  for (const a of auvents) {
    const out = 1.3;
    const u = [0, 0, a.l / 1.2, 0, a.l / 1.2, 1, 0, 1];
    if (a.face === "s") B.quad("auvent", [a.cx - a.l / 2, 2.45, a.z1 + out], [a.cx + a.l / 2, 2.45, a.z1 + out], [a.cx + a.l / 2, 3.0, a.z1], [a.cx - a.l / 2, 3.0, a.z1], u, a.col);
    else if (a.face === "n") B.quad("auvent", [a.cx + a.l / 2, 2.45, a.z0 - out], [a.cx - a.l / 2, 2.45, a.z0 - out], [a.cx - a.l / 2, 3.0, a.z0], [a.cx + a.l / 2, 3.0, a.z0], u, a.col);
    else if (a.face === "e") B.quad("auvent", [a.x1 + out, 2.45, a.cz + a.l / 2], [a.x1 + out, 2.45, a.cz - a.l / 2], [a.x1, 3.0, a.cz - a.l / 2], [a.x1, 3.0, a.cz + a.l / 2], u, a.col);
    else B.quad("auvent", [a.x0 - out, 2.45, a.cz - a.l / 2], [a.x0 - out, 2.45, a.cz + a.l / 2], [a.x0, 3.0, a.cz + a.l / 2], [a.x0, 3.0, a.cz - a.l / 2], u, a.col);
  }
  for (const o of ombresMur) {
    const w = 2.6; const y = 0.135;
    // texture : le haut du dessin est le mur (sombre), le bas s'eteint
    if (o.face === "s") B.quad("ombreMur", [o.x0, y, o.z1 + w], [o.x1, y, o.z1 + w], [o.x1, y, o.z1], [o.x0, y, o.z1], [0, 0, 1, 0, 1, 1, 0, 1]);
    else if (o.face === "n") B.quad("ombreMur", [o.x1, y, o.z0 - w], [o.x0, y, o.z0 - w], [o.x0, y, o.z0], [o.x1, y, o.z0], [0, 0, 1, 0, 1, 1, 0, 1]);
    else if (o.face === "e") B.quad("ombreMur", [o.x1 + w, y, o.z1], [o.x1 + w, y, o.z0], [o.x1, y, o.z0], [o.x1, y, o.z1], [0, 0, 1, 0, 1, 1, 0, 1]);
    else B.quad("ombreMur", [o.x0 - w, y, o.z0], [o.x0 - w, y, o.z1], [o.x0, y, o.z1], [o.x0, y, o.z0], [0, 0, 1, 0, 1, 1, 0, 1]);
  }

  // ---------- la mer : plage du port, marina, bouees, iles (voir mer.js) ----------
  const mer = construireMer({ qualite, B, hex, racine, eauTex, murs, obstacles, interactifs, pieces, palmiers, ajouterEnseigne, salle });
  {
    // pas de palmier ni d'obstacle de plage dans la residence Lagune
    const HL = I.HOTELS.lagune;
    const dedans = (x, z) => x > HL.x0 - 1 && x < HL.x1 + 1 && z > HL.z0 - 1 && z < HL.z1 + 1;
    for (let i = palmiers.length - 1; i >= 0; i--) if (dedans(palmiers[i].x, palmiers[i].z)) palmiers.splice(i, 1);
    for (let i = obstacles.length - 1; i >= 0; i--) if (obstacles[i].forme === "cercle" && dedans(obstacles[i].x, obstacles[i].z)) obstacles.splice(i, 1);
  }

  // ---------- les maillages ----------
  // le sol de la foret (voir plus bas) : une herbe plus sombre, a l'ombre des grands arbres
  const FORETS = [
    { x0: V.BORD_LAGUNE + 24, x1: 470, z0: -120, z1: -6 },
    { x0: 406, x1: 470, z0: -6, z1: V.SUD_VILLE - 6 },
  ];
  for (const f of FORETS) B.sol("herbe", f.x0, f.x1, f.z0, f.z1, -0.008, 6, hex("#8FA070"));
  B.maillages(materiaux, racine);
  const matVert = Mat({ vertexColors: true, roughness: 0.88 });
  const matDecor = Mat({ vertexColors: true, roughness: 0.7, metalness: 0.15 });
  const matFeuille = Mat({ vertexColors: true, roughness: 0.88, side: DoubleSide });      // palmes et feuilles de bananier : des bandes vues des deux cotes
  const tinte = () => new Color().setHSL(0.3, 0, 0.82 + r2() * 0.18);
  const cuisson = creerCuisson();
  const det = qualite === "haute" ? 1 : 0;           // le detail des feuillages (les telephones en ont moins)
  // les arbres : manguiers (les plus nombreux), flamboyants, neems ; deux variantes de chaque
  const FL = PV?.flore ? PV.flore(det) : null;      // la flore de la ville (sapins, cerisiers, cactus...) a la place des manguiers et palmiers
  const especes = FL ? FL.especes : { manguier: [geoManguier(1, det), geoManguier(2, det)], flamboyant: [geoFlamboyant(1, det), geoFlamboyant(2, det)], neem: [geoNeem(1, det), geoNeem(2, det)] };
  const parEspece = Object.fromEntries(Object.keys(especes).map((k) => [k, [[], []]]));
  for (const a of arbres) {
    const u = r2();
    const k = FL ? FL.choix(u, a.s) : a.s >= 1.25 ? "manguier" : u < 0.22 ? "flamboyant" : u < 0.5 ? "neem" : "manguier";
    parEspece[k][r2() < 0.5 ? 0 : 1].push({ ...a, rot: r2() * 6.28, s: a.s * (0.9 + r2() * 0.35), couleur: tinte() });
  }
  // ---------- la foret (facon foret du Banco) : une ceinture boisee au nord et a l'est de la ville ----------
  // Des geants (fromagers) qui font la canopee, des arbres moyens dessous, un sous-bois de buissons ; les rues qui
  // arrivent au bord de la ville continuent en allees dans la foret (on n'y plante rien). Plus clairsemee sur telephone.
  const alleesNord = V.VOIES.filter((v) => v.z0 <= 1).map((v) => [v.x0 - 4, v.x1 + 4]);
  const alleesEst = V.VOIES.filter((v) => v.x1 >= V.LOCAL.x1 - 1).map((v) => [v.z0 - 4, v.z1 + 4]);
  const dansAllee = (x, z) => (z < 2 && alleesNord.some(([a, b]) => x > a && x < b)) || (x > V.LOCAL.x1 - 2 && alleesEst.some(([a, b]) => z > a && z < b));
  const pas = qualite === "haute" ? 9 : 12;          // (environ 900 arbres sur ordinateur, 500 sur telephone)
  const rf = tirage(777);
  // (modeles legers, meme sur ordinateur ; dans les autres villes, la foret est faite de LEUR flore : sapins, cactus...)
  const parForet = FL ? Object.fromEntries(Object.keys(especes).map((k) => [k, [[], []]])) : { manguier: [[], []], flamboyant: [[], []], neem: [[], []], fromager: [[], []] };
  const buissonsForet = [];
  for (const f of FORETS) {
    for (let x = f.x0 + pas / 2; x < f.x1; x += pas) {
      for (let z = f.z0 + pas / 2; z < f.z1; z += pas) {
        const px = x + (rf() - 0.5) * pas * 0.8;
        const pz = z + (rf() - 0.5) * pas * 0.8;
        if (dansAllee(px, pz)) continue;
        const u = rf();
        const k = FL ? FL.choix(rf(), u < 0.25 ? 1.3 : 1) : u < 0.25 ? "fromager" : u < 0.7 ? "manguier" : u < 0.9 ? "neem" : "flamboyant";
        parForet[k][rf() < 0.5 ? 0 : 1].push({ x: px, z: pz, rot: rf() * 6.28, s: (k === "fromager" ? 0.8 : 1.0) + rf() * 0.45, couleur: tinte() });
        obstacles.push({ forme: "cercle", x: px, z: pz, r: k === "fromager" ? 0.6 : 0.35 });
        if (rf() < 0.85) buissonsForet.push({ x: px + (rf() - 0.5) * pas, z: pz + (rf() - 0.5) * pas, s: 1.1 + rf() * 1.2, rot: rf() * 6 });
      }
    }
  }
  const sousBois = [0, 1].map((v) => buissonsForet.filter((b, n) => n % 2 === v && !dansAllee(b.x, b.z)).map((b) => ({ ...b, couleur: tinte() })));

  // (les arbres et les buissons a part : quand les arbres realistes sont charges, ils prennent leur place ; le
  // fromager simple est un manguier agrandi)
  const cuissonArbres = creerCuisson(CELLULE);      // (memes cellules que les arbres realistes : voir le niveau de detail)
  for (const [k, variantes] of [...Object.entries(parEspece), ...Object.entries(parForet)]) {
    variantes.forEach((liste, v) => liste.length && cuissonArbres.ajouter(k === "fromager" ? especes.manguier[v] : especes[k][v], matVert, k === "fromager" ? liste.map((p) => ({ ...p, s: p.s * 1.9 })) : liste));
  }
  // les palmiers de la promenade du quai
  const geosPalmier = FL ? FL.palmiers : [geoPalmier(1), geoPalmier(2)];
  const parPalmier = [0, 1].map((v) => palmiers.filter((_, n) => n % 2 === v).map((p) => ({ ...p, s: p.s * 1.05, couleur: tinte() })));
  [0, 1].forEach((v) => cuissonArbres.ajouter(geosPalmier[v], matFeuille, parPalmier[v]));
  const geoB = [geoBuisson(1, det), geoBuisson(2, det)];
  const parBuisson = [0, 1].map((v) => buissons.filter((_, n) => n % 2 === v).map((p) => ({ ...p, couleur: tinte() })));
  [0, 1].forEach((v) => cuissonArbres.ajouter(geoB[v], matVert, [...parBuisson[v], ...sousBois[v]]));

  const listeBananiers = bananiers.map((p) => ({ ...p, couleur: tinte() }));
  if (!FL || FL.bananiers) cuissonArbres.ajouter(FL ? FL.bananiers : geoBananier(1), matFeuille, listeBananiers);
  let lodArbres = null;
  const arbresSimples = new Group();
  racine.add(arbresSimples);
  cuissonArbres.finir(arbresSimples);
  // les arbres realistes (vraie ecorce, feuilles photographiees, vent) : charges apres l'entree, a la place des
  // arbres simples ; en qualite economie, ou si le chargement echoue, les arbres simples restent
  if (qualite !== "economie" && !FL) {
    Promise.all([chargerArbres({ leger: qualite !== "haute" }), qualite === "haute" ? chargerArbres({ leger: true }) : null]).then(([modeles, legers]) => {
      const g = new Group();
      const poser = (variantes, listes) => listes.forEach((liste, v) => {
        const m = variantes[v % variantes.length];
        instances(g, m.tronc, m.matTronc, liste, true);
        instances(g, m.feuilles, m.matFeuilles, liste, true);
      });
      for (const [k, listes] of Object.entries(parEspece)) poser(modeles[k], listes);
      for (const [k, listes] of Object.entries(parForet)) poser((legers || modeles)[k], listes);
      poser(modeles.buisson, parBuisson);
      poser((legers || modeles).buisson, sousBois);
      // palmiers et bananiers realistes (dessines ici, voir vegetation.js), deux formes de chaque
      const mp = matieresPalmiers();
      const palm = [geosPalmierReel(1), geosPalmierReel(2)].map((q) => ({ ...q, matTronc: mp.matStipe, matFeuilles: mp.matPalme }));
      poser(palm, parPalmier.map((l) => l.map((p) => ({ ...p, s: p.s * 0.95 }))));
      const ban = geosBananier(1);
      poser([{ ...ban, matTronc: mp.matTroncBananier, matFeuilles: mp.matBananier }], [listeBananiers]);
      racine.add(g);
      // le niveau de detail : dans un rayon autour de la camera, les arbres realistes ; au-dela, les
      // arbres simples de la meme cellule. Sans cela, la foret et la ville feraient 16 millions de triangles.
      const proches = [];
      g.traverse((o) => { if (o.isInstancedMesh) proches.push(o); });
      const loins = arbresSimples.children.filter((o) => o.isMesh);
      const R = qualite === "haute" ? 110 : 70;
      let derniere = { x: Infinity, z: Infinity };
      lodArbres = (cx, cz) => {
        if (Math.hypot(cx - derniere.x, cz - derniere.z) < 8) return;
        derniere = { x: cx, z: cz };
        const pres = new Set();
        const cellules = new Set([...proches, ...loins].map((o) => o.userData.cellule));
        for (const c of cellules) {
          const [i, j] = c.split(",").map(Number);
          const dx = Math.max(i * CELLULE - cx, 0, cx - (i + 1) * CELLULE);
          const dz = Math.max(j * CELLULE - cz, 0, cz - (j + 1) * CELLULE);
          if (Math.hypot(dx, dz) < R) pres.add(c);
        }
        for (const o of proches) o.visible = pres.has(o.userData.cellule);
        for (const o of loins) o.visible = !pres.has(o.userData.cellule);
      };
    }).catch((e) => console.warn("ville : arbres realistes indisponibles, arbres simples gardes", e));
  }
  // lampadaires : un mat, une crosse et une lampe qui s'allume la nuit
  cuisson.ajouter(geoLampadaire(), matDecor, lampadaires);
  const matLampe = new MeshBasicMaterial({ color: "#5E5A50" });
  instances(racine, geoLampe(), matLampe, lampadaires, false);
  // la nuit, une flaque de lumiere chaude au pied de chaque lampadaire et un halo autour de la lampe (disques additifs : aucune vraie lampe a calculer)
  // (une lumiere qui s'eteint doucement vers le bord : un disque uni faisait une pastille orange posee sur le trottoir)
  const geoFlaque = new CircleGeometry(4.6, 32);
  geoFlaque.rotateX(-Math.PI / 2);
  const flaqueTex = toile(64, 64, (g) => {
    const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, "rgba(255,255,255,1)");
    d.addColorStop(0.45, "rgba(255,255,255,0.55)");
    d.addColorStop(0.8, "rgba(255,255,255,0.12)");
    d.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = d;
    g.fillRect(0, 0, 64, 64);
  }, false);
  const matFlaques = new MeshBasicMaterial({ map: flaqueTex, color: "#FFC46B", transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: true });
  const groupesNuit = [];
  groupesNuit.push(instances(racine, geoFlaque, matFlaques, lampadaires.map((l) => ({ x: l.x + Math.sin(l.rot) * 1.4, z: l.z + Math.cos(l.rot) * 1.4, y: 0.14 })), false));
  const geoHalo = new PlaneGeometry(3.4, 3.4);
  const geoHalo2 = geoHalo.clone();
  geoHalo2.rotateY(Math.PI / 2);
  const matHalo = new MeshBasicMaterial({ map: haloTex, color: "#FFD28A", transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: true, side: DoubleSide });
  for (const g of [geoHalo, geoHalo2]) groupesNuit.push(instances(racine, g, matHalo, lampadaires.map((l) => ({ x: l.x + Math.sin(l.rot) * 1.15, z: l.z + Math.cos(l.rot) * 1.15, y: 6.2 })), false));
  // poteaux electriques et fils (de poteau en poteau, avec leur creux)
  cuisson.ajouter(geoPoteau(), matDecor, poteaux);
  {
    const rangs = new Map();
    for (const p of poteaux) { const k = Math.round(p.z); if (!rangs.has(k)) rangs.set(k, []); rangs.get(k).push(p); }
    const pos = [];
    for (const liste of rangs.values()) {
      liste.sort((a, b) => a.x - b.x);
      for (let n = 0; n + 1 < liste.length; n++) {
        const a = liste[n]; const b = liste[n + 1];
        if (b.x - a.x > 75) continue;
        for (const [dz, y] of [[-0.95, 8.3], [0, 8.3], [0.95, 8.3], [-0.6, 7.3], [0.6, 7.3]]) {
          let px = a.x; let py = y; let pz = a.z + dz;
          for (let s = 1; s <= 8; s++) {
            const t = s / 8;
            const qx = a.x + (b.x - a.x) * t;
            const qz = a.z + dz + (b.z - a.z) * t;
            const qy = y - 0.9 * (1 - (2 * t - 1) ** 2);
            pos.push(px, py, pz, qx, qy, qz);
            px = qx; py = qy; pz = qz;
          }
        }
      }
    }
    if (pos.length) {
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
      const fils = new LineSegments(g, new LineBasicMaterial({ color: "#15171A", fog: true }));
      fils.frustumCulled = false;
      racine.add(fils);
    }
  }
  // mobilier de rue
  cuisson.ajouter(geoBanc(), matDecor, bancs);
  cuisson.ajouter(geoPoubelle(), matDecor, poubelles);
  cuisson.ajouter(geoPanneauStop(), matDecor, stops);
  cuisson.ajouter(geoAbribus(), matDecor, abribus);
  cuisson.ajouter(geoMotoGaree(), matDecor, motos);
  cuisson.ajouter(geoParasolPied(), matDecor, parasols.map((p) => ({ ...p, couleur: null })));
  cuisson.ajouter(geoParasolToile(), matDecor, parasols);
  // les feux tricolores : le mat, et trois lentilles qui s'allument chacune son tour
  cuisson.ajouter(geoFeu(), matDecor, feux);
  const lentille = new CylinderGeometry(0.1, 0.1, 0.05, 12);
  lentille.rotateX(Math.PI / 2);
  const lentilles = ["rouge", "orange", "vert"].map((nom, k) => {
    const m = new InstancedMesh(lentille, new MeshBasicMaterial({ color: "#FFFFFF" }), Math.max(1, feux.length));
    const o = new Object3D();
    feux.forEach((f, n) => {
      o.position.set(f.x + Math.sin(f.rot) * 3.17, 4.15 - k * 0.25, f.z + Math.cos(f.rot) * 3.17);
      o.rotation.set(0, f.rot, 0);
      o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
      m.setColorAt(n, new Color("#222222"));
    });
    m.count = feux.length;
    m.frustumCulled = false;
    racine.add(m);
    return m;
  });
  const COULEURS_FEU = [["#FF2B2B", "#3A1010"], ["#FFB300", "#3A2A08"], ["#2BD96B", "#0E3A1F"]];
  let etatFeux = "";
  const majFeux = (t) => {
    // un cycle de 30 s : 12 s vert, 3 s orange, 15 s rouge (l'autre sens est decale de 15 s)
    const phase = (g) => { const u = (t + g * 15) % 30; return u < 12 ? 2 : u < 15 ? 1 : 0; };
    const cle = `${phase(0)}${phase(1)}`;
    if (cle === etatFeux || !feux.length) return;
    etatFeux = cle;
    feux.forEach((f, n) => {
      const allume = phase(f.groupe);
      for (let k = 0; k < 3; k++) { lentilles[k].setColorAt(n, new Color(COULEURS_FEU[k][k === allume ? 0 : 1])); lentilles[k].instanceColor.needsUpdate = true; }
    });
  };
  cuisson.finir(racine);
  // les ombres douces : sous les arbres et sous les voitures (aussi pour les telephones, qui n'ont pas d'ombre du soleil)
  const matOmbre = materiaux.ombre;
  matOmbre.opacity = qualite === "haute" ? 0.55 : 0.9;
  const geoOmbreArbre = new PlaneGeometry(1, 1);
  geoOmbreArbre.rotateX(-Math.PI / 2);
  instances(racine, geoOmbreArbre, matOmbre, [...arbres.map((a) => ({ x: a.x, z: a.z, y: 0.14, s: 5.2 * a.s })), ...bananiers.map((a) => ({ x: a.x, z: a.z, y: 0.14, s: 2.6 * a.s })), ...palmiers.map((a) => ({ x: a.x, z: a.z, y: 0.14, s: 3.2 * a.s }))], false);
  const geoOmbreVoiture = new PlaneGeometry(2.7, 5.3);
  geoOmbreVoiture.rotateX(-Math.PI / 2);
  instances(racine, geoOmbreVoiture, matOmbre, voitures.map((v) => ({ x: v.x, z: v.z, y: (v.y || 0) + (v.y ? 0.02 : 0.045), rot: v.rot, voiture: v })), false, (p, im, i, m) => { p.voiture.__ombre = { im, i, m }; });
  // voitures garees (une caisse et un habitacle)
  // les voitures : des silhouettes tout de suite, puis les vrais modeles des qu'ils arrivent (un appel de dessin par modele)
  const silhouettes = instances(racine, geoVoiture(), new MeshStandardMaterial({ color: "#C9CED6", roughness: 0.4, metalness: 0.4 }), voitures);
  import("./conduite.js").then(async ({ geometrieVehicule }) => {
    const groupes = new Map();
    for (const v of voitures) {
      const cle = `${v.modele || "sedan"}:${v.longueur || 4.3}`;
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push(v);
    }
    let faits = 0;
    for (const [cle, liste] of groupes) {
      const [modele, longueur] = cle.split(":");
      const g = await geometrieVehicule(modele, Number(longueur));
      if (!g) continue;
      const mat = g.materiau.clone();
      mat.roughness = 0.45;
      mat.metalness = 0.25;
      instances(racine, g.geometrie, mat, liste, true, (p, im, i, m) => { p.__voiture = { im, i, m }; if (p.pris) cacherVoiture(p, true); });
      faits++;
    }
    if (faits) silhouettes?.removeFromParent();
  }).catch(() => { /* on garde les silhouettes */ });
  // les voitures de la rue prises (volees) disparaissent ; elles reviennent a leur place quelques minutes plus tard
  const ZERO = new Matrix4().makeScale(0, 0, 0);
  const cacherVoiture = (v, oui) => {
    for (const k of ["__voiture", "__ombre"]) {
      const e = v[k];
      if (!e) continue;
      e.im.setMatrixAt(e.i, oui ? ZERO : e.m);
      e.im.instanceMatrix.needsUpdate = true;
    }
    const o = plan.obstacles.find((q) => q.voiture === v);
    if (o) o.off = oui;
  };
  const geoCiterne = new CylinderGeometry(0.7, 0.7, 1.4, 10);
  geoCiterne.translate(0, 0.7, 0);
  instances(racine, geoCiterne, new MeshStandardMaterial({ color: "#1F2023", roughness: 0.6 }), citernes);
  // les enseignes des lieux (une texture chacune), lumineuses la nuit
  const neons = [];
  for (const e of enseignesLieux) {
    // deux faces dos a dos (une seule face DoubleSide se lit a l'envers de l'autre cote), fondues en UN maillage : on lit
    // l'enseigne dans le bon sens des deux cotes pour un seul appel de dessin
    const mat = new MeshBasicMaterial({ map: e.tex, toneMapped: !e.neon });
    const avant = new PlaneGeometry(e.l, e.hh);
    avant.translate(0, e.hh / 2, 0);
    const arriere = avant.clone();
    avant.rotateY(e.rot);
    avant.translate(e.x - Math.sin(e.rot) * 0.012 * -1, e.y, e.z - Math.cos(e.rot) * 0.012 * -1);
    arriere.rotateY(e.rot + Math.PI);
    arriere.translate(e.x - Math.sin(e.rot) * 0.012, e.y, e.z - Math.cos(e.rot) * 0.012);
    const g = mergeGeometries([avant.toNonIndexed(), arriere.toNonIndexed()], false);
    g.computeBoundingSphere();
    const m = new Mesh(g, mat);
    m.matrixAutoUpdate = false;
    racine.add(m);
    if (e.neon) neons.push(m);
  }

  // l'eau de la piscine (son niveau : 0,25 m sous le bord)
  const Bq = V.BASSIN;
  // une eau qui vit : plus claire sur les bords, des reflets qui ondulent, des caustiques, les lignes noires des couloirs
  // au fond (sur telephone en mode economie : une eau unie)
  const eauxAnimees = [];
  const materiauEau = (couloirs) => {
    if (qualite === "economie") return new MeshBasicMaterial({ color: "#3FB8E8", transparent: true, opacity: 0.88, depthWrite: false });
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { temps: { value: 0 }, couloirs: { value: couloirs } },
      vertexShader: "varying vec2 vUv; varying vec3 vMonde; void main(){ vUv = uv; vec4 m = modelMatrix * vec4(position, 1.0); vMonde = m.xyz; gl_Position = projectionMatrix * viewMatrix * m; }",
      fragmentShader: `uniform float temps; uniform float couloirs; varying vec2 vUv; varying vec3 vMonde;
        float caustique(vec2 p, float t){ vec2 q = p * 1.5; float c = 0.0;
          for (int i = 0; i < 3; i++) { q = vec2(q.x + sin(q.y * 1.7 + t * 0.8) * 0.6, q.y + cos(q.x * 1.3 - t * 0.7) * 0.6); c += abs(sin(q.x * 2.0) * sin(q.y * 2.0)); }
          return pow(1.0 - c / 3.0, 3.0); }
        void main(){
          vec2 p = vMonde.xz;
          float bord = min(min(vUv.x, 1.0 - vUv.x) * 24.0, min(vUv.y, 1.0 - vUv.y) * 18.0);
          vec3 c = mix(vec3(0.30, 0.84, 0.95), vec3(0.03, 0.43, 0.68), smoothstep(0.0, 1.0, bord) * 0.8);
          float l = fract(vUv.y * couloirs);
          if (abs(l - 0.5) < 0.035 && vUv.x > 0.07 && vUv.x < 0.93) c *= 0.55;
          if (vUv.x > 0.06 && vUv.x < 0.075 && abs(l - 0.5) < 0.12) c *= 0.55;
          if (vUv.x < 0.94 && vUv.x > 0.925 && abs(l - 0.5) < 0.12) c *= 0.55;
          c += vec3(0.85, 0.97, 1.0) * caustique(p, temps) * 0.3;
          float s = sin(p.x * 3.1 + temps * 1.6) * sin(p.y * 2.7 - temps * 1.2);
          c += vec3(0.95, 0.98, 1.0) * smoothstep(0.86, 1.0, s) * 0.3;
          gl_FragColor = vec4(c, 0.9);
          gl_FragColor = sRGBTransferEOTF(gl_FragColor);
          #include <colorspace_fragment>
        }`,
    });
    eauxAnimees.push(m);
    return m;
  };
  const eauPiscine = new Mesh(new PlaneGeometry(Bq.x1 - Bq.x0, Bq.z1 - Bq.z0), materiauEau(Bq.couloirs));
  const matBassin = materiauEau(0);
  for (const b of bassinsVilla) {
    const e = new Mesh(new PlaneGeometry(b.x1 - b.x0, b.z1 - b.z0), matBassin);
    e.rotation.x = -Math.PI / 2;
    e.position.set((b.x0 + b.x1) / 2, 0.44, (b.z0 + b.z1) / 2);
    e.renderOrder = 2;
    racine.add(e);
  }
  eauPiscine.renderOrder = 2;
  eauPiscine.rotation.x = -Math.PI / 2;
  eauPiscine.position.set((Bq.x0 + Bq.x1) / 2, -0.01, (Bq.z0 + Bq.z1) / 2);   // juste au-dessus du sol de la ville (-0,02), sinon il cacherait l'eau
  racine.add(eauPiscine);

  // le decor propre a la ville (marche de nuit, gratte-ciel de fond, sapins...) : ses obstacles comptent dans les collisions
  const extraTheme = PV?.decorSup ? PV.decorSup({ racine, Mat, hex, obstacles, murs, interactifs, pieces, qualite, tirage, V, OX, OZ, Group, Mesh, scene, batiments, telephone: Boolean(moteur.telephone) }) : null;

  // ---------- les collisions de la ville ----------
  const gele = Boolean(PV?.gele);                // le lac gele : on y marche (le theme dessine la glace)
  const G = (m) => ({ x0: m.x0 + OX, x1: m.x1 + OX, z0: m.z0 + OZ, z1: m.z1 + OZ });
  // la lagune : on ne marche pas sur l'eau (sauf sur le pont)
  const lagune = [
    { x0: V.LOCAL.x0, x1: V.BORD_LAGUNE, z0: V.LOCAL.z0, z1: V.PONT.z - V.PONT.l / 2 },
    { x0: V.LOCAL.x0, x1: V.BORD_LAGUNE, z0: V.PONT.z + V.PONT.l / 2, z1: V.BAIGNADE.z0 },
    { x0: V.LOCAL.x0, x1: V.BORD_LAGUNE, z0: V.BAIGNADE.z1, z1: V.SUD_VILLE },
    { x0: V.LOCAL.x0, x1: V.BAIGNADE.x0, z0: V.BAIGNADE.z0, z1: V.BAIGNADE.z1 },     // le large : on ne nage pas plus loin
    { x0: V.LOCAL.x0, x1: V.LOCAL.x0 + 1.5, z0: V.PONT.z - V.PONT.l / 2, z1: V.PONT.z + V.PONT.l / 2 },
  ];
  // les jetees et plateformes que le theme bati sur l'eau (Soléra, Mizukaze, Rocamar) : on perce la lagune a ces endroits
  const percer = (rects, trous) => trous.reduce((reste, t) => reste.flatMap((r) => {
    if (t.x1 <= r.x0 || t.x0 >= r.x1 || t.z1 <= r.z0 || t.z0 >= r.z1) return [r];
    const out = [];
    if (t.z0 > r.z0) out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: t.z0 });
    if (t.z1 < r.z1) out.push({ x0: r.x0, x1: r.x1, z0: t.z1, z1: r.z1 });
    const a = Math.max(r.z0, t.z0); const b = Math.min(r.z1, t.z1);
    if (t.x0 > r.x0) out.push({ x0: r.x0, x1: t.x0, z0: a, z1: b });
    if (t.x1 < r.x1) out.push({ x0: t.x1, x1: r.x1, z0: a, z1: b });
    return out;
  }), rects);
  const lagunePercee = gele ? [lagune[4]] : percer(lagune, extraTheme?.ouvertures || []);
  const plan = {
    pas: 0.8,
    limites: { ...V.ZONE },
    limitesGrille: { x0: V.ZONE.x0, x1: V.ZONE.x1, z0: V.ZONE.z0, z1: V.ZONE.z0 + V.SUD_VILLE },      // la grille de marche (clic pour aller quelque part) ne couvre que la ville
    depart: { ...V.ARRIVEE_MONDE },
    murs: [...murs, ...lagunePercee].map(G),
    obstacles: obstacles.map((o) => ({ ...o, x: o.x + OX, z: o.z + OZ, rot: o.rot || 0 })),
    // les trottoirs et les ilots : 12 cm au-dessus de la chaussee
    eaux: [...(gele ? [] : [{ x0: V.BAIGNADE.x0 + OX, x1: V.BAIGNADE.x1 + OX, z0: V.BAIGNADE.z0 + OZ, z1: V.BAIGNADE.z1 + OZ }]), ...mer.eaux.map(G)],
    pasEau: mer.pasEau.map(G),
    rampes: [...(extraTheme?.rampes || []).map((r) => ({ ...r, x: r.x + OX, z: r.z + OZ })), { type: "pente", x: 28 + OX, z: 315 + OZ, rot: 0, l: 14, p: 30, h0: -0.9, h1: 0.12 }, ...mer.rampes.map((r) => ({ ...r, x: r.x + OX, z: r.z + OZ })), ...ilots.map((i) => ({ type: "estrade", x: (i.x0 + i.x1) / 2 + OX, z: (i.z0 + i.z1) / 2 + OZ, rot: 0, l: i.x1 - i.x0, p: i.z1 - i.z0, h: 0.12 }))],
    piscine: { x: (Bq.x0 + Bq.x1) / 2 + OX, z: (Bq.z0 + Bq.z1) / 2 + OZ, largeur: Bq.x1 - Bq.x0, profondeur: Bq.z1 - Bq.z0 },
    // la porte de Late : fermee a ceux qui n'ont pas 1 000 000 F (le jeu l'ouvre selon le compte, voir vieville.js)
    portes: [{ id: "late", x: V.LATE.x1 + OX, z: V.LATE.porte.z + OZ, axe: "x", largeur: V.LATE.porte.l }],
  };
  const collisions = new Collisions(plan);
  // l'herbe en 3D sur les pelouses, autour du joueur (ordinateur : dense ; telephone : plus clairsemee et moins loin)
  const herbe3d = qualite === "economie" ? null : creerHerbe(racine, zonesHerbe, qualite === "haute" ? { nombre: 9000, rayon: 32, pas: 0.6 } : { nombre: 3500, rayon: 20, pas: 0.7 });

  // ---------- le jour et la nuit ----------
  const ciel = creerCiel();
  ciel.visible = false;
  scene.add(ciel);
  const brume = new Fog("#CFE3F2", 110, 430);
  // le showroom : des voitures qui tournent sur leurs plateaux et changent (tout le catalogue, nouvelles voitures comprises)
  const showroom = creerShowroom({ racine, plateaux: plateauxShowroom, camera: () => ({ x: moteur.camera.position.x - OX, z: moteur.camera.position.z - OZ }) });
  // chaque image : l'eau qui bouge, les nuages, les feux tricolores
  const maj = (dt, t) => {
    showroom.maj(dt);
    tempsEau.t = t;
    eauHoule?.maj(t);
    eauTex.offset.x = (t * 0.004) % 1;
    eauTex.offset.y = (t * 0.0025) % 1;
    for (const m of eauxAnimees) m.uniforms.temps.value = t;
    ecume.material.opacity = 0.45 + Math.sin(t * 1.3) * 0.15;
    ciel.material.uniforms.temps.value = t;
    majVent(t);
    if (racine.visible) {
      const cx = moteur.camera.position.x - OX;
      const cz = moteur.camera.position.z - OZ;
      herbe3d?.maj(cx, cz);
      lodArbres?.(cx, cz);
    }
    majFeux(t);
    for (const a of animFete) a(dt, t);
    mer.maj(dt, t);
  };
  // le jour et la nuit (toutes les 2 secondes) : devantures et enseignes allumees, halos des lampadaires
  const nuiter = (nuit, aube) => {
    for (const [k, m] of Object.entries(materiaux)) if (k.startsWith("facade")) m.emissiveIntensity = nuit * 1.1;
    materiaux.boutique.emissiveIntensity = nuit * 0.95;
    matHalo.opacity = nuit * 0.85;
    mer.nuiter(nuit);
    for (const g of groupesNuit) if (g) g.visible = nuit > 0.03;           // de jour, halos et flaques ne sont pas dessines
    ciel.material.uniforms.aube.value = aube;
    ombresOpacite(nuit);
  };
  const ombresOpacite = (nuit) => { matOmbre.opacity = (qualite === "haute" ? 0.55 : 0.9) * (1 - nuit * 0.8); materiaux.ombreMur.opacity = 0.8 * (1 - nuit * 0.7); };
  // (integration 31/10) les quartiers propres a chaque ville (pays-specifiques) ont pris presque tous les ilots d'immeubles ordinaires :
  // il restait 2 facades pour les ecrans geants. Les grands batiments hauts des lieux en portent aussi (la face sur rue seule est
  // gardee par ecrans-geants.js : banque face nord, CHU faces est et ouest, Institut Horizon face nord)
  {
    const Lb = V.lieu("banque"); const Lc = V.lieu("chu"); const Bi = V.INSTITUT.batiment;
    const bat = (face, x0, x1, z0, z1, haut) => facadesPub.push({ face, x0, x1, z0, z1, haut, boulevard: surBoulevard(face, x0, x1, z0, z1) });
    bat("n", Lb.x0 + 5, Lb.x1 - 5, Lb.z0 + 4, Lb.z1 - 9, 9.6);
    for (const face of ["e", "o"]) bat(face, Lc.x0 + 4, Lc.x1 - 4, Lc.z0 + 9, Lc.z1 - 4, 16);
    bat("n", Bi.x0, Bi.x1, Bi.z0, Bi.z1, 16.8);
  }
  return {
    casino3D, racine, collisions, plan, interactifs, extraTheme, pieces, surfaces, kiosques: kiosquesSignes, ciel, brume, materiaux, neons, lampadaires, eau, drapeau, maj, nuiter, cacherVoiture,
    herbe: herbe3d,                      // (maison.js : pas d'herbe sous les maisons construites)
    voituresDecor: voitures.filter((v) => v.vol),
    facadesPub, panneauxRue,
    audit: globalThis.__AUDIT_BOITES__ ? { foret: Object.values(parForet).flat(2).map((p) => ({ x: p.x, z: p.z })), arbres, palmiers, lampadaires, voitures, bancs, poubelles, stops, abribus, motos, parasols, feux, poteaux, bananiers, buissons } : undefined,   // outils/audit_collisions.mjs
    occultants: B.occultants.map((b) => ({ ...b, x0: b.x0 + OX, x1: b.x1 + OX, z0: b.z0 + OZ, z1: b.z1 + OZ })),
    lampes: matLampe,
    flaques: matFlaques,
  };
}

// ---------------------------------------------------------------- le nom de l'endroit (en haut de l'ecran)
export function nomDeLEndroit(ville, x, z) {
  const l = V.versLocal(x, z);
  const p = ville.pieces.find((q) => l.x >= q.x0 && l.x <= q.x1 && l.z >= q.z0 && l.z <= q.z1);
  if (p) return { id: `ville:${p.id}`, nom: p.nom, couleur: p.couleur, ville: true, lieu: true };
  const v = V.voieDe(l.x, l.z);
  if (v) return { id: `ville:${v.nom}`, nom: `${NOM_VILLE} · ${v.nom}`, couleur: "#F59E0B", ville: true };
  if (l.x < V.BORD_LAGUNE + 25) return { id: "ville:quai", nom: `${NOM_VILLE} · ${V.RUES[0].nom}`, couleur: "#0EA5E9", ville: true };
  return { id: "ville:quartier", nom: NOM_VILLE, couleur: "#F59E0B", ville: true };
}

// La carte de la ville pour la mini-carte : le meme format que le plan de la villa (en coordonnees du monde).
export function planCarte(ville) {
  return {
    limites: { ...V.ZONE },
    zones: [
      ...V.VOIES.map((v) => ({ id: "voie", nom: "", x0: v.x0 + OX, x1: v.x1 + OX, z0: v.z0 + OZ, z1: v.z1 + OZ })),
      { id: "piscine", nom: "", x0: V.LOCAL.x0 + OX, x1: V.BORD_LAGUNE + OX, z0: OZ, z1: V.LOCAL.z1 + OZ },
    ],
    pieces: ville.pieces.filter((p) => V.LIEUX.some((l) => l.id === p.id)).map((p) => ({ ...p, x0: p.x0 + OX, x1: p.x1 + OX, z0: p.z0 + OZ, z1: p.z1 + OZ, nom: p.nom.replace(/\s*\(.*\)$/, "") })),
    murs: [],
    lieux: V.LIEUX.map((l) => ({ id: l.id, nom: l.nom, x: l.entree.x + OX, z: l.entree.z + OZ })),
  };
}
