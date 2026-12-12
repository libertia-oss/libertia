// Les themes des quatre NOUVELLES villes, une par pays : Sanbara (Akwabie), Fjordhavn (Norvalie), Ryuzan (Kazehon), Sierra Dorada
// (Mesaria). Chacune herite du theme de la capitale de son pays (facades, flore, trafic, meteo, ciel) et surcharge ce qui la distingue :
// ses propres quartiers (ecuries, bijouterie, pistes, stand de tir...) batis avec
// une petite trousse commune, ses enseignes, sa variante de meteo. Les donnees des lieux (noms, rectangles, roles) sont dans
// lib/jeux/villes.js ; ici seulement le dessin. Rien d'aleatoire : tout est tire d'un hasard fixe, chacun voit la meme ville.
// Les activites de chaque role (cheval, quad, moto, stand, bijouterie, hippodrome) ont leur propre module (chevaux.js, courses-pays.js...).
import { Color, Mesh } from "three";
import { heureLocale } from "../../lib/jeux/villes.js";
import { boite, boule, cone, dalle, fusion, hasard, lumieres, mur, obstacle, pente3d, pignon, tronc } from "./commun.js";
import { salle } from "./kit.js";
import { instanceAnimal } from "../animaux-3d.js";
import { theme as themeAfrique } from "./afrique.js";
import { theme as themeNeige } from "./neige.js";
import { theme as themeAsie } from "./asie.js";
import { theme as themeAmeriques } from "./ameriques.js";

// ---------------------------------------------------------------- la trousse des quartiers
// Les rectangles viennent de la donnee de la ville (le theme les relit par id, jamais en dur : un seul endroit a changer)
const rectDe = (ctx, id) => ctx.V.LIEUX.find((l) => l.id === id);

// une cloture de bois : poteaux et deux lisses, avec une ouverture (le portail) sur un cote
function cloture(ctx, x0, x1, z0, z1, { couleur = "#7A5230", ouvert = null } = {}) {
  const l = [];
  const segment = (xa, za, xb, zb) => {
    const long = Math.hypot(xb - xa, zb - za);
    const n = Math.max(1, Math.round(long / 2.5));
    for (let i = 0; i <= n; i++) l.push(boite(0.14, 1.3, 0.14, couleur, xa + ((xb - xa) * i) / n, 0, za + ((zb - za) * i) / n));
    const cx = (xa + xb) / 2; const cz = (za + zb) / 2;
    const horiz = Math.abs(xb - xa) > Math.abs(zb - za);
    for (const y of [0.55, 1.05]) l.push(boite(horiz ? long : 0.08, 0.08, horiz ? 0.08 : long, couleur, cx, y, cz));
    mur(ctx.murs, Math.min(xa, xb) - 0.1, Math.max(xa, xb) + 0.1, Math.min(za, zb) - 0.1, Math.max(za, zb) + 0.1);
  };
  if (ouvert === "o") { segment(x0, z0, x0, (z0 + z1) / 2 - 3); segment(x0, (z0 + z1) / 2 + 3, x0, z1); } else segment(x0, z0, x0, z1);
  segment(x1, z0, x1, z1);
  segment(x0, z0, x1, z0);
  segment(x0, z1, x1, z1);
  return l;
}

// un ecurie : une longue halle a toit en pignon avec des box ouverts, un paddock cloture, des bottes de foin et un abreuvoir
function ecurie(ctx, q, { murs = "#C9A26B", toit = "#7A3B2A", clotureC = "#7A5230" } = {}) {
  const r = hasard(51);
  const x0 = q.x0 + 4; const x1 = q.x1 - 3; const z0 = q.z0 + 4; const z1 = q.z1 - 4;
  const l = [dalle(q.x0 + 1, q.x1 - 1, q.z0 + 1, q.z1 - 1, "#B58A57")];
  // la halle au fond (a l'est), les box s'ouvrent vers l'ouest
  const hx0 = x1 - 12;
  l.push(boite(11, 3.6, z1 - z0 - 14, murs, hx0 + 5.5, 0, (z0 + z1) / 2), pignon(13, z1 - z0 - 12, 2.2, toit, hx0 + 5.5, 3.6, (z0 + z1) / 2));
  obstacle(ctx.obstacles, hx0 + 5.5, (z0 + z1) / 2, 11, z1 - z0 - 14);
  for (let z = z0 + 8; z < z1 - 8; z += 5) l.push(boite(0.12, 2.4, 3.6, "#4A2F1B", hx0 - 0.05, 0.1, z));       // les portes de box
  // le paddock devant : cloture avec un portail a l'ouest
  l.push(...cloture(ctx, q.x0 + 2, hx0 - 3, z0, z1, { couleur: clotureC, ouvert: "o" }));
  for (let i = 0; i < 7; i++) l.push(boite(1.3, 0.8, 0.9, "#D9B84A", hx0 - 6 + r() * 3, 0, z0 + 6 + i * 9 + r() * 3));      // le foin
  l.push(boite(4.2, 0.7, 1.0, "#6B6B70", hx0 - 8, 0, (z0 + z1) / 2 + 12), boite(3.9, 0.12, 0.8, "#4A87B8", hx0 - 8, 0.62, (z0 + z1) / 2 + 12));
  obstacle(ctx.obstacles, hx0 - 8, (z0 + z1) / 2 + 12, 4.2, 1.0);
  return l;
}

