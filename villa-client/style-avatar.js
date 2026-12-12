// Le nouveau style d'avatar (« avatars lisses ») : tete ronde et douce, grands yeux realistes, cheveux
// sculptes, haut a boutons. Le visage se regle par a.visage (tous les reglages valent 1 par defaut) :
//   largeur, machoire, menton, yeuxEcart, yeuxTaille, ouverture, nezLargeur, nezLong, bouche, levres
// C'est ce que remplit l'analyse d'une photo (visage-photo.js) ; chacun peut ensuite retoucher a la main.
import * as THREE from "three";

export const VISAGE_NEUTRE = { largeur: 1, machoire: 1, menton: 1, yeuxEcart: 1, yeuxTaille: 1, ouverture: 1, nezLargeur: 1, nezLong: 1, bouche: 1, levres: 1 };

const mat = (couleur, rugosite = 0.62, extra = {}) => new THREE.MeshStandardMaterial({ color: couleur, roughness: rugosite, ...extra });
const assombrir = (hex, k) => `#${new THREE.Color(hex).multiplyScalar(1 - k).getHexString()}`;
const ombrer = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };

// ---------------------------------------------------------------- la forme de la tete
// Un profil tourne (lathe) : crane rond, joues pleines, menton doux. La tete fait ~0,29 m de haut.
const BASE = [[0, -0.135], [0.045, -0.13], [0.075, -0.112], [0.093, -0.085], [0.103, -0.045], [0.108, 0.0], [0.109, 0.045], [0.103, 0.085], [0.088, 0.115], [0.063, 0.138], [0.032, 0.151], [0, 0.155]];
// la machoire elargit ou affine le bas du visage ; le menton l'allonge ou le raccourcit
function profil(v) {
  const bruts = BASE.map(([r, y]) => {
    const t = Math.min(1, Math.max(0, (-0.02 - y) / 0.08));
    const r2 = r * (1 + (v.machoire - 1) * t);
    const y2 = y < -0.045 ? -0.045 + (y + 0.045) * v.menton : y;
    return [r2, y2];
  });
  // on lisse le profil (courbe douce) : pas d'angles sur les joues ni sur la machoire
  const courbe = new THREE.SplineCurve(bruts.map(([r, y]) => new THREE.Vector2(r, y)));
  const lisse = courbe.getPoints(44).map((p) => [Math.max(0, p.x), p.y]);
  lisse[0][0] = 0;
  lisse[lisse.length - 1][0] = 0;
  return lisse;
}
function rayonA(P, y) {
  if (y <= P[0][1]) return P[0][0];
  for (let i = 1; i < P.length; i++) {
    const [r0, y0] = P[i - 1];
    const [r1, y1] = P[i];
    if (y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
  }
  return 0;
}
// une nappe qui epouse le crane entre deux hauteurs, sur une portion du tour de tete (phi = 0 : devant)
function nappe(P, m, ybas, yhaut, gonfle, phiStart = 0, phiLength = Math.PI * 2) {
  const pts = [];
  const n = 14;
  for (let k = 0; k <= n; k++) {
    const y = ybas + (yhaut - ybas) * k / n;
    pts.push(new THREE.Vector2(rayonA(P, y) + gonfle, y + (y > 0.12 ? gonfle * 0.8 : 0)));
  }
  if (yhaut >= 0.15) pts.push(new THREE.Vector2(0, 0.155 + gonfle));
  const g = new THREE.LatheGeometry(pts, 48, phiStart, phiLength);
  g.scale(1, 1, 1.02);
  return new THREE.Mesh(g, m);
}

// Une coque qui epouse le crane, limitee par une ligne qui depend du tour de tete (u = 0 devant, 1 derriere) :
// on garde ce qui est au-dessus de la ligne (cheveux) ou en dessous (barbe). Le reste rentre dans la tete.
function coque(P, matiere, gonfle, ybas, yhaut, ligne, dessus) {
  const pts = [];
  const n = 40;
  for (let k = 0; k <= n; k++) {
    const y = ybas + (yhaut - ybas) * k / n;
    pts.push(new THREE.Vector2(rayonA(P, y) + gonfle, y + (y > 0.12 ? gonfle * 0.8 : 0)));
  }
  if (yhaut >= 0.15) pts.push(new THREE.Vector2(0, 0.155 + gonfle));
  const geo = new THREE.LatheGeometry(pts, 96);
  const pos = geo.attributes.position;
  const np = pts.length;
  const cache = (i, y) => {
    const x = pos.getX(i), z = pos.getZ(i);
    const d = Math.max(1e-6, Math.hypot(x, z));
    pos.setXYZ(i, x / d * rayonA(P, y) * 0.9, y, z / d * rayonA(P, y) * 0.9);
  };
  const poser = (i, y) => {
    const x = pos.getX(i), z = pos.getZ(i);
    const d = Math.max(1e-6, Math.hypot(x, z));
    pos.setXYZ(i, x / d * (rayonA(P, y) + gonfle), y, z / d * (rayonA(P, y) + gonfle));
  };
  // colonne par colonne : le premier point hors de la zone est pose pile sur la ligne (un bord net)
  for (let c = 0; c < pos.count / np; c++) {
    const i0 = c * np + Math.floor(np / 2);
    const u = Math.abs(Math.atan2(pos.getX(i0), pos.getZ(i0))) / Math.PI;
    const yl = ligne(u);
    if (dessus) {
      let bord = -1;
      for (let j = np - 1; j >= 0; j--) if (pos.getY(c * np + j) < yl) { bord = j; break; }
      for (let j = 0; j <= bord; j++) j === bord ? poser(c * np + j, yl) : cache(c * np + j, pos.getY(c * np + j));
    } else {
      let bord = np;
      for (let j = 0; j < np; j++) if (pos.getY(c * np + j) > yl) { bord = j; break; }
      for (let j = bord; j < np; j++) j === bord ? poser(c * np + j, Math.max(ybas, yl)) : cache(c * np + j, pos.getY(c * np + j));
    }
  }
  geo.computeVertexNormals();
  geo.scale(1, 1, 1.02);
  return new THREE.Mesh(geo, matiere);
}

function oeil(a, v, cote) {
  const g = new THREE.Group();
  const blanc = new THREE.Mesh(new THREE.SphereGeometry(0.019, 24, 16), mat("#fbfbf6", 0.25));
  blanc.scale.set(1.25, 1, 0.8);
  g.add(blanc);
  const iris = new THREE.Mesh(new THREE.CircleGeometry(0.0118, 32), mat(a.yeux, 0.3, { emissive: a.yeux, emissiveIntensity: 0.08 }));
  iris.position.z = 0.0152;
  g.add(iris);
  const anneau = new THREE.Mesh(new THREE.RingGeometry(0.0108, 0.0122, 32), mat(assombrir(a.yeux, 0.5), 0.4));
  anneau.position.z = 0.0153;
  g.add(anneau);
  const pupille = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 24), mat("#0a0a0a", 0.2));
  pupille.position.z = 0.0155;
  g.add(pupille);
  const reflet = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 12), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  reflet.position.set(0.004, 0.004, 0.0158);
  g.add(reflet);
  // la paupiere du haut couvre plus ou moins l'oeil selon l'ouverture mesuree
  const couvre = Math.PI * 0.3 * Math.min(1.45, Math.max(0.6, 1 - (v.ouverture - 1) * 0.9));
  const paupiere = new THREE.Mesh(new THREE.SphereGeometry(0.0205, 24, 12, 0, Math.PI * 2, 0, couvre), mat(a.peau, 0.55));
  paupiere.scale.set(1.28, 1.02, 0.86);
  paupiere.rotation.x = 0.08;
  g.add(paupiere);
  const cils = new THREE.Mesh(new THREE.TorusGeometry(0.0205, 0.0016, 6, 24, Math.PI), mat("#1a1210", 0.6));
  cils.scale.set(1.25, 0.72, 1);
  cils.position.set(0, 0.0035, 0.009);
  g.add(cils);
  g.position.set(cote * 0.043 * v.yeuxEcart, 0.012, 0.086);
  g.rotation.y = cote * 0.18;
  // la tete peut etre elargie : l'oeil garde sa forme ronde
  g.scale.set(v.yeuxTaille / v.largeur, v.yeuxTaille / (1 + (1 - v.largeur) * 0.7), v.yeuxTaille);
  return g;
}

