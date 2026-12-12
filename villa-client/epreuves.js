// Les epreuves et activites de la ville : la course de natation (Piscine d'Etat), la course de velo (hippodrome),
// le concours de maths (amphi A de l'Institut Horizon), la bibliotheque (reviser les cours, gagner de l'argent), le petit
// boulot de caissier (supermarche) et la guerre des clans (les clans). Rien n'est gratuit : il faut du rythme,
// du souffle, de la tete et des doigts. Le serveur verifie les temps et tire les questions.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import { MATIERES } from "../lib/jeux/quiz.js";
import { animerVehicule, creerVehicule, Physique } from "./conduite.js";
import { origineVilleNeuve, pointDeRetour } from "../lib/jeux/cartes/retours.js";
import { h } from "./interface.js";
import { Sons, vibrer } from "./sport-outils.js";
import { anneauxTete, epreuveIntro, biblioMatieres, biblioQuestion, biblioResultat, caisseIntro, caisseMonde, concoursMonde } from "./epreuves-monde.js";

const f = Vie.francs;
const chrono = (ms) => `${Math.floor(ms / 60000)}:${String(((ms % 60000) / 1000).toFixed(2)).padStart(5, "0").replace(".", ",")}`;
let etat = { epreuves: {}, concours: null };
if (typeof window !== "undefined") Object.defineProperty(window, "__epreuve", { get: () => etat, configurable: true });   // (pour les essais)

export function recevoir(m, msg) {
  if (msg.t === "epreuve") return recevoirEpreuve(m, msg);
  if (msg.t === "concours") return recevoirConcours(m, msg);
  if (msg.t === "concours-recu") { etat.repondu = true; etat.dessinerConcours?.(); return; }
  if (msg.t === "quiz") return montrerQuestion(m, msg.question);
  if (msg.t === "quiz-resultat") return resultatQuestion(m, msg);
  if (msg.t === "caisse") return lancerCaisse(m, msg);
}

// ================================================================ la course de natation et la course de velo
const NOMS = { natation: "🏊 Course de natation (50 m)", velo: "🚴 Course de vélo (2 tours)" };

export function ouvrirNatation(m) { ouvrirEpreuve(m, "natation"); }
export function ouvrirVelo(m) { ouvrirEpreuve(m, "velo"); }

// (M5) l'inscription se fait en bulle dans le monde (epreuves-monde.js), plus de panneau ; memes messages au serveur
const REGLES = {
  natation: "Nage en ALTERNANT les bras : ← puis →, ← puis → (ou Q / D, ou les grands boutons), ni trop vite ni trop lent. Respire (Espace) quand le cercle d’air baisse, sinon tu coules.",
  velo: "Comme au volant : ↑ / Z pour pédaler, ↓ / S pour freiner, ← → pour tourner (ou les boutons, ou le joystick). Bonus : alterne J puis K.",
};
function ouvrirEpreuve(m, sorte) {
  m.reseau.envoyer({ t: "epreuve", sorte, action: "etat" });
  epreuveIntro(m, sorte, { etat, nom: NOMS[sorte], regle: REGLES[sorte] });
}

function recevoirEpreuve(m, msg) {
  const avant = etat.epreuves[msg.sorte];
  etat.epreuves[msg.sorte] = msg.e;
  etat.dessiner?.();
  const evt = msg.evt || {};
  const moi = msg.e?.joueurs?.find((j) => j.id === m.moi.id);
  if (evt.type === "inscrit" && evt.nom !== m.moi.nom) m.ui.toast(`${evt.nom} s’inscrit à la course`, "", 2000);
  if (evt.type === "depart" && moi) { m.ui.fermerPanneau(); etat.introFermer?.(); demarrer(m, msg.sorte, moi.place, msg.e.t0); }
  if (evt.type === "arrivee") m.ui.toast(`🏁 ${evt.nom} : ${evt.place}${evt.place === 1 ? "er" : "e"} en ${chrono(evt.temps)}`, "", 3000);
  if (evt.type === "fin" && (moi || avant?.joueurs?.some((j) => j.id === m.moi.id))) {
    const e = msg.e;
    const lignes = (e?.ordre || []).map((id, i) => `${i + 1}. ${e.joueurs.find((j) => j.id === id)?.nom} (${chrono(e.joueurs.find((j) => j.id === id)?.fin || 0)})`);
    m.ui.banniere("🏆 Résultats", lignes.join(" · ") || "Personne n’est arrivé.", { dore: true, duree: 9000 });
    arreter(m);
  }
}

