// Les enigmes qui ouvrent le salon VIP (cote site SEULEMENT : ce fichier n'est jamais envoye au navigateur).
// Les reponses ne sont gardees que sous forme d'empreintes SHA-256 de la reponse normalisee
// (normaliserReponse de lib/villa.js) : meme en lisant le code, on ne les voit pas.
export const ENIGMES = [
  {
    n: 1,
    titre: "Le message du président",
    genre: "Énigme",
    enonce: "Jules César codait ses messages en décalant chaque lettre de 3 dans l’alphabet (A devient D, B devient E…). Auriol a laissé ce mot sur la porte : FOXE. Que veut-il dire ?",
    indice: "Reculez chaque lettre de 3 : F → C.",
    empreintes: ["cc2585df74ecdb8b43e3d9f1f793ee9ccd21d617a49e8e5698cb5e052c453dac"],
  },
  {
    n: 2,
    titre: "Le code binaire",
    genre: "Problème",
    enonce: "La porte affiche 101010 en binaire. Quel est ce nombre en décimal ?",
    indice: "De droite à gauche, les chiffres valent 1, 2, 4, 8, 16, 32.",
    empreintes: ["73475cb40a568e8da8a045ced110137e159f890ac4da883b6b17dc651b3a8049", "f9c38c3145659819be66cb2df53786bf61d4b5cebf05dda22740492ef9b57555", "216be9c84f4daaff37d14f7ef8a687f04a5abf81a65fc582a6282ffe1d288a45"],
  },
  {
    n: 3,
    titre: "Le réseau du salon",
    genre: "Problème",
    enonce: "Le salon VIP a son propre réseau : 192.168.10.0/24. Combien de machines, au plus, peut-on y brancher avec une adresse chacune ?",
    indice: "Un /24 compte 256 adresses, mais deux ne se donnent jamais à une machine.",
    empreintes: ["9512d95d00d61bdec03d2b99d6ecc455ee5644ae52d10e7c4a61c93062dc97a3"],
  },
  {
    n: 4,
    titre: "La dernière serrure",
    genre: "Énigme",
    enonce: "Plus on m’enlève de terre, plus je deviens grand. Qui suis-je ?",
    indice: "On me creuse.",
    empreintes: ["c5041cd39c1488a105973655406b09f6d17e6b5a0221a22e5aedaea2d95fc3ad", "77302a4f78680c0ed967f6a3eec7c52f09b1a5c9fe2b04e65b9cef7dad20cd95", "ca563b5f94063a15ae69af6bf9e213784a868304ebe0d20febdce1d4fbcd403f"],
  },
];

export const ESSAIS_PAR_JOUR = 10;
