// Editeur d'avatar : la camera vient face a l'avatar et chaque choix se voit tout de suite.
// Les choix sont ranges par onglets (corps, visage, cheveux, tenue, accessoires, personnages) ; « Au hasard » en tire un.
import { avatarAuHasard, COULEURS_TENUE } from "../lib/villa.js";
import { creerAvatar } from "./avatar.js";
import { contenuGardeRobe, enregistrerAvatar } from "./garderobe.js";
import { h } from "./interface.js";

// Les noms affiches, dans l'ordre ou on les propose.
const NOMS = {
  genre: { homme: "Homme", femme: "Femme" },
  taille: { petite: "Petite", moyenne: "Moyenne", grande: "Grande" },
  corpulence: { mince: "Mince", normale: "Normale", sportive: "Sportive", forte: "Forte" },
  sourcils: { fins: "Fins", normaux: "Normaux", epais: "Épais" },
  barbe: { aucune: "Aucune", moustache: "Moustache", bouc: "Bouc", courte: "Courte", pleine: "Pleine" },
  levres: { naturel: "Naturelles", rouge: "Rouge", rose: "Rose", prune: "Prune" },
  cheveux: {
    court: "Court", degrade: "Dégradé", rase: "Rasés", chauve: "Chauve", afro: "Afro", boucles: "Bouclés", twists: "Twists", tresses: "Tresses",
    nattes: "Nattes collées", locks: "Locks", chignon: "Chignon", queue: "Queue de cheval", bantu: "Bantu knots", long: "Longs",
  },
  tenue: { tshirt: "T-shirt Libertia", polo: "Polo", debardeur: "Débardeur", chemise: "Chemise", sweat: "Sweat", veste: "Veste", maillot: "Maillot", boubou: "Boubou", costume: "Costume", robe: "Robe" },
  motif: { uni: "Uni", rayures: "Rayures", carreaux: "Carreaux", wax: "Wax" },
  typeBas: { pantalon: "Pantalon", short: "Short", jupe: "Jupe" },
  costume: {
    aucun: "Aucun (ma tenue)", ninja: "🥷 Ninja", astronaute: "🧑‍🚀 Astronaute", "super-heros": "🦸 Super-héros", chevalier: "🛡️ Chevalier",
    pirate: "🏴‍☠️ Pirate", robot: "🤖 Robot", footballeur: "⚽ Footballeur star", magicien: "🧙 Magicien", cowboy: "🤠 Cow-boy",
    justicier: "🌙 Justicier de la nuit", acrobate: "🤸 Héros acrobate", savant: "🧪 Savant fou", aventurier: "🎒 Jeune aventurier",
    dragon: "🐉 Petit dragon", fee: "🧚 Fée", vampire: "🧛 Vampire", zombie: "🧟 Zombie rigolo", elfe: "🏹 Elfe archer", sorciere: "🧹 Sorcière",
    extraterrestre: "👽 Extraterrestre", licorne: "🦄 Licorne", squelette: "💀 Squelette", chat: "🐱 Chat", princesse: "👑 Princesse",
  },
  accessoire: {
    aucun: "Aucun", lunettes: "Lunettes", "lunettes-soleil": "Lunettes de soleil", casquette: "Casquette", bonnet: "Bonnet", bob: "Bob",
    bandeau: "Bandeau", casque: "Casque audio", foulard: "Foulard", collier: "Collier", boucles: "Boucles d’oreilles", montre: "Montre", sac: "Sac à dos",
  },
};

