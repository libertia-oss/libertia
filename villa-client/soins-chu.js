// Les SOINS au CHU, en 3D (M1 / B12) : au lieu d'une fenetre avec un bouton, un fondu mene dans une chambre de soins : le patient est
// allonge dans un lit, une soignante vient a son chevet, on entend le monitoring, puis un second fondu ramene devant le CHU.
// Le serveur ne change pas : le message est toujours `{ t: "vie", action: "soigner" }` (3 000 F, energie au maximum, decides par
// `soigner` cote serveur ; il refuse hors du CHU ou sans argent). Le joueur ne bouge pas : la scene est posee loin du monde, seule la
// camera y va (controles.vueLibre, comme basket-cameras.js) ; le serveur voit donc toujours le joueur devant le CHU.
// Escape avant l'appel au serveur annule sans rien payer. Regles du moteur graphique : matiere() / lumineux(), scene.add normal.
import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, PlaneGeometry, PointLight } from "three";
import { lumineux, matiere } from "./graphisme.js";

export const SALLE_SOINS = { x: -6900, z: -6900 };           // loin du monde (les salles des interieurs sont en -6000)
const AVATAR_SOIGNANTE = {
  peau: "#7A4A2A", cheveux: "court", couleurCheveux: "#1B1612", tenue: "tshirt", motif: "uni", couleurTenue: "#F8FAFC", couleur2: "#38BDF8",
  bas: "#F8FAFC", typeBas: "pantalon", chaussures: "#F8FAFC", accessoire: "aucun", accessoire2: "aucun",
};
// les temps de la scene (secondes depuis la fin du premier fondu)
export const TEMPS = { marche: 1.8, parole: 2.0, appel: 2.4, fin: 5.2, limiteAnnulation: 2.4 };

let salle = null;
let enCours = false;
let moteurSalle = null;

