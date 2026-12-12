// Les INTERIEURS des lieux du monde d'un pays : on pousse la porte d'un restaurant, d'une concession, d'un supermarche... et l'on entre dans une
// salle (comptoir, tables, vitrines, voitures exposees...) posee loin du monde, comme les interieurs de GTA. Une salle par type de lieu, construite
// a la demande et gardee. Regles du moteur graphique : matiere() pour ce qui est eclaire, lumineux() pour ce qui brille, scene.add normal.
// Dans la ville en ligne, c'est ici que s'ouvrent le menu, la caisse, le catalogue (modules du jeu actuel) : ce prototype montre la salle.
import { Box3, BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, PlaneGeometry, PointLight, TorusGeometry } from "three";
import { lumineux, matiere } from "./graphisme.js";
import { creerVehicule } from "./conduite.js";

export const POCHE = { x: -6000, z: -6000, y: 0 };                 // l'endroit ou sont les salles (loin du monde)
export const SALLE = { l: 18, p: 12, h: 4.2 };                      // largeur (x), profondeur (z), hauteur

const PALETTES = {
  restaurant: ["#E8D9B5", "#8A5A36", "#B3261E"], maquis: ["#D9B77A", "#6B4A2E", "#7A3E00"], concession: ["#F2F4F6", "#7F8A94", "#1F5FBF"], supermarche: ["#F4F4EF", "#C9CED3", "#1B7F3B"],
  marche: ["#E9D3A5", "#9C7A4B", "#B26A00"], banque: ["#E6E2D8", "#2F4A6B", "#14407A"], commissariat: ["#D9DEE6", "#3B4C6B", "#1C2F66"], hopital: ["#F6F8FA", "#BFD7E6", "#C62828"],
  garage: ["#BFC3C7", "#3C4046", "#555B63"], animalerie: ["#EEE3D0", "#8D6AB5", "#7B4DB3"], electro: ["#E5E9EE", "#2A3440", "#0E7C86"], jeux: ["#1E1B2E", "#3B2B66", "#C2185B"],
  casino: ["#4A1530", "#1B6B3A", "#6A1B9A"], bijouterie: ["#F0E6D0", "#1C1C22", "#A8841B"], immobilier: ["#EDEBE5", "#2E6F57", "#2E6F57"], gare: ["#D8D4CA", "#4A5560", "#37474F"],
  boxe: ["#C9C2B8", "#8E1B1B", "#8E1B1B"], bourse: ["#DDE4E8", "#1A5E3A", "#1A5E3A"],
  maison: ["#F1E8D8", "#8A5A36", "#3A7D5C"], immeuble: ["#E6E2D8", "#4A5560", "#2F4A6B"],
};

