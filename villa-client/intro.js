// L17 : l'introduction de 15 secondes, jouee APRES le clic sur Jouer et AVANT que le joueur prenne la main.
// Pas de video : la camera du jeu suit un parcours ecrit a l'avance dans la vraie scene deja chargee (poids : ce seul fichier,
// charge apres le clic ; aucun temps ajoute au demarrage). L'intro ne touche a aucun etat du joueur ni au serveur : la camera,
// l'heure du ciel et le verrou des commandes sont sauvegardes avant et restaures apres.
// Reglages : ?intro=1 (force, meme pour un robot), ?intro=0 (coupee). Un robot (navigator.webdriver) ne la voit pas sauf ?intro=1.
import { dansZone, versMonde } from "../lib/jeux/ville.js";
import { liste as listeVilles } from "../lib/jeux/villes.js";

const CLE_VU = "villa-intro-vue";
const DUREE_PLEINE = 15000;      // l'intro complete
const DUREE_COURTE = 3000;       // deja vue, appareil lent, mouvement reduit : logo puis jeu
const FONDU_PASSER = 400;        // passer = fondu court, jamais un saut sec
const GARDE_FOU = 20000;         // jamais de blocage : au-dela, le jeu demarre
const FIGE = /[?&]fige=1/.test(location.search);   // captures et bancs : ordinateur lent, on ne coupe rien
const GRACE_CLAVIER = 450;       // l'Entree qui a valide « Jouer » ne doit pas passer l'intro aussitot

// Les plans : lieu (coordonnees locales de la ville), heure, depart et arrivee de la camera (lacet, tangage, distance), phrase.
// Memes endroits et memes heures que les captures (outils/capturer_ville.mjs : f-lagune, c-boulevard, e-boulevard-nuit, palmiers-quai).
const PLANS = [
  { nom: "lagune", x: 40, z: 196, h: 6.4, l: [1.9, 2.3], t: [0.2, 0.26], d: [16, 22], cible: 1.6, texte: "" },
  { nom: "boulevard", x: 250, z: 186, h: 17.9, l: [0.9, 0.55], t: [0.18, 0.2], d: [14, 10], cible: 1.3, texte: "Une ville." },
  { nom: "neons", x: 250, z: 186, h: 21.5, l: [0.6, 0.95], t: [0.18, 0.16], d: [12, 9], cible: 1.5, texte: "Des métiers." },
  { nom: "quai", x: 47, z: 285, h: 16, l: [0.4, 0.15], t: [0.15, 0.2], d: [14, 11], cible: 1.4, texte: "À vous de jouer." },
  { nom: "villa", x: 177.5, z: 233, h: 11, l: [-0.5, 0.2], t: [0.3, 0.28], d: [16, 20], cible: 3, texte: "" },
  { nom: "ensemble", x: 187, z: 215, h: 11, l: [0.2, 1.1], t: [0.62, 0.7], d: [95, 120], cible: 0, texte: "Votre ville vous attend", legende: true },
];
const DUREES = [2800, 2300, 2300, 2300, 2300, 2999];    // somme : 14 999 ms

const alignement = (a, b, p) => a + (b - a) * p;
const adoucir = (p) => p * p * (3 - 2 * p);

function dejaVue() { try { return localStorage.getItem(CLE_VU) === "1"; } catch { return false; } }
function marquerVue() { try { localStorage.setItem(CLE_VU, "1"); } catch { /* page qui marche sans stockage */ } }
// « Revoir l'introduction » (menu) : la prochaine arrivee la rejoue en entier
export function revoirIntro() { try { localStorage.removeItem(CLE_VU); return true; } catch { return false; } }

