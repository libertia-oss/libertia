// Le moteur de SAISIE : tous les champs de texte du jeu (tchat, guide, assistant, groupes, messages du telephone, recherches...), ceux d'aujourd'hui
// comme ceux de demain, en profitent sans rien ecrire (comme graphisme.js pour les images). Installe une fois dans principal.js.
// Defaut corrige (F1 de docs/PLAN_2.md) : sur telephone, quand le clavier se leve, la fenetre visible se reduit alors que les elements poses
// « en bas » (bulle du guide, tchat) restent calcules sur la page entiere : le champ se retrouve sous le clavier et, a la validation de chaque mot
// du clavier predictif, le navigateur remet le curseur au debut (0) : le mot suivant s'ecrit AVANT le precedent, le texte « s'ecrit a l'envers ».
//   1. le clavier : on releve sa hauteur (visualViewport) dans --clavier (villa.css la repercute sur ce qui est pose en bas) ;
//   2. le curseur : si une insertion de texte laisse le curseur a 0, on le remet la ou il devait etre (apres le texte insere).
const CHAMP = /^(text|search|tel|url|email|password|)$/;
const estChamp = (e) => e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && CHAMP.test(e.type));

export function installerSaisie() {
  if (window.__saisieInstallee) return;
  window.__saisieInstallee = true;

  // ---- 2. le curseur ne retombe jamais a 0 apres une insertion
  const memo = new WeakMap();      // champ -> { curseur, longueur } releves a la fin de la derniere saisie reussie
  const relever = (c) => { if (c.selectionStart) memo.set(c, { curseur: c.selectionStart, longueur: c.value.length }); else memo.delete(c); };
  const corriger = (c, e) => {
    if (!c.isConnected || c.selectionStart !== 0 || c.selectionEnd !== 0 || !c.value.length) return;
    if (!/^insert/.test(e.inputType || "") || !(e.data || e.isComposing || e.inputType === "insertCompositionText")) return;
    const m = memo.get(c);
    const curseur = Math.max(1, Math.min(c.value.length, m ? m.curseur + (c.value.length - m.longueur) : c.value.length));
    try { c.setSelectionRange(curseur, curseur); } catch { /* type de champ sans curseur */ }
  };
  document.addEventListener("input", (e) => {
    const c = e.target;
    if (!estChamp(c)) return;
    corriger(c, e);
    relever(c);
    // le navigateur peut poser le curseur apres l'evenement : on verifie une fois de plus a l'image suivante
    requestAnimationFrame(() => { corriger(c, e); relever(c); });
  }, true);
  document.addEventListener("compositionend", (e) => {
    const c = e.target;
    if (!estChamp(c)) return;
    requestAnimationFrame(() => { corriger(c, { inputType: "insertCompositionText", isComposing: true }); relever(c); });
  }, true);
  // un curseur place a la main (toucher) devient le nouveau repere
  document.addEventListener("pointerup", (e) => { if (estChamp(e.target)) setTimeout(() => relever(e.target), 0); }, true);

  // ---- 1. la hauteur du clavier
  const vv = window.visualViewport;
  const majClavier = () => {
    const page = Math.max(innerHeight, document.documentElement.clientHeight);
    const cache = vv ? Math.max(0, Math.round(page - vv.height - vv.offsetTop)) : 0;
    document.documentElement.style.setProperty("--clavier", `${cache > 80 ? cache : 0}px`);     // (moins de 80 px : barre d'adresse, pas un clavier)
  };
  if (vv) { vv.addEventListener("resize", majClavier); vv.addEventListener("scroll", majClavier); }
  addEventListener("resize", majClavier);
  majClavier();
}
