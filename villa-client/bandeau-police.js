// Le bandeau de police (G3) : UN seul message compact pour toutes les alertes d'un policier en service.
// Il montre la plus recente, un compteur « +3 » (les alertes arrivees depuis qu'il est affiche) et un bouton qui ouvre
// la liste dans l'appli Police du telephone. Plus de grande banniere ni de ligne d'alerte dans la carte du HUD.
// Classe « danger » : jamais masque par les niveaux d'affichage (voir affichage.js et villa.css).
import { h } from "./interface.js";

export const DUREE_BANDEAU = 12000;

export class BandeauPolice {
  // ui : l'Interface (ui.hud) ; ouvrirListe : ouvre l'appli Police du telephone
  constructor(ui, ouvrirListe) {
    this.ui = ui;
    this.ouvrirListe = ouvrirListe;
    this.n = 0;
    this.minuteur = null;
    this.elTitre = h("b", { class: "bp-titre" });
    this.elSous = h("small", { class: "bp-sous" });
    this.elPlus = h("span", { class: "bp-plus", hidden: true });
    this.elBouton = h("button", { class: "b bp-liste", type: "button", "aria-label": "Ouvrir la liste des alertes dans l’appli Police", texte: "📱 Liste", onclick: () => { this.masquer(); this.ouvrirListe(); } });
    this.el = h("div", { class: "bandeau-police danger", role: "status", hidden: true },
      h("div", { class: "bp-texte" }, this.elTitre, this.elSous), this.elPlus, this.elBouton);
  }

  // une alerte arrive : elle prend la place de la precedente, le compteur monte
  alerte(texte, sous = "") {
    if (!this.el.isConnected) this.ui.hud.append(this.el);
    this.n = this.el.hidden ? 0 : this.n + 1;
    this.elTitre.textContent = `🚨 ${texte}`;
    this.elSous.textContent = sous;
    this.elPlus.textContent = `+${this.n}`;
    this.elPlus.hidden = this.n === 0;
    this.el.hidden = false;
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.masquer(), DUREE_BANDEAU);
  }

  masquer() {
    clearTimeout(this.minuteur);
    this.el.hidden = true;
    this.n = 0;
  }

  // on quitte le service : plus rien ne reste a l'ecran
  retirer() {
    this.masquer();
    this.el.remove();
  }

  get visible() { return !this.el.hidden; }
}
