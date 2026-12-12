// Le nom de rue aux encheres : la LOGIQUE, sans reseau ni stockage (le serveur de la villa, villa-serveur/ville-encheres.js,
// la fait tourner ; les bancs d'essai la font tourner avec une horloge qu'ils avancent a la main).
//
// Le cycle d'une rue :
//   ouverte  -> les joueurs encherissent (montants en FCFA REELS) pendant une duree fixe ; chaque offre garde le meilleur
//               montant de chaque joueur ; une offre dans les dernieres minutes prolonge un peu l'enchere.
//   a_payer  -> a la fin, SEUL le meilleur offrant est appele. Il propose le nom de rue ; le filtre refuse les insultes ;
//               l'admin valide a la main. Une fois le nom valide il PEUT payer (jamais avant : on ne paie pas un nom refuse).
//               S'il ne paie pas dans le delai, il prend un impaye et la rue passe au 2e offrant (a SON montant), et ainsi de suite.
//   nommee   -> le paiement est confirme (par le circuit d'achat du site) : le nom s'affiche sur les panneaux de rue et la carte
//               pendant DUREE_NOM_MS, puis la rue redevient libre.
// Aucun argent du jeu : tout se paie en vrai, par lib/achats-jeu.js. Le serveur decide de tout ; le navigateur ne fait que demander.
import { AVENUES, RUES } from "./ville.js";
import { squelette } from "./surs.js";

export const DUREE_MIN_MS = 10 * 60 * 1000;                 // une enchere dure 10 minutes au moins (pour les essais), 7 jours au plus
export const DUREE_MAX_MS = 7 * 24 * 3600 * 1000;
export const DUREE_DEFAUT_MS = 24 * 3600 * 1000;
export const PRIX_DEPART = 5000;                            // FCFA
export const PRIX_MAX = 2000000;
export const PAS_MIN = 500;                                 // une offre bat la precedente d'au moins 500 FCFA (ou 5 %)
export const DELAI_PAIEMENT_MS = 48 * 3600 * 1000;          // le gagnant a 48 h pour faire valider son nom et payer
export const DELAI_APRES_VALIDATION_MS = 24 * 3600 * 1000;  // et au moins 24 h pour payer apres la validation
export const ATTENTE_ADMIN_MAX_MS = 7 * 24 * 3600 * 1000;   // un nom que l'admin n'a pas regarde en 7 jours : on passe au suivant, sans impaye
export const GRACE_PAIEMENT_MS = 4 * 3600 * 1000;          // un paiement lance a temps garde 4 h pour etre confirme par le prestataire
export const PROLONGATION_MS = 2 * 60 * 1000;               // une offre dans les 2 dernieres minutes repousse la fin de 2 minutes
export const PROLONGATIONS_MAX = 10;
export const DUREE_NOM_MS = 30 * 24 * 3600 * 1000;          // le nom reste affiche 30 jours
export const IMPAYES_MAX = 2;                               // 2 impayes : plus d'enchere
export const RUES_EN_TETE_MAX = 3;                          // un joueur ne mene pas plus de 3 encheres a la fois
export const ATTENTE_OFFRE_MS = 4000;                       // une offre toutes les 4 s au plus par joueur
export const NOM_MIN = 3;
export const NOM_MAX = 28;
export const HISTORIQUE_MAX = 40;


// ---------------------------------------------------------------- les rues
export const identifiant = (nom) => String(nom).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// Les rues de la ville (nord-sud) et ses avenues (est-ouest) : chacune peut etre mise aux encheres.
export const LISTE_RUES = [
  ...RUES.map((r) => ({ id: identifiant(r.nom), nom: r.nom, sens: "ns", x: r.x, z0: r.z0, z1: r.z1, l: r.l })),
  ...AVENUES.map((a) => ({ id: identifiant(a.nom), nom: a.nom, sens: "eo", z: a.z, x0: a.x0, x1: a.x1, l: a.l })),
];
export const rueDe = (id) => LISTE_RUES.find((r) => r.id === id) || null;

