// Givrelac, la ville de neige : -8 °C, flocons toute la journee, un sol qui blanchit au fil des chutes, des lacs geles ou l'on
// marche (et patine), des sapins, des facades de bois et de pierre, des voitures qui glissent un peu. Tout est invente.
import { AdditiveBlending, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, ShaderMaterial, SRGBColorSpace } from "three";
import { boule, boite, cone, creerMeteo, fusion, tronc, voiler } from "./commun.js";
import { COLLINE, marcheChalets, meshQuartiers, patinoire, quartierChalets, stationSki } from "./neige-quartiers.js";
import { musiqueDesLieux } from "../quartiers.js";
import { OX, OZ } from "../../lib/jeux/ville.js";
import { construire as lieuxExclusifs, fete as feteGivrelac } from "./neige-lieux.js";

const BLANC = [0.94, 0.965, 1.0];
// la couverture de neige (0,5 a 1) et l'intensite des chutes (0,45 a 1) suivent l'horloge reelle : tous les joueurs voient la meme meteo
const CYCLE_MS = 40 * 60000;
const phase = (maintenant = Date.now()) => (maintenant % CYCLE_MS) / CYCLE_MS;
export const couverture = (maintenant) => 0.5 + 0.5 * (0.5 - 0.5 * Math.cos(phase(maintenant) * Math.PI * 2));
export const intensite = (maintenant) => 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(phase(maintenant) * Math.PI * 4 + 1));

// ---------------------------------------------------------------- la flore
function sapin(graine, grand) {
  const t = grand ? 1.25 : 1;
  const etages = 4 + (graine % 2);
  const l = [tronc(0.16 * t, 0.24 * t, 1.4 * t, 6, "#5B4030")];
  for (let i = 0; i < etages; i++) {
    const r = (2.1 - i * 0.38) * t;
    const y = (1.0 + i * 1.05) * t;
    l.push(cone(r, 1.9 * t, 7, (x, yy) => (yy > y + 1.1 * t ? "#E9F1F6" : yy > y + 0.55 * t ? "#3E6B52" : "#2F5A45"), 0, y));
  }
  l.push(cone(0.45 * t, 1.1 * t, 7, "#F4F8FB", 0, (1.0 + etages * 1.05) * t - 0.2));
  return fusion(l);
}
function bouleau(graine) {
  const l = [tronc(0.1, 0.17, 4.2, 6, "#E8E4DC"), tronc(0.05, 0.08, 1.6, 5, "#D8D2C8", 0.35, 2.6, 0)];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.7 + graine;
    l.push(boule(0.8 + (i % 3) * 0.15, i % 2 ? "#E6EEF2" : "#CBD9DF", Math.cos(a) * 0.9, 4.2 + (i % 3) * 0.5, Math.sin(a) * 0.9));
  }
  return fusion(l);
}
function flore(det) {
  void det;
  return {
    especes: { sapin: [sapin(0, true), sapin(1, true)], petit: [sapin(0, false), sapin(1, false)], bouleau: [bouleau(1), bouleau(2)] },
    choix: (u, s) => (s >= 1.25 ? "sapin" : u < 0.5 ? "sapin" : u < 0.8 ? "bouleau" : "petit"),
    palmiers: [sapin(1, false), sapin(0, false)],            // la promenade du quai : de petits sapins a la place des palmiers
    bananiers: null,
  };
}