export function construireInterieur(moteur, lieu) {
  const type = lieu.type; const [murC, accent, enseigne] = PALETTES[type] || PALETTES.restaurant; const { l, p, h } = SALLE;
  const g = new Group(); g.name = `interieur-${type}`; g.userData.sansGraphisme = false;
  const M = (c, o = {}) => matiere(moteur, { color: c, roughness: 0.7, ...o });
  const boite = (w, hh, d, mat, x, y, z) => { const m = new Mesh(new BoxGeometry(w, hh, d), mat); m.position.set(x, y + hh / 2, z); g.add(m); return m; };
  const cyl = (r, hh, mat, x, y, z, seg = 14) => { const m = new Mesh(new CylinderGeometry(r, r, hh, seg), mat); m.position.set(x, y + hh / 2, z); g.add(m); return m; };
  // la coquille : sol, murs, plafond, plinthe, une grande baie au fond et la porte de sortie
  const sol = new Mesh(new PlaneGeometry(l, p), M(type === "jeux" || type === "casino" ? "#2A2236" : type === "garage" ? "#6C7076" : "#C8B79A", { roughness: 0.55 })); sol.rotation.x = -Math.PI / 2; sol.position.set(0, 0.01, 0); g.add(sol);
  const mur = M(murC, { roughness: 0.9 }); boite(l, h, 0.3, mur, 0, 0, -p / 2); boite(0.3, h, p, mur, -l / 2, 0, 0); boite(0.3, h, p, mur, l / 2, 0, 0);
  boite(l / 2 - 1.2, h, 0.3, mur, -(l / 4 + 0.6), 0, p / 2); boite(l / 2 - 1.2, h, 0.3, mur, l / 4 + 0.6, 0, p / 2); boite(2.4, h - 2.4, 0.3, mur, 0, 2.4, p / 2);        // la facade percee d'une porte de 2,4 m
  boite(l, 0.3, p, M("#F3F1EC", { roughness: 0.95 }), 0, h, 0); boite(l, 0.18, 0.1, M(accent), 0, 0, -p / 2 + 0.2);
  const baie = new Mesh(new PlaneGeometry(8, 2.2), lumineux({ color: "#BFE3FF", intensite: 1.1, side: DoubleSide })); baie.position.set(0, 2.2, -p / 2 + 0.2); g.add(baie);
  const porte = boite(2.2, 2.3, 0.12, M("#4A3A2A"), 0, 0, p / 2 - 0.05); porte.visible = true;
  const bandeau = new Mesh(new PlaneGeometry(6.5, 0.7), lumineux({ color: enseigne, intensite: 1.2, side: DoubleSide })); bandeau.position.set(0, 3.5, -p / 2 + 0.22); g.add(bandeau);
  const comptoir = (x, z, w = 6, couleur = accent) => { boite(w, 1.05, 0.9, M(couleur), x, 0, z); boite(w + 0.2, 0.08, 1.1, M("#E8E8E8", { roughness: 0.3 }), x, 1.05, z); };
  const table = (x, z, c = "#8A5A36") => { cyl(0.55, 0.06, M(c), x, 0.74, z, 12); cyl(0.06, 0.74, M("#444"), x, 0, z, 6); for (const [dx, dz] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) cyl(0.22, 0.45, M(accent), x + dx, 0, z + dz, 8); };
  const rayon = (x, z, w = 5, niveaux = 4) => { for (let k = 0; k < niveaux; k++) boite(w, 0.06, 0.5, M("#B9BEC4", { metalness: 0.4 }), x, 0.3 + k * 0.5, z); boite(0.08, niveaux * 0.5 + 0.3, 0.5, M("#8B9096"), x - w / 2, 0, z); boite(0.08, niveaux * 0.5 + 0.3, 0.5, M("#8B9096"), x + w / 2, 0, z);
    const couleurs = ["#E53935", "#FDD835", "#43A047", "#1E88E5", "#8E24AA"]; for (let k = 0; k < niveaux; k++) for (let j = 0; j < 8; j++) boite(0.4, 0.3, 0.3, M(couleurs[(j + k * 2) % couleurs.length]), x - w / 2 + 0.4 + j * (w / 8.5), 0.36 + k * 0.5, z); };
  const nCoquille = g.children.length;                                // (tout ce qui s'ajoute apres la coquille est du mobilier)
  switch (type) {
    case "restaurant": case "maquis":
      comptoir(5, -4.4, 7); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) table(-6 + i * 3.6, -2.5 + j * 4.2); for (let k = 0; k < 5; k++) cyl(0.25, 0.8, M("#7A3E00"), 2 + k * 1.5, 0, -3.2, 8);
      break;
    case "concession": {
      const couleurs = ["#C0392B", "#2D6CDF", "#ECEFF1", "#E8A33D", "#2B2B30"]; const types = ["woro", "woro", "woro"];
      for (let k = 0; k < 3; k++) { const v = creerVehicule(types[k], couleurs[(k * 2 + lieu.nom.length) % couleurs.length]); v.position.set(-5 + k * 5, 0.05, -1.5); v.rotation.y = 0.5 - k * 0.5; g.add(v); cyl(2.4, 0.12, M("#2A2A30", { metalness: 0.5, roughness: 0.3 }), -5 + k * 5, 0, -1.5, 24); }
      comptoir(-6, 4, 4); boite(2.2, 1.2, 0.1, lumineux({ color: "#1F5FBF", intensite: 1.2 }), 6, 1.4, -p / 2 + 0.2);
      break;
    }
    case "supermarche": case "electro": case "marche": case "animalerie":
      for (let i = 0; i < 3; i++) rayon(-5 + i * 5, -3.5 + (i % 2) * 1, 4.6, 4); for (let i = 0; i < 3; i++) rayon(-5 + i * 5, 0.8, 4.6, 4); comptoir(6, 3.6, 3.4, enseigne);
      break;
    case "bijouterie": case "banque": case "bourse": case "immobilier": case "commissariat": case "hopital": case "gare":
      comptoir(0, -2.5, 12); comptoir(-6.5, 1.5, 3.5); comptoir(6.5, 1.5, 3.5); for (let k = 0; k < 4; k++) boite(1.6, 0.5, 0.6, M("#6B6F76"), -5 + k * 3.3, 0, 4.4);
      if (type === "bijouterie") for (let k = 0; k < 6; k++) { const v = new Mesh(new BoxGeometry(1.5, 0.5, 0.8), lumineux({ color: "#BFE9FF", intensite: 0.9, transparent: true, opacity: 0.55 })); v.position.set(-6 + k * 2.4, 1.35, -2.5); g.add(v); const j = new Mesh(new TorusGeometry(0.1, 0.03, 6, 12), M("#D4AF37", { metalness: 0.9, roughness: 0.25 })); j.position.set(-6 + k * 2.4, 1.2, -2.5); g.add(j); }
      break;
    case "garage":
      for (let k = 0; k < 2; k++) { const v = creerVehicule(k ? "atlas" : "pulsar", k ? "#2D6CDF" : "#C0392B"); v.position.set(-4 + k * 8, 1.1, -2); g.add(v); boite(0.3, 1.1, 0.3, M("#E0A526"), -4 + k * 8 - 1.6, 0, -2); boite(0.3, 1.1, 0.3, M("#E0A526"), -4 + k * 8 + 1.6, 0, -2); }
      comptoir(0, 4.2, 5); rayon(-8, 0, 3.5, 3);
      break;
    case "jeux":
      for (let i = 0; i < 6; i++) { boite(1.0, 2, 0.8, M(["#2A1F4D", "#4D1F3E", "#1F3D4D"][i % 3]), -7 + i * 2.8, 0, -4.6); const e = new Mesh(new PlaneGeometry(0.8, 0.6), lumineux({ color: ["#44E0FF", "#FF5FA2", "#FFE04A"][i % 3], intensite: 1.3, side: DoubleSide })); e.position.set(-7 + i * 2.8, 1.45, -4.18); g.add(e); }
      for (let i = 0; i < 4; i++) boite(1.0, 2, 0.8, M("#2A1F4D"), -5 + i * 3.3, 0, 1.5); comptoir(7, 3.8, 3.2, enseigne);
      break;
    case "casino":
      for (let i = 0; i < 3; i++) { cyl(1.6, 0.9, M("#1B6B3A", { roughness: 0.9 }), -6 + i * 6, 0, -2.5, 20); cyl(1.7, 0.12, M("#5A2D0C"), -6 + i * 6, 0.9, -2.5, 20); }
      for (let i = 0; i < 6; i++) { boite(0.8, 1.7, 0.7, M("#3B1F5A"), -7 + i * 2.8, 0, 4.6); const e = new Mesh(new PlaneGeometry(0.6, 0.5), lumineux({ color: "#FFD36A", intensite: 1.4, side: DoubleSide })); e.position.set(-7 + i * 2.8, 1.25, 4.24); g.add(e); }
      break;
    case "boxe": {
      boite(6, 0.2, 6, M("#2B4A8B"), 0, 0, -2); for (const [x, z] of [[-3, -5], [3, -5], [-3, 1], [3, 1]]) cyl(0.08, 1.4, M("#C62828"), x, 0.2, z, 6);
      for (let k = 0; k < 3; k++) for (const [a, b, c, d] of [[-3, -5, 3, -5], [-3, 1, 3, 1]]) boite(6, 0.05, 0.05, M("#EDEDED"), 0, 0.5 + k * 0.4, (b + d) / 2);
      for (let k = 0; k < 3; k++) cyl(0.2, 1.1, M("#7A1F1F"), -7 + k * 1.4, 0.4, 4, 10); comptoir(7, 4, 3.4);
      break;
    }
    case "maison": {
      const tapis = new Mesh(new PlaneGeometry(6, 4), M("#9C5B44", { roughness: 1 })); tapis.rotation.x = -Math.PI / 2; tapis.position.set(-3, 0.02, 1); g.add(tapis);
      boite(3.2, 0.5, 1.1, M("#476A8C"), -3, 0, 3.2); boite(3.2, 0.7, 0.3, M("#3B5878"), -3, 0.5, 3.75); boite(1.9, 0.2, 1.0, M("#A9794F"), -3, 0.42, 1.2);
      boite(2.6, 1.4, 0.3, M("#222"), -3, 0.9, -1.2); const tv = new Mesh(new PlaneGeometry(2.3, 1.2), lumineux({ color: "#7FB6FF", intensite: 1.0, side: DoubleSide })); tv.position.set(-3, 1.6, -1.04); g.add(tv);
      comptoir(5.2, -4.4, 6, "#E8E2D4"); boite(1.1, 2.0, 0.9, M("#F5F5F2"), 8, 0, -4.5); table(4, 0.5); boite(2.2, 0.5, 3.2, M("#E8E0D0"), 7.8, 0, 2.6); boite(2.2, 0.8, 0.2, M("#A9794F"), 7.8, 0.5, 4.1); boite(0.9, 0.25, 0.7, M("#F2F2F2"), 7.4, 0.5, 2.0);
      break;
    }
    case "immeuble":
      comptoir(-5.5, -3.6, 5, "#2F4A6B"); for (let k = 0; k < 2; k++) boite(1.6, 2.5, 0.2, M("#B8BEC4", { metalness: 0.7, roughness: 0.3 }), 3.5 + k * 2.1, 0, -p / 2 + 0.3);
      for (let k = 0; k < 4; k++) { boite(1.1, 2.1, 0.12, M("#5A4636"), -l / 2 + 0.25, 0, -3.5 + k * 2.6); boite(0.12, 2.1, 1.1, M("#5A4636"), -3 + k * 3.2 + 6, 0, -p / 2 + 0.2 + 0.0); }
      for (const x of [-7.5, 7.5]) { cyl(0.35, 0.5, M("#8D5A3B"), x, 0, 3.5, 10); const f = new Mesh(new CylinderGeometry(0.05, 0.05, 0.9, 5), M("#3E7C3A")); f.position.set(x, 0.95, 3.5); g.add(f); cyl(0.45, 0.7, M("#4E8F43"), x, 0.9, 3.5, 8); }
      boite(3.2, 0.45, 0.8, M("#6B6F76"), 0, 0, 1.5);
      break;
    default: comptoir(0, -3, 8); for (let k = 0; k < 3; k++) table(-5 + k * 5, 2.5);
  }
  // le mobilier est SOLIDE : un rectangle (au sol) pour tout ce qui depasse 45 cm, comptoirs, tables, rayons, voitures de l'expo... on ne traverse rien
  g.updateMatrixWorld(true); const solides = []; const bb = new Box3();
  // le COULOIR de l'entree (de l'arrivee a la porte) reste libre : un meuble qui le barre est recule vers le fond (ou retire s'il n'y a pas la place)
  for (const o of g.children.slice(nCoquille)) { if (o.isLight) continue; bb.setFromObject(o); if (!Number.isFinite(bb.min.x) || bb.max.y < 0.45 || bb.min.y > 0.8) continue;
    if (bb.max.x > -1.9 && bb.min.x < 1.9 && bb.max.z > 1.6) { o.position.z -= bb.max.z - 1.4; o.updateMatrixWorld(true); bb.setFromObject(o); if (bb.min.z < -p / 2 + 0.7) { o.visible = false; o.userData.retire = true; } } }
  for (const o of g.children.slice(nCoquille)) { if (o.isLight || o.userData.retire) continue; bb.setFromObject(o); if (!Number.isFinite(bb.min.x) || bb.max.y < 0.45 || bb.min.y > 0.8 || bb.max.x - bb.min.x > 17 || bb.max.z - bb.min.z > 11) continue; solides.push({ x0: bb.min.x, x1: bb.max.x, z0: bb.min.z, z1: bb.max.z }); }
  // l'eclairage de la salle : une lumiere douce au plafond (la salle est fermee : ni soleil ni ciel)
  const lampe = new PointLight("#FFF1D6", 28, 26, 1.6); lampe.position.set(0, h - 0.6, 0); g.add(lampe);
  for (const x of [-5.5, 0, 5.5]) { const plafonnier = new Mesh(new BoxGeometry(1.6, 0.06, 0.5), lumineux({ color: "#FFF6E0", intensite: 1.4 })); plafonnier.position.set(x, h - 0.05, 0); g.add(plafonnier); }
  g.position.set(POCHE.x, POCHE.y, POCHE.z);
  // en local : l'arrivee (devant la porte, face au fond) et la sortie (la porte) ; les limites ou l'on peut marcher
  return { g, spawn: { x: 0, z: p / 2 - 5.5, cap: Math.PI }, sortie: { x: 0, z: p / 2 - 0.9 }, limites: { x0: -l / 2 + 0.5, x1: l / 2 - 0.5, z0: -p / 2 + 0.6, z1: p / 2 - 0.5 }, solides, lampe };
}
