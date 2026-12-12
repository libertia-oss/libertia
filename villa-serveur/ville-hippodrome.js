// Les courses de chevaux et les paris (cote serveur) : voir lib/jeux/hippodrome.js. ARGENT DU JEU SEULEMENT (rien ne se retire).
// Le serveur tire le resultat avec un SECRET (HMAC-SHA256 de « pays:numero ») : toutes les salles d'un pays obtiennent le meme classement sans
// se parler, et le navigateur ne peut pas le deviner (le classement n'est envoye qu'apres la cloture des paris). Les paris sont gardes dans
// la vie du joueur (v.hip.paris) et REGLES des qu'il est en ligne apres la course (a l'entree, a chaque ouverture du guichet) : un joueur
// qui se deconnecte pendant la course retrouve ses gains au retour. Messages { t: "vie", action: "hip-etat" | "hip-parier" | "hip-regler" }
// (prefixe « hip ») ; reponse { t: "hip", ... }. Sans le secret (variable HIPPODROME_SECRET), les paris sont fermes (sauf en essai local).
import * as VV from "../lib/jeux/villes.js";
import * as H from "../lib/jeux/hippodrome.js";
import * as Vie from "../lib/jeux/vie.js";

const enc = new TextEncoder();
const GARDE = 6;                                   // resultats gardes pour l'affichage (derniers)

export function installerHippodrome(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), hip: actionHippodrome };

  // le secret : une variable de l'environnement (la meme pour toutes les salles) ; en essai local, un secret fixe (jamais en ligne)
  P.secretHippodrome = function () {
    const s = this.env?.HIPPODROME_SECRET;
    if (typeof s === "string" && s.length >= 16) return s;
    return this.env?.MODE_ESSAI ? "essai-local-hippodrome-secret" : null;
  };
  P.hippoOuvert = function () { return Boolean(this.secretHippodrome()) && H.PAYS_HIPPODROME.includes(VV.paysDe(this.villeId())); };

  // le classement d'une course (numeros des partants, du 1er au dernier) : depuis le secret, jamais depuis le navigateur
  P.classementCourse = async function (pays, numero) {
    const secret = this.secretHippodrome();
    if (!secret) return null;
    this.cacheHippo = this.cacheHippo || new Map();
    const cle = `${pays}:${numero}`;
    if (this.cacheHippo.has(cle)) return this.cacheHippo.get(cle);
    const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const octets = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(cle)));
    const ordre = H.classement(H.partants(pays, numero), H.uniformesDe(octets));
    if (this.cacheHippo.size > 50) this.cacheHippo.clear();
    this.cacheHippo.set(cle, ordre);
    return ordre;
  };

  // regle tous les paris dont la course est terminee (numero < celle d'aujourd'hui, ou la course en cours a fini de se courir) ; rend la liste des gains
  P.reglerParis = async function (ws, moi, v, maintenant) {
    const paris = Array.isArray(v.hip?.paris) ? v.hip.paris : [];
    if (!paris.length) return [];
    const courant = H.numeroCourse(maintenant); const ph = H.phaseDe(maintenant).phase;
    const gardes = []; const resultats = [];
    for (const p of paris) {
      const termine = p.numero < courant || (p.numero === courant && ph === "resultat");
      if (!termine && maintenant - p.t < H.GARDE_PARIS_MS) { gardes.push(p); continue; }
      const ordre = await this.classementCourse(p.pays, p.numero);
      if (!ordre) { gardes.push(p); continue; }                                    // pas de secret : on ne regle pas (et on ne perd rien)
      const g = H.gain(p, ordre, H.cotes(H.partants(p.pays, p.numero)));
      if (g > 0) { v.argent += g; if (moi.role !== "admin") this.recetteVille(-g); }
      resultats.push({ numero: p.numero, type: p.type, n: p.n, mise: p.mise, gain: g, ordre });
    }
    v.hip.paris = gardes;
    if (resultats.length) { this.garderVie(moi.id); this.envoyer(ws, { t: "hip", type: "regle", resultats }); this.envoyerVie(moi.id); }
    return resultats;
  };
  P.entreeHippodrome = async function (ws, moi) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    if (v?.hip?.paris?.length) await this.reglerParis(ws, moi, v, Date.now());
  };
}

