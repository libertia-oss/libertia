// La plongee, cote navigateur : la vue sous-marine (brume bleue, lumiere, bulles, poissons, fond marin, algues, coraux), la jauge
// d'air, les coffres du fond et la boutique de plongee. Le serveur (villa-serveur/ville-plongee.js) valide TOUT : ici on ne fait
// que montrer et envoyer les demandes. Commandes : C / X (manette) / bouton ⬇ = descendre, Espace / A / bouton ⬆ = remonter.
// Les coffres s'ouvrent en s'en approchant (aucune touche a presser : clavier, toucher et manette font pareil).
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, DynamicDrawUsage, Fog, Group, IcosahedronGeometry, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, Points, PointsMaterial, Quaternion, SphereGeometry, Vector3,
} from "three";
import * as V from "../lib/jeux/ville.js";
import * as G from "../lib/jeux/plongee.js";
import { h } from "./interface.js";
import { houle, NIVEAU_EAU, tempsEau } from "./bateaux.js";

const f = (n) => Math.round(n).toLocaleString("fr-FR");
const COULEUR_EAU = new Color("#0A5C85");
const NB_POISSONS = 48;
const NB_BULLES = 90;

// un hasard repetable (le meme fond marin pour tout le monde)
const graine = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function obtenir(m) {
  if (!m.plongee) {
    try { m.plongee = creer(m); } catch (e) { console.error("plongee", e); return null; }
    for (const x of m.messagesPlongee || []) m.plongee.recevoir(x);
    m.messagesPlongee = [];
  }
  return m.plongee;
}

export function ouvrirBoutique(m) {
  const p = obtenir(m);
  if (p) p.ouvrirBoutique();
}

