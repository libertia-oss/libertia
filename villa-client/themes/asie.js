// Mizukaze, la ville d'Asie : néons, marchés de nuit sous les lanternes, toits sombres et bois laqué, cerisiers et bambous,
// pluies de mousson qui alternent averses et éclaircies, chaussée mouillée qui reflète les enseignes. Tout est inventé.
import { CanvasTexture, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, DoubleSide, SphereGeometry, SRGBColorSpace } from "three";
import { boule, boite, cone, creerMeteo, fusion, tronc, voiler } from "./commun.js";
import { jardins, marcheNuit, meshAsie, ruelleNeons, temples } from "./asie-quartiers.js";
import { musiqueDesLieux } from "../quartiers.js";
import { lumineux } from "../graphisme.js";
import { pluieForcee } from "../pluie-routes.js";
import { OX, OZ } from "../../lib/jeux/ville.js";
import { construire as lieuxExclusifs, fete as feteMizukaze } from "./asie-lieux.js";

const SOMBRE = [0.1, 0.12, 0.18];
// la mousson : une averse toutes les 25 minutes environ ; tous les joueurs voient la meme meteo
const CYCLE_MS = 25 * 60000;
export const pluie = (maintenant = Date.now()) => {
  const p = (maintenant % CYCLE_MS) / CYCLE_MS;
  return Math.max(0.18, Math.min(1, 0.55 + 0.6 * Math.sin(p * Math.PI * 2)));
};

// ---------------------------------------------------------------- la flore
function cerisier(graine) {
  const l = [tronc(0.14, 0.24, 2.6, 6, "#4A3328"), tronc(0.08, 0.14, 1.5, 5, "#4A3328", 0.3, 2.0, 0)];
  for (let i = 0; i < 8; i++) {
    const a = i * 0.8 + graine;
    l.push(boule(0.9 + (i % 3) * 0.25, i % 2 ? "#F7B6CF" : "#F2A0C0", Math.cos(a) * 1.3, 3.5 + (i % 3) * 0.45, Math.sin(a) * 1.3, 1, 0.8, 1));
  }
  l.push(boule(1.3, "#F9C6DA", 0, 5.1, 0, 1, 0.75, 1));
  return fusion(l);
}
function bambous(graine) {
  const l = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + graine;
    const h = 4.5 + ((i * 7 + graine) % 5) * 0.6;
    l.push(tronc(0.07, 0.09, h, 5, i % 2 ? "#7FB24A" : "#6FA23E", Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35));
    l.push(cone(0.55, 1.6, 5, "#5E9B34", Math.cos(a) * 0.35, h - 1.0, Math.sin(a) * 0.35));
  }
  return fusion(l);
}
function ginkgo(graine) {
  const l = [tronc(0.15, 0.25, 3, 6, "#5E4A38")];
  for (let i = 0; i < 6; i++) { const a = i * 1.1 + graine; l.push(boule(1.0 + (i % 2) * 0.3, i % 2 ? "#E6B422" : "#D9A31A", Math.cos(a) * 0.9, 3.8 + (i % 3) * 0.4, Math.sin(a) * 0.9)); }
  return fusion(l);
}
function flore() {
  return {
    especes: { cerisier: [cerisier(1), cerisier(2)], bambou: [bambous(1), bambous(2)], ginkgo: [ginkgo(1), ginkgo(2)] },
    choix: (u, s) => (s >= 1.25 ? "ginkgo" : u < 0.45 ? "cerisier" : u < 0.8 ? "bambou" : "ginkgo"),
    palmiers: [bambous(3), bambous(4)],
    bananiers: null,
  };
}

