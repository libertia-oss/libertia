// La pluie sur les routes : la chaussee mouillee d'une ville humide (Mizukaze en mousson, Soléra sous l'orage), a bas prix.
//
// Rien n'est une vraie reflexion (pas de seconde camera, pas de miroir) : tout est calcule dans la matiere des routes.
//  - la chaussee fonce, devient lisse (le ciel s'y reflete par la carte d'environnement de graphisme.js) et se couvre de
//    FLAQUES (un bruit sur le sol : elles grandissent pendant l'averse) ; en qualite haute, des ronds d'eau y courent ;
//  - les neons, les lampadaires et les phares du joueur s'y REFLETENT la nuit : on garde les quelques sources les plus
//    proches de la camera et la matiere calcule, pour chaque point de route, la reflexion de la source (une trainee
//    verticale, comme sur une vraie route mouillee). Aucune texture, aucun rendu supplementaire ;
//  - des ECLABOUSSURES (anneaux sur le sol autour du joueur) : un seul objet dessine par le processeur graphique ;
//  - des GOUTTES sur l'ecran (au volant surtout, avec un essuie-glace) : un calque 2D leger, redessine 20 fois par seconde ;
//  - la pluie qui tombe s'assombrit la nuit (elle restait blanche en pleine nuit).
//
// Niveaux (comme le reste du jeu, voir rendu.js) : 0 = coupe (economie), 1 = normal (telephone, qualite moyenne),
// 2 = haut (ordinateur : plus de sources, ronds d'eau, plus de gouttes). ?routes=0|1|2 force un niveau (essais) ;
// ?pluie=0..1 force l'intensite de la pluie (essais). principal.js appelle baisser() quand l'appareil peine.
//
// Une ville humide declare dans son theme : humidite() (0..1) et, si elle a de la pluie qui tombe, meteo (creerMeteo).
import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from "three";
import { OX, OZ } from "../lib/jeux/ville.js";

// ---------------------------------------------------------------- les niveaux
const PARAMS = new URLSearchParams(location.search);
export function niveauPluieRoutes(moteur) {
  const force = PARAMS.get("routes");
  if (force !== null && /^[012]$/.test(force)) return Number(force);
  if (moteur.qualite === "economie") return 0;
  if (moteur.qualite === "moyenne" || moteur.telephone) return 1;
  return 2;
}
// ?pluie=0.8 : une averse fixe (essais, captures) ; sinon null = la meteo de la ville
export function pluieForcee() {
  const v = PARAMS.get("pluie");
  return v === null || v === "" ? null : Math.max(0, Math.min(1, Number(v) || 0));
}

// ---------------------------------------------------------------- le shader des routes
const FONCTIONS = `
uniform float uMouille; uniform float uTemps; uniform float uNb; uniform float uRides; uniform float uFlaques;
uniform vec3 uLumPos[RLUM_N]; uniform vec3 uLumCoul[RLUM_N]; uniform vec4 uLumDir[RLUM_N];
float rHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rBruit(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rHash(i), rHash(i + vec2(1.0, 0.0)), f.x), mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), f.x), f.y); }
// des ronds d'eau : une cellule de ~0,8 m toutes les ~1,1 s ; rend la pente de l'onde (x, z) du sol
vec2 rRides(vec2 p, float t){
  vec2 g = p * 1.25; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
  float h = rHash(id); float ph = fract(t * 0.85 + h);
  vec2 c = vec2(rHash(id + 3.1), rHash(id + 7.7)) * 0.4 - 0.2;
  vec2 v = f - c; float d = length(v); float r = ph * 0.46;
  float onde = sin((d - r) * 42.0) * exp(-pow((d - r) * 13.0, 2.0)) * (1.0 - ph);
  return v / max(d, 0.001) * onde;
}
`;

