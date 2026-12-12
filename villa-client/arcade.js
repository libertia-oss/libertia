// La borne d'arcade : Serpent, Casse-briques, 2048, Memory, Blocs et Demineur (sans bot), au clavier ou au doigt.
// Le score part au classement du site, qui refuse les scores invraisemblables.
// Le Serpent se joue aussi A DEUX : deux serpents sur la meme grille, la partie tourne sur le serveur
// (lib/jeux/serpent.js) ; ici on dessine et on envoie les virages.
import { h } from "./interface.js";

const JEUX = {
  serpent: { nom: "Serpent", aide: "Flèches (ou glisser) pour diriger le serpent. Mangez les pommes, évitez les murs et votre queue. À deux : le premier qui se cogne a perdu !" },
  briques: { nom: "Casse-briques", aide: "Flèches ou souris / doigt pour bouger la raquette. Cassez toutes les briques !" },
  "2048": { nom: "2048", aide: "Flèches (ou glisser) : les tuiles glissent, deux tuiles égales fusionnent. Visez 2048 !" },
  memory: { nom: "Memory", aide: "Retournez deux cartes : si elles sont pareilles, elles restent. Trouvez les 8 paires avec le moins de coups possible." },
  blocs: { nom: "Blocs", aide: "← → déplacer, ↑ tourner, ↓ descendre (ou glisser / toucher). Complétez des lignes pour les effacer !" },
  demineur: { nom: "Démineur", aide: "Touchez une case pour la découvrir ; « 🚩 Drapeau » (ou clic droit) pour marquer une mine. Découvrez tout sans sauter !" },
};
// l'ordre des boutons (sans lui, la cle « 2048 », un nombre, passerait en tete)
const ORDRE = ["serpent", "briques", "2048", "memory", "blocs", "demineur"];

