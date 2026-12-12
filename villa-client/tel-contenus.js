// Les contenus des applis integrees du telephone qui ne sont pas assez grosses pour avoir leur fichier : amis, ici, garage,
// ma maison, police et appels. (Les autres : tel-messages.js, tel-carte.js, tel-banque.js, tel-reglages.js, tel-camera.js.)
import { nomVilleActive as NV } from "./ville-active.js";
import { sectionAmis, boutonsAmi, nbDemandes } from "./relations.js";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import { h } from "./interface.js";
import { appeler, journalAppels, etatAppel, raccrocherAppel, enregistrerVocal } from "./telephone.js";
import { ouvrirConversation, appMessages } from "./tel-messages.js";
import { appCarte } from "./tel-carte.js";
import { appBanque } from "./tel-banque.js";
import { appReglages } from "./tel-reglages.js";

const f = Vie.francs;

// retourne la fonction a appeler quand l'appli se ferme
export function contenuApp(os, corps, id) {
  const m = os.m;
  switch (id) {
    case "messages": return appMessages(os, corps);
    case "carte": return appCarte(os, corps);
    case "banque": return appBanque(os, corps);
    case "reglages": return appReglages(os, corps);
    case "appels": return appAppels(os, corps);
    case "amis": { m.relRedessiner = () => { if (corps.isConnected) { corps.replaceChildren(); remplirAmis(os, corps); } }; remplirAmis(os, corps); return () => { m.relRedessiner = null; }; }
    case "ici": remplirIci(os, corps); return null;
    case "garage": os.surVie = () => { corps.replaceChildren(); remplirGarage(os, corps); }; remplirGarage(os, corps); return () => { os.surVie = null; };
    case "maison": remplirMaison(os, corps); return null;
    case "police": m.vieVille.action.appPolice(corps); return null;
    default: return null;
  }
}

function remplirAmis(os, contenu) {
  const m = os.m;
  const v = m.vieVille?.vie;
  const amis = v?.amis || [];
  if (!m.rel) m.reseau.envoyer({ t: "vie", action: "rel-etat" });
  sectionAmis(m, contenu);
  contenu.append(h("h3", { texte: `Mes amis (${amis.length})` }));
  if (!amis.length) contenu.append(h("p", { class: "note", texte: "Approchez-vous de quelqu’un et touchez « Ajouter en ami ». Plus vous passez de temps ensemble, plus l’amitié grandit : Pote, Bon pote, puis vous pourrez choisir votre meilleur pote." }));
  for (const a of [...amis].sort((x, y) => Number(y.en) - Number(x.en) || y.points - x.points)) {
    const n = Vie.niveauAmitie(a.points);
    const meilleur = (v.meilleurs || []).some((b) => b.id === a.id);
    contenu.append(h("div", { class: "ami" },
      h("div", {}, h("b", { texte: `${a.en ? "🟢" : "⚪"} ${a.nom}${m.rel?.couple?.id === a.id ? " ❤️" : meilleur ? " 💛" : ""}` }), h("small", { texte: `${n.emoji} ${n.nom} · ${a.points} pts${a.faneur >= Vie.POTE_FANEUR_MIN ? " · 📚 pote faneur" : a.faneur ? ` · ${a.faneur} révisions ensemble` : ""}${a.ou ? ` · ${a.ou}` : ""}` })),
      h("div", { class: "rangee" },
        a.en ? h("button", { class: "b", type: "button", texte: "📞", title: "Appeler", onclick: () => appeler(m, a.id, a.nom) }) : "",
        a.en ? h("button", { class: "b", type: "button", texte: "💬", title: "Message", onclick: () => { ouvrirConversation(os, a.id, a.nom); } }) : "",
        ...boutonsAmi(m, a),
        h("button", { class: "b", type: "button", texte: "✕", title: "Retirer de mes amis", onclick: () => { if (confirm(`Retirer ${a.nom} de vos amis ?`)) m.reseau.envoyer({ t: "vie", action: "ami-retirer", a: a.id }); } }))));
  }
}

