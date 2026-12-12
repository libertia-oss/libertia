// Les parures des personnages Quaternius (avatar-modele.js) : coiffures, barbes, chapeaux, lunettes, bijoux, sac et pieces de
// tenue (cols, manches longues, capuche, jupe, cravate...). Tout est fabrique ICI, en code (formes simples a facettes, comme les
// modeles) : aucun fichier a telecharger, aucune licence tierce. Chaque piece est posee sur un os du modele (elle le suit dans
// ses mouvements) dans un repere en metres aligne sur le monde au repos : voir `repere` dans avatar-modele.js.
import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, Quaternion, RepeatWrapping,
  SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3,
} from "three";
import { MATIERES as MATIERES_BIJOUX } from "../lib/jeux/bijoux.js";

// Les mesures de la tete de chaque modele, prises sur les maillages (repere : le milieu des yeux, y vers le haut, z vers l'avant).
//   rx : demi-largeur ; haut : du niveau des yeux au sommet du crane ; rz : demi-profondeur ; menton : du niveau des yeux au menton ;
//   face : l'avant du visage (a hauteur des yeux)
export const TETE = {
  homme: { os: [0.004, 1.656, 0.113], rx: 0.107, haut: 0.138, rz: 0.115, menton: 0.115, face: 0.108 },
  femme: { os: [-0.013, 1.645, 0.113], rx: 0.094, haut: 0.097, rz: 0.11, menton: 0.1, face: 0.104 },
};

// ------------------------------------------------------------------------------ petits outils
const GEOS = new Map();
function geo(cle, fabrique) {
  let g = GEOS.get(cle);
  if (!g) { g = fabrique(); g.userData.partage = true; GEOS.set(cle, g); }
  return g;
}
const sphere = (th = Math.PI, seg = 10) => geo(`sph${th.toFixed(2)}/${seg}`, () => new SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.7)), 0, Math.PI * 2, 0, th));
// un calot « carre » (superellipsoide) : le crane des modeles est une boite aux coins arrondis, pas une boule
const carre = (th, seg = 12) => geo(`car${th.toFixed(2)}/${seg}`, () => {
  const g = new SphereGeometry(1, seg, Math.round(seg * 0.75), 0, Math.PI * 2, 0, th);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = (Math.abs(x) ** PN + Math.abs(y) ** PN + Math.abs(z) ** PN) ** (1 / PN);
    if (n > 0) p.setXYZ(i, x / n, y / n, z / n);
  }
  g.computeVertexNormals();
  return g;
});
const PN = 3.4;
const boite = () => geo("boite", () => new BoxGeometry(1, 1, 1));
export const cyl = (rh = 1, rb = 1, seg = 7) => geo(`cyl${rh}/${rb}/${seg}`, () => new CylinderGeometry(rh, rb, 1, seg));
const boule = (detail = 1) => geo(`ico${detail}`, () => new IcosahedronGeometry(1, detail));
const tore = (tube, seg = 14) => geo(`tor${tube}/${seg}`, () => new TorusGeometry(1, tube, 5, seg));

export function poser(m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  return m;
}
const HAUT = new Vector3(0, 1, 0);
// un cylindre de a vers b (deux points du repere), de rayons rh (en a) et rb (en b)
export function segment(mat, a, b, rh, rb, seg = 7) {
  const d = new Vector3().subVectors(b, a);
  const m = new Mesh(cyl(1, rb / rh, seg), mat);
  m.scale.set(rh, d.length(), rh);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(HAUT, d.normalize());
  return m;
}
// un trait courbe (natte, meche) qui passe par les points
function tube(mat, points, rayon, seg = 12) {
  return new Mesh(new TubeGeometry(new CatmullRomCurve3(points), seg, rayon, 5, false), mat);
}
// des petits tirages reguliers et toujours les memes (pas de hasard : un joueur se reconnait d'une image a l'autre)
const pseudo = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function assombrir(hex, k) { return `#${new Color(hex).multiplyScalar(1 - k).getHexString()}`; }
export function eclaircir(hex, k) { return `#${new Color(hex).lerp(new Color("#FFFFFF"), k).getHexString()}`; }
const melange = (a, b, k) => `#${new Color(a).lerp(new Color(b), k).getHexString()}`;

// Le jeu de matieres d'un personnage (facettes plates, comme le modele) ; liberer() les jette.
export function jeuMatieres() {
  const liste = new Map();
  const m = (couleur, extra = {}) => {
    const cle = couleur + JSON.stringify(extra, (k, v) => (v && v.isTexture ? v.uuid : v));      // (une texture se reconnait a son identifiant)
    let x = liste.get(cle);
    if (!x) { x = new MeshStandardMaterial({ color: couleur, roughness: 0.8, metalness: 0, flatShading: true, ...extra }); liste.set(cle, x); }
    return x;
  };
  m.liberer = () => { for (const x of liste.values()) x.dispose(); liste.clear(); };
  return m;
}

// ------------------------------------------------------------------------------ les cheveux
// Un calot sur le crane : l'avant remonte (la ligne du front), l'arriere descend sur la nuque.
function calot(mat, T, k = 1.07, ouverture = 1.45, bascule = -0.45, etire = 1) {
  const g = new Mesh(carre(ouverture, 12), mat);
  poser(g, 0, 0.004, -0.004, bascule, 0, 0, T.rx * k, T.haut * k * etire, T.rz * k);
  return g;
}
// un point sur le crane (angle autour de y, angle depuis le sommet), pousse de `dec` metres vers l'exterieur
function surCrane(T, phi, theta, k = 1.07, dec = 0) {
  const n = new Vector3(Math.sin(theta) * Math.sin(phi), Math.cos(theta), Math.sin(theta) * Math.cos(phi));
  const q = (Math.abs(n.x) ** PN + Math.abs(n.y) ** PN + Math.abs(n.z) ** PN) ** (1 / PN);
  const p = new Vector3((n.x / q) * T.rx * k, (n.y / q) * T.haut * k, (n.z / q) * T.rz * k);
  return { p: p.addScaledVector(n, dec), n };
}

