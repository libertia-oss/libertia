// L'interface par-dessus la 3D : la porte d'entree (chargement, villa pleine, pause, banni), la
// discussion (generale et privee), les gestes et grimaces, la carte, le menu « Aller a », les bannieres
// d'annonce, la fiche d'un joueur proche (message prive, calin, check...), et les panneaux.
import { Reels } from "./sons-reels.js";
import { installerAffichage, estDanger, niveauAffichage } from "./affichage.js";

import { convertirTexte, francs } from "../lib/jeux/vie.js";

// Tout debit de cette valeur (en F du jeu) ou plus demande une confirmation (P1 de docs/PLAN_3.md)
export const SEUIL_CONFIRMATION = 10000;

// Les noms des joueurs finissent par un point (« Awa K. ») et beaucoup de phrases en ajoutent un autre : « Awa K.. » devient « Awa K. »
// (une initiale suivie de deux points, jamais trois : les points de suspension restent)
const net = (t) => (t.includes("..") ? t.replace(/(^|[\s(«])(\p{Lu})\.\.(?!\.)/gu, "$1$2.") : t);

export function h(tag, props = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "style" && typeof v === "object") for (const [p, val] of Object.entries(v)) e.style.setProperty(p, val);
    else if (k === "style" && typeof v === "string") e.style.cssText = v;      // (setAttribute("style") est bloque par la CSP de la page, cssText ne l'est pas)
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "texte") e.textContent = net(convertirTexte(String(v)));
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of enfants.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : net(convertirTexte(String(c))));
  return e;
}

export const $ = (s) => document.querySelector(s);

const DANSES = [["Groove", 10], ["Robot", 11], ["Coupé-décalé", 12], ["Bras en l'air", 13], ["Toupie", 14], ["Disco", 15]];
const GRIMACES = [
  ["😜", "grimace-langue"], ["😮", "grimace-surpris"], ["😡", "grimace-colere"], ["😢", "grimace-triste"], ["😂", "grimace-rire"], ["😱", "grimace-peur"],
  ["🤢", "grimace-degout"], ["😉", "grimace-clin"], ["😘", "grimace-bisou"], ["😎", "grimace-fier"], ["😴", "grimace-fatigue"], ["😍", "grimace-amour"],
];

// Telephone ou tablette : l'interface se range (voir villa.css, meme condition).
const telephone = () => matchMedia("(hover: none), (max-width: 720px)").matches;

export class Interface {
  constructor() {
    this.hud = null;
    this.panneauOuvert = null;
    this.journalNotifs = [];               // le journal du telephone : { app, titre, texte, t, lu, faire } (voir tel-os.js)
    this.onglet = "general";
    this.prives = new Map();   // id -> { nom, couleur, messages: [], nonLus }
    this.conversation = null;  // id de la conversation privee ouverte
  }

  // ---------- la porte (chargement, et ecrans qui bloquent l'entree) ----------
  porte({ titre, texte, progres, actions } = {}) {
    let p = $("#porte");
    if (!p) {
      p = h("div", { id: "porte", class: "porte" },
        h("div", { class: "porte-carte" },
          h("p", { class: "porte-logo", texte: "LIBERTIA" }),
          h("h1", { id: "porte-titre" }), h("p", { id: "porte-texte" }),
          h("div", { class: "jauge" }, h("div", { id: "porte-jauge" })),
          h("div", { id: "porte-actions", hidden: true })));
      document.body.append(p);
    }
    if (titre !== undefined) $("#porte-titre").textContent = titre;
    if (texte !== undefined) $("#porte-texte").textContent = texte;
    if (progres !== undefined) $("#porte-jauge").style.width = `${Math.round(progres * 100)}%`;
    if (actions) { clearInterval(this.minuteurAstuce); this.minuteurAstuce = null; p.querySelector("#porte-astuce")?.setAttribute("data-fini", "1"); } else this.astucesPorte(p);
    const zone = $("#porte-actions");
    if (actions) {
      zone.hidden = false;
      zone.className = "porte-actions";
      zone.replaceChildren(...actions.map((a) => (a.href
        ? h("a", { class: `b ${a.plein ? "b-plein" : ""}`, href: a.href, texte: a.texte })
        : h("button", { class: `b ${a.plein ? "b-plein" : ""}`, type: "button", onclick: a.onclick, texte: a.texte }))));
      zone.querySelector("a, button")?.focus();
    } else if (actions === null) {
      zone.hidden = true;
      zone.replaceChildren();
    }
  }

  // Une astuce a la fois pendant le chargement (une toute petite minuterie, arretee a l'ouverture de la porte).
  // Elle n'apparait que pendant le chargement : pas sur les ecrans d'erreur (connexion, WebGL...).
  astucesPorte(p) {
    const el = p.querySelector("#porte-astuce");
    if (!el || this.minuteurAstuce || el.dataset.fini) return;
    const tel = matchMedia("(hover: none)").matches || innerWidth < 720;
    import("./astuces.js").then(({ astucesPour }) => {
      const liste = astucesPour(tel);
      let i = Math.floor(Math.random() * liste.length);
      const afficher = () => { el.textContent = liste[i % liste.length]; el.classList.remove("change"); void el.offsetWidth; el.classList.add("change"); i++; };
      if (el.dataset.fini) return;
      afficher();
      this.minuteurAstuce = setInterval(afficher, 4200);
    }).catch(() => { /* sans astuces, le chargement marche pareil */ });
  }

  // Fin du chargement : le bouton Jouer. Rend une promesse resolue au clic (ou a Entree) ; un navigateur pilote par
  // un robot (essais, captures) entre tout de suite. Le clic donne aussi le geste que les navigateurs demandent pour le son.
  attendreJouer() {
    const p = $("#porte");
    clearInterval(this.minuteurAstuce);
    this.minuteurAstuce = null;
    if (!p || (navigator.webdriver && !location.search.includes("jouer"))) return Promise.resolve();
    p.querySelector("#porte-astuce")?.setAttribute("data-fini", "1");
    p.classList.add("pret");
    $("#porte-titre").textContent = "Votre ville est prête";
    $("#porte-texte").textContent = "";
    return new Promise((resolve) => {
      const jouer = h("button", { class: "b b-plein porte-jouer", type: "button", texte: "Jouer" });
      const entrer = () => { removeEventListener("keydown", cle); resolve(); };
      const cle = (e) => { if (e.key === "Enter") { e.preventDefault(); entrer(); } };
      jouer.addEventListener("click", entrer);
      addEventListener("keydown", cle);
      const zone = $("#porte-actions");
      zone.hidden = false;
      zone.className = "porte-actions";
      zone.replaceChildren(jouer);
      jouer.focus({ preventScroll: true });
    });
  }

  fermerPorte() {
    clearInterval(this.minuteurAstuce);
    this.minuteurAstuce = null;
    const p = $("#porte");
    if (!p) return;
    p.classList.add("partie");
    setTimeout(() => p.remove(), 700);
  }

