// Le « degager » de la carte du pays (A4) : le point libre hors de l'eau le plus proche d'un point (x, z) du monde. Donnees pures (le navigateur y branche
// col.libre / col.dansLEau, le banc y met de faux obstacles). On cherche en spirale jusqu'a 60 m (pas fin), puis jusqu'a 400 m (pas de 10 m) : une porte
// de lieu dans un mur, un joueur pose dans l'eau ou dans un meuble, retombent sur le bord le plus proche. Si RIEN n'est libre aussi loin, on rend
// `secours` (le point de depart du pays, dans la carte), JAMAIS le depart de l'ancienne ville : c'etait « on me ramene toujours a l'ancienne ville ».
export function degagerPays(bon, x, z, secours) {
  if (bon(x, z)) return { x, z };
  const tour = (r) => { for (let a = 0; a < 16; a++) { const px = x + Math.cos((a * Math.PI) / 8) * r; const pz = z + Math.sin((a * Math.PI) / 8) * r; if (bon(px, pz)) return { x: px, z: pz }; } return null; };
  for (let r = 0.5; r <= 60; r += r < 6 ? 0.5 : 2) { const p = tour(r); if (p) return p; }
  for (let r = 70; r <= 400; r += 10) { const p = tour(r); if (p) return p; }
  return secours ? { x: secours.x, z: secours.z } : null;
}