// une bijouterie : une salle qu'on visite (porte a l'ouest), des vitrines eclairees, un comptoir. nuit : les vitrines brillent
function bijouterie(ctx, q, { murs = "#E9DFC9", toit = "#7A5A2B", enseigne = "#F59E0B", pierre = "#FDE68A" } = {}) {
  const x0 = q.x0 + 4; const x1 = q.x1 - 4; const z0 = q.z0 + 3; const z1 = q.z1 - 3;
  const l = [dalle(q.x0 + 1, q.x1 - 1, q.z0 + 1, q.z1 - 1, "#CDBA94")];
  l.push(...salle(ctx, { x0, x1, z0, z1, h: 4.2, murs, toitCouleur: toit, toit: "plat", portes: [{ face: "o", c: (z0 + z1) / 2, l: 3.4 }], sol: "#EFE6D2" }));
  const cz = (z0 + z1) / 2;
  l.push(boite(0.4, 0.9, 0.4, enseigne, x0 - 0.2, 4.2, cz - 2.5), boite(0.3, 0.6, 5.0, enseigne, x0 - 0.2, 4.6, cz));            // l'enseigne
  // le comptoir au fond et les vitrines le long des murs (obstacles)
  l.push(boite(1.2, 1.05, 8, "#5B3A1E", x1 - 3.2, 0.12, cz), boite(1.3, 0.1, 8.2, "#E8DCC0", x1 - 3.2, 1.17, cz));
  obstacle(ctx.obstacles, x1 - 3.2, cz, 1.2, 8);
  const lum = [];
  for (const side of [-1, 1]) {
    const zv = cz + side * ((z1 - z0) / 2 - 1.6);
    for (let i = 0; i < 3; i++) {
      const xv = x0 + 5 + i * 5.5;
      l.push(boite(2.6, 1.0, 1.0, "#3A2A1A", xv, 0.12, zv), boite(2.5, 0.7, 0.9, "#BFE3F5", xv, 1.12, zv));
      obstacle(ctx.obstacles, xv, zv, 2.6, 1.0);
      lum.push([xv - 0.8, 1.55, zv], [xv, 1.55, zv], [xv + 0.8, 1.55, zv]);
    }
  }
  const brille = lumieres(lum, pierre, 0.16, 1.8);
  const vitrine = lumieres([[x0 - 0.35, 3.4, cz - 1.5], [x0 - 0.35, 3.4, cz + 1.5], [x0 - 0.35, 2.4, cz]], enseigne, 0.3, 1.8);
  return { pieces: l, nuit: [brille, vitrine] };
}

