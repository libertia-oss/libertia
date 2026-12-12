// Les salles du jeu (un Durable Object par salle) : voir functions/api/villa/entrer.js et functions/api/jeu/.
// Pas de limite au nombre de joueurs : chacun a SA salle (un Durable Object), gardee pour toujours. Les membres deja
// venus avant les salles restent dans la salle 1 (la villa d'origine, « villa »). Un nouveau joueur va dans la salle
// la moins remplie qui a de la place (INSCRITS_PAR_SALLE inscrits au plus, 600 par defaut) ; sinon une salle s'ouvre.
// L'admin peut visiter une autre salle : /api/villa/entrer?salle=2.
// Les autres villes (neige, asie, ameriques) ont chacune leurs salles : « neige », « neige-2 »... L'Afrique (Soleria) garde « villa ».
export const nomSalle = (n, ville = "afrique") => {
  const base = n <= 1 ? "villa" : `villa-${n}`;
  return ville && ville !== "afrique" && /^[a-z]{3,12}$/.test(ville) ? base.replace("villa", `ville-${ville}`) : base;
};
export async function salleDe(env, m, url = null) {
  if (url && m.role === "admin" && /^\d{1,3}$/.test(url.searchParams.get("salle") || "")) return Math.max(1, Number(url.searchParams.get("salle")));
  try {
    const deja = await env.DB.prepare("SELECT salle FROM villa_salles WHERE membre_id = ?").bind(m.id).first();
    if (deja) return deja.salle;
    // venu avant les salles (il a deja un avatar ou une vie en ville) ou administrateur : la villa d'origine
    const ancien = Boolean(m.avatar) || m.role === "admin" || m.type !== "joueur";
    let salle = 1;
    if (!ancien) {
      const max = Math.max(50, Number(env.INSCRITS_PAR_SALLE) || 600);
      const r = await env.DB.prepare("SELECT salle, COUNT(*) AS n FROM villa_salles GROUP BY salle ORDER BY salle").all();
      const libre = (r.results || []).find((x) => x.n < max);
      salle = libre ? libre.salle : Math.max(1, ...(r.results || []).map((x) => x.salle)) + ((r.results || []).length ? 1 : 0);
    }
    await env.DB.prepare("INSERT OR IGNORE INTO villa_salles (membre_id, salle, cree_le) VALUES (?, ?, ?)").bind(m.id, salle, new Date().toISOString()).run();
    return salle;
  } catch (e) {
    console.error("salle", e?.message);
    return 1;
  }
}