function remplirIci(os, contenu) {
  const m = os.m;
  const amis = m.vieVille?.vie?.amis || [];
  const c = m.controles.pos;
  const proches = [...m.joueurs.values()].map((j) => ({ j, d: Math.hypot(j.cible.x - c.x, j.cible.z - c.z) })).filter((x) => x.d < 40).sort((a, b) => a.d - b.d);
  contenu.append(h("h3", { texte: `Autour de moi (${proches.length})` }),
    h("p", { class: "note", texte: "Pas besoin de vous approcher : écrivez dans l’onglet « 📍 Ici » de la discussion, tous ceux qui sont à moins de 40 m le lisent. Ou écrivez en privé." }),
    h("p", { class: "rangee" }, h("button", { class: "b b-plein", type: "button", texte: "📍 Parler à tout le monde ici", onclick: () => { os.fermerTout(); m.ui.ouvrirOnglet("ici"); m.ui.basculerChat(true); m.ui.champ.focus(); } })));
  for (const { j, d } of proches) contenu.append(h("div", { class: "ami" }, h("b", { texte: `${j.nom} · ${Math.round(d)} m` }),
    h("div", { class: "rangee" },
      h("button", { class: "b", type: "button", texte: "💬", onclick: () => { ouvrirConversation(os, j.id, j.nom, j.couleur); } }),
      h("button", { class: "b", type: "button", texte: "📞", onclick: () => appeler(m, j.id, j.nom) }),
      amis.some((x) => x.id === j.id) ? "" : h("button", { class: "b", type: "button", texte: "➕", title: "Ajouter en ami", onclick: () => m.reseau.envoyer({ t: "vie", action: "ami-demande", a: j.id }) }))));
}

