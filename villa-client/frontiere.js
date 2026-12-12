// Les limites de la carte, sans mur sec. Avant : on cognait un mur invisible et l'on restait bloque (voir docs/LIMITES_CARTE.md).
// Maintenant, le bord de la carte est une frontiere NATURELLE et douce :
//   1. le decor prolonge l'horizon au-dela du bord (sol, mer ou banquise, et une bande de montagnes, de foret, de dunes... au loin) ;
//   2. en approchant, un message dit quoi faire (« Prenez la navette / la route / le bateau ... ») et une brume s'epaissit ;
//   3. PLAN 5 / L1 : plus de fondu ni de retour en arriere. La vitesse baisse doucement en approchant (pied, nage, voiture, bateau, avion)
//      jusqu'a zero au bord : on sent une limite douce et l'on fait demi-tour soi-meme (reculer est toujours libre). Un bouton « Voyager »
//      ouvre le panneau de voyage existant (peage, gare maritime, aerogare) : jamais de voyage automatique, rien n'est debite sans confirmation.
// Le mur de collisions.js reste en dessous comme filet de securite.
// Regle n°1 : ce module ne doit jamais faire planter le jeu. Chaque image est protegee ; apres 5 erreurs il se desactive.
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, BackSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, RepeatWrapping, ClampToEdgeWrapping, LinearFilter } from "three";
import * as Y from "../lib/jeux/voyages.js";
import * as V from "../lib/jeux/ville.js";
import * as VV from "../lib/jeux/villes.js";
import { baseDeVille } from "../lib/jeux/pays.js";
import { matiere } from "./graphisme.js";

// ---------------------------------------------------------------- ce que l'on voit au-dela du bord, ville par ville
// cotes : n (nord, z qui diminue), e (est), s (sud), o (ouest). Les sortes dessinent la bande d'horizon (voir profil) ;
// « sol » colore le terrain qui prolonge la carte, « mer » l'eau (cotes de type mer / banquise), « emoji » et « nom » servent au message.
const NATURE = {
  afrique: {
    sol: "#5D8A43", mer: "#8FB0C8",
    cotes: { n: { sorte: "foret", nom: "la forêt", emoji: "🌴" }, e: { sorte: "foret", nom: "la forêt", emoji: "🌴" }, s: { sorte: "mer", nom: "la haute mer", emoji: "🌊" }, o: { sorte: "mer", nom: "la lagune", emoji: "🌊" } },
  },
  neige: {
    sol: "#E8F0F5", mer: "#D2E4F0",
    cotes: { n: { sorte: "montagne-neige", nom: "les montagnes enneigées", emoji: "🏔️" }, e: { sorte: "foret-neige", nom: "la forêt de sapins", emoji: "🌲" }, s: { sorte: "banquise", nom: "la banquise", emoji: "🧊" }, o: { sorte: "banquise", nom: "le lac gelé", emoji: "🧊" } },
  },
  asie: {
    sol: "#4A6E4D", mer: "#86A8BE",
    cotes: { n: { sorte: "montagne", nom: "les montagnes dans la brume", emoji: "⛰️" }, e: { sorte: "bambou", nom: "la forêt de bambous", emoji: "🎋" }, s: { sorte: "mer", nom: "la baie", emoji: "🌊" }, o: { sorte: "mer", nom: "la baie", emoji: "🌊" } },
  },
  ameriques: {
    sol: "#C8A06B", mer: "#8CB4D0",
    cotes: { n: { sorte: "montagne-aride", nom: "les montagnes arides", emoji: "🏜️" }, e: { sorte: "mesas", nom: "le désert et ses mesas", emoji: "🏜️" }, s: { sorte: "mer", nom: "l’océan", emoji: "🌊" }, o: { sorte: "mer", nom: "l’océan", emoji: "🌊" } },
  },
};
// la villa : un grand parc entoure de collines boisees
const NATURE_VILLA = { sol: "#7FA85F", mer: "#2D7FA6", cotes: { n: { sorte: "colline", nom: "les collines" }, e: { sorte: "colline", nom: "les collines" }, s: { sorte: "colline", nom: "les collines" }, o: { sorte: "colline", nom: "les collines" } } };
const COTES = ["s", "e", "n", "o"];                  // l'ordre des quarts de la bande d'horizon : u = 0 au sud (+z), 0,25 a l'est (+x)...
const estEau = (sorte) => sorte === "mer" || sorte === "banquise";

// ---------------------------------------------------------------- les marges (metres) : selon ce qu'on conduit et la vitesse
// alerte : le message apparait ; coupure : le fondu part. Les deux grandissent avec la vitesse (on garde 6 s puis 1,2 s avant le bord).
const BASES = { pied: [60, 10], nage: [60, 10], route: [90, 18], eau: [90, 18], air: [160, 40] };
// petit : la villa (96 m sur 86) est trop etroite pour des marges de ville : on les rogne
export function marges(sorte, vitesse, petit = false) {
  const [a, c] = BASES[sorte] || BASES.pied;
  const v = Number.isFinite(vitesse) ? Math.max(0, vitesse) : 0;
  const m = { alerte: Math.min(320, Math.max(a, v * 6)), coupure: Math.min(130, Math.max(c, v * 1.2 + c * 0.4)) };
  return petit ? { alerte: Math.min(m.alerte, 24), coupure: Math.max(4.5, Math.min(m.coupure, 7)) } : m;
}
// PLAN 5 / L1 : le frein doux du bord. d = distance au bord ; zone = distance ou le frein commence (au-dela : 1 = vitesse pleine) ;
// a 1 m du bord (et au-dela) : 0. Monotone, sans a-coup.
export function freinBord(d, zone) {
  if (!Number.isFinite(d)) return 0;
  if (!(zone > 1)) return d > 1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (d - 1) / (zone - 1)));
  return t * t * (3 - 2 * t);
}
// Le pas autorise (pas > 0 : vers l'exterieur) : vers l'interieur, jamais freine.
export const limiteSortante = (d, pas, zone) => (pas > 0 ? pas * freinBord(d, zone) : pas);
const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const modulo = (a, n) => ((a % n) + n) % n;

