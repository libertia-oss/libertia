// Le monde de la villa : le modele de Blender (lumiere cuite) habille de vraies photos de matieres,
// le ciel, l'eau de la piscine et des fontaines, la piste de danse, le feu de camp, les guirlandes,
// les portes, les ecrans. Et ce qu'il faut pour marcher dedans (collisions, hauteurs, camera).
import { amenagerPlan } from "../lib/jeux/baddies.js";
import { NOM_DU_JEU } from "../lib/jeux/nom.js";
import { construireBaddies } from "./baddies.js";
import {
  AdditiveBlending, BackSide, BoxGeometry, CanvasTexture, CircleGeometry, Color, CustomBlending, CylinderGeometry, DirectionalLight, DoubleSide, EquirectangularReflectionMapping, Fog,
  OneFactor, OneMinusSrcAlphaFactor,
  Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Points, BufferGeometry, Float32BufferAttribute, RepeatWrapping, ShaderMaterial, SphereGeometry,
  SRGBColorSpace, TextureLoader, Vector2, Vector3, Matrix3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { Collisions } from "./collisions.js";
import { environnement, matiereCuite } from "./rendu.js";

/* global __VERSIONS__ */
const VERSIONS = typeof __VERSIONS__ === "object" ? __VERSIONS__ : {};
const url = (nom) => `/assets/villa/${nom}${VERSIONS[nom] ? `?v=${VERSIONS[nom]}` : ""}`;

// Le soleil de la cuisson. 3d/villa.py ecrit sa direction avec V(0.55, -1.0, -0.7), et V() convertit DEJA nos
// coordonnees (Y en haut) en celles de Blender : la lumiere va donc vers (0.55, -1.0, -0.7) ici, et le soleil est
// a l'oppose. Verifie a l'image le 27/09 : les ombres en temps reel tombent sur les ombres cuites.
export const SOLEIL = new Vector3(-0.55, 1.0, 0.7).normalize();
const ECHELLE_LUMIERE = 6.0; // la lumiere cuite est enregistree divisee par 6 (voir 3d/villa.py)
// Exposition du decor. A 1 (jusqu'au 27/09), soleil et ombre tombaient tous deux dans l'epaule du rendu des tons
// (un mur blanc : 1,6 au soleil, 0,9 a l'ombre -> 0,93 et 0,83 a l'ecran) : une villa plate. A 0,6, l'ombre reste
// claire et le soleil tape ; les avatars (lumieres en temps reel) ont la meme luminosite que le decor.
const LUMINOSITE = 0.6;
const GROUPES = ["exterieur", "sols", "murs", "mobilier_ouest", "mobilier_centre", "mobilier_est", "jardin"];

// Nom de la matiere dans Blender -> [photo, cote de la tuile en metres, teinte].
const MATIERES = {
  bois: ["parquet", 2.2, "#F0D2AA"], bois_fonce: ["parquet", 2.2, "#9A6A48"], bois_clair: ["parquet", 2.2, "#FFF2DE"],
  bois_terrasse: ["planches", 2.4, "#F0D2B2"], bardage: ["planches", 1.6, "#E2BE96"], tronc: ["planches", 1.0, "#B89272"],
  marbre: ["marbre", 2.6, "#FFFFFF"], marbre_noir: ["marbre", 2.6, "#34343E"],
  dalle: ["dallage", 3.0, "#FFF6E6"], pierre: ["dallage", 2.4, "#EAE3D8"], margelle: ["dallage", 1.6, "#FFFFFF"],
  beton: ["beton", 3.0, "#EEECE8"], beton_skate: ["beton", 4.0, "#E0E4E7"], sol_sport: ["beton", 2.0, "#5A606A"],
  herbe: ["gazon", 4.5, "#D2E8B0"], gazon_foot: ["gazon", 3.0, "#B6DC96"],
  carrelage_piscine: ["carrelage", 1.2, "#8ADCF0"], gravier: ["gravier", 1.6, "#FFFFFF"],
  facade: ["enduit", 2.2, "#F8F4EC"], peinture: ["enduit", 2.2, "#F8F9FB"], peinture_chaude: ["enduit", 2.2, "#F8F0E3"],
  peinture_vip: ["enduit", 2.2, "#7A2440"], peinture_nuit: ["enduit", 2.2, "#303A62"],
  tissu: ["tissu", 0.7, "#4C6E9E"], tissu_clair: ["tissu", 0.7, "#F4ECDC"], velours: ["tissu", 0.5, "#B02450"], velours_nuit: ["tissu", 0.5, "#4A50A8"],
  tatami: ["tissu", 0.9, "#EADCAE"], toile_hamac: ["tissu", 0.6, "#F4E6C8"],
  cuir: ["cuir", 0.8, "#4A4A4A"], caoutchouc: ["cuir", 1.2, "#34373C"], terre: ["gravier", 1.2, "#8A6448"],
};
// Matieres qui brillent d'elles-memes (neons, ecrans eteints) : pas de lumiere cuite.
const LUMINEUSES = /^(neon_|ecran)/;
const PHOTOS = ["parquet", "planches", "marbre", "dallage", "beton", "gazon", "carrelage", "gravier", "enduit", "tissu", "cuir", "briques"];
// Le relief de chaque photo (qualite haute) : force des normales. Les sols brillants en ont peu (sinon leurs
// reflets grouillent), les joints du dallage, des briques et du carrelage en ont beaucoup.
const RELIEFS = { parquet: 0.6, planches: 1, marbre: 0.3, dallage: 1, beton: 0.8, gazon: 0.6, carrelage: 1, gravier: 0.9, enduit: 0.45, tissu: 0.8, cuir: 0.6 };
// Les meubles et plantes photographies (Poly Haven, CC0 ; voir 3d/villa.py) : matiere « ph_<nom> » -> sa photo
// modeles/<nom>.webp (et, en qualite haute, ses normales -n et son occlusion/rugosite/metal -orm). Les plantes se voient
// des deux cotes (feuilles d'une seule epaisseur).
const MODELES = ["sofa_02", "modern_coffee_table_01", "pachira_aquatica_01_bark", "pachira_aquatica_01_leaves"];
const FEUILLAGES = /^pachira_aquatica_01_leaves$/;

// Rendu physique (qualites « haute » et « moyenne ») : [rugosite, force des reflets (0 = aucun), metal].
// Les matieres mates (herbe, tissus, terre) n'ont pas de reflets : c'est aussi moins de calcul.
const SURFACES = [
  [/^marbre_noir$/, 0.08, 1], [/^marbre$/, 0.12, 1], [/^sol_danse$/, 0.16, 1], [/^carrelage_piscine$/, 0.15, 0.8],
  [/^miroir$/, 0.02, 1, true], [/^chrome$/, 0.12, 1, true], [/^or$/, 0.25, 1, true], [/^metal_clair$/, 0.3, 1, true], [/^metal$/, 0.42, 1, true],
  [/^tableau$/, 0.25, 0.6], [/^cuir$/, 0.45, 0.6], [/^bois(_fonce|_clair)?$/, 0.42, 0.7],
  [/^(sol_sport|terrain_basket)$/, 0.5, 0.6], [/^margelle$/, 0.6, 0.4], [/^(dalle|pierre)$/, 0.7, 0.35],
  [/^(beton|beton_skate)$/, 0.8, 0.25], [/^(bois_terrasse|bardage|tronc)$/, 0.75, 0.3], [/^caoutchouc$/, 0.85, 0.2],
  [/^(peinture.*|facade|plinthe|accent_.*|arase)$/, 0.85, 0.2],
  [/^(herbe|gazon_foot|terre|gravier|chaume|feuille.*|tissu.*|velours.*|tatami|toile_hamac|tapis_.*|braise)$/, 1, 0],
];
const surface = (nom) => {
  const s = SURFACES.find(([r]) => r.test(nom));
  return s ? { rugosite: s[1], reflets: s[2], metal: Boolean(s[3]) } : { rugosite: 0.7, reflets: 0.3, metal: false };
};
// Nos shaders donnent des couleurs « d'ecran » : on les repasse en lineaire, puis three fait la sortie
// (sRGB a l'ecran, lineaire dans l'image du post-traitement) : meme rendu avec ou sans post-traitement.
const SORTIE = "gl_FragColor = sRGBTransferEOTF( gl_FragColor );\n#include <colorspace_fragment>";

// Le groupe d'un maillage (exterieur, sols, murs...) : le nom d'un de ses PARENTS. gltfpack glisse un noeud sans
// nom entre le groupe et ses maillages ; du 25/09 au 27/09 on ne remontait que d'un niveau, et la lumiere cuite
// (et les vitres) ne s'appliquaient plus nulle part.
function ancetre(o, noms) {
  for (let p = o; p; p = p.parent) {
    const n = noms.find((x) => p.name?.startsWith(x));
    if (n) return n;
  }
  return null;
}

// Le dossier des transats sort de Blender incline a l'envers (villa.py) : il surplombe le coussin au lieu de monter
// vers l'arriere, et un avatar allonge le traversait. On le retourne au chargement, par symetrie autour du plan
// vertical qui passe par son centre (0,75 m derriere le transat, dans son axe, a 0,58 m de haut) : sa matiere et sa
// lumiere cuite restent les memes. Si un jour le modele est corrige (le haut du dossier deja au bout), on n'y touche pas.
// Rend le nombre de sommets retournes par transat (lu par le banc d'essai).
export function redresserTransats(villa, plan) {
  const transats = plan.objets.filter((o) => o.type === "transat");
  const bilan = transats.map(() => 0);
  if (!transats.length) return bilan;
  villa.updateMatrixWorld(true);
  const v = new Vector3();
  const n = new Vector3();
  villa.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const inv = o.matrixWorld.clone().invert();
    const versMonde = new Matrix3().getNormalMatrix(o.matrixWorld);
    const versLocal = new Matrix3().getNormalMatrix(inv);
    transats.forEach((t, k) => {
      const c = Math.cos(t.rot);
      const s = Math.sin(t.rot);
      // les sommets de la plaque, dans le repere du transat (lx en travers, lz dans l'axe, y la hauteur)
      const plaque = new Map();
      let hautLz = 0;
      let nHaut = 0;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        const dx = v.x - t.x;
        const dz = v.z - t.z;
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        if (Math.abs(lx) > 0.34 || lz > -0.45 || lz < -1.05 || v.y < 0.305 || v.y > 0.87) continue;
        const a = lz + 0.75;
        const b = v.y - 0.58;
        // dans l'epaisseur de la plaque (7 cm) inclinee a 50 degres, d'un sens ou de l'autre (pas le coussin ni le cadre)
        const dansPlaque = (sens) => Math.abs(-sens * a * 0.766 + b * 0.643) < 0.05 && Math.abs(sens * a * 0.643 + b * 0.766) < 0.32;
        if (!dansPlaque(1) && !dansPlaque(-1)) continue;
        plaque.set(i, { lx, lz, y: v.y });
        if (v.y > 0.72) { hautLz += lz; nHaut++; }
      }
      if (!plaque.size || !nHaut || hautLz / nHaut < -0.75) return;   // pas de dossier ici, ou deja dans le bon sens
      // on ne garde que les triangles entiers de la plaque (un sommet partage avec autre chose ne bouge pas)
      const index = g.index;
      const nTri = (index ? index.count : pos.count) / 3;
      const sommet = (tri, j) => (index ? index.getX(tri * 3 + j) : tri * 3 + j);
      const triangles = [];
      for (let tri = 0; tri < nTri; tri++) {
        const dedans = [0, 1, 2].filter((j) => plaque.has(sommet(tri, j))).length;
        if (dedans === 3) triangles.push(tri);
        else if (dedans) for (let j = 0; j < 3; j++) plaque.delete(sommet(tri, j));
      }
      for (const [i, q] of plaque) {
        const lz = -1.5 - q.lz;   // la symetrie : le haut du dossier passe au bout du transat
        v.set(t.x + q.lx * c + lz * s, q.y, t.z - q.lx * s + lz * c).applyMatrix4(inv);
        pos.setXYZ(i, ...(pos.array instanceof Float32Array ? [v.x, v.y, v.z] : [Math.round(v.x), Math.round(v.y), Math.round(v.z)]));
        if (nor) {
          n.fromBufferAttribute(nor, i).applyMatrix3(versMonde).normalize();
          const nlx = n.x * c - n.z * s;
          const nlz = -(n.x * s + n.z * c);
          n.set(nlx * c + nlz * s, n.y, -nlx * s + nlz * c).applyMatrix3(versLocal).normalize();
          nor.setXYZ(i, n.x, n.y, n.z);
        }
      }
      // une symetrie retourne les faces : on remet leurs sommets dans l'ordre (sinon la plaque serait vue « a l'envers »)
      for (const tri of triangles) {
        if (!plaque.has(sommet(tri, 0))) continue;
        if (index) {
          const b1 = index.getX(tri * 3 + 1);
          index.setX(tri * 3 + 1, index.getX(tri * 3 + 2));
          index.setX(tri * 3 + 2, b1);
        } else {
          for (const nom of Object.keys(g.attributes)) {
            const at = g.attributes[nom];
            for (let e = 0; e < at.itemSize; e++) {
              const x1 = at.getComponent(tri * 3 + 1, e);
              at.setComponent(tri * 3 + 1, e, at.getComponent(tri * 3 + 2, e));
              at.setComponent(tri * 3 + 2, e, x1);
            }
            at.needsUpdate = true;
          }
        }
      }
      pos.needsUpdate = true;
      if (nor) nor.needsUpdate = true;
      if (index) index.needsUpdate = true;
      g.computeBoundingBox();
      g.computeBoundingSphere();
      bilan[k] += plaque.size;
    });
  });
  return bilan;
}

