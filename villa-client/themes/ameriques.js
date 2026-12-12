// Rocamar, la ville des Amériques : de très larges avenues, des gratte-ciel de verre, un océan à l'ouest et le désert à l'est
// (mesas rouges, cactus, poussière). Soleil sec, ciel immense, couchers de soleil orange. Tout est inventé.
import { Color, Mesh } from "three";
import { lumineux } from "../graphisme.js";
import { OX, OZ } from "../../lib/jeux/ville.js";
import { construire as lieuxExclusifs, fete as feteRocamar } from "./ameriques-lieux.js";
import { musiqueDesLieux } from "../quartiers.js";
import { CANYON, OBSERVATOIRE, canyon, meshAmeriques, observatoire, placeDesTours, plageDeSurf } from "./ameriques-quartiers.js";
import { boite, boule, cone, creerMeteo, fusion, tronc, voiler } from "./commun.js";
import { geoPalmier } from "../ville-decor.js";

const SABLE = [0.86, 0.72, 0.5];
// la tempete de sable : 4 minutes toutes les 35 minutes, la meme pour tous les joueurs
export const tempete = (maintenant = Date.now()) => {
  const p = (maintenant % (35 * 60000)) / (35 * 60000);
  return p > 0.8 && p < 0.912 ? Math.sin(((p - 0.8) / 0.112) * Math.PI) : 0;
};

// ---------------------------------------------------------------- la flore du desert et de la cote
function cactus(graine) {
  const l = [tronc(0.34, 0.4, 4.2 + (graine % 2), 8, "#4F8A4B")];
  l.push(boule(0.34, "#5C9A57", 0, 4.3 + (graine % 2), 0, 1, 0.8, 1));
  l.push(tronc(0.2, 0.22, 1.2, 7, "#4F8A4B", 0.55, 1.5, 0), tronc(0.2, 0.2, 1.5, 7, "#4F8A4B", 0.95, 2.4, 0));
  l.push(tronc(0.2, 0.22, 1.0, 7, "#4F8A4B", -0.55, 2.0, 0), tronc(0.2, 0.2, 1.3, 7, "#4F8A4B", -0.95, 2.8, 0));
  return fusion(l);
}
function acacia(graine) {
  const l = [tronc(0.14, 0.24, 2.8, 6, "#6B5339"), tronc(0.08, 0.12, 1.4, 5, "#6B5339", 0.4, 2.3, 0)];
  for (let i = 0; i < 4; i++) l.push(boule(1.5 + (i % 2) * 0.4, i % 2 ? "#8FA05A" : "#7C9150", Math.cos(i * 1.6 + graine) * 1.1, 3.4 + (i % 2) * 0.3, Math.sin(i * 1.6 + graine) * 1.1, 1, 0.38, 1));
  return fusion(l);
}
function agave(graine) {
  const l = [];
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + graine; l.push(cone(0.22, 1.6, 4, i % 2 ? "#6E9C7B" : "#5B8A6A", Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5)); }
  return fusion(l);
}
function flore() {
  return {
    especes: { cactus: [cactus(1), cactus(2)], acacia: [acacia(1), acacia(2)], agave: [agave(1), agave(2)] },
    choix: (u, s) => (s >= 1.25 ? "acacia" : u < 0.3 ? "cactus" : u < 0.6 ? "acacia" : "agave"),
    palmiers: [geoPalmier(1), geoPalmier(2)],            // de vrais palmiers le long de la cote
    bananiers: null,
  };
}

