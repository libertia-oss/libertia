// Le moteur graphique : UN seul endroit pour tout ce qui rend le jeu plus beau, applique AUTOMATIQUEMENT a tout ce
// qui entre dans la scene, aujourd'hui comme demain. Un nouvel objet (un batiment, une voiture, un jeu, une boutique)
// n'a rien a faire de special pour profiter des graphismes : il est ajoute a la scene (scene.add, groupe.add...), et
// a l'image suivante le moteur lui donne :
//  - des textures nettes de biais (filtrage anisotrope : le sol, les routes, les murs vus de loin ne sont plus flous) ;
//  - les ombres du soleil (qualite haute) : il les recoit, et en projette s'il est de taille raisonnable ;
//  - en ville, la lumiere et les reflets du VRAI ciel de l'heure (bleu le jour, orange au coucher, nuit noire) au lieu
//    d'un studio photo gris identique a midi et a minuit.
// Chaque image, il regle aussi l'ambiance selon l'heure : halo des neons, des fenetres et des lampadaires la nuit,
// etalonnage des couleurs (post-traitement, qualite haute), lumiere de face adoucie la nuit.
//
// Pour un objet qui ne doit PAS etre touche : objet.userData.sansGraphisme = true (rien), ou
// objet.userData.sansOmbre = true (ni recevoir ni projeter d'ombre). Pour fabriquer une matiere qui suit le niveau
// de qualite du joueur : matiere(moteur, { color, map, roughness... }) ; une chose qui brille la nuit (neon, ecran,
// fenetre allumee) : lumineux({ color... }). Voir CLAUDE.md, « Graphismes ».
import {
  CircleGeometry, Color, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, Object3D, PMREMGenerator, Scene,
} from "three";

// les textures d'une matiere qui gagnent a etre nettes de biais
const CARTES = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "bumpMap", "alphaMap", "specularMap"];
// un objet plus grand que ca (rayon, en metres) ne projette pas d'ombre de lui-meme : sols, quartiers fusionnes, mer
const OMBRE_RAYON_MAX = 16;

// Une matiere qui suit le niveau de qualite : physique (reflets, ombres) en haute et moyenne, legere en economie.
export function matiere(moteur, options = {}) {
  if (moteur?.qualite === "economie") {
    const { roughness, metalness, envMapIntensity, ...reste } = options;
    return new MeshLambertMaterial(reste);
  }
  return new MeshStandardMaterial(options);
}

// Une chose qui eclaire elle-meme (neon, ecran, fenetre allumee, phare) : elle ne depend d'aucune lumiere et, la nuit,
// le post-traitement lui donne un halo. intensite > 1 : elle « brille » aussi en plein jour.
export function lumineux({ intensite = 1, ...options } = {}) {
  const m = new MeshBasicMaterial(options);
  if (intensite !== 1) m.color.multiplyScalar(intensite);
  m.userData.lumineux = true;
  return m;
}

