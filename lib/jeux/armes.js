// Les ARMES de la ville, facon GTA V (regles PARTAGEES : le serveur decide de tout, le navigateur ne fait que dessiner et
// afficher). Quatre armes que le braqueur debloque en reussissant des braquages, et l'arsenal de la police qui monte avec
// les etoiles. Le jeu reste tout public : les degats sont un « indicateur d'etat » (K.-O. ou arrestation, jamais de sang),
// et seuls les policiers en service et les recherches se tirent dessus.
//
// Ce qui rend le tir « vivant » (comme dans GTA V) :
//   - la dispersion grandit quand on COURT, quand on tire d'une VOITURE et quand on tire en RAFALE (le « bloom » retombe
//     des qu'on arrete) ;
//   - les degats baissent avec la DISTANCE (surtout le fusil a pompe : 7 plombs qui s'ecartent) ;
//   - chaque arme a un RECUL (la camera donne un coup) et un rechargement propre (R recharge a la main) ;
//   - la police tire en RAFALES, de plus en plus juste, change d'arme selon la distance (pompe a bout portant).

// ---------------------------------------------------------------- le catalogue
// degats : points d'« etat » retires a un joueur touche (sur 100) ; vehicule : points retires a une voiture (sur 100) ;
// dispersion : cone en radians a l'arret ; bloom : ce qu'ajoute chaque tir consecutif (plafonne a bloomMax) ;
// plombs : balles par coup (fusil a pompe) ; auto : maintenir la touche tire en continu ; debloque : braquages reussis requis.
export const ARMES = {
  pistolet: { id: "pistolet", nom: "Pistolet", emoji: "🔫", chargeur: 12, rechargeMs: 1500, cadenceMs: 330, degats: [9, 15], vehicule: [3, 6], dispersion: 0.034, bloom: 0.005, bloomMax: 0.03, recul: 0.012, portee: 95, vitesse: 95, plombs: 1, auto: false, debloque: 0, aide: "Précis, fiable. Votre arme de départ." },
  mitraillette: { id: "mitraillette", nom: "Mitraillette", emoji: "🔫", chargeur: 30, rechargeMs: 2000, cadenceMs: 105, degats: [5, 8], vehicule: [2, 4], dispersion: 0.05, bloom: 0.007, bloomMax: 0.07, recul: 0.02, portee: 80, vitesse: 100, plombs: 1, auto: true, debloque: 2, aide: "Rafale rapide, mais elle monte : tirez par petites salves." },
  pompe: { id: "pompe", nom: "Fusil à pompe", emoji: "💥", chargeur: 6, rechargeMs: 2600, cadenceMs: 820, degats: [4, 7], vehicule: [1, 2], dispersion: 0.12, bloom: 0, bloomMax: 0, recul: 0.05, portee: 38, vitesse: 85, plombs: 7, auto: false, debloque: 4, aide: "7 plombs : dévastateur de près, inutile de loin." },
  carabine: { id: "carabine", nom: "Carabine", emoji: "🎯", chargeur: 30, rechargeMs: 2300, cadenceMs: 150, degats: [8, 12], vehicule: [3, 5], dispersion: 0.024, bloom: 0.004, bloomMax: 0.04, recul: 0.026, portee: 115, vitesse: 135, plombs: 1, auto: true, debloque: 7, aide: "Longue portée et précise. Pour les grands braqueurs." },
};
export const ORDRE_ARMES = ["pistolet", "mitraillette", "pompe", "carabine"];
export const ARME_DEFAUT = "pistolet";
export const arme = (id) => ARMES[id] || ARMES[ARME_DEFAUT];

// les armes qu'un joueur a debloquees selon ses braquages reussis
export const armesDebloquees = (braquages) => ORDRE_ARMES.filter((id) => (braquages || 0) >= ARMES[id].debloque);
// l'arme choisie si elle est permise, sinon la meilleure disponible (le serveur ne croit jamais le navigateur)
export const armeChoisie = (braquages, choix) => (armesDebloquees(braquages).includes(choix) ? choix : ARME_DEFAUT);
// la prochaine arme a debloquer (pour afficher « encore 2 braquages »), ou null
export function prochaineArme(braquages) {
  const n = braquages || 0;
  const id = ORDRE_ARMES.find((k) => ARMES[k].debloque > n);
  return id ? { id, reste: ARMES[id].debloque - n } : null;
}

