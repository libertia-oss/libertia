// Petits outils partages par les fonctions du site (reponses, cookies, hasard, base64url).
//
// ⚠️ Les en-tetes de securite du fichier « site/_headers » ne s'appliquent QU'AUX fichiers du site :
// une reponse fabriquee par une fonction n'en recoit AUCUN (mesure en ligne le 20/09/2026 : une
// reponse d'API n'avait que content-type et cache-control). Chaque reponse pose donc les siens.

// Un navigateur ne doit jamais deviner ce qu'il recoit : ce qu'on annonce fait foi.
const SUR = { "x-content-type-options": "nosniff" };
// Pour une page : en plus, interdiction de l'encadrer (un autre site ne peut pas s'en servir comme
// decor pour tromper un etudiant) et aucun script.
const SUR_PAGE = {
  ...SUR,
  "x-frame-options": "DENY",
  "content-security-policy":
    "default-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; script-src 'none'; "
    + "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

export function json(statut, donnees, entetes = {}) {
  return new Response(JSON.stringify(donnees), {
    status: statut,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...SUR, ...entetes },
  });
}

export const erreur = (statut, message, plus = {}) => json(statut, { ok: false, message, ...plus });

// Page HTML minimale (quand le navigateur arrive directement sur une adresse /api/...).
export function page(statut, titre, message, lien = { href: "/", texte: "Retour au site" }, entetes = {}) {
  const e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(titre)} · Club Informatique de l’ESATIC</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/styles.css"></head>
<body><main class="accueil introuvable"><div class="accueil-dedans"><div class="accueil-texte">
<p class="invite"><span class="invite-signe">&gt;ci_</span> espace membres</p><h1>${e(titre)}</h1><p class="chapeau">${e(message)}</p>
<div class="actions"><a class="bouton" href="${e(lien.href)}">${e(lien.texte)}</a></div></div></div></main></body></html>`;
  return new Response(html, {
    status: statut,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...SUR_PAGE, ...entetes },
  });
}

// Page d'erreur ou d'information du JEU (Libertia) : meme principe que page(), sans rien du site du club.
export function pageJeu(statut, titre, message, lien = { href: "/jouer/", texte: "Retour" }, entetes = {}) {
  const e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(titre)} · Libertia</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/jouer.css"></head>
<body><main class="scene"><section class="carte"><div class="logo" aria-hidden="true">Libertia</div><h1>${e(titre)}</h1><p class="accroche">${e(message)}</p>
<a class="gros" href="${e(lien.href)}">${e(lien.texte)}</a></section></main></body></html>`;
  return new Response(html, {
    status: statut,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...SUR_PAGE, ...entetes },
  });
}

export function redirection(adresse, cookies = []) {
  const h = new Headers({ location: adresse, "cache-control": "no-store", ...SUR });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(null, { status: 302, headers: h });
}

export function lireCookies(request) {
  const brut = request.headers.get("cookie") || "";
  const sortie = {};
  for (const morceau of brut.split(/;\s*/)) {
    const i = morceau.indexOf("=");
    if (i > 0) {
      try {
        sortie[morceau.slice(0, i)] = decodeURIComponent(morceau.slice(i + 1));
      } catch {
        /* cookie illisible : ignore */
      }
    }
  }
  return sortie;
}

export function cookie(nom, valeur, { maxAge, https }) {
  return `${nom}=${encodeURIComponent(valeur)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? "; Secure" : ""}`;
}

export const estHttps = (request) => new URL(request.url).protocol === "https:";

export const hexa = (octets) => [...new Uint8Array(octets)].map((o) => o.toString(16).padStart(2, "0")).join("");
export const hasard = (n = 32) => hexa(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = (texte) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));

export function b64url(octets) {
  let s = "";
  for (const o of new Uint8Array(octets)) s += String.fromCharCode(o);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function depuisB64url(texte) {
  const b64 = texte.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((texte.length + 3) % 4);
  const brut = atob(b64);
  return Uint8Array.from(brut, (c) => c.charCodeAt(0));
}

// Contre les envois forges depuis un autre site : une requete qui modifie quelque chose
// doit venir de notre propre origine (les navigateurs envoient toujours l'en-tete Origin sur un POST).
export function origineAutorisee(request) {
  const origine = request.headers.get("origin");
  return !origine || origine === new URL(request.url).origin;
}

export const veutJSON = (request) => (request.headers.get("accept") || "").includes("application/json");
