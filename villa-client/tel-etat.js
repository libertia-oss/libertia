// La memoire du telephone, sur l'appareil : reglages (fond d'ecran, luminosite, sons), batterie et galerie de photos.
//  - les reglages sont ceux de l'appareil (localStorage) ; la batterie est calculee a l'ouverture (pas de minuterie quand le
//    telephone est range : on calcule la charge reprise depuis la derniere fois) ;
//  - la galerie est dans IndexedDB (les photos sont trop lourdes pour localStorage) ; sans IndexedDB, elle tient en memoire.
import { modeleDe, capacites } from "../lib/jeux/telephones.js";

const CLE_REGLAGES = "villa-tel-reglages";
export const REGLAGES_DEPART = { fond: "aube", lum: 100, silence: false, vibreur: true, avion: false, econo: false, verrou: false, zoneApps: "auto" };

export function lireReglages() {
  try { return { ...REGLAGES_DEPART, ...JSON.parse(localStorage.getItem(CLE_REGLAGES) || "{}") }; } catch { return { ...REGLAGES_DEPART }; }
}
export function ecrireReglages(patch) {
  const r = { ...lireReglages(), ...patch };
  try { localStorage.setItem(CLE_REGLAGES, JSON.stringify(r)); } catch { /* stockage bloque */ }
  return r;
}

// Le telephone qu'on utilise : son modele, son coloris, son stockage et ce qu'il permet
export function telActif(m) {
  const vie = m.vieVille?.vie;
  const entree = (vie?.telephones || []).find((x) => x.id === vie?.telephone) || null;
  const T = modeleDe(entree?.id);
  return { T, entree, cap: capacites(T, entree?.stockage), couleur: entree?.couleur || T.couleurs[0] };
}

// ---------------------------------------------------------------- la batterie
const cleBat = (m) => `villa-tel-bat-${m.moi?.id ?? "x"}`;
function lireBat(m) {
  try { const b = JSON.parse(localStorage.getItem(cleBat(m)) || "null"); if (b && typeof b.niveau === "number") return b; } catch { /* rien */ }
  return { niveau: 100, maj: Date.now(), branche: false };
}
function ecrireBat(m, b) { try { localStorage.setItem(cleBat(m), JSON.stringify(b)); } catch { /* stockage bloque */ } }

export const batterie = {
  // le niveau maintenant : on ajoute la charge reprise depuis la derniere fois (en poche, ou branche)
  niveau(m) {
    const { cap } = telActif(m);
    const b = lireBat(m);
    const minutes = Math.max(0, (Date.now() - b.maj) / 60000);
    const v = Math.max(0, Math.min(100, b.niveau + minutes * (b.branche ? cap.chargeBranche : cap.chargePoche)));
    return v;
  },
  // on fixe le niveau (a la fermeture, ou toutes les dix secondes quand l'ecran est allume)
  fixer(m, niveau, branche = false) { ecrireBat(m, { niveau: Math.max(0, Math.min(100, niveau)), maj: Date.now(), branche }); },
  brancher(m, oui) { const n = this.niveau(m); ecrireBat(m, { niveau: n, maj: Date.now(), branche: oui }); },
  branche(m) { return lireBat(m).branche; },
  // des minutes d'ecran allume consommees (ou d'appel : la moitie)
  consommer(m, minutes) {
    const { cap } = telActif(m);
    const n = this.niveau(m) - (minutes * 100) / cap.autonomie * (lireReglages().econo ? 0.7 : 1);
    this.fixer(m, n, false);
    return Math.max(0, n);
  },
  vide(m) { return this.niveau(m) <= 0.5; },
};

// ---------------------------------------------------------------- la galerie (IndexedDB)
let base = null;
const memoire = [];                       // si IndexedDB n'est pas disponible
function ouvrirBase() {
  if (base) return base;
  base = new Promise((ok) => {
    try {
      const r = indexedDB.open("villa-galerie", 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore("photos", { keyPath: "id", autoIncrement: true });
        d.createObjectStore("minis", { keyPath: "id" });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
      r.onblocked = () => ok(null);
    } catch { ok(null); }
  });
  return base;
}
const promesse = (req) => new Promise((ok, ko) => { req.onsuccess = () => ok(req.result); req.onerror = () => ko(req.error); });

export const galerie = {
  // photo : { compte, t, url (JPEG en data:), mini (data:), w, h, selfie, lieu }
  async ajouter(photo) {
    const d = await ouvrirBase();
    if (!d) { const id = (memoire.at(-1)?.id || 0) + 1; memoire.push({ ...photo, id }); return id; }
    const tx = d.transaction(["photos", "minis"], "readwrite");
    const { mini, ...entiere } = photo;
    const id = await promesse(tx.objectStore("photos").add(entiere));
    tx.objectStore("minis").put({ id, compte: photo.compte, t: photo.t, mini, w: photo.w, h: photo.h, selfie: photo.selfie, lieu: photo.lieu });
    await new Promise((ok) => { tx.oncomplete = ok; tx.onerror = ok; });
    return id;
  },
  // les miniatures du compte, de la plus recente a la plus ancienne
  async lister(compte) {
    const d = await ouvrirBase();
    if (!d) return memoire.filter((p) => p.compte === compte).map((p) => ({ id: p.id, t: p.t, mini: p.mini, w: p.w, h: p.h, selfie: p.selfie, lieu: p.lieu })).reverse();
    const tout = await promesse(d.transaction("minis").objectStore("minis").getAll());
    return tout.filter((p) => p.compte === compte).sort((a, b) => b.t - a.t);
  },
  async lire(id) {
    const d = await ouvrirBase();
    if (!d) return memoire.find((p) => p.id === id) || null;
    return (await promesse(d.transaction("photos").objectStore("photos").get(id))) || null;
  },
  async supprimer(id) {
    const d = await ouvrirBase();
    if (!d) { const i = memoire.findIndex((p) => p.id === id); if (i >= 0) memoire.splice(i, 1); return; }
    const tx = d.transaction(["photos", "minis"], "readwrite");
    tx.objectStore("photos").delete(id);
    tx.objectStore("minis").delete(id);
    await new Promise((ok) => { tx.oncomplete = ok; tx.onerror = ok; });
  },
};
