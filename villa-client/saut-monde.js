// SAUT joue DANS le monde 3D (plan B5) : on monte au point de saut (plongeoir, falaise, tremplin ou parachute selon le repere), on saute, puis on
// DIRIGE la chute ou la voile (gauche / droite, tactile aussi) jusqu'a une cible lumineuse posee au sol ou dans l'eau. Score 0 a 3 selon la distance au
// centre a l'atterrissage, envoye par activites-monde.js (finir), UNE seule fois ; le serveur decide seul des gains (monde-activite).
// Cote serveur : le saut ne deplace le joueur que dans le plan horizontal, a moins de `glisse` m/s (< DEPLACEMENT.pied = 18) ; la hauteur n'est pas
// envoyee : deplacementPermis n'est donc jamais depasse (pas de teleportation). Echap rend le joueur pose au sol, au point de depart (jamais en l'air).
import { Group, Mesh, CylinderGeometry, RingGeometry, BoxGeometry } from "three";
import { matiere, lumineux } from "./graphisme.js";

// Les variantes : hauteur du saut (m), vitesse de descente (m/s), vitesse horizontale (m/s), rayon de la cible (m)
export const VARIANTES = {
  plongeoir: { nom: "Plongeoir", haut: 9, chute: 9, glisse: 2.2, rayon: 3.2, eau: true, pente: 0.9 },
  falaise: { nom: "Falaise", haut: 34, chute: 16, glisse: 6, rayon: 5, eau: true, pente: 0.9 },
  tremplin: { nom: "Tremplin", haut: 16, chute: 10, glisse: 9, rayon: 5.5, eau: false, pente: 0.9 },
  parachute: { nom: "Parachute", haut: 90, chute: 4.5, glisse: 9, rayon: 7, eau: false, pente: 0.9 },
};
export const REGLAGES = { montee: 2.2, virage: 0.7, accel: 0.3, pause: 1.6, limite: 90, vmaxH: 14, seuils: [1, 0.67, 0.34] };
export const varianteDe = (id) => { const s = String(id || ""); return /falaise|cascade|elastique/.test(s) ? "falaise" : /plong|plongeoir|saut/.test(s) ? "plongeoir" : /tremplin|escalade|telepherique/.test(s) ? "tremplin" : "parachute"; };
// score selon la distance au centre : dans le tiers central 3, dans les deux tiers 2, dans la cible 1, dehors 0
export function scoreDistance(d, rayon, R = REGLAGES) {
  if (!(d >= 0) || !(rayon > 0)) return 0;
  return d <= rayon * R.seuils[2] ? 3 : d <= rayon * R.seuils[1] ? 2 : d <= rayon * R.seuils[0] ? 1 : 0;
}
// la cible : devant le saut, a la distance qu'on atteint en vol droit, avec un decalage de cote fixe par le lieu (a corriger en virant)
export function placerCible(x, z, cap, V) {
  const t = V.haut / V.chute; const d = V.glisse * t; const lat = Math.sin(x * 0.37 + z * 0.91) * Math.min(14, d * 0.35);
  const sx = Math.sin(cap); const sz = Math.cos(cap);
  return { x: x + sx * d + sz * lat, z: z + sz * d - sx * lat, d };
}

