// Les toiles peintes de la ville de Soléra (facades, asphalte, trottoirs, eau...), dessinees dans des canvas :
// aucune image a telecharger. Chaque style de facade a sa version « nuit » (fenetres allumees) pour l'emission.
import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from "three";

// hasard reproductible (meme ville pour tous)
export function tirage(graine) {
  let s = graine >>> 0 || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function toile(l, hh, dessin, repeter = true, anisotropie = 4) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = hh;
  dessin(c.getContext("2d"), l, hh);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  if (repeter) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = anisotropie;
  return t;
}

export function grain(g, l, hh, n, clair = 0.06, fonce = 0.08, r = Math.random) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * clair})` : `rgba(0,0,0,${r() * fonce})`;
    g.fillRect(r() * l, r() * hh, 1 + r() * 2.5, 1 + r() * 2.5);
  }
}

// ---------------------------------------------------------------- les facades
// 4 travees de 3,5 m sur 4 etages de 3,2 m (cases de 128 px). Le mur est clair (la couleur de chaque immeuble vient
// des sommets). Quatre styles : classique, balcons (linge aux rambardes), volets, moderne (bandeaux vitres).
export const STYLES_FACADE = ["classique", "balcons", "volets", "moderne"];

function mur(g, L, r, style) {
  g.fillStyle = "#F2EEE6";
  g.fillRect(0, 0, L, L);
  // l'enduit : des plaques un peu plus claires ou plus sombres, le grain, les coulures de pluie
  for (let i = 0; i < 70; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${0.04 + r() * 0.07})` : `rgba(90,70,50,${0.02 + r() * 0.05})`;
    g.fillRect(r() * L, r() * L, 18 + r() * 70, 14 + r() * 50);
  }
  grain(g, L, L, 11000, 0.05, 0.07, r);
  for (let i = 0; i < 46; i++) {
    const x = r() * L;
    const y = r() * L;
    const d = g.createLinearGradient(0, y, 0, y + 30 + r() * 80);
    d.addColorStop(0, `rgba(60,50,40,${0.06 + r() * 0.08})`);
    d.addColorStop(1, "rgba(60,50,40,0)");
    g.fillStyle = d;
    g.fillRect(x, y, 2 + r() * 5, 30 + r() * 80);
  }
  // un pied de mur sale (toutes les 4 etages, en bas de chaque case du bas)
  const pied = g.createLinearGradient(0, L - 34, 0, L);
  pied.addColorStop(0, "rgba(70,55,40,0)");
  pied.addColorStop(1, "rgba(70,55,40,0.18)");
  g.fillStyle = pied;
  g.fillRect(0, L - 34, L, 34);
  if (style === "moderne") {
    // une trame de joints d'enduit
    g.fillStyle = "rgba(0,0,0,0.05)";
    for (let k = 0; k < L; k += 64) g.fillRect(k, 0, 2, L);
  }
}

function fenetreClassique(g, x, y, f, r) {
  // l'encadrement et le linteau en relief
  g.fillStyle = "rgba(0,0,0,0.16)";
  g.fillRect(x - 7, y - 7, 82, 76);
  g.fillStyle = "#E4DED2";
  g.fillRect(x - 5, y - 5, 78, 72);
  if (f.volet) {
    // volets persiennes fermes
    g.fillStyle = f.couleurVolet;
    g.fillRect(x, y, 68, 62);
    g.fillStyle = "rgba(0,0,0,0.3)";
    for (let k = 3; k < 62; k += 5) g.fillRect(x, y + k, 68, 2);
    g.fillStyle = "rgba(255,255,255,0.14)";
    for (let k = 1; k < 62; k += 5) g.fillRect(x, y + k, 68, 1);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(x + 33, y, 2, 62);
  } else {
    // la vitre : un reflet du ciel qui degrade, un rideau derriere
    const v = g.createLinearGradient(x, y, x + 20, y + 62);
    v.addColorStop(0, "#9DB8CC");
    v.addColorStop(0.5, "#5F7D93");
    v.addColorStop(1, "#2B3A48");
    g.fillStyle = v;
    g.fillRect(x, y, 68, 62);
    if (f.rideau) { g.fillStyle = f.couleurRideau; g.globalAlpha = 0.75; g.fillRect(x, y, 26 + r() * 14, 62); g.globalAlpha = 1; }
    g.fillStyle = "rgba(255,255,255,0.22)";
    g.beginPath(); g.moveTo(x + 4, y + 4); g.lineTo(x + 26, y + 4); g.lineTo(x + 6, y + 58); g.lineTo(x + 4, y + 58); g.fill();
    g.fillStyle = "#EDEBE6";
    g.fillRect(x + 32, y, 4, 62);
    g.fillRect(x, y + 28, 68, 3);
    g.fillRect(x, y, 68, 3);
    g.fillRect(x, y + 59, 68, 3);
    g.fillRect(x, y, 3, 62);
    g.fillRect(x + 65, y, 3, 62);
  }
  // l'appui de fenetre
  g.fillStyle = "#D5CFC3";
  g.fillRect(x - 9, y + 62, 86, 7);
  g.fillStyle = "rgba(0,0,0,0.22)";
  g.fillRect(x - 9, y + 69, 86, 3);
  if (f.clim) { g.fillStyle = "#EDEDED"; g.fillRect(x + 72, y + 30, 26, 18); g.fillStyle = "#9AA0A6"; g.fillRect(x + 75, y + 33, 20, 12); g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x + 72, y + 46, 26, 3); }
  if (f.plante) { g.fillStyle = "#6B4226"; g.fillRect(x + 6, y + 52, 18, 10); g.fillStyle = "#3F8B3A"; g.beginPath(); g.arc(x + 15, y + 48, 11, 0, 7); g.fill(); }
}

