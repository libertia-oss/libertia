// Banc d'essai des QUATRE VILLES : le catalogue (pur, sans reseau) puis, si les serveurs tournent (site 8788 + objet 8790, voir
// LISEZMOI.md), de vrais joueurs-robots dans chaque ville : salles separees, plan commun, vol avec billet.
//   node outils/essai_villes.mjs [--sans-serveur]
// Sortie 0 = tout est bon. Le banc inscrit ses joueurs de test (essai.villes.*@example.com) dans la base LOCALE seulement.
import WebSocket from "ws";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as A from "../lib/jeux/aeroport.js";
import * as C from "../lib/jeux/competences.js";
import * as VV from "../lib/jeux/villes.js";
import * as R from "../lib/jeux/restos.js";
import { PAYS, ORDRE_PAYS, baseDeVille } from "../lib/jeux/pays.js";
import { nomSalle } from "../lib/salles.js";
import { creerJoueur, pseudoDe } from "./banc/joueurs_essai.mjs";

let ok = 0; let total = 0;
const echecs = [];
const verifier = (nom, condition, detail = "") => {
  total++;
  if (condition) ok++; else echecs.push(nom);
  console.log(`${condition ? "✅" : "❌"} ${nom}${condition ? "" : `  → ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 300)}`}`);
};

