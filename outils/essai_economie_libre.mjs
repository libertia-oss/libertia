// Banc de l'ECONOMIE LIBRE (etape 1) : plusieurs entreprises, charges, faillite, licenciement, plusieurs emplois, changement de type
// d'entrepreneur sans limite, pas d'argent infini. Sans reseau : la vraie classe Villa en memoire, horloge reglable
// (outils/banc/monde_memoire.mjs).
//   node outils/essai_economie_libre.mjs
// Sortie 0 = tout est bon.
import { creerMonde, horloge } from "./banc/monde_memoire.mjs";
import * as F from "../lib/jeux/finance.js";
import * as L from "../lib/jeux/economie-libre.js";

let ok = 0;
let total = 0;
const echecs = [];
const verifier = (nom, condition, detail = "") => {
  total++;
  if (condition) ok++; else echecs.push(nom);
  console.log(`${condition ? "✅" : "❌"} ${nom}${condition ? "" : `  → ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 400)}`}`);
};
const titre = (t) => console.log(`\n— ${t}`);
const H = 3600000;
const J = 24 * H;
horloge.regler(Date.parse("2026-11-02T12:00:00Z"));          // midi a Solera : dans les horaires de la plupart des postes

// pas de MODE_ESSAI : les vraies durees (1 h = 1 h) et les vrais horaires
const m = await creerMonde({ env: {} });
const d = m.d;
// (pas de base de donnees ici : les competences viennent de la vie du joueur)
d.competencesDe = async function (id) { const v = this.vieDe(id); return { acquises: { ...v.competences }, progres: {}, nouveau: false }; };
const texteCourrier = (j) => (j.vie().courrier || []).map((c) => `${c.titre} ${c.texte}`).join(" || ");

// ---------------------------------------------------------------- 1. des entreprises sans maximum
titre("1. entreprises : plus de maximum, plusieurs du meme type");
const chef = await m.joueur("Chef", { lieu: "galerie" });
chef.vie().argent = 5e8;
const noms = [];
// (integration 31/10 : 3 s entre deux creations, garde-fou du double clic ; on laisse passer 4 s entre chaque)
for (let i = 0; i < 6; i++) { horloge.avancer(4000); const r = await chef.agir({ action: "biz-creer", type: "garage", nom: `Garage ${i + 1}` }); noms.push(r.erreur); }
{ const r = await chef.agir({ action: "biz-creer", type: "garage", nom: "Double clic" }); verifier("double clic : la 2e création dans la même seconde est refusée", Boolean(r.erreur), r.erreur); }
verifier("6 garages de suite (même type, bien plus que l'ancien maximum de 3)", noms.every((e) => !e), noms);
for (const t of ["restaurant", "bar", "supermarche", "telephones", "animalerie"]) { horloge.avancer(4000); const r = await chef.agir({ action: "biz-creer", type: t }); if (r.erreur) noms.push(r.erreur); }
const ent = await d.chargerEntreprises();
verifier("11 entreprises à la fois", (ent[chef.id] || []).length === 11, (ent[chef.id] || []).length);
verifier("aucun texte ne parle encore d'un maximum de 3", !JSON.stringify(await (async () => { const r = await chef.agir({ action: "biz-liste" }); return r.messages; })()).includes("maximum"));
verifier("F.MAX_ENTREPRISES n'existe plus", F.MAX_ENTREPRISES === undefined);

// ---------------------------------------------------------------- 2. les charges rongent la caisse
titre("2. charges : chaque heure, salaires + loyer + entretien + taxe");
const solo = await m.joueur("Solo", { lieu: "galerie" });
solo.vie().argent = 5e7;
await solo.agir({ action: "biz-creer", type: "restaurant", nom: "Chez Solo" });
const resto = d.entreprises[solo.id][0];
const ch = L.chargesHoraires(F.ENTREPRISES.restaurant.capital, 1);
verifier("charges du restaurant niveau 1 : 40 % du revenu nominal", ch.total === Math.round(F.ENTREPRISES.restaurant.capital * 0.004 * 0.4) || Math.abs(ch.total - 400) <= 2, ch);
const avant = resto.caisse;
horloge.avancer(H);
await solo.agir({ action: "biz-liste" });
const apres = resto.caisse;
const nominal = F.revenuHoraire("restaurant", 1);
verifier("une heure plus tard la caisse a bougé de (ventes selon la conjoncture − charges − taxe)", apres !== avant && apres - avant <= nominal * 1.8 - ch.total && apres - avant >= -ch.total - 1, { avant, apres });
verifier("le suivi comptable garde salaires, loyer, entretien", resto.compta && resto.compta.salaires === ch.salaires && resto.compta.loyer === ch.loyer && resto.compta.entretien === ch.entretien, resto.compta);

