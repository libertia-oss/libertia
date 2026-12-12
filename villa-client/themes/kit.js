// La trousse a batir des lieux EXCLUSIFS de chaque ville (voir docs/VILLES_UNIQUES.md) : des plateformes sur l'eau avec leurs
// garde-corps, des salles qu'on visite pour de vrai (une porte, des murs pleins, un toit), des tours, une fete du soir avec
// feu d'artifice (un seul appel de dessin, tout se passe dans le vertex shader). Les themes (afrique-lieux.js,
// neige-lieux.js, asie-lieux.js, ameriques-lieux.js) s'en servent ; rien ici ne depend d'une ville.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Mesh, Points, Quaternion, ShaderMaterial, Vector3 } from "three";
import { boite, boule, cone, fusion, mur, obstacle, piece, pignon, pyramide, tronc } from "./commun.js";
import { lumineux } from "../graphisme.js";

export const BORD_QUAI = 33;       // a l'est de x = 33, c'est la terre (le quai) ; a l'ouest, la lagune

// ---------------------------------------------------------------- les plateformes sur l'eau
// rects : des rectangles locaux {x0,x1,z0,z1} dont l'union forme le ponton / la jetee / l'ile. On perce la lagune (ouvertures), on
// pose une estrade qu'on peut parcourir (rampes), des garde-corps (murs de collision + rambarde dessinee) sur tout le contour
// qui n'est pas la terre, et des pilotis. Rend la liste des pieces a fusionner.
export function plateforme(ctx, rects, { h = 0.16, couleur = "#8B6B45", pilotis = "#4A2F1B", rambarde = "#5E4128", profond = 1.6, pasPilotis = 3.5 } = {}) {
  const l = [];
  for (const r of rects) {
    ctx.ouvertures.push({ ...r });
    ctx.rampes.push({ type: "estrade", x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, rot: 0, l: r.x1 - r.x0, p: r.z1 - r.z0, h });
    l.push(boite(r.x1 - r.x0, 0.12, r.z1 - r.z0, couleur, (r.x0 + r.x1) / 2, h - 0.12, (r.z0 + r.z1) / 2));
    // quelques planches plus claires (le dessus de la jetee n'est pas un aplat)
    for (let z = r.z0 + 1.1; z < r.z1 - 0.3; z += 1.1) l.push(boite(r.x1 - r.x0 - 0.1, 0.01, 0.05, "#6E5133", (r.x0 + r.x1) / 2, h + 0.003, z));
    for (let x = r.x0 + 1; x < r.x1; x += pasPilotis) for (let z = r.z0 + 1; z < r.z1; z += pasPilotis) l.push(tronc(0.13, 0.13, profond + h, 5, pilotis, x, -profond, z));
  }
  // le contour : une grille de 0,5 m, les aretes dont l'autre cote n'est ni plateforme ni terre portent un garde-corps
  const c = 0.5;
  const minx = Math.min(...rects.map((r) => r.x0)); const maxx = Math.max(...rects.map((r) => r.x1));
  const minz = Math.min(...rects.map((r) => r.z0)); const maxz = Math.max(...rects.map((r) => r.z1));
  const nx = Math.ceil((maxx - minx) / c); const nz = Math.ceil((maxz - minz) / c);
  const plein = new Uint8Array(nx * nz);
  for (const r of rects) for (let i = Math.floor((r.x0 - minx) / c + 0.01); i < Math.ceil((r.x1 - minx) / c - 0.01); i++) for (let k = Math.floor((r.z0 - minz) / c + 0.01); k < Math.ceil((r.z1 - minz) / c - 0.01); k++) plein[k * nx + i] = 1;
  const dedans = (i, k) => (i >= 0 && k >= 0 && i < nx && k < nz ? plein[k * nx + i] === 1 : false);
  const terre = (i) => minx + (i + 0.5) * c >= BORD_QUAI;
  const segment = (x0, x1, z0, z1) => {
    mur(ctx.murs, x0, x1, z0, z1);
    const long = Math.max(x1 - x0, z1 - z0);
    const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
    l.push(boite(x1 - x0, 0.07, z1 - z0, rambarde, cx, h + 0.95, cz));
    const horiz = (x1 - x0) > (z1 - z0);
    for (let s = 0; s <= long + 0.01; s += 2) l.push(boite(0.1, 1.0, 0.1, rambarde, horiz ? x0 + Math.min(s, long) : cx, h, horiz ? cz : z0 + Math.min(s, long)));
  };
  // aretes verticales (face ouest / est de chaque cellule), fusionnees par colonnes
  for (const [dx, cote] of [[-1, "o"], [1, "e"]]) {
    for (let i = 0; i < nx; i++) {
      let debut = -1;
      for (let k = 0; k <= nz; k++) {
        const ar = k < nz && dedans(i, k) && !dedans(i + dx, k) && !(dx === 1 && terre(i + 1)) ;
        if (ar && debut < 0) debut = k;
        if (!ar && debut >= 0) {
          const x = minx + (cote === "o" ? i : i + 1) * c;
          segment(x - 0.15, x + 0.15, minz + debut * c, minz + k * c);
          debut = -1;
        }
      }
    }
  }
  // aretes horizontales (face nord / sud)
  for (const dz of [-1, 1]) {
    for (let k = 0; k < nz; k++) {
      let debut = -1;
      for (let i = 0; i <= nx; i++) {
        const ar = i < nx && dedans(i, k) && !dedans(i, k + dz);
        if (ar && debut < 0) debut = i;
        if (!ar && debut >= 0) {
          const z = minz + (dz === -1 ? k : k + 1) * c;
          segment(minx + debut * c, minx + i * c, z - 0.15, z + 0.15);
          debut = -1;
        }
      }
    }
  }
  return l;
}

