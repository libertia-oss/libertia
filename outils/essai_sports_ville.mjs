// Banc du FOOT et du BASKET de la VILLE, sans reseau ni navigateur :
//   node outils/essai_sports_ville.mjs
//  1. la physique : le terrain de la ville est EXACTEMENT celui de la villa decale (memes buts, memes rebonds, memes paniers) ;
//  2. la geometrie : les terrains tiennent dans le Terrain du quartier et le Palais des sports de lib/jeux/ville.js ;
//  3. le serveur (la classe Villa chargee en memoire, des « sockets » factices) : un match de foot et un tir au panier en ville,
//     chaque terrain a SON score, ses equipes et ses messages (rien ne passe d'un terrain a l'autre).
import { register } from "node:module";
import * as Ballon from "../lib/jeux/ballon.js";
import * as Basket from "../lib/jeux/basket.js";
import * as Ville from "../lib/jeux/ville.js";

let ok = 0;
let total = 0;
const verifier = (nom, condition, detail = "") => {
  total++;
  if (condition) ok++;
  console.log(`${condition ? "✅" : "❌"} ${nom}${condition ? "" : `  → ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 400)}`}`);
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const proche = (a, b, e = 1e-6) => Math.abs(a - b) < e;

// ---------------------------------------------------------------- 1. la physique : le meme terrain, decale
const V0 = Ballon.TERRAIN;
const V1 = Ballon.TERRAIN_VILLE;
const dx = V1.x0 - V0.x0;
const dz = V1.zc - V0.zc;
verifier("foot : le terrain de la ville est celui de la villa decale (taille, buts, barre)", proche(V1.x1 - V1.x0, V0.x1 - V0.x0) && proche(V1.z1 - V1.z0, V0.z1 - V0.z0) && proche(V1.z0 - V0.z0, dz) && V1.but === V0.but && V1.barre === V0.barre, [V0, V1]);
const f = Ballon.pour("ville");
const v = Ballon.pour("villa");
// des centaines de frappes : meme issue (but, arret, evenements) sur les deux terrains, a la translation pres
let divergences = 0;
let buts = 0;
let poteaux = 0;
let arrets = 0;
let murs = 0;
for (let i = 0; i < 600; i++) {
  const ang = ((i % 40) / 40 - 0.5) * 1.6 + (i % 2 ? Math.PI : 0);
  const vit = 4 + (i % 15);
  const base = { x: -26 + ((i * 7) % 90) / 10 - 4.5, y: 0.15, z: 49 + ((i * 13) % 80) / 10 - 4, vx: Math.sin(ang) * vit, vz: Math.cos(ang) * vit, vy: (i % 5) * 0.8, ef: ((i % 7) - 3) / 3, ga: 0 };
  const a = Ballon.position(base, 8, V0);
  const b = Ballon.position({ ...base, x: base.x + dx, z: base.z + dz }, 8, V1);
  const m1 = JSON.stringify(a.evenements.map((e) => [e.type, e.cote, +e.t.toFixed(3)]));
  const m2 = JSON.stringify(b.evenements.map((e) => [e.type, e.cote, +e.t.toFixed(3)]));
  if (a.but !== b.but || m1 !== m2 || !proche(a.x + dx, b.x, 1e-6) || !proche(a.z + dz, b.z, 1e-6)) { divergences++; if (process.env.DEBOGUE) console.log(i, base, a.but, b.but, m1, m2, a.x + dx, b.x); }
  if (b.but) buts++;
  if (b.evenements.some((e) => e.type === "poteau")) poteaux++;
  if (b.evenements.some((e) => e.type === "gardien" && e.arret)) arrets++;
  if (b.evenements.some((e) => e.type === "mur")) murs++;
  // le ballon ne sort JAMAIS du terrain (ni des cotes, ni du fond) tant qu'il n'est pas dans une cage
  if (!b.but && b.dans < 0 && (b.x < V1.x0 - 0.01 || b.x > V1.x1 + 0.01 || b.z < V1.z0 - 0.01 || b.z > V1.z1 + 0.01)) divergences++;
}
// (le gardien automatique tire sa « faute » d'une graine tiree de la position : testee a part, par le determinisme)
verifier("foot : 600 frappes identiques sur la villa et sur la ville (buts, poteaux, gardien, murs, position finale)", divergences === 0, divergences);
// le gardien automatique de la ville : il arrete des tirs mous et se trompe parfois sur les tirs forts
for (let i = 0; i < 400; i++) {
  const x = V1.x1 - 5 - (i % 7) * 0.2;
  const dzz = ((i % 20) - 10) * 0.05;
  const dd = Math.hypot(V1.x1 - x, dzz);
  const vv = i < 200 ? 7 : 17;
  const sim = f.position({ x, y: 0.13, z: V1.zc, vx: ((V1.x1 - x) / dd) * vv, vy: 0, vz: (dzz / dd) * vv, ga: 2 }, 6);
  if (sim.evenements.some((e) => e.type === "gardien" && e.arret)) arrets++;
}
verifier("foot : la serie contient des buts, des poteaux, des arrets du gardien automatique et des rebonds sur le grillage", buts > 10 && poteaux > 2 && arrets > 5 && murs > 50, { buts, poteaux, arrets, murs });
const tirDroit = f.position({ ...f.centre(), x: f.centre().x - 5, vx: -14, vz: 0, vy: 0, ga: 0 }, 5);
verifier("foot : un tir droit au centre de la cage ouest de la ville est un but", tirDroit.but === "ouest", tirDroit);
const poteau = f.position({ ...f.centre(), x: f.centre().x - 5, z: V1.zc + 1.5, vx: -14, vz: 0, vy: 0, ga: 0 }, 5);
verifier("foot : un tir sur le poteau ne rentre pas (touche le montant, repart)", !poteau.but && poteau.evenements.some((e) => e.type === "poteau"), poteau.evenements);
const lucarne = f.position({ ...f.centre(), x: f.centre().x - 5, vx: -14, vz: 0, vy: 8, ga: 0 }, 1.2);
verifier("foot : au-dessus de la barre, ce n'est pas un but (le ballon cogne le grillage du fond)", !lucarne.but && lucarne.evenements.some((e) => e.type === "mur" && e.fond), lucarne.evenements);
verifier("foot : xGardien, centre, dansTerrain suivent le terrain de la ville", proche(f.xGardien(0), V1.x0 + 0.45) && proche(f.centre().x, (V1.x0 + V1.x1) / 2) && f.dansTerrain(542, -155) && !f.dansTerrain(-26, 49) && !v.dansTerrain(542, -155));
// le gardien automatique, deux simulations de la meme frappe : determinisme
const s1 = f.position({ x: 540, y: 0.15, z: -155.4, vx: -12, vy: 0, vz: 0.4, ga: 3 }, 6);
const s2 = f.position({ x: 540, y: 0.15, z: -155.4, vx: -12, vy: 0, vz: 0.4, ga: 3 }, 6);
verifier("foot : le gardien automatique rejoue pareil chez tout le monde", JSON.stringify(s1.evenements) === JSON.stringify(s2.evenements) && s1.but === s2.but);

