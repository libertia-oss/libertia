// Le Rubik's cube de la salle de jeux, en grand : plastique noir aux aretes arrondies, autocollants
// brillants, faces qu'on tourne en glissant le doigt. La logique (lib/jeux/rubik.js) est la meme que
// celle du serveur, qui rejoue le melange et les coups avant d'accepter un temps.
import {
  AmbientLight, Box3, Color, DirectionalLight, Group, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Raycaster,
  Scene, Shape, ShapeGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { COUPS, cubeResolu, estResolu, lireCoup, tourner } from "../lib/jeux/rubik.js";
import { h } from "./interface.js";

// Couleurs officielles (schema occidental) : blanc en haut, jaune en bas, vert devant, bleu derriere.
const COULEURS = { U: "#FFFFFF", D: "#FFD500", F: "#009E60", B: "#0051BA", R: "#C41E3A", L: "#FF5800" };
const AXES = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) };
const INDICE = { x: 0, y: 1, z: 2 };
const minutes = (ms) => { const s = ms / 1000; return s >= 60 ? `${Math.floor(s / 60)} min ${(s % 60).toFixed(1).padStart(4, "0")} s` : `${s.toFixed(2)} s`; };

function autocollant() {
  const s = new Shape();
  const c = 0.41;
  const r = 0.09;
  s.moveTo(-c + r, -c);
  s.lineTo(c - r, -c); s.quadraticCurveTo(c, -c, c, -c + r);
  s.lineTo(c, c - r); s.quadraticCurveTo(c, c, c - r, c);
  s.lineTo(-c + r, c); s.quadraticCurveTo(-c, c, -c, c - r);
  s.lineTo(-c, -c + r); s.quadraticCurveTo(-c, -c, -c + r, -c);
  return new ShapeGeometry(s, 6);
}

