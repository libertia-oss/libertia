// Les personnages de la villa : deux modeles Quaternius (licence CC0, voir docs/PERSONNAGES.md), un homme et une femme, deja
// animes (repos, marche, course, salut…). Ils remplacent le petit bonhomme construit en code ; ce dernier ne sert plus que pour
// les costumes complets et le repli si les fichiers ne se chargent pas.
// Le personnage est PERSONNALISE : teint, yeux, couleurs de la tenue (avec motifs), bas (pantalon, short, jupe), chaussures,
// coiffures, barbes, chapeaux, lunettes, bijoux, sac, cols et manches longues, capuche... Les cheveux et la tenue du modele sont
// remplaces par des pieces faites en code (avatar-parures.js), posees sur les os. Un avatar d'apres photo suit le meme chemin :
// le teint, les yeux, les cheveux (style, longueur, volume), la barbe, les lunettes et les proportions viennent de la photo.
import {
  AnimationMixer, Box3, BoxGeometry, BufferAttribute, Color, CylinderGeometry, Group, LoopOnce, LoopRepeat, Mesh, Quaternion, SphereGeometry, TorusGeometry,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  accessoireTete, assombrir, barbe, bijouBague, bijouPoignet, bijouTete, BUSTE, coiffure, eclaircir, jeuMatieres, lunettes, montre, pieceBuste, RECETTES, segment, SOULIERS_RECETTES,
  TETE, tissu, poser, cyl,
} from "./avatar-parures.js";

const FICHIERS = { homme: "/assets/villa/personnages/homme.glb", femme: "/assets/villa/personnages/femme.glb" };
const HAUTEUR = 1.8;                 // metres : la taille d'un personnage a l'echelle 1
const MODELES = {};

// A appeler avant le premier creerAvatar. Un echec (reseau, fichier absent) laisse l'ancien bonhomme : le jeu ne casse jamais.
export async function chargerPersonnages() {
  const chargeur = new GLTFLoader();
  await Promise.all(Object.entries(FICHIERS).map(async ([cle, chemin]) => {
    try {
      const gltf = await chargeur.loadAsync(chemin);
      const boite = new Box3().setFromObject(gltf.scene);
      const haut = boite.max.y - boite.min.y;
      if (!(haut > 0) || !gltf.animations?.length) throw new Error("modele inutilisable");
      zones(gltf.scene);
      MODELES[cle] = { scene: gltf.scene, clips: gltf.animations, echelle: HAUTEUR / haut, pied: boite.min.y, pieds: mesurerPieds(gltf.scene) };
    } catch (e) { console.warn("[personnages] modele indisponible :", cle, e?.message || e); }
  }));
  return Boolean(MODELES.homme && MODELES.femme);
}

// Le genre du modele : « genre » enregistre dans l'avatar ; sinon, pour un avatar d'apres photo, celui deduit de la photo.
export const genreDe = (a) => (a.genre === "femme" || (!a.genre && a.photo?.corps?.genre === "fille") ? "femme" : "homme");

// Un modele vaut pour tout avatar sans costume complet (les costumes gardent le bonhomme en code), photo comprise.
export const modeleDispo = (a) => Boolean(MODELES[genreDe(a)]) && (!a.costume || a.costume === "aucun") && !a.chibi;

// ------------------------------------------------------------------------------ zones du corps (haut sans manches, short)
// Pour chaque sommet du modele : de combien il suit un bras (x), un mollet (y) ou une cuisse (z). Le vetement s'y colore en teint de peau
// (debardeur : le bras ; short : le mollet) : on raccourcit un vetement sans changer le maillage.
function zones(scene) {
  scene.traverse((o) => {
    if (!o.isSkinnedMesh || o.geometry.getAttribute("zone")) return;
    const os = o.skeleton.bones.map((b) => b.name);
    const bras = os.map((n) => /^(UpperArm|LowerArm|Wrist)[LR]$/.test(n));
    const mollet = os.map((n) => /^LowerLeg[LR]$/.test(n));
    const cuisse = os.map((n) => /^UpperLeg[LR]$/.test(n));
    const g = o.geometry, ji = g.getAttribute("skinIndex"), pw = g.getAttribute("skinWeight");
    if (!ji || !pw) return;
    const z = new Float32Array(ji.count * 3);
    for (let i = 0; i < ji.count; i++) {
      for (let k = 0; k < 4; k++) {
        const j = ji.getComponent(i, k), w = pw.getComponent(i, k);
        if (bras[j]) z[i * 3] += w;
        if (mollet[j]) z[i * 3 + 1] += w;
        if (cuisse[j]) z[i * 3 + 2] += w;
      }
    }
    g.setAttribute("zone", new BufferAttribute(z, 3));
  });
}

// La boite de chaque pied du modele (les sommets des chaussures qui suivent FootL / FootR), dans le repere du modele a l'etat de repos :
// les souliers de la garde-robe (sandales, talons) se posent dessus. Mesure une fois par modele.
function mesurerPieds(scene) {
  const r = {};
  scene.updateMatrixWorld(true);
  const v = new Vector3();
  scene.traverse((o) => {
    if (!o.isSkinnedMesh || !/Feet/.test(o.name)) return;
    o.skeleton.update();
    const noms = o.skeleton.bones.map((b) => b.name), ji = o.geometry.getAttribute("skinIndex"), pw = o.geometry.getAttribute("skinWeight");
    for (let i = 0; i < ji.count; i++) {
      let meilleur = null, w0 = 0;
      for (let k = 0; k < 4; k++) { const w = pw.getComponent(i, k); if (w > w0) { w0 = w; meilleur = noms[ji.getComponent(i, k)]; } }
      const c = meilleur === "FootL" ? "L" : meilleur === "FootR" ? "R" : null;
      if (!c) continue;
      (r[c] ||= new Box3()).expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld));
    }
  });
  return r;
}