// ---------------------------------------------------------------- pendant la course
function demarrer(m, sorte, place, t0) {
  arreter(m);
  const c = m.controles;
  m.quitterPlace();
  // (parti de la ville neuve du pays : la course se joue dans l'ancienne ville, on revient devant la porte d'ou l'on est parti, A4)
  etat.origine = origineVilleNeuve(m.vieVille?.dansVilleNeuve?.(), c.pos.x, c.pos.z);
  const course = { sorte, place, t0Serveur: t0, depart: performance.now() + Math.max(0, t0 - Date.now()), fini: false };
  if (sorte === "natation") {
    const z = V.couloirZ(place % V.BASSIN.couloirs);
    const p = V.versMonde(V.BASSIN.x0 + 0.6, z);
    c.teleporter(p.x, p.z, Math.PI / 2);
    Object.assign(course, { d: 0, v: 0, air: 1, dernier: 0, cote: null, z: p.z, x0: p.x, fatigue: 0 });
  } else {
    // la grille : derriere la ligne de depart, deux par deux
    const d = V.pointVelo(0.985 - Math.floor(place / 2) * 0.012);
    const p = V.versMonde(d.x, d.z + (place % 2 ? 1.6 : -1.6));
    c.teleporter(p.x, p.z, Math.PI / 2);
    const ph = new Physique("velo", p.x, p.z, Math.PI / 2);
    const groupe = creerVehicule("velo", m.moi.couleur || "#2D9CF6");
    m.joueur.groupe.add(groupe);
    Object.assign(course, { ph, groupe, puissance: 0, dernier: 0, cote: null, tour: 0, sPrec: V.surPisteVelo(d.x, d.z).s, points: new Set(), tenus: { gauche: 0, droite: 0, gaz: 0, frein: 0 }, volant: 0 });
  }
  c.bloque = true;
  c.pilotage = true;
  if (sorte === "natation") m.codeForce = 7;          // (M5) le vrai personnage CRAWLE (le bassin de la ville n'est pas de l'eau pour les collisions : il restait debout)
  c.lacet = -Math.PI / 2 + Math.PI;
  etat.course = course;
  // les commandes : clavier, boutons a l'ecran, manette
  const appui = (cote) => coup(m, cote);
  etat.clavier = (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (sorte === "natation") {
      if (k === "arrowleft" || k === "q" || k === "a") appui("g");
      if (k === "arrowright" || k === "d") appui("d");
      if (k === " ") respirer(m);
    } else {
      if (k === "j") appui("g");
      if (k === "k") appui("d");
    }
  };
  addEventListener("keydown", etat.clavier);
  const gros = (texte, cote) => {
    const b = h("button", { class: "b b-plein gros-bouton", type: "button", texte });
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); if (cote === "air") respirer(m); else appui(cote); });
    return b;
  };
  etat.elHud = h("div", { class: "hud-foot hud-epreuve" },
    etat.elInfo = h("b", { class: "score-foot" }),
    h("div", { class: "rangee" }, h("button", { class: "b", type: "button", texte: "Abandonner", onclick: () => { m.reseau.envoyer({ t: "epreuve", sorte, action: "quitter" }); arreter(m); } })));
  // au velo : les memes commandes qu'en conduite (gaz, frein, volant : au clavier, a la manette, au joystick ou avec ces boutons)
  const tenir = (texte, cle) => {
    const b = h("button", { class: "b b-plein gros-bouton petit", type: "button", texte });
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); if (etat.course?.tenus) etat.course.tenus[cle] = 1; });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, () => { if (etat.course?.tenus) etat.course.tenus[cle] = 0; });
    return b;
  };
  etat.elBoutons = sorte === "natation"
    ? h("div", { class: "boutons-epreuve" }, gros("⬅ Bras", "g"), gros("💨 Respirer", "air"), gros("Bras ➡", "d"))
    : h("div", { class: "boutons-epreuve velo" },
      h("div", { class: "groupe" }, tenir("◀", "gauche"), tenir("▶", "droite")),
      h("div", { class: "groupe" }, m.telephone ? "" : gros("🦶 J", "g"), m.telephone ? "" : gros("K 🦶", "d"), tenir("⬆ Pédaler", "gaz"), tenir("⬇ Frein", "frein")));
  m.ui.hud.append(etat.elHud, etat.elBoutons);
  // (M5) l'air, la fatigue ou la puissance : de petits cercles au-dessus de la tete du personnage
  etat.anneau = anneauxTete(m, sorte === "natation" ? [{ cle: "air", emoji: "💨" }, { cle: "fatigue", emoji: "🥵" }] : [{ cle: "puissance", emoji: "🦵" }]);
  m.epreuveEnCours = (dt) => majCourse(m, dt);
}

