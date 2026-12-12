// Les ecrans et panneaux de la villa : qui est la (hall), les realisations (salon des projets), les
// champions (salle de jeux), les ateliers, le TP reseau, le salon VIP, le pavillon prive, l'espace
// Auriol, la plaque du createur (atelier IA), le totem « Ou aller ? ». Tout texte passe par ecrire()
// ou paragraphe() : il retrecit ou se coupe, il ne deborde JAMAIS de l'ecran.
import { nomVilleActive as NV } from "./ville-active.js";
import { h } from "./interface.js";
import { ecrire, MONO, paragraphe, POLICE } from "./monde.js";

export const REALISATIONS = [
  { titre: `Grand Prix de ${NV()}`, ligne: "Course des quatre quartiers", detail: "Chaque saison, les meilleurs pilotes de la ville se retrouvent sur le circuit du port.", couleur: "#FBBF24" },
  { titre: "Tournoi des Horizons", ligne: "Sport et jeux de table", detail: "Foot, basket, tennis, échecs et dames : le tournoi annuel de l’Institut Horizon.", couleur: "#FBBF24" },
  { titre: "Fête de la Lagune", ligne: "Musique, danse et feux d’artifice", detail: "Une soirée pour toute la ville au bord de la lagune d’Azur.", couleur: "#34D399" },
  { titre: "Marché des créateurs", ligne: "Les boutiques des habitants", detail: "Chaque joueur peut ouvrir son commerce et le faire connaître.", couleur: "#2D9CF6" },
  { titre: "Bibliothèque des savoirs", ligne: "Apprendre en jouant", detail: "Quiz et défis pour gagner de l’argent du jeu et de l’expérience.", couleur: "#2D9CF6" },
  { titre: "Cité verte", ligne: "Un quartier pour les familles", detail: "Maisons, jardins et pistes cyclables au nord de la ville.", couleur: "#A78BFA" },
];

// L'espace du Fondateur : un personnage imaginaire (aucune personne reelle). L'administrateur peut publier sa propre vision.
export const AURIOL = {
  nom: "Le Fondateur",
  titre: `Fondateur et maire de ${NV()}`,
  qui: `Personnage imaginaire du jeu : ancien ingénieur du port devenu maire, il a imaginé ${NV()} comme une ville où chacun peut vivre, travailler, créer son entreprise et s’amuser.`,
  parcours: [
    ["Jeunesse", `Grandit près du port de ${NV()}.`],
    ["Ingénieur", "Dirige les travaux du pont des Mouettes."],
    ["Maire", "Élu à la tête de la ville."],
    ["Aujourd’hui", "Veille sur la ville et ses habitants."],
  ],
  vision: `Faire de ${NV()} une ville où chaque habitant apprend, travaille, joue et construit sa vie à son rythme, dans le respect des autres.`,
  liens: [],
};

