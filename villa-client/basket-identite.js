// L'identite du basket du Palais des sports : deux equipes INVENTEES (noms, couleurs, blasons dessines par le code), pour que
// le match ait l'air d'une vraie affiche. Aucune equipe, aucun club ni aucun joueur reel : tout est imagine pour Soleras.
// Le serveur ne connait que « cote 0 / cote 1 » (Nord / Sud) : l'identite n'est qu'un habillage cote client.

// Les couleurs restent celles des chasubles (Nord ambre, Sud violet) : on reconnait les equipes sur le terrain.
const PALAIS = [
  { nom: "Lions de Soléra", court: "Lions", sigle: "LDS", couleur: "#F59E0B", sombre: "#78350F", motif: "soleil" },
  { nom: "Panthères du Port", court: "Panthères", sigle: "PDP", couleur: "#7C3AED", sombre: "#2E1065", motif: "vague" },
];
const VILLA = [{ nom: "Nord", court: "Nord", sigle: "NOR", couleur: "#F59E0B", sombre: "#78350F", motif: null }, { nom: "Sud", court: "Sud", sigle: "SUD", couleur: "#7C3AED", sombre: "#2E1065", motif: null }];

// site « ville » = le Palais des sports ; « villa » = le terrain de la maison (equipes Nord / Sud, sans blason)
export const identite = (site) => (site === "ville" ? PALAIS : VILLA);

// Dessine le blason (un ecu, un motif, le sigle) dans un carre de taille t en (x, y) du contexte 2D g.
export function dessinerBlason(g, eq, x, y, t) {
  g.save();
  g.translate(x, y);
  g.scale(t / 100, t / 100);
  const ecu = () => { g.beginPath(); g.moveTo(8, 6); g.lineTo(92, 6); g.lineTo(92, 52); g.bezierCurveTo(92, 78, 68, 90, 50, 98); g.bezierCurveTo(32, 90, 8, 78, 8, 52); g.closePath(); };
  ecu();
  g.fillStyle = eq.sombre;
  g.fill();
  g.save();
  ecu();
  g.clip();
  g.fillStyle = eq.couleur;
  g.fillRect(8, 6, 84, 30);                                 // le chef de l'ecu
  if (eq.motif === "soleil") {
    g.strokeStyle = eq.couleur; g.lineWidth = 4; g.lineCap = "round";
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(50 + Math.cos(a) * 17, 62 + Math.sin(a) * 17); g.lineTo(50 + Math.cos(a) * 26, 62 + Math.sin(a) * 26); g.stroke(); }
    g.fillStyle = "#FDE68A"; g.beginPath(); g.arc(50, 62, 13, 0, Math.PI * 2); g.fill();
  } else if (eq.motif === "vague") {
    g.strokeStyle = eq.couleur; g.lineWidth = 6; g.lineCap = "round";
    for (const dy of [0, 14, 28]) { g.beginPath(); g.moveTo(14, 56 + dy); g.bezierCurveTo(30, 44 + dy, 40, 68 + dy, 50, 56 + dy); g.bezierCurveTo(60, 44 + dy, 70, 68 + dy, 86, 56 + dy); g.stroke(); }
  } else {
    g.fillStyle = eq.couleur; g.beginPath(); g.arc(50, 62, 15, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  ecu();
  g.lineWidth = 5;
  g.strokeStyle = "#F8FAFC";
  g.stroke();
  g.fillStyle = eq.sombre;
  g.font = "bold 22px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(eq.sigle, 50, 22);
  g.restore();
}

// Le blason sous forme d'image (pour l'ecran de presentation et les menus).
export function blasonCanvas(eq, taille = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = taille;
  dessinerBlason(c.getContext("2d"), eq, 0, 0, taille);
  return c;
}