function balcon(g, x, y, f, r) {
  // la dalle, la rambarde a barreaux, un peu de linge
  g.fillStyle = "#CFC9BD";
  g.fillRect(x - 14, y + 46, 96, 8);
  g.fillStyle = "rgba(0,0,0,0.25)";
  g.fillRect(x - 14, y + 54, 96, 4);
  g.fillStyle = f.couleurRambarde;
  g.fillRect(x - 14, y + 20, 96, 3);
  for (let k = 0; k < 96; k += 7) g.fillRect(x - 14 + k, y + 20, 2, 28);
  if (f.linge) {
    for (let k = 0; k < 3; k++) {
      g.fillStyle = ["#E04F5F", "#F4B63A", "#3B82F6", "#F8F8F8", "#2FA84F"][Math.floor(r() * 5)];
      g.fillRect(x - 6 + k * 24 + r() * 6, y + 24, 14 + r() * 6, 20 + r() * 6);
    }
  }
}

// retourne { c, nuit, fenetres } ; « nuit » est noire sauf les fenetres allumees (carte d'emission)
export function texturesFacade(style, graine) {
  const L = 512;
  const r = tirage(graine);
  const fenetres = [];
  const couleursVolet = ["#3E7C5A", "#6B4A2B", "#2F5D8C", "#8A3B2E", "#4F6F52"];
  const rideaux = ["#E9D8B4", "#F3E6E0", "#BFD4E8", "#E8B7B0", "#D8E8C6"];
  for (let e = 0; e < 4; e++) {
    for (let t = 0; t < 4; t++) {
      fenetres.push({
        e, t, allumee: r() < 0.5, volet: style === "volets" ? r() < 0.8 : r() < 0.3, clim: r() < 0.22, balcon: style === "balcons" ? e > 0 && r() < 0.85 : e > 0 && r() < 0.12,
        rideau: r() < 0.65, plante: r() < 0.12, linge: r() < 0.5, couleurVolet: couleursVolet[Math.floor(r() * couleursVolet.length)],
        couleurRideau: rideaux[Math.floor(r() * rideaux.length)], couleurRambarde: ["#5F6368", "#3C4044", "#7A3F2E"][Math.floor(r() * 3)], teinteNuit: r() < 0.7 ? "#FFD99A" : "#CFE3FF",
      });
    }
  }
  const c = toile(L, L, (g) => {
    mur(g, L, r, style);
    if (style === "moderne") {
      for (let e = 0; e < 4; e++) {
        const y = (3 - e) * 128 + 28;
        const v = g.createLinearGradient(0, y, 0, y + 76);
        v.addColorStop(0, "#A9C3D6");
        v.addColorStop(0.55, "#5B7C93");
        v.addColorStop(1, "#2D4152");
        g.fillStyle = "rgba(0,0,0,0.2)";
        g.fillRect(0, y - 4, L, 88);
        g.fillStyle = v;
        g.fillRect(0, y, L, 76);
        g.fillStyle = "rgba(255,255,255,0.16)";
        for (let k = 0; k < L; k += 128) { g.beginPath(); g.moveTo(k + 8, y + 2); g.lineTo(k + 60, y + 2); g.lineTo(k + 20, y + 74); g.lineTo(k + 8, y + 74); g.fill(); }
        g.fillStyle = "#E6E3DC";
        for (let k = 0; k <= L; k += 64) g.fillRect(k - 2, y, 4, 76);
        g.fillRect(0, y, L, 3);
        g.fillRect(0, y + 73, L, 3);
        g.fillStyle = `hsl(${(e * 37 + graine * 13) % 360},35%,52%)`;
        g.fillRect(0, y + 88, L, 14);
        g.fillStyle = "rgba(0,0,0,0.12)";
        g.fillRect(0, y + 102, L, 5);
      }
    } else {
      for (const f of fenetres) {
        const x = f.t * 128 + 30;
        const y = (3 - f.e) * 128 + 34;
        fenetreClassique(g, x, y, f, r);
        if (f.balcon) balcon(g, x, y, f, r);
      }
    }
    // la bande en relief entre les etages (une corniche d'etage)
    for (let e = 0; e < 4; e++) {
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(0, e * 128 + 122, L, 2);
      g.fillStyle = "rgba(0,0,0,0.1)";
      g.fillRect(0, e * 128 + 124, L, 5);
    }
  });
  const nuit = toile(L, L, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, L, L);
    if (style === "moderne") {
      for (let e = 0; e < 4; e++) {
        const y = (3 - e) * 128 + 28;
        for (let k = 0; k < 8; k++) {
          if (r() < 0.45) continue;
          g.fillStyle = r() < 0.7 ? "#FFD99A" : "#CFE3FF";
          g.fillRect(k * 64 + 3, y + 4, 58, 68);
        }
      }
      return;
    }
    for (const f of fenetres) {
      if (!f.allumee || f.volet) continue;
      const x = f.t * 128 + 30;
      const y = (3 - f.e) * 128 + 34;
      const v = g.createLinearGradient(x, y, x, y + 62);
      v.addColorStop(0, f.teinteNuit);
      v.addColorStop(1, "#C98B4A");
      g.fillStyle = v;
      g.fillRect(x + 2, y + 2, 64, 58);
      if (f.rideau) { g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x + 2, y + 2, 20, 58); }
    }
  });
  // les vitres (carte de rugosite G et de metal B, sans couleur) : le mur reste mat, le verre devient lisse et renvoie
  // le ciel, le soleil et les autres immeubles (les volets fermes, eux, restent mats)
  const verre = toile(L, L, (g) => {
    g.fillStyle = "rgb(0,255,0)";
    g.fillRect(0, 0, L, L);
    const vitre = "rgb(0,14,150)";
    if (style === "moderne") {
      for (let e = 0; e < 4; e++) {
        const y = (3 - e) * 128 + 28;
        g.fillStyle = vitre;
        g.fillRect(0, y, L, 76);
        g.fillStyle = "rgb(0,170,40)";
        for (let k = 0; k <= L; k += 64) g.fillRect(k - 2, y, 4, 76);
      }
      return;
    }
    for (const f of fenetres) {
      if (f.volet) continue;
      const x = f.t * 128 + 30;
      const y = (3 - f.e) * 128 + 34;
      g.fillStyle = vitre;
      g.fillRect(x, y, 68, 62);
      g.fillStyle = "rgb(0,170,40)";
      g.fillRect(x + 32, y, 4, 62);
      g.fillRect(x, y + 28, 68, 3);
    }
  });
  verre.colorSpace = NoColorSpace;
  return { c, nuit, verre };
}