export function tete(a) {
  const v = { ...VISAGE_NEUTRE, ...(a.visage || {}) };
  const P = profil(v);
  const t = new THREE.Group();
  const forme = new THREE.Group();          // ce qui s'elargit avec la tete (crane, cheveux, barbe)
  t.add(forme);
  forme.scale.x = v.largeur;
  const etire = 1 + (1 - v.largeur) * 0.7;          // un visage etroit est aussi un visage long
  t.scale.y = etire;
  const peau = mat(a.peau, 0.58);
  const crane = new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), 48);
  crane.scale(1, 1, 1.02);
  forme.add(new THREE.Mesh(crane, peau));
  for (const cote of [-1, 1]) {
    const oreille = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), peau);
    oreille.scale.set(0.45, 1, 0.75);
    oreille.position.set(cote * 0.107, 0.005, -0.005);
    forme.add(oreille);
    t.add(oeil(a, v, cote));
    const sourcil = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.03, 4, 8), mat(a.sourcils || a.cheveux, 0.8));
    sourcil.rotation.z = Math.PI / 2 + cote * 0.12;
    sourcil.position.set(cote * 0.045 * v.yeuxEcart, 0.047, 0.096);
    t.add(sourcil);
  }
  // le devant du visage a une hauteur donnee (il avance quand la machoire s'elargit) : nez et bouche s'y posent
  const devant = (y) => rayonA(P, y) * 1.02;
  // le nez : l'arete, le bout, et les ailes (leur ecart suit la largeur du nez mesuree)
  const yNez = -0.026 - (v.nezLong - 1) * 0.012;
  const arete = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.028 * v.nezLong, 4, 12), peau);
  arete.scale.z = 0.8;
  arete.position.set(0, (0.012 + yNez) / 2, devant((0.012 + yNez) / 2) - 0.0065);
  arete.rotation.x = -0.12;
  t.add(arete);
  const bout = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 16, 12), peau);
  bout.scale.set(1 + (v.nezLargeur - 1) * 0.5, 0.95, 0.9);
  bout.position.set(0, yNez, devant(yNez) + 0.003);
  t.add(bout);
  const narine = mat(assombrir(a.peau, 0.55), 0.8);
  for (const cote of [-1, 1]) {
    const aile = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 12, 10), peau);
    aile.scale.set(1.1, 0.85, 0.9);
    aile.position.set(cote * 0.0125 * v.nezLargeur, yNez - 0.004, devant(yNez) - 0.004);
    t.add(aile);
    const trou = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 8, 6), narine);
    trou.scale.set(1.3, 0.6, 1);
    trou.position.set(cote * 0.0068 * v.nezLargeur, yNez - 0.0095, devant(yNez) - 0.001);
    t.add(trou);
  }
  // la bouche au repos : deux levres pleines (leur epaisseur et leur largeur viennent de la photo)
  const yBouche = -0.06 - (v.menton - 1) * 0.004 - (v.nezLong - 1) * 0.006;
  const lh = mat(assombrir(a.levres, 0.12), 0.42);
  const lb = mat(a.levres, 0.38);
  const levreHaut = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14), lh);
  levreHaut.scale.set(0.023 * v.bouche, 0.0052 * v.levres, 0.009);
  levreHaut.position.set(0, yBouche + 0.0048 * v.levres, devant(yBouche) - 0.004);
  t.add(levreHaut);
  const levreBas = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14), lb);
  levreBas.scale.set(0.021 * v.bouche, 0.0068 * v.levres, 0.0098);
  levreBas.position.set(0, yBouche - 0.0062 * v.levres, devant(yBouche - 0.006) - 0.0045);
  t.add(levreBas);
  const fente = new THREE.Mesh(new THREE.CapsuleGeometry(0.0011, 0.036 * v.bouche, 3, 6), mat(assombrir(a.levres, 0.6), 0.6));
  fente.rotation.z = Math.PI / 2;
  fente.position.set(0, yBouche, devant(yBouche) + 0.0035);
  t.add(fente);
  if (a.barbe) {
    const poils = mat(a.cheveux, 0.95);
    poils.side = THREE.DoubleSide;
    const yb = yBouche - 0.02;
    const ligne = (u) => {
      if (u < 0.1) return yb;                                         // sous la levre
      if (u < 0.3) return yb + (-0.03 - yb) * (u - 0.1) / 0.2;        // le long des joues
      if (u < 0.5) return -0.03 + 0.065 * (u - 0.3) / 0.2;            // les favoris jusqu'aux oreilles
      return -1;                                                      // rien derriere la tete
    };
    forme.add(coque(P, poils, 0.004, P[0][1] + 0.001, 0.04, ligne, false));
  }
  if (a.barbe || a.moustache) {
    const moustache = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.032 * v.bouche, 4, 8), mat(a.cheveux, 0.95));
    moustache.rotation.z = Math.PI / 2;
    moustache.position.set(0, yBouche + 0.013, devant(yBouche + 0.013) - 0.003);
    t.add(moustache);
  }
  if (a.lunettes) {
    // des lunettes rondes fines, posees devant les yeux
    const monture = mat("#2a2a2e", 0.4);
    for (const cote of [-1, 1]) {
      const verre = new THREE.Mesh(new THREE.TorusGeometry(0.0285, 0.0026, 8, 32), monture);
      verre.position.set(cote * 0.043 * v.yeuxEcart * 1.02, 0.012, 0.105);
      t.add(verre);
    }
    const pont = new THREE.Mesh(new THREE.CapsuleGeometry(0.0022, 0.02, 3, 6), monture);
    pont.rotation.z = Math.PI / 2;
    pont.position.set(0, 0.018, 0.107);
    t.add(pont);
  }
  forme.add(coiffure(a, P));
  return t;
}

