// L'espace Baddies : un pavillon reserve aux filles de Libertia, a l'ouest de la cour (en miroir du pavillon
// du Fondateur). On y entre apres une demande acceptee par l'admin (voir functions/api/villa/baddies.js).
// Partage par le serveur (la porte, la discussion d'espace) et par le client (murs, meubles, places).

export const PAVILLON = { x0: -46.5, x1: -38.5, z0: 24, z1: 33 };
export const PORTE = { id: "baddies", x: -38.5, z: 28.5, largeur: 1.8, axe: "x" };
export const SORTIE = { x: -36.6, z: 28.5 };
export const ZONE = { ...PAVILLON, sortie: SORTIE };
export const NOM = "Espace Baddies";

// les canapes (x, z, rot, largeur) et les places pour s'y asseoir
const CANAPES = [
  { x: -42.5, z: 31.8, rot: Math.PI, largeur: 3.0 },
  { x: -45.6, z: 28.4, rot: Math.PI / 2, largeur: 2.4 },
];

// Ajoute le pavillon au plan de la villa (murs, porte, piece, places, meubles) avant la construction du monde.
export function amenagerPlan(plan) {
  if (plan.pieces.some((p) => p.id === "baddies")) return plan;
  const { x0, x1, z0, z1 } = PAVILLON;
  const e = 0.15;
  plan.murs.push(
    { x0: x0 - e, x1: x1 + e, z0: z0 - e, z1: z0 + e },
    { x0: x0 - e, x1: x1 + e, z0: z1 - e, z1: z1 + e },
    { x0: x0 - e, x1: x0 + e, z0, z1 },
    { x0: x1 - e, x1: x1 + e, z0, z1: PORTE.z - PORTE.largeur / 2 },
    { x0: x1 - e, x1: x1 + e, z0: PORTE.z + PORTE.largeur / 2, z1 },
  );
  plan.portes = [...(plan.portes || []), { ...PORTE }];
  plan.pieces.push({ id: "baddies", nom: `${NOM} 💅`, sol: "rose", mur: "rose", section: null, ...PAVILLON, couleur: "#FF5FB4" });
  for (const c of CANAPES) {
    plan.objets.push({ type: "canape_baddies", ...c });
    plan.obstacles.push({ forme: "rect", x: c.x, z: c.z, rot: c.rot, l: c.largeur + 0.2, p: 1.0 });
    // trois places par canape, face a la piece
    const n = c.largeur > 2.6 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const d = (k - (n - 1) / 2) * 1.0;
      plan.places.push({ x: c.x + Math.cos(c.rot) * d + Math.sin(c.rot) * 0.1, z: c.z - Math.sin(c.rot) * d + Math.cos(c.rot) * 0.1, rot: c.rot, type: "assis", y: 0 });
    }
  }
  plan.obstacles.push(
    { forme: "cercle", x: -42.5, z: 29.6, r: 0.55 },                         // la table ronde
    { forme: "rect", x: -40.6, z: 24.45, rot: 0, l: 2.0, p: 0.5 },           // la coiffeuse et son miroir
    { forme: "cercle", x: -45.9, z: 24.6, r: 0.4 },                          // plantes
    { forme: "cercle", x: -39.1, z: 32.4, r: 0.4 },
  );
  plan.objets.push({ type: "enseigne_baddies", x: PORTE.x + 0.2, z: PORTE.z - 2.55, rot: Math.PI / 2, largeur: 2.8, y: 1.45 });
  return plan;
}