// ---------------------------------------------------------------- les rez-de-chaussee (boutiques)
// 4 travees de 3,5 m (3,2 m de haut) : rideaux metalliques, vitrines, portes. Version « nuit » : vitrines allumees.
export function texturesBoutiques() {
  const r = tirage(11);
  const sortes = [];
  for (let t = 0; t < 4; t++) sortes.push(r());
  const dessin = (nuit) => (g, l, hh) => {
    if (nuit) { g.fillStyle = "#000"; g.fillRect(0, 0, l, hh); } else {
      g.fillStyle = "#E9E4DA";
      g.fillRect(0, 0, l, hh);
      for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.06})`; g.fillRect(r() * l, r() * hh, 30 + r() * 80, 10 + r() * 30); }
      grain(g, l, hh, 3000, 0.06, 0.08, r);
    }
    for (let t = 0; t < 4; t++) {
      const x = t * 128 + 10;
      const s = sortes[t];
      if (s < 0.4) {
        // rideau metallique baisse
        if (nuit) continue;
        const d = g.createLinearGradient(0, 30, 0, 128);
        d.addColorStop(0, "#9AA1A8");
        d.addColorStop(1, "#767D84");
        g.fillStyle = d;
        g.fillRect(x, 30, 108, 98);
        g.fillStyle = "rgba(0,0,0,0.22)";
        for (let k = 30; k < 128; k += 5) g.fillRect(x, k, 108, 2);
        g.fillStyle = "rgba(255,255,255,0.1)";
        for (let k = 31; k < 128; k += 5) g.fillRect(x, k, 108, 1);
        g.fillStyle = "#4B5057";
        g.fillRect(x + 90, 100, 10, 6);
      } else if (s < 0.75) {
        // vitrine
        if (nuit) {
          const d = g.createLinearGradient(0, 32, 0, 122);
          d.addColorStop(0, "#FFE6B0");
          d.addColorStop(1, "#E7A95B");
          g.fillStyle = d;
          g.fillRect(x + 6, 32, 46, 90);
          g.fillRect(x + 56, 32, 46, 90);
          g.fillStyle = "rgba(0,0,0,0.3)";
          for (let k = 0; k < 5; k++) g.fillRect(x + 8 + k * 20, 60 + (k % 2) * 14, 14, 30);
          continue;
        }
        g.fillStyle = "#2A3640";
        g.fillRect(x, 26, 108, 102);
        const d = g.createLinearGradient(0, 32, 0, 122);
        d.addColorStop(0, "rgba(170,205,225,0.55)");
        d.addColorStop(1, "rgba(60,80,95,0.4)");
        g.fillStyle = d;
        g.fillRect(x + 6, 32, 46, 90);
        g.fillRect(x + 56, 32, 46, 90);
        // des articles derriere la vitre
        for (let k = 0; k < 5; k++) { g.fillStyle = ["#E04F5F", "#F4B63A", "#3B82F6", "#2FA84F", "#F5F5F5"][k % 5]; g.globalAlpha = 0.7; g.fillRect(x + 9 + k * 20, 70 + (k % 2) * 12, 14, 30); }
        g.globalAlpha = 1;
        g.fillStyle = "rgba(255,255,255,0.18)";
        g.beginPath(); g.moveTo(x + 8, 34); g.lineTo(x + 30, 34); g.lineTo(x + 10, 118); g.lineTo(x + 8, 118); g.fill();
      } else {
        // porte pleine avec son imposte
        if (nuit) continue;
        g.fillStyle = "#7A4A2A";
        g.fillRect(x + 26, 34, 56, 94);
        g.fillStyle = "rgba(0,0,0,0.2)";
        g.fillRect(x + 32, 42, 20, 38);
        g.fillRect(x + 56, 42, 20, 38);
        g.fillRect(x + 32, 88, 20, 34);
        g.fillRect(x + 56, 88, 20, 34);
        g.fillStyle = "#C9A227";
        g.fillRect(x + 72, 82, 5, 5);
      }
    }
    if (!nuit) {
      g.fillStyle = "rgba(0,0,0,0.18)";
      g.fillRect(0, 0, l, 7);
      const pied = g.createLinearGradient(0, hh - 22, 0, hh);
      pied.addColorStop(0, "rgba(60,45,30,0)");
      pied.addColorStop(1, "rgba(60,45,30,0.25)");
      g.fillStyle = pied;
      g.fillRect(0, hh - 22, l, 22);
    }
  };
  return { c: toile(512, 128, dessin(false)), nuit: toile(512, 128, dessin(true)) };
}

// ---------------------------------------------------------------- les sols
export function textureAsphalte() {
  const r = tirage(21);
  return toile(512, 512, (g, l, hh) => {
    g.fillStyle = "#4A4D52";
    g.fillRect(0, 0, l, hh);
    // des plaques de reparation et des zones plus claires, usees
    for (let i = 0; i < 14; i++) { g.fillStyle = r() < 0.5 ? `rgba(30,32,36,${0.06 + r() * 0.08})` : `rgba(120,122,128,${0.04 + r() * 0.06})`; g.fillRect(r() * l, r() * hh, 30 + r() * 120, 20 + r() * 80); }
    // les bandes de roulement : plus sombres et plus lisses, au milieu des voies
    for (const x of [0.17, 0.35, 0.65, 0.83]) { const d = g.createLinearGradient((x - 0.05) * l, 0, (x + 0.05) * l, 0); d.addColorStop(0, "rgba(0,0,0,0)"); d.addColorStop(0.5, "rgba(0,0,0,0.16)"); d.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = d; g.fillRect((x - 0.05) * l, 0, 0.1 * l, hh); }
    grain(g, l, hh, 26000, 0.08, 0.14, r);
    // fissures
    g.lineCap = "round";
    // (discretes : de pres, des fissures trop marquees ressemblent a des gribouillis repetes a chaque dalle)
    for (let i = 0; i < 12; i++) {
      g.strokeStyle = `rgba(10,10,12,${0.1 + r() * 0.12})`;
      g.lineWidth = 0.6 + r() * 0.8;
      g.beginPath();
      let x = r() * l;
      let y = r() * hh;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 40; y += (r() - 0.3) * 40; g.lineTo(x, y); }
      g.stroke();
    }
    // taches d'huile et gommes
    for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(10,10,14,${0.1 + r() * 0.1})`; g.beginPath(); g.ellipse(r() * l, r() * hh, 8 + r() * 18, 5 + r() * 10, r() * 3, 0, 7); g.fill(); }
  });
}