// une piste (quad, moto) : un ruban de sol colore, des bornes (pneus, ballots) le long du bord, une arche de depart et un abri
function piste(ctx, q, { sol = "#D8B27A", bord = "#C0392B", bornes = "pneus", arche = "#F4F4F4", trace = "ovale", tremplins = true } = {}) {
  const l = [dalle(q.x0 + 1, q.x1 - 1, q.z0 + 1, q.z1 - 1, sol)];
  const cx = (q.x0 + q.x1) / 2; const cz = (q.z0 + q.z1) / 2;
  const rx = (q.x1 - q.x0) / 2 - 5; const rz = (q.z1 - q.z0) / 2 - 8;
  const n = 44;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx * (trace === "lacets" ? 1 + 0.18 * Math.sin(a * 3) : 1);
    const z = cz + Math.sin(a) * rz;
    if (bornes === "pneus") l.push(tronc(0.45, 0.45, 0.35, 8, i % 2 ? "#2B2B2B" : bord, x, 0, z), tronc(0.45, 0.45, 0.35, 8, i % 2 ? bord : "#2B2B2B", x, 0.35, z));
    else l.push(boite(1.1, 0.75, 0.9, bornes === "balles" ? "#D9B84A" : "#E8EEF2", x, 0, z));
  }
  // l'arche de depart a l'entree (a l'ouest) : deux poteaux et un portique (on passe dessous)
  const za = cz;                                     // la ligne de depart des courses (lib/jeux/courses-pays.js : point 0)
  const xa = cx - rx;
  l.push(boite(0.3, 4.2, 0.3, arche, xa - 4.2, 0, za), boite(0.3, 4.2, 0.3, arche, xa + 4.2, 0, za), boite(8.7, 0.9, 0.3, arche, xa, 4.2, za));
  for (let k = 0; k < 8; k++) l.push(boite(1, 0.02, 0.5, k % 2 ? "#111111" : "#F4F4F4", xa - 3.5 + k, 0.13, za));        // le damier de la ligne
  obstacle(ctx.obstacles, xa - 4.2, za, 0.4, 0.4); obstacle(ctx.obstacles, xa + 4.2, za, 0.4, 0.4);
  // deux tremplins sur les lignes droites (on y saute en quad, en moto, en voiture : voir le decollage dans conduite.js) ; chacun monte
  // dans le sens de la course (cote ouest vers le nord, cote est vers le sud) ; une rampe « pente » les rend praticables
  if (tremplins) {
    for (const [x, versNord] of [[cx - rx, true], [cx + rx, false]]) {
      const z0 = cz - 4; const z1 = cz + 4;
      const [hN, hS] = versNord ? [1.5, 0.14] : [0.14, 1.5];
      l.push(pente3d(x - 2.6, x + 2.6, z0, z1, hN, hS, "#6B4A2B"));
      for (const zz of [z0 + 0.5, z1 - 0.5]) l.push(boite(5.3, 0.04, 0.12, "#FACC15", x, versNord ? 1.5 - (zz - z0) / 8 * 1.36 + 0.02 : 0.14 + (zz - z0) / 8 * 1.36 + 0.02, zz));
      ctx.rampes.push({ type: "pente", x, z: cz, rot: -Math.PI / 2, l: 8, p: 5.2, h0: hN, h1: hS });
    }
  }
  // l'abri des loueurs a l'angle nord
  l.push(boite(7, 3.0, 4, "#8A7A66", q.x0 + 8, 0, q.z0 + 5), boite(8, 0.25, 5, "#5B4A3A", q.x0 + 8, 3.0, q.z0 + 5));
  obstacle(ctx.obstacles, q.x0 + 8, q.z0 + 5, 7, 4);
  return l;
}

// un stand de tir : un hangar visitable (porte a l'ouest), des couloirs separes par des cloisons basses, des cibles au fond.
// Aucune cible humaine : des disques de carton, des assiettes d'argile, des cibles rondes.
function stand(ctx, q, { murs = "#8C8C84", toit = "#4A4A46", cible = "#E5E7EB", anneau = "#DC2626", couloirs = 5, toitForme = "plat" } = {}) {
  const x0 = q.x0 + 3; const x1 = q.x1 - 3; const z0 = q.z0 + 3; const z1 = q.z1 - 3;
  const l = [dalle(q.x0 + 1, q.x1 - 1, q.z0 + 1, q.z1 - 1, "#B9B3A6")];
  const cz = (z0 + z1) / 2;
  l.push(...salle(ctx, { x0, x1, z0, z1, h: 5.2, murs, toitCouleur: toit, toit: toitForme, portes: [{ face: "o", c: cz, l: 3.4 }], sol: "#9C9689" }));
  const larg = (z1 - z0 - 3) / couloirs;
  for (let i = 0; i < couloirs; i++) {
    const zc = z0 + 1.5 + larg * (i + 0.5);
    if (i > 0) { const zs = z0 + 1.5 + larg * i; l.push(boite(x1 - x0 - 9, 1.1, 0.12, "#5B5B56", (x0 + x1) / 2 - 1, 0.12, zs)); mur(ctx.murs, x0 + 4, x1 - 5, zs - 0.06, zs + 0.06); }
    l.push(boite(0.6, 1.0, larg - 0.4, "#6B4A2B", x0 + 6, 0.12, zc));                       // le pupitre de tir
    l.push(boite(0.06, 1.6, 1.0, "#3A3A36", x1 - 2.2, 0.12, zc), boule(0.5, cible, x1 - 2.28, 1.1, zc, 0.12, 1, 1), boule(0.28, anneau, x1 - 2.32, 1.1, zc, 0.12, 1, 1));
  }
  return l;
}

