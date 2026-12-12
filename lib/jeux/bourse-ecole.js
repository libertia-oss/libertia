// Le MODE ECOLE de la bourse : sept courtes lecons et leurs quiz. Reussir un quiz (2 bonnes reponses sur 3) rapporte un peu d'argent
// du jeu, UNE SEULE FOIS par lecon ; le diplome (les sept lecons) un bonus, une seule fois. Societes et chiffres inventes.
// Les bonnes reponses restent sur le SERVEUR (villa-serveur/ville-bourse.js) : le navigateur ne recoit que les questions.
export const RECOMPENSE_LECON = 2000;
export const RECOMPENSE_DIPLOME = 10000;
export const REUSSITE = 2;                       // bonnes reponses necessaires sur 3

export const LECONS = [
  {
    id: "action", emoji: "📈", titre: "L’action", duree: "2 min",
    texte: ["🍕 Imagine une pizza : une action, c’est une part de la pizza… sauf que la pizza est une entreprise. Si l’entreprise gagne de l’argent et que les gens y croient, la part vaut plus cher ; sinon elle vaut moins.", "Tu gagnes en revendant plus cher que tu n’as acheté, et parfois grâce au dividende, une part des bénéfices versée aux actionnaires. Tu peux aussi perdre.", "Exemple : tu achètes 10 actions de la Banque du Plateau à 2 500 F. Si elles montent à 2 750 F, ta plus-value est de 10 × 250 = 2 500 F (avant frais et impôt)."],
    quiz: [
      { q: "Que possède un actionnaire ?", r: ["Une dette de l’entreprise", "Une petite part de l’entreprise", "Un salaire garanti"], bon: 1 },
      { q: "Tu achètes à 2 500 F et tu revends à 2 750 F. Ta plus-value par action est de :", r: ["250 F", "2 750 F", "25 F"], bon: 0 },
      { q: "Un dividende, c’est :", r: ["Une amende", "Une part des bénéfices versée aux actionnaires", "Un frais de courtage"], bon: 1 },
    ],
  },
  {
    id: "obligation", emoji: "🏛️", titre: "L’obligation", duree: "2 min",
    texte: ["Une obligation est un prêt : tu prêtes de l’argent à l’État (ou à une entreprise) et on te verse des intérêts, appelés coupons. Son cours bouge peu.", "En échange de cette sécurité, elle rapporte moins qu’une action en moyenne. Elle perd de la valeur si l’inflation grimpe ou si les taux montent.", "Dans le jeu, les Obligations d’État de Soléra bougent doucement et versent un petit coupon régulier."],
    quiz: [
      { q: "Acheter une obligation, c’est :", r: ["Prêter de l’argent", "Devenir propriétaire", "Parier sur la hausse d’une monnaie"], bon: 0 },
      { q: "Par rapport à une action, une obligation est en général :", r: ["Plus risquée et plus rentable", "Moins risquée et moins rentable", "Exactement pareille"], bon: 1 },
      { q: "Un coupon, c’est :", r: ["L’intérêt versé au prêteur", "Un bon de réduction", "Le prix d’achat"], bon: 0 },
    ],
  },
  {
    id: "diversification", emoji: "🧺", titre: "La diversification", duree: "2 min",
    texte: ["🥚 Ne mets pas tous tes œufs dans le même panier ! Si tu achètes une seule société et qu’elle s’effondre, tu perds tout. Si tu en achètes cinq, une mauvaise nouvelle ne te coûte qu’une partie.", "Un fonds, comme le Fonds Soléra 5, achète plusieurs sociétés d’un coup : son cours bouge moins que chacune d’elles.", "Diversifier ne supprime pas le risque (en cas de krach tout baisse) mais l’adoucit."],
    quiz: [
      { q: "Pourquoi diversifier ?", r: ["Pour gagner plus à coup sûr", "Pour qu’une seule mauvaise nouvelle ne ruine pas tout", "Pour payer moins de frais"], bon: 1 },
      { q: "Un fonds qui contient cinq sociétés bouge, par rapport à chacune d’elles :", r: ["Plus fort", "Pareil", "Moins fort"], bon: 2 },
      { q: "En cas de krach général, la diversification :", r: ["Protège complètement", "Atténue seulement la chute", "Aggrave la perte"], bon: 1 },
    ],
  },
  {
    id: "risque", emoji: "🎲", titre: "Le risque", duree: "2 min",
    texte: ["Plus un actif peut rapporter, plus il peut aussi faire perdre : c’est le risque. La crypto et les jeunes pousses bougent énormément ; l’or et les obligations bougent peu.", "Ne risque jamais l’argent dont tu as besoin pour vivre. Les nouvelles peuvent être fausses : une rumeur n’est pas une certitude.", "Les frais comptent : 0,5 % à l’achat et à la vente, c’est 1 % rien que pour entrer et sortir. Trader sans cesse use ton capital."],
    quiz: [
      { q: "Un actif qui peut beaucoup rapporter est en général :", r: ["Sans risque", "Plus risqué", "Garanti par l’État"], bon: 1 },
      { q: "Une rumeur de marché :", r: ["Est toujours vraie", "Peut être fausse", "Est toujours fausse"], bon: 1 },
      { q: "Acheter puis revendre tout de suite coûte :", r: ["Rien", "Les frais des deux ordres", "Seulement un impôt"], bon: 1 },
    ],
  },
  {
    id: "interet", emoji: "❄️", titre: "L’intérêt composé", duree: "2 min",
    texte: ["⛄ Quand tes gains rapportent à leur tour, ton argent grossit comme une boule de neige qui dévale la colline : c’est l’intérêt composé. 100 000 F à 5 % par an deviennent 105 000 F, puis 110 250 F (et non 110 000 F).", "Le temps est ton meilleur allié : plus tu laisses courir, plus l’effet est grand. L’inverse est vrai pour une dette : les intérêts s’ajoutent au capital et grossissent aussi.", "Règle des 72 : divise 72 par le taux pour connaître le temps de doublement. À 6 %, 72 ÷ 6 = 12 ans."],
    quiz: [
      { q: "100 000 F à 10 % pendant 2 ans en intérêt composé donnent :", r: ["120 000 F", "121 000 F", "110 000 F"], bon: 1 },
      { q: "Avec la règle des 72, à 8 % l’argent double en environ :", r: ["9 ans", "8 ans", "72 ans"], bon: 0 },
      { q: "L’intérêt composé joue aussi :", r: ["Sur les dettes", "Jamais sur les dettes", "Seulement sur l’or"], bon: 0 },
    ],
  },
  {
    id: "faillite", emoji: "🏚️", titre: "La faillite", duree: "2 min",
    texte: ["💥 Aïe : une entreprise fait faillite quand elle ne peut plus payer ses dettes. Ses biens sont saisis et vendus au profit de ceux à qui elle doit de l’argent. Les actionnaires passent après : ils perdent souvent tout.", "Dans le jeu, les jeunes pousses peuvent faire faillite : le cours tombe à zéro. Une dépêche d’avertissement paraît avant. Les actions d’une société en faillite ne valent plus rien.", "Pour ta propre entreprise c’est pareil : si la caisse passe sous zéro, c’est une dette, puis la faillite. Garde de la trésorerie."],
    quiz: [
      { q: "À la faillite d’une société, les actionnaires :", r: ["Sont payés en premier", "Perdent souvent toute leur mise", "Gagnent un bonus"], bon: 1 },
      { q: "Que vaut une action d’une société en faillite ?", r: ["Son prix d’achat", "Presque rien ou zéro", "Le double"], bon: 1 },
      { q: "Pour éviter la faillite de ton entreprise :", r: ["Garder de la trésorerie", "Ne jamais regarder la caisse", "Tout encaisser chaque heure"], bon: 0 },
    ],
  },
  {
    id: "dette", emoji: "⛓️", titre: "La dette", duree: "2 min",
    texte: ["Emprunter, c’est recevoir de l’argent maintenant et le rendre plus tard avec des intérêts. Utile pour investir, dangereux si les gains ne couvrent pas le coût du prêt.", "À la banque du jeu, le prêt coûte 3 % par jour : bien plus que ce que rapporte la bourse en moyenne. Emprunter pour spéculer est donc une très mauvaise idée.", "Une dette non remboursée à l’échéance entraîne la saisie : l’argent d’abord, puis les véhicules."],
    quiz: [
      { q: "Emprunter à 3 % par jour pour placer à 1 % par jour, c’est :", r: ["Rentable", "Perdant", "Sans importance"], bon: 1 },
      { q: "Si tu ne rembourses pas à l’échéance :", r: ["Rien ne se passe", "La banque saisit tes biens", "La dette disparaît"], bon: 1 },
      { q: "Les intérêts d’une dette non payée :", r: ["S’ajoutent et grossissent la dette", "Sont effacés", "Sont payés par l’État"], bon: 0 },
    ],
  },
];
export const lecon = (id) => LECONS.find((l) => l.id === id) || null;