function coup(m, cote) {
  const k = etat.course;
  if (!k || k.fini || performance.now() < k.depart) return;
  const t = performance.now();
  const ecart = (t - k.dernier) / 1000;
  if (k.cote === cote) {
    // le meme bras (ou la meme pedale) deux fois : on perd le rythme
    if (k.sorte === "natation") k.v *= 0.75; else k.puissance *= 0.6;
    m.ui.toast("Alternez !", k.sorte === "natation" ? "← puis →" : "J puis K", 700);
  } else if (k.sorte === "natation") {
    // le bon rythme : 0,3 a 0,7 s entre deux bras ; trop vite on s'epuise
    const bon = ecart > 0.28 && ecart < 0.75;
    if (ecart < 0.2) k.fatigue = Math.min(1, k.fatigue + 0.12);
    k.v = Math.min(2.05 * (1 - k.fatigue * 0.5) * (k.air > 0.15 ? 1 : 0.45), k.v + (bon ? 0.42 : 0.15));
    k.air = Math.max(0, k.air - 0.07);
  } else {
    const bon = ecart > 0.12 && ecart < 0.45;
    k.puissance = Math.min(1, k.puissance + (bon ? 0.28 : 0.1));
  }
  k.cote = cote;
  k.dernier = t;
  Sons.jouer(k.sorte === "natation" ? "eclaboussure" : "pedale", { v: 0.7 });
}

function respirer(m) {
  const k = etat.course;
  if (!k || k.sorte !== "natation") return;
  k.air = 1;
  k.v *= 0.82;                         // on perd un peu de vitesse en tournant la tete
  k.fatigue = Math.max(0, k.fatigue - 0.15);
}

