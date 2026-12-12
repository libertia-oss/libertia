// Le casino Late EN 3D (M6, premier lieu) : les rouleaux des machines a sous tournent sur l'ecran de la machine, la bille de la roulette se pose dans la case
// du numero tire. Le SERVEUR tire au sort et paie (villa-serveur/ville-casino.js) : ici on ne fait que montrer son resultat (casino-monde-calcul.js,
// calcul pur teste par outils/essai_casino_monde.mjs). Le panneau (casino.js) garde la mise et l'argent ; les des et le pile ou face restent dans le panneau.
// Les objets sont ajoutes a la scene par `racine.add` : le moteur graphique (graphisme.js) les eclaire, leur donne ombres et halo.
import { CanvasTexture, Mesh, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from "three";
import { lumineux, matiere } from "./graphisme.js";
import * as K from "./casino-monde-calcul.js";

const PORTEE_MACHINE = 6;               // on joue a la machine la plus proche, a moins de 6 m
const RAYON_DISQUE = 0.55;              // meme valeur que le disque de ville.js
const RAYON_BILLE = 0.45;

// la bande des symboles (1 colonne, un symbole par case de 128 px)
function dessinerBande(canvas) {
  const N = K.BANDE.length; const c = 128;
  canvas.width = c; canvas.height = c * N;
  const g = canvas.getContext("2d");
  g.fillStyle = "#0B0B12"; g.fillRect(0, 0, c, c * N);
  g.textAlign = "center"; g.textBaseline = "middle"; g.font = `${Math.round(c * 0.66)}px sans-serif`;
  K.BANDE.forEach((s, i) => { g.fillStyle = "#FFFFFF"; g.fillText(s, c / 2, c * i + c / 2 + 4); g.fillStyle = "#D4A62A"; g.fillRect(8, c * i + c - 3, c - 16, 3); });
}
// la roue : 37 cases colorees et numerotees. Une case d'angle θ (K.angleDuNumero) est dessinee la ou le disque (cylindre three.js, face du dessus) place le point
// local (sin θ, cos θ) : uv = (0,5 + 0,5 ρ cos θ ; 0,5 + 0,5 ρ sin θ) ; en pixels : x = cx + ρ cos θ, y = cy − ρ sin θ.
function dessinerRoue(canvas) {
  const T = 512; canvas.width = T; canvas.height = T;
  const g = canvas.getContext("2d"); const c = T / 2; const R = T / 2 - 4; const demi = Math.PI / K.ROUE.length;
  g.fillStyle = "#3A1A0A"; g.fillRect(0, 0, T, T);
  K.ROUE.forEach((n) => {
    const a = K.angleDuNumero(n);
    g.beginPath(); g.moveTo(c, c); g.arc(c, c, R, -(a + demi), -(a - demi)); g.closePath();
    g.fillStyle = K.couleurDeCase(n); g.fill();
    g.strokeStyle = "#D4A62A"; g.lineWidth = 2; g.stroke();
    g.fillStyle = "#F8FAFC"; g.font = "bold 24px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(n), c + R * 0.8 * Math.cos(a), c - R * 0.8 * Math.sin(a));
  });
  g.beginPath(); g.arc(c, c, R * 0.52, 0, Math.PI * 2); g.fillStyle = "#1F2937"; g.fill(); g.strokeStyle = "#D4A62A"; g.lineWidth = 4; g.stroke();
}
export const decalageBande = (p) => { const N = K.BANDE.length; return (((1 - (p + 1) / N) % 1) + 1) % 1; };       // (la case de rang p est vue quand offset.y = 1 − (p+1)/N)

// moteur : le moteur graphique (matiere() suit le niveau de qualite) ; racine : le groupe de la ville ; machines : V.MACHINES_LATE ([{ i, x, z }], repere de la ville) ; plateau / disque / bille : la roulette de ville.js
export function creerCasino3D({ moteur = null, racine, machines, disque = null, bille = null, ox = 0, oz = 0, creerCanvas = () => document.createElement("canvas") }) {
  const bande = new CanvasTexture((() => { const c = creerCanvas(); dessinerBande(c); return c; })());
  bande.colorSpace = SRGBColorSpace; bande.wrapT = RepeatWrapping; bande.repeat.set(1, 1 / K.BANDE.length);
  const geo = new PlaneGeometry(0.24, 0.5);
  const parMachine = machines.map((mc) => {
    const rouleaux = [0, 1, 2].map((j) => {
      const tex = bande.clone(); tex.needsUpdate = true; tex.wrapT = RepeatWrapping; tex.repeat.set(1, 1 / K.BANDE.length); tex.offset.y = decalageBande(0);
      const m = new Mesh(geo, lumineux({ map: tex, color: 0xffffff }));
      m.position.set(mc.x - 0.27 + j * 0.27, 1.45, mc.z + 0.503);
      m.userData.sansOmbre = true;
      racine.add(m);
      return { tex, mesh: m };
    });
    return { mc, rouleaux, etat: null };
  });
  // la roulette : la roue peinte sur le disque, la bille dans le repere du disque
  if (disque) {
    const roue = new CanvasTexture((() => { const c = creerCanvas(); dessinerRoue(c); return c; })());
    roue.colorSpace = SRGBColorSpace;
    const ancienne = disque.material;
    disque.material = matiere(moteur, { map: roue, roughness: 0.4 });
    ancienne?.dispose?.();
  }
  let billeEtat = null;
  const poserBille = (a) => { if (bille) bille.position.set(RAYON_BILLE * Math.sin(a), 0.09, RAYON_BILLE * Math.cos(a)); };
  let temps = 0;

  const plusProche = (pos) => {
    if (!pos) return null;
    const lx = pos.x - ox; const lz = pos.z - oz;
    let meilleure = null; let d = PORTEE_MACHINE;
    for (const p of parMachine) { const e = Math.hypot(p.mc.x - lx, p.mc.z + 1 - lz); if (e < d) { d = e; meilleure = p; } }
    return meilleure;
  };
  return {
    // la mise est partie : les rouleaux (ou la bille) tournent en attendant le serveur
    lancer(jeu, pos) {
      if (jeu === "machine") { const p = plusProche(pos); if (p) p.etat = { t0: temps, tRes: null, cibles: null }; return Boolean(p); }
      if (jeu === "roulette" && bille) { billeEtat = { t0: temps, tRes: null, numero: null }; return true; }
      return false;
    },
    // le serveur a repondu : on s'arrete sur SON tirage. Rend la duree (ms) de l'animation, ou 0 si rien n'est visible (le panneau montre alors tout de suite).
    arreter(jeu, msg, pos) {
      if (jeu === "machine") {
        const p = plusProche(pos);
        const cibles = Array.isArray(msg?.rouleaux) ? msg.rouleaux.map(K.rangDuSymbole) : [];
        if (!p || cibles.length !== 3 || cibles.some((c) => c < 0)) { if (p) p.etat = null; return 0; }
        if (!p.etat) p.etat = { t0: temps, tRes: null, cibles: null };
        p.etat.tRes = temps - p.etat.t0; p.etat.cibles = cibles;
        return Math.round(K.T_FIN_MACHINE * 1000);
      }
      if (jeu === "roulette" && bille) {
        if (!Number.isFinite(K.angleDuNumero(msg?.numero))) { billeEtat = null; return 0; }
        if (!billeEtat) billeEtat = { t0: temps, tRes: null, numero: null };
        billeEtat.tRes = temps; billeEtat.numero = msg.numero;
        return Math.round(K.T_BILLE * 1000);
      }
      return 0;
    },
    // pas de reponse (delai depasse, panneau ferme) : tout s'arrete sans resultat
    annuler() { for (const p of parMachine) p.etat = null; billeEtat = null; },
    maj(dt) {
      temps += dt;
      for (const p of parMachine) {
        const e = p.etat; if (!e || e.fini) continue;
        const t = temps - e.t0;
        let tousArretes = e.tRes != null;
        p.rouleaux.forEach((r, i) => {
          const pos = K.positionRouleau(i, t, e.tRes, e.cibles ? e.cibles[i] : -1);
          r.tex.offset.y = decalageBande(pos);
          if (e.tRes != null && t < e.tRes + K.T_ARRET[Math.min(i, K.T_ARRET.length - 1)]) tousArretes = false;
        });
        if (tousArretes) p.etat = { ...e, fini: true };          // (les rouleaux restent sur le resultat ; un nouveau lancer repart de zero)
      }
      if (billeEtat && bille) {
        if (billeEtat.tRes == null) poserBille(K.angleBilleAttente(temps - billeEtat.t0));
        else poserBille(K.angleBille(temps - billeEtat.tRes, billeEtat.numero));
      }
    },
    // pour les bancs : l'etat lisible (aucun acces au GPU)
    _etat: () => ({ machines: parMachine.map((p) => ({ x: p.mc.x, z: p.mc.z, actif: Boolean(p.etat), offsets: p.rouleaux.map((r) => r.tex.offset.y) })), billeEtat }),
  };
}
