// OU RAMENER un joueur qui quitte une epreuve / une activite jouee dans l'ancienne ville (A4). Donnees pures, partagees par le navigateur et le banc.
// Une epreuve dont le decor n'existe que dans l'ancienne ville (la natation joue dans SA piscine) y emmene le joueur ; s'il etait parti de la ville
// neuve du pays, il doit y revenir (devant la porte d'ou il est parti), pas rester au bord du bassin de l'ancienne ville.
import { regionDe } from "./regions.js";

// le point a garder avant le depart : { x, z } si le joueur est dans la carte du pays `pays`, sinon null (l'ancienne ville a son propre point de sortie)
export function origineVilleNeuve(pays, x, z) {
  return pays && Number.isFinite(x) && Number.isFinite(z) && regionDe(x, z, pays) ? { x, z } : null;
}
// le point ou poser le joueur a la fin : son origine dans la ville neuve, sinon le point habituel de l'ancienne ville
export const pointDeRetour = (origine, parDefaut) => (origine && Number.isFinite(origine.x) && Number.isFinite(origine.z) ? { x: origine.x, z: origine.z } : parDefaut);
