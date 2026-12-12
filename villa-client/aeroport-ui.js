// L'aeroport (ecrans et activites cote navigateur) : comptoir (billets, vols vers les autres villes), hangars, tour de controle,
// vol panoramique et saut en parachute depuis un avion de ligne, parachute depuis son propre appareil, courses aeriennes
// (anneaux), livraisons (route ou air), casse du fret en equipe. Le serveur decide de tout (voir villa-serveur/ville-aeroport.js) :
// ici on ne fait que demander et montrer. Charge a la demande (vieville.js : agir, piloter).
import { CircleGeometry, Group, Mesh, MeshBasicMaterial, TorusGeometry } from "three";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as A from "../lib/jeux/aeroport.js";
import { h } from "./interface.js";
import { MODELES, creerVehicule } from "./conduite.js";

const f = Vie.francs;
const ZERO = { villes: [], voyager: false, records: {}, casse: null };
let E = { ...ZERO };                 // ce que le serveur m'a dit (aero-etat)
let vv = null;                       // la VieVille
let hud = null;                      // les boutons flottants
let vol = null;                      // le vol d'un avion de ligne (cinematique)
let para = null;                     // le parachute
let course = null;                   // la course aerienne en cours
let livr = null;                     // le colis en cours
let planque = null;                  // le butin a mettre a l'abri
let casseFin = 0;                    // l'heure de fin du percage (ms)
let anneaux = null;
let cibles = null;

const monde = (lx, lz) => V.versMonde(lx, lz);
const local = () => V.versLocal(vv.m.controles.pos.x, vv.m.controles.pos.z);
const envoyer = (action, extra = {}) => vv.m.reseau.envoyer({ t: "vie", action, ...extra });
const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

// ---------------------------------------------------------------- mise en route (une seule fois)
export function installer(vieVille) {
  if (vv) return;
  vv = vieVille;
  vv.ecouter("aero", "aeroport", recevoir);
  envoyer("aero-etat");
  poserCibles();
}

