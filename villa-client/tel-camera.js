// L'appareil photo et la galerie du telephone.
//  - le viseur montre le jeu en direct (le dessin du moteur est recopie a chaque image, via moteur.apresRendu) ;
//  - la photo est prise DANS la boucle de rendu : on dessine la scene (camera avant : la camera passe devant le joueur),
//    on copie l'image, puis on redessine normalement ;
//  - le modele du telephone decide de tout : definition de l'image, zoom, mode nuit, camera avant, nombre de photos gardees.
import { h } from "./interface.js";
import { batterie, galerie, telActif } from "./tel-etat.js";
import * as V from "../lib/jeux/ville.js";

const RATIO = 3 / 4;                                  // largeur / hauteur d'une photo

// la nuit, de 0 (plein jour) a 1 (nuit noire) ; en villa (sans ciel du jeu) : 0
const nuitDe = (m) => (m.vieVille && V.dansZone(m.controles.pos.x, m.controles.pos.z) ? Math.max(0, Math.min(1, 1 - (m.vieVille.jour ?? 1))) : 0);

function clic(m) {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    m.ui.audio = m.ui.audio || new C();
    const a = m.ui.audio;
    if (a.state === "suspended") a.resume();
    const n = a.createBuffer(1, Math.floor(a.sampleRate * 0.06), a.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2 * 0.35;
    const s = a.createBufferSource();
    s.buffer = n;
    s.connect(a.destination);
    s.start();
  } catch { /* pas de son */ }
}