export async function chargerMonde(renderer, scene, progres = () => {}, qualite = "moyenne") {
  const physique = qualite !== "economie";
  const ombres = qualite === "haute";   // ombres du soleil en temps reel (voir rendu.js)
  const plan = amenagerPlan(await (await fetch(url("plan.json"))).json());   // + le pavillon Baddies (dessine ici)
  progres(0.08);
  const chargeur = new TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const charger = (nom, srgb = true) => new Promise((ok) => {
    chargeur.load(url(nom), (t) => {
      if (srgb) t.colorSpace = SRGBColorSpace;
      t.anisotropy = aniso;
      t.minFilter = LinearMipmapLinearFilter;
      ok(t);
    }, undefined, () => ok(null));
  });
  const photos = {};
  const normales = {};   // relief des photos (qualite haute) : les normales...
  const orm = {};        // ... et une image R = occlusion des creux, G = rugosite (moyenne 0,5)
  const lumieres = {};
  let photoCiel = null;
  let faits = 0;
  const modeles = {};    // photos des modeles : { nom: { c, n, orm } }
  const total = GROUPES.length + PHOTOS.length + MODELES.length * (ombres ? 3 : 1) + (ombres ? Object.keys(RELIEFS).length * 2 : 0);
  const avancer = () => progres(0.08 + 0.7 * (++faits / total));
  const chargerTuile = async (nom, srgb) => {
    const t = await charger(nom, srgb);
    if (t) { t.wrapS = RepeatWrapping; t.wrapT = RepeatWrapping; }
    avancer();
    return t;
  };
  await Promise.all([
    ...GROUPES.map(async (g) => {
      const t = await charger(`lumiere-${g}.webp`);
      if (t) { t.flipY = false; t.channel = 1; }
      lumieres[g] = t;
      avancer();
    }),
    (async () => { photoCiel = await charger("ciel.webp"); })(),
    ...PHOTOS.map(async (p) => { photos[p] = await chargerTuile(`matieres/${p}.webp`, true); }),
    // les photos des modeles collent a LEURS UV (glTF : pas de retournement), sans repetition
    ...MODELES.flatMap((nom) => {
      modeles[nom] = {};
      const photo = async (suffixe, srgb) => {
        const t = await charger(`modeles/${nom}${suffixe}.webp`, srgb);
        if (t) { t.flipY = false; t.wrapS = RepeatWrapping; t.wrapT = RepeatWrapping; }
        modeles[nom][suffixe || "c"] = t;
        avancer();
      };
      return ombres ? [photo("", true), photo("-n", false), photo("-orm", false)] : [photo("", true)];
    }),
    ...(ombres ? Object.keys(RELIEFS).flatMap((p) => [
      (async () => { normales[p] = await chargerTuile(`matieres/${p}-n.webp`, false); })(),
      (async () => { orm[p] = await chargerTuile(`matieres/${p}-orm.webp`, false); })(),
    ]) : []),
  ]);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url("villa.glb"));
  progres(0.85);

  // ---------- habiller le modele : photo x lumiere cuite ----------
  const cache = new Map();
  const tuile = (photo, cote, images = photos) => {
    const cle = `${photo}:${cote}:${images === photos ? "c" : images === normales ? "n" : "o"}`;
    if (!cache.has(cle) && images[photo]) {
      const t = images[photo].clone();
      t.repeat.set(1 / cote, 1 / cote);
      t.needsUpdate = true;
      cache.set(cle, t);
    }
    return cache.get(cle) || null;
  };
  const villa = gltf.scene;
  const transatsRedresses = redresserTransats(villa, plan);
  if (photoCiel) photoCiel.mapping = EquirectangularReflectionMapping;
  const env = physique ? environnement(renderer, photoCiel) : null;
  let vitres = null;
  villa.traverse((o) => {
    if (!o.isMesh) return;
    // le modele est exporte sans normales (l'ancien rendu n'en avait pas besoin) ; reflets et occlusion ambiante,
    // eux, en ont besoin : on les calcule une fois au chargement
    if (physique && !o.geometry.getAttribute("normal")) o.geometry.computeVertexNormals();
    const groupe = ancetre(o, GROUPES);
    const src = o.material;
    const nom = (src.name || "").replace(/\.\d+$/, "");
    const estVitre = Boolean(ancetre(o, ["vitres"]));
    let m;
    if (estVitre && env) {
      // une vraie vitre : le reflet du ciel s'ajoute en entier, ce qui est derriere est juste un peu assombri
      m = matiereCuite({
        color: "#FFFFFF", roughness: 0.04, metalness: 0, envMap: env, envMapIntensity: 1.2,
        transparent: true, opacity: 0.16, depthWrite: false,
        blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      });
      vitres = o;
    } else if (estVitre) {
      m = new MeshBasicMaterial({ color: "#CFE6F2", transparent: true, opacity: 0.22, depthWrite: false });
      vitres = o;
    } else if (LUMINEUSES.test(nom)) {
      const c = src.emissive && src.emissive.getHex() ? src.emissive.clone().multiplyScalar(ombres ? 3 : 1.6) : src.color.clone();
      m = new MeshBasicMaterial({ color: c });
    } else if (nom.startsWith("ph_") && modeles[nom.slice(3)]?.c) {
      // un meuble ou une plante photographie : sa photo sur ses propres UV, sous la lumiere cuite
      const x = modeles[nom.slice(3)];
      const base = {
        color: "#FFFFFF", map: x.c, lightMap: lumieres[groupe] || null, lightMapIntensity: ECHELLE_LUMIERE * Math.PI * LUMINOSITE,
        ...(FEUILLAGES.test(nom.slice(3)) ? { side: DoubleSide } : {}),
      };
      const relief = x.n && x.orm
        ? { normalMap: x.n, normalScale: new Vector2(1, -1), aoMap: x.orm, roughnessMap: x.orm, metalnessMap: x.orm }
        : {};
      m = env && base.lightMap && ombres
        ? matiereCuite({ ...base, roughness: 1, metalness: relief.metalnessMap ? 1 : 0, envMap: env, envMapIntensity: 0.5, ...relief }, { ombres, soleil: x.n ? SOLEIL : null, echelle: ECHELLE_LUMIERE })
        : new MeshBasicMaterial(base);
    } else {
      const d = MATIERES[nom] || (nom.startsWith("accent_") ? ["enduit", 2.2, null] : null);
      const base = {
        color: d && d[2] ? new Color(d[2]) : src.color.clone(),
        map: d ? tuile(d[0], d[1]) : null,
        lightMap: lumieres[groupe] || null,
        lightMapIntensity: ECHELLE_LUMIERE * Math.PI * LUMINOSITE,
      };
      const s = surface(nom);
      // le relief de la photo (qualite haute) : joints, planches, paves accrochent le soleil et les reflets
      const relief = ombres && d && normales[d[0]] && orm[d[0]] ? {
        normalMap: tuile(d[0], d[1], normales),
        normalScale: new Vector2(RELIEFS[d[0]] ?? 1, RELIEFS[d[0]] ?? 1),
        aoMap: tuile(d[0], d[1], orm),                  // R : les creux
        roughnessMap: tuile(d[0], d[1], orm),           // G : la rugosite, ramenee a une moyenne de 0,5
      } : null;
      // (les metaux — miroir, chrome, or — sont cuits comme des matieres mates depuis le 28/09 : avant, leur lumiere
      // cuite etait NOIRE et eteignait leurs reflets ; le miroir de la salle de sport etait noir)
      // sans lumiere cuite, la matiere physique serait noire (elle ignore les lumieres en temps reel) : ancien rendu.
      // En qualite haute, meme les matieres sans reflets (herbe, tissus) passent en physique : elles recoivent les
      // ombres du soleil.
      m = env && base.lightMap && (s.reflets > 0 || ombres)
        ? matiereCuite({
          ...base, roughness: relief ? s.rugosite * 2 : s.rugosite, metalness: s.metal ? 1 : 0, envMapIntensity: s.reflets,
          envMap: s.reflets > 0 ? env : null, ...relief,
        }, { ombres, soleil: relief ? SOLEIL : null, echelle: ECHELLE_LUMIERE })
        : new MeshBasicMaterial(base);
    }
    o.material = m;
    // ombres en temps reel : tout le decor en projette et en recoit (sauf les vitres)
    if (ombres) { o.castShadow = !estVitre; o.receiveShadow = true; }
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  scene.add(villa);

  // ---------- ciel, brume, soleil ----------
  const horizon = new Color("#D8E8F4");
  scene.fog = new Fog(horizon, 70, 190);
  scene.background = horizon;
  const ciel = new Mesh(new SphereGeometry(260, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: { haut: { value: new Color("#3F86D6") }, bas: { value: horizon }, soleil: { value: SOLEIL.clone() } },
    vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 haut; uniform vec3 bas; uniform vec3 soleil; varying vec3 d;
      void main(){
        vec3 c = mix(bas, haut, smoothstep(-0.02, 0.6, d.y));
        float s = max(dot(normalize(d), soleil), 0.0);
        c += vec3(1.0, 0.92, 0.75) * (pow(s, 900.0) * 4.0 + pow(s, 12.0) * 0.18);
        gl_FragColor = vec4(c, 1.0);
        ${SORTIE}
      }`,
  }));
  // un vrai ciel photographie a 360 degres (Poly Haven, CC0) ; le degrade reste en secours
  if (photoCiel) {
    photoCiel.mapping = EquirectangularReflectionMapping;
    scene.background = photoCiel;
    scene.backgroundIntensity = 1.0;
  } else {
    scene.add(ciel);
  }
  // lumiere des objets vivants (avatars, pieces des jeux) : le meme soleil que la cuisson
  scene.add(new HemisphereLight("#E6F0FF", "#9A8A70", 1.6));
  const soleil = new DirectionalLight("#FFF0DA", 2.2);
  soleil.position.copy(SOLEIL).multiplyScalar(40);
  scene.add(soleil);

  const decor = new Group();
  scene.add(decor);
  const anime = [];     // chaque element anime : { maj(t, dt, camera) }

  anime.push(creerPiscine(decor, plan, photoCiel));
  for (const f of plan.objets.filter((o) => o.type === "fontaine")) anime.push(creerFontaine(decor, f));
  if (plan.piste_danse) anime.push(creerPisteDanse(decor, plan.piste_danse));
  if (plan.feu) anime.push(creerFeu(decor, plan.feu));
  anime.push(creerGuirlandes(decor, plan.objets.filter((o) => o.type === "poteau_guirlande")));
  anime.push(creerVoyants(decor, plan.objets.filter((o) => o.type === "baie_reseau")));
  anime.push(construireBaddies(decor, plan));
  const portes = {};
  for (const p of plan.portes || []) {
    portes[p.id] = creerPorte(decor, p);
    anime.push(portes[p.id]);
  }
  for (const l of plan.lampadaires || []) {
    const lampe = new Mesh(new SphereGeometry(0.16, 12, 8), new MeshBasicMaterial({ color: "#FFF4D6" }));
    lampe.position.set(l.x, 3.12, l.z);
    decor.add(lampe);
  }

  // ---------- ecrans, enseignes, panneaux (dessines sur des toiles) ----------
  const ecrans = {};
  // le pavillon prive du Fondateur se voit de loin : une enseigne doree sur le mur, a cote de sa porte
  const portePrivee = (plan.portes || []).find((d) => d.id === "prive");
  const enseignes = portePrivee ? [{ type: "porte_prive_enseigne", x: portePrivee.x - 0.06, z: portePrivee.z - 2.55, rot: -Math.PI / 2, largeur: 2.8, y: 1.45 }] : [];
  for (const o of [...plan.objets, ...enseignes]) {
    if (o.type === "ecran_mural" || o.type === "panneau_auriol" || o.type === "plaque_createur") {
      const cle = o.type === "ecran_mural" ? o.role + (o.section ? `:${o.section}` : "") : o.type === "panneau_auriol" ? `auriol:${o.role}` : "createur";
      ecrans[cle] = ecran(decor, o, o.largeur, o.hauteur, o.y + 0.07 + o.hauteur / 2);
    }
    if (o.type === "enseigne") enseigne(decor, o);
    if (o.type === "enseigne_vip") neon(decor, o, "VIP", "#FFD479", "Salon réservé");
    if (o.type === "enseigne_danse") neon(decor, o, "DANCE CLUB", "#FF4FD8", "");
    if (o.type === "porte_prive_enseigne") neon(decor, o, "PAVILLON PRIVÉ", "#FFD479", "du Fondateur · sur invitation");
    if (o.type === "enseigne_baddies") neon(decor, o, "BADDIES", "#FF4FB0", "Espace des filles · sur demande");
    if (o.type === "tableau_blanc") tableauBlanc(decor, o);
    if (o.type === "logo_mural") logoMural(decor, o);
    if (o.type === "portail") fronton(decor, o);
    if (o.type === "totem") ecrans.totem = ecran(decor, o, 0.62, 1.7, 1.05, 0.16);
    if (o.type === "terminal_vip") ecrans.terminal = ecran(decor, { ...o, rot: o.rot }, 0.5, 0.34, 1.18, 0.24);
  }

  const collisions = new Collisions(plan);
  // le mat des paniers de basket et le boitier de la fibre n'ont pas d'obstacle dans le plan : on en pose un
  for (const o of plan.objets) {
    if (o.type === "panier") collisions.ajouterObstacle({ forme: "cercle", x: o.x, z: o.z, r: 0.25, h: o.hauteur });
    else if (o.type === "boitier_pb") collisions.ajouterObstacle({ forme: "rect", x: o.x, z: o.z, rot: o.rot, l: 0.4, p: 0.4, h: 1.2 });
  }
  const murs3d = plan.murs.map((m) => ({ ...m, y0: 0, y1: plan.hauteur_mur }));
  // l'auvent de l'entree : sans lui, la camera restait derriere quand on entre dans le hall, et il cachait l'avatar
  const A = plan.auvent;
  if (A) murs3d.push({ x0: A.x - A.largeur / 2, x1: A.x + A.largeur / 2, z0: A.z - A.profondeur / 2, z1: A.z + A.profondeur / 2, y0: A.y, y1: A.y + A.epaisseur });
  // les toiles des parasols et le toit de la paillote, de meme : allonge sur un transat, la camera restait derriere la
  // toile du parasol voisin, qui cachait l'avatar et la moitie de l'ecran
  for (const o of plan.objets) {
    const toit = o.type === "parasol" ? { r: 1.3, y0: 2.1, y1: 2.55 } : o.type === "paillote" ? { r: 2.4, y0: 2.5, y1: 3.7 } : null;
    if (toit) murs3d.push({ x0: o.x - toit.r, x1: o.x + toit.r, z0: o.z - toit.r, z1: o.z + toit.r, y0: toit.y0, y1: toit.y1 });
  }
  progres(1);
  return {
    plan, villa, ecrans, collisions, portes, decor, vitres, soleil, transatsRedresses,
    maj(t, dt, camera) {
      for (const a of anime) a?.maj(t, dt, camera);
    },
    // Ou est-on ? une piece de la villa, une zone de la cour, ou le jardin.
    piece(x, z) {
      return plan.pieces.find((p) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1)
        || (plan.zones || []).find((p) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) || null;
    },
    // Premier mur rencontre sur le segment a -> b (fraction 0..1), pour que la camera ne passe pas au travers.
    obstruction(a, b) {
      let meilleur = 1;
      const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
      for (const m of murs3d) {
        let t0 = 0;
        let t1 = meilleur;
        for (const [ax, min, max] of [["x", m.x0 - 0.3, m.x1 + 0.3], ["y", m.y0 > 0 ? m.y0 - 0.1 : -1, m.y1 + 0.1], ["z", m.z0 - 0.3, m.z1 + 0.3]]) {
          if (Math.abs(d[ax]) < 1e-9) {
            if (a[ax] < min || a[ax] > max) { t0 = 2; break; }
          } else {
            let u0 = (min - a[ax]) / d[ax];
            let u1 = (max - a[ax]) / d[ax];
            if (u0 > u1) [u0, u1] = [u1, u0];
            t0 = Math.max(t0, u0);
            t1 = Math.min(t1, u1);
            if (t0 > t1) break;
          }
        }
        if (t0 <= t1 && t0 < meilleur && t0 > 0.02) meilleur = t0;
      }
      return meilleur;
    },
  };
}

// ---------------------------------------------------------------- l'eau de la piscine
function creerPiscine(parent, plan, photoCiel = null) {
  const p = plan.piscine;
  if (!p) return null;
  const materiau = new ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: {
      temps: { value: 0 }, soleil: { value: SOLEIL.clone() }, fogColor: { value: new Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 },
      cielTex: { value: photoCiel }, avecCiel: { value: photoCiel ? 1 : 0 },
    },
    vertexShader: `varying vec3 vMonde; varying vec2 vUv;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 m = modelMatrix * vec4(position,1.0); vMonde = m.xyz; vec4 mvPosition = viewMatrix * m; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float temps; uniform vec3 soleil; uniform sampler2D cielTex; uniform float avecCiel; varying vec3 vMonde; varying vec2 vUv;
      #include <common>
      #include <fog_pars_fragment>
      float h(vec2 p, float t){ return sin(p.x*2.3+t*1.1)*0.5 + sin(p.y*3.1-t*0.9)*0.4 + sin((p.x-p.y)*5.3+t*1.7)*0.18 + sin((p.x*0.7+p.y)*8.9-t*2.3)*0.08; }
      float caustique(vec2 p, float t){
        vec2 q = p*1.6; float c = 0.0;
        for(int i=0;i<3;i++){ q = vec2(q.x+sin(q.y*1.7+t*0.8)*0.6, q.y+cos(q.x*1.3-t*0.7)*0.6); c += abs(sin(q.x*2.0)*sin(q.y*2.0)); }
        return pow(1.0 - c/3.0, 3.0);
      }
      void main(){
        vec2 p = vMonde.xz; float t = temps;
        float e = 0.05;
        vec3 n = normalize(vec3(-(h(p+vec2(e,0.0),t)-h(p-vec2(e,0.0),t))*0.35/e*0.1, 1.0, -(h(p+vec2(0.0,e),t)-h(p-vec2(0.0,e),t))*0.35/e*0.1));
        vec3 v = normalize(cameraPosition - vMonde);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 profond = vec3(0.03, 0.34, 0.55);
        vec3 clair = vec3(0.22, 0.78, 0.92);
        float bordure = min(min(vUv.x, 1.0-vUv.x) * 16.0, min(vUv.y, 1.0-vUv.y) * 8.0);
        vec3 c = mix(clair, profond, smoothstep(0.0, 1.0, bordure) * 0.7);
        c += vec3(0.85, 0.95, 1.0) * caustique(p, t) * 0.22;
        // le vrai ciel photographie s'y reflete (plus fort en regardant de biais : Fresnel)
        vec3 ciel = vec3(0.62, 0.8, 0.96);
        if (avecCiel > 0.5) ciel = sRGBTransferOETF(texture2D(cielTex, equirectUv(reflect(-v, n)))).rgb;
        c = mix(c, ciel, fresnel * 0.75 + 0.05);
        vec3 r = reflect(-soleil, n);
        c += vec3(1.0, 0.95, 0.85) * pow(max(dot(r, v), 0.0), 180.0) * 2.2;
        float bord = smoothstep(0.0, 0.012, vUv.x) * smoothstep(0.0, 0.012, 1.0-vUv.x) * smoothstep(0.0, 0.025, vUv.y) * smoothstep(0.0, 0.025, 1.0-vUv.y);
        gl_FragColor = vec4(c, (0.78 + fresnel * 0.2) * mix(0.6, 1.0, bord));
        gl_FragColor = sRGBTransferEOTF( gl_FragColor );
        #include <fog_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(p.largeur, p.profondeur, 1, 1), materiau);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(p.x, p.niveau, p.z);
  mesh.renderOrder = 3;
  parent.add(mesh);
  return { mesh, maj(t) { materiau.uniforms.temps.value = t; } };
}

// ---------------------------------------------------------------- fontaines : bassin et jets
function creerFontaine(parent, o) {
  const g = new Group();
  const R = o.rayon;
  const niveau = 0.5;
  const eau = new Mesh(new CircleGeometry(R + 0.2, 48), new MeshBasicMaterial({ color: "#5CC6E4", transparent: true, opacity: 0.82 }));
  eau.rotation.x = -Math.PI / 2;
  eau.position.set(o.x, niveau, o.z);
  g.add(eau);
  // gouttes : chacune suit sa parabole, calculee dans le shader (rien a faire en JavaScript)
  const n = o.grande ? 420 : 260;
  const pos = [];
  const graines = [];
  for (let i = 0; i < n; i++) { pos.push(0, 0, 0); graines.push(Math.random(), Math.random(), Math.random()); }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("graine", new Float32BufferAttribute(graines, 3));
  const haut = o.grande ? 1.45 : 1.15;
  const mat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { temps: { value: 0 }, centre: { value: new Vector3(o.x, haut, o.z) }, portee: { value: o.grande ? 1.9 : 1.4 } },
    vertexShader: `attribute vec3 graine; uniform float temps; uniform vec3 centre; uniform float portee; varying float a;
      void main(){
        float cycle = 1.4;
        float t = mod(temps + graine.x * cycle, cycle);
        float ang = graine.y * 6.2832;
        float v = portee * (0.75 + graine.z * 0.35);
        vec3 p = centre + vec3(cos(ang) * v * t / cycle * 1.1, 1.6 * t - 2.6 * t * t, sin(ang) * v * t / cycle * 1.1);
        a = 1.0 - t / cycle;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = 70.0 / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(0.75, 0.9, 1.0, a * 0.55 * (1.0 - d * 2.0)); gl_FragColor = sRGBTransferEOTF( gl_FragColor ); gl_FragColor = linearToOutputTexel( gl_FragColor ); }",
  });
  const jets = new Points(geo, mat);
  jets.frustumCulled = false;
  g.add(jets);
  parent.add(g);
  return { maj(t) { mat.uniforms.temps.value = t; } };
}

// ---------------------------------------------------------------- piste de danse lumineuse et boule a facettes
function creerPisteDanse(parent, p) {
  const c = p.cote;
  const mat = new ShaderMaterial({
    uniforms: { temps: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float temps; varying vec2 vUv;
      vec3 teinte(float h){ return clamp(abs(mod(h*6.0+vec3(0.0,4.0,2.0),6.0)-3.0)-1.0, 0.0, 1.0); }
      void main(){
        vec2 q = vUv * 8.0; vec2 c = floor(q); vec2 f = fract(q);
        float motif = floor(mod(temps / 4.0, 3.0));
        float v = motif < 0.5 ? sin(length(c - 3.5) * 1.3 - temps * 3.0) : motif < 1.5 ? sin((c.x + c.y) * 0.8 + temps * 4.0) : sin(c.x * 2.1 + temps * 5.0) * sin(c.y * 1.7 - temps * 3.0);
        vec3 col = teinte(fract((c.x * 3.0 + c.y * 7.0) / 16.0 + temps * 0.05)) * (0.35 + 0.65 * smoothstep(-0.2, 1.0, v));
        float joint = smoothstep(0.0, 0.05, f.x) * smoothstep(0.0, 0.05, f.y) * smoothstep(1.0, 0.95, f.x) * smoothstep(1.0, 0.95, f.y);
        gl_FragColor = vec4(col * joint * 1.25 + 0.03, 1.0);
        ${SORTIE}
      }`,
  });
  const sol = new Mesh(new PlaneGeometry(c, c), mat);
  sol.rotation.x = -Math.PI / 2;
  sol.position.set(p.x, 0.108, p.z);
  parent.add(sol);
  const boule = new Mesh(new IcosahedronGeometry(0.42, 2), new MeshStandardMaterial({ color: "#E8EEF4", metalness: 1, roughness: 0.15, flatShading: true }));
  boule.position.set(p.x, 3.15, p.z);
  parent.add(boule);
  const fil = new Mesh(new CylinderGeometry(0.01, 0.01, 0.4, 4), new MeshBasicMaterial({ color: "#222" }));
  fil.position.set(p.x, 3.5, p.z);
  parent.add(fil);
  // taches de lumiere colorees qui tournent sur la piste et les murs
  const taches = [];
  for (let i = 0; i < 10; i++) {
    const t = new Mesh(new CircleGeometry(0.28, 16), new MeshBasicMaterial({ color: new Color().setHSL(i / 10, 1, 0.6), transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }));
    t.rotation.x = -Math.PI / 2;
    parent.add(t);
    taches.push(t);
  }
  return {
    maj(t) {
      mat.uniforms.temps.value = t;
      boule.rotation.y = t * 0.6;
      taches.forEach((s, i) => {
        const a = t * 0.5 + (i / taches.length) * Math.PI * 2;
        const r = 1.2 + (i % 3) * 1.1;
        s.position.set(p.x + Math.cos(a) * r, 0.115, p.z + Math.sin(a) * r);
      });
    },
  };
}

// ---------------------------------------------------------------- feu de camp
function creerFeu(parent, f) {
  const mat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { temps: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float temps; varying vec2 vUv;
      float bruit(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      float lisse(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(bruit(i), bruit(i+vec2(1,0)), f.x), mix(bruit(i+vec2(0,1)), bruit(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 p = vUv; float n = lisse(vec2(p.x * 5.0, p.y * 4.0 - temps * 3.5)) * 0.6 + lisse(vec2(p.x * 11.0, p.y * 9.0 - temps * 6.0)) * 0.4;
        float forme = (1.0 - abs(p.x - 0.5) * 2.2 - p.y * 0.9) + n * 0.55 - 0.3;
        float a = smoothstep(0.0, 0.35, forme);
        vec3 c = mix(vec3(1.0, 0.25, 0.02), vec3(1.0, 0.85, 0.35), smoothstep(0.1, 0.8, forme));
        gl_FragColor = vec4(c * a * 1.4, a);
        ${SORTIE}
      }`,
  });
  const g = new Group();
  for (let k = 0; k < 3; k++) {
    const flamme = new Mesh(new PlaneGeometry(1.2, 1.6), mat);
    flamme.position.set(f.x, 0.8, f.z);
    flamme.rotation.y = (k * Math.PI) / 3;
    g.add(flamme);
  }
  const lueur = new Mesh(new CircleGeometry(2.6, 32), new MeshBasicMaterial({ color: "#FF8A3C", transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false }));
  lueur.rotation.x = -Math.PI / 2;
  lueur.position.set(f.x, 0.04, f.z);
  g.add(lueur);
  parent.add(g);
  return { maj(t) { mat.uniforms.temps.value = t; lueur.material.opacity = 0.13 + Math.sin(t * 9) * 0.02 + Math.sin(t * 23) * 0.015; } };
}

// ---------------------------------------------------------------- guirlandes du jardin des jeux
function creerGuirlandes(parent, poteaux) {
  if (poteaux.length < 2) return null;
  const paires = [];
  const tri = [...poteaux].sort((a, b) => a.z - b.z || a.x - b.x);
  for (let i = 0; i < tri.length; i++) {
    for (let j = i + 1; j < tri.length; j++) {
      const d = Math.hypot(tri[i].x - tri[j].x, tri[i].z - tri[j].z);
      if (d < 8.6) paires.push([tri[i], tri[j]]);
    }
  }
  const n = paires.length * 14;
  const ampoules = new InstancedMesh(new SphereGeometry(0.055, 8, 6), new MeshBasicMaterial({ color: "#FFE2A0" }), n);
  const m = new Matrix4();
  let k = 0;
  for (const [a, b] of paires) {
    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14;
      m.makeTranslation(a.x + (b.x - a.x) * t, 2.95 - Math.sin(Math.PI * t) * 0.45, a.z + (b.z - a.z) * t);
      ampoules.setMatrixAt(k++, m);
    }
  }
  parent.add(ampoules);
  return { maj(t) { ampoules.material.color.setHSL(0.11, 1, 0.78 + Math.sin(t * 2) * 0.04); } };
}

// ---------------------------------------------------------------- voyants des baies reseau
function creerVoyants(parent, baies) {
  if (!baies.length) return null;
  const par = 36;
  const leds = new InstancedMesh(new BoxGeometry(0.018, 0.012, 0.01), new MeshBasicMaterial({ color: "#FFFFFF" }), baies.length * par);
  const m = new Matrix4();
  const couleurs = [];
  let k = 0;
  for (const b of baies) {
    for (let i = 0; i < par; i++) {
      const rang = i % 12;
      const ligne = Math.floor(i / 12);
      const lx = -0.2 + rang * 0.034;
      const y = 0.52 + ligne * 0.42;
      m.makeTranslation(b.x + lx * Math.cos(b.rot) + 0.47 * Math.sin(b.rot), y, b.z - lx * Math.sin(b.rot) + 0.47 * Math.cos(b.rot));
      leds.setMatrixAt(k, m);
      couleurs.push(Math.random());
      k++;
    }
  }
  parent.add(leds);
  const c = new Color();
  return {
    maj(t) {
      for (let i = 0; i < couleurs.length; i++) {
        const allume = Math.sin(t * (6 + couleurs[i] * 20) + couleurs[i] * 40) > -0.2;
        leds.setColorAt(i, allume ? c.set(couleurs[i] > 0.85 ? "#FFB020" : "#3DFF7A") : c.set("#0A2A12"));
      }
      leds.instanceColor.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- portes (salon VIP, pavillon prive)
function creerPorte(parent, p) {
  const vip = p.id === "vip";
  const g = new Group();
  const mat = p.id === "baddies"
    ? new MeshStandardMaterial({ color: "#FF5FB4", metalness: 0.3, roughness: 0.35 })
    : new MeshStandardMaterial({ color: vip ? "#C9A24A" : "#7A4A2A", metalness: vip ? 0.9 : 0.1, roughness: vip ? 0.3 : 0.6 });
  const battants = [];
  for (const sens of [-1, 1]) {
    const b = new Mesh(new BoxGeometry(p.largeur / 2, 2.5, 0.07), mat);
    b.userData.sens = sens;
    battants.push(b);
    g.add(b);
  }
  g.position.set(p.x, 1.25, p.z);
  if (p.axe === "x") g.rotation.y = Math.PI / 2;
  parent.add(g);
  let ouvert = 0;
  let voulu = 0;
  return {
    ouvrir(o) { voulu = o ? 1 : 0; },
    maj(t, dt) {
      ouvert += (voulu - ouvert) * Math.min(1, dt * 4);
      for (const b of battants) b.position.x = b.userData.sens * (p.largeur / 4 + ouvert * p.largeur * 0.45);
    },
  };
}

// ---------------------------------------------------------------- textes dessines sur des toiles
export function toile(l, h) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  return c;
}

function planche(parent, o, largeur, hauteur, y, canvas, decalage = 0.045) {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  const m = new Mesh(new PlaneGeometry(largeur, hauteur), new MeshBasicMaterial({ map: t, toneMapped: false, transparent: true }));
  m.position.set(o.x + Math.sin(o.rot) * decalage, y, o.z + Math.cos(o.rot) * decalage);
  m.rotation.y = o.rot;
  parent.add(m);
  return { mesh: m, texture: t, canvas };
}

export const POLICE = "\"Bricolage Grotesque\", \"Segoe UI\", Arial, sans-serif";
export const MONO = "\"JetBrains Mono\", Consolas, monospace";

// Un ecran : on redessine TOUT a chaque fois, en repartant d'un pinceau neuf (alignement, police...).
function ecran(parent, o, largeur, hauteur, y, decalage = 0.05) {
  const L = 1024;
  const c = toile(L, Math.round((L * hauteur) / largeur));
  const e = planche(parent, o, largeur, hauteur, y, c, decalage);
  e.dessiner = (fonction) => {
    const g = c.getContext("2d");
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.shadowBlur = 0;
    g.globalAlpha = 1;
    g.fillStyle = "#081527";
    g.fillRect(0, 0, c.width, c.height);
    try { fonction(g, c.width, c.height); } finally { g.restore(); }
    e.texture.needsUpdate = true;
  };
  e.dessiner((g, l, h) => {
    g.fillStyle = "#2D9CF6";
    g.font = `700 ${Math.round(h * 0.2)}px ${MONO}`;
    g.textAlign = "center";
    g.fillText("LIBERTIA", l / 2, h / 2 + h * 0.07);
  });
  return e;
}

// Ecrit un texte qui TIENT dans la largeur (la police retrecit si besoin, jamais de debordement).
export function ecrire(g, texte, x, y, largeur, taille, poids = 700, police = POLICE, min = 0.55) {
  let t = taille;
  g.font = `${poids} ${t}px ${police}`;
  while (g.measureText(texte).width > largeur && t > taille * min) {
    t -= 1;
    g.font = `${poids} ${t}px ${police}`;
  }
  let s = String(texte);
  if (g.measureText(s).width > largeur) {
    while (s.length > 1 && g.measureText(`${s}…`).width > largeur) s = s.slice(0, -1);
    s = `${s}…`;
  }
  g.fillText(s, x, y);
  return t;
}

// Paragraphe coupe en lignes, au plus « max » lignes (la derniere finit par … si le texte est trop long).
export function paragraphe(g, texte, x, y, largeur, interligne, max = 99) {
  const mots = String(texte).split(/\s+/);
  const lignes = [];
  let ligne = "";
  for (const m of mots) {
    const essai = ligne ? `${ligne} ${m}` : m;
    if (g.measureText(essai).width > largeur && ligne) { lignes.push(ligne); ligne = m; } else ligne = essai;
  }
  if (ligne) lignes.push(ligne);
  const gardees = lignes.slice(0, max);
  if (lignes.length > max) {
    let d = gardees[max - 1];
    while (d.length > 1 && g.measureText(`${d}…`).width > largeur) d = d.slice(0, -1);
    gardees[max - 1] = `${d}…`;
  }
  gardees.forEach((l, i) => g.fillText(l, x, y + i * interligne));
  return y + gardees.length * interligne;
}

const COULEURS_SECTIONS = { cybersecurite: "#34D399", iot: "#FBBF24", "dev-web": "#2D9CF6", "dev-mobile": "#A78BFA", "ia-automatisation": "#FB7185", "machine-learning": "#22D3EE", "tp-reseau": "#22D3EE", dojo: "#F87171", sport: "#F59E0B" };
const NOMS_ENSEIGNES = { cybersecurite: "CYBERSÉCURITÉ", iot: "IoT", "dev-web": "DÉVELOPPEMENT WEB", "dev-mobile": "DÉVELOPPEMENT MOBILE", "ia-automatisation": "IA ET AUTOMATISATION", "machine-learning": "MACHINE LEARNING", "tp-reseau": "TP RÉSEAU", dojo: "DOJO · ESPACE COMBAT", sport: "SALLE DE SPORT" };

function enseigne(parent, o) {
  const c = toile(1024, 96);
  const g = c.getContext("2d");
  const couleur = COULEURS_SECTIONS[o.section] || "#2D9CF6";
  const texte = `> ${NOMS_ENSEIGNES[o.section] || ""}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = couleur;
  g.shadowBlur = 26;
  g.fillStyle = couleur;
  const t = ecrire(g, texte, 512, 50, 980, 58, 800);
  g.shadowBlur = 0;
  g.fillStyle = "#FFFFFF";
  g.globalAlpha = 0.85;
  g.font = `800 ${t}px ${POLICE}`;
  g.fillText(texte, 512, 50);
  planche(parent, o, o.largeur, (o.largeur * 96) / 1024, o.y + 0.21, c, 0.04);
}

function neon(parent, o, texte, couleur, sous) {
  const c = toile(1024, 288);
  const g = c.getContext("2d");
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const flou of [40, 18, 0]) {
    g.shadowColor = couleur;
    g.shadowBlur = flou;
    g.fillStyle = flou ? couleur : "#FFFFFF";
    ecrire(g, texte, 512, sous ? 120 : 150, 960, 150, 800);
  }
  if (sous) {
    g.shadowBlur = 0;
    g.fillStyle = "#F4E2B0";
    ecrire(g, sous, 512, 240, 900, 44, 600);
  }
  planche(parent, o, o.largeur, (o.largeur * 288) / 1024, o.y + 0.45, c, 0.04);
}

function tableauBlanc(parent, o) {
  const c = toile(1024, 420);
  const g = c.getContext("2d");
  g.fillStyle = "#FBFBF8";
  g.fillRect(0, 0, 1024, 420);
  g.fillStyle = "#1F3B73";
  ecrire(g, "Idées pour aujourd’hui", 40, 70, 940, 52);
  const idees = ["→ finir un atelier pour gagner une compétence", "→ réviser à la bibliothèque et gagner de l’XP", "→ ouvrir son commerce en ville", "→ … et vous ? Faites votre propre programme"];
  idees.forEach((t, i) => { g.fillStyle = i === 3 ? "#C0392B" : "#243447"; ecrire(g, t, 50, 150 + i * 70, 930, 34, 500); });
  planche(parent, o, o.largeur - 0.1, 1.2, 2.1, c, 0.03);
}

function logoMural(parent, o) {
  const c = toile(1024, 560);
  const g = c.getContext("2d");
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.shadowColor = "#2D9CF6";
  g.shadowBlur = 30;
  g.fillStyle = "#FFFFFF";
  ecrire(g, "LIBERTIA", 512, 240, 940, 190, 800);
  g.shadowBlur = 0;
  g.fillStyle = "#2D9CF6";
  g.fillRect(272, 350, 480, 8);
  g.fillStyle = "#CFE4FA";
  ecrire(g, "La ville où l’on vit, travaille et joue", 512, 440, 960, 44, 600);
  planche(parent, o, o.largeur - 0.1, ((o.largeur - 0.1) * 560) / 1024, o.y + 0.65, c, 0.035);
}

function fronton(parent, o) {
  const c = toile(1024, 96);
  const g = c.getContext("2d");
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#FFFFFF";
  ecrire(g, "LA VILLA · LIBERTIA", 512, 52, 980, 60, 800);
  planche(parent, { ...o, rot: 0 }, 5.8, 0.54, 3.0, c, 0.13);
  planche(parent, { ...o, rot: Math.PI }, 5.8, 0.54, 3.0, c, 0.13);
}