function poserCibles() {
  try {
    const racine = vv.ville?.racine;
    if (!racine || cibles) return;
    cibles = new Group();
    const hauteur = { aero: 0.25, plage: 0.7, palmes: 1.35, late: 1.15 };
    for (const c of A.CIBLES_PARA) {
      for (const [r, couleur] of [[12, "#FFFFFF"], [8, "#EF4444"], [4, "#FFFFFF"], [1.6, "#EF4444"]]) {
        const d = new Mesh(new CircleGeometry(r, 28), new MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
        d.rotation.x = -Math.PI / 2;
        d.position.set(c.x, (hauteur[c.id] ?? 0.3) + (r < 3 ? 0.02 : r < 5 ? 0.015 : r < 9 ? 0.01 : 0.005), c.z);
        cibles.add(d);
      }
    }
    racine.add(cibles);
  } catch (e) { console.error("cibles", e); }
}

// ---------------------------------------------------------------- les messages du serveur
function recevoir(msg) {
  const m = vv.m;
  switch (msg.type) {
    case "etat":
      E = { villes: msg.villes || [], voyager: Boolean(msg.voyager), records: msg.records || {}, mesRecords: msg.mesRecords || {}, casse: msg.casse || null, billets: msg.billets };
      if (msg.livr) demarrerLivraison(msg.livr);
      vv.redessinerAero?.();
      break;
    case "vol": demarrerVol(msg.billet); break;
    case "para": demarrerChute(); break;
    case "para-fin": {
      finChute();
      m.ui.banniere(msg.texte || "🪂 Atterri", `${msg.cible} · à ${msg.d} m${msg.argent ? ` · +${f(msg.argent)}` : msg.pause ? " · gain de saut en pause (3 min)" : ""}`, { dore: msg.d < 12, duree: 6000 });
      break;
    }
    case "course": demarrerCourse(msg.course, msg.appareil); break;
    case "porte": course && (course.i = msg.i + 1, majAnneaux()); break;
    case "porte-ratee": m.ui.toast("❌ Anneau raté", "Repassez au centre de l’anneau.", 1200); break;
    case "course-fin": {
      course = null; majAnneaux();
      m.ui.banniere(`${["🥇 Or", "🥈 Argent", "🥉 Bronze", "🏁 Terminé"][msg.med]} · ${msg.s} s`, `${msg.record ? "Nouveau record personnel ! " : ""}${msg.argent ? `+${f(msg.argent)}` : msg.pause ? "Prime en pause (2 min)" : ""}`, { dore: msg.med < 3, duree: 7000 });
      envoyer("aero-etat");
      break;
    }
    case "livr": if (msg.livr) demarrerLivraison(msg.livr); else { livr = null; vv.effacerRepere?.(); } break;
    case "casse":
      E.casse = msg.casse;
      if (msg.texte) m.ui.toast("🧨 Casse du fret", msg.texte, 3500);
      if (msg.casse?.etat === "perce" && !casseFin) { casseFin = performance.now() + (msg.duree || A.CASSE.dureeMs); setTimeout(() => { casseFin = 0; envoyer("aero-casse-fin"); }, (msg.duree || A.CASSE.dureeMs) + 400); }
      if (!msg.casse) casseFin = 0;
      vv.redessinerAero?.();
      break;
    case "casse-fin":
      casseFin = 0;
      m.ui.banniere(msg.part ? "💰 Casse réussi !" : "Casse manqué", msg.texte || "", { dore: Boolean(msg.part), duree: 8000 });
      if (msg.planques) {
        const p = msg.planques[0];
        planque = { fin: performance.now() + msg.fin, planques: msg.planques };
        vv.poserRepere?.(p.x, p.z, `Planque : ${p.nom}`);
      }
      break;
    case "planque-ok": planque = null; vv.effacerRepere?.(); break;
  }
}

// ---------------------------------------------------------------- les ecrans
export function ouvrir(quoi, arg = {}) {
  switch (quoi) {
    case "aeroport": return terminal();
    case "aerogare": return terminal(true);
    case "hangar": return hangar(arg.id);
    case "tour": return tour();
    case "fret": return fret();
    case "casse": return casse();
  }
}

function panneau(titre, dessiner) {
  const m = vv.m;
  const corps = h("div", { class: "comptoir" });
  const maj = () => { try { corps.replaceChildren(...[].concat(dessiner())); } catch (e) { console.error(titre, e); } };
  maj();
  vv.redessinerAero = maj;
  m.ui.ouvrirPanneau(titre, corps, { onFermer: () => { if (vv.redessinerAero === maj) vv.redessinerAero = null; } });
  envoyer("aero-etat");
}

function terminal(urbain = false) {
  const m = vv.m;
  // l'aerogare du centre ne vend que les vols vers les autres villes (le panoramique, le parachute... se prennent a l'aeroport international)
  if (urbain) {
    panneau("✈️ Aérogare du centre", () => [
      h("p", { class: "note", texte: `Votre argent : ${f(vv.vie?.argent || 0)}. Le comptoir des vols vers les autres villes, à deux pas du centre. Vol panoramique, parachute et hangars : à l’aéroport international (taxi : carte 🗺️).` }),
      h("h4", { texte: "🌍 Vols vers les autres villes" }),
      ...destinations(true),
      h("p", { class: "note", texte: "Moins cher : le bateau (gare maritime) ou la route (péage, avec votre voiture). Délai de 5 min entre deux voyages." }),
    ]);
    return;
  }
  panneau("✈️ Aéroport international", () => {
    const argent = vv.vie?.argent || 0;
    return [
      h("p", { class: "note", texte: `Votre argent : ${f(argent)}. Billets au comptoir ; vos propres appareils sont dans les hangars (au sud du terminal).` }),
      h("h4", { texte: "🎫 Billets" }),
      h("ul", { class: "articles" }, ...Object.entries(A.BILLETS).map(([k, B]) => h("li", {},
        h("span", { texte: `${B.emoji} ${B.nom}` }), h("small", { texte: B.texte }), h("b", { texte: f(B.prix) }),
        h("button", { class: "b b-plein", type: "button", texte: "Acheter", disabled: argent < B.prix ? true : undefined, onclick: () => { m.ui.fermerPanneau(); envoyer("aero-billet", { billet: k }); } })))),
      h("h4", { texte: "🌍 Vols vers les autres villes" }),
      ...destinations(true),
      h("h4", { texte: "🏁 Courses aériennes" }),
      h("p", { class: "note", texte: "Montez dans votre hélicoptère ou votre jet (hangar), approchez-vous du premier anneau : le bouton « Course » apparaît. Passez tous les anneaux le plus vite possible. Primes en FCFA, médailles, records." }),
      h("p", { class: "note", texte: "🪂 Parachute : depuis son appareil à plus de 80 m (bouton « Sauter »), ou avec le billet « Saut en parachute ». Visez les cibles (aéroport, plage, îles)." }),
    ];
  });
}

// la liste des destinations : « bientot » tant que la session des villes (voyager) n'est pas fusionnee
function destinations(billet) {
  if (!E.voyager || !E.villes.length) return [h("p", { class: "note", texte: "✈️ Les vols vers les autres villes ouvrent bientôt." })];
  const parContinent = {};
  for (const c of E.villes) (parContinent[c.continent || "Monde"] = parContinent[c.continent || "Monde"] || []).push(c);
  return [
    h("p", { class: "note", texte: billet ? "Billet aller (gratuit si vous décollez avec votre propre appareil). Chaque ville a ses joueurs, son argent et sa maison." : "Voyage gratuit avec votre appareil." }),
    ...Object.entries(parContinent).map(([cont, liste]) => h("div", {}, h("small", { texte: cont }),
      h("div", { class: "grille-lieux" }, ...liste.map((c) => h("button", { class: "b", type: "button", texte: `✈️ ${c.emoji || ""} ${c.nom}${billet && c.prix ? ` · ${f(c.prix)}${c.secondes ? ` · ${c.secondes} s` : ""}` : ""}`, onclick: () => { vv.m.ui.fermerPanneau(); envoyer("aero-ville", { ville: c.id }); } }))))),
  ];
}

function hangar(id) {
  const m = vv.m;
  const H = A.HANGARS.find((x) => x.id === id) || A.HANGARS[0];
  panneau(`🛩️ ${H.nom}`, () => {
    const v = vv.vie || { vehicules: [] };
    const miens = Object.entries(Vie.VEHICULES).filter(([k, d]) => d.sorte === "air" && v.vehicules.includes(k));
    const enVol = vv.volant && MODELES[vv.volant.type]?.air;
    return [
      h("p", { class: "note", texte: "Vos appareils attendent ici. Sortez-en un : il apparaît devant le hangar, prêt à rouler jusqu’à la piste 18 (au bout du tarmac, cap sud). Jet : plein gaz, puis Espace/Maj pour cabrer à 140 km/h. Hélicoptère : Espace pour monter." }),
      miens.length ? h("ul", { class: "articles" }, ...miens.map(([k, d]) => h("li", {},
        h("span", { texte: `${d.emoji} ${d.nom}` }),
        h("button", { class: "b b-plein", type: "button", texte: "Sortir", disabled: enVol ? true : undefined, onclick: () => sortir(k, H) }))))
        : h("p", { class: "alerte", texte: "Vous n’avez pas encore d’appareil : la concession (vitrine « Aviation privée ») vend hélicoptère et jet. En attendant, achetez un billet au terminal." }),
      enVol ? h("button", { class: "b", type: "button", texte: "🅿️ Ranger l’appareil que je pilote", onclick: () => { m.ui.fermerPanneau(); vv.descendre(); } }) : h("p", { class: "note", texte: "Pour ranger un appareil : posez-le devant un hangar, puis descendez (E)." }),
    ];
  });
}
function sortir(type, H) {
  const m = vv.m;
  m.ui.fermerPanneau();
  const w = monde(H.sortie.x, H.sortie.z);
  m.controles.teleporter(w.x, w.z, 0);
  setTimeout(() => vv.conduire(type), 150);
}

function tour() {
  panneau("🗼 Tour de contrôle", () => {
    const cles = Object.entries(A.COURSES_AIR);
    return [
      h("p", { class: "note", texte: "Records des courses aériennes (les 5 meilleurs temps de la ville)." }),
      ...cles.flatMap(([id, C]) => ["helico", "jet"].map((type) => {
        const liste = E.records[`${id}:${type}`] || [];
        return h("div", {}, h("b", { texte: `${C.emoji} ${C.nom} · ${type === "jet" ? "jet" : "hélicoptère"}` }),
          liste.length ? h("ol", {}, ...liste.map((r) => h("li", { texte: `${r.nom} — ${r.s} s` }))) : h("p", { class: "note", texte: "Aucun record : soyez le premier !" }),
          E.mesRecords?.[`${id}:${type}`] ? h("small", { texte: `Mon record : ${E.mesRecords[`${id}:${type}`]} s` }) : "");
      })),
    ];
  });
}

function fret() {
  const m = vv.m;
  panneau("📦 Fret aérien", () => {
    const a = vv.vie?.vehicules?.some((k) => Vie.VEHICULES[k]?.sorte === "air") || vv.vie?.admin;
    return [
      h("p", { class: "note", texte: "Prenez un colis et livrez-le avant la fin du chrono : plus c’est loin, plus c’est payé. En avance : +20 %." }),
      livr ? h("p", { class: "alerte", texte: `Colis en cours : ${livr.colis} → ${livr.nom}` }) : "",
      h("button", { class: "b b-plein", type: "button", texte: "🚚 Livraison dans la ville (par la route)", onclick: () => { m.ui.fermerPanneau(); envoyer("aero-livr-prendre", { air: false }); } }),
      h("button", { class: "b b-plein", type: "button", texte: "🚁 Livraison aérienne (îles, esplanade) +80 %", disabled: a ? undefined : true, onclick: () => { m.ui.fermerPanneau(); envoyer("aero-livr-prendre", { air: true }); } }),
      a ? "" : h("p", { class: "note", texte: "La livraison aérienne demande un avion ou un hélicoptère." }),
      livr ? h("button", { class: "b", type: "button", texte: "Annuler ce colis", onclick: () => envoyer("aero-livr-annuler") }) : "",
    ];
  });
}

function casse() {
  const m = vv.m;
  panneau("🧨 Casse du fret", () => {
    const c = E.casse;
    const moi = m.moi?.id;
    const dedans = c?.membres?.some((x) => x.id === moi);
    return [
      h("p", { class: "note", texte: `Un casse en équipe de ${A.CASSE.min} à ${A.CASSE.max} VRAIS joueurs : le coffre se perce en ${A.CASSE.dureeMs / 1000} s, tous devant. Part de chacun : ${f(A.partCasse(2))} à deux, ${f(A.partCasse(4))} à quatre. S’il y a des policiers en ligne, vous serez recherchés (semez-les pour garder le butin) ; sinon cachez le butin dans une planque (rocher du phare, île aux Palmiers) en moins de 5 min.` }),
      c ? h("div", {}, h("b", { texte: c.etat === "perce" ? "🔩 Perçage en cours…" : "Équipe en formation" }), h("ul", {}, ...c.membres.map((x) => h("li", { texte: `${x.nom}${x.id === c.chef ? " 👑" : ""}` }))))
        : h("p", { class: "note", texte: "Aucune équipe pour le moment." }),
      !dedans && (!c || c.etat === "recrute") ? h("button", { class: "b b-plein", type: "button", texte: c ? "🤝 Rejoindre l’équipe" : "🧨 Monter une équipe", onclick: () => envoyer(c ? "aero-casse-rejoindre" : "aero-casse-creer") }) : "",
      dedans && c.etat === "recrute" ? h("button", { class: "b", type: "button", texte: "Quitter", onclick: () => envoyer("aero-casse-quitter") }) : "",
      dedans && c.etat === "recrute" && c.chef === moi ? h("button", { class: "b b-plein", type: "button", texte: "🔩 Lancer le perçage (équipe au complet devant le coffre)", onclick: () => { envoyer("aero-casse-lancer"); } }) : "",
    ];
  });
}

// ---------------------------------------------------------------- le vol d'un avion de ligne (cinematique : panoramique ou saut)
function demarrerVol(billet) {
  const m = vv.m;
  const c = m.controles;
  vv.descendre?.(true);
  m.quitterPlace?.();
  const groupe = creerVehicule("jet", "#F8FAFC");
  m.scene.add(groupe);
  let pts;
  if (billet === "saut") {
    // decolle, puis monte en cercle au-dessus de la dalle jusqu'a 300 m
    pts = [{ x: 85, z: 1195, y: 0.2 }, { x: 85, z: 1420, y: 0.2 }, { x: 85, z: 1560, y: 35 }];
    for (let k = 0; k <= 36; k++) { const a = Math.PI + k * 0.35; pts.push({ x: 210 + Math.cos(a) * 150, z: 1470 + Math.sin(a) * 150, y: Math.min(300, 60 + k * 9) }); }
  } else pts = A.TRAJET_PANORAMIQUE;
  const cumul = [0];
  for (let i = 1; i < pts.length; i++) cumul.push(cumul[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z, pts[i].y - pts[i - 1].y));
  const duree = billet === "saut" ? 85 : A.DUREE_VOL_S;
  vol = { billet, groupe, pts, cumul, L: cumul[cumul.length - 1], t: 0, duree, cap: 0 };
  vv.volCode = 34;
  c.bloque = true; c.pilotage = true; c.vueLibre = false;
  vol.camera = { tangage: c.tangage, distance: c.distance };
  c.tangage = 0.22;
  m.joueur.groupe.visible = false;
  m.ui.banniere(billet === "saut" ? "🪂 Montée à 300 m" : "🛫 Vol panoramique", billet === "saut" ? "Le bouton « Sauter » apparaît à 100 m : sautez quand vous voulez !" : "Installez-vous : bon vol !", { duree: 5000 });
  boutons();
}

function pointVol(s) {
  let i = 1;
  while (i < vol.cumul.length - 1 && vol.cumul[i] < s) i++;
  const a = vol.pts[i - 1]; const b = vol.pts[i];
  const u = Math.max(0, Math.min(1, (s - vol.cumul[i - 1]) / Math.max(0.001, vol.cumul[i] - vol.cumul[i - 1])));
  return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.y + (b.y - a.y) * u };
}

