// Les lumieres bleues au sol des lieux interactifs (comme les marqueurs des jeux d'aventure en ville) : un anneau et un
// faisceau de lumiere devant chaque comptoir, borne, guichet. On les voit de loin ; en s'approchant ils s'estompent et le
// catalogue s'ouvre tout seul pour les comptoirs (animalerie, electro, supermarche...).
import { AdditiveBlending, CylinderGeometry, DoubleSide, Group, InstancedMesh, MeshBasicMaterial, Object3D, RingGeometry, CircleGeometry } from "three";

const SANS_MARQUEUR = new Set(["asseoir", "prisonActivite"]);
const AUTO = new Set(["animalerie", "electro", "garage", "courses", "garba", "marche", "bar", "concession", "banque", "commissariat", "kiosque"]);
const COULEUR = "#38BDF8";

export class Marqueurs {
  constructor(scene, liste, ouvrir) {
    this.ouvrir = ouvrir;
    this.items = liste.filter((i) => !SANS_MARQUEUR.has(i.action)).map((i) => ({ i, x: i.x, z: i.z, echelle: 1, vu: -1 }));
    this.groupe = new Group();
    this.groupe.name = "marqueurs";
    const n = this.items.length;
    const mat = (o) => new MeshBasicMaterial({ color: COULEUR, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, ...o });
    this.matAnneau = mat({ opacity: 0.85 });
    this.matDisque = mat({ opacity: 0.22 });
    this.matFaisceau = mat({ opacity: 0.2 });
    const anneau = new RingGeometry(0.72, 0.95, 36); anneau.rotateX(-Math.PI / 2);
    const disque = new CircleGeometry(0.72, 30); disque.rotateX(-Math.PI / 2);
    const faisceau = new CylinderGeometry(0.62, 0.62, 3.2, 20, 1, true); faisceau.translate(0, 1.6, 0);
    this.anneaux = new InstancedMesh(anneau, this.matAnneau, n);
    this.disques = new InstancedMesh(disque, this.matDisque, n);
    this.faisceaux = new InstancedMesh(faisceau, this.matFaisceau, n);
    for (const m of [this.anneaux, this.disques, this.faisceaux]) { m.frustumCulled = false; m.renderOrder = 5; this.groupe.add(m); }
    this.o = new Object3D();
    this.armes = new Set();                 // les marqueurs « charges » : on ne rouvre pas tant qu'on n'en est pas sorti
    this.dedans = null;                     // { index, depuis }
    scene.add(this.groupe);
    this.ecrire(true);
  }

  ecrire(tout = false, t = 0) {
    const pulse = 1 + Math.sin(t * 3) * 0.05;
    this.items.forEach((it, k) => {
      if (!tout && it.vu === it.echelle && !it.proche) return;
      it.vu = it.echelle;
      const e = it.echelle;
      this.o.position.set(it.x, 0.17, it.z);
      this.o.rotation.set(0, 0, 0);
      this.o.scale.set(e * pulse, Math.max(0.001, e), e * pulse);
      this.o.updateMatrix();
      this.anneaux.setMatrixAt(k, this.o.matrix);
      this.disques.setMatrixAt(k, this.o.matrix);
      this.faisceaux.setMatrixAt(k, this.o.matrix);
    });
    for (const m of [this.anneaux, this.disques, this.faisceaux]) m.instanceMatrix.needsUpdate = true;
  }

  // a chaque image : (x, z) du joueur, a pied ou non
  maj(px, pz, t, aPied, visible = true) {
    this.groupe.visible = visible;
    if (!visible) return;
    this.matAnneau.opacity = 0.7 + Math.sin(t * 3) * 0.15;
    this.matFaisceau.opacity = 0.1 + Math.sin(t * 3 + 1) * 0.03;
    let change = false;
    this.items.forEach((it, k) => {
      const d = Math.hypot(it.x - px, it.z - pz);
      it.proche = d < 40;
      if (!it.proche) { if (it.echelle !== 1) { it.echelle = 1; change = true; } return; }
      // la lumiere s'estompe en s'approchant : pleine a 3 m, eteinte a 0,7 m
      const e = Math.max(0, Math.min(1, (d - 0.7) / 2.3));
      if (Math.abs(e - it.echelle) > 0.01) { it.echelle = e; change = true; }
      if (change === false && it.proche) change = true;
      // sorti du marqueur : on le recharge
      if (d > 3.2) this.armes.delete(k);
      if (aPied && AUTO.has(it.i.action) && d < 1.25 && !this.armes.has(k)) {
        if (!this.dedans || this.dedans.index !== k) this.dedans = { index: k, depuis: t };
        else if (t - this.dedans.depuis > 0.3) { this.armes.add(k); this.dedans = null; this.ouvrir(it.i); }
      } else if (this.dedans?.index === k && d >= 1.25) this.dedans = null;
    });
    if (change) this.ecrire(false, t);
  }

  retirer() { this.groupe.removeFromParent(); }
}
