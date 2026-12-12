// L8 : une seule demande par image, meme quand plusieurs modeles .glb en ont besoin en meme temps (les decors d'un meme dossier
// partagent « Textures/colormap.png » : 6 demandes du meme fichier). Le chargeur glTF lit les images en ImageBitmap : on
// garde ce bitmap par adresse et chaque modele s'en fait sa propre texture, donc le rendu est le meme. Si le chargeur
// d'images n'est pas celui-la (Safari ancien), on ne touche a rien.
//   chargeur.register(partagerImages);
const images = new Map();
export function partagerImages(parser) {
  const l = parser.textureLoader;
  if (l && l.isImageBitmapLoader === true && !l.__partage) {
    const charger = l.load.bind(l);
    l.__partage = true;
    l.load = (adresse, ok, progres, erreur) => {
      let p = images.get(adresse);
      if (!p) {
        p = new Promise((res, rej) => charger(adresse, res, undefined, rej));
        images.set(adresse, p);
        p.catch(() => images.delete(adresse));
      }
      p.then(ok, erreur);
    };
  }
  return { name: "partage-images" };
}