function majVol(dt) {
  const m = vv.m; const c = m.controles;
  vol.t += dt;
  const k = Math.min(1, vol.t / vol.duree);
  const lisse = vol.billet === "saut" ? Math.min(1, k * 1.04) : k * k * (3 - 2 * k);
  const s = lisse * vol.L;
  const p = pointVol(s); const q = pointVol(Math.min(vol.L, s + 8));
  const cap = Math.atan2(q.x - p.x, q.z - p.z);
  vol.cap += Math.atan2(Math.sin(cap - vol.cap), Math.cos(cap - vol.cap)) * Math.min(1, dt * 3);
  const w = monde(p.x, p.z);
  const pitch = Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z) || 1);
  vol.groupe.position.set(w.x, p.y, w.z);
  vol.groupe.rotation.set(-pitch * 0.9, vol.cap, 0, "YXZ");
  c.pos.x = w.x; c.pos.z = w.z; c.y = p.y; c.rot = vol.cap; c.vitesse = 0;
  let dl = vol.cap + Math.PI - c.lacet; dl = Math.atan2(Math.sin(dl), Math.cos(dl));
  c.lacet += dl * Math.min(1, dt * 2);
  c.distance = 26;
  vol.y = p.y;
  if (hud?.sauter) hud.sauter.hidden = !(vol.billet === "saut" && p.y >= 100);
  if (vol.t >= vol.duree) finVol(true);
}