// une place de nature : sol de terre, arbres, un banc et un puits ou un feu
function placeNature(ctx, q, { sol = "#B98F5E", feuillage = "#4F7A3C", tronc: tr = "#5A3B22", centre = "puits" } = {}) {
  const r = hasard(77);
  const l = [dalle(q.x0 + 1, q.x1 - 1, q.z0 + 1, q.z1 - 1, sol)];
  const cx = (q.x0 + q.x1) / 2; const cz = (q.z0 + q.z1) / 2;
  for (let i = 0; i < 9; i++) {
    const x = q.x0 + 4 + r() * (q.x1 - q.x0 - 8); const z = q.z0 + 5 + r() * (q.z1 - q.z0 - 10);
    if (Math.hypot(x - cx, z - cz) < 5) continue;
    l.push(tronc(0.15, 0.22, 2.4, 6, tr, x, 0, z), boule(1.5, feuillage, x, 2.2, z, 1.2, 0.8, 1.2));
    obstacle(ctx.obstacles, x, z, 0.5, 0.5);
  }
  if (centre === "puits") l.push(tronc(1.1, 1.2, 1.0, 10, "#8A7A66", cx, 0, cz), boite(0.12, 2.2, 0.12, "#5A3B22", cx - 1.0, 0, cz), boite(0.12, 2.2, 0.12, "#5A3B22", cx + 1.0, 0, cz), boite(2.4, 0.15, 0.4, "#5A3B22", cx, 2.2, cz));
  else l.push(tronc(0.9, 1.0, 0.35, 8, "#3A3A3A", cx, 0, cz), cone(0.45, 0.9, 6, "#F97316", cx, 0.3, cz));
  obstacle(ctx.obstacles, cx, cz, 2.4, 2.4);
  for (const dz of [-4, 4]) l.push(boite(1.7, 0.1, 0.5, "#7A5230", cx, 0.42, cz + dz), boite(0.12, 0.42, 0.4, "#3A2A1A", cx - 0.7, 0, cz + dz), boite(0.12, 0.42, 0.4, "#3A2A1A", cx + 0.7, 0, cz + dz));
  return l;
}

// un bâtiment simple (saloon, caravanserail, fumoir...) : une boite a toit en pignon, une enseigne
function maison(ctx, q, { murs = "#B07A4A", toit = "#6B3A22", l: lg = 16, p = 10, pignonH = 2.5, auvent = true } = {}) {
  const cx = (q.x0 + q.x1) / 2; const cz = (q.z0 + q.z1) / 2;
  const l = [dalle(q.x0 + 1, q.x1 - 1, q.z0 + 1, q.z1 - 1, "#B8956A")];
  l.push(boite(lg, 4.4, p, murs, cx + 4, 0, cz), pignon(lg + 1.4, p + 1.4, pignonH, toit, cx + 4, 4.4, cz));
  obstacle(ctx.obstacles, cx + 4, cz, lg, p);
  if (auvent) l.push(boite(lg + 1, 0.14, 2.6, toit, cx + 4, 3.4, cz - p / 2 - 1.3), boite(0.14, 3.4, 0.14, "#4A2F1B", cx + 4 - lg / 2, 0, cz - p / 2 - 2.4), boite(0.14, 3.4, 0.14, "#4A2F1B", cx + 4 + lg / 2, 0, cz - p / 2 - 2.4));
  l.push(boite(0.14, 2.3, 1.5, "#2B1B10", cx + 4 - lg / 2 - 0.02, 0, cz));
  return l;
}

