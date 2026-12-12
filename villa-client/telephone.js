// Le telephone du jeu. L'ecran, les gestes, la batterie et les applis sont dans tel-os.js (voir docs/TELEPHONE.md) ; ce
// fichier garde de VRAIS appels vocaux entre membres :
//  - la voix passe en direct d'un navigateur a l'autre (WebRTC) ; le serveur de la villa ne fait que mettre les deux
//    en relation (et refuse si l'un a bloque l'autre) ;
//  - la qualite de la voix depend du reseau du telephone (4G : 16 kbit/s, 4G+ : 32, 5G : 64) ;
//  - un telephone eteint (batterie vide) ou en mode avion ne sonne pas ;
//  - si le reseau empeche l'appel direct (certains reseaux mobiles), on passe en messages vocaux (talkie-walkie) :
//    on enregistre 15 s au plus, le message part par le serveur.
import { h } from "./interface.js";
import { batterie, lireReglages, telActif } from "./tel-etat.js";

const ICE = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
let appel = null;            // { avec, nom, pc, flux, etat: "sonne" | "appelle" | "en cours", debut }
let ouvert = null;           // le telephone ouvert (tel-os.js), s'il y en a un

// ouvre le telephone (ou le ramene a l'accueil s'il est deja ouvert)
export async function ouvrirTelephone(m, app = null) {
  const { ouvrirSysteme } = await import("./tel-os.js");
  if (ouvert && !ouvert.detruit && m.ui.panneauOuvert?.el === ouvert.panneau) { if (app) ouvert.ouvrirApp(app); else ouvert.accueil(); return ouvert; }
  ouvert = ouvrirSysteme(m, app);
  return ouvert;
}

// ---------------------------------------------------------------- le journal des appels (sur l'appareil)
const cleJournal = (m) => `villa-tel-appels-${m.moi?.id ?? "x"}`;
export function journalAppels(m) {
  try { return JSON.parse(localStorage.getItem(cleJournal(m)) || "[]"); } catch { return []; }
}
function noterAppel(m, entree) {
  try { localStorage.setItem(cleJournal(m), JSON.stringify([{ ...entree, t: Date.now() }, ...journalAppels(m)].slice(0, 30))); } catch { /* stockage bloque */ }
}
export const etatAppel = () => appel;
export const raccrocherAppel = (m) => raccrocher(m);

// ---------------------------------------------------------------- les appels
export async function appeler(m, id, nom) {
  if (appel) { m.ui.toast("Vous êtes déjà en ligne.", "Raccrochez d’abord."); return; }
  if (lireReglages().avion) { m.ui.toast("✈️ Mode avion", "Désactivez-le (Réglages) pour appeler."); return; }
  if (batterie.vide(m)) { m.ui.toast("🪫 Batterie vide", "Branchez le téléphone pour appeler."); return; }
  appel = { avec: id, nom, etat: "appelle", initiateur: true };
  barreAppel(m);
  m.reseau.envoyer({ t: "tel", type: "appel", a: id });
  appel.minuteur = setTimeout(() => { if (appel?.etat === "appelle") { m.ui.toast(`${nom} ne répond pas.`, "Laissez-lui un message vocal ou écrit."); raccrocher(m, true); } }, 30000);
}

export function recevoir(m, msg) {
  if (msg.t === "vocal") return lireVocal(m, msg);
  if (msg.t === "vocal-ok") { m.ui.toast("🎙️ Message vocal envoyé."); return; }
  if (msg.t === "photo") return import("./tel-messages.js").then((x) => x.recevoirPhoto(m, msg));
  if (msg.t === "photo-ok") return import("./tel-messages.js").then((x) => x.photoEnvoyee(m, msg));
  switch (msg.type) {
    case "sonne": {
      if (appel || lireReglages().avion || batterie.vide(m)) { m.reseau.envoyer({ t: "tel", type: "refus", a: msg.de }); if (!appel) { noterAppel(m, { avec: msg.de, nom: msg.nom, sens: "manque" }); m.ui.journaliser("appels", `📞 Appel manqué : ${msg.nom}`, "Téléphone éteint ou en mode avion."); } return; }
      appel = { avec: msg.de, nom: msg.nom, etat: "sonne", initiateur: false };
      sonnerie(m, true);
      m.ui.notifier(`📞 ${msg.nom} vous appelle`, "Appel vocal (le micro va s’activer).", "Décrocher", () => decrocher(m), "appels");
      // « Plus tard » = refuser
      setTimeout(() => { if (appel?.etat === "sonne" && appel.avec === msg.de) { m.reseau.envoyer({ t: "tel", type: "refus", a: msg.de }); finAppel(m); } }, 28000);
      return;
    }
    case "decroche":
      if (!appel || appel.avec !== msg.de) return;
      clearTimeout(appel.minuteur);
      appel.etat = "en cours";
      appel.debut = Date.now();
      barreAppel(m);                 // d'abord la barre (la demande du micro peut durer)
      connecter(m, true);
      return;
    case "signal":
      if (appel?.avec === msg.de) signal(m, msg.donnees);
      return;
    case "refus":
      if (appel?.avec === msg.de || msg.raison) m.ui.toast(msg.raison === "indisponible" ? "Cette personne n’est pas joignable." : `${appel?.nom || "Votre correspondant"} a refusé l’appel.`);
      finAppel(m);
      return;
    case "raccroche":
      if (appel && appel.avec === msg.de) { m.ui.toast("📞 Appel terminé."); finAppel(m); }
      return;
    case "occupe":
      m.ui.toast("📞 Occupé.", "Cette personne est déjà en ligne.");
      finAppel(m);
      return;
    case "absent":
      m.ui.toast("Cette personne n’est plus connectée.");
      finAppel(m);
      return;
    default:
  }
}

