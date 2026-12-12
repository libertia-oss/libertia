// Les voyages entre les villes (cote serveur) : avion, bateau, voiture (voir lib/jeux/voyages.js). Le navigateur demande, le serveur
// VERIFIE (ou l'on est, le prix, le delai, la voiture) puis fait payer et garde un billet.
// Messages { t: "vie", action: "voy-etat" | "voy-partir" | "voy-arriver" } (prefixe « voy », voir P.MODULES_VIE) ; reponses { t: "voy", type }.
//
// Le BILLET est ecrit en base (D1, table villa_voyages), pas dans une ville : un seul billet en cours par membre (index unique).
//  1. depart  : verifications, paiement, billet « route » ecrit, voiture retiree du garage de depart (si voiture) ;
//  2. arrivee : le navigateur demande l'arrivee une fois le temps ecoule ; le serveur l'envoie dans la ville d'arrivee ;
//  3. livraison (a l'entree dans la ville d'arrivee) : la voiture est ajoutee, puis le billet passe a « livre ».
// Si la connexion coupe, rien ne se perd : a la prochaine entree (n'importe quelle ville) le billet reprend la ou il en etait. La
// livraison est idempotente (marqueur v.voyLivres) : ni voiture perdue, ni voiture en double, meme si le serveur redemarre au milieu.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as A from "../lib/jeux/aeroport.js";
import * as VV from "../lib/jeux/villes.js";
import * as Y from "../lib/jeux/voyages.js";

const garees = (s) => s.garees?.();
const local = (moi) => V.versLocal(moi.x, moi.z);
const pres = (moi, p, r) => { if (!V.dansZone(moi.x, moi.z)) return false; const l = local(moi); return Math.hypot(l.x - p.x, l.z - p.z) <= r; };

