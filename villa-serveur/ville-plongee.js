// La plongee (cote serveur) : la jauge d'air, la noyade douce (on remonte, sans perdre d'argent), les coffres du fond, la boutique
// de plongee (equipement, revente a 40-60 %). Le serveur valide tout : position et profondeur rapportees, duree sous l'eau,
// cooldown, plafond horaire, un seul gagnant par coffre. Regles : lib/jeux/plongee.js.
// Messages { t: "vie", action: "plongee-etat" | "plongee-acheter" | "plongee-vendre" | "plongee-ramasser", ... } ; reponses { t: "plongee", type }.
import * as V from "../lib/jeux/ville.js";
import * as G from "../lib/jeux/plongee.js";
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";
import * as Regions from "../lib/jeux/cartes/regions.js";
import { ACTIVITES as ActivitesMonde } from "../lib/jeux/cartes/donnees/index.js";

const ENVOI_MS = 1000;           // l'etat de l'air au navigateur : une fois par seconde au plus
const TRESORS_MS = 1500;
const LOCATION_MASQUE = 2500;    // monde : masque et tuba loues pour une plongee (sans equipement a soi)
const CHANCE_MONDE = 0.7;        // monde : une plongee reussie trouve un coffre 7 fois sur 10         // les coffres proches : toutes les 1,5 s sous l'eau

