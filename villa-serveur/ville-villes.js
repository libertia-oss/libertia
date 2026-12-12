// Les quatre villes (voir lib/jeux/villes.js), cote serveur. Chaque ville a ses propres objets (un par salle) : l'objet apprend
// la sienne par l'en-tete X-Villa-Ville (pose par functions/api/villa/entrer.js) et la garde en memoire de stockage.
// Les vols : l'aeroport (ville-aeroport.js) appelle voyager() ; le serveur ne deplace personne lui-meme : il demande au
// navigateur de se reconnecter a la ville choisie (le billet est deja paye).
// La CONTINUITE : la vie d'un joueur (argent, vehicules, niveau...) le suit de ville en ville ; une seule copie fait foi.
// Au depart, elle est envoyee a la ville d'arrivee (/vie-recevoir) et marquee « partie » ici (v.parti = ville). Si on
// entre dans une ville ou sa vie est « partie » (ou jamais venue : premiere visite), on la rapatrie (/vie-ceder) d'ou
// elle est ; celle-ci la marque partie a son tour. L'Afrique (Soléra) est le point de depart de tout le monde.
import * as VV from "../lib/jeux/villes.js";
import { nomSalle } from "../lib/salles.js";
import { ARGENT_DEPART } from "../lib/jeux/vie.js";
import { viePropre } from "./vie.js";
import { planDe, outilsDe, vueDe } from "../lib/jeux/plans/index.js";

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const SAUTS_MAX = 4;      // au plus 4 villes a remonter pour retrouver une vie (garde-fou contre une boucle)
const ATTENTE_VERROU_MS = 1500;   // une porte interne attend au plus 1,5 s que le verrou du joueur se libere, puis repond « occupe »
const ESSAIS_CEDER = 6;           // reclamer une vie : 6 essais (environ 4 s en tout) avant de refuser l'entree, jamais de second depart
export const OCCUPE = Symbol("occupe");
import * as Y from "../lib/jeux/voyages.js";
import { entree } from "../lib/jeux/surs.js";

