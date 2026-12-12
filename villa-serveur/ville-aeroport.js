// L'aeroport (cote serveur) : billets, vols vers les autres villes, parachute, courses aeriennes, livraisons, casse du fret
// en equipe. Le navigateur demande, le serveur VERIFIE (ou l'on est, a quelle altitude, depuis combien de temps) puis paie.
// Messages { t: "vie", action: "aero-..." } (enregistres par le prefixe « aero », voir P.MODULES_VIE) ; reponses { t: "aero", type }.
//
// Vols vers les autres villes : la session « monde-neutre » ajoute P.voyager(joueur, villeId) (et, si elle veut, P.listeVilles()
// -> [{ id, nom, continent }]). Tant qu'elles n'existent pas, l'aeroport propose seulement ses vols locaux (repli propre).
import * as V from "../lib/jeux/ville.js";
import * as A from "../lib/jeux/aeroport.js";
import { entree } from "../lib/jeux/surs.js";
import * as VV from "../lib/jeux/villes.js";
import * as Vie from "../lib/jeux/vie.js";

const AIR = { has: (a) => Vie.codeAir(a) };                 // tous les aeronefs : helico (33), jet (34), et ceux du catalogue (150 et plus)
const famille = (code) => Vie.familleAir(Vie.VEHICULE_DE_CODE[code]);
const borne = (x, a, b) => Math.max(a, Math.min(b, Number(x) || 0));
const tirer = (liste) => liste[Math.floor(Math.random() * liste.length)];

export function installerAeroport(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), aero: actionAero };

  // l'etat d'un joueur a l'aeroport (vol, parachute, course, colis, butin a cacher) : en memoire, PAS dans la connexion
  // (l'attachement d'une connexion est limite a 2 Ko). Un reveil de l'objet serveur l'efface : le vol s'arrete, rien n'est paye.
  P.aeroEtat = function (id) {
    this.aeroS = this.aeroS || new Map();
    let e = this.aeroS.get(id);
    if (!e) { e = {}; this.aeroS.set(id, e); }
    return e;
  };

  // le code de l'appareil que je pilote, ou celui de mon pilote si je suis passager (0 : pas en vol)
  P.aeroCode = function (moi) {
    if (AIR.has(moi.a)) return moi.a;
    const pilote = this.passagers?.get(moi.id);
    const a = pilote !== undefined ? this.etats.get(pilote)?.a : 0;
    return AIR.has(a) ? a : 0;
  };
  // les villes ou l'on peut voler (si la session « monde-neutre » les a ajoutees), sinon aucune
  P.aeroVilles = function () {
    try { if (typeof this.listeVilles === "function") return (this.listeVilles() || []).map((c) => ({ id: String(c.id), nom: String(c.nom || c.id), continent: c.continent ? String(c.continent) : "", prix: Number(c.prix) || 0, secondes: Number(c.secondes) || 0, emoji: c.emoji ? String(c.emoji).slice(0, 4) : "" })).slice(0, 40); } catch (e) { console.error("listeVilles", e?.message); }
    return [];
  };
  P.aeroVueCasse = function () {
    const c = this.casseAero;
    if (!c) return null;
    return { chef: c.chef, etat: c.etat, membres: c.membres.map((id) => ({ id, nom: this.etats.get(id)?.nom || `Membre n°${id}` })), reste: c.etat === "perce" ? Math.max(0, c.debut + A.CASSE.dureeMs - Date.now()) : 0 };
  };
  P.aeroDiffuserCasse = function (extra = {}) {
    const vue = this.aeroVueCasse();
    const f = A.FRET.coffre;
    const w = V.versMonde(f.x, f.z);
    const message = { t: "aero", type: "casse", casse: vue, ...extra };
    this.diffuserPres?.(w.x, w.z, 120, message);
    for (const id of this.casseAero?.membres || []) this.envoyerA(id, message);
  };
}

