// Les activites de la villa : appareils de la salle de sport, skate, plongeoir, jus de la paillote,
// coin fibre optique, baie reseau, feu de camp. Chacune pose l'avatar et choisit son animation (champ « a »).
import { h } from "./interface.js";
import { demarrerSkate } from "./skate.js";
import { fiche, tutoSiPremier } from "./fiches.js";
import { Sons } from "./sport-outils.js";

const devant = (o, d) => ({ x: o.x + Math.sin(o.rot) * d, z: o.z + Math.cos(o.rot) * d });

export function sport(moteur, o) {
  const places = {
    tapis_course: { ...devant(o, 0.05), y: 0.21, code: 3, message: "Vous courez sur le tapis !" },
    velo: { ...devant(o, 0.25), y: 0, code: 6, message: "Vous pédalez." },
    banc_muscu: { ...devant(o, 0.75), y: 0.42, code: 4, message: "Série d’haltères !" },   // allonge : le corps centre sur le banc
    tapis_yoga: { ...devant(o, 0.0), y: 0.02, code: 9, message: "Respirez… Namasté." },
    sac_frappe: { ...devant(o, 0.75), y: 0, code: 5, message: "Frappez le sac !" },
    rameur: { ...devant(o, -0.3), y: 0.3, code: 24, message: "Aux avirons !" },
    traction: { ...devant(o, 0), y: 0, code: 25, message: "Accrochez-vous à la barre !" },
    squat: { ...devant(o, 0.3), y: 0, code: 26, message: "La barre sur les épaules !" },
  };
  const p = places[o.type];
  if (!p) return;
  // face a l'appareil (le sac : face au sac)
  const rot = o.type === "sac_frappe" ? o.rot + Math.PI : o.rot + (o.type === "tapis_course" || o.type === "velo" ? Math.PI : 0);
  moteur.sInstaller({ x: p.x, z: p.z, rot, y: p.y, code: p.code, message: p.message });
  // tapis et velo sont dos au mur : la camera se place de trois quarts face au joueur (jamais dans le mur)
  if (o.type === "tapis_course" || o.type === "velo") moteur.controles.lacet = rot + 0.5;
  seance(moteur, o.type, p.code, o);
}

// ---------------------------------------------------------------- une seance a un appareil
// Un bouton d'effort (ou Espace), un compteur, et « Arreter ». C'est le joueur qui souleve, court,
// pedale, frappe ou respire : l'avatar suit son rythme (les autres le voient faire l'exercice).
const SEANCES = {
  banc_muscu: { titre: "💪 Développé aux haltères (2 × 10 kg)", bouton: "Soulever", aide: "Une pression = une répétition. La fatigue ralentit les suivantes." },
  tapis_course: { titre: "🏃 Tapis de course", bouton: "Accélérer", aide: "Appuyez régulièrement pour garder la vitesse." },
  velo: { titre: "🚴 Vélo d’appartement", bouton: "Pédaler", aide: "Appuyez régulièrement pour garder la vitesse." },
  sac_frappe: { titre: "🥊 Sac de frappe", bouton: "Frapper", aide: "Enchaînez vite pour faire des combos." },
  tapis_yoga: { titre: "🧘 Yoga", bouton: "Expirer", aide: "Appuyez quand le cercle est au plus grand." },
  rameur: { titre: "🚣 Rameur", bouton: "Ramer", aide: "Un appui = un coup de rame. Gardez un rythme régulier." },
  traction: { titre: "🧗 Barre de traction", bouton: "Tirer", aide: "Une pression = une traction. La fatigue ralentit les suivantes." },
  squat: { titre: "🏋️ Squat à la barre (40 kg)", bouton: "Descendre", aide: "Une pression = un squat complet. Dos droit !" },
};
// les exercices « a repetitions » (on compte, la fatigue ralentit) : duree d'une repetition fraiche, et en plus fatigue
const REPETITIONS = { banc_muscu: [750, 700], traction: [950, 1100], squat: [900, 800] };

