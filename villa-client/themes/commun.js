// Ce que partagent les themes des villes (neige, asie, ameriques) : de la geometrie coloree a la main (arbres, decors), un
// habillage de matiere (neige, mouille) en une ligne de shader, et la meteo (flocons, pluie, poussiere) dessinee en UN seul
// appel par la carte graphique (les gouttes tombent dans le vertex shader : le processeur ne bouge rien, important sur telephone).
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, Float32BufferAttribute, LineSegments,
  Matrix4, Mesh, Points, ShaderMaterial, SphereGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lumineux } from "../graphisme.js";

// ---------------------------------------------------------------- geometrie coloree (position, normale, couleur ; indexee)
export function piece(geo, couleur, dx = 0, dy = 0, dz = 0, rx = 0, rz = 0) {
  const g = geo;
  for (const nom of Object.keys(g.attributes)) if (nom !== "position" && nom !== "normal") g.deleteAttribute(nom);
  if (rx || rz) g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, 0, rz)));
  g.translate(dx, dy, dz);
  const p = g.getAttribute("position");
  const col = new Float32Array(p.count * 3);
  const c = new Color();
  for (let i = 0; i < p.count; i++) {
    c.set(typeof couleur === "function" ? couleur(p.getX(i), p.getY(i), p.getZ(i)) : couleur);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(col, 3));
  return g;
}
export const cone = (rayon, h, seg, couleur, x = 0, y = 0, z = 0) => piece(new ConeGeometry(rayon, h, seg, 1).translate(0, h / 2, 0), couleur, x, y, z);
export const tronc = (rh, rb, h, seg, couleur, x = 0, y = 0, z = 0) => piece(new CylinderGeometry(rh, rb, h, seg, 1).translate(0, h / 2, 0), couleur, x, y, z);
export const boule = (r, couleur, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => piece(new SphereGeometry(r, 8, 6).scale(sx, sy, sz), couleur, x, y, z);
export const boite = (l, h, p, couleur, x = 0, y = 0, z = 0) => piece(new BoxGeometry(l, h, p).translate(0, h / 2, 0), couleur, x, y, z);
// un toit a deux pentes (le faite le long de x) et une pyramide a base carree (pagodes, toits de chaume) ; la base est a y
export function pignon(l, p, h, couleur, x = 0, y = 0, z = 0) {
  const g = new CylinderGeometry(1, 1, 1, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);     // prisme triangulaire, le sommet en haut
  g.scale(l, h / 1.5, p / 1.732);
  return piece(g, couleur, x, y + h / 3, z);
}
export function pyramide(l, p, h, couleur, x = 0, y = 0, z = 0) {
  return piece(new ConeGeometry(0.7071, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0).scale(l, h, p), couleur, x, y, z);
}
// un obstacle rectangulaire (collision : on ne passe pas a travers), en local ville
export const obstacle = (obstacles, x, z, l, p) => obstacles.push({ forme: "rect", x, z, rot: 0, l, p });
// un mur fin (rectangle x0..x1, z0..z1) pour les collisions
export const mur = (murs, x0, x1, z0, z1) => murs.push({ x0, x1, z0, z1 });
// le hasard du decor : le meme pour tout le monde
export const hasard = (graine) => { let s = graine >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// des petites lumieres (guirlandes, lanternes, fenetres) : UN seul objet qui eclaire de lui-meme ; la nuit, le halo du
// post-traitement les fait rayonner. « points » : [[x, y, z], ...] en local ville. Le theme l'affiche seulement la nuit.
export function lumieres(points, couleur = "#FFD27A", rayon = 0.14, intensite = 1.4) {
  const liste = points.map(([x, y, z]) => boule(rayon, "#FFFFFF", x, y, z));
  const m = new Mesh(fusion(liste), lumineux({ color: couleur, vertexColors: true, intensite }));
  m.userData.sansOmbre = true;
  m.frustumCulled = false;
  return m;
}

// une plaque de sol coloree (terre battue, sable, neige, gravier...) posee sur le trottoir de l'ilot
export const dalle = (x0, x1, z0, z1, couleur, y = 0.12) => boite(x1 - x0, 0.03, z1 - z0, couleur, (x0 + x1) / 2, y, (z0 + z1) / 2);

// une pente praticable vue de dessus : un bloc dont le dessus monte de hNord (z0) a hSud (z1) ; a doubler d'une rampe « pente »
// dans le plan (rot -PI/2, h0 = hNord, h1 = hSud) pour qu'on puisse la monter
export function pente3d(x0, x1, z0, z1, hNord, hSud, couleur) {
  const g = new BoxGeometry(x1 - x0, 1, z1 - z0, 1, 1, 8).translate(0, 0.5, 0);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const u = (p.getZ(i) + (z1 - z0) / 2) / (z1 - z0);
    p.setY(i, p.getY(i) > 0.5 ? hNord + (hSud - hNord) * u : 0.1);
  }
  g.computeVertexNormals();
  return piece(g, couleur, (x0 + x1) / 2, 0, (z0 + z1) / 2);
}

export function fusion(liste) {
  const g = mergeGeometries(liste, false);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

// ---------------------------------------------------------------- habillage de matiere : un voile de couleur qui monte avec le temps
// Le voile (neige blanche, humidite sombre) est une ligne ajoutee au shader de la matiere ; « k » : combien la matiere s'en couvre.
export function voiler(materiau, uniforme, k, couleur, cle) {
  if (!materiau || materiau.userData.voile === cle) return;
  materiau.userData.voile = cle;
  const [r, g, b] = couleur;
  materiau.onBeforeCompile = (shader) => {
    shader.uniforms.uVoile = uniforme;
    shader.fragmentShader = `uniform float uVoile;\n${shader.fragmentShader}`.replace(
      "#include <color_fragment>",
      `#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${r.toFixed(3)}, ${g.toFixed(3)}, ${b.toFixed(3)}), clamp(uVoile * ${k.toFixed(3)}, 0.0, 1.0));`,
    );
  };
  materiau.customProgramCacheKey = () => `voile-${cle}-${k}`;
  materiau.needsUpdate = true;
}

// ---------------------------------------------------------------- la meteo
// type : "flocons" (points ronds qui descendent en tournoyant), "pluie" (traits verticaux), "poussiere" (grains qui flottent).
const COMMUN = `
uniform float uT; uniform vec3 uCam; uniform vec3 uBoite; uniform float uVitesse; uniform float uVent; uniform float uIntensite;
attribute vec4 aGraine;
vec3 position3(){
  vec3 p = aGraine.xyz * uBoite;
  p.y -= uT * uVitesse * (0.7 + 0.6 * aGraine.w);
  p.x += uT * uVent + sin(uT * 0.7 + aGraine.w * 40.0) * FLOTTE;
  p.z += cos(uT * 0.6 + aGraine.w * 30.0) * FLOTTE;
  p = mod(p, uBoite);
  return p;
}
`;
export function creerMeteo(scene, { type, nombre, boite = [60, 36, 60], vitesse, vent = 0, taille = 1, couleur = "#FFFFFF", opacite = 0.9, flotte = 0.8 }) {
  const rnd = (() => { let s = 12345; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  const graines = new Float32Array(nombre * 4 * (type === "pluie" ? 2 : 1));
  const fin = new Float32Array(nombre * (type === "pluie" ? 2 : 1));
  for (let i = 0; i < nombre; i++) {
    const g = [rnd(), rnd(), rnd(), rnd()];
    if (type === "pluie") { graines.set(g, i * 8); graines.set(g, i * 8 + 4); fin[i * 2 + 1] = 1; } else graines.set(g, i * 4);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(graines.length / 4 * 3), 3));
  geo.setAttribute("aGraine", new BufferAttribute(graines, 4));
  geo.setAttribute("aFin", new BufferAttribute(fin, 1));
  const uniforms = {
    uT: { value: 0 }, uCam: { value: new Vector3() }, uBoite: { value: new Vector3(...boite) }, uVitesse: { value: vitesse }, uVent: { value: vent },
    uIntensite: { value: 1 }, uTaille: { value: taille }, uPixel: { value: 600 }, uCouleur: { value: new Color(couleur) }, uOpacite: { value: opacite },
  };
  const couleurBase = new Color(couleur);
  const entete = COMMUN.replace(/FLOTTE/g, flotte.toFixed(2));
  const vertex = type === "pluie"
    ? `${entete}\nattribute float aFin; varying float vA;\nvoid main(){ vec3 p = position3(); vec3 w = uCam + p - uBoite * 0.5; w.y += aFin * 0.9; w.x += aFin * uVent * 0.03;
        vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
        vA = (aGraine.w < uIntensite ? 1.0 : 0.0) * (1.0 - aFin * 0.6) * smoothstep(uBoite.x * 0.5, uBoite.x * 0.25, length(p.xz - uBoite.xz * 0.5)); }`
    : `${entete}\nuniform float uTaille; uniform float uPixel; varying float vA;\nvoid main(){ vec3 p = position3(); vec3 w = uCam + p - uBoite * 0.5;
        vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uTaille * uPixel / max(-mv.z, 0.5), 1.0, 14.0);
        vA = (aGraine.w < uIntensite ? 1.0 : 0.0) * smoothstep(uBoite.x * 0.5, uBoite.x * 0.28, length(p - uBoite * 0.5)); }`;
  const fragment = type === "pluie"
    ? "uniform vec3 uCouleur; uniform float uOpacite; varying float vA;\nvoid main(){ gl_FragColor = vec4(uCouleur, vA * uOpacite); }"
    : "uniform vec3 uCouleur; uniform float uOpacite; varying float vA;\nvoid main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(uCouleur, vA * uOpacite * (1.0 - r * 1.6)); }";
  // (« blending: undefined » fait avertir three.js : la cle n'est posee que pour la poussiere)
  const reglages = { uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false };
  if (type === "poussiere") reglages.blending = AdditiveBlending;
  const materiau = new ShaderMaterial(reglages);
  const objet = type === "pluie" ? new LineSegments(geo, materiau) : new Points(geo, materiau);
  objet.frustumCulled = false;
  objet.renderOrder = 20;
  objet.visible = false;
  scene.add(objet);
  return {
    objet,
    // t : secondes ; camera : la boite suit la camera ; intensite 0..1 : la part des gouttes visibles
    maj(t, camera, intensite, pixel) {
      uniforms.uT.value = t % 3600;
      uniforms.uCam.value.copy(camera.position);
      uniforms.uIntensite.value = intensite;
      uniforms.uPixel.value = pixel;
      objet.visible = intensite > 0.01;
    },
    montrer(v) { objet.visible = v && uniforms.uIntensite.value > 0.01; },
    // la lumiere ambiante (1 = plein jour) et l'opacite : la pluie reste grise la nuit au lieu de rester blanche
    teinter(clair, opacite) { uniforms.uCouleur.value.copy(couleurBase).multiplyScalar(clair); uniforms.uOpacite.value = opacite; },
    liberer() { scene.remove(objet); geo.dispose(); materiau.dispose(); },
  };
}
