// Le garage de Soléra : on y repare ses voitures abimees (chocs). Le prix suit la gravite et la valeur de la voiture.
import { nomVilleActive as NV } from "./ville-active.js";
import * as Vie from "../lib/jeux/vie.js";
import * as Lux from "../lib/jeux/vehicules-luxe.js";
import { Box3, BoxGeometry, CircleGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, SphereGeometry, WebGLRenderer } from "three";
import { lumineux, matiere } from "./graphisme.js";
import { AVATAR_DEFAUT, creerAvatar } from "./avatar.js";
import { creerVehicule } from "./conduite.js";
import { h } from "./interface.js";
import { tuto } from "./metiers.js";
import { brancherDefilement, barreDefilement, indexVoisin } from "./defilement.js";

const f = Vie.francs;

// Un petit rendu 3D a part (UN seul pour toutes les voitures : on change la voiture montree, on n'en cree pas une par voiture).
// Renvoie { toile, ok, montrer(type, peinture, perso), fermer }.
export function creerApercuVoiture() {
  const toile = document.createElement("canvas");
  toile.className = "apercu-voiture";
  let rendu = null; let scene = null; let cam = null; let voiture = null; let boucle = 0;
  try {
    rendu = new WebGLRenderer({ canvas: toile, antialias: true, alpha: true });
    rendu.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    scene = new Scene();
    scene.add(new HemisphereLight("#ffffff", "#5a6070", 1.7));
    const soleil = new DirectionalLight("#ffffff", 2.4); soleil.position.set(4, 7, 5); scene.add(soleil);
    const socle = new Mesh(new CircleGeometry(4.2, 48), new MeshStandardMaterial({ color: "#2A2F38", roughness: 0.4, metalness: 0.3 }));
    socle.rotation.x = -Math.PI / 2; scene.add(socle);
    cam = new PerspectiveCamera(32, 2, 0.1, 100);
    let a = 0.6;
    const tourner = () => {
      boucle = requestAnimationFrame(tourner);
      if (!toile.isConnected || document.hidden) return;
      const l = toile.clientWidth || 360; const hh = toile.clientHeight || 200;
      if (toile.width !== Math.round(l * rendu.getPixelRatio())) { rendu.setSize(l, hh, false); cam.aspect = l / hh; cam.updateProjectionMatrix(); }
      a += 0.006;
      const L = (voiture?.userData.demiLongueur || 2.3) * 2;
      const dist = Math.max(5.5, L * 1.45);
      cam.position.set(Math.sin(a) * dist, 1.6 + L * 0.12, Math.cos(a) * dist);
      cam.lookAt(0, 0.6, 0);
      rendu.render(scene, cam);
    };
    tourner();
  } catch { rendu = null; }
  return {
    toile,
    ok: Boolean(rendu),
    montrer: (type, peinture, perso = null) => {
      if (!scene) return;
      if (voiture) { scene.remove(voiture); voiture.traverse((o) => { o.geometry?.dispose?.(); }); }
      voiture = creerVehicule(type, peinture || Vie.VEHICULES[type]?.couleur || "#888888", null, perso);
      scene.add(voiture);
    },
    fermer: () => { cancelAnimationFrame(boucle); try { rendu?.dispose(); rendu?.forceContextLoss(); } catch { /* deja libere */ } },
  };
}

// Les fleches de part et d'autre de l'apercu (atelier, garage auto) : renvoie { el, maj(nom) }
function apercuAvecFleches(toile, precedent, suivant) {
  const nom = h("div", { class: "defile-nom" });
  const el = h("div", { class: "apercu-defile" },
    toile,
    h("button", { class: "b defile-fleche defile-gauche", type: "button", title: "Voiture précédente", "aria-label": "Voiture précédente", texte: "◀", onclick: precedent }),
    h("button", { class: "b defile-fleche defile-droite", type: "button", title: "Voiture suivante", "aria-label": "Voiture suivante", texte: "▶", onclick: suivant }),
    nom);
  return { el, maj: (texte, avecFleches) => { nom.textContent = texte; el.classList.toggle("sans-fleches", !avecFleches); for (const b of el.querySelectorAll(".defile-fleche")) b.hidden = !avecFleches; } };
}

