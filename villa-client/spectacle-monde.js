// SPECTACLE ET JEUX joues DANS le monde 3D (plan B8) : le joueur entre dans le lieu et s'ASSOIT (une place libre et atteignable a pied, orientee vers la scene
// ou la table) ; la scene se joue devant lui. Deux jeux, simples et lisibles, sans argent ni hasard : le RYTHME (salle, scene, stade, patinoire, bains :
// on applaudit quand l'anneau lumineux se ferme, 6 temps) et la MEMOIRE DE TABLE (casino, marche : le croupier allume 4 pions dans un ordre, on le
// rejoue, 3 manches de plus en plus longues). Acteurs, musiciens, croupier et public sont des DECORS animes (les avatars deja presents dans le jeu, via
// `figure`) : jamais un bot ni un joueur factice, aucun dialogue. Score 0 a 3 envoye par activites-monde.js (finir), UNE seule fois ; le serveur reste juge
// (place, delai, plafond du jour : monde-activite). Echap abandonne : rien n'est envoye et le joueur est remis DEBOUT devant la porte (degager).
import { Group, Mesh, BoxGeometry, CylinderGeometry, RingGeometry, ConeGeometry, SphereGeometry } from "three";
import { matiere, lumineux } from "./graphisme.js";
import { marchable } from "./balade-monde.js";

export const REGLAGES = { siege: 2.6, entree: 1.2, lead: 1.5, intervalle: 1.4, fenetre: 0.3, temps: 6, applaudir: 2.4, montre: 0.8, pause: 0.35, reponse: 12, manches: 3, longueurs: [2, 3, 4], fin: 2, limite: 160, public: 6, marge: 0.5, pente: 0.9 };
// les lieux « spectacle » de mini-activites.js : deux jeux, la decoration change selon le lieu
export const VARIANTES = {
  casino: { nom: "Table de jeu", mode: "memoire", acteurs: 1, couleur: 0xd9a21b, fond: 0x14532d },
  "marche-or": { nom: "Table du marché", mode: "memoire", acteurs: 1, couleur: 0xd9a21b, fond: 0x7a3e12 },
  studios: { nom: "Plateau de tournage", mode: "rythme", acteurs: 3, couleur: 0x4db8ff, fond: 0x1f2a44 },
  karaoke: { nom: "Scène karaoké", mode: "rythme", acteurs: 2, couleur: 0xff4dc4, fond: 0x2a1040 },
  stade: { nom: "Tribune du stade", mode: "rythme", acteurs: 4, couleur: 0x35e07a, fond: 0x14532d },
  foot: { nom: "Tribune du match", mode: "rythme", acteurs: 4, couleur: 0x35e07a, fond: 0x14532d },
  patinoire: { nom: "Gradins de la patinoire", mode: "rythme", acteurs: 2, couleur: 0x9fe3ff, fond: 0x1e3a5f },
  sauna: { nom: "Banc du sauna", mode: "rythme", acteurs: 1, couleur: 0xffa626, fond: 0x6b4a2b },
  onsen: { nom: "Bord du bain", mode: "rythme", acteurs: 1, couleur: 0xffa626, fond: 0x3b4a5a },
};
export const varianteDe = (id) => { const s = String(id ?? ""); return Object.hasOwn(VARIANTES, s) ? VARIANTES[s] : VARIANTES.studios; };
export const COULEURS_PIONS = [0xff4d4d, 0x35e07a, 0x4db8ff, 0xffd23d];

