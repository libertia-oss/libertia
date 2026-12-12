// Ludo (petits chevaux), 2 a 4 joueurs, arbitre par le serveur de la villa.
// Un pion : -1 a la maison, 0..50 sur le grand tour (compte depuis SA case de depart), 51..55 dans son
// couloir, 56 arrive. Un 6 pour sortir, compte exact pour arriver ; 6, prise ou arrivee = on rejoue.
export const NOM = "Ludo";
export const MIN = 2;
export const MAX = 4;
export const COULEURS = ["rouge", "vert", "jaune", "bleu"];
const DEPARTS = { rouge: 0, vert: 13, jaune: 26, bleu: 39 };
const SURES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const ARRIVEE = 56;

export function nouvelle(n) {
  const couleurs = n === 2 ? ["rouge", "jaune"] : n === 3 ? ["rouge", "vert", "jaune"] : [...COULEURS];
  return { couleurs, pions: couleurs.map(() => [-1, -1, -1, -1]), tour: 0, de: null, attend: "lancer", six: 0, dernier: null, fin: null, sortis: [] };
}

export const caseAbsolue = (couleur, rel) => (rel < 0 || rel > 50 ? null : (DEPARTS[couleur] + rel) % 52);

export function mouvements(etat, joueur, de) {
  const liste = [];
  etat.pions[joueur].forEach((p, i) => {
    if (p === -1 && de === 6) liste.push(i);
    else if (p >= 0 && p + de <= ARRIVEE) liste.push(i);
  });
  return liste;
}

function suivant(etat) {
  let t = etat.tour;
  for (let k = 0; k < etat.couleurs.length; k++) {
    t = (t + 1) % etat.couleurs.length;
    if (!etat.sortis.includes(t)) return t;
  }
  return etat.tour;
}

export function jouer(etat, joueur, action, hasard = Math.random) {
  if (etat.fin) throw new Error("La partie est finie.");
  if (joueur !== etat.tour) throw new Error("Ce n’est pas votre tour.");
  const e = structuredClone(etat);
  if (action?.type === "lancer") {
    if (e.attend !== "lancer") throw new Error("Déplacez d’abord un pion.");
    const de = 1 + Math.floor(hasard() * 6);
    e.de = de;
    e.six = de === 6 ? e.six + 1 : 0;
    e.dernier = { joueur, de };
    if (e.six === 3) {          // trois 6 de suite : la main passe
      e.six = 0;
      e.de = null;
      e.tour = suivant(e);
      e.dernier.perdu = true;
      return e;
    }
    if (!mouvements(e, joueur, de).length) {
      e.dernier.bloque = true;
      e.de = null;
      if (de !== 6) { e.tour = suivant(e); e.six = 0; }
      return e;
    }
    e.attend = "bouger";
    return e;
  }
  if (action?.type === "bouger") {
    if (e.attend !== "bouger") throw new Error("Lancez d’abord le dé.");
    const i = Number(action.pion);
    if (!mouvements(e, joueur, e.de).includes(i)) throw new Error("Ce pion ne peut pas avancer de " + e.de + ".");
    const couleur = e.couleurs[joueur];
    const avant = e.pions[joueur][i];
    const apres = avant === -1 ? 0 : avant + e.de;
    e.pions[joueur][i] = apres;
    let rejoue = e.de === 6;
    const prises = [];
    const abs = caseAbsolue(couleur, apres);
    if (abs !== null && !SURES.has(abs)) {
      e.pions.forEach((pions, j) => {
        if (j === joueur) return;
        pions.forEach((p, k) => {
          if (caseAbsolue(e.couleurs[j], p) === abs) { pions[k] = -1; prises.push({ joueur: j, pion: k }); }
        });
      });
    }
    if (prises.length) rejoue = true;
    if (apres === ARRIVEE) rejoue = true;
    e.dernier = { joueur, pion: i, de: e.de, de_: avant, a: apres, prises };
    if (e.pions[joueur].every((p) => p === ARRIVEE)) {
      e.fin = { gagnant: joueur, raison: `Les quatre pions ${couleur}s sont arrivés !` };
      return e;
    }
    e.de = null;
    e.attend = "lancer";
    if (!rejoue) { e.tour = suivant(e); e.six = 0; }
    return e;
  }
  throw new Error("Action inconnue.");
}

// Un joueur quitte la partie : ses pions rentrent, on saute son tour ; s'il reste un seul joueur, il gagne.
export function abandon(etat, joueur) {
  const e = structuredClone(etat);
  if (e.fin || e.sortis.includes(joueur)) return e;
  e.sortis.push(joueur);
  e.pions[joueur] = [-1, -1, -1, -1];
  const restants = e.couleurs.map((_, j) => j).filter((j) => !e.sortis.includes(j));
  if (restants.length === 1) e.fin = { gagnant: restants[0], raison: "Les autres joueurs sont partis." };
  else if (e.tour === joueur) { e.tour = suivant(e); e.de = null; e.attend = "lancer"; e.six = 0; }
  return e;
}

export const vue = (etat) => etat;

export function auto(etat, joueur, hasard = Math.random) {
  if (etat.attend === "lancer") return jouer(etat, joueur, { type: "lancer" }, hasard);
  const m = mouvements(etat, joueur, etat.de);
  // on prefere sortir un pion, sinon le plus avance
  const pions = etat.pions[joueur];
  m.sort((a, b) => (pions[a] === -1 ? -1 : pions[b] === -1 ? 1 : pions[b] - pions[a]));
  return jouer(etat, joueur, { type: "bouger", pion: m[0] }, hasard);
}
