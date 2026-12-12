// Le DECOR de paysage du monde d'un pays : rochers, falaises, cactus, pins, palmiers, buissons, fleurs, troncs, tentes, feux de camp, statues.
// Modeles « Nature Kit » de Kenney (CC0, domaine public, kenney.nl), copies dans site/assets/villa/decor/ ; chaque modele est fondu en UNE geometrie
// et pose en instances (un seul appel de dessin par modele). Chaque pays a son propre assortiment par type de zone (savane, foret, neige, dunes...).
import { Group, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, Euler } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { dansPoly, graine } from "../lib/jeux/cartes/generateurs.js";
import { matiere } from "./graphisme.js";
import { partagerImages } from "./chargeur-partage.js";

const DOSSIER = "/assets/villa/decor/";
// [modele, nombre par hectare, echelle min, echelle max] pour chaque type de zone ; « rives » : le long de l'eau
const ASSORTIMENT = {
  akwabie: {
    savane: [["tree_fat", 0.35, 1.3, 2.0], ["rock_smallA", 0.5, 0.9, 1.6], ["rock_largeA", 0.12, 1.0, 1.8], ["plant_bush", 0.8, 0.9, 1.5], ["flower_yellowA", 1.2, 1.2, 2.0], ["log", 0.06, 1, 1.4]],
    foret: [["tree_palmTall", 1.0, 1.2, 1.8], ["tree_fat", 0.7, 1.2, 1.9], ["plant_bushDetailed", 1.2, 1, 1.6], ["mushroom_red", 0.3, 1.5, 2.5], ["stump_old", 0.1, 1, 1.4]],
    colline: [["rock_largeB", 0.4, 1.2, 2.5], ["cliff_rock", 0.12, 1.5, 3.0], ["plant_bushLarge", 0.7, 1, 1.6], ["tree_fat", 0.3, 1.2, 1.8]],
    plage: [["tree_palm", 0.5, 1.4, 2.0], ["tree_palmBend", 0.4, 1.4, 2.0], ["rock_smallB", 0.3, 1, 1.6]],
    peche: [["log", 0.2, 1, 1.5], ["rock_smallA", 0.6, 1, 1.6], ["plant_bush", 0.8, 1, 1.5], ["canoe", 0.02, 1.2, 1.4]],
  },
  norvalie: {
    foret: [["tree_pineTallA", 1.6, 1.4, 2.2], ["tree_pineTallB", 1.2, 1.4, 2.2], ["tree_pineRoundA", 0.7, 1.3, 2.0], ["log", 0.2, 1.1, 1.6], ["stump_old", 0.2, 1, 1.4], ["mushroom_red", 0.4, 1.5, 2.5]],
    neige: [["rock_largeA", 0.3, 1.2, 2.4], ["rock_tallA", 0.18, 1.2, 2.2], ["tree_pineTallA", 0.3, 1.3, 2.0], ["cliff_rock", 0.08, 1.5, 3.0]],
    colline: [["tree_pineRoundA", 0.9, 1.3, 2.0], ["rock_largeC", 0.35, 1.2, 2.4], ["cliff_large_rock", 0.1, 1.5, 3.0], ["plant_bush", 0.5, 1, 1.4]],
    peche: [["log", 0.2, 1, 1.5], ["rock_smallA", 0.6, 1, 1.6], ["tent_detailedClosed", 0.05, 1.3, 1.5], ["campfire_stones", 0.05, 1.3, 1.5]],
  },
  kazehon: {
    riz: [["stone_smallA", 0.3, 1, 1.6], ["plant_flatShort", 1.5, 1.2, 2.0]],
    foret: [["tree_default", 1.0, 1.3, 2.0], ["tree_oak", 0.6, 1.3, 2.0], ["tree_pineRoundA", 0.6, 1.2, 1.8], ["rock_tallA", 0.2, 1.2, 2.2], ["mushroom_red", 0.3, 1.5, 2.5], ["statue_column", 0.02, 1.3, 1.6]],
    parc: [["tree_oak", 0.7, 1.4, 2.0], ["statue_head", 0.04, 1.4, 1.8], ["rock_smallB", 0.5, 1, 1.6], ["flower_purpleA", 1.5, 1.2, 2.0], ["plant_bush", 0.6, 1, 1.4]],
    colline: [["rock_tallB", 0.3, 1.2, 2.4], ["tree_pineRoundA", 0.8, 1.3, 2.0], ["cliff_rock", 0.1, 1.5, 3.0]],
    plage: [["tree_palm", 0.3, 1.3, 1.9], ["rock_smallA", 0.4, 1, 1.6]],
    peche: [["log", 0.2, 1, 1.5], ["rock_smallB", 0.6, 1, 1.6], ["plant_bush", 0.6, 1, 1.4]],
  },
  mesaria: {
    dunes: [["cactus_tall", 0.5, 1.3, 2.2], ["cactus_short", 0.7, 1.3, 2.2], ["rock_largeA", 0.2, 1.2, 2.4], ["cliff_rock", 0.1, 1.5, 3.0]],
    savane: [["cactus_tall", 0.3, 1.3, 2.0], ["cactus_short", 0.5, 1.3, 2.0], ["rock_largeB", 0.3, 1.2, 2.4], ["tree_fat", 0.1, 1.2, 1.7], ["plant_bush", 0.8, 1, 1.5], ["flower_redA", 1.0, 1.2, 2.0]],
    foret: [["tree_pineDefaultA", 1.2, 1.4, 2.2], ["tree_oak", 0.5, 1.4, 2.0], ["log", 0.2, 1.1, 1.6], ["stump_old", 0.15, 1, 1.4]],
    colline: [["cliff_large_rock", 0.2, 1.5, 3.2], ["rock_tallA", 0.3, 1.2, 2.4], ["cactus_tall", 0.2, 1.3, 2.0]],
    plage: [["tree_palm", 0.3, 1.3, 1.9], ["rock_smallB", 0.4, 1, 1.6]],
    peche: [["log", 0.2, 1, 1.5], ["tent_detailedOpen", 0.05, 1.3, 1.5], ["campfire_stones", 0.05, 1.3, 1.5], ["rock_smallA", 0.5, 1, 1.5]],
  },
};
const MARINS = ["ship-small", "ship-medium", "boat-row-large", "boat-row-small", "ship-wreck", "chest", "structure-platform-dock"];
// le rayon de collision (m, avant l'echelle) des elements SOLIDES du decor : une voiture ou un piéton ne les traverse pas (buissons, fleurs, troncs couches : on passe)
const SOLIDE = { tree_oak: 0.5, tree_fat: 0.6, tree_default: 0.45, tree_pineTallA: 0.4, tree_pineTallB: 0.4, tree_pineRoundA: 0.45, tree_pineDefaultA: 0.45, tree_palm: 0.35, tree_palmTall: 0.35, tree_palmBend: 0.35,
  "tree-large": 0.45, "tree-small": 0.35, cactus_short: 0.3, cactus_tall: 0.35, rock_largeA: 0.8, rock_largeB: 0.8, rock_largeC: 0.8, rock_tallA: 0.6, rock_tallB: 0.6, rock_smallA: 0.4, rock_smallB: 0.4, stone_smallA: 0.3,
  cliff_rock: 1.2, cliff_large_rock: 1.6, tent_detailedOpen: 1.0, tent_detailedClosed: 1.0, campfire_stones: 0.5, stump_old: 0.35, planter: 0.5 };
