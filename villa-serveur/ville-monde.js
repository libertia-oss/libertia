// Les voitures de la ville (cote serveur) : celle qu'on gare, qu'on peut condamner (verrou) ou non, le vol de voiture
// facon GTA (seulement les voitures NON condamnees : celles des autres joueurs et celles de la rue), et le retour
// des voitures de la rue volees. Le navigateur demande, le serveur verifie ou l'on est et ce qui est permis.
// Les voitures garees ne sont gardees qu'en memoire : un redemarrage du serveur les efface (chacun rappelle la sienne).
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Lux from "../lib/jeux/vehicules-luxe.js";

const MAX_GAREES = 60;
const PORTEE = 7;                                  // on prend une voiture a moins de 7 m
// les modeles 3D permis (voir villa-client/conduite.js)
const MODELES_3D = new Set(["taxi", "sedan", "hatchback-sports", "suv", "sedan-sports", "delivery", "van", "race-future", "race", "truck", "police", "ambulance"]);
const TYPES = new Set(["course", ...Object.keys(Vie.VEHICULES).filter((k) => Vie.VEHICULES[k].sorte === "voiture")]);

const propre = (g) => ({ id: g.id, proprio: g.proprio, nom: g.nom, type: g.type, modele: g.modele, couleur: g.couleur, x: g.x, z: g.z, rot: g.rot, verrou: g.verrou, volee: g.volee, perso: g.perso || null });

