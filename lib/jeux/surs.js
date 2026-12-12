// Lectures SURES pour tout ce qui vient du navigateur (serveur de la villa).
// Un catalogue est un objet ordinaire : Catalogue["constructor"] rend la fonction Object (prix « undefined », argent NaN,
// achat gratuit : faille constatee au banc de triche du 01/11/2026). Une cle venue du navigateur n'est donc une entree
// que si le catalogue la possede lui-meme (Object.hasOwn), jamais si elle est heritee du prototype.

const CLES_DU_PROTOTYPE = new Set([
  "__proto__", "constructor", "prototype", "toString", "valueOf", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable",
  "toLocaleString", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__",
]);

export const cleDePrototype = (cle) => typeof cle === "string" && CLES_DU_PROTOTYPE.has(cle);

// l'entree d'un catalogue (ou d'une table de joueurs, de groupes...), undefined si la cle n'en est pas une
export const entree = (catalogue, cle) => ((typeof cle === "string" || typeof cle === "number") && catalogue && Object.hasOwn(catalogue, cle) ? catalogue[cle] : undefined);

// les champs de texte libre (discussion, noms, notes) peuvent contenir n'importe quel mot, « constructor » compris
const TEXTES_LIBRES = new Set(["texte", "nom", "note", "motif", "message", "titre", "description", "emoji"]);

// Un message du navigateur est-il sain ? Aucun identifiant (valeur ou cle d'un petit objet) ne doit etre un nom du
// prototype. Verifie le message et un niveau d'objets dedans (ex. le chariot { items: { article: n } }).
export function messageSur(m) {
  if (!m || typeof m !== "object") return false;
  for (const k of Object.keys(m)) {
    if (CLES_DU_PROTOTYPE.has(k)) return false;
    if (TEXTES_LIBRES.has(k)) continue;
    const v = m[k];
    if (typeof v === "string") { if (CLES_DU_PROTOTYPE.has(v)) return false; continue; }
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const k2 of Object.keys(v)) {
        if (CLES_DU_PROTOTYPE.has(k2)) return false;
        if (typeof v[k2] === "string" && !TEXTES_LIBRES.has(k2) && CLES_DU_PROTOTYPE.has(v[k2])) return false;
      }
    }
  }
  return true;
}

// ---------------------------------------------------------------- le squelette d'un texte (comparer ce qui se LIT, pas ce qui est ecrit)
// « Аuriol » avec un A cyrillique, « mеrde » avec un e cyrillique, un joiner invisible au milieu d'un mot : le squelette les
// ramene a l'alphabet latin, sans accents, sans majuscules, sans caracteres invisibles. Sert aux filtres et aux doublons.
const CONFONDUS = {
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ј": "j", "ѕ": "s", "һ": "h", "ԁ": "d", "ԛ": "q", "ԝ": "w",
  "к": "k", "м": "m", "т": "t", "н": "h", "в": "b", "ү": "y", "ӏ": "l",
  "α": "a", "β": "b", "ε": "e", "ι": "i", "κ": "k", "ν": "v", "ο": "o", "ρ": "p", "τ": "t", "υ": "u", "χ": "x", "η": "n", "γ": "y",
  "ı": "i", "ɡ": "g", "ℓ": "l",
};
export function squelette(texte) {
  return String(texte ?? "").normalize("NFKD").replace(/[\p{M}\p{Cf}]/gu, "").toLowerCase().replace(/[^\u0000-\u007f]/g, (c) => CONFONDUS[c] ?? c);
}
