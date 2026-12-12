// La ville : le plan par defaut. Le contenu est dans lib/jeux/plans/v1.js (plan historique, gele) ; ce fichier le reexporte avec
// EXACTEMENT les memes noms, pour que les appelants (navigateur, serveur, bancs) ne changent pas. Un plan propre a une ville :
// planDe(villeId) dans lib/jeux/plans/index.js ; ses fonctions : pour(plan) dans lib/jeux/plans/fabrique.js.
export * from "./plans/v1.js";
export { pour } from "./plans/fabrique.js";
