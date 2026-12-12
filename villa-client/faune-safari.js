// La FAUNE du parc national de la Savane (Akwabie), L19 : eléphants, girafes, lions, hippopotames, crocodiles, impalas et buffles qui vivent
// dans l'enclos « safari » (errent d'un lieu a l'autre, broutent, se reposent a l'ombre, boivent au point d'eau, fuient le joueur ou sa
// voiture puis reviennent). Les regles (graine, temps, mouvements) sont dans lib/jeux/faune-safari.js ; ici : le dessin et la boucle.
//
// DECOR LOCAL, jamais des joueurs : rien n'est envoye au serveur, aucun message, aucun nom, aucun argent, rien dans la liste des joueurs ni le
// radar. Les animaux ne bloquent aucun vehicule (aucune collision enregistree) : ce sont eux qui s'ecartent.
// Cout : rien tant que le joueur est a plus de RAYON_ACTIF m du parc ; les modeles (animaux-3d.js) sont charges UNE fois puis clones ;
// plafond d'animaux par qualite ; les animaux loin sont mis a jour une image sur quatre ; l'ombre seulement pres ; boucle sous try/catch,
// eteinte apres 5 erreurs (comme frontiere.js).
import { CircleGeometry, Group, Mesh, RingGeometry } from "three";
import { instanceAnimal } from "./animaux-3d.js";
import { matiere } from "./graphisme.js";
import { construireScene, dansParc, etatGroupe, fente, garde, hache, pas, peupler } from "../lib/jeux/faune-safari.js";

