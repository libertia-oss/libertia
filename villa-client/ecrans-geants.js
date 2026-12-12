// Les ecrans geants de la ville (facon Times Square) : poses sur les FACADES des grands immeubles des boulevards, a plus de
// 6 m du sol, jamais au milieu d'une rue. Ils n'ont aucune emprise au sol : rien a heurter, la circulation passe dessous.
// Chaque ecran repasse en boucle des annonces payees par les joueurs (voir publicite.js) et des spots maison animes
// (marques inventees). La nuit, ils brillent (lumineux() de graphisme.js : le halo du post-traitement fait le reste).
// Leger : une toile par ecran, repeinte seulement s'il est proche et devant la camera (15 i/s en haute, 8 en moyenne,
// une image fixe en economie), jamais plus de 2 repeints par image.
import { BoxGeometry, CanvasTexture, Group, Mesh, PlaneGeometry, SRGBColorSpace, Vector3 } from "three";
import * as V from "../lib/jeux/ville.js";
import { lumineux, matiere } from "./graphisme.js";

export const DUREE_SPOT_MS = 10000;
const HAUT_MIN = 9.4;                 // un immeuble d'au moins 2 etages (9,6 m) : l'ecran commence a 5,2 m du sol au plus bas (les enseignes finissent a 5 m)
const MAX_ECRANS = { haute: 14, moyenne: 9, economie: 6 };
const PORTEE = { haute: 130, moyenne: 80, economie: 60 };
const CADENCE = { haute: 1 / 15, moyenne: 1 / 8, economie: 1 / 2 };

// Les spots maison : des dessins animes, sans aucune vraie marque.
const SPOTS = [
  { nom: "LAGUNE COLA", sous: "la fraîcheur qui pétille", fond: ["#FF3D5A", "#FF9A3D"], style: "bulles" },
  { nom: "RÉSEAU AZUR", sous: "5G dans toute la ville", fond: ["#0E7AE6", "#12D6C7"], style: "ondes" },
  { nom: "TURBO ÉCLAIR", sous: "le rêve de vitesse", fond: ["#1A1B1E", "#E8590C"], style: "vitesse" },
  { nom: "LIBERTIA FM", sous: "la radio de la ville · 24 h / 24", fond: ["#7048E8", "#C2255C"], style: "barres" },
  { nom: "PORT BURGER", sous: "frites dorées, sauce maison", fond: ["#F2B705", "#E8590C"], style: "pulse" },
  { nom: "AIR SOLÉRA", sous: "décollez vers d’autres villes", fond: ["#2F9E44", "#0E7AE6"], style: "etoiles" },
];

// ---------------------------------------------------------------- le choix des emplacements
const NORMALE = { s: [0, 1], n: [0, -1], e: [1, 0], o: [-1, 0] };
const ROT = { s: 0, n: Math.PI, e: Math.PI / 2, o: -Math.PI / 2 };