const minutes = (ms) => { const s = ms / 1000; return s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, "0")} s` : `${s.toFixed(2)} s`; };

// Une seule demande a la fois pour tous les ecrans, gardee une minute ; apres un echec, on attend
// 30 s avant de redemander (sinon chaque ecran relance sa demande toutes les 5 s).
let classements = null;
let dernierChargement = 0;
let enCours = null;
async function lireClassements(moteur, forcer = false) {
  const age = Date.now() - dernierChargement;
  if (enCours) return enCours;
  if (!forcer && (classements ? age < 60000 : age < 30000)) return classements;
  enCours = moteur.api("/api/villa/classements").then((r) => {
    dernierChargement = Date.now();
    if (r.ok) classements = r;
    return classements;
  }).finally(() => { enCours = null; });
  return enCours;
}

// La vision publiee depuis le panneau du Fondateur, sinon celle qu'il a validee.
const texteVision = (t) => t?.vision || AURIOL.vision;

let textesAuriol = null;
export async function lireAuriol(moteur, forcer = false) {
  if (textesAuriol && !forcer) return textesAuriol;
  const r = await moteur.api("/api/villa/auriol");
  textesAuriol = r.ok ? r : { vision: null };
  return textesAuriol;
}

function titre(g, texte, l, couleur = "#8FCBFF") {
  g.fillStyle = couleur;
  ecrire(g, texte, 46, 78, l - 92, 50, 800);
  g.fillStyle = "rgba(143, 203, 255, 0.35)";
  g.fillRect(46, 98, l - 92, 3);
}

function lignes(g, liste, x, y, largeur, vide, pas = 50) {
  if (!liste.length) {
    g.fillStyle = "#B7CBE2";
    paragraphe(g, vide, x, y, largeur, 40, 3);
    return;
  }
  liste.forEach(([gauche, droite], i) => {
    const yy = y + i * pas;
    g.textAlign = "left";
    g.fillStyle = i === 0 ? "#FFD479" : "#EAF3FC";
    ecrire(g, `${i + 1}. ${gauche}`, x, yy, largeur * 0.68, 34, 600);
    g.textAlign = "right";
    g.fillStyle = "#8FCBFF";
    ecrire(g, droite, x + largeur, yy, largeur * 0.3, 30, 700, MONO);
  });
  g.textAlign = "left";
}

export async function dessinerEcrans(moteur) {
  const e = moteur.monde.ecrans;
  // ---- hall : qui est dans la villa
  if (e.presents) {
    const maj = () => e.presents.dessiner((g, l, hh) => {
      const noms = [{ nom: moteur.moi.nom, admin: moteur.estAdmin }, ...[...moteur.joueurs.values()].map((j) => ({ nom: j.nom, admin: j.role === "admin" }))];
      noms.sort((a, b) => Number(b.admin) - Number(a.admin));
      titre(g, `Dans la villa : ${noms.length} ${noms.length > 1 ? "personnes" : "personne"}`, l);
      const parColonne = Math.max(1, Math.floor((hh - 190) / 50));
      noms.slice(0, parColonne * 2).forEach((n, i) => {
        g.fillStyle = n.admin ? "#FFD479" : "#EAF3FC";
        ecrire(g, `${n.admin ? "👑" : "●"} ${n.nom}`, 46 + Math.floor(i / parColonne) * 480, 160 + (i % parColonne) * 50, 440, 34, 600);
      });
      if (noms.length > parColonne * 2) { g.fillStyle = "#B7CBE2"; ecrire(g, `… et ${noms.length - parColonne * 2} autres`, 46, hh - 26, l - 92, 28, 600); }
    });
    maj();
    setInterval(maj, 5000);
  }
  // ---- salon des projets : les realisations, une par une
  if (e.realisations) {
    let k = 0;
    const maj = () => e.realisations.dessiner((g, l, hh) => {
      const r = REALISATIONS[k % REALISATIONS.length];
      g.fillStyle = r.couleur;
      g.fillRect(0, 0, 14, hh);
      g.fillStyle = "#8FCBFF";
      ecrire(g, "LIBERTIA  ·  les temps forts de la ville", 46, 70, l - 92, 30, 700, MONO);
      g.fillStyle = "#FFFFFF";
      ecrire(g, r.titre, 46, 180, l - 92, 66, 800);
      g.fillStyle = r.couleur;
      ecrire(g, r.ligne, 46, 250, l - 92, 40, 700);
      g.fillStyle = "#CFE4FA";
      g.font = `500 32px ${POLICE}`;
      paragraphe(g, r.detail, 46, 320, l - 92, 44, Math.max(1, Math.floor((hh - 380) / 44)));
      g.fillStyle = "#B7CBE2";
      g.textAlign = "right";
      ecrire(g, `${(k % REALISATIONS.length) + 1} / ${REALISATIONS.length}`, l - 40, hh - 30, 200, 26, 600);
      k++;
    });
    maj();
    setInterval(maj, 7000);
  }
  // ---- salle de jeux : les champions (plusieurs pages qui tournent)
  if (e.jeux) {
    let page = 0;
    const maj = async () => {
      const c = await lireClassements(moteur);
      const pages = [
        ["Rubik’s cube", (c?.rubik || []).slice(0, 4).map((x) => [x.nom, minutes(x.temps_ms)])],
        ["Échecs", (c?.echecs || []).slice(0, 4).map((x) => [x.nom, `${x.victoires} v.`])],
        ["Dames internationales", (c?.dames || []).slice(0, 4).map((x) => [x.nom, `${x.victoires} v.`])],
        ...["p4", "ludo", "cartes", "quartiers", "combat", "mime", "serpent-duel"].map((j) => [NOMS_JEUX[j], (c?.victoires?.[j] || []).slice(0, 4).map((x) => [x.nom, `${x.victoires} v.`])]),
        ["Concours de basket", (c?.scores?.basket || []).slice(0, 4).map((x) => [x.nom, `${x.valeur} paniers`])],
        ["Borne d’arcade", [...(c?.scores?.serpent || []).slice(0, 2).map((x) => [`Serpent · ${x.nom}`, `${x.valeur}`]), ...(c?.scores?.briques || []).slice(0, 2).map((x) => [`Briques · ${x.nom}`, `${x.valeur}`])]],
      ];
      const [nom, liste] = pages[page % pages.length];
      page++;
      e.jeux.dessiner((g, l, hh) => {
        titre(g, `Champions · ${nom}`, l, "#FFD479");
        lignes(g, liste, 46, 170, l - 92, "Personne encore : à vous de jouer !", Math.min(50, (hh - 190) / 4));
      });
    };
    maj();
    setInterval(maj, 8000);
  }
  // ---- TP reseau : le schema du montage
  if (e.reseau) e.reseau.dessiner((g, l, hh) => {
    titre(g, "TP réseau : relier deux réseaux par un routeur", l, "#22D3EE");
    const y = hh * 0.55;
    const boites = [["PC1", "192.168.1.10/24", 90], ["SW1", "switch", 280], ["R1", "routeur", 512], ["SW2", "switch", 744], ["PC2", "192.168.2.10/24", 934]];
    g.strokeStyle = "#22D3EE";
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(90, y);
    g.lineTo(934, y);
    g.stroke();
    for (const [n, sous, x] of boites) {
      g.fillStyle = n === "R1" ? "#0E7490" : "#12304F";
      g.fillRect(x - 78, y - 50, 156, 100);
      g.strokeStyle = "#8FE9F8";
      g.lineWidth = 3;
      g.strokeRect(x - 78, y - 50, 156, 100);
      g.textAlign = "center";
      g.fillStyle = "#FFFFFF";
      ecrire(g, n, x, y + 2, 140, 40, 800);
      g.fillStyle = "#B7E9F4";
      ecrire(g, sous, x, y + 36, 146, 22, 600, MONO);
    }
    g.textAlign = "left";
    g.fillStyle = "#CFE4FA";
    g.font = `500 28px ${POLICE}`;
    paragraphe(g, "Asseyez-vous à une paillasse : configurez les PC et le routeur en lignes de commande, puis faites un ping de PC1 vers PC2.", 46, 150, l - 92, 36, 2);
  });
  // ---- pavillon prive
  if (e.prive) e.prive.dessiner((g, l, hh) => {
    g.fillStyle = "#1A1408";
    g.fillRect(0, 0, l, hh);
    g.textAlign = "center";
    g.fillStyle = "#FFD479";
    ecrire(g, "Pavillon privé du Fondateur", l / 2, hh * 0.42, l - 80, 72, 800);
    g.fillStyle = "#F4E2B0";
    ecrire(g, "Sur invitation du président", l / 2, hh * 0.62, l - 80, 40, 600);
  });
  // ---- plaque du createur (atelier IA et automatisation)
  if (e.createur) e.createur.dessiner((g, l, hh) => {
    g.fillStyle = "#1B1406";
    g.fillRect(0, 0, l, hh);
    g.strokeStyle = "#D4AF37";
    g.lineWidth = 10;
    g.strokeRect(18, 18, l - 36, hh - 36);
    g.textAlign = "center";
    g.fillStyle = "#D4AF37";
    ecrire(g, "Cette ville imaginaire a été fondée par", l / 2, hh * 0.3, l - 120, 34, 600);
    g.fillStyle = "#FFF4D6";
    ecrire(g, "Le Fondateur", l / 2, hh * 0.52, l - 120, 84, 800);
    g.fillStyle = "#D4AF37";
    ecrire(g, `Fondateur et maire de ${NV()}`, l / 2, hh * 0.7, l - 120, 36, 700);
    g.fillStyle = "#BFA66A";
    ecrire(g, `Bienvenue à ${NV()}`, l / 2, hh * 0.84, l - 120, 26, 600, MONO);
  });
  // ---- totem du hall : ou aller ?
  if (e.totem) e.totem.dessiner((g, l, hh) => {
    g.fillStyle = "#0D2240";
    g.fillRect(0, 0, l, hh);
    g.textAlign = "left";
    g.fillStyle = "#8FCBFF";
    ecrire(g, "Où aller ?", 40, 110, l - 80, 96, 800);
    const liste = ["↑ Patio · Salon VIP", "← Jeux · Projets · Sport · ML", "← Mobile · Cyber · IoT", "→ Danse · Dojo · IA", "→ TP réseau · Web", "→ Espace du Fondateur", "↓ Piscine · Basket · Foot", "↓ Skatepark · Feu de camp"];
    liste.forEach((t, i) => { g.fillStyle = "#EAF3FC"; ecrire(g, t, 40, 250 + i * 150, l - 80, 64, 700); });
  });
  // ---- borne du salon VIP
  if (e.terminal) e.terminal.dessiner((g, l, hh) => {
    g.fillStyle = "#140E02";
    g.fillRect(0, 0, l, hh);
    g.textAlign = "center";
    g.fillStyle = "#FFD479";
    ecrire(g, "Énigmes VIP", l / 2, hh * 0.45, l - 60, 150, 800);
    g.fillStyle = "#F4E2B0";
    ecrire(g, "Résolvez-les pour entrer", l / 2, hh * 0.78, l - 60, 70, 600);
  });
  // ---- espace du Fondateur : quatre grands panneaux
  dessinerAuriol(moteur);
  // ---- salon VIP : les membres VIP
  if (e.vip) {
    const maj = async () => {
      const r = await moteur.api("/api/villa/vip?liste=1");
      e.vip.dessiner((g, l, hh) => {
        g.fillStyle = "#1A0A10";
        g.fillRect(0, 0, l, hh);
        titre(g, "Les membres VIP", l, "#FFD479");
        const noms = r.ok ? r.membres || [] : [];
        lignes(g, noms.slice(0, Math.floor((hh - 190) / 50)).map((m) => [m.nom, m.le || ""]), 46, 170, l - 92, "Les premiers à résoudre les trois énigmes auront leur nom ici.");
      });
    };
    maj();
    setInterval(maj, 120000);
  }
}

async function dessinerAuriol(moteur) {
  const e = moteur.monde.ecrans;
  const t = await lireAuriol(moteur);
  const fond = (g, l, hh) => {
    const d = g.createLinearGradient(0, 0, 0, hh);
    d.addColorStop(0, "#1C1608");
    d.addColorStop(1, "#0C0A04");
    g.fillStyle = d;
    g.fillRect(0, 0, l, hh);
    g.fillStyle = "#D4AF37";
    g.fillRect(0, 0, l, 10);
  };
  e["auriol:qui"]?.dessiner((g, l, hh) => {
    fond(g, l, hh);
    g.fillStyle = "#FFD479";
    ecrire(g, AURIOL.nom, 46, 110, l - 92, 80, 800);
    g.fillStyle = "#F4E2B0";
    ecrire(g, AURIOL.titre, 46, 170, l - 92, 38, 700);
    g.fillStyle = "#EDE3C8";
    g.font = `500 30px ${POLICE}`;
    paragraphe(g, AURIOL.qui, 46, 250, l - 92, 42, Math.floor((hh - 280) / 42));
  });
  e["auriol:parcours"]?.dessiner((g, l, hh) => {
    fond(g, l, hh);
    g.fillStyle = "#FFD479";
    ecrire(g, "Mon parcours", 46, 90, l - 92, 56, 800);
    const pas = Math.min(84, (hh - 140) / AURIOL.parcours.length);
    AURIOL.parcours.forEach(([quand, quoi], i) => {
      const y = 160 + i * pas;
      g.fillStyle = "#D4AF37";
      g.beginPath();
      g.arc(60, y - 10, 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#FFD479";
      ecrire(g, quand, 84, y, 220, 26, 800);
      g.fillStyle = "#EDE3C8";
      ecrire(g, quoi, 300, y, l - 340, 26, 500);
    });
  });
  e["auriol:vision"]?.dessiner((g, l, hh) => {
    fond(g, l, hh);
    g.fillStyle = "#FFD479";
    ecrire(g, "Ma vision pour l’année 2026-2027", 46, 96, l - 92, 56, 800);
    g.fillStyle = "#EDE3C8";
    g.font = `500 32px ${POLICE}`;
    paragraphe(g, texteVision(t), 46, 180, l - 92, 44, Math.floor((hh - 200) / 44));
  });
  e["auriol:liens"]?.dessiner((g, l, hh) => {
    fond(g, l, hh);
    g.fillStyle = "#FFD479";
    ecrire(g, "Me retrouver", 46, 90, l - 92, 56, 800);
    const pas = Math.min(76, (hh - 140) / AURIOL.liens.length);
    AURIOL.liens.forEach(([nom, , court], i) => {
      const y = 160 + i * pas;
      g.fillStyle = "#F4E2B0";
      ecrire(g, nom, 46, y, 380, 28, 700);
      g.fillStyle = "#8FCBFF";
      ecrire(g, court, 440, y, l - 486, 26, 600, MONO);
    });
    g.fillStyle = "#CDBF96";
    ecrire(g, "Touchez un panneau pour ouvrir les liens.", 46, hh - 30, l - 92, 24, 600);
  });
}

export const NOMS_JEUX = { p4: "Puissance 4", ludo: "Ludo", cartes: "Huit américain", quartiers: `Les Quartiers de ${NV()}`, combat: "Combat au ring", mime: "Devine mon mime", "serpent-duel": "Serpent à deux", course: "Course au circuit", "foot-match": "Mini-foot (matchs)", "basket-match": "Basket (matchs)" };

// En entrant dans un atelier : son grand ecran montre ses meilleurs chercheurs.
export async function ecranAtelier(moteur, section) {
  const e = moteur.monde.ecrans[`classement:${section}`];
  if (!e) return;
  const c = await lireClassements(moteur, true);
  const noms = { cybersecurite: "Cybersécurité", iot: "IoT", "dev-web": "Développement web", "dev-mobile": "Développement mobile", "ia-automatisation": "IA et automatisation", "machine-learning": "Machine Learning" };
  const couleurs = { cybersecurite: "#34D399", iot: "#FBBF24", "dev-web": "#2D9CF6", "dev-mobile": "#A78BFA", "ia-automatisation": "#FB7185", "machine-learning": "#22D3EE" };
  e.dessiner((g, l, hh) => {
    titre(g, `Atelier ${noms[section]}`, l, couleurs[section]);
    g.fillStyle = "#B7CBE2";
    ecrire(g, "Les meilleurs chercheurs de défis", 46, 150, l - 92, 30, 600);
    lignes(g, (c?.defis?.[section] || []).slice(0, Math.floor((hh - 250) / 50)).map((x) => [x.nom, `${x.points} pts`]), 46, 210, l - 92, "Personne n’a encore résolu de défi ici. Soyez le premier !");
    g.fillStyle = "#8FCBFF";
    ecrire(g, "Asseyez-vous à un poste pour jouer.", 46, hh - 26, l - 92, 26, 600);
  });
}

export async function ouvrirClassements(moteur) {
  const c = await lireClassements(moteur, true);
  if (!c) return moteur.ui.toast("Classements indisponibles.");
  const bloc = (titreBloc, liste, vide) => [h("h3", { texte: titreBloc }), liste.length
    ? h("ol", { class: "classement" }, ...liste.map(([a, b]) => h("li", {}, h("span", { texte: a }), h("span", { texte: b }))))
    : h("p", { texte: vide })];
  const v = (j) => (c.victoires?.[j] || []).map((x) => [x.nom, String(x.victoires)]);
  moteur.ui.ouvrirPanneau("Classements de la villa", h("div", {},
    ...bloc("Rubik’s cube (meilleur temps)", c.rubik.map((x) => [x.nom, minutes(x.temps_ms)]), "Aucun temps encore : le cube est dans la salle de jeux."),
    ...bloc("Défis des ateliers (tous ateliers)", c.defis_general.map((x) => [x.nom, `${x.points} pts`]), "Aucun défi résolu pour l’instant."),
    ...bloc("Échecs (victoires)", c.echecs.map((x) => [x.nom, String(x.victoires)]), "Aucune partie terminée."),
    ...bloc("Dames internationales (victoires)", c.dames.map((x) => [x.nom, String(x.victoires)]), "Aucune partie terminée."),
    ...(c.saison ? [h("h2", { texte: `Saison ${new Date(`${c.saison.mois}-01T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}` }), ...bloc("Mini-foot : victoires du mois", c.saison.foot.map((x) => [x.nom, String(x.victoires)]), "Aucun match gagné ce mois-ci."), ...bloc("Basket : victoires du mois", c.saison.basket.map((x) => [x.nom, String(x.victoires)]), "Aucun match gagné ce mois-ci.")] : []),
    ...["foot-match", "basket-match", "p4", "ludo", "cartes", "quartiers", "combat", "mime", "serpent-duel", "course"].flatMap((j) => bloc(`${NOMS_JEUX[j]} (victoires)`, v(j), "Personne encore.")),

    ...bloc("Concours de basket (points, 30 au plus)", (c.scores?.basket || []).map((x) => [x.nom, `${x.valeur} pts`]), "Aucun concours encore."),
    ...bloc("Défi de tirs au foot (points, 30 au plus)", (c.scores?.foot || []).map((x) => [x.nom, `${x.valeur} pts`]), "Aucun défi encore."),
    ...bloc("Boxe : entraînement solo (points)", (c.scores?.boxe || []).map((x) => [x.nom, `${x.valeur} pts`]), "Personne ne s’est encore entraîné."),
    ...["voiture", "moto"].flatMap((v) => bloc(`Circuit : contre-la-montre en ${v} (3 tours)`, (c.scores?.[`course-${v}`] || []).map((x) => [x.nom, `${Math.floor(x.valeur / 60000)}:${String(((x.valeur % 60000) / 1000).toFixed(2)).padStart(5, "0").replace(".", ",")}`]), "Aucun temps encore.")),
    ...bloc("Skatepark (meilleure session)", (c.scores?.skate || []).map((x) => [x.nom, `${Number(x.valeur).toLocaleString("fr-FR")} pts`]), "Personne n’a encore roulé."),
    ...bloc("Arcade : Serpent", (c.scores?.serpent || []).map((x) => [x.nom, String(x.valeur)]), "Aucun score."),
    ...bloc("Arcade : Briques", (c.scores?.briques || []).map((x) => [x.nom, String(x.valeur)]), "Aucun score."),
    ...bloc("Arcade : 2048", (c.scores?.["2048"] || []).map((x) => [x.nom, String(x.valeur)]), "Aucun score."),
    ...bloc("Arcade : Memory", (c.scores?.memory || []).map((x) => [x.nom, String(x.valeur)]), "Aucun score."),
    ...bloc("Arcade : Blocs", (c.scores?.blocs || []).map((x) => [x.nom, String(x.valeur)]), "Aucun score."),
    ...bloc("Arcade : Démineur", (c.scores?.demineur || []).map((x) => [x.nom, String(x.valeur)]), "Aucun score."),
    ...bloc("TP réseau réussis", (c.scores?.["tp-reseau"] || []).map((x) => [x.nom, `${x.valeur} TP`]), "Personne encore.")));
}

