// L'eau de la mer et de la lagune, legere pour le telephone : une grille fine qui suit la camera (la houle est la MEME formule
// que celle des bateaux : bateaux.js houle(), en coordonnees du monde et sur la meme horloge), l'eau lointaine reste plate.
// Sur telephone en mode economie : pas de relief (une seule nappe plate). Aucun fichier a telecharger.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from "three";
import { NIVEAU_EAU, tempsEau } from "./bateaux.js";

// la meme houle que bateaux.js houle(x, z, t), ecrite en GLSL (h) avec sa pente (dh/dx, dh/dz) pour la lumiere
const GLSL_HOULE = `
  float houleH(vec2 p, float t){ return 0.1*sin(0.33*p.x+0.8*t) + 0.07*sin(0.5*p.y+1.1*t+1.3) + 0.04*sin(0.9*(p.x+p.y)+1.7*t); }
  vec2 houleD(vec2 p, float t){ float a = 0.033*cos(0.33*p.x+0.8*t); float b = 0.035*cos(0.5*p.y+1.1*t+1.3); float c = 0.036*cos(0.9*(p.x+p.y)+1.7*t);
    return vec2(a + c, b + c); }
`;

// rayon : la moitie du cote de la grille (m) ; segments : sa finesse. Retourne { mesh, maj(t) }.
export function creerEauHoule(eauTex, { rayon = 130, segments = 56 } = {}) {
  const geo = new PlaneGeometry(rayon * 2, rayon * 2, segments, segments);
  geo.rotateX(-Math.PI / 2);                                              // a plat, a l'horizontale (pas de rotation du mesh)
  const uni = { temps: { value: 0 }, rayon: { value: rayon }, decalTex: { value: [0, 0] } };
  const mat = new MeshStandardMaterial({ map: eauTex, roughness: 0.1, metalness: 0.35, color: new Color("#FFFFFF"), transparent: true, opacity: 1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float temps; uniform float rayon; varying float vCreste; varying float vBord;\n${GLSL_HOULE}`)
      // la texture suit le MONDE (pas la grille qui glisse avec la camera) ; la houle s'efface sur le bord de la grille
      .replace("#include <uv_vertex>", `#include <uv_vertex>
        vec2 mondeP = (modelMatrix * vec4(position, 1.0)).xz;
        vMapUv = mondeP / 18.0 + vec2(temps * 0.004, temps * 0.0025);
        vBord = 1.0 - smoothstep(rayon * 0.8, rayon * 0.99, length(position.xz));
        float fondu = 1.0 - smoothstep(rayon * 0.62, rayon * 0.98, length(position.xz));`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        vec2 pente = houleD(mondeP, temps) * fondu;
        objectNormal = normalize(vec3(-pente.x, 1.0, -pente.y));`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float haut = houleH(mondeP, temps) * fondu;
        transformed.y += haut;
        vCreste = haut;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vCreste; varying float vBord;")
      // les cretes eclaircissent l'eau (une ecume douce), les creux la foncent un peu
      .replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb += vec3(0.55, 0.65, 0.68) * smoothstep(0.1, 0.19, vCreste) + vec3(-0.02, -0.01, 0.0) * (1.0 - smoothstep(-0.15, 0.0, vCreste)); diffuseColor.a *= vBord;");
  };
  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false;                                            // les sommets sont deplaces par le shader
  mesh.receiveShadow = false;
  mesh.renderOrder = 1;
  const pas = 6;                                                          // la grille avance par pas : pas de glissement des facettes
  // la grille se recentre sur la camera (appelee a chaque image avant le dessin)
  mesh.onBeforeRender = (_r, _s, cam) => {
    const p = mesh.parent;
    const ox = p ? p.position.x : 0; const oz = p ? p.position.z : 0;
    mesh.position.set(Math.round((cam.position.x - ox) / pas) * pas, NIVEAU_EAU, Math.round((cam.position.z - oz) / pas) * pas);
    mesh.updateMatrixWorld(true);
  };
  return { mesh, maj(t) { uni.temps.value = t; tempsEau.t = t; } };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// UNE SEULE LOGIQUE D'EAU pour les quatre villes (L9) : la lagune et la mer de ville.js / mer.js ET la mer des cartes de pays (monde-pays.js)
// prennent leur teinte ici, ont la meme houle (creerEauHoule) et la meme ecume de rive. Une nouvelle ville ne copie rien a la main : elle
// donne son « ton » (le ton de sa carte : « neige », ou n'importe quoi d'autre pour la teinte de base).
export const TEINTES_EAU = { defaut: "#2C6E78", neige: "#2D5E78" };
export const teinteEau = (ton) => (typeof ton === "string" && Object.hasOwn(TEINTES_EAU, ton) ? TEINTES_EAU[ton] : TEINTES_EAU.defaut);

// Le trait de rive d'une grille de hauteurs (marching squares) : les segments [ax, az, bx, bz] ou le relief H (nx x nz, pas en metres, origine x0, z0)
// passe par `niveau`. Pur (sans three.js) : le banc d'essai le rejoue dans Node.
export function segmentsDeRivage(H, nx, nz, x0, z0, pas, niveau) {
  const TABLE = [[], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], [[3, 0], [1, 2]], [[0, 2]], [[3, 2]], [[2, 3]], [[0, 2]], [[0, 1], [2, 3]], [[1, 2]], [[1, 3]], [[0, 1]], [[3, 0]], []];
  const segs = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = H[j * nx + i], b = H[j * nx + i + 1], c = H[(j + 1) * nx + i + 1], d = H[(j + 1) * nx + i];
    const cas = (a > niveau ? 1 : 0) | (b > niveau ? 2 : 0) | (c > niveau ? 4 : 0) | (d > niveau ? 8 : 0);
    if (!TABLE[cas].length) continue;
    const coupe = (u, v) => (niveau - u) / (v - u);
    const pt = (e) => {
      if (e === 0) return [x0 + (i + coupe(a, b)) * pas, z0 + j * pas];
      if (e === 1) return [x0 + (i + 1) * pas, z0 + (j + coupe(b, c)) * pas];
      if (e === 2) return [x0 + (i + coupe(d, c)) * pas, z0 + (j + 1) * pas];
      return [x0 + i * pas, z0 + (j + coupe(a, d)) * pas];
    };
    for (const [e1, e2] of TABLE[cas]) { const p = pt(e1), q = pt(e2); segs.push([p[0], p[1], q[0], q[1]]); }
  }
  return segs;
}

