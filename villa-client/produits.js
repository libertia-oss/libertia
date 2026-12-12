// Les « photos » des produits du catalogue (supermarche, bar) : des illustrations dessinees en SVG, une par article, dans le
// style d'un catalogue (flacon, canette, bouteille, boite, sachet, pot, fruit...), avec son etiquette. Rien a telecharger.
// Chaque article a sa forme, ses couleurs et le mot de son etiquette ; images creees a la demande et gardees.
import * as Vie from "../lib/jeux/vie.js";

const cache = new Map();

// forme, couleur principale, couleur de l'etiquette ; (le mot de l'etiquette vient du nom de l'article)
export const SPEC = {
  // boissons du bar
  bissap: ["verrehaut", "#B3123E", "#FFE4EC"], gnamakoudji: ["verrehaut", "#E8B04A", "#FFF3D6"], baobab: ["verrehaut", "#F5E6C8", "#8A6A2E"],
  sucrerie: ["canette", "#E0541E", "#FFF"], eaumin: ["bouteillerond", "#9FD8F5", "#0B5C8A"], cola: ["canette", "#7A1414", "#FFF"],
  orange: ["verrehaut", "#F59E0B", "#FFF3D6"], ananas: ["verrehaut", "#F3D035", "#6B5300"], malta: ["canette", "#4A2A12", "#FFE9B8"],
  citronnade: ["verrehaut", "#EAF28A", "#3F5200"], eaucoco: ["coco", "#F4EAD5", "#6B4A1E"], cafe: ["tasse", "#5A3418", "#FFF"], thementhe: ["tasse", "#7BB661", "#FFF"],
  biere: ["bouteillebiere", "#C8861A", "#F6E3A8"], pression: ["chope", "#E6A91E", "#FFF"], brune: ["bouteillebiere", "#5A2D0C", "#F2D9A8"],
  stout: ["bouteillebiere", "#1C1410", "#E3C27A"], panache: ["canette", "#E8C13A", "#4A3A00"], cidre: ["bouteillebiere", "#D9A441", "#7A5A12"],
  bangui: ["calebasse", "#D8C9A2", "#6B4A1E"], koutoukou: ["bouteillecarree", "#C79A52", "#FFF"],
  vin: ["verrevin", "#7B1230", "#FFF"], vinblanc: ["verrevin", "#E6D27A", "#FFF"], rose: ["verrevin", "#F2A0B4", "#FFF"],
  bordeaux: ["verrevin", "#5E0E26", "#FFF"], bourgogne: ["verrevin", "#8A1B3A", "#FFF"], cotesdurhone: ["verrevin", "#6E1428", "#FFF"],
  chianti: ["verrevin", "#8B1A2A", "#FFF"], chardonnay: ["verrevin", "#E9D98A", "#FFF"], sauvignon: ["verrevin", "#DDE79A", "#FFF"], muscat: ["verrevin", "#EBC96A", "#FFF"],
  bouteillerouge: ["bouteillevin", "#2A0A12", "#F4E9D0"], bouteilleblanc: ["bouteillevin", "#B9C36A", "#FFF"], boutrose: ["bouteillevin", "#E9A3B3", "#FFF"],
  boutchianti: ["bouteillevin", "#26110E", "#E8C57A"], boutrioja: ["bouteillevin", "#2A0F10", "#D9B15C"], boutchablis: ["bouteillevin", "#C6CF7C", "#FFF"],
  boutsaintemilion: ["bouteillevin", "#1E0A12", "#E3C27A"], boutchateauneuf: ["bouteillevin", "#201010", "#E8D08A"], boutpommard: ["bouteillevin", "#240B14", "#F0D79A"],
  prosecco: ["flute", "#F1E3A0", "#FFF"], coupe: ["flute", "#F3DE8A", "#FFF"], champagne: ["bouteillechamp", "#1C2B20", "#E8C860"], champrose: ["bouteillechamp", "#7B2D4A", "#F0C0D0"], cuvee: ["bouteillechamp", "#0F0F14", "#E8C860"],
  whisky: ["verretumbler", "#C67A1E", "#FFF"], bourbon: ["verretumbler", "#B5651D", "#FFF"], vodka: ["verretumbler", "#EAF4FA", "#FFF"], gin: ["verretumbler", "#DCEFE9", "#FFF"],
  rhumblanc: ["verretumbler", "#F2F2EA", "#FFF"], rhumambre: ["verretumbler", "#A9521B", "#FFF"], cognac: ["verretumbler", "#9A4A12", "#FFF"], tequila: ["verretumbler", "#EBDDB0", "#FFF"],
  pastis: ["verretumbler", "#EAD97A", "#FFF"], liqueurcafe: ["verretumbler", "#3A2012", "#FFF"],
  cocktail: ["cocktail", "#F0603A", "#FFD24A"], mojito: ["cocktail", "#8FD06A", "#2F7A1E"], pinacolada: ["cocktail", "#F6EBC8", "#F0B840"], caipirinha: ["cocktail", "#D7E88A", "#4A7A1E"],
  margarita: ["cocktail", "#CDE8A4", "#F0F0E0"], planteur: ["cocktail", "#F08A2A", "#E04A1A"], spritz: ["cocktail", "#F5792A", "#F5C84A"], sunrise: ["cocktail", "#F0602A", "#F4C34A"],
  // les plats cuisines (assiettes : la couleur principale est celle de l'aliment)
  garba: ["garba", "#F1E3B8", "#E0452E"], alloco: ["alloco", "#F2B51D", "#C0392B"], attieke: ["attiekepoisson", "#F1E3B8", "#E0452E"],
  poulet: ["poulet", "#B8651B", "#E0452E"], brochettes: ["brochettes", "#8A4A1E", "#FFF"], crevettes: ["crevettes", "#F28E6B", "#FFF"],
  gambas: ["gambas", "#F2705A", "#FFF"], plateau: ["plateau", "#D9381E", "#FFF"], wagyu: ["wagyu", "#8B3A1E", "#FFF"], coco: ["coco", "#8A5A2B", "#FFF"],
  // supermarche
  pain: ["pain", "#C98B3A", "#FFF"], croissant: ["croissant", "#D9992E", "#FFF"], brioche: ["pain", "#E0A24A", "#FFF"], gateau: ["gateau", "#5A3418", "#F6E3C0"],
  banane: ["fruitbanane", "#F4D03F", "#FFF"], mangue: ["fruitrond", "#F29A2E", "#5E9E3A"], pommes: ["fruitrond", "#D0312D", "#4B8A2E"], oranges: ["fruitrond", "#F28C1E", "#4B8A2E"],
  ananasfruit: ["ananas", "#E3B730", "#3E8A2E"], papaye: ["fruitovale", "#EE8F2F", "#4B8A2E"], tomates: ["fruitrond", "#DD3322", "#4B8A2E"], avocat: ["fruitovale", "#4A6A2A", "#C9D86A"],
  riz: ["sachet", "#F5F1E6", "#C0392B"], pates: ["sachet", "#E8B84A", "#B03A1E"], nouilles: ["sachet", "#E5602E", "#FFE9A8"], haricots: ["conserve", "#B84A24", "#FFF"],
  sardines: ["conservebasse", "#2E6FA8", "#FFF"], thon: ["conservebasse", "#C0392B", "#FFF"], mais: ["conserve", "#E8C13A", "#2F7A1E"], cereales: ["boite", "#F1A41E", "#B03A1E"],
  confiture: ["pot", "#C0392B", "#FFF"], cacao: ["conserve", "#5A3418", "#F6E3C0"], laitpoudre: ["conserve", "#F2F2F2", "#2E6FA8"],
  yaourt: ["pot", "#F6F6F6", "#E84A8A"], laitfrais: ["brique", "#F4F7FB", "#2E6FA8"], fromage: ["fromage", "#F4C842", "#FFF"], oeufs: ["oeufs", "#E8D9B5", "#FFF"], jambon: ["jambon", "#F0A0A0", "#FFF"], glace: ["glace", "#F7D4B0", "#C0392B"],
  eau: ["sachet", "#CFEAF8", "#1E6FA8"], eaugrande: ["bouteillerond", "#9FD8F5", "#0B5C8A"], colagrand: ["bouteillerond", "#3A1010", "#C0392B"], jusorange: ["brique", "#F59E0B", "#FFF"],
  jusananas: ["brique", "#F3D035", "#2F7A1E"], maltabouteille: ["bouteillerond", "#4A2A12", "#FFE9B8"],
  biscuits: ["boite", "#D6A24A", "#7A4A12"], chips: ["sachet", "#F5C24A", "#C0392B"], tablette: ["tablette", "#4A2A18", "#E8C13A"], bonbons: ["sachet", "#E84A8A", "#FFE04A"], arachides: ["sachet", "#B8863A", "#FFF"], chewing: ["boite", "#6CCB9A", "#FFF"],
  savon: ["savon", "#F6C6D8", "#B03A6A"], dentifrice: ["tube", "#F4F7FB", "#2E7AC8"], shampoing: ["flacon", "#4A9BD8", "#FFF"], geldouche: ["flacon", "#4AC8A0", "#FFF"], deodorant: ["flaconhaut", "#C8D4E0", "#2E6FA8"], parfum: ["parfum", "#E8A0C8", "#F6E3A8"],
  bierecave: ["bouteillebiere", "#C8861A", "#F6E3A8"], brunecave: ["bouteillebiere", "#5A2D0C", "#F2D9A8"], vintable: ["bouteillevin", "#2A0A12", "#F4E9D0"], bordeauxcave: ["bouteillevin", "#1E0A12", "#E3C27A"],
  rosecave: ["bouteillevin", "#E9A3B3", "#FFF"], chardocave: ["bouteillevin", "#C6CF7C", "#FFF"], champcave: ["bouteillechamp", "#1C2B20", "#E8C860"],
  whiskycave: ["bouteillecarree", "#B8661C", "#1F1F1F"], rhumcave: ["bouteillecarree", "#7A3A12", "#E8C860"], vodkacave: ["bouteillecarree", "#DCEAF4", "#2E6FA8"], cognaccave: ["bouteillecarree", "#8A4410", "#E8C860"],
};