// ---------------------------------------------------------------- la voiture REELLE devant l'atelier (B13)
// Plus de fenetre qui cache la ville : si la voiture du joueur est garee (ou conduite) a moins de PORTEE_ATELIER metres de lui,
// la reparation se joue sur elle (capot leve, mecanicien penche dessus, etincelles) et l'apercu de personnalisation est pose sur elle.
// Le prix affiche n'est qu'une indication : le serveur recalcule et DEBITE (voiture-reparer, perso-acheter) ; le client n'envoie jamais de prix
// et ne marque jamais une voiture « reparee » : il attend que la vie envoyee par le serveur le dise.
export const PORTEE_ATELIER = 30;                  // metres entre le joueur et sa voiture
export const DUREE_REPARATION = 2.8;               // secondes de mise en scene (la voiture n'est reparee que quand le serveur l'a dit)
export const ATTENTE_SERVEUR = 4;                  // secondes : sans reponse du serveur (refus, panne), la mise en scene s'arrete

const distanceAuJoueur = (m, groupe) => {
  const pj = m.joueur?.groupe?.position;
  return pj && groupe ? Math.hypot(groupe.position.x - pj.x, groupe.position.z - pj.z) : Infinity;
};
// la voiture reelle du joueur, de ce modele, devant l'atelier : { groupe, entite, conduite } ou null
export function voitureReelle(m, type) {
  const vv = m.vieVille;
  const vo = vv?.volant;
  if (vo && vo.type === type && vo.groupe?.parent && !vo.info?.volee) return { groupe: vo.groupe, entite: vo, conduite: true };
  const g = vv?.maVoitureGaree?.();
  if (g && g.type === type && g.groupe?.parent && distanceAuJoueur(m, g.groupe) <= PORTEE_ATELIER) return { groupe: g.groupe, entite: g, conduite: false };
  return null;
}

// la boite de la voiture dans SON repere (nez vers +z), quelle que soit sa place dans la ville
function boiteLocale(groupe) {
  const { position, rotation, scale } = groupe;
  const p = position.clone(); const r = rotation.clone(); const sc = scale.clone();
  position.set(0, 0, 0); rotation.set(0, 0, 0); scale.set(1, 1, 1);
  groupe.updateMatrixWorld(true);
  const b = new Box3().setFromObject(groupe);
  position.copy(p); rotation.copy(r); scale.copy(sc);
  groupe.updateMatrixWorld(true);
  return b.isEmpty() ? new Box3().set({ x: -0.9, y: 0, z: -2.2 }, { x: 0.9, y: 1.4, z: 2.2 }) : b;
}
const jeter = (racine) => racine.traverse((o) => { o.geometry?.dispose?.(); const mat = o.material; if (mat) for (const x of Array.isArray(mat) ? mat : [mat]) x.dispose?.(); });