// basket : memes dimensions, memes paniers
const B0 = Basket.pour("villa");
const B1 = Basket.pour("ville");
verifier("basket : le terrain de la ville est celui de la villa decale", B1.TERRAIN.largeur === B0.TERRAIN.largeur && B1.TERRAIN.profondeur === B0.TERRAIN.profondeur && B1.PANIERS.every((p, i) => proche(p.z - B1.TERRAIN.z, B0.PANIERS[i].z - B0.TERRAIN.z) && proche(p.x, B1.TERRAIN.x) && p.rot === B0.PANIERS[i].rot && p.hauteur === 3.05));
const dxB = B1.TERRAIN.x - B0.TERRAIN.x;
const dzB = B1.TERRAIN.z - B0.TERRAIN.z;
let divB = 0;
let paniersB = 0;
for (let i = 0; i < 200; i++) {
  const k = i % 2;
  const pv = B0.PANIERS[k];
  const pw = B1.PANIERS[k];
  const R = Basket.repere(pv);
  const d0 = { x: pv.x + Math.sin(pv.rot) * (2 + (i % 9) * 0.5) + ((i % 5) - 2) * 0.4, y: 2.1, z: pv.z + Math.cos(pv.rot) * (2 + (i % 9) * 0.5) };
  const dist = Math.hypot(d0.x - R.cx, d0.z - R.cz);
  const vit = Basket.vitesseIdeale(dist, pv.hauteur - d0.y, (52 * Math.PI) / 180) * (0.97 + (i % 7) * 0.01);
  const cap = Math.atan2(R.cx - d0.x, R.cz - d0.z);
  const vel = { x: Math.sin(cap) * vit * Math.cos((52 * Math.PI) / 180), y: vit * Math.sin((52 * Math.PI) / 180), z: Math.cos(cap) * vit * Math.cos((52 * Math.PI) / 180) };
  const a = Basket.simuler(d0, vel, pv);
  const b = B1.simuler({ x: d0.x + dxB, y: d0.y, z: d0.z + dzB }, vel, pw);
  if (Boolean(a.panier) !== Boolean(b.panier) || a.touches !== b.touches || a.propre !== b.propre) divB++;
  if (b.panier) paniersB++;
}
verifier("basket : 200 tirs identiques sur les deux terrains (panier, arceau touche, propre)", divB === 0, divB);
verifier("basket : la serie contient des paniers", paniersB > 50, paniersB);
verifier("basket : surTerrain / dansTerrain suivent le terrain de la ville", B1.surTerrain(677.5, -156) && !B1.surTerrain(-26, 30) && !B0.surTerrain(677.5, -156) && proche(B1.dansTerrain(0, 0).x, 677.5 - 6.9));

