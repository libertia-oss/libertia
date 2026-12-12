// Electro Plus (telephones, appareils de la maison) et le chariot du supermarche, cote serveur. Les courses payees partent a
// la maison : dans sa voiture (on les depose devant chez soi), par taxi (elles arrivent toutes seules) ou en livraison directe.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";
import * as E from "../lib/jeux/electro.js";
import * as TEL from "../lib/jeux/telephones.js";

export function installerBoutiques(Villa) {
  const P = Villa.prototype;

  // Range des articles dans le frigo de la maison (puis, s'il est plein ou s'il n'y a pas de maison, dans le sac)
  P.rangerCourses = function (v, items) {
    let frigo = Object.values(v.frigo).reduce((a, n) => a + n, 0);
    for (const [k, n] of Object.entries(items)) {
      for (let i = 0; i < n; i++) {
        if (v.parcelle && frigo < 60) { v.frigo[k] = (v.frigo[k] || 0) + 1; frigo++; } else v.inventaire[k] = Math.min(20, (v.inventaire[k] || 0) + 1);
      }
    }
  };

  // les livraisons par taxi arrivees a destination
  P.livrerEnAttente = function (id) {
    const v = this.vieDe(id);
    if (!v?.livraisons?.length) return false;
    const t = Date.now();
    const pretes = v.livraisons.filter((l) => l.fin <= t);
    if (!pretes.length) return false;
    v.livraisons = v.livraisons.filter((l) => l.fin > t);
    for (const l of pretes) this.rangerCourses(v, l.items);
    this.garderVie(id);
    this.envoyerA(id, { t: "achat", texte: "🚕 Vos courses sont arrivées à la maison (dans le frigo) !", prix: 0 });
    return true;
  };

  P.actionBoutique = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const ici = this.posLocale(moi);
    const pres = (id, marge = 7) => {
      const L = this.pv.lieu(id);
      return Boolean(ici && L && ici.x > L.x0 - marge && ici.x < L.x1 + marge && ici.z > L.z0 - marge && ici.z < L.z1 + marge);
    };
    const admin = moi.role === "admin";
    const fini = () => { this.garderVie(moi.id); this.envoyerVie(moi.id); };
    switch (m.action) {
      // ---------------- Electro Plus : un telephone
      case "electro-telephone": {
        const T = E.telephone(String(m.id));
        if (!T) return;
        if (!pres("electro") && !admin) return refus("Les téléphones se vendent chez Electro Plus.");
        v.telephones = Array.isArray(v.telephones) ? v.telephones : [];
        if (v.telephones.some((x) => x.id === T.id)) return refus("Vous avez déjà ce modèle : choisissez-le dans « Mes téléphones ».");
        if (v.telephones.length >= 12) return refus("Vous avez déjà 12 téléphones : revendez-en un à Electro Plus.");
        const couleur = T.couleurs.includes(m.couleur) ? m.couleur : T.couleurs[0];
        const stockage = TEL.stockageValide(T, m.stockage);
        const prix = TEL.prixAvecStockage(T, stockage);
        if (!this.payerVille(ws, moi.id, prix, `${T.nom} ${stockage} Go`)) return;
        this.venteBusiness?.("telephones", prix);
        v.telephones.push({ id: T.id, couleur, stockage, paye: prix, achete: Date.now() });
        v.telephone = T.id;
        this.envoyer(ws, { t: "achat", texte: `📱 ${T.nom} (${stockage} Go) : votre nouveau téléphone !`, prix });
        return fini();
      }
      // la reprise : le magasin rachete un telephone (60 % de ce qu'on a paye, moins 3 % par jour), puis on retrouve le telephone de depart
      case "telephone-vendre": {
        if (!pres("electro") && !admin) return refus("La reprise se fait chez Electro Plus.");
        const i = (v.telephones || []).findIndex((x) => x.id === m.id);
        if (i < 0) return;
        const gain = TEL.prixReprise(v.telephones[i]);
        const T = E.telephone(v.telephones[i].id);
        v.telephones.splice(i, 1);
        if (v.telephone === m.id) v.telephone = v.telephones[0]?.id || null;
        v.argent += gain;                       // retire d'abord, puis paie (un double clic ne paie pas deux fois) ; pas de prelevement de dette : c'est une revente
        this.recetteVille?.(-gain);
        this.envoyer(ws, { t: "achat", texte: `📱 ${T?.nom || "Téléphone"} repris par Electro Plus : +${Vie.francs(gain)}`, prix: 0 });
        return fini();
      }
      case "telephone-choisir": {
        const mien = (v.telephones || []).find((x) => x.id === m.id);
        if (m.id === "depart") v.telephone = null;
        else if (mien) v.telephone = mien.id;
        else return;
        return fini();
      }
      // ---------------- Electro Plus : un appareil, livre dans le stock de la maison
      case "electro-appareil": {
        const type = Number(m.type);
        const d = Vie.MEUBLES[type];
        if (!d || !E.APPAREILS.includes(type)) return;
        if (!pres("electro") && !admin) return refus("Les appareils se vendent chez Electro Plus.");
        if (!v.parcelle) return refus("Pour recevoir un appareil, il faut une maison : réclamez une parcelle (ou achetez une maison).");
        if ((v.stock[type] || 0) >= 20) return refus("Votre stock de maison est plein pour cet appareil.");
        if (!this.payerVille(ws, moi.id, d.prix, d.nom)) return;
        this.venteBusiness?.("electro", d.prix);
        v.stock[type] = (v.stock[type] || 0) + 1;
        this.envoyer(ws, { t: "achat", texte: `${d.emoji} ${d.nom} livré(e) à la maison : posez-le en mode construction (stock)`, prix: d.prix });
        return fini();
      }
      // ---------------- le chariot du supermarche : { items: { article: n }, mode: "voiture" | "taxi" | "direct" }
      case "chariot-payer": {
        const mode = entree(E.LIVRAISONS, m.mode) ? m.mode : "voiture";
        const items = {};
        let total = 0; let nb = 0; let alcool = false;
        for (const [k, brut] of Object.entries(m.items && typeof m.items === "object" ? m.items : {})) {
          const art = entree(Vie.NOURRITURE, k);
          const n = Math.max(0, Math.min(20, Math.floor(Number(brut) || 0)));
          if (!art || !n || !art.ou.includes("supermarche")) continue;
          items[k] = n; nb += n; total += Vie.prixNourriture(k, 1.1, this.profil().prix) * n; alcool = alcool || Boolean(art.alcool);
        }
        if (!nb) return refus("Votre chariot est vide.");
        if (nb > E.CHARIOT_MAX) return refus(`Le chariot est limité à ${E.CHARIOT_MAX} articles.`);
        if (!pres("supermarche") && !admin) return refus("Les chariots se paient à la caisse du supermarché.");
        if (alcool && !v.majeur) return refus("Le chariot contient de l’alcool : rayon réservé aux 18 ans et plus.");
        if (mode !== "voiture" && !v.parcelle) return refus("Pour une livraison à la maison, il vous faut une maison (parcelle).");
        const frais = E.LIVRAISONS[mode].frais;
        if (!this.payerVille(ws, moi.id, total + frais, `${nb} article(s) du chariot`)) return;
        this.venteBusiness?.("supermarche", total);
        this.compter(moi.id, "courses", nb);
        if (mode === "direct") this.rangerCourses(v, items);
        else if (mode === "taxi") { v.livraisons = [...(v.livraisons || []), { items, fin: maintenant + E.DELAI_TAXI * this.echelle() }].slice(-5); }
        else {
          v.colis = v.colis || {};
          for (const [k, n] of Object.entries(items)) v.colis[k] = (v.colis[k] || 0) + n;
        }
        this.envoyer(ws, { t: "achat", texte: `🛒 ${nb} article(s) · ${E.LIVRAISONS[mode].emoji} ${E.LIVRAISONS[mode].nom}`, prix: total + frais });
        this.envoyer(ws, { t: "chariot-ok", mode, nb, delai: mode === "taxi" ? E.DELAI_TAXI * this.echelle() : 0 });
        return fini();
      }
      // ---------------- deposer le chariot (coffre de la voiture) devant sa maison
      case "colis-deposer": {
        const n = Object.values(v.colis || {}).reduce((a, x) => a + x, 0);
        if (!n) return refus("Vous ne transportez aucun chariot.");
        const p = v.parcelle && this.pv.parcelle(v.parcelle);
        if (!p) return refus("Il vous faut une maison pour y déposer vos courses.");
        if (!ici || ici.x < p.x0 - 14 || ici.x > p.x1 + 14 || ici.z < p.z0 - 14 || ici.z > p.z1 + 14) return refus("Rapprochez-vous de votre maison (moins de 14 m) pour déposer le chariot.");
        this.rangerCourses(v, v.colis);
        v.colis = {};
        this.envoyer(ws, { t: "achat", texte: `🏠 ${n} article(s) déposés à la maison (frigo)`, prix: 0 });
        return fini();
      }
      default:
    }
  };
}