async function actionHippodrome(ws, moi, m, maintenant) {
  const refus = (message) => this.envoyer(ws, { t: "erreur", message });
  const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
  if (!v) return;
  const ville = this.villeId();
  const pays = VV.paysDe(ville);
  v.hip = v.hip && typeof v.hip === "object" && Array.isArray(v.hip.paris) ? v.hip : { paris: [] };
  const lieuGuichet = () => this.lieuDeRole("paris");
  const AuGuichet = () => this.surRole(moi, "paris", 8);
  switch (m.action) {
    case "hip-etat": {
      if (!H.PAYS_HIPPODROME.includes(pays)) return this.envoyer(ws, { t: "hip", type: "ferme", raison: "Pas de courses de chevaux dans ce pays." });
      if (!this.secretHippodrome()) return this.envoyer(ws, { t: "hip", type: "ferme", raison: "Les courses ne sont pas encore ouvertes." });
      await this.reglerParis(ws, moi, v, maintenant);
      const numero = H.numeroCourse(maintenant);
      const ph = H.phaseDe(maintenant);
      const liste = H.partants(pays, numero); const co = H.cotes(liste);
      const sortie = { t: "hip", type: "etat", pays, ville, numero, phase: ph.phase, reste: ph.reste, depuis: ph.depuis || 0, guichet: AuGuichet(), argent: v.argent,
        partants: liste.map((p, i) => ({ n: p.n, nom: p.nom, robe: p.robe, forme: p.forme, gagnant: co[i].gagnant, place: co[i].place })),
        miseMin: H.MISE_MIN, miseMax: H.MISE_MAX, parisMax: H.PARIS_MAX_PAR_COURSE, marge: H.MARGE,
        mesParis: v.hip.paris.filter((p) => p.numero === numero).map((p) => ({ type: p.type, n: p.n, mise: p.mise })) };
      // le classement n'est envoye qu'apres la cloture (pendant la course : progression ; apres : resultat)
      if (ph.phase !== "paris") sortie.ordre = await this.classementCourse(pays, numero);
      // les dernieres courses terminees (resultats publics)
      sortie.dernieres = [];
      for (let k = 1; k <= H.PARTANTS && sortie.dernieres.length < 3; k++) { const nn = numero - k; const o = await this.classementCourse(pays, nn); if (o) { const l = H.partants(pays, nn); sortie.dernieres.push({ numero: nn, gagnant: l.find((p) => p.n === o[0])?.nom, second: l.find((p) => p.n === o[1])?.nom, troisieme: l.find((p) => p.n === o[2])?.nom }); } }
      return this.envoyer(ws, sortie);
    }
    case "hip-parier": {
      if (!this.hippoOuvert()) return refus("Les paris ne sont pas ouverts ici.");
      if (!lieuGuichet() || !AuGuichet()) return refus("Les paris se prennent au guichet de l’hippodrome (ou de la salle de jeux de la ville).");
      if (!["gagnant", "place"].includes(m.type)) return refus("Type de pari inconnu.");
      const n = Number(m.n); const mise = Number(m.mise);
      if (!Number.isInteger(n) || n < 1 || n > H.PARTANTS) return refus("Ce partant n’existe pas.");
      if (!Number.isInteger(mise) || mise < H.MISE_MIN || mise > H.MISE_MAX) return refus(`Mise : de ${Vie.francs(H.MISE_MIN)} à ${Vie.francs(H.MISE_MAX)}.`);
      const numero = H.numeroCourse(maintenant);
      if (H.phaseDe(maintenant).phase !== "paris") return refus("Les paris sont clos pour cette course : attendez la suivante.");
      if (v.hip.paris.filter((p) => p.numero === numero).length >= H.PARIS_MAX_PAR_COURSE) return refus(`Au plus ${H.PARIS_MAX_PAR_COURSE} paris par course.`);
      if (!this.payerVille(ws, moi.id, mise, "ce pari")) return;
      v.hip.paris.push({ pays, numero, type: m.type, n, mise, t: maintenant });
      this.garderVie(moi.id);
      this.envoyer(ws, { t: "achat", texte: `🏇 Pari ${m.type === "gagnant" ? "gagnant" : "placé"} n°${n}`, prix: mise });
      this.envoyerVie(moi.id);
      return actionHippodrome.call(this, ws, moi, { action: "hip-etat" }, maintenant);
    }
    case "hip-regler": {
      await this.reglerParis(ws, moi, v, maintenant);
      return;
    }
    default:
  }
}
