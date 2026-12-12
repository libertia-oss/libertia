// Le commerce des joueurs : boutiques de la galerie marchande (catalogue, prix, stock, ventes), associes (SARL), studios
// d'applications et de jeux (SaaS) et leur magasin d'applications. Tout ce qu'on achete dans une boutique de joueur revient a
// son entreprise (moins 10 % de taxe). Messages { t: "vie", action: "galerie" | "boutique-voir" | "boutique-prix" |
// "boutique-stocker" | "boutique-retirer" | "boutique-acheter" | "boutique-revendre" | "assoc-inviter" | "assoc-reponse" | "assoc-quitter" |
// "app-creer" | "app-publier" | "app-ameliorer" | "store-liste" | "store-installer" | "app-utiliser" }.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as A from "../lib/jeux/animaux.js";
import * as E from "../lib/jeux/electro.js";
import * as F from "../lib/jeux/finance.js";
import * as Eco from "../lib/jeux/economie.js";
import { ivresseDe } from "./vie.js";
import { entree } from "../lib/jeux/surs.js";

const nettoyer = (t, max) => String(t || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export const GENRES_APPS = {
  jeu: { nom: "Jeu", emoji: "🎮", effet: { loisirs: 20 } },
  social: { nom: "Réseau social", emoji: "💬", effet: { social: 20, loisirs: 6 } },
  education: { nom: "Éducation", emoji: "🎓", effet: { loisirs: 8 }, xp: 12 },
  outil: { nom: "Outil / productivité", emoji: "🛠️", effet: { energie: 10, loisirs: 6 } },
};
const DUREE_DEV = 90000;                 // developper une application : 1 min 30 (raccourci en essai)
const COUT_DEV = 40000;

export function installerCommerce(Villa) {
  const P = Villa.prototype;
  const CAT = () => ({ NOURRITURE: Vie.NOURRITURE, BOISSONS: Vie.BOISSONS, MEUBLES: Vie.MEUBLES, PRODUITS: A.PRODUITS, TELEPHONES: E.TELEPHONES, APPAREILS: E.APPAREILS, BARS: Vie.BARS });
  const catalogueDe = (type) => F.catalogue(type, CAT());

  P.trouverBiz = async function (bid) {
    const ent = await this.chargerEntreprises();
    for (const [pid, liste] of Object.entries(ent)) { const b = liste.find((x) => x.id === bid); if (b) return { b, proprio: Number(pid) }; }
    return null;
  };

  // les kiosques de la galerie, tels que tout le monde les voit
  P.vueGalerie = async function () {
    const ent = await this.chargerEntreprises();
    const k = [];
    for (const [pid, liste] of Object.entries(ent)) for (const b of liste) if (Number.isInteger(b.kiosque)) k.push({ i: b.kiosque, bid: b.id, nom: b.nom, type: b.type, niveau: b.niveau, proprio: this.nomDe(Number(pid)) });
    return { t: "galerie", kiosques: k };
  };
  P.diffuserGalerie = async function () { this.diffuser(await this.vueGalerie()); };

  // un kiosque libre (ou null)
  P.kiosqueLibre = async function () {
    const ent = await this.chargerEntreprises();
    const pris = new Set();
    for (const liste of Object.values(ent)) for (const b of liste) if (Number.isInteger(b.kiosque)) pris.add(b.kiosque);
    for (let i = 0; i < F.KIOSQUES; i++) if (!pris.has(i)) return i;
    return null;
  };

  const vueArticles = (b, gerant) => {
    const cat = catalogueDe(b.type);
    const base = Object.fromEntries(cat.map((a) => [a.cle, a]));
    const liste = Object.entries(b.articles || {}).filter(([cle]) => base[cle]).map(([cle, x]) => ({ ...base[cle], base: base[cle].prix, prix: x.prix, stock: x.stock, gros: Math.round(base[cle].prix * F.GROS) }));
    return { articles: gerant ? liste : liste.filter((a) => a.stock > 0), catalogue: gerant ? cat.map((a) => ({ ...a, gros: Math.round(a.prix * F.GROS) })) : undefined };
  };

  // ce que la boutique rachete au visiteur : des articles deja en rayon, que le visiteur a dans son sac, a 40 % du prix du marche
  // (payes avec la CAISSE de la boutique : l'argent ne naît pas, il change de main)
  const TAUX_RACHAT = 0.4;
  const rachatsDe = (b, v) => {
    const l = [];
    for (const [cle, x] of Object.entries(b.articles || {})) {
      const a = catalogueDe(b.type).find((q) => q.cle === cle);
      if (!a || x.stock >= F.MAX_STOCK) continue;
      const [genre, id] = cle.split(":");
      const lot = genre === "prod" ? a.lot || 1 : 1;
      const dispo = genre === "nour" ? v.inventaire?.[id] || 0 : genre === "prod" ? Math.floor((v.soinsAnimaux?.[id] || 0) / lot) : 0;
      if (dispo > 0) l.push({ cle, nom: a.nom, emoji: a.emoji, dispo, prix: Math.round(a.prix * TAUX_RACHAT) });
    }
    return l;
  };

  P.actionCommerce = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const ent = await this.chargerEntreprises();
    const ici = this.posLocale(moi);
    const presGalerie = () => { const L = this.pv.lieu("galerie"); return Boolean(ici && ici.x > L.x0 - 6 && ici.x < L.x1 + 6 && ici.z > L.z0 - 6 && ici.z < L.z1 + 6) || moi.role === "admin"; };
    const admin = moi.role === "admin";
    const fini = async () => { this.garderVie(moi.id); this.envoyerVie(moi.id); await this.envoyerBusiness(moi.id); };
    const mienne = (bid) => (ent[moi.id] || []).find((x) => x.id === bid) || null;
    switch (m.action) {
      case "galerie": return this.envoyer(ws, await this.vueGalerie());
      case "boutique-voir": {
        const r = await this.trouverBiz(String(m.bid));
        if (!r || !F.ENTREPRISES[r.b.type]?.boutique) return refus("Cette boutique n’existe plus.");
        const gerant = r.proprio === moi.id;
        return this.envoyer(ws, { t: "boutique", bid: r.b.id, nom: r.b.nom, type: r.b.type, niveau: r.b.niveau, proprio: this.nomDe(r.proprio), gerant, caisse: gerant ? Math.floor(r.b.caisse || 0) : undefined, rachats: gerant ? [] : rachatsDe(r.b, v), ...vueArticles(r.b, gerant) });
      }
      case "boutique-prix": case "boutique-stocker": {
        const b = mienne(String(m.bid));
        if (!b) return refus("Ce n’est pas votre boutique.");
        const a = catalogueDe(b.type).find((x) => x.cle === String(m.cle));
        if (!a) return refus("Cet article ne se vend pas dans ce type de boutique.");
        b.articles = b.articles || {};
        let x = b.articles[a.cle];
        if (!x) {
          if (Object.keys(b.articles).length >= F.MAX_ARTICLES) return refus(`Au plus ${F.MAX_ARTICLES} articles en rayon.`);
          x = b.articles[a.cle] = { prix: Math.round(a.prix * 1.2), stock: 0 };
        }
        if (m.action === "boutique-prix") {
          const prix = Math.floor(Number(m.prix) || 0);
          if (prix < Math.ceil(a.prix * 0.5) || prix > a.prix * 3) return refus(`Prix entre ${Math.ceil(a.prix * 0.5)} et ${a.prix * 3} F (le prix du marché est ${a.prix} F).`);
          x.prix = prix;
        } else {
          const n = Math.max(1, Math.min(100, Math.floor(Number(m.n) || 0)));
          if (x.stock + n > F.MAX_STOCK) return refus(`Stock maximum : ${F.MAX_STOCK}.`);
          const cout = Math.round(a.prix * F.GROS * n);
          if (!this.payerVille(ws, moi.id, cout, `${n} × ${a.nom} pour votre boutique`)) return;
          x.stock += n;
        }
        this.garderEntreprises();
        this.envoyer(ws, { t: "achat", texte: `${a.emoji} ${a.nom} : ${x.stock} en rayon à ${x.prix.toLocaleString("fr-FR")} F`, prix: 0 });
        await fini();
        return this.envoyer(ws, { t: "boutique", bid: b.id, nom: b.nom, type: b.type, niveau: b.niveau, proprio: moi.nom, gerant: true, caisse: Math.floor(b.caisse || 0), ...vueArticles(b, true) });
      }
      case "boutique-retirer": {
        const b = mienne(String(m.bid));
        const x = entree(b?.articles, String(m.cle));
        if (!x) return;
        const a = catalogueDe(b.type).find((q) => q.cle === m.cle);
        if (a && x.stock > 0) v.argent += Math.round(a.prix * F.GROS * x.stock * 0.5);      // on rend le stock invendu a moitie prix
        delete b.articles[String(m.cle)];
        this.garderEntreprises();
        await fini();
        return this.envoyer(ws, { t: "boutique", bid: b.id, nom: b.nom, type: b.type, niveau: b.niveau, proprio: moi.nom, gerant: true, caisse: Math.floor(b.caisse || 0), ...vueArticles(b, true) });
      }
      // ---------------- acheter dans la boutique d'un joueur : l'argent va a l'entreprise
      case "boutique-acheter": {
        const r = await this.trouverBiz(String(m.bid));
        if (!r || !F.ENTREPRISES[r.b.type]?.boutique) return refus("Cette boutique n’existe plus.");
        if (!presGalerie()) return refus("Les boutiques sont à la galerie marchande (Plateau Mall).");
        const cle = String(m.cle);
        const x = r.b.articles?.[cle];
        const a = catalogueDe(r.b.type).find((q) => q.cle === cle);
        const [genre0] = cle.split(":");
        // une boisson du bar se boit sur place (une a la fois) ; le reste se garde
        const n = genre0 === "bois" ? 1 : Math.max(1, Math.min(10, Math.floor(Number(m.n) || 1)));
        if (!x || !a || x.stock < n) return refus("Plus assez de stock : revenez plus tard.");
        if (a.alcool && !v.majeur) return refus("Réservé aux 18 ans et plus (déclarez-le au bar de l’Espace Cascade).");
        const [genre, id] = cle.split(":");
        // les conditions de livraison, avant de payer
        if (genre === "tel" && (v.telephones || []).some((t) => t.id === E.telephone(id)?.id)) return refus("Vous avez déjà ce téléphone.");
        if (genre === "nour" && (v.inventaire[id] || 0) + n > 20) return refus("Votre sac est plein pour cet article (20 au plus).");
        if (genre === "bois" && Vie.BOISSONS[id]?.alcool && ivresseDe(v) > 85) return refus("Le serveur refuse : « Doucement, tu as assez bu pour ce soir. »");
        if ((genre === "app" || genre === "robot") && !v.parcelle) return refus("Il faut une maison (parcelle) pour recevoir cet appareil.");
        if (genre === "prod" && (v.soinsAnimaux[id] || 0) + (a.lot || 1) * n > 60) return refus("Votre sac à animaux est plein pour ce produit.");
        const total = x.prix * n;
        if (!this.payer(ws, moi.id, total, `${n} × ${a.nom} chez ${r.b.nom}`)) return;
        x.stock -= n;
        if (x.stock <= 0 && r.proprio !== moi.id) this.envoyerA(r.proprio, { t: "achat", texte: `📦 Rayon vide chez ${r.b.nom} : ${a.nom} est épuisé, réapprovisionnez !`, prix: 0 });
        // livraison
        if (genre === "nour") v.inventaire[id] = Math.min(20, (v.inventaire[id] || 0) + n);
        else if (genre === "bois") {
          const B = Vie.BOISSONS[id];
          this.ajouterBesoins(moi.id, B);
          if (B.alcool) v.ivresse = { v: ivresseDe(v) + B.alcool, t: maintenant };
          this.envoyer(ws, { t: "boisson", boisson: id, ivresse: Math.round(ivresseDe(v)) });
        }
        else if (genre === "prod") v.soinsAnimaux[id] = (v.soinsAnimaux[id] || 0) + (a.lot || 1) * n;
        else if (genre === "tel") { const T = E.telephone(id); v.telephones = [...(v.telephones || []), { id: T?.id || id, couleur: T?.couleurs[0], stockage: T?.stockages[0], paye: x.prix, achete: Date.now() }]; v.telephone = T?.id || id; }
        else if (genre === "app" || genre === "robot") v.stock[Number(id)] = Math.min(Vie.STOCK_MAX, (v.stock[Number(id)] || 0) + n);
        // l'argent de la vente : 90 % a l'entreprise, 10 % de taxe
        const gain = Math.round(total * (1 - F.TAXE_VENTE));
        r.b.caisse = Math.round((r.b.caisse || 0) + gain);
        this.recetteVille(total - gain);                                               // la taxe de 10 % : a la ville
        r.b.ventes = Math.round((r.b.ventes || 0) + gain);
        this.garderEntreprises();
        if (r.proprio !== moi.id) this.envoyerA(r.proprio, { t: "achat", texte: `🛍️ ${moi.nom} a acheté ${n} × ${a.nom} chez ${r.b.nom} : +${gain.toLocaleString("fr-FR")} F en caisse`, prix: 0 });
        this.compter(moi.id, "courses", n);
        this.envoyer(ws, { t: "achat", texte: `${a.emoji} ${n} × ${a.nom} (${r.b.nom})`, prix: total });
        this.envoyerVie(moi.id);
        this.garderVie(moi.id);
        return this.envoyer(ws, { t: "boutique", bid: r.b.id, nom: r.b.nom, type: r.b.type, niveau: r.b.niveau, proprio: this.nomDe(r.proprio), gerant: r.proprio === moi.id, caisse: r.proprio === moi.id ? Math.floor(r.b.caisse || 0) : undefined, rachats: r.proprio === moi.id ? [] : rachatsDe(r.b, v), ...vueArticles(r.b, r.proprio === moi.id) });
      }
      // ---------------- revendre a une boutique ce qu'on a dans son sac : 40 % du marche, paye par la caisse de la boutique
      case "boutique-revendre": {
        const r = await this.trouverBiz(String(m.bid));
        if (!r || !F.ENTREPRISES[r.b.type]?.boutique) return refus("Cette boutique n’existe plus.");
        if (r.proprio === moi.id) return refus("C’est votre boutique : réapprovisionnez-la plutôt.");
        if (!presGalerie()) return refus("Les boutiques sont à la galerie marchande (Plateau Mall).");
        const cle = String(m.cle);
        const x = r.b.articles?.[cle];
        const a = catalogueDe(r.b.type).find((q) => q.cle === cle);
        const [genre, id] = cle.split(":");
        if (!x || !a || (genre !== "nour" && genre !== "prod")) return refus("Cette boutique ne rachète pas cet article.");
        const lot = genre === "prod" ? a.lot || 1 : 1;
        const n = Math.max(1, Math.min(10, Math.floor(Number(m.n) || 1)));
        const sac = genre === "nour" ? v.inventaire : v.soinsAnimaux;
        if (!(sac[id] >= n * lot)) return refus("Vous n’en avez pas autant dans votre sac.");
        if (x.stock + n > F.MAX_STOCK) return refus("Le rayon est plein : la boutique ne peut plus en racheter.");
        const total = Math.round(a.prix * TAUX_RACHAT) * n;
        if ((r.b.caisse || 0) < total) return refus("La caisse de la boutique est trop juste pour vous racheter cela.");
        r.b.caisse = Math.round(r.b.caisse - total);
        x.stock += n;
        sac[id] -= n * lot;
        if (!sac[id]) delete sac[id];
        v.argent += total;
        this.garderEntreprises();
        this.envoyerA(r.proprio, { t: "achat", texte: `🔁 ${moi.nom} vous a revendu ${n} × ${a.nom} (−${total.toLocaleString("fr-FR")} F en caisse, +${n} en rayon)`, prix: 0 });
        this.envoyer(ws, { t: "achat", texte: `${a.emoji} ${n} × ${a.nom} revendu(s) à ${r.b.nom} : +${total.toLocaleString("fr-FR")} F`, prix: 0 });
        this.envoyerVie(moi.id);
        this.garderVie(moi.id);
        return this.envoyer(ws, { t: "boutique", bid: r.b.id, nom: r.b.nom, type: r.b.type, niveau: r.b.niveau, proprio: this.nomDe(r.proprio), gerant: false, rachats: rachatsDe(r.b, v), ...vueArticles(r.b, false) });
      }
      // ---------------- les associes (SARL) : le proprietaire garde au moins 51 %
      case "assoc-inviter": {
        const b = mienne(String(m.bid));
        if (!b) return refus("Ce n’est pas votre entreprise.");
        const cible = this.etats.get(Number(m.a));
        const part = Math.floor(Number(m.part) || 0);
        if (!cible || cible.id === moi.id) return refus("Cette personne n’est pas connectée.");
        b.associes = b.associes || [];
        if (b.associes.length >= 3) return refus("Trois associés au plus.");
        if (b.associes.some((x) => x.id === cible.id)) return refus("Déjà associé·e.");
        const dejaDonne = b.associes.reduce((s, x) => s + x.part, 0);
        if (part < 5 || dejaDonne + part > 49) return refus(`Parts de 5 % au moins ; vous gardez 51 % au minimum (déjà cédé : ${dejaDonne} %).`);
        const prix = Math.round(F.valeurEntreprise(b.type, b.niveau) * part / 100);
        this.invitationsAssoc = this.invitationsAssoc || new Map();
        this.invitationsAssoc.set(`${cible.id}:${b.id}`, { part, prix, de: moi.id, quand: maintenant });
        this.envoyerA(cible.id, { t: "assoc-demande", bid: b.id, nom: b.nom, de: moi.nom, part, prix });
        return this.envoyer(ws, { t: "achat", texte: `🤝 Proposition envoyée à ${cible.nom} (${part} % pour ${prix.toLocaleString("fr-FR")} F)`, prix: 0 });
      }
      case "assoc-reponse": {
        const cle = `${moi.id}:${String(m.bid)}`;
        const inv = this.invitationsAssoc?.get(cle);
        if (!inv || maintenant - inv.quand > 300000) return refus("Cette proposition a expiré.");
        this.invitationsAssoc.delete(cle);
        if (!m.oui) return this.envoyerA(inv.de, { t: "achat", texte: `${moi.nom} refuse l’association.`, prix: 0 });
        const r = await this.trouverBiz(String(m.bid));
        if (!r || r.proprio !== inv.de) return refus("L’entreprise n’existe plus.");
        const dejaDonne = (r.b.associes || []).reduce((s, x) => s + x.part, 0);
        if (dejaDonne + inv.part > 49 || (r.b.associes || []).length >= 3) return refus("Plus de parts disponibles.");
        let vp;
        try { vp = this.vieDe(inv.de) || await this.chargerVie(inv.de); } catch (e) { console.error("association : vie du proprietaire", e?.message); return refus("Le propriétaire est injoignable pour l’instant : rien n’a été débité, réessayez dans un instant."); }
        if (!this.payer(ws, moi.id, inv.prix, `${inv.part} % de ${r.b.nom}`)) return;
        vp.argent += inv.prix;
        this.garderVie(inv.de);
        r.b.associes = [...(r.b.associes || []), { id: moi.id, nom: moi.nom, part: inv.part, depuis: maintenant }];
        this.garderEntreprises();
        this.envoyerA(inv.de, { t: "achat", texte: `🤝 ${moi.nom} devient associé·e de ${r.b.nom} (${inv.part} %) : +${inv.prix.toLocaleString("fr-FR")} F`, prix: 0 });
        if (this.etats.get(inv.de)) { this.envoyerVie(inv.de); await this.envoyerBusiness(inv.de); }
        this.envoyer(ws, { t: "achat", texte: `🤝 Vous êtes associé·e de ${r.b.nom} : ${inv.part} % des bénéfices`, prix: inv.prix });
        return fini();
      }
      case "assoc-quitter": {
        const r = await this.trouverBiz(String(m.bid));
        const part = r?.b.associes?.find((x) => x.id === moi.id);
        if (!r || !part) return;
        const retour = Math.round(F.valeurEntreprise(r.b.type, r.b.niveau) * part.part / 100 * 0.8);
        r.b.associes = r.b.associes.filter((x) => x.id !== moi.id);
        v.argent += retour;
        this.garderEntreprises();
        this.envoyer(ws, { t: "achat", texte: `🤝 Vous quittez ${r.b.nom} : ${retour.toLocaleString("fr-FR")} F récupérés`, prix: 0 });
        if (this.etats.get(r.proprio)) await this.envoyerBusiness(r.proprio);
        return fini();
      }
      // ---------------- le studio : developper et publier des applications et des jeux
      case "app-creer": {
        const b = mienne(String(m.bid));
        if (!b || !F.ENTREPRISES[b.type]?.studio) return refus("Il faut un studio pour développer des applications.");
        const genre = entree(GENRES_APPS, String(m.genre)) ? String(m.genre) : "jeu";
        b.apps = b.apps || [];
        if (b.apps.length >= 8) return refus("Huit applications au plus par studio.");
        const nom = nettoyer(m.nom, 24);
        if (!nom) return refus("Donnez un nom à votre application.");
        if (!this.payerVille(ws, moi.id, COUT_DEV, `développer « ${nom} »`)) return;
        b.apps.push({ id: `a${maintenant.toString(36)}${Math.floor(Math.random() * 100).toString(36)}`, nom, genre, version: 1, pret: maintenant + DUREE_DEV * this.echelle(), publie: false, prix: 0, installs: 0, revenus: 0 });
        this.garderEntreprises();
        this.objectif(moi.id, "app");
        this.envoyer(ws, { t: "achat", texte: `🧑‍💻 « ${nom} » est en développement…`, prix: COUT_DEV });
        return fini();
      }
      case "app-publier": case "app-ameliorer": {
        const b = mienne(String(m.bid));
        const app = b?.apps?.find((x) => x.id === String(m.id));
        if (!app) return;
        if (m.action === "app-publier") {
          if (app.pret > maintenant) return refus("L’application n’est pas encore prête : le développement est en cours.");
          app.prix = Math.max(0, Math.min(50000, Math.floor(Number(m.prix) || 0)));
          app.publie = true;
          this.envoyer(ws, { t: "achat", texte: `🚀 « ${app.nom} » est publiée sur le Store (${app.prix ? `${app.prix.toLocaleString("fr-FR")} F` : "gratuite"})`, prix: 0 });
        } else {
          if (app.pret > maintenant) return refus("Attendez la fin du développement.");
          const cout = 60000 * app.version;
          if (app.version >= 5) return refus("Version maximale.");
          if (!this.payerVille(ws, moi.id, cout, `la version ${app.version + 1} de « ${app.nom} »`)) return;
          app.version++;
          app.pret = maintenant + DUREE_DEV * 0.5 * this.echelle();
          this.envoyer(ws, { t: "achat", texte: `🧑‍💻 « ${app.nom} » passe en version ${app.version} (développement en cours)`, prix: cout });
        }
        this.garderEntreprises();
        return fini();
      }
      case "store-liste": {
        const apps = [];
        for (const [pid, liste] of Object.entries(ent)) for (const b of liste) for (const a of b.apps || []) if (a.publie && a.pret <= maintenant) apps.push({ id: `${b.id}:${a.id}`, nom: a.nom, genre: a.genre, version: a.version, prix: a.prix, installs: a.installs, studio: b.nom, proprio: this.nomDe(Number(pid)), installee: Boolean(v.apps?.[`${b.id}:${a.id}`]), mienne: Number(pid) === moi.id });
        apps.sort((x, y) => y.installs - x.installs || y.version - x.version);
        return this.envoyer(ws, { t: "store", apps: apps.slice(0, 60), installees: Object.keys(v.apps || {}).length });
      }
      case "store-installer": {
        const [bid, aid] = String(m.id).split(":");
        const r = await this.trouverBiz(bid);
        const app = r?.b.apps?.find((x) => x.id === aid);
        if (!app?.publie) return refus("Application introuvable.");
        v.apps = v.apps || {};
        if (entree(v.apps, String(m.id))) return refus("Déjà installée.");
        if (app.prix && !this.payer(ws, moi.id, app.prix, `l’application « ${app.nom} »`)) return;
        v.apps[m.id] = { depuis: maintenant, usage: 0 };
        app.installs++;
        const gain = Math.round(app.prix * 0.7);                                       // 30 % pour le Store
        r.b.caisse = Math.round((r.b.caisse || 0) + gain);
        if (app.prix) this.recetteVille(app.prix - gain);                              // le Store est a la ville
        app.revenus = (app.revenus || 0) + gain;
        r.b.ventes = Math.round((r.b.ventes || 0) + gain);
        this.garderEntreprises();
        if (r.proprio !== moi.id && gain) this.envoyerA(r.proprio, { t: "achat", texte: `📲 ${moi.nom} a installé « ${app.nom} » : +${gain.toLocaleString("fr-FR")} F en caisse`, prix: 0 });
        this.envoyer(ws, { t: "achat", texte: `📲 « ${app.nom} » installée`, prix: app.prix });
        await fini();
        return this.actionCommerce(ws, moi, { action: "store-liste" }, maintenant);
      }
      case "app-utiliser": {
        const [bid, aid] = String(m.id).split(":");
        const inst = entree(v.apps, String(m.id));
        const r = await this.trouverBiz(bid);
        const app = r?.b.apps?.find((x) => x.id === aid);
        if (!inst || !app) return refus("Installez d’abord l’application (appli Store).");
        if (maintenant - (inst.dernier || 0) < 120000 * this.echelle()) return refus("Une pause avant de la rouvrir (2 min).");
        inst.dernier = maintenant;
        const G = GENRES_APPS[app.genre];
        const k = 1 + 0.15 * (app.version - 1);
        this.ajouterBesoins(moi.id, Object.fromEntries(Object.entries(G.effet).map(([c, x]) => [c, Math.round(x * k)])));
        if (G.xp) this.gagner(moi.id, { xp: Math.round(G.xp * k) }, `${G.emoji} ${app.nom}`);
        // chaque utilisation rapporte au studio (dans la limite du jour : sinon un compte ferait tourner ses propres applis)
        const ecoP = this.vieDe(r.proprio) ? this.ecoDe(r.proprio) : null;
        const micro = ecoP ? Math.max(0, Math.min(50 * app.version, Eco.MICRO_STUDIO_JOUR - ecoP.micro)) : 0;
        if (ecoP) ecoP.micro += micro;
        r.b.caisse = Math.round((r.b.caisse || 0) + micro);
        r.b.ventes = Math.round((r.b.ventes || 0) + micro);
        app.revenus = (app.revenus || 0) + micro;
        this.garderEntreprises();
        this.envoyer(ws, { t: "achat", texte: `${G.emoji} « ${app.nom} » : bon moment !`, prix: 0 });
        return fini();
      }
      default:
    }
    void admin;
  };
}
