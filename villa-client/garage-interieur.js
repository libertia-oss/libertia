// L'INTERIEUR des garages, facon GTA : on entre dans SON garage (a pied, touche E sur l'arche ; ou en y rangeant sa voiture), on voit ses
// voitures alignees sous les neons, on passe de l'une a l'autre (fleches, boutons, glisser du doigt), et « Prendre » la sort : la porte
// s'ouvre, on se retrouve au volant devant l'entree. Le serveur decide toujours (villa-serveur/ville-garages.js : garage-sortir). Le
// rendu de l'interieur est une petite scene a part (son propre canvas, ferme a la sortie : rien ne reste en memoire). L'interface
// est faite de vrais boutons (clavier, tactile, manette) ; styles dans site/assets/villa/villa.css (.garage-int).
import {
  AmbientLight, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight, RepeatWrapping, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from "three";
import * as Vie from "../lib/jeux/vie.js";
import { creerVehicule } from "./conduite.js";
import { h } from "./interface.js";

let ouvert = null;                    // l'interieur ouvert : { fermer }

// la disposition des places : une rangee de 3 au plus, deux rangees au-dela ; le nez des voitures vers la porte (+z)
function disposition(n) {
  const colonnes = n <= 3 ? Math.max(1, n) : Math.ceil(n / 2);
  const rangees = n <= 3 ? 1 : 2;
  const ecart = 4.2; const profondeur = 7;
  const places = [];
  for (let i = 0; i < n; i++) places.push({ x: ((i % colonnes) - (colonnes - 1) / 2) * ecart, z: (Math.floor(i / colonnes) - (rangees - 1) / 2) * profondeur });
  return { places, largeur: colonnes * ecart + 3, longueur: rangees * profondeur + 6 };
}

// un sol de beton poli avec des joints, dessine une fois (texture repetee)
function textureSol() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#4A4F57"; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { const v = 60 + Math.random() * 30; g.fillStyle = `rgba(${v},${v + 4},${v + 10},0.25)`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  g.fillStyle = "rgba(20,22,26,0.5)"; g.fillRect(0, 0, 128, 2); g.fillRect(0, 0, 2, 128);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

function construire(g) {
  const scene = new Scene();
  scene.background = new Color("#07090D");
  const { places, largeur, longueur } = disposition(g.places);
  const H = 4;
  const sol = textureSol();
  sol.repeat.set(largeur / 3, longueur / 3);
  const matSol = new MeshStandardMaterial({ map: sol, roughness: 0.35, metalness: 0.25 });
  const plancher = new Mesh(new PlaneGeometry(largeur, longueur), matSol);
  plancher.rotation.x = -Math.PI / 2;
  scene.add(plancher);
  // les murs : bas peint (bande de couleur), haut clair ; le mur du fond porte le nom du garage en lettres lumineuses
  const murBas = new MeshStandardMaterial({ color: "#1F2937", roughness: 0.8 });
  const murHaut = new MeshStandardMaterial({ color: "#D6DAE0", roughness: 0.9 });
  const bande = new MeshBasicMaterial({ color: "#F59E0B" });
  const mur = (l, x, z, ry) => {
    const bas = new Mesh(new PlaneGeometry(l, 1.2), murBas); bas.position.set(x, 0.6, z); bas.rotation.y = ry;
    const haut = new Mesh(new PlaneGeometry(l, H - 1.2), murHaut); haut.position.set(x, 1.2 + (H - 1.2) / 2, z); haut.rotation.y = ry;
    const ligne = new Mesh(new PlaneGeometry(l, 0.12), bande); ligne.position.set(x, 1.26, z); ligne.rotation.y = ry;
    ligne.position.addScaledVector(new Vector3(Math.sin(ry), 0, Math.cos(ry)), 0.01);
    scene.add(bas, haut, ligne);
  };
  mur(largeur, 0, -longueur / 2, 0);
  mur(longueur, -largeur / 2, 0, Math.PI / 2);
  mur(longueur, largeur / 2, 0, -Math.PI / 2);
  const plafond = new Mesh(new PlaneGeometry(largeur, longueur), new MeshStandardMaterial({ color: "#2A2F37", side: 2 }));
  plafond.rotation.x = Math.PI / 2; plafond.position.y = H;
  scene.add(plafond);
  // la porte basculante (cote +z), qui s'ouvre quand on sort
  const porte = new Mesh(new BoxGeometry(Math.min(largeur - 1, 6), H - 0.3, 0.12), new MeshStandardMaterial({ color: "#9CA3AF", roughness: 0.5, metalness: 0.6 }));
  porte.position.set(0, (H - 0.3) / 2, longueur / 2);
  scene.add(porte);
  for (let k = 0; k < 8; k++) { const r = new Mesh(new BoxGeometry(Math.min(largeur - 1, 6), 0.04, 0.14), new MeshStandardMaterial({ color: "#6B7280" })); r.position.set(0, 0.4 + k * 0.45, -0.01); porte.add(r); }
  // l'etabli, les pneus empiles, l'extincteur : un garage habite
  const etabli = new Mesh(new BoxGeometry(2.4, 0.95, 0.7), new MeshStandardMaterial({ color: "#7C4A26", roughness: 0.8 }));
  etabli.position.set(-largeur / 2 + 1.4, 0.48, -longueur / 2 + 0.5);
  scene.add(etabli);
  for (let k = 0; k < 3; k++) { const p = new Mesh(new CylinderGeometry(0.36, 0.36, 0.25, 16), new MeshStandardMaterial({ color: "#111317", roughness: 0.9 })); p.position.set(largeur / 2 - 0.7, 0.13 + k * 0.26, -longueur / 2 + 0.7); scene.add(p); }
  const ext = new Mesh(new CylinderGeometry(0.1, 0.1, 0.55, 10), new MeshStandardMaterial({ color: "#DC2626", roughness: 0.4 }));
  ext.position.set(largeur / 2 - 0.25, 0.9, longueur / 2 - 1.2);
  scene.add(ext);
  // les places : lignes jaunes, numero au sol, la voiture (nez vers la porte)
  const ligne = new MeshBasicMaterial({ color: "#FACC15" });
  const voitures = [];
  places.forEach((p, i) => {
    for (const dx of [-2, 2]) { const l = new Mesh(new BoxGeometry(0.1, 0.02, 5.6), ligne); l.position.set(p.x + dx, 0.02, p.z); scene.add(l); }
    const type = g.rangees[i];
    if (!type) { voitures.push(null); return; }
    const v = creerVehicule(type, i % 2 ? "#E5E7EB" : "#2D9CF6");
    v.position.set(p.x, 0, p.z);
    scene.add(v);
    voitures.push(v);
  });
  // la lumiere : un neon par colonne de places, une lumiere douce d'ambiance
  scene.add(new HemisphereLight("#F8FAFC", "#1F2430", 0.75), new AmbientLight("#FFFFFF", 0.22));
  const neon = new MeshBasicMaterial({ color: "#FFFFFF" });
  for (const x of [...new Set(places.map((p) => p.x))]) {
    const n = new Mesh(new BoxGeometry(0.18, 0.06, longueur - 2), neon); n.position.set(x, H - 0.05, 0); scene.add(n);
    const pl = new PointLight("#FFF4DE", 18, 14, 1.5); pl.position.set(x, H - 0.4, 0); scene.add(pl);
  }
  const soleil = new DirectionalLight("#FFFFFF", 0.3); soleil.position.set(3, 6, 8); scene.add(soleil);
  return { scene, places, voitures, porte, longueur, largeur, H };
}

// gv : le GaragesVille ; g : le garage ({ gid, nom, places, rangees }) ; selection : la place montree d'abord
export function ouvrirInterieur(gv, g, { selection = 0, arrivee = false } = {}) {
  fermerInterieur();
  const m = gv.m;
  const canvas = h("canvas", { class: "garage-int-vue", "aria-hidden": "true" });
  const titre = h("h2", { texte: `🅿️ ${g.nom}` });
  const nom = h("p", { class: "garage-int-nom", role: "status", "aria-live": "polite" });
  const prendre = h("button", { class: "b b-plein", type: "button", texte: "🚗 Prendre et sortir (E)" });
  const prec = h("button", { class: "b", type: "button", "aria-label": "Voiture précédente", texte: "◀" });
  const suiv = h("button", { class: "b", type: "button", "aria-label": "Voiture suivante", texte: "▶" });
  const pied = h("button", { class: "b", type: "button", texte: "🚶 Sortir à pied (Échap)" });
  const gerer = h("button", { class: "b", type: "button", texte: "⚙️ Gérer mes garages" });
  const el = h("div", { class: "garage-int", role: "dialog", "aria-modal": "true", "aria-label": `Intérieur : ${g.nom}`, tabindex: "-1" },
    canvas,
    h("div", { class: "garage-int-haut" }, titre, h("p", { class: "note", texte: `${g.rangees.length}/${g.places} places occupées. Rangez une voiture : entrez doucement sous l’arche au volant.` })),
    h("div", { class: "garage-int-bas" }, nom, h("div", { class: "rangee" }, prec, prendre, suiv), h("div", { class: "rangee" }, pied, gerer)));
  m.ui.hud.append(el);
  let rendu;
  let construit;
  try {
    rendu = new WebGLRenderer({ canvas, antialias: !m.telephone, alpha: false });
    rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, m.telephone ? 1.5 : 2));
    construit = construire(g);
  } catch (e) {
    console.warn("garage", e);
    el.remove();
    gv.menu(g.gid);
    return;
  }
  const { scene, places, voitures, porte, longueur } = construit;
  const camera = new PerspectiveCamera(50, 1, 0.1, 80);
  const occupees = places.map((_, i) => i).filter((i) => voitures[i]);
  let k = Math.max(0, occupees.indexOf(selection));
  const cam = { pos: new Vector3(0, 2.2, longueur / 2 - 1), vise: new Vector3(0, 0.8, 0) };
  let sortie = 0;                     // > 0 : la porte s'ouvre, on sort
  let actif = true;
  try { m.controles.bloque = true; } catch { /* sans controles */ }
  const taille = () => { const w = window.innerWidth; const ht = window.innerHeight; rendu.setSize(w, ht, false); camera.aspect = w / ht; camera.updateProjectionMatrix(); };
  taille();
  window.addEventListener("resize", taille);
  const montrer = () => {
    const i = occupees[k];
    const type = i !== undefined ? g.rangees[i] : null;
    const d = type && Vie.VEHICULES[type];
    nom.textContent = d ? `${d.emoji} ${d.nom} · place ${i + 1}` : "Le garage est vide.";
    prendre.disabled = !d;
    prec.disabled = suiv.disabled = occupees.length < 2;
  };
  montrer();
  const choisir = (pas) => { if (occupees.length) { k = (k + pas + occupees.length) % occupees.length; montrer(); } };
  const fermer = () => {
    if (!actif) return;
    actif = false;
    window.removeEventListener("resize", taille);
    el.remove();
    try { rendu.dispose(); rendu.forceContextLoss?.(); } catch { /* deja ferme */ }
    scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material?.map) o.material.map.dispose(); o.material?.dispose?.(); });
    try { m.controles.bloque = false; } catch { /* sans controles */ }
    ouvert = null;
  };
  const prendreVoiture = () => {
    const i = occupees[k];
    const type = i !== undefined ? g.rangees[i] : null;
    if (!type || sortie) return;
    sortie = performance.now();
    prendre.disabled = true;
    nom.textContent = "La porte s’ouvre…";
    // on laisse la porte se lever, puis le serveur sort la voiture devant l'entree et on est au volant
    setTimeout(() => { fermer(); m.reseau.envoyer({ t: "vie", action: "garage-sortir", gid: g.gid, type }); }, 1400);
  };
  prec.onclick = () => choisir(-1);
  suiv.onclick = () => choisir(1);
  prendre.onclick = prendreVoiture;
  pied.onclick = fermer;
  gerer.onclick = () => { fermer(); gv.menu(g.gid); };
  el.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "q" || e.key === "a") { choisir(-1); e.preventDefault(); }
    else if (e.key === "ArrowRight" || e.key === "d") { choisir(1); e.preventDefault(); }
    else if (e.key === "Enter" || e.key === "e" || e.key === "E") { prendreVoiture(); e.preventDefault(); }
    else if (e.key === "Escape") { fermer(); e.preventDefault(); }
    e.stopPropagation();
  });
  // glisser du doigt : voiture suivante / precedente
  let x0 = null;
  canvas.addEventListener("pointerdown", (e) => { x0 = e.clientX; });
  canvas.addEventListener("pointerup", (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 40) choisir(e.clientX < x0 ? 1 : -1); x0 = null; });
  el.focus({ preventScroll: true });
  // l'arrivee : la camera part de la porte et vient vers la voiture qu'on vient de ranger
  if (arrivee) cam.pos.set(0, 1.6, longueur / 2 - 0.6);           // juste derriere la porte (dedans)
  let tPrec = performance.now();
  const boucle = () => {
    if (!actif) return;
    // un lissage qui depend du temps, pas du nombre d'images (un telephone lent arrive au meme endroit, au meme moment)
    const maintenant = performance.now();
    const dt = Math.min(0.5, (maintenant - tPrec) / 1000);
    tPrec = maintenant;
    const kp = 1 - Math.exp(-dt * 3.5); const kv = 1 - Math.exp(-dt * 4.5);
    const i = occupees[k];
    const p = i !== undefined ? places[i] : { x: 0, z: 0 };
    const voulu = sortie ? new Vector3(p.x, 1.4, longueur / 2 + 3) : new Vector3(p.x + 2.6, 1.7, p.z + 5.2);
    const vise = sortie ? new Vector3(p.x, 1.2, longueur / 2 + 8) : new Vector3(p.x, 0.7, p.z);
    cam.pos.lerp(voulu, kp);
    cam.vise.lerp(vise, kv);
    camera.position.copy(cam.pos);
    camera.lookAt(cam.vise);
    if (sortie) porte.position.y = Math.min(5.5, porte.position.y + dt * 3.2);          // la porte monte
    for (let j = 0; j < voitures.length; j++) if (voitures[j]) voitures[j].rotation.y += (j === i ? Math.sin(performance.now() / 1600) * 0.0012 : 0);
    rendu.render(scene, camera);
    requestAnimationFrame(boucle);
  };
  requestAnimationFrame(boucle);
  ouvert = { fermer };
}

export function fermerInterieur() { ouvert?.fermer(); }
