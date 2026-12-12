// Jouer a la manette (Xbox, PlayStation, ou toute manette reconnue par le navigateur : API Gamepad).
// Disposition « standard » : stick gauche = marcher (ou braquer), stick droit = camera, A/Croix = sauter,
// X/Carre = agir (comme E), B/Rond = arreter / descendre, Y/Triangle = telephone, gachettes = gaz et frein,
// LB/RB = zoom, Start = menu (aide), Select/Share = telephone. La manette se lit a chaque image (le navigateur ne previent
// pas des appuis). Un panneau ouvert (telephone, boutique, menu) se parcourt a la manette : croix ou stick gauche pour
// passer d'un bouton a l'autre, A pour choisir, B pour fermer, stick droit pour faire defiler (voir naviguerMenus).

const MORT = 0.16;                       // zone morte des sticks (ils ne reviennent jamais tout a fait a zero)
const morte = (v) => (Math.abs(v) < MORT ? 0 : (v - Math.sign(v) * MORT) / (1 - MORT));

export class Manette {
  constructor({ surConnexion } = {}) {
    this.avant = [];                     // boutons appuyes a l'image precedente (pour ne voir que les nouveaux appuis)
    this.active = false;
    this.etat = { x: 0, y: 0, cx: 0, cy: 0, gaz: 0, frein: 0, appuis: new Set(), tenus: new Set() };
    addEventListener("gamepadconnected", (e) => { this.active = true; surConnexion?.(e.gamepad?.id || "Manette", true); });
    addEventListener("gamepaddisconnected", (e) => { this.active = [...(navigator.getGamepads?.() || [])].some(Boolean); surConnexion?.(e.gamepad?.id || "Manette", false); });
  }

  // L'etat de la premiere manette branchee : sticks (-1..1), gachettes (0..1), boutons nouvellement appuyes.
  lire() {
    const e = this.etat;
    e.appuis.clear();
    e.tenus.clear();
    let pads = [];
    try { pads = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { pads = []; }
    const g = pads.find((p) => p && p.connected);
    if (!g) { e.x = e.y = e.cx = e.cy = e.gaz = e.frein = 0; this.pad = null; return null; }
    this.active = true;
    this.pad = g;
    // Xbox, PlayStation ou autre : pour afficher les bons noms de boutons (A/Croix...)
    this.genre = /054c|playstation|dualshock|dualsense|wireless controller/i.test(g.id || "") ? "ps" : "xbox";
    const ax = g.axes || [];
    e.x = morte(ax[0] || 0);
    e.y = morte(ax[1] || 0);
    e.cx = morte(ax[2] || 0);
    e.cy = morte(ax[3] || 0);
    const b = (i) => g.buttons?.[i];
    const val = (i) => { const x = b(i); return x ? (typeof x === "object" ? x.value || (x.pressed ? 1 : 0) : x) : 0; };
    e.gaz = val(7);
    e.frein = val(6);
    const noms = { 0: "a", 1: "b", 2: "x", 3: "y", 4: "lb", 5: "rb", 8: "select", 9: "start", 10: "l3", 11: "r3", 12: "haut", 13: "bas", 14: "gauche", 15: "droite" };
    for (const [i, nom] of Object.entries(noms)) {
      const presse = Boolean(b(Number(i))?.pressed);
      if (presse) e.tenus.add(nom);
      if (presse && !this.avant[i]) e.appuis.add(nom);
      this.avant[i] = presse;
    }
    // la croix directionnelle marche aussi pour se deplacer
    if (!e.x && !e.y) {
      e.x = (e.tenus.has("droite") ? 1 : 0) - (e.tenus.has("gauche") ? 1 : 0);
      e.y = (e.tenus.has("bas") ? 1 : 0) - (e.tenus.has("haut") ? 1 : 0);
    }
    return e;
  }
}

// Une petite vibration de la manette (si elle en a une : Chrome, Edge ; sinon rien). force 0..1, duree en ms.
export function vibrerManette(force = 0.5, duree = 120) {
  try {
    const g = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected);
    const v = g?.vibrationActuator;
    if (v?.playEffect) v.playEffect("dual-rumble", { duration: duree, strongMagnitude: Math.min(1, force), weakMagnitude: Math.min(1, force * 0.7) }).catch(() => {});
    else g?.hapticActuators?.[0]?.pulse?.(Math.min(1, force), duree);
  } catch { /* pas de vibreur */ }
}