function remplirGarage(os, contenu) {
  const m = os.m;
  const v = m.vieVille?.vie;
  contenu.append(h("h3", { texte: "Mon garage" }));
  const liste = v?.vehicules || [];
  const vv = m.vieVille;
  const enVille = V.dansZone(m.controles.pos.x, m.controles.pos.z);
  if (!liste.length) contenu.append(h("p", { class: "note", texte: "Pas encore de véhicule. La concession Lagune Motors est sur le boulevard Giscard-d’Estaing (vélo dès 15 000 F). En attendant : vélos de location à la gare routière." }));
  // les garages (maisons et garages seuls) : voitures rangees, achat, revente
  {
    const gar = v?.garages;
    const nb = (gar?.mes || []).reduce((n, g) => n + g.rangees.length, 0);
    contenu.append(h("div", { class: "ami" }, h("b", { texte: `🅿️ Mes garages · ${nb} voiture(s) rangée(s)` }),
      h("button", { class: "b b-plein", type: "button", texte: "Ouvrir", onclick: () => { os.fermerTout(); vv?.garages?.menu(); } })));
  }
  // la voiture garee : ou elle est, la condamner ou l'ouvrir
  const g = vv?.maVoitureGaree?.();
  if (g && enVille) {
    const l = V.versLocal(g.x, g.z);
    const moi = V.versLocal(m.controles.pos.x, m.controles.pos.z);
    contenu.append(h("div", { class: "ami" },
      h("b", { texte: `${g.verrou ? "🔒" : "🔓"} Ma voiture garée · à ${Math.round(Math.hypot(l.x - moi.x, l.z - moi.z))} m` }),
      h("div", { class: "rangee" },
        h("button", { class: "b", type: "button", texte: "📍 Repère", onclick: () => { os.fermerTout(); vv.poserRepere(l.x, l.z, "Ma voiture"); } }),
        h("button", { class: "b", type: "button", texte: g.verrou ? "🔓 Ouvrir" : "🔒 Condamner", onclick: () => { m.reseau.envoyer({ t: "vie", action: "verrou", verrou: !g.verrou }); os.fermerTout(); } }))));
  }
  // les voitures volees : « voiture volée » tant que le voleur roule ; retrouvee abandonnee, on la reprend ; mise dans son garage, elle est perdue
  const volees = v?.volees || {};
  for (const [k, x] of Object.entries(volees)) {
    const d = Vie.VEHICULES[k];
    const retrouvee = [...(vv?.garees?.values() || [])].find((q) => q.proprio === m.moi.id && q.type === k);
    const lq = retrouvee ? V.versLocal(retrouvee.x, retrouvee.z) : null;
    contenu.append(h("div", { class: "ami volee" },
      h("div", {}, h("b", { texte: `🚨 Voiture volée : ${d?.emoji || "🚗"} ${d?.nom || k}` }),
        h("small", { texte: x.definitif ? `Volée par ${x.par} : elle est maintenant dans son garage. Rachetez-en une ou reprenez-la.` : retrouvee ? `Volée par ${x.par}, puis abandonnée : elle est retrouvée !` : `Volée par ${x.par} : elle est encore en fuite…` })),
      retrouvee && enVille ? h("button", { class: "b b-plein", type: "button", texte: "📍 La retrouver", onclick: () => { os.fermerTout(); vv.poserRepere(lq.x, lq.z, "Ma voiture volée"); } }) : "",
      !x.signale ? h("button", { class: "b", type: "button", texte: "🚨 Signaler à la police", onclick: () => { m.reseau.envoyer({ t: "vie", action: "signaler-vol", type: k }); os.fermerTout(); } }) : h("small", { texte: "🚔 Signalé à la police." }),
      v?.voleurs?.[k] && enVille ? h("button", { class: "b b-plein", type: "button", texte: `📍 Garage de ${v.voleurs[k].nom}`, onclick: () => { os.fermerTout(); vv.poserRepere(v.voleurs[k].x, v.voleurs[k].z, `Garage de ${v.voleurs[k].nom}`); } }) : ""));
  }
  for (const k of liste) {
    if (volees[k] && !volees[k].definitif) continue;
    const d = Vie.VEHICULES[k];
    const voiture = d?.sorte === "voiture";
    const rangeeDans = (v?.garages?.mes || []).find((g) => g.rangees.includes(k));
    if (rangeeDans) {
      contenu.append(h("div", { class: "ami" }, h("b", { texte: `${d?.emoji || "🚗"} ${d?.nom || k}` }), h("small", { texte: `🅿️ Rangée : ${rangeeDans.nom}` }),
        h("button", { class: "b", type: "button", texte: "📍 Repère", onclick: () => { os.fermerTout(); vv?.poserRepere(rangeeDans.x, rangeeDans.z, rangeeDans.nom); } })));
      continue;
    }
    contenu.append(h("div", { class: "ami" }, h("b", { texte: `${d?.emoji || "🚗"} ${d?.nom || k}` }),
      h("button", { class: "b b-plein", type: "button", texte: voiture ? "Appeler ici" : "Prendre", onclick: () => {
        os.fermerTout();
        if (voiture && enVille) m.reseau.envoyer({ t: "vie", action: "appeler-voiture", type: k });
        else m.vieVille?.conduire(k);
      } })));
  }
  // les prochains vehicules a debloquer (pour savoir qu'ils existent)
  const aVenir = Object.entries(Vie.VEHICULES).filter(([k, d]) => !d.cache && d.prix > 0 && !liste.includes(k) && (v?.niveau || 1) < d.niveau).sort((a, b) => a[1].niveau - b[1].niveau).slice(0, 4);
  if (aVenir.length) contenu.append(h("h4", { texte: "🔓 À débloquer" }), ...aVenir.map(([, d]) => h("div", { class: "ami" }, h("span", { texte: `${d.emoji} ${d.nom}` }), h("small", { texte: `niveau ${d.niveau} · ${f(d.prix)}` }))));
  if (enVille) {
    contenu.append(h("p", { class: "note", texte: "Une voiture non condamnée peut être volée par n’importe qui (et vous pouvez voler celles des autres !). Condamnez la vôtre : touche L près d’elle, le bouton ci-dessus, ou ci-dessous pour toujours le faire en descendant." }),
      h("button", { class: "b", type: "button", texte: vv?.autoVerrou ? "🔒 Toujours condamner en sortant : OUI" : "🔓 Toujours condamner en sortant : NON", onclick: () => {
        vv.autoVerrou = !vv.autoVerrou;
        try { localStorage.setItem("villa-verrou", vv.autoVerrou ? "1" : "0"); } catch { /* stockage bloque */ }
        os.fermerTout();
      } }));
  }
}

function remplirMaison(os, contenu) {
  const m = os.m;
  const v = m.vieVille?.vie;
  contenu.append(h("h3", { texte: "Ma maison" }));
  // l'administrateur a sa villa (la parcelle « pyo », face a la lagune) en plus d'une eventuelle parcelle
  const pid = v?.parcelle || (v?.admin ? "pyo" : null);
  if (!pid) contenu.append(h("p", { class: "note", texte: "Pas encore de parcelle. Choisissez un quartier (Lotissement Libertia, Palmiers, Flamboyants, Manguiers, Résidence de l’Institut Horizon, Cité Verte) et réclamez une parcelle libre : c’est gratuit." }));
  else contenu.append(h("p", { texte: pid === "pyo" ? "👑 La Villa du Président, face à la lagune." : `Parcelle ${pid}.` }));
  contenu.append(h("button", {
    class: "b b-plein", type: "button", texte: "Y aller", onclick: () => {
      const p = pid ? V.parcelle(pid) : V.lieu("lotissement");
      const cible = pid ? { x: (p.x0 + p.x1) / 2, z: p.z1 + (pid === "pyo" ? 5 : 2) } : p.entree;
      // (depuis la ville neuve : la maison est dans l'ancienne ville, on pose le repere et on le dit, sans marche automatique de plusieurs kilometres)
      if (m.vieVille?.dansVilleNeuve?.()) { os.fermerTout(); m.vieVille.poserRepere(cible.x, cible.z, "Ma maison (ancienne ville)"); m.ui.toast("🏠 Votre maison est dans l’ancienne ville", `De l’autre côté du pont : suivez le repère, ou prenez un taxi (« Aller à… »).`, 6000); }
      else if (V.dansZone(m.controles.pos.x, m.controles.pos.z)) { const g = V.versMonde(cible.x, cible.z); os.fermerTout(); m.controles.allerVers(g.x, g.z); }
      else m.vieVille?.allerEnVille(cible);
    },
  }));
}

