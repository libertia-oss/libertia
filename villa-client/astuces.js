// Les astuces de l'ecran de lancement : une phrase a la fois pendant le chargement. Chacune a une version clavier
// (ordinateur) et une version tactile (telephone) quand les gestes different. Petit fichier, sans dependance :
// il est lu par interface.js des l'ouverture de la page.
const ASTUCES = [
  { pc: "E : agir avec l’objet ou la personne la plus proche (monter en voiture, s’asseoir, ouvrir).", tel: "Touchez un objet pour agir : monter en voiture, s’asseoir, ouvrir une porte." },
  { pc: "Maj pour courir, Espace pour sauter. La molette zoome, la souris tourne la vue.", tel: "Poussez le joystick à fond pour courir. Glissez ailleurs pour tourner la vue, pincez pour zoomer." },
  { pc: "Touche M : la carte de la ville, avec le GPS vers n’importe quel lieu.", tel: "Le téléphone 📱 ouvre la carte avec le GPS vers n’importe quel lieu." },
  { pc: "Votre téléphone 📱 : appels, photos, banque, carte… tout y est.", tel: "Votre téléphone 📱 : appels, photos, banque, carte… tout y est." },
  { pc: "Au skatepark, J, K et L font un kickflip, un shove-it et un grab. Enchaînez pour multiplier vos points.", tel: "Au skatepark, Flip, Shove et Grab en l’air : enchaînez pour multiplier vos points." },
  { pc: "Une voiture non condamnée peut être volée : touche L pour la verrouiller.", tel: "Une voiture non condamnée peut être volée : verrouillez-la depuis le garage." },
  { pc: "Mini-foot : maintenez Espace pour armer le tir, relâchez pour frapper.", tel: "Mini-foot : maintenez « Tir » pour armer, relâchez pour frapper." },
  { pc: "Le circuit accueille le contre-la-montre en solo et les courses à plusieurs.", tel: "Le circuit accueille le contre-la-montre en solo et les courses à plusieurs." },
  { pc: "Travaillez, entreprenez, investissez : chaque métier a son salaire et ses risques.", tel: "Travaillez, entreprenez, investissez : chaque métier a son salaire et ses risques." },
  { pc: "Une manette branchée est reconnue toute seule : stick gauche pour marcher, A pour sauter.", tel: "Tenez le téléphone en travers pour avoir plus de place pour jouer." },
  { pc: "Pensez à manger, dormir et vous détendre : vos besoins comptent.", tel: "Pensez à manger, dormir et vous détendre : vos besoins comptent." },
  { pc: "Les quatre villes ont chacune leurs quartiers, leurs plats et leurs métiers.", tel: "Les quatre villes ont chacune leurs quartiers, leurs plats et leurs métiers." },
];

export function astucesPour(telephone) {
  return ASTUCES.map((a) => (telephone ? a.tel : a.pc));
}
