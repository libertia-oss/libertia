// La GARDE-ROBE cote serveur : l'achat des pieces payantes (uniformes, tenue de mariage : lib/jeux/garde-robe.js) et le changement
// d'avatar (tenue changee en un clic, vue des autres en moins de 2 s).
// Message { t: "vie", action: "robe-acheter", id } (prefixe « robe ») ; la reponse est la vie (champ `garderobe` : les pieces possedees).
// Tout ce qui vient du navigateur est hostile : la piece se lit par entree(), le prix est CELUI du catalogue, l'argent passe par payerVille(),
// et une piece payante non possedee est retiree de l'avatar (et de ses tenues) quoi que le navigateur envoie.
import * as G from "../lib/jeux/garde-robe.js";
import { avatarPropre } from "../lib/villa.js";
import { entree } from "../lib/jeux/surs.js";

export function installerGardeRobe(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), robe: actionRobe };

  // L'avatar recu du navigateur, nettoye ; les tenues enregistrees sont gardees si le message n'en porte pas (ancienne page).
  // Retourne { avatar, retire } : retire = une piece payante non possedee a ete remplacee par « aucun ».
  P.avatarGardeRobe = function (moi, brut) {
    const v = this.vieDe(moi.id);
    const envoye = brut && typeof brut === "object" && !Array.isArray(brut) ? { ...brut } : brut;
    if (envoye && typeof envoye === "object" && !Array.isArray(envoye.tenues) && Array.isArray(moi.avatar?.tenues)) envoye.tenues = moi.avatar.tenues;
    const propre = avatarPropre(envoye, moi.couleur, moi.id);
    const net = G.sansPiecesNonPossedees(propre, v?.garderobe);
    return { avatar: net, retire: JSON.stringify(net) !== JSON.stringify(propre) };
  };

  P.changerAvatar = function (ws, moi, m, diffuserA) {
    const { avatar, retire } = this.avatarGardeRobe(moi, m.avatar);
    moi.avatar = avatar;
    this.garderEtat(ws, moi);
    diffuserA(moi);
    if (retire) {
      // le navigateur voit tout de suite ce que le serveur a garde
      this.envoyer(ws, { t: "avatar", id: moi.id, avatar: { ...avatar, tenues: undefined } });
      this.envoyer(ws, { t: "erreur", message: "Cette pièce de la garde-robe est payante : achetez-la d’abord." });
    }
  };
}

async function actionRobe(ws, moi, m) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  if (!v) return;
  v.garderobe = G.nettoyer(v.garderobe);
  switch (m.action) {
    case "robe-etat":
      return this.envoyerVie(moi.id);
    case "robe-acheter": {
      const p = entree(G.PIECES, String(m.id));
      if (!p) return refus("Cette pièce n’existe pas.");
      if (!G.payant(p)) return refus("Cette pièce est gratuite : portez-la, tout simplement.");
      if (v.garderobe.possedes.includes(p.id)) return refus("Vous possédez déjà cette pièce.");
      if (v.garderobe.possedes.length >= G.POSSEDEES_MAX) return refus("Votre garde-robe est pleine.");
      if (!this.payerVille(ws, moi.id, p.prix, p.nom)) return;
      v.garderobe.possedes.push(p.id);
      this.envoyer(ws, { t: "achat", texte: `${p.emoji} ${p.nom}`, prix: p.prix });
      this.garderVie(moi.id);
      return this.envoyerVie(moi.id);
    }
    default:
  }
}