// ---------------------------------------------------------------- 3. la dette puis la FAILLITE
titre("3. une entreprise négligée : dette puis FAILLITE (saisie, message clair)");
const perdant = await m.joueur("Perdant", { lieu: "galerie" });
perdant.vie().argent = 2e6;
await perdant.agir({ action: "biz-creer", type: "bar", nom: "Le Naufrage" });
const bar = d.entreprises[perdant.id][0];
const argentAvant = perdant.vie().argent;
let jours = 0;
let dette = false;
while (d.entreprises[perdant.id].length && jours < 40) {
  horloge.avancer(6 * H);
  jours += 0.25;
  await d.balayerEntreprises(true);
  if ((bar.caisse || 0) < 0) dette = true;
}
// L12 : l'absence seule ne tue plus l'entreprise (avant : certaine en 3 a 5 jours, spirale dette -> plus de ventes -> faillite). Elle ne rapporte
// plus rien au-dela de 12 h de caisse, c'est son prix. Une vraie faillite exige un vrai malheur : on le provoque (dette au-dela du seuil).
verifier("négligée 40 jours : l'entreprise survit (l'absence seule ne mène plus à la faillite)", d.entreprises[perdant.id].length === 1, { jours, caisse: bar.caisse });
verifier("négligée 40 jours : elle ne gagne plus rien au-delà de 12 h (caisse au plus 12 h de revenu)", (bar.caisse || 0) <= F.CAISSE_MAX_HEURES * F.revenuHoraire("bar", 1), bar.caisse);
bar.caisse = -(L.seuilFaillite(F.ENTREPRISES.bar.capital, 1) + 1000);          // un gros sinistre de trop
await d.balayerEntreprises(true);
verifier("dette au-delà du seuil : faillite", d.entreprises[perdant.id].length === 0, { caisse: bar.caisse });
const courrier = texteCourrier(perdant);
verifier("message de faillite clair (charges, saisie, argent personnel protégé, délai)", /FAILLITE/.test(courrier) && /saisi/.test(courrier) && /argent personnel/.test(courrier) && /24 h/.test(courrier), courrier.slice(0, 300));
verifier("l'argent personnel n'est pas touché par la faillite", perdant.vie().argent === argentAvant, [perdant.vie().argent, argentAvant]);
verifier("la faillite est inscrite sur la vie du joueur", perdant.vie().faillite?.n === 1);
const r1 = await perdant.agir({ action: "biz-creer", type: "bar" });
verifier("pas de nouvelle entreprise dans les 24 h qui suivent", /faillite/.test(r1.erreur || ""), r1.erreur);
horloge.avancer(25 * H);
const r2 = await perdant.agir({ action: "biz-creer", type: "bar" });
verifier("…puis on peut recommencer", !r2.erreur, r2.erreur);

// ---------------------------------------------------------------- 4. renflouer / tresorerie : on peut sauver son entreprise
titre("4. renflouer la caisse sauve l'entreprise");
const prudent = await m.joueur("Prudent", { lieu: "galerie" });
prudent.vie().argent = 2e7;
await prudent.agir({ action: "biz-creer", type: "supermarche", nom: "Prudent Market" });
const sup = d.entreprises[prudent.id][0];
let sauve = 0;
for (let i = 0; i < 160; i++) {                     // 40 jours sans encaisser, mais en renflouant des que la dette approche
  horloge.avancer(6 * H);
  await d.balayerEntreprises(true);
  if (!d.entreprises[prudent.id].length) break;
  const S = d.santeEntreprise(sup, Date.now());
  if (S.dette > S.seuil * 0.4) { const r = await prudent.agir({ action: "eco-renflouer", id: sup.id, montant: S.dette + 200000 }); if (!r.erreur) sauve++; }
}
verifier("renfloué à temps : toujours là après 40 jours", d.entreprises[prudent.id].length === 1, { sauve });
const enc = await prudent.agir({ action: "biz-encaisser", id: sup.id, garder: 100000 });
verifier("encaisser en gardant de la trésorerie (le reste seulement)", sup.caisse >= 100000 - 1 || enc.erreur, { caisse: sup.caisse, erreur: enc.erreur });
const dans = await (async () => { sup.caisse = -5000; return prudent.agir({ action: "biz-encaisser", id: sup.id }); })();
verifier("encaisser une caisse à découvert est refusé avec un message clair", /découvert/.test(dans.erreur || ""), dans.erreur);

