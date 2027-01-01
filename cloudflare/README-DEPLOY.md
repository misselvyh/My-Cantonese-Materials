# My Cantonese Materials — déploiement Cloudflare Workers + D1

Version **prête à déployer** de l'app, sans le SDK privé Muse
(`@hatch/space-sdk`, non publié sur npm). Le code applicatif
(`client/src/`, `server/src/`) est **strictement identique** à la
version Muse : seul le runtime est remplacé par un adaptateur local
dans `cloudflare/`.

## Déploiement en une commande

Prérequis : Node.js ≥ 20 et un compte Cloudflare (gratuit suffit).

```bash
npm install
npm run setup
```

`npm run setup` fait tout, dans l'ordre :

1. vérifie la connexion Wrangler (ouvre le login Cloudflare si besoin) ;
2. crée la base **D1** `my-cantonese-materials` (ou réutilise
   l'existante) et écrit son `database_id` dans `wrangler.toml` ;
3. applique les migrations D1 (`cloudflare/migrations/`) en remote ;
4. build le client (`vite build` → `dist/`) ;
5. déploie le Worker et affiche l'URL `*.workers.dev`.

Relancer `npm run setup` est sans danger (base et migrations
idempotentes, nouveau déploiement). Pour les déploiements suivants :
`npm run deploy` (build + `wrangler deploy`).

### Première connexion admin

Onglet **Profile** → username `admin`, mot de passe par défaut
`admin`, **plus le code de première configuration** qui t'a été émis
dans Muse (requis tant que le mot de passe par défaut est actif ;
seul son hash est dans le code source, le code lui-même n'est écrit
nulle part dans ce dépôt — si tu l'as perdu, redemande-le dans
Muse). Le compte `admin` est créé automatiquement au premier
chargement de l'app, y compris sur une base D1 neuve : rien à
préparer à la main. Le changement de mot de passe est forcé à la
première connexion ; ensuite l'interface Admin s'ouvre. Le même
code + mot de passe `admin` sert aussi de récupération si le mot de
passe admin est oublié (retour au défaut + changement forcé).

### Base D1 existante : réparation automatique

Si la base D1 a été créée par une version antérieure (avant les
comptes utilisateurs), la connexion admin échouait sur la table
`admin_account` absente : Wrangler ne rejoue jamais une migration
déjà enregistrée, même modifiée. C'est corrigé à deux niveaux,
sans aucune action manuelle et sans perte de données :

1. la migration `cloudflare/migrations/0002_repair_accounts_schema.sql`
   (schéma complet en `CREATE TABLE IF NOT EXISTS`), appliquée par
   le workflow GitHub Actions au prochain push, après
   `0001_init.sql` ;
2. une vérification au démarrage du Worker
   (`cloudflare/worker/schema.ts`) qui crée les tables manquantes
   et ajoute les colonnes manquantes sur la base existante, avant
   la première requête.

### Configuration D1 exacte (rien à configurer à la main)

- Binding dans `wrangler.toml` : `[[d1_databases]]` avec
  `binding = "DB"`, `database_name = "my-cantonese-materials"`,
  `migrations_dir = "cloudflare/migrations"`. Le
  `database_id = "REPLACE_WITH_D1_DATABASE_ID"` du dépôt est
  normal : le workflow le remplace dans le runner par l'ID réel de
  la base créée ou réutilisée (par nom) — aucun ID à committer.
- Migrations appliquées par le workflow, dans l'ordre :
  `0001_init.sql` puis `0002_repair_accounts_schema.sql`
  (`wrangler d1 migrations apply DB --remote`).
- Vérification dans le dashboard Cloudflare : **Workers & Pages →
  `my-cantonese-materials` → Settings → Bindings** doit montrer un
  binding D1 nommé `DB` pointant sur la base
  `my-cantonese-materials` ; **Storage & Databases → D1 →
  `my-cantonese-materials` → Tables** doit lister notamment
  `admin_account`, `profiles`, `learner_state`, `duels`,
  `contact_messages`. Si `admin_account` n'y est pas encore, le
  prochain déploiement (push ou Run workflow) la crée.

### Migrer tes données depuis Muse

Dans l'app Muse : **Admin → Export backup** (JSON). Dans la version
Cloudflare, connectée en admin : **Admin → Import backup**. Sont
transférés : leçons/catalogue, vocabulaire, playlist, paroles,
comptes utilisateurs et progression. Ne sont pas transférés (ils se
régénèrent) : le cache audio des voix générées et les caches de
traduction. Les identifiants voix Azure/AWS se re-saisissent dans
l'admin Cloudflare.

## Comment le SDK privé est contourné

`package.json` déclare une dépendance locale du même nom :

```json
"@hatch/space-sdk": "file:./cloudflare/space-sdk-shim"
```

Le shim (`cloudflare/space-sdk-shim/`) implémente uniquement ce que
l'app importe, et `cloudflare/worker/index.ts` fournit le runtime :

| Muse (`@hatch/space-sdk`) | Cloudflare (ce dépôt) |
|---|---|
| `defineAction` + dispatch typé | shim identité + `POST /api/actions` dans le Worker, validation zod requête/réponse |
| `ctx.db` (SQLite) | **D1** via `drizzle-orm/d1`, même schéma (`server/src/schema.ts`) |
| migrations `drizzle/` (29 étapes) | `cloudflare/migrations/0001_init.sql` : état final consolidé |
| `ctx.blobs` (audio voix générées) | table D1 `blob_store` par défaut (Workers + D1 seuls), ou bucket **R2** si le binding `BLOBS` est activé dans `wrangler.toml` ; servi par `GET /api/blobs/*` |
| `ctx.inference.complete` (IA Muse) | optionnel : API compatible OpenAI (`AI_API_KEY` secret + `AI_MODEL`/`AI_BASE_URL`) ou **Workers AI** (binding `[ai]`) ; sans IA, les replis hors ligne existants prennent le relais |
| `ctx.viewer` (identité Muse vérifiée) | `null` : invités = progression sur l'appareil ; comptes connectés = progression serveur + admin, comme dans Muse |
| bundling client SDK | **Vite** (`vite.config.ts`) ; les attributs d'import Bun `with {type:"text"/"file"}` sont réécrits en `?raw`/`?url` au build |
| `createActionClient`, `spaceQueryClient`, `SafeAreaTopScrim` | shim client (RPC `fetch`, React Query, safe-area CSS) |

Toutes les autres dépendances sont les versions publiques exactes
déjà utilisées (React 19, TanStack Query, Drizzle, Zod,
`to-jyutping`, `cc-cedict`, `onnxruntime-web`,
`@huggingface/tokenizers`) ; s'y ajoutent en dev : Vite,
`@vitejs/plugin-react`, Wrangler, TypeScript.

## Options

### IA (traductions, outil cantonais, parsing admin)

Sans configuration, l'app fonctionne avec ses outils hors ligne et
traductions intégrées ; seuls les raffinements en ligne répondent
« non disponible ». Pour les activer, au choix :

```bash
npx wrangler secret put AI_API_KEY   # clé OpenAI / Mistral / Groq…
```

puis ajuster `AI_MODEL` / `AI_BASE_URL` dans `[vars]` de
`wrangler.toml` (défaut : `gpt-4o-mini` sur l'API OpenAI), ou
décommenter le bloc `[ai]` (Workers AI) et mettre `AI_MODEL` sur un
modèle `@cf/…`. Note coût : les traductions de leçons/contenu
intégrées peuvent être déclenchées par des visiteurs (bornées au
catalogue intégré, puis mises en cache dans D1 pour tout le monde) ;
l'outil cantonais et le parsing admin restent réservés aux comptes
connectés/admin, comme dans Muse.

### Voix générées (Azure / AWS Polly)

Inchangé : configuration dans l'admin de l'app. L'audio synthétisé
est mis en cache (D1 par défaut, R2 en option — voir
`wrangler.toml`). Sans fournisseur configuré, la voix de l'appareil
est utilisée, comme dans Muse.

### Domaine personnalisé

Dashboard Cloudflare → Workers & Pages → `my-cantonese-materials` →
Settings → Domains & Routes → Add custom domain (le domaine doit
être sur Cloudflare), ou ajouter dans `wrangler.toml` :

```toml
routes = [{ pattern = "cantonais.example.com", custom_domain = true }]
```

### Déploiement depuis GitHub (100 % gratuit, sans ordinateur)

Pas besoin de GitHub Pages (statique seulement : ni comptes, ni base
de données) ni d'un ordinateur : le workflow
`.github/workflows/deploy.yml` inclus dans ce dépôt fait tout sur
Cloudflare Workers + D1 (offre gratuite). Aucun `npm run setup`
local, aucun `database_id` à remplir : le workflow crée la base D1
au premier déploiement, la réutilise ensuite, applique les
migrations, build et déploie.

**Une seule fois — les deux secrets GitHub :**

1. Cloudflare → My Profile → API Tokens → Create Token → template
   **Edit Cloudflare Workers**, compte = ton compte, zone = All
   zones. Ajoute aussi la permission **Account → D1 → Edit** si elle
   n'est pas dans le template (sinon la création de la base échoue).
   Copie le token (il ne s'affiche qu'une fois, ne l'envoie à
   personne).
2. GitHub → ton dépôt → **Settings → Secrets and variables →
   Actions → New repository secret** :
   - nom `CLOUDFLARE_API_TOKEN`, valeur = le token copié ;
   - nom `CLOUDFLARE_ACCOUNT_ID`, valeur = l'Account ID affiché
     dans Cloudflare → Workers & Pages (colonne de droite).
   Les noms de secrets n'acceptent que lettres, chiffres et `_` :
   c'est pour ça qu'ils s'écrivent exactement comme ci-dessus.

**Ensuite, à chaque version :**

1. Le contenu du zip va **à la racine du dépôt** (le dossier
   `.github` doit être à la racine, pas dans un sous-dossier, sinon
   GitHub ne voit pas le workflow). Remplace l'ancien contenu, puis
   commit / push sur la branche `main`.
2. GitHub → onglet **Actions** → le run « Deploy to Cloudflare »
   démarre tout seul. Tu peux aussi le relancer à la main :
   Actions → Deploy to Cloudflare → **Run workflow**.
3. Quand le run est vert, ouvre son résumé (Summary) : l'URL
   `https://my-cantonese-materials.<ton-sous-domaine>.workers.dev`
   y est affichée. C'est ton app, avec comptes et admin.

En cas d'échec, l'étape en rouge dit quoi corriger : secret manquant
(étape « Vérifier les secrets Cloudflare »), ou permission D1
manquante sur le token (étape « Créer ou réutiliser la base D1 » →
édite le token dans Cloudflare, ajoute Account → D1 → Edit, puis
mets à jour le secret `CLOUDFLARE_API_TOKEN` si un nouveau token est
émis, et relance le workflow).

### Développement local

```bash
npm run db:migrate:local   # D1 locale (miniflare)
npm run dev                # build + wrangler dev (client + API + D1 locale)
```

`AI_API_KEY` local : copier `.dev.vars.example` en `.dev.vars`.

## Limites connues (honnêtes)

- **Pas d'identité Muse** : la progression « automatique » liée au
  compte Muse n'existe pas ici — invité = appareil, compte = serveur.
  Le reset admin « par la propriétaire dans son Muse » est remplacé
  par la récupération par code de configuration (voir ci-dessus).
- **IA non incluse** : à brancher via `AI_API_KEY` ou Workers AI
  (ci-dessus). Aucun appel IA n'est simulé.
- **Audio en D1** : chaque audio généré doit tenir dans une ligne D1
  (garde à 1,5 Mo, largement au-dessus d'une phrase) ; pour un gros
  cache audio, activer R2.
- **NMT local** (HY-MT1.5, téléchargé au clic dans l'admin) :
  inchangé, il tourne dans le navigateur ; les en-têtes
  COOP/COEP nécessaires au multithread WASM ne sont pas activés par
  défaut (ils peuvent gêner les embeds YouTube) — à ajouter dans
  `cloudflare/public/_headers` si tu valides le modèle sur ton
  appareil.
- Le modèle de données, les comptes, messages, duels, paroles et
  l'admin sont ceux de l'app Muse, sans perte fonctionnelle.

## Arborescence

```
client/src/            interface + données du cours (identique à Muse)
server/src/            actions + schéma (identique à Muse)
cloudflare/
  worker/index.ts      Worker : /api/actions, /api/blobs, assets
  space-sdk-shim/      remplacement local de @hatch/space-sdk
  migrations/          schéma D1 consolidé + migrations incrémentales
                       (0004 : rôle super-admin + trace e-mail des codes)
  public/_headers      cache des assets hashés
  scripts/setup.mjs    npm run setup
wrangler.toml          Worker + D1 (+ options AI / R2)
vite.config.ts         build client
package.json           dépendances publiques + shim local
.github/workflows/     déploiement auto GitHub → Cloudflare
```