// score du rythme : applaudissements justes sur le total (6 temps : 5 ou 6 -> 3, 4 -> 2, 2 ou 3 -> 1, sinon 0)
export function scoreRythme(justes, total = REGLAGES.temps) {
  if (!(total > 0) || !(justes >= 0)) return 0; const f = justes / total; return f >= 0.8 ? 3 : f >= 0.6 ? 2 : f >= 0.3 ? 1 : 0;
}
// la suite des pions d'une manche (graine fixe par lieu : le meme lieu rejoue la meme suite ; sans Math.random, le banc la connait)
export function sequence(id, manche, R = REGLAGES) {
  let g = 7; for (const c of String(id ?? "")) g = (g * 31 + c.charCodeAt(0)) % 9973; g += manche * 131;
  const n = R.longueurs[Math.max(0, Math.min(R.longueurs.length - 1, manche))]; const s = [];
  for (let i = 0; i < n; i++) { const r = Math.sin(g * (i + 1) * 12.9898) * 43758.5453; s.push(Math.floor((r - Math.floor(r)) * 4) % 4); }
  return s;
}
// la place : devant la porte (x, z), a `siege` m dans une direction libre ; la scene (ou la table) plus loin dans la meme direction ; tout est sur sol libre,
// hors de l'eau, a pied et sans fort denivele. T : { libre(x, z, r), hauteur(x, z), dansLEau(x, z) }. Renvoie null si le lieu n'a pas de place (la jauge reste).
const DECALS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.4, -2.4, Math.PI];
export function placer(x, z, cap, mode, T, R = REGLAGES) {
  const nb = (a, d) => ({ x: x + Math.sin(a) * d, z: z + Math.cos(a) * d });
  const bon = (px, pz, r = R.marge) => { try { return Boolean(T.libre(px, pz, r)) && !T.dansLEau(px, pz) && Number.isFinite(T.hauteur(px, pz)); } catch { return false; } };
  for (const [dist, siege] of mode === "memoire" ? [[1.7, R.siege], [1.7, 3.6]] : [[7.5, R.siege], [5.5, R.siege], [4, R.siege], [4, 3.8], [3, 5]]) for (const dec of DECALS) {          // (une scene plus proche quand le terrain est etroit)
    const a = cap + dec; const u = { x: Math.sin(a), z: Math.cos(a) }; const p = { x: -u.z, z: u.x };
    const S = nb(a, siege); const C = { x: S.x + u.x * dist, z: S.z + u.z * dist };
    const croupier = mode === "memoire" ? { x: C.x + u.x * 1.5, z: C.z + u.z * 1.5 } : null;
    if (!bon(S.x, S.z, 0.6) || !marchable({ x, z }, S, T, { ...REGLAGES_BALADE, marge: 0.5 })) continue;
    const pts = [C, { x: C.x + p.x * 2.5, z: C.z + p.z * 2.5 }, { x: C.x - p.x * 2.5, z: C.z - p.z * 2.5 }, { x: (S.x + C.x) / 2, z: (S.z + C.z) / 2 }];
    if (croupier) pts.push(croupier);
    if (!pts.every((q) => bon(q.x, q.z))) continue;
    let hs = 0; let hc = 0; try { hs = T.hauteur(S.x, S.z); hc = T.hauteur(C.x, C.z); } catch { continue; }
    if (Math.abs(hs - hc) > 1.2) continue;
    const gens = []; for (const [k, l] of [[-1, 0], [1, 0], [-1, 1], [1, 1], [-1, 2], [1, 2]]) {          // le public : de part et d'autre et derriere la place, sur sol libre seulement
      const q = { x: S.x + p.x * 1.7 * k + u.x * -1.8 * l, z: S.z + p.z * 1.7 * k + u.z * -1.8 * l }; if (gens.length < R.public && bon(q.x, q.z, 0.4) && Math.hypot(q.x - x, q.z - z) > 1.2) gens.push(q);
    }
    return { cap: a, u, p, siege: { x: S.x, z: S.z, y: hs }, scene: { x: C.x, z: C.z, y: hc }, croupier, public: gens, dist };
  }
  return null;
}
const REGLAGES_BALADE = { pasEchant: 1.5, pente: 0.8, marge: 0.5 };