// facades : [{ face, x0, x1, z0, z1, haut }] (coordonnees locales, fournies par ville.js) -> emplacements des ecrans.
// Les grands carrefours d'abord (les plus proches, en « geant »), puis des facades espacees d'au moins 50 m.
export function choisirEmplacements(toutes, qualite = "haute") {
  const donneSurRue = (f) => { const [nx, nz] = NORMALE[f.face]; const mur = f.face === "n" ? f.z0 : f.face === "s" ? f.z1 : f.face === "e" ? f.x1 : f.x0; const [cx, cz] = [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2]; return V.surVoie(nx ? mur + nx * 5 : cx, nz ? mur + nz * 5 : cz); };
  const facades = toutes.filter((f) => f.haut >= HAUT_MIN && donneSurRue(f));          // assez haut pour rester au-dessus des enseignes et des passants
  const max = MAX_ECRANS[qualite] || MAX_ECRANS.haute;
  const centre = (f) => [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2];
  const choisis = [];
  const libre = (f) => {
    const [cx, cz] = centre(f);
    return choisis.every((c) => c.f !== f && (Math.hypot(centre(c.f)[0] - cx, centre(c.f)[1] - cz) > 50 || c.f.face !== f.face && Math.hypot(centre(c.f)[0] - cx, centre(c.f)[1] - cz) > 30));
  };
  const carrefours = [];
  for (const ru of V.RUES) for (const av of V.AVENUES) {
    if (ru.x < av.x0 || ru.x > av.x1 || av.z < ru.z0 || av.z > ru.z1 || (ru.l <= 12 && av.l <= 12)) continue;
    carrefours.push({ x: ru.x, z: av.z, poids: (ru.l > 12 && av.l > 12 ? 2 : 1) });
  }
  carrefours.sort((a, b) => b.poids - a.poids);
  for (const c of carrefours) {
    const proches = facades.map((f) => ({ f, d: Math.hypot(centre(f)[0] - c.x, centre(f)[1] - c.z) })).filter((e) => e.d < 60 && libre(e.f)).sort((a, b) => a.d - b.d);
    for (const e of proches.slice(0, c.poids)) {
      if (choisis.length >= max || !libre(e.f)) continue;
      choisis.push({ f: e.f, geant: true });
    }
  }
  for (const f of [...facades].sort((a, b) => (b.boulevard - a.boulevard) || (b.haut - a.haut))) {
    if (choisis.length >= max) break;
    if (libre(f)) choisis.push({ f, geant: false });
  }
  return choisis.map(({ f, geant }, i) => {
    const largeurFace = f.face === "n" || f.face === "s" ? f.x1 - f.x0 : f.z1 - f.z0;
    const w = Math.min(largeurFace - 1.5, geant ? 14 : 10);
    const hh = Math.min(geant ? 6 : 4.4, f.haut - 1.0 - 5.2);
    const [cx, cz] = centre(f);
    const [nx, nz] = NORMALE[f.face];
    const mur = f.face === "n" ? f.z0 : f.face === "s" ? f.z1 : f.face === "e" ? f.x1 : f.x0;
    return {
      id: i, geant, w, h: hh, face: f.face, rot: ROT[f.face],
      x: nx ? mur : cx, z: nz ? mur : cz, y: f.haut - 1.0 - hh,      // le haut de l'ecran reste sous la corniche
      nx, nz,
    };
  }).filter((e) => e.w >= 6);
}