// La mise en scene d'une reparation : un decor (capot leve, compartiment moteur, mecanicien, outil, etincelles) pose sur la voiture
// reelle. maj(dt) l'avance ; fin() retire TOUT (aucun objet ne reste dans la scene). `fabrique` : le mecanicien (change dans le banc).
export function miseEnSceneReparation(m, reel, type, fabrique = null) {
  const groupe = reel.groupe;
  const decor = new Group();
  decor.userData.sansOmbre = true;
  const b = boiteLocale(groupe);
  const L = b.max.z - b.min.z; const l = (b.max.x - b.min.x) * 0.82;
  const haut = b.min.y + (b.max.y - b.min.y) * 0.55;
  const avant = b.max.z; const long = Math.max(0.5, L * 0.26); const charniere = avant - long - 0.03;
  const peinture = m.vieVille?.vie?.perso?.[type]?.peinture || Vie.VEHICULES[type]?.couleur || "#888888";
  const baie = new Mesh(new BoxGeometry(l * 0.92, 0.05, long * 0.9), matiere(m, { color: "#15181D", roughness: 0.8, metalness: 0.3 }));
  baie.position.set(0, haut + 0.03, avant - long / 2 - 0.02);
  const pivot = new Group();
  pivot.position.set(0, haut + 0.05, charniere);
  const panneau = new Mesh(new BoxGeometry(l, 0.05, long), matiere(m, { color: peinture, roughness: 0.25, metalness: 0.6 }));
  panneau.position.z = long / 2;
  pivot.add(panneau);
  decor.add(baie, pivot);
  // le mecanicien : devant le nez, face a la voiture, penche sur le moteur
  let meca = null;
  try { meca = (fabrique || creerAvatar)({ ...AVATAR_DEFAUT, tenue: "tshirt", couleurTenue: "#F59E0B", bas: "#1F3B5C" }, { nom: "Mécanicien", couleur: "#F59E0B" }); } catch { meca = null; }
  if (meca?.groupe) {
    meca.groupe.userData.sansGraphisme = true;
    meca.groupe.position.set(0, 0, avant + 0.95);
    meca.groupe.rotation.y = Math.PI;
    decor.add(meca.groupe);
  }
  // la cle a molette qui va et vient et les etincelles (ce qui brille passe par lumineux() : halo la nuit)
  const cle = new Mesh(new BoxGeometry(0.06, 0.06, 0.5), matiere(m, { color: "#9CA3AF", roughness: 0.3, metalness: 0.9 }));
  decor.add(cle);
  const etincelles = [];
  for (let i = 0; i < 6; i++) { const e = new Mesh(new SphereGeometry(0.035, 6, 5), lumineux({ color: 0xffc247, intensite: 1.6 })); decor.add(e); etincelles.push(e); }
  groupe.add(decor);
  let t = 0; let ferme = false; let ouverture = 0; let fini = false;
  const etat = {
    decor, pivot, meca, duree: 0,
    // 0 = capot ferme, 1 = leve : monte pendant la reparation, redescend quand elle est finie ou refusee
    get ouverture() { return ouverture; },
    get fini() { return fini; },
    maj(dt, travaille = true) {
      if (ferme) return;
      t += dt; etat.duree += dt;
      ouverture = Math.max(0, Math.min(1, ouverture + (travaille ? 1 : -1) * dt * 1.6));
      pivot.rotation.x = -ouverture * 1.15;
      baie.visible = ouverture > 0.05;
      const bat = Math.sin(t * 9);
      cle.position.set(0.25, haut + 0.25 + bat * 0.05, avant - long * 0.5);
      cle.rotation.y = bat * 0.5;
      for (let i = 0; i < etincelles.length; i++) {
        const e = etincelles[i];
        const k = (t * 1.7 + i / etincelles.length) % 1;
        e.visible = travaille && ouverture > 0.6;
        e.position.set(0.25 + Math.sin(i * 2.1) * 0.25 * k, haut + 0.2 + k * 0.5 - k * k * 0.4, avant - long * 0.5 + Math.cos(i * 1.7) * 0.25 * k);
      }
      if (meca) {
        try { meca.animer?.(dt, t, 0); } catch { /* sans animation */ }
        meca.groupe.rotation.x = -(0.32 + Math.sin(t * 9) * 0.05) * (travaille ? 1 : 0.2);
      }
      if (!travaille && ouverture <= 0) { fini = true; }
    },
    fin() {
      if (ferme) return;
      ferme = true;
      groupe.remove(decor);
      try { meca?.liberer?.(); } catch { /* deja libere */ }
      jeter(decor);
    },
  };
  return etat;
}