export function installerPlongee(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), plongee: actionPlongee };

  // ------------------------------------------------------------------ les donnees d'un joueur : { mat, col: [objets], hist: [dates des coffres] }
  P.donneesPlongee = async function (id) {
    this.plgDonnees = this.plgDonnees || new Map();
    if (this.plgDonnees.has(id)) return this.plgDonnees.get(id);
    let d = null;
    try { d = await this.ctx.storage.get(`plg:${id}`); } catch { /* lecture impossible : on repart de rien */ }
    if (this.plgDonnees.has(id)) return this.plgDonnees.get(id);          // (un autre appel a fini avant)
    d = {
      mat: G.MATERIEL[d?.mat] ? d.mat : null,
      col: Array.isArray(d?.col) ? d.col.filter((k, i, a) => G.OBJETS[k] && a.indexOf(k) === i) : [],
      hist: Array.isArray(d?.hist) ? d.hist.filter((x) => Number.isFinite(x)).slice(-G.MAX_PAR_HEURE) : [],
    };
    this.plgDonnees.set(id, d);
    return d;
  };
  P.garderPlongee = function (id) {
    const d = this.plgDonnees?.get(id);
    if (d) this.ctx.storage.put(`plg:${id}`, d).catch((e) => console.error("plongee", e?.message));
  };

  // ------------------------------------------------------------------ les coffres (apparition aleatoire, reapparition apres un delai)
  P.tresorsPlongee = async function () {
    if (this.plgTresors) return this.plgTresors;
    if (!this.plgInit) {
      this.plgInit = (async () => {
        let s = null;
        try { s = await this.ctx.storage.get("plg:tresors"); } catch { /* on tire de nouveaux coffres */ }
        const liste = new Map();
        for (const c of Array.isArray(s?.liste) ? s.liste : []) if (c && Number.isFinite(c.x) && Number.isFinite(c.z) && liste.size < G.NB_TRESORS) liste.set(c.id, { id: c.id, x: c.x, z: c.z, y: c.y, dispoLe: Number(c.dispoLe) || 0, pris: false });
        for (let i = 0; liste.size < G.NB_TRESORS; i++) { const c = this.nouveauTresor(`c${i}`, 0); liste.set(c.id, c); }
        this.plgRares = (s && typeof s.rares === "object" && s.rares) || {};
        this.plgTresors = liste;
        return liste;
      })().catch((e) => { this.plgInit = null; throw e; });
    }
    return this.plgInit;
  };
  P.nouveauTresor = function (id, dispoLe) {
    for (let k = 0; k < 40; k++) {
      const x = 40 + Math.random() * (V.LOCAL.x1 - 50 - 40);
      const z = V.RIVAGE + 40 + Math.random() * (V.LOCAL.z1 - 20 - V.RIVAGE - 40);
      const y = G.fondMer(x, z);
      if (G.dansMerPlongee(x, z) && y < -2.5) return { id, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, y: Math.round(y * 100) / 100, dispoLe, pris: false };
    }
    return { id, x: 200, z: 700, y: G.fondMer(200, 700), dispoLe, pris: false };
  };
  P.garderTresors = function () {
    if (this.minuteurTresors) return;
    this.minuteurTresors = setTimeout(() => {
      this.minuteurTresors = null;
      const liste = [...(this.plgTresors?.values() || [])].map((c) => ({ id: c.id, x: c.x, z: c.z, y: c.y, dispoLe: c.dispoLe }));
      this.ctx.storage.put("plg:tresors", { liste, rares: this.plgRares || {} }).catch((e) => console.error("plongee", e?.message));
    }, 2000);
  };

  // ------------------------------------------------------------------ chaque position : l'air baisse sous l'eau, remonte en surface
  P.tickPlongee = function (moi, t) {
    const l = this.posLocale(moi);
    const d = this.plgDonnees?.get(moi.id);
    if (!d && l) { this.donneesPlongee(moi.id).catch(() => {}); }
    const max = G.airMax(d?.mat);
    const s = moi.plg || (moi.plg = { air: max, maj: t, sous: 0, bloque: 0, envoi: 0, vue: 0, dernier: 0 });
    const dt = Math.min(2, Math.max(0, (t - s.maj) / 1000));
    s.maj = t;
    const enMer = Boolean(l && G.dansMerPlongee(l.x, l.z));
    if (s.air > max) s.air = max;
    const sous = enMer && moi.y < G.SOUS_EAU_Y;
    if (sous && s.bloque <= t) {
      s.sous += dt * 1000;
      s.air = Math.max(0, s.air - dt);
      if (s.air <= 0) {
        // noyade douce : on est ramene a la surface, sans perdre d'argent ; 6 s pour reprendre son souffle
        s.bloque = t + 6000;
        s.sous = 0;
        this.envoyerA(moi.id, { t: "plongee", type: "noye", air: 0, max });
      }
    } else if (!sous) {
      s.sous = 0;
      if (moi.y > G.RESPIRE_Y || !enMer) s.air = Math.min(max, s.air + dt * max / G.REMPLISSAGE_S);
    }
    // l'etat envoye (air) tant qu'on est en mer ou que la jauge n'est pas pleine ; les coffres proches seulement sous l'eau
    if ((enMer || s.air < max) && t - s.envoi >= ENVOI_MS) {
      s.envoi = t;
      this.envoyerA(moi.id, { t: "plongee", type: "air", air: Math.round(s.air * 10) / 10, max, mat: d?.mat || null, bloque: Math.max(0, s.bloque - t) });
    }
    if (sous && t - s.vue >= TRESORS_MS && this.plgTresors) {
      s.vue = t;
      const proches = [];
      for (const c of this.plgTresors.values()) {
        if (c.dispoLe > t || c.pris) continue;
        if (Math.hypot(c.x - l.x, c.z - l.z) <= G.VUE_TRESOR_M) { const w = V.versMonde(c.x, c.z); proches.push({ id: c.id, x: Math.round(w.x * 10) / 10, z: Math.round(w.z * 10) / 10, y: c.y }); }
      }
      this.envoyerA(moi.id, { t: "plongee", type: "tresors", liste: proches });
    } else if (sous && !this.plgTresors) this.tresorsPlongee().catch(() => {});
  };

  // ------------------------------------------------------------------ les actions
  async function actionPlongee(ws, moi, m, maintenant) {
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const d = await this.donneesPlongee(moi.id);
    if (!v) return;
    const l = this.posLocale(moi);
    const pres = Boolean(l && Math.hypot(l.x - G.BOUTIQUE.x, l.z - G.BOUTIQUE.z) <= G.BOUTIQUE.portee);
    const jour = Vie.jourDe();
    const vue = () => this.envoyer(ws, {
      t: "plongee", type: "boutique", mat: d.mat, argent: Math.floor(v.argent),
      materiel: Object.entries(G.MATERIEL).map(([id, x]) => ({ id, nom: x.nom, emoji: x.emoji, prix: x.prix, air: x.air, rang: x.rang })),
      collection: d.col.map((id) => ({ id, nom: G.OBJETS[id].nom, emoji: G.OBJETS[id].emoji, genre: G.OBJETS[id].genre, valeur: G.OBJETS[id].valeur, pourcent: G.pourcentRevente(id, jour), offre: G.prixRevente(id, jour) })),
    });
    switch (m.action) {
      case "plongee-etat": return vue();
      // la plongee dans la MER DU MONDE d'un pays : depuis un site de plongee (repere « plongee... »), on descend (debut), on fouille l'epave, on remonte (fin).
      // Le serveur mesure la duree sous l'eau (au moins 8 s, pas plus que l'air), garde le delai et le plafond horaire de la ville, et tire le butin lui-meme.
      case "plongee-monde-debut": case "plongee-monde-fin": {
        if (!moi.monde) return;
        const reperes = entree(ActivitesMonde, moi.monde) || {}; const R = Regions.REGIONS[moi.monde];
        const site = Object.entries(reperes).find(([id, [x, z]]) => id.startsWith("plongee") && Math.hypot(moi.x - (x + R.x0), moi.z - (z + R.z0)) <= 45);
        if (!site) return refus("Il faut être à un site de plongée (repère 🤿).");
        if (this.enPrison?.(moi.id) || this.estKO?.(moi.id)) return refus("Impossible pour le moment.");
        if (m.action === "plongee-monde-debut") {
          if (maintenant - (moi.plgMondeDernier || 0) < G.COOLDOWN_MS) return refus("Reprenez votre souffle avant la prochaine plongée.");
          // sans equipement : on loue un masque et un tuba sur place pour cette plongee
          if (!G.MATERIEL[d.mat] && !this.payerVille(ws, moi.id, LOCATION_MASQUE, "Location masque et tuba")) return;
          this.etatMonde(moi.id).plg = { debut: maintenant, site: site[0], air: G.MATERIEL[d.mat]?.air || 2 * G.AIR_SANS }; this.garderEtatMonde(ws, moi);
          this.envoyer(ws, { t: "plongee", type: "monde-debut", air: this.etatMonde(moi.id).plg.air });
          return this.envoyerVie(moi.id);
        }
        const et = this.etatMonde(moi.id); const p = et.plg; et.plg = null;
        if (!p || p.site !== site[0]) return refus("Plongez d’abord.");
        const duree = maintenant - p.debut; moi.plgMondeDernier = maintenant;
        if (duree < 8000) return this.envoyer(ws, { t: "plongee", type: "monde-fin", texte: "Remonté trop vite : rien trouvé." });
        if (duree > p.air * 1000 + 4000) return this.envoyer(ws, { t: "plongee", type: "monde-fin", texte: "À court d’air : vous remontez les mains vides." });
        d.hist = d.hist.filter((x) => maintenant - x < 3600000);
        if (d.hist.length >= G.MAX_PAR_HEURE) return this.envoyer(ws, { t: "plongee", type: "monde-fin", texte: "Assez de trésors pour cette heure : revenez plus tard." });
        if (Math.random() > CHANCE_MONDE) return this.envoyer(ws, { t: "plongee", type: "monde-fin", texte: "L’épave ne cachait rien cette fois." });
        d.hist.push(maintenant);
        this.envoyer(ws, { t: "plongee", type: "monde-fin", texte: "Coffre trouvé !" });
        return donnerButin.call(this, ws, moi, v, d, maintenant, `monde-${site[0]}`);
      }
      case "plongee-acheter": {
        if (!pres) return refus("La boutique de plongée est sur la plage du port.");
        if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
        const id = String(m.id || "");
        const x = entree(G.MATERIEL, id);
        if (!x) return;
        if (G.rangMateriel(d.mat) >= x.rang) return refus("Vous avez déjà un équipement égal ou meilleur.");
        if (!this.payerVille(ws, moi.id, x.prix, x.nom)) return;
        d.mat = id;
        this.garderPlongee(moi.id);
        this.envoyer(ws, { t: "achat", texte: `${x.emoji} ${x.nom}`, prix: x.prix });
        this.envoyerVie(moi.id);
        return vue();
      }
      case "plongee-vendre": {
        if (!pres) return refus("La revente se fait à la boutique de plongée, sur la plage du port.");
        const id = String(m.id || "");
        if (!d.col.includes(id) || !entree(G.OBJETS, id)) return refus("Vous n’avez pas cet objet.");
        const gain = G.prixRevente(id, jour);
        d.col = d.col.filter((k) => k !== id);              // retire d'abord : un double clic ne paie pas deux fois
        if (G.OBJETS[id].genre === "vehicule") { await this.tresorsPlongee(); if (this.plgRares[id] === moi.id) { delete this.plgRares[id]; this.garderTresors(); } }
        v.argent += gain;
        this.garderPlongee(moi.id);
        this.garderVie(moi.id);
        this.envoyer(ws, { t: "achat", texte: `💰 ${G.OBJETS[id].emoji} ${G.OBJETS[id].nom} revendu : +${gain.toLocaleString("fr-FR")} F (${G.pourcentRevente(id, jour)} % de sa valeur)`, prix: 0 });
        this.envoyerVie(moi.id);
        return vue();
      }
      case "plongee-ramasser": return ramasser.call(this, ws, moi, m, maintenant, v, d, refus);
      default:
    }
  }

  async function ramasser(ws, moi, m, t, v, d, refus) {
    const tresors = await this.tresorsPlongee();
    // (tout ce qui suit est synchrone : deux joueurs ne peuvent pas prendre le meme coffre)
    const s = moi.plg;
    const c = tresors.get(String(m.id || ""));
    if (!c || c.pris || c.dispoLe > t) return refus("Ce coffre est déjà pris.");
    const l = this.posLocale(moi);
    if (!s || !l || !G.dansMerPlongee(l.x, l.z)) return refus("Il faut être sous l’eau.");
    if (this.enPrison?.(moi.id) || this.estKO?.(moi.id)) return refus("Impossible pour le moment.");
    if (!G.MATERIEL[d.mat]) return refus("Il faut un masque ou un équipement de plongée pour ouvrir un coffre (boutique de la plage).");
    if (t - moi.bouge > 3000) return refus("Position trop ancienne : bougez un peu.");
    if (s.bloque > t || s.air <= 0 || moi.y >= G.SOUS_EAU_Y) return refus("Il faut être sous l’eau, avec de l’air.");
    if (s.sous < G.SOUS_EAU_MIN_MS) return refus("Plongez d’abord un instant.");
    if (moi.vit > 6) return refus("Doucement, vous allez trop vite.");
    if (Math.hypot(c.x - l.x, c.z - l.z) > G.RAYON_RAMASSE || Math.abs(moi.y - c.y) > G.HAUTEUR_RAMASSE) return refus("Approchez-vous du coffre.");
    if (t - (s.dernier || 0) < G.COOLDOWN_MS) return refus("Patientez un peu avant le prochain coffre.");
    d.hist = d.hist.filter((x) => t - x < 3600000);
    if (d.hist.length >= G.MAX_PAR_HEURE) return refus("Assez de trésors pour cette heure : revenez plus tard.");
    // le coffre est a vous
    c.pris = true;
    s.dernier = t;
    d.hist.push(t);
    const dispo = t + G.REAPPARITION_MS[0] + Math.random() * (G.REAPPARITION_MS[1] - G.REAPPARITION_MS[0]);
    Object.assign(c, this.nouveauTresor(c.id, dispo));              // il reapparait ailleurs, plus tard
    donnerButin.call(this, ws, moi, v, d, t, c.id);
  }

  // le butin d'un coffre (mer de la ville ou mer du monde d'un pays) : argent, ou objet rare de la collection (memes regles, memes tirages)
  function donnerButin(ws, moi, v, d, t, idCoffre) {
    const rares = this.plgRares || (this.plgRares = {});
    const butin = G.tirerButin(Math.random, (k) => Boolean(rares[k]), (k) => d.col.includes(k));
    let texte;
    if (butin.genre === "argent") {
      v.argent += butin.montant;
      this.saisirSurGain?.(moi.id, v, butin.montant);
      texte = `💰 Coffre : +${butin.montant.toLocaleString("fr-FR")} F`;
    } else {
      const o = G.OBJETS[butin.id];
      d.col.push(butin.id);
      if (butin.genre === "vehicule") rares[butin.id] = moi.id;
      texte = `✨ Trésor RARE : ${o.emoji} ${o.nom} (valeur ${o.valeur.toLocaleString("fr-FR")} F) — à garder ou à revendre à la boutique de plongée`;
      this.diffuser({ t: "annonce", texte: `${moi.nom} a trouvé un trésor rare au fond de la mer : ${o.emoji} ${o.nom} !`, de: "Plongée", quand: t });
    }
    this.garderTresors();
    this.garderPlongee(moi.id);
    this.garderVie(moi.id);
    this.envoyer(ws, { t: "plongee", type: "butin", id: idCoffre, genre: butin.genre, texte, objet: butin.id || null });
    this.envoyer(ws, { t: "achat", texte, prix: 0 });
    this.envoyerVie(moi.id);
  }
}