// style, couleur ; e = reglages d'une photo (longueur, volume, frisure : 0 a 1, 0 a 2,3, 0 a 1)
export function coiffure(style, couleur, T, mat, e = {}) {
  const g = new Group();
  const c = mat(couleur);
  const vol = Math.min(1.5, Math.max(0.7, e.volume ?? 1));
  const longueur = e.longueur;
  switch (style) {
    case "chauve": break;
    case "rase": g.add(calot(mat(melange(couleur, "#7A5A44", 0.15)), T, 1.015, 1.42, -0.45)); break;
    case "degrade":
      g.add(calot(c, T, 1.04, 1.42, -0.42));
      g.add(poser(new Mesh(sphere(1.0, 10), c), 0, T.haut * 0.78, -0.012, 0, 0, 0, T.rx * 0.92, T.haut * 0.4, T.rz * 0.95));
      break;
    case "afro": {
      const r = T.rx * 1.5 * vol;
      g.add(poser(new Mesh(boule(1), c), 0, T.haut * 0.62, -T.rz * 0.2, 0, 0, 0, r, r * 0.92, r));
      break;
    }
    case "boucles":
      g.add(calot(c, T, 1.08));
      for (let i = 0; i < 16; i++) {
        const { p } = surCrane(T, i * 2.4, 0.15 + (i / 16) * 1.25, 1.1, 0.012);
        if (p.z > T.rz * 0.5 && p.y < T.haut * 0.7) continue;                  // pas sur le front
        g.add(poser(new Mesh(boule(1), c), p.x, p.y, p.z, 0, 0, 0, 0.034 * vol));
      }
      break;
    case "twists":
      g.add(calot(c, T, 1.06));
      for (let i = 0; i < 20; i++) {
        const { p, n } = surCrane(T, i * 2.4 + 0.3, 0.1 + (i / 20) * 1.15, 1.06, 0.03);
        if (p.z > T.rz * 0.45 && p.y < T.haut * 0.75) continue;
        g.add(segment(c, p, p.clone().addScaledVector(n, 0.05 * vol), 0.02, 0.014, 5));
      }
      break;
    case "tresses": {
      g.add(calot(c, T, 1.07));
      const cote = (s) => {
        for (let i = 0; i < 3; i++) {
          const a = surCrane(T, s * (1.55 + i * 0.42), 1.25, 1.06);
          const pts = [a.p, a.p.clone().add(new Vector3(s * 0.018, -0.07, -0.02)), a.p.clone().add(new Vector3(s * 0.026, -0.17, -0.035)), a.p.clone().add(new Vector3(s * 0.02, -0.27 * (longueur ? 0.6 + longueur : 1), -0.04))];
          g.add(tube(c, pts, 0.016));
        }
      };
      cote(1); cote(-1);
      break;
    }
    case "nattes":
      g.add(calot(c, T, 1.075));
      for (const f of [-0.75, -0.38, 0, 0.38, 0.75]) {
        const pts = [];
        for (let i = 0; i <= 5; i++) pts.push(surCrane(T, f, 1.0 - i * 0.2, 1.1, 0.004).p);
        for (let i = 1; i <= 4; i++) pts.push(surCrane(T, f + Math.PI, i * 0.3, 1.1, 0.004).p);
        g.add(tube(mat(assombrir(couleur, 0.2)), pts, 0.012, 20));
      }
      break;
    case "locks":
      g.add(calot(c, T, 1.07));
      for (let i = 0; i < 13; i++) {
        const phi = 0.95 + i * ((Math.PI * 2 - 1.9) / 12);            // du cote droit, derriere, au cote gauche : rien devant
        const x = Math.sin(phi) * T.rx * 1.02, z = Math.cos(phi) * T.rz * 1.0;
        const long = 0.2 + pseudo(i) * 0.1 + (longueur || 0) * 0.08;
        g.add(segment(c, new Vector3(x, T.haut * 0.05, z), new Vector3(x * 1.12, -long, z * 1.1 - 0.015), 0.019, 0.014, 6));
      }
      break;
    case "chignon":
      g.add(calot(c, T, 1.07));
      g.add(poser(new Mesh(boule(1), c), 0, T.haut * 0.98, -T.rz * 0.35, 0, 0, 0, 0.052 * vol, 0.048 * vol, 0.052 * vol));
      break;
    case "queue": {
      g.add(calot(c, T, 1.07));
      const racine = new Vector3(0, T.haut * 0.55, -T.rz * 1.0);
      g.add(tube(c, [racine, racine.clone().add(new Vector3(0, -0.02, -0.06)), racine.clone().add(new Vector3(0, -0.09, -0.09)), racine.clone().add(new Vector3(0, -0.2 - (longueur || 0) * 0.08, -0.095))], 0.034));
      g.add(poser(new Mesh(tore(0.01, 8), mat("#E84393")), racine.x, racine.y - 0.01, racine.z - 0.012, 0.5, 0, 0, 0.034));
      break;
    }
    case "bantu":
      g.add(calot(c, T, 1.05));
      for (let i = 0; i < 9; i++) {
        const { p } = surCrane(T, i * 2.4 + 0.5, 0.25 + (i / 9) * 1.0, 1.05, 0.02);
        if (p.z > T.rz * 0.45 && p.y < T.haut * 0.75) continue;
        g.add(poser(new Mesh(boule(1), c), p.x, p.y, p.z, 0, 0, 0, 0.03, 0.026, 0.03));
      }
      break;
    case "long":
      g.add(calot(c, T, 1.08, 1.55, -0.45));
      g.add(poser(new Mesh(sphere(Math.PI, 10), c), 0, -0.1, -T.rz * 0.72, 0, 0, 0, T.rx * 1.12, 0.17 * (1 + (longueur || 0) * 0.5), T.rz * 0.42));
      for (const s of [-1, 1]) g.add(poser(new Mesh(sphere(Math.PI, 8), c), s * T.rx * 1.0, -0.04, -0.012, 0, 0, 0, 0.028, 0.1, T.rz * 0.6));
      break;
    default:                                                          // court (et tout choix inconnu)
      g.add(calot(c, T, 1.07));
      break;
  }
  return g;
}

