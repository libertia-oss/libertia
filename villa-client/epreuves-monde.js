// Les epreuves et petits boulots joues DANS le monde, sans fenetre plein ecran (plan M3 a M5, B14 a B16). Chaque epreuve garde son
// serveur tel quel : le client affiche et envoie les memes messages qu'avant, le serveur decide des gains, des delais et des plafonds.
//  - M3 : la caisse du supermarche en 3D (caisse-debut / caisse-fin, articles et erreurs deja verifies par le serveur) ;
//  - M4 : l'amphi et la bibliotheque (plus bas) ; M5 : natation et velo (plus bas).
// Briques communes : une ligne discrete en haut (activites-monde.js, Echap pour abandonner), des bulles de choix (carrieres-monde.js).
import { BoxGeometry, CanvasTexture, Group, Mesh, PlaneGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from "three";
import { h } from "./interface.js";
import * as Vie from "../lib/jeux/vie.js";
import { creerActivitesMonde } from "./activites-monde.js";
import { AVATAR_DEFAUT, creerAvatar } from "./avatar.js";
import { bulle, tableauNoir } from "./carrieres-monde.js";
import { lumineux, matiere } from "./graphisme.js";

const f = Vie.francs;
const choisir = (liste) => liste[Math.floor(Math.random() * liste.length)];

// Une seule ligne d'activite du monde par navigateur (la meme pour toutes les epreuves ; Echap abandonne)
let monde = null;
export function sessionMonde(m, opts) {
  monde ||= creerActivitesMonde({ controles: m.controles, envoyer: null });
  return monde.demarrer({ bloquer: true, genre: "epreuve", ...opts });
}

// un dessin sur canvas -> texture
function toile(L, H, dessiner) {
  const c = document.createElement("canvas"); c.width = L; c.height = H;
  const ctx = c.getContext("2d");
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  const maj = (...a) => { dessiner(ctx, L, H, ...a); t.needsUpdate = true; };
  return { t, maj };
}
const emojiSprite = (emoji) => {
  const { t, maj } = toile(128, 128, (ctx, L, H) => { ctx.clearRect(0, 0, L, H); ctx.font = "96px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(emoji, L / 2, H / 2 + 6); });
  maj();
  const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(0.42, 0.42, 1);
  return s;
};

// ================================================================ la caisse du supermarche (M3)
// Un client pose ses articles sur le tapis ; pour chacun, on touche son PRIX parmi quatre (bulle posee en bas). Les tarifs sont affiches sur une
// pancarte du magasin (l'ancien « aide-memoire »), l'ecran de la caisse montre l'article et le total. 60 secondes (la duree vient du serveur).
const PRODUITS = [["🥖", 150], ["🍚", 900], ["🥛", 350], ["🍪", 250], ["🧼", 400], ["🥫", 600], ["🧃", 300], ["🍫", 500], ["🧴", 1200], ["🥚", 100], ["☕", 1500], ["🍝", 700]];

// avant le service : une petite bulle (pas une fenetre) qui explique et propose de prendre son service
export function caisseIntro(m) {
  const b = bulle(m, {
    couleur: "#1D4ED8", ancre: "bas", entete: "🛒 Petit boulot : caissier", texte: `60 secondes à la caisse : pour chaque article, touche son PRIX parmi les quatre. Jusqu’à ${f(Vie.GAINS.caissier.max)} par service, puis 3 minutes de pause. Ça fatigue et ça creuse.`,
    choix: [{ texte: "🧾 Prendre mon service" }, { texte: "Plus tard" }],
    surChoix: (i) => { b.retirer(); if (i === 0) m.reseau.envoyer({ t: "vie", action: "caisse-debut" }); },
  });
  b.focus();
  return b;
}

export function caisseMonde(m, msg) {
  const c = m.controles;
  let articles = 0; let erreurs = 0; let fini = false;
  const fin = performance.now() + (msg.duree || 60000);
  const envoyerFin = () => { if (fini) return; fini = true; m.reseau.envoyer({ t: "vie", action: "caisse-fin", articles, erreurs }); };
  const ses = sessionMonde(m, { nom: "Caisse", emoji: "🧾", surAbandon: () => { envoyerFin(); m.caisseBilan = { articles, erreurs }; nettoyer(); } });

  // ---- le decor : comptoir, tapis, ecran de caisse, pancarte des tarifs, client
  const cap = c.rot;                                         // le joueur regarde vers ce cap ; le comptoir est devant lui, le client de l'autre cote
  const ax = Math.sin(cap); const az = Math.cos(cap);        // vers l'avant
  const dx = Math.cos(cap); const dz = -Math.sin(cap);       // vers la droite
  const g = new Group(); g.name = "caisse-3d";
  g.position.set(c.pos.x + ax * 1.5, Math.max(0, c.y || 0), c.pos.z + az * 1.5);
  g.rotation.y = cap + Math.PI;                              // la face (+z du groupe) regarde le joueur
  const gris = matiere(m, { color: "#C9CED6", roughness: 0.6, metalness: 0.2 });
  const sombre = matiere(m, { color: "#2B2F36", roughness: 0.8, metalness: 0.1 });
  const comptoir = new Mesh(new BoxGeometry(3.0, 0.95, 0.9), gris); comptoir.position.set(0, 0.475, 0);
  const tapis = new Mesh(new BoxGeometry(1.8, 0.06, 0.62), sombre); tapis.position.set(0.45, 0.98, 0);
  const sac = new Mesh(new BoxGeometry(0.5, 0.05, 0.55), matiere(m, { color: "#F4F4F2", roughness: 0.9, metalness: 0 })); sac.position.set(-1.0, 0.975, 0);
  g.add(comptoir, tapis, sac);
  // l'ecran de la caisse (il brille tout seul : la nuit aussi)
  const ecran = toile(512, 320, (ctx, L, H, article, total, message) => {
    ctx.fillStyle = "#0B2F2A"; ctx.fillRect(0, 0, L, H);
    ctx.fillStyle = "#6EE7B7"; ctx.font = "700 34px system-ui, sans-serif"; ctx.textBaseline = "top";
    ctx.fillText("CAISSE 3", 24, 18);
    ctx.font = "120px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif"; ctx.textAlign = "center"; ctx.fillText(article || "", L / 2, 70);
    ctx.textAlign = "left"; ctx.font = "700 36px system-ui, sans-serif"; ctx.fillStyle = "#FDE68A";
    ctx.fillText(message || "Son prix ?", 24, 230);
    ctx.fillStyle = "#6EE7B7"; ctx.font = "600 26px system-ui, sans-serif"; ctx.fillText(total || "", 24, 280);
  });
  ecran.maj("", "", "");
  const plan = new Mesh(new PlaneGeometry(0.75, 0.47), lumineux({ map: ecran.t }));
  plan.position.set(-0.35, 1.38, 0.1); plan.rotation.x = -0.35;
  const pied = new Mesh(new BoxGeometry(0.1, 0.34, 0.1), sombre); pied.position.set(-0.35, 1.13, 0.05);
  g.add(plan, pied);
  // la pancarte des tarifs : l'aide-memoire, posee dans le magasin
  const tarifs = toile(512, 720, (ctx, L, H) => {
    ctx.fillStyle = "#FFF7E6"; ctx.fillRect(0, 0, L, H);
    ctx.fillStyle = "#B91C1C"; ctx.fillRect(0, 0, L, 80);
    ctx.fillStyle = "#fff"; ctx.font = "800 46px system-ui, sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.fillText("TARIFS", L / 2, 42);
    ctx.fillStyle = "#1F2937"; ctx.textAlign = "left"; ctx.font = "64px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif";
    PRODUITS.forEach(([e, p], i) => { const x = i % 2 ? 270 : 24; const y = 140 + Math.floor(i / 2) * 100; ctx.font = "56px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif"; ctx.fillText(e, x, y); ctx.font = "700 36px system-ui, sans-serif"; ctx.fillText(String(p), x + 80, y + 4); });
  });
  tarifs.maj();
  const pancarte = new Mesh(new PlaneGeometry(1.0, 1.4), matiere(m, { map: tarifs.t, roughness: 0.9, metalness: 0, emissive: "#FFFFFF", emissiveMap: tarifs.t, emissiveIntensity: 0.25 }));
  pancarte.position.set(1.95, 1.5, 0.05);
  const montant = new Mesh(new BoxGeometry(0.08, 2.2, 0.08), sombre); montant.position.set(1.95, 1.1, 0);
  g.add(pancarte, montant);
  m.scene.add(g);
  // le client, de l'autre cote du comptoir
  const client = creerAvatar({ ...AVATAR_DEFAUT, tenue: choisir(["tshirt", "polo", "boubou", "robe"]), couleurTenue: choisir(["#F59E0B", "#10B981", "#6366F1", "#F4F4F2"]), cheveux: choisir(["court", "degrade"]) }, { nom: "Client", couleur: "#38BDF8" });
  client.groupe.position.set(c.pos.x + ax * 3.1, Math.max(0, c.y || 0), c.pos.z + az * 3.1);
  client.groupe.rotation.y = cap + Math.PI;
  m.scene.add(client.groupe);

  // ---- l'article du tapis : il glisse vers la caisse ; une fois passe, il saute dans le sac
  let article = null;                                         // { sprite, t }
  const lancerArticle = (emoji) => {
    article?.sprite.removeFromParent(); article?.sprite.material.map.dispose(); article?.sprite.material.dispose();
    const sprite = emojiSprite(emoji);
    g.add(sprite);
    article = { sprite, t: 0, passe: false };
  };
  let anim = 0; let dernier = performance.now();
  const boucle = (t) => {
    if (fini && !article) return;
    const dt = Math.min(0.1, (t - dernier) / 1000); dernier = t;
    if (article) {
      article.t += dt;
      const u = Math.min(1, article.t / 0.6);
      // sur le tapis : de la droite vers le milieu ; passe : saute vers le sac
      if (!article.passe) article.sprite.position.set(1.2 - 0.9 * u, 1.3 + Math.sin(u * Math.PI) * 0.05, 0);
      else { const k = Math.min(1, article.t / 0.35); article.sprite.position.set(0.3 - 1.3 * k, 1.3 + Math.sin(k * Math.PI) * 0.45, 0); if (k >= 1) article.sprite.visible = false; }
    }
    anim = requestAnimationFrame(boucle);
  };
  anim = requestAnimationFrame(boucle);

  let courant = null; let b = null;
  const suivant = () => {
    if (fini) return;
    courant = choisir(PRODUITS);
    const faux = new Set([courant[1]]);
    while (faux.size < 4) faux.add(choisir(PRODUITS)[1]);
    const prix = [...faux].sort(() => Math.random() - 0.5);
    lancerArticle(courant[0]);
    ecran.maj(courant[0], `${articles} article(s)`, "Son prix ?");
    b?.retirer();
    b = bulle(m, {
      couleur: "#1D4ED8", ancre: "bas", entete: `🧾 ${articles} article(s) · ${erreurs} erreur(s)`, texte: `${courant[0]} Son prix ?`,
      choix: prix.map((p) => ({ texte: f(p) })),
      surChoix: (i) => {
        const bon = prix[i] === courant[1];
        if (bon) articles++; else erreurs++;
        if (article) { article.passe = bon; article.t = 0; if (!bon) article.sprite.material.color.set("#FCA5A5"); }
        ecran.maj(courant[0], `${articles} article(s) · ${erreurs} erreur(s)`, bon ? `✔ ${f(courant[1])}` : `✖ c’était ${f(courant[1])}`);
        if (!bon) client.dire?.("Hé, ce n’est pas le bon prix !", m.t, 1.8);
        setTimeout(suivant, bon ? 350 : 650);
      },
    });
    b.focus();
  };

  const nettoyer = () => {
    cancelAnimationFrame(anim);
    clearInterval(minuteur);
    b?.retirer(); b = null;
    article?.sprite.removeFromParent(); article = null;
    g.removeFromParent();
    g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const mat = o.material; mat.map?.dispose(); mat.dispose(); } });
    client.groupe.removeFromParent(); client.liberer?.();
    ses.abandonner();
  };
  const minuteur = setInterval(() => {
    const reste = Math.max(0, Math.ceil((fin - performance.now()) / 1000));
    ses.afficher?.(`🧾 ${reste} s · ${articles} article(s) · ${erreurs} erreur(s)`);
    b?.temps(`${reste} s`);
    if (performance.now() >= fin) {
      envoyerFin();
      m.caisseBilan = { articles, erreurs };          // (pour le banc : ce que le serveur a recu)
      nettoyer();
      m.ui.toast("Service terminé !", `${articles} articles, ${erreurs} erreurs.`, 4000);
    }
  }, 250);
  suivant();
  return { nettoyer };
}