// Quelle version jouer ? "aucune" | "courte" | "reduite" | "pleine"
export function choisirVersion(moteur) {
  const q = new URLSearchParams(location.search).get("intro");
  if (q === "0") return "aucune";
  if (navigator.webdriver && q !== "1") return "aucune";
  let reduit = false;
  try { reduit = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { /* sans media query */ }
  if (reduit || moteur.qualite === "economie") return "reduite";
  if (dejaVue()) return "courte";
  // les plans sont dans la ville de depart : sinon (villa, autre pays, ville pas encore construite) la version courte
  return villePrete(moteur) ? "pleine" : "courte";
}

const villePrete = (m) => Boolean(m.vieVille?.enVille && m.vieVille.ville && dansZone(m.controles.pos.x, m.controles.pos.z));

// La ville arrive parfois apres le clic (reseau lent) : on l'attend 3 s au plus derriere un ecran noir, sinon version courte.
export async function jouerIntro(moteur, camera) {
  let version = choisirVersion(moteur);
  if (version === "courte" && !dejaVue() && !villePrete(moteur) && !/[?&]depart=villa/.test(location.search)) {
    const noir = document.createElement("div"); noir.className = "intro"; noir.innerHTML = '<div class="intro-fondu"></div>';
    document.body.append(noir);
    const limite = performance.now() + 3000;
    while (!villePrete(moteur) && performance.now() < limite) await new Promise((r) => setTimeout(r, 100));
    noir.remove();
    version = choisirVersion(moteur);
  }
  return jouerVersion(moteur, camera, version);
}

function jouerVersion(moteur, camera, version) {
  if (version === "aucune") return Promise.resolve({ version });
  return new Promise((resolve) => {
    moteur.introVersion = version;     // (lu par le banc essai_intro.mjs : la version jouee, meme apres la fin)
    const controles = moteur.controles;
    const vv = moteur.vieVille;
    const pleine = version === "pleine";
    if (pleine) marquerVue();      // la premiere fois seulement : ensuite la version courte (« Revoir l'introduction » du menu l'efface)
    const duree = pleine ? DUREE_PLEINE : DUREE_COURTE;
    // ce qu'on rend exactement tel quel a la fin
    const avant = {
      pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov, zoom: camera.zoom,
      bloque: controles.bloque, heure: vv?.heureForcee,
    };
    let fini = false;
    let erreurs = 0;
    let t0 = performance.now();
    let gel = null;                 // essais et captures seulement : fige la ligne du temps (moteur.intro.aller)
    let planCourant = -1;
    let sortie = 0;                 // > 0 : instant ou le joueur a passe (fondu de 0,4 s)
    let images = 0;
    let reduiteAuto = false;
    let manettePrete = false;
    const cles = [];
    const ecouter = (cible, type, f, opt) => { cible.addEventListener(type, f, opt); cles.push(() => cible.removeEventListener(type, f, opt)); };

    // ---- l'ecran de l'intro (le style est dans villa.css : bloc « intro (L17) », la CSP interdit le reste)
    const el = document.createElement("div");
    el.className = "intro";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Introduction");
    const bandes = document.createElement("div"); bandes.className = "intro-bandes";
    const logo = document.createElement("p"); logo.className = "intro-logo";
    logo.innerHTML = '<svg class="signe-libertia" viewBox="0 0 512 512" role="img" aria-label="Libertia"><rect width="512" height="512" rx="104" fill="#0D2240"/><path d="M168 112v236h190" fill="none" stroke="#FFFFFF" stroke-width="52" stroke-linecap="round" stroke-linejoin="round"/><circle cx="368" cy="144" r="30" fill="#2D9CF6"/></svg>';    // le signe de Libertia (plus « >ci_ VILLA » : ce n'est plus la villa du club)
    const phrase = document.createElement("p"); phrase.className = "intro-phrase";
    const legende = document.createElement("p"); legende.className = "intro-legende";
    legende.textContent = listeVilles().slice(0, 4).map((v) => v.nom).join("  ·  ");
    const passer = document.createElement("button");
    passer.type = "button"; passer.className = "intro-passer"; passer.textContent = "Passer";
    const aide = document.createElement("p"); aide.className = "intro-aide"; aide.textContent = "Échap · Entrée · Espace";
    const fondu = document.createElement("div"); fondu.className = "intro-fondu";
    el.append(bandes, logo, phrase, legende, aide, passer, fondu);
    document.body.append(el);
    document.body.classList.add("en-intro");     // l'interface du jeu (menus, discussion, tutoriel) est masquee le temps de l'intro (villa.css)
    fondu.style.opacity = "1";      // on arrive du fondu de l'ecran d'accueil

    // ---- fin : rien ne reste, tout est remis
    const finir = (raison) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuterie); clearTimeout(minuterieTemps);
      for (const f of cles) { try { f(); } catch { /* deja retire */ } }
      try {
        camera.position.copy(avant.pos); camera.quaternion.copy(avant.quat);
        camera.fov = avant.fov; camera.zoom = avant.zoom; camera.updateProjectionMatrix();
        controles.bloque = avant.bloque;
        if (vv && vv.heureForcee !== avant.heure && !(Number.isNaN(vv.heureForcee) && Number.isNaN(avant.heure))) { vv.heureForcee = avant.heure; vv.majCiel(); }
      } catch (e) { console.warn("intro : restauration", e); }
      moteur.intro = null;
      document.body.classList.remove("en-intro");
      el.classList.add("fin");
      setTimeout(() => el.remove(), FONDU_PASSER);
      resolve({ version, raison, images });
    };
    const minuterie = setTimeout(() => finir("garde-fou"), GARDE_FOU);
    // la fin ne depend pas des images : un rendu tres lent ne retient jamais le joueur au-dela de la duree prevue
    let minuterieTemps = setTimeout(() => finir("temps"), duree - 100);

    const passerMaintenant = () => {
      if (sortie) return;
      sortie = performance.now();
      clearTimeout(minuterieTemps);
      fondu.style.transition = `opacity ${FONDU_PASSER}ms linear`;     // le fondu se fait tout seul (CSS), sans attendre une image du rendu
      fondu.style.opacity = "1";
      setTimeout(() => finir("passee"), FONDU_PASSER + 60);
    };
    ecouter(passer, "click", (e) => { e.stopPropagation(); passerMaintenant(); });
    ecouter(el, "pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); });
    ecouter(el, "click", (e) => { e.stopPropagation(); passerMaintenant(); });
    ecouter(window, "keydown", (e) => {
      // pendant l'intro les commandes du jeu ne bougent pas (le joueur ne marche pas, ne saute pas)
      e.stopImmediatePropagation();
      if (e.repeat) { e.preventDefault(); return; }
      if (performance.now() - t0 < GRACE_CLAVIER && e.key === "Enter") return;
      if (["Escape", "Enter", " ", "Spacebar"].includes(e.key)) { e.preventDefault(); passerMaintenant(); }
    }, true);
    ecouter(window, "keyup", (e) => { e.stopImmediatePropagation(); }, true);

    controles.bloque = true;

    // la manette est lue par une minuterie (et non par les images du rendu : un rendu lent ne retarde pas le bouton)
    const lirePad = () => {
      const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
      const appuye = pads.some((g) => g.buttons[0]?.pressed || g.buttons[9]?.pressed);
      if (!appuye) manettePrete = true; else if (manettePrete) passerMaintenant();
    };
    const minuteriePad = setInterval(lirePad, 100);
    cles.push(() => clearInterval(minuteriePad));

    // ---- la camera : appelee a chaque image par la boucle de rendu (principal.js), apres controles.maj
    const poser = (plan, p) => {
      const c = versMonde(plan.x, plan.z);
      const l = alignement(plan.l[0], plan.l[1], p);
      const tg = alignement(plan.t[0], plan.t[1], p);
      const d = alignement(plan.d[0], plan.d[1], p);
      const horiz = Math.cos(tg);
      camera.position.set(c.x + Math.sin(l) * horiz * d, plan.cible + Math.sin(tg) * d, c.z + Math.cos(l) * horiz * d);
      camera.lookAt(c.x, plan.cible, c.z);
    };

    const maj = () => {
      if (fini) return;
      try {
        const maintenant = performance.now();
        const ecoule = gel ?? (maintenant - t0);
        images++;
        // vitesse d'affichage mesuree pendant 1,5 s : sous 24 images par seconde, version reduite (plus de mouvement de camera)
        if (pleine && !reduiteAuto && !FIGE && ecoule > 1500 && images / (ecoule / 1000) < 24) reduiteAuto = true;
        const mouvement = pleine && !reduiteAuto;
        // la manette : A ou Start (apres avoir relache, pour que le A qui a valide « Jouer » ne passe pas l'intro)

        let opaque = 0;
        if (sortie) {
          opaque = Math.min(1, (maintenant - sortie) / FONDU_PASSER);
          if (opaque >= 1) { finir("passee"); return; }
        } else if (ecoule >= duree) { finir("fin"); return; }
        else if (ecoule < 450) opaque = 1 - ecoule / 450;             // arrivee en fondu
        else if (ecoule > duree - 450) opaque = (ecoule - (duree - 450)) / 450;

        if (mouvement) {
          // plan courant selon le temps
          let reste = ecoule, i = 0;
          while (i < DUREES.length - 1 && reste >= DUREES[i]) { reste -= DUREES[i]; i++; }
          const plan = PLANS[i];
          if (i !== planCourant) {
            planCourant = i;
            if (vv) { vv.heureForcee = plan.h; vv.majCiel(); }
            phrase.textContent = plan.texte;
            phrase.classList.toggle("vu", Boolean(plan.texte));
            legende.classList.toggle("vu", Boolean(plan.legende));
            logo.classList.toggle("vu", i === 0);
          }
          const p = adoucir(Math.min(1, reste / DUREES[i]));
          poser(plan, p);
          // fondu enchaine : un bref passage dans le noir aux changements de plan (sauf au plan 0 et a la fin)
          const dansPlan = reste;
          if (!sortie && i > 0 && dansPlan < 260) opaque = Math.max(opaque, 1 - dansPlan / 260);
          if (!sortie && i < DUREES.length - 1 && DUREES[i] - dansPlan < 260) opaque = Math.max(opaque, 1 - (DUREES[i] - dansPlan) / 260);
        } else if (planCourant !== 99) {
          // version courte ou reduite : le logo, puis le jeu tel qu'il est (aucun mouvement de camera)
          planCourant = 99;
          logo.classList.add("vu"); logo.classList.add("seul");
          phrase.textContent = pleine ? "Votre ville vous attend" : "";
          phrase.classList.toggle("vu", pleine);
        }
        if (!sortie) fondu.style.opacity = String(Math.max(0, Math.min(1, opaque)));
      } catch (e) {
        erreurs++;
        console.warn("intro", e);
        if (erreurs >= 3) finir("erreurs");     // comme frontiere.js : la boucle se desactive apres 3 erreurs
      }
    };

    moteur.intro = { maj, finir, version, aller: (ms) => { gel = ms; clearTimeout(minuterieTemps); clearTimeout(minuterie); if (ms === null) minuterieTemps = setTimeout(() => finir("temps"), 1000); } };
    passer.focus({ preventScroll: true });
    t0 = performance.now();
  });
}