const PLAFOND = { haute: 7000, moyenne: 2500 };
const CELLULE = 300;                  // le decor est range par cellules de 300 m : chacune est cachee par le champ de vision et au-dela de PORTEE
const PORTEE = 650;

export function poserDecor(moteur, C, monde, racine) {
  const qualite = moteur.qualite; const plafond = PLAFOND[qualite]; const assort = ASSORTIMENT[C.id]; if (!plafond || !assort) return null;
  const r = graine(C.id.length * 977 + 31);
  // 1. les points : par zone, un nombre d'instances selon l'aire (hectares) ; seulement sur un sol libre (ni eau, ni route, ni batiment)
  const demandes = new Map();                                                  // modele -> [{ x, z, s, cap }]
  const boite = (poly) => { let x0 = 1e9; let z0 = 1e9; let x1 = -1e9; let z1 = -1e9; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, z0, x1, z1 }; };
  let total = 0;
  for (const zo of C.zones) {
    const liste = assort[zo.type]; if (!liste) continue;
    const b = boite(zo.poly); const ha = ((b.x1 - b.x0) * (b.z1 - b.z0) * 0.55) / 10000;
    for (const [modele, parHa, smin, smax] of liste) {
      const n = Math.round(ha * parHa * (qualite === "haute" ? 8 : 4));
      for (let k = 0; k < n; k++) {
        for (let essai = 0; essai < 6; essai++) {
          const x = b.x0 + r() * (b.x1 - b.x0); const z = b.z0 + r() * (b.z1 - b.z0);
          if (!dansPoly(x, z, zo.poly) || !monde.libreDePlanter(x, z) || !monde.libre(x, z, 1.5)) continue;
          if (!demandes.has(modele)) demandes.set(modele, []); demandes.get(modele).push({ x, z, s: smin + r() * (smax - smin), cap: r() * 6.28 }); total++; break;
        }
      }
    }
  }
  // les JARDINS : un arbre (parfois deux) et une jardiniere pres de chaque maison (« City Kit Suburban » de Kenney, CC0) ; jamais sur la route ni dans un batiment
  { const parMaison = qualite === "haute" ? 1 : 0.5;
    for (const v of C.villes) for (const lot of v.lots || []) {
      if (lot.prop?.cat !== "maison" || r() > parMaison || !lot.poly) continue;
      const k = Math.floor(r() * lot.poly.length); const [px, pz] = lot.poly[k]; const dx = px - lot.cx; const dz = pz - lot.cz; const d = Math.hypot(dx, dz) || 1;
      for (const [modele, ext, s0, s1] of [[r() < 0.5 ? "tree-large" : "tree-small", 2.2, 2.2, 3.2], ["planter", 1.0, 1.4, 1.8]]) {
        const x = px + (dx / d) * ext + (r() - 0.5) * 1.5; const z = pz + (dz / d) * ext + (r() - 0.5) * 1.5;
        if (!monde.libreDePlanter(x, z) || !monde.libre(x, z, 1.2)) continue;
        if (!demandes.has(modele)) demandes.set(modele, []); demandes.get(modele).push({ x, z, s: s0 + r() * (s1 - s0), cap: r() * 6.28 }); total++;
      }
    } }
  // la MARINE (« Pirate Kit » de Kenney, CC0) : bateaux amarres pres des rives des villes, epaves et coffres au fond, aux sites de plongee
  { const nb = qualite === "haute" ? 5 : 2; const ajouter = (modele, x, z, s, y = null) => { if (!demandes.has(modele)) demandes.set(modele, []); demandes.get(modele).push({ x, z, s, cap: r() * 6.28, y }); total++; };
    for (const v of C.villes) { let n = 0;
      for (let essai = 0; essai < 400 && n < nb; essai++) {
        const a = r() * 6.283; const d = 80 + r() * 650; const x = v.centre.x + Math.sin(a) * d; const z = v.centre.z + Math.cos(a) * d;
        if (!monde.surEau(x, z) || monde.hauteur(x, z) > -1.5) continue;                                    // de l'eau, pas trop au large... de l'eau assez profonde pour flotter
        if (![[16, 0], [-16, 0], [0, 16], [0, -16]].some(([dx, dz]) => !monde.surEau(x + dx, z + dz))) continue;      // une rive a moins de 16 m
        ajouter(["ship-small", "boat-row-large", "ship-medium", "boat-row-small", "ship-small"][n % 5], x, z, 1.8 + r() * 0.8, -0.5); n++;
      } }
    for (const a of C.activites) if (a.id.startsWith("plongee")) { ajouter("ship-wreck", a.x + 6, a.z, 3.2, monde.hauteur(a.x + 6, a.z) + 0.2); ajouter("chest", a.x - 2, a.z + 3, 2.0, monde.hauteur(a.x - 2, a.z + 3)); }
  }
  if (!total) return null;
  const reduire = total > plafond ? plafond / total : 1;                       // trop d'instances pour cet appareil : on en garde une part, au hasard
  const groupe = new Group(); groupe.name = "decor-nature"; racine.add(groupe); const cellulesDecor = [];
  // 2. les modeles : charges a la demande, fondus en une geometrie, poses en instances
  const chargeur = new GLTFLoader(); chargeur.register(partagerImages); const o = new Object3D(); const m4 = new Matrix4();
  for (const [modele, pts] of demandes) {
    chargeur.loadAsync(`${DOSSIER}${["tree-large", "tree-small", "planter"].includes(modele) ? "suburban/" : MARINS.includes(modele) ? "marine/" : ""}${modele}.glb`).then((gltf) => {
      const geos = []; let materiau = null; gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((m) => { if (!m.isMesh) return; const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); for (const nom of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(nom)) g.deleteAttribute(nom); geos.push(g.index ? g.toNonIndexed() : g); materiau = materiau || m.material; });
      if (!geos.length) return; const geo = mergeGeometries(geos, false); if (!geo) return;
      const mat = matiere(moteur, { map: materiau?.map || null, color: materiau?.map ? "#FFFFFF" : (materiau?.color || "#8A8A8A"), roughness: 0.92 });
      const gardes = pts.filter((p) => p.y != null || reduire >= 1 || r() < reduire); if (!gardes.length) return;
      if (SOLIDE[modele] && monde.obstacle) for (const p of gardes) monde.obstacle({ x: p.x, z: p.z, r: SOLIDE[modele] * p.s, haut: 4 });
      const cellules = new Map(); for (const p of gardes) { const k = `${Math.floor(p.x / CELLULE)}:${Math.floor(p.z / CELLULE)}`; if (!cellules.has(k)) cellules.set(k, []); cellules.get(k).push(p); }
      for (const [k, liste] of cellules) {
        const im = new InstancedMesh(geo, mat, liste.length); im.name = `decor-${modele}`; im.castShadow = false; im.receiveShadow = true;
        liste.forEach((p, i) => { o.position.set(p.x, p.y ?? monde.hauteur(p.x, p.z) - 0.05, p.z); o.rotation.set(0, p.cap, 0); o.scale.setScalar(p.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.userData.cx = (Number(k.split(":")[0]) + 0.5) * CELLULE; im.userData.cz = (Number(k.split(":")[1]) + 0.5) * CELLULE; cellulesDecor.push(im); groupe.add(im);
      }
    }).catch(() => { /* le fichier manque : ce modele est simplement absent */ });
  }
  void m4; void Quaternion; void Vector3; void Euler;
  // appele a chaque image : on cache les cellules trop loin (les autres sont deja ecartees par le champ de vision)
  return { maj(camera) { for (const im of cellulesDecor) im.visible = Math.hypot(im.userData.cx - camera.position.x, im.userData.cz - camera.position.z) < PORTEE; } };
}
