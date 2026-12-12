// L'aperçu 3D d'un vehicule (concession) : un petit rendu a part, un plateau tournant, ferme avec le panneau.
// Il utilise creerVehicule (les memes modeles et teintes qu'au volant) ; les interfaces 3D sont a l'ecart du moteur graphique.
import { AmbientLight, Box3, CircleGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { creerVehicule, MODELES } from "./conduite.js";
import { h } from "./interface.js";

const HAUT = 190;
const COULEURS = { voiture: "#2D9CF6", moto: "#F43F5E", velo: "#22C55E", bateau: "#F8FAFC", air: "#E2E8F0" };

// Ajoute l'apercu dans `hote` ; renvoie { montrer(type, sorte), fermer() }. Sans WebGL : un texte, jamais d'erreur.
export function apercuVehicule(hote) {
  let rendu = null;
  let actif = true;
  try {
    const canvas = document.createElement("canvas");
    hote.replaceChildren(canvas);
    const larg = Math.max(240, hote.clientWidth || 340);
    rendu = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    rendu.setSize(larg, HAUT, false);
    canvas.style.width = "100%";
    canvas.style.height = `${HAUT}px`;
    canvas.style.borderRadius = "10px";
    canvas.style.background = "linear-gradient(#1E293B, #0F172A)";
    const scene = new Scene();
    scene.userData.sansGraphisme = true;
    scene.add(new HemisphereLight("#DCEBFF", "#2B2F3A", 1.1), new AmbientLight("#FFFFFF", 0.35));
    const soleil = new DirectionalLight("#FFFFFF", 2.2);
    soleil.position.set(4, 8, 5);
    scene.add(soleil);
    const plateau = new Mesh(new CircleGeometry(1, 48), new MeshStandardMaterial({ color: "#334155", roughness: 0.6, metalness: 0.2 }));
    plateau.rotation.x = -Math.PI / 2;
    plateau.userData.sansGraphisme = true;
    scene.add(plateau);
    const camera = new PerspectiveCamera(36, larg / HAUT, 0.1, 200);
    const tourne = new Group();
    tourne.userData.sansGraphisme = true;
    scene.add(tourne);
    let courant = null;
    let rayon = 3;
    let verifie = 0;
    const cadrer = () => {
      if (!courant) return;
      const b = new Box3().setFromObject(courant);
      const t = b.getSize(new Vector3());
      rayon = Math.max(1.2, Math.max(t.x, t.z) / 2 + 0.4);
      plateau.scale.setScalar(rayon * 1.15);
      const d = Math.max(rayon * 3.1, t.y * 3.4);
      camera.position.set(0, Math.max(rayon * 0.9, t.y * 1.1), d);
      camera.lookAt(0, t.y * 0.38, 0);
    };
    const t0 = performance.now();
    const boucle = () => {
      if (!actif || !canvas.isConnected) { fermer(); return; }
      const t = (performance.now() - t0) / 1000;
      tourne.rotation.y = t * 0.6;
      if (t - verifie > 0.4) { verifie = t; cadrer(); }       // le modele 3D arrive apres coup : on recadre jusqu'a ce qu'il soit la
      rendu.render(scene, camera);
      requestAnimationFrame(boucle);
    };
    requestAnimationFrame(boucle);
    const fermer = () => {
      actif = false;
      try { rendu.dispose(); rendu.forceContextLoss?.(); } catch { /* deja ferme */ }
    };
    return {
      montrer(type, sorte) {
        if (courant) tourne.remove(courant);
        courant = creerVehicule(MODELES[type] ? type : "woro", COULEURS[sorte] || COULEURS.voiture);
        courant.userData.sansGraphisme = true;
        tourne.add(courant);
        verifie = -1;
        cadrer();
      },
      fermer,
    };
  } catch (e) {
    hote.replaceChildren(h("p", { class: "note", texte: "Aperçu 3D indisponible sur cet appareil." }));
    console.warn("apercu vehicule", e);
    return { montrer() {}, fermer() { actif = false; try { rendu?.dispose(); } catch { /* rien */ } } };
  }
}
