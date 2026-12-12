// Le circuit de Libertia (au-dela du portail sud du parc) : courses de voitures et de motos.
//  - Seul : un contre-la-montre de 3 tours (score du site, le meilleur temps au classement).
//  - A plusieurs : on s'inscrit au stand, 15 s pour que d'autres viennent, feux, 3 tours, classement (serveur).
// Chaque navigateur pilote son vehicule (physique simple et nerveuse) ; les autres le voient par sa position
// (code d'activite 21 = voiture, 22 = moto : leur avatar recoit le meme vehicule). Pas de bot : on court
// contre la montre ou contre de vrais pilotes. Les vehicules se traversent (pas d'accrochage injuste).
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh,
  MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace,
} from "three";
import * as C from "../lib/jeux/circuit.js";
import { poserApresPassage } from "./passage.js";
import { h } from "./interface.js";
import { fiche, noterRecord } from "./fiches.js";
import { animerVehicule, creerVehicule, Physique, SonMoteur, Traces } from "./conduite.js";

export const CODE_VOITURE = 21;
export const CODE_MOTO = 22;

// ---------------------------------------------------------------- textures dessinees (pas de fichier a charger)
function toile(l, hh, dessin) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = hh;
  dessin(c.getContext("2d"), l, hh);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const bruit = (g, l, hh, base, ecart, n) => {
  g.fillStyle = base;
  g.fillRect(0, 0, l, hh);
  for (let i = 0; i < n; i++) {
    const v = Math.random() * ecart;
    g.fillStyle = `rgba(${v > ecart / 2 ? "255,255,255" : "0,0,0"},${0.05 + Math.random() * 0.08})`;
    g.fillRect(Math.random() * l, Math.random() * hh, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
};

// ---------------------------------------------------------------- le decor du circuit
function construireCircuit(scene) {
  const g = new Group();
  g.name = "circuit";
  // l'herbe (et la bande entre le mur de la villa et le circuit)
  const herbe = toile(256, 256, (x, l, hh) => bruit(x, l, hh, "#4F8A3C", 10, 2600));
  herbe.repeat.set(24, 16);
  const sol = new Mesh(new PlaneGeometry(C.ZONE.x1 - C.ZONE.x0 + 4, C.ZONE.z1 - 62 + 2), new MeshStandardMaterial({ map: herbe, roughness: 1 }));
  sol.rotation.x = -Math.PI / 2;
  sol.position.set((C.ZONE.x0 + C.ZONE.x1) / 2, 0.004, (62 + C.ZONE.z1) / 2);
  g.add(sol);

  // la piste : un ruban d'asphalte le long de l'axe, avec lignes de bord et pointilles au centre
  const asphalte = toile(256, 512, (x, l, hh) => {
    bruit(x, l, hh, "#3B3E43", 10, 9000);
    x.fillStyle = "#F4F4F4";
    x.fillRect(6, 0, 8, hh);
    x.fillRect(l - 14, 0, 8, hh);
    for (let y = 0; y < hh; y += 128) x.fillRect(l / 2 - 3, y, 6, 64);
  });
  const N = 280;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const p = C.pointAxe(s);
    const q = C.pointAxe(s + 0.001);
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const n = Math.hypot(dx, dz) || 1;
    const nx = dz / n;          // la normale, vers l'exterieur ou l'interieur (peu importe : les deux bords)
    const nz = -dx / n;
    const w = C.LARGEUR / 2;
    pos.push(p.x + nx * w, 0.02, p.z + nz * w, p.x - nx * w, 0.02, p.z - nz * w);
    const v = (s * C.LONGUEUR) / 10;
    uv.push(0, v, 1, v);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const piste = new Mesh(geo, new MeshStandardMaterial({ map: asphalte, roughness: 0.92, side: DoubleSide }));
  g.add(piste);

  // vibreurs rouges et blancs dans les virages, des deux cotes
  const vibreur = toile(64, 64, (x) => { for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? "#F4F4F4" : "#D7263D"; x.fillRect(0, i * 16, 64, 16); } });
  const matVib = new MeshStandardMaterial({ map: vibreur, roughness: 0.7 });
  const geoVib = new BoxGeometry(0.9, 0.05, 1.6);
  for (let i = 0; i < 90; i++) {
    const s = i / 90;
    const p = C.pointAxe(s);
    if (Math.abs(p.x) <= C.DROITE - 2) continue;            // seulement dans les virages
    const q = C.pointAxe(s + 0.001);
    const cap = Math.atan2(q.x - p.x, q.z - p.z);
    for (const cote of [-1, 1]) {
      const b = new Mesh(geoVib, matVib);
      b.position.set(p.x + Math.cos(cap) * cote * (C.LARGEUR / 2 + 0.45), 0.03, p.z - Math.sin(cap) * cote * (C.LARGEUR / 2 + 0.45));
      b.rotation.y = cap;
      g.add(b);
    }
  }

  // ligne de depart en damier, et le portique « Circuit Libertia »
  const damier = toile(128, 32, (x) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#F4F4F4"; x.fillRect(i * 8, j * 8, 8, 8); } });
  const ligne = new Mesh(new PlaneGeometry(C.LARGEUR, 1.2), new MeshStandardMaterial({ map: damier, roughness: 0.8 }));
  ligne.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  ligne.position.set(C.DEPART.x, 0.03, C.DEPART.z);
  g.add(ligne);
  const metal = new MeshStandardMaterial({ color: "#2B2F36", roughness: 0.5, metalness: 0.5 });
  for (const cote of [-1, 1]) {
    const pied = new Mesh(new BoxGeometry(0.35, 5, 0.35), metal);
    pied.position.set(C.DEPART.x, 2.5, C.DEPART.z + cote * (C.LARGEUR / 2 + 0.6));
    g.add(pied);
  }
  const banniere = toile(1024, 128, (x, l, hh) => {
    x.fillStyle = "#0B2545";
    x.fillRect(0, 0, l, hh);
    x.fillStyle = "#FFD24A";
    x.font = "800 72px sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText("LIBERTIA  ·  CIRCUIT", l / 2, hh / 2 + 4);
  });
  const panneau = new Mesh(new BoxGeometry(0.4, 1.3, C.LARGEUR + 1.6), [metal, metal, metal, metal, new MeshStandardMaterial({ map: banniere }), new MeshStandardMaterial({ map: banniere })]);
  panneau.position.set(C.DEPART.x, 5, C.DEPART.z);
  g.add(panneau);

  // les pneus en bord de terrain (ils arretent les vehicules) et une tribune face a la ligne droite
  const pneu = new MeshStandardMaterial({ color: "#16181B", roughness: 0.95 });
  const geoPneu = new CylinderGeometry(0.45, 0.45, 0.9, 12);
  const bords = [];
  for (let x = C.ZONE.x0 + 1; x <= C.ZONE.x1 - 1; x += 2.2) bords.push([x, C.ZONE.z0 + 1.2], [x, C.ZONE.z1 - 0.6]);
  for (let z = C.ZONE.z0 + 3; z <= C.ZONE.z1 - 3; z += 2.2) bords.push([C.ZONE.x0 + 0.6, z], [C.ZONE.x1 - 0.6, z]);
  for (const [x, z] of bords) {
    if (z < C.ZONE.z0 + 2 && Math.abs(x - C.PORTAIL_CIRCUIT.x) < 3) continue;   // le passage du portail
    const p = new Mesh(geoPneu, pneu);
    p.position.set(x, 0.45, z);
    g.add(p);
  }
  const beton = new MeshStandardMaterial({ color: "#B9BCC2", roughness: 0.9 });
  const siege = new MeshStandardMaterial({ color: "#2D9CF6", roughness: 0.6 });
  // la tribune, dans l'herbe au milieu du circuit, face a la ligne droite du depart
  for (let r = 0; r < 4; r++) {
    const marche = new Mesh(new BoxGeometry(30, 0.45 * (r + 1), 1.1), beton);
    marche.position.set(0, (0.45 * (r + 1)) / 2, C.Z_BAS + C.LARGEUR / 2 + 3 + r * 1.1);
    g.add(marche);
    const banc = new Mesh(new BoxGeometry(30, 0.12, 0.5), siege);
    banc.position.set(0, 0.45 * (r + 1) + 0.06, marche.position.z);
    g.add(banc);
  }

  // les deux portails (villa et circuit) : une arche doree bien visible
  const or = new MeshStandardMaterial({ color: "#E0B43A", roughness: 0.35, metalness: 0.6 });
  const arche = (x, z, texte) => {
    const a = new Group();
    for (const cote of [-1, 1]) { const p = new Mesh(new BoxGeometry(0.3, 3.2, 0.3), or); p.position.set(cote * 1.6, 1.6, 0); a.add(p); }
    const t = toile(512, 96, (c, l, hh) => { c.fillStyle = "#0B2545"; c.fillRect(0, 0, l, hh); c.fillStyle = "#FFD24A"; c.font = "800 44px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(texte, l / 2, hh / 2 + 2); });
    const haut = new Mesh(new BoxGeometry(3.6, 0.6, 0.25), [or, or, or, or, new MeshStandardMaterial({ map: t }), new MeshStandardMaterial({ map: t })]);
    haut.position.y = 3.3;
    a.add(haut);
    a.position.set(x, 0, z);
    g.add(a);
  };
  arche(C.PORTAIL_VILLA.x, C.PORTAIL_VILLA.z + 0.8, "🏁 CIRCUIT");
  arche(C.PORTAIL_CIRCUIT.x, C.PORTAIL_CIRCUIT.z - 0.9, "🏠 VILLA");
  // le stand : un comptoir et un panneau
  const stand = new Mesh(new BoxGeometry(3, 1.1, 1), new MeshStandardMaterial({ color: "#D7263D", roughness: 0.6 }));
  stand.position.set(C.STAND.x, 0.55, C.STAND.z - 0.8);
  g.add(stand);
  scene.add(g);
  return g;
}

// ---------------------------------------------------------------- le pilotage
export class Course {
  constructor(moteur) {
    this.m = moteur;
    this.decor = construireCircuit(moteur.scene);
    this.etat = null;            // la course a plusieurs, vue du serveur
    this.pilote = null;          // { vehicule, mode: "solo" | "multi", v, braquage, ... } quand on conduit
    this.vehicules = new Map();  // id -> { groupe, type } (le notre sous la cle "moi")
  }

  // Le code d'activite (pour l'animation et pour les autres joueurs).
  get code() {
    return this.pilote ? (this.pilote.vehicule === "moto" ? CODE_MOTO : CODE_VOITURE) : 0;
  }

  // ---------------------------------------------------------------- portails et stand
  allerAuCircuit() {
    const c = this.m.controles;
    // depose a 2 m hors de la portee du portail du retour, dos au portail (passage.js)
    poserApresPassage(c, C.PORTAIL_CIRCUIT.x, C.PORTAIL_CIRCUIT.z + 1.2, 0, [{ ...C.PORTAIL_CIRCUIT, portee: 2.4 }]);
    c.lacet = Math.PI;
    this.m.ui.toast("🏁 Circuit Libertia", "Au stand (à droite), choisissez une voiture ou une moto.", 4000);
  }

  retourVilla() {
    if (this.pilote) this.descendre();
    const c = this.m.controles;
    poserApresPassage(c, C.PORTAIL_VILLA.x, C.PORTAIL_VILLA.z - 1.5, Math.PI, [{ ...C.PORTAIL_VILLA, portee: 2.4 }]);
    c.lacet = 0;
  }

  ouvrirStand() {
    const m = this.m;
    const choix = { vehicule: this.vehiculeChoisi || "voiture" };
    const corps = h("div", { class: "stand-course" });
    const dessiner = () => {
      const e = this.etat;
      const inscrit = e?.joueurs?.some((j) => j.id === m.moi?.id);
      const statut = !e ? "Aucune course à plusieurs en attente."
        : e.phase === "attente" ? `Inscriptions : ${e.joueurs.length} pilote${e.joueurs.length > 1 ? "s" : ""} (départ dans ${Math.max(0, Math.ceil((e.finAttente - Date.now()) / 1000))} s).`
          : e.phase === "course" ? "Une course est en cours." : "Course terminée.";
      corps.replaceChildren(
        h("p", { texte: "Choisissez votre bolide :" }),
        h("div", { class: "rangee choix-vehicule" }, ...Object.entries(C.VEHICULES).map(([id, v]) => h("button", {
          class: `b${choix.vehicule === id ? " actif" : ""}`, type: "button", "aria-pressed": String(choix.vehicule === id),
          texte: `${id === "moto" ? "🏍️" : "🏎️"} ${v.nom}`, onclick: () => { choix.vehicule = id; this.vehiculeChoisi = id; dessiner(); },
        }))),
        h("p", { class: "note", texte: choix.vehicule === "moto" ? "La moto : plus rapide en ligne droite, moins d’adhérence en virage." : "La voiture : stable et précise dans les virages." }),
        h("div", { class: "rangee" },
          h("button", { class: "b b-plein", type: "button", texte: "⏱ Contre-la-montre (solo, 3 tours)", onclick: () => { m.ui.fermerPanneau(); fiche(m, "course-voiture", () => this.monter(choix.vehicule, "solo"), { jeu: `course-${choix.vehicule}` }); } })),
        h("h4", { texte: "Course à plusieurs" }),
        h("p", { class: "note", texte: statut }),
        h("div", { class: "rangee" },
          inscrit
            ? h("button", { class: "b", type: "button", texte: "Se désinscrire", onclick: () => { m.reseau.envoyer({ t: "course", action: "quitter" }); } })
            : h("button", { class: "b b-plein", type: "button", texte: "🏁 S’inscrire à la course", disabled: e && e.phase !== "attente" ? true : undefined, onclick: () => { m.ui.fermerPanneau(); fiche(m, "course-multi", () => m.reseau.envoyer({ t: "course", action: "rejoindre", vehicule: choix.vehicule }), { jeu: `course-${choix.vehicule}` }); } })),
        h("p", { class: "note", texte: "Commandes : ↑/Z accélérer, ↓/S freiner (et reculer), ←/→ tourner, Espace : frein à main (dérapage). Manette : gâchettes pour les gaz et le frein, stick pour tourner, A : frein à main. Sur téléphone : le joystick pour tourner, les boutons pour les gaz et le frein." }));
    };
    dessiner();
    this.redessinerStand = dessiner;
    m.ui.ouvrirPanneau("🏁 Stand du circuit", corps, { onFermer: () => { this.redessinerStand = null; } });
  }

  // ---------------------------------------------------------------- l'etat de la course a plusieurs (serveur)
  recevoir(c, evt) {
    const m = this.m;
    const avant = this.etat;
    this.etat = c || null;
    this.redessinerStand?.();
    const moi = m.moi?.id;
    const jeSuis = c?.joueurs?.find((j) => j.id === moi);
    if (evt?.type === "annulee" && avant?.joueurs?.some((j) => j.id === moi)) m.ui.banniere("🏁 Course annulée", evt.raison, { duree: 5000 });
    if (evt?.type === "inscrit" && this.pres()) m.ui.toast("🏁 Course à plusieurs", `${evt.nom} s’inscrit. Départ dans ${Math.max(0, Math.ceil((c.finAttente - Date.now()) / 1000))} s.`, 2500);
    if (evt?.type === "depart" && jeSuis) {
      m.ui.fermerPanneau?.();
      this.monter(jeSuis.vehicule, "multi", { place: jeSuis.place, t0: c.t0 });
    }
    if (evt?.type === "arrivee" && this.pres()) m.ui.toast(`🏁 ${evt.nom} termine ${evt.place === 1 ? "1er" : `${evt.place}e`} !`, "", 2500);
    if (evt?.type === "fin" && (jeSuis || this.pres())) this.resultats(c);
    if (this.pilote?.mode === "multi" && (!c || c.phase === "fini") && !this.pilote.fini) this.pilote.fini = true;
    this.dessinerHud();
  }

  pres() {
    const p = this.m.controles.pos;
    return C.dansZone(p.x, p.z, 4);
  }

  resultats(c) {
    const temps = (ms) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")},${String(Math.floor((ms % 1000) / 10)).padStart(2, "0")}` : "—");
    const classes = c.ordre.map((id) => c.joueurs.find((j) => j.id === id)).filter(Boolean);
    const lignes = classes.map((j, i) => `${i + 1}. ${j.nom} (${temps(j.fin)})`);
    const abandons = c.joueurs.filter((j) => !j.fin).map((j) => j.nom);
    this.m.ui.banniere(classes.length ? `🏆 ${classes[0].nom} gagne la course !` : "🏁 Course terminée", [...lignes, abandons.length ? `Pas arrivés : ${abandons.join(", ")}` : ""].filter(Boolean).join(" · "), { dore: true, duree: 9000 });
  }

  // ---------------------------------------------------------------- monter / descendre
  monter(vehicule, mode, { place = 0, t0 = 0 } = {}) {
    const m = this.m;
    const c = m.controles;
    if (this.pilote) this.descendre(true);
    m.sports?.concours?.abandonner?.();
    const g = C.placeGrille(place);
    c.teleporter(g.x, g.z, g.rot);
    c.bloque = true;
    c.lacet = g.rot + Math.PI;
    this.camera = { tangage: c.tangage, distance: c.distance };
    c.tangage = 0.22;
    c.distance = 6.5;
    const depart = mode === "solo" ? performance.now() + 3200 : performance.now() + Math.max(0, t0 - Date.now());
    this.pilote = {
      vehicule, mode, v: 0, rot: g.rot, depart, tour: 0, tDebutTour: 0, meilleur: 0, points: new Set(), sPrec: C.surPiste(g.x, g.z).s,
      fini: false, fin: 0, gaz: 0, frein: 0, freinMain: 0, envoye: 0,
      // la physique realiste (conduite.js) : adherence des pneus, derapages, boite automatique
      physique: new Physique(vehicule === "moto" ? "djakarta" : "course", g.x, g.z, g.rot),
    };
    this.son?.fermer();
    this.son = new SonMoteur(vehicule === "moto" ? "moto" : "sport");
    this.traces = this.traces || new Traces(m.scene);
    this.attacherVehicule("moi", m.joueur, vehicule, m.moi?.couleur || "#2D9CF6");
    this.hud(true);
    m.ui.toast(vehicule === "moto" ? "🏍️ En selle !" : "🏎️ Au volant !", mode === "solo" ? "Contre-la-montre : 3 tours. Attendez le feu vert." : "Course à plusieurs : attendez le feu vert !", 3000);
  }

  descendre(silence = false) {
    const m = this.m;
    const c = m.controles;
    if (!this.pilote) return;
    if (this.pilote.mode === "multi" && this.etat?.phase !== "fini") m.reseau.envoyer({ t: "course", action: "quitter" });
    this.pilote = null;
    this.son?.fermer();
    this.son = null;
    this.detacherVehicule("moi");
    c.bloque = false;
    m.joueur.groupe.rotation.z = 0;
    if (this.camera) { c.tangage = this.camera.tangage; c.distance = this.camera.distance; }
    // on descend sur le bas-cote (pas au milieu de la piste)
    const p = c.pos;
    const q = C.surPiste(p.x, p.z);
    if (q.ecart < C.LARGEUR / 2 + 1) c.teleporter(C.STAND.x, C.STAND.z + 1.2, 0);
    this.hud(false);
    if (!silence) m.ui.toast("Vous êtes descendu.", "Le stand est près du portail.", 2000);
  }

  attacherVehicule(cle, avatar, type, couleur) {
    const deja = this.vehicules.get(cle);
    if (deja?.type === type) return;
    this.detacherVehicule(cle);
    const groupe = creerVehicule(type === "moto" ? "djakarta" : "course", couleur);
    avatar.groupe.add(groupe);
    this.vehicules.set(cle, { groupe, type, avatar });
  }

  detacherVehicule(cle) {
    const v = this.vehicules.get(cle);
    if (!v) return;
    v.groupe.removeFromParent();
    v.groupe.traverse((o) => { o.geometry?.dispose(); });
    this.vehicules.delete(cle);
  }

  // ---------------------------------------------------------------- chaque image
  maj(dt) {
    const m = this.m;
    // les vehicules des autres pilotes (d'apres leur code d'activite)
    for (const [id, j] of m.joueurs || []) {
      const a = j.cible?.a;
      if (a === CODE_VOITURE || a === CODE_MOTO) this.attacherVehicule(id, j.avatar, a === CODE_MOTO ? "moto" : "voiture", j.couleur || "#F59E0B");
      else if (this.vehicules.has(id)) this.detacherVehicule(id);
    }
    for (const id of this.vehicules.keys()) if (id !== "moi" && !m.joueurs?.has(id)) this.detacherVehicule(id);
    // roues qui tournent (les notres : animees par la physique, dans piloter)
    for (const [cle, v] of this.vehicules) {
      if (cle === "moi") continue;
      for (const r of v.groupe.userData.roues || []) r.rotation.x += 12 * dt * 2.8;
    }
    if (this.pilote) this.piloter(dt);
    if (Math.floor(performance.now() / 250) !== this.dernierHud) { this.dernierHud = Math.floor(performance.now() / 250); this.dessinerHud(); }
  }

  commandes() {
    const c = this.m.controles;
    const t = c.touches;
    const p = this.pilote;
    const gaz = t.has("z") || t.has("w") || t.has("arrowup") || p.gaz;
    const frein = t.has("s") || t.has("arrowdown") || p.frein;
    const gauche = t.has("q") || t.has("a") || t.has("arrowleft");
    const droite = t.has("d") || t.has("arrowright");
    const braquage = Math.max(-1, Math.min(1, (droite ? 1 : 0) - (gauche ? 1 : 0) + c.joy.x));
    // le joystick vers le haut accelere aussi (pratique au pouce)
    const joyGaz = c.joy.y < -0.35;
    const joyFrein = c.joy.y > 0.55;
    // la manette : gachettes = gaz et frein (doses), stick = volant, A = frein a main
    const g = c.manette?.etat;
    const gazM = g?.gaz || 0;
    const freinM = g?.frein || 0;
    return {
      gaz: Math.max(gaz || joyGaz ? 1 : 0, gazM), frein: Math.max(frein || joyFrein ? 1 : 0, freinM), braquage: Math.max(-1, Math.min(1, braquage + (g?.x || 0))),
      freinMain: t.has(" ") || p.freinMain || g?.tenus.has("a") ? 1 : 0,
    };
  }

  piloter(dt) {
    const m = this.m;
    const c = m.controles;
    const p = this.pilote;
    const maintenant = performance.now();
    const feuVert = maintenant >= p.depart;
    const cmd = this.commandes();
    if (!feuVert || p.fini) { cmd.gaz = 0; cmd.frein = p.fini ? 1 : cmd.frein; }
    const q = C.surPiste(c.pos.x, c.pos.z);
    const Z = C.ZONE;
    const ph = p.physique;
    // le sol : l'asphalte tient, l'herbe glisse et freine ; les pneus du bord du terrain arretent
    const sol = (x, z) => { const e = C.surPiste(x, z).ecart; return e > C.LARGEUR / 2 + 0.3 ? { mu: 0.6, resistance: 1.4, y: 0 } : { mu: 1, resistance: 0.05, y: 0 }; };
    const libre = (x, z) => x > Z.x0 + 1.4 && x < Z.x1 - 1.4 && z > Z.z0 + 1.8 && z < Z.z1 - 1.4;
    const avantChoc = ph.choc;
    ph.maj(dt, cmd, sol, libre);
    if (ph.choc > avantChoc + 0.2) m.ui.toast("💥 Dans les pneus !", "", 900);
    p.v = ph.u;
    p.rot = ph.rot;
    const avant = { x: c.pos.x, z: c.pos.z };
    c.pos.x = ph.x;
    c.pos.z = ph.z;
    c.rot = ph.rot;
    c.vitesse = Math.hypot(ph.x - avant.x, ph.z - avant.z) / Math.max(dt, 0.001);
    const v = this.vehicules.get("moi");
    if (v) {
      const { roulis, tangage } = animerVehicule(v.groupe, ph, dt, { frein: cmd.frein && ph.u > 1 ? 1 : 0 });
      m.joueur.groupe.rotation.z = roulis;
      v.groupe.rotation.x = tangage;
    }
    // les traces de pneus quand on glisse
    if (ph.glisse > 0.45 && !ph.enLAir && Math.abs(ph.u) > 4) {
      for (const cote of [-0.8, 0.8]) this.traces.poser(ph.x - Math.sin(ph.rot) * 1.3 + Math.cos(ph.rot) * cote, 0, ph.z - Math.cos(ph.rot) * 1.3 - Math.sin(ph.rot) * cote, ph.rot);
    }
    this.son?.maj(ph, cmd.gaz);
    // la camera suit, derriere (et tremble un peu dans les chocs)
    let d = p.rot + Math.PI - c.lacet;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    c.lacet += d * Math.min(1, dt * 3.5);
    c.distance = 6 + Math.max(0, p.v) * 0.06;
    if (ph.choc > 0.05) c.lacet += (Math.random() - 0.5) * ph.choc * 0.05;
    // les tours : il faut passer les trois quarts du circuit, puis la ligne
    if (feuVert && !p.fini) {
      if (!p.tDebutTour) p.tDebutTour = p.depart;
      for (const k of [0.25, 0.5, 0.75]) if (p.sPrec < k && q.s >= k && q.s - p.sPrec < 0.2) p.points.add(k);
      if (p.sPrec > 0.85 && q.s < 0.15) {
        if (p.points.size === 3) this.tourFini(maintenant);
        p.points.clear();
      }
      // demi-tour sur la ligne : on n'a rien gagne
      if (p.sPrec < 0.15 && q.s > 0.85) p.points.clear();
      p.sPrec = q.s;
    }
  }

  tourFini(maintenant) {
    const m = this.m;
    const p = this.pilote;
    const temps = maintenant - p.tDebutTour;
    p.tour++;
    p.meilleur = p.meilleur ? Math.min(p.meilleur, temps) : temps;
    p.tDebutTour = maintenant;
    if (p.mode === "multi") m.reseau.envoyer({ t: "course", action: "tour", n: p.tour });
    if (p.tour >= C.TOURS) {
      p.fini = true;
      p.fin = maintenant - p.depart;
      if (p.mode === "solo") this.finSolo();
      else m.ui.toast("🏁 Arrivée !", "Attendez les autres pilotes…", 3000);
    } else m.ui.toast(`Tour ${p.tour} / ${C.TOURS}`, `${(temps / 1000).toFixed(2).replace(".", ",")} s`, 1500);
  }

  async finSolo() {
    const m = this.m;
    const p = this.pilote;
    const total = Math.round(p.fin);
    const jeu = p.vehicule === "moto" ? "course-moto" : "course-voiture";
    const r = await m.api("/api/villa/scores", { method: "POST", body: JSON.stringify({ jeu, valeur: total, duree_ms: total }) });
    if (r.ok) noterRecord(m, jeu, r.meilleur);
    const f = (ms) => `${Math.floor(ms / 60000)}:${String(((ms % 60000) / 1000).toFixed(2)).padStart(5, "0").replace(".", ",")}`;
    m.ui.banniere(`⏱ ${f(total)} en ${p.vehicule === "moto" ? "moto" : "voiture"} (meilleur tour ${f(p.meilleur)})`, r.ok ? (r.record ? "Nouveau record personnel !" : `Votre record : ${f(r.meilleur)}.`) : r.message || "", { duree: 7000 });
    setTimeout(() => { if (this.pilote === p) this.descendre(true); }, 2500);
  }

  // ---------------------------------------------------------------- l'ecran de course
  hud(visible) {
    const m = this.m;
    if (!visible) { this.el?.remove(); this.elActions?.remove(); this.el = null; this.elActions = null; return; }
    if (this.el) return;
    this.elInfo = h("b", { class: "score-foot" });
    this.elSous = h("span", { class: "sous-course" });
    this.elFeux = h("div", { class: "feux-course", "aria-live": "polite" });
    this.el = h("div", { class: "hud-foot hud-course" }, this.elInfo, this.elFeux, this.elSous,
      h("div", { class: "rangee" }, h("button", { class: "b", type: "button", texte: "Descendre", onclick: () => this.descendre() })));
    m.ui.hud.append(this.el);
    if (m.telephone) {
      const tenir = (texte, cle) => {
        const b = h("button", { class: "b b-plein", type: "button", texte });
        b.addEventListener("pointerdown", (e) => { e.preventDefault(); if (this.pilote) this.pilote[cle] = 1; });
        for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, () => { if (this.pilote) this.pilote[cle] = 0; });
        return b;
      };
      this.elActions = h("div", { class: "foot-actions" }, tenir("⬆ Gaz", "gaz"), tenir("⬇ Frein", "frein"));
      m.ui.hud.append(this.elActions);
    }
    this.dessinerHud();
  }

  dessinerHud() {
    const p = this.pilote;
    if (!this.el || !p) return;
    const maintenant = performance.now();
    const f = (ms) => `${Math.floor(ms / 60000)}:${String(((ms % 60000) / 1000).toFixed(1)).padStart(4, "0").replace(".", ",")}`;
    const avantDepart = p.depart - maintenant;
    const chrono = avantDepart > 0 ? 0 : (p.fini ? p.fin : maintenant - p.depart);
    const vitesse = Math.round(Math.abs(p.v) * 3.6);
    let place = "";
    if (p.mode === "multi" && this.etat?.joueurs) {
      // le classement en direct : tours faits, puis ordre d'arrivee
      const moi = this.m.moi?.id;
      const tries = [...this.etat.joueurs].sort((a, b) => (b.fin ? 1e9 - b.fin : b.tours) - (a.fin ? 1e9 - a.fin : a.tours));
      const k = tries.findIndex((j) => j.id === moi);
      if (k >= 0) place = ` · ${k + 1}${k ? "e" : "er"} / ${tries.length}`;
    }
    this.elInfo.textContent = `${p.vehicule === "moto" ? "🏍️" : "🏎️"} Tour ${Math.min(C.TOURS, p.tour + 1)}/${C.TOURS} · ⏱ ${f(chrono)}${place}`;
    this.elSous.textContent = `${vitesse} km/h${p.meilleur ? ` · meilleur tour ${f(p.meilleur)}` : ""}`;
    if (avantDepart > 0) {
      const n = Math.ceil(avantDepart / 1000);
      this.elFeux.textContent = n > 3 ? "🔴 Préparez-vous…" : `${"🔴".repeat(Math.max(0, 4 - n))}${"⚫".repeat(Math.min(3, n - 1))} ${n - 1 || ""}`.trim();
      this.elFeux.hidden = false;
    } else if (avantDepart > -1500) {
      this.elFeux.textContent = "🟢 PARTEZ !";
      this.elFeux.hidden = false;
    } else this.elFeux.hidden = true;
  }
}
