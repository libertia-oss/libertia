// Les COURSES DE CHEVAUX et les PARIS (argent du jeu UNIQUEMENT : rien ne s'echange en argent reel, rien ne se retire) : Grand hippodrome de
// Sanbara et hippodrome du rodeo de Sierra Dorada, avec un guichet de paris dans chaque ville de ces deux pays. Le MEME fichier sert au
// navigateur (programme, cotes, ecran de course) et au serveur (qui tire le resultat, prend les mises et paie).
//
// Une course toutes les 5 minutes, SUR L'HORLOGE REELLE et PAR PAYS : toutes les salles d'un pays voient la meme course, sans se parler.
//   0 s - 210 s : les paris sont ouverts (programme, partants, formes, cotes) ;
//   210 s - 270 s : paris clos, la course se court (le resultat n'est envoye qu'a la cloture) ;
//   270 s - 300 s : resultat affiche.
// Le RESULTAT vient d'un secret du serveur (HMAC-SHA256 de « pays:numero ») : le navigateur ne peut pas le deviner a l'avance, et deux salles
// d'un meme pays obtiennent le meme classement. Les partants et leur « forme » sont publics ; la probabilite de gagner decoule de la forme
// (tirage de Plackett-Luce) ; les cotes en decoulent EXACTEMENT, avec une marge de la ville de 15 % : l'esperance de gain d'un pari est
// de 85 % de la mise (au plus 100 % de la mise rendue pour les favoris tres surs), quelle que soit la facon de parier (verifie par un banc de
// 20 000 courses : outils/essai_pays.mjs).
export const PAYS_HIPPODROME = ["akwabie", "mesaria"];
export const CYCLE_MS = 5 * 60000;
export const PARIS_JUSQU_A_MS = 210000;
export const COURSE_JUSQU_A_MS = 270000;
export const PARTANTS = 6;
export const MARGE = 0.15;                       // la part de la ville : l'esperance d'un pari est (1 - MARGE) x la mise
export const MISE_MIN = 500;
export const MISE_MAX = 50000;
export const PARIS_MAX_PAR_COURSE = 5;
export const GARDE_PARIS_MS = 24 * 3600000;      // un pari non regle est regle avant 24 h (au retour du joueur)

export const numeroCourse = (maintenant) => Math.floor(maintenant / CYCLE_MS);
export const phaseDe = (maintenant) => {
  const t = maintenant % CYCLE_MS;
  return t < PARIS_JUSQU_A_MS ? { phase: "paris", reste: PARIS_JUSQU_A_MS - t } : t < COURSE_JUSQU_A_MS ? { phase: "course", reste: COURSE_JUSQU_A_MS - t, depuis: t - PARIS_JUSQU_A_MS } : { phase: "resultat", reste: CYCLE_MS - t };
};