  // Un ecran qui recouvre la villa (pause, villa pleine, banni) sans la detruire.
  voile(options) {
    this.retirerVoile();
    const { titre, texte, actions = [], compteur = 0 } = options;
    const elTexte = h("p", { texte });
    this.elVoile = h("div", { class: "voile", role: "alertdialog", "aria-label": titre },
      h("div", { class: "porte-carte" },
        h("div", { class: "porte-marque", texte: "LIBERTIA" }),
        h("h1", { texte: titre }), elTexte,
        h("div", { class: "porte-actions" }, ...actions.map((a) => (a.href
          ? h("a", { class: `b ${a.plein ? "b-plein" : ""}`, href: a.href, texte: a.texte })
          : h("button", { class: `b ${a.plein ? "b-plein" : ""}`, type: "button", onclick: a.onclick, texte: a.texte }))))));
    document.body.append(this.elVoile);
    if (compteur) {
      const fin = Date.now() + compteur;
      const maj = () => {
        const s = Math.max(0, Math.round((fin - Date.now()) / 1000));
        elTexte.textContent = `${texte} Nouvel essai dans ${s} s.`;
        if (s > 0 && this.elVoile) this.minuteurVoile = setTimeout(maj, 1000);
      };
      maj();
    }
  }

  retirerVoile() {
    clearTimeout(this.minuteurVoile);
    this.elVoile?.remove();
    this.elVoile = null;
  }

  // ---------- le tableau de bord ----------
  construire(r) {
    this.rappels = r;
    // discussion : deux onglets
    this.elFil = h("ul", { class: "fil", "aria-live": "polite", "aria-label": "Discussion générale" });
    this.elPrive = h("div", { class: "prive", hidden: true });
    // la discussion d'un espace ferme (salon VIP, pavillon du Fondateur, espace Baddies) : l'onglet n'apparait que dedans
    this.elFilE = h("ul", { class: "fil fil-espace", hidden: true, "aria-live": "polite", "aria-label": "Discussion de l’espace" });
    this.nonLusEspace = 0;
    this.espaceActuel = null;
    // « Ici » : tous ceux qui sont a moins de 40 m (sans s'approcher) ; « Clan » : son clan (L1, L2, M1...)
    this.elFilI = h("ul", { class: "fil fil-ici", hidden: true, "aria-live": "polite", "aria-label": "Discussion ici" });
    this.elFilC = h("ul", { class: "fil fil-clan", hidden: true, "aria-live": "polite", "aria-label": "Discussion de mon clan" });
    this.nonLusIci = 0;
    this.nonLusClan = 0;
    // comme WhatsApp : chaque onglet compte ses messages non lus (le prive en rouge)
    this.nonLusGeneral = 0;
    this.elOngletG = h("button", { class: "onglet actif", type: "button", onclick: () => this.ouvrirOnglet("general") }, "Général", h("b", { class: "pastille douce", hidden: true }));
    this.elOngletP = h("button", { class: "onglet", type: "button", onclick: () => this.ouvrirOnglet("prive") }, "Privé", h("b", { class: "pastille", hidden: true }));
    this.elOngletE = h("button", { class: "onglet onglet-espace", type: "button", hidden: true, onclick: () => this.ouvrirOnglet("espace") }, h("span", { texte: "🔒 Espace" }), h("b", { class: "pastille douce", hidden: true }));
    this.elOngletI = h("button", { class: "onglet", type: "button", title: "Ceux qui sont autour de vous (40 m)", onclick: () => this.ouvrirOnglet("ici") }, "📍 Ici", h("b", { class: "pastille douce", hidden: true }));
    this.elOngletC = h("button", { class: "onglet", type: "button", title: "Votre clan", onclick: () => this.ouvrirOnglet("clan") }, "🛡️ Clan", h("b", { class: "pastille douce", hidden: true }));
    this.champ = h("input", { type: "text", maxlength: "200", placeholder: "Dire quelque chose à tout le monde…", "aria-label": "Message", enterkeyhint: "send", autocomplete: "off" });
    const formulaire = h("form", { class: "parler" }, this.champ, h("button", { class: "b b-plein", type: "submit", texte: "Envoyer" }));
    formulaire.addEventListener("submit", (e) => {
      e.preventDefault();
      const t = this.champ.value.trim();
      if (t) {
        if (this.onglet === "prive" && this.conversation) r.parlerPrive(this.conversation, t);
        else if (this.onglet === "espace" && this.espaceActuel) r.parlerEspace(t);
        else if (this.onglet === "ici") r.parlerGroupe?.("ici", t);
        else if (this.onglet === "clan") r.parlerGroupe?.("clan", t);
        else r.parler(t);
      }
      this.champ.value = "";
      this.champ.blur();
    });
    addEventListener("keydown", (e) => {
      if (e.key === "Enter" && document.activeElement === document.body && !this.panneauOuvert) { e.preventDefault(); this.champ.focus(); }
      if (e.key === "Escape") { if (this.panneauOuvert) this.fermerPanneau(); else if (this.menuOuvert) this.fermerMenu(); else this.champ.blur(); }
    });
    const bouton = (texte, titre, action, classe = "b b-rond") => h("button", { class: classe, type: "button", title: titre, "aria-label": titre, onclick: action, texte });
    this.elPiece = h("span", { class: "piece" }, h("i"), "Dehors");
    this.elPresents = h("button", { class: "b", type: "button", onclick: () => r.presents(), title: "Qui est ici ?" }, "👥 ", h("span", { texte: "1" }));
    this.elEtat = h("span", { class: "etat-ligne", hidden: true });
    this.carte = h("div", { class: "carte", hidden: true });
    this.elAction = h("button", { class: "b b-plein action", type: "button", hidden: true });
    this.elAction.addEventListener("click", () => this.actionCourante?.());
    // le joystick : une zone (le quart bas-gauche de l'ecran) ou la base se pose sous le pouce
    this.joyBase = h("div", { class: "joy-base" }, h("span"));
    this.joystick = h("div", { class: "joystick", "aria-hidden": "true" }, this.joyBase);
    // sauter des que le doigt touche (un « click » arrive plus tard, au lever du doigt)
    this.elSaut = h("button", { class: "b b-rond saut", type: "button", "aria-label": "Sauter", texte: "⤒", onclick: (e) => { if (e.detail === 0) r.sauter(); } });
    this.elSaut.addEventListener("pointerdown", (e) => { e.preventDefault(); r.sauter(); });
    this.elProche = h("div", { class: "proche", hidden: true });
    this.elBanniere = h("div", { class: "banniere", hidden: true, role: "status" });
    this.elMusique = bouton("♫", "Musique d’ambiance", () => r.musique(), "b b-rond pc-seul");
    this.elAdmin = r.estAdmin ? h("button", { class: "b b-or pc-seul", type: "button", onclick: () => r.admin(), texte: "👑 Pouvoirs" }) : null;
    // Sur telephone, l'ecran est petit : un seul rang en haut (le reste passe dans ☰), la discussion se range
    // derriere 💬 et les gestes derriere 😊. Partout, la discussion se ferme ; fermee, on ne voit que le nombre
    // de messages non lus (rouge s'il y a du prive), comme WhatsApp : on l'ouvre pour lire et repondre, ou pas.
    this.elChatTel = h("button", { class: "b b-rond", type: "button", title: "Discussion", "aria-label": "Discussion", onclick: () => this.basculerChat() },
      "💬", h("b", { class: "pastille", hidden: true }));
    this.elChatPc = h("button", { class: "b ouvrir-chat pc-seul", type: "button", onclick: () => this.basculerChat(true) },
      "💬 Discussion", h("b", { class: "pastille", hidden: true }));
    // l'espace jeux : les appels a jouer attendent la (un compteur dit combien ; rouge : une invitation pour moi)
    this.elJeux = h("button", { class: "b jeux-bouton", type: "button", title: "Espace jeux : appeler des joueurs, accepter une partie", "aria-label": "Espace jeux", onclick: () => r.jeux() },
      "🎮", h("span", { class: "mot-jeux", texte: " Jeux" }), h("b", { class: "pastille douce", hidden: true }));
    this.hud = h("div", { class: "hud" },
      h("div", { class: "hud-haut" },
        h("div", { class: "marque" }, h("a", { href: "/", title: "Accueil de Libertia" }, h("span", { texte: "Libertia" }), h("span", { class: "mot", texte: "" })), this.elPiece),
        h("div", { class: "outils" },
          this.elEtat,
          this.elAdmin,
          this.elJeux,
          this.elPresents,
          h("button", { class: "b pc-seul", type: "button", onclick: () => r.lieux(), texte: "Aller à…" }),
          h("button", { class: "b pc-seul", type: "button", onclick: () => r.avatar(), texte: "Mon avatar" }),
          this.elMusique,
          bouton("🗺", "Carte", () => this.basculerCarte(), "b b-rond pc-seul"),
          bouton("?", "Aide", () => r.aide(), "b b-rond pc-seul"),
          bouton("☰", "Menu", () => this.menuPrincipal(), "b b-rond tel-seul"))),
      this.carte,
      this.elBanniere,
      this.joystick,
      this.elSaut,
      this.elAction,
      this.elProche,
      h("div", { class: "tel-boutons" }, bouton("😊", "Gestes et émotions", () => this.menuGestes()), this.elChatTel),
      h("div", { class: "bas-gauche" },
        this.elChatPc,
        // (l'onglet « Clan » est retire : les Groupes du telephone le remplacent)
        h("div", { class: "onglets" }, this.elOngletG, this.elOngletI, this.elOngletE, this.elOngletP,
          bouton("✕", "Fermer la discussion", () => this.basculerChat(false), "b b-rond fermer-chat")),
        this.elFil, this.elFilI, this.elFilC, this.elFilE, this.elPrive,
        h("div", { class: "gestes" },
          bouton("👋", "Saluer", () => r.geste("salut")),
          bouton("👏", "Applaudir", () => r.geste("applaudit")),
          bouton("❤️", "Cœur", () => r.geste("coeur")),
          bouton("😜", "Grimaces", () => this.menuGrimaces()),
          bouton("💃", "Danser", () => this.menuDanses()),
          bouton("🧘", "S’asseoir ou se coucher par terre", () => this.menuPoses())),
        formulaire));
    document.body.append(this.hud);
    // ouverte d'office sur ordinateur (sauf si on l'a fermee la derniere fois), rangee sur telephone
    let fermee = telephone();
    if (!fermee) try { fermee = localStorage.getItem("villa-chat-ferme") === "1"; } catch { /* stockage indisponible */ }
    this.basculerChat(!fermee, false);
    installerAffichage(this);       // bouton œil + touche H : voir affichage.js
    this.suivreBarreHaute();
  }

