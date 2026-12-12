// Le magasin d'electronique de Soléra (« Electro Plus ») : des telephones de toutes les marques, des ordinateurs, des
// consoles, des televisions... Les appareils de la maison sont livres chez soi (dans son stock de maison, a poser en mode
// construction). Le telephone achete devient celui du jeu (son cadre, son nom, son systeme). Et le CHARIOT : les courses du
// supermarche se paient en une fois puis partent a la maison (voiture, taxi ou livraison directe).

// Les telephones sont dans lib/jeux/telephones.js (modeles inventes, gammes, capacites) : ils sont reexportes ici.
export { TELEPHONES, telephone, TELEPHONE_DEPART } from "./telephones.js";

// les meubles et appareils de la maison vendus ici (types de lib/jeux/vie.js, MEUBLES) : ils sont livres dans le stock de la maison
export const APPAREILS = [40, 41, 43, 44, 45, 46, 48, 49, 50, 51, 52];

// le chariot : au plus 40 articles ; modes de livraison (frais en francs)
export const CHARIOT_MAX = 40;
export const LIVRAISONS = {
  voiture: { nom: "Dans ma voiture / mon coffre", emoji: "🚗", frais: 0, texte: "Vous emportez le chariot : déposez-le chez vous (voiture, vélo ou à pied), devant votre maison." },
  taxi: { nom: "Par taxi", emoji: "🚕", frais: 1200, texte: "Un taxi apporte les courses dans votre frigo, dans quelques instants." },
  direct: { nom: "Livraison directe à la maison", emoji: "🏠", frais: 2000, texte: "Les courses sont transférées tout de suite dans votre frigo." },
};
export const DELAI_TAXI = 20000;
