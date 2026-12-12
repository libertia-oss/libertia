// Le rendu de la villa, selon l'appareil :
//  - « haute » (ordinateur) : matieres physiques (reflets du ciel sur le marbre, le carrelage, l'eau, les vitres,
//    les metaux), occlusion ambiante (GTAO : les contacts, le dessous des avatars et des meubles), halo des
//    lumieres fortes (neons, ecrans), bords lisses (MSAA) ;
//  - « moyenne » (telephone) : les memes matieres, sans post-traitement ;
//  - « economie » (vieil appareil) : l'ancien rendu, couleur x lumiere cuite, le plus leger ;
//  - « ultra » (ordinateur puissant) : « haute » en plus fin (image plus definie, ombres 4096, occlusion plus fine).
// Ce qui s'applique a TOUS les objets, quelle que soit la qualite (textures nettes, ombres, ciel, halo de nuit,
// etalonnage) est dans graphisme.js.
// « Auto » choisit a l'entree ; si les images tardent, principal.js retire l'occlusion, les ombres, puis le halo.
import { MeshStandardMaterial, PCFShadowMap, PMREMGenerator, Vector3 } from "three";

export const QUALITES = { auto: "Auto (recommandé)", ultra: "Ultra (ordinateur puissant)", haute: "Élevés (ordinateur)", moyenne: "Moyens", economie: "Économie (vieil appareil)" };

// Le choix du joueur, garde dans CE navigateur (si le stockage est bloque : « auto »).
export function qualiteChoisie() {
  // /villa/?qualite=economie (ou haute, moyenne) : pour comparer deux rendus sans toucher au reglage garde
  const force = new URLSearchParams(location.search).get("qualite");
  if (force && QUALITES[force]) return force;
  try {
    const q = localStorage.getItem("villa-qualite");
    return q && QUALITES[q] ? q : "auto";
  } catch {
    return "auto";
  }
}
export const ultraChoisi = () => qualiteChoisie() === "ultra";
export function garderQualite(q) {
  try { localStorage.setItem("villa-qualite", q); } catch { /* stockage bloque : tant pis */ }
}

// Le niveau reellement utilise : le choix du joueur, ou devine d'apres l'appareil. « ultra » est une qualite « haute »
// plus fine : tout le jeu la traite comme « haute » (voir ultraChoisi).
export function niveauQualite(telephone) {
  const q = qualiteChoisie();
  if (q === "ultra") return "haute";
  if (q !== "auto") return q;
  if ((navigator.deviceMemory || 4) <= 2) return "economie";
  return telephone ? "moyenne" : "haute";
}

// Les reflets : le vrai ciel photographie, dehors ET dedans (la villa n'a pas de toit : c'est le ciel qui est
// au-dessus de chaque piece). RoomEnvironment, essaye le 27/09, a des panneaux lumineux 50 fois plus forts que le
// blanc : un sol brillant les renvoyait comme un projecteur.
export function environnement(renderer, ciel) {
  if (!ciel) return null;
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(ciel).texture;
  pmrem.dispose();
  reflets.ciel = env;
  return env;
}
// les reflets du ciel, pour ceux qui en ont besoin plus tard (la peinture des voitures : villa-client/voitures-luxe.js)
export const reflets = { ciel: null };