// ================================================================ amphi et bibliotheque (M4, B15)
// Un tableau noir 3D devant le joueur porte la question (grand a l'amphi, petit pupitre a la bibliotheque), les reponses sont dans une bulle posee en bas.
// Le serveur tire les questions, note, paie (jusqu'a Vie.GAINS.quiz.max par jour a la bibliotheque) et classe le concours : ici on affiche seulement.
function poserTableau(m, distance, echelle) {
  const c = m.controles;
  const t = tableauNoir(m, c.pos.x + Math.sin(c.rot) * distance, c.pos.z + Math.cos(c.rot) * distance, c.rot, c.y || 0);
  t.g.scale.setScalar(echelle);
  return t;
}

// la scene d'une epreuve de savoir : session discrete, tableau, bulle courante ; fermer() remet tout
function scene(m, { nom, emoji, couleur, distance, echelle, surFermer, vivant = false }) {
  const sc = { couleur, bulle: null, cle: null };
  // un signe de vie toutes les 4 s : sans lui le serveur peut s'endormir pendant qu'on lit la question et oublier laquelle il a posee (la reponse reste alors sans suite)
  if (vivant) sc.signe = setInterval(() => m.reseau.envoyer({ t: "vie", action: "etat" }), 4000);
  sc.ses = sessionMonde(m, { nom, emoji, genre: "savoir", surAbandon: () => { sc.fermer(true); } });
  sc.tableau = poserTableau(m, distance, echelle);
  sc.fermer = (deja) => {
    if (sc.clos) return; sc.clos = true;
    clearInterval(sc.signe);
    sc.bulle?.retirer(); sc.tableau.retirer();
    if (!deja) sc.ses.abandonner();
    surFermer?.();
  };
  // pose (ou garde) la bulle : `cle` identifie l'etat, la bulle ne se refait que s'il change
  sc.choix = (cle, opts) => { if (sc.cle === cle) return sc.bulle; sc.cle = cle; sc.bulle?.retirer(); sc.bulle = bulle(m, { couleur, ancre: "bas", ...opts }); sc.bulle.focus(); return sc.bulle; };
  return sc;
}

