// Le fil entre le navigateur et le serveur de la villa (WebSocket).
// - Il se reconnecte seul, avec une attente qui grandit ET un peu de hasard : si le serveur redemarre,
//   les 200 visiteurs ne reviennent pas tous a la meme seconde.
// - Une connexion qui ne s'ouvre pas a temps est abandonnee et retentee (pas de « Reconnexion… » sans fin) ;
//   le delai grandit a chaque essai (12 s, 20 s, 28 s… 45 s) : un serveur lent mais vivant finit par repondre.
// - Une ligne morte sans le dire (reseau du telephone coupe, veille) est reperee : plus rien recu,
//   pas meme la reponse au ping, pendant 70 s -> on la coupe et on se reconnecte.
// - Au retour du reseau ou quand l'ecran se rallume, on retente tout de suite au lieu d'attendre.
// - Il n'envoie sa position que si elle a change : 20 fois par seconde au plus a pied, 30 au volant.
// - Le ping est mesure (this.rtt, en ms) toutes les 4 s : le rejeu des autres joueurs s'en sert pour compenser le delai.
// - Codes de fermeture du serveur : 4001 = villa ouverte sur un autre appareil (pause),
//   4003 = banni ou expulse, 4008 = villa pleine (on reessaie plus tard), 4009 = trop de messages.

import { preparerEnvoi } from "./interpolation.js";

const SILENCE_MAX = 70000;