// dans main(), apres la rugosite et la normale, avant les lumieres : la matiere devient mouillee
const MOUILLER = `
  vec3 rReflet = vec3(0.0);
  if (uMouille > 0.002) {
    vec3 rPos = -vViewPosition;
    vec3 rMonde = cameraPosition + rPos * mat3(viewMatrix);
    vec3 rHautVue = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float rPlat = smoothstep(0.7, 0.92, dot(normal, rHautVue));
    // les flaques : un bruit a deux echelles, qui s'etend avec l'averse
    float rN = rBruit(rMonde.xz * 0.21) * 0.62 + rBruit(rMonde.xz * 0.77 + 7.3) * 0.38;
    float rSeuil = mix(0.78, 0.5, uMouille);
    float rFlaque = smoothstep(rSeuil, rSeuil + 0.09, rN) * uFlaques * rPlat;
    float rMouille = uMouille * rPlat;
    diffuseColor.rgb *= 1.0 - 0.3 * rMouille - 0.22 * rFlaque;
    roughnessFactor = mix(roughnessFactor, mix(0.34, 0.05, rFlaque), rMouille);
    // les ronds d'eau secouent la normale (donc le reflet du ciel et des neons) dans les flaques et un peu sur la chaussee
    #ifdef RLUM_RIDES
    if (uRides > 0.5) {
      vec2 rPente = rRides(rMonde.xz, uTemps) * (0.04 + 0.1 * rFlaque) * rMouille;
      normal = normalize(normal + mat3(viewMatrix) * vec3(rPente.x, 0.0, rPente.y));
    }
    #endif
    // les sources lumineuses qui se reflettent : neons, lampadaires, phares
    vec3 rV = normalize(vViewPosition);
    vec3 rR = reflect(-rV, normal);
    float rFresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(normal, rV), 0.0, 1.0), 4.0);
    float rLisse = 1.0 - roughnessFactor;
    float rSerre = mix(40.0, 900.0, rLisse * rLisse);
    float rForce = (0.25 * rMouille + 0.75 * rFlaque) * rFresnel * 12.0;
    for (int i = 0; i < RLUM_N; i++) {
      if (float(i) >= uNb) break;
      vec3 rD = uLumPos[i] - rPos;
      float rL = length(rD);
      vec3 rDn = rD / rL;
      float rC = max(dot(rR, rDn), 0.0);
      float rLobe = pow(rC, rSerre) + 0.6 * pow(rC, rSerre * 0.05);
      float rCone = uLumDir[i].w > 0.0 ? pow(max(dot(-rDn, uLumDir[i].xyz), 0.0), uLumDir[i].w) : 1.0;
      rReflet += uLumCoul[i] * (rLobe * rCone * rForce / (1.0 + rL * rL * 0.002));
    }
  }
`;

