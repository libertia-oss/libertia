// Avatars de la villa, construits en code (aucun fichier a telecharger) : grosse tete, grands yeux,
// six morceaux articules (tete, buste, bras, jambes) qui marchent, saluent, dansent et s'assoient.
// Chaque morceau fusionne ses formes en UN maillage colore par sommets : ~8 appels de dessin par avatar.
import {
  BoxGeometry, BufferAttribute, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, RepeatWrapping, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace,
  TorusGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { appliquerVisage, avecPhoto } from "./avatar-photo.js";
import { creerCorpsModele, modeleDispo } from "./avatar-modele.js";
const posLoin = new Vector3();
import { brasHumain, busteHumain, HUMAIN, jambeHumaine, jupeHumaine, teteHumaine } from "./humain.js";

export const AVATAR_DEFAUT = {
  peau: "#7A4A2A", taille: "moyenne", corpulence: "normale", yeux: "#3B2416", sourcils: "normaux", barbe: "aucune", levres: "naturel",
  cheveux: "court", couleurCheveux: "#1B1612", tenue: "tshirt", motif: "uni", couleurTenue: "#2D9CF6", couleur2: "#F4F4F2",
  bas: "#1F2A44", typeBas: "pantalon", chaussures: "#1B1D22", accessoire: "aucun", accessoire2: "aucun",
};

// La silhouette : la taille, et la corpulence (largeur et epaisseur du torse, bras, jambes, carrure).
const TAILLES = { petite: 0.93, moyenne: 1, grande: 1.07 };
const CORPULENCES = {
  mince: { l: 0.88, p: 0.9, bras: 0.86, jambes: 0.88, epaules: 0.96 },
  normale: { l: 1, p: 1, bras: 1, jambes: 1, epaules: 1 },
  sportive: { l: 1.1, p: 1.02, bras: 1.16, jambes: 1.08, epaules: 1.09 },
  forte: { l: 1.2, p: 1.26, bras: 1.16, jambes: 1.16, epaules: 1.1 },
};
// Les cheveux teints gardent des sourcils et une barbe naturels.
const NATURELS = new Set(["#1B1612", "#3B2A1E", "#6B4A2E", "#A8753A", "#D9B26A", "#8C8C8C", "#8E2B1E"]);
const pilosite = (a) => a.pilosite || (NATURELS.has(a.couleurCheveux) ? a.couleurCheveux : "#2A1D14");
const avec = (a, acc) => a.accessoire === acc || a.accessoire2 === acc;

// Une petite piece orientee selon une direction (meches, twists, noeuds…).
const HAUT = new Vector3(0, 1, 0);
function orienter(g, dx, dy, dz) {
  const d = new Vector3(dx, dy, dz).normalize();
  g.applyQuaternion(new Quaternion().setFromUnitVectors(HAUT, d));
  return g;
}

// Le gardien de la villa, en costume noir, chemise blanche, cravate noire.
export const AVATAR_GARDIEN = {
  peau: "#5A3520", cheveux: "court", couleurCheveux: "#1B1612", tenue: "costume", couleurTenue: "#15171C", bas: "#15171C", accessoire: "aucun",
};

const MATERIAU = new MeshLambertMaterial({ vertexColors: true });
const tmp = new Color();

// Une forme, coloree, placee : [geometrie, couleur, x, y, z, rx, ry, rz, sx, sy, sz]
function forme(g, couleur, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  g.deleteAttribute("uv");
  g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  tmp.set(couleur).convertSRGBToLinear();
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b; }
  g.setAttribute("color", new BufferAttribute(c, 3));
  return g.index ? g.toNonIndexed() : g;
}

function fusion(formes) {
  const liste = formes.filter(Boolean);
  if (!liste.length) return new Group();             // rien a dessiner (ex. : tete realiste sans coiffure ajoutee)
  const g = mergeGeometries(liste, false);
  g.computeBoundingSphere();
  return new Mesh(g, MATERIAU);
}

const assombrir = (hex, k) => `#${new Color(hex).multiplyScalar(k).getHexString()}`;

// ---------------------------------------------------------------- les morceaux
function tete(a, sansVisage = false) {
  const f = [];
  const peau = a.peau;
  if (!sansVisage) f.push(forme(new SphereGeometry(0.215, 28, 20), peau, 0, 0, 0, 0, 0, 0, 1, 1.02, 0.98));
  const poils = pilosite(a);
  if (!sansVisage) {
    f.push(forme(new SphereGeometry(0.05, 12, 10), peau, -0.212, -0.01, 0, 0, 0, 0, 0.6, 1, 1));  // oreilles
    f.push(forme(new SphereGeometry(0.05, 12, 10), peau, 0.212, -0.01, 0, 0, 0, 0, 0.6, 1, 1));
    f.push(forme(new SphereGeometry(0.03, 10, 8), assombrir(peau, 0.9), 0, -0.035, 0.205));       // nez
    // bouche : un sourire ; du rouge a levres si on veut (sinon plus clair que la peau quand elle est foncee)
    const peauClaire = new Color(peau).getHSL({ h: 0, s: 0, l: 0 }).l > 0.45;
    const LEVRES = { rouge: "#B3263E", rose: "#E0708A", prune: "#6E2A4A" };
    f.push(forme(new TorusGeometry(0.045, LEVRES[a.levres] ? 0.016 : 0.012, 6, 16, Math.PI), a.levresCouleur || LEVRES[a.levres] || (peauClaire ? "#7A2E2E" : "#E09A8A"), 0, -0.085, 0.19, 0, 0, Math.PI, 1, 0.8, 1));
    // sourcils
    const [ls, hs] = { fins: [0.064, 0.01], epais: [0.08, 0.025] }[a.sourcils] || [0.07, 0.015];
    f.push(forme(new BoxGeometry(ls, hs, 0.02), assombrir(poils, 1.2), -0.075, 0.085, 0.19, 0, 0, 0.1));
    f.push(forme(new BoxGeometry(ls, hs, 0.02), assombrir(poils, 1.2), 0.075, 0.085, 0.19, 0, 0, -0.1));
  }
  // barbe : moustache, bouc, barbe courte ou pleine (la bouche reste visible)
  const barbe = sansVisage === "3d" ? "aucune" : a.barbe;
  if (barbe === "moustache" || barbe === "bouc" || barbe === "pleine") f.push(forme(new CapsuleGeometry(0.014, 0.075, 4, 8), poils, 0, -0.058, 0.2, 0, 0, Math.PI / 2, 1, 1, 0.8));
  if (barbe === "bouc") f.push(forme(new SphereGeometry(0.04, 12, 10), poils, 0, -0.158, 0.168, 0, 0, 0, 1, 1.25, 0.8));
  if (barbe === "courte" || barbe === "pleine") {
    const r = barbe === "pleine" ? 0.231 : 0.221;
    f.push(forme(new SphereGeometry(r, 24, 10, Math.PI * 0.04, Math.PI * 0.92, Math.PI * 0.64, Math.PI * (barbe === "pleine" ? 0.32 : 0.28)), poils, 0, 0, 0.004, 0, 0, 0, 1, 1.02, 1));
  }
  // cheveux (sous un bonnet, un bob ou une casquette, les coiffures volumineuses se tassent)
  const ch = a.couleurCheveux;
  const chapeau = avec(a, "bonnet") || avec(a, "bob") || avec(a, "casquette");
  // tete realiste avec le relief de la photo : la calotte est faite par humain.js (elle suit la ligne du front)
  const calotte = (r = 0.228, bas = 0.62) => sansVisage === "3d" ? null : forme(new SphereGeometry(r, 28, 16, 0, Math.PI * 2, 0, Math.PI * bas), ch, 0, 0.012, -0.012, -0.28, 0, 0, 1, 1, 1.02);
  const surLeCrane = (n, r, t0, t1, piece) => {
    // n pieces reparties sur le haut et l'arriere du crane (jamais sur le visage)
    for (let i = 0; i < n; i++) {
      const phi = i * 2.399963;                      // angle d'or : une repartition reguliere
      const theta = t0 + (t1 - t0) * ((i + 0.5) / n);
      const dx = Math.sin(theta) * Math.cos(phi);
      const dz = Math.sin(theta) * Math.sin(phi);
      if (dz > 0.45 && theta > 0.5) continue;
      const dy = Math.cos(theta);
      f.push(piece(dx, dy, dz, r));
    }
  };
  switch (sansVisage === "3d" ? "-" : a.cheveux) {         // visage 3D d'apres photo : cheveux et barbe sont faits par cheveux-forme.js
    case "court": f.push(calotte(0.226, 0.5)); break;
    case "rase": f.push(calotte(0.219, 0.46)); break;
    case "chauve": break;
    case "degrade":
      f.push(calotte(0.218, 0.44));
      f.push(forme(new SphereGeometry(0.228, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.26), ch, 0, 0.022, -0.01));
      break;
    case "afro":
      if (chapeau) f.push(calotte(0.232, 0.56));
      else if (sansVisage) f.push(forme(new SphereGeometry(0.27, 24, 18), ch, 0, 0.12, -0.1, 0, 0, 0, 1, 0.92, 0.95));   // plus en arriere : le visage reste visible
      else f.push(forme(new SphereGeometry(0.3, 24, 18), ch, 0, 0.09, -0.04, 0, 0, 0, 1, 0.92, 0.95));
      break;
    case "boucles":
      f.push(calotte(0.232, 0.56));
      if (!chapeau) surLeCrane(18, 0.232, 0.15, 1.5, (dx, dy, dz, r) => forme(new SphereGeometry(0.056, 10, 8), ch, dx * r, dy * r + 0.03, dz * r - 0.02));
      break;
    case "twists":
      f.push(calotte(0.228, 0.52));
      if (!chapeau) surLeCrane(22, 0.225, 0.08, 1.2, (dx, dy, dz, r) => forme(orienter(new CapsuleGeometry(0.022, 0.09, 3, 6), dx, dy, dz), ch, dx * (r + 0.05), dy * (r + 0.05) + 0.01, dz * (r + 0.05) - 0.02));
      break;
    case "bantu":
      f.push(calotte(0.226, 0.52));
      if (!chapeau) surLeCrane(7, 0.235, 0.2, 1.1, (dx, dy, dz, r) => forme(new SphereGeometry(0.058, 12, 10), ch, dx * r, dy * r + 0.02, dz * r - 0.015, 0, 0, 0, 1, 0.85, 1));
      break;
    case "nattes":
      f.push(calotte(0.224, 0.5));
      // des rangs tresses colles au crane, du front a la nuque
      for (const xo of [-0.13, -0.065, 0, 0.065, 0.13]) {
        const r = Math.sqrt(0.232 * 0.232 - xo * xo);
        f.push(forme(new TorusGeometry(r, 0.013, 6, 24, Math.PI * 0.82), assombrir(ch, 0.8), xo, 0.012, -0.012, 0, Math.PI / 2, 0));
      }
      break;
    case "queue":
      f.push(calotte(0.228, 0.55));
      f.push(forme(new TorusGeometry(0.035, 0.012, 6, 12), a.couleur2 || "#E84393", 0, 0.06, -0.225, 0.4));
      f.push(forme(orienter(new CapsuleGeometry(0.05, 0.22, 4, 10), 0, -0.8, -0.6), ch, 0, -0.04, -0.3));
      break;
    case "chignon":
      f.push(calotte(0.228, 0.55));
      if (!chapeau) f.push(forme(new SphereGeometry(0.1, 16, 12), ch, 0, 0.2, -0.13));
      break;
    case "long":
      f.push(calotte(0.232, 0.58));
      f.push(forme(new CylinderGeometry(0.2, 0.17, 0.42, 20, 1, true, Math.PI * 0.5, Math.PI), ch, 0, -0.14, -0.02));
      break;
    case "tresses":
      f.push(calotte(0.23, 0.55));
      for (let k = 0; k < 8; k++) {
        const ang = Math.PI * 0.2 + (k / 7) * Math.PI * 0.6;
        f.push(forme(new CylinderGeometry(0.022, 0.018, 0.4, 8), ch, Math.cos(ang) * 0.19, -0.15, -Math.sin(ang) * 0.19));
      }
      break;
    case "locks":
      f.push(calotte(0.232, 0.55));
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2;
        if (Math.sin(ang) > 0.55) continue; // rien devant le visage
        f.push(forme(new CylinderGeometry(0.032, 0.028, 0.24, 8), ch, Math.cos(ang) * 0.2, -0.04, Math.sin(ang) * 0.2 - 0.02, Math.sin(ang) * 0.35, 0, -Math.cos(ang) * 0.35));
      }
      break;
    default:
  }
  // ce qu'on porte sur la tete
  const c2 = a.couleur2 || "#F4F4F2";
  if (avec(a, "casquette")) {
    f.push(forme(new SphereGeometry(0.235, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), a.couleurTenue, 0, 0.03, 0));
    f.push(forme(new CylinderGeometry(0.16, 0.16, 0.015, 20, 1, false, -Math.PI / 2, Math.PI), a.couleurTenue, 0, 0.1, 0.13, 0.25, 0, 0, 1, 1, 0.9));
  }
  if (avec(a, "bonnet")) {
    f.push(forme(new SphereGeometry(0.242, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), c2, 0, 0.03, -0.005, -0.12, 0, 0, 1, 1.12, 1));
    f.push(forme(new CylinderGeometry(0.246, 0.246, 0.07, 24, 1, true), assombrir(c2, 0.85), 0, 0.05, -0.01, -0.12));
  }
  if (avec(a, "bob")) {
    f.push(forme(new CylinderGeometry(0.19, 0.235, 0.15, 24), c2, 0, 0.14, -0.01, -0.08));
    f.push(forme(new CylinderGeometry(0.235, 0.33, 0.05, 28, 1, true), c2, 0, 0.055, -0.01, -0.08));
  }
  if (avec(a, "bandeau")) f.push(forme(new TorusGeometry(0.221, 0.018, 8, 28), c2, 0, 0.1, -0.01, Math.PI / 2 - 0.22));
  if (avec(a, "casque")) {
    f.push(forme(new TorusGeometry(0.235, 0.02, 8, 24, Math.PI), "#20242B", 0, 0.02, 0));
    f.push(forme(new CylinderGeometry(0.06, 0.06, 0.05, 16), "#20242B", -0.235, 0.0, 0, 0, 0, Math.PI / 2));
    f.push(forme(new CylinderGeometry(0.06, 0.06, 0.05, 16), "#20242B", 0.235, 0.0, 0, 0, 0, Math.PI / 2));
  }
  if (avec(a, "lunettes")) {
    f.push(forme(new TorusGeometry(0.045, 0.008, 6, 20), "#15181D", -0.075, 0.03, 0.2));
    f.push(forme(new TorusGeometry(0.045, 0.008, 6, 20), "#15181D", 0.075, 0.03, 0.2));
    f.push(forme(new BoxGeometry(0.05, 0.01, 0.01), "#15181D", 0, 0.035, 0.205));
  }
  if (avec(a, "lunettes-soleil")) {
    for (const x of [-0.075, 0.075]) f.push(forme(new CylinderGeometry(0.048, 0.048, 0.012, 20), "#0E1116", x, 0.028, 0.21, Math.PI / 2, 0, 0, 1.1, 1, 0.9));
    f.push(forme(new BoxGeometry(0.06, 0.012, 0.012), "#0E1116", 0, 0.038, 0.212));
  }
  if (avec(a, "boucles")) {
    for (const x of [-0.214, 0.214]) {
      f.push(forme(new TorusGeometry(0.022, 0.005, 6, 14), "#D4AF37", x, -0.075, 0.01, 0, Math.PI / 2, 0));
    }
  }
  return fusion(f);
}

