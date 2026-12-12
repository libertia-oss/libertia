// Les CAISSIERS du decor : derriere chaque comptoir braquable (station, supermarche, bijouterie, banque ; voir lib/jeux/braquages.js) se tient
// une figure FIXE. Ce n'est pas un bot ni un joueur : elle ne marche pas, n'a pas de nom, ne joue pas. Quand on la tient en joue, elle leve
// les mains (le serveur decide du debut : voir MENACE). Le sac d'argent qui apparait sur le comptoir quand la jauge est pleine est ici aussi.
// Tout est ajoute a la scene par `groupe.add` (le moteur graphique central s'en charge : ombres, reflets, halo) et les matieres passent par
// matiere() : aucune lumiere propre.
import { BoxGeometry, CapsuleGeometry, Group, Mesh, SphereGeometry } from "three";
import * as B from "../lib/jeux/braquages.js";
import * as V from "../lib/jeux/ville.js";
import { matiere } from "./graphisme.js";

const COULEURS = { station: "#E8B923", superette: "#D2362D", bijouterie: "#1F2A44", banque: "#1E3A8A" };

export class Caissiers {
  constructor(moteur) {
    this.m = moteur;
    this.liste = [];               // { id, groupe, brasG, brasD, x, z (monde), levee (0..1), vise }
    this.sac = null;
    this.pret = false;
  }

  // construit les figures (a l'entree en ville ; le plan de la ville active donne la place de chaque comptoir)
  poser() {
    if (this.pret) return;
    for (const k of B.ORDRE_BRAQUAGES) {
      const b = B.BRAQUAGES[k];
      const L = V.lieu(b.lieu);
      const c = L && B.comptoirDe(b, L);
      if (!c) continue;
      const w = V.versMonde(c.x, c.z);
      const g = this.figure(COULEURS[k] || "#475569");
      g.position.set(w.x, 0.12, w.z);
      const E = L.entree;
      if (E) g.rotation.y = Math.atan2(E.x - c.x, E.z - c.z);            // il regarde vers l'entree du lieu
      g.userData.sansOmbre = false;
      this.m.scene.add(g);
      this.liste.push({ id: k, groupe: g, brasG: g.userData.brasG, brasD: g.userData.brasD, x: w.x, z: w.z, levee: 0, vise: false });
    }
    this.pret = true;
  }

  figure(couleur) {
    const g = new Group();
    const chair = matiere(this.m, { color: "#C68A5B", roughness: 0.8, metalness: 0 });
    const gilet = matiere(this.m, { color: couleur, roughness: 0.75, metalness: 0 });
    const pantalon = matiere(this.m, { color: "#2B2F3A", roughness: 0.85, metalness: 0 });
    const jambes = new Mesh(new BoxGeometry(0.38, 0.8, 0.22), pantalon); jambes.position.y = 0.4; g.add(jambes);
    const buste = new Mesh(new CapsuleGeometry(0.22, 0.45, 4, 10), gilet); buste.position.y = 1.15; g.add(buste);
    const tete = new Mesh(new SphereGeometry(0.15, 14, 12), chair); tete.position.y = 1.7; g.add(tete);
    // les bras partent de l'epaule : on tourne le pivot (pendants le long du corps, ou en l'air)
    const bras = (cote) => {
      const p = new Group(); p.position.set(cote * 0.28, 1.4, 0);
      const m = new Mesh(new CapsuleGeometry(0.06, 0.5, 3, 8), gilet); m.position.y = -0.3; p.add(m);
      const main = new Mesh(new SphereGeometry(0.07, 8, 8), chair); main.position.y = -0.62; p.add(main);
      p.rotation.z = cote * 0.08;
      g.add(p);
      return p;
    };
    g.userData.brasG = bras(-1);
    g.userData.brasD = bras(1);
    return g;
  }

  // les cercles que le viseur peut traverser pour « tenir en joue » (hauteur du sol a la tete)
  cercles() { return this.liste.map((c) => ({ x: c.x, z: c.z, r: 0.55, h0: 0, h1: 1.95, caissier: c.id })); }

  // le caissier de la cible leve les mains (ou les baisse)
  mains(id, oui) { for (const c of this.liste) if (c.id === id) c.vise = Boolean(oui); }
  toutBaisser() { for (const c of this.liste) c.vise = false; }

  maj(dt) {
    for (const c of this.liste) {
      const but = c.vise ? 1 : 0;
      c.levee += (but - c.levee) * Math.min(1, dt * 8);
      const a = c.levee * 2.7;                                            // bras leves (presque a la verticale)
      c.brasG.rotation.z = -0.08 - a; c.brasD.rotation.z = 0.08 + a;
    }
    if (this.sac) { this.sac.rotation.y += dt * 1.2; this.sac.position.y = 1.0 + Math.sin(performance.now() / 300) * 0.04; }
  }

  // le sac d'argent, pose sur le comptoir (x, z du monde)
  poserSac(x, z) {
    this.ranger();
    const g = new Group();
    const toile = matiere(this.m, { color: "#8B5E34", roughness: 0.9, metalness: 0 });
    const corps = new Mesh(new SphereGeometry(0.28, 14, 12), toile); corps.scale.y = 0.85; g.add(corps);
    const col = new Mesh(new SphereGeometry(0.1, 10, 8), toile); col.position.y = 0.3; g.add(col);
    g.position.set(x, 1.0, z);
    this.m.scene.add(g);
    this.sac = g;
  }
  ranger() { if (this.sac) { this.sac.removeFromParent(); this.sac = null; } }

  retirer() {
    this.ranger();
    for (const c of this.liste) c.groupe.removeFromParent();
    this.liste = []; this.pret = false;
  }
}