// L'ecume qui leche la rive (la meme bande claire qui respire que sur le quai et la plage de la ville) le long d'un trait de rive.
// `h(x, z)` : le relief (pour poser la bande du cote de l'eau) ; y : la hauteur de l'eau ; largeur : du sable (opaque) vers le large (transparent).
export function creerEcumeRivage(segments, h, niveau, y, { largeur = 3, max = 14000 } = {}) {
  const c = document.createElement("canvas"); c.width = 64; c.height = 8; const k = c.getContext("2d");
  const g = k.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.7, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0.9)");
  k.fillStyle = g; k.fillRect(0, 0, 64, 8);
  const tex = new CanvasTexture(c);
  const liste = segments.length > max ? segments.filter((_, i) => i % Math.ceil(segments.length / max) === 0) : segments;
  const pos = new Float32Array(liste.length * 12); const uv = new Float32Array(liste.length * 8); const ind = new Uint32Array(liste.length * 6);
  liste.forEach(([ax, az, bx, bz], n) => {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1; let nx = -dz / L, nz = dx / L;          // la normale ; on la tourne vers l'eau (relief plus bas que le niveau)
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (h(mx + nx * 1.5, mz + nz * 1.5) > niveau && h(mx - nx * 1.5, mz - nz * 1.5) <= niveau) { nx = -nx; nz = -nz; }
    const terre = 0.4, large = largeur;                                                                       // (un peu sous le sable, puis vers le large)
    const P = [[ax - nx * terre, az - nz * terre], [bx - nx * terre, bz - nz * terre], [bx + nx * large, bz + nz * large], [ax + nx * large, az + nz * large]];
    P.forEach(([x, z], q) => { pos.set([x, y, z], n * 12 + q * 3); });
    uv.set([1, 0, 1, 1, 0, 1, 0, 0], n * 8);
    ind.set([n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3], n * 6);
  });
  const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("uv", new BufferAttribute(uv, 2)); geo.setIndex(new BufferAttribute(ind, 1));
  const mat = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.6, fog: true, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new Mesh(geo, mat); mesh.userData.sansOmbre = true; mesh.frustumCulled = false; mesh.name = "ecume-rivage"; mesh.renderOrder = 2;
  let nuit = 0;
  return { mesh, segments: liste.length, maj(t) { mat.opacity = (0.45 + Math.sin(t * 1.2) * 0.2) * (1 - nuit * 0.7); }, nuiter(n) { nuit = n; mat.color.setScalar(1 - n * 0.55); } };
}