// Prend la photo (appele dans la boucle de rendu, juste apres le dessin normal). Rend une toile 2D.
function capturer(m, { selfie, zoom, nuit }) {
  const cam = m.camera;
  const rendu = m.renderer;
  const cap = telActif(m).cap;
  const source = rendu.domElement;
  const nuitJeu = nuitDe(m);
  const sauve = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov };
  const redessiner = () => { m.graphisme?.avantRendu?.(); const c = m.composition?.(); if (c) c.rendre(); else rendu.render(m.scene, cam); };
  if (selfie) {
    // la camera passe devant le joueur et le regarde (il regarde dans le sens de controles.rot)
    const c = m.controles;
    const y = (m.place ? m.place.y : c.y) || 0;
    const ax = Math.sin(c.rot);
    const az = Math.cos(c.rot);
    cam.position.set(c.pos.x + ax * 1.9, y + 1.6, c.pos.z + az * 1.9);
    cam.lookAt(c.pos.x, y + 1.45, c.pos.z);
    cam.fov = 52;
  } else cam.fov = sauve.fov / zoom;
  cam.updateProjectionMatrix();
  redessiner();
  const W = Math.min(cap.photoLarg, Math.round(Math.min(source.width, source.height * RATIO)));
  const H = Math.round(W / RATIO);
  const toile = document.createElement("canvas");
  toile.width = W; toile.height = H;
  const g = toile.getContext("2d");
  // on recadre au milieu pour avoir le format de la photo (3:4)
  const sw = Math.min(source.width, source.height * RATIO);
  const sh = sw / RATIO;
  g.drawImage(source, (source.width - sw) / 2, (source.height - sh) / 2, sw, sh, 0, 0, W, H);
  if (selfie) { const t = document.createElement("canvas"); t.width = W; t.height = H; t.getContext("2d").drawImage(toile, 0, 0); g.save(); g.translate(W, 0); g.scale(-1, 1); g.drawImage(t, 0, 0); g.restore(); }
  // la nuit : sans mode nuit, l'image est sombre et granuleuse ; avec, elle est eclaircie et lissee
  if (nuitJeu > 0.25) {
    if (nuit && cap.nuit) {
      g.save(); g.globalCompositeOperation = "screen"; g.globalAlpha = 0.55 * nuitJeu; g.drawImage(toile, 0, 0); g.globalAlpha = 0.3 * nuitJeu; g.drawImage(toile, 0, 0); g.restore();
    } else {
      g.fillStyle = `rgba(0,0,0,${0.22 * nuitJeu})`; g.fillRect(0, 0, W, H);
      const grains = Math.floor(W * H * 0.012 * nuitJeu);
      for (let i = 0; i < grains; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},0.18)`; g.fillRect(Math.random() * W, Math.random() * H, 1.4, 1.4); }
    }
  }
  // on remet la camera comme avant et on redessine l'image normale (c'est elle qui sera affichee)
  cam.position.copy(sauve.p); cam.quaternion.copy(sauve.q); cam.fov = sauve.fov; cam.updateProjectionMatrix();
  redessiner();
  return toile;
}

// ---------------------------------------------------------------- l'appli Appareil photo
export function appCamera(os, corps) {
  const m = os.m;
  const { cap } = telActif(m);
  const etat = { zoom: 1, selfie: false, nuit: cap.nuit, actif: true, demande: false, derniere: 0 };
  const viseur = h("canvas", { class: "cam-viseur", "aria-label": "Viseur de l’appareil photo" });
  const flash = h("div", { class: "cam-flash" });
  const info = h("div", { class: "cam-info" });
  const vignette = h("button", { class: "cam-vignette", type: "button", "aria-label": "Ouvrir la galerie", onclick: () => os.ouvrirApp("galerie") });
  const declencheur = h("button", { class: "cam-declencheur", type: "button", "aria-label": "Prendre la photo (Espace)", onclick: () => declencher() }, h("span"));
  const bascule = h("button", { class: "cam-bascule", type: "button", "aria-label": "Changer de caméra", texte: "🔄", onclick: () => {
    if (!cap.selfie) { m.ui.toast("Pas de caméra avant", "Ce modèle n’a qu’un objectif au dos."); return; }
    if (m.vieVille?.volant) { m.ui.toast("Pas de selfie au volant."); return; }
    etat.selfie = !etat.selfie; etat.zoom = 1; majInfo();
  } });
  const zooms = h("div", { class: "cam-zooms" });
  const nuitBouton = h("button", { class: "cam-nuit", type: "button", onclick: () => { etat.nuit = !etat.nuit; majInfo(); } });
  const dessinerZooms = () => {
    const choix = [1, 2, 3, 5, 8, 10].filter((z) => z <= cap.zoomMax);
    zooms.replaceChildren(...(choix.length > 1 && !etat.selfie ? choix.map((z) => h("button", { class: `cam-zoom${Math.abs(etat.zoom - z) < 0.05 ? " actif" : ""}`, type: "button", texte: `${z}×`, onclick: () => { etat.zoom = z; majInfo(); } })) : []));
  };
  const majInfo = () => {
    dessinerZooms();
    nuitBouton.hidden = !cap.nuit || nuitDe(m) < 0.25;
    nuitBouton.textContent = etat.nuit ? "🌙 Mode nuit : oui" : "🌙 Mode nuit : non";
    info.textContent = `${etat.selfie ? "Caméra avant" : "Caméra arrière"} · ${cap.photoLarg} px${etat.selfie ? "" : ` · ${etat.zoom.toFixed(etat.zoom % 1 ? 1 : 0)}×`}`;
  };
  // on recompte les photos juste avant de prendre (la galerie peut avoir change depuis l'ouverture)
  const declencher = async () => { await majStock(); etat.demande = true; };
  const stock = h("small", { class: "cam-stock" });
  const majStock = async () => {
    const liste = await galerie.lister(m.moi.id);
    stock.textContent = `${liste.length} / ${cap.photosMax} photos`;
    vignette.style.backgroundImage = liste[0] ? `url(${liste[0].mini})` : "";
    etat.plein = liste.length >= cap.photosMax;
  };
  corps.classList.add("cam-corps");
  corps.replaceChildren(h("div", { class: "cam-cadre" }, viseur, flash, info, zooms), nuitBouton, h("div", { class: "cam-commandes" }, vignette, declencheur, bascule), stock);
  majInfo(); majStock();

  // le direct : a chaque image du jeu, on recopie le dessin dans le viseur (a 30 par seconde au plus)
  const g = viseur.getContext("2d");
  const boucle = () => {
    if (!etat.actif) return;
    const rendu = m.renderer.domElement;
    const t = performance.now();
    if (etat.demande) {
      etat.demande = false;
      if (batterie.niveau(m) < 3) m.ui.toast("🪫 Batterie trop faible", "Branchez le téléphone pour prendre des photos.");
      else if (etat.plein) m.ui.toast("📦 Stockage plein", "Supprimez des photos dans la galerie (ou prenez un modèle avec plus de Go).");
      else {
        try {
          const toile = capturer(m, etat);
          os.flashPhoto(flash);
          clic(m);
          enregistrer(m, toile, etat.selfie, cap).then(() => { majStock(); batterie.consommer(m, 0.15); });
        } catch (e) { console.warn("photo", e); m.ui.toast("La photo a échoué."); }
      }
    } else if (os.pile.at(-1)?.corps === corps && t - etat.derniere > (m.qualite === "economie" ? 66 : 33)) {
      etat.derniere = t;
      const W = viseur.clientWidth;
      const H = viseur.clientHeight;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      if (W && H) {
        if (viseur.width !== Math.round(W * dpr)) { viseur.width = Math.round(W * dpr); viseur.height = Math.round(H * dpr); }
        const ratio = W / H;
        if (etat.selfie) {
          // en camera avant, le viseur montre la vue normale (la vraie vue de selfie n'est calculee qu'a la prise)
          g.save(); g.translate(viseur.width, 0); g.scale(-1, 1);
          const sw = Math.min(rendu.width, rendu.height * ratio); const sh = sw / ratio;
          g.drawImage(rendu, (rendu.width - sw) / 2, (rendu.height - sh) / 2, sw, sh, 0, 0, viseur.width, viseur.height);
          g.restore();
        } else {
          const sw = Math.min(rendu.width, rendu.height * ratio) / etat.zoom; const sh = sw / ratio;
          g.drawImage(rendu, (rendu.width - sw) / 2, (rendu.height - sh) / 2, sw, sh, 0, 0, viseur.width, viseur.height);
        }
      }
    }
    m.apresRendu = boucle;
  };
  m.apresRendu = boucle;
  // pincer ou molette pour zoomer, Espace pour prendre la photo
  viseur.addEventListener("wheel", (e) => { e.preventDefault(); if (etat.selfie) return; etat.zoom = Math.max(1, Math.min(cap.zoomMax, etat.zoom * (e.deltaY < 0 ? 1.12 : 0.89))); majInfo(); }, { passive: false });
  const doigts = new Map();
  let ecart = 0;
  viseur.addEventListener("pointerdown", (e) => { doigts.set(e.pointerId, e); if (doigts.size === 2) { const [a, b] = [...doigts.values()]; ecart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); } });
  viseur.addEventListener("pointermove", (e) => {
    if (!doigts.has(e.pointerId)) return;
    doigts.set(e.pointerId, e);
    if (doigts.size === 2 && !etat.selfie) {
      const [a, b] = [...doigts.values()];
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (ecart) etat.zoom = Math.max(1, Math.min(cap.zoomMax, etat.zoom * (d / ecart)));
      ecart = d;
      majInfo();
    }
  });
  const lacher = (e) => { doigts.delete(e.pointerId); ecart = 0; };
  viseur.addEventListener("pointerup", lacher);
  viseur.addEventListener("pointercancel", lacher);
  const touche = (e) => {
    if (!corps.isConnected) return;
    if (e.key === " " || e.key === "Enter" && e.target === document.body) { e.preventDefault(); declencher(); }
    else if (e.key === "+" || e.key === "=") { etat.zoom = Math.min(cap.zoomMax, etat.zoom + 0.5); majInfo(); }
    else if (e.key === "-") { etat.zoom = Math.max(1, etat.zoom - 0.5); majInfo(); }
    else if (e.key === "s" || e.key === "S") bascule.click();
  };
  addEventListener("keydown", touche);
  return () => { etat.actif = false; if (m.apresRendu === boucle) m.apresRendu = null; removeEventListener("keydown", touche); };
}

async function enregistrer(m, toile, selfie, cap) {
  const url = toile.toDataURL("image/jpeg", cap.photoQualite);
  const mini = document.createElement("canvas");
  mini.width = 150; mini.height = Math.round(150 / RATIO);
  mini.getContext("2d").drawImage(toile, 0, 0, mini.width, mini.height);
  const vv = m.vieVille;
  const lieu = vv && V.dansZone(m.controles.pos.x, m.controles.pos.z) ? (V.LIEUX.find((l) => { const p = V.versLocal(m.controles.pos.x, m.controles.pos.z); return p.x >= l.x0 && p.x <= l.x1 && p.z >= l.z0 && p.z <= l.z1; })?.nom || "").replace(/\s*\(.*\)$/, "") : "La villa du club";
  await galerie.ajouter({ compte: m.moi.id, t: Date.now(), url, mini: mini.toDataURL("image/jpeg", 0.6), w: toile.width, h: toile.height, selfie, lieu });
}

// ---------------------------------------------------------------- l'appli Galerie
export function appGalerie(os, corps, { choisir = null } = {}) {
  const m = os.m;
  const { cap } = telActif(m);
  let liste = [];
  const grille = h("div", { class: "gal-grille" });
  const entete = h("p", { class: "note gal-compte" });
  corps.classList.add("gal-corps");
  const dessiner = async () => {
    liste = await galerie.lister(m.moi.id);
    entete.textContent = `${liste.length} / ${cap.photosMax} photos · ${cap.stockage} Go`;
    grille.replaceChildren(...(liste.length
      ? liste.map((p, i) => h("button", { class: "gal-photo", type: "button", "aria-label": `Photo du ${new Date(p.t).toLocaleString("fr-FR")}`, style: { "background-image": `url(${p.mini})` }, onclick: () => (choisir ? choisir(p) : voir(i)) }))
      : [h("p", { class: "note", texte: "Aucune photo pour l’instant. Ouvrez l’appareil photo 📷 et touchez le rond blanc." })]));
  };
  const voir = async (i) => {
    const p = liste[i];
    const entiere = await galerie.lire(p.id);
    if (!entiere) { dessiner(); return; }
    const vue = h("div", { class: "gal-vue" });
    const barre = h("div", { class: "rangee gal-actions" },
      h("button", { class: "b", type: "button", texte: "‹", "aria-label": "Photo précédente", disabled: i === 0 ? true : undefined, onclick: () => { os.retirerVue(); voir(i - 1); } }),
      h("button", { class: "b", type: "button", texte: "🖼️ Fond d’écran", onclick: () => { os.definirFondPhoto(entiere.url); m.ui.toast("🖼️ Fond d’écran changé."); } }),
      h("button", { class: "b", type: "button", texte: "✉️ Envoyer", onclick: () => os.partagerPhoto(entiere) }),
      h("button", { class: "b b-rouge", type: "button", texte: "🗑️", "aria-label": "Supprimer", onclick: async () => { await galerie.supprimer(p.id); os.retirerVue(); dessiner(); } }),
      h("button", { class: "b", type: "button", texte: "›", "aria-label": "Photo suivante", disabled: i >= liste.length - 1 ? true : undefined, onclick: () => { os.retirerVue(); voir(i + 1); } }));
    vue.append(h("img", { class: "gal-grande", src: entiere.url, alt: "Photo", width: entiere.w, height: entiere.h }),
      h("small", { class: "note", texte: `${new Date(p.t).toLocaleString("fr-FR")}${p.lieu ? ` · ${p.lieu}` : ""}${p.selfie ? " · selfie" : ""} · ${entiere.w}×${entiere.h}` }), barre);
    os.pousserVue("Photo", vue);
  };
  corps.replaceChildren(entete, grille);
  dessiner();
}
