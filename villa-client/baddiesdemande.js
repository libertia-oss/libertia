// La porte de l'espace Baddies (reserve aux filles de Libertia) : la demande d'acces.
// Photo (reduite ici, 800 px au plus), ville ou quartier et numero : le president seul les lit, puis accepte ou refuse.
// Refusee, la demande perd sa photo et son numero (effaces par le site).
import { h } from "./interface.js";

const STATUTS = {
  "en attente": "⏳ Votre demande est en attente : le président la regarde bientôt.",
  acceptee: "💅 Votre accès est accepté : la porte rose s'ouvre pour vous !",
  refusee: "Votre demande n'a pas été acceptée. Vous pouvez en refaire une.",
  retiree: "Votre accès a été retiré par le président. Vous pouvez refaire une demande.",
};

// La photo est redimensionnee dans le navigateur (JPEG, 800 px au plus, moins de 300 Ko).
async function reduire(fichier) {
  const img = await createImageBitmap(fichier);
  for (const [cote, qualite] of [[800, 0.85], [640, 0.8], [480, 0.75]]) {
    const k = Math.min(1, cote / Math.max(img.width, img.height));
    const toile = document.createElement("canvas");
    toile.width = Math.round(img.width * k);
    toile.height = Math.round(img.height * k);
    toile.getContext("2d").drawImage(img, 0, 0, toile.width, toile.height);
    const blob = await new Promise((ok) => toile.toBlob(ok, "image/jpeg", qualite));
    if (blob && blob.size < 290 * 1024) return blob;
  }
  throw new Error("Photo trop lourde.");
}

export async function ouvrirDemande(moteur) {
  const corps = h("div", { class: "vip baddies" }, h("p", { texte: "Chargement…" }));
  moteur.ui.ouvrirPanneau("💅 Espace Baddies", corps);
  const r = await moteur.api("/api/villa/baddies");
  if (!r.ok) { corps.replaceChildren(h("p", { texte: r.message || "Indisponible pour l'instant." })); return; }
  const statut = r.demande?.statut;
  if (moteur.baddies || statut === "acceptee") {
    corps.replaceChildren(h("p", { class: "vip-ok", texte: STATUTS.acceptee }),
      h("p", { texte: moteur.baddies ? "Entrez, installez-vous et discutez entre vous : la discussion de l'espace n'est lue que par celles qui sont dedans." : "Rechargez la villa pour que la porte s'ouvre." }));
    return;
  }
  const classe = h("input", { type: "text", maxlength: "40", required: true, value: r.classe || "", placeholder: "Ex. : Abidjan, Cocody", "aria-label": "Ville ou quartier" });
  const tel = h("input", { type: "tel", maxlength: "20", required: true, placeholder: "Ex. : 07 00 00 00 00", "aria-label": "Numéro de téléphone", autocomplete: "tel" });
  const photo = h("input", { type: "file", accept: "image/*", required: true, "aria-label": "Votre photo" });
  const apercu = h("img", { class: "apercu-photo", alt: "", hidden: true });
  photo.addEventListener("change", () => {
    const f = photo.files[0];
    apercu.hidden = !f;
    if (f) apercu.src = URL.createObjectURL(f);
  });
  const retour = h("p", { class: "retour", role: "status" });
  const bouton = h("button", { class: "b b-plein", type: "submit", texte: statut === "en attente" ? "Renvoyer ma demande" : "Envoyer ma demande" });
  const formulaire = h("form", { class: "formulaire-baddies" },
    h("label", {}, "Votre ville ou quartier", classe),
    h("label", {}, "Votre numéro de téléphone", tel),
    h("label", {}, "Une photo de vous (visage visible)", photo),
    apercu, bouton, retour);
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!photo.files[0]) { retour.textContent = "Ajoutez une photo de vous."; return; }
    bouton.disabled = true;
    retour.textContent = "Envoi…";
    try {
      const donnees = new FormData();
      donnees.set("classe", classe.value.trim());
      donnees.set("telephone", tel.value.trim());
      donnees.set("photo", await reduire(photo.files[0]), "photo.jpg");
      const x = await (await fetch("/api/villa/baddies", { method: "POST", body: donnees, credentials: "same-origin", headers: { accept: "application/json" } })).json();
      retour.textContent = x.message || (x.ok ? "Demande envoyée." : "Impossible pour l'instant.");
      if (x.ok) { formulaire.replaceWith(h("p", { class: "vip-ok", texte: STATUTS["en attente"] })); moteur.ui.toast("💅 Demande envoyée", "Le président vous répondra bientôt."); }
    } catch (err) {
      retour.textContent = err.message === "Photo trop lourde." ? "Photo trop lourde : choisissez-en une autre." : "Pas de connexion pour l'instant.";
    } finally {
      bouton.disabled = false;
    }
  });
  corps.replaceChildren(
    h("p", { texte: "L'espace Baddies est réservé aux filles. Pour y entrer, envoyez une demande : l’administrateur de la ville est le seul à la voir, et il vous ouvre la porte." }),
    ...(STATUTS[statut] && statut !== "acceptee" ? [h("p", { class: "vip-ok", texte: STATUTS[statut] })] : []),
    formulaire,
    h("p", { class: "petit", texte: "🔒 Votre photo et votre numéro ne servent qu'à cette demande : seul le président les voit. Si la demande est refusée, ils sont effacés." }));
}