// ------------------------------------------------------------------------------ barbe et moustache
// type : moustache, bouc, courte, pleine (ou « ombre » d'une photo) ; densite : 0 a 1
export function barbe(type, couleur, T, mat) {
  const g = new Group();
  if (!type || type === "aucune") return g;
  const c = mat(couleur);
  const f = T.face + 0.006, bouche = -0.062, menton = -T.menton;
  if (type === "moustache" || type === "pleine" || type === "courte") g.add(poser(new Mesh(boite(), c), 0, bouche + 0.014, f + 0.002, 0.15, 0, 0, T.rx * 0.5, 0.016, 0.02));
  if (type === "bouc") g.add(poser(new Mesh(boite(), c), 0, menton + 0.012, f - 0.01, -0.1, 0, 0, 0.034, 0.034, 0.026));
  if (type === "courte" || type === "pleine") {
    // une coque sous le visage (joues, machoire, menton) dont le haut s'arrete sous la bouche, qui reste libre
    const alpha = type === "pleine" ? 1.3 : 1.12;
    const m = new Mesh(carre(alpha, 12), c);
    poser(m, 0, 0, -0.008, Math.PI, 0, 0, T.rx * (type === "pleine" ? 1.05 : 1.035), T.menton + 0.022, T.rz * 1.04);
    g.add(m);
    g.add(poser(new Mesh(boite(), mat("#8A4B3F")), 0, bouche - 0.012, f - 0.004, 0, 0, 0, 0.044, 0.01, 0.016));      // les levres
  }
  return g;
}

// ------------------------------------------------------------------------------ lunettes
export function lunettes(soleil, T, mat, couleur = "#15181D") {
  const g = new Group();
  const m = mat(couleur);
  const verre = soleil ? mat("#0E1116", { roughness: 0.6, envMapIntensity: 0.15 }) : mat("#BFE6F5", { roughness: 0.1, transparent: true, opacity: 0.25 });
  const z = T.face + 0.012, x = T.rx * 0.36;
  for (const s of [-1, 1]) {
    if (soleil) g.add(poser(new Mesh(cyl(1, 1, 10), verre), s * x, 0, z, Math.PI / 2, 0, 0, 0.036, 0.008, 0.03));
    else {
      g.add(poser(new Mesh(tore(0.07, 12), m), s * x, 0, z, 0, 0, 0, 0.032, 0.03, 0.03));
      g.add(poser(new Mesh(cyl(1, 1, 10), verre), s * x, 0, z - 0.002, Math.PI / 2, 0, 0, 0.032, 0.004, 0.03));
    }
    g.add(segment(m, new Vector3(s * (x + 0.034), 0.004, z - 0.006), new Vector3(s * T.rx * 1.02, 0.006, z - 0.1), 0.004, 0.004, 4));    // la branche vers l'oreille
  }
  g.add(poser(new Mesh(boite(), m), 0, 0.006, z, 0, 0, 0, 0.026, 0.006, 0.006));
  return g;
}

// ------------------------------------------------------------------------------ couvre-chefs et autres accessoires de tete
export function accessoireTete(nom, T, mat, { couleur, couleur2 }) {
  const g = new Group();
  switch (nom) {
    case "casquette": {
      g.add(poser(new Mesh(carre(1.5, 12), mat(couleur)), 0, 0.006, -0.006, -0.42, 0, 0, T.rx * 1.14, T.haut * 1.12, T.rz * 1.14));
      g.add(poser(new Mesh(cyl(1, 1, 12), mat(assombrir(couleur, 0.18))), 0, T.haut * 0.34, T.face + 0.045, 0.2, 0, 0, T.rx * 0.9, 0.01, 0.1));
      g.add(poser(new Mesh(boule(0), mat(assombrir(couleur, 0.1))), 0, T.haut * 1.05, -0.012, 0, 0, 0, 0.012));
      break;
    }
    case "bonnet":
      g.add(poser(new Mesh(carre(1.62, 12), mat(couleur2)), 0, 0.006, -0.006, -0.3, 0, 0, T.rx * 1.16, T.haut * 1.17, T.rz * 1.16));
      g.add(poser(new Mesh(tore(0.1, 14), mat(assombrir(couleur2, 0.12))), 0, T.haut * 0.4, -0.01, Math.PI / 2 - 0.2, 0, 0, T.rx * 1.14, T.rz * 1.12, 0.05));
      g.add(poser(new Mesh(boule(1), mat(eclaircir(couleur2, 0.4))), 0, T.haut * 1.3, -0.02, 0, 0, 0, 0.034));
      break;
    case "bob":
      g.add(poser(new Mesh(cyl(0.9, 1.1, 12), mat(couleur2)), 0, T.haut * 0.62, -0.006, -0.06, 0, 0, T.rx * 1.12, T.haut * 0.8, T.rz * 1.12));
      g.add(poser(new Mesh(cyl(1.4, 1.12, 14), mat(assombrir(couleur2, 0.08))), 0, T.haut * 0.3, -0.008, -0.06, 0, 0, T.rx * 1.12, 0.012, T.rz * 1.12));
      break;
    case "bandeau":
      g.add(poser(new Mesh(tore(0.09, 16), mat(couleur2)), 0, T.haut * 0.5, -0.005, Math.PI / 2 - 0.2, 0, 0, T.rx * 1.08, T.rz * 1.06, T.rz * 1.06));
      break;
    case "casque": {
      const c = mat("#20242B");
      const pts = [];
      for (let i = 0; i <= 8; i++) { const t = -Math.PI / 2 + (i / 8) * Math.PI; pts.push(new Vector3(Math.sin(t) * T.rx * 1.13, Math.cos(t) * T.haut * 1.12 - 0.01, -0.006)); }
      g.add(tube(c, pts, 0.01, 14));
      for (const s of [-1, 1]) g.add(poser(new Mesh(cyl(1, 1, 12), c), s * (T.rx * 1.14), -0.012, 0, 0, 0, Math.PI / 2, 0.05, 0.03, 0.05));
      break;
    }
    case "foulard": {
      const c = mat(couleur2);
      g.add(poser(new Mesh(tore(0.4, 12), c), 0, -0.155, -0.03, Math.PI / 2, 0, 0, 0.075, 0.075, 0.045));
      g.add(poser(new Mesh(boite(), c), 0.025, -0.2, 0.052, 0.1, 0, 0.2, 0.045, 0.09, 0.02));
      break;
    }
    case "collier": {
      const or = mat("#D4AF37", { metalness: 0.5, roughness: 0.4 });
      g.add(poser(new Mesh(tore(0.05, 14), or), 0, -0.172, -0.03, Math.PI / 2 - 0.25, 0, 0, 0.068, 0.068, 0.07));
      g.add(poser(new Mesh(boule(0), or), 0, -0.225, 0.045, 0, 0, 0, 0.014));
      break;
    }
    case "boucles":
      for (const s of [-1, 1]) {
        g.add(poser(new Mesh(boule(0), mat("#D4AF37", { metalness: 0.6, roughness: 0.35 })), s * (T.rx * 1.03), -0.045, 0.0, 0, 0, 0, 0.011));
        g.add(poser(new Mesh(tore(0.22, 10), mat("#D4AF37", { metalness: 0.6, roughness: 0.35 })), s * (T.rx * 1.05), -0.075, 0.0, 0, Math.PI / 2, 0, 0.016, 0.016, 0.016));
      }
      break;
    default:
  }
  return g;
}

