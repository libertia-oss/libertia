// GET /api/villa/classements : les tableaux d'honneur de la villa (membres connectes seulement).
import { preparer } from "../../../lib/base.js";
import { json } from "../../../lib/outils.js";
import { SECTIONS_INFO } from "../../../lib/regles.js";
import { nomCourt, visiteur } from "../../../lib/villa-site.js";

export async function onRequestGet({ request, env }) {
  const { refus } = await visiteur(request, env);
  if (refus) return refus;
  await preparer(env.DB);
  const [rubik, defis, parties, gagnes, scores] = await env.DB.batch([
    env.DB.prepare(
      `SELECT s.membre_id, MIN(s.valeur) AS valeur, m.prenom, m.nom FROM villa_scores s JOIN membres m ON m.id = s.membre_id
       WHERE s.jeu = 'rubik' GROUP BY s.membre_id ORDER BY valeur LIMIT 10`,
    ),
    env.DB.prepare(
      `SELECT d.section, r.membre_id, SUM(d.points) AS points, COUNT(*) AS n, m.prenom, m.nom
       FROM villa_reponses r JOIN villa_defis d ON d.id = r.defi_id JOIN membres m ON m.id = r.membre_id
       WHERE r.resolu_le IS NOT NULL GROUP BY d.section, r.membre_id`,
    ),
    env.DB.prepare(
      `SELECT jeu, gagnant, blanc_id, noir_id FROM villa_parties WHERE gagnant IN ('blanc', 'noir')`,
    ),
    // jeux a plusieurs (Ludo, cartes, quartiers, Puissance 4, combat, mimes) : victoires par membre
    env.DB.prepare(
      `SELECT v.jeu, v.membre_id, COUNT(*) AS n, m.prenom, m.nom FROM villa_victoires v JOIN membres m ON m.id = v.membre_id
       GROUP BY v.jeu, v.membre_id`,
    ),
    // jeux solo : meilleur score (nombre de TP reussis pour le TP reseau)
    env.DB.prepare(
      `SELECT s.jeu, s.membre_id, CASE WHEN s.jeu = 'tp-reseau' THEN COUNT(*) WHEN s.jeu LIKE 'course-%' THEN MIN(s.valeur) ELSE MAX(s.valeur) END AS valeur, m.prenom, m.nom
       FROM villa_scores s JOIN membres m ON m.id = s.membre_id
       WHERE s.jeu IN ('basket', 'foot', 'boxe', 'course-voiture', 'course-moto', 'serpent', 'briques', '2048', 'demineur', 'memory', 'blocs', 'tp-reseau', 'skate') GROUP BY s.jeu, s.membre_id`,
    ),
  ]);
  // la saison : les victoires de MATCH (foot, basket) du mois en cours (elle repart de zero le 1er de chaque mois)
  const maintenant = new Date();
  const debutMois = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), 1)).toISOString();
  const saisonLignes = await env.DB.prepare(
    `SELECT v.jeu, v.membre_id, COUNT(*) AS n, m.prenom, m.nom FROM villa_victoires v JOIN membres m ON m.id = v.membre_id
     WHERE v.jeu IN ('foot-match', 'basket-match') AND v.fini_le >= ? GROUP BY v.jeu, v.membre_id ORDER BY n DESC`,
  ).bind(debutMois).all();
  const saison = { mois: debutMois.slice(0, 7), foot: [], basket: [] };
  for (const x of saisonLignes.results) (x.jeu === "foot-match" ? saison.foot : saison.basket).push({ nom: nomCourt(x), victoires: x.n });
  saison.foot.splice(10);
  saison.basket.splice(10);
  const parJeu = (lignes, cle) => {
    const r = {};
    for (const x of lignes) (r[x.jeu] = r[x.jeu] || []).push({ nom: nomCourt(x), [cle]: x[cle === "victoires" ? "n" : "valeur"] });
    // les temps de course : le plus petit gagne
    for (const [jeu, l] of Object.entries(r)) l.sort((a, b) => (jeu.startsWith("course-") ? a[cle] - b[cle] : b[cle] - a[cle])).splice(10);
    return r;
  };
  const noms = new Map();
  for (const x of [...rubik.results, ...defis.results]) noms.set(x.membre_id, nomCourt(x));
  const parSection = {};
  const total = new Map();
  for (const s of SECTIONS_INFO) parSection[s.slug] = [];
  for (const x of defis.results) {
    parSection[x.section]?.push({ nom: nomCourt(x), points: x.points, defis: x.n });
    total.set(x.membre_id, (total.get(x.membre_id) || 0) + x.points);
  }
  for (const liste of Object.values(parSection)) liste.sort((a, b) => b.points - a.points).splice(10);
  const victoires = { echecs: new Map(), dames: new Map() };
  for (const p of parties.results) {
    const id = p.gagnant === "blanc" ? p.blanc_id : p.noir_id;
    victoires[p.jeu]?.set(id, (victoires[p.jeu].get(id) || 0) + 1);
  }
  // Les noms des vainqueurs qui n'ont ni temps ni defi : on les lit en une fois.
  const manquants = [...new Set([...victoires.echecs.keys(), ...victoires.dames.keys()])].filter((id) => !noms.has(id));
  if (manquants.length) {
    const r = await env.DB.prepare(`SELECT id AS membre_id, prenom, nom FROM membres WHERE id IN (${manquants.map(() => "?").join(",")})`).bind(...manquants).all();
    for (const x of r.results) noms.set(x.membre_id, nomCourt(x));
  }
  const top = (carte) => [...carte.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, n]) => ({ nom: noms.get(id) || "Membre", victoires: n }));
  return json(200, {
    ok: true,
    rubik: rubik.results.map((x) => ({ nom: nomCourt(x), temps_ms: x.valeur })),
    defis: parSection,
    defis_general: [...total.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, points]) => ({ nom: noms.get(id) || "Membre", points })),
    echecs: top(victoires.echecs),
    dames: top(victoires.dames),
    victoires: parJeu(gagnes.results, "victoires"),
    scores: parJeu(scores.results, "valeur"),
    saison,
  });
}
