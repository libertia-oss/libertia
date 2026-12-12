// L'action en ville (cote navigateur) : braquer la banque, la police (emploi, alertes sur le telephone, poursuite, sirene),
// les armes (tirs, K.-O.), les menottes, la prison. Le serveur decide de tout (villa-serveur/ville-action.js) : ici on
// demande, on montre, on fait du bruit. Un jeu d'action : personne n'est blesse, un K.-O. dure quelques secondes.
import { nomVilleActive as NV } from "./ville-active.js";
import { AdditiveBlending, BufferGeometry, CanvasTexture, Float32BufferAttribute, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, RingGeometry, SRGBColorSpace, Sprite, SpriteMaterial } from "three";
import * as V from "../lib/jeux/ville.js";
import * as Vie from "../lib/jeux/vie.js";
import * as A from "../lib/jeux/armes.js";
import * as B from "../lib/jeux/braquages.js";
import { clignoter, contexteAudio } from "./conduite.js";
import { h } from "./interface.js";
import { PoursuiteVille } from "./poursuite-ville.js";
import { BandeauPolice } from "./bandeau-police.js";
import { Viseur } from "./viseur.js";
import { Caissiers } from "./caissier.js";

const f = Vie.francs;
const etoiles = (n) => "★".repeat(n) + "☆".repeat(Math.max(0, 5 - n));
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`; return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

// ---------------------------------------------------------------- les bruits (synthetises, rien a telecharger)
function bruit(sorte, volume = 1) {
  const ctx = contexteAudio();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const sortie = ctx.createGain();
    sortie.connect(ctx.destination);
    if (sorte === "tir") {
      const n = Math.floor(ctx.sampleRate * 0.16);
      const tampon = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = tampon.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
      const s = ctx.createBufferSource(); s.buffer = tampon;
      const filtre = ctx.createBiquadFilter(); filtre.type = "lowpass"; filtre.frequency.value = 2400;
      sortie.gain.value = 0.55 * volume;
      s.connect(filtre).connect(sortie); s.start(t);
      const o = ctx.createOscillator(); o.type = "square"; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.35 * volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(g).connect(sortie); o.start(t); o.stop(t + 0.16);
    } else if (sorte === "clic") {
      const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = 900;
      sortie.gain.setValueAtTime(0.12 * volume, t); sortie.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      o.connect(sortie); o.start(t); o.stop(t + 0.06);
    } else if (sorte === "alerte" || sorte === "menottes") {
      const notes = sorte === "alerte" ? [880, 660, 880, 660] : [300, 200];
      notes.forEach((fq, i) => {
        const o = ctx.createOscillator(); o.type = sorte === "alerte" ? "sawtooth" : "square"; o.frequency.value = fq;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + i * 0.16); g.gain.exponentialRampToValueAtTime(0.18 * volume, t + i * 0.16 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.15);
        o.connect(g).connect(ctx.destination); o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.16);
      });
    } else if (sorte === "porte") {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.4);
      sortie.gain.setValueAtTime(0.3 * volume, t); sortie.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.connect(sortie); o.start(t); o.stop(t + 0.5);
    }
  } catch { /* pas de son */ }
}

// la sirene : un balayage de 600 a 1300 Hz, deux fois par seconde
class Sirene {
  constructor() {
    this.ctx = contexteAudio();
    if (!this.ctx) return;
    try {
      const ctx = this.ctx;
      this.o = ctx.createOscillator(); this.o.type = "sawtooth"; this.o.frequency.value = 950;
      this.lfo = ctx.createOscillator(); this.lfo.type = "triangle"; this.lfo.frequency.value = 0.7;
      const prof = ctx.createGain(); prof.gain.value = 320;
      this.lfo.connect(prof).connect(this.o.frequency);
      const filtre = ctx.createBiquadFilter(); filtre.type = "lowpass"; filtre.frequency.value = 2200;
      this.gain = ctx.createGain(); this.gain.gain.value = 0.0001;
      this.o.connect(filtre).connect(this.gain).connect(ctx.destination);
      this.o.start(); this.lfo.start();
      this.gain.gain.setTargetAtTime(0.09, ctx.currentTime, 0.05);
    } catch { this.ctx = null; }
  }
  fermer() {
    if (!this.ctx) return;
    try {
      this.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
      const { o, lfo } = this;
      setTimeout(() => { try { o.stop(); lfo.stop(); } catch { /* deja arrete */ } }, 250);
    } catch { /* deja ferme */ }
  }
}

// ---------------------------------------------------------------- l'eclair du coup de feu (et l'impact) : un disque doux additif
let texEclair = null;
function eclair(couleur, taille) {
  if (!texEclair) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d");
    const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, "rgba(255,255,255,1)"); d.addColorStop(0.35, "rgba(255,255,255,0.6)"); d.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = d; g.fillRect(0, 0, 64, 64);
    texEclair = new CanvasTexture(c);
  }
  const s = new Sprite(new SpriteMaterial({ map: texEclair, color: couleur, blending: AdditiveBlending, transparent: true, depthWrite: false }));
  s.scale.set(taille, taille, 1);
  return s;
}

// ---------------------------------------------------------------- une icone au-dessus d'un avatar
const iconesCache = new Map();
function spriteIcone(emoji) {
  if (!iconesCache.has(emoji)) {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d");
    g.font = '90px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(emoji, 64, 70);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
    iconesCache.set(emoji, t);
  }
  const s = new Sprite(new SpriteMaterial({ map: iconesCache.get(emoji), depthWrite: false, transparent: true, toneMapped: false }));
  s.scale.set(0.8, 0.8, 1); s.position.set(0, 2.75, 0); s.renderOrder = 8;
  return s;
}

export class ActionVille {
  constructor(vv) {
    this.vv = vv;
    this.m = vv.m;
    this.moi = { metier: null, service: true, pv: 100, balles: V.ARME.balles, chargeur: V.ARME.balles, armeId: A.ARME_DEFAUT, armes: [A.ARME_DEFAUT], recharge: 0, arme: false, recherche: 0, butin: 0, ko: 0, prison: null };
    this.statuts = { policiers: [], armes: [], recherches: {}, ko: [] };
    this.alertes = [];
    this.bandeau = new BandeauPolice(this.m.ui, () => this.m.charger("telephone").then((t) => t.ouvrirTelephone(this.m, "police")).catch(() => this.m.ui.toast("Téléphone indisponible pour l’instant.")));
    this.suspects = [];
    this.tirs = [];
    this.icones = new Map();
    this.sirene = null;
    this.prochainTir = 0;
    this.tIcones = 0;
    this.pleins = [];
    this.pours = new PoursuiteVille(this);
    this.ralenti = 1;
    this.radios = [];
    // la visee facon jeu de tir (viseur.js) et les caissiers fixes du decor (caissier.js) : le braquage se fait en tenant le caissier en joue
    this.viseur = new Viseur(this);
    this.caissiers = new Caissiers(this.m);
    this.viseur.caissiers = () => this.caissiers.cercles();
    this.menace = { envoi: 0, vise: false, sac: null, tSac: 0, erreurs: 0 };
    addEventListener("keydown", (e) => {
      if (e.repeat || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") || this.m.ui?.panneauOuvert) return;
      const k = e.key.toLowerCase();
      if (k === "f") this.debutTir();
      else if (k === "r") this.recharger();
      else if (k === "q") this.armeSuivante();
      else if (k === "g") this.menotter();
      else if (k === "v") this.basculerSirene();
    });
    // maintenir F : les armes automatiques (mitraillette, carabine) tirent en continu
    addEventListener("keyup", (e) => { if (e.key.toLowerCase() === "f") this.finTir(); });
    addEventListener("blur", () => this.finTir());
  }

  // un policier recherche (il a vole une voiture...) n'est plus en service : pas de menottes, pas d'alertes, il fuit comme les autres
  get policier() { return this.moi.metier === "police" && !(this.moi.recherche > 0); }
  get enPrison() { return Boolean(this.moi.prison); }
  get recherche() { return this.moi.recherche > 0; }

  // ---------------------------------------------------------------- les messages du serveur
  recevoir(msg) {
    const m = this.m;
    const ui = m.ui;
    switch (msg.type) {
      case "statuts":
        this.statuts = msg;
        this.tIcones = 0;
        return;
      case "moi": {
        const avant = this.moi;
        this.moi = msg;
        // les durees arrivent « restantes » (l'horloge du serveur n'est pas celle du navigateur)
        this.koFinLocal = msg.ko ? performance.now() + msg.ko : 0;
        this.prisonFinLocal = msg.prison ? Date.now() + msg.prison.reste : 0;
        // le rechargement se termine cote serveur : on redemande l'etat juste apres pour rearmer l'arme
        clearTimeout(this.minRecharge);
        if (msg.recharge > 0) this.minRecharge = setTimeout(() => this.m.reseau.envoyer({ t: "vie", action: "police-etat" }), msg.recharge + 80);
        if (!msg.ko && this.koActif) this.finKO();
        if (msg.ko && !this.koActif) this.debutKO();
        if (msg.prison) this.afficherPrison(); else this.cacherPrison();
        if (avant.metier !== msg.metier) this.vv.panneauVie?.();
        // on quitte la police au volant de la voiture de service : on la rend
        if (avant.metier === "police" && !msg.metier && this.vv.volant?.type === "police") this.vv.descendre(true);
        this.majHud();
        return;
      }
      case "annonce":
        ui.toast(msg.texte, "", 5200);
        return;
      case "alerte":
        if (!this.policier) return;
        this.alertes.unshift({ ...msg, local: V.versLocal(msg.x, msg.z) });
        this.alertes.length = Math.min(this.alertes.length, 12);
        bruit("alerte");
        this.bandeau.alerte(msg.texte, `${msg.suspect.nom} · ${etoiles(msg.etoiles)}`);   // UN bandeau compact (G3) : la liste est dans l'appli Police
        this.reperer(msg.x, msg.z, `🚨 ${msg.suspect.nom}`);
        this.majHud();
        return;
      case "chasse":
        if (!this.policier) return;
        this.suspects = msg.suspects || [];
        {
          const c = this.m.controles.pos;
          const proche = [...this.suspects].sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
          if (proche) this.reperer(proche.x, proche.z, `🚨 ${proche.nom} ${"★".repeat(proche.etoiles)}${proche.ko ? " (K.-O.)" : ""}`);
          else this.vv.effacerRepere();
        }
        this.majHud();
        return;
      case "liste":
        this.liste = msg;
        this.dessinerCommissariat?.();
        return;
      case "menace":
        this.caissiers.mains(msg.cible, msg.tenue >= 0.4);
        return;
      case "jauge":
        if (this.barre?.menace) { this.barre.dedans.style.width = `${Math.round(msg.jauge * 100)}%`; this.barre.sous.textContent = msg.tient ? "Gardez-le en joue !" : "Visez-le de nouveau : la jauge redescend…"; this.barre.classList.toggle("alarme", !msg.tient); }
        return;
      case "sac":
        this.caissiers.poserSac(msg.x, msg.z);
        this.menace.sac = { x: msg.x, z: msg.z };
        if (this.barre?.menace) { this.barre.dedans.style.width = "100%"; this.barre.titre.textContent = "💰 Ramassez le sac !"; this.barre.sous.textContent = "Il est sur le comptoir : approchez-vous."; }
        ui.banniere("💰 La caisse est vidée", "Ramassez le sac sur le comptoir, puis fuyez !", { duree: 4000 });
        return;
      case "braquage":
        this.demarrerBarre(msg);
        if (msg.menace && msg.cible) this.caissiers.mains(msg.cible, true);
        ui.banniere(`${msg.emoji || "🔫"} BRAQUAGE !`, `${msg.nom || "Braquage"} : ${msg.phases?.length || 1} temps, ${Math.round(msg.duree / 1000)} s sur place. La police est déjà prévenue.`, { duree: 5000 });
        bruit("alerte", 0.7);
        return;
      case "braquage-phase":
        this.phaseBarre(msg);
        if (msg.alarme) { bruit("alerte", 0.9); this.vv.secousse = Math.max(this.vv.secousse || 0, 0.7); ui.toast("🚨 L’ALARME SONNE !", msg.texte || "", 2600); } else ui.toast(msg.nom, msg.texte || "", 2000);
        return;
      case "equipe":
        if (this.barre?.equipe) this.barre.equipe.textContent = `👥 Équipe : ${msg.n}/${B.EQUIPE_MAX} (${(msg.noms || []).join(", ")})`;
        ui.toast(`👥 Équipe de ${msg.n}`, (msg.noms || []).join(", "), 2800);
        return;
      case "invitation":
        this.inviter(msg);
        return;
      case "braquage-annule":
        this.cacherBarre();
        ui.toast(msg.message || "Braquage raté : vous êtes parti trop tôt.", "La police est toujours à vos trousses.", 4500);
        return;
      case "butin":
        this.cacherBarre();
        ui.banniere(`💰 Butin : ${f(msg.butin)}`, `${msg.equipe > 1 ? `Votre part (équipe de ${msg.equipe}, total ${f(msg.total)}). ` : ""}Fuyez ! Cachez-vous hors de leur vue pendant 20 s, entrez dans un garage ou plongez dans l’eau pour le garder. F : tirer.`, { dore: true, duree: 7000 });
        return;
      case "seme":
        this.pours.veh = null;
        this.ecranFin("echappe", msg);
        return;
      case "arrete":
        this.cacherBarre();
        this.vv.descendre(true);
        m.controles.teleporter(msg.x, msg.z);
        bruit("menottes");
        this.pours.veh = null;
        this.ecranFin("busted", msg);
        return;
      case "libere":
        m.controles.teleporter(msg.x, msg.z);
        ui.banniere("🔓 Libéré !", "Vous avez purgé votre peine. Restez dans le droit chemin…", { dore: true, duree: 6000 });
        return;
      case "touche":
        this.flashRouge();
        this.secouer();
        return;
      case "perf":
        this.perf = msg;
        return;
      default:
        try { this.pours.recevoir(msg); } catch (e) { console.error("poursuite", e); }
    }
  }

  // ---------------------------------------------------------------- tirer, menotter, sirene
  get arme() { return A.arme(this.moi.armeId); }
  tirer() {
    const m = this.m;
    if (!this.moi.arme || this.koActif || this.enPrison || !V.dansZone(m.controles.pos.x, m.controles.pos.z)) return;
    const t = performance.now();
    if (t < this.prochainTir) return;
    const ar = this.arme;
    this.prochainTir = t + ar.cadenceMs * 0.9;
    if (this.moi.recharge > 0) return;
    if (this.moi.balles <= 0) this.m.ui.toast("🔄 Rechargement…", "", 800);
    m.reseau.envoyer({ t: "vie", action: "tirer", ...this.viseur.pourTir() });
    this.viseur.apresTir(ar);
  }
  debutTir() {
    this.tirer();
    this.finTir();
    if (this.arme.auto) this.minTir = setInterval(() => this.tirer(), 40);
  }
  finTir() { clearInterval(this.minTir); this.minTir = null; }
  recharger() {
    if (!this.moi.arme || this.koActif || this.moi.recharge > 0 || this.moi.balles >= this.moi.chargeur) return;
    this.m.reseau.envoyer({ t: "vie", action: "recharger" });
  }
  armeSuivante() {
    if (!this.moi.arme || this.koActif) return;
    const L = this.moi.armes || [A.ARME_DEFAUT];
    if (L.length < 2) { const n = this.moi.prochaine; this.m.ui.toast(`${this.arme.emoji} ${this.arme.nom}`, n ? `Prochaine arme : ${A.arme(n.id).nom} dans ${n.reste} coup(s)` : "", 2200); return; }
    const id = L[(L.indexOf(this.moi.armeId) + 1) % L.length];
    this.m.reseau.envoyer({ t: "vie", action: "arme-choisir", id });
  }
  // le recul : un petit coup de camera a chaque tir (plus fort pour le fusil a pompe), et une legere derive de la visee
  recul(valeur) {
    if (!valeur) return;
    this.vv.secousse = Math.max(this.vv.secousse || 0, Math.min(1.2, valeur * 18));
  }
  menotter() {
    if (!this.policier || this.koActif) return;
    this.m.reseau.envoyer({ t: "vie", action: "menotter" });
  }
  basculerSirene() {
    const vo = this.vv.volant;
    if (!vo || vo.type !== "police") return;
    if (this.sirene) { this.sirene.fermer(); this.sirene = null; this.m.ui.toast("🔇 Sirène coupée", "", 1200); } else { this.sirene = new Sirene(); this.m.ui.toast("🚨 Sirène !", "V : couper", 1500); }
  }

  // ---------------------------------------------------------------- les comptoirs : commissariat, braquage, prison
  braquer(cible = "banque") {
    const m = this.m;
    const b = B.braquage(cible) || B.BRAQUAGES.banque;
    const corps = h("div", { class: "comptoir" },
      h("p", { texte: `${b.emoji} ${b.nom} : ${b.resume} Butin ${f(b.butin)} (plus gros en équipe), mais la police est prévenue dès le début et vous serez recherché (${"★".repeat(b.etoilesFin)} une fois le butin pris).` }),
      h("ul", { class: "note" },
        ...b.phases.map((p, i) => h("li", { texte: `Temps ${i + 1} — ${p.nom} (${Math.round(p.ms / 1000)} s)${p.alerte ? " · l’alarme sonne" : ""}` })),
        h("li", { texte: `Équipe : jusqu’à ${B.EQUIPE_MAX} braqueurs. Chaque équipier de plus ajoute ${Math.round(B.BONUS_EQUIPIER * 100)} % au butin, partagé à parts égales. Ceux qui sont près de vous peuvent vous rejoindre les ${Math.round(B.REJOINDRE_MS / 1000)} premières secondes.` }),
        h("li", { texte: "Gardez le caissier en joue jusqu’au bout et ramassez le sac : sinon le coup est raté." }),
        h("li", { texte: "Votre arme dépend de vos braquages réussis : pistolet, puis mitraillette (2), fusil à pompe (4), carabine (7). F : tirer, R : recharger, Q : changer d’arme. Les policiers tirent de vraies balles : visez, elles mettent du temps à voler." }),
        h("li", { texte: "Échappez à la police : cachez-vous hors de sa vue 20 s, entrez dans un garage ou plongez dans l’eau. Vous gardez alors le butin." }),
        h("li", { texte: "Arrêté : le butin est confisqué et la peine d’un braqueur est de 1 h, que le sport et la lecture en prison raccourcissent." })),
      h("p", { class: "note", texte: `Comment braquer : sortez votre arme et visez le caissier de près (moins de ${B.MENACE.PORTEE} m) : clic droit maintenu, gâchette gauche de la manette ou bouton 🎯 Viser sur téléphone. Tenez-le en joue ${Math.round(B.MENACE.TENUE_MS / 1000)} s : il lève les mains, la police est prévenue et la jauge « Il vide la caisse » se remplit tant que vous le tenez en joue. Si vous baissez l’arme ou vous éloignez, elle s’arrête puis redescend. Jauge pleine : ramassez le sac sur le comptoir, puis fuyez.` }));
    m.ui.ouvrirPanneau(`${b.emoji} Braquage : ${b.nom}`, corps);
  }

  commissariat() {
    const m = this.m;
    const corps = h("div", { class: "comptoir" });
    this.dessinerCommissariat = () => {
      const mo = this.moi;
      const niveau = this.vv.vie?.niveau || 1;
      const L = this.liste;
      corps.replaceChildren(
        mo.metier === "police" ? h("p", { class: "note", texte: `👮 Vous êtes policier (${mo.arrestations || 0} arrestation(s)). ${mo.service ? "En service : vous recevez les alertes sur votre téléphone." : "Hors service."}` })
          : h("section", { class: "carte-emploi" },
            h("b", { texte: `👮 Offre d’emploi : policier·ère de ${NV()}` }),
            h("small", { texte: "Alertes de braquage sur le téléphone, voiture de police avec sirène (V), arme (F), menottes (G). Chaque arrestation rapporte de l’argent et de l’XP." }),
            h("ul", { class: "conditions" },
              h("li", { texte: `${niveau >= V.BRAQUAGE.niveauPolice ? "✅" : "❌"} Niveau ${V.BRAQUAGE.niveauPolice} minimum (vous : ${niveau}) — gagnez de l’XP : révisez, jouez, travaillez` }),
              h("li", { texte: `${mo.recherche > 0 || this.enPrison ? "❌" : "✅"} Ne pas être recherché·e ni en prison` }),
              h("li", { texte: `${(L?.enService ?? 0) < (L?.max ?? V.BRAQUAGE.maxPolice) ? "✅" : "❌"} Une place libre (${L?.enService ?? "…"}/${L?.max ?? V.BRAQUAGE.maxPolice} agents)` }),
              h("li", { texte: "ℹ️ Un seul emploi à la fois : quittez votre poste civil avant (téléphone, appli Emplois)" }))),
        mo.metier === "police" ? h("div", { class: "rangee" },
          h("button", { class: "b b-plein", type: "button", texte: "🚓 Prendre une voiture de police", onclick: () => { m.ui.fermerPanneau(); this.vv.conduire("police"); } }),
          h("button", { class: "b b-plein", type: "button", texte: L?.solde > 0 ? `💰 Solde : dans ${Math.floor(L.solde / 3600000)} h ${String(Math.floor((L.solde % 3600000) / 60000)).padStart(2, "0")} min` : `💰 Toucher ma solde (${f(V.SOLDE_POLICE)})`, disabled: L?.solde > 0 ? true : undefined, onclick: () => { m.reseau.envoyer({ t: "vie", action: "police-solde" }); m.ui.fermerPanneau(); } }),
          h("button", { class: "b", type: "button", texte: mo.service ? "⏸ Quitter le service" : "▶ Reprendre le service", onclick: () => m.reseau.envoyer({ t: "vie", action: "police-service" }) }),
          h("button", { class: "b", type: "button", texte: "Démissionner", onclick: () => { if (confirm("Quitter la police ?")) m.reseau.envoyer({ t: "vie", action: "police-demissionner" }); } }))
          : h("button", { class: "b b-plein", type: "button", texte: "👮 Postuler à la police", onclick: () => m.reseau.envoyer({ t: "vie", action: "police-postuler" }) }),
        h("h4", { texte: `Agents en service : ${L?.enService ?? "…"} / ${L?.max ?? V.BRAQUAGE.maxPolice}` }),
        ...(L?.agents || []).map((a) => h("div", { class: "ami" }, h("span", { texte: `${a.service ? "🟢" : "⚪"} ${a.nom}` }), h("small", { texte: `${a.arrestations} arrestation(s)` }))),
        h("h4", { texte: "👥 Parloir : visiter un détenu" }),
        ...((L?.detenus || []).length ? L.detenus.map((d) => h("div", { class: "ami" },
          h("span", { texte: `⛓️ ${d.nom}` }),
          h("small", { texte: `libération dans ${Math.floor(d.reste / 3600000)} h ${String(Math.floor((d.reste % 3600000) / 60000)).padStart(2, "0")} min` }),
          this.enPrison || d.id === m.moi.id ? "" : h("button", { class: "b", type: "button", texte: "Rendre visite (90 s)", onclick: () => { m.ui.fermerPanneau(); m.reseau.envoyer({ t: "vie", action: "police-visiter", id: d.id }); } }))) : [h("p", { class: "note", texte: "Aucun détenu pour le moment." })]),
        h("h4", { texte: "Avis de recherche" }),
        ...((L?.recherches || []).length ? L.recherches.map((r) => h("div", { class: "ami" }, h("span", { texte: `🚨 ${r.nom}` }), h("small", { texte: `${etoiles(r.etoiles)}${r.butin ? ` · butin ${f(r.butin)}` : ""}` }))) : [h("p", { class: "note", texte: "Personne n’est recherché pour le moment." })]));
    };
    this.dessinerCommissariat();
    m.reseau.envoyer({ t: "vie", action: "police-liste" });
    m.ui.ouvrirPanneau(`🚓 Commissariat de ${NV()}`, corps, { onFermer: () => { this.dessinerCommissariat = null; } });
  }

  prisonActivite(type) {
    if (!this.enPrison) { this.m.ui.toast("Cette salle est réservée aux détenus.", "Évitez d’y finir…"); return; }
    this.m.reseau.envoyer({ t: "vie", action: "prison-activite", type });
  }

  // le contenu de l'appli « Police » du telephone (voir telephone.js)
  appPolice(contenu) {
    const mo = this.moi;
    contenu.append(h("h3", { texte: `👮 Police de ${NV()}` }));
    if (this.moi.metier === "police" && this.recherche) { contenu.append(h("p", { class: "note", texte: "🚨 Vous êtes recherché·e : plus d’alertes ni de menottes tant que la police ne vous a pas attrapé·e ou que vous ne l’avez pas semée." })); return; }
    if (!this.policier) { contenu.append(h("p", { class: "note", texte: "Postulez au commissariat pour recevoir les alertes (niveau 2 requis)." })); return; }
    contenu.append(h("p", { class: "note", texte: mo.service ? "🟢 En service : les alertes arrivent ici." : "⚪ Hors service." }));
    contenu.append(h("details", { class: "consignes" }, h("summary", { texte: "📖 Consignes" }),
      h("p", { class: "note", texte: "F tirer · R recharger · G menotter · V sirène (en voiture de police)" + ((mo.armes || []).length > 1 ? " · Q changer d’arme" : "") + ". Touchez 📍 pour poser un repère sur la carte." })));
    if (!this.alertes.length) contenu.append(h("p", { class: "note", texte: "Aucune alerte. Gardez la ville à l’œil…" }));
    for (const a of this.alertes) {
      contenu.append(h("div", { class: "ami" },
        h("div", {}, h("b", { texte: a.texte }), h("small", { texte: `${a.suspect.nom} · ${etoiles(a.etoiles)} · il y a ${Math.round((Date.now() - a.quand) / 1000)} s` })),
        h("button", { class: "b", type: "button", texte: "📍", onclick: () => this.reperer(a.x, a.z, `🚨 ${a.suspect.nom}`) })));
    }
    for (const s of this.suspects) contenu.append(h("div", { class: "ami" }, h("span", { texte: `🎯 ${s.nom} ${"★".repeat(s.etoiles)} · ${s.vit} m/s` }), h("button", { class: "b", type: "button", texte: "📍", onclick: () => this.reperer(s.x, s.z, `🚨 ${s.nom}`) })));
  }

  reperer(x, z, nom) {
    const vv = this.vv;
    if (!vv.guide) return;
    const l = V.versLocal(x, z);
    vv.repere = { x: l.x, z: l.z, nom, id: "police" };
    vv.guide.poser(x, z, nom);
  }

  // ---------------------------------------------------------------- l'affichage
  majHud() {
    const m = this.m;
    const mo = this.moi;
    const veut = mo.arme || mo.recherche > 0 || this.policier || this.enPrison;
    if (!(mo.recherche > 0)) this.majEtoiles();
    if (!veut) { this.bandeau.retirer(); this.el?.remove(); this.el = null; this.boutons?.remove(); this.boutons = null; return; }
    if (!this.el) {
      this.elEtoiles = h("b", { class: "act-etoiles" });
      this.elPv = h("i", { class: "act-pv" }, h("span"));
      this.elBalles = h("small", { class: "act-balles" });
      this.el = h("div", { class: "hud-action" }, this.elEtoiles, this.elPv, this.elBalles);
      m.ui.hud.append(this.el);
    }
    this.elEtoiles.textContent = mo.recherche > 0 ? `💰 ${mo.butin ? f(mo.butin) : "—"}` : this.policier ? (mo.service ? "👮 En service" : "👮 Hors service") : this.enPrison ? "⛓️ Prison" : "";
    const veh = this.pours.veh;
    this.elVeh = this.elVeh || h("i", { class: "act-pv act-veh" }, h("span"));
    if (veh && mo.recherche > 0) { if (!this.elVeh.isConnected) this.el.insertBefore(this.elVeh, this.elBalles); this.elVeh.firstChild.style.width = `${Math.max(0, veh.pv)}%`; this.elVeh.firstChild.style.background = veh.pv < 25 ? "#ef4444" : veh.pv < 55 ? "#f59e0b" : "#22c55e"; this.elVeh.title = `Véhicule ${Math.round(veh.pv)} %${veh.pneus ? ` · ${veh.pneus} pneu(s) crevé(s)` : ""}`; } else this.elVeh.remove();
    this.majEtoiles();
    this.elPv.firstChild.style.width = `${Math.max(0, Math.min(100, mo.pv))}%`;
    const ar = this.arme;
    // policier : les consignes (F, R, G, V, Q) sont dans l'appli Police, pas sur l'ecran (G3)
    const suite = mo.prochaine && !this.policier ? ` · prochaine arme : ${A.arme(mo.prochaine.id).nom} (${mo.prochaine.reste} braquage${mo.prochaine.reste > 1 ? "s" : ""})` : "";
    this.elBalles.textContent = mo.arme ? `${ar.emoji} ${ar.nom} ${mo.recharge > 0 ? "· 🔄 rechargement…" : `${mo.balles}/${mo.chargeur || ar.chargeur}`}${this.policier ? "" : ` · F tirer · R recharger${(mo.armes || []).length > 1 ? " · Q changer d’arme" : ""}${suite}`}` : "";
    if (!this.policier) this.bandeau.retirer();
    // les boutons du telephone : tirer, menotter, sirene
    const tel = Boolean(m.telephone);
    const cle = `${mo.arme}|${this.policier}`;
    if (this.boutons && this.cleBoutons !== cle) { this.boutons.remove(); this.boutons = null; }
    this.cleBoutons = cle;
    if (tel && !this.boutons && (mo.arme || this.policier)) {
      const tenir = (texte, fn, classe = "", relache = null) => { const b = h("button", { class: `b b-plein ${classe}`, type: "button", texte }); b.addEventListener("pointerdown", (e) => { e.preventDefault(); fn(); }); if (relache) for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, relache); return b; };
      this.boutons = h("div", { class: "act-boutons" }, tenir("🔫", () => this.debutTir(), "tir", () => this.finTir()), tenir("🔄", () => this.recharger()), tenir("🔁", () => this.armeSuivante()), this.policier ? tenir("🔗", () => this.menotter()) : "", this.policier ? tenir("🚨", () => this.basculerSirene()) : "");
      m.ui.hud.append(this.boutons);
    } else if (this.boutons && !(mo.arme || this.policier)) { this.boutons.remove(); this.boutons = null; }
  }

  demarrerBarre(msg) {
    this.cacherBarre();
    const duree = typeof msg === "number" ? msg : msg.duree;
    const phases = typeof msg === "number" ? [{ nom: "Braquage en cours…", ms: duree }] : msg.phases;
    const dedans = h("span");
    const titre = h("b", { texte: `${msg.emoji || "🔫"} ${phases[0]?.nom || "Braquage en cours…"}` });
    const sous = h("small", { texte: phases[0]?.texte || "" });
    const equipe = h("small", { class: "act-equipe", texte: msg.equipe > 1 ? `👥 Équipe : ${msg.equipe}/${B.EQUIPE_MAX}` : "" });
    const etapes = h("div", { class: "etapes-braquage" }, ...phases.map((p) => h("span", { texte: p.nom })));
    etapes.firstChild?.classList.add("en-cours");
    this.barre = h("div", { class: "barre-braquage" }, titre, etapes, h("i", {}, dedans), sous, equipe);
    this.barre.titre = titre; this.barre.sous = sous; this.barre.equipe = equipe; this.barre.etapes = etapes; this.barre.dedans = dedans;
    this.m.ui.hud.append(this.barre);
    if (msg.menace) {                  // par la menace : la jauge « Il vide la caisse » est celle du serveur (elle monte tant qu'on tient le caissier en joue)
      this.barre.menace = true;
      titre.textContent = "🔫 Il vide la caisse";
      sous.textContent = "Gardez-le en joue !";
      dedans.style.width = `${Math.round(((msg.ecoule || 0) / Math.max(1, duree + (msg.ecoule || 0))) * 100)}%`;
      return;
    }
    const debut = performance.now() - (msg.ecoule || 0);
    const total = duree + (msg.ecoule || 0);
    this.minBarre = setInterval(() => {
      const p = Math.min(1, (performance.now() - debut) / total);
      dedans.style.width = `${p * 100}%`;
      if (p >= 1) { clearInterval(this.minBarre); this.minBarre = null; this.m.reseau.envoyer({ t: "vie", action: "braquer-fin" }); setTimeout(() => this.cacherBarre(), 600); }
    }, 100);
  }
  phaseBarre(msg) {
    if (!this.barre) return;
    this.barre.titre.textContent = this.barre.menace ? "🔫 Il vide la caisse" : `🔫 ${msg.nom}`;
    this.barre.sous.textContent = this.barre.menace ? `${msg.nom} — ${msg.texte || ""}` : msg.texte || "";
    [...this.barre.etapes.children].forEach((e, i) => { e.classList.toggle("fait", i < msg.index); e.classList.toggle("en-cours", i === msg.index); });
    this.barre.classList.toggle("alarme", Boolean(msg.alarme));
  }
  // un braqueur commence tout pres : on peut rejoindre son equipe pendant quelques secondes (part du butin)
  inviter(msg) {
    this.elInvit?.remove();
    clearTimeout(this.minInvit);
    this.elInvit = h("div", { class: "invitation-braquage", role: "alertdialog" },
      h("b", { texte: `${msg.emoji || "🔫"} ${msg.nom} braque : ${msg.cible}` }),
      h("small", { texte: "Rejoindre l’équipe ? Le butin est partagé (et plus gros), mais la police sera à vos trousses." }),
      h("button", { class: "b b-plein", type: "button", texte: "👥 Rejoindre le coup", onclick: () => { this.m.reseau.envoyer({ t: "vie", action: "braquage-rejoindre", chef: msg.chef }); this.elInvit?.remove(); this.elInvit = null; } }));
    this.m.ui.hud.append(this.elInvit);
    bruit("alerte", 0.4);
    this.minInvit = setTimeout(() => { this.elInvit?.remove(); this.elInvit = null; }, B.REJOINDRE_MS);
  }
  cacherBarre() {
    clearInterval(this.minBarre); this.minBarre = null;
    this.barre?.remove(); this.barre = null;
    this.caissiers.toutBaisser(); this.caissiers.ranger();       // (la fin du braquage : butin, coup rate ou arrestation)
    this.menace.sac = null;
  }

  // ---------------------------------------------------------------- tenir le caissier en joue (le serveur compte et decide)
  // Chaque 200 ms tant que le viseur montre le caissier, on annonce « je le tiens en joue » (avec le cap de la visee) ; a la fin, une fois « non ».
  menacerMaj(t) {
    const me = this.menace;
    const vi = this.viseur;
    const c = vi.cible?.cible;
    const sur = vi.actif && vi.enVisee && c?.caissier && vi.cible.touche;
    if (sur) {
      const pos = this.m.controles.pos;
      me.cap = Math.atan2(vi.cible.x - pos.x, vi.cible.z - pos.z); me.cible = c.caissier;
      // le battement part d'une minuterie de 200 ms, pas des images : un appareil lent (telephone) ne doit pas perdre sa mise en joue
      if (!me.minuterie) {
        const envoyer = (vise) => this.m.reseau.envoyer({ t: "vie", action: "viser-caissier", cible: me.cible, vise, cap: vise ? me.cap : 0 });
        envoyer(true);
        me.minuterie = setInterval(() => envoyer(true), 200);
      }
      me.vise = c.caissier;
    } else if (me.vise) {
      clearInterval(me.minuterie); me.minuterie = null;
      this.m.reseau.envoyer({ t: "vie", action: "viser-caissier", cible: me.vise, vise: false, cap: 0 });
      if (!this.barre) this.caissiers.mains(me.vise, false);          // (pendant le braquage il garde les mains en l'air)
      me.vise = false;
    }
    // le sac : on le ramasse en s'approchant (le serveur verifie la distance lui-meme)
    if (me.sac && t - me.tSac > 0.4) {
      me.tSac = t;
      const pos = this.m.controles.pos;
      if (Math.hypot(me.sac.x - pos.x, me.sac.z - pos.z) < B.MENACE.SAC_RAYON - 0.3) this.m.reseau.envoyer({ t: "vie", action: "braquer-fin" });
    }
  }


  // ---------------------------------------------------------------- les etoiles (en haut, au centre), la radio, les ecrans de fin
  majEtoiles() {
    const n = this.moi.recherche || 0;
    if (!n) { this.elHaut?.remove(); this.elHaut = null; return; }
    if (!this.elHaut) {
      this.elEt = h("div", { class: "pq-etoiles" });
      this.elCache = h("small", { class: "pq-cache" });
      this.elRadio = h("div", { class: "pq-radio" });
      this.elHaut = h("div", { class: "pq-haut", role: "status", "aria-live": "polite" }, this.elEt, this.elCache, this.elRadio);
      this.m.ui.hud.append(this.elHaut);
      this.elEt.replaceChildren(...[0, 1, 2, 3, 4].map(() => h("span", { texte: "★" })));
    }
    [...this.elEt.children].forEach((s, i) => s.classList.toggle("plein", i < n));
    this.elEt.classList.toggle("vu", Boolean(this.rech?.vu));
    this.elHaut.classList.toggle("vu", Boolean(this.rech?.vu));
  }
  majRecherche(msg) {
    this.rech = msg;
    this.moi.recherche = msg.etoiles || this.moi.recherche;
    this.majEtoiles();
    if (!this.elCache) return;
    const ctl = this.controleFin && this.controleFin > performance.now() ? Math.ceil((this.controleFin - performance.now()) / 1000) : 0;
    this.elCache.textContent = ctl ? `🚔 CONTRÔLE — arrêtez-vous (${ctl} s)` : msg.vu ? "👁️ La police vous voit !" : msg.cache ? `🫥 Cachez-vous… ${Math.ceil(msg.cache / 1000)} s avant d’être oublié` : "";
    this.elCache.classList.toggle("alerte", Boolean(msg.vu || ctl));
    if (msg.pv !== null && msg.pv !== undefined && this.pours.veh) this.pours.veh.pv = msg.pv;
  }
  etoilesMontent(msg) {
    this.moi.recherche = msg.etoiles;
    this.rech = { ...(this.rech || {}), etoiles: msg.etoiles, vu: true };
    this.debutPoursuite = this.debutPoursuite || performance.now();
    this.majEtoiles();
    bruit("alerte", 0.7);
    this.m.ui.toast(`🚨 Recherché : ${etoiles(msg.etoiles)}`, msg.raison || "", 2600);
    this.vv.secousse = Math.max(this.vv.secousse || 0, 0.6);
  }
  ajouterRadio(texte) {
    if (!this.elRadio) return;
    this.radios.push({ texte, fin: performance.now() + 7000 });
    this.radios = this.radios.slice(-3);
    this.dessinerRadio();
    clearTimeout(this.minRadio);
    const tourner = () => { this.radios = this.radios.filter((r) => r.fin > performance.now()); this.dessinerRadio(); if (this.radios.length) this.minRadio = setTimeout(tourner, 1000); };
    this.minRadio = setTimeout(tourner, 1000);
  }
  dessinerRadio() { this.elRadio?.replaceChildren(...this.radios.map((r) => h("div", { texte: `📻 ${r.texte}` }))); }
  flashBlanc() { const e = h("div", { class: "flash-blanc" }); this.m.ui.hud.append(e); setTimeout(() => e.remove(), 900); }
  // « BUSTED » ou « ECHAPPE » : un ecran de fin avec le recap (duree, argent perdu ou gagne)
  ecranFin(sorte, msg) {
    const r = msg.recap || {};
    this.elFin?.remove();
    this.debutPoursuite = 0;
    const lignes = [];
    if (r.duree !== undefined) lignes.push(["⏱️ Durée de la poursuite", mmss(r.duree)]);
    if (r.etoiles) lignes.push(["🚨 Niveau atteint", etoiles(r.etoiles)]);
    if (sorte === "busted") {
      lignes.push(["💸 Amende", r.amende ? `−${f(r.amende)}` : "aucune"]);
      if (r.butinPerdu) lignes.push(["💰 Butin confisqué", `−${f(r.butinPerdu)}`]);
      lignes.push(["⛓️ Peine", `${mmss(msg.total)}${msg.total >= 3600000 ? " (réductible : sport, lecture)" : ""}`]);
    } else {
      if (msg.butin) lignes.push(["💰 Butin gardé", `+${f(msg.butin)}`]);
      if (r.xp) lignes.push(["⭐ XP gagnée", `+${r.xp}`]);
      if (r.amende) lignes.push(["💸 Amende du contrôle", `−${f(r.amende)}`]);
      lignes.push(["🧭 Comment", { cache: "caché hors de leur vue", garage: "réfugié dans un garage", eau: "plongé dans l’eau", controle: "contrôle réglé", essai: "—" }[msg.comment] || "semé"]);
    }
    if (r.argentApres !== undefined) lignes.push(["👛 Il vous reste", f(r.argentApres)]);
    const titre = sorte === "busted" ? (msg.ko ? "BUSTED" : "BUSTED") : msg.comment === "controle" ? "CONTRÔLE" : "ÉCHAPPÉ";
    this.elFin = h("div", { class: `pq-fin ${sorte}`, role: "dialog", "aria-label": titre, onclick: () => this.elFin?.remove() },
      h("h1", { texte: titre }),
      h("small", { texte: sorte === "busted" ? (msg.par ? `Arrêté par ${msg.par}` : "Vous êtes arrêté") : "La police a perdu votre trace" }),
      h("dl", {}, ...lignes.flatMap(([k, v]) => [h("dt", { texte: k }), h("dd", { texte: v })])),
      h("small", { class: "pq-fermer", texte: "Touchez pour continuer" }));
    this.m.ui.hud.append(this.elFin);
    clearTimeout(this.minFin);
    this.minFin = setTimeout(() => { this.elFin?.remove(); this.elFin = null; }, 9000);
    if (sorte === "busted") { this.vv.secousse = Math.max(this.vv.secousse || 0, 1.2); this.pours.ralentir(0.45, 0.6); }
    this.rech = null;
    this.moi.recherche = 0;
    this.majEtoiles();
  }

  afficherPrison() {
    if (!this.elPrison) {
      this.elPrisonTemps = h("b");
      this.elPrison = h("div", { class: "overlay-prison" }, h("h2", { texte: `⛓️ Maison d’arrêt de ${NV()}` }), this.elPrisonTemps, h("small", { texte: "Faites des pompes, du sport ou lisez (cellule, cour) : la peine raccourcit." }),
        this.elCaution = h("button", { class: "b b-plein", type: "button", onclick: () => { if (confirm(`Payer la caution de ${f(V.cautionDe((this.prisonFinLocal || 0) - Date.now()))} pour sortir ?`)) this.m.reseau.envoyer({ t: "vie", action: "prison-caution" }); } }));
      this.m.ui.hud.append(this.elPrison);
      this.minPrison = setInterval(() => {
        const reste = (this.prisonFinLocal || 0) - Date.now();
        this.elPrisonTemps.textContent = reste > 0 ? `Libération dans ${mmss(reste)}` : "Libération…";
        if (this.elCaution) this.elCaution.textContent = `⚖️ Payer la caution (${f(V.cautionDe(reste))})`;
      }, 500);
    }
  }
  cacherPrison() {
    clearInterval(this.minPrison); this.minPrison = null;
    this.elPrison?.remove(); this.elPrison = null;
  }

  debutKO() {
    this.koActif = true;
    this.vv.descendre(true);
    this.avantBloque = this.m.controles.bloque;
    this.m.controles.bloque = true;
    this.elKO = h("div", { class: "overlay-ko" }, h("b", { texte: "💫 K.-O. !" }), h("small", { texte: "Vous reprenez connaissance dans quelques secondes…" }));
    this.m.ui.hud.append(this.elKO);
  }
  finKO() {
    this.koActif = false;
    this.m.controles.bloque = Boolean(this.avantBloque);
    this.elKO?.remove(); this.elKO = null;
  }
  flashRouge() {
    // (au plus un eclair rouge toutes les 0,8 s : sous une rafale l'ecran ne reste pas rouge)
    if (performance.now() - (this.dernierFlash || 0) < 800) return;
    this.dernierFlash = performance.now();
    const e = h("div", { class: "flash-rouge" });
    this.m.ui.hud.append(e);
    setTimeout(() => e.remove(), 350);
  }
  secouer() {
    this.vv.secousse = Math.max(this.vv.secousse || 0, 0.6);
  }

  // un tir : un trait lumineux (visible de loin) et un bruit qui depend de la distance
  afficherTir(msg) {
    const m = this.m;
    const c = m.controles.pos;
    const d = Math.hypot(msg.x - c.x, msg.z - c.z);
    bruit("tir", Math.max(0.15, 1 - d / 80));
    // le tireur tend le bras (on vise)
    const tireur = msg.de === m.moi?.id ? m.joueur : m.joueurs.get(msg.de)?.avatar;
    tireur?.geste?.("direct", m.t, 0.28);
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute([msg.x + Math.sin(msg.rot) * 0.7, 1.35, msg.z + Math.cos(msg.rot) * 0.7, msg.tx, 1.2, msg.tz], 3));
    const ligne = new Line(geo, new LineBasicMaterial({ color: msg.touche ? "#ff4d4d" : "#ffe08a", transparent: true, opacity: 1 }));
    ligne.frustumCulled = false;
    m.scene.add(ligne);
    const bouche = eclair("#FFD58A", 0.9);
    bouche.position.set(msg.x + Math.sin(msg.rot) * 0.7, 1.35, msg.z + Math.cos(msg.rot) * 0.7);
    m.scene.add(bouche);
    const impact = msg.touche ? eclair("#FF5A4A", 1.2) : null;
    if (impact) { impact.position.set(msg.tx, 1.25, msg.tz); m.scene.add(impact); }
    this.tirs.push({ ligne, bouche, impact, t: 0 });
    if (this.tirs.length > 24) this.oterTir(this.tirs.shift());
  }

  oterTir(x) {
    x.ligne.removeFromParent(); x.ligne.geometry.dispose(); x.ligne.material.dispose();
    x.bouche.removeFromParent(); x.bouche.material.dispose();
    if (x.impact) { x.impact.removeFromParent(); x.impact.material.dispose(); }
  }

  // ---------------------------------------------------------------- la visee, les caissiers, le braquage par la menace (chaque image)
  majVisee(dt, t) {
    const me = this.menace;
    if (me.coupe) return;
    try {
      const c = this.m.controles;
      if (c.visee !== this.viseur) { c.visee = this.viseur; c.surTir = (oui) => (oui ? this.debutTir() : this.finTir()); }
      if (this.vv.enVille && !this.caissiers.pret) this.caissiers.poser();
      if (!this.vv.enVille && this.caissiers.pret) this.caissiers.retirer();
      this.boutonViser();
      this.viseur.maj(dt);
      this.caissiers.maj(dt);
      this.menacerMaj(t);
    } catch (e) {
      if (++me.erreurs >= 5) me.coupe = true;
      if (me.erreurs === 1) console.error("visee", e);
    }
  }

  // le bouton « Viser » du telephone : maintenu, il fait comme le clic droit ou la gachette gauche (seulement ou l'on peut viser)
  boutonViser() {
    const veut = Boolean(this.m.telephone) && this.vv.enVille && this.viseur.permis;
    if (veut && !this.btnViser) {
      const b = h("button", { class: "b btn-viser", type: "button", texte: "🎯", "aria-label": "Viser (maintenir)" });
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* pointeur parti */ } this.viseur.tenir(true); b.classList.add("tenu"); });
      for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => { this.viseur.tenir(false); b.classList.remove("tenu"); });
      this.m.ui.hud.append(b);
      this.btnViser = b;
    } else if (!veut && this.btnViser) { this.viseur.tenir(false); this.btnViser.remove(); this.btnViser = null; }
  }

  // ---------------------------------------------------------------- chaque image
  maj(dt, t) {
    // la fin du K.-O. ou de la peine : on le rappelle au serveur (un joueur K.-O. ne bouge pas, rien d'autre ne le ferait)
    const finie = (this.koActif && performance.now() > this.koFinLocal + 250) || (this.moi.prison && Date.now() > this.prisonFinLocal + 250);
    if (finie && performance.now() - (this.dernierRappel || 0) > 1500) {
      this.dernierRappel = performance.now();
      this.m.reseau.envoyer({ t: "vie", action: "police-etat" });
    }
    // la visee et les caissiers : jamais de plantage (5 erreurs et ils se coupent, comme frontiere.js)
    this.majVisee(dt, t);
    // (la poursuite ne doit jamais faire planter le jeu : une erreur d'affichage est rapportee une fois, puis ignoree)
    try { this.pours.maj(dt, t); } catch (e) { if (!this.erreurPoursuite) { this.erreurPoursuite = true; console.error("poursuite", e); } }
    for (let i = this.tirs.length - 1; i >= 0; i--) {
      const x = this.tirs[i];
      x.t += dt;
      x.ligne.material.opacity = Math.max(0, 1 - x.t / 0.18);
      x.bouche.material.opacity = Math.max(0, 1 - x.t / 0.08);
      if (x.impact) { x.impact.material.opacity = Math.max(0, 1 - x.t / 0.25); x.impact.scale.setScalar(1.2 + x.t * 3); }
      if (x.t > 0.25) { this.oterTir(x); this.tirs.splice(i, 1); }
    }
    // les gyrophares : ma voiture (si la sirene est allumee), celles des autres policiers (en service), celles de la rue (eteintes)
    const vv = this.vv;
    if (vv.volant?.groupe?.userData?.gyroGroupe) clignoter(vv.volant.groupe.userData.gyroGroupe, t, Boolean(this.sirene));
    if (vv.volant && vv.volant.type !== "police" && this.sirene) { this.sirene.fermer(); this.sirene = null; }
    if (!vv.volant && this.sirene) { this.sirene.fermer(); this.sirene = null; }
    for (const [id, v] of vv.vehiculesAutres) {
      const g = v.groupe.userData.gyroGroupe;
      if (g) clignoter(g, t, this.statuts.policiers.includes(id));
    }
    if (this.matCercle) this.matCercle.opacity = 0.45 + Math.sin(t * 6) * 0.3;
    // les icones au-dessus des avatars (toutes les 0,5 s)
    if (t - this.tIcones > 0.5) {
      this.tIcones = t;
      const s = this.statuts;
      for (const [id, j] of this.m.joueurs) {
        const enVille = Boolean(j.cible) && V.dansZone(j.cible.x, j.cible.z);
        const emoji = !enVille ? null : s.ko.includes(id) ? "💫" : s.recherches[id] ? "🚨" : s.policiers.includes(id) ? "👮" : null;
        const actuel = this.icones.get(id);
        if (actuel?.emoji === emoji) continue;
        actuel?.sprite.removeFromParent();
        actuel?.cercle?.removeFromParent();
        if (emoji && j.avatar?.groupe) {
          const sprite = spriteIcone(emoji);
          j.avatar.groupe.add(sprite);
          // un recherche a un cercle rouge qui pulse a ses pieds (on le repere de loin, comme dans les films)
          let cercle = null;
          if (emoji === "🚨") {
            this.geoCercle = this.geoCercle || new RingGeometry(0.55, 0.85, 28).rotateX(-Math.PI / 2);
            this.matCercle = this.matCercle || new MeshBasicMaterial({ color: "#ff2b2b", transparent: true, opacity: 0.7, depthWrite: false, blending: AdditiveBlending });
            cercle = new Mesh(this.geoCercle, this.matCercle);
            cercle.position.y = 0.08;
            cercle.renderOrder = 3;
            j.avatar.groupe.add(cercle);
          }
          this.icones.set(id, { emoji, sprite, cercle });
        } else this.icones.delete(id);
      }
      for (const [id, x] of this.icones) if (!this.m.joueurs.has(id)) { x.sprite.removeFromParent(); x.cercle?.removeFromParent(); this.icones.delete(id); }
      // l'arme a la main (policiers en service, recherches), rangee pendant un K.-O.
      for (const [id, j] of this.m.joueurs) j.avatar?.arme?.(s.armes.includes(id) && !s.ko.includes(id) && Boolean(j.cible) && V.dansZone(j.cible.x, j.cible.z));
      const c = this.m.controles.pos;
      this.m.joueur?.arme?.(Boolean(this.moi.arme) && !this.koActif && V.dansZone(c.x, c.z));
    }
  }
}