  // La barre du haut passe sur 2 rangs selon la largeur (908 px : « Mon avatar », ♫, 🗺, ?, 👁 au 2e rang). Tout ce qui se pose DESSOUS (radar, ...)
  // lit --haut-bas (bas de la barre + 8 px, mesure) au lieu d'un chiffre fixe : rien ne recouvre un bouton, quelle que soit la largeur.
  suivreBarreHaute() {
    const barre = this.hud.querySelector(".hud-haut");
    const mesurer = () => { const b = barre.getBoundingClientRect().bottom; if (b > 0) this.hud.style.setProperty("--haut-bas", `${Math.ceil(b) + 8}px`); };
    mesurer();
    if (typeof ResizeObserver === "function") new ResizeObserver(mesurer).observe(barre);
    addEventListener("resize", mesurer);
  }

  // La colonne en haut a gauche, sous le logo : l'objectif et la pastille « Nouvelle ville » s'y EMPILENT (jamais l'un sur l'autre ni sur la barre).
  colonneGauche() {
    if (!this.elColonneGauche) { this.elColonneGauche = h("div", { class: "colonne-gauche" }); this.hud.append(this.elColonneGauche); }
    return this.elColonneGauche;
  }

  // ---------- petits menus (grimaces, danses, poses ; sur telephone : ☰ et 😊) ----------
  menu(titre, elements, classe = "") {
    this.fermerMenu();
    this.effacerBanniere();
    this.menuOuvert = h("div", { class: `menu-gestes ${classe}`, role: "menu", "aria-label": titre },
      h("b", { texte: titre }),
      h("div", { class: "grille" }, ...elements.map(([texte, action, titreBouton]) => h("button", {
        // on ferme AVANT d'agir : une entree peut ouvrir un autre menu (😊 -> Danser)
        class: "b", type: "button", texte, title: titreBouton || texte, onclick: () => { this.fermerMenu(); action(); },
      }))));
    this.hud.append(this.menuOuvert);
    setTimeout(() => addEventListener("pointerdown", this.fermerSiDehors = (e) => { if (!this.menuOuvert?.contains(e.target)) this.fermerMenu(); }), 0);
  }

  fermerMenu() {
    this.menuOuvert?.remove();
    this.menuOuvert = null;
    if (this.fermerSiDehors) removeEventListener("pointerdown", this.fermerSiDehors);
  }

  menuGrimaces() {
    this.menu("Grimaces", GRIMACES.map(([emoji, nom]) => [emoji, () => this.rappels.geste(nom), nom.replace("grimace-", "")]));
  }

  menuDanses() {
    this.menu("Danser", [...DANSES.map(([nom, code]) => [nom, () => this.rappels.poser(code)]), ["Arrêter", () => this.rappels.poser(0)]]);
  }

  menuPoses() {
    this.menu("Se poser", [["S’asseoir par terre", () => this.rappels.poser(2)], ["Se coucher", () => this.rappels.poser(17)], ["Faire du yoga", () => this.rappels.poser(9)], ["Se relever", () => this.rappels.poser(0)]]);
  }

