// LE style de la carte, defini UNE fois : l'ancienne ville (carte-ville.js, fondVille) et la carte du pays (fond-carte.js, dessinerPays) lisent
// ces constantes, donc une route, l'eau, un parc, un batiment, une icone ou un libelle ont la meme couleur et la meme taille des deux cotes de la
// frontiere. Reference : l'ancienne ville. Tableau « element -> constante » : docs/cartes/STYLE.md. Pas de dependance au navigateur (banc : outils/essai_style_carte.mjs).

// le sol, l'eau et les ilots suivent le climat de la ville jouee (neige de Givrelac, sable de Sanbara...) : le pays prend la MEME teinte (pas de saut de couleur a la frontiere)
export const TEINTES_CARTE = {
  afrique: { sol: "#CDBF9F", eau: "#3C8FB5", mer: "#2E86AB", ilot: "#E6DDC6", coeur: "#D5C7A5" },
  sanbara: { sol: "#E3C48C", eau: "#5B9BB0", mer: "#2E86AB", ilot: "#EDD9AE", coeur: "#DDBF86" },
  neige: { sol: "#E9EFF4", eau: "#BFD9E8", mer: "#8FB8D0", ilot: "#F4F7FA", coeur: "#DCE5EC" },
  fjordhavn: { sol: "#D9E2E9", eau: "#6E93AD", mer: "#4A7290", ilot: "#EEF2F5", coeur: "#C9D4DD" },
  asie: { sol: "#B9C9A8", eau: "#3E7FA0", mer: "#2D6E91", ilot: "#D9DDCB", coeur: "#C3CBB0" },
  ryuzan: { sol: "#A9C38E", eau: "#4D8AA0", mer: "#2D6E91", ilot: "#D3DDC2", coeur: "#B5C79A" },
  ameriques: { sol: "#D9BE96", eau: "#3C8FB5", mer: "#2E86AB", ilot: "#E9DCC6", coeur: "#D6C3A3" },
  sierra: { sol: "#D79E6B", eau: "#4F8FAA", mer: "#2E86AB", ilot: "#E8C9A3", coeur: "#D3A77A" },
};
export const teinteDe = (ville) => TEINTES_CARTE[ville] || TEINTES_CARTE.afrique;

// les couleurs fixes
export const COUL = {
  route: "#5C636E",                       // chaussee (toutes les routes, de la rue de quartier a la nationale)
  routeAxe: "rgba(255,255,255,0.35)",     // ligne blanche pointillee au milieu
  pont: "#6B727C",                        // tablier d'un pont
  piste: "#B4483A",                       // piste de terre / de velo
  piste2: "#111827",                      // anneau de course
  sable: "#E8D9A6",                       // plage, sable des iles
  herbe: "#5FA14A",                       // parc, pelouse, terre des iles
  roc: "#6B7280",                         // rocher (phare)
  lagon: "rgba(63,208,201,0.45)",         // eau peu profonde autour d'une ile
  chenal: "#2E86AB",                      // chenal du port
  ponton: "#9C7B4F",
  bassin: "#4FC3E8",
  batiment: "#94A3B8",                    // un batiment sans couleur propre : remplissage + « AA », contour plein
};
export const OPACITE_BATIMENT = "AA";
export const AXE_POINTILLES = [3, 4];    // (m) trait, trou
export const AXE_LARGEUR = 0.5;           // (m)
export const CONTOUR_BATIMENT = 1;        // (m)
export const LARGEUR_MIN_PX = 1.2;        // une route n'est jamais plus fine que ca a l'ecran

// les zones du pays, ramenees aux couleurs ci-dessus quand l'ancienne ville a le meme element (plage = sable, parc = herbe) ; les autres (foret, riz...) n'existent pas dans la ville
export const ZONES = { foret: "#3C6E30", plage: COUL.sable, peche: "#5E8070", savane: "#C8B06A", colline: "#9A8C58", neige: "#F2F6F8", riz: "#8DBE4E", parc: COUL.herbe, dunes: "#E6C27A" };
export const RELIEFS = { canyon: "#8F4A30", mesa: "#B5653D", autre: "#8C8F95" };

// les libelles et les icones (dessines par-dessus le fond, a taille d'ecran fixe)
export const POLICE = '"Bricolage Grotesque", system-ui, sans-serif';
export const POLICE_EMOJI = 'system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
export const TEXTE = {
  icone: 20, iconeChoisie: 26, decalIcone: 7,
  lieu: { poids: 700, taille: 11, decal: 24 },
  ville: { poids: 800, taille: 18 },
  rue: { poids: 600, taille: 10 },
  contour: "rgba(10,20,30,0.85)", contourLargeur: 3, couleur: "#fff", couleurRue: "rgba(255,255,255,0.75)",
};
export const police = (t) => `${t.poids} ${t.taille}px ${POLICE}`;
export const BADGE = { rayon: 11, fond: "rgba(255,255,255,0.92)", contour: "#B4532A", contourLargeur: 2, taille: 13, encre: "#111" };