// le cote (n/e/s/o) d'une direction vers l'exterieur
export const coteDe = (nx, nz) => (Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? "e" : "o") : nz > 0 ? "s" : "n");

// ---------------------------------------------------------------- les messages
export function message({ monde, ville, sorte, cote, circuit }) {
  const autres = VV.ORDRE.filter((id) => id !== ville).map((id) => VV.VILLES[id].nom);
  if (monde === "villa") {
    if (circuit) return { titre: "🏁 Fin du circuit", texte: "La piste s’arrête ici : revenez vers le portail de la villa." };
    return { titre: "🌿 Fin du domaine de la villa", texte: "Au-delà, les collines : pour sortir, prenez la navette à l’arrêt du parc." };
  }
  const v = VV.VILLES[ville] || VV.VILLES.afrique;
  const nat = (NATURE[baseDeVille(ville)] || NATURE.afrique).cotes[cote] || { nom: "l’horizon", emoji: "🌅" };
  if (sorte === "air") return { titre: `✈️ Limite de l’espace aérien de ${v.nom}`, texte: `Faites demi-tour. Pour rejoindre ${autres.join(", ")}, passez par l’aérogare.` };
  if (estEau(NATURE[baseDeVille(ville)]?.cotes[cote]?.sorte) || sorte === "eau" || sorte === "nage") {
    return { titre: `${nat.emoji} Le large : ${nat.nom}`, texte: `Pas de route ici. Pour voyager vers ${autres.join(", ")} : la gare maritime (bateau) ou l’aérogare (avion).` };
  }
  return { titre: `${nat.emoji} La route continue vers ${nat.nom}`, texte: `Pour partir de ${v.nom} : le péage à l’est (voiture), la gare maritime (bateau) ou l’aérogare (avion).` };
}

// ---------------------------------------------------------------- la bande d'horizon (silhouettes lointaines)
function graine(n) { let a = n >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function bruit1(r) {                                   // un bruit 1D lisse et periodique (valeurs tirees une fois)
  const n = 256; const v = Array.from({ length: n }, r);
  return (x) => { const i = Math.floor(x); const f = x - i; const s = f * f * (3 - 2 * f); return v[modulo(i, n)] * (1 - s) + v[modulo(i + 1, n)] * s; };
}
// hauteur (0..1 de la bande) et couleurs d'une colonne selon la sorte
const PROFILS = {
  colline: { couleurs: ["#7C9A78", "#5E8159"], h: (b, x) => 0.10 + 0.20 * b(x / 90) + 0.08 * b(x / 22), neige: 0 },
  foret: { couleurs: ["#4C7A52", "#2F5A38"], h: (b, x) => 0.09 + 0.07 * b(x / 60) + 0.06 * Math.abs(Math.sin(x / 3.3 + b(x / 9) * 6)) * b(x / 17), neige: 0 },
  "foret-neige": { couleurs: ["#6C8B9B", "#3F5F6E"], h: (b, x) => 0.10 + 0.07 * b(x / 60) + 0.08 * Math.abs(Math.sin(x / 2.4 + b(x / 11) * 5)), neige: 0.15 },
  bambou: { couleurs: ["#6D9A63", "#3E6F47"], h: (b, x) => 0.10 + 0.08 * b(x / 50) + 0.09 * (Math.sin(x * 0.9 + b(x / 5) * 9) > 0.55 ? 1 : 0.3) * b(x / 14), neige: 0 },
  montagne: { couleurs: ["#8C98B0", "#657196"], h: (b, x) => 0.10 + 0.55 * Math.pow(b(x / 130), 1.7) + 0.16 * b(x / 34) + 0.03 * b(x / 7), neige: 0 },
  "montagne-neige": { couleurs: ["#8EA2BF", "#62779B"], h: (b, x) => 0.12 + 0.62 * Math.pow(b(x / 150), 1.5) + 0.14 * b(x / 30) + 0.03 * b(x / 6), neige: 0.42 },
  "montagne-aride": { couleurs: ["#B58A6A", "#8F6249"], h: (b, x) => 0.10 + 0.44 * Math.pow(b(x / 140), 1.6) + 0.12 * b(x / 28) + 0.02 * b(x / 6), neige: 0 },
  mesas: { couleurs: ["#C98657", "#A25B3B"], h: (b, x) => { const m = b(x / 120); return 0.07 + (m > 0.52 ? 0.30 + 0.05 * Math.floor(b(x / 40) * 4) : 0.05 * m) + 0.02 * b(x / 5); }, neige: 0 },
  mer: { couleurs: ["#7FB0C8", "#3D7C9E"], h: (b, x) => 0.012 + (b(x / 200) > 0.8 ? 0.05 * b(x / 12) : 0), neige: 0 },
  banquise: { couleurs: ["#F2F8FC", "#CFE3EF"], h: (b, x) => 0.018 + 0.05 * Math.pow(b(x / 80), 2.2) + 0.012 * b(x / 9), neige: 0 },
};
// La bande : quatre quarts (sud, est, nord, ouest), chacun centre sur sa direction ; aux jonctions les silhouettes s'abaissent
// doucement pour qu'aucune couture ne se voie. Une seule texture, un seul maillage.
function dessinerBande(cotes, qualite) {
  const L = qualite === "economie" ? 1024 : 2048; const H = qualite === "economie" ? 96 : 192;
  const toile = document.createElement("canvas");
  toile.width = L; toile.height = H;
  const g = toile.getContext("2d");
  const bruits = COTES.map((_, k) => bruit1(graine(1234 + k * 77)));
  for (let couche = 0; couche < 2; couche++) {
    for (let x = 0; x < L; x++) {
      const a = x / L * 4; const k = Math.round(a) % 4; const t = Math.abs(a - Math.round(a));     // t : 0 au centre du quart, 0,5 a la jonction
      const cote = cotes[COTES[k]];
      const p = PROFILS[cote.sorte] || PROFILS.colline;
      const fin = 1 - 0.85 * lisse(0.34, 0.5, t);                                                    // on s'abaisse vers la jonction
      const xl = x + couche * 137;
      const b = bruits[k];
      let h = p.h(b, xl * (L / 2048 > 0.9 ? 1 : 2)) * fin * (couche ? 0.78 : 1);
      h = Math.max(0.006, Math.min(0.95, h));
      const px = Math.round(h * H);
      g.fillStyle = p.couleurs[couche];
      g.fillRect(x, H - px, 1, px);
      if (p.neige && h > p.neige && !couche) { g.fillStyle = "#F4F8FB"; const cap = Math.round((h - p.neige) * H * 1.1); g.fillRect(x, H - px, 1, Math.min(px, cap)); }
      else if (p.neige === 0.15 && !couche) { g.fillStyle = "#EEF4F8"; g.fillRect(x, H - px, 1, Math.max(1, Math.round(px * 0.16))); }   // sapins : une pointe givree
    }
  }
  const tex = new CanvasTexture(toile);
  tex.colorSpace = SRGBColorSpace; tex.wrapS = RepeatWrapping; tex.wrapT = ClampToEdgeWrapping; tex.minFilter = LinearFilter; tex.generateMipmaps = false;
  return tex;
}
function creerBande(cotes, qualite) {
  const tex = dessinerBande(cotes, qualite);
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false, transparent: true, fog: false,
    uniforms: { carte: { value: tex }, brume: { value: new Color("#CFE3F2") }, jour: { value: 1 }, voile: { value: 0.5 } },
    vertexShader: "varying vec2 vu; void main(){ vu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    // les montagnes se fondent dans la brume de l'heure (la meme couleur que le bas du ciel) et s'assombrissent la nuit
    fragmentShader: `uniform sampler2D carte; uniform vec3 brume; uniform float jour; uniform float voile; varying vec2 vu;
      void main(){ vec4 c = texture2D(carte, vec2(1.0 - vu.x, vu.y)); if (c.a < 0.02) discard;
        vec3 t = c.rgb * (0.16 + 0.84 * jour);
        gl_FragColor = vec4(mix(t, brume, voile), c.a);
        #include <colorspace_fragment>
      }`,
  });
  const geo = new CylinderGeometry(1, 1, 1, 96, 1, true);
  geo.translate(0, 0.5, 0);
  const m = new Mesh(geo, mat);
  m.frustumCulled = false; m.renderOrder = -9; m.userData.sansOmbre = true; m.userData.sansGraphisme = true;
  return m;
}

