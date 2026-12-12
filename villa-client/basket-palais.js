// L'ambiance du Palais des sports pendant un match de basket : un tableau d'affichage suspendu au-dessus du parquet (nom
// et blason des equipes, score, chrono du match, 24 secondes) et des projecteurs de salle qui balaient le terrain quand
// on marque. Tout est pose dans la scene avec scene.add (le moteur graphique s'en occupe : ombres, halo de nuit...).
// Le tableau lit seulement l'etat envoye par le serveur : il ne decide de rien.
import { BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, Mesh, SpotLight, SRGBColorSpace, Vector3, AdditiveBlending, DoubleSide, LinearFilter } from "three";
import { lumineux, matiere } from "./graphisme.js";
import { dessinerBlason } from "./basket-identite.js";

const HAUT = 6.3;           // hauteur du centre du tableau (la salle fait 8 m sous la voute)
const L_TABLEAU = 3.4;
const H_TABLEAU = 1.7;
const PROJECTEURS = [[-6.2, -5.4], [6.2, -5.4], [-6.2, 5.4], [6.2, 5.4]];   // decalages par rapport au centre du terrain
const H_PROJECTEUR = 7.3;

const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

export class PalaisBasket {
  // centre : { x, z } du terrain (monde) ; equipes : l'identite des deux equipes (basket-identite.js)
  constructor(moteur, centre, equipes) {
    this.m = moteur;
    this.equipes = equipes;
    this.centre = centre;
    this.qualite = moteur.qualite;
    this.fete = null;
    this.signature = "";
    this.groupe = new Group();
    this.groupe.userData.sansOmbre = true;
    this.construireTableau();
    this.construireProjecteurs();
    moteur.scene.add(this.groupe);
  }

