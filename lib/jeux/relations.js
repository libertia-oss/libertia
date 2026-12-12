// Les relations entre joueurs : ami, meilleur ami (10 au plus) et couple (1 au plus). Regles pures, partagees par le
// serveur (villa-serveur/ville-relations.js), le navigateur (villa-client/relations.js) et le banc (outils/essai_relations.mjs).
// Principe de securite : un partage donne un ACCES, jamais la propriete. Chacun garde SES biens et SON argent ; rien n'est
// fusionne, donc rien ne peut etre perdu ni duplique a la rupture. L'argent de l'autre ne se prend que par un retrait
// plafonne, journalise, et seulement 24 h apres l'accord des deux.

export const MAX_AMIS = 100;
export const MAX_MEILLEURS = 10;
export const MAX_COUPLE = 1;
export const DEMANDES_PAR_JOUR = 10;                 // demandes envoyees par jour (tous types)
export const BOITE_MAX = 30;                         // demandes en attente chez un joueur
export const VALIDITE_DEMANDE_MS = 7 * 86400000;
export const ATTENTE_REFUS_MS = 24 * 3600000;        // apres un refus, on ne redemande pas la meme chose a la meme personne
export const ATTENTE_RUPTURE_MS = 24 * 3600000;      // delai de reflexion avant de pouvoir se remettre en couple
export const ATTENTE_ARGENT_MS = 24 * 3600000;       // delai avant que le partage de l'argent ne s'active
export const RETRAIT_JOUR_MAX = 100000;              // F que le conjoint peut prendre sur votre compte, par jour
export const RETRAIT_MIN = 100;
export const JOURNAL_MAX = 30;

export const TYPES = {
  ami: { nom: "ami", emoji: "🤝", titre: "Demander en ami" },
  meilleur: { nom: "meilleur ami", emoji: "💛", titre: "Demander en meilleur ami" },
  couple: { nom: "couple", emoji: "❤️", titre: "Demander en couple" },
};
export const CATEGORIES = [
  { id: "ways", nom: "Numéro Ways", emoji: "📲", aide: "Vous voyez le numéro Ways de l’autre et vos virements entre vous sont sans frais." },
  { id: "argent", nom: "Argent", emoji: "💰", aide: `L’autre peut prendre jusqu’à ${RETRAIT_JOUR_MAX.toLocaleString("fr-FR")} F par jour sur votre compte, 24 h après votre accord à tous les deux. Tout est noté dans le journal.` },
  { id: "maisons", nom: "Maisons", emoji: "🏠", aide: "Vous entrez et construisez dans la maison de l’autre. Vous ne pouvez ni la vendre ni la louer." },
  { id: "entreprises", nom: "Entreprises", emoji: "🏢", aide: "Vous voyez ses entreprises, encaissez la caisse pour lui (l’argent va chez lui) et pouvez les développer." },
  { id: "vehicules", nom: "Véhicules", emoji: "🚗", aide: "Vous appelez et conduisez ses voitures, bateaux et avions. Ils restent à lui." },
];
export const IDS_CATEGORIES = CATEGORIES.map((c) => c.id);

const nombre = (n, def = 0) => (Number.isFinite(Number(n)) ? Number(n) : def);

// l'etat des relations d'une vie (a la lecture : verifie, complete, migre l'ancien « meilleur » unique)
export function relationsPropres(x) {
  const r = x && typeof x.rel === "object" && x.rel ? x.rel : {};
  const meilleurs = [];
  const vus = new Set();
  const ajout = (b) => {
    const id = Number(b?.id);
    if (!Number.isInteger(id) || id <= 0 || vus.has(id) || meilleurs.length >= MAX_MEILLEURS) return;
    vus.add(id);
    meilleurs.push({ id, nom: String(b.nom || "Membre").slice(0, 40), depuis: nombre(b.depuis, 0) });
  };
  if (Array.isArray(x?.meilleurs)) x.meilleurs.forEach(ajout);
  if (x?.meilleur && typeof x.meilleur === "object") ajout(x.meilleur);                       // l'ancien champ unique : rien n'est perdu
  const c = r.couple && Number.isInteger(Number(r.couple.id)) && Number(r.couple.id) > 0 ? r.couple : null;
  const partage = {};
  for (const k of IDS_CATEGORIES) partage[k] = c ? nombre(c.partage?.[k]) : 0;                // 0 = coupe, sinon l'heure ou JE l'ai allume
  return {
    meilleurs,
    meilleur: meilleurs[0] || null,                                                           // (copie pour l'ancien code : toujours le premier de la liste)
    rel: {
      recues: (Array.isArray(r.recues) ? r.recues : []).filter((d) => d && TYPES[d.type] && Number.isInteger(Number(d.de))).slice(0, BOITE_MAX).map((d) => ({ de: Number(d.de), nom: String(d.nom || "").slice(0, 40), type: d.type, quand: nombre(d.quand) })),
      envoyees: (Array.isArray(r.envoyees) ? r.envoyees : []).filter((d) => d && TYPES[d.type] && Number.isInteger(Number(d.a))).slice(0, BOITE_MAX).map((d) => ({ a: Number(d.a), type: d.type, quand: nombre(d.quand) })),
      jour: r.jour && typeof r.jour.jour === "string" ? { jour: r.jour.jour, n: nombre(r.jour.n) } : { jour: "", n: 0 },
      refus: r.refus && typeof r.refus === "object" ? r.refus : {},
      couple: c ? { id: Number(c.id), nom: String(c.nom || "Membre").slice(0, 40), depuis: nombre(c.depuis), partage } : null,
      rupture: r.rupture && nombre(r.rupture.jusqu) > 0 ? { jusqu: nombre(r.rupture.jusqu) } : null,
      journal: (Array.isArray(r.journal) ? r.journal : []).slice(0, JOURNAL_MAX),
      retrait: r.retrait && typeof r.retrait.jour === "string" ? { jour: r.retrait.jour, n: nombre(r.retrait.n) } : { jour: "", n: 0 },
    },
  };
}

