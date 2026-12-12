// Les questions de la bibliotheque de l'Institut Horizon et du concours de maths : tirees au sort par le SERVEUR, qui garde
// la bonne reponse (le navigateur ne recoit que l'enonce et les 4 choix). Des questions FABRIQUEES (les nombres
// changent a chaque fois : on ne peut pas apprendre les reponses par coeur) et quelques questions de cours.
// Matieres : maths, reseau, signal, algo (structures de donnees), anglais, automatique, culture.

const ent = (a, b, r = Math.random) => a + Math.floor(r() * (b - a + 1));
const melanger = (t, r = Math.random) => { for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; } return t; };

// 4 choix : la bonne reponse et 3 voisines plausibles, toutes differentes.
function choixNombres(bonne, voisins, r) {
  const set = new Set([String(bonne)]);
  for (const v of voisins) { if (set.size >= 4) break; if (v !== bonne && Number.isFinite(v)) set.add(String(v)); }
  let k = 1;
  while (set.size < 4) { set.add(String(bonne + k * (r() < 0.5 ? -1 : 1) * Math.max(1, Math.round(Math.abs(bonne) * 0.1)))); k++; }
  return melanger([...set], r);
}
const qcm = (matiere, q, bonne, mauvaises, r, aide = "") => ({ matiere, q, choix: melanger([bonne, ...mauvaises.slice(0, 3)], r), reponse: bonne, aide });
const qnum = (matiere, q, bonne, voisins, r, aide = "") => ({ matiere, q, choix: choixNombres(bonne, voisins, r), reponse: String(bonne), aide });

// ---------------------------------------------------------------- maths
const MATHS = [
  (r) => { const a = ent(12, 99, r); const b = ent(12, 99, r); return qnum("maths", `${a} × ${b} = ?`, a * b, [a * b + 10, a * b - 10, a * (b + 1), (a + 1) * b], r); },
  (r) => { const a = ent(2, 12, r); const x = ent(-9, 15, r); const b = ent(-20, 20, r); return qnum("maths", `Résoudre : ${a}x ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${a * x + b}. x = ?`, x, [x + 1, x - 1, -x, x + 2], r); },
  (r) => { const a = ent(2, 9, r); const n = ent(2, 5, r); return qcm("maths", `Dérivée de f(x) = ${a}x^${n} ?`, `${a * n}x^${n - 1}`.replace("x^1", "x"), [`${a}x^${n - 1}`.replace("x^1", "x"), `${a * n}x^${n}`, `${a * (n - 1)}x^${n - 1}`.replace("x^1", "x")], r); },
  (r) => { const p = ent(1, 9, r) * 5; const v = ent(2, 40, r) * 100; return qnum("maths", `${p} % de ${v} = ?`, (p * v) / 100, [(p * v) / 1000, (p * v) / 100 + 50, (p * v) / 50, v - (p * v) / 100], r); },
  (r) => { const a = ent(1, 9, r); const b = ent(1, 9, r); const c = ent(1, 9, r); const d = ent(1, 9, r); return qnum("maths", `Déterminant de la matrice [[${a}, ${b}], [${c}, ${d}]] ?`, a * d - b * c, [a * d + b * c, a * c - b * d, a * b - c * d, b * c - a * d], r); },
  (r) => { const u0 = ent(-5, 10, r); const q = ent(2, 7, r); const n = ent(5, 20, r); return qnum("maths", `Suite arithmétique : u₀ = ${u0}, raison ${q}. u${n} = ?`, u0 + n * q, [u0 + (n - 1) * q, u0 + (n + 1) * q, u0 * n * q, n * q], r); },
  (r) => { const n = ent(2, 6, r); return qcm("maths", `Avec ${n} pièces lancées, combien de résultats possibles (pile/face) ?`, String(2 ** n), [String(2 * n), String(n ** 2), String(2 ** n - 1)], r); },
  (r) => { const a = ent(2, 5, r); return qcm("maths", `On lance un dé à 6 faces. Probabilité d’obtenir un nombre ≥ ${Math.min(a, 6)} ?`, `${7 - Math.min(a, 6)}/6`, [`${Math.min(a, 6)}/6`, `${6 - Math.min(a, 6)}/6`, `1/${Math.min(a, 6)}`], r); },
  (r) => { const a = ent(2, 15, r); return qnum("maths", `${a}² + ${a + 1}² = ?`, a * a + (a + 1) ** 2, [2 * a * a, (2 * a + 1) ** 2, a * a + (a + 1) ** 2 + 2], r); },
  (r) => { const b = ent(2, 9, r); const c = ent(1, 20, r); return qnum("maths", `∫ de 0 à ${b} de ${c} dx = ?`, b * c, [b + c, (b * c) / 2, b * c * 2], r); },
  (r) => { const a = ent(1, 9, r); const b = ent(1, 9, r); return qnum("maths", `Limite de (${a}x + ${b}) / x quand x → +∞ ?`, a, [b, a + b, 0], r); },
  (r) => { const x1 = ent(-6, 6, r); let x2 = ent(-6, 6, r); if (x2 === x1) x2++; const s = x1 + x2; const p = x1 * x2; return qnum("maths", `x² ${s > 0 ? "−" : "+"} ${Math.abs(s)}x ${p < 0 ? "−" : "+"} ${Math.abs(p)} = 0 a deux racines. Leur produit ?`, p, [s, -p, -s], r, "Produit des racines = c/a"); },
  (r) => { const n = ent(3, 8, r); return qnum("maths", `${n}! = ?`, [1, 1, 2, 6, 24, 120, 720, 5040, 40320][n], [n * n, 2 ** n, [1, 1, 2, 6, 24, 120, 720, 5040, 40320][n - 1]], r); },
];

