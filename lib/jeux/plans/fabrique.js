// Les fonctions d'un plan, fabriquees a partir de SES donnees : `pour(plan)` retourne { lieu, lieuDe, surVoie, ... } qui ne lisent
// que ce plan (jamais un module global) : deux salles de villes differentes dans le meme processus ne se melangent donc pas.
// Pour le plan v1, le resultat est identique aux fonctions de lib/jeux/ville.js (le banc outils/essai_plans.mjs le verifie).
export function pour(plan) {
  const { VOIES, LIEUX, PARCELLES, QUARTIERS, INSTITUT, PRIVES, PONTONS, ILES, LOCAL, SUD_VILLE, RIVAGE, CHENAL } = plan;
  const surVoie = (lx, lz, marge = 0) => VOIES.some((v) => lx > v.x0 - marge && lx < v.x1 + marge && lz > v.z0 - marge && lz < v.z1 + marge);
  function voieDe(lx, lz) {
    let meilleure = null;
    for (const v of VOIES) {
      if (lx > v.x0 - 4 && lx < v.x1 + 4 && lz > v.z0 - 4 && lz < v.z1 + 4) {
        if (!meilleure || v.l > meilleure.l) meilleure = v;       // a un carrefour : la plus large l'emporte
      }
    }
    return meilleure;
  }
  const lieu = (id) => LIEUX.find((l) => l.id === id);
  function lieuDe(lx, lz) {
    for (const l of LIEUX) if (lx >= l.x0 && lx <= l.x1 && lz >= l.z0 && lz <= l.z1) return l;
    return null;
  }
  const parcelle = (id) => PARCELLES.find((p) => p.id === id);
  function parcelleDe(lx, lz) {
    for (const p of PARCELLES) if (lx >= p.x0 && lx < p.x1 && lz >= p.z0 && lz < p.z1) return p;
    return null;
  }
  function lieuMaison(vie, admin = false) {
    const pid = vie?.parcelle || vie?.location || (admin ? "pyo" : null);
    const p = pid ? parcelle(pid) : null;
    if (!p) return null;
    const cx = (p.x0 + p.x1) / 2;
    const cz = (p.z0 + p.z1) / 2;
    return { id: "ma-maison", nom: pid === "pyo" ? "Ma villa (Président)" : "Ma maison", pid, x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, cx, cz, entree: { x: cx, z: p.z1 + (pid === "pyo" ? 5 : 2) }, type: "maison" };
  }
  const ilotLibre = (i) => !i[4];
  const ilotResidentiel = (x0, x1, z0, z1) => QUARTIERS.some((q) => q.ilots.some((i) => i[0] === x0 && i[1] === x1 && i[2] === z0 && i[3] === z1));
  function lieuPrive(lx, lz, marge = 3.5) {
    for (const l of LIEUX) {
      if (!PRIVES.includes(l.id)) continue;
      if (lx > l.x0 + marge && lx < l.x1 - marge && lz > l.z0 + marge && lz < l.z1 - marge) return l;
    }
    return null;
  }
  // les zones de discussion : memes endroits et meme ordre que ZONES_CANAUX de v1.js
  const zones = [
    { id: "biblio", nom: "Institut Horizon · Bibliothèque", ...INSTITUT.biblio },
    { id: "amphi", nom: "Institut Horizon · Amphi A", ...INSTITUT.amphi },
    { id: "pyo", nom: "Villa du Président", x0: 45.4, x1: 66.4, z0: 254, z1: 272 },
    ...QUARTIERS.slice(1).flatMap((q) => q.ilots.filter(ilotLibre).map(([x0, x1, z0, z1]) => ({ id: q.id, nom: q.nom, x0, x1, z0, z1 }))),
    ...LIEUX.map((l) => ({ id: l.id, nom: l.nom.replace(/\s*\(.*\)$/, ""), x0: l.x0, x1: l.x1, z0: l.z0, z1: l.z1 })),
  ];
  function canalDe(lx, lz) {
    const z = zones.find((q) => lx >= q.x0 && lx <= q.x1 && lz >= q.z0 && lz <= q.z1);
    return z ? { id: `ville:${z.id}`, nom: z.nom } : null;
  }
  const nomCanal = (cle) => zones.find((q) => `ville:${q.id}` === cle)?.nom || "ce lieu";
  const enMer = (lx, lz) => lz >= SUD_VILLE && lx > LOCAL.x0 && lx < LOCAL.x1;
  const ponton = (lx, lz) => PONTONS.find((p) => lx >= p.x0 && lx <= p.x1 && lz >= p.z0 && lz <= p.z1) || null;
  const surPlage = (lx, lz) => lz >= SUD_VILLE && lz < RIVAGE && lx >= 33 && !(lx >= CHENAL.x0 && lx <= CHENAL.x1);
  function hauteurIle(ile, lx, lz) {
    const d = Math.hypot(lx - ile.cx, lz - ile.cz);
    if (d >= ile.rSand) return null;
    const pl = ile.plateau || 0;
    if (d <= pl) return ile.pic;
    if (d <= ile.rLand) { const k = (d - pl) / (ile.rLand - pl); return 0.25 + (ile.pic - 0.25) * (1 - k * k); }
    return 0.25 - (d - ile.rLand) / (ile.rSand - ile.rLand) * 1.15;
  }
  function eauNavigable(lx, lz) {
    if (lx < LOCAL.x0 + 2 || lx > LOCAL.x1 - 2 || lz < SUD_VILLE + 2 || lz > LOCAL.z1 - 2) return false;
    if (surPlage(lx, lz) || ponton(lx, lz)) return false;
    for (const i of ILES) { const h = hauteurIle(i, lx, lz); if (h !== null && h > -0.2) return false; }
    return true;
  }
  return { surVoie, voieDe, lieu, lieuDe, parcelle, parcelleDe, lieuMaison, ilotLibre, ilotResidentiel, lieuPrive, canalDe, nomCanal, enMer, ponton, surPlage, hauteurIle, eauNavigable };
}