export const COIFFURES = { court: "Court", degrade: "Dégradé", afro: "Afro", tresses: "Tresses", long: "Longs", chignon: "Chignon", rase: "Rasé" };

function coiffure(a, P) {
  const g = new THREE.Group();
  const m = mat(a.cheveux, 0.75);
  m.side = THREE.DoubleSide;
  // Les cheveux couvrent le crane au-dessus d'une ligne naturelle : haute sur le front, qui descend aux tempes,
  // passe au-dessus des oreilles et tombe dans la nuque.
  const casque = (gonfle, front = 0.09, arriere = 0.0, matiere = m) => {
    const ligne = (u) => {
      const k = Math.min(1, u / 0.3);
      const tempe = front - 0.03 * k * k * (3 - 2 * k);                              // le front (arrondi), puis les tempes
      const oreille = 0.045;                                                       // au-dessus de l'oreille
      if (u < 0.3) return tempe;
      if (u < 0.55) return tempe + (oreille - tempe) * (u - 0.3) / 0.25;
      return oreille + (arriere - oreille) * Math.min(1, (u - 0.55) / 0.3);
    };
    g.add(coque(P, matiere, gonfle, Math.min(arriere, -0.02) - 0.01, 0.15, ligne, true));
  };
  const c = a.coiffure || "court";
  if (c === "rase") {
    // des cheveux tres ras : a peine une ombre sur le crane
    casque(0.0015, 0.074, -0.01, mat(a.cheveux, 0.95, { transparent: true, opacity: 0.55 }));
  } else if (c === "court") {
    casque(0.004);
  } else if (c === "degrade") {
    casque(0.006, 0.086, 0.02);
  } else if (c === "afro") {
    casque(0.004);
    const touffe = new THREE.Mesh(new THREE.SphereGeometry(0.15, 40, 24), mat(a.cheveux, 0.95));
    touffe.scale.set(1.05, 0.9, 0.95);
    touffe.position.set(0, 0.1, -0.035);
    g.add(touffe);
  } else if (c === "tresses") {
    casque(0.006, 0.08, -0.03);
    for (let k = 0; k < 13; k++) {
      const ang = Math.PI * 0.22 + (k / 12) * Math.PI * 0.56;   // de l'arriere-gauche a l'arriere-droite
      const tresse = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.22, 4, 8), m);
      tresse.position.set(Math.cos(ang) * 0.098, -0.1, -Math.sin(ang) * 0.098);
      tresse.rotation.x = -Math.sin(ang) * 0.1;
      tresse.rotation.z = Math.cos(ang) * 0.1;
      g.add(tresse);
    }
  } else if (c === "long") {
    casque(0.007, 0.08, -0.03);
    // une masse lisse qui tombe dans le dos et sur les cotes
    const pts = [[0.112, 0.06], [0.118, 0.0], [0.12, -0.08], [0.118, -0.16], [0.11, -0.2], [0.095, -0.205]].map(([r, y]) => new THREE.Vector2(r, y));
    const masse = new THREE.Mesh(new THREE.LatheGeometry(pts, 40, Math.PI * 0.36, Math.PI * 1.28), m);
    masse.scale.z = 0.92;
    g.add(masse);
  } else if (c === "chignon") {
    casque(0.005, 0.082, -0.02);
    const boule = new THREE.Mesh(new THREE.SphereGeometry(0.048, 24, 16), m);
    boule.position.set(0, 0.165, -0.05);
    g.add(boule);
  }
  return g;
}