// ---------------------------------------------------------------- reseau (NetAcad)
const RESEAU = [
  (r) => { const n = ent(1, 255, r); return qnum("reseau", `${n.toString(2).padStart(8, "0")} en décimal ?`, n, [n + 1, n - 1, n ^ 1, n + 16], r); },
  (r) => { const n = ent(16, 255, r); return qcm("reseau", `${n} en hexadécimal ?`, n.toString(16).toUpperCase(), [(n + 1).toString(16).toUpperCase(), (n ^ 16).toString(16).toUpperCase(), (n - 1).toString(16).toUpperCase()], r); },
  (r) => { const p = ent(22, 30, r); return qnum("reseau", `Combien d’hôtes utilisables dans un réseau /${p} ?`, 2 ** (32 - p) - 2, [2 ** (32 - p), 2 ** (32 - p) - 1, 2 ** (31 - p)], r, "2^(32 − préfixe) − 2"); },
  (r) => { const [svc, port, faux] = [["HTTP", 80, [8080, 443, 21]], ["HTTPS", 443, [80, 22, 8443]], ["SSH", 22, [23, 21, 443]], ["DNS", 53, [67, 25, 110]], ["Telnet", 23, [22, 21, 25]], ["SMTP", 25, [110, 143, 53]], ["FTP (commandes)", 21, [20, 22, 69]]][ent(0, 6, r)]; return qcm("reseau", `Port par défaut de ${svc} ?`, String(port), faux.map(String), r); },
  (r) => { const [c, n] = [["Physique", 1], ["Liaison de données", 2], ["Réseau", 3], ["Transport", 4], ["Session", 5], ["Présentation", 6], ["Application", 7]][ent(0, 6, r)]; return qcm("reseau", `Modèle OSI : numéro de la couche « ${c} » ?`, String(n), ["1", "2", "3", "4", "5", "6", "7"].filter((x) => x !== String(n)).slice(ent(0, 3, r)), r); },
  (r) => qcm("reseau", "Quel protocole attribue automatiquement les adresses IP ?", "DHCP", ["DNS", "ARP", "ICMP"], r),
  (r) => qcm("reseau", "ARP sert à trouver…", "l’adresse MAC à partir de l’IP", ["l’IP à partir du nom", "la passerelle par défaut", "le masque de sous-réseau"], r),
  (r) => { const p = ent(24, 30, r); const masque = (k) => `255.255.255.${(0xFF << (32 - k)) & 255}`; return qcm("reseau", `Masque correspondant à /${p} ?`, masque(p), [masque(p === 24 ? 26 : p - 1), masque(p === 30 ? 28 : p + 1), "255.255.0.0"], r); },
  (r) => qcm("reseau", "Dans un câble fibre FTTH, le PB (point de branchement) dessert…", "les logements d’une petite zone", ["tout un quartier depuis le NRO", "le cœur de réseau", "uniquement les entreprises"], r),
  (r) => qcm("reseau", "Quelle commande Cisco enregistre la configuration ?", "copy running-config startup-config", ["write erase", "show running-config", "reload"], r),
];