// Reparer ma voiture : sur la voiture reelle s'il y en a une devant l'atelier, sinon comme avant (message seul).
// Renvoie { sur: true, scene } si la mise en scene joue (pour le banc), ou { sur: false }.
let reparationEnCours = null;
export function reparerSurPlace(m, type, { fabrique = null, horloge = (f) => requestAnimationFrame(f) } = {}) {
  const vv = m.vieVille;
  const envoyer = () => m.reseau.envoyer({ t: "vie", action: "voiture-reparer", type });          // jamais de prix : le serveur le calcule et le debite
  const reel = voitureReelle(m, type);
  if (!reel) { envoyer(); return { sur: false }; }
  if (reparationEnCours) return { sur: true, scene: reparationEnCours.scene, deja: true };
  const degatsAvant = Math.round(((vv.vie || {}).degats || {})[type] || 0);
  const scene = miseEnSceneReparation(m, reel, type, fabrique);
  const suivi = { scene, type };
  reparationEnCours = suivi;
  envoyer();
  let tPrec = null; let reponse = false;
  const boucle = (maintenant) => {
    if (reparationEnCours !== suivi) return;
    const dt = tPrec === null ? 0 : Math.min(0.1, (maintenant - tPrec) / 1000);
    tPrec = maintenant;
    // le serveur a repondu quand la vie envoyee montre moins de degats ; sinon on attend, puis on rend la voiture telle quelle (refus)
    const degats = Math.round(((vv.vie || {}).degats || {})[type] || 0);
    if (degats < degatsAvant) reponse = true;
    const travaille = !(reponse ? scene.duree >= DUREE_REPARATION : scene.duree >= ATTENTE_SERVEUR);
    scene.maj(dt, travaille);
    if (scene.fini) { scene.fin(); reparationEnCours = null; vv.panneauVie?.(); return; }
    horloge(boucle);
  };
  horloge(boucle);
  return { sur: true, scene, suivi };
}
export const reparationAffichee = () => Boolean(reparationEnCours);
export function abandonnerReparation() { if (reparationEnCours) { reparationEnCours.scene.fin(); reparationEnCours = null; } }

// L'apercu de personnalisation sur la voiture REELLE (garee, pas celle ou l'on est assis) : la vraie voiture est cachee le temps de
// l'apercu et remplacee par une copie a la place exacte, repeinte a chaque choix. fin() rend la vraie voiture, sans rien laisser.
// `fabrique` (creerVehicule) change dans le banc. Renvoie null s'il n'y a pas de voiture garee de ce modele devant l'atelier.
export function apercuSurVoiture(m, type, fabrique = creerVehicule) {
  const reel = voitureReelle(m, type);
  if (!reel || reel.conduite) return null;
  const entite = reel.entite;
  const origine = reel.groupe;
  let copie = null;
  const retirer = () => { if (copie) { copie.removeFromParent(); jeter(copie); copie = null; } };
  return {
    entite,
    montrer(peinture, perso) {
      retirer();
      copie = fabrique(type, peinture || Vie.VEHICULES[type]?.couleur || "#888888", entite.modele || null, perso);
      copie.userData.apercuAtelier = true;
      copie.position.copy(origine.position); copie.rotation.copy(origine.rotation); copie.scale.copy(origine.scale);
      origine.parent?.add(copie);
      origine.visible = false;
    },
    get copie() { return copie; },
    fin() {
      retirer();
      // (la voiture garee a pu etre refaite entre-temps par le serveur : on rend visible celle qui est la maintenant)
      const actuelle = entite.groupe || origine;
      actuelle.visible = true; origine.visible = true;
    },
  };
}

