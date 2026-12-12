// Le CRIME du monde d'un pays (cote serveur) : cambrioler une maison non verrouillee, braquer une entreprise, revendre sur le dark web, se faire arreter.
// Tout vient du navigateur est hostile : le bien est cherche par entree() dans la table, la place du joueur est celle que le serveur a recue, le butin est tire ICI,
// les durees sont mesurees ICI, l'argent ne bouge que par le serveur. Regles : lib/jeux/crime-monde.js.
// Messages { t: "vie", action: "crime-etat" | "crime-verrou" | "crime-cambrioler-debut|fin" | "crime-braquer-debut|fin" | "crime-dark-vendre" | "crime-dark-acheter" | "crime-arreter" } ;
// reponses { t: "crime", type: "etat" | "debut" | "fin" | "refus" }.
import * as K from "../lib/jeux/crime-monde.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Regions from "../lib/jeux/cartes/regions.js";
import { TABLES } from "../lib/jeux/cartes/donnees/index.js";
import { entree } from "../lib/jeux/surs.js";

export function installerCrimeMonde(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), crime: actionCrime };

  P.donneesCrime = async function (id) {
    this.crimeDonnees = this.crimeDonnees || new Map();
    if (this.crimeDonnees.has(id)) return this.crimeDonnees.get(id);
    let d = null; try { d = await this.ctx.storage.get(`crime:${id}`); } catch { /* lecture impossible */ }
    if (this.crimeDonnees.has(id)) return this.crimeDonnees.get(id);
    const butin = {}; for (const [k, n] of Object.entries(d?.butin || {})) if (Object.hasOwn(K.OBJETS, k) && Number.isFinite(n) && n > 0) butin[k] = Math.floor(n);
    d = { butin, crochets: Math.max(0, Math.min(20, Math.floor(Number(d?.crochets) || 0))), rech: Number(d?.rech) || 0, dernier: Number(d?.dernier) || 0, volVoiture: Number(d?.volVoiture) || 0, vendu: d?.vendu && d.vendu.jour === Vie.jourDe() ? d.vendu : { jour: Vie.jourDe(), total: 0 } };
    this.crimeDonnees.set(id, d); return d;
  };
  P.garderCrime = function (id) { const d = this.crimeDonnees?.get(id); if (d) this.ctx.storage.put(`crime:${id}`, { butin: d.butin, crochets: d.crochets, rech: d.rech, dernier: d.dernier, volVoiture: d.volVoiture || 0, vendu: d.vendu }).catch((e) => console.error("crime non garde", e?.message)); };
}