function seance(moteur, type, code, o = null) {
  moteur.seance?.fermer();
  const def = SEANCES[type];
  if (!def) return;
  const av = moteur.joueur;
  const stat = h("b", { class: "stat" });
  const sous = h("span", { class: "sous" });
  const barre = h("div", { class: "barre" }, h("i"));
  const souffle = type === "tapis_yoga" ? h("div", { class: "souffle" }) : null;
  const bouton = h("button", { class: "b b-plein", type: "button", texte: def.bouton });
  const arreter = h("button", { class: "b", type: "button", texte: "Arrêter" });
  const el = h("div", { class: "hud-seance", role: "group", "aria-label": def.titre },
    h("h4", { texte: def.titre }), souffle || "", stat, sous, barre, h("div", { class: "rangee" }, bouton, arreter), h("small", { texte: def.aide }));
  moteur.ui.hud.append(el);
  const e = { n: 0, record: 0, rep: null, fatigue: 0, v: 0, distance: 0, dernier: 0, combo: 0, zen: 0, t0: performance.now() };
  const effort = () => {
    const t = performance.now();
    if (REPETITIONS[type]) {
      if (e.rep) return;                                   // une repetition a la fois
      e.rep = { t0: t, duree: REPETITIONS[type][0] + e.fatigue * REPETITIONS[type][1] };
    } else if (type === "rameur") { e.v = Math.min(14, e.v + 3); Sons.jouer("rame", { v: 0.7 }); }
    else if (type === "tapis_course") e.v = Math.min(16, e.v + 1.3);
    else if (type === "velo") e.v = Math.min(38, e.v + 3);
    else if (type === "sac_frappe") {
      e.combo = t - e.dernier < 650 ? e.combo + 1 : 1;
      e.dernier = t;
      e.n++;
      Sons.jouer("poing", { v: 0.7 });
      e.rep = { t0: t, duree: 260 };
    } else if (type === "tapis_yoga") {
      const phase = ((t - e.t0) / 1000) % 9;                // 4 s inspirer, 1 s plein, 4 s expirer
      if (phase > 3.6 && phase < 5.4 && t - e.dernier > 5000) { e.zen++; e.dernier = t; moteur.ui.toast("🧘 Parfait", "", 900); }
    }
  };
  bouton.addEventListener("click", effort);
  arreter.addEventListener("click", () => moteur.quitterPlace());
  const clavier = (ev) => {
    if (ev.key !== " " || ev.target.closest?.("input, textarea")) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();                         // pas de saut pendant l'exercice
    if (ev.type === "keydown" && !ev.repeat) effort();
  };
  addEventListener("keydown", clavier, true);
  let dernier = performance.now();
  let image = 0;
  const boucle = () => {
    const t = performance.now();
    const dt = Math.min(0.1, (t - dernier) / 1000);
    dernier = t;
    if (REPETITIONS[type]) {
      let k = 0;
      if (e.rep) {
        const u = (t - e.rep.t0) / e.rep.duree;
        k = u < 0.45 ? u / 0.45 : Math.max(0, 1 - (u - 0.45) / 0.55);
        if (u >= 1) { e.rep = null; e.n++; e.record = Math.max(e.record, e.n); e.fatigue = Math.min(1, e.fatigue + 0.035); k = 0; }
      } else e.fatigue = Math.max(0, e.fatigue - dt * 0.08);
      av.effort(k);
      const mot = { banc_muscu: "répétition", traction: "traction", squat: "squat" }[type];
      stat.textContent = `${e.n} ${mot}${e.n > 1 ? "s" : ""}`;
      sous.textContent = e.fatigue > 0.7 ? (type === "squat" ? "Les cuisses brûlent… reposez-vous un peu !" : "Les bras brûlent… reposez-vous un peu !")
        : { banc_muscu: "Charge : 2 × 10 kg", traction: "Menton au-dessus de la barre !", squat: "Charge : 40 kg" }[type];
      barre.firstChild.style.width = `${Math.round(e.fatigue * 100)}%`;
      // la barre du squat descend avec le joueur
      if (type === "squat" && o?.modele?.userData.barre) o.modele.userData.barre.position.y = o.modele.userData.hautBarre - 0.42 * k;
    } else if (type === "tapis_course" || type === "velo" || type === "rameur") {
      const max = type === "velo" ? 38 : type === "rameur" ? 14 : 16;
      // le rameur glisse sur son elan (freinage qui croit avec la vitesse) : a un coup toutes les 2 s, ~10 km/h
      e.v = Math.max(0, e.v - dt * (type === "velo" ? 2.2 : type === "rameur" ? 0.5 + e.v * 0.1 : 0.9));
      e.distance += (e.v / 3.6) * dt;
      av.cadence(type === "velo" ? e.v / 18 : type === "rameur" ? 0.15 + e.v / 14 : 0.2 + e.v / 10);
      // le siege du rameur glisse avec le coup de rame
      if (type === "rameur" && o?.modele?.userData.siege) {
        e.ph = (e.ph || 0) + dt * (0.15 + e.v / 14);             // le meme rythme que l'avatar
        o.modele.userData.siege.position.z = -0.3 - 0.35 * ((1 - Math.cos(e.ph * 4)) / 2);
      }
      stat.textContent = `${e.v.toFixed(1).replace(".", ",")} km/h`;
      sous.textContent = `${Math.round(e.distance)} m parcourus`;
      barre.firstChild.style.width = `${Math.round((e.v / max) * 100)}%`;
    } else if (type === "sac_frappe") {
      let k = null;
      if (e.rep) { const u = (t - e.rep.t0) / e.rep.duree; k = u < 1 ? Math.sin(u * Math.PI) : null; if (u >= 1) e.rep = null; }
      av.effort(k);
      stat.textContent = `${e.n} coup${e.n > 1 ? "s" : ""}`;
      sous.textContent = e.combo > 2 && t - e.dernier < 900 ? `Combo × ${e.combo} !` : "Gardez les poings hauts.";
      barre.firstChild.style.width = `${Math.min(100, e.combo * 12)}%`;
    } else if (type === "tapis_yoga") {
      const phase = ((t - e.t0) / 1000) % 9;
      const r = phase < 4 ? phase / 4 : phase < 5 ? 1 : 1 - (phase - 5) / 4;
      souffle.style.transform = `scale(${0.35 + r * 0.65})`;
      bouton.textContent = phase < 4 ? "Inspirez…" : phase < 5 ? "Expirez maintenant" : "Expirez…";
      stat.textContent = `${e.zen} souffle${e.zen > 1 ? "s" : ""} parfait${e.zen > 1 ? "s" : ""}`;
      sous.textContent = `${Math.floor((t - e.t0) / 1000)} s de calme`;
      barre.firstChild.style.width = `${Math.round(r * 100)}%`;
    }
    image = requestAnimationFrame(boucle);
  };
  image = requestAnimationFrame(boucle);
  moteur.seance = {
    fermer() {
      cancelAnimationFrame(image);
      removeEventListener("keydown", clavier, true);
      el.remove();
      av.effort(null);
      av.cadence(null);
      moteur.seance = null;
      if (e.n > 0 && REPETITIONS[type]) moteur.ui.toast(`💪 ${e.n} ${type === "traction" ? "traction" : type === "squat" ? "squat" : "répétition"}${e.n > 1 ? "s" : ""}`, "Bien joué !", 2200);
      if (e.distance > 50) moteur.ui.toast(`🏅 ${Math.round(e.distance)} m ${type === "velo" ? "à vélo" : type === "rameur" ? "à la rame" : "de course"}`, "Bien joué !", 2200);
      if (type === "squat" && o?.modele?.userData.barre) o.modele.userData.barre.position.y = o.modele.userData.hautBarre;
    },
  };
}

