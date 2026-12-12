// L'immobilier et les entrepreneurs (partage serveur / navigateur).
// - Jusqu'a 3 maisons par joueur (MAX_MAISONS). Une parcelle s'achete (a la ville, donc a PYO), se revend (a la ville ou a un joueur), se loue.
// - Les hotels et residences de PYO : une nuit donne une chambre ou l'on dort, se lave et mange (service en chambre).
// - Les types d'entrepreneur : chacun donne un petit avantage (voir AVANTAGES) ; on en change quand on veut (plus de limite par jour).

import { maisonPrete } from "./maisons_pretes.js";

// le prix d'une parcelle selon son quartier (sans maison : la maison se construit ou s'achete toute prete)
export const PRIX_QUARTIER = {
  lotissement: 120000, palmiers: 150000, flamboyants: 170000, manguiers: 140000, "esatic-nord": 160000, "cite-verte": 130000,
};
// les quartiers neufs des 4 autres villes (Sanbara, Fjordhavn, Ryuzan, Sierra) : le MEME prix que le lotissement de Solera (plans/fabrique.js)
for (const q of ["oasis", "hameau", "terrasses", "mesa"]) PRIX_QUARTIER[q] = PRIX_QUARTIER.lotissement;
export const PRIX_PARCELLE_DEFAUT = 150000;
export const prixParcelle = (p) => (p ? PRIX_QUARTIER[p.quartier] ?? PRIX_PARCELLE_DEFAUT : 0);
export const MAX_MAISONS = 3;                     // au plus 3 maisons (parcelles) par joueur
export const REVENTE_VILLE = 0.6;                 // la ville rachete 60 % de la valeur (parcelle + maison toute prete) ; les blocs reviennent au stock
// la valeur d'un bien : sa parcelle + la maison toute prete achetee dessus (une maison construite bloc par bloc ne vaut que sa parcelle)
export const valeurBien = (parcelle, achetee) => prixParcelle(parcelle) + (maisonPrete(achetee)?.prix || 0);
export const VENTE_MIN = 0.5;                     // entre joueurs : de 50 % a 500 % du prix de la parcelle
export const VENTE_MAX = 5;
export const LOYER_MIN = 1000;                    // par jour (24 h de jeu reel)
export const LOYER_MAX = 100000;
export const JOUR_MS = 24 * 3600_000;

// les hotels et residences de PYO (proprietaire de tous les lieux non crees par des joueurs)
export const HOTELS = {
  // x0..z1 : le batiment (coordonnees LOCALES de la ville) ; entree : devant la porte (le repere du telephone)
  gare: { nom: "Hôtel de la Gare", emoji: "🏨", lieu: "gare", nuit: 8000, repas: 2500, etoiles: 2, x0: 190, x1: 204, z0: 200, z1: 209, entree: { x: 187.5, z: 205 } },
  lagune: { nom: "Résidence Lagune (marina)", emoji: "🛎️", lieu: "marina", nuit: 25000, repas: 6000, etoiles: 4, x0: 161, x1: 183, z0: 453, z1: 473, entree: { x: 172, z: 451.5 } },
  president: { nom: "Résidence du Président (Laté)", emoji: "👑", lieu: "late", nuit: 90000, repas: 15000, etoiles: 5, x0: 174, x1: 200, z0: 392, z1: 418, entree: { x: 202.5, z: 405 } },
};
// ce que rend chaque service a l'hotel (en points de besoins, comme les meubles d'une maison)
export const SERVICES_HOTEL = {
  dormir: { nom: "Dormir", emoji: "🛏️", effets: { energie: 60 } },
  doucher: { nom: "Se laver", emoji: "🚿", effets: { hygiene: 60 } },
  manger: { nom: "Service en chambre", emoji: "🍽️", effets: { faim: 55, loisirs: 6 } },
};
export const PORTEE_HOTEL = 6;                    // metres autour du batiment de l hotel

// ---------------------------------------------------------------- les entrepreneurs
export const TYPES_ENTREPRENEUR = {
  fondateur: { nom: "Fondateur", emoji: "🚀", texte: "Crée ses entreprises : −10 % sur le capital de départ et les développements." },
  repreneur: { nom: "Repreneur", emoji: "🔁", texte: "Rachète des entreprises et des maisons : −10 % sur les rachats." },
  investisseur: { nom: "Investisseur", emoji: "💼", texte: "Investit chez les autres : +10 % sur sa part des bénéfices." },
  gestionnaire: { nom: "Gestionnaire", emoji: "📊", texte: "Fait tourner ses affaires : +10 % de revenu horaire." },
  bailleur: { nom: "Bailleur", emoji: "🏘️", texte: "Vit de l’immobilier : +10 % sur les loyers reçus." },
};
export const AVANTAGE = 0.1;
export const RACHAT_MIN = 0.8;                    // un rachat d'entreprise : au moins 80 % de sa valeur
export const RACHAT_MAX = 5;
export const INVEST_MIN = 5;                      // parts proposees par un investisseur (le proprietaire garde 51 %)
export const INVEST_MAX = 49;
export const OFFRE_MS = 5 * 60_000;               // une offre (rachat, investissement) expire au bout de 5 minutes