export function ouvrirArcade(moteur, jeuDepart, { duel = false } = {}) {
  let jeu = JEUX[jeuDepart] ? jeuDepart : "serpent";
  const toile = h("canvas", { width: "480", height: "480", class: "arcade", tabindex: "0" });
  const info = h("p", { class: "arcade-info" });
  const bouton = h("button", { class: "b b-plein", type: "button", texte: "Jouer" });
  // le Serpent a deux : « Jouer a deux » cherche un adversaire, « Appeler » le fait savoir dans l'espace jeux
  const deux = h("button", { class: "b b-plein", type: "button", texte: "👥 Jouer à deux", hidden: true });
  const appeler = h("button", {
    class: "b", type: "button", texte: "📣 Appeler un adversaire", hidden: true,
    onclick: () => { moteur.reseau.envoyer({ t: "appel", action: "creer", jeu: "serpent", lieu: "arcade", places: 1 }); appeler.disabled = true; },
  });
  const drapeau = h("button", { class: "b", type: "button", texte: "🚩 Drapeau", "aria-pressed": "false", hidden: true });
  const choix = h("div", { class: "rangee arcade-choix", role: "group", "aria-label": "Choisir un jeu" });
  let partie = null;
  // ce que recevoirSerpent met a jour quand le serveur parle du duel
  const S = { toile, info, bouton, deux, appeler, duel: false, arreter: null };
  // quitter le duel ou l'attente (en plein duel, le serveur donne la victoire a l'autre)
  const quitterDuel = () => {
    if (S.duel) moteur.reseau.envoyer({ t: "serpent", action: "quitter" });
    S.duel = false;
    S.arreter?.();
    deux.disabled = false;
    appeler.hidden = true;
  };
  const choisir = (id) => {
    partie?.arreter();
    partie = null;
    quitterDuel();
    jeu = id;
    toile.setAttribute("aria-label", JEUX[id].nom);
    info.textContent = JEUX[id].aide;
    bouton.textContent = id === "serpent" ? "Jouer seul" : "Jouer";
    bouton.disabled = false;
    deux.hidden = id !== "serpent";
    deux.textContent = "👥 Jouer à deux";
    drapeau.hidden = id !== "demineur";
    choix.replaceChildren(...ORDRE.map((k) => h("button", { class: `b${k === id ? " actif" : ""}`, type: "button", "aria-pressed": String(k === id), texte: JEUX[k].nom, onclick: () => choisir(k) })));
    const g = toile.getContext("2d");
    g.fillStyle = "#081527";
    g.fillRect(0, 0, toile.width, toile.height);
    g.fillStyle = "#EAF3FC";
    g.font = "700 26px sans-serif";
    g.textAlign = "center";
    g.fillText(JEUX[id].nom, toile.width / 2, toile.height / 2);
    g.textAlign = "start";
  };
  moteur.ui.ouvrirPanneau("Borne d’arcade", h("div", { class: "arcade-boite" }, choix, toile, info, h("div", { class: "rangee" }, bouton, deux, appeler, drapeau)), {
    onFermer: () => {
      partie?.arreter();
      quitterDuel();
      if (moteur.arcadeSerpent === S) moteur.arcadeSerpent = null;
    },
  });
  moteur.arcadeSerpent = S;
  choisir(jeu);
  const finir = async (score, duree, { enregistrer = true } = {}) => {
    bouton.textContent = "Rejouer";
    bouton.disabled = false;
    if (!enregistrer) return;
    const id = jeu;
    info.textContent = `Partie terminée : ${score} point${score > 1 ? "s" : ""}. Enregistrement…`;
    const r = await moteur.api("/api/villa/scores", { method: "POST", body: JSON.stringify({ jeu: id, valeur: score, duree_ms: duree }) });
    info.textContent = r.ok ? `${score} points${r.record ? " : nouveau record !" : ` (record : ${r.meilleur})`}` : `${score} points. ${r.message || ""}`;
  };
  drapeau.addEventListener("click", () => drapeau.setAttribute("aria-pressed", String(drapeau.getAttribute("aria-pressed") !== "true")));
  deux.addEventListener("click", () => {
    partie?.arreter();
    partie = null;
    S.duel = true;
    deux.disabled = true;
    bouton.disabled = true;
    info.textContent = "Recherche d’un adversaire…";
    moteur.reseau.envoyer({ t: "serpent", action: "rejoindre" });
  });
  bouton.addEventListener("click", () => {
    partie?.arreter();
    quitterDuel();
    bouton.disabled = true;
    toile.focus();
    info.textContent = JEUX[jeu].aide;
    partie = jeu === "serpent" ? serpent(toile, finir) : jeu === "briques" ? briques(toile, finir) : jeu === "2048" ? deuxMille(toile, finir)
      : jeu === "memory" ? memory(toile, finir) : jeu === "blocs" ? blocs(toile, finir) : demineur(toile, finir, drapeau, info);
  });
  if (duel && jeu === "serpent") deux.click();
}

// Le serveur refuse le duel (un autre est deja en cours a la borne) : on rend la main au joueur.
export function serpentRefuse(moteur, m) {
  const S = moteur.arcadeSerpent;
  if (!S?.duel) return;
  S.duel = false;
  S.info.textContent = m.message;
  S.deux.disabled = false;
  S.bouton.disabled = false;
}

// Le Serpent a deux : ce que dit le serveur. { attente } : on attend un adversaire ; { partie } : l'etat de la
// grille a chaque pas (les deux serpents, les pommes, le temps qui reste, la fin).
export function recevoirSerpent(moteur, m) {
  const S = moteur.arcadeSerpent;
  // plus dans le duel (quitte, ou autre jeu choisi a la borne) : l'etat final qui arrive encore ne doit pas
  // effacer l'autre jeu
  if (!S?.duel) return;
  if (m.attente) {
    S.info.textContent = "En attente d’un adversaire… Appelez quelqu’un : l’appel attend dans l’espace jeux 🎮 de chacun.";
    S.appeler.hidden = false;
    S.appeler.disabled = (moteur.appels || []).some((a) => a.moi && a.jeu === "serpent");
    return;
  }
  const p = m.partie;
  if (!p) return;
  S.derniere = p;
  S.appeler.hidden = true;
  const moi = p.ids.indexOf(moteur.moi.id);
  if (!S.arreter && moi >= 0 && !p.etat.fin) {
    // les virages partent au serveur (fleches ou glisser sur la grille)
    const envoyer = (d) => moteur.reseau.envoyer({ t: "serpent", action: "dir", d });
    const touches = (e) => {
      const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (d) { e.preventDefault(); e.stopPropagation(); envoyer(d); }
    };
    addEventListener("keydown", touches, true);
    if (!S.glisse) { glisser(S.toile, (d) => { if (S.arreter) envoyer(d); }); S.glisse = true; }
    S.arreter = () => { removeEventListener("keydown", touches, true); S.arreter = null; };
    S.toile.focus();
  }
  dessinerDuel(S.toile, p, moi);
  if (p.etat.fin) {
    const g = p.etat.fin.gagnant;
    S.info.textContent = g === null || g === undefined ? `Égalité ! ${p.etat.fin.raison}` : g === moi ? `🏆 Vous gagnez ! ${p.etat.fin.raison}` : `${p.noms[g]} gagne. ${p.etat.fin.raison}`;
    S.duel = false;
    S.arreter?.();
    S.deux.textContent = "👥 Revanche";
    S.deux.disabled = false;
    S.bouton.disabled = false;
  } else {
    const autre = p.noms[moi === 0 ? 1 : 0] || "l’autre";
    S.info.textContent = `${moi >= 0 ? "Vous : vert" : `${p.noms[0]} : vert`} · ${moi >= 0 ? autre : p.noms[1]} : orange · ⏱ ${Math.max(0, Math.ceil(p.reste / 1000))} s`;
  }
}