// ------------------------------------------------------------ 1. le catalogue
verifier("huit villes (quatre capitales puis quatre autres), dans l'ordre", JSON.stringify(VV.ORDRE) === JSON.stringify(["afrique", "neige", "asie", "ameriques", "sanbara", "fjordhavn", "ryuzan", "sierra"]));
verifier("quatre pays, deux villes chacun, la capitale d'abord (ids d'origine inchangés)", ORDRE_PAYS.length === 4 && ORDRE_PAYS.every((p) => PAYS[p].villes.length === 2 && PAYS[p].villes[0] === PAYS[p].capitale && ["afrique", "neige", "asie", "ameriques"].includes(PAYS[p].capitale)));
verifier("chaque ville connaît son pays et sa capitale", VV.ORDRE.every((id) => PAYS[VV.paysDe(id)].villes.includes(id) && VV.baseDe(id) === PAYS[VV.paysDe(id)].capitale));
verifier("ids de villes valides pour nomSalle (3 à 12 lettres minuscules)", VV.ORDRE.every((id) => /^[a-z]{3,12}$/.test(id) && nomSalle(1, id) === (id === "afrique" ? "villa" : `ville-${id}`)));
verifier("Soléra est la ville par défaut (comptes existants)", VV.VILLE_PAR_DEFAUT === "afrique" && VV.villeDe("nimporte").id === "afrique" && VV.villeDe(undefined).nom === "Soléra");
verifier("choix de ville inconnu refusé", VV.villeValide("__proto__") === null && VV.villeValide("toString") === null && VV.villeValide("paris") === null);
verifier("salles : Soléra garde « villa » / « villa-2 »", nomSalle(1) === "villa" && nomSalle(2) === "villa-2" && nomSalle(1, "afrique") === "villa" && nomSalle(3, "afrique") === "villa-3");
verifier("salles : une par ville", nomSalle(1, "neige") === "ville-neige" && nomSalle(2, "asie") === "ville-asie-2" && nomSalle(1, "ameriques") === "ville-ameriques");
verifier("salles : nom de ville piégé refusé", nomSalle(1, "../x") === "villa" && nomSalle(1, "NEIGE") === "villa");
const noms = VV.ORDRE.map((id) => VV.VILLES[id].nom);
verifier("noms de villes tous différents", new Set(noms).size === VV.ORDRE.length, noms);
const interdits = /soléra.*(givrelac|mizukaze|rocamar)|abidjan|\bparis\b(?! et| des|\W*$)|tokyo|new york|los angeles|google|apple|samsung|coca|nike|mcdonald|starbucks/i;
for (const id of VV.ORDRE) {
  const P = VV.VILLES[id];
  const textes = JSON.stringify([P.nom, P.slogan, P.rues, P.avenues, P.lieux, VV.metiersDe(id)]).replace(/paris\)/g, "pari)");
  verifier(`${P.nom} : aucun nom réel ou de marque`, id === "afrique" || !interdits.test(textes));
  if (id === "afrique") continue;
  verifier(`${P.nom} : ${V.RUES.length} rues et ${V.AVENUES.length} avenues nommées`, P.rues?.length === V.RUES.length && P.avenues?.length === V.AVENUES.length && new Set([...P.rues, ...P.avenues]).size === V.RUES.length + V.AVENUES.length);
  const lieuxInconnus = Object.keys(P.lieux).filter((k) => !V.lieu(k));
  const lieuxManquants = V.LIEUX.filter((l) => l.id !== "aeroport" && !P.lieux[l.id]).map((l) => l.id);
  verifier(`${P.nom} : chaque lieu du plan est rebaptisé`, !lieuxInconnus.length && !lieuxManquants.length, { lieuxInconnus, lieuxManquants });
  const M = VV.metiersDe(id);
  const ok2 = Object.entries(M).every(([, m]) => m.nom && m.salaire > 0 && (!m.lieu || V.lieu(m.lieu) || VV.lieuxPropresDe(id).some((q) => q.id === m.lieu)));
  verifier(`${P.nom} : métiers valides (lieux existants, salaires)`, ok2);
  verifier(`${P.nom} : mêmes salaires que Soléra pour les métiers de base`, Object.keys(C.METIERS).every((k) => M[k].salaire === C.METIERS[k].salaire));
  verifier(`${P.nom} : un métier propre à la ville`, Object.keys(M).length > Object.keys(C.METIERS).length);
  const plats = Object.entries(Vie.NOURRITURE).filter(([, a]) => a.villes?.includes(baseDeVille(id)));     // la cuisine est celle du pays
  verifier(`${P.nom} : sa propre cuisine (≥ 5 plats ; ≥ 3 en Akwabie, dont la cuisine de base est partout)`, plats.length >= (baseDeVille(id) === "afrique" ? 3 : 5), plats.length);
  verifier(`${P.nom} : les plats du pays ne se vendent que dans le pays`, plats.every(([, a]) => Vie.venduDans(a, id) && (baseDeVille(id) === "afrique" || !Vie.venduDans(a, "afrique"))));
  verifier(`${P.nom} : prix du pain cohérent (FCFA, niveau ${P.prix})`, (() => { Vie.ECHELLE.prix = 1; const k = Vie.prixNourriture("pain", 1, P.prix); return k === Math.round(150 * P.prix); })());
}
verifier("les plats africains ne se vendent qu'à Soléra", ["garba", "alloco", "attieke"].every((k) => Vie.venduDans(Vie.NOURRITURE[k], "afrique") && !Vie.venduDans(Vie.NOURRITURE[k], "neige")));
verifier("les métiers de Soléra sont inchangés", VV.metiersDe("afrique") === VV.metiersDe("afrique") && Object.keys(VV.metiersDe("afrique")).length === Object.keys(C.METIERS).length + Object.keys(VV.VILLES.afrique.metiersPropres).length && VV.metiersDe("afrique").caissier.ou === C.METIERS.caissier.ou);
let sym = true; let positifs = true;
for (const a of VV.ORDRE) for (const b of VV.ORDRE) {
  const p = VV.prixVol(a, b);
  if (a === b || VV.memePays(a, b)) { if (p !== 0) positifs = false; continue; }          // sur place ou dans le meme pays : pas d'avion (le train)
  if (p !== VV.prixVol(b, a)) sym = false;
  if (!(p >= 100000 && p <= 600000)) positifs = false;
}
verifier("vols : prix symétriques, 100 000 à 600 000 F, aucun vol sur place ni dans le même pays", sym && positifs);
verifier("vols : le prix ne dépend que des deux pays", VV.prixVol("sanbara", "fjordhavn") === VV.prixVol("afrique", "neige") && VV.prixVol("sierra", "afrique") === VV.prixVol("ameriques", "sanbara"));
verifier("vols : un vol coûte plus que le tour panoramique", VV.prixVol("afrique", "neige") > A.BILLETS.panoramique.prix);
verifier("heures locales dans 0..24", VV.ORDRE.every((id) => { const h = VV.heureLocale(id); return h >= 0 && h < 24; }));
verifier("jour court en hiver nordique", VV.lumiere("neige", 16.4) < 0.6 && VV.lumiere("afrique", 16.4) === 1 && VV.lumiere("neige", 12) === 1 && VV.lumiere("asie", 2) === 0);
// les restaurants (manger assis, rendez-vous)
verifier("5 restaurants à table, tous des lieux du plan", R.IDS_RESTOS.length === 5 && R.IDS_RESTOS.every((id) => V.lieu(id)));
for (const id of VV.ORDRE) {
  const noms = R.IDS_RESTOS.map((r) => V.lieu(r) && (VV.nomLieu(id, r, V.lieu(r).nom)));
  verifier(`${VV.VILLES[id].nom} : chaque restaurant a un nom, une carte d'au moins 3 plats vendus dans la ville`, noms.every(Boolean) && R.IDS_RESTOS.every((r) => R.carte(r, id).filter((k) => Vie.NOURRITURE[k] && Vie.venduDans(Vie.NOURRITURE[k], id)).length >= 3), R.IDS_RESTOS.map((r) => [r, R.carte(r, id)]));
}
verifier("chaque restaurant a son bar (boissons à table)", R.IDS_RESTOS.filter((r) => r !== "garba").every((r) => Vie.BARS[r]?.boissons?.length));
verifier("service à table : +25 %", R.prixAssis(1000) === 1250 && Vie.prixNourriture("ramen", R.SUPPLEMENT_SALLE, 0.9) === Math.round(1100 * 1.25 * 0.9));
verifier("les restaurants ne se chevauchent pas et ne touchent pas les autres lieux", R.IDS_RESTOS.every((r) => V.LIEUX.every((l) => l.id === r || l.x1 <= V.lieu(r).x0 || l.x0 >= V.lieu(r).x1 || l.z1 <= V.lieu(r).z0 || l.z0 >= V.lieu(r).z1 || (r === "garba" && l.id === "garba"))));
verifier("le plan commun reste celui de Soléra (collisions identiques)", V.LIEUX.length > 25 && V.RUES[1].nom === "Rue 3" && V.lieu("marche").nom === "Marché de Soléra");