// Des tenues toutes faites : un clic change coiffure, tenue, accessoires et couleurs d'un coup (le teint, les yeux, le genre, la
// taille et la couleur des cheveux restent ceux du joueur ; on retouche ensuite chaque choix dans les autres onglets).
// Rien que des choix permis par lib/villa.js : un look est un avatar enregistrable comme un autre.
export const LOOKS = [
  ["Décontracté", { cheveux: "court", tenue: "tshirt", motif: "uni", couleurTenue: "#2D9CF6", bas: "#1F2A44", typeBas: "pantalon", chaussures: "#F4F4F2", accessoire: "aucun", accessoire2: "aucun" }],
  ["Sportif", { cheveux: "degrade", tenue: "maillot", motif: "uni", couleurTenue: "#C0392B", couleur2: "#F4F4F2", bas: "#2E2E2E", typeBas: "short", chaussures: "#2D9CF6", accessoire: "bandeau", accessoire2: "montre" }],
  ["Chic", { cheveux: "court", tenue: "costume", motif: "uni", bas: "#2E2E2E", typeBas: "pantalon", chaussures: "#1B1D22", accessoire: "lunettes", accessoire2: "montre" }],
  ["Étudiant", { cheveux: "boucles", tenue: "sweat", motif: "uni", couleurTenue: "#34D399", couleur2: "#0D2240", bas: "#5B4636", typeBas: "pantalon", chaussures: "#F4F4F2", accessoire: "sac", accessoire2: "lunettes" }],
  ["Plage", { cheveux: "chauve", tenue: "debardeur", motif: "uni", couleurTenue: "#FBBF24", couleur2: "#F4F4F2", bas: "#D8D2C4", typeBas: "short", chaussures: "#F1C40F", accessoire: "bob", accessoire2: "lunettes-soleil" }],
  ["Rue", { cheveux: "twists", tenue: "sweat", motif: "uni", couleurTenue: "#15171C", couleur2: "#C0392B", bas: "#2E2E2E", typeBas: "pantalon", chaussures: "#F4F4F2", accessoire: "casque", accessoire2: "sac" }],
  ["Soirée", { cheveux: "long", tenue: "robe", motif: "uni", couleurTenue: "#8E44AD", couleur2: "#FBBF24", bas: "#1F2A44", typeBas: "jupe", chaussures: "#1B1D22", accessoire: "boucles", accessoire2: "collier" }],
  ["Bureau", { cheveux: "queue", tenue: "chemise", motif: "rayures", couleurTenue: "#2D9CF6", couleur2: "#F4F4F2", bas: "#1F2A44", typeBas: "pantalon", chaussures: "#8B5A2B", accessoire: "lunettes", accessoire2: "montre" }],
  ["Traditionnel", { cheveux: "nattes", tenue: "boubou", motif: "wax", couleurTenue: "#FBBF24", couleur2: "#16A085", bas: "#1F2A44", typeBas: "pantalon", chaussures: "#8B5A2B", accessoire: "boucles", accessoire2: "aucun" }],
  ["Hiver", { cheveux: "court", tenue: "veste", motif: "uni", couleurTenue: "#0D2240", couleur2: "#C0392B", bas: "#2E2E2E", typeBas: "pantalon", chaussures: "#8B5A2B", accessoire: "bonnet", accessoire2: "foulard" }],
  ["Musicien", { cheveux: "afro", tenue: "polo", motif: "uni", couleurTenue: "#A78BFA", couleur2: "#F4F4F2", bas: "#3A5F3A", typeBas: "pantalon", chaussures: "#C0392B", accessoire: "casque", accessoire2: "aucun" }],
  ["Randonnée", { cheveux: "tresses", tenue: "chemise", motif: "carreaux", couleurTenue: "#C0392B", couleur2: "#F4F4F2", bas: "#5B4636", typeBas: "short", chaussures: "#8B5A2B", accessoire: "casquette", accessoire2: "sac" }],
];

