// La garde-robe du joueur : les habits en plus (lib/jeux/garde-robe.js), 6 tenues completes qu'il nomme lui-meme, et le changement de tenue
// en un clic (editeur d'avatar, telephone). Chaque clic enregistre l'avatar (POST /api/villa/avatar) puis le dit au serveur (message
// « avatar »), qui le diffuse : les autres joueurs le voient en moins de 2 s. Le serveur reste seul juge des pieces payantes (robe-acheter).
import { ENSEMBLES, NOM_TENUE_MAX, payant, PIECES, SOULIERS, TENUE_CHAMPS, TENUES_MAX } from "../lib/jeux/garde-robe.js";
import { creerAvatar } from "./avatar.js";
import { h } from "./interface.js";

const francs = (n) => `${Math.round(n).toLocaleString("fr-FR")} F`;
const possedees = (m) => new Set(m.vieVille?.vie?.garderobe?.possedes || []);
const libre = (m, id) => !id || id === "aucun" || !payant(PIECES[id]) || possedees(m).has(id);

// mon personnage, refait avec m.avatar (apres un changement, ou quand le serveur a retire une piece)
export function reappliquer(m) {
  const ancien = m.joueur;
  if (!ancien || !m.scene) return;
  const pos = ancien.groupe.position.clone(), rot = ancien.groupe.rotation.y;
  m.scene.remove(ancien.groupe);
  ancien.liberer();
  const admin = m.estAdmin;
  m.joueur = creerAvatar(m.avatar, { nom: `${m.moi.nom} (moi)`, couleur: admin ? "#FFD24A" : m.moi.couleur, badge: admin ? "Admin" : "", admin });
  m.joueur.groupe.position.copy(pos);
  m.joueur.groupe.rotation.y = rot;
  m.scene.add(m.joueur.groupe);
  m.sports?.chasubles();
}

// enregistre cet avatar (base de donnees puis serveur de la villa : les autres le voient). Retourne la reponse.
export async function enregistrerAvatar(m, avatar) {
  const r = await m.api("/api/villa/avatar", { method: "POST", body: JSON.stringify({ avatar }) });
  if (!r.ok) return r;
  m.avatar = r.avatar;
  m.reseau.envoyer({ t: "avatar", avatar: r.avatar });
  return r;
}

// les champs d'une tenue complete, pris sur un avatar
export const tenueDe = (a, nom) => ({ nom, ...Object.fromEntries(TENUE_CHAMPS.map((k) => [k, a[k]])) });