// moteur : { scene, qualite } ; controles : { pos, rot, y, vy, enLAir, bloque, touches, joy, monde.collisions } ; col : { hauteur, dansLEau, degager } (defaut : celles des controles)
export function brancherSaut({ enMonde, moteur, controles, col = controles?.monde?.collisions, doc = globalThis.document, reglages = {} }) {
  const R = { ...REGLAGES, ...reglages };
  let e = null;
  const tenue = { g: false, d: false };          // les deux boutons tactiles

  const boutons = doc ? (() => {
    const mk = (txt, cle) => { const b = doc.createElement("button"); b.className = `monde-saut-bouton monde-saut-${cle}`; b.textContent = txt; b.hidden = true;
      const mettre = (v) => () => { tenue[cle] = v; }; b.addEventListener?.("pointerdown", mettre(true)); b.addEventListener?.("pointerup", mettre(false)); b.addEventListener?.("pointerleave", mettre(false)); b.addEventListener?.("pointercancel", mettre(false)); doc.body.append(b); return b; };
    return [mk("◀", "g"), mk("▶", "d")];
  })() : null;
  const montrer = (v) => boutons?.forEach((b) => { b.hidden = !v; });

  const nettoyer = () => {
    montrer(false); tenue.g = tenue.d = false;
    if (!e) return; const m = e; e = null;
    const g = m.g; g.parent?.remove(g); g.traverse?.((c) => { c.geometry?.dispose?.(); });
    for (const k of Object.values(m.mats)) k.dispose?.();
  };
  // pose le joueur au sol (jamais en l'air ni dans le vide) : au point voulu, degage de l'eau et des obstacles ; physique remise a zero
  const poser = (x, z, eau = false) => {
    let p = { x, z }; try { if (!eau) p = col?.degager?.(x, z) || p; } catch { /* sans collisions : le point tel quel */ }
    controles.pos.x = p.x; controles.pos.z = p.z;
    let y = 0; try { y = col?.hauteur?.(p.x, p.z) ?? 0; } catch { /* sol plat */ }
    controles.y = y; controles.vy = 0; controles.enLAir = false;
  };
  const retour = () => {
    const m = e; if (m) { poser(m.x0, m.z0); let eau = false; try { eau = Boolean(col?.dansLEau?.(controles.pos.x, controles.pos.z)); } catch { /* sans eau */ } if (!eau && controles.mode === "nage") controles.mode = "marche"; }
    nettoyer(); controles.bloque = m ? m.s.avant.bloque : controles.bloque;
  };

  const construire = (V, cible, sol0) => {
    const mats = { cible: lumineux({ color: 0xffd23d, intensite: 1.5 }), anneau: lumineux({ color: 0xff4d4d, intensite: 1.1 }), pied: matiere(moteur, { color: 0x8a8f98, roughness: 0.7 }) };
    const g = new Group(); g.name = "saut";
    const sol = (() => { try { return col?.hauteur?.(cible.x, cible.z) ?? 0; } catch { return 0; } })();
    const c = new Group(); c.position.set(cible.x, sol + 0.06, cible.z);
    const centre = new Mesh(new RingGeometry(0.01, V.rayon * REGLAGES.seuils[2], 28), mats.cible); centre.rotation.x = -Math.PI / 2; centre.userData.sansOmbre = true;
    const bord = new Mesh(new RingGeometry(V.rayon * 0.9, V.rayon, 32), mats.anneau); bord.rotation.x = -Math.PI / 2; bord.position.y = 0.01; bord.userData.sansOmbre = true;
    const mat = new Mesh(new CylinderGeometry(0.1, 0.1, 6, 6), mats.pied); mat.position.y = 3;          // un mat : on voit la cible de haut
    const fan = new Mesh(new BoxGeometry(1.4, 0.8, 0.05), mats.anneau); fan.position.set(0.7, 5.6, 0);
    c.add(centre, bord, mat, fan); g.add(c);
    moteur.scene.add(g); return { g, mats };
  };

  const fabrique = (s, ac) => {
    if (e) nettoyer();
    const V = VARIANTES[varianteDe(ac?.id)]; const { x, z } = controles.pos; const cap = controles.rot || 0;
    const cible = placerCible(x, z, cap, V);
    // plongeoir : la cible doit etre dans l'eau (C2) ; sinon (ou sans eau pour la falaise) le genre rend la main a la jauge
    let eauCible = false; try { eauCible = Boolean(col?.dansLEau?.(cible.x, cible.z)); } catch { /* sans eau */ }
    if (V === VARIANTES.plongeoir && !eauCible) throw new Error("pas d'eau devant le plongeoir");
    s.surFin = () => {};          // (le nettoyage se fait a la fin de l'ecran de resultat, voir maj)
    s.surAbandon = retour;
    const sol0 = (() => { try { return col?.hauteur?.(x, z) ?? 0; } catch { return 0; } })();
    e = { s, V, cible, x0: x, z0: z, sol0, px: x, pz: z, cap, vh: V.glisse, h: 0, phase: "monte", t0: null, tPhase: 0, score: 0, tFin: 0, eau: false, ...construire(V, cible, sol0) };
    controles.bloque = true; montrer(true);
    s.afficher(`${V.nom} · on monte au point de saut…`);
  };
  enMonde.enregistrer("saut", fabrique);

  // entree : -1 (gauche) a 1 (droite) ; clavier, joystick tactile ou boutons
  const direction = () => {
    const t = controles.touches; const a = (t?.has?.("d") || t?.has?.("arrowright") ? 1 : 0) - (t?.has?.("q") || t?.has?.("a") || t?.has?.("arrowleft") ? 1 : 0);
    const b = (tenue.d ? 1 : 0) - (tenue.g ? 1 : 0); return Math.max(-1, Math.min(1, a + b + (Number(controles.joy?.x) || 0)));
  };
  const avance = () => { const t = controles.touches; return (t?.has?.("z") || t?.has?.("w") || t?.has?.("arrowup") ? 1 : 0) - (t?.has?.("s") || t?.has?.("arrowdown") ? 1 : 0) + -(Number(controles.joy?.y) || 0); };

  const lacher = () => { montrer(false); };
  // chaque image : t = temps du jeu (secondes), dt facultatif ; commande : { dir, av } (le banc la donne ; sinon le clavier / le tactile)
  const maj = (t, commande = null) => {
    if (!e) return; if (e.t0 == null) { e.t0 = t; e.tPhase = t; e.tPrec = t; }
    const dt = Math.min(0.1, Math.max(0, t - e.tPrec)); e.tPrec = t; const V = e.V; const sol = e.sol0;
    if (t - e.t0 > R.limite) { e.s.abandonner(); return; }          // trop long : rien n'est envoye
    controles.bloque = true;
    if (e.phase === "monte") {          // on monte au point de saut : la hauteur seule change
      e.h = Math.min(V.haut, e.h + (V.haut / R.montee) * dt); controles.pos.x = e.x0; controles.pos.z = e.z0; controles.y = sol + e.h; controles.vy = 0; controles.enLAir = true;
      e.s.afficher(`${V.nom} · montée ${Math.round(e.h)}/${V.haut} m`);
      if (e.h >= V.haut) { e.phase = "vol"; e.tPhase = t; }
      return;
    }
    if (e.phase === "vol") {
      const c = commande || { dir: direction(), av: avance() };
      e.cap += (Number(c.dir) || 0) * R.virage * dt;
      e.vh = Math.max(V.glisse * 0.6, Math.min(Math.min(R.vmaxH, V.glisse * 1.4), e.vh + (Number(c.av) || 0) * R.accel * V.glisse * dt));
      const nx = e.px + Math.sin(e.cap) * e.vh * dt; const nz = e.pz + Math.cos(e.cap) * e.vh * dt;
      e.px = nx; e.pz = nz; e.h = Math.max(0, e.h - V.chute * dt);
      let sl = sol; try { sl = col?.hauteur?.(nx, nz) ?? sol; } catch { /* sol plat */ }
      controles.pos.x = nx; controles.pos.z = nz; controles.rot = e.cap; controles.y = Math.max(sl, sol + e.h); controles.vy = 0; controles.enLAir = true;
      const d = Math.hypot(nx - e.cible.x, nz - e.cible.z);
      e.s.afficher(`↓ ${Math.round(e.h)} m · cible à ${Math.round(d)} m · ◀ ▶ pour viser`);
      if (e.h <= 0) {
        e.phase = "fin"; e.tFin = t; e.dist = d; e.score = scoreDistance(d, V.rayon, R);
        try { e.eau = Boolean(col?.dansLEau?.(nx, nz)); } catch { e.eau = false; }
        poser(nx, nz, e.eau);          // pose au sol (ou sur l'eau : le jeu nage, C2)
        if (e.eau) controles.mode = "nage";
        lacher();
        e.s.afficher(`${e.eau ? "Plouf ! " : ""}À ${d.toFixed(1)} m du centre · score ${e.score}/3`);
      }
      return;
    }
    if (t - e.tFin >= R.pause) { const m = e; const sc = m.score; nettoyer(); controles.bloque = m.s.avant.bloque; m.s.finir(sc); }
  };
  return { maj, actif: () => Boolean(e), phase: () => e?.phase ?? null, cible: () => e?.cible ?? null, rayon: () => e?.V.rayon ?? 0, hauteur: () => e?.h ?? 0, distance: () => (e?.dist ?? null), position: () => (e ? { x: e.px, z: e.pz } : null) };
}