function dessinerDuel(toile, p, moi) {
  const g = toile.getContext("2d");
  const N = p.n || 24;
  const T = toile.width / N;
  g.fillStyle = "#081527";
  g.fillRect(0, 0, toile.width, toile.height);
  g.fillStyle = "#FB7185";
  for (const [x, y] of p.etat.pommes) {
    g.beginPath();
    g.arc(x * T + T / 2, y * T + T / 2, T * 0.4, 0, Math.PI * 2);
    g.fill();
  }
  p.etat.serpents.forEach((s, i) => {
    const vert = moi >= 0 ? i === moi : i === 0;
    s.corps.forEach(([x, y], k) => {
      g.fillStyle = !s.vivant ? "#64748B" : k ? (vert ? "#34D399" : "#F6AD55") : (vert ? "#A7F3D0" : "#FDE68A");
      g.fillRect(x * T + 1, y * T + 1, T - 2, T - 2);
    });
  });
  g.fillStyle = "#EAF3FC";
  g.font = "700 16px sans-serif";
  g.fillText(`${p.noms[0]} : ${p.etat.serpents[0].score}    ${p.noms[1]} : ${p.etat.serpents[1].score}`, 8, 20);
}

function glisser(toile, surDirection) {
  let depart = null;
  toile.addEventListener("pointerdown", (e) => { depart = { x: e.clientX, y: e.clientY }; });
  toile.addEventListener("pointerup", (e) => {
    if (!depart) return;
    const dx = e.clientX - depart.x;
    const dy = e.clientY - depart.y;
    if (Math.hypot(dx, dy) > 20) surDirection(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
    depart = null;
  });
}

function serpent(toile, finir) {
  const g = toile.getContext("2d");
  const N = 20;
  const T = toile.width / N;
  let corps = [[10, 10], [9, 10], [8, 10]];
  let dir = [1, 0];
  let prochaine = [1, 0];
  let pomme = [15, 10];
  let score = 0;
  let fini = false;
  const debut = performance.now();
  const poser = () => { do { pomme = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)]; } while (corps.some(([x, y]) => x === pomme[0] && y === pomme[1])); };
  const tourner = ([x, y]) => { if (x !== -dir[0] || y !== -dir[1]) prochaine = [x, y]; };
  const touches = (e) => {
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); tourner(d); }
  };
  addEventListener("keydown", touches, true);
  glisser(toile, tourner);
  const dessin = () => {
    g.fillStyle = "#081527";
    g.fillRect(0, 0, toile.width, toile.height);
    g.fillStyle = "#FB7185";
    g.beginPath();
    g.arc(pomme[0] * T + T / 2, pomme[1] * T + T / 2, T * 0.4, 0, Math.PI * 2);
    g.fill();
    corps.forEach(([x, y], i) => { g.fillStyle = i ? "#34D399" : "#A7F3D0"; g.fillRect(x * T + 1, y * T + 1, T - 2, T - 2); });
    g.fillStyle = "#EAF3FC";
    g.font = "700 18px sans-serif";
    g.fillText(`Score : ${score}`, 10, 22);
  };
  const minuteur = setInterval(() => {
    dir = prochaine;
    const tete = [corps[0][0] + dir[0], corps[0][1] + dir[1]];
    if (tete[0] < 0 || tete[1] < 0 || tete[0] >= N || tete[1] >= N || corps.some(([x, y]) => x === tete[0] && y === tete[1])) {
      arreter();
      finir(score, Math.round(performance.now() - debut));
      return;
    }
    corps.unshift(tete);
    if (tete[0] === pomme[0] && tete[1] === pomme[1]) { score++; poser(); } else corps.pop();
    dessin();
  }, 140);
  function arreter() {
    if (fini) return;
    fini = true;
    clearInterval(minuteur);
    removeEventListener("keydown", touches, true);
  }
  dessin();
  return { arreter };
}