// ---------------------------------------------------------------- le sol qui prolonge la carte
// Quatre bandes de 520 m autour du rectangle. Un peu plus bas que le sol du jeu (il le recouvre sans scintiller de loin) :
// la terre vers l'interieur, l'eau plus bas encore (sous l'eau animee du jeu).
function creerSol(moteur, zone, nature, bord) {
  const g = new Group();
  const R = 520;
  const { x0, x1, z0, z1 } = zone;
  const bandes = {
    n: [x0 - R, x1 + R, z0 - R, z0], s: [x0 - R, x1 + R, z1, z1 + R],
    o: [x0 - R, x0, z0, z1], e: [x1, x1 + R, z0, z1],
  };
  for (const [cote, [a, b, c, d]] of Object.entries(bandes)) {
    const eau = estEau(nature.cotes[cote].sorte);
    const mat = matiere(moteur, { color: eau ? nature.mer : nature.sol, roughness: 1, metalness: 0 });
    const plan = new Mesh(new PlaneGeometry(b - a, d - c), mat);
    plan.rotation.x = -Math.PI / 2;
    plan.position.set((a + b) / 2, eau ? bord.eau : bord.terre, (c + d) / 2);
    plan.userData.sansOmbre = true;
    g.add(plan);
  }
  return g;
}

