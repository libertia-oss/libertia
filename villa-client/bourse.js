// L'appli BOURSE du telephone : marche, chandeliers, ordres (au marche ou a cours limite), portefeuille, ordres en attente,
// historique, actualites, et le mode ECOLE (lecons, quiz, compte d'entrainement sans risque). Les cours, les frais, les
// dividendes et l'execution des ordres sont decides par le serveur (villa-serveur/ville-bourse.js) ; ici on affiche et on envoie.
import { nomVilleActive as NV } from "./ville-active.js";
import * as Vie from "../lib/jeux/vie.js";
import { h } from "./interface.js";
import { tuto } from "./metiers.js";

const f = Vie.francs;
const pct = (x) => `${x >= 0 ? "▲ +" : "▼ "}${(x * 100).toFixed(1)} %`;
const duree = (ms) => (ms >= 3600000 ? `${Math.floor(ms / 3600000)} h ${String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0")}` : ms >= 60000 ? `${Math.floor(ms / 60000)} min` : "à l’instant");
const PAS = [[10, "5 min"], [60, "30 min"], [240, "2 h"], [2880, "1 jour"]];

// une courbe simple (SVG)
function courbe(valeurs, large = 160, haut = 44) {
  const mn = Math.min(...valeurs); const mx = Math.max(...valeurs); const e = mx - mn || 1;
  const pts = valeurs.map((v, i) => `${(i / (valeurs.length - 1)) * large},${haut - 3 - ((v - mn) / e) * (haut - 6)}`).join(" ");
  const c = valeurs[valeurs.length - 1] >= valeurs[0] ? "#22C55E" : "#EF4444";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${large} ${haut}" width="${large}" height="${haut}"><polyline points="${pts}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  return h("img", { class: "courbe", src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, alt: "", width: large, height: haut });
}
// des chandeliers (SVG) : vert = la bougie a monte (cloture > ouverture), rouge = elle a baisse
function chandeliers(bougies, large = 320, haut = 150) {
  if (!bougies?.length) return h("p", { class: "note", texte: "Chargement des bougies…" });
  const mn = Math.min(...bougies.map((b) => b.b)); const mx = Math.max(...bougies.map((b) => b.h)); const e = mx - mn || 1;
  const y = (v) => 4 + (1 - (v - mn) / e) * (haut - 8);
  const w = large / bougies.length;
  const corps = bougies.map((b, i) => {
    const x = i * w + w / 2; const c = b.c >= b.o ? "#22C55E" : "#EF4444";
    const haut1 = y(Math.max(b.o, b.c)); const bas1 = y(Math.min(b.o, b.c));
    return `<line x1="${x}" x2="${x}" y1="${y(b.h)}" y2="${y(b.b)}" stroke="${c}" stroke-width="1"/><rect x="${x - w * 0.32}" y="${haut1}" width="${w * 0.64}" height="${Math.max(1.5, bas1 - haut1)}" fill="${c}"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${large} ${haut}" width="100%" height="${haut}" preserveAspectRatio="none"><rect width="${large}" height="${haut}" fill="rgba(0,0,0,0.25)"/>${corps}</svg>`;
  return h("img", { class: "chandeliers", src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, alt: "Graphique en chandeliers", style: `width:100%;height:${haut}px` });
}

export function ouvrirBourse(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "bourse" });
  const envoyer = (msg) => m.reseau.envoyer({ t: "vie", mode: ecole ? "ecole" : undefined, ...msg });
  let ecole = false;
  let onglet = "marche";
  let choisi = "banque";
  let quantite = 10;
  let pas = 60;
  let typeOrdre = "marche";
  let limite = "";
  const demandeBougies = () => envoyer({ action: "bourse-bougies", id: choisi, pas });
  const dessiner = () => {
    const vie = vv.vie || {};
    const b = vv.bourse;
    if (!b?.prix) { corps.replaceChildren(h("p", { class: "note", texte: "Ouverture de la bourse…" })); return; }
    if (!b.actifs.some((a) => a.id === choisi)) choisi = b.actifs[0].id;
    const A = b.actifs.find((a) => a.id === choisi);
    const prix = b.prix[choisi];
    const port = b.portefeuille || {};
    const p = port[choisi];
    const valeur = Object.entries(port).reduce((a, [id, x]) => a + (b.prix[id] || 0) * x.n, 0);
    const latent = Object.entries(port).reduce((a, [id, x]) => a + ((b.prix[id] || 0) - x.cout) * x.n, 0);
    const bg = vv.bourseAnnexes?.bougies;
    const lecon = vv.bourseAnnexes?.lecon;
    const quiz = vv.bourseAnnexes?.quiz;
    const fr = b.frais;
    const unOrdre = typeOrdre === "limite";
    const lim = Vie.versFcfa(Number(limite) || 0);
    const estime = unOrdre ? (lim || prix) : prix;
    const entete = [
      h("p", { class: "note", texte: "🎮 Ici on joue UNIQUEMENT avec l’argent du jeu (les F) : jamais de vrai argent, et rien ne se retire en vrai. C’est un terrain de jeu pour apprendre." }),
      tuto("bourse2", "C’est quoi, la bourse ? (30 secondes)", [
        "🛒 Tu achètes des petits bouts de sociétés (inventées !). Si la société cartonne, ton bout vaut plus cher : tu revends et tu empoches la différence. Si elle rame, tu perds.",
        `⚡ Au marché : tout de suite, au prix du moment (frais ${(fr.marche * 100).toFixed(1)} % + un petit écart). À cours limité : tu fixes TON prix et l’ordre patiente jusqu’à 24 h, même si tu dors (frais ${(fr.limite * 100).toFixed(1)} %). Malin pour acheter quand ça baisse !`,
        `📰 Les actualités font bouger les cours… mais une rumeur ment une fois sur deux ! 🏚️ Les jeunes pousses peuvent faire faillite : 100 % de perte. Diversifie, et passe par l’École 🎓 pour gagner des sous en apprenant. (Impôt ${Math.round(fr.impot * 100)} % sur les gains.)`,
      ]),
      b.krach > 0 ? h("p", { class: "note", texte: "📉 KRACH EN COURS : les cours s’effondrent (l’or et les obligations tiennent bon). Ça remonte en une ou deux heures : garde ton sang-froid !" }) : "",
      h("div", { class: "rayons" },
        h("button", { class: `puce-rayon${!ecole ? " actif" : ""}`, type: "button", texte: "💰 Compte réel", onclick: () => { ecole = false; vv.bourse = null; dessiner(); envoyer({ action: "bourse-liste" }); } }),
        h("button", { class: `puce-rayon${ecole ? " actif" : ""}`, type: "button", texte: "🎓 Mode école (pour s’entraîner)", onclick: () => { ecole = true; vv.bourse = null; dessiner(); envoyer({ action: "bourse-liste" }); } })),
      h("p", { class: "note", texte: ecole ? `🎓 Entraînement : ${f(b.argent)} d’entraînement · portefeuille ${f(valeur)} · gains d’entraînement ${f(b.pnl)}. Aucun risque : c’est juste pour apprendre !` : `Argent : ${f(vie.argent || 0)}${b.reserve ? ` (+ ${f(b.reserve)} bloqués dans des ordres)` : ""} · Portefeuille : ${f(valeur)} (${latent >= 0 ? "+" : "−"}${f(Math.abs(Math.round(latent)))} latent) · Gains réalisés : ${f(b.pnl)}` }),
      h("div", { class: "rayons" }, ...[["marche", "📊 Marché"], ["portefeuille", "💼 Portefeuille"], ["ordres", `📋 Ordres (${b.ordres.length})`], ["histo", "🧾 Historique"], ["actus", "📰 Actualités"], ["ecole", "🎓 École"]].map(([id, nom]) => h("button", { class: `puce-rayon${onglet === id ? " actif" : ""}`, type: "button", texte: nom, onclick: () => { onglet = id; if (id === "marche") demandeBougies(); dessiner(); } }))),
    ];
    let contenu;
    if (onglet === "marche") {
      const dernier = b.dividende;
      contenu = [
        h("div", { class: "rayons" }, ...b.actifs.filter((a) => a.cote).map((a) => h("button", { class: `puce-rayon${a.id === choisi ? " actif" : ""}`, type: "button", texte: `${a.emoji} ${a.nom.split(" (")[0]}`, onclick: () => { choisi = a.id; demandeBougies(); dessiner(); } }))),
        h("section", { class: "carte-emploi cours-detail" },
          h("b", { texte: `${A.emoji} ${A.nom}` }),
          h("small", { texte: `${A.cat}${A.rendement ? ` · dividende ≈ ${(A.rendement * 100).toFixed(2)} % toutes les 2 h` : " · pas de dividende"}` }),
          A.faillite ? h("p", { class: "note", texte: "🏚️ Cette société a fait FAILLITE : ses actions ne valent plus rien." }) : "",
          h("div", { class: "prix-ligne" }, h("span", { class: "gros-prix", texte: f(prix) }), h("span", { class: b.variations[choisi] >= 0 ? "hausse" : "baisse", texte: `${pct(b.variations[choisi])} en 1 h` })),
          h("div", { class: "rangee" }, ...PAS.map(([n, nom]) => h("button", { class: `b${pas === n ? " b-plein" : ""}`, type: "button", texte: nom, onclick: () => { pas = n; demandeBougies(); dessiner(); } }))),
          bg && bg.id === choisi && bg.pas === pas ? chandeliers(bg.bougies) : courbe(b.courbes[choisi], 300, 90),
          h("small", { texte: `Détenu : ${p?.n || 0}${p ? ` · prix de revient ${f(p.cout)} · ${(prix - p.cout) * p.n >= 0 ? "gain" : "perte"} latent${(prix - p.cout) * p.n >= 0 ? "" : "e"} ${f(Math.abs((prix - p.cout) * p.n))}` : ""}` }),
          h("div", { class: "rangee" }, ...[1, 10, 50, 100, 1000].map((n) => h("button", { class: `b${quantite === n ? " b-plein" : ""}`, type: "button", texte: `×${n}`, onclick: () => { quantite = n; dessiner(); } }))),
          h("div", { class: "rangee" },
            h("button", { class: `b${!unOrdre ? " b-plein" : ""}`, type: "button", texte: "Au marché", onclick: () => { typeOrdre = "marche"; dessiner(); } }),
            h("button", { class: `b${unOrdre ? " b-plein" : ""}`, type: "button", texte: "À cours limité", onclick: () => { typeOrdre = "limite"; dessiner(); } }),
            unOrdre ? h("input", { type: "number", min: "0", placeholder: `Cours limite (ex. ${Vie.localDe(prix)})`, value: limite, "aria-label": "Cours limite", oninput: (e) => { limite = e.target.value; } }) : ""),
          h("small", { texte: unOrdre ? "Achat : exécuté dès que le cours est ≤ ta limite (l’argent est bloqué). Vente : dès que le cours est ≥ ta limite (les actions sont bloquées)." : `Estimation : ${f(Math.round(estime * quantite))} + frais ${f(Math.round(estime * quantite * fr.marche))} + écart de marché.` }),
          h("div", { class: "rangee" },
            h("button", { class: "b b-plein", type: "button", texte: `Acheter ×${quantite}`, disabled: A.faillite || !A.cote ? true : undefined, onclick: () => envoyer({ action: "bourse-acheter", id: choisi, n: quantite, ordre: typeOrdre, limite: lim }) }),
            h("button", { class: "b", type: "button", texte: `Vendre ×${Math.min(quantite, p ? p.n - (p.res || 0) : 0) || quantite}`, disabled: !p ? true : undefined, onclick: () => envoyer({ action: "bourse-vendre", id: choisi, n: quantite, ordre: typeOrdre, limite: lim }) }),
            h("button", { class: "b", type: "button", texte: "Tout vendre", disabled: !p ? true : undefined, onclick: () => envoyer({ action: "bourse-vendre", id: choisi, n: p.n - (p.res || 0), ordre: typeOrdre, limite: lim }) })),
          h("small", { texte: `Prochains dividendes dans ${duree(dernier.prochainDans)} (plafond ${f(dernier.plafondJour)} nets par jour).` })),
        h("h4", { texte: "📊 Le marché" }),
        h("ul", { class: "articles marche-cours" }, ...b.actifs.filter((a) => a.cote).map((a) => h("li", { onclick: () => { choisi = a.id; demandeBougies(); dessiner(); } },
          h("span", { texte: `${a.emoji} ${a.nom}` }), courbe(b.courbes[a.id].slice(-24), 70, 26), h("b", { texte: a.faillite ? "FAILLITE" : f(b.prix[a.id]) }), h("small", { class: b.variations[a.id] >= 0 ? "hausse" : "baisse", texte: pct(b.variations[a.id]) })))),
      ];
    } else if (onglet === "portefeuille") {
      const lignes = Object.entries(port);
      contenu = [lignes.length ? h("ul", { class: "articles" }, ...lignes.map(([id, x]) => {
        const a = b.actifs.find((y) => y.id === id) || { nom: id, emoji: "•" };
        const gain = ((b.prix[id] || 0) - x.cout) * x.n;
        return h("li", { onclick: () => { choisi = id; onglet = "marche"; demandeBougies(); dessiner(); } },
          h("span", { texte: `${a.emoji} ${a.nom} × ${x.n}${x.res ? ` (dont ${x.res} en ordre de vente)` : ""}` }),
          h("small", { texte: `revient ${f(x.cout)} · cours ${f(b.prix[id] || 0)}${a.faillite ? " · FAILLITE" : ""}` }),
          h("b", { class: gain >= 0 ? "hausse" : "baisse", texte: `${gain >= 0 ? "+" : "−"}${f(Math.abs(Math.round(gain)))}` }));
      })) : h("p", { class: "note", texte: "Portefeuille vide. Diversifie : ne mets pas tous tes œufs dans le même panier (le Fonds Soléra 5 le fait pour toi)." })];
    } else if (onglet === "ordres") {
      contenu = [b.ordres.length ? h("ul", { class: "articles" }, ...b.ordres.map((o) => {
        const a = b.actifs.find((y) => y.id === o.actif) || { nom: o.actif, emoji: "•" };
        return h("li", {}, h("span", { texte: `${o.sens === "achat" ? "🟢 Achat" : "🔴 Vente"} ${o.n} × ${a.emoji} ${a.nom}` }), h("small", { texte: `si cours ${o.sens === "achat" ? "≤" : "≥"} ${f(o.limite)} · cours actuel ${f(b.prix[o.actif] || 0)}${o.reserve ? ` · ${f(o.reserve)} bloqués` : ""}` }),
          h("button", { class: "b", type: "button", texte: "Annuler", onclick: () => envoyer({ action: "bourse-annuler", ordre: o.id }) }));
      })) : h("p", { class: "note", texte: "Aucun ordre en attente. Choisis « À cours limité » sur la fiche d’une société pour en poser un." })];
    } else if (onglet === "histo") {
      contenu = [b.histo.length ? h("ul", { class: "articles" }, ...b.histo.map((x) => {
        const a = b.actifs.find((y) => y.id === x.actif);
        const nom = a ? `${a.emoji} ${a.nom}` : x.actif || "";
        const quand = new Date(x.t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
        const texte = x.type === "dividende" ? `💶 Dividendes ${f(x.brut)} − impôt ${f(x.taxe)}` : x.type === "expire" ? `⌛ Ordre expiré ${x.sens} ${x.n} × ${nom}` : `${x.type === "achat" ? "🟢 Achat" : "🔴 Vente"} ${x.n} × ${nom} à ${f(x.prix)} (${x.mode})`;
        return h("li", {}, h("span", { texte }), h("small", { texte: `${quand}${x.frais ? ` · frais ${f(x.frais)}` : ""}${x.impot ? ` · impôt ${f(x.impot)}` : ""}` }), x.type === "vente" ? h("b", { class: x.gain >= 0 ? "hausse" : "baisse", texte: `${x.gain >= 0 ? "+" : "−"}${f(Math.abs(x.gain))}` }) : x.type === "dividende" ? h("b", { class: "hausse", texte: `+${f(x.montant)}` }) : "");
      })) : h("p", { class: "note", texte: "Aucune opération pour l’instant." })];
    } else if (onglet === "actus") {
      contenu = [h("p", { class: "note", texte: "Une dépêche officielle est juste 7 fois sur 10, une rumeur 5 fois sur 10 : quand elle est fausse, le cours va dans l’autre sens. Les frais mangent l’avantage de ceux qui courent après chaque titre." }),
        h("ul", { class: "articles" }, ...b.actus.map((n) => h("li", { onclick: () => { choisi = n.id; onglet = "marche"; demandeBougies(); dessiner(); } }, h("span", { texte: `${n.emoji} ${n.titre}` }), h("small", { texte: `${n.source} · il y a ${duree(n.il)}` }), h("b", { class: n.sens >= 0 ? "hausse" : "baisse", texte: n.sens >= 0 ? "▲" : "▼" }))))];
    } else {
      const E = b.ecoleEtat;
      const n = Object.keys(E.faites).length;
      contenu = [
        h("p", { class: "note", texte: `🎓 École de la bourse : ${n}/${E.lecons.length} leçons réussies. Chaque quiz réussi (2 bonnes réponses sur 3) rapporte ${f(E.recompense)} une seule fois ; le diplôme (les ${E.lecons.length} leçons) ${f(E.recompenseDiplome)}.${E.diplome ? " 🏅 Diplôme obtenu !" : ""}` }),
        lecon ? h("section", { class: "carte-emploi" },
          h("b", { texte: `${lecon.emoji} ${lecon.titre}` }),
          ...lecon.texte.map((t) => h("p", { texte: t })),
          h("h4", { texte: "Quiz" }),
          ...lecon.quiz.map((q, i) => h("div", {}, h("p", { texte: `${i + 1}. ${q.q}` }), ...q.r.map((r, k) => h("label", { class: "rangee" }, h("input", { type: "radio", name: `q${i}`, value: String(k) }), h("span", { texte: r }))))),
          h("div", { class: "rangee" },
            h("button", { class: "b b-plein", type: "button", texte: "Valider mes réponses", onclick: (e) => {
              const rep = lecon.quiz.map((_, i) => { const c = e.target.closest("section").querySelector(`input[name=q${i}]:checked`); return c ? Number(c.value) : -1; });
              envoyer({ action: "bourse-quiz", id: lecon.id, reponses: rep });
            } }),
            h("button", { class: "b", type: "button", texte: "Fermer la leçon", onclick: () => { vv.bourseAnnexes.lecon = null; vv.bourseAnnexes.quiz = null; dessiner(); } })),
          quiz && quiz.id === lecon.id ? h("p", { class: "note", texte: `Résultat : ${quiz.score}/3 — ${quiz.reussi ? "réussi" : "à retenter"}. Bonnes réponses : ${quiz.bonnes.map((k, i) => `${i + 1}→${lecon.quiz[i].r[k]}`).join(" · ")}` }) : "") : "",
        h("ul", { class: "articles" }, ...E.lecons.map((l) => h("li", { onclick: () => envoyer({ action: "bourse-lecon", id: l.id }) }, h("span", { texte: `${l.emoji} ${l.titre}` }), h("small", { texte: l.duree }), h("b", { texte: E.faites[l.id] !== undefined ? `✅ ${E.faites[l.id]}/3` : "À faire" })))),
        h("section", { class: "carte-emploi" }, h("b", { texte: "🧪 Compte d’entraînement" }), h("small", { texte: `${f(E.exo?.argent || 0)} d’entraînement · gains d’entraînement ${f(E.exo?.pnl || 0)}. Choisis « Mode école » plus haut pour t’exercer sans risque, avec les mêmes cours et les mêmes frais.` }),
          h("button", { class: "b", type: "button", texte: "Recommencer avec 1 000 000 F d’entraînement", onclick: () => { ecole = true; envoyer({ action: "bourse-exo-reset" }); } })),
      ];
    }
    corps.replaceChildren(...entete, ...contenu);
  };
  dessiner();
  envoyer({ action: "bourse-liste" });
  demandeBougies();
  vv.panneauBourse = dessiner;
  const tic = setInterval(() => envoyer({ action: "bourse-liste" }), 5000);
  m.ui.ouvrirPanneau(`📈 Bourse de ${NV()}`, corps, { large: true, onFermer: () => { clearInterval(tic); if (vv.panneauBourse === dessiner) vv.panneauBourse = null; } });
}