function briques(toile, finir) {
  const g = toile.getContext("2d");
  const L = toile.width;
  const H = toile.height;
  const raquette = { x: L / 2, l: 80 };
  const balle = { x: L / 2, y: H - 60, vx: 3.2, vy: -3.6 };
  const liste = [];
  const couleurs = ["#FB7185", "#FBBF24", "#34D399", "#2D9CF6", "#A78BFA"];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++) liste.push({ x: 12 + c * 57, y: 50 + r * 24, vivante: true, couleur: couleurs[r] });
  let score = 0;
  let vies = 3;
  let fini = false;
  let touches = { gauche: false, droite: false };
  const debut = performance.now();
  const clavier = (e) => {
    if (e.key === "ArrowLeft") { touches.gauche = e.type === "keydown"; e.preventDefault(); e.stopPropagation(); }
    if (e.key === "ArrowRight") { touches.droite = e.type === "keydown"; e.preventDefault(); e.stopPropagation(); }
  };
  addEventListener("keydown", clavier, true);
  addEventListener("keyup", clavier, true);
  toile.addEventListener("pointermove", (e) => { const r = toile.getBoundingClientRect(); raquette.x = ((e.clientX - r.left) / r.width) * L; });
  let image = 0;
  const boucle = () => {
    if (fini) return;
    if (touches.gauche) raquette.x -= 7;
    if (touches.droite) raquette.x += 7;
    raquette.x = Math.max(raquette.l / 2, Math.min(L - raquette.l / 2, raquette.x));
    balle.x += balle.vx;
    balle.y += balle.vy;
    if (balle.x < 6 || balle.x > L - 6) balle.vx *= -1;
    if (balle.y < 6) balle.vy = Math.abs(balle.vy);
    if (balle.y > H - 30 && balle.y < H - 18 && Math.abs(balle.x - raquette.x) < raquette.l / 2 + 6 && balle.vy > 0) {
      balle.vy = -Math.abs(balle.vy) * 1.02;
      balle.vx = ((balle.x - raquette.x) / (raquette.l / 2)) * 5;
    }
    for (const b of liste) {
      if (b.vivante && balle.x > b.x && balle.x < b.x + 53 && balle.y > b.y && balle.y < b.y + 20) {
        b.vivante = false;
        balle.vy *= -1;
        score += 10;
        break;
      }
    }
    if (balle.y > H + 10) {
      vies--;
      Object.assign(balle, { x: L / 2, y: H - 60, vx: 3.2, vy: -3.6 });
    }
    if (vies <= 0 || liste.every((b) => !b.vivante)) {
      if (vies > 0) score += vies * 100;
      arreter();
      finir(score, Math.round(performance.now() - debut));
      return;
    }
    g.fillStyle = "#081527";
    g.fillRect(0, 0, L, H);
    for (const b of liste) if (b.vivante) { g.fillStyle = b.couleur; g.fillRect(b.x, b.y, 53, 20); }
    g.fillStyle = "#EAF3FC";
    g.fillRect(raquette.x - raquette.l / 2, H - 22, raquette.l, 10);
    g.beginPath();
    g.arc(balle.x, balle.y, 6, 0, Math.PI * 2);
    g.fill();
    g.font = "700 18px sans-serif";
    g.fillText(`Score : ${score}   Vies : ${"♥".repeat(vies)}`, 10, 26);
    image = requestAnimationFrame(boucle);
  };
  function arreter() {
    fini = true;
    cancelAnimationFrame(image);
    removeEventListener("keydown", clavier, true);
    removeEventListener("keyup", clavier, true);
  }
  image = requestAnimationFrame(boucle);
  return { arreter };
}