function finVol(atterrir) {
  if (!vol) return;
  const m = vv.m; const c = m.controles;
  vol.groupe.removeFromParent();
  c.bloque = false; c.pilotage = false;
  if (vol.camera) { c.tangage = vol.camera.tangage; c.distance = vol.camera.distance; }
  m.joueur.groupe.visible = true;
  vv.volCode = 0;
  vol = null;
  if (atterrir) {
    envoyer("aero-vol-fin");
    const w = monde(A.ENTREE.x, A.ENTREE.z + 6);
    c.y = 0;
    c.teleporter(w.x, w.z, Math.PI);
    m.ui.banniere("🛬 Bienvenue à l’aéroport", "Merci d’avoir volé avec nous.", { duree: 4000 });
  }
  boutons();
}

// ---------------------------------------------------------------- le parachute
function sauter() {
  // depuis un appareil pilote ou l'avion de ligne : le serveur verifie l'altitude (>= 80 m) avant d'accepter
  envoyer("aero-para-debut");
}
function demarrerChute() {
  const m = vv.m; const c = m.controles;
  let x; let z; let y;
  if (vol) { x = vol.groupe.position.x; z = vol.groupe.position.z; y = vol.y; finVol(false); }
  else if (vv.volant && MODELES[vv.volant.type]?.air) { const ph = vv.volant.ph; x = ph.x; z = ph.z; y = ph.y; vv.descendre(true); }
  else return;
  c.bloque = true; c.pilotage = true; c.vueLibre = false;
  c.y = y; c.pos.x = x; c.pos.z = z;
  para = { x, z, y, vy: 0, ouverte: false, t: 0, y0: y, hx: 0, hz: 0 };
  m.joueur.groupe.visible = true;
  m.ui.banniere("🪂 Chute libre", "Ouvrez la voile à temps (bouton ou Espace) : elle s’ouvre seule à 60 m. Dirigez avec les flèches / le joystick.", { duree: 5000 });
  boutons();
}
function ouvrirVoile() { if (para && !para.ouverte) { para.ouverte = true; vv.m.ui.toast("🪂 Voile ouverte", "", 1200); } }
function majChute(dt) {
  const m = vv.m; const c = m.controles; const t = c.touches;
  const col = m.monde.collisions;
  para.t += dt;
  if (!para.ouverte && (para.y < 60 || t.has(" ") && para.t > 1.2)) para.ouverte = true;
  const g = para.ouverte ? -5.5 : -A.PARA.chuteMax;
  para.vy += (g - para.vy) * Math.min(1, dt * (para.ouverte ? 2.2 : 1.1));
  // la direction : relative a la camera (qui regarde vers -(sin lacet, cos lacet))
  const av = (t.has("z") || t.has("w") || t.has("arrowup") ? 1 : 0) - (t.has("s") || t.has("arrowdown") ? 1 : 0) - c.joy.y;
  const dr = (t.has("d") || t.has("arrowright") ? 1 : 0) - (t.has("q") || t.has("a") || t.has("arrowleft") ? 1 : 0) + c.joy.x;
  const fx = -Math.sin(c.lacet); const fz = -Math.cos(c.lacet);
  const vit = para.ouverte ? A.PARA.voileMax : 6;
  const tx = (fx * av + fz * -dr) * vit; const tz = (fz * av + fx * dr) * vit;
  para.hx += (tx - para.hx) * Math.min(1, dt * 2); para.hz += (tz - para.hz) * Math.min(1, dt * 2);
  para.x += para.hx * dt; para.z += para.hz * dt; para.y += para.vy * dt;
  const L = V.ZONE;
  para.x = Math.min(L.x1 - 4, Math.max(L.x0 + 4, para.x)); para.z = Math.min(L.z1 - 4, Math.max(L.z0 + 4, para.z));
  const sol = Math.max(0, col.hauteur(para.x, para.z));
  if (para.y <= sol + 0.05) { para.y = sol; c.y = sol; c.pos.x = para.x; c.pos.z = para.z; finChute(); envoyer("aero-para-fin"); return; }
  c.pos.x = para.x; c.pos.z = para.z; c.y = para.y;
  if (Math.hypot(para.hx, para.hz) > 1) c.rot = Math.atan2(para.hx, para.hz);
  if (m.joueur?.groupe) { m.joueur.groupe.position.set(para.x, para.y, para.z); m.joueur.groupe.rotation.y = c.rot; }
  c.vitesse = 0;
  const l = V.versLocal(para.x, para.z);
  const cb = A.cibleProche(l.x, l.z);
  if (hud?.info) hud.info.textContent = `🪂 ${Math.round(para.y)} m · cible « ${cb.nom} » à ${Math.round(cb.d)} m`;
}
function finChute() {
  if (!para) return;
  const c = vv.m.controles;
  c.bloque = false; c.pilotage = false;
  para = null;
  boutons();
}

