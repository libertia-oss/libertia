// Le GUIDE fantome : une silhouette translucide et lumineuse qui suit le joueur, lui explique le jeu et repond a ses questions.
// 100 % local par defaut (lib/jeux/guide.js : base de connaissances lue dans les regles du jeu, aucune IA, gratuit, instantane).
// Si la question n'est pas dans la base, on essaie l'IA du serveur (POST /api/villa/guide) ; sans cle, en cas de limite ou de
// panne, on garde la reponse de l'algorithme. Ce n'est pas un joueur : rien n'est envoye au reseau de la villa, il n'est ni
// dans les classements ni dans la liste des presents.
import { AdditiveBlending, CapsuleGeometry, Color, ConeGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, SphereGeometry } from "three";
import { h } from "./interface.js";
import * as G from "../lib/jeux/guide.js";

const CLE_VU = "villa-guide-vu";          // l'accueil a deja eu lieu sur cet appareil
const CLE_CACHE = "villa-guide-cache";    // "1" : le joueur a masque son guide
const CLE_VOIX = "villa-guide-voix";      // "1" : voix activee
const CLE_DEJA = "villa-guide-deja";      // les conseils deja donnes (ne pas se repeter)

const lire = (c) => { try { return localStorage.getItem(c); } catch { return null; } };
const ecrire = (c, v) => { try { localStorage.setItem(c, v); } catch { /* stockage indisponible */ } };

// (le style du guide est dans villa.css, section « Le guide fantome » : une balise <style> ajoutee par le code est bloquee par la CSP)

