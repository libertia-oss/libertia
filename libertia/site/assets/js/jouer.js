// Entree de LIBERTIA : e-mail -> code a 6 chiffres recu par e-mail -> pseudo -> le jeu. Aucun prerequis, aucune question scolaire.
// /api/auth/courriel (code par e-mail), /api/auth/joueur (pseudo) et /api/moi (deja connecte ?) : voir libertia/functions/.
import { api } from "./api.js";

const $ = (s, r = document) => r.querySelector(s);
const vues = { 1: "#f-email", 2: "#f-code", 3: "#f-pseudo" };
let adresse = "";

function montrer(n) {
  for (const [k, sel] of Object.entries(vues)) $(sel).hidden = Number(k) !== n;
  document.querySelectorAll(".etapes li").forEach((li) => {
    const e = Number(li.dataset.etape);
    li.classList.toggle("actif", e === n);
    li.classList.toggle("fait", e < n);
  });
  const premier = $(`${vues[n]} input`);
  if (premier) setTimeout(() => premier.focus(), 50);
}

function dire(form, texte, genre = "") {
  const z = $(".etat", form);
  z.textContent = texte;
  z.className = `etat ${genre}`.trim();
}

let minuteur = null;
function compteARebours() {
  const b = $("#renvoyer");
  let reste = 30;
  clearInterval(minuteur);
  b.disabled = true;
  b.textContent = `Renvoyer le code (${reste} s)`;
  minuteur = setInterval(() => {
    reste -= 1;
    if (reste <= 0) { clearInterval(minuteur); b.disabled = false; b.textContent = "Renvoyer le code"; return; }
    b.textContent = `Renvoyer le code (${reste} s)`;
  }, 1000);
}

async function demanderCode(form, bouton) {
  bouton.disabled = true;
  dire(form, "Envoi du code…");
  const r = await api("/api/auth/courriel", { methode: "POST", corps: { action: "demander", email: adresse } });
  bouton.disabled = false;
  dire(form, r.message || "", r.ok ? "ok" : "erreur");
  return r.ok;
}

$("#f-email").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const mail = f.elements.email.value.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(mail)) { dire(f, "Écrivez une adresse e-mail valide.", "erreur"); return; }
  adresse = mail;
  if (!(await demanderCode(f, $("button[type=submit]", f)))) return;
  $("#adresse").textContent = adresse;
  $("#f-code").elements.code.value = "";
  dire($("#f-code"), "");
  montrer(2);
  compteARebours();
});

$("#renvoyer").addEventListener("click", async () => {
  const f = $("#f-code");
  if (await demanderCode(f, $("#renvoyer"))) compteARebours();
});

$("#changer").addEventListener("click", () => { clearInterval(minuteur); montrer(1); });

$("#f-code").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const bouton = $("button[type=submit]", f);
  bouton.disabled = true;
  dire(f, "Vérification…");
  const r = await api("/api/auth/courriel", { methode: "POST", corps: { action: "verifier", email: adresse, code: f.elements.code.value } });
  bouton.disabled = false;
  if (!r.ok) { dire(f, r.message || "Code refusé.", "erreur"); return; }
  clearInterval(minuteur);
  // adresse deja connue (avec un pseudo) : direction le jeu
  if (!r.nouveau) { dire(f, "Bon retour !", "ok"); location.replace("/villa/"); return; }
  $("#adresse-ok").textContent = ` (${adresse})`;
  montrer(3);
});

$("#f-pseudo").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const pseudo = f.elements.pseudo.value.trim().replace(/\s+/g, " ");
  if (!/^[\p{L}\p{N} ._-]{2,20}$/u.test(pseudo)) { dire(f, "Pseudo : de 2 à 20 caractères (lettres, chiffres, espace, point, tiret).", "erreur"); return; }
  if (!f.elements.age.checked) { dire(f, "Le jeu est réservé aux 13 ans et plus.", "erreur"); return; }
  if (!f.elements.conditions.checked) { dire(f, "Acceptez les conditions d’utilisation pour continuer.", "erreur"); return; }
  const bouton = $("button[type=submit]", f);
  bouton.disabled = true;
  dire(f, "Création de votre compte…");
  const r = await api("/api/auth/joueur", { methode: "POST", corps: { pseudo, conditions: true, age: true } });
  bouton.disabled = false;
  if (!r.ok) { dire(f, r.message || "Impossible de créer le compte.", "erreur"); return; }
  dire(f, r.message || "Bienvenue !", "ok");
  location.replace("/villa/");
});

// demarrage : deja connecte ? sinon e-mail (ou pseudo si Google vient de verifier l'adresse)
(async () => {
  const moi = await api("/api/moi");
  if (moi.ok) { location.replace("/villa/"); return; }
  const c = await api("/api/auth/courriel");
  if (c.ok && c.disponible === false) $("#f-email .gros").textContent = "Connexion par e-mail indisponible";
  const attente = await api("/api/auth/joueur");
  if (attente.ok) {
    adresse = attente.email;
    $("#adresse-ok").textContent = ` (${attente.email})`;
    montrer(3);
    return;
  }
  montrer(1);
})();
