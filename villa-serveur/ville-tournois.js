// Les tournois de la semaine : chaque victoire a un jeu (echecs, dames, Puissance 4, Ludo, cartes, Quartiers, Serpent,
// boxe, course, mimes, foot, basket) rapporte un point au classement de ce jeu. A la fin de la semaine, les trois premiers
// de chaque jeu recoivent une recompense en argent du jeu (courrier du President) ; un nouveau tournoi commence.
// Le stockage « tournois » garde la semaine en cours et le palmares de la precedente.
// Messages { t: "vie", action: "tournoi-liste" } ; reponse { t: "tournois", ... }.
import * as Vie from "../lib/jeux/vie.js";

export const RECOMPENSES = [100000, 50000, 25000];
export const NOMS_JEUX = {
  echecs: "♟️ Échecs", dames: "⚪ Dames", p4: "🔴 Puissance 4", ludo: "🎲 Ludo", cartes: "🃏 Huit américain", quartiers: "🏘️ Quartiers",
  "serpent-duel": "🐍 Serpent à deux", combat: "🥊 Boxe", course: "🏎️ Course", mime: "🎭 Mimes", foot: "⚽ Foot", basket: "🏀 Basket",
};
const MIN_JOUEURS = 3;          // un tournoi ne paie que s'il a eu au moins 3 participants

export function installerTournois(Villa) {
  const P = Villa.prototype;
  P.MODULES_VIE = { ...(P.MODULES_VIE || {}), tournoi: actionTournoi };

  P.chargerTournois = async function () {
    if (!this.tournois) this.tournois = (await this.ctx.storage.get("tournois")) || { semaine: Vie.semaine(), jeux: {}, noms: {}, precedent: null };
    if (this.tournois.semaine !== Vie.semaine()) await this.cloreTournois();
    return this.tournois;
  };

  // fin de semaine : recompenser les trois premiers de chaque jeu, garder le palmares, repartir de zero
  P.cloreTournois = async function () {
    const T = this.tournois;
    const palmares = {};
    for (const [jeu, scores] of Object.entries(T.jeux || {})) {
      const tri = Object.entries(scores).sort((a, b) => b[1] - a[1]);
      if (tri.length < MIN_JOUEURS) continue;
      palmares[jeu] = tri.slice(0, 3).map(([id, pts], i) => ({ id: Number(id), nom: T.noms?.[id] || `Joueur n°${id}`, pts, prime: RECOMPENSES[i] }));
    }
    this.tournois = { semaine: Vie.semaine(), jeux: {}, noms: {}, precedent: { semaine: T.semaine, palmares } };
    await this.ctx.storage.put("tournois", this.tournois);     // d'abord : jamais deux fois les primes
    for (const [jeu, podium] of Object.entries(palmares)) {
      for (const [i, g] of podium.entries()) {
        try {
          await this.cadeau(g.id, {
            cle: `tournoi:${T.semaine}:${jeu}`, argent: g.prime, titre: `🏆 Tournoi ${NOMS_JEUX[jeu] || jeu}`,
            texte: `Vous finissez ${["1er", "2e", "3e"][i]} du tournoi de la semaine (${g.pts} victoires). Le Président vous offre ${Vie.francs(g.prime)} : bravo !`,
          });
        } catch (e) { console.error("tournoi", e?.message); }
      }
    }
    await this.viderVies?.();
  };

  // une victoire (appele par victoire() et finir() dans index.js)
  P.pointTournoi = async function (jeu, id) {
    if (!NOMS_JEUX[jeu] || !Number.isInteger(id)) return;
    const T = await this.chargerTournois();
    T.jeux[jeu] = T.jeux[jeu] || {};
    T.jeux[jeu][id] = (T.jeux[jeu][id] || 0) + 1;
    T.noms[id] = this.etats.get(id)?.nom || T.noms[id] || `Joueur n°${id}`;
    if (!this.minuteurTournois) this.minuteurTournois = setTimeout(() => { this.minuteurTournois = null; this.ctx.storage.put("tournois", this.tournois).catch(() => {}); }, 5000);
  };

  P.vueTournois = function (id) {
    const T = this.tournois || { jeux: {}, noms: {} };
    return {
      t: "tournois", semaine: T.semaine, recompenses: RECOMPENSES, minimum: MIN_JOUEURS,
      jeux: Object.entries(NOMS_JEUX).map(([jeu, nom]) => {
        const tri = Object.entries(T.jeux?.[jeu] || {}).sort((a, b) => b[1] - a[1]);
        const rang = tri.findIndex(([x]) => Number(x) === id);
        return { jeu, nom, joueurs: tri.length, top: tri.slice(0, 5).map(([x, pts]) => ({ nom: T.noms?.[x] || `Joueur n°${x}`, pts })), moi: rang >= 0 ? { rang: rang + 1, pts: tri[rang][1] } : null };
      }),
      precedent: T.precedent || null,
    };
  };
}

async function actionTournoi(ws, moi, m) {
  if (m.action !== "tournoi-liste") return;
  await this.chargerTournois();
  return this.envoyer(ws, this.vueTournois(moi.id));
}
