// La carte continue du PAYS autour de l'ancienne ville : la campagne, les routes, le relief, la nature, l'autre ville (son decor), les circuits et
// les secrets, posee dans le MEME repere que la ville (lib/jeux/cartes/placement.js). La ville garde son plan, ses lieux, ses batiments et ses
// activites tels quels ; ses collisions, sa hauteur de sol et son eau deviennent celles de la carte des qu'on sort de ses limites.
// Les regles du moteur graphique s'appliquent (CLAUDE.md) : tout passe par scene.add et matiere()/lumineux() (monde-pays.js). Aucun bot :
// ni passants, ni voitures de circulation, ni troupeaux.
import { BoxGeometry, Box3, Mesh, Sphere } from "three";
import { matiere } from "./graphisme.js";
import { Collisions } from "./collisions.js";
import { construireMondePays } from "./monde-pays.js";
import { adapterCarte, DECALAGE, OX_VILLE, OZ_VILLE, porteLocale, SORTIE_VILLE, TROU, versCarte, ZONE_PAYS } from "../lib/jeux/cartes/placement.js";
import { dansVilleSeule, eauNavigable, versLocal, ZONE, ZONE_JEU } from "../lib/jeux/ville.js";
import { degagerPays } from "../lib/jeux/cartes/degager.js";
import { cheminPays } from "./chemin-pays.js";
import { REGIONS, versRegion } from "../lib/jeux/cartes/regions.js";
import { PONTONS, distPonton, longueur, monde as pontonMonde, point as pointPonton, poste as postePonton, repere as reperePonton, surPonton } from "../lib/jeux/cartes/pontons.js";
import { dessinerPonton, GABARIT } from "./pontons-pays.js";
const GABARIT_LARG = GABARIT.larg;

const chargeurs = {
  akwabie: () => import("../lib/jeux/cartes/akwabie.js"), norvalie: () => import("../lib/jeux/cartes/norvalie.js"),
  kazehon: () => import("../lib/jeux/cartes/kazehon.js"), mesaria: () => import("../lib/jeux/cartes/mesaria.js"),
};
const dansTrou = (x, z) => x > TROU.x0 && x < TROU.x1 && z > TROU.z0 && z < TROU.z1;

