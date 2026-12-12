// Base D1 du club : tables creees a la premiere requete (rien a lancer a la main).
import { semerDefis } from "./defis.js";
import { ANCIENS_NIVEAUX, BUREAU_DEPART } from "./regles.js";
import { SCHEMA_VILLA } from "./villa.js";
import { SCHEMA_ACHATS } from "./paiement-jeu.js";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS membres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    nom TEXT, prenom TEXT, matricule TEXT, classe TEXT, niveau TEXT,
    sections TEXT NOT NULL DEFAULT '[]',
    role TEXT NOT NULL DEFAULT 'membre',
    cree_le TEXT NOT NULL, maj_le TEXT NOT NULL, derniere_connexion TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    membre_id INTEGER NOT NULL,
    cree_le TEXT NOT NULL,
    expire_le TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_membre ON sessions (membre_id)`,
  `CREATE TABLE IF NOT EXISTS propositions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recu_le TEXT NOT NULL,
    nom TEXT NOT NULL, contact TEXT NOT NULL, filiere TEXT,
    titre TEXT NOT NULL, section TEXT, besoin TEXT, description TEXT NOT NULL,
    empreinte TEXT,
    statut TEXT NOT NULL DEFAULT 'nouvelle',
    membre_id INTEGER
  )`,
  // Photo de profil : petite image (<= 300 Ko) deja reduite par le navigateur. D1 accepte 2 Mo par ligne.
  `CREATE TABLE IF NOT EXISTS photos (
    membre_id INTEGER PRIMARY KEY,
    type TEXT NOT NULL,
    octets BLOB NOT NULL,
    maj_le TEXT NOT NULL
  )`,
  // Candidature a une section : reponses au test, niveau estime, decision du bureau.
  `CREATE TABLE IF NOT EXISTS candidatures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    membre_id INTEGER NOT NULL,
    section TEXT NOT NULL,
    cree_le TEXT NOT NULL,
    motivation TEXT, experience TEXT, outils TEXT,
    reponses TEXT NOT NULL,
    points INTEGER NOT NULL, points_max INTEGER NOT NULL,
    niveau_estime TEXT NOT NULL,
    niveau_retenu TEXT,
    statut TEXT NOT NULL DEFAULT 'en attente',
    traite_par INTEGER, traite_le TEXT,
    UNIQUE (membre_id, section)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_candidatures_section ON candidatures (section, statut)`,
  // Bureau de chaque section, par adresse : un president peut etre nomme avant sa premiere connexion.
  `CREATE TABLE IF NOT EXISTS equipes (
    section TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL,
    fonction TEXT,
    ajoute_le TEXT NOT NULL,
    ajoute_par TEXT,
    PRIMARY KEY (section, email)
  )`,
  `CREATE TABLE IF NOT EXISTS programme (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    section TEXT NOT NULL,
    date TEXT, titre TEXT NOT NULL, type TEXT, lieu TEXT, description TEXT,
    cree_par INTEGER, cree_le TEXT NOT NULL, maj_le TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_programme_section ON programme (section, date)`,
  // Annonces du bureau d'une section, et leur envoi par e-mail (une ligne par destinataire).
  `CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    section TEXT NOT NULL,
    auteur_id INTEGER NOT NULL,
    sujet TEXT NOT NULL, corps TEXT NOT NULL,
    cree_le TEXT NOT NULL,
    destinataires INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_section ON messages (section, id)`,
  `CREATE TABLE IF NOT EXISTS envois (
    message_id INTEGER NOT NULL,
    email TEXT NOT NULL,
    statut TEXT NOT NULL DEFAULT 'en attente',
    essais INTEGER NOT NULL DEFAULT 0,
    erreur TEXT, envoye_le TEXT,
    PRIMARY KEY (message_id, email)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_envois_statut ON envois (statut, envoye_le)`,
  // Preoccupations et demandes adressees au bureau d'une section.
  `CREATE TABLE IF NOT EXISTS requetes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    section TEXT NOT NULL,
    membre_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    titre TEXT NOT NULL, message TEXT NOT NULL,
    statut TEXT NOT NULL DEFAULT 'nouvelle',
    reponse TEXT, repondu_par INTEGER, repondu_le TEXT,
    cree_le TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_requetes_section ON requetes (section, id)`,
  // Premiere connexion Google en attente du code du club (15 minutes, 5 essais) : seule l'empreinte du jeton est gardee.
  `CREATE TABLE IF NOT EXISTS inscriptions (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    prenom TEXT, nom TEXT,
    essais INTEGER NOT NULL DEFAULT 0,
    cree_le TEXT NOT NULL,
    expire_le TEXT NOT NULL
  )`,
  // Connexion par e-mail : un code a 6 chiffres envoye a l'adresse, valable quelques minutes.
  `CREATE TABLE IF NOT EXISTS codes (
    email TEXT PRIMARY KEY,
    empreinte TEXT NOT NULL,
    essais INTEGER NOT NULL DEFAULT 0,
    cree_le TEXT NOT NULL,
    expire_le TEXT NOT NULL
  )`,
  // Tests et exercices des sections : des Google Forms crees par le bureau de la section.
  `CREATE TABLE IF NOT EXISTS tests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    section TEXT NOT NULL,
    genre TEXT NOT NULL,
    titre TEXT NOT NULL,
    url TEXT NOT NULL,
    consigne TEXT,
    date_limite TEXT,
    cree_par INTEGER, cree_le TEXT NOT NULL, maj_le TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tests_section ON tests (section, genre)`,
  // Compteurs anti-abus par jour (photos, demandes, annonces).
  // Bureau du club montre sur la page d'accueil. « email » relie la carte au compte du membre :
  // son nom, ses liens et sa photo viennent alors de son profil, qu'il tient lui-meme a jour.
  `CREATE TABLE IF NOT EXISTS bureau (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    fonction TEXT NOT NULL,
    email TEXT,
    liens TEXT,
    ordre INTEGER NOT NULL DEFAULT 0,
    maj_le TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_bureau_email ON bureau (email) WHERE email IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS limites (
    cle TEXT NOT NULL,
    jour TEXT NOT NULL,
    n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (cle, jour)
  )`,
];

// Colonnes ajoutees apres la premiere version : ajoutees une fois, sans toucher aux donnees.
const COLONNES = {
  propositions: [["membre_id", "INTEGER"]],
  membres: [["bio", "TEXT"], ["competences", "TEXT"], ["liens", "TEXT"], ["couleur", "TEXT"], ["photo_v", "TEXT"],
    // Photo visible sur la page d’accueil (bureau du club) : jamais activee a la place de l’interesse.
    ["photo_publique", "INTEGER NOT NULL DEFAULT 0"],
    // Avatar de la villa (JSON de choix connus, voir lib/villa.js).
    ["avatar", "TEXT"],
    // « etudiant » (club, avec le code du club) ou « joueur » (inscrit seulement pour jouer, sans code : voir /api/auth/joueur)
    ["type", "TEXT NOT NULL DEFAULT 'etudiant'"],
    // la cle du pseudo (sans accents, majuscules ni symboles) : deux pseudos de meme cle sont le meme pseudo (voir lib/regles.js, pseudoCle)
    ["pseudo_cle", "TEXT"]],
  // test_fait : l'etudiant declare avoir repondu au Google Form de niveau de la section.
  // bienvenue_* : e-mail « votre demande est acceptée » (date d'envoi, essais, derniere erreur, verrou d'envoi).
  candidatures: [["test_fait", "INTEGER NOT NULL DEFAULT 0"], ["bienvenue_le", "TEXT"], ["bienvenue_essais", "INTEGER NOT NULL DEFAULT 0"],
    ["bienvenue_erreur", "TEXT"], ["bienvenue_verrou", "TEXT"]],
};

let prete = false;

export async function preparer(db) {
  if (prete) return;
  await db.batch([...SCHEMA, ...SCHEMA_VILLA, ...SCHEMA_ACHATS].map((s) => db.prepare(s)));
  for (const [table, colonnes] of Object.entries(COLONNES)) {
    const existantes = (await db.prepare(`PRAGMA table_info(${table})`).all()).results.map((c) => c.name);
    for (const [nom, type] of colonnes) {
      if (!existantes.includes(nom)) await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${nom} ${type}`).run();
    }
  }
  // Premier demarrage : le bureau ecrit sur la page d'accueil entre en base, sans adresse
  // (sauf celle du president). Le bureau du club complete ensuite chaque adresse dans /admin/.
  const nb = await db.prepare("SELECT COUNT(*) AS n FROM bureau").first();
  if (!Number(nb && nb.n)) {
    const t = maintenant();
    await db.batch(BUREAU_DEPART.map((b, i) => db.prepare(
      "INSERT INTO bureau (nom, fonction, email, liens, ordre, maj_le) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(b.nom, b.fonction, b.email || null, b.liens ? JSON.stringify(b.liens) : null, i + 1, t)));
  }
  // Premiers defis des ateliers de la villa (une seule fois, sur une table vide).
  await semerDefis(db, maintenant());
  // Niveaux ecrits en toutes lettres avant le 17/09/2026 -> codes L1..ING2.
  await db.batch(Object.entries(ANCIENS_NIVEAUX).map(([ancien, code]) => db.prepare("UPDATE membres SET niveau = ? WHERE niveau = ?").bind(code, ancien)));
  prete = true;
}

export const maintenant = () => new Date().toISOString();
export const aujourdhui = () => maintenant().slice(0, 10);

// Compte une action du jour et dit si la limite est depassee (le compteur n'augmente pas au-dela).
export async function compter(db, cle, max) {
  const jour = aujourdhui();
  const r = await db.prepare(
    `INSERT INTO limites (cle, jour, n) VALUES (?, ?, 1)
     ON CONFLICT(cle, jour) DO UPDATE SET n = n + 1 WHERE n < ?
     RETURNING n`,
  ).bind(cle, jour, max).first();
  return Boolean(r);
}