// --------------------------------------------------------------- le partage (reciproque : les DEUX doivent l'avoir allume)
// a, b : les vies. Renvoie l'heure d'activation (la plus tardive des deux) ou 0 si le partage n'est pas actif.
export function partageDepuis(a, b, categorie, idA, idB) {
  const ca = a?.rel?.couple;
  const cb = b?.rel?.couple;
  if (!ca || !cb || ca.id !== idB || cb.id !== idA || !IDS_CATEGORIES.includes(categorie)) return 0;
  const ta = ca.partage[categorie];
  const tb = cb.partage[categorie];
  return ta > 0 && tb > 0 ? Math.max(ta, tb) : 0;
}
export const partageActif = (a, b, categorie, idA, idB, maintenant = Date.now()) => {
  const depuis = partageDepuis(a, b, categorie, idA, idB);
  if (!depuis) return false;
  return categorie === "argent" ? maintenant - depuis >= ATTENTE_ARGENT_MS : true;
};

// combien le conjoint peut encore prendre aujourd'hui sur le compte de `source`
export function retraitRestant(source, jour) {
  const r = source.rel.retrait;
  const deja = r.jour === jour ? r.n : 0;
  return Math.max(0, Math.min(RETRAIT_JOUR_MAX - deja, Math.floor(source.argent || 0)));
}

// l'icone a cote du pseudo, vue par tous
export function iconeDe(v) {
  if (v?.rel?.couple) return "❤️";
  if (v?.meilleurs?.length) return "💛";
  return "";
}

// --------------------------------------------------------------- les verifications d'une demande (envoi ET acceptation)
// de, vers : { id, v, admin }. Renvoie un message de refus ou null.
export function refusDemande(type, de, vers, maintenant = Date.now()) {
  if (!TYPES[type]) return "Demande inconnue.";
  if (!de.id || !vers.id || de.id === vers.id) return "Choisissez une autre personne.";
  if (vers.v.bloques.includes(de.id) && !de.admin) return "Cette personne n’accepte pas de demandes de votre part.";
  if (de.v.bloques.includes(vers.id)) return "Vous avez bloqué cette personne : débloquez-la d’abord.";
  const amis = Boolean(de.v.amis[vers.id] && vers.v.amis[de.id]);
  if (type === "ami") {
    if (amis) return "Vous êtes déjà amis.";
    if (Object.keys(de.v.amis).length >= MAX_AMIS || Object.keys(vers.v.amis).length >= MAX_AMIS) return `${MAX_AMIS} amis au plus.`;
    return null;
  }
  if (!amis) return "Il faut d’abord être amis.";
  if (type === "meilleur") {
    if (de.v.meilleurs.some((b) => b.id === vers.id)) return "C’est déjà votre meilleur ami.";
    if (de.v.meilleurs.length >= MAX_MEILLEURS) return `Vous avez déjà ${MAX_MEILLEURS} meilleurs amis : c’est le maximum.`;
    if (vers.v.meilleurs.length >= MAX_MEILLEURS) return "Cette personne a déjà 10 meilleurs amis.";
    return null;
  }
  // couple
  if (de.admin || vers.admin) return "Le couple est réservé aux joueurs.";
  if (!de.v.majeur) return "Le couple est réservé aux 18 ans et plus (déclarez-le dans « Mon couple »).";
  if (!vers.v.majeur) return "Cette personne n’a pas déclaré avoir 18 ans ou plus.";
  if (de.v.rel.couple) return "Vous êtes déjà en couple.";
  if (vers.v.rel.couple) return "Cette personne est déjà en couple.";
  if (de.v.rel.rupture && de.v.rel.rupture.jusqu > maintenant) return "Après une rupture, il faut attendre 24 h avant de se remettre en couple.";
  if (vers.v.rel.rupture && vers.v.rel.rupture.jusqu > maintenant) return "Cette personne vient de rompre : elle doit attendre un peu.";
  return null;
}

export const euros = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