// ---------------------------------------------------------------- le corps entier
export function construireAvatar(a) {
  const g = new THREE.Group();
  const peau = mat(a.peau, 0.58);
  const habit = mat(a.haut, 0.85);
  // le torse : un profil tourne (epaules rondes, taille plus fine), un peu aplati d'avant en arriere
  const pts = [[0.0, 0.0], [0.13, 0.0], [0.145, 0.08], [0.15, 0.2], [0.165, 0.32], [0.175, 0.4], [0.17, 0.45], [0.13, 0.49], [0.065, 0.51], [0.0, 0.51]].map(([x, y]) => new THREE.Vector2(x, y));
  const torse = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), habit);
  torse.scale.set(1.05, 1, 0.66);
  torse.position.y = 0.92;
  g.add(torse);
  const cou = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.12, 20), peau);
  cou.position.y = 1.46;
  g.add(cou);
  // col et boutons
  const col = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 10, 28), habit);
  col.rotation.x = Math.PI / 2 - 0.3;
  col.position.set(0, 1.425, 0.004);
  g.add(col);
  for (let k = 0; k < 3; k++) {
    const bouton = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), mat(a.boutons || "#d9dde3", 0.4));
    bouton.scale.z = 0.5;
    bouton.position.set(0, 1.38 - k * 0.055, 0.118);
    g.add(bouton);
  }
  // les bras : haut et avant-bras, un coude, des mains douces
  for (const cote of [-1, 1]) {
    const bras = new THREE.Group();
    bras.position.set(cote * 0.19, 1.36, 0);
    const haut = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.22, 6, 16), habit);
    haut.position.y = -0.14;
    bras.add(haut);
    const coude = new THREE.Group();
    coude.position.y = -0.29;
    coude.rotation.x = -0.25;
    const avant = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 6, 16), a.manchesLongues ? habit : peau);
    avant.position.y = -0.12;
    coude.add(avant);
    const main = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), peau);
    main.scale.set(0.8, 1.15, 0.55);
    main.position.y = -0.27;
    coude.add(main);
    bras.add(coude);
    bras.rotation.z = cote * 0.16;
    g.add(bras);
  }
  // le bassin et les jambes
  const bassin = new THREE.Mesh(new THREE.SphereGeometry(0.15, 28, 16), mat(a.bas, 0.85));
  bassin.scale.set(1.05, 0.55, 0.72);
  bassin.position.y = 0.93;
  g.add(bassin);
  for (const cote of [-1, 1]) {
    const cuisse = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.36, 6, 16), mat(a.bas, 0.85));
    cuisse.position.set(cote * 0.08, 0.66, 0);
    g.add(cuisse);
    const mollet = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.34, 6, 16), mat(a.bas, 0.85));
    mollet.position.set(cote * 0.08, 0.28, 0);
    g.add(mollet);
    const chaussure = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 6, 12), mat(a.chaussures, 0.5));
    chaussure.rotation.x = Math.PI / 2;
    chaussure.scale.set(1.05, 1, 0.75);
    chaussure.position.set(cote * 0.08, 0.05, 0.05);
    g.add(chaussure);
  }
  const t = tete(a);
  t.position.y = 1.63;
  t.scale.setScalar(1.12);
  g.add(t);
  g.userData.tete = t;
  return ombrer(g);
}

// la meme lumiere douce que sur l'image d'exemple
export function eclairageDoux(scene, rendu, RoomEnvironment) {
  rendu.outputColorSpace = THREE.SRGBColorSpace;
  rendu.toneMapping = THREE.ACESFilmicToneMapping;
  rendu.shadowMap.enabled = true;
  rendu.shadowMap.type = THREE.PCFSoftShadowMap;
  const pmrem = new THREE.PMREMGenerator(rendu);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight("#fff7ee", "#6d8f74", 0.9));
  const soleil = new THREE.DirectionalLight("#fff3e0", 1.9);
  soleil.position.set(2.5, 5, 4);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(2048, 2048);
  soleil.shadow.camera.left = -6; soleil.shadow.camera.right = 6; soleil.shadow.camera.top = 4; soleil.shadow.camera.bottom = -2;
  soleil.shadow.radius = 4;
  scene.add(soleil);
}