// ---------------------------------------------------------------- les dessins (toile 2D, coordonnees en fraction de la toile)
const cache = new Map();
function degrade(g, W, H, c0, c1) {
  const d = g.createLinearGradient(0, 0, W, H);
  d.addColorStop(0, c0); d.addColorStop(1, c1);
  g.fillStyle = d;
  g.fillRect(0, 0, W, H);
}
function texteAjuste(g, texte, x, y, largeurMax, taille, police = "system-ui, sans-serif", graisse = "800") {
  let t = taille;
  g.font = `${graisse} ${t}px ${police}`;
  while (g.measureText(texte).width > largeurMax && t > 10) { t -= 2; g.font = `${graisse} ${t}px ${police}`; }
  g.fillText(texte, x, y);
}
function peindreSpot(g, W, H, t, s) {
  degrade(g, W, H, s.fond[0], s.fond[1]);
  g.save();
  if (s.style === "bulles") {
    g.fillStyle = "rgba(255,255,255,0.25)";
    for (let i = 0; i < 14; i++) { const x = ((i * 0.137 + 0.05) % 1) * W; const y = H - ((t * 0.12 + i * 0.31) % 1.2) * H; g.beginPath(); g.arc(x, y, 6 + (i % 4) * 4, 0, 6.3); g.fill(); }
  } else if (s.style === "ondes") {
    g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 3;
    for (let k = 0; k < 4; k++) { g.beginPath(); for (let x = 0; x <= W; x += 8) { const y = H * (0.25 + k * 0.17) + Math.sin(x * 0.03 + t * 2 + k) * H * 0.05; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  } else if (s.style === "vitesse") {
    g.fillStyle = "rgba(255,255,255,0.3)";
    for (let i = 0; i < 12; i++) { const y = (i / 12) * H + 6; const x = ((t * 0.9 + i * 0.37) % 1.4 - 0.2) * W; g.fillRect(x, y, W * 0.22, 3); }
  } else if (s.style === "barres") {
    g.fillStyle = "rgba(255,255,255,0.35)";
    const n = 22; for (let i = 0; i < n; i++) { const v = 0.25 + 0.65 * Math.abs(Math.sin(t * 3 + i * 0.7) * Math.cos(t * 1.7 + i)); const bw = W / n; g.fillRect(i * bw + 2, H - v * H * 0.55, bw - 4, v * H * 0.55); }
  } else if (s.style === "pulse") {
    const r = (Math.sin(t * 3) * 0.5 + 0.5) * H * 0.18 + H * 0.15;
    g.fillStyle = "rgba(255,255,255,0.22)"; g.beginPath(); g.arc(W * 0.86, H * 0.5, r, 0, 6.3); g.fill(); g.beginPath(); g.arc(W * 0.12, H * 0.5, r * 0.7, 0, 6.3); g.fill();
  } else {
    g.fillStyle = "rgba(255,255,255,0.8)";
    for (let i = 0; i < 30; i++) { const x = (i * 0.211 + t * 0.02 * (1 + i % 3)) % 1 * W; const y = (i * 0.173) % 1 * H; g.fillRect(x, y, 2 + (i % 3), 2 + (i % 3)); }
  }
  g.restore();
  // le balayage de lumiere
  const bx = ((t * 0.35) % 1.6 - 0.3) * W;
  const b = g.createLinearGradient(bx - 40, 0, bx + 40, 0);
  b.addColorStop(0, "rgba(255,255,255,0)"); b.addColorStop(0.5, "rgba(255,255,255,0.28)"); b.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = b; g.fillRect(0, 0, W, H);
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "#FFFFFF";
  g.shadowColor = "rgba(0,0,0,0.45)"; g.shadowBlur = 8;
  const pouls = 1 + Math.sin(t * 4) * 0.025;
  g.save(); g.translate(W / 2, H * 0.42); g.scale(pouls, pouls);
  g.fillStyle = "#FFFFFF"; texteAjuste(g, s.nom, 0, 0, W * 0.9, H * 0.34);
  g.restore();
  g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,0.88)";
  texteAjuste(g, s.sous, W / 2, H * 0.78, W * 0.86, H * 0.13, "system-ui, sans-serif", "600");
}
function peindreAnnonce(g, W, H, t, a) {
  degrade(g, W, H, a.couleur || "#1A1B1E", "#000000");
  g.globalAlpha = 0.35; g.fillStyle = a.couleur || "#1A1B1E"; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
  // un cadre de lampes qui chenille
  g.fillStyle = "#FFFFFF";
  const n = 34;
  for (let i = 0; i < n; i++) {
    if (((i + Math.floor(t * 6)) % 3) !== 0) continue;
    const u = i / n; const per = 2 * (W + H); const p = u * per;
    let x; let y;
    if (p < W) { x = p; y = 6; } else if (p < W + H) { x = W - 6; y = p - W; } else if (p < 2 * W + H) { x = W - (p - W - H); y = H - 6; } else { x = 6; y = H - (p - 2 * W - H); }
    g.fillRect(x - 3, y - 3, 6, 6);
  }
  g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = "rgba(0,0,0,0.5)"; g.shadowBlur = 8;
  g.fillStyle = "#FFFFFF";
  if (a.emoji) { g.font = `${Math.round(H * 0.3)}px system-ui, sans-serif`; g.fillText(a.emoji, W / 2, H * 0.26 + Math.sin(t * 3) * 3); }
  texteAjuste(g, a.texte || "", W / 2, a.emoji ? H * 0.58 : H * 0.45, W * 0.88, H * 0.22);
  g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,0.75)";
  texteAjuste(g, a.nom ? `Annonce de ${a.nom} · appli 📣 Pub` : "Téléphone › 📣 Pub", W / 2, H * 0.88, W * 0.8, H * 0.09, "system-ui, sans-serif", "500");
}
function peindreLibre(g, W, H, t) {
  degrade(g, W, H, "#1A1B1E", "#2B2D33");
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = `rgba(255,255,255,${0.7 + Math.sin(t * 3) * 0.25})`;
  texteAjuste(g, "📣 Votre publicité ici", W / 2, H * 0.45, W * 0.86, H * 0.24);
  g.fillStyle = "rgba(255,255,255,0.7)";
  texteAjuste(g, "Téléphone › 📣 Pub", W / 2, H * 0.78, W * 0.7, H * 0.11, "system-ui, sans-serif", "500");
}

// la liste des contenus d'un ecran a un instant : annonces des joueurs et spots maison, decales d'un ecran a l'autre
export function contenuA(i, annonces, maintenantMs) {
  const liste = [...(annonces || []).map((a) => ({ sorte: "annonce", a })), ...SPOTS.map((s) => ({ sorte: "spot", s }))];
  const tour = Math.floor(maintenantMs / DUREE_SPOT_MS);
  return liste[(tour + i * 2) % liste.length];
}

