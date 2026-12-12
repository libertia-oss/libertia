// Les ANIMAUX en vrai 3D anime : modeles « Ultimate Animated Animal Pack » de Quaternius (licence CC0, domaine public, comme les
// personnages du jeu ; voir docs/CREDITS_SONS.md, section modeles), compresses avec gltfpack (meshopt) dans site/assets/villa/animaux/.
// Chaque modele est charge UNE fois (a la demande), puis clone (SkeletonUtils) pour chaque animal ; son AnimationMixer joue
// Idle / Walk / Gallop selon la vitesse, avec un fondu. En attendant le fichier (ou sans lui : vieux appareil, reseau coupe),
// l'appelant garde son modele simple : rien ne casse.
//   instanceAnimal("dog", { hauteur: 0.6, teinte: "#C99A5B" }) -> { groupe, pret (promesse), maj(dt, vitesse) }
import { AnimationMixer, Box3, Color, Group, LoopOnce, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

const DOSSIER = "/assets/villa/animaux/";
export const MODELES_ANIMAUX = ["dog", "cat", "horse", "cow", "pig", "chicken", "sheep",
  // (08/11) Quaternius CC0 : animaux sauvages et de ferme (« Animated Animal Pack ») et poissons de mer (« Animated Fish Bundle »)
  "deer", "stag", "bull", "donkey", "alpaca", "fox", "wolf", "husky",
  "lion", "elephant", "giraffe", "zebra", "hippo", "rhino",
  "mer-shark", "mer-swordfish", "mer-tuna", "mer-sunfish", "mer-humphead", "mer-clownfish", "mer-blue_tang", "mer-parrot_fish",
  // (08/11) tigre, singe, crocodile (3moji, CC BY-SA 4.0 : credit) ; dauphin et baleine (Quaternius « Animated Fish Pack », CC0)
  "tiger", "monkey", "crocodile", "mer-dolphin", "mer-whale"];
// les modeles qui ne regardent pas vers +z, debout (y) : [tangage x, lacet y] appliques avant la mise a l'echelle
const ORIENTATION = { tiger: [0, Math.PI / 2], crocodile: [0, Math.PI / 2] };
const cache = new Map();                // nom -> promesse { scene, animations }
let chargeur = null;

function charger(nom) {
  if (!MODELES_ANIMAUX.includes(nom)) return Promise.reject(new Error(`animal inconnu : ${nom}`));
  if (!cache.has(nom)) {
    chargeur = chargeur || new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    cache.set(nom, chargeur.loadAsync(`${DOSSIER}${nom}.glb`).catch((e) => { cache.delete(nom); throw e; }));
  }
  return cache.get(nom);
}

// la hauteur du dos (milieu du corps) du modele au repos : la plus haute des positions des sommets du tiers central (en z). Les sommets
// sont pris APRES le squelette (getVertexPosition applique les os : les modeles Quaternius sont en centimetres sous une armature a 0,01)
function hauteurDos(scene) {
  scene.updateMatrixWorld(true);
  const b = new Box3().setFromObject(scene, true);
  const zMin = b.min.z + (b.max.z - b.min.z) * 0.4; const zMax = b.min.z + (b.max.z - b.min.z) * 0.6;
  let haut = -Infinity;
  const v = new Vector3();
  scene.traverse((o) => {
    const p = o.geometry?.getAttribute?.("position");
    if (!o.isMesh || !p) return;
    for (let i = 0; i < p.count; i += 2) {
      if (o.isSkinnedMesh) o.getVertexPosition(i, v); else v.fromBufferAttribute(p, i);
      v.applyMatrix4(o.matrixWorld);
      if (v.z < zMin || v.z > zMax) continue;
      if (v.y > haut) haut = v.y;
    }
  });
  return { haut: haut - b.min.y, boite: b };
}

// hauteur : la hauteur totale voulue (m) ; dos : la hauteur du dos voulue (m), prioritaire (cheval : la selle) ; teinte : la couleur
// du pelage (la matiere « Main » du modele) ; ombre : projette une ombre (le moteur graphique le regle aussi)
export function instanceAnimal(nom, { hauteur = 0.6, dos = null, teinte = null } = {}) {
  const groupe = new Group();
  const etat = { mixer: null, actions: {}, courante: null, pret: false };
  const pret = charger(nom).then((gltf) => {
    const s = clone(gltf.scene);
    if (ORIENTATION[nom]) { s.rotation.x = ORIENTATION[nom][0]; s.rotation.y = ORIENTATION[nom][1]; }
    // la taille : le modele est a une echelle quelconque ; on le ramene a la hauteur voulue (ou a la hauteur de dos voulue)
    const { haut, boite } = hauteurDos(s);
    const k = dos && haut > 0 ? dos / haut : hauteur / Math.max(0.001, boite.max.y - boite.min.y);
    s.scale.setScalar(k);
    s.position.y = -boite.min.y * k;
    // le pelage : une copie de la matiere principale (chaque animal la sienne), teintee
    s.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;                          // (un modele anime peut sortir de sa boite de repos)
      if (teinte && o.material?.name === "Main") { o.material = o.material.clone(); o.material.color = new Color(teinte); }
    });
    groupe.add(s);
    etat.mixer = new AnimationMixer(s);
    for (const clip of gltf.animations) {
      const court0 = clip.name.split("|").pop(); const court = court0.charAt(0).toUpperCase() + court0.slice(1);          // (Gobkit : idle, walk... en minuscules)
      if (etat.actions[court]) continue;
      etat.actions[court] = etat.mixer.clipAction(clip);
    }
    jouer("Idle");
    etat.pret = true;
    return groupe;
  });
  function jouer(nomAnim, fondu = 0.3) {
    const a = etat.actions[nomAnim] || etat.actions.Idle || etat.actions.Swimming_Normal;       // (un poisson n'a que des nages)
    if (!a || a === etat.courante) return;
    a.reset().setEffectiveWeight(1).fadeIn(fondu).play();
    etat.courante?.fadeOut(fondu);
    etat.courante = a;
  }
  // vitesse en m/s : au pas, au trot (Walk accelere) ou au galop ; « special » : une animation une fois (Eating, Jump...)
  function maj(dt, vitesse = 0) {
    if (!etat.mixer) return;
    const v = Math.abs(vitesse);
    if (!Object.keys(etat.actions).length) {                                  // un modele sans squelette (felins, elephant, girafe, zebre) : un balancement de marche
      etat.t = (etat.t || 0) + dt * (2 + v * 2.2); const corps = groupe.children[0];
      if (corps) { const k = Math.min(1, v / 1.2); corps.rotation.z = Math.sin(etat.t) * 0.05 * k; corps.rotation.x = Math.sin(etat.t * 2) * 0.02 * k; corps.position.y = (corps.userData.y0 ??= corps.position.y) + Math.abs(Math.sin(etat.t)) * 0.07 * k; }
      return;
    }
    if (!etat.actions.Idle && etat.actions.Swimming_Normal) {                  // un poisson : il nage toujours, plus vite quand il file
      jouer(v > 3 && etat.actions.Swimming_Fast ? "Swimming_Fast" : "Swimming_Normal"); etat.mixer.update(dt); return;
    }
    const galop = nom === "horse" ? 7 : nom === "dog" ? 3.2 : 2.6;
    if (v < 0.15) jouer(etat.special && etat.actions[etat.special] ? etat.special : "Idle");
    else if (v < galop) { jouer("Walk"); if (etat.courante) etat.courante.timeScale = Math.max(0.6, v / (galop * 0.55)); }
    else { jouer(etat.actions.Gallop ? "Gallop" : "Walk"); if (etat.courante) etat.courante.timeScale = Math.max(0.8, v / (galop * 1.6)); }
    etat.mixer.update(dt);
  }
  function special(nomAnim) {
    const a = etat.actions[nomAnim];
    if (!a) return;
    a.reset().setLoop(LoopOnce, 1).fadeIn(0.2).play();
    a.clampWhenFinished = false;
  }
  return { groupe, pret, maj, special, etat };
}