export function ouvrirRubik(moteur) {
  const renderer = moteur.renderer;
  const scene = new Scene();
  scene.background = new Color("#0B1D38");
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new AmbientLight("#ffffff", 0.35));
  const lumiere = new DirectionalLight("#ffffff", 1.4);
  lumiere.position.set(4, 8, 6);
  scene.add(lumiere);
  const camera = new PerspectiveCamera(34, 1, 0.1, 100);
  // Le cube doit tenir dans l'ecran, meme etroit (telephone en hauteur) : on recule selon la forme.
  const taille0 = renderer.getSize(new Vector2());
  const orbite = { lacet: 0.62, tangage: 0.52, distance: Math.max(9.5, 9.2 / Math.max(0.3, taille0.x / taille0.y)) };

  // ---------- le cube ----------
  const logique = cubeResolu();
  const cube = new Group();
  scene.add(cube);
  const corpsGeo = new RoundedBoxGeometry(0.97, 0.97, 0.97, 4, 0.1);
  const plastique = new MeshStandardMaterial({ color: "#111214", roughness: 0.38, metalness: 0.05 });
  const stickerGeo = autocollant();
  const mats = Object.fromEntries(Object.entries(COULEURS).map(([f, c]) => [f, new MeshStandardMaterial({ color: c, roughness: 0.22, metalness: 0.0, envMapIntensity: 0.9 })]));
  const meshes = new Map();
  const stickers = [];
  for (const q of logique) {
    const g = new Group();
    g.position.set(...q.p);
    g.add(new Mesh(corpsGeo, plastique));
    for (const a of q.a) {
      const s = new Mesh(stickerGeo, mats[a.c]);
      const n = new Vector3(...a.n);
      s.position.copy(n).multiplyScalar(0.487);
      s.lookAt(n.clone().multiplyScalar(2));
      s.userData = { cubie: q.id, normale: n.clone() };
      g.add(s);
      stickers.push(s);
    }
    g.userData.id = q.id;
    cube.add(g);
    meshes.set(q.id, g);
  }

  // ---------- etat de la partie ----------
  const etat = { melange: null, debut: 0, coups: [], fini: false, file: [], anim: null, envoye: false };
  const pivot = new Group();
  scene.add(pivot);

  function nomDuCoup(c) {
    for (const [lettre, [axe, couche, sens]] of Object.entries(COUPS)) {
      if (axe === c.axe && couche === c.couche) return c.sens === sens ? lettre : `${lettre}'`;
    }
    return null;
  }

  // Un coup : on range les cubies de la couche dans un pivot, on le fait tourner, puis on les repose.
  function lancer(coup, duree) {
    const c = typeof coup === "string" ? lireCoup(coup) : coup;
    const i = INDICE[c.axe];
    const ids = logique.filter((q) => q.p[i] === c.couche).map((q) => q.id);
    pivot.rotation.set(0, 0, 0);
    pivot.updateMatrixWorld();
    for (const id of ids) pivot.attach(meshes.get(id));
    etat.anim = { c, ids, t: 0, duree, angle: (Math.PI / 2) * c.sens * c.fois };
  }

  function finirAnim() {
    const { c, ids } = etat.anim;
    pivot.rotation.set(0, 0, 0);
    pivot.rotateOnAxis(AXES[c.axe], etat.anim.angle);
    pivot.updateMatrixWorld();
    for (const id of ids) {
      const g = meshes.get(id);
      cube.attach(g);
      // on recale exactement (aucune derive apres des centaines de coups)
      g.position.set(Math.round(g.position.x), Math.round(g.position.y), Math.round(g.position.z));
      const m = new Matrix4().makeRotationFromQuaternion(g.quaternion);
      m.elements = m.elements.map((v) => Math.round(v));
      g.quaternion.setFromRotationMatrix(m);
    }
    tourner(logique, c);
    etat.anim = null;
  }

  function jouer(coup, parUtilisateur = true) {
    etat.file.push({ coup, parUtilisateur });
  }

  // ---------- interface ----------
  const chrono = h("div", { class: "chrono", texte: "0.00 s" });
  const infos = h("div", { class: "partie-info", texte: "Mélangez, puis résolvez : le chrono part au premier coup." });
  const boutonMelange = h("button", { class: "b b-plein", type: "button", texte: "Mélanger" });
  const hud = h("div", {},
    h("div", { class: "partie" }, chrono, infos),
    h("div", { class: "partie-bas" },
      boutonMelange,
      h("button", { class: "b", type: "button", texte: "Cube neuf", onclick: () => neuf() }),
      h("button", { class: "b", type: "button", texte: "Classement", onclick: () => moteur.ouvrirModule("classements") }),
      h("button", { class: "b", type: "button", texte: "Quitter", onclick: () => quitter() })));
  moteur.ui.hud.append(hud);
  moteur.ui.hud.classList.add("mode-rubik", "en-partie");
  const cachees = [...moteur.ui.hud.children].filter((e) => e !== hud && !e.classList.contains("panneau"));
  cachees.forEach((e) => { e.dataset.cacheRubik = e.hidden ? "1" : ""; e.hidden = true; });
  moteur.controles.bloque = true;

  function neuf() {
    if (etat.anim || etat.file.length) return;
    const ref = cubeResolu();
    for (const q of logique) { const r = ref[q.id]; q.p = r.p; q.a = r.a; }
    for (const q of logique) {
      const g = meshes.get(q.id);
      g.position.set(...q.p);
      g.quaternion.identity();
    }
    Object.assign(etat, { melange: null, debut: 0, coups: [], fini: false, envoye: false });
    chrono.textContent = "0.00 s";
    infos.textContent = "Cube neuf. Mélangez pour lancer un défi chronométré.";
  }

  boutonMelange.addEventListener("click", async () => {
    if (etat.anim || etat.file.length) return;
    boutonMelange.disabled = true;
    const r = await moteur.api("/api/villa/rubik");
    boutonMelange.disabled = false;
    if (!r.ok) { infos.textContent = r.message || "Mélange impossible."; return; }
    neuf();
    etat.melange = r;
    etat.enMelange = true;
    for (const m of r.melange) jouer(m, false);
    infos.textContent = "Mélange en cours…";
  });

  async function resolu() {
    etat.fini = true;
    const duree = Math.round(performance.now() - etat.debut);
    chrono.textContent = minutes(duree);
    infos.textContent = `Résolu en ${etat.coups.length} coups ! Vérification par le serveur…`;
    const r = await moteur.api("/api/villa/rubik", { method: "POST", body: JSON.stringify({ id: etat.melange.id, coups: etat.coups, duree_ms: duree }) });
    if (!r.ok) { infos.textContent = r.message || "Temps refusé."; return; }
    infos.textContent = r.record ? `Nouveau record personnel : ${minutes(r.duree_ms)} !` : `Temps validé. Votre record : ${minutes(r.meilleur_ms)}.`;
    moteur.reseau.envoyer({ t: "dit", texte: `J’ai résolu le Rubik’s cube en ${minutes(r.duree_ms)} (${r.coups} coups) !` });
  }

  // ---------- souris et doigts ----------
  const el = renderer.domElement;
  const ray = new Raycaster();
  let prise = null;
  const ndc = (e) => {
    const r = el.getBoundingClientRect();
    return new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  // en pixels (y vers le bas), comme le geste : en coordonnees normalisees, l'ecran d'un telephone est
  // ecrase en largeur et les directions penchent.
  const ecran = (v) => {
    const q = v.clone().project(camera);
    const r = el.getBoundingClientRect();
    return new Vector2(((q.x + 1) / 2) * r.width, ((1 - q.y) / 2) * r.height);
  };
  // On vise le cube entier (une boite de 3 x 3 x 3), pas seulement les autocollants : un glisse qui
  // part du bord noir d'un petit cube doit tourner la face, pas la camera.
  const boite = new Box3(new Vector3(-1.49, -1.49, -1.49), new Vector3(1.49, 1.49, 1.49));
  const bas = (e) => {
    el.setPointerCapture?.(e.pointerId);
    ray.setFromCamera(ndc(e), camera);
    const point = ray.ray.intersectBox(boite, new Vector3());
    prise = { x: e.clientX, y: e.clientY, point, fait: false };
  };
  const bouge = (e) => {
    if (!prise || prise.fait) return;
    const dx = e.clientX - prise.x;
    const dy = e.clientY - prise.y;
    if (!prise.point) {
      orbite.lacet -= dx * 0.008;
      orbite.tangage = Math.max(-1.3, Math.min(1.3, orbite.tangage + dy * 0.008));
      prise.x = e.clientX;
      prise.y = e.clientY;
      return;
    }
    // un geste fait pendant qu'une face tourne encore attend son tour (comme au clavier)
    if (Math.hypot(dx, dy) < 14 || etat.enMelange) return;
    // la face touchee : l'axe ou le point est le plus loin du centre
    const p = prise.point;
    const i = [0, 1, 2].reduce((m, k) => (Math.abs(p.getComponent(k)) > Math.abs(p.getComponent(m)) ? k : m), 0);
    // Parmi les deux axes couches dans cette face, on garde la rotation qui fait partir le point
    // sous le doigt dans le sens du geste (vitesse = axe x point, vue a l'ecran).
    const drag = new Vector2(dx, dy).normalize();
    let meilleur = null;
    for (const axe of ["x", "y", "z"]) {
      if (INDICE[axe] === i) continue;
      const v = new Vector3().crossVectors(AXES[axe], p).multiplyScalar(0.05);
      const score = ecran(p.clone().add(v)).sub(ecran(p)).normalize().dot(drag);
      if (!meilleur || Math.abs(score) > Math.abs(meilleur.score)) meilleur = { axe, score };
    }
    const { axe } = meilleur;
    const sens = meilleur.score > 0 ? 1 : -1;
    const couche = Math.round(Math.max(-1, Math.min(1, p[axe])));
    prise.fait = true;
    jouer({ axe, couche, sens, fois: 1 });
  };
  const haut = () => { prise = null; };
  el.addEventListener("pointerdown", bas);
  el.addEventListener("pointermove", bouge);
  el.addEventListener("pointerup", haut);
  el.addEventListener("pointercancel", haut);
  const molette = (e) => { e.preventDefault(); orbite.distance = Math.max(6, Math.min(24, orbite.distance * (1 + Math.sign(e.deltaY) * 0.08))); };
  el.addEventListener("wheel", molette, { passive: false });
  const clavier = (e) => {
    if (e.target.closest?.("input, textarea")) return;
    const lettre = e.key.toUpperCase();
    if (e.key === "Escape") { quitter(); return; }
    if (!COUPS[lettre] || etat.enMelange) return;
    e.preventDefault();
    jouer(lireCoup(e.shiftKey ? `${lettre}'` : lettre));
  };
  addEventListener("keydown", clavier);

  function quitter() {
    el.removeEventListener("pointerdown", bas);
    el.removeEventListener("pointermove", bouge);
    el.removeEventListener("pointerup", haut);
    el.removeEventListener("pointercancel", haut);
    el.removeEventListener("wheel", molette);
    removeEventListener("keydown", clavier);
    hud.remove();
    cachees.forEach((e) => { e.hidden = e.dataset.cacheRubik === "1"; });
    moteur.ui.hud.classList.remove("mode-rubik", "en-partie");
    moteur.controles.bloque = false;
    moteur.modeSpecial = null;
    scene.environment.dispose();
    pmrem.dispose();
  }

  // ---------- chaque image ----------
  moteur.modeSpecial = {
    etat, camera, stickers, // lisibles par les bancs d'essai
    maj(dt) {
      if (!etat.anim && etat.file.length) {
        const { coup, parUtilisateur } = etat.file.shift();
        const c = typeof coup === "string" ? lireCoup(coup) : coup;
        if (parUtilisateur && etat.melange && !etat.fini) {
          if (!etat.debut) etat.debut = performance.now();
          etat.coups.push(nomDuCoup(c));
        }
        lancer(c, parUtilisateur ? 0.16 : 0.07);
      }
      if (etat.anim) {
        etat.anim.t = Math.min(1, etat.anim.t + dt / etat.anim.duree);
        const k = etat.anim.t < 1 ? 1 - (1 - etat.anim.t) ** 3 : 1;
        pivot.rotation.set(0, 0, 0);
        pivot.rotateOnAxis(AXES[etat.anim.c.axe], etat.anim.angle * k);
        if (etat.anim.t >= 1) {
          finirAnim();
          if (etat.enMelange && !etat.file.length) {
            etat.enMelange = false;
            infos.textContent = "À vous ! Le chrono part au premier coup.";
          } else if (etat.melange && etat.debut && !etat.fini && estResolu(logique)) resolu();
        }
      }
      if (etat.debut && !etat.fini) chrono.textContent = minutes(performance.now() - etat.debut);
      // camera en orbite
      const taille = renderer.getSize(new Vector2());
      camera.aspect = taille.x / taille.y;
      camera.updateProjectionMatrix();
      camera.position.set(
        Math.sin(orbite.lacet) * Math.cos(orbite.tangage) * orbite.distance,
        Math.sin(orbite.tangage) * orbite.distance,
        Math.cos(orbite.lacet) * Math.cos(orbite.tangage) * orbite.distance,
      );
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    },
  };
  moteur.ui.toast("Rubik’s cube", moteur.telephone ? "Glissez sur une face pour la tourner ; à côté du cube pour le faire pivoter." : "Glissez sur une face pour la tourner ; à côté pour pivoter. Clavier : U D L R F B (Maj = sens inverse).", 5000);
}
