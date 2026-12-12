// Le repere du joueur sur le radar et sur la carte du telephone : UNE seule maniere de passer du monde a l'ecran, sans etat.
// Tout est en coordonnees LOCALES de la ville (monde - (OX, OZ)) : la carte du pays y est posee (ANCRE, DECALAGE : lib/jeux/cartes/placement.js),
// donc passer de l'ancienne ville a la ville neuve (route, chaussee, taxi) ne change ni de repere ni de decalage. Banc : outils/essai_repere_carte.mjs.
import { versLocal } from "../lib/jeux/ville.js";

export const RADAR = { R: 150, rayonM: 80 };            // canevas 300 px, 80 m visibles autour du joueur
RADAR.s = RADAR.R / RADAR.rayonM;                       // px par metre

// la position locale du joueur (pos = c.pos du monde)
export const positionLocale = (pos) => versLocal(pos.x, pos.z);

// radar : le fond tourne de (cap + PI) autour du joueur (cap = direction de la camera, `lacet + PI`) ; un point local -> pixel du canevas
export function versRadar(lx, lz, pos, cap, R = RADAR.R, s = RADAR.s) {
  const dx = (lx - pos.x) * s;
  const dz = (lz - pos.z) * s;
  const c = Math.cos(cap + Math.PI);
  const sn = Math.sin(cap + Math.PI);
  return [R + dx * c - dz * sn, R + dx * sn + dz * c];
}

// carte du telephone : un point local -> pixel (la vue est centree sur vue.x, vue.z a l'echelle s)
export const versTel = (lx, lz, vue, W, H, s = vue.s) => [W / 2 + (lx - vue.x) * s, H / 2 + (lz - vue.z) * s];
// l'angle de la pointe du joueur sur la carte du telephone (le sud en bas : pointe vers (sin rot, cos rot))
export const capTel = (rot) => Math.PI - rot;

// la vue qui suit le joueur : glisse doucement a pied, mais COLLE au joueur apres un saut (taxi, chaussee, retour) ou si l'ecart depasse l'ecran
export function suivreVue(vue, p, ecran = 400) {
  const d = Math.hypot(p.x - vue.x, p.z - vue.z);
  if (d * vue.s > ecran) { vue.x = p.x; vue.z = p.z; return true; }
  vue.x += (p.x - vue.x) * 0.2; vue.z += (p.z - vue.z) * 0.2;
  return false;
}
