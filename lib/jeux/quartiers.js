// « Les Quartiers de Soléra » : jeu de plateau a la maniere des jeux de proprietes (2 a 4 joueurs).
// On lance deux des, on achete des quartiers, on encaisse des loyers, on construit des maisons quand on
// possede toute une couleur. Ruine = sortie. Au bout de 30 tours, le plus riche l'emporte.
export const NOM = "Les Quartiers de Soléra";
export const MIN = 2;
export const MAX = 4;
export const DEPART = 1500;
export const SALAIRE = 200;
const TOURS_MAX = 30;

export const PLATEAU = [
  { nom: "Départ", type: "depart" },
  { nom: "Brumevent", type: "quartier", groupe: "marron", prix: 60 },
  { nom: "Chance", type: "chance" },
  { nom: "Roche-Claire", type: "quartier", groupe: "marron", prix: 60 },
  { nom: "Impôt", type: "taxe", montant: 100 },
  { nom: "Gare de Soléra", type: "gare", prix: 200 },
  { nom: "Val-Ombré", type: "quartier", groupe: "ciel", prix: 100 },
  { nom: "Prison (visite)", type: "prison" },
  { nom: "Marais-Doré", type: "quartier", groupe: "ciel", prix: 100 },
  { nom: "Colline-Rose", type: "quartier", groupe: "rose", prix: 140 },
  { nom: "Gare Express", type: "gare", prix: 200 },
  { nom: "Pont-Neuf", type: "quartier", groupe: "rose", prix: 140 },
  { nom: "Chance", type: "chance" },
  { nom: "Port-Lumière", type: "quartier", groupe: "orange", prix: 180 },
  { nom: "Plage des Sables-Blancs", type: "repos" },
  { nom: "Bois-Joli", type: "quartier", groupe: "orange", prix: 180 },
  { nom: "Soléra-Vieux", type: "quartier", groupe: "rouge", prix: 220 },
  { nom: "Chance", type: "chance" },
  { nom: "Zone Quatre", type: "quartier", groupe: "rouge", prix: 220 },
  { nom: "Aéroport de Soléra", type: "gare", prix: 200 },
  { nom: "Rivière-Haute", type: "quartier", groupe: "jaune", prix: 260 },
  { nom: "Allez en prison", type: "allez_prison" },
  { nom: "Angle-Vert", type: "quartier", groupe: "jaune", prix: 260 },
  { nom: "Deux-Collines", type: "quartier", groupe: "vert", prix: 300 },
  { nom: "Cap-Doré", type: "quartier", groupe: "vert", prix: 300 },
  { nom: "Port autonome", type: "gare", prix: 200 },
  { nom: "Bellevue", type: "quartier", groupe: "bleu", prix: 350 },
  { nom: "Plateau", type: "quartier", groupe: "bleu", prix: 400 },
];
const PRISON = 7;
const N = PLATEAU.length;

export const CHANCES = [
  { texte: "Vous gagnez un hackathon : +150.", argent: 150 },
  { texte: "Réparation de votre ordinateur : −60.", argent: -60 },
  { texte: "Avancez jusqu’à la case Départ.", aller: 0 },
  { texte: "Prenez le bus : allez à la Gare SOTRA.", aller: 10 },
  { texte: "Embouteillage : reculez de 3 cases.", reculer: 3 },
  { texte: "Allez directement en prison.", prison: true },
  { texte: "C’est votre anniversaire : chaque joueur vous donne 20.", anniversaire: 20 },
  { texte: "Travaux dans vos maisons : payez 25 par maison.", parMaison: 25 },
  { texte: "Prime de stage : +100.", argent: 100 },
  { texte: "Amende pour excès de vitesse : −40.", argent: -40 },
];

export function nouvelle(n) {
  return {
    joueurs: Array.from({ length: n }, () => ({ argent: DEPART, pos: 0, prison: 0 })),
    proprio: {}, maisons: {}, tour: 0, attend: "lancer", des: null, double: false,
    journal: [], tours: 0, fin: null, sortis: [],
  };
}

const groupeDe = (i) => PLATEAU[i].groupe;
const casesDuGroupe = (g) => PLATEAU.map((c, i) => (c.groupe === g ? i : -1)).filter((i) => i >= 0);
export const possedeGroupe = (e, j, g) => casesDuGroupe(g).every((i) => e.proprio[i] === j);

