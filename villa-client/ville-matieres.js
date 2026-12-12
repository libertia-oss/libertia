// Les vraies matieres de la ville : les photos de matieres de la villa (ambientCG, CC0 : gazon, gravier, enduit, beton,
// avec leur relief et leur rugosite) posees sur les sols et les murs de la ville ; les toiles peintes qu'on garde
// (dalles des trottoirs, terre, sable) recoivent un relief calcule a partir de leur dessin. Le relief accroche le soleil
// et les ombres (joints des dalles, brins d'herbe, grain du bitume et des murs).
// Chargees apres l'entree (la ville s'affiche d'abord avec ses toiles) ; en qualite economie, rien ne change.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2 } from "three";

/* global __VERSIONS__ */
const VERSIONS = typeof __VERSIONS__ === "object" ? __VERSIONS__ : {};
const url = (nom) => `/assets/villa/matieres/${nom}${VERSIONS[`matieres/${nom}`] ? `?v=${VERSIONS[`matieres/${nom}`]}` : ""}`;

// matiere de la ville -> photo, repetitions par tuile de la ville (la tuile fait 3 a 8 m selon le sol), relief, ce qui
// est garde de la toile peinte (couleur : la photo remplace la toile ; relief seul : la toile garde ses dessins)
const HABILLAGE = {
  // (teinte : l'herbe photographiee, plus terne que la toile, retrouve le vert d'un gazon arrose sous le soleil)
  herbe: { photo: "gazon", rep: 3, relief: 1.0, couleur: true, teinte: "#D2F59A" },
  // le bitume garde sa toile (bandes de roulement, reparations, taches) ; le gravier lui donne son grain
  asphalte: { photo: "gravier", rep: 8, relief: 0.55, couleur: false },
  // les murs gardent leurs fenetres et leurs couleurs ; l'enduit leur donne un vrai crepi
  // (rugosite: false : la rugosite des facades vient de leurs vitres, voir texturesFacade)
  facade: { photo: "enduit", rep: 7, relief: 0.6, couleur: false, rugosite: false },
  boutique: { photo: "enduit", rep: 7, relief: 0.45, couleur: false },
  toit: { photo: "beton", rep: 4, relief: 0.5, couleur: false },
};
// Les toiles peintes qui gardent leurs dessins (dalles des trottoirs, terre, sable) : leur relief est CALCULE a partir
// du dessin lui-meme (ce qui est sombre est en creux : les joints entre les dalles, les cailloux), il tombe donc pile.
const RELIEF_DE_TOILE = { trottoir: 0.9, terre: 0.8, sable: 0.5, pisteRouge: 0.45, moquette: 0.35 };

// La carte des normales d'une toile : hauteur = luminosite (adoucie), pentes par differences, convention OpenGL.
export function reliefDeToile(tex) {
  const src = tex?.image;
  if (!src?.getContext && !(src instanceof HTMLCanvasElement)) return null;
  const l = src.width;
  const hh = src.height;
  const d = src.getContext("2d").getImageData(0, 0, l, hh).data;
  const h = new Float32Array(l * hh);
  const brut = new Float32Array(l * hh);
  for (let i = 0; i < l * hh; i++) brut[i] = (d[i * 4] * 0.2126 + d[i * 4 + 1] * 0.7152 + d[i * 4 + 2] * 0.0722) / 255;
  // adoucie (moyenne 3 x 3) : le grain fin du dessin ferait un relief qui fourmille ; les joints, eux, restent
  for (let y = 0; y < hh; y++) {
    for (let x = 0; x < l; x++) {
      let t = 0;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) t += brut[((y + j + hh) % hh) * l + ((x + k + l) % l)];
      h[y * l + x] = t / 9;
    }
  }
  const toile = document.createElement("canvas");
  toile.width = l;
  toile.height = hh;
  const g = toile.getContext("2d");
  const sortie = g.createImageData(l, hh);
  const H = (x, y) => h[((y + hh) % hh) * l + ((x + l) % l)];
  const force = 6;
  for (let y = 0; y < hh; y++) {
    for (let x = 0; x < l; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * force;
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * force;
      const n = Math.hypot(dx, dy, 1);
      const i = (y * l + x) * 4;
      sortie.data[i] = ((-dx / n) * 0.5 + 0.5) * 255;
      sortie.data[i + 1] = ((dy / n) * 0.5 + 0.5) * 255;      // (l'image est retournee : v monte quand y descend)
      sortie.data[i + 2] = ((1 / n) * 0.5 + 0.5) * 255;
      sortie.data[i + 3] = 255;
    }
  }
  g.putImageData(sortie, 0, 0);
  const t = new CanvasTexture(toile);
  t.wrapS = tex.wrapS;
  t.wrapT = tex.wrapT;
  t.repeat.copy(tex.repeat);
  t.flipY = tex.flipY;
  return t;
}

export async function habillerVille(materiaux, renderer) {
  const chargeur = new TextureLoader();
  const cache = new Map();
  const tex = (nom, srgb) => {
    if (!cache.has(nom)) {
      cache.set(nom, new Promise((ok, non) => chargeur.load(url(nom), (t) => {
        if (srgb) t.colorSpace = SRGBColorSpace;
        t.wrapS = t.wrapT = RepeatWrapping;
        t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);
        ok(t);
      }, undefined, non)));
    }
    return cache.get(nom);
  };
  // une texture par (photo, repetition) : chaque matiere a sa propre echelle
  const copie = (t, rep) => { const c = t.clone(); c.repeat.set(rep, rep); c.needsUpdate = true; return c; };
  const taches = [];
  for (const [cle, h] of Object.entries(HABILLAGE)) {
    const cibles = Object.entries(materiaux).filter(([k, m]) => (k === cle || (cle === "facade" && /^facade\d*$/.test(k))) && m?.isMeshStandardMaterial).map(([, m]) => m);
    if (!cibles.length) continue;
    taches.push(Promise.all([h.couleur ? tex(`${h.photo}.webp`, true) : null, tex(`${h.photo}-n.webp`, false), tex(`${h.photo}-orm.webp`, false)]).then(([c, n, orm]) => {
      for (const m of cibles) {
        if (c) m.map = copie(c, h.rep);
        if (h.teinte) m.color.set(h.teinte);
        m.normalMap = copie(n, h.rep);
        m.normalScale = new Vector2(h.relief, h.relief);
        if (h.rugosite !== false) {
          m.roughnessMap = copie(orm, h.rep);       // (G : la rugosite de la photo, autour de 0,5 x la rugosite de la matiere)
          m.roughness = Math.min(1, m.roughness * 1.6);
        }
        m.needsUpdate = true;
      }
    }));
  }
  for (const [cle, force] of Object.entries(RELIEF_DE_TOILE)) {
    const m = materiaux[cle];
    if (!m?.isMeshStandardMaterial || !m.map) continue;
    const n = reliefDeToile(m.map);
    if (!n) continue;
    n.anisotropy = m.map.anisotropy;
    m.normalMap = n;
    m.normalScale = new Vector2(force, force);
    m.needsUpdate = true;
  }
  await Promise.all(taches);
}