// ---------------------------------------------------------------- les courses aeriennes
function demarrerCourse(id, appareil) {
  course = { id, appareil, i: 0, t0: 0, depart: false };
  majAnneaux();
  vv.m.ui.banniere(`${A.COURSES_AIR[id].emoji} ${A.COURSES_AIR[id].nom}`, "Traversez les anneaux dans l’ordre : le chrono part au premier. Annulation : bouton ✖.", { duree: 5000 });
  boutons();
}
function majAnneaux() {
  if (!anneaux) {
    anneaux = new Group();
    const mat = (couleur, o) => new MeshBasicMaterial({ color: couleur, transparent: true, opacity: o, depthWrite: false });
    anneaux.actuel = new Mesh(new TorusGeometry(A.RAYON_ANNEAU, 0.9, 8, 28), mat("#22D3EE", 0.95));
    anneaux.suivant = new Mesh(new TorusGeometry(A.RAYON_ANNEAU, 0.5, 6, 20), mat("#FACC15", 0.55));
    anneaux.add(anneaux.actuel, anneaux.suivant);
    vv.m.scene.add(anneaux);
  }
  anneaux.visible = Boolean(course);
  if (!course) return;
  const P = A.COURSES_AIR[course.id].portes;
  const pose = (obj, p, vers) => { const w = monde(p.x, p.z); obj.position.set(w.x, p.y, w.z); if (vers) { const t = monde(vers.x, vers.z); obj.lookAt(t.x, vers.y, t.z); } };
  const a = P[course.i]; const n = P[course.i + 1];
  const prev = P[course.i - 1] || { x: a.x, z: a.z - 10, y: a.y };
  pose(anneaux.actuel, a, n || { x: a.x + (a.x - prev.x), z: a.z + (a.z - prev.z), y: a.y });
  anneaux.suivant.visible = Boolean(n);
  if (n) pose(anneaux.suivant, n, P[course.i + 2] || n);
}
function majCourse(dt) {
  const ph = vv.volant?.ph;
  if (!ph || !MODELES[vv.volant.type]?.air) { annulerCourse(); return; }
  const P = A.COURSES_AIR[course.id].portes;
  const g = P[course.i];
  const l = V.versLocal(ph.x, ph.z);
  const d = Math.hypot(l.x - g.x, l.z - g.z, ph.y - g.y);
  if (d < A.RAYON_ANNEAU * 1.7 && !course.envoye) {
    course.envoye = true;
    if (course.i === 0) course.t0 = performance.now();
    envoyer("aero-porte", { i: course.i });
    setTimeout(() => { if (course) course.envoye = false; }, 600);
  }
  if (course.i > 0 || course.t0) {
    const s = (performance.now() - course.t0) / 1000;
    if (hud?.info) hud.info.textContent = `🏁 anneau ${course.i + 1}/${P.length} · ${s.toFixed(1)} s`;
  } else if (hud?.info) hud.info.textContent = `🏁 Rejoignez le premier anneau (${Math.round(d)} m)`;
  void dt;
}
function annulerCourse() { if (!course) return; course = null; envoyer("aero-course-fin"); majAnneaux(); boutons(); }