// ---------------------------------------------------------------- traitement du signal
const SIGNAL = [
  (r) => { const f = ent(2, 40, r) * 100; return qnum("signal", `Un signal a une fréquence max de ${f} Hz. Fréquence d’échantillonnage minimale (Shannon) en Hz ?`, 2 * f, [f, f / 2, 4 * f], r, "fe ≥ 2 fmax"); },
  (r) => { const f = [50, 100, 200, 250, 500, 1000][ent(0, 5, r)]; return qcm("signal", `Période d’un signal de ${f} Hz ?`, `${1000 / f} ms`, [`${f} ms`, `${2000 / f} ms`, `${1000 / f / 2} ms`], r); },
  (r) => { const k = ent(1, 4, r); return qnum("signal", `Un gain de puissance de ×${10 ** k} vaut combien de dB ?`, 10 * k, [20 * k, k, 100 * k], r, "10·log10(P)"); },
  (r) => qcm("signal", "La transformée de Fourier d’un signal donne…", "son spectre (fréquences)", ["sa dérivée", "son énergie seule", "sa période"], r),
  (r) => qcm("signal", "Un filtre passe-bas…", "laisse passer les basses fréquences", ["coupe les basses fréquences", "amplifie tout", "ne laisse passer qu’une fréquence"], r),
];

// ---------------------------------------------------------------- algo et structures de donnees
const ALGO = [
  (r) => qcm("algo", "Une pile (stack) fonctionne en…", "LIFO (dernier entré, premier sorti)", ["FIFO", "par priorité", "au hasard"], r),
  (r) => qcm("algo", "Une file (queue) fonctionne en…", "FIFO (premier entré, premier sorti)", ["LIFO", "par ordre alphabétique", "par taille"], r),
  (r) => qcm("algo", "Complexité de la recherche dichotomique dans un tableau trié ?", "O(log n)", ["O(n)", "O(n²)", "O(1)"], r),
  (r) => qcm("algo", "Complexité du tri à bulles (pire cas) ?", "O(n²)", ["O(n log n)", "O(n)", "O(log n)"], r),
  (r) => { const n = 2 ** ent(4, 10, r); return qnum("algo", `Recherche dichotomique dans ${n} éléments triés : nombre maximal de comparaisons ?`, Math.log2(n) + 1, [n / 2, Math.log2(n) - 1, n], r); },
  (r) => { const a = ent(2, 9, r); const b = ent(2, 9, r); return qnum("algo", `s = 0 ; pour i de 1 à ${a} : s = s + ${b}. Que vaut s ?`, a * b, [a + b, a * b + b, (a - 1) * b], r); },
  (r) => qcm("algo", "Dans une liste chaînée, chaque élément contient…", "une valeur et un pointeur vers le suivant", ["seulement une valeur", "un index fixe", "deux tableaux"], r),
  (r) => { const h = ent(2, 6, r); return qnum("algo", `Nombre maximal de nœuds d’un arbre binaire de hauteur ${h} (racine = hauteur 0) ?`, 2 ** (h + 1) - 1, [2 ** h, 2 ** (h + 1), 2 * h + 1], r); },
];

