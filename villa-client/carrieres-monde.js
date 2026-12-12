// Ce que la carriere pose DANS le monde (plan J2) a la place du calque plein ecran : un tableau noir 3D pour les cours du professeur,
// et une bulle de choix collee a un personnage (eleve, partenaire, conjoint) pour la rencontre, le mariage et les reponses du cours.
// Rien ici ne decide d'un gain : on affiche, la mission (carrieres.js) compte, le serveur verse (villa-serveur/ville-carrieres.js).
import { BoxGeometry, CanvasTexture, Group, Mesh, PlaneGeometry, SRGBColorSpace, Vector3 } from "three";
import { matiere } from "./graphisme.js";
import { h } from "./interface.js";

// coupe un texte en lignes qui tiennent dans `largeur` pixels
function lignes(ctx, texte, largeur) {
  const mots = String(texte).split(/\s+/);
  const sortie = [];
  let ligne = "";
  for (const mot of mots) {
    const essai = ligne ? `${ligne} ${mot}` : mot;
    if (ligne && ctx.measureText(essai).width > largeur) { sortie.push(ligne); ligne = mot; } else ligne = essai;
  }
  if (ligne) sortie.push(ligne);
  return sortie;
}

// Un tableau noir sur pied, pose en (x, z) du MONDE, tourne vers le joueur (cap : la direction du joueur vers le tableau, en radians).
// dessiner({ entete, question, reponses, bonne }) ecrit a la craie ; retirer() le fait disparaitre.
export function tableauNoir(m, x, z, cap, y = 0) {
  const L = 1024; const H = 512;
  const toile = document.createElement("canvas");
  toile.width = L; toile.height = H;
  const ctx = toile.getContext("2d");
  const tex = new CanvasTexture(toile);
  tex.colorSpace = SRGBColorSpace;
  const craie = (entete = "", question = "", reponses = [], bonne = -1) => {
    ctx.fillStyle = "#1F3D2E"; ctx.fillRect(0, 0, L, H);
    ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = 6; ctx.strokeRect(10, 10, L - 20, H - 20);
    ctx.fillStyle = "#BFE3D0"; ctx.font = "600 34px system-ui, sans-serif"; ctx.textBaseline = "top";
    ctx.fillText(entete, 36, 28);
    ctx.fillStyle = "#FFFFFF"; ctx.font = "700 46px system-ui, sans-serif";
    let ligneY = 96;
    for (const l of lignes(ctx, question, L - 72).slice(0, 5)) { ctx.fillText(l, 36, ligneY); ligneY += 58; }
    // les reponses n'apparaissent qu'une fois la question close (bonne >= 0) : le tableau corrige comme un vrai cours
    if (bonne >= 0 && reponses[bonne] != null) {
      ctx.fillStyle = "#FDE68A"; ctx.font = "700 40px system-ui, sans-serif";
      for (const l of lignes(ctx, `✔ ${reponses[bonne]}`, L - 72).slice(0, 2)) { ctx.fillText(l, 36, Math.min(H - 110, ligneY + 24)); ligneY += 50; }
    }
    tex.needsUpdate = true;
    g.userData.texte = `${entete} | ${question}${bonne >= 0 ? ` | ${reponses[bonne]}` : ""}`;
  };
  const g = new Group();
  g.name = "tableau-cours";
  const bois = matiere(m, { color: "#6B4A2B", roughness: 0.8, metalness: 0 });
  const cadre = new Mesh(new BoxGeometry(5.4, 2.9, 0.14), bois);
  cadre.position.y = 2.1;
  const ardoise = new Mesh(new PlaneGeometry(5.0, 2.5), matiere(m, { map: tex, emissive: "#FFFFFF", emissiveMap: tex, emissiveIntensity: 0.3, roughness: 0.9, metalness: 0 }));
  ardoise.position.set(0, 2.1, 0.075);
  const pied1 = new Mesh(new BoxGeometry(0.14, 1.1, 0.14), bois); pied1.position.set(-2.2, 0.55, 0);
  const pied2 = new Mesh(new BoxGeometry(0.14, 1.1, 0.14), bois); pied2.position.set(2.2, 0.55, 0);
  g.add(cadre, ardoise, pied1, pied2);
  g.position.set(x, y - 0.3, z);
  g.rotation.y = cap + Math.PI;                       // la face (+z) regarde le joueur
  m.scene.add(g);
  craie();
  return {
    g, dessiner: ({ entete, question, reponses, bonne }) => craie(entete, question, reponses, bonne),
    retirer() {
      g.removeFromParent();
      for (const o of [cadre, ardoise, pied1, pied2]) { o.geometry.dispose(); o.material.dispose(); }
      tex.dispose();
    },
  };
}

// Une bulle de choix collee a un personnage : suit sa tete a l'ecran, reste entiere dans la fenetre (au telephone aussi), et se pose en bas
// quand le personnage est derriere la camera (ou quand ancre vaut "bas" : posee en bas de l'ecran, pour ne rien cacher du decor, comme le tableau). cible() rend { x, y, z } (monde, au-dessus de la tete) ou null.
// choix : [{ texte, bon? }] ; surChoix(i, bouton) est appele une fois par reponse. Rend { el, marquer(bon, mauvais), retirer }.
export function bulle(m, { couleur, cible, ancre = "tete", entete = "", texte = "", choix = [], surChoix }) {
  const boutons = choix.map((c, i) => h("button", { class: "b", type: "button", texte: c.texte, onclick: (e) => { if (el.dataset.ferme) return; surChoix?.(i, e.currentTarget); } }));
  const elTete = h("div", { class: "cb-tete" }, h("span", { texte: entete }), h("span", { class: "cb-temps" }));
  const el = h("div", { class: "carr-bulle", role: "group", "aria-label": entete || "Choix", style: couleur ? { "--c": couleur } : undefined },
    elTete, texte ? h("p", { class: "cb-texte", texte }) : "", h("div", { class: "cb-choix" }, ...boutons));
  m.ui.hud.append(el);
  const v = new Vector3();
  let anim = 0;
  const placer = () => {
    if (!el.isConnected) return;
    const W = innerWidth; const Ht = innerHeight;
    const lb = el.offsetWidth || 320; const hb = el.offsetHeight || 200;
    const c = ancre === "bas" ? null : cible?.();
    let px = W / 2; let py = Ht - hb - 16;
    if (c) {
      v.set(c.x, c.y, c.z).project(m.camera);
      if (v.z < 1 && Math.abs(v.x) < 1.6 && Math.abs(v.y) < 1.6) { px = (v.x * 0.5 + 0.5) * W; py = (-v.y * 0.5 + 0.5) * Ht - hb - 10; }
    }
    // au telephone la bulle ne passe pas sous la barre du haut ni sous le bas de l'ecran
    const x = Math.max(8, Math.min(W - lb - 8, px - lb / 2));
    const y = Math.max(130, Math.min(Ht - hb - 8, py));
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    anim = requestAnimationFrame(placer);
  };
  placer();
  return {
    el,
    temps: (t) => { elTete.lastChild.textContent = t; },
    // marque la bonne reponse et la mauvaise choisie, et ferme les boutons
    marquer(bon, mauvais = -1) {
      el.dataset.ferme = "1";
      boutons.forEach((b, i) => { b.disabled = true; if (i === bon) b.classList.add("bon"); else if (i === mauvais) b.classList.add("faux"); });
    },
    focus: () => boutons[0]?.focus({ preventScroll: true }),
    retirer() { cancelAnimationFrame(anim); el.remove(); },
  };
}
