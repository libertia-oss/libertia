// Le FRIGO et la CUISINIERE d'une maison, en 3D (M1 / B12) : le frigo a une vraie porte qui s'ouvre sur ses etagères (les provisions
// du joueur y sont posees, une petite boite coloree par article), la cuisiniere a un four dont la porte s'abaisse, une poele sur le
// feu et un plat qui arrive quand on cuisine. Le serveur ne change pas : les panneaux de maison.js (panneauFrigo / panneauCuisine)
// envoient toujours `maison-action` ; ici, seulement ce qu'on voit.
// Chaque meuble renvoie un Group dont userData.ouvrable = { type, regler(u), garnir(articles), cuire(oui) } : maison.js l'anime.
// Matieres par matiere() / lumineux() de graphisme.js (legere en economie).
import { BoxGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, TorusGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lumineux, matiere } from "./graphisme.js";
import { lireMoteur } from "./maison-reel.js";

const COULEURS = ["#E53935", "#FDD835", "#43A047", "#FB8C00", "#8E24AA", "#1E88E5", "#F4511E", "#C0CA33", "#6D4C41", "#EC407A"];
// une couleur stable par article (sa cle de catalogue) : le meme aliment a toujours la meme couleur
export const couleurArticle = (cle) => { let n = 0; for (const c of String(cle)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return COULEURS[n % COULEURS.length]; };

const mat = (c, o = {}) => matiere(lireMoteur(), { color: c, roughness: 0.6, ...o });
function boite(g, m, l, h, p, x, y, z) { const k = new Mesh(new BoxGeometry(l, h, p), m); k.position.set(x, y, z); k.castShadow = true; k.receiveShadow = true; g.add(k); return k; }
const lisse = (u) => u * u * (3 - 2 * u);
// les parties fixes d'un meuble (cadre, etagères, plaque...) : posees dans un groupe provisoire, puis fondues en UN maillage par matiere
// (peu d'appels de dessin : une maison peut avoir plusieurs frigos) ; la porte, le four, la poele, le plat restent des maillages a part
function fondre(provisoire, cible) {
  const par = new Map();
  for (const m of provisoire.children) { m.updateMatrix(); const l = par.get(m.material) || par.set(m.material, []).get(m.material); l.push(m.geometry.clone().applyMatrix4(m.matrix)); }
  for (const [materiau, geos] of par) { const k = new Mesh(mergeGeometries(geos), materiau); k.castShadow = true; k.receiveShadow = true; cible.add(k); }
}

// ---------------------------------------------------------------- le frigo : 0,78 x 1,8 x 0,7, la porte (cote z+) pivote sur le montant gauche
export function frigo3D() {
  const g = new Group();
  const st = new Group();                                                                                     // (les parties fixes, fondues plus bas)
  const inox = mat("#DCE0E4", { roughness: 0.25, metalness: 0.5 });
  const interieur = mat("#F4F7F9", { roughness: 0.5 });
  const verre = mat("#CFE8F1", { transparent: true, opacity: 0.55, roughness: 0.1 });
  // la caisse : dos, flancs, dessus, dessous (ouverte devant)
  boite(st, interieur, 0.78, 1.8, 0.04, 0, 0.9, -0.33);
  boite(st, inox, 0.04, 1.8, 0.7, -0.37, 0.9, 0); boite(st, inox, 0.04, 1.8, 0.7, 0.37, 0.9, 0);
  boite(st, inox, 0.78, 0.04, 0.7, 0, 1.78, 0); boite(st, inox, 0.78, 0.06, 0.7, 0, 0.03, 0);
  for (const y of [0.55, 0.95, 1.3, 1.62]) boite(st, verre, 0.7, 0.015, 0.62, 0, y, -0.02);                 // les etagères
  boite(st, mat("#222"), 0.7, 0.012, 0.66, 0, 0.78, -0.02);                                                   // la cloison du congelateur (bas)
  fondre(st, g);
  const lumiere = new Mesh(new BoxGeometry(0.5, 0.02, 0.05), lumineux({ color: "#FFFBE6", intensite: 1.1 })); lumiere.position.set(0, 1.74, -0.25); g.add(lumiere);
  lumiere.visible = false;
  // la porte (haute) et la porte du bas : un pivot sur le bord gauche, la porte s'ouvre vers l'avant (z+)
  const pivot = new Group(); pivot.position.set(-0.39, 0, 0.35); g.add(pivot);
  boite(pivot, inox, 0.78, 1.72, 0.04, 0.39, 0.9, 0);
  boite(pivot, mat("#8E959C", { metalness: 0.8 }), 0.025, 0.5, 0.03, 0.7, 1.3, 0.035);                     // la poignee
  boite(pivot, mat("#8E959C", { metalness: 0.8 }), 0.78, 0.01, 0.045, 0.39, 0.82, 0);                       // le joint entre le frigo et le congelateur
  // les provisions : 8 emplacements par etagère, des boites colorees (cachees tant que le frigo est vide)
  const vivres = new Group(); g.add(vivres);
  const REGLER = { ouverture: 0 };
  g.userData.ouvrable = {
    type: 43,
    regler(u) { REGLER.ouverture = u; pivot.rotation.y = -lisse(u) * 1.75; lumiere.visible = u > 0.05; },
    garnir(articles) {                                                                                       // articles : [{ cle, n }]
      vivres.clear();
      let i = 0;
      for (const { cle, n } of articles) {
        for (let k = 0; k < Math.min(n, 4) && i < 24; k++, i++) {
          const etage = [0.56, 0.96, 1.31][Math.floor(i / 8) % 3]; const col = i % 8;
          const x = -0.28 + (col % 4) * 0.19; const z = col < 4 ? -0.15 : 0.12;
          boite(vivres, mat(couleurArticle(cle), { roughness: 0.8 }), 0.14, 0.12, 0.16, x, etage + 0.075, z);
        }
      }
    },
    cuire() {},
  };
  return g;
}

// ---------------------------------------------------------------- la cuisiniere : meuble 0,9 x 0,86 x 0,7, plaque, 4 feux, four (porte qui s'abaisse), hotte
export function cuisiniere3D() {
  const g = new Group();
  const st = new Group();
  const email = mat("#E7E9EC", { roughness: 0.3 });
  const noir = mat("#101418", { roughness: 0.1 });
  boite(st, email, 0.9, 0.86, 0.7, 0, 0.43, 0);
  boite(st, noir, 0.84, 0.02, 0.62, 0, 0.87, 0);
  const feux = [];
  for (const [x, z] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) {
    const f = new Mesh(new TorusGeometry(0.09, 0.012, 6, 18), lumineux({ color: "#3a3f46" })); f.rotation.x = Math.PI / 2; f.position.set(x, 0.886, z); g.add(f); feux.push(f);
  }
  boite(st, mat("#CBD0D4", { metalness: 0.6, roughness: 0.3 }), 0.8, 0.1, 0.45, 0, 1.78, -0.2);                   // la hotte
  boite(st, noir, 0.6, 0.34, 0.02, 0, 0.4, -0.2);                                                             // le fond du four (visible porte ouverte)
  fondre(st, g);
  // la porte du four : un pivot sur son bord bas, elle s'abaisse (rotation autour de x)
  const four = new Group(); four.position.set(0, 0.23, 0.36); g.add(four);
  boite(four, mat("#15191d", { roughness: 0.1 }), 0.6, 0.34, 0.02, 0, 0.17, 0);
  boite(four, mat("#9AA0A6", { metalness: 0.8 }), 0.55, 0.02, 0.03, 0, 0.4, 0.02);
  // la poele sur le feu avant gauche et le plat pose devant
  const poele = new Group(); poele.position.set(-0.2, 0.9, 0.15); poele.visible = false; g.add(poele);
  const fond = new Mesh(new CylinderGeometry(0.13, 0.11, 0.04, 16), mat("#23262B", { metalness: 0.7, roughness: 0.4 })); fond.position.y = 0.02; fond.castShadow = true; poele.add(fond);
  boite(poele, mat("#23262B", { metalness: 0.6 }), 0.22, 0.02, 0.03, 0.2, 0.04, 0);                           // le manche
  const contenu = new Mesh(new SphereGeometry(0.1, 10, 6), mat("#C98B3A", { roughness: 0.9 })); contenu.scale.y = 0.35; contenu.position.y = 0.045; poele.add(contenu);
  const plat = new Group(); plat.position.set(0.2, 0.9, 0.15); plat.visible = false; g.add(plat);
  const assiette = new Mesh(new CylinderGeometry(0.14, 0.12, 0.02, 18), mat("#F8FAFC", { roughness: 0.3 })); assiette.position.y = 0.01; plat.add(assiette);
  const festin = [];
  for (let i = 0; i < 3; i++) { const k = new Mesh(new SphereGeometry(0.05, 8, 6), mat(COULEURS[i], { roughness: 0.8 })); k.position.set(-0.05 + i * 0.05, 0.05, (i % 2) * 0.04 - 0.02); k.scale.y = 0.7; plat.add(k); festin.push(k); }
  g.userData.ouvrable = {
    type: 50,
    regler(u) { four.rotation.x = lisse(u) * 1.45; },                                                            // le four s'ouvre avec le panneau
    garnir(articles) { for (let i = 0; i < festin.length; i++) festin[i].material.color.set(couleurArticle(articles[i % Math.max(1, articles.length)]?.cle ?? i)); },
    // cuire(oui) : la poele chauffe (feu rouge) ; cuire(false) : le feu s'eteint, le plat est pose
    cuire(oui) {
      poele.visible = oui; plat.visible = !oui && plat.userData.pret === true;
      feux[0].material.color.set(oui ? "#FF5A1F" : "#3a3f46");
      contenu.material.color.set(oui ? "#C98B3A" : "#7a5a2a");
    },
    servir() { plat.userData.pret = true; plat.visible = true; poele.visible = false; feux[0].material.color.set("#3a3f46"); },
    ranger() { plat.userData.pret = false; plat.visible = false; poele.visible = false; feux[0].material.color.set("#3a3f46"); },
  };
  return g;
}
