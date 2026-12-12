// La vegetation realiste dessinee dans le jeu (sans fichier a telecharger) : palmiers (tronc annele, palmes decoupees
// foliole par foliole), bananiers (grandes feuilles dechirees) et touffes d'herbe en 3D sur les pelouses autour du
// joueur. Les feuillages bougent au vent (le meme vent que les arbres, voir arbres.js).
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, DoubleSide, InstancedMesh, MeshStandardMaterial,
  Object3D, RepeatWrapping, SRGBColorSpace, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { aVent } from "./arbres.js";

function toile(l, hh, dessin) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = hh;
  dessin(c.getContext("2d"), l, hh);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
const hasard = (graine) => { let s = graine >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// ---------------------------------------------------------------- les textures
// une palme : la nervure centrale et, de chaque cote, des folioles fines et pendantes (fond transparent)
function texturePalme() {
  const r = hasard(41);
  return toile(256, 512, (g, l, hh) => {
    g.clearRect(0, 0, l, hh);
    for (let i = 0; i < 46; i++) {
      const y = 14 + (i / 46) * (hh - 30);
      const long = (l / 2 - 8) * Math.sin(Math.PI * (0.12 + 0.88 * (i / 46))) * (0.85 + r() * 0.15);
      for (const cote of [-1, 1]) {
        const v = 70 + r() * 50;
        g.fillStyle = `rgb(${v * 0.45 | 0},${v | 0},${v * 0.3 | 0})`;
        g.beginPath();
        g.moveTo(l / 2, y);
        g.quadraticCurveTo(l / 2 + cote * long * 0.5, y + 4, l / 2 + cote * long, y + 26 + r() * 10);
        g.quadraticCurveTo(l / 2 + cote * long * 0.5, y + 12, l / 2, y + 7);
        g.fill();
      }
    }
    g.fillStyle = "#7A6A3A";
    g.fillRect(l / 2 - 3, 0, 6, hh);
  });
}
// une feuille de bananier : large, vert tendre, nervures paralleles, quelques dechirures
function textureBananier() {
  const r = hasard(57);
  return toile(256, 512, (g, l, hh) => {
    g.clearRect(0, 0, l, hh);
    g.fillStyle = "#6FA83C";
    g.beginPath();
    g.moveTo(l / 2, 4);
    g.bezierCurveTo(l - 6, hh * 0.2, l - 6, hh * 0.8, l / 2, hh - 4);
    g.bezierCurveTo(6, hh * 0.8, 6, hh * 0.2, l / 2, 4);
    g.fill();
    g.strokeStyle = "rgba(40,70,20,0.35)";
    g.lineWidth = 1;
    for (let y = 20; y < hh - 20; y += 7) { g.beginPath(); g.moveTo(l / 2, y); g.lineTo(8, y + 30); g.moveTo(l / 2, y); g.lineTo(l - 8, y + 30); g.stroke(); }
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 9; i++) { const y = 40 + r() * (hh - 80); const cote = r() < 0.5 ? 0 : l; g.fillRect(Math.min(cote, l / 2 + 6), y, Math.abs(cote - l / 2) - 6, 2); }
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#C9D99A";
    g.fillRect(l / 2 - 3, 0, 6, hh);
  });
}
// l'ecorce annelee du palmier (les cicatrices des anciennes palmes)
function textureStipe() {
  const r = hasard(23);
  const t = toile(128, 256, (g, l, hh) => {
    g.fillStyle = "#8A7A62";
    g.fillRect(0, 0, l, hh);
    for (let y = 0; y < hh; y += 16) {
      g.fillStyle = "rgba(40,30,20,0.55)";
      g.fillRect(0, y, l, 3);
      g.fillStyle = "rgba(255,240,210,0.18)";
      g.fillRect(0, y + 4, l, 2);
    }
    for (let i = 0; i < 2500; i++) { g.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.08)"; g.fillRect(r() * l, r() * hh, 1 + r() * 2, 1); }
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
// des brins d'herbe (fond transparent), du vert sombre a la base au vert clair et sec en pointe
function textureHerbe() {
  const r = hasard(91);
  return toile(256, 128, (g, l, hh) => {
    g.clearRect(0, 0, l, hh);
    for (let i = 0; i < 70; i++) {
      const x = r() * l;
      const h = hh * (0.45 + r() * 0.55);
      const pente = (r() - 0.5) * 30;
      const d = g.createLinearGradient(0, hh, 0, hh - h);
      d.addColorStop(0, "#2E4F1C");
      d.addColorStop(0.6, `hsl(${85 + r() * 20},45%,${34 + r() * 10}%)`);
      d.addColorStop(1, `hsl(${70 + r() * 15},40%,${55 + r() * 10}%)`);
      g.fillStyle = d;
      g.beginPath();
      g.moveTo(x - 2.5, hh);
      g.quadraticCurveTo(x + pente * 0.3, hh - h * 0.6, x + pente, hh - h);
      g.quadraticCurveTo(x + pente * 0.3 + 1, hh - h * 0.6, x + 2.5, hh);
      g.fill();
    }
  });
}

// ---------------------------------------------------------------- les geometries
// une bande courbe le long d'une ligne (palmes, feuilles) : largeur variable, pliee en V le long de la nervure
function bande(points, largeur, pli, cote) {
  const pos = [];
  const uv = [];
  const idx = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const t = i / (n - 1);
    const w = largeur(t);
    for (const [k, s] of [[0, -1], [1, 0], [2, 1]]) {
      pos.push(p.x + cote.x * s * w, p.y + (s === 0 ? pli * w : -Math.abs(s) * pli * w * 0.6), p.z + cote.z * s * w);
      uv.push(k / 2, 1 - t);
    }
    if (i < n - 1) {
      const a = i * 3;
      idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// un tronc qui suit une courbe et s'affine (anneaux de 8 cotes)
function stipe(courbe, r0, r1, anneaux = 14, cotes = 8) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= anneaux; i++) {
    const t = i / anneaux;
    const c = courbe.getPoint(t);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= cotes; j++) {
      const a = (j / cotes) * Math.PI * 2;
      pos.push(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r);
      uv.push(j / cotes, c.y / 1.6);
    }
  }
  for (let i = 0; i < anneaux; i++) {
    for (let j = 0; j < cotes; j++) {
      const a = i * (cotes + 1) + j;
      const b = a + cotes + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// le cocotier : un stipe courbe d'environ 7 m, une couronne de 14 palmes qui retombent
export function geosPalmier(graine = 1) {
  const r = hasard(graine * 131 + 7);
  const H = 6.6 + r() * 1.2;
  const penche = 0.4 + r() * 0.6;
  const cap = r() * Math.PI * 2;
  const dx = Math.cos(cap);
  const dz = Math.sin(cap);
  const courbe = new CatmullRomCurve3([0, 0.3, 0.6, 1].map((t) => new Vector3(dx * penche * t * t, H * t, dz * penche * t * t)));
  const tronc = stipe(courbe, 0.2, 0.13);
  const sommet = courbe.getPoint(1);
  const palmes = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.3;
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const cote = new Vector3(-dir.z, 0, dir.x);
    const L = 3.4 + r() * 0.8;
    const montee = 0.3 + r() * 0.5;
    const pts = [];
    for (let k = 0; k <= 9; k++) {
      const t = k / 9;
      pts.push(new Vector3(sommet.x + dir.x * L * t, sommet.y + montee * t * 2.2 - (montee + 1.5) * t * t * 1.6, sommet.z + dir.z * L * t));
    }
    palmes.push(bande(pts, (t) => 0.62 * Math.sin(Math.PI * Math.min(1, 0.08 + t)), 0.25, cote));
  }
  return { tronc, feuilles: mergeGeometries(palmes) };
}

// le bananier : un faux tronc vert, 7 grandes feuilles arquees
export function geosBananier(graine = 1) {
  const r = hasard(graine * 71 + 3);
  const H = 1.9;
  const tronc = stipe(new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0, H, 0)]), 0.16, 0.1, 4, 8);
  const feuilles = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.4;
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const cote = new Vector3(-dir.z, 0, dir.x);
    const L = 2 + r() * 0.5;
    const pts = [];
    for (let k = 0; k <= 7; k++) {
      const t = k / 7;
      pts.push(new Vector3(dir.x * L * t * 0.9, H - 0.1 + 1.3 * t - 1.6 * t * t, dir.z * L * t * 0.9));
    }
    feuilles.push(bande(pts, (t) => 0.38 * Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.95)), 0.15, cote));
  }
  return { tronc, feuilles: mergeGeometries(feuilles) };
}

