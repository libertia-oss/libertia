// Le systeme du telephone : ecran d'accueil a pages (glisser), dock, barre d'etat, volet de notifications, ecran de
// verrouillage, applis qui s'ouvrent dans l'ecran (bouton retour, geste depuis le bord gauche, geste vers le haut pour
// revenir a l'accueil), batterie et fond d'ecran.
//  - au doigt : glisser entre les pages, bord gauche = retour, bas = accueil, haut = notifications ;
//  - a la souris : les memes gestes se font en faisant glisser, la molette change de page ;
//  - au clavier : fleches pour choisir une appli, Entree pour l'ouvrir, Echap = retour (puis ferme), Accueil = accueil,
//    PageHaut / PageBas = page, N = notifications.
//  - les anciennes applis du jeu (qui s'ouvraient dans un panneau) s'ouvrent maintenant DANS l'ecran du telephone :
//    pendant qu'il est ouvert, ui.ouvrirPanneau / ui.fermerPanneau leur sont redirigees (voir heberger()).
import { h } from "./interface.js";
import { batterie, ecrireReglages, galerie, lireReglages, telActif } from "./tel-etat.js";
import { appsDuTelephone } from "./tel-apps.js";
import { nbDemandes } from "./relations.js";
import { nomLong } from "../lib/jeux/telephones.js";
import * as Vie from "../lib/jeux/vie.js";