function majCourse(m, dt) {
  const k = etat.course;
  if (!k) return;
  const c = m.controles;
  const g = c.manette?.etat;
  if (g) {
    if (g.appuis.has("lb") || g.appuis.has("gauche")) coup(m, "g");
    if (g.appuis.has("rb") || g.appuis.has("droite")) coup(m, "d");
    if (g.appuis.has("a") && k.sorte === "natation") respirer(m);
  }
  const maintenant = performance.now();
  const attente = k.depart - maintenant;
  if (k.sorte === "natation") {
    k.v = Math.max(0, k.v - k.v * 0.45 * dt);
    k.fatigue = Math.max(0, k.fatigue - dt * 0.05);
    if (!k.fini && attente <= 0) k.d += k.v * dt;
    const L = V.BASSIN.x1 - V.BASSIN.x0 - 1.2;
    const aller = k.d <= L;
    c.pos.x = aller ? k.x0 + k.d : k.x0 + 2 * L - k.d;
    c.pos.z = k.z;
    c.y = -0.5;                       // dans l'eau jusqu'aux epaules
    c.rot = aller ? Math.PI / 2 : -Math.PI / 2;
    c.vitesse = k.v;
    c.lacet = aller ? -Math.PI / 2 : Math.PI / 2;
    c.distance = 5;
    if (!k.fini && k.d >= 2 * L) finir(m, maintenant);
    etat.anneau?.maj({ air: k.air, fatigue: k.fatigue }, { air: k.air < 0.25, fatigue: k.fatigue > 0.7 });
    etat.elInfo.textContent = attente > 0 ? `🔴 Départ dans ${Math.ceil(attente / 1000)}…` : `${Math.min(50, Math.round(k.d))} / 50 m · ${(k.v * 3.6).toFixed(1).replace(".", ",")} km/h · ${chrono(k.fini ? k.fin : maintenant - k.depart)}`;
  } else {
    k.puissance = Math.max(0, k.puissance - dt * 0.55);              // le boost J / K retombe
    const t = c.touches;
    // le volant : au clavier il tourne progressivement (et revient tout seul), comme en conduite ; au joystick il suit le doigt
    const clavier = (t.has("d") || t.has("arrowright") ? 1 : 0) - (t.has("q") || t.has("a") || t.has("arrowleft") ? 1 : 0) + k.tenus.droite - k.tenus.gauche;
    k.volant += (Math.max(-1, Math.min(1, clavier)) - k.volant) * Math.min(1, dt * (clavier ? 7 : 11));
    const braq = k.volant + c.joy.x + (g?.x || 0);
    const gazMain = t.has("z") || t.has("w") || t.has("arrowup") || k.tenus.gaz || c.joy.y < -0.35 ? 0.85 : 0;
    const freinMain = t.has("s") || t.has("arrowdown") || k.tenus.frein || c.joy.y > 0.55 ? 0.8 : 0;
    const cmd = { gaz: attente > 0 || k.fini ? 0 : Math.max(k.puissance, gazMain, g?.gaz || 0), frein: k.fini ? 0.6 : Math.max(freinMain, g?.frein || 0), braquage: Math.max(-1, Math.min(1, braq)), freinMain: 0 };
    const sol = (x, z) => { const l = V.versLocal(x, z); return V.surPisteVelo(l.x, l.z).ecart < V.PISTE_VELO.largeur / 2 + 0.3 ? { mu: 1, resistance: 0.05, y: 0.15 } : { mu: 0.7, resistance: 1.6, y: 0.13 }; };
    const libre = (x, z, r, y) => m.monde.collisions.libre(x, z, r, y);
    k.ph.maj(dt, cmd, sol, libre);
    c.pos.x = k.ph.x;
    c.pos.z = k.ph.z;
    c.rot = k.ph.rot;
    c.y = k.ph.y;
    c.vitesse = Math.abs(k.ph.u);
    m.joueur.cadenceVelo = k.puissance;
    const { roulis } = animerVehicule(k.groupe, k.ph, dt, {});
    m.joueur.groupe.rotation.z = roulis;
    let d = k.ph.rot + Math.PI - c.lacet;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    c.lacet += d * Math.min(1, dt * 3);
    c.distance = 4.5 + Math.min(1.5, Math.abs(k.ph.u) * 0.12);
    // les tours (passer les trois quarts, puis la ligne)
    const l = V.versLocal(c.pos.x, c.pos.z);
    const q = V.surPisteVelo(l.x, l.z);
    if (!k.fini && attente <= 0) {
      for (const p of [0.25, 0.5, 0.75]) if (k.sPrec < p && q.s >= p && q.s - k.sPrec < 0.2) k.points.add(p);
      if (k.sPrec > 0.85 && q.s < 0.15) {
        if (k.points.size === 3) { k.tour++; m.ui.toast(`Tour ${k.tour} / 2`, "", 1200); }
        k.points.clear();
        if (k.tour >= 2) finir(m, maintenant);
      }
      if (k.sPrec < 0.15 && q.s > 0.85) k.points.clear();
      k.sPrec = q.s;
    }
    etat.anneau?.maj({ puissance: k.puissance });
    etat.elInfo.textContent = attente > 0 ? `🔴 Départ dans ${Math.ceil(attente / 1000)}…` : `Tour ${Math.min(2, k.tour + 1)}/2 · ${Math.round(Math.abs(k.ph.u) * 3.6)} km/h · ${chrono(k.fini ? k.fin : maintenant - k.depart)}`;
  }
}

function finir(m, maintenant) {
  const k = etat.course;
  k.fini = true;
  k.fin = maintenant - k.depart;
  m.reseau.envoyer({ t: "epreuve", sorte: k.sorte, action: "fini" });
  m.ui.toast("🏁 Arrivée !", chrono(k.fin), 3000);
  Sons.jouer("succes", { v: 1 });
  vibrer([30, 30, 60]);
  setTimeout(() => { if (etat.course === k) arreter(m); }, 4000);
}

function arreter(m) {
  const k = etat.course;
  m.epreuveEnCours = null;
  if (etat.clavier) removeEventListener("keydown", etat.clavier);
  etat.clavier = null;
  etat.elHud?.remove();
  etat.elBoutons?.remove();
  etat.anneau?.retirer(); etat.anneau = null;
  m.codeForce = null;
  etat.elHud = null;
  if (!k) return;
  etat.course = null;
  k.groupe?.removeFromParent();
  m.joueur.groupe.rotation.z = 0;
  const c = m.controles;
  c.bloque = false;
  c.pilotage = false;
  c.distance = 8;
  const origine = etat.origine; etat.origine = null;
  if (k.sorte === "natation" || origine) {
    // on sort du bassin, sur le bord (ou, parti de la ville neuve du pays, la ou l'on etait)
    const p = pointDeRetour(origine, V.versMonde(V.BASSIN.x0 - 1.5, (V.BASSIN.z0 + V.BASSIN.z1) / 2));
    c.teleporter(p.x, p.z);
  }
}

// ================================================================ le concours de maths (amphi A)
export function ouvrirConcours(m) {
  m.reseau.envoyer({ t: "concours", action: "rejoindre" });
  afficherConcours(m);
}