// ---------------------------------------------------------------- le nom : filtre des insultes
// On compare sans accents, sans majuscules, avec les chiffres et symboles courants remis en lettres, et sans separateurs
// (« m.e.r.d.e », « m3rd3 »). La liste est volontairement courte et claire ; l'admin valide a la main de toute facon.
const MOTS_INTERDITS = [
  "merde", "putain", "pute", "putes", "salope", "salaud", "connard", "connasse", "encule", "enculer", "nique", "niquer", "ntm", "batard", "bordel", "merdique", "merdeux",
  "foutre", "bite", "couille", "chier", "cul", "branleur", "branler", "pd", "pedophile", "pedo", "viol", "violer", "nazi", "hitler", "raciste",
  "negre", "nigger", "nigga", "fuck", "shit", "bitch", "asshole", "cunt", "dick", "pussy", "whore", "slut", "rape", "porn", "porno", "sexe", "terroriste",
  "daesh", "isis", "boko", "kkk", "suicide", "suicider", "gouine", "tapette", "mongol", "debile", "idiot", "imbecile", "cretin", "stupide",
];
const LEETS = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "€": "e", "!": "i", "|": "i", "§": "s" };
export function normaliser(texte) {
  // (le squelette ramene les lettres cyrilliques ou grecques qui ressemblent aux latines et retire les caracteres invisibles :
  //  « mеrde » avec un e cyrillique passait le filtre)
  return squelette(texte).replace(/[0134578@$€!|§]/g, (c) => LEETS[c]).replace(/[^a-z]+/g, "");
}
// Le texte propre d'un nom propose : une ligne, sans balises ni caracteres de controle, espaces normalises.
export const nettoyerNom = (t) => String(t || "").replace(/[\u0000-\u001f\u007f<>"`\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, NOM_MAX);
// { ok, raison } : « ok: false » = refuse tout de suite, sans meme aller chez l'admin
export function verifierNom(texte) {
  const nom = nettoyerNom(texte);
  if (nom.length < NOM_MIN) return { ok: false, raison: `Le nom doit avoir ${NOM_MIN} caractères au moins.`, nom };
  if (!/[\p{L}]{2,}/u.test(nom)) return { ok: false, raison: "Le nom doit contenir des lettres.", nom };
  if (/https?:|www\.|\.com|\.ci\b|\.net|\.org|@[a-z]/i.test(nom)) return { ok: false, raison: "Pas d’adresse internet ni d’adresse e-mail dans un nom de rue.", nom };
  if (/\d{6,}/.test(nom.replace(/[\s.-]/g, ""))) return { ok: false, raison: "Pas de numéro de téléphone dans un nom de rue.", nom };
  const plat = normaliser(nom);
  // les mots entiers (« m.e.r.d.e » : les lettres isolees se recollent) ; un mot court n'est refuse que seul (« computer » n'est pas « pute »)
  const mots = [];
  for (const m of squelette(nom).replace(/[01345@$]/g, (c) => LEETS[c]).split(/[^a-z]+/).filter(Boolean)) {
    if (m.length === 1 && mots.length && mots[mots.length - 1].isole) mots[mots.length - 1].t += m;
    else mots.push({ t: m, isole: m.length === 1 });
  }
  const entiers = new Set(mots.map((m) => m.t));
  for (const mot of MOTS_INTERDITS) {
    if (mot.length <= 5 ? (entiers.has(mot) || entiers.has(`${mot}s`)) : plat.includes(mot)) return { ok: false, raison: "Ce nom n’est pas accepté (mot interdit). Choisissez-en un autre.", nom };
  }
  return { ok: true, nom };
}

// ---------------------------------------------------------------- l'etat
// etat = { encheres: { [rueId]: enchere }, noms: { [rueId]: { texte, membre, auteur, debut, fin } }, impayes: { [membre]: n } }
export const etatVide = () => ({ encheres: {}, noms: {}, impayes: {}, historique: [] });

export const meilleure = (e) => (e.offres || []).reduce((a, o) => (!a || o.montant > a.montant || (o.montant === a.montant && o.t < a.t) ? o : a), null);
export const pasMini = (montant) => Math.max(PAS_MIN, Math.ceil(montant * 0.05 / 100) * 100);
export const offreMini = (e) => { const m = meilleure(e); return m ? m.montant + pasMini(m.montant) : e.depart; };
const note = (etat, texte, t) => { etat.historique.push({ t, texte }); if (etat.historique.length > HISTORIQUE_MAX) etat.historique.splice(0, etat.historique.length - HISTORIQUE_MAX); };

// Le joueur mene-t-il deja trop d'encheres ?
export function enTete(etat, membre) {
  return Object.values(etat.encheres).filter((e) => e.statut === "ouverte" && meilleure(e)?.membre === membre).length;
}

// L'admin ouvre l'enchere d'une rue. { ok, raison?, enchere? }
export function ouvrir(etat, rueId, { duree = DUREE_DEFAUT_MS, depart = PRIX_DEPART } = {}, maintenant = Date.now()) {
  if (!rueDe(rueId)) return { ok: false, raison: "Rue inconnue." };
  const cours = etat.encheres[rueId];
  if (cours && (cours.statut === "ouverte" || cours.statut === "a_payer")) return { ok: false, raison: "Cette rue est déjà aux enchères." };
  if (etat.noms[rueId] && etat.noms[rueId].fin > maintenant) return { ok: false, raison: "Cette rue porte déjà un nom (encore valable)." };
  const d = Math.max(DUREE_MIN_MS, Math.min(DUREE_MAX_MS, Math.floor(Number(duree) || DUREE_DEFAUT_MS)));
  const p = Math.max(1000, Math.min(PRIX_MAX, Math.floor(Number(depart) || PRIX_DEPART)));
  const e = { rue: rueId, statut: "ouverte", ouverte_le: maintenant, fin: maintenant + d, depart: p, offres: [], prolongations: 0, tentes: [], courant: null };
  etat.encheres[rueId] = e;
  delete etat.noms[rueId];
  note(etat, `Enchère ouverte : ${rueDe(rueId).nom} (départ ${Number(p).toLocaleString("fr-FR")} FCFA)`, maintenant);
  return { ok: true, enchere: e };
}

// Une offre. nomJoueur = le pseudo (affiche). { ok, raison?, prolonge? }
export function encherir(etat, rueId, membre, nomJoueur, montant, maintenant = Date.now(), dernieresOffres = null) {
  const e = etat.encheres[rueId];
  if (!e || e.statut !== "ouverte" || e.fin <= maintenant) return { ok: false, raison: "Cette enchère n’est pas ouverte." };
  if ((etat.impayes[membre] || 0) >= IMPAYES_MAX) return { ok: false, raison: "Vous avez laissé deux enchères gagnées sans les payer : vous ne pouvez plus enchérir." };
  const m = Math.floor(Number(montant));
  if (!Number.isFinite(m) || m <= 0) return { ok: false, raison: "Montant invalide." };
  if (m > PRIX_MAX) return { ok: false, raison: `Offre maximum : ${PRIX_MAX.toLocaleString("fr-FR")} FCFA.` };
  const mini = offreMini(e);
  if (m < mini) return { ok: false, raison: `Offre minimum : ${mini.toLocaleString("fr-FR")} FCFA.` };
  const tete = meilleure(e);
  if (tete?.membre === membre) return { ok: false, raison: "Vous menez déjà cette enchère." };
  if (dernieresOffres && maintenant - (dernieresOffres.get(membre) || 0) < ATTENTE_OFFRE_MS) return { ok: false, raison: "Patientez quelques secondes entre deux offres." };
  if (enTete(etat, membre) >= RUES_EN_TETE_MAX) return { ok: false, raison: `Vous menez déjà ${RUES_EN_TETE_MAX} enchères : une victoire se paie en vrai argent.` };
  e.offres = e.offres.filter((o) => o.membre !== membre);          // un joueur n'a qu'une offre : sa meilleure, la derniere
  e.offres.push({ membre, nom: String(nomJoueur || "Joueur").slice(0, 24), montant: m, t: maintenant });
  dernieresOffres?.set(membre, maintenant);
  let prolonge = false;
  if (e.fin - maintenant <= PROLONGATION_MS && e.prolongations < PROLONGATIONS_MAX) { e.fin += PROLONGATION_MS; e.prolongations++; prolonge = true; }
  return { ok: true, prolonge, tete: tete && tete.membre !== membre ? tete : null };
}

// Appelle le prochain offrant (le meilleur de ceux qui n'ont pas deja ete appeles). Renvoie l'evenement ou null s'il n'y en a plus.
function appelerSuivant(etat, e, maintenant) {
  const deja = new Set(e.tentes);
  const prochain = [...e.offres].filter((o) => !deja.has(o.membre) && (etat.impayes[o.membre] || 0) < IMPAYES_MAX)
    .sort((a, b) => b.montant - a.montant || a.t - b.t)[0];
  if (!prochain) {
    e.statut = "close"; e.courant = null;
    note(etat, `${rueDe(e.rue).nom} : aucun gagnant (la rue redevient libre)`, maintenant);
    return { type: "sans-gagnant", rue: e.rue };
  }
  e.tentes.push(prochain.membre);
  e.statut = "a_payer";
  e.courant = { membre: prochain.membre, nom: prochain.nom, montant: prochain.montant, echeance: maintenant + DELAI_PAIEMENT_MS, depuis: maintenant, nomRue: { statut: "aucun", texte: "", raison: "", essais: 0 }, paiement: null };
  note(etat, `${rueDe(e.rue).nom} : ${prochain.nom} doit payer ${Number(prochain.montant).toLocaleString("fr-FR")} FCFA`, maintenant);
  return { type: "gagnant", rue: e.rue, membre: prochain.membre, nom: prochain.nom, montant: prochain.montant, echeance: e.courant.echeance, rang: e.tentes.length };
}

// Fait avancer le temps : fin des encheres, delais de paiement depasses. Renvoie la liste des evenements (pour les messages).
// Appele a chaque action, a l'entree d'un joueur et par l'alarme. Sans effet si rien n'est du.
export function avancer(etat, maintenant = Date.now()) {
  const evenements = [];
  for (const e of Object.values(etat.encheres)) {
    if (e.statut === "ouverte" && e.fin <= maintenant) {
      evenements.push({ type: "fin", rue: e.rue });
      if (e.offres.length) evenements.push(appelerSuivant(etat, e, maintenant));
      else { e.statut = "close"; note(etat, `${rueDe(e.rue).nom} : enchère terminée sans offre`, maintenant); evenements.push({ type: "sans-offre", rue: e.rue }); }
    }
    // le gagnant courant n'a pas paye a temps (un nom en attente de l'admin suspend le delai, jusqu'a ATTENTE_ADMIN_MAX_MS)
    let garde = 0;
    while (e.statut === "a_payer" && e.courant && garde++ < 20) {
      const c = e.courant;
      if (c.paiement && maintenant < c.echeance + GRACE_PAIEMENT_MS) break;     // un paiement est lance : le circuit d'achat tranche (payer / echouer)
      const attenteAdmin = c.nomRue.statut === "attente";
      if (attenteAdmin && maintenant - (c.nomRue.depuis || c.depuis) > ATTENTE_ADMIN_MAX_MS) {
        evenements.push({ type: "admin-trop-long", rue: e.rue, membre: c.membre });
        evenements.push(appelerSuivant(etat, e, maintenant));    // pas de la faute du joueur : pas d'impaye
        continue;
      }
      if (attenteAdmin || c.echeance > maintenant) break;
      etat.impayes[c.membre] = (etat.impayes[c.membre] || 0) + 1;
      evenements.push({ type: "impaye", rue: e.rue, membre: c.membre, nom: c.nom, montant: c.montant, impayes: etat.impayes[c.membre] });
      note(etat, `${rueDe(e.rue).nom} : ${c.nom} n’a pas payé`, maintenant);
      evenements.push(appelerSuivant(etat, e, maintenant));
    }
  }
  // un nom qui expire libere la rue
  for (const [id, n] of Object.entries(etat.noms)) if (n.fin <= maintenant) { delete etat.noms[id]; evenements.push({ type: "nom-expire", rue: id }); }
  return evenements.filter(Boolean);
}

// Le gagnant propose le nom de sa rue. { ok, raison?, statut: "attente" | "refuse" }
export function proposerNom(etat, rueId, membre, texte, maintenant = Date.now()) {
  avancer(etat, maintenant);
  const e = etat.encheres[rueId];
  const c = e?.statut === "a_payer" ? e.courant : null;
  if (!c || c.membre !== membre) return { ok: false, raison: "Ce n’est pas à vous de nommer cette rue." };
  if (c.paiement) return { ok: false, raison: "Le paiement est déjà lancé." };
  if (c.nomRue.statut === "attente") return { ok: false, raison: "Votre nom attend déjà la validation de l’admin." };
  if (c.nomRue.statut === "ok") return { ok: false, raison: "Votre nom est déjà validé : payez pour l’afficher." };
  if (c.nomRue.essais >= 5) return { ok: false, raison: "Trop de noms refusés : attendez la fin du délai ou contactez l’admin." };
  const v = verifierNom(texte);
  c.nomRue.essais++;
  if (!v.ok) { c.nomRue = { ...c.nomRue, statut: "refuse", texte: v.nom, raison: v.raison, par: "filtre" }; return { ok: false, raison: v.raison, statut: "refuse" }; }
  c.nomRue = { ...c.nomRue, statut: "attente", texte: v.nom, raison: "", depuis: maintenant, par: null };
  return { ok: true, statut: "attente", texte: v.nom };
}

// L'admin valide ou refuse le nom en attente. Renvoie { ok, membre?, rue? }
export function jugerNom(etat, rueId, accepte, raison, maintenant = Date.now()) {
  const e = etat.encheres[rueId];
  const c = e?.statut === "a_payer" ? e.courant : null;
  if (!c || c.nomRue.statut !== "attente") return { ok: false, raison: "Aucun nom en attente pour cette rue." };
  if (accepte) {
    c.nomRue = { ...c.nomRue, statut: "ok", raison: "", par: "admin" };
    c.echeance = Math.max(c.echeance, maintenant + DELAI_APRES_VALIDATION_MS);        // au moins 24 h pour payer
    note(etat, `${rueDe(rueId).nom} : nom « ${c.nomRue.texte} » validé`, maintenant);
  } else {
    c.nomRue = { ...c.nomRue, statut: "refuse", raison: String(raison || "Nom refusé par l’admin.").slice(0, 120), par: "admin" };
    c.echeance = Math.max(c.echeance, maintenant + DELAI_APRES_VALIDATION_MS);        // l'admin a pris du temps : le gagnant en retrouve
    note(etat, `${rueDe(rueId).nom} : nom « ${c.nomRue.texte} » refusé`, maintenant);
  }
  return { ok: true, membre: c.membre, rue: rueId, texte: c.nomRue.texte, statut: c.nomRue.statut };
}

// Le gagnant peut-il payer maintenant ? Renvoie { ok, montant, texte } ou { ok:false, raison }.
export function paiementPossible(etat, rueId, membre, maintenant = Date.now()) {
  avancer(etat, maintenant);
  const e = etat.encheres[rueId];
  const c = e?.statut === "a_payer" ? e.courant : null;
  if (!c || c.membre !== membre) return { ok: false, raison: "Cette enchère ne vous attend pas." };
  if (c.nomRue.statut !== "ok") return { ok: false, raison: c.nomRue.statut === "attente" ? "L’admin n’a pas encore validé votre nom." : "Faites d’abord valider un nom de rue." };
  if (c.paiement && c.paiement.statut === "paye") return { ok: false, raison: "Déjà payé." };
  return { ok: true, montant: c.montant, texte: c.nomRue.texte, nomRue: c.nomRue.texte };
}

// Le circuit d'achat annonce : paiement lance (reference), paye, ou echoue/expire.
export function paiementLance(etat, rueId, membre, reference, maintenant = Date.now()) {
  const e = etat.encheres[rueId];
  const c = e?.statut === "a_payer" ? e.courant : null;
  if (!c || c.membre !== membre || c.nomRue.statut !== "ok") return { ok: false };
  c.paiement = { reference, statut: "lance", depuis: maintenant };
  return { ok: true };
}
export function paiementConfirme(etat, rueId, reference, maintenant = Date.now()) {
  const e = etat.encheres[rueId];
  const c = e?.courant;
  if (!e) return { ok: false, raison: "Enchère inconnue.", aRembourser: true };
  if (e.statut === "nommee" && etat.noms[rueId]?.reference === reference) return { ok: true, deja: true };
  if (e.statut !== "a_payer" || !c || !c.paiement || c.paiement.reference !== reference) {
    // le paiement arrive APRES le delai (le joueur a ete remplace) : on ne peut pas lui donner la rue ; a rembourser a la main
    return { ok: false, raison: "Cette enchère n’attend plus ce paiement.", aRembourser: true };
  }
  e.statut = "nommee";
  etat.noms[rueId] = { texte: c.nomRue.texte, membre: c.membre, auteur: c.nom, montant: c.montant, debut: maintenant, fin: maintenant + DUREE_NOM_MS, reference };
  note(etat, `${rueDe(rueId).nom} s’appelle maintenant « ${c.nomRue.texte} » (${c.nom})`, maintenant);
  e.courant = { ...c, paiement: { ...c.paiement, statut: "paye" } };
  return { ok: true, membre: c.membre, texte: c.nomRue.texte };
}
export function paiementEchoue(etat, rueId, reference) {
  const c = etat.encheres[rueId]?.courant;
  if (c?.paiement?.reference === reference && c.paiement.statut === "lance") c.paiement = null;     // il peut reessayer dans le delai
  return { ok: true };
}

// Ce que le navigateur voit : jamais l'identifiant des autres offrants, jamais le detail d'un nom en attente des autres.
export function vuePublique(etat, moi, maintenant = Date.now()) {
  const rues = LISTE_RUES.map((r) => {
    const e = etat.encheres[r.id];
    const nom = etat.noms[r.id];
    const t = e ? meilleure(e) : null;
    const c = e?.statut === "a_payer" ? e.courant : null;
    return {
      id: r.id, nom: r.nom,
      nomChoisi: nom && nom.fin > maintenant ? { texte: nom.texte, auteur: nom.auteur, fin: nom.fin } : null,
      enchere: e && (e.statut === "ouverte" || e.statut === "a_payer") ? {
        statut: e.statut, fin: e.fin, depart: e.depart, offres: e.offres.length, tete: t ? { nom: t.nom, montant: t.montant, moi: t.membre === moi } : null,
        mini: e.statut === "ouverte" ? offreMini(e) : null,
        aPayer: c ? { nom: c.nom, montant: c.montant, echeance: c.echeance, moi: c.membre === moi } : null,
      } : null,
    };
  });
  return { rues, mesImpayes: etat.impayes[moi] || 0 };
}
// Ce que seul le gagnant courant voit de sa rue
export function monDossier(etat, moi) {
  const liste = [];
  for (const e of Object.values(etat.encheres)) {
    const c = e.statut === "a_payer" ? e.courant : null;
    if (c?.membre === moi) liste.push({ rue: e.rue, nomRue: rueDe(e.rue).nom, montant: c.montant, echeance: c.echeance, nom: { ...c.nomRue }, paiement: c.paiement ? { statut: c.paiement.statut } : null });
  }
  return liste;
}
// Les noms affiches sur les panneaux de rue et la carte : { [rueId]: "Nom" }
export function nomsAffiches(etat, maintenant = Date.now()) {
  const sortie = {};
  for (const [id, n] of Object.entries(etat.noms)) if (n.fin > maintenant) sortie[id] = { texte: n.texte, fin: n.fin, auteur: n.auteur };
  return sortie;
}
// Les dates a surveiller (pour l'alarme du serveur)
export function prochaineEcheance(etat) {
  const d = [];
  for (const e of Object.values(etat.encheres)) {
    if (e.statut === "ouverte") d.push(e.fin);
    if (e.statut === "a_payer" && e.courant) {
      const c = e.courant;
      d.push(c.nomRue.statut === "attente" ? (c.nomRue.depuis || c.depuis) + ATTENTE_ADMIN_MAX_MS : c.paiement ? c.echeance + GRACE_PAIEMENT_MS : c.echeance);
    }
  }
  for (const n of Object.values(etat.noms)) d.push(n.fin);
  return d.length ? Math.min(...d) : null;
}
