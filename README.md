# My Cantonese Materials

Application d'apprentissage du cantonais de Lam — leçons, vocabulaire,
jeux, musique (paroles Cantopop annotées), outils hors ligne
(jyutping, traduction), comptes apprenants et administration.

Interface en anglais par défaut, traduite en français et en chinois
traditionnel (contenu inclus). Thème pastel doux et thème sobre
clair/nuit.

## Contenu du dépôt

| Dossier / fichier | Rôle |
|---|---|
| `client/src/` | Interface React + logique applicative (`legacy.ts`), données du cours (41 leçons, vocabulaire, playlist), modules hors ligne (jyutping, dictionnaire, NMT), tests |
| `client/src/assets/` | Illustrations (leçons, vocabulaire, avatars), audios des leçons, runtime WASM du modèle NMT |
| `client/index.html` | Page hôte |
| `server/src/` | Actions serveur typées (`actions.ts`) et schéma de base de données (`schema.ts`) |
| `drizzle/` | Migrations SQL de la base (SQLite) |
| `eval/` | Harnais d'évaluation de la traduction hors ligne des paroles |
| `space.json` | Métadonnées de l'espace Muse |
| `DATA-PLAN.md` | Historique de conception et provenance des données |

## Ce qui n'est pas dans le dépôt

Volontairement exclus (voir `.gitignore`) :

- `app.db` et ses journaux : base de données de production — comptes,
  progression, messages de contact, paroles saisies. **Ne jamais la
  committer.**
- `node_modules/`, `dist/`, `.space-build*/`, `audits/`, `.harness/` :
  artefacts de build et d'audit, régénérés.
- Aucun secret, clé d'API ni mot de passe n'est présent dans le code
  source : les identifiants éventuels vivent dans la base / la
  configuration du runtime, pas dans le dépôt.

## Dépendances et build

Gestionnaire de paquets : **Bun** (`bun install`, puis les scripts de
`package.json` : `build`, `typecheck`).

⚠️ Cette application est un **espace Muse** : elle dépend de
`@hatch/space-sdk` (runtime Muse : actions typées, base de données,
blobs, bundling client via `client/build.mjs`). Ce SDK n'est pas publié
sur npm public ; hors de Muse, `bun install` échouera sur cette seule
dépendance tant qu'elle n'est pas remplacée par un tarball local du SDK
ou par un adaptateur. Toutes les autres dépendances sont des versions
exactes du registre npm (React 19, TanStack Query, Drizzle ORM, Zod,
Tailwind CSS 4, `to-jyutping`, `cc-cedict`, `onnxruntime-web`,
`@huggingface/tokenizers`…).

Le modèle de traduction NMT HY-MT1.5-1.8B (ONNX) n'est pas inclus :
il se télécharge à la demande depuis l'admin (~1,4 Go, désactivé par
défaut). Seul le runtime WASM d'ONNX Runtime Web est versionné dans
`client/src/assets/nmt/`.

## Données et droits

Le contenu pédagogique (leçons, vocabulaire, illustrations, audios)
est celui de « My Cantonese Materials / by Lam ». Les paroles de
chansons saisies par l'administratrice vivent dans la base de données,
pas dans ce dépôt. Dépôt privé recommandé.
