// Le RELEVE de l'appli Banque (P2) : une ligne datee par mouvement d'argent (motif, montant), gardee sur cet appareil.
// Le serveur ne change pas : il envoie le solde (`vie`), les gains (`gain`) et les achats (`achat`), dans un ordre qui varie.
// On attend un court silence (700 ms) puis on rapproche tout ce qui est arrive :
//  - le changement de solde est partage entre les motifs annonces (gain, achat, achat confirme dans la fenetre de confirmation) ;
//  - le reste, sans motif connu (revenus passifs, charges, taxes...), forme une ligne qui le dit : « non détaillé » plutot que rien.
// Les gains passifs ne cachent donc plus les debits : chaque mouvement est une ligne a part, avec son signe.
const MAX_LIGNES = 80;
const SILENCE_MS = 700;            // le calme qui suit le dernier message avant de ranger les mouvements
const FENETRE_MS = 8000;           // un motif annonce plus de 8 s avant le solde n'a rien a voir avec lui
const DOUBLON_MS = 1500;           // « objectif » puis « gain » annoncent la meme somme : un seul motif
const VAGUE_PLUS = "Revenu non détaillé (loyers, intérêts, entreprises…)";
const VAGUE_MOINS = "Dépense ou prélèvement non détaillé (charges, taxes, remboursement…)";

export class Releve {
  // « planifier » : ce qui lance solder() apres le silence (essais : une fonction vide, puis solder() a la main)
  constructor(cle = null, horloge = () => Date.now(), planifier = (f) => setTimeout(f, SILENCE_MS)) {
    this.cle = cle;
    this.horloge = horloge;
    this.planifier = planifier;
    this.dernier = null;           // le dernier solde connu
    this.attente = 0;              // le changement de solde pas encore range
    this.indices = [];             // les motifs annonces, pas encore ranges : { montant, motif, t }
    this.lignes = [];              // du plus recent au plus ancien : { t, montant, motif, vague }
    this.activite = 0;             // l'heure du dernier message recu
    this.surChangement = null;     // appele quand une ligne s'ajoute (l'appli Banque se redessine)
    this.charger();
  }

  charger() {
    if (!this.cle) return;
    try { const a = JSON.parse(localStorage.getItem(this.cle) || "[]"); if (Array.isArray(a)) this.lignes = a.filter((x) => x && Number.isFinite(x.montant)).slice(0, MAX_LIGNES); } catch { /* stockage indisponible */ }
  }

  garder() {
    if (!this.cle) return;
    try { localStorage.setItem(this.cle, JSON.stringify(this.lignes)); } catch { /* stockage indisponible */ }
  }

  ajouter(montant, motif, vague = false, t = this.horloge()) {
    this.lignes.unshift({ t, montant, motif, vague });
    this.lignes.length = Math.min(this.lignes.length, MAX_LIGNES);
  }

  // le serveur envoie le nouveau solde
  solde(argent) {
    if (!Number.isFinite(argent)) return;
    if (this.dernier === null) { this.dernier = argent; return; }
    const delta = Math.round(argent - this.dernier);
    this.dernier = argent;
    if (!delta) return;
    this.attente += delta;
    this.activite = this.horloge();
    this.planifier(() => this.solder());
  }

  // le serveur annonce un gain (montant > 0) ou un achat (montant < 0) avec son motif
  indice(montant, motif) {
    if (!Number.isFinite(montant) || !montant || !motif) return;
    const maintenant = this.horloge();
    // meme somme annoncee deux fois d'affilee (« objectif » puis « gain ») : on garde le premier motif
    if (this.indices.some((i) => i.montant === montant && maintenant - i.t <= DOUBLON_MS)) return;
    // le solde a deja ete range, avec une ligne « non détaillée » qui correspond : on la nomme
    const v = this.lignes.find((x) => x.vague && maintenant - x.t <= FENETRE_MS && Math.sign(x.montant) === Math.sign(montant) && Math.abs(x.montant) >= Math.abs(montant));
    if (v && !this.attente) {
      if (Math.abs(v.montant) === Math.abs(montant)) { v.motif = motif; v.vague = false; }
      else { v.montant -= montant; this.lignes.splice(this.lignes.indexOf(v), 0, { t: v.t, montant, motif, vague: false }); }
      this.garder();
      this.surChangement?.();
      return;
    }
    this.indices.push({ montant, motif, t: maintenant });
    this.activite = maintenant;
    if (this.attente) this.planifier(() => this.solder());
  }

  // range les mouvements arrives : motifs annonces d'un cote, changement de solde de l'autre
  solder() {
    const maintenant = this.horloge();
    this.indices = this.indices.filter((i) => maintenant - i.t <= FENETRE_MS);
    let reste = this.attente;
    this.attente = 0;
    if (!reste) return;
    // un sous-ensemble des motifs dont la somme est EXACTEMENT le changement (ex. achat de 250 000 F + objectif de 5 000 F d'un meme coup) ;
    // sinon, un par un tant qu'ils vont dans le sens du changement sans le depasser
    const n = Math.min(this.indices.length, 8);
    let choisis = null;
    for (let masque = 1; masque < (1 << n) && !choisis; masque++) {
      let somme = 0;
      for (let k = 0; k < n; k++) if (masque & (1 << k)) somme += this.indices[k].montant;
      if (Math.round(somme) === reste) choisis = this.indices.slice(0, n).filter((_, k) => masque & (1 << k));
    }
    if (!choisis) {
      choisis = [];
      let r = reste;
      for (const i of this.indices) if (Math.sign(i.montant) === Math.sign(r) && Math.abs(i.montant) <= Math.abs(r)) { choisis.push(i); r -= i.montant; }
    }
    for (const i of choisis) { this.ajouter(i.montant, i.motif); reste -= i.montant; }
    this.indices = this.indices.filter((i) => !choisis.includes(i));
    if (reste) this.ajouter(reste, reste > 0 ? VAGUE_PLUS : VAGUE_MOINS, true);
    this.garder();
    this.surChangement?.();
  }

  // les lignes, a jour (range ce qui attend depuis assez longtemps)
  lire() {
    if (this.attente && this.horloge() - this.activite >= SILENCE_MS) this.solder();
    return this.lignes;
  }
}

// « 14/11 06:22 »
export function dateCourte(t) {
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