// Construit la carte du pays et branche les collisions de la ville dessus. `ville` : ce que rend construireVille (ville.js).
export async function construirePays(moteur, idPays, ville) {
  if (!Object.hasOwn(chargeurs, idPays)) return null;
  const C = adapterCarte((await chargeurs[idPays]()).carte());
  const monde = construireMondePays(moteur, C, { decalage: DECALAGE, houleVille: true });          // (aucun trou : la carte est entiere, l ancienne ville est a l ouest)
  const col = ville.collisions;
  // ce que la ville savait deja faire (dans ses limites) : on le garde, et au-dela c'est la carte
  const vieux = { libre: col.libre.bind(col), hauteur: col.hauteur.bind(col), dansLEau: col.dansLEau.bind(col), normale: col.normale.bind(col) };
  // La CHAUSSEE : l'ancienne ville est a l'ouest de la carte, sur l'ocean ; de la sortie de son boulevard, une chaussee droite (16 m) traverse la mer
  // jusqu'a la premiere terre de la carte (la capitale neuve). En dehors d'elle, c'est la mer : on n'y marche pas.
  const ZC = SORTIE_VILLE.z + DECALAGE.z;                                   // le milieu de la chaussee (z du monde)
  let finCarte = 0;                                                         // ou elle s'arrete, en x de la CARTE (la premiere terre ferme ou un pont)
  for (let x = 0; x < 1400; x += 4) { if (monde.hauteur(x, SORTIE_VILLE.z) > 0.4) { finCarte = x; break; } finCarte = x; }
  const X0C = ZONE.x1 - 1; const X1C = DECALAGE.x + finCarte + 3;           // (x du monde)
  const YC = 0.22;
  const surChaussee = (x, z) => x > X0C && x < X1C && Math.abs(z - ZC) < 7.6;
  // la RAMPE : la chaussee est a 0,22 m, le pont du raccord (route de la carte) commence 2 m plus haut ; sans rampe, la voiture butait sur une marche
  // de 2 m (coupure entre les deux villes). Les 40 derniers metres montent en pente douce jusqu'au pont.
  const RAMPE = 40; const YFIN = Math.max(YC, monde.sol(X1C - DECALAGE.x, SORTIE_VILLE.z).y);
  const yChaussee = (x) => (x <= X1C - RAMPE ? YC : YC + (YFIN - YC) * Math.min(1, (x - (X1C - RAMPE)) / RAMPE));
  // ni dans la ville, ni sur la terre ferme de la carte : la mer et la chaussee. (C2 : sur la carte elle-meme, seul le couloir de la chaussee reste « entre-deux » ;
// ailleurs la carte decide : la cote ouest d'un pays dont la premiere terre est loin (Mesaria) n'est plus un mur de plus de 190 m.)
const dansEntre = (x, z) => x >= ZONE.x1 && x < X1C && !dansVilleSeule(x, z) && (x < DECALAGE.x + 2 || Math.abs(z - ZC) < 60);
  // (deux morceaux : le plat, puis la rampe inclinee jusqu'au pont)
  const morceaux = [[X0C, X1C - RAMPE, YC, YC], [X1C - RAMPE, X1C, YC, YFIN]];
  for (const [xa, xb, ya, yb] of morceaux) {
    const L = Math.hypot(xb - xa, yb - ya); const pente = Math.atan2(yb - ya, xb - xa); const xm = (xa + xb) / 2 - DECALAGE.x; const ym = (ya + yb) / 2;
    const deck = new Mesh(new BoxGeometry(L, 0.5, 15.2), matiere(moteur, { color: "#3B3C40", roughness: 0.92 })); deck.position.set(xm, ym - 0.25, ZC - DECALAGE.z); deck.rotation.z = pente; deck.userData.sansOmbre = true; deck.name = "chaussee-ville"; deck.userData.sansElagage = true; monde.racine.add(deck);
    for (const sg of [-1, 1]) { const b = new Mesh(new BoxGeometry(L, 0.9, 0.5), matiere(moteur, { color: "#8A8D93", roughness: 0.9 })); b.position.set(xm, ym + 0.2, deck.position.z + sg * 7.5); b.rotation.z = pente; b.userData.sansOmbre = true; b.userData.sansElagage = true; monde.racine.add(b); }
  }
  // C3 : le PONTON de mise a l'eau de la capitale neuve (lib/jeux/cartes/pontons.js) : un tablier de bois qui part de la plage et s'avance dans la mer
  const pCarte = Object.hasOwn(PONTONS, idPays) ? PONTONS[idPays] : null;
  const pon = pCarte ? pontonMonde(pCarte) : null;                          // (en coordonnees du monde)
  if (pCarte) dessinerPonton(moteur, monde, pCarte, idPays);
  const surTablier = (x, z) => Boolean(pon) && surPonton(pon, x, z);
  const libreCarte = (x, z, r, y) => {
    const m = versCarte(x, z);
    if (surTablier(x, z)) { /* le tablier : libre (la mer dessous ne compte pas) */ }
    // (C3 : l'entre-deux est de la MER : on y nage et on y navigue ; seule la chaussee y est de la terre, et sa bordure reste fermee)
    else if (dansEntre(x, z)) { if (surChaussee(x, z) ? false : x > X0C - 2 && x < X1C + 2 && Math.abs(z - ZC) < 10.2) return false; /* (la bordure de la chaussee reste fermee : pas de chute de 1 m) ; ailleurs, la mer : libre */ }
    else if (dansTrou(m.x, m.z) || !monde.libre(m.x, m.z, r, y)) return false;
    for (const d of col.dynamiques) if (!(d.h !== undefined && y > d.h) && Collisions.touche(d, x, z, r)) return false;       // voitures garees, vehicules des autres
    return true;
  };
  col.libre = (x, z, r = 0.3, y = 0) => (dansVilleSeule(x, z) ? vieux.libre(x, z, r, y) : libreCarte(x, z, r, y));
  col.hauteur = (x, z) => { if (dansVilleSeule(x, z)) return vieux.hauteur(x, z); if (surTablier(x, z)) return pon.y; if (dansEntre(x, z)) return surChaussee(x, z) ? yChaussee(x) : -3; const m = versCarte(x, z); return monde.sol(m.x, m.z).y; };
  // C2 : sur la carte on nage comme dans l'ancienne ville (mode « nage » de controles.js) : l'eau a plus de 30 cm de fond (monde.dansLEau), jamais la glace ni un pont
  col.dansLEau = (x, z) => { if (dansVilleSeule(x, z)) return vieux.dansLEau(x, z); if (surTablier(x, z)) return false; if (dansEntre(x, z)) return !surChaussee(x, z); const m = versCarte(x, z); return monde.dansLEau(m.x, m.z); };
  // l'eau interdite aux vehicules (vieville.js les arrete a la rive) : tout ce qui est mouille sur la carte
  col.eauVehicule = (x, z) => { if (dansVilleSeule(x, z) || surTablier(x, z)) return false; if (dansEntre(x, z)) return !surChaussee(x, z); const m = versCarte(x, z); return monde.eauVehicule(m.x, m.z); };
  // controles.js flotte sur « col.eaux » : la surface suit la meme nappe et la meme houle que la mer de l'ancienne ville (bateaux.js houle)
  col.eaux.push({ x0: ZONE.x1 - 4, x1: ZONE_PAYS.x1 + 5, z0: ZONE_PAYS.z0 - 5, z1: ZONE_PAYS.z1 + 5 });
  // C3 : l'EAU DES BATEAUX (jet-ski, vedette, voilier, yacht...) : la mer de l'ancienne ville (lib/jeux/ville.js eauNavigable), l'entre-deux (la mer entre les deux
  // villes, sauf la chaussee) et la mer et les lacs de la carte du pays, jusqu'au bord de la carte. Rien d'autre : pas la plage (fond de moins de 1,2 m), pas la glace,
  // pas le dessous d'un pont, pas le ponton. r : rayon du bateau (on s'echoue, ou l'on heurte la rive, des que sa coque y touche).
  const fondBateau = (x, z) => { const m = versCarte(x, z); return monde.dansLEau(m.x, m.z); };
  col.eauBateau = (x, z, r = 1.2) => {
    if (x < ZONE.x1 - 2) { const l = versLocal(x, z); return eauNavigable(l.x, l.z); }       // (l'ancienne ville : comme avant)
    if (z < ZONE_JEU.z0 + 4 || z > ZONE_JEU.z1 - 4 || x > ZONE_PAYS.x1 - 8) return false;
    if (x > X0C - r && x < X1C + r && Math.abs(z - ZC) < 8.4 + r * 0.7) return false;       // la chaussee (et son bord)
    if (pon && distPonton(pon, x, z) < r * 0.7 + 0.8) return false;                          // le ponton : le bateau accoste (on le heurte)
    if (x < DECALAGE.x + 2) return true;                                                      // l'entre-deux : la mer
    if (z > ZONE_PAYS.z1 - 4) return false;
    const q = Math.min(r, 6) * 0.7;
    return fondBateau(x, z) && fondBateau(x + q, z) && fondBateau(x - q, z) && fondBateau(x, z + q) && fondBateau(x, z - q);
  };
  // la mise a l'eau : le poste d'amarrage du ponton le plus proche (a moins de `max` m), libre pour un bateau de ce rayon ; null s'il n'y en a pas
  col.poste = (x, z, max = 90, rayon = 2) => {
    if (!pon || distPonton(pon, x, z) > max) return null;
    for (const k of [0, 3, 6, 10]) {
      const p = postePonton(pon, rayon + k * 0.3); const q = pointPonton(pon, longueur(pon) - 4 + k, reperePonton(pon, p.x, p.z).v);
      if (col.eauBateau(q.x, q.z, rayon)) return { x: q.x, z: q.z, rot: p.rot, ponton: pCarte.nom };
    }
    return null;
  };
  // la descente : si le bateau est a cote du ponton, le joueur est pose sur le tablier (sinon null : il est dans l'eau, comme dans l'ancienne ville)
  col.debarquer = (x, z, rayon = 2) => {
    if (!pon || distPonton(pon, x, z) > rayon + 6) return null;
    const q = reperePonton(pon, x, z); const L = longueur(pon);
    const u = Math.max(L - 14, Math.min(L - 1, q.u)); const v = Math.max(-0.9, Math.min(0.9, q.v));
    const p = pointPonton(pon, u, v);
    return { x: p.x, z: p.z, y: pon.y };
  };
  col.ponton = pon;
  // la capitainerie du ponton : la meme boutique de bateaux que la marina de l'ancienne ville (vieville.js : action « marina »)
  if (pon && ville.interactifs) { const q = pointPonton(pon, 2, GABARIT_LARG / 2 + 1.6); ville.interactifs.push({ x: q.x - OX_VILLE, z: q.z - OZ_VILLE, l: 3, h: 1.8, p: 3, libelle: `⚓ ${pCarte.nom} : acheter un bateau, un jet-ski ou un yacht`, action: "marina", portee: 3.2 }); }
  col.normale = (x, z, r = 0.3) => {
    if (dansVilleSeule(x, z)) return vieux.normale(x, z, r);
    let nx = 0; let nz = 0;
    for (let a = 0; a < 12; a++) { const dx = Math.cos((a * Math.PI) / 6); const dz = Math.sin((a * Math.PI) / 6); if (!libreCarte(x + dx * (r + 0.1), z + dz * (r + 0.1), r, 0)) { nx -= dx; nz -= dz; } }
    const n = Math.hypot(nx, nz); return n > 1e-6 ? { x: nx / n, z: nz / n } : null;
  };
  // DEGAGER (teleportation : taxi, convocation, sortie, « Aller a »...) : dans la carte, le point libre hors de l'eau le plus proche, jusqu'a 60 m.
  // Sans cela, une porte de la ville neuve dans un mur renvoyait au depart de l'ANCIENNE ville (plan.depart de la ville) : « transfere a l'ancienne ville ».
  const vieuxDegager = col.degager.bind(col);
  col.degager = (x, z) => {
    if (dansVilleSeule(x, z) || !(x >= ZONE_PAYS.x0 - 5 && x <= ZONE_PAYS.x1 + 5 && z >= ZONE_PAYS.z0 - 5 && z <= ZONE_PAYS.z1 + 5 || dansEntre(x, z))) return vieuxDegager(x, z);
    const bon = (px, pz) => col.libre(px, pz, 0.4) && !col.dansLEau(px, pz);
    // (rien de libre a 400 m : le point de depart du pays, dans la carte ; jamais plan.depart de l'ancienne ville)
    const D = Object.hasOwn(REGIONS, idPays) ? versRegion(idPays, REGIONS[idPays].depart.x, REGIONS[idPays].depart.z) : null;
    return degagerPays(bon, x, z, D) || vieuxDegager(x, z);
  };
  // O1 : « Aller a... » sur la carte (la grille de marche n'existe que dans l'ancienne ville : sans cela le chemin etait null et la marche ne partait pas)
  const vieuxChemin = col.chemin.bind(col);
  const surCarte = (p) => !dansVilleSeule(p.x, p.z) && p.x >= ZONE_PAYS.x0 - 5 && p.x <= ZONE_PAYS.x1 + 5 && p.z >= ZONE_PAYS.z0 - 5 && p.z <= ZONE_PAYS.z1 + 5;
  const ligneCarte = (a, b) => { const d = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.ceil(d / 0.25); for (let k = 1; k <= n; k++) if (!col.libre(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, 0.32)) return false; return true; };
  col.chemin = (de, vers) => (surCarte(de) && surCarte(vers) ? cheminPays({ libre: (x, z, r) => col.libre(x, z, r), eau: (x, z) => col.dansLEau(x, z), ligneLibre: ligneCarte }, de, vers) : vieuxChemin(de, vers));
  col.enPlus.push({ x0: ZONE.x1 - 4, x1: DECALAGE.x + 6, z0: ZONE_PAYS.z0, z1: ZONE_PAYS.z1 });          // l'entre-deux (ville / carte) : toute la hauteur, pour que la frontiere ne s'epaississe pas ; seule la chaussee est praticable (libre)
  col.enPlus.push(ZONE_PAYS);                                         // la carte est « sur la carte » : pas de brume de frontiere ni de retour au centre
  const porte = porteLocale(idPays);
  const cam = { position: { x: 0, z: 0 } };
  // La COUPURE PAR DISTANCE : la carte du pays est faite de centaines de petits morceaux (un groupe par lieu), tous dessines des qu'ils sont dans la
  // vue, meme au-dela de la brume (550 dessins de plus dans la ville : la fluidite d'avant chutait). Toutes les 0,35 s, un groupe dont la sphere
  // englobante est plus loin que la brume (ce qu'on ne voit de toute facon pas) est cache ; seuls les groupes caches ICI sont rendus ensuite.
  // Les grands morceaux (sol, eau, routes, quartiers fusionnes) et les tuiles de decor (qui ont leur propre distance) ne sont jamais touches.
  // La PRAIRIE de l'ancienne ville (un grand plan vert a 0,4 m sous le niveau, sous la mer de la carte) deborde vers l'est sur la carte et cache l'eau
  // de la capitale neuve : on la coupe au bord est de la ville (le sol de la carte prend le relais ; la chaussee est a part).
  let prairieRognee = false; let essaisPrairie = 0;
  const rognerPrairie = () => {
    if (prairieRognee || essaisPrairie++ > 80) return;
    let sc = monde.racine; while (sc.parent) sc = sc.parent;
    sc.updateMatrixWorld(true); const bx = new Box3(); let trouve = 0;
    sc.traverse((o) => {
      if (!o.isMesh || o.geometry?.type !== "PlaneGeometry" || !o.material?.color || o.material.color.getHexString() !== "5d8a43" || o.userData.rogne) return;
      bx.setFromObject(o); const lim = ZONE.x1 + 6;
      if (bx.max.x > lim && bx.min.x < lim) { const f = (lim - bx.min.x) / (bx.max.x - bx.min.x); const centreAvant = (bx.min.x + bx.max.x) / 2; const centreApres = bx.min.x + (lim - bx.min.x) / 2; o.scale.x *= f; o.position.x += centreApres - centreAvant; }
      o.userData.rogne = true; trouve++;
    });
    if (trouve) prairieRognee = true;
  };
  const boite = new Box3(); const sph = new Sphere(); let dernier = -9; let mesure = false;
  const elaguer = (t, camera) => {
    if (t - dernier < 0.35) return; dernier = t;
    rognerPrairie();
    const racine = monde.racine; let sc = racine; while (sc.parent) sc = sc.parent;          // (la scene : sa brume dit jusqu'ou on voit)
    const far = (sc.fog?.far || 700) * 1.08 + 40;
    if (!mesure) { racine.updateMatrixWorld(true); mesure = true; }
    const cx = camera.position.x; const cz = camera.position.z;
    for (const o of racine.children) {
      if (o.userData.sansElagage || o.userData.sansGraphisme || /^tuile-|^faune$/.test(o.name || "")) continue;
      let s = o.userData.elague;
      if (!s) { boite.setFromObject(o); if (boite.isEmpty()) { o.userData.elague = { gros: true }; continue; } boite.getBoundingSphere(sph); s = o.userData.elague = { x: sph.center.x, z: sph.center.z, r: sph.radius, gros: sph.radius > 350, cache: false }; }
      if (s.gros) continue;
      const loin = Math.hypot(cx - s.x, cz - s.z) - s.r > far;
      if (loin && o.visible) { o.visible = false; s.cache = true; } else if (!loin && s.cache) { o.visible = true; s.cache = false; }
    }
  };
  return {
    monde, racine: monde.racine, C,
    // la porte de l'autre ville, en coordonnees du MONDE
    porte: { x: porte.x + 400, z: porte.z - 220, rayon: porte.rayon, ville: C.villes[0] },
    // la surface sous un vehicule (adherence, hauteur) a un point du monde
    // (sur la chaussee et sa rampe : le bitume a sa hauteur ; hors de la carte, monde.sol ne connait que la mer)
    surface: (x, z) => { if (surTablier(x, z)) return { y: pon.y, mu: 0.9, resistance: 0.06 }; if (dansEntre(x, z) && surChaussee(x, z)) return { y: yChaussee(x), mu: 1, resistance: 0.05 }; const m = versCarte(x, z); return monde.sol(m.x, m.z); },
    // (dans la ville, la vegetation et le decor de la carte se dessinent comme vus de 150 m plus a l'ouest : seule la lisiere est garde,
    // la ville garde ses dessins par image d'avant)
    maj(dt, t, camera) {
      cam.position.x = camera.position.x - DECALAGE.x - (dansVilleSeule(camera.position.x, camera.position.z) ? 150 : 0); cam.position.z = camera.position.z - DECALAGE.z; monde.maj(dt, t, cam);
      elaguer(t, camera);
    },
    nuiter: (nuit) => monde.nuiter(nuit),
    visible(v) { monde.racine.visible = v; },
  };
}
