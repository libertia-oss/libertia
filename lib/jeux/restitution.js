// Restitution d'argent a un joueur (action d'administration) : la LOGIQUE, sans aucune entree-sortie, pour qu'on puisse la
// verifier au banc (outils/essai_restitution.mjs) comme dans le Worker. Le site (functions/api/admin/restitution.js) lit les
// copies de la vie du joueur dans les villes, appelle analyser(), puis (en reel seulement) demande a l'UNIQUE vie vivante de
// se crediter (villa-serveur/ville-restitution.js).
//
// Principe : on ne DEVINE jamais le montant. PYO confirme la fortune que le joueur avait AVANT la perte ; le credit est la
// difference avec ce que la vie vivante contient maintenant (on remonte jusqu'au montant confirme, jamais au-dessus).
// Les copies « parties » (marquees v.parti quand la vie a quitte une ville) gardent l'argent qu'elles contenaient a leur depart :
// c'est la seule trace automatique de l'ancienne fortune ; elle sert de preuve, pas de montant.

import { cleDePrototype } from "./surs.js";

export const PLAFOND_DEFAUT = 500_000_000;         // credit maximum par defaut (le cas d'Elisa : ~415 M F)
export const PLAFOND_ABSOLU = 2_000_000_000;       // meme avec --plafond, jamais au-dessus
export const TOLERANCE_PREUVE = 0.01;              // 1 % d'ecart toleres entre le montant confirme et la meilleure trace
export const MARQUE = "restitution:membre";        // cle dans « recomp » de la vie : ce membre a deja ete retabli (une seule fois, quel que soit l'identifiant)
export const cleOperation = (op) => `restitution:op:${op}`;

// un identifiant d'operation lisible et sans surprise (a choisir par PYO : « restitution-elisa-2026-11-03 ») : au moins deux mots
// separes par des tirets (donc jamais « constructor » ou un autre nom du prototype, qui deviendrait une cle dans la vie)
export const operationValide = (op) => typeof op === "string" && op.length >= 8 && op.length <= 60 && /^[a-z0-9]+(-[a-z0-9]+)+$/.test(op) && !cleDePrototype(op);

const entierPositif = (n) => typeof n === "number" && Number.isInteger(n) && n > 0;

