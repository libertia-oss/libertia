// Les amendes (vehicule dans un espace prive), les degats des voitures (chocs) et la reparation au garage, cote serveur.
// Messages { t: "vie", action: "amende" | "voiture-choc" | "voiture-reparer" }.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Lux from "../lib/jeux/vehicules-luxe.js";
import * as Ch from "../lib/jeux/chocs.js";

const TYPE_DE_CODE = Vie.TYPE_DE_CODE;

export function installerGarage(Villa) {
  const P = Villa.prototype;

  // abime la voiture « type » de ce membre (en memoire s'il est en ligne, sinon on charge sa vie)
  P.abimer = async function (idMembre, type, points) {
    if (!VEHICULES_ABIMABLES.has(type)) return null;
    const v = this.vieDe(idMembre) || await this.chargerVie(idMembre);
    if (!v) return null;
    if (!this.vehiculesDe(idMembre).includes(type) && this.etats.get(idMembre)?.role !== "admin") return null;      // une voiture volee n'est a personne
    v.degats = v.degats || {}; v.degatsT = v.degatsT || {};
    v.degats[type] = Math.min(100, Math.round((v.degats[type] || 0) + points));
    v.degatsT[type] = Date.now();                       // (la reparation seule repart de ce choc)
    this.garderVie(idMembre);
    if (this.etats.get(idMembre)) this.envoyerVie(idMembre);
    return v.degats[type];
  };

  // L3 : la voiture se repare toute seule (100 -> 0 en ~2 min) quand elle est a l'arret ou sans conducteur. Appele par `bouge`, au plus
  // toutes les 10 s par joueur. Ne donne ni ne retire d'argent ; le garage payant reste instantane.
  P.tickReparation = function (moi, maintenant) {
    if (maintenant - (moi.tRep || 0) < 10000) return;
    moi.tRep = maintenant;
    const v = this.vieDe(moi.id);
    if (!v?.degats) return;
    v.degatsT = v.degatsT || {};
    let change = false;
    for (const type of Object.keys(v.degats)) {
      const d = v.degats[type];
      if (!(d > 0)) { delete v.degats[type]; continue; }
      const roule = TYPE_DE_CODE[moi.a] === type && (moi.vit || 0) >= 1;
      const t0 = v.degatsT[type] || maintenant;
      v.degatsT[type] = maintenant;
      if (roule) continue;
      const apres = Math.round(Ch.reparerAuTemps(d, (maintenant - t0) / 1000) * 10) / 10;
      if (apres !== d) { v.degats[type] = apres <= 0.05 ? 0 : apres; change = true; }
    }
    if (change) { this.garderVie(moi.id); this.envoyerVie(moi.id); }
  };

  P.actionGarage = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const l = this.posLocale(moi);
    switch (m.action) {
      // ---------------- un vehicule dans un espace prive : amende
      case "amende": {
        if (!l || !(moi.a >= 22)) return;
        const L = this.pv.lieuPrive(l.x, l.z, -1.5);                                        // arrete a la porte : on tolere un peu autour
        if (!L) return;
        if (moi.role === "admin" || (v.metier === "police" && this.policierEnService?.(moi.id))) return;
        moi.derniereAmende = moi.derniereAmende || 0;
        if (maintenant - moi.derniereAmende < 20000 * this.echelle()) return;
        moi.derniereAmende = maintenant;
        const montant = Math.min(Math.floor(v.argent), V.AMENDE);
        v.argent -= montant;
        this.compter(moi.id, "amendes");
        this.garderVie(moi.id);
        this.envoyer(ws, { t: "amende", montant, lieu: L.nom });
        return this.envoyerVie(moi.id);
      }
      // ---------------- un choc : sa voiture, et celle qu'on a percutee, s'abiment
      case "voiture-choc": {
        if (!(moi.a >= 27) || !V.dansZone(moi.x, moi.z)) return;
        if (maintenant - (moi.dernierChoc || 0) < 900) return;
        moi.dernierChoc = maintenant;
        const force = Math.max(0, Math.min(1, Number(m.force) || 0));
        if (force < 0.12) return;
        // les points viennent de la VITESSE d'impact (rien sous 15 km/h, fort au-dessus de 80 : lib/jeux/chocs.js) ; le navigateur annonce
        // `kmh`, borne par la vitesse maximale du vehicule (jamais d'argent en jeu : seuls les degats de la voiture changent)
        const kmhAnnonce = m.kmh === undefined ? force * 15 * 3.6 : m.kmh;
        const points = Ch.degatsImpact(Ch.vitesseCrediblede(kmhAnnonce, 60));
        if (!points) return;
        const pointsCible = Math.min(points, 44);              // (la voiture d'un autre : jamais plus qu'avant, meme si un navigateur triche sur la vitesse)
        const mienne = TYPE_DE_CODE[moi.a];
        if (mienne) await this.abimer(moi.id, mienne, points);
        try { this.chocVehicule?.(moi, String(m.cible || ""), force, maintenant); } catch (e) { console.error("choc", e?.message); }
        // la cible : une voiture garee, ou le vehicule d'un autre joueur
        const cible = String(m.cible || "");
        if (cible.startsWith("garee:")) {
          const g = this.garees().get(cible.slice(6));
          if (g?.proprio && g.proprio !== moi.id && g.type && Math.hypot(g.x - moi.x, g.z - moi.z) < 8) {
            const etat = await this.abimer(g.proprio, g.type, pointsCible);
            if (etat !== null) this.envoyerA(g.proprio, { t: "choc-recu", nom: moi.nom, force, etat });
          }
        } else if (cible.startsWith("joueur:")) {
          const e = this.etats.get(Number(cible.slice(7)));
          const t = e && TYPE_DE_CODE[e.a];
          if (e && t && e.id !== moi.id && Math.hypot(e.x - moi.x, e.z - moi.z) < 8) {
            const etat = await this.abimer(e.id, t, pointsCible);
            if (etat !== null) this.envoyerA(e.id, { t: "choc-recu", nom: moi.nom, force, etat });
          }
        }
        return;
      }
      // ---------------- le garage : reparer
      case "voiture-reparer": {
        const type = String(m.type);
        const d = (v.degats || {})[type] || 0;
        if (!Vie.VEHICULES[type] || d <= 0) return refus("Cette voiture n’a rien à réparer.");
        const L = this.pv.lieu("garage");
        if (!l || !(l.x > L.x0 - 8 && l.x < L.x1 + 8 && l.z > L.z0 - 8 && l.z < L.z1 + 8) && moi.role !== "admin") return refus("Les réparations se font au garage de Soléra.");
        // la competence Mecanique (facon Sims) : -5 % par niveau
        const prix = Math.round(Vie.coutReparation(type, d) / (this.bonusSims?.(moi.id, "mecanique") || 1));
        if (prix && !this.payerVille(ws, moi.id, prix, `réparer ${Vie.VEHICULES[type].nom}`)) return;
        this.venteBusiness?.("garage", prix);
        v.degats[type] = 0;
        this.reparerVehicule?.(moi.id, type);
        this.compter(moi.id, "reparations");
        this.envoyer(ws, { t: "achat", texte: `🔧 ${Vie.VEHICULES[type].nom} remise à neuf !`, prix });
        this.garderVie(moi.id);
        return this.envoyerVie(moi.id);
      }
      // ---------------- l'atelier de personnalisation (au garage) : peinture, finition, jantes, vitres, neons, kit, plaque
      case "perso-acheter": {
        const type = String(m.type);
        if (!Lux.personnalisable(type)) return refus("Ce véhicule ne se personnalise pas à l’atelier.");
        if (!this.vehiculesDe(moi.id).includes(type) && moi.role !== "admin") return refus("Ce véhicule n’est pas à vous.");
        const L = this.pv.lieu("garage");
        if (!l || !(l.x > L.x0 - 8 && l.x < L.x1 + 8 && l.z > L.z0 - 8 && l.z < L.z1 + 8) && moi.role !== "admin") return refus("La personnalisation se fait à l’atelier du garage de Soléra.");
        v.perso = v.perso || {};
        const avant = v.perso[type] || {};
        const apres = Lux.normaliserPerso(m.perso);
        const { total } = Lux.prixPerso(Vie.VEHICULES[type]?.prix || 0, avant, apres);
        if (total && !this.payerVille(ws, moi.id, total, `personnaliser ${Vie.VEHICULES[type].nom}`)) return;
        this.venteBusiness?.("garage", total);
        v.perso[type] = apres;
        this.compter(moi.id, "personnalisations");
        this.garderVie(moi.id);
        // ma voiture garee change aussi, et les joueurs autour voient la nouvelle peinture
        const g = this.garees?.().get(`p${moi.id}`);
        if (g && g.type === type) { g.perso = apres; this.diffuserGarees?.(); }
        this.diffuser({ t: "perso-veh", id: moi.id, type, p: apres });
        this.envoyer(ws, { t: "achat", texte: `🎨 ${Vie.VEHICULES[type].nom} personnalisée !`, prix: total });
        return this.envoyerVie(moi.id);
      }
      // la personnalisation d'un vehicule d'un autre joueur (pour le dessiner)
      case "perso-de": {
        const id = Number(m.id);
        const type = String(m.type);
        if (!Lux.personnalisable(type)) return;
        const va = this.vieDe(id);
        return this.envoyer(ws, { t: "perso-veh", id, type, p: va?.perso?.[type] || {} });
      }
      default:
    }
  };
}
const VEHICULES_ABIMABLES = new Set(Object.keys(Vie.VEHICULES).filter(Vie.estVoiture));
