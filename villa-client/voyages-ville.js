// Les trois departs de voyage dans la ville (dessin) : l'aerogare du centre (avion), la gare maritime (bateau) et le peage de la route
// des villes (voiture). Boites fusionnees par materiau (leger pour un telephone), comme aeroport.js. Coordonnees LOCALES.
// Appele par mer.js (construireMer) ; la logique est dans voyages-ui.js (ecrans) et villa-serveur/ville-voyages.js (regles).
import * as Y from "../lib/jeux/voyages.js";

export function construireVoyages(ctx) {
  const { B, hex, murs, interactifs, pieces, ajouterEnseigne } = ctx;
  const box = (cle, x0, x1, y0, y1, z0, z1, couleur, decor = true) => B.boite(cle, x0, x1, y0, y1, z0, z1, { couleur: hex(couleur), decor });
  const plein = (r, h, couleur, cle = "uni") => { B.boite(cle, r.x0, r.x1, 0, h, r.z0, r.z1, { couleur: hex(couleur) }); murs.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 }); };

  // ---- l'aerogare : un volume vitre tourne vers la ville (a l'est), un auvent, un comptoir, un empennage d'avion sur le toit
  // (tout est place par rapport au rectangle de lib/jeux/voyages.js : l'aerogare a change d'ilot le 31/10)
  const G = Y.AEROGARE;
  const T = { x0: G.x0 + 3, x1: G.x1 - 11, z0: G.z0 + 6, z1: G.z1 - 6 };
  plein(T, 9, "#E5E7EB");
  box("verre", T.x1, T.x1 + 0.15, 1, 7.5, T.z0 + 2, T.z1 - 2, "#9CC3D8");
  box("uni", T.x1 - 1, G.x1 - 3, 4.4, 4.9, T.z0, T.z1, "#334155");                           // l'auvent
  for (const z of [T.z0 + 1, T.z1 - 1]) box("uni", G.x1 - 3.6, G.x1 - 3.2, 0, 4.4, z, z + 0.4, "#475569");
  box("uni", T.x1 - 4.5, T.x1 - 3, 9, 14, (T.z0 + T.z1) / 2 - 0.3, (T.z0 + T.z1) / 2 + 0.3, "#F8FAFC");   // la derive
  box("uni", T.x1 - 4.5, T.x1 - 3, 12.4, 14, (T.z0 + T.z1) / 2 - 0.35, (T.z0 + T.z1) / 2 + 0.35, "#0EA5E9");
  const c = G.comptoir;
  box("uni", c.x - 0.7, c.x + 0.7, 0, 1.1, c.z - 2.5, c.z + 2.5, "#0EA5E9", false);
  murs.push({ x0: c.x - 0.7, x1: c.x + 0.7, z0: c.z - 2.5, z1: c.z + 2.5 });
  ajouterEnseigne("✈️ AÉROGARE · VOLS", "#0F3460", "#7DD3FC", T.x1 + 0.3, 8, (T.z0 + T.z1) / 2, Math.PI / 2, 18, 1.8, { neon: true });
  interactifs.push({ x: c.x + 1.6, z: c.z, l: 3, h: 1.8, p: 3, libelle: "🎫 Aérogare du centre : vols vers les autres villes", action: "aerogare", portee: 4 });
  pieces.push({ ...G, couleur: "#38BDF8" });

  // ---- le guichet du train : devant la gare routiere (les trains relient les villes d'un meme pays)
  const gt = Y.GARE_TRAIN.entree;
  box("uni", gt.x - 1.2, gt.x + 1.2, 0, 1.1, gt.z + 2.4, gt.z + 3.6, "#1D4ED8", false);
  murs.push({ x0: gt.x - 1.2, x1: gt.x + 1.2, z0: gt.z + 2.4, z1: gt.z + 3.6 });
  ajouterEnseigne("🚆 TRAINS · VILLES DU PAYS", "#1E3A8A", "#BFDBFE", gt.x, 3.4, gt.z + 3.7, 0, 9, 1.4, { neon: true });
  interactifs.push({ x: gt.x, z: gt.z + 1.8, l: 3, h: 1.8, p: 3, libelle: "🚆 Gare : trains vers les autres villes du pays", action: "train", portee: 4 });

  // ---- la gare maritime : une halle ouverte (auvent, guichet) cote avenue, le terminal derriere, un quai peint cote lagune
  const M = Y.GARE_MARITIME;
  const halle = { x0: M.x0 + 3, x1: M.x1 - 3, z0: M.z0 + 4, z1: M.z0 + 15 };
  box("uni", halle.x0, halle.x1, 4.6, 5.1, halle.z0, halle.z1, "#1E3A5F");
  for (const [x, z] of [[halle.x0, halle.z0], [halle.x1 - 0.4, halle.z0], [halle.x0, halle.z1 - 0.4], [halle.x1 - 0.4, halle.z1 - 0.4]]) box("uni", x, x + 0.4, 0, 4.6, z, z + 0.4, "#475569");
  const g = M.comptoir;
  box("uni", g.x - 3.5, g.x + 3.5, 0, 1.1, g.z - 0.5, g.z + 0.5, "#0EA5E9", false);
  murs.push({ x0: g.x - 3.5, x1: g.x + 3.5, z0: g.z - 0.5, z1: g.z + 0.5 });
  const Tm = { x0: M.x0 + 6, x1: M.x1 - 3, z0: M.z0 + 18, z1: M.z1 - 4 };
  plein(Tm, 7, "#DBEAFE");
  box("verre", Tm.x0 + 2, Tm.x1 - 2, 1, 5.5, Tm.z0 - 0.15, Tm.z0, "#9CC3D8");
  ajouterEnseigne("🚢 GARE MARITIME", "#0C4A6E", "#BAE6FD", (Tm.x0 + Tm.x1) / 2, 6, Tm.z0 - 0.3, Math.PI, 16, 1.8, { neon: true });
  box("uni", M.x0 + 0.5, M.x0 + 2.5, 0.12, 0.14, halle.z1 + 1, M.z1 - 1, "#38BDF8");                    // le quai peint (une bande bleue cote lagune)
  for (let z = halle.z1 + 2; z < M.z1 - 2; z += 6) box("uni", M.x0 + 0.5, M.x0 + 2.5, 0.14, 0.16, z, z + 0.5, "#F8FAFC");
  for (const z of [halle.z1 + 3, (halle.z1 + M.z1) / 2, M.z1 - 3]) box("uni", M.x0 + 1.2, M.x0 + 1.8, 0.12, 0.9, z - 0.3, z + 0.3, "#FACC15");   // les bittes d'amarrage
  interactifs.push({ x: g.x, z: g.z - 1.4, l: 7, h: 1.8, p: 3, libelle: "🚢 Gare maritime : billets de bateau vers les autres villes", action: "maritime", portee: 4 });
  pieces.push({ ...M, couleur: "#0EA5E9" });

  // ---- le peage : un portique au-dessus du boulevard, une cabine au milieu, des barrieres levees, des plots
  const P = Y.PEAGE;
  const px = P.point.x;
  box("uni", px - 1.4, px + 1.4, 5.2, 6.4, 179.5, 200.5, "#1F2937");                        // le portique
  for (const z of [179.5, 200]) box("uni", px - 0.5, px + 0.5, 0, 5.2, z, z + 0.5, "#475569");
  ajouterEnseigne("🛣️ PÉAGE · ROUTE DES VILLES", "#7C2D12", "#FDBA74", px - 1.45, 5.8, 190, -Math.PI / 2, 14, 1.0, { neon: true });
  const cab = { x0: px - 2.2, x1: px + 2.2, z0: 188.4, z1: 191.6 };
  plein(cab, 2.7, "#F59E0B");
  box("verre", cab.x0 - 0.1, cab.x0, 1.2, 2.3, cab.z0 + 0.3, cab.z1 - 0.3, "#9CC3D8");
  box("uni", cab.x0 - 0.3, cab.x1 + 0.3, 2.7, 3, cab.z0 - 0.3, cab.z1 + 0.3, "#334155");
  for (const z of [186.2, 193.8]) {                                                        // un bras de barriere releve par voie (rouge et blanc)
    box("uni", px - 2.9, px - 2.3, 0, 0.9, z - 0.3, z + 0.3, "#475569");
    for (let k = 0; k < 5; k++) box("uni", px - 2.7, px - 2.5, 0.9 + k * 0.5, 1.4 + k * 0.5, z - 0.1, z + 0.1, k % 2 ? "#F8FAFC" : "#DC2626");
  }
  for (const z of [185, 195]) box("uni", px - 5, px + 5, 0.13, 0.14, z - 0.1, z + 0.1, "#F8FAFC");   // les lignes de voie
  const cx = px - 5;
  interactifs.push({ x: cx, z: 190, l: 6, h: 1.8, p: 3, libelle: "🛣️ Péage : prendre la route des villes avec sa voiture", action: "peage", portee: 6 });
  pieces.push({ ...P, couleur: "#F97316" });
}
