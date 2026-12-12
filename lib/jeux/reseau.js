// Le TP reseau de la villa : deux reseaux relies par un routeur.
//   PC1 --- SW1 --- R1 (g0/0)   R1 (g0/1) --- SW2 --- PC2
// Le navigateur simule les commandes (facon Cisco et Packet Tracer) ; le serveur rejoue le ping avec la
// configuration finale avant d'inscrire le TP au classement. Meme code des deux cotes.

export function ipVersNombre(ip) {
  const p = String(ip || "").trim().split(".");
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return null;
  return p.reduce((a, x) => a * 256 + Number(x), 0);
}

export function nombreVersIp(n) {
  return [24, 16, 8, 0].map((d) => Math.floor(n / 2 ** d) % 256).join(".");
}

// Masque « 255.255.255.0 » ou « /24 » -> nombre de bits (null si invalide).
export function bitsDuMasque(m) {
  const t = String(m || "").trim();
  if (/^\/?\d{1,2}$/.test(t)) {
    const b = Number(t.replace("/", ""));
    return b >= 1 && b <= 30 ? b : null;
  }
  const n = ipVersNombre(t);
  if (n === null) return null;
  const binaire = n.toString(2).padStart(32, "0");
  if (!/^1+0*$/.test(binaire)) return null;
  const b = binaire.indexOf("0") === -1 ? 32 : binaire.indexOf("0");
  return b >= 1 && b <= 30 ? b : null;
}

export const reseauDe = (ip, bits) => Math.floor(ipVersNombre(ip) / 2 ** (32 - bits));

// Une adresse utilisable par une machine : ni l'adresse du reseau, ni la diffusion.
export function adresseValide(ip, bits) {
  const n = ipVersNombre(ip);
  if (n === null || bits === null) return false;
  const hote = n % 2 ** (32 - bits);
  return hote !== 0 && hote !== 2 ** (32 - bits) - 1;
}

export function nouvelEtat() {
  return {
    PC1: { ip: "", masque: "", passerelle: "" },
    PC2: { ip: "", masque: "", passerelle: "" },
    R1: { nom: "Router", interfaces: { "g0/0": { ip: "", masque: "", actif: false }, "g0/1": { ip: "", masque: "", actif: false } } },
  };
}

// Le ping de PC1 vers PC2 passe-t-il ? Sinon, pourquoi (en francais simple, pour aider l'etudiant).
export function ping(etat, de = "PC1", vers = "PC2") {
  const e = etat && typeof etat === "object" ? etat : {};
  const pc = (n) => e[n] || {};
  const r = e.R1?.interfaces || {};
  const cote = { PC1: "g0/0", PC2: "g0/1" };
  for (const n of [de, vers]) {
    const p = pc(n);
    const b = bitsDuMasque(p.masque);
    if (b === null || !adresseValide(p.ip, b)) return { ok: false, raison: `${n} n’a pas d’adresse IP valide (ipconfig ADRESSE MASQUE PASSERELLE).` };
    const i = r[cote[n]] || {};
    const bi = bitsDuMasque(i.masque);
    if (bi === null || !adresseValide(i.ip, bi)) return { ok: false, raison: `L’interface ${cote[n]} du routeur n’a pas d’adresse (interface ${cote[n]}, puis ip address …).` };
    if (!i.actif) return { ok: false, raison: `L’interface ${cote[n]} du routeur est éteinte (no shutdown).` };
    if (b !== bi || reseauDe(p.ip, b) !== reseauDe(i.ip, bi)) return { ok: false, raison: `${n} et l’interface ${cote[n]} du routeur ne sont pas dans le même réseau.` };
    if (ipVersNombre(p.ip) === ipVersNombre(i.ip)) return { ok: false, raison: `${n} a la même adresse que le routeur : conflit d’adresses.` };
    if (ipVersNombre(p.passerelle) !== ipVersNombre(i.ip)) return { ok: false, raison: `La passerelle de ${n} doit être l’adresse de l’interface ${cote[n]} du routeur.` };
  }
  const a = r["g0/0"];
  const b = r["g0/1"];
  if (reseauDe(a.ip, bitsDuMasque(a.masque)) === reseauDe(b.ip, bitsDuMasque(b.masque))) return { ok: false, raison: "Les deux interfaces du routeur sont dans le même réseau : il faut deux réseaux différents." };
  return { ok: true };
}

export function verifierTP(etat) {
  return ping(etat, "PC1", "PC2");
}
