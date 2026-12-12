// Les sports de RAQUETTE ET DE FILET de la villa : tennis (petit court), volley et ping-pong. Un seul moteur, comme le
// ballon de foot (lib/jeux/ballon.js) : la meme physique a pas fixe tourne dans chaque navigateur ET sur le serveur ; le serveur
// ne recoit que les frappes, borne leurs vitesses, rejoue la suite et arbitre (filet, dehors, deux rebonds, touches…).
// Repere d'un court : le centre (cx, cz) est sous le filet ; le filet coupe le court en deux, perpendiculairement a l'axe x ;
// le cote 0 est a l'ouest (x < cx) et frappe vers l'est, le cote 1 est a l'est. Le sol est a y = 0 (la table : y = sol).
export const G = 9.81;
const PAS = 1 / 240;                       // pas fin : un ballon de tennis file a 24 m/s, il ne doit pas traverser le filet

export const SPORTS = {
  tennis: {
    nom: "Tennis", emoji: "🎾", L: 7.5, W: 3.9, netH: 0.92, sol: 0, R: 0.06, e: 0.74, drag: 0.2, vmax: 24, reach: 2.4, reachH: 3.0,
    regle: "rebond", points: 7, couleur: "#D4E83A", table: false, tailles: [1, 2],
  },
  volley: {
    nom: "Volley", emoji: "🏐", L: 5, W: 3.1, netH: 2.2, sol: 0, R: 0.11, e: 0.62, drag: 0.4, vmax: 15, reach: 1.7, reachH: 3.4,
    regle: "volee", points: 11, touches: 3, couleur: "#F4F1E4", table: false, tailles: [1, 2, 3],
  },
  ping: {
    nom: "Ping-pong", emoji: "🏓", L: 1.37, W: 0.76, netH: 0.1525, sol: 0.76, R: 0.05, e: 0.88, drag: 0.3, vmax: 10, reach: 1.5, reachH: 1.9,
    regle: "rebond", points: 11, couleur: "#FFFFFF", table: true, tailles: [1, 2],
  },
};

// Les deux courts de la villa. « terrain » est le terrain de mini-foot, qui se transforme en court de volley ou de tennis
// (un seul sport a la fois) ; « table » est la table de ping-pong, dans le jardin.
export const COURTS = {
  terrain: { id: "terrain", cx: -26, cz: 49, rayon: 15, sports: ["volley", "tennis"] },
  table: { id: "table", cx: -37.5, cz: 38.5, rayon: 6, sports: ["ping"] },
};

export const cote = (court, x) => (x < court.cx ? 0 : 1);
export const dansCourt = (sp, court, x, z) => Math.abs(x - court.cx) <= sp.L && Math.abs(z - court.cz) <= sp.W;

export function depart(sport, court, f) {
  return {
    sport, court, x: f.x, y: f.y, z: f.z, vx: f.vx || 0, vy: f.vy || 0, vz: f.vz || 0, t: 0,
    evenements: [],                       // { t, type: "filet" | "rebond", x, z, cote, dedans }
    filet: false, nbSol: 0, arrete: false,
  };
}

function pas(s) {
  const sp = SPORTS[s.sport];
  const c = s.court;
  s.t += PAS;
  const k = Math.exp(-sp.drag * PAS);
  s.vx *= k;
  s.vz *= k;
  s.vy = s.vy * k - G * PAS;
  const xAvant = s.x;
  s.x += s.vx * PAS;
  s.y += s.vy * PAS;
  s.z += s.vz * PAS;
  // le filet : on le traverse au-dessus de sa bande, sinon on s'y arrete
  if (!s.filet && (xAvant - c.cx) * (s.x - c.cx) < 0 && Math.abs(s.z - c.cz) < sp.W + 0.8 && s.y - sp.R < sp.sol + sp.netH) {
    s.filet = true;
    s.evenements.push({ t: s.t, type: "filet" });
    s.x = c.cx + Math.sign(xAvant - c.cx) * 0.03;
    s.vx = -s.vx * 0.12;
    s.vz *= 0.3;
  }
  // le sol (ou la table : ailleurs, le ballon tombe jusqu'au sol)
  const surTable = sp.table && dansCourt(sp, c, s.x, s.z);
  const niveau = surTable ? sp.sol : 0;
  if (s.y <= niveau + sp.R && s.vy < 0) {
    s.y = niveau + sp.R;
    s.vy = -s.vy * sp.e;
    s.vx *= 0.93;
    s.vz *= 0.93;
    s.nbSol++;
    s.evenements.push({ t: s.t, type: "rebond", x: s.x, z: s.z, cote: s.x < c.cx ? 0 : 1, dedans: sp.table ? surTable : dansCourt(sp, c, s.x, s.z) });
    if (Math.abs(s.vy) < 0.7) s.vy = 0;
  }
  if (s.nbSol >= 4 || s.t > 10) s.arrete = true;
}

export function avancer(s, secondes) {
  const fin = Math.min(10, secondes);
  while (!s.arrete && s.t + PAS <= fin + 1e-9) pas(s);
  return s;
}

export const position = (sport, court, f, secondes) => avancer(depart(sport, court, f), secondes);