export function ouvrirGarage(m) {
  const vv = m.vieVille;
  const corps = h("div", { class: "comptoir" });
  const apercu = creerApercuVoiture();
  let choisie = null;                       // la voiture montree (le defilement la change)
  let liste = [];
  const etatTexte = (k) => { const d = Math.round(((vv.vie || {}).degats || {})[k] || 0); return d ? `État : ${100 - d} % (abîmée)` : "État : neuve ✅"; };
  const barre = barreDefilement({ precedent: () => aller(-1), suivant: () => aller(1) });
  const fleches = apercuAvecFleches(apercu.toile, () => aller(-1), () => aller(1));
  const aller = (pas) => { if (liste.length < 2) return; choisie = liste[indexVoisin(liste.indexOf(choisie), liste.length, pas)]; dessiner(); };
  const dessiner = () => {
    const vie = vv.vie || {};
    const degats = vie.degats || {};
    const mes = (vie.vehicules || []).filter((k) => Vie.VEHICULES[k] && Vie.VEHICULES[k].sorte !== "velo" && !Vie.VEHICULES[k].cache);
    liste = mes;
    if (!mes.includes(choisie)) choisie = mes.find((k) => (degats[k] || 0) > 0) || mes[0] || null;
    if (choisie && apercu.vu !== choisie) { apercu.vu = choisie; apercu.montrer(choisie); }
    const dc = Math.round(degats[choisie] || 0);
    const coutC = choisie ? Vie.coutReparation(choisie, dc) : 0;
    barre.maj({ n: mes.length, i: mes.indexOf(choisie), texte: choisie ? `${Vie.VEHICULES[choisie].emoji} ${Vie.VEHICULES[choisie].nom}` : "", etat: choisie ? `${etatTexte(choisie)} · ${mes.indexOf(choisie) + 1}/${mes.length}` : "" });
    fleches.maj(choisie ? Vie.VEHICULES[choisie].nom : "", false);          // (la barre en dessous porte déjà les flèches)
    const reparer = (k) => { reparerSurPlace(m, k); };
    corps.replaceChildren(
      tuto("garage", "Comment ça marche ?", [
        "Quand tu percutes une voiture, un mur ou un autre joueur, ta voiture s’abîme (et celle que tu touches aussi). Elle perd de la puissance, puis tombe en panne.",
        "Ici, choisis ta voiture (flèches ◀ ▶, touches gauche/droite ou glisse du doigt) et paie la réparation : plus elle est abîmée et chère, plus ça coûte.",
        "Les espaces privés (bar, supermarché…) sont interdits aux voitures : amende !",
      ]),
      h("p", { class: "note", texte: `Votre argent : ${f(vie.argent || 0)}.` }),
      choisie && apercu.ok ? fleches.el : "",
      choisie ? barre.el : "",
      choisie ? h("div", { class: "rangee garage-actions" }, h("button", { class: "b b-plein", type: "button", texte: dc ? `🔧 Réparer ${Vie.VEHICULES[choisie].nom} · ${f(coutC)}` : "Rien à réparer", disabled: !dc || (!vie.admin && (vie.argent || 0) < coutC) ? true : undefined, onclick: () => reparer(choisie) })) : "",
      mes.length ? h("ul", { class: "articles" }, ...mes.map((k) => {
        const d = Math.round(degats[k] || 0);
        const cout = Vie.coutReparation(k, d);
        const li = h("li", { class: `garage-ligne${k === choisie ? " choisie" : ""}` },
          h("span", { texte: `${Vie.VEHICULES[k].emoji} ${Vie.VEHICULES[k].nom}` }),
          h("small", { texte: d ? `État : ${100 - d} % (abîmée)` : "État : neuve ✅" }),
          h("button", { class: "b b-plein", type: "button", texte: d ? `🔧 Réparer · ${f(cout)}` : "Rien à réparer", disabled: !d || (!vie.admin && (vie.argent || 0) < cout) ? true : undefined, onclick: (e) => { e.stopPropagation(); reparer(k); } }));
        li.addEventListener("click", () => { if (choisie !== k) { choisie = k; dessiner(); } });
        return li;
      })) : h("p", { class: "note", texte: "Vous n’avez pas encore de voiture : voyez la concession." }),
      mes.some((k) => Lux.personnalisable(k)) || vie.admin ? h("button", { class: "b b-plein", type: "button", texte: "🎨 Atelier de personnalisation (peinture, jantes, néons, vitres…)", onclick: () => ouvrirAtelier(m) }) : "");
  };
  const commandes = brancherDefilement(apercu.toile, { precedent: () => aller(-1), suivant: () => aller(1) });
  dessiner();
  vv.panneauVie = dessiner;
  const devant = (vv.vie?.vehicules || []).some((k) => voitureReelle(m, k));          // sa voiture est devant l'atelier : panneau compact, la reparation se voit dans la ville
  m.ui.ouvrirPanneau(`🔧 Garage Auto ${NV()}`, corps, { large: !devant, onFermer: () => { if (vv.panneauVie === dessiner) vv.panneauVie = null; commandes.fermer(); apercu.fermer(); } });
}

