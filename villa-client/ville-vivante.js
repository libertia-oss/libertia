// Le « ville.js » du NAVIGATEUR (E3). Une ville par page : au chargement, ce module lit la ville choisie (adresse ?ville=..., sinon la derniere
// visitee, sinon la ville d'origine : la meme regle que villa-client/ville-active.js) et re-exporte le plan de CETTE ville, avec les memes noms
// que lib/jeux/ville.js (donnees ET fonctions liees a ses donnees). outils/construire-villa.mjs remplace lib/jeux/ville.js par ce fichier dans
// le code du navigateur : les fichiers du client qui font `import * as V from ".../ville.js"` lisent donc le plan de leur ville, sans changer.
// Le serveur, lui, ne passe PAS par ici (plusieurs villes partagent un isolat) : il lit `this.pv` (villa-serveur/ville-villes.js).
// Fichier GENERE par outils/generer-ville-vivante.mjs : ne pas le modifier a la main (outils/essai_plans.mjs verifie qu'il est a jour).
import { PLANS, idPlanDe } from "../lib/jeux/plans/index.js";
import { VILLE_PAR_DEFAUT, villeValide } from "../lib/jeux/villes.js";

function villeChoisie() {
  let choix = null;
  try { choix = villeValide(new URLSearchParams(location.search).get("ville")); } catch { /* adresse illisible ou pas de navigateur */ }
  if (!choix) { try { choix = villeValide(localStorage.getItem("villa-ville")); } catch { /* stockage bloque */ } }
  return choix || VILLE_PAR_DEFAUT;
}
const M = PLANS[idPlanDe(villeChoisie())].vue;
export { pour } from "../lib/jeux/plans/fabrique.js";
export const AMENDE = M.AMENDE;
export const ARME = M.ARME;
export const ARRIVEE = M.ARRIVEE;
export const ARRIVEE_MONDE = M.ARRIVEE_MONDE;
export const AVENUES = M.AVENUES;
export const BAIGNADE = M.BAIGNADE;
export const BARS_LATE = M.BARS_LATE;
export const BASSIN = M.BASSIN;
export const BORD_LAGUNE = M.BORD_LAGUNE;
export const BRAQUAGE = M.BRAQUAGE;
export const CAUTION_PAR_MIN = M.CAUTION_PAR_MIN;
export const CELLULES = M.CELLULES;
export const CHENAL = M.CHENAL;
export const COLONNES = M.COLONNES;
export const COMMISSARIAT = M.COMMISSARIAT;
export const COTE_PARCELLE = M.COTE_PARCELLE;
export const DEPARTS = M.DEPARTS;
export const DUREE_VOL_DECOR = M.DUREE_VOL_DECOR;
export const EMBARQUEMENTS = M.EMBARQUEMENTS;
export const GALERIE = M.GALERIE;
export const HAUTEUR_MAX = M.HAUTEUR_MAX;
export const ILES = M.ILES;
export const INSTITUT = M.INSTITUT;
export const KIOSQUES_GALERIE = M.KIOSQUES_GALERIE;
export const LATE = M.LATE;
export const LIEUX = M.LIEUX;
export const LOCAL = M.LOCAL;
export const LONGUEUR_VELO = M.LONGUEUR_VELO;
export const MACHINES_LATE = M.MACHINES_LATE;
export const OX = M.OX;
export const OZ = M.OZ;
export const PARCELLES = M.PARCELLES;
export const PARLOIR_MS = M.PARLOIR_MS;
export const PAUSE_SOLDE_MS = M.PAUSE_SOLDE_MS;
export const PEINE_BRAQUAGE_MS = M.PEINE_BRAQUAGE_MS;
export const PEINE_VOL_VOITURE_MS = M.PEINE_VOL_VOITURE_MS;
export const PISTE_VELO = M.PISTE_VELO;
export const PONT = M.PONT;
export const PONTONS = M.PONTONS;
export const PRISON = M.PRISON;
export const PRIVES = M.PRIVES;
export const QUARTIERS = M.QUARTIERS;
export const RANGEES = M.RANGEES;
export const RIVAGE = M.RIVAGE;
export const RUES = M.RUES;
export const SOLDE_POLICE = M.SOLDE_POLICE;
export const SORTIE_PRISON = M.SORTIE_PRISON;
export const SUD_VILLE = M.SUD_VILLE;
export const TABLES_LATE = M.TABLES_LATE;
export const TRAJET_ILE = M.TRAJET_ILE;
export const TRANSPORTS = M.TRANSPORTS;
export const VILLA_CLUB = M.VILLA_CLUB;
export const VOIES = M.VOIES;
export const ZONE = M.ZONE;
export const ZONE_JEU = M.ZONE_JEU;
export const ZONE_PAYS = M.ZONE_PAYS;
export const canalDe = M.canalDe;
export const cautionDe = M.cautionDe;
export const couloirZ = M.couloirZ;
export const dansBaignade = M.dansBaignade;
export const dansLate = M.dansLate;
export const dansPays = M.dansPays;
export const dansPrison = M.dansPrison;
export const dansVilleSeule = M.dansVilleSeule;
export const dansZone = M.dansZone;
export const decorCondamnee = M.decorCondamnee;
export const distanceTrajet = M.distanceTrajet;
export const eauNavigable = M.eauNavigable;
export const enMer = M.enMer;
export const hauteurIle = M.hauteurIle;
export const heureVille = M.heureVille;
export const idDecor = M.idDecor;
export const ilotLibre = M.ilotLibre;
export const ilotResidentiel = M.ilotResidentiel;
export const lieu = M.lieu;
export const lieuDe = M.lieuDe;
export const lieuFete = M.lieuFete;
export const lieuMaison = M.lieuMaison;
export const lieuPrive = M.lieuPrive;
export const lumiereDuJour = M.lumiereDuJour;
export const nomCanal = M.nomCanal;
export const parcelle = M.parcelle;
export const parcelleDe = M.parcelleDe;
export const peineDe = M.peineDe;
export const pointVelo = M.pointVelo;
export const ponton = M.ponton;
export const raisonParcelleFermee = M.raisonParcelleFermee;
export const surPisteVelo = M.surPisteVelo;
export const surPlage = M.surPlage;
export const surVoie = M.surVoie;
export const versLocal = M.versLocal;
export const versMonde = M.versMonde;
export const voieDe = M.voieDe;
