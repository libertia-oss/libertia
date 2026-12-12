// Avatar « d'apres photo » dans la villa : le joueur garde son corps et ses habits, mais le teint, les yeux, la
// couleur des cheveux et les proportions du visage viennent de ses reglages (a.photo : des nombres et des couleurs,
// jamais l'image). Sans a.photo, rien ne change.

// Les couleurs exactes remplacent les choix de la palette ; une lunette demandee s'ajoute si une place est libre.
export function avecPhoto(a) {
  const p = a && a.photo;
  if (!p || typeof p !== "object") return a;
  const r = { ...a, peau: p.peau || a.peau, yeux: p.yeux || a.yeux, couleurCheveux: p.couleurCheveux || a.couleurCheveux, pilosite: p.couleurCheveux || a.couleurCheveux };
  if (p.levres) r.levresCouleur = p.levres;
  if (p.lunettes && !p.geo && r.accessoire !== "lunettes" && r.accessoire2 !== "lunettes" && r.accessoire !== "lunettes-soleil" && r.accessoire2 !== "lunettes-soleil") {
    if (r.accessoire === "aucun") r.accessoire = "lunettes";
    else if (r.accessoire2 === "aucun") r.accessoire2 = "lunettes";
  }
  return r;
}

// Les proportions du visage : un peu plus large ou etroit, un peu plus long (menton, machoire). Reste modere pour que
// la grosse tete garde son charme et que chapeaux, casques et cheveux continuent de s'y poser.
export function appliquerVisage(a, tete, yeux) {
  const v = a && a.photo && a.photo.visage;
  if (!v) return;
  const bord = (x, mini, maxi) => Math.min(maxi, Math.max(mini, Number(x) || 1));
  const largeur = bord(v.largeur, 0.9, 1.1) * (0.97 + 0.03 * bord(v.machoire, 0.85, 1.15));
  const hauteur = bord(1 + (bord(v.menton, 0.85, 1.2) - 1) * 0.5, 0.94, 1.08);
  tete.scale.set(largeur, hauteur, 1);
  yeux.scale.set(largeur * bord(1 + (bord(v.yeuxEcart, 0.88, 1.12) - 1) * 0.8, 0.9, 1.1), hauteur, 1);
}

// L'avatar de la villa fabrique a partir du resultat de l'analyse d'une photo (visage-photo.js) : c'est exactement ce que la page de
// creation montre et ce que verront les autres joueurs. `base` : tenue, couleurs d'habits, etc.
const COIFFURES_VILLA = { court: "court", degrade: "degrade", afro: "afro", tresses: "tresses", long: "long", chignon: "chignon", rase: "rase", chauve: "chauve", boucles: "boucles", locks: "locks", nattes: "nattes", queue: "queue" };
// ce qui, de l'analyse, est enregistre dans le profil (des reglages, jamais la photo) : cheveux, barbe, moustache, lunettes, carrure
export function blocForme(f) {
  if (!f) return {};
  const o = {};
  for (const k of ["cheveux", "barbe", "moustache", "lunettes", "lunettesCouleur", "corps"]) if (f[k] !== undefined && f[k] !== null) o[k] = f[k];
  return o;
}
export function avatarDepuisAnalyse(r, base = {}) {
  const a = r.avatar;
  return {
    peau: a.peau, yeux: a.yeux, couleurCheveux: a.cheveux, pilosite: a.sourcils, cheveux: COIFFURES_VILLA[a.coiffure] || "court",
    barbe: a.barbe ? "courte" : "aucune", tenue: "tshirt", couleurTenue: "#2D9CF6", bas: "#1F2A44", chaussures: "#F4F4F2", ...base,
    photo: {
      peau: a.peau, yeux: a.yeux, levres: a.levres, couleurCheveux: a.cheveux, visage: a.visage, lunettes: a.lunettes === true,
      ...(r.texStock ? { tex: r.texStock } : {}), ...(r.geo ? { geo: r.geo } : {}), ...(r.texture ? { texCanvas: r.texture } : {}),
      ...blocForme(r.forme),
    },
  };
}