// Une matiere du decor. La lumiere cuite dans Blender fait tout le diffus (soleil, ciel, rebonds, ombres) : les
// lumieres en temps reel, faites pour les avatars, ne s'y ajoutent pas. Seuls les reflets viennent de
// l'environnement, eteints la ou la cuisson est sombre (coins, dessous des meubles, pieces sans fenetre).
// Avec { ombres: true } (qualite haute), le soleil en temps reel ajoute ses ombres nettes (avatars, parasols,
// palmiers, murs) : il assombrit la lumiere cuite, mais seulement la ou la cuisson dit « au soleil » (sinon
// l'ombre deja cuite serait comptee deux fois), et en fondu vers le bord de la zone d'ombres.
// Avec { soleil } (direction vers le soleil) et une carte des normales, la part du soleil dans la lumiere cuite suit
// le relief : le cote d'un pave tourne vers le soleil s'eclaire, l'autre s'assombrit (la cuisson, elle, ne voit
// qu'une surface plate).
// echelle : la lumiere cuite est enregistree divisee par cette valeur (voir 3d/villa.py) ; les seuils « au soleil »
// sont en lumiere reelle (un sol au soleil ~2, a l'ombre ~1).
export function matiereCuite(options, { ombres = false, soleil = null, echelle = 2 } = {}) {
  const m = new MeshStandardMaterial(options);
  m.defines = { ...m.defines, ECHELLE_CUITE: echelle.toFixed(3) };
  if (ombres) m.defines = { ...m.defines, OMBRES_SOLEIL: "" };
  const relief = Boolean(soleil && options.normalMap);
  if (relief) m.defines = { ...m.defines, RELIEF_SOLEIL: "", SOLEIL_MONDE: `vec3(${soleil.x.toFixed(4)}, ${soleil.y.toFixed(4)}, ${soleil.z.toFixed(4)})` };
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_maps>", `
      reflectedLight.directDiffuse = vec3( 0.0 );
      reflectedLight.directSpecular = vec3( 0.0 );
      irradiance = vec3( 0.0 );
      #include <lights_fragment_maps>
      iblIrradiance = vec3( 0.0 );
      #ifdef USE_LIGHTMAP
        radiance *= clamp( dot( lightMapIrradiance, vec3( 0.2126, 0.7152, 0.0722 ) ) * 0.9, 0.0, 1.0 );
        #if defined( RELIEF_SOLEIL ) && defined( USE_NORMALMAP )
          // ~70 % de la lumiere d'un endroit au soleil vient du soleil : cette part suit l'angle du relief
          vec3 soleilVue = normalize( ( viewMatrix * vec4( SOLEIL_MONDE, 0.0 ) ).xyz );
          float nlPlat = dot( nonPerturbedNormal, soleilVue );
          float partSoleil = smoothstep( 0.9, 1.7, dot( lightMapTexel.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * ECHELLE_CUITE ) * smoothstep( 0.03, 0.2, nlPlat );
          float rapport = clamp( dot( normal, soleilVue ) / max( nlPlat, 0.2 ), 0.0, 1.8 );
          irradiance *= 1.0 + partSoleil * 0.7 * ( rapport - 1.0 );
        #endif
        #if defined( OMBRES_SOLEIL ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          float ombreSoleil = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
          vec2 ombreUv = vDirectionalShadowCoord[ 0 ].xy / vDirectionalShadowCoord[ 0 ].w;
          float ombreBord = smoothstep( 0.0, 0.08, min( min( ombreUv.x, 1.0 - ombreUv.x ), min( ombreUv.y, 1.0 - ombreUv.y ) ) );
          float auSoleil = smoothstep( 0.9, 1.7, dot( lightMapTexel.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * ECHELLE_CUITE );
          float assombrir = ( 1.0 - ombreSoleil ) * auSoleil * ombreBord * 0.55;
          irradiance *= 1.0 - assombrir;
          radiance *= 1.0 - assombrir;
        #endif
      #endif
    `);
  };
  m.customProgramCacheKey = () => `villa-cuite${ombres ? "-ombres" : ""}${relief ? "-relief" : ""}`;
  return m;
}

// Les ombres du soleil en temps reel (qualite haute) : une zone de 48 m qui suit le joueur, calee sur la grille
// des texels de l'ombre (sinon les bords des ombres scintillent quand on marche). suivre(x, z) a chaque image,
// couper() si l'appareil peine.
export function ombresSoleil(renderer, scene, soleil, taille = 2048) {
  const R = 24;
  renderer.shadowMap.enabled = true;
  // (PCFSoftShadowMap a disparu de three.js : le PCF actuel adoucit les bords selon shadow.radius)
  renderer.shadowMap.type = PCFShadowMap;
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(taille, taille);
  Object.assign(soleil.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 200 });
  soleil.shadow.camera.updateProjectionMatrix();
  soleil.shadow.bias = -0.0004;
  soleil.shadow.normalBias = 0.035;
  soleil.shadow.radius = taille > 2048 ? 3 : 2.2;      // penombre douce, plus large avec une ombre plus fine
  scene.add(soleil.target);
  const versSoleil = soleil.position.clone().normalize();
  const avant = versSoleil.clone().negate();
  const droite = new Vector3(0, 1, 0).cross(avant).normalize();
  const haut = avant.clone().cross(droite).normalize();
  // le soleil bouge (la ville suit l'heure de Soléra) : on recalcule le repere des ombres
  const orienter = (dir) => {
    versSoleil.copy(dir).normalize();
    avant.copy(versSoleil).negate();
    droite.set(0, 1, 0).cross(avant).normalize();
    haut.copy(avant).cross(droite).normalize();
  };
  const texel = (2 * R) / taille;
  const p = new Vector3();
  const centre = new Vector3();
  return {
    suivre(x, z) {
      centre.set(x, 0, z);
      const u = Math.round(centre.dot(droite) / texel) * texel;
      const v = Math.round(centre.dot(haut) / texel) * texel;
      p.copy(droite).multiplyScalar(u).addScaledVector(haut, v).addScaledVector(avant, centre.dot(avant));
      soleil.target.position.copy(p);
      soleil.target.updateMatrixWorld();
      soleil.position.copy(p).addScaledVector(versSoleil, 100);
    },
    orienter,
    couper() {
      soleil.shadow.intensity = 0;
      renderer.shadowMap.autoUpdate = false;
    },
  };
}
