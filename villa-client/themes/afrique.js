// Soléra, la ville d'Afrique : on lui garde ses rues et ses couleurs, et on lui donne ses quartiers a elle : le marché des
// artisans (pagnes wax, poterie, masques), la cour des potières et des forgerons, la place du Baobab ou le griot raconte,
// le village des pêcheurs (cases de chaume, fumoirs, pirogues) et le ponton de la lagune. Météo : orages tropicaux. Tout est inventé.
import { Color, Mesh, SphereGeometry } from "three";
import { boite, boule, cone, creerMeteo, dalle, fusion, hasard, lumieres, obstacle, pignon, piece, tronc, voiler } from "./commun.js";
import { musiqueDesLieux } from "../quartiers.js";
import { OX, OZ } from "../../lib/jeux/ville.js";
import { construire as lieuxExclusifs, fete as feteSolera } from "./afrique-lieux.js";
import { pluieForcee } from "../pluie-routes.js";

const WAX = ["#F97316", "#2563EB", "#16A34A", "#EAB308", "#DC2626", "#7C3AED", "#0891B2"];
const TERRE = "#B5693B";
const CHAUME = "#B08D4A";

// l'orage tropical : une averse de ~6 min toutes les 30 min, la meme heure pour tous les joueurs
const CYCLE_MS = 30 * 60000;
export const orage = (maintenant = Date.now()) => {
  const p = (maintenant % CYCLE_MS) / CYCLE_MS;
  return p > 0.62 && p < 0.84 ? Math.sin(((p - 0.62) / 0.22) * Math.PI) : 0;
};

// une pirogue : une coque effilee, un liseré de couleur
function pirogue(x, y, z, rot, couleur) {
  const coque = new SphereGeometry(1, 10, 6).scale(3.2, 0.42, 0.62);
  const g = piece(coque, (px, py) => (py > 0.15 ? couleur : "#6B4A2B"), 0, 0, 0);
  if (rot) g.rotateY(rot);
  g.translate(x, y + 0.35, z);
  return g;
}

// ---------------------------------------------------------------- le marché des artisans
function marcheArtisans({ obstacles, interactifs, pieces: nuit }) {
  const l = [dalle(363, 396, 5, 91, "#C58A57")];
  const r = hasard(11);
  for (const [k, x] of [[0, 368.4], [1, 390.6]]) {
    for (let i = 0; i < 8; i++) {
      const z = 11 + i * 9.6;
      const c = WAX[(i * 2 + k * 3) % WAX.length];
      const cote = k ? -1 : 1;                                         // l'etal s'ouvre sur l'allee centrale
      l.push(boite(4.6, 0.9, 2.6, "#7A4F2D", x, 0, z));                // la table
      for (const dx of [-2.2, 2.2]) for (const dz of [-1.2, 1.2]) l.push(boite(0.12, 2.3, 0.12, "#4A2F1B", x + dx, 0, z + dz));
      l.push(boite(5.2, 0.14, 3.2, c, x, 2.3, z));                     // l'auvent en tissu wax
      l.push(boite(5.2, 0.5, 0.1, WAX[(i + 3) % WAX.length], x, 1.8, z + cote * 1.55));
      // la marchandise : piles de tissus, poteries, masques
      for (let j = 0; j < 4; j++) l.push(boite(0.8, 0.28 + r() * 0.25, 0.7, WAX[(i + j + k) % WAX.length], x - 1.7 + j * 1.1, 0.9, z + (r() - 0.5) * 0.5));
      if (i % 3 === 1) for (let j = 0; j < 3; j++) l.push(tronc(0.28, 0.4, 0.7, 7, TERRE, x - 1.2 + j * 1.2, 0.9, z + 0.2));
      if (i % 3 === 2) for (let j = 0; j < 3; j++) l.push(boite(0.4, 0.7, 0.12, j % 2 ? "#2B1B10" : "#5C3A1E", x - 1.2 + j * 1.2, 1.05, z - cote * 1.15));    // les masques sculptes
      obstacle(obstacles, x, z, 5.2, 3.2);
    }
  }
  // des pagnes qui pendent en travers de l'allee, a intervalles : un plafond de couleurs
  for (let i = 0; i < 9; i++) {
    const z = 8 + i * 9.6;
    l.push(boite(18.4, 0.05, 0.9, WAX[(i * 3) % WAX.length], 379.5, 4.1 + (i % 2) * 0.3, z));
    l.push(boite(0.12, 4.2, 0.12, "#4A2F1B", 370.2, 0, z), boite(0.12, 4.2, 0.12, "#4A2F1B", 388.8, 0, z));
  }
  interactifs.push({ x: 379.5, z: 48, l: 4, h: 2, p: 6, libelle: "🧵 Choisir un pagne wax sur mesure (2 500 F)", action: "quartier", arg: { service: "wax", mode: "geste", geste: "applaudit", message: "🧵 Le tisserand vous drape un pagne wax !", detail: "Rouge, indigo, jaune soleil : il vous va à ravir." }, portee: 4 });
  const guirlande = [];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) guirlande.push([371 + j * 2.1, 4.0 + (i % 2) * 0.3, 8 + i * 9.6]);
  nuit.push(lumieres(guirlande, "#FFD27A", 0.1));
  return l;
}