// ---------------------------------------------------------------- 5. les sinistres et la conjoncture existent vraiment
titre("5. conjoncture et sinistres : du risque réel");
let crises = 0, booms = 0, sinistres = 0;
for (let i = 0; i < 24 * 365; i += L.BLOC_CONJONCTURE_H) { const c = L.conjoncture("bar", i, 4242); if (c < 0.45) crises++; if (c > 1.3) booms++; }
for (let j = 0; j < 3650; j++) if (L.sinistre("b1", j, 4242)) sinistres++;
verifier("environ 12 % de crises et 12 % de booms sur un an", crises / 1095 > 0.07 && crises / 1095 < 0.18 && booms / 1095 > 0.07 && booms / 1095 < 0.18, { crises, booms });
verifier("environ 3 % de jours avec un sinistre", sinistres / 3650 > 0.015 && sinistres / 3650 < 0.05, sinistres);
let somme = 0, n = 0;
for (let i = 0; i < 24 * 365 * 3; i++) { somme += L.conjoncture("restaurant", i, 777); n++; }
verifier("conjoncture moyenne un peu sous 1 (risque ET espérance positive)", somme / n > 0.85 && somme / n < 1.0, somme / n);
// l'esperance de gain d'une entreprise geree (encaissee toutes les 12 h) reste positive mais bien plus faible qu'avant les charges
const gere = await m.joueur("Gere", { lieu: "galerie" });
gere.vie().argent = 5e7;
await gere.agir({ action: "biz-creer", type: "garage", nom: "Garage géré" });
const gg = d.entreprises[gere.id][0];
let net = 0;
for (let k = 0; k < 60 * 2; k++) { horloge.avancer(12 * H); await d.balayerEntreprises(true); if (!d.entreprises[gere.id].includes(gg)) break; if (gg.caisse > 0) { net += gg.caisse; gg.caisse = 0; gg.passif = 0; } }
const parJour = net / 60;
const brutJour = F.revenuHoraire("garage", 1) * 24;
verifier("garage géré 60 jours : rapporte moins que le revenu nominal (charges + taxe + conjoncture)", d.entreprises[gere.id].includes(gg) ? parJour < brutJour * 0.85 : true, { parJour: Math.round(parJour), brutJour });

// ---------------------------------------------------------------- 6. les emplois : autant que l'on veut, mais des horaires et des objectifs
titre("6. emplois : plusieurs postes, horaires, objectifs, avertissements, LICENCIEMENT");
horloge.regler(Date.parse("2026-11-09T12:00:00Z"));
const t = await m.joueur("Travailleur", { lieu: "supermarche" });
t.vie().argent = 1e6;
let r = await t.agir({ action: "metier-postuler", id: "caissier" });
verifier("embauché comme caissier, horaires et objectif annoncés", !r.erreur && /Horaires de 7 h à 19 h/.test(r.achat || "") && /objectif 6/.test(r.achat || ""), r);
t.allerLieu("alaba");
r = await t.agir({ action: "metier-postuler", id: "serveur" });
verifier("2e poste (serveur) refusé à cause de l'attente de 5 h ? non : rien ne bloque tant qu'on n'a pas démissionné", !r.erreur, r.erreur);
t.allerLieu("garba");
r = await t.agir({ action: "metier-postuler", id: "cuisinier" });
verifier("3e poste (cuisinier)", !r.erreur, r.erreur);
t.allerLieu("marche");
r = await t.agir({ action: "metier-postuler", id: "marchand" });
verifier("4e poste (marchand)", !r.erreur && t.vie().emplois.length === 4, r.erreur);
verifier("l'ancien champ « emploi » reste le premier poste (compatibilité)", t.vie().emploi?.id === "caissier");
r = await t.agir({ action: "metier-postuler", id: "caissier" });
verifier("pas deux fois le même poste", /déjà/.test(r.erreur || ""), r.erreur);
// travailler : sur place seulement, bon poste choisi tout seul
t.allerLieu("garba");
t.vie().besoins.energie = 100; t.vie().besoins.faim = 100;
r = await t.agir({ action: "metier-travailler" });
verifier("« travailler » choisit le poste de l'endroit (cuisinier)", /🍛/.test(r.achat || "") && /1\/6/.test(r.achat || ""), r.achat || r.erreur);
r = await t.agir({ action: "metier-travailler" });
verifier("pas deux services d'affilée au même poste (pause d'une minute)", /patience/.test(r.erreur || ""), r.erreur);
// hors horaires
const jour0 = Date.parse("2026-11-09T12:00:00Z");
horloge.regler(Date.parse("2026-11-09T22:30:00Z"));
const hors = await t.agir({ action: "metier-travailler", id: "cuisinier" });
verifier("hors horaires (cuisinier : 6 h à 16 h) : refusé avec les horaires", /Hors horaires/.test(hors.erreur || "") && /6 h à 16 h/.test(hors.erreur || ""), hors.erreur);

