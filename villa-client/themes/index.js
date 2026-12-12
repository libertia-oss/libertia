// Les themes des villes, un morceau de code par ville (charge seulement pour la ville choisie : mobile et reseau menages).
export async function chargerTheme(id) {
  if (id === "afrique") return (await import("./afrique.js")).theme;
  if (id === "neige") return (await import("./neige.js")).theme;
  if (id === "asie") return (await import("./asie.js")).theme;
  if (id === "ameriques") return (await import("./ameriques.js")).theme;
  if (id === "sanbara") return (await import("./nouvelles-villes.js")).themeSanbara;
  if (id === "fjordhavn") return (await import("./nouvelles-villes.js")).themeFjordhavn;
  if (id === "ryuzan") return (await import("./nouvelles-villes.js")).themeRyuzan;
  if (id === "sierra") return (await import("./nouvelles-villes.js")).themeSierra;
  return null;
}
