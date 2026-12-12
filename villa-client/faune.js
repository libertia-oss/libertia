// La faune d'ambiance : des pigeons dans les rues de la ville, des mouettes sur la plage. Ce sont des DECORS vivants, purement
// locaux au navigateur (aucun joueur, rien envoye au serveur, rien a payer) : ils picorent, marchent un peu et s'envolent
// quand on s'approche, puis reviennent se poser.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import * as V from "../lib/jeux/ville.js";

// points de rassemblement (repere local de la ville) : carrefours entre les ilots, et la plage pour les mouettes
const PIGEONS = [[210, 190], [165, 190], [255, 190], [165, 140], [210, 140], [255, 140], [165, 90], [210, 240]];
const MOUETTES = [[40, 315], [30, 305]];
const N_PAR_POINT = 4;
const FUITE = 4.5;                                          // distance (m) a laquelle ils s'envolent

const bloc = (l, h, p, x, y, z, mat) => { const m = new Mesh(new BoxGeometry(l, h, p), mat); m.position.set(x, y, z); return m; };

function oiseau(corps, ventre, bec) {
  const g = new Group();
  const c = new MeshStandardMaterial({ color: corps, roughness: 0.9 });
  const v = new MeshStandardMaterial({ color: ventre, roughness: 0.9 });
  const b = new MeshStandardMaterial({ color: bec, roughness: 0.8 });
  g.add(bloc(0.14, 0.12, 0.26, 0, 0.14, 0, c), bloc(0.1, 0.07, 0.18, 0, 0.1, 0.02, v), bloc(0.09, 0.09, 0.09, 0, 0.24, 0.12, c), bloc(0.03, 0.03, 0.05, 0, 0.23, 0.18, b), bloc(0.1, 0.03, 0.12, 0, 0.14, -0.17, c));
  const ailes = [-1, 1].map((x) => { const a = bloc(0.16, 0.02, 0.18, x * 0.14, 0.18, 0, c); g.add(a); return a; });
  g.userData.ailes = ailes;
  return g;
}

export class Faune {
  constructor(moteur) {
    this.m = moteur;
    this.groupe = new Group();
    this.groupe.name = "faune";
    moteur.scene.add(this.groupe);
    this.liste = [];
    let graine = 7;
    const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
    const poser = (points, couleurs, n) => {
      for (const [lx, lz] of points) {
        const o = V.versMonde(lx, lz);
        for (let i = 0; i < n; i++) {
          const g = oiseau(...couleurs);
          const a = hasard() * 6.28; const r = 1 + hasard() * 2.5;
          const x = o.x + Math.cos(a) * r; const z = o.z + Math.sin(a) * r;
          g.position.set(x, 0.13, z);
          this.groupe.add(g);
          this.liste.push({ g, ox: o.x, oz: o.z, x, z, cap: hasard() * 6.28, t: hasard() * 10, pause: hasard() * 3, but: null, vol: 0, haut: 0, tete: hasard() });
        }
      }
    };
    poser(PIGEONS, ["#8A8F98", "#B9BEC6", "#D98A6A"], N_PAR_POINT);
    poser(MOUETTES, ["#F2F4F6", "#FFFFFF", "#F5A623"], 3);
  }

  maj(dt) {
    const j = this.m.controles?.pos;
    if (!j) return;
    for (const o of this.liste) {
      // trop loin du joueur : on ne dessine plus (economie de la machine)
      const dj = Math.hypot(o.x - j.x, o.z - j.z);
      o.g.visible = dj < 90;
      if (!o.g.visible) continue;
      o.t += dt;
      if (dj < FUITE && !o.vol) {                                      // il prend peur et s'envole, loin du joueur
        o.vol = 1.6 + Math.random();
        const fuite = Math.atan2(o.x - j.x, o.z - j.z) + (Math.random() - 0.5) * 1.2;
        o.but = { x: o.ox + Math.sin(fuite) * 9, z: o.oz + Math.cos(fuite) * 9 };
        o.cap = fuite;
      }
      let bouge = false;
      if (o.vol > 0) {
        o.vol -= dt;
        o.x += Math.sin(o.cap) * 5 * dt; o.z += Math.cos(o.cap) * 5 * dt;
        o.haut = Math.min(2.2, o.haut + dt * 3);
        bouge = true;
        if (o.vol <= 0) { o.but = null; o.pause = 2; }
      } else {
        o.haut = Math.max(0, o.haut - dt * 4);
        o.pause -= dt;
        if (o.pause <= 0) {
          if (!o.but) { const a = Math.random() * 6.28; o.but = { x: o.ox + Math.cos(a) * 3, z: o.oz + Math.sin(a) * 3 }; }
          const dx = o.but.x - o.x; const dz = o.but.z - o.z; const d = Math.hypot(dx, dz);
          if (d < 0.15) { o.but = null; o.pause = 1 + Math.random() * 4; }
          else { o.cap = Math.atan2(dx, dz); o.x += (dx / d) * 0.6 * dt; o.z += (dz / d) * 0.6 * dt; bouge = true; }
        }
      }
      const picore = !bouge && o.haut === 0 && Math.sin(o.t * 2 + o.tete * 6) > 0.6;
      o.g.position.set(o.x, 0.0 + o.haut, o.z);
      o.g.rotation.set(picore ? 0.5 : 0, o.cap, 0);
      o.g.userData.ailes.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * (o.vol > 0 ? Math.sin(o.t * 30) * 0.9 : 0.05); });
    }
  }

  retirer() { this.groupe.removeFromParent(); }
}