// ---------------------------------------------------------------- la route nationale (vers l'autre ville du pays)
// La chaussee continue au-dela du bord (sur la terre a l'est de la capitale, en digue sur l'eau a l'ouest de l'autre ville), un
// portique bleu l'annonce, et la silhouette de l'autre ville se dessine a l'horizon, dans l'axe de la route : on la voit, on y va.
function panneauRoute(texte1, texte2) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 160;
  const g = c.getContext("2d");
  g.fillStyle = "#1D4ED8"; g.fillRect(0, 0, 512, 160);
  g.strokeStyle = "#F8FAFC"; g.lineWidth = 6; g.strokeRect(8, 8, 496, 144);
  g.fillStyle = "#F8FAFC"; g.textAlign = "center";
  g.font = '700 40px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; g.fillText(texte1, 256, 66);
  g.font = '800 46px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; g.fillText(texte2, 256, 128);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return t;
}
function creerRouteNationale(moteur, id) {
  const s = Y.sortieNationale(id); const soeur = Y.soeurDe(id);
  if (!s || !soeur) return null;
  const g = new Group(); g.name = "route-nationale";
  const sens = s.cote === "e" ? 1 : -1;
  const xBord = s.cote === "e" ? V.LOCAL.x1 : V.LOCAL.x0;
  const surEau = s.cote === "o";                                      // l'autre ville : la route part par le pont, au-dessus de la lagune
  const L = 1400;
  const xa = xBord - sens * 3; const xb = xBord + sens * L;
  const long = Math.abs(xb - xa); const cx = (xa + xb) / 2;
  const o = V.versMonde(cx, 190);
  const haut = surEau ? 0.16 : 0.04;                                   // le dessus de la chaussee (le pont : 0,16 m)
  const asph = matiere(moteur, { color: "#41464D", roughness: 0.95, metalness: 0 });
  const route = new Mesh(new BoxGeometry(long, surEau ? 0.6 : 0.5, 17), asph);
  route.position.set(o.x, haut - (surEau ? 0.3 : 0.25), o.z);
  route.userData.sansOmbre = true;
  g.add(route);
  // les bandes blanches : les deux rives continues, l'axe en tirets (une seule geometrie instanciee)
  const blanc = matiere(moteur, { color: "#E5E7EB", roughness: 0.8 });
  for (const dz of [-7.6, 7.6]) { const b = new Mesh(new BoxGeometry(long, 0.02, 0.22), blanc); b.position.set(o.x, haut + 0.012, o.z + dz); b.userData.sansOmbre = true; g.add(b); }
  const n = Math.floor(long / 12);
  const tirets = new InstancedMesh(new BoxGeometry(5, 0.02, 0.2), blanc, n);
  const M = new Matrix4();
  for (let i = 0; i < n; i++) { const p = V.versMonde(xa + sens * (6 + i * 12), 190); M.makeTranslation(p.x, haut + 0.012, p.z); tirets.setMatrixAt(i, M); }
  tirets.userData.sansOmbre = true;
  g.add(tirets);
  // les glissieres (et, sur l'eau, les piles de la digue)
  const metal = matiere(moteur, { color: "#B8BEC6", roughness: 0.45, metalness: 0.6 });
  for (const dz of [-8.4, 8.4]) { const r = new Mesh(new BoxGeometry(long, 0.32, 0.12), metal); r.position.set(o.x, haut + 0.62, o.z + dz); g.add(r); }
  if (surEau) {
    const beton = matiere(moteur, { color: "#7E8289", roughness: 0.9 });
    const np = Math.floor(long / 30);
    const piles = new InstancedMesh(new BoxGeometry(2.4, 4, 9), beton, np);
    for (let i = 0; i < np; i++) { const p = V.versMonde(xa + sens * (15 + i * 30), 190); M.makeTranslation(p.x, -2.3, p.z); piles.setMatrixAt(i, M); }
    g.add(piles);
  }
  // le portique : « Route nationale → Sanbara », au-dessus de la chaussee, 50 m avant le bord, lisible en roulant vers la sortie
  const nomS = VV.VILLES[soeur]?.nom || soeur;
  const tex = panneauRoute("🛣️ ROUTE NATIONALE", sens > 0 ? `${nomS} ➜` : `⬅ ${nomS}`);
  const panneau = new Mesh(new PlaneGeometry(9, 2.8), matiere(moteur, { map: tex, roughness: 0.6 }));
  const pp = V.versMonde(xBord - sens * 50, 190);
  panneau.position.set(pp.x + sens * 0.12, 6.6, pp.z);
  panneau.rotation.y = sens > 0 ? -Math.PI / 2 : Math.PI / 2;
  g.add(panneau);
  const gris = matiere(moteur, { color: "#4B5563", roughness: 0.7, metalness: 0.3 });
  const poutre = new Mesh(new BoxGeometry(0.4, 0.5, 19), gris); poutre.position.set(pp.x + sens * 0.4, 6.6, pp.z); g.add(poutre);
  for (const dz of [-9.4, 9.4]) { const m = new Mesh(new BoxGeometry(0.35, 6.9, 0.35), gris); m.position.set(pp.x + sens * 0.4, 3.45, pp.z + dz); g.add(m); }
  // la silhouette de l'autre ville, a l'horizon (replacee a chaque image dans l'axe de la route : voir majHorizonRoute)
  const r = graine(id.length * 977 + 13);
  const tours = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: "#7A8696", fog: false }), 46);
  tours.userData.sansGraphisme = true; tours.userData.sansOmbre = true;
  const climat = VV.VILLES[soeur]?.climat;
  const hMax = climat === "aride" || climat === "mousson" ? 1 : 0.6;                    // (Sierra Dorada, Ryuzan : plus de hauteurs)
  for (let i = 0; i < 46; i++) {
    const dz = (r() - 0.5) * 2 * (i < 12 ? 0.25 : 1);                                  // le centre plus haut, les faubourgs plus bas
    const h = (0.12 + r() * (i < 12 ? 0.55 : 0.22)) * hMax + 0.04;
    M.identity().makeScale(0.03 + r() * 0.05, h, 0.03 + r() * 0.06).setPosition(r() * 0.35 * sens, h / 2, dz);
    tours.setMatrixAt(i, M);
  }
  tours.frustumCulled = false;
  g.add(tours);
  g.userData.horizon = { tours, sens, z: V.versMonde(0, 190).z, xBord: V.versMonde(xBord, 190).x };
  return g;
}
// la silhouette de l'autre ville : toujours au loin dans l'axe de la route (comme la bande d'horizon), teintee par la brume
const couleurTours = new Color();
function majHorizonRoute(g, moteur) {
  const h = g?.userData.horizon;
  if (!h) return;
  const cam = moteur.camera;
  const R = Math.max(120, (cam.far || 500) * 0.86);
  const x = h.sens > 0 ? Math.max(cam.position.x + R * 0.82, h.xBord + 60) : Math.min(cam.position.x - R * 0.82, h.xBord - 60);
  h.tours.position.set(x, -0.5, h.z);
  h.tours.scale.set(R, R * 0.22, R * 0.45);
  const fog = moteur.scene.fog;
  const jour = moteur.vieVille?.jour ?? 1;
  couleurTours.set("#3B4452").lerp(fog?.color || couleurTours, 0.42 + 0.18 * jour);
  h.tours.material.color.copy(couleurTours);
}