// ---- la bibliotheque : matiere -> question -> resultat -> question suivante
let biblio = null;
const biblioScene = (m) => (biblio && !biblio.clos ? biblio : (biblio = scene(m, { nom: "Bibliothèque", emoji: "📚", couleur: "#7C3AED", distance: 3.2, echelle: 0.55, vivant: true, surFermer: () => { biblio = null; } })));

export function biblioMatieres(m, { MATIERES, matiere }) {
  const v = m.vieVille?.vie;
  const restant = Math.max(0, Vie.GAINS.quiz.max - (v?.quiz?.jour === Vie.jourDe() ? v.quiz.n : 0));
  const sc = biblioScene(m);
  const cles = Object.keys(MATIERES);
  sc.tableau.dessiner({ entete: "📚 Bibliothèque de l’Institut", question: `Choisis une matière : chaque bonne réponse rapporte de l’argent, de l’XP et des points à ton clan. ${restant} réponses encore payées aujourd’hui (${f(Vie.GAINS.quiz.argent)} chacune).` });
  sc.choix("matieres", {
    entete: "📚 Réviser", texte: `${restant} réponses payées aujourd’hui`,
    choix: [...cles.map((k) => ({ texte: `${MATIERES[k].emoji} ${MATIERES[k].nom}` })), { texte: "Partir" }],
    surChoix: (i) => { if (i >= cles.length) { sc.fermer(); return; } matiere(cles[i]); m.reseau.envoyer({ t: "vie", action: "quiz", matiere: cles[i] }); sc.cle = "attente"; },
  });
}