// Habille une matiere du modele : un motif de tissu et/ou des zones « peau ». Programme partage entre toutes les copies.
function teindre(m, o) {
  const u = { uPeau: { value: new Color(o.peau) }, uZ: { value: new Vector3(o.bras ? 1 : 0, o.mollets ? 1 : 0, o.cuisses ? 1 : 0) }, uC2: { value: new Color(o.c2 || "#FFFFFF") }, uMotif: { value: o.motif || 0 } };
  m.userData.uniformes = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 zone;\nvarying vec3 vZone;\nvarying vec3 vLoc;")
      .replace("#include <skinning_vertex>", "#include <skinning_vertex>\nvZone = zone;\nvLoc = transformed * 100.0;   // le maillage est en centimetres : on revient a peu pres aux metres");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vZone;\nvarying vec3 vLoc;\nuniform vec3 uPeau;\nuniform vec3 uZ;\nuniform vec3 uC2;\nuniform float uMotif;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        if (uMotif > 0.5) {
          float mo;
          if (uMotif < 1.5) mo = step(0.5, fract(vLoc.y * 15.0));
          else if (uMotif < 2.5) mo = abs(step(0.5, fract(vLoc.y * 13.0)) - step(0.5, fract(vLoc.x * 13.0)));
          else { vec2 q = fract(vLoc.xy * 9.0 + vec2(0.5 * step(0.5, fract(vLoc.y * 4.5)), 0.0)) - 0.5; mo = step(length(q), 0.27); }
          diffuseColor.rgb = mix(diffuseColor.rgb, uC2, mo * (uMotif < 1.5 ? 1.0 : 0.9));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, uPeau, smoothstep(0.35, 0.65, dot(vZone, uZ)));`);
  };
  m.customProgramCacheKey = () => "perso-zones";
  m.needsUpdate = true;
}

// ------------------------------------------------------------------------------ pose des pieces sur les os
// Un repere en metres, aligne sur le monde au repos (le modele non mis a l'echelle), dont l'origine est le point `monde` : tout ce
// qu'on y met suit l'os. (Les os du modele sont a l'echelle 100 : le repere reprend 0,01.)
function repere(os, nom, monde) {
  const os1 = os[nom];
  if (!os1) return null;
  const r = new Group();
  const q = new Quaternion();
  os1.getWorldQuaternion(q);
  r.quaternion.copy(q.invert());
  r.scale.setScalar(0.01);
  r.position.copy(os1.worldToLocal(new Vector3(...monde)));
  os1.add(r);
  return r;
}
const rest = (o) => o.getWorldPosition(new Vector3());

// quel mouvement du modele pour chaque geste du jeu
const POSE_CHAISE = { cuisseG: -1.47, cuisseD: -1.47, brasG: -0.9, brasD: -0.9, buste: 0, genou: 0, hanches: 0.46 };
const GESTES = {
  applaudit: "Wave", danse: "Wave", salue: "Wave", gifle: "Punch_Left", chute: "Death", plongeon: "Roll",
  manger: "Interact", boire: "Interact", poignee: "Interact", bise: "Interact", calin: "Interact", check: "Interact", grab: "Interact",
};
const MANCHES_LONGUES = new Set(["sweat", "chemise", "veste", "costume", "boubou", "tunique"]);
const EPAIS = (x, a, b, d = 1) => Math.min(b, Math.max(a, Number.isFinite(Number(x)) ? Number(x) : d));

// k : les proportions calculees par avatar.js (corpulence ou morphologie d'une photo)
export function creerCorpsModele(a, k = {}) {
  const genre = genreDe(a);
  const M = MODELES[genre];
  const scene = clone(M.scene);
  scene.updateMatrixWorld(true);
  const photo = a.photo && typeof a.photo === "object" ? a.photo : null;
  const mat = jeuMatieres();
  const T = TETE[genre], B = BUSTE[genre];
  const c1r = a.couleurTenue || "#2D9CF6", c2r = a.couleur2 || "#F4F4F2";
  const MOTIFS = ["rayures", "carreaux", "wax"];
  // un ensemble de la garde-robe (avatar-parures.js) choisit sa base (haut, bas, couleurs) et pose ses pieces en plus
  const habitId = typeof a.habit === "string" && Object.hasOwn(RECETTES, a.habit) ? a.habit : null;
  const R = habitId ? RECETTES[habitId]({ c1: c1r, c2: c2r, motif: MOTIFS.includes(a.motif) ? a.motif : null, genre, T, B }) : null;
  const bs = R?.base || {};
  const tenue = bs.tenue ?? (a.tenue || "tshirt");
  const c1 = bs.c ?? c1r, c2 = bs.c2 ?? c2r;
  const peau = a.peau || "#C68B59";
  const sansManches = tenue === "debardeur";
  const long_ = tenue === "robe" || tenue === "boubou" || Boolean(bs.jambes);          // robe : les jambes sont nues sous le tissu
  const typeBas = R ? (bs.short ? "short" : "pantalon") : a.typeBas;
  const jupeBas = typeBas === "jupe" || long_;
  const short = typeBas === "short" || jupeBas;
  const motif = MOTIFS.indexOf(R ? bs.motif : a.motif) + 1;
  const avec = (n) => a.accessoire === n || a.accessoire2 === n;
  const souliers = typeof a.souliers === "string" && Object.hasOwn(SOULIERS_RECETTES, a.souliers) ? a.souliers : null;
  const sandales = souliers === "sandales";

  // --- les couleurs du modele : chaque joueur a ses propres copies des matieres, jamais partagees
  const haut = tenue === "costume" ? "#15171C" : tenue === "boubou" ? c2 : c1;
  const gilet = tenue === "costume" ? "#F4F4F2" : tenue === "veste" ? c2 : tenue === "chemise" ? eclaircir(c1, 0.18) : eclaircir(haut, 0.14);
  const bas = bs.bas ?? (a.bas || "#1F2A44");
  const sourcils = a.pilosite || a.couleurCheveux || "#1B1612";
  const COULEURS = genre === "femme"
    ? { White: haut, Orange: bas, Grey: a.chaussures, Hair_Brown: sourcils, Brown: a.yeux }
    : { Green: haut, LightGreen: gilet, Brown2: bas, Brown: assombrir(bas, 0.3), Black: a.chaussures, Grey: assombrir(a.chaussures || "#1B1D22", 0.2), Eyebrows: sourcils, Eye: a.yeux, Gold: "#D4AF37" };
  const materiaux = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.material = o.material.clone();
    const n = o.material.name;
    if (n === "Skin") o.material.color = new Color(peau);
    else if (sandales && genre === "homme" && n === "Grey") o.material.color = new Color(peau);          // sandales : le pied nu sur la semelle
    else if (COULEURS[n]) o.material.color = new Color(COULEURS[n]);
    // les cheveux, le sac et les habits du modele sont remplaces par nos pieces
    if (n === "Hair" || n === "Hair_Blond" || /^Backpack/.test(o.name)) o.visible = false;
    const haut_ = genre === "femme" ? n === "White" : n === "Green" || n === "LightGreen";
    const jambes = genre === "femme" ? n === "Orange" : n === "Brown2" || n === "Brown";
    if ((haut_ && (motif || sansManches)) || (jambes && short)) {
      const base = n === "LightGreen" ? gilet : haut;
      teindre(o.material, { peau, motif: haut_ && tenue !== "costume" && tenue !== "boubou" || (tenue === "boubou" && motif) ? motif : 0, c2: n === "LightGreen" ? c1 : c2, bras: haut_ && sansManches, mollets: jambes && short, cuisses: jambes && jupeBas });
      if (haut_ && n === "LightGreen") o.material.color.set(base);
    }
    materiaux.push(o.material);
  });
  const os = {};
  scene.traverse((o) => { if (o.isBone) os[o.name] = o; });

  // --- les pieces posees sur les os
  const ancres = [];
  const sur = (nom, point, ...objets) => { const r = repere(os, nom, point); if (!r) return null; r.add(...objets); ancres.push(r); return r; };
  const ch = a.couleurCheveux || "#1B1612";
  const pc = photo?.cheveux && typeof photo.cheveux === "object" ? photo.cheveux : null;
  const styleCheveux = pc?.style || a.cheveux || "court";
  // sous un couvre-chef, les cheveux volumineux se tassent
  const chapeau = ["casquette", "bonnet", "bob", "casque", "bandeau"].find(avec);
  const haute = ["afro", "boucles", "twists", "bantu", "chignon", "queue"].includes(styleCheveux) && chapeau && chapeau !== "bandeau" && chapeau !== "casque";
  const tete = [coiffure(haute ? "court" : styleCheveux, ch, T, mat, pc || {})];
  let typeBarbe = photo?.barbe?.type || a.barbe;
  if (typeBarbe === "ombre") typeBarbe = "courte";
  if ((!typeBarbe || typeBarbe === "aucune") && photo?.moustache > 0.2) typeBarbe = "moustache";
  if (typeBarbe && typeBarbe !== "aucune") tete.push(barbe(typeBarbe, photo?.barbe?.couleur || a.pilosite || ch, T, mat));
  if (avec("lunettes")) tete.push(lunettes(false, T, mat, photo?.lunettesCouleur));
  if (avec("lunettes-soleil")) tete.push(lunettes(true, T, mat));
  // (pays) les bijoux des bijouteries, poses par le serveur : un bijou remplace l'accessoire simple du meme nom
  const bij = a.bijoux && typeof a.bijoux === "object" ? a.bijoux : {};
  for (const n of ["casquette", "bonnet", "bob", "bandeau", "casque", "foulard", "boucles", "collier"]) if (avec(n) && !bij[n]) tete.push(accessoireTete(n, T, mat, { couleur: c1, couleur2: c2 }));
  for (const n of ["collier", "chaine", "boucles", "couronne"]) if (typeof bij[n] === "string") tete.push(bijouTete(n, bij[n], T, mat));
  sur("Head", T.os, ...tete);

  // le buste : collier, sac, cols
  const buste = [];
  if (avec("sac")) buste.push(pieceBuste("sac", B, mat, { couleur: c1, couleur2: c2 }));
  if (tenue === "polo" || tenue === "chemise" || tenue === "costume") buste.push(pieceBuste(tenue === "costume" ? "chemise" : tenue, B, mat, { couleur: haut, couleur2: tenue === "costume" ? "#F4F4F2" : eclaircir(c1, 0.3) }));
  if (buste.length) sur("Torso", B.os, ...buste);
  // manches longues, poignets (maillot), montre
  const manche = (cote) => {
    const haut_ = os[`UpperArm${cote}`], coude = os[`LowerArm${cote}`], poignet = os[`Wrist${cote}`];
    if (!haut_ || !coude || !poignet) return;
    const pH = rest(haut_), pC = rest(coude), pP = rest(poignet);
    const ra = R?.ampleur || (R?.gonflee ? 1.14 : 1);                                    // manches larges (boubou), gonflees (doudoune)
    const r0 = (genre === "femme" ? 0.057 : 0.066) * ra;
    const couleurManche = tenue === "costume" ? "#15171C" : tenue === "boubou" ? (motif ? c2 : c1) : c1;
    if (MANCHES_LONGUES.has(tenue)) {
      const dessus = pieceManche(mat(couleurManche), pC.clone().sub(pH), r0, r0 * 0.93);
      sur(`UpperArm${cote}`, pH.toArray(), dessus);
      const avant = pieceManche(mat(couleurManche), pP.clone().sub(pC).multiplyScalar(0.9), r0 * 0.92, r0 * 0.8);
      sur(`LowerArm${cote}`, pC.toArray(), avant);
      if (tenue === "costume") sur(`LowerArm${cote}`, pP.clone().lerp(pC, 0.06).toArray(), pieceManche(mat("#F4F4F2"), new Vector3(0, -0.035, 0), r0 * 0.8, r0 * 0.8));
    }
    if (R?.gonflee) for (const t of [0.25, 0.55, 0.85]) sur(`UpperArm${cote}`, pH.clone().lerp(pC, t).toArray(), tourEpais(mat(assombrir(c1, 0.07)), r0 * 1.06));
    if (R?.gonflee) for (const t of [0.2, 0.55]) sur(`LowerArm${cote}`, pC.clone().lerp(pP, t).toArray(), tourEpais(mat(assombrir(c1, 0.07)), r0 * 0.96));
    if (tenue === "maillot") sur(`UpperArm${cote}`, pH.clone().lerp(pC, 0.42).toArray(), pieceManche(mat(c2), new Vector3(0, -0.03, 0), r0 * 1.03, r0 * 1.03));
    if (cote === "L" && typeof bij.montre === "string") sur(`LowerArm${cote}`, pP.clone().lerp(pC, 0.14).toArray(), bijouPoignet(bij.montre, mat));
    else if (cote === "L" && avec("montre")) sur(`LowerArm${cote}`, pP.clone().lerp(pC, 0.14).toArray(), montre(mat));
    if (cote === "R" && typeof bij.bague === "string") sur(`LowerArm${cote}`, pP.clone().lerp(pC, -0.12).toArray(), bijouBague(bij.bague, mat));
  };
  manche("L"); manche("R");

  // le bas : jupe, robe, boubou (la jambe sous le tissu reste animee)
  const hanche = os.Hips ? rest(os.Hips) : new Vector3(0, 0.9, 0.05);
  // Le tissu est souple : a chaque image, ses sommets sont repousses hors des jambes (course, marche, assis), voir deformerJupes
  const jupes = [];
  const jupe = (long, couleur, fin = null, forme = {}) => {
    const hJ = long;
    const m = new Mesh(jupeGeo(hJ, forme.etroit ? 0.05 : forme.ample ? 0.3 : 0.14), typeof couleur === "string" ? mat(couleur) : couleur);
    m.position.y = -hJ / 2 + 0.115;
    const g = new Group();
    g.add(m);
    jupes.push({ m, base: m.geometry.getAttribute("position").array.slice(), pivot: hJ / 2 - 0.095 });
    if (fin) { const b = new Mesh(jupeGeo(0.035, forme.etroit ? 0.05 : forme.ample ? 0.3 : 0.14), mat(fin)); b.scale.set(1.04, 1, 1.04); b.position.y = -hJ + 0.115 + 0.0175; g.add(b); jupes.push({ m: b, base: b.geometry.getAttribute("position").array.slice(), pivot: hJ - 0.1125 }); }
    return g;
  };
  const pt = [new Vector3(), new Vector3(), new Vector3()], loc = [new Vector3(), new Vector3(), new Vector3()], v = new Vector3(), c = new Vector3(), ab = new Vector3(), dir = new Vector3(), out = new Vector3();
  const CUISSE = 0.42, ASSISE = 0.12;              // hanche -> genou, hanche -> assise                              // de la hanche au genou, assis (metres du modele)
  const RAYONS = [0.105, 0.078, 0.062];            // cuisse, genou, cheville (metres du modele)
  const hancheC = new Vector3(), genouC = new Vector3(), axeW = new Vector3(), tmpW = new Vector3();
  let echelleM = 1;
  let cuisseL = CUISSE, cuisseH = CUISSE, avantX = 0, avantZ = 1;
  const deformerJupes = (assis) => {
    if (!jupes.length || !os.Hips) return;
    os.Hips.updateWorldMatrix(true, true);
    const jambes = ["L", "R"].map((x) => [os[`UpperLeg${x}`], os[`LowerLeg${x}`], os[`Foot${x}`]]).filter((j) => j.every(Boolean));
    for (const { m, base, pivot } of jupes) {
      m.updateWorldMatrix(true, false);
      const pos = m.geometry.getAttribute("position");
      const a2 = jambes.map((j) => j.map((o, i) => m.worldToLocal(o.getWorldPosition(pt[i]).clone())));
      if (assis && jambes.length) {
        hancheC.set(0, 0, 0); genouC.set(0, 0, 0);
        for (const j of jambes) { hancheC.add(j[0].getWorldPosition(tmpW)); genouC.add(j[1].getWorldPosition(tmpW)); }
        hancheC.multiplyScalar(1 / jambes.length); genouC.multiplyScalar(1 / jambes.length);
        cuisseL = Math.max(0.2, hancheC.distanceTo(genouC)); cuisseH = Math.max(0.15, Math.hypot(genouC.x - hancheC.x, genouC.z - hancheC.z));
        avantX = (genouC.x - hancheC.x) / cuisseH; avantZ = (genouC.z - hancheC.z) / cuisseH;
        axeW.set(0, pivot, 0); m.localToWorld(axeW);
        echelleM = m.matrixWorld.getMaxScaleOnAxis();
      }
      for (let i = 0; i < pos.count; i++) {
        v.set(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]);
        const dx = v.x, dz = v.z, ray = Math.hypot(dx, dz) || 1;
        if (assis && jambes.length) {
          // assis : le tissu se range dans le repere du MONDE (le bassin du modele est incline et tourne par rapport a son repos). Le devant
          // suit la cuisse (de la hanche au genou), un peu au-dessus d'elle, puis retombe devant le genou jusqu'a l'ourlet ; les cotes
          // pendent ; le derriere repose sur l'assise (il ne la traverse pas).
          const dd = Math.max(0, pivot - v.y) * echelleM;
          const bas = Math.min(1, dd / 0.05);
          m.localToWorld(v);
          const rx = v.x - axeW.x, rz = v.z - axeW.z, rayW = Math.hypot(rx, rz) || 1;
          const f = rx * avantX + rz * avantZ, l = -rx * avantZ + rz * avantX, cos = f / rayW;
          const w = bas * Math.min(1, Math.max(0, (cos + 0.25) / 0.75));
          let f2 = f, y2 = v.y;
          if (w > 0) {
            const t = Math.min(dd, cuisseL) / cuisseL;
            y2 = v.y + (hancheC.y + (0.17 - 0.04 * t) * Math.min(1, 0.4 + t * 3) + (genouC.y - hancheC.y) * t - Math.max(0, dd - cuisseL) - v.y) * w;
            f2 = f + ((dd > cuisseL ? f * 0.35 + 0.07 : f * 0.75) + cuisseH * t - f) * w;
          }
          const wb = bas * Math.min(1, Math.max(0, (0.3 - cos) / 0.6));
          const siege = hancheC.y - ASSISE * 0.5;
          if (wb > 0 && y2 < siege) y2 += (siege - y2) * wb;
          const l2 = l * (1 + 0.25 * bas * (1 - Math.abs(cos)));           // les cotes s'ecartent des cuisses
          v.set(axeW.x + avantX * f2 - avantZ * l2, y2, axeW.z + avantZ * f2 + avantX * l2);
          m.worldToLocal(v);
        }
        for (const j of assis ? [] : a2) {
          for (let s = 0; s < 2; s++) {
            ab.subVectors(j[s + 1], j[s]);
            const r = (RAYONS[s] + (RAYONS[s + 1] - RAYONS[s]) * 0.5) * 1.25 / Math.max(0.5, m.scale.x);
            for (let it = 0; it < 14; it++) {
              const t = Math.min(1, Math.max(0, v.clone().sub(j[s]).dot(ab) / Math.max(1e-6, ab.lengthSq())));
              c.copy(j[s]).addScaledVector(ab, t);
              const d = v.distanceTo(c);
              if (d >= r) break;
              // repousse vers l'exterieur du tissu (vers l'avant s'il est devant la jambe), sans jamais le coller derriere
              dir.subVectors(v, c).normalize();
              out.set(dx, 0, dz).normalize();
              if (dir.dot(out) < 0.3) dir.copy(out);
              v.addScaledVector(dir, Math.max(0.006, r - d));
            }
          }
        }
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
    }
  };

  const gen = genre === "femme" ? 0.95 : 1;
  if (typeBas === "jupe" && !long_) sur("Hips", [hanche.x, hanche.y, hanche.z - 0.01], jupe(0.34 * gen, bas, eclaircir(bas, 0.12)));
  if (tenue === "robe") sur("Hips", [hanche.x, hanche.y, hanche.z - 0.01], jupe(0.52 * gen, c1, c2));
  if (tenue === "boubou") sur("Hips", [hanche.x, hanche.y, hanche.z - 0.01], jupe(0.72 * gen, c1, c2));
  for (const j of R?.jupes || []) sur("Hips", [hanche.x, hanche.y, hanche.z - 0.01], jupe(j.long * gen, j.matiere ? j.matiere(mat) : c1, j.fin, j));

  // pieces du buste : capuche du sweat, cravate du costume, bande du maillot
  const pTorse = os.Torso ? rest(os.Torso) : new Vector3(0, 1.13, 0.04);
  if (tenue === "sweat") sur("Torso", [pTorse.x, B.os[1] - 0.025, pTorse.z - 0.04], new Mesh(torusCol(), mat(assombrir(c1, 0.1))), capuche(mat(assombrir(c1, 0.08)), B));
  if (tenue === "costume") sur("Torso", B.os.map((v, i) => (i === 1 ? v - 0.1 : v)), cravate(mat(a.couleur2 && a.couleur2 !== "#F4F4F2" ? a.couleur2 : "#15171C"), B), revers(mat(haut), B));
  if (tenue === "veste") sur("Torso", B.os.map((v, i) => (i === 1 ? v - 0.1 : v)), revers(mat(assombrir(c1, 0.12)), B));
  if (tenue === "maillot") sur("Torso", B.os, new Mesh(torusCol(), mat(c2)));

  // --- la garde-robe : les pieces de l'ensemble (plastron, ceinture, drape, coiffe...) et les souliers
  if (R?.pieces) {
    const racine = B.os.map((v, i) => (i === 1 ? v - 0.1 : v));                // le repere du torse : 10 cm sous le creux des epaules
    const cote = (c) => Math.sign(rest(os[`UpperArm${c}`] || os.Hips).x - hanche.x) || (c === "L" ? 1 : -1);
    R.pieces({
      mat, tissu: (x, y, z) => tissu(mat, x, y, z), cuir: (c) => mat(c, { roughness: 0.4, metalness: 0.15 }), cote, sur, pos: (n) => rest(os[n]).toArray(),
      torse: (...o) => sur("Torso", racine, ...o),
      hanches: (...o) => sur("Hips", [hanche.x, hanche.y, hanche.z - 0.01], ...o),
      tete: (...o) => sur("Head", T.os, ...o),
      // des bandes autour de la manche (tenue de sport) : en haut du bras et au poignet
      brassard: (c, m) => {
        const h1 = os[`UpperArm${c}`], g1 = os[`LowerArm${c}`], f1 = os[`Wrist${c}`];
        if (!h1 || !g1 || !f1) return;
        const pH = rest(h1), pC = rest(g1), pP = rest(f1), r0 = genre === "femme" ? 0.057 : 0.066;
        sur(`UpperArm${c}`, pH.clone().lerp(pC, 0.3).toArray(), pieceManche(m, new Vector3(0, -0.025, 0), r0 * 1.04, r0 * 1.04));
        sur(`LowerArm${c}`, pP.clone().lerp(pC, 0.1).toArray(), pieceManche(m, new Vector3(0, -0.025, 0), r0 * 0.88, r0 * 0.88));
      },
    });
  }
  if (souliers) {
    const chaus = a.chaussures || "#1B1D22";
    const haut = souliers === "bottes" ? 0.44 : souliers === "baskets-montantes" ? (genre === "femme" ? 0.27 : 0.25) : 0;
    const bas_ = genre === "femme" ? 0.085 : 0.2;
    for (const c of ["L", "R"]) {
      const ll = os[`LowerLeg${c}`], ft = os[`Foot${c}`], boite = M.pieds?.[c];
      if (haut && ll && ft) {
        const pK = rest(ll), d = rest(ft).sub(pK);
        const s1 = (y) => (pK.y - y) / Math.max(0.1, pK.y - rest(ft).y);
        const rGen = genre === "femme" ? 0.057 : 0.064;
        const mq = mat(chaus, souliers === "bottes" ? { roughness: 0.55 } : {});
        sur(`LowerLeg${c}`, pK.toArray(), segment(mq, d.clone().multiplyScalar(s1(bas_)), d.clone().multiplyScalar(s1(haut)), rGen * 1.3, rGen * 1.12, 10));
        const bord = d.clone().multiplyScalar(s1(haut));
        sur(`LowerLeg${c}`, pK.clone().add(bord).toArray(), tourEpais(mat(souliers === "bottes" ? assombrir(chaus, 0.25) : c2r), rGen * 1.3));
      }
      if (sandales && ll && ft) {
        // la bride de cheville (le pied nu de l'homme porte aussi des brides sur le cou-de-pied)
        const pK = rest(ll), d = rest(ft).sub(pK), s1 = (pK.y - 0.11) / Math.max(0.1, pK.y - rest(ft).y);
        sur(`LowerLeg${c}`, pK.clone().add(d.clone().multiplyScalar(s1)).toArray(), tourEpais(mat(c2r), (genre === "femme" ? 0.057 : 0.064) * 1.08));
      }
      if (boite && sandales && genre === "homme") {
        const cx = (boite.min.x + boite.max.x) / 2, cz = (boite.min.z + boite.max.z) / 2, lx = boite.max.x - boite.min.x, lz = boite.max.z - boite.min.z;
        const brides = [-0.1, 0.2].map((k) => poser(new Mesh(boite_(), mat(c2r)), 0, 0.07, lz * k, 0, 0, 0, lx * 1.0, 0.014, 0.024));
        sur(`Foot${c}`, [cx, boite.min.y, cz], ...brides);
      }
      if (souliers === "talons" && ft) {
        // talons : un bloc sous le talon et une plateforme sous l'avant du pied (le personnage est rehausse de 6 cm)
        const pF = rest(ft), sombre = mat(assombrir(chaus, 0.25));
        sur(`Foot${c}`, [pF.x, 0, pF.z], poser(new Mesh(cyl(1, 0.75, 8), sombre), 0, -0.03, -0.02, 0, 0, 0, 0.028, 0.06, 0.028), poser(new Mesh(boite_(), sombre), 0, -0.03, 0.17, 0, 0, 0, 0.1, 0.06, 0.11));
      }
    }
  }

  // --- l'echelle : la tete de la photo, la corpulence
  const tailleTete = photo?.visage ? new Vector3(EPAIS(photo.visage.largeur, 0.9, 1.1), EPAIS(1 + (EPAIS(photo.visage.menton, 0.85, 1.2) - 1) * 0.5, 0.94, 1.08), 1) : null;
  if (tailleTete && photo.visage.machoire) tailleTete.x *= 0.97 + 0.03 * EPAIS(photo.visage.machoire, 0.85, 1.15);
  const lar = Math.pow(EPAIS(k.l, 0.8, 1.35), 0.8) * (k.epaules ? Math.pow(EPAIS(k.epaules, 0.9, 1.15), 0.5) : 1);
  const pro = Math.pow(EPAIS(k.p, 0.8, 1.35), 0.8);
  const sil = k.m;
  let lx = Math.min(1.18, lar), lz = Math.min(1.18, pro);
  if (sil) { lx = Math.pow(EPAIS((sil.epaules + sil.poitrine + sil.taille) / 3, 0.85, 1.4), 0.75); lz = Math.pow(EPAIS((sil.poitrineProf + sil.tailleProf) / 2, 0.85, 1.4), 0.75); }
  else if (photo?.corps) { lx *= EPAIS(photo.corps.carrure, 0.85, 1.2) * Math.pow(EPAIS(photo.corps.embonpoint, 0.85, 1.3), 0.5); lz *= Math.pow(EPAIS(photo.corps.embonpoint, 0.85, 1.3), 0.5); }
  lx = EPAIS(lx, 0.82, 1.18); lz = EPAIS(lz, 0.82, 1.18);
  scene.scale.set(M.echelle * lx, M.echelle, M.echelle * lz);
  scene.position.y = -M.pied * M.echelle + (souliers === "talons" ? 0.06 : 0);          // sur talons : le personnage est rehausse de 6 cm

  const mixer = new AnimationMixer(scene);
  const actions = {};
  for (const c of M.clips) actions[c.name.replace("CharacterArmature|", "")] = mixer.clipAction(c);
  let courant = null;
  const jouer = (nom, once = false) => {
    const nouvelle = actions[nom] || actions.Idle_Neutral;
    if (!nouvelle || nouvelle === courant) return;
    nouvelle.reset();
    nouvelle.setLoop(once ? LoopOnce : LoopRepeat, Infinity);
    nouvelle.clampWhenFinished = once;
    nouvelle.play();
    if (courant) courant.crossFadeTo(nouvelle, 0.18, false);
    courant = nouvelle;
  };
  jouer("Idle_Neutral");
  mixer.update(Math.random() * 2);

  // --- assis : chaque os est tourne AUTOUR DE L'AXE GAUCHE-DROITE DU PERSONNAGE, a partir de la pose de repos jouee (Idle), ce
  // qui ne depend pas de l'orientation propre des os du modele. Cuisse en avant, mollet vertical (ou allonge en voiture), pieds a
  // plat, mains sur les genoux ou sur le volant, buste penche a moto. Les hanches descendent sur le siege (celles du bonhomme).
  const baseY = scene.position.y;
  const hanchesY = os.Hips ? rest(os.Hips).y * M.echelle + baseY : 0.9;
  const AXE = new Vector3(1, 0, 0), qr = new Quaternion(), qx = new Quaternion(), qp = new Quaternion(), qc = new Quaternion();
  const repos = {}, piedRepos = {};
  const tourner = (nom, angle) => {
    const o = os[nom];
    if (!o || !repos[nom]) return;
    qx.setFromAxisAngle(AXE, angle);
    qc.copy(qr).multiply(qx).multiply(qp.copy(qr).invert()).multiply(repos[nom]);    // cible dans le monde
    o.parent.getWorldQuaternion(qp);
    o.quaternion.copy(qp.invert().multiply(qc));
    o.updateMatrixWorld(true);
  };
  const ORDRE = ["Hips", "Torso", "UpperLegL", "UpperLegR", "LowerLegL", "LowerLegR", "FootL", "FootR", "UpperArmL", "UpperArmR", "LowerArmL", "LowerArmR"];
  // les os que la pose a touches reprennent leur valeur avant chaque image (certains ne sont pas animes par Idle : sans cela
  // la rotation s'ajouterait d'une image a l'autre)
  const avant = new Map();
  const defaire = () => { for (const [o, [q, x]] of avant) { o.quaternion.copy(q); o.position.copy(x); } avant.clear(); };
  const poserAssis = (p) => {
    for (const n of [...ORDRE, "FootL", "FootR"]) if (os[n] && !avant.has(os[n])) avant.set(os[n], [os[n].quaternion.clone(), os[n].position.clone()]);
    scene.updateMatrixWorld(true);
    scene.getWorldQuaternion(qr);
    for (const n of ORDRE) if (os[n]) (repos[n] ||= new Quaternion()).copy(os[n].getWorldQuaternion(qc));
    for (const c of ["L", "R"]) if (os[`Foot${c}`] && os[`LowerLeg${c}`]) piedRepos[c] = os[`Foot${c}`].getWorldPosition(new Vector3()).sub(os[`LowerLeg${c}`].getWorldPosition(new Vector3()));
    const cuisse = (x) => Math.min(-0.9, Math.max(-1.75, x ?? -1.47));
    tourner("Torso", Math.max(0, p.buste || 0) * 0.8);
    tourner("UpperLegL", cuisse(p.cuisseG));
    tourner("UpperLegR", cuisse(p.cuisseD));
    // le mollet : vertical sur une chaise (genou 0), vers l'avant en voiture ; il suit un peu la cuisse quand elle pedale
    const angGenou = (x) => (p.genou || 0) + (cuisse(x) + 1.47) * 0.6 - 0.08;
    tourner("LowerLegL", angGenou(p.cuisseG));
    tourner("LowerLegR", angGenou(p.cuisseD));
    // le pied du modele n'est pas un enfant du mollet (il pend de la racine, comme une cible) : on le pose au bout du mollet
    // tourne (meme vecteur genou -> pied qu'au repos, tourne du meme angle), a plat
    for (const [c, ang] of [["L", angGenou(p.cuisseG)], ["R", angGenou(p.cuisseD)]]) {
      const pied = os[`Foot${c}`], genou = os[`LowerLeg${c}`];
      if (!pied || !genou || !piedRepos[c]) continue;
      qx.setFromAxisAngle(AXE, ang);
      qc.copy(qr).multiply(qx).multiply(qp.copy(qr).invert());
      const cible = genou.getWorldPosition(new Vector3()).add(piedRepos[c].clone().applyQuaternion(qc));
      pied.position.copy(pied.parent.worldToLocal(cible));
      tourner(`Foot${c}`, 0);
    }
    // les bras : avant-bras en avant (mains sur les cuisses), plus haut pour un volant ou un guidon
    for (const [c, b] of [["L", p.brasG], ["R", p.brasD]]) {
      const x = Math.min(0, b ?? -0.9);
      tourner(`UpperArm${c}`, x * 0.45);
      tourner(`LowerArm${c}`, x * 1.05);
    }
    // les hanches sur le siege (corps « bassin » du bonhomme, en metres du corps)
    if (p.hanches !== undefined) scene.position.y = baseY + (p.hanches + 0.04 - hanchesY);
  };

  return {
    scene,
    // vitesse en m/s ; geste = nom du geste en cours (ou null) ; assis : le personnage est sur un siege
    // pose (assis) : angles du bonhomme en code (cuisses, bras, buste, genou) et hauteur des hanches, dans le repere du corps
    maj(dt, vitesse, geste, assis, pose = null) {
      if (assis) jouer("Idle_Neutral");
      else if (geste) jouer(GESTES[geste] || "Wave", geste === "chute" || geste === "plongeon");
      else if (vitesse > 3) jouer("Run");
      else if (vitesse > 0.4) jouer("Walk");
      else jouer("Idle_Neutral");
      if (courant) courant.timeScale = !assis && !geste && vitesse > 0.4 ? Math.min(1.8, 0.6 + vitesse * 0.3) : 1;
      defaire();
      mixer.update(dt);
      scene.position.y = baseY;
      if (assis) poserAssis(pose || POSE_CHAISE);
      deformerJupes(assis);
      if (tailleTete && os.Head) os.Head.scale.set(tailleTete.x, tailleTete.y, tailleTete.z);   // les mouvements n'animent pas l'echelle
    },
    liberer() { mixer.stopAllAction(); for (const m of materiaux) m.dispose(); mat.liberer(); },
  };
}

// ------------------------------------------------------------------------------ formes des vetements
const PARTAGE = new Map();
function unique(cle, f) { let g = PARTAGE.get(cle); if (!g) { g = f(); g.userData.partage = true; PARTAGE.set(cle, g); } return g; }
// un tube de vetement le long d'un segment d'os : v = du debut a la fin
function pieceManche(materiau, v, r0, r1) {
  const m = new Mesh(unique(`manche${r1 / r0}`, () => new CylinderGeometry(1, r1 / r0, 1, 7)), materiau);
  const l = v.length();
  m.scale.set(r0, l, r0);
  m.position.copy(v).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), v.clone().normalize());
  return m;
}
const boite_ = () => unique("boite", () => new BoxGeometry(1, 1, 1));
const jupeGeo = (long, evase = 0.14) => (() => new CylinderGeometry(0.19, 0.19 + long * evase, long, 18, long > 0.1 ? 14 : 1, true))();
// un anneau epais (un bourrelet de doudoune) autour d'un bras
const tourEpais = (materiau, r) => { const m = new Mesh(unique("bourrelet", () => { const g = new TorusGeometry(1, 0.12, 6, 14); g.rotateX(Math.PI / 2); return g; }), materiau); m.scale.setScalar(r); return m; };
const torusCol = () => unique("col", () => { const g = new TorusGeometry(0.085, 0.022, 5, 12); g.rotateX(Math.PI / 2); g.scale(1, 1, 1.05); return g; });
function capuche(materiau, B) {
  const m = new Mesh(unique("capuche", () => new SphereGeometry(1, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62)), materiau);
  m.scale.set(0.13, 0.1, 0.07);
  m.position.set(0, -0.02, -B.prof * 0.9);
  m.rotation.x = Math.PI * 0.55;
  return m;
}
function cravate(materiau, B) {
  const g = new Group();
  const n = new Mesh(unique("boite", () => new BoxGeometry(1, 1, 1)), materiau);
  n.scale.set(0.032, 0.03, 0.02);
  n.position.set(0, 0.07, B.prof * 0.92);
  const c = new Mesh(unique("boite", () => new BoxGeometry(1, 1, 1)), materiau);
  c.scale.set(0.036, 0.2, 0.012);
  c.position.set(0, -0.045, B.prof * 0.95);
  g.add(n, c);
  return g;
}
function revers(materiau, B) {
  const g = new Group();
  for (const s of [-1, 1]) {
    const m = new Mesh(unique("boite", () => new BoxGeometry(1, 1, 1)), materiau);
    m.scale.set(0.05, 0.2, 0.014);
    m.position.set(s * 0.058, -0.02, B.prof * 0.98);
    m.rotation.z = s * -0.28;
    g.add(m);
  }
  return g;
}