// ---------------------------------------------------------------- la glace du lac
function textureGlace() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const f = g.createLinearGradient(0, 0, 256, 256);
  f.addColorStop(0, "#BFE4F4"); f.addColorStop(0.5, "#D6EEF8"); f.addColorStop(1, "#AEDBEE");
  g.fillStyle = f; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 1.2;
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {       // les fissures
    let x = r() * 256; let y = r() * 256;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 70; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(10, 90);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- l'aurore boreale : des rubans verts et violets qui ondulent dans le ciel, la nuit
function creerAurore(racine) {
  const materiau = new ShaderMaterial({
    uniforms: { uT: { value: 0 }, uA: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uT; uniform float uA; varying vec2 vUv;
      void main(){ float v = sin(vUv.x * 18.0 + uT * 0.35 + sin(vUv.x * 5.0 + uT * 0.2) * 2.0) * 0.5 + 0.5; float h = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
        vec3 c = mix(vec3(0.1, 1.0, 0.55), vec3(0.65, 0.3, 1.0), smoothstep(0.35, 0.95, vUv.y)); gl_FragColor = vec4(c * (0.35 + 0.65 * v) * h, 1.0) * uA; }`,
  });
  const rub = new Mesh(new PlaneGeometry(900, 160, 1, 1), materiau);
  rub.position.set(0, 190, -520);
  rub.renderOrder = 5;
  rub.frustumCulled = false;
  rub.userData.sansOmbre = true;
  rub.visible = false;
  racine.add(rub);
  return {
    maj(t, camera) { materiau.uniforms.uT.value = t; rub.position.x = camera.position.x - OX; rub.position.z = camera.position.z - OZ - 520; rub.position.y = 190; },
    regler(nuit) { materiau.uniforms.uA.value = Math.max(0, nuit - 0.3) * 1.2; rub.visible = nuit > 0.35; },
    liberer() { racine.remove(rub); rub.geometry.dispose(); materiau.dispose(); },
  };
}

// ---------------------------------------------------------------- le theme
export const theme = {
  // la circulation typique : Soléra des woro-woro et des gbakas, Givrelac des 4x4 et des camions, Mizukaze de petites voitures et de livreurs, Rocamar de pick-up et de sportives
  trafic: ["suv", "suv", "truck", "van", "sedan", "delivery", "suv", "truck"],
  gele: true,
  teintes: ["#B5523B", "#E3B778", "#BCD3E6", "#F1E6D0", "#8A97A6", "#6C8F7B", "#D9A441", "#F4F6F8", "#A8472F", "#C9B79C"],
  boutiques: [
    ["BOULANGERIE DU GIVRE", "#B45309"], ["PHARMACIE DU NORD", "#16A34A"], ["MAGASIN DE SKIS", "#2563EB"], ["LAINES & TRICOTS", "#BE185D"],
    ["CHOCOLAT CHAUD", "#7C2D12"], ["FROMAGERIE DES ALPAGES", "#CA8A04"], ["SAUNA DU COIN", "#0F766E"], ["CYBER CAFÉ BLIZZARD", "#0EA5E9"],
    ["BOTTES & MOUFLES", "#6D28D9"], ["LIBRAIRIE AU COIN DU FEU", "#4F46E5"], ["POISSONS FUMÉS", "#0891B2"], ["QUINCAILLERIE POLAIRE", "#6B7280"],
    ["SALON DE THÉ AURORE", "#DB2777"], ["RÉPARATION TÉLÉPHONES", "#DC2626"], ["BOIS DE CHAUFFAGE", "#92400E"], ["PÂTISSERIE FLOCON", "#E11D48"],
    ["COIFFURE BONNET ROUGE", "#9333EA"], ["TRAÎNEAUX & LUGES", "#15803D"], ["ÉPICERIE DU LAC", "#1D4ED8"], ["FOURRURES SYNTHÉTIQUES", "#334155"],
  ],
  enseignes: {
    "GARE ROUTIÈRE DE SOLÉRA": "GARE DES TRAÎNEAUX · GIVRELAC", "ESPACE CASCADE": "TAVERNE DU FEU DE BOIS", "MAQUIS · RUE 12 · AMBIANCE": "FEU DE BOIS · BIÈRE CHAUDE · MUSIQUE",
    "GARBA CHEZ TANTIE AWA": "FONDUES CHEZ MAMAN INGRID", "MARCHÉ DE SOLÉRA": "MARCHÉ DES NEIGES", "SUPERMARCHÉ TREICH’PRIX": "ÉPICERIE BORÉALE",
    "LAGUNE MOTORS · CONCESSION": "HIVER MOTORS · CONCESSION", "STATION · CARBURANT": "STATION · COL DU NORD", "MAIRIE DE SOLÉRA · BANQUE": "MAIRIE DE GIVRELAC · BANQUE",
    "PALAIS DES SPORTS": "PATINOIRE · PALAIS DES SPORTS", "PISCINE D’ÉTAT": "BAINS CHAUDS DU GEYSER", "PALAIS DE LA CULTURE": "THÉÂTRE DE L’AURORE",
    "CHU DE SOLÉRA": "HÔPITAL DE GIVRELAC", "Institut Horizon": "Institut du Nord", "ÉCOLE SUPÉRIEURE AFRICAINE DES TIC": "ÉCOLE SUPÉRIEURE DES TECHNOLOGIES DU NORD",
    "HIPPODROME · PISTE CYCLABLE": "PISTE DE TRAÎNEAUX", "GARE LAGUNAIRE": "QUAI DU LAC GELÉ", "COMMISSARIAT · POLICE": "COMMISSARIAT · POLICE",
    "MAISON D’ARRÊT · SOLÉRA": "MAISON D’ARRÊT · GIVRELAC", "PAILLOTE · LA PLAGE": "CHALET CHAUD · LE LAC", "BAIGNADE SURVEILLÉE ➜": "PATINOIRE LIBRE ➜",
    "TREICH’GAME · SALLE DE JEUX": "FLOCON · SALLE DE JEUX", "🛍️ PLATEAU MALL · BOUTIQUES DES ENTREPRENEURS": "🛍️ GALERIE DES LUMIÈRES · BOUTIQUES DES ENTREPRENEURS",
    "LATÉ · CASINO & CLUB": "CHALET CRISTAL · CASINO & CLUB", "🔧 GARAGE AUTO · RÉPARATIONS": "🔧 GARAGE CHAÎNES & PNEUS", "📱 ELECTRO PLUS": "📱 ÉLECTRO AURORE",
    "🐾 ANIMALERIE POIL & PLUME": "🐾 ANIMALERIE HUSKY & CIE", "🛎️ RÉSIDENCE LAGUNE ★★★★": "🛎️ RÉSIDENCE DU LAC GELÉ ★★★★", "🏨 HÔTEL DE LA GARE ★★": "🏨 HÔTEL DES TRAÎNEAUX ★★",
  },
  etages: (u) => (u < 0.1 ? 0 : u < 0.45 ? 1 : u < 0.8 ? 2 : u < 0.95 ? 3 : 4),         // des maisons basses, toits pentus
  flore,

  // des bonshommes de neige au bord du lac gele (des obstacles : on ne passe pas a travers)
  decorSup(ctx) {
    const { racine, obstacles, Mat } = ctx;
    const bonhomme = fusion([boule(0.7, "#F6FAFD", 0, 0.6), boule(0.5, "#F6FAFD", 0, 1.55), boule(0.32, "#F6FAFD", 0, 2.2), cone(0.1, 0.35, 5, "#EA7B1C", 0, 2.2, 0.3), cone(0.36, 0.5, 6, "#B91C1C", 0, 2.45)]);
    const mat = Mat({ vertexColors: true, roughness: 0.9 });
    const g = new Group();
    for (let k = 0; k < 9; k++) {
      const z = 22 + k * 44;
      if (Math.abs(z - 190) < 20 || (z > 285 && z < 340)) continue;
      const m = new Mesh(bonhomme, mat);
      m.position.set(35.2, 0.12, z);
      m.rotation.y = 1.4 + k;
      m.castShadow = true;
      g.add(m);
      obstacles.push({ forme: "cercle", x: 35.2, z, r: 0.6 });
    }
    racine.add(g);
    void boite; void Color;
    // les quartiers propres a Givrelac : la station de ski, le marche des chalets, les chalets, la patinoire
    const nuit = [];
    const c = { ...ctx, nuit };
    racine.add(meshQuartiers(fusion([...stationSki(c), ...marcheChalets(c), ...quartierChalets(c), ...patinoire(c)]), Mat));
    for (const n of nuit) { n.visible = false; racine.add(n); }
    for (const q of ctx.V.LIEUX.filter((x) => x.type === "quartier")) ctx.pieces.unshift({ ...q });
    const C = COLLINE;
    // les lieux que Givrelac est seule a avoir : Palais de glace, pêche blanche et curling, circuit de motoneige, toits enneigés
    const ex = lieuxExclusifs(ctx);
    return {
      lumieres: [...nuit, ...ex.lumieres],
      animer: ex.animer,
      // la colline de ski se monte pour de vrai (une pente), son sommet est un plateau
      rampes: [{ type: "pente", x: (C.x0 + C.x1) / 2, z: (C.zHaut + C.zBas) / 2, rot: -Math.PI / 2, l: C.zBas - C.zHaut, p: C.x1 - C.x0, h0: C.hHaut, h1: C.hBas }, { type: "estrade", x: (C.x0 + C.x1) / 2, z: 9.5, rot: 0, l: C.x1 - C.x0, p: 9, h: C.hHaut }],
    };
  },

  appliquer(m, ville) {
    const uniforme = { value: couverture() };
    const M = ville.materiaux;
    // le sol et les toits blanchissent avec la couverture ; la chaussee ne s'en couvre qu'a moitie (sel et passage des voitures)
    for (const k of ["herbe", "terre", "trottoir", "sable", "moquette", "pisteRouge", "carrelage"]) voiler(M[k], uniforme, 1.0, BLANC, "neige");
    for (const k of ["toit", "tole"]) voiler(M[k], uniforme, 1.05, BLANC, "neige");
    voiler(M.auvent, uniforme, 0.6, BLANC, "neige");
    voiler(M.asphalte, uniforme, 0.55, [0.78, 0.82, 0.88], "neige");
    M.marquage.opacity = 0.5;                                  // les lignes blanches disparaissent sous la neige
    // le lac gele : une glace claire qui prolonge la chaussee jusqu'a la rive du large (on y marche : voir ville.js, « gele »)
    const glace = new Mesh(new PlaneGeometry(240, 450), new MeshStandardMaterial({ map: textureGlace(), roughness: 0.12, metalness: 0.15 }));
    glace.rotation.x = -Math.PI / 2;
    glace.position.set(33 - 120, -0.012, 225);
    glace.receiveShadow = true;
    ville.racine.add(glace);
    const telephone = m.telephone || m.qualite === "economie";
    const flocons = creerMeteo(m.scene, { type: "flocons", nombre: m.qualite === "haute" && !telephone ? 1100 : telephone ? 380 : 650, boite: [46, 26, 46], vitesse: 2.2, vent: 0.9, taille: 0.075, couleur: "#FFFFFF", opacite: 0.95 });
    const musique = musiqueDesLieux(m, [{ x: 379.5, z: 50, rayon: 45, style: "traineau" }, { x: 379.5, z: 376, rayon: 48, style: "valse" }, { x: 142.5, z: 400, rayon: 42, style: "folk" }, { x: -7, z: 90, rayon: 40, style: "valse" }, { x: 278, z: 397, rayon: 34, style: "traineau" }]);
    const fete = feteGivrelac(m);
    let nuitCiel = 0;
    const aurore = creerAurore(ville.racine);
    let derniere = 0;
    let chute = 0.7;
    return {
      maj(dt, t, { enVille, camera }) {
        const maintenant = Date.now();
        if (maintenant - derniere > 2000) { derniere = maintenant; uniforme.value = couverture(maintenant); chute = intensite(maintenant); }
        flocons.maj(t, camera, enVille ? chute : 0, (m.renderer.domElement.height || 800) * 0.5);
        aurore.maj(t, camera);
        if (enVille) musique(m.controles.pos.x - OX, m.controles.pos.z - OZ, t);
        fete.maj(t, enVille, nuitCiel);
      },
      // ciel couvert : gris-bleu, soleil pale ; la nuit reste bleutee (la neige renvoie la lumiere)
      ajusterCiel({ haut, bas, soleil, hemi, j, nuit }) {
        nuitCiel = nuit;
        aurore.regler(nuit);
        for (const n of ville.extraTheme?.lumieres || []) n.visible = nuit > 0.3 || j < 0.5;
        const gris = 0.55 * j;
        haut.lerp(new Color("#7B8CA0"), gris);
        bas.lerp(new Color("#D5DFE8"), gris + 0.15 * (1 - j));
        soleil.intensity *= 0.55;
        hemi.intensity = hemi.intensity * 0.85 + 0.45;
      },
      brume: () => 0.8 - 0.3 * chute,
      // glissant : la glace du lac, puis la neige tassee de la chaussee
      adherence: (lx) => (lx < 33 ? 0.3 : 0.78 - 0.22 * (uniforme.value - 0.5) / 0.5),
      // le vent du nord, pas de grillons ni d'oiseaux dans le froid
      climatSonore: () => ({ vent: 0.5 + 0.3 * chute, grillons: false, oiseaux: false, sansLagune: true }),
      liberer: () => { flocons.liberer(); aurore.liberer(); fete.liberer(); },
    };
  },
};