// ---------------------------------------------------------------- l'atelier de personnalisation
// On choisit sa voiture, puis peinture (nuancier + couleur libre) et finition, jantes, vitres teintees, neons, kit aileron,
// plaque. L'apercu 3D tourne et suit chaque choix ; le prix s'affiche ligne par ligne ; le serveur verifie et fait payer.
export function ouvrirAtelier(m) {
  const vv = m.vieVille;
  const vie = vv.vie || {};
  const miens = Object.keys(Vie.VEHICULES).filter((k) => Lux.personnalisable(k) && (vie.admin || (vie.vehicules || []).includes(k)));
  if (!miens.length) { m.ui.toast("Aucun véhicule à personnaliser", "Les voitures et motos du catalogue (concession) se personnalisent ici."); return; }
  // la voiture qu'on conduit (ou celle garee devant le garage), sinon la plus chere
  miens.sort((a, b) => Vie.VEHICULES[b].prix - Vie.VEHICULES[a].prix);
  const actuelle = vv.volant?.type || vv.maVoitureGaree?.()?.type;
  let type = miens.includes(actuelle) ? actuelle : miens[0];
  let choix = { ...(vie.perso?.[type] || {}) };
  const corps = h("div", { class: "comptoir atelier" });
  // l'apercu 3D (UN petit rendu a part, detruit a la fermeture) et le defilement entre les vehicules
  const apercu = creerApercuVoiture();
  const toile = apercu.toile;
  const rendu = apercu.ok;
  // l'apercu sur la voiture REELLE garee devant l'atelier (sinon le petit rendu a part)
  let surReelle = null;
  const poserSurReelle = () => { surReelle?.fin(); surReelle = apercuSurVoiture(m, type); };
  poserSurReelle();
  const aller = (pas) => {
    if (miens.length < 2) return;
    type = miens[indexVoisin(miens.indexOf(type), miens.length, pas)];
    choix = { ...(vv.vie?.perso?.[type] || {}) };
    poserSurReelle();
    majApercu(); dessiner();
  };
  const fleches = apercuAvecFleches(toile, () => aller(-1), () => aller(1));
  const majApercu = () => { const perso = Lux.normaliserPerso(choix); if (surReelle) surReelle.montrer(choix.peinture, perso); else apercu.montrer(type, choix.peinture, perso); };
  const pastilles = (liste, valeur, choisir, rond = true) => h("div", { class: "nuancier" }, ...liste.map(([nom, c]) => h("button", {
    type: "button", title: nom, "aria-label": nom, class: `pastille${(valeur || null) === (c || null) ? " choisie" : ""}${rond ? "" : " carre"}`,
    style: c ? { background: c } : { background: "repeating-linear-gradient(45deg,#444 0 4px,#222 4px 8px)" }, onclick: () => choisir(c),
  })));
  const puces = (options, valeur, choisir) => h("div", { class: "onglets-vitrine" }, ...options.map(([v, nom]) => h("button", { class: `b${v === valeur ? " b-plein" : ""}`, type: "button", texte: nom, onclick: () => choisir(v) })));
  const dessiner = () => {
    const D = Vie.VEHICULES[type];
    const avant = vv.vie?.perso?.[type] || {};
    const apres = Lux.normaliserPerso(choix);
    const { total, lignes } = Lux.prixPerso(D.prix, avant, apres);
    fleches.maj(`${D.emoji} ${D.nom} · ${miens.indexOf(type) + 1}/${miens.length}`, miens.length > 1);
    const changer = (cle, val) => { choix = { ...choix, [cle]: val }; if (val === null || val === undefined || val === "" || val === false) delete choix[cle]; majApercu(); dessiner(); };
    corps.replaceChildren(
      miens.length > 1 ? h("label", {}, "Véhicule : ", h("select", { onchange: (e) => { type = e.target.value; choix = { ...(vv.vie?.perso?.[type] || {}) }; poserSurReelle(); majApercu(); dessiner(); } },
        ...miens.map((k) => h("option", { value: k, selected: k === type ? true : undefined, texte: `${Vie.VEHICULES[k].emoji} ${Vie.VEHICULES[k].nom}` })))) : h("p", { texte: `${D.emoji} ${D.nom}` }),
      surReelle ? h("p", { class: "note", texte: "👀 L’aperçu est posé sur votre voiture, devant l’atelier : regardez-la dans la ville." }) : rendu ? fleches.el : h("p", { class: "note", texte: "(Aperçu 3D indisponible sur cet appareil.)" }),
      h("h4", { texte: "🎨 Peinture" }),
      pastilles(Lux.NUANCIER, apres.peinture || null, (c) => changer("peinture", c)),
      h("label", { class: "couleur-libre" }, "Couleur libre : ", h("input", { type: "color", value: apres.peinture || D.couleur || "#888888", onchange: (e) => changer("peinture", e.target.value) })),
      puces(Object.entries(Lux.FINITIONS).map(([k, F]) => [k, F.nom]), apres.finition, (v) => changer("finition", v)),
      h("h4", { texte: "🛞 Jantes" }),
      pastilles([["D’origine", null], ...Lux.COULEURS_JANTES], apres.jantes || null, (c) => changer("jantes", c)),
      h("h4", { texte: "🕶️ Vitres" }),
      puces(Lux.VITRES.map((n, i) => [i, n]), apres.vitres || 0, (v) => changer("vitres", v)),
      h("h4", { texte: "💡 Néons sous la caisse" }),
      pastilles(Lux.NEONS, apres.neon || null, (c) => changer("neon", c)),
      Vie.VEHICULES[type]?.sorte === "voiture" ? h("label", { class: "case" }, h("input", { type: "checkbox", checked: apres.kit ? true : undefined, onchange: (e) => changer("kit", e.target.checked) }), " Kit aileron sport") : "",
      h("label", {}, "Plaque (8 caractères) : ", h("input", { type: "text", maxlength: "8", value: apres.plaque || "", placeholder: "SOL 225", onchange: (e) => changer("plaque", e.target.value) })),
      h("ul", { class: "articles" }, ...(lignes.length ? lignes.map(([nom, n]) => h("li", {}, h("span", { texte: nom }), h("b", { texte: f(n) }))) : [h("li", {}, h("span", { texte: "Aucun changement" }))])),
      h("p", { class: "note", texte: `Total : ${f(total)} · votre argent : ${f(vv.vie?.argent || 0)}. Les autres joueurs voient votre voiture telle que vous l’avez faite.` }),
      h("div", { class: "rangee" },
        h("button", { class: "b b-plein", type: "button", texte: total ? `✅ Payer ${f(total)} et appliquer` : "✅ Appliquer", disabled: !vv.vie?.admin && total > (vv.vie?.argent || 0) ? true : undefined, onclick: () => m.ui.confirmerDebit({ objet: "Personnalisation du véhicule", prix: total, solde: vv.vie?.argent, admin: vv.vie?.admin, onOk: () => m.reseau.envoyer({ t: "vie", action: "perso-acheter", type, perso: apres }) }) }),
        h("button", { class: "b", type: "button", texte: "↩️ Annuler mes choix", onclick: () => { choix = { ...(vv.vie?.perso?.[type] || {}) }; majApercu(); dessiner(); } }),
        h("button", { class: "b", type: "button", texte: "🏭 Couleur d’origine", onclick: () => { choix = {}; majApercu(); dessiner(); } })));
  };
  const commandes = brancherDefilement(toile, { precedent: () => aller(-1), suivant: () => aller(1) });
  majApercu();
  dessiner();
  vv.panneauVie = dessiner;
  m.ui.ouvrirPanneau("🎨 Atelier de personnalisation", corps, { large: !surReelle, onFermer: () => {
    if (vv.panneauVie === dessiner) vv.panneauVie = null;
    surReelle?.fin();
    commandes.fermer();
    apercu.fermer();
  } });
}
