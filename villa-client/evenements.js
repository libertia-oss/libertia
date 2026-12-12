// Les applis du telephone liees a l'argent et aux evenements : Ways (virements), Courrier (les messages du President et
// leurs cadeaux), Idees (dire ce qu'il faut ameliorer : 500 000 F a la clef), Fete (la giga fete de l'espace Late).
// Le serveur decide et paie (voir villa-serveur/ville-evenements.js) ; ici on affiche.
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as E from "../lib/jeux/evenements.js";
import { h } from "./interface.js";

const f = Vie.francs;
const envoyer = (m, msg) => m.reseau.envoyer({ t: "vie", ...msg });
const quand = (t) => new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const copier = (m, texte, quoi) => { try { navigator.clipboard?.writeText(texte); } catch { /* pas de presse-papiers */ } m.ui.toast(`📋 ${quoi} copié`, texte, 2200); };

// ---------------------------------------------------------------- les messages du serveur
export function recevoir(m, msg) {
  const vv = m.vieVille;
  switch (msg.t) {
    case "president":
      m.ui.banniere(`🏆 ${msg.titre}`, `${msg.texte}${msg.argent ? ` · +${f(msg.argent)}` : ""}`, { dore: true, duree: 14000 });
      vv.son?.("niveau");
      vv.panneauCourrier?.();
      break;
    case "fete": {
      const avant = vv.fete?.phase;
      vv.fete = msg;
      vv.panneauFete?.();
      if (msg.phase === "ouvert" && avant !== "ouvert") m.ui.banniere(`🎉 ${msg.nom}`, `Les portes sont ouvertes : casino, île, bars… Entrée libre ce soir. À 20 h : ${f(msg.prime)} offerts à chaque personne présente !`, { dore: true, duree: 12000 });
      else if (msg.phase === "encours" && avant !== "encours") m.ui.banniere(`🎆 ${msg.nom} : c’est parti !`, `${f(msg.prime)} offerts à chaque personne présente au casino Laté ou sur l’île Laté.`, { dore: true, duree: 12000 });
      else if (msg.phase === "avant" && !avant) setTimeout(() => m.ui.banniere(`🎉 Ce soir, 20 h : ${msg.nom}`, `${f(msg.prime)} offerts à chaque personne présente · casino Laté et île Laté · téléphone > Fête`, { dore: true, duree: 10000 }), 4000);
      break;
    }
    case "virement-cible":
      vv.cibleVirement = msg;
      vv.panneauWays?.();
      break;
    case "idee-ok":
      m.ui.toast("💡 Merci pour votre idée !", msg.prime ? `+${f(msg.prime)} offerts par le Président` : "Elle est bien arrivée.", 4500);
      vv.panneauIdees?.(true);
      break;
    case "idees":
      vv.idees = msg.liste;
      vv.panneauIdees?.();
      break;
    default:
  }
}