// ------------------------------------------------------------ 2. les robots
const memes = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const BASE = process.env.BASE || "http://localhost:8788";
const dors = (ms) => new Promise((r) => setTimeout(r, ms));
const joignable = !process.argv.includes("--sans-serveur") && await fetch(`${BASE}/villa/`).then((r) => r.ok).catch(() => false);
if (!joignable) console.log("— serveurs locaux absents : essais réseau sautés (lancez `npm run local` et `wrangler dev` dans villa-serveur) —");
else {
  const lot = Date.now().toString(36).slice(-5);
  const courriels = ["a", "b", "c", "d", "e"].map((x) => `essai.villes.${lot}${x}@example.com`);
  // de vrais joueurs, inscrits par le parcours normal (voir banc/joueurs_essai.mjs)
  const cookies = [];
  for (const [i, e] of courriels.entries()) cookies.push((await creerJoueur(BASE, e, pseudoDe(lot, i))).cookie);
  const robot = (cookie, ville) => new Promise((res, rej) => {
    const ws = new WebSocket(`${BASE.replace("http", "ws")}/api/villa/entrer${ville ? `?ville=${ville}` : ""}`, { headers: { cookie, origin: BASE } });
    const r = { ws, recus: [], envoyer: (m) => ws.send(JSON.stringify(m)), attendre: async (f, ms = 8000) => { const fin = Date.now() + ms; while (Date.now() < fin) { const x = r.recus.find(f); if (x) return x; await dors(100); } return null; } };
    ws.on("message", (d) => r.recus.push(JSON.parse(String(d))));
    ws.on("open", () => res(r));
    ws.on("error", rej);
  });
  const a = await robot(cookies[0], null);                // sans choix : Soléra
  const b = await robot(cookies[1], "neige");
  const c = await robot(cookies[2], "neige");
  const d = await robot(cookies[3], "asie");
  const e = await robot(cookies[4], "ameriques");
  const bienvenues = await Promise.all([a, b, c, d, e].map((x) => x.attendre((m) => m.t === "bienvenue")));
  verifier("bienvenue : la ville annoncée est la bonne", bienvenues.map((m) => m?.villeId).join() === "afrique,neige,neige,asie,ameriques", bienvenues.map((m) => m?.villeId));
  await dors(1500);
  const vus = (x) => x.recus.filter((m) => m.t === "arrive").map((m) => m.joueur?.id);
  const idsB = bienvenues[1]?.moi; const idsC = bienvenues[2]?.moi;
  verifier("la même ville se voit (neige ↔ neige)", vus(b).includes(idsC) && vus(c).includes(idsB) || (bienvenues[2]?.joueurs || []).some((j) => j.id === idsB));
  verifier("les villes sont séparées (neige ne voit ni Soléra, ni l'Asie, ni les Amériques)", [bienvenues[0].moi, bienvenues[3].moi, bienvenues[4].moi].every((id) => !vus(b).includes(id) && !(bienvenues[1].joueurs || []).some((j) => j.id === id)));
  // le vol : au comptoir du terminal, billet Soléra -> neige
  const w = V.versMonde(A.TERMINAL.comptoir.x, A.TERMINAL.comptoir.z);
  a.envoyer({ t: "bouge", x: w.x, z: w.z, r: 0, a: 0, y: 0 });
  await dors(600);
  a.envoyer({ t: "vie", action: "aero-etat" });
  const etat = await a.attendre((m) => m.t === "aero" && m.type === "etat");
  // (8 villes : les vols ne vont que vers les autres PAYS ; dans son pays, on prend le train)
  const attendues = VV.ORDRE.filter((id) => id !== "afrique" && VV.VILLES[id].pays !== VV.VILLES.afrique.pays);
  verifier(`aéroport : ${attendues.length} destinations (les villes des autres pays) avec prix et emoji`, attendues.length > 0 && etat?.villes?.length === attendues.length && memes(etat.villes.map((v) => v.id), attendues) && etat.villes.every((v) => v.prix === VV.prixVol("afrique", v.id) && v.prix > 0 && v.emoji), etat?.villes);
  a.envoyer({ t: "vie", action: "aero-ville", ville: "pluton" });
  const refus = await a.attendre((m) => m.t === "erreur" && /destination/.test(m.message || ""));
  verifier("aéroport : destination inconnue refusée", Boolean(refus));
  a.envoyer({ t: "vie", action: "aero-ville", ville: "neige" });
  // le billet passe par l'ecran d'embarquement (lib/jeux/voyages.js) : l'ordre de voyager n'arrive qu'a la fin des 12 s
  const traversee = await a.attendre((m) => m.t === "voy" && m.type === "traversee", 6000);
  await dors((traversee?.ticket?.reste || 12000) + 1200);
  a.envoyer({ t: "vie", action: "voy-arriver" });
  const voyage = await a.attendre((m) => m.t === "voyage", 6000);
  const achat = a.recus.find((m) => m.t === "achat" && /Billet/.test(m.texte || ""));
  verifier("vol Soléra → Givrelac : billet payé puis ordre de voyage", voyage?.ville === "neige" && achat?.prix === VV.prixVol("afrique", "neige"), { voyage, achat });
  for (const x of [a, b, c, d, e]) x.ws.close();
  await dors(300);
}
console.log(`\n${ok}/${total} vérifications réussies${echecs.length ? ` — ÉCHECS : ${echecs.join(" | ")}` : ""}`);
process.exit(echecs.length ? 1 : 0);
