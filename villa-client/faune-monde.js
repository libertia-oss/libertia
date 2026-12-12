// La FAUNE du monde d'un pays : des animaux en liberte qui marchent, broutent et fuient quand on approche (modeles Quaternius CC0 de
// animaux-3d.js), et des poissons qui nagent dans la mer, la lagune, les lacs et les fjords. Chaque pays a sa faune : savane en Akwabie
// (buffles, antilopes, ânes sauvages, chacals), forets du nord en Norvalie (cerfs, loups, renards, huskies), forets de Kazehon (cerfs, renards),
// ranchs et desert de Mesaria (bisons, antilopes, mules, coyotes). Les felins, elephants, girafes... viendront quand leurs modeles
// seront ajoutes (voir site/assets/villa/animaux/LISEZMOI.md). Les animaux ne sont crees que pres du joueur (un modele est charge une fois).
import { Group } from "three";
import { instanceAnimal } from "./animaux-3d.js";
import { dansPoly, graine } from "../lib/jeux/cartes/generateurs.js";

// [modele, nom affiche, hauteur (m), teinte du pelage, vitesse de marche, vitesse de fuite]
const ESPECES = {
  lion: ["lion", "Lion", 1.2, null, 1.2, 9], elephant: ["elephant", "Éléphant", 3.2, null, 1.0, 5], girafe: ["giraffe", "Girafe", 4.6, null, 1.1, 8], zebre: ["zebra", "Zèbre", 1.4, null, 1.2, 11], hippo: ["hippo", "Hippopotame", 1.5, null, 0.7, 5], rhino: ["rhino", "Rhinocéros", 1.8, null, 0.9, 6],
  buffle: ["bull", "Buffle", 1.5, "#3A2F29", 1.1, 8], gnou: ["bull", "Gnou", 1.3, "#6C6862", 1.1, 9], impala: ["deer", "Impala", 1.0, "#B5733A", 1.2, 11], antilope: ["stag", "Antilope rouanne", 1.4, "#8B6B3E", 1.0, 10],
  ane: ["donkey", "Âne sauvage", 1.2, "#8D8D86", 1.0, 8], chacal: ["wolf", "Chacal", 0.7, "#C2A06A", 1.3, 9], cerf: ["deer", "Cerf", 1.2, null, 1.1, 10], elan: ["stag", "Élan", 1.6, "#5C4631", 1.0, 9],
  loup: ["wolf", "Loup", 0.85, "#8A8F94", 1.4, 9], renard: ["fox", "Renard", 0.5, null, 1.3, 9], husky: ["husky", "Husky", 0.6, null, 1.4, 7], bison: ["bull", "Bison", 1.7, "#4A3A2C", 1.0, 9],
  pronghorn: ["deer", "Antilope d'Amérique", 1.0, "#C58B4E", 1.2, 13], mule: ["donkey", "Mule", 1.3, "#7A5B43", 1.0, 8], coyote: ["wolf", "Coyote", 0.65, "#B08F63", 1.3, 10], cheval: ["horse", "Cheval", 1.5, null, 1.2, 9],
  tigre: ["tiger", "Tigre", 1.0, null, 1.2, 10], singe: ["monkey", "Singe", 0.6, null, 1.1, 7], crocodile: ["crocodile", "Crocodile", 0.5, null, 0.5, 4],
};
const POISSONS = { requin: ["mer-shark", 2.6], thon: ["mer-tuna", 1.1], espadon: ["mer-swordfish", 1.8], lune: ["mer-sunfish", 1.4], napoleon: ["mer-humphead", 1.3], clown: ["mer-clownfish", 0.35], chirurgien: ["mer-blue_tang", 0.4], perroquet: ["mer-parrot_fish", 0.55], dauphin: ["mer-dolphin", 1.5], baleine: ["mer-whale", 5.5] };
// la taille d'un groupe (min, max) : en savane, on croise des troupeaux, des familles et des clans, pas des animaux seuls
const TROUPE = {
  zebre: [6, 12], gnou: [10, 18], impala: [7, 13], antilope: [4, 8], buffle: [6, 10], girafe: [3, 6], elephant: [3, 6], rhino: [1, 3], lion: [3, 6], chacal: [2, 4], ane: [2, 4],
  cerf: [4, 8], elan: [2, 4], loup: [3, 6], renard: [1, 2], husky: [2, 3], bison: [6, 12], pronghorn: [5, 10], mule: [2, 4], coyote: [2, 4], cheval: [4, 8], tigre: [1, 2], singe: [5, 10],
  hippo: [3, 6], crocodile: [2, 4],
  thon: [6, 10], clown: [4, 8], chirurgien: [4, 7], perroquet: [3, 6], dauphin: [3, 5], baleine: [1, 2], requin: [1, 1], espadon: [1, 3], lune: [1, 1], napoleon: [1, 2],
};
// les animaux d'eau douce (lacs et rivieres) : [modele, nom, hauteur, depassement du corps hors de l'eau (m, negatif : enfonce), ...]
const EAU_DOUCE = { akwabie: [["hippo", 3], ["crocodile", 3]] };
// par pays : { type de zone : [[espece, poids]...] } puis la mer, les lacs et les rivieres
const FAUNE = {
  akwabie: { terre: { savane: [["buffle", 3], ["gnou", 3], ["impala", 5], ["antilope", 2], ["zebre", 5], ["girafe", 3], ["elephant", 2], ["rhino", 2], ["lion", 2], ["chacal", 1]], foret: [["impala", 2], ["antilope", 2], ["chacal", 1], ["singe", 4]], colline: [["ane", 1], ["impala", 1]], peche: [["impala", 2], ["zebre", 1]] }, mer: ["requin", "thon", "espadon", "lune", "dauphin", "dauphin"], lagune: ["clown", "chirurgien", "perroquet", "napoleon"] },
  norvalie: { terre: { foret: [["cerf", 4], ["elan", 3], ["loup", 2], ["renard", 3]], colline: [["cerf", 2], ["elan", 2], ["loup", 1], ["husky", 1]], neige: [["renard", 1]] }, mer: ["thon", "espadon", "requin", "baleine", "baleine", "dauphin"], lagune: ["thon", "lune"] },
  kazehon: { terre: { foret: [["cerf", 4], ["renard", 3], ["tigre", 2], ["singe", 3]], riz: [["cerf", 1]], colline: [["cerf", 2], ["renard", 1]], parc: [["cerf", 2], ["singe", 1]] }, mer: ["requin", "thon", "espadon", "lune", "dauphin"], lagune: ["clown", "chirurgien", "napoleon"] },
  mesaria: { terre: { savane: [["cheval", 3], ["mule", 2], ["bison", 3], ["pronghorn", 4]], foret: [["coyote", 2], ["pronghorn", 2]], colline: [["bison", 2], ["coyote", 1]], dunes: [["coyote", 1]] }, mer: ["requin", "thon", "espadon", "lune", "baleine", "dauphin"], lagune: ["perroquet", "chirurgien", "thon"] },
};
const choisir = (liste, r) => { const tot = liste.reduce((a, [, p]) => a + p, 0); let t = r() * tot; for (const [e, p] of liste) { t -= p; if (t <= 0) return e; } return liste[0][0]; };

