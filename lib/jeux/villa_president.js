// La Villa du Président : une grande maison moderne deja construite sur la parcelle « pyo » (face a la lagune) : un rez-de-chaussee
// en baies vitrees et marbre, un etage avec terrasse et garde-corps de verre, un toit-terrasse, des meubles partout, des lampes,
// des colonnes dorees a l'entree et un escalier a sauter sur le cote. Tout est en blocs du catalogue (voir vie.js : BLOCS, MEUBLES).
// Coordonnees dans la parcelle : x et z de 0 a 11, y de 0 a 13. Retourne [[x, y, z, type], ...].

const BETON = 5; const MARBRE = 17; const VERRE = 6; const BOIS = 4; const OR = 18; const WAX = 9; const LAMPE = 15; const NOIR = 14;
const NATTE = 40; const LIT = 41; const DOUCHE = 42; const FRIGO = 43; const TELE = 44; const CANAPE = 45; const BUREAU = 46; const PLANTE = 47; const CLIM = 48; const SONO = 49;

export function blocsVillaPresident() {
  const b = new Map();
  const poser = (x, y, z, t) => { if (x >= 0 && x < 12 && z >= 0 && z < 12 && y >= 0 && y < 14) b.set(`${x},${y},${z}`, t); };
  const effacer = (x, y, z) => b.delete(`${x},${y},${z}`);

  // ---- le rez-de-chaussee : x 1..10, z 2..9, 4 m de haut (pas de dalle au sol : on marche de plain-pied)
  for (let x = 1; x <= 10; x++) for (let z = 2; z <= 9; z++) {
    const bord = x === 1 || x === 10 || z === 2 || z === 9;
    if (!bord) continue;
    const coin = (x === 1 || x === 10) && (z === 2 || z === 9);
    for (let y = 0; y <= 3; y++) {
      if (coin) { poser(x, y, z, MARBRE); continue; }
      if (z === 9) {                                   // la facade sud : baies vitrees, colonnes dorees de part et d'autre de la porte
        if (y === 3) poser(x, y, z, MARBRE);
        else if (x === 4 || x === 7) poser(x, y, z, OR);
        else poser(x, y, z, VERRE);
      } else if (z === 2) {                            // le mur nord : beton, trois fenetres, bandeau wax
        poser(x, y, z, y === 3 ? WAX : (y >= 1 && y <= 2 && [3, 4, 7, 8].includes(x)) ? VERRE : BETON);
      } else {                                         // les cotes : bardage en bois, une fente vitree
        poser(x, y, z, (y >= 1 && y <= 2 && (z === 5 || z === 6)) ? VERRE : BOIS);
      }
    }
  }
  // la porte : deux cases ouvertes, un linteau dore
  for (let y = 0; y <= 2; y++) { effacer(5, y, 9); effacer(6, y, 9); }
  poser(5, 3, 9, OR); poser(6, 3, 9, OR);

  // ---- la dalle de l'etage : le plafond du rez-de-chaussee, prolongee de deux rangees devant (le porche couvert, et dessus
  // la terrasse de l'etage) et tout autour de l'etage
  for (let x = 1; x <= 10; x++) for (let z = 2; z <= 11; z++) poser(x, 4, z, MARBRE);

  // ---- l'etage : x 2..9, z 3..8 (y 5..8), baie vitree au sud sur la terrasse, bois et beton ailleurs
  for (let x = 2; x <= 9; x++) for (let z = 3; z <= 8; z++) {
    const bord = x === 2 || x === 9 || z === 3 || z === 8;
    if (!bord) continue;
    for (let y = 5; y <= 8; y++) {
      if (y === 8) { poser(x, y, z, BOIS); continue; }
      if (z === 8) poser(x, y, z, (x === 2 || x === 9 || x === 5 || x === 6) ? MARBRE : VERRE);
      else if (z === 3) poser(x, y, z, (y === 6 && [4, 5, 6, 7].includes(x)) ? VERRE : BETON);
      else poser(x, y, z, (y === 6 && (z === 5 || z === 6)) ? VERRE : BETON);
    }
  }
  for (let y = 5; y <= 7; y++) { effacer(5, y, 8); effacer(6, y, 8); }          // la porte-fenetre sur la terrasse
  // le garde-corps de verre de la terrasse (devant et sur les cotes)
  for (let x = 1; x <= 10; x++) { poser(x, 5, 11, VERRE); poser(x, 6, 11, VERRE); }
  for (const x of [1, 10]) for (let z = 2; z <= 10; z++) { poser(x, 5, z, VERRE); poser(x, 6, z, VERRE); }
  effacer(10, 5, 7); effacer(10, 6, 7);                                           // le passage de l'escalier
  // ---- le toit-terrasse (y 9) et ses bords
  for (let x = 1; x <= 10; x++) for (let z = 2; z <= 9; z++) if (x >= 2 && x <= 9 && z >= 3 && z <= 8) poser(x, 9, z, MARBRE);
  for (let x = 2; x <= 9; x++) { poser(x, 10, 3, VERRE); poser(x, 10, 8, VERRE); }
  for (let z = 4; z <= 7; z++) { poser(2, 10, z, VERRE); poser(9, 10, z, VERRE); }

  // ---- l'escalier a sauter, le long du mur est : de 1 a 5 blocs de haut jusqu'a la dalle
  for (let k = 0; k <= 4; k++) for (let y = 0; y <= k; y++) poser(11, y, 11 - k, y === k ? MARBRE : BETON);

  // ---- le jardin : colonnes dorees (avec leurs lampes) de chaque cote de l'allee, des plantes, des lampes
  for (const x of [4, 7]) for (let y = 0; y <= 3; y++) poser(x, y, 11, OR);      // les colonnes qui portent le porche
  poser(5, 3, 10, LAMPE); poser(6, 3, 10, LAMPE);
  for (const x of [0, 2, 9]) poser(x, 0, 11, PLANTE);
  for (const [x, z] of [[0, 3], [0, 6], [0, 9], [1, 0], [10, 0], [11, 3]]) poser(x, 0, z, PLANTE);

  // ---- le rez-de-chaussee meuble : chambre, salon, cuisine, bureau, douche
  poser(2, 0, 3, LIT); poser(3, 0, 8, DOUCHE); poser(9, 0, 3, SONO); poser(7, 0, 3, TELE); poser(6, 0, 5, CANAPE); poser(5, 0, 5, CANAPE);
  poser(9, 0, 5, FRIGO); poser(9, 0, 8, BUREAU); poser(5, 0, 3, CLIM); poser(3, 0, 7, PLANTE); poser(8, 0, 7, PLANTE); poser(2, 0, 5, NATTE);
  poser(4, 3, 5, LAMPE); poser(7, 3, 5, LAMPE); poser(5, 3, 7, LAMPE); poser(3, 3, 3, LAMPE); poser(8, 3, 3, LAMPE);
  // ---- l'etage : la grande chambre, le salon d'ete
  poser(3, 5, 4, LIT); poser(4, 5, 4, LIT); poser(8, 5, 4, TELE); poser(7, 5, 6, CANAPE); poser(3, 5, 7, PLANTE); poser(8, 5, 7, PLANTE); poser(8, 5, 5, SONO); poser(3, 5, 6, BUREAU); poser(7, 5, 4, CLIM);
  poser(5, 8, 5, LAMPE); poser(4, 8, 4, LAMPE); poser(7, 8, 7, LAMPE);
  // ---- la terrasse (devant l'etage) : plantes et lampes
  poser(2, 5, 10, PLANTE); poser(9, 5, 10, PLANTE); poser(3, 5, 11, LAMPE); poser(8, 5, 11, LAMPE);
  // ---- le toit : un salon, une statue doree, des lampes
  poser(4, 10, 5, CANAPE); poser(7, 10, 5, CANAPE); poser(5, 10, 4, PLANTE); poser(6, 10, 7, PLANTE);
  for (let y = 10; y <= 12; y++) poser(5, y, 6, y === 12 ? OR : MARBRE);
  poser(3, 10, 4, LAMPE); poser(8, 10, 4, LAMPE); poser(3, 10, 7, LAMPE); poser(8, 10, 7, LAMPE);
  // un liseré noir au pied de la facade nord (finition)
  for (let x = 2; x <= 9; x++) poser(x, 4, 2, NOIR);

  return [...b].map(([k, t]) => [...k.split(",").map(Number), t]);
}
