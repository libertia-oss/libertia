// Les garages facon GTA V : un garage integre a chaque maison (1 a 6 places), des garages seuls a acheter (revente 60 %).
// Un vehicule range quitte la rue (la liste des voitures garees) : il ne peut plus etre vole ni mis en fourriere.
// Etat du joueur : v.rangees = { idGarage: [type, ...] }, v.garagesSeuls = [idSite] ; idGarage = identifiant de parcelle ou « g1 »...
// Messages { t: "vie", action: "garage-acheter" | "garage-revendre" | "garage-ranger" | "garage-sortir" }.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as G from "../lib/jeux/garages.js";

export function installerGarages(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), garage: actionGarage };

  // les proprietaires des garages seuls (un site, un proprietaire) : { idSite: idMembre }
  P.sitesGarage = async function () {
    if (!this.sitesGaragePris) this.sitesGaragePris = (await this.ctx.storage.get("sites-garage")) || {};
    return this.sitesGaragePris;
  };

  // ses garages : { gid, nom, places, x, z, rot, genre, rangees:[types] } (coordonnees locales de la ville)
  P.garagesDe = function (id) {
    const v = this.vieDe(id);
    if (!v) return [];
    const liste = [];
    for (const pid of v.parcelles || []) {
      const p = this.parcelles?.[pid];
      const e = G.entreeMaison(pid, this.pv);
      if (!p || p.id !== id || !e) continue;
      liste.push({ gid: pid, genre: "maison", nom: pid === "pyo" ? "Garage de la villa" : `Garage de la maison ${pid}`, places: G.placesMaison(p.achetee, pid), ...e });
    }
    for (const sid of v.garagesSeuls || []) {
      const s = G.site(sid);
      const e = s && G.entreeSite(s, this.pv);
      if (s && e) liste.push({ gid: sid, genre: "seul", nom: s.nom, places: s.places, valeur: G.prixRevente(s), ...e });
    }
    const possedes = new Set(this.vehiculesDe(id));
    for (const g of liste) g.rangees = ((v.rangees || {})[g.gid] || []).filter((t, i, a) => possedes.has(t) && a.indexOf(t) === i).slice(0, g.places);
    return liste;
  };
  // le garage ou ce vehicule est range (ou null)
  P.garageOu = function (id, type) {
    return this.garagesDe(id).find((g) => g.rangees.includes(type)) || null;
  };
  P.estRange = function (id, type) { return Boolean(this.garageOu(id, type)); };

  P.vueGarages = function (id) {
    const v = this.vieDe(id);
    const pris = this.sitesGaragePris || {};
    return {
      mes: this.garagesDe(id),
      sites: G.SITES.filter((s) => G.entreeSite(s, this.pv)).map((s) => ({ id: s.id, nom: s.nom, places: s.places, prix: s.prix, ...G.entreeSite(s, this.pv), libre: !pris[s.id], moi: (v?.garagesSeuls || []).includes(s.id) })),          // (H4d : seulement les sites de CETTE ville)
      max: G.MAX_GARAGES_SEULS,
    };
  };
}