async function actionAero(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const v = this.vieDe(moi.id);
  if (!v) return;
  const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
  const pres = (p, r) => Math.hypot(l.x - p.x, l.z - p.z) <= r;
  const aeroport = A.surAeroport(l.x, l.z, 4);
  const recherche = () => (this.act?.(moi.id).recherche || 0) > 0;
  const prison = () => Boolean(this.enPrison?.(moi.id));
  const E = this.aeroEtat(moi.id);
  const fini = (vol) => { if (vol && moi.volant === "jet" && E.volAero) moi.volant = null; E.volAero = null; };
  if (E.volAero && maintenant > E.volAero.fin) fini(true);

  switch (m.action) {
    case "aero-etat":
      return this.envoyer(ws, { t: "aero", type: "etat", villes: this.aeroVilles(), voyager: typeof this.voyager === "function", billets: A.BILLETS, prixVille: A.PRIX_VOL_VILLE, ville: this.villeId(), records: (await this.ctx.storage.get("aeroRecords")) || {}, mesRecords: v.aeroRecords || {}, casse: this.aeroVueCasse(), livr: E.livr ? vueLivr(E.livr) : null });

    // ---------------- les billets : vol panoramique ou saut en parachute (le joueur est a bord d'un jet de ligne)
    case "aero-billet": {
      const B = entree(A.BILLETS, String(m.billet));
      if (!B) return;
      if (!pres(A.TERMINAL.comptoir, 14)) return refus("Les billets se prennent au comptoir du terminal de l’aéroport.");
      if (prison()) return refus("Vous êtes en prison.");
      if (recherche()) return refus("🚨 Contrôle de sûreté : un recherché ne prend pas l’avion.");
      if (E.volAero) return refus("Vous êtes déjà à bord.");
      if (!this.payerVille(ws, moi.id, B.prix, B.nom)) return;
      moi.volant = "jet";                                  // les autres voient un jet (code 34) qui vole
      E.volAero = { billet: String(m.billet), fin: maintenant + (A.DUREE_VOL_S + 30) * 1000 };
      this.ajouterBesoins?.(moi.id, { loisirs: m.billet === "saut" ? 25 : 15 });
      this.venteBusiness?.("transport", B.prix);
      this.envoyer(ws, { t: "aero", type: "vol", billet: String(m.billet) });
      this.envoyer(ws, { t: "achat", texte: `${B.emoji} ${B.nom}`, prix: B.prix });
      return this.envoyerVie(moi.id);
    }
    case "aero-vol-fin": return fini(true);

    // ---------------- un vol vers une autre ville : le billet est gere par ville-voyages.js (prix, delai, ecran d'embarquement)
    // au comptoir de l'aeroport international OU de l'aerogare du centre ; gratuit avec son propre appareil, a l'aeroport
    case "aero-ville": {
      if (typeof this.voyager !== "function") return refus("✈️ Les vols vers les autres villes ouvrent bientôt. En attendant : vol panoramique et parachute !");
      return this.voyPartir(ws, moi, "avion", String(m.ville || "").slice(0, 40), maintenant);
    }

    // ---------------- le parachute : sauter d'un appareil en vol (au moins 80 m), se poser pres d'une cible
    case "aero-para-debut": {
      if (E.para && maintenant < E.para.fin) return;
      if (!(this.aeroCode(moi) || E.volAero)) return refus("On saute en parachute d’un hélicoptère ou d’un avion en vol.");
      if ((moi.y || 0) < A.PARA.altMin) return refus(`Montez d’abord : il faut au moins ${A.PARA.altMin} m pour sauter.`);
      E.para = { debut: maintenant, y0: moi.y, fin: maintenant + A.PARA.dureeMax };
      fini(true);
      return this.envoyer(ws, { t: "aero", type: "para", y0: Math.round(moi.y) });
    }
    case "aero-para-fin": {
      const p = E.para;
      if (!p) return;
      E.para = null;
      const duree = maintenant - p.debut;
      if (duree < ((p.y0 - 3) / A.PARA.chuteMax) * 1000 * 0.9 || (moi.y || 0) > 5) return refus("Atterrissage non reconnu.");
      const c = A.cibleProche(l.x, l.z);
      const g = A.gainPara(c.d);
      const pause = maintenant - (v.aeroPara || 0) < A.PARA.pause * (this.echelle?.() || 1);
      const paye = g.argent && p.y0 >= 100 && !pause;
      if (paye) v.aeroPara = maintenant;
      if (paye || g.xp) this.gagner(moi.id, { argent: paye ? g.argent : 0, xp: g.xp, compte: "parachute", activite: true }, `${g.texte} · ${c.nom} à ${Math.round(c.d)} m`);
      return this.envoyer(ws, { t: "aero", type: "para-fin", cible: c.nom, d: Math.round(c.d), texte: g.texte, argent: paye ? g.argent : 0, pause: Boolean(g.argent && pause) });
    }

    // ---------------- les courses aeriennes : les anneaux dans l'ordre, verifies a chaque passage
    case "aero-course-debut": {
      const C = entree(A.COURSES_AIR, String(m.course));
      if (!C) return;
      const code = AIR.has(moi.a) ? moi.a : 0;
      if (!code) return refus("Les courses aériennes se courent aux commandes de son hélicoptère ou de son jet.");
      const p0 = C.portes[0];
      if (Math.hypot(l.x - p0.x, l.z - p0.z) > 260) return refus(`Rejoignez le premier anneau (${C.nom}) : il est près de l’aéroport.`);
      E.courseAir = { id: String(m.course), type: famille(code), code, i: -1, t0: 0, tp: 0 };
      return this.envoyer(ws, { t: "aero", type: "course", course: String(m.course), appareil: E.courseAir.type });
    }
    case "aero-course-fin": E.courseAir = null; return;
    case "aero-porte": {
      const c = E.courseAir;
      if (!c) return;
      const C = A.COURSES_AIR[c.id];
      const i = Math.floor(borne(m.i, -1, 99));
      if (i !== c.i + 1 || i >= C.portes.length) return;
      if (moi.a !== c.code) { E.courseAir = null; return refus("Course annulée : on reste aux commandes du même appareil."); }
      const g = C.portes[i];
      const d = Math.hypot(l.x - g.x, l.z - g.z, (moi.y || 0) - g.y);
      if (d > A.TOLERANCE_ANNEAU) return this.envoyer(ws, { t: "aero", type: "porte-ratee", i });
      if (i > 0) {
        const prec = C.portes[i - 1];
        const mini = Math.hypot(g.x - prec.x, g.z - prec.z) / (Vie.vmaxAir(Vie.VEHICULE_DE_CODE[c.code]) * 1.3);
        if (maintenant - c.tp < mini * 1000) { E.courseAir = null; return refus("Course annulée (passage trop rapide)."); }
      } else c.t0 = maintenant;
      c.i = i; c.tp = maintenant;
      if (i < C.portes.length - 1) return this.envoyer(ws, { t: "aero", type: "porte", i });
      // l'arrivee : le chrono, la medaille, le record
      E.courseAir = null;
      const s = Math.round((maintenant - c.t0) / 100) / 10;
      const med = A.medaille(c.id, c.type, s);
      const cle = `${c.id}:${c.type}`;
      v.aeroRecords = v.aeroRecords || {};
      const record = !v.aeroRecords[cle] || s < v.aeroRecords[cle];
      if (record) v.aeroRecords[cle] = s;
      const tous = (await this.ctx.storage.get("aeroRecords")) || {};
      const liste = (tous[cle] || []).filter((r) => r.id !== moi.id || r.s <= s);
      if (!liste.some((r) => r.id === moi.id)) liste.push({ id: moi.id, nom: moi.nom, s });
      tous[cle] = liste.sort((a, b) => a.s - b.s).slice(0, 5);
      await this.ctx.storage.put("aeroRecords", tous);
      const pause = maintenant - (v.aeroCourse || 0) < A.PAUSE_COURSE_AIR * (this.echelle?.() || 1);
      const argent = med < 3 && !pause ? C.prix[med] : 0;
      if (argent) v.aeroCourse = maintenant;
      this.gagner(moi.id, { argent, xp: [40, 25, 15, 8][med], compte: "course-air", activite: true }, `${C.emoji} ${C.nom} en ${s} s${[" · or 🥇", " · argent 🥈", " · bronze 🥉", ""][med]}`);
      return this.envoyer(ws, { t: "aero", type: "course-fin", course: c.id, s, med, record, argent, pause: med < 3 && pause, classement: tous[cle] });
    }

    // ---------------- les livraisons : un colis du terminal de fret vers la ville (route) ou vers les iles (par les airs)
    case "aero-livr-prendre": {
      if (!pres(A.FRET.guichet, 12)) return refus("Les colis se prennent au guichet du terminal de fret.");
      if (E.livr) return refus("Livrez d’abord votre colis en cours (ou annulez-le).");
      if (prison() || recherche()) return refus("Pas de livraison pour l’instant.");
      if (maintenant - (v.aeroLivr || 0) < A.LIVRAISON.pause * (this.echelle?.() || 1)) return refus("Le prochain colis arrive dans quelques secondes…");
      const air = Boolean(m.air);
      if (air && !this.vehiculesPour(moi.id).some((k) => Vie.VEHICULES[k]?.sorte === "air")) return refus("Les livraisons aériennes demandent un avion ou un hélicoptère (concession, vitrine Aviation privée).");
      let dest;
      if (air) dest = tirer(A.LIVRAISONS_AIR);
      else { const L = this.pv.lieu(tirer(A.LIVRAISONS_ROUTE)); dest = L && { id: L.id, nom: L.nom.replace(/\s*\(.*\)$/, ""), x: L.entree.x, z: L.entree.z }; }
      if (!dest) return;
      const d = Math.hypot(dest.x - A.FRET.guichet.x, dest.z - A.FRET.guichet.z);
      const limite = Math.max(90, d / (air ? 18 : A.LIVRAISON.vitesseRoute) + 40) * 1000;
      E.livr = { ...dest, air, d, debut: maintenant, limite: maintenant + limite, colis: tirer(A.COLIS), prix: A.gainLivraison(d, air) };
      return this.envoyer(ws, { t: "aero", type: "livr", livr: vueLivr(E.livr) });
    }
    case "aero-livr-annuler": E.livr = null; return this.envoyer(ws, { t: "aero", type: "livr", livr: null });
    case "aero-livr-livrer": {
      const c = E.livr;
      if (!c) return;
      if (!pres(c, c.air ? 22 : A.LIVRAISON.rayon)) return refus(`Le colis est attendu à : ${c.nom}.`);
      if (c.air && (moi.y || 0) > 6) return refus("Posez-vous pour remettre le colis.");
      if (maintenant - c.debut < (c.d / A.LIVRAISON.vitesseMax) * 1000) return refus("Livraison non reconnue.");
      E.livr = null;
      v.aeroLivr = maintenant;
      if (maintenant > c.limite) {
        this.envoyer(ws, { t: "aero", type: "livr", livr: null });
        return refus("⏱️ Trop tard : le client a annulé la commande.");
      }
      const bonus = maintenant < c.debut + (c.limite - c.debut) * 0.6 ? 1.2 : 1;
      this.gagner(moi.id, { argent: Math.round(c.prix * bonus), xp: c.air ? 20 : 12, compte: "livraisons", activite: true }, `📦 Livraison : ${c.colis} · ${c.nom}${bonus > 1 ? " (en avance +20 %)" : ""}`);
      return this.envoyer(ws, { t: "aero", type: "livr", livr: null, fini: true });
    }

    // ---------------- le casse du fret : 2 a 4 joueurs vident le coffre du terminal de fret
    case "aero-casse-creer": case "aero-casse-rejoindre": {
      const K = A.CASSE;
      if (!pres(A.FRET.coffre, K.rayon)) return refus("Le coffre est au terminal de fret de l’aéroport.");
      if (v.metier === "police") return refus("Un policier ne braque pas le fret !");
      if (prison() || recherche()) return refus("Vous êtes déjà en pleine action.");
      if (maintenant - (v.aeroCasse || 0) < K.pauseJoueur * (this.echelle?.() || 1)) return refus("Trop tôt : faites-vous oublier un moment.");
      let c = this.casseAero;
      if (c && c.etat === "recrute" && maintenant - c.cree > K.recrutementMs) c = this.casseAero = null;
      if (!c) {
        if (maintenant - (this.derniereCasseAero || 0) < K.pauseGlobale * (this.echelle?.() || 1)) return refus("Le fret est sous haute surveillance : revenez plus tard.");
        this.casseAero = { chef: moi.id, membres: [moi.id], etat: "recrute", cree: maintenant, debut: 0 };
        this.aeroDiffuserCasse({ texte: `🧨 ${moi.nom} monte une équipe pour le casse du fret (2 à 4).` });
        return;
      }
      if (c.membres.includes(moi.id)) return this.aeroDiffuserCasse();
      if (c.etat !== "recrute") return refus("Un casse est déjà en cours.");
      if (c.membres.length >= K.max) return refus(`L’équipe est complète (${K.max}).`);
      c.membres.push(moi.id);
      return this.aeroDiffuserCasse({ texte: `🤝 ${moi.nom} rejoint l’équipe du casse.` });
    }
    case "aero-casse-quitter": {
      const c = this.casseAero;
      if (!c || !c.membres.includes(moi.id) || c.etat !== "recrute") return;
      c.membres = c.membres.filter((id) => id !== moi.id);
      if (!c.membres.length) { this.casseAero = null; return this.aeroDiffuserCasse(); }
      if (c.chef === moi.id) c.chef = c.membres[0];
      return this.aeroDiffuserCasse({ texte: `${moi.nom} quitte l’équipe.` });
    }
    case "aero-casse-lancer": {
      const K = A.CASSE;
      const c = this.casseAero;
      if (!c || c.chef !== moi.id || c.etat !== "recrute") return;
      const ici = (id) => { const e = this.etats.get(id); if (!e || !this.ctx.getWebSockets(String(id)).length) return false; const q = V.versLocal(e.x, e.z); return Math.hypot(q.x - A.FRET.coffre.x, q.z - A.FRET.coffre.z) <= K.rayon; };
      c.membres = c.membres.filter((id) => this.etats.has(id));
      if (c.membres.length < K.min) return refus(`Il faut au moins ${K.min} équipiers (vrais joueurs) devant le coffre.`);
      if (!c.membres.every(ici)) return refus("Toute l’équipe doit être devant le coffre.");
      c.etat = "perce"; c.debut = maintenant; c.police = this.policiers().length > 0;
      this.derniereCasseAero = maintenant;
      for (const id of c.membres) { const w = this.vieDe(id); if (w) { w.aeroCasse = maintenant; this.garderVie(id); } }
      if (c.police) {
        for (const id of c.membres) this.crime(id, "braquage", "Casse du fret de l’aéroport");
        this.alerterPolice(moi, "🚨 CASSE EN COURS au terminal de fret de l’aéroport !", 2);
        this.diffuser?.({ t: "police", type: "annonce", texte: `🚨 Casse au fret de l’aéroport ! La police est alertée.` });
      }
      return this.aeroDiffuserCasse({ texte: "🔩 Le perçage commence : restez tous devant le coffre !", duree: K.dureeMs });
    }
    case "aero-casse-fin": {
      const K = A.CASSE;
      const c = this.casseAero;
      if (!c || c.etat !== "perce" || !c.membres.includes(moi.id)) return;
      if (maintenant - c.debut < K.dureeMs - 600) return;
      this.casseAero = null;
      const presents = c.membres.filter((id) => {
        const e = this.etats.get(id);
        if (!e || !this.ctx.getWebSockets(String(id)).length) return false;
        const q = V.versLocal(e.x, e.z);
        return Math.hypot(q.x - A.FRET.coffre.x, q.z - A.FRET.coffre.z) <= K.rayon + 6;
      });
      const part = presents.length >= K.min ? A.partCasse(presents.length) : 0;
      for (const id of c.membres) {
        if (!presents.includes(id) || !part) { this.envoyerA(id, { t: "aero", type: "casse-fin", part: 0, texte: part ? "Vous avez quitté le coffre : pas de part." : "L’équipe s’est dispersée : le casse échoue." }); continue; }
        if (c.police) {
          const a = this.act(id);
          a.butin = (a.butin || 0) + part;
          this.crime(id, "butin", "Fret vidé");
          this.envoyerA(id, { t: "police", type: "butin", butin: a.butin });
          this.envoyerA(id, { t: "aero", type: "casse-fin", part, police: true, texte: `💰 ${part.toLocaleString("fr-FR")} F chacun : semez la police pour les garder !` });
          this.envoyerMonEtat?.(id);
        } else {
          const pq = Math.round(part * K.sansPolice);
          this.aeroEtat(id).planque = { fin: maintenant + K.planqueMs, part: pq };
          this.envoyerA(id, { t: "aero", type: "casse-fin", part: pq, planques: A.PLANQUES, fin: K.planqueMs, texte: `💰 ${pq.toLocaleString("fr-FR")} F : mettez le butin à l’abri dans une planque avant 5 min !` });
        }
      }
      if (c.police) { this.diffuserStatuts?.(); this.garderActions?.(); }
      return;
    }
    case "aero-planque": {
      const q = E.planque;
      if (!q) return;
      const ok = A.PLANQUES.find((p) => pres(p, p.r));
      if (maintenant > q.fin) { E.planque = null; return refus("⏱️ Trop tard : le butin a été retrouvé."); }
      if (!ok) return refus("Ce n’est pas une planque : Rocher du phare ou Île aux Palmiers.");
      if ((moi.y || 0) > 6) return refus("Posez-vous d’abord.");
      E.planque = null;
      this.gagner(moi.id, { argent: q.part, xp: 30, compte: "braquages", activite: true, sansHumeur: true }, `💰 Butin du casse à l’abri (${ok.nom})`);
      return this.envoyer(ws, { t: "aero", type: "planque-ok" });
    }
  }
}

const vueLivr = (c) => ({ id: c.id, nom: c.nom, x: c.x, z: c.z, air: c.air, colis: c.colis, prix: c.prix, reste: Math.max(0, c.limite - Date.now()), d: Math.round(c.d) });
