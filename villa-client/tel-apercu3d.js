// L'apercu 3D d'un telephone (vitrine d'Electro Plus) : un petit moteur a part (sa propre scene, son propre canvas), qui ne
// touche pas a la scene du jeu. Le telephone tourne doucement ; on le fait tourner au doigt ou a la souris (ou avec les
// fleches du clavier) ; « Dos » montre les objectifs. La taille, la couleur, le cadre de l'ecran (ile, goutte, fin) et le nombre
// d'objectifs viennent du modele. Sans WebGL, on garde le dessin plat (le fallback de boutiques.js).
import {
  AmbientLight, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry, SRGBColorSpace, WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { h } from "./interface.js";
import { nomLong } from "../lib/jeux/telephones.js";

const FONDS = { aube: ["#1D4ED8", "#0B2545", "#050E1C"], coucher: ["#F97316", "#BE185D", "#312E81"] };

// l'ecran : une mini page d'accueil dessinee sur un canvas 2D
function textureEcran(T) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 512;
  const g = c.getContext("2d");
  const [a, b, d] = FONDS.aube;
  const f = g.createLinearGradient(0, 0, 90, 512);
  f.addColorStop(0, a); f.addColorStop(0.55, b); f.addColorStop(1, d);
  g.fillStyle = f;
  g.fillRect(0, 0, 256, 512);
  g.fillStyle = "rgba(255,255,255,0.9)";
  g.font = "700 20px system-ui, sans-serif";
  g.textAlign = "center";
  g.fillText("09:41", 128, 40);
  g.font = "700 44px system-ui, sans-serif";
  g.fillText("09:41", 128, 120);
  g.font = "13px system-ui, sans-serif";
  g.fillText(nomLong(T), 128, 146);
  const couleurs = ["#16A34A", "#2563EB", "#475569", "#EA580C", "#7C3AED", "#DB2777", "#0F766E", "#D97706", "#DC2626", "#4B5563", "#0891B2", "#65A30D"];
  couleurs.forEach((col, i) => {
    const x = 28 + (i % 4) * 54;
    const y = 190 + Math.floor(i / 4) * 66;
    g.fillStyle = col;
    g.beginPath(); g.roundRect(x, y, 42, 42, 11); g.fill();
  });
  g.fillStyle = "rgba(255,255,255,0.18)";
  g.beginPath(); g.roundRect(18, 420, 220, 64, 20); g.fill();
  [0, 1, 2, 3].forEach((i) => { g.fillStyle = ["#16A34A", "#2563EB", "#475569", "#EA580C"][i]; g.beginPath(); g.roundRect(30 + i * 52, 431, 42, 42, 11); g.fill(); });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// nombre d'objectifs selon les megapixels
const objectifs = (mp) => (mp <= 8 ? 1 : mp <= 13 ? 1 : mp <= 50 ? 2 : mp <= 64 ? 3 : mp <= 108 ? 3 : 4);

function construire(T, couleur) {
  const groupe = new Group();
  const L = 0.72;
  const H = 1.3 + (T.ecran.pouces - 5.5) * 0.11;
  const P = T.gamme === "entree" ? 0.1 : 0.082;
  const corps = new Mesh(new RoundedBoxGeometry(L, H, P, 5, T.cadre === "fin" ? 0.05 : 0.085),
    new MeshPhysicalMaterial({ color: new Color(couleur), roughness: 0.32, metalness: T.gamme === "entree" ? 0.05 : 0.45, clearcoat: T.gamme === "entree" ? 0.2 : 0.8, clearcoatRoughness: 0.2 }));
  groupe.add(corps);
  // l'ecran, un peu en retrait du bord (plus epais sur le cadre « fin »)
  const marge = T.cadre === "fin" ? 0.075 : 0.032;
  const ecran = new Mesh(new PlaneGeometry(L - marge * 2, H - marge * (T.cadre === "fin" ? 2.6 : 2)), new MeshBasicMaterial({ map: textureEcran(T) }));
  ecran.position.z = P / 2 + 0.002;
  groupe.add(ecran);
  const noir = new MeshStandardMaterial({ color: 0x050505, roughness: 0.2, metalness: 0.6 });
  if (T.cadre === "ile") { const i = new Mesh(new RoundedBoxGeometry(0.2, 0.052, 0.01, 2, 0.025), noir); i.position.set(0, H / 2 - 0.075, P / 2 + 0.006); groupe.add(i); }
  if (T.cadre === "goutte") { const i = new Mesh(new CylinderGeometry(0.02, 0.02, 0.01, 20), noir); i.rotation.x = Math.PI / 2; i.position.set(0, H / 2 - 0.07, P / 2 + 0.006); groupe.add(i); }
  // le dos : le bloc des objectifs
  const n = objectifs(T.photo.mp);
  const bloc = new Mesh(new RoundedBoxGeometry(n >= 3 ? 0.36 : 0.3, n >= 3 ? 0.36 : n === 2 ? 0.3 : 0.2, 0.025, 3, 0.05),
    new MeshStandardMaterial({ color: new Color(couleur).multiplyScalar(0.55), roughness: 0.4, metalness: 0.5 }));
  bloc.position.set(-L / 2 + 0.22, H / 2 - 0.24, -P / 2 - 0.012);
  groupe.add(bloc);
  const places = n === 1 ? [[0, 0]] : n === 2 ? [[0, 0.07], [0, -0.07]] : n === 3 ? [[-0.075, 0.075], [0.075, 0.075], [0, -0.07]] : [[-0.075, 0.075], [0.075, 0.075], [-0.075, -0.075], [0.075, -0.075]];
  const grand = T.photo.mp >= 100 ? 0.052 : 0.04;
  for (const [x, y] of places) {
    const bague = new Mesh(new CylinderGeometry(grand, grand, 0.03, 24), new MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.3, metalness: 0.8 }));
    bague.rotation.x = Math.PI / 2; bague.position.set(bloc.position.x + x, bloc.position.y + y, -P / 2 - 0.03);
    const verre = new Mesh(new CylinderGeometry(grand * 0.62, grand * 0.62, 0.032, 24), new MeshStandardMaterial({ color: 0x0b1020, roughness: 0.05, metalness: 0.9 }));
    verre.rotation.x = Math.PI / 2; verre.position.copy(bague.position); verre.position.z -= 0.002;
    groupe.add(bague, verre);
  }
  if (T.photo.nuit || T.photo.mp > 13) { const fl = new Mesh(new SphereGeometry(0.013, 12, 8), new MeshBasicMaterial({ color: 0xffe9a8 })); fl.position.set(bloc.position.x + (n >= 3 ? 0.135 : 0.1), bloc.position.y - (n >= 3 ? 0.13 : 0.06), -P / 2 - 0.026); groupe.add(fl); }
  // les boutons du cote
  for (const [y, hh] of [[0.2, 0.18], [-0.06, 0.1]]) { const bt = new Mesh(new RoundedBoxGeometry(0.02, hh, 0.04, 2, 0.008), corps.material); bt.position.set(L / 2 + 0.006, y, 0); groupe.add(bt); }
  return groupe;
}