export function skate(moteur) {
  const c = moteur.controles;
  if (c.mode === "skate") {
    c.mode = "marche";
    moteur.skate?.fermer();
    moteur.ui.toast("Skate rendu.");
  } else {
    // la fiche de la session (regles, touches, record) puis, la toute premiere fois, le petit tutoriel
    fiche(moteur, "skate", () => { if (c.mode !== "skate") skateEnMain(moteur); tutoSiPremier(moteur, "skate"); });
  }
}

function skateEnMain(moteur) {
  const c = moteur.controles;
  c.mode = "skate";
  demarrerSkate(moteur);
  moteur.ui.toast("🛹 Skate en main !", moteur.telephone ? "⤒ : ollie. En l’air : Flip, Shove, Grab, et le joystick pour tourner." : "Espace : ollie. En l’air : J kickflip, K shove-it, L grab, ← → pour tourner. Visez les rampes !", 5000);
}

export function plonger(moteur, o) {
  const c = moteur.controles;
  const bout = devant(o, 1.6);
  c.teleporter(bout.x, bout.z, o.rot);
  moteur.place = null;
  moteur.activite = 0;
  c.y = 0.56;
  c.vy = 5.5;
  c.enLAir = true;
  moteur.joueur.geste("plongeon", moteur.t, 1);
  moteur.reseau.envoyer({ t: "geste", geste: "plongeon" });
  // l'elan porte vers le bassin
  let k = 0;
  const pas = setInterval(() => {
    const d = devant({ ...o, x: c.pos.x, z: c.pos.z }, 0.12);
    c.pos.x = d.x;
    c.pos.z = d.z;
    if (++k > 14) clearInterval(pas);
  }, 30);
}

