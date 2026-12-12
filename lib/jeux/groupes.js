// Les groupes : on rejoint ceux qu'on aime (ou on cree le sien) et on y discute. Ils remplacent les « promos » (clans par
// niveau d'etudes), qui n'avaient pas de sens pour les joueurs venus de l'exterieur.
// Seuls des noms et des emojis : aucun logo ni personnage de marque.
import { cleDePrototype } from "./surs.js";

export const OFFICIELS = [
  { id: "badeurs", nom: "Badeurs", emoji: "😎", texte: "Les badeurs de la ville : style, sapes et ambiance." },
  { id: "tchamseur", nom: "Tchamseur", emoji: "💃", texte: "Ceux qui bougent : danse, sorties, maquis." },
  { id: "chette", nom: "Chétté", emoji: "🔥", texte: "Le groupe des chéttés : on rigole, on taquine." },
  { id: "conspiration", nom: "Conspiration", emoji: "🕵️", texte: "Théories, énigmes et mystères de la ville." },
  { id: "b7", nom: "B7", emoji: "7️⃣", texte: "La bande des sept… et de tous les autres." },
  { id: "real-madrid", nom: "Real Madrid", emoji: "⚪", texte: "Les supporters madrilènes de la ville." },
  { id: "barca", nom: "Barça", emoji: "🔵", texte: "Les supporters blaugrana de la ville." },
  { id: "informatique", nom: "Informatique", emoji: "💻", texte: "Code, réseaux, IA : on parle tech." },
  { id: "culture-generale", nom: "Culture générale", emoji: "📚", texte: "Quiz, histoire, géographie, savoir." },
  { id: "foot-ivoirien", nom: "Foot national", emoji: "🐘", texte: "Championnat et équipe nationale." },
  { id: "musique", nom: "Musique", emoji: "🎶", texte: "Afrobeat, rap, danse et le reste." },
  { id: "business", nom: "Business", emoji: "💼", texte: "Entrepreneurs, investisseurs et bons plans." },
];
export const MAX_PAR_JOUEUR = 5;          // groupes rejoints au plus
export const MAX_CREES = 60;              // groupes crees par les joueurs au plus (dans une salle)
export const PRIX_CREATION = 50000;
export const MAX_MEMBRES = 500;
export const FIL_MAX = 30;                // messages gardes par groupe
export const MESSAGE_MAX = 200;
export const PAUSE_MS = 1500;
// (un nom est du TEXTE : un objet envoye par un navigateur trafique ne devient pas « [object Object] », et « __proto__ » ou
//  « constructor » ne sont pas des noms ; il faut au moins deux lettres)
export const nomValide = (n) => {
  if (typeof n !== "string") return null;
  const x = n.normalize("NFC").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
  if (x.length < 3 || x.length > 24 || !/\p{L}{2,}/u.test(x) || /^\[object /i.test(x) || cleDePrototype(x)) return null;
  return x;
};
export const idDeNom = (n) => String(n).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);