// 2048 : une grille 4 x 4 ; les tuiles glissent, deux egales fusionnent (le score : la somme des fusions).
function deuxMille(toile, finir) {
  const g = toile.getContext("2d");
  const N = 4;
  const C = toile.width / N;
  let grille = Array.from({ length: N }, () => Array(N).fill(0));
  let score = 0;
  let fini = false;
  const debut = performance.now();
  const COULEURS = { 2: "#EEE4DA", 4: "#EDE0C8", 8: "#F2B179", 16: "#F59563", 32: "#F67C5F", 64: "#F65E3B", 128: "#EDCF72", 256: "#EDCC61", 512: "#EDC850", 1024: "#EDC53F", 2048: "#EDC22E" };
  const ajouter = () => {
    const vides = [];
    grille.forEach((l, y) => l.forEach((v, x) => { if (!v) vides.push([x, y]); }));
    if (!vides.length) return;
    const [x, y] = vides[Math.floor(Math.random() * vides.length)];
    grille[y][x] = Math.random() < 0.9 ? 2 : 4;
  };
  // fait glisser une ligne vers la gauche ; renvoie la nouvelle ligne et les points gagnes
  const glisserLigne = (l) => {
    const v = l.filter(Boolean);
    const r = [];
    let pts = 0;
    for (let i = 0; i < v.length; i++) {
      if (v[i] === v[i + 1]) { r.push(v[i] * 2); pts += v[i] * 2; i++; } else r.push(v[i]);
    }
    while (r.length < N) r.push(0);
    return { r, pts };
  };
  const tourner = (m) => m[0].map((_, x) => m.map((l) => l[x]).reverse());   // quart de tour horaire
  const jouer = ([dx, dy]) => {
    if (fini) return;
    // on tourne la grille pour toujours glisser vers la gauche, puis on la remet
    const tours = dx === -1 ? 0 : dy === 1 ? 1 : dx === 1 ? 2 : 3;
    let m = grille;
    for (let i = 0; i < tours; i++) m = tourner(m);
    let pts = 0;
    const apres = m.map((l) => { const x = glisserLigne(l); pts += x.pts; return x.r; });
    let res = apres;
    for (let i = 0; i < (4 - tours) % 4; i++) res = tourner(res);
    if (JSON.stringify(res) === JSON.stringify(grille)) return;
    grille = res;
    score += pts;
    ajouter();
    dessin();
    if (!bloquee()) return;
    arreter();
    finir(score, Math.round(performance.now() - debut));
  };
  const bloquee = () => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = grille[y][x];
      if (!v || (x < N - 1 && grille[y][x + 1] === v) || (y < N - 1 && grille[y + 1][x] === v)) return false;
    }
    return true;
  };
  const dessin = () => {
    g.fillStyle = "#1E2A3A";
    g.fillRect(0, 0, toile.width, toile.height);
    g.textAlign = "center";
    g.textBaseline = "middle";
    grille.forEach((l, y) => l.forEach((v, x) => {
      g.fillStyle = v ? COULEURS[v] || "#3C3A32" : "#2E3B4E";
      g.fillRect(x * C + 6, y * C + 6, C - 12, C - 12);
      if (!v) return;
      g.fillStyle = v <= 4 ? "#3B3530" : "#FFFFFF";
      g.font = `800 ${v < 100 ? 44 : v < 1000 ? 36 : 28}px sans-serif`;
      g.fillText(String(v), x * C + C / 2, y * C + C / 2);
    }));
    g.textAlign = "start";
    g.textBaseline = "alphabetic";
    g.fillStyle = "#EAF3FC";
    g.font = "700 16px sans-serif";
    g.fillText(`Score : ${score}`, 10, 20);
  };
  const touches = (e) => {
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); jouer(d); }
  };
  addEventListener("keydown", touches, true);
  glisser(toile, (d) => jouer(d));
  function arreter() {
    if (fini) return;
    fini = true;
    removeEventListener("keydown", touches, true);
  }
  ajouter();
  ajouter();
  dessin();
  return { arreter };
}

