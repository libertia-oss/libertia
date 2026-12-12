// L'action en ville (cote serveur) : braquer la banque, la police, les armes, l'arrestation et la prison. Facon film
// d'action : un joueur peut braquer la banque (la police est prevenue sur son telephone), il est « recherche » (de 1 a 5
// etoiles) et porte une arme ; les policiers (un emploi : on postule au commissariat) le poursuivent, tirent, le
// menottent ; il va en prison (des cellules, une peine qui raccourcit avec les activites) ; s'il seme la police, il garde
// le butin. Le jeu reste un jeu : les armes etourdissent (K.-O. de quelques secondes), personne n'est blesse pour de vrai,
// et seuls les policiers en service et les recherches se tirent dessus (aucun joueur ordinaire n'est jamais touche).
// Tout est decide ICI : le navigateur demande, le serveur verifie (ou l'on est, qui est qui).
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as C from "../lib/jeux/competences.js";
import * as Eco from "../lib/jeux/economie.js";
import * as A from "../lib/jeux/armes.js";
import * as B from "../lib/jeux/braquages.js";
import * as Vi from "../lib/jeux/visee.js";
import { entree } from "../lib/jeux/surs.js";

import { installerPoursuite } from "./ville-poursuite.js";
import * as PQ from "../lib/jeux/poursuite.js";
import * as Eq from "../lib/jeux/cartes/equivalents.js";
import * as Regions from "../lib/jeux/cartes/regions.js";

const VOITURE_DE = (e) => Boolean(e?.a) && (e.a === 21 || Vie.estVoiture(Vie.TYPE_DE_CODE[e.a]));   // au volant (code d'activite de la position)
const KO_MS = 8000;
const CHASSE_MS = 1500;
const PAUSE_PRISON_ACTIVITE = 8000;
const REDUCTION_MAX = 0.35;