// l'assidu tient son objectif chaque jour ; le travailleur (4 postes, 1 service) ne le tient nulle part
horloge.regler(jour0);
const assidu = await m.joueur("Assidu", { lieu: "supermarche" });
await assidu.agir({ action: "metier-postuler", id: "caissier" });
const jourSuivant = async (j, combien = 1) => { for (let k = 0; k < combien; k++) { horloge.regler(Date.parse("2026-11-09T12:00:00Z") + (j + k) * J); } };
const servir = async (p, n) => { for (let k = 0; k < n; k++) { p.vie().besoins.energie = 100; p.vie().besoins.faim = 100; horloge.avancer(61000); await p.agir({ action: "metier-travailler" }); } };
await servir(assidu, 6);
await jourSuivant(1);
await assidu.agir({ action: "metier-liste" });
await t.agir({ action: "metier-liste" });
verifier("J+1 : le jour d'embauche n'est jamais jugé (aucun avertissement)", t.vie().emplois.every((p) => p.avert === 0) && assidu.vie().emplois[0].avert === 0, t.vie().emplois);
await servir(assidu, 6);
await jourSuivant(2);
await assidu.agir({ action: "metier-liste" });
await t.agir({ action: "metier-liste" });
verifier("J+2 : l'assidu (6 services le J+1) n'a rien", assidu.vie().emplois[0].avert === 0, assidu.vie().emplois[0]);
verifier("J+2 : le travailleur n'a rien fait le J+1 → AVERTISSEMENT sur ses 4 postes", t.vie().emplois.length === 4 && t.vie().emplois.every((p) => p.avert === 1) && /Avertissement/.test(texteCourrier(t)), t.vie().emplois.map((p) => p.avert));
await servir(assidu, 6);
await jourSuivant(3);
await assidu.agir({ action: "metier-liste" });
await t.agir({ action: "metier-liste" });
verifier("J+3 : DERNIER avertissement", t.vie().emplois.every((p) => p.avert === 2) && /Dernier avertissement/.test(texteCourrier(t)), t.vie().emplois.map((p) => p.avert));
await servir(assidu, 6);
await jourSuivant(4);
await assidu.agir({ action: "metier-liste" });
await t.agir({ action: "metier-liste" });
verifier("J+4 : LICENCIÉ·E de tous ses postes", t.vie().emplois.length === 0 && t.vie().emploi === null && /LICENCI/.test(texteCourrier(t)), { emplois: t.vie().emplois, c: texteCourrier(t).slice(0, 200) });
verifier("…le message dit pourquoi (objectif manqué 3 jours) et les conséquences", /3 jours/.test(texteCourrier(t)) && /ancienneté/.test(texteCourrier(t)), texteCourrier(t).slice(0, 300));
verifier("l'assidu garde son poste après 4 jours", assidu.vie().emplois.length === 1 && assidu.vie().emplois[0].avert === 0);
t.allerLieu("supermarche");
const rep = await t.agir({ action: "metier-postuler", id: "caissier" });
verifier("licencié : impossible de reprendre un poste avant 5 h (attente d'embauche)", /attendez/.test(rep.erreur || ""), rep.erreur);
horloge.avancer(6 * H);
const rep2 = await t.agir({ action: "metier-postuler", id: "caissier" });
verifier("…puis ce poste précis reste fermé 24 h", /licencié/.test(rep2.erreur || ""), rep2.erreur);
horloge.avancer(19 * H);
t.allerLieu("supermarche");
const rep3 = await t.agir({ action: "metier-postuler", id: "caissier" });
verifier("…puis on peut le reprendre", !rep3.erreur, rep3.erreur);