// ---------------------------------------------------------------- une salle qu'on visite
// Un batiment aux murs pleins avec une porte (ou deux) : on y entre, on s'y promene. face de la porte : "n","s","e","o" ;
// c : le centre de la porte (x pour n/s, z pour e/o), l : sa largeur. toit : "plat" | "pignon" | "pyramide" | "pagode" | "dome".
export function salle(ctx, { x0, x1, z0, z1, y = 0, h = 5, murs = "#E8DCC6", toitCouleur = "#8A4B2A", toit = "plat", portes = [], plinthe = "#B9A98D", epais = 0.45, sol = "#CBB89A", haut = 0.9 }) {
  const l = [];
  const porteDe = (face) => portes.find((p) => p.face === face);
  const mursDe = [["n", z0, z0 + epais, x0, x1], ["s", z1 - epais, z1, x0, x1], ["o", x0, x0 + epais, z0, z1], ["e", x1 - epais, x1, z0, z1]];
  l.push(boite(x1 - x0, 0.06, z1 - z0, sol, (x0 + x1) / 2, y + 0.115, (z0 + z1) / 2));
  for (const [face, a, b, c0, c1] of mursDe) {
    const p = porteDe(face);
    const horiz = face === "n" || face === "s";
    const morceaux = p ? [[c0, p.c - p.l / 2], [p.c + p.l / 2, c1]] : [[c0, c1]];
    for (const [m0, m1] of morceaux) {
      if (m1 - m0 < 0.05) continue;
      const w = m1 - m0;
      if (horiz) { l.push(boite(w, h, b - a, murs, (m0 + m1) / 2, y, (a + b) / 2), boite(w + 0.1, 0.8, b - a + 0.1, plinthe, (m0 + m1) / 2, y, (a + b) / 2)); mur(ctx.murs, m0, m1, a, b); }
      else { l.push(boite(b - a, h, w, murs, (a + b) / 2, y, (m0 + m1) / 2), boite(b - a + 0.1, 0.8, w + 0.1, plinthe, (a + b) / 2, y, (m0 + m1) / 2)); mur(ctx.murs, a, b, m0, m1); }
    }
    if (p) {   // le linteau au-dessus de la porte (3,2 m de passage)
      const hp = p.haut || 3.2;
      if (horiz) l.push(boite(p.l, h - hp, b - a, murs, p.c, y + hp, (a + b) / 2)); else l.push(boite(b - a, h - hp, p.l, murs, (a + b) / 2, y + hp, p.c));
    }
  }
  // le toit : une dalle qui deborde, puis la forme choisie
  l.push(boite(x1 - x0 + 0.8, 0.4, z1 - z0 + 0.8, toitCouleur, (x0 + x1) / 2, y + h, (z0 + z1) / 2));
  const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2; const L = x1 - x0 + 1; const P = z1 - z0 + 1;
  if (toit === "pignon") l.push(pignon(L, P, haut * 2.2, toitCouleur, cx, y + h + 0.4, cz));
  else if (toit === "pyramide") l.push(pyramide(L, P, haut * 2.6, toitCouleur, cx, y + h + 0.4, cz));
  else if (toit === "pagode") {
    l.push(pyramide(L + 1.4, P + 1.4, 1.5, toitCouleur, cx, y + h + 0.3, cz));
    l.push(boite(L * 0.5, 1.6, P * 0.5, murs, cx, y + h + 1.5, cz), pyramide(L * 0.8, P * 0.8, 1.4, toitCouleur, cx, y + h + 3.0, cz));
  } else if (toit === "dome") l.push(boule(Math.min(L, P) * 0.42, toitCouleur, cx, y + h + 0.4, cz, 1, 0.8, 1));
  return l;
}

// un banc de bois (assise et deux pieds), une lanterne
export const banc = (x, z, couleur = "#7A5230") => [boite(1.6, 0.1, 0.45, couleur, x, 0.42, z), boite(0.12, 0.42, 0.4, "#3A2A1A", x - 0.7, 0, z), boite(0.12, 0.42, 0.4, "#3A2A1A", x + 0.7, 0, z)];
export const lanterne = (x, y, z, couleur = "#F59E0B", r = 0.22) => boule(r, couleur, x, y, z, 1, 1.25, 1);

