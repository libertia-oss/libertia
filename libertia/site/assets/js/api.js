// Petit client de l'API de Libertia : JSON en entree et en sortie, jamais d'exception (un echec reseau rend { ok: false }).

export async function api(url, { methode = "GET", corps, brut, type } = {}) {
  const entetes = { accept: "application/json" };
  let body;
  if (brut) {
    body = brut;
    entetes["content-type"] = type || "application/octet-stream";
  } else if (corps !== undefined) {
    body = JSON.stringify(corps);
    entetes["content-type"] = "application/json";
  }
  try {
    const r = await fetch(url, { method: methode, credentials: "same-origin", headers: entetes, body });
    const d = await r.json().catch(() => ({ ok: false, message: "Réponse illisible du serveur." }));
    return { statut: r.status, ...d };
  } catch {
    return { statut: 0, ok: false, message: "Pas de connexion. Vérifiez Internet et réessayez." };
  }
}