export function ouvrirRealisations(moteur) {
  moteur.ui.ouvrirPanneau("Les temps forts de la ville", h("div", {},
    h("ul", { class: "liste" }, ...REALISATIONS.map((r) => h("li", { class: "defi", style: { "--c": r.couleur } },
      h("div", {}, h("b", { texte: r.titre }), h("br"), h("small", { texte: `${r.ligne}. ${r.detail}` }))))),
    h("p", { class: "rangee" }, h("button", { class: "b b-plein", type: "button", texte: "Crédits de Libertia", onclick: () => moteur.ouvrirModule("credits") }))));
}

// L'espace du Fondateur en grand (liens cliquables), et pour Auriol lui-meme : ecrire sa vision.
export async function ouvrirAuriol(moteur) {
  const t = await lireAuriol(moteur, true);
  const corps = h("div", { class: "auriol" },
    h("p", { class: "auriol-titre" }, h("b", { texte: AURIOL.nom }), " — ", AURIOL.titre),
    h("p", { texte: AURIOL.qui }),
    h("h3", { texte: "Parcours" }),
    h("ul", { class: "liste" }, ...AURIOL.parcours.map(([q, t2]) => h("li", {}, h("b", { texte: `${q} · ` }), t2))),
    h("h3", { texte: "Vision pour l’année 2026-2027" }),
    h("p", { texte: texteVision(t) }),
    h("h3", { texte: "Me retrouver" }),
    h("ul", { class: "liens" }, ...AURIOL.liens.map(([nom, url]) => h("li", {}, h("a", { href: url, target: "_blank", rel: "noopener", texte: nom })))));
  if (moteur.estAdmin) {
    const zone = h("textarea", { rows: "6", maxlength: "900", "aria-label": "Votre vision" });
    zone.value = texteVision(t);
    corps.append(h("h3", { texte: "Réservé au Fondateur : modifier ma vision" }), zone,
      h("p", { class: "rangee" }, h("button", {
        class: "b b-plein", type: "button", texte: "Publier ma vision",
        onclick: async () => {
          const r = await moteur.api("/api/villa/auriol", { method: "POST", body: JSON.stringify({ vision: zone.value }) });
          moteur.ui.toast(r.ok ? "Vision publiée." : r.message || "Impossible pour l’instant.");
          if (r.ok) { await lireAuriol(moteur, true); dessinerAuriol(moteur); }
        },
      })));
  }
  moteur.ui.ouvrirPanneau("Espace du Fondateur", corps);
}
