// Les animaux de compagnie (cote serveur) : adopter a l'animalerie, acheter la nourriture et les soins, et en prendre soin
// facon Sims. Le serveur tient les comptes (argent, besoins, lien) ; le navigateur demande et montre. Les besoins des animaux
// baissent avec le temps : on les recalcule a chaque lecture (voir lib/jeux/animaux.js, majAnimal).
import * as V from "../lib/jeux/ville.js";
import * as A from "../lib/jeux/animaux.js";
import { entree } from "../lib/jeux/surs.js";
import { baseDeVille } from "../lib/jeux/pays.js";
import * as Regions from "../lib/jeux/cartes/regions.js";
import { LIEUX } from "../lib/jeux/cartes/donnees/index.js";

const nettoyer = (t, max) => String(t || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function installerAnimaux(Villa) {
  const P = Villa.prototype;

  // ce que voit le navigateur : chaque animal, a jour (besoins, humeur, niveau de lien) + le sac de soins
  P.vueAnimaux = function (id) {
    const v = this.vieDe(id);
    if (!v) return { liste: [], soins: {} };
    const t = Date.now();
    return {
      soins: v.soinsAnimaux,
      liste: v.animaux.map((a) => {
        A.majAnimal(a, t);
        return { id: a.id, espece: a.espece, nom: a.nom, couleur: a.couleur, ne: a.ne, malade: a.malade, lien: a.lien, niveau: A.niveauLien(a.lien), suivant: A.ptsPourNiveau(A.niveauLien(a.lien) + 1), trucs: a.trucs, mode: a.mode === "maison" ? "maison" : "suit",
          besoins: Object.fromEntries(Object.entries(a.besoins).map(([k, x]) => [k, Math.round(x)])), humeur: A.humeurAnimal(a),
          pauses: Object.fromEntries(Object.entries(a.pauses || {}).map(([k, fin]) => [k, Math.max(0, fin - t)])) };
      }),
    };
  };

  P.actionAnimal = async function (ws, moi, m, maintenant) {
    const v = this.vieDe(moi.id) || await this.chargerVie(moi.id);
    const refus = (message) => this.envoyer(ws, { t: "erreur", message });
    const ici = this.posLocale(moi);
    // dans le MONDE du pays (salle de la capitale) : pres d'une animalerie (ou d'un autre lieu de ce type) de la carte du pays
    const presMonde = (id) => {
      const pays = Regions.paysDeCapitale(this.villeId()); if (!pays || moi.monde !== pays) return false;
      const R = Regions.REGIONS[pays]; return (entree(LIEUX, pays) || []).some(([t, x, z]) => t === id && Math.hypot(moi.x - (x + R.x0), moi.z - (z + R.z0)) <= 90);
    };
    const pres = (id, marge = 6) => {
      if (presMonde(id)) return true;
      if (!ici) return false;
      const L = this.pv.lieu(id);
      return L && ici.x > L.x0 - marge && ici.x < L.x1 + marge && ici.z > L.z0 - marge && ici.z < L.z1 + marge;
    };
    const fini = () => { this.garderVie(moi.id); this.envoyerVie(moi.id); };
    switch (m.action) {
      // ---------------- l'animalerie : adopter
      case "animal-adopter": {
        if (!pres("animalerie")) return refus("Les animaux s’adoptent à l’animalerie de Soléra.");
        const E = entree(A.ESPECES, String(m.espece));
        if (!E) return;
        if (E.exotique && baseDeVille(this.villeId()) !== E.exotique) return refus(`${E.emoji} ${E.nom} : un animal sauvage, il ne s’adopte qu’en Akwabie.`);
        if (v.animaux.length >= A.MAX_ANIMAUX) return refus(`Vous avez déjà ${A.MAX_ANIMAUX} animaux : c’est le maximum.`);
        if (!this.payerVille(ws, moi.id, E.prix, E.nom)) return;
        this.venteBusiness?.("animalerie", E.prix);
        const couleur = E.couleurs.includes(m.couleur) ? m.couleur : E.couleurs[0];
        const nom = nettoyer(m.nom, 16) || E.noms[Math.floor(Math.random() * E.noms.length)];
        const id = `a${maintenant.toString(36)}${Math.floor(Math.random() * 1000).toString(36)}`;
        v.animaux.push(A.nouvelAnimal(m.espece, nom, couleur, id, maintenant));
        // un petit sac de bienvenue : de quoi tenir quelques jours
        for (const [k, n] of [[E.aliment, 5], ["friandise", 3], ["jouet", 3], ["shampoing", 1]]) v.soinsAnimaux[k] = Math.min(30, (v.soinsAnimaux[k] || 0) + n);
        this.compter(moi.id, "animaux");
        this.objectif(moi.id, "animal");
        this.envoyer(ws, { t: "achat", texte: `${E.emoji} ${nom} rejoint votre famille !`, prix: E.prix });
        return fini();
      }
      // ---------------- l'animalerie : acheter nourriture, jouets, shampoing
      case "animal-acheter": {
        if (!pres("animalerie")) return refus("Les produits pour animaux se vendent à l’animalerie.");
        const p = entree(A.PRODUITS, String(m.produit));
        if (!p) return;
        const lots = Math.max(1, Math.min(5, Math.floor(Number(m.lots) || 1)));
        if ((v.soinsAnimaux[m.produit] || 0) + p.lot * lots > 60) return refus("Votre sac est plein pour ce produit.");
        if (!this.payerVille(ws, moi.id, p.prix * lots, `${p.nom} ×${lots}`)) return;
        this.venteBusiness?.("animalerie", p.prix * lots);
        v.soinsAnimaux[m.produit] = (v.soinsAnimaux[m.produit] || 0) + p.lot * lots;
        this.envoyer(ws, { t: "achat", texte: `${p.emoji} ${p.nom} : +${p.lot * lots}`, prix: p.prix * lots });
        return fini();
      }
      // ---------------- il me suit partout, ou il reste a la maison (dans le jardin de ma parcelle)
      case "animal-mode": {
        const a = v.animaux.find((x) => x.id === m.id);
        if (!a) return;
        const mode = m.mode === "maison" ? "maison" : "suit";
        if (mode === "maison" && !v.parcelle) return refus("Pour laisser ton animal à la maison, il te faut une maison (réclame une parcelle ou achète une maison).");
        a.mode = mode;
        this.envoyer(ws, { t: "achat", texte: mode === "maison" ? `🏡 ${a.nom} garde la maison` : `🐾 ${a.nom} te suit partout`, prix: 0 });
        return fini();
      }
      case "animal-renommer": {
        const a = v.animaux.find((x) => x.id === m.id);
        const nom = nettoyer(m.nom, 16);
        if (!a || !nom) return;
        a.nom = nom;
        return fini();
      }
      // ---------------- le veterinaire (a l'animalerie)
      case "animal-soigner": {
        const a = v.animaux.find((x) => x.id === m.id);
        if (!a) return;
        if (!pres("animalerie")) return refus("Le vétérinaire est à l’animalerie.");
        A.majAnimal(a, maintenant);
        if (!a.malade && Math.min(...Object.values(a.besoins)) > 25) return refus(`${a.nom} se porte bien : pas besoin du vétérinaire.`);
        if (!this.payerVille(ws, moi.id, A.SOIN_VETO.prix, `le vétérinaire pour ${a.nom}`)) return;
        a.malade = false;
        for (const k of Object.keys(a.besoins)) a.besoins[k] = Math.max(a.besoins[k], 55);
        a.lien += 3;
        this.envoyer(ws, { t: "achat", texte: `🩺 ${a.nom} est soigné et remis sur pied`, prix: A.SOIN_VETO.prix });
        return fini();
      }
      // ---------------- les soins du quotidien
      case "animal-soin": {
        const a = v.animaux.find((x) => x.id === m.id);
        const E = a && A.ESPECES[a.espece];
        if (!a || !E) return;
        A.majAnimal(a, maintenant);
        const soin = String(m.soin);
        const b = a.besoins;
        a.pauses = a.pauses || {};
        if ((a.pauses[soin] || 0) > maintenant) return refus(`${a.nom} a besoin d’un moment avant de recommencer.`);
        const consommer = (cle) => { if (!(v.soinsAnimaux[cle] > 0)) return false; v.soinsAnimaux[cle]--; if (!v.soinsAnimaux[cle]) delete v.soinsAnimaux[cle]; return true; };
        const borne = (x) => Math.max(0, Math.min(100, x));
        let texte = ""; let lien = 1;
        switch (soin) {
          case "nourrir": {
            const friand = m.friandise === true;
            if (!friand && b.faim > 92) return refus(`${a.nom} n’a pas faim.`);
            if (!consommer(friand ? "friandise" : E.aliment)) return refus(`Il vous faut ${friand ? "des friandises" : A.PRODUITS[E.aliment].nom.toLowerCase()} (à l’animalerie).`);
            if (friand) { b.faim = borne(b.faim + 10); b.joie = borne(b.joie + 14); b.affection = borne(b.affection + 10); texte = `🍬 ${a.nom} adore sa friandise !`; }
            else { b.faim = borne(b.faim + 45); b.joie = borne(b.joie + 4); texte = `${A.PRODUITS[E.aliment].emoji} ${a.nom} se régale.`; }
            break;
          }
          case "boire":
            if (b.soif > 92) return refus(`${a.nom} n’a pas soif.`);
            b.soif = borne(b.soif + 60);
            texte = `💧 ${a.nom} boit à grandes gorgées.`; lien = 0;
            break;
          case "caresser":
            if (b.affection >= 90) lien = 0;                        // deja comble : le calin fait plaisir, mais ne fait plus monter le lien
            b.affection = borne(b.affection + 15); b.joie = borne(b.joie + 8);
            this.ajouterBesoins(moi.id, { social: 3, loisirs: 2 });
            texte = `💗 ${a.nom} adore les câlins. ${E.cri}`;
            break;
          case "jouer":
            if (a.malade) return refus(`${a.nom} est malade : il ne veut pas jouer.`);
            if (b.energie < 15) return refus(`${a.nom} est trop fatigué pour jouer : laissez-le dormir.`);
            if (!consommer("jouet")) return refus("Il vous faut un jouet (à l’animalerie).");
            b.joie = borne(b.joie + 28); b.energie = borne(b.energie - 12); b.affection = borne(b.affection + 5); b.faim = borne(b.faim - 4);
            this.ajouterBesoins(moi.id, { loisirs: 6, social: 2 });
            texte = `🎾 ${a.nom} s’éclate !`; lien = 2;
            break;
          case "laver":
            if (!E.lave) return refus(`${a.nom} se lave tout seul.`);
            if (b.hygiene > 85) return refus(`${a.nom} est déjà tout propre.`);
            if (!consommer("shampoing")) return refus("Il vous faut du shampoing pour animaux (à l’animalerie).");
            b.hygiene = borne(b.hygiene + 70); b.joie = borne(b.joie - 3);
            texte = `🧼 ${a.nom} est propre comme un sou neuf.`;
            break;
          case "promener":
            if (!E.promenade) return refus(`${a.nom} ne se promène pas en laisse.`);
            if (!ici) return refus("La promenade se fait dans les rues de Soléra.");
            if (a.malade) return refus(`${a.nom} est malade.`);
            if (b.energie < 25) return refus(`${a.nom} est trop fatigué pour une promenade.`);
            b.joie = borne(b.joie + 30); b.energie = borne(b.energie - 18); b.hygiene = borne(b.hygiene - 8); b.soif = borne(b.soif - 10);
            this.ajouterBesoins(moi.id, { loisirs: 10, social: 4, energie: -4 });
            this.gagner(moi.id, { xp: 8 }, `🐾 Promenade avec ${a.nom}`);
            texte = `🐾 Belle promenade avec ${a.nom} !`; lien = 3;
            break;
          case "coucher":
            if (b.energie > 85) return refus(`${a.nom} n’a pas sommeil.`);
            b.energie = borne(b.energie + 55); b.faim = borne(b.faim - 5); b.soif = borne(b.soif - 6);
            texte = `😴 ${a.nom} fait une bonne sieste.`; lien = 0;
            break;
          case "dresser": {
            if (a.malade) return refus(`${a.nom} est malade.`);
            const niveau = A.niveauLien(a.lien);
            if (a.trucs >= E.trucs.length) return refus(`${a.nom} connaît déjà tous ses tours !`);
            if (a.trucs >= niveau - 1) return refus(`Il faut un lien plus fort avec ${a.nom} pour lui apprendre un nouveau tour (niveau ${a.trucs + 2}).`);
            if (!consommer("friandise")) return refus("Il faut une friandise pour récompenser l’apprentissage.");
            b.energie = borne(b.energie - 10); b.joie = borne(b.joie + 10);
            const truc = E.trucs[a.trucs];
            a.trucs++;
            this.gagner(moi.id, { xp: 25 }, `🎓 ${a.nom} a appris : ${truc}`);
            texte = `🎓 ${a.nom} a appris un tour : « ${truc} » !`; lien = 4;
            break;
          }
          default: return;
        }
        a.pauses[soin] = maintenant + (A.PAUSES[soin] || 4000);
        const avant = A.niveauLien(a.lien);
        a.lien += lien;
        if (A.niveauLien(a.lien) > avant) this.envoyer(ws, { t: "animal-niveau", id: a.id, nom: a.nom, niveau: A.niveauLien(a.lien) });
        this.compter(moi.id, "soinsanimaux");
        this.envoyer(ws, { t: "animal-ok", id: a.id, soin, texte, trucs: soin === "dresser" ? E.trucs[a.trucs - 1] : null });
        return fini();
      }
      default:
    }
  };
}