// une longue absence : au plus 3 jours juges d'un coup (pas de gouffre), et le pardon (2 jours reussis effacent un avertissement)
const absent = await m.joueur("Absent", { lieu: "supermarche" });
await absent.agir({ action: "metier-postuler", id: "caissier" });
horloge.avancer(10 * J);
await absent.agir({ action: "metier-liste" });
verifier("absent 10 jours : licencié (3 jours manqués comptés au plus)", absent.vie().emplois.length === 0 && /LICENCI/.test(texteCourrier(absent)));
const pardon = L.jugerJours({ avert: 1, serie: 0 }, [{ jour: "a", n: 6 }, { jour: "b", n: 6 }], 6);
verifier("2 jours réussis de suite effacent un avertissement", pardon.avert === 0 && !pardon.renvoye, pardon);

// ---------------------------------------------------------------- 7. metiers du numerique : plusieurs postes, mais pas plus d'argent
titre("7. cumuler les postes du numérique ne multiplie pas l'argent");
const num = await m.joueur("Num", { lieu: "esatic" });
num.vie().competences = { "dev-web": 1, iot: 1, cybersecurite: 1, "dev-mobile": 1, "ia-automatisation": 1, "machine-learning": 1 };
for (const id of ["dev-web", "iot", "cyber", "dev-mobile", "ingenieur-ia", "data-scientist"]) { const x = await num.agir({ action: "metier-postuler", id }); if (x.erreur) console.log("   ", id, x.erreur); }
verifier("6 postes du numérique cumulés", num.vie().emplois.length === 6, num.vie().emplois.map((p) => p.id));
const avantNum = num.vie().argent;
let payes = 0;
horloge.regler(Date.parse("2026-11-20T09:00:00Z"));
for (const id of ["dev-web", "iot", "cyber", "dev-mobile", "ingenieur-ia", "data-scientist"]) { horloge.avancer(60000); num.vie().besoins.energie = 100; num.vie().besoins.faim = 100; const x = await num.agir({ action: "metier-travailler", id }); if (!x.erreur) payes++; }
verifier("6 postes, 6 tentatives le même jour : le 6e service est refusé (5 au plus par jour, tous postes confondus)", payes === L.SERVICES_NUMERIQUES_JOUR, payes);
horloge.avancer(24 * H);
num.vie().besoins.energie = 100; num.vie().besoins.faim = 100;
const demain = await num.agir({ action: "metier-travailler", id: "dev-web" });
verifier("le lendemain, le compteur est remis à zéro", !demain.erreur, demain.erreur);
verifier("…et ça rapporte au plus 5 salaires (pas 6 postes × 5 h)", num.vie().argent - avantNum <= L.SERVICES_NUMERIQUES_JOUR * 800000 * 1.5, num.vie().argent - avantNum);

// ---------------------------------------------------------------- 8. le type d'entrepreneur : plus de limite par jour
titre("8. type d'entrepreneur : changer autant qu'on veut");
const ent2 = await m.joueur("Changeur", { lieu: "galerie" });
const types = ["fondateur", "repreneur", "investisseur", "gestionnaire", "bailleur", "fondateur", "gestionnaire", "repreneur"];
const erreurs = [];
for (const ty of types) { horloge.avancer(4000); const x = await ent2.agir({ action: "entr-type", type: ty }); erreurs.push(x.erreur); }
verifier("8 changements de type en quelques secondes de jeu, sans « une fois par jour »", erreurs.every((e) => !e) && ent2.vie().profil.entrepreneur === "repreneur", erreurs);
const vite = await ent2.agir({ action: "entr-type", type: "bailleur" });
verifier("seul garde-fou : 3 s entre deux changements (technique)", /instant/.test(vite.erreur || ""), vite.erreur);

// ---------------------------------------------------------------- 9. investir chez un autre : on peut tout perdre
titre("9. associés : la faillite emporte leur mise");
horloge.regler(Date.parse("2026-12-01T12:00:00Z"));
const patron = await m.joueur("Patron", { lieu: "galerie" });
patron.vie().argent = 3e7;
await patron.agir({ action: "biz-creer", type: "bar", nom: "Bar des Risques" });
const barR = d.entreprises[patron.id][0];
const invest = await m.joueur("Invest", { lieu: "galerie" });
barR.associes = [{ id: invest.id, nom: "Invest", part: 30 }];
let k = 0;
while (d.entreprises[patron.id].length && k++ < 40) { horloge.avancer(6 * H); await d.balayerEntreprises(true); }
barR.caisse = -(L.seuilFaillite(F.ENTREPRISES.bar.capital, 1) + 1000);          // L12 : l'absence seule ne suffit plus, il faut un vrai malheur
await d.balayerEntreprises(true);
verifier("le bar en dette au-delà du seuil fait faillite", d.entreprises[patron.id].length === 0);
verifier("l'associé est prévenu : il perd sa mise", /perdus/.test(texteCourrier(invest)) && /tout perdre/.test(texteCourrier(invest)), texteCourrier(invest).slice(0, 200));

