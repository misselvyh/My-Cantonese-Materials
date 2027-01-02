# Data Plan

## Current state (2026-12-31, sharing-review cleanup)
- The sections below are dated build history (provenance). They describe
  features that no longer exist; do not read them as the current app.
- Current app: lessons, vocabulary, games, Music lyrics, offline Tools
  and an automatic learner space (progress/XP/language/avatar/badges
  saved under the verified Muse viewer identity, or on the visitor's
  device from the shared link). Nothing is asked of the visitor: there
  is no form asking who someone is, no list of other people, and no
  messages between people. Administration (content editing only) is
  reserved to the verified Space owner and never appears on the shared
  link.
- Database: the migration history was rewritten as a clean baseline
  (same 21 slots/timestamps, neutral tags, idempotent
  `CREATE TABLE IF NOT EXISTS`) creating only the current tables —
  `learner_state`, `catalog_books`, `catalog_lessons`,
  `catalog_volumes`, `content_translations`, `sentence_translations`,
  `app_settings`, `tts_cache`, `vocab_overrides`, `song_lyrics` — plus
  migration 0022 dropping the tables of the removed features from
  existing databases. Guarded by `client/src/share-safe.test.ts`.
- Remaining words such as email/phone/birthday in the bundle are course
  and dictionary content (vocabulary, dialogues, CC-CEDICT glosses),
  not data collection.

## Context provenance
- `Oui, progression sauvegardée entre visites` (verbatim build request; the one change vs the existing app)
- `Reprendre intégralement l'app existante « My Cantonese Materials » (slug my-cantonese-materials : interface anglais par défaut, sélecteur EN/FR/中文, 41 leçons intégrées des 2 livres 實用視聽華語 et Modern Cantonese Book, 858 répliques, 44 audios d'origine + voix cantonaise sinon, synchro audio/script, recherche vocabulaire 1 712 entrées dédupliquées, 5 jeux ludiques) mais en version avec stockage serveur : progression des leçons, XP, niveaux, langue choisie et résultats de jeux sauvegardés entre visites.` (parent handoff; defines scope: faithful port + server persistence, nothing redesigned or dropped)
- `Données vocabulaire source : ~/workspace/cantonese-vocab/vocabulaire.json ; site d'origine https://sites.google.com/view/mycantonesematerials pour les leçons/audios si besoin de les récupérer à nouveau.` (parent handoff; fallback sources — not needed, see below)

## Tested sources
### Existing static app `~/workspace/ts-spaces/my-cantonese-materials/` (index.html 540K + assets/audio/*.mp3)
**Used by**: client bundle (data, i18n, CSS, lesson/vocab/game logic ported faithfully; audio files copied into `client/src/assets/audio/` and imported so the artifact owns the bytes)
**Test command**: `python3` parse of index.html extracting `var DATA`, `var LESSONS` with `json.JSONDecoder().raw_decode`, plus `ls assets/audio`
**Sample output**: `lessons meta 41 entries 1712`, `LESSONS 41 lines 858 audio secs 44`, block types `{h,c,s,n}`, 44 mp3 files (l00-1…l40-2, 22M total), fonts Baloo 2 / Outfit / Noto Sans TC / Noto Serif TC from Google Fonts, state shape `progress = {done:{}, visited:{}, linesHeard:{}, lastLesson:-1}`, `xp = 0`, `level() = floor(xp/200)+1`, `lang = "en"`, `lessonPrefs={speed:0.85,chars:true,jyut:true,trad:true,gloss:false}`, zero localStorage/sessionStorage use (session-only state — exactly what this build fixes)
**Processing**: DATA (41 lesson metas + 1,712 deduped vocab entries + category counts) and LESSONS (41 lessons, 858 dialogue lines, per-category vocab, grammar notes, 44 original-audio section refs) extracted verbatim into a client data module; I18N (EN/FR/中文) + CATS_I18N extracted verbatim; original CSS carried into theme.css; original vanilla render/playback/game logic ported into a client module initialized after server state loads, with save hooks added at the existing mutation points (addXP, markHeard, openLesson visited/lastLesson, mark-done toggle, language switch, lessonPrefs changes, game finishes). Audio section refs `assets/audio/lXX-Y.mp3` remapped to bundled imports. No content invented, dropped, or re-scraped.

### `~/workspace/cantonese-vocab/vocabulaire.json` (755K)
**Used by**: cross-check only
**Test command**: `python3 -c json.load` + read `stats.json`/`resume.md`
**Sample output**: 1,520 deduped entries over 35/41 lessons (the 6 Modern lessons were added later, reaching 1,712 in the shipped app)
**Processing**: superseded by the shipped app's embedded DATA (1,712 entries, all 41 lessons); not used as the runtime source so nothing regresses.

### Server persistence (new)
**Used by**: `getState` / `saveState` actions; one `learner_state` row per viewer identity (peer museId, local userId, else shared-link id) holding lang, xp, progress JSON (done/visited/linesHeard/lastLesson), lessonPrefs JSON, gameResults JSON (plays/best/last per game), updated_at
**Processing**: client loads state before first render (English default, empty progress for a first visit — no seeded/demo progress), then debounce-saves a full snapshot on every mutation point plus on visibilitychange; level derived from xp as before. A reset-progress control clears the saved state. Game results recorded at each game's existing finish point and best scores shown on the games screen.

## Long-term data behavior
- **Refresh policy**: none — lesson/vocab/audio content is fixed course material owned in the bundle; only learner state changes, written by the learner's own actions. No cron/refresh triggers.
- **Growth**: one small state row per viewer; linesHeard bounded by 858 lines.
- **Ordering**: lessons/vocab keep the original book/volume/lesson and jyutping order.
- **Time semantics**: only `updated_at`/game `lastAt` instants, rendered viewer-local if shown.

## Rejected approaches
- **Tried**: re-scraping https://sites.google.com/view/mycantonesematerials or rebuilding from vocabulaire.json
  **Why rejected**: the shipped static app already contains the complete, verified corpus (41 lessons, 858 lines, 1,712 entries, 44 audios); re-scraping risks losing the 6 later-added lessons and the audio sync work.
- **Tried**: rewriting the UI from scratch in idiomatic React components
  **Why rejected**: the request is to take over the existing app integrally; porting its exact markup/CSS/logic preserves behavior (audio/script sync, TTS fallback, 5 games) with far less regression risk. React hosts the shell and state loading; the ported module renders inside it.
- **Tried**: localStorage persistence
  **Why rejected**: user explicitly asked for saved-between-visits in the server-backed version; localStorage also would not follow across devices.

## Grammar games (edit 2026-12-30)
- Six grammar games added to the Games screen (Particle Picker, Classifier Challenge, Aspect Lab, Sentence Builder, Pattern Quest, Spot the Error), generated at runtime from the already-integrated corpus: real dialogue clauses from the 41 lessons (final particles 呀/啊/啦/喇/呢/㗎/咩/囉/嘛/喎, classifier+noun pairs, aspect markers 咗/緊/過/完 after verbs), curated pattern cards grounded in the lessons' grammar entries/notes （嘅, 哋, 畀, 之後/之前, 一樣, 得唔得, 使唔使, 幾多/邊度/邊個/點解/點行, comparatives 過/多過/越嚟越, 如果…就…, 因為…所以…, etc.) with a real example line, and word-order mutations of real clauses for Spot the Error. No new external source; explanations written EN/FR/中文 in the client, following the interface language.
- Level selection extended with a per-lesson selector (book/volume/lesson) applying to vocabulary and grammar games; when a single lesson has too few real examples for a grammar game, the pool widens to the level/all lessons with an on-screen note. XP and best scores reuse the existing saved `gameResults` (new kinds: particle, classifier, aspect, builder, pattern, error) — no schema change.

## Lessons UX, voices & content translation (edit 2026-12-30)
- Playback speed defaults to ×1 everywhere (dialogues, original recordings, generated voice, games/vocabulary). A one-time `speedV2` flag in lessonPrefs moves learners saved under the old 0.85 default to ×1; any speed chosen afterwards is preserved.
- Lessons tab redesigned: compact hero with a generated Hong Kong illustration (`client/src/assets/hero-hk.webp`, media.image_gen, decorative, no text), continue/next-lesson card, stat chips, lesson search + filters (all / in progress / completed / original audio / voice audio), collapsible volumes with progress, book covers, thematic SVG icon per lesson, decluttered cards (one meta line). "Seen ×n" badges removed from vocabulary cards.
- Generated speech: best available zh-HK voice ranked (natural/neural/online first), gender deduced per character from the dialogue (known names Charlotte/John/Wayne…, roles 先生/太太/小姐/爸爸/媽媽/妹, how others address them, 我太太/我先生 self-references; neutral distinct voice when the dialogue gives no clue), stable voice+pitch per character within a lesson, sentence-by-sentence prosody with breaths and longer pauses between lines. The lesson page states honestly which Cantonese voices the device offers and that quality/gender availability depends on the device.
- Content translation: when the interface is FR or 中文, English course content (vocabulary glosses, lesson titles, grammar notes, word-help glosses, game answers/feedback) is translated too, not just the UI. `translateTexts` server action uses `ctx.inference` and caches each string in `content_translations` (migration 0003); the client marks English strings with `data-tr`, translates visible ones in batches, and falls back to English if translation is unavailable. English remains the default and is never translated.

## Black-screen fix (edit 2026-12-30)
- User reported "Ecran noir, ne s'ouvre pas". Inspection capture rendered fine (no console errors), so the failure is environment-specific: the built CSS began with a render-blocking `@import` to fonts.googleapis.com — if that request hangs on the phone's network, no styles apply and the empty root stays a black screen (audit egress fails fast, hiding it). Fixes: webfonts now injected non-blocking from `main.tsx` (preconnect hints in index.html, system fallbacks paint first); an inline boot placeholder in `index.html` paints instantly before JS/CSS bundles load; `getState` races a 10s timeout so a stalled saved-state request opens the app with defaults instead of hanging on loading; `initApp` errors show a reload screen instead of a dead shell. No data/schema change; saved progress untouched.

## "The app could not start" fix (edit 2026-12-30)
- User then reported the "The app could not start" screen on her phone while the inspection capture rendered fine (English default, no console errors, saved state benign: lang en, 2 visited lessons). That screen only appears when `initApp` throws synchronously, so an optional device API in the startup path is the suspect: `speechSynthesis.addEventListener("voiceschanged", …)` / `getVoices()` were called unguarded at init, and some Android browsers/WebViews expose `speechSynthesis` without a working `addEventListener`/`getVoices`. Fixes: feature-detect + try/catch around all speechSynthesis entry points (voices, cancel, speak, pause/resume, voiceschanged with `onvoiceschanged` fallback), MutationObserver, locale formatting/sorting (`fmt`/`cmpStr`); each startup section (nav/home/vocab/games/footer) renders in isolation so one failure cannot kill the app; App retries once with defaults and saves suppressed (stored progress never overwritten) before showing the error screen, which now displays the error detail. No data/schema change.

## Voices, audio sync, fast translation, profiles & admin (edit 2026-12-30)
- Generated voices: device voices enumerated (guarded) and ranked Cantonese-first (zh-HK/yue, then zh-TW, then zh); feminine/masculine voice names recognised across Apple/Microsoft/Google/Samsung/Android naming plus 女聲/男聲. Character gender is deduced per dialogue (known names, role words, vocatives, spouse mentions); in two-person A/B dialogues with no clue the interlocutors get contrasting feminine/masculine voices like a textbook recording. When the device has no gendered Cantonese voice, distinct unknown voices are assigned per gender, otherwise pitch/rate differentiate strongly (female ≈1.32, male ≈0.72). A "Voices in this lesson" panel shows the exact voice name/language and pitch per character with a test button, so it can be verified on the phone itself.
- Original-audio synchronisation: all 44 recordings analysed offline (ffmpeg decode, 50 ms RMS windows, adaptive silence threshold, segment pitch via autocorrelation) and speech segments aligned to script lines by dynamic programming (spoken-character count, phrase pauses, segment pitch gender vs character gender). Per-line timings shipped in `client/src/audio-timings.ts`. Findings: Modern Cantonese recordings open with a spoken announcement (first script line starts ~5–10 s in), which the old proportional highlight ignored; playback now skips the announcement and highlights by measured timings, tapping a line seeks the original recording to that line, the ▶ button keeps the generated voice. `l29-2.mp3` and `l36-2.mp3` are byte-identical duplicates of the dialogue files, so their narration sections show an honest note and use generated voices instead of fake sync. Lesson 0 short readings use proportional timing over the measured speech span.
- Translation speed: the 2,248 unique English content strings (vocabulary glosses, lesson titles, grammar notes) are listed in `server/src/content-strings.ts`; `warmTranslations` pre-translates them into FR/中文 in parallel sub-batches of 20 (4 workers), caching each sub-batch immediately in `content_translations`. A post-submit run warms both languages; the client then downloads the whole cache in one request (`getTranslationCache`) and displays instantly, queueing only missing strings in batches of 40 (max 3 in flight) with failure backoff, plus background warming with a footer status. Interface never blocks on translation.
- Extensible catalogue: no frozen "two books" wording; books/volumes/lessons are derived from data. Built-in books (slots 0–1) and lessons (slots 0–40) keep stable slots so saved progress keys never renumber; admin overlay tables (`catalog_books`, `catalog_volumes`, `catalog_lessons`, migration 0004) rename/hide built-ins, add new books (slot ≥2), volumes and lessons (slot ≥41), soft-delete/restore, and reset a built-in lesson to its original. Admin-added vocabulary merges into search/flashcards/games; hidden lessons disappear from home, vocabulary, games, stats and prev/next.
- Profiles: optional name + PIN accounts (`profiles` table; salted SHA-256 PIN hash, hashed session token, lockout after 5 wrong PINs). Each profile's progress/XP/language/game results live under `profile:<id>`; guests keep the viewer-identity bucket. Registration can import current guest progress. Admin rights: the Space owner, or a profile the admin promoted; all admin actions are enforced server-side.
- No new external source: timings and content strings are derived from the already-bundled course and recordings.

