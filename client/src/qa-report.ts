// Rapport QA senior — exécuté le 2027-01-01 sur les fonctionnalités
// réelles de l'app (Lessons, Vocabulary, Games, Music, Tools, Profile,
// comptes, admin, backup). Non affiché dans l'app (retiré du pied de
// page le 2027-01-01) : conservé ici comme trace, non importé.
// Aucun identifiant, code ou donnée personnelle n'y figure :
// le compte de test a été créé dans la base sandbox de l'audit.

export interface QaTest {
  id: string;
  module: string;
  action: string;
  data: string;
  expected: string;
  verification: string;
  criticality: "Critique" | "Majeure" | "Mineure";
  result: "Réussi" | "Partiel" | "Échoué" | "Échoué puis corrigé";
  observed: string;
}

export const QA_ENVIRONMENT =
  "Navigateur d'audit Muse (Chromium headless, version non exposée par l'outil), " +
  "mobile 390×758 et desktop 1440×900, réseau sortant verrouillé pendant l'audit " +
  "(Google Fonts et YouTube bloqués par conception), base sandbox (copie), " +
  "invité + compte de test sandbox « qa_test_2027 ». Tablette 768 px : non exécutée " +
  "(l'outil d'audit ne propose que mobile et desktop).";

export const QA_TESTS: QaTest[] = [
  {
    id: "T01", module: "Lessons — chargement",
    action: "1. Ouvrir l'app. 2. Lire l'accueil Lessons.",
    data: "Aucune (invité)",
    expected: "« Learn Cantonese… », 41 leçons, 1 712 mots, progression 0/41, navigation Lessons/Vocabulary/Games/Music/Tools/Profile.",
    verification: "Capture desktop + mobile, arbre d'accessibilité, console.",
    criticality: "Critique", result: "Réussi",
    observed: "Conforme : 41 leçons, 1 712 mots, 42 dialogues, 858 lignes, 0 XP.",
  },
  {
    id: "T02", module: "Lessons — recherche",
    action: "1. Saisir « movie » dans la recherche de leçons.",
    data: "movie",
    expected: "Seules les leçons correspondantes restent, avec un compteur.",
    verification: "Compteur de statut + capture mobile.",
    criticality: "Majeure", result: "Réussi",
    observed: "« 2 lessons » affiché, filtre « All » actif, bouton d'effacement présent.",
  },
  {
    id: "T03", module: "Lessons — état vide",
    action: "1. Saisir « zzzzqqqq ». 2. Effacer via « Clear search & filters ».",
    data: "zzzzqqqq",
    expected: "Message d'état vide explicite, puis retour de la liste complète.",
    verification: "Capture mobile avant/après effacement.",
    criticality: "Majeure", result: "Réussi",
    observed: "« No lesson matches. Try another word or clear the filters. » puis liste restaurée.",
  },
  {
    id: "T04", module: "Lesson — ouverture",
    action: "1. Ouvrir « Lesson 1 — 第一課：請問貴姓啊？ ».",
    data: "Leçon 1 (實用 vol.1)",
    expected: "Dialogue, vitesses 0.6×/0.85×/1×/1.2×, bascules Characters/Jyutping/Meanings/Word help/Translation, Previous désactivé, Mark complete et Next actifs.",
    verification: "Arbre d'accessibilité de la vue leçon.",
    criticality: "Critique", result: "Réussi",
    observed: "Conforme en tous points ; le retour accueil affiche ensuite « Continue learning ».",
  },
  {
    id: "T05", module: "Vocabulary — recherche/filtres/tri",
    action: "1. Onglet Vocabulary. 2. Rechercher 朋友. 3. Contrôler les filtres.",
    data: "朋友",
    expected: "朋友 pang⁴ jau⁵ « friend », niveau A1, filtres CEFR/livre/volume/catégorie/thème et tri présents.",
    verification: "Capture mobile après défilement, compteur de résultats.",
    criticality: "Critique", result: "Réussi",
    observed: "9 résultats pour « 朋友 », première carte pang⁴ jau⁵, A1, Family & people, Nouns ; 6 sélecteurs de filtre/tri présents.",
  },
  {
    id: "T06", module: "Vocabulary/Music — pagination",
    action: "1. Vocabulary sans recherche. 2. Faire défiler la liste. 3. Music : contrôler le chargement par lots.",
    data: "Aucune (1 712 mots ; playlist complète)",
    expected: "Rendu par lots (pas 1 712 cartes d'un coup), bouton « Show more ».",
    verification: "Code (shown=60, MUSIC_CHUNK=120) + défilement sonde.",
    criticality: "Majeure", result: "Partiel",
    observed: "Lots confirmés dans le code et à l'écran (60 mots, 120 titres) ; le clic « Show more » n'a pas été exécuté (hors viewport de la sonde).",
  },
  {
    id: "T07", module: "Games — partie nominale",
    action: "1. Onglet Games. 2. Lancer « Meaning Match ».",
    data: "Filtres par défaut (tous livres/niveaux)",
    expected: "Une question avec 4 choix de sens et « Listen again ».",
    verification: "Arbre d'accessibilité après lancement.",
    criticality: "Critique", result: "Réussi",
    observed: "Question affichée (gate / deity, god / foreign language / a period of time) ; toast « No Cantonese voice found on this device » (voir WEB-007).",
  },
  {
    id: "T08", module: "Music — playlist et paroles",
    action: "1. Onglet Music. 2. Contrôler lecteur, filtre, tri, badges Lyrics.",
    data: "Aucune",
    expected: "Playlist Cantopop, titres avec « Lyrics available », contrôles Previous/Play/Next/Shuffle/Lyrics.",
    verification: "Arbre d'accessibilité + capture.",
    criticality: "Majeure", result: "Partiel",
    observed: "Playlist, tri Artist A–Z/Z–A et badges OK ; lecteur YouTube non chargeable dans l'audit (réseau verrouillé) avec repli « Show player / Retry » (voir WEB-006). Titres longs tronqués en ellipse, voulu.",
  },
  {
    id: "T09", module: "Tools — jyutping hors ligne",
    action: "1. Onglet Tools. 2. Saisir 愛朋友 dans « Characters → Jyutping ».",
    data: "愛朋友",
    expected: "Jyutping instantané hors ligne, tons en exposant.",
    verification: "Capture mobile du résultat.",
    criticality: "Critique", result: "Réussi",
    observed: "oi³ pang⁴ jau⁵. La lecture littéraire ngoi³ est réservée aux paroles dans le code (LITERARY_WORD_JYUTPING) : oi³ dans l'outil est cohérent, pas un bug.",
  },
  {
    id: "T10", module: "Profile — validation des champs",
    action: "1. Connexion à vide. 2. Inscription avec email invalide (action serveur).",
    data: "Vide ; email « not-an-email », mot de passe « short »",
    expected: "Blocage avec message, aucun compte créé.",
    verification: "Capture du formulaire + réponse de l'action registerProfile.",
    criticality: "Critique", result: "Réussi",
    observed: "« Please fill out this field » natif, anti-bot présent ; serveur : « Enter a valid email address. »",
  },
  {
    id: "T11", module: "Comptes — inscription et connexion",
    action: "1. Inscrire qa_test_2027 (sandbox, anti-bot 11×3=33). 2. Se connecter avec un mauvais mot de passe.",
    data: "qa_test_2027 / mot de passe valide puis « WrongPass1 »",
    expected: "Compte créé et session ouverte ; erreur générique sans fuite d'information.",
    verification: "Réponses des actions registerProfile et signIn (sandbox).",
    criticality: "Critique", result: "Réussi",
    observed: "Compte sandbox créé ; « Incorrect username or password. » (message générique).",
  },
  {
    id: "T12", module: "Autorisation — accès non autorisé",
    action: "1. Sans session : adminListProfiles, listDuels, adminImportBackup.",
    data: "Aucun jeton de session",
    expected: "Refus explicite pour les trois actions.",
    verification: "Réponses directes des actions serveur.",
    criticality: "Critique", result: "Réussi",
    observed: "« Admin only: sign in with the admin account » (×2) et « Sign in first » pour les duels. Aucune donnée exposée.",
  },
  {
    id: "T13", module: "Admin — upload backup",
    action: "1. Importer un backup invalide {foo:bar} sans session admin.",
    data: "{\"foo\":\"bar\"}, mode merge",
    expected: "Refus avant tout traitement du fichier.",
    verification: "Réponse de l'action adminImportBackup.",
    criticality: "Majeure", result: "Partiel",
    observed: "Refusé sans session (conforme). Le fichier invalide connecté en admin n'a pas été exécuté : pas d'identifiants admin utilisés en QA.",
  },
  {
    id: "T14", module: "Destructif — Reset my progress",
    action: "1. Pied de page. 2. Cliquer une seule fois « Reset my progress ».",
    data: "Progression invitée (leçon visitée)",
    expected: "Confirmation en deux temps, comme les autres suppressions de l'app.",
    verification: "Clic sonde + lecture du gestionnaire dans legacy.ts.",
    criticality: "Critique", result: "Échoué puis corrigé",
    observed: "ÉCHEC initial : effacement immédiat (progression, XP, résultats, SRS, listes) sans confirmation (WEB-001). Corrigé dans ce build : premier clic arme « Tap again to confirm… », second clic efface, expiration 4 s.",
  },
  {
    id: "T15", module: "Responsive / console / performance / accessibilité",
    action: "1. Audit mobile 390 px et desktop 1440 px. 2. Console. 3. Temps de chargement. 4. Labels, clavier (Tab), contrastes calculés, bascule FR et thème sombre.",
    data: "Viewports d'audit ; FR ; thème dark",
    expected: "Aucun débordement horizontal, 0 erreur console, chargement < 3 s, contrôles nommés, contraste ≥ 4,5:1.",
    verification: "Rapport d'audit automatisé + captures + calcul de contraste.",
    criticality: "Majeure", result: "Échoué",
    observed: "Mobile overflow 0 px, desktop OK, 0 erreur console propre, aucun contrôle sans nom, contraste texte atténué 4,72:1, FR et sombre OK. MAIS démarrage à froid 3 314 ms et stabilisation 3,5–3,7 s : critère < 3 s non tenu (WEB-002). Tablette 768 px non exécutée.",
  },
];