export async function decrocher(m) {
  if (!appel || appel.etat !== "sonne") return;
  sonnerie(m, false);
  appel.etat = "en cours";
  appel.debut = Date.now();
  m.reseau.envoyer({ t: "tel", type: "decroche", a: appel.avec });
  barreAppel(m);
  await connecter(m, false);
}

async function micro() {
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
}

// La connexion directe (WebRTC) : celui qui a appele fait l'offre, l'autre repond.
async function connecter(m, offre) {
  const a = appel;
  try {
    a.flux = await micro();
  } catch {
    m.ui.toast("🎙️ Micro refusé ou absent.", "Autorisez le micro pour parler. Vous pouvez quand même écouter.", 5000);
  }
  const pc = new RTCPeerConnection({ iceServers: ICE });
  a.pc = pc;
  a.flux?.getTracks().forEach((t) => pc.addTrack(t, a.flux));
  if (!a.flux) pc.addTransceiver("audio", { direction: "recvonly" });
  pc.onicecandidate = (e) => { if (e.candidate) m.reseau.envoyer({ t: "tel", type: "signal", a: a.avec, donnees: { ice: e.candidate.toJSON() } }); };
  pc.ontrack = (e) => {
    if (!a.audio) { a.audio = new Audio(); a.audio.autoplay = true; }
    a.audio.srcObject = e.streams[0];
    a.audio.play?.().catch(() => {});
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "connected") { a.direct = true; limiterDebit(m, pc); barreAppel(m); }
    if (pc.connectionState === "failed") { a.direct = false; a.echec = true; barreAppel(m); m.ui.toast("Le réseau bloque l’appel direct.", "Passez en messages vocaux (🎙️ dans la barre d’appel).", 6000); }
  };
  if (offre) {
    const o = await pc.createOffer();
    await pc.setLocalDescription(o);
    m.reseau.envoyer({ t: "tel", type: "signal", a: a.avec, donnees: { sdp: pc.localDescription.toJSON() } });
  }
  // les signaux arrives avant que la connexion soit prete
  for (const d of a.enAttente || []) await signal(m, d);
  a.enAttente = [];
  setTimeout(() => { if (appel === a && !a.direct && a.etat === "en cours" && !a.echec) { a.echec = true; barreAppel(m); } }, 15000);
}

// la qualite de la voix depend du reseau du telephone (lib/jeux/telephones.js : voixDebit)
function limiterDebit(m, pc) {
  const debit = telActif(m).cap.voixDebit;
  for (const s of pc.getSenders()) {
    if (s.track?.kind !== "audio") continue;
    try {
      const p = s.getParameters();
      p.encodings = p.encodings?.length ? p.encodings : [{}];
      p.encodings[0].maxBitrate = debit;
      s.setParameters(p).catch(() => {});
    } catch { /* navigateur sans reglage du debit */ }
  }
}

async function signal(m, d) {
  const a = appel;
  if (!a) return;
  if (!a.pc) { (a.enAttente = a.enAttente || []).push(d); return; }
  try {
    if (d.sdp) {
      await a.pc.setRemoteDescription(d.sdp);
      if (d.sdp.type === "offer") {
        const r = await a.pc.createAnswer();
        await a.pc.setLocalDescription(r);
        m.reseau.envoyer({ t: "tel", type: "signal", a: a.avec, donnees: { sdp: a.pc.localDescription.toJSON() } });
      }
    } else if (d.ice) await a.pc.addIceCandidate(d.ice);
  } catch (e) { console.warn("appel", e); }
}

function raccrocher(m, silence = false) {
  if (!appel) return;
  m.reseau.envoyer({ t: "tel", type: appel.etat === "sonne" ? "refus" : "raccroche", a: appel.avec });
  finAppel(m);
  if (!silence) m.ui.toast("📞 Appel terminé.");
}

