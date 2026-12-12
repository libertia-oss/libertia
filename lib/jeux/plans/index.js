// Les plans de ville : un plan est une DONNEE versionnee (jamais un module mute). Chaque ville pointe vers un plan par le champ
// `plan` de lib/jeux/villes.js ; toutes pointent vers "v1" (le plan historique, gele). Un nouveau plan = un nouveau fichier ici,
// jamais une modification de v1.js (le banc outils/essai_plans.mjs verrouille son empreinte).
import * as V1 from "./v1.js";
import * as SANBARA from "./sanbara.js";
import * as FJORDHAVN from "./fjordhavn.js";
import * as RYUZAN from "./ryuzan.js";
import * as SIERRA from "./sierra.js";
import { pour } from "./fabrique.js";
import { VILLES, VILLE_PAR_DEFAUT } from "../villes.js";

export const PLAN_PAR_DEFAUT = "v1";

// Les donnees du plan (les constantes de v1.js, plus l'identite du plan).
const donnees = (id, version, module) => {
  const d = { id, version };
  for (const [k, v] of Object.entries(module)) if (typeof v !== "function") d[k] = v;
  // `vue` : le module entier du plan (donnees ET fonctions liees a SES donnees : dansPrison, surPisteVelo...), avec les memes noms que
  // lib/jeux/ville.js. Non enumerable : ce n'est pas une donnee (ni JSON, ni empreinte).
  Object.defineProperty(d, "vue", { value: module, enumerable: false });
  return d;
};
export const PLANS = {
  v1: donnees("v1", 1, V1),
  fjordhavn: donnees("fjordhavn", 1, FJORDHAVN),   // E4 : le plan propre a Fjordhavn (`plan: "fjordhavn"` dans villes.js)
  ryuzan: donnees("ryuzan", 1, RYUZAN),            // E5 : le plan propre a Ryuzan (`plan: "ryuzan"` dans villes.js)
  sierra: donnees("sierra", 1, SIERRA),            // E6 : le plan propre a Sierra Dorada (`plan: "sierra"` dans villes.js)
  sanbara: donnees("sanbara", 1, SANBARA),        // E3 : le plan propre a Sanbara (la ville le choisit par `plan: "sanbara"` dans villes.js)
};
// les fonctions du plan (lieu, lieuDe, surVoie, parcelle...) : fabriquees une fois par plan
const OUTILS = {};
export const idPlanDe = (villeId) => {
  const id = VILLES[villeId]?.plan;
  return Object.hasOwn(PLANS, id) ? id : PLAN_PAR_DEFAUT;
};
export const planDe = (villeId) => PLANS[idPlanDe(villeId)];
// le module du plan (memes noms que lib/jeux/ville.js) : c'est lui que le serveur lit (`this.pv`) a la place du `V` global
export const vueDe = (plan) => plan.vue;
export const outilsDe = (plan) => (OUTILS[plan.id] ||= pour(plan));
export const outilsVille = (villeId) => outilsDe(planDe(villeId));
export { VILLE_PAR_DEFAUT };
