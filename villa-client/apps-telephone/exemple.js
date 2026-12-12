// Exemple d'appli du telephone (jamais affichee : aucun emplacement ne s'appelle « exemple »). Pour remplacer l'appli d'un
// emplacement (aujourd'hui : « bourse »), creer villa-client/apps-telephone/<id>.js qui exporte `app` :
//   ouvrir(os, corps, vue) : dessine dans `corps` (un <div> dans l'ecran du telephone) et peut rendre une fonction de nettoyage ;
//   os.m = le moteur du jeu, os.pousserVue(titre, element) = une sous-vue avec bouton retour, os.surVie = fonction rappelee
//   quand l'argent ou la vie du joueur change (a remettre a null au nettoyage).
// Voir docs/TELEPHONE.md. Les anciens panneaux (ui.ouvrirPanneau) marchent aussi : ils s'affichent dans l'ecran.
import { h } from "../interface.js";

export const app = {
  nom: "Exemple",
  ouvrir(os, corps) {
    const dessiner = () => corps.replaceChildren(h("h3", { texte: "Exemple" }), h("p", { texte: `Solde : ${os.m.vieVille?.vie?.argent ?? 0} F` }));
    os.surVie = dessiner;
    dessiner();
    return () => { if (os.surVie === dessiner) os.surVie = null; };
  },
};