// moteur : { scene, qualite } ; controles : { pos, rot, y, vy, enLAir, bloque } ; terrain : { libre, hauteur, dansLEau, degager } ;
// figure(i, role) -> { groupe, animer?(dt, t, v) } : un avatar deja present dans le jeu (decor) ; sans elle, une silhouette simple
export function brancherSpectacle({ enMonde, moteur, controles, terrain, figure = null, doc = globalThis.document, fenetre = globalThis, reglages = {} }) {
  const R = { ...REGLAGES, ...reglages };
  let e = null; const file = [];          // file : ce que le joueur a fait depuis la derniere image ({ appui } ou { choix })
  const tenue = { clavier: null, pointeur: null };

  const boutons = doc?.body ? (() => {
    const bs = [0, 1, 2, 3].map((i) => { const b = doc.createElement("button"); b.className = `monde-spectacle-pion monde-spectacle-p${i}`; b.textContent = String(i + 1); b.hidden = true;
      b.addEventListener?.("pointerdown", (ev) => { ev?.stopPropagation?.(); if (e?.mode === "memoire") file.push({ choix: i }); }); doc.body.append(b); return b; });
    return bs;
  })() : null;
  const montrer = (v) => boutons?.forEach((b) => { b.hidden = !v; });

  const figureSimple = (i) => {
    const g = new Group(); const mat = matiere(moteur, { color: [0x8b5a3c, 0x5b6ee1, 0xc0392b, 0x2e8b57, 0xd4a017][i % 5], roughness: 0.8 });
    const corps = new Mesh(new CylinderGeometry(0.26, 0.3, 1.2, 8), mat); corps.position.y = 0.8; const tete = new Mesh(new SphereGeometry(0.2, 10, 8), mat); tete.position.y = 1.62;
    g.add(corps, tete); return { groupe: g, propre: [corps, tete], mat };
  };

  const nettoyer = () => {
    montrer(false);
    for (const [t, f] of [tenue.clavier && ["keydown", tenue.clavier], tenue.pointeur && ["pointerdown", tenue.pointeur]].filter(Boolean)) fenetre?.removeEventListener?.(t, f);
    tenue.clavier = tenue.pointeur = null; file.length = 0;
    if (!e) return; const m = e; e = null;
    m.g.parent?.remove(m.g); for (const c of m.propres) c.geometry?.dispose?.(); for (const k of m.mats) k.dispose?.();
  };
  // remet le joueur DEBOUT devant la porte (point libre, hors de l'eau, jamais dans un meuble ni un mur) ; physique remise a zero
  const lever = (m) => {
    let p = { x: m.x0, z: m.z0 }; try { p = terrain?.degager?.(m.x0, m.z0) || p; } catch { /* sans collisions : la porte telle quelle */ }
    controles.pos.x = p.x; controles.pos.z = p.z; let y = 0; try { y = terrain?.hauteur?.(p.x, p.z) ?? 0; } catch { /* sol plat */ }
    controles.y = y; controles.vy = 0; controles.enLAir = false; controles.rot = m.rot0;
  };
  const retour = () => { const m = e; if (m) { const av = m.s.avant.bloque; nettoyer(); lever(m); controles.bloque = av; } };

  const construire = (V, L, id) => {
    const mats = []; const propres = []; const mat = (o) => { const k = matiere(moteur, o); mats.push(k); return k; }; const lum = (o) => { const k = lumineux(o); mats.push(k); return k; };
    const mesh = (geo, m, x, y, z) => { const o = new Mesh(geo, m); o.position.set(x, y, z); propres.push(o); return o; };
    const g = new Group(); g.name = "spectacle"; const figs = [];
    const poser = (i, role, q, y, face) => { const f = (figure ? (() => { try { return figure(i, role); } catch { return null; } })() : null) || figureSimple(i); f.groupe.position.set(q.x, y, q.z); f.groupe.rotation.y = face; f.groupe.userData.sansOmbre = false; g.add(f.groupe); if (f.propre) propres.push(...f.propre); if (f.mat) mats.push(f.mat); figs.push({ f, role, i, base: face }); return f; };
    const face = L.cap + Math.PI;          // le decor regarde le joueur ; le public regarde la scene
    // la chaise : sous le joueur, juste ce qu'il faut pour qu'on la voie
    const bois = mat({ color: 0x6b4a2b, roughness: 0.85 });
    const chaise = new Group(); chaise.position.set(L.siege.x, L.siege.y, L.siege.z); chaise.rotation.y = L.cap;
    chaise.add(mesh(new BoxGeometry(0.55, 0.08, 0.55), bois, 0, 0.45, 0), mesh(new BoxGeometry(0.55, 0.6, 0.07), bois, 0, 0.78, -0.26)); chaise.children.forEach((c) => { c.userData.sansOmbre = true; }); g.add(chaise);
    const projecteurs = []; const pions = []; let anneau = null; let anneauMat = null;
    if (V.mode === "rythme") {
      const estrade = new Group(); estrade.position.set(L.scene.x, L.scene.y, L.scene.z); estrade.rotation.y = L.cap;
      estrade.add(mesh(new BoxGeometry(6.5, 0.4, 3.4), mat({ color: V.fond, roughness: 0.7 }), 0, 0.2, 0));
      const fond = mesh(new BoxGeometry(6.5, 3, 0.15), lum({ color: V.couleur, intensite: 0.9 }), 0, 1.9, 1.7); fond.userData.sansOmbre = true; estrade.add(fond);
      for (const k of [-2.4, 0, 2.4]) { const cone = mesh(new ConeGeometry(0.5, 1.1, 10), lum({ color: V.couleur, intensite: 1.6 }), k, 3.4, 1.2); cone.rotation.x = Math.PI; cone.userData.sansOmbre = true; estrade.add(cone); projecteurs.push(cone); }
      anneauMat = lum({ color: 0xffe14d, intensite: 1.8 }); anneau = mesh(new RingGeometry(0.9, 1.05, 40), anneauMat, 0, 0.42, -0.6); anneau.rotation.x = -Math.PI / 2; anneau.userData.sansOmbre = true; estrade.add(anneau);
      const centre = mesh(new RingGeometry(0.01, 0.9, 32), lum({ color: 0x35e07a, intensite: 0.9 }), 0, 0.415, -0.6); centre.rotation.x = -Math.PI / 2; centre.userData.sansOmbre = true; estrade.add(centre);
      g.add(estrade);
      for (let i = 0; i < V.acteurs; i++) { const dx = (i - (V.acteurs - 1) / 2) * 1.5; poser(i, "acteur", { x: L.scene.x + L.p.x * dx + L.u.x * 0.4, z: L.scene.z + L.p.z * dx + L.u.z * 0.4 }, L.scene.y + 0.4, face); }
    } else {
      const table = new Group(); table.position.set(L.scene.x, L.scene.y, L.scene.z); table.rotation.y = L.cap;
      table.add(mesh(new BoxGeometry(3, 0.1, 1.5), mat({ color: V.fond, roughness: 0.9 }), 0, 0.85, 0), mesh(new CylinderGeometry(0.12, 0.12, 0.85, 8), bois, -1.2, 0.42, 0), mesh(new CylinderGeometry(0.12, 0.12, 0.85, 8), bois, 1.2, 0.42, 0));
      COULEURS_PIONS.forEach((c, i) => { const m0 = mat({ color: c, roughness: 0.6 }); const m1 = lum({ color: c, intensite: 2 }); const p = mesh(new CylinderGeometry(0.28, 0.32, 0.22, 16), m0, (i - 1.5) * 0.7, 0.99, -0.25); p.userData.sansOmbre = true; table.add(p); pions.push({ mesh: p, eteint: m0, allume: m1 }); });
      g.add(table);
      const tr = L.croupier; if (tr) poser(0, "croupier", tr, L.scene.y, face);
    }
    L.public.forEach((q, i) => poser(i + 2, "public", q, (() => { try { return terrain?.hauteur?.(q.x, q.z) ?? L.siege.y; } catch { return L.siege.y; } })(), Math.atan2(L.scene.x - q.x, L.scene.z - q.z)));
    moteur.scene.add(g); return { g, mats, propres, figs, projecteurs, pions, anneau, anneauMat };
  };

  const fabrique = (s, ac) => {
    if (e) nettoyer();
    const V = varianteDe(ac?.id); const x0 = controles.pos.x; const z0 = controles.pos.z; const rot0 = controles.rot || 0;
    const L = terrain ? placer(x0, z0, rot0, V.mode, terrain, R) : null;
    if (!L) throw new Error("pas de place assise dans ce lieu");          // le repere retombe sur la jauge, rien n'est bloque
    s.surFin = retour; s.surAbandon = retour;          // fin ou abandon : le joueur se leve devant la porte
    const dec = construire(V, L, ac?.id);
    e = { s, V, L, mode: V.mode, id: String(ac?.id ?? ""), x0, z0, rot0, ...dec, phase: "entree", t0: null, tPhase: 0, tPrec: 0, justes: 0, battements: [], manche: 0, gagnees: 0, seq: [], vu: 0, saisie: [], curseur: 0, tFin: 0, score: 0 };
    controles.pos.x = L.siege.x; controles.pos.z = L.siege.z; controles.y = L.siege.y; controles.vy = 0; controles.enLAir = false; controles.rot = L.cap; controles.bloque = true;          // assis, face a la scene
    e.tenue = e.mode === "memoire";
    tenue.clavier = (ev) => {
      if (!e || ev?.target?.tagName === "INPUT" || ev?.target?.tagName === "TEXTAREA") return; const k = ev?.code || ev?.key;
      if (k === "Space" || k === "Enter" || k === " ") { file.push({ appui: true }); ev?.preventDefault?.(); }
      else if (/^(Digit|Numpad)[1-4]$/.test(k || "")) file.push({ choix: Number(k.slice(-1)) - 1 });
      else if (k === "ArrowLeft" || k === "KeyA" || k === "KeyQ") file.push({ curseur: -1 });
      else if (k === "ArrowRight" || k === "KeyD") file.push({ curseur: 1 });
    };
    tenue.pointeur = (ev) => { if (!e || e.mode !== "rythme") return; const c = String(ev?.target?.className ?? ""); if (/monde-/.test(c)) return; file.push({ appui: true }); };
    fenetre?.addEventListener?.("keydown", tenue.clavier); fenetre?.addEventListener?.("pointerdown", tenue.pointeur);
    montrer(e.mode === "memoire");
    s.afficher(`${V.nom} · installez-vous…`);
  };
  enMonde.enregistrer("spectacle", fabrique);

  const allumer = (p) => { e.pions.forEach((q, i) => { q.mesh.material = i === p ? q.allume : q.eteint; }); };
  const lancerManche = (t) => { e.phase = "montre"; e.tPhase = t; e.vu = 0; e.saisie = []; e.seq = sequence(e.id, e.manche, R); e.s.afficher(`🃏 Manche ${e.manche + 1}/${R.manches} · regardez le croupier`); };
  const finirJeu = (t) => { e.phase = "final"; e.tFin = t; e.score = e.mode === "rythme" ? scoreRythme(e.justes, R.temps) : e.gagnees; e.s.afficher(`👏 ${e.mode === "rythme" ? `${e.justes}/${R.temps} temps` : `${e.gagnees}/${R.manches} manches`} · score ${e.score}/3`); if (e.mode === "memoire") allumer(-1); };

  // chaque image : t = temps du jeu (secondes), commande facultative (le banc la donne ; sinon la file du clavier / du toucher)
  const maj = (t, commande = null) => {
    if (!e) return; if (e.t0 == null) { e.t0 = t; e.tPhase = t; e.tPrec = t; } const dt = Math.min(0.1, Math.max(0, t - e.tPrec)); e.tPrec = t;
    const actions = file.splice(0); if (commande) actions.push(commande);
    if (t - e.t0 > R.limite) { e.s.abandonner(); return; }          // trop long : rien n'est envoye
    for (const f of e.figs) { try { f.f.animer?.(dt, t, 0); } catch { /* decor casse : le jeu continue */ } f.f.groupe.rotation.y = f.base + (f.role === "public" ? 0 : Math.sin(t * 1.6 + f.i) * 0.12); }
    e.projecteurs.forEach((p, i) => { p.rotation.z = Math.sin(t * 1.3 + i * 2) * 0.35; });
    if (e.phase === "entree") { if (t - e.tPhase >= R.entree) { if (e.mode === "rythme") { e.phase = "jeu"; e.tPhase = t; e.battements = Array.from({ length: R.temps }, (_, i) => ({ t: t + R.lead + i * R.intervalle, fait: false })); e.s.afficher(`🎭 Temps 1/${R.temps} · applaudissez (Espace, clic) quand l'anneau se ferme`); } else lancerManche(t); } return; }
    if (e.phase === "final") { if (t - e.tFin >= R.applaudir) { const sc = e.score; e.s.finir(sc); } return; }
    if (e.mode === "rythme") {
      const b = e.battements; const suite = () => { const n = b.filter((q) => q.fait).length; e.s.afficher(`🎭 Temps ${Math.min(n + 1, R.temps)}/${R.temps} · ${e.justes} juste(s)`); };
      for (const a of actions) {
        if (!a.appui) continue; let proche = null; for (const q of b) if (!q.fait && (!proche || Math.abs(q.t - t) < Math.abs(proche.t - t))) proche = q;
        if (!proche) continue; proche.fait = true; const juste = Math.abs(proche.t - t) <= R.fenetre; if (juste) e.justes++; e.s.marquer(juste, ""); suite();          // trop tot ou trop tard : le temps est rate
      }
      for (const q of b) if (!q.fait && t > q.t + R.fenetre) { q.fait = true; e.s.marquer(false, ""); suite(); }
      const prochain = b.find((q) => !q.fait); const reste = prochain ? Math.max(0, prochain.t - t) : 0;
      if (e.anneau) { const k = prochain ? 1 + Math.min(2.2, reste * 1.6) : 1; e.anneau.scale.set(k, k, 1); e.anneauMat.visible = Boolean(prochain); }
      if (!b.some((q) => !q.fait)) finirJeu(t);
      return;
    }
    // memoire de table
    if (e.phase === "montre") {
      const pas = R.montre + R.pause; const k = Math.floor((t - e.tPhase - 0.4) / pas); const dedans = (t - e.tPhase - 0.4) - k * pas < R.montre;
      if (k >= e.seq.length) { allumer(-1); e.phase = "joue"; e.tPhase = t; e.s.afficher(`🃏 À vous : rejouez ${e.seq.length} pions (1 à 4, clic, ou ← → puis Espace)`); }
      else if (k >= 0 && dedans) allumer(e.seq[k]); else allumer(-1);
      return;
    }
    if (e.phase === "joue") {
      let fini = null;
      for (const a of actions) {
        if (fini) break; let c = null;
        if (a.curseur) e.curseur = (e.curseur + (a.curseur > 0 ? 1 : 3)) % 4; else if (a.appui) c = e.curseur; else if (Number.isInteger(a.choix) && a.choix >= 0 && a.choix < 4) c = a.choix;
        if (c == null) continue; allumer(c); e.saisie.push(c);
        const i = e.saisie.length - 1; if (e.seq[i] !== c) { fini = "perdu"; break; } if (e.saisie.length === e.seq.length) fini = "gagne";
      }
      if (!fini && t - e.tPhase > R.reponse) fini = "perdu";
      if (fini) { const gagne = fini === "gagne"; if (gagne) e.gagnees++; e.s.marquer(gagne, gagne ? `✅ Manche ${e.manche + 1} réussie · ${e.gagnees}/${R.manches}` : `❌ Manche ${e.manche + 1} ratée · ${e.gagnees}/${R.manches}`); e.phase = "resultat"; e.tPhase = t; }
      return;
    }
    if (e.phase === "resultat") { if (t - e.tPhase >= 1) { allumer(-1); e.manche++; if (e.manche >= R.manches) finirJeu(t); else lancerManche(t); } }
  };
  return { maj, actif: () => Boolean(e), phase: () => e?.phase ?? null, mode: () => e?.mode ?? null, siege: () => e?.L.siege ?? null, plan: () => e?.L ?? null, score: () => e?.score ?? 0,
    justes: () => e?.justes ?? 0, battements: () => e?.battements ?? [], sequence: () => e?.seq ?? [], manche: () => e?.manche ?? 0, figures: () => e?.figs.length ?? 0, reglages: R };
}