// Demineur : 9 x 9, 10 mines (jamais sous le premier coup). Gagner vite rapporte plus : 1000 - 5 par seconde (100 au moins).
function demineur(toile, finir, drapeau, info) {
  const g = toile.getContext("2d");
  const N = 9;
  const MINES = 10;
  const C = toile.width / N;
  const cases = Array.from({ length: N * N }, () => ({ mine: false, vue: false, drapeau: false, n: 0 }));
  let pose = false;
  let fini = false;
  let debut = 0;
  let restantes = N * N - MINES;
  const voisins = (i) => {
    const x = i % N;
    const y = Math.floor(i / N);
    const r = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && x + dx >= 0 && x + dx < N && y + dy >= 0 && y + dy < N) r.push((y + dy) * N + x + dx);
    }
    return r;
  };
  const poser = (premier) => {
    const interdit = new Set([premier, ...voisins(premier)]);
    let n = 0;
    while (n < MINES) {
      const i = Math.floor(Math.random() * N * N);
      if (interdit.has(i) || cases[i].mine) continue;
      cases[i].mine = true;
      n++;
    }
    cases.forEach((c, i) => { c.n = voisins(i).filter((j) => cases[j].mine).length; });
    pose = true;
    debut = performance.now();
  };
  const decouvrir = (i) => {
    const pile = [i];
    while (pile.length) {
      const k = pile.pop();
      const c = cases[k];
      if (c.vue || c.drapeau) continue;
      c.vue = true;
      restantes--;
      if (!c.n) pile.push(...voisins(k));
    }
  };
  const COUL = ["", "#60A5FA", "#34D399", "#F87171", "#A78BFA", "#FBBF24", "#22D3EE", "#F472B6", "#E5E7EB"];
  const dessin = (tout = false) => {
    g.fillStyle = "#081527";
    g.fillRect(0, 0, toile.width, toile.height);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "800 28px sans-serif";
    cases.forEach((c, i) => {
      const x = (i % N) * C;
      const y = Math.floor(i / N) * C;
      const montre = c.vue || (tout && c.mine);
      g.fillStyle = montre ? (c.mine ? "#7F1D1D" : "#1E2A3A") : "#3A5070";
      g.fillRect(x + 2, y + 2, C - 4, C - 4);
      if (montre && c.mine) g.fillText("💣", x + C / 2, y + C / 2);
      else if (c.vue && c.n) { g.fillStyle = COUL[c.n]; g.fillText(String(c.n), x + C / 2, y + C / 2); }
      else if (!c.vue && c.drapeau) g.fillText("🚩", x + C / 2, y + C / 2);
    });
    g.textAlign = "start";
    g.textBaseline = "alphabetic";
  };
  const jouer = (i, marquer) => {
    if (fini) return;
    const c = cases[i];
    if (marquer) { if (!c.vue) { c.drapeau = !c.drapeau; dessin(); } return; }
    if (c.drapeau || c.vue) return;
    if (!pose) poser(i);
    if (c.mine) {
      c.vue = true;
      arreter();
      dessin(true);
      info.textContent = "💥 Boum ! Une mine. Réessayez !";
      finir(0, 0, { enregistrer: false });
      return;
    }
    decouvrir(i);
    dessin();
    if (restantes > 0) return;
    arreter();
    dessin(true);
    const duree = Math.round(performance.now() - debut);
    finir(Math.max(100, 1000 - 5 * Math.floor(duree / 1000)), duree);
  };
  const clic = (e) => {
    const r = toile.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * N);
    const y = Math.floor(((e.clientY - r.top) / r.height) * N);
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    jouer(y * N + x, e.button === 2 || drapeau.getAttribute("aria-pressed") === "true");
  };
  const menu = (e) => e.preventDefault();
  toile.addEventListener("pointerup", clic);
  toile.addEventListener("contextmenu", menu);
  function arreter() {
    if (fini) return;
    fini = true;
    toile.removeEventListener("pointerup", clic);
    toile.removeEventListener("contextmenu", menu);
  }
  dessin();
  return { arreter };
}

