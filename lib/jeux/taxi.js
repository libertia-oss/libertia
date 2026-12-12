// Les taxis : UN seul calcul du prix, partage par le serveur (qui debite) et le navigateur (qui n'affiche que ce que le serveur annonce).
import { surAeroport } from "./aeroport.js";

export const PRIX_PAYS = 2500;                    // la course a prix fixe vers la ville neuve du pays
export const PRIX_MINI = 300;
export const prixCourse = (distance) => Math.max(PRIX_MINI, Math.round((distance * 4) / 50) * 50);   // 4 F le metre, arrondi a 50 F
// La « mer » du plan commence au sud de la ville, mais l'aeroport y est bati sur la terre : on y prend le taxi.
export const surLaMer = (pv, lx, lz) => pv.enMer(lx, lz) && !surAeroport(lx, lz);
// Duree pendant laquelle un devis (prix montre a l'ouverture du panneau) reste valable, et distance au-dela de laquelle on recalcule
export const DEVIS_DUREE = 3 * 60_000;
export const DEVIS_PORTEE = 40;