const par_defaut = (def) => (def.cat === "soft" ? ["canette", "#4A9BD8", "#FFF"] : def.cat ? ["bouteillevin", "#2A0A12", "#F4E9D0"] : ["boite", "#D6A24A", "#7A4A12"]);   // (un plat ou un produit inconnu n'est jamais une bouteille)
const echapper = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// « #FFF » doit valoir « #FFFFFF » : sinon la couleur est mal lue (et un texte blanc tombait sur une etiquette blanche : etiquette vide)
const hex6 = (hex) => (hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex);
const luminance = (hex) => { const n = parseInt(hex6(hex).slice(1), 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const eclaircir = (hex, k) => {
  const n = parseInt(hex6(hex).slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + (k > 0 ? (255 - v) * k : v * k))));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
};
// le mot de l'etiquette : le premier mot utile du nom, en majuscules, court
// des etiquettes qui disent ce que montre l'image (le premier mot du nom ne suffit pas toujours)
const ETIQUETTES = { eau: "EAU", sucrerie: "SODA", sunrise: "SUNRISE", chewing: "CHEWING", cotesdurhone: "RHÔNE", boutsaintemilion: "ST-ÉMILION", boutchateauneuf: "CHÂTEAU", gnamakoudji: "GNAMA", caipirinha: "CAIPI", pinacolada: "PIÑA COLADA", pates: "PÂTES", wagyu: "FILET", cacao: "CACAO", jusorange: "ORANGE", maltabouteille: "MALTA" };
const mot = (nom, id) => ETIQUETTES[id] || motDe(nom);
const motDe = (nom) => {
  const m = nom.replace(/\(.*?\)/g, "").replace(/\b(de|du|des|la|le|les|au|à|en|d’|l’|bouteille|verre|coupe|jus|boisson|eau|grande)\b/gi, " ").trim().split(/\s+/)[0] || nom;
  return m.slice(0, 9).toUpperCase();
};

