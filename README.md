# My Cantonese Materials

Application d'apprentissage du cantonais de Lam, déployée sur
**Cloudflare Workers + D1** via GitHub Actions :
<https://my-cantonese-materials.edu-lang.workers.dev>

Interface en anglais par défaut, traduite en français et en chinois
traditionnel (contenu inclus). Thèmes nommés par couleur :
Rose · Clair/Sombre et Bleu acier · Clair/Sombre.

## Fonctionnalités

- **Leçons** : 41 leçons intégrées (dialogues, audio, jyutping,
  traduction), vocabulaire avec niveau CECR A1–C2, recherche et filtres.
- **Grammaire et Culture** : points de grammaire cherchables/triables,
  notes culturelles Hong Kong / Guangdong illustrées.
- **Jeux** : répétition espacée, XP, badges, duels asynchrones, amis.
- **Musique** : playlist Cantopop, paroles annotées (caractères,
  jyutping, traduction, vocabulaire), couches masquables, copie.
- **Outils hors ligne** : transcription jyutping et traduction sans
  réseau (dictionnaire intégré ; modèle NMT optionnel, voir plus bas).
- **Comptes** : progression individuelle sauvegardée côté serveur,
  messages de contact vers l'administratrice, administration complète
  du contenu (livres, leçons, vocabulaire, paroles, modules).

## Stack

React 19 + TypeScript + Vite (client), Worker Cloudflare (API),
D1/SQLite via Drizzle ORM (données), Zod (validation).
`to-jyutping` et `cc-cedict` pour les outils hors ligne,
`onnxruntime-web` pour le modèle NMT local.

```
client/src/        interface, données du cours, modules hors ligne, tests
server/src/        actions serveur typées et schéma de base de données
cloudflare/        Worker, migrations D1, assets publics, shim runtime
.github/workflows/ déploiement automatique GitHub → Cloudflare
wrangler.toml      configuration Worker + D1
```

## Déploiement (GitHub Actions → Cloudflare)

Chaque push sur `main` (ou lancement manuel du workflow
« Deploy to Cloudflare ») build le client, applique les migrations
D1 et déploie le Worker. Configuration unique, deux secrets GitHub
(Settings → Secrets and variables → Actions) :

- `CLOUDFLARE_API_TOKEN` — token Cloudflare « Edit Cloudflare
  Workers » **plus** la permission Account → D1 → Edit ;
- `CLOUDFLARE_ACCOUNT_ID` — Account ID (Cloudflare → Workers & Pages).

Base D1 `my-cantonese-materials`, binding **`DB`** dans
`wrangler.toml` ; le workflow crée/réutilise la base et remplit son
`database_id` dans le runner (rien à committer). Migrations dans
`cloudflare/migrations/`, appliquées en remote dans l'ordre
(`wrangler d1 migrations apply DB --remote`) ; le Worker vérifie
aussi le schéma au démarrage (tables/colonnes manquantes créées sans
perte de données). Alternative manuelle : `npm install && npm run
setup` (Node ≥ 20), puis `npm run deploy`.

**Un déploiement ne doit jamais effacer de données** (paroles
restaurées, comptes, progressions). Trois garde-fous : les
migrations et la réparation de schéma ne contiennent que des
`CREATE TABLE IF NOT EXISTS` / `ADD COLUMN` (aucun `DROP`/`DELETE`,
vérifié par test) ; le workflow refuse de créer une nouvelle base
si la base existante n'est pas identifiable sans ambiguïté ; il
compte les lignes (paroles avec texte, comptes, progressions,
leçons catalogue) avant les migrations et **échoue** si un
compteur a baissé après le déploiement
(`cloudflare/scripts/d1-counts.mjs`). Si les paroles semblent
disparaître après un push : vérifier d'abord dans Admin → Paroles
et recharger la page — les données D1 survivent au déploiement ;
au besoin, restaurer la section paroles depuis le fichier de
sauvegarde (Admin → Sauvegarde, mode **Fusionner**), puis redéployer
pour constater qu'elles restent.

## Développement local