// ------------------------------------------------------------------ les panneaux a la manette
// Le panneau du dessus (telephone, boutique, menu, ecran de pause...) : null s'il n'y en a aucun a l'ecran.
// (les panneaux, les ecrans de pause, les petits menus, une demande calin/check, l'ecran de fin de poursuite)
const SELECTEUR_PANNEAU = ".voile, .panneau, .menu-gestes, .demande, .pq-fin";
const SELECTEUR_FOCUS = "button, a[href], input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex='-1'])";
const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
function panneauDuDessus() {
  const l = [...document.querySelectorAll(SELECTEUR_PANNEAU)].filter(visible);
  return l[l.length - 1] || null;
}
// (le style « .focus-manette » est dans villa.css : une balise <style> ajoutee par le code est bloquee par la CSP)
function marquer(el) {
  document.querySelectorAll(".focus-manette").forEach((x) => x.classList.remove("focus-manette"));
  el.classList.add("focus-manette");
  try { el.focus({ preventScroll: true }); } catch { /* element parti */ }
  el.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}
// le bouton le plus proche dans une direction (dx, dy : -1, 0 ou 1) ; l'ecart de cote compte double
function voisin(el, liste, dx, dy) {
  const a = el.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let meilleur = null;
  let cout = Infinity;
  for (const b of liste) {
    if (b === el) continue;
    const r = b.getBoundingClientRect();
    const vx = r.left + r.width / 2 - ax;
    const vy = r.top + r.height / 2 - ay;
    const avance = vx * dx + vy * dy;
    if (avance <= 4) continue;
    const c = avance + 2 * Math.abs(dx ? vy : vx);
    if (c < cout) { cout = c; meilleur = b; }
  }
  return meilleur;
}
const repete = { dir: "", t: 0 };
// Rend vrai quand un panneau est ouvert (la manette sert alors au panneau, pas a l'avatar).
// La borne d'arcade : quand le canevas d'un jeu a le focus (une partie tourne), la croix ou le stick gauche font les fleches du
// clavier (Serpent, Casse-briques, 2048, Blocs : touche enfoncee tant qu'on pousse, repetee apres 0,3 s), A relance la partie (X la lance depuis le menu),
// B ferme la borne. Memory et Demineur se jouent au pointeur : la manette passe alors par la navigation des boutons.
const ARCADE = { dir: "", t: 0 };
const FLECHES = { "0,-1": "ArrowUp", "0,1": "ArrowDown", "-1,0": "ArrowLeft", "1,0": "ArrowRight" };
function manetteArcade(p, g) {
  const toile = document.activeElement;
  if (!toile || !toile.matches?.("canvas.arcade") || !p.contains(toile)) {
    ARCADE.dir = "";
    // la borne est ouverte, aucune partie ne tourne : X lance la partie du jeu choisi (A et la croix choisissent un jeu ou un bouton)
    if (p.querySelector("canvas.arcade") && g.appuis.has("x")) {
      const jouer = [...p.querySelectorAll("button")].find((b) => /^(Jouer|Rejouer)$/.test(b.textContent.trim()) && !b.disabled);
      if (jouer) { jouer.click(); return true; }
    }
    return false;
  }
  const ax = (g.tenus.has("droite") ? 1 : 0) - (g.tenus.has("gauche") ? 1 : 0) || (Math.abs(g.x) > 0.5 ? Math.sign(g.x) : 0);
  const ay = (g.tenus.has("bas") ? 1 : 0) - (g.tenus.has("haut") ? 1 : 0) || (Math.abs(g.y) > 0.5 ? Math.sign(g.y) : 0);
  const dx = Math.abs(ax) >= Math.abs(ay) ? ax : 0;                       // une seule direction a la fois : la plus franche
  const dy = dx ? 0 : ay;
  const dir = dx || dy ? `${dx},${dy}` : "";
  const touche = (type, key) => toile.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
  const t = performance.now();
  if (dir !== ARCADE.dir) {
    if (ARCADE.dir) touche("keyup", FLECHES[ARCADE.dir]);
    if (dir) touche("keydown", FLECHES[dir]);
    ARCADE.dir = dir;
    ARCADE.t = t + 300;
  } else if (dir && t >= ARCADE.t) { touche("keydown", FLECHES[dir]); ARCADE.t = t + 110; }
  if (g.appuis.has("a")) {
    const jouer = [...p.querySelectorAll("button")].find((b) => /^(Jouer|Rejouer)$/.test(b.textContent.trim()) && !b.disabled);
    if (jouer) jouer.click();
  }
  if (g.appuis.has("b")) {
    if (ARCADE.dir) { touche("keyup", FLECHES[ARCADE.dir]); ARCADE.dir = ""; }
    const fermer = p.querySelector("[aria-label='Fermer']");
    if (fermer && visible(fermer)) fermer.click();
  }
  return true;
}