// Qui gagne le point, et quand ? « cote » : celui qui vient de frapper ; « service » : c'est un service.
// Rend { t, point (0 ou 1), raison, bon } : t = l'instant ou l'arbitre peut le dire ; « bon » = le coup est bon (la balle est en jeu :
// l'adversaire peut la renvoyer avant t ; sinon le point revient a celui qui a frappe).
export function jugement(sport, court, f, cotes, service = false) {
  const sp = SPORTS[sport];
  const s = avancer(depart(sport, court, f), 10);
  const autre = 1 - cotes;
  let valide = false;
  let serviceVu = false;
  for (const e of s.evenements) {
    if (e.type === "filet") return { t: e.t, point: autre, raison: "Filet", bon: false };
    if (e.type !== "rebond") continue;
    if (sp.regle === "volee") {
      // au volley, tout contact avec le sol est la fin de l'echange
      const bon = e.cote === autre && e.dedans;
      return { t: e.t, point: bon ? cotes : autre, raison: bon ? "Dans le camp" : e.dedans ? "Dans son propre camp" : "Dehors", bon: false, atterri: true };
    }
    if (!valide) {
      // ping-pong : au service, la balle rebondit d'abord chez soi
      if (service && sport === "ping" && !serviceVu) {
        if (e.cote === cotes && e.dedans) { serviceVu = true; continue; }
        return { t: e.t, point: autre, raison: "Service mal rebondi", bon: false };
      }
      if (e.cote === autre && e.dedans) { valide = true; continue; }
      return { t: e.t, point: autre, raison: e.dedans ? "Mauvais côté" : "Dehors", bon: false };
    }
    return { t: e.t, point: cotes, raison: "Deux rebonds", bon: true };
  }
  return { t: s.t, point: valide ? cotes : autre, raison: valide ? "Sorti du jeu" : "Pas arrivé", bon: valide };
}

// Une frappe qui va ou l'on veut : on choisit un angle, la vitesse qui atterrit sur la cible, et l'on verifie par la simulation
// que le coup est bon (on releve l'angle jusqu'a passer le filet). « type » : drive, lob, amorti, smash, service, passe (volley),
// attaque (volley), reception (volley). lateral : -1..1 (a gauche / a droite de l'axe du court), charge : 0..1 (puissance).
export function viser(sport, court, cotes, de, type, charge, lateral = 0) {
  const sp = SPORTS[sport];
  const sens = cotes === 0 ? 1 : -1;
  // ping-pong, service : la balle doit d'abord rebondir chez soi puis passer le filet : on cherche par la simulation
  if (type === "service" && sport === "ping") {
    const cap = Math.atan2(court.cz + lateral * sp.W * 0.6 - de.z, sens);
    let essai = null;
    for (let th = 0.0; th <= 0.6; th += 0.06) {
      for (let v = 2.2; v <= 7; v += 0.35) {
        const vh = v * Math.cos(th);
        const frappe = { x: de.x, y: de.y, z: de.z, vx: Math.cos(cap) * vh, vz: Math.sin(cap) * vh, vy: v * Math.sin(th) };
        const j = jugement(sport, court, frappe, cotes, true);
        essai = essai || frappe;
        if (j.point === cotes) return { frappe, j };
      }
    }
    return { frappe: essai, j: null };
  }
  const profondeurs = { drive: 0.45 + 0.5 * charge, lob: 0.85, amorti: 0.22, smash: 0.5 + 0.45 * charge, service: 0.7 + 0.25 * charge, passe: 0.35, attaque: 0.5 + 0.4 * charge, reception: 0.18 };
  const angles = { drive: 0.13, lob: 0.78, amorti: 0.42, smash: -0.3, service: -0.02, passe: 1.0, attaque: -0.25, reception: 1.05 };
  const f = Math.min(0.97, profondeurs[type] ?? 0.5);
  const tx = court.cx + sens * sp.L * f;
  const tz = court.cz + Math.max(-1, Math.min(1, lateral)) * sp.W * 0.82;
  const D = Math.max(0.3, Math.hypot(tx - de.x, tz - de.z));
  const h0 = Math.max(0.05, de.y - (sp.table ? sp.sol : 0) - sp.R);
  const cap = Math.atan2(tz - de.z, tx - de.x);          // (angle dans le plan x-z, pas celui du lancer)
  let meilleur = null;
  for (let i = 0; i < 24; i++) {
    const th = (angles[type] ?? 0.2) + i * 0.035;
    const c = Math.cos(th);
    const den = 2 * c * c * (D * Math.tan(th) + h0);
    if (den <= 0.01) continue;
    let v = Math.sqrt((G * D * D) / den) * (1 + (sp.drag * D) / (2 * Math.max(3, Math.sqrt((G * D * D) / den))));
    if (!Number.isFinite(v)) continue;
    v = Math.min(sp.vmax, v);
    const vh = v * Math.cos(th);
    const frappe = { x: de.x, y: de.y, z: de.z, vx: Math.cos(cap) * vh, vz: Math.sin(cap) * vh, vy: v * Math.sin(th) };
    const j = jugement(sport, court, frappe, cotes, type === "service");
    meilleur = meilleur || frappe;
    if (j.point === cotes) return { frappe, j };
    if (i === 0) meilleur = frappe;
  }
  return { frappe: meilleur, j: null };
}
