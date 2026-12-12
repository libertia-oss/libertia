// La liste des applis du telephone. Trois sortes :
//  - integrees : elles se dessinent dans l'ecran (ouvrir(os, corps)) : appels, messages, appareil photo, galerie, carte, banque, reglages ;
//  - anciennes : elles ouvraient un panneau du jeu (legacy) ; il s'affiche maintenant dans l'ecran du telephone ;
//  - emplacements : un module `villa-client/apps-telephone/<id>.js` qui exporte `app` prend la place de l'appli (c'est ainsi
//    que l'appli Bourse sera remplacee sans toucher au telephone : voir docs/TELEPHONE.md). Sans module, l'ancienne appli sert de repli.
import { appCamera, appGalerie } from "./tel-camera.js";
import { appDarkWeb } from "./tel-darkweb.js";
import { ARCHITECTE_ACTIF } from "../lib/jeux/architecte.js";
import { MODES_JOUEURS_ACTIF } from "../lib/jeux/modes-joueurs.js";

const ouvrirPanneauDe = (module, fonction) => (m) => import(`./${module}.js`).then((x) => x[fonction](m));

// un emplacement : le module de remplacement s'il existe, sinon l'ancienne appli
function emplacement(id, repli) {
  return async (m, os) => {
    let mod = null;
    try { mod = await import(`./apps-telephone/${id}.js`); } catch { mod = null; }
    if (mod?.app?.ouvrir) {
      // le module dessine dans l'ecran : on remplace la vue "chargement" par son contenu
      const vue = os.pile.at(-1);
      vue.legacy = false;
      os.attente = 0;
      vue.corps.replaceChildren();
      vue.nettoyage = mod.app.ouvrir(os, vue.corps, vue) || null;
      return;
    }
    return repli(m, os);
  };
}