export function biblioQuestion(m, q, { MATIERES }) {
  const sc = biblioScene(m);
  const mat = MATIERES[q.matiere];
  sc.tableau.dessiner({ entete: `${mat?.emoji || "📚"} ${mat?.nom || "Question"}`, question: q.q });
  sc.ses.afficher?.(`${mat?.emoji || "📚"} ${mat?.nom || "Question"}`);
  const b = sc.choix(`q:${q.id}`, {
    entete: `${mat?.emoji || "📚"} ${mat?.nom || "Question"}`, texte: "Ta réponse ?", choix: q.choix.map((x) => ({ texte: x })),
    surChoix: (i) => { b.marquer(-1, i); m.reseau.envoyer({ t: "vie", action: "quiz-reponse", id: q.id, choix: q.choix[i] }); },
  });
}

export function biblioResultat(m, r, { MATIERES, matiere }) {
  const sc = biblioScene(m);
  const gain = r.juste ? (r.argent ? `+${f(r.argent)} · +${Vie.GAINS.quiz.xp} XP` : `+${Vie.GAINS.quiz.xp} XP`) : `La bonne réponse : ${r.reponse}`;
  sc.tableau.dessiner({ entete: r.juste ? "✅ Bonne réponse !" : "❌ Pas tout à fait", question: `${gain}${r.aide ? ` · Astuce : ${r.aide}` : ""}`, reponses: [r.reponse], bonne: 0 });
  sc.choix(`r:${Date.now()}`, {
    entete: r.juste ? "✅ Bonne réponse !" : "❌ Pas tout à fait", texte: `${gain} · ${r.restant} réponses encore payées aujourd’hui.`,
    choix: [{ texte: "Question suivante" }, { texte: "Changer de matière" }, { texte: "Partir" }],
    surChoix: (i) => { if (i === 0) { m.reseau.envoyer({ t: "vie", action: "quiz", matiere: matiere() || "maths" }); sc.cle = "attente"; } else if (i === 1) biblioMatieres(m, { MATIERES, matiere }); else sc.fermer(); },
  });
}