async function actionCrime(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "crime", type: "refus", message });
  const pays = this.paysMonde?.(); const action = String(m.action || "");
  // le dark web se joint de partout (butin garde dans cette salle) ; le reste (coups, verrou, arrestation) se passe dans le monde du pays
  const horsMonde = !pays || moi.monde !== pays; const dark = action === "crime-etat" || action.startsWith("crime-dark");
  if (horsMonde && !dark) return refus("Cela se passe dans le monde de ce pays.");
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id); if (!v) return;
  const d = await this.donneesCrime(moi.id); const jour = Vie.jourDe(); this.crimeCibles = this.crimeCibles || {};     // (la memoire de la salle peut avoir ete videe entre le debut et la fin d'un coup)
  const table = pays ? TABLES[pays] : null; const R = pays ? Regions.REGIONS[pays] : null;
  if (!horsMonde) { await this.chargerPropMonde(); await this.chargerEntreprises(); }
  const vue = () => this.envoyer(ws, {
    t: "crime", type: "etat", argent: Math.floor(v.argent), recherche: Math.max(0, d.rech - maintenant), crochets: d.crochets, venduAujourdhui: d.vendu.total, plafond: K.VENTE_JOUR_MAX,
    butin: Object.entries(d.butin).map(([id, n]) => ({ id, n, nom: K.OBJETS[id].nom, emoji: K.OBJETS[id].emoji, prix: K.prixDark(id, jour) })),
    catalogue: [{ id: K.CROCHET.id, nom: K.CROCHET.nom, emoji: K.CROCHET.emoji, prix: K.CROCHET.prix }],
  });
  const pres = (b) => Math.hypot(moi.x - (b.x + R.x0), moi.z - (b.z + R.z0)) <= K.PROXIMITE;
  const recherche = (texte, etoiles) => { d.rech = maintenant + K.RECHERCHE_MS; this.alerterPolice?.(moi, texte, etoiles); this.garderCrime(moi.id); };

  if (action === "crime-etat" || action === "crime-dark-etat") return vue();

  // ---------------------------------------------------------------- verrouiller / deverrouiller SA porte
  if (action === "crime-verrou") {
    const lot = String(m.lot || ""); const o = this.propMonde[lot]?.o?.[moi.id]; if (!o || !entree(table, lot)) return refus("Ce bien n’est pas à vous.");
    o.ferme = Boolean(m.ferme); this.garderPropMonde();
    this.envoyer(ws, { t: "crime", type: "fin", texte: o.ferme ? "🔒 Porte verrouillée : un cambrioleur aura plus de mal." : "🔓 Porte déverrouillée." });
    return this.envoyer(ws, { t: "prop", lot, biens: this.vueBiens(moi.id), bien: { lot, mien: { mode: o.m, n: o.n, ferme: Boolean(o.ferme) }, cat: entree(table, lot).c, prix: entree(table, lot).p, loyer: entree(table, lot).l, unites: entree(table, lot).u, accueil: entree(table, lot).a, pris: Object.keys(this.propMonde[lot].o).length } });
  }

  // ---------------------------------------------------------------- cambriolage / braquage : debut puis fin (la duree est mesuree par le serveur)
  if (action === "crime-cambrioler-debut" || action === "crime-braquer-debut") {
    const cambr = action === "crime-cambrioler-debut"; const lot = String(m.lot || ""); const b = entree(table, lot);
    if (!b) return refus("Ce bien n’existe pas."); if (!pres(b)) return refus("Il faut être devant la porte.");
    if (this.enPrison?.(moi.id) || this.estKO?.(moi.id)) return refus("Impossible pour le moment.");
    if (d.rech > maintenant) return refus("Vous êtes recherché : faites-vous oublier avant un nouveau coup.");
    if (maintenant - d.dernier < K.PAUSE_JOUEUR_MS) return refus("Trop tôt : la police patrouille. Attendez quelques minutes.");
    if (maintenant - (this.crimeCibles[`${cambr ? "c" : "b"}:${lot}`] || 0) < K.PAUSE_CIBLE_MS) return refus("Cette cible vient d’être visitée : elle est sur ses gardes.");
    let cible = null; let alarme = false; let message = "";
    if (cambr) {
      if (b.c !== "maison" && b.c !== "immeuble") return refus("On ne cambriole qu’une maison ou un appartement.");
      const autres = Object.entries(this.propMonde[lot]?.o || {}).filter(([id]) => Number(id) !== moi.id); if (!autres.length) return refus("Personne n’habite ici : rien à voler.");
      const ouverts = autres.filter(([, o]) => !o.ferme); cible = Number((ouverts[0] || autres[0])[0]);
      if (!ouverts.length) {                                                                // toutes les portes sont fermees : il faut un kit de crochetage
        if (d.crochets < 1) return refus("La porte est verrouillée. Il faut un kit de crochetage (dark web).");
        d.crochets--; this.garderCrime(moi.id);
        if (Math.random() > K.CROCHET.reussite) { alarme = true; message = "🗝️ Le crochet casse : l’alarme se déclenche !"; }
        else message = "🗝️ Le verrou cède.";
      } else message = "🚪 La porte n’est pas fermée à clé…";
    } else {
      if (b.c !== "local") return refus("On braque une entreprise installée dans un local commercial.");
      for (const [pid, liste] of Object.entries(this.entreprises || {})) for (const e of liste) if (e.lot === lot && Number(pid) !== moi.id) cible = Number(pid);
      if (cible == null) return refus("Aucune entreprise d’un autre joueur dans ce local.");
    }
    if (alarme) { this.crimeCibles[`c:${lot}`] = maintenant; d.dernier = maintenant; recherche(`🚨 Alarme de cambriolage : ${b.n}`, 2); this.avertirJoueur?.(cible, "🚨 Alarme de cambriolage", `Quelqu’un a tenté de forcer la porte de « ${b.n} ».`); return this.envoyer(ws, { t: "crime", type: "fin", texte: message + " Fuyez !" }); }
    this.etatMonde(moi.id).crime = { cambr, lot, t0: maintenant, cible }; this.garderEtatMonde(ws, moi);
    return this.envoyer(ws, { t: "crime", type: "debut", cambr, ms: cambr ? K.DUREE_CAMBRIOLAGE_MS : K.DUREE_BRAQUAGE_MS, texte: cambr ? `${message} Vous fouillez la maison…` : "🔫 « Les mains en l’air ! Ouvrez la caisse ! »" });
  }
  if (action === "crime-cambrioler-fin" || action === "crime-braquer-fin") {
    const et = this.etatMonde(moi.id); const k = et.crime; et.crime = null; const cambr = action === "crime-cambrioler-fin";
    if (!k || k.cambr !== cambr) return refus("Aucune opération en cours.");
    const b = entree(table, k.lot); if (!b || !pres(b)) return this.envoyer(ws, { t: "crime", type: "fin", texte: "Vous vous êtes éloigné : opération annulée." });
    const duree = cambr ? K.DUREE_CAMBRIOLAGE_MS : K.DUREE_BRAQUAGE_MS; const ecoule = maintenant - k.t0;
    if (ecoule < duree - 600) return refus("Trop tôt."); if (ecoule > duree + 90000) return this.envoyer(ws, { t: "crime", type: "fin", texte: "Vous avez traîné : opération annulée." });
    this.crimeCibles[`${cambr ? "c" : "b"}:${k.lot}`] = maintenant; d.dernier = maintenant;
    if (cambr) {
      const butin = K.butinCambriolage(Math.random, b.p); const liste = [];
      for (const [id, n] of Object.entries(butin)) { d.butin[id] = Math.min(99, (d.butin[id] || 0) + n); liste.push(`${n} × ${K.OBJETS[id].emoji} ${K.OBJETS[id].nom}`); }
      recherche(`🚨 Cambriolage signalé : ${b.n}`, 2);
      this.avertirJoueur?.(k.cible, "🏠 Cambriolage !", `« ${b.n} » a été cambriolé : ${liste.join(", ")} ont disparu. La police est prévenue. Pensez à verrouiller votre porte !`);
      this.envoyer(ws, { t: "crime", type: "fin", texte: `🎒 Butin : ${liste.join(", ")}. Revendez-le sur le dark web. La police vous cherche !` });
    } else {
      const liste = this.entreprises?.[k.cible] || []; const e = liste.find((x) => x.lot === k.lot);
      if (!e || (e.caisse || 0) < K.CAISSE_MIN) return this.envoyer(ws, { t: "crime", type: "fin", texte: "La caisse est presque vide : le jeu n’en valait pas la chandelle." });
      const somme = Math.min(K.BUTIN_MAX, Math.floor(e.caisse * K.PART_CAISSE)); e.caisse -= somme; this.garderEntreprises?.();
      d.butin.liasse = Math.min(2_000_000, (d.butin.liasse || 0) + somme);
      recherche(`🚨 Braquage signalé : ${e.nom}`, 3);
      this.avertirJoueur?.(k.cible, "🔫 BRAQUAGE", `« ${e.nom} » a été braquée : ${Vie.francs(somme)} ont été emportés de la caisse. La police est prévenue.`);
      this.envoyer(ws, { t: "crime", type: "fin", texte: `💵 ${Vie.francs(somme)} d’argent sale dans le sac. Blanchissez-le sur le dark web ! La police vous cherche !` });
    }
    this.garderCrime(moi.id); return vue();
  }

  // ---------------------------------------------------------------- voler une voiture de la circulation : une voiture a conduire 20 min (comme une location) et a revendre, mais la police est prevenue
  if (action === "crime-voler-voiture") {
    if (this.enPrison?.(moi.id) || this.estKO?.(moi.id)) return refus("Impossible pour le moment.");
    if (d.rech > maintenant) return refus("Vous êtes recherché : faites-vous oublier avant un nouveau vol.");
    if (maintenant - (d.volVoiture || 0) < K.PAUSE_VOITURE_MS) return refus("Pas deux vols de voiture à la suite : attendez quelques minutes.");
    if (moi.loue && moi.loue.fin > maintenant) return refus("Rendez d’abord la voiture que vous conduisez.");
    d.volVoiture = maintenant; d.butin.voiture = Math.min(20, (d.butin.voiture || 0) + 1);
    moi.loue = { type: "woro", fin: maintenant + K.DUREE_VOL_VOITURE_MS, volee: true }; this.garderEtatMonde(ws, moi);
    recherche("🚨 Vol de voiture signalé", 2); this.garderCrime(moi.id);
    this.envoyer(ws, { t: "monde-voiture", fin: moi.loue.fin });
    this.envoyer(ws, { t: "crime", type: "fin", texte: "🚗 Voiture volée ! Vous avez 20 minutes avant qu’on la retrouve. La police vous cherche : revendez-la sur le dark web." });
    return vue();
  }

  // ---------------------------------------------------------------- le dark web : revendre le butin (38 a 65 %), acheter un kit de crochetage
  if (action === "crime-dark-vendre") {
    const id = String(m.id || ""); if (!Object.hasOwn(K.OBJETS, id)) return refus("Objet inconnu."); const stock = d.butin[id] || 0; if (stock < 1) return refus("Vous n’en avez pas.");
    if (d.vendu.jour !== jour) d.vendu = { jour, total: 0 };
    const n = Math.max(1, Math.min(stock, Math.floor(Number(m.n) || 1))); const unite = K.prixDark(id, jour); let total = unite * n;
    const reste = K.VENTE_JOUR_MAX - d.vendu.total; if (reste <= 0) return refus("Le réseau ne blanchit plus rien aujourd’hui : revenez demain.");
    let nVendus = n; if (id !== "liasse" && total > reste) { nVendus = Math.max(1, Math.floor(reste / unite)); total = unite * nVendus; }
    if (id === "liasse") { nVendus = Math.min(n, reste / unite >= 1 ? Math.floor(reste / unite) : 0); total = Math.floor(nVendus * 0.7); if (nVendus < 1) return refus("Le réseau ne blanchit plus rien aujourd’hui : revenez demain."); }
    d.butin[id] -= nVendus; if (d.butin[id] <= 0) delete d.butin[id]; d.vendu.total += id === "liasse" ? nVendus : total;
    v.argent += total; this.saisirSurGain?.(moi.id, v, total); this.garderVie(moi.id); this.garderCrime(moi.id); this.envoyerVie(moi.id);
    this.envoyer(ws, { t: "achat", texte: `🕶️ Dark web : ${nVendus} × ${K.OBJETS[id].emoji} ${K.OBJETS[id].nom} → +${Vie.francs(total)}`, prix: 0 }); return vue();
  }
  if (action === "crime-dark-acheter") {
    if (m.id !== K.CROCHET.id) return refus("Article inconnu."); if (d.crochets >= 5) return refus("Vous avez déjà 5 kits.");
    if (!this.payerVille(ws, moi.id, K.CROCHET.prix, K.CROCHET.nom)) return; d.crochets++; this.garderCrime(moi.id); this.envoyerVie(moi.id); return vue();
  }

  // ---------------------------------------------------------------- un policier arrete un « recherche » tout proche : butin saisi, amende, prime
  if (action === "crime-arreter") {
    if (!this.estPolicier?.(moi.id)) return refus("Seuls les policiers peuvent arrêter quelqu’un.");
    const cible = Number(m.cible); const e = this.etats?.get(cible); if (!e || cible === moi.id) return refus("Personne à arrêter.");
    const dc = await this.donneesCrime(cible); if (dc.rech <= maintenant) return refus("Cette personne n’est pas recherchée.");
    if (Math.hypot(e.x - moi.x, e.z - moi.z) > 8) return refus("Approchez-vous à moins de 8 mètres.");
    let saisi = 0; for (const [id, n] of Object.entries(dc.butin)) saisi += (id === "liasse" ? n : K.OBJETS[id].valeur * n);
    dc.butin = {}; dc.rech = 0; this.garderCrime(cible);
    const vc = this.vieDe(cible); if (vc) { const amende = Math.min(Math.max(0, vc.argent), K.AMENDE); vc.argent -= amende; this.recetteVille?.(amende); this.garderVie(cible); this.envoyerVie(cible); }
    this.avertirJoueur?.(cible, "👮 ARRESTATION", `Un policier vous a arrêté : butin saisi (${Vie.francs(saisi)}) et amende de ${Vie.francs(K.AMENDE)}.`);
    const prime = Math.min(40000, Math.floor(saisi * K.PRIME_POLICE)); if (prime > 0) this.gagner?.(moi.id, { argent: prime, sansHumeur: true }, "👮 Prime d’arrestation");
    return this.envoyer(ws, { t: "crime", type: "fin", texte: `👮 Arrestation réussie : ${Vie.francs(saisi)} saisis${prime ? `, prime ${Vie.francs(prime)}` : ""}.` });
  }
}
