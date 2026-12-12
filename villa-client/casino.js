// Le casino de Laté : machines a sous, roulette, des, pile ou face. Jeux d'argent VIRTUELS (l'argent du jeu est fictif).
// C'est le serveur qui tire au sort et qui paie (voir villa-serveur/ville-casino.js) ; ici on mise et on regarde tourner.
import * as Vie from "../lib/jeux/vie.js";
import { h } from "./interface.js";

const f = Vie.francs;
const MISES = [1000, 5000, 10000, 50000, 100000, 200000];
const SYMBOLES = ["🍒", "🍋", "🔔", "⭐", "💎", "7️⃣"];
const DES = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
const ROUGES = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const couleurNum = (n) => (n === 0 ? "#15803D" : ROUGES.has(n) ? "#DC2626" : "#111827");
const TITRES = { machine: "🎰 Machines à sous", roulette: "🎡 Roulette", des: "🎲 Table de dés", pile: "🪙 Pile ou face VIP" };

export function ouvrirCasino(m, jeu = "machine") {
  const vv = m.vieVille;
  const corps = h("div", { class: "casino comptoir" });
  let mise = 5000;
  let choix = jeu === "roulette" ? "rouge" : jeu === "des" ? "plus" : jeu === "pile" ? "pile" : "";
  let enCours = false;
  let resultat = null;
  let anim = null;
  const historique = [];
  const jouer = () => {
    if (enCours) return;
    if ((vv.vie?.argent || 0) < mise && !vv.vie?.admin) { m.ui.toast("💸 Pas assez d’argent pour cette mise."); return; }
    enCours = true;
    resultat = null;
    m.reseau.envoyer({ t: "vie", action: "casino-jouer", jeu, mise, choix });
    vv.ville?.casino3D?.lancer(jeu, m.controles?.pos);          // (M6 : les rouleaux / la bille tournent dans le lieu en attendant le serveur)
    // les rouleaux (ou les des) tournent en attendant la reponse du serveur
    let k = 0;
    clearInterval(anim);
    anim = setInterval(() => { k++; dessiner(true, k); }, 90);
    clearTimeout(jouer.garde);
    jouer.garde = setTimeout(() => { if (enCours) { enCours = false; clearInterval(anim); vv.ville?.casino3D?.annuler(); dessiner(); } }, 4000);
    dessiner(true, 0);
  };
  const recu = (msg) => {
    if (msg.jeu !== jeu) return;
    clearTimeout(jouer.garde);
    // M6 : dans le lieu, les rouleaux (ou la bille) s'arretent sur le tirage du serveur : le panneau attend la fin du mouvement pour montrer le resultat
    const duree = vv.ville?.casino3D?.arreter(jeu, msg, m.controles?.pos) || 0;
    // un petit suspense : on laisse tourner 700 ms (ou la duree du mouvement 3D) avant de montrer le resultat
    setTimeout(() => {
      clearInterval(anim);
      enCours = false;
      resultat = msg;
      if (jeu === "roulette") { historique.unshift(msg.numero); historique.length = Math.min(historique.length, 10); }
      if (msg.gain > 0) vv.son?.("niveau"); else vv.son?.("caisse");
      dessiner();
    }, Math.max(700, duree));
  };
  const dessiner = (tourne = false, k = 0) => {
    const argent = vv.vie?.argent || 0;
    const aff = h("div", { class: "table-casino" });
    if (jeu === "machine") {
      const r = tourne ? [0, 1, 2].map((i) => SYMBOLES[(k * (i + 2) + i * 3) % SYMBOLES.length]) : (resultat?.rouleaux || ["🍒", "🍋", "🔔"]);
      aff.append(h("div", { class: "rouleaux" }, ...r.map((s) => h("span", { class: `rouleau${tourne ? " tourne" : ""}`, texte: s }))));
      aff.append(h("p", { class: "note", texte: "Trois symboles identiques : 🍒×6 🍋×10 🔔×18 ⭐×35 💎×70 7️⃣×180 · deux 🍒 : ×1,8" }));
    } else if (jeu === "roulette") {
      const n = tourne ? Math.floor(Math.random() * 37) : resultat?.numero;
      aff.append(h("div", { class: "bille" }, h("span", { class: "num-roulette", style: { background: n === undefined ? "#334155" : couleurNum(n) }, texte: n === undefined ? "?" : String(n) })));
      aff.append(h("div", { class: "histo-roulette" }, ...historique.map((x) => h("i", { style: { background: couleurNum(x) }, texte: String(x) }))));
      const bouton = (id, texte, extra = "") => h("button", { class: `puce-rayon${choix === id ? " actif" : ""}`, type: "button", texte, title: extra, onclick: () => { choix = id; dessiner(); } });
      aff.append(h("div", { class: "rayons" }, bouton("rouge", "🔴 Rouge ×2"), bouton("noir", "⚫ Noir ×2"), bouton("pair", "Pair ×2"), bouton("impair", "Impair ×2"), bouton("manque", "1-18 ×2"), bouton("passe", "19-36 ×2"), bouton("d1", "1-12 ×3"), bouton("d2", "13-24 ×3"), bouton("d3", "25-36 ×3")));
      const champ = h("input", { type: "number", min: "0", max: "36", placeholder: "Numéro plein (0-36) ×36", "aria-label": "Numéro plein", value: /^\d+$/.test(choix) ? choix : "", oninput: (e) => { const v = e.target.value; if (v !== "" && Number(v) >= 0 && Number(v) <= 36) choix = String(Math.floor(Number(v))); } });
      aff.append(champ);
    } else if (jeu === "des") {
      const d = tourne ? [(k * 3) % 6, (k * 5 + 2) % 6] : (resultat?.des || [1, 2]).map((x) => x - 1);
      aff.append(h("div", { class: "des" }, ...d.map((x) => h("span", { class: `de${tourne ? " tourne" : ""}`, texte: DES[x] }))));
      if (resultat && !tourne) aff.append(h("p", { class: "gros", texte: `Total : ${resultat.somme}` }));
      aff.append(h("div", { class: "rayons" }, ...[["moins", "Moins de 7 ×2,2"], ["sept", "Exactement 7 ×5,5"], ["plus", "Plus de 7 ×2,2"]].map(([id, t]) => h("button", { class: `puce-rayon${choix === id ? " actif" : ""}`, type: "button", texte: t, onclick: () => { choix = id; dessiner(); } }))));
    } else {
      aff.append(h("div", { class: "piece" }, h("span", { class: `pile${tourne ? " tourne" : ""}`, texte: tourne ? (k % 2 ? "🪙" : "💰") : resultat ? (resultat.pile ? "🪙 PILE" : "👑 FACE") : "🪙" })));
      aff.append(h("div", { class: "rayons" }, ...[["pile", "🪙 Pile ×1,94"], ["face", "👑 Face ×1,94"]].map(([id, t]) => h("button", { class: `puce-rayon${choix === id ? " actif" : ""}`, type: "button", texte: t, onclick: () => { choix = id; dessiner(); } }))));
    }
    corps.replaceChildren(
      h("p", { class: "note", texte: `Votre argent : ${f(argent)}` }),
      aff,
      resultat && !tourne ? h("p", { class: resultat.gain > 0 ? "succes gros" : "alerte", texte: resultat.gain > 0 ? `🎉 Gagné : +${f(resultat.gain)} (net ${resultat.net >= 0 ? "+" : ""}${f(resultat.net)})` : `Perdu : −${f(resultat.mise)}` }) : "",
      h("div", { class: "rayons" }, ...MISES.map((x) => h("button", { class: `puce-rayon${mise === x ? " actif" : ""}`, type: "button", texte: f(x), onclick: () => { mise = x; dessiner(); } }))),
      h("button", { class: "b b-or gros-bouton", type: "button", disabled: enCours ? true : undefined, texte: enCours ? "…" : jeu === "machine" ? `🎰 Lancer (${f(mise)})` : `Miser ${f(mise)}`, onclick: jouer }),
      h("p", { class: "note", texte: "Jeux d’argent VIRTUELS : l’argent du jeu est fictif, rien n’a de valeur réelle. Jouez pour le plaisir, avec modération." }));
  };
  dessiner();
  vv.panneauCasino = recu;
  vv.redessiner = () => { if (!enCours) dessiner(); };
  m.ui.ouvrirPanneau(TITRES[jeu] || "Casino Laté", corps, { onFermer: () => { clearInterval(anim); vv.ville?.casino3D?.annuler(); vv.panneauCasino = null; vv.redessiner = null; } });
}