export function textureTrottoir() {
  const r = tirage(22);
  return toile(256, 256, (g, l, hh) => {
    g.fillStyle = "#B9B2A6";
    g.fillRect(0, 0, l, hh);
    // des dalles de teintes un peu differentes
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.08})` : `rgba(80,60,40,${r() * 0.08})`; g.fillRect(i * 64, j * 64, 64, 64); }
    grain(g, l, hh, 5000, 0.07, 0.09, r);
    g.strokeStyle = "rgba(0,0,0,0.2)";
    g.lineWidth = 2;
    for (let k = 0; k <= l; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, hh); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(l, k); g.stroke(); }
    g.strokeStyle = "rgba(255,255,255,0.18)";
    g.lineWidth = 1;
    for (let k = 1; k <= l; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, hh); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(l, k); g.stroke(); }
    // un peu de terre et de mousse dans les joints
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(70,100,50,${0.1 + r() * 0.2})`; g.fillRect(Math.floor(r() * 4) * 64 + r() * 6, r() * hh, 2 + r() * 3, 2 + r() * 3); }
  });
}

export function textureTerre() {
  const r = tirage(23);
  return toile(256, 256, (g, l, hh) => {
    g.fillStyle = "#A9774E";
    g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 30; i++) { g.fillStyle = r() < 0.5 ? `rgba(150,90,50,${0.1 + r() * 0.15})` : `rgba(200,150,100,${0.08 + r() * 0.1})`; g.beginPath(); g.ellipse(r() * l, r() * hh, 10 + r() * 30, 6 + r() * 18, r() * 3, 0, 7); g.fill(); }
    grain(g, l, hh, 9000, 0.07, 0.12, r);
  });
}