// hote : { racine (le monde de la carte, en coordonnees de la carte), libre, hauteur, surEau, decalage { x, z } (carte -> monde) }
export function creerSafari(moteur, C, hote) {
  const enclos = (C.enclos || []).find((e) => e.id === "safari"); if (!enclos) return null;
  const qualite = moteur.qualite === "ultra" ? "haute" : (moteur.qualite || "haute");
  const S = construireScene({ poly: enclos.poly, hauteur: hote.hauteur, surEau: hote.surEau, graineNum: 20241116 });
  const P = peupler(S, qualite);
  const RAYON_ACTIF = qualite === "haute" ? 420 : qualite === "moyenne" ? 300 : 220;       // au-dela (depuis le bord du parc) : aucun calcul
  const RAYON_AFF = qualite === "haute" ? 340 : qualite === "moyenne" ? 230 : 170;          // un animal n'est cree et dessine que dans ce rayon autour de la camera
  const RAYON_OMBRE = 110;                                                                    // l'ombre portee seulement pres
  const groupe = new Group(); groupe.name = "faune"; groupe.userData.sansElagage = true; hote.racine.add(groupe);
  // le point d'eau : un disque d'eau a plat, avec sa berge de boue (decor : aucune collision, on le traverse a pied)
  const E = S.etang;
  const etang = new Group(); etang.name = "faune-etang"; etang.userData.sansElagage = true; etang.userData.sansOmbre = true;
  const boue = new Mesh(new RingGeometry(E.r - 1, E.r + 5, 40), matiere(moteur, { color: "#7B6542", roughness: 1 })); boue.rotation.x = -Math.PI / 2; boue.position.set(E.x, E.y - 0.02, E.z); boue.userData.sansOmbre = true;
  const eau = new Mesh(new CircleGeometry(E.r, 40), matiere(moteur, { color: "#3C7A8C", roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.93 })); eau.rotation.x = -Math.PI / 2; eau.position.set(E.x, E.y + 0.015, E.z); eau.userData.sansOmbre = true;
  etang.add(boue); etang.add(eau); groupe.add(etang);

  const sol = hote.hauteur; const dec = hote.decalage || { x: 0, z: 0 };
  let temps = null;                                            // (le plan de tournage peut figer l'heure : safari.temps(t))
  const maintenant = () => (temps !== null ? temps : Date.now() / 1000);           // l'heure du monde : la meme pour tous les joueurs, sans message
  let joueurPrec = null; let vJoueur = 0; let image = 0;
  const menaces = []; const lions = [];

  const creer = (a) => {
    if (a.inst || a.omis) return;
    const e = a.esp;
    try {
      a.inst = instanceAnimal(e.modele, { hauteur: e.hauteur * a.echelle, teinte: e.teinte });
      a.inst.pret.catch(() => { a.omis = true; if (a.inst) a.inst.groupe.visible = false; });       // un modele qui manque : l'animal est omis, sans erreur
      a.inst.groupe.rotation.order = "YXZ"; a.inst.groupe.visible = false; a.inst.groupe.userData.safari = true; groupe.add(a.inst.groupe);
    } catch { a.omis = true; }
  };
  const ombre = (a, v) => { if (a.ombre === v || !a.inst?.etat.pret) return; a.ombre = v; a.inst.groupe.traverse((o) => { if (o.isMesh) o.castShadow = v; }); };

  const boucle = garde((dt, t, camera) => {
    // le parc est loin : rien du tout (pas de modele, pas de calcul)
    const cx = camera.position.x; const cz = camera.position.z; const b = S.bbox;
    const dPark = Math.hypot(Math.max(b.x0 - cx, 0, cx - b.x1), Math.max(b.z0 - cz, 0, cz - b.z1));
    const tournage = P.groupes.some((g) => g.tournage);
    if (dPark > RAYON_ACTIF && !tournage) { if (groupe.visible) groupe.visible = false; return; }
    groupe.visible = true;
    const h = maintenant(); const d = Math.min(dt, 0.1); image++;
    // le joueur (en carte) et sa vitesse : a pied ou au volant, sa position suit
    menaces.length = 0; lions.length = 0;
    const jc = moteur.controles?.pos;
    if (jc) {
      const jx = jc.x - dec.x; const jz = jc.z - dec.z;
      if (joueurPrec && d > 0) vJoueur += (Math.hypot(jx - joueurPrec.x, jz - joueurPrec.z) / d - vJoueur) * Math.min(1, d * 4);
      joueurPrec = { x: jx, z: jz };
      menaces.push({ x: jx, z: jz, v: vJoueur, predateur: false });
    }
    for (const a of P.animaux) if (a.esp.modele === "lion" && a.init) lions.push(a);
    for (const l of lions) menaces.push({ x: l.x, z: l.z, v: 0, predateur: true });                         // (les lions : l'effroi des troupeaux, sans chasse ni violence)
    const env = { libre: hote.libre };
    for (const a of P.animaux) {
      if (a.omis) continue;
      const dist = Math.hypot(a.x - cx, a.z - cz); const connu = a.init;
      if (connu && dist > RAYON_AFF + 40) {                                                    // loin : cache, et oublie (il se replacera sur sa place a son retour)
        if (a.inst) a.inst.groupe.visible = false; a.init = false; a.etat = "suivre"; continue;
      }
      if (!connu) { pas(S, a, h, 0, menaces, env); const dd = Math.hypot(a.x - cx, a.z - cz); if (dd > RAYON_AFF) { a.init = false; continue; } }
      creer(a); if (a.omis || !a.inst?.etat.pret) { a.init = false; continue; }          // (modele pas encore charge : on le placera a son arrivee)
      // loin (plus de 120 m) : une image sur quatre, avec le temps cumule
      const loin = dist > 120; a.cumul = (a.cumul || 0) + d;
      if (loin && (image + (a.rang | 0)) % 4 !== 0) continue;
      const dtA = a.cumul; a.cumul = 0;
      // (les menaces sont celles de CE joueur : un animal effraye revient tout seul ensuite)
      pas(S, a, h, dtA, menaces, env);
      const g = a.inst.groupe; g.visible = true;
      // le sol : l'eau a son niveau, le reste suit le relief ; hippopotames et crocodiles s'enfoncent
      const eauAnimal = a.groupe.forme === "bain" || a.groupe.forme === "rive";
      const y = eauAnimal ? E.y - (a.groupe.forme === "bain" ? 0.9 * a.immersion + 0.05 : 0.2 * a.immersion) : sol(a.x, a.z);
      g.position.set(a.x, y, a.z); g.rotation.y = a.cap;
      // la tete : baissee pour brouter ou boire (les modeles sans squelette n'ont pas l'animation « Eating » : un salut lent du corps)
      const baisse = a.etat === "suivre" && (a.activite === "brouter" || a.activite === "boire");
      const nod = baisse ? 0.16 + Math.sin(t * 0.8 + a.rang * 1.7) * 0.05 : 0;
      g.rotation.x += (nod - g.rotation.x) * Math.min(1, dtA * 2);
      if (baisse && a.inst.etat.actions.Eating && (a.pause -= dtA) <= 0) { a.inst.special("Eating"); a.pause = 4 + hache(a.rang, (h / 5) | 0) * 5; }
      a.inst.maj(dtA, a.v);
      ombre(a, dist < RAYON_OMBRE);
    }
  }, { max: 5, surArret: (e) => { groupe.visible = false; console.warn("faune du parc national : arretee apres 5 erreurs", e); } });

  const api = {
    S, P, groupe, qualite,
    maj(dt, t, camera) { boucle(dt, t, camera); },
    etat: () => boucle.etat(),
    // L'ATELIER DE TOURNAGE (bande-annonce) : place un troupeau d'elephants et de girafes en marche pres d'un point du MONDE, sans toucher au jeu.
    //   __villa.safari.tournage({ x, z, cap, v })           x, z : coordonnees du monde ; cap : direction (rad, 0 = vers +z) ; v : m/s (1,2 par defaut)
    //   __villa.safari.tournage(null)                        : tout redevient normal ;   __villa.safari.temps(secondes | null) : fige l'heure du parc
    tournage(o) {
      for (const g of P.groupes) if (g.id === "elephants" || g.id === "girafes") {
        g.tournage = o ? { x: o.x - dec.x + (g.id === "girafes" ? Math.cos(o.cap || 0) * 24 : 0), z: o.z - dec.z - (g.id === "girafes" ? Math.sin(o.cap || 0) * 24 : 0), cap: o.cap || 0, v: o.v ?? 1.2, t0: maintenant() } : null;
      }
      for (const a of P.animaux) { a.init = false; a.etat = "suivre"; }
    },
    temps(v) { temps = v === null || v === undefined ? null : Number(v); for (const a of P.animaux) a.init = false; },
    dansLeParc: (x, z) => dansParc(S.poly, x - dec.x, z - dec.z, 0),
    // (outils : ou voulue, et que fait le groupe, a l'instant t)
    place: (a, t) => fente(S, a, t), groupeA: (g, t) => etatGroupe(S, g, t), maintenant, decalage: dec,
  };
  return api;
}