// ------------------------------------------------------------------------------ le buste : collier, sac, cols, cravate
// repere : le haut du torse (le creux entre les epaules), y vers le haut, z vers l'avant. L : demi-largeur des epaules.
export const BUSTE = {
  homme: { os: [0.005, 1.46, 0.07], l: 0.19, prof: 0.11, taille: -0.3 },
  femme: { os: [-0.014, 1.45, 0.07], l: 0.17, prof: 0.1, taille: -0.28 },
};
export function pieceBuste(nom, B, mat, { couleur, couleur2 }) {
  const g = new Group();
  switch (nom) {
    case "sac": {
      const c = mat(couleur2), c2 = mat(assombrir(couleur2, 0.22));
      g.add(poser(new Mesh(boite(), c), 0, -0.13, -B.prof - 0.045, 0, 0, 0, B.l * 1.4, 0.26, 0.1));
      g.add(poser(new Mesh(boite(), c2), 0, -0.22, -B.prof - 0.095, 0, 0, 0, B.l * 1.1, 0.1, 0.03));
      for (const s of [-1, 1]) g.add(poser(new Mesh(boite(), c2), s * B.l * 0.55, -0.12, 0.0, 0.06, 0, 0, 0.034, 0.26, B.prof * 2.1));
      break;
    }
    case "polo": case "chemise":
      for (const s of [-1, 1]) g.add(poser(new Mesh(boite(), mat(nom === "polo" ? eclaircir(couleur, 0.25) : couleur2)), s * 0.036, -0.004, B.prof * 0.86, 0.5, s * 0.3, s * 0.5, 0.055, 0.016, 0.05));
      break;
    default:
  }
  return g;
}

// ------------------------------------------------------------------------------ poignet : montre
export function montre(mat) {
  const g = new Group();
  g.add(poser(new Mesh(cyl(1, 1, 10), mat("#2A2F38", { metalness: 0.4 })), 0, 0, 0, 0, 0, 0, 0.044, 0.024, 0.044));
  g.add(poser(new Mesh(cyl(1, 1, 10), mat("#9AD7F0", { roughness: 0.2 })), 0, 0.0, 0.0, 0, 0, 0, 0.028, 0.03, 0.028));
  return g;
}