// Memory : 16 cartes (8 paires d'emojis). Score : 1000 - 25 par coup au-dela de 8, - 2 par seconde (100 au moins).
function memory(toile, finir) {
  const g = toile.getContext("2d");
  const N = 4;
  const BANDE = 30;                        // le compteur de coups, au-dessus des cartes (il en cachait une)
  const C = toile.width / N;
  const CH = (toile.height - BANDE) / N;
  const SYMBOLES = ["💻", "🛰️", "🔒", "🤖", "📡", "🧠", "⚽", "🏀"];
  const cartes = [...SYMBOLES, ...SYMBOLES].map((s) => ({ s, vue: false, trouvee: false })).sort(() => Math.random() - 0.5);
  let ouvertes = [];
  let coups = 0;
  let fini = false;
  let verrou = false;
  const debut = performance.now();
  const dessin = () => {
    g.fillStyle = "#081527";
    g.fillRect(0, 0, toile.width, toile.height);
    g.textAlign = "center";
    g.textBaseline = "middle";
    cartes.forEach((c, i) => {
      const x = (i % N) * C;
      const y = BANDE + Math.floor(i / N) * CH;
      g.fillStyle = c.trouvee ? "#1E3A2A" : c.vue ? "#1E2A3A" : "#2D5B9A";
      g.fillRect(x + 6, y + 6, C - 12, CH - 12);
      if (c.vue || c.trouvee) { g.font = `${Math.round(Math.min(C, CH) * 0.45)}px sans-serif`; g.fillText(c.s, x + C / 2, y + CH / 2 + 4); }
      else { g.fillStyle = "#8FCBFF"; g.font = "800 26px sans-serif"; g.fillText("LIB", x + C / 2, y + CH / 2); }
    });
    g.textAlign = "start";
    g.fillStyle = "#EAF3FC";
    g.font = "700 16px sans-serif";
    g.fillText(`Coups : ${coups}`, 10, BANDE / 2 + 2);
  };
  const retourner = (i) => {
    const c = cartes[i];
    if (fini || verrou || !c || c.vue || c.trouvee) return;
    c.vue = true;
    ouvertes.push(c);
    if (ouvertes.length === 2) {
      coups++;
      const [a, b] = ouvertes;
      if (a.s === b.s) { a.trouvee = b.trouvee = true; ouvertes = []; }
      else { verrou = true; setTimeout(() => { a.vue = b.vue = false; ouvertes = []; verrou = false; dessin(); }, 700); }
    }
    dessin();
    if (cartes.every((x) => x.trouvee)) {
      fini = true;
      const duree = Math.round(performance.now() - debut);
      finir(Math.max(100, 1000 - 25 * Math.max(0, coups - 8) - 2 * Math.floor(duree / 1000)), duree);
    }
  };
  const clic = (e) => {
    const r = toile.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * N);
    const y = Math.floor((((e.clientY - r.top) / r.height) * toile.height - BANDE) / CH);
    if (x >= 0 && y >= 0 && x < N && y < N) retourner(y * N + x);
  };
  toile.addEventListener("pointerup", clic);
  dessin();
  return { arreter() { fini = true; toile.removeEventListener("pointerup", clic); } };
}

