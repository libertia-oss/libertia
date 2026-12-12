// Le LIEN du monde d'un pays avec le serveur : la salle de la capitale, region du monde (lib/jeux/cartes/regions.js). On y voit les autres joueurs (a pied
// ou au volant), on y conduit un woro-woro loue 30 minutes, on y achete et loue des biens avec le vrai argent (messages prop-*, voir propriete-monde.js).
// Sans session (ou serveur eteint) le monde reste une visite : le navigateur garde son etat local (monde-pays-page.js) et rien ne casse.
import { Group } from "three";
import { Reseau } from "./reseau.js";
import { interpoler, recevoirPosition } from "./interpolation.js";
import { creerAvatar } from "./avatar.js";
import { chargerPersonnages } from "./avatar-modele.js";
import { creerVehicule } from "./conduite.js";
import { REGIONS } from "../lib/jeux/cartes/regions.js";

export async function connecterMonde(moteur, C, monde, hooks = {}) {
  const R = REGIONS[C.id]; const scene = moteur.scene;
  try { await chargerPersonnages(); } catch (e) { console.warn("monde : les personnages n'ont pas pu se charger", e); }
  const infos = new Map(); const autres = new Map(); let moiId = null; let ok = false; let essaisSansSucces = 0;
  const dansRegion = (x, z) => x >= R.x0 - 5 && x <= R.x0 + 3500 && z >= R.z0 - 5 && z <= R.z0 + 2500;
  const retirer = (id) => { const a = autres.get(id); if (!a) return; scene.remove(a.groupe); a.avatar?.liberer?.(); autres.delete(id); hooks.presents?.(autres.size); };
  const creer = (id) => {
    const i = infos.get(id); if (!i) return null;
    const avatar = creerAvatar(i.avatar, { nom: i.nom, couleur: i.role === "admin" ? "#FFD24A" : i.couleur, badge: i.role === "admin" ? "Admin" : "", admin: i.role === "admin" });
    const groupe = new Group(); groupe.add(avatar.groupe); const voiture = creerVehicule("atlas", i.couleur || "#2D9CF6"); voiture.visible = false; groupe.add(voiture);
    scene.add(groupe); const a = { id, nom: i.nom, avatar, groupe, voiture, cible: { x: 0, z: 0, r: 0, a: 0, y: 0 } }; autres.set(id, a); hooks.presents?.(autres.size); return a;
  };
  const recevoir = (m) => {
    switch (m.t) {
      case "bienvenue": moiId = m.moi; for (const j of m.joueurs || []) infos.set(j.id, j); reseau.envoyer({ t: "monde-entrer", pays: C.id }); break;
      case "monde-ok": ok = true; essaisSansSucces = 0; hooks.connecte?.(true); break;
      case "arrive": infos.set(m.joueur.id, m.joueur); break;
      case "part": infos.delete(m.id); retirer(m.id); break;
      case "pos":
        for (const [id, x, z, r, a, y, ts, vx, vz, ping] of m.l) {
          if (id === moiId) continue;
          if (!dansRegion(x, z)) { retirer(id); continue; }
          const j = autres.get(id) || creer(id); if (!j) continue;
          recevoirPosition(j, x - R.x0, z - R.z0, r, a, y, performance.now(), ts, vx, vz, ping);
        }
        break;
      case "erreur": hooks.message?.(m.message); break;
      case "monde-voiture": hooks.voiture?.(m.fin); break;
      case "monde-activite": case "boutique": case "plongee": case "monde-course": case "crime": hooks.autre?.(m); break;
      case "vie": hooks.vie?.(m); break;
      case "achat": hooks.message?.(m.texte); break;
      default: hooks.autre?.(m);
    }
  };
  const etatReseau = (e, d) => {
    if (e === "coupe") { essaisSansSucces++; hooks.connecte?.(false); if (essaisSansSucces >= 4) { reseau.fermer(); hooks.hors?.("Pas de connexion au jeu en ligne : visite seule."); } }
    else if (e === "ailleurs") { hooks.connecte?.(false); hooks.hors?.("Le jeu est ouvert sur un autre appareil."); }
    else if (e === "banni" || e === "pleine") { hooks.connecte?.(false); hooks.hors?.(e === "pleine" ? "Le serveur est plein : visite seule." : "Accès refusé."); }
  };
  const reseau = new Reseau(recevoir, etatReseau); reseau.ville = R.capitale; reseau.ouvrir();
  return {
    reseau, connecte: () => ok, presents: () => autres.size, envoyer: (m) => reseau.envoyer(m), joueursProches(x, z, r) { const l = []; for (const a of autres.values()) { const d = Math.hypot(a.groupe.position.x - x, a.groupe.position.z - z); if (d <= r) l.push({ id: a.id, nom: a.nom, d }); } return l.sort((p, q) => p.d - q.d); }, positionDe(id) { const a = autres.get(id); return a ? { x: a.groupe.position.x, z: a.groupe.position.z, rot: a.groupe.rotation.y, volant: Boolean(a.voiture.visible) } : null; }, monAvatar: () => (moiId != null ? infos.get(moiId) || null : null),
    // ma position (monde -> region), a chaque image
    position(x, z, r, a, maintenant) { if (ok) reseau.position(x + R.x0, z + R.z0, r, a, 0, maintenant); },
    maj(dt, t) {
      const maintenant = performance.now(); const k = 1 - Math.exp(-dt * 12);
      for (const a of autres.values()) {
        const g = a.groupe; interpoler(a, maintenant, reseau.rtt || 0, dt);
        const nx = a.cible.x; const nz = a.cible.z; const ax = g.position.x; const az = g.position.z; const y = monde.sol(nx, nz).y;
        if (Math.hypot(nx - ax, nz - az) > 40) g.position.set(nx, y, nz); else { g.position.x = nx; g.position.z = nz; g.position.y += (y - g.position.y) * k; }
        let d = a.cible.r - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += d * Math.min(1, dt * (a.cible.a >= 21 ? 30 : 14));
        const v = Math.hypot(g.position.x - ax, g.position.z - az) / Math.max(dt, 0.001); a.vLisse = (a.vLisse || 0) + (Math.min(14, v) - (a.vLisse || 0)) * Math.min(1, dt * 8);
        const auVolant = a.cible.a >= 21; a.voiture.visible = auVolant;
        if (auVolant) { const sx = Math.sin(g.rotation.y); const cz = Math.cos(g.rotation.y); const yAv = monde.sol(nx + sx * 1.5, nz + cz * 1.5).y; const yAr = monde.sol(nx - sx * 1.5, nz - cz * 1.5).y; const yD = monde.sol(nx + cz * 0.8, nz - sx * 0.8).y; const yG = monde.sol(nx - cz * 0.8, nz + sx * 0.8).y; a.voiture.rotation.order = "YXZ"; a.voiture.rotation.x = -Math.atan2(yAv - yAr, 3); a.voiture.rotation.z = Math.atan2(yD - yG, 1.6); a.voiture.position.y = 0.02; }
        if (auVolant !== a.assis) { a.assis = auVolant; if (auVolant) { a.voiture.add(a.avatar.groupe); const ck = a.voiture.userData.cockpit || { x: 0.36, y: 1.15, z: -0.1 }; a.avatar.siege?.({ x: ck.x, y: Math.min(0, ck.y - 1.42), z: ck.z - 0.05 }); a.avatar.activite?.(21); } else { a.groupe.add(a.avatar.groupe); a.avatar.siege?.(null); a.avatar.activite?.(0); } }
        a.avatar.animer?.(dt, t, auVolant ? 0 : a.vLisse * 0.5);
      }
    },
    fermer() { reseau.fermer(); for (const id of [...autres.keys()]) retirer(id); },
  };
}