// ---------------------------------------------------------------- la cour des potières et des forgerons
function ateliers({ obstacles, interactifs }) {
  const l = [dalle(363, 396, 139, 177, "#B07A4A")];
  // le four a poterie : un dome d'argile
  l.push(tronc(1.5, 1.9, 2.2, 10, TERRE, 372, 0, 150), cone(1.5, 1.3, 10, "#9C5530", 372, 2.2, 150));
  obstacle(obstacles, 372, 150, 4, 4);
  // l'etagere de pots qui sechent
  for (let i = 0; i < 12; i++) l.push(tronc(0.3 + (i % 3) * 0.06, 0.45, 0.7 + (i % 4) * 0.15, 8, i % 2 ? TERRE : "#C98A52", 366 + (i % 6) * 1.1, 0.5, 160 + Math.floor(i / 6) * 1.3));
  l.push(boite(7.4, 0.5, 3.2, "#6B4A2B", 369.5, 0, 160.6));
  obstacle(obstacles, 369.5, 160.6, 7.4, 3.2);
  // le tour de potier et son tabouret
  l.push(tronc(0.5, 0.55, 0.8, 8, "#8B5A33", 380, 0, 168), tronc(0.55, 0.55, 0.12, 8, "#6B4A2B", 380, 0.8, 168), boule(0.28, "#B5693B", 380, 1.0, 168, 1, 0.8, 1));
  l.push(tronc(0.25, 0.25, 0.5, 6, "#5C3A1E", 378.2, 0, 168));
  obstacle(obstacles, 380, 168, 1.4, 1.4);
  // la forge : un abri de tole, une enclume, un foyer
  l.push(boite(7, 0.3, 5, "#3A2A1E", 389.5, 3.0, 148), ...[[-3.3, -2.3], [3.3, -2.3], [-3.3, 2.3], [3.3, 2.3]].map(([dx, dz]) => boite(0.2, 3, 0.2, "#4A2F1B", 389.5 + dx, 0, 148 + dz)));
  l.push(boite(1.2, 0.8, 0.8, "#2A2A2E", 388.5, 0, 148), boite(0.7, 0.18, 0.5, "#3A3A40", 388.5, 0.8, 148), boite(1.6, 0.9, 1.4, "#7A4F2D", 391.5, 0, 148), boite(1.2, 0.2, 1.0, "#FF6A1A", 391.5, 0.9, 148));
  l.push(tronc(0.25, 0.3, 1.5, 6, "#6B4A2B", 391.5, 0.9, 146.5));
  obstacle(obstacles, 389.5, 148, 7, 5);
  // un fromager (arbre a karite) pour l'ombre
  l.push(tronc(0.2, 0.3, 3.2, 6, "#5C3A1E", 386, 0, 170), boule(2.0, "#4F7A2E", 386, 4.2, 170, 1, 0.7, 1), boule(1.5, "#5C8A36", 387.2, 4.7, 169, 1, 0.7, 1));
  obstacle(obstacles, 386, 170, 0.8, 0.8);
  interactifs.push({ x: 378.2, z: 166, l: 2, h: 1.5, p: 2, libelle: "🏺 Modeler un pot au tour de la potière (1 200 F)", action: "quartier", arg: { service: "poterie", mode: "assis", x: 378.2, z: 168, rot: Math.PI / 2, y: 0.5, code: 2, message: "🏺 Vos mains guident l’argile qui tourne…" }, portee: 2.6 });
  return l;
}