// ------------------------------------------------------------------------------ les bijoux des bijouteries (lib/jeux/bijoux.js)
// Un bijou par emplacement : { collier, chaine, bague, montre, boucles, couronne } -> cle de matiere (or, argent, jade, diamant...). Le SERVEUR
// pose cette liste sur l'avatar diffuse (le navigateur d'un joueur ne peut pas s'en donner). Tout est fabrique en code, comme le reste.
function matBijou(mat, cle, extra = {}) {
  const M = MATIERES_BIJOUX[cle] || MATIERES_BIJOUX.or;
  return mat(M.couleur, { metalness: M.metal, roughness: M.rugosite, flatShading: false, ...(M.eclat ? { emissive: M.couleur, emissiveIntensity: M.eclat } : {}), ...extra });
}
// a poser sur la tete (repere de la tete : voir TETE) : collier, chaine, boucles, couronne
export function bijouTete(emp, cle, T, mat) {
  const g = new Group();
  const m = matBijou(mat, cle);
  const pierre = matBijou(mat, cle === "or" || cle === "argent" ? "diamant" : cle);
  switch (emp) {
    case "collier":
      g.add(poser(new Mesh(tore(0.05, 18), m), 0, -0.172, -0.03, Math.PI / 2 - 0.25, 0, 0, 0.072, 0.072, 0.075));
      g.add(poser(new Mesh(boule(1), pierre), 0, -0.232, 0.05, 0, 0, 0, 0.022, 0.026, 0.022));
      break;
    case "chaine":
      for (const k of [0, 1]) g.add(poser(new Mesh(tore(0.028, 18), m), 0, -0.18 - k * 0.035, -0.02 + k * 0.012, Math.PI / 2 - 0.2 - k * 0.15, 0, 0, 0.078 + k * 0.012, 0.078 + k * 0.012, 0.082 + k * 0.012));
      break;
    case "boucles":
      for (const s of [-1, 1]) {
        g.add(poser(new Mesh(boule(1), m), s * (T.rx * 1.03), -0.045, 0.0, 0, 0, 0, 0.012));
        g.add(poser(new Mesh(boule(1), pierre), s * (T.rx * 1.05), -0.085, 0.0, 0, 0, 0, 0.018, 0.024, 0.018));
      }
      break;
    case "couronne": {
      const y0 = T.haut * 0.86;
      g.add(poser(new Mesh(tore(0.07, 22), m), 0, y0, 0, Math.PI / 2, 0, 0, T.rx * 1.0, T.rz * 1.0, 0.03));
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const x = Math.sin(a) * T.rx * 1.0; const z = Math.cos(a) * T.rz * 1.0;
        g.add(poser(new Mesh(cyl(0.1, 1, 4), m), x, y0 + 0.032, z, 0, 0, 0, 0.012, 0.062, 0.012));
        g.add(poser(new Mesh(boule(1), pierre), x, y0 + 0.07, z, 0, 0, 0, 0.012));
      }
      break;
    }
    default:
  }
  return g;
}
// au poignet gauche : montre de la matiere choisie (boitier, cadran qui brille, bracelet)
export function bijouPoignet(cle, mat) {
  const g = new Group();
  const m = matBijou(mat, cle);
  g.add(poser(new Mesh(cyl(1, 1, 12), m), 0, 0, 0, 0, 0, 0, 0.046, 0.026, 0.046));
  g.add(poser(new Mesh(cyl(1, 1, 12), matBijou(mat, cle === "cristal" || cle === "diamant" ? cle : "cristal", { emissiveIntensity: 0.3 })), 0, 0.012, 0, 0, 0, 0, 0.03, 0.03, 0.03));
  return g;
}
// une bague a la main droite : un anneau et une pierre
export function bijouBague(cle, mat) {
  const g = new Group();
  const m = matBijou(mat, cle === "diamant" || cle === "jade" || cle === "turquoise" || cle === "cristal" ? "or" : cle);
  g.add(poser(new Mesh(tore(0.12, 12), m), 0, 0, 0, Math.PI / 2, 0, 0, 0.018, 0.018, 0.018));
  g.add(poser(new Mesh(boule(1), matBijou(mat, cle === "or" || cle === "argent" ? "diamant" : cle)), 0, 0.006, 0.018, 0, 0, 0, 0.011));
  return g;
}

// ------------------------------------------------------------------------------ la GARDE-ROBE : ensembles et souliers (lib/jeux/garde-robe.js)
// Un ensemble ne dessine pas tout lui-meme : il dit a avatar-modele.js quelle base utiliser (`base` : haut, bas, jambes nues, couleurs,
// motif), puis POSE ses pieces en plus (plastron, ceinture, drape, coiffe...) par `pieces(O)`. Ainsi les manches, jupes souples et zones
// « peau » deja verifiees servent a tous, et rien ne traverse le corps : les pieces ajoutees sont toutes un peu AU-DESSUS du corps.
// O = { sur, jupe, manche, mat, B, T, genre, c1, c2, motif, os, rest, hanche, pTorse } fourni par creerCorpsModele.

