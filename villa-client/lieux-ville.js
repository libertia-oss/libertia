// Les listes de lieux d'une ville (menu « Aller a… », titres de carte) : pur, sans navigateur (banc : outils/essai_lieux.mjs).

// Le nom de l'endroit ou l'on est : la ville neuve quand on est dans sa carte du pays, sinon la ville de la page.
export const endroitActuel = (vv, nomPage) => (vv?.dansVilleNeuve?.() && vv.nomVilleNeuve?.()) || nomPage;

// Les lieux de la ville de la page, rangees sous l'en-tete de la ville OU ils se trouvent :
//  - dans la ville neuve : d'abord ceux qui ont leur equivalent ici (en-tete = la ville neuve), puis ceux de l'ancienne ville (de l'autre cote du pont) ;
//  - sinon : un seul groupe, sans en-tete.
// `equivalent(id)` rend { ville } ou null ; rend [{ titre, lieux: [{ lieu, eq }] }].
export function grouperLieux(lieux, { dansNeuve, nomNeuve, nomAncienne, equivalent }) {
  if (!dansNeuve) return [{ titre: "", lieux: lieux.map((lieu) => ({ lieu, eq: null })) }];
  const ici = [];
  const ailleurs = [];
  for (const lieu of lieux) {
    const eq = equivalent?.(lieu.id) || null;
    (eq ? ici : ailleurs).push({ lieu, eq });
  }
  return [
    ...(ici.length ? [{ titre: `🏙️ ${nomNeuve || "La ville neuve"}`, lieux: ici }] : []),
    ...(ailleurs.length ? [{ titre: `🏛️ ${nomAncienne} (ancienne ville, de l’autre côté du pont)`, lieux: ailleurs }] : []),
  ];
}