// ---------------------------------------------------------------- la place du Baobab
function placeBaobab({ obstacles, interactifs }) {
  const l = [dalle(130, 155, 350, 445, "#8FA65A")];
  const cx = 142.5;
  const cz = 400;
  // la dalle ocre de la place : un disque plat
  l.push(piece(new SphereGeometry(1, 20, 2).scale(13.5, 0.05, 13.5), "#D9B77C", cx, 0.14, cz));
  // le baobab : un tronc renfle, des branches nues qui partent en bouquets
  l.push(tronc(2.0, 3.2, 3.5, 14, "#8C7A63", cx, 0, cz), tronc(2.6, 2.0, 3.0, 14, "#7E6D58", cx, 3.5, cz), tronc(1.6, 2.6, 2.0, 12, "#8C7A63", cx, 6.5, cz));
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    l.push(tronc(0.22, 0.45, 5.0, 6, "#6F5F4C", cx + Math.cos(a) * 1.4, 8.2, cz + Math.sin(a) * 1.4));
    l.push(boule(2.1, i % 2 ? "#5B8A2E" : "#6E9A38", cx + Math.cos(a) * 3.8, 12.4, cz + Math.sin(a) * 3.8, 1, 0.55, 1));
  }
  l.push(boule(3.2, "#5B8A2E", cx, 13.6, cz, 1, 0.5, 1));
  obstacle(obstacles, cx, cz, 6.4, 6.4);
  // les bancs en cercle
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = cx + Math.cos(a) * 8.5;
    const z = cz + Math.sin(a) * 8.5;
    l.push(boite(2.2, 0.5, 0.6, "#7A4F2D", x, 0, z, 0, 0));
    obstacle(obstacles, x, z, 2.2, 2.2);
  }
  // la scene du balafon, au nord : une estrade, un toit de chaume, deux xylophones et des tambours
  l.push(boite(9, 0.55, 5, "#8B5A33", cx, 0, 369), ...[[-4.2, -2.2], [4.2, -2.2], [-4.2, 2.2], [4.2, 2.2]].map(([dx, dz]) => boite(0.2, 3.6, 0.2, "#4A2F1B", cx + dx, 0.55, 369 + dz)));
  l.push(pignon(10.5, 6.5, 1.8, CHAUME, cx, 4.15, 369));
  for (const dx of [-1.6, 1.6]) { l.push(boite(2.2, 0.12, 0.7, "#B5693B", cx + dx, 1.05, 369.8)); for (let i = 0; i < 7; i++) l.push(boite(0.22, 0.05, 0.55, i % 2 ? "#C98A52" : "#A5683A", cx + dx - 0.9 + i * 0.3, 1.19, 369.8)); }
  for (let i = 0; i < 3; i++) l.push(tronc(0.35, 0.28, 0.9, 8, "#8B5A33", cx - 3 + i * 0.9, 0.55, 367.5));
  obstacle(obstacles, cx, 369, 9, 5);
  // des calebasses et un canari d'eau
  for (let i = 0; i < 5; i++) l.push(boule(0.4, i % 2 ? "#C7A04A" : "#B88A36", cx - 6 + i * 3, 0.4, 428 + (i % 2) * 0.6, 1, 0.9, 1));
  interactifs.push({ x: cx - 8.5, z: cz, l: 2, h: 1.4, p: 2, libelle: "📜 Écouter les contes du griot (gratuit)", action: "quartier", arg: { service: "griot", mode: "assis", x: cx - 8.9, z: cz, rot: Math.PI / 2, y: 0.5, code: 2, message: "📜 Le griot commence : « Il était une fois, au bord de la lagune… »" }, portee: 2.4 });
  return l;
}