// ---------------------------------------------------------------- Ways et virements
export function ouvrirWays(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "ways comptoir" });
  let canal = "ways";
  let numero = "";
  let montant = "";
  let note = "";
  vv.cibleVirement = null;
  const dessiner = () => {
    const vie = vv.vie || {};
    const C = E.CANAUX[canal];
    const cible = vv.cibleVirement;
    const champNumero = h("input", { type: "text", inputmode: "text", placeholder: canal === "ways" ? "07 10 00 00 07" : "CI93 TREI 000007 76", value: numero, "aria-label": "Numéro du destinataire", oninput: (e) => { numero = e.target.value; vv.cibleVirement = null; } });
    // le bouton « Envoyer » suit le montant tape (le panneau ne se redessine pas pendant la saisie) et lit le montant au clic
    let boutonEnvoyer = null;
    const libelleEnvoyer = () => {
      const n = Vie.versFcfa(Number(montant) || 0);
      const fr = E.fraisVirement(canal, n);
      return `Envoyer ${n >= 100 ? f(n) : "…"}${fr && n >= 100 ? ` (+${f(fr)} de frais)` : ""}`;
    };
    const champMontant = h("input", { type: "number", min: "0", placeholder: `Montant (${Vie.symboleMonnaie()})`, value: montant, "aria-label": "Montant", oninput: (e) => {
      montant = e.target.value;
      if (boutonEnvoyer) { boutonEnvoyer.textContent = libelleEnvoyer(); boutonEnvoyer.disabled = Vie.versFcfa(Number(montant) || 0) < 100; }
    } });
    const champNote = h("input", { type: "text", maxlength: "40", placeholder: "Un petit mot (facultatif)", value: note, "aria-label": "Message", oninput: (e) => { note = e.target.value; } });
    const m1 = Vie.versFcfa(Number(montant) || 0);
    const amis = vie.amis || [];
    const presents = [...m.joueurs.values()];
    const contacts = [...new Map([...amis.map((a) => [a.id, { id: a.id, nom: a.nom, ami: true, en: a.en }]), ...presents.map((j) => [j.id, { id: j.id, nom: j.nom, en: true }])]).values()].slice(0, 12);
    corps.replaceChildren(
      h("div", { class: "carte-ways" },
        h("div", {}, h("small", { texte: "Mon numéro Ways" }), h("b", { texte: E.numeroWays(m.moi.id) }), h("button", { class: "b", type: "button", texte: "📋", title: "Copier", onclick: () => copier(m, E.numeroWays(m.moi.id), "Numéro Ways") })),
        h("div", {}, h("small", { texte: "Mon compte bancaire" }), h("b", { texte: E.compteBancaire(m.moi.id) }), h("button", { class: "b", type: "button", texte: "📋", title: "Copier", onclick: () => copier(m, E.compteBancaire(m.moi.id), "Compte") })),
        h("p", { class: "note", texte: `Solde : ${f(vie.argent || 0)}` })),
      h("div", { class: "rayons" }, ...Object.entries(E.CANAUX).map(([k, c]) => h("button", { class: `puce-rayon${canal === k ? " actif" : ""}`, type: "button", texte: `${c.emoji} ${c.nom}`, onclick: () => { canal = k; vv.cibleVirement = null; dessiner(); } }))),
      h("p", { class: "note", texte: `${C.nom} : ${C.max >= 1e11 ? "la somme que vous voulez (selon votre solde)" : `jusqu’à ${f(C.max)} par envoi, ${f(C.jour)} par jour`}, frais ${(C.frais * 100).toFixed(1).replace(".0", "").replace(".", ",")} %.` }),
      contacts.length ? h("div", { class: "contacts" }, h("small", { texte: "Contacts :" }), ...contacts.map((c) => h("button", { class: "b", type: "button", texte: `${c.ami ? "👥 " : ""}${c.nom}`, onclick: () => { numero = canal === "ways" ? E.numeroWays(c.id) : E.compteBancaire(c.id); vv.cibleVirement = null; dessiner(); } }))) : "",
      champNumero, champMontant, champNote,
      cible?.ok
        ? h("div", { class: "cible-ok" }, h("b", { texte: `✅ ${cible.nom}` }),
          (boutonEnvoyer = h("button", { class: "b b-or", type: "button", texte: libelleEnvoyer(), disabled: m1 < 100 ? true : undefined, onclick: () => {
            const n = Vie.versFcfa(Number(champMontant.value || montant) || 0);
            if (n < 100) { m.ui.toast("📲 Ways", "Indiquez un montant d’au moins 100 F.", 2500); return; }
            envoyer(m, { action: "virement", canal, numero: cible.numero || numero, montant: n, note: champNote.value || note });
            montant = ""; note = ""; vv.cibleVirement = null; dessiner();
          } })))
        : h("div", { class: "rangee" },
          h("button", { class: "b b-plein", type: "button", texte: "🔎 Vérifier le destinataire", onclick: () => envoyer(m, { action: "virement-chercher", numero }) }),
          cible && !cible.ok ? h("small", { class: "alerte", texte: "Numéro inconnu : vérifiez-le." }) : ""),
      h("h4", { texte: "Derniers mouvements" }),
      (vie.virements || []).length ? h("ul", { class: "articles" }, ...vie.virements.map((x) => h("li", {},
        h("span", { texte: `${x.sens === "entrant" ? "⬇️ de" : "⬆️ à"} ${x.avec}${x.note ? ` · « ${x.note} »` : ""}` }),
        h("b", { texte: `${x.sens === "entrant" ? "+" : "−"}${f(x.montant)}` }),
        h("small", { texte: `${E.CANAUX[x.canal]?.nom || ""} · ${quand(x.quand)}` }))))
        : h("p", { class: "note", texte: "Aucun mouvement pour l’instant." }));
  };
  dessiner();
  vv.panneauWays = dessiner;
  vv.redessiner = () => { if (!corps.contains(document.activeElement) || document.activeElement.tagName === "BUTTON") dessiner(); };   // pas pendant qu'on tape
  m.ui.ouvrirPanneau("📲 Ways · virements", corps, { onFermer: () => { vv.panneauWays = null; vv.redessiner = null; } });
}

// ---------------------------------------------------------------- le courrier du President
export function ouvrirCourrier(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "courrier comptoir" });
  const dessiner = () => {
    const liste = vv.vie?.courrier || [];
    corps.replaceChildren(
      liste.length ? h("ul", { class: "articles" }, ...liste.map((c) => h("li", { class: c.lu ? "" : "non-lu" },
        h("b", { texte: `${c.lu ? "" : "🔴 "}${c.titre}` }),
        h("small", { texte: `${c.de} · ${quand(c.quand)}` }),
        h("p", { texte: c.texte }),
        c.argent ? h("b", { class: "gain", texte: `+${f(c.argent)}` }) : "")))
        : h("p", { class: "note", texte: "Aucun message pour l’instant. Le Président récompense les numéros 1, les membres assidus, ceux qui prennent un emploi et ceux qui donnent des idées." }));
  };
  dessiner();
  vv.panneauCourrier = dessiner;
  if ((vv.vie?.nonLus || 0) > 0) envoyer(m, { action: "courrier-lu" });
  m.ui.ouvrirPanneau("✉️ Courrier du Président", corps, { onFermer: () => { vv.panneauCourrier = null; } });
}