// ---------------------------------------------------------------- assemblage d'un theme de nouvelle ville
const BATIR = { ecurie, bijouterie, piste, stand, nature: placeNature, maison };
// plan : liste de { id, forme, opts } : « forme » choisit le constructeur ; le rectangle est lu par id dans le plan de la ville
function decorerVille(plan) {
  return (ctx) => {
    const { racine } = ctx;
    const pieces = [];
    const nuit = [];
    ctx.rampes = ctx.rampes || [];
    for (const { id, forme, opts } of plan) {
      const q = rectDe(ctx, id);
      if (!q) continue;                                   // lieu absent du plan (ville inconnue) : on saute
      const r = BATIR[forme](ctx, q, opts || {});
      if (Array.isArray(r)) pieces.push(...r); else { pieces.push(...r.pieces); nuit.push(...r.nuit); }
    }
    // les animaux de decor (vrais modeles animes, animaux-3d.js) : des chevaux dans le paddock des ecuries, des poules, des vaches,
    // des moutons ; pas en qualite economie (vieux appareils)
    const animaux = [];
    if (ctx.qualite !== "economie") {
      for (const { id, forme, opts } of plan) {
        const q = rectDe(ctx, id);
        if (!q || !opts?.animaux) continue;
        const r = hasard(97);
        for (const [nom, n, hauteur] of opts.animaux) for (let k = 0; k < n; k++) {
          const a = instanceAnimal(nom, { hauteur, teinte: nom === "horse" ? ["#8B5A2B", "#1F1F22", "#E9E6DF", "#B5651D"][k % 4] : null });
          const x = q.x0 + 5 + r() * 14; const z = q.z0 + 8 + r() * (q.z1 - q.z0 - 16);
          a.groupe.position.set(x, 0.12, z);
          a.groupe.rotation.y = r() * Math.PI * 2;
          ctx.racine.add(a.groupe);
          a.pret.then(() => { if (r() < 0.5) a.special("Eating"); }).catch(() => {});
          animaux.push(a);
          void forme;
        }
      }
    }
    const m = new Mesh(fusion(pieces), ctx.Mat({ vertexColors: true, roughness: 0.85 }));
    m.castShadow = true; m.receiveShadow = true;
    racine.add(m);
    for (const n of nuit) { n.visible = false; racine.add(n); }
    for (const q of ctx.V.LIEUX.filter((x) => x.type === "quartier")) ctx.pieces.unshift({ ...q });
    let tAnim = 0;
    return { lumieres: nuit, rampes: ctx.rampes, animer: (dt) => { tAnim += dt; if (tAnim < 1 / 30) return; for (const a of animaux) a.maj(tAnim, 0); tAnim = 0; } };
  };
}


// variante de ciel : une teinte fondue dans le ciel de la capitale (harmattan ocre, brouillard de fjord, brume de montagne, ciel d'orage sec)
// `brume(base, heure, maintenant)` : la portee de vue propre a la ville (1 = celle de la capitale ; plus petit = on voit moins loin), sur l'horloge
// reelle (tous les joueurs voient la meme chose). `orage` : l'orage sec de Sierra Dorada (ciel d'ardoise, eclairs sans pluie).
function avecCiel(appliquerBase, { teinte, force, id, brume, orage, animer }) {
  return (m, ville) => {
    const r = appliquerBase(m, ville);
    // (le theme de Givrelac n'anime pas le decor propre : on le fait ici pour les animaux de Fjordhavn)
    if (animer) { const majA = r.maj; r.maj = (dt, t, ctx) => { majA?.(dt, t, ctx); ville.extraTheme?.animer?.(dt); }; }
    const ajuster = r.ajusterCiel;
    const brumeBase = r.brume;
    let eclair = 0;
    r.ajusterCiel = (o) => {
      ajuster?.(o);
      const k = force * o.j; o.haut.lerp(new Color(teinte), k * 0.6); o.bas.lerp(new Color(teinte), k);
      if (orage) {
        const a = orageSec(Date.now());
        if (a > 0) { o.haut.lerp(new Color("#4B4F5C"), 0.55 * a); o.bas.lerp(new Color("#8A7A6A"), 0.4 * a); if (o.soleil) o.soleil.intensity *= 1 - 0.45 * a; }
        if (eclair > 0 && o.hemi) o.hemi.intensity += 2.2 * eclair;
      }
    };
    if (brume) r.brume = () => brume(brumeBase ? brumeBase() : 1, heureLocale(id), Date.now());
    if (orage) {
      const maj = r.maj;
      let prochain = 0;
      r.maj = (dt, t, ctx) => {
        maj?.(dt, t, ctx);
        // un eclair toutes les 6 a 20 s pendant l'orage sec (aucune pluie) ; le ciel est recalcule tout de suite pour le montrer
        eclair = Math.max(0, eclair - dt * 4);
        if (ctx?.enVille && orageSec(Date.now()) > 0.5 && t > prochain) { prochain = t + 6 + Math.random() * 14; eclair = 1; }
        if (eclair > 0 && m.vieVille) m.vieVille.dernierCiel = -99;
      };
    }
    return r;
  };
}
// l'orage sec de Sierra Dorada : 5 minutes toutes les 35 minutes (horloge reelle), 0..1
function orageSec(maintenant) {
  const t = (maintenant / 60000) % 35;
  if (t > 5) return 0;
  return Math.min(1, t / 0.8, (5 - t) / 0.8);
}