// ---------------------------------------------------------------- le gestionnaire
export function creerFrontiere(moteur) {
  const etat = {
    actif: true, erreurs: 0, phase: "libre", d: null, sorte: null, cote: null, voile: 0, message: null,
    depuis: 0, cooldown: 0, retours: 0, freins: 0, dernierRetour: null, hors: 0, derniereMaj: 0,
  };
  const reglages = { fondu: 1, garde: 8000 };                       // (les essais ralentissent les fondus pour les photographier)
  const histo = { pied: null, nage: null, route: null, eau: null, air: null };      // le dernier endroit sur, par sorte de deplacement
  const prec = { x: NaN, z: NaN, t: 0 };
  let tHisto = 0; let vitesse = 0; let vOut = 0;
  let decorVille = null; let decorVilla = null; let bandeVille = null; let bandeVilla = null; let cleDecorVille = null; let routeVille = null;
  const maintenant = () => performance.now();

  // ---- les deux elements a l'ecran : le message (dans le hud) et le voile (par-dessus tout, sauf les portes)
  const el = document.createElement("div");
  el.className = "frontiere-msg"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
  const elTitre = document.createElement("b"); const elTexte = document.createElement("span");
  el.append(elTitre, elTexte);
  const btnVoyage = document.createElement("button");
  btnVoyage.type = "button"; btnVoyage.className = "b b-plein frontiere-voyager";
  btnVoyage.textContent = "🧭 Voyager";
  { const st = btnVoyage.style; st.position = "absolute"; st.left = "50%"; st.bottom = "max(150px, 22vh)"; st.transform = "translateX(-50%)"; st.zIndex = "26"; st.display = "none"; }       // (par CSSOM : la CSP de /villa/ interdit style="...")
  btnVoyage.addEventListener("click", () => {
    try {
      const a = btnVoyage.dataset.action; const vv = moteur.vieVille;
      if (a === "villa") vv?.allerEnVille?.(); else vv?.agir?.({ action: a });       // le panneau existant : le voyage ne part qu'apres confirmation, rien n'est debite avant
    } catch (e) { console.warn("frontiere : voyager", e); }
  });
  function montrerBouton(action) {
    if (!action) { if (btnVoyage.style.display !== "none") btnVoyage.style.display = "none"; return; }
    btnVoyage.dataset.action = action;
    if (btnVoyage.style.display !== "block") btnVoyage.style.display = "block";
  }
  (moteur.ui?.hud || document.body).append(btnVoyage);
  const voileEl = document.createElement("div");
  voileEl.className = "frontiere-voile";
  (moteur.ui?.hud || document.body).append(el);
  document.body.append(voileEl);

  const couleurBrume = () => { const f = moteur.scene?.fog; return f?.color ? `#${f.color.getHexString()}` : "#D8E8F4"; };
  function afficher(msg, force) {
    if (!msg || force <= 0.02) { el.style.opacity = "0"; return; }
    if (etat.message !== msg.titre) { etat.message = msg.titre; elTitre.textContent = msg.titre; elTexte.textContent = msg.texte; }
    el.style.opacity = String(Math.min(1, force));
  }
  function poserVoile(v) {
    etat.voile = v;
    voileEl.style.opacity = v < 0.01 ? "0" : String(Math.min(1, v));
    if (v >= 0.01) voileEl.style.background = couleurBrume();
  }

  // ---- le decor
  function decor(enVille, vv) {
    const cam = moteur.camera;
    if (enVille) {
      const id = moteur.villeId || "afrique";
      if (!decorVille || cleDecorVille !== id) {
        decorVille?.removeFromParent();
        const nature = NATURE[baseDeVille(id)] || NATURE.afrique;
        decorVille = new Group();
        decorVille.add(creerSol(moteur, V.ZONE, nature, { terre: -0.4, eau: -1.4 }));
        bandeVille = creerBande(nature.cotes, moteur.qualite);
        decorVille.add(bandeVille);
        if (!moteur.vieVille?.pays) try { routeVille = creerRouteNationale(moteur, id); if (routeVille) decorVille.add(routeVille); } catch (e) { routeVille = null; console.warn("frontiere : route nationale", e); }
        moteur.scene.add(decorVille);
        cleDecorVille = id;
      }
      decorVille.visible = true;
      if (decorVilla) decorVilla.visible = false;
      return bandeVille;
    }
    if (!decorVilla) {
      const L = moteur.monde?.collisions?.limites;
      if (!L) return null;
      decorVilla = new Group();
      decorVilla.add(creerSol(moteur, L, NATURE_VILLA, { terre: -0.4, eau: -1.4 }));
      bandeVilla = creerBande(NATURE_VILLA.cotes, moteur.qualite);
      decorVilla.add(bandeVilla);
      moteur.scene.add(decorVilla);
    }
    decorVilla.visible = true;
    if (decorVille) decorVille.visible = false;
    return bandeVilla;
  }
  function majBande(bande, enVille) {
    if (!bande) return;
    const cam = moteur.camera;
    const R = Math.max(120, (cam.far || 500) * 0.88);
    bande.position.set(cam.position.x, -R * 0.03, cam.position.z);
    bande.scale.set(R, R * 0.34, R);
    const u = bande.material.uniforms;
    const fog = moteur.scene.fog;
    if (fog?.color) u.brume.value.copy(fog.color); else if (moteur.scene.background?.isColor) u.brume.value.copy(moteur.scene.background);
    u.jour.value = enVille ? (moteur.vieVille?.jour ?? 1) : 1;
    u.voile.value = enVille ? 0.3 : 0.4;
    if (enVille) majHorizonRoute(routeVille, moteur);
  }
  // sur la sortie de la route nationale (le bout du boulevard de la capitale, le pont de l'autre ville), en allant vers le bord ?
  function surRoute(k) {
    if (!k.enVille || k.sorte === "air" || k.sorte === "eau" || k.sorte === "nage" || moteur.vieVille?.pays) return null;       // (la carte du pays : la route continue vraiment, la porte de l'autre ville est dans la campagne)
    const id = moteur.villeId || "afrique";
    const sortie = Y.sortieNationale(id);
    if (!sortie || etat.cote !== sortie.cote) return null;
    const l = V.versLocal(k.x, k.z);
    return Y.surSortieNationale(id, l.x, l.z) ? sortie : null;
  }
  // ---- ce que fait le joueur : a pied, a la nage, en voiture, en bateau, en avion
  function contexte() {
    const c = moteur.controles;
    const vv = moteur.vieVille;
    if (!c || !Number.isFinite(c.pos?.x) || !Number.isFinite(c.pos?.z)) return null;
    const enVille = Boolean(vv?.enVille);
    const vo = vv?.volant;
    let sorte = "pied";
    if (vo?.ph) sorte = vo.ph.d?.air ? "air" : vo.ph.d?.bateau ? "eau" : "route";
    else if (c.mode === "nage") sorte = "nage";
    return { c, vv, enVille, vo, sorte, x: vo?.ph ? vo.ph.x : c.pos.x, z: vo?.ph ? vo.ph.z : c.pos.z };
  }
  // faut-il laisser faire (pas de bord a surveiller) : un panneau, un jeu, un trajet, un vol de ligne...
  const enPause = (k) => !k.vo && (k.c.bloque || moteur.place || k.vv?.enTrajet || k.vv?.volCode || k.c.pilotage);

  // ---- le retour
  function pointSur(k, n) {
    const col = moteur.monde.collisions;
    // assez loin du bord pour ne pas y retourner aussitot (le vehicule rapide a besoin de plus de recul)
    const besoin = !k.enVille ? 8 : k.sorte === "air" ? 120 : k.sorte === "pied" || k.sorte === "nage" ? 25 : 60;
    const bon = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.z) && (col.bord(p.x, p.z)?.d ?? -1) >= besoin;
    const arrivee = k.enVille ? { ...V.ARRIVEE_MONDE } : { x: moteur.monde.plan.depart.x, z: moteur.monde.plan.depart.z };
    // a la nage, en bateau... on retombe sur le dernier endroit a pied, puis sur l'arrivee
    let p = [histo[k.sorte], histo.pied, arrivee].find(bon);
    if (!p) {
      // aucun point assez loin (la villa est petite) : le meilleur des points connus, recule vers l'interieur s'il n'y a rien a heurter
      p = [histo[k.sorte], histo.pied, arrivee].find((q) => q && col.surLaCarte(q.x, q.z)) || arrivee;
      if (k.sorte === "air" && n && (n.nx || n.nz)) { const d = col.bord(p.x, p.z)?.d ?? 0; const r = Math.max(0, besoin - d); const q = { x: p.x - n.nx * r, z: p.z - n.nz * r }; if (col.surLaCarte(q.x, q.z)) p = { ...p, ...q }; }
    }
    return { x: p.x, z: p.z, y: p.y };
  }
  function revenir(k, n) {
    const p = pointSur(k, n);
    const col = moteur.monde.collisions;
    const ix = -n.nx; const iz = -n.nz;                              // le cap : vers l'interieur
    const cap = Math.atan2(ix, iz);
    const c = k.c;
    if (k.vo?.ph) {
      const ph = k.vo.ph;
      const vit = Math.hypot(ph.vx || 0, ph.vz || 0) || Math.abs(ph.u || 0);
      ph.x = p.x; ph.z = p.z; ph.rot = cap;
      ph.u = 0; ph.v = 0; ph.w = 0; ph.delta = 0;
      if (ph.vx !== undefined) { ph.vx = ix * Math.min(vit, 25) * 0.5; ph.vz = iz * Math.min(vit, 25) * 0.5; }
      if (ph.d?.air && Number.isFinite(p.y)) ph.y = Math.max(ph.y, p.y);
      if (ph.d?.air) ph.u = Math.min(vit, 25) * 0.5;
      c.pos.x = ph.x; c.pos.z = ph.z; c.rot = cap;
      c.lacet = cap + Math.PI;
    } else {
      c.chemin = null; c.arrivee = null; if (c.elan) c.elan = { x: 0, z: 0 };
      if (c.elanNage) c.elanNage = { x: 0, z: 0 };
      c.teleporter(p.x, p.z, cap);
      c.lacet = cap + Math.PI;
    }
    etat.retours++; etat.dernierRetour = { cause: etat.cause, x: p.x, z: p.z, sorte: k.sorte, d: col.bord(p.x, p.z)?.d ?? null };
    prec.x = NaN;
  }

  // ---- une image
  function maj(dt) {
    if (!etat.actif) return;
    try { majInterne(dt); } catch (e) {
      etat.erreurs++;
      if (etat.erreurs <= 2) console.warn("frontiere :", e);
      if (etat.erreurs >= 5) { etat.actif = false; poserVoile(0); afficher(null, 0); montrerBouton(null); }
    }
  }
  function majInterne(dt) {
    etat.derniereMaj = maintenant();
    const k = contexte();
    const col = moteur.monde?.collisions;
    if (!k || !col) return;
    const maintenantT = maintenant();
    // on change de monde (navette, retour a la villa) : les points surs de l'autre monde ne valent plus rien
    if (etat.enVille !== k.enVille) { for (const cle of Object.keys(histo)) histo[cle] = null; etat.enVille = k.enVille; etat.phase = "libre"; prec.x = NaN; etat.immobile = 0; poserVoile(0); }
    const bande = decor(k.enVille, k.vv);
    majBande(bande, k.enVille);
    // la vitesse reelle (la position change d'une image a l'autre)
    const dtr = Math.max(0.001, dt || 0.016);
    const avant = { x: prec.x, z: prec.z };                                        // la position de l'image d'avant (pour le frein du bord)
    // (un saut de plus de 40 m en une image n'est pas une vitesse mais une teleportation : navette, retour, depart...)
    if (Number.isFinite(prec.x) && Math.hypot(k.x - prec.x, k.z - prec.z) < 40) {
      const vx = (k.x - prec.x) / dtr; const vz = (k.z - prec.z) / dtr;
      vitesse += (Math.min(120, Math.hypot(vx, vz)) - vitesse) * Math.min(1, dtr * 8);
      prec.vx = vx; prec.vz = vz;
    } else { vitesse = 0; prec.vx = 0; prec.vz = 0; }
    prec.x = k.x; prec.z = k.z;

    if (enPause(k)) { poserVoile(0); afficher(null, 0); montrerBouton(null); return; }

    const b = col.bord(k.x, k.z);
    // filet de securite : hors de la carte (ni villa, ni circuit, ni ville), ou une position folle -> retour au dernier point sur
    if (!b) {
      montrerBouton(null);
      etat.hors += dt;
      if (etat.hors > 0.4 || !Number.isFinite(k.x)) {
        etat.hors = 0;
        etat.cause = "hors-carte"; revenir(k, { nx: 0, nz: 0 });       // (filet : une position impossible, jamais un bord normal)
      }
      return;
    }
    etat.hors = 0;
    etat.d = b.d; etat.sorte = k.sorte; etat.cote = coteDe(b.nx, b.nz);
    const m = marges(k.sorte, vitesse, !k.enVille);
    const vers = (prec.vx || 0) * b.nx + (prec.vz || 0) * b.nz;                     // vitesse vers l'exterieur
    vOut = vers;
    const dehors = vers > (k.sorte === "pied" || k.sorte === "nage" ? 0.25 : 1);
    // la distance sure : on retient les points bien a l'interieur (pour y revenir)
    const seuilSur = !k.enVille ? 16 : k.sorte === "air" ? 200 : k.sorte === "pied" || k.sorte === "nage" ? 75 : 120;
    if (b.d >= seuilSur && maintenantT - tHisto > 350) {
      tHisto = maintenantT;
      const l = V.versLocal(k.x, k.z);
      if (k.sorte === "pied" || k.sorte === "nage") { if (col.libre(k.x, k.z)) { histo[k.sorte] = { x: k.x, z: k.z }; if (!histo.pied) histo.pied = { x: k.x, z: k.z }; } }
      else if (k.sorte === "route") { if (col.libre(k.x, k.z, 2.4, 0)) histo.route = { x: k.x, z: k.z }; }
      else if (k.sorte === "eau") { if (V.eauNavigable(l.x, l.z)) histo.eau = { x: k.x, z: k.z }; }
      else histo.air = { x: k.x, z: k.z, y: k.vo?.ph?.y };
    }
    // chez soi : les parcelles du quartier des Manguiers sont a 5 m du bord nord (le fond du jardin EST le bord de la carte) : sur une parcelle,
    // ni brume, ni message, ni retour au centre (sinon la moitie nord de ces maisons est noyee dans la brume et l'on en est renvoye)
    if (k.enVille && b.d < 60 && k.sorte !== "air" && (surUneParcelle(k.x, k.z) || surUnLieu(k.x, k.z))) { etat.immobile = 0; afficher(null, 0); montrerBouton(null); poserVoile(maintenantT > etat.cooldown ? 0 : etat.voile); return; }
    // le message, puis la brume qui s'epaissit
    const proche = b.d < m.alerte && (dehors || b.d < m.coupure * 2);
    const sortieRoute = surRoute(k);
    if (sortieRoute && proche) {
      // la route nationale : pas de brume, un panneau qui dit ou l'on va ; le bouton « Voyager » ouvre le peage (aucun depart automatique)
      const soeur = VV.VILLES[Y.soeurDe(moteur.villeId || "afrique")];
      afficher({ titre: `🛣️ Route nationale → ${soeur?.emoji || ""} ${soeur?.nom || ""}`, texte: `Continuez tout droit : ${soeur?.nom || "l’autre ville"} est au bout de la route (même pays, même carte).` }, lisse(m.alerte, m.alerte * 0.7, b.d));
      poserVoile(0);
    } else if (proche && maintenantT > etat.cooldown) {
      const msg = message({ monde: k.enVille ? "ville" : "villa", ville: moteur.villeId || "afrique", sorte: k.sorte, cote: etat.cote, circuit: !k.enVille && b.d < 400 && !villaCoeur(col, k) });
      afficher(msg, lisse(m.alerte, m.alerte * 0.7, b.d));
      poserVoile(0.55 * lisse(m.alerte * 0.55, m.coupure, b.d));
    } else { afficher(null, 0); poserVoile(maintenantT > etat.cooldown ? 0 : etat.voile); }
    // PLAN 5 / L1 : le frein doux. On ne retient que la part du pas qui va vers l'exterieur : elle fond jusqu'a zero au bord (freinBord) ;
    // le pas vers l'interieur n'est jamais touche (reculer marche toujours). Le vehicule perd aussi son erre, pour ne pas heurter le mur.
    const zone = m.coupure * 3;
    if (Number.isFinite(avant.x) && Math.hypot(k.x - avant.x, k.z - avant.z) < 40) {
      const pas = (k.x - avant.x) * b.nx + (k.z - avant.z) * b.nz;
      const trop = pas - limiteSortante(b.d, pas, zone);
      if (trop > 1e-6) {
        const ph = k.vo?.ph;
        if (ph) { ph.x -= b.nx * trop; ph.z -= b.nz * trop; }
        k.c.pos.x -= b.nx * trop; k.c.pos.z -= b.nz * trop;
        prec.x = k.x - b.nx * trop; prec.z = k.z - b.nz * trop;
        etat.freins++;
      }
      if (pas > 0 && b.d < zone) {
        const usure = Math.exp(-3 * dtr * (1 - freinBord(b.d, zone)));
        if (ph0(k)) freiner(k, dt * (1 - freinBord(b.d, zone)) * 0.8);
        // l'elan du nageur (ou du skate) vers l'exterieur fond aussi : sinon, au bord, il faut d'abord le « defaire » pour reculer
        for (const e of [k.c.elanNage, k.c.elan]) { const eo = e ? e.x * b.nx + e.z * b.nz : 0; if (eo > 0) { e.x -= b.nx * eo * (1 - usure); e.z -= b.nz * eo * (1 - usure); } }
      }
    }
    // le bouton « Voyager » : tout pres du bord (a partir de la ou le frein est deja net)
    montrerBouton(b.d < Math.max(m.coupure * 2.5, 14) ? actionVoyage(k) : null);
  }
  const ph0 = (k) => Boolean(k.vo?.ph);
  // quel panneau de voyage ouvre le bouton : l'aerogare en l'air, la gare maritime sur l'eau, la navette dans la villa, le peage sur terre
  function actionVoyage(k) {
    if (!k.enVille) return "villa";
    if (k.sorte === "air") return "aerogare";
    const nat = NATURE[baseDeVille(moteur.villeId || "afrique")]?.cotes[etat.cote];
    if (k.sorte === "eau" || k.sorte === "nage" || estEau(nat?.sorte)) return "maritime";
    return "peage";
  }
  // dans un lieu de la ville (a 1 m pres) ? Les quartiers propres de chaque ville (village de peche, station de ski, marche des jonques, canyon...)
  // sont POSES AU BORD de la carte (a 2 ou 3 m) : on n'y est ni noye dans la brume ni renvoye au centre en jouant. Seuls les petits lieux comptent
  // (l'aeroport, qui tient des centaines de metres, garde sa frontiere) ; en l'air, la limite de l'espace aerien reste.
  let lieuxVille = null; let lieuxPetits = [];
  function surUnLieu(x, z) {
    const id = moteur.villeId || "afrique";
    if (lieuxVille !== id) {
      lieuxVille = id;
      lieuxPetits = [...V.LIEUX, ...VV.lieuxPropresDe(id)].filter((q) => q.x0 !== undefined && (q.x1 - q.x0) * (q.z1 - q.z0) <= 8000);
    }
    const l = V.versLocal(x, z);
    return lieuxPetits.some((q) => l.x > q.x0 - 1 && l.x < q.x1 + 1 && l.z > q.z0 - 1 && l.z < q.z1 + 1);
  }
  // sur une parcelle du lotissement (a 1 m pres : le trottoir devant la porte) ?
  function surUneParcelle(x, z) {
    const l = V.versLocal(x, z);
    return V.PARCELLES.some((p) => !p.occupee && l.x > p.x0 - 1 && l.x < p.x1 + 1 && l.z > p.z0 - 1 && l.z < p.z1 + 1);
  }
  // dans la zone du circuit (hors du parc de la villa) ?
  function villaCoeur(col, k) { const L = col.limites; return k.x > L.x0 && k.x < L.x1 && k.z > L.z0 && k.z < L.z1; }

  function freiner(k, dt) {
    const ph = k.vo?.ph;
    if (!ph) return;
    const f = Math.exp(-3.5 * Math.max(0.001, dt));
    ph.u *= f; ph.v *= f; if (ph.vx !== undefined) { ph.vx *= f; ph.vz *= f; }
  }
  // Chien de garde : si le jeu s'arrete en plein fondu (pause, onglet cache...), le voile ne reste jamais devant l'ecran.
  const garde = setInterval(() => { if (etat.voile > 0 && maintenant() - etat.derniereMaj > reglages.garde) { poserVoile(0); afficher(null, 0); if (etat.phase !== "libre") { etat.phase = "libre"; etat.cooldown = maintenant() + 2500; } } }, 1000);

  return {
    maj, reglages,
    etat: () => ({ ...etat, vitesse, vOut, histo: { ...histo } }),
    // pour les essais : relancer a la main une mesure ou lire le decor
    decor: () => ({ ville: decorVille, villa: decorVilla }),
    marges, message,
    arreter() { etat.actif = false; clearInterval(garde); poserVoile(0); afficher(null, 0); montrerBouton(null); },
  };
}
