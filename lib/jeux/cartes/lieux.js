// Les LIEUX de chaque ville (donnees pures) : ce que l'ancienne ville avait (restaurants, maquis, concessions, supermarches, banque, hopital,
// garage, animalerie, bijouteries, casino...) et le sport (stade de foot, terrains de basket, piscine a couloirs, stand de tir, boxe, tennis),
// poses sur les LOTS de la ville (les petits lieux) ou sur un terrain libre au bord de la ville (les grands : stade, piscine, palais...).
// `peuplerCarte(C)` complete une carte de pays : chaque ville recoit `lots` (avec `lieu` quand un lot en porte un) et la carte recoit `lieux`.
// Docs : docs/MONDES_PAYS.md §8.1. Rien d'aleatoire sans graine : chacun voit les memes villes.
import { courbe, distPolygone, distSegment, dansPoly, graine, lotir, rect } from "./generateurs.js";
import { attribuerProprietes } from "./proprietes.js";
import { SORTIE_VILLE } from "./placement.js";

// [autre ville, capitale] : le minimum de chaque type (les monuments de la carte comptent deja : « Gare lagunaire », « CHU »...)
export const REQUIS = {
  restaurant: [4, 6], maquis: [3, 3], concession: [2, 4], supermarche: [1, 2], marche: [1, 1], banque: [1, 1], commissariat: [1, 1], hopital: [1, 1],
  garage: [1, 2], animalerie: [1, 1], electro: [1, 1], jeux: [1, 1], casino: [1, 1], bijouterie: [2, 3], immobilier: [1, 1], gare: [1, 1], boxe: [1, 1],
  stade: [1, 1], basket: [2, 3], palais: [0, 1], piscine: [1, 1], tir: [1, 1], tennis: [1, 1], prison: [0, 1], bourse: [0, 1],
};
// l'aspect de chaque type : emoji, etiquette, taille (lot = un lot de la ville ; ou un terrain libre w x d)
export const TYPES = {
  restaurant: { emoji: "🍽️", nom: "Restaurant" }, maquis: { emoji: "🍻", nom: "Maquis / bar" }, concession: { emoji: "🚗", nom: "Concession", grand: true },
  supermarche: { emoji: "🛒", nom: "Supermarché", grand: true }, marche: { emoji: "🧺", nom: "Marché" }, banque: { emoji: "🏦", nom: "Banque" },
  commissariat: { emoji: "👮", nom: "Commissariat" }, hopital: { emoji: "🏥", nom: "Hôpital", grand: true }, garage: { emoji: "🔧", nom: "Garage" },
  animalerie: { emoji: "🐾", nom: "Animalerie" }, electro: { emoji: "📱", nom: "Électro" }, jeux: { emoji: "🕹️", nom: "Salle de jeux" }, casino: { emoji: "🎰", nom: "Casino" },
  bijouterie: { emoji: "💎", nom: "Bijouterie" }, immobilier: { emoji: "🏠", nom: "Agence immobilière" }, gare: { emoji: "🚉", nom: "Gare" }, boxe: { emoji: "🥊", nom: "Salle de boxe" },
  prison: { emoji: "⛓️", nom: "Prison", terrain: [46, 36] }, bourse: { emoji: "📈", nom: "Bourse" },
  stade: { emoji: "⚽", nom: "Stade de foot", terrain: [120, 84] }, basket: { emoji: "🏀", nom: "Terrain de basket", terrain: [36, 24] },
  palais: { emoji: "🏟️", nom: "Palais des sports", terrain: [64, 46] }, piscine: { emoji: "🏊", nom: "Piscine à couloirs", terrain: [62, 36] },
  tir: { emoji: "🎯", nom: "Stand de tir", terrain: [54, 30] }, tennis: { emoji: "🎾", nom: "Tennis", terrain: [36, 22] },
};
const MOT_MONUMENT = [
  [/bourse/, "bourse"], [/banque centrale|^banque/, "banque"], [/commissariat|shérif|sherif/, "commissariat"], [/hôpital|hopital|chu|dispensaire|poste de secours/, "hopital"],
  [/gare|terminal des ferries/, "gare"], [/marché|marche|halles/, "marche"], [/stade/, "stade"], [/bijou|joaill|perles|orfèvre|or d|atelier cauri|atelier de jade|galerie d'argent|horlogerie/, "bijouterie"],
  [/concession/, "concession"], [/casino/, "casino"],
];
export const typeDeMonument = (nom) => { const n = nom.toLowerCase(); for (const [re, t] of MOT_MONUMENT) if (re.test(n)) return t; return null; };

// ---------------------------------------------------------------- les noms (par pays), plus des modeles pour les services
const NOMS = {
  akwabie: {
    restaurant: ["Maquis Tantie Adjoua", "Garbadrome du Port", "Chez Maman Kéita", "L'Attiéké d'Or", "Poulet Braisé du Plateau", "Table du Baobab", "Restaurant La Lagune", "Chez Fatou Grillade", "Le Bon Alloco", "Kédjénou Express"],
    maquis: ["Maquis Le Palmier", "Maquis Chez Gnamien", "Maquis du Carrefour", "Maquis Joie de Vivre", "Maquis La Détente", "Maquis Les Copains"],
    concession: ["Akwa Motors", "Savane Auto", "Plateau Automobiles", "Lagune Motors", "Sahel 4x4", "Gbaka & Compagnie"], supermarche: ["Supermarché Soleil d'Afrique", "Hypermarché Akwa", "Épicerie du Plateau"],
    garage: ["Garage Mécano du Port", "Garage Savane Pneus", "Garage Kouadio"], animalerie: ["Animalerie Safari & Compagnie", "Animalerie Faune du Plateau"], electro: ["Akwa Phones", "Plateau Électronique"],
    jeux: ["Salle de jeux Awalé & Co", "Arcade du Plateau"], casino: ["Casino de la Lagune", "Club Étoile du Plateau"], bijouterie: ["Or d'Akwa", "Perles de la Lagune", "Bijoux Cauris", "Atelier Adinkra", "Joaillerie du Sahel"],
    immobilier: ["Agence Akwa Immo", "Immo du Plateau"], boxe: ["Boxing Club Lagune", "Salle de boxe du Plateau"], stade: ["Stade de la Lagune", "Stade du Plateau"],
    basket: ["Basket de la Marina", "Playground d'Akwa", "Basket du Plateau", "Basket du Marché", "Basket du Quartier"], palais: ["Palais des sports d'Akwa"],
    piscine: ["Piscine olympique de la Lagune", "Piscine du Plateau"], tir: ["Stand de tir d'Akwa", "Hangar de tir du Plateau"], tennis: ["Tennis Club de la Lagune", "Tennis du Plateau"],
  },
  norvalie: {
    restaurant: ["Café Cannelle", "Stuga du Fjord", "Grill du Col", "Table de Skellvik", "Smørbrød & Co", "Fondue du Pic", "Auberge du Renne", "Restaurant des Aurores", "Soupes de Maman Ingrid", "Brasserie du Quai"],
    maquis: ["Pub du Fjord", "Taverne du Feu de Bois", "Bar des Skieurs", "Refuge des Bûcherons", "Pub du Hibou", "Bar du Téléphérique"],
    concession: ["Hiver Motors", "Fjord Auto", "Polaris 4x4", "Neige & Moteurs", "Glacier Automobiles", "Skellvik Motors"], supermarche: ["Épicerie Boréale", "Hypermarché du Nord", "Coop de Hochmark"],
    garage: ["Garage Chaînes & Pneus", "Garage du Col", "Garage Fjordhavn"], animalerie: ["Animalerie Husky & Compagnie", "Animalerie des Neiges"], electro: ["Électro Aurore", "Nordic Phones"],
    jeux: ["Salle de jeux Flocon", "Arcade du Pic"], casino: ["Chalet Cristal · casino", "Casino de la Glace"], bijouterie: ["Joaillerie du Cristal", "Horlogerie Polaris", "Bijoux Glacier", "Ambre du Nord", "Cristaux de Hochmark"],
    immobilier: ["Agence Chalets du Nord", "Immo Fjord"], boxe: ["Boxing Club Viking", "Salle de boxe du Pic"], stade: ["Stade du Fjord", "Stade de Hochmark"],
    basket: ["Basket du Port", "Basket de la Place", "Basket des Chalets", "Basket de l'École", "Basket du Quartier"], palais: ["Palais des sports de Skellvik"],
    piscine: ["Piscine olympique du Fjord", "Piscine chauffée de Hochmark"], tir: ["Stand de tir du Bunker", "Hangar de tir de Hochmark"], tennis: ["Tennis couvert de Skellvik", "Tennis du Pic"],
  },
  kazehon: {
    restaurant: ["Ramen du Néon", "Izakaya Lanterne", "Sushi du Port", "Okonomiyaki Kawashiro", "Tempura des Canaux", "Soba du Temple", "Yakitori Ruelle", "Table Cent Lanternes", "Curry Express", "Salon de thé Sakura"],
    maquis: ["Bar Karaoké Tsuki", "Izakaya de la Gare", "Bar des Néons", "Taverne du Torii", "Bar Lune Rouge", "Izakaya du Marché"],
    concession: ["Kei-Motors", "Tsukimori Auto", "Dragon Motors", "Drift & Co", "Kawashiro Voitures", "Néo Moto"], supermarche: ["Supermarché Sakura", "Hypermarché Tsukimori", "Épicerie des Canaux"],
    garage: ["Garage Scooter & Moteur", "Garage du Col", "Garage Néon"], animalerie: ["Animalerie Chat Porte-Bonheur", "Animalerie des Koï"], electro: ["Néo Electro", "Akiba Phones"],
    jeux: ["Arcade Pixel Dragon", "Salle de pachinko Dorée"], casino: ["Pavillon Jade · casino", "Casino Lanterne"], bijouterie: ["Joaillerie du Jade", "Perles de la Baie", "Atelier de Jade", "Bijoux Sakura", "Laque d'Or"],
    immobilier: ["Agence Toit Courbe", "Immo Tsukimori"], boxe: ["Dojo de boxe Dragon", "Salle de boxe Kawashiro"], stade: ["Stade de Tsukimori", "Terrain de sepak takraw de Kawashiro"],
    basket: ["Basket de la Gare", "Basket du Toit", "Basket du Canal", "Basket du Parc", "Basket de l'École"], palais: ["Arène des sports de Tsukimori"],
    piscine: ["Piscine olympique du Port", "Bains publics de la Source"], tir: ["Stand de tir du Sous-sol", "Dojo de tir de Kawashiro"], tennis: ["Tennis des Cerisiers", "Tennis de la Baie"],
  },
  mesaria: {
    restaurant: ["Diner du Soleil", "Terrasse Sunset", "Burger Route 9", "Table du Mirador", "BBQ du Ranch", "Taqueria del Sol", "Steakhouse Mesa", "Pancake House", "Pizza du Canyon", "Grill du Cowboy chez Rosa"],
    maquis: ["Saloon Cuivre & Cordes", "Bar à motards Chrome", "Cantina Rio", "Bar du Pacifique", "Honky-Tonk Étoile", "Saloon Rio Bravo"],
    concession: ["Route 66 Motors", "Mesa Auto Group", "Desert Trucks", "Pacific Motors", "Rio Pickup", "Sierra Cars"], supermarche: ["Hypermarché Grand Horizon", "Supermarché Mesa", "Épicerie du Ranch"],
    garage: ["Garage Hot Rod", "Garage du Désert", "Garage Rio"], animalerie: ["Animalerie Ranch & Compagnie", "Animalerie Rio Bravo"], electro: ["Silicon Mesa", "Rio Phones"],
    jeux: ["Salle de jeux Route Arcade", "Arcade du Saloon"], casino: ["Casino Étoile du Désert", "Casino du Far West"], bijouterie: ["Diamant d'Or", "Argent du Désert", "Turquoise & Co", "Bijouterie du Far West", "Joaillerie Mesa"],
    immobilier: ["Agence Ranch Immo", "Immo Sierra"], boxe: ["Boxing Gym Mesa", "Salle de boxe Rio"], stade: ["Stade des Sierra", "Terrain de baseball de Rio Bravo"],
    basket: ["Basket de Venice Court", "Basket Downtown", "Basket du Mall", "Basket du Ranch", "Basket du Quartier"], palais: ["Arène et palais des sports de Sierra Dorada"],
    piscine: ["Piscine olympique du Soleil", "Piscine du Ranch"], tir: ["Hangar de tir du Ranch", "Stand de tir de Sierra"], tennis: ["Tennis Country Club", "Tennis du Ranch"],
  },
};
const MODELE = {
  marche: (v) => `Marché de ${v}`, banque: (v) => `Banque de ${v}`, commissariat: (v) => `Commissariat de ${v}`, hopital: (v) => `Hôpital de ${v}`, gare: (v) => `Gare de ${v}`,
  prison: (v) => `Maison d'arrêt de ${v}`, bourse: (v) => `Bourse de ${v}`,
};

// ---------------------------------------------------------------- la mise en place
function aireDe(poly) { return Math.abs(poly.reduce((a, q, i) => { const n = poly[(i + 1) % poly.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0) / 2); }
const dansRect = (x, z, r) => Math.abs(x - r.cx) <= r.w / 2 && Math.abs(z - r.cz) <= r.d / 2;

// H4a : les capitales neuves « d'affaires » n'avaient que des immeubles (aucune maison a acheter). On leur AJOUTE, a la FIN de `v.lots` (donc aucun
// identifiant `ville:k` existant ne bouge), quelques lots d'habitation en BORDURE : sur la terre libre juste autour des blocs, hors des voies, de l'eau,
// des massifs et de tout lieu deja pose. `n` : combien, `genres` : la facade de la maison (celles que connait villa-client/monde-pays.js).
export const MAISONS_BORDURE = {
  portakwa: { n: 16, genres: ["jaune", "bleu", "bois"] },
  tsukimori: { n: 16, genres: ["machiya"] },
  sierra: { n: 16, genres: ["bois", "brique", "jaune"] },
};
export function peuplerCarte(C) {
  const pays = C.id; const noms = NOMS[pays] || NOMS.akwabie;
  const eaux = [...C.mer, ...C.eaux]; const iles = C.villes.flatMap((v) => (v.iles || []).map((i) => i.poly));
  const eau = (x, z) => eaux.some((p) => dansPoly(x, z, p)) && !iles.some((p) => dansPoly(x, z, p));
  const massif = (x, z) => C.reliefs.some((r) => r.type !== "mesa" && dansPoly(x, z, r.poly));
  // les voies : segments des routes et des rues (pour ne pas poser un terrain dessus)
  const voies = [];
  for (const ro of C.routes) { const L = courbe(ro.pts, 12); for (let k = 0; k < L.length - 1; k++) voies.push([L[k][0], L[k][1], L[k + 1][0], L[k + 1][1], ro.l / 2 + 4]); }
  for (const v of C.villes) { for (const q of v.rues) voies.push([q[0], q[1], q[2], q[3], q[4] / 2 + 1]); for (const li of v.lignes || []) for (let k = 0; k < li.length - 1; k++) voies.push([li[k][0], li[k][1], li[k + 1][0], li[k + 1][1], 6]); }
  const surVoie = (x, z) => voies.some((s) => Math.min(s[0], s[2]) - s[4] < x && x < Math.max(s[0], s[2]) + s[4] && Math.min(s[1], s[3]) - s[4] < z && z < Math.max(s[1], s[3]) + s[4] && distSegment(x, z, s[0], s[1], s[2], s[3]) < s[4]);
  const blocs = C.villes.flatMap((v) => v.blocs.filter((b) => b.h > 0 && b.genre !== "parc"));
  const pris = [];                                                             // terrains deja donnes : { cx, cz, w, d }
  const libreTerrain = (cx, cz, w, d) => {
    const pts = []; for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) for (const t of [-0.5, -0.25, 0, 0.25, 0.5]) pts.push([cx + u * w, cz + t * d]);
    if (pts.some(([x, z]) => x < 40 || z < 40 || x > C.taille.x1 - 40 || z > C.taille.z1 - 40 || eau(x, z) || massif(x, z) || surVoie(x, z))) return false;
    const R = { cx, cz, w: w + 8, d: d + 8 };
    if (pris.some((p) => Math.abs(p.cx - cx) < (p.w + w) / 2 + 6 && Math.abs(p.cz - cz) < (p.d + d) / 2 + 6)) return false;
    for (const b of blocs) { const c = b.poly[0]; if (Math.abs(c[0] - cx) > w + 90 || Math.abs(c[1] - cz) > d + 90) continue; if (b.poly.some(([x, z]) => dansRect(x, z, R)) || pts.some(([x, z]) => dansPoly(x, z, b.poly))) return false; }
    for (const m of C.monuments) if (dansRect(m.x, m.z, { cx, cz, w: w + 36, d: d + 36 })) return false;
    for (const a of C.activites) if (dansRect(a.x, a.z, { cx, cz, w: w + 20, d: d + 20 })) return false;
    for (const s of C.secrets) if (dansRect(s.x, s.z, { cx, cz, w: w + 10, d: d + 10 })) return false;
    return true;
  };
  C.lieux = [];
  for (const v of C.villes) {
    const r = graine(v.id.length * 7919 + v.centre.x);
    // 1. les lots de la ville (hors monuments)
    const lots = [];
    for (const b of v.blocs) {
      if (b.h <= 0 || b.genre === "parc") continue;
      for (const l of lotir(b)) {
        if (C.monuments.some((m) => Math.hypot(m.x - l.cx, m.z - l.cz) < 16)) continue;
        lots.push({ ...l, genre: b.genre, h: Math.max(3.5, b.h * (0.65 + 0.7 * r())), lieu: null });
      }
    }
    v.lots = lots;
    // 2. ce qu'il manque, type par type (les monuments de la ville comptent)
    const deja = {}; for (const m of C.monuments) if (m.ville === v.id) { const t = typeDeMonument(m.nom); if (t) deja[t] = (deja[t] || 0) + 1; }
    const capitale = Boolean(v.capitale); const compte = {}; const ordre = Object.keys(REQUIS);
    const prochainNom = (t) => { const k = compte[t] = (compte[t] || 0) + 1; const pool = noms[t]; const decalage = capitale ? 0 : Math.floor((pool?.length || 0) / 2); if (pool?.length) return pool[(decalage + k - 1) % pool.length]; return MODELE[t] ? MODELE[t](v.nom) : `${TYPES[t].nom} de ${v.nom}`; };
    const choisirLot = (t, deja2) => {
      // le lot le plus eloigne de ceux du meme type (les lieux se repartissent dans toute la ville) ; les gros types veulent un grand lot
      let cands = lots.filter((l) => !l.lieu && l.aire > (TYPES[t].grand ? 330 : 120));
      if (!cands.length) cands = lots.filter((l) => !l.lieu);
      if (t === "bijouterie" || t === "casino" || t === "banque" || t === "bourse") cands = cands.filter((l) => Math.hypot(l.cx - v.centre.x, l.cz - v.centre.z) < v.rayon * 0.55) || cands;
      if (!cands.length) return null;
      let best = null; let bd = -1;
      for (const l of cands) { let d = 1e9; for (const q of deja2) d = Math.min(d, Math.hypot(l.cx - q.x, l.cz - q.z)); const central = t === "bijouterie" || t === "casino" || t === "banque" || t === "bourse";
        if (!deja2.length) d = central ? 1e6 - Math.hypot(l.cx - v.centre.x, l.cz - v.centre.z) * (1 + r()) : r() * 1000; else d += r() * 6; if (d > bd) { bd = d; best = l; } }
      return best;
    };
    for (const t of ordre) {
      const besoin = REQUIS[t][capitale ? 1 : 0] - (deja[t] || 0); if (besoin <= 0) continue;
      const poses = [];
      for (let k = 0; k < besoin; k++) {
        const nom = prochainNom(t);
        if (TYPES[t].terrain) {
          const [w, d] = TYPES[t].terrain; let ok = null;
          for (let ray = v.rayon * 0.3; ray < v.rayon * 1.25 && !ok; ray += 14) {
            const n = Math.max(16, Math.floor((ray * 6.28) / 20)); const a0 = r() * 6.28;
            for (let i = 0; i < n && !ok; i++) { const a = a0 + (i / n) * 6.28; const cx = v.centre.x + Math.cos(a) * ray; const cz = v.centre.z + Math.sin(a) * ray; if (libreTerrain(cx, cz, w, d)) ok = { cx, cz }; }
          }
          if (!ok) continue;
          pris.push({ cx: ok.cx, cz: ok.cz, w, d }); const l = { ville: v.id, type: t, nom, emoji: TYPES[t].emoji, x: ok.cx, z: ok.cz, w, d, annexe: true };
          C.lieux.push(l); poses.push(l);
        } else {
          const lot = choisirLot(t, poses); if (!lot) continue;
          const l = { ville: v.id, type: t, nom, emoji: TYPES[t].emoji, x: lot.cx, z: lot.cz, annexe: false }; lot.lieu = l; C.lieux.push(l); poses.push(l);
        }
      }
    }
  }
  // 3. les maisons de bordure (apres tout le reste : le hasard et les ids des lots existants ne changent pas)
  // (integration 14/11) le RACCORD avec l'ancienne ville (placement.js : adapterCarte l'ajoute APRES ce calcul, il n'est donc pas dans `voies`) : une maison de
  // bordure posee dessus fermait la chaussee (banc essai_nage_pays). On l'ecarte seulement ici : les lots deja existants ne bougent pas.
  let raccord = null;
  { let meilleur = null; for (const ro of C.routes) if (ro.classe !== "piste") for (const q of ro.pts) { const dd = Math.hypot(q[0], q[1] - SORTIE_VILLE.z); if (!meilleur || dd < meilleur.d) meilleur = { d: dd, p: q }; }
    if (meilleur) { const za = SORTIE_VILLE.z; const b = meilleur.p; const P = [[0, za], [40, za], [(0 + b[0]) / 2 + 30, (za + b[1]) / 2], [b[0], b[1]]]; raccord = P.slice(0, -1).map((q, i) => [q[0], q[1], P[i + 1][0], P[i + 1][1]]); } }
  const surRaccord = (x, z) => raccord?.some((g) => distSegment(x, z, g[0], g[1], g[2], g[3]) < 34);
  for (const v of C.villes) {
    const M = Object.hasOwn(MAISONS_BORDURE, v.id) ? MAISONS_BORDURE[v.id] : null; if (!M) continue;
    const r = graine(v.id.length * 104729 + Math.round(v.centre.z)); const w = 16; const d = 13; let posees = 0;
    for (let ray = v.rayon * 0.55; ray < v.rayon * 1.5 && posees < M.n; ray += 12) {
      const n = Math.max(24, Math.floor((ray * 6.28) / 30)); const a0 = r() * 6.28;
      for (let i = 0; i < n && posees < M.n; i++) {
        const a = a0 + (i / n) * 6.28; const cx = v.centre.x + Math.cos(a) * ray; const cz = v.centre.z + Math.sin(a) * ray;
        if (!libreTerrain(cx, cz, w, d) || surRaccord(cx, cz)) continue;
        pris.push({ cx, cz, w, d });
        const poly = rect(cx, cz, w, d, a + Math.PI / 2);
        v.lots.push({ poly, cx, cz, aire: w * d, genre: M.genres[posees % M.genres.length], h: 4.5 + 3 * r(), lieu: null }); posees++;
      }
    }
  }
  return attribuerProprietes(C);                                  // chaque lot devient un bien : maison, immeuble, local ou lieu de la ville (proprietes.js)
}
export const lieuxDe = (C, villeId) => C.lieux.filter((l) => l.ville === villeId);
export const comptageLieux = (C, villeId) => { const c = {}; for (const m of C.monuments) if (m.ville === villeId) { const t = typeDeMonument(m.nom); if (t) c[t] = (c[t] || 0) + 1; } for (const l of lieuxDe(C, villeId)) c[l.type] = (c[l.type] || 0) + 1; return c; };
void distPolygone; void rect; void aireDe;