// un tissu a motif (rayures, carreaux, wax) en petite texture : pour les jupes, robes, drapes... (jamais de fichier : dessine ici)
const TEXTURES = new Map();
export function texture(c1, c2, motif) {
  if (!motif || typeof document === "undefined") return null;
  const cle = `${c1}${c2}${motif}`;
  let t = TEXTURES.get(cle);
  if (t) return t;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d");
  g.fillStyle = c1; g.fillRect(0, 0, 64, 64);
  g.fillStyle = c2;
  if (motif === "rayures") for (let i = 0; i < 64; i += 16) g.fillRect(0, i, 64, 8);
  else if (motif === "carreaux") { for (let i = 0; i < 64; i += 32) { g.fillRect(0, i, 64, 12); g.fillRect(i, 0, 12, 64); } }
  else { for (const [x, y] of [[16, 16], [48, 16], [0, 48], [32, 48], [64, 48]]) { g.beginPath(); g.arc(x, y, 9, 0, 6.3); g.fill(); } g.fillStyle = c1; for (const [x, y] of [[16, 16], [48, 16], [0, 48], [32, 48]]) { g.beginPath(); g.arc(x, y, 4, 0, 6.3); g.fill(); } }
  t = new CanvasTexture(cv);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  TEXTURES.set(cle, t);
  return t;
}
// une matiere de tissu : `couleur` unie, ou le motif (c1 fond, c2 dessin) si motif choisi
export function tissu(mat, couleur, c2, motif) {
  const t = texture(couleur, c2, motif);
  return t ? mat("#FFFFFF", { map: t }) : mat(couleur);
}
const cuir = (mat, couleur) => mat(couleur, { roughness: 0.4, metalness: 0.15 });
const box = (mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => poser(new Mesh(boite(), mat), x, y, z, rx, ry, rz, sx, sy, sz);

// RECETTES : base (ce que prend le moteur) + pieces. `long` : longueur de jupe en metres (avant le facteur du genre).
//   haut : "tshirt"... une tenue de base ; bas : couleur ; jambes : "nues" (le tissu long les cache : zones peau jusqu'au genou)
export const RECETTES = {
  "pagne-camisole": (O) => ({
    base: { tenue: "debardeur", motif: O.motif || "wax", jambes: "nues", c: O.c1 },
    jupes: [{ long: 0.5, matiere: (m) => tissu(m, O.c2, O.c1, O.motif || "wax"), fin: assombrir(O.c2, 0.15) }],
    pieces: (S) => { S.torse(box(S.mat(assombrir(O.c1, 0.2)), 0, -0.4, 0.0, O.B.l * 1.28, 0.025, O.B.prof * 2.3)); },
  }),
  "grand-boubou": (O) => ({
    base: { tenue: "tunique", motif: O.motif, bas: O.c2, c: O.c1 },
    jupes: [{ long: 0.8, matiere: (m) => tissu(m, O.c1, O.c2, O.motif), fin: O.c2 }],
    ampleur: 1.55,
    pieces: (S) => {
      S.torse(poser(new Mesh(tore(0.07, 12), S.mat(O.c2)), 0, 0.075, 0.0, Math.PI / 2, 0, 0, 0.1, 0.1, 0.1));
      S.torse(box(S.mat(O.c2), 0, -0.04, O.B.prof * 0.98, 0.05, 0.22, 0.012));                                     // la broderie du devant
    },
  }),
  dashiki: (O) => ({
    base: { tenue: "tshirt", motif: O.motif || "wax", bas: eclaircir(O.c2, 0.1), c: O.c1 },
    pieces: (S) => {
      S.torse(box(S.mat(O.c2), 0, -0.035, O.B.prof * 0.99, 0.13, 0.17, 0.012), box(S.mat(assombrir(O.c2, 0.3)), 0, 0.045, O.B.prof * 1.0, 0.045, 0.012, 0.012));
      S.torse(box(S.mat(O.c2), 0, -0.4, O.B.prof * 0.2, O.B.l * 1.42, 0.02, O.B.prof * 2.2));                    // l'ourlet brode
    },
  }),
  kaftan: (O) => ({
    base: { tenue: "tunique", motif: null, jambes: "nues", c: O.c1, c2: O.c2 },
    jupes: [{ long: 0.98, matiere: (m) => tissu(m, O.c1, O.c2, O.motif), fin: O.c2 }],
    pieces: (S) => { S.torse(poser(new Mesh(tore(0.06, 12), S.mat(O.c2)), 0, 0.07, 0, Math.PI / 2, 0, 0, 0.095, 0.095, 0.1)); },
  }),
  kimono: (O) => ({
    base: { tenue: "tunique", motif: null, jambes: "nues", c: O.c1, c2: O.c1 },
    jupes: [{ long: 0.9, etroit: true, matiere: (m) => tissu(m, O.c1, O.c2, O.motif), fin: O.c2 }],
    ampleur: 1.8,                                                                                              // les grandes manches du kimono
    pieces: (S) => {
      for (const s of [-1, 1]) S.torse(box(S.mat(O.c2), s * 0.058, 0.0, O.B.prof * 1.0, 0.04, 0.2, 0.012, 0, 0, s * 0.45));   // le col croise
      S.torse(box(S.mat(O.c2), 0, -0.3, 0.0, O.B.l * 1.22, 0.1, O.B.prof * 2.35));                               // l'obi
    },
  }),
  kurta: (O) => ({
    base: { tenue: "tunique", motif: null, bas: eclaircir(O.c2, 0.2), c: O.c1 },
    jupes: [{ long: 0.5, matiere: (m) => tissu(m, O.c1, O.c2, O.motif), fin: O.c2 }],
    pieces: (S) => {
      S.torse(poser(new Mesh(tore(0.05, 12), S.mat(O.c2)), 0, 0.075, 0, Math.PI / 2, 0, 0, 0.075, 0.075, 0.1));
      S.torse(box(S.mat(O.c2), 0, -0.03, O.B.prof * 0.99, 0.014, 0.2, 0.012));
    },
  }),
  sari: (O) => ({
    base: { tenue: "debardeur", motif: null, jambes: "nues", c: O.c2 },
    jupes: [{ long: 0.92, matiere: (m) => tissu(m, O.c1, O.c2, O.motif), fin: O.c2 }],
    pieces: (S) => {
      // le pallu : une bande en diagonale de l'epaule gauche a la hanche droite, un peu au-dessus du buste
      S.torse(box(S.tissu(O.c1, O.c2, O.motif), 0.015, -0.1, O.B.prof * 1.0 + 0.012, 0.085, 0.4, 0.016, 0, 0, 0.62));
      S.torse(box(S.mat(O.c2), O.B.l * 0.7, 0.045, 0.0, 0.04, 0.02, O.B.prof * 2.2));
    },
  }),
  kilt: (O) => ({
    base: { tenue: "polo", motif: null, bas: O.c2, c: eclaircir(O.c2, 0.55) },
    jupes: [{ long: 0.4, matiere: (m) => tissu(m, O.c1, O.c2, "carreaux"), fin: O.c2 }],
    pieces: (S) => {
      S.torse(box(S.mat("#6B4A2E"), 0, -0.55, O.B.prof * 1.0 + 0.07, 0.12, 0.1, 0.05));                            // la sacoche (sporran)
      S.hanches(poser(new Mesh(tore(0.05, 16), S.mat("#3B2A1E")), 0, 0.115, 0.0, Math.PI / 2, 0, 0, 0.2, 0.2, 0.1));
    },
  }),
  djellaba: (O) => ({
    base: { tenue: "sweat", motif: null, jambes: "nues", c: O.c1, c2: O.c1 },
    jupes: [{ long: 0.98, matiere: (m) => tissu(m, O.c1, O.c2, O.motif), fin: O.c2 }],
    pieces: (S) => { S.torse(box(S.mat(O.c2), 0, -0.06, O.B.prof * 1.02, 0.03, 0.3, 0.012)); },
  }),
  salopette: (O) => ({
    base: { tenue: "tshirt", motif: null, bas: O.c1, c: O.c2 },
    pieces: (S) => {
      S.torse(box(S.mat(O.c1), 0, -0.15, O.B.prof * 1.0 + 0.012, 0.15, 0.2, 0.018), box(S.mat(O.c2 === "#F4F4F2" ? "#FBBF24" : O.c2), 0, -0.17, O.B.prof * 1.0 + 0.026, 0.06, 0.05, 0.01));
      for (const s of [-1, 1]) S.torse(box(S.mat(O.c1), s * 0.08, 0.0, O.B.prof * 1.0 + 0.008, 0.026, 0.3, 0.014, 0, 0, s * -0.12), box(S.mat("#D4AF37", { metalness: 0.6 }), s * 0.075, -0.1, O.B.prof * 1.0 + 0.02, 0.022, 0.022, 0.01));
      S.torse(box(S.mat(O.c1), 0, -0.4, 0.0, O.B.l * 1.3, 0.04, O.B.prof * 2.3));
    },
  }),
  "blouson-cuir": (O) => ({
    base: { tenue: "veste", motif: null, c: O.c1, c2: assombrir(O.c1, 0.2) },
    pieces: (S) => {
      S.torse(box(S.cuir(assombrir(O.c1, 0.3)), 0, -0.4, 0.0, O.B.l * 1.3, 0.05, O.B.prof * 2.3));              // la bande du bas
      S.torse(box(S.mat("#C9CED6", { metalness: 0.7, roughness: 0.3 }), 0.012, -0.14, O.B.prof * 1.0 + 0.02, 0.008, 0.3, 0.008));   // la fermeture
      S.torse(box(S.cuir(assombrir(O.c1, 0.2)), 0, 0.06, -O.B.prof * 0.7, 0.19, 0.05, 0.06));
    },
  }),
  doudoune: (O) => ({
    base: { tenue: "tunique", motif: null, c: O.c1, c2: O.c1 },
    gonflee: true,
    pieces: (S) => {
      for (let i = 0; i < 4; i++) S.torse(poser(new Mesh(tore(0.07, 14), S.mat(i % 2 ? assombrir(O.c1, 0.08) : O.c1)), 0, -0.04 - i * 0.075, 0.0, Math.PI / 2, 0, 0, O.B.l * 1.07, O.B.prof * 1.13, 0.095));
      S.torse(poser(new Mesh(tore(0.07, 12), S.mat(O.c2)), 0, 0.075, -0.005, Math.PI / 2, 0, 0, 0.115, 0.1, 0.11));
    },
  }),
  sport: (O) => ({
    base: { tenue: "maillot", motif: null, bas: assombrir(O.c1, 0.35), c: O.c1, c2: O.c2 },
    pieces: (S) => {
      S.torse(box(S.mat(O.c2), 0.0, -0.04, O.B.prof * 1.0 + 0.004, 0.012, 0.3, 0.012));
      for (const c of ["L", "R"]) S.brassard(c, S.mat(O.c2));
    },
  }),
  plage: (O) => ({
    base: { tenue: "polo", motif: O.motif || "wax", short: true, bas: O.c2 === "#F4F4F2" ? "#D8D2C4" : O.c2, c: O.c1 },
    pieces: (S) => { S.torse(box(S.mat(eclaircir(O.c1, 0.4)), 0, -0.1, O.B.prof * 1.0 + 0.004, 0.012, 0.28, 0.012)); },
  }),
  soiree: (O) => (O.genre === "femme" ? {
    base: { tenue: "debardeur", motif: null, jambes: "nues", c: O.c1 },
    jupes: [{ long: 0.98, fendue: true, matiere: (m) => m(O.c1, { roughness: 0.3, metalness: 0.25 }), fin: O.c2 }],
    pieces: (S) => {
      S.torse(box(S.mat(O.c2, { metalness: 0.6, roughness: 0.3 }), 0, -0.3, 0.0, O.B.l * 1.26, 0.04, O.B.prof * 2.3));
      S.torse(poser(new Mesh(tore(0.05, 12), S.mat(O.c2, { metalness: 0.6, roughness: 0.3 })), 0, 0.075, 0.0, Math.PI / 2, 0, 0, 0.1, 0.1, 0.1));
    },
  } : {
    base: { tenue: "costume", motif: null, bas: "#15171C", c: "#15171C", c2: O.c2 },
    pieces: (S) => {
      S.torse(box(S.mat(O.c2), 0, 0.075, O.B.prof * 0.95, 0.07, 0.03, 0.018), box(S.mat(O.c2), 0.04, 0.075, O.B.prof * 0.96, 0.025, 0.025, 0.018), box(S.mat(O.c2), -0.04, 0.075, O.B.prof * 0.96, 0.025, 0.025, 0.018));   // le noeud papillon
      S.torse(box(S.mat("#F4F4F2"), -0.07, -0.05, O.B.prof * 1.0 + 0.02, 0.03, 0.03, 0.012));
    },
  }),
  mariage: (O) => (O.genre === "femme" ? {
    base: { tenue: "debardeur", motif: null, jambes: "nues", c: O.c1 },
    jupes: [{ long: 0.98, ample: true, matiere: (m) => m(O.c1, { roughness: 0.5 }), fin: eclaircir(O.c1, 0.5) }],
    pieces: (S) => {
      S.torse(box(S.mat(O.c2), 0, -0.3, 0.0, O.B.l * 1.26, 0.035, O.B.prof * 2.3));
      S.torse(poser(new Mesh(tore(0.05, 12), S.mat(eclaircir(O.c1, 0.3))), 0, 0.075, 0.0, Math.PI / 2, 0, 0, 0.1, 0.1, 0.1));
      S.tete(poser(new Mesh(tore(0.06, 12), S.mat("#D4AF37", { metalness: 0.7, roughness: 0.3 })), 0, O.T.haut * 0.92, -0.02, Math.PI / 2 - 0.15, 0, 0, O.T.rx * 0.75, O.T.rz * 0.7, 0.03));
    },
  } : {
    base: { tenue: "veste", motif: null, bas: eclaircir(O.c1, 0.1), c: O.c1, c2: O.c2 },
    pieces: (S) => {
      S.torse(box(S.mat(O.c2), 0, 0.075, O.B.prof * 0.95, 0.06, 0.03, 0.018), box(S.mat("#E84393"), -0.075, -0.04, O.B.prof * 1.0 + 0.02, 0.022, 0.022, 0.012));   // le noeud papillon et la boutonniere
    },
  }),
  cuisinier: (O) => ({
    base: { tenue: "tunique", motif: null, bas: "#4B4F57", c: O.c1, c2: O.c1 },
    pieces: (S) => {
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) S.torse(poser(new Mesh(boule(0), S.mat(O.c2)), s * 0.07, 0.0 - i * 0.075, O.B.prof * 1.0 + 0.012, 0, 0, 0, 0.014));   // les boutons
      S.torse(box(S.mat(O.c2), 0, -0.6, O.B.prof * 1.0 + 0.035, 0.19, 0.4, 0.012));                                // le tablier (attache au torse : le bassin tourne au repos)
      S.tete(poser(new Mesh(cyl(1, 0.98, 12), S.mat(O.c1)), 0, O.T.haut * 0.75 + 0.1, -0.012, 0, 0, 0, O.T.rx * 1.2, 0.2, O.T.rz * 1.2), poser(new Mesh(sphere(Math.PI * 0.5, 12), S.mat(O.c1)), 0, O.T.haut * 0.75 + 0.2, -0.012, 0, 0, 0, O.T.rx * 1.3, 0.1, O.T.rz * 1.3));
    },
  }),
  medecin: (O) => ({
    base: { tenue: "tunique", motif: null, bas: O.c2, c: O.c1 === "#2D9CF6" ? "#F4F4F2" : O.c1, c2: O.c2 },
    jupes: [{ long: 0.5, ouvert: true, matiere: (m) => m(O.c1 === "#2D9CF6" ? "#F4F4F2" : O.c1, { roughness: 0.7 }), fin: null }],
    pieces: (S) => {
      S.torse(poser(new Mesh(tore(0.03, 10), S.mat("#1F2A44")), 0, 0.035, 0.0, Math.PI / 2 - 0.2, 0, 0, 0.1, 0.1, 0.1), box(S.mat("#1F2A44"), 0, -0.07, O.B.prof * 1.0 + 0.02, 0.012, 0.16, 0.012), poser(new Mesh(cyl(1, 1, 10), S.mat("#C9CED6", { metalness: 0.7 })), 0, -0.155, O.B.prof * 1.0 + 0.026, Math.PI / 2, 0, 0, 0.022, 0.012, 0.022));   // le stethoscope
      S.torse(box(S.mat(O.c2), 0.075, -0.13, O.B.prof * 1.0 + 0.016, 0.05, 0.05, 0.01));
    },
  }),
  pompier: (O) => ({
    base: { tenue: "tunique", motif: null, bas: assombrir(O.c1, 0.1), c: O.c1, c2: O.c1 },
    pieces: (S) => {
      for (const y of [-0.12, -0.2]) S.torse(box(S.mat(O.c2, { roughness: 0.4 }), 0, y, 0.0, O.B.l * 1.2, 0.03, O.B.prof * 2.25));        // les bandes reflechissantes
      S.tete(poser(new Mesh(sphere(Math.PI * 0.62, 12), S.mat(O.c1)), 0, -0.004, -0.02, -0.15, 0, 0, O.T.rx * 1.3, O.T.haut * 1.45, O.T.rz * 1.32), poser(new Mesh(cyl(1.3, 1.1, 14), S.mat(assombrir(O.c1, 0.1))), 0, O.T.haut * 0.3, -0.04, -0.1, 0, 0, O.T.rx * 1.4, 0.012, O.T.rz * 1.5), box(S.mat(O.c2), 0, O.T.haut * 0.95, O.T.rz * 0.8, 0.04, 0.05, 0.015));
    },
  }),
  pilote: (O) => ({
    base: { tenue: "veste", motif: null, bas: assombrir(O.c1, 0.2), c: O.c1, c2: "#F4F4F2" },
    pieces: (S) => {
      for (const s of [-1, 1]) S.torse(box(S.mat(O.c2), s * (O.B.l * 0.88), 0.02, 0.0, 0.07, 0.016, 0.075), box(S.mat(O.c2), s * (O.B.l * 0.88), 0.0, 0.0, 0.07, 0.012, 0.075));
      S.torse(box(S.mat(O.c2), -0.07, -0.06, O.B.prof * 1.0 + 0.02, 0.04, 0.012, 0.012));
      S.tete(poser(new Mesh(carre(1.5, 12), S.mat(assombrir(O.c1, 0.2))), 0, 0.006, -0.006, -0.42, 0, 0, O.T.rx * 1.14, O.T.haut * 1.12, O.T.rz * 1.14), poser(new Mesh(cyl(1, 1, 12), S.mat("#15171C")), 0, O.T.haut * 0.34, O.T.face + 0.045, 0.2, 0, 0, O.T.rx * 0.9, 0.01, 0.1), poser(new Mesh(boule(0), S.mat(O.c2, { metalness: 0.6 })), 0, O.T.haut * 0.6, O.T.face + 0.04, 0, 0, 0, 0.018));
    },
  }),
  mecano: (O) => ({
    base: { tenue: "tunique", motif: null, bas: O.c1, c: O.c1, c2: O.c1 },
    pieces: (S) => {
      S.torse(box(S.mat(O.c2), -0.07, -0.05, O.B.prof * 1.0 + 0.016, 0.08, 0.035, 0.01), box(S.mat(assombrir(O.c1, 0.25)), 0.075, -0.13, O.B.prof * 1.0 + 0.016, 0.06, 0.07, 0.01));   // l'ecusson et la poche
      S.torse(box(S.mat("#3B2A1E"), 0, -0.4, 0.0, O.B.l * 1.3, 0.035, O.B.prof * 2.3));
      S.torse(box(S.mat("#C9CED6", { metalness: 0.6 }), 0.17, -0.55, 0.0, 0.016, 0.16, 0.025, 0, 0, 0.1));         // une cle dans la poche
    },
  }),
};

// les souliers : { base: { chaussures }, pieces } (voir creerCorpsModele : `jambe` donne le repere du mollet)
export const SOULIERS_RECETTES = {
  bottes: { haut: 0.62 },
  "baskets-montantes": { haut: 0.3 },
  sandales: {},
  talons: {},
};