// ---------------------------------------------------------------- les partants (publics : graine = pays et numero de course)
const NOMS = ["Harmattan", "Éclair du Sahel", "Dune d’Or", "Griot", "Fennec", "Baobab", "Tonnerre", "Mirage", "Acacia", "Savane", "Mustang", "Rodéo", "Cactus", "Pépite", "Comète", "Sierra", "Bison", "Mesa", "Lasso", "Canyon", "Étoile Rouge", "Orage Sec", "Poussière", "Galop d’Argent"];
const ROBES = ["alezan", "noir", "blanc", "sable", "pie", "alezan"];
// un tirage deterministe (LCG) a partir d'une graine entiere
const alea = (graine) => { let s = graine >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
const hash = (texte) => { let h = 2166136261; for (const c of texte) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h >>> 0; };

// les 6 partants d'une course : { n (1 a 6), nom, robe, forme (1 a 5 : plus c'est haut, plus il est fort), poids }
export function partants(pays, numero) {
  const r = alea(hash(`${pays}:${numero}:partants`));
  const noms = [...NOMS];
  const liste = [];
  for (let i = 0; i < PARTANTS; i++) {
    const nom = noms.splice(Math.floor(r() * noms.length), 1)[0];
    const forme = Math.round((1 + r() * 4) * 10) / 10;
    liste.push({ n: i + 1, nom, robe: ROBES[Math.floor(r() * ROBES.length)], forme, poids: Math.exp(forme * 0.55) });
  }
  return liste;
}

// ---------------------------------------------------------------- les probabilites et les cotes (exactes)
// probabilite que chaque partant gagne : poids / somme
export function probasGagnant(liste) { const S = liste.reduce((a, p) => a + p.poids, 0); return liste.map((p) => p.poids / S); }
// probabilite que chaque partant finisse parmi les 3 premiers (Plackett-Luce : on somme tous les classements possibles des 3 premiers)
export function probasPlace(liste) {
  const w = liste.map((p) => p.poids); const S = w.reduce((a, x) => a + x, 0);
  const P = new Array(liste.length).fill(0);
  for (let a = 0; a < liste.length; a++) for (let b = 0; b < liste.length; b++) for (let c = 0; c < liste.length; c++) {
    if (a === b || b === c || a === c) continue;
    const p = (w[a] / S) * (w[b] / (S - w[a])) * (w[c] / (S - w[a] - w[b]));
    P[a] += p; P[b] += p; P[c] += p;
  }
  return P;
}
// les cotes (gain pour 1 de mise, mise comprise), arrondies au dixieme a la BAISSE (l'arrondi ne favorise jamais le parieur). Minimum 1,0 :
// un favori tres sur (« place » a 96 %) rend la mise et rien de plus ; son esperance (= sa probabilite) reste STRICTEMENT sous 1. Un
// minimum de 1,05 aurait donne une esperance de 1,01 : un gain garanti, donc une machine a creer de l'argent (trouve par le banc).
const cote = (p) => Math.max(1, Math.floor(((1 - MARGE) / p) * 10) / 10);
export function cotes(liste) {
  const g = probasGagnant(liste); const pl = probasPlace(liste);
  return liste.map((p, i) => ({ n: p.n, gagnant: cote(g[i]), place: cote(pl[i]) }));
}

// ---------------------------------------------------------------- le resultat (a partir de uniformes issus du secret)
// `uniformes` : PARTANTS nombres dans [0, 1[ (tires par le serveur depuis le HMAC). Classement de Plackett-Luce : on tire le premier selon les
// poids, puis le deuxieme parmi les restants, etc.
export function classement(liste, uniformes) {
  const reste = liste.map((p) => ({ n: p.n, poids: p.poids }));
  const ordre = [];
  let k = 0;
  while (reste.length) {
    const S = reste.reduce((a, p) => a + p.poids, 0);
    let t = (uniformes[k++ % uniformes.length] ?? 0) * S;
    let i = 0;
    for (; i < reste.length - 1; i++) { if (t < reste[i].poids) break; t -= reste[i].poids; }
    ordre.push(reste.splice(i, 1)[0].n);
  }
  return ordre;                                   // les numeros des partants, du 1er au dernier
}
// des uniformes a partir d'octets (le HMAC) : 4 octets par uniforme
export function uniformesDe(octets) { const u = []; for (let i = 0; i + 3 < octets.length && u.length < PARTANTS; i += 4) u.push(((octets[i] * 16777216) + (octets[i + 1] << 16) + (octets[i + 2] << 8) + octets[i + 3]) / 4294967296); return u; }
// l'arrivee en 2D (ecran de course) : la progression de chaque partant a l'instant t (secondes depuis le depart, 0 a 60) : le gagnant arrive
// a 56 s, chacun des suivants un peu plus tard ; une petite ondulation (graine publique, sans effet sur l'ordre) rend la course vivante
export function progression(ordre, n, t, pays, numero) {
  const rang = ordre.indexOf(n);
  const dur = 52 + rang * 1.6;
  const o = alea(hash(`${pays}:${numero}:${n}`));
  const a = o() * 6; const b = 0.6 + o() * 0.8;
  const x = Math.min(1, Math.max(0, t / dur));
  const course = x + 0.02 * Math.sin(x * 9 + a) * b * (1 - x) * (x > 0 ? 1 : 0);
  return Math.min(1, Math.max(0, course));
}

// ---------------------------------------------------------------- les paris
export const TYPES_PARI = { gagnant: "Gagnant (arrive 1er)", place: "Placé (dans les 3 premiers)" };
// le gain d'un pari regle : 0 si perdu, sinon mise x cote (arrondi a l'inferieur : jamais plus que la cote affichee)
export function gain(pari, ordre, cotesCourse) {
  const c = cotesCourse.find((x) => x.n === pari.n);
  if (!c) return 0;
  const rang = ordre.indexOf(pari.n);
  if (pari.type === "gagnant") return rang === 0 ? Math.floor(pari.mise * c.gagnant) : 0;
  if (pari.type === "place") return rang >= 0 && rang < 3 ? Math.floor(pari.mise * c.place) : 0;
  return 0;
}