  // ------------------------------------------------------------------ le tableau d'affichage : un cube, une face de chaque cote
  construireTableau() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 512;
    this.toile = c;
    this.g = c.getContext("2d");
    this.texture = new CanvasTexture(c);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    const ecran = lumineux({ map: this.texture, intensite: 1 });
    const coque = matiere(this.m, { color: "#111827", roughness: 0.5, metalness: 0.4 });
    // dans l'ordre de BoxGeometry : +x, -x, haut, bas, +z, -z (les faces verticales montrent l'ecran)
    const cube = new Mesh(new BoxGeometry(L_TABLEAU, H_TABLEAU, L_TABLEAU * 0.9), [ecran, ecran, coque, coque, ecran, ecran]);
    cube.position.set(this.centre.x, HAUT, this.centre.z);
    cube.userData.sansOmbre = true;
    this.groupe.add(cube);
    // quatre cables jusqu'a la voute
    const cable = matiere(this.m, { color: "#1F2937", roughness: 0.8 });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const f = new Mesh(new CylinderGeometry(0.02, 0.02, 1.5, 6), cable);
      f.position.set(this.centre.x + sx * L_TABLEAU * 0.45, HAUT + H_TABLEAU / 2 + 0.75, this.centre.z + sz * L_TABLEAU * 0.4);
      f.userData.sansOmbre = true;
      this.groupe.add(f);
    }
    this.dessiner({ score: { nord: 0, sud: 0 }, match: null, horloge: null }, true);
  }

  // le contenu de l'ecran ; ne redessine que si quelque chose a change
  dessiner(etat, force = false) {
    const mt = etat.match;
    const reste = mt ? Math.max(0, mt.fin - Date.now()) : null;
    const h24 = etat.horloge ? Math.max(0, Math.ceil((etat.horloge.fin - Date.now()) / 1000)) : null;
    const sig = `${etat.score.nord}|${etat.score.sud}|${reste === null ? "-" : mmss(reste)}|${h24}`;
    if (!force && sig === this.signature) return;
    this.signature = sig;
    const g = this.g;
    const W = 1024; const H = 512;
    const fond = g.createLinearGradient(0, 0, 0, H);
    fond.addColorStop(0, "#0B1220");
    fond.addColorStop(1, "#16233B");
    g.fillStyle = fond;
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#38BDF8";
    g.fillRect(0, 0, W, 10);
    g.textAlign = "center";
    g.textBaseline = "middle";
    const scores = [etat.score.nord, etat.score.sud];
    this.equipes.forEach((eq, i) => {
      const x = i === 0 ? 170 : W - 170;
      dessinerBlason(g, eq, x - 70, 40, 140);
      g.fillStyle = eq.couleur;
      g.font = "bold 40px system-ui, sans-serif";
      g.fillText(eq.court.toUpperCase(), x, 215, 300);
      g.fillStyle = "#F8FAFC";
      g.font = "bold 150px system-ui, sans-serif";
      g.fillText(String(scores[i]), x, 340);
    });
    // le chrono au centre, les 24 secondes dessous
    g.fillStyle = "#FBBF24";
    g.font = "bold 110px ui-monospace, Menlo, monospace";
    g.fillText(reste === null ? "--:--" : mmss(reste), W / 2, 130);
    g.fillStyle = "#94A3B8";
    g.font = "bold 28px system-ui, sans-serif";
    g.fillText(reste === null ? "PALAIS DES SPORTS" : "TEMPS DE JEU", W / 2, 210);
    g.fillStyle = h24 !== null && h24 <= 5 ? "#F87171" : "#4ADE80";
    g.font = "bold 120px ui-monospace, Menlo, monospace";
    g.fillText(h24 === null ? "24" : String(h24), W / 2, 330);
    g.fillStyle = "#94A3B8";
    g.font = "bold 26px system-ui, sans-serif";
    g.fillText("24 SECONDES", W / 2, 410);
    g.fillStyle = "#64748B";
    g.font = "22px system-ui, sans-serif";
    g.fillText(this.equipes[0].nom + "   ·   " + this.equipes[1].nom, W / 2, 478, W - 80);
    this.texture.needsUpdate = true;
  }

  // ------------------------------------------------------------------ les projecteurs de salle
  construireProjecteurs() {
    this.feux = [];
    const q = this.qualite;
    const boitier = matiere(this.m, { color: "#1F2937", roughness: 0.5, metalness: 0.5 });
    const lampe = lumineux({ color: "#FFF7D6", intensite: 1.4 });
    const faisceau = q === "economie" ? null : lumineux({ color: "#BFE3FF", transparent: true, opacity: 0.07, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
    PROJECTEURS.forEach(([dx, dz], i) => {
      const p = new Vector3(this.centre.x + dx, H_PROJECTEUR, this.centre.z + dz);
      const bloc = new Mesh(new BoxGeometry(0.7, 0.35, 0.5), boitier);
      bloc.position.copy(p);
      bloc.userData.sansOmbre = true;
      this.groupe.add(bloc);
      const verre = new Mesh(new BoxGeometry(0.55, 0.05, 0.38), lampe);
      verre.position.set(p.x, p.y - 0.2, p.z);
      verre.userData.sansOmbre = true;
      this.groupe.add(verre);
      const feu = { p, repos: new Vector3(this.centre.x + dx * 0.25, 0, this.centre.z + dz * 0.25), faisceau: null, spot: null, i };
      if (faisceau) {
        const L = H_PROJECTEUR;
        const geo = new ConeGeometry(2.3, L, 20, 1, true);
        geo.translate(0, -L / 2, 0);                          // la pointe en (0,0,0), le cone descend vers -y
        const cone = new Mesh(geo, faisceau);
        cone.position.copy(p);
        cone.userData.sansOmbre = true;
        cone.renderOrder = 5;
        this.groupe.add(cone);
        feu.faisceau = cone;
      }
      if (q === "haute") {                                    // une vraie lumiere : seulement sur ordinateur
        const s = new SpotLight("#FFF1D0", 55, 22, 0.5, 0.5, 1.6);
        s.position.copy(p);
        s.castShadow = false;
        s.userData.sansOmbre = true;
        this.groupe.add(s, s.target);
        feu.spot = s;
      }
      this.feux.push(feu);
      this.viser(feu, feu.repos);
    });
  }

  viser(feu, cible) {
    const d = new Vector3().subVectors(cible, feu.p).normalize();
    if (feu.faisceau) feu.faisceau.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), d);
    if (feu.spot) feu.spot.target.position.copy(cible);
  }

  // un panier ou un dunk : les projecteurs balaient le parquet aux couleurs de l'equipe qui marque
  celebrer(cote, fort = false) {
    this.fete = { t0: performance.now(), duree: fort ? 4200 : 2600, couleur: this.equipes[cote]?.couleur || "#FFFFFF", fort };
    for (const f of this.feux) {
      f.faisceau?.material.color.set(this.fete.couleur);
      f.spot?.color.set(this.fete.couleur);
    }
  }

  maj(etat) {
    this.dessiner(etat);
    const f = this.fete;
    if (!f) return;
    const k = (performance.now() - f.t0) / f.duree;
    if (k >= 1) {
      this.fete = null;
      for (const x of this.feux) {
        x.faisceau?.material.color.set("#BFE3FF");
        if (x.faisceau) x.faisceau.material.opacity = 0.07;
        if (x.spot) { x.spot.color.set("#FFF1D0"); x.spot.intensity = 55; }
        this.viser(x, x.repos);
      }
      return;
    }
    const t = (performance.now() - f.t0) / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * (f.fort ? 9 : 6));
    for (const x of this.feux) {
      const a = t * (f.fort ? 2.4 : 1.6) + x.i * 1.7;
      const amp = 3.6 * (1 - k);
      this.viser(x, new Vector3(this.centre.x + Math.cos(a) * amp, 0, this.centre.z + Math.sin(a) * amp * 1.1));
      if (x.faisceau) x.faisceau.material.opacity = 0.07 + 0.1 * pulse * (1 - k);
      if (x.spot) x.spot.intensity = 55 + 70 * pulse * (1 - k);
    }
  }
}
