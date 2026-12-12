// Le post-traitement de la qualite « haute » (ordinateur), dans un morceau a part : les telephones ne le
// chargent jamais. Occlusion ambiante (GTAO), halo des lumieres fortes, bords lisses (MSAA), tonalite, puis
// etalonnage des couleurs (vivacite, contraste doux, ombres fraiches et lumieres chaudes, vignette, anti-paliers).
// Les reglages qui changent avec l'heure (halo plus fort la nuit...) sont faits par graphisme.js.
import { HalfFloatType, Vector2, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

// L'etalonnage, apres la tonalite (couleurs d'ecran) : ce que fait un coloriste au cinema, en plus discret.
//  - vivacite : les couleurs ternes gagnent en saturation, les couleurs deja vives (peau, tenues) ne bougent presque pas ;
//  - contraste doux : une courbe en S legere (plus de relief, sans boucher les noirs) ;
//  - ombres un peu fraiches, lumieres un peu chaudes (le soleil d'Abidjan) ; la nuit, tout bleuit legerement ;
//  - vignette : les bords de l'image s'assombrissent un peu, le regard va au centre ;
//  - un bruit d'un demi-niveau : plus de paliers visibles dans les degrades du ciel et de la brume.
const ETALONNAGE = {
  uniforms: {
    tDiffuse: { value: null },
    vivacite: { value: 0.22 },
    contraste: { value: 0.14 },
    teinte: { value: 1.0 },
    vignette: { value: 0.22 },
    nuit: { value: 0 },
    temps: { value: 0 },
  },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vivacite; uniform float contraste; uniform float teinte; uniform float vignette;
    uniform float nuit; uniform float temps; varying vec2 vUv;
    float bruit(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = clamp(c.rgb, 0.0, 1.0);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
      col = mix(vec3(l), col, 1.0 + vivacite * (1.0 - sat) * (1.0 - 0.4 * nuit));
      col = mix(col, col * col * (3.0 - 2.0 * col), contraste);
      vec3 froid = mix(vec3(0.97, 0.99, 1.04), vec3(0.88, 0.95, 1.12), nuit);
      vec3 chaud = mix(vec3(1.035, 1.0, 0.96), vec3(1.04, 0.99, 0.92), nuit);
      col *= mix(vec3(1.0), mix(froid, chaud, smoothstep(0.08, 0.85, l)), teinte);
      vec2 d = vUv - 0.5;
      col *= 1.0 - (vignette + 0.12 * nuit) * smoothstep(0.12, 0.75, dot(d, d) * 2.0);
      col += (bruit(gl_FragCoord.xy + fract(temps) * 61.0) - 0.5) / 255.0;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }`,
};

// Le post-traitement (qualite « haute »). La scene est dessinee dans une image en virgule flottante (lumieres
// au-dela du blanc gardees pour le halo), puis OutputPass fait la tonalite (Neutral) et le passage en sRGB.
// { ultra: true } : occlusion plus fine (plus d'echantillons), halo calcule plus grand.
export function creerComposition(renderer, scene, camera, { ultra = false } = {}) {
  const cible = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples || 0) });
  const composer = new EffectComposer(renderer, cible);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, 1, 1);
  gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.3, thickness: 1.0, scale: 1.0, samples: ultra ? 16 : 12 });
  gtao.blendIntensity = 0.65;
  // les objets transparents (vitres, eau, ombres rondes des avatars) et les etiquettes (noms, bulles) ne comptent
  // pas pour l'occlusion : sinon
  // l'eau cacherait le fond de la piscine et chaque vitre ferait un halo sombre
  const normales = gtao._renderOverride?.bind(gtao);
  if (normales) {
    gtao._renderOverride = (r, materiau, ...reste) => {
      if (materiau !== gtao.normalMaterial) return normales(r, materiau, ...reste);
      const caches = [];
      scene.traverseVisible((o) => { if (o.isSprite || ((o.isMesh || o.isPoints) && o.material?.transparent)) caches.push(o); });
      for (const o of caches) o.visible = false;
      normales(r, materiau, ...reste);
      for (const o of caches) o.visible = true;
    };
  }
  composer.addPass(gtao);
  // halo discret, seulement au-dessus de tout ce que la lumiere cuite peut eclairer (au plus 2,0 x la couleur : un
  // sol blanc en plein soleil) : seuls les neons (x3 en qualite haute) brillent
  const halo = new UnrealBloomPass(new Vector2(ultra ? 512 : 256, ultra ? 512 : 256), 0.3, 0.3, 2.4);
  composer.addPass(halo);
  composer.addPass(new OutputPass());
  const passeEtalonnage = new ShaderPass(ETALONNAGE);
  composer.addPass(passeEtalonnage);
  const u = passeEtalonnage.uniforms;
  const etalonnage = {
    passe: passeEtalonnage,
    regler({ nuit = 0, temps = 0 } = {}) { u.nuit.value = nuit; u.temps.value = temps; },
  };
  return {
    composer, gtao, halo, etalonnage,
    rendre() { composer.render(); },
    taille(largeur, hauteur, finesse) {
      composer.setPixelRatio(finesse);
      composer.setSize(largeur, hauteur);
    },
  };
}