// ---------------------------------------------------------------- 2. la geometrie : tout tient dans les lieux de la ville
const stade = Ville.lieu("stade");
const palais = Ville.lieu("palais-sports");
const loc = (x, z) => Ville.versLocal(x, z);
const a = loc(V1.x0, V1.z0);
const b = loc(V1.x1, V1.z1);
verifier("ville : le terrain de foot est dans le Terrain du quartier (avec 3 m de marge de grillage)", a.x > stade.x0 + 3 && b.x < stade.x1 - 3 && a.z > stade.z0 + 3 && b.z < stade.z1 - 3, { a, b, stade });
const c1 = loc(Basket.TERRAIN_VILLE.x - 7.5, Basket.TERRAIN_VILLE.z - 7);
const c2 = loc(Basket.TERRAIN_VILLE.x + 7.5, Basket.TERRAIN_VILLE.z + 7);
verifier("ville : le terrain de basket est dans la salle du Palais des sports (murs a x0+4..x1-4, z0+4..z1-6)", c1.x > palais.x0 + 4.5 && c2.x < palais.x1 - 4.5 && c1.z > palais.z0 + 4.5 && c2.z < palais.z1 - 6.5, { c1, c2, palais });
verifier("ville : les deux terrains de la ville sont loin de ceux de la villa (aucune confusion de lieu)", Math.hypot(V1.x0 - V0.x0, V1.z0 - V0.z0) > 300 && Math.hypot(Basket.TERRAIN_VILLE.x - Basket.TERRAIN.x, Basket.TERRAIN_VILLE.z - Basket.TERRAIN.z) > 300);