export function creerFaune(moteur, C, monde) {
  const fa = FAUNE[C.id] || FAUNE.akwabie; const r = graine(C.id.length * 313 + 9); const groupe = new Group(); groupe.name = "faune"; moteur.scene.add(groupe);
  const qualite = moteur.qualite; if (qualite === "economie") return { maj() {}, liste: [] };
  const liste = [];
  const boite = (poly) => { let x0 = 1e9; let z0 = 1e9; let x1 = -1e9; let z1 = -1e9; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, z0, x1, z1 }; };
  const pointDans = (poly) => { const b = boite(poly); for (let k = 0; k < 40; k++) { const x = b.x0 + r() * (b.x1 - b.x0); const z = b.z0 + r() * (b.z1 - b.z0); if (dansPoly(x, z, poly) && monde.libre(x, z, 1.5)) return [x, z]; } return null; };
  // les animaux de terre : par TROUPES (troupeau, famille, clan) qui vivent ensemble et se deplacent ensemble, dans leurs zones
  const alea = (a, b) => a + Math.floor(r() * (b - a + 1)); const facteur = qualite === "haute" ? 1 : 0.6;
  const poserTroupe = (nomE, centre, zone, poly) => {
    const t = TROUPE[nomE] || [1, 1]; const n = Math.max(1, Math.round(alea(t[0], t[1]) * facteur)); const troupe = { home: centre, cible: null, fin: 0, n };
    for (let k = 0; k < n; k++) {
      let p = null; for (let e = 0; e < 8 && !p; e++) { const a = r() * 6.28; const d = 3 + r() * (4 + n * 1.4); const x = centre[0] + Math.sin(a) * d; const z = centre[1] + Math.cos(a) * d; if (monde.libre(x, z, 1.2) && !monde.surEau?.(x, z) && (!poly || dansPoly(x, z, poly))) p = [x, z]; }
      if (!p) continue; liste.push({ type: "terre", espece: nomE, home: centre, x: p[0], z: p[1], cap: r() * 6.28, cible: null, pause: r() * 4, fuite: 0, zone, troupe });
    }
  };
  for (const zo of C.zones) {
    const choix = fa.terre[zo.type]; if (!choix) continue;
    const b = boite(zo.poly); const aire = (b.x1 - b.x0) * (b.z1 - b.z0) * 0.6; const savane = zo.type === "savane";
    const nGroupes = Math.max(2, Math.min(savane ? 12 : 6, Math.round(aire / (savane ? 40000 : 110000))));
    const parc = savane ? (C.enclos || [])[0] : null;
    for (let k = 0; k < nGroupes; k++) { const poly = parc && k % 4 !== 3 ? parc.poly : zo.poly; const p = pointDans(poly); if (!p) continue; poserTroupe(choisir(choix, r), p, zo, poly); }
  }
  // les animaux d'eau douce : un groupe d'hippopotames (corps a moitie dans l'eau) et des crocodiles (a fleur d'eau) dans chaque lac ou riviere
  for (const m of C.eaux) {
    for (const [espece, nb] of EAU_DOUCE[C.id] || []) {
      const bx = boite(m); let centre = null; for (let e = 0; e < 60 && !centre; e++) { const x = bx.x0 + r() * (bx.x1 - bx.x0); const z = bx.z0 + r() * (bx.z1 - bx.z0); if (dansPoly(x, z, m)) centre = [x, z]; }
      if (!centre) continue; const t = TROUPE[espece]; const n = Math.max(1, Math.round(alea(t[0], t[1]) * facteur)); const troupe = { home: centre, cible: null, fin: 0, n }; void nb;
      for (let k = 0; k < n; k++) { for (let e = 0; e < 10; e++) { const a = r() * 6.28; const d = 2 + r() * 10; const x = centre[0] + Math.sin(a) * d; const z = centre[1] + Math.cos(a) * d; if (dansPoly(x, z, m) && monde.surEau(x, z)) { liste.push({ type: "eau", espece, home: centre, x, z, cap: r() * 6.28, cible: null, pause: r() * 5, fuite: 0, zone: { poly: m }, troupe }); break; } } }
    }
  }
  // les animaux de mer et de lagune : en BANCS et en groupes (dauphins, thons, poissons de recif), dans l'eau
  const poserBanc = (espece, centre, poly, prof) => {
    const t = TROUPE[espece] || [1, 1]; const n = Math.max(1, Math.round(alea(t[0], t[1]) * facteur)); const troupe = { home: centre, cible: null, fin: 0, n };
    for (let k = 0; k < n; k++) { for (let e = 0; e < 10; e++) { const a = r() * 6.28; const d = 2 + r() * (4 + n * 0.9); const x = centre[0] + Math.sin(a) * d; const z = centre[1] + Math.cos(a) * d; if (dansPoly(x, z, poly) && monde.surEau(x, z)) { liste.push({ type: "mer", espece, home: centre, x, z, cap: r() * 6.28, cible: null, pause: 0, fuite: 0, profondeur: prof(), zone: { poly }, troupe }); break; } } }
  };
  const PROF = { dauphin: () => 0.5 + r() * 0.8, baleine: () => 2.5 + r() * 2, requin: () => 2 + r() * 4, espadon: () => 1.5 + r() * 3, lune: () => 1.5 + r() * 2 };
  for (const m of C.mer) { const bx = boite(m); const nb = Math.max(6, Math.min(16, Math.round(((bx.x1 - bx.x0) * (bx.z1 - bx.z0)) / 600000))); for (let k = 0; k < nb; k++) { const x = bx.x0 + r() * (bx.x1 - bx.x0); const z = bx.z0 + r() * (bx.z1 - bx.z0); if (!dansPoly(x, z, m)) continue; const e = fa.mer[Math.floor(r() * fa.mer.length)]; poserBanc(e, [x, z], m, PROF[e] || (() => 1.4 + r() * 4)); } }
  for (const m of C.eaux) { const bx = boite(m); const nb = Math.min(8, Math.round(((bx.x1 - bx.x0) * (bx.z1 - bx.z0)) / 120000) + 3); for (let k = 0; k < nb; k++) { const x = bx.x0 + r() * (bx.x1 - bx.x0); const z = bx.z0 + r() * (bx.z1 - bx.z0); if (!dansPoly(x, z, m)) continue; poserBanc(fa.lagune[Math.floor(r() * fa.lagune.length)], [x, z], m, () => 0.8 + r() * 2.2); } }
  // la vie d'un animal : il est cree quand le joueur s'approche (350 m), cache plus loin
  const RAYON = qualite === "haute" ? 360 : 240;
  const creer = (a) => {
    if (a.inst) return;
    if (a.type === "terre" || a.type === "eau") { const e = ESPECES[a.espece]; a.inst = instanceAnimal(e[0], { hauteur: e[2], teinte: e[3] }); a.vm = e[4]; a.vf = e[5]; }
    else { const [mod, taille] = POISSONS[a.espece]; a.inst = instanceAnimal(mod, { hauteur: taille * 0.55 }); a.vm = 1.6; a.vf = 4; }
    groupe.add(a.inst.groupe); a.inst.groupe.visible = false;
  };
  const maj = (dt, camera, joueur) => {
    for (const a of liste) {
      const d = Math.hypot(a.x - camera.position.x, a.z - camera.position.z);
      if (d > RAYON) { if (a.inst) a.inst.groupe.visible = false; continue; }
      creer(a); if (!a.inst.etat.pret) continue; a.inst.groupe.visible = true;
      // fuite : le joueur (ou sa voiture) arrive vite et pres
      const dj = Math.hypot(a.x - joueur.x, a.z - joueur.z);
      if (a.type === "terre" && dj < (joueur.vitesse > 4 ? 38 : 14)) { a.fuite = 5; const ang = Math.atan2(a.x - joueur.x, a.z - joueur.z); a.cible = [a.x + Math.sin(ang) * 40, a.z + Math.cos(ang) * 40]; if (a.troupe) { a.troupe.home = [a.cible[0], a.cible[1]]; a.troupe.fin = 0; } }
      a.fuite = Math.max(0, a.fuite - dt);
      let v = 0;
      if (a.cible) {
        const dx = a.cible[0] - a.x; const dz = a.cible[1] - a.z; const L = Math.hypot(dx, dz);
        if (L < 1.2) { a.cible = null; a.pause = 2 + r() * 6; }
        else {
          v = a.fuite > 0 ? a.vf : a.vm; const capVoulu = Math.atan2(dx, dz); let dc = capVoulu - a.cap; dc = Math.atan2(Math.sin(dc), Math.cos(dc)); a.cap += dc * Math.min(1, dt * 5);
          const nx = a.x + Math.sin(a.cap) * v * dt; const nz = a.z + Math.cos(a.cap) * v * dt;
          const ok = a.type === "mer" || a.type === "eau" ? dansPoly(nx, nz, a.zone.poly) && monde.surEau(nx, nz) : monde.libre(nx, nz, 1.2) && !monde.surEau?.(nx, nz);
          if (ok) { a.x = nx; a.z = nz; } else { a.cible = null; a.pause = 1; }
        }
      } else {
        a.pause -= dt;
        if (a.pause <= 0) {
          const R = a.type === "mer" ? 40 : a.type === "eau" ? 14 : 30; const T = a.troupe; const maintenant = performance.now();
          // le groupe choisit ENSEMBLE un lieu (chacun s'y place a cote des autres) ; un groupe en fuite se disperse puis se regroupe
          if (T && maintenant > T.fin) { T.cible = [T.home[0] + (r() - 0.5) * R * 2, T.home[1] + (r() - 0.5) * R * 2]; T.fin = maintenant + (8 + r() * 14) * 1000; }
          const base = T ? T.cible : [a.home[0] + (r() - 0.5) * R * 2, a.home[1] + (r() - 0.5) * R * 2]; const ec = T ? 3 + (T.n ??= 1) * 0.4 : 0;
          a.cible = [base[0] + (r() - 0.5) * ec * 2, base[1] + (r() - 0.5) * ec * 2]; if (a.type === "terre" && r() < 0.35) { a.inst.special("Eating"); a.cible = null; a.pause = 4 + r() * 4; } }
      }
      const g = a.inst.groupe; const y = a.type === "mer" ? -a.profondeur : a.type === "eau" ? (a.espece === "hippo" ? -0.62 : -0.12) + Math.sin(performance.now() / 900 + a.x) * 0.03 : monde.hauteur(a.x, a.z);
      g.position.set(a.x, y, a.z); g.rotation.y = a.cap;
      a.inst.maj(dt, v);
    }
  };
  return { maj, liste };
}
