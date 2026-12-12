// Se deplacer dans la villa : clavier (ZQSD, WASD, fleches, espace pour sauter), souris (glisser =
// tourner la camera, clic = aller la-bas), molette (zoom), et sur telephone : joystick, glisser, pincer,
// toucher. On nage dans la piscine, on roule en skate, on suit les rampes, et la camera ne traverse
// jamais un mur : elle se rapproche.
import { Plane, Raycaster, Vector2, Vector3 } from "three";
import { Manette, naviguerMenus } from "./manette.js";
import { houle, NIVEAU_EAU, tempsEau } from "./bateaux.js";
import { OX, OZ } from "../lib/jeux/ville.js";
import { verrouille } from "./passage.js";
import { fondMer, dansMerPlongee, SURFACE_Y } from "../lib/jeux/plongee.js";

const VITESSE = 3.4;
const COURSE = 6.2;
const NAGE = 1.7;                 // un bon nageur : 1,7 m/s
const SKATE = 8.0;
const GRAVITE = 16;
// Au joystick, la vitesse suit la poussee, sans a-coup : un peu = on avance doucement, aux deux tiers = on
// marche, au bord = on court.
const allure = (n) => (n < 0.7 ? VITESSE * (0.4 + (0.6 * n) / 0.7) : VITESSE + ((COURSE - VITESSE) * (n - 0.7)) / 0.3);

export class Controles {
  constructor(element, camera, monde, { surClicObjet, surClicSol, surSaut } = {}) {
    this.el = element;
    this.camera = camera;
    this.monde = monde;
    this.pos = { x: monde.plan.depart.x, z: monde.plan.depart.z };
    this.y = 0;                    // hauteur des pieds (rampes, ring, saut ; negative dans l'eau)
    this.vy = 0;
    this.enLAir = false;
    this.rot = Math.PI;            // l'avatar regarde vers le nord en arrivant
    this.lacet = 0;                // camera : angle autour du joueur (0 = derriere, cote sud)
    this.tangage = 0.72;           // camera : hauteur
    this.distance = 8;
    this.distanceVue = 8;          // distance reelle (raccourcie devant un mur)
    this.cible = new Vector3(this.pos.x, 1.2, this.pos.z);
    this.touches = new Set();
    this.joy = { x: 0, y: 0 };
    this.chemin = null;
    this.arrivee = null;
    this.vitesse = 0;
    this.elan = { x: 0, z: 0 };    // skate : on garde son elan
    this.airVert = false;          // skate : envol vertical sur un quarter (on retombe sur la rampe)
    this.spin = 0;                 // skate : rotation faite en l'air (180, 360…)
    this.spinAuto = 0;             // skate : demi-tour automatique d'un air de rampe
    this.grind = null;             // skate : glisse sur le rail
    this.vyPente = 0;              // vitesse verticale au sol (en montant une bosse)
    this.bloque = false;           // pendant une partie ou un panneau : on ne bouge plus
    this.mode = "marche";          // marche | nage | skate
    this.turbo = 1;                // l'admin peut aller plus vite
    this.frein = 1;                // un sport qui ralentit (tir qu'on arme, ballon protege) : 1 = normal
    this.manetteSport = null;      // un sport qui lit les boutons de la manette (rend vrai quand il les a pris)
    this.interactifs = [];
    this.raycaster = new Raycaster();
    this.sol = new Plane(new Vector3(0, 1, 0), 0);
    this.pointEcran = new Vector3();
    this.surClicObjet = surClicObjet;
    this.surClicSol = surClicSol;
    this.surSaut = surSaut;
    this.pointeurs = new Map();
    // la manette de jeu (si l'on en branche une) ; ses boutons appellent surAction, surArret, surTelephone, surMenu
    this.manette = new Manette({ surConnexion: (nom, ok) => this.surManette?.(nom, ok) });
    this.joyManette = false;
    this.ecouter();
  }

