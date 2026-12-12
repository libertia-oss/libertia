// Une seule porte d'entree pour Libertia : son nom de domaine.
// Cloudflare garde A VIE l'adresse de chaque mise en ligne (xxxx.libertia.pages.dev) : on les renvoie (301) vers le domaine du jeu,
// en gardant le chemin. Tant que la variable DOMAINE n'est pas posee dans Cloudflare, rien n'est redirige (le jeu reste joignable
// par son adresse pages.dev). Aucune adresse du club n'est ecrite ici.
export async function onRequest({ request, next, env }) {
  const url = new URL(request.url);
  const domaine = String(env?.DOMAINE || "").trim().toLowerCase();
  // « www.<domaine> » renvoie vers le domaine sans « www » : une seule adresse pour le jeu (et pour Google)
  if (domaine && url.hostname === `www.${domaine}` && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domaine)) {
    url.hostname = domaine;
    url.protocol = "https:";
    return Response.redirect(url.toString(), 301);
  }
  if (domaine && url.hostname.endsWith(".pages.dev") && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domaine)) {
    url.hostname = domaine;
    url.protocol = "https:";
    return Response.redirect(url.toString(), 301);
  }
  return next();
}
