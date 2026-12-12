// L'aeroport (dessin) : dalle sur la mer, digue, piste et taxiway, terminal, hangars, tour de controle, heliports, terminal de fret.
// Tout est fait de boites fusionnees par materiau (tres leger pour un telephone). Coordonnees LOCALES de la ville.
// Appele par mer.js (construireMer) ; la logique des activites est dans aeroport-ui.js et villa-serveur/ville-aeroport.js.
import * as A from "../lib/jeux/aeroport.js";

export function construireAeroport(ctx) {
  const { B, hex, murs, interactifs, pieces, ajouterEnseigne } = ctx;
  const box = (cle, x0, x1, y0, y1, z0, z1, couleur, decor = true) => B.boite(cle, x0, x1, y0, y1, z0, z1, { couleur: hex(couleur), decor });
  const bloc = (r, h, couleur, cle = "uni") => { B.boite(cle, r.x0, r.x1, 0, h, r.z0, r.z1, { couleur: hex(couleur) }); murs.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 }); };
  const Y = A.H_DALLE;

  // la dalle et la digue (la base descend sous l'eau : -0,7)
  box("uni", A.AEROPORT.x0, A.AEROPORT.x1, -0.7, Y, A.AEROPORT.z0, A.AEROPORT.z1, "#9CA3AF");
  box("uni", A.DIGUE.x0, A.DIGUE.x1, -0.7, Y, A.DIGUE.z0, A.DIGUE.z1, "#6B7280");
  box("uni", A.DIGUE.x0 + 5.8, A.DIGUE.x0 + 6.2, Y, Y + 0.01, A.DIGUE.z0, A.DIGUE.z1, "#FBBF24");
  // la piste et le taxiway : bitume, marquages blancs
  const P = A.PISTE;
  box("uni", P.x0, P.x1, Y, Y + 0.02, P.z0, P.z1, "#374151");
  box("uni", A.TAXIWAY.x0 - 30, A.TAXIWAY.x1, Y, Y + 0.02, A.TAXIWAY.z0, A.TAXIWAY.z1, "#4B5563");
  box("uni", A.TAXIWAY.x0 - 30, A.TAXIWAY.x1, Y + 0.02, Y + 0.03, (A.TAXIWAY.z0 + A.TAXIWAY.z1) / 2 - 0.1, (A.TAXIWAY.z0 + A.TAXIWAY.z1) / 2 + 0.1, "#FACC15");
  box("uni", 100, 386, Y, Y + 0.02, 1222, 1340, "#4B5563");                             // le tarmac devant les hangars
  const cx = (P.x0 + P.x1) / 2;
  for (let z = P.z0 + 20; z < P.z1 - 20; z += 24) box("uni", cx - 0.5, cx + 0.5, Y + 0.02, Y + 0.03, z, z + 12, "#F8FAFC");
  for (const z of [P.z0 + 3, P.z1 - 9]) for (let k = 0; k < 6; k++) box("uni", P.x0 + 3 + k * 4.4, P.x0 + 5 + k * 4.4, Y + 0.02, Y + 0.03, z, z + 6, "#F8FAFC");
  box("uni", P.x0 + 0.4, P.x0 + 0.8, Y + 0.02, Y + 0.03, P.z0, P.z1, "#F8FAFC");
  box("uni", P.x1 - 0.8, P.x1 - 0.4, Y + 0.02, Y + 0.03, P.z0, P.z1, "#F8FAFC");
  // les feux de piste (petits plots lumineux, allumes la nuit comme les devantures)
  for (let z = P.z0; z <= P.z1; z += 30) for (const x of [P.x0 - 1, P.x1 + 1]) B.boite("lumineux", x - 0.15, x + 0.15, Y, Y + 0.3, z, z + 0.3, { couleur: hex("#7DD3FC"), decor: true });

  // le terminal : un grand volume vitre, un auvent, l'enseigne
  const T = A.TERMINAL;
  bloc(T, T.h, "#E5E7EB");
  box("verre", T.x0 + 2, T.x1 - 2, 1, T.h - 1.5, T.z1, T.z1 + 0.15, "#9CC3D8", true);
  box("uni", T.x0 - 3, T.x1 + 3, T.h, T.h + 0.5, T.z0 - 3, T.z1 + 6, "#334155");
  box("uni", T.x0 + 20, T.x0 + 70, 0, 4, T.z1 + 6, T.z1 + 6.4, "#334155", true);
  ajouterEnseigne("✈️ AÉROPORT INTERNATIONAL", "#0F3460", "#7DD3FC", (T.x0 + T.x1) / 2, T.h - 2, T.z1 + 0.3, 0, 26, 2.2, { neon: true });
  // la nuit (O5, B34) : les vitres du terminal sont eclairees et des lampadaires bordent le parvis (boites « lumineux » : le halo du moteur graphique les fait rayonner)
  for (let x = T.x0 + 4; x + 8 <= T.x1 - 2; x += 12) B.boite("lumineux", x, x + 8, 2.2, 3.8, T.z1 + 0.16, T.z1 + 0.24, { couleur: hex("#FDE68A"), decor: true });
  for (let x = T.x0 + 6; x <= T.x1 - 6; x += 26) {
    box("uni", x - 0.08, x + 0.08, Y, Y + 6, T.z1 + 9, T.z1 + 9.16, "#475569");
    B.boite("lumineux", x - 0.6, x + 0.6, Y + 6, Y + 6.25, T.z1 + 8.6, T.z1 + 9.6, { couleur: hex("#FDE68A"), decor: true });
  }
  interactifs.push({ x: T.comptoir.x, z: T.comptoir.z, l: 6, h: 1.8, p: 3, libelle: "🎫 Comptoir de l’aéroport : billets, vols, courses aériennes, livraisons", action: "aeroport", portee: 5 });

  // les hangars : volume metallique, grande porte sombre ; on sort / range ses appareils a la porte
  for (const hg of A.HANGARS) {
    bloc(hg, 9, "#CBD5E1", "metal");
    box("uni", hg.x0 + 4, hg.x1 - 4, 0, 7, hg.z0 - 0.2, hg.z0, "#1F2937", true);
    interactifs.push({ x: hg.porte.x, z: hg.porte.z - 1, l: 8, h: 1.8, p: 3, libelle: `🛩️ ${hg.nom} : sortir ou ranger ses appareils`, action: "hangar", arg: { id: hg.id }, portee: 5 });
  }
  // la tour de controle
  const To = A.TOUR;
  const tr = { x0: To.x - To.cote / 2, x1: To.x + To.cote / 2, z0: To.z - To.cote / 2, z1: To.z + To.cote / 2 };
  bloc(tr, To.h, "#F1F5F9");
  box("verre", tr.x0 - 1.5, tr.x1 + 1.5, To.h, To.h + 3.2, tr.z0 - 1.5, tr.z1 + 1.5, "#7DD3FC", true);
  box("uni", tr.x0 - 2, tr.x1 + 2, To.h + 3.2, To.h + 3.6, tr.z0 - 2, tr.z1 + 2, "#334155", true);
  box("uni", To.x - 0.1, To.x + 0.1, To.h + 3.6, To.h + 8, To.z - 0.1, To.z + 0.1, "#EF4444", true);
  interactifs.push({ x: To.porte.x, z: To.porte.z, l: 4, h: 1.8, p: 3, libelle: "🗼 Tour de contrôle : vols en cours, records des courses aériennes", action: "tour", portee: 4 });
  // les heliports : un disque marque H
  for (const hp of A.HELIPORTS) {
    box("uni", hp.x - 9, hp.x + 9, Y, Y + 0.02, hp.z - 9, hp.z + 9, "#1E293B");
    box("uni", hp.x - 3.5, hp.x - 2.5, Y + 0.02, Y + 0.03, hp.z - 4, hp.z + 4, "#FACC15");
    box("uni", hp.x + 2.5, hp.x + 3.5, Y + 0.02, Y + 0.03, hp.z - 4, hp.z + 4, "#FACC15");
    box("uni", hp.x - 3, hp.x + 3, Y + 0.02, Y + 0.03, hp.z - 0.5, hp.z + 0.5, "#FACC15");
  }
  // le terminal de fret : entrepot, guichet des colis, coffre du casse
  const F = A.FRET;
  bloc(F, F.h, "#94A3B8", "metal");
  box("uni", F.x0 + 6, F.x1 - 6, 0, 5.5, F.z0 - 0.2, F.z0, "#1F2937", true);
  ajouterEnseigne("📦 FRET AÉRIEN", "#7C2D12", "#FDBA74", (F.x0 + F.x1) / 2, F.h - 1.2, F.z0 - 0.3, Math.PI, 14, 1.4, { neon: true });
  box("uni", F.guichet.x - 1.5, F.guichet.x + 1.5, 0, 1.1, F.guichet.z - 1.2, F.guichet.z - 0.2, "#F59E0B", false);
  murs.push({ x0: F.guichet.x - 1.5, x1: F.guichet.x + 1.5, z0: F.guichet.z - 1.2, z1: F.guichet.z - 0.2 });
  box("metal", F.coffre.x - 1.4, F.coffre.x + 1.4, 0, 2.2, F.coffre.z - 1, F.coffre.z + 0.4, "#475569", false);
  murs.push({ x0: F.coffre.x - 1.4, x1: F.coffre.x + 1.4, z0: F.coffre.z - 1, z1: F.coffre.z + 0.4 });
  interactifs.push({ x: F.guichet.x, z: F.guichet.z, l: 4, h: 1.8, p: 3, libelle: "📦 Guichet du fret : prendre un colis à livrer", action: "fret", portee: 4 });
  interactifs.push({ x: F.coffre.x, z: F.coffre.z + 1.6, l: 4, h: 1.8, p: 3, libelle: "🧨 Coffre du fret : monter un casse en équipe (2 à 4)", action: "casse", portee: 4 });
  pieces.push({ ...A.LIEU_AEROPORT, couleur: "#38BDF8" });
}