export interface QaBug {
  id: string;
  title: string;
  severity: "Critique" | "Majeure" | "Mineure";
  priority: "P1" | "P2" | "P3";
  environment: string;
  prerequisites: string;
  steps: string;
  expected: string;
  observed: string;
  frequency: string;
  evidence: string;
  workaround: string;
}

export const QA_BUGS: QaBug[] = [
  {
    id: "WEB-001",
    title: "[Footer] Reset my progress efface tout sans confirmation — mobile et desktop",
    severity: "Majeure", priority: "P1",
    environment: QA_ENVIRONMENT,
    prerequisites: "Progression existante (invité ou compte).",
    steps: "1. Ouvrir l'app. 2. Descendre au pied de page. 3. Cliquer « Reset my progress » une fois.",
    expected: "Confirmation en deux temps, comme deleteUserConfirm / confirmDeleteList / backupRestoreConfirm ailleurs dans l'app.",
    observed: "Effacement immédiat : progress, xp, gameResults, srs et learning réinitialisés, toast « Progress reset. », aucune annulation possible.",
    frequency: "1/1 clic (déterministe dans le code).",
    evidence: "Gestionnaire #reset-progress dans client/src/legacy.ts (avant correction) ; clic sonde d'audit.",
    workaround: "Aucun avant correction. CORRIGÉ dans ce build : armement « Tap again to confirm… » (EN/FR/中文), expiration 4 s, puis retest.",
  },
  {
    id: "WEB-002",
    title: "[Performance] Démarrage à froid > 3 s — audit mobile et desktop",
    severity: "Majeure", priority: "P2",
    environment: QA_ENVIRONMENT,
    prerequisites: "Cache froid.",
    steps: "1. Charger l'app à froid. 2. Mesurer cold_launch et stabilisation.",
    expected: "Temps de chargement perçu < 3 s.",
    observed: "cold_launch_ms = 3 315 ; stabilisation desktop 3 687 ms, mobile 3 475 ms. Bundle JS principal ≈ 3,0 Mo ; dictionnaire CC-CEDICT 15 Mo heureusement chargé en lazy ; polices Google externes.",
    frequency: "1/1 audit à froid.",
    evidence: "Rapport d'audit 2027-01-01 (envelope.cold_launch_ms, readiness).",
    workaround: "Visites suivantes servies par le cache navigateur ; écran de chargement bilingue présent.",
  },
  {
    id: "WEB-003",
    title: "[Accessibilité/i18n] aria-label « Interface language » reste en anglais en FR/中文",
    severity: "Mineure", priority: "P3",
    environment: QA_ENVIRONMENT,
    prerequisites: "Interface basculée en FR.",
    steps: "1. Cliquer FR. 2. Inspecter le groupe EN/FR/中文.",
    expected: "Nom accessible traduit comme le reste de l'interface.",
    observed: "Navigation et formulaires traduits, mais le groupe garde aria-label=\"Interface language\" (App.tsx, en dur).",
    frequency: "1/1 bascule FR.",
    evidence: "Arbre d'accessibilité après clic FR.",
    workaround: "Aucun nécessaire pour l'usage visuel ; lecteurs d'écran seulement.",
  },
  {
    id: "WEB-004",
    title: "[Profile] Placeholder anti-bot tronqué « Your answ » sur mobile",
    severity: "Mineure", priority: "P3",
    environment: QA_ENVIRONMENT,
    prerequisites: "Onglet Profile, mobile 390 px.",
    steps: "1. Profile. 2. Regarder le champ de réponse anti-bot.",
    expected: "Placeholder « Your answer » entièrement lisible.",
    observed: "Champ trop étroit : « Your answ » coupé. Le libellé accessible reste correct.",
    frequency: "1/1 capture mobile.",
    evidence: "Capture act-014 de l'audit.",
    workaround: "Le libellé « Your answer » reste annoncé aux lecteurs d'écran.",
  },
  {
    id: "WEB-005",
    title: "[Sécurité] Traduction serveur déclenchable sans authentification (bornée au catalogue)",
    severity: "Majeure", priority: "P2",
    environment: QA_ENVIRONMENT,
    prerequisites: "Lien de l'app, aucun compte.",
    steps: "1. Appeler translateTexts {lang:fr, texts:[friend]} sans jeton.",
    expected: "Idéalement session requise, ou limites anti-abus documentées.",
    observed: "Réponse « ami » sans authentification. Atténuations déjà en place : seules les chaînes du catalogue intégré peuvent déclencher l'inférence (texte arbitraire renvoyé tel quel), max 80 textes × 600 caractères, cache par chaîne, prewarmAllTranslations réservé admin. Risque résiduel : déclencher une fois le remplissage borné du cache.",
    frequency: "1/1 appel.",
    evidence: "Réponse de l'action + lecture de server/src/actions.ts (translateTexts, warmTranslations).",
    workaround: "Ne pas restreindre brutalement : les invités du lien partagé dépendent de ces traductions. Ajouter plutôt un rate-limit par IP/session.",
  },
  {
    id: "WEB-006",
    title: "[Music] Lecteur YouTube non chargeable dans le navigateur d'audit",
    severity: "Mineure", priority: "P3",
    environment: QA_ENVIRONMENT,
    prerequisites: "Onglet Music.",
    steps: "1. Music. 2. Observer le lecteur.",
    expected: "Lecteur prêt, ou repli clair.",
    observed: "« The player could not load in this browser. » avec boutons Show player / Retry et lien Open in YouTube Music. Cause probable : verrouillage réseau de l'audit, pas prouvé comme bug produit.",
    frequency: "1/1 dans l'audit ; non reproduit hors audit.",
    evidence: "Arbre d'accessibilité Music, statut du lecteur.",
    workaround: "Show player, Retry ou Open in YouTube Music.",
  },
  {
    id: "WEB-007",
    title: "[Audio/Jeux] Aucune voix cantonaise : repli sur la voix chinoise la plus proche",
    severity: "Majeure", priority: "P2",
    environment: QA_ENVIRONMENT,
    prerequisites: "Appareil sans voix cantonaise ; fournisseur voix serveur non configuré (getState : voice.configured=false).",
    steps: "1. Games. 2. Lancer Meaning Match (écoute).",
    expected: "Prononciation cantonaise (voix appareil yue, ou Azure HiuMaan/HiuGaai/WanLung, ou Polly Hiujin).",
    observed: "Toast « No Cantonese voice found on this device — using the closest Chinese voice available » : risque pédagogique si la voix de repli est mandarine.",
    frequency: "1/1 lancement de jeu dans l'audit.",
    evidence: "Toast capturé par la sonde ; getState voice.provider=none.",
    workaround: "Installer une voix cantonaise sur l'appareil, ou configurer le fournisseur voix serveur dans l'admin.",
  },
];