export class Reseau {
  constructor(surMessage, surEtat) {
    this.surMessage = surMessage;
    this.surEtat = surEtat;
    this.ws = null;
    this.essais = 0;
    this.ferme = false;
    this.enAttente = false;   // vrai pendant l'attente avant un nouvel essai ordinaire
    this.vu = 0;              // dernier message recu du serveur
    this.rtt = 0;             // aller-retour mesure (ms : le plus petit des 5 derniers) ; 0 tant qu'on ne l'a pas
    this.pings = [];
    this.pingT = 0;
    this.dernierMessage = null;
    addEventListener("online", () => this.relancer());
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.verifier(); });
  }

  ouvrir() {
    clearTimeout(this.minuteur);
    clearTimeout(this.delai);
    this.ferme = false;
    this.enAttente = false;
    this.dernierMessage = null;   // un vieux « pleine » ne doit pas expliquer la fin de la connexion suivante
    const ancien = this.ws;
    this.ws = null;
    if (ancien && ancien.readyState < 2) { try { ancien.close(1000, "remplacee"); } catch { /* deja fermee */ } }
    const adresse = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/villa/entrer${this.ville && this.ville !== "afrique" ? `?ville=${encodeURIComponent(this.ville)}` : ""}`;
    this.surEtat("connexion");
    let ws;
    try {
      ws = new WebSocket(adresse);
    } catch {
      this.reessayer();
      return;
    }
    this.ws = ws;
    const delai = Math.min(45000, 12000 + 8000 * this.essais);
    this.delai = setTimeout(() => { if (this.ws === ws && ws.readyState === 0) this.couper(ws); }, delai);
    ws.onopen = () => {
      clearTimeout(this.delai);
      this.essais = 0;
      this.dejaOuvert = true;
      this.vu = Date.now();
      this.surEtat("ouvert");
      clearInterval(this.battement);
      // ping : chaque seconde pendant les 6 premieres, puis toutes les 4 s (le tout premier, pendant l'arrivee, est souvent lent : il ne compte pas)
      let tic = 0;
      this.pings = [];
      this.battement = setInterval(() => {
        if (this.ws !== ws) return;
        if (Date.now() - this.vu > SILENCE_MAX) { this.couper(ws); return; }
        tic++;
        if (tic < 2 || (tic > 7 && tic % 4)) return;
        this.pingT = performance.now();
        this.envoyer({ t: "ping" });
      }, 1000);
    };
    ws.onmessage = (e) => {
      this.vu = Date.now();
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === "pong") {
        // on garde le plus petit des 5 derniers : un pong retarde par une file d'attente ne dit rien du trajet
        if (this.pingT) {
          const d = performance.now() - this.pingT;
          this.pingT = 0;
          if (d >= 0 && d < 5000) { this.pings.push(d); if (this.pings.length > 5) this.pings.shift(); this.rtt = Math.min(...this.pings); }
        }
        return;
      }
      this.dernierMessage = m;
      // Refus (banni, villa pleine) : le message arrive tout de suite, la fermeture parfois 10 s plus tard.
      // On n'attend pas : on ferme nous-memes et on affiche l'ecran qui convient.
      if (m.t === "banni" || m.t === "pleine") { this.fin(ws, m.t === "banni" ? 4003 : 4008, ""); try { ws.close(); } catch { /* deja fermee */ } return; }
      this.surMessage(m);
    };
    ws.onclose = (e) => this.fin(ws, e.code, e.reason);
  }

  // La connexion est finie (fermee par le serveur, ou refus recu) : pause, ecran d'attente ou nouvel essai.
  fin(ws, code, raison) {
    if (this.ws !== ws || this.ferme) return;
    clearInterval(this.battement);
    clearTimeout(this.delai);
    this.ws = null;
    const d = this.dernierMessage;
    if (code === 4001) { this.surEtat("ailleurs", raison); return; }
    if (code === 4003 || d?.t === "banni") { this.surEtat("banni", d?.t === "banni" ? d : {}); return; }
    if (code === 4008 || d?.t === "pleine") {
      const attente = 20000 + Math.random() * 25000;
      this.surEtat("pleine", { attente, ...(d?.t === "pleine" ? d : {}) });
      this.minuteur = setTimeout(() => this.ouvrir(), attente);
      return;
    }
    if (code === 4009) { this.surEtat("coupe", 5000); this.minuteur = setTimeout(() => this.ouvrir(), 5000 + Math.random() * 3000); return; }
    this.reessayer();
  }

  // Abandonner une connexion qui ne repond plus (sa fermeture tardive sera ignoree) et retenter.
  couper(ws) {
    if (this.ws !== ws) return;
    clearInterval(this.battement);
    clearTimeout(this.delai);
    this.ws = null;
    try { ws.close(); } catch { /* deja fermee */ }
    this.reessayer();
  }

  reessayer() {
    this.essais++;
    const base = Math.min(20000, 1000 * 2 ** Math.min(5, this.essais - 1));
    const attente = base * (0.6 + Math.random() * 0.8);
    // Jamais connecte apres 3 essais alors que la page, elle, s'est chargee : le WebSocket est bloque sur ce reseau
    // (VPN, Relais prive iCloud, bloqueur de pub, pare-feu...) ; on le dit au joueur au lieu d'un « Reconnexion… » muet.
    this.surEtat(!this.dejaOuvert && this.essais >= 3 ? "bloque" : "coupe", attente);
    this.enAttente = true;
    this.minuteur = setTimeout(() => this.ouvrir(), attente);
  }

  // Le reseau revient : si on attendait un nouvel essai ordinaire, on le fait tout de suite
  // (pas pour « villa pleine », « banni » ou « ouverte ailleurs », qui ont leurs propres regles).
  relancer() {
    if (this.ferme || !this.enAttente) return;
    this.essais = 0;
    this.ouvrir();
  }

  // L'ecran se rallume : la connexion a pu mourir pendant la veille sans que le navigateur le sache.
  verifier() {
    if (this.enAttente) { this.relancer(); return; }
    const ws = this.ws;
    if (!ws || ws.readyState !== 1 || Date.now() - this.vu < 20000) return;
    const avant = this.vu;
    this.envoyer({ t: "ping" });
    setTimeout(() => { if (this.ws === ws && this.vu === avant) this.couper(ws); }, 6000);
  }

  // Reprendre ici (apres une pause « ouverte sur un autre appareil ») : on se reconnecte, l'autre fenetre se met en pause.
  reprendre() {
    this.essais = 0;
    this.ouvrir();
  }

  envoyer(m) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
  }

  // Appelee a chaque image (le calcul est dans interpolation.js : preparerEnvoi).
  position(x, z, r, a, y, maintenant) {
    const m = preparerEnvoi(this.emission || (this.emission = {}), x, z, r, a, y, maintenant, this.rtt);
    if (m) this.envoyer(m);
  }

  fermer() {
    this.ferme = true;
    this.enAttente = false;
    clearTimeout(this.minuteur);
    clearTimeout(this.delai);
    clearInterval(this.battement);
    try { this.ws?.close(); } catch { /* deja fermee */ }
  }
}