export function installerVilles(Villa) {
  const P = Villa.prototype;

  // La ville de cet objet (jamais invalide : repli sur l'Afrique, la ville d'origine).
  P.villeId = function () { return VV.villeValide(this.ville) || VV.VILLE_PAR_DEFAUT; };
  // Le PLAN de la ville de cette salle (donnee versionnee, voir lib/jeux/plans/) et ses fonctions (lieuDe, parcelle...). Lu a chaque fois
  // (la ville est apprise apres la construction de l'objet) ; planDe renvoie toujours le meme objet pour une ville : rien n'est copie.
  // Plusieurs villes peuvent partager un isolat : ne jamais garder le plan dans une variable de module.
  Object.defineProperty(P, "plan", { get() { return planDe(this.villeId()); }, configurable: true });
  Object.defineProperty(P, "outilsPlan", { get() { return outilsDe(this.plan); }, configurable: true });
  // `pv` : la « vue » du plan de cette salle = un module aux memes noms que lib/jeux/ville.js (lieu, lieuDe, parcelle, PRISON, CELLULES,
  // QUARTIERS...) mais lie aux donnees DE LA VILLE. Toute lecture d'un element du plan passe par `this.pv`, jamais par le `V` global (qui est
  // le plan v1 : faux pour Sanbara, et plusieurs villes partagent un isolat). Les reperes communs (versLocal, OX, OZ, dansZone) restent sur V.
  Object.defineProperty(P, "pv", { get() { return vueDe(this.plan); }, configurable: true });
  P.profil = function () { return VV.villeDe(this.ville); };
  P.metiersVille = function () { return VV.metiersDe(this.villeId()); };
  // un metier d'apres son identifiant (venu du navigateur ou d'une vie enregistree) : jamais une propriete heritee (« constructor »)
  P.metier = function (id) { return entree(this.metiersVille(), String(id)); };

  // appelee a chaque entree : la premiere fois, la ville est inscrite pour toujours
  P.apprendreVille = async function (valeur) {
    const v = VV.villeValide(valeur);
    if (!v || this.ville) return;
    this.ville = v;
    try { await this.ctx.storage.put("ville", v); } catch (e) { console.error("ville", e?.message); }
  };

  // les destinations de l'aeroport : les villes des AUTRES pays (dans son pays, on prend le train)
  P.listeVilles = function () {
    const moi = this.villeId();
    return VV.ORDRE.filter((id) => id !== moi && VV.prixVol(moi, id) > 0).map((id) => ({ id, nom: VV.VILLES[id].nom, continent: VV.VILLES[id].continent, prix: VV.prixVol(moi, id), secondes: Y.secondesTrajet("avion", moi, id), emoji: VV.VILLES[id].emoji }));
  };

  // Le voyage lui-meme : on dit au navigateur de passer a la ville (il se reconnecte). Faux si la destination est inconnue.
  P.voyager = async function (joueur, villeId, extra = {}) {
    const dest = VV.villeValide(villeId);
    if (!dest || dest === this.villeId()) return false;
    // la vie part AVANT le joueur : si la ville d'arrivee ne la recoit pas, le vol est annule (billet rembourse)
    const v = this.vieDe(joueur.id) || await this.chargerVie(joueur.id);
    if (!(await this.envoyerVieA(joueur.id, v, dest))) return false;
    this.envoyerA?.(joueur.id, { t: "voyage", ville: dest, nom: VV.VILLES[dest].nom, emoji: VV.VILLES[dest].emoji, mode: extra.mode || "avion" });
    return true;
  };

  // ------------------------------------------------------------------ continuite de la vie entre les villes
  // l'objet de la meme salle dans une autre ville (la salle est apprise a l'entree : en-tete X-Villa-Salle)
  P.salleSoeur = async function (ville) {
    if (!this.salleNum) this.salleNum = (await this.ctx.storage.get("salle")) || 1;
    return this.env.VILLA.get(this.env.VILLA.idFromName(nomSalle(this.salleNum, ville)));
  };
  P.apprendreSalle = async function (valeur) {
    const s = Number(valeur);
    if (!Number.isInteger(s) || s < 1 || s > 999 || s === this.salleNum) return;
    this.salleNum = s;
    try { await this.ctx.storage.put("salle", s); } catch (e) { console.error("salle", e?.message); }
  };
  // Essai local seulement (MODE_ESSAI) : ESSAI_LATENCE (ms) avant chaque appel a une autre ville et a la base D1 des voyages. En local
  // tout repond en moins d'une milliseconde ; en ligne, les villes et D1 sont a des dizaines de millisecondes : c'est dans ces
  // attentes qu'un autre onglet peut reclamer la vie (banc outils/essai_continuite_onglets.mjs). Jamais defini en ligne.
  P.latenceEssai = function () {
    const ms = this.env?.MODE_ESSAI ? Number(this.env.ESSAI_LATENCE) : 0;
    return ms > 0 ? attendre(ms * (0.5 + Math.random())) : null;
  };
  const appel = async (objet, chemin, corps, ville, sauts) => {
    const rep = await objet.fetch(new Request(`https://villa.interne${chemin}`, {
      method: "POST",
      headers: { "content-type": "application/json", "X-Villa-Ville": ville, "X-Villa-Sauts": String(sauts) },
      body: JSON.stringify(corps),
    }));
    return rep.ok ? rep.json() : null;
  };

  // ------------------------------------------------------------------ le VERROU par joueur (un seul ecrivain de sa vie a la fois)
  // Dans une ville, tout ce qui lit puis ecrit la vie d'un joueur en attendant entre les deux (base D1, autre ville) passe par la
  // MEME file, une operation apres l'autre : ses messages (index.js), son entree et son depart, les portes internes qui cedent ou
  // recoivent sa vie, le credit d'un achat. Sans elle, la vie pouvait etre cedee a une ville PENDANT qu'on l'envoyait a une autre
  // (atterrissage + second onglet) : deux copies vivantes, donc de l'argent en double (banc outils/essai_continuite_onglets.mjs).
  // C'est la meme file que celle des messages (this.files) : un clic et une cession ne se croisent jamais.
  P.verrouVie = function (id, fn) {
    this.files = this.files || new Map();
    const avant = this.files.get(id) || Promise.resolve();
    const suite = avant.then(() => fn());
    const fin = suite.catch(() => {});
    this.files.set(id, fin);
    fin.then(() => { if (this.files.get(id) === fin) this.files.delete(id); });
    return suite;
  };
  // Pour les portes internes (appelees par une AUTRE ville) : on n'attend la file qu'un temps borne. Deux villes qui se reclament la
  // meme vie en meme temps s'attendraient l'une l'autre pour toujours ; ici l'une repond « occupe » et l'autre reessaie un peu plus
  // tard. Vaut OCCUPE si la file ne s'est pas liberee a temps (rien n'a ete fait).
  P.verrouVieBorne = async function (id, fn, ms = ATTENTE_VERROU_MS) {
    this.files = this.files || new Map();
    const fin = Date.now() + ms;
    while (this.files.has(id)) {
      if (Date.now() >= fin) return OCCUPE;
      await Promise.race([this.files.get(id), attendre(40)]);
    }
    return this.verrouVie(id, fn);          // (aucune attente entre le test et la prise : personne ne passe entre les deux)
  };

  // envoyer sa vie a une autre ville, puis la marquer partie ici (gardee tout de suite : c'est de l'argent).
  // A appeler SOUS le verrou du joueur (message, entree) : personne ne peut ceder la vie pendant l'envoi.
  P.envoyerVieA = async function (id, v, dest) {
    try {
      await this.latenceEssai();
      const r = await appel(await this.salleSoeur(dest), "/vie-recevoir", { id, vie: v }, dest, 0);
      if (!r?.ok) return false;
    } catch (e) { console.error("vie-recevoir", e?.message); return false; }
    v.parti = dest;
    this.garderVie(id);
    await this.viderVies();
    this.vies.delete(id);
    return true;
  };

  // vrai si CETTE ville a deja la vie vivante du joueur (en memoire ou gardee, non partie, et qui fait foi ici)
  P.vieVivanteIci = async function (id) {
    const m = this.vies?.get(id);
    if (m) return !m.parti;
    const brut = await this.ctx.storage.get(`vie:${id}`);
    return Boolean(brut && !brut.parti && (brut.importe || this.villeId() === VV.VILLE_PAR_DEFAUT));
  };

  // la porte interne : une autre ville nous envoie une vie (elle fait foi des maintenant). Sous le verrou du joueur ; refusee si la
  // vie vivante est deja ici (l'ecraser perdrait ce qui y a ete gagne ou depense) : la ville d'envoi garde alors la sienne.
  P.recevoirVie = async function (d) {
    if (!Number.isInteger(d?.id) || !d.vie || typeof d.vie !== "object") return Response.json({ ok: false }, { status: 400 });
    const r = await this.verrouVieBorne(d.id, () => this.recevoirVieSousVerrou(d));
    return r === OCCUPE ? Response.json({ ok: false, occupe: true }) : r;
  };
  P.recevoirVieSousVerrou = async function ({ id, vie }) {
    if (await this.vieVivanteIci(id)) { console.error("vie-recevoir : une vie vivante est deja ici", id); return Response.json({ ok: false, deja: true }); }
    const v = this.vieDepuis(vie);
    this.vies = this.vies || new Map();
    this.vies.set(id, v);
    this.garderVie(id);
    await this.viderVies();
    return Response.json({ ok: true });
  };

  // la porte interne : une autre ville reclame la vie (le joueur y entre) ; on la lui cede et on la marque partie.
  // Soléra est le REGISTRE : si elle n'a jamais vu ce joueur et qu'on lui demande de creer (« creer »), c'est elle qui
  // fait son depart (300 000 F) et le marque deja parti vers la ville demandeuse. Un seul ecrivain : deux villes qui
  // reclament en meme temps un joueur inconnu ne peuvent pas fabriquer chacune son depart.
  // (sous le verrou du joueur : jamais pendant qu'un de ses messages, son entree ou un envoi de sa vie est en cours ici)
  P.cederVie = async function (d, sauts) {
    if (!Number.isInteger(d?.id)) return Response.json({ vie: null });
    const r = await this.verrouVieBorne(d.id, () => this.cederVieSousVerrou(d, sauts));
    return r === OCCUPE ? Response.json({ vie: null, occupe: true }) : r;
  };
  P.cederVieSousVerrou = async function ({ id, vers, creer }, sauts) {
    const dest = VV.villeValide(vers);
    if (!Number.isInteger(id) || !dest || dest === this.villeId()) return Response.json({ vie: null });
    const brut = await this.ctx.storage.get(`vie:${id}`);
    if (!brut && !this.vies?.has(id)) {                                          // jamais venu ici
      if (!creer || this.villeId() !== VV.VILLE_PAR_DEFAUT) return Response.json({ vie: null, jamais: true });
      const neuve = viePropre(undefined);
      const copie = JSON.parse(JSON.stringify(neuve));
      neuve.parti = dest;
      await this.ctx.storage.put(`vie:${id}`, neuve);                              // (sans attente entre la lecture et l'ecriture)
      return Response.json({ vie: copie, neuve: true });
    }
    const v = await this.chargerVie(id, sauts);
    if (v.parti) return Response.json({ vie: null });                          // introuvable plus loin : on ne cede rien
    const copie = JSON.parse(JSON.stringify(v));
    v.parti = dest;
    this.garderVie(id);
    await this.viderVies();
    this.vies.delete(id);
    return Response.json({ vie: copie });
  };

  // La graine des cours de la bourse est UNE pour toutes les villes de la salle : Solera (le registre) la tire et la garde, les autres
  // la lui demandent (une seule fois, puis la gardent). Sans cela, deux villes auraient des cours differents et un joueur gagnerait
  // de l'argent en achetant dans l'une et revendant dans l'autre. Jamais de graine locale en secours : bourse fermee plutot que fausse.
  P.donnerGraine = async function () {
    if (this.villeId() !== VV.VILLE_PAR_DEFAUT) return Response.json({ graine: 0 }, { status: 400 });
    return Response.json({ graine: await this.graineLocale() });
  };
  P.graineRegistre = async function () {
    const gardee = await this.ctx.storage.get("graineRegistre");
    if (gardee) return gardee;
    let r = null;
    for (let essai = 0; essai < 3 && !r?.graine; essai++) {
      if (essai) await attendre(150 * essai);
      try { r = await appel(await this.salleSoeur(VV.VILLE_PAR_DEFAUT), "/graine-bourse", {}, VV.VILLE_PAR_DEFAUT, 0); } catch (e) { console.error("graine-bourse", e?.message); }
    }
    if (!r?.graine) throw new Error("graine de la bourse injoignable");
    await this.ctx.storage.put("graineRegistre", r.graine);
    return r.graine;
  };

  // une vie recue d'ailleurs, remise en forme pour cette ville
  P.vieDepuis = function (vie) {
    const v = { ...vie };
    v.parti = null;
    v.importe = true;
    return v;
  };

  // A l'entree (voir chargerVie dans vie.js) : faut-il aller chercher la vie ailleurs ? Rend la vie rapatriee, ou null (la vie
  // d'ici fait foi). « brut » : ce que cette ville a garde (ou rien). Premiere visite d'une autre ville que Soléra : la vie vient
  // de Soléra ; ce qu'on avait gagne ici avant la continuite (l'argent au-dessus du depart) est ajoute, rien n'est perdu.
  // JAMAIS de second depart : si la vie existe quelque part mais ne repond pas, on reessaie puis on REFUSE l'entree.
  P.vieAilleurs = async function (id, brut, sauts = 0) {
    const ici = this.villeId();
    const source = brut?.parti && brut.parti !== ici ? VV.villeValide(brut.parti)
      : !brut?.importe && ici !== VV.VILLE_PAR_DEFAUT ? VV.VILLE_PAR_DEFAUT : null;
    if (!source || !this.env?.VILLA) return null;
    if (sauts >= SAUTS_MAX) throw new Error("vie : trop de villes a remonter");
    const creer = source === VV.VILLE_PAR_DEFAUT && !brut?.parti;
    let r = null;
    for (let essai = 0; essai < ESSAIS_CEDER && !r?.vie && !r?.jamais; essai++) {
      // (la ville d'en face n'a peut-etre pas fini de ranger la vie qu'on lui a envoyee, ou son verrou est pris : « occupe ») ;
      // un peu de hasard dans l'attente, pour que deux villes qui se reclament la vie ne reessaient pas au meme instant
      if (essai) await attendre(150 * essai + Math.random() * 250);
      try { await this.latenceEssai(); r = await appel(await this.salleSoeur(source), "/vie-ceder", { id, vers: ici, creer }, source, sauts + 1); } catch (e) { console.error("vie-ceder", e?.message); }
    }
    if (!r?.vie) throw new Error(`vie de ${id} injoignable (${source})`);
    const v = this.vieDepuis(r.vie);
    if (r.neuve) {
      // Soléra vient de creer son depart : s'il avait deja une vie separee ici (d'avant la continuite), c'est CELLE-LA qui devient sa vie
      if (brut && !brut.importe && !brut.parti) return { ...brut, parti: null, importe: true };
      return v;
    }
    if (brut && !brut.importe && !brut.parti && Number.isFinite(brut.argent)) v.argent += Math.max(0, Math.round(brut.argent - ARGENT_DEPART));
    return v;
  };

  // ------------------------------------------------------------------ crochets des bancs d'essai (MODE_ESSAI seulement)
  // essai-copie : ce que CETTE ville garde pour le joueur « cible » (memoire ou stockage), sans rien rapatrier.
  // essai-ancienne : fabrique une ancienne vie SEPAREE (d'avant la continuite : ni « importe » ni « parti ») avec « argent ».
  // essai-sommeil : la ville oublie toutes les vies en memoire, comme un objet qui se reveille apres une hibernation (le cas
  // ordinaire en ligne, que les robots du banc ne voyaient jamais : leurs villes restaient eveillees).
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), essai: async function (ws, moi, m) {
    if (!this.env?.MODE_ESSAI) return;
    if (m.action === "essai-sommeil") {
      await this.viderVies();
      this.vies = undefined;
      return this.envoyer(ws, { t: "essai", type: "sommeil", ville: this.villeId() });
    }
    const cible = Number(m.cible);
    if (!Number.isInteger(cible)) return;
    if (m.action === "essai-ancienne") {
      const v = viePropre(undefined);                  // (une vie neuve : viePropre() migrerait un objet partiel et y ajouterait 300 000)
      v.argent = Number(m.argent) || ARGENT_DEPART;
      if (m.importe) v.importe = true;                 // (comme une vie arrivee par voyage : banc de la restitution, outils/essai_restitution_serveur.mjs)
      this.vies?.delete(cible);
      await this.ctx.storage.put(`vie:${cible}`, v);
    }
    const brut = this.vies?.get(cible) || await this.ctx.storage.get(`vie:${cible}`);
    this.envoyer(ws, { t: "essai", type: "copie", ville: this.villeId(), cible, copie: brut ? { argent: Math.floor(brut.argent), vehicules: [...(brut.vehicules || [])], parti: brut.parti || null, importe: Boolean(brut.importe), achats: Object.keys(brut.achats || {}) } : null });
  } };
}