export function textureHerbe() {
  const r = tirage(24);
  return toile(256, 256, (g, l, hh) => {
    g.fillStyle = "#5E9442";
    g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? `rgba(120,170,70,${0.1 + r() * 0.15})` : `rgba(40,90,35,${0.1 + r() * 0.15})`; g.beginPath(); g.ellipse(r() * l, r() * hh, 8 + r() * 26, 5 + r() * 14, r() * 3, 0, 7); g.fill(); }
    grain(g, l, hh, 9000, 0.07, 0.12, r);
    // des brins
    for (let i = 0; i < 600; i++) { g.strokeStyle = r() < 0.5 ? "rgba(130,190,80,0.35)" : "rgba(30,80,30,0.35)"; g.lineWidth = 1; const x = r() * l; const y = r() * hh; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 4); g.stroke(); }
  });
}

export function textureToit() {
  const r = tirage(25);
  return toile(256, 256, (g, l, hh) => {
    g.fillStyle = "#9C9890";
    g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 12; i++) { g.fillStyle = r() < 0.5 ? `rgba(50,50,55,${0.1 + r() * 0.15})` : `rgba(200,195,185,${0.1 + r() * 0.12})`; g.fillRect(r() * l, r() * hh, 30 + r() * 90, 20 + r() * 60); }
    grain(g, l, hh, 6000, 0.06, 0.12, r);
  });
}

// des bandes d'auvent (toile rayee blanche et couleur) : la couleur vient des sommets
export function textureAuvent() {
  return toile(64, 64, (g) => {
    g.fillStyle = "#FFFFFF";
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#9A9A9A";
    for (let k = 0; k < 64; k += 16) g.fillRect(k, 0, 8, 64);
    g.fillStyle = "rgba(0,0,0,0.12)";
    g.fillRect(0, 58, 64, 6);
  });
}

