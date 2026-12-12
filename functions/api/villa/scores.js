// POST /api/villa/scores { jeu, valeur, duree_ms, config? } : un score de jeu solo de la villa.
//  - basket  : points du concours (5 postes x 5 ballons, le 5e vaut 2 points : 30 au plus) ;
//  - serpent : longueur atteinte a la borne d'arcade ;
//  - briques : points au casse-briques ;
//  - 2048, demineur : les autres jeux de la borne d'arcade ;
//  - tp-reseau : TP reussi, VERIFIE ici (le serveur refait le ping avec la configuration envoyee) ;
//  - course-voiture, course-moto : temps du contre-la-montre au circuit (le plus petit gagne) ;
//  - skate   : points d'une session au skatepark (figures, combos) ;
//  - boxe    : points de l'entrainement solo au ring (45 s) ;
//  - foot    : points du defi de tirs (10 tirs, 1 point le but, 3 la lucarne : 30 au plus).
// Chaque jeu a ses bornes de vraisemblance et un nombre d'envois par jour : un score invente est refuse.
import { compter, maintenant, preparer } from "../../../lib/base.js";
import { verifierTP } from "../../../lib/jeux/reseau.js";
import { erreur, json } from "../../../lib/outils.js";
import { visiteur } from "../../../lib/villa-site.js";

const JEUX = {
  basket: { parJour: 40, ok: (v, d) => v <= 30 && d >= 5000 && d <= 90000 && v <= d / 700 },   // 25 ballons, 5 a 2 points
  serpent: { parJour: 60, ok: (v, d) => v <= 400 && d >= v * 120 && d <= 60 * 60000 },
  briques: { parJour: 60, ok: (v, d) => v <= 5000 && d >= 5000 && v <= (d / 1000) * 60 },
  // 2048 : la somme des fusions ; au plus ~400 points par seconde de jeu
  2048: { parJour: 60, ok: (v, d) => v <= 1000000 && d >= 5000 && v <= (d / 1000) * 400 },
  // demineur (9 x 9, 10 mines) : 1000 - 5 par seconde ; une grille ne se gagne pas en moins de 4 s
  demineur: { parJour: 60, ok: (v, d) => v >= 100 && v <= 1000 && d >= 4000 && v <= Math.max(100, 1000 - 5 * Math.floor(d / 1000)) },
  // memory : 1000 au mieux, il faut au moins 8 coups (~6 s) ; blocs : au plus ~120 points par seconde de jeu
  memory: { parJour: 60, ok: (v, d) => v >= 100 && v <= 1000 && d >= 5000 && v <= Math.max(100, 1000 - 2 * Math.floor(d / 1000)) },
  blocs: { parJour: 60, ok: (v, d) => v <= 500000 && d >= 5000 && v <= (d / 1000) * 120 },
  "tp-reseau": { parJour: 20, ok: () => true },
  // skate : une session d'au moins 10 s ; au mieux ~4 000 points par seconde de session (combos x5)
  // foot : 10 tirs, au moins ~1 s chacun (le ballon doit arriver) ; 30 points au plus
  foot: { parJour: 40, ok: (v, d) => v <= 30 && d >= 8000 && d <= 30 * 60000 && v <= d / 300 },
  // boxe : l'entrainement solo de 45 s ; au plus ~40 points par cible et ~3 cibles par seconde
  boxe: { parJour: 60, ok: (v, d) => v <= 6000 && d >= 40000 && d <= 50000 },
  // courses au circuit (contre-la-montre, 3 tours) : le temps total en ms ; 3 tours de 7 s au moins
  "course-voiture": { parJour: 80, ok: (v, d) => v >= 21000 && v <= 20 * 60000 && d === v },
  "course-moto": { parJour: 80, ok: (v, d) => v >= 21000 && v <= 20 * 60000 && d === v },
  skate: { parJour: 60, ok: (v, d) => v <= 2000000 && d >= 10000 && d <= 6 * 3600000 && v <= (d / 1000) * 4000 },
};

export async function onRequestPost({ request, env }) {
  const { m, refus } = await visiteur(request, env);
  if (refus) return refus;
  let d = {};
  try {
    d = await request.json();
  } catch {
    return erreur(400, "Données illisibles.");
  }
  const jeu = String(d.jeu || "");
  const regle = JEUX[jeu];
  if (!regle) return erreur(404, "Jeu inconnu.");
  let valeur = Math.round(Number(d.valeur) || 0);
  const duree = Math.round(Number(d.duree_ms) || 0);
  if (jeu === "tp-reseau") {
    const r = verifierTP(d.config);
    if (!r.ok) return erreur(400, r.raison || "Le ping de PC1 vers PC2 ne passe pas encore.");
    valeur = 1;
  } else if (valeur < 0 || !regle.ok(valeur, duree)) {
    return erreur(400, "Score invraisemblable.");
  }
  if (!(await compter(env.DB, `score:${jeu}:${m.id}`, regle.parJour))) return erreur(429, "Assez de parties enregistrées pour aujourd’hui !");
  await preparer(env.DB);
  await env.DB.prepare("INSERT INTO villa_scores (membre_id, jeu, valeur, coups, cree_le) VALUES (?, ?, ?, ?, ?)")
    .bind(m.id, jeu, valeur, duree, maintenant()).run();
  const temps = jeu.startsWith("course-");                  // un temps : le plus petit est le meilleur
  const meilleur = await env.DB.prepare(`SELECT ${jeu === "tp-reseau" ? "COUNT(*)" : temps ? "MIN(valeur)" : "MAX(valeur)"} AS v FROM villa_scores WHERE membre_id = ? AND jeu = ?`).bind(m.id, jeu).first();
  return json(200, { ok: true, valeur, meilleur: meilleur.v, record: jeu !== "tp-reseau" && meilleur.v === valeur });
}
