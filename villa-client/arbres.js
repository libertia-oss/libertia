// Les arbres realistes de la ville : troncs et branches en vraie ecorce (photo + relief), feuillage en cartes de
// feuilles photographiees qui bougent au vent. Generes a l'avance par outils/generer-arbres.mjs (ez-tree, MIT) ;
// ici on lit les fichiers et on les dessine en InstancedMesh, un par cellule (ce qui est derriere la camera n'est pas
// dessine). Les telephones ont la version « legere » ; en qualite economie, la ville garde ses arbres simples.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader } from "three";

/* global __VERSIONS__ */
const VERSIONS = typeof __VERSIONS__ === "object" ? __VERSIONS__ : {};
const url = (nom) => `/assets/villa/arbres/${nom}${VERSIONS[`arbres/${nom}`] ? `?v=${VERSIONS[`arbres/${nom}`]}` : ""}`;

// le vent dans les feuilles (et un peu dans les branches fines) : un balancement qui croit avec la hauteur
const vent = { value: 0 };
export function majVent(t) { vent.value = t; }
// force : le balancement par metre au-dessus de base (m) ; base : la hauteur ou ca commence a bouger
export function aVent(m, force, base = 1.2) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uVent = vent;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uVent;").replace("#include <begin_vertex>", `
      #include <begin_vertex>
      {
        #ifdef USE_INSTANCING
          vec2 ancre = instanceMatrix[3].xz;
        #else
          vec2 ancre = vec2(0.0);
        #endif
        float h = max(position.y - ${base.toFixed(2)}, 0.0);
        float phase = uVent * 1.3 + ancre.x * 0.11 + ancre.y * 0.07;
        float b = (sin(phase) * 0.6 + sin(phase * 2.3 + position.x) * 0.25 + sin(uVent * 6.0 + position.x * 3.0 + position.z * 2.0) * 0.08) * ${force.toFixed(4)};
        transformed.x += b * h;
        transformed.z += b * h * 0.6;
      }`);
  };
  m.customProgramCacheKey = () => `arbre-vent-${force}-${base}`;
}

function lireArbre(tampon) {
  const vue = new DataView(tampon);
  const lg = vue.getUint32(0, true);
  const entete = JSON.parse(new TextDecoder().decode(new Uint8Array(tampon, 4, lg)));
  const base = 4 + lg;
  const tableau = (d) => {
    const T = { Int16Array, Int8Array, Float32Array, Uint16Array, Uint32Array }[d.type];
    return new T(tampon, base + d.decalage, d.n);
  };
  const parties = {};
  for (const [nom, e] of Object.entries(entete)) {
    const q = tableau(e.position);
    const pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = e.bas[i % 3] + ((q[i] + 32768) / 65535) * e.ech[i % 3];
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("normal", new BufferAttribute(tableau(e.normal), 3, true));
    g.setAttribute("uv", new BufferAttribute(tableau(e.uv), 2));
    g.setIndex(new BufferAttribute(tableau(e.index), 1));
    g.computeBoundingSphere();
    parties[nom] = g;
  }
  return parties;
}

// teinte des feuilles par variante : le premier flamboyant est en fleurs (sa couronne rouge-orange, en saison seche)
const ESPECES = {
  manguier: { feuilles: "manguier", teintes: ["#4F7E33", "#5E8A3A"] },
  flamboyant: { feuilles: "flamboyant", teintes: ["#D2552F", "#7FA048"] },
  neem: { feuilles: "neem", teintes: ["#6E9A40", "#78A446"] },
  fromager: { feuilles: "manguier", teintes: ["#456F2C", "#52803A"], toujoursLeger: true },
  buisson: { feuilles: "manguier", teintes: ["#5A8236", "#628C3A"] },
};

// Charge les modeles (2 variantes par espece) et leurs matieres. leger : la version telephone (les geants de la foret,
// vus de loin, sont toujours en version legere).
// (L8 : un seul chargement par fichier et par version, meme si la ville et un autre pays le demandent chacun ; en cas
// d'echec on oublie, pour qu'un nouvel essai refasse la demande)
const dejaCharges = new Map();
export function chargerArbres({ leger = false } = {}) {
  const cle = Boolean(leger);
  if (!dejaCharges.has(cle)) dejaCharges.set(cle, chargerArbresReel({ leger: cle }).catch((e) => { dejaCharges.delete(cle); throw e; }));
  return dejaCharges.get(cle);
}
// les fichiers .bin : une seule demande par adresse (les versions « legere » des geants sont demandees par les deux appels)
const fichiersArbres = new Map();
function lireFichierArbre(adresse) {
  if (!fichiersArbres.has(adresse)) fichiersArbres.set(adresse, fetch(adresse).then(async (r) => { if (!r.ok) throw new Error(`${adresse} : ${r.status}`); return r.arrayBuffer(); }).catch((e) => { fichiersArbres.delete(adresse); throw e; }));
  return fichiersArbres.get(adresse);
}
async function chargerArbresReel({ leger = false } = {}) {
  const chargeur = new TextureLoader();
  const tex = (nom, srgb = true) => new Promise((ok, non) => chargeur.load(url(nom), (t) => { if (srgb) t.colorSpace = SRGBColorSpace; ok(t); }, undefined, non));
  const [ecorce, ecorceN, ...feuilles] = await Promise.all([tex("ecorce.webp"), tex("ecorce-n.webp", false), tex("feuilles-manguier.webp"), tex("feuilles-flamboyant.webp"), tex("feuilles-neem.webp")]);
  // (ez-tree deroule l'ecorce sur la longueur des branches : une photo tous les 10 « metres » de son modele)
  for (const t of [ecorce, ecorceN]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1, 0.1); }
  const parFeuille = { manguier: feuilles[0], flamboyant: feuilles[1], neem: feuilles[2] };
  const matTronc = new MeshStandardMaterial({ map: ecorce, normalMap: ecorceN, color: new Color("#B9A894"), roughness: 0.95 });
  aVent(matTronc, 0.004);
  const modeles = {};
  await Promise.all(Object.entries(ESPECES).flatMap(([esp, e]) => [0, 1].map(async (v) => {
    const p = lireArbre(await lireFichierArbre(url(`${esp}-${v + 1}${leger || e.toujoursLeger ? "-leger" : ""}.bin`)));
    const matFeuilles = new MeshStandardMaterial({ map: parFeuille[e.feuilles], color: new Color(e.teintes[v]), alphaTest: 0.5, side: DoubleSide, roughness: 0.8 });
    aVent(matFeuilles, esp === "buisson" ? 0.006 : esp === "fromager" ? 0.006 : 0.012);
    (modeles[esp] ||= [])[v] = { tronc: p.tronc, feuilles: p.feuilles, matTronc, matFeuilles };
  })));
  return modeles;
}