// les enseignes qui changent : seuls les panneaux des lieux renommes (gare, mairie, hopital, marche, prison...)
const ENSEIGNES = (base, n) => ({
  ...(base.enseignes || {}),
  "GARE ROUTIÈRE DE SOLÉRA": `GARE DE ${n.toUpperCase()}`, "MARCHÉ DE SOLÉRA": n.startsWith("Sierra") ? "MARCHÉ DES ÉLEVEURS" : `MARCHÉ DE ${n.toUpperCase()}`,
  "MAIRIE DE SOLÉRA · BANQUE": `MAIRIE DE ${n.toUpperCase()} · BANQUE`, "CHU DE SOLÉRA": `HÔPITAL DE ${n.toUpperCase()}`, "MAISON D’ARRÊT · SOLÉRA": `PRISON · ${n.toUpperCase()}`,
});

const fabriquer = (base, nom, { plan, etages, ciel, teintes, trafic }) => ({
  ...base,
  teintes: teintes || base.teintes,                         // les facades de la ville (couleurs des enduits et des bois)
  trafic: trafic || base.trafic,
  enseignes: ENSEIGNES(base, nom),
  etages: etages || base.etages,
  decorSup: decorerVille(plan),
  appliquer: avecCiel(base.appliquer, ciel),
});