// (M4) le concours se joue dans l'amphi : tableau noir 3D et bulle de reponses (epreuves-monde.js) ; memes messages au serveur
function afficherConcours(m) {
  concoursMonde(m, { etat, MATIERES, envoyerChoix: (id, choix) => m.reseau.envoyer(id ? { t: "concours", action: "reponse", id, choix } : { t: "concours", action: "etat" }) });
}

function recevoirConcours(m, msg) {
  const avant = etat.concours;
  etat.concours = msg.c;
  const evt = msg.evt || {};
  if (evt.type === "question") { etat.repondu = false; etat.choix = null; etat.correction = null; }
  if (evt.type === "correction") {
    const juste = etat.choix === evt.reponse;
    etat.correction = `${juste ? "✅ Bonne réponse !" : etat.choix ? "❌ Raté." : "⏱ Pas de réponse."} La réponse était : ${evt.reponse}.${evt.aide ? ` (${evt.aide})` : ""}${evt.bons?.length ? ` Trouvé par : ${evt.bons.join(", ")}.` : ""}`;
  }
  if (evt.type === "fin") {
    const j = (msg.c?.joueurs || [])[0];
    m.ui.banniere("🏆 Fin du concours de maths", j ? `Vainqueur : ${j.nom} (${j.points} pts)` : "", { dore: true, duree: 8000 });
    etat.concours = null;
    setTimeout(() => etat.fermerConcours?.(), 6000);          // (le tableau garde le classement quelques secondes)
  }
  if (!avant && msg.c && !etat.dessinerConcours && msg.c.joueurs?.some((x) => x.id === m.moi.id)) afficherConcours(m);
  etat.dessinerConcours?.();
}

// ================================================================ la bibliotheque (reviser = gagner)
export function ouvrirBiblio(m) { biblioMatieres(m, ctxBiblio(m)); }
// (M4) la bibliotheque se joue au pupitre 3D : matiere, question, resultat ; le serveur tire, note et paie (plafond du jour decide par lui)
const ctxBiblio = () => ({ MATIERES, matiere: (k) => { if (k) etat.matiere = k; return etat.matiere; } });
function montrerQuestion(m, q) { etat.question = q; biblioQuestion(m, q, ctxBiblio(m)); }
function resultatQuestion(m, r) { biblioResultat(m, r, ctxBiblio(m)); }

// ================================================================ le petit boulot de caissier
// (M3) la caisse se joue en 3D, au supermarche : voir epreuves-monde.js. Les messages au serveur (caisse-debut, caisse-fin avec articles et erreurs)
// n'ont pas change ; le gain par article, la penalite par erreur, la pause et le plafond sont ceux du serveur.
export function ouvrirCaisse(m) { return caisseIntro(m); }

function lancerCaisse(m, msg) { return caisseMonde(m, msg); }

// ================================================================ la guerre des clans (les clans)
export function ouvrirClans(m) {
  m.reseau.envoyer({ t: "vie", action: "clans" });
  const corps = h("div", { class: "clans" });
  const dessiner = () => {
    const c = m.vieVille?.clans;
    if (!c) { corps.replaceChildren(h("p", { texte: "Chargement…" })); return; }
    corps.replaceChildren(
      h("p", { texte: `Semaine ${c.semaine.split("-S")[1]} : chaque XP gagnée par un joueur compte pour son clan. Révisez, gagnez des courses et des concours !` }),
      c.precedent?.gagnant ? h("p", { class: "note", texte: `🏆 La semaine dernière : ${Vie.CLANS[c.precedent.gagnant]?.nom || c.precedent.gagnant}` }) : "",
      h("ol", { class: "classement-clans" }, ...c.classement.map((x) => h("li", { class: x.clan === m.moi.clan ? "moi" : "", style: { "--c": x.couleur } },
        h("b", { texte: x.nom }), h("span", { texte: `${x.points} pts` }), h("small", { texte: x.meilleurs.map((b) => `${b.nom} ${b.pts}`).join(" · ") })))),
      h("p", { class: "note", texte: m.moi.clan ? `Votre clan : ${Vie.CLANS[m.moi.clan]?.nom || m.moi.clan}. Chaque XP que vous gagnez lui rapporte des points.` : "Vous rejoindrez un clan à votre prochaine connexion." }));
  };
  dessiner();
  m.vieVille.redessiner = dessiner;
  m.ui.ouvrirPanneau("🏆 Guerre des clans", corps, { onFermer: () => { m.vieVille.redessiner = null; } });
}
