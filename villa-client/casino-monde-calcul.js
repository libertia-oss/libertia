// Le casino Late EN 3D : le calcul pur (sans three.js, sans navigateur : testable seul). Le serveur tire au sort et paie ; ici on ne fait que
// convertir SON resultat (symboles des rouleaux, numero de la roulette) en un mouvement : jamais de hasard, jamais de gain calcule ici.
// Utilise par casino-monde.js (les meshes) ; banc outils/essai_casino_monde.mjs.

// les symboles du rouleau, dans l'ordre de la bande dessinee sur la machine (meme liste que SYMBOLES de villa-serveur/ville-casino.js : le banc le verifie)
export const BANDE = ["🍒", "🍋", "🔔", "⭐", "💎", "7️⃣"];
export const rangDuSymbole = (s) => BANDE.indexOf(s);

// la roue europeenne : l'ordre des 37 cases, dans le sens horaire a partir du zero
export const ROUE = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const ROUGES = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const couleurDeCase = (n) => (n === 0 ? "#15803D" : ROUGES.has(n) ? "#B91C1C" : "#111827");
// l'angle (radians, dans le repere du disque) de la case du numero `n` ; -1 si ce n'est pas un numero de roulette
export const rangDuNumero = (n) => (Number.isInteger(n) ? ROUE.indexOf(n) : -1);
export const angleDuNumero = (n) => { const r = rangDuNumero(n); return r < 0 ? NaN : (r / ROUE.length) * Math.PI * 2; };

// ---------------------------------------------------------------- les rouleaux de la machine a sous
export const T_TOUR = 0.09;             // secondes par symbole pendant le tour
export const T_ARRET = [0.9, 1.4, 1.9]; // secondes apres l'arrivee du resultat : chaque rouleau s'arrete l'un apres l'autre
export const T_FIN_MACHINE = T_ARRET[2] + 0.45;
// la position (en nombre de symboles, modulo BANDE.length) du rouleau `i` : il tourne vite tant qu'on attend le serveur, puis s'arrete sur `cible`
// t : secondes depuis le lancement ; tRes : secondes ecoulees depuis le lancement quand le resultat est arrive (null = pas encore) ; cible : rang du symbole.
export function positionRouleau(i, t, tRes, cible) {
  const N = BANDE.length;
  const vitesse = 1 / T_TOUR;
  if (tRes == null || !(cible >= 0)) return (t * vitesse + i * 1.7) % N;
  const arret = tRes + T_ARRET[Math.min(i, T_ARRET.length - 1)];
  if (t >= arret) return cible;
  // avant l'arret : on continue, puis on ralentit sur la derniere seconde pour tomber sur la cible (aucun saut visible)
  const reste = arret - t;
  const lent = Math.min(1, reste / 0.45);                       // 1 = pleine vitesse, 0 = arret
  const pos = cible - reste * vitesse * lent * 0.5;             // distance restante a parcourir, proportionnelle a la vitesse
  return ((pos % N) + N) % N;
}

// ---------------------------------------------------------------- la bille de la roulette
export const T_BILLE = 3.2;             // secondes entre l'arrivee du resultat et l'arret de la bille
// l'angle LOCAL de la bille (dans le repere du disque tournant) : elle tourne dans le sens inverse en ralentissant, puis se pose dans la case du numero
export function angleBille(tDepuisRes, numero) {
  const cible = angleDuNumero(numero);
  if (!Number.isFinite(cible)) return NaN;
  if (tDepuisRes >= T_BILLE) return cible;
  const k = Math.max(0, 1 - tDepuisRes / T_BILLE);              // 1 -> 0
  const tours = 4;                                              // nombre de tours restants au debut
  return cible - Math.PI * 2 * tours * k * k;                  // vitesse proportionnelle a k : elle ralentit jusqu'a l'arret exact sur la case
}
// avant le resultat : la bille tourne en continu
export const angleBilleAttente = (t) => -t * 7;