export function loyer(e, i) {
  const c = PLATEAU[i];
  const j = e.proprio[i];
  if (j === undefined) return 0;
  if (c.type === "gare") {
    const n = Object.entries(e.proprio).filter(([k, v]) => v === j && PLATEAU[k].type === "gare").length;
    return 25 * 2 ** (n - 1);
  }
  const m = e.maisons[i] || 0;
  if (m) return Math.round(c.prix * [0.1, 0.5, 1.3, 2.6][m]);
  return Math.round((c.prix / 10) * (possedeGroupe(e, j, c.groupe) ? 2 : 1));
}

function noter(e, texte) {
  e.journal = [...e.journal, texte].slice(-8);
}

function suivant(e) {
  let t = e.tour;
  for (let k = 0; k < e.joueurs.length; k++) {
    t = (t + 1) % e.joueurs.length;
    if (!e.sortis.includes(t)) break;
  }
  if (t <= e.tour) e.tours++;
  e.tour = t;
  e.attend = "lancer";
  e.des = null;
  e.double = false;
  if (e.tours >= TOURS_MAX) terminerAuTemps(e);
}

function fortune(e, j) {
  let f = e.joueurs[j].argent;
  for (const [i, p] of Object.entries(e.proprio)) if (p === j) f += PLATEAU[i].prix + (e.maisons[i] || 0) * (PLATEAU[i].prix / 2);
  return f;
}

function terminerAuTemps(e) {
  const restants = e.joueurs.map((_, j) => j).filter((j) => !e.sortis.includes(j));
  restants.sort((a, b) => fortune(e, b) - fortune(e, a));
  e.fin = { gagnant: restants[0], raison: `Fin des ${TOURS_MAX} tours : la plus grande fortune l’emporte.` };
}

function payer(e, j, montant, beneficiaire = null) {
  e.joueurs[j].argent -= montant;
  if (beneficiaire !== null) e.joueurs[beneficiaire].argent += montant;
  if (e.joueurs[j].argent < 0) ruine(e, j);
}

function ruine(e, j) {
  if (e.sortis.includes(j)) return;
  e.sortis.push(j);
  for (const [i, p] of Object.entries(e.proprio)) if (p === j) { delete e.proprio[i]; delete e.maisons[i]; }
  noter(e, `J${j + 1} est ruiné et quitte la partie.`);
  const restants = e.joueurs.map((_, k) => k).filter((k) => !e.sortis.includes(k));
  if (restants.length === 1) e.fin = { gagnant: restants[0], raison: "Tous les autres sont ruinés !" };
}

function arriver(e, j, hasard) {
  const moi = e.joueurs[j];
  const c = PLATEAU[moi.pos];
  if (c.type === "quartier" || c.type === "gare") {
    const p = e.proprio[moi.pos];
    if (p === undefined) { e.attend = "achat"; return; }
    if (p !== j) {
      const l = loyer(e, moi.pos);
      payer(e, j, l, p);
      noter(e, `J${j + 1} paie ${l} de loyer à J${p + 1} (${c.nom}).`);
    }
  } else if (c.type === "taxe") {
    payer(e, j, c.montant);
    noter(e, `J${j + 1} paie ${c.montant} d’impôt.`);
  } else if (c.type === "allez_prison") {
    moi.pos = PRISON;
    moi.prison = 1;
    e.double = false;
    noter(e, `J${j + 1} va en prison !`);
  } else if (c.type === "chance") {
    const carte = CHANCES[Math.floor(hasard() * CHANCES.length)];
    noter(e, `Chance pour J${j + 1} : ${carte.texte}`);
    e.carte = carte.texte;
    if (carte.argent) { if (carte.argent > 0) moi.argent += carte.argent; else payer(e, j, -carte.argent); }
    if (carte.aller !== undefined) {
      if (carte.aller < moi.pos) moi.argent += SALAIRE;
      moi.pos = carte.aller;
      return arriver(e, j, hasard);
    }
    if (carte.reculer) { moi.pos = (moi.pos - carte.reculer + N) % N; return arriver(e, j, hasard); }
    if (carte.prison) { moi.pos = PRISON; moi.prison = 1; e.double = false; }
    if (carte.anniversaire) for (let k = 0; k < e.joueurs.length; k++) if (k !== j && !e.sortis.includes(k)) payer(e, k, carte.anniversaire, j);
    if (carte.parMaison) {
      const n = Object.entries(e.maisons).filter(([i]) => e.proprio[i] === j).reduce((a, [, m]) => a + m, 0);
      if (n) payer(e, j, n * carte.parMaison);
    }
  }
  if (!e.fin && e.attend !== "achat") e.attend = "fin";
}