export function installerMonde(Villa) {
  const P = Villa.prototype;

  // Les voitures garees survivent a l'hibernation de l'objet (il s'endort quand personne ne bouge) : on les garde dans le
  // stockage et on les recharge au premier besoin.
  P.chargerVoitures = async function () {
    if (this.voituresChargees) return;
    this.voituresChargees = true;
    try {
      const brut = await this.ctx.storage.get("voitures");
      this.voituresGarees = new Map((brut?.garees || []).map((g) => [g.id, g]));
      const t = Date.now();
      this.decorVole = new Map((brut?.decor || []).filter(([, fin]) => fin > t));
      this.compteurVol = brut?.compteur || 0;
    } catch (e) { console.error("voitures non rechargees", e?.message); }
  };
  P.garderVoitures = function () {
    this.ctx.storage.put("voitures", { garees: [...this.garees().values()], decor: [...this.decorPris()], compteur: this.compteurVol || 0 }).catch((e) => console.error("voitures non gardees", e?.message));
  };
  P.garees = function () {
    this.voituresGarees = this.voituresGarees || new Map();
    return this.voituresGarees;
  };
  P.decorPris = function () {
    this.decorVole = this.decorVole || new Map();
    const t = Date.now();
    for (const [k, fin] of this.decorVole) if (fin < t) this.decorVole.delete(k);
    return this.decorVole;
  };

  P.vueGarees = function () {
    return { t: "garees", liste: [...this.garees().values()].map(propre), decor: [...this.decorPris()] };
  };
  P.envoyerGarees = async function (ws) {
    await this.chargerVoitures();
    this.envoyer(ws, this.vueGarees());
  };
  P.diffuserGarees = function () {
    this.garderVoitures();
    this.diffuser(this.vueGarees());
  };

  // l'adresse du garage (la maison) de chaque voleur signale, pour la victime : { type -> { x, z, nom } } en coordonnees locales de la ville
  P.voleursDe = function (v) {
    const r = {};
    for (const [type, x] of Object.entries(v.volees || {})) {
      if (!x.signale || !x.parId) continue;
      const pid = Object.keys(this.parcelles || {}).find((k) => this.parcelles[k]?.id === x.parId);
      const p = pid && this.pv.parcelle(pid);
      if (p) r[type] = { x: Math.round((p.x0 + p.x1) / 2), z: Math.round((p.z0 + p.z1) / 2), nom: x.par };
    }
    return r;
  };
  // un voleur arrete : les voitures qu'il a gardees dans son garage retournent a leurs proprietaires
  P.restituerVoitures = async function (voleurId) {
    const v = this.vieDe(voleurId);
    if (!v?.voles?.length) return;
    const liste = v.voles;
    v.voles = [];
    for (const x of liste) {
      v.vehicules = (v.vehicules || []).filter((k) => k !== x.type || k === Vie.VEHICULE_OFFERT);
      if (v.degats) delete v.degats[x.type];
      const o = x.proprio ? await this.chargerVie(x.proprio) : null;
      if (!o) continue;
      o.vehicules = [...new Set([...(o.vehicules || []), x.type])];
      if (o.volees) delete o.volees[x.type];
      this.garderVie(x.proprio);
      const nom = Vie.VEHICULES[x.type]?.nom || "votre voiture";
      this.envoyerA?.(x.proprio, { t: "achat", texte: `🚔 La police a arrêté le voleur : ${nom} vous est rendue !`, prix: 0 });
      if (this.etats.has(x.proprio)) this.envoyerVie(x.proprio); else { await this.viderVies?.(); this.vies?.delete(x.proprio); }
    }
    this.garderVie(voleurId);
    this.envoyerVie(voleurId);
  };

  // m : { action, ... } venu d'un membre (voir vie.js, actionVie)
  P.actionVoiture = async function (ws, moi, m, maintenant) {
    await this.chargerVoitures();
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    if (!V.dansZone(moi.x, moi.z)) return refus("Les voitures sont en ville.");
    if (maintenant - (moi.derniereVoiture || 0) < 400) return;
    moi.derniereVoiture = maintenant;
    const v = this.vieDe(moi.id);
    const admin = moi.role === "admin";
    const garees = this.garees();
    const proche = (x, z, portee = PORTEE) => Math.hypot(moi.x - Number(x), moi.z - Number(z)) <= portee;
    switch (m.action) {
      // on descend : la voiture reste la, a sa place (condamnee ou non)
      case "garer": {
        const type = String(m.type || "");
        if (!TYPES.has(type)) return;
        const modele = MODELES_3D.has(m.modele) ? m.modele : null;
        if (!proche(m.x, m.z, 10)) return refus("Garez-vous près de vous.");
        const mienne = admin || this.vehiculesPour(moi.id).includes(type);
        const volee = Boolean(m.volee) && moi.volant === type;
        if (!mienne && !volee) return;
        const id = volee ? `s${(this.compteurVol = (this.compteurVol || 0) + 1)}` : `p${moi.id}`;
        // sa propre voiture : une seule a la fois (on rappelle la sienne, l'ancienne disparait)
        if (!volee) garees.delete(id);
        const proprio = volee ? 0 : this.proprioVehicule(moi.id, type);       // la voiture prêtée par son conjoint reste GAREE AU NOM de son proprietaire
        if (!volee) for (const [k, g] of garees) if (g.proprio === proprio && g.type === type && !g.volee) garees.delete(k);        // jamais deux exemplaires
        const x = Number(m.x); const z = Number(m.z);
        if (!Number.isFinite(x) || !Number.isFinite(z)) return;
        // une voiture volee garee : son proprietaire est celui que le SERVEUR a note au vol (jamais celui annonce par le navigateur,
        // sinon on « volerait » a distance la voiture de n'importe qui en garant la sienne, puis on la revendrait a la casse)
        const vol = volee && moi.vol?.type === type ? moi.vol : null;
        garees.set(id, { id, proprio: volee ? vol?.proprio || 0 : proprio, nom: volee ? String(vol?.nom || "").slice(0, 30) : (proprio === moi.id ? moi.nom : this.nomDe(proprio)), type, modele, couleur: String(m.couleur || "#2D9CF6").slice(0, 9), x, z, rot: Number(m.rot) || 0, verrou: Boolean(m.verrou), volee, t: maintenant });
        // pas plus de MAX_GAREES voitures : on retire les plus anciennes
        while (garees.size > MAX_GAREES) garees.delete([...garees.values()].sort((a, b) => a.t - b.t)[0].id);
        moi.volant = null;
        return this.diffuserGarees();
      }
      case "verrou": {
        const g = garees.get(`p${moi.id}`);
        if (!g) return refus("Votre voiture n’est pas garée ici : appelez-la depuis le téléphone (Garage).");
        if (!proche(g.x, g.z, 25) && !admin) return refus("Approchez-vous de votre voiture.");
        g.verrou = Boolean(m.verrou);
        this.envoyer(ws, { t: "achat", texte: g.verrou ? "🔒 Voiture condamnée : personne ne peut la prendre." : "🔓 Voiture ouverte : n’importe qui peut la prendre.", prix: 0 });
        return this.diffuserGarees();
      }
      // monter dans une voiture garee : la sienne, ou celle d'un autre si elle n'est pas condamnee (vol)
      case "prendre": {
        const g = garees.get(String(m.id));
        if (!g) return refus("Cette voiture n’est plus là.");
        if (!proche(g.x, g.z)) return refus("Approchez-vous de la voiture.");
        const mienne = this.estLeSien(moi.id, g.proprio);                         // son propre vehicule (meme s'il avait ete vole puis abandonne) : on le reprend
        if (!mienne && g.verrou) return refus("🔒 Voiture condamnée : impossible de la prendre.");
        garees.delete(g.id);
        moi.volant = g.type;
        moi.vol = null;
        if (mienne && v?.volees?.[g.type]) { delete v.volees[g.type]; this.garderVie(moi.id); this.envoyerVie(moi.id); }
        this.envoyer(ws, { t: "prise", id: g.id, type: g.type, modele: g.modele, couleur: g.couleur, x: g.x, z: g.z, rot: g.rot, proprio: g.proprio, nomProprio: g.nom, volee: !mienne, perso: g.perso || null });
        this.diffuserGarees();
        if (!mienne && g.proprio && g.proprio !== moi.id) {
          // le vol est note : le proprietaire verra « voiture volee » dans son garage ; le voleur pourra la mettre dans le sien
          moi.vol = { type: g.type, proprio: g.proprio, nom: g.nom, depuis: maintenant };
          // (le modele de base, offert a tout le monde, ne se « perd » pas : son proprietaire en a toujours un autre)
          if (g.type !== Vie.VEHICULE_OFFERT) {
            const victime = await this.chargerVie(g.proprio);
            victime.volees[g.type] = { par: moi.nom, parId: moi.id, quand: maintenant, definitif: false };
            this.garderVie(g.proprio);
            if (this.etats.has(g.proprio)) this.envoyerVie(g.proprio); else { await this.viderVies(); this.vies?.delete(g.proprio); }
          }
          this.envoyerA(g.proprio, { t: "vol", nom: moi.nom, voiture: Vie.VEHICULES[g.type]?.nom || "voiture" });
          this.crimeVol?.(moi, g.proprio);
          { const ac = this.act?.(moi.id); if (ac?.recherche > 0 && !ac.delit) ac.delit = "vol-voiture"; }
        }
        return;
      }
      // une voiture de la rue (le decor) : seulement si elle n'est pas condamnee ; elle revient quelques minutes plus tard
      case "voler-decor": {
        const id = String(m.id || "");
        if (!/^d-?\d+_-?\d+$/.test(id)) return;
        const [a, b] = id.slice(1).split("_").map(Number);
        const x = a / 2 + V.OX; const z = b / 2 + V.OZ;
        if (!proche(x, z)) return refus("Approchez-vous de la voiture.");
        if (V.decorCondamnee(id)) return refus("🔒 Voiture condamnée : impossible de la prendre.");
        const pris = this.decorPris();
        if (pris.has(id)) return refus("Quelqu’un vient de la prendre.");
        const type = TYPES.has(m.type) ? m.type : "woro";
        pris.set(id, maintenant + V.DUREE_VOL_DECOR);
        moi.volant = type;
        moi.vol = null;
        this.envoyer(ws, { t: "prise", id, decor: true, type, modele: MODELES_3D.has(m.modele) ? m.modele : "sedan", x, z, rot: Number(m.rot) || 0, volee: true });
        this.declarerDelit?.(moi, `🚨 VOL DE VOITURE : ${moi.nom} vole une voiture dans la rue !`, 1, "vol-voiture");
        this.diffuserGarees();
        this.crimeVol?.(moi, 0);
        return;
      }
      // une voiture volee a un joueur : on la met tout de suite dans son garage (elle quitte celui de la victime), ou on la revend a la casse
      case "voler-garage": {
        const vol = moi.vol;
        if (!vol || moi.volant !== vol.type) return refus("Vous ne conduisez pas une voiture volée.");
        const D = Vie.VEHICULES[vol.type];
        if (!D || D.sorte !== "voiture" || D.cache) return refus("Ce véhicule ne peut pas être gardé.");
        if (vol.type === Vie.VEHICULE_OFFERT) return refus("C’est le modèle de base : tout le monde en a déjà un. Abandonnez-la.");
        const mode = m.mode === "casse" ? "casse" : "garage";
        const aDeja = admin || this.vehiculesDe(moi.id).includes(vol.type);
        if (mode === "garage" && aDeja) return refus("Ce modèle est déjà dans votre garage : revendez-la à la casse.");
        const victime = vol.proprio ? await this.chargerVie(vol.proprio) : null;
        if (victime && vol.type !== Vie.VEHICULE_OFFERT && !victime.vehicules.includes(vol.type)) return refus("Cette voiture n’appartient plus à personne : abandonnez-la.");       // pas de copie d'une voiture deja prise
        if (victime && vol.type !== Vie.VEHICULE_OFFERT) {
          victime.vehicules = victime.vehicules.filter((k) => k !== vol.type);
          victime.volees[vol.type] = { par: moi.nom, parId: moi.id, quand: maintenant, definitif: true };
          if (victime.degats) delete victime.degats[vol.type];
          this.garderVie(vol.proprio);
          if (this.etats.has(vol.proprio)) this.envoyerVie(vol.proprio); else { await this.viderVies(); this.vies?.delete(vol.proprio); }
        }
        if (mode === "garage") {
          v.vehicules = [...new Set([...v.vehicules, vol.type])];
          if (vol.proprio) v.voles = [...(v.voles || []).filter((x) => !(x.type === vol.type && x.proprio === vol.proprio)), { type: vol.type, proprio: vol.proprio, nom: vol.nom }].slice(-20);
          this.envoyer(ws, { t: "achat", texte: `🏠 ${D.emoji} ${D.nom} est dans votre garage !`, prix: 0 });
        } else {
          const prix = Math.round((D.prix || 0) * 0.3 / 50) * 50;
          v.argent += prix;
          this.envoyer(ws, { t: "achat", texte: `♻️ ${D.nom} revendue à la casse : +${Vie.francs(prix)}`, prix: 0 });
        }
        this.garderVie(moi.id);
        moi.volant = null;
        moi.vol = null;
        this.envoyer(ws, { t: "vol-garage-ok", type: vol.type, mode });
        return this.envoyerVie(moi.id);
      }
      // la victime signale le vol a la police : les policiers sont alertes, le voleur devient recherche (des qu'il est en ligne)
      case "signaler-vol": {
        const type = String(m.type || "");
        const x = v?.volees?.[type];
        if (!x) return refus("Cette voiture n’a pas été volée.");
        if (x.signale) return refus("Déjà signalé à la police.");
        x.signale = true;
        const voleur = x.parId ? await this.chargerVie(x.parId) : null;
        if (voleur) { voleur.signale = true; this.garderVie(x.parId); }
        const e = this.etats.get(x.parId);
        const nom = Vie.VEHICULES[type]?.nom || "une voiture";
        if (e) this.declarerDelit?.(e, `🚨 VOL SIGNALÉ : ${e.nom} a volé ${nom} à ${moi.nom} !`, 2, "vol-voiture");
        else this.alerterPolice?.({ id: x.parId, nom: x.par, x: moi.x, z: moi.z }, `🚨 VOL SIGNALÉ : ${x.par} a volé ${nom} à ${moi.nom} (hors ligne).`, 2);
        this.garderVie(moi.id);
        this.envoyer(ws, { t: "achat", texte: `🚔 La police est prévenue : ${x.par} est recherché. Son garage est marqué sur votre téléphone (Garage). Si on l’arrête, votre voiture vous est rendue.`, prix: 0 });
        return this.envoyerVie(moi.id);
      }
      // rappeler SA voiture (depuis le telephone) : elle apparait a cote de soi, et l'ancienne exemplaire disparait
      case "appeler-voiture": {
        const type = String(m.type || "");
        if (!(admin || this.vehiculesPour(moi.id).includes(type)) || !TYPES.has(type)) return refus("Ce véhicule n’est pas dans votre garage.");
        const proprio = admin ? moi.id : this.proprioVehicule(moi.id, type);       // le conjoint qui vous prete sa voiture en reste le proprietaire
        const vp = proprio === moi.id ? v : this.vieDe(proprio);
        if (vp?.volees?.[type]) return refus(`🚨 Voiture volée par ${vp.volees[type].par} : retrouvez-la (téléphone > Garage > Repère) ou reprenez-la.`);
        if (this.estRange?.(proprio, type)) return refus("🅿️ Cette voiture est rangée dans un garage : allez la sortir à l’entrée du garage (téléphone > Garage).");
        garees.delete(`p${moi.id}`);
        for (const [k, g] of garees) if (g.proprio === proprio && g.type === type && !g.volee) garees.delete(k);     // jamais deux exemplaires d'un vehicule prete
        moi.volant = type;
        moi.vol = null;
        this.diffuserGarees();
        return this.envoyer(ws, { t: "prise", id: `p${moi.id}`, type, appelee: true, x: moi.x, z: moi.z, rot: moi.r, proprio, nomProprio: proprio === moi.id ? moi.nom : this.nomDe(proprio), volee: false });
      }
      default:
    }
  };
}