// ---------------------------------------------------------------- la silhouette 3D (translucide, lumineuse)
function creerFantome() {
  const groupe = new Group();
  const matiere = (c, o) => new MeshBasicMaterial({ color: new Color(c), transparent: true, opacity: o, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  const corps = new Mesh(new CapsuleGeometry(0.26, 0.5, 6, 14), matiere("#8FE3FF", 0.34));
  corps.position.y = 0.55;
  const queue = new Mesh(new ConeGeometry(0.3, 0.7, 14, 1, true), matiere("#6FC4FF", 0.22));
  queue.rotation.x = Math.PI;
  queue.position.y = 0.0;
  const tete = new Mesh(new SphereGeometry(0.22, 16, 12), matiere("#CFF3FF", 0.5));
  tete.position.y = 1.12;
  const oeilG = new Mesh(new SphereGeometry(0.035, 8, 6), matiere("#FFFFFF", 0.95));
  const oeilD = oeilG.clone();
  oeilG.position.set(-0.08, 1.15, 0.19);
  oeilD.position.set(0.08, 1.15, 0.19);
  const halo = new Mesh(new SphereGeometry(0.62, 16, 12), matiere("#4FB8FF", 0.07));
  halo.position.y = 0.6;
  groupe.add(halo, queue, corps, tete, oeilG, oeilD);
  groupe.scale.setScalar(0.95);
  groupe.renderOrder = 20;
  return { groupe, queue, halo };
}

export class Guide {
  constructor(moteur) {
    this.m = moteur;
    this.cache = lire(CLE_CACHE) === "1";
    this.voix = lire(CLE_VOIX) === "1" && Boolean(window.speechSynthesis);
    this.deja = new Set((lire(CLE_DEJA) || "").split(",").filter(Boolean));
    this.fantome = creerFantome();
    this.fantome.groupe.visible = !this.cache;
    this.cible = null;
    this.pos = null;
    this.etape = -1;               // l'accueil pas a pas (-1 : pas en cours)
    this.occupe = false;
    this.derniereVie = { niveau: null, vehicules: null, prison: false };
    this.tVerif = 0;
    this.tConseil = 0;
    this.tPause = 0;
    moteur.scene.add(this.fantome.groupe);
    this.construireUI();
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.ouvert && !moteur.ui.panneauOuvert) { this.masquerBulle(); return; }
      if (e.key.toLowerCase() !== "h" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest?.("input, textarea, select") || moteur.ui.panneauOuvert) return;
      this.basculer();
    });
    // premiere visite : le guide se presente (une fois par appareil), apres le tutoriel rapide
    if (!lire(CLE_VU) && !this.cache) setTimeout(() => this.accueil(), 15000);
  }

  // ------------------------------------------------------------ l'interface
  construireUI() {
    const m = this.m;
    this.elBouton = h("button", { class: `b b-rond guide-bouton${this.cache ? " cache" : ""}`, type: "button", title: "Mon guide fantôme (H)", "aria-label": "Guide fantôme", texte: "👻", onclick: () => this.basculer() });
    this.elPoint = h("i", { class: "guide-point", hidden: true, style: { position: "absolute", top: "2px", right: "2px" } });
    this.elBouton.append(this.elPoint);
    // telephone : la barre du haut n'a pas la place d'un bouton de plus (le menu ☰ sortait de l'ecran) : le guide se range avec 😊 et 💬
    const colonne = m.telephone ? m.ui.hud.querySelector(".tel-boutons") : null;
    if (colonne) colonne.prepend(this.elBouton);
    else {
      const outils = m.ui.hud.querySelector(".outils");
      outils?.insertBefore(this.elBouton, outils.querySelector(".jeux-bouton") || null);
    }
    this.elTexte = h("div", { class: "guide-texte", "aria-live": "polite" });
    this.elPuces = h("div", { class: "guide-puces" });
    this.champ = h("input", { type: "text", maxlength: "300", placeholder: "Pose une question sur le jeu…", "aria-label": "Question pour le guide", enterkeyhint: "send", autocomplete: "off", autocapitalize: "sentences", autocorrect: "off", spellcheck: "false", dir: "ltr", inputmode: "text" });
    this.champ.addEventListener("keydown", (e) => { if (e.key === "Enter") this.demander(); e.stopPropagation(); });
    // le telephone : aucun reglage du jeu ne doit voir la frappe (clavier virtuel, correcteur) ; on isole aussi les autres evenements de saisie
    for (const ev of ["keyup", "keypress", "beforeinput", "input", "compositionstart", "compositionupdate", "compositionend"]) this.champ.addEventListener(ev, (e) => e.stopPropagation());
    this.elVoix = h("button", { class: "b b-rond", type: "button", title: "Voix du guide", "aria-label": "Activer ou couper la voix", onclick: () => this.basculerVoix() });
    this.elVoix.hidden = !window.speechSynthesis;
    this.majVoix();
    this.elBulle = h("section", { class: "guide-bulle", hidden: true, role: "dialog", "aria-label": "Guide fantôme" },
      h("div", { class: "guide-tete" }, h("span", { texte: "👻 Ton guide" }), this.elVoix,
        h("button", { class: "b b-rond", type: "button", "aria-label": "Fermer le guide", title: "Fermer le guide (le bouton 👻 le rouvre)", texte: "✕", onclick: () => this.masquerBulle() })),
      this.elTexte, this.elPuces,
      h("div", { class: "guide-rang" }, this.champ, h("button", { class: "b b-plein", type: "button", texte: "Envoyer", "aria-label": "Envoyer ma question au guide", onclick: () => this.demander() })));
    m.ui.hud.append(this.elBulle);
  }

  get ouvert() { return !this.elBulle.hidden; }

  // le bouton 👻 : afficher / masquer le guide (la silhouette ET la bulle)
  basculer() {
    if (this.cache) { this.cache = false; ecrire(CLE_CACHE, "0"); this.fantome.groupe.visible = true; this.elBouton.classList.remove("cache"); this.dire(G.sujet("guide").texte(), ["but", "argent", "telephone", "vehicules"], null, { sans_voix: false }); return; }
    if (this.ouvert) { this.cache = true; ecrire(CLE_CACHE, "1"); this.fantome.groupe.visible = false; this.elBouton.classList.add("cache"); this.masquerBulle(); this.silence(); return; }
    this.ouvrirBulle();
  }
  masquerBulle() { this.elBulle.hidden = true; this.etape = -1; this.elPoint.hidden = true; this.silence(); }
  ouvrirBulle() {
    this.elBulle.hidden = false;
    this.elPoint.hidden = true;
    if (!this.elTexte.textContent) this.dire("Salut ! Je suis ton guide. Choisis un sujet ou pose-moi une question.", ["but", "argent", "telephone", "vehicules"]);
  }

  // ------------------------------------------------------------ parler
  // texte, suggestions (ids), app a ouvrir (optionnel)
  dire(texte, suggestions = [], app = null, { sans_voix = false } = {}) {
    this.elTexte.textContent = texte;
    this.elTexte.scrollTop = 0;
    const puces = G.suggestions(suggestions).map((s) => h("button", { class: "b", type: "button", texte: `${s.emoji} ${s.titre}`, onclick: () => this.sujet(s.id) }));
    if (app) puces.unshift(h("button", { class: "b b-plein", type: "button", texte: "📱 Ouvrir l’appli", onclick: () => this.ouvrirApp(app) }));
    this.elPuces.replaceChildren(...puces);
    this.elBulle.hidden = false;
    this.elPoint.hidden = true;
    if (!sans_voix) this.parler(texte);
  }
  sujet(id) {
    const s = G.sujet(id);
    if (!s) return;
    this.etape = -1;
    this.dire(`${s.emoji} ${s.titre}\n${s.texte()}`, s.suite || [], s.app || null);
  }
  ouvrirApp(app) {
    const m = this.m;
    m.charger("telephone").then((t) => t.ouvrirTelephone(m, app)).catch(() => m.ui.toast("Téléphone indisponible pour l’instant."));
  }

  // la voix (synthese du navigateur, optionnelle) : on l'arrete des qu'on change de message
  parler(texte) {
    if (!this.voix || !window.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(texte).replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, "").replace(/\s+/g, " "));
      u.lang = "fr-FR";
      u.rate = 1.02;
      speechSynthesis.speak(u);
    } catch { /* pas de voix : tant pis */ }
  }
  silence() { try { window.speechSynthesis?.cancel(); } catch { /* rien */ } }
  basculerVoix() {
    this.voix = !this.voix;
    ecrire(CLE_VOIX, this.voix ? "1" : "0");
    this.majVoix();
    if (this.voix) this.parler("Voix activée."); else this.silence();
  }
  majVoix() { this.elVoix.textContent = this.voix ? "🔊" : "🔇"; }

  // ------------------------------------------------------------ questions
  async demander() {
    const question = this.champ.value.trim();
    if (!question || this.occupe) return;
    this.champ.value = "";
    this.etape = -1;
    const r = G.repondre(question);
    if (r.texte && r.sur) { this.dire(`${r.emoji} ${r.titre}\n${r.texte}`, r.suggestions.map((s) => s.id), r.app); return; }
    // hors base : on essaie l'IA du serveur (si elle est branchee), sinon on garde l'algorithme
    this.occupe = true;
    this.elTexte.textContent = "👻 …";
    let ia = null;
    try {
      const arret = new AbortController();
      const minuteur = setTimeout(() => arret.abort(), 15000);
      const rep = await fetch("/api/villa/guide", { method: "POST", credentials: "same-origin", signal: arret.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ question }) });
      clearTimeout(minuteur);
      const d = await rep.json().catch(() => ({}));
      if (d.ok && d.ia && d.reponse) ia = d.reponse;
      else if (d.limite && !r.texte) ia = null;
      this.limite = d.limite || "";
    } catch { /* pas de connexion ou pas d'IA : l'algorithme repond */ }
    this.occupe = false;
    if (ia) { this.dire(`👻 ${ia.replace(/^👻\s*/, "")}`, r.suggestions.map((s) => s.id)); return; }
    if (r.texte) { this.dire(`${r.emoji} ${r.titre}\n${r.texte}`, r.suggestions.map((s) => s.id), r.app); return; }
    this.dire(`👻 Hmm, je ne sais pas répondre à ça.${this.limite ? ` ${this.limite}` : ""} Je connais bien : l’argent, les emplois, les entreprises, la bourse, les voitures, les maisons, la prison, le téléphone… Choisis un sujet !`, ["but", "argent", "telephone", "vehicules"]);
  }

  // ------------------------------------------------------------ l'accueil pas a pas
  accueil() {
    if (this.cache) return;                                  // masque : on ne le force pas
    if (this.m.ui.panneauOuvert || this.ouvert) { setTimeout(() => this.accueil(), 8000); return; }
    ecrire(CLE_VU, "1");
    // un mot de bienvenue court, sans mur de texte : la visite complete est a la demande
    this.dire("👻 Bienvenue ! Je suis ton guide. Je peux te faire visiter le jeu en 5 étapes, ou te laisser jouer.", [], null, { sans_voix: true });
    this.elPuces.append(
      h("button", { class: "b b-plein", type: "button", texte: "Visite guidée", onclick: () => { this.etape = 0; this.pasAccueil(); } }),
      h("button", { class: "b", type: "button", texte: "Plus tard", onclick: () => { this.etape = -1; this.masquerBulle(); } }));
  }
  pasAccueil() {
    const id = G.ACCUEIL[this.etape];
    const s = G.sujet(id);
    if (!s) { this.etape = -1; this.masquerBulle(); return; }
    const dernier = this.etape >= G.ACCUEIL.length - 1;
    this.dire(`${s.emoji} ${s.titre}  (${this.etape + 1}/${G.ACCUEIL.length})\n${s.texte()}`, [], s.app || null, { sans_voix: true });
    const boutons = [
      h("button", { class: "b b-plein", type: "button", texte: dernier ? "C’est parti !" : "Suivant ›", onclick: () => { if (dernier) { this.etape = -1; this.masquerBulle(); this.m.ui.toast("Bon jeu !", "Touche 👻 (ou H) quand tu veux de l’aide."); } else { this.etape++; this.pasAccueil(); } } }),
    ];
    if (!dernier) boutons.push(h("button", { class: "b", type: "button", texte: "Passer", onclick: () => { this.etape = -1; this.masquerBulle(); } }));
    this.elPuces.append(...boutons);
  }

  // ------------------------------------------------------------ les conseils du moment
  // Un conseil par evenement (une seule fois chacun) : discret, une pastille sur le 👻, la bulle ne s'ouvre pas d'elle-meme
  // sauf pour la prison. Rien si le joueur a masque son guide.
  conseil(cle, texte, suggestions, ouvrir = false) {
    if (this.cache || this.deja.has(cle)) return;
    if (this.m.ui.panneauOuvert || this.etape >= 0) return;
    this.deja.add(cle);
    ecrire(CLE_DEJA, [...this.deja].join(","));
    this.elTexte.textContent = texte;
    this.elPuces.replaceChildren(...G.suggestions(suggestions).map((s) => h("button", { class: "b", type: "button", texte: `${s.emoji} ${s.titre}`, onclick: () => this.sujet(s.id) })));
    if (ouvrir) { this.elBulle.hidden = false; this.parler(texte); } else this.elPoint.hidden = this.ouvert;
  }

  verifier() {
    const m = this.m;
    const v = m.vieVille?.vie;
    if (!v) return;
    const prev = this.derniereVie;
    const nbVeh = (v.vehicules || []).length;
    // premiere voiture achetee (en plus de la voiture offerte)
    if (prev.vehicules !== null && nbVeh > prev.vehicules && nbVeh >= 2) this.conseil("voiture", "🚗 Belle voiture ! Appelle-la depuis l’appli Garage du téléphone. Si elle est abîmée, le garage la répare.", ["garage", "vehicules"]);
    // un niveau de plus
    if (prev.niveau !== null && v.niveau > prev.niveau) this.conseil(`niveau${v.niveau}`, `⭐ Niveau ${v.niveau} ! De nouveaux véhicules et un plafond de gains plus haut.`, ["niveau", "vehicules"]);
    // l'argent est presque a plat
    if (v.argent < 5000 && !v.admin) this.conseil("argent-bas", "💸 Il ne te reste presque plus d’argent. Voici comment en gagner.", ["argent", "emplois", "missions"]);
    // en prison
    const prison = Boolean(m.vieVille?.action?.enPrison);
    if (prison && !prev.prison) { this.deja.delete("prison"); this.conseil("prison", "⛓️ Tu es en prison. Tu peux réduire la peine avec du sport ou de la lecture, ou payer la caution sur l’écran de prison.", ["prison", "police"], true); }
    this.derniereVie = { niveau: v.niveau, vehicules: nbVeh, prison };
  }

  // ------------------------------------------------------------ chaque image
  maj(dt, t) {
    const m = this.m;
    // la manette : Select = montrer / cacher le guide
    const g = m.controles?.manette?.etat;
    if (g?.appuis?.has("select")) this.basculer();
    this.tVerif += dt;
    if (this.tVerif > 1.2) { this.tVerif = 0; try { this.verifier(); } catch { /* le guide ne doit jamais gener le jeu */ } }
    if (this.cache) return;
    const c = m.controles;
    if (!c || !m.joueur) return;
    // a droite et un peu derriere le joueur, vu de la camera
    const e = m.camera.matrixWorld.elements;
    let rx = e[0], rz = e[2];
    const n = Math.hypot(rx, rz) || 1;
    rx /= n; rz /= n;
    const bx = c.pos.x + rx * 1.15;
    const bz = c.pos.z + rz * 1.15;
    const y = (m.place ? m.place.y : c.y) + 0.35 + Math.sin(t * 1.7) * 0.12;
    const f = this.fantome;
    if (!this.pos || Math.hypot(this.pos.x - bx, this.pos.z - bz) > 8) this.pos = { x: bx, y, z: bz };
    const k = 1 - Math.exp(-dt * 3.2);
    this.pos.x += (bx - this.pos.x) * k;
    this.pos.z += (bz - this.pos.z) * k;
    this.pos.y += (y - this.pos.y) * Math.min(1, dt * 6);
    f.groupe.position.set(this.pos.x, this.pos.y, this.pos.z);
    f.groupe.rotation.y = Math.atan2(c.pos.x - this.pos.x, c.pos.z - this.pos.z);   // il regarde le joueur
    f.queue.rotation.z = Math.sin(t * 2.4) * 0.12;
    f.halo.scale.setScalar(1 + Math.sin(t * 1.4) * 0.06);
    // en vue a la premiere personne (camera tres pres) ou au volant d'un avion, on le range
    f.groupe.visible = !c.camTresPres;
  }
}