function yeux(a) {
  const f = [];
  for (const x of [-0.075, 0.075]) {
    f.push(forme(new SphereGeometry(0.036, 14, 12), "#FFFFFF", x, 0.02, 0.182, 0, 0, 0, 1, 1.15, 0.6));
    f.push(forme(new SphereGeometry(0.024, 12, 10), a.yeux || "#15100C", x, 0.018, 0.198, 0, 0, 0, 1, 1.15, 0.6));
    f.push(forme(new SphereGeometry(0.012, 10, 8), "#0A0706", x, 0.018, 0.207, 0, 0, 0, 1, 1.15, 0.6));   // pupille
    f.push(forme(new SphereGeometry(0.008, 8, 6), "#FFFFFF", x + 0.009, 0.03, 0.212));
  }
  return fusion(f);
}

// Les tissus a motifs (rayures, carreaux, wax) : une petite image qui se repete, partagee entre avatars.
const MOTIFS = new Map();
function materiauMotif(motif, c1, c2) {
  const cle = `${motif}${c1}${c2}`;
  if (MOTIFS.has(cle)) return MOTIFS.get(cle);
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = c1;
  g.fillRect(0, 0, 128, 128);
  if (motif === "rayures") {
    g.fillStyle = c2;
    for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 12);
  } else if (motif === "carreaux") {
    g.globalAlpha = 0.55;
    g.fillStyle = c2;
    for (let i = 0; i < 128; i += 32) { g.fillRect(i, 0, 11, 128); g.fillRect(0, i, 128, 11); }
    g.globalAlpha = 1;
  } else {
    // wax : des cercles concentriques, des losanges et des points, en deux couleurs et une nuance
    const c3 = `#${new Color(c1).lerp(new Color(c2), 0.5).getHexString()}`;
    for (const [x, y] of [[32, 32], [96, 96]]) {
      for (const [r, coul] of [[27, c2], [21, c1], [15, c3], [9, c2], [4, c1]]) {
        g.fillStyle = coul;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    for (const [x, y] of [[96, 32], [32, 96]]) {
      for (const [r, coul] of [[24, c3], [15, c2], [7, c1]]) {
        g.fillStyle = coul;
        g.beginPath();
        g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y);
        g.fill();
      }
    }
    g.fillStyle = c2;
    for (let i = 0; i < 128; i += 16) for (const [x, y] of [[i, 64], [64, i]]) { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  if (motif === "rayures") t.repeat.set(1, 1.5);
  else t.repeat.set(motif === "wax" ? 2 : 3, motif === "wax" ? 1.5 : 2);
  const m = new MeshLambertMaterial({ map: t });
  m.userData.partage = true;
  MOTIFS.set(cle, m);
  return m;
}

function buste(a, k) {
  const g = new Group();
  const f = [];
  const t = a.tenue;
  const haut = t === "costume" ? "#15171C" : t === "boubou" ? a.couleur2 : a.couleurTenue;
  const c2 = a.couleur2 || "#F4F4F2";
  const motif = a.motif !== "uni" && t !== "costume";
  const za = 0.117 * k.p;                                           // le devant du torse
  // le torse : uni (fusionne avec le reste) ou dans un tissu a motif (sa propre matiere)
  if (motif && t !== "boubou") {
    const geo = new CapsuleGeometry(0.17, 0.2, 6, 18);
    geo.scale(1.08 * k.l, 1, 0.68 * k.p);
    geo.translate(0, 0.24, 0);
    g.add(new Mesh(geo, materiauMotif(a.motif, a.couleurTenue, c2)));
  } else f.push(forme(new CapsuleGeometry(0.17, 0.2, 6, 18), haut, 0, 0.24, 0, 0, 0, 0, 1.08 * k.l, 1, 0.68 * k.p));
  f.push(forme(new CylinderGeometry(0.06, 0.07, 0.1, 12), a.peau, 0, 0.5, 0)); // cou
  if (t === "costume") {
    f.push(forme(new BoxGeometry(0.1, 0.3, 0.02), "#F4F4F2", 0, 0.34, za - 0.005, 0.12));        // chemise
    f.push(forme(new BoxGeometry(0.035, 0.25, 0.012), a.couleurTenue === "#15171C" ? "#0B0C0F" : a.couleurTenue, 0, 0.31, za + 0.008, 0.12)); // cravate
    f.push(forme(new BoxGeometry(0.05, 0.03, 0.02), "#F4F4F2", -0.035, 0.475, 0.07, 0, 0, 0.5));
    f.push(forme(new BoxGeometry(0.05, 0.03, 0.02), "#F4F4F2", 0.035, 0.475, 0.07, 0, 0, -0.5));
  }
  if (t === "chemise") {
    f.push(forme(new BoxGeometry(0.02, 0.32, 0.01), assombrir(a.couleurTenue, 0.75), 0, 0.3, za + 0.001)); // boutonniere
    f.push(forme(new BoxGeometry(0.07, 0.03, 0.02), assombrir(a.couleurTenue, 0.85), -0.04, 0.47, 0.07, 0, 0, 0.5));
    f.push(forme(new BoxGeometry(0.07, 0.03, 0.02), assombrir(a.couleurTenue, 0.85), 0.04, 0.47, 0.07, 0, 0, -0.5));
  }
  if (t === "polo") {
    f.push(forme(new TorusGeometry(0.075, 0.02, 6, 18), assombrir(a.couleurTenue, 0.85), 0, 0.465, 0.01, Math.PI / 2 - 0.35));   // col
    for (const y of [0.42, 0.38]) f.push(forme(new SphereGeometry(0.009, 8, 6), c2, 0, y, za));
  }
  if (t === "sweat") f.push(forme(new TorusGeometry(0.1, 0.045, 8, 16, Math.PI * 1.2), a.couleurTenue, 0, 0.47, -0.05, Math.PI / 2 - 0.4, 0, Math.PI * 0.9));
  if (t === "veste") {
    // blouson ouvert sur un t-shirt, revers du col
    f.push(forme(new BoxGeometry(0.11, 0.33, 0.02), c2, 0, 0.27, za - 0.004));
    f.push(forme(new BoxGeometry(0.045, 0.16, 0.015), assombrir(a.couleurTenue, 0.8), -0.06, 0.4, za + 0.004, 0, 0, -0.3));
    f.push(forme(new BoxGeometry(0.045, 0.16, 0.015), assombrir(a.couleurTenue, 0.8), 0.06, 0.4, za + 0.004, 0, 0, 0.3));
  }
  if (t === "maillot") {
    // col en V et bandes sur les cotes
    f.push(forme(new BoxGeometry(0.075, 0.014, 0.012), c2, -0.028, 0.44, za + 0.002, 0, 0, -0.9));
    f.push(forme(new BoxGeometry(0.075, 0.014, 0.012), c2, 0.028, 0.44, za + 0.002, 0, 0, 0.9));
    for (const x of [-1, 1]) f.push(forme(new BoxGeometry(0.02, 0.3, 0.1 * k.p), c2, x * 0.18 * k.l, 0.25, 0));
  }
  if (t === "robe") {
    if (motif) {
      const geo = new ConeGeometry(0.28, 0.42, 20, 1, true);
      geo.translate(0, -0.1, 0);
      g.add(new Mesh(geo, materiauMotif(a.motif, a.couleurTenue, c2)));
    } else f.push(forme(new ConeGeometry(0.28, 0.42, 20, 1, true), a.couleurTenue, 0, -0.1, 0));
  }
  if (t === "boubou") {
    // la longue tunique jusqu'aux mollets, souvent en wax ; l'encolure brodee
    const geo = new CylinderGeometry(0.2 * k.l, 0.34 * k.l, 0.95, 22, 1, true);
    geo.translate(0, -0.11, 0);
    g.add(new Mesh(geo, motif ? materiauMotif(a.motif, a.couleurTenue, c2) : new MeshLambertMaterial({ color: a.couleurTenue })));
    f.push(forme(new TorusGeometry(0.075, 0.012, 6, 18), a.couleurTenue, 0, 0.465, 0.02, Math.PI / 2 - 0.35));
  }
  if (a.accessoire === "foulard" || a.accessoire2 === "foulard") f.push(forme(new TorusGeometry(0.085, 0.035, 8, 18), "#C0392B", 0, 0.47, 0, Math.PI / 2));
  if (avec(a, "collier")) {
    f.push(forme(new TorusGeometry(0.08, 0.007, 6, 22), "#D4AF37", 0, 0.45, 0.03, Math.PI / 2 - 0.5));
    f.push(forme(new SphereGeometry(0.016, 10, 8), "#D4AF37", 0, 0.405, za - 0.01));
  }
  if (avec(a, "sac")) {
    f.push(forme(new BoxGeometry(0.25, 0.3, 0.11), c2, 0, 0.28, -0.1 * k.p - 0.07));
    for (const x of [-0.08, 0.08]) f.push(forme(new BoxGeometry(0.03, 0.34, 0.02), assombrir(c2, 0.7), x, 0.3, za + 0.004));
  }
  g.add(fusion(f));
  return g;
}

function bras(a, cote, k) {
  const f = [];
  const t = a.tenue;
  const manche = t === "costume" ? "#15171C" : t === "debardeur" ? a.peau : t === "boubou" && a.motif === "uni" ? a.couleurTenue : t === "boubou" ? a.couleur2 : a.couleurTenue;
  const longue = ["sweat", "chemise", "costume", "veste", "boubou"].includes(t);
  const large = t === "boubou";
  const e = k.bras;
  f.push(forme(new CapsuleGeometry(large ? 0.075 : 0.058, 0.2, 4, 12), manche, 0, -0.14, 0, 0, 0, 0, e, 1, e));
  f.push(forme(new CapsuleGeometry(large ? 0.068 : 0.05, 0.18, 4, 12), longue ? manche : a.peau, 0, -0.36, 0.02, 0.1, 0, 0, e, 1, e));
  if (t === "costume") f.push(forme(new CylinderGeometry(0.052, 0.052, 0.03, 12), "#F4F4F2", 0, -0.46, 0.03));
  if (t === "maillot") f.push(forme(new TorusGeometry(0.058 * e, 0.01, 6, 14), a.couleur2 || "#F4F4F2", 0, -0.24, 0, Math.PI / 2));
  f.push(forme(new SphereGeometry(0.055, 12, 10), a.peau, 0, -0.5, 0.035));
  if (cote === -1 && avec(a, "montre")) {
    f.push(forme(new CylinderGeometry(0.056 * e, 0.056 * e, 0.03, 14), "#2B2F36", 0, -0.43, 0.025));
    f.push(forme(new CylinderGeometry(0.018, 0.018, 0.012, 12), "#D4AF37", 0, -0.43, 0.025 + 0.056 * e, Math.PI / 2));
  }
  const m = fusion(f);
  m.position.set(cote * 0.225 * k.epaules, 0.47, 0);
  return m;
}

// Un verre de jus : paroi transparente, jus colore (son niveau baisse a chaque gorgee).
const VITRE = new MeshLambertMaterial({ color: "#DDEEF7", transparent: true, opacity: 0.35, depthWrite: false });
function verre(couleur) {
  const g = new Group();
  const jus = new Mesh(new CylinderGeometry(0.04, 0.034, 0.1, 14), new MeshLambertMaterial({ color: couleur }));
  jus.geometry.translate(0, 0.05, 0);        // le niveau baisse depuis le fond
  jus.position.y = -0.055;
  const paroi = new Mesh(new CylinderGeometry(0.046, 0.038, 0.13, 16, 1, true), VITRE);
  g.add(jus, paroi);
  g.userData.jus = jus;
  return g;
}

// Une fourchette avec sa bouchee (geste « manger ») : un manche, trois dents, un morceau de la couleur du plat.
function fourchette(couleur) {
  const g = new Group();
  const manche = new Mesh(new CylinderGeometry(0.008, 0.01, 0.15, 6), new MeshLambertMaterial({ color: "#C9CED6" }));
  manche.rotation.x = Math.PI / 2;
  const dents = new Mesh(new BoxGeometry(0.036, 0.004, 0.04), new MeshLambertMaterial({ color: "#C9CED6" }));
  dents.position.z = 0.092;
  const morceau = new Mesh(new SphereGeometry(0.02, 8, 6), new MeshLambertMaterial({ color: couleur }));
  morceau.position.set(0, 0.016, 0.098);
  g.add(manche, dents, morceau);
  g.userData.morceau = morceau;
  return g;
}

// Gestes a deux, et deux petites fonctions d'animation (entree et sortie en douceur).
const DUO = new Set(["calin", "bise", "poignee", "check", "gifle", "gifle-recue"]);
const lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const enveloppe = (u, entree, sortie) => lisse(u / entree) * lisse((1 - u) / sortie);

// La chasuble d'equipe (mini-foot, basket) : une toile ouverte par-dessus la tenue, partagee par couleur.
const GEO_CHASUBLE = new CylinderGeometry(0.2, 0.19, 0.34, 18, 1, true).scale(1.12, 1, 0.74);
const CHASUBLES = new Map();
function materiauChasuble(couleur) {
  if (!CHASUBLES.has(couleur)) CHASUBLES.set(couleur, new MeshLambertMaterial({ color: couleur, side: DoubleSide }));
  return CHASUBLES.get(couleur);
}

// Un haltere court : barre chromee et deux disques, tenu en travers de la main.
const METAL = new MeshLambertMaterial({ color: "#B8BEC6" });
const FONTE = new MeshLambertMaterial({ color: "#22252B" });
function haltere() {
  const g = new Group();
  const barre = new Mesh(new CylinderGeometry(0.013, 0.013, 0.26, 8), METAL);
  barre.rotation.z = Math.PI / 2;
  g.add(barre);
  for (const x of [-0.1, 0.1]) {
    const disque = new Mesh(new CylinderGeometry(0.05, 0.05, 0.04, 14), FONTE);
    disque.rotation.z = Math.PI / 2;
    disque.position.x = x;
    g.add(disque);
  }
  return g;
}

function jambe(a, cote, k) {
  const f = [];
  const robe = a.tenue === "robe";
  const jupe = a.typeBas === "jupe" && !robe && a.tenue !== "boubou";
  const short = a.typeBas === "short" && !robe;
  const e = k.jambes;
  f.push(forme(new CapsuleGeometry(0.075, 0.26, 4, 12), robe || jupe ? a.peau : a.bas, 0, -0.18, 0, 0, 0, 0, e, 1, e));
  f.push(forme(new CapsuleGeometry(0.066, 0.2, 4, 12), robe || jupe || short ? a.peau : a.bas, 0, -0.43, 0, 0, 0, 0, e, 1, e));
  // chaussures (des baskets : semelle claire, ou foncee sous des chaussures blanches)
  const chaussures = a.chaussures || "#1B1D22";
  f.push(forme(new CapsuleGeometry(0.068, 0.1, 4, 12), chaussures, 0, -0.59, 0.05, Math.PI / 2, 0, 0, 1.05, 1, 0.85));
  f.push(forme(new BoxGeometry(0.135, 0.022, 0.24), chaussures === "#F4F4F2" ? "#3A3F47" : "#F4F4F2", 0, -0.645, 0.05));
  const m = fusion(f);
  m.position.set(cote * 0.095 * e, 0.66, 0);
  return m;
}

// La jupe : attachee au bassin (elle ne suit pas les jambes).
function jupe(a, k) {
  return fusion([forme(new CylinderGeometry(0.19 * k.l, 0.27 * k.l, 0.32, 22, 1, true), a.bas, 0, 0.52, 0)]);
}

// ---------------------------------------------------------------- etiquettes et bulles
const cacheTextes = new Map();

function etiquette(nom, couleur, badge) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 112;
  const g = c.getContext("2d");
  g.font = "700 40px \"Bricolage Grotesque\", \"Segoe UI\", Arial, sans-serif";
  const texte = badge ? `${nom} · ${badge}` : nom;
  const l = Math.min(500, g.measureText(texte).width + 74);
  const x = (512 - l) / 2;
  g.fillStyle = "rgba(8, 21, 39, 0.78)";
  g.beginPath();
  g.roundRect ? g.roundRect(x, 18, l, 70, 35) : g.rect(x, 18, l, 70);
  g.fill();
  g.fillStyle = couleur;
  g.beginPath();
  g.arc(x + 34, 53, 11, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = badge ? "#FFD479" : "#FFFFFF";
  g.textBaseline = "middle";
  g.fillText(texte, x + 54, 55, l - 70);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  const s = new Sprite(new SpriteMaterial({ map: t, depthWrite: false, toneMapped: false }));
  s.scale.set(1.6, 0.35, 1);
  s.position.y = 1.95;
  s.renderOrder = 5;
  return s;
}

function dessinerBulle(texte) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");
  g.font = "600 34px \"Bricolage Grotesque\", \"Segoe UI\", Arial, sans-serif";
  const mots = texte.split(" ");
  const lignes = [];
  let ligne = "";
  for (const mot of mots) {
    const essai = ligne ? `${ligne} ${mot}` : mot;
    if (g.measureText(essai).width > 440 && ligne) { lignes.push(ligne); ligne = mot; } else ligne = essai;
  }
  if (ligne) lignes.push(ligne);
  const visibles = lignes.slice(0, 4);
  if (lignes.length > 4) visibles[3] += "…";
  const l = Math.min(490, Math.max(...visibles.map((x) => g.measureText(x).width)) + 44);
  const h = visibles.length * 42 + 30;
  const x = (512 - l) / 2;
  const y = 236 - h - 18;
  g.fillStyle = "#FFFFFF";
  g.strokeStyle = "rgba(13, 34, 64, 0.25)";
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect ? g.roundRect(x, y, l, h, 22) : g.rect(x, y, l, h);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(256 - 14, y + h - 1);
  g.lineTo(256, 250);
  g.lineTo(256 + 14, y + h - 1);
  g.fill();
  g.fillStyle = "#0D2240";
  g.textBaseline = "top";
  g.textAlign = "center";
  visibles.forEach((t, i) => g.fillText(t, 256, y + 16 + i * 42));
  return c;
}

let ombreTexture = null;
function ombre() {
  if (!ombreTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const d = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    d.addColorStop(0, "rgba(0,0,0,0.55)");
    d.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = d;
    g.fillRect(0, 0, 64, 64);
    ombreTexture = new CanvasTexture(c);
  }
  const m = new Mesh(new PlaneGeometry(0.9, 0.9), new MeshBasicMaterial({ map: ombreTexture, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.065;
  m.renderOrder = 1;
  return m;
}

// ---------------------------------------------------------------- l'avatar complet
// Les grimaces : un visage qui apparait au-dessus de la tete (lisible de loin, meme sur telephone).
const GRIMACES = {
  "grimace-langue": "😜", "grimace-surpris": "😮", "grimace-colere": "😡", "grimace-triste": "😢", "grimace-rire": "😂",
  "grimace-peur": "😱", "grimace-degout": "🤢", "grimace-clin": "😉", "grimace-bisou": "😘", "grimace-fier": "😎",
  "grimace-fatigue": "😴", "grimace-amour": "😍", coeur: "❤️", rire: "🤣", gifle: "💥", calin: "🤗", bise: "😘", check: "🙌", poignee: "🤝",
};
const SEULEMENT_VISAGE = new Set(Object.keys(GRIMACES).filter((k) => k.startsWith("grimace") || k === "rire" || k === "coeur"));

function spriteEmoji(emoji) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  g.font = '96px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(emoji, 64, 70);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  const s = new Sprite(new SpriteMaterial({ map: t, depthWrite: false, transparent: true, toneMapped: false }));
  s.scale.set(0.7, 0.7, 1);
  s.renderOrder = 7;
  return s;
}

let haloTex = null;
function haloTexture() {
  if (haloTex) return haloTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  const d = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  d.addColorStop(0, "rgba(255, 214, 90, 0.6)");
  d.addColorStop(1, "rgba(255, 214, 90, 0)");
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 128);
  haloTex = new CanvasTexture(c);
  haloTex.colorSpace = SRGBColorSpace;
  return haloTex;
}

// L'aura de l'admin : anneau dore au sol, halo, etincelles qui montent, couronne qui tourne.
function aura() {
  const g = new Group();
  const anneau = new Mesh(new TorusGeometry(0.62, 0.035, 8, 48), new MeshBasicMaterial({ color: "#FFD24A", transparent: true, opacity: 0.9, toneMapped: false }));
  anneau.rotation.x = -Math.PI / 2;
  anneau.position.y = 0.04;
  g.add(anneau);
  const halo = new Mesh(new PlaneGeometry(1.8, 1.8), new MeshBasicMaterial({ map: haloTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.035;
  g.add(halo);
  const etincelles = [];
  for (let i = 0; i < 16; i++) {
    const e = new Mesh(new SphereGeometry(0.026, 6, 4), new MeshBasicMaterial({ color: i % 2 ? "#FFF3B0" : "#FFD24A", transparent: true, toneMapped: false }));
    e.userData = { a: Math.random() * 6.28, v: 0.4 + Math.random() * 0.6, h: Math.random() };
    g.add(e);
    etincelles.push(e);
  }
  const couronne = new Group();
  const or = new MeshLambertMaterial({ color: "#F2C94C", emissive: "#7A5A08" });
  couronne.add(new Mesh(new CylinderGeometry(0.17, 0.19, 0.08, 16, 1, true), or));
  for (let k = 0; k < 5; k++) {
    const pic = new Mesh(new ConeGeometry(0.035, 0.1, 6), or);
    pic.position.set(Math.cos((k / 5) * 6.28) * 0.17, 0.08, Math.sin((k / 5) * 6.28) * 0.17);
    couronne.add(pic);
  }
  couronne.position.y = 1.74;
  g.add(couronne);
  return {
    groupe: g,
    maj(t) {
      anneau.material.opacity = 0.65 + Math.sin(t * 3) * 0.25;
      halo.rotation.z = t * 0.4;
      for (const e of etincelles) {
        const u = e.userData;
        const h = (u.h + t * u.v * 0.35) % 1;
        e.position.set(Math.cos(u.a + t * 0.8) * 0.55, h * 2.1, Math.sin(u.a + t * 0.8) * 0.55);
        e.material.opacity = 1 - h;
      }
      couronne.rotation.y = t * 0.8;
    },
  };
}

// ---------------------------------------------------------------- les personnages (costumes complets)
// Chaque personnage change d'abord la tenue (couleurs, coupe), puis ajoute ses pieces : couvre-chef, cape,
// armure, objets en main. Ce sont des creations originales de Libertia (aucun personnage de marque).
const HABITS = {
  ninja: { tenue: "sweat", motif: "uni", couleurTenue: "#15171C", couleur2: "#C0392B", bas: "#15171C", typeBas: "pantalon", chaussures: "#1B1D22" },
  astronaute: { tenue: "veste", motif: "uni", couleurTenue: "#E9EDF2", couleur2: "#2D9CF6", bas: "#E9EDF2", typeBas: "pantalon", chaussures: "#F4F4F2" },
  "super-heros": { tenue: "maillot", motif: "uni", typeBas: "pantalon" },
  chevalier: { tenue: "sweat", motif: "uni", couleurTenue: "#9AA3AD", couleur2: "#C0392B", bas: "#7F8C8D", typeBas: "pantalon", chaussures: "#5B4636" },
  pirate: { tenue: "chemise", motif: "rayures", couleurTenue: "#F4F4F2", couleur2: "#C0392B", bas: "#2E2E2E", typeBas: "pantalon", chaussures: "#8B5A2B" },
  robot: { peau: "#9AA3AD", tenue: "tshirt", motif: "uni", couleurTenue: "#AEB6BF", couleur2: "#22D3EE", bas: "#7F8C8D", typeBas: "pantalon", chaussures: "#5B5F66", cheveux: "chauve", barbe: "aucune" },
  footballeur: { tenue: "maillot", motif: "uni", typeBas: "short", chaussures: "#F1C40F" },
  magicien: { tenue: "boubou", motif: "uni", couleurTenue: "#4B2A7B", couleur2: "#FBBF24", barbe: "pleine", couleurCheveux: "#EDEDED", cheveux: "long" },
  cowboy: { tenue: "chemise", motif: "carreaux", couleurTenue: "#C0392B", couleur2: "#F4F4F2", bas: "#2F5D8A", typeBas: "pantalon", chaussures: "#8B5A2B" },
  justicier: { tenue: "sweat", motif: "uni", couleurTenue: "#262A33", couleur2: "#C9CED6", bas: "#262A33", typeBas: "pantalon", chaussures: "#15171C" },
  acrobate: { tenue: "maillot", motif: "uni", typeBas: "pantalon" },
  savant: { tenue: "chemise", motif: "uni", couleurTenue: "#9CC3E6", couleur2: "#34D399", bas: "#5B4636", typeBas: "pantalon", chaussures: "#3B2A1E", cheveux: "chauve", couleurCheveux: "#DADDE2" },
  aventurier: { tenue: "sweat", motif: "uni", typeBas: "short", chaussures: "#F4F4F2" },
  // personnages fantastiques (creations originales, facon dessin anime)
  dragon: { tenue: "sweat", motif: "uni", couleurTenue: "#2FA35A", couleur2: "#F6D365", bas: "#2FA35A", typeBas: "pantalon", chaussures: "#1E6B3A" },
  fee: { tenue: "robe", motif: "uni", couleurTenue: "#F9A8D4", couleur2: "#C4B5FD", chaussures: "#F9A8D4" },
  vampire: { tenue: "costume", motif: "uni", couleurTenue: "#8B1E3F", bas: "#15171C", typeBas: "pantalon", chaussures: "#15171C", peau: "#E8DCD8", cheveux: "court", couleurCheveux: "#1B1612" },
  zombie: { tenue: "tshirt", motif: "uni", couleurTenue: "#7F8C8D", bas: "#5B4636", typeBas: "pantalon", chaussures: "#3B2A1E", peau: "#8DB580", cheveux: "court", couleurCheveux: "#3B2A1E", barbe: "aucune" },
  elfe: { tenue: "sweat", motif: "uni", couleurTenue: "#2E7D4F", couleur2: "#C9A227", bas: "#5B4636", typeBas: "pantalon", chaussures: "#5B4636", cheveux: "long", couleurCheveux: "#D9B26A" },
  sorciere: { tenue: "robe", motif: "uni", couleurTenue: "#7C3AED", couleur2: "#22C55E", chaussures: "#15171C", cheveux: "long", couleurCheveux: "#1B1612" },
  extraterrestre: { tenue: "veste", motif: "uni", couleurTenue: "#C9CED6", couleur2: "#22D3EE", bas: "#C9CED6", typeBas: "pantalon", chaussures: "#9AA3AD", peau: "#7BD389", cheveux: "chauve", barbe: "aucune" },
  licorne: { tenue: "sweat", motif: "uni", couleurTenue: "#F8F5FF", couleur2: "#F9A8D4", bas: "#F8F5FF", typeBas: "pantalon", chaussures: "#C4B5FD" },
  squelette: { tenue: "sweat", motif: "uni", couleurTenue: "#15171C", couleur2: "#F4F4F2", bas: "#15171C", typeBas: "pantalon", chaussures: "#15171C", peau: "#F1EEE6", cheveux: "chauve", barbe: "aucune" },
  chat: { tenue: "sweat", motif: "uni", couleurTenue: "#F39C12", couleur2: "#FDF2E0", bas: "#F39C12", typeBas: "pantalon", chaussures: "#FDF2E0" },
  princesse: { tenue: "robe", motif: "uni", couleurTenue: "#A78BFA", couleur2: "#FBBF24", chaussures: "#FBBF24", cheveux: "long" },
};
const COUVRE_CHEF = new Set(["ninja", "astronaute", "chevalier", "pirate", "robot", "magicien", "cowboy", "justicier", "acrobate", "savant", "aventurier", "dragon", "elfe", "sorciere", "licorne", "chat", "princesse", "fee", "extraterrestre", "squelette"]);
function habiller(a) {
  const h = HABITS[a.costume];
  if (!h) return a;
  const r = { ...a, ...h };
  if (a.costume === "super-heros") r.bas = a.couleurTenue;                 // un collant de la couleur du costume
  if (a.costume === "footballeur") r.bas = a.couleur2 || "#F4F4F2";
  if (a.costume === "acrobate") r.bas = a.couleurTenue;
  if (a.costume === "aventurier") r.bas = "#5B4636";
  // sous une capuche, les cheveux restent courts (rien ne depasse de la combinaison)
  if (["ninja", "dragon", "licorne", "chat", "elfe"].includes(a.costume)) r.cheveux = "court";
  if (COUVRE_CHEF.has(a.costume)) {                                          // pas de bonnet sous un casque
    const tete = new Set(["casquette", "casque", "bonnet", "bob", "bandeau", "lunettes", "lunettes-soleil"]);
    if (tete.has(r.accessoire)) r.accessoire = "aucun";
    if (tete.has(r.accessoire2)) r.accessoire2 = "aucun";
  }
  return r;
}
const MAT_CASQUE = new MeshLambertMaterial({ color: "#CFE8FF", transparent: true, opacity: 0.28, depthWrite: false });
const MAT_YEUX_ROBOT = new MeshBasicMaterial({ color: "#22D3EE" });
MAT_CASQUE.userData.partage = true;       // partages entre tous les avatars : jamais liberes
MAT_YEUX_ROBOT.userData.partage = true;
// Les pieces sur la tete (centre de la tete = origine).
function costumeTete(a) {
  const f = [];
  const g = new Group();
  const c2 = a.couleur2 || "#C0392B";
  switch (a.costume) {
    case "ninja":
      f.push(forme(new SphereGeometry(0.226, 24, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), "#15171C", 0, 0.0, 0.004));   // cagoule du bas
      f.push(forme(new SphereGeometry(0.232, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), "#15171C", 0, 0.012, -0.01, -0.12));      // et du haut
      f.push(forme(new TorusGeometry(0.228, 0.02, 8, 28), c2, 0, 0.1, -0.01, Math.PI / 2 - 0.18));
      for (const x of [-0.04, 0.04]) f.push(forme(new BoxGeometry(0.04, 0.24, 0.012), c2, x, -0.02, -0.235, 0.25, 0, x * 4));
      break;
    case "astronaute": {
      const bulle = new Mesh(new SphereGeometry(0.33, 28, 20), MAT_CASQUE);
      bulle.position.y = 0.02;
      g.add(bulle);
      f.push(forme(new TorusGeometry(0.24, 0.045, 10, 28), "#E9EDF2", 0, -0.25, 0, Math.PI / 2));
      f.push(forme(new SphereGeometry(0.03, 10, 8), "#F59E0B", 0, 0.33, 0.06));
      break;
    }
    case "super-heros":
      f.push(forme(new SphereGeometry(0.228, 26, 4, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.4, Math.PI * 0.13), "#15171C", 0, 0, 0.002));   // loup sur les yeux
      break;
    case "chevalier":
      f.push(forme(new CylinderGeometry(0.255, 0.25, 0.4, 24), "#AEB6BF", 0, 0.03, 0));
      f.push(forme(new SphereGeometry(0.255, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), "#AEB6BF", 0, 0.23, 0));
      f.push(forme(new BoxGeometry(0.3, 0.035, 0.06), "#15171C", 0, 0.04, 0.24));                        // la fente de la visiere
      f.push(forme(new BoxGeometry(0.02, 0.2, 0.05), "#15171C", 0, -0.06, 0.25));
      f.push(forme(orienter(new CapsuleGeometry(0.035, 0.22, 4, 8), 0, 0.6, -0.8), c2, 0, 0.5, -0.08)); // le panache
      break;
    case "pirate":
      f.push(forme(new CylinderGeometry(0.34, 0.34, 0.03, 3), "#1B1612", 0, 0.14, -0.01, 0, Math.PI, 0));     // tricorne
      f.push(forme(new CylinderGeometry(0.18, 0.24, 0.17, 20), "#1B1612", 0, 0.23, -0.01));
      f.push(forme(new CylinderGeometry(0.2, 0.2, 0.03, 20), "#D4AF37", 0, 0.16, -0.01));
      f.push(forme(new CylinderGeometry(0.052, 0.052, 0.015, 16), "#0B0C0F", 0.075, 0.03, 0.212, Math.PI / 2));  // cache-oeil
      f.push(forme(new TorusGeometry(0.222, 0.006, 6, 28), "#0B0C0F", 0, 0.05, 0, Math.PI / 2 - 0.2, 0, -0.35));
      break;
    case "robot":
      f.push(forme(new BoxGeometry(0.46, 0.44, 0.44), "#9AA3AD", 0, 0.01, 0));
      f.push(forme(new BoxGeometry(0.3, 0.06, 0.02), "#2B2F36", 0, -0.1, 0.225));                          // grille de la bouche
      f.push(forme(new CylinderGeometry(0.012, 0.012, 0.18, 8), "#5B5F66", 0, 0.32, 0));
      f.push(forme(new SphereGeometry(0.035, 10, 8), "#E53E3E", 0, 0.42, 0));
      for (const x of [-0.24, 0.24]) f.push(forme(new CylinderGeometry(0.05, 0.05, 0.04, 14), "#5B5F66", x, 0.01, 0, 0, 0, Math.PI / 2));
      for (const x of [-0.09, 0.09]) {
        const oeil = new Mesh(new BoxGeometry(0.08, 0.05, 0.02), MAT_YEUX_ROBOT);
        oeil.position.set(x, 0.05, 0.225);
        g.add(oeil);
      }
      break;
    case "magicien":
      f.push(forme(new CylinderGeometry(0.34, 0.34, 0.025, 28), a.couleurTenue, 0, 0.14, -0.01, -0.1));
      f.push(forme(new ConeGeometry(0.21, 0.55, 24), a.couleurTenue, 0, 0.42, -0.04, -0.12));
      f.push(forme(new CylinderGeometry(0.212, 0.212, 0.04, 24), c2, 0, 0.17, -0.015, -0.1));
      for (const [x, y, z] of [[0.1, 0.35, 0.1], [-0.08, 0.48, 0.05], [0.04, 0.58, 0.02]]) f.push(forme(new OctahedronGeometry(0.025), c2, x, y, z));
      break;
    case "justicier":
      // une cagoule sombre qui laisse voir le bas du visage, et deux petites pointes
      f.push(forme(new SphereGeometry(0.232, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), "#262A33", 0, 0.004, -0.004));
      f.push(forme(new SphereGeometry(0.234, 26, 4, Math.PI * 0.1, Math.PI * 0.8, Math.PI * 0.4, Math.PI * 0.14), "#262A33", 0, 0, 0.002));
      for (const x of [-0.12, 0.12]) f.push(forme(new ConeGeometry(0.035, 0.12, 8), "#262A33", x, 0.23, -0.02, 0, 0, x * -1.2));
      break;
    case "acrobate":
      // un masque integral de la couleur du costume, une bande de visiere sombre sur les yeux
      f.push(forme(new SphereGeometry(0.228, 28, 20), a.couleurTenue, 0, 0, 0.002, 0, 0, 0, 1, 1.02, 0.99));
      f.push(forme(new SphereGeometry(0.232, 26, 4, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.4, Math.PI * 0.12), "#15171C", 0, 0, 0.004));
      f.push(forme(new BoxGeometry(0.03, 0.34, 0.02), c2, 0, 0.0, 0.215, 0.05));
      break;
    case "savant":
      // cheveux blancs en petard, lunettes de protection sur le front
      for (let i = 0; i < 11; i++) {
        const ang = (i / 11) * Math.PI * 2;
        if (Math.sin(ang) > 0.6) continue;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        f.push(forme(orienter(new ConeGeometry(0.05, 0.2, 7), dx, 0.9, dz), "#DADDE2", dx * 0.17, 0.12, dz * 0.17 - 0.03));
      }
      f.push(forme(new SphereGeometry(0.226, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), "#DADDE2", 0, 0.012, -0.02, -0.25));
      f.push(forme(new TorusGeometry(0.224, 0.014, 6, 26), "#3A3F47", 0, 0.1, 0, Math.PI / 2 - 0.2));
      for (const x of [-0.075, 0.075]) f.push(forme(new CylinderGeometry(0.05, 0.05, 0.04, 16), "#F59E0B", x, 0.12, 0.2, Math.PI / 2 - 0.2));
      break;
    case "aventurier":
      // casquette a l'envers
      f.push(forme(new SphereGeometry(0.235, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), a.couleur2 || "#F4F4F2", 0, 0.03, 0));
      f.push(forme(new CylinderGeometry(0.16, 0.16, 0.015, 20, 1, false, -Math.PI / 2, Math.PI), a.couleur2 || "#F4F4F2", 0, 0.1, -0.13, -0.25, Math.PI, 0, 1, 1, 0.9));
      break;
    case "dragon":
    case "licorne":
    case "chat": {
      // une capuche de combinaison (le visage reste visible), puis cornes, corne doree ou oreilles
      const capuche = a.costume === "dragon" ? "#2FA35A" : a.costume === "licorne" ? "#F8F5FF" : "#F39C12";
      f.push(forme(new SphereGeometry(0.245, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.68), capuche, 0, 0.01, -0.02, -0.62));
      if (a.costume === "dragon") {
        for (const x of [-0.1, 0.1]) f.push(forme(orienter(new ConeGeometry(0.04, 0.16, 10), x * 3, 1, -0.4), "#F6D365", x, 0.24, -0.02));
        for (let i = 0; i < 4; i++) f.push(forme(orienter(new ConeGeometry(0.03, 0.08, 6), 0, 0.6, -1), "#F6D365", 0, 0.2 - i * 0.09, -0.235 + i * 0.01));
        for (const x of [-0.07, 0.07]) f.push(forme(new SphereGeometry(0.022, 10, 8), "#FFFFFF", x, 0.17, 0.17));       // les yeux de la capuche
      } else if (a.costume === "licorne") {
        f.push(forme(orienter(new ConeGeometry(0.035, 0.2, 12), 0, 1, 0.45), "#FBBF24", 0, 0.27, 0.07));
        const arc = ["#F9A8D4", "#C4B5FD", "#93C5FD", "#86EFAC", "#FDE68A"];
        for (let i = 0; i < 7; i++) f.push(forme(new SphereGeometry(0.045, 10, 8), arc[i % arc.length], 0, 0.22 - i * 0.07, -0.2 - Math.sin(i * 0.4) * 0.05));
        for (const x of [-0.13, 0.13]) f.push(forme(orienter(new ConeGeometry(0.04, 0.09, 8), x * 3, 1, 0), "#F8F5FF", x, 0.22, -0.02));
      } else {
        for (const x of [-0.13, 0.13]) {
          f.push(forme(orienter(new ConeGeometry(0.07, 0.13, 4), x * 2.2, 1, 0), "#F39C12", x, 0.23, -0.02));
          f.push(forme(orienter(new ConeGeometry(0.04, 0.08, 4), x * 2.2, 1, 0.1), "#FDF2E0", x * 0.98, 0.225, 0.0));
        }
        f.push(forme(new SphereGeometry(0.02, 10, 8), "#E57399", 0, -0.03, 0.215));                                 // le nez
        for (const s2 of [-1, 1]) for (const dy of [-0.012, 0.012]) f.push(forme(new BoxGeometry(0.11, 0.004, 0.004), "#3B2A1E", s2 * 0.1, -0.05 + dy, 0.19, 0, 0, s2 * dy * 6));
      }
      break;
    }
    case "fee":
    case "princesse":
      // un diademe (fee) ou une couronne (princesse)
      if (a.costume === "fee") {
        f.push(forme(new TorusGeometry(0.2, 0.012, 6, 28, Math.PI), "#E5E7EB", 0, 0.1, 0.01, -0.35));
        f.push(forme(new OctahedronGeometry(0.035), "#C4B5FD", 0, 0.29, 0.1, 0, 0, 0, 0.8, 1.2, 0.5));
      } else {
        f.push(forme(new CylinderGeometry(0.15, 0.13, 0.08, 16, 1, true), "#FBBF24", 0, 0.24, -0.01, -0.15));
        for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2; f.push(forme(new ConeGeometry(0.025, 0.07, 6), "#FBBF24", Math.sin(an) * 0.14, 0.31, Math.cos(an) * 0.14 - 0.02)); }
        f.push(forme(new OctahedronGeometry(0.025), "#E11D48", 0, 0.25, 0.14));
      }
      break;
    case "vampire":
      // deux crocs, des cheveux plaques en pointe sur le front
      for (const x of [-0.025, 0.025]) f.push(forme(new ConeGeometry(0.009, 0.03, 6), "#FFFFFF", x, -0.1, 0.2, Math.PI));
      f.push(forme(new ConeGeometry(0.04, 0.06, 4), "#1B1612", 0, 0.16, 0.18, Math.PI, 0, 0, 1, 1, 0.4));
      break;
    case "zombie":
      // un bandage sur le front, des cernes, une cicatrice
      f.push(forme(new TorusGeometry(0.222, 0.018, 6, 28), "#E8E1D0", 0, 0.1, 0, Math.PI / 2 - 0.25, 0, 0.12));
      for (const x of [-0.075, 0.075]) f.push(forme(new SphereGeometry(0.035, 10, 8), "#4E6B45", x, 0.0, 0.18, 0, 0, 0, 1, 0.6, 0.4));
      for (let i = 0; i < 4; i++) f.push(forme(new BoxGeometry(0.004, 0.022, 0.006), "#3B2A1E", -0.12 + i * 0.012, -0.05, 0.17));
      f.push(forme(new BoxGeometry(0.05, 0.004, 0.006), "#3B2A1E", -0.102, -0.05, 0.172));
      break;
    case "elfe":
      // une capuche pointue, des oreilles en pointe
      f.push(forme(new SphereGeometry(0.245, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), "#2E7D4F", 0, 0.01, -0.03, -0.32));
      f.push(forme(orienter(new ConeGeometry(0.12, 0.3, 14), 0, 0.5, -1), "#2E7D4F", 0, 0.12, -0.27));
      for (const x of [-1, 1]) f.push(forme(orienter(new ConeGeometry(0.03, 0.12, 8), x * 1.4, 0.8, -0.3), a.peau, x * 0.23, 0.02, -0.01));
      break;
    case "sorciere":
      // un chapeau pointu un peu tordu, une boucle verte
      f.push(forme(new CylinderGeometry(0.38, 0.38, 0.02, 28), "#1B1612", 0, 0.13, -0.01, -0.12));
      f.push(forme(new ConeGeometry(0.2, 0.42, 24), "#1B1612", 0, 0.35, -0.05, -0.18));
      f.push(forme(orienter(new ConeGeometry(0.08, 0.2, 16), 0.6, 0.6, -0.8), "#1B1612", 0.04, 0.6, -0.12));
      f.push(forme(new CylinderGeometry(0.205, 0.205, 0.045, 24), "#7C3AED", 0, 0.16, -0.015, -0.12));
      f.push(forme(new BoxGeometry(0.06, 0.05, 0.02), "#22C55E", 0, 0.16, 0.2, -0.12));
      break;
    case "extraterrestre":
      // deux antennes, de grands yeux noirs en amande
      for (const x of [-0.08, 0.08]) {
        f.push(forme(orienter(new CylinderGeometry(0.008, 0.008, 0.2, 6), x * 4, 1, 0), "#5BAF6B", x * 1.4, 0.28, 0));
        f.push(forme(new SphereGeometry(0.03, 10, 8), "#22D3EE", x * 2.6, 0.38, 0));
      }
      for (const x of [-0.08, 0.08]) f.push(forme(new SphereGeometry(0.06, 14, 10), "#0B0C0F", x, 0.03, 0.17, 0, 0, x * -4, 1.3, 0.75, 0.5));
      break;
    case "squelette":
      // un maquillage de crane : orbites, nez en coeur, dents
      for (const x of [-0.075, 0.075]) f.push(forme(new SphereGeometry(0.05, 14, 10), "#15171C", x, 0.02, 0.18, 0, 0, 0, 1, 1.05, 0.45));
      f.push(forme(new ConeGeometry(0.022, 0.035, 3), "#15171C", 0, -0.035, 0.205, Math.PI));
      f.push(forme(new BoxGeometry(0.12, 0.006, 0.01), "#15171C", 0, -0.095, 0.19));
      for (let i = 0; i < 7; i++) f.push(forme(new BoxGeometry(0.004, 0.035, 0.01), "#15171C", -0.054 + i * 0.018, -0.095, 0.192));
      break;
    case "cowboy":
      f.push(forme(new CylinderGeometry(0.4, 0.4, 0.025, 28), "#8B5A2B", 0, 0.12, -0.01, -0.08, 0, 0, 1, 1, 0.85));
      f.push(forme(new CylinderGeometry(0.19, 0.22, 0.2, 20), "#8B5A2B", 0, 0.23, -0.01, -0.08));
      f.push(forme(new CylinderGeometry(0.222, 0.222, 0.035, 20), "#3B2A1E", 0, 0.15, -0.01, -0.08));
      break;
    default:
  }
  if (f.length) g.add(fusion(f));
  return g.children.length ? g : null;
}
// Les pieces sur le torse et dans le dos (repere du buste).
function costumeCorps(a, k) {
  const f = [];
  const c2 = a.couleur2 || "#C0392B";
  const dos = -0.1 * k.p - 0.02;
  const za = 0.117 * k.p;
  switch (a.costume) {
    case "ninja":
      f.push(forme(new BoxGeometry(0.03, 0.85, 0.03), "#2B2F36", 0.02, 0.28, dos - 0.03, 0, 0, 0.7));      // katana dans le dos
      f.push(forme(new BoxGeometry(0.035, 0.2, 0.035), c2, -0.22, 0.6, dos - 0.03, 0, 0, 0.7));
      f.push(forme(new TorusGeometry(0.19 * k.l, 0.02, 6, 24), c2, 0, 0.08, 0, Math.PI / 2, 0, 0, 1, 0.7, 1));
      break;
    case "astronaute":
      f.push(forme(new BoxGeometry(0.32, 0.4, 0.16), "#E9EDF2", 0, 0.26, dos - 0.08));                       // le sac de survie
      for (const x of [-0.1, 0.1]) f.push(forme(new CylinderGeometry(0.03, 0.03, 0.34, 10), "#B8BEC6", x, 0.26, dos - 0.17));
      f.push(forme(new BoxGeometry(0.12, 0.08, 0.02), "#2D9CF6", 0.07, 0.36, za + 0.004));                   // ecusson Libertia
      break;
    case "super-heros":
      f.push(forme(new BoxGeometry(0.5, 0.95, 0.02), c2, 0, 0.02, dos - 0.02, 0.1));                         // la cape
      f.push(forme(new BoxGeometry(0.44, 0.04, 0.05), c2, 0, 0.46, dos + 0.02));
      f.push(forme(new OctahedronGeometry(0.07), "#FBBF24", 0, 0.33, za + 0.01, 0, 0, 0, 1, 1, 0.3));          // l'embleme
      f.push(forme(new TorusGeometry(0.18 * k.l, 0.022, 6, 24), "#FBBF24", 0, 0.08, 0, Math.PI / 2, 0, 0, 1, 0.7, 1));
      break;
    case "chevalier":
      f.push(forme(new CapsuleGeometry(0.18, 0.18, 6, 18), "#C9CED6", 0, 0.27, 0.01, 0, 0, 0, 1.12 * k.l, 1, 0.74 * k.p));   // cuirasse
      f.push(forme(new BoxGeometry(0.05, 0.22, 0.02), c2, 0, 0.3, za + 0.03));
      f.push(forme(new BoxGeometry(0.16, 0.05, 0.02), c2, 0, 0.34, za + 0.03));
      f.push(forme(new TorusGeometry(0.19 * k.l, 0.022, 6, 24), "#5B4636", 0, 0.08, 0, Math.PI / 2, 0, 0, 1, 0.7, 1));
      break;
    case "pirate":
      f.push(forme(new TorusGeometry(0.19 * k.l, 0.035, 6, 24), c2, 0, 0.08, 0, Math.PI / 2, 0, 0, 1, 0.72, 1));
      f.push(forme(new BoxGeometry(0.05, 0.4, 0.02), "#5B4636", 0, 0.3, za + 0.01, 0, 0, 0.6));                // baudrier
      break;
    case "robot":
      f.push(forme(new BoxGeometry(0.22, 0.16, 0.02), "#2B2F36", 0, 0.3, za + 0.005));
      for (const [x, c] of [[-0.06, "#22D3EE"], [0, "#34D399"], [0.06, "#F59E0B"]]) f.push(forme(new SphereGeometry(0.018, 8, 6), c, x, 0.3, za + 0.02));
      break;
    case "footballeur":
      // le numero 10 dans le dos
      f.push(forme(new BoxGeometry(0.03, 0.16, 0.012), c2, -0.06, 0.3, dos - 0.01));
      f.push(forme(new TorusGeometry(0.045, 0.014, 6, 18), c2, 0.04, 0.3, dos - 0.01, 0, 0, 0, 0.8, 1.15, 1));
      break;
    case "magicien":
      f.push(forme(new BoxGeometry(0.46, 0.95, 0.02), assombrir(a.couleurTenue, 0.7), 0, 0.0, dos - 0.02, 0.08));
      for (const [x, y] of [[-0.08, 0.2], [0.1, 0.05], [0.02, -0.2]]) f.push(forme(new OctahedronGeometry(0.03), a.couleur2 || "#FBBF24", x, y, za + 0.06, 0, 0, 0, 1, 1, 0.3));
      break;
    case "justicier":
      f.push(forme(new BoxGeometry(0.56, 1.05, 0.02), "#15171C", 0, -0.04, dos - 0.02, 0.12));                 // la grande cape
      f.push(forme(new BoxGeometry(0.46, 0.05, 0.05), "#15171C", 0, 0.46, dos + 0.02));
      f.push(forme(new CylinderGeometry(0.06, 0.06, 0.012, 20, 1, false, 0, Math.PI * 1.3), a.couleur2 || "#C9CED6", 0, 0.33, za + 0.01, Math.PI / 2));  // une lune
      f.push(forme(new TorusGeometry(0.19 * k.l, 0.024, 6, 24), "#3A3F47", 0, 0.08, 0, Math.PI / 2, 0, 0, 1, 0.7, 1));
      break;
    case "acrobate":
      for (const x of [-1, 1]) f.push(forme(new BoxGeometry(0.03, 0.34, 0.1 * k.p), a.couleur2 || "#F4F4F2", x * 0.17 * k.l, 0.26, 0));
      f.push(forme(new OctahedronGeometry(0.06), a.couleur2 || "#F4F4F2", 0, 0.33, za + 0.01, 0, 0, 0, 1.3, 1, 0.3));
      break;
    case "savant": {
      // la blouse blanche de laboratoire, ouverte, jusqu'aux genoux
      const blouse = new CylinderGeometry(0.2 * k.l, 0.27 * k.l, 0.85, 22, 1, true, Math.PI * 0.12, Math.PI * 1.76);
      f.push(forme(blouse, "#F2F4F7", 0, 0.05, 0, 0, 0, 0, 1, 1, 0.75 * k.p / 0.68));
      f.push(forme(new BoxGeometry(0.06, 0.04, 0.012), "#2D9CF6", 0.1, 0.36, za + 0.03));                 // stylos dans la poche
      break;
    }
    case "aventurier":
      f.push(forme(new BoxGeometry(0.26, 0.32, 0.12), "#C27C2C", 0, 0.28, -0.1 * k.p - 0.07));             // sac a dos
      for (const x of [-0.08, 0.08]) f.push(forme(new BoxGeometry(0.03, 0.34, 0.02), "#7A4A1E", x, 0.3, za + 0.004));
      break;
    case "dragon":
      // des ailes, des piquants dans le dos, un ventre clair, une queue
      for (const x of [-1, 1]) f.push(forme(new ConeGeometry(0.2, 0.42, 3), "#1E6B3A", x * 0.18, 0.32, dos - 0.04, 0, 0, x * -1.1, 1, 1, 0.15));
      for (let i = 0; i < 4; i++) f.push(forme(orienter(new ConeGeometry(0.03, 0.08, 6), 0, 0.3, -1), "#F6D365", 0, 0.42 - i * 0.12, dos - 0.02));
      f.push(forme(new SphereGeometry(0.14, 16, 12), "#F6D365", 0, 0.2, za - 0.06, 0, 0, 0, 0.9 * k.l, 1.4, 0.45));
      for (let i = 0; i < 6; i++) f.push(forme(new SphereGeometry(0.06 - i * 0.008, 10, 8), "#2FA35A", 0, -0.04 - i * 0.05, dos - 0.04 - i * 0.07));
      f.push(forme(orienter(new ConeGeometry(0.04, 0.09, 4), 0, -0.3, -1), "#F6D365", 0, -0.33, dos - 0.48));
      break;
    case "fee":
      // quatre ailes legeres
      for (const x of [-1, 1]) {
        f.push(forme(new SphereGeometry(0.16, 14, 10), "#DDD6FE", x * 0.15, 0.4, dos - 0.04, 0, 0, x * -0.6, 1, 0.55, 0.06));
        f.push(forme(new SphereGeometry(0.11, 14, 10), "#FBCFE8", x * 0.12, 0.18, dos - 0.04, 0, 0, x * 0.5, 1, 0.55, 0.06));
      }
      break;
    case "princesse":
      f.push(forme(new BoxGeometry(0.5, 0.95, 0.02), "#7C3AED", 0, 0.0, dos - 0.02, 0.1));                       // la cape
      f.push(forme(new TorusGeometry(0.09, 0.02, 8, 18), "#FBBF24", 0, 0.47, 0, Math.PI / 2));
      break;
    case "vampire":
      // la grande cape noire doublee de rouge, au col tres haut
      f.push(forme(new BoxGeometry(0.56, 1.05, 0.02), "#15171C", 0, -0.04, dos - 0.03, 0.12));
      f.push(forme(new BoxGeometry(0.52, 1.0, 0.012), "#8B1E3F", 0, -0.02, dos - 0.012, 0.12));
      for (const x of [-1, 1]) f.push(forme(new BoxGeometry(0.2, 0.24, 0.02), "#15171C", x * 0.13, 0.58, dos + 0.03, -0.25, x * 0.5, 0));
      break;
    case "zombie":
      // un t-shirt dechire (trous sombres), une poche qui pend
      for (const [x, y] of [[-0.07, 0.15], [0.08, 0.32], [0.02, 0.05]]) f.push(forme(new SphereGeometry(0.035, 8, 6), "#5B6B5F", x, y, za, 0, 0, 0, 1, 0.7, 0.2));
      break;
    case "elfe":
      // un arc et un carquois dans le dos, une ceinture
      f.push(forme(new TorusGeometry(0.32, 0.012, 6, 24, Math.PI * 0.9), "#7A4A1E", 0.04, 0.25, dos - 0.04, 0, 0, Math.PI / 2 + 0.3));
      f.push(forme(new CylinderGeometry(0.05, 0.05, 0.36, 12), "#7A4A1E", -0.1, 0.3, dos - 0.06, 0, 0, 0.4));
      for (const dx of [-0.02, 0, 0.02]) f.push(forme(new ConeGeometry(0.02, 0.06, 4), "#C9A227", -0.18 + dx, 0.5, dos - 0.06, 0, 0, 0.4));
      f.push(forme(new TorusGeometry(0.19 * k.l, 0.02, 6, 24), "#C9A227", 0, 0.08, 0, Math.PI / 2, 0, 0, 1, 0.7, 1));
      break;
    case "sorciere":
      f.push(forme(new BoxGeometry(0.46, 0.95, 0.02), "#2E1A4F", 0, 0.0, dos - 0.02, 0.08));
      break;
    case "extraterrestre":
      f.push(forme(new CylinderGeometry(0.06, 0.06, 0.012, 20), "#22D3EE", 0, 0.32, za + 0.01, Math.PI / 2));   // l'insigne lumineux
      f.push(forme(new TorusGeometry(0.19 * k.l, 0.02, 6, 24), "#22D3EE", 0, 0.08, 0, Math.PI / 2, 0, 0, 1, 0.7, 1));
      break;
    case "licorne":
      for (let i = 0; i < 5; i++) f.push(forme(new SphereGeometry(0.05 - i * 0.005, 10, 8), ["#F9A8D4", "#C4B5FD", "#93C5FD", "#86EFAC", "#FDE68A"][i], 0, -0.05 - i * 0.05, dos - 0.04 - i * 0.06));
      f.push(forme(new SphereGeometry(0.12, 16, 12), "#FCE7F3", 0, 0.2, za - 0.05, 0, 0, 0, 0.9 * k.l, 1.3, 0.4));
      break;
    case "squelette":
      // les os peints sur la combinaison : colonne, cotes, bassin
      f.push(forme(new BoxGeometry(0.025, 0.4, 0.01), "#F4F4F2", 0, 0.26, za + 0.004));
      for (let i = 0; i < 4; i++) for (const x of [-1, 1]) f.push(forme(new CapsuleGeometry(0.008, 0.09 - i * 0.008, 3, 6), "#F4F4F2", x * 0.065, 0.4 - i * 0.06, za + 0.004, 0, 0, x * (Math.PI / 2 - 0.3)));
      f.push(forme(new SphereGeometry(0.06, 12, 8), "#F4F4F2", 0, 0.08, za, 0, 0, 0, 1.6, 0.7, 0.15));
      break;
    case "chat":
      f.push(forme(new SphereGeometry(0.12, 16, 12), "#FDF2E0", 0, 0.22, za - 0.05, 0, 0, 0, 0.9 * k.l, 1.3, 0.4));
      for (let i = 0; i < 8; i++) f.push(forme(new SphereGeometry(0.03, 8, 6), i === 7 ? "#FDF2E0" : "#F39C12", 0.0, -0.04 - i * 0.035 + Math.sin(i * 0.7) * 0.02, dos - 0.04 - i * 0.05));
      break;
    case "cowboy":
      f.push(forme(new TorusGeometry(0.085, 0.035, 8, 18), "#C0392B", 0, 0.47, 0, Math.PI / 2));             // foulard
      f.push(forme(new TorusGeometry(0.19 * k.l, 0.025, 6, 24), "#5B4636", 0, 0.08, 0, Math.PI / 2, 0, 0, 1, 0.7, 1));
      f.push(forme(new BoxGeometry(0.07, 0.05, 0.02), "#D4AF37", 0, 0.08, za + 0.01));                       // boucle de ceinture
      break;
    default:
  }
  return f.length ? fusion(f) : null;
}
// Ce qu'on tient en main (repere du bras : la main est vers y = -0,5).
function costumeMain(a, cote) {
  const f = [];
  if (a.costume === "chevalier" && cote === -1) {
    f.push(forme(new CylinderGeometry(0.2, 0.2, 0.03, 20), "#5B5F66", -0.07, -0.34, 0.02, 0, 0, Math.PI / 2, 1, 1, 1.2));   // bouclier
    f.push(forme(new BoxGeometry(0.02, 0.26, 0.05), a.couleur2 || "#C0392B", -0.09, -0.34, 0.02));
    f.push(forme(new BoxGeometry(0.02, 0.05, 0.2), a.couleur2 || "#C0392B", -0.09, -0.34, 0.02));
  }
  if (a.costume === "chevalier" && cote === 1) f.push(forme(new BoxGeometry(0.03, 0.6, 0.06), "#D5DAE0", 0, -0.72, 0.07));   // epee
  if (a.costume === "magicien" && cote === 1) {
    f.push(forme(new CylinderGeometry(0.012, 0.012, 0.4, 8), "#3B2A1E", 0, -0.62, 0.1, 0.4));
    f.push(forme(new OctahedronGeometry(0.035), "#FBBF24", 0, -0.8, 0.18));
  }
  if (a.costume === "savant" && cote === 1) {
    f.push(forme(new CylinderGeometry(0.03, 0.045, 0.12, 12), "#34D399", 0, -0.6, 0.08));                // la fiole fluo
    f.push(forme(new CylinderGeometry(0.014, 0.014, 0.05, 8), "#DDEEF7", 0, -0.52, 0.08));
  }
  if (a.costume === "aventurier" && cote === -1) f.push(forme(new CylinderGeometry(0.03, 0.03, 0.2, 10), "#3A3F47", 0, -0.55, 0.1, Math.PI / 2));   // lampe torche
  if (a.costume === "pirate" && cote === 1) f.push(forme(new BoxGeometry(0.025, 0.5, 0.05), "#D5DAE0", 0, -0.68, 0.06, 0, 0, 0.1));   // sabre
  if (a.costume === "fee" && cote === 1) {
    f.push(forme(new CylinderGeometry(0.008, 0.008, 0.3, 6), "#F4F4F2", 0, -0.62, 0.1, 0.4));                 // baguette
    f.push(forme(new OctahedronGeometry(0.04), "#FBBF24", 0, -0.75, 0.16, 0, 0, 0, 1, 1, 0.4));
  }
  if (a.costume === "sorciere" && cote === 1) {
    f.push(forme(new CylinderGeometry(0.014, 0.014, 0.9, 8), "#7A4A1E", 0, -0.55, 0.06));                    // balai
    f.push(forme(new ConeGeometry(0.07, 0.2, 10), "#C9A227", 0, -1.05, 0.06, Math.PI));
  }
  if (a.costume === "princesse" && cote === 1) {
    f.push(forme(new CylinderGeometry(0.01, 0.01, 0.4, 8), "#FBBF24", 0, -0.62, 0.1, 0.3));                  // sceptre
    f.push(forme(new SphereGeometry(0.035, 10, 8), "#E11D48", 0, -0.8, 0.16));
  }
  return f.length ? fusion(f) : null;
}

// Les vetements de la ville (voir lib/jeux/villes.js, « tenue ») : en ville de neige, tout le monde met manteau, echarpe et bonnet.
// Une seule ville par page : reglee une fois au demarrage, jamais pour Soléra (null).
let TENUE_VILLE = null;
export const reglerTenueVille = (t) => { TENUE_VILLE = t || null; };
const matsTenue = {};
const matTenue = (c) => (matsTenue[c] = matsTenue[c] || new MeshLambertMaterial({ color: c }));
function habitsChauds(t, k, b, cou, sansBonnet) {
  if (t.manteau) {
    const m = new Mesh(new CapsuleGeometry(0.19, 0.21, 6, 14).scale(1.1 * k.l, 1, 0.76 * k.p).translate(0, 0.23, 0), matTenue(t.manteau));
    b.add(m);
    const fourrure = new Mesh(new TorusGeometry(0.095, 0.03, 6, 14).rotateX(Math.PI / 2).translate(0, 0.47, 0), matTenue("#F4F1EA"));
    b.add(fourrure);
  }
  if (t.echarpe) b.add(new Mesh(new TorusGeometry(0.088, 0.034, 6, 14).rotateX(Math.PI / 2 - 0.2).translate(0, 0.5, 0.01), matTenue(t.echarpe)));
  if (t.bonnet && !sansBonnet) {
    const bonnet = new Mesh(new SphereGeometry(0.168, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 0.265, 0), matTenue(t.bonnet));
    const pompon = new Mesh(new SphereGeometry(0.04, 8, 6).translate(0, 0.43, 0), matTenue("#F4F1EA"));
    cou.add(bonnet, pompon);
  }
}

export function creerAvatar(avatar, { nom = "", couleur = "#2D9CF6", badge = "", echelle = 1, admin = false } = {}) {
  const a = habiller(avecPhoto({ ...AVATAR_DEFAUT, ...(avatar || {}) }));
  let k = CORPULENCES[a.corpulence] || CORPULENCES.normale;
  // avatar d'apres photo : carrure et embonpoint deduits des proportions du visage (analyse-cheveux.js), cou a la largeur de la machoire
  const cp = a.photo && a.photo.corps;
  const sil = a.photo && a.photo.corps && a.photo.corps.silhouette;
  if (sil) k = { ...k, l: 1, p: 1, bras: 1, jambes: 1, epaules: 1, cou: sil.cou || 1, m: sil };
  else if (cp) k = { ...k, l: k.l * cp.embonpoint, p: k.p * (1 + (cp.embonpoint - 1) * 0.8), bras: k.bras * (1 + (cp.embonpoint - 1) * 0.7), jambes: k.jambes * (1 + (cp.embonpoint - 1) * 0.6), epaules: k.epaules * cp.carrure, cou: cp.cou };
  // avatar d'apres photo (sans costume) : un humain realiste (humain.js), sur les memes articulations
  const R = Boolean(a.photo) && (!a.costume || a.costume === "aucun") && !a.chibi && !modeleDispo(a);   // (le modele Quaternius, s'il est charge, remplace l'humain realiste)
  const Y = R ? HUMAIN : { buste: 0.62, cou: 1.18, tete: 0.2, hanche: 0.66 };
  if (R) echelle *= HUMAIN.echelle;
  const MAIN_Y = R ? -0.66 : -0.52;      // la main, sous l'epaule
  const DH = R ? 0.08 : 0;                // jambes plus longues : on s'assoit plus bas
  echelle *= TAILLES[a.taille] || 1;
  if (sil && sil.hauteur) echelle *= sil.hauteur;
  const racine = new Group();
  const corps = new Group();
  corps.scale.setScalar(echelle);
  // des jambes plus longues (ou plus courtes) : tout le corps monte d'autant (un groupe a part, les animations bougent « corps »)
  const longJambes = R && sil && sil.longJambes ? Math.min(1.15, Math.max(0.85, sil.longJambes)) : 1;
  const hausse = new Group();
  hausse.position.y = (longJambes - 1) * HUMAIN.hanche * echelle;
  racine.add(hausse);
  hausse.add(corps);
  const bassin = new Group();
  bassin.position.y = 0;
  corps.add(bassin);
  const b = R ? busteHumain(a, k) : buste(a, k);
  b.position.y = Y.buste;
  bassin.add(b);
  const cou = new Group();
  cou.position.y = Y.cou;
  bassin.add(cou);
  const t = R ? teteHumaine(a, (sans) => tete(a, sans)) : tete(a);
  t.position.y = Y.tete;
  cou.add(t);
  const y = R ? new Group() : yeux(a);
  y.position.y = Y.tete;
  cou.add(y);
  if (!R) appliquerVisage(a, t, y);
  const brasG = R ? brasHumain(a, -1, k) : bras(a, -1, k);
  const brasD = R ? brasHumain(a, 1, k) : bras(a, 1, k);
  b.add(brasG, brasD);
  // le personnage choisi : couvre-chef, cape ou armure, objets en main
  const piecesTete = costumeTete(a);
  if (piecesTete) { piecesTete.position.y = 0.2; cou.add(piecesTete); }
  if (a.costume === "robot" || a.costume === "acrobate" || a.costume === "extraterrestre") y.visible = false;   // tete de robot, masque integral : leurs propres yeux
  const piecesCorps = costumeCorps(a, k);
  if (piecesCorps) b.add(piecesCorps);
  if (TENUE_VILLE && !a.costume) habitsChauds(TENUE_VILLE, k, b, cou, Boolean(piecesTete));
  for (const [cote, m] of [[-1, brasG], [1, brasD]]) { const o = costumeMain(a, cote); if (o) m.add(o); }
  const jambeG = R ? jambeHumaine(a, -1, k) : jambe(a, -1, k);
  const jambeD = R ? jambeHumaine(a, 1, k) : jambe(a, 1, k);
  bassin.add(jambeG, jambeD);
  if (longJambes !== 1) jambeG.scale.y = jambeD.scale.y = longJambes;
  // l'envergure : des bras plus longs ou plus courts
  if (R && sil && sil.longBras) brasG.scale.y = brasD.scale.y = Math.min(1.15, Math.max(0.85, sil.longBras));
  if (a.typeBas === "jupe" && a.tenue !== "robe" && a.tenue !== "boubou") bassin.add(R ? jupeHumaine(a, k) : jupe(a, k));
  // Le logo de Libertia sur les hauts unis (t-shirt, sweat, polo, maillot, debardeur).
  if (!R && ["tshirt", "sweat", "polo", "maillot", "debardeur"].includes(a.tenue) && a.motif === "uni") {
    const logo = logoTshirt();
    logo.position.z = 0.117 * k.p;
    b.add(logo);
  }
  // les ombres du soleil en temps reel (qualite haute) : le corps en projette et en recoit ; l'ombre ronde et
  // l'etiquette (transparentes) non. Sans ombres actives, ces reglages ne coutent rien.
  racine.traverse((o) => { if (o.isMesh && !o.material?.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  racine.add(ombre());
  const tag = etiquette(nom, couleur, badge);
  tag.position.y = 1.95 * echelle;
  racine.add(tag);

  const etat = {
    phase: Math.random() * 6, clignement: 2 + Math.random() * 3, geste: null, gesteFin: 0, bulle: null, bulleFin: 0, assis: false,
    activite: 0, emoji: null, emojiFin: 0, planche: null, halteres: null,
    effort: null, cadence: null, phaseSport: 0,   // pilotes par le joueur a l'appareil de sport (sinon : animation seule)
    releve: 0.1, releveJambes: 0,                 // allonge : angle du buste (transat ~ 0,85 ; hamac ~ 0,3 ; sol ~ 0,1) et des jambes
    verre: null, couleurJus: "#F2A93B", fourchette: null, couleurPlat: "#C98B4B",
  };
  const halo = admin ? aura() : null;
  if (halo) racine.add(halo.groupe);
  const retirerEmoji = () => {
    if (!etat.emoji) return;
    racine.remove(etat.emoji);
    etat.emoji.material.map.dispose();
    etat.emoji.material.dispose();
    etat.emoji = null;
  };

  const API = {
    groupe: racine,
    avatar: a,
    tag,
    // vitesse en m/s ; t en secondes
    animer(dt, t, vitesse) {
      const marche = Math.min(1, vitesse / 3.2);
      etat.phase += dt * (4 + vitesse * 2.4);
      const s = Math.sin(etat.phase);
      const bal = etat.assis ? 0 : marche;
      jambeG.rotation.x = s * 0.7 * bal;
      jambeD.rotation.x = -s * 0.7 * bal;
      brasG.rotation.x = -s * 0.6 * bal;
      brasD.rotation.x = s * 0.6 * bal;
      brasG.rotation.z = -0.08;
      brasD.rotation.z = 0.08;
      bassin.position.y = bal ? Math.abs(Math.cos(etat.phase)) * 0.045 * bal : 0;
      b.scale.set(1, 1 + Math.sin(t * 2.1) * 0.012 * (1 - bal), 1);
      cou.rotation.y = Math.sin(t * 0.6 + etat.phase) * 0.12 * (1 - bal);
      corps.rotation.y = 0;
      corps.position.y = 0;
      corps.position.z = 0;
      corps.position.x = 0;
      corps.rotation.x = 0;
      corps.rotation.z = 0;
      cou.rotation.z = 0;
      cou.rotation.x = 0;
      cou.position.set(0, Y.cou, 0);
      b.rotation.x = 0;
      brasG.position.z = brasD.position.z = 0;
      jambeG.position.z = jambeD.position.z = 0;
      brasG.rotation.y = brasD.rotation.y = 0;
      jambeD.rotation.z = 0;
      jambeG.rotation.z = 0;
      const act = etat.activite;
      etat.phaseSport += dt * (etat.cadence ?? 1);
      // le catalogue (lib/jeux/vehicules-luxe.js) : 41-99 voitures, 100-119 motos, 120-149 bateaux (debout a la barre), 150-199 aeronefs
      const moto = act === 22 || act === 36 || (act >= 100 && act <= 119);
      etat.poseAssise = null;
      if (etat.assis || act === 2 || act === 6 || act === 21 || act === 22 || (act >= 27 && !(act >= 37 && act <= 40) && !(act >= 120 && act <= 149))) {   // 27 : velo ; 28-31 : voitures de la ville ; 36 : jet-ski ; (37-40 : on tient la barre debout)
        etat.poseAssise = { genou: 0 };     // le modele Quaternius reprend cette pose (voir plus bas)
        jambeG.rotation.x = jambeD.rotation.x = -Math.PI / 2 + 0.1;
        bassin.position.y = -0.2 - DH;
        brasG.rotation.x = brasD.rotation.x = -0.9;
        if (act === 21 || (act >= 28 && !moto)) {    // au volant : assis bas, les mains sur le volant
          bassin.position.y = -0.12 - DH;
          // a la place du conducteur de SA voiture (une supercar est basse : on s'enfonce dans le baquet)
          if (etat.siege) corps.position.set(etat.siege.x, etat.siege.y, etat.siege.z);
          brasG.rotation.x = brasD.rotation.x = -1.15;
          brasG.rotation.z = 0.25;
          brasD.rotation.z = -0.25;
          etat.poseAssise.genou = -0.75;                  // jambes allongees vers les pedales
        } else if (moto) {          // a moto (ou en jet-ski) : assis sur la selle, penche sur le guidon
          corps.position.y = 0.36;
          corps.position.z = -0.1;
          b.rotation.x = 0.45;
          jambeG.rotation.x = jambeD.rotation.x = -1.1;
          brasG.rotation.x = brasD.rotation.x = -1.25;
          etat.poseAssise.genou = -0.3;
          if (act >= 108 && act <= 112) {      // a cheval (codes 108 a 112) : assis haut sur la selle, le buste droit, les jambes ecartees, les mains aux renes
            // la selle est ~0,6 m plus haute que celle d'une moto : les hanches (bassin) montent d'autant (le modele suit les hanches)
            bassin.position.y = -0.2 - DH + 0.6;
            corps.position.z = -0.05;
            b.rotation.x = 0.12;
            jambeG.rotation.x = jambeD.rotation.x = -0.9;
            jambeG.rotation.z = 0.32;
            jambeD.rotation.z = -0.32;
            brasG.rotation.x = brasD.rotation.x = -0.95;
            etat.poseAssise.genou = -0.25;
          }
        }
        if (act === 6 || act === 27) {    // velo (d'appartement ou de ville) : penche sur le guidon, les jambes pedalent en alternance
          const p = etat.phaseSport * 9;
          jambeG.rotation.x = -1.3 + Math.sin(p) * 0.42;
          jambeD.rotation.x = -1.3 + Math.sin(p + Math.PI) * 0.42;
          b.rotation.x = 0.3;                               // le buste en avant
          cou.rotation.x = -0.25;                           // on regarde devant soi
          brasG.rotation.x = brasD.rotation.x = -1.05;      // les mains sur le guidon
          brasG.rotation.z = -0.12;
          brasD.rotation.z = 0.12;
          corps.rotation.z = Math.sin(p) * 0.045;           // le bassin balance d'une pedale a l'autre
          bassin.position.y = 0.45;
        }
      } else if (act === 17) {            // allonge sur le dos (transat, hamac ou sol), les HANCHES sur le point du joueur :
        // les pieds devant lui, la tete derriere. Couche, l'avant du corps regarde le ciel : un buste qui se releve
        // tourne donc vers l'avant (+x), jamais vers l'arriere (il s'enfoncerait dans le coussin ou dans le sol).
        const rel = etat.releve;
        corps.rotation.x = -Math.PI / 2;
        corps.position.y = 0.118 * k.p * echelle;       // le dos (le torse, la partie la plus epaisse) touche le support
        corps.position.z = 0.64 * echelle;              // les hanches sur le point du joueur
        jambeG.rotation.x = jambeD.rotation.x = -etat.releveJambes;   // hamac : les jambes suivent la toile
        jambeG.position.z = jambeD.position.z = -(0.118 * k.p - 0.075 * k.jambes);   // les jambes (plus minces) posees aussi
        bassin.position.y = 0;
        b.rotation.x = rel;               // le buste se releve autour des hanches…
        cou.position.set(0, Y.buste + (Y.cou - Y.buste) * Math.cos(rel), (Y.cou - Y.buste) * Math.sin(rel));   // …et la tete le suit
        cou.rotation.x = rel + 0.08;
        brasG.rotation.x = brasD.rotation.x = 0.12;
        brasG.rotation.z = -0.16;
        brasD.rotation.z = 0.16;
        b.scale.set(1, 1 + Math.sin(t * 1.4) * 0.015, 1);   // on respire, lentement
      } else if (act === 7) {             // nage : crawl quand on avance, sur place on se tient droit (on « fait du surplace »)
        // k : 0 = surplace, 1 = crawl ; on passe de l'un a l'autre en douceur
        etat.nageK = (etat.nageK ?? 0) + ((vitesse > 0.35 ? 1 : 0) - (etat.nageK ?? 0)) * Math.min(1, dt * 3);
        const k = etat.nageK;
        etat.phaseNage = (etat.phaseNage || 0) + dt * (2.2 + 2.8 * Math.min(1, vitesse / 1.6));
        const p = etat.phaseNage;
        const flotte = Math.sin(t * 1.8) * 0.025;
        // crawl : a plat sur le ventre, la tete devant et hors de l'eau, le dos a fleur d'eau, le corps qui roule
        // surplace : debout dans l'eau, la tete dehors, les bras qui godillent, les jambes qui battent
        corps.rotation.x = k * (Math.PI / 2 - 0.22) + (1 - k) * 0.12;
        corps.rotation.y = k * Math.sin(p) * 0.35;
        corps.position.y = k * 0.7 + (1 - k) * -0.3 + flotte;
        corps.position.z = -0.72 * k;
        cou.rotation.x = -0.55 * k;                        // en crawl on releve le visage pour respirer
        brasG.rotation.x = k * -(p % (Math.PI * 2)) + (1 - k) * Math.sin(t * 3) * 0.3;
        brasD.rotation.x = k * -((p + Math.PI) % (Math.PI * 2)) + (1 - k) * -Math.sin(t * 3) * 0.3;
        brasG.rotation.z = (1 - k) * (-0.75 + Math.sin(t * 3) * 0.25) - 0.08 * k;
        brasD.rotation.z = (1 - k) * (0.75 - Math.sin(t * 3) * 0.25) + 0.08 * k;
        jambeG.rotation.x = Math.sin(p * 3) * (0.25 * k + 0.4 * (1 - k));
        jambeD.rotation.x = -Math.sin(p * 3) * (0.25 * k + 0.4 * (1 - k));
        bassin.position.y = 0;
      } else if (act === 8) {             // skate : de profil, genoux flechis, bras pour l'equilibre
        corps.rotation.y = Math.PI / 2;
        bassin.position.y = 0.06;
        jambeG.rotation.x = -0.25;
        jambeD.rotation.x = 0.25;
        brasG.rotation.z = -0.9;
        brasD.rotation.z = 0.9;
      } else if (act === 20) {            // glisse (ski, patins, surf) : de profil, genoux flechis, bras ouverts, le corps suit la courbe
        corps.rotation.y = Math.PI / 2;
        corps.rotation.z = Math.sin(t * 2.2) * 0.12;
        bassin.position.y = 0.1;
        b.rotation.x = 0.18;
        jambeG.rotation.x = -0.45;
        jambeD.rotation.x = 0.35;
        brasG.rotation.z = -0.8 + Math.sin(t * 3) * 0.25;
        brasD.rotation.z = 0.8 - Math.sin(t * 3) * 0.25;
      } else if (act >= 10 && act <= 15) { // six danses differentes
        const d = act - 10;
        const k = t * (6 + d);
        corps.position.y = Math.abs(Math.sin(k)) * (0.08 + d * 0.015);
        corps.rotation.y = d % 2 ? Math.sin(k * 0.5) * 0.9 : d === 4 ? (t * 3) % 6.28 : 0;
        brasG.rotation.z = -1.1 - Math.sin(k + d) * 0.9;
        brasD.rotation.z = 1.1 + Math.sin(k * (d === 2 ? 2 : 1)) * 0.9;
        brasG.rotation.x = d === 3 ? -2.6 : Math.sin(k) * 0.6;
        brasD.rotation.x = d === 3 ? -2.6 : -Math.sin(k) * 0.6;
        jambeG.rotation.x = Math.sin(k) * 0.4;
        jambeD.rotation.x = -Math.sin(k) * 0.4;
        cou.rotation.y = Math.sin(k * 2) * 0.3;
      } else if (act === 3 || act === 19) { // course (tapis, ou sur place)
        const k = etat.phaseSport * 11;
        jambeG.rotation.x = Math.sin(k) * 0.9;
        jambeD.rotation.x = -Math.sin(k) * 0.9;
        brasG.rotation.x = -Math.sin(k) * 0.9;
        brasD.rotation.x = Math.sin(k) * 0.9;
        bassin.position.y = Math.abs(Math.cos(k)) * 0.06;
      } else if (act === 4) {             // halteres : developpe couche, allonge sur le banc, les pieds au sol
        const k = etat.effort ?? (Math.sin(t * 3) + 1) / 2;   // 0 : haltères a la poitrine -> 1 : bras tendus
        corps.rotation.x = -Math.PI / 2;
        corps.position.y = 0.12;
        jambeG.rotation.x = jambeD.rotation.x = 1.25;     // les genoux plies, les pieds au sol
        jambeG.rotation.z = -0.25;
        brasG.rotation.x = brasD.rotation.x = -0.95 - k * 0.62;
        brasG.rotation.z = -(0.95 - k * 0.8);
        brasD.rotation.z = 0.95 - k * 0.8;
        b.scale.set(1, 1 + k * 0.02, 1);
        bassin.position.y = -k * 0.02;
      } else if (act === 24) {            // rameur : on pousse sur les jambes, on bascule en arriere, on tire la poignee
        const s = (1 - Math.cos(etat.phaseSport * 4)) / 2;   // 0 : ramene (jambes pliees) -> 1 : fin de la poussee
        bassin.position.y = -0.62;
        jambeG.rotation.x = jambeD.rotation.x = -1.35 + s * 1.05;
        b.rotation.x = 0.35 - s * 0.6;
        brasG.rotation.x = brasD.rotation.x = -1.45 + s * 0.55;
        brasG.rotation.z = -0.12;
        brasD.rotation.z = 0.12;
        corps.position.z = -0.35 * s;
      } else if (act === 25) {            // traction : suspendu a la barre, on se hisse menton au-dessus
        const k = etat.effort ?? 0;
        brasG.rotation.x = brasD.rotation.x = -3.0 + k * 0.5;
        brasG.rotation.z = -0.25 - k * 0.35;
        brasD.rotation.z = 0.25 + k * 0.35;
        corps.position.y = 0.33 + k * 0.42;
        jambeG.rotation.x = jambeD.rotation.x = 0.35;
      } else if (act === 26) {            // squat : la barre sur les epaules, on descend cuisses paralleles et on remonte
        const k = etat.effort ?? 0;
        brasG.rotation.x = brasD.rotation.x = -2.75;
        brasG.rotation.z = -0.75;
        brasD.rotation.z = 0.75;
        bassin.position.y = -0.42 * k;
        jambeG.rotation.x = jambeD.rotation.x = -1.1 * k;
        b.rotation.x = 0.35 * k;
      } else if (act === 23 || act === 16) { // sur le ring : la garde du boxeur (16 : garde serree, on se protege)
        const serree = act === 16;
        corps.rotation.y = serree ? -0.2 : -0.38;             // epaule gauche en avant
        brasG.rotation.x = serree ? -2.25 : -1.8;              // le poing avant, devant le menton
        brasG.rotation.z = serree ? -0.12 : -0.32;
        brasD.rotation.x = serree ? -2.3 : -2.0;               // le poing arriere contre la joue
        brasD.rotation.z = serree ? 0.12 : 0.5;
        cou.rotation.x = 0.14;                                 // le menton rentre
        if (vitesse < 0.3) {
          jambeG.rotation.x = -0.28;
          jambeD.rotation.x = 0.28;
        }
        bassin.position.y = -0.06 + Math.abs(Math.sin(t * 6.5)) * 0.035;   // on sautille sur ses appuis
      } else if (act === 5) {             // sac de frappe
        brasG.rotation.x = -1.6;
        brasD.rotation.x = -1.6;
        brasG.rotation.z = -0.5;
        brasD.rotation.z = 0.5;
        if (act === 5 && etat.effort !== null) {   // le joueur frappe : direct du bras droit
          brasD.rotation.x = -1.6 - etat.effort * 0.9;
          corps.rotation.y = -etat.effort * 0.25;
        } else if (act === 5) {
          brasD.rotation.x = -1.6 - Math.max(0, Math.sin(t * 7)) * 0.6;
          brasG.rotation.x = -1.6 - Math.max(0, Math.sin(t * 7 + 3)) * 0.6;
        }
      } else if (act === 9) {             // yoga : bras au ciel, respiration lente
        brasG.rotation.z = -2.9;
        brasD.rotation.z = 2.9;
        jambeD.rotation.z = 0.5;
        corps.position.y = Math.sin(t * 1.2) * 0.02;
      } else if (act === 18) {            // tir au panier : on flechit en chargeant, bras armes au-dessus de la tete
        const e = etat.effort ?? 0;
        brasG.rotation.x = brasD.rotation.x = -2.35 - e * 0.5;
        brasG.rotation.z = 0.22;          // les mains se rapprochent : elles tiennent le ballon
        brasD.rotation.z = -0.22;
        bassin.position.y = -0.11 * e;
        jambeG.rotation.x = jambeD.rotation.x = -0.4 * e;
      }
      if (act === 8 && !etat.planche) {
        etat.planche = new Mesh(new BoxGeometry(0.24, 0.035, 0.82), new MeshLambertMaterial({ color: "#E4572E" }));
        etat.planche.position.y = 0.06;
        racine.add(etat.planche);
      }
      if (etat.verre && !(etat.geste === "boire" && t < etat.gesteFin)) etat.verre.visible = false;
      if (etat.fourchette && !(etat.geste === "manger" && t < etat.gesteFin)) etat.fourchette.visible = false;
      if (etat.planche) {
        etat.planche.visible = act === 8;
        const enFigure = t < etat.gesteFin && (etat.geste === "kickflip" || etat.geste === "shoveit");
        if (!enFigure) etat.planche.rotation.set(0, 0, 0);
      }
      // de vrais halteres dans les mains, a la salle de sport
      if (act === 4 && !etat.halteres) {
        etat.halteres = [brasG, brasD].map((b) => { const hl = haltere(); hl.position.set(0, -0.53, 0.035); b.add(hl); return hl; });
      }
      if (etat.halteres) for (const hl of etat.halteres) hl.visible = act === 4;
      if (halo) halo.maj(t);
      // Gestes
      if (etat.geste && t < etat.gesteFin) {
        const k = etat.gesteFin - t;
        if (etat.geste === "salut") {
          brasD.rotation.z = 2.7;
          brasD.rotation.x = 0;
          brasD.rotation.y = Math.sin(t * 12) * 0.35;
        } else if (etat.geste === "danse") {
          corps.rotation.y = Math.sin(t * 6) * 0.5;
          corps.position.y = Math.abs(Math.sin(t * 8)) * 0.12;
          brasG.rotation.z = -1.2 - Math.sin(t * 8) * 0.8;
          brasD.rotation.z = 1.2 + Math.sin(t * 8) * 0.8;
        } else if (etat.geste === "applaudit") {
          brasG.rotation.x = brasD.rotation.x = -1.3;
          brasG.rotation.z = -0.35 - Math.abs(Math.sin(t * 14)) * 0.3;
          brasD.rotation.z = 0.35 + Math.abs(Math.sin(t * 14)) * 0.3;
        } else if (etat.geste === "pouce") {
          brasD.rotation.x = -1.4;
          brasD.rotation.z = 0.2;
        } else if (DUO.has(etat.geste)) {
          // gestes a deux : les avatars sont face a face, a la bonne distance (voir jouerInteraction)
          const u = Math.min(1, Math.max(0, 1 - k / (etat.gesteDuree || 2.4)));
          const role = etat.gesteRole;
          brasG.rotation.y = brasD.rotation.y = 0;
          if (etat.geste === "calin") {
            // l'un passe les bras par-dessus les epaules, l'autre autour de la taille ; les tetes se croisent ;
            // on se berce un peu, et une main tapote le dos
            const e = enveloppe(u, 0.16, 0.16);
            const haut = role === 0;
            corps.rotation.x = 0.1 * e;
            corps.rotation.z = Math.sin(u * Math.PI * 4) * 0.05 * e;
            brasG.rotation.x = brasD.rotation.x = (haut ? -1.75 : -1.15) * e;
            brasG.rotation.z = (haut ? 0.32 : 0.22) * e;
            brasD.rotation.z = -(haut ? 0.32 : 0.22) * e;
            if (!haut) brasD.rotation.x -= Math.max(0, Math.sin(t * 9)) * 0.14 * e;
            cou.rotation.y = (haut ? 0.45 : -0.45) * e;
            cou.rotation.x = 0.1 * e;
          } else if (etat.geste === "bise") {
            // trois bises, joue apres joue (les deux tetes vont du meme cote), une main sur l'epaule de l'autre
            const e = enveloppe(u, 0.1, 0.14);
            const phase = Math.min(2.999, u * 3);
            const i = Math.floor(phase);
            const pres = Math.sin((phase - i) * Math.PI);
            const cote = (i % 2 ? 1 : -1) * (role ? -1 : 1);
            corps.rotation.x = (0.08 + 0.14 * pres) * e;
            cou.rotation.y = cote * 0.55 * pres * e;
            cou.rotation.x = 0.12 * pres * e;
            cou.position.x = cote * 0.05 * pres * e;
            brasD.rotation.x = -1.05 * e;
            brasD.rotation.z = -0.3 * e;
          } else if (etat.geste === "poignee") {
            // les mains droites se rejoignent au milieu, trois secousses franches, un petit signe de tete
            const e = enveloppe(u, 0.18, 0.18);
            const secoue = u > 0.2 && u < 0.8 ? Math.sin(((u - 0.2) / 0.6) * Math.PI * 6) : 0;
            brasD.rotation.x = (-1.0 + secoue * 0.13) * e;
            brasD.rotation.z = -0.45 * e;
            corps.rotation.x = 0.04 * e;
            cou.rotation.x = Math.sin(u * Math.PI) * 0.12;
          } else if (etat.geste === "check") {
            // on leve la main droite, on se tape dedans a mi-chemin, on redescend
            const lever = u < 0.35 ? lisse(u / 0.35) : u < 0.55 ? 1 : 1 - lisse((u - 0.55) / 0.4);
            const frappe = u > 0.3 && u < 0.44 ? Math.sin(((u - 0.3) / 0.14) * Math.PI) : 0;
            brasD.rotation.x = (-2.3 - 0.25 * frappe) * lever;
            brasD.rotation.z = -0.35 * lever;
            corps.rotation.x = 0.07 * frappe;
          } else if (etat.geste === "gifle") {
            // on arme, puis la main part en travers
            const e = enveloppe(u, 0.12, 0.2);
            const elan = u < 0.35 ? -lisse(u / 0.35) : u < 0.5 ? -1 + lisse((u - 0.35) / 0.15) * 2.2 : 1.2 - lisse((u - 0.5) / 0.5) * 1.2;
            brasD.rotation.x = -1.35 * e;
            brasD.rotation.y = elan * 1.2;
            corps.rotation.y = elan * 0.15;
          } else if (etat.geste === "gifle-recue") {
            // la main arrive (vers 45 % du geste) : la tete encaisse, on recule d'un pas
            const choc = u > 0.45 ? Math.exp(-(u - 0.45) * 9) : 0;
            cou.rotation.y = -choc * 0.9;
            cou.rotation.z = choc * 0.3;
            corps.rotation.z = choc * 0.12;
            corps.position.z = -choc * 0.12;
          }
        } else if (etat.geste === "saut" || etat.geste === "ollie" || etat.geste === "kickflip" || etat.geste === "shoveit" || etat.geste === "plongeon") {
          brasG.rotation.z = -1.4;
          brasD.rotation.z = 1.4;
          const u = Math.min(1, Math.max(0, 1 - k / (etat.gesteDuree || 0.8)));
          if (etat.planche && etat.geste === "kickflip") etat.planche.rotation.z = u * Math.PI * 2;
          if (etat.planche && etat.geste === "shoveit") etat.planche.rotation.y = u * Math.PI;
        } else if (etat.geste === "tir") {          // tir au panier : on saute, les bras se tendent vers l'arceau
          const u = Math.min(1, Math.max(0, 1 - k / (etat.gesteDuree || 0.8)));
          const tendu = Math.min(1, u / 0.3);
          brasG.rotation.x = brasD.rotation.x = -2.75 + 0.2 * tendu;
          brasG.rotation.z = 0.18;
          brasD.rotation.z = -0.18;
          bassin.position.y = 0;
          jambeG.rotation.x = jambeD.rotation.x = 0.12 * tendu;
        } else if (["tacle", "tete", "feinte", "celebre", "dunk", "contre", "crossover", "swing", "smash"].includes(etat.geste)) {
          // les gestes de sport : tacle glisse, tete, feinte de corps, celebration, dunk, contre, crossover
          const u = Math.min(1, Math.max(0, 1 - k / (etat.gesteDuree || 0.8)));
          const e = Math.sin(u * Math.PI);
          const g = etat.geste;
          if (g === "tacle") {                                // glisse sur le dos, une jambe tendue devant
            const a = Math.min(1, u / 0.16) * (u < 0.75 ? 1 : Math.max(0, 1 - (u - 0.75) / 0.25));
            corps.rotation.x = -1.15 * a;
            bassin.position.y = -0.52 * a;
            jambeD.rotation.x = -1.5 * a;
            jambeG.rotation.x = 0.45 * a;
            brasG.rotation.z = -1.0 * a;
            brasD.rotation.z = 1.0 * a;
          } else if (g === "tete") {                          // on saute et on frappe de la tete
            bassin.position.y = 0.05 * e;
            corps.rotation.x = 0.28 * e;
            cou.rotation.x = 0.55 * e;
            brasG.rotation.z = -0.9;
            brasD.rotation.z = 0.9;
            jambeG.rotation.x = -0.3 * e;
          } else if (g === "feinte" || g === "crossover") {   // le corps balance d'un cote puis de l'autre
            const o = Math.sin(u * Math.PI * 2);
            corps.rotation.z = 0.32 * o;
            bassin.position.y = -0.06 * Math.abs(o);
            jambeG.rotation.x = -0.45 * Math.max(0, o);
            jambeD.rotation.x = -0.45 * Math.max(0, -o);
            if (g === "crossover") { brasD.rotation.x = -0.9 * (1 - u); brasG.rotation.x = -0.9 * u; }
          } else if (g === "celebre") {                       // les bras en l'air, on saute de joie
            brasG.rotation.z = -2.7;
            brasD.rotation.z = 2.7;
            bassin.position.y = 0.14 * Math.abs(Math.sin(u * Math.PI * 3));
            cou.rotation.x = -0.2;
          } else if (g === "dunk") {                          // on s'envole, les deux bras tendus vers l'arceau
            brasG.rotation.x = brasD.rotation.x = -3.0 + 0.5 * e;
            jambeG.rotation.x = 0.2 * e;
            jambeD.rotation.x = -0.5 * e;
            bassin.position.y = 0.04 * e;
          } else if (g === "swing") {                         // un coup de raquette : le bras se leve, balaie, revient
            brasD.rotation.x = -0.9 - 1.1 * Math.sin(Math.min(1, u / 0.7) * Math.PI);
            brasD.rotation.z = 0.5 - 1.0 * e;
            corps.rotation.y = -0.3 + 0.7 * e;
            bassin.position.y = -0.04 * e;
          } else if (g === "smash") {                         // un smash : on saute, le bras claque au-dessus de la tete
            bassin.position.y = 0.1 * e;
            brasD.rotation.x = -3.0 + 1.6 * Math.max(0, u - 0.4);
            brasG.rotation.x = -2.4;
            corps.rotation.x = -0.15 * e;
            jambeG.rotation.x = jambeD.rotation.x = 0.2 * e;
          } else if (g === "contre") {                        // un bras tendu bien haut
            brasD.rotation.x = -3.05;
            brasD.rotation.z = -0.1;
            brasG.rotation.z = -0.9;
            jambeG.rotation.x = jambeD.rotation.x = 0.15 * e;
          }
        } else if (etat.geste === "boire") {
          const u = Math.min(1, 1 - k / (etat.gesteDuree || 4.5));
          const gorgee = Math.max(0, Math.sin(u * Math.PI * 3)) ** 0.7;
          brasD.rotation.x = -0.55 - gorgee * 1.6;
          brasD.rotation.z = 0.12 - gorgee * 0.3;
          cou.rotation.x = gorgee * -0.22;
          if (!etat.verre) {
            etat.verre = verre(etat.couleurJus);
            etat.verre.position.set(0, MAIN_Y, 0.06);
            brasD.add(etat.verre);
          }
          etat.verre.visible = true;
          etat.verre.userData.jus.scale.y = Math.max(0.08, 1 - u * 0.95);
        } else if (etat.geste === "manger") {           // une bouchee : la fourchette monte a la bouche, la tete se penche vers l'assiette
          const u = Math.min(1, 1 - k / (etat.gesteDuree || 2.2));
          const bouchee = Math.max(0, Math.sin(u * Math.PI)) ** 0.8;
          brasD.rotation.x = -0.5 - bouchee * 1.55;
          brasD.rotation.z = 0.12 - bouchee * 0.28;
          brasG.rotation.x = -0.45;
          cou.rotation.x = 0.12 - bouchee * 0.2;
          if (!etat.fourchette) {
            etat.fourchette = fourchette(etat.couleurPlat);
            etat.fourchette.position.set(0, -0.5, 0.05);
            brasD.add(etat.fourchette);
          }
          etat.fourchette.visible = true;
          etat.fourchette.userData.morceau.visible = u < 0.55;       // la bouchee disparait une fois a la bouche
        } else if (etat.geste === "grab") {             // accroupi, une main sur la planche
          bassin.position.y = -0.16;
          jambeG.rotation.x = jambeD.rotation.x = -1.0;
          brasD.rotation.x = -0.35;
          brasD.rotation.z = 0.55;
          brasG.rotation.z = -1.5;
        } else if (etat.geste === "grind") {            // genoux flechis, bras en balancier
          bassin.position.y = -0.06;
          jambeG.rotation.x = -0.35;
          jambeD.rotation.x = 0.35;
          brasG.rotation.z = -1.25 - Math.sin(t * 6) * 0.15;
          brasD.rotation.z = 1.25 + Math.sin(t * 6) * 0.15;
        } else if (etat.geste === "chute") {            // on bascule, les bras en l'air
          const u = Math.min(1, (1 - k / (etat.gesteDuree || 1)) * 3);
          corps.rotation.z = u * 1.1;
          brasG.rotation.z = -2.4;
          brasD.rotation.z = 2.4;
        } else if (["poing", "jab", "direct", "crochet", "uppercut", "pied", "touche", "ko"].includes(etat.geste)) {
          // les coups de boxe : on part vite, on revient en garde (e : 0 -> 1 -> 0)
          const u = Math.min(1, Math.max(0, 1 - k / (etat.gesteDuree || 0.4)));
          const e = Math.sin(Math.min(1, u / 0.85) * Math.PI);
          const g = etat.geste;
          if (g === "jab" || g === "poing") {                 // le poing avant file tout droit
            brasG.rotation.x = -1.8 + e * 0.25;
            brasG.rotation.z = -0.32 * (1 - e);
            brasG.position.z = e * 0.14;
            corps.rotation.y = -0.38 - e * 0.15;
          } else if (g === "direct") {                        // le poing arriere, les hanches tournent
            brasD.rotation.x = -2.0 + e * 0.45;
            brasD.rotation.z = 0.5 * (1 - e);
            brasD.position.z = e * 0.18;
            corps.rotation.y = -0.38 + e * 0.75;
          } else if (g === "crochet") {                       // le bras plie a l'horizontale, qui balaie
            brasD.rotation.x = -1.57;
            brasD.rotation.z = 1.35 - e * 1.1;
            brasD.rotation.y = -e * 0.6;
            corps.rotation.y = -0.38 + e * 0.95;
          } else if (g === "uppercut") {                      // de bas en haut, en poussant sur les jambes
            brasD.rotation.x = -0.7 - e * 1.9;
            brasD.rotation.z = 0.2;
            bassin.position.y = -0.1 * (1 - e);
            corps.rotation.y = -0.2 + e * 0.45;
            corps.rotation.x = -e * 0.08;
          } else if (g === "pied") {                          // coup de pied circulaire
            jambeD.rotation.x = -1.5 * e;
            jambeD.rotation.z = 0.55 * e;
            corps.rotation.z = -0.28 * e;
            brasG.rotation.z = -0.6 * e - 0.3;
          } else if (g === "touche") {                        // on encaisse : la tete part en arriere
            cou.rotation.x = -0.55 * e;
            corps.rotation.x = -0.14 * e;
            brasG.rotation.x = -1.4;
            brasD.rotation.x = -1.4;
          } else if (g === "ko") {                            // K.-O. : on tombe a la renverse et on reste au sol
            const chute = Math.min(1, u * 2.6);
            corps.rotation.x = -chute * 1.45;
            corps.position.y = chute * 0.1;
            brasG.rotation.z = -1.2 * chute;
            brasD.rotation.z = 1.2 * chute;
            brasG.rotation.x = brasD.rotation.x = 0;
          }
        }
        if (k < 0.05) etat.geste = null;
      } else {
        brasD.rotation.y = 0;
      }
      if (etat.emoji) {
        const reste = etat.emojiFin - t;
        etat.emoji.position.y = 2.25 * echelle + (2.8 - reste) * 0.12;
        etat.emoji.material.opacity = Math.min(1, reste / 0.5);
        if (reste <= 0) retirerEmoji();
      }
      // Clignement des yeux
      etat.clignement -= dt;
      if (etat.clignement < 0) etat.clignement = 2.5 + Math.random() * 3.5;
      y.scale.y = etat.clignement < 0.12 ? 0.12 : 1;
      // Bulle
      if (etat.bulle) {
        const reste = etat.bulleFin - t;
        etat.bulle.material.opacity = Math.min(1, reste / 0.6);
        if (reste <= 0) {
          racine.remove(etat.bulle);
          etat.bulle.material.map.dispose();
          etat.bulle.material.dispose();
          etat.bulle = null;
        }
      }
    },
    geste(nom, t, duree = 2.4, options = {}) {
      etat.gesteRole = options.role || 0;          // geste a deux : 0 = celui qui propose, 1 = l'autre
      if (GRIMACES[nom]) {
        retirerEmoji();
        etat.emoji = spriteEmoji(GRIMACES[nom]);
        etat.emoji.position.y = 2.25 * echelle;
        racine.add(etat.emoji);
        etat.emojiFin = t + 2.8;
        if (SEULEMENT_VISAGE.has(nom)) return;
      }
      etat.geste = nom;
      etat.gesteFin = t + duree;
      etat.gesteDuree = duree;
    },
    activite(a) { etat.activite = a || 0; },
    // la place du conducteur dans le vehicule (decalage du corps assis), ou null
    siege(s) { etat.siege = s || null; },
    effort(v) { etat.effort = v; },
    // des gants de boxe (la couleur du coin sur le ring ; null : on les enleve)
    gants(couleur) {
      if (etat.gants?.couleur === couleur) return;
      if (etat.gants) { for (const m of etat.gants.mains) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } etat.gants = null; }
      if (!couleur) return;
      const mains = [brasG, brasD].map((bras) => {
        const gant = new Mesh(new SphereGeometry(0.085, 14, 10), new MeshLambertMaterial({ color: couleur }));
        gant.scale.set(1, 1.15, 1.2);
        gant.position.set(0, MAIN_Y, 0.04);
        bras.add(gant);
        return gant;
      });
      etat.gants = { couleur, mains };
    },
    // une arme de poing dans la main droite (les policiers en service et les recherches, en ville) ; false : on la range
    arme(oui) {
      if (Boolean(etat.arme) === Boolean(oui)) return;
      if (etat.arme) { etat.arme.removeFromParent(); etat.arme.traverse((o) => { o.geometry?.dispose(); }); etat.arme = null; return; }
      const g = new Group();
      const metal = new MeshLambertMaterial({ color: "#1F2328" });
      const canon = new Mesh(new BoxGeometry(0.035, 0.05, 0.2), metal);
      canon.position.set(0, 0, 0.08);
      const crosse = new Mesh(new BoxGeometry(0.035, 0.11, 0.05), metal);
      crosse.position.set(0, -0.06, -0.01);
      crosse.rotation.x = -0.25;
      g.add(canon, crosse);
      g.position.set(0, MAIN_Y, 0.06);
      brasD.add(g);
      etat.arme = g;
    },
    // une chasuble d'equipe par-dessus la tenue (null : on l'enleve)
    chasuble(couleur) {
      if (etat.chasuble?.userData.couleur === couleur) return;
      if (etat.chasuble) { b.remove(etat.chasuble); etat.chasuble = null; }
      if (!couleur) return;
      etat.chasuble = new Mesh(GEO_CHASUBLE, materiauChasuble(couleur));
      etat.chasuble.position.y = 0.27;
      etat.chasuble.scale.set(k.l, 1, k.p);
      etat.chasuble.userData.couleur = couleur;
      b.add(etat.chasuble);
    },
    releve(v, jambes = 0) { etat.releve = v; etat.releveJambes = jambes; },   // allonge : angle du buste et des jambes
    plat(couleur) {                                  // la couleur de la prochaine bouchee
      etat.couleurPlat = couleur;
      if (etat.fourchette) etat.fourchette.userData.morceau.material.color.set(couleur);
    },
    jus(couleur) {                                   // la couleur du prochain verre
      etat.couleurJus = couleur;
      if (etat.verre) etat.verre.userData.jus.material.color.set(couleur);
    },     // 0 = bras en bas, 1 = charge levee (null : animation automatique)
    cadence(v) { etat.cadence = v; },   // vitesse des jambes au tapis et au velo (null : normale)
    dire(texte, t, duree = 6 + Math.min(6, texte.length / 20)) {
      if (etat.bulle) { racine.remove(etat.bulle); etat.bulle.material.map.dispose(); etat.bulle.material.dispose(); }
      const tex = new CanvasTexture(dessinerBulle(texte));
      tex.colorSpace = SRGBColorSpace;
      const s = new Sprite(new SpriteMaterial({ map: tex, depthWrite: false, depthTest: false, transparent: true, toneMapped: false }));
      s.scale.set(2.2, 1.1, 1);
      s.position.y = 2.55 * echelle;
      s.renderOrder = 6;
      racine.add(s);
      etat.bulle = s;
      etat.bulleFin = t + duree;
    },
    asseoir(oui) { etat.assis = oui; },
    detail(niveau) { if (R) t.userData.detail?.(niveau); },   // joueurs lointains : tete a faible nombre de triangles
    liberer() {
      racine.traverse((o) => {
        if (o.geometry && o.geometry !== GEO_CHASUBLE && !o.geometry.userData.partage) o.geometry.dispose();
        if (o.material && o.material !== MATERIAU && o.material !== METAL && o.material !== FONTE && o.material !== VITRE && o !== etat.chasuble && !o.material.userData.partage) { if (o.material.map !== logoTexture) o.material.map?.dispose(); o.material.dispose(); }
      });
    },
  };

  // le personnage par defaut : un modele Quaternius a la place du petit bonhomme (qui reste pour les costumes et les photos).
  // Le modele suit le groupe « corps » (assis, allonge, plongeon) ; les gestes, bulles, etiquette et emojis restent ceux d'avant.
  if (modeleDispo(a)) {
    let M = null;
    try { M = creerCorpsModele(a, k); } catch (e) { console.warn("[personnages] corps du modele impossible, bonhomme de secours :", e?.message || e); }
    if (M) {
      bassin.visible = false;
      corps.add(M.scene);
      M.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      const animerAvant = API.animer, libererAvant = API.liberer;
      API.animer = (dt, t, vitesse) => {
        animerAvant(dt, t, vitesse);
        // assis (chaise, canape, voiture, moto, velo) : le modele prend la pose du bonhomme (angles des cuisses, des bras, du
        // buste) et ses hanches descendent a la hauteur des siennes, sur le siege
        const ps = etat.poseAssise;
        const pose = ps ? { cuisseG: jambeG.rotation.x, cuisseD: jambeD.rotation.x, brasG: brasG.rotation.x, brasD: brasD.rotation.x, buste: b.rotation.x, genou: ps.genou, hanches: Y.hanche + bassin.position.y } : null;
        // un personnage a plus de 110 m (le brouillard le cache presque) n'est ni anime ni dessine : ses ~60 os ne coutent plus rien
        const cam = globalThis.__villa?.camera;
        if (cam) {
          M.scene.getWorldPosition(posLoin);
          const dx = posLoin.x - cam.position.x; const dz = posLoin.z - cam.position.z;
          const loin = dx * dx + dz * dz > 110 * 110;
          if (loin) { if (M.scene.visible) M.scene.visible = false; return; }
          if (!M.scene.visible) M.scene.visible = true;
        }
        M.maj(dt, vitesse, etat.geste && t < etat.gesteFin ? etat.geste : null, etat.assis || Boolean(ps), pose);
      };
      API.liberer = () => { M.liberer(); libererAvant(); };
    }
  }
  return API;
}

let logoTexture = null;
function logoTshirt() {
  if (!logoTexture) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 64;
    const g = c.getContext("2d");
    g.font = "800 44px \"JetBrains Mono\", Consolas, monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#FFFFFF";
    g.fillText("LIB", 64, 34);
    logoTexture = new CanvasTexture(c);
    logoTexture.colorSpace = SRGBColorSpace;
  }
  const m = new Mesh(new PlaneGeometry(0.16, 0.08), new MeshBasicMaterial({ map: logoTexture, transparent: true, toneMapped: false }));
  m.position.set(0, 0.3, 0.117);
  return m;
}

// Petite fonction utile a l'editeur d'avatar : une couleur de texte lisible sur un fond.
export const lisible = (hex) => (new Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6 ? "#0D2240" : "#FFFFFF");
export { cacheTextes, etiquette as fabriquerEtiquette };