// ---------------------------------------------------------------- automatique
const AUTO = [
  (r) => qcm("auto", "Un système du 1er ordre H(p) = K/(1 + τp) atteint 63 % de sa valeur finale au bout de…", "τ", ["2τ", "3τ", "τ/2"], r),
  (r) => qcm("auto", "Un système est stable si les pôles de sa fonction de transfert sont…", "à partie réelle strictement négative", ["à partie réelle positive", "nuls", "imaginaires purs"], r),
  (r) => { const k = ent(2, 9, r); return qnum("auto", `H(p) = ${k}/(1 + 2p). Gain statique ?`, k, [k / 2, 2 * k, 1], r); },
  (r) => qcm("auto", "Temps de réponse à 5 % d’un 1er ordre ?", "3τ", ["τ", "5τ", "0,5τ"], r),
];

// ---------------------------------------------------------------- anglais
const MOTS = [["réseau", "network"], ["logiciel", "software"], ["matériel", "hardware"], ["mot de passe", "password"], ["clavier", "keyboard"], ["base de données", "database"], ["lien", "link"], ["télécharger", "download"], ["sauvegarder", "save"], ["imprimante", "printer"], ["mise à jour", "update"], ["fichier", "file"], ["écran", "screen"], ["souris", "mouse"], ["navigateur", "browser"]];
const ANGLAIS = [
  (r) => { const i = ent(0, MOTS.length - 1, r); const faux = melanger(MOTS.filter((_, k) => k !== i), r).slice(0, 3).map((m) => m[1]); return qcm("anglais", `« ${MOTS[i][0]} » en anglais ?`, MOTS[i][1], faux, r); },
  (r) => qcm("anglais", "Complete: « She ___ to school every day. »", "goes", ["go", "going", "gone"], r),
  (r) => qcm("anglais", "Past simple of « write » ?", "wrote", ["writed", "written", "writes"], r),
  (r) => qcm("anglais", "« I have been studying ___ two hours. »", "for", ["since", "during", "from"], r),
];

// ---------------------------------------------------------------- culture (numerique et culture generale)
const CULTURE = [
  (r) => qcm("culture", "Que signifie l’acronyme TIC ?", "Technologies de l’information et de la communication", ["Techniques informatiques connectées", "Transmission internet câblée", "Traitement intelligent des calculs"], r),
  (r) => qcm("culture", "Combien d’octets dans un kilooctet (usage courant) ?", "1 000", ["100", "10 000", "1 000 000"], r),
  (r) => qcm("culture", "Que veut dire « Wi-Fi » dans l’usage courant ?", "Un réseau sans fil local", ["Un câble très rapide", "Un type de mémoire", "Un langage de programmation"], r),
  (r) => qcm("culture", "Quelle planète est la plus proche du Soleil ?", "Mercure", ["Vénus", "Mars", "Jupiter"], r),
  (r) => qcm("culture", "Quel est le plus grand océan du monde ?", "Le Pacifique", ["L’Atlantique", "L’océan Indien", "L’Arctique"], r),
];

export const MATIERES = {
  maths: { nom: "Maths", emoji: "📐", liste: MATHS },
  reseau: { nom: "Réseau", emoji: "🌐", liste: RESEAU },
  signal: { nom: "Signal", emoji: "📡", liste: SIGNAL },
  algo: { nom: "Algo & structures", emoji: "🧱", liste: ALGO },
  auto: { nom: "Automatique", emoji: "⚙️", liste: AUTO },
  anglais: { nom: "Anglais", emoji: "🇬🇧", liste: ANGLAIS },
  culture: { nom: "Culture CI", emoji: "🇨🇮", liste: CULTURE },
};

// Une question : { matiere, q, choix[4], reponse, aide }. « r » : un tirage (Math.random par defaut).
export function question(matiere = "maths", r = Math.random) {
  const m = MATIERES[matiere] || MATIERES.maths;
  for (let essai = 0; essai < 5; essai++) {
    const q = m.liste[Math.floor(r() * m.liste.length)](r);
    if (q && q.choix.length === 4 && new Set(q.choix).size === 4 && q.choix.includes(q.reponse)) return q;
  }
  return qcm("maths", "2 + 2 = ?", "4", ["3", "5", "22"], r);
}
// Ce que le navigateur recoit (sans la reponse).
export const vueQuestion = (q, id) => ({ id, matiere: q.matiere, q: q.q, choix: q.choix });