// ---- le concours de maths (amphi A) : le tableau montre l'attente, la question, la correction et le classement ; la bulle porte les reponses
let amphi = null;
export function concoursMonde(m, { etat, MATIERES, envoyerChoix }) {
  if (amphi && !amphi.clos) return amphi;
  const sc = scene(m, { nom: "Concours de maths · Amphi A", emoji: "🧮", couleur: "#047857", distance: 6, echelle: 1, surFermer: () => { clearInterval(sc.minuteur); clearInterval(sc.vie); etat.dessinerConcours = null; amphi = null; } });
  amphi = sc;
  const classement = (C) => C.joueurs.slice(0, 4).map((j, i) => `${i + 1}. ${j.nom} ${j.points} pts`).join(" · ");
  const dessiner = () => {
    if (sc.clos) return;
    const C = etat.concours;
    if (!C) { sc.tableau.dessiner({ entete: "🧮 Concours de maths", question: etat.correction || "Inscription au concours…" }); return; }
    const rang = classement(C);
    if (C.phase === "attente") {
      const reste = Math.max(0, Math.ceil((C.debut - Date.now()) / 1000));
      sc.tableau.dessiner({ entete: `🧮 Début dans ${reste} s`, question: `10 questions de 15 secondes (maths, réseau, algo, signal). Bonne réponse : ${f(Vie.GAINS.maths.bonne)} ; vainqueur : ${f(Vie.GAINS.maths.victoire)}. ${rang}` });
      sc.ses.afficher?.(`🧮 Début dans ${reste} s`);
      sc.bulle?.retirer(); sc.bulle = null; sc.cle = "attente";
    } else if (C.phase === "question" && C.question) {
      const reste = Math.max(0, Math.ceil((C.fin - Date.now()) / 1000));
      const mat = MATIERES[C.question.matiere];
      sc.tableau.dessiner({ entete: `Question ${C.n}/${C.total} · ${mat?.emoji || ""} ${mat?.nom || ""} · ${reste} s`, question: C.question.q });
      sc.ses.afficher?.(`🧮 Question ${C.n}/${C.total} · ${reste} s`);
      const b = sc.choix(`q:${C.question.id}`, {
        entete: `Question ${C.n}/${C.total}`, texte: "Ta réponse ?", choix: C.question.choix.map((x) => ({ texte: x })),
        surChoix: (i) => { etat.choix = C.question.choix[i]; envoyerChoix(C.question.id, C.question.choix[i]); etat.repondu = true; b.marquer(-1, i); },
      });
      b.temps(`${reste} s`);
    } else {
      sc.tableau.dessiner({ entete: "🧮 Correction", question: `${etat.correction || "…"} ${rang}` });
      sc.bulle?.retirer(); sc.bulle = null; sc.cle = "correction";
    }
  };
  sc.dessiner = dessiner;
  etat.dessinerConcours = dessiner;
  etat.fermerConcours = () => sc.fermer();
  dessiner();
  sc.minuteur = setInterval(dessiner, 500);
  sc.vie = setInterval(() => envoyerChoix(null), 4000);
  return sc;
}