  // telephone : les boutons du haut rassembles
  menuPrincipal() {
    const r = this.rappels;
    // le plein ecran cache les barres du navigateur (Android ; l'iPhone ne le permet pas : l'entree n'apparait pas)
    const pleinEcran = document.fullscreenEnabled
      ? [[document.fullscreenElement ? "🗗 Quitter le plein écran" : "⛶ Plein écran", () => {
        const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: "hide" });
        p?.catch?.(() => {});
      }]]
      : [];
    this.menu("Menu", [
      ["📍 Aller à…", () => r.lieux()], ["🌍 Pays et villes", () => r.villes()], ["🧍 Mon avatar", () => r.avatar()], ["🗺 Carte", () => this.basculerCarte()],
      ["♫ Musique", () => r.musique()], ...pleinEcran, ["📘 Tutoriel", () => r.tutoriel()], ["🎬 Revoir l’introduction", () => import("./intro.js").then((m) => this.toast(m.revoirIntro() ? "Introduction rejouée à votre prochaine arrivée." : "Impossible ici.", "")).catch(() => {})], ["❔ Aide", () => r.aide()], ["🏠 Accueil", () => { location.href = "/jouer/"; }], ...(r.estAdmin ? [["👑 Pouvoirs", () => r.admin()]] : []),
    ], "menu-haut");
  }

  // telephone : la rangee de gestes rangee derriere 😊
  menuGestes() {
    const r = this.rappels;
    this.menu("Gestes", [
      ["👋 Saluer", () => r.geste("salut")], ["👏 Applaudir", () => r.geste("applaudit")], ["❤️ Cœur", () => r.geste("coeur")],
      ["😜 Grimaces", () => this.menuGrimaces()], ["💃 Danser", () => this.menuDanses()], ["🧘 Se poser", () => this.menuPoses()],
    ]);
  }

  // La discussion s'ouvre et se ferme (sur telephone : un tiroir, qu'un toucher sur la scene referme).
  // Ouverte, l'onglet affiche est lu : son compteur retombe a zero.
  basculerChat(ouvrir = !this.chatOuvert, retenir = true) {
    this.chatOuvert = ouvrir;
    this.hud.classList.toggle("chat-ouvert", ouvrir);
    this.hud.classList.toggle("chat-ferme", !ouvrir);
    this.elChatTel.setAttribute("aria-expanded", String(ouvrir));
    if (retenir && !telephone()) try { localStorage.setItem("villa-chat-ferme", ouvrir ? "0" : "1"); } catch { /* stockage indisponible */ }
    if (this.fermerChatDehors) removeEventListener("pointerdown", this.fermerChatDehors);
    this.fermerChatDehors = null;
    if (ouvrir) {
      this.fermerMenu();
      if (this.onglet === "prive") this.dessinerPrive();
      else if (this.onglet === "espace") this.nonLusEspace = 0;
      else if (this.onglet === "ici") this.nonLusIci = 0;
      else if (this.onglet === "clan") this.nonLusClan = 0;
      else this.nonLusGeneral = 0;
      this.majPastille();
      this.elFil.scrollTop = this.elFil.scrollHeight;
      if (telephone()) setTimeout(() => addEventListener("pointerdown", this.fermerChatDehors = (e) => { if (e.target.tagName === "CANVAS") this.basculerChat(false); }), 0);
    } else {
      this.champ.blur();
    }
  }

  // ---------- la discussion ----------
  ouvrirOnglet(o) {
    this.onglet = o;
    this.elOngletG.classList.toggle("actif", o === "general");
    this.elOngletP.classList.toggle("actif", o === "prive");
    this.elOngletE.classList.toggle("actif", o === "espace");
    this.elOngletI.classList.toggle("actif", o === "ici");
    this.elOngletC.classList.toggle("actif", o === "clan");
    this.elFilI.hidden = o !== "ici";
    this.elFilC.hidden = o !== "clan";
    if (o === "ici" && this.chatOuvert) { this.nonLusIci = 0; this.majPastille(); this.elFilI.scrollTop = this.elFilI.scrollHeight; }
    if (o === "clan" && this.chatOuvert) { this.nonLusClan = 0; this.majPastille(); this.elFilC.scrollTop = this.elFilC.scrollHeight; }
    this.elFil.hidden = o !== "general";
    this.elFilE.hidden = o !== "espace";
    this.elPrive.hidden = o !== "prive";
    if (o === "general" && this.chatOuvert) { this.nonLusGeneral = 0; this.majPastille(); }
    if (o === "espace" && this.chatOuvert) { this.nonLusEspace = 0; this.majPastille(); this.elFilE.scrollTop = this.elFilE.scrollHeight; }
    this.champ.placeholder = o === "prive"
      ? (this.conversation ? `Message privé à ${this.prives.get(this.conversation)?.nom || "…"}` : "Choisissez une personne ci-dessus")
      : o === "espace" ? (this.espaceActuel?.lieu ? `À tous ceux qui sont ici · ${this.espaceActuel.nom}` : `Au groupe · ${this.espaceActuel?.nom || "espace"} (seuls ceux qui sont dedans lisent)`)
        : o === "ici" ? "À ceux qui sont autour de vous (40 m)…" : o === "clan" ? "À votre clan…" : "Dire quelque chose à tout le monde…";
    if (o === "prive") this.dessinerPrive();
  }

  // « moi » : mon propre message ; « ancien » : l'historique montre a l'arrivee (ni l'un ni l'autre n'est « non lu »)
  fil({ nom, texte, couleur, systeme, role, n, moi, ancien }) {
    const li = systeme ? h("li", { class: "systeme", texte }) : h("li", { style: { "--c": couleur || "#8FCBFF" }, class: role === "admin" ? "admin" : null }, h("b", { texte: role === "admin" ? `👑 ${nom}` : nom }), texte);
    if (n) li.dataset.n = n;
    if (!systeme && !moi && !ancien && !(this.chatOuvert && this.onglet === "general")) {
      this.nonLusGeneral++;
      this.majPastille();
    }
    // l'admin peut retirer un message de la discussion generale
    if (n && this.admin) li.append(h("button", { class: "effacer", type: "button", "aria-label": "Retirer ce message", title: "Retirer ce message", texte: "🗑", onclick: () => this.surEffacer?.(n) }));
    this.elFil.append(li);
    while (this.elFil.children.length > 40) this.elFil.firstChild.remove();
    this.elFil.scrollTop = this.elFil.scrollHeight;
  }

  // L'admin a retire un message (ou vide la discussion) : il disparait chez tout le monde.
  effacer(n, tout = false) {
    if (tout) { this.elFil.replaceChildren(); return; }
    this.elFil.querySelector(`li[data-n="${CSS.escape(n)}"]`)?.remove();
  }

  // On entre dans un espace ferme (ou on en sort) : son onglet de discussion apparait (et s'ouvre), ou disparait.
  espace(p) {
    const id = p?.id || null;
    if ((this.espaceActuel?.id || null) === id) return;
    this.espaceActuel = p ? { id, nom: p.nom.replace(/\s*💅$/, "") } : null;
    this.elFilE.replaceChildren();
    this.nonLusEspace = 0;
    this.elOngletE.hidden = !p;
    // un lieu de la ville : son canal public (tous ceux qui sont dans le lieu), distinct de la discussion generale ; il ne
    // prend pas la place de l'onglet ouvert (on traverse beaucoup de lieux) : l'onglet apparait, avec ses messages non lus
    const lieuVille = Boolean(p?.ville);
    if (this.espaceActuel) this.espaceActuel.lieu = lieuVille;
    this.elOngletE.classList.toggle("onglet-lieu", lieuVille);
    if (p) {
      this.elOngletE.firstChild.textContent = `${lieuVille ? "💬" : "🔒"} ${this.espaceActuel.nom}`;
      this.filEspace({ systeme: true, texte: lieuVille ? `Canal de ce lieu : ${this.espaceActuel.nom}. Tous ceux qui sont ici vous lisent (la discussion générale reste dans l’onglet « Général »).` : `Vous êtes dans : ${this.espaceActuel.nom}. Ici, vos messages ne sont lus que par ceux qui sont dans l’espace.` });
      if (!lieuVille && this.onglet !== "prive") this.ouvrirOnglet("espace");
    } else if (this.onglet === "espace") this.ouvrirOnglet("general");
    this.majPastille();
  }

  filEspace({ nom, texte, couleur, systeme, role, moi }) {
    const li = systeme ? h("li", { class: "systeme", texte }) : h("li", { style: { "--c": couleur || "#8FCBFF" }, class: role === "admin" ? "admin" : null }, h("b", { texte: role === "admin" ? `👑 ${nom}` : nom }), texte);
    if (!systeme && !moi && !(this.chatOuvert && this.onglet === "espace")) {
      this.nonLusEspace++;
      this.majPastille();
    }
    this.elFilE.append(li);
    while (this.elFilE.children.length > 40) this.elFilE.firstChild.remove();
    this.elFilE.scrollTop = this.elFilE.scrollHeight;
  }

  // Un message « ici » (autour de soi) ou « clan » (sa promo).
  filGroupe(portee, { nom, texte, couleur, role, moi }) {
    const ul = portee === "clan" ? this.elFilC : this.elFilI;
    const li = h("li", { style: { "--c": couleur || "#8FCBFF" }, class: role === "admin" ? "admin" : null }, h("b", { texte: role === "admin" ? `👑 ${nom}` : nom }), texte);
    ul.append(li);
    while (ul.children.length > 40) ul.firstChild.remove();
    ul.scrollTop = ul.scrollHeight;
    if (!moi && !(this.chatOuvert && this.onglet === portee)) {
      if (portee === "clan") this.nonLusClan++; else this.nonLusIci++;
      this.majPastille();
    }
  }

  // l'heure de Soléra (en ville) : 🕒 21:05 🌙
  heure(hh, jour) {
    if (!this.elHeure) { this.elHeure = h("span", { class: "heure-ville" }); this.elPiece.after(this.elHeure); }
    const m = Math.floor((hh % 1) * 60);
    this.elHeure.textContent = `${jour > 0.5 ? "☀️" : "🌙"} ${String(Math.floor(hh)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  villeActive(enVille) {
    if (this.elHeure) this.elHeure.hidden = !enVille;
    this.hud.classList.toggle("en-ville", enVille);
  }

  // Un message prive recu ou envoye : il rejoint la conversation avec cette personne.
  prive({ avec, nom, couleur, texte, moi, n, img }) {
    if (!this.prives.has(avec)) this.prives.set(avec, { nom, couleur, messages: [], nonLus: 0 });
    const c = this.prives.get(avec);
    c.nom = nom || c.nom;
    c.messages.push({ texte, moi, n, img, t: Date.now() });
    if (c.messages.length > 60) c.messages.shift();
    const sousLesYeux = this.chatOuvert && this.onglet === "prive" && this.conversation === avec;
    if (!moi && !sousLesYeux) {
      c.nonLus++;
      this.notifierPrive({ avec, nom: c.nom, couleur: c.couleur || couleur, texte });
    }
    if (!this.conversation) this.conversation = avec;
    this.majPastille();
    if (this.onglet === "prive") this.dessinerPrive();
    this.surPrive?.(avec, moi);
  }

  ouvrirConversation(id, nom, couleur) {
    if (!this.prives.has(id)) this.prives.set(id, { nom, couleur, messages: [], nonLus: 0 });
    this.retirerNotif();
    this.conversation = id;
    this.ouvrirOnglet("prive");
    this.basculerChat(true);
    this.champ.focus();
  }

  // Un message prive recu hors de vue : une vraie notification (qui reste, avec « Répondre »), un petit son
  // et une vibration. Avant, un toast de 3 s passait inapercu : des membres ne savaient pas qu'on leur ecrivait.
  notifierPrive({ avec, nom, couleur, texte }) {
    const court = texte.length > 90 ? `${texte.slice(0, 90)}…` : texte;
    this.notifier(h("b", {}, "✉️ Message privé de ", h("span", { style: { color: couleur || "#8FCBFF" }, texte: nom })), court, "Répondre", () => this.ouvrirConversation(avec, nom, couleur), "messages");
  }

  // Une notification qui reste 12 s : un titre, un texte, « Plus tard » et un bouton d'action.
  notifier(titre, texte, action, faire, app = "systeme") {
    this.journaliser(app, typeof titre === "string" ? titre : titre.textContent, texte, faire);
    this.retirerNotif();
    this.elNotif = h("div", { class: "notif", role: "alert" },
      h("div", { class: "notif-texte" }, typeof titre === "string" ? h("b", { texte: titre }) : titre, h("span", { texte })),
      h("div", { class: "notif-actions" },
        h("button", { class: "b", type: "button", texte: "Plus tard", onclick: () => this.retirerNotif() }),
        h("button", { class: "b b-plein", type: "button", texte: action, onclick: () => { this.retirerNotif(); faire(); } })));
    this.hud.append(this.elNotif);
    this.minuteurNotif = setTimeout(() => this.retirerNotif(), 12000);
    this.sonner();
    try { if (JSON.parse(localStorage.getItem("villa-tel-reglages") || "{}").vibreur !== false) navigator.vibrate?.([60, 50, 60]); } catch { /* pas de vibreur */ }
  }

  // Le journal du telephone (volet de notifications) : garde les 40 dernieres, avec un badge sur le bouton 📱.
  journaliser(app, titre, texte = "", faire = null) {
    this.journalNotifs.unshift({ app, titre, texte, t: Date.now(), lu: false, faire });
    if (this.journalNotifs.length > 40) this.journalNotifs.length = 40;
    this.majBadgeTel();
    this.surJournal?.();
  }

  majBadgeTel() {
    const n = this.journalNotifs.filter((x) => !x.lu).length;
    const p = this.hud.querySelector(".tel-bouton .pastille");
    if (!p) return;
    p.hidden = !n;
    p.textContent = n > 99 ? "99+" : String(n);
  }

  // le compteur de 🎮 : les appels a jouer qui attendent ma reponse (rouge si l'un m'est adresse)
  majJeux(n, cible) {
    const p = this.elJeux?.querySelector(".pastille");
    if (!p) return;
    p.hidden = !n;
    p.textContent = n > 99 ? "99+" : String(n);
    p.classList.toggle("douce", !cible);
  }

  retirerNotif() {
    clearTimeout(this.minuteurNotif);
    this.elNotif?.remove();
    this.elNotif = null;
  }

  // Deux notes douces (aucun fichier son a charger).
  sonner() {
    try {
      if (JSON.parse(localStorage.getItem("villa-tel-reglages") || "{}").silence) return;     // le telephone est en silencieux
      if (Reels.jouer("notification", { v: 0.6 })) return;                                    // le vrai son s'il existe, sinon les deux notes
      const Contexte = window.AudioContext || window.webkitAudioContext;
      if (!Contexte) return;
      this.audio = this.audio || new Contexte();
      const a = this.audio;
      if (a.state === "suspended") a.resume();
      const t = a.currentTime;
      for (const [f, d] of [[880, 0], [1320, 0.13]]) {
        const o = a.createOscillator();
        const g = a.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.1, t + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.28);
        o.connect(g).connect(a.destination);
        o.start(t + d);
        o.stop(t + d + 0.3);
      }
    } catch { /* pas de son : tant pis */ }
  }

  majPastille() {
    const np = [...this.prives.values()].reduce((a, c) => a + c.nonLus, 0);
    const ng = (this.nonLusGeneral || 0) + (this.nonLusEspace || 0) + (this.nonLusIci || 0) + (this.nonLusClan || 0);
    const mettre = (p, n, douce) => {
      if (!p) return;
      p.hidden = !n;
      p.textContent = n > 99 ? "99+" : String(n);
      p.classList.toggle("douce", douce);
    };
    mettre(this.elOngletP.querySelector(".pastille"), np, false);
    mettre(this.elOngletG.querySelector(".pastille"), this.nonLusGeneral || 0, true);
    mettre(this.elOngletE?.querySelector(".pastille"), this.nonLusEspace || 0, true);
    mettre(this.elOngletI?.querySelector(".pastille"), this.nonLusIci || 0, true);
    mettre(this.elOngletC?.querySelector(".pastille"), this.nonLusClan || 0, true);
    // le bouton 💬 : le total, en rouge des qu'un message prive attend
    for (const b of [this.elChatTel, this.elChatPc]) mettre(b?.querySelector(".pastille"), np + ng, !np);
  }

  dessinerPrive() {
    const conv = this.prives.get(this.conversation);
    if (conv) conv.nonLus = 0;
    this.majPastille();
    const choix = h("div", { class: "prive-choix" }, ...[...this.prives.entries()].map(([id, c]) => h("button", {
      class: `b ${id === this.conversation ? "b-plein" : ""}`, type: "button", onclick: () => { this.conversation = id; this.ouvrirOnglet("prive"); },
    }, c.nom, c.nonLus ? h("b", { class: "pastille", texte: String(c.nonLus) }) : null)));
    // un message recu peut etre signale (🚩) : c'est la seule facon pour l'admin d'en voir un
    const signaler = (msg) => {
      const motif = prompt("Signaler ce message à l’administrateur ? Indiquez le motif (insulte, harcèlement, arnaque…) :", "");
      if (motif === null) return;
      this.rappels.signaler?.({ n: msg.n, de: this.conversation, nom: conv?.nom, texte: msg.texte, motif });
      msg.signale = true;
      this.dessinerPrive();
    };
    const liste = h("ul", { class: "fil fil-prive" }, ...(conv ? conv.messages.map((m) => h("li", { class: m.moi ? "moi" : null },
      m.texte,
      m.moi ? "" : h("button", { class: "signaler", type: "button", title: "Signaler ce message", "aria-label": "Signaler ce message", texte: m.signale ? "✓" : "🚩", disabled: m.signale ? true : undefined, onclick: () => signaler(m) })))
      : [h("li", { class: "systeme", texte: "Approchez-vous de quelqu’un et touchez « Message privé » pour discuter en privé avec cette personne. Vos messages privés ne sont lus que par cette personne." })]));
    this.elPrive.replaceChildren(this.prives.size ? choix : "", liste);
    liste.scrollTop = liste.scrollHeight;
  }

  // ---------- le joueur le plus proche : ce qu'on peut faire avec lui ----------
  // La carte se range : repliee, ce n'est qu'une pastille (son nom, « Interagir ») qu'un toucher deplie.
  // Sur telephone elle arrive repliee (elle cachait la vue des qu'on croisait quelqu'un) ; le choix est retenu.
  proche(j, actions) {
    if (!j) {
      if (!this.elProche.hidden) this.elProche.hidden = true;
      this.procheId = null;
      return;
    }
    if (this.procheId === j.id) return;
    this.procheId = j.id;
    if (this.procheReplie === undefined) {
      let retenu = null;
      try { retenu = localStorage.getItem("villa-proche-replie"); } catch { /* stockage indisponible */ }
      this.procheReplie = retenu === null ? telephone() : retenu === "1";
    }
    this.elProcheInvite = h("span", { class: "proche-invite" });
    this.elProcheTete = h("button", { class: "proche-tete", type: "button", onclick: () => this.basculerProche() },
      h("b", { style: { color: j.couleur }, texte: j.role === "admin" ? `👑 ${j.nom}` : j.nom }), this.elProcheInvite);
    this.elProche.replaceChildren(this.elProcheTete,
      h("div", { class: "proche-actions" }, ...actions.map(([texte, action, titre]) => h("button", {
        class: "b", type: "button", texte, title: titre || texte,
        onclick: () => { action(); if (telephone()) this.basculerProche(true); },
      }))));
    this.basculerProche(this.procheReplie, false);
    this.elProche.hidden = false;
  }

  basculerProche(replie = !this.procheReplie, retenir = true) {
    this.procheReplie = replie;
    this.elProche.classList.toggle("replie", replie);
    this.elProcheTete?.setAttribute("aria-expanded", String(!replie));
    if (this.elProcheInvite) this.elProcheInvite.textContent = replie ? "Interagir ▾" : "Ranger ▴";
    if (retenir) try { localStorage.setItem("villa-proche-replie", replie ? "1" : "0"); } catch { /* stockage indisponible */ }
  }

  // Une demande (calin, check...) : Accepter / Refuser.
  // options : { duree } (ms ; par defaut 18 s, sans compte a rebours) et { surExpiration } (appele si personne n'a repondu a temps)
  demande(texte, accepter, refuser, options = {}) {
    // la meme demande (meme expediteur, meme type) deja a l'ecran : on n'en ouvre pas une deuxieme
    if (options.cle && this.hud.querySelector(`.demande[data-cle="${CSS.escape(options.cle)}"]`)) return;
    const duree = options.duree || 18000;
    const reste = h("small", { class: "demande-reste" });
    const fin = Date.now() + duree;
    const majReste = () => { if (options.duree) reste.textContent = `Expire dans ${Math.max(0, Math.ceil((fin - Date.now()) / 1000))} s`; };
    majReste();
    const tic = options.duree ? setInterval(majReste, 1000) : 0;
    const fermer = () => { clearInterval(tic); d.remove(); };
    const d = h("div", { class: "demande", role: "alertdialog", "data-cle": options.cle || null }, h("p", { texte }), options.duree ? reste : "",
      h("div", {}, h("button", { class: "b b-plein", type: "button", texte: "Accepter", onclick: () => { accepter(); fermer(); } }),
        h("button", { class: "b", type: "button", texte: "Refuser", onclick: () => { refuser(); fermer(); } })));
    this.hud.append(d);
    setTimeout(() => { if (d.isConnected) { fermer(); options.surExpiration?.(); } }, duree);
  }

  // Confirmation d'un DEBIT (achat de vehicule, maison, billet, entreprise, garage...) : un seul composant pour tout le jeu.
  // A partir de SEUIL_CONFIRMATION F : une fenetre (objet, prix, solde apres) ; en dessous : pas de fenetre, mais un message
  // avec le montant. Le serveur reste seul juge du prix et du solde : ici on n'affiche que ce que le client sait deja.
  confirmerDebit({ objet, prix, solde = null, admin = false, onOk, onAnnuler }) {
    const montant = Number(prix);
    if (!Number.isFinite(montant) || montant < SEUIL_CONFIRMATION) {
      if (Number.isFinite(montant) && montant > 0) this.surDebit?.(montant, objet);       // (le releve de la Banque retient le motif)
      onOk();
      if (Number.isFinite(montant) && montant > 0) this.toast(`💸 ${objet}`, `Montant : ${francs(montant)}`, 3200);
      return;
    }
    this.fermerConfirmation();
    const apres = admin || !Number.isFinite(Number(solde)) ? null : Number(solde) - montant;
    const lignes = [
      h("p", { class: "conf-objet", texte: objet }),
      h("p", { class: "conf-prix", texte: `Prix : ${francs(montant)}` }),
      apres === null ? h("p", { class: "conf-solde", texte: "Compte administrateur : rien n’est retiré." })
        : h("p", { class: `conf-solde${apres < 0 ? " ko" : ""}`, texte: apres < 0 ? `Solde insuffisant (il vous manque ${francs(-apres)}).` : `Solde après l’achat : ${francs(apres)}` })];
    const fermer = (suite) => { this.fermerConfirmation(); suite?.(); };
    const ok = h("button", { class: "b b-plein", type: "button", texte: "Confirmer", onclick: () => { this.surDebit?.(montant, objet); fermer(onOk); } });
    const non = h("button", { class: "b", type: "button", texte: "Annuler", onclick: () => fermer(onAnnuler) });
    const d = h("div", { class: "confirmation-debit", role: "alertdialog", "aria-modal": "true", "aria-label": "Confirmer l’achat" },
      h("div", { class: "conf-carte" }, h("h3", { texte: "Confirmer l’achat ?" }), ...lignes, h("div", { class: "conf-boutons" }, non, ok)));
    const touche = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); fermer(onAnnuler); } };
    addEventListener("keydown", touche, true);
    this.confirmation = { el: d, touche };
    this.hud.append(d);
    setTimeout(() => non.focus(), 20);      // (le focus sur « Annuler » : une touche Entree distraite n'achete rien)
  }

  fermerConfirmation() {
    if (!this.confirmation) return;
    const { el, touche } = this.confirmation;
    this.confirmation = null;
    removeEventListener("keydown", touche, true);
    el.remove();
  }

  // La page est plus ancienne que la version en ligne : un petit bandeau fixe, qui ne s'efface pas tant qu'on n'a pas recharge
  avisVersion() {
    if (this.elAvisVersion) return;
    this.elAvisVersion = h("div", { class: "avis-version", role: "status" },
      h("span", { texte: "🔄 Nouvelle version en ligne : certains boutons peuvent ne plus marcher." }),
      h("button", { class: "b b-plein", type: "button", texte: "Recharger", onclick: () => location.reload() }));
    this.hud.append(this.elAvisVersion);
  }

  // la grande banniere passe au-dessus des menus et des panneaux : quand on en ouvre un, elle s'efface (elle cachait leur titre et leurs premiers boutons)
  effacerBanniere() {
    clearTimeout(this.minuteurBanniere);
    if (this.elBanniere) this.elBanniere.hidden = true;
  }

  // Grande banniere (annonce de l'admin, arrivee de l'admin, but au foot...).
  banniere(titre, sous = "", { dore = false, duree = 7000 } = {}) {
    const b = this.elBanniere;
    b.className = `banniere${dore ? " doree" : ""}${estDanger(`${titre} ${sous}`) ? " danger" : ""}`;
    b.replaceChildren(h("b", { texte: titre }), sous ? h("span", { texte: sous }) : "");
    b.hidden = false;
    clearTimeout(this.minuteurBanniere);
    this.minuteurBanniere = setTimeout(() => { b.hidden = true; }, duree);
  }

  basculerCarte() {
    this.carte.hidden = !this.carte.hidden;
  }

  piece(p) {
    const nom = p ? p.nom : "Jardin de la villa";
    if (this.elPiece.lastChild.textContent === nom) return;
    this.elPiece.lastChild.textContent = nom;
    this.elPiece.style.setProperty("--c", p?.couleur || "#8FCBFF");
  }

  presents(n) {
    this.elPresents.lastChild.textContent = String(n);
  }

  etatReseau(texte) {
    this.elEtat.hidden = !texte;
    this.elEtat.textContent = texte || "";
    this.elEtat.classList.toggle("ko", Boolean(texte));
  }

  musique(active) {
    this.elMusique.classList.toggle("b-plein", Boolean(active));
  }

  // File des messages (G4) : 2 visibles au plus (1 au telephone), les autres attendent leur tour ; le meme message en moins
  // de 10 s n'en fait qu'un ; un message de danger ou d'argent (classe « danger ») passe devant, ne se perd jamais et
  // n'est jamais cache (au besoin il fait attendre un message ordinaire). Aucun appelant ne change : toast(titre, sous, duree).
  toast(titre, sous = "", duree = 2800) {
    const danger = estDanger(`${titre} ${sous}`);
    if (!danger && niveauAffichage() === "aucun") return;   // cache de toute facon : il ne doit pas prendre une place
    const f = this.fileToast ||= { visibles: [], attente: [], vus: new Map() };
    const maintenant = Date.now();
    for (const [c, t] of f.vus) if (maintenant - t >= 10000) f.vus.delete(c);
    const cle = `${titre}\u0001${sous}`;
    if (f.vus.has(cle)) {                                    // doublon : un seul, qui reste un peu plus longtemps
      const v = f.visibles.find((x) => x.cle === cle);
      if (v) this.minuterToast(v, duree);
      return;
    }
    f.vus.set(cle, maintenant);
    const m = { cle, titre, sous, duree, danger };
    if (danger) f.attente.splice(f.attente.findIndex((x) => !x.danger) < 0 ? f.attente.length : f.attente.findIndex((x) => !x.danger), 0, m);
    else {
      f.attente.push(m);
      while (f.attente.filter((x) => !x.danger).length > 6) f.attente.splice(f.attente.findIndex((x) => !x.danger), 1);   // rafale : les plus vieux ordinaires tombent
    }
    this.servirToasts();
  }

  minuterToast(v, duree) {
    clearTimeout(v.minuteur);
    v.minuteur = setTimeout(() => this.retirerToast(v), duree);
  }

  retirerToast(v) {
    const f = this.fileToast;
    clearTimeout(v.minuteur);
    v.el.remove();
    f.visibles.splice(f.visibles.indexOf(v), 1);
    this.servirToasts();
  }

  servirToasts() {
    const f = this.fileToast;
    const max = (() => { try { return matchMedia("(hover: none), (max-width: 720px)").matches ? 1 : 2; } catch { return 2; } })();
    // un danger qui attend fait place en renvoyant le plus ancien message ordinaire au debut de la file
    while (f.attente[0]?.danger && f.visibles.length >= max) {
      const v = f.visibles.find((x) => !x.danger);
      if (!v) break;
      clearTimeout(v.minuteur);
      v.el.remove();
      f.visibles.splice(f.visibles.indexOf(v), 1);
      const i = f.attente.findIndex((x) => !x.danger);
      f.attente.splice(i < 0 ? f.attente.length : i, 0, { cle: v.cle, titre: v.titre, sous: v.sous, duree: Math.min(v.duree, 1800), danger: false });
    }
    while (f.visibles.length < max && f.attente.length) {
      const m = f.attente.shift();
      if (!this.elToasts || !this.elToasts.isConnected) { this.elToasts = h("div", { class: "toasts" }); this.hud.append(this.elToasts); }
      const el = h("div", { class: `toast${m.danger ? " danger" : ""}`, role: "status" }, m.titre, m.sous ? h("small", { texte: m.sous }) : null);
      this.elToasts.append(el);
      const v = { ...m, el };
      f.visibles.push(v);
      this.minuterToast(v, m.duree);
    }
  }

  action(texte, faire) {
    if (texte) texte = convertirTexte(texte);
    if (!texte) {
      this.elAction.hidden = true;
      this.actionCourante = null;
      return;
    }
    this.actionCourante = faire;
    if (this.elAction.dataset.texte !== texte) {
      this.elAction.dataset.texte = texte;
      this.elAction.replaceChildren(h("kbd", { class: "aide-clavier", texte: "E" }), " ", texte);
    }
    this.elAction.hidden = false;
  }

  // ---------- panneaux ----------
  // « boutons » : d'autres boutons dans l'en-tete, a cote de ✕ (l'editeur y met « Voir mon avatar »).
  ouvrirPanneau(titre, corps, { onFermer, large, cote, boutons = [] } = {}) {
    this.fermerPanneau();
    this.effacerBanniere();
    const fermer = h("button", { class: "b b-rond", type: "button", "aria-label": "Fermer", texte: "✕" });
    const p = h("section", { class: `panneau${large ? " large" : ""}${cote ? " cote" : ""}`, role: "dialog", "aria-modal": "true", "aria-label": titre },
      h("div", { class: "panneau-tete" }, h("h2", { texte: titre }), ...boutons, fermer),
      h("div", { class: "panneau-corps" }, corps));
    fermer.addEventListener("click", () => this.fermerPanneau());
    this.hud.append(p);
    this.hud.classList.add("avec-panneau");      // telephone : joystick, boutons et discussion s'effacent
    this.fermerMenu();
    this.panneauOuvert = { el: p, onFermer };
    setTimeout(() => (p.querySelector("input, button:not([aria-label='Fermer'])") || fermer).focus(), 30);
    return p;
  }

  fermerPanneau() {
    if (!this.panneauOuvert) return;
    const { el, onFermer } = this.panneauOuvert;
    this.panneauOuvert = null;
    this.hud.classList.remove("avec-panneau");
    el.remove();
    onFermer?.();
  }

  // ---------- la carte du domaine ----------
  dessinerCarte(plan, joueurs, moi) {
    if (this.carte.hidden) return;
    if (!this.toileCarte) {
      this.toileCarte = h("canvas", { width: "480", height: "430", "aria-label": "Carte de la villa" });
      this.carte.append(this.toileCarte);
      this.toileCarte.addEventListener("click", (e) => {
        const r = this.toileCarte.getBoundingClientRect();
        const x = L.x0 + ((e.clientX - r.left) / r.width) * (L.x1 - L.x0);
        const z = L.z0 + ((e.clientY - r.top) / r.height) * (L.z1 - L.z0);
        this.rappels.allerCarte?.(x, z);
      });
    }
    const L = plan.limites;
    const c = this.toileCarte;
    const g = c.getContext("2d");
    const ex = c.width / (L.x1 - L.x0);
    const ez = c.height / (L.z1 - L.z0);
    const P = (x, z) => [(x - L.x0) * ex, (z - L.z0) * ez];
    g.fillStyle = "#2c5a2e";
    g.fillRect(0, 0, c.width, c.height);
    const zone = (z, couleur) => { const [a, b] = P(z.x0, z.z0); const [cc, d] = P(z.x1, z.z1); g.fillStyle = couleur; g.fillRect(a, b, cc - a, d - b); };
    for (const z of plan.zones || []) zone(z, z.id === "voie" ? "#4B5058" : z.id === "piscine" ? "#2E9CC2" : z.id === "basket" ? "#2F5E9E" : z.id === "foot" ? "#3E8E3A" : z.id === "skatepark" ? "#8C9296" : "rgba(234, 243, 252, 0.08)");
    for (const p of plan.pieces) zone(p, p.couleur ? `${p.couleur}66` : "rgba(234, 243, 252, 0.22)");
    if (plan.pavillon) zone(plan.pavillon, "rgba(212, 175, 55, 0.55)");
    g.fillStyle = "#e9eef5";
    for (const m of plan.murs) {
      const [a, b] = P(m.x0, m.z0);
      const [cc, d] = P(m.x1, m.z1);
      g.fillRect(a, b, Math.max(1.2, cc - a), Math.max(1.2, d - b));
    }
    g.font = "600 9px \"Bricolage Grotesque\", sans-serif";
    g.textAlign = "center";
    g.fillStyle = "rgba(255,255,255,0.9)";
    const court = (n) => n.replace("Atelier ", "").replace("Développement ", "Dév. ").replace(" et automatisation", "").replace(" · espace combat", "").replace("Salon des ", "").replace(" d’accueil", "");
    for (const p of [...plan.pieces, ...(plan.zones || []), ...(plan.pavillon ? [{ ...plan.pavillon, nom: "Pavillon privé" }] : [])]) {
      const [a, b] = P(p.x0, p.z0);
      const [cc, d] = P(p.x1, p.z1);
      g.fillText(court(p.nom), (a + cc) / 2, (b + d) / 2 + 3, cc - a - 2);
    }
    for (const j of joueurs) {
      const [x, z] = P(j.x, j.z);
      g.fillStyle = j.admin ? "#FFD24A" : j.couleur || "#8FCBFF";
      g.beginPath();
      g.arc(x, z, j.admin ? 5 : 3.5, 0, Math.PI * 2);
      g.fill();
    }
    const [x, z] = P(moi.x, moi.z);
    g.fillStyle = "#FFFFFF";
    g.strokeStyle = "#2D9CF6";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, z, 6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}
