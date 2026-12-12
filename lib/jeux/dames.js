// Dames internationales (plateau de 10 x 10, 20 pions chacun), regles de la FMJD :
// - les pions avancent d'une case en diagonale, mais PRENNENT en avant comme en arriere ;
// - la dame « vole » : elle se deplace et prend a n'importe quelle distance sur sa diagonale ;
// - la prise est obligatoire, et il faut choisir la rafle qui prend LE PLUS de pieces ;
// - les pieces prises restent sur le plateau jusqu'a la fin de la rafle (on ne saute pas deux fois
//   la meme piece, et elles bloquent le passage) ;
// - un pion n'est promu dame que s'il TERMINE son coup sur la derniere rangee ;
// - on perd quand on n'a plus aucun coup (plus de pieces, ou toutes bloquees) ;
// - partie nulle apres 25 coups de dames de chaque cote sans prise ni mouvement de pion.
//
// Cases numerotees de 1 a 50 comme sur les feuilles de partie : 1 en haut a gauche (cote noir),
// 50 en bas a droite (cote blanc). Les blancs (b, B) commencent, en bas ; les noirs (n, N) en haut.
// Ce module sert au serveur de la villa (qui arbitre) ET au navigateur (qui montre les coups permis).

export const BLANC = "b";
export const NOIR = "n";

export function caseVersRC(s) {
  const r = Math.floor((s - 1) / 5);
  const k = (s - 1) % 5;
  return [r, r % 2 === 0 ? 2 * k + 1 : 2 * k];
}

export function rcVersCase(r, c) {
  if (r < 0 || r > 9 || c < 0 || c > 9 || (r + c) % 2 === 0) return 0;
  return r * 5 + Math.floor(c / 2) + 1;
}

const DIRECTIONS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const couleur = (p) => (p ? p.toLowerCase() : "");
const estDame = (p) => p === "B" || p === "N";

export function nouvellePartie() {
  const plateau = Array(51).fill("");
  for (let s = 1; s <= 20; s++) plateau[s] = "n";
  for (let s = 31; s <= 50; s++) plateau[s] = "b";
  return { plateau, tour: BLANC, coupsDames: 0, fin: null, historique: [] };
}

// Toutes les rafles possibles depuis une case (recherche en profondeur).
function rafles(plateau, depart, piece) {
  const moi = couleur(piece);
  const resultats = [];
  const [r0, c0] = caseVersRC(depart);

  function explorer(r, c, chemin, prises) {
    let prolonge = false;
    for (const [dr, dc] of DIRECTIONS) {
      if (estDame(piece)) {
        // la dame glisse jusqu'a une piece adverse, la saute, et peut atterrir plus loin
        let rr = r + dr;
        let cc = c + dc;
        while (rcVersCase(rr, cc) && estLibre(rcVersCase(rr, cc))) { rr += dr; cc += dc; }
        const cible = rcVersCase(rr, cc);
        if (!cible || couleur(plateau[cible]) === moi || !plateau[cible] || prises.includes(cible)) continue;
        let lr = rr + dr;
        let lc = cc + dc;
        while (rcVersCase(lr, lc) && estLibre(rcVersCase(lr, lc))) {
          const arrivee = rcVersCase(lr, lc);
          prolonge = true;
          explorer(lr, lc, [...chemin, arrivee], [...prises, cible]);
          lr += dr;
          lc += dc;
        }
      } else {
        const cible = rcVersCase(r + dr, c + dc);
        const arrivee = rcVersCase(r + 2 * dr, c + 2 * dc);
        if (!cible || !arrivee) continue;
        if (!plateau[cible] || couleur(plateau[cible]) === moi || prises.includes(cible)) continue;
        if (!estLibre(arrivee)) continue;
        prolonge = true;
        explorer(r + 2 * dr, c + 2 * dc, [...chemin, arrivee], [...prises, cible]);
      }
    }
    if (!prolonge && prises.length) resultats.push({ chemin, prises });
  }

  // La case de depart est vide pendant la rafle (la piece l'a quittee) ; les pieces prises, elles, restent.
  function estLibre(s) {
    return s === depart || !plateau[s];
  }

  explorer(r0, c0, [depart], []);
  return resultats;
}