export function ouvrirEditeur(moteur) {
  const c = moteur.controles;
  const avant = { ...moteur.avatar };
  let courant = { ...moteur.avatar };
  if (!courant.genre) courant.genre = courant.photo?.corps?.genre === "fille" ? "femme" : "homme";   // les avatars d'avant n'ont pas de genre : homme
  const camera = { lacet: c.lacet, tangage: c.tangage, distance: c.distance, relevement: c.relevement };
  c.relevement = 0;                               // le cadrage ci-dessous place l'avatar
  c.bloque = true;
  c.orbite = true;                                // glisser sur la scene : on tourne autour de l'avatar
  c.lacet = c.rot;
  c.tangage = 0.22;
  c.distance = 3.6;
  // L'avatar entier, en grand, dans la place que laisse le panneau : a gauche du panneau sur ordinateur, entre
  // la barre du haut et le tiroir sur telephone (le tiroir se replie avec « Voir »). Recalcule a chaque image.
  let panneau = null;
  c.cadrage = () => {
    if (!panneau?.isConnected) return null;
    const p = panneau.getBoundingClientRect();
    const haut = (document.querySelector(".hud-haut")?.getBoundingClientRect().bottom || 56) + 10;
    const enBas = p.top > innerHeight * 0.3;      // telephone : le panneau est un tiroir en bas de l'ecran
    const bas = enBas ? p.top - 10 : innerHeight - 20;
    if (bas - haut < 90) return null;
    return enBas
      ? { haut, bas, hauteur: 2.0, remplissage: 0.88 }
      : { haut, bas, gauche: 20, droite: p.left - 20, hauteur: 2.0, remplissage: 0.74 };
  };

  const appliquer = () => {
    const ancien = moteur.joueur;
    moteur.scene.remove(ancien.groupe);
    ancien.liberer();
    const admin = moteur.estAdmin;
    moteur.joueur = creerAvatar(courant, { nom: `${moteur.moi.nom} (moi)`, couleur: admin ? "#FFD24A" : moteur.moi.couleur, badge: admin ? "Admin" : "", admin });
    moteur.scene.add(moteur.joueur.groupe);
    moteur.sports?.chasubles();
  };

  const choisir = (cle, v, bouton) => {
    courant = { ...courant, [cle]: v };
    bouton.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === bouton)));
    appliquer();
  };
  const pastilles = (cle, liste, legende) => h("fieldset", {}, h("legend", { texte: legende }),
    h("div", { class: "pastilles" }, ...liste.map((v) => {
      const b = h("button", { type: "button", style: { "--p": v }, "aria-label": `${legende} ${v}`, "aria-pressed": String(courant[cle] === v) });
      b.addEventListener("click", () => choisir(cle, v, b));
      return b;
    })));
  const mots = (cle, legende, noms = NOMS[cle]) => h("fieldset", {}, h("legend", { texte: legende }),
    h("div", { class: "choix-mots" }, ...Object.keys(noms).filter((v) => choix[cle === "accessoire2" ? "accessoire" : cle]?.includes(v)).map((v) => {
      const b = h("button", { type: "button", "aria-pressed": String(courant[cle] === v), texte: noms[v] });
      b.addEventListener("click", () => choisir(cle, v, b));
      return b;
    })));

  const choix = { genre: ["homme", "femme"], ...moteur.choix };
  // un look : les memes boutons que les mots, qui changent plusieurs choix a la fois (seules les couleurs permises passent)
  const looks = () => h("fieldset", {}, h("legend", { texte: "Looks tout faits" }),
    h("div", { class: "choix-mots" }, ...LOOKS.map(([nom, v]) => {
      const b = h("button", { type: "button", texte: nom });
      b.addEventListener("click", () => {
        const ok = (cle, liste) => !liste || !v[cle] || liste.includes(v[cle]);
        courant = { ...courant, ...Object.fromEntries(Object.entries(v).filter(([cle]) => ok(cle, cle === "bas" ? choix.bas : cle === "chaussures" ? choix.chaussures : cle === "cheveux" ? choix.cheveux : null))), costume: "aucun", habit: "aucun", souliers: "aucun" };
        appliquer();
        retour.textContent = `Look « ${nom} » : retouchez chaque choix dans les autres onglets.`;
        retour.className = "retour";
      });
      return b;
    })));
  const ONGLETS = [
    ["Looks", () => [looks(), h("p", { class: "note", texte: "Un look change la coiffure, la tenue et les accessoires. Votre teint, vos yeux, la couleur de vos cheveux, votre silhouette restent les mêmes." })]],
    ["Corps", () => [mots("genre", "Silhouette"), pastilles("peau", choix.peau, "Teint"), mots("taille", "Taille"), mots("corpulence", "Corpulence")]],
    ["Visage", () => [pastilles("yeux", choix.yeux || [], "Yeux"), mots("sourcils", "Sourcils"), mots("barbe", "Barbe"), mots("levres", "Lèvres")]],
    ["Cheveux", () => [mots("cheveux", "Coiffure"), pastilles("couleurCheveux", choix.couleurCheveux, "Couleur des cheveux")]],
    ["Tenue", () => [
      mots("tenue", "Haut"), mots("motif", "Motif du tissu"),
      pastilles("couleurTenue", COULEURS_TENUE, "Couleur principale"), pastilles("couleur2", COULEURS_TENUE, "Seconde couleur (motif, détails, bonnet…)"),
      mots("typeBas", "Bas"), pastilles("bas", choix.bas, "Couleur du bas"), pastilles("chaussures", choix.chaussures || [], "Chaussures"),
    ]],
    ["Accessoires", () => [mots("accessoire", "Accessoire 1"), mots("accessoire2", "Accessoire 2", NOMS.accessoire)]],
    ["Garde-robe", () => [contenuGardeRobe(moteur, {
      lire: () => courant,
      // un clic dans la garde-robe change la tenue ET l'enregistre : les autres joueurs la voient tout de suite
      ecrire: async (a) => {
        courant = { ...courant, ...a };
        appliquer();
        const r = await enregistrerAvatar(moteur, courant);
        if (r.ok) { courant = r.avatar; enregistre = true; } else { retour.textContent = r.message || "Enregistrement impossible."; retour.className = "retour ko"; }
      },
      retour: (t, ko) => { retour.textContent = t; retour.className = ko ? "retour ko" : "retour"; },
    })]],
    ["Personnages", () => [mots("costume", "Personnage"), h("p", { class: "note", texte: "Un personnage remplace votre tenue ; la couleur principale et la seconde couleur (onglet Tenue) changent celles du super-héros, du footballeur, du chevalier…" })]],
  ];
  let onglet = 0;
  const contenu = h("div", { class: "onglet-avatar" });
  const boutonsOnglets = ONGLETS.map(([nom], i) => h("button", { type: "button", role: "tab", "aria-selected": String(i === 0), texte: nom, onclick: () => montrer(i) }));
  const montrer = (i) => {
    onglet = i;
    boutonsOnglets.forEach((b, k) => b.setAttribute("aria-selected", String(k === i)));
    contenu.replaceChildren(...ONGLETS[i][1]());
  };
  montrer(0);

  const hasard = h("button", { class: "b", type: "button", texte: "🎲 Au hasard" });
  hasard.addEventListener("click", () => {
    courant = { ...avatarAuHasard(Math.floor(Math.random() * 2 ** 31), moteur.moi.couleur) };
    montrer(onglet);
    appliquer();
  });

  const retour = h("p", { class: "retour", role: "status" });
  let enregistre = false;
  const enregistrer = h("button", { class: "b b-plein", type: "button", texte: "✅ Enregistrer mon avatar" });
  // « Terminé » dans l'en-tete : la meme chose, toujours a portee de doigt (22/10/2026 : des membres ne trouvaient
  // pas le bouton d'enregistrement, tout en bas d'un long panneau)
  const terminer = h("button", { class: "b b-plein terminer", type: "button", texte: "✅ Terminé" });
  terminer.addEventListener("click", () => enregistrer.click());
  enregistrer.addEventListener("click", async () => {
    enregistrer.disabled = true;
    terminer.disabled = true;
    const r = await moteur.api("/api/villa/avatar", { method: "POST", body: JSON.stringify({ avatar: courant }) });
    enregistrer.disabled = false;
    terminer.disabled = false;
    if (!r.ok) { retour.textContent = r.message || "Enregistrement impossible."; retour.className = "retour ko"; return; }
    courant = r.avatar;
    moteur.avatar = r.avatar;
    moteur.reseau.envoyer({ t: "avatar", avatar: r.avatar });
    enregistre = true;
    moteur.ui.fermerPanneau();
    moteur.ui.toast("Avatar enregistré !", "Tout le monde vous voit comme ça maintenant.");
  });

  // telephone : replier le tiroir pour voir son avatar en entier, en grand (et le faire tourner au doigt)
  const voir = h("button", { class: "b tel-seul voir-avatar", type: "button", "aria-pressed": "false", texte: "👁 Voir" });
  voir.addEventListener("click", () => {
    const replie = panneau.classList.toggle("replie");
    voir.setAttribute("aria-pressed", String(replie));
    voir.textContent = replie ? "✎ Modifier" : "👁 Voir";
  });

  panneau = moteur.ui.ouvrirPanneau("Mon avatar", h("div", { class: "editeur" },
    h("p", { texte: "Composez votre personnage : il vous représente dans la villa, pour tous les membres. Glissez sur la scène pour le faire tourner." }),
    // essai du nouveau style : l'avatar cree a partir d'une photo (page a part, la photo reste sur l'appareil)
    h("a", { class: "b", href: "/villa/avatar/", target: "_blank", rel: "noopener", texte: "📷 Nouveau : créer mon avatar à partir d’une photo (essai)" }),
    h("div", { class: "onglets-avatar", role: "tablist" }, ...boutonsOnglets),
    contenu,
    h("div", { class: "rangee final" }, hasard, enregistrer),
    retour), {
    cote: true,                                   // sur le cote (en bas sur telephone) : l'avatar reste visible
    boutons: [voir, terminer],
    onFermer: () => {
      if (!enregistre) { courant = avant; appliquer(); }
      Object.assign(c, camera);
      c.bloque = false;
      c.orbite = false;
      c.cadrage = null;                           // la camera reprend son zoom et son cadre normal
      dispatchEvent(new Event("resize"));         // le champ et le releve de la vue, si le telephone a tourne
    },
  });
}