// une barre droite d'un point a un autre (jambes de tour, haubans, rayons) ; a, b : [x, y, z]
export function barre(a, b, r, couleur, seg = 6) {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = new CylinderGeometry(r, r, d.length(), seg, 1);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()));
  return piece(g, couleur, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

// une tour effilee en etages (un mat de plus en plus mince) : rend les pieces et un obstacle au pied
export function mat(ctx, x, z, h, rBas, rHaut, couleur, seg = 8) {
  obstacle(ctx.obstacles, x, z, rBas * 2, rBas * 2);
  return [piece(new CylinderGeometry(rHaut, rBas, h, seg, 1).translate(0, h / 2, 0), couleur, x, 0, z)];
}

// un mesh pour la geometrie fusionnee des lieux (faces des deux cotes : on voit les murs de l'interieur des salles)
export function meshLieux(ctx, pieces, { rugosite = 0.85, ombre = true } = {}) {
  const m = new Mesh(fusion(pieces), ctx.Mat({ vertexColors: true, roughness: rugosite, side: DoubleSide }));
  m.castShadow = ombre;
  m.receiveShadow = true;
  return m;
}

// des pieces colorees qui eclairent d'elles-memes (enseignes verticales, vitres de train) : un seul objet, halo la nuit
export function emissif(pieces, intensite = 1.4) {
  const m = new Mesh(fusion(pieces), lumineux({ vertexColors: true, intensite }));
  m.userData.sansOmbre = true;
  m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- une fete du soir (feu d'artifice)
// La fete suit l'horloge reelle (comme la meteo) : tous les joueurs la voient en meme temps. periodeMin : toutes les N minutes,
// pendant dureeMin ; les artifices sont des points dessines par la carte graphique (aucun calcul sur le processeur).
export function creerFete(m, { nom, texte, periodeMin = 40, dureeMin = 5, decalageMin = 0, centre, couleurs = ["#FFD166", "#EF476F"], nombre = 420, hauteur = 26, etendue = 16 }) {
  const CYCLE = periodeMin * 60000;
  const phase = (t = Date.now()) => ((t + decalageMin * 60000) % CYCLE);
  const actif = (t = Date.now()) => phase(t) < dureeMin * 60000;
  const telephone = m.telephone || m.qualite === "economie";
  const n = telephone ? 0 : m.qualite === "haute" ? nombre : Math.round(nombre * 0.5);
  let points = null;
  let uniforms = null;
  if (n > 0) {
    const geo = new BufferGeometry();
    const dir = new Float32Array(n * 4);
    let s = 91;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2; const b = Math.acos(2 * r() - 1);
      dir.set([Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a), Math.floor(i / (n / 12)) + r() * 0.01], i * 4);
    }
    geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute("aDir", new BufferAttribute(dir, 4));
    uniforms = { uT: { value: 0 }, uA: { value: 0 }, uC: { value: new Vector3(centre[0], centre[1], centre[2]) }, uC1: { value: new Color(couleurs[0]) }, uC2: { value: new Color(couleurs[1] || couleurs[0]) }, uPixel: { value: 600 }, uHaut: { value: hauteur }, uEt: { value: etendue } };
    const mat = new ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
      vertexShader: `uniform float uT; uniform float uA; uniform vec3 uC; uniform float uPixel; uniform float uHaut; uniform float uEt; attribute vec4 aDir; varying vec3 vCol; varying float vA; uniform vec3 uC1; uniform vec3 uC2;
        void main(){ float b = floor(aDir.w); float age = mod(uT - b * 2.1, 25.2); float vie = 3.2;
          vec3 c = uC + vec3(sin(b * 7.1) * uEt, uHaut + mod(b * 5.3, 9.0), cos(b * 3.7) * uEt);
          float vit = 7.0 + fract(sin(aDir.x * 91.7 + aDir.z * 12.3) * 4375.5) * 5.0;
          vec3 p = c + normalize(aDir.xyz) * vit * (1.0 - exp(-age * 1.6)) / 1.6; p.y -= 2.2 * age * age * 0.5;
          vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(uPixel * 0.22 / max(-mv.z, 1.0), 1.0, 9.0);
          vA = (age < vie ? 1.0 - age / vie : 0.0) * uA; vCol = mix(uC1, uC2, fract(b * 0.37 + aDir.x * 0.3)); }`,
      fragmentShader: "varying vec3 vCol; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(vCol * 1.6, vA * (1.0 - r * 1.8)); }",
    });
    points = new Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 22;
    points.visible = false;
    points.userData.sansOmbre = true;
    m.scene.add(points);
  }
  let etait = false;
  return {
    actif,
    maj(t, enVille, nuit) {
      const on = enVille && actif();
      if (on && !etait) m.ui?.toast?.(nom, texte, 7000);
      etait = on;
      if (!points) return;
      points.visible = on && nuit > 0.25;
      if (!points.visible) return;
      uniforms.uT.value = (phase() / 1000) % 25.2;
      uniforms.uA.value = Math.min(1, nuit * 1.4);
      uniforms.uPixel.value = (m.renderer.domElement.height || 800) * 0.5;
    },
    liberer() { if (points) { m.scene.remove(points); points.geometry.dispose(); points.material.dispose(); } },
  };
}

// ---------------------------------------------------------------- un hasard stable par position (le meme pour tout le monde)
export const alea = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

export { boite, boule, cone, pignon, pyramide, tronc, piece };
