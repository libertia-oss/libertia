// Prendre un passager : le conducteur invite quelqu'un qui est tout pres, la personne accepte, puis elle voyage assise dans la
// voiture (son navigateur la place sur celle du conducteur). Le serveur ne fait que mettre en relation et tenir la liste.
// Messages { t: "vie", action: "passager-inviter" (a) | "passager-reponse" (de, oui) | "passager-descendre" | "passager-fin" }.
//
// Comme dans les jeux de ville : une voiture qui roule n'est PAS condamnee par defaut. Quelqu'un qui est tout pres peut ouvrir la
// portiere et monter (« passager-monter »), sans invitation. Le conducteur la condamne en roulant (« passager-verrou », touche L)
// et peut faire descendre quelqu'un (« passager-ejecter »).
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";

// les places d'un vehicule (le conducteur compris) ; une moto en a 2, une hypercar 2, un gbaka 18 (on s'arrete a MAX passagers)
const placesDe = (a) => {
  const k = Vie.VEHICULE_DE_CODE[a];
  const p = Vie.VEHICULES[k]?.fiche?.places;
  return typeof p === "number" ? p : 5;
};
const auVolant = (e) => e && (Vie.codeRoute(e.a) || (e.a >= 28 && e.a <= 35 && e.a !== 33 && e.a !== 34));

const PORTEE = 10;
const MAX = 3;

export function installerPassagers(Villa) {
  const P = Villa.prototype;

  P.passagersDe = function (conducteur) {
    return [...(this.passagers || new Map()).entries()].filter(([, c]) => c === conducteur).map(([p]) => p);
  };

  P.envoyerPassagers = function (conducteur) {
    this.envoyerA(conducteur, { t: "passager-liste", passagers: this.passagersDe(conducteur).map((id) => ({ id, nom: this.etats.get(id)?.nom || "?" })) });
  };

  P.actionPassager = function (ws, moi, m) {
    this.passagers = this.passagers || new Map();
    this.invitations = this.invitations || new Map();       // cible -> { de, quand }
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    switch (m.action) {
      case "passager-inviter": {
        const cible = this.etats.get(Number(m.a));
        if (!cible || cible.id === moi.id) return;
        if (!(moi.a >= 28) && moi.role !== "admin") return refus("Il faut être au volant d’une voiture pour prendre un passager.");
        if (!V.dansZone(moi.x, moi.z)) return refus("On prend des passagers en ville.");
        if (this.passagersDe(moi.id).length >= MAX) return refus(`Votre voiture est pleine (${MAX} passagers).`);
        if (this.passagers.has(cible.id)) return refus(`${cible.nom} est déjà passager·ère.`);
        if (Math.hypot(cible.x - moi.x, cible.z - moi.z) > PORTEE) return refus(`${cible.nom} est trop loin : approchez-vous (${PORTEE} m).`);
        this.invitations.set(cible.id, { de: moi.id, quand: Date.now() });
        this.envoyerA(cible.id, { t: "passager-demande", de: moi.id, nom: moi.nom });
        return this.envoyer(ws, { t: "achat", texte: `🧍 Invitation envoyée à ${cible.nom}`, prix: 0 });
      }
      case "passager-reponse": {
        const inv = this.invitations.get(moi.id);
        if (!inv || inv.de !== Number(m.de) || Date.now() - inv.quand > 60000) return;
        this.invitations.delete(moi.id);
        const cond = this.etats.get(inv.de);
        if (!m.oui) { if (cond) this.envoyerA(cond.id, { t: "achat", texte: `${moi.nom} préfère marcher.`, prix: 0 }); return; }
        if (!cond || !(cond.a >= 28) || Math.hypot(cond.x - moi.x, cond.z - moi.z) > PORTEE + 4) return refus("Le conducteur est déjà parti.");
        if (this.passagersDe(cond.id).length >= MAX) return refus("La voiture est pleine.");
        this.passagers.set(moi.id, cond.id);
        this.envoyer(ws, { t: "passager-ok", de: cond.id, nom: cond.nom });
        return this.envoyerPassagers(cond.id);
      }
      // monter dans la voiture d'un autre joueur, si elle n'est pas condamnee
      case "passager-monter": {
        const cond = this.etats.get(Number(m.a));
        if (!cond || cond.id === moi.id) return;
        if (!auVolant(cond)) return refus(`${cond.nom} n’est pas au volant d’une voiture.`);
        if (moi.a >= 21) return refus("Descendez d’abord de votre véhicule.");
        if (this.passagers.has(moi.id)) return refus("Vous êtes déjà dans une voiture.");
        if (Math.hypot(cond.x - moi.x, cond.z - moi.z) > 6) return refus("Approchez-vous de la voiture.");
        if (cond.verrouRoule) return refus(`🔒 ${cond.nom} a condamné ses portières.`);
        if (this.bloque?.(cond.id, moi.id)) return refus("Cette personne n’accepte pas de demandes de votre part.");
        const max = Math.min(MAX, placesDe(cond.a) - 1);
        if (this.passagersDe(cond.id).length >= max) return refus(max <= 0 ? "Il n’y a pas de place passager." : "La voiture est pleine.");
        this.passagers.set(moi.id, cond.id);
        this.envoyer(ws, { t: "passager-ok", de: cond.id, nom: cond.nom });
        this.envoyerA(cond.id, { t: "passager-monte", nom: moi.nom, id: moi.id });
        return this.envoyerPassagers(cond.id);
      }
      // le conducteur condamne (ou ouvre) ses portieres en roulant
      case "passager-verrou":
        moi.verrouRoule = Boolean(m.verrou);
        return;
      // le conducteur fait descendre un passager
      case "passager-ejecter": {
        const p = Number(m.a);
        if (this.passagers.get(p) !== moi.id) return;
        this.passagers.delete(p);
        this.envoyerA(p, { t: "passager-fin", raison: `${moi.nom} vous a fait descendre.` });
        return this.envoyerPassagers(moi.id);
      }
      case "passager-descendre": {
        const c = this.passagers.get(moi.id);
        if (c === undefined) return;
        this.passagers.delete(moi.id);
        this.envoyerPassagers(c);
        return this.envoyer(ws, { t: "passager-fin" });
      }
      // le conducteur descend de la voiture : tous les passagers descendent avec lui
      case "passager-fin": {
        for (const p of this.passagersDe(moi.id)) { this.passagers.delete(p); this.envoyerA(p, { t: "passager-fin", raison: `${moi.nom} s’est arrêté·e.` }); }
        return this.envoyerPassagers(moi.id);
      }
      default:
    }
  };
}