// ---------------------------------------------------------------- les idees
export function ouvrirIdees(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "idees comptoir" });
  let categorie = E.IDEE.categories[0];
  let texte = "";
  const dessiner = (envoye = false) => {
    const admin = vv.vie?.admin;
    const compteur = h("small", { texte: `${texte.length}/${E.IDEE.maxCar} (au moins ${E.IDEE.minCar})` });
    const zone = h("textarea", { rows: "5", maxlength: String(E.IDEE.maxCar), placeholder: "Qu’est-ce qui serait à améliorer dans le jeu ? Un bug, une idée, un lieu, un métier… Expliquez-nous avec vos mots.", "aria-label": "Votre remarque", oninput: (e) => { texte = e.target.value; compteur.textContent = `${texte.length}/${E.IDEE.maxCar} (au moins ${E.IDEE.minCar})`; } });
    zone.value = texte;
    corps.replaceChildren(
      h("p", { class: "note", texte: `💡 Dites-nous ce qu’il faut améliorer : pour votre première remarque utile, le Président vous offre ${f(E.IDEE.prime)} !` }),
      envoye ? h("p", { class: "succes", texte: "✅ Remarque envoyée, merci !" }) : "",
      h("select", { "aria-label": "Catégorie", onchange: (e) => { categorie = e.target.value; } }, ...E.IDEE.categories.map((c) => h("option", { value: c, texte: c, selected: c === categorie ? true : undefined }))),
      zone, compteur,
      h("button", { class: "b b-plein", type: "button", texte: "Envoyer ma remarque", onclick: () => { envoyer(m, { action: "idee-envoyer", categorie, texte }); texte = ""; } }),
      admin ? h("button", { class: "b", type: "button", texte: "📥 Lire les remarques reçues (admin)", onclick: () => envoyer(m, { action: "idee-liste" }) }) : "",
      admin && vv.idees ? h("ul", { class: "articles" }, ...vv.idees.map((x) => h("li", {}, h("b", { texte: `${x.categorie} · ${x.nom}` }), h("small", { texte: quand(x.quand) }), h("p", { texte: x.texte })))) : "");
  };
  dessiner();
  vv.panneauIdees = dessiner;
  m.ui.ouvrirPanneau("💡 Idées et remarques", corps, { onFermer: () => { vv.panneauIdees = null; } });
}

// ---------------------------------------------------------------- la giga fete
export function ouvrirFete(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "fete comptoir" });
  const dessiner = () => {
    const fete = vv.fete || { phase: E.phaseFete(), debut: E.FETE.debut, fin: E.FETE.fin, prime: E.FETE.prime, nom: E.FETE.nom };
    const reste = fete.debut - Date.now();
    const h2 = Math.max(0, Math.floor(reste / 3600000)); const mn = Math.max(0, Math.floor((reste % 3600000) / 60000));
    const etat = fete.phase === "finie" ? "La fête est terminée : à bientôt pour la prochaine !" : fete.phase === "encours" ? "🎆 C’EST EN COURS : allez vite au casino Laté ou sur l’île Laté !" : fete.phase === "ouvert" ? "🎉 Les portes sont ouvertes !" : `⏳ Dans ${h2} h ${String(mn).padStart(2, "0")} (20 h)`;
    const L = V.lieu("late");
    corps.replaceChildren(
      h("h3", { texte: `🎆 ${fete.nom}` }),
      h("p", { class: "gros", texte: etat }),
      h("p", { texte: `Ce soir, 20 h : ${f(fete.prime)} offerts à chaque personne présente (une seule fois). Casino, bars, jeux d’argent virtuels, piste de danse, et la fête continue sur l’île Laté.` }),
      h("p", { class: "note", texte: "Entrée libre ce soir (d’habitude, l’espace Laté demande au moins 1 000 000 F sur son compte). Un événement rare : il y en aura d’autres, pour se faire de l’argent !" }),
      h("div", { class: "rangee" },
        h("button", { class: "b b-plein", type: "button", texte: "📍 Repère : casino Laté", onclick: () => { m.ui.fermerPanneau(); vv.poserRepere?.(L.entree.x, L.entree.z, "Casino Laté"); } }),
        h("button", { class: "b", type: "button", texte: "🗺️ Ouvrir la grande carte", onclick: () => { m.ui.fermerPanneau(); vv.ouvrirCarte?.(); } })));
  };
  dessiner();
  const minuteur = setInterval(dessiner, 15000);
  vv.panneauFete = dessiner;
  envoyer(m, { action: "fete-info" });
  m.ui.ouvrirPanneau("🎆 Giga fête", corps, { onFermer: () => { clearInterval(minuteur); vv.panneauFete = null; } });
}
