// SPORTS D'EAU joues DANS le monde 3D (plan B6) : on pilote une planche, un jet-ski ou un kayak (selon le repere) sur l'eau de la carte du pays et on passe
// des bouees lumineuses DANS L'ORDRE. Chrono + bouees passees dans le petit affichage de activites-monde.js ; score 0 a 3 selon bouees et temps, envoye par
// `finir` UNE seule fois ; le serveur decide seul des gains (monde-activite). On ne refait pas la physique de l'eau : le meme test d'eau que les bateaux de C3
// (`col.eauBateau`, sinon `col.dansLEau` de C2) et la meme houle visible (`houle`, bateaux.js).
// Cote serveur : le joueur reste a moins de PORTEE (40 m) du repere (les bouees sont a <= 30 m) et va a moins de 18 m/s (DEPLACEMENT.pied) : jamais de saut
// de position refuse. Echap rend le joueur sur la terre ferme, au point de depart (degager), sans engin ni bouee.
import { Group, Mesh, BoxGeometry, SphereGeometry, CylinderGeometry, TorusGeometry } from "three";
import { matiere, lumineux } from "./graphisme.js";
import { houle, NIVEAU_EAU, tempsEau } from "./bateaux.js";

// vmax (m/s, toujours < 18 : limite du serveur a pied), accel, virage (rad/s), longueur de l'engin
export const ENGINS = {
  planche: { nom: "Planche", emoji: "🏄", vmax: 9, accel: 4, virage: 1.6, long: 2.4, couleur: 0x35b6ff },
  jetski: { nom: "Jet-ski", emoji: "🌊", vmax: 14, accel: 6, virage: 1.3, long: 2.6, couleur: 0xff5a3d },
  kayak: { nom: "Kayak", emoji: "🛶", vmax: 6, accel: 3, virage: 1.9, long: 3.2, couleur: 0xffc93c },
};
export const REGLAGES = { rayonBouee: 4.5, portee: 30, limite: 100, pause: 1.4, nbMax: 4, nbMin: 3, ecart: 9, seuils: [1, 1.5] };
export const enginDe = (id) => { const s = String(id || ""); return /jetski|jet-ski/.test(s) ? "jetski" : /surf|voile|planche/.test(s) ? "planche" : "kayak"; };
// score : toutes les bouees dans l'ordre ET le temps ; une bouee manquee = 0
export function scoreCourse(passees, total, secondes, par, R = REGLAGES) {
  if (!(total > 0) || passees < total || !(secondes >= 0) || !(par > 0)) return 0;
  return secondes <= par * R.seuils[0] ? 3 : secondes <= par * R.seuils[1] ? 2 : 1;
}
export const tempsDeReference = (longueur, E) => longueur / (E.vmax * 0.55) + 4;

