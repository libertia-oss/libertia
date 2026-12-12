// La BOURSE pour apprendre pour de vrai : bougies (chandeliers), ordres au marche et a cours limite, dividendes, frais.
// Regles partagees (le serveur applique, le navigateur affiche, les bancs comptent). Les cours viennent de finance.js.
import * as F from "./finance.js";

// ---------------------------------------------------------------- les frais
export const FRAIS = { marche: 0.005, limite: 0.003 };       // courtage : un ordre a cours limite coute moins cher
export const ECART_DEFAUT = 0.002;                           // demi-ecart achat/vente d'un ordre AU MARCHE (le prix reel est un peu pire que le cours)
export const LIQUIDITE_DEFAUT = 4e8;                         // francs echangeables sans bouger le prix ; au-dela, le prix glisse
export const IMPACT = 0.5;                                   // glissement = IMPACT x (valeur de l'ordre / liquidite)
export const LIMITE_ORDRES = 20;
export const DUREE_ORDRE_TICKS = 2880;                       // un ordre limite vit 24 h
export const HISTO_MAX = 60;
export const IMPOT_DIVIDENDE = 0.12;
export const DIVIDENDE_PLAFOND_JOUR = 400000;               // net de dividendes par joueur et par jour (puits : la ville les paie, voir ville-bourse.js)
export const PERIODE_DIVIDENDE = 240;                        // ticks (2 h) entre deux dividendes
export const PERIODES_MAX = 72;                              // dividendes non reclames au-dela de 6 jours : perdus
export const ECOLE_ARGENT = 1000000;                         // l'argent FICTIF du compte d'entrainement

// le prix reel d'un ordre au marche : le cours, un peu pire (ecart) et d'autant plus pire que l'ordre est gros (glissement)
export function prixMarche(sens, prix, valeur, id, graine = 0) {
  const a = F.actif(id, graine);
  const e = (a?.ecart ?? ECART_DEFAUT) + IMPACT * valeur / (a?.liquidite ?? LIQUIDITE_DEFAUT);
  return Math.max(0, Math.round(prix * (sens === "achat" ? 1 + e : 1 - Math.min(0.95, e))));
}

// ---------------------------------------------------------------- les bougies
// " pas " ticks par bougie (10 = 5 min, 60 = 30 min, 240 = 2 h, 2880 = 1 jour). Rend [{ t, o, h, b, c, v }] (ouverture, haut, bas,
// cloture, volume fictif) des plus anciennes aux plus recentes ; la derniere est la bougie en cours.
export const PAS_BOUGIES = [10, 60, 240, 2880];
export function bougies(id, tick, pas = 60, n = 48, graine = 0, force = null) {
  const l = [];
  const fin = Math.floor(tick / pas) * pas;
  for (let k = n - 1; k >= 0; k--) {
    const d = fin - k * pas;
    const dernier = Math.min(tick, d + pas - 1);
    const echant = Math.max(2, Math.min(pas, 12));                       // 12 points au plus par bougie : assez pour les meches
    let o = null, h = -Infinity, b = Infinity, c = 0, v = 0, prec = null;
    for (let i = 0; i < echant; i++) {
      const tk = i === echant - 1 ? dernier : d + Math.floor(i * (dernier - d) / (echant - 1 || 1));
      const p = F.cours(id, tk, graine, force);
      if (o === null) o = p;
      h = Math.max(h, p); b = Math.min(b, p); c = p;
      if (prec !== null && prec > 0) v += Math.abs(p - prec) / prec;
      prec = p;
    }
    l.push({ t: d, o, h, b, c, v: Math.round(1000 * (1 + v * 40) * pas / 10) });
  }
  return l;
}

// ---------------------------------------------------------------- les dividendes
export const periodeDe = (tick) => Math.floor(tick / PERIODE_DIVIDENDE);
export function dividendeParAction(id, periode, graine = 0, force = null) {
  const a = F.actif(id, graine);
  if (!a?.rendement) return 0;
  return Math.round(F.cours(id, periode * PERIODE_DIVIDENDE, graine, force) * a.rendement);
}

// ---------------------------------------------------------------- les ordres a cours limite
// Un ordre : { id, sens: "achat" | "vente", actif, n, limite, tick (de creation), expire (tick), reserve (francs bloques, achats) }.
// Cherche le premier tick, a partir de la creation, ou l'ordre peut etre execute. Rend { tick, prix } ou null (pas encore) ou
// { expire: true } si l'ordre est periome sans avoir ete execute. " jusqua " : le tick present.
export function chercherExecution(o, jusqua, graine = 0, force = null) {
  const fin = Math.min(jusqua, o.expire);
  for (let tk = o.tick; tk <= fin; tk++) {
    const p = F.cours(o.actif, tk, graine, force);
    if (p <= 0 && o.sens === "achat") continue;
    if (o.sens === "achat" ? p <= o.limite : p >= o.limite) return { tick: tk, prix: p };
  }
  return jusqua >= o.expire ? { expire: true } : null;
}
