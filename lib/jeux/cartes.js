// Huit americain (jeu de 52 cartes), 2 a 4 joueurs, arbitre par le serveur de la villa.
// On pose une carte de la meme couleur ou de la meme valeur que celle du talon. Le 8 change la couleur,
// le 2 fait piocher deux cartes au suivant (qui passe son tour), le valet fait passer, l'as change de sens.
// Le premier qui n'a plus de cartes gagne. Chacun ne voit que SA main.
export const NOM = "Huit américain";
export const MIN = 2;
export const MAX = 4;
export const VALEURS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "V", "D", "R"];
export const COULEURS = ["p", "c", "k", "t"]; // pique, coeur, carreau, trefle
const couleurDe = (c) => c.slice(-1);
const valeurDe = (c) => c.slice(0, -1);

function paquet(hasard) {
  const p = [];
  for (const v of VALEURS) for (const c of COULEURS) p.push(v + c);
  for (let i = p.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

export function nouvelle(n, hasard = Math.random) {
  const pioche = paquet(hasard);
  const k = n === 2 ? 7 : 5;
  const mains = Array.from({ length: n }, () => pioche.splice(0, k));
  // la premiere carte du talon n'est pas speciale
  let i = pioche.findIndex((c) => !["8", "2", "V", "A"].includes(valeurDe(c)));
  if (i < 0) i = 0;
  const talon = pioche.splice(i, 1);
  return { mains, pioche, talon, couleur: couleurDe(talon[0]), tour: 0, sens: 1, aPioche: false, dernier: null, fin: null, sortis: [] };
}

export const jouable = (etat, c) => valeurDe(c) === "8" || couleurDe(c) === etat.couleur || valeurDe(c) === valeurDe(etat.talon[etat.talon.length - 1]);

function prochain(etat, depuis = etat.tour, pas = 1) {
  let t = depuis;
  const n = etat.mains.length;
  for (let k = 0; k < pas; k++) {
    do { t = (t + etat.sens + n) % n; } while (etat.sortis.includes(t) && etat.sortis.length < n);
  }
  return t;
}

function piocher(e, j, nombre) {
  for (let k = 0; k < nombre; k++) {
    if (!e.pioche.length) {
      if (e.talon.length <= 1) return;
      const dessus = e.talon.pop();
      e.pioche = e.talon.sort(() => Math.random() - 0.5);
      e.talon = [dessus];
    }
    e.mains[j].push(e.pioche.pop());
  }
}

export function jouer(etat, joueur, action) {
  if (etat.fin) throw new Error("La partie est finie.");
  if (joueur !== etat.tour) throw new Error("Ce n’est pas votre tour.");
  const e = structuredClone(etat);
  const main = e.mains[joueur];
  if (action?.type === "poser") {
    const c = String(action.carte || "");
    if (!main.includes(c)) throw new Error("Vous n’avez pas cette carte.");
    if (!jouable(e, c)) throw new Error("Cette carte ne va pas sur le talon.");
    main.splice(main.indexOf(c), 1);
    e.talon.push(c);
    const v = valeurDe(c);
    e.couleur = v === "8" && COULEURS.includes(action.couleur) ? action.couleur : couleurDe(c);
    e.dernier = { joueur, carte: c, couleur: e.couleur };
    e.aPioche = false;
    if (!main.length) {
      e.fin = { gagnant: joueur, raison: "Plus de cartes en main !" };
      return e;
    }
    const actifs = e.mains.length - e.sortis.length;
    if (v === "A" && actifs > 2) e.sens = -e.sens;
    if (v === "2") {
      const cible = prochain(e);
      piocher(e, cible, 2);
      e.dernier.pioche2 = cible;
      e.tour = prochain(e, e.tour, 2);
    } else if (v === "V" || (v === "A" && actifs === 2)) {
      e.tour = prochain(e, e.tour, 2);
      e.dernier.saute = true;
    } else {
      e.tour = prochain(e);
    }
    return e;
  }
  if (action?.type === "piocher") {
    if (e.aPioche) throw new Error("Vous avez déjà pioché : posez ou passez.");
    piocher(e, joueur, 1);
    e.aPioche = true;
    e.dernier = { joueur, pioche: true };
    return e;
  }
  if (action?.type === "passer") {
    if (!e.aPioche) throw new Error("Piochez d’abord une carte.");
    e.aPioche = false;
    e.dernier = { joueur, passe: true };
    e.tour = prochain(e);
    return e;
  }
  throw new Error("Action inconnue.");
}

export function abandon(etat, joueur) {
  const e = structuredClone(etat);
  if (e.fin || e.sortis.includes(joueur)) return e;
  e.sortis.push(joueur);
  e.pioche.push(...e.mains[joueur]);
  e.mains[joueur] = [];
  const restants = e.mains.map((_, j) => j).filter((j) => !e.sortis.includes(j));
  if (restants.length === 1) e.fin = { gagnant: restants[0], raison: "Les autres joueurs sont partis." };
  else if (e.tour === joueur) { e.tour = prochain(e); e.aPioche = false; }
  return e;
}

// Chacun ne voit que sa main ; des autres, seulement le nombre de cartes.
export function vue(etat, joueur) {
  return {
    talon: etat.talon.slice(-3), couleur: etat.couleur, tour: etat.tour, sens: etat.sens, aPioche: etat.aPioche,
    dernier: etat.dernier, fin: etat.fin, sortis: etat.sortis, pioche: etat.pioche.length,
    nombres: etat.mains.map((m) => m.length),
    main: joueur !== null && joueur !== undefined && etat.mains[joueur] ? etat.mains[joueur] : null,
  };
}

export function auto(etat, joueur) {
  const c = etat.mains[joueur].find((x) => jouable(etat, x));
  if (c) {
    const compte = {};
    for (const x of etat.mains[joueur]) compte[couleurDe(x)] = (compte[couleurDe(x)] || 0) + 1;
    const favorite = Object.entries(compte).sort((a, b) => b[1] - a[1])[0]?.[0] || "c";
    return jouer(etat, joueur, { type: "poser", carte: c, couleur: favorite });
  }
  return jouer(etat, joueur, { type: etat.aPioche ? "passer" : "piocher" });
}
