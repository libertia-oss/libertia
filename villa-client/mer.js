// La mer, au sud de Soléra : la plage du port, le chenal et la marina (pontons, bateaux amarres, capitainerie), la mer
// ouverte avec ses bouees, trois iles (l'ile Laté pour la fete, l'ile aux Palmiers, le rocher du phare). Tout est dessine ici
// (aucun fichier a telecharger), en coordonnees LOCALES de la ville (z croissant vers le sud) : le groupe de la ville
// porte le decalage. Appele par construireVille (ville.js) avant la creation des collisions.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, SphereGeometry, SRGBColorSpace, BoxGeometry,
} from "three";
import * as V from "../lib/jeux/ville.js";
import * as Evt from "../lib/jeux/evenements.js";
import { construireAeroport } from "./aeroport.js";
import { construireVoyages } from "./voyages-ville.js";
import { construireBateau, houle, NIVEAU_EAU } from "./bateaux.js";

const Y_PLATEAU = 0.9;                       // la hauteur du plateau de l'ile Laté (la scene, la piste, les bars)

export function construireMer(ctx) {
  const { B, hex, racine, eauTex, murs, obstacles, interactifs, pieces, palmiers, ajouterEnseigne, salle } = ctx;
  const animations = [];
  const nuit = { v: 0 };
  const mesh = (geo, mat, x, y, z, parent = racine) => { const m = new Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const std = (couleur, o = {}) => new MeshStandardMaterial({ color: couleur, roughness: 0.6, ...o });

  // ---------------------------------------------------------------- l'eau : une grande nappe (la meme texture que la lagune, qui bouge)
  const eau2 = eauTex.clone();
  eau2.needsUpdate = true;
  eau2.repeat.set(1400 / 18, 1700 / 18);
  const nappe = new Mesh(new PlaneGeometry(1400, 1700), new MeshStandardMaterial({ map: eau2, roughness: 0.12, metalness: 0.35 }));
  nappe.rotation.x = -Math.PI / 2;
  nappe.position.set(33 + 700, ctx.qualite === "economie" ? NIVEAU_EAU : NIVEAU_EAU - 0.3, 430 + 850);
  nappe.receiveShadow = true;
  racine.add(nappe);
  animations.push(() => { eau2.offset.copy(eauTex.offset); });

  // ---------------------------------------------------------------- la plage du port (du sable entre la ville et la mer)
  const SABLE = hex("#E6D5A3");
  B.sol("uni", 33, 58, V.SUD_VILLE, V.RIVAGE, 0.06, 6, SABLE);
  B.sol("uni", 112, 440, V.SUD_VILLE, V.RIVAGE, 0.06, 6, SABLE);
  // la pente du sable dans l'eau : un fond qui descend doucement (de 6 cm au rivage a -1,4 m, 18 m plus loin), le meme que celui des
  // collisions (voir rampes plus bas) : on patauge, puis on nage seulement quand l'eau est profonde (jamais de nage sur le sable)
  const LONG_FOND = 18; const H_RIVAGE = 0.06; const H_FOND = -1.4;
  const fondSable = (a, b) => {
    const geo = new PlaneGeometry(b - a, LONG_FOND, 1, 12);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, H_RIVAGE + (H_FOND - H_RIVAGE) * ((pos.getZ(i) + LONG_FOND / 2) / LONG_FOND));
    geo.computeVertexNormals();
    const m = new Mesh(geo, std("#CDBB8A", { roughness: 1 }));
    m.position.set((a + b) / 2, 0, V.RIVAGE + LONG_FOND / 2);
    m.receiveShadow = true;
    racine.add(m);
  };
  fondSable(33, 58); fondSable(112, 440);
  // l'ecume qui lèche le sable
  const ecumeTex = (() => { const c = document.createElement("canvas"); c.width = 64; c.height = 16; const k = c.getContext("2d"); const d = k.createLinearGradient(0, 0, 0, 16); d.addColorStop(0, "rgba(255,255,255,0.9)"); d.addColorStop(1, "rgba(255,255,255,0)"); k.fillStyle = d; k.fillRect(0, 0, 64, 16); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t; })();
  const ecumes = [[33, 58], [112, 440]].map(([a, b]) => {
    const e = new Mesh(new PlaneGeometry(b - a, 2.4), new MeshBasicMaterial({ map: ecumeTex, transparent: true, depthWrite: false, opacity: 0.6 }));
    e.rotation.x = -Math.PI / 2;
    e.position.set((a + b) / 2, NIVEAU_EAU + 0.12, V.RIVAGE + 1.4);
    racine.add(e);
    return e;
  });
  animations.push((dt, t) => { ecumes.forEach((e) => { e.material.opacity = 0.45 + Math.sin(t * 1.2) * 0.2; e.position.z = V.RIVAGE + 1.4 + Math.sin(t * 0.8) * 0.5; }); });
  // des palmiers, des parasols, des pirogues echouees, un poste de secours
  for (const x of [70, 128, 150, 178, 205, 235, 262, 288, 318, 345, 372, 395]) { const z = 458 + ((x * 7) % 11); palmiers.push({ x, z, s: 0.9 + ((x * 3) % 5) / 10, rot: x }); obstacles.push({ forme: "cercle", x, z, r: 0.3 }); }
  const parasol = (x, z, couleur) => { B.boite("uni", x - 0.04, x + 0.04, 0.06, 2.0, z - 0.04, z + 0.04, { couleur: hex("#E5E7EB"), decor: true }); const c = mesh(new ConeGeometry(1.5, 0.55, 12), std(couleur, { roughness: 0.8 }), x, 2.25, z); c.rotation.y = x; };
  [[140, 470, "#EF4444"], [158, 472, "#F59E0B"], [215, 469, "#0EA5E9"], [270, 471, "#EC4899"], [300, 470, "#22C55E"], [352, 469, "#F97316"]].forEach(([x, z, c]) => { parasol(x, z, c); B.boite("uni", x - 1.0, x + 1.0, 0.07, 0.3, z + 1.0, z + 2.2, { couleur: hex("#F8FAFC"), decor: true }); });
  // la boutique de plongee : un petit stand sur la plage (masques, bouteilles, scaphandres ; on y revend ses trouvailles du fond)
  {
    const bx = 120; const bz = 468;
    B.boite("uni", bx - 3, bx + 3, 0.06, 0.9, bz - 0.6, bz + 0.6, { couleur: hex("#0E7490") });                 // le comptoir
    B.boite("uni", bx - 3, bx + 3, 0.9, 0.98, bz - 0.8, bz + 0.8, { couleur: hex("#FDE68A"), decor: true });
    B.boite("uni", bx - 3.1, bx - 2.9, 0.06, 3.0, bz - 2.0, bz - 1.8, { couleur: hex("#164E63"), decor: true });
    B.boite("uni", bx + 2.9, bx + 3.1, 0.06, 3.0, bz - 2.0, bz - 1.8, { couleur: hex("#164E63"), decor: true });
    B.boite("uni", bx - 3.2, bx + 3.2, 0.06, 2.9, bz - 2.05, bz - 1.95, { couleur: hex("#22D3EE"), decor: true });   // le fond du stand
    for (let k = 0; k < 6; k++) B.boite("uni", bx - 3.4 + k * 1.14, bx - 2.26 + k * 1.14, 3.0, 3.2, bz - 2.1, bz + 1.3, { couleur: hex(k % 2 ? "#FFFFFF" : "#0891B2"), decor: true });   // l'auvent rayure
    for (let k = 0; k < 3; k++) B.boite("uni", bx - 2.2 + k * 1.6, bx - 1.7 + k * 1.6, 0.98, 1.4, bz - 0.2, bz + 0.2, { couleur: hex(["#F59E0B", "#EF4444", "#38BDF8"][k]), decor: true });   // masques et bouteilles en vitrine
    murs.push({ x0: bx - 3.2, x1: bx + 3.2, z0: bz - 2.1, z1: bz + 0.8 });
    interactifs.push({ x: bx, z: bz + 1.8, l: 6, h: 1.6, p: 1.6, libelle: "🤿 Boutique de plongée : masque, bouteille, revente des trésors", action: "plongee", portee: 3.4 });
    ajouterEnseigne("🤿 PLONGÉE & TRÉSORS", "#164E63", "#A5F3FC", bx, 3.9, bz - 2.0, 0, 7, 1, { neon: true });
  }
  for (const [x, z, c] of [[185, 474, "#16A34A"], [248, 475, "#DC2626"], [330, 474, "#2563EB"]]) {
    const pir = mesh(new BoxGeometry(1.2, 0.5, 7), std(c), x, 0.35, z);
    pir.rotation.y = 0.15 + x * 0.001;
    mesh(new BoxGeometry(1.25, 0.14, 7.05), std("#F8FAFC"), x, 0.62, z).rotation.y = pir.rotation.y;
    obstacles.push({ forme: "rect", x, z, l: 1.4, p: 7, rot: pir.rotation.y, h: 0.5 });
  }
  // le poste de secours
  B.boite("uni", 380, 384, 0.06, 0.35, 462, 466, { couleur: hex("#E5E7EB"), decor: true });
  for (const [dx, dz] of [[0, 0], [3.6, 0], [0, 3.6], [3.6, 3.6]]) B.boite("uni", 380 + dx, 380.4 + dx, 0.06, 3.0, 462 + dz, 462.4 + dz, { couleur: hex("#D1D5DB"), decor: true });
  B.boite("uni", 379.4, 384.6, 3.0, 3.4, 461.4, 466.6, { couleur: hex("#EF4444"), decor: true });
  murs.push({ x0: 380, x1: 384, z0: 462, z1: 466 });

  // ---------------------------------------------------------------- la marina : pontons de bois, pieux, lampadaires
  for (const p of V.PONTONS) {
    if (p.aero) continue;                                       // l'aeroport et sa digue : dessines par aeroport.js
    B.boite("uni", p.x0, p.x1, p.h - 0.12, p.h, p.z0, p.z1, { couleur: hex("#9C7B4F") });
    B.boite("uni", p.x0 - 0.04, p.x1 + 0.04, p.h - 0.42, p.h - 0.12, p.z0 - 0.04, p.z1 + 0.04, { couleur: hex("#5B4426"), decor: true });
    // les planches (des traits sombres)
    const long = p.x1 - p.x0 > p.z1 - p.z0;
    const n = Math.floor((long ? p.x1 - p.x0 : p.z1 - p.z0) / 0.9);
    for (let i = 1; i < n; i++) {
      const k = i * 0.9;
      if (long) B.boite("uni", p.x0 + k, p.x0 + k + 0.04, p.h, p.h + 0.01, p.z0, p.z1, { couleur: hex("#6F5632"), decor: true });
      else B.boite("uni", p.x0, p.x1, p.h, p.h + 0.01, p.z0 + k, p.z0 + k + 0.04, { couleur: hex("#6F5632"), decor: true });
    }
    // les pieux, dans l'eau
    for (const [x, z] of [[p.x0, p.z0], [p.x1 - 0.2, p.z0], [p.x0, p.z1 - 0.2], [p.x1 - 0.2, p.z1 - 0.2]]) B.boite("uni", x, x + 0.2, -1.4, p.h + 0.25, z, z + 0.2, { couleur: hex("#3F2F1B"), decor: true });
  }
  // les lampadaires du quai (une tete lumineuse) et les bittes d'amarrage
  for (const z of [458, 488, 518, 546]) for (const x of [59.5, 110]) {
    B.boite("metal", x - 0.05, x + 0.05, 0.5, 3.0, z - 0.05, z + 0.05, { couleur: hex("#374151"), decor: true });
    B.boite("lumineux", x - 0.2, x + 0.2, 3.0, 3.18, z - 0.2, z + 0.2, { couleur: hex("#FFE9A8"), decor: true });
  }
  for (const z of [462, 482, 502, 522, 542]) for (const x of [61.4, 108.6]) B.boite("metal", x - 0.12, x + 0.12, 0.5, 0.78, z - 0.12, z + 0.12, { couleur: hex("#1F2937"), decor: true });
  // les pontons se parcourent a pied : des estrades (voir le plan des collisions plus bas)
  // la capitainerie, du cote est du chenal : la boutique des bateaux
  {
    const x0 = 119; const x1 = 149; const z0 = 453; const z1 = 471;
    salle(x0, x1, z0, z1, 4.6, [{ cote: "o", a: 462, l: 3.4 }], { couleur: hex("#F1F5F9") });
    B.sol("uni", x0 + 0.2, x1 - 0.2, z0 + 0.2, z1 - 0.2, 0.15, 4, hex("#CBD5E1"));
    B.boite("uni", x0, x1, 0.15, 0.7, z1 - 0.05, z1 + 0.15, { couleur: hex("#0F3460"), decor: true });
    B.boite("uni", x0 - 0.15, x1 + 0.15, 3.9, 4.35, z1 - 0.1, z1 + 0.2, { couleur: hex("#0EA5E9"), decor: true });
    B.boite("verre", x0 + 2, x1 - 2, 0.8, 3.7, z1 + 0.16, z1 + 0.22, { sansToit: true });
    for (let x = x0 + 2; x <= x1 - 2 + 0.01; x += 3) B.boite("metal", x - 0.05, x + 0.05, 0.7, 3.8, z1 + 0.14, z1 + 0.26, { couleur: hex("#1F2937"), decor: true });
    // le comptoir et les maquettes de bateaux
    B.boite("uni", x0 + 4, x0 + 12, 0.15, 1.1, z0 + 4, z0 + 5, { couleur: hex("#0F3460") });
    B.boite("uni", x0 + 3.9, x0 + 12.1, 1.1, 1.18, z0 + 3.9, z0 + 5.1, { couleur: hex("#F8FAFC"), decor: true });
    murs.push({ x0: x0 + 3.9, x1: x0 + 12.1, z0: z0 + 3.9, z1: z0 + 5.1 });
    for (const [dx, c] of [[16, "#EF4444"], [20, "#0EA5E9"], [24, "#F59E0B"]]) {
      B.boite("uni", x0 + dx - 1.2, x0 + dx + 1.2, 0.15, 0.9, z0 + 6, z0 + 8, { couleur: hex("#F8FAFC") });
      murs.push({ x0: x0 + dx - 1.2, x1: x0 + dx + 1.2, z0: z0 + 6, z1: z0 + 8 });
      const g = construireBateau(new Group(), dx === 16 ? "vedette" : dx === 20 ? "voilier" : "yacht", c);
      g.scale.setScalar(dx === 24 ? 0.1 : 0.2); g.position.set(x0 + dx, 0.95, z0 + 7); g.rotation.y = 0.6; racine.add(g);
    }
    interactifs.push({ x: x0 - 1.4, z: 462, l: 3, h: 1.8, p: 3, libelle: "⚓ Capitainerie : acheter un bateau ou un yacht", action: "marina", portee: 3 });
    ajouterEnseigne("⚓ MARINA DU PORT · BATEAUX ET YACHTS", "#0F3460", "#7DD3FC", (x0 + x1) / 2, 4.6, z1 + 0.3, 0, 14, 1.1, { neon: true });
    pieces.push({ ...V.lieu("marina"), couleur: "#0EA5E9" });
  }
  // les points d'embarquement des navettes : un panneau et la zone d'action au bout du quai
  interactifs.push({ x: V.EMBARQUEMENTS.marina.x, z: V.EMBARQUEMENTS.marina.z, l: 3, h: 1.8, p: 3, libelle: "⛴️ Navettes vers l’île Laté (bateaux-taxis payants)", action: "navette", arg: { depart: "marina" }, portee: 3.2, y: 0.5 });
  B.boite("uni", 108.2, 108.5, 0.5, 2.7, 538, 538.3, { couleur: hex("#1F2937"), decor: true });
  B.boite("lumineux", 107.6, 109.1, 2.7, 3.5, 537.9, 538.4, { couleur: hex("#0EA5E9"), decor: true });
  // les bateaux amarres dans les places (decor : bateaux du port qui se balancent)
  const amarres = [];
  const places = [[72, 482, Math.PI / 2, "voilier", "#F8FAFC"], [72, 502, Math.PI / 2, "vedette", "#EF4444"], [72, 522, Math.PI / 2, "jetski", "#F59E0B"], [98.5, 482, -Math.PI / 2, "vedette", "#0EA5E9"], [98.5, 502, -Math.PI / 2, "voilier", "#FDE68A"], [98.5, 522, -Math.PI / 2, "jetski", "#22C55E"]];
  for (const [x, z, rot, type, c] of places) {
    const g = construireBateau(new Group(), type, c);
    g.position.set(x, NIVEAU_EAU + 0.3, z);
    g.rotation.y = rot;
    racine.add(g);
    amarres.push({ g, x, z, rot, ph: x + z });
  }
  animations.push((dt, t) => { for (const a of amarres) { a.g.position.y = NIVEAU_EAU + 0.2 + houle(a.x + V.OX, a.z + V.OZ, t); a.g.rotation.z = Math.sin(t * 1.1 + a.ph) * 0.03; a.g.rotation.y = a.rot + Math.sin(t * 0.4 + a.ph) * 0.03; } });

  // ---------------------------------------------------------------- les bouees : le chenal (rouge a gauche, vert a droite) et le large
  const bouees = [];
  const bouee = (x, z, couleur) => {
    const g = new Group();
    mesh(new SphereGeometry(0.55, 12, 8), std(couleur, { roughness: 0.5 }), 0, 0.1, 0, g);
    mesh(new ConeGeometry(0.34, 1.2, 10), std(couleur), 0, 1.0, 0, g);
    mesh(new SphereGeometry(0.12, 8, 6), new MeshBasicMaterial({ color: couleur === "#DC2626" ? "#FCA5A5" : "#86EFAC" }), 0, 1.7, 0, g);
    g.position.set(x, NIVEAU_EAU, z);
    racine.add(g);
    bouees.push({ g, x, z });
    obstacles.push({ forme: "cercle", x, z, r: 0.5, h: 0.2 });
  };
  for (let z = 560; z <= 700; z += 70) { bouee(55, z, "#DC2626"); bouee(115, z, "#16A34A"); }
  for (const [x, z] of [[180, 560], [300, 600], [200, 700], [330, 760], [60, 800], [150, 1080], [300, 1000], [230, 1150]]) bouee(x, z, "#FBBF24");
  animations.push((dt, t) => { for (const b of bouees) { b.g.position.y = NIVEAU_EAU + 0.05 + houle(b.x + V.OX, b.z + V.OZ, t); b.g.rotation.z = Math.sin(t * 1.2 + b.x) * 0.1; } });

  // ---------------------------------------------------------------- les iles
  const coucherSable = new Color("#E6D3A0"); const herbeClaire = new Color("#4E9A3C"); const herbeSombre = new Color("#2E6F2F"); const fond = new Color("#B9A878"); const roche = new Color("#6B7280");
  function terrainIle(ile) {
    const seg = 72; const anneaux = 30; const R = ile.rSand + 10;
    const pos = []; const col = []; const idx = [];
    for (let k = 0; k <= anneaux; k++) {
      const r = (k / anneaux) * R;
      for (let s = 0; s < seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        const x = ile.cx + Math.cos(a) * r; const z = ile.cz + Math.sin(a) * r;
        const h = V.hauteurIle(ile, x, z);
        const bruit = Math.sin(a * 5 + r * 0.3) * 0.05 + Math.sin(a * 11 - r * 0.2) * 0.03;
        let y = h === null ? -1.3 - (r - ile.rSand) * 0.1 : Math.max(-1.3, h + (h > 0.2 ? bruit : 0));
        pos.push(x, y, z);
        const c = new Color();
        if (ile.id === "phare") c.copy(roche).lerp(coucherSable, y < 0.4 ? 0.8 : 0.0);
        else if (y < -0.3) c.copy(fond);
        else if (y < 0.12) c.copy(coucherSable);
        else if (h !== null && Math.hypot(x - ile.cx, z - ile.cz) > ile.rLand * 0.92) c.copy(coucherSable).lerp(herbeClaire, 0.15);
        else c.copy(herbeClaire).lerp(herbeSombre, 0.5 + 0.5 * Math.sin(a * 7 + r * 0.4));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let k = 0; k < anneaux; k++) for (let s = 0; s < seg; s++) {
      const a = k * seg + s; const b = k * seg + ((s + 1) % seg); const c2 = (k + 1) * seg + s; const d2 = (k + 1) * seg + ((s + 1) % seg);
      idx.push(a, b, c2, b, d2, c2);                                 // (vu de dessus, dans le sens direct)
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    m.receiveShadow = true;
    racine.add(m);
    // le lagon : une eau claire, turquoise, autour de l'ile
    const halo = new Mesh(new CircleGeometry(ile.rSand + 24, 48), new MeshBasicMaterial({ color: "#3FD0C9", transparent: true, opacity: 0.32, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(ile.cx, NIVEAU_EAU + 0.04, ile.cz);
    racine.add(halo);
  }
  for (const ile of V.ILES) terrainIle(ile);

  // ---- l'ile Laté : le plateau de la fete
  {
    const ile = V.ILES[0];
    const cx = ile.cx; const cz = ile.cz; const Y = Y_PLATEAU;
    const sx0 = cx - 11; const sx1 = cx + 11; const sz0 = cz - 22; const sz1 = cz - 15;
    // la scene : estrade, cabine du DJ, haut-parleurs, grand ecran, portique de projecteurs
    B.boite("uni", sx0, sx1, Y, Y + 1.0, sz0, sz1, { couleur: hex("#0B0B10") });
    B.boite("metal", sx0 - 0.1, sx1 + 0.1, Y + 1.0, Y + 1.1, sz1 - 0.1, sz1 + 0.12, { couleur: hex("#D4A62A"), decor: true });
    B.boite("uni", cx - 2.2, cx + 2.2, Y + 1.0, Y + 2.0, sz0 + 2.2, sz0 + 4.6, { couleur: hex("#1F2937") });
    B.boite("lumineux", cx - 2.0, cx + 2.0, Y + 1.5, Y + 1.8, sz0 + 4.6, sz0 + 4.68, { couleur: hex("#38BDF8"), decor: true });
    for (const x of [sx0 + 1.5, sx1 - 1.5]) B.boite("uni", x - 0.9, x + 0.9, Y + 1.0, Y + 5.0, sz0 + 0.8, sz0 + 2.4, { couleur: hex("#111827") });
    murs.push({ x0: sx0, x1: sx1, z0: sz0, z1: sz1 });
    for (const x of [sx0 + 0.3, sx1 - 0.3]) B.boite("metal", x - 0.12, x + 0.12, Y + 1.0, Y + 11, sz0 + 0.3, sz0 + 0.5, { couleur: hex("#9CA3AF"), decor: true });
    B.boite("metal", sx0, sx1, Y + 10.6, Y + 11, sz0 + 0.3, sz0 + 0.5, { couleur: hex("#9CA3AF"), decor: true });
    const ecranC = document.createElement("canvas"); ecranC.width = 512; ecranC.height = 160;
    const ecranT = new CanvasTexture(ecranC); ecranT.colorSpace = SRGBColorSpace;
    const ecran = mesh(new PlaneGeometry(21, 6.2), new MeshBasicMaterial({ map: ecranT }), cx, Y + 6.2, sz0 + 0.1);
    ecran.castShadow = false;
    let te = 1;
    animations.push((dt, t) => {
      te += dt; if (te < 0.12) return; te = 0;
      const g = ecranC.getContext("2d");
      g.fillStyle = "#07040F"; g.fillRect(0, 0, 512, 160);
      for (let i = 0; i < 32; i++) {
        const hb = 16 + (Math.sin(t * 5 + i * 0.7) * 0.5 + 0.5) * 96 * (0.55 + Math.sin(t * 1.3 + i) * 0.25);
        g.fillStyle = `hsl(${(i * 11 + t * 60) % 360}, 90%, 55%)`;
        g.fillRect(i * 16 + 2, 152 - hb, 12, hb);
      }
      g.fillStyle = "#FDE68A"; g.font = "800 40px system-ui, sans-serif"; g.textAlign = "center";
      g.fillText("ÎLE LATÉ · GIGA FÊTE", 256, 52);
      ecranT.needsUpdate = true;
    });
    // la piste de danse (dalles LED)
    const pisteC = document.createElement("canvas"); pisteC.width = pisteC.height = 64;
    const pisteT = new CanvasTexture(pisteC); pisteT.colorSpace = SRGBColorSpace;
    const sol = mesh(new PlaneGeometry(22, 18), new MeshBasicMaterial({ map: pisteT }), cx, Y + 0.04, cz - 4);
    sol.rotation.x = -Math.PI / 2; sol.castShadow = false;
    let tp = 1;
    animations.push((dt, t) => {
      tp += dt; if (tp < 0.22) return; tp = 0;
      const g = pisteC.getContext("2d");
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = `hsl(${(i * 23 + j * 31 + t * 90) % 360}, 85%, ${28 + 24 * (Math.sin(t * 4 + i * 1.3 + j * 0.9) * 0.5 + 0.5)}%)`; g.fillRect(i * 8, j * 8, 7, 7); }
      pisteT.needsUpdate = true;
    });
    interactifs.push({ x: cx, z: cz - 4, l: 20, h: 1.6, p: 16, libelle: "💃 Piste de danse de l’île Laté : danser", action: "danser", portee: 11, y: Y });
    // la boule a facettes, les faisceaux
    const boule = mesh(new SphereGeometry(0.7, 14, 10), std("#F8FAFC", { metalness: 1, roughness: 0.12, emissive: "#6B7280", flatShading: true }), cx, Y + 8.2, cz - 4);
    animations.push((dt) => { boule.rotation.y += dt * 0.8; });
    const faisceaux = [];
    for (let k = 0; k < 7; k++) {
      const cone = new Mesh(new ConeGeometry(1.1, 9, 14, 1, true), new MeshBasicMaterial({ color: ["#22D3EE", "#F472B6", "#A3E635", "#FDE047", "#C084FC", "#FB7185", "#60A5FA"][k], transparent: true, opacity: 0.14, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
      cone.geometry.translate(0, -4.5, 0);
      cone.position.set(sx0 + 2 + k * 3, Y + 10.4, sz0 + 0.8);
      racine.add(cone);
      faisceaux.push(cone);
    }
    animations.push((dt, t) => { faisceaux.forEach((c, k) => { c.rotation.z = Math.sin(t * 0.9 + k * 1.3) * 0.7; c.rotation.x = 0.3 + Math.cos(t * 0.7 + k * 1.1) * 0.5; }); });
    // deux bars tiki : comptoir, toit de chaume, pilotis, bouteilles
    for (const dx of [-17, 17]) {
      const bx = cx + dx; const bz = cz + 9;
      B.boite("uni", bx - 3.2, bx + 3.2, Y, Y + 1.1, bz - 0.6, bz + 0.6, { couleur: hex("#7C4A21") });
      B.boite("uni", bx - 3.4, bx + 3.4, Y + 1.1, Y + 1.2, bz - 0.8, bz + 0.8, { couleur: hex("#D9B26A"), decor: true });
      for (const [px, pz] of [[-3.3, -1.2], [3.3, -1.2], [-3.3, 1.2], [3.3, 1.2]]) B.boite("uni", bx + px - 0.12, bx + px + 0.12, Y, Y + 3.2, bz + pz - 0.12, bz + pz + 0.12, { couleur: hex("#6B4423") });
      const toit = mesh(new ConeGeometry(5.4, 1.8, 4, 1), std("#B58A3C", { roughness: 1 }), bx, Y + 4.0, bz);
      toit.rotation.y = Math.PI / 4;
      for (let k = 0; k < 8; k++) B.boite("uni", bx - 2.8 + k * 0.7, bx - 2.6 + k * 0.7, Y + 1.2, Y + 1.7, bz - 0.35, bz - 0.15, { couleur: hex(["#14532D", "#7F1D1D", "#92400E", "#1E3A8A", "#D4A62A"][k % 5]), decor: true });
      murs.push({ x0: bx - 3.4, x1: bx + 3.4, z0: bz - 0.8, z1: bz + 0.8 });
      B.boite("lumineux", bx - 3.0, bx + 3.0, Y + 3.0, Y + 3.08, bz + 1.1, bz + 1.2, { couleur: hex("#FFD27A"), decor: true });
      for (let x = bx - 2.4; x <= bx + 2.5; x += 1.6) {
        mesh(new CylinderGeometry(0.22, 0.22, 0.08, 12), std("#D4A62A", { metalness: 0.7, roughness: 0.3 }), x, Y + 0.78, bz + 1.5);
        mesh(new CylinderGeometry(0.05, 0.05, 0.62, 8), std("#6B7280", { metalness: 0.8 }), x, Y + 0.47, bz + 1.5);
      }
      interactifs.push({ x: bx, z: bz + 2.5, l: 6.4, h: 1.6, p: 1.6, libelle: "🍹 Bar de l’île Laté : champagne, cocktails, gambas…", action: "bar", arg: { bar: "ile-late" }, portee: 2.8, y: Y });
    }
    // un feu de camp sur la plage sud
    {
      const fx = cx; const fz = cz + 30;
      for (let k = 0; k < 6; k++) { const b = mesh(new CylinderGeometry(0.12, 0.12, 1.6, 6), std("#4A2E14"), fx + Math.cos(k) * 0.5, 0.45, fz + Math.sin(k) * 0.5); b.rotation.z = Math.PI / 2; b.rotation.y = k; }
      const flamme = new Mesh(new ConeGeometry(0.6, 1.8, 8, 1, true), new MeshBasicMaterial({ color: "#FB923C", transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
      flamme.position.set(fx, 1.2, fz);
      racine.add(flamme);
      animations.push((dt, t) => { flamme.scale.set(1 + Math.sin(t * 9) * 0.12, 1 + Math.sin(t * 7 + 1) * 0.25, 1 + Math.cos(t * 8) * 0.12); });
      obstacles.push({ forme: "cercle", x: fx, z: fz, r: 1.2, h: 0.5 });
    }
    // des transats et des parasols en arc sur la plage
    for (let k = 0; k < 9; k++) {
      const a = Math.PI * (0.2 + k * 0.075);
      const x = cx + Math.cos(a) * 41; const z = cz + Math.sin(a) * 41;
      const h = V.hauteurIle(ile, x, z) ?? 0.2;
      const s = mesh(new BoxGeometry(0.8, 0.12, 1.9), std(["#F8FAFC", "#0EA5E9", "#F59E0B"][k % 3]), x, h + 0.35, z);
      s.rotation.y = -a + Math.PI / 2;
      const p = mesh(new ConeGeometry(1.5, 0.5, 10), std(["#EF4444", "#F59E0B", "#22C55E"][k % 3], { roughness: 0.8 }), x + 0.7, h + 2.2, z);
      mesh(new CylinderGeometry(0.03, 0.03, 2, 6), std("#E5E7EB"), x + 0.7, h + 1.1, z);
      void p;
      obstacles.push({ forme: "cercle", x, z, r: 0.7, h: 0.6 });
    }
    // l'arche d'accueil au bout du ponton
    for (const dz of [-3.4, 3.4]) B.boite("uni", 190 - 0.2, 190.2, 0.5, 5.2, 773 + dz - 0.2, 773 + dz + 0.2, { couleur: hex("#0B0B10"), decor: true });
    B.boite("uni", 189.8, 190.4, 5.0, 5.9, 769.4, 776.6, { couleur: hex("#0B0B10"), decor: true });
    B.boite("lumineux", 189.5, 189.6, 5.15, 5.75, 769.6, 776.4, { couleur: hex("#FBBF24"), decor: true });
    ajouterEnseigne("BIENVENUE SUR L’ÎLE LATÉ", "#0B0B10", "#FBBF24", 189.4, 5.4, 773, -Math.PI / 2, 6.8, 0.8, { neon: true });
    interactifs.push({ x: V.EMBARQUEMENTS.ile.x, z: V.EMBARQUEMENTS.ile.z, l: 3, h: 1.8, p: 3, libelle: "⛴️ Navettes pour le port (bateaux-taxis payants)", action: "navette", arg: { depart: "ile" }, portee: 3.2, y: 0.5 });
    // l'helipad
    {
      const hx = cx + 32; const hz = cz - 6; const hy = (V.hauteurIle(ile, hx, hz) ?? 0.3) + 0.04;
      const pad = new Mesh(new CircleGeometry(5, 32), new MeshBasicMaterial({ color: "#3F4756" }));
      pad.rotation.x = -Math.PI / 2; pad.position.set(hx, hy, hz); racine.add(pad);
      for (const [dx, dz, l, p] of [[-1.2, 0, 0.5, 3.4], [1.2, 0, 0.5, 3.4], [0, 0, 2.4, 0.5]]) { const m = new Mesh(new PlaneGeometry(l, p), new MeshBasicMaterial({ color: "#F8FAFC" })); m.rotation.x = -Math.PI / 2; m.position.set(hx + dx, hy + 0.01, hz + dz); racine.add(m); }
    }
    // des palmiers sur l'anneau d'herbe et de sable
    for (let k = 0; k < 22; k++) {
      const a = k * 0.286 + 0.3; const r = ile.rLand * (0.78 + 0.28 * ((k * 7) % 5) / 5);
      const x = cx + Math.cos(a) * r; const z = cz + Math.sin(a) * r;
      if (Math.hypot(x - 250, z - 833) < 6) continue;
      palmiers.push({ x, z, s: 0.8 + ((k * 3) % 5) / 10, rot: k, y: V.hauteurIle(ile, x, z) ?? 0.25 });
      obstacles.push({ forme: "cercle", x, z, r: 0.3 });
    }
    pieces.push({ ...V.lieu("ile-late"), couleur: "#FBBF24" });
  }

  // ---- l'ile aux Palmiers : une case, un hamac, des palmiers
  {
    const ile = V.ILES[1]; const cx = ile.cx; const cz = ile.cz;
    B.boite("uni", cx - 3, cx + 3, 0.6, 0.75, cz - 2.5, cz + 2.5, { couleur: hex("#C9A15B") });
    for (const [dx, dz] of [[-2.8, -2.3], [2.8, -2.3], [-2.8, 2.3], [2.8, 2.3]]) B.boite("uni", cx + dx - 0.1, cx + dx + 0.1, 0.0, 3.2, cz + dz - 0.1, cz + dz + 0.1, { couleur: hex("#6B4423") });
    const toit = mesh(new ConeGeometry(5, 1.8, 4, 1), std("#B58A3C", { roughness: 1 }), cx, 4.1, cz); toit.rotation.y = Math.PI / 4;
    murs.push({ x0: cx - 3, x1: cx + 3, z0: cz - 2.5, z1: cz + 2.5 });
    B.boite("uni", cx - 0.9, cx + 0.9, 1.4, 1.46, cz - 1.5, cz + 1.5, { couleur: hex("#F59E0B"), decor: true });      // le hamac
    interactifs.push({ x: cx, z: cz + 4, l: 4, h: 1.6, p: 1.6, libelle: "🌴 Se reposer au hamac (île aux Palmiers)", action: "asseoir", arg: { x: cx, z: cz + 4, rot: Math.PI, message: "Le hamac se balance doucement : on entend les vagues. Le calme absolu." }, portee: 2.6, y: 0.6 });
    for (let k = 0; k < 14; k++) {
      const a = k * 0.45; const r = ile.rLand * (0.55 + 0.4 * ((k * 5) % 7) / 7);
      const x = cx + Math.cos(a) * r; const z = cz + Math.sin(a) * r;
      if (Math.hypot(x - cx, z - cz) < 6) continue;
      palmiers.push({ x, z, s: 0.8 + ((k * 3) % 5) / 10, rot: k, y: V.hauteurIle(ile, x, z) ?? 0.25 });
      obstacles.push({ forme: "cercle", x, z, r: 0.3 });
    }
    // une pancarte au bout du ponton
    B.boite("uni", 76.4, 76.6, 0.5, 2.2, 949.6, 949.8, { couleur: hex("#6B4423"), decor: true });
    ajouterEnseigne("🌴 ÎLE AUX PALMIERS", "#14532D", "#FDE68A", 76.5, 2.0, 950.5, Math.PI / 2, 3.4, 0.6);
    pieces.push({ ...V.lieu("ile-palmes"), couleur: "#16A34A" });
  }

  // ---- le rocher du phare : une tour blanche et rouge, un feu tournant la nuit
  {
    const ile = V.ILES[2]; const cx = ile.cx; const cz = ile.cz;
    const tour = new Group();
    mesh(new CylinderGeometry(1.9, 2.5, 4, 14), std("#F8FAFC"), 0, 2, 0, tour);
    mesh(new CylinderGeometry(1.6, 1.9, 4, 14), std("#DC2626"), 0, 6, 0, tour);
    mesh(new CylinderGeometry(1.3, 1.6, 4, 14), std("#F8FAFC"), 0, 10, 0, tour);
    mesh(new CylinderGeometry(1.0, 1.3, 2.4, 14), std("#DC2626"), 0, 13.2, 0, tour);
    mesh(new CylinderGeometry(0.95, 0.95, 1.4, 12), new MeshStandardMaterial({ color: "#FFF1B0", emissive: "#FFD54A", emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }), 0, 15.1, 0, tour);
    mesh(new ConeGeometry(1.3, 1.3, 12), std("#1F2937"), 0, 16.5, 0, tour);
    tour.position.set(cx, 3.8, cz);
    racine.add(tour);
    obstacles.push({ forme: "cercle", x: cx, z: cz, r: 2.7 });
    const faisceau = new Mesh(new ConeGeometry(4, 90, 14, 1, true), new MeshBasicMaterial({ color: "#FFF1B0", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    faisceau.geometry.translate(0, 45, 0);
    faisceau.geometry.rotateX(Math.PI / 2);
    faisceau.position.set(cx, 19, cz);
    racine.add(faisceau);
    animations.push((dt, t) => { faisceau.rotation.y = t * 0.8; faisceau.material.opacity = nuit.v * 0.32; });
  }

  // ---------------------------------------------------------------- le feu d'artifice (la nuit de la fete, au-dessus de l'ile Laté)
  const NB = 520;
  const fPos = new Float32Array(NB * 3); const fCol = new Float32Array(NB * 3);
  const fGeo = new BufferGeometry();
  fGeo.setAttribute("position", new BufferAttribute(fPos, 3));
  fGeo.setAttribute("color", new BufferAttribute(fCol, 3));
  const feu = new Points(fGeo, new PointsMaterial({ size: 1.4, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true }));
  feu.frustumCulled = false;
  feu.visible = false;
  racine.add(feu);
  const parts = Array.from({ length: NB }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, vie: 0, c: new Color() }));
  let prochain = 0; let kp = 0;
  const etatFete = () => (typeof window !== "undefined" && window.__feteForcee) || Evt.phaseFete(Date.now()) === "encours";
  animations.push((dt, t) => {
    const actif = etatFete() && nuit.v > 0.15;
    feu.visible = actif || parts.some((p) => p.vie > 0);
    if (actif && t > prochain) {
      prochain = t + 1.1 + Math.random() * 1.4;
      const ile = V.ILES[0];
      const bx = ile.cx + (Math.random() - 0.5) * 50; const bz = ile.cz + (Math.random() - 0.5) * 40; const by = 26 + Math.random() * 16;
      const c = new Color().setHSL(Math.random(), 0.95, 0.6);
      for (let i = 0; i < 90; i++) {
        const p = parts[kp = (kp + 1) % NB];
        const u = Math.random() * Math.PI * 2; const v = Math.acos(2 * Math.random() - 1); const sp = 8 + Math.random() * 7;
        p.x = bx; p.y = by; p.z = bz; p.vx = Math.sin(v) * Math.cos(u) * sp; p.vy = Math.cos(v) * sp; p.vz = Math.sin(v) * Math.sin(u) * sp; p.vie = 1.8 + Math.random() * 0.8; p.c.copy(c);
      }
    }
    for (let i = 0; i < NB; i++) {
      const p = parts[i];
      if (p.vie > 0) { p.vie -= dt; p.vy -= 6 * dt; p.vx *= 1 - 0.7 * dt; p.vz *= 1 - 0.7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
      const k = Math.max(0, p.vie) / 2.2;
      fPos[i * 3] = p.x; fPos[i * 3 + 1] = p.vie > 0 ? p.y : -99; fPos[i * 3 + 2] = p.z;
      fCol[i * 3] = p.c.r * k; fCol[i * 3 + 1] = p.c.g * k; fCol[i * 3 + 2] = p.c.b * k;
    }
    fGeo.attributes.position.needsUpdate = true; fGeo.attributes.color.needsUpdate = true;
  });

  // ---- l'aeroport (voir aeroport.js) : un souci de dessin ne doit jamais empecher la ville de s'ouvrir
  try { construireAeroport({ B, hex, murs, interactifs, pieces, ajouterEnseigne }); } catch (e) { console.error("aeroport", e); }
  // ---- les departs de voyage au centre : aerogare, gare maritime, peage (voir voyages-ville.js)
  try { construireVoyages({ B, hex, murs, interactifs, pieces, ajouterEnseigne }); } catch (e) { console.error("voyages", e); }

  // ---------------------------------------------------------------- ce que les collisions doivent savoir (coordonnees locales)
  const rect = (r) => ({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 });
  const penteFond = (a, b) => ({ type: "pente", x: (a + b) / 2, z: V.RIVAGE + LONG_FOND / 2, rot: -Math.PI / 2, l: LONG_FOND, p: b - a, h0: H_RIVAGE, h1: H_FOND });
  return {
    rampes: [
      penteFond(33, 58), penteFond(112, 440),
      ...V.ILES.map((i) => ({ type: "ile", x: i.cx, z: i.cz, rLand: i.rLand, rSand: i.rSand, pic: i.pic, plateau: i.id === "ile-late" ? 22 : 0 })),
      ...V.PONTONS.map((p) => ({ type: "estrade", x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, rot: 0, l: p.x1 - p.x0, p: p.z1 - p.z0, h: p.h })),
    ],
    eaux: [{ x0: V.LOCAL.x0, x1: V.LOCAL.x1, z0: V.SUD_VILLE, z1: V.LOCAL.z1 }],
    pasEau: [{ x0: 33, x1: V.CHENAL.x0, z0: V.SUD_VILLE, z1: V.RIVAGE }, { x0: V.CHENAL.x1, x1: V.LOCAL.x1, z0: V.SUD_VILLE, z1: V.RIVAGE }, ...V.PONTONS.map(rect)],
    maj(dt, t) { for (const a of animations) a(dt, t); },
    nuiter(n) { nuit.v = n; },
  };
}
