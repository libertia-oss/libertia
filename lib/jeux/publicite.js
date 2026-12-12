// La publicite payee (en argent du jeu) : des ecrans geants en ville (sur les facades des boulevards) et des bannieres dans le telephone.
// Un joueur redige son annonce (texte court, couleur, emoji), paie la duree choisie ; l'admin la valide (ou la refuse :
// remboursee) depuis son bureau. Une annonce validee tourne avec les autres sur tous les emplacements de son genre.
// Pas d'image (rien a moderer d'autre que le texte), pas de lien vers l'exterieur.

export const GENRES = {
  pancarte: { nom: "Écran géant en ville", emoji: "📺", parJour: 20000 },
  telephone: { nom: "Bannière dans le téléphone", emoji: "📱", parJour: 10000 },
};
export const JOURS_MAX = 14;
export const TEXTE_MAX = 60;
export const ACTIVES_MAX = 40;                     // annonces en cours (validees ou en attente) au plus
export const PAR_JOUEUR = 3;                       // annonces en cours par joueur
export const COULEURS = ["#0E7AE6", "#E8590C", "#2F9E44", "#C2255C", "#7048E8", "#1A1B1E", "#F2B705"];
export const ROTATION_MS = 10000;                  // un ecran change de contenu toutes les 10 s
export const prixPub = (genre, jours) => (GENRES[genre]?.parJour || 0) * Math.max(1, Math.min(JOURS_MAX, Math.floor(jours) || 1));

// le texte d'une annonce : une ligne, sans balises ni caracteres de controle
export const nettoyerPub = (t) => String(t || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, TEXTE_MAX);

// ---------------------------------------------------------------- l'achat en VRAI argent (GeniusPay, FCFA)
// Le prix est fixe ICI, cote serveur : le navigateur ne l'envoie jamais (il ne choisit qu'un emplacement et une duree du catalogue).
// Des durees fixes avec un prix degressif : plus c'est long, moins le jour coute cher. Tous les prix depassent le minimum GeniusPay (200 F).
export const DUREES = [1, 3, 7, 14];
export const PRIX_FCFA = {
  pancarte: { 1: 2000, 3: 5000, 7: 10000, 14: 18000 },
  telephone: { 1: 1000, 3: 2500, 7: 5000, 14: 9000 },
};
export const EMPLACEMENTS = { pancarte: 12, telephone: 12 };   // annonces (payees ou en attente) en meme temps, par genre
export const RESERVATION_MS = 30 * 60 * 1000;                  // l'emplacement est garde 30 min le temps de payer
export const RESERVATION_CONSERVEE_MS = 4 * 3600 * 1000;       // la demande reste 4 h : un paiement tardif (confirme avant 3 h) peut encore etre honore
// prix en FCFA ; 0 si l'emplacement ou la duree n'est pas au catalogue (cle venue du navigateur : jamais lue directement)
export const prixFcfa = (genre, jours) => {
  const t = typeof genre === "string" && Object.hasOwn(PRIX_FCFA, genre) ? PRIX_FCFA[genre] : null;
  const j = Number(jours);
  return t && Number.isInteger(j) && Object.hasOwn(t, j) ? t[j] : 0;
};

// Moderation automatique du texte (l'admin peut toujours retirer une annonce) : pas de lien, d'adresse mail ni de mot interdit.
const LIENS = /(https?:|www\.|\.(com|net|org|fr|ci|io|me|co|app|xyz)\b|@|\bt\.me\b|\bwa\.me\b)/i;
const INTERDITS = ["porno", "xxx", "sexe", "escort", "viagra", "drogue", "cocaine", "arnaque", "pari sportif", "casino en ligne"];
const sansAccent = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export function modererPub(texte) {
  if (texte.length < 4) return "Écrivez votre annonce (4 caractères au moins).";
  if (LIENS.test(texte)) return "Pas de lien ni d’adresse mail dans une annonce.";
  const t = sansAccent(texte);
  if (INTERDITS.some((mot) => t.includes(mot))) return "Cette annonce contient un mot interdit.";
  return null;
}

// une annonce occupe-t-elle un emplacement a cet instant ? (une reservation expiree n'en occupe plus)
export const occupe = (p, t) => p.statut === "attente" || (p.statut === "active" && p.fin > t) || (p.statut === "reservee" && p.reserveJusqua > t);

// La demande d'un joueur (venue du navigateur, donc hostile) : tout est revalide ici. Rend { ok, montant, genre, jours, texte, emoji, couleur }
// ou { ok: false, raison }. « pubs » = la liste du serveur de la villa ; « sauf » = une reservation a ne pas compter (celle du joueur lui-meme).
export function verifierDemande(pubs, membre, d, t, sauf = null) {
  const genre = typeof d?.genre === "string" && Object.hasOwn(GENRES, d.genre) ? d.genre : null;
  if (!genre) return { ok: false, raison: "Choisissez un emplacement." };
  const montant = prixFcfa(genre, d.jours);
  if (!montant) return { ok: false, raison: `Durée au choix : ${DUREES.join(", ")} jours.` };
  const texte = nettoyerPub(d.texte);
  const refus = modererPub(texte);
  if (refus) return { ok: false, raison: refus };
  const autres = pubs.filter((p) => p.ref !== sauf);
  if (autres.filter((p) => occupe(p, t)).length >= ACTIVES_MAX || autres.filter((p) => p.genre === genre && occupe(p, t)).length >= EMPLACEMENTS[genre]) return { ok: false, raison: "Tous les emplacements de ce type sont pris : revenez plus tard." };
  if (autres.filter((p) => p.par === membre && occupe(p, t)).length >= PAR_JOUEUR) return { ok: false, raison: `${PAR_JOUEUR} annonces en cours au plus.` };
  return { ok: true, montant, genre, jours: Number(d.jours), texte, emoji: String(d.emoji || "").replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, 4), couleur: COULEURS.includes(d.couleur) ? d.couleur : COULEURS[0] };
}