function finAppel(m) {
  const a = appel;
  appel = null;
  sonnerie(m, false);
  if (!a) return;
  // le journal des appels et la batterie (un appel use la moitie d'un ecran allume)
  const duree = a.debut ? Math.round((Date.now() - a.debut) / 1000) : 0;
  noterAppel(m, { avec: a.avec, nom: a.nom, sens: a.etat === "sonne" ? "manque" : a.initiateur ? "sortant" : "entrant", duree });
  if (a.etat === "sonne") m.ui.journaliser("appels", `📞 Appel manqué : ${a.nom}`, "");
  if (duree) batterie.consommer(m, duree / 120);
  clearTimeout(a.minuteur);
  clearInterval(a.chrono);
  a.flux?.getTracks().forEach((t) => t.stop());
  try { a.pc?.close(); } catch { /* deja fermee */ }
  if (a.audio) a.audio.srcObject = null;
  a.el?.remove();
  m.ui.retirerNotif?.();
}

function barreAppel(m) {
  const a = appel;
  if (!a) return;
  a.el?.remove();
  const temps = h("span", { class: "chrono-appel" });
  const majTemps = () => { if (a.debut) { const s = Math.floor((Date.now() - a.debut) / 1000); temps.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; } };
  clearInterval(a.chrono);
  a.chrono = setInterval(majTemps, 1000);
  majTemps();
  const muet = h("button", { class: "b", type: "button", texte: "🔇 Couper le micro", onclick: () => { const t = a.flux?.getAudioTracks()[0]; if (t) { t.enabled = !t.enabled; muet.textContent = t.enabled ? "🔇 Couper le micro" : "🎙️ Rallumer le micro"; } } });
  a.el = h("div", { class: "barre-appel", role: "status" },
    h("b", { texte: a.etat === "appelle" ? `📞 Appel de ${a.nom}…` : `📞 ${a.nom}` }),
    a.etat === "en cours" ? temps : h("span", { texte: "ça sonne…" }),
    a.etat === "en cours" && a.direct ? h("small", { texte: telActif(m).cap.voixHD ? "voix HD" : "en direct" }) : "",
    a.etat === "en cours" ? muet : "",
    a.etat === "en cours" && (a.echec || !a.direct) ? h("button", { class: "b", type: "button", texte: "🎙️ Message vocal", onclick: () => enregistrerVocal(m, a.avec) }) : "",
    h("button", { class: "b b-rouge", type: "button", texte: "Raccrocher", onclick: () => raccrocher(m) }));
  if (a.etat === "appelle") a.el.firstChild.textContent = `📞 J’appelle ${a.nom}…`;
  m.ui.hud.append(a.el);
}

// une sonnerie douce (deux notes repetees)
function sonnerie(m, on) {
  clearInterval(sonnerie.minuteur);
  if (!on) return;
  const jouer = () => m.ui.sonner?.();
  jouer();
  sonnerie.minuteur = setInterval(() => { if (appel?.etat === "sonne") jouer(); else clearInterval(sonnerie.minuteur); }, 1600);
}

// ---------------------------------------------------------------- les messages vocaux (talkie-walkie)
export async function enregistrerVocal(m, a) {
  let flux;
  try { flux = await micro(); } catch { m.ui.toast("🎙️ Micro refusé ou absent."); return; }
  const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
  let rec;
  try { rec = new MediaRecorder(flux, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 }); } catch { m.ui.toast("Enregistrement impossible sur ce navigateur."); flux.getTracks().forEach((t) => t.stop()); return; }
  const morceaux = [];
  const debut = Date.now();
  rec.ondataavailable = (e) => morceaux.push(e.data);
  rec.onstop = async () => {
    flux.getTracks().forEach((t) => t.stop());
    const blob = new Blob(morceaux, { type: rec.mimeType || type || "audio/webm" });
    const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.readAsDataURL(blob); });
    if (b64.length > 155000) { m.ui.toast("Message trop long.", "15 secondes au plus."); return; }
    m.reseau.envoyer({ t: "vocal", a, son: b64, type: blob.type, duree: Math.round((Date.now() - debut) / 1000) });
  };
  rec.start();
  const fin = h("button", { class: "b b-plein", type: "button", texte: "⏹ Envoyer" });
  const fenetre = h("div", { class: "barre-appel enregistre" }, h("b", { texte: "🔴 Enregistrement… (15 s max)" }), fin);
  m.ui.hud.append(fenetre);
  const arret = () => { if (rec.state !== "inactive") rec.stop(); fenetre.remove(); };
  fin.addEventListener("click", arret);
  setTimeout(arret, 15000);
}

function lireVocal(m, msg) {
  const lire = () => {
    try {
      const octets = Uint8Array.from(atob(msg.son), (c) => c.charCodeAt(0));
      const a = new Audio(URL.createObjectURL(new Blob([octets], { type: msg.type || "audio/webm" })));
      a.play().catch(() => m.ui.toast("Touchez l’écran puis réessayez d’écouter."));
    } catch { m.ui.toast("Message vocal illisible sur cet appareil."); }
  };
  m.ui.notifier(`🎙️ Message vocal de ${msg.nom}`, `${msg.duree || "?"} s`, "Écouter", lire, "messages");
  m.ui.prive?.({ avec: msg.de, nom: msg.nom, texte: "🎙️ (message vocal)", moi: false });
}