// Les jus de la paillote, chacun sa couleur dans le verre.
const JUS = [
  ["Jus de bissap bien frais", "#7A0F2E"], ["Jus de gingembre qui pique", "#E8D48A"], ["Jus de fruit de la passion", "#F2A93B"],
  ["Jus d’ananas", "#F6D55C"], ["Jus de baobab (bouye)", "#EDE3C9"], ["Cocktail de mangue", "#F6A21E"],
];
export function jus(moteur) {
  if (moteur.boit) return;
  const [nom, couleur] = JUS[Math.floor(Math.random() * JUS.length)];
  const av = moteur.joueur;
  av.jus(couleur);
  av.geste("boire", moteur.t, 4.5);                 // trois gorgees, le verre se vide
  moteur.reseau.envoyer({ t: "geste", geste: "boire" });
  moteur.ui.toast(`🥤 ${nom}`, "Offert par la maison. Santé !", 3000);
  moteur.boit = true;
  setTimeout(() => { moteur.boit = false; av.dire("😋 Délicieux !", moteur.t, 2.5); }, 4600);
}

export function feu(moteur) {
  const f = moteur.monde.plan.feu;
  const c = moteur.controles;
  const place = moteur.monde.plan.places
    .filter((p) => Math.hypot(p.x - f.x, p.z - f.z) < 4)
    .sort((a, b) => Math.hypot(a.x - c.pos.x, a.z - c.pos.z) - Math.hypot(b.x - c.pos.x, b.z - c.pos.z))[0];
  if (place) moteur.sInstaller({ x: place.x, z: place.z, rot: place.rot, y: place.y || 0, code: 2, message: "🔥 Au chaud près du feu. Racontez une histoire dans la discussion !" });
}

export function fibre(moteur) {
  moteur.ui.ouvrirPanneau("Le coin fibre optique (FTTH)", h("div", {},
    h("p", { texte: "Ici, on apprend comment la fibre arrive jusque dans les maisons : c’est le FTTH (Fiber To The Home), le métier du Fondateur." }),
    h("h3", { texte: "Le chemin de la lumière" }),
    h("ol", { class: "liste" },
      h("li", {}, h("b", { texte: "NRO" }), " — le nœud de raccordement optique : l’équipement actif de l’opérateur (OLT) envoie la lumière."),
      h("li", {}, h("b", { texte: "Câble de transport et de distribution" }), " — il longe les rues, en aérien sur poteaux ou en souterrain dans des fourreaux et des chambres."),
      h("li", {}, h("b", { texte: "Coupleurs (splitters)" }), " — ils partagent passivement une fibre entre plusieurs abonnés, sans électricité."),
      h("li", {}, h("b", { texte: "PB, le point de branchement" }), " — le boîtier près des maisons (celui accroché au mur, ici) d’où part chaque raccordement."),
      h("li", {}, h("b", { texte: "PTO, la prise terminale optique" }), " — dans le logement, où l’on branche la box.")),
    h("h3", { texte: "Ce que vous voyez dans ce coin" }),
    h("ul", { class: "liste" },
      h("li", { texte: "La baie optique (ODF) : des tiroirs où chaque fibre est rangée et repérée." }),
      h("li", { texte: "La soudeuse (fusionneuse) : elle aligne deux fibres de 125 µm et les soude à l’arc électrique ; une bonne soudure perd moins d’un dixième de décibel." }),
      h("li", { texte: "Le touret : la bobine de câble qu’on déroule le long des voies." }),
      h("li", { texte: "Le boîtier PB, au mur : le dernier point avant l’abonné." }))));
}

export function baie(moteur) {
  moteur.ui.ouvrirPanneau("La baie réseau", h("div", {},
    h("p", { texte: "Une baie (rack) de 19 pouces range les équipements du réseau les uns au-dessus des autres." }),
    h("ul", { class: "liste" },
      h("li", {}, h("b", { texte: "Le panneau de brassage" }), " : chaque prise murale y arrive ; des cordons le relient au switch."),
      h("li", {}, h("b", { texte: "Le switch" }), " : il relie les machines d’un même réseau local (niveau 2)."),
      h("li", {}, h("b", { texte: "Le routeur" }), " : il relie des réseaux différents entre eux (niveau 3)."),
      h("li", {}, h("b", { texte: "Les voyants" }), " : vert qui clignote = des données passent ; orange = un port en attente.")),
    h("p", { texte: "Pour pratiquer, asseyez-vous à une paillasse : le TP vous fait configurer un routeur Cisco en lignes de commande." })));
}
