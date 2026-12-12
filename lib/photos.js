// Photos de profil : le navigateur les recadre et les reduit (320 x 320) avant l'envoi ;
// le serveur ne croit pas l'en-tete Content-Type et lit lui-meme le format et la taille de l'image.

export const TAILLE_MAX = 300 * 1024;
const DIMENSION_MAX = 1024;
const DIMENSION_MIN = 64;

const u16be = (o, i) => (o[i] << 8) | o[i + 1];
const u32be = (o, i) => ((o[i] << 24) >>> 0) + (o[i + 1] << 16) + (o[i + 2] << 8) + o[i + 3];
const u24le = (o, i) => o[i] | (o[i + 1] << 8) | (o[i + 2] << 16);
const texte = (o, i, n) => String.fromCharCode(...o.slice(i, i + n));

function dimensionsJPEG(o) {
  let i = 2;
  while (i + 9 < o.length) {
    if (o[i] !== 0xff) return null;
    const marqueur = o[i + 1];
    const longueur = u16be(o, i + 2);
    // SOF0..SOF15 sauf DHT (C4), JPG (C8) et DAC (CC) : hauteur puis largeur.
    if (marqueur >= 0xc0 && marqueur <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marqueur)) {
      return { hauteur: u16be(o, i + 5), largeur: u16be(o, i + 7) };
    }
    i += 2 + longueur;
  }
  return null;
}

function dimensionsWebP(o) {
  const bloc = texte(o, 12, 4);
  if (bloc === "VP8X") return { largeur: u24le(o, 24) + 1, hauteur: u24le(o, 27) + 1 };
  if (bloc === "VP8 " && o[23] === 0x9d && o[24] === 0x01 && o[25] === 0x2a) {
    return { largeur: (o[26] | (o[27] << 8)) & 0x3fff, hauteur: (o[28] | (o[29] << 8)) & 0x3fff };
  }
  if (bloc === "VP8L" && o[20] === 0x2f) {
    const b = o[21] | (o[22] << 8) | (o[23] << 16) | (o[24] << 24);
    return { largeur: (b & 0x3fff) + 1, hauteur: ((b >> 14) & 0x3fff) + 1 };
  }
  return null;
}

// Renvoie { type, largeur, hauteur } ou { erreur }.
export function analyserImage(tampon) {
  const o = new Uint8Array(tampon);
  if (o.length < 32) return { erreur: "Image vide ou illisible." };
  if (o.length > TAILLE_MAX) return { erreur: "Image trop lourde (300 Ko au plus)." };
  let type = null;
  let dims = null;
  if (o[0] === 0x89 && texte(o, 1, 3) === "PNG" && texte(o, 12, 4) === "IHDR") {
    type = "image/png";
    dims = { largeur: u32be(o, 16), hauteur: u32be(o, 20) };
  } else if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) {
    type = "image/jpeg";
    dims = dimensionsJPEG(o);
  } else if (texte(o, 0, 4) === "RIFF" && texte(o, 8, 4) === "WEBP") {
    type = "image/webp";
    dims = dimensionsWebP(o);
  }
  if (!type) return { erreur: "Format refusé : envoyez une photo JPEG, PNG ou WebP." };
  if (!dims || !dims.largeur || !dims.hauteur) return { erreur: "Dimensions de l’image illisibles." };
  if (dims.largeur > DIMENSION_MAX || dims.hauteur > DIMENSION_MAX) return { erreur: "Image trop grande (1024 pixels au plus)." };
  if (dims.largeur < DIMENSION_MIN || dims.hauteur < DIMENSION_MIN) return { erreur: "Image trop petite (64 pixels au moins)." };
  return { type, ...dims };
}
