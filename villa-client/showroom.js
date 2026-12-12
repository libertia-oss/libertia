// Le showroom de la concession (dans la ville) : des voitures sur des plateaux tournants, qui changent regulierement pour
// montrer TOUT le catalogue (les nouvelles voitures comprises), pas seulement quatre modeles. Chaque plateau affiche le nom et
// le prix de sa voiture. Rien ne tourne (ni ne se construit) tant que le joueur est loin ou hors de la ville.
// Les voitures et les etiquettes entrent dans la scene par `racine.add` : le moteur graphique les prend en charge.
import { CanvasTexture, Group, Sprite, SpriteMaterial } from "three";
import * as Vie from "../lib/jeux/vie.js";
import * as Lux from "../lib/jeux/vehicules-luxe.js";
import { villeActive } from "./ville-active.js";

const PORTEE = 70;                 // metres : on n'anime que si la camera est a moins de 70 m de la salle
const SECONDES = 9;                // chaque plateau change de voiture toutes les 9 s (decales d'un plateau a l'autre)
const TOURS = 0.45;                // radians par seconde

const pgcd = (a, b) => (b ? pgcd(b, a % b) : a);

// la liste des voitures a montrer : tout le catalogue vendu dans cette ville, du moins cher au plus cher
export function voituresDeLaVitrine(ville = villeActive()) {
  return Object.entries(Vie.VEHICULES)
    .filter(([, d]) => d.sorte === "voiture" && Vie.enVente(d) && Vie.venduEn(d, ville))
    .sort((a, b) => a[1].prix - b[1].prix)
    .map(([k]) => k);
}

function etiquette() {
  const toile = document.createElement("canvas");
  toile.width = 512; toile.height = 128;
  const tex = new CanvasTexture(toile);
  const sprite = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(4.4, 1.1, 1);
  sprite.userData.sansOmbre = true;
  sprite.renderOrder = 5;
  sprite.userData.ecrire = (nom, prix) => {
    const c = toile.getContext("2d");
    c.clearRect(0, 0, 512, 128);
    c.fillStyle = "rgba(15,23,42,0.82)";
    c.beginPath(); c.roundRect(4, 4, 504, 120, 22); c.fill();
    c.textAlign = "center";
    c.fillStyle = "#FFFFFF"; c.font = "bold 40px sans-serif";
    c.fillText(nom.length > 26 ? `${nom.slice(0, 25)}…` : nom, 256, 56);
    c.fillStyle = "#FBBF24"; c.font = "bold 36px sans-serif";
    c.fillText(prix, 256, 104);
    tex.needsUpdate = true;
  };
  return sprite;
}

// racine : le groupe de la ville ; plateaux : [{ x, z, y }] en coordonnees locales ; camera : () => { x, z } locales
export function creerShowroom({ racine, plateaux, camera }) {
  let liste = [];
  let creerVehicule = null;
  let charge = false;
  let t = 0;
  const salle = plateaux.reduce((s, p) => ({ x: s.x + p.x / plateaux.length, z: s.z + p.z / plateaux.length }), { x: 0, z: 0 });
  const place = plateaux.map((p, k) => {
    const pivot = new Group();
    pivot.position.set(p.x, p.y, p.z);
    const sprite = etiquette();
    sprite.position.set(p.x, p.y + 3.1, p.z);
    racine.add(pivot, sprite);
    return { p, pivot, sprite, voiture: null, pas: -1, k };
  });
  const montrer = (e, cle) => {
    const d = Vie.VEHICULES[cle];
    if (e.voiture) { e.pivot.remove(e.voiture); e.voiture.traverse((o) => { o.geometry?.dispose?.(); }); e.voiture = null; }
    try {
      const v = creerVehicule(cle, d.couleur || "#E5E7EB", null, null);
      const demi = v.userData?.demiLongueur || 2.3;
      const s = Math.min(1, 2.6 / Math.max(1.8, demi));            // une limousine ou un camion ne depasse pas du plateau
      v.scale.setScalar(s);
      e.pivot.add(v);
      e.voiture = v;
    } catch (err) { console.warn("showroom", cle, err); }
    e.sprite.userData.ecrire(`${d.emoji} ${d.nom}`, Lux.francsCourt(d.prix));
  };
  return {
    maj(dt) {
      if (!racine.visible) return;
      const c = camera();
      if (Math.hypot(c.x - salle.x, c.z - salle.z) > PORTEE) return;
      if (!charge) {
        charge = true;
        import("./conduite.js").then((m) => { creerVehicule = m.creerVehicule; liste = voituresDeLaVitrine(); }).catch(() => { charge = false; });
        return;
      }
      if (!creerVehicule || !liste.length) return;
      t += dt;
      const n = liste.length;
      let saut = 7;
      while (pgcd(saut, n) !== 1) saut++;
      const quart = Math.max(1, Math.floor(n / place.length));
      for (const e of place) {
        // le plateau k passe a la voiture suivante a son tour (decale), toujours une voiture differente des autres plateaux
        const pas = Math.floor((t + e.k * SECONDES / place.length) / SECONDES);
        if (pas !== e.pas) { e.pas = pas; montrer(e, liste[(e.k * quart + pas * saut) % n]); }
        e.pivot.rotation.y += dt * TOURS;
      }
    },
  };
}
