// Les transports payants vers les iles (navette, vedette-taxi, yacht-taxi). Le serveur verifie ou l'on est (au quai
// d'embarquement), fait payer, puis le navigateur joue la traversee (voir vieville.js : traversee).
// Message { t: "vie", action: "transport", id: "navette" | "vedette" | "yacht", depart: "marina" | "ile" } ; reponse { t: "transport", ... }.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import { entree } from "../lib/jeux/surs.js";

export function installerMer(Villa) {
  const P = Villa.prototype;
  P.actionTransport = async function (ws, moi, m, maintenant) {
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const T = entree(V.TRANSPORTS, String(m.id));
    const E = entree(this.pv.EMBARQUEMENTS, String(m.depart));
    if (!T || !E) return;
    if (!V.dansZone(moi.x, moi.z)) return refus("Les navettes partent du port de Soléra.");
    const l = this.posLocale(moi) || V.versLocal(moi.x, moi.z);
    if (Math.hypot(l.x - E.x, l.z - E.z) > 32) return refus(`Rendez-vous au quai d’embarquement : ${E.nom}.`);
    if (this.enPrison?.(moi.id)) return refus("Vous êtes en prison.");
    if (this.act?.(moi.id).recherche > 0) return refus("🚨 Aucun capitaine ne prend un recherché à bord.");
    if (maintenant - (moi.derniereTraversee || 0) < 15000) return refus("Une traversée à la fois : patientez un instant.");
    if (!this.payerVille(ws, moi.id, T.prix, T.nom)) return;
    moi.derniereTraversee = maintenant;
    const v = this.vieDe(moi.id);
    this.ajouterBesoins(moi.id, { loisirs: m.id === "yacht" ? 20 : 8, social: 2 });
    this.venteBusiness?.("transport", T.prix);
    this.envoyer(ws, { t: "transport", id: String(m.id), depart: String(m.depart), prix: T.prix });
    this.envoyer(ws, { t: "achat", texte: `${T.emoji} ${T.nom}`, prix: T.prix });
    if (v) this.envoyerVie(moi.id);
    void Vie;
  };
}