export const FONDS = {
  aube: ["Aube", "linear-gradient(160deg, #1D4ED8 0%, #0B2545 55%, #050E1C 100%)"],
  lagune: ["Lagune", "linear-gradient(170deg, #22D3EE 0%, #0E7490 45%, #082F49 100%)"],
  coucher: ["Coucher de soleil", "linear-gradient(170deg, #F97316 0%, #BE185D 50%, #312E81 100%)"],
  savane: ["Savane", "linear-gradient(170deg, #FDE68A 0%, #D97706 45%, #78350F 100%)"],
  foret: ["Forêt", "linear-gradient(170deg, #86EFAC 0%, #15803D 50%, #052E16 100%)"],
  nuit: ["Nuit étoilée", "radial-gradient(2px 2px at 20% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 70% 20%, #fff, transparent), radial-gradient(2px 2px at 40% 70%, #fff, transparent), radial-gradient(1.5px 1.5px at 85% 60%, #fff, transparent), linear-gradient(180deg, #1E1B4B, #020617)"],
  corail: ["Corail", "linear-gradient(160deg, #FDA4AF 0%, #E11D48 55%, #4C0519 100%)"],
  graphite: ["Graphite", "linear-gradient(160deg, #475569 0%, #1E293B 55%, #020617 100%)"],
};
const CLE_FOND_PHOTO = "villa-tel-fond-photo";
const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Telephone {
  constructor(m, appDepart = null) {
    this.m = m;
    this.ui = m.ui;
    this.appDepart = appDepart;
    this.pile = [];                        // les vues ouvertes (applis et sous-vues) : { id, titre, el, corps, nettoyage, onFermer }
    this.page = 0;
    this.reglages = lireReglages();
    this.voletOuvert = false;
    this.verrouille = false;
    this.attente = 0;                      // une appli ancienne est en train de s'ouvrir : on ignore les fermerPanneau() de son lancement
    this.niveau = batterie.niveau(m);
    this.branche = batterie.branche(m);
    this.minutes = [];
  }

  // ------------------------------------------------------------ construction
  monter() {
    const { T, cap, couleur } = telActif(this.m);
    this.T = T; this.cap = cap;
    this.apps = appsDuTelephone(this.m);
    this.corps = h("div", { class: "telephone" });
    this.racine = h("div", { class: `coque-tel ${T.cadre}`, style: { "--coque": couleur, "--larg": `${Math.round(300 + (cap.pouces - 5.5) * 28)}px` }, title: nomLong(T) });
    this.fond = h("div", { class: "tel-fond" });
    this.elHeure = h("span", { class: "tel-heure" });
    this.elEtat = h("span", { class: "tel-etat" });
    this.barre = h("button", { class: "tel-barre", type: "button", "aria-label": "Notifications (N)", onclick: () => { if (!this.glisseBarre) this.basculerVolet(); } }, this.elHeure, this.elEtat);
    this.rail = h("div", { class: "tel-rail" });
    this.pages = h("div", { class: "tel-pages" }, this.rail);
    this.points = h("div", { class: "tel-points", "aria-hidden": "true" });
    this.dock = h("div", { class: "tel-dock" });
    this.accueil_ = h("div", { class: "tel-accueil" }, this.pages, this.points, this.dock);
    this.couche = h("div", { class: "tel-couche" });
    this.volet = h("div", { class: "tel-volet", "aria-hidden": "true" });
    this.verrou = h("div", { class: "tel-verrou", hidden: true });
    this.noir = h("div", { class: "tel-noir", hidden: true });
    this.bordGauche = h("div", { class: "tel-bord tel-bord-g" });
    this.pilule = h("button", { class: "tel-pilule", type: "button", "aria-label": "Retour à l’accueil (Début)", onclick: () => { if (!this.glissePilule) this.accueil(); } });
    this.ecran = h("div", { class: "ecran-tel" }, this.fond, this.accueil_, this.couche, this.barre, this.volet, this.verrou, this.noir, this.bordGauche, this.pilule);
    const nav = h("div", { class: "tel-nav" },
      h("button", { class: "b", type: "button", texte: "‹ Retour", "aria-label": "Retour (Échap)", onclick: () => this.retour() }),
      h("button", { class: "b", type: "button", texte: "● Accueil", "aria-label": "Accueil (Début)", onclick: () => this.accueil() }),
      h("button", { class: "b", type: "button", texte: "🔒", "aria-label": "Verrouiller l’écran", title: "Verrouiller", onclick: () => this.verrouiller() }),
      h("button", { class: "b", type: "button", texte: "✕", "aria-label": "Fermer le téléphone", title: "Ranger le téléphone", onclick: () => this.fermerTout() }));
    this.racine.append(this.ecran, nav);
    this.corps.append(this.racine);
    this.appliquerFond();
    this.appliquerLuminosite();
    this.appliquerMode();
    this.surTaille = () => this.appliquerMode();
    addEventListener("resize", this.surTaille);
    addEventListener("orientationchange", this.surTaille);
    this.gestes();
    this.racine.addEventListener("keydown", (e) => this.touche(e));
    this.tracer();
    // les redessins demandes par le jeu (argent, amis, etc.) : on redessine l'accueil, et l'appli ancienne se redessine toute seule
    this.ui.surJournal = () => { this.majBadges(); if (this.voletOuvert) this.dessinerVolet(); if (this.verrouille) this.dessinerVerrou(); };
    this.ui.surPrive = (avec, moi) => this.surMessage?.(avec, moi);
    this.poserHook();
    return this;
  }

  // le jeu appelle vieVille.redessiner quand l'argent ou la vie change ; certaines anciennes applis le remplacent (puis le vident en se fermant) : on le remet
  poserHook() {
    if (this.m.vieVille && !this.detruit) this.m.vieVille.redessiner = () => { this.majBadges(); this.majEtat(); const b = this.accueil_.querySelector(".wd-argent b"); if (b) b.textContent = Vie.francs(this.m.vieVille.vie?.argent || 0); this.surVie?.(); };
  }

  // On ouvre le telephone dans le panneau du jeu (touche Echap, pause du joystick...), puis on redirige les panneaux.
  ouvrir() {
    const ui = this.ui;
    const orig = { ouvrir: ui.ouvrirPanneau, fermer: ui.fermerPanneau };
    this.orig = orig;
    const p = orig.ouvrir.call(ui, "📱 Mon téléphone", this.corps, { cote: true, onFermer: () => this.detruire() });
    p.classList.add("panneau-tel");
    this.panneau = p;
    this.tracer();                              // maintenant qu'il est affiche, on connait la hauteur de l'ecran
    this.galerie = galerie;
    this.m.telephoneOs = this;                  // pour les bancs d'essai (outils/essai_telephone.mjs)
    ui.ouvrirPanneau = (titre, corps, opts = {}) => this.heberger(titre, corps, opts);
    ui.fermerPanneau = () => {
      if (this.attente > Date.now()) return;
      if (this.voletOuvert) return this.basculerVolet(false);
      if (this.pile.length) return this.retour();
      return orig.fermer.call(ui);
    };
    this.minuteurs = [setInterval(() => this.tic(), 1000), setInterval(() => this.majEtat(), 20000)];
    this.majEtat();
    if (this.niveau <= 0.5) this.eteindre();
    else if (this.reglages.verrou) this.verrouiller();
    if (this.appDepart) this.ouvrirApp(this.appDepart);
    else setTimeout(() => this.accueil_.querySelector(".app")?.focus({ preventScroll: true }), 40);
    return this;
  }

  detruire() {
    if (this.detruit) return;
    this.detruit = true;
    const ui = this.ui;
    if (this.m.telephoneOs === this) this.m.telephoneOs = null;
    delete ui.ouvrirPanneau;
    delete ui.fermerPanneau;
    ui.surJournal = null;
    ui.surPrive = null;
    this.minuteurs?.forEach(clearInterval);
    while (this.pile.length) this.depiler(true);
    batterie.fixer(this.m, this.niveau, this.branche);
    if (this.m.vieVille) this.m.vieVille.redessiner = null;
    this.observateur?.disconnect();
    removeEventListener("resize", this.surTaille);
    removeEventListener("orientationchange", this.surTaille);
    this.enFermeture?.();
  }

  fermerTout() {
    this.attente = 0;
    this.orig.fermer.call(this.ui);
  }

  // ------------------------------------------------------------ l'heure, la batterie, l'etat
  tic() {
    if (this.detruit) return;
    const { cap } = telActif(this.m);
    const parSeconde = 100 / cap.autonomie / 60;
    if (this.branche) this.niveau = Math.min(100, this.niveau + cap.chargeBranche / 60);
    else if (!this.noir.hidden) { /* eteint : rien ne consomme */ } else this.niveau = Math.max(0, this.niveau - parSeconde * (this.reglages.econo ? 0.7 : 1) * (this.verrouille ? 0.3 : 1));
    if (this.niveau <= 0.5 && !this.branche && this.noir.hidden) { this.eteindre(); return; }
    if (!this.noir.hidden && this.niveau >= 8) this.rallumer();
    if (!this.noir.hidden) this.dessinerNoir();
    this.compteur = (this.compteur || 0) + 1;
    if (this.compteur % 10 === 0) batterie.fixer(this.m, this.niveau, this.branche);
    if (!this.alerte20 && this.niveau < 20 && !this.branche) { this.alerte20 = true; this.ui.toast("🪫 Batterie faible", "Branchez le chargeur (Réglages › Batterie) ou activez le mode économie."); }
    if (this.niveau > 25) this.alerte20 = false;
    this.majEtat();
  }

  majEtat() {
    if (!this.elHeure) return;
    const d = new Date();
    const hh = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
    this.heureTexte = hh;
    this.majWidget();
    this.elHeure.textContent = hh;
    const n = Math.round(this.niveau);
    const r = this.reglages;
    this.elEtat.replaceChildren(
      ...(r.silence ? [h("span", { texte: "🔕", title: "Silencieux" })] : []),
      ...(r.avion ? [h("span", { texte: "✈️", title: "Mode avion" })] : [h("span", { class: "tel-reseau", texte: this.cap.reseau })]),
      h("span", { class: `tel-bat${n < 20 ? " bas" : ""}${this.branche ? " charge" : ""}`, title: `${n} %` }, h("i", { style: { width: `${n}%` } }), h("b", { texte: `${this.branche ? "⚡" : ""}${n}` })));
    if (this.verrouille) this.dessinerVerrou(true);
  }

  eteindre() {
    this.noir.hidden = false;
    this.dessinerNoir(true);
  }

  rallumer() {
    this.noir.hidden = true;
    this.noir.replaceChildren();
  }

  dessinerNoir(neuf = false) {
    if (neuf) this.noir.replaceChildren();
    if (!this.noir.firstChild) {
      this.noirTexte = h("p", { class: "noir-texte" });
      this.noirBouton = h("button", { class: "b b-plein", type: "button", onclick: () => { this.branche = !this.branche; batterie.fixer(this.m, this.niveau, this.branche); this.dessinerNoir(); } });
      this.noir.append(h("div", { class: "noir-batterie", texte: "🪫" }), this.noirTexte, this.noirBouton);
    }
    this.noirTexte.textContent = this.branche ? `⚡ Charge en cours : ${Math.round(this.niveau)} % (le téléphone se rallume à 8 %).` : "Batterie vide. Branchez le chargeur pour rallumer le téléphone.";
    this.noirBouton.textContent = this.branche ? "Débrancher" : "🔌 Brancher le chargeur";
  }

  // ------------------------------------------------------------ fond d'ecran et luminosite
  appliquerFond() {
    let fond = (FONDS[this.reglages.fond] || FONDS.aube)[1];
    if (this.reglages.fond === "photo") { try { const p = localStorage.getItem(CLE_FOND_PHOTO); if (p) fond = `center / cover url(${p})`; } catch { /* stockage bloque */ } }
    this.fond.style.background = fond;
  }

  appliquerLuminosite() {
    this.ecran.style.setProperty("--lum", String(Math.max(0.35, this.reglages.lum / 100)));
  }

  changerReglage(patch) {
    this.reglages = ecrireReglages(patch);
    this.appliquerFond();
    this.appliquerLuminosite();
    this.majEtat();
  }

  definirFondPhoto(url) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 540; c.height = 960;
      const g = c.getContext("2d");
      const k = Math.max(540 / img.width, 960 / img.height);
      g.drawImage(img, (540 - img.width * k) / 2, (960 - img.height * k) / 2, img.width * k, img.height * k);
      try { localStorage.setItem(CLE_FOND_PHOTO, c.toDataURL("image/jpeg", 0.7)); this.changerReglage({ fond: "photo" }); } catch { this.ui.toast("Fond d’écran trop lourd pour cet appareil."); }
    };
    img.onerror = () => this.ui.toast("Photo illisible : choisissez-en une autre.");
    img.src = url;
  }

  flashPhoto(el) {
    if (reduit()) return;
    el.classList.remove("pan");
    void el.offsetWidth;
    el.classList.add("pan");
  }

  partagerPhoto(photo) {
    import("./tel-messages.js").then((x) => x.choisirDestinataire(this, photo)).catch(() => this.ui.toast("Envoi impossible pour l’instant."));
  }

  // ------------------------------------------------------------ s'adapter a l'appareil
  // Le telephone du jeu prend la forme de l'appareil qui le montre :
  //  - portrait : un telephone (plein ecran, marges de l'encoche et de la barre du bas respectees) ;
  //  - mini : un tout petit ecran (ecran exterieur d'un telephone a clapet) : 3 colonnes ;
  //  - large : paysage, tablette, telephone deplie : DEUX volets, l'accueil a gauche et l'appli a droite ;
  //  - double : deux ecrans separes par une charniere (segments du navigateur) : l'accueil sur l'un, l'appli sur l'autre ;
  //  - clapet : un ecran plie en deux (segments verticaux) : l'appli en haut, les boutons sur la moitie du bas.
  modeEcran() {
    const seg = (q) => { try { return matchMedia(q).matches; } catch { return false; } };
    if (seg("(horizontal-viewport-segments: 2)")) return "double";
    if (seg("(vertical-viewport-segments: 2)")) return "clapet";
    if (!seg("(max-width: 719px), (hover: none)")) return "bureau";          // ordinateur : telephone flottant
    const w = innerWidth; const hh = innerHeight;
    if (w >= 640) return "large";
    if (w <= 340) return "mini";
    return "portrait";
  }

  appliquerMode() {
    const mode = this.modeEcran();
    if (mode === this.mode) return;
    this.mode = mode;
    this.deuxVolets = mode === "large" || mode === "double";
    this.racine.className = this.racine.className.replace(/\bmode-\S+/g, "").trim() + ` mode-${mode}`;
    if (this.deuxVolets) { this.accueil_.inert = false; this.accueil_.classList.remove("cache"); }
    else if (this.pile.length) { this.accueil_.inert = true; this.accueil_.classList.add("cache"); }
    requestAnimationFrame(() => this.tracer());
  }

  // ------------------------------------------------------------ l'ecran d'accueil
  tracer() {
    const dockApps = this.apps.filter((a) => a.dock);
    const autres = this.apps.filter((a) => !a.dock);
    this.dock.replaceChildren(...dockApps.map((a) => this.icone(a, true)));
    const colonnes = this.colonnes = Math.max(3, Math.min(6, Math.floor((this.pages.clientWidth || 300) / 74)));
    this.accueil_.style.setProperty("--cols", String(colonnes));
    const hauteur = this.pages.clientHeight || 360;
    const LIGNE = 84;                                             // hauteur d'une rangee d'icones (icone, nom, ecart)
    const rangees = Math.max(2, Math.min(7, Math.floor(hauteur / LIGNE)));
    const court = hauteur < 300;                                   // paysage : pas de place pour le widget de l'heure
    const rangeesPremiere = court ? rangees : Math.max(1, Math.floor((hauteur - 100) / LIGNE));      // la 1re page garde la place du widget de l'heure
    const pages = [];
    const widget = court ? null : this.widgetHeure();
    const premiere = colonnes * rangeesPremiere;
    pages.push(autres.slice(0, premiere));
    for (let i = premiere; i < autres.length; i += colonnes * rangees) pages.push(autres.slice(i, i + colonnes * rangees));
    this.nbPages = pages.length;
    this.page = Math.min(this.page, this.nbPages - 1);
    this.rail.replaceChildren(...pages.map((liste, i) => h("div", { class: "tel-page", role: "group", "aria-label": `Page ${i + 1} sur ${pages.length}` },
      ...(i === 0 && widget ? [widget] : []),
      h("div", { class: "apps" }, ...liste.map((a) => this.icone(a))))));
    this.points.replaceChildren(...pages.map((_, i) => h("i", { class: i === this.page ? "actif" : "" })));
    this.poserPage(false);
    if (!this.observateur && window.ResizeObserver) {
      this.observateur = new ResizeObserver(() => { const hh = this.pages.clientHeight; if (hh && Math.abs(hh - (this.hauteurVue || 0)) > 20) { this.hauteurVue = hh; this.tracer(); } });
      this.observateur.observe(this.pages);
    }
    this.hauteurVue = this.pages.clientHeight || hauteur;
  }

  widgetHeure() {
    this.elWidgetH = h("b", { class: "wd-heure", texte: "" });
    this.elWidgetD = h("small", { texte: "" });
    this.majWidget();
    const v = this.m.vieVille?.vie;
    return h("div", { class: "tel-widget", role: "group", "aria-label": "Heure et résumé" }, h("div", {}, this.elWidgetH, this.elWidgetD), v ? h("div", { class: "wd-argent" }, h("small", { texte: "Mon compte" }), h("b", { texte: Vie.francs(v.argent) })) : "");
  }

  majWidget() {
    if (!this.elWidgetH) return;
    const x = new Date();
    this.elWidgetH.textContent = `${String(x.getUTCHours()).padStart(2, "0")}:${String(x.getUTCMinutes()).padStart(2, "0")}`;
    this.elWidgetD.textContent = x.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  }

  icone(a, dock = false) {
    const n = this.badge(a);
    return h("button", { class: `app${dock ? " dock-app" : ""}`, type: "button", "data-app": a.id, "aria-label": `${a.nom}${n ? ` (${n} nouveau${n > 1 ? "x" : ""})` : ""}`, onclick: () => { if (!this.glisse) this.ouvrirApp(a.id); } },
      h("span", { class: "icone", style: { "--c": a.couleur || "#334155" }, texte: a.icone }),
      n ? h("i", { class: "pastille", texte: String(n) }) : null,
      dock ? null : h("small", { texte: a.nom }));
  }

  badge(a) {
    const v = this.m.vieVille?.vie;
    let n = this.m.ui.journalNotifs.filter((x) => !x.lu && x.app === a.id).length;
    if (a.id === "messages") n = Math.max(n, [...this.m.ui.prives.values()].reduce((t, c) => t + (c.nonLus || 0), 0));
    if (a.id === "courrier") n = v?.nonLus || 0;
    if (a.id === "amis") n = nbDemandes(this.m) || 0;
    return n;
  }

  majBadges() {
    for (const b of this.accueil_.querySelectorAll(".app")) {
      const a = this.apps.find((x) => x.id === b.dataset.app);
      if (!a) continue;
      const n = this.badge(a);
      let p = b.querySelector(".pastille");
      if (n && !p) b.append((p = h("i", { class: "pastille" })));
      if (p) { if (n) p.textContent = String(n); else p.remove(); }
    }
  }

  poserPage(anime = true) {
    const w = this.pages.clientWidth;
    this.rail.style.transition = anime && !reduit() ? "transform 0.28s cubic-bezier(.2,.8,.2,1)" : "none";
    this.rail.style.transform = `translate3d(${-this.page * w}px,0,0)`;
    [...this.points.children].forEach((p, i) => p.classList.toggle("actif", i === this.page));
    [...this.rail.children].forEach((p, i) => { p.inert = i !== this.page; });
  }

  allerPage(i) {
    const avant = this.page;
    this.page = Math.max(0, Math.min(this.nbPages - 1, i));
    this.poserPage();
    // le focus suit : la page quittee devient inerte, le clavier doit rester dans le telephone
    if (this.page !== avant && !this.pile.length && this.racine.contains(document.activeElement)) setTimeout(() => this.rail.children[this.page]?.querySelector(".app")?.focus({ preventScroll: true }), 30);
  }

  // ------------------------------------------------------------ les applis
  ouvrirApp(id) {
    const a = this.apps.find((x) => x.id === id);
    if (!a) return;
    if (this.niveau <= 0.5) return;
    const corps = h("div", { class: "contenu-tel" });
    const vue = this.empiler(a.nom, corps, { id, icone: a.icone });
    if (a.legacy) {
      corps.append(h("p", { class: "note chargement-tel", texte: "Ouverture…" }));
      vue.legacy = true;
      this.attente = Date.now() + 3500;
      this.chargementLegacy = vue;
      Promise.resolve().then(() => a.legacy(this.m, this)).then(() => {
        setTimeout(() => { this.attente = 0; if (this.chargementLegacy === vue) { this.chargementLegacy = null; if (vue.legacy && this.pile.includes(vue)) { if (!vue.hebergee) this.depiler(); } } }, 700);
      }).catch((e) => { console.warn("appli", id, e); this.attente = 0; corps.replaceChildren(h("p", { class: "note", texte: "Cette appli n’est pas disponible pour l’instant." })); });
      return;
    }
    try { vue.nettoyage = a.ouvrir(this, corps, vue) || null; } catch (e) { console.warn("appli", id, e); corps.replaceChildren(h("p", { class: "note", texte: "Cette appli n’est pas disponible pour l’instant." })); }
  }

  accueilSansAnim() {
    while (this.pile.length) this.depiler(true);
  }

  // Un panneau ancien (ui.ouvrirPanneau) arrive pendant que le telephone est ouvert : il prend place dans l'ecran.
  heberger(titre, corps, opts = {}) {
    let vue = this.chargementLegacy;
    this.chargementLegacy = null;
    this.attente = 0;
    const enveloppe = h("div", { class: "panneau-corps tel-heberge" }, corps);
    const haut = this.pile.at(-1);
    // un panneau qui se redessine (meme titre, redemande) remplace le precedent au lieu de s'empiler
    if (!vue && haut?.hebergee && haut.titre === titre) {
      haut.onFermer = opts.onFermer;
      haut.corps.replaceChildren(enveloppe);
      return haut.el;
    }
    if (vue) {
      vue.hebergee = true;
      vue.titre = titre;
      vue.onFermer = opts.onFermer;
      vue.tete.querySelector("h2").textContent = titre;
      vue.corps.replaceChildren(enveloppe);
    } else {
      vue = this.empiler(titre, h("div", { class: "contenu-tel" }, enveloppe), { hebergee: true, onFermer: opts.onFermer });
    }
    for (const b of opts.boutons || []) vue.tete.append(b);
    return vue.el;
  }

  // Une sous-vue d'une appli (la grande photo de la galerie, une conversation...) : meme retour que les applis.
  pousserVue(titre, el, onRetour = null) {
    return this.empiler(titre, el, { sousVue: true, onFermer: onRetour });
  }

  retirerVue() { if (this.pile.at(-1)?.sousVue) this.depiler(true); }

  empiler(titre, contenu, extra = {}) {
    const sansAnim = performance.now() - (this.dernier || 0) < 60;
    this.dernier = performance.now();
    const tete = h("div", { class: "tel-tete" },
      h("button", { class: "tel-retour", type: "button", "aria-label": "Retour", texte: "‹", onclick: () => this.retour() }),
      h("h2", { texte: titre }));
    const corps = h("div", { class: "tel-corps" }, contenu);
    const el = h("section", { class: `tel-vue${sansAnim || reduit() ? "" : " entre"}`, "aria-label": titre }, tete, corps);
    const vue = { titre, el, tete, corps: contenu, ...extra };
    this.pile.push(vue);
    this.couche.append(el);
    if (!this.deuxVolets) { this.accueil_.inert = true; this.accueil_.classList.add("cache"); }
    setTimeout(() => (el.querySelector("input:not([type=hidden]), textarea, .tel-corps button, .tel-corps a") || tete.querySelector("button"))?.focus({ preventScroll: true }), 60);
    return vue;
  }

  depiler(sec = false) {
    const vue = this.pile.pop();
    if (!vue) return;
    try { vue.nettoyage?.(); } catch (e) { console.warn("fermeture appli", e); }
    try { vue.onFermer?.(); } catch (e) { console.warn("fermeture panneau", e); }
    this.surVie = null;
    this.poserHook();
    if (this.chargementLegacy === vue) this.chargementLegacy = null;
    const fin = () => vue.el.remove();
    if (sec || reduit()) fin();
    else { vue.el.classList.remove("entre"); vue.el.classList.add("sort"); setTimeout(fin, 170); }
    if (!this.pile.length) {
      this.accueil_.inert = false;
      this.accueil_.classList.remove("cache");
      this.majBadges();
      if (!sec) setTimeout(() => (this.accueil_.querySelector(`.app[data-app="${vue.id}"]`) || this.accueil_.querySelector(".app"))?.focus({ preventScroll: true }), 40);
    }
  }

  retour() {
    if (this.verrouille) return;
    if (this.voletOuvert) return this.basculerVolet(false);
    if (this.pile.length) this.depiler();
    else if (this.page > 0) this.allerPage(0);
    else this.fermerTout();
  }

  accueil() {
    if (this.verrouille) return;
    this.basculerVolet(false);
    if (this.pile.length) { while (this.pile.length) this.depiler(this.pile.length > 1); }
    this.allerPage(0);
  }

  // ------------------------------------------------------------ le volet de notifications
  basculerVolet(ouvrir = !this.voletOuvert) {
    this.voletOuvert = ouvrir;
    this.volet.setAttribute("aria-hidden", String(!ouvrir));
    this.volet.inert = !ouvrir;
    this.volet.style.transition = reduit() ? "none" : "transform 0.26s cubic-bezier(.2,.8,.2,1)";
    this.volet.style.transform = ouvrir ? "translateY(0)" : "translateY(-102%)";
    if (ouvrir) { this.dessinerVolet(); setTimeout(() => this.volet.querySelector("button")?.focus({ preventScroll: true }), 60); }
    else this.barre.focus({ preventScroll: true });
  }

  dessinerVolet() {
    const r = this.reglages;
    const j = this.m.ui.journalNotifs;
    const tuile = (txt, etiquette, actif, cle) => h("button", { class: `tuile${actif ? " actif" : ""}`, type: "button", "aria-pressed": String(Boolean(actif)), onclick: () => { this.changerReglage({ [cle]: !r[cle] }); this.dessinerVolet(); } }, h("span", { texte: txt }), h("small", { texte: etiquette }));
    const lum = h("input", { type: "range", min: "35", max: "100", value: String(r.lum), "aria-label": "Luminosité", oninput: (e) => { this.reglages = { ...this.reglages, lum: Number(e.target.value) }; this.appliquerLuminosite(); }, onchange: (e) => this.changerReglage({ lum: Number(e.target.value) }) });
    this.volet.replaceChildren(
      h("div", { class: "volet-tuiles" }, tuile("🔕", "Silence", r.silence, "silence"), tuile("📳", "Vibreur", r.vibreur, "vibreur"), tuile("✈️", "Avion", r.avion, "avion"), tuile("🔋", "Économie", r.econo, "econo")),
      h("label", { class: "volet-lum" }, h("span", { texte: "☀️" }), lum),
      h("div", { class: "volet-tete" }, h("b", { texte: j.length ? "Notifications" : "Aucune notification" }),
        j.length ? h("button", { class: "b", type: "button", texte: "Tout effacer", onclick: () => { j.length = 0; this.m.ui.majBadgeTel(); this.majBadges(); this.dessinerVolet(); } }) : ""),
      h("ul", { class: "volet-liste" }, ...j.slice(0, 20).map((n) => {
        const a = this.apps.find((x) => x.id === n.app);
        return h("li", {}, h("button", { class: `notif-tel${n.lu ? " lu" : ""}`, type: "button", onclick: () => { n.lu = true; this.m.ui.majBadgeTel(); this.basculerVolet(false); if (n.faire) { try { n.faire(); } catch { /* action expiree */ } } else if (a) this.ouvrirApp(a.id); } },
          h("span", { class: "icone-mini", style: { "--c": a?.couleur || "#334155" }, texte: a?.icone || "🔔" }),
          h("span", { class: "notif-corps" }, h("b", { texte: n.titre }), h("small", { texte: n.texte || "" })),
          h("small", { class: "notif-quand", texte: this.depuis(n.t) })));
      })),
      this.poignee());
    for (const n of j) n.lu = true;
    this.m.ui.majBadgeTel();
    this.majBadges();
  }

  poignee() {
    const p = h("button", { class: "volet-poignee", type: "button", "aria-label": "Fermer les notifications", onclick: () => { if (!this.glissePoignee) this.basculerVolet(false); } }, h("i"));
    this.suivre(p, {
      axe: "y", tot: true,
      debut: () => { this.volet.style.transition = "none"; return this.ecran.clientHeight; },
      pendant: (dy) => { this.volet.style.transform = `translateY(${Math.min(0, dy)}px)`; },
      fin: (dy) => { this.basculerVolet(dy > -60); },
      marque: () => { this.glissePoignee = true; setTimeout(() => { this.glissePoignee = false; }, 80); },
    });
    return p;
  }

  depuis(t) {
    const s = Math.floor((Date.now() - t) / 1000);
    return s < 60 ? "à l’instant" : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h`;
  }

  // ------------------------------------------------------------ l'ecran de verrouillage
  verrouiller() {
    this.verrouille = true;
    this.basculerVolet(false);
    this.verrou.hidden = false;
    this.verrou.style.transition = "none";
    this.verrou.style.transform = "translateY(0)";
    this.dessinerVerrou();
    this.verrou.focus?.();
  }

  dessinerVerrou(seulHeure = false) {
    if (seulHeure && this.verrouHeure) { this.verrouHeure.textContent = this.heureTexte; return; }
    this.verrouHeure = h("b", { class: "verrou-heure", texte: this.heureTexte || "" });
    const notifs = this.m.ui.journalNotifs.slice(0, 3);
    this.verrou.replaceChildren(
      this.verrouHeure,
      h("small", { class: "verrou-date", texte: new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) }),
      h("div", { class: "verrou-notifs" }, ...notifs.map((n) => h("div", { class: "notif-tel lu" }, h("span", { class: "notif-corps" }, h("b", { texte: n.titre }), h("small", { texte: n.texte || "" }))))),
      h("button", { class: "b b-plein verrou-ouvrir", type: "button", texte: "⬆ Glisser vers le haut · Entrée", onclick: () => this.deverrouiller() }));
  }

  deverrouiller() {
    this.verrou.style.transition = reduit() ? "none" : "transform 0.24s ease";
    this.verrou.style.transform = "translateY(-105%)";
    setTimeout(() => { this.verrou.hidden = true; this.verrouille = false; this.accueil_.querySelector(".app")?.focus({ preventScroll: true }); }, reduit() ? 0 : 230);
  }

  // ------------------------------------------------------------ les gestes (doigt et souris)
  gestes() {
    // la molette change de page
    this.pages.addEventListener("wheel", (e) => {
      const maintenant = performance.now();
      if (maintenant - (this.molette || 0) < 350) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(d) < 12) return;
      this.molette = maintenant;
      this.allerPage(this.page + (d > 0 ? 1 : -1));
      e.preventDefault();
    }, { passive: false });

    // glisser entre les pages (le doigt ou la souris)
    this.suivre(this.pages, {
      axe: "x",
      debut: () => { this.rail.style.transition = "none"; return this.pages.clientWidth; },
      pendant: (dx, w) => {
        let d = dx;
        if ((this.page === 0 && dx > 0) || (this.page === this.nbPages - 1 && dx < 0)) d = dx * 0.35;
        this.rail.style.transform = `translate3d(${-this.page * w + d}px,0,0)`;
      },
      fin: (dx, vx, w) => {
        let p = this.page;
        if (dx < -w * 0.22 || vx < -0.5) p++;
        else if (dx > w * 0.22 || vx > 0.5) p--;
        this.allerPage(p);
      },
      marque: () => { this.glisse = true; setTimeout(() => { this.glisse = false; }, 60); },
    });

    // bord gauche : retour (la vue du dessus suit le doigt)
    this.suivre(this.bordGauche, {
      axe: "x", tot: true,
      debut: () => { const v = this.pile.at(-1); if (!v) return null; v.el.style.transition = "none"; this.pistage = v; return this.ecran.clientWidth; },
      pendant: (dx) => { if (this.pistage) this.pistage.el.style.transform = `translate3d(${Math.max(0, dx)}px,0,0)`; },
      fin: (dx, vx, w) => {
        const v = this.pistage;
        this.pistage = null;
        if (!v) return;
        if (dx > w * 0.3 || vx > 0.6) { v.el.style.transform = ""; v.el.style.transition = ""; this.retour(); }
        else { v.el.style.transition = "transform 0.2s ease"; v.el.style.transform = ""; }
      },
    });

    // la barre du haut : tirer vers le bas ouvre les notifications
    this.suivre(this.barre, {
      axe: "y", tot: true,
      debut: () => { this.volet.style.transition = "none"; return this.ecran.clientHeight; },
      pendant: (dy, hh) => { this.volet.style.transform = `translateY(${Math.min(0, -hh + Math.max(0, dy) + 0)}px)`; },
      fin: (dy) => { this.basculerVolet(dy > 60); },
      marque: () => { this.glisseBarre = true; setTimeout(() => { this.glisseBarre = false; }, 80); },
    });

    // le verrou : tirer vers le haut le leve
    this.suivre(this.verrou, {
      axe: "y",
      debut: () => { this.verrou.style.transition = "none"; return this.ecran.clientHeight; },
      pendant: (dy) => { this.verrou.style.transform = `translateY(${Math.min(0, dy)}px)`; },
      fin: (dy, vy) => { if (dy < -80 || vy < -0.5) this.deverrouiller(); else { this.verrou.style.transition = "transform 0.2s ease"; this.verrou.style.transform = "translateY(0)"; } },
    });

    // la pilule du bas : tirer vers le haut = accueil
    this.suivre(this.pilule, {
      axe: "y", tot: true,
      debut: () => 1,
      pendant: () => {},
      fin: (dy, vy) => { if (dy < -40 || vy < -0.5) this.accueil(); },
      marque: () => { this.glissePilule = true; setTimeout(() => { this.glissePilule = false; }, 80); },
    });
  }

  // Un petit suiveur de gestes (pointeur : doigt, souris, stylet). debut() rend la taille de reference (ou null pour refuser).
  suivre(el, { axe, debut, pendant, fin, marque, tot = false }) {
    el.classList.add(`geste-${axe}`);
    if (tot || axe === "y") el.style.touchAction = "none";
    let etat = null;
    el.addEventListener("pointerdown", (e) => {
      if (e.button > 0 || this.verrouille && el !== this.verrou) return;
      if (tot) { try { el.setPointerCapture(e.pointerId); } catch { /* deja capture */ } }       // un bord etroit : le doigt en sort tout de suite
      etat = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), pris: false, ref: null, vx: 0, vy: 0, dx: 0, dy: 0 };
    });
    el.addEventListener("pointermove", (e) => {
      if (!etat || e.pointerId !== etat.id) return;
      const dx = e.clientX - etat.x;
      const dy = e.clientY - etat.y;
      const dt = Math.max(1, performance.now() - etat.t);
      if (!etat.pris) {
        const principal = axe === "x" ? Math.abs(dx) : Math.abs(dy);
        const autre = axe === "x" ? Math.abs(dy) : Math.abs(dx);
        if (principal < 8) return;
        if (autre > principal * 1.2) { etat = null; return; }
        etat.ref = debut();
        if (etat.ref === null) { etat = null; return; }
        etat.pris = true;
        marque?.();
        try { el.setPointerCapture(e.pointerId); } catch { /* deja capture */ }
      }
      const d = axe === "x" ? dx : dy;
      etat.v = d / dt;
      etat.d = d;
      pendant(d, etat.ref);
      e.preventDefault();
    });
    const lacher = (e) => {
      if (!etat || e.pointerId !== etat.id) return;
      const s = etat;
      etat = null;
      if (s.pris) { marque?.(); fin(s.d || 0, s.v || 0, s.ref); }
    };
    el.addEventListener("pointerup", lacher);
    el.addEventListener("pointercancel", lacher);
  }

  // ------------------------------------------------------------ le clavier
  touche(e) {
    const cible = e.target;
    const saisie = /INPUT|TEXTAREA|SELECT/.test(cible.tagName);
    if (e.key === "Home" && !saisie) { e.preventDefault(); this.accueil(); return; }
    if (this.verrouille) { if (e.key === "Enter" || e.key === " " || e.key === "ArrowUp") { e.preventDefault(); this.deverrouiller(); } return; }
    if ((e.key === "n" || e.key === "N") && !saisie) { e.preventDefault(); this.basculerVolet(); return; }
    if (e.key === "Backspace" && !saisie && this.pile.length) { e.preventDefault(); this.retour(); return; }
    if (this.pile.length || this.voletOuvert) return;
    if (e.key === "PageDown") { e.preventDefault(); this.allerPage(this.page + 1); return; }
    if (e.key === "PageUp") { e.preventDefault(); this.allerPage(this.page - 1); return; }
    const fleche = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!fleche) return;
    const tous = [...this.accueil_.querySelectorAll(".app")].filter((b) => !b.closest("[inert]") || b.classList.contains("dock-app"));
    const i = tous.indexOf(cible.closest(".app"));
    if (i < 0) { tous[0]?.focus(); e.preventDefault(); return; }
    const cols = this.colonnes || this.cap.colonnes;
    let j = i + fleche[0] + fleche[1] * cols;
    if (j < 0 || j >= tous.length) { if (fleche[0] > 0) this.allerPage(this.page + 1); else if (fleche[0] < 0) this.allerPage(this.page - 1); e.preventDefault(); setTimeout(() => this.accueil_.querySelector(".tel-page:not([inert]) .app")?.focus(), 300); return; }
    e.preventDefault();
    tous[j].focus();
  }
}

export function ouvrirSysteme(m, app = null) {
  return new Telephone(m, app).monter().ouvrir();
}
