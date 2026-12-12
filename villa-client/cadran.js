// Le tableau de bord du « mode voiture » : un compteur rond (vitesse, rapport, regime moteur, etat de la voiture), comme dans
// les jeux de course. Dessine sur un canvas, mis a jour a chaque image.
export class Cadran {
  constructor(taille = 132) {
    this.taille = taille;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "cadran-voiture";
    this.canvas.width = this.canvas.height = Math.round(taille * (window.devicePixelRatio > 1 ? 2 : 1));
    this.canvas.style.width = this.canvas.style.height = `${taille}px`;
    this.g = this.canvas.getContext("2d");
    this.derniere = "";
  }

  // vmax en km/h ; regime 0..1 ; degats 0..100 ; alt en m (aeronefs, sinon null)
  maj({ kmh, vmax, rapport, regime, degats, alt }) {
    const cle = `${Math.round(kmh)}|${rapport}|${Math.round(regime * 30)}|${Math.round(degats)}|${alt ?? ""}`;
    if (cle === this.derniere) return;
    this.derniere = cle;
    const g = this.g;
    const W = this.canvas.width;
    const k = W / 132;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, 132, 132);
    const c = 66;
    // le fond
    g.beginPath(); g.arc(c, c, 62, 0, Math.PI * 2); g.fillStyle = "rgba(8,14,28,0.72)"; g.fill();
    g.lineWidth = 2; g.strokeStyle = "rgba(255,255,255,0.22)"; g.stroke();
    // l'arc de vitesse (de 135 degres a 405)
    const a0 = Math.PI * 0.75; const a1 = Math.PI * 2.25;
    const frac = Math.max(0, Math.min(1, kmh / vmax));
    g.lineCap = "round"; g.lineWidth = 7;
    g.beginPath(); g.arc(c, c, 52, a0, a1); g.strokeStyle = "rgba(255,255,255,0.14)"; g.stroke();
    g.beginPath(); g.arc(c, c, 52, a0, a0 + (a1 - a0) * frac);
    g.strokeStyle = frac > 0.85 ? "#EF4444" : frac > 0.6 ? "#F59E0B" : "#38BDF8"; g.stroke();
    // les graduations
    g.lineWidth = 1.5; g.strokeStyle = "rgba(255,255,255,0.45)";
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (a1 - a0) * (i / 8);
      g.beginPath(); g.moveTo(c + Math.cos(a) * 43, c + Math.sin(a) * 43); g.lineTo(c + Math.cos(a) * 47, c + Math.sin(a) * 47); g.stroke();
    }
    // la vitesse
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "800 30px system-ui, sans-serif";
    g.fillText(String(Math.round(kmh)), c, c - 4);
    g.font = "600 11px system-ui, sans-serif"; g.fillStyle = "rgba(255,255,255,0.7)";
    g.fillText(alt != null ? "km/h · alt" : "km/h", c, c + 16);
    // le rapport (ou l'altitude)
    g.font = "800 18px system-ui, sans-serif";
    g.fillStyle = rapport < 0 ? "#F59E0B" : "#22C55E";
    g.fillText(alt != null ? `${Math.round(alt)} m` : rapport < 0 ? "R" : rapport === 0 ? "N" : String(rapport), c, c + 38);
    // le regime moteur : une barre sous le compteur
    g.fillStyle = "rgba(255,255,255,0.15)"; g.fillRect(36, 112, 60, 5);
    g.fillStyle = regime > 0.85 ? "#EF4444" : "#FACC15"; g.fillRect(36, 112, 60 * Math.max(0, Math.min(1, regime)), 5);
    // l'etat de la voiture
    if (degats > 0) {
      g.font = "700 11px system-ui, sans-serif";
      g.fillStyle = degats > 60 ? "#EF4444" : "#F59E0B";
      g.fillText(`🔧 ${Math.max(0, 100 - Math.round(degats))} %`, c, 24);
    }
  }
}