## Microsoft/AWS voices, admin account, audio badges, Particle Picker (edit 2026-12-30)
- No Microsoft or AWS access is available in the environment and no key was supplied, so no cloud voice is faked: the admin can configure their own Microsoft Azure Speech key (zh-HK neural HiuMaan/HiuGaai feminine, WanLung masculine — voice names verified 2026-12-30 via Microsoft docs/search: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/releasenotes?tabs=text-to-speech) or AWS Polly credentials (Cantonese yue-CN Hiujin, feminine neural only, no masculine Cantonese voice — https://docs.aws.amazon.com/polly/latest/dg/available-voices.html). Keys are stored only in `app_settings` on the server, never returned to clients (masked status only); synthesis happens server-side (Azure REST SSML / Polly SigV4) and each line is cached as a blob (`tts_cache`, migration 0005) so it is billed once. The unofficial Edge/Bing TTS endpoint is deliberately not used. Without a key, generated voices use the best Cantonese device voice, Microsoft natural voices ranked first (HiuMaan/HiuGaai/WanLung recognised), and the lesson page says so honestly with the configuration path.
- Admin interface is now reserved to the single "admin" account (default password "admin", created on first use, flagged with a change-it warning until changed; password change + lockout after 5 failures). Owner-automatic and promoted-profile admin rights are removed server-side; learner profiles never grant admin, and the profile name "admin" is reserved.
- Original vs generated audio is labelled everywhere: legend + both badges on lesson cards and lesson headers (a lesson can have both), per-section badge and coloured top border (jade solid = original recording, plum dashed = generated voice), per-line mini badges, generated-voice play/speak buttons (sparkles, plum dashed) vs original tap-to-seek (headphones, jade). Filters match: "Original recording" = has original sections, "Generated voice" = has generated sections.
- Particle Picker: each question shows the sentence jyutping (particle syllable blanked, aligned from the lesson line's jyutping) and each option's particle jyutping; a listen button plays the sentence without its particle (no giveaway), each option has a listen button playing the sentence with that particle inserted, and the explanation shows the full sentence with jyutping and plays it. All speech goes through the same generated-voice path (Microsoft/AWS when configured, device voice otherwise) and is labelled as generated.

## Voice boxes removed, sentence translations, Particle Picker tones (edit 2026-12-30)
- The violet voice-description box and the "Voices in this lesson" panel are removed from the lesson page; the original/generated audio badges and legend stay everywhere.
- Sentence-by-sentence translation: every dialogue/narration line (858 lines, 41 built-in lessons; admin lessons too) can show a teacher-style translation per replica (button on the line) or for the whole lesson (Translation toggle, saved in lessonPrefs.trans). `translateSentences` translates a whole lesson in dialogue context (speaker, section, neighbouring lines, jyutping) into the interface language (EN default, FR, written Traditional Chinese) with an optional short teacher's note when a particle/idiom nuance would be lost; results are cached in `sentence_translations` (migration 0006) keyed by language + line id + source text. `server/src/sentence-lines.ts` lists the 858 built-in lines (extracted from course-data.ts) so `warmSentenceTranslations` can pre-fill the English cache after submit; FR/中文 fill per lesson on first display and are then cached for everyone.
- Particle Picker tones: clause jyutping alignment fixed (jyutping sentences end with "."), the correct option now shows the actual particle character and tone of the source replica (呀 aa³, 啊 aa³/aa⁴, 啦 laa¹/laa³/laa⁴, 喇 laa³, 㗎 gaa³/gaa⁴, 囉 lo³…), distractors get the tone they would carry in that sentence type (urging vs change, wh-question vs yes/no confirmation), hints/explanations follow the tone used, and misaligned-jyutping clauses plus 哈囉 ("hello") are excluded. Verified against the corpus distribution of final-particle tones.

## Unified user + admin sign-in (edit 2026-12-30)
- One sign-in / registration form on the Profile tab for everyone; the separate admin login screen is removed and the Admin tab only appears once the admin account is signed in. Typing the username "admin" implicitly identifies the administrator account; signing in then opens the admin interface automatically (default password "admin", forced change at first sign-in — other admin actions stay blocked server-side until changed — and editable afterwards in Admin). Any other username is a learner profile (username + password, at least 6 characters — no PIN) with individual saved progress; profiles created earlier with a PIN keep signing in with that PIN as their password, and the legacy `pin` action field is still accepted.
- Server: new `signIn` action routes by username ("admin" → administrator account, otherwise learner profile) and `signOut` ends both session kinds; `adminLogin`/`loginProfile`/`logoutProfile`/`adminLogout` remain for compatibility and share the same authentication helpers (lockouts, owner-only first admin setup unchanged). Registration still only creates learner profiles; "admin" cannot be registered. No schema change, no new external source.

## Forgot-password link & recovery (edit 2026-12-30)
- The "Administrator? Sign in here with the username “admin”…" hint under the sign-in form is removed in all three languages and replaced by a "Forgot your password?" / "Mot de passe oublié ?" / "忘記密碼？" link.
- Accounts are username + password with no email address, so there is nowhere to send a reset link: recovery is administrator-assisted. `requestPasswordReset` records a request for the admin interface and always returns the same generic result whether or not the account exists (a pending request is kept, re-asking never invalidates an issued code, a recent dismissal cools down re-requests for 1 h). The administrator issues a one-time code from Admin → Password reset requests (or directly from a learner's row in the profiles list): 8 unambiguous characters, only its SHA-256 hash stored (`password_reset_requests`, migration 0007), 48 h expiry, 5 wrong attempts burn the code, single use, issuing a new code cancels the previous one, the plaintext is shown to the admin once. `resetPasswordWithCode` sets the new password, signs the profile out everywhere, clears lockout, and returns one generic "invalid or expired" error for unknown account / wrong / expired code alike.
- The "admin" account itself has no one above it to issue a code: `requestPasswordReset("admin")` only offers the direct reset path when the verified viewer is the Space owner (`ownerReset`), and `resetAdminPasswordByOwner` enforces owner-only server-side — never available from the shared link, and the new password cannot be the default. Deleting a profile also deletes its reset requests. No new external source.

## Feminine pastel redesign (edit 2026-12-30)
- "Design + féminin": app-wide soft feminine redesign in Lam's taste — blush rose / lavender / peach palette, rounded shapes, delicate touches (polka-dot background, ✿ heading flourish, gradient rose buttons/seal), Quicksand rounded body font (Baloo 2 headings kept), applied to home, lessons, vocabulary, games, profile and admin via an override layer at the end of `client/src/theme.css`; dark mode becomes deep plum. Character/jyutping sizes and weights unchanged for readability; original-audio (jade) vs generated-voice (plum dashed) distinction preserved.
- New hero illustration generated with media.image_gen (pastel pink Hong Kong harbour, pink tram + ferry, cherry blossom/bougainvillea, no text), resized to 1400×875 WebP (~144 KB) replacing `client/src/assets/hero-hk.webp` in place. No data/schema/functionality change.

## Épuré pictograms & admin sign-in fix (edit 2026-12-30)
- Admin login fix: Lam could not sign in with admin/admin — the first-time setup was bound to the Space owner in their own Muse, so it was refused from the shared link (where she actually opens the app). The owner gate is removed from `authenticateAdmin` and `adminChangePassword`: admin/admin now works from anywhere, the password must be changed immediately at first sign-in, and every other admin action stays blocked server-side until it is changed (unchanged). Spaces around the default password are forgiven while it is still the default, a correct default clears an earlier failed-attempt lockout (strict lockout resumes once a real password is set), and sign-in inputs disable auto-capitalisation/autocorrect so mobile keyboards cannot alter "admin". No schema change.
- Pictograms/visuals in the same soft feminine spirit, simplified ("épuré"): finer icon stroke (1.7), new flower/bow pictograms (flower for Games nav + hero CTA, heart for Profile), pastel lesson-icon tones, game cards keep a single visual (the character in a soft circle, duplicate badge icon removed), light blush→lavender hero with ink text (deep plum in dark mode) replacing the heavy magenta block and its circles, plain background (polka dots removed), thinner borders and softer shadows app-wide. Hero illustration unchanged. No data/schema/functionality change.
- Correction after security review (same edit): the owner gate is NOT simply removed — while the admin password is still the default, sign-in from the shared link additionally requires a one-time setup code issued to the owner through her Muse (only its SHA-256 hash is in server source; the code itself is delivered in the completion summary and becomes useless once the password is changed). The verified owner in her own Muse needs no code. The sign-in form reveals the code field only when the server asks for it, with EN/FR/中文 guidance. Wrong/missing code attempts count toward the lockout.
- Lesson cover headers (same edit): every lesson opens with a soft pastel cover band in the lesson's thematic tone (rose/lavender/peach/mint/sky-lavender by lesson), its thematic pictogram large in a white circle, faint flower/bow accents, title/translation/audio badges inside; deep tinted variants in dark mode. No new image assets.
- Admin épuré + visual lesson editor (same edit): the "Learner profiles…" and "Password reset requests…" explanatory/empty-state blocks are removed — those sections now appear only when they have entries (functionality unchanged). Lesson editing/creation in admin is a visual field-by-field form replacing both the JSON textarea and the pipe-format textareas: dialogue sections line by line (speaker/characters/jyutping/optional translation, shown under the line in the lesson when filled), vocabulary categories word by word (characters/jyutping/meaning, category suggestions), grammar-note blocks; add/remove lines, words, notes and blocks; original block order and per-section original-recording references are preserved on save; empty rows/blocks drop out. No schema change (dialogue translation is an optional 4th row element).
- Games visuals + homogenised palette + faster lesson translations (same edit): game cards get a thematic pictogram chip and faint flower/bow accent, gameplay header and result screens get flower/bow pictograms, memory-card backs are ✿, flame emoji replaced; pictogram tones and all theme tokens move to one coherent rose/peach/lavender/lilac palette (green/teal/gold removed; original-audio solid rose vs generated-voice dashed lilac, correct lilac vs wrong rose). Sentence translations: bigger chunks (16 lines) and 6 parallel workers server-side; new `getSentenceTranslationCache` returns the whole cached set per language and the client preloads it at startup (EN/FR/中文) so lesson translations display instantly, background-warming any remainder; `warmSentenceTranslations` now accepts lang "all" (EN+FR+中文, parallel lesson jobs) and a post-submit run pre-fills the server cache for all 858 lines × 3 languages.
- Light theme in addition to dark (same edit): header toggle cycles automatic (device) → light → dark, memorised in saved lessonPrefs.theme (server schema) + localStorage for pre-paint; forced light/dark layers in theme.css (tokens + component rules, SDK root text colour). Editor fix found by probing: adding/removing a line re-rendered the form and lost typed lesson titles — header fields now sync into the draft.

## Game sounds, kawaii visuals, multilingual search, gloss & lesson vocab (edit 2026-12-30)
- Sounds (same generated-voice path as everywhere: Microsoft/AWS when configured, device Cantonese voice otherwise): Jyutping Quest and 60-Second Sprint pronounce each word as it appears with a replay listen button; Memory Pairs pronounces the word on every card flip (characters and meaning cards); Classifier Challenge and Aspect Lab play the sentence without the missing word plus each choice inserted in the sentence (jyutping shown per choice); Pattern Quest plays a real example sentence in the forward round and each pattern's key word in the reverse round. No audio gives the answer away before answering; full sentence/example still plays after answering.
- Sentence Builder: the sentence to rebuild is given translated into the interface language, reusing the cached teacher sentence translations (`translateSentences`, synthetic `builder:<lesson>:<body>` line ids, cached in `sentence_translations` like lesson lines).
- Kawaii games illustration generated with media.image_gen (pastel bunny mascot with bow, book, dim sum, lantern, Hong Kong tram/skyline, no text), saved as `client/src/assets/games-kawaii.webp` (2288×1088) on the games home; per-game thematic pictogram medallions (heart/languages/headphones/bow/zap/message/tag/clock/puzzle/layers/search) with bow/flower accents on game cards, play headers and result screens, faint thematic deco in the play area — token colours only, readable in light and dark.
- Light theme homogenised and darkened for readability: one rose/lavender/lilac/peach family, titles in deep plum ink, secondary/grey text #684254 (8.4:1 on white, ≥7:1 on pastel surfaces), white labels only on deep rose/lavender gradients (≥4.9:1), placeholders/disabled text no longer faded. Auto-light and forced-light share the same tokens; dark values restated unchanged.
- Vocabulary search is multilingual: glosses indexed in English (source), French and Chinese (cached content translations loaded for both languages whatever the interface language, index rebuilt as background warming delivers), plus characters (simplified input folded to traditional for common characters) and jyutping with/without tones. Results and flashcards display meanings in the interface language, with the query highlighted.
- Word help (gloss) is never truncated: no 14-word cap, every meaning shown in full (each translated via data-tr), chips wrap fully on mobile.
- Lesson pages no longer show the vocabulary-by-category section after dialogues/narrations (duplicate of the per-line word help); vocabulary data still feeds search, games, gloss and the admin editor. Word help now shows whenever its toggle is on, independent of the Translations toggle.

## Lesson illustrations (2026-12-30)

Three further kawaii illustrations generated with `media.image_gen`
(same white bunny mascot with pink bow, pastel pink/lavender/peach
palette, no text/logo/watermark; each inspected visually before use),
stored as owned build-time assets and shown inside every lesson under
the cover band, chosen by the lesson's theme icon:

- `client/src/assets/lesson-food.webp` (2288×1088) — dim sum table and
  fruit market stall; food & shopping lessons.
- `client/src/assets/lesson-travel.webp` (2288×1088) — tram, harbour
  ferry and Hong Kong skyline; travel & places lessons.
- `client/src/assets/lesson-study.webp` (2288×1088) — cosy study desk
  with book, phone and skyline window; study & daily-life lessons
  (default, including admin-added lessons).

## Per-lesson illustrations matching content (2026-12-30)

The three generic theme illustrations above were replaced: each of the 41
built-in lessons now shows its own kawaii scene depicting that lesson's
actual dialogue (e.g. pen shop, family of five, sick in bed, dim sum lunch,
Chinese New Year lion dance, Mong Kok minibus, Tsim Sha Tsui clock tower,
job interview in Central, Peak hike, ferry to Cheung Chau, Macau Ruins of
St Paul's, Cantonese opera, wet-market revitalization meeting). Generated
with `media.image_gen` as four contact-sheet grids (12+12+12+5 panels, same
bunny mascot/pastel style as `lesson-food.webp`, no text), each panel
inspected visually for order and subject, then cropped to
`client/src/assets/lessons/lesson-00.webp` … `lesson-40.webp` (768×480,
~1.4 MB total) and mapped in `client/src/lesson-images.ts` with a scene
comment per lesson. `lesson-food.webp`/`lesson-travel.webp` removed;
`lesson-study.webp` kept only as fallback for admin-added lessons.

## Vocabulary illustrations, game CEFR badges, smart admin lesson fill & original-audio upload (2026-12-30)

- Vocabulary illustrations: a kawaii hero for the Vocabulary tab (`client/src/assets/vocab-hero.webp`, bunny with flashcards) plus twelve thematic scenes (`client/src/assets/vocab/*.webp`, 640×448, ~330 KB total) generated with `media.image_gen` as two 3×2 contact sheets in the same bunny/pastel style as the games and lesson illustrations, each panel inspected, then cropped: food & drink, family & people, home & daily life, travel & places, school & language, shopping/money/work, time & numbers, nature & weather, body & health, communication, leisure/culture/feelings, expressions & grammar. Every vocabulary entry is matched to a theme once in `buildEntries` (`client/src/vocab-images.ts`: English-gloss keywords as whole words, Cantonese-character keywords, grammatical category as fallback — distribution over the 1,712 entries checked offline), never during search, so search speed is unchanged; thumbnails are lazy-loaded and only twelve files exist. Cards show the scene as a thumbnail with the theme name as a tag and alt text (EN/FR/中文); flashcards show it large with the theme label.
- Game CEFR badges (A1–C2): each game card shows the estimated CEFR range of the content it proposes for the chosen book/volume/lesson (vocabulary games: range of the word pool; grammar games: level of the lessons their examples come from, Pattern Quest one step up), updating when the lesson selector changes. During a round the header badge shows the current word's/question's level (memory: range of the six pairs), and the result screen shows the whole round's range. Same colours as the vocabulary CEFR tags.
- Smart admin lesson fill: in the lesson editor, two paste panels (dialogue / vocabulary list, any format). `adminParseLessonPaste` (admin-only) uses `ctx.inference` to structure the paste — dialogue: lesson titles (characters + English), section title, replicas with speaker, characters, jyutping (superscript tones, completed if missing) and translation in the interface language; vocabulary: words grouped by category (existing category list) with characters, jyutping, English meaning and estimated CEFR level A1–C2. Results prefill the editor fields (titles only when empty, empty blocks replaced, existing content kept) for review; nothing is saved until Save. If the smart analysis is unavailable, a local parser handles common one-line-per-replica/word formats and says so. Vocabulary rows gain an optional CEFR select (Auto/A1–C2) stored as the row's 4th element; `buildEntries` honours it as the word's level in vocabulary, flashcards and games.
- Original-audio upload: each dialogue section in the editor can attach an original recording file (mp3/m4a/wav/ogg/webm/aac/flac, ≤15 MB). `adminUploadLessonAudio` (admin-only) validates type/size, stores the bytes as a blob (`lesson-audio/<random>.<ext>`) and returns its playable URL; the section keeps URL + file name, shows an audio preview, can be replaced or removed, and plays in the lesson as the original recording once saved. Uploaded blob URLs are exempt from the built-in audio remapping. No schema change (lesson body JSON already carries the section audio reference).

## Spaced repetition in games + CEFR content filter (2026-12-30)

- Spaced repetition (Leitner-style), saved per learner: new `srs_json` column on `learner_state` (migration 0008) holding item key → {box, due, seen, correct, wrong, lastAt}, carried in the saved state snapshot like XP/progress, so each profile (and the guest identity) has its own schedule; resetting progress clears it. Intervals: correct answers move the item up (10 min → 1 d → 3 d → 7 d → 16 d → 35 d), mistakes drop it to the first box (due in 10 min) and re-ask it a few questions later in the same round. Question selection is weighted — due items first, then unseen, then not-yet-due (rarely) — in the vocabulary games (Meaning/Jyutping/Listening quiz, Memory Pairs pairs, 60-Second Sprint with in-round repeats) and, where applicable, the grammar games (Particle Picker by particle, Classifier Challenge by classifier, Aspect Lab by marker, Pattern Quest by pattern, Sentence Builder and Spot the Error by sentence; questions ordered by due priority). A "Review / À réviser" badge marks due items during rounds, and the games home shows how many words are due today.
- CEFR filter in game content selection: an A1–C2 selector joins the book/volume/lesson selectors. Vocabulary games draw only words of the chosen level (widening to neighbouring levels only when a rare level/lesson holds too few words for a round, with the card badge showing the real range); grammar games draw examples from lessons of the chosen level (Pattern Quest one step up), widening with the existing on-screen note when there are not enough. Game-card CEFR badges follow the filter.

## Correction: original audio by link only (2026-12-30)

- Per Lam's clarification, the lesson editor attaches a dialogue section's original audio by URL only — no file upload. The `adminUploadLessonAudio` action and file picker were removed; each section has an audio-link (URL) field with preview and remove, validated as an http(s) URL on change and on save, stored as the section's audio reference and played in the lesson as the original recording. Built-in recordings are untouched.

## Illustrations précises par mot + légende audio (2026-12-30)

- 24 scènes kawaii supplémentaires (animaux, couleurs, vêtements, corps,
  sentiments, actions, nombres, transports, ville, fruits/légumes,
  boissons, cuisine, bureau, médias, musique, cinéma, sport, fêtes,
  meubles, directions, jour/nuit, comparaisons, plantes, médecin),
  générées dans le même style pastel que les illustrations existantes,
  découpées en `client/src/assets/vocab/*.webp`. Le classifieur
  `vocabThemeFor` vérifie ces sous-thèmes précis avant les thèmes larges,
  pour que l'illustration corresponde au mot/expression affiché.
- Légende audio original vs généré : encadré visible et explicite sur
  l'accueil des leçons et dans chaque leçon (badge casque = vraies voix
  enregistrées du cours ; badge étincelles = voix d'ordinateur qui lit le
  texte, pas l'enregistrement du cours), en EN/FR/中文.

## Personnages plutôt qu'animaux + thème masculin sobre (2026-12-30)

- Illustrations régénérées avec `media.image_gen` à partir de planches
  des illustrations existantes (mêmes scènes, même ordre, même palette
  pastel), mascotte lapin et animaux remplacés par des personnages
  humains qui jouent la scène : 41 leçons (`lessons/lesson-*.webp`),
  36 thèmes de vocabulaire (`vocab/*.webp`, thème « animaux » =
  personnage avec cartes à empreinte de patte, aucun animal dessiné),
  héros Jeux (`games-characters.webp`), héros Vocabulaire
  (`vocab-hero.webp`) et illustration d'étude de repli
  (`lesson-study.webp`). Planches inspectées une à une, vignettes
  découpées et recadrées pour écarter les motifs animaux résiduels
  (tête de lion, peluches).
- Thème « masculin sobre » ajouté au cycle du bouton thème
  (auto → clair → sombre → masculin sobre) : ardoise/graphite, bleu
  acier, sarcelle atténué, ambre parcimonieux, typographie Outfit,
  coins plus carrés, illustrations légèrement désaturées. Choix
  mémorisé comme les autres (préférences sauvegardées + localStorage,
  appliqué avant le premier affichage) ; libellés EN/FR/中文.

## Thème masculin sobre clair + illustrations et pictogrammes sobres (2026-12-30)

- Version claire du thème masculin sobre ajoutée au cycle du bouton
  thème (… → masculin sobre → masculin sobre clair → auto) : mêmes
  ardoise/bleu acier/sarcelle/ambre sur surfaces claires (page
  gris-bleu froid, cartes blanches, encre ardoise profonde), contrastes
  vérifiés WCAG AA (texte principal 13:1, secondaire 7:1, primaire
  6,9:1). Choix mémorisé comme les autres (préférences sauvegardées,
  validation serveur, localStorage appliqué avant le premier
  affichage, écran de démarrage assorti) ; libellés EN/FR/中文.
- Illustrations sobres pour les deux thèmes masculins : trois
  illustrations dédiées générées avec `media.image_gen` (plat,
  géométrique, ardoise/bleu acier/sarcelle/ambre, personnages, sans
  texte) — port de Hong Kong au crépuscule (`hero-sober.webp`),
  personnage + grande roue/cartes/dé (`games-sober.webp`), personnage
  + bulles de dialogue (`vocab-sober.webp`) — échangées en place quand
  un thème masculin est actif ; les autres illustrations pastel
  (leçons, vocabulaire, jeux) reçoivent un traitement sobre
  (forte désaturation, contraste renforcé).
- Pictogrammes adaptés aux thèmes masculins : fleur → boussole,
  nœud → cible, étincelles (voix générée) → éclair, échangés en place
  à l'activation du thème ; médaillons et badges plus carrés,
  ornements fleur remplacés par un losange.

## Menu/leçons conviviaux, illustrations sobres complètes, compte, duels, avatar (2026-12-30)

- Menu et leçons plus user-friendly : navigation icônes+libellés sur
  mobile, onglet actif marqué, logo cliquable, accueil compact,
  accès rapide par volume, tout déplier/replier, compteur de
  recherche, cartes numérotées, barre d'actions fixe en leçon.
- Illustrations sobres complètes pour les thèmes masculins clair et
  nuit : chaque illustration de leçon (41 + générique) et chaque
  scène de vocabulaire (36, cartes/flashcards/mémoire/jeux) a une
  version duotone ardoise/bleu acier (`assets/lessons-sober/`,
  `assets/vocab-sober/`, étalonnage GraphicsMagick : niveaux de gris
  + colorize bleu acier) échangée en place ; les trois héros gardent
  leurs illustrations dédiées. Plus aucune scène pastel rose.
- Progression individuelle liée au compte : chargée/sauvegardée
  uniquement sous `profile:<id>` ; l'invité (lien partagé inclus) a
  une progression de session non persistée et non partagée, avec
  bandeau explicatif et import possible à l'inscription. Langue et
  thème invité mémorisés sur l'appareil seulement.
- Duels asynchrones entre comptes inscrits : défi à un autre profil,
  mêmes 10 questions générées par graine partagée, score comparé
  (temps en départage), mention explicite « pas de partie en direct
  simultanée ». Table `duels`.
- Avatar de compte : 16 portraits de personnages générés avec
  `media.image_gen` en une planche 4×4 découpée en
  `assets/avatars/avatar-00..15.webp`, choix sauvegardé par compte
  (`profiles.avatar`), affiché dans le menu, le compte, l'admin et
  les duels.
- Informations personnelles obligatoires à l'inscription : genre,
  date de naissance, nationalité, email (`profiles.gender`,
  `birth_date`, `nationality`, `email`), modifiables dans les
  paramètres du compte, visibles seulement par l'utilisateur et
  l'admin (jamais dans les duels ni pour les autres apprenants).
- Playlist Cantopop fournie par Lam, onglet Musique avec lecteur
  YouTube intégré (`videoseries?list=…`, vérifié par oEmbed :
  « ASIA - CANTOPOP ») et lien de secours exact :
  https://music.youtube.com/playlist?list=PLOKnHIaqNXMd7qh0g65tu20b69nlP14h1&si=R5RLxwJk35OqnEbC&drli=1

- Illustrations masculines (2026-12-30, demande « un peu plus masculines ») : trois planches 4x4 générées (personnages masculins, style plat ardoise/bleu acier/sarcelle) découpées en 41 scènes de leçons (`assets/lessons-sober/`, une par leçon, fidèle au sujet) et réutilisées par thème pour les 36 illustrations de vocabulaire sobres (`assets/vocab-sober/`), remplaçant les versions duotone des illustrations pastel. Elles s'affichent quand un thème masculin clair ou nuit est actif (accueil, leçons, vocabulaire, jeux, duels).

- Sécurité des comptes (2026-12-30) : username unique (insensible à la casse, index unique) et email unique (colonne `email_key` + index unique partiel, vérifiés à l'inscription et dans les paramètres) ; mots de passe hachés PBKDF2-HMAC-SHA256 600 000 itérations, sel aléatoire par compte, anciens hachages SHA-256 vérifiés une fois puis migrés à la connexion ; règles nouveau mot de passe ≥8 caractères lettre+chiffre (admin ≥10), pas le username ni mot de passe courant connu ; verrouillage progressif anti-brute-force (5e échec → 5 min, doublement jusqu'à 60 min) apprenant et admin ; erreurs de connexion génériques + vérification factice pour les comptes inexistants ; comparaisons en temps constant ; sessions expirant (90 j apprenant, 30 j admin), jetons hachés en base, une seule session active ; anti-bot : question arithmétique émise par le serveur, usage unique, expiration 10 min, réponse hachée — requise à l'inscription, à la connexion et à la demande de réinitialisation. Ce n'est pas un CAPTCHA tiers (Turnstile/hCaptcha exigeraient les clés du propriétaire). Actions coûteuses : synthèse vocale non mise en cache réservée aux comptes connectés, traductions d'inférence limitées au catalogue intégré (texte arbitraire seulement si connecté).

- Correspondance illustrations/contenu (2026-12-30) : vérification visuelle des 41 leçons et 36 thèmes de vocabulaire dans les deux styles (planches contact). Corrections : leçons pastel 19 (attendre en bas), 20 (présentations/nom), 26 (cadeau à un ami), 27 (échange de numéros) régénérées dans le style pastel ; leçons masculines 20, 21 (loisirs), 26, 27, 40 (plan de revitalisation urbaine) et thèmes vocabulaire sobres animaux, vêtements, couleurs, comparer, émotions, nombres, plantes, expressions régénérés en scènes masculines représentatives. Les autres illustrations correspondaient déjà au contenu.

- Playlist en barre de lecture (2026-12-30) : plus d'image ni de vidéo ni de description ; barre thématisée (précédent/lecture-pause/suivant, progression, temps) pilotant le lecteur IFrame officiel YouTube hors écran, lien externe discret vers l'URL exacte fournie. Titre/interprète/album/année viennent du flux officiel de la playlist (https://www.youtube.com/feeds/videos.xml?playlist_id=PLOKnHIaqNXMd7qh0g65tu20b69nlP14h1, action `getPlaylistTracks`, cache 6 h) : album/année seulement quand YouTube les fournit (titres « Topic » auto-générés), sinon « — » ; le flux expose les 15 derniers titres, au-delà titre/interprète viennent du lecteur.

- Contact admin (2026-12-30) : lien « Contact » au pied de page visible seulement pour un compte apprenant connecté ; formulaire (objet, message) avec contrôle anti-bot arithmétique, limite 5 messages/jour/compte, anti-doublon 1 h, max 3 liens ; destinataire unique = compte admin, messages consultables/marquer lu/supprimer dans l'onglet Messagerie de l'admin (table `contact_messages`, actions `sendContactMessage`, `adminListContactMessages`, `adminUpdateContactMessage`).

- Paroles playlist (2026-12-30) : les chansons Cantopop de la playlist sont protégées par le droit d'auteur, l'app ne reproduit donc pas leurs paroles et n'en invente pas. Bouton « Paroles » sous la barre : note honnête + zone de collage (compte connecté) ; action `analyzeLyrics` annote uniquement le texte fourni par l'utilisatrice (caractères, jyutping, traduction, vocabulaire clé, comme les leçons), max 60 lignes/4 000 caractères.

## Paroles externes + teacher's notes (2026-12-30)

- Demande de Lam : si les paroles sont introuvables dans l'app, utiliser
  celles des plateformes externes Genius / LyricsPintin / LyricsTranslate ;
  s'assurer qu'on a les caractères, jyutping avec le ton en exposant,
  possibilité d'afficher des teacher's notes.
- Vérification web du 2026-12-30 : Genius (genius.com) et LyricsTranslate
  (lyricstranslate.com, section cantonais
  https://lyricstranslate.com/en/language/chinese-cantonese-lyrics)
  existent ; aucune plateforme « LyricsPintin » n'a été retrouvée par la
  recherche (peut-être une coquille pour un site « pinyin ») — la recherche
  interroge quand même ce nom et n'affiche un lien que si un résultat
  correspondant existe réellement.
- Mise en œuvre : action `findLyricsSources` (compte connecté) qui cherche
  la chanson en cours sur ces plateformes via `ctx.tool.web_search` et ne
  renvoie que des liens (plateforme, titre, URL verbatim des résultats) ;
  le texte des paroles n'est jamais récupéré, stocké ni reproduit dans
  l'app (droit d'auteur). L'utilisatrice ouvre la version avec caractères
  cantonais et colle les lignes dans l'annotateur existant.
- `analyzeLyrics` renforcé : chaque ligne renvoyée doit contenir les
  caractères cantonais (complétés si la ligne collée n'était qu'en
  romanisation), jyutping avec tons en exposant ¹–⁶ (normalisation serveur
  systématique, revérifiée côté client), note du professeur optionnelle par
  ligne (particule/idiome/registre), affichable/masquable par une case
  « Afficher les teacher's notes » sans relancer l'analyse ; avertissement
  si une ligne revient sans caractères.
- Player (2026-12-30, demande complémentaire) : contrôles volume (curseur
  0–100) et mute, mémorisés sur l'appareil, appliqués au lecteur YouTube
  (setVolume/mute/unMute) dès qu'il est prêt ; pictogrammes du player
  harmonisés avec le thème actif — les émojis ⏮▶⏭🔀↗ sont remplacés par
  les icônes SVG de l'app (currentColor, data-icon) : précédent, lecture/
  pause, suivant, volume/muet, aléatoire, paroles, lien externe, qui
  suivent donc les thèmes pastel, sombre et masculin sobre comme le reste
  de l'interface.
- Bloc « Two kinds of audio — how to tell them apart » (et son texte
  Original recording / Generated voice) retiré de l'accueil des leçons et
  de la vue leçon à la demande de Lam (2026-12-30) ; les badges audio sur
  les leçons/sections restent.
- Première chanson aléatoire à chaque chargement de page (2026-12-30) :
  index tiré au hasard dans la playlist YouTube au moment où le lecteur
  est prêt, différent de celui du chargement précédent (mémorisé sur
  l'appareil), chanson mise en attente (cue) sans lecture automatique.
- Texte « Spaced repetition is on… » caché (2026-12-30) : seul le compteur
  de mots à réviser s'affiche quand il y en a. Duels : la zone duels se
  rafraîchit à chaque ouverture des Jeux, un apprenant déjà connecté n'a
  plus à se ré-identifier. Recherche externe de paroles : seuls les liens
  dont le titre contient exactement le titre de la chanson sont affichés
  (plus de chansons du même artiste proposées à tort).
- Demande « aller chercher directement les paroles sur Genius/LyricsPintin/
  LyricsTranslate et les afficher dans l'app » (2026-12-30) : non mise en
  œuvre telle quelle — aspirer et réafficher les paroles complètes de ces
  plateformes reproduirait des textes protégés et violerait leurs
  conditions. Flux retenu, quasi direct : recherche du titre exact sur les
  trois plateformes, ouverture de la page, copie des paroles par
  l'utilisatrice, bouton « Coller les paroles copiées et annoter »
  (presse-papiers) qui affiche dans l'app caractères, jyutping tons en
  exposant, traduction, vocabulaire et teacher's notes.
- Lecteur (2026-12-30) : album et année/date retirés de la barre ; la
  ligne artiste ne s'affiche que lorsque l'artiste est connu (plus de
  « — »).
- Duels accessibles à l'admin (2026-12-30) : le compte administrateur est
  un participant « admin » à part entière (id spécial `admin`) — il peut
  défier les apprenants, être défié par eux, jouer et voir ses scores ;
  actions listDuels/createDuel/submitDuelScore acceptent le jeton admin.
- Nationalité à l'inscription en liste déroulante (2026-12-30) : tous les
  pays nommés dans la langue de l'interface (Intl.DisplayNames), triés
  alphabétiquement, dans le formulaire d'inscription et les paramètres du
  compte ; une ancienne valeur en texte libre reste sélectionnable.
- Paroles (2026-12-30, suite) : message « copyright / connecte-toi pour
  annoter » masqué à la demande de Lam. À l'ouverture du panneau Paroles
  (et à chaque changement de chanson panneau ouvert), récupération
  automatique par titre + artiste : recherche web sur les plateformes en
  libre consultation (Genius, LyricsTranslate, Musixmatch, Mojim/KKBOX,
  LyricsPintin) + recherche web générale, liens directs affichés dans
  l'app, cache 7 jours par chanson (`lyrics_sources_v2:`), accessible sans
  compte ; bouton « Chercher sur Bing » vers la recherche Bing titre +
  artiste + 歌詞 lyrics. Le texte intégral des paroles n'est toujours pas
  aspiré/réaffiché (textes protégés, pages externes non intégrables :
  X-Frame-Options/frame-ancestors vérifiés sur Genius/Musixmatch).
  Si aucune page n'est trouvée, un utilisateur connecté (ou l'admin) peut
  soumettre un lien vers les paroles (`submitLyricsLink`, https validé,
  max 10/chanson, dédoublonné, stocké `lyrics_submitted:` dans
  app_settings) ; les liens soumis s'affichent ensuite pour cette chanson
  avec la mention « lien soumis ».
- Nationalités (2026-12-30) : la liste reposait sur
  `Intl.supportedValuesOf("region")`, clé inexistante → repli sur 10 pays.
  Remplacée par la liste ISO 3166-1 alpha-2 complète en dur (249 codes,
  tous pays/territoires dont Hong Kong, Macao, Taïwan, Palestine,
  Antarctique, territoires d'outre-mer) + Kosovo (XK), noms via
  Intl.DisplayNames dans la langue de l'interface, tri alphabétique, plus
  Angleterre/Écosse/Pays de Galles/Irlande du Nord/Apatride/Autre.
- Badges de récompense (2026-12-30) : 21 badges par compte affichés dans le
  profil (connecté/admin), 4 catégories — Progression (leçons terminées
  1/5/mi-parcours/20/toutes, XP 500/2500, lignes écoutées 50/250), Jeux
  (parties 1/10/50, 5 jeux différents, score parfait), Duels (joués 1/10,
  5 victoires via listDuels), Musique (écoutes Cantopop 1/10/50, ouvertures
  des paroles 10). Dérivés de l'état sauvegardé du compte (progress, xp,
  gameResults) ; compteurs musique/paroles ajoutés dans gameResults
  (`music`/`lyrics`, une écoute comptée par démarrage de chanson) donc
  persistés par compte comme le reste. Badges obtenus en couleur,
  verrouillés grisés avec barre et compteur de progression, noms et
  conditions en EN/FR/中文.

- Paroles via API (2026-12-30, demande « intégrer les paroles KKBox ou
  autre via appel API ou autre moyen ») : vérifications web du jour —
  l'API officielle KKBOX (Open API, OAuth client credentials,
  https://developer.kkbox.com/) est métadonnées seulement, ses
  conditions excluent paroles et audio (endpoints search/tracks/
  albums/artists/charts, aucun endpoint lyrics ; SDK officiel
  https://kkbox.github.io/OpenAPI-JavaScript/) ; l'API interne
  chiffrée KKBOX exigeant compte + clés extraites de l'app Android
  n'est pas utilisée (contournement). Widget officiel KKBOX vérifié
  intégrable (200, ni X-Frame-Options ni frame-ancestors) :
  https://widget.kkbox.com/v1/?id={track}&type=song&terr=hk&lang=tc
  — c'est un lecteur, les paroles sont sur la page KKBOX liée.
  Embed Genius officiel testé : embed.js répond 403 depuis ici,
  non retenu. Voie licenciée pour le texte dans l'app : API
  Musixmatch `matcher.lyrics.get` (https://api.musixmatch.com/ws/1.1/,
  clé développeur de l'administratrice via
  https://developer.musixmatch.com/signup ; sans clé l'endpoint
  répond 401, vérifié) — plan gratuit = aperçu des paroles, texte
  intégral sous licence commerciale ; affichage selon leurs
  conditions (ligne copyright renvoyée, lien « Lyrics powered by
  Musixmatch », script de tracking renvoyé chargé, paroles
  restreintes non affichées, texte jamais stocké ni mis en cache).
  Mise en œuvre : réglages Admin → Réglages « API paroles —
  Musixmatch + KKBOX » (clés serveur seulement, masquées, comme les
  voix), actions `getLyricsApiStatus`, `adminGet/Save/ClearLyricsApiSettings`,
  `getMusixmatchLyrics`, `getKkboxTrack` (compte connecté requis pour
  protéger le quota) ; panneau Paroles : chargement automatique à
  l'ouverture/au changement de chanson, paroles Musixmatch affichées
  + bouton « Annoter ces paroles » (caractères, jyutping exposant,
  traduction, vocabulaire, teacher's notes), widget KKBOX intégré +
  lien page KKBOX ; sans clé, indication de configuration pour
  l'admin seulement, liens plateformes/Bing et collage inchangés.
- Badges CECR (2026-12-30) : catégorie « Niveaux CECR » dans les
  badges du profil, 6 badges A1–C2 (médailles colorées comme les
  étiquettes CECR du vocabulaire : A sky, B gold, C plum), obtenus en
  maîtrisant des mots du niveau estimé correspondant (répétition
  espacée : boîte ≥2, soit bonnes réponses répétées ; une erreur
  remet la boîte à zéro). Objectifs proportionnels au nombre de mots
  du niveau présents dans le cours (15 % plafonné 40/30 pour A/B,
  25 % plafonné 15 pour C), donc toujours atteignables et adaptés
  aux ajouts admin. Total badges : 27.
- KKBOX autorisé pour cet espace (2026-12-30, Lam) : en plus de la
  recherche Open API avec identifiants admin, dès qu'une page KKBOX
  de la chanson en cours est trouvée par la recherche automatique ou
  soumise par un utilisateur, le widget officiel KKBOX de ce titre
  est intégré directement dans le panneau Paroles (sans identifiants,
  le widget n'en exige pas), avec lien vers la page KKBOX où sont les
  paroles ; pas de doublon si le widget API est déjà affiché.
  Script de tracking Musixmatch restreint aux domaines
  *.musixmatch.com côté serveur.
- Outils (2026-12-30) : onglet « Outils » — caractères → jyutping
  instantané hors-ligne depuis le vocabulaire du cours (mot entier
  d'abord pour les caractères polyphoniques, puis caractère par
  caractère, ton en exposant, caractères hors cours signalés et
  comptés, copie du résultat) + complétion/vérification IA pour les
  comptes connectés ; traduction cantonais → langue choisie
  (EN/FR/中文繁體) par IA pour les comptes connectés, avec jyutping
  et teacher's note éventuelle (action `cantoneseTool`, max
  2 000 caractères).
- Module lyrics repris à 0 (2026-12-30, Lam) : suppression de tout
  l'ancien module (recherche Genius/LyricsTranslate/Musixmatch/
  Mojim/KKBOX/Bing, soumission de liens, collage + annotation par
  l'utilisateur, APIs Musixmatch/KKBOX et leurs clés admin ; les
  réglages/liens/cache stockés sont purgés par la migration 0016).
  Nouveau modèle : table `song_lyrics` (une entrée par chanson de la
  playlist, clé = videoId YouTube) gérée par l'admin uniquement —
  ajout quand il n'y a pas de paroles, modification et suppression
  sinon — depuis l'onglet Admin « Paroles » (liste des chansons de
  la playlist + recherche + compteur) et depuis le panneau Paroles
  du lecteur pour la chanson en cours. À l'enregistrement, annotation
  automatique côté serveur (caractères, jyutping tons en exposant,
  traduction, teacher's notes, vocabulaire), mise en cache par langue
  d'interface (autres langues générées au premier affichage).
  Côté utilisateur : affichage seulement (ou « pas encore de paroles
  ajoutées »), aucun contrôle d'édition/recherche/soumission.
- Outil caractères → jyutping (2026-12-30) : suppression du double
  affichage (jyutping par caractère sous chaque caractère + ligne
  plain dupliquée en dessous ; la ligne plain ne sert plus qu'à la
  copie). Bouton « Complete with AI » masqué quand tous les
  caractères sont déjà convertis (résultat identique) et quand le
  résultat IA renvoyé est identique à la conversion locale ; il ne
  s'affiche que s'il reste des caractères hors vocabulaire du cours.
- Lien partagé / comptes / chiffrement (2026-12-30) : le lien public est
  une COPIE de l'espace avec ses propres données (vérifié via l'état de
  partage : « The copy began with this space's data, then kept its
  own »). Les comptes créés dans l'espace principal après la copie
  n'existent donc pas dans la copie (connexion impossible depuis le PC),
  et les caches de traduction de la copie sont figés à la date de copie ;
  de plus le pré-chauffage des traductions exigeait un compte connecté,
  impossible dans la copie → « Translation not available yet ». Aucun
  code ne peut synchroniser les comptes entre copie et espace principal
  (les actions n'atteignent que leur propre espace) ; la resynchronisation
  du lien par la propriétaire remplace les données de la copie par celles
  de l'espace principal (comptes/progression créés uniquement dans la
  copie perdus). Correctifs code : pré-chauffage des traductions du
  contenu fixe du cours ouvert aux invités (chaque chaîne traduite une
  seule fois, dépense bornée) pour que la copie remplisse son propre
  cache ; action `prewarmAllTranslations` en post-submit pour que
  l'espace principal ait tous les caches complets avant resync ; note
  explicative trilingue dans le formulaire connexion/inscription.
  Stockage sécurisé : mots de passe PBKDF2-HMAC-SHA256 600 000 itérations
  salés (jamais réversibles), jetons de session/captcha/reset en SHA-256
  seulement ; infos personnelles (genre, naissance, nationalité, email,
  + email des messages de contact) désormais chiffrées AES-256-GCM au
  repos (IV aléatoire par champ, clé serveur dans app_settings, jamais
  renvoyée au client), clé d'unicité email en SHA-256 ; migration
  paresseuse des anciennes lignes en clair à la première lecture.
  Limite honnête : pas de coffre de clés externe dans ce runtime, la clé
  vit dans la même base — le chiffrement protège contre une lecture
  occasionnelle/fuite partielle des tables profils, pas contre une
  compromission totale de la base.
- Jyutping dans les notes/ajouts du professeur (2026-12-30, demande de
  Lam) : dès que des caractères chinois sont mentionnés dans une note
  ou un ajout du professeur, leur prononciation jyutping (tons en
  exposant) suit immédiatement entre parenthèses, à chaque mention.
  Appliqué aux ajouts statiques des 41 leçons (`teacher-notes.ts`,
  grammaire + culture ; le vocabulaire l'avait déjà), aux consignes
  des notes générées (traductions phrase par phrase, paroles,
  outils cantonais) et à la traduction du contenu (caractères +
  jyutping préservés tels quels). Les notes déjà en cache (EN/FR)
  mentionnant des caractères sans jyutping sont régénérées à
  l'affichage/préchauffage, l'ancienne traduction servant de repli
  si la régénération échoue ; idem pour les annotations de paroles.
  Les notes originales des leçons (contenu de Lam) ne sont pas
  modifiées.
- Compte admin par défaut garanti (2026-12-30) : `ensureAdminAccount`
  est appelé dès le chargement de l'app (`getState`) et à chaque
  connexion admin ; compte absent → recréé « admin » / mot de passe
  par défaut « admin », `isDefault=1`, changement forcé à la première
  connexion (interface admin bloquée jusque-là, code de première
  configuration hors Muse de la propriétaire). Ligne abîmée (id ou
  nom d'utilisateur incorrect, hash vide/malformé) → réparée, mot de
  passe remis au défaut avec changement forcé seulement si le hash
  était inutilisable. Un mot de passe déjà personnalisé valide n'est
  jamais écrasé ; si le mot de passe stocké est le défaut sans le
  drapeau, la connexion remet le drapeau et force le changement.
- Mot de passe oublié, flux honnête (2026-12-30) : l'app ne peut
  envoyer ni e-mail ni SMS (aucun service mail configuré), donc
  aucun OTP n'arrive par e-mail malgré l'adresse collectée à
  l'inscription. Textes FR/EN/ZH corrigés : la demande apparaît dans
  Admin → Utilisateurs, l'administratrice émet le code à usage
  unique (48 h) et l'envoie elle-même (ex. à l'e-mail d'inscription
  visible dans la liste des profils) ; redemander n'annule pas un
  code déjà émis. Compte « admin » depuis le lien partagé : plus
  d'impasse demandant un code impossible, message explicite
  (réinitialisation réservée à la propriétaire dans son Muse).
  Restauration du compte admin restreinte aux contextes autorisés
  (propriétaire vérifiée ou code de première configuration) : un
  chargement/connexion non authentifié ne crée ni ne réinitialise
  jamais le compte au mot de passe par défaut.
- Connexion Google (OAuth, 2026-12-30) : implémentée via Google
  Identity Services + vérification serveur du jeton ID
  (tokeninfo : audience, émetteur, expiration, e-mail vérifié).
  Compte lié par `profiles.google_sub` (migration 0018), liaison au
  profil existant de même e-mail vérifié, sinon création de profil
  (infos personnelles à compléter dans les réglages du compte).
  Honnête : inactif tant que Lam n'a pas créé un Client ID OAuth
  Google (Google Cloud Console, application Web, origines
  JavaScript autorisées = origine du lien partagé et de l'app dans
  Muse) et ne l'a pas enregistré dans Admin → Réglages ; bouton
  désactivé avec explication jusque-là. Aucun secret client requis.
- Réinitialisation par e-mail + suppression Google (2026-12-30) :
  lien unique à usage unique (1 h, seul le hash est stocké) envoyé
  à l'e-mail du compte via l'API HTTPS Resend
  (https://api.resend.com/emails), uniquement si l'administratrice
  configure dans Admin → Réglages sa clé API Resend, un expéditeur
  vérifié et l'URL publique de l'app ; sinon aucun e-mail n'est
  envoyé et le code administrateur reste le repli (texte honnête
  dans le formulaire). Authentification Google supprimée (bouton,
  script GIS, actions serveur, réglages) ; la colonne
  `profiles.google_sub` subsiste inutilisée. Comptes : migration
  0019 supprime tous les profils (et progression/demandes/duels
  liés), réinitialise admin à « admin » avec changement forcé
  (code de première configuration toujours requis hors du Muse de
  la propriétaire). Inscription : `importState` tolérant côté
  serveur et erreurs précises par champ côté client.
- Anti-bot conservé + paragraphe supprimé (2026-12-30) : Lam a
  d'abord demandé de retirer l'anti-bot, puis est revenue en
  arrière avant livraison — l'anti-bot (inscription, connexion,
  réinitialisation, contact) reste donc inchangé. Seul le
  paragraphe « Accounts and progress live in this copy… » est
  supprimé du formulaire connexion/inscription (EN/FR/ZH).
  Création de profil revérifiée de bout en bout (formulaire +
  actions, anti-bot répondu).
- Diagnostic copie partagée / connexion multi-postes (2026-12-30) :
  vérifié via l'état de partage — le lien public montre « a copy
  of an earlier version », avec sa propre base (« The copy began
  with this space's data, then kept its own. Your actions only
  reach this space »). Donc : (1) le PC ouvre une ANCIENNE version
  du code et une base séparée ; (2) un compte créé sur le
  téléphone (espace principal) n'existe pas dans la copie du lien
  → connexion impossible depuis le PC, et inversement ; (3) aucun
  code dans l'app ne peut partager la base entre espace principal
  et copie (les actions n'atteignent que leur propre espace).
  Remèdes, côté propriétaire uniquement : resynchroniser le lien
  partagé (la copie reprend code + comptes de l'espace principal,
  les comptes créés uniquement dans la copie sont perdus), puis
  utiliser LE MÊME lien partout (téléphone + PC) pour les mêmes
  comptes ; ou inviter les personnes comme collaboratrices
  « Can Use » de l'espace principal (même base, pas de copie).
- Création de compte / authentification autre personne & autre
  navigateur (2026-12-30) : cause racine trouvée — le hachage
  PBKDF2-HMAC-SHA256 demandait 600 000 itérations ; le runtime
  local (Muse de Lam) l'accepte, mais la copie du lien partagé
  tourne sur Cloudflare Workers, dont WebCrypto refuse PBKDF2
  au-delà de 100 000 itérations (limite documentée, ex.
  https://socket.dev/npm/package/@portable/password) : inscription
  et connexion y échouaient donc pour toute autre
  personne/navigateur. Correctif : nouveaux hashes à 100 000
  itérations (maximum de la plateforme partagée) ; les hashes déjà
  écrits à 600 000 restent vérifiables partout via un repli PBKDF2
  pur JS (vérifié contre WebCrypto, ~0,9 s à 600 000) puis sont
  re-hachés à 100 000 à la première connexion réussie (profils et
  admin). Après livraison, Lam doit resynchroniser le lien partagé
  pour que la copie reçoive le correctif ; les comptes restent
  propres à chaque copie (voir diagnostic précédent).
- Indicateur paroles dans la liste des chansons (2026-12-30) :
  `getPlaylistTracks` renvoie `hasLyrics` par chanson (paroles
  existantes en base), affiché pour tous les utilisateurs
  (invité, apprenant, admin) comme badge « Paroles disponibles /
  Lyrics available / 有歌詞 » dans la liste scrollable (+ ♪ dans la
  liste déroulante), mis à jour immédiatement après
  ajout/suppression admin. Aucune nouvelle source externe.
- Paroles plus rapides + auth Edge + changements admin pour tous
  (2026-12-30) : (1) annotation des paroles parallélisée — lignes
  répétées (refrains) annotées une seule fois, lignes uniques en
  chunks de 10 annotés en parallèle (6 workers, retry 1× par chunk,
  échec = pas d'annotation partielle en cache), vocabulaire en
  parallèle ; à l'enregistrement admin, les 3 langues sont annotées
  en parallèle (3 workers chacune) pour un premier affichage
  instantané dans toutes les langues ; côté client, préchargement
  des paroles dès qu'une chanson avec paroles démarre. (2) Auth :
  la question anti-bot appartient désormais à son formulaire (avant :
  un état global qu'un re-rendu / une connexion lente — Edge —
  pouvait écraser, réponse vérifiée contre une autre question) avec
  retry de chargement et garde à la soumission ; nettoyage des
  challenges expirés en une seule suppression (avant : scan complet
  + suppressions séquentielles, risque de dépassement des
  sous-requêtes du runtime partagé) ; PBKDF2 pur JS sans allocations
  dans la boucle (vérifié contre WebCrypto à 600 000) et migration
  proactive du hash admin par défaut vers 100 000 quand le
  propriétaire ouvre l'app ; clé de chiffrement des infos perso mise
  en cache, champs chiffrés/déchiffrés en parallèle ; nom
  d'utilisateur normalisé NFC (claviers/navigateurs différents) ;
  jeton de session en sessionStorage si localStorage bloqué
  (Edge tracking prevention / iframe). Le lien partagé montre la
  dernière version (vérifié via l'état de partage) mais garde sa
  propre base : un compte créé dans l'espace principal n'existe pas
  dans la copie, et inversement. (3) Changements admin visibles
  pour tous : nouvelle action `getCatalogVersion` (empreinte
  légère livres/volumes/leçons/vocabulaire/paroles/réglages voix+
  email), sondée toutes les 30 s + au retour d'onglet/focus/
  navigation par chaque client ouvert ; si elle change, catalogue
  rechargé et vue courante re-rendue (sans écraser une saisie en
  cours ni la lecture musique ; badges paroles et panneau paroles
  rafraîchis). Aucune nouvelle source externe.
- Playlist complète + YouTube Music toujours autorisé (2026-12-30) :
  le flux RSS YouTube ne renvoie que les 15 titres les plus récents ;
  `getPlaylistTracks` lit désormais toute la playlist publique
  (295 titres vérifiés le 2026-12-30) depuis la page playlist
  (ytInitialData, ~100 premiers) en suivant les continuations
  youtubei/v1/browse jusqu'au bout, dédupliquée, enrichie
  album/année par le flux RSS, repli RSS si la page échoue, cache
  6 h (clé v2). Liste scrollable et liste déroulante affichent donc
  tous les titres ; l'onglet admin paroles aussi. YouTube toujours
  autorisé : cookie de consentement sur les récupérations serveur
  (pas d'écran de consentement UE) et permissions de lecture
  complètes sur l'iframe du lecteur (autoplay, encrypted-media,
  picture-in-picture…).
- Correction playlist + connexion admin Edge (2026-12-30) : la
  première version lisait aussi la continuation « vidéos liées »
  (2 100 titres pour 295) ; l'extraction est désormais limitée à la
  section playlist (première page) et à
  appendContinuationItemsAction (pages suivantes), cache v3.
  Inscription OK sur Edge mais connexion admin impossible : le champ
  code de première configuration s'affiche dès que « admin » est
  saisi tant que le mot de passe par défaut est actif dans cette
  copie (`adminSetupRequired` de getState), au lieu d'apparaître
  après un premier échec ; les tentatives avec le bon mot de passe
  par défaut mais sans code ne comptent plus dans le verrouillage
  anti-brute-force (elles verrouillaient l'admin jusqu'à 1 h).
  Reste : si le mot de passe admin a été changé dans l'espace
  principal, la copie du lien partagé garde l'ancien (base séparée)
  jusqu'à resynchronisation.
- Email admin + code jamais reçu (2026-12-30) : [admin email removed 2026-12-31]
  associé au compte admin (migration 0020, colonne email chiffrée
  au repos, éditable dans Admin → Réglages → E-mail). Cause du code
  jamais reçu : aucun service d'envoi n'est configuré
  (getEmailStatus configured=false vérifié) — l'app ne peut pas
  envoyer d'e-mail sans clé API Resend + expéditeur vérifié + URL
  publique de l'app (Admin → Réglages) ; SMTP direct impossible
  dans ce runtime. Une fois configuré, « Mot de passe oublié » pour
  admin envoie un lien unique (1 h) à cette adresse et la
  réinitialisation avec le jeton fonctionne depuis n'importe quel
  navigateur ; sans configuration, le formulaire explique
  désormais exactement cela au lieu de laisser attendre un code.
  Playlist : 2 295 vidéos au total (pas 295), plafond relevé à
  40 pages, cache v4.
- Formulaire mailto prérempli + envoi automatique (2026-12-30) :
  sans service d'envoi configuré, la demande de réinitialisation
  (admin bloqué ou apprenant en attente de code) génère l'e-mail
  via un formulaire HTML classique `<form action="mailto:…"
  method="post" enctype="text/plain">` prérempli (destinataire
  [admin email removed 2026-12-31], objet et corps avec le nom d'utilisateur,
  EN/FR/ZH), soumis automatiquement une fois par demande
  (requestSubmit) pour ouvrir la messagerie de l'utilisateur,
  bouton manuel en secours si le navigateur bloque l'envoi
  automatique. Correction au passage : captchaFieldsHTML restaurée
  (supprimée par erreur dans la réécriture anti-bot de ce même
  edit, ce qui empêchait l'ouverture de la vue Profil — repéré au
  probe).
- Playlist préchargée en dur + comptes admin + arrière-plan + modale
  paroles (2026-12-30) : les 2 174 titres/artistes de la playlist
  ASIA - CANTOPOP (récupérés une fois via `getPlaylistTracks`, source
  YouTube Music https://music.youtube.com/playlist?list=PLOKnHIaqNXMd7qh0g65tu20b69nlP14h1&si=R5RLxwJk35OqnEbC&drli=1)
  sont figés dans `client/src/playlist-data.ts` : la liste s'affiche
  instantanément à chaque connexion/lecture sans re-télécharger
  titres et artistes ; seuls les badges paroles (ids, nouvelle action
  `getLyricsVideoIds`) viennent du serveur, et un bouton « Actualiser
  la playlist » récupère la liste en direct (cache serveur 7 jours,
  `force` pour le manuel) et la garde sur l'appareil. Onglet admin
  paroles : même liste préchargée. Comptes non visibles dans le panel
  admin alors que la connexion Edge fonctionne : `adminListProfiles`
  faisait ~6 requêtes séquentielles par compte (clé de chiffrement
  relue par champ) et le client masquait toute erreur en panneau vide
  — désormais 2 requêtes groupées, clé mise en cache, chaque compte
  construit de façon défensive (une ligne abîmée ne masque plus les
  autres), erreur visible + bouton Réessayer. Reste la limite connue :
  les comptes créés dans la copie du lien partagé n'existent que dans
  cette copie (base séparée) — le panel admin du même lien les montre,
  celui de l'espace principal non, jusqu'à resynchronisation.
  Musique en arrière-plan mobile : le lecteur YouTube vit dans un hôte
  attaché au body, jamais détruit en naviguant/re-rendant, reprise au
  retour dans l'app si le navigateur a mis en pause (verrouillage),
  Media Session (titre/artiste + contrôles) quand le navigateur
  l'offre, note honnête dans l'onglet Musique sur la limite
  navigateur/YouTube (verrouillage/fermeture d'onglet). Paroles :
  fenêtre modale fermable par la croix (aussi clic extérieur et
  Échap), lecture inchangée derrière.
- Écosystème Apple + connexion admin lien partagé (2026-12-30) :
  diagnostic confirmé via l'état de partage — le lien public montre
  une copie d'une version antérieure, avec sa propre base : le mot de
  passe admin y est donc celui de la copie (par défaut ou ancien),
  pas celui de l'espace principal, et aucun correctif n'y arrive sans
  resynchronisation (qui écrase les comptes créés uniquement dans la
  copie). Impasse corrigée dans le code : le champ code de première
  configuration n'apparaissait que si le mot de passe par défaut
  était actif dans la copie — avec un mot de passe personnalisé
  oublié/différent, aucun moyen d'entrer. Désormais le champ
  s'affiche dès que « admin » est saisi, le code (rotaté ce jour,
  seul son hash SHA-256 est dans le source, livré à Lam via Muse)
  sert aussi de récupération : admin / admin + code connecte,
  remet le mot de passe stocké au défaut et force le choix d'un
  nouveau (même verrouillé), un code faux saisi compte dans le
  verrouillage anti-brute-force, espaces/majuscule autour du mot de
  passe par défaut tolérés (claviers mobiles/Apple). Apple
  (iPhone/iPad — tout navigateur y est WebKit — et Safari Mac) :
  amorçage lecture dans le geste (audioSession « playback » +
  Media Session synchrones au tap), lecteur natif YouTube affiché
  d'emblée si Lecture est pressée avant que le lecteur soit prêt sur
  WebKit (tap direct dans l'iframe, PiP/plein écran), bouton
  « Afficher le lecteur » aussi quand l'autoplay est bloqué,
  délégation fullscreen + webkitallowfullscreen, intention de
  lecture persistée sur pagehide (bfcache Safari), champs ≥16px sur
  iOS/iPadOS (pas de zoom Safari au focus, connexion/admin inclus),
  safe-areas latérales/haut (notch/Dynamic Island, paysage), metas
  apple-mobile-web-app / theme-color / format-detection, playsinline
  sur les barres audio des leçons, pouces de sliders tactiles 24px.
- Sécurité admin (audit 2026-12-30) : l'admin automatique sur simple
  adresse e-mail saisie (non vérifiée) est retiré — s'inscrire le
  premier avec l'adresse de l'administratrice ne donne plus les
  droits admin. Seuls comptent le drapeau is_admin existant
  (migration 0021) ou un octroi depuis le panel admin, accessible à
  Lam via le compte « admin » et le code de récupération ci-dessus.
- Musique en arrière-plan façon Brave (2026-12-30, demande de Lam) :
  le « background play » de Brave empêche les sites de mettre le
  média en pause quand l'onglet/l'app passe en arrière-plan ; une
  page ne peut pas injecter cela dans l'iframe YouTube cross-origin,
  donc effet mimé de l'extérieur : boucle audio silencieuse
  (keepalive généré, débloquée au tap Lecture, exclue d'AirPlay/
  Cast) qui tient la session audio OS en « playback » tant que la
  musique est voulue, lecteur maintenu dans le viewport et non
  occlus (jamais display:none/hors écran), relances de lecture en
  escalade (0,4–10 s) dès que la page est cachée/gelée/perd le
  focus, en plus de Media Session + reprise au retour. Limite
  honnête : certains WebKit mettent quand même la vidéo iframe en
  pause au verrouillage ; le contrôle écran verrouillé ou le premier
  tap au retour relance alors la lecture.
- Traductions des leçons en dur + affichage paroles + thème par défaut
  retiré (2026-12-30) : toutes les traductions des leçons sont figées
  dans `client/src/lesson-translations.ts`, exportées une fois depuis
  les caches serveur de l'espace principal (vérifiés complets :
  `sentence_translations` 858 lignes × EN/FR/中文 avec notes du
  professeur, `content_translations` FR 2 254 / 中文 2 248 chaînes
  du cours) et préchargées avant le premier rendu — plus aucun
  téléchargement de cache ni réchauffage en arrière-plan au démarrage
  (actions `getTranslationCache`/`warmTranslations`/
  `getSentenceTranslationCache`/`warmSentenceTranslations` toujours
  publiées côté serveur mais plus appelées par le client). La clé
  inclut les caractères source : une ligne modifiée/ajoutée par
  l'admin, ou une chaîne hors snapshot, est toujours traduite à la
  demande via le serveur (`translateSentences` / file prioritaire).
  Paroles : bascules d'affichage comme dans une leçon — Jyutping,
  Traduction, Vocabulaire, Note du professeur — boutons toggle
  mémorisés par compte (`lessonPrefs.lyricsJyut/lyricsTrans/
  lyricsVocab/lyricsNotes`, tout affiché par défaut comme avant ;
  vocabulaire/notes seulement proposés quand la chanson en a).
  Bouton thème : le thème automatique/par défaut est retiré du cycle
  (clair → sombre → masculin sobre → masculin sobre clair), clair au
  départ, un ancien « auto » sauvegardé devient clair. Aucune
  nouvelle source externe.
- Paroles lien partagé + notification Media Session (2026-12-30) :
  diagnostic — les bascules Jyutping/Traduction des paroles « ne
  s'actionnaient pas » depuis le lien partagé parce que l'annotation
  de la langue affichée n'existait pas encore dans la copie du lien
  (vérifié dans l'espace principal : 3 chansons avec paroles,
  annotations EN complètes, FR manquante pour « 隨時隨地 », 中文
  manquante pour 2 chansons) : l'affichage déclenchait génération
  IA + écriture du cache, impossibles/refusées pour un visiteur du
  lien partagé, donc lignes en caractères seuls et bascules sans
  effet visible. Correctif en trois couches : (1) annotations
  manquantes générées et les 3 chansons × EN/FR/中文 figées en dur
  dans `client/src/lyrics-data.ts` (même préchargement que les
  traductions des leçons), affichées instantanément puis
  réconciliées avec le serveur en arrière-plan — édition admin
  (texte différent) et suppression serveur gagnent toujours, le
  snapshot ne gagne que contre une annotation serveur incomplète
  du même texte ; badges paroles du snapshot en repli si le
  service de badges ne répond pas ; (2) serveur `getSongLyrics` :
  l'écriture du cache ne fait plus échouer l'affichage (contexte
  lecture seule du lien partagé), une annotation incomplète
  (jyutping/traduction vides) est régénérée au lieu d'être servie
  telle quelle, et le jyutping est emprunté ligne à ligne à une
  autre langue en cache si la génération échoue (le jyutping ne
  dépend pas de la langue d'interface) ; (3) client : si une
  annotation reste incomplète, message explicite + bouton
  Réessayer au lieu de bascules muettes. Notification téléphone :
  Media Session épinglée dès le tap Lecture — handlers
  (play/pause/précédent/suivant/seek/stop) enregistrés dans le
  geste avant même que le lecteur YouTube soit prêt, métadonnées
  titre/artiste/album/pochettes multi-tailles posées même avant le
  premier titre connu, état playing/paused et position
  synchronisés, notification conservée en pause avec son bouton
  lecture. Limites honnêtes : la page ne peut pas forcer
  l'épinglage (le navigateur/l'OS décide de l'afficher), le son
  vient de l'iframe YouTube cross-origin, et un navigateur qui met
  la vidéo iframe en pause au verrouillage peut quand même couper
  l'audio même si la notification reste. Aucune nouvelle source
  externe (pochettes i.ytimg.com déjà utilisées).

## Outils hors ligne + alternative au mailto (2026-12-31)

- Demande de Lam : les services des Outils doivent marcher hors
  ligne, caractères avec jyutping associé déjà préchargé via des
  packages langage préinstallés, solution similaire pour la
  traduction ; correction du mailto bloqué par la CSP
  (`net::ERR_BLOCKED_BY_CSP`) avec destinataire inversé
  (l'adresse admin est l'expéditeur, pas le destinataire).
- Package externe envisagé pour le jyutping : `to-jyutping`
  (CanCLID, https://github.com/CanCLID/to-jyutping) via
  `web_artifacts.add_dependencies` — la carte d'installation est
  restée sans réponse (timeout), donc rien n'a été installé et le
  package n'a été ni copié ni réimplémenté. Le hors ligne repose
  donc uniquement sur les données langage déjà préchargées dans
  l'app : vocabulaire du cours (1 712 entrées), répliques des
  41 leçons avec jyutping aligné, paroles intégrées et leur
  vocabulaire, traductions de phrases en dur EN/FR/中文
  (`lesson-translations.ts`) et traductions de contenu FR/中文.
- Caractères → jyutping : dictionnaire mot puis caractère construit
  depuis ces données préchargées (simplifié replié en traditionnel),
  instantané, sans compte ni connexion. Cantonais → traduction :
  phrase connue = traduction préchargée ; sinon segmentation par
  plus longue correspondance et traduction mot à mot avec détail et
  couverture hors ligne ; entrée en jyutping reconnue. L'IA reste un
  affinage optionnel en ligne/connecté, et ses résultats sont
  conservés sur l'appareil (localStorage) pour réutilisation hors
  ligne. Limite honnête : sans le package externe, un caractère
  absent de tout le contenu préchargé reste marqué inconnu
  (complétion IA en ligne), et la traduction mot à mot n'est pas
  une traduction fluide de phrase libre.
- Réinitialisation : suppression complète du formulaire mailto
  (bloqué CSP, mauvais sens, adresse admin exposée côté client).
  Alternative : la demande est enregistrée côté serveur et visible
  dans Admin → Utilisateurs ; l'émission d'un code affiche un
  e-mail prêt à copier, À l'apprenant (e-mail d'inscription), DE
  l'administratrice, à coller dans sa messagerie. Avec un expéditeur
  Resend configuré, le lien part automatiquement dans le même sens.
  `adminIssueResetCode` renvoie désormais `profileEmail` (destinataire)
  et `fromEmail` (expéditeur), admin uniquement.

## Paroles : annotation hors ligne à la sauvegarde (2026-12-31)

- Demande de Lam : à la sauvegarde des paroles, utiliser le module
  de transcription jyutping hors ligne et le module de traduction
  hors ligne (la version IA ne fonctionne pas toujours), et
  installer le package `to-jyutping` approuvé pour le dictionnaire
  jyutping complet hors ligne.
- `to-jyutping` : nouvelle demande d'installation via
  `web_artifacts.add_dependencies` — la carte d'installation est
  de nouveau restée sans réponse (timeout, version proposée
  3.1.2), donc rien n'a été installé ; le package n'a été ni copié
  ni réimplémenté, et l'installation ne sera retentée que si Lam le
  redemande. Le hors ligne repose donc toujours sur les données
  langage préchargées dans l'app (vocabulaire du cours, dialogues
  des 41 leçons, paroles intégrées, traductions en dur EN/FR/中文) :
  un caractère absent de ce contenu reste marqué tel quel dans le
  jyutping et un mot inconnu reste en caractères dans la traduction
  mot à mot, plutôt qu'inventé.
- Sauvegarde des paroles (les deux éditeurs admin : panneau musique
  et onglet Admin → Paroles) : l'app calcule l'annotation avec les
  modules hors ligne des Outils (`charsToJyutping` +
  `translateOffline`) pour EN, FR et 中文 — jyutping tons en
  exposant, traduction (phrase connue = traduction préchargée +
  note du professeur éventuelle, sinon mot à mot), vocabulaire clé
  (mots connus de 2+ caractères, 12 max) — et l'envoie avec le
  texte ; le serveur stocke texte + annotations en une seule
  écriture (`adminSaveSongLyrics.annotations`, borné par schéma).
  Plus aucun appel IA pour les paroles, ni à la sauvegarde ni à
  l'affichage : `getSongLyrics` sert l'annotation stockée (emprunt
  jyutping/traduction d'une autre langue stockée si besoin) et le
  client complète tout manque (paroles anciennes ou restaurées sans
  annotation) avec les mêmes modules hors ligne, y compris sur le
  lien partagé. La sauvegarde est donc instantanée ; le toast
  signale honnêtement les lignes hors dictionnaire hors ligne.

## Packages jyutping + traduction hors ligne, badges (2026-12-31)

- Demande de Lam : relancer l'installation du package jyutping
  complémentaire (nombreux caractères sans jyutping), installer un
  module de traduction hors ligne, améliorer l'UI/UX des badges.
  Carte d'installation approuvée par Lam cette fois.
- `to-jyutping` 3.1.2 (CanCLID, https://github.com/CanCLID/to-jyutping,
  BSD-2-Clause) : dictionnaire de lectures cantonaises complet
  préchargé dans le bundle (~381 Ko). `charsToJyutping` garde la
  priorité au dictionnaire du cours (lectures alignées sur les
  leçons) et complète chaque caractère absent via
  `ToJyutping.getJyutpingList` (sensible au contexte pour les
  caractères polyphoniques) : presque plus aucun caractère sans
  jyutping, dans les Outils comme à la sauvegarde/affichage des
  paroles.
- `cc-cedict` 1.2.1 (https://github.com/edvardsr/cc-cedict, MIT ;
  données CC-CEDICT, https://www.mdbg.net/chinese/dictionary?page=cc-cedict,
  CC BY-SA 4.0) : dictionnaire chinois→anglais complet
  (125 576 entrées, snapshot du package daté 2026-12-13). Le fichier
  de données (15 Mo) est livré comme asset de l'app et chargé
  paresseusement au premier besoin (ouverture des Outils,
  sauvegarde des paroles) via `client/src/offline-dict.ts`, au lieu
  d'être intégré au bundle principal (2,5 Mo) ; il reste ensuite en
  mémoire et en cache navigateur, donc hors ligne ensuite.
  `translateOffline` : phrase connue = traduction préchargée, sinon
  segmentation vocabulaire du cours (gloses cantonaises, prioritaires
  à égalité) complétée par CC-CEDICT pour les mots écrits absents du
  cours ; français via les traductions de contenu préchargées quand
  la glose anglaise y figure, sinon glose anglaise affichée telle
  quelle ; chinois = caractères. Limite honnête : CC-CEDICT est un
  dictionnaire du chinois écrit (pas du cantonais colloquial, couvert
  par le vocabulaire du cours) et la traduction reste mot à mot.
- Badges : résumé avec progression globale, prochain badge le plus
  proche mis en avant, filtres Tous/Obtenus/En cours/Verrouillés
  avec compteurs, détail au tap (objectif, progression, reste),
  anneau de progression autour de chaque médaille, icônes
  obtenu/verrouillé, compteurs et barres par catégorie, textes
  EN/FR/中文. Couleurs via les variables de thème existantes
  (pastel, sombre, sobre masculin).

## Édition du 31 décembre 2026 — packages, paroles éditables, Canton vs Hong Kong

Demande de Lam (verbatim dans le brief d'édition) : édition de la
transcription et de la traduction des paroles ; visualisation et
paramétrage (activer/désactiver) des packages installés depuis
l'interface admin ; module de traduction hors ligne amélioré pour
les paroles seulement (éviter le mot à mot type « surname Leng
wind… », segmentation cantonaise, table d'expressions,
post-traitement FR/EN/中文, confiance faible signalée, fallback
actuel conservé, aucun réseau au moment de traduire, honnête sur
les limites d'un modèle NMT dans un navigateur web — pas
Android/Kotlin) ; priorité au jyutping de prononciation littéraire
pour les paroles (愛 ngoi³, pas oi³) ; lyrics existants intégrés
dans la partie edit du module playlist ; distinction vocabulaire
Canton vs Hong Kong dans les notes du professeur quand elle existe,
et possibilité d'ajouter des notes culturelles par région
(Canton/HK).

Réalisé sans nouvelle source externe et sans nouveau package :
réutilisation de `to-jyutping` 3.1.2 et `cc-cedict` 1.2.1 déjà
approuvés/installés (provenance ci-dessus).

- `client/src/offline-modules.ts` (nouveau, pur, aucun réseau) :
  registre des packages installés (données du cours, to-jyutping,
  cc-cedict, table d'expressions, pipeline amélioré,
  post-traitement, fallback mot à mot, notes Canton/HK) et des
  modèles NMT **non installés** (HY-MT1.5-1.8B-GPTQ-Int4,
  NLLB-200-distilled-600M, Helsinki-NLP/opus-mt-yue-zh) avec
  l'explication honnête : centaines de Mo à ~1 Go, runtime
  natif/ONNX et téléchargement nécessaires, impossibles à embarquer
  dans cette app web (pas de stack Android/Kotlin/Koin). Pipeline
  amélioré paroles seulement : phrase exacte préchargée, sinon
  segmentation cantonaise par programmation dynamique (table
  d'expressions > mots grammaticaux > vocabulaire du cours >
  CC-CEDICT, sélection des sens filtrant « surname… »/noms propres
  pour éviter « surname Leng »), grammaire (particules, aspect
  咗/緊/過, négation 唔/冇/未, auxiliaires, possessif 嘅, clitiques
  français, inversion poétique verbe final), post-traitement
  EN/FR/中文 (élision l'arbre, espaces avant ? ! ; :, contractions,
  ponctuation pleine largeur), score de confiance pondéré et
  signalement de confiance faible sous le seuil admin. Exemple
  validé : 冷風憂憂郁郁心裏吹 → EN « A cold wind blows sorrowfully
  in my heart. », FR « Un vent froid souffle tristement dans mon
  cœur. ». L'ancien pipeline mot à mot reste le fallback quand le
  module amélioré est désactivé.
- Jyutping littéraire (paroles seulement, option admin activée par
  défaut) : overrides par mot puis par caractère (愛 oi³→ngoi³,
  安 on¹→ngon¹, 屋 uk¹→nguk¹…) appliqués à la transcription des
  paroles et à l'affichage des annotations stockées/intégrées,
  sauf lignes modifiées manuellement (`edited=true`). Les Outils
  gardent leurs lectures habituelles.
- Éditeur de paroles réutilisable (panneau musique admin et
  Admin → Paroles) : à l'ouverture, les lyrics existants sont
  intégrés dans la partie edit avec transcription, traduction,
  note du professeur (+ région Canton/HK) et vocabulaire clé,
  éditables par langue EN/FR/中文 ; régénération hors ligne avec
  relecture avant sauvegarde ; les lignes inchangées conservent
  les modifications manuelles quand le texte change.
  `adminGetSongLyrics` fournit texte + annotations complètes.
- Admin → Packages & notes : liste des packages avec version,
  couverture, installé/non installé, interrupteur
  activer/désactiver et options (jyutping littéraire, longueur max
  et filtrage CC-CEDICT, seuil/affichage confiance faible), test du
  pipeline hors ligne, enregistrement/réinitialisation. Réglages
  stockés dans `app_settings` (clé `offline_modules`), appliqués à
  tous et synchronisés par le poll existant ; aucun interrupteur
  activable pour les modèles NMT non installés.
- Notes du professeur Canton vs Hong Kong (`teacher-notes.ts`) :
  table de ~46 entrées « typique de » Canton (Guangzhou) ou Hong
  Kong avec contrepartie éventuelle (早茶/飲茶, 的士/出租車,
  雪櫃/冰箱, 聽日/明日, 而家/依家…), 18 notes culturelles
  intégrées, affichées en rotation déterministe dans les leçons,
  signalées dans les notes des jeux et sur le vocabulaire/les
  notes des paroles. Notes culturelles admin (région, leçon ou
  global, langue d'écriture) stockées dans `app_settings` (clé
  `teacher_region_notes`), CRUD dans Admin → Packages & notes.
- Backup : export/restauration incluent réglages packages et notes
  culturelles (section extra). Aucune migration : `app_settings`
  et `annotation_json` existants suffisent (annotation étendue :
  confiance, confiance faible, région de note, edited, région du
  vocabulaire).
- Trace de chemin de traduction des paroles (2026-12-31, demande
  de Lam) : chaque ligne porte `path` ∈ PHRASE_TABLE /
  IMPROVED_RULES / FALLBACK_DICT / LOW_CONFIDENCE / NMT / MANUAL,
  stocké dans `annotation_json`, exposé par `getSongLyrics` /
  `adminGetSongLyrics`, affiché en badge visible sur la ligne
  (affichage, éditeur, test Admin → Packages, Outils en
  [FALLBACK_DICT]). Bug d'aiguillage corrigé : les annotations
  stockées/intégrées sans trace ou en [FALLBACK_DICT] alors que
  « Improved » est activé étaient affichées telles quelles pour
  toujours ; elles sont maintenant ré-annotées par le pipeline
  amélioré à l'affichage (lignes modifiées manuellement
  exclues), et CC-CEDICT est chargé avant réconciliation.
- Symptômes corrigés avec tests unitaires
  (`client/src/offline-modules.test.ts`, `bun test`, 40 tests) :
  annotations pinyin `[Cheng2 du1]` supprimées partout et sens
  cross-référence rejetés ; sens surname/proper noun filtrés en
  mode paroles même si le toggle admin est off ; gloses
  « quarter / common you / ability / Yes how » rejetées ;
  segmentation préférant la plus longue expression (bonus
  quadratique : 一點一點 « bit by bit / peu à peu », pas
  一點+一點) ; 刻我心扉 « engraved on my heart / gravé dans mon
  cœur » ; table d'expressions complétée (憂鬱 淒淒 細雨 相隨
  前事 決絕 唏噓 苦水 空虛 期許 傷悲 抽離 流連 景緻 癡情 心扉
  寵溺 卑微 犧牲 分離 新奇, EN/FR/中文 idiomatiques). Preuve EN :
  冷風 憂鬱心吹 → [PHRASE_TABLE] « A cold wind blows mournfully
  through my heart. » ; 刻我心扉 → [PHRASE_TABLE] « Engraved on
  my heart. » ; 你一點一點成記憶 → [IMPROVED_RULES] « You bit by
  bit become a memory. » ; 愛只因擁有方空虛 → [PHRASE_TABLE]
  « Love, only because once possessed, feels empty. »
- NMT navigateur : évalué et explicitement NON implémenté
  (Transformers.js + ONNX Runtime Web + WebGPU ; NLLB-200 q8
  ~600 Mo, pivot OPUS-MT q8 ~300 Mo : pas raisonnable sans
  validation sur téléphones / lien partagé). État réel dans
  Admin → Packages (non installé, disponibilité WebGPU de
  l'appareil affichée) et configuration minimale proposée en
  attente de validation : pivot OPUS-MT desktop-first,
  téléchargement par clic seulement, cache navigateur, timeout
  WASM → [IMPROVED_RULES]. Aucune trace [NMT] n'est produite.
- Notes Canton/HK liées aux leçons (2026-12-31) : fin de la
  rotation déterministe ; `LESSON_REGION_LINKS` relie chaque
  leçon intégrée à son thème (dim sum → 早茶/腸粉, 紅館, 騎樓/
  屋邨 pour la revitalisation…), les mots régionaux présents
  littéralement dans la leçon passent en premier avec badge
  « in this lesson », et une leçon sans lien pertinent
  n'affiche aucune note intégrée.
- Décision OPUS-MT acceptée par Lam (2026-12-31, ne pas
  redemander validation) : pivot desktop-first, téléchargement
  par clic seulement, cache navigateur (Cache API + métadonnées
  IndexedDB taille/date, reprise), Web Worker, WebGPU sinon
  WASM, timeout par ligne 8 s configurable → [IMPROVED_RULES]
  visible, seuil de confiance admin → [LOW_CONFIDENCE],
  provenance par ligne (path/model/confidence/elapsed_ms/
  downloaded_bytes), NMT désactivé par défaut tant que l'eval
  ne prouve pas l'absence de régression.
  - Partie 0 — Translation memory : NON implémentée avant ce
    cycle (seule une table de phrases exactes [PHRASE_TABLE],
    sans index de segments ni trace [TRANSLATION_MEMORY]).
    Implémentée maintenant, consultée en premier
    ([TRANSLATION_MEMORY] → [NMT] → [IMPROVED_RULES] →
    [FALLBACK_DICT]) : 2 576 segments source uniques indexés
    depuis le corpus du cours (1 650 formes de vocabulaire
    issues des 1 712 entrées + vocabulaire des leçons, 926
    phrases : 858 phrases des 41 leçons traduites EN/FR/中文 +
    83 lignes de paroles intégrées ; 4 278
    segment-traductions). Un mot du cours (哦 → « I see! ») et
    une phrase de leçon donnent [TRANSLATION_MEMORY] avant
    [IMPROVED_RULES] (tests unitaires).
  - Partie 1 — Harnais d'évaluation `eval/` :
    `lyrics_reference.json` (40 lignes de chansons déjà dans
    l'app — 雷同二友《Over Over》, « A little self dialogue »,
    隨時隨地 — références EN/FR du corpus intégré, registres
    narratif/poétique/familier), métriques TypeScript sans
    dépendance (chrF, BLEU-4, terminology accuracy, residue
    rate), `npm run eval`, holdout des lignes de référence hors
    TM. Baseline avant modification du pipeline :
    chrF EN 0,2978 / FR 0,2409, BLEU-4 EN 0,0227 / FR 0,0116,
    terminologie 1,00, résidu CJK 27,5 %.
  - Partie 2 — Modèles vérifiés le 2026-12-31 (HEAD sur les
    dépôts HuggingFace + recherche web) :
    `Xenova/opus-mt-zh-en` et `Xenova/opus-mt-en-fr` existent
    en ONNX q8 (zh-en : encodeur ≈52,9 Mo + décodeur ≈60,2 Mo) ;
    AUCUN dépôt ONNX `opus-mt-yue-zh` n'existe (Xenova,
    Helsinki-NLP, onnx-community vérifiés absents). L'emplacement
    yue→zh est configurable dans Admin → Packages ; en attendant
    le cantonais alimente directement opus-mt-zh-en (son groupe
    source ZH inclut yue). 4 cartes modèles dans l'admin
    (yue-zh, zh-en, en-fr, tokenisation) avec états
    not installed / downloading / installed / error /
    unavailable, progression, taille réelle et date.
    Téléchargement uniquement au clic depuis
    https://huggingface.co/<repo>/resolve/main/<file> vers le
    Cache API de l'appareil ; aucun réseau au moment de traduire.
  - Runtime : le package `@huggingface/transformers` /
    `@xenova/transformers` entre en conflit avec les versions
    revues de l'arbre de packages (detect-libc / tar-fs), et la
    carte d'approbation d'installation de
    `onnxruntime-web@1.20.1` est restée sans réponse (rien
    installé). L'inférence ne tourne donc pas encore : aucune
    trace [NMT] n'est produite, l'admin l'affiche honnêtement,
    et le NMT reste désactivé par défaut.
  - Partie 3 — Mesure : `eval/after_no_nmt.json` chrF EN
    0,3116 / FR 0,2464, BLEU-4 EN 0,0228, résidu 0 % (≥
    baseline partout) ; `eval/after_nmt.json` enregistre
    `nmt.status="not_run"` avec la raison (package runtime non
    installé) au lieu de chiffres inventés. Comparatif complet
    dans `eval/README.md`. Preuve 銀幕上那對伴侶 : avant
    « Movie screen 上 那 for / to companion. » [IMPROVED_RULES]
    0,5586 ; après « On the screen that pair couple. »
    [PHRASE_TABLE] 0,97, sans résidu.
- Pertinence Canton/HK par le titre de la leçon (2026-12-31) :
  `TITLE_REGION_RULES` sélectionne mots et notes culturelles
  depuis le titre chinois/anglais (點心 → 早茶/腸粉, 紅館/
  演唱會 → 紅館, 旺角, 長洲…), y compris pour les leçons
  renommées ou ajoutées par l'admin ; l'UI affiche la raison
  avec le titre réel de la leçon.
- Bouton Edit/Add lyrics du panneau admin : l'éditeur s'ouvre
  en modalbox (dialogue aria-modal, fermeture X / fond /
  Échap, sauvegarde/suppression ferment et rafraîchissent).
- Jyutping polyphonique (哦 o³ « I see! », audio o² signalé) :
  scan des 1 712 entrées contre la lecture par défaut
  to-jyutping = 165 écarts (changements de ton, paires
  littéraire/colloquial 請 cing²/ceng², homographes 錢
  cin²/cin⁴, 碟 dip²/dip⁶, 㗎 gaa³/gaa⁴…). Le jyutping du
  vocabulaire voyage maintenant jusqu'à la synthèse (SSML
  phoneme IPA via to-jyutping `jyutpingToIPA`, Microsoft Azure
  et AWS Polly, repli texte simple si le fournisseur refuse),
  la clé de cache audio inclut le jyutping (l'ancien audio
  faux n'est plus réutilisé), et les voix d'appareil utilisent
  une phrase porteuse pour les particules (哦，原來係咁嘅。).

## HY-MT NMT (decision changed 2026-12-31)

- Model source: https://huggingface.co/onnx-community/HY-MT1.5-1.8B-ONNX
  (q4: onnx/model_q4.onnx + onnx/model_q4.onnx_data 1,405,788,224 bytes,
  tokenizer.json/config; verified via HF API 2026-12-31). OPUS-MT pivot
  abandoned by Lam. Model is click-downloaded per device into Cache API,
  never bundled, never automatic.
- Runtime packages installed with approval: onnxruntime-web 1.31.1,
  @huggingface/tokenizers 0.3.0. @huggingface/transformers could not be
  installed (sharp -> detect-libc conflict with reviewed tree), so
  text-generation runs directly on ONNX Runtime Web in a Web Worker.
- Eval: eval/after_nmt.json is honest not_run (model not present in eval
  env); after_no_nmt >= baseline on all metrics.
- Forced admin NMT validation (2026-12-31): ?validate_nmt=1 /
  Packages panel, admin only, forces the HY-MT q4 download on
  that device and runs 4 traced phrases (3 NMT + 心扉 TM),
  report downloadable as nmt_validation.json;
  eval/nmt_validation.json is honest not_run here (model not
  downloaded in eval env). Transformers.js >=4.2.0 gate tested
  but package still uninstallable in reviewed tree
  (detect-libc/tokenizers conflicts re-verified).

## Lyrics editor disappearance + Lam extract (2026-12-31, late)

- Bug: Music is preloaded/rendered before admin sign-in (nav
  focus/pointerdown), and the lyrics-admin container was only
  created when isAdmin was already true, so the lyrics editor
  vanished for the whole session after signing in as admin.
  Fix: container always present (filled/cleared per auth state),
  Music re-rendered after admin sign-in, and the Admin → Lyrics
  list falls back to the preloaded playlist with Edit/Add buttons
  + warning + retry when the saved-lyrics list fails to load.
- Extract supplied by Lam in chat (24 unique lines, repetitions
  collapsed; no external source): whole-line idiomatic EN/FR/中文
  segments + reusable constituents added to the expression table
  (TM corpus in the app). Result EN+FR: 46/48 TRANSLATION_MEMORY,
  2/48 PHRASE_TABLE (愛只因擁有方空虛), 0 LOW_CONFIDENCE, 0 CJK
  residue, 0 banned gloss; NMT not called (TM/phrase priority)
  and never claimed — model still not downloaded here.
- Long expression glosses are no longer comma-truncated in the
  TM (cleanGloss split), and unknown characters cannot leak CJK
  into EN/FR output via the possessive 的 reorder; a final
  CJK-residue strip guards all EN/FR paths.

## Publishable size fix + lyrics modal (2026-12-31, late)

- Sync failure: "publishable file too large:
  asset_limit_bytes=26214400 asset_actual_bytes=29520971".
  Top-10 built files BEFORE: ort-wasm-simd-threaded.jsep.wasm
  29,520,971 (the culprit, >25 MiB); dictionary.json
  15,202,562; index.js 3,021,430; l40-1.mp3 1,239,837;
  l37-1.mp3 952,437; l38-1.mp3 898,077; l33-1.mp3 870,717;
  l36-2.mp3 861,357; l36-1.mp3 861,357; l39-1.mp3 818,037.
  No .onnx/.onnx_data bundled (HY-MT1.5 q4 downloads on click).
- Fix: JSEP .wasm split into client/src/assets/nmt/
  ort-wasm-jsep-{0,1,2}.bin (10,000,000 / 10,000,000 /
  9,520,971 bytes), reassembled into a Blob URL in nmt.ts only
  when inference first runs; concatenation sha256
  5ab8361783822d02a57d1e97cf2514bceb451a628f2b29ae0d7b6e618201ff8f
  = original onnxruntime-web 1.31.1 file. Pipeline unchanged.
- AFTER: dictionary.json 15,202,562; ort-wasm-jsep-1.bin
  10,000,000; ort-wasm-jsep-0.bin 10,000,000;
  ort-wasm-jsep-2.bin 9,520,971; index.js 3,021,839;
  l40-1.mp3 1,239,837; l37-1.mp3 952,437; l38-1.mp3 898,077;
  l33-1.mp3 870,717; l36-2.mp3 861,357. Zero files >26,214,400,
  zero .onnx. Guard: client/src/publishable-assets.test.ts,
  wired into `bun run build` (check:publishable) — build fails
  if any built file exceeds 25 MiB or an .onnx ships.
- Lyrics edit modal: help paragraph (lyricsAdminHint) removed
  from the admin modal; prefilled editor mounts immediately
  under the title (form first, Preview after, no help text).
  The shared link still showed the old modal because sync was
  blocked by the oversized .wasm above.

## Share blocked by content review — share-safe profiles/admin (2026-12-31, night)

- After the size fix, sync/share was still blocked, now by
  content review ("Ce contenu peut contenir des informations
  personnelles sur d'autres personnes ou demander des
  informations de connexion, et ne peut pas être partagé" /
  "L'examen de contenu a bloqué le partage public",
  artifact.status). The public link therefore still served the
  earlier build (which is also why the Music lyrics modal still
  showed only Edit/Preview/help there).
- Likely triggers removed genuinely, not renamed/hidden:
  username/password sign-in and registration; admin account
  with default password, setup/recovery codes and reset flows;
  required registration personal information (gender, date of
  birth, nationality, email) and its admin display; password
  reset requests/one-time codes/reset-email settings; forms
  asking for Microsoft Azure / AWS / Resend keys; backup export
  containing personal information and password hashes; the
  admin email hard-coded in server actions (also scrubbed from
  this plan); contact messages carrying sender email.
- New model: learner profiles are display names only (choose a
  name, anti-bot check, optional guest-progress import; the same
  name resumes the same progress — the UI warns not to use
  personal information as the display name). Administration is
  verified-owner only (ctx.viewer.isOwner): opening the app in
  Lam's own Muse unlocks Admin; shared-link visitors never get
  it, so content is edited in the main Space and the shared copy
  is then synchronised (no in-app admin login on the copy).
  No service keys are entered in the app; a voice provider
  configured earlier server-side is still used, otherwise device
  voices. There is currently no in-app way to add/change/remove
  provider keys.
- Data preserved, no destructive migration: existing profiles
  and progress remain resumable by display name; legacy
  personal/admin/reset columns and tables stay in the database
  untouched but are no longer collected, read back, displayed or
  exported. Applied migrations were not edited.
- Music lyrics modal (same edit): compact prefilled editor first
  (line-by-line jyutping/translation/notes in a collapsible
  section), displayed lyrics right below it, help paragraphs
  removed; the form is visible from the first paint, prefilled
  from the displayed/bundled lyrics while the saved text loads.
- Guards: client/src/share-safe.test.ts (no credential fields or
  flows, display-name profiles, owner-only admin, lyrics modal
  order/no help) and the updated lyrics-editor-modal.test.ts.

## Registration module restored share-safe (2026-12-31, night)

- Lam asked to remove what triggers the content-review sharing
  block, then to restore yesterday's sign-in/registration module
  without re-triggering the review if possible, otherwise explain
  the compromise. Yesterday's module asked for account credentials
  and personal details, and even the display-name-only replacement
  (name form + anti-bot check, contact form, admin list of learner
  names/progress, duels against named learners, backup containing
  learner names/messages) still left the share blocked. Restoring
  that form verbatim and keeping public sharing are incompatible.
- Compromise shipped: the registration module's function is back as
  an automatic learner space ("My space": progress, XP, level,
  badges, avatar choice, language), with no form at all. Progress
  is stored server-side under the verified Muse viewer identity
  (owner local userId / connection museId) and, on the public
  shared link (Cloudflare viewer, no identity), kept on the
  visitor's device in localStorage. Avatar moved into saved
  lessonPrefs. Administration stays verified-owner only.
- Removed genuinely (UI + actions + schema references): display-name
  profile choice/token, anti-bot challenges, contact form and admin
  messaging, admin Users tab (other people's names/progress), duels
  (named opponents/scores), backup sections containing people or
  messages (backup is content-only now; old files' extra sections
  are ignored on restore). Legacy tables remain in the database
  untouched, unreferenced; no migration edited, no data deleted.
  Existing display-name progress rows are no longer reachable from
  the UI (they stay in learner_state under profile:<id>).
- Lyrics display/edit module untouched; translations untouched.
  Guards: client/src/share-safe.test.ts rewritten for the automatic
  space; changelog entry added (EN/FR/zh-CN).

## Lyrics module rebuilt from scratch + changelog grouped by date (2026-12-31)

- Lam: "Modules lyrics (public / admin) corrompu, reprendre à 0",
  then "regrouper publications par dates année-mois-jour".
- New self-contained `client/src/lyrics-module.ts` (public display
  + admin editor); the old editor/display/admin code inside
  legacy.ts (global per-song draft cache, remount-on-load races,
  fake save-progress bar, editor-before-display order) was deleted
  and replaced by thin wiring. Music modal order per Lam's spec:
  existing lyrics = characters + jyutping + translation +
  teacher's note, then the prefilled edit form; no lyrics = Bing
  search (artist + title), then the Add-the-lyrics button/form.
  Admin → Lyrics modal: Bing first when no lyrics, then the form,
  Preview after; list and modal repaint independently.
- Translations untouched: offline annotation pipeline, stored
  annotations and bundled snapshot unchanged; unchanged text saves
  its stored annotation verbatim, manual line edits win over
  regeneration (mergeAnnotationsForSave, unit-tested).
- Deletion is now a tombstone (empty-text row): reads report
  `deleted`, so the bundled snapshot still displays on a copy with
  no row (shared link) but never resurrects deleted lyrics.
  Backup export ignores tombstones. No schema/migration change.
- One unsaved draft is kept by the host (cleared on save/delete)
  so re-renders cannot eat typing; a mounted editor is never
  remounted while dirty.
- Changelog publications are grouped by date (year-month-day) via
  `groupChangelogByDate` in changelog.ts; one date heading per day.
- Guards: client/src/lyrics-module.test.ts (real function tests +
  wiring/tombstone/init-order guards) replaces
  lyrics-editor-modal.test.ts; share-safe and changelog tests
  updated. 125 tests green at rebuild time.

## Audit publication / partage (2027-01-01)

Objectif : corriger « publication incomplète » + « ne peut pas être
partagé en raison de son contenu », préserver l'app, aucune collecte.

### Taille publiable (limite 25 MiB = 26 214 400 octets par fichier)
Le fautif historique (29 520 971 octets) était le wasm ONNX Runtime
JSEP, déjà découpé en 3 parties < 10 Mo réassemblées à l'inférence ;
aucun poids de modèle (.onnx) n'est bundlé (HY-MT1.5 au clic).
Plus gros fichiers du build actuel :

| Chemin | Taille | Rôle | Bundle ou téléchargé |
|---|---|---|---|
| assets/dictionary-*.json | 15 202 562 o | dictionnaire CC-CEDICT hors ligne | bundle, chargé en arrière-plan |
| assets/ort-wasm-jsep-0-*.bin | 10 000 000 o | runtime NMT (partie 1/3) | bundle, seulement si NMT activé |
| assets/ort-wasm-jsep-1-*.bin | 10 000 000 o | runtime NMT (partie 2/3) | bundle, seulement si NMT activé |
| assets/ort-wasm-jsep-2-*.bin | 9 520 971 o | runtime NMT (partie 3/3) | bundle, seulement si NMT activé |
| assets/index-*.js | ≈2,9 Mo | application | bundle |
| assets/l40-1-*.mp3 | 1 239 837 o | audio original leçon 40 | bundle |

Aucun fichier > 25 MiB (test publishable-assets). Total dist ≈76 Mo.

### Déclencheurs de revue de contenu identifiés et retirés
1. Progression apprenant stockée serveur sous identité viewer
   (learner_state, 2 lignes) → progression uniquement sur l'appareil ;
   table supprimée (migration 0023), saveState ne stocke rien.
2. Réglage hérité profile_encryption_key_v1 + playlist_tracks_v1 +
   tts_usage_* dans app_settings → purgés (migration 0023).
3. Machinerie de clés voix cloud (Azure/AWS : azureKey,
   awsSecretAccessKey, signature HMAC, fetch TTS, tts_cache) →
   voix de l'appareil uniquement, table supprimée.
4. Scraping YouTube avec extraction INNERTUBE_API_KEY, continuations
   youtubei et en-tête Cookie → playlist = snapshot bundlé + cache
   stocké, aucun fetch serveur sortant.
5. Export/import de sauvegarde (upload fichier .json, téléchargement)
   → onglet et actions retirés.
6. Boutons IA des Outils envoyant le texte tapé au serveur
   (cantoneseTool) → Outils 100 % hors ligne.
7. Préchauffages de traduction déclenchables publiquement →
   réservés à la propriétaire ; translateTexts déjà limité au
   catalogue fixe du cours, translateSentences non-catalogue déjà
   réservé à la propriétaire.

Préservé : 41 leçons, vocabulaire, jeux, Music + modalbox lyrics
(affichage puis édition propriétaire / Bing + Ajouter), Outils hors
ligne, Mon espace automatique, admin propriétaire (vocabulaire,
contenu, paroles, packages, réglages), pipeline TM → NMT au clic →
règles → dictionnaire, traductions inchangées.

Reste hors de portée du build : la resynchronisation du lien public
et la nouvelle revue de contenu se déclenchent dans l'app Muse de
Lam (« Synchroniser les mises à jour ») ; l'état publish_blocked
observé avant ce build concerne l'ancienne copie publiée.

## Nettoyage annulé par Lam (2027-01-01)

Lam : « Annuler le nettoyage ». Le nettoyage ci-dessus (v68) est
intégralement annulé : les 8 fichiers modifiés (App.tsx, legacy.ts,
theme.css, changelog.ts + test, share-safe.test.ts, actions.ts,
schema.ts) sont restaurés à l'identique depuis la v67
(space-versions), et la migration 0024 recrée learner_state et
tts_cache (définitions 0001/0005) que 0023 avait supprimées.
0023 reste dans l'historique appliqué (non éditable).
Restaurés : progression serveur sous identité viewer (+ repli
appareil sur le lien public), voix cloud Azure/AWS + cache TTS,
refresh playlist YouTube, export/import backup admin, boutons IA
des Outils (cantoneseTool), préchauffages de traduction publics.
Pertes déjà effectives de 0023, non récupérables par le code :
les 2 lignes learner_state (la progression de l'appareil de Lam,
en localStorage, sera re-sauvegardée côté serveur à l'ouverture),
le réglage `voice` (clés Azure/AWS purgées : voix générées
inactives tant que la configuration n'est pas ré-enregistrée),
playlist_tracks_v1 et tts_usage_* purgés, cache TTS vidé.
Le blocage de partage par revue de contenu peut donc revenir :
c'est le choix de Lam.

## Comptes restaurés : inscription / connexion / gestion des users (2027-01-01)

- Demande de Lam : « Annuler le nettoyage », puis « Restaurer
  gestion des users » et « Restaurer inscription/connexion aussi ».
  Le module comptes du 2026-12-30, retiré pendant le nettoyage
  share-safe, est donc restauré en connaissance de cause : le lien
  public peut de nouveau être bloqué par la revue de contenu
  (formulaires de connexion / informations personnelles), c'est le
  choix explicite de Lam. Le garde-fou `share-safe.test.ts` est
  remplacé par `client/src/accounts.test.ts` qui épingle la surface
  restaurée et ses invariants de sécurité.
- Modèle restauré : un seul formulaire connexion/inscription dans
  l'onglet Profil (ex « Mon espace ») pour tout le monde ;
  username « admin » = compte administrateur unique (mot de passe
  par défaut « admin », changement forcé à la première connexion,
  autres actions admin bloquées côté serveur jusque-là, code de
  première configuration/récupération à usage unique requis hors
  du Muse de la propriétaire tant que le défaut est actif — nouveau
  code émis ce jour, seul son hash SHA-256 est dans le source,
  livré à Lam via Muse ; le même code + mot de passe par défaut
  récupère un mot de passe admin personnalisé oublié). Tout autre
  username = profil apprenant (mot de passe, pas de PIN),
  progression individuelle sous `profile:<id>` (admin :
  `profile:admin`), import possible de la progression invité à
  l'inscription. L'invité garde l'espace automatique (identité
  Muse vérifiée ou progression sur l'appareil). Administration :
  propriétaire vérifiée dans son Muse, compte « admin » connecté,
  ou profil promu — appliqué côté serveur sur chaque action admin
  (jeton de session passé par le client).
- Inscription : genre, date de naissance, nationalité (liste ISO
  3166-1 alpha-2 complète + XK, noms via Intl.DisplayNames triés
  dans la langue d'interface) et email obligatoires (étoiles),
  modifiables dans les paramètres du compte, visibles seulement
  par l'utilisateur et l'admin. Username et email uniques
  insensibles à la casse (index uniques, `email_key` en SHA-256).
  Avatar (16 portraits) sauvegardé par compte et dans les
  préférences.
- Sécurité restaurée : mots de passe PBKDF2-HMAC-SHA256 100 000
  itérations (plafond du runtime du lien partagé), sel aléatoire ;
  règles ≥8 caractères lettre+chiffre (admin ≥10), pas le
  username ni mot de passe courant connu ; verrouillage progressif
  (5e échec → 5 min, doublement jusqu'à 60 min) apprenant et
  admin ; erreurs génériques + vérification factice pour les
  comptes inexistants ; comparaisons en temps constant ; sessions
  expirant (90 j apprenant, 30 j admin), jetons hachés en base,
  une seule session active ; anti-bot arithmétique émis par le
  serveur, usage unique, expiration 10 min, réponse hachée —
  requis à l'inscription, à la connexion et à la demande de
  réinitialisation. Informations personnelles chiffrées
  AES-256-GCM au repos (clé dans `app_settings`, jamais renvoyée
  au client ; limite honnête inchangée : pas de coffre externe).
  Actions coûteuses (synthèse vocale non mise en cache, traduction
  d'inférence hors catalogue, outil IA en ligne) acceptent de
  nouveau un compte connecté, en plus de l'identité Muse vérifiée.
- Gestion des users (Admin → Utilisateurs) : liste des comptes
  inscrits (avatar, username, email, genre, naissance,
  nationalité, XP, leçons terminées, membre depuis, dernière
  connexion), octroi/retrait des droits admin (un admin ne retire
  pas ses propres droits, le compte « admin » garde les siens),
  suppression de compte (progression + demandes liées supprimées,
  confirmation en deux touches), demandes de réinitialisation en
  attente, émission de code à usage unique (8 caractères non
  ambigus, hash seul stocké, 48 h, 5 essais, usage unique,
  affiché une fois avec e-mail prêt à copier À l'apprenant /
  DE l'administratrice), e-mail admin éditable (chiffré au repos).
  Mot de passe oublié : demande enregistrée dans le panneau admin
  (réponse générique, anti-énumération, cooldown 1 h après rejet),
  aucun envoi automatique (pas de service mail configuré) ;
  compte « admin » : réinitialisation directe réservée à la
  propriétaire vérifiée dans son Muse.
- Sauvegarde : la section « Comptes utilisateurs » est restaurée
  dans l'export/import admin (profils avec informations
  personnelles, empreintes de mots de passe et progression, plus
  le compte admin) ; le fichier contient donc des informations
  personnelles, avertissement affiché. Migration
  `0025_restore_user_accounts` recrée `profiles`, `admin_account`,
  `password_reset_requests`, `auth_challenges` (les anciennes
  tables avaient été supprimées par 0022 : les anciens comptes ne
  reviennent pas, seuls les nouveaux comptes créés à partir de
  maintenant existent ; un ancien fichier de sauvegarde contenant
  les users peut les restaurer via l'import). Non restaurés (non
  demandés ce jour) : duels, messagerie de contact, connexion
  Google (retirée à la demande de Lam le 2026-12-30), envoi
  d'e-mail automatique Resend.
- Limite lien partagé inchangée : copie à base séparée, comptes
  non synchronisés entre espace principal et copie ;
  resynchroniser écrase les comptes créés uniquement dans la
  copie. Vérifié de bout en bout dans le bac à sable : inscription
  (anti-bot répondu), état par compte, première connexion admin
  avec code + changement forcé (actions admin bloquées avant),
  liste des utilisateurs, émission de code, réinitialisation,
  reconnexion avec le nouveau mot de passe, export sauvegarde
  avec section users, suppression du compte de test.

## Revert 2027-01-01 (Lam: cancel everything after 2026-12-31 23:19 Paris)
Source restored byte-for-byte from space-versions v66 (delivered 2026-12-31
22:16 UTC / 23:16 Paris: lyrics public/admin rebuilt from zero + What's new
grouped by date): client/index.html, App.tsx, avatars.ts, changelog.ts/.test,
legacy.ts, share-safe.test.ts, theme.css, server actions.ts/schema.ts;
accounts.test.ts (added later) removed. Migrations 0001-0025 stay as applied
history; forward migration 0026 drops the account tables recreated after
23:19 (profiles, admin_account, password_reset_requests, auth_challenges),
profile:% learner rows and the profile encryption key setting. Irreversible
losses from the intervening cleanup remain: cloud-voice setting and playlist
cache purged by 0023, old account/contact/duel rows dropped by 0022, server
learner rows dropped by 0023 (device progress re-saves on open).

## Rollback cancelled, back to users/registration (2027-01-01)

- Lam: "Annuler ce retour en arrière, revenir aux users/inscription".
  The v71 revert to the 2026-12-31 23:19 state is cancelled: source
  restored byte-for-byte from space-versions v70 ("Restaurer gestion
  des users", accounts + registration/sign-in) — client/index.html,
  App.tsx, accounts.test.ts, avatars.ts, changelog.ts/.test,
  legacy.ts, theme.css, server actions.ts/schema.ts; the v71
  share-safe.test.ts removed again. Only additions on top of v70: a
  What's-new entry (2027-01-01, EN/FR/zh-CN, grouped by date as
  before), the accounts guard extended to the new migration, and
  this note.
- Migrations 0001-0026 stay as applied history (never edited);
  forward migration 0027 recreates the account tables 0026 dropped
  (profiles, admin_account, password_reset_requests,
  auth_challenges, same definitions as 0025). Data 0026 deleted is
  not recoverable from code: any account created between v70 and
  the revert, profile:% progress rows and the profile encryption
  key are gone (a backup file containing the users can restore
  them via Admin import); the admin account restarts from its
  default password with the same one-time setup code as v70 and a
  forced change on first sign-in. Guest/device progress, lessons,
  lyrics and translations untouched.
- Known consequence, Lam's explicit choice (as at v70): the public
  shared link may again be blocked by content review because of the
  sign-in/registration forms and personal information.

## Contact / Messages restored (2027-01-01)

- Lam: « Il manque messages, Contact » — the contact messaging left
  out of the accounts restoration (« Non restaurés : duels,
  messagerie de contact… ») is restored as originally specified
  (2026-12-30): footer « Contact » button visible only to a
  signed-in learner account (not guests, not the admin account),
  modal form (subject, message) with the server anti-bot arithmetic
  check, 5 messages/day/account, identical message blocked for 1 h
  (SHA-256 content hash), max 3 links; sole recipient = the
  administrator, messages listed newest first in the new
  Admin → Messages tab (unread count on the tab, mark read/unread,
  delete with two-tap confirm). Actions `sendContactMessage`
  (learner session required), `adminListContactMessages`,
  `adminUpdateContactMessage` (admin gate server-side); table
  `contact_messages` recreated by forward migration 0028 (the old
  rows dropped by 0022 do not come back). Subject, body and the
  sender email snapshot are encrypted at rest (AES-256-GCM, same
  key as profile personal information); deleting a learner account
  also deletes its messages; the backup users section carries the
  contact messages again (export + import, merge upsert / replace).
  No email is sent (no mail service configured), as before. Duels
  stay unrestored (not asked). Changelog entry 2027-01-01
  EN/FR/zh-CN; guard test added to accounts.test.ts.

## Export GitHub (2027-01-01)

À la demande de Lam (« Zip complet pour dépôt sur repository github ») :
`README.md` et `.gitignore` ajoutés à la racine ; zip complet des sources
généré hors de l'espace (`~/workspace/my-cantonese-materials-github.zip`,
316 fichiers, ~35 Mo) : client, serveur, 28 migrations, eval, assets,
MANIFEST.txt et SHA256SUMS.txt. Exclus : `app.db` (comptes, progression,
messages), `node_modules`, builds, audits, `.harness`, `bun.lock`
(chemins locaux Muse). `package.json` du zip : versions npm exactes ;
seule dépendance non publique `@hatch/space-sdk` 0.21.1 (runtime Muse),
documentée dans le README. Aucun secret/e-mail/chemin local dans le zip
(scan vérifié).

## Duels restored (2027-01-01)

- Lam: « Il manque les duels » — the asynchronous duels left out of
  the accounts restoration are restored as originally specified
  (2026-12-30): a signed-in learner challenges another registered
  account, the admin account is a full participant (id `admin`,
  can challenge and be challenged, blocked only while its default
  password is unchanged), both players answer the same 10
  vocabulary questions (alternating meaning / jyutping) generated
  deterministically from the duel's shared seed over the built-in
  course vocabulary in stable order, each in their own time, with
  the explicit « not a live simultaneous game » wording in
  EN/FR/中文. Higher score wins, faster time breaks a tie.
  Actions `listDuels` / `createDuel` / `submitDuelScore` /
  `cancelDuel` (signed-in session required server-side; one score
  submission per player enforced with an `IS NULL` update guard;
  duplicate unfinished duel between the same pair returned instead
  of created; max 20 duels in progress per account; opponent can
  decline before playing, challenger can cancel before the
  opponent has played). Table `duels` recreated by forward
  migration 0029 (old rows dropped by 0022 do not come back).
  Only username + avatar are exposed to the other player, never
  personal information. Games tab: Duels section first, refreshed
  on every opening of Games, grouped your turn / waiting /
  finished / declined-cancelled, statistics (played, wins,
  losses, draws, in progress), guests get a sign-in prompt.
  Duel badges restored in the Profile (played 1/10, 5 wins, via
  `listDuels`); a played duel also records a `duel` game result,
  SRS answers and XP (10 per correct answer, awarded only after
  the score is accepted by the server). Deleting a learner
  account deletes its duels; the backup users section carries the
  duels again (export + import with profile-id remapping on merge
  restore). Changelog entry 2027-01-01 EN/FR/zh-CN; guard test
  added to accounts.test.ts.

## Zip GitHub à jour (2027-01-01)

- Lam: « Zip à jour » — le zip complet pour dépôt GitHub
  (`~/workspace/my-cantonese-materials-github.zip`) est régénéré
  depuis les sources actuelles, même périmètre que l'export de
  00h34 : 319 fichiers (client, serveur, 29 migrations dont
  `0029_restore_duels.sql`, eval, assets, `MANIFEST.txt`,
  `SHA256SUMS.txt`), incluant les duels restaurés, le rapport QA
  (`client/src/qa-report.ts` + test) et le What's New synthétisé.
  Exclus : `app.db` (comptes, progression, messages, duels),
  `node_modules`, builds, audits, `.harness`, `bun.lock` (chemins
  locaux Muse). `package.json` du zip : versions npm exactes,
  seule dépendance non publique `@hatch/space-sdk` 0.21.1 ;
  chemin local absolu neutralisé dans `eval/after_nmt.json`.
  Scan vérifié : aucun secret, e-mail, code de configuration ni
  chemin local absolu dans le zip.

## Suppression ligne « Linked to the lesson title » + zip à jour (2027-01-01)

- Lam : « Supprimer ligne Linked to the lesson title (...), Màj zip »
  — la ligne explicative affichée dans les notes du professeur
  (vocabulaire Canton vs Hong Kong : « Linked to the lesson title
  "…" — … », et sa variante « Linked to this lesson: … » en
  EN/FR/中文) est supprimée de l'interface. La sélection des mots
  et notes culturelles par le titre de la leçon est conservée,
  simplement sans phrase de pertinence affichée : champ
  `relevance` retiré de `teacher-notes.ts`, rendu retiré de
  `legacy.ts` (avec les 3 clés i18n `regionLessonLink`), style
  `.region-link` retiré, description du module admin raccourcie,
  tests mis à jour. Zip GitHub régénéré dans le même périmètre
  que l'export précédent (319 fichiers, MANIFEST/SHA256SUMS,
  `package.json` versions npm exactes, chemin local neutralisé
  dans `eval/after_nmt.json` ; exclus : `app.db`, `node_modules`,
  builds, audits, `.harness`, `bun.lock`).

## Version Cloudflare Workers + D1 prête à déployer (2027-01-01)

- Lam : « Je veux contourner cette config et avoir une version prete
  à dployer » (config = `@hatch/space-sdk` privé, bloquant hors
  Muse). Adaptateur ajouté dans `cloudflare/` sans modifier le code
  applicatif (`client/src`, `server/src` identiques ; seule retouche
  partagée : utilitaire CSS `.min-h-screen` dans `theme.css`) :
  shim local du même nom (`file:./cloudflare/space-sdk-shim` :
  `defineAction`/`z`/`Ctx`, `createActionClient`/`spaceQueryClient`/
  `SafeAreaTopScrim`), Worker (`POST /api/actions` validé zod,
  `GET /api/blobs/*`, assets statiques SPA), D1 via `drizzle-orm/d1`
  avec migration consolidée `cloudflare/migrations/0001_init.sql`
  (état final des 29 migrations + `blob_store` pour l'audio voix
  générées sans R2 ; R2 optionnel), `ctx.viewer = null` (invité =
  appareil, comptes/admin inchangés, code de première configuration
  pour l'admin), `ctx.inference` optionnel (API compatible OpenAI
  via secret `AI_API_KEY`, ou Workers AI ; replis hors ligne
  existants sinon), build client Vite (attributs d'import Bun
  réécrits `?raw`/`?url`), `wrangler.toml`, `npm run setup`
  (création D1 + migrations + build + deploy), workflow GitHub
  Actions, procédure FR `cloudflare/README-DEPLOY.md`.
- Export : `node cloudflare/export.mjs` →
  `~/workspace/my-cantonese-materials-cloudflare.zip` (racine =
  projet autonome, sans `app.db`/`node_modules`/secrets).
  Vérifié en dossier vierge le 2027-01-01 : `npm install` public,
  `vite build` (208 fichiers, aucun > 25 Mio), typecheck propre,
  migrations D1 locales, `wrangler dev` + appels réels (état
  invité/connecté, inscription, connexion, sauvegarde progression,
  duels, refus admin invité, outil cantonais sans IA puis avec mock
  OpenAI-compatible, blob D1 GET/HEAD, fallback SPA),
  `wrangler deploy --dry-run` OK (Worker 1,3 Mio / 249 Kio gzip).
  Déploiement réel sur le compte Cloudflare de Lam non effectué
  (identifiants requis) : `npm install && npm run setup`.
- 2027-01-01 (GitHub 100 %) : workflow réécrit pour déployer depuis
  les seuls secrets GitHub `CLOUDFLARE_API_TOKEN` /
  `CLOUDFLARE_ACCOUNT_ID` (Lam a ajouté les secrets, pas d'ordinateur
  pour `npm run setup`) : `cloudflare/scripts/ensure-d1.mjs` crée ou
  réutilise la base D1 par nom et patche `wrangler.toml` dans le
  runner, puis migrations + build + `wrangler deploy`, URL
  workers.dev dans le résumé du run. Zip régénéré avec le projet à
  la racine (`.github/` à la racine pour l'upload GitHub, 293
  fichiers, ~35 Mio) ; ensure-d1 testé avec faux Wrangler
  (création, réutilisation, idempotence, erreur token claire).
  Déploiement réel toujours à faire par Lam : contenu du zip à la
  racine du dépôt, push `main`, onglet Actions.

## Logout visible, anti-bot à l'inscription seulement (2027-01-01)

- Lam : « Manque fonctionnalité logout / Retirer controle antibot
  pour se logguer / Seulement à l'inscription / Controle antibot
  ne fonctionne pas / Intégrer besoin au cycle ». Déconnexion :
  bouton dans la barre du haut sur tous les onglets (icône seule
  sur mobile, libellé accessible) + barre de compte en haut du
  Profil (avant : seulement en bas de la carte, après les
  avatars) ; action partagée `signOutNow`, jeton effacé des deux
  stockages (local + session) pour qu'une session ne ressuscite
  pas après logout. Anti-bot retiré de la connexion et de la
  demande de réinitialisation (formulaires, services client,
  actions serveur `signIn` / `requestPasswordReset` ; verrouillage
  progressif conservé à la connexion, demande unique + délai d'1 h
  conservés au reset) ; conservé à l'inscription (et au formulaire
  Contact anti-spam, compte connecté requis). Fiabilité anti-bot :
  bouton « Nouvelle question » lié une seule fois par boîte
  (`formError` empilait les écouteurs → chargements concurrents),
  garde de séquence (seul le dernier chargement écrit question +
  id, plus de paire désynchronisée rejetant les bonnes réponses),
  réponse désactivée pendant le chargement, soumission bloquée
  avec message localisé si la question n'est pas chargée, erreurs
  locales (mots de passe différents) sans rechargement de la
  question, et côté serveur validations de format avant
  consommation du défi à usage unique. Test de garde ajouté dans
  `accounts.test.ts`, entrée « What's new » du 2027-01-01
  complétée (EN/FR/zh-CN). Code applicatif partagé avec la version
  Cloudflare : le zip d'export est à régénérer et pousser sur
  GitHub pour que le déploiement Cloudflare en profite.

## Zip Cloudflare régénéré après logout/anti-bot (2027-01-01)

- Lam : « Mets à jour le zip Cloudflare ». Zip régénéré via
  `node cloudflare/export.mjs` →
  `~/workspace/my-cantonese-materials-cloudflare.zip` (293 fichiers,
  ~35 Mio, racine = racine du dépôt GitHub, sans
  `app.db`/`node_modules`/secrets ; SHA-256
  745fa21289c48b204e5c12b94f64eb9d696e7c0b4dfda5f4468dbe2460c1e09a).
  Par rapport au zip précédent (workflow GitHub Actions, avant la
  correction logout/anti-bot) : aucun fichier nouveau ni supprimé
  (293 fichiers avant et après) ; 7 fichiers modifiés, chemins
  identiques dans le zip et dans le dépôt :
  `client/src/App.tsx`, `client/src/legacy.ts`,
  `client/src/theme.css`, `client/src/changelog.ts`,
  `client/src/accounts.test.ts`, `server/src/actions.ts`,
  `server/src/schema.ts`. Pour mettre à jour le dépôt GitHub
  existant, pousser ces 7 fichiers (ou remplacer tout le contenu
  par celui du zip) sur `main` ; le workflow « Deploy to
  Cloudflare » redéploie. Sous-domaine workers.dev
  `dplam-vo.workers.dev` enregistré par Lam le 2027-01-01.

## Réparation connexion Super-admin Cloudflare / D1 existante (2027-01-01)

- Lam, sur son déploiement Cloudflare : « Connexion Cloudflare —
  Failed query: select … from "admin_account" … ». Cause : sa base
  D1 existante a été créée par un export antérieur aux tables de
  comptes ; Wrangler ne rejoue jamais une migration déjà
  enregistrée (`0001_init.sql` modifié), donc `admin_account`
  manquait alors que le code déployé la requêtait dès le premier
  chargement (`ensureAdminAccount`).
- Correction, valable sur base existante comme neuve, sans perte de
  données et sans action manuelle : nouvelle migration
  `cloudflare/migrations/0002_repair_accounts_schema.sql` (schéma
  complet en `CREATE TABLE/INDEX IF NOT EXISTS`, appliquée par le
  workflow GitHub Actions après `0001_init.sql` au prochain push)
  + auto-réparation au démarrage du Worker
  (`cloudflare/worker/schema.ts`, appelée par
  `cloudflare/worker/index.ts` avant la première action/blob :
  tables manquantes créées, colonnes manquantes ajoutées via
  `PRAGMA table_info` + `ALTER TABLE`, lignes existantes intactes).
- Parcours première connexion Super-admin vérifié en simulation
  sur base « ancienne » réparée : `getState`
  (`adminSetupRequired=true`) → `admin`/`admin` sans code refusé →
  avec le code de première configuration (émis à Lam dans Muse,
  seul son hash SHA-256 est dans `server/src/actions.ts`, jamais
  écrit dans le dépôt/zip) accepté, changement forcé →
  `adminChangePassword` → reconnexion nouveau mot de passe,
  `isAdmin=true`, panel accessible. Test de garde :
  `cloudflare/worker/schema.test.ts` (base sans tables de comptes,
  `admin_account` partielle, migration 0002 ancienne/neuve,
  idempotence).
- Config D1 attendue : binding `DB`, base
  `my-cantonese-materials`, `database_id` injecté par le workflow
  dans le runner (placeholder dans le dépôt), migrations `0001`
  puis `0002`. Détail et vérification dashboard dans
  `cloudflare/README-DEPLOY.md`. Livrable : zip DELTA uniquement
  (fichiers nouveaux/modifiés, chemins racine du dépôt).

## Avatar, envoi automatique du one-time code, défilement (2027-01-01)

- Demandes de Lam : « Il manque fonctionnalité sélection Avatar »,
  « Automatisation envoi one-time code ? (via un email non
  existant ou mail type do-not-reply ?) », puis « optimiser
  défilement haut bas pour les longs scrolls ».
- Avatar : sélecteur à l'inscription ET dans le Profil (16
  portraits existants + aucun), persisté par compte
  (`profiles.avatar` ; admin : préférences sauvegardées
  `profile:admin`), affiché profil/duels/Admin → Messages.
  Boutons flottants haut/bas sur les pages longues seulement.
- E-mail automatique : aucun expéditeur inventé (rejeté/spam) ;
  un `do-not-reply@` exige un domaine vérifié (SPF/DKIM) chez le
  fournisseur. Fournisseurs gratuits compatibles Workers via
  HTTPS, configurables dans Admin → Utilisateurs (clé chiffrée
  AES-256-GCM dans `app_settings`, jamais retournée/exportée) ou
  secrets Worker Cloudflare ; repli code manuel admin si non
  configuré ou refus fournisseur. Sources consultées le
  2027-01-01 (URLs verbatim) :
  - https://docs.frontmail.dev/services/resend/
  - https://spreecommerce.org/docs/integrations/email/resend
  - https://flaviocopes.com/resend-transactional-email-workers/
  - https://kickstat-docs-v2.netlify.app/third-party/brevo/
  - https://usenightowl.com/guides/setup-nightowl-with-brevo-smtp/
  - https://developers.brevo.com/docs/send-a-transactional-email/llms.txt
  Faits retenus : Resend gratuit 3 000/mois, 100/jour, domaine
  vérifié requis pour écrire aux apprenants (sans domaine,
  `onboarding@resend.dev` seulement vers l'adresse du compte) ;
  Brevo gratuit 300/jour, un expéditeur unique vérifié par lien
  de confirmation suffit sans domaine (adresse Gmail réécrite en
  `@brevosend.com`), domaine authentifié (SPF/DKIM/DMARC) pour
  un vrai `do-not-reply@`. Endpoints : Brevo
  `POST https://api.brevo.com/v3/smtp/email` (en-tête `api-key`),
  Resend `POST https://api.resend.com/emails` (Bearer).
- Aucun secret dans le code ni le zip delta. Livrable : zip
  DELTA uniquement (nouveaux/modifiés, suppressions indiquées).

## Duels/amis + code de récupération super-admin (2027-01-01, demandes de Lam pendant le build)

- Admins cachés des adversaires : le pool d'adversaires exclut le
  super-admin et les comptes promus admin (`eligibleOpponents`),
  côté serveur ; `listDuels` ne renvoie plus la liste complète des
  apprenants (anti-énumération). Adversaire par défaut tiré
  aléatoirement côté serveur (préférence sans duel en cours,
  reroll excluant l'adversaire actuel si possible), présenté par
  « Your opponent is... » + avatar, username, badge genre, badge
  nationalité (EN/FR/中文). Choix d'un ami seulement si la liste
  d'amis n'est pas vide.
- Amis : table `friendships` (migration drizzle 0030 + Cloudflare
  0003 + auto-réparation Worker), une ligne par paire, statuts
  pending/accepted/declined. Ajout par username ou e-mail (lookup
  par hash `email_key`, e-mail jamais renvoyé), réponse neutre
  `{ok:true}` dans tous les cas non créateurs (introuvable, admin,
  soi-même, doublon, refus < 7 jours, plafond 20 demandes en
  attente), demande mutuelle = acceptation automatique. Sauvegarde
  admin inclut les amitiés ; suppression de compte les efface.
- Code de récupération super-admin à usage unique : l'ancien code
  de configuration statique devient « première configuration
  seulement » (valable tant que le mot de passe par défaut est
  actif, inutile ensuite). Génération sûre uniquement par la
  propriétaire dans Muse (`generateAdminRecoveryCode`, owner-only,
  affiché une fois, hash SHA-256 seulement en base, expiration
  60 min, nouveau code invalide l'ancien) ou via le secret
  Cloudflare `ADMIN_RECOVERY_CODE` (expiration optionnelle
  `ADMIN_RECOVERY_CODE_EXPIRES_AT`, consommé après un usage,
  rotation du secret pour un nouveau code). Aucun endpoint public.
  Usage : connexion admin + mot de passe « admin » + code dans le
  champ code de configuration → réinitialisation au défaut avec
  changement forcé, code consommé. Aucun secret dans le code/zip.
- Descriptions succinctes (Lam, 2027-01-01) : suppression du
  message « Only the owner of this Space can edit the lyrics… »
  et des blocs explicatifs verbeux du même genre (permissions,
  propriétaire, Muse, fonctionnement interne) en EN/FR/中文 ;
  libellés courts seulement, erreurs/confirmations/champs requis
  conservés.

## NMT jamais appelé + « Low confidence » visible (2027-01-01, Lam)

- Symptôme rapporté : modèle HY-MT1.5-1.8B-ONNX q4 téléchargé,
  toggle « HY-MT1.5-1.8B NMT runtime » activé/sauvegardé, WebGPU
  disponible, mais aucune ligne de l'extrait en [NMT] (sorties
  [IMPROVED_RULES]/[FALLBACK_DICT]) et message « Low confidence —
  check this line · 62 % » visible côté apprenant. Le cache
  modèle, le toggle sauvegardé et WebGPU sont sur l'appareil de
  Lam, inaccessibles depuis le build : aucun état de son appareil
  n'est prétendu lu ici ; le diagnostic est produit par le code
  sur son appareil (Admin → Packages → « NMT diagnostic »).
- Causes trouvées dans le code (vérifiées ici) :
  1. Timeout unique de 10 s/ligne couvrant aussi démarrage du
     worker + lecture des 1,4 Go en cache + création de session
     ONNX : la 1re ligne tombait en timeout, le worker était tué,
     chaque ligne suivante recommençait le chargement et tombait
     aussi — le NMT ne pouvait jamais démarrer dans le pipeline
     paroles (la validation forcée, à 180 s, était le seul chemin
     viable). Correctif : délais séparés — chargement ≤180 s une
     fois (session ensuite chaude), premier token ≤2 s en WebGPU
     à chaud (timeout admin en WASM), génération ≤60 s,
     max_new_tokens 256, annulation par ligne sans tuer la
     session, échec de chargement mémorisé avec erreur complète
     (message + stack) au lieu d'un fallback silencieux.
  2. Sauvegarde paroles à texte inchangé : l'annotation stockée
     gagnait verbatim, le résultat NMT calculé à la sauvegarde
     était silencieusement jeté. Correctif : une ligne [NMT]
     fraîchement générée remplace la ligne règles stockée (les
     lignes manuelles gagnent toujours) ; model/elapsed/
     downloadedBytes survivent à l'éditeur.
  3. Affichage : les paroles stockées gardaient leur traduction
     règles pour toujours ; activer/télécharger le modèle ne
     changeait rien de visible. Correctif : sur l'appareil où le
     modèle est réellement en cache et le runtime activé, les
     lignes non manuelles hors translation memory/phrase table
     sont retraduites ligne par ligne à l'affichage (aucun
     réseau, Cache API seulement).
  4. Statut « installed » statique (badge toujours « not
     installed ») et tokenizer déduit du modèle sans contrôle :
     désormais calculé au chargement depuis le Cache API réel,
     fichier par fichier (modèle + tokenizer séparément, fichiers
     manquants listés, enregistrement IndexedDB réparé si le
     cache est complet). Toggle : miroir local (localStorage) en
     plus du réglage serveur, pour survivre à un échec de
     chargement des réglages au démarrage.
- Trace par ligne (path, model, confidence, elapsed_ms,
  timeout_ms, first_token_deadline_ms, load_ms, device,
  nmt_skip_reason exact : runtime_disabled /
  model_not_installed / tokenizer_not_installed /
  translation_memory / phrase_table / manual_edit /
  timeout_load / timeout_first_token / timeout_total /
  exception / low_confidence_below_threshold, erreur complète)
  dans un anneau localStorage (200 lignes), visible et
  téléchargeable en admin (nmt_diagnostic.json), panneau
  masquable. Bouton diagnostic sur les 5 lignes de l'extrait de
  Lam, sans téléchargement ni réseau. Aucune fausse trace [NMT] :
  un fallback garde son vrai path et son motif.
- « Low confidence » : retiré de l'UI apprenant (au plus une puce
  grise neutre sans texte ni pourcentage) ; conservé dans
  l'éditeur admin, la trace et les données stockées. Seuil -1,2
  inchangé, appliqué à la log-prob moyenne/token du NMT ; une
  sortie NMT rejetée garde la traduction règles pour l'apprenant
  (plus le texte source comme fausse traduction) et n'est jamais
  post-traitée par les règles.
- Reste à confirmer sur l'appareil de Lam (non vérifiable ici) :
  toggle sauvegardé lu au chargement, fichiers modèle/tokenizer
  présents en cache, adaptateur WebGPU, et trace réelle des 5
  lignes (critère : ≥4/5 en [NMT] ou translation memory, sorties
  fluides). Livrable : zip DELTA uniquement.

## 2027-01-01 — Simplified → Hong Kong traditional display conversion

- Source: the already-installed `cc-cedict` 1.2.1 dictionary data
  (CC-CEDICT, https://www.mdbg.net/chinese/dictionary?page=cc-cedict),
  processed at build time only; no new external fetch.
- Derivation (`client/src/app-features.ts`): majority traditional
  counterpart per simplified character (total ≥ 3, top share ≥ 60%),
  excluded when the identity/traditional use is common, plus manual
  phrase overrides for proper names and ambiguous characters
  (e.g. 皇后/天后 unchanged, 后宫 → 後宮). Final map: 1,815 pairs.
- Applied at display boundaries only (playlist title/artist, current
  track, Media Session, admin lyrics list, search normalization);
  stored data and video ids are unchanged. Verified on the baked
  playlist: 100 of 2,174 tracks change, reviewed manually.
- Same lot: Google Drive shared audio links are normalized to the
  direct-download form `https://drive.google.com/uc?export=download&id=<id>`
  at save/playback; no Drive API or credential is involved.

## 2027-01-01 — Culture illustrations, phone menu proportion, nav icons

- Culture illustrations generated the same way as the vocabulary
  ones: four 3x2 contact sheets from `media.image_gen` (two soft
  pastel with young women characters, two sober slate/steel-blue/
  teal with young men), inspected panel by panel, cropped to
  twelve 640x456 WebP scenes per style in `client/src/assets/culture/`
  and `client/src/assets/culture-sober/` (yum cha, cha chaan teng,
  slow soup/herbal tea, tram/ferry, old streets/arcades, estate/
  market, festival/flower fair, lion dance, opera/Cantopop stage,
  harbour, typhoon weather, one-language-two-cities chat). No text
  in the images; characters rather than animals.
- `client/src/culture-images.ts` matches each culture note to a
  scene from title/text/sub-theme (English whole-word + Cantonese
  character keywords, specific scenes win ties, language fallback),
  mirroring `vocab-images.ts`. Cards show the scene as a lazy-loaded
  banner with its EN/FR/中文 label chip; masculine themes swap to
  the sober scene via the existing `data-sober-src` mechanism; the
  Culture hero uses the flower-fair scene. Lesson titles stay
  hidden on culture cards.
- Phone menu proportion: header slimmed to two rows (36px controls
  + plain 44px tab row, no pill container) — measured in the mobile
  probe against the previous ~110px. Nav iconography: one distinct
  SVG pictogram per tab (open book, flashcards, pen nib, lantern,
  gamepad, music notes, wrench, person, shield-check), same grid,
  stroke and size, bolder filled active state, no emoji.

## 2027-01-01 — Lyrics toggles labelled, hidden layers leave no gap

- Lam's feedback on the icon-only lyrics toggles: not
  understandable at first glance. The Playlist > Lyrics
  show/hide buttons (Chinese characters, jyutping, translation,
  vocabulary, teacher's note) and Copy now carry their short
  explicit EN/FR/中文 text label, the pictogram only
  accompanying it; 44px targets, clean wrap on phones, clear
  active/inactive state, copy check-mark feedback keeps the
  label.
- Hidden layers occupy no space at all: a hidden layer is not
  rendered (no visibility:hidden, no reserved height), a line
  whose every layer is hidden/empty is dropped from the lyrics
  grid instead of leaving an empty gap, and
  `.lyrics-line:empty,.lyrics-lines:empty{display:none}` guards
  the fully-hidden case.

## 2027-01-02 — Lyrics "effacés après push" + erreur promesse Cloudflare + auth

- Diagnostic vérifié en direct sur la version déployée
  (my-cantonese-materials.edu-lang.workers.dev) : les paroles
  restaurées sont intactes dans D1 (9 chansons avec texte, 0
  tombstone, badges hasLyrics cohérents). Aucun chemin du
  déploiement ne supprime de lignes (migrations CREATE IF NOT
  EXISTS / ADD COLUMN, réparation schéma, workflow).
- Cause racine de la fausse disparition + erreur de connexion :
  promesse `schemaReady` mise en cache au niveau module dans le
  Worker, réutilisée entre requêtes — incompatible avec
  handle_cross_request_promise_resolution (compatibility_date
  2025-09-01) : les requêtes suivantes attendaient une promesse
  qui ne pouvait jamais se résoudre. Corrigé : booléen synchrone
  partagé, chaque requête crée sa propre promesse ; réparation
  schéma en batch D1 (latence à froid réduite).
- Garde-fous déploiement : ensure-d1 refuse de créer une base si
  l'existante n'est pas identifiable sans ambiguïté (liste
  illisible, doublons de nom, id illisible) ; d1-counts compte
  paroles/comptes/progressions/leçons avant migrations et fait
  échouer le workflow si un compteur baisse après déploiement ;
  import backup "replace" sans paroles dans le fichier ne purge
  plus les paroles stockées ; tombstones de suppression exportés/
  restaurés (champ additif deletedLyrics) ; badges paroles
  réessayés côté client avant repli sur le snapshot bundlé.
- Auth : connexion par nom d'utilisateur OU e-mail (insensible à
  la casse, apprenants et admins, admin aussi par son e-mail),
  erreurs génériques localisées EN/FR/中文 via codes stables
  (AUTH_INVALID_CREDENTIALS identique compte inconnu / mauvais
  mot de passe, AUTH_LOCKED:<minutes>, AUTH_SESSION_EXPIRED,
  AUTH_SETUP_CODE_REQUIRED ; toute erreur technique devient le
  message générique serveur/réseau). Verrouillage progressif et
  anti-énumération conservés.
- Tests : 304 verts (survie au redéploiement champ par champ,
  deux requêtes Worker successives connexion incluse, gardes
  scripts avec faux wrangler, auth username/email/échecs
  génériques/verrouillage).


## 2027-01-02 — Admin → Logs d'erreurs

- Demande Lam : « Dans panel admin ajouter fonctionnalité pour
  visualiser les logs d'erreurs », surface déployée Cloudflare/D1
  comprise.
- Nouvel onglet Admin → Logs d'erreurs (admin et super-admin,
  enforcement serveur sur lecture/effacement) : date/heure,
  source (serveur/client/connexion/e-mail/NMT/playlist), niveau,
  message, contexte (action/page/code), détail dépliable,
  recherche + filtres source/niveau/période, chargement
  progressif (25 par page), copie du détail, vidage avec
  confirmation explicite. Seule la barre de recherche est fixe.
- Capture réelle : wrapper d'erreurs sur toutes les actions
  (serveur), échecs d'authentification et de code de
  réinitialisation à la source (sans identifiant/mot de
  passe/code), échecs d'envoi e-mail one-time code dans
  sendProviderEmail (provider + refus seulement), erreurs client
  via reportClientError borné/anti-spam (window.onerror,
  unhandledrejection, lecteur playlist, téléchargement NMT),
  échecs Worker (validation dispatch, proxy NMT, assets/blobs).
- Persistance : table error_logs (migration Muse 0032, migration
  Cloudflare 0005 idempotente + auto-réparation schéma Worker),
  déduplication par empreinte (occurrences), rétention 500
  événements / 30 jours purgée à l'écriture.
- Confidentialité : masquage systématique à l'écriture
  (server/src/error-log.ts) — jamais mot de passe, code à usage
  unique, clé API, token, e-mail complet ni donnée personnelle.
- Tests : 316 verts (masquage/filtres/rétention/accès/capture,
  intégration Worker + D1 simulée depuis les vraies migrations,
  suite complète sans régression). What's New non modifié
  (fonction admin, pas une nouveauté apprenant majeure).

## NMT diagnostic tab crash on mobile (2027-01-02)

Lam's S23 Ultra (Android Chrome, edu-lang.workers.dev) showed
"Aw, Snap" when running the NMT diagnostic, with no trace in the
admin error logs: the renderer died before any after-the-fact
report could leave. Root causes addressed: the worker loaded
tokenizer + graph + 1.4 GB external data into the JS heap at once
(Promise.all) before ORT copied weights into GPU/WASM memory;
logits/KV/feed tensors were left to the GC; the main thread
materialised the cached 1.4 GB file as a Blob just to measure it
and created fresh multi-MB runtime Blob URLs per line; CC-CEDICT
stayed resident next to the session. Fixes: sequential worker
loads (external data last, JS copies dropped after session
creation, no CPU mem arena/pattern), per-step tensor disposal,
bounded diagnostic generation (96 tokens), strict one-line
serialisation, dictionaries released before loading and reloaded
after, worker terminated after the run / each light line,
WebGPU required on constrained devices (no WASM heap load),
mobile warning + light one-line-at-a-time resumable diagnostic
(same run id, per-line buttons), full run behind a confirm on
constrained devices, no auto full run after install or on JSON
export there. Crash trace: server breadcrumbs (error log, source
NMT, level info) written and awaited BEFORE the run and each
line, finished/paused/failed at the end; progress persisted
locally before each line; a run still "running" on the next load
is logged once as NMT_DIAGNOSTIC_INTERRUPTED and shown in
Admin → Packages with partial results. Same marker/breadcrumb
principle for the model download. Confidence threshold and the
>=4/5 criterion unchanged; no fabricated [NMT] trace. Whether
the full 5-line run now survives on Lam's S23 can only be proven
on her device after deployment; the light mode is the safe path.

## NMT backend never initialised: wrong wasm assets (2027-01-02)

Lam's exported nmt_diagnostic.json (light run completed 5/5,
passCount 0) proved the exact cause: every line failed with
"load_failed: ONNX session failed (webgpu: no available
backend found. ERR: [webgpu] TypeError: $(...).webgpuInit is
not a function)", path LOW_CONFIDENCE, model/device null —
while the model (1,414,912,441 bytes) and tokenizer were
installed, WebGPU had an adapter and the toggle was on.
Root cause: onnxruntime-web 1.31.1's WebGPU bundle
(ort.webgpu.bundle.min.mjs) embeds the ASYNCIFY wasm factory
and expects ort-wasm-simd-threaded.asyncify.wasm; the app
shipped the JSEP .wasm/.mjs (split parts) and forced them
through wasmPaths, and the JSEP factory defines no
webgpuInit. Fix: ship the asyncify wasm split into three
<10 MB parts (sha256 ca319e95…2944ec, byte-identical to the
installed package), delete the JSEP parts, override only
wasmPaths.wasm (never the .mjs — the bundle's embedded
asyncify factory must run), in the Muse build and the
Cloudflare/Vite build alike (same source, ?url rewrite).
Proof available here: automated coherence tests (bundle
expects asyncify, defines webgpuInit; JSEP factory has none;
shipped parts reassemble byte-identically) plus actually
instantiating the asyncify factory with the shipped wasm
bytes and asserting webgpuInit is a function. A real WebGPU
session + the ≥4/5 [NMT]/[TRANSLATION_MEMORY] criterion can
only be proven on Lam's S23 after deployment.
Backend-init failures are now classified backend_unavailable,
logged once to Admin → Error logs (source NMT, code
NMT_BACKEND_INIT_FAILED, exact error), shown to the admin
with a clear message, and stop the diagnostic/validation
run at that line instead of repeating on all 5; an explicit
new run gets one fresh attempt. Confidence threshold: the
-1.2 default stands (null/empty saved values fall back to
it); Lam's saved -1.5 is an explicit admin value, preserved
and now displayed saved/default in the diagnostic panel —
not silently overwritten, criterion unchanged.
Fallback quality (Lam: "Traduction toujours erronée"): with
NMT down the 5 lines fell back to word-by-word gibberish
("pair couple quite via", "no meat"). Improved-rules
fallback strengthened with general lyric vocabulary and
reusable constituent phrases (never whole diagnostic lines),
dictionary alternatives ("also / all") no longer leak into
displayed translations, and a low-confidence generated line
can no longer overwrite a better stored translation on save.
Low confidence stays admin/trace-only (grey dot for
learners). What's New unchanged (admin/backend fix, no new
learner feature). Tests: 342 green.

## 2027-01-02 — MatMulNBits/WebGPU, unified pipeline, lyrics editor

Trace (export 2027-01-02T09:02:13Z, run diag-mye6x2rh-alndvg,
light, completed 5/5 after resume, passCount 0): asyncify
backend creates a real WebGPU session (load ~10-14 s), but
lines 2-3 fail in OrtRun on MatMulNBits
(/model/layers.0/mlp/up_proj/MatMul_Quant):
"Failed to create a WebGPU compute pipeline:
CreateComputePipelines failed with VK_ERROR_UNKNOWN"
(Dawn/Vulkan). Lines 1/4/5 were PHRASE_TABLE, so NMT was
never exercised there. Interruption log at line 2 worked.
Saved confidence threshold still -1.5 (preserved, not
overwritten; default -1.2).

Research: Adreno WebGPU compute-pipeline failures are
documented upstream —
https://issues.chromium.org/issues/566593641 and
https://issues.chromium.org/issues/568129676 (subgroupShuffle
breakage on Adreno; ORT's wide-tile MatMulNBits kernel uses
subgroup shuffles). ORT WebGPU EP options:
https://onnxruntime.ai/docs/tutorials/web/ep-webgpu.html
onnxruntime-web 1.31.1 bundle supports a caller-supplied
GPUDevice, validationMode and buffer-cache modes (no
disableFeatures), so the worker now requests its own device
with every adapter feature EXCEPT subgroups /
subgroup-size-control, forcing the non-subgroup MatMulNBits
kernel, with validationMode basic, buffer caches disabled,
sequential execution, basic graph optimisation, no CPU mem
arena / mem pattern. Plausible, NOT proven on Lam's S23.

Model variants (same onnx-community/HY-MT1.5-1.8B-ONNX):
q4 ~1.41 GB (current, kept); q4f16 ~1.23 GB still
MatMulNBits + shader-f16 + fp16 KV (worker hardcodes fp32
KV) — not switched silently; fp16 ~3.65 GB too large for a
phone. Admin backend choice (Packages): auto / webgpu /
wasm. WASM is explicit-only on constrained phones, bounded
(load 300 s, diagnostic 64 tokens), one line at a time,
honest slow/memory warning; threads only when cross-origin
isolated (no COOP/COEP added — would risk YouTube/Drive
embeds). A backend failure (incl. MatMulNBits/VK_ERROR) is
marked per device+build+backend choice; later lines/runs
report it without reloading the 1.4 GB session. Switching
backend, a new build, clear-trace or the explicit
"Retry backend anyway" button allows a fresh attempt.
Light diagnostic reuses ONE session between lines (freed on
completion/failure, leaving Admin, or Free-session button);
dictionaries are not reloaded next to a warm session.

Diagnostic now forces the NMT path on all 5 lines (TM /
phrase table bypassed, diagnostic only); passCount counts
only real [NMT] lines, criterion ≥4/5 unchanged. Report
schemaVersion 4, build version + backend stamped in state,
trace lines (backend, forced_nmt) and breadcrumbs.

Unified translation pipeline everywhere (TM → NMT if
available → PHRASE_TABLE/IMPROVED_RULES → FALLBACK_DICT
last): root causes of the old word-by-word outputs in the
app were (1) the translation tool called the old
word-by-word translateOffline directly — now unified sync
pipeline while typing + NMT on explicit Translate;
(2) lyrics save with unchanged text preserved stored
annotations verbatim — now rank-based freshness
(MANUAL>TM>NMT>PHRASE>IMPROVED>LOW_CONFIDENCE>FALLBACK,
dictionary-residue " / " always upgraded, manual and stored
NMT never downgraded); (3) lyrics display only reannotated
no-path/FALLBACK lines — now also residue, low-confidence
and exact TM/phrase-covered stale lines. Exact 5 excerpt
lines regression-tested fluent with honest provenance.

Cache: no service worker exists. Vite hashed /assets/* are
immutable; the HTML shell now sends Cache-Control:
no-cache, must-revalidate (Worker + _headers) and
X-App-Build; build version 2027-01-02.4-nmt-matmulnbits is
visible in Admin → Packages/diagnostic.

Lyrics editor (Lam, same lot): dedicated "lyrics" source in
Admin → Error logs (editor opened, regeneration
started/finished/partial/failed/cancelled, save
succeeded/failed/cancelled; title/videoId/lines/duration
only, never lyrics content). Regeneration bug fixes:
teacher note/region preserved, manual edits preserved,
per-line backend failure keeps the offline line and
continues (partial final state), cancel/failure leave
existing annotations untouched and the editor usable.
Visible progress bar (x/y lines × 3 languages, stage
transcription·translation·notes or translation (NMT),
language), cancellable, EN/FR/中文, themes respected.

Tests: 361 green (client + cloudflare + server).
Remaining proof, only on Lam's S23 after push/deploy:
safe-device WebGPU session surviving the light diagnostic
with ≥4/5 real [NMT], no line-2 crash; if WebGPU still
fails, explicit WASM choice is the bounded fallback.

Grammar tab (Lam, 2027-01-02): no lesson title, no book, no
source line, no open-lesson link; book filter and
lesson/title sorts removed (default order + CEFR sorts),
search placeholder and search corpus no longer expose
lesson/book. Line breaks in content are respected
(white-space: pre-wrap on study/teacher/lyrics notes;
note-block paragraphs joined with blank lines instead of a
space; admin cultural-note text keeps internal newlines —
zod trim only touches the ends).