// copies : { "<salle>/<ville>": null | "silence" | { argent, parti, importe, xp, marque, operations } }
//   null = cette ville n'a jamais vu le joueur ; "silence" = elle n'a pas repondu (on ne peut alors rien affirmer).
// Rend { ok, motifs[], avertissements[], vivantes[], vivante, argentActuel, preuve, montantConfirme, plafond, credit, apres, deja }
export function analyser({ operation, montantConfirme, plafond, accepteEcart = false, copies, journal = null, membre = null }) {
  const motifs = [];
  const avertissements = [];
  const rapport = { membre, operation, vivantes: [], vivante: null, argentActuel: null, preuve: null, montantConfirme: null, plafond: null, credit: null, apres: null, deja: false };

  if (!operationValide(operation)) motifs.push("Identifiant d'opération invalide (8 à 60 caractères : minuscules, chiffres, tirets).");

  const limite = plafond === undefined || plafond === null ? PLAFOND_DEFAUT : plafond;
  if (!entierPositif(limite) || limite > PLAFOND_ABSOLU) motifs.push(`Plafond invalide (entier entre 1 et ${PLAFOND_ABSOLU.toLocaleString("fr-FR")} F).`);
  else rapport.plafond = limite;

  // un journal « appliquee » avec le MEME identifiant : l'operation est deja faite, on ne refait rien (reponse idempotente)
  if (journal?.etat === "appliquee") {
    rapport.deja = true;
    rapport.credit = journal.credit ?? null;
    motifs.push(`Opération déjà appliquée (${journal.credit?.toLocaleString("fr-FR") ?? "?"} F rendus) : rien n'est rejoué.`);
  }

  // le montant confirme par PYO : obligatoire, entier, positif, sous le plafond
  if (!entierPositif(montantConfirme)) motifs.push("Montant confirmé manquant ou invalide : PYO doit saisir la fortune exacte d'avant la perte (entier, en francs).");
  else {
    rapport.montantConfirme = montantConfirme;
    if (rapport.plafond && montantConfirme > rapport.plafond) motifs.push(`Le montant confirmé (${montantConfirme.toLocaleString("fr-FR")} F) dépasse le plafond (${rapport.plafond.toLocaleString("fr-FR")} F).`);
  }

  // les copies : toutes doivent avoir repondu, une seule doit etre vivante
  const cles = Object.keys(copies || {});
  if (!cles.length) motifs.push("Aucune copie lue : rien ne permet de vérifier la vie du joueur.");
  const muettes = cles.filter((k) => copies[k] === "silence");
  if (muettes.length) motifs.push(`Ville(s) injoignable(s) : ${muettes.join(", ")}. Impossible d'affirmer qu'il n'y a qu'une vie vivante.`);
  const presentes = cles.filter((k) => copies[k] && copies[k] !== "silence");
  // vivante = celle qui fait foi pour le serveur (villa-serveur/vie.js, assurerVie) : non « partie », et importee ou a Soléra (« afrique »).
  // Une ancienne vie SEPAREE d'une autre ville (d'avant la continuite : ni importee ni partie) n'est plus jamais lue par le jeu : on l'ignore.
  const vivantes = presentes.filter((k) => !copies[k].parti && (copies[k].importe || k.endsWith("/afrique")));
  const parties = presentes.filter((k) => copies[k].parti);
  rapport.vivantes = vivantes;
  if (vivantes.length === 0 && !muettes.length && cles.length) motifs.push("Aucune vie vivante : toutes les copies sont marquées « parties ». Il faut d'abord ré-ouvrir une vie (cas à traiter à la main, rien n'est créé ici).");
  if (vivantes.length > 1) motifs.push(`Plusieurs vies vivantes (${vivantes.join(", ")}) : risque de doublon, on ne crédite rien tant que ce n'est pas réglé.`);

  if (vivantes.length === 1) {
    rapport.vivante = vivantes[0];
    const v = copies[vivantes[0]];
    if (!Number.isFinite(v.argent)) motifs.push("L'argent de la vie vivante n'est pas un nombre : vie abîmée, à réparer avant toute restitution.");
    else rapport.argentActuel = Math.floor(v.argent);
    if (v.marque) motifs.push("Ce joueur a déjà reçu une restitution (une seule par joueur) : refus.");
  }
  // une marque sur une copie quelconque (meme partie) : la restitution a deja eu lieu quelque part
  for (const k of presentes) if (copies[k].marque && k !== rapport.vivante) avertissements.push(`La copie ${k} porte déjà une marque de restitution.`);

  // la meilleure trace de l'ancienne fortune : l'argent le plus haut garde par une copie « partie »
  for (const k of parties) {
    const a = copies[k].argent;
    if (Number.isFinite(a) && (!rapport.preuve || a > rapport.preuve.argent)) rapport.preuve = { copie: k, argent: Math.floor(a) };
  }
  if (rapport.montantConfirme !== null) {
    if (!rapport.preuve) avertissements.push("Aucune copie « partie » ne garde de trace de l'ancienne fortune : le montant repose uniquement sur la preuve de PYO (classement, capture...).");
    else if (rapport.montantConfirme > rapport.preuve.argent * (1 + TOLERANCE_PREUVE)) {
      const t = `Le montant confirmé (${rapport.montantConfirme.toLocaleString("fr-FR")} F) dépasse la meilleure trace des copies (${rapport.preuve.argent.toLocaleString("fr-FR")} F, ${rapport.preuve.copie}).`;
      if (accepteEcart) avertissements.push(t + " Écart accepté explicitement."); else motifs.push(t + " Refus (ajouter l'option d'écart accepté seulement si la preuve de PYO est solide).");
    } else if (rapport.montantConfirme < rapport.preuve.argent * (1 - TOLERANCE_PREUVE)) {
      avertissements.push(`Les copies gardent une trace plus haute (${rapport.preuve.argent.toLocaleString("fr-FR")} F) que le montant confirmé : le joueur est peut-être rétabli en dessous de ce qu'il avait.`);
    }
  }

  // le credit : on remonte jusqu'au montant confirme, pas plus
  if (rapport.montantConfirme !== null && rapport.argentActuel !== null) {
    const credit = rapport.montantConfirme - rapport.argentActuel;
    if (credit <= 0) motifs.push("Le joueur a déjà au moins le montant confirmé : rien à rendre.");
    else if (rapport.plafond && credit > rapport.plafond) motifs.push(`Le crédit (${credit.toLocaleString("fr-FR")} F) dépasse le plafond (${rapport.plafond.toLocaleString("fr-FR")} F).`);
    else { rapport.credit = credit; rapport.apres = rapport.argentActuel + credit; }
  }

  rapport.motifs = motifs;
  rapport.avertissements = avertissements;
  rapport.ok = motifs.length === 0 && rapport.credit !== null;
  return rapport;
}