export function installerVoyages(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), voy: actionVoyage };

  // ---------------------------------------------------------------- le registre des billets (D1)
  P.voyBase = async function () {
    const base = this.env?.DB;
    if (!base) return null;
    await this.latenceEssai?.();          // (essai local seulement : la latence de la vraie base, voir ville-villes.js)
    try { await this.schema?.(); } catch (e) { console.error("voyages: schema", e?.message); return null; }
    return base;
  };
  const ligne = (r) => (r ? { id: r.id, membre: r.membre_id, de: r.de, vers: r.vers, mode: r.mode, prix: r.prix, veh: r.vehicule || null, depart: r.depart_ms, arrivee: r.arrivee_ms, etat: r.etat } : null);
  P.voyEnCours = async function (id) {
    const base = await this.voyBase();
    if (!base) return null;
    return ligne(await base.prepare("SELECT * FROM villa_voyages WHERE membre_id = ? AND etat = 'route' LIMIT 1").bind(id).first());
  };
  P.voyDernierDepart = async function (id) {
    const base = await this.voyBase();
    if (!base) return 0;
    const r = await base.prepare("SELECT depart_ms FROM villa_voyages WHERE membre_id = ? AND etat <> 'annule' AND mode <> 'route' ORDER BY depart_ms DESC LIMIT 1").bind(id).first();
    return r?.depart_ms || 0;
  };
  // ecrit le billet ; vaut null si un autre billet est deja en cours (index unique) ou si la base refuse
  P.voyCreer = async function (t) {
    const base = await this.voyBase();
    if (!base) return null;
    try {
      const r = await base.prepare("INSERT INTO villa_voyages (membre_id, de, vers, mode, prix, vehicule, depart_ms, arrivee_ms, etat) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'route')").bind(t.membre, t.de, t.vers, t.mode, t.prix, t.veh, t.depart, t.arrivee).run();
      return r?.meta?.last_row_id || null;
    } catch (e) { console.error("voyages: billet", e?.message); return null; }
  };
  // fait passer le billet de « route » a « livre » ou « annule » ; vrai seulement pour celui qui le ferme le premier
  P.voyClore = async function (id, etat) {
    const base = await this.voyBase();
    if (!base) return false;
    try {
      const r = await base.prepare("UPDATE villa_voyages SET etat = ? WHERE id = ? AND etat = 'route'").bind(etat, id).run();
      return (r?.meta?.changes || 0) > 0;
    } catch (e) { console.error("voyages: cloture", e?.message); return false; }
  };

  // ce que le navigateur voit d'un billet
  P.voyVue = function (t, maintenant = Date.now()) {
    const d = VV.VILLES[t.vers];
    return { id: t.id, mode: t.mode, de: t.de, vers: t.vers, nom: d?.nom || t.vers, emoji: d?.emoji || "", prix: t.prix, veh: t.veh, vehNom: t.veh ? Vie.VEHICULES[t.veh]?.nom || t.veh : null, reste: Math.max(0, t.arrivee - maintenant), duree: Math.max(0, t.arrivee - t.depart), route: t.mode === "voiture" ? Y.liaisonRoute(t.de, t.vers)?.nom || "" : t.mode === "route" ? `${VV.VILLES[t.de]?.nom || ""} → ${d?.nom || ""}` : "" };
  };

  // ---------------------------------------------------------------- le depart
  // mode : « avion » | « bateau » | « voiture » ; renvoie vrai si le billet est parti
  P.voyPartir = async function (ws, moi, mode, versBrut, maintenant = Date.now()) {
    const refus = (message) => { this.envoyer(ws, { t: "erreur", message }); return false; };
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    if (!v) return false;
    mode = Y.modeValide(mode);
    const vers = VV.villeValide(String(versBrut || ""));
    const de = this.villeId();
    if (!mode || !vers || vers === de) return refus("Cette destination n’existe pas.");
    if (mode === "route" && !Y.routeExiste(de, vers)) return refus("🛣️ La route nationale relie seulement les deux villes d’un même pays.");
    if (!Y.trajetExiste(mode, de, vers)) return refus(mode === "voiture" ? `🛣️ Pas de route de ${VV.VILLES[de].nom} à ${VV.VILLES[vers].nom} : prenez le bateau ou l’avion.` : "Ce trajet n’existe pas.");
    if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
    if ((this.act?.(moi.id).recherche || 0) > 0) return refus("🚨 Un recherché ne quitte pas la ville.");
    // le delai entre deux voyages (compte depuis le depart precedent, toutes villes confondues) et un seul billet a la fois
    if (await this.voyEnCours(moi.id)) return refus("Vous avez déjà un voyage en cours.");
    const dernier = mode === "route" ? 0 : await this.voyDernierDepart(moi.id);          // (la route nationale : aucun delai, c'est la meme carte)
    const delai = Y.DELAI_VOYAGE_MS * (this.echelle?.() || 1);
    if (maintenant - dernier < delai) return refus(`⏳ Vous venez de voyager : prochain départ dans ${Math.ceil((delai - (maintenant - dernier)) / 1000)} s.`);
    if (!(await this.voyBase())) return refus("Les voyages ne sont pas ouverts pour l’instant.");
    // ou l'on est : le comptoir (ou la voiture au peage)
    let prix = Y.prixTrajet(mode, de, vers);
    let veh = null;
    if (mode === "avion") {
      const propre = Boolean(this.aeroCode?.(moi)) && A.surAeroport(local(moi).x, local(moi).z, 4);         // son propre appareil, a l'aeroport : gratuit
      if (propre) prix = 0;
      else if (!pres(moi, A.TERMINAL.comptoir, 14) && !pres(moi, Y.AEROGARE.comptoir, Y.PORTEE_COMPTOIR)) return refus("Prenez votre billet à l’aérogare du centre (ou au comptoir de l’aéroport international).");
    } else if (mode === "route") {
      // la route nationale : au bout de la ville (sortie du boulevard a l'est de la capitale, pont a l'ouest de l'autre ville), en roulant
      // ou a pied ; sa voiture ou sa moto vient avec soi, un vehicule loue, prete ou vole reste ici (on continue a pied)
      const l = local(moi);
      if (!V.dansZone(moi.x, moi.z) || !Y.surSortieNationale(de, l.x, l.z)) return refus("🛣️ La route nationale part du bout de la ville : continuez tout droit sur le boulevard.");
      const type = moi.volant;
      const d = type && Vie.VEHICULES[type];
      if (Y.voyageableRoute(d) && (moi.role === "admin" || (v.vehicules.includes(type) && !v.volees?.[type] && moi.vol?.type !== type && !this.estRange?.(moi.id, type)))) veh = type;
    } else if (mode === "train") {
      if (!pres(moi, Y.GARE_TRAIN.entree, Y.GARE_TRAIN.portee)) return refus("Les billets de train se prennent à la gare (à côté de la gare routière).");
    } else if (mode === "bateau") {
      if (!pres(moi, Y.GARE_MARITIME.comptoir, Y.PORTEE_COMPTOIR)) return refus("Les billets de bateau se prennent à la gare maritime (au bord de la lagune).");
    } else {
      if (!pres(moi, Y.PEAGE.point, Y.PEAGE.portee)) return refus("Rendez-vous au péage (bout est du boulevard Giscard-d’Estaing), au volant de votre voiture.");
      const type = moi.volant;
      const d = type && Vie.VEHICULES[type];
      if (!Y.voyageable(d)) return refus("La route se prend au volant de SA voiture (ni moto, ni vélo, ni bateau, ni avion).");
      const admin = moi.role === "admin";
      if (!admin && (!v.vehicules.includes(type) || v.volees?.[type] || moi.vol?.type === type)) return refus("Cette voiture n’est pas à vous : seule votre propre voiture voyage.");
      veh = type;
    }
    // le paiement (le serveur seul decide du prix)
    const nom = `${Y.MODES[mode].emoji} ${mode === "route" ? "Route nationale :" : mode === "voiture" ? (VV.memePays(de, vers) ? "Route" : "Péage") : "Billet"} ${VV.VILLES[vers].nom}`;
    if (prix && !this.payerVille(ws, moi.id, prix, nom)) return false;
    const sec = Y.secondesTrajet(mode, de, vers);
    const billet = { membre: moi.id, de, vers, mode, prix, veh, depart: maintenant, arrivee: maintenant + sec * 1000 };
    v.voyBillet = true;
    const id = await this.voyCreer(billet);
    const rembourser = (message) => { v.voyBillet = false; if (prix) v.argent += prix; this.garderVie(moi.id); this.envoyerVie(moi.id); return refus(message); };
    if (!id) return rembourser("Voyage impossible pour l’instant" + (prix ? " : vous n’avez pas été débité." : "."));
    billet.id = id;
    // la voiture quitte le garage de depart (SON vehicule voyage : il arrivera avec le billet)
    if (veh) {
      const admin = moi.role === "admin";
      if (!admin && veh !== Vie.VEHICULE_OFFERT) {
        if (!v.vehicules.includes(veh)) { await this.voyClore(id, "annule"); return rembourser("Voyage annulé : la voiture a changé de propriétaire."); }
        v.vehicules = v.vehicules.filter((k) => k !== veh);
        for (const g of Object.keys(v.rangees || {})) v.rangees[g] = v.rangees[g].filter((k) => k !== veh);
      }
      garees(this)?.delete(`p${moi.id}`);
      moi.volant = null; moi.vol = null;
      this.diffuserGarees?.();
    } else if (mode === "route" && moi.volant) {
      // (un vehicule qui n'est pas a soi reste dans la ville quittee : on le lache, il redevient une voiture garee comme une autre)
      garees(this)?.delete(`p${moi.id}`);
      moi.volant = null; moi.vol = null;
      this.diffuserGarees?.();
    }
    this.garderVie(moi.id);
    try { await this.viderVies(); } catch (e) { console.error("voyages: sauvegarde", e?.message); }
    if (prix) { this.envoyer(ws, { t: "achat", texte: nom, prix }); this.venteBusiness?.("transport", prix); }
    this.envoyerVie(moi.id);
    this.envoyer(ws, { t: "voy", type: "traversee", ticket: this.voyVue(billet, maintenant) });
    return true;
  };

  // ---------------------------------------------------------------- l'arrivee (a l'entree dans une ville, sur toute connexion)
  // v.voyBillet : la vie sait qu'un billet est en cours (pose AVANT d'ecrire le billet) ; sans lui, aucune lecture de la base
  // a l'entree (chaque entree dans une ville passe ici : pas de requete D1 pour ceux qui ne voyagent pas)
  P.entreeVoyage = async function (ws, moi) {
    const v = this.vieDe(moi.id);
    if (!v?.voyBillet) return;
    const t = await this.voyEnCours(moi.id);
    if (!t) { v.voyBillet = false; this.garderVie(moi.id); return; }
    const maintenant = Date.now();
    if (t.arrivee > maintenant) return this.envoyer(ws, { t: "voy", type: "traversee", ticket: this.voyVue(t, maintenant), reprise: true });
    if (t.vers !== this.villeId()) return this.voyager?.(moi, t.vers, { mode: t.mode });
    return this.voyLivrer(ws, moi, t);
  };

  P.voyLivrer = async function (ws, moi, t) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    if (!v || t.vers !== this.villeId()) return;
    v.voyLivres = Array.isArray(v.voyLivres) ? v.voyLivres : [];
    if (t.veh && !v.voyLivres.includes(t.id)) {
      if (!v.vehicules.includes(t.veh)) v.vehicules.push(t.veh);
      v.voyLivres.push(t.id);
      v.voyLivres = v.voyLivres.slice(-30);
      this.garderVie(moi.id);
      await this.viderVies();                              // d'abord la voiture en lieu sur, ensuite seulement le billet est ferme
    }
    await this.voyClore(t.id, "livre");
    v.voyBillet = false;
    this.garderVie(moi.id);
    this.envoyerVie(moi.id);
    this.envoyer(ws, { t: "voy", type: "arrivee", mode: t.mode, ville: t.vers, nom: VV.VILLES[t.vers]?.nom || "", lieu: t.mode === "route" ? Y.arriveeNationale(t.vers) : Y.ARRIVEES[t.mode] || Y.AEROGARE.entree, veh: t.veh || null, vehNom: t.veh ? Vie.VEHICULES[t.veh]?.nom || t.veh : null });
  };
}

