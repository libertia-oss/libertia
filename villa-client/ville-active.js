// La ville choisie par le joueur (menu « Changer de ville » ou vol de l'aeroport). Une seule ville par page : changer de ville
// recharge la page (memoire et reseau propres, jamais deux villes en memoire sur un telephone). Le choix est retenu sur
// l'appareil ; sans choix, c'est Soléra (l'Afrique), la ville d'origine, donc rien ne change pour les comptes existants.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import { reglerTenueVille } from "./avatar.js";
import { planDe, outilsDe } from "../lib/jeux/plans/index.js";
import { VILLE_PAR_DEFAUT, villeDe, villeValide } from "../lib/jeux/villes.js";

const CLE = "villa-ville";
let id = VILLE_PAR_DEFAUT;

export const villeActive = () => id;
export const profilActif = () => villeDe(id);
// Le plan de la ville choisie (donnee versionnee, lib/jeux/plans/) et ses fonctions : le meme que celui du serveur (le serveur envoie
// son identifiant dans « bienvenue » et le navigateur verifie). Une ville par page : lu au demarrage, avant de batir la scene.
export const planActif = () => planDe(id);
export const outilsActifs = () => outilsDe(planDe(id));

// lit le choix : ?ville=... dans l'adresse, sinon la derniere ville visitee, sinon l'Afrique
export function lireChoix() {
  let choix = null;
  try { choix = villeValide(new URLSearchParams(location.search).get("ville")); } catch { /* adresse illisible */ }
  if (!choix) { try { choix = villeValide(localStorage.getItem(CLE)); } catch { /* stockage bloque */ } }
  id = choix || VILLE_PAR_DEFAUT;
  try { localStorage.setItem(CLE, id); } catch { /* stockage bloque */ }
  return id;
}

// change de ville : on retient le choix puis on recharge la page (le serveur envoie vers la salle de cette ville)
export function changerDeVille(nouvelle) {
  const v = villeValide(nouvelle);
  if (!v) return;
  try { localStorage.setItem(CLE, v); } catch { /* stockage bloque */ }
  const u = new URL(location.href);
  u.searchParams.set("ville", v);
  location.href = u.toString();
}

// Les noms de la ville choisie (rues, avenues, lieux) : remplaces sur place dans le plan partage (cote navigateur seulement :
// une seule ville par page, le serveur ne touche jamais au plan). A appeler une fois, avant de construire quoi que ce soit.
export function appliquerNoms() {
  const p = profilActif();
  Vie.ECHELLE.prix = p.prix;
  Vie.ECHELLE_MONNAIE.courante = p.monnaie || null;          // la monnaie de la ville : affichage seulement (le serveur garde des francs)
  reglerTenueVille(p.tenue);
  if (p.rues) { V.RUES.forEach((r, i) => { if (p.rues[i]) r.nom = p.rues[i]; }); }
  if (p.avenues) { V.AVENUES.forEach((a, i) => { if (p.avenues[i]) a.nom = p.avenues[i]; }); }
  V.VOIES.forEach((v) => {
    const r = V.RUES.find((x) => x.l === v.l && v.sens === "ns" && x.x - x.l / 2 === v.x0 && x.z0 === v.z0);
    const a = V.AVENUES.find((x) => v.sens === "eo" && x.z - x.l / 2 === v.z0 && x.x0 === v.x0);
    if (r) v.nom = r.nom; else if (a) v.nom = a.nom;
  });
  for (const l of V.LIEUX) if (p.lieux?.[l.id]) l.nom = p.lieux[l.id];
  // les quartiers propres a la ville (ski, temples, canyon...) : ajoutes au plan, donc a la carte, au taxi et au nom en haut de l'ecran
  for (const q of p.lieuxPropres || []) if (!V.LIEUX.some((l) => l.id === q.id)) V.LIEUX.splice(V.LIEUX.length - 1, 0, { ...q });
}

// Le nom de la ville choisie, pour les textes de l'interface (« CHU de Soléra » devient « CHU de Givrelac »)
export const nomVilleActive = () => profilActif().nom;