async function actionGarage(ws, moi, m, maintenant) {
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  if (!v) return;
  const admin = moi.role === "admin";
  const fini = (texte, prix = 0) => {
    this.garderVie(moi.id);
    if (texte) this.envoyer(ws, { t: "achat", texte, prix });
    this.envoyerVie(moi.id);
  };
  const pres = (g) => {
    if (!V.dansZone(moi.x, moi.z)) return false;
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    return Math.hypot(l.x - g.x, l.z - g.z) <= G.PORTEE_ENTREE;
  };
  const sites = await this.sitesGarage();
  switch (m.action) {
    case "garage-liste":
      return this.envoyerVie(moi.id);

    case "garage-acheter": {
      const s = G.site(String(m.site || ""));
      if (!s) return refus("Ce garage n’existe pas.");
      if (!G.entreeSite(s, this.pv)) return refus("Ce garage n’existe pas dans cette ville.");          // (H4d : un site d'un quartier d'une autre ville serait paye pour rien)
      if (sites[s.id]) return refus("Ce garage appartient déjà à quelqu’un.");
      if ((v.garagesSeuls || []).length >= G.MAX_GARAGES_SEULS) return refus(`Vous avez déjà ${G.MAX_GARAGES_SEULS} garages seuls : le maximum.`);
      if (!this.payer(ws, moi.id, s.prix, s.nom)) return;
      sites[s.id] = moi.id;                                 // pris avant tout await : pas de double vente
      v.garagesSeuls = [...(v.garagesSeuls || []), s.id];
      await this.ctx.storage.put("sites-garage", sites);
      return fini(`🅿️ ${s.nom} est à vous (${s.places} places)`, s.prix);
    }
    case "garage-revendre": {
      const s = G.site(String(m.site || ""));
      if (!s || !(v.garagesSeuls || []).includes(s.id) || sites[s.id] !== moi.id) return refus("Ce garage n’est pas à vous.");
      const montant = G.prixRevente(s);
      v.garagesSeuls = v.garagesSeuls.filter((k) => k !== s.id);
      if (v.rangees) delete v.rangees[s.id];                // les voitures rangees ressortent : elles restent a vous, rappelez-les du telephone
      delete sites[s.id];
      v.argent += montant;
      this.recetteVille?.(-montant);
      await this.ctx.storage.put("sites-garage", sites);
      return fini(`🅿️ ${s.nom} revendu (60 %) : +${Vie.francs(montant)}. Vos voitures sont de nouveau dehors.`);
    }
    // entrer dans le garage au volant : le vehicule est range
    case "garage-ranger": {
      const type = String(m.type || "");
      const d = Vie.VEHICULES[type];
      if (!G.rangeable(d)) return refus("Ce véhicule ne se range pas au garage.");
      const g = this.garagesDe(moi.id).find((x) => x.gid === String(m.gid || ""));
      if (!g) return refus("Ce garage n’est pas à vous.");
      if (!pres(g)) return refus("Approchez-vous de l’entrée du garage.");
      if (moi.volant !== type || moi.vol) return refus("Entrez avec votre propre véhicule.");
      if (!admin && !(v.vehicules || []).includes(type)) return refus("Ce véhicule n’est pas à vous.");
      if (v.volees?.[type]) return refus("Ce véhicule est volé.");
      if (this.estRange(moi.id, type)) return refus("Déjà rangé.");
      if (g.rangees.length >= g.places) return refus(`Garage plein (${g.places} places).`);
      v.rangees = v.rangees || {};
      v.rangees[g.gid] = [...g.rangees, type];
      // plus de voiture dans la rue : rien a voler, rien a mettre en fourriere
      const garees = this.garees();
      for (const [k, x] of garees) if (x.proprio === moi.id && x.type === type && !x.volee) garees.delete(k);
      moi.volant = null;
      this.diffuserGarees?.();
      this.envoyer(ws, { t: "garage-ok", gid: g.gid, type, rangee: true });
      return fini(`🅿️ ${d.emoji} ${d.nom} rangée au ${g.nom} (${g.rangees.length + 1}/${g.places})`);
    }
    // la ressortir depuis le menu du garage : elle apparait a l'entree
    case "garage-sortir": {
      const type = String(m.type || "");
      const g = this.garagesDe(moi.id).find((x) => x.gid === String(m.gid || ""));
      if (!g || !g.rangees.includes(type)) return refus("Cette voiture n’est pas dans ce garage.");
      if (!pres(g)) return refus("Allez à l’entrée du garage pour la sortir.");
      if (moi.volant) return refus("Descendez d’abord de votre véhicule.");
      v.rangees[g.gid] = g.rangees.filter((k) => k !== type);
      this.garderVie(moi.id);
      moi.derniereVoiture = 0;
      await this.actionVoiture(ws, moi, { action: "appeler-voiture", type }, maintenant);
      return this.envoyerVie(moi.id);
    }
    default:
  }
}
