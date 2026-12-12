// SOCLE des activites jouees DANS le monde 3D (plan B1) : demarrer / finir / abandonner une activite sur un repere, sans fenetre qui cache le jeu.
// Le module s'occupe de ce qui est commun a tous les genres : la camera (reglee puis rendue), le personnage (bloque ou libre), un petit affichage
// discret du score, l'abandon avec Echap, et l'envoi du score (0 a 3) au serveur, qui decide seul des gains (place, delai, plafond du jour).
// Chaque genre (B2 peche, B3 tir, B4 vitesse...) s'enregistre avec `enregistrer(genre, fabrique)` ; un genre sans fabrique retombe sur la jauge
// (lieux-pays.js, ouvrirActivite). Aucun acces au DOM ni au clavier hors de ce qu'on lui donne : le banc le teste avec de faux objets.

const borne = (n) => Math.max(0, Math.min(3, Math.floor(Number(n) || 0)));

// controles : les controles du jeu (bloque, lacet, tangage, distanceVue) ; envoyer(message) : le reseau ; doc / fenetre : le navigateur (ou des faux)
export function creerActivitesMonde({ controles, envoyer, doc = globalThis.document, fenetre = globalThis, surChangement = null }) {
  const genres = new Map();          // genre -> fabrique(session, activite) : appelee au debut d'une activite
  let session = null;

  const hud = doc ? doc.createElement("div") : null;
  if (hud) { hud.className = "monde-activite-score"; hud.hidden = true; doc.body.append(hud); }
  const dessiner = () => {
    if (!hud) return;
    if (!session) { hud.hidden = true; return; }
    const s = session; hud.hidden = false;
    hud.textContent = `${s.emoji ? `${s.emoji} ` : ""}${s.nom ? `${s.nom} · ` : ""}${s.texte || `score ${s.score}/3`} · Échap : abandonner`;
  };

  const touche = (e) => { if (e?.key === "Escape" && session) abandonner(); };
  fenetre?.addEventListener?.("keydown", touche);

  const rendre = (s) => {          // la camera et le personnage comme avant
    if (controles) {
      controles.bloque = s.avant.bloque;
      if (s.cam) { controles.lacet = s.avant.lacet; controles.tangage = s.avant.tangage; }
    }
  };
  const clore = (s) => { if (session !== s) return false; session = null; s.actif = false; rendre(s); dessiner(); try { surChangement?.(null); } catch { /* ecouteur casse */ } return true; };

  // demarrer({ id, nom, emoji, genre, bloquer = true, camera = { lacet, tangage, distance }, essais = 3, surFin, surAbandon }) -> la session
  // (si une autre activite tourne, elle est abandonnee d'abord)
  const demarrer = (o = {}) => {
    if (session) abandonner();
    const s = {
      id: String(o.id ?? ""), nom: o.nom || "", emoji: o.emoji || "", genre: o.genre || "", essais: Math.max(1, Math.floor(Number(o.essais) || 3)), fait: 0, score: 0, texte: "",
      actif: true, cam: Boolean(o.camera), surFin: o.surFin || null, surAbandon: o.surAbandon || null,
      avant: { bloque: Boolean(controles?.bloque), lacet: controles?.lacet ?? 0, tangage: controles?.tangage ?? 0 },
    };
    if (controles) {
      if (o.bloquer !== false) controles.bloque = true;
      if (o.camera) { if (o.camera.lacet != null) controles.lacet = o.camera.lacet; if (o.camera.tangage != null) controles.tangage = o.camera.tangage; }
    }
    // (les methodes ne font rien une fois la session close : un genre qui rappelle apres coup ne peut pas payer deux fois)
    s.marquer = (reussi, texte = "") => {          // un essai : reussi ou rate ; le score monte, l'affichage suit
      if (!s.actif) return false; s.fait++; if (reussi) s.score = Math.min(3, s.score + 1);
      s.texte = texte || `essai ${Math.min(s.fait, s.essais)}/${s.essais} · score ${s.score}/3`; dessiner(); return true;
    };
    s.afficher = (texte) => { if (!s.actif) return; s.texte = String(texte ?? ""); dessiner(); };
    s.finir = (score = s.score) => finir(s, score);
    s.abandonner = () => abandonner(s);
    session = s; dessiner(); try { surChangement?.(s); } catch { /* ecouteur casse */ }
    return s;
  };

  // finir : le score (0 a 3, borne ici aussi) part au serveur, UNE seule fois ; le serveur verifie tout
  const finir = (s = session, score) => {
    if (!s || !s.actif || session !== s) return false;
    const n = borne(score ?? s.score); const id = s.id; const rappel = s.surFin;
    clore(s); try { envoyer?.({ t: "monde-activite", id, score: n }); } catch { /* reseau ferme */ }
    try { rappel?.(n); } catch { /* genre casse : le score est deja parti */ }
    return true;
  };
  // abandonner : rien n'est envoye, rien n'est paye
  const abandonner = (s = session) => {
    if (!s || !s.actif || session !== s) return false;
    const rappel = s.surAbandon; clore(s); try { rappel?.(); } catch { /* genre casse */ }
    return true;
  };

  return {
    demarrer, finir: (score) => finir(session, score), abandonner: () => abandonner(session), marquer: (r, t) => session?.marquer(r, t) ?? false,
    actif: () => session, score: () => session?.score ?? 0,
    // les genres deja faits : un genre inconnu (ou pas encore fait) n'a pas de fabrique, l'appelant garde la jauge
    enregistrer: (genre, fabrique) => { if (typeof fabrique === "function") genres.set(String(genre), fabrique); },
    fabrique: (genre) => genres.get(String(genre)) || null,
    genresFaits: () => [...genres.keys()],
    // lance l'activite dans le monde si son genre est fait ; renvoie false (rien n'a change) sinon : on retombe sur la jauge
    lancer: (ac, genre) => {
      const f = genres.get(String(genre)); if (!f) return false;
      const s = demarrer({ id: ac.id, nom: ac.nom, emoji: ac.emoji, genre });
      try { f(s, ac); } catch { abandonner(s); return false; }          // (un genre qui plante rend la main a la jauge)
      return true;
    },
    arreter: () => { fenetre?.removeEventListener?.("keydown", touche); abandonner(session); hud?.remove(); },
  };
}