// moteur : { scene, qualite } ; controles : { pos, rot, y, vy, enLAir, mode, bloque, touches, joy, monde.collisions } ; col : { dansLEau, eauBateau?, hauteur, degager }
export function brancherEau({ enMonde, moteur, controles, col = controles?.monde?.collisions, doc = globalThis.document, reglages = {} }) {
  const R = { ...REGLAGES, ...reglages };
  let e = null; const tenue = { g: false, d: false };
  const boutons = doc ? (() => {
    const mk = (txt, cle) => { const b = doc.createElement("button"); b.className = `monde-saut-bouton monde-saut-${cle}`; b.textContent = txt; b.hidden = true;
      const mettre = (v) => () => { tenue[cle] = v; }; b.addEventListener?.("pointerdown", mettre(true)); b.addEventListener?.("pointerup", mettre(false)); b.addEventListener?.("pointerleave", mettre(false)); b.addEventListener?.("pointercancel", mettre(false)); doc.body.append(b); return b; };
    return [mk("◀", "g"), mk("▶", "d")];
  })() : null;
  const montrer = (v) => boutons?.forEach((b) => { b.hidden = !v; });

  const eauOk = (x, z) => { try { return Boolean(col?.eauBateau ? col.eauBateau(x, z, 1.2) : col?.dansLEau?.(x, z)); } catch { return false; } };
  const segmentOk = (a, b) => { const d = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.max(1, Math.ceil(d / 2)); for (let i = 1; i <= n; i++) if (!eauOk(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; };
  // le parcours : un point de mise a l'eau pres du repere, puis des bouees sur l'eau (chacune atteignable en ligne droite depuis la precedente)
  const parcours = (x0, z0) => {
    const cands = []; for (let r = 4; r <= R.portee; r += 3) for (let a = 0; a < 360; a += 15) { const p = { x: x0 + Math.cos(a * Math.PI / 180) * r, z: z0 + Math.sin(a * Math.PI / 180) * r }; if (eauOk(p.x, p.z)) cands.push({ ...p, r }); }
    if (cands.length < R.nbMin + 1) return null;
    const dep = cands[0]; const bouees = []; let cur = dep; const reste = cands.filter((c) => c !== dep && Math.hypot(c.x - dep.x, c.z - dep.z) >= R.ecart);
    while (bouees.length < R.nbMax && reste.length) {
      reste.sort((p, q) => Math.hypot(p.x - cur.x, p.z - cur.z) - Math.hypot(q.x - cur.x, q.z - cur.z));
      const i = reste.findIndex((c) => Math.hypot(c.x - cur.x, c.z - cur.z) >= R.ecart && segmentOk(cur, c)); if (i < 0) break;
      const [c] = reste.splice(i, 1); bouees.push({ x: c.x, z: c.z }); cur = c;
    }
    return bouees.length >= R.nbMin ? { dep: { x: dep.x, z: dep.z }, bouees } : null;
  };

  const nettoyer = () => {
    montrer(false); tenue.g = tenue.d = false;
    if (!e) return; const m = e; e = null;
    m.g.parent?.remove(m.g); m.g.traverse?.((c) => { c.geometry?.dispose?.(); }); for (const k of Object.values(m.mats)) k.dispose?.();
  };
  // pose le joueur sur la terre ferme (jamais en eau profonde ni dans un mur) : degager ; physique remise a zero
  const poser = (x, z) => {
    let p = { x, z }; try { p = col?.degager?.(x, z) || p; } catch { /* sans collisions : le point tel quel */ }
    controles.pos.x = p.x; controles.pos.z = p.z;
    let y = 0; try { y = col?.hauteur?.(p.x, p.z) ?? 0; } catch { /* sol plat */ }
    controles.y = y; controles.vy = 0; controles.enLAir = false;
    let eau = false; try { eau = Boolean(col?.dansLEau?.(p.x, p.z)); } catch { /* sans eau */ }
    controles.mode = eau ? "nage" : "marche";
  };
  const retour = () => { const m = e; if (m) poser(m.x0, m.z0); const av = m ? m.s.avant.bloque : controles.bloque; nettoyer(); controles.bloque = av; };

  const construire = (E, plan) => {
    const mats = { bouee: lumineux({ color: 0xff8a1f, intensite: 1.6 }), suivante: lumineux({ color: 0x4dff7a, intensite: 2 }), engin: matiere(moteur, { color: E.couleur, roughness: 0.45 }), ecume: lumineux({ color: 0xffffff, intensite: 0.5 }), mat: matiere(moteur, { color: 0x8a8f98, roughness: 0.7 }) };
    const g = new Group(); g.name = "eau-sport";
    const bs = plan.bouees.map((b) => {
      const o = new Group(); const corps = new Mesh(new SphereGeometry(0.7, 12, 10), mats.bouee); const anneau = new Mesh(new TorusGeometry(R.rayonBouee, 0.12, 6, 28), mats.suivante); anneau.rotation.x = Math.PI / 2;
      const mat = new Mesh(new CylinderGeometry(0.06, 0.06, 3, 6), mats.mat); mat.position.y = 1.6; corps.userData.sansOmbre = true; anneau.userData.sansOmbre = true;
      o.add(corps, anneau, mat); o.position.set(b.x, NIVEAU_EAU, b.z); g.add(o); return { o, anneau };
    });
    const engin = new Group(); const coque = new Mesh(new BoxGeometry(0.9, 0.3, E.long), mats.engin); coque.position.y = 0.15; engin.add(coque);
    const gouttes = []; for (let i = 0; i < 8; i++) { const m = new Mesh(new SphereGeometry(0.12, 6, 5), mats.ecume); m.userData.sansOmbre = true; m.visible = false; g.add(m); gouttes.push({ m, vie: 0, vx: 0, vy: 0, vz: 0 }); }
    g.add(engin); moteur.scene.add(g); return { g, mats, bs, engin, gouttes };
  };

  const fabrique = (s, ac) => {
    if (e) nettoyer();
    const E = ENGINS[enginDe(ac?.id)]; const { x, z } = controles.pos; const plan = parcours(x, z);
    if (!plan) throw new Error("pas de plan d'eau a portee");          // rend la main a la jauge
    let l = 0; let p = plan.dep; for (const b of plan.bouees) { l += Math.hypot(b.x - p.x, b.z - p.z); p = b; }
    const cap0 = Math.atan2(plan.bouees[0].x - plan.dep.x, plan.bouees[0].z - plan.dep.z);
    s.surFin = () => {}; s.surAbandon = retour;
    e = { s, E, plan, x0: x, z0: z, px: plan.dep.x, pz: plan.dep.z, cap: cap0, v: 0, suivante: 0, t0: null, tPrec: 0, tFin: 0, phase: "course", score: 0, par: tempsDeReference(l, E), dernier: 0, ...construire(E, plan) };
    controles.bloque = true; controles.mode = "nage"; controles.enLAir = false; controles.rot = cap0; montrer(true);
    s.afficher(`${E.nom} · bouée 1/${plan.bouees.length}`);
  };
  enMonde.enregistrer("eau", fabrique);

  const direction = () => { const t = controles.touches; const a = (t?.has?.("d") || t?.has?.("arrowright") ? 1 : 0) - (t?.has?.("q") || t?.has?.("a") || t?.has?.("arrowleft") ? 1 : 0); const b = (tenue.d ? 1 : 0) - (tenue.g ? 1 : 0); return Math.max(-1, Math.min(1, a + b + (Number(controles.joy?.x) || 0))); };
  const gaz = () => { const t = controles.touches; return Math.max(-1, Math.min(1, (t?.has?.("z") || t?.has?.("w") || t?.has?.("arrowup") ? 1 : 0) - (t?.has?.("s") || t?.has?.("arrowdown") ? 1 : 0) - (Number(controles.joy?.y) || 0))); };

  const eclabousser = (m, t) => { const g = m.gouttes.find((q) => q.vie <= 0); if (!g) return; g.vie = 0.5; g.vy = 2 + Math.random(); g.vx = (Math.random() - 0.5) * 2; g.vz = (Math.random() - 0.5) * 2; g.m.position.set(m.px - Math.sin(m.cap) * m.E.long * 0.5, NIVEAU_EAU + 0.1, m.pz - Math.cos(m.cap) * m.E.long * 0.5); g.m.visible = true; };
  const dessiner = (m, t, dt) => {
    const h = houle(m.px, m.pz, tempsEau.t ?? t); const y = NIVEAU_EAU + h + 0.05;
    m.engin.position.set(m.px, y, m.pz); m.engin.rotation.y = m.cap; m.engin.rotation.x = -Math.min(0.25, m.v / m.E.vmax * 0.25) + Math.sin(t * 2.1 + m.px * 0.3) * 0.05; m.engin.rotation.z = Math.sin(t * 1.7 + m.pz * 0.3) * 0.06;
    controles.y = y + 0.1; controles.vy = 0;
    for (const g of m.gouttes) { if (g.vie <= 0) continue; g.vie -= dt; g.vy -= 9 * dt; g.m.position.x += g.vx * dt; g.m.position.y += g.vy * dt; g.m.position.z += g.vz * dt; if (g.vie <= 0 || g.m.position.y < NIVEAU_EAU) { g.vie = 0; g.m.visible = false; } }
    m.bs.forEach((b, i) => { const hb = houle(b.o.position.x, b.o.position.z, tempsEau.t ?? t); b.o.position.y = NIVEAU_EAU + hb; b.o.visible = i >= m.suivante || i === m.suivante; b.anneau.visible = i === m.suivante; });
  };

  // chaque image : t = temps du jeu (secondes) ; commande : { dir, av } (le banc la donne ; sinon clavier / tactile)
  const maj = (t, commande = null) => {
    if (!e) return; if (e.t0 == null) { e.t0 = t; e.tPrec = t; }
    const dt = Math.min(0.1, Math.max(0, t - e.tPrec)); e.tPrec = t; const m = e; const E = m.E;
    controles.bloque = true;
    if (m.phase === "course") {
      if (t - m.t0 > R.limite) { m.phase = "fin"; m.tFin = t; m.score = 0; m.s.afficher(`Temps écoulé · ${m.suivante}/${m.plan.bouees.length} bouées · score 0/3`); m.v = 0; return; }
      const c = commande || { dir: direction(), av: gaz() };
      m.cap += (Number(c.dir) || 0) * E.virage * Math.min(1, 0.3 + m.v / E.vmax) * dt;
      const cible = (Number(c.av) || 0) >= 0 ? E.vmax * (0.35 + 0.65 * Math.max(0, Number(c.av) || 0)) : 0;          // sans rien faire : allure de croisiere
      m.v += Math.sign(cible - m.v) * Math.min(Math.abs(cible - m.v), E.accel * dt); m.v = Math.min(m.v, E.vmax);
      const nx = m.px + Math.sin(m.cap) * m.v * dt; const nz = m.pz + Math.cos(m.cap) * m.v * dt;
      if (eauOk(nx, nz)) { m.px = nx; m.pz = nz; } else if (eauOk(nx, m.pz)) { m.px = nx; m.v *= 0.8; } else if (eauOk(m.px, nz)) { m.pz = nz; m.v *= 0.8; } else { m.v *= 0.3; eclabousser(m, t); }          // la berge arrete l'engin
      controles.pos.x = m.px; controles.pos.z = m.pz; controles.rot = m.cap;
      if (m.v > E.vmax * 0.4 && Math.floor(t * 10) !== m.dernier) { m.dernier = Math.floor(t * 10); eclabousser(m, t); }
      const b = m.plan.bouees[m.suivante];
      if (Math.hypot(m.px - b.x, m.pz - b.z) <= R.rayonBouee) {
        m.suivante++; const n = m.plan.bouees.length; m.s.marquer(true, `${E.nom} · bouée ${Math.min(m.suivante + 1, n)}/${n} · ${(t - m.t0).toFixed(1)} s`);
        if (m.suivante >= n) { m.phase = "fin"; m.tFin = t; m.score = scoreCourse(n, n, t - m.t0, m.par, R); m.v = 0; m.s.afficher(`Arrivée en ${(t - m.t0).toFixed(1)} s · score ${m.score}/3`); }
      } else m.s.afficher(`${E.nom} · bouée ${m.suivante + 1}/${m.plan.bouees.length} · ${Math.max(0, Math.round(Math.hypot(m.px - b.x, m.pz - b.z)))} m · ${(t - m.t0).toFixed(1)} s`);
      dessiner(m, t, dt); return;
    }
    dessiner(m, t, dt);          // pause : l'engin ralentit sur place, puis tout disparait
    if (t - m.tFin >= R.pause) { const sc = m.score; const av = m.s.avant.bloque; poser(m.x0, m.z0); nettoyer(); controles.bloque = av; m.s.finir(sc); }
  };
  return { maj, actif: () => Boolean(e), phase: () => e?.phase ?? null, bouees: () => e?.plan.bouees ?? [], suivante: () => e?.suivante ?? 0, position: () => (e ? { x: e.px, z: e.pz } : null), reference: () => e?.par ?? 0, vitesse: () => e?.v ?? 0 };
}
