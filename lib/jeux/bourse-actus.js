// Les ACTUALITES de la bourse : des nouvelles qui font bouger les cours. Toutes les societes sont INVENTEES.
// Une nouvelle sort toutes les ~10 minutes (un " creneau " de 20 ticks), tiree avec la graine secrete du serveur : personne ne peut les
// prevoir. Le cours reagit tout de suite pour moitie, puis finit de bouger en 15 ticks, puis la reaction s'estompe en quelques heures.
// ATTENTION, comme dans la vraie vie, une nouvelle peut etre FAUSSE : une depeche " officielle " est juste 7 fois sur 10, une
// " rumeur " 5 fois sur 10 (et quand elle est fausse le cours va en sens contraire). Suivre les nouvelles sans reflechir ne rapporte
// donc rien (les frais mangent l'avantage) : outils/essai_bourse.mjs le mesure.
// Ce module ne connait pas finance.js (pas de boucle d'imports) : l'appelant passe les identifiants des cibles possibles.

export const CRENEAU = 20;                        // ticks (30 s) par creneau de nouvelles = 10 minutes
export const FENETRE = 40;                        // creneaux regardes en arriere pour sommer les effets (~ 6 h 40)
export const CHANCE_NOUVELLE = 0.85;
export const OFFICIELLE = { chance: 0.55, fiable: 0.7, force: 1.2, nom: "Dépêche officielle", emoji: "📰" };
export const RUMEUR = { fiable: 0.5, force: 0.8, nom: "Rumeur de marché", emoji: "🗣️" };
export const CONTRAIRE = 0.8;                     // une nouvelle fausse pousse le cours en sens contraire, a 80 % de sa force
export const IMMEDIAT = 0.5;                      // part de la reaction deja faite au moment de la parution
export const MONTEE = 15;                         // ticks pour finir de reagir
export const DEMI_VIE = 180;                      // ticks (1 h 30) apres 60 ticks : la reaction s'estompe

