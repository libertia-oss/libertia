// La visite du MONDE d'un pays (/villa/?monde=akwabie) : la grande carte continue en 3D, sans rechargement entre les villes. On conduit (ou
// on marche, on court : l'endurance baisse), on pose un repere sur la carte et le GPS montre la route ; on trouve les secrets. C'est le
// prototype qui sera branche dans la ville en ligne (docs/MONDES_PAYS.md) : ici, aucun serveur, rien n'est enregistre hors du navigateur.
import {
  BackSide, Box3, CapsuleGeometry, Color, ConeGeometry, DirectionalLight, Fog, Group, HemisphereLight, Mesh, MeshStandardMaterial, NeutralToneMapping,
  PerspectiveCamera, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer, BoxGeometry, PCFShadowMap, TorusGeometry,
} from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { installerGraphisme, lumineux, matiere } from "./graphisme.js";
import { niveauQualite } from "./rendu.js";
import { construireMondePays, courbe } from "./monde-pays.js";
import { Physique, animerVehicule, creerVehicule } from "./conduite.js";
import { creerFaune } from "./faune-monde.js";
import { instanceAnimal } from "./animaux-3d.js";
import { creerAvatar } from "./avatar.js";
import { connecterMonde } from "./lien-monde.js";
import { construireInterieur, POCHE, SALLE } from "./interieurs-monde.js";
import { ENTREPRISES } from "../lib/jeux/finance.js";
import { GENRES, genreDe, gainDe, PORTE_R, scoreCourse } from "../lib/jeux/cartes/mini-activites.js";
import * as A from "../lib/jeux/animaux.js";
import { paysInfo } from "../lib/jeux/pays.js";
import { REGIONS } from "../lib/jeux/cartes/regions.js";
import { armerVerrou, horsDesZones, verrouille } from "./passage.js";

const PAYS_CONNUS = ["akwabie", "norvalie", "kazehon", "mesaria"];
const chargeurs = { akwabie: () => import("../lib/jeux/cartes/akwabie.js"), norvalie: () => import("../lib/jeux/cartes/norvalie.js"), kazehon: () => import("../lib/jeux/cartes/kazehon.js"), mesaria: () => import("../lib/jeux/cartes/mesaria.js") };
const lire = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigation privee */ } };
const el = (tag, classe, texte) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };

export async function lancerMondePays(idPays) {
  const id = PAYS_CONNUS.includes(idPays) ? idPays : "akwabie";
  const C = (await chargeurs[id]()).carte();
  const params = new URLSearchParams(location.search);
  const telephone = matchMedia("(pointer: coarse)").matches;
  const qualite = params.get("qualite") || niveauQualite(telephone);
  document.body.classList.add("monde-page");
  const ecranCharge = el("div", "monde-charge", `Chargement de ${C.nom}…`); document.body.append(ecranCharge);

  // ---------- le rendu ----------
  const renderer = new WebGLRenderer({ antialias: qualite !== "economie", powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, qualite === "haute" ? 2 : 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = NeutralToneMapping; renderer.toneMappingExposure = 0.85;
  document.body.append(renderer.domElement); renderer.domElement.classList.add("monde-toile");
  const scene = new Scene();
  const camera = new PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 4200);
  const moteur = { renderer, scene, camera, qualite };
  installerGraphisme(moteur);

  // ---------- le ciel, le soleil, l'heure ----------
  // le ciel PHYSIQUE de three.js (Preetham : diffusion de Rayleigh et de Mie) : bleu qui palit vers l'horizon, soleil et halo, aube et crepuscule rouges, nuit sombre
  const ciel = new Sky(); ciel.scale.setScalar(3800); ciel.userData.sansGraphisme = true; ciel.frustumCulled = false; scene.add(ciel);
  const teinteBas = new Color("#CFE3F2"); const teinteHaut = new Color("#3F7FC8");
  // (le ciel de Preetham est tres lumineux, en valeurs HDR bien au-dela de 1 : sans le calmer, le halo du post-traitement voile toute la scene en plein jour)
  ciel.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace(/gl_FragColor\s*=\s*vec4\(\s*texColor\s*,\s*1\.0\s*\)\s*;/, "gl_FragColor = vec4( min( texColor * 0.4, vec3( 1.4 ) ), 1.0 );"); };
  { const u = ciel.material.uniforms; u.turbidity.value = 3.2; u.rayleigh.value = 1.35; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.86; }
  const soleil = new DirectionalLight("#FFF1D6", 2.6); scene.add(soleil, soleil.target);
  const hemi = new HemisphereLight("#E2EAF2", "#8A7A60", 0.9); scene.add(hemi);
  scene.fog = new Fog("#CFE3F2", 400, qualite === "haute" ? 2600 : 1600);
  if (qualite === "haute") {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
    soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048);
    Object.assign(soleil.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 500 }); soleil.shadow.camera.updateProjectionMatrix();
    soleil.shadow.bias = -0.0005; soleil.shadow.normalBias = 0.05;
  }
  const pmrem = new PMREMGenerator(renderer);
  const sceneCiel = new Scene(); const cielCopie = new Mesh(ciel.geometry, ciel.material); cielCopie.scale.setScalar(3800); sceneCiel.add(cielCopie);
  let heure = Number(params.get("heure")) || Number(lire("monde.heure", 16.5));
  let nuit = 0; let monde = null;
  const versSoleil = new Vector3();
  const regleHeure = () => {
    const a = ((heure - 6) / 12) * Math.PI;                      // lever 6 h, coucher 18 h
    const elev = Math.sin(a); versSoleil.set(Math.cos(a) * 0.8, Math.max(-0.3, elev), 0.45).normalize();
    nuit = 1 - Math.min(1, Math.max(0, (elev + 0.08) / 0.28));
    const dore = Math.max(0, 1 - Math.abs(elev) / 0.35) * (1 - nuit);
    const u = ciel.material.uniforms; u.sunPosition.value.copy(versSoleil).multiplyScalar(1000);
    u.rayleigh.value = 1.1 + dore * 1.6 - nuit * 0.9; u.turbidity.value = 3.2 + dore * 5; u.mieCoefficient.value = 0.004 + dore * 0.004;
    teinteHaut.set("#3F7FC8").lerp(new Color("#0B1630"), nuit); teinteBas.set("#CFE3F2").lerp(new Color("#F2B27A"), dore * 0.8).lerp(new Color("#1A2440"), nuit);
    scene.fog.color.copy(teinteBas);
    soleil.intensity = 2.8 * (1 - nuit) + 0.15; soleil.color.set("#FFF1D6").lerp(new Color("#FFB070"), dore);
    hemi.intensity = 0.55 * (1 - nuit) + 0.12; hemi.color.set("#E2EAF2").lerp(new Color("#33406A"), nuit);
    if (qualite !== "economie") { const ancien = scene.environment; scene.environment = pmrem.fromScene(sceneCiel, 0, 1, 4000).texture; ancien?.dispose(); scene.environmentIntensity = 0.38 * (1 - nuit) + 0.12; }
    monde?.nuiter(nuit);
  };

  // ---------- le monde ----------
  await new Promise((ok) => requestAnimationFrame(ok));
  monde = construireMondePays(moteur, C);
  regleHeure();
  let composition = null;
  if (qualite === "haute") { try { composition = (await import("./composition.js")).creerComposition(renderer, scene, camera); composition.gtao.enabled = false; } catch (e) { console.warn(e); } }

  const faune = creerFaune(moteur, C, monde);

  // ---------- le joueur : a pied ou au volant ----------
  const d0 = monde.depart;
  // la circulation : quelques voitures sans conducteur qui roulent sur les grandes routes (a droite, aller-retour) ; seules celles proches du joueur sont animees
  // un CONDUCTEUR a la place du volant (la voiture ne roule jamais toute seule) : l'avatar assis, les mains sur le volant, la tete sous le toit
  const siegeDe = (g) => { const ck = g.userData.cockpit || { x: 0.36, y: 1.15, z: -0.1 }; return { x: ck.x, y: Math.min(0, ck.y - 1.42), z: ck.z - 0.05 }; };
  const asseoir = (av, g) => { av.siege?.(siegeDe(g)); av.activite?.(21); av.groupe.visible = true; };
  // une voiture est POSEE sur le sol : ses quatre roues touchent la route ou le relief (hauteur du sol sous chaque roue : la caisse prend la pente, aucun pneu ne s'enfonce)
  // les points de contact des roues du modele (dans son repere : x, bas, z) : une voiture est POSEE sur le sol, chaque pneu touche la route ou le relief et la caisse prend la pente (aucun pneu ne s'enfonce)
  const contacts = (g) => {
    if (!g.userData.contacts) {
      const bx = new Box3(); const c = new Vector3(); const p = g.position.clone(); const r = g.rotation.clone(); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true);
      const l = []; for (const o of g.userData.roues || []) { bx.setFromObject(o); bx.getCenter(c); l.push(new Vector3(c.x, bx.min.y, c.z)); }
      g.position.copy(p); g.rotation.copy(r); g.updateMatrixWorld(true);
      if (l.length < 2) l.push(new Vector3(0.8, 0, 1.4), new Vector3(-0.8, 0, 1.4), new Vector3(0.8, 0, -1.4), new Vector3(-0.8, 0, -1.4));
      g.userData.contacts = l; g.userData.demiEmp = Math.max(0.6, ...l.map((q) => Math.abs(q.z))); g.userData.demiVoie = Math.max(0.4, ...l.map((q) => Math.abs(q.x)));
    }
    return g.userData.contacts;
  };
  const poserSurSol = (g, x, z, rot, roulis = 0, tangage = 0) => {
    const C = contacts(g); const L = g.userData.demiEmp; const W = g.userData.demiVoie; const sx = Math.sin(rot); const cz = Math.cos(rot);
    const h = (a, b) => monde.sol(x + sx * a + cz * b, z + cz * a - sx * b).y;
    const pente = -Math.atan2(h(L, 0) - h(-L, 0), 2 * L); const dev = Math.atan2(h(0, W) - h(0, -W), 2 * W);
    g.rotation.order = "YXZ"; g.rotation.set(pente + tangage, rot, dev + roulis); g.updateMatrixWorld(true);
    let y = -1e9; const v = new Vector3();
    for (const q of C) { v.copy(q).applyEuler(g.rotation); const wx = x + v.x * 1 ; const wz = z + v.z; y = Math.max(y, monde.sol(wx, wz).y - v.y); }
    g.position.set(x, y + 0.01, z);
  };
  const trafic = [];
  { const grandes = monde.routes.filter((ro) => ro.ligne && ro.ligne.length > 8).sort((a, b) => b.ligne.length - a.ligne.length).slice(0, 8);
    const n = 0;          // (aucune voiture de circulation : aucun bot, decision de PYO 09/11) const TEINTES = ["#E8A33D", "#C0392B", "#2D9CF6", "#F4F4F4", "#2ECC71", "#8E44AD", "#34495E"];
    for (let i = 0; i < n && grandes.length; i++) {
      const ro = grandes[i % grandes.length]; const g = creerVehicule(["atlas", "pulsar", "sahelpickup", "coccinelle", "atlas", "pulsar"][i % 6], TEINTES[i % TEINTES.length]); g.visible = false; g.userData.sansOmbre = true; scene.add(g);
      const chauffeur = creerAvatar({ peau: ["#5A3520", "#7A4A2A", "#E8C2A6", "#C98E64", "#F1D3BE"][i % 5], couleurTenue: TEINTES[(i + 3) % TEINTES.length], cheveux: ["court", "rase", "tresses", "long"][i % 4] }, { nom: "" }); g.add(chauffeur.groupe); asseoir(chauffeur, g);
      // (jamais a moins de 60 m du depart du joueur : sinon une voiture se trouve devant lui des le premier coup d'accelerateur)
      let s0 = Math.random() * (ro.ligne.length - 1);
      for (let essai = 0; essai < 12; essai++) { const P = ro.ligne[Math.floor(s0)]; if (Math.hypot(P[0] - d0.x, P[1] - d0.z) > 60) break; s0 = Math.random() * (ro.ligne.length - 1); }
      trafic.push({ g, ro, chauffeur, s: s0, sens: i % 2 ? 1 : -1, v: 9 + Math.random() * 8, x: 0, z: 0, rot: 0 });
    }
  }
  const voiture = { ph: new Physique("woro", d0.x, d0.z, d0.cap), g: creerVehicule("atlas", "#E8A33D") };
  // les PASSANTS : des habitants qui marchent sur les trottoirs des rues de la ville ou se trouve le joueur (crees une fois, replaces pres de lui)
  const PEAUX = { akwabie: ["#5A3520", "#7A4A2A", "#4A2C1A", "#8A5A36"], norvalie: ["#F1D3BE", "#E8C2A6", "#D9A98A", "#7A4A2A"], kazehon: ["#E9C7A3", "#DDB48E", "#F0D2B4", "#C99B74"], mesaria: ["#C98E64", "#E8C2A6", "#7A4A2A", "#A86B45"] }[C.id] || ["#7A4A2A"];
  const TENUES = ["#2D9CF6", "#E8A33D", "#C0392B", "#2ECC71", "#8E44AD", "#F4F4F4", "#34495E", "#F1C40F", "#16A085"];
  const passants = []; const nbPassants = 0;          // (aucun bot : pas de passants qui marchent ; seuls les vrais joueurs sont visibles, decision de PYO 09/11)
  const placerPassant = (p) => {
    const v = C.villes.find((q) => Math.hypot(q.centre.x - joueur.x, q.centre.z - joueur.z) < q.rayon + 60); if (!v) { p.av.groupe.visible = false; p.rue = null; return; }
    const rues = v.rues.filter(([x1, z1, x2, z2]) => Math.hypot((x1 + x2) / 2 - joueur.x, (z1 + z2) / 2 - joueur.z) < 110); if (!rues.length) { p.av.groupe.visible = false; p.rue = null; return; }
    p.rue = rues[Math.floor(Math.random() * rues.length)]; p.s = Math.random(); p.sens = Math.random() < 0.5 ? 1 : -1; p.cote = Math.random() < 0.5 ? 1 : -1; p.v = 1.1 + Math.random() * 0.6;
  };
  const marcher = (dt, t) => {
    if (!nbPassants || joueur.dedans) { for (const p of passants) p.av.groupe.visible = false; return; }
    if (passants.length < nbPassants) {
      const r = (l) => l[Math.floor(Math.random() * l.length)];
      const av = creerAvatar({ peau: r(PEAUX), couleurTenue: r(TENUES), couleur2: r(TENUES), cheveux: r(["court", "rase", "long", "tresses", "afro", "chignon", "boucles", "queue"]), bas: r(["#1F2A44", "#3A3A3A", "#6B4A2E", "#C9B79A"]) });
      av.groupe.visible = false; scene.add(av.groupe); passants.push({ av, rue: null, s: 0 });
    }
    for (const p of passants) {
      if (!p.rue || Math.hypot(p.av.groupe.position.x - joueur.x, p.av.groupe.position.z - joueur.z) > 140) placerPassant(p);
      if (!p.rue) continue;
      const [x1, z1, x2, z2, w] = p.rue; const L = Math.hypot(x2 - x1, z2 - z1) || 1; p.s += (p.sens * p.v * dt) / L; if (p.s < 0 || p.s > 1) { p.sens = -p.sens; p.s = Math.max(0, Math.min(1, p.s)); }
      const ux = (x2 - x1) / L; const uz = (z2 - z1) / L; const off = (w / 2 + 1.6) * p.cote; const x = x1 + (x2 - x1) * p.s - uz * off; const z = z1 + (z2 - z1) * p.s + ux * off;
      p.av.groupe.visible = true; p.av.groupe.position.set(x, monde.hauteur(x, z), z); p.av.groupe.rotation.y = Math.atan2(ux * p.sens, uz * p.sens); p.av.animer?.(dt, t, p.v);
    }
  };
  const circuler = (dt) => {
    const maintenant = performance.now();
    for (const c of trafic) {
      if (c.vole > maintenant) { c.g.visible = false; continue; }
      if (c.pause > 0) c.pause -= dt;
      // l'espacement : derriere une voiture de la meme route et du meme sens, on ralentit puis on s'arrete (jamais a travers elle)
      let vmax = c.v;
      for (const q of trafic) { if (q === c || q.ro !== c.ro || q.sens !== c.sens || q.vole > maintenant) continue; const ecart = (q.s - c.s) * c.sens; if (ecart <= 0) continue; const m = ecart * c.pas; if (m < 14) vmax = Math.min(vmax, m < 7 ? 0 : q.v * 0.85); }
      const vit = c.pause > 0 ? 0 : vmax;
      const L = c.ro.ligne; c.pas = Math.max(1, Math.hypot(L[1][0] - L[0][0], L[1][1] - L[0][1]));
      c.s += c.sens * vit * dt / c.pas; if (c.s <= 0 || c.s >= L.length - 1.001) { c.sens = -c.sens; c.s = Math.max(0, Math.min(L.length - 1.001, c.s)); }
      const i = Math.floor(c.s); const f = c.s - i; const A = L[i]; const B = L[i + 1]; const dx = B[0] - A[0]; const dz = B[1] - A[1]; const d = Math.hypot(dx, dz) || 1;
      const x = A[0] + dx * f + (c.sens * dz / d) * -2.3; const z = A[1] + dz * f + (c.sens * dx / d) * 2.3;
      const loin = Math.hypot(x - joueur.x, z - joueur.z) > 320; c.g.visible = !loin; if (loin) continue;
      poserSurSol(c.g, x, z, Math.atan2(dx * c.sens, dz * c.sens)); c.chauffeur?.animer?.(dt, maintenant / 1000, 0);
      // le choc avec le joueur : au volant, on rebondit (et la voiture attend un instant) ; a pied, on est repousse
      if (!joueur.dedans) { const r = heurterVoiture(x, z, Math.atan2(dx * c.sens, dz * c.sens)); if (r && joueur.mode === "volant") c.pause = 1.8; }
    }
    // la voiture que j'ai laissee (louee, descendue) et les voitures des AUTRES joueurs : on ne passe pas a travers elles non plus
    if (joueur.mode === "pied" && !joueur.dedans && voiture.g.visible) heurterVoiture(voiture.ph.x, voiture.ph.z, voiture.ph.rot);
    if (!joueur.dedans && lien?.connecte()) for (const q of lien.joueursProches(joueur.x, joueur.z, 8)) {
      const g = lien.positionDe?.(q.id); if (g?.volant) heurterVoiture(g.x, g.z, g.rot);
    }
  };
  // le CHOC avec une voiture (une boite de 4,6 m sur 2 m, centree en (cx, cz), tournee de rot : l'avant va vers (sin rot, cos rot)) :
  // a pied (rayon 0,4 m) ou au volant (rayon 1,5 m), on est repousse hors de la boite, de son cote le moins enfonce ; renvoie vrai si choc
  const heurterVoiture = (cx, cz, rot) => {
    const volant = joueur.mode === "volant"; const ph = voiture.ph;
    const px = volant ? ph.x : joueur.x; const pz = volant ? ph.z : joueur.z; const rayon = volant ? 1.5 : 0.4;
    const s = Math.sin(rot); const k = Math.cos(rot); const ex = px - cx; const ez = pz - cz;
    const cote = ex * k - ez * s; const long = ex * s + ez * k;
    const ox = 1.0 + rayon - Math.abs(cote); const oz = 2.3 + rayon - Math.abs(long);
    if (ox <= 0 || oz <= 0) return false;
    let dc = 0; let dl = 0;
    if (ox < oz) dc = (cote >= 0 ? 1 : -1) * ox; else dl = (long >= 0 ? 1 : -1) * oz;
    const nx = px + dc * k + dl * s; const nz = pz - dc * s + dl * k;
    const libre = monde.libre(nx, nz, volant ? 0.9 : 0.3);
    if (libre) { if (volant) { ph.x = nx; ph.z = nz; } else { joueur.x = nx; joueur.z = nz; } }
    if (volant) {
      const dd = Math.hypot(dc * k + dl * s, -dc * s + dl * k) || 1; const ux = (dc * k + dl * s) / dd; const uz = (-dc * s + dl * k) / dd;
      const entre = -(ph.u * Math.sin(ph.rot) * ux + ph.u * Math.cos(ph.rot) * uz);
      if (entre > 0) { ph.u *= 0.35; if (Math.abs(ph.u) > 3) ph.choc = Math.min(1, Math.abs(ph.u) / 15); }
    }
    return true;
  };
  scene.add(voiture.g);
  // le PIETON : le vrai avatar du jeu (corps, visage, vetements, animation de marche), le meme que celui des autres joueurs ; celui du compte une fois en ligne
  let avatarPieton = creerAvatar({ peau: "#7A4A2A", couleurTenue: "#2D9CF6", cheveux: "court" }, { nom: "", couleur: "#2D9CF6" });
  const pieton = new Group(); pieton.add(avatarPieton.groupe);
  // au volant, MON avatar est assis dans la voiture (jamais de voiture vide) ; a pied, il marche
  // MON avatar n'apparait qu'une fois habille de MA tenue (sinon on voit un autre personnage, puis le mien arrive) ; sans jeu en ligne, apres 7 s, le personnage de visite
  let habille = params.has("hors"); setTimeout(() => { habille = true; avatarPieton.groupe.visible = true; }, 7000);
  const placerConducteur = (volant) => { avatarPieton.groupe.parent?.remove(avatarPieton.groupe); if (volant) { voiture.g.add(avatarPieton.groupe); asseoir(avatarPieton, voiture.g); } else { pieton.add(avatarPieton.groupe); avatarPieton.siege?.(null); avatarPieton.activite?.(0); } avatarPieton.groupe.visible = habille; };
  const habillerPieton = (infos) => { if (!infos?.avatar) return; try { const a = creerAvatar(infos.avatar, { nom: "", couleur: infos.couleur || "#2D9CF6" }); avatarPieton.groupe.parent?.remove(avatarPieton.groupe); avatarPieton.liberer?.(); avatarPieton = a; habille = true; placerConducteur(joueur.mode === "volant"); } catch (e) { console.warn("avatar du joueur", e); } };
  scene.add(pieton);
  const joueur = { mode: "volant", x: d0.x, z: d0.z, y: d0.y, cap: d0.cap, vitesse: 0, endurance: 1, essouffle: false, pas: 0 };
  pieton.visible = false;

  // ---------- le jeu en ligne : les autres joueurs, la voiture louee, les biens avec le vrai argent (sans session ou avec ?hors=1 : visite seule) ----------
  let lien = null; let louee = 0; let veutMonter = false; let serv = null; let argentEnLigne = null; let mesEnt = []; let refFiche = null; const lotsMiens = new Set(); const lotsEnseigne = new Set();
  if (!params.has("hors")) connecterMonde(moteur, C, monde, {
    connecte: (v) => { if (typeof elDark !== "undefined") elDark.hidden = !v; if (v) for (const ms of [300, 900, 2000, 4000]) setTimeout(() => { if (!habille || ms === 4000) habillerPieton(lien?.monAvatar?.()); }, ms); if (v) setTimeout(() => { lien?.envoyer({ t: "vie", action: "prop-carte" }); lien?.envoyer({ t: "vie", action: "biz-liste" }); lien?.envoyer({ t: "vie", action: "etat" }); }, 50); elEnLigne.textContent = v ? "🟢 En ligne" : "⚪ Visite seule"; if (v && joueur.mode === "volant" && !(louee > Date.now())) { joueur.mode = "pied"; pieton.visible = true; const cote = voiture.ph.rot + Math.PI / 2; joueur.x = voiture.ph.x + Math.sin(cote) * 2.2; joueur.z = voiture.ph.z + Math.cos(cote) * 2.2; message("En ligne : louez un woro-woro (8 000 F, 30 min) en vous approchant de la voiture, touche E."); } },
    presents: (n) => { elEnLigne.textContent = `🟢 En ligne · ${n + 1} joueur${n ? "s" : ""}`; },
    message: (t) => message(t, 4500), hors: (t) => { elEnLigne.textContent = "⚪ Visite seule"; message(t, 5000); },
    vie: (m) => { if (m.vie && typeof m.vie.argent === "number") { argentEnLigne = m.vie.argent; elArgent.textContent = `💰 ${fmt(argentEnLigne)}`; refBoutique?.(); } },
    autre: (m) => surMessageMonde(m),
    voiture: (fin) => { louee = fin; if (fin && veutMonter) { veutMonter = false; monterDescendre(); } if (!fin && joueur.mode === "volant") monterDescendre(); },
  }).then((l) => { lien = l; }).catch((e) => console.warn("monde : pas de lien en ligne", e));

  // ---------- les commandes ----------
  const touches = new Set();
  addEventListener("keydown", (e) => { if (e.target?.tagName === "INPUT") return; touches.add(e.code); if ((e.code === "KeyE" || e.code === "KeyF") && !e.repeat) actionPorte(); if (e.code === "KeyM") ouvrirCarte(); if (e.code === "KeyT") { heure = (heure + 1) % 24; ecrire("monde.heure", heure); regleHeure(); } });
  addEventListener("keyup", (e) => touches.delete(e.code));
  addEventListener("blur", () => touches.clear());
  const tactile = { x: 0, y: 0, courir: false, frein: false };
  const a = (...c) => c.some((k) => touches.has(k));
  let orbite = 0; let recul = 1; let glisse = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") glisse = e.clientX; });
  addEventListener("pointermove", (e) => { if (glisse != null) { orbite -= (e.clientX - glisse) * 0.006; glisse = e.clientX; } });
  addEventListener("pointerup", () => { glisse = null; });
  renderer.domElement.addEventListener("wheel", (e) => { recul = Math.max(0.5, Math.min(3, recul * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: true });

  // ---------- l'interface : nom du lieu, vitesse, endurance, mini-carte, GPS, aide ----------
  const hud = el("div", "monde-hud"); document.body.append(hud);
  const elLieu = el("div", "monde-lieu"); const elVitesse = el("div", "monde-vitesse"); const elGps = el("div", "monde-gps"); const elAide = el("div", "monde-aide");
  const elEndurance = el("div", "monde-endurance"); const elJauge = el("div", "monde-jauge"); elEndurance.append(elJauge);
  const TYPES_BOUTIQUE = ["restaurant", "maquis", "supermarche", "marche", "concession", "hopital", "animalerie"];
  const elArreter = el("button", "monde-bouton monde-porte monde-arreter", "👮 Arrêter"); elArreter.hidden = true;
  const elVoler = el("button", "monde-bouton monde-porte monde-voler", "🚗 Voler la voiture"); elVoler.hidden = true;
  let cibleArret = null; let voitureProche = null;
  elArreter.addEventListener("click", () => { if (cibleArret && lien?.connecte()) lien.envoyer({ t: "vie", action: "crime-arreter", cible: cibleArret.id }); });
  elVoler.addEventListener("click", () => { if (voitureProche && lien?.connecte()) { veutMonter = true; lien.envoyer({ t: "vie", action: "crime-voler-voiture" }); voitureProche.vole = performance.now() + 300000; voitureProche.g.visible = false; } });
  const elCaisse = el("button", "monde-bouton monde-porte monde-caisse", ""); elCaisse.hidden = true; elCaisse.addEventListener("click", () => ouvrirBoutique());
  const elPorte = el("button", "monde-bouton monde-porte", ""); elPorte.hidden = true; elPorte.addEventListener("click", () => actionPorte());
  const elEnLigne = el("div", "monde-enligne", "⚪ Visite seule"); const elArgent = el("div", "monde-argent"); const elMsg = el("div", "monde-message"); const elSecrets = el("div", "monde-secrets");
  const mini = el("canvas", "monde-mini"); mini.width = mini.height = 200;
  const elRetour = el("a", "monde-retour", "↩ Retour à la ville"); elRetour.href = "/villa/?ancien=1"; elRetour.addEventListener("click", () => { try { sessionStorage.setItem("villa-ancien", "1"); } catch { /* stockage bloque */ } }); hud.append(elRetour);
  hud.append(elLieu, elVitesse, elEndurance, elGps, elMsg, elSecrets, elArgent, elEnLigne, mini, elAide, elPorte, elCaisse, elArreter, elVoler);
  elAide.textContent = telephone ? "" : "ZQSD / flèches : conduire ou marcher · Maj : courir · Espace : frein à main · E : monter / descendre · M : carte · T : heure";
  // le fond de carte : dessine une fois (0,25 px par metre)
  const ECH = 0.25; const fond = el("canvas"); fond.width = Math.ceil((C.taille.x1 - C.taille.x0) * ECH); fond.height = Math.ceil((C.taille.z1 - C.taille.z0) * ECH);
  {
    const g = fond.getContext("2d"); g.scale(ECH, ECH);
    g.fillStyle = { tropical: "#B99A62", neige: "#DDE6EB", mousson: "#9DB27A", aride: "#CFA978" }[C.ton] || "#B99A62"; g.fillRect(0, 0, C.taille.x1, C.taille.z1);
    const poly = (p, c) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, z], k) => (k ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.fill(); };
    for (const rl of C.reliefs) poly(rl.poly, rl.type === "canyon" ? "#8F4A30" : rl.type === "mesa" ? "#B5653D" : "#8C8F95");
    for (const zo of C.zones) poly(zo.poly, { foret: "#3C6E30", plage: "#EAD9A2", peche: "#5E8070", savane: "#C8B06A", colline: "#9A8C58", neige: "#F2F6F8", riz: "#8DBE4E", parc: "#E8A9BC", dunes: "#E6C27A" }[zo.type] || "#999");
    for (const m of [...C.mer, ...C.eaux]) poly(m, "#3D8FCB");
    for (const v of C.villes) { for (const i of v.iles || []) poly(i.poly, "#D9CDAA"); if (!v.iles) { g.fillStyle = "#D2C6AE"; g.beginPath(); g.arc(v.centre.x, v.centre.z, v.rayon * 0.8, 0, 7); g.fill(); } for (const b of v.blocs) poly(b.poly, b.genre === "parc" ? "#7FB069" : "#9C948A"); }
    g.lineCap = "round"; g.lineJoin = "round";
    for (const ro of monde.routes) { g.strokeStyle = ro.classe === "piste" ? "#B5472E" : ro.classe === "autoroute" ? "#F4C542" : "#FFFFFF"; g.lineWidth = Math.max(10, ro.l * 1.4); g.beginPath(); ro.ligne.forEach(([x, z], k) => (k ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); }
    for (const v of C.villes) for (const q of v.rues) { g.strokeStyle = "#EDEDED"; g.lineWidth = q[4]; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); g.stroke(); }
    g.font = "bold 70px sans-serif"; g.textAlign = "center"; g.fillStyle = "#1B1B1B"; for (const v of C.villes) g.fillText(v.nom, v.centre.x, v.centre.z - v.rayon * 0.85);
    g.font = "44px sans-serif"; for (const ac of C.activites) g.fillText(ac.emoji, ac.x, ac.z + 15);
    g.font = "34px sans-serif"; for (const b of C.bars) g.fillText("🍻", b.x, b.z + 12);
    g.font = "30px sans-serif"; for (const l of C.lieux) { g.font = `${l.annexe ? 46 : 26}px sans-serif`; g.fillText(l.emoji, l.x, l.z + (l.annexe ? 16 : 9)); }
  }
  // ---------- le GPS : le plus court chemin par les routes ----------
  const noeuds = []; const voisins = [];
  for (const ro of monde.routes) { const L = courbe(ro.pts, 20); let prec = -1; for (const [x, z] of L) { const k = noeuds.length; noeuds.push({ x, z }); voisins.push([]); if (prec >= 0) { voisins[prec].push(k); voisins[k].push(prec); } prec = k; } }
  for (let i = 0; i < noeuds.length; i++) for (let j = i + 1; j < noeuds.length; j++) if (Math.hypot(noeuds[i].x - noeuds[j].x, noeuds[i].z - noeuds[j].z) < 26 && !voisins[i].includes(j)) { voisins[i].push(j); voisins[j].push(i); }
  const plusProche = (x, z) => { let b = 0; let d = Infinity; noeuds.forEach((n, k) => { const e = Math.hypot(n.x - x, n.z - z); if (e < d) { d = e; b = k; } }); return b; };
  const chemin = (x0, z0, x1, z1) => {
    const a0 = plusProche(x0, z0); const b0 = plusProche(x1, z1); const dist = new Float64Array(noeuds.length).fill(Infinity); const prec = new Int32Array(noeuds.length).fill(-1); const vu = new Uint8Array(noeuds.length);
    dist[a0] = 0;
    for (;;) { let u = -1; let m = Infinity; for (let k = 0; k < noeuds.length; k++) if (!vu[k] && dist[k] < m) { m = dist[k]; u = k; } if (u < 0 || u === b0) break; vu[u] = 1; for (const v of voisins[u]) { const w = m + Math.hypot(noeuds[u].x - noeuds[v].x, noeuds[u].z - noeuds[v].z); if (w < dist[v]) { dist[v] = w; prec[v] = u; } } }
    const l = [[x1, z1]]; for (let k = b0; k >= 0; k = prec[k]) l.push([noeuds[k].x, noeuds[k].z]); l.push([x0, z0]); return l.reverse();
  };
  let repere = null; let route = null; let recalcule = 0;
  const fleche = new Mesh(new ConeGeometry(0.6, 1.8, 10), matiere(moteur, { color: "#FFC93C", emissive: new Color("#FF9900"), emissiveIntensity: 0.6 })); fleche.geometry.rotateX(Math.PI / 2); fleche.visible = false; scene.add(fleche);
  const poserRepere = (x, z, nom) => { repere = { x, z, nom }; route = chemin(joueur.x, joueur.z, x, z); recalcule = 0; message(`📍 Repère posé : ${nom || "destination"}. Suivez la flèche jaune.`); };
  // la grande carte : on touche un endroit pour y poser le repere
  const ouvrirCarte = () => {
    if (document.querySelector(".monde-carte")) { document.querySelector(".monde-carte").remove(); return; }
    const voile = el("div", "monde-carte"); const titre = el("div", "monde-carte-titre", `${C.emoji || "🗺️"} ${C.nom} — touchez un endroit pour poser un repère`);
    const toile = el("canvas"); const k = Math.min((innerWidth - 24) / fond.width, (innerHeight - 90) / fond.height); toile.width = fond.width * k; toile.height = fond.height * k;
    const g = toile.getContext("2d"); g.drawImage(fond, 0, 0, toile.width, toile.height);
    g.fillStyle = "#E53935"; g.beginPath(); g.arc(joueur.x * ECH * k, joueur.z * ECH * k, 7, 0, 7); g.fill();
    if (repere) { g.font = "26px sans-serif"; g.textAlign = "center"; g.fillText("📍", repere.x * ECH * k, repere.z * ECH * k); }
    toile.addEventListener("click", (e) => {
      const b = toile.getBoundingClientRect(); const x = (e.clientX - b.left) / (ECH * k); const z = (e.clientY - b.top) / (ECH * k);
      const proche = [...C.activites, ...C.monuments, ...C.villes.map((v) => ({ nom: v.nom, x: v.centre.x, z: v.centre.z }))].reduce((m, l) => { const d = Math.hypot(l.x - x, l.z - z); return d < m.d ? { d, l } : m; }, { d: 80, l: null }).l;
      poserRepere(proche?.x ?? x, proche?.z ?? z, proche?.nom); voile.remove();
    });
    const fermer = el("button", "monde-bouton", "Fermer"); fermer.addEventListener("click", () => voile.remove());
    voile.append(titre, toile, fermer); document.body.append(voile);
  };
  mini.addEventListener("click", ouvrirCarte);
  let minuteurMsg = 0;
  const message = (t, ms = 3500) => { elMsg.textContent = t; elMsg.classList.add("visible"); clearTimeout(minuteurMsg); minuteurMsg = setTimeout(() => elMsg.classList.remove("visible"), ms); };
  // les commandes tactiles : un manche a gauche, des boutons a droite
  if (telephone) {
    const manche = el("div", "monde-manche"); const bouton = el("div", "monde-manche-bouton"); manche.append(bouton);
    const btns = el("div", "monde-boutons"); const bM = el("button", "monde-bouton", "🚗 Monter"); const bC = el("button", "monde-bouton", "🏃 Courir / frein"); const bK = el("button", "monde-bouton", "🗺️ Carte");
    btns.append(bM, bC, bK); document.body.append(manche, btns);
    bM.addEventListener("click", () => monterDescendre()); bK.addEventListener("click", () => ouvrirCarte());
    bC.addEventListener("pointerdown", () => { tactile.courir = tactile.frein = true; }); bC.addEventListener("pointerup", () => { tactile.courir = tactile.frein = false; }); bC.addEventListener("pointerleave", () => { tactile.courir = tactile.frein = false; });
    let doigt = null; let ox = 0; let oy = 0;
    manche.addEventListener("pointerdown", (e) => { doigt = e.pointerId; const b = manche.getBoundingClientRect(); ox = b.left + b.width / 2; oy = b.top + b.height / 2; manche.setPointerCapture(e.pointerId); });
    manche.addEventListener("pointermove", (e) => { if (e.pointerId !== doigt) return; const dx = Math.max(-1, Math.min(1, (e.clientX - ox) / 50)); const dy = Math.max(-1, Math.min(1, (e.clientY - oy) / 50)); tactile.x = dx; tactile.y = dy; bouton.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`; });
    const lacher = () => { doigt = null; tactile.x = tactile.y = 0; bouton.style.transform = ""; };
    manche.addEventListener("pointerup", lacher); manche.addEventListener("pointercancel", lacher);
    joueur.boutonMonter = bM;
  }

  // ---------- les biens : tout batiment s'ouvre ; on peut le visiter, l'acheter, le louer, et y installer une entreprise (etat local a ce navigateur) ----------
  const fmt = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
  let etat = { argent: 5000000, biens: {}, entreprises: {} }; try { const q = JSON.parse(lire(`monde.etat.${C.id}`, "null")); if (q && typeof q.argent === "number") etat = { argent: q.argent, biens: q.biens || {}, entreprises: q.entreprises || {} }; } catch { /* partie neuve */ }
  const garder = () => { ecrire(`monde.etat.${C.id}`, JSON.stringify(etat)); elArgent.textContent = `💰 ${fmt(etat.argent)}`; };
  const REVENTE = 0.6;
  const appliquer = (id) => { const b = etat.biens[id]; const ent = etat.entreprises[id]; monde.statutLot(id, b && b.n > 0 ? "vous" : "libre"); if (ent) monde.enseigneLot(id, ENTREPRISES[ent.type]?.emoji || "🏪", ent.nom, ent.type); else monde.retirerEnseigne(id); };
  for (const id of new Set([...Object.keys(etat.biens), ...Object.keys(etat.entreprises)])) appliquer(id);
  garder();
  const salles = new Map(); let portePres = null;
  const entrerDans = (porte) => {
    const l = porte.lieu; let int = salles.get(l.type); if (!int) { int = construireInterieur(moteur, l); scene.add(int.g); salles.set(l.type, int); }
    document.querySelector(".monde-carte")?.remove();
    int.g.visible = true; joueur.dedans = { int, porte }; armerVerrou(joueur); joueur.x = POCHE.x + int.spawn.x; joueur.z = POCHE.z + int.spawn.z; joueur.cap = int.spawn.cap; cam.set(0, 0, 0);
    message(`${l.emoji} ${l.nom} — dans la ville en ligne, le menu, la caisse et le catalogue s'ouvrent ici.`, 5200);
  };
  // la plongee sur l'epave (sites 🤿) : on descend (le serveur compte le temps et loue le masque si besoin), l'air baisse, on fouille au moins 8 s,
  // puis on remonte ; le serveur tire le coffre (memes tresors et meme collection que la plongee de la ville). Hors ligne : la visite seule.
  // la COURSE chronometree : des arches lumineuses aux portes du circuit, un chrono ; le serveur suit les portes d'apres les positions recues et paie
  let refCourse = null; let derniereCourse = null; let course = null;
  const geoPorte = new TorusGeometry(PORTE_R * 0.5, 0.35, 8, 32); const matPorte = lumineux({ color: "#3BD16F", intensite: 1.6 }); const matPasse = lumineux({ color: "#FFC93C", intensite: 1.2 });
  const elChrono = el("div", "monde-chrono", ""); elChrono.hidden = true; document.body.append(elChrono);
  const finirCourse = () => { if (!course) return; for (const a of course.arches) scene.remove(a); course = null; elChrono.hidden = true; };
  const ouvrirCourse = (ac) => {
    const ci = C.circuits.find((c) => c.id === ac.id); document.querySelector(".monde-carte")?.remove();
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    const texte = el("div", "monde-ligne", lien?.connecte() ? `Passez toutes les portes ${ci.poly.length > 20 ? "et revenez à la porte de départ" : "jusqu'au bout de la piste"}. Plus c'est rapide, plus ça paie (jusqu'à ${fmt(gainDe("vitesse", 3).argent)}). Au volant, c'est mieux !` : "Hors ligne : le chrono seul, sans gain.");
    const go = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", "🏁 Départ"); const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer");
    carte.append(el("div", "monde-fiche-titre", `${ac.emoji} ${ac.nom}`), texte, go, fermer); fermer.addEventListener("click", () => { refCourse = null; voile.remove(); });
    const lancer = (portes, ferme, longueur) => {
      finirCourse(); voile.remove();
      const arches = portes.map(([x, z], i) => { const a = new Mesh(geoPorte, matPorte); const [nx, nz] = portes[(i + 1) % portes.length]; a.position.set(x, monde.hauteur(x, z) + PORTE_R * 0.25, z); a.rotation.y = Math.atan2(nx - x, nz - z); a.userData.sansGraphisme = true; scene.add(a); return a; });
      course = { id: ac.id, portes, ferme, longueur, arches, t0: performance.now(), vus: 0, depart: -1, fini: false }; elChrono.hidden = false;
    };
    refCourse = (m) => {
      if (m.etat === "go") lancer(m.portes, m.ferme, m.longueur);
      else if (m.etat === "refus") { texte.textContent = m.message; }
      else if (m.etat === "fin") { finirCourse(); message(m.ok ? `🏁 ${(m.ms / 1000).toFixed(1)} s · ${"⭐".repeat(m.score) || "pas d'étoile"}${m.argent ? ` · +${fmt(m.argent)}` : ""}` : m.message, 6000); refCourse = null; }
    };
    go.addEventListener("click", () => {
      if (lien?.connecte()) lien.envoyer({ t: "monde-course-debut", id: ac.id });
      else { const P = ci.poly; const n = P.length > 20 ? 8 : 6; const portes = Array.from({ length: n }, (_, k) => P[Math.min(P.length - 1, Math.round((k / (P.length > 20 ? n : n - 1)) * (P.length - (P.length > 20 ? 0 : 1))) % P.length)]); lancer(portes, P.length > 20 ? 1 : 0, 0); refCourse = null; }
    });
  };
  // chaque image : les portes passees, le chrono, l'arrivee (le serveur a son propre compte)
  const majCourse = () => {
    if (!course) return; const s = (performance.now() - course.t0) / 1000; const n = course.portes.length;
    course.portes.forEach(([x, z], i) => { if (Math.hypot(joueur.x - x, joueur.z - z) <= PORTE_R) { if (course.depart < 0) course.depart = i; if (!(course.vus & (1 << i))) { course.vus |= 1 << i; course.arches[i].material = matPasse; } if (course.vus === (1 << n) - 1 && (course.ferme ? i === course.depart : i !== course.depart)) course.fini = true; } });
    const nb = [...Array(n).keys()].filter((i) => course.vus & (1 << i)).length; elChrono.textContent = `⏱️ ${s.toFixed(1)} s · portes ${nb}/${n}`;
    if (course.fini) { const c = course; course.fini = false; if (lien?.connecte()) setTimeout(() => lien.envoyer({ t: "monde-course-fin" }), 500); else { const sc = c.longueur ? scoreCourse(c.longueur, s * 1000) : 3; message(`🏁 ${s.toFixed(1)} s · ${"⭐".repeat(Math.max(0, sc))} (hors ligne)`, 6000); finirCourse(); } }
    if (s > 600) { finirCourse(); message("Course abandonnée (trop longue)."); }
  };
  // le CRIME : une barre de progression pendant que le serveur compte le temps (cambriolage 7 s, braquage 10 s), puis le butin ; et le DARK WEB pour le revendre
  let refCrime = null; let derniereCrime = null; let etatCrime = null; const histCrime = [];
  const lancerCrime = (base, lot, voileFiche) => {
    voileFiche?.remove(); document.querySelector(".monde-carte")?.remove(); refFiche = null;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    const texte = el("div", "monde-ligne", "…"); const jauge = el("div", "monde-jeu-jauge"); const remplie = el("div", "monde-jeu-zone"); jauge.append(remplie); const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer");
    carte.append(el("div", "monde-fiche-titre", base.includes("cambr") ? "🕵️ Cambriolage" : "🔫 Braquage"), texte, jauge, fermer);
    let t0 = 0; let ms = 0; let actif = false; const sortir = () => { actif = false; refCrime = null; voile.remove(); }; fermer.addEventListener("click", sortir);
    const boucle = () => { if (!actif) return; const f = Math.min(1, (performance.now() - t0) / ms); remplie.style.left = "0%"; remplie.style.width = `${f * 100}%`; if (f >= 1) { actif = false; lien?.envoyer({ t: "vie", action: `${base}-fin`, lot }); } else requestAnimationFrame(boucle); };
    refCrime = (m) => {
      if (m.type === "debut") { texte.textContent = m.texte; ms = m.ms; t0 = performance.now(); actif = true; boucle(); }
      else if (m.type === "fin" || m.type === "refus") { actif = false; texte.textContent = m.texte || m.message; remplie.style.width = m.type === "refus" ? "0%" : "100%"; }
    };
    lien?.envoyer({ t: "vie", action: `${base}-debut`, lot }); void lot;
  };
  // le dark web : on y revend le butin (38 a 65 % de sa valeur, selon le jour) et on y achete un kit de crochetage
  const ouvrirDark = () => {
    document.querySelector(".monde-carte")?.remove(); if (!lien?.connecte()) { message("Le dark web demande d'être en ligne."); return; }
    const voile = el("div", "monde-carte monde-dark"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile); etatCrime = null;
    const vie = (action, extra = {}) => lien.envoyer({ t: "vie", action, ...extra });
    const dessiner = () => {
      carte.textContent = ""; carte.append(el("div", "monde-fiche-titre", "🕶️ Dark web"), el("div", "monde-ligne", `💰 ${fmt(argentEnLigne ?? 0)}`));
      if (!etatCrime) carte.append(el("div", "monde-ligne", "Connexion au réseau…"));
      else {
        const E = etatCrime; if (E.recherche > 0) carte.append(el("div", "monde-ligne monde-statut", `🚨 Vous êtes recherché encore ${Math.ceil(E.recherche / 60000)} min : un policier peut vous arrêter.`));
        carte.append(el("div", "monde-ligne", `Blanchi aujourd'hui : ${fmt(E.venduAujourdhui)} / ${fmt(E.plafond)}`));
        if (!E.butin.length) carte.append(el("div", "monde-ligne", "Votre sac est vide. Cambriolez une maison ou braquez une entreprise (depuis la fiche d'un bien)."));
        for (const o of E.butin) {
          const ligne = el("div", "monde-boutique-ligne"); ligne.append(el("span", "", `${o.emoji} ${o.nom} ×${o.n} · ${o.id === "liasse" ? "payé 70 %" : `${fmt(o.prix)} l'unité`}`));
          const b1 = el("button", "monde-bouton", "Vendre 1"); b1.addEventListener("click", () => vie("crime-dark-vendre", { id: o.id, n: 1 })); const bt = el("button", "monde-bouton", "Tout"); bt.addEventListener("click", () => vie("crime-dark-vendre", { id: o.id, n: o.n })); ligne.append(b1, bt); carte.append(ligne);
        }
        for (const a of E.catalogue) { const ligne = el("div", "monde-boutique-ligne"); ligne.append(el("span", "", `${a.emoji} ${a.nom} (${E.crochets} en stock) — pour les portes verrouillées`)); const b = el("button", "monde-bouton", fmt(a.prix)); if ((argentEnLigne ?? 0) < a.prix || E.crochets >= 5) b.disabled = true; b.addEventListener("click", () => vie("crime-dark-acheter", { id: a.id })); ligne.append(b); carte.append(ligne); }
      }
      const f = el("button", "monde-bouton monde-bouton-large", "Fermer"); f.addEventListener("click", () => { refCrime = null; voile.remove(); }); carte.append(f);
    };
    refCrime = (m) => { if (m.type === "etat" || m.type === "refus") { if (m.type === "refus") message(m.message, 4000); dessiner(); } }; dessiner(); vie("crime-dark-etat");
  };
  const elDark = el("button", "monde-bouton monde-dark-bouton", "🕶️"); elDark.title = "Dark web"; elDark.hidden = true; elDark.addEventListener("click", ouvrirDark); document.body.append(elDark);
  let refPlongee = null; let dernierePlongee = null;
  const ouvrirPlongee = (ac) => {
    document.querySelector(".monde-carte")?.remove();
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    let etat = "surface"; let air = 30; let t0 = 0; let fin = null; const texte = el("div", "monde-ligne", ""); const jauge = el("div", "monde-jeu-jauge"); const remplie = el("div", "monde-jeu-zone"); jauge.append(remplie);
    const bouton = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", "🤿 Plonger"); const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer");
    carte.append(el("div", "monde-fiche-titre", `${ac.emoji} ${ac.nom}`), el("div", "monde-ligne", lien?.connecte() ? "Fouillez l'épave au moins 8 secondes, et remontez avant d'être à court d'air. Sans équipement à vous : masque et tuba loués 2 500 F." : "Hors ligne : la visite seule, sans trésor."), texte, jauge, bouton, fermer);
    const boucle = () => {
      if (etat !== "fond") return; const s = (performance.now() - t0) / 1000; const reste = Math.max(0, air - s);
      remplie.style.left = "0%"; remplie.style.width = `${(reste / air) * 100}%`; remplie.classList.toggle("monde-air-bas", reste < air * 0.25);
      texte.textContent = s < 8 ? `🔦 Vous fouillez l'épave… ${Math.ceil(8 - s)} s` : `💨 Air : ${Math.ceil(reste)} s — remontez !`;
      if (reste <= 0) { remonter(); return; } requestAnimationFrame(boucle);
    };
    const descendre = (a) => { etat = "fond"; air = a; t0 = performance.now(); voile.classList.add("monde-sous-eau"); bouton.textContent = "⬆️ Remonter"; bouton.disabled = false; boucle(); };
    const remonter = () => { if (etat !== "fond") return; etat = "remonte"; voile.classList.remove("monde-sous-eau"); bouton.disabled = true; bouton.textContent = "…"; if (lien?.connecte()) lien.envoyer({ t: "vie", action: "plongee-monde-fin" }); else { texte.textContent = "De belles couleurs, des poissons… (hors ligne : pas de coffre)."; bouton.textContent = "🤿 Replonger"; bouton.disabled = false; etat = "surface"; } };
    refPlongee = (m) => {
      if (m.type === "monde-debut") descendre(m.air);
      else if (m.type === "monde-fin") { fin = m.texte; texte.textContent = m.texte; etat = "surface"; bouton.textContent = "🤿 Replonger"; bouton.disabled = false; }
      else if (m.type === "butin") { texte.textContent = m.texte; }
    };
    bouton.addEventListener("click", () => { if (etat === "surface") { bouton.disabled = true; setTimeout(() => { if (etat === "surface") bouton.disabled = false; }, 3000); if (lien?.connecte()) lien.envoyer({ t: "vie", action: "plongee-monde-debut" }); else descendre(30); } else if (etat === "fond") remonter(); });
    fermer.addEventListener("click", () => { if (etat === "fond") remonter(); refPlongee = null; voile.remove(); });
    void fin;
  };
  let partie = null; let derniereActivite = null; let menuBoutique = null; let refBoutique = null;
  // le menu / la caisse / le catalogue de la salle ou l'on est : le serveur donne la liste (prix de la ville) et encaisse
  const ouvrirBoutique = () => {
    const type = joueur.dedans?.porte.lieu.type; if (!type || !lien?.connecte()) return;
    document.querySelector(".monde-carte")?.remove(); menuBoutique = null;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    const vie = (action, extra = {}) => lien.envoyer({ t: "vie", action, type, ...extra });
    // l'animalerie : les especes de ce pays (les animaux sauvages seulement en Akwabie) et la nourriture ; le serveur verifie la place et le pays
    if (type === "animalerie") {
      const base = REGIONS[C.id]?.capitale || "afrique";
      const dessinerA = () => {
        carte.textContent = ""; carte.append(el("div", "monde-fiche-titre", `${joueur.dedans?.porte.lieu.emoji || "🐾"} ${joueur.dedans?.porte.lieu.nom || "Animalerie"}`), el("div", "monde-ligne", `💰 ${fmt(argentEnLigne ?? 0)} · ${A.MAX_ANIMAUX} animaux au plus`));
        for (const e of A.especesVendues(base)) {
          const E = A.ESPECES[e]; const ligne = el("div", "monde-boutique-ligne"); ligne.append(el("span", "", `${E.emoji} ${E.nom}${E.exotique ? " · sauvage" : ""}`));
          const b = el("button", "monde-bouton", fmt(E.prix)); if ((argentEnLigne ?? 0) < E.prix) b.disabled = true; b.addEventListener("click", () => lien.envoyer({ t: "vie", action: "animal-adopter", espece: e, couleur: E.couleurs[0] })); ligne.append(b); carte.append(ligne);
        }
        for (const [id, P] of Object.entries(A.PRODUITS)) {
          const pour = [].concat(P.pour); if (!pour.includes("tous") && !pour.some((e) => A.especesVendues(base).includes(e))) continue;
          const ligne = el("div", "monde-boutique-ligne"); ligne.append(el("span", "", `${P.emoji} ${P.nom} ×${P.lot}`));
          const b = el("button", "monde-bouton", fmt(P.prix)); if ((argentEnLigne ?? 0) < P.prix) b.disabled = true; b.addEventListener("click", () => lien.envoyer({ t: "vie", action: "animal-acheter", produit: id, lots: 1 })); ligne.append(b); carte.append(ligne);
        }
        const f = el("button", "monde-bouton monde-bouton-large", "Fermer"); f.addEventListener("click", () => { refBoutique = null; voile.remove(); }); carte.append(f);
      };
      refBoutique = dessinerA; dessinerA(); lien.envoyer({ t: "vie", action: "etat" }); return;
    }
    const dessiner = () => {
      carte.textContent = ""; carte.append(el("div", "monde-fiche-titre", `${joueur.dedans?.porte.lieu.emoji || ""} ${joueur.dedans?.porte.lieu.nom || ""}`), el("div", "monde-ligne", `💰 ${fmt(argentEnLigne ?? 0)}`));
      if (!menuBoutique || menuBoutique.type !== type) carte.append(el("div", "monde-ligne", "Chargement…"));
      else for (const a of menuBoutique.menu) {
        const ligne = el("div", "monde-boutique-ligne"); ligne.append(el("span", "", `${a.emoji} ${a.nom}${a.info ? ` · ${a.info}` : ""}`));
        const b = el("button", "monde-bouton", fmt(a.prix)); if ((argentEnLigne ?? 0) < a.prix) b.disabled = true; b.addEventListener("click", () => vie("boutique-acheter", { article: a.id }));
        ligne.append(b); if (a.garder) { const g = el("button", "monde-bouton", "🎒"); g.title = "Garder dans le sac"; g.disabled = b.disabled; g.addEventListener("click", () => vie("boutique-acheter", { article: a.id, garder: true })); ligne.append(g); }
        carte.append(ligne);
      }
      const f = el("button", "monde-bouton monde-bouton-large", "Fermer"); f.addEventListener("click", () => { refBoutique = null; voile.remove(); }); carte.append(f);
    };
    refBoutique = dessiner; dessiner(); vie("boutique-menu"); vie("etat");
  };
  const ouvrirActivite = (ac) => {          // (cette page n'a pas encore les genres joues dans le monde : « arrive bientot », rien n'est paye ni envoye)
    document.querySelector(".monde-carte")?.remove();
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche"); voile.append(carte); document.body.append(voile);
    const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer"); fermer.addEventListener("click", () => voile.remove());
    carte.append(el("div", "monde-fiche-titre", `${ac.emoji} ${ac.nom}`), el("div", "monde-ligne", "Cette activité arrive bientôt."), fermer);
  };
  // les messages du serveur sur les biens et les entreprises du monde
  const surMessageMonde = (m) => {
    if (m.t === "prop") { serv = m; for (const b of m.biens || []) { lotsMiens.add(b.lot); monde.statutLot(b.lot, "vous"); } refFiche?.(); }
    else if (m.t === "boutique") { menuBoutique = m; refBoutique?.(); }
    else if (m.t === "monde-course") { derniereCourse = m; refCourse?.(m); }
    else if (m.t === "crime") { derniereCrime = m; histCrime.push(m); if (m.type === "etat") etatCrime = m; refCrime?.(m); }
    else if (m.t === "plongee") { dernierePlongee = m; if (m.type === "monde-debut" || m.type === "monde-fin" || m.type === "butin") refPlongee?.(m); }
    else if (m.t === "monde-activite") { derniereActivite = m; if (!m.ok) message(m.message || "Impossible pour l’instant."); else message(m.argent ? `Gain : ${fmt(m.argent)} (score ${m.score}/3).` : `Score ${m.score}/3 : pas de gain.`, 4500); }
    else if (m.t === "prop-carte") {
      const miens = new Set(m.miens); for (const l of lotsMiens) if (!miens.has(l)) { lotsMiens.delete(l); }
      for (const l of m.pris) monde.statutLot(l, miens.has(l) ? "vous" : "pris");
      for (const l of m.ent) { monde.enseigneLot(l.lot, ENTREPRISES[l.type]?.emoji || "🏪", l.nom, l.type); lotsEnseigne.add(l.lot); }
      const vus = new Set(m.ent.map((x) => x.lot)); for (const l of [...lotsEnseigne]) if (!vus.has(l)) { lotsEnseigne.delete(l); monde.retirerEnseigne(l); }
      const pris = new Set(m.pris); for (const [id, e] of monde.lots) if (e.statut !== "ville" && !pris.has(id)) monde.statutLot(id, "libre");
    } else if (m.t === "business") { mesEnt = m.mes || []; lien?.envoyer({ t: "vie", action: "prop-carte" }); refFiche?.(); }
  };
  // la fiche d'un bien quand on est EN LIGNE : tout se decide sur le serveur (vrai argent, vrais voisins) ; on demande, il repond, on redessine
  const ouvrirFicheEnLigne = (porte) => {
    document.querySelector(".monde-carte")?.remove();
    const lot = porte.lot; const prop = lot.prop; serv = null;
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche");
    const vie = (action, extra = {}) => lien.envoyer({ t: "vie", action, ...extra });
    const dessiner = () => {
      carte.textContent = "";
      const lib = (t, c = "monde-ligne") => { const d = el("div", c, t); carte.append(d); return d; };
      lib(`${porte.lieu.emoji} ${prop.nom || porte.lieu.nom}`, "monde-fiche-titre"); lib(`${porte.ville.nom} · ${{ maison: "maison", immeuble: "immeuble", local: "local commercial" }[prop.cat]} · 🟢 en ligne`);
      const bouton = (texte, f, off = false) => { const x = el("button", "monde-bouton monde-bouton-large", texte); if (off) x.disabled = true; x.addEventListener("click", f); carte.append(x); };
      if (!serv || serv.lot !== lot.id || !serv.bien) lib("Chargement…");
      else {
        const B = serv.bien; const mien = B.mien; const argent = argentEnLigne ?? 0; const libre = B.pris < (B.cat === "immeuble" ? B.unites : 1);
        lib(B.cat === "immeuble" ? `${prop.etages} étages · ${B.unites} unités (${B.pris} prises). Une unité : ${fmt(B.prix)} ou ${fmt(B.loyer)} par jour.` : `${B.cat === "maison" ? `${prop.pieces} pièces · ` : ""}Prix ${fmt(B.prix)} · loyer ${fmt(B.loyer)} par jour.`);
        lib(mien ? `${mien.n} unité(s) à vous (${mien.mode === "achat" ? "achetées" : "louées"}).` : libre ? "Libre : à vendre ou à louer." : "Occupé par d'autres joueurs.", "monde-ligne monde-statut");
        if (!mien || mien.mode === "achat") bouton(`Acheter${B.cat === "immeuble" ? " une unité" : ""} · ${fmt(B.prix)}`, () => vie("prop-acheter", { lot: lot.id }), !libre || argent < B.prix || (mien && mien.mode !== "achat"));
        if (!mien || mien.mode === "location") bouton(`Louer${B.cat === "immeuble" ? " une unité" : ""} · ${fmt(B.loyer)} / jour (7 jours d'avance)`, () => vie("prop-louer", { lot: lot.id }), !libre || argent < B.loyer * 7 || (mien && mien.mode !== "location"));
        if (mien) bouton(mien.mode === "achat" ? `Revendre${B.cat === "immeuble" ? " une unité" : ""} · ${fmt(B.prix * 0.6)}` : "Résilier le bail", () => vie(mien.mode === "achat" ? "prop-revendre" : "prop-resilier", { lot: lot.id }));
        // le crime : verrouiller SA porte ; cambrioler la maison d'un autre (ouverte, ou verrouillee avec un kit de crochetage) ; braquer l'entreprise d'un autre
        if (mien && (B.cat === "maison" || B.cat === "immeuble")) bouton(mien.ferme ? "🔓 Déverrouiller ma porte" : "🔒 Verrouiller ma porte (contre les cambrioleurs)", () => vie("crime-verrou", { lot: lot.id, ferme: !mien.ferme }));
        if (!mien && B.autres > 0 && (B.cat === "maison" || B.cat === "immeuble")) bouton("🕵️ Cambrioler (7 s, la police sera alertée)", () => lancerCrime("crime-cambrioler", lot.id, voile));
        if (!mien && B.cat === "local" && B.entAutre) bouton("🔫 Braquer l'entreprise (10 s, la police sera alertée)", () => lancerCrime("crime-braquer", lot.id, voile));
        const miennes = mesEnt.filter((e) => e.lot === lot.id);
        for (const e of miennes) { lib(`${ENTREPRISES[e.type]?.emoji || "🏪"} « ${e.nom} » occupe une unité.`, "monde-ligne monde-statut"); bouton("Fermer l'entreprise (la place est libérée)", () => vie("biz-fermer", { id: e.id })); }
        if (mien && B.accueil?.length && miennes.length < mien.n) for (const t of B.accueil) { const E = ENTREPRISES[t]; if (E) bouton(`${E.emoji} Créer : ${E.nom} · ${fmt(E.capital)}`, () => vie("biz-creer", { type: t, nom: `${E.nom.split(" (")[0]} ${porte.ville.nom}`, lot: lot.id }), argent < E.capital); }
      }
      const entrer = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", "🚪 Entrer"); entrer.addEventListener("click", () => { refFiche = null; entrerDans(porte); }); carte.append(entrer);
      const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer"); fermer.addEventListener("click", () => { refFiche = null; voile.remove(); }); carte.append(fermer);
    };
    refFiche = dessiner; dessiner(); voile.append(carte); document.body.append(voile);
    vie("prop-etat", { lot: lot.id }); vie("biz-liste"); vie("etat");
  };
  const ouvrirFiche = (porte) => {
    document.querySelector(".monde-carte")?.remove();
    if (lien?.connecte() && porte.lot?.prop && porte.lot.prop.cat !== "ville") { ouvrirFicheEnLigne(porte); return; }
    const lot = porte.lot; const prop = lot?.prop; if (!lot || !prop) { entrerDans(porte); return; }
    const voile = el("div", "monde-carte"); const carte = el("div", "monde-fiche");
    const dessiner = () => {
      carte.textContent = "";
      const b = etat.biens[lot.id]; const ent = etat.entreprises[lot.id]; const possede = b && b.n > 0;
      const lib = (t, c = "monde-ligne") => { const d = el("div", c, t); carte.append(d); return d; };
      lib(`${porte.lieu.emoji} ${prop.nom || porte.lieu.nom}`, "monde-fiche-titre");
      lib(`${porte.ville.nom} · ${{ maison: "maison", immeuble: "immeuble", local: "local commercial", ville: "commerce ou service de la ville" }[prop.cat]}`);
      const bouton = (texte, f, off = false) => { const x = el("button", "monde-bouton monde-bouton-large", texte); if (off) x.disabled = true; x.addEventListener("click", () => { f(); garder(); appliquer(lot.id); dessiner(); }); carte.append(x); };
      if (prop.cat === "ville") { lib("Tenu par la ville : on y entre et on y achète (ne se vend pas)."); }
      else if (prop.cat === "immeuble") {
        lib(`${prop.etages} étages · ${prop.unites} unités (appartements et bureaux). Une unité : ${fmt(prop.prix)} ou ${fmt(prop.loyer)} par jour.`);
        lib(possede ? `Vous avez ${b.n} unité(s) (${b.mode === "achat" ? "achetées" : "louées"}).` : "Aucune unité à vous pour l'instant.", "monde-ligne monde-statut");
        bouton(`Acheter une unité · ${fmt(prop.prix)}`, () => { if (b && b.mode === "location") return message("Vous louez ici : résiliez d'abord."); etat.argent -= prop.prix; etat.biens[lot.id] = { mode: "achat", n: (b?.n || 0) + 1 }; }, etat.argent < prop.prix || (b?.n || 0) >= prop.unites);
        bouton(`Louer une unité · ${fmt(prop.loyer)} / jour (7 jours d'avance)`, () => { if (b && b.mode === "achat") return message("Vous possédez déjà ici : vendez d'abord."); etat.argent -= prop.loyer * 7; etat.biens[lot.id] = { mode: "location", n: (b?.n || 0) + 1 }; }, etat.argent < prop.loyer * 7 || (b?.n || 0) >= prop.unites);
        if (possede) bouton(b.mode === "achat" ? `Revendre une unité · ${fmt(prop.prix * REVENTE)}` : "Résilier un bail", () => { if (b.mode === "achat") etat.argent += prop.prix * REVENTE; b.n--; if (b.n <= 0) { delete etat.biens[lot.id]; if (etat.entreprises[lot.id]) delete etat.entreprises[lot.id]; } });
      } else {
        lib(`${prop.cat === "maison" ? `${prop.pieces} pièces · ` : ""}Prix ${fmt(prop.prix)} · loyer ${fmt(prop.loyer)} par jour.`);
        lib(possede ? (b.mode === "achat" ? "Ce bien est à vous." : "Vous louez ce bien.") : "Libre : à vendre ou à louer.", "monde-ligne monde-statut");
        if (!possede) {
          bouton(`Acheter · ${fmt(prop.prix)}`, () => { etat.argent -= prop.prix; etat.biens[lot.id] = { mode: "achat", n: 1 }; }, etat.argent < prop.prix);
          bouton(`Louer · ${fmt(prop.loyer)} / jour (7 jours d'avance)`, () => { etat.argent -= prop.loyer * 7; etat.biens[lot.id] = { mode: "location", n: 1 }; }, etat.argent < prop.loyer * 7);
        } else bouton(b.mode === "achat" ? `Revendre · ${fmt(prop.prix * REVENTE)}` : "Résilier le bail", () => { if (b.mode === "achat") etat.argent += prop.prix * REVENTE; delete etat.biens[lot.id]; delete etat.entreprises[lot.id]; });
      }
      // une entreprise s'installe dans un local (ou un bureau d'immeuble) qu'on possede ou loue ; la fermer ou la voir faire faillite libere la place
      if (possede && prop.accueil && prop.cat !== "ville") {
        if (ent) { lib(`${ENTREPRISES[ent.type]?.emoji || "🏪"} « ${ent.nom} » occupe ce local.`, "monde-ligne monde-statut"); bouton("Fermer l'entreprise (le local est libéré)", () => { delete etat.entreprises[lot.id]; }); }
        else for (const t of prop.accueil) { const E = ENTREPRISES[t]; if (!E) continue; bouton(`${E.emoji} Créer : ${E.nom} · ${fmt(E.capital)}`, () => { etat.argent -= E.capital; etat.entreprises[lot.id] = { type: t, nom: `${E.nom.split(" (")[0]} ${porte.ville.nom}` }; }, etat.argent < E.capital); }
      }
      const entrer = el("button", "monde-bouton monde-bouton-large monde-bouton-plein", "🚪 Entrer"); entrer.addEventListener("click", () => entrerDans(porte)); carte.append(entrer);
      const fermer = el("button", "monde-bouton monde-bouton-large", "Fermer"); fermer.addEventListener("click", () => voile.remove()); carte.append(fermer);
    };
    dessiner(); voile.append(carte); document.body.append(voile);
  };
  // le portail de l'ancien monde : on retient la ville d'origine du pays et on ouvre le jeu d'avant (villa, ville, interieurs) ; son bouton « Explorer » ramene ici
  const entrerAncien = () => {
    try { localStorage.setItem("villa-ville", paysInfo(C.id).capitale); sessionStorage.setItem("villa-ancien", "1"); } catch { /* stockage bloque */ }
    message("🏛️ Vous entrez dans l'ancien monde…", 2500); setTimeout(() => { location.href = `/villa/?ancien=1&ville=${paysInfo(C.id).capitale}`; }, 400);
  };
  const actionPorte = () => {
    if (verrouille(joueur)) return;      // 1,5 s apres un passage de porte, rien ne se redeclenche (passage.js)
    if (portePres?.lieu.type === "portail-ancien" && joueur.mode === "pied") { entrerAncien(); return; }
    if (joueur.dedans) {
      const { int } = joueur.dedans; if (Math.hypot(joueur.x - (POCHE.x + int.sortie.x), joueur.z - (POCHE.z + int.sortie.z)) > 2.4) { message("La porte de sortie est devant vous : approchez-vous, puis appuyez sur E."); return; }
      const porte = joueur.dedans.porte; int.g.visible = false; joueur.dedans = null; { const cap = porte.cap || 0; const p = horsDesZones({ x: porte.x + Math.sin(cap) * 1.8, z: porte.z + Math.cos(cap) * 1.8 }, [{ x: porte.x, z: porte.z, portee: 2.8 }], cap); joueur.x = p.x; joueur.z = p.z; joueur.cap = cap; armerVerrou(joueur); } cam.set(0, 0, 0); message("Vous êtes ressorti."); return;      // (dehors : 2 m hors de la portee de la porte, dos a la porte)
    }
    if (portePres && joueur.mode === "pied") { ouvrirFiche(portePres); return; }
    if (activiteProche && joueur.mode === "pied" && !partie) { if (activiteProche.id.startsWith("plongee")) ouvrirPlongee(activiteProche); else if (C.circuits.some((c) => c.id === activiteProche.id)) ouvrirCourse(activiteProche); else ouvrirActivite(activiteProche); return; }
    monterDescendre();
  };

  // ---------- monter / descendre ----------
  function monterDescendre() {
    if (joueur.mode === "volant") {
      if (Math.abs(voiture.ph.u) > 3) { message("Ralentissez avant de descendre."); return; }
      const cote = voiture.ph.rot + Math.PI / 2; const x = voiture.ph.x + Math.sin(cote) * 2.2; const z = voiture.ph.z + Math.cos(cote) * 2.2;
      placerConducteur(false); joueur.mode = "pied"; joueur.x = monde.libre(x, z, 0.3) ? x : voiture.ph.x - Math.sin(voiture.ph.rot) * 3.4; joueur.z = monde.libre(x, z, 0.3) ? z : voiture.ph.z - Math.cos(voiture.ph.rot) * 3.4; joueur.cap = voiture.ph.rot;
      pieton.visible = true; if (joueur.boutonMonter) joueur.boutonMonter.textContent = "🚗 Monter";
    } else {
      if (Math.hypot(joueur.x - voiture.ph.x, joueur.z - voiture.ph.z) > 5) { message("Votre voiture est trop loin : approchez-vous (ou posez un repère dessus)."); return; }
      if (lien?.connecte() && !(louee > Date.now())) { veutMonter = true; lien.envoyer({ t: "monde-voiture" }); return; }
      joueur.mode = "volant"; pieton.visible = false; placerConducteur(true); if (joueur.boutonMonter) joueur.boutonMonter.textContent = "🚶 Descendre";
    }
  }
  if (joueur.boutonMonter) joueur.boutonMonter.textContent = "🚶 Descendre";

  // ---------- secrets trouves (gardes dans ce navigateur) ----------
  let trouves = new Set(); try { trouves = new Set(JSON.parse(lire(`monde.secrets.${C.id}`, "[]"))); } catch { trouves = new Set(); }
  const majSecrets = () => { elSecrets.textContent = `❔ Secrets : ${trouves.size} / ${monde.secrets.length}`; };
  for (const s of monde.secrets) if (trouves.has(s.id)) s.o.visible = false;
  majSecrets();

  // ---------- la boucle ----------
  let gazEssai = 0;                                              // (essais : l'accelerateur tenu a fond par le banc)
  let camLibre = null;                                          // (essais : une camera posee a la main, vue du ciel)
  let dernier = performance.now(); let t = 0; let lieuPrec = ""; let activiteProche = null;
  const cam = new Vector3(); const vise = new Vector3();
  const boucle = () => {
    const maintenant = performance.now(); const dt = Math.min(0.05, (maintenant - dernier) / 1000); dernier = maintenant; t += dt;
    const avant = a("KeyW", "KeyZ", "ArrowUp") ? 1 : 0; const arriere = a("KeyS", "ArrowDown") ? 1 : 0;
    const gauche = a("KeyA", "KeyQ", "ArrowLeft") ? 1 : 0; const droite = a("KeyD", "ArrowRight") ? 1 : 0;
    const ty = -tactile.y; const tx = tactile.x;
    if ((joueur.mode === "volant") !== (avatarPieton.groupe.parent === voiture.g)) placerConducteur(joueur.mode === "volant");
    if (joueur.mode === "volant") {
      const ph = voiture.ph; const gaz = Math.max(avant, ty > 0.15 ? ty : 0, gazEssai); const frein = Math.max(arriere, ty < -0.15 ? -ty : 0);
      ph.maj(dt, { gaz, frein, braquage: Math.max(-1, Math.min(1, droite - gauche + tx)), freinMain: a("Space") || tactile.frein }, monde.sol, monde.libre);
      const { roulis, tangage } = animerVehicule(voiture.g, ph, dt, { nuit, frein: frein && ph.u > 1 ? 1 : 0 });
      if (ph.enLAir) { voiture.g.position.set(ph.x, ph.y, ph.z); voiture.g.rotation.set(tangage, ph.rot, roulis); } else poserSurSol(voiture.g, ph.x, ph.z, ph.rot, roulis, tangage);
      joueur.x = ph.x; joueur.z = ph.z; joueur.y = ph.y; joueur.cap = ph.rot; joueur.vitesse = Math.abs(ph.u);
      joueur.endurance = Math.min(1, joueur.endurance + dt * 0.12); avatarPieton.animer?.(dt, t, 0);
    } else {
      // a pied : marcher (1,6 m/s), courir (5,5 m/s) tant qu'il reste de l'endurance ; essouffle, on ne court plus avant d'avoir recupere 30 %
      const dx = droite - gauche + tx; const dz = avant - arriere + ty; const force = Math.min(1, Math.hypot(dx, dz));
      const veutCourir = a("ShiftLeft", "ShiftRight") || tactile.courir;
      if (joueur.endurance <= 0.01) joueur.essouffle = true; if (joueur.essouffle && joueur.endurance > 0.3) joueur.essouffle = false;
      const court = veutCourir && force > 0.1 && !joueur.essouffle;
      const v = force * (court ? 5.5 : 1.7);
      joueur.endurance = Math.max(0, Math.min(1, joueur.endurance + dt * (court ? -0.075 : force > 0.1 ? 0.05 : 0.12)));
      if (force > 0.05) {
        const capCam = Math.atan2(joueur.x - camera.position.x, joueur.z - camera.position.z);
        const capVoulu = capCam + Math.atan2(dx, dz);
        let dc = capVoulu - joueur.cap; dc = Math.atan2(Math.sin(dc), Math.cos(dc)); joueur.cap += dc * Math.min(1, dt * 10);
        const nx2 = joueur.x + Math.sin(joueur.cap) * v * dt; const nz2 = joueur.z + Math.cos(joueur.cap) * v * dt;
        const lib = joueur.dedans ? (x, z) => { const L = joueur.dedans.int.limites; if (!(x > POCHE.x + L.x0 && x < POCHE.x + L.x1 && z > POCHE.z + L.z0 && z < POCHE.z + L.z1)) return false; for (const r of joueur.dedans.int.solides || []) if (x > POCHE.x + r.x0 - 0.3 && x < POCHE.x + r.x1 + 0.3 && z > POCHE.z + r.z0 - 0.3 && z < POCHE.z + r.z1 + 0.3) return false; return true; } : (x, z) => monde.libre(x, z, 0.3);
        if (lib(nx2, nz2)) { joueur.x = nx2; joueur.z = nz2; } else if (lib(nx2, joueur.z)) joueur.x = nx2; else if (lib(joueur.x, nz2)) joueur.z = nz2;
        joueur.pas += v * dt * 2.2;
      }
      joueur.vitesse = force > 0.05 ? v : 0; joueur.y = joueur.dedans ? POCHE.y : monde.sol(joueur.x, joueur.z).y;
      pieton.position.set(joueur.x, joueur.y, joueur.z); pieton.rotation.y = joueur.cap;
      avatarPieton.animer?.(dt, t, joueur.vitesse);
      voiture.ph.maj(dt, { gaz: 0, frein: 1, braquage: 0, freinMain: true }, monde.sol, monde.libre);
      poserSurSol(voiture.g, voiture.ph.x, voiture.ph.z, voiture.ph.rot);
    }
    // la camera : derriere le joueur, un peu au-dessus ; la souris (ou le doigt) la fait tourner, la molette l'eloigne
    const auVolant = joueur.mode === "volant";
    if (camLibre) { camera.position.set(...camLibre.pos); camera.lookAt(...camLibre.vise); }
    else {
    const dedans = joueur.dedans; const dist = dedans ? 3.4 : (auVolant ? 9 + Math.min(4, joueur.vitesse * 0.12) : 4.6) * recul; const hautCam = dedans ? 2.0 : (auVolant ? 3.4 : 2.1) * recul;
    const capC = joueur.cap + orbite;
    vise.set(joueur.x - Math.sin(capC) * dist, joueur.y + hautCam, joueur.z - Math.cos(capC) * dist);
    if (dedans) { const L = dedans.int.limites; vise.x = Math.max(POCHE.x + L.x0 + 0.3, Math.min(POCHE.x + L.x1 - 0.3, vise.x)); vise.z = Math.max(POCHE.z + L.z0 + 0.3, Math.min(POCHE.z + L.z1 - 0.3, vise.z)); vise.y = Math.min(vise.y, SALLE.h - 0.4); }
    else { const solCam = monde.hauteur(vise.x, vise.z) + 1; if (vise.y < solCam) vise.y = solCam; }
    cam.lerp(vise, cam.lengthSq() ? Math.min(1, dt * 6) : 1); camera.position.copy(cam);
    camera.lookAt(joueur.x, joueur.y + (auVolant ? 1.4 : 1.4), joueur.z);
    orbite *= glisse == null ? Math.max(0, 1 - dt * 0.8) : 1;
    }
    ciel.position.copy(camera.position);
    if (qualite === "haute") { soleil.target.position.set(joueur.x, joueur.y, joueur.z); soleil.position.copy(soleil.target.position).addScaledVector(versSoleil, 250); }
    else { soleil.position.copy(versSoleil).multiplyScalar(300); }
    monde.maj(dt, t, camera); faune.maj(dt, camera, joueur);
    circuler(dt); marcher(dt, t); majCourse();
    if (lien) { lien.maj(dt, t); if (!joueur.dedans) lien.position(joueur.x, joueur.z, joueur.cap, joueur.mode === "volant" ? 28 : 0, performance.now()); if (louee && louee < Date.now()) { louee = 0; if (joueur.mode === "volant") monterDescendre(); message("Votre location de woro-woro est terminée."); } }

    // le GPS
    if (repere) {
      recalcule += dt; if (recalcule > 2.5) { route = chemin(joueur.x, joueur.z, repere.x, repere.z); recalcule = 0; }
      const d = Math.hypot(repere.x - joueur.x, repere.z - joueur.z);
      let cible = route?.[route.length - 1] || [repere.x, repere.z];
      if (route) for (const p of route) if (Math.hypot(p[0] - joueur.x, p[1] - joueur.z) > 35) { cible = p; break; }
      fleche.visible = true; fleche.position.set(joueur.x, joueur.y + (auVolant ? 3.2 : 2.5), joueur.z); fleche.lookAt(cible[0], joueur.y + (auVolant ? 3.2 : 2.5), cible[1]);
      elGps.textContent = `📍 ${repere.nom || "Repère"} · ${d > 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`}`;
      if (d < 25) { message(`✅ Vous êtes arrivé : ${repere.nom || "destination"}.`); repere = null; route = null; fleche.visible = false; elGps.textContent = ""; }
    }
    // le lieu, la vitesse, l'endurance
    // la porte la plus proche (a pied, dehors) ou la sortie (dedans)
    {
      let pp = null; if (!joueur.dedans && joueur.mode === "pied") { let best = 2.8; for (const q of monde.proches(joueur.x, joueur.z)) { const d = Math.hypot(q.x - joueur.x, q.z - joueur.z); if (d < best) { best = d; pp = q; } } }
      portePres = pp;
      const surSortie = joueur.dedans && Math.hypot(joueur.x - (POCHE.x + joueur.dedans.int.sortie.x), joueur.z - (POCHE.z + joueur.dedans.int.sortie.z)) < 2.4;
      const actPres = !pp && !surSortie && !joueur.dedans && joueur.mode === "pied" && activiteProche && !partie ? activiteProche : null;
      { // un joueur tout proche (un policier peut l'arreter : le serveur decide) ; une voiture de la circulation a portee de main (la voler)
        const en = lien?.connecte() && !joueur.dedans && joueur.mode === "pied";
        cibleArret = en ? lien.joueursProches?.(joueur.x, joueur.z, 8)[0] || null : null; elArreter.hidden = !cibleArret; if (cibleArret) elArreter.textContent = `👮 Arrêter ${cibleArret.nom}`;
        voitureProche = en && !(louee > Date.now()) ? trafic.find((c) => !(c.vole > performance.now()) && c.g.visible && Math.hypot(c.g.position.x - joueur.x, c.g.position.z - joueur.z) < 4.5) || null : null; elVoler.hidden = !voitureProche;
      }
      { const tb = joueur.dedans?.porte.lieu.type; const ok = tb && TYPES_BOUTIQUE.includes(tb) && lien?.connecte(); elCaisse.hidden = !ok; if (ok) elCaisse.textContent = { restaurant: "🍽️ Menu", maquis: "🍻 Comptoir", supermarche: "🛒 Rayons", marche: "🧺 Étals", concession: "🚗 Catalogue", hopital: "🏥 Soins", animalerie: "🐾 Adopter" }[tb]; }
      elPorte.hidden = !(pp || surSortie || actPres); if (pp?.lieu.type === "portail-ancien") elPorte.textContent = `🏛️ ${pp.lieu.nom}`; else if (actPres) elPorte.textContent = `${GENRES[genreDe(actPres.id)].emoji} ${actPres.nom}`; else if (pp) elPorte.textContent = `🚪 ${pp.lot?.prop?.cat === "ville" || !pp.lot ? "Entrer" : "Bien"} : ${pp.lot?.prop?.nom || pp.lieu.nom}`; else if (surSortie) elPorte.textContent = "🚪 Sortir";
    }
    const lieu = joueur.dedans ? joueur.dedans.porte.lieu.nom : monde.lieuDe(joueur.x, joueur.z).nom; if (lieu !== lieuPrec) { lieuPrec = lieu; elLieu.textContent = lieu; }
    elVitesse.textContent = auVolant ? `${Math.round(joueur.vitesse * 3.6)} km/h` : joueur.vitesse > 3 ? "🏃 Course" : joueur.vitesse > 0 ? "🚶 Marche" : "";
    elEndurance.classList.toggle("visible", !auVolant || joueur.endurance < 0.99); elJauge.style.width = `${Math.round(joueur.endurance * 100)}%`; elEndurance.classList.toggle("vide", joueur.essouffle);
    // les activites et les secrets proches
    let proche = null; for (const { a: ac } of monde.reperes) if (Math.hypot(ac.x - joueur.x, ac.z - joueur.z) < 9) proche = ac;
    if (proche !== activiteProche) { activiteProche = proche; if (proche) message(`${proche.emoji} ${proche.nom} — à pied, appuyez sur E pour jouer.`, 4500); }
    for (const s of monde.secrets) if (!trouves.has(s.id) && Math.hypot(s.x - joueur.x, s.z - joueur.z) < 4.5) { trouves.add(s.id); s.o.visible = false; ecrire(`monde.secrets.${C.id}`, JSON.stringify([...trouves])); majSecrets(); message(`🎉 Secret trouvé : ${s.nom} !`, 5000); }
    // la mini-carte (nord en haut), le joueur au centre
    {
      const g = mini.getContext("2d"); const k = 1.6; const R = mini.width / 2;
      g.save(); g.clearRect(0, 0, mini.width, mini.height); g.beginPath(); g.arc(R, R, R - 2, 0, 7); g.clip();
      g.fillStyle = "#222"; g.fillRect(0, 0, mini.width, mini.height);
      if (!joueur.dedans) g.drawImage(fond, joueur.x * ECH - R / k, joueur.z * ECH - R / k, (2 * R) / k, (2 * R) / k, 0, 0, mini.width, mini.height);
      const vers = (x, z) => [R + (x - joueur.x) * ECH * k, R + (z - joueur.z) * ECH * k];
      if (route) { g.strokeStyle = "#B44BFF"; g.lineWidth = 4; g.beginPath(); route.forEach(([x, z], i) => { const [px, pz] = vers(x, z); i ? g.lineTo(px, pz) : g.moveTo(px, pz); }); g.stroke(); }
      if (repere) { const [px, pz] = vers(repere.x, repere.z); g.font = "18px sans-serif"; g.textAlign = "center"; g.fillText("📍", Math.max(10, Math.min(190, px)), Math.max(16, Math.min(196, pz))); }
      if (!auVolant) { const [px, pz] = vers(voiture.ph.x, voiture.ph.z); g.font = "14px sans-serif"; g.fillText("🚗", px, pz + 5); }
      g.translate(R, R); g.rotate(-joueur.cap + Math.PI); g.fillStyle = "#FFFFFF"; g.strokeStyle = "#000"; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    if (composition) composition.rendre(); else renderer.render(scene, camera);
    requestAnimationFrame(boucle);
  };
  addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); composition?.taille(innerWidth, innerHeight, renderer.getPixelRatio()); });
  if (composition) composition.taille(innerWidth, innerHeight, renderer.getPixelRatio());
  ecranCharge.remove();
  message(`Bienvenue en ${C.nom} ! ${C.villes.map((v) => v.nom).join(" et ")} sont sur la même carte : touchez la mini-carte pour poser un repère.`, 7000);
  // pour les essais (bancs, captures) : l'etat est lisible, rien de secret
  window.__monde = {
    C, monde, voiture, joueur, camera, renderer, pret: true,
    teleporter(x, z, cap = 0) { if (joueur.mode === "volant") { Object.assign(voiture.ph, { x, z, rot: cap, u: 0, v: 0, w: 0 }); voiture.ph.y = monde.sol(x, z).y; } joueur.x = x; joueur.z = z; joueur.cap = cap; cam.set(0, 0, 0); },
    lien: () => lien, louee: () => louee, fermerFiche() { document.querySelector(".monde-carte")?.remove(); refFiche = null; }, serv: () => serv, argent: () => argentEnLigne, entreprises: () => mesEnt, moiId: () => lien?.reseau && null,
    entrerLieu(type) { const q = monde.portes.find((x) => x.lieu.type === type); if (!q) return false; joueur.mode = "pied"; pieton.visible = true; joueur.x = q.x; joueur.z = q.z; joueur.cap = q.cap + Math.PI; entrerDans(q); return q.lieu.nom; },
    fiche(type, rang = 0) { const q = monde.portes.filter((x) => x.lieu.type === type)[rang]; if (!q) return false; joueur.mode = "pied"; pieton.visible = true; joueur.x = q.x; joueur.z = q.z; joueur.cap = q.cap + Math.PI; ouvrirFiche(q); return q.lieu.nom; }, etat() { return etat; },
    // (essais) lance la voiture a la vitesse u (m/s) depuis (x, z) dans la direction rot ; renvoie sa position ; la circulation visible
    interieur() { const i = joueur.dedans?.int; return i ? { spawn: i.spawn, sortie: i.sortie, limites: i.limites, solides: i.solides, poche: POCHE } : null; },
    // (essais) fait tourner la physique de la voiture et la circulation sans dessiner, au pas de 20 ms (un rendu logiciel est trop lent pour un essai de choc)
    simuler(sec, gaz = 1) { for (let t = 0; t < sec; t += 0.02) { voiture.ph.maj(0.02, { gaz, frein: 0, braquage: 0, freinMain: false }, monde.sol, monde.libre); joueur.x = voiture.ph.x; joueur.z = voiture.ph.z; circuler(0.02); } return { x: voiture.ph.x, z: voiture.ph.z, u: voiture.ph.u }; },
    gaz(v) { gazEssai = v; }, elancer(x, z, rot, u) { if (joueur.mode !== "volant") monterDescendre(); Object.assign(voiture.ph, { x, z, rot, u, v: 0, w: 0 }); voiture.ph.y = monde.sol(x, z).y; joueur.x = x; joueur.z = z; return true; }, voiturePos() { return { x: voiture.ph.x, z: voiture.ph.z, u: voiture.ph.u }; },
    // (essais) de combien chaque pneu de chaque voiture visible s'enfonce sous le sol (m ; negatif : il touche ou flotte)
    // (essais) mon avatar : visible ? habille de MA tenue ? (jamais un autre personnage a l'ecran)
    moiAvatar() { let vis = true; for (let o = avatarPieton.groupe; o; o = o.parent) if (!o.visible) vis = false; return { visible: vis, habille, assis: avatarPieton.groupe.parent === voiture.g, id: avatarPieton.groupe.uuid }; },
    roues() { const l = []; const bx = new Box3(); const v = new Vector3(); for (const [ig, g] of [voiture.g, ...trafic.map((c) => c.g)].entries()) { if (!g.visible) continue; g.updateMatrixWorld(true); for (const r of g.userData.roues || []) { bx.setFromObject(r, true); bx.getCenter(v); l.push({ ig, mod: g.userData.type || g.name, x: v.x, z: v.z, sx: g.position.x, sz: g.position.z, rx: g.rotation.x, rz: g.rotation.z, enfonce: monde.sol(v.x, v.z).y - bx.min.y }); } } return l; },
    trafic() { return trafic.map((c) => ({ x: c.g.position.x, z: c.g.position.z, rot: c.g.rotation.y, v: c.g.visible, pause: c.pause > 0 })); },
    faune, crime() { return derniereCrime; }, histCrime() { return histCrime; }, __resetCrime() { derniereCrime = null; histCrime.length = 0; }, etatCrime() { return etatCrime; }, course() { return derniereCourse; }, courseLocale() { return course && { vus: course.vus, n: course.portes.length, portes: course.portes }; }, plongee() { return dernierePlongee; }, __resetPlongee() { dernierePlongee = null; }, boutique() { return menuBoutique; }, __resetBoutique() { menuBoutique = null; }, ouvrirBoutique() { ouvrirBoutique(); }, activite() { return derniereActivite; }, __reset() { derniereActivite = null; }, partieOuverte() { return Boolean(partie); }, ouvrirActivite(id) { const a = C.activites.find((x) => x.id === id); if (a) ouvrirActivite(a); },
    sortirLieu() { if (joueur.dedans) { const { int } = joueur.dedans; joueur.x = POCHE.x + int.sortie.x; joueur.z = POCHE.z + int.sortie.z; actionPorte(); } },
    heure(h) { heure = h; regleHeure(); }, poserRepere, monterDescendre, orbite(v) { orbite = v; }, recul(v) { recul = v; }, cameraLibre(pos, vise) { camLibre = pos ? { pos, vise } : null; },
    poserAnimal(nom, x, z, hauteur = 1, cap = 0, y = null) { const a = instanceAnimal(nom, { hauteur }); a.groupe.position.set(x, y ?? monde.hauteur(x, z), z); a.groupe.rotation.y = cap; scene.add(a.groupe); return a.pret.then(() => true); },
  };
  requestAnimationFrame(boucle);
  void Fog; void MeshStandardMaterial;
}