// ---------------------------------------------------------------- les enseignes verticales au neon
function enseigneNeon(texte, couleur, fond = "#10061E") {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = fond; g.fillRect(0, 0, 128, 512);
  g.strokeStyle = couleur; g.lineWidth = 7; g.shadowColor = couleur; g.shadowBlur = 18; g.strokeRect(10, 10, 108, 492);
  g.fillStyle = couleur; g.font = "bold 66px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  const lettres = [...texte];
  lettres.forEach((ch, i) => g.fillText(ch, 64, 70 + i * (430 / Math.max(1, lettres.length))));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- le theme
export const theme = {
  // la circulation typique : Soléra des woro-woro et des gbakas, Givrelac des 4x4 et des camions, Mizukaze de petites voitures et de livreurs, Rocamar de pick-up et de sportives
  trafic: ["hatchback-sports", "hatchback-sports", "delivery", "taxi", "van", "hatchback-sports", "sedan", "delivery"],
  teintes: ["#7A4B3A", "#A3402F", "#C79A5E", "#2F5D62", "#D9C7A3", "#8B6F4E", "#B5523B", "#3F4E5E", "#E4D5B7", "#9C3D54"],
  boutiques: [
    ["NOUILLES DU DRAGON BLEU", "#1D4ED8"], ["THÉ DES MILLE FEUILLES", "#15803D"], ["BOUTIQUE DE LANTERNES", "#DC2626"], ["RÉPARATION PORTABLES NÉO", "#7C3AED"],
    ["PHARMACIE DES HERBES", "#16A34A"], ["PÂTISSERIE LUNE DE RIZ", "#DB2777"], ["BARBIER DU PONT ROUGE", "#B91C1C"], ["SOUVENIRS ORIGAMI", "#F59E0B"],
    ["KARAOKÉ ÉTOILE", "#C026D3"], ["POISSONS FRAIS DU PORT", "#0891B2"], ["TAILLEUR SOIE & BAMBOU", "#9333EA"], ["ARCADE PIXEL", "#0EA5E9"],
    ["PARAPLUIES MOUSSON", "#0F766E"], ["ÉPICES DE LA RIVIÈRE", "#CA8A04"], ["LIBRAIRIE LUNE D’ENCRE", "#4F46E5"], ["GLACES AU THÉ VERT", "#65A30D"],
    ["MASSAGE LOTUS", "#BE185D"], ["SCOOTERS ÉCLAIR", "#EA580C"], ["CYBER CAFÉ NÉON", "#06B6D4"], ["BROCHETTES DE NUIT", "#B45309"],
  ],
  enseignes: {
    "GARE ROUTIÈRE DE SOLÉRA": "GARE DE LA LIGNE MOUSSON", "ESPACE CASCADE": "IZAKAYA DU TIGRE BLEU", "MAQUIS · RUE 12 · AMBIANCE": "KARAOKÉ · SAKÉ · NÉONS · MUSIQUE",
    "GARBA CHEZ TANTIE AWA": "NOUILLES MAMA LINH", "MARCHÉ DE SOLÉRA": "GRAND MARCHÉ DE NUIT", "SUPERMARCHÉ TREICH’PRIX": "ÉPICERIE NUIT BLANCHE · 24 H",
    "LAGUNE MOTORS · CONCESSION": "ÉCLAIR MOTORS · CONCESSION", "STATION · CARBURANT": "STATION · PONT ROUGE", "MAIRIE DE SOLÉRA · BANQUE": "MAIRIE DE MIZUKAZE · BANQUE",
    "PALAIS DES SPORTS": "DÔJO · PALAIS DES SPORTS", "PISCINE D’ÉTAT": "BAINS DE LA SOURCE", "PALAIS DE LA CULTURE": "THÉÂTRE DES OMBRES",
    "CHU DE SOLÉRA": "HÔPITAL DE MIZUKAZE", "Institut Horizon": "Académie des Lanternes", "ÉCOLE SUPÉRIEURE AFRICAINE DES TIC": "ÉCOLE SUPÉRIEURE DES TECHNOLOGIES DU LEVANT",
    "HIPPODROME · PISTE CYCLABLE": "PISTE DES CERFS-VOLANTS", "GARE LAGUNAIRE": "EMBARCADÈRE · RIVIÈRE LUNE", "MAISON D’ARRÊT · SOLÉRA": "MAISON D’ARRÊT · MIZUKAZE",
    "PAILLOTE · LA PLAGE": "SALON DE THÉ · LA BERGE", "BAIGNADE SURVEILLÉE ➜": "BAIGNADE SURVEILLÉE ➜", "TREICH’GAME · SALLE DE JEUX": "PIXEL DRAGON · ARCADE",
    "🛍️ PLATEAU MALL · BOUTIQUES DES ENTREPRENEURS": "🛍️ CENT LANTERNES · BOUTIQUES DES ENTREPRENEURS", "LATÉ · CASINO & CLUB": "PAVILLON JADE · CASINO & CLUB",
    "🔧 GARAGE AUTO · RÉPARATIONS": "🔧 GARAGE SCOOTER & MOTEUR", "📱 ELECTRO PLUS": "📱 NÉO ELECTRO", "🐾 ANIMALERIE POIL & PLUME": "🐾 ANIMALERIE CHAT PORTE-BONHEUR",
    "🛎️ RÉSIDENCE LAGUNE ★★★★": "🛎️ RÉSIDENCE RIVIÈRE LUNE ★★★★", "🏨 HÔTEL DE LA GARE ★★": "🏨 HÔTEL DE LA LIGNE MOUSSON ★★",
  },
  etages: (u) => (u < 0.08 ? 1 : u < 0.4 ? 3 : u < 0.7 ? 4 : u < 0.9 ? 5 : 8),            // des immeubles hauts et serres
  flore,

  // les marches de nuit : des etals sous des auvents de couleur dans la « Rue des Parapluies », et des lanternes au-dessus des rues
  decorSup(ctx) {
    const { racine, obstacles, Mat, V } = ctx;
    const pieces = [];
    const places = [];
    const croisements = V.RUES.map((r) => r.x);
    const couleursToit = ["#B91C1C", "#F4EBD0", "#0F766E", "#C2410C"];
    const rue = V.AVENUES[1];                                 // l'avenue du marche : etals des deux cotes, voie centrale libre
    let k = 0;
    for (let x = 128; x < 346; x += 6.2) {
      if (croisements.some((cx) => Math.abs(x - cx) < 8.5)) continue;
      for (const cote of [-1, 1]) {
        const z = rue.z + cote * 3.9;
        const col = couleursToit[(k++) % 4];
        pieces.push(boite(2.6, 0.95, 1.3, "#6B4A32", x, 0, z), boite(0.12, 2.1, 0.12, "#3A2A1E", x - 1.3, 0, z + cote * 0.55), boite(0.12, 2.1, 0.12, "#3A2A1E", x + 1.3, 0, z + cote * 0.55), boite(3.0, 0.12, 1.9, col, x, 2.15, z + cote * 0.2));
        pieces.push(boite(0.9, 0.5, 0.5, "#E8D5A8", x - 0.4, 0.95, z), boite(0.5, 0.35, 0.4, "#C2410C", x + 0.55, 0.95, z));
        places.push({ x, z });
        obstacles.push({ forme: "rect", x, z, rot: 0, l: 3.0, p: 1.7 });
      }
    }
    const etals = new Mesh(fusion(pieces), Mat({ vertexColors: true, roughness: 0.85 }));
    etals.castShadow = true;
    racine.add(etals);
    // les lanternes : une guirlande au-dessus de chaque avenue (une seule instance mesh)
    const lanternes = [];
    for (const a of V.AVENUES) for (let x = Math.max(a.x0, 40); x < a.x1; x += 5.5) for (const dz of [-3.2, 3.2]) if (!croisements.some((cx) => Math.abs(x - cx) < 6.5)) lanternes.push({ x, z: a.z + dz, y: 5.3 + Math.sin(x) * 0.25 });
    for (const r of V.RUES) for (let z = r.z0 + 6; z < r.z1; z += 7) lanternes.push({ x: r.x, z, y: 5.0 + Math.cos(z) * 0.25 });
    const palette = ["#FF2D55", "#FF9F0A", "#FFD60A", "#FF375F", "#FF6B35"].map((c) => new Color(c));
    const mat = new MeshBasicMaterial({ color: "#FFFFFF" });
    const inst = new InstancedMesh(new SphereGeometry(0.34, 8, 6).scale(1, 1.25, 1), mat, lanternes.length);
    inst.instanceMatrix.setUsage(DynamicDrawUsage);
    const m4 = new Matrix4();
    lanternes.forEach((l, i) => { m4.makeTranslation(l.x, l.y, l.z); inst.setMatrixAt(i, m4); inst.setColorAt(i, palette[i % palette.length]); });
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    racine.add(inst);
    // les enseignes verticales, suspendues au-dessus des avenues
    const g = new Group();
    const signes = [["夜市", "#FF2D95"], ["麺", "#2DE2E6"], ["茶", "#7CFF4F"], ["酒", "#FFB020"], ["NÉON", "#B14DFF"], ["24H", "#FF4D4D"]];
    let n = 0;
    for (const a of V.AVENUES) for (let x = 90; x < a.x1 - 20; x += 36) {
      if (croisements.some((cx) => Math.abs(x - cx) < 9)) continue;
      const [txt, col] = signes[(n++) % signes.length];
      const panneau = new Mesh(new PlaneGeometry(1.1, 4.4), new MeshBasicMaterial({ map: enseigneNeon(txt, col), side: DoubleSide }));
      panneau.position.set(x, 4.6, a.z + (n % 2 ? -5.6 : 5.6));
      g.add(panneau);
    }
    racine.add(g);
    // les quartiers propres a Mizukaze : temples, jardin des cerisiers, halle du marche de nuit, ruelle des neons
    const nuit = [];
    const c = { ...ctx, nuit };
    const ruelle = ruelleNeons(c);
    racine.add(meshAsie(fusion([...temples(c), ...jardins(c), ...marcheNuit(c), ...ruelle.solide]), Mat));
    const neon = new Mesh(fusion(ruelle.neons), lumineux({ vertexColors: true, intensite: 1.5 }));
    neon.userData.sansOmbre = true;
    nuit.push(neon);
    for (const n of nuit) { n.visible = false; racine.add(n); }
    for (const q of V.LIEUX.filter((x) => x.type === "quartier")) ctx.pieces.unshift({ ...q });
    // les lieux que Mizukaze est seule a avoir : Grand Torii, marché flottant et bateau-karaoké, onsen, ligne Mousson, toits à avant-toits
    const ex = lieuxExclusifs(ctx);
    return { lanternes: mat, lumieres: [...nuit, ...ex.lumieres], rampes: ex.rampes, ouvertures: ex.ouvertures, animer: ex.animer };
  },

  appliquer(m, ville) {
    const uniforme = { value: pluie() };
    const M = ville.materiaux;
    // la chaussee et les trottoirs foncent et brillent quand il pleut
    voiler(M.asphalte, uniforme, 0.55, SOMBRE, "mousson");
    voiler(M.trottoir, uniforme, 0.3, SOMBRE, "mousson");
    voiler(M.herbe, uniforme, 0.2, [0.05, 0.16, 0.1], "mousson");
    const telephone = m.telephone || m.qualite === "economie";
    const goutte = creerMeteo(m.scene, { type: "pluie", nombre: m.qualite === "haute" && !telephone ? 2200 : telephone ? 500 : 1100, boite: [34, 24, 34], vitesse: 17, vent: 1.4, couleur: "#BFD6F2", opacite: 0.5, flotte: 0.05 });
    const musique = musiqueDesLieux(m, [{ x: 379.5, z: 48, rayon: 45, style: "koto" }, { x: 379.5, z: 158, rayon: 40, style: "the" }, { x: 142.5, z: 397, rayon: 45, style: "pont" }, { x: 379.5, z: 376, rayon: 50, style: "neon" }, { x: -3, z: 90, rayon: 40, style: "koto" }, { x: 5, z: 228, rayon: 36, style: "neon" }, { x: 278, z: 397, rayon: 34, style: "the" }]);
    const fete = feteMizukaze(m);
    let nuitCiel = 0;
    let derniere = 0;
    let averse = 0.6;
    const L = ville.extraTheme?.lanternes;
    return {
      maj(dt, t, { enVille, camera }) {
        const maintenant = Date.now();
        if (maintenant - derniere > 2000) {
          derniere = maintenant;
          averse = pluieForcee() ?? pluie(maintenant);
          uniforme.value = averse;
          M.asphalte.roughness = 0.95 - 0.6 * averse;
          if (M.asphalte.metalness !== undefined) M.asphalte.metalness = 0.12 * averse;
        }
        goutte.maj(t, camera, enVille ? averse : 0, 0);
        if (enVille) musique(m.controles.pos.x - OX, m.controles.pos.z - OZ, t);
        ville.extraTheme?.animer?.(dt);
        fete.maj(t, enVille, nuitCiel);
      },
      // ciel de mousson : vert-gris le jour, mauve et magenta des que la nuit tombe (les neons se refletent dans les nuages)
      ajusterCiel({ haut, bas, soleil, hemi, nuit, j }) {
        nuitCiel = nuit;
        haut.lerp(new Color("#7E94A0"), 0.5 * j * averse);
        bas.lerp(new Color("#B7C8CC"), 0.5 * j * averse);
        haut.lerp(new Color("#2A1650"), 0.55 * nuit);
        bas.lerp(new Color("#7B2F7A"), 0.55 * nuit);
        soleil.intensity *= 1 - 0.45 * averse;
        hemi.intensity = hemi.intensity * (1 - 0.2 * averse) + 0.15 * nuit;
        if (L) L.color.setScalar(0.7 + 0.5 * nuit);
        for (const n of ville.extraTheme?.lumieres || []) n.visible = nuit > 0.3;
        ville.flaques.opacity = Math.max(ville.flaques.opacity, 0.5 * averse + 0.3 * nuit);
      },
      brume: () => 0.8 - 0.3 * averse,
      humidite: () => averse,            // la chaussee mouillee (pluie-routes.js)
      meteo: goutte,
      adherence: () => 0.92 - 0.28 * averse,
      climatSonore: () => ({ pluie: averse, vent: 0.1 * averse, oiseaux: averse < 0.3 }),
      liberer: () => { goutte.liberer(); fete.liberer(); },
    };
  },
};
void SphereGeometry;