function deplacementsSimples(plateau, depart, piece) {
  const [r, c] = caseVersRC(depart);
  const coups = [];
  const avant = couleur(piece) === BLANC ? -1 : 1;
  for (const [dr, dc] of DIRECTIONS) {
    if (estDame(piece)) {
      let rr = r + dr;
      let cc = c + dc;
      while (rcVersCase(rr, cc) && !plateau[rcVersCase(rr, cc)]) {
        coups.push({ chemin: [depart, rcVersCase(rr, cc)], prises: [] });
        rr += dr;
        cc += dc;
      }
    } else if (dr === avant) {
      const s = rcVersCase(r + dr, c + dc);
      if (s && !plateau[s]) coups.push({ chemin: [depart, s], prises: [] });
    }
  }
  return coups;
}

// Coups permis pour le joueur dont c'est le tour : la prise maximale est obligatoire.
export function coupsPermis(etat) {
  if (etat.fin) return [];
  const { plateau, tour } = etat;
  let prises = [];
  for (let s = 1; s <= 50; s++) {
    if (couleur(plateau[s]) === tour) prises.push(...rafles(plateau, s, plateau[s]));
  }
  if (prises.length) {
    const max = Math.max(...prises.map((p) => p.prises.length));
    // Deux rafles identiques (meme chemin, memes pieces) ne comptent qu'une fois.
    const vus = new Set();
    return prises.filter((p) => p.prises.length === max).filter((p) => {
      const cle = p.chemin.join("-") + "|" + [...p.prises].sort((a, b) => a - b).join(",");
      if (vus.has(cle)) return false;
      vus.add(cle);
      return true;
    });
  }
  const coups = [];
  for (let s = 1; s <= 50; s++) {
    if (couleur(plateau[s]) === tour) coups.push(...deplacementsSimples(plateau, s, plateau[s]));
  }
  return coups;
}

export function notation(coup) {
  return coup.chemin.join(coup.prises.length ? "x" : "-");
}

// Joue un coup donne par son chemin (et, si besoin de lever une ambiguite, ses prises).
// Renvoie le nouvel etat, ou jette une erreur si le coup n'est pas permis.
export function jouer(etat, demande) {
  const permis = coupsPermis(etat);
  const chemin = (demande.chemin || []).map(Number);
  let candidats = permis.filter((c) => c.chemin.length === chemin.length && c.chemin.every((s, i) => s === chemin[i]));
  if (candidats.length > 1 && Array.isArray(demande.prises)) {
    const voulu = [...demande.prises].map(Number).sort((a, b) => a - b).join(",");
    candidats = candidats.filter((c) => [...c.prises].sort((a, b) => a - b).join(",") === voulu);
  }
  // Une rafle se designe aussi par son depart et son arrivee seulement, si elle est unique.
  if (!candidats.length && chemin.length === 2) {
    const deux = permis.filter((c) => c.chemin[0] === chemin[0] && c.chemin[c.chemin.length - 1] === chemin[1]);
    if (deux.length === 1) candidats = deux;
  }
  if (candidats.length !== 1) throw new Error(candidats.length ? "Coup ambigu : précisez les pièces prises." : "Coup interdit.");
  const coup = candidats[0];
  const plateau = etat.plateau.slice();
  const depart = coup.chemin[0];
  const arrivee = coup.chemin[coup.chemin.length - 1];
  let piece = plateau[depart];
  plateau[depart] = "";
  for (const p of coup.prises) plateau[p] = "";
  const [ra] = caseVersRC(arrivee);
  const promu = !estDame(piece) && ((piece === "b" && ra === 0) || (piece === "n" && ra === 9));
  if (promu) piece = piece.toUpperCase();
  plateau[arrivee] = piece;
  const coupsDames = coup.prises.length || !estDame(etat.plateau[depart]) ? 0 : etat.coupsDames + 1;
  const suivant = {
    plateau,
    tour: etat.tour === BLANC ? NOIR : BLANC,
    coupsDames,
    fin: null,
    historique: [...etat.historique, notation(coup)],
  };
  if (!coupsPermis(suivant).length) suivant.fin = { gagnant: etat.tour, raison: "L’adversaire n’a plus de coup." };
  else if (coupsDames >= 50) suivant.fin = { gagnant: null, raison: "25 coups de dames de chaque côté sans prise : partie nulle." };
  return { etat: suivant, coup, promu };
}