export function appsDuTelephone(m) {
  const v = m.vieVille?.vie;
  const A = (id, icone, nom, couleur, extra = {}) => ({ id, icone, nom, couleur, ...extra });
  const liste = [
    // le dock : toujours visible
    A("appels", "📞", "Appels", "#16A34A", { dock: true, integree: "appels" }),
    A("messages", "💬", "Messages", "#2563EB", { dock: true, integree: "messages" }),
    A("camera", "📷", "Appareil photo", "#475569", { dock: true, ouvrir: (os, c) => appCamera(os, c) }),
    A("carte", "🗺️", "Carte · GPS", "#EA580C", { dock: true, integree: "carte" }),
    // l'accueil
    A("amis", "👥", "Amis", "#7C3AED", { integree: "amis" }),
    A("galerie", "🖼️", "Galerie", "#DB2777", { ouvrir: (os, c) => appGalerie(os, c) }),
    A("banque", "🏦", "Banque", "#0F766E", { integree: "banque" }),
    A("ways", "💸", "Ways", "#D97706", { legacy: ouvrirPanneauDe("evenements", "ouvrirWays") }),
    A("missions", "🎯", "Missions", "#DC2626", { legacy: (mm) => mm.vieVille?.ouvrirMaVie() }),
    A("couple", "❤️", "Mon couple", "#E11D48", { legacy: ouvrirPanneauDe("relations", "ouvrirMonCouple") }),
    A("ici", "📍", "Ici", "#0891B2", { integree: "ici" }),
    A("garderobe", "👗", "Garde-robe", "#DB2777", { legacy: ouvrirPanneauDe("garderobe", "ouvrirGardeRobe") }),
    A("garage", "🚗", "Garage", "#4B5563", { integree: "garage" }),
    A("maison", "🏠", "Ma maison", "#65A30D", { integree: "maison" }),
    A("groupes", "🫂", "Groupes", "#9333EA", { legacy: ouvrirPanneauDe("groupes", "ouvrirGroupes") }),
    A("emplois", "💼", "Emplois", "#1D4ED8", { legacy: ouvrirPanneauDe("metiers", "ouvrirEmplois") }),
    A("concessionnaire", "🚘", "Concession", "#B45309", { legacy: ouvrirPanneauDe("concessionnaire", "ouvrirConcessionnaire") }),   // (L11)
    A("carrieres", "🎬", "Carrières", "#B91C1C", { legacy: ouvrirPanneauDe("carrieres", "ouvrirCarrieres") }),
    A("business", "🏢", "Business", "#334155", { legacy: ouvrirPanneauDe("finance", "ouvrirEntreprises") }),
    A("immobilier", "🏘️", "Immobilier", "#B45309", { legacy: ouvrirPanneauDe("immobilier", "ouvrirImmobilier") }),
    ...(ARCHITECTE_ACTIF ? [A("architecte", "🏗️", "Architecte", "#0E7490", { legacy: ouvrirPanneauDe("architecte", "ouvrirArchitecte") })] : []),
    A("bourse", "📈", "Bourse", "#15803D", { emplacement: true, legacy: emplacement("bourse", ouvrirPanneauDe("finance", "ouvrirBourse")) }),
    A("darkweb", "🕶️", "Dark web", "#111827", { ouvrir: (os, c) => appDarkWeb(os, c) }),
    A("forbes", "🏆", "Forbes", "#CA8A04", { legacy: ouvrirPanneauDe("finance", "ouvrirClassement") }),
    A("store", "📲", "Store", "#2563EB", { legacy: ouvrirPanneauDe("commerce", "ouvrirStore") }),
    A("achats", "💳", "Recharger", "#0D9488", { legacy: ouvrirPanneauDe("achats", "ouvrirAchats") }),
    A("sims", "🎓", "Compétences", "#7C3AED", { legacy: ouvrirPanneauDe("sims", "ouvrirSims") }),
    A("assistant", "💁", "Assistant", "#0EA5E9", { legacy: ouvrirPanneauDe("assistant", "ouvrirAssistant") }),
    A("ia", "🤖", "Mon IA", "#6366F1", { legacy: ouvrirPanneauDe("metiers", "ouvrirIA") }),
    A("pub", "📣", "Pub", "#F59E0B", { legacy: ouvrirPanneauDe("publicite", "ouvrirPub") }),
    A("rues", "🛣️", "Rues", "#57534E", { legacy: (mm) => import("./rues.js").then((x) => x.ouvrirRues(mm, { admin: mm.estAdmin })) }),
    A("paris", "🎲", "Paris", "#BE123C", { legacy: ouvrirPanneauDe("paris", "ouvrirParis") }),
    A("radio", "🎶", "Radio", "#DB2777", { legacy: (mm) => mm.charger("radio").then((r) => r.ouvrirRadio(mm)) }),
    A("courrier", "✉️", "Courrier", "#64748B", { legacy: ouvrirPanneauDe("evenements", "ouvrirCourrier") }),
    A("idees", "💡", "Idées", "#EAB308", { legacy: ouvrirPanneauDe("evenements", "ouvrirIdees") }),
    A("fete", "🎆", "Fête", "#F43F5E", { legacy: ouvrirPanneauDe("evenements", "ouvrirFete") }),
    A("animaux", "🐾", "Animaux", "#EC4899", { legacy: ouvrirPanneauDe("animaux", "ouvrirMesAnimaux") }),
    ...(MODES_JOUEURS_ACTIF ? [A("modes", "🕹️", "Créer un mode", "#7C3AED", { legacy: ouvrirPanneauDe("modes-joueurs", "ouvrirModes") })] : []),   // L15
    ...(v?.metier === "police" ? [A("police", "👮", "Police", "#1E3A8A", { integree: "police" })] : []),
    A("reglages", "⚙️", "Réglages", "#6B7280", { integree: "reglages" }),
  ];
  // les applis integrees sont dessinees par un module : on branche la fonction qui les ouvre
  for (const a of liste) {
    if (a.integree && !a.ouvrir) {
      const id = a.integree;
      a.ouvrir = (os, corps) => {
        let fin = null;
        let arrete = false;
        import("./tel-contenus.js").then((x) => { if (!arrete) fin = x.contenuApp(os, corps, id); }).catch((e) => { console.warn(e); corps.replaceChildren(document.createTextNode("Cette appli n’est pas disponible pour l’instant.")); });
        return () => { arrete = true; fin?.(); };
      };
    }
  }
  return liste;
}