export function apercu3D(T, couleur, { largeur = 300, hauteur = 280 } = {}) {
  let rendu;
  try {
    rendu = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch { return null; }
  const dpr = Math.min(devicePixelRatio || 1, 2);
  rendu.setPixelRatio(dpr);
  rendu.setSize(largeur, hauteur, false);
  const canvas = rendu.domElement;
  canvas.className = "apercu-3d";
  canvas.setAttribute("role", "img");
  canvas.tabIndex = 0;
  const scene = new Scene();
  const pmrem = new PMREMGenerator(rendu);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new AmbientLight(0xffffff, 0.35));
  const soleil = new DirectionalLight(0xffffff, 1.1);
  soleil.position.set(2, 3, 4);
  scene.add(soleil);
  const camera = new PerspectiveCamera(30, largeur / hauteur, 0.1, 20);
  camera.position.set(0, 0, 4.3);
  const pivot = new Group();
  scene.add(pivot);
  let modele = null;
  let angle = 0.5;            // l'angle voulu (le telephone s'y rend en douceur)
  let courant = 0.5;
  let tilt = -0.08;
  let auto = true;
  let actif = true;
  let derniere = performance.now();
  let balance = 0;
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduit) auto = false;

  const poser = (nouveauT, nouvelleCouleur) => {
    if (modele) { pivot.remove(modele); modele.traverse((o) => { o.geometry?.dispose(); const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const mt of mats) { mt.map?.dispose(); mt.dispose(); } }); }
    modele = construire(nouveauT, nouvelleCouleur);
    pivot.add(modele);
    const hh = 1.3 + (nouveauT.ecran.pouces - 5.5) * 0.11;
    camera.position.z = 3.3 + hh * 0.7;
    canvas.setAttribute("aria-label", `Aperçu 3D : ${nomLong(nouveauT)}, ${nouvelleCouleur}`);
  };
  poser(T, couleur);

  const boucle = (t) => {
    if (!actif) return;
    if (!canvas.isConnected) { if (performance.now() - derniere > 1500) { detruire(); return; } requestAnimationFrame(boucle); return; }
    derniere = performance.now();
    const dt = Math.min(0.05, (t - (boucle.t || t)) / 1000);
    boucle.t = t;
    if (auto) { balance += dt; angle = Math.sin(balance * 0.9) * 0.75; }       // un balancement doux : on voit surtout la face
    courant += (angle - courant) * Math.min(1, dt * 7);
    pivot.rotation.y = courant;
    pivot.rotation.x = tilt;
    rendu.render(scene, camera);
    requestAnimationFrame(boucle);
  };
  requestAnimationFrame(boucle);

  // glisser = tourner ; fleches = tourner ; double clic = face / dos
  let doigt = null;
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", (e) => { doigt = { x: e.clientX, y: e.clientY }; auto = false; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!doigt) return;
    angle += (e.clientX - doigt.x) * 0.012;
    tilt = Math.max(-0.5, Math.min(0.5, tilt + (e.clientY - doigt.y) * 0.006));
    doigt = { x: e.clientX, y: e.clientY };
  });
  const lacher = () => { doigt = null; };
  canvas.addEventListener("pointerup", lacher);
  canvas.addEventListener("pointercancel", lacher);
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") angle -= 0.4; else if (e.key === "ArrowRight") angle += 0.4;
    else if (e.key === "ArrowUp") tilt = Math.max(-0.5, tilt - 0.1); else if (e.key === "ArrowDown") tilt = Math.min(0.5, tilt + 0.1);
    else return;
    auto = false; e.preventDefault();
  });
  const detruire = () => {
    if (!actif) return;
    actif = false;
    scene.traverse((o) => { o.geometry?.dispose(); const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const mt of mats) { mt.map?.dispose(); mt.dispose(); } });
    scene.environment?.dispose();
    pmrem.dispose();
    rendu.dispose();
    try { rendu.forceContextLoss(); } catch { /* deja perdu */ }
  };
  return {
    el: h("div", { class: "vitrine-3d" }, canvas),
    maj: poser,
    face: () => { angle = Math.round((angle - 0.0) / (2 * Math.PI)) * 2 * Math.PI; auto = false; },
    dos: () => { angle = Math.round(angle / (2 * Math.PI)) * 2 * Math.PI + Math.PI; auto = false; },
    tourner: (d) => { angle += d; auto = false; },
    auto: (oui) => { auto = oui && !reduit; },
    detruire,
    get angle() { return courant; },
  };
}