export function jouer(etat, joueur, action, hasard = Math.random) {
  if (etat.fin) throw new Error("La partie est finie.");
  if (joueur !== etat.tour) throw new Error("Ce n’est pas votre tour.");
  const e = structuredClone(etat);
  e.carte = null;
  const moi = e.joueurs[joueur];
  const type = action?.type;
  if (type === "lancer") {
    if (e.attend !== "lancer") throw new Error("Terminez d’abord votre tour.");
    const d1 = 1 + Math.floor(hasard() * 6);
    const d2 = 1 + Math.floor(hasard() * 6);
    e.des = [d1, d2];
    e.double = d1 === d2;
    if (moi.prison) {           // un tour passe en prison, puis on est libre
      moi.prison = 0;
      e.double = false;
      e.attend = "fin";
      noter(e, `J${joueur + 1} passe ce tour en prison.`);
      return e;
    }
    const avant = moi.pos;
    moi.pos = (moi.pos + d1 + d2) % N;
    if (moi.pos < avant) { moi.argent += SALAIRE; noter(e, `J${joueur + 1} passe par Départ : +${SALAIRE}.`); }
    arriver(e, joueur, hasard);
    return e;
  }
  if (type === "acheter" || type === "passer") {
    if (e.attend !== "achat") throw new Error("Rien à acheter.");
    const c = PLATEAU[moi.pos];
    if (type === "acheter") {
      if (moi.argent < c.prix) throw new Error("Pas assez d’argent.");
      moi.argent -= c.prix;
      e.proprio[moi.pos] = joueur;
      noter(e, `J${joueur + 1} achète ${c.nom} (${c.prix}).`);
    }
    e.attend = "fin";
    return e;
  }
  if (type === "construire") {
    const i = Number(action.case);
    const c = PLATEAU[i];
    if (!c || c.type !== "quartier" || e.proprio[i] !== joueur) throw new Error("Ce quartier n’est pas à vous.");
    if (!possedeGroupe(e, joueur, c.groupe)) throw new Error("Il faut toute la couleur pour construire.");
    if ((e.maisons[i] || 0) >= 3) throw new Error("Trois maisons au plus.");
    const cout = c.prix / 2;
    if (moi.argent < cout) throw new Error("Pas assez d’argent.");
    moi.argent -= cout;
    e.maisons[i] = (e.maisons[i] || 0) + 1;
    noter(e, `J${joueur + 1} construit une maison à ${c.nom}.`);
    return e;
  }
  if (type === "terminer") {
    if (e.attend !== "fin") throw new Error("Vous ne pouvez pas encore finir votre tour.");
    if (e.double && !moi.prison) { e.attend = "lancer"; e.des = null; e.double = false; noter(e, `Double ! J${joueur + 1} rejoue.`); return e; }
    suivant(e);
    return e;
  }
  throw new Error("Action inconnue.");
}

export function abandon(etat, joueur) {
  const e = structuredClone(etat);
  if (e.fin || e.sortis.includes(joueur)) return e;
  ruine(e, joueur);
  if (!e.fin && e.tour === joueur) suivant(e);
  return e;
}

export const vue = (etat) => etat;

export function auto(etat, joueur, hasard = Math.random) {
  if (etat.attend === "lancer") return jouer(etat, joueur, { type: "lancer" }, hasard);
  if (etat.attend === "achat") {
    const prix = PLATEAU[etat.joueurs[joueur].pos].prix;
    return jouer(etat, joueur, { type: etat.joueurs[joueur].argent > prix + 250 ? "acheter" : "passer" }, hasard);
  }
  return jouer(etat, joueur, { type: "terminer" }, hasard);
}
