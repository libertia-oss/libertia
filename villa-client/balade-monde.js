// BALADE jouee DANS le monde 3D (plan B7) : un sentier balise part du repere de l'activite, suit le terrain reel (sol libre, jamais d'eau profonde, de mur
// ni de vide) et monte de borne en borne jusqu'au point de vue. Les bornes se prennent DANS L'ORDRE (une borne sautee ne valide rien) ; un rayon lumineux
// et une fleche montrent la prochaine, la boussole (cardinal, distance, gauche / droite) est dans le petit affichage de B1. A l'arrivee : courte vue
// panoramique (la camera tourne doucement), puis score 0 a 3 selon le temps, envoye par activites-monde.js (finir), UNE seule fois ; le serveur reste juge.
// Echap abandonne (rien n'est envoye). Le sentier est calcule sur le terrain fourni : { libre(x, z, r), hauteur(x, z), dansLEau(x, z) } (coordonnees du jeu).
import { Group, Mesh, CylinderGeometry, ConeGeometry, BoxGeometry } from "three";
import { matiere, lumineux } from "./graphisme.js";

export const REGLAGES = { nb: 5, pas: 28, rayon: 4.5, vitesseMarche: 5, vitesseMax: 45, limite: 240, vue: 4.5, tour: 0.55, pente: 0.8, pasEchant: 1.5, marge: 0.6 };
// temps de reference = longueur / vitesse de marche ; 3 dans le temps de reference, 2 jusqu'a 1,5 fois, 1 jusqu'a 2,5 fois, sinon 0
export const SEUILS = [1, 1.5, 2.5];
export function scoreTemps(longueur, secondes, R = REGLAGES) {
  if (!(secondes > 0) || !(longueur > 0)) return 0;
  if (secondes < longueur / R.vitesseMax) return 0;          // plus vite que possible : rien
  const par = longueur / R.vitesseMarche;
  return secondes <= par * SEUILS[0] ? 3 : secondes <= par * SEUILS[1] ? 2 : secondes <= par * SEUILS[2] ? 1 : 0;
}
// un pas a pied de a vers b : chaque point echantillonne est libre, hors de l'eau, et le sol ne saute pas (pente raisonnable)
export function marchable(a, b, T, R = REGLAGES) {
  const d = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.max(1, Math.ceil(d / R.pasEchant)); let hp = null;
  for (let i = 0; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n; const z = a.z + ((b.z - a.z) * i) / n; let ok = false; let h = NaN;
    try { ok = T.libre(x, z, R.marge) && !T.dansLEau(x, z); h = T.hauteur(x, z); } catch { ok = false; }
    if (!ok || !Number.isFinite(h)) return false;
    if (hp != null && Math.abs(h - hp) > R.pente * (d / n)) return false;
    hp = h;
  }
  return true;
}
const DEVIATIONS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4];
const DEPARTS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.4, -2.4, Math.PI];
// le sentier : depuis (x, z), cap voulu (0 = +z) ; marche a pied en evitant les obstacles ; choisit le depart qui finit le plus haut (le point de vue).
// Renvoie { bornes: [{x, z, y}], longueur } ou null si le terrain ne laisse aucun sentier (le genre rend alors la main a la jauge)
export function tracerSentier(x, z, cap, T, R = REGLAGES) {
  let meilleur = null;
  for (const pas of [R.pas, 20, 14]) {
    for (const off of DEPARTS) {
      let a = cap + off; let p = { x, z }; const bornes = []; let longueur = 0; let ok = true;
      for (let i = 1; i <= R.nb && ok; i++) {
        const lacet = Math.sin(i * 1.1) * 0.3; let choisi = null;          // un S doux, devie localement si le terrain l'exige
        for (const dv of DEVIATIONS) { const b = a + lacet + dv; const q = { x: p.x + Math.sin(b) * pas, z: p.z + Math.cos(b) * pas }; if (marchable(p, q, T, R)) { choisi = { q, b }; break; } }
        if (!choisi) { ok = false; break; }
        let y = 0; try { y = T.hauteur(choisi.q.x, choisi.q.z); } catch { y = 0; }
        bornes.push({ x: choisi.q.x, z: choisi.q.z, y }); longueur += Math.hypot(choisi.q.x - p.x, choisi.q.z - p.z); p = choisi.q; a = choisi.b - lacet;
      }
      if (!ok) continue;
      let y0 = 0; try { y0 = T.hauteur(x, z); } catch { y0 = 0; }
      const gain = bornes.at(-1).y - y0; if (!meilleur || gain > meilleur.gain) meilleur = { bornes, longueur, gain };
    }
    if (meilleur) break;
  }
  return meilleur ? { bornes: meilleur.bornes, longueur: meilleur.longueur } : null;
}
const CARDINAUX = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];          // (le nord est vers -z, la carte du pays)
export const cardinal = (dx, dz) => CARDINAUX[(((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8)];
// gauche / droite / devant / derriere selon le cap du joueur (rot : 0 = +z)
export function cote(dx, dz, rot) {
  let d = Math.atan2(dx, dz) - rot; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  const a = Math.abs(d); return a < 0.4 ? "droit devant" : a > 2.6 ? "derrière vous" : d > 0 ? "à gauche" : "à droite";
}

// moteur : { scene, qualite } ; controles : { pos, rot, bloque, lacet, tangage } ; terrain : voir plus haut
export function brancherBalade({ enMonde, moteur, controles, terrain, reglages = {} }) {
  const R = { ...REGLAGES, ...reglages };
  let e = null;

  const nettoyer = () => {
    if (!e) return; const m = e; e = null;
    const g = m.mat.g; g.parent?.remove(g); g.traverse?.((c) => { c.geometry?.dispose?.(); });
    for (const k of Object.values(m.mat.mats)) k.dispose?.();
  };
  const rendreCamera = () => { if (e && controles) { controles.lacet = e.lacet0; controles.tangage = e.tangage0; } };

  const construire = (x0, z0, bornes) => {
    const mats = { courant: lumineux({ color: 0x35e07a, intensite: 1.7 }), attente: lumineux({ color: 0xffa626, intensite: 0.8 }), passe: matiere(moteur, { color: 0x6b7280, roughness: 0.8 }),
      vue: lumineux({ color: 0x4db8ff, intensite: 1.8 }), bois: matiere(moteur, { color: 0x6b4a2b, roughness: 0.9 }), fleche: lumineux({ color: 0xffe14d, intensite: 1.6 }) };
    const g = new Group(); g.name = "balade"; const tetes = []; const rayons = [];
    const poteau = new CylinderGeometry(0.1, 0.12, 1.2, 6); const colonne = new CylinderGeometry(0.18, 0.18, 14, 8); const tete = new BoxGeometry(0.9, 0.5, 0.12); const dalle = new CylinderGeometry(1.6, 1.8, 0.25, 12);
    let p = { x: x0, z: z0 };
    bornes.forEach((b, i) => {
      const dx = b.x - p.x; const dz = b.z - p.z; const d = Math.hypot(dx, dz);
      for (let k = 1; k <= 3; k++) { const q = new Mesh(poteau, mats.bois); q.position.set(p.x + (dx * k) / 4, bornes[i].y * (k / 4) + (i ? bornes[i - 1].y : b.y) * (1 - k / 4) + 0.6, p.z + (dz * k) / 4); q.userData.sansOmbre = d < 1; g.add(q); }          // les balises du sentier
      const dernier = i === bornes.length - 1;
      const bg = new Group(); bg.position.set(b.x, b.y, b.z);
      const pied = new Mesh(dalle, mats.bois); pied.position.y = 0.12;
      const ray = new Mesh(colonne, mats.attente); ray.position.y = 7; ray.userData.sansOmbre = true;          // le rayon lumineux, visible de loin
      const panneau = new Mesh(tete, dernier ? mats.vue : mats.attente); panneau.position.y = 2.2; panneau.userData.sansOmbre = true;
      bg.add(pied, ray, panneau); g.add(bg); tetes.push({ ray, panneau, dernier }); rayons.push(ray); p = b;
    });
    const fleche = new Mesh(new ConeGeometry(0.35, 1.1, 8), mats.fleche); fleche.userData.sansOmbre = true; g.add(fleche);          // la fleche flotte devant le joueur
    moteur.scene.add(g); return { g, mats, tetes, fleche };
  };
  const colorier = () => {
    e.mat.tetes.forEach((t, i) => {
      const m = i < e.suivante ? e.mat.mats.passe : i === e.suivante ? (t.dernier ? e.mat.mats.vue : e.mat.mats.courant) : e.mat.mats.attente;
      t.panneau.material = t.dernier && i >= e.suivante ? e.mat.mats.vue : m; t.ray.material = m; t.ray.visible = i >= e.suivante;
      t.ray.scale.y = i === e.suivante ? 1 : 0.5;
    });
  };

  const fabrique = (s) => {
    if (e) nettoyer();
    const { x, z } = controles.pos; const cap = controles.rot || 0; const T = terrain || controles.monde?.terrain;
    const trace = T ? tracerSentier(x, z, cap, T, R) : null;
    if (!trace) throw new Error("pas de sentier sur ce terrain");          // le repere retombe sur la jauge, rien n'est bloque
    s.surFin = nettoyer; s.surAbandon = () => { rendreCamera(); controles.bloque = s.avant.bloque; nettoyer(); };
    controles.bloque = false;          // on MARCHE : le personnage reste libre
    e = { s, x0: x, z0: z, bornes: trace.bornes, longueur: trace.longueur, suivante: 0, t0: null, phase: "marche", tVue: 0, score: 0, secondes: 0, lacet0: controles.lacet ?? 0, tangage0: controles.tangage ?? 0, mat: construire(x, z, trace.bornes) };
    colorier(); s.afficher(`Balade · borne 1/${e.bornes.length} · suivez le rayon`);
  };
  enMonde.enregistrer("balade", fabrique);

  // chaque image : t = temps du jeu (secondes), x / z = position du joueur (monde), dt facultatif (la vue panoramique)
  const maj = (t, x = controles.pos.x, z = controles.pos.z) => {
    if (!e) return; if (e.t0 == null) { e.t0 = t; e.tPrec = t; } const dt = Math.min(0.1, Math.max(0, t - e.tPrec)); e.tPrec = t;
    if (e.phase === "vue") {          // courte vue panoramique : la camera tourne doucement, le joueur ne bouge plus
      controles.bloque = true; controles.lacet = (controles.lacet || 0) + R.tour * dt;
      if (t - e.tVue >= R.vue) { const m = e; const sc = m.score; rendreCamera(); controles.bloque = m.s.avant.bloque; m.s.finir(sc); }
      return;
    }
    const s = t - e.t0;
    if (s > R.limite) { e.s.abandonner(); return; }          // trop long : rien n'est envoye
    const b = e.bornes[e.suivante];
    if (Math.hypot(x - b.x, z - b.z) <= R.rayon) {          // seule la borne attendue compte (une borne sautee ne valide rien)
      e.suivante++;
      if (e.suivante >= e.bornes.length) {
        e.phase = "vue"; e.tVue = t; e.secondes = s; e.score = scoreTemps(e.longueur, s, R); controles.bloque = true; colorier(); e.mat.mats.fleche.visible = false; e.mat.fleche.visible = false;
        e.s.afficher(`🏞️ Point de vue ! ${s.toFixed(0)} s · score ${e.score}/3`); return;
      }
      colorier();
    }
    const n = e.bornes[e.suivante]; const dx = n.x - x; const dz = n.z - z; const d = Math.hypot(dx, dz);
    // la fleche : devant le joueur, vers la prochaine borne
    const f = e.mat.fleche; f.position.set(x + (dx / (d || 1)) * 2, (controles.y ?? n.y) + 2.4, z + (dz / (d || 1)) * 2); f.rotation.set(Math.PI / 2, 0, 0); f.rotation.order = "YXZ"; f.rotation.y = Math.atan2(dx, dz);
    e.s.afficher(`🧭 ${cardinal(dx, dz)} · ${Math.round(d)} m · ${cote(dx, dz, controles.rot || 0)} · borne ${e.suivante + 1}/${e.bornes.length} · ${s.toFixed(0)} s`);
  };
  return { maj, actif: () => Boolean(e), bornes: () => e?.bornes ?? [], suivante: () => e?.suivante ?? 0, longueur: () => e?.longueur ?? 0, phase: () => e?.phase ?? null, score: () => e?.score ?? 0 };
}
