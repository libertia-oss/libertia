// Les BIJOUTERIES des pays : un catalogue par pays (or et perles, cristal et horlogerie, jade, diamants et argent turquoise), des
// bijoux qu'on achete, qu'on PORTE sur son avatar et qu'on revend a n'importe quelle bijouterie. Le MEME fichier sert au navigateur
// (vitrines, dessin sur l'avatar) et au serveur (prix, possession, revente). Tous les noms sont inventes.
//
// La possession suit la vie du joueur (v.bijoux : { possedes: [ids], portes: { emplacement: id } }) : un bijou achete a Sanbara se
// porte a Rocamar. On ne porte qu'UN bijou par emplacement. Un bijou ne s'achete qu'une fois (pas de doublon), se revend a 50 %.
// L'argent des bijoux est un PUITS pour les riches : les plus beaux valent plusieurs heures de travail de reference (30 000 F).
export const EMPLACEMENTS = {
  collier: { nom: "Collier", emoji: "📿" },
  chaine: { nom: "Chaîne", emoji: "⛓️" },
  bague: { nom: "Bague", emoji: "💍" },
  montre: { nom: "Montre", emoji: "⌚" },
  boucles: { nom: "Boucles d’oreilles", emoji: "✨" },
  couronne: { nom: "Couronne", emoji: "👑" },
};
// matieres : couleur du metal ou de la pierre, brillance (metalness / roughness) et eclat (emissive, 0 a 1) pour le dessin
export const MATIERES = {
  or: { nom: "or", couleur: "#D4AF37", metal: 0.85, rugosite: 0.28, eclat: 0 },
  argent: { nom: "argent", couleur: "#D8DEE6", metal: 0.9, rugosite: 0.25, eclat: 0 },
  perle: { nom: "perle", couleur: "#F4EFE6", metal: 0.1, rugosite: 0.2, eclat: 0.05 },
  cristal: { nom: "cristal", couleur: "#BFE9FB", metal: 0.1, rugosite: 0.05, eclat: 0.25 },
  jade: { nom: "jade", couleur: "#3FBF8C", metal: 0.15, rugosite: 0.3, eclat: 0.08 },
  diamant: { nom: "diamant", couleur: "#F5FBFF", metal: 0.2, rugosite: 0.02, eclat: 0.4 },
  turquoise: { nom: "turquoise", couleur: "#2BB5C8", metal: 0.2, rugosite: 0.35, eclat: 0.08 },
  ambre: { nom: "ambre", couleur: "#E9A23B", metal: 0.1, rugosite: 0.25, eclat: 0.1 },
};
const b = (id, nom, emoji, emplacement, matiere, prix, pays, rarete = "serie") => ({ id, nom, emoji, emplacement, matiere, prix, pays, rarete });
// pays : liste des pays dont les bijouteries le vendent ; « * » = toutes. Les prix sont en francs de Soleria (le niveau de prix
// de la ville s'applique en plus, comme pour tous les achats).
export const BIJOUX = {
  // ---------------------------------------------------------------- Akwabie : l'or et les perles
  "or-collier": b("or-collier", "Collier d’or du Sahel", "📿", "collier", "or", 450000, ["akwabie"]),
  "or-bague": b("or-bague", "Bague d’or torsadée", "💍", "bague", "or", 180000, ["akwabie"]),
  "or-boucles": b("or-boucles", "Boucles d’or des griots", "✨", "boucles", "or", 220000, ["akwabie"]),
  "perle-collier": b("perle-collier", "Collier de perles de la lagune", "📿", "collier", "perle", 380000, ["akwabie"]),
  "ambre-chaine": b("ambre-chaine", "Chaîne d’ambre des caravanes", "⛓️", "chaine", "ambre", 260000, ["akwabie"]),
  "or-couronne": b("or-couronne", "Couronne d’or des rois de Sanbara", "👑", "couronne", "or", 9000000, ["akwabie"], "rare"),
  // ---------------------------------------------------------------- Norvalie : le cristal et l'horlogerie
  "cristal-collier": b("cristal-collier", "Collier de cristal de glace", "📿", "collier", "cristal", 520000, ["norvalie"]),
  "cristal-boucles": b("cristal-boucles", "Boucles de cristal du fjord", "✨", "boucles", "cristal", 310000, ["norvalie"]),
  "argent-chaine": b("argent-chaine", "Chaîne d’argent du Nord", "⛓️", "chaine", "argent", 200000, ["norvalie", "mesaria"]),
  "nord-montre": b("nord-montre", "Montre de précision de Givrelac", "⌚", "montre", "argent", 1800000, ["norvalie"]),
  "givre-montre": b("givre-montre", "Chronographe des aurores", "⌚", "montre", "cristal", 6500000, ["norvalie"], "rare"),
  "cristal-couronne": b("cristal-couronne", "Diadème de cristal de la reine des neiges", "👑", "couronne", "cristal", 12000000, ["norvalie"], "rare"),
  // ---------------------------------------------------------------- Kazehon : le jade et les perles
  "jade-collier": b("jade-collier", "Collier de jade des lanternes", "📿", "collier", "jade", 480000, ["kazehon"]),
  "jade-bague": b("jade-bague", "Bague de jade du temple", "💍", "bague", "jade", 240000, ["kazehon"]),
  "jade-boucles": b("jade-boucles", "Boucles de jade et de perles", "✨", "boucles", "jade", 280000, ["kazehon"]),
  "perle-chaine": b("perle-chaine", "Rang de perles de culture", "⛓️", "chaine", "perle", 420000, ["kazehon", "akwabie"]),
  "jade-montre": b("jade-montre", "Montre au cadran de jade", "⌚", "montre", "jade", 2400000, ["kazehon"]),
  "jade-couronne": b("jade-couronne", "Couronne de jade impérial", "👑", "couronne", "jade", 10000000, ["kazehon"], "rare"),
  // ---------------------------------------------------------------- Mesaria : les diamants et l'argent turquoise
  "diamant-bague": b("diamant-bague", "Bague au diamant de la mine", "💍", "bague", "diamant", 2800000, ["mesaria"], "rare"),
  "diamant-collier": b("diamant-collier", "Rivière de diamants de Rocamar", "📿", "collier", "diamant", 8000000, ["mesaria"], "rare"),
  "diamant-boucles": b("diamant-boucles", "Boucles de diamants", "✨", "boucles", "diamant", 3600000, ["mesaria"], "rare"),
  "turquoise-collier": b("turquoise-collier", "Collier d’argent turquoise de Sierra", "📿", "collier", "turquoise", 340000, ["mesaria"]),
  "turquoise-bague": b("turquoise-bague", "Bague turquoise du ranch", "💍", "bague", "turquoise", 190000, ["mesaria"]),
  "ranch-montre": b("ranch-montre", "Montre de ranch en argent", "⌚", "montre", "argent", 1200000, ["mesaria"]),
  "diamant-couronne": b("diamant-couronne", "Couronne de diamants de Mesaria", "👑", "couronne", "diamant", 25000000, ["mesaria"], "rare"),
  // ---------------------------------------------------------------- partout : le bijou fantaisie (pas cher, pas de pierre fine)
  "fantaisie-bague": b("fantaisie-bague", "Bague fantaisie", "💍", "bague", "argent", 5000, ["*"]),
  "fantaisie-collier": b("fantaisie-collier", "Collier fantaisie", "📿", "collier", "perle", 8000, ["*"]),
  "fantaisie-boucles": b("fantaisie-boucles", "Boucles fantaisie", "✨", "boucles", "argent", 6000, ["*"]),
  "fantaisie-montre": b("fantaisie-montre", "Montre de ville", "⌚", "montre", "argent", 40000, ["*"]),
};
export const REVENTE = 0.5;                     // on revend a la moitie du prix de base
export const MAX_POSSEDES = 40;
export const IDS = Object.keys(BIJOUX);
export const vendu = (bijou, pays) => Boolean(bijou) && (bijou.pays.includes("*") || bijou.pays.includes(pays));
export const catalogueDuPays = (pays) => IDS.map((id) => BIJOUX[id]).filter((x) => vendu(x, pays));
export const prixRevente = (bijou) => Math.round((bijou.prix * REVENTE) / 10) * 10;
// la vie d'un joueur sans bijoux
export const bijouxVides = () => ({ possedes: [], portes: {} });
// nettoie ce qu'on lit dans une vie (ids inconnus, emplacement qui ne correspond pas, doublons) : jamais de confiance aveugle
export function nettoyer(b0) {
  const out = bijouxVides();
  const ids = Array.isArray(b0?.possedes) ? b0.possedes : [];
  for (const id of ids) if (typeof id === "string" && Object.hasOwn(BIJOUX, id) && !out.possedes.includes(id) && out.possedes.length < MAX_POSSEDES) out.possedes.push(id);
  const portes = b0?.portes && typeof b0.portes === "object" ? b0.portes : {};
  for (const [emp, id] of Object.entries(portes)) if (Object.hasOwn(EMPLACEMENTS, emp) && typeof id === "string" && out.possedes.includes(id) && BIJOUX[id].emplacement === emp) out.portes[emp] = id;
  return out;
}
// ce que les autres voient sur l'avatar : { emplacement: { matiere, forme } } (matiere cle de MATIERES) ; vide si rien n'est porte
export function visibles(b0) {
  const r = {};
  for (const [emp, id] of Object.entries(b0?.portes || {})) if (Object.hasOwn(BIJOUX, id)) r[emp] = BIJOUX[id].matiere;
  return r;
}