export function naviguerMenus(g, dt) {
  const p = panneauDuDessus();
  if (!p) { repete.dir = ""; ARCADE.dir = ""; return false; }
  if (manetteArcade(p, g)) return true;
  const liste = [...p.querySelectorAll(SELECTEUR_FOCUS)].filter((el) => !el.disabled && visible(el));
  let actif = document.activeElement;
  if (!p.contains(actif) || !liste.includes(actif)) actif = null;
  // une direction : croix, ou stick gauche pousse franchement ; on repete si on la garde (apres 0,35 s, puis toutes les 0,13 s)
  const dx = g.tenus.has("droite") || g.x > 0.6 ? 1 : g.tenus.has("gauche") || g.x < -0.6 ? -1 : 0;
  const dy = g.tenus.has("bas") || g.y > 0.6 ? 1 : g.tenus.has("haut") || g.y < -0.6 ? -1 : 0;
  const dir = dx || dy ? `${dx},${dy}` : "";
  const t = performance.now();
  let bouger = false;
  if (dir && dir !== repete.dir) { bouger = true; repete.t = t + 350; }
  else if (dir && t >= repete.t) { bouger = true; repete.t = t + 130; }
  repete.dir = dir;
  if (bouger && liste.length) {
    // une liste deroulante : gauche / droite changent le choix
    if (actif?.tagName === "SELECT" && dx && !dy) {
      const i = Math.max(0, Math.min(actif.options.length - 1, actif.selectedIndex + dx));
      if (i !== actif.selectedIndex) { actif.selectedIndex = i; actif.dispatchEvent(new Event("change", { bubbles: true })); }
    } else {
      const suivant = actif ? voisin(actif, liste, dy ? 0 : dx, dy) : liste[0];
      if (suivant) marquer(suivant);
    }
  }
  if (g.appuis.has("a")) {
    if (!liste.length) p.click();
    else if (!actif) marquer(liste[0]);
    else if (actif.matches("input[type=text], input:not([type]), input[type=number], input[type=search], textarea")) actif.focus();
    else actif.click();
  }
  // B : fermer le panneau (comme Echap) ; le « ✕ » s'il y en a un
  if (g.appuis.has("b")) {
    const fermer = p.querySelector("[aria-label='Fermer']");
    if (fermer && visible(fermer)) fermer.click();
    else if (p.matches(".demande, .pq-fin")) p.remove();
    else dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  }
  // le stick droit fait defiler le contenu du panneau
  if (g.cy) {
    const corps = p.querySelector(".panneau-corps") || p;
    corps.scrollTop += g.cy * 900 * dt;
  }
  return true;
}