function construireSalle(moteur) {
  const g = new Group(); g.name = "salle-soins"; g.position.set(SALLE_SOINS.x, 0, SALLE_SOINS.z);
  const M = (c, o = {}) => matiere(moteur, { color: c, roughness: 0.65, ...o });
  const boite = (mat, l, hh, p, x, y, z) => { const m = new Mesh(new BoxGeometry(l, hh, p), mat); m.position.set(x, y + hh / 2, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const cyl = (mat, r, hh, x, y, z) => { const m = new Mesh(new CylinderGeometry(r, r, hh, 12), mat); m.position.set(x, y + hh / 2, z); m.castShadow = true; g.add(m); return m; };
  // la piece : 7 x 6 m, 3 m de haut, ouverte sur le dessus (la lumiere du monde y entre), une grande baie au fond
  boite(M("#CFE3EA", { roughness: 0.4 }), 7, 0.1, 6, 0, -0.1, 0);                                // le sol (lino clair)
  const mur = M("#F3F6F8", { roughness: 0.9 });
  boite(mur, 7, 3, 0.2, 0, 0, -3); boite(mur, 0.2, 3, 6, -3.5, 0, 0); boite(mur, 0.2, 3, 6, 3.5, 0, 0);
  boite(M("#9CC9D6"), 7, 0.9, 0.22, 0, 0, -3);                                                    // la bande bleue du bas du mur
  const baie = new Mesh(new PlaneGeometry(3.4, 1.4), lumineux({ color: "#CFEAFF", intensite: 1.1, side: DoubleSide })); baie.position.set(-1.2, 1.7, -2.88); g.add(baie);
  const croix = new Group(); croix.position.set(2.2, 2.0, -2.88);
  const rouge = lumineux({ color: "#DC2626" }); for (const [w, hh] of [[0.7, 0.22], [0.22, 0.7]]) { const k = new Mesh(new BoxGeometry(w, hh, 0.04), rouge); croix.add(k); }
  g.add(croix);
  // le lit : cadre metallique, sommier, matelas, oreiller, drap remonte a mi-corps, rambardes
  const metal = M("#B8BFC6", { metalness: 0.7, roughness: 0.3 });
  boite(metal, 1.0, 0.1, 2.1, 0, 0.3, 0.05); for (const [x, z] of [[-0.45, -0.95], [0.45, -0.95], [-0.45, 1.0], [0.45, 1.0]]) cyl(M("#555B63", { metalness: 0.5 }), 0.04, 0.3, x, 0, z);
  boite(M("#F1F5F9", { roughness: 0.95 }), 0.92, 0.18, 2.0, 0, 0.4, 0.05);
  boite(M("#FFFFFF", { roughness: 0.95 }), 0.5, 0.1, 0.32, 0, 0.58, -0.75);
  boite(M("#7FB7D6", { roughness: 0.95 }), 0.95, 0.06, 1.0, 0, 0.58, 0.55);
  boite(metal, 1.0, 0.7, 0.06, 0, 0.3, -1.0); boite(metal, 1.0, 0.45, 0.06, 0, 0.3, 1.1);
  for (const x of [-0.5, 0.5]) boite(metal, 0.04, 0.3, 1.0, x, 0.62, 0.3);
  // le monitoring (ecran qui brille, courbe verte), le pied de perfusion et sa poche
  boite(M("#2B2F36"), 0.5, 1.1, 0.4, -1.3, 0, -0.9); boite(M("#111827", { roughness: 0.2 }), 0.46, 0.34, 0.04, -1.3, 1.1, -0.7);
  const ecran = new Mesh(new PlaneGeometry(0.4, 0.26), lumineux({ color: "#34D399", intensite: 1.2 })); ecran.position.set(-1.3, 1.27, -0.675); g.add(ecran);
  cyl(metal, 0.025, 1.9, 0.85, 0, -0.55); boite(metal, 0.5, 0.04, 0.04, 0.85, 1.85, -0.55);
  boite(M("#D8EEF7", { transparent: true, opacity: 0.8 }), 0.14, 0.26, 0.05, 0.85, 1.55, -0.55);
  // une chaise, une petite table roulante, un lavabo
  boite(M("#9AA3AD"), 0.5, 0.05, 0.5, 2.3, 0.45, 1.4); cyl(M("#555B63"), 0.04, 0.45, 2.3, 0, 1.4); boite(M("#9AA3AD"), 0.5, 0.45, 0.05, 2.3, 0.5, 1.63);
  boite(M("#E5E7EB"), 0.7, 0.04, 0.5, 1.7, 0.75, -0.3); cyl(M("#9CA3AF"), 0.03, 0.75, 1.7, 0, -0.3);
  // les lumieres de la chambre (la nuit comme le jour)
  for (const [x, z] of [[0, -1], [0, 1.5]]) { const l = new PointLight("#FFF6E5", 14, 12, 1.6); l.position.set(x, 2.8, z); g.add(l); }
  g.visible = false;
  return g;
}

// L'avatar de la soignante marche jusqu'au chevet ; le patient (le joueur lui-meme) est allonge sur le dos, les hanches sur le matelas.
// `vv` : la ville jouee (vieville.js). Retourne une promesse finie quand la scene est terminee (ou annulee).
export async function jouerSoins(vv) {
  if (enCours) return;
  const m = vv.m;
  const { creerAvatar } = await import("./avatar.js");
  enCours = true;
  const c = m.controles;
  const avant = { vueLibre: c.vueLibre, bloque: c.bloque, joueurVisible: m.joueur?.groupe?.visible };
  if (!salle || moteurSalle !== m) { salle?.removeFromParent(); salle = construireSalle(m); moteurSalle = m; m.scene.add(salle); }
  let patient = null; let soignante = null; let abandon = false; let envoye = false; let fini = false; let t0 = 0; let derniere = 0;
  const touche = (e) => { if (e.key === "Escape") abandon = true; };
  addEventListener("keydown", touche);
  const hud = document.createElement("div"); hud.className = "monde-activite-score"; hud.hidden = true; document.body.append(hud);
  const aller = { de: { x: 1.9, z: 3.6 }, vers: { x: 0.95, z: 0.1 } };
  const cam = (t) => { const u = Math.min(1, t / TEMPS.fin); m.camera.position.set(-3.3 + u * 0.8, 2.4 - u * 0.25, 3.8 - u * 0.5).add({ x: SALLE_SOINS.x, y: 0, z: SALLE_SOINS.z }); m.camera.lookAt(SALLE_SOINS.x + 0.35, 0.85, SALLE_SOINS.z + 0.25); };
  const boucle = (maintenant) => {
    if (fini) return;
    const t = (maintenant - t0) / 1000; const dt = Math.min(0.05, (maintenant - derniere) / 1000 || 0.016); derniere = maintenant;
    if (t0) {
      const u = Math.min(1, t / TEMPS.marche);
      const x = aller.de.x + (aller.vers.x - aller.de.x) * u; const z = aller.de.z + (aller.vers.z - aller.de.z) * u;
      soignante.groupe.position.set(SALLE_SOINS.x + x, 0, SALLE_SOINS.z + z);
      soignante.groupe.rotation.y = u < 1 ? Math.atan2(aller.vers.x - aller.de.x, aller.vers.z - aller.de.z) : -Math.PI / 2;
      soignante.animer(dt, t, u < 1 ? 1.6 : 0);
      patient.animer(dt, t, 0);
      cam(t);
    }
    requestAnimationFrame(boucle);
  };
  const etape = (ms) => new Promise((r) => setTimeout(r, ms));
  const nettoyer = () => {
    fini = true; removeEventListener("keydown", touche); hud.remove();
    if (salle) salle.visible = false;
    for (const a of [patient, soignante]) if (a) { a.groupe.removeFromParent(); try { a.liberer?.(); } catch { /* deja libere */ } }
    c.vueLibre = avant.vueLibre; c.bloque = avant.bloque;
    if (m.joueur?.groupe && avant.joueurVisible !== undefined) m.joueur.groupe.visible = avant.joueurVisible;
    enCours = false;
  };
  try {
    // 1. fondu au noir, puis on installe la scene (le joueur reste devant le CHU : seule la camera va dans la chambre)
    await new Promise((resolve) => vv.fondu(() => {
      c.bloque = true; c.vueLibre = true;
      if (m.joueur?.groupe) m.joueur.groupe.visible = false;
      salle.visible = true;
      patient = creerAvatar(m.avatar, { nom: "", couleur: m.moi?.couleur || "#2D9CF6" });
      patient.groupe.position.set(SALLE_SOINS.x, 0.62, SALLE_SOINS.z + 0.1); patient.activite(17); patient.releve?.(0.18, 0);
      soignante = creerAvatar(AVATAR_SOIGNANTE, { nom: "Infirmière", couleur: "#38BDF8", badge: "Soignante" });
      soignante.groupe.position.set(SALLE_SOINS.x + aller.de.x, 0, SALLE_SOINS.z + aller.de.z);
      m.scene.add(patient.groupe, soignante.groupe);
      hud.hidden = false; hud.textContent = "🏥 Chambre de soins · Échap : annuler";
      t0 = performance.now(); derniere = t0; cam(0); requestAnimationFrame(boucle);
      resolve();
    }));
    // 2. la scene : la soignante vient au chevet et parle ; avant TEMPS.appel on peut annuler (rien n'est paye)
    await etape(TEMPS.parole * 1000);
    soignante.dire?.("Détendez-vous, je m’occupe de vous.", t0 / 1000, 3.2);
    await etape((TEMPS.appel - TEMPS.parole) * 1000);
    if (abandon) { m.ui.toast("🏥 Soins annulés", "Rien n’a été payé."); }
    else {
      hud.textContent = "🏥 Soins en cours…";
      m.reseau.envoyer({ t: "vie", action: "soigner" }); envoye = true;                          // le serveur décide : 3 000 F, énergie au maximum
      await etape((TEMPS.fin - TEMPS.appel) * 1000);
    }
    // 3. second fondu : retour devant le CHU
    await new Promise((resolve) => vv.fondu(() => { nettoyer(); resolve(); }));
  } catch (e) {
    console.error("soins-chu", e);
    nettoyer();
    if (!envoye) m.reseau.envoyer({ t: "vie", action: "soigner" });                              // la scène a échoué : on soigne quand même (le serveur décide)
  }
}

export const enScene = () => enCours;