// ---------------------------------------------------------------- le village des pêcheurs
function villagePecheurs({ obstacles, interactifs, pieces: nuit }) {
  const l = [dalle(363, 396, 308, 445, "#D9C08A")];
  const r = hasard(5);
  // les cases rondes, murs d'argile et toit de chaume, en deux rangees le long de la sente
  const cases = [[369, 316], [389, 316], [369, 337], [389, 337], [369, 358], [389, 358], [369, 379], [389, 379], [369, 424], [389, 424]];
  for (const [x, z] of cases) {
    l.push(tronc(2.0, 2.2, 2.3, 12, "#C98A52", x, 0, z), cone(2.9, 2.0, 12, CHAUME, x, 2.3, z), boite(0.9, 1.6, 0.12, "#4A2F1B", x + (x > 380 ? -2.1 : 2.1), 0, z));
    obstacle(obstacles, x, z, 4.4, 4.4);
  }
  // les fumoirs a poisson : une cabane basse, un toit de tole, de la fumee (un panache gris)
  for (const [x, z] of [[369, 400], [389, 400]]) {
    l.push(boite(3.4, 1.8, 2.6, "#7A4F2D", x, 0, z), pignon(3.8, 3.0, 1.0, "#6C7176", x, 1.8, z), tronc(0.3, 0.35, 1.4, 6, "#4A2F1B", x + 1, 2.4, z), boule(0.7, "#B8BCC0", x + 1, 4.3, z, 1, 1.2, 1), boule(0.5, "#C9CCD0", x + 1.2, 5.1, z, 1, 1, 1));
    obstacle(obstacles, x, z, 3.6, 2.8);
  }
  // les sechoirs : des portiques ou pendent des poissons argentes
  for (const [x, z] of [[379.5, 322], [379.5, 363], [379.5, 410]]) {
    l.push(boite(0.14, 2.2, 0.14, "#4A2F1B", x - 2.4, 0, z), boite(0.14, 2.2, 0.14, "#4A2F1B", x + 2.4, 0, z), boite(5, 0.1, 0.1, "#4A2F1B", x, 2.1, z));
    for (let i = 0; i < 9; i++) l.push(boite(0.14, 0.5, 0.05, i % 2 ? "#C8D3DA" : "#AEBDC7", x - 2.0 + i * 0.5, 1.55, z));
    obstacle(obstacles, x, z, 5, 0.6);
  }
  // les pirogues posees sur des chantiers de bois, dans la partie sud
  for (let i = 0; i < 5; i++) {
    const x = 372 + (i % 2) * 18;
    const z = 432 + Math.floor(i / 2) * 4.5;
    l.push(pirogue(x, 0.55, z, 0, ["#E11D48", "#2563EB", "#EAB308", "#16A34A", "#F97316"][i]));
    l.push(boite(0.2, 0.5, 1.4, "#4A2F1B", x - 1.8, 0, z), boite(0.2, 0.5, 1.4, "#4A2F1B", x + 1.8, 0, z));
    obstacle(obstacles, x, z, 6.8, 1.6);
  }
  // un grand filet etale et des nasses
  l.push(boite(6, 0.05, 3, "#3B6A8C", 379.5, 0.12, 345), ...Array.from({ length: 5 }, (_, i) => tronc(0.3, 0.3, 0.6, 7, "#9C7A3C", 376.8 + i * 1.4, 0.12, 348.2)));
  void r;
  interactifs.push({ x: 369, z: 407, l: 3, h: 1.5, p: 2, libelle: "🐟 Manger un poisson braisé au fumoir (1 500 F)", action: "quartier", arg: { service: "fumoir", mode: "geste", geste: "manger", message: "🐟 Poisson braisé, piment et attiéké : un régal !" }, portee: 3 });
  nuit.push(lumieres(cases.map(([x, z]) => [x, 3.6, z - 2.2]), "#FFB347", 0.12), lumieres([[369, 3.0, 407.2], [389, 3.0, 407.2]], "#FF7A2A", 0.16));
  return l;
}

// ---------------------------------------------------------------- le ponton de la lagune
function ponton({ interactifs }) {
  const l = [];
  // les planches du ponton avancent sur l'eau, a l'ouest du quai (on n'y marche pas : on pêche depuis la rive)
  l.push(boite(11, 0.2, 2.2, "#8B6B45", 22, 0.1, 165));
  for (let i = 0; i < 6; i++) { l.push(tronc(0.12, 0.12, 1.4, 5, "#4A2F1B", 17.5 + i * 2, -0.9, 163.9), tronc(0.12, 0.12, 1.4, 5, "#4A2F1B", 17.5 + i * 2, -0.9, 166.1)); }
  l.push(pirogue(18, -0.25, 169.6, 0.1, "#2563EB"), pirogue(25, -0.25, 160.3, -0.12, "#EAB308"), pirogue(14.5, -0.25, 160.8, 0.2, "#DC2626"));
  l.push(tronc(0.08, 0.08, 2.6, 5, "#4A2F1B", 18, 0.1, 165.6));
  interactifs.push({ x: 35.4, z: 165, l: 2, h: 1.4, p: 4, libelle: "🎣 Pêcher à la ligne face à la lagune (500 F)", action: "quartier", arg: { service: "peche", mode: "assis", x: 34.7, z: 165, rot: -Math.PI / 2, y: 0.05, code: 2, message: "🎣 La ligne file sur l’eau. Patience…", detail: "Les pirogues passent, la lagune brille." }, portee: 2.6 });
  return l;
}

