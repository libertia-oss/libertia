// Matrices economes. three.js recalcule, a CHAQUE image, la position dans le monde de TOUS les objets de la scene (plus de 11 000 dans la ville :
// lampadaires, panneaux, haies, meubles, os des personnages...), meme ceux qui n'ont pas bouge depuis des minutes : sur un telephone,
// c'etait ~4,7 ms par image (le quart du temps de rendu). Ici, un objet dont la position, la rotation et l'echelle sont exactement celles de
// l'image precedente, et dont le parent n'a pas bouge, garde sa matrice : le resultat est strictement le meme, sans le calcul.
// (Un objet qui bouge, lui, est recalcule comme avant ; rien a declarer, rien a marquer « statique ».)
import { Object3D } from "three";

const CACHE = Symbol("matricesEconomes");

export function installerMatricesEconomes() {
  const proto = Object3D.prototype;
  if (proto.updateMatrixWorld.__economes) return;
  const original = proto.updateMatrixWorld;
  const economes = function (force) {
    if (this.matrixAutoUpdate) {
      const p = this.position; const q = this.quaternion; const s = this.scale;
      const c = this[CACHE];
      if (c !== undefined) {
        if (!force && !this.matrixWorldNeedsUpdate
          && c[0] === p.x && c[1] === p.y && c[2] === p.z && c[3] === q.x && c[4] === q.y && c[5] === q.z && c[6] === q.w
          && c[7] === s.x && c[8] === s.y && c[9] === s.z) {
          const enfants = this.children;
          for (let i = 0, n = enfants.length; i < n; i++) enfants[i].updateMatrixWorld(false);
          return;
        }
        c[0] = p.x; c[1] = p.y; c[2] = p.z; c[3] = q.x; c[4] = q.y; c[5] = q.z; c[6] = q.w; c[7] = s.x; c[8] = s.y; c[9] = s.z;
      } else {
        this[CACHE] = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z];
      }
    }
    original.call(this, force);
  };
  economes.__economes = true;
  proto.updateMatrixWorld = economes;
}