// une illustration : retourne le corps SVG (dans un cadre 120 x 150)
function corps(forme, c, e, texte) {
  const clair = eclaircir(c, 0.45); const fonce = eclaircir(c, -0.35);
  const grad = `<linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${fonce}"/><stop offset=".35" stop-color="${clair}"/><stop offset=".7" stop-color="${c}"/><stop offset="1" stop-color="${fonce}"/></linearGradient>`;
  const etiquette = (x, y, w, h, taille = 11) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${e}"/><text x="${x + w / 2}" y="${y + h / 2 + taille * 0.36}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${taille}" fill="${luminance(e) > 0.55 ? eclaircir(c, -0.6) : "#FFFFFF"}">${echapper(texte)}</text>`;
  switch (forme) {
    case "bouteillevin": case "bouteillechamp": {
      const champ = forme === "bouteillechamp";
      const capsule = champ ? "#D9B54A" : eclaircir(c, -0.5);
      return `<defs>${grad}</defs><path d="M52 14h16v8c0 6 1 10 5 18 5 9 8 16 8 28v62c0 5-4 8-8 8H47c-4 0-8-3-8-8V68c0-12 3-19 8-28 4-8 5-12 5-18z" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><rect x="51" y="8" width="18" height="${champ ? 26 : 22}" rx="3" fill="${capsule}"/>${etiquette(42, 84, 36, 34, 8)}<rect x="46" y="48" width="5" height="60" rx="2.5" fill="#fff" opacity=".2"/>`;
    }
    case "bouteillebiere":
      return `<defs>${grad}</defs><path d="M53 18h14v14c0 8 11 14 11 30v68c0 4-3 6-6 6H48c-3 0-6-2-6-6V62c0-16 11-22 11-30z" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><rect x="52" y="10" width="16" height="10" rx="2" fill="#C8A04A"/>${etiquette(44, 78, 32, 32, 8)}<rect x="47" y="60" width="4" height="60" rx="2" fill="#fff" opacity=".22"/>`;
    case "bouteillecarree":
      return `<defs>${grad}</defs><rect x="52" y="8" width="16" height="14" rx="3" fill="#2A2A2A"/><path d="M54 22h12l8 12v98c0 4-3 6-6 6H52c-3 0-6-2-6-6V34z" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/>${etiquette(44, 70, 32, 40, 8)}`;
    case "bouteillerond":
      return `<defs>${grad}</defs><rect x="50" y="8" width="20" height="12" rx="3" fill="${e}"/><path d="M52 20h16c3 12 12 16 12 32v78c0 6-4 10-10 10H50c-6 0-10-4-10-10V52c0-16 9-20 12-32z" fill="url(#g)" stroke="${fonce}" stroke-width="1.2" opacity=".95"/>${etiquette(42, 70, 36, 34, 8)}`;
    case "canette":
      return `<defs>${grad}</defs><rect x="36" y="22" width="48" height="108" rx="7" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><ellipse cx="60" cy="22" rx="24" ry="5" fill="#C9CED6"/><ellipse cx="60" cy="130" rx="24" ry="4" fill="#9AA0A8"/>${etiquette(40, 56, 40, 38, 9)}`;
    case "conserve":
      return `<defs>${grad}</defs><rect x="34" y="34" width="52" height="86" rx="5" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><ellipse cx="60" cy="34" rx="26" ry="5" fill="#C9CED6"/><ellipse cx="60" cy="120" rx="26" ry="4" fill="#9AA0A8"/>${etiquette(38, 58, 44, 38, 9)}`;
    case "conservebasse":
      return `<defs>${grad}</defs><rect x="22" y="68" width="76" height="46" rx="6" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><ellipse cx="60" cy="68" rx="38" ry="6" fill="#C9CED6"/>${etiquette(30, 78, 60, 26, 10)}`;
    case "boite":
      return `<defs>${grad}</defs><rect x="28" y="22" width="64" height="104" rx="4" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><rect x="28" y="22" width="64" height="14" fill="${e}" opacity=".9"/>${etiquette(34, 54, 52, 40, 10)}<circle cx="60" cy="108" r="9" fill="${e}" opacity=".85"/>`;
    case "sachet":
      return `<defs>${grad}</defs><path d="M30 24h60l-4 100c0 4-2 6-6 6H40c-4 0-6-2-6-6z" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><path d="M30 24h60v8H30z M32 30l4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4 4-4" fill="${fonce}" opacity=".5"/>${etiquette(36, 58, 48, 44, 10)}`;
    case "pot":
      return `<defs>${grad}</defs><rect x="32" y="40" width="56" height="78" rx="9" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><rect x="30" y="30" width="60" height="14" rx="4" fill="${e}"/>${etiquette(36, 64, 48, 32, 10)}`;
    case "brique":
      return `<defs>${grad}</defs><path d="M34 40l26-12 26 12v84l-26 8-26-8z" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><path d="M34 40l26 10 26-10" fill="none" stroke="${fonce}" stroke-width="1.2"/>${etiquette(38, 66, 44, 36, 9)}`;
    case "tube":
      return `<defs>${grad}</defs><path d="M40 28h40l-4 92H44z" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><rect x="42" y="120" width="36" height="12" rx="3" fill="${e}"/><rect x="40" y="18" width="40" height="12" rx="3" fill="${e}"/>${etiquette(42, 58, 36, 36, 9)}`;
    case "flacon": case "flaconhaut":
      return `<defs>${grad}</defs><rect x="${forme === "flacon" ? 38 : 42}" y="16" width="${forme === "flacon" ? 44 : 36}" height="14" rx="3" fill="${e}"/><rect x="${forme === "flacon" ? 32 : 38}" y="30" width="${forme === "flacon" ? 56 : 44}" height="94" rx="12" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/>${etiquette(forme === "flacon" ? 38 : 42, 62, forme === "flacon" ? 44 : 36, 38, 9)}`;
    case "parfum":
      return `<defs>${grad}</defs><rect x="50" y="14" width="20" height="16" rx="3" fill="#C9A84A"/><rect x="54" y="30" width="12" height="8" fill="#C9CED6"/><rect x="34" y="38" width="52" height="84" rx="10" fill="url(#g)" stroke="${fonce}" stroke-width="1.2" opacity=".95"/>${etiquette(40, 68, 40, 28, 8)}`;
    case "savon":
      return `<defs>${grad}</defs><rect x="24" y="62" width="72" height="42" rx="12" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/>${etiquette(36, 74, 48, 18, 9)}<circle cx="86" cy="52" r="6" fill="#fff" opacity=".6"/><circle cx="96" cy="40" r="4" fill="#fff" opacity=".5"/>`;
    case "tablette":
      return `<defs>${grad}</defs><rect x="24" y="30" width="72" height="92" rx="4" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/>${[0, 1, 2].map((i) => `<line x1="24" x2="96" y1="${60 + i * 20}" y2="${60 + i * 20}" stroke="${fonce}" stroke-width="1.5"/>`).join("")}${etiquette(32, 38, 56, 16, 9)}`;
    case "pain":
      return `<defs>${grad}</defs><path d="M18 90c0-26 20-42 42-42s42 16 42 42c0 14-8 20-20 20H38c-12 0-20-6-20-20z" fill="url(#g)" stroke="${fonce}" stroke-width="1.5"/>${[0, 1, 2].map((i) => `<path d="M${38 + i * 18} 64l10 22" stroke="${eclaircir(c, 0.6)}" stroke-width="4" stroke-linecap="round" fill="none"/>`).join("")}`;
    case "croissant":
      return `<defs>${grad}</defs><path d="M14 98c4-30 26-48 46-48s42 18 46 48c-10-8-18-8-26-2-8-8-18-8-26 0-8-6-16-6-26 2z" fill="url(#g)" stroke="${fonce}" stroke-width="1.5"/>${[0, 1, 2].map((i) => `<path d="M${36 + i * 20} 62v24" stroke="${fonce}" stroke-width="2" fill="none" opacity=".6"/>`).join("")}`;
    case "gateau":
      return `<defs>${grad}</defs><path d="M16 96L60 60l44 36v22H16z" fill="url(#g)" stroke="${fonce}" stroke-width="1.5"/><path d="M16 96h88" stroke="${e}" stroke-width="6"/><circle cx="60" cy="56" r="7" fill="#C0392B"/>`;
    case "fruitrond":
      return `<defs>${grad}</defs><circle cx="60" cy="86" r="38" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><path d="M60 50c0-10 6-18 16-20-2 10-8 16-16 20z" fill="${e}"/><circle cx="48" cy="72" r="6" fill="#fff" opacity=".35"/>`;
    case "fruitovale":
      return `<defs>${grad}</defs><ellipse cx="60" cy="84" rx="30" ry="44" fill="url(#g)" stroke="${fonce}" stroke-width="1.2" transform="rotate(18 60 84)"/><path d="M62 38c2-8 8-12 14-12-1 8-6 12-14 12z" fill="${e}"/>`;
    case "fruitbanane":
      return `<defs>${grad}</defs><path d="M22 52c4 44 36 70 80 62-4 10-14 18-30 18-40 0-62-34-50-80z" fill="url(#g)" stroke="${fonce}" stroke-width="1.5"/><path d="M26 48l8-14" stroke="#5A4A12" stroke-width="5" stroke-linecap="round"/>`;
    case "ananas":
      return `<defs>${grad}</defs><ellipse cx="60" cy="96" rx="28" ry="38" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><path d="M60 60l-18-34 18 14 0-22 0 22 18-14z" fill="${e}"/>${[0, 1, 2].map((i) => `<path d="M${42 + i * 14} 74l-6 40 M${42 + i * 14} 74l6 40" stroke="${fonce}" stroke-width="1" opacity=".4" fill="none"/>`).join("")}`;
    case "oeufs":
      return `<defs>${grad}</defs><rect x="14" y="76" width="92" height="38" rx="6" fill="#B9A98A" stroke="#8F8062" stroke-width="1.2"/>${[0, 1, 2].map((i) => `<ellipse cx="${34 + i * 26}" cy="74" rx="11" ry="15" fill="url(#g)" stroke="${fonce}" stroke-width="1"/>`).join("")}`;
    case "fromage":
      return `<defs>${grad}</defs><path d="M14 98L98 56v42z" fill="url(#g)" stroke="${fonce}" stroke-width="1.5"/><path d="M14 98h84v14H14z" fill="${fonce}" opacity=".35"/><circle cx="62" cy="86" r="5" fill="${fonce}" opacity=".45"/><circle cx="80" cy="76" r="4" fill="${fonce}" opacity=".45"/>`;
    case "jambon":
      return `<defs>${grad}</defs><rect x="22" y="64" width="76" height="44" rx="6" fill="#F3F6FA" stroke="#B9C2CE"/><ellipse cx="60" cy="86" rx="28" ry="14" fill="url(#g)" stroke="${fonce}"/>`;
    case "glace":
      return `<defs>${grad}</defs><path d="M44 78h32l-16 50z" fill="#D9A24A" stroke="#A8782A" stroke-width="1.2"/><circle cx="60" cy="66" r="22" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/><circle cx="60" cy="42" r="6" fill="${e}"/>`;
    case "verrevin":
      return `<defs>${grad}</defs><path d="M40 24h40c2 28-4 48-20 48S38 52 40 24z" fill="#fff" fill-opacity=".35" stroke="#9AA6B2" stroke-width="1.5"/><path d="M42 40h36c0 20-6 30-18 30S42 60 42 40z" fill="${c}"/><rect x="58" y="72" width="4" height="46" fill="#9AA6B2"/><ellipse cx="60" cy="122" rx="20" ry="5" fill="#9AA6B2"/>`;
    case "flute":
      return `<defs>${grad}</defs><path d="M48 14h24l-2 60c0 10-4 16-10 16s-10-6-10-16z" fill="#fff" fill-opacity=".35" stroke="#9AA6B2" stroke-width="1.5"/><path d="M50 34h20l-1 40c0 8-4 12-9 12s-9-4-9-12z" fill="${c}"/>${[0, 1, 2, 3].map((i) => `<circle cx="${56 + (i % 2) * 8}" cy="${44 + i * 10}" r="1.8" fill="#fff" opacity=".8"/>`).join("")}<rect x="58" y="90" width="4" height="30" fill="#9AA6B2"/><ellipse cx="60" cy="124" rx="16" ry="4" fill="#9AA6B2"/>`;
    case "verretumbler":
      return `<defs>${grad}</defs><path d="M34 40h52l-6 80H40z" fill="#fff" fill-opacity=".3" stroke="#9AA6B2" stroke-width="1.5"/><path d="M37 66h46l-4 52H41z" fill="${c}" opacity=".95"/><rect x="48" y="78" width="12" height="12" rx="2" fill="#fff" opacity=".55"/>`;
    case "verrehaut":
      return `<defs>${grad}</defs><path d="M38 30h44l-5 90H43z" fill="#fff" fill-opacity=".3" stroke="#9AA6B2" stroke-width="1.5"/><path d="M40 48h40l-3 70H43z" fill="${c}"/><rect x="66" y="12" width="5" height="48" rx="2" fill="${e}" transform="rotate(14 66 12)"/>`;
    case "cocktail":
      return `<defs>${grad}</defs><path d="M22 34h76L60 82z" fill="#fff" fill-opacity=".3" stroke="#9AA6B2" stroke-width="1.5"/><path d="M28 40h64L60 78z" fill="${c}"/><rect x="58" y="82" width="4" height="36" fill="#9AA6B2"/><ellipse cx="60" cy="122" rx="20" ry="5" fill="#9AA6B2"/><circle cx="92" cy="36" r="10" fill="${e}"/><rect x="74" y="12" width="3" height="30" fill="#E0541E" transform="rotate(20 74 12)"/>`;
    case "chope":
      return `<defs>${grad}</defs><path d="M28 30h52l-4 90H32z" fill="#fff" fill-opacity=".3" stroke="#9AA6B2" stroke-width="1.5"/><path d="M31 52h46l-3 66H34z" fill="${c}"/><path d="M28 30h52c0 14-8 22-26 22s-26-8-26-22z" fill="#fff"/><path d="M80 44h12c8 0 8 36 0 36H78" fill="none" stroke="#9AA6B2" stroke-width="5"/>`;
    // ---- les plats cuisines : toujours une assiette (jamais une bouteille)
    case "garba": case "attiekepoisson": case "alloco": case "poulet": case "brochettes": case "crevettes": case "gambas": case "plateau": case "wagyu": {
      const assiette = `<ellipse cx="60" cy="108" rx="48" ry="17" fill="#F8FAFC" stroke="#B9C2CE" stroke-width="1.5"/><ellipse cx="60" cy="106" rx="36" ry="12" fill="#EDF1F6"/>`;
      const grains = (x0, y0, n, col) => Array.from({ length: n }, (_, i) => `<circle cx="${x0 + ((i * 37) % 60)}" cy="${y0 + ((i * 53) % 26)}" r="1.6" fill="${col}" opacity=".7"/>`).join("");
      const crevette = (x, y, k, col) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0c14-14 34-10 36 6 0 12-12 18-24 14l4-8c8 2 14-2 12-8-2-8-14-8-22 2z" fill="${col}" stroke="${eclaircir(col, -0.4)}" stroke-width="1.2"/><path d="M8-4l4 10M16-8l4 12M24-8l2 12" stroke="${eclaircir(col, -0.4)}" stroke-width="1.2" fill="none"/><path d="M-2 4l-8-6M-2 4l-8 4" stroke="${eclaircir(col, -0.4)}" stroke-width="1.5" fill="none"/></g>`;
      if (forme === "garba") {
        return `${assiette}<path d="M24 104c0-26 16-42 36-42s36 16 36 42c-12 8-60 8-72 0z" fill="${c}" stroke="${fonce}" stroke-width="1.2"/>${grains(36, 70, 26, fonce)}<path d="M56 70c12-10 30-4 32 10-6 10-22 14-32 6z" fill="#C9772B" stroke="#8A4C14" stroke-width="1.2"/><path d="M64 74l16 6M62 80l16 6" stroke="#8A4C14" stroke-width="1.2" fill="none"/><circle cx="34" cy="100" r="7" fill="${e}" stroke="#A3261C"/><circle cx="86" cy="102" r="6" fill="#F6F1E4" stroke="#C9B98A"/>`;
      }
      if (forme === "attiekepoisson") {
        return `${assiette}<path d="M22 104c0-18 12-30 28-30s28 12 28 30c-8 6-48 6-56 0z" fill="${c}" stroke="${fonce}" stroke-width="1.2"/>${grains(28, 82, 18, fonce)}<path d="M30 84c18-16 52-14 68 0-16 14-50 16-68 0z" fill="#B8651B" stroke="#7A3F0E" stroke-width="1.5"/><path d="M98 84l14-10v20z" fill="#B8651B" stroke="#7A3F0E" stroke-width="1.2"/><circle cx="40" cy="82" r="2.6" fill="#fff"/><path d="M52 74l6 20M64 72l6 22M76 74l6 18" stroke="#5E2E08" stroke-width="2" fill="none" opacity=".6"/><circle cx="92" cy="108" r="7" fill="#F4D03F" stroke="#B89A18"/>`;
      }
      if (forme === "alloco") {
        const tr = [[34, 88, -20], [52, 80, 10], [72, 86, 30], [44, 100, 5], [66, 100, -15], [84, 98, 18]];
        return `${assiette}${tr.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="14" ry="8" transform="rotate(${r} ${x} ${y})" fill="${c}" stroke="#9A6A0E" stroke-width="1.4"/><ellipse cx="${x}" cy="${y}" rx="8" ry="4" transform="rotate(${r} ${x} ${y})" fill="#FFD966" opacity=".7"/>`).join("")}<circle cx="96" cy="76" r="9" fill="#F6F1E4" stroke="#B9C2CE"/><circle cx="96" cy="76" r="6" fill="${e}"/>`;
      }
      if (forme === "poulet") {
        const pilon = (x, y, r) => `<g transform="rotate(${r} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="22" ry="15" fill="${c}" stroke="#6B3410" stroke-width="1.5"/><rect x="${x + 16}" y="${y - 4}" width="22" height="8" rx="4" fill="#F4EBDD" stroke="#B9A98A"/><circle cx="${x + 38}" cy="${y - 5}" r="5" fill="#F4EBDD" stroke="#B9A98A"/><circle cx="${x + 38}" cy="${y + 5}" r="5" fill="#F4EBDD" stroke="#B9A98A"/><path d="M${x - 14} ${y - 6}c8-6 20-6 28 0" stroke="#F0B060" stroke-width="3" fill="none" opacity=".7"/></g>`;
        return `${assiette}${pilon(40, 82, -12)}${pilon(46, 98, 10)}<path d="M20 106c4-8 10-8 14 0" stroke="${e}" stroke-width="3" fill="none"/>`;
      }
      if (forme === "brochettes") {
        const pique = (y) => `<line x1="14" y1="${y + 6}" x2="106" y2="${y - 6}" stroke="#C9A36A" stroke-width="3" stroke-linecap="round"/>${[0, 1, 2, 3, 4].map((i) => { const t = 0.16 + i * 0.17; const x = 14 + 92 * t; const yy = y + 6 - 12 * t; return `<rect x="${x - 7}" y="${yy - 7}" width="14" height="14" rx="3" fill="${i % 2 ? "#E0872A" : c}" stroke="#6B3410" stroke-width="1.2"/>`; }).join("")}`;
        return `${assiette}${pique(74)}${pique(90)}${pique(106)}`;
      }
      if (forme === "crevettes") return `${assiette}${crevette(18, 90, 1.2, c)}${crevette(46, 76, 1.2, c)}${crevette(30, 104, 1.1, c)}<circle cx="98" cy="88" r="9" fill="#F4D03F" stroke="#B89A18"/><path d="M98 80v16M90 88h16" stroke="#B89A18" stroke-width="1" opacity=".6"/>`;
      if (forme === "gambas") return `${assiette}${crevette(16, 96, 1.5, c)}${crevette(44, 80, 1.4, c)}<path d="M30 66c-6-10 4-14 0-24 10 6 12 14 6 24zM58 56c-6-10 4-14 0-24 10 6 12 14 6 24zM84 66c-4-8 4-12 0-20 8 4 10 12 4 20z" fill="#F59E0B" opacity=".9"/><path d="M34 66c-2-6 2-8 0-14 6 4 6 8 2 14z" fill="#FDE047"/>`;
      if (forme === "plateau") {
        return `<ellipse cx="60" cy="108" rx="52" ry="19" fill="#CBD5E1" stroke="#94A3B8" stroke-width="1.5"/><ellipse cx="60" cy="104" rx="44" ry="14" fill="#E2E8F0"/>${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${28 + i * 13}" cy="${98 + (i % 2) * 5}" r="3" fill="#fff" opacity=".8"/>`).join("")}<path d="M20 96c4-14 22-14 26 0-6 6-20 6-26 0z" fill="#9CA3AF" stroke="#6B7280"/><path d="M26 96c2-6 12-6 14 0-4 3-10 3-14 0z" fill="#FDF6E3"/><path d="M50 92c4-14 22-14 26 0-6 6-20 6-26 0z" fill="#9CA3AF" stroke="#6B7280"/><path d="M56 92c2-6 12-6 14 0-4 3-10 3-14 0z" fill="#FDF6E3"/>${crevette(72, 90, 0.9, "#F28E6B")}<path d="M88 80c8-14 22-10 20 4-6 0-10 4-12 10-4-2-8-8-8-14z" fill="${c}" stroke="#8A1B14"/><circle cx="58" cy="76" r="9" fill="#F4D03F" stroke="#B89A18"/><circle cx="58" cy="76" r="5" fill="#FDE68A"/>`;
      }
      // wagyu : un filet de boeuf, des lamelles de truffe, une herbe
      return `${assiette}<rect x="26" y="68" width="62" height="34" rx="14" transform="rotate(-8 57 85)" fill="${c}" stroke="#4A210A" stroke-width="1.5"/><path d="M36 76l30-6M34 86l40-6M38 96l40-6" stroke="#2A1004" stroke-width="2.4" fill="none" opacity=".55"/>${[[44, 74], [58, 82], [72, 76], [52, 92]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="3.4" fill="#1A1410" stroke="#5E5040" stroke-width=".8"/>`).join("")}<path d="M92 90c10-6 14-16 12-24-8 4-14 12-12 24z" fill="#3E8A2E"/><path d="M92 90c4-8 6-14 10-20" stroke="#2F7A1E" fill="none"/>`;
    }
    case "tasse":
      return `<defs>${grad}</defs><path d="M26 54h60l-6 52c-1 8-6 12-14 12H46c-8 0-13-4-14-12z" fill="#F4F4F4" stroke="#9AA6B2" stroke-width="1.5"/><ellipse cx="56" cy="54" rx="30" ry="7" fill="${c}"/><path d="M86 62h8c10 0 10 26 0 26h-12" fill="none" stroke="#9AA6B2" stroke-width="5"/><path d="M48 40c-4-8 4-10 0-18M62 40c-4-8 4-10 0-18" stroke="#B9C2CE" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case "coco":
      return `<defs>${grad}</defs><circle cx="60" cy="86" r="40" fill="${c}" stroke="#8A6A3A" stroke-width="2"/><circle cx="60" cy="86" r="26" fill="#fff" opacity=".6"/><rect x="62" y="20" width="4" height="40" fill="#E0541E" transform="rotate(14 62 20)"/>`;
    case "calebasse":
      return `<defs>${grad}</defs><path d="M52 20h16c0 12-2 18 4 26 10 12 16 22 16 40 0 24-16 40-28 40s-28-16-28-40c0-18 6-28 16-40 6-8 4-14 4-26z" fill="url(#g)" stroke="${fonce}" stroke-width="1.5"/><path d="M42 80c8 6 28 6 36 0" stroke="${e}" stroke-width="3" fill="none"/>`;
    default:
      return `<defs>${grad}</defs><rect x="34" y="26" width="52" height="100" rx="8" fill="url(#g)" stroke="${fonce}" stroke-width="1.2"/>${etiquette(38, 62, 44, 34, 10)}`;
  }
}

// L'image d'un article (id du catalogue : BOISSONS ou NOURRITURE) : un data-URI SVG.
export function imageProduit(id) {
  if (cache.has(id)) return cache.get(id);
  const def = Vie.BOISSONS[id] || Vie.NOURRITURE[id] || { nom: id };
  const [forme, c, e] = SPEC[id] || par_defaut(def);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150"><defs><radialGradient id="f" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#E8EDF4"/></radialGradient></defs><rect width="120" height="150" rx="14" fill="url(#f)"/><ellipse cx="60" cy="132" rx="34" ry="6" fill="#000" opacity=".12"/>${corps(forme, c, e, mot(def.nom, id))}</svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  cache.set(id, url);
  return url;
}

// Les VRAIES photos (facultatives) : un fichier /assets/villa/plats/<id>.webp par article, liste dans plats/index.json
// (voir plats/LISEZMOI.md pour les licences). Sans photo, on garde l'illustration dessinee ci-dessus. Le manifeste n'est lu qu'une fois.
let manifeste = null;
const lireManifeste = () => (manifeste = manifeste || fetch("/assets/villa/plats/index.json", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
export function photo(img, id) {
  lireManifeste().then((m) => {
    const v = m?.photos?.[id];
    if (!v) return;
    img.addEventListener("error", () => { img.src = imageProduit(id); }, { once: true });      // photo introuvable : retour au dessin
    img.src = `/assets/villa/plats/${encodeURIComponent(id)}.webp?v=${encodeURIComponent(v)}`;
  });
  return img;
}