export function matieresPalmiers() {
  const ecorce = textureStipe();
  const matStipe = new MeshStandardMaterial({ map: ecorce, color: new Color("#FFFFFF"), roughness: 0.95 });
  const matPalme = new MeshStandardMaterial({ map: texturePalme(), color: new Color("#B8D088"), alphaTest: 0.45, side: DoubleSide, roughness: 0.75 });
  aVent(matPalme, 0.02, 3);
  const matTroncBananier = new MeshStandardMaterial({ color: new Color("#7E9A4A"), roughness: 0.8 });
  const matBananier = new MeshStandardMaterial({ map: textureBananier(), alphaTest: 0.45, side: DoubleSide, roughness: 0.6 });
  aVent(matBananier, 0.03, 0.8);
  return { matStipe, matPalme, matTroncBananier, matBananier };
}

// ---------------------------------------------------------------- l'herbe en 3D autour du joueur
// Des touffes (3 plans croises) posees sur les pelouses dans un rayon autour de la camera, a des places fixes (le
// hasard depend de la place) : l'herbe ne « nage » pas quand on marche. Recalculees quand la camera a bouge de 4 m.
export function creerHerbe(parent, zones, { nombre = 8000, rayon = 30, pas = 0.6 } = {}) {
  const plans = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const c = Math.cos(a) * 0.3;
    const s = Math.sin(a) * 0.3;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array([-c, 0, -s, c, 0, s, c, 0.3, s, -c, 0.3, -s]), 3));
    g.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setAttribute("normal", new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));      // (eclairees comme le sol)
    g.setIndex([0, 1, 2, 0, 2, 3]);
    plans.push(g);
  }
  const geo = mergeGeometries(plans);
  const mat = new MeshStandardMaterial({ map: textureHerbe(), alphaTest: 0.5, side: DoubleSide, roughness: 0.9, color: new Color("#E8FFB8") });
  aVent(mat, 0.25, 0);
  const herbe = new InstancedMesh(geo, mat, nombre);
  herbe.count = 0;
  herbe.frustumCulled = false;
  herbe.userData.sansOmbre = true;          // (des milliers de petites ombres : trop cher pour rien)
  parent.add(herbe);
  const o = new Object3D();
  let cx = Infinity;
  let cz = Infinity;
  const h = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };
  // les cases (1 m) sans herbe : sous une maison construite, ses brins percent les sols et l'eau de la piscine
  const sans = new Map();
  const interdit = new Set();
  const cleCase = (ix, iz) => (ix + 4096) * 8192 + (iz + 4096);
  return {
    herbe,
    // id : ce qui a pose les cases (une parcelle) ; cases : [[ix, iz], ...] en cases de la ville ; vide ou null : on rend la pelouse
    sansHerbe(id, cases) {
      if (cases?.length) sans.set(id, cases); else if (!sans.delete(id)) return;
      interdit.clear();
      for (const l of sans.values()) for (const [ix, iz] of l) interdit.add(cleCase(ix, iz));
      cx = Infinity;                                 // l'image suivante recalcule les touffes
    },
    // x, z : la camera, en coordonnees de la ville
    maj(x, z) {
      if (Math.hypot(x - cx, z - cz) < 4) return;
      cx = x;
      cz = z;
      const proches = zones.filter((q) => x > q.x0 - rayon && x < q.x1 + rayon && z > q.z0 - rayon && z < q.z1 + rayon);
      let n = 0;
      if (proches.length) {
        const x0 = Math.floor((x - rayon) / pas) * pas;
        const z0 = Math.floor((z - rayon) / pas) * pas;
        for (let gx = x0; gx < x + rayon && n < nombre; gx += pas) {
          for (let gz = z0; gz < z + rayon && n < nombre; gz += pas) {
            const px = gx + h(gx, gz) * pas;
            const pz = gz + h(gz, gx) * pas;
            const d = Math.hypot(px - x, pz - z);
            if (d > rayon) continue;
            const q = proches.find((zz) => px > zz.x0 + 0.2 && px < zz.x1 - 0.2 && pz > zz.z0 + 0.2 && pz < zz.z1 - 0.2);
            if (!q) continue;
            if (interdit.size && interdit.has(cleCase(Math.floor(px), Math.floor(pz)))) continue;
            o.position.set(px, q.y, pz);
            o.rotation.set(0, h(px, pz) * 6.28, 0);
            o.scale.setScalar((0.7 + h(pz, px) * 0.6) * Math.min(1, (rayon - d) / 6));       // (plus petite au bord : pas de limite nette)
            o.updateMatrix();
            herbe.setMatrixAt(n++, o.matrix);
          }
        }
      }
      herbe.count = n;
      herbe.instanceMatrix.needsUpdate = true;
    },
  };
}
