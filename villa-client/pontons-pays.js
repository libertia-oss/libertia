// C3 : le dessin et la recherche des PONTONS de la carte du pays (donnees et geometrie : lib/jeux/cartes/pontons.js). Un ponton de bois part de la plage
// et s'avance dans la mer : on y monte et on en descend (bateau, jet-ski), le bateau y accoste. Tout passe par monde.racine.add (moteur graphique :
// matiere(), ombres, textures nettes) ; la lanterne du bout est un lumineux().
import { BoxGeometry, CylinderGeometry, Group, Mesh } from "three";
import { lumineux, matiere } from "./graphisme.js";
import { GABARIT, longueur, point } from "../lib/jeux/cartes/pontons.js";
export { GABARIT, longueur };

// le ponton de racine p = { x, z, dx, dz, terre } (carte) tient-il sur cette carte ? { ok, raison, ponton: { x, z, dx, dz, y } }
export function evaluerPonton(monde, p) {
  const refus = (raison) => ({ ok: false, raison });
  const h0 = monde.hauteur(p.x, p.z);
  if (monde.surEau(p.x, p.z) || h0 < 0.05 || h0 > 2.2) return refus(`racine : sol ${h0.toFixed(2)} m`);
  const y = Math.max(0.35, Math.round(h0 * 20) / 20);         // (le tablier suit la plage, au plus 30 cm au-dessus du sol de la racine : on monte dessus sans marche)
  const p2 = { ...p, y }; const L = longueur(p);
  // la plage sous le tablier et ses abords : ni batiment, ni arbre (les cotes aussi : on passe a deux de large)
  for (let u = 0; u <= p.terre; u += 1.5) for (const v of [-2.4, 0, 2.4]) {
    const q = point(p2, u, v);
    if (monde.surEau(q.x, q.z)) { if (u < 4) return refus("l'eau est trop pres de la racine"); continue; }
    if (!monde.libre(q.x, q.z, 1.0)) return refus(`plage encombree a ${u} m`);
  }
  // la mer : du fond partout sous le tablier une fois passee la plage, et de la place a cote du bout pour manoeuvrer
  let eau0 = null;
  for (let u = 0; u <= L + 20; u += 1) { const q = point(p2, u, 0); if (monde.surEau(q.x, q.z)) { eau0 = u; break; } }
  if (eau0 === null || eau0 < 6 || eau0 > p.terre + 8) return refus(`la mer est a ${eau0} m de la racine`);
  for (let u = eau0 + 14; u <= L + 4; u += 2) for (const v of [-2.4, 0, 2.4]) { const q = point(p2, u, v); if (!monde.dansLEau(q.x, q.z)) return refus(`pas assez d'eau a ${u} m`); }
  // le poste d'amarrage (a cote du bout, cote droit) et la sortie vers le large : de l'eau profonde sur 40 m ; le reste de la place, a 3 points sur 32 pres
  for (let u = L - 6; u <= L + 40; u += 2) for (const v of [GABARIT.larg / 2 + 1.5, GABARIT.larg / 2 + 5.9, GABARIT.larg / 2 + 10]) { const q = point(p2, u, v); if (!monde.dansLEau(q.x, q.z)) return refus(`pas de place au poste (${u}, ${v})`); }
  let manque = 0;
  for (let u = L - 12; u <= L + 26; u += 4) for (let v = -14; v <= 14; v += 4) { const q = point(p2, u, v); if (!monde.dansLEau(q.x, q.z)) manque++; }
  if (manque > 6) return refus(`pas de place pour manoeuvrer (${manque} points secs)`);
  return { ok: true, ponton: { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, dx: Math.round(p.dx * 1000) / 1000, dz: Math.round(p.dz * 1000) / 1000, terre: p.terre, y } };
}

// dessine le ponton (planches, poteaux, lisses, lanterne) dans la carte `monde` (coordonnees de la carte : monde.racine est decalee comme elle)
export function dessinerPonton(moteur, monde, p, nom) {
  const LONGUEUR = longueur(p); const g = new Group(); g.name = `ponton-${nom}`; g.userData.sansElagage = true;
  g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(p.dx, p.dz);          // +z local = vers le large
  const bois = matiere(moteur, { color: "#8A6A44", roughness: 0.85 });
  const sombre = matiere(moteur, { color: "#4E3B26", roughness: 0.9 });
  const tablier = new Mesh(new BoxGeometry(GABARIT.larg, 0.22, LONGUEUR), bois); tablier.position.set(0, p.y - 0.11, LONGUEUR / 2); g.add(tablier);
  for (let u = 1; u < LONGUEUR; u += 2) { const l = new Mesh(new BoxGeometry(GABARIT.larg + 0.05, 0.03, 0.08), sombre); l.position.set(0, p.y + 0.005, u); g.add(l); }
  for (let u = 3; u < LONGUEUR; u += 5) for (const s of [-1, 1]) {            // les poteaux, jusqu'au fond
    const bas = -2.5;
    const po = new Mesh(new CylinderGeometry(0.16, 0.18, p.y + 0.5 - bas, 8), sombre); po.position.set(s * (GABARIT.larg / 2 - 0.15), (p.y + 0.5 + bas) / 2, u); g.add(po);
  }
  for (const s of [-1, 1]) { const lisse = new Mesh(new BoxGeometry(0.08, 0.08, p.terre + 6), sombre); lisse.position.set(s * (GABARIT.larg / 2 - 0.05), p.y + 0.85, (p.terre + 6) / 2); g.add(lisse); }
  const lanterne = new Mesh(new CylinderGeometry(0.14, 0.14, 0.3, 10), lumineux({ color: "#FFD27A", intensite: 2.2 })); lanterne.position.set(GABARIT.larg / 2 - 0.15, p.y + 1.1, LONGUEUR - 0.2); g.add(lanterne);
  monde.racine.add(g);
  return g;
}