// ---------------------------------------------------------------- le theme
export const theme = {
  // la circulation typique : Soléra des woro-woro et des gbakas, Givrelac des 4x4 et des camions, Mizukaze de petites voitures et de livreurs, Rocamar de pick-up et de sportives
  trafic: ["taxi", "taxi", "van", "van", "sedan", "delivery", "truck", "hatchback-sports"],
  decorSup(ctx) {
    const { racine, Mat } = ctx;
    const nuit = [];
    const c = { ...ctx, pieces: nuit };
    const l = [...marcheArtisans(c), ...ateliers(c), ...placeBaobab(c), ...villagePecheurs(c), ...ponton(c)];
    const m = new Mesh(fusion(l), Mat({ vertexColors: true, roughness: 0.9 }));
    m.castShadow = true;
    m.receiveShadow = true;
    racine.add(m);
    for (const n of nuit) { n.visible = false; racine.add(n); }
    // les quartiers dans la liste des « pieces » : leur nom s'affiche en haut de l'ecran
    for (const q of ctx.V.LIEUX.filter((x) => x.type === "quartier")) ctx.pieces.unshift({ ...q, couleur: q.couleur });
    // les lieux que Soléra est seule a avoir : cité lacustre, Tour du Soleil, arène des lutteurs, toits-terrasses
    const ex = lieuxExclusifs(ctx);
    return { lumieres: [...nuit, ...ex.lumieres], rampes: ex.rampes, ouvertures: ex.ouvertures, animer: ex.animer };
  },

  appliquer(m, ville) {
    const M = ville.materiaux;
    const uniforme = { value: orage() };
    voiler(M.asphalte, uniforme, 0.5, [0.12, 0.13, 0.16], "orage");
    voiler(M.trottoir, uniforme, 0.28, [0.2, 0.2, 0.22], "orage");
    const telephone = m.telephone || m.qualite === "economie";
    const pluie = creerMeteo(m.scene, { type: "pluie", nombre: m.qualite === "haute" && !telephone ? 2000 : telephone ? 450 : 1000, boite: [34, 24, 34], vitesse: 19, vent: 1.8, couleur: "#C6D6E6", opacite: 0.5, flotte: 0.1 });
    const musique = musiqueDesLieux(m, [{ x: 142.5, z: 400, rayon: 46, style: "kora" }, { x: 379.5, z: 48, rayon: 40, style: "balafon" }, { x: 278, z: 397, rayon: 34, style: "balafon" }, { x: 10, z: 228, rayon: 30, style: "kora" }]);
    const fete = feteSolera(m);
    let nuitCiel = 0;
    let derniere = 0;
    let averse = 0;
    return {
      maj(dt, t, { enVille, camera }) {
        const maintenant = Date.now();
        if (maintenant - derniere > 2000) { derniere = maintenant; averse = pluieForcee() ?? orage(maintenant); uniforme.value = averse; }
        pluie.maj(t, camera, enVille ? averse : 0, 0);
        if (enVille) musique(m.controles.pos.x - OX, m.controles.pos.z - OZ, t);
        ville.extraTheme?.animer?.(dt);
        fete.maj(t, enVille, nuitCiel);
      },
      // l'orage tropical : le ciel vire au gris d'ardoise, l'air devient lourd ; les guirlandes du marche s'allument la nuit
      ajusterCiel({ haut, bas, soleil, hemi, nuit }) {
        nuitCiel = nuit;
        haut.lerp(new Color("#4F5E6E"), 0.7 * averse);
        bas.lerp(new Color("#9AA6B0"), 0.7 * averse);
        soleil.intensity *= 1 - 0.55 * averse;
        hemi.intensity = hemi.intensity * (1 - 0.25 * averse);
        for (const n of ville.extraTheme?.lumieres || []) n.visible = nuit > 0.3 || averse > 0.6;
      },
      brume: () => 1 - 0.45 * averse,
      humidite: () => averse,            // la chaussee mouillee (pluie-routes.js)
      meteo: pluie,
      adherence: () => 1 - 0.22 * averse,
      climatSonore: () => ({ pluie: averse, vent: 0.1 * averse }),
      liberer: () => { pluie.liberer(); fete.liberer(); },
    };
  },
};