// Habille une matiere de chaussee. Les matieres de la ville portent deja un onBeforeCompile (voile du theme) : on s'y ajoute.
function mouiller(moteur, materiau, U, { nombre, rides, flaques }) {
  if (!materiau?.isMeshStandardMaterial || materiau.userData.pluieRoutes) return null;
  materiau.userData.pluieRoutes = true;
  const avant = materiau.onBeforeCompile;
  const cleAvant = materiau.customProgramCacheKey;
  materiau.onBeforeCompile = (shader, renderer) => {
    avant?.call(materiau, shader, renderer);
    Object.assign(shader.uniforms, {
      uMouille: U.mouille, uTemps: U.temps, uNb: U.nb, uRides: U.rides, uLumPos: U.pos, uLumCoul: U.coul, uLumDir: U.dir, uFlaques: { value: flaques },
    });
    const defs = `#define RLUM_N ${nombre}\n${rides ? "#define RLUM_RIDES\n" : ""}`;
    shader.fragmentShader = defs + shader.fragmentShader
      .replace("void main() {", `${FONCTIONS}\nvoid main() {`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${MOUILLER}`)
      .replace("#include <opaque_fragment>", "#ifdef RLUM_N\n  outgoingLight += min(rReflet, vec3(2.2));\n#endif\n#include <opaque_fragment>");
  };
  materiau.customProgramCacheKey = () => `${cleAvant ? cleAvant.call(materiau) : ""}-pluie${nombre}${rides ? "r" : ""}-${flaques}`;
  materiau.needsUpdate = true;
  // filet de securite : si la carte graphique refuse ce shader, on rend la matiere d'origine (la route ne doit jamais disparaitre)
  return {
    materiau,
    restaurer() { materiau.onBeforeCompile = avant || (() => {}); materiau.customProgramCacheKey = cleAvant || (() => ""); materiau.userData.pluieRoutes = false; materiau.needsUpdate = true; },
    refuse() { return moteur.renderer.properties.get(materiau)?.currentProgram?.diagnostics?.runnable === false; },
  };
}

// ---------------------------------------------------------------- la couleur d'un neon (moyenne des pixels vifs de son texte)
function couleurNeon(maillage) {
  try {
    const img = maillage.material?.map?.image;
    if (!img?.width) return [1.0, 0.35, 0.75];
    const c = document.createElement("canvas");
    c.width = 16; c.height = 8;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, 16, 8);
    const d = g.getImageData(0, 0, 16, 8).data;
    let r = 0, v = 0, b = 0, w = 0;
    for (let i = 0; i < d.length; i += 4) {
      const mx = Math.max(d[i], d[i + 1], d[i + 2]);
      const sat = mx - Math.min(d[i], d[i + 1], d[i + 2]);
      const p = (mx / 255) * (0.2 + sat / 255) ** 2;
      r += d[i] * p; v += d[i + 1] * p; b += d[i + 2] * p; w += p;
    }
    if (w < 1e-3) return [1, 0.9, 0.7];
    const m = Math.max(r, v, b) / w;
    return [r / w / m, v / w / m, b / w / m];
  } catch { return [1.0, 0.35, 0.75]; }
}

// ---------------------------------------------------------------- les eclaboussures : des anneaux sur le sol, un seul objet
function creerEclaboussures(scene, nombre) {
  const plan = new PlaneGeometry(1, 1);
  plan.rotateX(-Math.PI / 2);
  const geo = new InstancedBufferGeometry();
  geo.index = plan.index;
  geo.setAttribute("position", plan.getAttribute("position"));
  geo.setAttribute("uv", plan.getAttribute("uv"));
  const graines = new Float32Array(nombre * 4);
  let s = 4242;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < graines.length; i++) graines[i] = rnd();
  geo.setAttribute("aGraine", new InstancedBufferAttribute(graines, 4));
  geo.instanceCount = nombre;
  const uniforms = { uCam: { value: new Vector3() }, uT: { value: 0 }, uSol: { value: 0 }, uBoite: { value: 26 }, uIntensite: { value: 0 }, uClair: { value: 1 } };
  const materiau = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: `uniform vec3 uCam; uniform float uT; uniform float uSol; uniform float uBoite; uniform float uIntensite;
      attribute vec4 aGraine; varying vec2 vUv; varying float vA;
      void main(){
        float per = 0.5 + aGraine.z * 0.55;
        float cyc = floor(uT / per + aGraine.w);
        float ph = fract(uT / per + aGraine.w);
        vec2 r = fract(aGraine.xy + vec2(fract(cyc * 0.6180339), fract(cyc * 0.3819660)));
        vec2 xz = uBoite * (r + floor(uCam.xz / uBoite - r + 0.5));
        float d = length(xz - uCam.xz) / (uBoite * 0.5);
        float taille = (0.12 + ph * 0.5) * (0.7 + 0.7 * aGraine.z);
        vA = pow(1.0 - ph, 1.6) * (fract(aGraine.w * 7.31 + aGraine.z * 3.7) < uIntensite ? 1.0 : 0.0) * (1.0 - smoothstep(0.55, 1.0, d));
        vUv = uv;
        vec3 w = vec3(xz.x + position.x * taille * 2.0, uSol + 0.03, xz.y + position.z * taille * 2.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `uniform float uClair; varying vec2 vUv; varying float vA;
      void main(){
        float d = length(vUv - 0.5) * 2.0;
        float anneau = smoothstep(0.62, 0.84, d) * (1.0 - smoothstep(0.84, 1.0, d));
        float coeur = (1.0 - smoothstep(0.0, 0.22, d)) * 0.5;
        float a = (anneau + coeur) * vA * 0.28;
        if (a < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(0.34, 0.4, 0.5), vec3(0.85, 0.92, 1.0), uClair), a);
      }`,
  });
  const objet = new Mesh(geo, materiau);
  objet.frustumCulled = false;
  objet.renderOrder = 19;
  objet.visible = false;
  objet.userData.sansGraphisme = true;
  scene.add(objet);
  return {
    objet,
    maj(t, camera, solY, intensite, clair) {
      uniforms.uT.value = t % 3600;
      uniforms.uCam.value.copy(camera.position);
      uniforms.uSol.value = solY;
      uniforms.uIntensite.value = intensite;
      uniforms.uClair.value = clair;
      objet.visible = intensite > 0.02 && solY < 4;
    },
    liberer() { scene.remove(objet); geo.dispose(); materiau.dispose(); },
  };
}

// ---------------------------------------------------------------- les gouttes sur l'ecran (calque 2D)
function creerGouttesEcran(conteneur) {
  const toile = document.createElement("canvas");
  toile.setAttribute("aria-hidden", "true");
  Object.assign(toile.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none", display: "none" });
  conteneur.append(toile);
  const g = toile.getContext("2d");
  // le dessin d'une goutte, fait une fois : un bord sombre en bas, un reflet en haut, un centre un peu plus clair
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const s = sprite.getContext("2d");
  const fond = s.createRadialGradient(32, 38, 2, 32, 32, 30);
  fond.addColorStop(0, "rgba(190,215,240,0.30)");
  fond.addColorStop(0.7, "rgba(140,170,200,0.20)");
  fond.addColorStop(1, "rgba(20,30,45,0.55)");
  s.fillStyle = fond;
  s.beginPath(); s.ellipse(32, 33, 22, 28, 0, 0, Math.PI * 2); s.fill();
  s.fillStyle = "rgba(255,255,255,0.75)";
  s.beginPath(); s.ellipse(25, 20, 6, 4, -0.5, 0, Math.PI * 2); s.fill();
  const gouttes = [];
  let actif = false;
  let derniere = 0;
  let dernierEssuie = -99;
  let l = 0, h = 0;
  const regler = () => {
    const w = Math.max(160, Math.round(innerWidth / 2));
    const hh = Math.max(90, Math.round(innerHeight / 2));
    if (w !== l || hh !== h) { l = toile.width = w; h = toile.height = hh; }
  };
  return {
    // densite 0..1 ; max : nombre de gouttes a densite 1 ; essuie : un essuie-glace passe de temps en temps
    maj(t, dt, densite, max, essuie) {
      const voulu = Math.round(max * densite);
      if (voulu <= 0 && !gouttes.length) {
        if (actif) { toile.style.display = "none"; actif = false; }
        return;
      }
      if (t - derniere < 0.05) return;           // 20 images par seconde suffisent pour des gouttes
      const pas = Math.min(0.2, t - derniere);
      derniere = t;
      if (!actif) { toile.style.display = "block"; actif = true; }
      regler();
      // l'essuie-glace : une bande qui balaie l'ecran de gauche a droite en 0,9 s, toutes les ~6 s
      if (essuie && t - dernierEssuie > 6) dernierEssuie = t;
      const balayage = essuie ? (t - dernierEssuie) / 0.9 : 2;
      const bande = balayage >= 0 && balayage <= 1 ? balayage * l : -1;
      while (gouttes.length < voulu) {
        const r = 2.5 + Math.random() ** 2 * 7;
        gouttes.push({ x: Math.random() * l, y: Math.random() * h, r, age: 0, vie: 4 + Math.random() * 9, glisse: r > 7 && Math.random() < 0.5 ? 10 + Math.random() * 30 : 0, a: 0 });
      }
      g.clearRect(0, 0, l, h);
      for (let i = gouttes.length - 1; i >= 0; i--) {
        const d = gouttes[i];
        d.age += pas;
        if (bande >= 0 && Math.abs(d.x - bande) < 22) d.vie = Math.min(d.vie, d.age + 0.15);
        const sortante = d.age > d.vie || gouttes.length > voulu + 2;
        d.a = sortante ? Math.max(0, d.a - pas * 2.5) : Math.min(1, d.a + pas * 3);
        if (sortante && d.a <= 0) { gouttes.splice(i, 1); continue; }
        if (d.glisse) { d.y += d.glisse * pas; d.glisse *= 0.99; if (d.y > h + 10) d.vie = 0; }
        g.globalAlpha = d.a * (0.55 + 0.45 * densite);
        g.drawImage(sprite, d.x - d.r, d.y - d.r * 1.25, d.r * 2, d.r * 2.5);
      }
      g.globalAlpha = 1;
    },
    arreter() { gouttes.length = 0; toile.style.display = "none"; actif = false; },
    liberer() { toile.remove(); },
  };
}

// ---------------------------------------------------------------- l'installation, une fois par ville humide
// ville : ce que renvoie construireVille ; theme : ce que renvoie profil.appliquer (humidite(), meteo)
export function installerPluieRoutes(moteur, ville, theme) {
  let niveau = niveauPluieRoutes(moteur);
  if (niveau === 0 || typeof theme?.humidite !== "function") return null;
  const NB = niveau === 2 ? 8 : 4;
  let cap = NB;                    // le nombre de sources gardees (baisse si l'appareil peine)
  const U = {
    mouille: { value: 0 }, temps: { value: 0 }, nb: { value: NB }, rides: { value: niveau === 2 ? 1 : 0 },
    pos: { value: Array.from({ length: NB }, () => new Vector3()) },
    coul: { value: Array.from({ length: NB }, () => new Vector3()) },
    dir: { value: Array.from({ length: NB }, () => new Vector4()) },
  };
  const M = ville.materiaux || {};
  const options = { nombre: NB, rides: niveau === 2 };
  const habillees = [mouiller(moteur, M.asphalte, U, { ...options, flaques: 1 }), mouiller(moteur, M.trottoir, U, { ...options, flaques: 0.35 })].filter(Boolean);
  if (!habillees.length) return null;
  let imagesVerifiees = 0;

  // les sources lumineuses du decor (position MONDE) : enseignes au neon et lampadaires
  const sources = [];
  for (const n of ville.neons || []) {
    n.updateWorldMatrix(true, false);
    if (!n.geometry.boundingSphere) n.geometry.computeBoundingSphere();
    sources.push({ p: n.geometry.boundingSphere.center.clone().applyMatrix4(n.matrixWorld), c: couleurNeon(n), k: 2.2 });
  }
  for (const l of ville.lampadaires || []) {
    sources.push({ p: new Vector3(l.x + Math.sin(l.rot) * 1.15 + OX, 5.9, l.z + Math.cos(l.rot) * 1.15 + OZ), c: [1.0, 0.82, 0.5], k: 1.5 });
  }
  const tete = { p: new Vector3(), c: [1, 0.95, 0.8], k: 2.6, dir: new Vector3() };
  const proches = [];
  let dernierTri = -9;
  const v = new Vector3();
  const dirMonde = new Vector3();

  const forcee = pluieForcee();
  let mouille = 0;                 // 0..1 : monte vite sous la pluie, seche lentement
  let pluie = 0;                   // l'intensite de l'averse en cours
  let nuit = 0;
  let sol = 0;
  const eclab = creerEclaboussures(moteur.scene, niveau === 2 ? 360 : 160);
  const conteneur = document.querySelector("#scene");
  const gouttes = conteneur ? creerGouttesEcran(conteneur) : null;

  const api = {
    get niveau() { return niveau; },
    get mouille() { return mouille; },
    // chaque image (appele par vieville.js) : l'etat de la pluie, les eclaboussures, les gouttes d'ecran, la pluie qui tombe
    maj(dt, t, vv) {
      if (niveau === 0) return;
      pluie = forcee ?? theme.humidite();
      const cible = Math.min(1, pluie * 1.4);
      mouille += (cible - mouille) * Math.min(1, dt * (cible > mouille ? 0.6 : 0.025));
      if (forcee !== null) mouille = cible;               // ?pluie= : tout de suite mouille
      U.mouille.value = vv.enVille ? mouille : 0;
      U.temps.value = t % 3600;
      nuit = 1 - (vv.jour ?? 1);
      sol = moteur.controles?.pos?.y ?? 0;
      const cam = moteur.camera;
      const visible = vv.enVille ? pluie : 0;
      eclab.maj(t, cam, sol, visible, 1 - 0.65 * nuit);
      // la pluie qui tombe : sombre la nuit (elle restait blanche), un peu plus visible quand l'averse est forte
      theme.meteo?.teinter?.(0.3 + 0.7 * (1 - nuit), 0.5 + 0.12 * nuit);
      // les gouttes d'ecran : denses au volant en vue habitacle ou capot, rares a pied
      if (gouttes) {
        const volant = Boolean(vv.volant) && vv.vueVoiture >= 3;
        const rue = vv.enVille ? pluie : 0;
        const dens = volant ? rue : niveau === 2 && rue > 0.45 ? (rue - 0.45) * 0.6 : 0;
        gouttes.maj(t, dt, dens, volant ? (niveau === 2 ? 46 : 22) : 10, volant);
      }
    },
    // juste avant le dessin (appele par graphisme.js) : les sources les plus proches, dans le repere de la camera
    avantRendu(vv) {
      if (U.mouille.value < 0.002) return;
      const cam = moteur.camera;
      const t = U.temps.value;
      if (niveau === 0) return;
      // les premieres images : le shader a-t-il ete accepte ? sinon on revient a la route d'origine
      if (imagesVerifiees < 240) {
        imagesVerifiees++;
        if (habillees.some((h) => h.refuse())) { console.warn("pluie sur les routes : shader refuse, desactivee"); for (const h of habillees) h.restaurer(); this.baisser(true); niveau = 0; return; }
      }
      if (Math.abs(t - dernierTri) > 0.3) {
        dernierTri = t;
        proches.length = 0;
        const cx = cam.position.x, cz = cam.position.z;
        for (const s of sources) {
          const d = (s.p.x - cx) ** 2 + (s.p.z - cz) ** 2;
          if (d < 55 * 55) { s.d = d; proches.push(s); }
        }
        proches.sort((a, b) => a.d - b.d);
        if (proches.length > cap) proches.length = cap;
      }
      cam.updateMatrixWorld();
      const liste = proches.slice();
      // les phares du joueur au volant, la nuit
      if (vv.volant?.groupe && nuit > 0.25) {
        const gp = vv.volant.groupe;
        gp.getWorldPosition(tete.p);
        gp.getWorldDirection(dirMonde);
        tete.p.addScaledVector(dirMonde, 2.4).y += 0.7;
        tete.dir.copy(dirMonde);
        liste.unshift(tete);
        if (liste.length > cap) liste.length = cap;
      }
      U.nb.value = liste.length;
      for (let i = 0; i < liste.length; i++) {
        const s = liste[i];
        v.copy(s.p).applyMatrix4(cam.matrixWorldInverse);
        U.pos.value[i].copy(v);
        const e = s.k * Math.min(1, Math.max(0, (nuit - 0.25) / 0.5)) * 1.6;
        U.coul.value[i].set(s.c[0] * e, s.c[1] * e, s.c[2] * e);
        const dr = U.dir.value[i];
        if (s.dir) { v.copy(s.dir).transformDirection(cam.matrixWorldInverse); dr.set(v.x, v.y, v.z, 3); } else dr.set(0, 0, 0, 0);
      }
    },
    // l'appareil peine : haut -> normal -> coupe. Rend vrai si quelque chose a ete retire (sans pluie, rien a gagner : faux).
    baisser(force) {
      if (!force && (mouille < 0.05 || niveau === 0)) return false;
      if (niveau === 2 && !force) { niveau = 1; cap = 4; U.nb.value = Math.min(U.nb.value, 4); U.rides.value = 0; return true; }
      niveau = 0;
      U.mouille.value = 0;
      eclab.objet.visible = false;
      gouttes?.arreter();
      return true;
    },
    liberer() { eclab.liberer(); gouttes?.liberer(); },
  };
  return api;
}