```bash
npm install
npm run db:migrate:local   # D1 locale
npm run dev                # build + wrangler dev (client + API + D1)
npm run typecheck
```

Secrets locaux éventuels dans `.dev.vars` (voir `.dev.vars.example`,
jamais commité).

## Comptes et rôles

- Inscription avec anti-bot (jamais à la connexion) ; invité =
  progression sur l'appareil, compte connecté = progression serveur.
- Rôles : **super-admin** (désigne admin/super-admin, supprime les
  comptes), **admin** (contenu et utilisateurs, sans suppression ni
  promotion), apprenant. Le panneau Admin n'est visible que des
  comptes admin.
- Première connexion `admin` : code de première configuration requis
  tant que le mot de passe par défaut est actif, changement forcé
  ensuite. Aucun code n'est écrit dans ce dépôt.

## E-mail et codes à usage unique

Mot de passe oublié : le code à usage unique est **envoyé
automatiquement** dès la demande si un fournisseur est configuré
(Admin → Utilisateurs : **Brevo** ou **Resend**, expéditeur/domaine
authentifié SPF/DKIM, clé API stockée chiffrée). L'émission manuelle
par un admin ne sert qu'en cas d'échec d'envoi ; la trace des envois
est visible dans l'Admin.

## Logs d'erreurs

Admin → **Logs d'erreurs** (admin et super-admin) : échecs récents
serveur/Worker, client, connexion, e-mail, NMT et playlist, avec
recherche, filtres source/niveau/période, détail dépliable et
copiable, chargement progressif et vidage avec confirmation.
Capture réelle et bornée : déduplication des erreurs identiques,
500 événements / 30 jours maximum, purge automatique. Masquage
systématique à l'écriture : jamais de mot de passe, code à usage
unique, clé API, token, e-mail complet d'utilisateur ni donnée
personnelle dans les logs.

## Sauvegarde

Admin → Sauvegarde : export **sélectif par sections** (leçons,
vocabulaire, playlist, paroles, réglages/notes, comptes avec
progression) et restauration sélective, sans écraser le reste.
La section paroles contient chaque chanson en entier : paroles
originales, transcription jyutping, traductions EN/FR/中文, notes
du professeur (avec région Canton/Hong Kong), vocabulaire associé,
métadonnées (videoId, titre, artiste) et modifications manuelles
de l'admin ; la restauration (fusion ou remplacement) les
réimporte sans perte. C'est aussi le moyen de migrer les données
entre environnements.

## Options

- **IA** (traductions raffinées, parsing admin) : secret
  `AI_API_KEY` (API compatible OpenAI) ou Workers AI ; sans IA, les
  outils hors ligne et traductions intégrées prennent le relais.
- **Voix générées** Azure / AWS Polly : configurées dans l'admin,
  audio mis en cache (D1 par défaut, R2 en option) ; sinon voix de
  l'appareil.
- **NMT local** HY-MT1.5-1.8B (ONNX) : non inclus, téléchargé à la
  demande depuis l'admin (~1,4 Go, désactivé par défaut) ; seul le
  runtime WASM est versionné. Le téléchargement passe par le Worker
  (`/api/nmt-model/…`, même origine, reprise par Range) plutôt que
  directement depuis le navigateur vers Hugging Face, et le cache
  est propre à chaque adresse web : après un changement d'adresse,
  re-télécharger le modèle sur la nouvelle adresse.

## Logo et assets

Logo 粵 sur livre ouvert : `client/src/assets/logo.svg` (pastel) et
`logo-sober.svg` (bleu acier, thèmes Bleu acier) ; favicon et icônes
d'installation dans `cloudflare/public/`. Illustrations et audios des
leçons dans `client/src/assets/`.

## Données et droits

Jamais dans le dépôt : base de production (comptes, progression,
messages, paroles saisies), secrets, clés d'API, `.dev.vars`
(voir `.gitignore`). Le contenu pédagogique (leçons, vocabulaire,
illustrations, audios) est celui de « My Cantonese Materials / by
Lam » ; les paroles saisies vivent dans la base, pas ici.
Dépôt privé recommandé.