// ---------------------------------------------------------------- les livraisons et le butin
function demarrerLivraison(l) {
  livr = { ...l, fin: performance.now() + l.reste };
  vv.poserRepere?.(l.x, l.z, `${l.air ? "🚁" : "📦"} ${l.colis} → ${l.nom}`);
  vv.m.ui.banniere(`📦 ${l.colis}`, `À livrer : ${l.nom} (${l.d} m) en ${mmss(l.reste)} · ${f(l.prix)}`, { duree: 6000 });
  boutons();
}
function majLivraison() {
  const l = local();
  if (livr) {
    if (performance.now() > livr.fin) { livr = null; vv.effacerRepere?.(); vv.m.ui.toast("⏱️ Colis expiré", "", 2500); boutons(); return; }
    const d = Math.hypot(l.x - livr.x, l.z - livr.z);
    if (d < (livr.air ? 16 : 8) && performance.now() - (livr.dernier || 0) > 1800) {
      const sol = !vv.volant || (vv.volant.ph.y - (vv.volant.ph.sy || 0) < 3);
      if (livr.air && !sol) { if (hud?.info) hud.info.textContent = "📦 Posez-vous pour remettre le colis"; }
      else { livr.dernier = performance.now(); envoyer("aero-livr-livrer"); }
    }
    if (hud?.info && !course && !para) hud.info.textContent = `📦 ${livr.nom} · ${Math.round(d)} m · ${mmss(livr.fin - performance.now())}`;
  }
  if (planque) {
    if (performance.now() > planque.fin) { planque = null; vv.effacerRepere?.(); return; }
    const p = planque.planques.find((q) => Math.hypot(l.x - q.x, l.z - q.z) <= q.r);
    if (p && performance.now() - (planque.dernier || 0) > 2000) { planque.dernier = performance.now(); envoyer("aero-planque"); }
    if (hud?.info && !course && !para && !livr) hud.info.textContent = `💰 Butin à cacher : ${mmss(planque.fin - performance.now())}`;
  }
  if (casseFin && hud?.info) hud.info.textContent = `🔩 Perçage : ${mmss(casseFin - performance.now())} — restez devant le coffre`;
}

