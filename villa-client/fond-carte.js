// Le fond de la carte du PAYS (terrain, zones, mer, villes, routes, emojis), dessine a la resolution reelle de l'ecran.
// Avant : une seule image a 0,5 px/m, agrandie au zoom (flou). Maintenant : un cache par PALIER de zoom, qui ne couvre que la partie visible
// en TUILES de TUILE_PX pixels, dessinees a la demande (seules celles qu'on voit), gardees dans un cache LRU de taille fixe : un deplacement ne
// dessine que les tuiles nouvelles, un changement de palier de zoom en redessine d'autres. Memoire bornee : max tuiles x TUILE_PX^2 x 4 octets.
// Pas de dependance au navigateur (le canevas se fabrique par `creer`) : voir outils/essai_fond_carte.mjs.

import { COUL, OPACITE_BATIMENT, AXE_POINTILLES, AXE_LARGEUR, CONTOUR_BATIMENT, LARGEUR_MIN_PX, ZONES, RELIEFS, teinteDe } from "./style-carte.js";

export const MARGE_PAYS = 12000;         // (m) la mer, le sol et les zones se prolongent au-dela du bord de la carte du pays (plus de rectangle de mer ni de zone coupee net, meme tout dezoome)
export const MARGE_TUILE = 2;            // (px) chaque tuile deborde de 2 px sur ses voisines : memes pixels des deux cotes, donc aucune couture (les routes ne sont plus coupees net)
export const TUILE_PX = 512;             // cote d'une tuile (1 Mo)
export const TUILES_CARTE = 24;          // tuiles gardees pour la grande carte (24 Mo au plus), 6 pour le radar : les tuiles VISIBLES doivent toutes tenir

// palier de zoom : puissance de racine de 2 au-dessus de l'echelle voulue (le canevas est donc toujours AU MOINS aussi fin que l'ecran)
export const palier = (e) => 2 ** (Math.ceil(Math.log2(Math.max(e, 1e-3)) * 2 - 1e-9) / 2);

// Un sommet d'un polygone pose sur le bord de la carte est repousse au-dela de la marge. Avant : il glissait tout droit vers l'exterieur, ce qui
// changeait la pente de la cote (une pointe en triangle, une mer en rectangle). Maintenant : il PROLONGE le dernier segment (la cote continue sa pente
// jusqu'a la marge), et un coin de carte part en diagonale. Seuls les sommets du bord bougent : le reste du contour, donc la cote dessinee, est intact.
export function prolongerPoly(p, t, marge = MARGE_PAYS) {
  const cote = ([x, z]) => ({ g: x <= t.x0 + 1, d: x >= t.x1 - 1, h: z <= t.z0 + 1, b: z >= t.z1 - 1 });
  const surBord = (c) => c.g || c.d || c.h || c.b;
  const simple = ([x, z], c) => [c.g ? t.x0 - marge : c.d ? t.x1 + marge : x, c.h ? t.z0 - marge : c.b ? t.z1 + marge : z];
  const n = p.length;
  return p.map((v, k) => {
    const c = cote(v);
    if (!surBord(c)) return v;
    if ((c.g || c.d) && (c.h || c.b)) return simple(v, c);                                        // un coin : diagonale simple
    const axe = c.g || c.d ? 0 : 1;                                                                 // 0 : bord gauche/droite (x), 1 : bord haut/bas (z)
    const sens = c.d || c.b ? 1 : -1;
    // un voisin qui n'est pas sur le meme bord donne la direction de la cote
    for (const ref of [p[(k + n - 1) % n], p[(k + 1) % n]]) {
      const cr = cote(ref);
      if (axe === 0 ? (cr.g && c.g) || (cr.d && c.d) : (cr.h && c.h) || (cr.b && c.b)) continue;
      const d = [v[0] - ref[0], v[1] - ref[1]];
      if (d[axe] * sens <= 1e-6) continue;                                                          // le segment ne va pas vers l'exterieur : pas de prolongement
      const cible = axe === 0 ? (sens > 0 ? t.x1 : t.x0) + sens * marge : (sens > 0 ? t.z1 : t.z0) + sens * marge;
      const f = (cible - v[axe]) / d[axe];
      const x = Math.max(t.x0 - marge, Math.min(t.x1 + marge, v[0] + d[0] * f));
      const z = Math.max(t.z0 - marge, Math.min(t.z1 + marge, v[1] + d[1] * f));
      return axe === 0 ? [cible, z] : [x, cible];
    }
    return simple(v, c);
  });
}

