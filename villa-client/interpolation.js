// Le rejeu des positions des AUTRES joueurs (sans three.js : testable avec outils/essai_fluidite.mjs).
// On ne montre pas l'autre la ou il ETAIT quand il a envoye sa position, mais la ou il EST maintenant :
// - chaque paquet porte l'horloge de l'emetteur (ts) et sa vitesse (vx, vz en m/s) ;
// - on prolonge son mouvement du temps ecoule depuis le paquet + le trajet estime (ping de l'emetteur et le notre, le tout borne) ;
// - l'emetteur envoie tout de suite un paquet quand il demarre, s'arrete ou tourne : la prevision ne « deborde » presque jamais ;
// - quand un paquet corrige la prevision, l'ecart ne saute pas : il se resorbe en ~100 ms.
// A pied comme au volant. Sans vitesse dans le paquet (ancien client), on l'estime sur les dernieres positions.
export const TAMPON_MAX = 12;
const PORTEE = { pied: 300, veh: 320 };   // ms de mouvement prolonge au plus (plus, l'autre deborde a chaque arret sur un mauvais reseau)
const FILE_SERVEUR = 20;                  // ms : attente moyenne du paquet dans le serveur (envoi groupe)
const RESORPTION = { pied: 12, veh: 10 }; // 1/s : vitesse a laquelle l'ecart de prevision disparait

// ts : l'horloge de l'EMETTEUR a l'envoi (ms, relayee par le serveur). L'ecart « arrivee - ts » varie avec la gigue du reseau, mais son
// minimum est le trajet le plus rapide : on s'en sert pour remettre chaque position a sa vraie place dans le temps (sans gigue).
export function recevoirPosition(j, x, z, r, a, y, t, ts, vx, vz, ping) {
  const T = j.tampon || (j.tampon = []);
  let s = t;
  if (typeof ts === "number" && isFinite(ts)) {
    // (l'horloge arrive modulo 1 000 000 ms : on la deroule)
    j.tsTour = j.tsTour || 0;
    if (j.dernierTs !== undefined && ts + j.tsTour < j.dernierTs - 500000) j.tsTour += 1e6;
    ts += j.tsTour;
    const d = t - ts;
    if (j.dernierTs !== undefined && ts < j.dernierTs - 1000) { j.decalH = undefined; T.length = 0; j.dec = null; }     // (l'autre a recharge sa page : horloge repartie de zero)
    j.dernierTs = ts;
    j.decalH = j.decalH === undefined || d < j.decalH ? d : Math.min(d, j.decalH + 0.05);     // (remonte tres lentement : derive des horloges)
    s = ts + j.decalH;
    const der0 = T[T.length - 1];
    if (der0 && s <= der0.s) s = der0.s + 1;                                                  // (toujours dans l'ordre)
  }
  const der = T[T.length - 1];
  if (der) {
    const ecart = t - der.t;
    // teleporte : pas de glissade (le seuil suit le temps ecoule : une voiture rapide fait plus de 12 m entre deux paquets)
    if (Math.hypot(x - der.x, z - der.z) > 12 + Math.min(ecart, 2500) * 0.09) { T.length = 0; j.dec = null; }
    else if (ecart < 1500) j.ecart = j.ecart ? j.ecart * 0.8 + ecart * 0.2 : ecart;
  }
  const v = Number.isFinite(vx) && Number.isFinite(vz) ? { vx: vx / 1000, vz: vz / 1000 } : null;
  T.push({ t, s, x, z, r, y: y || 0, v });
  if (T.length > TAMPON_MAX) T.shift();
  if (Number.isFinite(ping) && ping > 0) j.ping = ping;
  j.neuf = true;
  j.cible.a = a;
  if (T.length === 1) Object.assign(j.cible, { x, z, r, y: y || 0 });
}

// Vitesse en m/ms : celle annoncee par l'emetteur, sinon estimee sur les derniers paquets (au moins 40 ms d'ecart).
function vitesse(T) {
  const p = T[T.length - 1];
  let q = null;
  for (let i = T.length - 2; i >= Math.max(0, T.length - 5); i--) { q = T[i]; if (p.s - q.s >= 40) break; }
  let vr = 0;
  let vy = 0;
  if (q && p.s - q.s >= 15) {
    const dt = p.s - q.s;
    let dr = p.r - q.r;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    vr = dr / dt;
    vy = (p.y - q.y) / dt;
    if (!p.v) return { vx: (p.x - q.x) / dt, vz: (p.z - q.z) / dt, vr, vy };
  }
  if (p.v) return { vx: p.v.vx, vz: p.v.vz, vr, vy };
  return null;
}