// ---------------------------------------------------------------- 3. le serveur
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) { if (spec === "cloudflare:workers") return { url: "data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }", shortCircuit: true }; return next(spec, ctx); }
`));
globalThis.WebSocketRequestResponsePair = class {};
const { Villa } = await import("../villa-serveur/index.js");

const socks = [];
const stockage = new Map();
const ctx = {
  storage: { get: async (k) => stockage.get(k), put: async (k, x) => { stockage.set(k, x); }, delete: async (k) => stockage.delete(k), setAlarm: async () => {}, getAlarm: async () => null },
  blockConcurrencyWhile: (fn) => fn(),
  getWebSockets: (tag) => (tag ? socks.filter((s) => s.tags.includes(tag)) : socks),
  getTags: (s) => s.tags,
  setWebSocketAutoResponse: () => {},
  acceptWebSocket: () => {},
};
const d = new Villa(ctx, { SPORT_RAPIDE: "1" });
await pause(20);
let prochainId = 100;
function joueur(nom, x, z) {
  const id = prochainId++;
  const ws = { tags: [String(id)], recus: [], att: null, send(t) { this.recus.push(JSON.parse(t)); }, serializeAttachment(a) { this.att = a; }, deserializeAttachment() { return this.att; } };
  const e = { id, nom, x, z, r: 0, y: 0, a: 0, vit: 0, bouge: 0, sauve: 0 };
  ws.att = e;
  d.idDe.set(ws, id);
  d.etats.set(id, e);
  socks.push(ws);
  return { id, ws, e, recus: (t) => ws.recus.filter((m) => m.t === t) };
}
const ville = d.siteVille;
const cv = f.centre();
const A = joueur("Awa", cv.x - 1, cv.z);         // en ville, au centre du Terrain du quartier
const Bj = joueur("Bako", cv.x + 1, cv.z);
const Loin = joueur("Cissé", -26, 49);           // dans la villa, sur le terrain de foot de la villa
const now = () => Date.now();

// equipes
ville.actionFoot(A.ws, A.e, { s: "ville", action: "equipe", cote: 0 }, now());
ville.actionFoot(Bj.ws, Bj.e, { s: "ville", action: "equipe", cote: 1 }, now());
verifier("serveur : les equipes de la ville sont dans la vue de la ville", ville.vueFoot().equipes.length === 2, ville.vueFoot());
verifier("serveur : la vue du foot de la villa ne voit pas les equipes de la ville", d.vueFoot().equipes.length === 0, d.vueFoot());
verifier("serveur : seuls les joueurs de la ville recoivent le foot de la ville", A.recus("foot").length > 0 && Bj.recus("foot").length > 0 && Loin.recus("foot").length === 0 && A.recus("foot").every((m) => m.s === "ville"));
Loin.e.equipe = 0; Loin.e.siteSport = "villa";
verifier("serveur : une equipe de la villa et une equipe de la ville ne se melangent pas", d.vueFoot().equipes.length === 1 && ville.vueFoot().equipes.length === 2);
delete Loin.e.equipe;

// le coup d'envoi puis un tir au but : 1v1, match rapide
ville.actionFoot(A.ws, A.e, { s: "ville", action: "mode", taille: 1 }, now());
ville.actionFoot(A.ws, A.e, { s: "ville", action: "match" }, now());
verifier("serveur : le match de la ville est lance, celui de la villa non", ville.matchFoot && !d.matchFoot);
await pause(1700);                               // le decompte (1,5 s au banc)
verifier("serveur : le match passe en 1re mi-temps", ville.matchFoot?.phase === "mt1", ville.matchFoot);
// A prend le ballon au centre
A.e.x = ville.etatBallon(now()).x; A.e.z = ville.etatBallon(now()).z;
A.e.vit = 0; A.e.bouge = 0;
ville.actionFoot(A.ws, A.e, { s: "ville", action: "prendre" }, now());
verifier("serveur : le ballon est colle aux pieds de A (dribble)", ville.ballon.tenu?.par === A.id, ville.ballon);
verifier("serveur : le ballon de la villa n'a pas bouge", d.ballon.tenu === null);
// il avance vers la cage EST (x1), tir
A.e.x = V1.x1 - 5; A.e.z = V1.zc;
await pause(260);
await ville.frapper(A.ws, A.e, { s: "ville", x: A.e.x, z: A.e.z, y: 0.15, vx: 16, vz: 0, vy: 0, ef: 0 }, now());
await pause(1500);
verifier("serveur : le tir au centre de la cage est un but (ou un arret du gardien automatique, jamais hors regles)", ville.ballon.score.ouest + ville.ballon.score.est <= 1);
const but = (ville.ballon.score.ouest + ville.ballon.score.est) === 1;
if (!but) {
  // le gardien automatique a pu arreter ce tir : on en tire un second, tres fort et dans le coin
  await pause(300);
  ville.ballon.tenu = null;
  ville.poserBallon(V1.x1 - 4, V1.zc + 1.0, now());
  A.e.x = V1.x1 - 4.2; A.e.z = V1.zc + 1.0; A.e.frappe = 0;
  await ville.frapper(A.ws, A.e, { s: "ville", x: V1.x1 - 4, z: V1.zc + 1.0, y: 0.15, vx: 19, vz: 0.25, vy: 0, ef: 0 }, now());
  await pause(1500);
}
const marque = ville.ballon.score.ouest + ville.ballon.score.est;
verifier("serveur : un but est compte pour la ville (et seulement pour elle)", marque >= 1 && d.ballon.score.ouest === 0 && d.ballon.score.est === 0, { ville: ville.ballon.score, villa: d.ballon.score });
verifier("serveur : le but est annonce aux joueurs de la ville avec le tag « ville »", A.recus("ballon").some((m) => m.s === "ville" && m.but) && Loin.recus("ballon").length === 0, A.recus("ballon").map((m) => [m.s, m.but]));
verifier("serveur : le ballon de la ville n'envoie rien dans la villa", Loin.recus("ballon").length === 0 && Loin.recus("foot").length === 0);
await pause(5200);                               // fin du match rapide (2 x 5 s + pause + envoi)
await pause(5000);
verifier("serveur : le match de la ville se termine seul", !ville.matchFoot, ville.matchFoot);

// tir refuse : trop loin du ballon / hors du terrain de la ville depuis la villa
const refus = d.siteDe({ s: "villa" });
const avantF = JSON.stringify(ville.ballon.frappe);
await refus.frapper(Loin.ws, Loin.e, { s: "villa", x: V1.x1 - 3, z: V1.zc, y: 0.15, vx: 10, vz: 0, vy: 0 }, now());
verifier("serveur : une frappe de la villa ne touche pas au ballon de la ville", JSON.stringify(ville.ballon.frappe) === avantF);
await ville.frapper(Loin.ws, Loin.e, { s: "ville", x: V1.x1 - 3, z: V1.zc, y: 0.15, vx: 10, vz: 0, vy: 0 }, now());
verifier("serveur : depuis la villa, on ne frappe pas le ballon de la ville (distance)", JSON.stringify(ville.ballon.frappe) === avantF);

// quitter le terrain : plus d'equipe, le ballon tenu est lache
ville.poserBallon(V1.x0 + 4, V1.zc, now()); ville.ballon.tenu = null;
A.e.x = V1.x0 + 4; A.e.z = V1.zc; A.e.vit = 0; A.e.bouge = 0; A.e.prise = 0;
ville.actionFoot(A.ws, A.e, { s: "ville", action: "prendre" }, now());
A.e.x = V1.x1 + 200;                            // loin dans la ville
d.suiviSport(A.ws, A.e, now());
ville.suiviSport(A.ws, A.e, now());
verifier("serveur : s'eloigner du terrain de la ville fait quitter l'equipe et lacher le ballon", A.e.equipe === undefined && ville.ballon.tenu === null, { e: A.e.equipe, t: ville.ballon.tenu });

// ---------------------------------------------------------------- basket en ville
const P = Basket.PANIERS_VILLE;
const sud = P[1];                                // rot PI : il regarde le nord ; l'equipe Nord (0) y marque
const Rv = Basket.repere(sud);
const T = Basket.TERRAIN_VILLE;
const E = joueur("Eto", T.x, T.z);
const F = joueur("Fatou", T.x + 1, T.z);
E.e.x = T.x; E.e.z = T.z; F.e.x = T.x + 1; F.e.z = T.z;
ville.actionBasket(E.ws, E.e, { s: "ville", action: "equipe", cote: 0 }, now());
await pause(450);
ville.actionBasket(F.ws, F.e, { s: "ville", action: "equipe", cote: 1 }, now());
verifier("basket serveur : les equipes de la ville sont a part (la villa n'en voit aucune)", ville.vueBasket().equipes.length === 2 && d.vueBasket().equipes.length === 0, [ville.vueBasket().equipes, d.vueBasket().equipes]);
await pause(450);
ville.actionBasket(E.ws, E.e, { s: "ville", action: "match" }, now());
verifier("basket serveur : match lance en ville seulement", ville.matchBasket && !d.matchBasket);
await pause(450);
ville.basket.balle = { etat: "libre", x: E.e.x, z: E.e.z };
ville.actionBasket(E.ws, E.e, { s: "ville", action: "prendre" }, now());
verifier("basket serveur : le ballon est dans les mains de E", ville.basket.balle.etat === "tenu" && ville.basket.balle.par === E.id, ville.basket.balle);
// E se place a 4 m du panier sud et tire a la vitesse ideale
E.e.x = sud.x; E.e.z = sud.z + Math.cos(sud.rot) * 4;
await pause(200);
const dep = { x: E.e.x, y: 2.1, z: E.e.z };
const dist = Math.hypot(dep.x - Rv.cx, dep.z - Rv.cz);
const ang = (52 * Math.PI) / 180;
const vit = Basket.vitesseIdeale(dist, sud.hauteur - dep.y, ang);
const cap = Math.atan2(Rv.cx - dep.x, Rv.cz - dep.z);
const vel = { x: Math.sin(cap) * vit * Math.cos(ang), y: vit * Math.sin(ang), z: Math.cos(cap) * vit * Math.cos(ang) };
ville.actionBasket(E.ws, E.e, { s: "ville", action: "tir", panier: "sud", depart: dep, vitesse: vel }, now());
verifier("basket serveur : le tir est en vol vers le panier sud de la ville", ville.basket.balle.etat === "vol" && ville.basket.balle.marque === true, ville.basket.balle);
await pause(2600);
verifier("basket serveur : panier compte pour Nord en ville (2 ou 3 points), rien dans la villa", ville.basket.score.nord >= 2 && d.basket.score.nord === 0 && d.basket.score.sud === 0, { ville: ville.basket.score, villa: d.basket.score });
verifier("basket serveur : le panier est annonce avec le tag « ville »", E.recus("basket").some((m) => m.s === "ville" && m.evt?.type === "panier"), E.recus("basket").map((m) => [m.s, m.evt?.type]));
// un tir depuis la villa ne vise pas les paniers de la ville
ville.actionBasket(Loin.ws, Loin.e, { s: "ville", action: "prendre" }, now());
verifier("basket serveur : depuis la villa, le ballon de la ville n'est pas prenable", ville.basket.balle.par !== Loin.id);
// le ballon qui retombe hors du terrain roule jusqu'a la ligne (ville)
const bord = ville.Bk.dansTerrain(T.x + 40, T.z);
verifier("basket serveur : le ballon sorti revient sur le terrain de la ville", Math.abs(bord.x - T.x) < T.largeur / 2 && ville.Bk.surTerrain(bord.x, bord.z, 0.01), bord);
// ---------------------------------------------------------------- la villa marche toujours pareil (non-regression)
{
  const cvv = v.centre();
  const G1 = joueur("Gaby", cvv.x - 1, cvv.z);
  const G2 = joueur("Hugo", cvv.x + 1, cvv.z);
  d.actionFoot(G1.ws, G1.e, { action: "equipe", cote: 0 }, now());
  d.actionFoot(G2.ws, G2.e, { action: "equipe", cote: 1 }, now());
  d.actionFoot(G1.ws, G1.e, { action: "match" }, now());
  verifier("villa : le match de la villa se lance et celui de la ville n'est pas touche", d.matchFoot && !ville.matchFoot);
  verifier("villa : les messages de la villa portent le tag « villa » et n'arrivent pas en ville", G1.recus("foot").every((m) => m.s === "villa") && A.recus("foot").length === A.recus("foot").filter((m) => m.s === "ville").length);
  await pause(1700);
  G1.e.x = v.centre().x; G1.e.z = v.centre().z; G1.e.vit = 0; G1.e.bouge = 0; G1.e.prise = 0;
  d.actionFoot(G1.ws, G1.e, { action: "prendre" }, now());
  verifier("villa : le ballon se colle au pied", d.ballon.tenu?.par === G1.id);
  d.poserBallon(Ballon.TERRAIN.x1 - 4, Ballon.TERRAIN.zc + 1.0, now());
  G1.e.x = Ballon.TERRAIN.x1 - 4.2; G1.e.z = Ballon.TERRAIN.zc + 1.0; G1.e.frappe = 0;
  d.footGardienAuto = false;
  await d.frapper(G1.ws, G1.e, { x: Ballon.TERRAIN.x1 - 4, z: Ballon.TERRAIN.zc + 1.0, y: 0.15, vx: 19, vz: 0.1, vy: 0, ef: 0 }, now());
  await pause(1500);
  verifier("villa : un tir sans gardien est un but, compte pour la villa seulement", d.ballon.score.ouest + d.ballon.score.est === 1 && ville.ballon.score.ouest + ville.ballon.score.est <= 1, { villa: d.ballon.score, ville: ville.ballon.score });
  const avantVille = JSON.stringify(ville.ballon.score);
  d.finirMatchsSport();
  verifier("villa : « finir les matchs » sur la villa laisse la ville tranquille", JSON.stringify(ville.ballon.score) === avantVille);
  // basket de la villa
  const scoreVilleB = JSON.stringify(ville.basket.score);
  const Pv = Basket.PANIERS[1];
  const Rx = Basket.repere(Pv);
  const H1 = joueur("Ines", Basket.TERRAIN.x, Basket.TERRAIN.z);
  d.actionBasket(H1.ws, H1.e, { action: "equipe", cote: 0 }, now());
  await pause(450);
  d.basket.balle = { etat: "libre", x: H1.e.x, z: H1.e.z };
  d.actionBasket(H1.ws, H1.e, { action: "prendre" }, now());
  H1.e.x = Pv.x; H1.e.z = Pv.z + Math.cos(Pv.rot) * 4;
  await pause(200);
  const dp = { x: H1.e.x, y: 2.1, z: H1.e.z };
  const vi = Basket.vitesseIdeale(Math.hypot(dp.x - Rx.cx, dp.z - Rx.cz), Pv.hauteur - dp.y, ang);
  const cp = Math.atan2(Rx.cx - dp.x, Rx.cz - dp.z);
  d.actionBasket(H1.ws, H1.e, { action: "tir", panier: "sud", depart: dp, vitesse: { x: Math.sin(cp) * vi * Math.cos(ang), y: vi * Math.sin(ang), z: Math.cos(cp) * vi * Math.cos(ang) } }, now());
  await pause(2600);
  verifier("villa : un tir au panier de la villa est compte pour la villa seulement", d.basket.score.nord >= 2 && JSON.stringify(ville.basket.score) === scoreVilleB, { villa: d.basket.score, ville: ville.basket.score });
  verifier("villa : le basket de la villa a son propre ballon (celui de la ville n'a pas bouge)", ville.basket.balle.par !== H1.id);
}
// l'admin arrete tout
for (const S of [d, ville]) S.finirMatchsSport();
verifier("serveur : « finir les matchs » arrete les deux terrains", !ville.matchBasket && !ville.matchFoot && !d.matchBasket);

console.log(`\n${ok}/${total} verifications reussies.`);
process.exit(ok === total ? 0 : 1);