// l'eau de la lagune : des petites vagues claires et sombres (le decalage de la texture la fait bouger)
export function textureEau(base = "#2C6E78") {            // (la teinte vient de eau.js teinteEau : une seule logique pour les quatre villes et leurs cartes)
  const r = tirage(26);
  return toile(512, 512, (g, l, hh) => {
    g.fillStyle = base;
    g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 400; i++) {
      const x = r() * l;
      const y = r() * hh;
      const w = 10 + r() * 36;
      g.strokeStyle = r() < 0.55 ? `rgba(200,240,245,${0.05 + r() * 0.14})` : `rgba(10,40,55,${0.06 + r() * 0.14})`;
      g.lineWidth = 1 + r() * 2;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + w / 2, y - 3 - r() * 4, x + w, y);
      g.stroke();
    }
  });
}

// un halo (disque doux) pour les lumieres de la nuit
export function textureHalo() {
  return toile(64, 64, (g) => {
    const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, "rgba(255,255,255,1)");
    d.addColorStop(0.25, "rgba(255,255,255,0.45)");
    d.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = d;
    g.fillRect(0, 0, 64, 64);
  }, false);
}

// une ombre douce (tache sombre) sous les arbres et les voitures
export function textureOmbre() {
  return toile(64, 64, (g) => {
    const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, "rgba(0,0,0,0.55)");
    d.addColorStop(0.55, "rgba(0,0,0,0.3)");
    d.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = d;
    g.fillRect(0, 0, 64, 64);
  }, false);
}

// l'ombre au pied d'un immeuble : un degrade qui s'eteint en s'eloignant du mur (haut de la texture = au mur)
export function textureOmbreMur() {
  return toile(8, 64, (g) => {
    const d = g.createLinearGradient(0, 0, 0, 64);
    d.addColorStop(0, "rgba(0,0,0,0.5)");
    d.addColorStop(0.4, "rgba(0,0,0,0.2)");
    d.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = d;
    g.fillRect(0, 0, 8, 64);
  }, false);
}

// ---------------------------------------------------------------- la plage et la salle de jeux
export function textureSable() {
  const r = tirage(31);
  return toile(256, 256, (g, l, hh) => {
    g.fillStyle = "#E8CF9A";
    g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 26; i++) { g.fillStyle = r() < 0.5 ? `rgba(255,245,210,${0.1 + r() * 0.12})` : `rgba(190,150,90,${0.08 + r() * 0.12})`; g.beginPath(); g.ellipse(r() * l, r() * hh, 14 + r() * 40, 6 + r() * 14, r() * 3, 0, 7); g.fill(); }
    grain(g, l, hh, 14000, 0.1, 0.12, r);
    // de petits coquillages et des ondulations
    for (let i = 0; i < 14; i++) { g.strokeStyle = "rgba(170,130,80,0.22)"; g.lineWidth = 1.5; const y = r() * hh; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(l * 0.3, y + 6, l * 0.6, y - 6, l, y + 2); g.stroke(); }
    for (let i = 0; i < 18; i++) { g.fillStyle = "rgba(255,250,240,0.55)"; g.fillRect(r() * l, r() * hh, 2 + r() * 2, 2 + r() * 2); }
  });
}

export function texturePaille() {
  const r = tirage(32);
  return toile(128, 128, (g, l, hh) => {
    g.fillStyle = "#BE9C55";
    g.fillRect(0, 0, l, hh);
    for (let i = 0; i < 700; i++) { g.strokeStyle = r() < 0.5 ? "rgba(235,205,130,0.55)" : "rgba(120,90,40,0.5)"; g.lineWidth = 1; const x = r() * l; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 8, hh); g.stroke(); }
  });
}

export function textureMoquette() {
  const r = tirage(33);
  return toile(128, 128, (g, l, hh) => {
    g.fillStyle = "#1B1340";
    g.fillRect(0, 0, l, hh);
    const cols = ["#7C3AED", "#EC4899", "#22D3EE", "#FACC15", "#34D399"];
    for (let i = 0; i < 90; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = 0.75; g.fillRect(r() * l, r() * hh, 2 + r() * 3, 2 + r() * 3); }
    g.globalAlpha = 1;
    grain(g, l, hh, 1500, 0.04, 0.12, r);
  });
}