// ---------------------------------------------------------------- la precision
// `bloom` : le recul cumule des tirs rapproches (retombe de BLOOM_RETOMBE par seconde) ; `vitesse` : m/s de l'tireur ;
// `enVoiture` : tirer par la vitre est bien moins precis (comme dans GTA V : « drive-by »).
export const BLOOM_RETOMBE = 0.09;
export function dispersion(a, { vitesse = 0, enVoiture = false, bloom = 0, visee = false } = {}) {
  const base = a.dispersion;
  const course = 1 + Math.min(1.2, vitesse / 7) * 0.9;            // a la course : jusqu'a x2 (a l'arret, rien)
  const voiture = enVoiture ? 1.9 : 1;
  const mire = visee ? 0.6 : 1;                                   // (l'arme epaulee, quand le navigateur la propose)
  return (base * course * voiture * mire) + Math.min(a.bloomMax, bloom);
}
// le bloom apres un tir (et apres un temps de repos dt secondes)
export const bloomApresTir = (a, bloom) => Math.min(a.bloomMax, bloom + a.bloom);
export const bloomApresRepos = (bloom, dt) => Math.max(0, bloom - BLOOM_RETOMBE * dt);

// ---------------------------------------------------------------- les degats
// la distance affaiblit le tir : plein jusqu'a la moitie de la portee, puis 45 % a la portee maximale
export function facteurDistance(a, d) {
  const demi = a.portee * 0.5;
  if (d <= demi) return 1;
  return Math.max(0.45, 1 - 0.55 * Math.min(1, (d - demi) / (a.portee - demi)));
}
// tirage entre deux bornes ; `hasard` pour les essais deterministes
const entre = (lo, hi, hasard) => lo + Math.floor(hasard() * (hi - lo + 1));
// cible : "corps" | "vehicule" -> points retires (au moins 1)
export function degats(a, cible, distance = 0, hasard = Math.random) {
  const [lo, hi] = cible === "vehicule" ? a.vehicule : a.degats;
  return Math.max(1, Math.round(entre(lo, hi, hasard) * facteurDistance(a, distance)));
}

// ---------------------------------------------------------------- l'arsenal de la police (selon les etoiles)
// rafale : { n : tirs par salve, pause : ms entre deux salves, entre : ms entre deux tirs d'une salve } ;
// justesse : 0..1 (1 = ne rate presque jamais ; la police ne tire JAMAIS pour tuer : voir le mode de tir dans poursuite.js)
export const POLICE_ARSENAL = [
  null,
  { arme: "pistolet", rafale: { n: 1, pause: 1800, entre: 0 }, justesse: 0.45 },       // ★ : sommation, pistolet
  { arme: "pistolet", rafale: { n: 2, pause: 1500, entre: 260 }, justesse: 0.55 },     // ★★ : deux balles d'affilee
  { arme: "mitraillette", rafale: { n: 4, pause: 1300, entre: 120 }, justesse: 0.62 },  // ★★★ : mitraillettes
  { arme: "carabine", rafale: { n: 5, pause: 1000, entre: 150 }, justesse: 0.72 },     // ★★★★ : carabines
  { arme: "carabine", rafale: { n: 6, pause: 800, entre: 130 }, justesse: 0.8 },       // ★★★★★ : unites lourdes
];
// l'arme tenue selon la distance : a bout portant (moins de 16 m), les unites de 4★ et plus sortent le fusil a pompe
export function armePolice(etoiles, distance) {
  const e = Math.max(1, Math.min(5, etoiles || 1));
  const p = POLICE_ARSENAL[e];
  const id = e >= 4 && distance < 16 ? "pompe" : p.arme;
  return { arme: ARMES[id], rafale: p.rafale, justesse: p.justesse };
}
// la dispersion d'un tir de police : plus juste avec les etoiles, mais une cible qui roule vite, une unite qui roule et la
// distance l'ecartent (une voiture de police qui fonce tire moins bien qu'une qui s'arrete)
export function dispersionPolice(etoiles, a, { distance = 30, vitesseCible = 0, vitesseUnite = 0, aPied = false } = {}) {
  const p = POLICE_ARSENAL[Math.max(1, Math.min(5, etoiles || 1))];
  const mal = 1 + (1 - p.justesse) * 1.2;                          // 1.24 a 1.66 : le tireur moyen est un peu plus large que le joueur
  const cible = 1 + Math.min(1, vitesseCible / 30) * 0.7;
  const unite = 1 + Math.min(1, vitesseUnite / 30) * (aPied ? 0 : 0.6);
  const lointain = 1 + distance / 90;
  return a.dispersion * mal * cible * unite * lointain;
}
// un agent fait une pause pour recharger apres un chargeur (jamais plus de 3 s)
export const rechargePolice = (a) => Math.min(3000, a.rechargeMs);