async function actionVoyage(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  switch (m.action) {
    case "voy-etat": {
      const mode = Y.modeValide(String(m.mode || ""));
      const de = this.villeId();
      const [t, dernier] = await Promise.all([this.voyEnCours(moi.id), this.voyDernierDepart(moi.id)]);
      const attente = Math.max(0, Y.DELAI_VOYAGE_MS * (this.echelle?.() || 1) - (maintenant - dernier));
      const voit = mode ? Y.trajetsDepuis(mode, de).map((x) => ({ ...x, nom: VV.VILLES[x.vers].nom, emoji: VV.VILLES[x.vers].emoji, continent: VV.VILLES[x.vers].continent })) : [];
      return this.envoyer(ws, { t: "voy", type: "etat", mode, ville: de, trajets: voit, attente, ticket: t ? this.voyVue(t, maintenant) : null, voiture: mode === "voiture" ? voitureDe(this, moi) : null, delai: Y.DELAI_VOYAGE_MS });
    }
    case "voy-partir": return this.voyPartir(ws, moi, String(m.mode || ""), String(m.vers || ""), maintenant);
    case "voy-arriver": {
      const t = await this.voyEnCours(moi.id);
      if (!t) return this.envoyer(ws, { t: "voy", type: "libre" });
      if (maintenant < t.arrivee - Y.MARGE_ARRIVEE_MS) return this.envoyer(ws, { t: "voy", type: "traversee", ticket: this.voyVue(t, maintenant), reprise: true });
      if (t.vers === this.villeId()) return this.voyLivrer(ws, moi, t);
      if (typeof this.voyager !== "function") return refus("Voyage indisponible.");
      if (moi.voyOrdreLe && maintenant - moi.voyOrdreLe < 10000) return;      // (double clic : l'ordre de voyager est deja donne)
      moi.voyOrdreLe = maintenant;
      const ok = await this.voyager(moi, t.vers, { mode: t.mode });
      if (ok === false) moi.voyOrdreLe = 0;                                   // (la ville d'arrivee n'a pas repondu : on pourra reessayer)
      return ok;
    }
    default:
  }
}

// la voiture que le joueur conduit, si elle peut voyager (pour afficher « votre 4x4 voyage avec vous »)
function voitureDe(serveur, moi) {
  const type = moi.volant;
  const d = type && Vie.VEHICULES[type];
  if (!Y.voyageable(d)) return null;
  const v = serveur.vieDe(moi.id);
  if (moi.role !== "admin" && (!v?.vehicules.includes(type) || v.volees?.[type] || moi.vol?.type === type)) return null;
  return { type, nom: d.nom, emoji: d.emoji };
}