export const QA_SYNTHESIS = {
  executed: 15,
  passed: 10,
  partial: 3,
  failed: 2,
  failedNote:
    "T14 (reset sans confirmation, corrigé dans ce build) et T15 (critère performance < 3 s). " +
    "Partiels : T06 (clic Show more non exécuté), T08 (lecteur externe bloqué par l'audit), " +
    "T13 (upload admin connecté non exécuté). En complément, la suite unitaire existante passe : " +
    "133 tests, 0 échec, 2 184 assertions (comptes, changelog, lyrics, modules hors ligne, NMT, assets).",
  severity: "Critique : 0 · Majeure : 4 (WEB-001, 002, 005, 007) · Mineure : 3 (WEB-003, 004, 006).",
  risks: [
    "1. Perte de progression en un clic (WEB-001) — corrigée dans ce build par confirmation en deux temps ; vérifier en production après resynchronisation du lien partagé.",
    "2. Prononciation non cantonaise par défaut (WEB-007) : tant qu'aucune voix yue appareil ni fournisseur serveur n'est configuré, les jeux d'écoute peuvent enseigner une prononciation mandarine.",
    "3. Démarrage > 3 s et traduction déclenchable sans session (WEB-002 + WEB-005) : alléger le bundle principal (≈3,0 Mo) et ajouter un rate-limit aux actions de traduction publiques, sans casser les invités du lien partagé.",
  ],
  notCovered:
    "Non couvert, à ne pas confondre avec « réussi » : tablette 768 px, upload backup connecté en admin, " +
    "lecture audio réelle des leçons (autoplay sonde), inférence NMT réelle (modèle ≈1,4 Go non téléchargé, " +
    "désactivé par défaut), duels complets à deux comptes, envoi Contact de bout en bout.",
};