// Le contenu de la garde-robe. ctx = { lire() -> avatar affiche, ecrire(avatar) -> enregistre et affiche, retour(texte, ko) }.
export function contenuGardeRobe(m, ctx) {
  const zone = h("div", { class: "garde-robe" });
  const dessiner = () => {
    const a = ctx.lire();
    const tenues = Array.isArray(a.tenues) ? a.tenues : [];
    const vie = m.vieVille?.vie || {};
    // --- les 6 emplacements de tenues
    const lignes = [];
    for (let i = 0; i < TENUES_MAX; i++) {
      const t = tenues[i];
      const champ = h("input", { type: "text", maxlength: String(NOM_TENUE_MAX), placeholder: "Travail, Soirée…", "aria-label": `Nom de la tenue ${i + 1}`, value: t?.nom || "" });
      const enregistrer = h("button", { class: "b", type: "button", texte: "💾 Enregistrer", title: "Garder ma tenue actuelle dans cet emplacement" });
      enregistrer.addEventListener("click", async () => {
        const nom = champ.value.trim().slice(0, NOM_TENUE_MAX);
        if (!nom) { ctx.retour("Donnez un nom à la tenue.", true); champ.focus(); return; }
        const cur = ctx.lire();
        const liste = [...(Array.isArray(cur.tenues) ? cur.tenues : [])];
        while (liste.length < i) liste.push(tenueDe(cur, "Tenue"));
        liste[i] = tenueDe(cur, nom);
        await ctx.ecrire({ ...cur, tenues: liste });
        ctx.retour(`Tenue « ${nom} » enregistrée.`);
        dessiner();
      });
      const porter = h("button", { class: "b b-plein", type: "button", texte: "👕 Porter", disabled: t ? undefined : true });
      porter.addEventListener("click", async () => {
        const cur = ctx.lire();
        const { nom, ...champs } = cur.tenues?.[i] || {};
        if (!nom) return;
        // une piece payante qu'on ne possede plus (ou pas) n'est pas portee : on le dit
        const manque = ["habit", "souliers"].filter((k) => !libre(m, champs[k]));
        for (const k of manque) champs[k] = "aucun";
        await ctx.ecrire({ ...cur, ...champs });
        ctx.retour(manque.length ? `« ${nom} » porté, sans la pièce payante à acheter.` : `« ${nom} » : vous la portez.`, false);
        dessiner();
      });
      const effacer = h("button", { class: "b", type: "button", texte: "✕", "aria-label": `Effacer la tenue ${i + 1}`, disabled: t ? undefined : true });
      effacer.addEventListener("click", async () => {
        const cur = ctx.lire();
        const liste = (cur.tenues || []).filter((_, k) => k !== i);
        await ctx.ecrire({ ...cur, tenues: liste });
        dessiner();
      });
      lignes.push(h("div", { class: "robe-ligne" }, champ, enregistrer, porter, effacer));
    }
    // --- les habits : un clic pour porter, un achat (avec confirmation) pour les pieces payantes
    const piece = (p, cle) => {
      const porte = a[cle] === p.id;
      const texte = `${p.emoji} ${p.nom}${payant(p) && !possedees(m).has(p.id) ? ` · ${francs(p.prix)}` : ""}`;
      const b = h("button", { type: "button", class: "robe-piece", "aria-pressed": String(porte), texte });
      b.addEventListener("click", async () => {
        const cur = ctx.lire();
        if (porte) { await ctx.ecrire({ ...cur, [cle]: "aucun" }); dessiner(); return; }
        if (libre(m, p.id)) { await ctx.ecrire({ ...cur, [cle]: p.id }); dessiner(); return; }
        m.ui.confirmerDebit({
          objet: p.nom, prix: p.prix, solde: vie.argent, admin: vie.admin,
          onOk: async () => {
            m.reseau.envoyer({ t: "vie", action: "robe-acheter", id: p.id });
            for (let n = 0; n < 16 && !possedees(m).has(p.id); n++) await new Promise((r) => setTimeout(r, 250));
            if (possedees(m).has(p.id)) { await ctx.ecrire({ ...ctx.lire(), [cle]: p.id }); ctx.retour(`${p.nom} : achetée et portée.`); } else ctx.retour("Achat impossible (solde ou connexion).", true);
            dessiner();
          },
        });
      });
      return b;
    };
    zone.replaceChildren(
      h("fieldset", {}, h("legend", { texte: "Mes tenues (6 emplacements gratuits)" }), ...lignes),
      h("fieldset", {}, h("legend", { texte: "Habits" }), h("div", { class: "choix-mots" }, ...Object.values(ENSEMBLES).map((p) => piece(p, "habit")))),
      h("fieldset", {}, h("legend", { texte: "Souliers" }), h("div", { class: "choix-mots" }, ...Object.values(SOULIERS).map((p) => piece(p, "souliers")))),
      h("p", { class: "note", texte: "Un habit prend votre couleur principale, votre seconde couleur et votre motif (onglet Tenue). Cliquez de nouveau sur l’habit porté pour le retirer. Une pièce payante achetée vous reste." }));
  };
  dessiner();
  return zone;
}

// le panneau du telephone (appli « Garde-robe ») : le meme contenu, sans l'editeur
export function ouvrirGardeRobe(m) {
  const retour = h("p", { class: "retour", role: "status" });
  const contenu = contenuGardeRobe(m, {
    lire: () => m.avatar,
    ecrire: async (a) => {
      const r = await enregistrerAvatar(m, a);
      if (!r.ok) { retour.textContent = r.message || "Enregistrement impossible."; retour.className = "retour ko"; return; }
      reappliquer(m);
    },
    retour: (t, ko) => { retour.textContent = t; retour.className = ko ? "retour ko" : "retour"; },
  });
  m.ui.ouvrirPanneau("Ma garde-robe", h("div", { class: "editeur" }, h("p", { texte: "Changez de tenue en un clic : les autres joueurs vous voient tout de suite." }), contenu, retour));
}