export const themeSanbara = fabriquer(themeAfrique, "Sanbara", {
  teintes: ["#C98B4E", "#D9B07A", "#B8693A", "#E3C79A", "#A65A2E", "#CFA36A", "#8E5B33", "#E8D2A8"],
  trafic: ["suv", "truck", "van", "suv", "delivery", "sedan"],
  etages: (u) => (u < 0.3 ? 0 : u < 0.8 ? 1 : u < 0.95 ? 2 : 3),
  // l'harmattan : une brume seche et ocre, plus epaisse l'apres-midi
  ciel: { teinte: "#D9A066", force: 0.35, id: "sanbara", brume: (b, h) => b * (h > 12 && h < 18 ? 0.55 : 0.75) },
  plan: [
    { id: "ecuries", forme: "ecurie", opts: { animaux: [["horse", 3, 1.9], ["chicken", 4, 0.4]] } },
    { id: "souk-orfevres", forme: "bijouterie", opts: { murs: "#E7C98F", toit: "#9A6B2F", enseigne: "#F59E0B" } },
    { id: "place-puits", forme: "nature", opts: { sol: "#C9A06B", feuillage: "#6E8B3D", centre: "puits" } },
    { id: "dunes-quad", forme: "piste", opts: { sol: "#E3C08A", bord: "#C2410C", bornes: "pneus" } },
    { id: "caravanserail", forme: "maison", opts: { murs: "#D9B07A", toit: "#8A4B2A", l: 22, p: 14, auvent: true } },
  ],
});
export const themeFjordhavn = fabriquer(themeNeige, "Fjordhavn", {
  teintes: ["#9C2F23", "#F2EFE8", "#2F4F6B", "#B8442F", "#E6E1D3", "#5B6F7E", "#7A2A20", "#DCD5C3"],
  trafic: ["suv", "truck", "van", "sedan", "delivery"],
  etages: (u) => (u < 0.1 ? 0 : u < 0.6 ? 1 : u < 0.9 ? 2 : 3),
  // le brouillard du fjord : il monte et descend toutes les 20 minutes
  ciel: { teinte: "#B8C6D4", force: 0.45, id: "fjordhavn", animer: true, brume: (b, h, t) => b * (0.45 + 0.35 * (0.5 + 0.5 * Math.cos((t / 1200000) * Math.PI * 2))) },
  plan: [
    { id: "stand-biathlon", forme: "stand", opts: { murs: "#7A5A3A", toit: "#F2F7FB", toitForme: "pignon", cible: "#111827", anneau: "#F8FAFC", couloirs: 5 } },
    { id: "joaillerie-fjord", forme: "bijouterie", opts: { murs: "#DDE7F0", toit: "#5B7A96", enseigne: "#67E8F9", pierre: "#BAE6FD" } },
    { id: "fumoir-port", forme: "maison", opts: { murs: "#9C3B2B", toit: "#F2F7FB", l: 20, p: 11, animaux: [["sheep", 4, 0.85]] } },
    { id: "quad-neiges", forme: "piste", opts: { sol: "#EEF4F8", bord: "#F97316", bornes: "balles" } },
    { id: "speedway-glace", forme: "piste", opts: { sol: "#CFE6F2", bord: "#38BDF8", bornes: "balles" } },
  ],
});
export const themeRyuzan = fabriquer(themeAsie, "Ryuzan", {
  teintes: ["#3E3A36", "#EDE6D6", "#6B4A2E", "#D9CFB8", "#2F4A3E", "#8C6B48", "#F1EBDD", "#55493D"],
  trafic: ["sedan", "hatchback-sports", "delivery", "van"],
  etages: (u) => (u < 0.2 ? 1 : u < 0.6 ? 2 : u < 0.9 ? 3 : 4),
  // le brouillard de montagne : epais le matin (5 h a 10 h), leger ensuite
  ciel: { teinte: "#C7D8D2", force: 0.4, id: "ryuzan", brume: (b, h) => b * (h >= 5 && h < 10 ? 0.35 : 0.8) },
  plan: [
    { id: "dojo-arc", forme: "stand", opts: { murs: "#EDE3CE", toit: "#2F3D46", toitForme: "pignon", cible: "#F8FAFC", anneau: "#111827", couloirs: 4 } },
    { id: "jade-perles", forme: "bijouterie", opts: { murs: "#E8F0E0", toit: "#2F6B4F", enseigne: "#34D399", pierre: "#A7F3D0" } },
    { id: "terrasses-riz", forme: "nature", opts: { sol: "#8FB35A", feuillage: "#6FA544", centre: "feu", animaux: [["chicken", 3, 0.4], ["pig", 1, 0.7]] } },
    { id: "col-moto", forme: "piste", opts: { sol: "#8E8E86", bord: "#F43F5E", bornes: "balles", trace: "lacets" } },
    { id: "stand-plombs", forme: "stand", opts: { murs: "#B8A88A", toit: "#4A3F36", cible: "#FDE68A", anneau: "#B91C1C", couloirs: 6 } },
  ],
});
export const themeSierra = fabriquer(themeAmeriques, "Sierra Dorada", {
  teintes: ["#8C5A33", "#C9A27A", "#6E4325", "#D8B48A", "#A0522D", "#E0C9A6", "#5E3A22", "#B98A5E"],
  trafic: ["truck", "suv", "delivery", "truck", "van"],
  etages: (u) => (u < 0.25 ? 0 : u < 0.75 ? 1 : u < 0.93 ? 2 : 3),
  ciel: { teinte: "#D8A66A", force: 0.28, id: "sierra", orage: true },
  plan: [
    { id: "ranch-dorado", forme: "ecurie", opts: { murs: "#8C5A33", toit: "#4A2F1B", clotureC: "#F4EFE4", animaux: [["horse", 3, 1.9], ["cow", 2, 1.5]] } },
    { id: "bijoux-turquoise", forme: "bijouterie", opts: { murs: "#E8D3B0", toit: "#2D7C8C", enseigne: "#38BDF8", pierre: "#7DD3FC" } },
    { id: "hangar-tir", forme: "stand", opts: { murs: "#7A7F85", toit: "#3A3F44", toitForme: "plat", cible: "#F3F4F6", anneau: "#DC2626", couloirs: 6 } },
    { id: "canyon-quad", forme: "piste", opts: { sol: "#C98657", bord: "#7C2D12", bornes: "pneus" } },
    { id: "saloon-rodeo", forme: "maison", opts: { murs: "#8C5A33", toit: "#4A2F1B", l: 22, p: 13, auvent: true } },
  ],
});