export function installerGraphisme(moteur) {
  const { renderer, scene } = moteur;
  const qualite = moteur.qualite;
  const anisotropie = Math.min(renderer.capabilities.getMaxAnisotropy?.() || 1, qualite === "economie" ? 2 : qualite === "moyenne" ? 4 : 8);

  // ---------- 1. tout ce qui est ajoute a la scene passe par le moteur ----------
  // (Object3D.add est le passage oblige de three.js : on note les nouveaux venus, on les traite avant l'image suivante)
  const nouveaux = new Set();
  const ajouter = Object3D.prototype.add;
  if (!Object3D.prototype.add.__graphisme) {
    Object3D.prototype.add = function (...objets) {
      const r = ajouter.apply(this, objets);
      for (const o of objets) if (o?.isObject3D) nouveaux.add(o);
      return r;
    };
    Object3D.prototype.add.__graphisme = true;
  }
  const texturesVues = new WeakSet();
  const affuter = (t) => {
    if (!t?.isTexture || texturesVues.has(t)) return;
    texturesVues.add(t);
    if (t.anisotropy >= anisotropie) return;
    t.anisotropy = anisotropie;
    if (t.version > 0 && t.image) t.needsUpdate = true;       // deja envoyee a la carte graphique : on la renvoie une fois
  };
  const ombresActives = () => renderer.shadowMap.enabled;
  const ameliorer = (racine) => {
    racine.traverse((o) => {
      if (o.userData.sansGraphisme || o.userData.__graphisme) return;
      if (!(o.isMesh || o.isPoints || o.isSprite)) return;
      o.userData.__graphisme = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m) for (const c of CARTES) affuter(m[c]);
      if (!o.isMesh || o.userData.sansOmbre || !ombresActives()) return;
      const eclaire = mats.every((m) => m && !m.transparent && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial));
      if (!eclaire) return;
      o.receiveShadow = true;
      if (!o.castShadow) {
        const g = o.geometry;
        if (g && !g.boundingSphere) g.computeBoundingSphere();
        const s = o.scale;
        const rayon = (g?.boundingSphere?.radius || 0) * Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z));
        if (rayon > 0.05 && rayon < OMBRE_RAYON_MAX) o.castShadow = true;
      }
    });
  };
  // ce qui est deja dans la scene au demarrage
  ameliorer(scene);

  // ---------- 2. en ville : la lumiere du vrai ciel ----------
  // Le ciel de la ville (degrade, soleil, nuages, lune) est photographie dans toutes les directions et sert de lumiere
  // d'ambiance et de reflets (voitures, vitres, carrosseries, avatars). Il est repris quand l'heure change.
  const pmrem = new PMREMGenerator(renderer);
  const sceneCiel = new Scene();
  const solCiel = new Mesh(new CircleGeometry(900, 24), new MeshBasicMaterial({ color: "#6E665A" }));
  solCiel.rotation.x = -Math.PI / 2;
  solCiel.position.y = -2;
  let cielVille = null;
  let envVille = null;
  let cleEnv = "";
  let envAutre = null;            // la lumiere d'ambiance hors de la ville (la villa), rendue a la sortie
  let intensiteAutre = 1;
  let envVillePosee = false;
  const solJour = new Color("#7D7464");
  const solNuit = new Color("#121318");
  const photographierCiel = (vv) => {
    if (!cielVille) {
      cielVille = new Mesh(vv.ville.ciel.geometry, vv.ville.ciel.material);
      cielVille.frustumCulled = false;
      sceneCiel.add(cielVille, solCiel);
    }
    solCiel.material.color.copy(solNuit).lerp(solJour, vv.jour ?? 1);
    const ancien = envVille;
    envVille = pmrem.fromScene(sceneCiel, 0, 0.5, 1200).texture;
    if (envVillePosee) scene.environment = envVille;
    ancien?.dispose();
  };

  let hemiVu = null;
  const lumiereCiel = () => {
    if (!hemiVu) scene.traverse((o) => { if (o.isHemisphereLight && !hemiVu) hemiVu = o; });
    return hemiVu;
  };

  // ---------- 3. chaque image : l'ambiance selon l'heure ----------
  const avantRendu = () => {
    if (nouveaux.size) {
      for (const o of nouveaux) ameliorer(o);
      nouveaux.clear();
    }
    const vv = moteur.vieVille;
    const enVille = Boolean(vv?.enVille && vv.ville?.ciel);
    const jour = enVille ? (vv.jour ?? 1) : 1;
    const nuit = 1 - jour;

    if (enVille && qualite !== "economie") {
      const cle = `${Math.round((vv.heure ?? 12) * 6)}`;          // toutes les 10 minutes de Soléra
      if (cle !== cleEnv) { cleEnv = cle; photographierCiel(vv); }
      if (!envVillePosee || scene.environment !== envVille) {
        if (!envVillePosee) { envAutre = scene.environment; intensiteAutre = scene.environmentIntensity; }
        scene.environment = envVille;
        envVillePosee = true;
      }
      scene.environmentIntensity = 0.75 + 0.6 * nuit;       // (la nuit : le clair de lune sur les facades)
      // le ciel eclaire deja l'ambiance : la lumiere d'ambiance uniforme (hemisphere) recule, le soleil domine et les
      // ombres se voient enfin (avant : ambiance + studio gris = ombres presque invisibles a midi)
      const hemi = lumiereCiel();
      if (hemi) hemi.intensity = (0.1 + 1.5 * jour) * 0.5;
    } else if (envVillePosee) {
      scene.environment = envAutre;
      scene.environmentIntensity = intensiteAutre;
      envVillePosee = false;
    }

    // la chaussee mouillee d'une ville humide : les neons, lampadaires et phares s'y refletent (pluie-routes.js)
    try { vv?.routes?.avantRendu(vv); } catch (e) { console.warn("pluie sur les routes", e); vv.routes = null; }

    // la lumiere qui suit la camera (visages lisibles) : la nuit, elle eclairait toute la rue comme en plein jour
    const face = moteur.lumiereFace;
    if (face) face.intensity = 0.9 * (0.35 + 0.65 * jour);

    // le post-traitement (qualite haute) : la nuit, les choses lumineuses (neons, enseignes, fenetres, phares,
    // lampadaires) ont un halo ; l'etalonnage passe d'un jour chaud et vif a une nuit bleutee
    const compo = moteur.composition?.();
    if (compo) {
      if (compo.halo) {
        compo.halo.threshold = 2.4 - 1.35 * nuit;
        compo.halo.strength = 0.3 + 0.32 * nuit;
        compo.halo.radius = 0.3 + 0.25 * nuit;
      }
      compo.etalonnage?.regler({ nuit, temps: moteur.t || 0 });
    }
  };

  return { avantRendu, ameliorer, anisotropie };
}
