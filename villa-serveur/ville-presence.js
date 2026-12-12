// La PRESENCE entre les villes (N1) : une salle = une ville, donc un ami qui joue dans une autre ville n'etait « connecte » pour
// personne (B29, B42). Chaque salle ecrit dans la base (D1, table villa_presence) la ville de ceux qui jouent, et lit celle de
// leurs amis ; la fiche d'un ami dit alors « en ligne » et le nom de sa ville. Le serveur est la seule source : le navigateur
// n'affirme rien. Ecriture a l'entree, toutes les minutes tant que le joueur parle au serveur, et effacee au depart.
import * as VV from "../lib/jeux/villes.js";
import { nomSalle } from "../lib/salles.js";

const BATTEMENT_MS = 60_000;      // le joueur est reecrit au plus une fois par minute
const LECTURE_MS = 2_500;         // la salle relit ses amis d'ailleurs au plus toutes les 2,5 s
const VALIDE_MS = 10 * 60_000;    // une ligne plus vieille est oubliee (salle tombee sans avoir pu effacer)

export function installerPresence(Villa) {
  const P = Villa.prototype;

  P.presenceBase = async function () {
    if (!this.env?.DB) return null;
    try { await this.schema?.(); } catch (e) { console.error("presence: schema", e?.message); return null; }
    return this.env.DB;
  };

  // ou joue ce membre en ce moment (salle de cette ville), ecrit sans attendre : la presence ne retarde jamais une action
  P.presenceEcrire = function (id, maintenant = Date.now()) {
    const e = this.etats.get(id);
    if (e) e.presenceLe = maintenant;
    const ville = this.villeId();
    const salle = nomSalle(this.salleNum || 1, ville);
    return this.presenceBase().then((base) => base?.prepare(
      "INSERT INTO villa_presence (membre_id, ville, salle, vu_ms) VALUES (?, ?, ?, ?) ON CONFLICT(membre_id) DO UPDATE SET ville = excluded.ville, salle = excluded.salle, vu_ms = excluded.vu_ms",
    ).bind(id, ville, salle, maintenant).run()).catch((e2) => console.error("presence: ecriture", e2?.message));
  };

  // il part : la ligne s'efface, mais seulement si elle est encore a cette salle (une autre ville a pu l'ecrire entre-temps)
  P.presenceEffacer = function (id) {
    const salle = nomSalle(this.salleNum || 1, this.villeId());
    return this.presenceBase().then((base) => base?.prepare("DELETE FROM villa_presence WHERE membre_id = ? AND salle = ?").bind(id, salle).run())
      .catch((e) => console.error("presence: effacement", e?.message));
  };

  // ce que cette salle sait d'un ami qui joue AILLEURS : { ville, ou } ou null
  P.presenceAilleurs = function (id) {
    const p = this.presAilleurs?.get(id);
    if (!p || Date.now() - p.vu > VALIDE_MS) return null;
    return p;
  };

  // a chaque message d'un joueur : battement (ecriture) et relecture limitee des amis des joueurs de la salle
  P.presenceBattre = function (moi, maintenant = Date.now()) {
    if (maintenant - (moi.presenceLe || 0) > BATTEMENT_MS) this.presenceEcrire(moi.id, maintenant);
    return this.presenceLire(maintenant);
  };

  P.presenceLire = async function (maintenant = Date.now(), force = false) {
    if (this.presEnCours || (!force && maintenant - (this.presLu || 0) < LECTURE_MS)) return;
    this.presLu = maintenant;
    const suivis = new Map();                                    // ami -> joueurs de la salle qui l'ont en ami
    for (const id of this.etats.keys()) {
      for (const a of Object.keys(this.vieDe(id)?.amis || {})) {
        const aid = Number(a);
        if (this.ctx.getWebSockets(String(aid)).length) continue;       // il est ici : la salle le voit elle-meme
        if (!suivis.has(aid)) suivis.set(aid, []);
        suivis.get(aid).push(id);
      }
    }
    const avant = this.presAilleurs || new Map();
    if (!suivis.size) { this.presAilleurs = new Map(); return; }
    this.presEnCours = true;
    try {
      const base = await this.presenceBase();
      if (!base) return;
      const ids = [...suivis.keys()];
      const neuf = new Map();
      for (let i = 0; i < ids.length; i += 90) {
        const lot = ids.slice(i, i + 90);
        const r = await base.prepare(`SELECT membre_id, ville, vu_ms FROM villa_presence WHERE vu_ms > ? AND membre_id IN (${lot.map(() => "?").join(",")})`).bind(Date.now() - VALIDE_MS, ...lot).all();
        for (const x of r.results || []) {
          const ville = VV.VILLES[x.ville];
          if (!ville) continue;
          neuf.set(x.membre_id, { ville: x.ville, ou: ville.nom, vu: x.vu_ms });
        }
      }
      this.presAilleurs = neuf;
      // ceux dont l'etat a change (arrive, parti, change de ville) : leurs amis d'ici recoivent une fiche a jour
      const preves = new Set();
      for (const [aid, joueurs] of suivis) if (avant.get(aid)?.ville !== neuf.get(aid)?.ville) for (const j of joueurs) preves.add(j);
      for (const j of preves) this.envoyerVie?.(j);
    } catch (e) {
      console.error("presence: lecture", e?.message);
    } finally {
      this.presEnCours = false;
    }
  };
}