// ---------------------------------------------------------------- la construction
// Cree (une fois par ville construite) les ecrans ; renvoie { maj(annonces), liberer() }.
export function installerEcrans(m, ville) {
  const qualite = m.qualite === "ultra" ? "haute" : (m.qualite || "haute");
  const emplacements = choisirEmplacements(ville.facadesPub || [], qualite);
  const groupe = new Group();
  groupe.userData.sansOmbre = true;
  const cadre = matiere(m, { color: "#25282D", roughness: 0.55, metalness: 0.5 });
  const ecrans = emplacements.map((e) => {
    const g = new Group();
    const W = e.geant ? 512 : 384;
    const H = Math.round(W * e.h / e.w);
    const toile = document.createElement("canvas");
    toile.width = W; toile.height = H;
    const tex = new CanvasTexture(toile);
    tex.colorSpace = SRGBColorSpace;
    tex.generateMipmaps = false;
    const boitier = new Mesh(new BoxGeometry(e.w + 0.5, e.h + 0.5, 0.32), cadre);
    boitier.position.z = 0.16;
    const verre = new Mesh(new PlaneGeometry(e.w, e.h), lumineux({ map: tex, intensite: 1.15 }));
    verre.position.z = 0.33;
    boitier.userData.sansOmbre = true;
    g.add(boitier, verre);
    g.position.set(e.x + e.nx * 0.02 + V.OX, e.y + e.h / 2, e.z + e.nz * 0.02 + V.OZ);
    g.rotation.y = e.rot;
    groupe.add(g);
    return { e, g, toile, tex, ctx: toile.getContext("2d"), W, H, dernier: -1, genre: null };
  });
  m.scene.add(groupe);
  let annonces = [];
  let derniereImage = 0;
  let depart = performance.now();
  const peindre = (s, t, maintenantMs) => {
    const c = contenuA(s.e.id, annonces, maintenantMs);
    if (c.sorte === "annonce") peindreAnnonce(s.ctx, s.W, s.H, t, c.a);
    else if (c.sorte === "spot") peindreSpot(s.ctx, s.W, s.H, t, c.s);
    else peindreLibre(s.ctx, s.W, s.H, t);
    s.tex.needsUpdate = true;
  };
  // premiere peinture de tous les ecrans (une image fixe) : meme loin, ils ne sont jamais noirs
  for (const s of ecrans) peindre(s, 0, Date.now());
  const maj = (dt) => {
    const maintenantMs = Date.now();
    derniereImage += dt;
    if (derniereImage < CADENCE[qualite]) return;
    derniereImage = 0;
    const t = (performance.now() - depart) / 1000;
    const cam = m.camera;
    if (!cam) return;
    const dir = cam.getWorldDirection(direction);
    let repeints = 0;
    for (const s of ecrans) {
      const px = s.g.position.x - cam.position.x; const pz = s.g.position.z - cam.position.z;
      const d = Math.hypot(px, pz);
      const rotation = Math.floor(maintenantMs / DUREE_SPOT_MS);
      const change = s.dernier !== rotation;
      if (d > PORTEE[qualite]) { if (change) { s.dernier = rotation; s.sale = true; } continue; }
      if (dir && (px * dir.x + pz * dir.z) / (d || 1) < -0.2 && d > 12) continue;          // derriere la camera
      // vu de dos : l'ecran est contre la facade, il ne montre que sa face
      if ((px * s.e.nx + pz * s.e.nz) > 0 && d > 6) continue;
      if (qualite === "economie" && !change && !s.sale) continue;
      if (repeints >= 2) continue;
      s.dernier = rotation; s.sale = false;
      repeints++;
      peindre(s, t, maintenantMs);
    }
  };
  return {
    emplacements,
    ecrans,
    groupe,
    maj,
    annonces(liste) { annonces = liste || []; for (const s of ecrans) s.sale = true; },
    liberer() {
      m.scene.remove(groupe);
      for (const s of ecrans) { s.tex.dispose(); s.g.children.forEach((c) => { c.geometry?.dispose(); if (c.material !== cadre) c.material?.dispose(); }); }
      cadre.dispose();
    },
  };
}
const direction = new Vector3();