function creer(m) {
  const scene = m.scene;
  const ctl = m.controles;
  const camera = ctl.camera;
  const qualite = m.qualite || "haute";
  const econome = qualite === "economie";
  const racine = new Group();
  racine.visible = false;
  scene.add(racine);

  // ---------------------------------------------------------------- le fond marin (sable teinte de bleu avec la profondeur)
  const x0 = 34; const x1 = V.LOCAL.x1 - 2; const z0 = V.RIVAGE + G.LONG_PENTE; const z1 = V.LOCAL.z1 - 2;
  const pas = econome ? 12 : 8;
  const nx = Math.ceil((x1 - x0) / pas); const nz = Math.ceil((z1 - z0) / pas);
  const geo = new PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const couleurs = new Float32Array(pos.count * 3);
  const sable = new Color("#D8C48E"); const fondBleu = new Color("#2E5E6B"); const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const lx = x0 + (x1 - x0) / 2 + pos.getX(i);
    const lz = z0 + (z1 - z0) / 2 + pos.getZ(i);
    const y = G.fondMer(lx, lz);
    pos.setY(i, y);
    c.copy(sable).lerp(fondBleu, Math.min(1, Math.max(0, -y / 9) * 0.8 + graine(i) * 0.12));
    couleurs.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new BufferAttribute(couleurs, 3));
  geo.computeVertexNormals();
  const fond = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
  fond.position.set(V.OX + (x0 + x1) / 2, 0, V.OZ + (z0 + z1) / 2);
  racine.add(fond);

  // algues et coraux : un seul dessin (instances) semes sur le fond, au meme endroit pour tous
  const NB_DECOR = econome ? 250 : 700;
  const algues = new InstancedMesh(new ConeGeometry(0.18, 1.6, 5), new MeshStandardMaterial({ roughness: 0.9 }), NB_DECOR);
  const rochers = new InstancedMesh(new IcosahedronGeometry(0.7, 0), new MeshStandardMaterial({ roughness: 1, color: "#5B6B73", flatShading: true }), Math.round(NB_DECOR / 5));
  const o = new Object3D();
  const palette = ["#2F9E5B", "#3FB27F", "#E4572E", "#F2A541", "#C95BA8", "#4FA8D8"];
  for (let i = 0; i < NB_DECOR; i++) {
    const lx = x0 + 6 + graine(i * 3 + 1) * (x1 - x0 - 12);
    const lz = z0 + 6 + graine(i * 3 + 2) * (z1 - z0 - 12);
    const y = G.fondMer(lx, lz);
    const haut = 0.5 + graine(i * 7) * 1.4;
    o.position.set(V.OX + lx, y + haut * 0.8 - 0.1, V.OZ + lz);
    o.scale.set(0.7 + graine(i * 5), haut, 0.7 + graine(i * 11));
    o.rotation.set(0, graine(i) * 6, 0);
    o.updateMatrix();
    algues.setMatrixAt(i, o.matrix);
    algues.setColorAt(i, c.set(palette[i % palette.length]));
  }
  for (let i = 0; i < rochers.count; i++) {
    const lx = x0 + 6 + graine(i * 13 + 5) * (x1 - x0 - 12);
    const lz = z0 + 6 + graine(i * 13 + 6) * (z1 - z0 - 12);
    const s = 0.6 + graine(i * 17) * 1.8;
    o.position.set(V.OX + lx, G.fondMer(lx, lz) + s * 0.25, V.OZ + lz);
    o.scale.set(s * (1 + graine(i)), s * 0.7, s);
    o.rotation.set(graine(i * 2), graine(i * 3) * 6, 0);
    o.updateMatrix();
    rochers.setMatrixAt(i, o.matrix);
  }
  algues.instanceMatrix.needsUpdate = true; if (algues.instanceColor) algues.instanceColor.needsUpdate = true;
  rochers.instanceMatrix.needsUpdate = true;
  algues.frustumCulled = false; rochers.frustumCulled = false;
  racine.add(algues, rochers);

  // ---------------------------------------------------------------- la surface vue d'en dessous (un plafond de lumiere)
  const plafond = new Mesh(new PlaneGeometry(600, 600), new MeshBasicMaterial({ color: "#8FD8F0", transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false, fog: false }));
  plafond.rotation.x = Math.PI / 2;
  plafond.visible = false;
  scene.add(plafond);
  const lampe = new PointLight("#9FE3FF", 0, 26, 1.6);        // la lampe du plongeur : eclaire le fond quand il fait sombre
  scene.add(lampe);

  // ---------------------------------------------------------------- les poissons (des bancs qui tournent autour du plongeur)
  const corps = new InstancedMesh(new SphereGeometry(0.5, 8, 6), new MeshStandardMaterial({ roughness: 0.5 }), NB_POISSONS);
  const queues = new InstancedMesh(new ConeGeometry(0.28, 0.5, 4), new MeshStandardMaterial({ roughness: 0.6 }), NB_POISSONS);
  const poissons = Array.from({ length: NB_POISSONS }, (_, i) => ({ r: 6 + graine(i) * 26, ph: graine(i + 50) * 6.28, v: (0.25 + graine(i + 9) * 0.35) * (i % 2 ? 1 : -1), dy: 0.8 + graine(i + 20) * 7, t: 0.35 + graine(i + 30) * 0.5 }));
  poissons.forEach((p, i) => { c.set(["#F59E0B", "#38BDF8", "#F43F5E", "#FACC15", "#A78BFA", "#34D399"][i % 6]); corps.setColorAt(i, c); queues.setColorAt(i, c); });
  corps.frustumCulled = false; queues.frustumCulled = false;
  corps.instanceMatrix.setUsage(DynamicDrawUsage); queues.instanceMatrix.setUsage(DynamicDrawUsage);
  racine.add(corps, queues);
  const mat = new Matrix4(); const q = new Quaternion(); const v1 = new Vector3(); const sc = new Vector3(); const axeY = new Vector3(0, 1, 0);

  // ---------------------------------------------------------------- les bulles
  const bgeo = new BufferGeometry();
  const bpos = new Float32Array(NB_BULLES * 3);
  bgeo.setAttribute("position", new BufferAttribute(bpos, 3));
  const bulles = new Points(bgeo, new PointsMaterial({ color: "#E6FAFF", size: 0.16, transparent: true, opacity: 0.7, depthWrite: false, sizeAttenuation: true }));
  bulles.frustumCulled = false;
  const vie = new Float32Array(NB_BULLES).fill(-1);
  racine.add(bulles);

  // ---------------------------------------------------------------- les coffres (envoyes par le serveur quand on est sous l'eau a moins de 45 m)
  const coffres = new Map();                 // id -> { g, x, z, y }
  const bois = new MeshStandardMaterial({ color: "#7C4A21", roughness: 0.8 });
  const or = new MeshStandardMaterial({ color: "#F5C542", roughness: 0.3, metalness: 0.6, emissive: "#6B4E00", emissiveIntensity: 0.6 });
  const fabriquerCoffre = () => {
    const g = new Group();
    const b = new Mesh(new BoxGeometry(1.1, 0.6, 0.7), bois); b.position.y = 0.3;
    const couvercle = new Mesh(new BoxGeometry(1.14, 0.22, 0.74), or); couvercle.position.y = 0.7;
    const serrure = new Mesh(new BoxGeometry(0.16, 0.22, 0.08), or); serrure.position.set(0, 0.52, 0.38);
    const halo = new Mesh(new SphereGeometry(0.9, 10, 8), new MeshBasicMaterial({ color: "#FFE9A0", transparent: true, opacity: 0.18, depthWrite: false }));
    halo.position.y = 0.5;
    g.add(b, couvercle, serrure, halo);
    g.userData.halo = halo;
    return g;
  };

  // ---------------------------------------------------------------- l'interface : jauge d'air, profondeur, boutons tactiles
  // (le style de cette interface est dans villa.css : une balise <style> ajoutee par le code est bloquee par la politique de securite)
  const jauge = h("b");
  const barre = h("div", { class: "plg-barre" }, jauge);
  const lAir = h("div", { texte: "" });
  const lAide = h("div", { class: "plg-aide", texte: "" });
  const hud = h("div", { class: "plg", role: "status", "aria-live": "polite" }, lAir, barre, lAide);
  const maintient = (b, dir) => {
    const on = (e) => { e.preventDefault(); ctl.plongeBtn = dir; };
    const off = () => { if (ctl.plongeBtn === dir) ctl.plongeBtn = 0; };
    b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("pointerleave", off);
    return b;
  };
  const btns = h("div", { class: "plg-btns" },
    maintient(h("button", { type: "button", "aria-label": "Remonter", texte: "⬆" }), -1),
    maintient(h("button", { type: "button", "aria-label": "Descendre", texte: "⬇" }), 1));
  const teinte = h("div", { class: "plg-teinte" });
  (m.ui?.hud || document.body).append(hud, btns, teinte);

  // ---------------------------------------------------------------- l'etat
  const E = { air: G.AIR_SANS, max: G.AIR_SANS, mat: null, recu: performance.now(), bloque: 0, sous: false, enMer: false, brumeActive: false, fogAvant: null, fondAvant: null, prochainRamasse: 0, vue: [] };
  let corpsBoutique = null;

  const surfaceEn = (x, z) => NIVEAU_EAU + houle(x, z, tempsEau.t);

  function brume(on) {
    if (on === E.brumeActive) return;
    E.brumeActive = on;
    m.sousEau = on;                  // (vieville.js ne remet pas la brume de la ville tant qu'on est sous l'eau)
    if (on) {
      E.fogAvant = scene.fog; E.fondAvant = scene.background;
      scene.fog = new Fog(COULEUR_EAU.clone(), 1, econome ? 26 : 38);
      scene.background = COULEUR_EAU.clone();
    } else {
      scene.fog = E.fogAvant; scene.background = E.fondAvant;
    }
    plafond.visible = on;
    teinte.classList.toggle("on", on);
  }

  function recevoir(msg) {
    if (msg.type === "air") {
      E.air = msg.air; E.max = msg.max; E.mat = msg.mat; E.bloque = msg.bloque; E.recu = performance.now();
    } else if (msg.type === "tresors") {
      E.vue = msg.liste || [];
      const ids = new Set(E.vue.map((x) => x.id));
      for (const [id, k] of coffres) if (!ids.has(id)) { racine.remove(k.g); coffres.delete(id); }
      for (const x of E.vue) {
        let k = coffres.get(x.id);
        if (!k) { k = { g: fabriquerCoffre(), x: x.x, z: x.z, y: x.y }; racine.add(k.g); coffres.set(x.id, k); }
        k.x = x.x; k.z = x.z; k.y = x.y;
        k.g.position.set(x.x, x.y, x.z);
        k.g.rotation.y = graine(x.x + x.z) * 6;
      }
    } else if (msg.type === "noye") {
      E.air = 0; E.recu = performance.now();
      ctl.remonterDeForce();
      m.ui.toast("🫧 Plus d’air ! Vous remontez à la surface.", "Aucun argent perdu : reprenez votre souffle.", 4000);
    } else if (msg.type === "butin") {
      m.ui.banniere(msg.genre === "argent" ? "💰 Coffre ouvert !" : "✨ Trésor rare !", msg.texte, { dore: msg.genre !== "argent", duree: 6000 });
      const k = coffres.get(msg.id);
      if (k) { racine.remove(k.g); coffres.delete(msg.id); }
    } else if (msg.type === "boutique") {
      E.mat = msg.mat;
      if (corpsBoutique?.isConnected) dessinerBoutique(msg);
    }
  }

  // ---------------------------------------------------------------- la boutique de plongee (equipement, revente a 40-60 %)
  function ouvrirBoutique() {
    corpsBoutique = h("div", { class: "plg-liste" }, h("p", { class: "note", texte: "Chargement…" }));
    m.ui.ouvrirPanneau("🤿 Boutique de plongée", corpsBoutique);
    m.reseau.envoyer({ t: "vie", action: "plongee-etat" });
  }
  function dessinerBoutique(b) {
    const envoyer = (action, id) => m.reseau.envoyer({ t: "vie", action, id });
    const rang = G.rangMateriel(b.mat);
    corpsBoutique.replaceChildren(
      h("p", { class: "note", texte: `Votre argent : ${f(b.argent)} F. Sans équipement, vous retenez votre souffle ${G.AIR_SANS} s ; il faut un masque pour ouvrir les coffres du fond. Descendre : C, Espace pour remonter, ou les boutons ⬇ ⬆ ; manette : X / A.` }),
      ...b.materiel.map((x) => h("div", { class: "plg-ligne" },
        h("span", { texte: `${x.emoji} ${x.nom} — ${x.air} s d’air` }),
        h("button", { class: "b", type: "button", disabled: x.rang <= rang, texte: x.rang <= rang ? (x.rang === rang ? "Équipé" : "Acquis") : `${f(x.prix)} F`, onclick: () => envoyer("plongee-acheter", x.id) }))),
      h("h3", { texte: "Mes trouvailles" }),
      b.collection.length ? h("div", { class: "plg-liste" }, ...b.collection.map((x) => h("div", { class: "plg-ligne" },
        h("span", { texte: `${x.emoji} ${x.nom} (${x.genre === "vehicule" ? "véhicule rare — collection" : "relique d’arme — collection"}) · valeur ${f(x.valeur)} F` }),
        h("button", { class: "b", type: "button", texte: `Revendre ${f(x.offre)} F (${x.pourcent} %)`, onclick: () => envoyer("plongee-vendre", x.id) }))))
        : h("p", { class: "note", texte: "Rien pour l’instant. Les coffres du fond cachent de l’argent, des reliques et des véhicules rares (un seul exemplaire dans toute la ville). La boutique les rachète 40 à 60 % de leur valeur (le taux change chaque jour)." }));
  }

  // ---------------------------------------------------------------- a chaque image
  function maj(dt, t) {
    const l = { x: ctl.pos.x - V.OX, z: ctl.pos.z - V.OZ };
    const enMer = G.dansMerPlongee(l.x, l.z);
    const nage = ctl.mode === "nage" && enMer;
    E.enMer = nage;
    const cl = { x: camera.position.x - V.OX, z: camera.position.z - V.OZ };
    const camSous = nage && G.dansMerPlongee(cl.x, cl.z) && camera.position.y < surfaceEn(camera.position.x, camera.position.z) + (E.brumeActive ? 0.2 : -0.1);   // (marge a la sortie : pas de clignotement sur la houle)
    brume(camSous);
    racine.visible = nage || camSous;
    hud.classList.toggle("on", nage);
    btns.classList.toggle("on", nage);
    if (!nage) { lampe.intensity = 0; return; }
    E.sous = ctl.y < G.SOUS_EAU_Y;
    // la jauge : la derniere valeur du serveur, prolongee entre deux messages
    const dtMs = (performance.now() - E.recu) / 1000;
    const air = Math.max(0, Math.min(E.max, E.air + (E.sous ? -dtMs : dtMs * E.max / G.REMPLISSAGE_S)));
    jauge.style.width = `${(air / E.max) * 100}%`;
    barre.classList.toggle("bas", air / E.max < 0.25);
    lAir.textContent = `${E.mat ? G.MATERIEL[E.mat].emoji : "🫧"} Air ${Math.ceil(air)} s · ${ctl.profPlongee > 0.1 ? `profondeur ${Math.max(0, SURF_PROF(ctl)).toFixed(1)} m` : "en surface"}`;
    if (camSous) {
      plafond.position.set(camera.position.x, surfaceEn(camera.position.x, camera.position.z), camera.position.z);
      lampe.position.copy(ctl.camera.position);
      lampe.intensity = Math.min(1.2, Math.max(0, -camera.position.y - 4) * 0.2);
    } else lampe.intensity = 0;

    // les poissons (visibles seulement sous l'eau) et les bulles
    corps.visible = queues.visible = camSous; bulles.visible = camSous;
    if (camSous) {
      const cx = ctl.pos.x; const cz = ctl.pos.z;
      for (let i = 0; i < NB_POISSONS; i++) {
        const p = poissons[i];
        const a = p.ph + t * p.v;
        const px = cx + Math.cos(a) * p.r; const pz = cz + Math.sin(a) * p.r;
        const sol = G.fondMer(px - V.OX, pz - V.OZ);
        const py = Math.min(surfaceEn(px, pz) - 1, Math.max(sol + 0.5, sol + p.dy + Math.sin(t * 0.8 + i) * 0.4));
        const cap = Math.atan2(-Math.cos(a) * Math.sign(p.v), Math.sin(a) * Math.sign(p.v));
        q.setFromAxisAngle(axeY, cap - Math.PI / 2);
        v1.set(px, py, pz);
        sc.set(p.t * 1.6, p.t * 0.7, p.t * 0.6);
        corps.setMatrixAt(i, mat.compose(v1, q, sc));
        const queue = new Vector3(-0.55 * p.t * 1.6, 0, 0).applyQuaternion(q).add(v1);
        const qs = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2).premultiply(q);
        queues.setMatrixAt(i, mat.compose(queue, qs, sc.set(p.t * 0.9 + Math.sin(t * 9 + i) * 0.1, p.t * 0.9, p.t * 0.9)));
      }
      corps.instanceMatrix.needsUpdate = true; queues.instanceMatrix.needsUpdate = true;
      // les bulles montent de la tete du plongeur
      for (let i = 0; i < NB_BULLES; i++) {
        if (vie[i] < 0) {
          if (Math.random() < dt * 3) { vie[i] = 2 + Math.random() * 3; bpos[i * 3] = cx + (Math.random() - 0.5) * 0.6; bpos[i * 3 + 1] = ctl.y + 1.5; bpos[i * 3 + 2] = cz + (Math.random() - 0.5) * 0.6; }
          else { bpos[i * 3 + 1] = -100; }
          continue;
        }
        vie[i] -= dt;
        bpos[i * 3] += Math.sin(t * 3 + i) * dt * 0.1;
        bpos[i * 3 + 1] += dt * (0.8 + (i % 5) * 0.12);
        if (bpos[i * 3 + 1] > surfaceEn(bpos[i * 3], bpos[i * 3 + 2]) - 0.05) vie[i] = -1;
      }
      bgeo.attributes.position.needsUpdate = true;
    }

    // les coffres : ils brillent ; tout proche, on les ouvre (le serveur verifie tout)
    let proche = null;
    for (const [id, k] of coffres) {
      k.g.userData.halo.scale.setScalar(1 + Math.sin(t * 2.2 + k.x) * 0.1);
      const d = Math.hypot(k.x - ctl.pos.x, k.z - ctl.pos.z);
      if (d < G.RAYON_RAMASSE - 0.4 && Math.abs(k.y - ctl.y) < G.HAUTEUR_RAMASSE - 0.3 && (!proche || d < proche.d)) proche = { id, d };
    }
    lAide.textContent = "";
    if (proche) {
      if (!E.mat) lAide.textContent = "🔒 Un coffre ! Il faut un masque de plongée (boutique de la plage).";
      else {
        lAide.textContent = "💰 Ouverture du coffre…";
        if (performance.now() > E.prochainRamasse && E.sous) { E.prochainRamasse = performance.now() + 1600; m.reseau.envoyer({ t: "vie", action: "plongee-ramasser", id: proche.id }); }
      }
    } else if (E.sous && E.vue.length) lAide.textContent = "✨ Un coffre brille tout près…";
    else if (!E.sous && !E.mat) lAide.textContent = "Astuce : C pour plonger (15 s d’apnée) ; un masque est en vente à la plage.";
  }

  return { maj, recevoir, ouvrirBoutique };
}

const SURF_PROF = (ctl) => ctl.profPlongee + 0.35;
