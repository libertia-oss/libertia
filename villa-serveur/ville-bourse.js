// La BOURSE cote serveur : ordres au marche et a cours limite, dividendes, frais, historique, actualites, bougies, et le MODE ECOLE
// (lecons, quiz payes une fois, compte d'entrainement (sans risque)). Regles : lib/jeux/bourse.js, finance.js, bourse-actus.js,
// bourse-ecole.js. Le serveur decide de tout (prix, frais, impots, execution des ordres, recompenses) ; le navigateur affiche.
// Messages { t: "vie", action: "bourse-liste" | "bourse-bougies" | "bourse-acheter" | "bourse-vendre" | "bourse-annuler" |
// "bourse-lecon" | "bourse-quiz" | "bourse-exo-reset" | "bourse-essai-krach" } ; reponses { t: "bourse", ... } (avec " sous " pour les annexes).
// Un ordre a cours limite bloque l'argent (achat) ou les actions (vente) ; il est execute au premier moment ou le cours le permet,
// MEME si le joueur est parti : le serveur rejoue les cours depuis la creation de l'ordre (les cours sont calcules, pas stockes).
import * as F from "../lib/jeux/finance.js";
import * as B from "../lib/jeux/bourse.js";
import * as N from "../lib/jeux/bourse-actus.js";
import * as Ec from "../lib/jeux/bourse-ecole.js";
import * as Eco from "../lib/jeux/economie.js";
import * as Vie from "../lib/jeux/vie.js";

const francs = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
const MAX_POSITIONS = 40;

