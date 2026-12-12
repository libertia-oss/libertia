// Le TP reseau : une console facon Cisco (routeur R1) et facon Packet Tracer (PC1, PC2).
// Objectif : configurer les deux PC et les deux interfaces du routeur pour qu'un ping de PC1 vers PC2 passe.
// La logique (adresses, reseaux, ping) est celle de lib/jeux/reseau.js, que le site rejoue pour valider.
import { bitsDuMasque, nouvelEtat, ping, ipVersNombre, reseauDe } from "../lib/jeux/reseau.js";
import { h } from "./interface.js";

let etat = nouvelEtat();
let reussi = false;

export function ouvrirTP(moteur) {
  let appareil = "PC1";
  const modes = { R1: "user", PC1: "pc", PC2: "pc" };
  let interfaceCourante = null;
  const sortie = h("pre", { class: "console", "aria-live": "polite" });
  const champ = h("input", { type: "text", class: "console-saisie", autocomplete: "off", spellcheck: "false", "aria-label": "Commande" });
  const invite = h("span", { class: "invite" });
  const objectifs = h("ul", { class: "objectifs" });
  const onglets = h("div", { class: "rangee" });
  const historique = { PC1: [], PC2: [], R1: [] };
  const ecrire = (t) => { historique[appareil].push(t); sortie.textContent = historique[appareil].slice(-200).join("\n"); sortie.scrollTop = sortie.scrollHeight; };
  const prompt = () => {
    if (appareil !== "R1") return `${appareil}> `;
    const n = etat.R1.nom;
    return { user: `${n}>`, enable: `${n}#`, config: `${n}(config)#`, "config-if": `${n}(config-if)#` }[modes.R1] + " ";
  };
  const majObjectifs = () => {
    const r = ping(etat);
    const i0 = etat.R1.interfaces["g0/0"];
    const i1 = etat.R1.interfaces["g0/1"];
    const ok = [
      [etat.PC1.ip && etat.PC1.passerelle, "PC1 : adresse, masque et passerelle"],
      [i0.ip && i0.actif, "R1 : interface g0/0 configurée et allumée"],
      [i1.ip && i1.actif, "R1 : interface g0/1 configurée et allumée"],
      [etat.PC2.ip && etat.PC2.passerelle, "PC2 : adresse, masque et passerelle"],
      [r.ok, "Ping de PC1 vers PC2 réussi"],
    ];
    objectifs.replaceChildren(...ok.map(([v, t]) => h("li", { class: v ? "fait" : "" }, v ? "✅ " : "⬜ ", t)));
  };
  const choisir = (a) => {
    appareil = a;
    onglets.querySelectorAll("button").forEach((b) => b.classList.toggle("b-plein", b.dataset.a === a));
    if (!historique[a].length) ecrire(a === "R1" ? "Routeur Cisco R1 — tapez « enable » pour commencer, « ? » pour l’aide." : `${a} — tapez « ipconfig » ou « ? » pour l’aide.`);
    else sortie.textContent = historique[a].slice(-200).join("\n");
    invite.textContent = prompt();
    champ.focus();
  };
  for (const a of ["PC1", "R1", "PC2"]) onglets.append(h("button", { class: "b", type: "button", "data-a": a, texte: a === "R1" ? "Routeur R1" : a, onclick: () => choisir(a) }));

  const executer = async (ligne) => {
    const cmd = ligne.trim();
    ecrire(`${prompt()}${cmd}`);
    if (!cmd) return;
    const mots = cmd.split(/\s+/);
    const m0 = mots[0].toLowerCase();
    if (appareil !== "R1") {
      const pc = etat[appareil];
      if (m0 === "?" || m0 === "help") ecrire("ipconfig                         affiche la configuration\nipconfig ADRESSE MASQUE PASSERELLE   ex. ipconfig 192.168.1.10 255.255.255.0 192.168.1.1\nping ADRESSE                      teste la connexion");
      else if (m0 === "ipconfig" && mots.length === 1) ecrire(`Adresse IP ...... : ${pc.ip || "(aucune)"}\nMasque .......... : ${pc.masque || "(aucun)"}\nPasserelle ...... : ${pc.passerelle || "(aucune)"}`);
      else if (m0 === "ipconfig" && mots.length >= 3) {
        const [ip, masque, passerelle = ""] = mots.slice(1);
        if (ipVersNombre(ip) === null || bitsDuMasque(masque) === null || (passerelle && ipVersNombre(passerelle) === null)) ecrire("% Adresse, masque ou passerelle invalide.");
        else { Object.assign(pc, { ip, masque, passerelle }); ecrire("Configuration enregistrée."); }
      } else if (m0 === "ping" && mots[1]) await pinger(mots[1]);
      else ecrire("Commande inconnue. Tapez « ? » pour l’aide.");
    } else {
      const R = etat.R1;
      const mode = modes.R1;
      const i = interfaceCourante && R.interfaces[interfaceCourante];
      const nomInterface = (t) => { const x = String(t || "").toLowerCase().replace(/^(gigabitethernet|gig|gi|g)/, "g"); return R.interfaces[x] ? x : null; };
      if (m0 === "?") ecrire(mode === "user" ? "enable" : mode === "enable" ? "configure terminal · show ip interface brief · show running-config · ping ADRESSE · disable" : mode === "config" ? "hostname NOM · interface g0/0 | g0/1 · exit · end" : "ip address ADRESSE MASQUE · no shutdown · shutdown · exit · end");
      else if (m0 === "enable" && mode === "user") modes.R1 = "enable";
      else if (m0 === "disable" && mode === "enable") modes.R1 = "user";
      else if ((cmd.toLowerCase() === "configure terminal" || cmd.toLowerCase() === "conf t") && mode === "enable") { modes.R1 = "config"; ecrire("Entrez les commandes de configuration, une par ligne. Terminez par « end »."); }
      else if (m0 === "hostname" && mode === "config" && mots[1]) R.nom = mots[1].slice(0, 20);
      else if ((m0 === "interface" || m0 === "int") && (mode === "config" || mode === "config-if")) {
        const n = nomInterface(mots.slice(1).join(""));
        if (!n) ecrire("% Interface inconnue : g0/0 ou g0/1.");
        else { interfaceCourante = n; modes.R1 = "config-if"; }
      } else if (m0 === "ip" && mots[1] === "address" && mode === "config-if") {
        if (ipVersNombre(mots[2]) === null || bitsDuMasque(mots[3]) === null) ecrire("% Adresse ou masque invalide (ex. ip address 192.168.1.1 255.255.255.0).");
        else Object.assign(i, { ip: mots[2], masque: mots[3] });
      } else if (cmd.toLowerCase() === "no shutdown" && mode === "config-if") { i.actif = true; ecrire(`%LINK-5-CHANGED: Interface GigabitEthernet${interfaceCourante.slice(1)}, changed state to up`); }
      else if (m0 === "shutdown" && mode === "config-if") { i.actif = false; ecrire(`%LINK-5-CHANGED: Interface GigabitEthernet${interfaceCourante.slice(1)}, changed state to administratively down`); }
      else if (m0 === "exit") { if (mode === "config-if") { modes.R1 = "config"; interfaceCourante = null; } else if (mode === "config") modes.R1 = "enable"; else if (mode === "enable") modes.R1 = "user"; }
      else if (m0 === "end") { modes.R1 = mode === "user" ? "user" : "enable"; interfaceCourante = null; }
      else if ((cmd.toLowerCase().startsWith("show ip interface brief") || cmd.toLowerCase().startsWith("sh ip int br")) && mode !== "user") {
        ecrire("Interface              IP-Address      Status                Protocol");
        for (const [n, x] of Object.entries(R.interfaces)) ecrire(`GigabitEthernet${n.slice(1).padEnd(6)}       ${(x.ip || "unassigned").padEnd(15)} ${(x.actif ? "up" : "administratively down").padEnd(21)} ${x.actif && x.ip ? "up" : "down"}`);
      } else if ((cmd.toLowerCase().startsWith("show run") || cmd.toLowerCase().startsWith("sh run")) && mode !== "user") {
        ecrire(`hostname ${R.nom}\n!`);
        for (const [n, x] of Object.entries(R.interfaces)) ecrire(`interface GigabitEthernet${n.slice(1)}\n ${x.ip ? `ip address ${x.ip} ${x.masque}` : "no ip address"}\n ${x.actif ? "no shutdown" : "shutdown"}\n!`);
      } else if (m0 === "ping" && mots[1] && mode !== "config" && mode !== "config-if") await pinger(mots[1], true);
      else ecrire(mode === "user" && m0 !== "enable" ? "% Tapez d’abord « enable »." : "% Commande invalide ou incomplète.");
    }
    invite.textContent = prompt();
    majObjectifs();
  };

  const pinger = async (cible, depuisRouteur = false) => {
    ecrire(`Envoi de 4 paquets vers ${cible}…`);
    let ok = false;
    let raison = "";
    if (depuisRouteur) {
      const x = Object.values(etat.R1.interfaces).find((i) => i.actif && i.ip && bitsDuMasque(i.masque) !== null && ipVersNombre(cible) !== null && reseauDe(i.ip, bitsDuMasque(i.masque)) === reseauDe(cible, bitsDuMasque(i.masque)));
      const pc = ["PC1", "PC2"].find((p) => etat[p].ip === cible);
      ok = Boolean(x && pc && etat[pc].masque);
      raison = ok ? "" : "aucune interface du routeur n’atteint cette adresse";
    } else {
      const vers = ["PC1", "PC2"].find((p) => etat[p].ip === cible);
      const de = appareil;
      if (vers === de) ok = true;
      else if (!vers) {
        const passerelle = Object.values(etat.R1.interfaces).find((i) => i.ip === cible);
        ok = Boolean(passerelle && passerelle.actif && etat[de].ip && bitsDuMasque(etat[de].masque) !== null && reseauDe(etat[de].ip, bitsDuMasque(etat[de].masque)) === reseauDe(cible, bitsDuMasque(etat[de].masque)));
        raison = ok ? "" : "cette adresse ne répond pas";
      } else {
        const r = ping(etat, de, vers);
        ok = r.ok;
        raison = r.raison || "";
      }
    }
    await new Promise((f) => setTimeout(f, 500));
    ecrire(ok ? `Réponse de ${cible} : octets=32 temps=1ms TTL=${depuisRouteur ? 255 : 127}\n`.repeat(4).trim() + "\nStatistiques : envoyés = 4, reçus = 4, perdus = 0 (0 % de perte)" : `Délai d’attente de la demande dépassé.\nStatistiques : envoyés = 4, reçus = 0, perdus = 4 (100 % de perte)${raison ? `\n→ Indice : ${raison}` : ""}`);
    if (ok && !depuisRouteur && ping(etat).ok && !reussi) {
      reussi = true;
      const r = await moteur.api("/api/villa/scores", { method: "POST", body: JSON.stringify({ jeu: "tp-reseau", config: etat }) });
      moteur.ui.banniere("🎓 TP réseau réussi !", r.ok ? `C’est votre TP n° ${r.meilleur} au classement.` : r.message || "", { dore: true, duree: 7000 });
    }
  };

  champ.addEventListener("keydown", async (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const v = champ.value;
    champ.value = "";
    await executer(v);
  });
  const corps = h("div", { class: "tp" },
    h("p", { texte: "Montage : PC1 — switch — routeur R1 (g0/0 | g0/1) — switch — PC2. Donnez une adresse à chaque PC et à chaque interface du routeur (deux réseaux différents), allumez les interfaces (no shutdown), puis faites un ping de PC1 vers PC2." }),
    objectifs, onglets, sortie, h("div", { class: "ligne-console" }, invite, champ),
    h("div", { class: "rangee" }, h("button", { class: "b", type: "button", texte: "Recommencer le TP", onclick: () => { etat = nouvelEtat(); reussi = false; for (const k of Object.keys(historique)) historique[k] = []; modes.R1 = "user"; choisir(appareil); majObjectifs(); } })));
  moteur.ui.ouvrirPanneau("TP réseau : relier deux réseaux", corps, { large: true });
  choisir("PC1");
  majObjectifs();
}