export function installerAction(Villa) {
  installerPoursuite(Villa);
  const P = Villa.prototype;

  // ------------------------------------------------------------------ l'etat de chacun
  // en essai local (MODE_ESSAI), les peines et les pauses sont tres courtes : le banc d'essai n'attend pas des minutes
  P.echelle = function () { return this.env?.MODE_ESSAI ? 0.03 : 1; };

  P.act = function (id) {
    this.actions = this.actions || new Map();
    let a = this.actions.get(id);
    if (!a) {
      a = { recherche: 0, pv: 100, butin: 0, arme: false, balles: V.ARME.balles, rechargeFin: 0, prochainTir: 0, koFin: 0, loinDepuis: 0, derniereChasse: 0, braquage: null, service: true, dernierSport: 0, armeId: A.ARME_DEFAUT, chargeurs: {}, bloom: 0, bloomT: 0 };
      this.actions.set(id, a);
    }
    return a;
  };
  // L'objet serveur s'endort (hibernation) quand personne ne bouge, meme 15 s devant le coffre : l'etat de l'action
  // (recherches, K.-O., braquage en cours, pause de la banque) est donc garde dans le stockage et recharge au reveil.
  P.chargerActions = async function () {
    if (this.actions) return;
    try {
      const brut = await this.ctx.storage.get("actions");
      this.actions = new Map(brut?.liste || []);
      this.derniereBanque = brut?.derniereBanque || 0;
      this.pausesBraquage = brut?.pausesBraquage || {};
    } catch (e) { this.actions = new Map(); console.error("actions non rechargees", e?.message); }
  };
  P.garderActions = function () {
    if (!this.actions) return;
    const t = Date.now();
    const liste = [...this.actions].filter(([, a]) => a.recherche > 0 || a.koFin > t || a.braquage || a.service === false || t - (a.dernierBraquage || 0) < Eco.BRAQUAGE.pauseJoueur);
    this.ctx.storage.put("actions", { liste, derniereBanque: this.derniereBanque || 0, pausesBraquage: this.pausesBraquage || {} }).catch((e) => console.error("actions non gardees", e?.message));
  };

  P.estPolicier = function (id) {
    return this.vieDe(id)?.metier === "police";
  };
  // un policier qui commet un delit (vol de voiture...) est un recherche comme les autres : tant qu'il a des etoiles, il n'est
  // plus « en service » (ni alertes, ni menottes, ni temoin), la police (joueurs et PNJ) le poursuit et peut l'arreter
  P.policierEnService = function (id) {
    return this.estPolicier(id) && this.act(id).service !== false && !(this.act(id).recherche > 0) && !this.enPrison(id);
  };
  P.enPrison = function (id) {
    const p = this.vieDe(id)?.prison;
    return Boolean(p && p.fin > Date.now());
  };
  P.armeActive = function (id) {
    const a = this.act(id);
    return this.policierEnService(id) || a.recherche > 0;
  };
  // l'arme tenue : un braqueur debloque ses armes en reussissant des braquages, un policier avec ses arrestations
  P.progresArme = function (id) {
    const v = this.vieDe(id);
    return this.estPolicier(id) ? v?.arrestations || 0 : v?.braquages || 0;
  };
  P.armeCourante = function (id) {
    const a = this.act(id);
    const choix = A.armeChoisie(this.etats.get(id)?.role === "admin" ? 99 : this.progresArme(id), a.armeId);
    if (choix !== a.armeId) { a.armeId = choix; a.balles = a.chargeurs?.[choix] ?? A.arme(choix).chargeur; }
    return A.arme(choix);
  };
  // le rechargement : fini quand l'heure est passee ; le chargeur est alors plein. Retourne true tant qu'on recharge.
  P.rechargement = function (a, ar, maintenant) {
    if (!a.rechargeFin) return false;
    if (maintenant < a.rechargeFin) return true;
    a.balles = ar.chargeur; a.rechargeFin = 0;
    return false;
  };
  P.policiers = function () {
    return [...this.etats.values()].filter((e) => this.policierEnService(e.id) && this.ctx.getWebSockets(String(e.id)).length);
  };
  P.estKO = function (id) {
    return this.act(id).koFin > Date.now();
  };

  // les vehicules d'un membre : l'admin a tous les vehicules, un policier a la voiture de police en plus
  P.vehiculesDe = function (id) {
    const v = this.vieDe(id);
    if (!v) return [];
    if (this.etats.get(id)?.role === "admin") return Object.keys(Vie.VEHICULES);
    return v.metier === "police" ? [...new Set([...v.vehicules, "police"])] : v.vehicules;
  };

  // ------------------------------------------------------------------ ce que tout le monde voit : qui est policier, arme, recherche, K.-O.
  P.statuts = function () {
    const policiers = []; const armes = []; const recherches = {}; const ko = [];
    for (const e of this.etats.values()) {
      if (!this.vieDe(e.id)) continue;
      const a = this.act(e.id);
      if (this.policierEnService(e.id)) { policiers.push(e.id); armes.push(e.id); }
      if (a.recherche > 0) { recherches[e.id] = a.recherche; armes.push(e.id); }
      if (this.estKO(e.id)) ko.push(e.id);
    }
    return { t: "police", type: "statuts", policiers, armes, recherches, ko, enService: policiers.length };
  };
  P.diffuserStatuts = function () {
    this.diffuser(this.statuts());
  };
  P.envoyerStatuts = function (ws) {
    this.envoyer(ws, this.statuts());
  };
  // ce que je sais de moi (pour mon ecran) : metier, pv, balles, etoiles, butin, prison
  P.envoyerMonEtat = function (id) {
    const v = this.vieDe(id);
    if (!v) return;
    const a = this.act(id);
    const t = Date.now();
    // les durees sont envoyees « restantes » : l'horloge du navigateur peut differer de celle du serveur
    const p = v.prison && v.prison.fin > t ? { reste: v.prison.fin - t, total: v.prison.total, cellule: v.prison.cellule } : null;
    const ar = this.armeCourante(id);
    const recharge = this.rechargement(a, ar, t) ? a.rechargeFin - t : 0;
    const progres = this.etats.get(id)?.role === "admin" ? 99 : this.progresArme(id);
    this.envoyerA(id, { t: "police", type: "moi", metier: v.metier || null, service: a.service !== false, pv: a.pv, balles: a.balles, chargeur: ar.chargeur, armeId: ar.id, recharge, armes: A.armesDebloquees(progres), prochaine: A.prochaineArme(progres), arme: this.armeActive(id), recherche: a.recherche, butin: a.butin, ko: a.koFin > t ? a.koFin - t : 0, prison: p, arrestations: v.arrestations || 0, braquages: v.braquages || 0, veh: a.veh ? { pv: Math.round(a.veh.pv), pneus: a.veh.pneus } : null });
  };

  // OU RAMENER un joueur qui sort de la maison d'arret (liberation, fin du parloir) : s'il en etait parti depuis la ville neuve du pays (A4), devant le
  // commissariat de la ville neuve le plus proche de ce point ; sinon (ou sans commissariat equivalent) la sortie de la maison d'arret de l'ancienne ville.
  P.sortiePrison = function (depuis) {
    const pays = Regions.paysDeCapitale(this.villeId?.());
    if (pays && depuis && Number.isFinite(depuis.x) && Number.isFinite(depuis.z) && Regions.regionDe(depuis.x, depuis.z, pays)) {
      const e = Eq.equivalentProche(pays, "commissariat", depuis.x, depuis.z);
      if (e) return { x: e.x, z: e.z };
    }
    return V.versMonde(this.pv.SORTIE_PRISON.x, this.pv.SORTIE_PRISON.z);
  };
  // d'ou le joueur vient, s'il est dans la ville neuve du pays (sinon null : l'ancienne ville a sa propre sortie)
  // le joueur est-il devant la porte de la maison d'arret de la ville neuve du pays (H4b : le parloir s'y demande aussi) ? Position du serveur, jamais celle annoncee par le navigateur.
  P.devantPrisonNeuve = function (e) {
    const pays = Regions.paysDeCapitale(this.villeId());
    if (!pays || !Regions.regionDe(e.x, e.z, pays)) return false;
    return Eq.portesPays(pays).some(([t, px, pz]) => t === "prison" && Math.hypot(e.x - px, e.z - pz) <= Eq.PORTEE_PRISON);
  };
  P.origineNeuve = function (e) {
    return this.dansVilleNeuve?.(e) ? { x: Math.round(e.x), z: Math.round(e.z) } : null;
  };

  // La fin de peine et la fin du K.-O. : verifiees a chaque position recue ET quand le navigateur le demande (un joueur
  // K.-O. ne bouge plus, un detenu peut attendre sans bouger : sans cela, ni l'un ni l'autre ne finirait jamais).
  P.expirations = function (moi, maintenant) {
    const v = this.vieDe(moi.id);
    if (!v) return false;
    const a = this.act(moi.id);
    if (v.prison && v.prison.fin <= maintenant) { this.libererPrisonnier(moi); return true; }
    if (a.koFin && a.koFin <= maintenant) {
      a.koFin = 0;
      a.pv = this.policierEnService(moi.id) ? 100 : 45;
      if (this.policierEnService(moi.id)) {
        // (dans la ville neuve du pays : le commissariat de la ville neuve le plus proche, pas celui de l'ancienne ville)
        const eq = this.dansVilleNeuve?.(moi) ? this.lieuPourMoi(moi, "commissariat") : null;
        const g = eq?.neuve ? { x: eq.x, z: eq.z } : V.versMonde(this.pv.COMMISSARIAT.garage.x, this.pv.COMMISSARIAT.garage.z - 4);
        moi.x = g.x; moi.z = g.z; moi.lx = undefined;
        this.envoyerA(moi.id, { t: "sortir", x: g.x, z: g.z, message: "🏥 Hors-jeu : vous vous réveillez remis sur pied, de retour au commissariat." });
      }
      this.diffuserStatuts();
      this.envoyerMonEtat(moi.id);
      this.garderActions();
    }
    return false;
  };

  // ------------------------------------------------------------------ chaque position recue : prison, K.-O., chasse, « semer la police »
  P.suiviAction = function (moi, maintenant) {
    const v = this.vieDe(moi.id);
    if (!v) return;
    const a = this.act(moi.id);
    // la vitesse (pour savoir s'il est a l'arret) et la prison
    const dt = Math.max(0.05, (maintenant - (moi.lt || maintenant)) / 1000);
    moi.vit = moi.lx === undefined ? 0 : Math.hypot(moi.x - moi.lx, moi.z - moi.lz) / dt;
    moi.vx = moi.lx === undefined ? 0 : (moi.x - moi.lx) / dt; moi.vz = moi.lx === undefined ? 0 : (moi.z - moi.lz) / dt;
    moi.lx = moi.x; moi.lz = moi.z; moi.lt = maintenant;
    if (this.expirations(moi, maintenant)) return;
    // une victime l'a signale : il devient recherche des sa connexion
    if (v.signale && !v.prison) { v.signale = false; this.declarerDelit(moi, `🚨 VOL SIGNALÉ : ${moi.nom} est recherché pour vol de voiture !`, 2, "vol-voiture"); this.garderVie(moi.id); }
    // le parloir : fin de la visite, ou quelqu'un qui n'est ni detenu ni visiteur (ni policier) dans la prison est raccompagne a la sortie
    if (!v.prison) {
      const lp = V.versLocal(moi.x, moi.z);
      const visiteFinie = moi.visite && moi.visite.fin <= maintenant;
      const intrus = this.pv.dansPrison(lp.x, lp.z) && !(moi.visite && moi.visite.fin > maintenant) && v.metier !== "police";
      if (visiteFinie || intrus) {
        const s = this.sortiePrison(moi.visite?.depuis);
        moi.visite = null;
        moi.x = s.x; moi.z = s.z; moi.lx = undefined;
        this.envoyerA(moi.id, { t: "sortir", x: s.x, z: s.z, message: visiteFinie ? "🚪 Fin de la visite." : "La maison d’arrêt est interdite au public." });
        return;
      }
    }
    if (v.prison) {
      const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
      if (!this.pv.dansPrison(l.x, l.z)) {
        const c = this.pv.CELLULES[v.prison.cellule % this.pv.CELLULES.length];
        const w = V.versMonde(c.cx, c.cz);
        moi.x = w.x; moi.z = w.z;
        this.envoyerA(moi.id, { t: "sortir", x: w.x, z: w.z, message: "Vous êtes en prison : impossible de sortir." });
      }
    }
    // un braquage en cours : on s'est eloigne du lieu (annule) ou une phase vient de finir (alarme, etoiles, message)
    if (a.braquage) this.avancerBraquage(moi, a, maintenant);
    // un recherche : la chasse (positions envoyees aux policiers) et la fuite reussie
    if (a.recherche > 0) {
      // (la fuite reussie, la police PNJ et les balles : voir ville-poursuite.js, une minuterie a 10 Hz tant que quelqu'un est recherche)
      this.assurerPoursuite();
      this.vehiculeDe(moi);
      if (maintenant - (this.derniereChasse || 0) > CHASSE_MS) {
        this.derniereChasse = maintenant;
        const suspects = [...this.etats.values()].filter((e) => this.act(e.id).recherche > 0).map((e) => ({ id: e.id, nom: e.nom, x: e.x, z: e.z, etoiles: this.act(e.id).recherche, butin: this.act(e.id).butin, vit: Math.round(e.vit || 0), ko: this.estKO(e.id) }));
        for (const p of this.policiers()) this.envoyerA(p.id, { t: "police", type: "chasse", suspects });
      }
    }
  };

  // ------------------------------------------------------------------ les braquages en phases (voir lib/jeux/braquages.js)
  P.surLieu = function (e, lieuId, marge = 0) {
    if (!V.dansZone(e.x, e.z)) return false;
    const l = V.versLocal(e.x, e.z);
    const L = this.pv.lieu(lieuId);
    return Boolean(L) && l.x > L.x0 - marge && l.x < L.x1 + marge && l.z > L.z0 - marge && l.z < L.z1 + marge;
  };
  P.equipeDe = function (chef) {
    return [...this.etats.values()].filter((e) => this.act(e.id).braquage?.chef === chef);
  };
  P.annulerBraquage = function (id, message) {
    const a = this.act(id);
    if (!a.braquage) return;
    const chef = a.braquage.chef;
    if (chef === id) for (const e of this.equipeDe(chef)) if (e.id !== id) { this.act(e.id).braquage = null; this.envoyerA(e.id, { t: "police", type: "braquage-annule", message: "Le chef d’équipe a décroché : le coup est raté." }); }
    a.braquage = null;
    this.envoyerA(id, { t: "police", type: "braquage-annule", message });
    this.garderActions();
  };
  P.avancerBraquage = function (moi, a, maintenant) {
    const br = a.braquage;
    const b = B.braquage(br.cible);
    if (!b) { a.braquage = null; return; }
    // on s'eloigne du lieu : le braquage est annule (pour le chef : pour toute l'equipe)
    if (!this.surLieu(moi, b.lieu, 8)) { this.annulerBraquage(moi.id); return; }
    // les phases se declenchent une seule fois, par le chef (l'alarme concerne toute l'equipe) ; un equipier dont le chef a disparu
    // (arrete, deconnecte) ne reste pas bloque dans un braquage qui ne finira jamais
    if (br.chef !== moi.id) {
      const ac = this.actions?.get(br.chef)?.braquage;
      if (!ac || ac.chef !== br.chef || ac.debut !== br.debut || !this.etats.has(br.chef)) this.annulerBraquage(moi.id, "Votre chef d’équipe a été arrêté ou a disparu : le coup est raté.");
      return;
    }
    // braquage par la MENACE : le temps qui compte est la jauge, qui monte tant qu'on tient le caissier en joue (voir avancerJauge)
    if (br.menace) this.avancerJauge(moi, a, br, b, maintenant);
    if (!a.braquage) return;
    const ecoule = br.menace ? br.jauge : maintenant - br.debut;
    for (const { index, phase } of B.phasesFinies(b, br.vu ?? -1, ecoule)) {
      if (index >= b.phases.length - 1) break;
      const suivante = b.phases[index + 1];
      if (phase.alerte) this.alerterPolice(moi, phase.alerte, phase.etoiles || 1);
      for (const e of this.equipeDe(moi.id)) {
        if (phase.etoiles >= 2) this.crime(e.id, "alarme", phase.alerte || "Alarme");
        this.envoyerA(e.id, { t: "police", type: "braquage-phase", index: index + 1, nom: suivante.nom, texte: suivante.texte, alarme: Boolean(phase.alerte) });
      }
    }
    br.vu = ecoule;
  };
  P.braquerFin = async function (ws, moi, a, v, maintenant) {
    const br = a.braquage;
    const b = br && B.braquage(br.cible);
    if (!b || br.chef !== moi.id) return;
    if (br.menace) {
      // le sac n'existe qu'une fois la jauge pleine ; on le ramasse a moins de SAC_RAYON (le serveur mesure, le navigateur ne dit rien)
      if (!br.sac || Math.hypot(br.sac.x - moi.x, br.sac.z - moi.z) > B.MENACE.SAC_RAYON) return;
    } else if (maintenant - br.debut < B.dureeTotale(b) - 600) return;
    if (!this.surLieu(moi, b.lieu, 8)) { this.annulerBraquage(moi.id); return; }
    const equipe = this.equipeDe(moi.id).filter((e) => this.surLieu(e, b.lieu, 8));
    for (const e of this.equipeDe(moi.id)) { this.act(e.id).braquage = null; if (!equipe.includes(e)) this.envoyerA(e.id, { t: "police", type: "braquage-annule", message: "Vous étiez trop loin du coup : pas de part pour vous." }); }
    let bonus = 1;
    if (b.pirate) { const { acquises } = await this.competencesDe(moi.id); bonus = C.bonusPiratage(acquises, v.ia ? { niveau: C.niveauIA(v.ia.xp) } : null); }
    const total = B.butinEquipe(b, equipe.length, bonus);
    const part = B.partDe(total, equipe.length);
    for (const e of equipe) {
      const ae = this.act(e.id);
      ae.butin = part;
      this.crime(e.id, b.etoilesFin >= 3 ? "butin" : "alarme", `${b.nom} : butin`);
      const ve = this.vieDe(e.id);
      if (ve) ve.braquages = (ve.braquages || 0) + 1;
      this.envoyerA(e.id, { t: "police", type: "butin", butin: part, equipe: equipe.length, total, cible: b.id });
      this.garderVie(e.id);
      this.envoyerMonEtat(e.id);
    }
    this.alerterPolice(moi, `💰 ${b.nom} : le butin est pris, les braqueurs s’enfuient (${"★".repeat(b.etoilesFin)}) !`, b.etoilesFin);
    this.diffuserStatuts();
    this.garderActions();
  };

  // ------------------------------------------------------------------ le braquage par la menace (voir lib/jeux/braquages.js, MENACE)
  // Pourquoi braquer est refuse (null = permis). Les memes regles qu'avant : metier, competence, policier en service, pauses.
  P.refusBraquage = async function (moi, a, b, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    if (this.enPrison(moi.id)) return "Vous êtes en prison.";
    if (v?.metier === "police") return "Un policier ne braque pas !";
    // le coffre de la banque est numerique : il faut savoir PIRATER (cybersecurite, ou IA et automatisation, finis a la villa)
    if (b.pirate && !(await this.aCompetence(moi.id, C.PIRATES))) return "🔒 Le coffre est numérique : il faut savoir pirater. Finissez l’atelier « Cybersécurité » ou « IA et automatisation » à la villa.";
    if (a.recherche > 0 || a.braquage) return "Vous êtes déjà en pleine action !";
    if (this.policiers().length < b.policiers) return "Aucun policier en service : la banque est fermée au braquage. (Postulez au commissariat pour devenir policier !)";
    this.pausesBraquage = this.pausesBraquage || {};
    if (maintenant - (this.pausesBraquage[b.id] || (b.id === "banque" ? this.derniereBanque : 0) || 0) < b.pause * this.echelle()) return b.id === "banque" ? "Le coffre vient d’être vidé : la banque est sous haute surveillance." : `${b.nom} vient d’être braqué : la sécurité a été renforcée.`;
    if (maintenant - (a.dernierBraquage || 0) < Eco.BRAQUAGE.pauseJoueur * this.echelle()) return "Trop tôt : la police vous attend au tournant.";
    return null;
  };
  // Le braquage commence : pauses, alerte police (au moment de la mise en joue), phases. `menace` : la jauge remplace l'horloge.
  P.demarrerBraquage = function (ws, moi, a, b, maintenant, menace) {
    this.pausesBraquage = this.pausesBraquage || {};
    this.pausesBraquage[b.id] = maintenant;
    if (b.id === "banque") this.derniereBanque = maintenant;
    a.dernierBraquage = maintenant;
    a.braquage = { debut: maintenant, cible: b.id, chef: moi.id, vu: -1 };
    if (menace) Object.assign(a.braquage, { menace: true, jauge: 0, pleine: false, sac: null, derniere: maintenant, viseT: maintenant, viseOk: true, envoi: 0 });
    // la position est gardee tout de suite : si l'objet s'endort pendant les phases, il saura ou est le braqueur au reveil
    moi.sauve = maintenant; this.garderEtat(ws, moi);   // (garderEtat ne leve jamais : connexion fermee comprise)
    a.balles = this.armeCourante(moi.id).chargeur; a.pv = 100; a.loinDepuis = 0; a.recherche = 0;
    this.crime(moi.id, "braquage", `Braquage : ${b.nom}`);
    this.alerterPolice(moi, `🚨 BRAQUAGE EN COURS : ${b.nom} !`, 1);
    this.diffuser({ t: "police", type: "annonce", texte: `🚨 Braquage : ${b.nom} par ${moi.nom} ! La police est alertée.` });
    this.diffuserStatuts();
    this.envoyer(ws, { t: "police", type: "braquage", duree: B.dureeTotale(b), cible: b.id, nom: b.nom, emoji: b.emoji, phases: b.phases.map((p) => ({ nom: p.nom, ms: p.ms, texte: p.texte })), equipe: 1, chef: moi.id, menace: Boolean(menace) });
    // ceux qui sont tout pres (ni policier, ni recherche) peuvent rejoindre l'equipe pendant quelques secondes
    for (const e of this.etats.values()) {
      if (e.id === moi.id || this.policierEnService(e.id) || this.act(e.id).recherche > 0 || this.enPrison(e.id)) continue;
      if (!this.surLieu(e, b.lieu, 5) || Math.hypot(e.x - moi.x, e.z - moi.z) > B.RAYON_EQUIPE * 2) continue;
      this.envoyerA(e.id, { t: "police", type: "invitation", chef: moi.id, nom: moi.nom, cible: b.nom, emoji: b.emoji });
    }
    return this.envoyerMonEtat(moi.id);
  };
  // le comptoir du caissier de la cible, en coordonnees du MONDE ({ x, z }), ou null
  P.caissierDe = function (b) {
    const L = this.pv.lieu(b.lieu);
    const c = L && B.comptoirDe(b, L);
    return c ? V.versMonde(c.x, c.z) : null;
  };
  // Un message de visee du navigateur : { cible, vise: true|false, cap }. Le serveur verifie tout (cible lue par entree(), lieu, distance,
  // angle, arme), mesure LUI-MEME le temps de visee et decide du debut. Rien de ce que dit le navigateur ne donne un montant.
  P.viserCaissier = async function (ws, moi, a, m, maintenant, refus) {
    const b = entree(B.BRAQUAGES, m.cible);
    if (!b) return;
    const br = a.braquage;
    const enCours = Boolean(br?.menace) && br.cible === b.id && br.chef === moi.id;
    if (!m.vise) {                                                   // on baisse l'arme
      if (enCours) br.viseOk = false;
      a.menace = null;
      return;
    }
    const caissier = this.caissierDe(b);
    const tient = Boolean(caissier) && this.surLieu(moi, b.lieu, 5) && V.dansZone(moi.x, moi.z) && B.tientEnJoue(moi, caissier, Number(m.cap));
    // (le battement de visee, toutes les 200 ms, fait aussi avancer la jauge : elle ne depend pas du rythme des messages de position)
    if (enCours) { br.viseOk = tient; if (tient) br.viseT = maintenant; this.avancerBraquage(moi, a, maintenant); return; }
    if (a.braquage) return;
    // sortir l'arme : impossible en prison, K.-O., au volant, ni pour un policier (ce n'est pas son metier)
    if (this.enPrison(moi.id) || this.estKO(moi.id) || VOITURE_DE(moi) || this.estPolicier(moi.id)) {
      if (!a.menaceRefus || maintenant - a.menaceRefus > 3000) { a.menaceRefus = maintenant; refus("Il vous faut une arme."); }
      return;
    }
    if (!tient) { a.menace = null; return; }
    // la mise en joue : il faut TENIR le caissier en joue TENUE_MS (le serveur compte, par pas de 500 ms au plus : la latence ne triche pas)
    const me = a.menace?.cible === b.id ? a.menace : (a.menace = { cible: b.id, tenue: 0, dernier: maintenant });
    me.tenue += Math.min(500, Math.max(0, maintenant - me.dernier)); me.dernier = maintenant;
    this.envoyer(ws, { t: "police", type: "menace", cible: b.id, tenue: Math.min(1, me.tenue / B.MENACE.TENUE_MS) });
    if (me.tenue < B.MENACE.TENUE_MS) return;
    a.menace = null;
    const non = await this.refusBraquage(moi, a, b, maintenant);
    if (non) { a.menaceRefus = maintenant; return refus(non); }
    return this.demarrerBraquage(ws, moi, a, b, maintenant, true);
  };
  // la jauge « Il vide la caisse » : monte tant qu'on tient le caissier en joue, s'arrete puis redescend sinon ; pleine : le sac apparait
  P.avancerJauge = function (moi, a, br, b, maintenant) {
    const dt = Math.min(1000, Math.max(0, maintenant - br.derniere)); br.derniere = maintenant;
    if (br.chef !== moi.id) return;
    const total = B.dureeTotale(b);
    if (br.pleine) {
      if (maintenant > br.sac.fin) this.annulerBraquage(moi.id, "Le sac est resté sur le comptoir : trop tard, le caissier a repris la caisse.");
      return;
    }
    const tient = br.viseOk && maintenant - br.viseT < B.MENACE.PERIME_MS;
    br.jauge = B.jaugeApres(br.jauge, dt, tient, total);
    if (br.jauge <= 0 && maintenant - br.debut > B.MENACE.TENUE_MS * 2 && !tient) { this.annulerBraquage(moi.id, "Le caissier s’est ressaisi et a donné l’alerte : coup raté."); return; }
    if (br.jauge >= total) {
      br.pleine = true;
      const s = B.sacDe(B.comptoirDe(b, this.pv.lieu(b.lieu)));
      const w = V.versMonde(s.x, s.z);
      br.sac = { x: w.x, z: w.z, fin: maintenant + B.MENACE.SAC_MS };
      for (const e of this.equipeDe(moi.id)) this.envoyerA(e.id, { t: "police", type: "sac", x: w.x, z: w.z, jauge: 1, ms: B.MENACE.SAC_MS });
      return;
    }
    if (maintenant - br.envoi > 250) {
      br.envoi = maintenant;
      for (const e of this.equipeDe(moi.id)) this.envoyerA(e.id, { t: "police", type: "jauge", jauge: Math.round((br.jauge / total) * 1000) / 1000, tient });
    }
  };

  // il a seme la police : il garde le butin
  P.semer = function (moi) { if (this.act(moi.id)) this.act(moi.id).delit = null; this.echappe(moi, "cache"); };

  // ------------------------------------------------------------------ l'arrestation et la prison
  P.arreter = function (cibleId, policierId, opts = {}) {
    const v = this.vieDe(cibleId);
    const a = this.act(cibleId);
    const e = this.etats.get(cibleId);
    if (!v || !e) return;
    const etoiles = Math.max(1, a.recherche);
    // un braqueur de banque (butin sur lui, ou braquage en cours) : la peine est de 1 h (PEINE_BRAQUAGE_MS), reductible par les activites de prison
    const braqueur = a.butin > 0 || Boolean(a.braquage);
    // BUSTED : le butin est confisque et une amende (modeste) est payee ; la duree de la poursuite est rappelee
    const duree = Date.now() - (a.debutPoursuite || Date.now());
    const butinPerdu = a.butin;
    const amende = e.role === "admin" ? 0 : PQ.amendeBusted(etoiles, v.argent);
    v.argent -= amende;
    const peine = Math.round((braqueur ? V.PEINE_BRAQUAGE_MS : a.delit === "vol-voiture" ? V.PEINE_VOL_VOITURE_MS : V.peineDe(etoiles)) * this.echelle());
    const cellule = cibleId % this.pv.CELLULES.length;
    v.prison = { debut: Date.now(), fin: Date.now() + peine, total: peine, cellule, reduit: 0, dernierSport: 0 };
    v.prison.depuis = this.origineNeuve(e);               // (arrete dans la ville neuve : on y reviendra a la liberation)
    const c = this.pv.CELLULES[cellule];
    const w = V.versMonde(c.cx, c.cz);
    e.x = w.x; e.z = w.z; e.lx = undefined;
    a.recherche = 0; a.butin = 0; a.arme = false; a.pv = 100; a.koFin = 0; a.braquage = null; a.loinDepuis = 0; a.controle = null; a.vu = false; a.coinceDepuis = 0; a.delit = null;
    this.restituerVoitures?.(cibleId).catch((e) => console.error("restitution", e?.message));
    if (a.veh) { a.veh = null; }
    this.envoyerA(cibleId, { t: "police", type: "arrete", x: w.x, z: w.z, total: peine, par: this.etats.get(policierId)?.nom || "la police", ko: Boolean(opts.ko), recap: { duree, etoiles, amende, butinPerdu, argentApres: v.argent } });
    this.garderVie(cibleId);
    this.envoyerA(cibleId, { t: "police", type: "radio", texte: PQ.RADIO.arret(), quand: Date.now() });
    if (policierId) {
      const vp = this.vieDe(policierId);
      if (vp) { vp.arrestations = (vp.arrestations || 0) + 1; }
      const eco = this.ecoDe(policierId);
      const payee = eco.arrestations < Eco.ARRESTATIONS_PAYEES_JOUR;
      if (payee) eco.arrestations++;
      this.gagner(policierId, { argent: payee ? 3000 + 1500 * etoiles : 0, xp: 60 + 20 * etoiles, sansHumeur: true, activite: true }, `🚔 Arrestation de ${e.nom} (${"★".repeat(etoiles)})${payee ? "" : " (limite de primes du jour)"}`);
      this.garderVie(policierId);
    }
    this.diffuser({ t: "police", type: "annonce", texte: `🚔 ${this.etats.get(policierId)?.nom || "La police"} a arrêté ${e.nom} (${"★".repeat(etoiles)}) : direction la maison d’arrêt !` });
    this.envoyerVie(cibleId);
    this.diffuserStatuts();
    this.envoyerMonEtat(cibleId);
    this.garderActions();
  };

  P.libererPrisonnier = function (moi) {
    const v = this.vieDe(moi.id);
    if (!v?.prison) return;
    const w = this.sortiePrison(v.prison.depuis);
    v.prison = null;
    moi.x = w.x; moi.z = w.z; moi.lx = undefined;
    this.envoyerA(moi.id, { t: "police", type: "libere", x: w.x, z: w.z });
    this.garderVie(moi.id);
    this.envoyerMonEtat(moi.id);
  };

  // un membre qui quitte en pleine cavale : une courte peine l'attend (on ne se deconnecte pas pour echapper a la police)
  P.departAction = function (moi) {
    const a = this.actions?.get(moi.id);
    // en pleine poursuite : une coupure de reseau se pardonne (25 s pour revenir) ; passe ce delai, la courte peine d'avant
    if (a && a.recherche > 0 && !this.vieDe(moi.id)?.prison && this.depart_en_cavale(moi)) { this.planifier?.(); return; }
    this.actions?.delete(moi.id);
    this.garderActions();
    this.diffuserStatuts();
  };

  // ------------------------------------------------------------------ les messages « vie » de l'action
  P.actionPolice = async function (ws, moi, m, maintenant) {
    await this.chargerActions();
    const r = await this.actionPoliceInterne(ws, moi, m, maintenant);
    if (!["police-etat", "police-liste", "tirer", "recharger", "arme-choisir"].includes(m.action)) this.garderActions();
    return r;
  };
  P.actionPoliceInterne = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const a = this.act(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const l = this.posLocale(moi);
    const pres = (id, marge = 6) => {
      if (!l) return false;
      const L = this.pv.lieu(id);
      return L && l.x > L.x0 - marge && l.x < L.x1 + marge && l.z > L.z0 - marge && l.z < L.z1 + marge;
    };
    switch (m.action) {
      case "police-etat":
        if (this.expirations(moi, maintenant)) return;
        this.envoyerStatuts(ws);
        return this.envoyerMonEtat(moi.id);
      // ---------------- l'emploi de policier
      case "police-postuler": {
        if (!pres("commissariat", 4)) return refus("On postule au commissariat de Soléra.");
        if (v.metier === "police") return refus("Vous êtes déjà policier.");
        if (v.emploi) return refus("Vous avez déjà un emploi : quittez-le d’abord (téléphone, appli Emplois).");
        { const reste = (v.quitteLe || 0) + C.DELAI_REEMBAUCHE_MS * this.echelle() - maintenant; if (reste > 0) return refus(`Vous avez quitté un poste il y a peu : attendez encore ${Math.ceil(reste >= 3600000 ? reste / 3600000 : reste / 60000)} ${reste >= 3600000 ? "h" : "min"} avant d’en prendre un autre.`); }
        if (moi.role !== "admin" && Vie.niveauDe(v.xp) < V.BRAQUAGE.niveauPolice) return refus(`Il faut être niveau ${V.BRAQUAGE.niveauPolice} pour entrer dans la police (gagnez de l’XP : révisez, jouez, travaillez).`);
        if (a.recherche > 0 || this.enPrison(moi.id)) return refus("Un recherché ne peut pas être policier.");
        if ([...this.etats.values()].filter((e) => this.vieDe(e.id)?.metier === "police").length >= V.BRAQUAGE.maxPolice) return refus("La police est au complet (20 agents). Revenez plus tard.");
        v.metier = "police";
        a.service = true; a.pv = 100; a.balles = V.ARME.balles;
        this.garderVie(moi.id);
        this.objectif(moi.id, "police");
        this.premierEmploi?.(moi.id).catch(() => {});
        this.diffuser({ t: "police", type: "annonce", texte: `👮 ${moi.nom} rejoint la police de Soléra : ${this.policiers().length} agent(s) en service !` });
        this.diffuserStatuts();
        this.envoyerMonEtat(moi.id);
        return this.envoyerVie(moi.id);
      }
      case "police-demissionner":
        if (v.metier !== "police") return;
        v.metier = null;
        v.quitteLe = maintenant;
        this.garees().delete(`p${moi.id}`);
        this.diffuserGarees();
        this.garderVie(moi.id);
        this.diffuserStatuts();
        this.envoyerMonEtat(moi.id);
        return this.envoyerVie(moi.id);
      // la caution : un detenu paie (a la ville) pour sortir tout de suite
      case "prison-caution": {
        const p = v.prison;
        if (!p || p.fin <= maintenant) return refus("Vous n’êtes pas en prison.");
        const prix = V.cautionDe(p.fin - maintenant);
        if (!this.payerVille(ws, moi.id, prix, "la caution")) return;
        this.libererPrisonnier(moi);
        this.envoyer(ws, { t: "achat", texte: `⚖️ Caution payée : ${prix.toLocaleString("fr-FR")} F. Vous êtes libre !`, prix });
        return this.envoyerVie(moi.id);
      }
      // la solde : 1 500 000 F par service, toutes les 5 h, pour un policier en service
      case "police-solde": {
        if (v.metier !== "police") return refus("Seuls les policiers touchent la solde.");
        if (!this.policierEnService(moi.id)) return refus("Vous devez être en service (et libre) pour toucher la solde.");
        if (maintenant - (v.dernierService || 0) < V.PAUSE_SOLDE_MS * this.echelle()) return refus("Votre solde du jour est déjà versée : revenez plus tard.");
        v.dernierService = maintenant;
        const recu = this.gagner(moi.id, { argent: V.SOLDE_POLICE, xp: 60, sansHumeur: true }, "👮 Solde de policier");
        this.envoyer(ws, { t: "achat", texte: `👮 Solde de service : +${recu.toLocaleString("fr-FR")} F`, prix: 0 });
        this.garderVie(moi.id);
        return this.envoyerVie(moi.id);
      }
      // le parloir : visiter un detenu pendant 90 s (on est emmene a sa cellule, puis ramene a la sortie)
      case "police-visiter": {
        if (!pres("commissariat", 6) && !this.devantPrisonNeuve(moi)) return refus("Le parloir se demande au commissariat ou à la maison d’arrêt.");
        if (v.prison || this.enPrison(moi.id)) return refus("Vous êtes détenu·e.");
        if (a.recherche > 0) return refus("Un recherché ne peut pas entrer au parloir.");
        if (moi.visite && moi.visite.fin > maintenant) return refus("Vous êtes déjà au parloir.");
        if (maintenant - (moi.derniereVisite || 0) < 60000 * this.echelle()) return refus("Patientez une minute entre deux visites.");
        const cible = this.etats.get(Number(m.id));
        const vc = cible && this.vieDe(cible.id);
        if (!cible || !vc?.prison || vc.prison.fin <= maintenant || cible.id === moi.id) return refus("Ce détenu n’est plus là.");
        const c = this.pv.CELLULES[vc.prison.cellule % this.pv.CELLULES.length];
        const w = V.versMonde(c.cx + 1.1, c.cz);
        const depuis = this.origineNeuve(moi);               // (visite depuis le commissariat de la ville neuve : on y est raccompagne ; a lire AVANT le saut en cellule)
        moi.x = w.x; moi.z = w.z; moi.lx = undefined;
        moi.visite = { fin: maintenant + V.PARLOIR_MS * this.echelle(), id: cible.id, depuis };
        moi.derniereVisite = maintenant;
        this.envoyerA(moi.id, { t: "sortir", x: w.x, z: w.z, message: `🚪 Parloir : vous avez 90 s avec ${cible.nom}. Vous serez raccompagné·e à la sortie.` });
        this.envoyerA(cible.id, { t: "achat", texte: `👥 ${moi.nom} vous rend visite au parloir (90 s).`, prix: 0 });
        return;
      }
      case "police-service":
        if (v.metier !== "police") return;
        a.service = !(a.service !== false);
        this.diffuserStatuts();
        return this.envoyerMonEtat(moi.id);
      case "police-liste": {
        const recherches = [...this.etats.values()].filter((e) => this.act(e.id).recherche > 0).map((e) => ({ id: e.id, nom: e.nom, etoiles: this.act(e.id).recherche, butin: this.act(e.id).butin }));
        const agents = [...this.etats.values()].filter((e) => this.vieDe(e.id)?.metier === "police").map((e) => ({ id: e.id, nom: e.nom, arrestations: this.vieDe(e.id).arrestations || 0, service: this.act(e.id).service !== false }));
        const detenus = [...this.etats.values()].filter((e) => this.enPrison(e.id)).map((e) => ({ id: e.id, nom: e.nom, reste: Math.max(0, this.vieDe(e.id).prison.fin - maintenant), braqueur: Boolean(this.vieDe(e.id).prison.incompressible) }));
        return this.envoyer(ws, { t: "police", type: "liste", detenus, solde: v.metier === "police" ? Math.max(0, (v.dernierService || 0) + V.PAUSE_SOLDE_MS * this.echelle() - maintenant) : 0, recherches, agents, enService: this.policiers().length, max: V.BRAQUAGE.maxPolice });
      }
      // ---------------- braquer : une cible (station, supermarche, bijouterie, banque), plusieurs phases, une equipe possible
      // Le bouton « Braquer » n'existe plus : on braque en TENANT LE CAISSIER EN JOUE (action « viser-caissier »). L'ancienne action
      // reste seulement en essai local (MODE_ESSAI), pour les bancs qui rejouent les phases sans viser.
      case "braquer": {
        if (!this.env?.MODE_ESSAI) return refus("Pour braquer, sortez votre arme et visez le caissier.");
        const b = B.braquage(m.cible) || B.ORDRE_BRAQUAGES.map((k) => B.BRAQUAGES[k]).find((x) => this.surLieu(moi, x.lieu, 5));
        if (!b || !this.surLieu(moi, b.lieu, 5)) return refus("On braque la station-service, le supermarché, la bijouterie de la galerie marchande ou la banque de Soléra (mairie, boulevard Giscard-d’Estaing).");
        const non = await this.refusBraquage(moi, a, b, maintenant);
        if (non) return refus(non);
        return this.demarrerBraquage(ws, moi, a, b, maintenant, false);
      }
      // ---------------- viser le caissier : le navigateur envoie son etat de visee toutes les 200 ms, le serveur decide du reste
      case "viser-caissier": return this.viserCaissier(ws, moi, a, m, maintenant, refus);
      // rejoindre l'equipe d'un braqueur qui vient de commencer (3 au plus, sur place, dans les premieres secondes)
      case "braquage-rejoindre": {
        if (this.enPrison(moi.id) || v.metier === "police") return refus("Impossible pour vous.");
        if (a.recherche > 0 || a.braquage) return refus("Vous êtes déjà en pleine action !");
        const chef = this.etats.get(Number(m.chef));
        const ac = chef && this.act(chef.id);
        const b = ac?.braquage && B.braquage(ac.braquage.cible);
        if (!b || ac.braquage.chef !== chef.id) return refus("Aucun braquage à rejoindre.");
        if (maintenant - ac.braquage.debut > B.REJOINDRE_MS) return refus("Trop tard : le coup est déjà bien avancé.");
        if (!this.surLieu(moi, b.lieu, 5) || Math.hypot(moi.x - chef.x, moi.z - chef.z) > B.RAYON_EQUIPE * 2) return refus("Approchez-vous de votre chef d’équipe.");
        if (this.equipeDe(chef.id).length >= B.EQUIPE_MAX) return refus("L’équipe est au complet (3).");
        if (maintenant - (a.dernierBraquage || 0) < Eco.BRAQUAGE.pauseJoueur * this.echelle()) return refus("Trop tôt : la police vous attend au tournant.");
        a.dernierBraquage = maintenant;
        a.braquage = { debut: ac.braquage.debut, cible: b.id, chef: chef.id, vu: -1 };
        a.balles = this.armeCourante(moi.id).chargeur; a.pv = 100; a.loinDepuis = 0;
        this.crime(moi.id, "braquage", `Braquage : ${b.nom}`);
        const equipe = this.equipeDe(chef.id);
        for (const e of equipe) this.envoyerA(e.id, { t: "police", type: "equipe", n: equipe.length, noms: equipe.map((x) => x.nom) });
        const ecoule = maintenant - ac.braquage.debut;
        this.envoyer(ws, { t: "police", type: "braquage", duree: B.dureeTotale(b) - ecoule, cible: b.id, nom: b.nom, emoji: b.emoji, phases: b.phases.map((p) => ({ nom: p.nom, ms: p.ms, texte: p.texte })), equipe: equipe.length, chef: chef.id, ecoule });
        this.diffuserStatuts();
        return this.envoyerMonEtat(moi.id);
      }
      case "braquer-fin":
        return this.braquerFin(ws, moi, a, v, maintenant);
      // ---------------- les armes : choisir (parmi celles qu'on a debloquees), recharger a la main
      case "arme-choisir": {
        if (!this.armeActive(moi.id)) return;
        const progres = moi.role === "admin" ? 99 : this.progresArme(moi.id);
        const id = String(m.id || "");
        if (!A.armesDebloquees(progres).includes(id)) return refus("Cette arme n’est pas encore débloquée : réussissez d’autres braquages.");
        if (id === a.armeId) return;
        (a.chargeurs = a.chargeurs || {})[a.armeId] = a.balles;
        a.armeId = id; a.rechargeFin = 0; a.bloom = 0;
        a.balles = a.chargeurs[id] ?? A.arme(id).chargeur;
        return this.envoyerMonEtat(moi.id);
      }
      case "recharger": {
        if (!this.armeActive(moi.id) || this.estKO(moi.id)) return;
        const ar = this.armeCourante(moi.id);
        if (a.rechargeFin || a.balles >= ar.chargeur) return;
        a.rechargeFin = maintenant + ar.rechargeMs;
        return this.envoyerMonEtat(moi.id);
      }
      // ---------------- bancs d'essai seulement (MODE_ESSAI) : fixer le niveau de recherche, lire le cout du calcul de la police
      case "poursuite-essai": {
        if (!this.env?.MODE_ESSAI) return;
        if (m.liberer) { v.quitteLe = 0; v.degats = {}; this.reparerVehicule(moi.id); }
        if (m.liberer && v.prison) this.libererPrisonnier(moi);
        const n = Math.max(0, Math.min(5, Math.floor(Number(m.etoiles) || 0)));
        a.sansArret = Boolean(m.sansArret); a.immortel = Boolean(m.immortel);
        if (n === 0) { this.echappe(moi, "essai"); return; }
        a.recherche = 0; a.debutPoursuite = 0;
        for (const crime of ["braquage", "butin", "tir", "tir"]) { if (a.recherche < n) { this.crime(moi.id, crime, "essai"); if (a.recherche < n && crime === "tir") a.recherche = n; } }
        a.recherche = n; this.diffuserStatuts(); this.envoyerMonEtat(moi.id); this.assurerPoursuite();
        return;
      }
      case "poursuite-perf":
        if (!this.env?.MODE_ESSAI && moi.role !== "admin") return;
        return this.envoyer(ws, { t: "police", type: "perf", ...this.perfPoursuite() });
      // ---------------- tirer : visee assistee dans la direction ou l'on regarde
      case "tirer": return this.tirer(ws, moi, maintenant, m);
      // ---------------- menotter : un policier tout pres d'un recherche arrete, K.-O. ou presque
      case "menotter": {
        if (!this.policierEnService(moi.id)) return refus("Seuls les policiers en service ont des menottes.");
        if (this.estKO(moi.id)) return;
        let cible = null; let dm = V.ARME.portee;
        for (const e of this.etats.values()) {
          if (e.id === moi.id || this.act(e.id).recherche <= 0 || this.enPrison(e.id)) continue;
          const d = Math.hypot(e.x - moi.x, e.z - moi.z);
          if (d < dm) { dm = d; cible = e; }
        }
        if (!cible || dm > 3.6) return refus("Approchez-vous d’un suspect (3 m) pour le menotter.");
        const ac = this.act(cible.id);
        if (!(this.estKO(cible.id) || ac.pv <= 50 || (cible.vit || 0) < 2.5)) return refus("Il bouge encore trop vite : bloquez-le (tirez, coupez-lui la route) !");
        return this.arreter(cible.id, moi.id);
      }
      // ---------------- en prison : des activites raccourcissent un peu la peine
      case "prison-activite": {
        const p = v.prison;
        if (!p || p.fin <= maintenant) return;
        if (maintenant - (p.dernierSport || 0) < PAUSE_PRISON_ACTIVITE) return refus("Reprenez votre souffle quelques secondes.");
        p.dernierSport = maintenant;
        const max = p.total * REDUCTION_MAX;
        if (p.reduit >= max) return refus("La peine ne peut plus être raccourcie : bonne conduite déjà récompensée.");
        const gain = Math.min(Math.max(10000, Math.round(p.total * 0.015)), max - p.reduit);      // (une longue peine : chaque activite en retire davantage)
        p.reduit += gain;
        p.fin -= gain;
        this.ajouterBesoins(moi.id, { loisirs: 6, energie: m.type === "lecture" ? 2 : -3 });
        this.garderVie(moi.id);
        this.envoyer(ws, { t: "achat", texte: `${m.type === "lecture" ? "📖" : "💪"} Bonne conduite : peine raccourcie de ${Math.round(gain / 1000)} s`, prix: 0 });
        return this.envoyerMonEtat(moi.id);
      }
      default:
    }
  };

  // l'alerte sur le telephone de chaque policier en service (avec le lieu, pour poser le repere)
  // un delit en dehors du braquage (vol de voiture) : le joueur devient « recherche » (1 etoile), les policiers sont alertes et peuvent le poursuivre
  P.declarerDelit = function (moi, texte, etoiles, delit) {
    const v = this.vieDe(moi.id);
    if (!v || v.prison || this.enPrison(moi.id)) return;
    const a = this.act(moi.id);
    if (!a.recherche) a.delit = delit;
    a.recherche = Math.max(a.recherche, etoiles);
    a.loinDepuis = 0;
    this.alerterPolice(moi, texte, a.recherche);
    this.diffuserStatuts();
    this.envoyerMonEtat(moi.id);
    this.garderActions();
  };
  P.alerterPolice = function (suspect, texte, etoiles) {
    for (const p of this.policiers()) this.envoyerA(p.id, { t: "police", type: "alerte", texte, suspect: { id: suspect.id, nom: suspect.nom }, x: suspect.x, z: suspect.z, etoiles, quand: Date.now() });
  };

  // un tir : de VRAIES balles (temps de vol, dispersion qui depend de l'arme, de la course et de la rafale), simulees par le
  // serveur (voir ville-poursuite.js). Les civils ne sont jamais touches.
  // `m` (facultatif) : { vx, vz, visee } ce que le viseur montre (point du MONDE) et si l'on vise ou tire a la hanche. Le serveur ne le croit
  // que s'il est plausible (lib/jeux/visee.js) ; sans lui (ancien navigateur, bancs) : tir dans la direction du joueur, comme avant.
  P.tirer = function (ws, moi, maintenant, m = {}) {
    const a = this.act(moi.id);
    if (!this.armeActive(moi.id) || this.estKO(moi.id) || this.enPrison(moi.id) || !V.dansZone(moi.x, moi.z)) return;
    const ar = this.armeCourante(moi.id);
    if (maintenant < a.prochainTir) return;
    if (this.rechargement(a, ar, maintenant)) return;            // on recharge : pas de tir
    if (a.balles <= 0) {
      a.rechargeFin = maintenant + ar.rechargeMs;
      return this.envoyerMonEtat(moi.id);
    }
    // le bloom retombe quand on cesse de tirer
    a.bloom = A.bloomApresRepos(a.bloom || 0, (maintenant - (a.bloomT || maintenant)) / 1000);
    a.balles--;
    a.prochainTir = maintenant + ar.cadenceMs;
    // le tir part du viseur : le cap est celui du point vise (le joueur se tourne vers le viseur), la dispersion est celle de la hanche ou
    // de la visee. Les regles de qui peut etre touche sont celles de tirerBalle (police, recherches) : rien ne change de ce cote.
    const vise = Vi.validerVise(moi, Number(m.vx), Number(m.vz), ar.portee);
    const visee = m.visee === true ? true : m.visee === false ? false : null;
    const arTir = visee === null ? ar : { ...ar, dispersion: ar.dispersion * Vi.facteurDispersion(visee) };
    const cap0 = moi.r;
    if (vise) moi.r = vise.cap;
    try { this.tirerBalle(moi, maintenant, arTir); } finally { moi.r = cap0; }
    a.bloom = A.bloomApresTir(ar, a.bloom);
    a.bloomT = maintenant;
    if (a.balles <= 0) a.rechargeFin = maintenant + ar.rechargeMs;      // chargeur vide : rechargement tout seul
    this.envoyerMonEtat(moi.id);
  };
}