// Ou est l'autre a l'instant « maintenant », d'apres le paquet p et la vitesse v ?
function prevoir(p, v, maintenant, trajet, portee, veh) {
  const depuis = Math.max(0, maintenant - p.s);
  const ext = depuis > 1200 || !v ? 0 : Math.min(portee, depuis + trajet);
  return {
    x: p.x + (v ? v.vx * ext : 0),
    z: p.z + (v ? v.vz * ext : 0),
    r: p.r + (v && veh ? Math.max(-0.6, Math.min(0.6, v.vr * ext)) : 0),
    y: p.y + (v ? Math.max(-3, Math.min(3, v.vy * ext)) : 0),
  };
}

// rtt : notre ping mesure (ms) ; 0 si inconnu. dt : duree de l'image (s).
export function interpoler(j, maintenant, rtt = 0, dt = 0.016) {
  const T = j.tampon;
  if (!T?.length) return;
  const veh = j.cible.a >= 21;
  const p = T[T.length - 1];
  const v = vitesse(T);
  // trajet du paquet : la moitie du ping de l'emetteur (montee) + la moitie du notre (descente) + l'attente dans le serveur
  const aller = j.ping || rtt;
  const trajet = Math.min(220, (aller + rtt) / 2 + (rtt ? FILE_SERVEUR : 0));
  const portee = veh ? PORTEE.veh : PORTEE.pied;
  const d = j.dec || (j.dec = { x: 0, z: 0, p, v });
  // nouveau paquet : l'ecart entre l'ancienne et la nouvelle prevision n'est pas applique d'un coup, il se resorbe doucement
  if (j.neuf) {
    j.neuf = false;
    if (d.p !== p) {
      const a = prevoir(d.p, d.v, maintenant, trajet, portee, veh);
      const b = prevoir(p, v, maintenant, trajet, portee, veh);
      d.x += a.x - b.x;
      d.z += a.z - b.z;
      if (Math.hypot(d.x, d.z) > 8) { d.x = 0; d.z = 0; }
      d.p = p;
    }
  }
  d.v = v;
  const f = Math.exp(-(veh ? RESORPTION.veh : RESORPTION.pied) * dt);
  d.x *= f;
  d.z *= f;
  const c = prevoir(p, v, maintenant, trajet, portee, veh);
  Object.assign(j.cible, { x: c.x + d.x, z: c.z + d.z, r: c.r, y: c.y });
}

// ---- cote EMETTEUR. Appelee a chaque image ; rend le message « bouge » a envoyer, ou null.
// On envoie aussi notre VITESSE (m/s) : les autres prolongent notre mouvement jusqu'a « maintenant ».
// Un demarrage, un arret ou un virage part TOUT DE SUITE (33 ms au plus tot), sans attendre la cadence ordinaire.
export function preparerEnvoi(e, x, z, r, a, y, maintenant, rtt = 0) {
  const c = e.cin || (e.cin = { x, z, t: maintenant, vx: 0, vz: 0 });
  const dtc = maintenant - c.t;
  if (dtc > 0) {
    const ix = ((x - c.x) / dtc) * 1000;
    const iz = ((z - c.z) / dtc) * 1000;
    if (Math.hypot(x - c.x, z - c.z) > 10 || dtc > 500) { c.vx = 0; c.vz = 0; }     // teleporte, ou image tres en retard
    else { const k = 1 - Math.exp(-dtc / 45); c.vx += (ix - c.vx) * k; c.vz += (iz - c.vz) * k; }
    c.x = x; c.z = z; c.t = maintenant;
  }
  let vx = c.vx;
  let vz = c.vz;
  if (Math.hypot(vx, vz) < 0.15) { vx = 0; vz = 0; }
  const d = e.dernier || (e.dernier = { x: 0, z: 0, r: 0, a: -1, y: 0, t: -1e9, vx: 0, vz: 0 });
  const bouge = Math.abs(x - d.x) > 0.02 || Math.abs(z - d.z) > 0.02 || Math.abs(r - d.r) > 0.05 || a !== d.a || Math.abs(y - d.y) > 0.05;
  const evenement = Math.hypot(vx - d.vx, vz - d.vz) > Math.max(0.6, 0.12 * Math.hypot(vx, vz)) || a !== d.a;
  const ecoule = maintenant - d.t;
  if (evenement ? ecoule < 33 : (!bouge || ecoule < (a >= 21 ? 30 : 50))) return null;     // 20 positions par seconde a pied, 30 au volant
  e.dernier = { x, z, r, a, y, t: maintenant, vx, vz };
  // s : notre horloge, pour que les autres remettent nos positions a leur place dans le temps ; p : notre ping (trajet de nos paquets)
  const m = { t: "bouge", x: +x.toFixed(2), z: +z.toFixed(2), r: +r.toFixed(2), a, y: +y.toFixed(2), s: Math.round(maintenant) % 1e6 || 1, vx: +vx.toFixed(1), vz: +vz.toFixed(1) };
  if (rtt) m.p = Math.round(rtt);
  return m;
}