// ---------------------------------------------------------------- 10. aucune creation d'argent
titre("10. pas d'argent infini");
const eco = await m.joueur("Eco", { lieu: "galerie" });
eco.vie().argent = 1e6;
const depart = eco.vie().argent;
await eco.agir({ action: "biz-creer", type: "restaurant", nom: "Eco" });
const e1 = d.entreprises[eco.id][0];
for (let j = 0; j < 20; j++) { horloge.avancer(J); await d.balayerEntreprises(true); if (!d.entreprises[eco.id].includes(e1)) break; if (e1.caisse > 0) await eco.agir({ action: "biz-encaisser", id: e1.id }); }
const gagne = eco.vie().argent - depart + F.ENTREPRISES.restaurant.capital;
verifier("20 jours de restaurant encaissé chaque jour : au plus 20 × 12 h de revenu nominal", gagne <= 20 * 12 * F.revenuHoraire("restaurant", 1) * 1.2, gagne);
const fermer = d.entreprises[eco.id].includes(e1) ? await eco.agir({ action: "biz-fermer", id: e1.id }) : null;
verifier("fermer rend la moitié de la valeur au plus (jamais le prix d'achat)", !fermer || eco.vie().argent - depart < 20 * 12 * F.revenuHoraire("restaurant", 1) * 1.2 + F.ENTREPRISES.restaurant.capital * 0.5);

// ---------------------------------------------------------------- 11. la vie voyage de ville en ville sans rien perdre ni doubler
titre("11. continuité entre villes : postes, bourse, location, faillite voyagent avec la vie, sans copie vivante en double");
const { viePropre } = await import("../villa-serveur/vie.js");
const vg = await m.joueur("Voyageur", { lieu: "supermarche" });
await vg.agir({ action: "metier-postuler", id: "caissier" });
vg.vie().argent = 1e7;
await vg.agir({ action: "bourse-acheter", id: "banque", n: 50 });
await vg.agir({ action: "bourse-acheter", id: "tech", n: 10, ordre: "limite", limite: 100 });
vg.vie().parcelles = ["p1", "p2"]; vg.vie().parcelle = "p1";
vg.vie().vehicules.push("limousine");
await vg.agir({ action: "rev-agence-mettre", kind: "vehicule", ref: "limousine" });
vg.vie().faillite = { n: 2, derniere: Date.now() - 1000 };
vg.vie().renvoyes = { serveur: Date.now() + 5 * H };
const copie = JSON.parse(JSON.stringify(vg.vie()));
const arrivee = viePropre(d.vieDepuis(copie));
verifier("à l'arrivée : mêmes postes, même portefeuille, mêmes ordres (argent bloqué compris)", JSON.stringify(arrivee.emplois) === JSON.stringify(vg.vie().emplois) && JSON.stringify(arrivee.portefeuille) === JSON.stringify(vg.vie().portefeuille) && JSON.stringify(arrivee.bourse.ordres) === JSON.stringify(vg.vie().bourse.ordres) && arrivee.bourse.ordres.length === 1);
verifier("la location à l'agence et la limousine suivent le joueur", arrivee.revenus.agence.length === 1 && arrivee.revenus.agence[0].ref === "limousine" && !arrivee.vehicules.includes("limousine"));
verifier("la faillite et les postes fermés (licenciement) suivent aussi : pas de contournement en changeant de ville", arrivee.faillite.n === 2 && arrivee.renvoyes.serveur > Date.now());
verifier("même argent à l'arrivée (rien créé ni perdu)", arrivee.argent === vg.vie().argent);
const f1 = d.fortuneDe(vg.vie(), vg.id, Date.now()); const f2 = d.fortuneDe(arrivee, vg.id, Date.now());
verifier("même fortune des deux côtés (ordres limités et véhicule loué comptés)", f1.total === f2.total && f1.bourse >= vg.vie().bourse.ordres[0].reserve, [f1.total, f2.total]);

console.log(`\n${ok}/${total} vérifications réussies${echecs.length ? ` — ÉCHECS : ${echecs.join(" · ")}` : ""}`);
m.fermer();
process.exit(echecs.length ? 1 : 0);