const bruit = (k, s) => { const x = Math.sin(k * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };

// {x} est remplace par un pourcentage ; {nom} par le nom de la societe (jeunes pousses)
export const TITRES = {
  cacao: { p: ["Cacao : récolte décevante, les prix montent", "Cacao : forte demande des chocolatiers", "Cacao : les stocks des ports fondent de {x} %"], n: ["Cacao : récolte record, les prix s’effritent", "Cacao : les acheteurs reportent leurs commandes", "Cacao : les stocks gonflent de {x} %"] },
  cafe: { p: ["Café de Man : gelée sur les plantations, l’offre se raréfie", "Café de Man : demande en hausse de {x} %"], n: ["Café de Man : récolte abondante, les prix reculent", "Café de Man : un gros importateur suspend ses achats"] },
  cajou: { p: ["Noix de cajou : nouveau contrat d’exportation", "Noix de cajou : hausse de la demande de {x} %"], n: ["Noix de cajou : les transformateurs en grève", "Noix de cajou : excédent de production"] },
  or: { p: ["Or : tensions sur les marchés, les investisseurs cherchent un refuge", "Or : la monnaie faiblit, l’or brille"], n: ["Or : les taux d’intérêt montent, l’or perd de son attrait", "Or : un gros fonds vend ses lingots"] },
  banque: { p: ["Banque du Plateau : bénéfices en hausse de {x} %", "Banque du Plateau : elle ouvre 12 agences en province"], n: ["Banque du Plateau : hausse des impayés", "Banque du Plateau : une enquête sur ses prêts"] },
  port: { p: ["Port de Soléra Logistics : un nouveau quai de containers", "Port de Soléra Logistics : trafic en hausse de {x} %"], n: ["Port de Soléra Logistics : grève des dockers", "Port de Soléra Logistics : une grue s’effondre, quai fermé"] },
  telecom: { p: ["Lagune Télécom : {x} % d’abonnés en plus", "Lagune Télécom : la fibre arrive dans tout le pays"], n: ["Lagune Télécom : panne géante, des abonnés partent", "Lagune Télécom : une amende du régulateur"] },
  immo: { p: ["Immo Soléra : un quartier entier réservé avant la livraison", "Immo Soléra : les loyers montent de {x} %"], n: ["Immo Soléra : un chantier retardé de huit mois", "Immo Soléra : des locataires en retard de paiement"] },
  tech: { p: ["Horizon Tech : un produit très attendu sort demain", "Horizon Tech : un contrat avec l’État"], n: ["Horizon Tech : une faille de sécurité découverte", "Horizon Tech : un concurrent lance moins cher"] },
  voltaika: { p: ["Voltaïka Motors : une usine géante de batteries ouvre ses portes", "Voltaïka Motors : ses voitures se vendent comme des petits pains (+{x} %)"], n: ["Voltaïka Motors : un rappel de milliers de voitures", "Voltaïka Motors : la production prend du retard"] },
  baobabsearch: { p: ["Baobab Search : ses pubs en ligne rapportent {x} % de plus", "Baobab Search : un nouveau service de cartes ravit les utilisateurs"], n: ["Baobab Search : une amende pour pratiques déloyales", "Baobab Search : des annonceurs réduisent leurs budgets"] },
  cervodor: { p: ["Cervo d’Or : son assistant IA bat tous les records d’utilisateurs", "Cervo d’Or : un énorme contrat avec des banques"], n: ["Cervo d’Or : son IA a répondu n’importe quoi en direct", "Cervo d’Or : les puces coûtent plus cher que prévu"] },
  boussole: { p: ["Boussole Lab : son IA responsable séduit les écoles", "Boussole Lab : des investisseurs misent gros sur la sécurité de l’IA"], n: ["Boussole Lab : un chercheur vedette part chez un concurrent", "Boussole Lab : les dépenses explosent, les clients tardent"] },
  cicoin: { p: ["CiCoin : une grande enseigne accepte le CiCoin", "CiCoin : l’engouement des jeunes investisseurs"], n: ["CiCoin : un portefeuille piraté, la panique gagne", "CiCoin : un influenceur conseille de vendre"] },
  obligation: { p: ["Soléra : la banque centrale baisse ses taux", "Soléra : les obligations d’État très demandées"], n: ["Soléra : l’inflation grimpe, les obligations reculent", "Soléra : l’État emprunte plus que prévu"] },
  indice: { p: ["Bourse de Soléra : le moral des investisseurs est au beau fixe", "Bourse de Soléra : afflux d’argent frais vers les fonds"], n: ["Bourse de Soléra : nervosité avant les résultats", "Bourse de Soléra : des investisseurs se retirent"] },
  pousse: { p: ["{nom} : une grosse commande décroche", "{nom} : un fonds entre à son capital", "{nom} : son produit séduit les premiers clients"], n: ["{nom} : un retard de livraison", "{nom} : un associé fondateur claque la porte", "{nom} : des clients paient en retard"] },
};
const familleDe = (id) => (id.startsWith("pousse:") ? "pousse" : id);

// la nouvelle d'un creneau (ou null). " cibles(tick) " rend les identifiants cotes a ce moment ; " nomDe(id) " le nom d'une societe.
const cache = new Map();
export function nouvelleDuCreneau(s, graine, cibles, nomDe) {
  const cle = `${s}:${graine}`;
  if (cache.has(cle)) return cache.get(cle);
  const g = (graine % 100003) * 0.0137;
  let n = null;
  if (bruit(s, 3.1 + g) < CHANCE_NOUVELLE) {
    const liste = cibles(s * CRENEAU);
    const id = liste[Math.floor(bruit(s, 5.2 + g) * liste.length)];
    const sens = bruit(s, 7.3 + g) < 0.5 ? 1 : -1;
    const officielle = bruit(s, 9.7 + g) < OFFICIELLE.chance;
    const S = officielle ? OFFICIELLE : RUMEUR;
    const vrai = bruit(s, 11.9 + g) < S.fiable;
    const force = (0.02 + 0.035 * bruit(s, 13.3 + g)) * S.force;
    const fam = TITRES[familleDe(id)] || TITRES.indice;
    const modeles = sens > 0 ? fam.p : fam.n;
    const titre = modeles[Math.floor(bruit(s, 15.1 + g) * modeles.length)].replace("{x}", String(Math.round(4 + 14 * bruit(s, 17.7 + g)))).replace("{nom}", nomDe ? nomDe(id) : id);
    n = { slot: s, tick: s * CRENEAU + Math.floor(bruit(s, 19.3 + g) * CRENEAU), id, sens, officielle, source: S.nom, emoji: S.emoji, vrai, force, effet: (vrai ? sens : -sens * CONTRAIRE) * force, titre };
  }
  if (cache.size > 6000) cache.clear();
  cache.set(cle, n);
  return n;
}

// la reaction du cours (en logarithme) a une nouvelle parue il y a " dt " ticks
export function reaction(dt) {
  if (dt < 0) return 0;
  const f = IMMEDIAT + (1 - IMMEDIAT) * Math.min(1, dt / MONTEE);
  return dt > 60 ? f * Math.exp(-(dt - 60) / DEMI_VIE) : f;
}
// la somme des reactions sur un actif a un tick donne (nouvelles des creneaux recents ; les avertissements de faillite n'y comptent pas)
export function effetActus(id, tick, graine, cibles, nomDe) {
  const s1 = Math.floor(tick / CRENEAU);
  let e = 0;
  for (let s = s1 - FENETRE; s <= s1; s++) {
    const n = nouvelleDuCreneau(s, graine, cibles, nomDe);
    if (n && n.id === id && tick >= n.tick) e += n.effet * reaction(tick - n.tick);
  }
  return e;
}
// les dernieres nouvelles parues (de la plus recente a la plus ancienne), jusqu'a " max "
export function dernieresNouvelles(tick, graine, cibles, nomDe, max = 12) {
  const l = [];
  const s1 = Math.floor(tick / CRENEAU);
  for (let s = s1; s > s1 - 60 && l.length < max; s--) {
    const n = nouvelleDuCreneau(s, graine, cibles, nomDe);
    if (n && n.tick <= tick) l.push(n);
  }
  return l.sort((a, b) => b.tick - a.tick);
}