// Dessine tout le fond du pays dans g. Canevas : x0, z0 = coin haut-gauche en coordonnees LOCALES de la ville ; ech = px par metre.
// Les couleurs et les epaisseurs sont CELLES DE L'ANCIENNE VILLE (style-carte.js) ; `teinte` = la teinte de la ville jouee (sol, eau, mer, ilots),
// la meme que celle du fond de l'ancienne ville : pas de saut de couleur a la frontiere. Les emojis (lieux, activites) ne sont plus dans le fond :
// carte-ville.js les dessine par-dessus, a la meme taille que ceux de l'ancienne ville, et les rend cliquables.
export function dessinerPays(g, C, routes, ancre, ech, x0, z0, teinte = teinteDe("afrique")) {
  const t = C.taille || { x0: 0, z0: 0, x1: 3400, z1: 2450 };
  g.setTransform(ech, 0, 0, ech, 0, 0);
  g.translate(-ancre.x - x0, -ancre.z - z0);                   // a partir d'ici : coordonnees de la carte du pays
  g.fillStyle = teinte.sol; g.fillRect(t.x0 - MARGE_PAYS, t.z0 - MARGE_PAYS, t.x1 - t.x0 + 2 * MARGE_PAYS, t.z1 - t.z0 + 2 * MARGE_PAYS);
  // un sommet posé sur le bord de la carte est repousse vers l'exterieur en prolongeant la cote : mer, eaux, zones et reliefs continuent au lieu de s'arreter net
  const poly = (p, col, etendre = false) => { g.fillStyle = col; g.beginPath(); (etendre ? prolongerPoly(p, t) : p).forEach(([x, z], k) => (k ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.fill(); };
  for (const rl of C.reliefs || []) poly(rl.poly, RELIEFS[rl.type] || RELIEFS.autre, true);
  for (const zo of C.zones || []) poly(zo.poly, ZONES[zo.type] || "#999", true);
  for (const m of C.mer || []) poly(m, teinte.mer, true);
  for (const m of C.eaux || []) poly(m, teinte.eau, true);
  for (const v of C.villes) {
    for (const i of v.iles || []) poly(i.poly, teinte.ilot);
    if (!v.iles && v.centre) { g.fillStyle = teinte.ilot; g.beginPath(); g.arc(v.centre.x, v.centre.z, v.rayon * 0.8, 0, 7); g.fill(); }
    for (const b of v.blocs || []) {
      if (b.genre === "parc") { poly(b.poly, COUL.herbe); continue; }
      poly(b.poly, `${COUL.batiment}${OPACITE_BATIMENT}`);            // un batiment : comme un lieu sans couleur de l'ancienne ville (remplissage + contour)
      g.strokeStyle = COUL.batiment; g.lineWidth = CONTOUR_BATIMENT; g.beginPath(); b.poly.forEach(([x, z], k) => (k ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.stroke();
    }
  }
  g.lineCap = "butt"; g.lineJoin = "round";
  const mini = LARGEUR_MIN_PX / ech;                           // jamais plus fin que ca a l'ecran
  const trace = (ligne) => { g.beginPath(); ligne.forEach(([x, z], k) => (k ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); };
  // la chaussee (largeur reelle, comme les rues de l'ancienne ville), puis la ligne blanche pointillee au milieu des routes asphaltees
  for (const ro of routes || []) { if (!ro.ligne) continue; g.strokeStyle = ro.classe === "piste" ? COUL.piste : ro.classe === "pont" ? COUL.pont : COUL.route; g.lineWidth = Math.max(ro.l || 8, mini); trace(ro.ligne); }
  for (const v of C.villes) for (const q of v.rues || []) { g.strokeStyle = COUL.route; g.lineWidth = Math.max(q[4], mini); g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); g.stroke(); }
  g.strokeStyle = COUL.routeAxe; g.lineWidth = Math.max(AXE_LARGEUR, mini / 2); g.setLineDash(AXE_POINTILLES);
  for (const ro of routes || []) if (ro.ligne && ro.classe !== "piste" && (ro.l || 8) >= 9) trace(ro.ligne);
  g.setLineDash([]);
}

// Un cache de tuiles. `limites` : { x0, z0, x1, z1 } (local) ou la carte existe ; `creer(w, h)` rend un canevas ; `dessiner(g, ech, x0, z0)` remplit
// une tuile dont le coin haut-gauche est en (x0, z0). pour(vis, echVoulue) rend { ech, tm, tuiles: [{ c, x0, z0 }] } : chaque tuile couvre tm metres
// a `ech` px/m, avec ech >= echVoulue tant que les tuiles visibles tiennent dans le plafond (sinon on baisse de palier : un peu moins net, jamais plus de memoire).
export function creerCacheFond({ limites, creer, dessiner, max = TUILES_CARTE, tuilePx = TUILE_PX, marge = MARGE_TUILE }) {
  const cote = tuilePx + 2 * marge;        // le canevas d'une tuile : la tuile + une bordure de `marge` px de chaque cote (dessinee, jamais montree seule)
  const tuiles = new Map();                // cle "palier:i:j" -> { c, x0, z0, vu }
  const libres = [];                       // canevas rendus par le cache, reutilises (pas de ramasse-miettes en pleine carte)
  let tic = 0;
  const api = {
    dessins: 0,
    vider() { for (const t of tuiles.values()) libres.push(t.c); tuiles.clear(); },
    nombre: () => tuiles.size + libres.length,
    octets: () => (tuiles.size + libres.length) * cote * cote * 4,
    pour(vis, echVoulue) {
      let pal = palier(echVoulue);
      const v = { x0: Math.max(vis.x0, limites.x0), z0: Math.max(vis.z0, limites.z0), x1: Math.min(vis.x1, limites.x1), z1: Math.min(vis.z1, limites.z1) };
      if (v.x1 <= v.x0 || v.z1 <= v.z0) return { ech: pal, tm: tuilePx / pal, marge, tuiles: [] };      // rien de visible
      const plage = (p) => { const tm = tuilePx / p; return { tm, i0: Math.floor(v.x0 / tm), i1: Math.floor((v.x1 - 1e-9) / tm), j0: Math.floor(v.z0 / tm), j1: Math.floor((v.z1 - 1e-9) / tm) }; };
      let r = plage(pal);
      while ((r.i1 - r.i0 + 1) * (r.j1 - r.j0 + 1) > max) { pal /= Math.SQRT2; r = plage(pal); }   // trop de tuiles pour la memoire : palier plus grossier
      tic++;
      const rendu = [];
      for (let i = r.i0; i <= r.i1; i++) for (let j = r.j0; j <= r.j1; j++) {
        const cle = `${Math.round(Math.log2(pal) * 2)}:${i}:${j}`;
        let t = tuiles.get(cle);
        if (!t) {
          let c = libres.pop();
          if (!c && tuiles.size + libres.length >= max) {                                   // plein : on reprend la plus ancienne (pas vue a cette image)
            let pire = null; for (const [k, u] of tuiles) if (u.vu !== tic && (!pire || u.vu < pire[1].vu)) pire = [k, u];
            if (pire) { tuiles.delete(pire[0]); c = pire[1].c; }
          }
          if (!c) c = creer(cote, cote);
          else c.getContext("2d").clearRect(0, 0, cote, cote);
          t = { c, x0: i * r.tm, z0: j * r.tm, vu: tic };
          dessiner(c.getContext("2d"), pal, t.x0 - marge / pal, t.z0 - marge / pal);   // le coin du canevas est `marge` px avant le coin de la tuile
          api.dessins++;
          tuiles.set(cle, t);
        }
        t.vu = tic;
        rendu.push(t);
      }
      return { ech: pal, tm: r.tm, marge, tuiles: rendu };
    },
  };
  return api;
}

// dessine le fond du pays dans ctx (deja translate/tourne), `vis` = zone visible en local, `s` = px ecran (unites du ctx) par metre, `dpr` = px canevas par unite du ctx
export function poserFondPays(ctx, cache, vis, s, dpr) {
  const f = cache.pour(vis, s * dpr);
  const k = s / f.ech;
  const m = f.marge || 0, cote = TUILE_PX + 2 * m;
  ctx.save(); ctx.imageSmoothingQuality = "high";
  // on pose le canevas ENTIER (tuile + bordure) : deux tuiles voisines se recouvrent de 2 x marge px avec exactement les memes pixels, donc ni fil clair ni
  // trait coupe a la jonction (meme quand le fond tourne, comme au radar : aucun alignement sur les pixels de l'ecran n'est necessaire)
  for (const t of f.tuiles) { ctx.save(); ctx.translate(t.x0 * s, t.z0 * s); ctx.drawImage(t.c, 0, 0, cote, cote, -m * k, -m * k, cote * k, cote * k); ctx.restore(); }
  ctx.restore();
}