// ---------------------------------------------------------------- le theme
export const theme = {
  // la circulation typique : Soléra des woro-woro et des gbakas, Givrelac des 4x4 et des camions, Mizukaze de petites voitures et de livreurs, Rocamar de pick-up et de sportives
  trafic: ["truck", "truck", "suv", "sedan-sports", "taxi", "suv", "sedan-sports", "truck"],
  teintes: ["#E9DCC3", "#C9B08A", "#B8C6D2", "#9FB7C9", "#D98F6C", "#F2F2F2", "#8FA3B3", "#E4C48C", "#CFE0E8", "#A9B8C4"],
  boutiques: [
    ["DINER DU DÉSERT", "#DC2626"], ["PHARMACIE 24 H", "#16A34A"], ["BOTTES & CHAPEAUX", "#92400E"], ["BURGERS DE LA ROUTE", "#EA580C"],
    ["SURF SHOP DU PACIFIQUE", "#0EA5E9"], ["COIFFEUR DU COYOTE", "#7C3AED"], ["LIBRAIRIE MIRADOR", "#4F46E5"], ["CAFÉ SOLEIL LEVANT", "#CA8A04"],
    ["MAGASIN DE VÉLOS", "#0F766E"], ["TACOS DE ROSA", "#B91C1C"], ["COIFFURE & BARBIER", "#DB2777"], ["RÉPARATION PORTABLES", "#0369A1"],
    ["GLACES DE LA CÔTE", "#E11D48"], ["QUINCAILLERIE MESA", "#6B7280"], ["BOULANGERIE DU CANYON", "#B45309"], ["JOUETS DE LA ROUTE", "#334155"],
    ["FLEURS DU DÉSERT", "#BE185D"], ["PIZZERIA ÉTOILE", "#15803D"], ["CYBER CAFÉ SKYLINE", "#06B6D4"], ["SOUVENIRS ROCAMAR", "#9333EA"],
  ],
  enseignes: {
    "GARE ROUTIÈRE DE SOLÉRA": "TERMINAL DES AUTOCARS · ROCAMAR", "ESPACE CASCADE": "SALOON CUIVRE & CORDES", "MAQUIS · RUE 12 · AMBIANCE": "MUSIQUE LIVE · TOUS LES SOIRS",
    "GARBA CHEZ TANTIE AWA": "GRILL DU COWBOY CHEZ ROSA", "MARCHÉ DE SOLÉRA": "MARCHÉ FERMIER DE ROCAMAR", "SUPERMARCHÉ TREICH’PRIX": "HYPERMARCHÉ GRAND HORIZON",
    "LAGUNE MOTORS · CONCESSION": "ROUTE 66 MOTORS · CONCESSION", "STATION · CARBURANT": "STATION · DÉSERT", "MAIRIE DE SOLÉRA · BANQUE": "MAIRIE DE ROCAMAR · BANQUE",
    "PALAIS DES SPORTS": "ARÈNE · PALAIS DES SPORTS", "PISCINE D’ÉTAT": "PISCINE OLYMPIQUE DU SOLEIL", "PALAIS DE LA CULTURE": "THÉÂTRE DU MIRADOR",
    "CHU DE SOLÉRA": "HÔPITAL CENTRAL DE ROCAMAR", "Institut Horizon": "Université de la Mesa", "ÉCOLE SUPÉRIEURE AFRICAINE DES TIC": "ÉCOLE SUPÉRIEURE DES TECHNOLOGIES DE LA MESA",
    "HIPPODROME · PISTE CYCLABLE": "PISTE DU RODÉO", "GARE LAGUNAIRE": "QUAI DE L’OCÉAN", "MAISON D’ARRÊT · SOLÉRA": "MAISON D’ARRÊT · ROCAMAR",
    "PAILLOTE · LA PLAGE": "SNACK · LA PLAGE", "BAIGNADE SURVEILLÉE ➜": "SURF & BAIGNADE ➜", "TREICH’GAME · SALLE DE JEUX": "ROUTE ARCADE · SALLE DE JEUX",
    "🛍️ PLATEAU MALL · BOUTIQUES DES ENTREPRENEURS": "🛍️ SKYLINE MALL · BOUTIQUES DES ENTREPRENEURS", "LATÉ · CASINO & CLUB": "ÉTOILE DU DÉSERT · CASINO & CLUB",
    "🔧 GARAGE AUTO · RÉPARATIONS": "🔧 GARAGE HOT ROD", "📱 ELECTRO PLUS": "📱 SILICON MESA", "🐾 ANIMALERIE POIL & PLUME": "🐾 ANIMALERIE RANCH & CIE",
    "🛎️ RÉSIDENCE LAGUNE ★★★★": "🛎️ RÉSIDENCE DE L’OCÉAN ★★★★", "🏨 HÔTEL DE LA GARE ★★": "🏨 HÔTEL DU TERMINAL ★★",
  },
  // des tours : la moitie des immeubles montent haut, quelques-uns tres haut (jusqu'a 22 etages, ~70 m)
  etages: (u) => (u < 0.06 ? 0 : u < 0.22 ? 2 : u < 0.4 ? 5 : u < 0.62 ? 9 : u < 0.82 ? 13 : u < 0.94 ? 17 : 22),
  flore,

  // la silhouette : des gratte-ciel de verre a l'est, des mesas rouges, un sol sec (rien n'est a atteindre : c'est le fond de decor)
  decorSup(ctx) {
    const { racine, Mat, tirage } = ctx;
    const r = tirage(777);
    const l = [];
    for (let i = 0; i < 46; i++) {
      const x = 412 + r() * 190;
      const z = -40 + r() * 520;
      const h = 55 + r() * 130;
      const w = 16 + r() * 18;
      l.push(boite(w, h, w * (0.7 + r() * 0.6), (x * 7) % 3 > 1.5 ? "#9FC5DB" : "#7FA6C2", x, 0, z));
      if (r() < 0.4) l.push(boite(w * 0.5, 14 + r() * 20, w * 0.5, "#D5E4EE", x, h, z));
    }
    const tours = new Mesh(fusion(l), Mat({ vertexColors: true, roughness: 0.2, metalness: 0.5 }));
    racine.add(tours);
    const m = [];
    for (let i = 0; i < 12; i++) {
      const x = 640 + r() * 280; const z = -200 + r() * 800; const h = 40 + r() * 60; const rr = 28 + r() * 30;
      m.push(tronc(rr * 0.8, rr, h, 9, (xx, yy) => (yy > h * 0.7 ? "#C86A3F" : yy > h * 0.35 ? "#B65A34" : "#A24E2C"), x, 0, z));
    }
    racine.add(new Mesh(fusion(m), Mat({ vertexColors: true, roughness: 1 })));
    // les quartiers propres a Rocamar : place des Tours, observatoire, plage de surf, canyon
    const nuit = [];
    const c = { ...ctx, nuit };
    racine.add(meshAmeriques(fusion([...placeDesTours(c), ...observatoire(c), ...plageDeSurf(c), ...canyon(c)]), Mat));
    const lumiere = new Mesh(fusion(nuit), lumineux({ vertexColors: true, intensite: 1.4 }));
    lumiere.userData.sansOmbre = true;
    lumiere.visible = false;
    racine.add(lumiere);
    for (const q of ctx.V.LIEUX.filter((x) => x.type === "quartier")) ctx.pieces.unshift({ ...q });
    // les lieux que Rocamar est seule a avoir : Pier et Grande roue, skatepark, studios de cinéma, toits Art déco
    const ex = lieuxExclusifs(ctx);
    const O = OBSERVATOIRE;
    const R = CANYON.rampe;
    const Bv = CANYON.belvedere;
    return {
      lumieres: [lumiere, ...ex.lumieres],
      ouvertures: ex.ouvertures,
      animer: ex.animer,
      rampes: [
        ...ex.rampes,
        { type: "estrade", x: O.x, z: O.z, rot: 0, l: 2 * O.demi, p: 2 * O.demi, h: O.haut + 0.1 },
        { type: "pente", x: (R.x0 + R.x1) / 2, z: (R.z0 + R.z1) / 2, rot: -Math.PI / 2, l: R.z1 - R.z0, p: R.x1 - R.x0, h0: 0.14, h1: Bv.h + 0.12 },
        { type: "estrade", x: (Bv.x0 + Bv.x1) / 2, z: (Bv.z0 + Bv.z1) / 2, rot: 0, l: Bv.x1 - Bv.x0, p: Bv.z1 - Bv.z0, h: Bv.h + 0.12 },
      ],
    };
  },

  appliquer(m, ville) {
    const M = ville.materiaux;
    const uniforme = { value: 1 };
    // l'herbe grille au soleil : le sol prend la couleur du sable et de la terre cuite
    voiler(M.herbe, uniforme, 0.9, SABLE, "aride");
    voiler(M.terre, uniforme, 0.7, SABLE, "aride");
    const poussiere = creerMeteo(m.scene, { type: "poussiere", nombre: m.telephone || m.qualite === "economie" ? 120 : 300, boite: [60, 18, 60], vitesse: 0.2, vent: 2.4, taille: 0.05, couleur: "#E9C98B", opacite: 0.35, flotte: 1.5 });
    const musique = musiqueDesLieux(m, [{ x: 379.5, z: 48, rayon: 45, style: "jazz" }, { x: 142.5, z: 397, rayon: 48, style: "surf" }, { x: 379.5, z: 376, rayon: 55, style: "blues" }, { x: -4, z: 90, rayon: 40, style: "surf" }, { x: 278, z: 397, rayon: 36, style: "jazz" }]);
    const fete = feteRocamar(m);
    let nuitCiel = 0;
    let derniere = 0;
    let sable = 0;
    return {
      maj(dt, t, { enVille, camera }) {
        const maintenant = Date.now();
        if (maintenant - derniere > 2000) { derniere = maintenant; sable = tempete(maintenant); }
        poussiere.maj(t, camera, enVille ? 0.35 + 0.65 * sable : 0, (m.renderer.domElement.height || 800) * 0.5);
        if (enVille) musique(m.controles.pos.x - OX, m.controles.pos.z - OZ, t);
        ville.extraTheme?.animer?.(dt);
        fete.maj(t, enVille, nuitCiel);
      },
      // ciel immense : bleu profond le jour, orange et rose au coucher
      ajusterCiel({ haut, bas, aube, soleil, nuit, j }) {
        nuitCiel = nuit;
        for (const n of ville.extraTheme?.lumieres || []) n.visible = nuit > 0.3;
        haut.lerp(new Color("#B9855A"), 0.55 * sable);
        bas.lerp(new Color("#D8A06A"), 0.6 * sable);
        soleil.intensity *= 1 - 0.4 * sable;
        haut.lerp(new Color("#1E6FD8"), 0.5 * j);
        bas.lerp(new Color("#F6D9A8"), 0.35 * j);
        if (aube > 0.3) { haut.lerp(new Color("#6A4FA0"), 0.4); bas.lerp(new Color("#FF8A4C"), 0.5); }
        soleil.intensity *= 1 + 0.15 * j;
        void nuit;
      },
      brume: () => 1.2 - 0.6 * sable,
      adherence: () => 1,
      liberer: () => { poussiere.liberer(); fete.liberer(); },
    };
  },
};