export function installerBourse(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), bourse: actionBourse };

  // ---------------------------------------------------------------- les comptes : le vrai (la vie du joueur) et l'entrainement
  // h : { argent, portefeuille, pnl } ; st : { ordres, histo, divPeriode, divJour }
  function compteDe(v, ecole) {
    v.bourse = v.bourse && typeof v.bourse === "object" ? v.bourse : {};
    const b = v.bourse;
    if (!Array.isArray(b.ordres)) b.ordres = [];
    if (!Array.isArray(b.histo)) b.histo = [];
    if (!ecole) { v.portefeuille = v.portefeuille || {}; return { ecole: false, h: v, st: b }; }
    b.ecole = b.ecole && typeof b.ecole === "object" ? b.ecole : {};
    if (!b.ecole.faites) b.ecole.faites = {};
    if (!b.ecole.exo) b.ecole.exo = neufExo();
    return { ecole: true, h: b.ecole.exo, st: b.ecole.exo };
  }
  const neufExo = () => ({ argent: B.ECOLE_ARGENT, portefeuille: {}, pnl: 0, ordres: [], histo: [], divPeriode: null });
  const note = (c, e) => { c.st.histo.unshift(e); c.st.histo.length = Math.min(c.st.histo.length, B.HISTO_MAX); };

  // ---------------------------------------------------------------- dividendes + ordres a cours limite : a rejouer avant toute operation
  P.reglerBourse = function (c, tick, admin, maintenant = Date.now()) {
    const g = this.graine || 0;
    const fait = [];
    // 1. les dividendes des periodes ecoulees (versees sur ce qu'on DETENAIT : le portefeuille ne change que par ces fonctions)
    const cour = B.periodeDe(tick);
    if (c.st.divPeriode === null || c.st.divPeriode === undefined) c.st.divPeriode = cour;
    const depuis = Math.max(c.st.divPeriode + 1, cour - B.PERIODES_MAX + 1);
    for (let p = depuis; p <= cour; p++) {
      let brut = 0;
      for (const [id, pos] of Object.entries(c.h.portefeuille)) if (pos.n > 0) brut += pos.n * B.dividendeParAction(id, p, g, this.krachForce);
      if (brut < 1) continue;
      const taxe = admin ? 0 : Math.round(brut * B.IMPOT_DIVIDENDE);
      let net = brut - taxe;
      if (!c.ecole && !admin) {
        const jour = Vie.jourDe(maintenant);
        const j = c.st.divJour && c.st.divJour.jour === jour ? c.st.divJour : (c.st.divJour = { jour, net: 0 });
        net = Math.max(0, Math.min(net, B.DIVIDENDE_PLAFOND_JOUR - j.net));
        j.net += net;
      }
      if (net < 1) continue;
      c.h.argent += net;
      if (!c.ecole) this.recetteVille?.(-net);                 // la ville paie les dividendes (et touche l'impot, deja retire du net)
      note(c, { t: maintenant, type: "dividende", montant: net, brut, taxe });
      fait.push(`💶 Dividendes : +${francs(net)}`);
    }
    c.st.divPeriode = cour;
    // 2. les ordres a cours limite
    const reste = [];
    for (const o of c.st.ordres) {
      const r = B.chercherExecution(o, tick, g, this.krachForce);
      if (!r) { reste.push(o); continue; }
      if (r.expire) {
        if (o.sens === "achat") c.h.argent += o.reserve; else { const pos = c.h.portefeuille[o.actif]; if (pos) pos.res = Math.max(0, (pos.res || 0) - o.n); }
        note(c, { t: maintenant, type: "expire", sens: o.sens, actif: o.actif, n: o.n, limite: o.limite });
        fait.push(`⌛ Ordre expiré : ${o.sens} ${o.n} × ${F.actif(o.actif, g)?.nom || o.actif} à ${francs(o.limite)}`);
        continue;
      }
      const e = o.sens === "achat" ? this.executerAchat(c, o.actif, o.n, r.prix, B.FRAIS.limite, "limite", maintenant, o.reserve) : this.executerVente(c, o.actif, o.n, r.prix, B.FRAIS.limite, "limite", admin, maintenant, true);
      fait.push(`✅ Ordre exécuté : ${e}`);
    }
    c.st.ordres = reste;
    return fait;
  };

  // executer un achat de " n " actions au prix " prix " (frais " tf ") ; " reserve " : argent deja bloque (ordre limite), rendu s'il en reste
  P.executerAchat = function (c, id, n, prix, tf, mode, maintenant, reserve = 0) {
    const A = F.actif(id, this.graine || 0);
    const montant = prix * n;
    const frais = Math.round(montant * tf);
    c.h.argent += reserve - montant - frais;                 // (reserve : 0 pour un ordre au marche, deja verifie avant)
    const p = c.h.portefeuille[id] || { n: 0, cout: 0, res: 0 };
    p.cout = Math.round(((p.cout * p.n) + montant + frais) / (p.n + n));            // prix de revient moyen, frais compris
    p.n += n;
    c.h.portefeuille[id] = p;
    note(c, { t: maintenant, type: "achat", mode, actif: id, n, prix, frais });
    return `+${n} ${A?.nom || id} à ${francs(prix)} (frais ${francs(frais)})`;
  };
  P.executerVente = function (c, id, n, prix, tf, mode, admin, maintenant, reserve = false) {
    const A = F.actif(id, this.graine || 0);
    const p = c.h.portefeuille[id];
    const montant = prix * n;
    const frais = Math.round(montant * tf);
    const gain = montant - frais - p.cout * n;
    const impot = gain > 0 && !admin && !c.ecole ? Math.round(gain * Eco.BOURSE.impotPlusValue) : 0;
    c.h.argent += montant - frais - impot;
    c.h.pnl = (c.h.pnl || 0) + gain - impot;
    if (impot) this.recetteVille?.(impot);
    p.n -= n;
    if (reserve) p.res = Math.max(0, (p.res || 0) - n);
    if (p.n <= 0) delete c.h.portefeuille[id];
    note(c, { t: maintenant, type: "vente", mode, actif: id, n, prix, frais, impot, gain: Math.round(gain - impot) });
    return `−${n} ${A?.nom || id} à ${francs(prix)} : ${francs(montant - frais - impot)} reçus${impot ? ` (impôt sur la plus-value ${francs(impot)})` : ""}${gain < 0 ? ` · perte ${francs(-gain)}` : ""}`;
  };

  // ---------------------------------------------------------------- ce que voit le joueur
  P.vueBourse = async function (id, ecole = false, sous = null) {
    const v = this.vieDe(id);
    const g = await this.graineBourse();
    const tick = F.tickDe(Date.now());
    const admin = this.etats.get(id)?.role === "admin";
    const c = v ? compteDe(v, ecole) : null;
    const fait = c ? this.reglerBourse(c, tick, admin) : [];
    if (fait.length) { this.garderVie(id); this.envoyerVie(id); }
    const liste = F.cotes(tick, g).map((a) => a.id);
    const detenus = c ? Object.keys(c.h.portefeuille).filter((k) => !liste.includes(k)) : [];
    const actifs = [];
    const prix = {}; const variations = {}; const courbes = {};
    for (const k of [...liste, ...detenus]) {
      const a = F.actif(k, g);
      if (!a) continue;
      prix[k] = F.cours(k, tick, g, this.krachForce);
      variations[k] = F.variation(k, tick, 120, g, this.krachForce);
      courbes[k] = F.historique(k, tick, 48, 4, g, this.krachForce);
      actifs.push({ id: k, nom: a.nom, emoji: a.emoji, cat: a.cat, rendement: a.rendement || 0, pousse: Boolean(a.pousse), cote: liste.includes(k), faillite: F.enFaillite(k, tick, g), liquidite: a.liquidite || B.LIQUIDITE_DEFAUT, ecart: a.ecart ?? B.ECART_DEFAUT });
    }
    const cible = (t) => F.cotes(t, g).filter((a) => !a.indice).map((a) => a.id);
    const actus = N.dernieresNouvelles(tick, g, cible, (k) => F.actif(k, g)?.nom || k, 10).map((n) => ({ id: n.id, titre: n.titre, source: n.source, emoji: n.emoji, sens: n.sens, il: (tick - n.tick) * F.TICK_MS }));
    // avertissements de faillite (jeunes pousses qui vont couler)
    for (const a of F.poussesDe(tick, g)) if (a.mort !== null && tick >= a.mort - F.POUSSES.preavis && tick < a.mort + 60) actus.unshift({ id: a.id, titre: `${a.nom} : difficultés de trésorerie, des fournisseurs réclament leur dû`, source: N.OFFICIELLE.nom, emoji: "⚠️", sens: -1, il: (tick - (a.mort - F.POUSSES.preavis)) * F.TICK_MS });
    const h = c?.h;
    const ordresRes = c ? c.st.ordres.filter((o) => o.sens === "achat").reduce((a, o) => a + o.reserve, 0) : 0;
    const e = v ? compteDe(v, true).h : null;
    const faites = v?.bourse?.ecole?.faites || {};
    return {
      t: "bourse", sous, now: Date.now(), tick, ecole, krach: Math.round(F.krachDe(tick, g, this.krachForce) * 100) / 100,
      plafondBourse: 0, actifs, prix, variations, courbes, portefeuille: h?.portefeuille || {}, pnl: Math.round(h?.pnl || 0), argent: Math.floor(h?.argent || 0), reserve: ordresRes,
      ordres: c ? c.st.ordres : [], histo: c ? c.st.histo.slice(0, 30) : [], actus, messages: fait,
      frais: { marche: B.FRAIS.marche, limite: B.FRAIS.limite, impot: admin ? 0 : Eco.BOURSE.impotPlusValue, impotDividende: B.IMPOT_DIVIDENDE },
      dividende: { periodeMs: B.PERIODE_DIVIDENDE * F.TICK_MS, prochainDans: ((B.periodeDe(tick) + 1) * B.PERIODE_DIVIDENDE - tick) * F.TICK_MS, plafondJour: B.DIVIDENDE_PLAFOND_JOUR },
      ecoleEtat: { faites: Object.fromEntries(Object.entries(faites).map(([k, x]) => [k, x.score])), diplome: Boolean(v?.bourse?.ecole?.diplome), lecons: Ec.LECONS.map((l) => ({ id: l.id, emoji: l.emoji, titre: l.titre, duree: l.duree })), recompense: Ec.RECOMPENSE_LECON, recompenseDiplome: Ec.RECOMPENSE_DIPLOME, exo: e ? { argent: Math.floor(e.argent), pnl: Math.round(e.pnl) } : null },
    };
  };

  // ---------------------------------------------------------------- les actions
  async function actionBourse(ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const g = await this.graineBourse();
    const ecole = m.mode === "ecole";
    const admin = moi.role === "admin";
    const tick = F.tickDe(maintenant);
    const rendre = async (sous = null) => { this.garderVie(moi.id); if (!ecole) this.envoyerVie(moi.id); return this.envoyer(ws, await this.vueBourse(moi.id, ecole, sous)); };
    switch (m.action) {
      case "bourse-liste": return this.envoyer(ws, await this.vueBourse(moi.id, ecole));
      // (essais en local seulement : un krach impose, qui commence maintenant ; " fin " l'arrete)
      case "bourse-essai-krach":
        if (!this.env?.MODE_ESSAI) return;
        this.krachForce = m.fin ? null : F.tickDe(maintenant) - 12;
        this.cacheClassement = null;
        return this.envoyer(ws, await this.vueBourse(moi.id));
      case "bourse-bougies": {
        const k = String(m.id);
        if (!F.actif(k, g)) return;
        const pas = B.PAS_BOUGIES.includes(Number(m.pas)) ? Number(m.pas) : 60;
        return this.envoyer(ws, { t: "bourse", sous: "bougies", id: k, pas, tick, bougies: B.bougies(k, tick, pas, 48, g, this.krachForce) });
      }
      case "bourse-exo-reset": {
        compteDe(v, true);
        v.bourse.ecole.exo = neufExo();
        return rendre();
      }
      case "bourse-acheter": case "bourse-vendre": {
        const achat = m.action === "bourse-acheter";
        const A = F.actif(String(m.id), g);
        const n = Math.floor(Number(m.n) || 0);
        if (!A || n < 1 || n > 1e7) return refus("Quantité ou actif invalide.");
        const c = compteDe(v, ecole);
        this.reglerBourse(c, tick, admin, maintenant);
        const cote = F.cotes(tick, g).some((a) => a.id === A.id);
        const prix = F.cours(A.id, tick, g, this.krachForce);
        const limite = m.ordre === "limite" ? Math.floor(Number(m.limite) || 0) : 0;
        if (m.ordre === "limite" && limite < 1) return refus("Cours limite invalide.");
        if (m.ordre === "limite" && c.st.ordres.length >= B.LIMITE_ORDRES) return refus(`Au plus ${B.LIMITE_ORDRES} ordres en attente : annulez-en un.`);
        let dit;
        if (achat) {
          if (!cote) return refus("Cette société n’est plus cotée : on ne peut plus en acheter.");
          if (prix <= 0) return refus("Cette société est en faillite.");
          if (!c.h.portefeuille[A.id] && Object.keys(c.h.portefeuille).length >= MAX_POSITIONS) return refus("Portefeuille plein : vendez une ligne.");
          if (m.ordre === "limite" && limite < prix) {
            const reserve = Math.ceil(n * limite * (1 + B.FRAIS.limite));
            if (c.h.argent < reserve) return refus(`Pas assez d’argent : un ordre à ${francs(limite)} bloque ${francs(reserve)}.`);
            c.h.argent -= reserve;
            c.st.ordres.push({ id: `o${maintenant.toString(36)}${Math.floor(Math.random() * 1000).toString(36)}`, sens: "achat", actif: A.id, n, limite, tick, expire: tick + B.DUREE_ORDRE_TICKS, reserve });
            this.envoyer(ws, { t: "achat", texte: `📋 Ordre d’achat posé : ${n} × ${A.nom} si le cours ≤ ${francs(limite)} (${francs(reserve)} bloqués, valable 24 h)`, prix: 0 });
            return rendre();
          }
          const limiteOrdre = m.ordre === "limite";
          const pm = limiteOrdre ? prix : B.prixMarche("achat", prix, prix * n, A.id, g);
          const tf = limiteOrdre ? B.FRAIS.limite : B.FRAIS.marche;
          const total = pm * n + Math.round(pm * n * tf);
          if (c.h.argent < total) return refus(`Pas assez d’argent (il faut ${francs(total)} avec les frais).`);
          dit = this.executerAchat(c, A.id, n, pm, tf, limiteOrdre ? "limite" : "marche", maintenant);
          if (!ecole) this.compter(moi.id, "trades");
        } else {
          const p = c.h.portefeuille[A.id];
          const dispo = p ? p.n - (p.res || 0) : 0;
          if (!p || dispo < 1) return refus(p ? "Ces actions sont déjà engagées dans un ordre en attente." : "Vous n’en possédez pas.");
          const nb = Math.min(n, dispo);
          if (m.ordre === "limite" && limite > prix) {
            p.res = (p.res || 0) + nb;
            c.st.ordres.push({ id: `o${maintenant.toString(36)}${Math.floor(Math.random() * 1000).toString(36)}`, sens: "vente", actif: A.id, n: nb, limite, tick, expire: tick + B.DUREE_ORDRE_TICKS, reserve: 0 });
            this.envoyer(ws, { t: "achat", texte: `📋 Ordre de vente posé : ${nb} × ${A.nom} si le cours ≥ ${francs(limite)} (valable 24 h)`, prix: 0 });
            return rendre();
          }
          const limiteOrdre = m.ordre === "limite";
          const pm = limiteOrdre ? prix : B.prixMarche("vente", prix, prix * nb, A.id, g);
          dit = this.executerVente(c, A.id, nb, pm, limiteOrdre ? B.FRAIS.limite : B.FRAIS.marche, limiteOrdre ? "limite" : "marche", admin, maintenant);
          if (prix <= 0) dit += " · société en faillite : mise perdue";
          if (!ecole) this.compter(moi.id, "trades");
        }
        this.envoyer(ws, { t: "achat", texte: `${ecole ? "🎓 [Entraînement] " : ""}${A.emoji} ${dit}`, prix: 0 });
        return rendre();
      }
      case "bourse-annuler": {
        const c = compteDe(v, ecole);
        this.reglerBourse(c, tick, admin, maintenant);
        const o = c.st.ordres.find((x) => x.id === String(m.ordre));
        if (!o) return refus("Cet ordre n’existe plus (exécuté ou expiré).");
        c.st.ordres = c.st.ordres.filter((x) => x !== o);
        if (o.sens === "achat") c.h.argent += o.reserve; else { const p = c.h.portefeuille[o.actif]; if (p) p.res = Math.max(0, (p.res || 0) - o.n); }
        this.envoyer(ws, { t: "achat", texte: "Ordre annulé.", prix: 0 });
        return rendre();
      }
      // ---------------- l'ecole
      case "bourse-lecon": {
        const L = Ec.lecon(String(m.id));
        if (!L) return;
        return this.envoyer(ws, { t: "bourse", sous: "lecon", id: L.id, emoji: L.emoji, titre: L.titre, texte: L.texte, quiz: L.quiz.map((q) => ({ q: q.q, r: q.r })), fait: v.bourse?.ecole?.faites?.[L.id]?.score ?? null, recompense: Ec.RECOMPENSE_LECON });
      }
      case "bourse-quiz": {
        const L = Ec.lecon(String(m.id));
        if (!L || !Array.isArray(m.reponses)) return;
        compteDe(v, true);
        const ecoleV = v.bourse.ecole;
        const score = L.quiz.reduce((a, q, i) => a + (Number(m.reponses[i]) === q.bon ? 1 : 0), 0);
        const reussi = score >= Ec.REUSSITE;
        const deja = ecoleV.faites[L.id];
        let gagne = 0;
        let texte;
        if (reussi && !deja) {
          ecoleV.faites[L.id] = { score, t: maintenant };
          gagne += Ec.RECOMPENSE_LECON;
          texte = `🎓 Leçon « ${L.titre} » réussie (${score}/3) : +${francs(Ec.RECOMPENSE_LECON)} !`;
          if (!ecoleV.diplome && Ec.LECONS.every((x) => ecoleV.faites[x.id])) {
            ecoleV.diplome = true;
            gagne += Ec.RECOMPENSE_DIPLOME;
            texte += ` 🏅 DIPLÔME d’investisseur : +${francs(Ec.RECOMPENSE_DIPLOME)} !`;
          }
          v.argent += gagne;
          v.xp += 10;
        } else if (reussi) {
          texte = `✅ ${score}/3 : bravo, leçon déjà validée (la récompense ne se gagne qu’une fois).`;
          if (score > (deja.score || 0)) deja.score = score;
        } else {
          texte = `❌ ${score}/3 : relisez la leçon et réessayez (il faut ${Ec.REUSSITE}/3).`;
        }
        this.envoyer(ws, { t: "achat", texte, prix: 0 });
        this.garderVie(moi.id);
        this.envoyerVie(moi.id);
        // la correction : les bonnes reponses, une fois le quiz rendu
        this.envoyer(ws, { t: "bourse", sous: "quiz", id: L.id, score, reussi, gagne, bonnes: L.quiz.map((q) => q.bon) });
        return this.envoyer(ws, await this.vueBourse(moi.id, ecole));
      }
      default:
    }
  }
}