// ================================================================ natation et velo (M5, B16)
// Le vrai personnage nage ou pedale (la course elle-meme est dans epreuves.js, inchangee) ; ici : l'inscription en bulle, et les jauges d'air,
// de fatigue ou de puissance reduites a de petits cercles pres de la tete. Les gains (Vie.GAINS[sorte] : victoire, podium, arrivee, entrainement
// seul) et les classements viennent du serveur ; monde-epreuve n'est pas touche.
let intro = null;
export function epreuveIntro(m, sorte, { etat, nom, regle }) {
  const cle = () => {
    const e = etat.epreuves[sorte];
    return `${e?.phase || "libre"}|${(e?.joueurs || []).map((j) => j.id).join(",")}`;
  };
  const dessiner = () => {
    const e = etat.epreuves[sorte];
    const inscrit = e?.joueurs?.some((j) => j.id === m.moi.id);
    const G = Vie.GAINS[sorte];
    const reste = e?.phase === "attente" ? Math.max(0, Math.ceil((e.finAttente - Date.now()) / 1000)) : 0;
    const etatTexte = !e ? "Personne n’attend : lance la course, les autres ont 15 s pour te rejoindre."
      : e.phase === "attente" ? `Inscrits : ${e.joueurs.map((j) => j.nom).join(", ")} · départ dans ${reste} s.` : "Une course est en cours : attends la prochaine.";
    if (intro && intro.cle === cle()) { intro.b.temps(reste ? `${reste} s` : ""); return; }
    intro?.b.retirer();
    const b = bulle(m, {
      couleur: "#0369A1", ancre: "bas", entete: nom,
      texte: `${regle} Gains : 1er ${f(G.victoire)} · podium ${f(G.podium)} · arrivée ${f(G.finir)} (seul, c’est un entraînement payé moins). ${etatTexte}`,
      choix: [inscrit ? { texte: "Se désinscrire" } : { texte: "🏁 Je participe" }, { texte: "Fermer" }],
      surChoix: (i) => {
        if (i === 1) { fermer(); return; }
        m.reseau.envoyer({ t: "epreuve", sorte, action: inscrit ? "quitter" : "rejoindre" });
        b.marquer(-1);
      },
    });
    b.focus();
    intro = { b, cle: cle() };
  };
  const fermer = () => { clearInterval(vie); clearInterval(tic); intro?.b.retirer(); intro = null; etat.dessiner = null; etat.introFermer = null; };
  etat.dessiner = dessiner;
  etat.introFermer = fermer;
  // un signe de vie toutes les 4 s tant qu'on est inscrit : le serveur ne s'endort pas, sa minuterie de depart tient
  const vie = setInterval(() => { const e = etat.epreuves[sorte]; if (e?.phase === "attente" && e.joueurs?.some((j) => j.id === m.moi.id)) m.reseau.envoyer({ t: "epreuve", sorte, action: "etat" }); }, 4000);
  const tic = setInterval(dessiner, 1000);
  intro?.b.retirer(); intro = null;
  dessiner();
  return fermer;
}

// de petits cercles pres de la tete du personnage : valeurs de 0 a 1, `bas` en rouge
export function anneauxTete(m, defs) {
  const el = h("div", { class: "anneaux-epreuve", "aria-hidden": "true" });
  const ronds = Object.fromEntries(defs.map(({ cle, emoji }) => {
    const r = h("div", { class: "anneau-epreuve", title: cle }, h("span", { texte: emoji }));
    el.append(r);
    return [cle, r];
  }));
  m.ui.hud.append(el);
  const v = new Vector3();
  let anim = 0;
  const placer = () => {
    if (!el.isConnected) return;
    const g = m.joueur.groupe.position;
    v.set(g.x, g.y + 2.35, g.z).project(m.camera);
    const W = innerWidth; const H = innerHeight;
    const l = el.offsetWidth || 56;
    const x = Math.max(6, Math.min(W - l - 6, (v.x * 0.5 + 0.5) * W - l / 2));
    const y = Math.max(96, Math.min(H - 70, (-v.y * 0.5 + 0.5) * H - 54));
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    anim = requestAnimationFrame(placer);
  };
  placer();
  return {
    el,
    maj(valeurs, bas = {}) {
      for (const [cle, r] of Object.entries(ronds)) {
        const p = Math.max(0, Math.min(1, valeurs[cle] ?? 0));
        r.style.setProperty("--p", String(Math.round(p * 100)));
        r.classList.toggle("bas", Boolean(bas[cle]));
      }
    },
    retirer() { cancelAnimationFrame(anim); el.remove(); },
  };
}