function escQa(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function qaReportHTML(): string {
  const planRows = QA_TESTS.map(
    (t) =>
      "<tr><td><b>" + t.id + "</b></td><td>" + escQa(t.module) + "</td><td>" +
      escQa(t.action) + "</td><td>" + escQa(t.data) + "</td><td>" +
      escQa(t.expected) + "</td><td>" + escQa(t.verification) + "</td><td>" +
      t.criticality + "</td><td><b>" + t.result + "</b><br>" +
      escQa(t.observed) + "</td></tr>",
  ).join("");
  const bugBlocks = QA_BUGS.map((b) => {
    const rows: Array<[string, string]> = [
      ["Bug ID", b.id],
      ["Titre", b.title],
      ["Sévérité", b.severity],
      ["Priorité", b.priority],
      ["Environnement", b.environment],
      ["Prérequis", b.prerequisites],
      ["Étapes de reproduction", b.steps],
      ["Résultat attendu", b.expected],
      ["Résultat observé", b.observed],
      ["Fréquence", b.frequency],
      ["Preuves", b.evidence],
      ["Contournement", b.workaround],
    ];
    return (
      "<h4>" + b.id + " — " + escQa(b.title) + "</h4>" +
      '<div class="qa-tablewrap"><table class="qa-table"><tbody>' +
      rows
        .map(
          ([k, v]) =>
            "<tr><th scope=\"row\">" + escQa(k) + "</th><td>" + escQa(v) + "</td></tr>",
        )
        .join("") +
      "</tbody></table></div>"
    );
  }).join("");
  const s = QA_SYNTHESIS;
  return (
    '<p class="sub">Plan de test atomique, exécution réelle et rapport d\'erreurs — 2027-01-01. ' +
    "Environnement : " + escQa(QA_ENVIRONMENT) + "</p>" +
    "<h3>Partie 1 — Plan de test et résultats d'exécution (15 tests atomiques)</h3>" +
    '<div class="qa-tablewrap"><table class="qa-table"><thead><tr>' +
    "<th>ID</th><th>Module</th><th>Action</th><th>Données d'entrée</th>" +
    "<th>Résultat attendu</th><th>Vérification</th><th>Criticité</th><th>Résultat observé</th>" +
    "</tr></thead><tbody>" + planRows + "</tbody></table></div>" +
    "<h3>Partie 2 — Rapport d'erreurs (échecs et risques confirmés)</h3>" +
    bugBlocks +
    "<h3>Partie 3 — Synthèse</h3>" +
    "<ul>" +
    "<li>Tests exécutés : <b>" + s.executed + "</b> · réussis : <b>" + s.passed +
    "</b> · partiels : <b>" + s.partial + "</b> · échoués : <b>" + s.failed + "</b>.</li>" +
    "<li>" + escQa(s.failedNote) + "</li>" +
    "<li>Répartition par sévérité : " + escQa(s.severity) + "</li>" +
    s.risks.map((r) => "<li>" + escQa(r) + "</li>").join("") +
    "<li>" + escQa(s.notCovered) + "</li>" +
    "</ul>"
  );
}