// ---------------------------------------------------------------- les boutons flottants
function boutons() {
  const m = vv.m;
  if (!hud) {
    const style = { position: "fixed", right: "10px", bottom: "150px", display: "flex", "flex-direction": "column", gap: "6px", "z-index": "30", "align-items": "flex-end" };
    hud = { racine: h("div", { class: "aero-hud", style }) };
    hud.info = h("span", { class: "b", style: { background: "rgba(15,23,42,.75)", color: "#fff", padding: "4px 8px", "border-radius": "10px", "font-size": "13px" }, hidden: true });
    hud.sauter = h("button", { class: "b b-plein", type: "button", texte: "🪂 Sauter", hidden: true, onclick: () => sauter() });
    hud.voile = h("button", { class: "b b-plein", type: "button", texte: "🪂 Ouvrir la voile", hidden: true, onclick: () => ouvrirVoile() });
    hud.course = h("button", { class: "b", type: "button", texte: "🏁 Course aérienne", hidden: true, onclick: () => menuCourse() });
    hud.stop = h("button", { class: "b", type: "button", texte: "✖ Annuler la course", hidden: true, onclick: () => annulerCourse() });
    hud.vols = h("button", { class: "b", type: "button", texte: "🌍 Voyager", hidden: true, onclick: () => menuVoyage() });
    hud.racine.append(hud.info, hud.sauter, hud.voile, hud.course, hud.stop, hud.vols);
    m.ui.hud.append(hud.racine);
  }
  rafraichirBoutons();
}
function rafraichirBoutons() {
  if (!hud) return;
  const air = vv.volant && MODELES[vv.volant.type]?.air;
  const ph = vv.volant?.ph;
  const haut = air && ph.y - (ph.sy || 0) >= A.PARA.altMin;
  hud.sauter.hidden = !(vol ? vol.billet === "saut" && vol.y >= 100 : haut);
  hud.voile.hidden = !(para && !para.ouverte);
  const lp = ph ? V.versLocal(ph.x, ph.z) : null;
  const p0 = A.COURSES_AIR.iles.portes[0];
  hud.course.hidden = !(air && !course && lp && Math.hypot(lp.x - p0.x, lp.z - p0.z) < 300);
  hud.stop.hidden = !course;
  hud.vols.hidden = !(air && E.voyager && E.villes.length && lp && A.surAeroport(lp.x, lp.z) && ph.y - (ph.sy || 0) < 3);
  const actif = Boolean(course || para || vol || livr || planque || casseFin);
  hud.info.hidden = !actif;
  if (!actif) hud.info.textContent = "";
}
function menuCourse() {
  const m = vv.m;
  const corps = h("div", { class: "comptoir" }, h("p", { class: "note", texte: "Choisissez votre course. Primes : or / argent / bronze selon le chrono (une prime toutes les 2 minutes)." }),
    ...Object.entries(A.COURSES_AIR).map(([id, C]) => h("button", { class: "b b-plein", type: "button", texte: `${C.emoji} ${C.nom} · ${C.portes.length} anneaux · or ${f(C.prix[0])}`, onclick: () => { m.ui.fermerPanneau(); envoyer("aero-course-debut", { course: id }); } })));
  m.ui.ouvrirPanneau("🏁 Courses aériennes", corps);
}
function menuVoyage() {
  vv.m.ui.ouvrirPanneau("🌍 Voyager avec mon appareil", h("div", { class: "comptoir" }, ...destinations(false)));
}

// ---------------------------------------------------------------- chaque image (appele par vieville.js)
let ecoule = 0;
export function maj(dt) {
  if (!vv) return;
  try {
    if (vol) majVol(dt);
    if (para) majChute(dt);
    if (course) majCourse(dt);
    ecoule += dt;
    if (ecoule > 0.25) { ecoule = 0; majLivraison(); rafraichirBoutons(); }
  } catch (e) { console.error("aeroport-ui", e); finChute(); }
}

// une fois le module charge : la VieVille sait s'en servir
export function brancher(vieVille) { installer(vieVille); boutons(); }