// Blocs : des pieces de 4 carres tombent ; une ligne pleine s'efface (100, 300, 500, 800 points pour 1 a 4 lignes).
function blocs(toile, finir) {
  const g = toile.getContext("2d");
  const L = 10;
  const H = 20;
  const T = toile.height / H;
  const X0 = (toile.width - L * T) / 2;
  const PIECES = [
    { c: "#22D3EE", f: [[0, 1], [1, 1], [2, 1], [3, 1]] }, { c: "#FBBF24", f: [[1, 0], [2, 0], [1, 1], [2, 1]] },
    { c: "#A78BFA", f: [[1, 0], [0, 1], [1, 1], [2, 1]] }, { c: "#34D399", f: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    { c: "#F87171", f: [[0, 0], [1, 0], [1, 1], [2, 1]] }, { c: "#2D9CF6", f: [[0, 0], [0, 1], [1, 1], [2, 1]] },
    { c: "#FB923C", f: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  ];
  const grille = Array.from({ length: H }, () => Array(L).fill(null));
  let piece = null;
  let score = 0;
  let lignes = 0;
  let fini = false;
  const debut = performance.now();
  const nouvelle = () => {
    const p = PIECES[Math.floor(Math.random() * PIECES.length)];
    piece = { c: p.c, f: p.f.map(([x, y]) => [x, y]), x: 3, y: 0 };
    if (!libre(piece.f, piece.x, piece.y)) { arreter(); finir(score, Math.round(performance.now() - debut)); }
  };
  const libre = (f, px, py) => f.every(([x, y]) => x + px >= 0 && x + px < L && y + py < H && (y + py < 0 || !grille[y + py][x + px]));
  const bouger = (dx, dy) => {
    if (fini || !piece) return false;
    if (!libre(piece.f, piece.x + dx, piece.y + dy)) return false;
    piece.x += dx;
    piece.y += dy;
    dessin();
    return true;
  };
  const tourner = () => {
    if (fini || !piece || piece.c === "#FBBF24") return;   // le carre ne tourne pas
    const f = piece.f.map(([x, y]) => [2 - y, x]);          // un quart de tour dans une boite 3 x 3 (4 x 4 pour la barre)
    for (const dx of [0, -1, 1, -2, 2]) if (libre(f, piece.x + dx, piece.y)) { piece.f = f; piece.x += dx; dessin(); return; }
  };
  const poser = () => {
    for (const [x, y] of piece.f) if (y + piece.y >= 0) grille[y + piece.y][x + piece.x] = piece.c;
    let n = 0;
    for (let y = H - 1; y >= 0; y--) {
      if (grille[y].every(Boolean)) { grille.splice(y, 1); grille.unshift(Array(L).fill(null)); n++; y++; }
    }
    lignes += n;
    score += [0, 100, 300, 500, 800][n];
    nouvelle();
  };
  const tomber = () => { if (!bouger(0, 1)) poser(); dessin(); };
  const dessin = () => {
    g.fillStyle = "#081527";
    g.fillRect(0, 0, toile.width, toile.height);
    g.strokeStyle = "rgba(143, 203, 255, 0.25)";
    g.strokeRect(X0 - 1, 0, L * T + 2, H * T);
    const carre = (x, y, c) => { g.fillStyle = c; g.fillRect(X0 + x * T + 1, y * T + 1, T - 2, T - 2); };
    grille.forEach((l, y) => l.forEach((c, x) => { if (c) carre(x, y, c); }));
    if (piece) for (const [x, y] of piece.f) if (y + piece.y >= 0) carre(x + piece.x, y + piece.y, piece.c);
    g.fillStyle = "#EAF3FC";
    g.font = "700 16px sans-serif";
    g.fillText(`Score ${score}`, 8, 20);
    g.fillText(`Lignes ${lignes}`, 8, 42);
  };
  const touches = (e) => {
    const k = e.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(k)) return;
    e.preventDefault();
    e.stopPropagation();
    if (k === "ArrowLeft") bouger(-1, 0);
    if (k === "ArrowRight") bouger(1, 0);
    if (k === "ArrowUp") tourner();
    if (k === "ArrowDown") tomber();
    if (k === " ") { while (bouger(0, 1)); poser(); dessin(); }
  };
  addEventListener("keydown", touches, true);
  // au doigt : glisser a gauche / droite / bas, toucher pour tourner
  let depart = null;
  const bas = (e) => { depart = { x: e.clientX, y: e.clientY }; };
  const haut = (e) => {
    if (!depart) return;
    const dx = e.clientX - depart.x;
    const dy = e.clientY - depart.y;
    depart = null;
    if (Math.hypot(dx, dy) < 15) return tourner();
    if (Math.abs(dx) > Math.abs(dy)) bouger(Math.sign(dx), 0);
    else if (dy > 0) { while (bouger(0, 1)); poser(); dessin(); }
  };
  toile.addEventListener("pointerdown", bas);
  toile.addEventListener("pointerup", haut);
  let minuteur = null;
  const cadence = () => { if (fini) return; tomber(); minuteur = setTimeout(cadence, Math.max(120, 600 - lignes * 20)); };
  function arreter() {
    if (fini) return;
    fini = true;
    clearTimeout(minuteur);
    removeEventListener("keydown", touches, true);
    toile.removeEventListener("pointerdown", bas);
    toile.removeEventListener("pointerup", haut);
  }
  nouvelle();
  dessin();
  minuteur = setTimeout(cadence, 600);
  return { arreter };
}