  ecouter() {
    addEventListener("keydown", (e) => {
      if (e.target.closest?.("input, textarea, select")) return;
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (k === " " && !e.repeat) this.sauter();
      this.touches.add(k);
      if (k !== "shift") this.chemin = null;
    });
    addEventListener("keyup", (e) => this.touches.delete(e.key.toLowerCase()));
    addEventListener("blur", () => this.touches.clear());
    // Une touche relachee pendant que la page etait cachee ne doit pas faire marcher l'avatar tout seul.
    document.addEventListener("visibilitychange", () => this.touches.clear());
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
    // la visee (viseur.js) : clic droit maintenu = viser ; en visant, le clic gauche tire (et ne fait pas marcher). Pour la souris, « buttons »
    // dit quels boutons sont enfonces a cet instant (un 2e bouton n'envoie pas de pointerdown).
    const souris = (e, p) => {
      if (e.pointerType !== "mouse" || !this.visee) return;
      this.visee.tenir((e.buttons & 2) !== 0);
      const tir = (e.buttons & 1) !== 0 && this.visee.actif;
      if (tir !== this.tirSouris) { this.tirSouris = tir; if (tir && p) p.tir = true; this.surTir?.(tir); }
    };
    this.el.addEventListener("pointerdown", (e) => {
      try { this.el.setPointerCapture?.(e.pointerId); } catch { /* pointeur deja parti */ }
      const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), glisse: false };
      this.pointeurs.set(e.pointerId, p);
      souris(e, p);
    });
    this.el.addEventListener("pointermove", (e) => {
      const p = this.pointeurs.get(e.pointerId);
      souris(e, p);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 7) p.glisse = true;
      if (this.pointeurs.size === 2) {
        const [a, b] = [...this.pointeurs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinceur) this.distance = Math.min(20, Math.max(2.5, this.distance * (this.pinceur / d)));
        this.pinceur = d;
        return;
      }
      if ((p.glisse || this.visee?.tenu) && (!this.bloque || this.orbite)) {   // « orbite » : l'editeur d'avatar, on tourne autour
        const k = this.visee?.actif ? this.visee.sensibilite : 1;                // en visee, la souris est moins sensible
        this.lacet -= dx * 0.006 * k;
        this.tangage = Math.min(1.35, Math.max(0.12, this.tangage + dy * 0.004 * k));
      }
    });
    const fin = (e) => {
      const p = this.pointeurs.get(e.pointerId);
      this.pointeurs.delete(e.pointerId);
      if (this.pointeurs.size < 2) this.pinceur = null;
      const visait = Boolean(this.visee?.actif);
      souris(e, null);
      if (p && !p.glisse && !p.tir && !visait && performance.now() - p.t < 600 && e.type === "pointerup") this.clic(e.clientX, e.clientY, e.button, e.pointerType);
    };
    this.el.addEventListener("pointerup", fin);
    this.el.addEventListener("pointercancel", fin);
    this.el.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (this.bloque) return;
      this.distance = Math.min(20, Math.max(2.5, this.distance * (1 + Math.sign(e.deltaY) * 0.1)));
    }, { passive: false });
  }

  // Le joystick tactile, « dynamique » (comme le Dynamic Thumbstick de Roblox ou le mode dynamic de nipplejs) :
  // il se pose la ou tombe le pouce, n'importe ou dans le quart bas-gauche de l'ecran (plus besoin de viser un
  // petit rond) ; si le pouce part trop loin, la base le suit (on ne « sort » jamais du joystick) ; une zone
  // morte au centre ; la vitesse suit la poussee (voir allure()). Au repos, la base reprend sa place, en pale.
  brancherJoystick(zone, base, bouton) {
    const R = 50;          // course du bouton, en pixels
    const MORT = 0.14;     // zone morte, en fraction de la course
    let actif = null;
    let cx = 0;
    let cy = 0;
    const poser = () => {
      const r = zone.getBoundingClientRect();
      base.style.left = `${cx - r.left}px`;
      base.style.top = `${cy - r.top}px`;
    };
    const bouger = (e) => {
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        cx += dx * (1 - R / d);
        cy += dy * (1 - R / d);
        dx = e.clientX - cx;
        dy = e.clientY - cy;
        poser();
      }
      const n = Math.min(1, Math.hypot(dx, dy) / R);
      const f = n < MORT ? 0 : (n - MORT) / (1 - MORT) / n;
      this.joy = { x: (dx / R) * f, y: (dy / R) * f };
      bouton.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const lacher = (e) => {
      if (e.pointerId !== actif) return;
      actif = null;
      this.joy = { x: 0, y: 0 };
      bouton.style.transform = "";
      base.style.left = "";
      base.style.top = "";
      base.classList.remove("actif");
    };
    zone.addEventListener("pointerdown", (e) => {
      if (actif !== null) return;
      e.preventDefault();
      actif = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch { /* pointeur deja parti */ }
      this.chemin = null;
      cx = e.clientX;
      cy = e.clientY;
      poser();
      base.classList.add("actif");
      bouger(e);
    });
    zone.addEventListener("pointermove", (e) => { if (e.pointerId === actif) bouger(e); });
    zone.addEventListener("pointerup", lacher);
    zone.addEventListener("pointercancel", lacher);
    zone.addEventListener("lostpointercapture", lacher);
  }

  ajouterInteractif(i) {
    this.interactifs.push(i);
    return i;
  }

  clic(cx, cy, bouton = 0, genre = "mouse") {
    if (this.surClic?.(cx, cy, bouton, genre)) return;        // le mode construction (maison.js) prend la main sur le clic
    if (this.bloque || bouton !== 0) return;                  // un clic droit ne fait pas marcher
    const r = this.el.getBoundingClientRect();
    const ndc = new Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const cibles = this.interactifs.filter((i) => i.zone && i.visible !== false).map((i) => i.zone);
    const touche = this.raycaster.intersectObjects(cibles, false)[0];
    if (touche) {
      const i = this.interactifs.find((x) => x.zone === touche.object);
      if (i) {
        this.surClicObjet?.(i);
        return;
      }
    }
    const p = new Vector3();
    if (this.raycaster.ray.intersectPlane(this.sol, p)) {
      this.allerVers(p.x, p.z);
      this.surClicSol?.(p);
    }
  }

  allerVers(x, z, alArrivee = null) {
    this.suivi = null;
    const c = this.monde.collisions.chemin(this.pos, { x, z });
    this.chemin = c && c.length ? c : null;
    this.arrivee = this.chemin ? alArrivee : null;
    if (!this.chemin && alArrivee) alArrivee();
  }

  // Ou pousse-t-on le joystick / les touches ? Un vecteur dans le monde (x, z, longueur 0..1) : les sports s'en servent pour viser.
  entree() {
    const t = this.touches;
    const ix = (t.has("d") || t.has("arrowright") ? 1 : 0) - (t.has("q") || t.has("a") || t.has("arrowleft") ? 1 : 0) + this.joy.x;
    const iz = (t.has("s") || t.has("arrowdown") ? 1 : 0) - (t.has("z") || t.has("w") || t.has("arrowup") ? 1 : 0) + this.joy.y;
    const n = Math.hypot(ix, iz);
    if (n < 0.12) return { x: 0, z: 0, n: 0 };
    const c = Math.cos(this.lacet);
    const s = Math.sin(this.lacet);
    return { x: (ix * c + iz * s) / n, z: (-ix * s + iz * c) / n, n: Math.min(1, n) };
  }

  // Apparaitre ailleurs (convocation de l'admin, menu « Aller a », sortie d'une zone interdite).
  teleporter(x, z, rot) {
    const p = this.monde.collisions.degager(x, z);
    this.pos.x = p.x;
    this.pos.z = p.z;
    this.elanNage = null;
    if (rot !== undefined) this.rot = rot;
    this.chemin = null;
    this.elan = { x: 0, z: 0 };
    this.cible.set(p.x, this.cible.y, p.z);
  }

  // La plongee (voir plongee.js) : en mer, C / X (manette) / bouton ⬇ descendent, Espace / A / bouton ⬆ remontent. Rend la profondeur (m).
  // Le serveur valide tout (air, position, duree) : ici on ne fait que l'affichage et le mouvement.
  majPlongee(dt, enMer) {
    const touches = this.touches;
    const tm = this.tenusManette;
    const dir = (touches.has("c") || tm?.has("x") || this.plongeBtn > 0 ? 1 : 0) - (touches.has(" ") || tm?.has("a") || this.plongeBtn < 0 ? 1 : 0);
    let prof = this.profPlongee || 0;
    if (!enMer) { this.profPlongee = 0; return 0; }
    const lx = this.pos.x - OX;
    const lz = this.pos.z - OZ;
    const max = dansMerPlongee(lx, lz) ? Math.max(0, SURFACE_Y - (fondMer(lx, lz) + 0.4)) : 0;
    if (performance.now() < (this.plongeeBloquee || 0)) prof = Math.max(0, prof - 3 * dt);
    else prof += dir * (dir > 0 ? 1.6 : 2.6) * dt;
    prof = Math.max(0, Math.min(max, prof));
    this.profPlongee = prof;
    return prof;
  }

  // noyade douce : le serveur nous ramene a la surface (aucune perte d'argent)
  remonterDeForce() {
    this.profPlongee = 0;
    this.plongeeBloquee = performance.now() + 6000;
    this.y = Math.max(this.y, NIVEAU_EAU - 0.5);
  }

  sauter() {
    if (this.bloque || this.enLAir || this.mode === "nage") return;
    if (this.grind) { this.quitterGrind(4.2); this.surEnvol?.("ollie"); this.surSaut?.("ollie"); return; }
    this.vy = this.mode === "skate" ? 5.2 : 4.4;
    this.enLAir = true;
    if (this.mode === "skate") this.surEnvol?.("ollie");
    this.surSaut?.(this.mode === "skate" ? "ollie" : "saut");
  }

  // Le rail du skatepark (axe local x, comme dans le plan) : on s'y pose en retombant d'un ollie, dans son axe.
  surRail() {
    const r = this.monde.plan.rail;
    if (!r) return false;
    const c = Math.cos(r.rot);
    const s = Math.sin(r.rot);
    const dx = this.pos.x - r.x;
    const dz = this.pos.z - r.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lz) > 0.35 || Math.abs(lx) > r.l / 2 - 0.2 || this.y < 0.3 || this.y > 0.8) return false;
    const vx = this.elan.x * c - this.elan.z * s;   // vitesse le long du rail
    const vz = this.elan.x * s + this.elan.z * c;
    if (Math.abs(vx) < 1.5 || Math.abs(vz) > Math.abs(vx) * 0.8) return false;
    this.grind = { r, c, s, lx, dir: Math.sign(vx), v: Math.abs(vx), t0: performance.now() };
    this.enLAir = false;
    this.vy = 0;
    this.airVert = false;
    this.spinAuto = 0;
    this.y = 0.47;
    this.rot = Math.atan2(c * this.grind.dir, -s * this.grind.dir);
    this.surGrind?.(true);
    return true;
  }

  majGrind(dt) {
    const g = this.grind;
    g.v = Math.max(1.2, g.v - 0.35 * dt);
    g.lx += g.dir * g.v * dt;
    this.pos.x = g.r.x + g.lx * g.c;
    this.pos.z = g.r.z - g.lx * g.s;
    this.y = 0.47;
    this.vitesse = g.v;
    if (Math.abs(g.lx) > g.r.l / 2) this.quitterGrind(1.4);
  }

  quitterGrind(vy) {
    const g = this.grind;
    if (!g) return;
    this.grind = null;
    const v = g.dir * g.v;
    this.elan = { x: v * g.c, z: -v * g.s };        // l'elan continue dans l'axe du rail
    this.enLAir = true;
    this.vy = vy;
    this.surGrind?.(false, ((performance.now() - g.t0) / 1000) * g.v);
  }

  // En suivant un itineraire : si l'on n'approche plus du prochain point (un coin, un joueur sur le passage),
  // on recalcule l'itineraire depuis ici ; au troisieme echec on s'arrete, au lieu de marcher sur place sans fin.
  surveillerChemin(d) {
    const t = performance.now();
    const s = this.suivi;
    if (!s || d < s.d - 0.05) { this.suivi = { d, t, essais: s?.essais || 0 }; return; }
    if (t - s.t < 800) return;
    if (s.essais >= 2) { this.chemin = null; this.arrivee = null; this.suivi = null; this.surBloque?.(); return; }
    const fin = this.chemin[this.chemin.length - 1];
    this.allerVers(fin.x, fin.z, this.arrivee);
    this.suivi = { d: Infinity, t, essais: s.essais + 1 };
  }

  prochain() {
    if (verrouille(this)) return null;          // juste apres un passage de porte : rien ne se redeclenche (passage.js)
    let meilleur = null;
    for (const i of this.interactifs) {
      if (i.visible === false || !i.point) continue;
      const d = Math.hypot(i.point.x - this.pos.x, i.point.z - this.pos.z);
      if (d < (i.portee || 2.2) && (!meilleur || d < meilleur.d)) meilleur = { i, d };
    }
    return meilleur && meilleur.i;
  }

  // La manette, lue a chaque image : stick gauche = joystick, stick droit = camera, boutons = actions.
  lireManette(dt) {
    const g = this.manette.lire();
    this.tenusManette = g ? g.tenus : null;
    if (!g) { if (this.joyManette) { this.joy = { x: 0, y: 0 }; this.joyManette = false; } return; }
    // un panneau est ouvert (telephone, boutique, menu...) : la manette sert au panneau, l'avatar et la voiture ne bougent pas
    if (naviguerMenus(g, dt)) {
      g.appuis.clear(); g.tenus.clear();
      g.x = g.y = g.cx = g.cy = g.gaz = g.frein = 0;
      if (this.joyManette) { this.joy = { x: 0, y: 0 }; this.joyManette = false; }
      return;
    }
    if (this.pilotage) return;                    // en voiture : la conduite lit la manette elle-meme
    if (g.x || g.y) { this.joy = { x: g.x, y: g.y }; this.joyManette = true; this.chemin = null; }
    else if (this.joyManette) { this.joy = { x: 0, y: 0 }; this.joyManette = false; }
    if (!this.bloque || this.orbite) {
      this.lacet -= g.cx * 2.6 * dt;
      this.tangage = Math.min(1.35, Math.max(0.12, this.tangage + g.cy * 1.3 * dt));
    }
    if (this.visee) {                          // viser : gachette gauche ; tirer en visant : gachette droite
      this.visee.tenir(g.frein > 0.4);
      const tir = g.gaz > 0.4 && this.visee.actif;
      if (tir !== this.tirManette) { this.tirManette = tir; this.surTir?.(tir); }
    }
    if (g.tenus.has("lb")) this.distance = Math.min(20, this.distance * (1 + dt * 1.2));
    if (g.tenus.has("rb")) this.distance = Math.max(2.5, this.distance * (1 - dt * 1.2));
    const prisParSport = this.manetteSport ? this.manetteSport(g, dt) : false;
    if (!prisParSport) {
      if (g.appuis.has("a")) this.sauter();
      if (g.appuis.has("x")) this.surAction?.();
      if (g.appuis.has("b")) this.surArret?.();
      if (g.appuis.has("y")) this.surTelephone?.();
    }
    if (g.appuis.has("start")) this.surMenu?.();
    if (g.appuis.has("select")) this.surTelephone?.();
  }

  maj(dt) {
    this.lireManette(dt);
    let mx = 0;
    let mz = 0;
    const col = this.monde.collisions;
    const dansEau = col.dansLEau(this.pos.x, this.pos.z);
    if (this.mode !== "skate") this.mode = dansEau ? "nage" : "marche";
    if (this.mode === "skate" && dansEau) { this.mode = "nage"; this.grind = null; }
    const skate = this.mode === "skate";
    if (this.grind) { this.majGrind(dt); this.placerCamera(dt); return; }
    const enVol = skate && this.enLAir;
    if (!this.bloque && enVol) {
      // en l'air, en skate : gauche/droite font tourner sur soi (180, 360…) ; la course continue sur son elan
      const t = this.touches;
      const tourne = (t.has("d") || t.has("arrowright") ? 1 : 0) - (t.has("q") || t.has("a") || t.has("arrowleft") ? 1 : 0) + this.joy.x;
      const pas = tourne * 7.5 * dt;
      this.rot -= pas;
      this.spin += pas;
    } else if (!this.bloque) {
      const t = this.touches;
      const avant = t.has("z") || t.has("w") || t.has("arrowup");
      const arriere = t.has("s") || t.has("arrowdown");
      const gauche = t.has("q") || t.has("a") || t.has("arrowleft");
      const droite = t.has("d") || t.has("arrowright");
      const ix = (droite ? 1 : 0) - (gauche ? 1 : 0) + this.joy.x;
      const iz = (arriere ? 1 : 0) - (avant ? 1 : 0) + this.joy.y;
      const n = Math.hypot(ix, iz);
      const base = this.mode === "nage" ? NAGE : this.mode === "skate" ? SKATE : t.has("shift") && !this.fatigue ? COURSE : VITESSE;
      const patauge = this.mode === "marche" && col.hauteur(this.pos.x, this.pos.z) < NIVEAU_EAU - 0.05 ? 0.72 : 1;    // dans l'eau jusqu'aux genoux : on avance moins vite
      if (n > 0.08) {
        this.chemin = null;
        const clavier = avant || arriere || gauche || droite;
        const v = (!clavier && this.mode === "marche" ? allure(Math.min(this.fatigue ? 0.7 : 1, n)) : base * Math.min(1, n)) * this.turbo * this.frein * patauge * (this.visee?.actif ? 1 - (1 - this.visee.marche) * this.visee.t : 1);
        const c = Math.cos(this.lacet);
        const s = Math.sin(this.lacet);
        mx = ((ix * c + iz * s) / n) * v;
        mz = ((-ix * s + iz * c) / n) * v;
      } else if (this.chemin) {
        const p = this.chemin[0];
        const dx = p.x - this.pos.x;
        const dz = p.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.18) {
          this.chemin.shift();
          this.suivi = null;
          if (!this.chemin.length) {
            this.chemin = null;
            const action = this.arrivee;
            this.arrivee = null;
            action?.();
          }
        } else {
          const v = (this.mode === "nage" ? NAGE : VITESSE * 1.15) * this.turbo;
          mx = (dx / d) * v;
          mz = (dz / d) * v;
          this.surveillerChemin(d);
        }
      }
    }
    // en skate on glisse : l'elan suit la commande, doucement (et ne change pas en l'air)
    if (skate) {
      if (!this.enLAir) {
        const k = 1 - Math.exp(-dt * (mx || mz ? 2.2 : 0.8));
        this.elan.x += (mx - this.elan.x) * k;
        this.elan.z += (mz - this.elan.z) * k;
        // la camera suit le skateur par derriere : « avant » reste toujours devant la planche
        if (Math.hypot(this.elan.x, this.elan.z) > 2.5) {
          let d = Math.atan2(-this.elan.x, -this.elan.z) - this.lacet;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          this.lacet += d * Math.min(1, dt * 1.6);
        }
      }
      mx = this.airVert ? 0 : this.elan.x;
      mz = this.airVert ? 0 : this.elan.z;
    }
    // dans l'eau on glisse : on prend de l'elan en quelques brasses, et on continue sur sa lancee en s'arretant
    if (this.mode === "nage") {
      const e = this.elanNage || (this.elanNage = { x: 0, z: 0 });
      const k = 1 - Math.exp(-dt * (mx || mz ? 1.6 : 0.9));
      e.x += (mx - e.x) * k;
      e.z += (mz - e.z) * k;
      if (Math.hypot(e.x, e.z) < 0.03) { e.x = 0; e.z = 0; }
      mx = e.x;
      mz = e.z;
    } else if (this.elanNage) this.elanNage = null;
    const avantX = this.pos.x;
    const avantZ = this.pos.z;
    if (mx || mz) {
      col.deplacer(this.pos, mx * dt, mz * dt);
      // on pousse sans bouger d'un millimetre, et l'on est vraiment coince (aucun petit pas possible, dans aucune
      // direction : un creux entre deux meubles) : on se remet sur la case libre la plus proche
      if (Math.hypot(this.pos.x - avantX, this.pos.z - avantZ) < 0.001 && !enVol) {
        this.immobile = (this.immobile || 0) + dt;
        if (this.immobile > 0.5 && col.coince(this.pos.x, this.pos.z)) {
          const q = col.caseLibreProche(this.pos.x, this.pos.z);
          this.pos.x = q.x;
          this.pos.z = q.z;
          this.immobile = 0;
        }
      } else this.immobile = 0;
      if (skate && Math.hypot(this.pos.x - avantX - mx * dt, this.pos.z - avantZ - mz * dt) > 0.02) this.elan = { x: 0, z: 0 };
      if (!enVol) {
        // en visee, le personnage regarde ou regarde le viseur (le regard de la camera), pas ou il marche
        const voulu = this.visee?.actif && this.mode === "marche" ? this.lacet + Math.PI : Math.atan2(mx, mz);
        let d = voulu - this.rot;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.rot += d * Math.min(1, dt * (skate ? 6 : this.mode === "nage" ? 4 : 12));
      }
    }
    // demi-tour automatique pendant un air de rampe : on redescend face a la pente
    if (this.spinAuto) {
      const pas = Math.sign(this.spinAuto) * Math.min(Math.abs(this.spinAuto), 6 * dt);
      this.rot += pas;
      this.spinAuto -= pas;
    }
    this.vitesse = dt > 0 ? Math.hypot(this.pos.x - avantX, this.pos.z - avantZ) / dt : 0;
    // hauteur : rampes et estrades, saut, eau
    // a la nage on flotte sur l'eau : la piscine d'une maison a son niveau, la mer et la lagune suivent la houle visible
    // (l'eau de Solera est dans un sous-monde de la villa : col.autre(x, z) ; sans lui « col.eaux » est vide, on ne plongeait plus du tout)
    const colEau = col.autre?.(this.pos.x, this.pos.z) || col;
    const niveauPiscine = colEau.blocs?.niveauEau?.(this.pos.x, this.pos.z);
    const surfaceMer = niveauPiscine == null && colEau.eaux.some((w) => this.pos.x > w.x0 && this.pos.x < w.x1 && this.pos.z > w.z0 && this.pos.z < w.z1);
    let sol = this.mode === "nage" ? (surfaceMer ? NIVEAU_EAU + houle(this.pos.x, this.pos.z, tempsEau.t) - 0.35 : (niveauPiscine ?? 0) - 0.95) : col.hauteur(this.pos.x, this.pos.z);
    sol -= this.majPlongee(dt, this.mode === "nage" && surfaceMer);
    if (this.enLAir) {
      this.vy -= GRAVITE * dt;
      this.y += this.vy * dt;
      if (this.vy > 0 && this.y < sol) this.y = sol;   // en montant on reste au-dessus de la rampe
      if (skate && this.vy < 0 && this.surRail()) { this.placerCamera(dt); return; }
      if (this.vy <= 0 && this.y <= sol) {             // on n'atterrit qu'en redescendant
        this.y = sol;
        this.enLAir = false;
        this.vy = 0;
        this.airVert = false;
        this.spinAuto = 0;
        const spin = this.spin;
        this.spin = 0;
        if (skate) this.surAtterrissage?.(spin);
      }
    } else {
      const avantY = this.y;
      const v = Math.hypot(mx, mz);
      if (skate && v > 3.2 && sol > 0.45) {
        // le mur d'un quarter : envol vertical, on retombe sur la rampe dans l'autre sens
        const pente = (col.hauteur(this.pos.x + (mx / v) * 0.3, this.pos.z + (mz / v) * 0.3) - sol) / 0.3;
        if (pente > 1.4) {
          this.enLAir = true;
          this.airVert = true;
          this.y = Math.max(this.y, sol);
          this.vy = Math.min(8, Math.max(5.5, v * 1.1));   // un vrai air, meme en arrivant doucement
          this.elan = { x: -this.elan.x * 0.85, z: -this.elan.z * 0.85 };
          this.spinAuto = Math.PI;
          this.spin = 0;
          this.surEnvol?.("rampe");
        }
      }
      if (!this.enLAir && skate && sol < this.y - 0.12 && this.vitesse > 2 && this.vyPente > -0.3) {
        // la bosse s'arrete sous la planche : on s'envole avec la vitesse de la pente
        // (pas en descendant une rampe : le sol y descend aussi vite que nous)
        this.enLAir = true;
        this.vy = Math.max(0.8, this.vyPente * 1.25 + 0.8);
        this.spin = 0;
        this.surEnvol?.("bosse");
      }
      if (!this.enLAir) this.y += (sol - this.y) * Math.min(1, dt * (this.mode === "nage" ? 4 : 14));
      this.vyPente = dt > 0 ? (this.y - avantY) / dt : 0;
    }
    this.placerCamera(dt);
  }

  placerCamera(dt) {
    const k = 1 - Math.exp(-dt * 8);
    this.cible.x += (this.pos.x - this.cible.x) * k;
    this.cible.z += (this.pos.z - this.cible.z) * k;
    // (a la nage la cible ne descend pas sous 0 : en plongee elle suit le plongeur, sinon la camera restait AU-DESSUS de l'eau et ne voyait que la surface)
    const basCible = this.mode === "nage" && (this.profPlongee || 0) > 0.05 ? this.y : Math.max(this.y, 0);
    this.cible.y += (basCible + 1.25 - this.cible.y) * k;
    if (this.vueLibre) return;
    // la camera veut etre a « distance » ; un mur sur le chemin la rapproche (sans a-coup)
    // la visee : la camera se rapproche, passe par-dessus l'epaule droite, et le recul fait monter le viseur (voir viseur.js)
    const vz = this.visee?.actif ? this.visee.t : 0;
    const tang = this.tangage - (vz ? this.visee.recul : 0);
    const dist = vz ? this.distance + (this.visee.distance - this.distance) * vz : this.distance;
    const horiz = Math.cos(tang);
    const voulue = new Vector3(Math.sin(this.lacet) * horiz, Math.sin(tang), Math.cos(this.lacet) * horiz);
    const loin = this.cible.clone().addScaledVector(voulue, dist);
    const f = this.monde.obstruction ? this.monde.obstruction(this.cible, loin) : 1;
    // (collé à un mur, la caméra peut se rapprocher jusqu'à la tête du joueur : un minimum de 1,6 m la mettait DANS le mur,
    // d'où l'écran d'une seule couleur ; l'avatar s'efface alors, pour ne pas boucher la vue)
    const possible = Math.max(0.3, dist * f - 0.35);
    this.distanceVue += (possible - this.distanceVue) * (possible < this.distanceVue ? 1 : 1 - Math.exp(-dt * 3));
    this.camera.position.copy(this.cible).addScaledVector(voulue, this.distanceVue);
    // en plongee la camera reste SOUS la surface (plafond a 0,5 m sous l'eau) tant que le plongeur est a plus de 1,2 m de fond : on voit le fond, les poissons, le plongeur
    if (this.mode === "nage" && (this.profPlongee || 0) > 1.2) this.camera.position.y = Math.min(this.camera.position.y, NIVEAU_EAU - 0.5);
    this.camTresPres = this.distanceVue < 1.1;
    if (vz) {      // par-dessus l'epaule droite : on decale la camera ET ce qu'elle regarde (le viseur reste parallele au regard du personnage)
      const cote = this.visee.epaule * vz;
      const dx = Math.cos(this.lacet) * cote; const dz = -Math.sin(this.lacet) * cote;
      this.camera.position.x += dx; this.camera.position.z += dz; this.camera.position.y += this.visee.epauleHaut * vz;
      this.camera.lookAt(this.cible.x + dx, this.cible.y, this.cible.z + dz);
    } else this.camera.lookAt(this.cible);
    if (this.relevement) this.camera.rotateX(this.relevement);   // telephone en hauteur (voir principal.js)
    this.cadrer();
  }

  // Cadrer l'avatar entier (des pieds au haut de la tete) dans une bande de l'ecran : l'editeur d'avatar sur
  // telephone, ou le tiroir de reglages couvre le bas. « cadrage() » rend { haut, bas } en pixels et la hauteur
  // a montrer (m). On zoome (camera.zoom) et on decale l'image (setViewOffset) : l'avatar remplit la bande,
  // quelle que soit la distance de la camera (un mur peut la rapprocher) ou l'angle choisi au doigt.
  cadrer() {
    const cam = this.camera;
    const r = this.cadrage?.();
    if (!r) {
      if (this.cadre) {
        this.cadre = false;
        cam.zoom = 1;
        cam.clearViewOffset();
        cam.updateProjectionMatrix();
      }
      return;
    }
    cam.zoom = 1;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const pied = this.pointEcran.set(this.pos.x, this.y, this.pos.z).project(cam);
    const [px, py] = [pied.x, pied.y];
    const tete = this.pointEcran.set(this.pos.x, this.y + r.hauteur, this.pos.z).project(cam);
    const W = innerWidth;
    const H = innerHeight;
    // la bande, en coordonnees de l'ecran (-1 en bas / a gauche, 1 en haut / a droite)
    const nh = 1 - (2 * r.haut) / H;
    const nb = 1 - (2 * r.bas) / H;
    const cx = r.gauche === undefined ? 0 : (r.gauche + r.droite) / W - 1;
    const z = Math.min(4, Math.max(0.35, ((r.remplissage || 0.86) * (nh - nb)) / Math.max(0.05, tete.y - py)));
    const dy = (nh + nb) / 2 - (z * (tete.y + py)) / 2;
    const dx = cx - (z * (tete.x + px)) / 2;
    cam.zoom = z;
    cam.setViewOffset(W, H, (-dx * W) / 2, (dy * H) / 2, W, H);
    cam.updateProjectionMatrix();
    this.cadre = true;
  }
}