// ---------------------------------------------------------------- l'appli Appels : le clavier de contacts, la communication en cours, les recents
function appAppels(os, corps) {
  const m = os.m;
  const amis = () => m.vieVille?.vie?.amis || [];
  let derniereCle = "";
  const dessiner = () => {
    const a = etatAppel();
    const presents = [...m.joueurs.values()].sort((x, y) => Number(amis().some((b) => b.id === y.id)) - Number(amis().some((b) => b.id === x.id)));
    const recents = journalAppels(m);
    // on ne redessine que si quelque chose a change (sinon les boutons se renouvellent sous le doigt)
    const cle = JSON.stringify([a?.etat, a?.direct, a?.echec, presents.map((j) => j.id), amis().map((x) => x.id), recents[0]?.t]);
    if (cle === derniereCle && corps.firstChild) return;
    derniereCle = cle;
    const bloc = [];
    if (a) {
      bloc.push(h("div", { class: "appel-carte" },
        h("b", { texte: a.etat === "appelle" ? `J’appelle ${a.nom}…` : a.etat === "sonne" ? `${a.nom} vous appelle` : `En communication avec ${a.nom}` }),
        h("small", { texte: a.etat === "en cours" ? (a.direct ? "Voix en direct" : "Connexion…") : "Ça sonne…" }),
        h("div", { class: "rangee" },
          a.etat === "en cours" && (a.echec || !a.direct) ? h("button", { class: "b", type: "button", texte: "🎙️ Message vocal", onclick: () => enregistrerVocal(m, a.avec) }) : "",
          h("button", { class: "b b-rouge", type: "button", texte: "Raccrocher", onclick: () => { raccrocherAppel(m); dessiner(); } }))));
    }
    bloc.push(h("h3", { texte: "Appeler" }), h("p", { class: "note", texte: "Les membres connectés en ce moment (villa et ville). L’appel est vocal : autorisez le micro." }));
    if (!presents.length) bloc.push(h("p", { texte: "Personne d’autre n’est connecté pour l’instant." }));
    for (const j of presents) bloc.push(h("div", { class: "ami" }, h("b", { texte: `${amis().some((x) => x.id === j.id) ? "👥 " : ""}${j.nom}` }), h("button", { class: "b b-plein", type: "button", texte: "📞 Appeler", disabled: a ? true : undefined, onclick: () => { appeler(m, j.id, j.nom).then(() => setTimeout(dessiner, 50)); } })));
    bloc.push(h("h3", { texte: "Récents" }));
    if (!recents.length) bloc.push(h("p", { class: "note", texte: "Aucun appel pour l’instant." }));
    for (const r of recents.slice(0, 12)) bloc.push(h("div", { class: "ami" },
      h("span", {}, h("b", { class: r.sens === "manque" ? "perte" : "", texte: `${r.sens === "manque" ? "↙ manqué" : r.sens === "sortant" ? "↗" : "↘"} ${r.nom}` }), h("small", { texte: ` ${new Date(r.t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}${r.duree ? ` · ${Math.floor(r.duree / 60)}:${String(r.duree % 60).padStart(2, "0")}` : ""}` })),
      m.joueurs.has(r.avec) && !a ? h("button", { class: "b", type: "button", texte: "📞", "aria-label": `Rappeler ${r.nom}`, onclick: () => appeler(m, r.avec, r.nom).then(() => setTimeout(dessiner, 50)) }) : ""));
    corps.replaceChildren(...bloc);
  };
  os.surVie = dessiner;
  dessiner();
  const tic = setInterval(() => { if (corps.isConnected) dessiner(); }, 1500);       // (dessiner() ne redessine que si le contenu a change)
  return () => { clearInterval(tic); if (os.surVie === dessiner) os.surVie = null; };
}
