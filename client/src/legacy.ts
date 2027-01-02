// Learning-app logic carried over from the existing My Cantonese Materials app
// (lessons, synced audio/script playback, vocabulary search, 5 games), with
// server-persistence hooks added at the original state-mutation points.
// @ts-nocheck
import { DATA, LESSONS, I18N, CATS_I18N } from "./course-data";
import { AUDIO } from "./audio";
import { AUDIO_TIMINGS } from "./audio-timings";
import heroImg from "./assets/hero-hk.webp";
import heroSoberImg from "./assets/hero-sober.webp";
import gamesImg from "./assets/games-characters.webp";
import gamesSoberImg from "./assets/games-sober.webp";
import { LESSON_IMAGES, LESSON_IMAGE_FALLBACK, LESSON_IMAGES_SOBER, LESSON_IMAGE_FALLBACK_SOBER } from "./lesson-images";
import { VOCAB_HERO_IMAGE, VOCAB_HERO_SOBER_IMAGE, VOCAB_THEME_IMAGES, VOCAB_THEME_IMAGES_SOBER, vocabThemeFor } from "./vocab-images";
import { CULTURE_HERO_IMAGE, CULTURE_HERO_SOBER_IMAGE, CULTURE_THEME_IMAGES, CULTURE_THEME_IMAGES_SOBER, cultureThemeFor } from "./culture-images";
import { TEACHER_NOTES, REGION_VOCAB, REGION_CULTURE, LESSON_REGION_LINKS, regionVocabFor, regionNotesForLesson } from "./teacher-notes";
import { toHongKongTraditional, playableAudioUrl, audioUrlLabel, isGoogleDriveUrl, firstNoteOccurrences, planVocabMerge, vocabIdentity, regionThemeCats, TYPICAL_HK_CAT, TYPICAL_GUANGDONG_CAT, filterStudyNotes, roleOf, canDeleteAccount, canSetRole, manualResetCodeAvailable, shouldPauseSpontaneousPlay, shouldResumeInBackground, shouldRetryYouTubeLoad, youtubeLoadRetryDelayMs, YOUTUBE_API_MAX_ATTEMPTS, YOUTUBE_PLAYER_MAX_ATTEMPTS, clampFontScale, stepFontScale, navLabelFlex, studyCardHeading, FONT_SCALE_STEPS } from "./app-features";
import { DEFAULT_MODULE_SETTINGS, PACKAGE_REGISTRY, EXPRESSIONS, normalizeModuleSettings, applyLiteraryJyutping, translateLineOffline, pickCedictGloss, cleanGloss, isBadGloss } from "./offline-modules";
import { AVATARS } from "./avatars";
import { PLAYLIST_TRACKS } from "./playlist-data";
import { SENTENCE_TRANSLATIONS, CONTENT_TRANSLATIONS } from "./lesson-translations";
import { BUNDLED_LYRICS } from "./lyrics-data";
import {
  bingLyricsButtonHTML,
  lyricsComplete as lyricsDataComplete,
  mountLyricsDisplay as mountLyricsDisplayModule,
  mountLyricsEditor as mountLyricsEditorModule,
  generatedLineReplacesStored,
  hasDictionaryResidue,
  translationPathRank,
} from "./lyrics-module";
import { APP_BUILD_VERSION } from "./build-version";
import { CHANGELOG, groupChangelogByDate } from "./changelog";
import ToJyutping from "to-jyutping";
import { nmtModels, nmtModelStatuses, downloadNmtModel, deleteNmtModel, translateWithNmt, stopNmtWorker, resetNmtLoadFailure, webGpuAvailable, formatBytes, nmtTimeouts, NMT_RUNTIME_AVAILABLE } from "./nmt";
import { NMT_EXCERPT_LINES, NMT_DEFAULT_CONFIDENCE_THRESHOLD, classifyNmtSkipReason, isNmtBackendInitFailure, recordNmtTrace, loadNmtTrace, clearNmtTrace, buildNmtDiagnosticReport, beginNmtDiagnosticRun, finishNmtDiagnosticRun, loadNmtDiagnosticRun, summarizeNmtDiagnosticRun, nmtDiagnosticNeedsRun, updateNmtDiagnosticRunProgress, pauseNmtDiagnosticRun, detectInterruptedNmtDiagnosticRun, markNmtDiagnosticInterrupted, assessNmtDiagnosticRisk, beginNmtHeavyOp, loadNmtHeavyOp, clearNmtHeavyOp, detectInterruptedNmtHeavyOp, recordNmtBackendFailure, loadNmtBackendFailure, clearNmtBackendFailure, nmtBackendFailureApplies } from "./nmt-diagnostics";
import { NMT_VALIDATION_CASES, buildNmtValidationReport, evaluateValidationCase, probeWebGpu } from "./nmt-validation";

export interface LearnerSnapshot {
  lang: string;
  xp: number;
  progress: { done: Record<string, number>; visited: Record<string, number>; linesHeard: Record<string, Record<string, number>>; lastLesson: number };
  lessonPrefs: { speed: number; speedV2?: boolean; chars: boolean; jyut: boolean; trad: boolean; gloss: boolean; trans?: boolean; lyricsChars?: boolean; lyricsJyut?: boolean; lyricsTrans?: boolean; lyricsVocab?: boolean; lyricsNotes?: boolean; avatar?: number; fontScale?: number; theme?: "auto" | "light" | "dark" | "masculine" | "masculine-light" };
  gameResults: Record<string, { plays: number; best: number; last: number; total: number; lastAt: string | null }>;
  srs?: Record<string, { box: number; due: number; seen: number; correct: number; wrong: number; lastAt: number }>;
  learning?: {
    marked: Record<string, number>;
    lists: { id: string; name: string; createdAt: number; filters: string; wordKeys: string[] }[];
  };
}

/* Learner space: automatic, nothing is asked or shown about anyone.
   The avatar choice lives in the saved preferences. */
export interface VoiceStatus {
  configured: boolean;
  provider: "none" | "microsoft" | "aws";
  femaleVoice: string;
  maleVoice: string;
}
export interface CatalogData {
  books: { slot: number; title: string; meta: string; deleted: boolean }[];
  volumes: { bookSlot: number; vol: number; label: string; deleted: boolean }[];
  lessons: {
    slot: number; bookSlot: number; vol: number; n: number;
    titleZh: string; titleEn: string; body: unknown[][]; deleted: boolean;
  }[];
  vocabOverrides?: {
    origChars: string; origJyut: string; chars: string; jyut: string;
    meaning: string; cat: string; cefr: string; deleted: boolean;
  }[];
}
export interface PublicUser {
  id: string;
  username: string;
  gender: string;
  birthDate: string;
  nationality: string;
  email: string;
  avatar: number;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}
export interface AppServices {
  getAuthChallenge: () => Promise<{ challengeId: string; question: string }>;
  registerProfile: (args: any) => Promise<{ token: string; user: PublicUser }>;
  signIn: (args: any) => Promise<{ token: string; user: PublicUser; isAdmin: boolean; mustChangePassword: boolean }>;
  signOut: () => Promise<any>;
  setAuthToken: (token: string) => void;
  updateProfileInfo: (args: any) => Promise<{ user: PublicUser }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<any>;
  adminChangePassword: (currentPassword: string, newPassword: string) => Promise<any>;
  requestPasswordReset: (args: any) => Promise<{ ok: boolean; ownerReset: boolean; adminAccount: boolean }>;
  resetPasswordWithCode: (args: any) => Promise<any>;
  resetAdminPasswordByOwner: (newPassword: string) => Promise<any>;
  generateAdminRecoveryCode: () => Promise<{ code: string; expiresAt: string }>;
  adminListProfiles: () => Promise<any>;
  adminDeleteProfile: (profileId: string) => Promise<any>;
  adminSetProfileAdmin: (profileId: string, isAdmin: boolean) => Promise<any>;
  adminSetProfileRole: (profileId: string, role: "learner" | "admin" | "superadmin") => Promise<any>;
  adminIssueResetCode: (profileId: string) => Promise<any>;
  adminSaveEmail: (email: string) => Promise<any>;
  adminSaveEmailConfig: (config: any) => Promise<any>;
  adminTestEmail: (to: string) => Promise<any>;
  adminDismissResetRequest: (requestId: string) => Promise<any>;
  sendContactMessage: (args: { subject: string; message: string; challengeId: string; challengeAnswer: string }) => Promise<any>;
  adminListContactMessages: () => Promise<any>;
  adminUpdateContactMessage: (messageId: string, action: "read" | "unread" | "delete") => Promise<any>;
  listDuels: () => Promise<any>;
  randomDuelOpponent: (excludeId: string) => Promise<any>;
  sendFriendRequest: (identifier: string) => Promise<any>;
  respondFriendRequest: (friendshipId: string, accept: boolean) => Promise<any>;
  removeFriend: (friendshipId: string) => Promise<any>;
  createDuel: (opponentId: string) => Promise<any>;
  submitDuelScore: (duelId: string, score: number, timeMs: number) => Promise<any>;
  cancelDuel: (duelId: string) => Promise<any>;
  translateTexts: (lang: "fr" | "zh", texts: string[]) => Promise<string[]>;
  translateSentences: (lang: "en" | "fr" | "zh", lessonTitle: string,
    lines: { id: string; speaker: string; chars: string; jyut: string; section: string }[])
    => Promise<{ items: { id: string; text: string; note: string; ok: boolean }[] }>;
  getPlaylistTracks: (force?: boolean) => Promise<{ tracks: { videoId: string; title: string; artist: string; album: string; year: string; hasLyrics?: boolean }[] }>;
  getLyricsVideoIds: () => Promise<{ videoIds: string[] }>;
  getSongLyrics: (videoId: string, lang: "en" | "fr" | "zh") => Promise<any>;
  adminListSongLyrics: () => Promise<any>;
  adminSaveSongLyrics: (song: { videoId: string; title: string; artist: string; text: string; lang: "en" | "fr" | "zh"; annotations?: any }) => Promise<any>;
  adminDeleteSongLyrics: (videoId: string) => Promise<any>;
  adminGetSongLyrics: (videoId: string) => Promise<any>;
  getModuleSettings: () => Promise<any>;
  adminSaveModuleSettings: (settings: any) => Promise<any>;
  adminResetModuleSettings: () => Promise<any>;
  adminSaveCulturalNote: (note: any) => Promise<any>;
  adminDeleteCulturalNote: (id: string) => Promise<any>;
  cantoneseTool: (mode: "jyutping" | "translate", lang: "en" | "fr" | "zh", text: string) => Promise<any>;
  refreshCatalog: () => Promise<CatalogData>;
  getCatalogVersion: () => Promise<{ version: string }>;
  adminSaveBook: (slot: number | null, title: string, meta: string) => Promise<any>;
  adminDeleteBook: (slot: number, deleted: boolean) => Promise<any>;
  adminSaveVolume: (bookSlot: number, vol: number, label: string) => Promise<any>;
  adminDeleteVolume: (bookSlot: number, vol: number) => Promise<any>;
  adminSaveLesson: (lesson: any) => Promise<any>;
  adminDeleteLesson: (slot: number, deleted: boolean, snapshot?: any) => Promise<any>;
  adminResetLesson: (slot: number) => Promise<any>;
  adminSaveVocabOverride: (word: any) => Promise<any>;
  adminResetVocabOverride: (origChars: string, origJyut: string) => Promise<any>;
  adminParseLessonPaste: (kind: "dialogue" | "vocab", text: string, lang: "en" | "fr" | "zh") => Promise<any>;
  synthesizeSpeech: (text: string, gender: "f" | "m" | "", variant: number, jyutping?: string, ipa?: string) => Promise<any>;
  synthesizeSpeechBatch: (items: { text: string; gender: "f" | "m" | ""; variant: number; jyutping?: string; ipa?: string }[]) => Promise<any>;
  adminAudioCacheStatus: () => Promise<any>;
  reportClientError: (args: { source: "client" | "playlist" | "nmt" | "lyrics"; level: "info" | "warn" | "error"; message: string; code: string; page: string; detail: string }) => Promise<any>;
  adminListErrorLogs: (args: { source: string; level: string; query: string; period: string; offset: number; limit: number }) => Promise<any>;
  adminClearErrorLogs: () => Promise<any>;
  adminExportBackup: (sections: Record<string, boolean>) => Promise<any>;
  adminImportBackup: (mode: "merge" | "replace", sections: Record<string, boolean>, backup: Record<string, unknown>) => Promise<any>;
  getVoiceStatus: () => Promise<VoiceStatus>;
}

export function initApp(
  initial: LearnerSnapshot,
  saveSnapshot: (s: LearnerSnapshot) => void,
  services: AppServices,
  session: {
    isAdmin: boolean;
    voice?: VoiceStatus;
    catalog: CatalogData;
    moduleSettings?: any;
    culturalNotes?: any[];
    user?: PublicUser | null;
    adminSetupRequired?: boolean;
  },
) {
var translateTexts = services.translateTexts;
/* User accounts (restored): the Profile tab holds registration /
   sign-in (username "admin" = administrator, any other username =
   learner with individual progress), account settings and password
   recovery; Admin → Users manages every account. Guests keep the
   automatic space (verified viewer identity, or progress on this
   device). Administration (Lam, 2027-01-01): the Admin panel is
   visible and accessible only to a signed-in account with admin
   rights — the preconfigured super-admin "admin" (default password
   changed) or a promoted profile — enforced server-side on every
   admin action; no owner bypass. */
var isAdmin = !!session.isAdmin;
var learner = { isAdmin: isAdmin,
  avatar: (initial.lessonPrefs && typeof initial.lessonPrefs.avatar === "number")
    ? initial.lessonPrefs.avatar : -1 };
if(session.user && typeof session.user.avatar === "number"
  && session.user.avatar >= 0)
  learner.avatar = session.user.avatar;
var voiceStatus: VoiceStatus = session.voice ||
  { configured: false, provider: "none", femaleVoice: "", maleVoice: "" };
var catalog = session.catalog || { books: [], volumes: [], lessons: [] };
/* Offline packages & regional teacher notes (Admin → Packages):
   global settings describing which installed language packages /
   modules are enabled and how they are tuned, plus the admin's
   Canton / Hong Kong cultural notes. Received at startup and
   refreshed by the catalogue-sync poll. */
var MODULE_SETTINGS_MIRROR_KEY="cantonese-module-settings-v1";
function readModuleSettingsMirror(){
  try{
    var raw=window.localStorage.getItem(MODULE_SETTINGS_MIRROR_KEY);
    return raw?JSON.parse(raw):null;
  }catch(e){ return null; }
}
function writeModuleSettingsMirror(settings){
  try{
    window.localStorage.setItem(MODULE_SETTINGS_MIRROR_KEY,
      JSON.stringify(settings));
  }catch(e){ /* mirror is best-effort */ }
}
var moduleSettings = normalizeModuleSettings(
  session.moduleSettings || readModuleSettingsMirror() || DEFAULT_MODULE_SETTINGS);
if(session.moduleSettings) writeModuleSettingsMirror(moduleSettings);
var culturalNotes = Array.isArray(session.culturalNotes) ? session.culturalNotes : [];

/* Packages admin, lyrics transcription/translation editing,
   Canton vs Hong Kong teacher notes (Lam, 2026-12-31). */
Object.assign(I18N.en, {
  adminTabPackages: "Packages & notes",
  packagesTitle: "Installed packages & offline modules",
  packagesSub: "Installed packages and offline modules.",
  packageInstalled: "installed", packageNotInstalled: "not installed",
  packageEnabled: "Enabled", packageDisabled: "Disabled",
  packageVersion: "Version", packageSave: "Save package settings",
  packageSaved: "Package settings saved — they apply everywhere now.",
  packageReset: "Reset to defaults", packageResetDone: "Package settings reset to defaults.",
  pkgCourse: "Course data", pkgCourseDesc: "Lessons, vocabulary and hard-coded EN/FR/中文 sentence translations preloaded in the app.",
  pkgToJyutping: "to-jyutping (CanCLID)", pkgToJyutpingDesc: "Complete Cantonese reading dictionary preloaded in the bundle; fills every character the course does not contain.",
  literaryFirst: "Literary jyutping first (lyrics only)",
  literaryFirstDesc: "For lyrics, prefer the literary reading with initial ng- : 愛 ngoi³ (not oi³), 安 ngon¹, 屋 nguk¹. The Tools keep their usual readings.",
  pkgCedict: "cc-cedict (CC-CEDICT)", pkgCedictDesc: "Complete Chinese→English dictionary (125,576 entries), loaded lazily then cached for offline use.",
  cedictMaxLen: "Longest CC-CEDICT word (characters)",
  cedictFilter: "Filter surname / proper-noun senses (avoids “surname Leng”)",
  cedictLoaded: "dictionary loaded on this device", cedictNotLoaded: "dictionary not loaded yet on this device",
  pkgExpressions: "Cantonese expression table", pkgExpressionsDesc: "Multi-word expressions, idioms and lyric phrases in EN/FR/中文, consulted before any dictionary lookup.",
  pkgImproved: "Improved offline translation (lyrics only)", pkgImprovedDesc: "Cantonese segmentation (expressions + course + CC-CEDICT), grammar handling for particles/aspect/negation, EN/FR/中文 post-processing and a confidence score. No network at translation time.",
  lowConfThreshold: "Low-confidence threshold (%)",
  showLowConf: "Show the low-confidence flag in the admin lyrics editor (never to learners)",
  pkgPost: "EN/FR/中文 post-processing", pkgPostDesc: "French elision (l'arbre) and spacing before ? ! ; :, English capitalisation and contractions, Chinese full-width punctuation.",
  pkgFallback: "Word-by-word fallback", pkgFallbackDesc: "The previous longest-match dictionary pipeline, kept as fallback when the improved module is disabled.",
  pkgTeacherRegion: "Canton vs Hong Kong teacher notes", pkgTeacherRegionDesc: "Regional vocabulary distinction (Canton/Guangzhou vs Hong Kong) and cultural notes in the teacher's notes.",
  packageTestTitle: "Try the offline pipeline (lyrics)",
  packageTestSub: "Type a Cantonese line: segmentation, expression table, grammar and post-processing run on this device, with the confidence score. Nothing is sent anywhere.",
  packageTestBtn: "Translate offline",
  lyricsEditTranscription: "Jyutping transcription",
  lyricsEditTranslation: "Translation",
  lyricsEditNote: "Teacher's note",
  lyricsEditVocab: "Key vocabulary (editable)",
  lyricsRegenerate: "Regenerate transcription & translation (offline)",
  lyricsRegenerated: "Transcription and translation regenerated from the offline modules — review, edit, then save.",
  lyricsRegenProgress: "{done}/{total} lines · {stage}",
  lyricsRegenStageOffline: "transcription · translation · notes",
  lyricsRegenStageTranslation: "translation (NMT)",
  lyricsRegenCancel: "Cancel regeneration",
  lyricsRegenCancelled: "Regeneration cancelled — your existing lyrics and edits are unchanged.",
  lyricsRegenPartial: "Regenerated with {n} line(s) kept from the offline fallback (NMT unavailable) — review, edit, then save.",
  lyricsEditorLang: "Annotation language",
  lyricsConfidence: "Confidence {n}%",
  lyricsLowConfidence: "Low confidence — check this line",
  lyricsNoteRegion: "Note region",
  regionCanton: "Canton (Guangzhou)", regionHK: "Hong Kong",
  regionBoth: "Canton & Hong Kong", regionNone: "No region",
  lyricsAddVocab: "Add a vocabulary word", lyricsRemoveVocab: "Remove",
  lyricsExistingLoaded: "Existing lyrics loaded into the editor.",
  teacherRegionVocab: "Canton vs Hong Kong vocabulary",
  teacherRegionCulture: "Culture — Canton & Hong Kong",
  teacherCultureCanton: "Canton (Guangzhou)", teacherCultureHK: "Hong Kong",
  teacherCultureBoth: "Canton & Hong Kong",
  regionTypicalCanton: "Typical of Guangdong", regionTypicalHK: "Typical of Hong Kong",
  regionTypicalBoth: "Guangdong & Hong Kong",
  regionCounterpart: "Counterpart: {x}",
  culturalNotesTitle: "Cultural notes — Canton / Hong Kong",
  culturalNotesSub: "Your Canton / Hong Kong notes, shown in lessons.",
  culturalNoteAdd: "Add a cultural note", culturalNoteEdit: "Edit cultural note",
  culturalNoteTitle: "Title", culturalNoteText: "Note",
  culturalNoteRegion: "Region", culturalNoteLesson: "Lesson",
  culturalNoteGlobal: "All lessons (global)",
  culturalNoteSaved: "Cultural note saved.", culturalNoteDeleted: "Cultural note deleted.",
  culturalNoteEmpty: "No administrator cultural note yet — the built-in Canton/Hong Kong notes are shown in the lessons.",
  culturalNoteTextRequired: "Write the note first.",
  tnRegion: "Region: {a} is {b}. {c}",
  translationPath: "Translation path",
  pathPhraseTable: "preloaded phrase / expression table",
  pathImprovedRules: "improved offline rules (segmentation + grammar)",
  pathFallbackDict: "word-by-word dictionary fallback — check this line",
  pathLowConfidence: "low confidence — check this line",
  pathNmt: "neural model (NMT)",
  pathManual: "edited by the administrator",
  regionInLesson: "in this lesson",
  nmtWebgpuYes: "WebGPU is available on this device (a future NMT could use it; no model is installed).",
  nmtWebgpuNo: "WebGPU is not available on this device (a future NMT would fall back to slow WASM; no model is installed).",
  toolPackageDisabled: "This package is disabled by the administrator (Admin → Packages); the remaining offline data still works.",
});
Object.assign(I18N.fr, {
  adminTabPackages: "Packages & notes",
  packagesTitle: "Packages installés & modules hors ligne",
  packagesSub: "Packages et modules hors ligne installés.",
  packageInstalled: "installé", packageNotInstalled: "non installé",
  packageEnabled: "Activé", packageDisabled: "Désactivé",
  packageVersion: "Version", packageSave: "Enregistrer les réglages des packages",
  packageSaved: "Réglages des packages enregistrés — ils s'appliquent partout dès maintenant.",
  packageReset: "Réinitialiser par défaut", packageResetDone: "Réglages des packages réinitialisés par défaut.",
  pkgCourse: "Données du cours", pkgCourseDesc: "Leçons, vocabulaire et traductions de phrases EN/FR/中文 en dur, préchargés dans l'app.",
  pkgToJyutping: "to-jyutping (CanCLID)", pkgToJyutpingDesc: "Dictionnaire complet des lectures cantonaises préchargé dans le bundle ; complète chaque caractère absent du cours.",
  literaryFirst: "Jyutping littéraire en priorité (paroles seulement)",
  literaryFirstDesc: "Pour les paroles, préférer la prononciation littéraire avec ng- initial : 愛 ngoi³ (pas oi³), 安 ngon¹, 屋 nguk¹. Les Outils gardent leurs lectures habituelles.",
  pkgCedict: "cc-cedict (CC-CEDICT)", pkgCedictDesc: "Dictionnaire chinois→anglais complet (125 576 entrées), chargé paresseusement puis mis en cache pour le hors ligne.",
  cedictMaxLen: "Mot CC-CEDICT le plus long (caractères)",
  cedictFilter: "Filtrer les sens nom de famille / nom propre (évite « surname Leng »)",
  cedictLoaded: "dictionnaire chargé sur cet appareil", cedictNotLoaded: "dictionnaire pas encore chargé sur cet appareil",
  pkgExpressions: "Table d'expressions cantonaises", pkgExpressionsDesc: "Expressions multi-mots, locutions et phrases de paroles en EN/FR/中文, consultées avant tout dictionnaire.",
  pkgImproved: "Traduction hors ligne améliorée (paroles seulement)", pkgImprovedDesc: "Segmentation cantonaise (expressions + cours + CC-CEDICT), grammaire des particules/aspect/négation, post-traitement EN/FR/中文 et score de confiance. Aucun réseau au moment de traduire.",
  lowConfThreshold: "Seuil de confiance faible (%)",
  showLowConf: "Afficher le signalement de confiance faible dans l'éditeur admin des paroles (jamais aux apprenants)",
  pkgPost: "Post-traitement EN/FR/中文", pkgPostDesc: "Élision française (l'arbre) et espaces avant ? ! ; :, majuscules et contractions anglaises, ponctuation pleine largeur chinoise.",
  pkgFallback: "Fallback mot à mot", pkgFallbackDesc: "L'ancien pipeline dictionnaire par plus longue correspondance, conservé en fallback quand le module amélioré est désactivé.",
  pkgTeacherRegion: "Notes du professeur Canton vs Hong Kong", pkgTeacherRegionDesc: "Distinction du vocabulaire régional (Canton/Guangzhou vs Hong Kong) et notes culturelles dans les notes du professeur.",
  packageTestTitle: "Essayer le pipeline hors ligne (paroles)",
  packageTestSub: "Tape une ligne cantonaise : segmentation, table d'expressions, grammaire et post-traitement tournent sur cet appareil, avec le score de confiance. Rien n'est envoyé nulle part.",
  packageTestBtn: "Traduire hors ligne",
  lyricsEditTranscription: "Transcription jyutping",
  lyricsEditTranslation: "Traduction",
  lyricsEditNote: "Note du professeur",
  lyricsEditVocab: "Vocabulaire clé (modifiable)",
  lyricsRegenerate: "Régénérer transcription & traduction (hors ligne)",
  lyricsRegenerated: "Transcription et traduction régénérées depuis les modules hors ligne — relis, modifie, puis enregistre.",
  lyricsRegenProgress: "{done}/{total} lignes · {stage}",
  lyricsRegenStageOffline: "transcription · traduction · notes",
  lyricsRegenStageTranslation: "traduction (NMT)",
  lyricsRegenCancel: "Annuler la régénération",
  lyricsRegenCancelled: "Régénération annulée — tes paroles et modifications existantes sont inchangées.",
  lyricsRegenPartial: "Régénéré avec {n} ligne(s) gardée(s) du repli hors ligne (NMT indisponible) — relis, modifie, puis enregistre.",
  lyricsEditorLang: "Langue de l'annotation",
  lyricsConfidence: "Confiance {n} %",
  lyricsLowConfidence: "Confiance faible — vérifie cette ligne",
  lyricsNoteRegion: "Région de la note",
  regionCanton: "Canton (Guangzhou)", regionHK: "Hong Kong",
  regionBoth: "Canton & Hong Kong", regionNone: "Sans région",
  lyricsAddVocab: "Ajouter un mot de vocabulaire", lyricsRemoveVocab: "Retirer",
  lyricsExistingLoaded: "Paroles existantes chargées dans l'éditeur.",
  teacherRegionVocab: "Vocabulaire Canton vs Hong Kong",
  teacherRegionCulture: "Culture — Canton & Hong Kong",
  teacherCultureCanton: "Canton (Guangzhou)", teacherCultureHK: "Hong Kong",
  teacherCultureBoth: "Canton & Hong Kong",
  regionTypicalCanton: "Typique du Guangdong", regionTypicalHK: "Typique de Hong Kong",
  regionTypicalBoth: "Guangdong & Hong Kong",
  regionCounterpart: "Équivalent : {x}",
  culturalNotesTitle: "Notes culturelles — Canton / Hong Kong",
  culturalNotesSub: "Tes notes Canton / Hong Kong, affichées dans les leçons.",
  culturalNoteAdd: "Ajouter une note culturelle", culturalNoteEdit: "Modifier la note culturelle",
  culturalNoteTitle: "Titre", culturalNoteText: "Note",
  culturalNoteRegion: "Région", culturalNoteLesson: "Leçon",
  culturalNoteGlobal: "Toutes les leçons (global)",
  culturalNoteSaved: "Note culturelle enregistrée.", culturalNoteDeleted: "Note culturelle supprimée.",
  culturalNoteEmpty: "Pas encore de note culturelle de l'administratrice — les notes Canton/Hong Kong intégrées s'affichent dans les leçons.",
  culturalNoteTextRequired: "Écris d'abord la note.",
  tnRegion: "Région : {a} est {b}. {c}",
  translationPath: "Chemin de traduction",
  pathPhraseTable: "phrase préchargée / table d'expressions",
  pathImprovedRules: "règles hors ligne améliorées (segmentation + grammaire)",
  pathFallbackDict: "fallback dictionnaire mot à mot — vérifie cette ligne",
  pathLowConfidence: "confiance faible — vérifie cette ligne",
  pathNmt: "modèle neuronal (NMT)",
  pathManual: "modifiée par l'administratrice",
  regionInLesson: "dans cette leçon",
  nmtWebgpuYes: "WebGPU est disponible sur cet appareil (un futur NMT pourrait l'utiliser ; aucun modèle n'est installé).",
  nmtWebgpuNo: "WebGPU n'est pas disponible sur cet appareil (un futur NMT retomberait sur WASM, lent ; aucun modèle n'est installé).",
  toolPackageDisabled: "Ce package est désactivé par l'administratrice (Admin → Packages) ; les autres données hors ligne continuent de marcher.",
});
Object.assign(I18N.zh, {
  adminTabPackages: "套件與筆記",
  packagesTitle: "已安裝套件與離線模組",
  packagesSub: "已安裝嘅 packages 同離線模組。",
  packageInstalled: "已安裝", packageNotInstalled: "未安裝",
  packageEnabled: "已啟用", packageDisabled: "已停用",
  packageVersion: "版本", packageSave: "儲存套件設定",
  packageSaved: "套件設定已儲存——而家成個 app 都生效。",
  packageReset: "還原預設", packageResetDone: "套件設定已還原預設。",
  pkgCourse: "課程資料", pkgCourseDesc: "預載喺 app 入面嘅課文、詞彙同 EN/FR/中文句子翻譯。",
  pkgToJyutping: "to-jyutping (CanCLID)", pkgToJyutpingDesc: "完整粵語讀音字典，預載喺 bundle 入面；補齊課程冇嘅每個字。",
  literaryFirst: "優先文讀粵拼（只限歌詞）",
  literaryFirstDesc: "歌詞優先用有 ng- 聲母嘅文讀：愛 ngoi³（唔係 oi³）、安 ngon¹、屋 nguk¹。工具保留平時讀音。",
  pkgCedict: "cc-cedict (CC-CEDICT)", pkgCedictDesc: "完整漢英字典（125,576 條），首次需要嗰陣載入，之後快取離線用。",
  cedictMaxLen: "CC-CEDICT 最長詞（字數）",
  cedictFilter: "過濾姓氏／專有名詞義項（避免「surname Leng」）",
  cedictLoaded: "字典已喺呢部裝置載入", cedictNotLoaded: "字典未喺呢部裝置載入",
  pkgExpressions: "粵語表達表", pkgExpressionsDesc: "EN/FR/中文多字表達、慣用語同歌詞短語，查字典之前先查呢度。",
  pkgImproved: "改良離線翻譯（只限歌詞）", pkgImprovedDesc: "粵語分詞（表達＋課程＋CC-CEDICT）、助詞／體／否定文法處理、EN/FR/中文後處理同信心分數。翻譯嗰陣唔用網絡。",
  lowConfThreshold: "低信心門檻（%）",
  showLowConf: "喺管理員歌詞編輯器顯示低信心標記（永遠唔顯示俾學員）",
  pkgPost: "EN/FR/中文後處理", pkgPostDesc: "法文省音（l'arbre）同 ? ! ; : 前空格、英文大寫同縮寫、中文全形標點。",
  pkgFallback: "逐字 fallback", pkgFallbackDesc: "舊嘅最長配對字典流程，改良模組停用嗰陣做 fallback。",
  pkgTeacherRegion: "廣州 vs 香港老師筆記", pkgTeacherRegionDesc: "老師筆記入面嘅地區詞彙區別（廣州 vs 香港）同文化筆記。",
  packageTestTitle: "試吓離線流程（歌詞）",
  packageTestSub: "打一句粵語：分詞、表達表、文法同後處理都喺呢部裝置運行，連信心分數。唔會傳送去任何地方。",
  packageTestBtn: "離線翻譯",
  lyricsEditTranscription: "粵拼轉寫",
  lyricsEditTranslation: "翻譯",
  lyricsEditNote: "老師筆記",
  lyricsEditVocab: "重點詞彙（可編輯）",
  lyricsRegenerate: "重新生成轉寫與翻譯（離線）",
  lyricsRegenerated: "轉寫同翻譯已由離線模組重新生成——檢查、修改，然後儲存。",
  lyricsRegenProgress: "{done}/{total} 行 · {stage}",
  lyricsRegenStageOffline: "轉寫 · 翻譯 · 筆記",
  lyricsRegenStageTranslation: "翻譯（NMT）",
  lyricsRegenCancel: "取消重新生成",
  lyricsRegenCancelled: "已取消重新生成——現有歌詞同修改保持不變。",
  lyricsRegenPartial: "已重新生成，{n} 行保留離線後備翻譯（NMT 不可用）——檢查、修改，然後儲存。",
  lyricsEditorLang: "標註語言",
  lyricsConfidence: "信心 {n}%",
  lyricsLowConfidence: "信心低——請檢查呢一行",
  lyricsNoteRegion: "筆記地區",
  regionCanton: "廣州", regionHK: "香港",
  regionBoth: "廣州與香港", regionNone: "冇地區",
  lyricsAddVocab: "加入詞彙", lyricsRemoveVocab: "移除",
  lyricsExistingLoaded: "現有歌詞已載入編輯器。",
  teacherRegionVocab: "廣州 vs 香港詞彙",
  teacherRegionCulture: "文化——廣州與香港",
  teacherCultureCanton: "廣州", teacherCultureHK: "香港",
  teacherCultureBoth: "廣州與香港",
  regionTypicalCanton: "廣東常用", regionTypicalHK: "香港常用",
  regionTypicalBoth: "廣東與香港",
  regionCounterpart: "對應講法：{x}",
  culturalNotesTitle: "文化筆記——廣州／香港",
  culturalNotesSub: "你嘅廣州／香港筆記，會喺課文顯示。",
  culturalNoteAdd: "加入文化筆記", culturalNoteEdit: "修改文化筆記",
  culturalNoteTitle: "標題", culturalNoteText: "筆記",
  culturalNoteRegion: "地區", culturalNoteLesson: "課",
  culturalNoteGlobal: "全部課（全域）",
  culturalNoteSaved: "文化筆記已儲存。", culturalNoteDeleted: "文化筆記已刪除。",
  culturalNoteEmpty: "未有管理員文化筆記——內置廣州／香港筆記會喺課文顯示。",
  culturalNoteTextRequired: "請先寫筆記。",
  tnRegion: "地區：{a}係{b}。{c}",
  translationPath: "翻譯路徑",
  pathPhraseTable: "預載短語／表達表",
  pathImprovedRules: "改良離線規則（分詞＋文法）",
  pathFallbackDict: "逐字字典 fallback——請檢查呢一行",
  pathLowConfidence: "信心低——請檢查呢一行",
  pathNmt: "神經模型（NMT）",
  pathManual: "管理員已修改",
  regionInLesson: "喺呢一課出現",
  nmtWebgpuYes: "呢部裝置有 WebGPU（將來嘅 NMT 可以用；而家冇安裝任何模型）。",
  nmtWebgpuNo: "呢部裝置冇 WebGPU（將來嘅 NMT 只可以用慢嘅 WASM；而家冇安裝任何模型）。",
  toolPackageDisabled: "呢個套件俾管理員停用咗（Admin → 套件）；其他離線資料照樣用得。",
});

/* Error logs (Admin → Error logs, Lam 2027-01-02). */
Object.assign(I18N.en, {
  adminTabLogs: "Error logs",
  logsTitle: "Error logs",
  logsSub: "Recent server, client, sign-in, email, NMT and playlist failures. Secrets and personal data are masked before storage. Kept: the 500 most recent events, 30 days at most.",
  logsSearchPh: "Search message, code, action, page…",
  logsSource: "Source", logsLevel: "Level", logsPeriod: "Period",
  logsAllSources: "All sources", logsAllLevels: "All levels",
  logsSourceServer: "Server", logsSourceClient: "Client",
  logsSourceAuth: "Sign-in", logsSourceEmail: "Email",
  logsSourceNmt: "NMT", logsSourcePlaylist: "Playlist", logsSourceLyrics: "Lyrics",
  logsLevelInfo: "Info", logsLevelWarn: "Warning", logsLevelError: "Error",
  logsPeriodAll: "All periods", logsPeriod24h: "Last 24 hours",
  logsPeriod7d: "Last 7 days", logsPeriod30d: "Last 30 days",
  logsCount: "{a} shown · {b} matching · {c} stored",
  logsEmpty: "No error recorded for these filters. Good news — or clear the search.",
  logsLoading: "Loading error logs…",
  logsLoadFailed: "The error logs could not be loaded.",
  logsRefresh: "Refresh", logsClear: "Clear all logs",
  logsClearConfirm: "Clear all error logs? This cannot be undone.",
  logsClearConfirmBtn: "Yes, clear all", logsCleared: "Error logs cleared.",
  logsCopy: "Copy detail", logsCopied: "Detail copied.",
  logsCopyFailed: "Copy failed — select the detail text manually.",
  logsDetail: "Detail", logsOccurrences: "×{n}",
  logsFirstSeen: "First seen", logsLastSeen: "Last seen",
  logsLoadMore: "Load more",
});
Object.assign(I18N.fr, {
  adminTabLogs: "Logs d'erreurs",
  logsTitle: "Logs d'erreurs",
  logsSub: "Échecs récents serveur, client, connexion, e-mail, NMT et playlist. Secrets et données personnelles sont masqués avant stockage. Conservés : les 500 événements les plus récents, 30 jours au maximum.",
  logsSearchPh: "Chercher message, code, action, page…",
  logsSource: "Source", logsLevel: "Niveau", logsPeriod: "Période",
  logsAllSources: "Toutes les sources", logsAllLevels: "Tous les niveaux",
  logsSourceServer: "Serveur", logsSourceClient: "Client",
  logsSourceAuth: "Connexion", logsSourceEmail: "E-mail",
  logsSourceNmt: "NMT", logsSourcePlaylist: "Playlist", logsSourceLyrics: "Paroles",
  logsLevelInfo: "Info", logsLevelWarn: "Avertissement", logsLevelError: "Erreur",
  logsPeriodAll: "Toutes les périodes", logsPeriod24h: "Dernières 24 h",
  logsPeriod7d: "7 derniers jours", logsPeriod30d: "30 derniers jours",
  logsCount: "{a} affichés · {b} correspondants · {c} stockés",
  logsEmpty: "Aucune erreur enregistrée pour ces filtres. Bonne nouvelle — ou efface la recherche.",
  logsLoading: "Chargement des logs d'erreurs…",
  logsLoadFailed: "Les logs d'erreurs n'ont pas pu être chargés.",
  logsRefresh: "Actualiser", logsClear: "Vider les logs",
  logsClearConfirm: "Vider tous les logs d'erreurs ? C'est irréversible.",
  logsClearConfirmBtn: "Oui, tout vider", logsCleared: "Logs d'erreurs vidés.",
  logsCopy: "Copier le détail", logsCopied: "Détail copié.",
  logsCopyFailed: "Copie impossible — sélectionne le détail manuellement.",
  logsDetail: "Détail", logsOccurrences: "×{n}",
  logsFirstSeen: "Première fois", logsLastSeen: "Dernière fois",
  logsLoadMore: "Charger plus",
});
Object.assign(I18N.zh, {
  adminTabLogs: "錯誤日誌",
  logsTitle: "錯誤日誌",
  logsSub: "最近嘅伺服器、用戶端、登入、電郵、NMT 同播放清單失敗。秘密同個人資料儲存前會先遮蔽。保留：最近 500 個事件，最多 30 日。",
  logsSearchPh: "搜尋訊息、代碼、動作、頁面…",
  logsSource: "來源", logsLevel: "級別", logsPeriod: "時段",
  logsAllSources: "所有來源", logsAllLevels: "所有級別",
  logsSourceServer: "伺服器", logsSourceClient: "用戶端",
  logsSourceAuth: "登入", logsSourceEmail: "電郵",
  logsSourceNmt: "NMT", logsSourcePlaylist: "播放清單", logsSourceLyrics: "歌詞",
  logsLevelInfo: "資訊", logsLevelWarn: "警告", logsLevelError: "錯誤",
  logsPeriodAll: "所有時段", logsPeriod24h: "最近 24 小時",
  logsPeriod7d: "最近 7 日", logsPeriod30d: "最近 30 日",
  logsCount: "顯示 {a} · 符合 {b} · 已儲存 {c}",
  logsEmpty: "呢啲篩選冇記錄到錯誤。好消息——或者清除搜尋。",
  logsLoading: "載入錯誤日誌緊…",
  logsLoadFailed: "載入唔到錯誤日誌。",
  logsRefresh: "重新整理", logsClear: "清除所有日誌",
  logsClearConfirm: "清除所有錯誤日誌？冇得還原。",
  logsClearConfirmBtn: "係，全部清除", logsCleared: "錯誤日誌已清除。",
  logsCopy: "複製詳情", logsCopied: "詳情已複製。",
  logsCopyFailed: "複製唔到——請手動選取詳情文字。",
  logsDetail: "詳情", logsOccurrences: "×{n}",
  logsFirstSeen: "首次出現", logsLastSeen: "最近出現",
  logsLoadMore: "載入更多",
});

/* Grammar / Culture tabs, roles, reset-email trace, lyrics copy
   and Google Drive audio (Lam, 2027-01-01). The regional theme is
   "Typical of Guangdong" (not Canton) alongside "Typical of
   Hong Kong", in data, filters and display. */
Object.assign(CATS_I18N, {
  TYPICAL_HK: { en: "Typical of Hong Kong", fr: "Typique de Hong Kong", zh: "香港常用" },
  TYPICAL_GUANGDONG: { en: "Typical of Guangdong", fr: "Typique du Guangdong", zh: "廣東常用" },
});
Object.assign(I18N.en, {
  grammar: "Grammar", culture: "Culture",
  grammarTitle: "Grammar focus", cultureTitle: "Culture notes",
  grammarSearchPh: "Search grammar… (word, jyutping)",
  cultureSearchPh: "Search culture… (theme, word, lesson)",
  sortLesson: "Lesson order", sortTitle: "Title A–Z", sortDefault: "Default order",
  sortTheme: "Theme", sortCefrAsc: "CEFR A1 → C2",
  sortCefrDesc: "CEFR C2 → A1",
  subTheme: "Sub-theme", allSubThemes: "All sub-themes",
  allSources: "All themes", cultureSourceLesson: "Lesson notes",
  cultureSourceAdmin: "Teacher's notes (admin)",
  openLessonBtn: "Open the lesson",
  noGrammarMatch: "No grammar focus matches.",
  noCultureMatch: "No culture note matches.",
  cultureImg_yumcha: "Yum cha & dim sum", cultureImg_streetfood: "Cha chaan teng & street snacks",
  cultureImg_soup: "Slow soup & herbal tea", cultureImg_transport: "Trams & ferries",
  cultureImg_oldstreets: "Old streets & arcades", cultureImg_estate: "Estate & market life",
  cultureImg_festival: "Festivals & flower fair", cultureImg_lion: "Lion dance & dragon boats",
  cultureImg_stage: "Opera & Cantopop stage", cultureImg_harbour: "Harbour & skyline",
  cultureImg_weather: "Typhoons & humid days", cultureImg_language: "One language, two cities",
  roleLearner: "Learner", roleAdmin: "Admin",
  roleSuperAdmin: "Super-admin", roleLabel: "Role",
  roleSaved: "Role updated.",
  resetRequestEmailed: "code emailed automatically",
  resetEmailFailed: "automatic email failed: {x} — manual code needed",
  resetEmailNotConfigured: "no email provider configured — manual code needed",
  resetEmailNoEmail: "no email address on the account — manual code needed",
  resetEmailThrottled: "automatic email throttled: {x}",
  codeEmailedNoDisplay: "The code was emailed automatically to the learner. It is not shown here.",
  resendResetCode: "Resend a code by email",
  resetRequestExpired: "code expired",
  lyricsCopy: "Copy lyrics", lyricsCopied: "Lyrics copied!",
  lyricsCopyFailed: "Copy failed on this device.",
  showLyricsChars: "Chinese characters",
  edAudioDriveHint: "Google Drive shared link or direct audio URL",
  audioDriveFailed: "Original audio could not load (Google Drive file not public?). The generated voice buttons still work.",
});
Object.assign(I18N.fr, {
  grammar: "Grammaire", culture: "Culture",
  grammarTitle: "Points de grammaire", cultureTitle: "Notes de culture",
  grammarSearchPh: "Rechercher… (mot, jyutping)",
  cultureSearchPh: "Rechercher… (thème, mot, leçon)",
  sortLesson: "Ordre des leçons", sortTitle: "Titre A–Z", sortDefault: "Ordre par défaut",
  sortTheme: "Thème", sortCefrAsc: "CECR A1 → C2",
  sortCefrDesc: "CECR C2 → A1",
  subTheme: "Sous-thème", allSubThemes: "Tous",
  allSources: "Tous les thèmes", cultureSourceLesson: "Notes des leçons",
  cultureSourceAdmin: "Notes du professeur (admin)",
  openLessonBtn: "Ouvrir la leçon",
  noGrammarMatch: "Aucun point de grammaire ne correspond.",
  noCultureMatch: "Aucune note de culture ne correspond.",
  cultureImg_yumcha: "Yum cha & dim sum", cultureImg_streetfood: "Cha chaan teng & snacks de rue",
  cultureImg_soup: "Soupe lente & thé médicinal", cultureImg_transport: "Tramways & ferries",
  cultureImg_oldstreets: "Vieilles rues & arcades", cultureImg_estate: "Cités & marchés",
  cultureImg_festival: "Fêtes & marché aux fleurs", cultureImg_lion: "Danse du lion & bateaux-dragons",
  cultureImg_stage: "Opéra cantonais & Cantopop", cultureImg_harbour: "Baie & skyline",
  cultureImg_weather: "Typhons & jours humides", cultureImg_language: "Une langue, deux villes",
  roleLearner: "Apprenant", roleAdmin: "Admin",
  roleSuperAdmin: "Super-admin", roleLabel: "Rôle",
  roleSaved: "Rôle mis à jour.",
  resetRequestEmailed: "code envoyé automatiquement par e-mail",
  resetEmailFailed: "envoi automatique échoué : {x} — code manuel nécessaire",
  resetEmailNotConfigured: "aucun fournisseur e-mail configuré — code manuel nécessaire",
  resetEmailNoEmail: "pas d'adresse e-mail sur le compte — code manuel nécessaire",
  resetEmailThrottled: "envoi automatique limité : {x}",
  codeEmailedNoDisplay: "Le code a été envoyé automatiquement par e-mail à l'apprenant. Il n'est pas affiché ici.",
  resendResetCode: "Renvoyer un code par e-mail",
  resetRequestExpired: "code expiré",
  lyricsCopy: "Copier les paroles", lyricsCopied: "Paroles copiées !",
  lyricsCopyFailed: "Copie impossible sur cet appareil.",
  showLyricsChars: "Caractères chinois",
  edAudioDriveHint: "Lien partagé Google Drive ou URL audio directe",
  audioDriveFailed: "Audio original illisible (fichier Google Drive non public ?). Les boutons de voix générée fonctionnent toujours.",
});
Object.assign(I18N.zh, {
  grammar: "文法", culture: "文化",
  grammarTitle: "文法重點", cultureTitle: "文化筆記",
  grammarSearchPh: "搜尋文法…（詞、粵拼）",
  cultureSearchPh: "搜尋文化…（主題、詞、課）",
  sortLesson: "按課次序", sortTitle: "標題 A–Z", sortDefault: "預設次序",
  sortTheme: "主題", sortCefrAsc: "CEFR A1 → C2",
  sortCefrDesc: "CEFR C2 → A1",
  subTheme: "子主題", allSubThemes: "全部子主題",
  allSources: "全部主題", cultureSourceLesson: "課文筆記",
  cultureSourceAdmin: "老師筆記（管理員）",
  openLessonBtn: "打開呢一課",
  noGrammarMatch: "冇符合嘅文法重點。",
  noCultureMatch: "冇符合嘅文化筆記。",
  cultureImg_yumcha: "飲茶食點心", cultureImg_streetfood: "茶餐廳同街頭小食",
  cultureImg_soup: "老火湯同涼茶", cultureImg_transport: "電車同渡輪",
  cultureImg_oldstreets: "舊街同騎樓", cultureImg_estate: "屋邨同街市生活",
  cultureImg_festival: "節日同花市", cultureImg_lion: "醒獅同龍舟",
  cultureImg_stage: "粵劇同廣東歌舞台", cultureImg_harbour: "海港同天際線",
  cultureImg_weather: "打風同潮濕天", cultureImg_language: "一種語言，兩個城市",
  roleLearner: "學員", roleAdmin: "管理員",
  roleSuperAdmin: "超級管理員", roleLabel: "角色",
  roleSaved: "角色已更新。",
  resetRequestEmailed: "代碼已自動用電郵寄出",
  resetEmailFailed: "自動電郵失敗：{x}——需要手動代碼",
  resetEmailNotConfigured: "未設定電郵供應商——需要手動代碼",
  resetEmailNoEmail: "帳戶冇電郵地址——需要手動代碼",
  resetEmailThrottled: "自動電郵受限：{x}",
  codeEmailedNoDisplay: "代碼已自動用電郵寄俾學員，唔會喺呢度顯示。",
  resendResetCode: "再用電郵寄代碼",
  resetRequestExpired: "代碼已過期",
  lyricsCopy: "複製歌詞", lyricsCopied: "歌詞已複製！",
  lyricsCopyFailed: "呢部裝置複製唔到。",
  showLyricsChars: "漢字",
  edAudioDriveHint: "Google Drive 分享連結或者直接音頻 URL",
  audioDriveFailed: "原聲載入唔到（Google Drive 檔案未公開？）。生成聲音按鈕照樣用得。",
});

/* Changelog + translation fallback + language preference
   (orchestrator cycles 1-2): every new UI string in EN / FR / zh-CN. */
Object.assign(I18N.en, {
  changelogBtn: "What\u2019s new",
  changelogTitle: "What\u2019s new",
  changelogSub: "The latest updates to the app, in your interface language.",
  changelogClose: "Close",
  translationUnavailable: "translation not available",
  });
Object.assign(I18N.fr, {
  changelogBtn: "Journal des modifications",
  changelogTitle: "Journal des modifications",
  changelogSub: "Les dernières mises à jour de l\u2019app, dans ta langue d\u2019interface.",
  changelogClose: "Fermer",
  translationUnavailable: "traduction non disponible",
  });
Object.assign(I18N.zh, {
  changelogBtn: "更新日志",
  changelogTitle: "更新日志",
  changelogSub: "应用的最新更新，以你的界面语言显示。",
  changelogClose: "关闭",
  translationUnavailable: "暂无翻译",
  });

/* Translation memory + HY-MT NMT (Lam, decision changed 2026-12-31). */
Object.assign(I18N.en, {
  packageNmtNote: "Translation memory first, then the neural model if downloaded.",
  pathTranslationMemory: "translation memory (course corpus)",
  pkgTranslationMemory: "Translation memory (course corpus)",
  pkgTranslationMemoryDesc: "1,712 vocabulary entries + 41 translated lessons + bundled lyrics in EN/FR/中文, consulted before NMT and rules. No download, no network.",
  tmSegments: "{n} segments indexed ({v} vocabulary · {s} lesson sentences · {l} lyrics lines)",
  pkgNmt: "HY-MT1.5-1.8B NMT runtime (desktop-first)",
  pkgNmtDesc: "HY-MT1.5-1.8B-ONNX q4, click-download (≈1.4 GB).",
  nmtStateNotInstalled: "not installed", nmtStateDownloading: "downloading…",
  nmtStateInstalled: "installed", nmtStateError: "error", nmtStateUnavailable: "unavailable",
  nmtDownload: "Download model", nmtDelete: "Delete from this device",
  nmtDownloadedSize: "Downloaded: {size} · {date}",
  nmtApproxSize: "≈ {size} (q4), cached on this device only",
  nmtOriginNote: "The cache belongs to this web address ({origin}): a model downloaded on another address (old workers.dev name, Muse…) is not present here — download it again on this address.",
  nmtTimeout: "First-token timeout on WASM (ms); WebGPU first token 2 s, generation up to 60 s, model load separate",
  nmtBackend: "NMT backend",
  nmtBackendAuto: "Auto — WebGPU (safe device, no subgroups); WASM only if unconstrained",
  nmtBackendWebgpu: "WebGPU only (safe device, no subgroups)",
  nmtBackendWasm: "WASM CPU only — explicit fallback: slow, ≈1.4 GB memory, one line at a time",
  nmtBackendWasmWarning: "WASM CPU on a phone: expect tens of seconds per line and high memory use. One line at a time; the session is freed after the diagnostic.",
  nmtConfidenceThreshold: "NMT confidence threshold (mean log-prob/token) — below: low confidence",
  nmtRuntimeMissing: "Model not downloaded yet.",
  nmtWebgpuYes: "WebGPU is available on this device — NMT inference will use it.",
  nmtWebgpuNo: "WebGPU is not available on this device — NMT inference will use WASM with the per-line timeout below.",
  provenanceTitle: "Provenance",
  nmtValidationTitle: "Forced NMT validation (admin only)",
  nmtValidationRun: "Run NMT validation",
  nmtValidationRunning: "Validation running…",
  nmtValidationDownloadReport: "Download nmt_validation.json",
  lyricsEditorClose: "Close lyrics editor",
});
Object.assign(I18N.fr, {
  packageNmtNote: "Translation memory d'abord, puis le modèle neuronal s'il est téléchargé.",
  pathTranslationMemory: "translation memory (corpus du cours)",
  pkgTranslationMemory: "Translation memory (corpus du cours)",
  pkgTranslationMemoryDesc: "1 712 entrées de vocabulaire + 41 leçons traduites + paroles intégrées en EN/FR/中文, consultée avant le NMT et les règles. Aucun téléchargement, aucun réseau.",
  tmSegments: "{n} segments indexés ({v} vocabulaire · {s} phrases de leçons · {l} lignes de paroles)",
  pkgNmt: "Runtime NMT HY-MT1.5-1.8B (desktop d'abord)",
  pkgNmtDesc: "HY-MT1.5-1.8B-ONNX q4, téléchargement au clic (≈1,4 Go).",
  nmtStateNotInstalled: "non installé", nmtStateDownloading: "téléchargement…",
  nmtStateInstalled: "installé", nmtStateError: "erreur", nmtStateUnavailable: "indisponible",
  nmtDownload: "Télécharger le modèle", nmtDelete: "Supprimer de cet appareil",
  nmtDownloadedSize: "Téléchargé : {size} · {date}",
  nmtApproxSize: "≈ {size} (q4), en cache sur cet appareil seulement",
  nmtOriginNote: "Le cache appartient à cette adresse web ({origin}) : un modèle téléchargé sur une autre adresse (ancien nom workers.dev, Muse…) n'est pas présent ici — re-télécharge-le sur cette adresse.",
  nmtTimeout: "Timeout premier token en WASM (ms) ; WebGPU premier token 2 s, génération jusqu'à 60 s, chargement du modèle séparé",
  nmtBackend: "Backend NMT",
  nmtBackendAuto: "Auto — WebGPU (device sûr, sans subgroups) ; WASM seulement si non contraint",
  nmtBackendWebgpu: "WebGPU uniquement (device sûr, sans subgroups)",
  nmtBackendWasm: "WASM CPU uniquement — repli explicite : lent, ≈1,4 Go de mémoire, une ligne à la fois",
  nmtBackendWasmWarning: "WASM CPU sur téléphone : plusieurs dizaines de secondes par ligne et mémoire élevée. Une ligne à la fois ; la session est libérée après le diagnostic.",
  nmtConfidenceThreshold: "Seuil de confiance NMT (log-prob moyenne/token) — en dessous : confiance faible",
  nmtRuntimeMissing: "Modèle pas encore téléchargé.",
  nmtWebgpuYes: "WebGPU est disponible sur cet appareil — l'inférence NMT l'utilisera.",
  nmtWebgpuNo: "WebGPU n'est pas disponible sur cet appareil — l'inférence NMT utilisera WASM avec le timeout par ligne ci-dessous.",
  provenanceTitle: "Provenance",
  nmtValidationTitle: "Validation NMT forcée (admin uniquement)",
  nmtValidationRun: "Lancer la validation NMT",
  nmtValidationRunning: "Validation en cours…",
  nmtValidationDownloadReport: "Télécharger nmt_validation.json",
  lyricsEditorClose: "Fermer l'éditeur de paroles",
});
Object.assign(I18N.zh, {
  packageNmtNote: "先查翻譯記憶，之後先用已下載嘅神經模型。",
  pathTranslationMemory: "翻譯記憶（課程語料）",
  pkgTranslationMemory: "翻譯記憶（課程語料）",
  pkgTranslationMemoryDesc: "1,712 個詞彙＋41 課已翻譯課文＋內置歌詞（EN/FR/中文），喺 NMT 同規則之前查。唔使下載，唔用網絡。",
  tmSegments: "已索引 {n} 個片段（{v} 詞彙 · {s} 課文句子 · {l} 歌詞行）",
  pkgNmt: "HY-MT1.5-1.8B NMT runtime（桌面優先）",
  pkgNmtDesc: "HY-MT1.5-1.8B-ONNX q4，按一下下載（約 1.4 GB）。",
  nmtStateNotInstalled: "未安裝", nmtStateDownloading: "下載緊…",
  nmtStateInstalled: "已安裝", nmtStateError: "錯誤", nmtStateUnavailable: "不可用",
  nmtDownload: "下載模型", nmtDelete: "喺呢部裝置刪除",
  nmtDownloadedSize: "已下載：{size} · {date}",
  nmtApproxSize: "約 {size}（q4），只快取喺呢部裝置",
  nmtOriginNote: "快取屬於呢個網址（{origin}）：喺其他網址（舊 workers.dev 名、Muse…）下載嘅模型唔會喺呢度出現——要喺呢個網址重新下載。",
  nmtTimeout: "WASM 首 token 超時（毫秒）；WebGPU 首 token 2 秒，生成最多 60 秒，模型載入分開計",
  nmtBackend: "NMT 後端",
  nmtBackendAuto: "自動 — WebGPU（安全 device，冇 subgroups）；非受限先用 WASM",
  nmtBackendWebgpu: "只用 WebGPU（安全 device，冇 subgroups）",
  nmtBackendWasm: "只用 WASM CPU — 明確後備：慢、約 1.4 GB 記憶體、逐行運行",
  nmtBackendWasmWarning: "手機 WASM CPU：每行要幾十秒，記憶體用量高。逐行運行；診斷完會釋放 session。",
  nmtConfidenceThreshold: "NMT 信心門檻（每 token 平均 log-prob）——低過就信心低",
  nmtRuntimeMissing: "模型未下載。",
  nmtWebgpuYes: "呢部裝置有 WebGPU——NMT 推論會用佢。",
  nmtWebgpuNo: "呢部裝置冇 WebGPU——NMT 推論會用 WASM，連下面嘅每行超時。",
  provenanceTitle: "來源",
  nmtValidationTitle: "強制 NMT 驗證（只限管理員）",
  nmtValidationRun: "運行 NMT 驗證",
  nmtValidationRunning: "驗證運行緊…",
  nmtValidationDownloadReport: "下載 nmt_validation.json",
  lyricsEditorClose: "關閉歌詞編輯器",
});

// Labels for the new saved-progress features, in the app's three languages.
Object.assign(I18N.en, { bestScore: "Best", savedNote: "", resetProgress: "Reset my progress", resetDone: "Progress reset.", resetConfirm: "Erase progress, XP and lists? Tap again to confirm.",
  gamesSub: "",
  vocabGamesTitle: "Vocabulary games", vocabGamesSub: "Words from the books: meanings, jyutping and listening.",
  grammarGamesTitle: "Grammar games 文法遊戲", grammarGamesSub: "Particles, classifiers, aspect markers and sentence patterns — straight from the lesson dialogues, with a teacher's note explaining every mistake.",
  lessonLevel: "Lesson", allLessons: "All lessons",
  gParticle: "Particle Picker", gParticleD: "Complete the real dialogue line with the right final particle: 呀, 啦, 呢, 㗎…",
  gClassifier: "Classifier Challenge", gClassifierD: "一部車, 一枝筆, 一幅畫… listen and pick the classifier that fits the noun.",
  gAspect: "Aspect Lab", gAspectD: "咗 completed, 緊 in progress, 過 experience, 完 finished — listen and choose the marker.",
  gBuilder: "Sentence Builder", gBuilderD: "Rebuild a real dialogue sentence in Cantonese from its translation, tile by tile.",
  gPattern: "Pattern Quest", gPatternD: "Hear grammar patterns — 嘅, 哋, 之後, 越嚟越, 得唔得… — and match them with what they mean.",
  gError: "Spot the Error", gErrorD: "One word is in the wrong place. Tap it!",
  sentences: "5 sentences",
  qParticle: "Which final particle completes the sentence?",
  qClassifier: "Which classifier fits here?",
  qAspect: "Which aspect marker fits here?",
  qBuilder: "Rebuild the sentence in the right order.",
  qPattern: "What does this pattern mean?",
  qPatternRev: "Which pattern means this?",
  qError: "Tap the word that is in the wrong place.",
  fromLesson: "From {x}", widenedNote: "Not enough examples at this level yet — using a wider selection.",
  checkBtn: "Check ✓", clearTiles: "Clear", tryAgain: "Not yet — try rearranging the tiles.",
  correctOrder: "The sentence was:", yourSentence: "Your sentence", tapTiles: "Tap tiles to build it…",
  exampleLabel: "Example from the lessons:" });
Object.assign(I18N.fr, { bestScore: "Record", savedNote: "", resetProgress: "Réinitialiser ma progression", resetDone: "Progression réinitialisée.", resetConfirm: "Effacer progression, XP et listes ? Touche encore pour confirmer.",
  gamesSub: "",
  vocabGamesTitle: "Jeux de vocabulaire", vocabGamesSub: "Les mots des livres : sens, jyutping et écoute.",
  grammarGamesTitle: "Jeux de grammaire 文法遊戲", grammarGamesSub: "Particules, classificateurs, marqueurs d'aspect et motifs de phrases — directement tirés des dialogues des leçons, avec une note du professeur qui explique chaque erreur.",
  lessonLevel: "Leçon", allLessons: "Toutes les leçons",
  gParticle: "Chasse aux particules", gParticleD: "Complète la vraie réplique du dialogue avec la bonne particule finale : 呀, 啦, 呢, 㗎…",
  gClassifier: "Défi classificateurs", gClassifierD: "一部車, 一枝筆, 一幅畫… écoute et choisis le classificateur qui va avec le nom.",
  gAspect: "Labo des aspects", gAspectD: "咗 accompli, 緊 en cours, 過 expérience, 完 terminé — écoute et choisis le marqueur.",
  gBuilder: "Constructeur de phrases", gBuilderD: "Reconstruis en cantonais une vraie phrase des dialogues à partir de sa traduction, tuile par tuile.",
  gPattern: "Quête des motifs", gPatternD: "Écoute les motifs grammaticaux — 嘅, 哋, 之後, 越嚟越, 得唔得… — et associe-les à leur sens.",
  gError: "Repère l'erreur", gErrorD: "Un mot n'est pas à sa place. Touche-le !",
  sentences: "5 phrases",
  qParticle: "Quelle particule finale complète la phrase ?",
  qClassifier: "Quel classificateur va ici ?",
  qAspect: "Quel marqueur d'aspect va ici ?",
  qBuilder: "Reconstruis la phrase dans le bon ordre.",
  qPattern: "Que signifie ce motif ?",
  qPatternRev: "Quel motif signifie cela ?",
  qError: "Touche le mot qui n'est pas à sa place.",
  fromLesson: "Tiré de {x}", widenedNote: "Pas encore assez d'exemples à ce niveau — sélection élargie.",
  checkBtn: "Vérifier ✓", clearTiles: "Effacer", tryAgain: "Pas encore — réarrange les tuiles.",
  correctOrder: "La phrase était :", yourSentence: "Ta phrase", tapTiles: "Touche les tuiles pour la construire…",
  exampleLabel: "Exemple tiré des leçons :" });
Object.assign(I18N.zh, { bestScore: "最佳", savedNote: "", resetProgress: "重設我的進度", resetDone: "進度已重設。", resetConfirm: "清除進度、經驗值同清單？再撳一次確認。",
  gamesSub: "",
  vocabGamesTitle: "詞彙遊戲", vocabGamesSub: "書入面嘅詞語：意思、粵拼同聆聽。",
  grammarGamesTitle: "文法遊戲", grammarGamesSub: "助詞、量詞、體標記同句式——全部嚟自課文對話，答錯嗰陣，老師筆記會解釋點解。",
  lessonLevel: "課", allLessons: "全部課",
  gParticle: "揀助詞", gParticleD: "用啱嘅句末助詞完成真實對話：呀、啦、呢、㗎…",
  gClassifier: "量詞挑戰", gClassifierD: "一部車、一枝筆、一幅畫……聽吓，揀啱名詞嘅量詞。",
  gAspect: "體標記實驗室", gAspectD: "咗完成、緊進行中、過經驗、完做完——聽吓，揀啱標記。",
  gBuilder: "砌句子", gBuilderD: "睇住翻譯，逐塊磚砌返對話入面嘅真實句子。",
  gPattern: "句式任務", gPatternD: "聽文法句式——嘅、哋、之後、越嚟越、得唔得……同意思配對。",
  gError: "搵錯處", gErrorD: "有一個詞放錯位置，撳佢出嚟！",
  sentences: "5 句",
  qParticle: "邊個句末助詞可以完成呢句？",
  qClassifier: "呢度應該用邊個量詞？",
  qAspect: "呢度應該用邊個體標記？",
  qBuilder: "將句子按正確次序砌返出嚟。",
  qPattern: "呢個句式係咩意思？",
  qPatternRev: "邊個句式係呢個意思？",
  qError: "撳嗰個放錯位置嘅詞。",
  fromLesson: "出自 {x}", widenedNote: "呢個程度例子唔夠——用較闊嘅範圍。",
  checkBtn: "檢查 ✓", clearTiles: "清除", tryAgain: "未啱——試吓重新排列。",
  correctOrder: "原句係：", yourSentence: "你嘅句子", tapTiles: "撳詞語磚砌句子…",
  exampleLabel: "課文例子：" });
Object.assign(I18N.en, { showTrans: "Translation", showLineTrans: "Show translation",
  hideLineTrans: "Hide translation", translatingLine: "Translating…",
  transUnavailable: "Translation not available yet — tap Translation to try again.",
  teacherNote: "Teacher's note",
  expandAll: "Expand all", collapseAll: "Collapse all",
  lessonNav: "Lesson navigation",
  chooseAvatar: "Choose your avatar", avatarAlt: "Avatar {n}",
  music: "Music", musicTitle: "Cantopop playlist", musicTrackList: "Playlist songs",
  musicFilterArtistLabel: "Filter by artist or song", musicFilterArtistPh: "Artist or song title…",
  musicSortLabel: "Sort", musicSortPlaylist: "Playlist",
  musicSortArtistAsc: "Artist A–Z", musicSortArtistDesc: "Artist Z–A",
  musicTrackCount: "{n} / {total} songs",
  musicNoArtistMatch: "No song or artist matching “{q}”.",
  musicRefreshPlaylist: "Refresh playlist", musicRefreshingPlaylist: "Refreshing…",
  musicPlaylistRefreshed: "Playlist updated: {n} songs.",
  musicPlaylistRefreshFailed: "The playlist could not be refreshed right now.",
  musicLoading: "Loading the player…",
  musicLoadFailed: "The player could not load in this browser. Show the built-in player to listen here, open the playlist in YouTube Music, or try again.",
  musicShowPlayer: "Show player",
  musicAutoplayBlocked: "Your browser blocked automatic playback — tap Play to start the music.",
  musicSkipped: "That song is unavailable here — skipping to the next one…",
  musicUnavailable: "Several songs are unavailable in this browser. Try again, or open the playlist in YouTube Music.",
  retryBtn: "Try again",
  tools: "Tools", toolsTitle: "Cantonese tools",
  toolOfflineReady: "Offline ready — preloaded in the app", toolOnline: "Online", toolOfflineNow: "You are offline — the preloaded tools keep working.",
  toolJyutTitle: "Characters → Jyutping",
  toolJyutPh: "你好嗎？我想學廣東話。",
  toolJyutUnknown: "{n} character(s) not in the preloaded dictionary",
  toolJyutAi: "Complete with AI (online)", toolCopy: "Copy", toolCopied: "Copied!",
  toolTrTitle: "Cantonese → translation",
  toolTrSub: "Paste Cantonese, choose the target language. Works offline.",
  toolTrPh: "唔該，我想買飛去香港。",
  toolTrLang: "Translate into", toolTrBtn: "Translate offline", toolTrAi: "Refine with AI (online)",
  toolWorking: "Working…", toolFailed: "AI unavailable right now — the offline result above still stands.",
  toolOfflineExact: "Preloaded sentence translation (offline)",
  toolOfflineWords: "Offline dictionary translation, word by word",
  toolOfflineImproved: "Offline translation (translation memory / phrase table / improved rules)",
  toolCoverage: "{a}/{b} words recognised offline",
  toolUnknownWord: "not in the preloaded dictionary",
  toolCachedAi: "AI result kept on this device (offline reuse)",
  musicSub: "Listen to the ASIA - CANTOPOP playlist right here while you learn.",
  musicOpen: "Open in YouTube Music",
  musicPlay: "Play", musicPause: "Pause", musicPrev: "Previous track", musicNext: "Next track", musicAlbum: "Album", musicYear: "Year", musicShuffle: "Shuffle", musicVolume: "Volume", musicMute: "Mute", musicUnmute: "Unmute" });
Object.assign(I18N.fr, { showTrans: "Traduction", showLineTrans: "Afficher la traduction",
  hideLineTrans: "Masquer la traduction", translatingLine: "Traduction en cours…",
  transUnavailable: "Traduction pas encore disponible — touche Traduction pour réessayer.",
  teacherNote: "Note du professeur",
  expandAll: "Tout déplier", collapseAll: "Tout replier",
  lessonNav: "Navigation dans la leçon",
  chooseAvatar: "Choisis ton avatar", avatarAlt: "Avatar {n}",
  music: "Musique", musicTitle: "Playlist Cantopop", musicTrackList: "Chansons de la playlist",
  musicFilterArtistLabel: "Filtrer par artiste ou chanson", musicFilterArtistPh: "Artiste ou titre de la chanson…",
  musicSortLabel: "Trier", musicSortPlaylist: "Playlist",
  musicSortArtistAsc: "Artiste A–Z", musicSortArtistDesc: "Artiste Z–A",
  musicTrackCount: "{n} / {total} chansons",
  musicNoArtistMatch: "Aucune chanson ni artiste correspondant à « {q} ».",
  musicRefreshPlaylist: "Actualiser la playlist", musicRefreshingPlaylist: "Actualisation…",
  musicPlaylistRefreshed: "Playlist mise à jour : {n} chansons.",
  musicPlaylistRefreshFailed: "La playlist n'a pas pu être actualisée pour le moment.",
  musicLoading: "Chargement du lecteur…",
  musicLoadFailed: "Le lecteur n'a pas pu se charger dans ce navigateur. Affiche le lecteur intégré pour écouter ici, ouvre la playlist dans YouTube Music, ou réessaie.",
  musicShowPlayer: "Afficher le lecteur",
  musicAutoplayBlocked: "Ton navigateur a bloqué la lecture automatique — touche Lecture pour démarrer la musique.",
  musicSkipped: "Cette chanson n'est pas disponible ici — passage à la suivante…",
  musicUnavailable: "Plusieurs chansons ne sont pas disponibles dans ce navigateur. Réessaie, ou ouvre la playlist dans YouTube Music.",
  retryBtn: "Réessayer",
  tools: "Outils", toolsTitle: "Outils cantonais",
  toolOfflineReady: "Prêt hors ligne — préchargé dans l'app", toolOnline: "En ligne", toolOfflineNow: "Tu es hors ligne — les outils préchargés continuent de marcher.",
  toolJyutTitle: "Caractères → Jyutping",
  toolJyutPh: "你好嗎？我想學廣東話。",
  toolJyutUnknown: "{n} caractère(s) hors dictionnaire préchargé",
  toolJyutAi: "Compléter avec l'IA (en ligne)", toolCopy: "Copier", toolCopied: "Copié !",
  toolTrTitle: "Cantonais → traduction",
  toolTrSub: "Colle du cantonais, choisis la langue cible. Hors ligne.",
  toolTrPh: "唔該，我想買飛去香港。",
  toolTrLang: "Traduire en", toolTrBtn: "Traduire hors ligne", toolTrAi: "Affiner avec l'IA (en ligne)",
  toolWorking: "En cours…", toolFailed: "IA indisponible pour le moment — le résultat hors ligne ci-dessus reste valable.",
  toolOfflineExact: "Traduction de phrase préchargée (hors ligne)",
  toolOfflineWords: "Traduction dictionnaire hors ligne, mot à mot",
  toolOfflineImproved: "Traduction hors ligne (translation memory / phrase table / règles améliorées)",
  toolCoverage: "{a}/{b} mots reconnus hors ligne",
  toolUnknownWord: "hors dictionnaire préchargé",
  toolCachedAi: "Résultat IA conservé sur cet appareil (réutilisable hors ligne)",
  musicSub: "Écoute la playlist ASIA - CANTOPOP directement ici pendant que tu apprends.",
  musicOpen: "Ouvrir dans YouTube Music",
  musicPlay: "Lecture", musicPause: "Pause", musicPrev: "Titre précédent", musicNext: "Titre suivant", musicAlbum: "Album", musicYear: "Année", musicShuffle: "Lecture aléatoire", musicVolume: "Volume", musicMute: "Couper le son", musicUnmute: "Rétablir le son" });
Object.assign(I18N.zh, { showTrans: "翻譯", showLineTrans: "顯示翻譯",
  hideLineTrans: "隱藏翻譯", translatingLine: "翻譯緊…",
  transUnavailable: "翻譯暫時未有——撳「翻譯」再試。",
  teacherNote: "老師筆記",
  expandAll: "展開全部", collapseAll: "收起全部",
  lessonNav: "課文導航",
  chooseAvatar: "揀你嘅頭像", avatarAlt: "頭像 {n}",
  music: "音樂", musicTitle: "Cantopop 歌單", musicTrackList: "歌單歌曲",
  musicFilterArtistLabel: "按歌手或歌名篩選", musicFilterArtistPh: "歌手或歌名…",
  musicSortLabel: "排序", musicSortPlaylist: "歌單",
  musicSortArtistAsc: "歌手 A–Z", musicSortArtistDesc: "歌手 Z–A",
  musicTrackCount: "{n} / {total} 首歌",
  musicNoArtistMatch: "冇歌名或歌手符合「{q}」嘅歌。",
  musicRefreshPlaylist: "更新歌單", musicRefreshingPlaylist: "更新緊…",
  musicPlaylistRefreshed: "歌單已更新：{n} 首歌。",
  musicPlaylistRefreshFailed: "而家更新唔到歌單。",
  musicLoading: "載入緊播放器…",
  musicLoadFailed: "呢個瀏覽器載入唔到播放器。顯示內置播放器喺度聽、喺 YouTube Music 開啟歌單，或者再試。",
  musicShowPlayer: "顯示播放器",
  musicAutoplayBlocked: "瀏覽器阻止咗自動播放——撳播放開始聽歌。",
  musicSkipped: "呢首歌喺度播唔到——跳去下一首…",
  musicUnavailable: "有幾首歌喺呢個瀏覽器播唔到。再試，或者喺 YouTube Music 開啟歌單。",
  retryBtn: "再試",
  tools: "工具", toolsTitle: "廣東話工具",
  toolOfflineReady: "離線可用 — 已預載喺 app", toolOnline: "上網中", toolOfflineNow: "你而家離線 — 預載工具照樣用得。",
  toolJyutTitle: "漢字 → 粵拼",
  toolJyutPh: "你好嗎？我想學廣東話。",
  toolJyutUnknown: "{n} 個字唔喺預載字典入面",
  toolJyutAi: "用 AI 補完（上網）", toolCopy: "複製", toolCopied: "複製咗！",
  toolTrTitle: "廣東話 → 翻譯",
  toolTrSub: "貼上廣東話，揀目標語言。離線可用。",
  toolTrPh: "唔該，我想買飛去香港。",
  toolTrLang: "翻譯做", toolTrBtn: "離線翻譯", toolTrAi: "用 AI 修飾（上網）",
  toolWorking: "處理緊…", toolFailed: "AI 暫時用唔到 — 上面嘅離線結果仍然有效。",
  toolOfflineExact: "預載句子翻譯（離線）",
  toolOfflineWords: "離線字典翻譯，逐詞拆解",
  toolOfflineImproved: "離線翻譯（翻譯記憶／短語表／改良規則）",
  toolCoverage: "離線認到 {a}/{b} 個詞",
  toolUnknownWord: "唔喺預載字典入面",
  toolCachedAi: "AI 結果已留喺呢部裝置（離線可用返）",
  musicSub: "喺呢度直接聽 ASIA - CANTOPOP 歌單，一邊學一邊聽。",
  musicOpen: "喺 YouTube Music 開啟",
  musicPlay: "播放", musicPause: "暫停", musicPrev: "上一首", musicNext: "下一首", musicAlbum: "專輯", musicYear: "年份", musicShuffle: "隨機播放", musicVolume: "音量", musicMute: "靜音", musicUnmute: "取消靜音" });
/* CEFR level of each vocabulary entry (estimated like a teacher would,
   from where the word first appears and how hard it is) — shown instead
   of the lessons where the word appears. */
Object.assign(I18N.en, { cefrLevel: "CEFR level", allCefr: "All levels",
  cefrOf: "Estimated CEFR level {x}", sortCefr: "CEFR level" });
Object.assign(I18N.fr, { cefrLevel: "Niveau CECR", allCefr: "Tous niveaux",
  cefrOf: "Niveau CECR estimé : {x}", sortCefr: "Niveau CECR" });
Object.assign(I18N.zh, { cefrLevel: "CEFR 等級", allCefr: "全部等級",
  cefrOf: "估計 CEFR 等級：{x}", sortCefr: "CEFR 等級" });
/* Thematic kawaii illustration of each vocabulary word (see
   vocab-images.ts): the theme name is shown as a tag on the card and
   used as the illustration's alternative text. */
Object.assign(I18N.en, { theme_food: "Food & drink", theme_family: "Family & people",
  theme_home: "Home & daily life", theme_travel: "Travel & places",
  theme_school: "School & language", theme_shopping: "Shopping, money & work",
  theme_time: "Time & numbers", theme_nature: "Nature & weather",
  theme_health: "Body & health", theme_communication: "Communication",
  theme_leisure: "Leisure, culture & feelings", theme_expressions: "Expressions & grammar",
  theme_animals: "Animals", theme_colors: "Colours", theme_clothes: "Clothes",
  theme_body: "Body", theme_emotions: "Feelings", theme_actions: "Actions",
  theme_numbers: "Numbers", theme_vehicles: "Transport", theme_city: "City & places",
  theme_market: "Fruit & vegetables", theme_drinks: "Drinks", theme_cooking: "Cooking",
  theme_office: "Work & office", theme_media: "Phone & media", theme_music: "Music",
  theme_cinema: "Cinema", theme_sport: "Sport", theme_celebration: "Celebrations",
  theme_furniture: "Furniture", theme_directions: "Directions & position",
  theme_daynight: "Day & night", theme_compare: "Describing & comparing",
  theme_plants: "Plants & flowers", theme_doctor: "Doctor & health",
  srsDue: "Review", srsDueTitle: "Spaced repetition: this one is due for review",
  srsHomeDue: "{n} word(s) due for review today — games will bring them back first.",
  srsHomeNone: "Spaced repetition is on: words you miss come back sooner, words you know return later.",
  srsAgainSoon: "It will come back in a few questions, then again later today." });
Object.assign(I18N.fr, { theme_food: "Nourriture & boissons", theme_family: "Famille & personnes",
  theme_home: "Maison & quotidien", theme_travel: "Voyages & lieux",
  theme_school: "École & langue", theme_shopping: "Achats, argent & travail",
  theme_time: "Temps & nombres", theme_nature: "Nature & météo",
  theme_health: "Corps & santé", theme_communication: "Communication",
  theme_leisure: "Loisirs, culture & sentiments", theme_expressions: "Expressions & grammaire",
  theme_animals: "Animaux", theme_colors: "Couleurs", theme_clothes: "Vêtements",
  theme_body: "Corps", theme_emotions: "Sentiments", theme_actions: "Actions",
  theme_numbers: "Nombres", theme_vehicles: "Transports", theme_city: "Ville & lieux",
  theme_market: "Fruits & légumes", theme_drinks: "Boissons", theme_cooking: "Cuisine",
  theme_office: "Travail & bureau", theme_media: "Téléphone & médias", theme_music: "Musique",
  theme_cinema: "Cinéma", theme_sport: "Sport", theme_celebration: "Fêtes",
  theme_furniture: "Meubles", theme_directions: "Directions & positions",
  theme_daynight: "Jour & nuit", theme_compare: "Décrire & comparer",
  theme_plants: "Plantes & fleurs", theme_doctor: "Médecin & santé",
  srsDue: "À réviser", srsDueTitle: "Répétition espacée : celui-ci est à réviser maintenant",
  srsHomeDue: "{n} mot(s) à réviser aujourd'hui — les jeux te les reproposeront en premier.",
  srsHomeNone: "Répétition espacée activée : les mots ratés reviennent plus vite, les mots sus reviennent plus tard.",
  srsAgainSoon: "Il reviendra dans quelques questions, puis plus tard aujourd'hui." });
Object.assign(I18N.zh, { theme_food: "飲食", theme_family: "家人同人物",
  theme_home: "屋企同日常生活", theme_travel: "旅行同地方",
  theme_school: "學校同語言", theme_shopping: "購物、金錢同工作",
  theme_time: "時間同數字", theme_nature: "大自然同天氣",
  theme_health: "身體同健康", theme_communication: "溝通",
  theme_leisure: "休閒、文化同感受", theme_expressions: "表達同文法",
  theme_animals: "動物", theme_colors: "顏色", theme_clothes: "衫褲鞋襪",
  theme_body: "身體", theme_emotions: "感受", theme_actions: "動作",
  theme_numbers: "數字", theme_vehicles: "交通工具", theme_city: "城市同地方",
  theme_market: "生果同蔬菜", theme_drinks: "飲品", theme_cooking: "煮嘢食",
  theme_office: "工作同辦公室", theme_media: "電話同媒體", theme_music: "音樂",
  theme_cinema: "電影", theme_sport: "運動", theme_celebration: "節日慶祝",
  theme_furniture: "傢俬", theme_directions: "方向同位置",
  theme_daynight: "日頭同夜晚", theme_compare: "形容同比較",
  theme_plants: "植物同花", theme_doctor: "醫生同健康",
  srsDue: "要溫習", srsDueTitle: "間隔重複：呢個而家要溫習",
  srsHomeDue: "今日有 {n} 個詞要溫習——遊戲會優先出返嚟。",
  srsHomeNone: "間隔重複已開啟：答錯嘅詞會快啲再出現，識嘅詞會遲啲先返嚟。",
  srsAgainSoon: "佢會喺幾條問題之後再出現，今日稍後亦會再溫習。" });
/* Marked words + learning lists generated from the selected filters. */
Object.assign(I18N.en, { markWord: "Mark this word to learn", unmarkWord: "Unmark this word",
  markedWord: "Marked to learn", markedWords: "Marked words", markedCount: "{n} marked",
  wordMarked: "Marked to learn ✓", wordUnmarked: "Mark removed",
  myLists: "My learning lists", createList: "Create a list from these filters ({n} words)",
  listNamePh: "List name (optional — the filters are used otherwise)",
  listCreated: "List “{name}” created with {n} words ✓",
  listEmpty: "No word matches these filters yet — widen them to create a list.",
  listWords: "{n} words", viewList: "View this list", deleteList: "Delete this list",
  confirmDeleteList: "Delete?", listDeleted: "List deleted",
  noListsYet: "",
  allWordsList: "All words", viewingList: "List: {name}", clearListFilter: "Show all words again",
  markedOnlyHint: "Only your marked words" });
Object.assign(I18N.fr, { markWord: "Marquer ce mot à apprendre", unmarkWord: "Retirer le marquage de ce mot",
  markedWord: "Marqué à apprendre", markedWords: "Mots marqués", markedCount: "{n} marqué(s)",
  wordMarked: "Mot marqué à apprendre ✓", wordUnmarked: "Marquage retiré",
  myLists: "Mes listes d'apprentissage", createList: "Créer une liste avec ces filtres ({n} mots)",
  listNamePh: "Nom de la liste (facultatif — sinon les filtres servent de nom)",
  listCreated: "Liste « {name} » créée avec {n} mots ✓",
  listEmpty: "Aucun mot ne correspond à ces filtres — élargis-les pour créer une liste.",
  listWords: "{n} mots", viewList: "Voir cette liste", deleteList: "Supprimer cette liste",
  confirmDeleteList: "Supprimer ?", listDeleted: "Liste supprimée",
  noListsYet: "",
  allWordsList: "Tous les mots", viewingList: "Liste : {name}", clearListFilter: "Réafficher tous les mots",
  markedOnlyHint: "Seulement tes mots marqués" });
Object.assign(I18N.zh, { markWord: "標記呢個詞嚟學", unmarkWord: "取消標記呢個詞",
  markedWord: "已標記要學", markedWords: "已標記嘅詞", markedCount: "已標記 {n} 個",
  wordMarked: "已標記要學 ✓", wordUnmarked: "已取消標記",
  myLists: "我嘅學習清單", createList: "用呢啲篩選建立清單（{n} 個詞）",
  listNamePh: "清單名稱（可選——唔填就用篩選做名）",
  listCreated: "清單「{name}」已建立，有 {n} 個詞 ✓",
  listEmpty: "冇詞符合呢啲篩選——放寬啲先建立到清單。",
  listWords: "{n} 個詞", viewList: "睇呢個清單", deleteList: "刪除呢個清單",
  confirmDeleteList: "刪除？", listDeleted: "清單已刪除",
  noListsYet: "",
  allWordsList: "全部詞語", viewingList: "清單：{name}", clearListFilter: "顯示返全部詞語",
  markedOnlyHint: "只顯示你標記咗嘅詞" });
Object.assign(I18N.en, { searchLessons: "Search a lesson… (title, topic, number)", filterAll: "All", filterProgress: "In progress",
  filterDone: "Completed", filterOriginal: "Original audio", filterVoice: "Voice audio",
  noLessonsFound: "No lesson matches. Try another word or clear the filters.", clearFilters: "Clear search & filters",
  lessonsCount: "{a} lessons", lessonCountOne: "1 lesson", upNext: "Up next", comingLater: "Lessons {a}–{b} · not in the app yet",
  voiceNote: "",
  voiceFound: "Cantonese voices on this device: {x}.", voiceOne: "Only one Cantonese voice was found on this device, so characters are told apart by pitch.",
  voiceNone: "No Cantonese voice was found on this device yet — your browser's default voice will be used.",
  femaleVoice: "feminine voice", maleVoice: "masculine voice" });
Object.assign(I18N.fr, { searchLessons: "Chercher une leçon… (titre, thème, numéro)", filterAll: "Toutes", filterProgress: "En cours",
  filterDone: "Terminées", filterOriginal: "Audio d'origine", filterVoice: "Voix générée",
  noLessonsFound: "Aucune leçon ne correspond. Essaie un autre mot ou efface les filtres.", clearFilters: "Effacer recherche et filtres",
  lessonsCount: "{a} leçons", lessonCountOne: "1 leçon", upNext: "À suivre", comingLater: "Leçons {a}–{b} · pas encore dans l'app",
  voiceNote: "",
  voiceFound: "Voix cantonaises sur cet appareil : {x}.", voiceOne: "Une seule voix cantonaise trouvée sur cet appareil : les personnages se distinguent par la hauteur de voix.",
  voiceNone: "Aucune voix cantonaise trouvée pour l'instant sur cet appareil — la voix par défaut du navigateur sera utilisée.",
  femaleVoice: "voix féminine", maleVoice: "voix masculine" });
Object.assign(I18N.zh, { searchLessons: "搵課…（標題、主題、課號）", filterAll: "全部", filterProgress: "進行中",
  filterDone: "已完成", filterOriginal: "原聲錄音", filterVoice: "合成聲音",
  noLessonsFound: "搵唔到啱嘅課，試吓其他字或者清除篩選。", clearFilters: "清除搜尋同篩選",
  lessonsCount: "{a} 課", lessonCountOne: "1 課", upNext: "下一課", comingLater: "第 {a}–{b} 課 · 未加入 app",
  voiceNote: "",
  voiceFound: "呢部機上面嘅廣東話聲音：{x}。", voiceOne: "呢部機只搵到一把廣東話聲音，角色會用音高嚟分辨。",
  voiceNone: "呢部機暫時搵唔到廣東話聲音——會用瀏覽器預設聲音。",
  femaleVoice: "女聲", maleVoice: "男聲" });
/* Game sounds: Jyutping Quest, Memory Pairs and the 60-Second Sprint
   pronounce every word (autoplay + replay button, or on card flip). */
Object.assign(I18N.en, { memSoundHint: "Flip a card to hear its word in Cantonese.",
  listenBlank: "Listen to the sentence (without the missing word)",
  listenWith: "Listen with this choice", listenExample: "Listen to the example sentence",
  builderPrompt: "Rebuild this sentence in Cantonese:",
  builderTranslating: "Translating the sentence…",
  builderTransUnavailable: "Translation unavailable — rebuild the sentence from the word hints." });
Object.assign(I18N.fr, { memSoundHint: "Retourne une carte pour entendre son mot en cantonais.",
  listenBlank: "Écouter la phrase (sans le mot manquant)",
  listenWith: "Écouter avec ce choix", listenExample: "Écouter la phrase d'exemple",
  builderPrompt: "Reconstruis cette phrase en cantonais :",
  builderTranslating: "Traduction de la phrase…",
  builderTransUnavailable: "Traduction indisponible — reconstruis la phrase avec les indices de mots." });
/* Speaking practice: repeat aloud, Cantonese speech recognition. */
Object.assign(I18N.en, { gSpeak: "Speaking Practice", gSpeakD: "Listen, then repeat the word aloud into your microphone — Cantonese speech recognition checks your pronunciation.",
  speakAsk: "Listen, then say this word aloud:", speakStart: "Tap and speak",
  speakListening: "Listening… say it now", speakHeard: "Heard: “{x}”",
  speakExact: "Perfect pronunciation! ✓", speakClose: "Very close — check the highlighted characters and try once more, or continue.",
  speakRetry: "Not quite — listen again and repeat. Watch the characters that are not highlighted.",
  speakNoSupport: "Speech recognition is not available in this browser, so your pronunciation cannot be checked automatically here. You can still practise: listen to the model, repeat aloud, then honestly mark how it went. (Chrome or Edge usually support Cantonese recognition.)",
  speakDenied: "Microphone access was refused or is unavailable. Allow the microphone to be checked automatically, or practise with the self-check below.",
  speakNoSpeech: "Nothing was heard — tap the microphone and speak a little louder, close to the phone.",
  speakError: "Recognition hit a problem ({x}). Try again, or use the self-check below.",
  speakSelfOk: "I said it well ✓", speakSelfNo: "Not yet — next word",
  speakSkip: "Skip this word", speakAttempts: "Attempt {a}/3",
  speakModel: "Listen to the model" });
Object.assign(I18N.fr, { gSpeak: "Pratique orale", gSpeakD: "Écoute, puis répète le mot à voix haute dans ton micro — la reconnaissance vocale cantonaise vérifie ta prononciation.",
  speakAsk: "Écoute, puis dis ce mot à voix haute :", speakStart: "Touche et parle",
  speakListening: "J'écoute… dis-le maintenant", speakHeard: "Entendu : « {x} »",
  speakExact: "Prononciation parfaite ! ✓", speakClose: "Très proche — regarde les caractères surlignés, réessaie une fois ou continue.",
  speakRetry: "Pas tout à fait — réécoute et répète. Fais attention aux caractères non surlignés.",
  speakNoSupport: "La reconnaissance vocale n'est pas disponible dans ce navigateur : ta prononciation ne peut donc pas être vérifiée automatiquement ici. Tu peux quand même t'entraîner : écoute le modèle, répète à voix haute, puis indique honnêtement comment ça s'est passé. (Chrome ou Edge prennent en général en charge la reconnaissance cantonaise.)",
  speakDenied: "L'accès au micro a été refusé ou est indisponible. Autorise le micro pour une vérification automatique, ou entraîne-toi avec l'auto-évaluation ci-dessous.",
  speakNoSpeech: "Rien n'a été entendu — touche le micro et parle un peu plus fort, près du téléphone.",
  speakError: "La reconnaissance a rencontré un problème ({x}). Réessaie, ou utilise l'auto-évaluation ci-dessous.",
  speakSelfOk: "Je l'ai bien dit ✓", speakSelfNo: "Pas encore — mot suivant",
  speakSkip: "Passer ce mot", speakAttempts: "Essai {a}/3",
  speakModel: "Écouter le modèle" });
Object.assign(I18N.zh, { gSpeak: "口語練習", gSpeakD: "聽完之後，大聲跟住讀個詞——廣東話語音識別會檢查你嘅發音。",
  speakAsk: "聽完之後，大聲讀呢個詞：", speakStart: "撳住講",
  speakListening: "聽緊…而家講啦", speakHeard: "聽到：「{x}」",
  speakExact: "發音完美！✓", speakClose: "好接近——睇吓標示咗嘅字，再試一次或者繼續。",
  speakRetry: "未係好啱——再聽多次跟住讀，留意冇標示嘅字。",
  speakNoSupport: "呢個瀏覽器冇語音識別，所以喺度唔可以自動檢查你嘅發音。你仍然可以練習：聽示範、大聲跟讀，然後老實揀講成點。（Chrome 或者 Edge 通常支援廣東話識別。）",
  speakDenied: "咪高峰權限被拒絕或者用唔到。允許咪高峰就可以自動檢查，或者用下面嘅自我評估練習。",
  speakNoSpeech: "聽唔到聲——撳咪高峰，近啲電話大聲少少講。",
  speakError: "識別出咗問題（{x}）。再試一次，或者用下面嘅自我評估。",
  speakSelfOk: "我講得好 ✓", speakSelfNo: "未得——下一個詞",
  speakSkip: "跳過呢個詞", speakAttempts: "第 {a}/3 次嘗試",
  speakModel: "聽示範" });
/* Teacher additions in lessons (clearly marked, original untouched). */
Object.assign(I18N.en, { themeFilter: "Theme", allThemes: "All themes" });
Object.assign(I18N.fr, { themeFilter: "Thème", allThemes: "Tous les thèmes" });
Object.assign(I18N.zh, { themeFilter: "主題", allThemes: "全部主題" });
Object.assign(I18N.en, { teacherAdditions: "Teacher's additions",
  teacherBadge: "Teacher addition",
  teacherNoteFull: "Teacher's note · Vocabulary / Grammar / Culture",
  teacherVocab: "More vocabulary", teacherGrammar: "Grammar focus",
  teacherCulture: "Culture note" });
Object.assign(I18N.fr, { teacherAdditions: "Ajouts du professeur",
  teacherBadge: "Ajout du professeur",
  teacherNoteFull: "Note du professeur · Vocabulaire / Grammaire / Culture",
  teacherVocab: "Vocabulaire supplémentaire", teacherGrammar: "Point de grammaire",
  teacherCulture: "Note culturelle" });
Object.assign(I18N.zh, { teacherAdditions: "老師補充",
  teacherBadge: "老師補充",
  teacherNoteFull: "老師筆記 · 詞彙 / 文法 / 文化",
  teacherVocab: "補充詞彙", teacherGrammar: "文法重點",
  teacherCulture: "文化小知識" });
/* Teacher's note explaining a mistake in the games (Lam, 2026-12-30):
   every wrong answer — vocabulary, listening, jyutping, memory,
   sprint, speaking, grammar, builder and spot-the-error —
   shows what was picked, what was right, and why they differ. */
Object.assign(I18N.en, {
  tnPickedMeaning: "You picked \u201c{a}\u201d \u2014 that is the meaning of {b} ({c}).",
  tnHereMeans: "Here, {a} ({b}) means \u201c{c}\u201d.",
  tnAlsoMeans: "It can also mean: {a}.",
  tnCategory: "Category: {a}.",
  tnPickedJyut: "You picked {a}.",
  tnJyutIs: "{a} is pronounced {b} \u2014 \u201c{c}\u201d.",
  tnJyutOfOther: "{a} is the pronunciation of {b} \u2014 \u201c{c}\u201d.",
  tnToneDiff: "Careful with the tone: {a} is tone {b}, not tone {c}. In Cantonese, changing the tone changes the word.",
  tnSyllableDiff: "Listen to the syllable: it is {a}, not {b}.",
  tnPickedWord: "You picked {a} ({b}) \u2014 \u201c{c}\u201d.",
  tnHeardWas: "The word you heard was {a} ({b}) \u2014 \u201c{c}\u201d.",
  tnHomophone: "They sound the same ({a}) but the characters \u2014 and the meanings \u2014 are different.",
  tnMemory: "These two do not go together: {a} ({b}) means \u201c{c}\u201d, and {d} ({e}) means \u201c{f}\u201d. Each belongs with its own pair.",
  tnSpeakHeard: "You said \u201c{a}\u201d; the target is {b} ({c}) \u2014 \u201c{d}\u201d.",
  tnSpeakMissed: "The character(s) to work on: {a}. Listen to the model, then repeat syllable by syllable: {b}.",
  tnSpeakSelf: "No problem \u2014 {a} is pronounced {b} and means \u201c{c}\u201d. Listen once more and repeat it aloud before moving on.",
  tnGrammarPicked: "You picked {a}; the sentence needs {b}.",
  tnBuilderHint: "Almost: at position {a} you put {b}, but the sentence needs {c} there. Check what comes just before and after it in the dialogue order.",
  tnBuilderFinal: "Your order was {a}. The dialogue sentence is {b} \u2014 {c}.",
  tnErrorPicked: "You tapped {a}; the two swapped characters are {b}." });
Object.assign(I18N.fr, {
  tnPickedMeaning: "Tu as choisi \u00ab {a} \u00bb \u2014 c'est le sens de {b} ({c}).",
  tnHereMeans: "Ici, {a} ({b}) veut dire \u00ab {c} \u00bb.",
  tnAlsoMeans: "Il peut aussi vouloir dire : {a}.",
  tnCategory: "Cat\u00e9gorie : {a}.",
  tnPickedJyut: "Tu as choisi {a}.",
  tnJyutIs: "{a} se prononce {b} \u2014 \u00ab {c} \u00bb.",
  tnJyutOfOther: "{a} est la prononciation de {b} \u2014 \u00ab {c} \u00bb.",
  tnToneDiff: "Attention au ton : {a} est au ton {b}, pas au ton {c}. En cantonais, changer le ton change le mot.",
  tnSyllableDiff: "\u00c9coute la syllabe : c'est {a}, pas {b}.",
  tnPickedWord: "Tu as choisi {a} ({b}) \u2014 \u00ab {c} \u00bb.",
  tnHeardWas: "Le mot entendu \u00e9tait {a} ({b}) \u2014 \u00ab {c} \u00bb.",
  tnHomophone: "Ils se prononcent pareil ({a}) mais les caract\u00e8res \u2014 et les sens \u2014 sont diff\u00e9rents.",
  tnMemory: "Ces deux-l\u00e0 ne vont pas ensemble : {a} ({b}) veut dire \u00ab {c} \u00bb, et {d} ({e}) veut dire \u00ab {f} \u00bb. Chacun va avec sa propre paire.",
  tnSpeakHeard: "Tu as dit \u00ab {a} \u00bb ; le mot vis\u00e9 est {b} ({c}) \u2014 \u00ab {d} \u00bb.",
  tnSpeakMissed: "Le(s) caract\u00e8re(s) \u00e0 retravailler : {a}. \u00c9coute le mod\u00e8le, puis r\u00e9p\u00e8te syllabe par syllabe : {b}.",
  tnSpeakSelf: "Pas de souci \u2014 {a} se prononce {b} et veut dire \u00ab {c} \u00bb. R\u00e9\u00e9coute-le et r\u00e9p\u00e8te-le \u00e0 voix haute avant de continuer.",
  tnGrammarPicked: "Tu as choisi {a} ; la phrase demande {b}.",
  tnBuilderHint: "Presque : \u00e0 la position {a}, tu as mis {b}, mais la phrase demande {c} \u00e0 cet endroit. Regarde ce qui vient juste avant et juste apr\u00e8s dans l'ordre du dialogue.",
  tnBuilderFinal: "Ton ordre \u00e9tait {a}. La phrase du dialogue est {b} \u2014 {c}.",
  tnErrorPicked: "Tu as touch\u00e9 {a} ; les deux caract\u00e8res intervertis sont {b}." });
Object.assign(I18N.zh, {
  tnPickedMeaning: "你揀咗「{a}」——呢個係{b}（{c}）嘅意思。",
  tnHereMeans: "呢度嘅{a}（{b}）意思係「{c}」。",
  tnAlsoMeans: "佢亦都可以解：{a}。",
  tnCategory: "類別：{a}。",
  tnPickedJyut: "你揀咗{a}。",
  tnJyutIs: "{a}讀{b}——「{c}」。",
  tnJyutOfOther: "{a}係{b}嘅讀音——「{c}」。",
  tnToneDiff: "留意聲調：{a}係第{b}聲，唔係第{c}聲。廣東話改咗聲調，意思就會唔同。",
  tnSyllableDiff: "聽清楚個音節：係{a}，唔係{b}。",
  tnPickedWord: "你揀咗{a}（{b}）——「{c}」。",
  tnHeardWas: "你聽到嘅詞係{a}（{b}）——「{c}」。",
  tnHomophone: "佢哋讀音一樣（{a}），但係字同意思都唔同。",
  tnMemory: "呢兩個唔係一對：{a}（{b}）解「{c}」，{d}（{e}）解「{f}」。每一個都有自己嘅配對。",
  tnSpeakHeard: "你講咗「{a}」；目標詞係{b}（{c}）——「{d}」。",
  tnSpeakMissed: "要練嘅字：{a}。聽吓示範，再逐個音節跟住讀：{b}。",
  tnSpeakSelf: "唔緊要——{a}讀{b}，意思係「{c}」。再聽一次，大聲跟住讀先好繼續。",
  tnGrammarPicked: "你揀咗{a}；呢句需要{b}。",
  tnBuilderHint: "差唔多：你喺第{a}個位置放咗{b}，但係呢句嗰度需要{c}。睇吓對話次序入面，佢前後係咩。",
  tnBuilderFinal: "你嘅次序係{a}。對話原句係{b}——{c}。",
  tnErrorPicked: "你撳咗{a}；調轉咗嘅兩個字係{b}。" });

Object.assign(I18N.zh, { memSoundHint: "反一張牌，就可以聽到嗰個生字嘅廣東話讀音。",
  listenBlank: "聽句句子（唔包缺少嘅詞）",
  listenWith: "用呢個選擇聽", listenExample: "聽例句",
  builderPrompt: "用廣東話砌返呢句：",
  builderTranslating: "翻譯緊呢句…",
  builderTransUnavailable: "暫時翻譯唔到——用詞語提示砌返呢句。" });
/* Precise error messages (never a bare generic message). */
Object.assign(I18N.en, {
   });
Object.assign(I18N.fr, {
   });
Object.assign(I18N.zh, {
   });

Object.assign(I18N.en, { adminTabVocab: "Vocabulary", adminTabContent: "Content",
  adminTabSettings: "Settings", lyrics: "Lyrics", lyricsVocab: "Vocabulary", closeBtn: "Close",
  lyricsNone: "No lyrics added for this song yet.", lyricsAvailable: "Lyrics available",
  lyricsLoading: "Loading the lyrics…",
  lyricsLoadFailed: "The lyrics could not be loaded. Try again in a moment.",
  lyricsAnnotationPending: "Jyutping / translation not ready for this song yet — retry in a moment.",
  lyricsAdminAdd: "Add the lyrics", lyricsAdminEdit: "Edit the lyrics",
  lyricsPickSongFirst: "Pick a song in the list first, then open the lyrics to edit them.",
  lyricsAdminSave: "Save the lyrics", lyricsAdminDelete: "Delete the lyrics",
  lyricsAdminSaved: "Lyrics saved.", lyricsAdminDeleted: "Lyrics deleted.",
  lyricsAdminPlaceholder: "Paste the lyrics here (one line per line, characters)…",
  lyricsAdminAnnotating: "Saving (offline jyutping & translation)…",
  lyricsSaveSending: "Sending the lyrics…",
  lyricsSaveAnnotating: "Offline jyutping & translation…",
  lyricsSaveStoring: "Saving…", lyricsSaveDone: "Done!",
  lyricsAdminNoAnnotation: "Lyrics saved. Some lines are outside the offline dictionary, so their jyutping / translation may be incomplete.",
  lyricsAdminEmptyText: "Paste the lyrics first (one line per line).",
  lyricsAdminBingSearch: "Search Bing (artist + title)",
  adminTabLyrics: "Lyrics",
  adminLyricsTitle: "Playlist lyrics",
  adminLyricsSub: "Add, edit or delete the lyrics of each song in the Cantopop playlist. Learners only see them displayed in the music player, annotated like a lesson.",
  adminLyricsHas: "lyrics added", adminLyricsMissing: "no lyrics yet",
  adminLyricsCount: "{a}/{b} songs with lyrics",
  adminLyricsLoading: "Loading the playlist…",
  adminLyricsNoTracks: "The playlist could not be loaded right now. Try again in a moment.",
  adminLyricsLoadFailed: "The saved-lyrics list could not be loaded, so existing lyrics are not marked below — editing still works: open a song and its saved lyrics load into the editor.",
  adminLyricsSearchPh: "Search a song or artist…",
  adminLyricsNoMatch: "No song matches this search.",
  adminLyricsWith: "With lyrics", adminLyricsWithout: "Without lyrics",
  vqTitle: "Edit vocabulary — fast",
  vqSub: "Search a word, edit it in place: it saves immediately and applies everywhere (vocabulary, games, lessons). No need to open the lesson.",
  vqSearchPh: "Search characters, jyutping or meaning…",
  vqAll: "All", vqModified: "Edited", vqDeleted: "Hidden",
  vqCount: "{n} words", vqShowMore: "Show more",
  vqSaving: "Saving…", vqSaved: "Saved ✓", vqSaveError: "Not saved — try again",
  vqCharsRequired: "Characters cannot be empty.",
  vqModifiedBadge: "edited", vqDeletedBadge: "hidden",
  vqOriginal: "Original: {x}", vqResetWord: "Restore original",
  vqHideWord: "Hide", vqUnhideWord: "Unhide",
  vqEmpty: "No word matches. Try another search or filter.",
  vqInLessons: "In: {x}" });
Object.assign(I18N.fr, { adminTabVocab: "Vocabulaire", adminTabContent: "Contenu",
  adminTabSettings: "Réglages", lyrics: "Paroles", lyricsVocab: "Vocabulaire", closeBtn: "Fermer",
  lyricsNone: "Pas encore de paroles ajoutées pour cette chanson.", lyricsAvailable: "Paroles disponibles",
  lyricsLoading: "Chargement des paroles…",
  lyricsLoadFailed: "Les paroles n'ont pas pu être chargées. Réessaie dans un instant.",
  lyricsAnnotationPending: "Jyutping / traduction pas encore prêts pour cette chanson — réessaie dans un instant.",
  lyricsAdminAdd: "Ajouter les paroles", lyricsAdminEdit: "Modifier les paroles",
  lyricsPickSongFirst: "Choisis d'abord une chanson dans la liste, puis ouvre les paroles pour les modifier.",
  lyricsAdminSave: "Enregistrer les paroles", lyricsAdminDelete: "Supprimer les paroles",
  lyricsAdminSaved: "Paroles enregistrées.", lyricsAdminDeleted: "Paroles supprimées.",
  lyricsAdminPlaceholder: "Colle les paroles ici (une ligne par ligne, en caractères)…",
  lyricsAdminAnnotating: "Enregistrement (jyutping et traduction hors ligne)…",
  lyricsSaveSending: "Envoi des paroles…",
  lyricsSaveAnnotating: "Jyutping et traduction hors ligne…",
  lyricsSaveStoring: "Enregistrement…", lyricsSaveDone: "Terminé !",
  lyricsAdminNoAnnotation: "Paroles enregistrées. Certaines lignes sont hors du dictionnaire hors ligne : leur jyutping / traduction peut être incomplet.",
  lyricsAdminEmptyText: "Colle d'abord les paroles (une ligne par ligne).",
  lyricsAdminBingSearch: "Chercher sur Bing (artiste + titre)",
  adminTabLyrics: "Paroles",
  adminLyricsTitle: "Paroles de la playlist",
  adminLyricsSub: "Ajoute, modifie ou supprime les paroles de chaque chanson de la playlist Cantopop. Les utilisateurs ne voient que l'affichage dans le lecteur, annoté comme une leçon.",
  adminLyricsHas: "paroles ajoutées", adminLyricsMissing: "pas encore de paroles",
  adminLyricsCount: "{a}/{b} chansons avec paroles",
  adminLyricsLoading: "Chargement de la playlist…",
  adminLyricsNoTracks: "La playlist n'a pas pu être chargée pour le moment. Réessaie dans un instant.",
  adminLyricsLoadFailed: "La liste des paroles enregistrées n'a pas pu être chargée, donc les paroles existantes ne sont pas marquées ci-dessous — l'édition fonctionne toujours : ouvre une chanson et ses paroles enregistrées se chargent dans l'éditeur.",
  adminLyricsSearchPh: "Chercher une chanson ou un artiste…",
  adminLyricsNoMatch: "Aucune chanson ne correspond à cette recherche.",
  adminLyricsWith: "Avec paroles", adminLyricsWithout: "Sans paroles",
  vqTitle: "Éditer le vocabulaire — très vite",
  vqSub: "Cherche un mot, modifie-le sur place : sauvegarde immédiate, appliquée partout (vocabulaire, jeux, leçons). Pas besoin d'ouvrir la leçon.",
  vqSearchPh: "Chercher caractères, jyutping ou sens…",
  vqAll: "Tous", vqModified: "Modifiés", vqDeleted: "Masqués",
  vqCount: "{n} mots", vqShowMore: "Afficher plus",
  vqSaving: "Enregistrement…", vqSaved: "Enregistré ✓", vqSaveError: "Non enregistré — réessaie",
  vqCharsRequired: "Les caractères ne peuvent pas être vides.",
  vqModifiedBadge: "modifié", vqDeletedBadge: "masqué",
  vqOriginal: "Original : {x}", vqResetWord: "Restaurer l'original",
  vqHideWord: "Masquer", vqUnhideWord: "Réafficher",
  vqEmpty: "Aucun mot ne correspond. Essaie une autre recherche ou un autre filtre.",
  vqInLessons: "Dans : {x}" });
Object.assign(I18N.zh, { adminTabVocab: "詞彙", adminTabContent: "內容",
  adminTabSettings: "設定", lyrics: "歌詞", lyricsVocab: "詞彙", closeBtn: "閂",
  lyricsNone: "呢首歌仲未加歌詞。", lyricsAvailable: "有歌詞",
  lyricsLoading: "載入歌詞緊…",
  lyricsLoadFailed: "暫時載入唔到歌詞，遲啲再試。",
  lyricsAnnotationPending: "呢首歌嘅粵拼／翻譯仲未準備好，遲啲再試。",
  lyricsAdminAdd: "加入歌詞", lyricsAdminEdit: "修改歌詞",
  lyricsPickSongFirst: "先喺清單揀一首歌，然後打開歌詞嚟修改。",
  lyricsAdminSave: "保存歌詞", lyricsAdminDelete: "刪除歌詞",
  lyricsAdminSaved: "歌詞已經保存。", lyricsAdminDeleted: "歌詞已經刪除。",
  lyricsAdminPlaceholder: "喺度貼上歌詞（一行一句，用漢字）…",
  lyricsAdminAnnotating: "保存緊（離線粵拼同翻譯）…",
  lyricsSaveSending: "傳送歌詞緊…",
  lyricsSaveAnnotating: "離線粵拼同翻譯…",
  lyricsSaveStoring: "保存緊…", lyricsSaveDone: "完成！",
  lyricsAdminNoAnnotation: "歌詞已經保存。有啲行唔喺離線字典入面，粵拼／翻譯可能唔完整。",
  lyricsAdminEmptyText: "請先貼上歌詞（一行一句）。",
  lyricsAdminBingSearch: "用 Bing 搜尋（歌手＋歌名）",
  adminTabLyrics: "歌詞",
  adminLyricsTitle: "播放清單歌詞",
  adminLyricsSub: "加入、修改或者刪除 Cantopop 播放清單每首歌嘅歌詞。用戶只會喺播放器度睇到顯示，好似課文咁標註。",
  adminLyricsHas: "已加歌詞", adminLyricsMissing: "未有歌詞",
  adminLyricsCount: "{a}/{b} 首歌有歌詞",
  adminLyricsLoading: "載入播放清單緊…",
  adminLyricsNoTracks: "暫時載入唔到播放清單，遲啲再試。",
  adminLyricsLoadFailed: "載入唔到已保存歌詞清單，所以下面冇標示邊啲歌已有歌詞——編輯仍然可用：打開一首歌，已保存嘅歌詞會載入編輯器。",
  adminLyricsSearchPh: "搜尋歌曲或者歌手…",
  adminLyricsNoMatch: "冇歌曲符合呢個搜尋。",
  adminLyricsWith: "有歌詞", adminLyricsWithout: "未有歌詞",
  vqTitle: "快速編輯詞彙",
  vqSub: "搜尋一個詞，直接喺度改：即刻儲存，成個 app 都生效（詞彙、遊戲、課文），唔使開課文。",
  vqSearchPh: "搜尋漢字、粵拼或者意思…",
  vqAll: "全部", vqModified: "已改", vqDeleted: "已隱藏",
  vqCount: "{n} 個詞", vqShowMore: "顯示更多",
  vqSaving: "儲存緊…", vqSaved: "已儲存 ✓", vqSaveError: "未儲存到——再試吓",
  vqCharsRequired: "漢字唔可以留空。",
  vqModifiedBadge: "已改", vqDeletedBadge: "已隱藏",
  vqOriginal: "原本：{x}", vqResetWord: "還原原本",
  vqHideWord: "隱藏", vqUnhideWord: "取消隱藏",
  vqEmpty: "冇詞符合。試吓其他搜尋或者篩選。",
  vqInLessons: "出自：{x}" });

/* Audio generation/preload, song preview, backup export/restore. */
Object.assign(I18N.en, {
  adminTabBackup: "Backup",
  audioPreloadTitle: "Generate / preload audios",
  audioScopeLessons: "Lessons", audioScopeVocab: "Vocabulary", audioScopeGames: "Games", audioScopeAll: "Everything",
  audioPreloadStart: "Generate / preload", audioPreloadPause: "Pause", audioPreloadResume: "Resume",
  audioPreloadCancel: "Stop", audioPreloadForce: "Regenerate even if already preloaded on this device",
  audioPreloadEstimate: "{n} audios · about {c} characters to synthesize if none are cached yet",
  audioPreloadProgress: "{done}/{total} audios ready · {failed} failed",
  audioPreloadDone: "Audio preload finished: {done}/{total} ready.",
  audioPreloadStopped: "Audio preload stopped. You can resume it any time; finished audios are kept.",
  audioPreloadDailyLimit: "Daily synthesis cap reached — resume tomorrow; finished audios are kept.",
  audioCacheStatus: "{n} generated audios cached on the server · {used}/{limit} characters synthesized today",
  audioPreloadBackground: "Audios also preload automatically in the background when a lesson, vocabulary results or a game opens.",
  songPreview: "Preview", songPreviewClose: "Close preview",
  songPreviewTitle: "Preview: {title}",
  lyricsPreparing: "Some lines are outside the offline dictionary — their jyutping / translation is incomplete.",
  backupTitle: "Export / restore a backup",
  backupExport: "Export backup (.json)", backupExporting: "Preparing the backup…",
  backupExported: "",
  backupExportFailed: "The backup could not be exported. Try again in a moment.",
  backupRestoreTitle: "Restore from a backup file",
  backupChooseFile: "Choose a backup file (.json)",
  backupFileSummary: "",
  backupFileInvalid: "This file is not a valid My Cantonese Materials backup.",
  backupMode: "Restore mode",
  backupModeMerge: "Merge (add/update from the file, keep everything else)",
  backupModeReplace: "Replace (delete current data of the selected sections first)",
  backupSections: "Sections to restore",
  backupSectionLessons: "Lessons", backupSectionVocab: "Vocabulary",
  backupSectionPlaylist: "Playlist", backupSectionLyrics: "Lyrics",
  backupSectionExtra: "",
  backupRestore: "Restore backup", backupRestoring: "Restoring…",
  backupRestoreConfirm: "Confirm restore",
  backupRestored: "",
  backupRestoreFailed: "The backup could not be restored: {x}",
  backupWarnings: "Notes: {x}",
  backupNoFile: "Choose a backup file first.",
});
Object.assign(I18N.fr, {
  adminTabBackup: "Sauvegarde",
  audioPreloadTitle: "Générer / précharger les audios",
  audioScopeLessons: "Leçons", audioScopeVocab: "Vocabulaire", audioScopeGames: "Jeux", audioScopeAll: "Tout",
  audioPreloadStart: "Générer / précharger", audioPreloadPause: "Pause", audioPreloadResume: "Reprendre",
  audioPreloadCancel: "Arrêter", audioPreloadForce: "Régénérer même si déjà préchargé sur cet appareil",
  audioPreloadEstimate: "{n} audios · environ {c} caractères à synthétiser si rien n'est encore en cache",
  audioPreloadProgress: "{done}/{total} audios prêts · {failed} en échec",
  audioPreloadDone: "Préchargement audio terminé : {done}/{total} prêts.",
  audioPreloadStopped: "Préchargement audio arrêté. Tu peux le reprendre à tout moment ; les audios terminés sont conservés.",
  audioPreloadDailyLimit: "Plafond quotidien de synthèse atteint — reprends demain ; les audios terminés sont conservés.",
  audioCacheStatus: "{n} audios générés en cache sur le serveur · {used}/{limit} caractères synthétisés aujourd'hui",
  audioPreloadBackground: "Les audios se préchargent aussi automatiquement en arrière-plan à l'ouverture d'une leçon, des résultats de vocabulaire ou d'un jeu.",
  songPreview: "Aperçu", songPreviewClose: "Fermer l'aperçu",
  songPreviewTitle: "Aperçu : {title}",
  lyricsPreparing: "Certaines lignes sont hors du dictionnaire hors ligne — leur jyutping / traduction est incomplet.",
  backupTitle: "Exporter / restaurer une sauvegarde",
  backupExport: "Exporter la sauvegarde (.json)", backupExporting: "Préparation de la sauvegarde…",
  backupExported: "",
  backupExportFailed: "La sauvegarde n'a pas pu être exportée. Réessaie dans un instant.",
  backupRestoreTitle: "Restaurer depuis un fichier de sauvegarde",
  backupChooseFile: "Choisir un fichier de sauvegarde (.json)",
  backupFileSummary: "",
  backupFileInvalid: "Ce fichier n'est pas une sauvegarde valide de My Cantonese Materials.",
  backupMode: "Mode de restauration",
  backupModeMerge: "Fusionner (ajouter/mettre à jour depuis le fichier, garder le reste)",
  backupModeReplace: "Remplacer (supprimer d'abord les données actuelles des sections choisies)",
  backupSections: "Sections à restaurer",
  backupSectionLessons: "Leçons", backupSectionVocab: "Vocabulaire",
  backupSectionPlaylist: "Playlist", backupSectionLyrics: "Paroles",
  backupSectionExtra: "",
  backupRestore: "Restaurer la sauvegarde", backupRestoring: "Restauration…",
  backupRestoreConfirm: "Confirmer la restauration",
  backupRestored: "",
  backupRestoreFailed: "La sauvegarde n'a pas pu être restaurée : {x}",
  backupWarnings: "Remarques : {x}",
  backupNoFile: "Choisis d'abord un fichier de sauvegarde.",
});
Object.assign(I18N.zh, {
  adminTabBackup: "備份",
  audioPreloadTitle: "生成／預載音頻",
  audioScopeLessons: "課文", audioScopeVocab: "詞彙", audioScopeGames: "遊戲", audioScopeAll: "全部",
  audioPreloadStart: "生成／預載", audioPreloadPause: "暫停", audioPreloadResume: "繼續",
  audioPreloadCancel: "停止", audioPreloadForce: "即使已預載都重新生成",
  audioPreloadEstimate: "{n} 個音頻 · 如果未有快取，約 {c} 個字需要合成",
  audioPreloadProgress: "{done}/{total} 個音頻完成 · {failed} 個失敗",
  audioPreloadDone: "音頻預載完成：{done}/{total} 個完成。",
  audioPreloadStopped: "音頻預載已停止。可以隨時繼續；完成嘅音頻會保留。",
  audioPreloadDailyLimit: "已達到每日合成上限——聽日再繼續；完成嘅音頻會保留。",
  audioCacheStatus: "伺服器快取咗 {n} 個合成音頻 · 今日已合成 {used}/{limit} 個字",
  audioPreloadBackground: "開啟課文、詞彙結果或者遊戲嗰陣，音頻亦會喺背景自動預載。",
  songPreview: "預覽", songPreviewClose: "閂預覽",
  songPreviewTitle: "預覽：{title}",
  lyricsPreparing: "有啲行唔喺離線字典入面——粵拼／翻譯唔完整。",
  backupTitle: "匯出／還原備份",
  backupExport: "匯出備份（.json）", backupExporting: "準備備份緊…",
  backupExported: "",
  backupExportFailed: "備份匯出唔到，遲啲再試。",
  backupRestoreTitle: "用備份檔案還原",
  backupChooseFile: "揀備份檔案（.json）",
  backupFileSummary: "",
  backupFileInvalid: "呢個檔案唔係有效嘅 My Cantonese Materials 備份。",
  backupMode: "還原模式",
  backupModeMerge: "合併（加入／更新檔案內容，保留其他）",
  backupModeReplace: "取代（先刪除所揀部分嘅現有資料）",
  backupSections: "要還原嘅部分",
  backupSectionLessons: "課文", backupSectionVocab: "詞彙",
  backupSectionPlaylist: "播放清單", backupSectionLyrics: "歌詞",
  backupSectionExtra: "",
  backupRestore: "還原備份", backupRestoring: "還原緊…",
  backupRestoreConfirm: "確認還原",
  backupRestored: "",
  backupRestoreFailed: "備份還原唔到：{x}",
  backupWarnings: "備註：{x}",
  backupNoFile: "請先揀備份檔案。",
});

/* Reward badges (learner space). */
Object.assign(I18N.en, {
  badgesTitle: "Reward badges", badgesCount: "{a}/{b} badges earned",
  badgeCatProgress: "Progress", badgeCatGames: "Games", badgeCatMusic: "Music",
  badgeReqLessons: "Complete {n} lesson(s)", badgeReqXp: "Earn {n} XP",
  badgeReqHeard: "Listen to {n} lesson lines", badgeReqGames: "Play {n} game(s)",
  badgeReqGameKinds: "Try {n} different games", badgeReqPerfect: "Get a perfect score in a game",
  badgeReqMusic: "Listen to {n} Cantopop track(s)", badgeReqLyrics: "Open the lyrics {n} time(s)",
  badgeFirstStep: "First step", badgeOnTrack: "On track", badgeHalfway: "Halfway there",
  badgeScholar: "Cantonese scholar", badgeBookworm: "Bookworm", badgeStarCollector: "Star collector",
  badgeSuperStar: "Super star", badgeGoodEar: "Good ear", badgeSharpEar: "Sharp ear",
  badgePlayer: "Player", badgeGameFan: "Game fan", badgeGameMaster: "Game master",
  badgeExplorer: "Explorer", badgePerfect: "Perfect!", badgeMelomane: "Music lover",
  badgeCantopopFan: "Cantopop fan", badgeCantopopStar: "Cantopop star", badgeLyricist: "Lyricist",
  badgeCatCefr: "CEFR levels", badgeCefrLevel: "Level {x}",
  badgeReqCefr: "Master {n} {x} words (repeated correct answers in games)",
  badgesNext: "Next badge", badgesAll: "All", badgesEarned: "Earned",
  badgesInProgress: "In progress", badgesLocked: "Locked",
  badgeEarnedLabel: "Earned!", badgeToGo: "{n} to go",
  badgesNoneEarned: "No badge earned yet — your closest one is highlighted above.",
  badgesNoneFilter: "Nothing here yet.",
  badgeTapHint: "Tap a badge to see its goal." });
Object.assign(I18N.fr, {
  badgesTitle: "Badges de récompense", badgesCount: "{a}/{b} badges obtenus",
  badgeCatProgress: "Progression", badgeCatGames: "Jeux", badgeCatMusic: "Musique",
  badgeReqLessons: "Terminer {n} leçon(s)", badgeReqXp: "Gagner {n} XP",
  badgeReqHeard: "Écouter {n} lignes de leçon", badgeReqGames: "Jouer {n} partie(s)",
  badgeReqGameKinds: "Essayer {n} jeux différents", badgeReqPerfect: "Score parfait dans un jeu",
  badgeReqMusic: "Écouter {n} chanson(s) Cantopop", badgeReqLyrics: "Ouvrir les paroles {n} fois",
  badgeFirstStep: "Premier pas", badgeOnTrack: "Sur la voie", badgeHalfway: "À mi-chemin",
  badgeScholar: "Érudit·e du cantonais", badgeBookworm: "Rat de bibliothèque", badgeStarCollector: "Collection d'étoiles",
  badgeSuperStar: "Super star", badgeGoodEar: "Bonne oreille", badgeSharpEar: "Oreille affûtée",
  badgePlayer: "Joueur·se", badgeGameFan: "Fan de jeux", badgeGameMaster: "Maître du jeu",
  badgeExplorer: "Explorateur·rice", badgePerfect: "Sans faute !", badgeMelomane: "Mélomane",
  badgeCantopopFan: "Fan de Cantopop", badgeCantopopStar: "Star Cantopop", badgeLyricist: "Parolier·ère",
  badgeCatCefr: "Niveaux CECR", badgeCefrLevel: "Niveau {x}",
  badgeReqCefr: "Maîtriser {n} mots {x} (bonnes réponses répétées dans les jeux)",
  badgesNext: "Prochain badge", badgesAll: "Tous", badgesEarned: "Obtenus",
  badgesInProgress: "En cours", badgesLocked: "Verrouillés",
  badgeEarnedLabel: "Obtenu !", badgeToGo: "Plus que {n}",
  badgesNoneEarned: "Aucun badge pour l'instant — le plus proche est mis en avant ci-dessus.",
  badgesNoneFilter: "Rien ici pour l'instant.",
  badgeTapHint: "Touche un badge pour voir son objectif." });
Object.assign(I18N.zh, {
  badgesTitle: "獎勵徽章", badgesCount: "已獲得 {a}/{b} 個徽章",
  badgeCatProgress: "進度", badgeCatGames: "遊戲", badgeCatMusic: "音樂",
  badgeReqLessons: "完成 {n} 課", badgeReqXp: "獲得 {n} XP",
  badgeReqHeard: "聽 {n} 句課文", badgeReqGames: "玩 {n} 局遊戲",
  badgeReqGameKinds: "試 {n} 種遊戲", badgeReqPerfect: "喺遊戲攞滿分",
  badgeReqMusic: "聽 {n} 首廣東歌", badgeReqLyrics: "開歌詞 {n} 次",
  badgeFirstStep: "第一步", badgeOnTrack: "上軌道", badgeHalfway: "一半路程",
  badgeScholar: "廣東話學者", badgeBookworm: "書蟲", badgeStarCollector: "星星收藏家",
  badgeSuperStar: "超級巨星", badgeGoodEar: "好耳仔", badgeSharpEar: "耳仔靈",
  badgePlayer: "玩家", badgeGameFan: "遊戲迷", badgeGameMaster: "遊戲大師",
  badgeExplorer: "探索者", badgePerfect: "滿分！", badgeMelomane: "音樂愛好者",
  badgeCantopopFan: "廣東歌迷", badgeCantopopStar: "廣東歌之星", badgeLyricist: "填詞人",
  badgeCatCefr: "CEFR 等級", badgeCefrLevel: "{x} 級",
  badgeReqCefr: "掌握 {n} 個 {x} 詞彙（喺遊戲入面重複答啱）",
  badgesNext: "下一個徽章", badgesAll: "全部", badgesEarned: "已獲得",
  badgesInProgress: "進行中", badgesLocked: "未解鎖",
  badgeEarnedLabel: "已獲得！", badgeToGo: "仲差 {n}",
  badgesNoneEarned: "暫時未有徽章——最接近嗰個喺上面highlight咗。",
  badgesNoneFilter: "呢度暫時乜都冇。",
  badgeTapHint: "撳一個徽章睇佢嘅目標。" });
/* Asynchronous duels (restored): challenge another account, same
   10 questions from a shared seed, explicitly not live. */
Object.assign(I18N.en, {
  duelsTitle: "Duels", duelsSub: "Same 10 questions, each in your own time. Higher score wins; ties go to the faster time.",
  duelsSignIn: "Sign in or create your account to challenge other learners and answer their challenges.",
  duelsSignInBtn: "Sign in / Register",
  duelsMustChange: "Change the default admin password in your Profile first, then duels open.",
  duelsChooseOpponent: "Choose your opponent", duelsChallenge: "Challenge",
  duelsNoOpponent: "No other learner account yet. As soon as someone else registers, you will be able to challenge them here.",
  duelsLoading: "Loading duels…", duelsLoadFailed: "Duels could not be loaded. ",
  duelsRefresh: "Refresh duels",
  duelsYourTurn: "Your turn", duelsWaiting: "Waiting for your opponent",
  duelsFinished: "Finished", duelsClosed: "Declined / cancelled",
  duelsNone: "No duel yet — challenge someone above!",
  duelsPlay: "Play", duelsDecline: "Decline", duelsCancel: "Cancel duel",
  duelsConfirmDecline: "Confirm decline?", duelsConfirmCancel: "Confirm cancel?",
  duelsDeclined: "Declined", duelsCancelled: "Cancelled",
  duelsChallengedYou: "{x} challenged you", duelsYouChallenged: "You challenged {x}",
  duelsYou: "You", duelsWaitingScore: "not played yet",
  duelsWin: "Victory", duelsLoss: "Defeat", duelsDraw: "Draw",
  duelsStatsPlayed: "played", duelsStatsWins: "wins", duelsStatsLosses: "losses",
  duelsStatsDraws: "draws", duelsStatsPending: "in progress",
  duelsCreated: "Challenge sent to {x} — play your turn now!",
  duelsAlready: "A duel with {x} is already in progress.",
  duelsVs: "Duel against {x}", duelsQuestionOf: "Question {a}/{b}",
  duelsSubmitFailed: "Your score could not be sent. Check your connection and try again.",
  duelsRetrySubmit: "Send my score again",
  duelsResultWaiting: "Score sent! {x} has not played yet — the result will appear here.",
  duelsResultWin: "You win this duel!", duelsResultLoss: "{x} wins this duel.",
  duelsResultDraw: "Perfect draw!",
  badgeCatDuels: "Duels", badgeReqDuels: "Finish {n} duel(s)",
  badgeReqDuelWins: "Win {n} duel(s)",
  badgeDuelist: "Duelist", badgeDuelRegular: "Duel regular",
  badgeDuelChampion: "Duel champion" });
Object.assign(I18N.fr, {
  duelsTitle: "Duels", duelsSub: "Mêmes 10 questions, chacun à son rythme. Meilleur score gagne ; égalité au temps le plus rapide.",
  duelsSignIn: "Connecte-toi ou crée ton compte pour défier d'autres apprenants et répondre à leurs défis.",
  duelsSignInBtn: "Connexion / Inscription",
  duelsMustChange: "Change d'abord le mot de passe admin par défaut dans ton Profil, ensuite les duels s'ouvrent.",
  duelsChooseOpponent: "Choisis ton adversaire", duelsChallenge: "Défier",
  duelsNoOpponent: "Pas encore d'autre compte apprenant. Dès qu'une autre personne s'inscrit, tu pourras la défier ici.",
  duelsLoading: "Chargement des duels…", duelsLoadFailed: "Les duels n'ont pas pu être chargés. ",
  duelsRefresh: "Actualiser les duels",
  duelsYourTurn: "À toi de jouer", duelsWaiting: "En attente de ton adversaire",
  duelsFinished: "Terminés", duelsClosed: "Refusés / annulés",
  duelsNone: "Pas encore de duel — défie quelqu'un ci-dessus !",
  duelsPlay: "Jouer", duelsDecline: "Refuser", duelsCancel: "Annuler le duel",
  duelsConfirmDecline: "Confirmer le refus ?", duelsConfirmCancel: "Confirmer l'annulation ?",
  duelsDeclined: "Refusé", duelsCancelled: "Annulé",
  duelsChallengedYou: "{x} t'a défié·e", duelsYouChallenged: "Tu as défié {x}",
  duelsYou: "Toi", duelsWaitingScore: "pas encore joué",
  duelsWin: "Victoire", duelsLoss: "Défaite", duelsDraw: "Égalité",
  duelsStatsPlayed: "joués", duelsStatsWins: "victoires", duelsStatsLosses: "défaites",
  duelsStatsDraws: "égalités", duelsStatsPending: "en cours",
  duelsCreated: "Défi envoyé à {x} — joue ton tour maintenant !",
  duelsAlready: "Un duel avec {x} est déjà en cours.",
  duelsVs: "Duel contre {x}", duelsQuestionOf: "Question {a}/{b}",
  duelsSubmitFailed: "Ton score n'a pas pu être envoyé. Vérifie ta connexion et réessaie.",
  duelsRetrySubmit: "Renvoyer mon score",
  duelsResultWaiting: "Score envoyé ! {x} n'a pas encore joué — le résultat apparaîtra ici.",
  duelsResultWin: "Tu gagnes ce duel !", duelsResultLoss: "{x} gagne ce duel.",
  duelsResultDraw: "Égalité parfaite !",
  badgeCatDuels: "Duels", badgeReqDuels: "Terminer {n} duel(s)",
  badgeReqDuelWins: "Gagner {n} duel(s)",
  badgeDuelist: "Duelliste", badgeDuelRegular: "Habitué·e des duels",
  badgeDuelChampion: "Champion·ne des duels" });
Object.assign(I18N.zh, {
  duelsTitle: "對決", duelsSub: "同一組 10 條問題，各自按自己節奏玩。分數高嘅贏；同分快嗰個贏。",
  duelsSignIn: "登入或者建立帳戶，先可以挑戰其他學員同回應佢哋嘅挑戰。",
  duelsSignInBtn: "登入 / 註冊",
  duelsMustChange: "先喺個人檔案改咗管理員預設密碼，對決先會開啟。",
  duelsChooseOpponent: "揀你嘅對手", duelsChallenge: "挑戰",
  duelsNoOpponent: "暫時未有其他學員帳戶。有人註冊之後，你就可以喺呢度挑戰佢。",
  duelsLoading: "載入對決緊…", duelsLoadFailed: "對決載入唔到。",
  duelsRefresh: "重新整理對決",
  duelsYourTurn: "到你玩", duelsWaiting: "等緊對手",
  duelsFinished: "已完成", duelsClosed: "已拒絕 / 已取消",
  duelsNone: "暫時未有對決——喺上面挑戰人啦！",
  duelsPlay: "開始玩", duelsDecline: "拒絕", duelsCancel: "取消對決",
  duelsConfirmDecline: "確認拒絕？", duelsConfirmCancel: "確認取消？",
  duelsDeclined: "已拒絕", duelsCancelled: "已取消",
  duelsChallengedYou: "{x} 挑戰你", duelsYouChallenged: "你挑戰咗 {x}",
  duelsYou: "你", duelsWaitingScore: "未玩",
  duelsWin: "勝利", duelsLoss: "落敗", duelsDraw: "打和",
  duelsStatsPlayed: "已玩", duelsStatsWins: "勝", duelsStatsLosses: "負",
  duelsStatsDraws: "和", duelsStatsPending: "進行中",
  duelsCreated: "已向 {x} 發出挑戰——而家到你玩！",
  duelsAlready: "你同 {x} 已經有一場對決進行緊。",
  duelsVs: "同 {x} 對決", duelsQuestionOf: "第 {a}/{b} 題",
  duelsSubmitFailed: "分數傳送唔到。檢查網絡再試。",
  duelsRetrySubmit: "再傳送分數",
  duelsResultWaiting: "分數已傳送！{x} 未玩——結果會喺呢度顯示。",
  duelsResultWin: "你贏咗呢場對決！", duelsResultLoss: "{x} 贏咗呢場對決。",
  duelsResultDraw: "完全打和！",
  badgeCatDuels: "對決", badgeReqDuels: "完成 {n} 場對決",
  badgeReqDuelWins: "贏 {n} 場對決",
  badgeDuelist: "對決新手", badgeDuelRegular: "對決常客",
  badgeDuelChampion: "對決冠軍" });
/* Random opponent + friends (Lam, 2027-01-01): admin accounts are
   hidden from opponents; default opponent is drawn at random;
   friends can be chosen when the list is not empty and added by
   username or email (neutral response, emails never shown).
   Plus the owner-generated one-time super-admin recovery code. */
Object.assign(I18N.en, {
  duelsYourOpponentIs: "Your opponent is...",
  duelsAnotherOpponent: "Another opponent",
  duelsRandomOpponent: "Random opponent",
  duelsChooseFriend: "Choose a friend",
  duelsAdminHidden: "Admin accounts don't duel. Use a learner account.",
  friendsTitle: "Friends",
  friendsAdd: "Add a friend",
  friendsAddLabel: "Username or email address",
  friendsAddHint: "They receive a request to accept or decline. Email addresses are never shown to other learners.",
  friendsRequestSentNeutral: "If that account exists, your friend request has been sent (or is already pending).",
  friendsIncoming: "Friend requests received",
  friendsOutgoing: "Requests sent",
  friendsAccept: "Accept", friendsDecline: "Decline",
  friendsRemove: "Remove", friendsRemoveConfirm: "Confirm removal?",
  friendsCancelRequest: "Cancel request",
  friendsNone: "No friends yet — add one by username or email above.",
  friendsRequestPending: "Request sent",
  friendsAccepted: "You are now friends!",
  friendsDeclined: "Request declined.",
  friendsRemoved: "Removed.",
  ownerRecoveryTitle: "One-time super-admin recovery code",
  ownerRecoverySub: "Sign in as admin, password “admin” + this code. Once only, 60 minutes.",
  ownerRecoveryBtn: "Generate a one-time recovery code",
  ownerRecoveryExpires: "Valid until {x}. Copy it now — it will not be shown again.",
  ownerRecoveryCopy: "Copy the code",
  ownerRecoveryCopied: "Code copied." });
Object.assign(I18N.fr, {
  duelsYourOpponentIs: "Ton adversaire est...",
  duelsAnotherOpponent: "Autre adversaire",
  duelsRandomOpponent: "Adversaire aléatoire",
  duelsChooseFriend: "Choisir un ami",
  duelsAdminHidden: "Les comptes admin ne jouent pas en duel. Utilise un compte apprenant.",
  friendsTitle: "Amis",
  friendsAdd: "Ajouter un ami",
  friendsAddLabel: "Nom d'utilisateur ou adresse e-mail",
  friendsAddHint: "La personne reçoit une demande à accepter ou refuser. Les adresses e-mail ne sont jamais montrées aux autres apprenants.",
  friendsRequestSentNeutral: "Si ce compte existe, ta demande d'ami a été envoyée (ou est déjà en attente).",
  friendsIncoming: "Demandes d'amis reçues",
  friendsOutgoing: "Demandes envoyées",
  friendsAccept: "Accepter", friendsDecline: "Refuser",
  friendsRemove: "Retirer", friendsRemoveConfirm: "Confirmer le retrait ?",
  friendsCancelRequest: "Annuler la demande",
  friendsNone: "Pas encore d'amis — ajoute-en un par nom d'utilisateur ou e-mail ci-dessus.",
  friendsRequestPending: "Demande envoyée",
  friendsAccepted: "Vous êtes maintenant amis !",
  friendsDeclined: "Demande refusée.",
  friendsRemoved: "Retiré.",
  ownerRecoveryTitle: "Code de récupération super-admin à usage unique",
  ownerRecoverySub: "Connexion admin, mot de passe « admin » + ce code. Usage unique, 60 minutes.",
  ownerRecoveryBtn: "Générer un code de récupération à usage unique",
  ownerRecoveryExpires: "Valable jusqu'à {x}. Copie-le maintenant — il ne sera plus affiché.",
  ownerRecoveryCopy: "Copier le code",
  ownerRecoveryCopied: "Code copié." });
Object.assign(I18N.zh, {
  duelsYourOpponentIs: "你嘅對手係...",
  duelsAnotherOpponent: "換一個對手",
  duelsRandomOpponent: "隨機對手",
  duelsChooseFriend: "揀一位朋友",
  duelsAdminHidden: "管理員帳戶唔參與對決。請用學員帳戶。",
  friendsTitle: "朋友",
  friendsAdd: "加朋友",
  friendsAddLabel: "用戶名或者電郵地址",
  friendsAddHint: "對方會收到邀請，可以接受或者拒絕。電郵地址永遠唔會俾其他學員睇到。",
  friendsRequestSentNeutral: "如果嗰個帳戶存在，你嘅朋友邀請已經寄出（或者已經等緊回覆）。",
  friendsIncoming: "收到嘅朋友邀請",
  friendsOutgoing: "已寄出嘅邀請",
  friendsAccept: "接受", friendsDecline: "拒絕",
  friendsRemove: "移除", friendsRemoveConfirm: "確認移除？",
  friendsCancelRequest: "取消邀請",
  friendsNone: "暫時未有朋友——喺上面用用戶名或者電郵加一位啦。",
  friendsRequestPending: "邀請已寄出",
  friendsAccepted: "你哋而家係朋友啦！",
  friendsDeclined: "已拒絕邀請。",
  friendsRemoved: "已移除。",
  ownerRecoveryTitle: "超級管理員一次性恢復代碼",
  ownerRecoverySub: "用 admin 登入，密碼填「admin」加呢個代碼。只用一次，60 分鐘有效。",
  ownerRecoveryBtn: "產生一次性恢復代碼",
  ownerRecoveryExpires: "有效至 {x}。而家複製——之後唔會再顯示。",
  ownerRecoveryCopy: "複製代碼",
  ownerRecoveryCopied: "代碼已複製。" });
/* The course is extensible (more books are coming): no frozen mention of
   a fixed number of books or lessons anywhere in the interface. */
Object.assign(I18N.en, {
  heroLede: "Listen line by line, tap a line to hear it, practise the words.",
  booksTitle: 'Books & lessons <span class="zh">課本</span>',
  booksSub: "Open a lesson to read and listen.",
  vocabSub: "Search by characters, jyutping or meaning.",
  footer1: "My Cantonese Materials, by Lam.",
  footer2: "More books and lessons can be added by the administrator and will appear here automatically.",
  gamesSub: "Short games from the lessons' vocabulary.",
  vocabGamesSub: "Words from the lessons: meanings, jyutping and listening. A teacher's note explains every mistake.",
  savedNote: "",
  myspace: "", admin: "Admin",
  myspaceTitle: "", yourStats: "Your progress", levelLabel: "Level",
  genericError: "Something went wrong. Please try again.",
  adminTitle: "Admin",
  addBook: "Add a book", bookTitle: "Book title", bookMeta: "Short description",
  save: "Save", cancel: "Cancel", edit: "Edit", deleteBtn: "Delete", restore: "Restore",
  hiddenLabel: "hidden", addVolume: "Add a volume", volumeLabel: "Volume label (optional)",
  addLesson: "Add a lesson", editLesson: "Edit lesson", lessonTitleZh: "Lesson title (characters)",
  lessonTitleEn: "Lesson title (English)", lessonNumber: "Lesson number",
  dialogueLines: "Dialogue lines — one per line: Speaker | characters | jyutping. Start a section with # Dialogue 1",
  vocabLines: "Vocabulary — one per line: CATEGORY | characters | jyutping | meaning",
  notesLines: "Grammar notes — one per line",
  edDialogueSection: "Dialogue section", edVocabCategory: "Vocabulary category",
  edGrammarNotes: "Grammar notes", edAddSection: "Add a dialogue section",
  edAddCategory: "Add a vocabulary category", edAddNotes: "Add grammar notes",
  edAddLine: "Add a line", edAddWord: "Add a word", edAddNote: "Add a note",
  edSpeaker: "Speaker", edCharacters: "Characters", edJyutping: "Jyutping",
  edTranslation: "Translation (optional)", edMeaning: "Meaning",
  edCategory: "Category", edSectionTitle: "Section title",
  edRemove: "Remove", edDeleteBlock: "Delete this block",
  edAudioKept: "Original recording kept for this section",
  edEmptyLesson: "Add at least one dialogue line or vocabulary word.",
  edCefr: "CEFR level", edCefrAuto: "Auto",
  smartTitle: "Smart fill from pasted text",
  smartSub: "Paste a dialogue or vocabulary list, any format.",
  smartDialogue: "Paste a dialogue",
  smartDialoguePh: "Charlotte: 你好嗎？\nJohn: 我好好，多謝！\n… (jyutping and translation are completed for you)",
  smartVocab: "Paste a vocabulary list",
  smartVocabPh: "朋友 pang⁴ jau⁵ friend\n學校 school\n… (jyutping, category and level are completed for you)",
  smartFillDialogue: "Fill in the dialogue",
  smartFillVocab: "Fill in the vocabulary",
  smartWorking: "Analysing…",
  smartDoneDialogue: "{n} lines filled in — check them below, then save.",
  smartDoneVocab: "{n} words filled in — check them below, then save.",
  smartEmpty: "Paste some text first.",
  smartFailed: "Smart analysis unavailable — a simple local parsing was used instead. Check the fields carefully.",
  smartNothing: "Nothing recognisable in that text. Try one line per replica / word.",
  edAudioUpload: "Original audio for this section (link only)",
  edAudioUrl: "Audio link (Google Drive shared link or URL)",
  edAudioUrlPh: "https://drive.google.com/file/d/…/view",
  edAudioRemove: "Remove audio",
  edAudioBadUrl: "That audio link does not look like a valid URL (https://…).",
  fontSmaller: "Smaller text", fontLarger: "Larger text", fontSizeNow: "Text size {x}%",
  themeLight: "Theme: Rose · Light", themeDark: "Theme: Rose · Dark", themeMasculine: "Theme: Steel Blue · Dark", themeMasculineLight: "Theme: Steel Blue · Light",
  resetOriginal: "Reset to original", confirmDelete: "Confirm delete?",
  savedOk: "Saved.", deletedOk: "Deleted.", restoredOk: "Restored.",
  voicesInLesson: "Voices in this lesson", narrator: "Narrator",
  testVoice: "Hear this voice", voicePitch: "pitch {x}",
  voiceNote: "Feminine/masculine voice per character (♀/♂).",
  originalMismatch: "The original recording for this section does not match this text, so it is not played here. Use “Play dialogue” for the generated voices.",
  tapLineOriginal: "Tap a line to hear it in the original recording at that exact moment; the ▶ button reads it with the generated voice. The current line lights up as the recording plays.",
  translatingCache: "Preparing translations… {a}/{b}",
  translationsReady: "Translations ready — they now display instantly.",
});
Object.assign(I18N.fr, {
  heroLede: "Écoute réplique par réplique, touche une réplique pour l'entendre, pratique les mots.",
  booksTitle: 'Livres et leçons <span class="zh">課本</span>',
  booksSub: "Ouvre une leçon pour lire et écouter.",
  vocabSub: "Cherche par caractères, jyutping ou sens.",
  footer1: "My Cantonese Materials, par Lam.",
  footer2: "D'autres livres et leçons peuvent être ajoutés par l'administratrice et apparaîtront ici automatiquement.",
  gamesSub: "Jeux courts à partir du vocabulaire des leçons.",
  vocabGamesSub: "Les mots des leçons : sens, jyutping et écoute. Une note du professeur explique chaque erreur.",
  savedNote: "",
  myspace: "", admin: "Admin",
  myspaceTitle: "", yourStats: "Ta progression", levelLabel: "Niveau",
  genericError: "Quelque chose s'est mal passé. Réessaie.",
  adminTitle: "Admin",
  addBook: "Ajouter un livre", bookTitle: "Titre du livre", bookMeta: "Courte description",
  save: "Enregistrer", cancel: "Annuler", edit: "Modifier", deleteBtn: "Supprimer", restore: "Restaurer",
  hiddenLabel: "masqué", addVolume: "Ajouter un volume", volumeLabel: "Libellé du volume (facultatif)",
  addLesson: "Ajouter une leçon", editLesson: "Modifier la leçon", lessonTitleZh: "Titre de la leçon (caractères)",
  lessonTitleEn: "Titre de la leçon (anglais)", lessonNumber: "Numéro de leçon",
  dialogueLines: "Répliques — une par ligne : Personnage | caractères | jyutping. Commence une section par # Dialogue 1",
  vocabLines: "Vocabulaire — un par ligne : CATÉGORIE | caractères | jyutping | sens",
  notesLines: "Notes de grammaire — une par ligne",
  edDialogueSection: "Section de dialogue", edVocabCategory: "Catégorie de vocabulaire",
  edGrammarNotes: "Notes de grammaire", edAddSection: "Ajouter une section de dialogue",
  edAddCategory: "Ajouter une catégorie de vocabulaire", edAddNotes: "Ajouter des notes de grammaire",
  edAddLine: "Ajouter une réplique", edAddWord: "Ajouter un mot", edAddNote: "Ajouter une note",
  edSpeaker: "Personnage", edCharacters: "Caractères", edJyutping: "Jyutping",
  edTranslation: "Traduction (optionnel)", edMeaning: "Sens",
  edCategory: "Catégorie", edSectionTitle: "Titre de la section",
  edRemove: "Retirer", edDeleteBlock: "Supprimer ce bloc",
  edAudioKept: "Enregistrement d'origine conservé pour cette section",
  edEmptyLesson: "Ajoute au moins une réplique ou un mot de vocabulaire.",
  edCefr: "Niveau CECR", edCefrAuto: "Auto",
  smartTitle: "Remplissage intelligent depuis un texte collé",
  smartSub: "Colle un dialogue ou une liste de vocabulaire, tout format.",
  smartDialogue: "Coller un dialogue",
  smartDialoguePh: "Charlotte : 你好嗎？\nJohn : 我好好，多謝！\n… (le jyutping et la traduction sont complétés pour toi)",
  smartVocab: "Coller une liste de vocabulaire",
  smartVocabPh: "朋友 pang⁴ jau⁵ ami\n學校 école\n… (jyutping, catégorie et niveau sont complétés pour toi)",
  smartFillDialogue: "Remplir le dialogue",
  smartFillVocab: "Remplir le vocabulaire",
  smartWorking: "Analyse en cours…",
  smartDoneDialogue: "{n} répliques remplies — vérifie-les ci-dessous, puis enregistre.",
  smartDoneVocab: "{n} mots remplis — vérifie-les ci-dessous, puis enregistre.",
  smartEmpty: "Colle d'abord un texte.",
  smartFailed: "Analyse intelligente indisponible — une analyse locale simple a été utilisée. Vérifie bien les cases.",
  smartNothing: "Rien de reconnaissable dans ce texte. Essaie une ligne par réplique / mot.",
  edAudioUpload: "Audio original de cette section (lien seulement)",
  edAudioUrl: "Lien audio (lien partagé Google Drive ou URL)",
  edAudioUrlPh: "https://drive.google.com/file/d/…/view",
  edAudioRemove: "Retirer l'audio",
  edAudioBadUrl: "Ce lien audio ne ressemble pas à une URL valide (https://…).",
  fontSmaller: "Texte plus petit", fontLarger: "Texte plus grand", fontSizeNow: "Taille du texte {x} %",
  themeLight: "Thème : Rose · Clair", themeDark: "Thème : Rose · Sombre", themeMasculine: "Thème : Bleu acier · Sombre", themeMasculineLight: "Thème : Bleu acier · Clair",
  resetOriginal: "Revenir à l'original", confirmDelete: "Confirmer la suppression ?",
  savedOk: "Enregistré.", deletedOk: "Supprimé.", restoredOk: "Restauré.",
  voicesInLesson: "Voix de cette leçon", narrator: "Narrateur",
  testVoice: "Écouter cette voix", voicePitch: "hauteur {x}",
  voiceNote: "Voix féminine/masculine par personnage (♀/♂).",
  originalMismatch: "L'enregistrement d'origine de cette section ne correspond pas à ce texte, il n'est donc pas joué ici. Utilise « Lire le dialogue » pour les voix générées.",
  tapLineOriginal: "Touche une réplique pour l'entendre dans l'enregistrement d'origine à cet instant précis ; le bouton ▶ la lit avec la voix générée. La réplique en cours s'illumine pendant la lecture.",
  translatingCache: "Préparation des traductions… {a}/{b}",
  translationsReady: "Traductions prêtes — elles s'affichent maintenant instantanément.",
});
Object.assign(I18N.zh, {
  heroLede: "逐句聽，撳一句就聽到，練習生字。",
  booksTitle: '課本同課文 <span class="zh">課本</span>',
  booksSub: "打開一課嚟讀同聽。",
  vocabSub: "用漢字、粵拼或者意思搜尋。",
  footer1: "My Cantonese Materials，Lam 製作。",
  footer2: "管理員可以加新書同新課，加咗之後會自動出現喺呢度。",
  gamesSub: "用課文詞彙玩嘅短遊戲。",
  vocabGamesSub: "課文入面嘅詞語：意思、粵拼同聆聽。答錯嗰陣，老師筆記會解釋點解。",
  savedNote: "",
  myspace: "", admin: "管理",
  myspaceTitle: "", yourStats: "你嘅進度", levelLabel: "等級",
  genericError: "出咗問題，請再試。",
  adminTitle: "管理",
  addBook: "加一本書", bookTitle: "書名", bookMeta: "簡單介紹",
  save: "保存", cancel: "取消", edit: "修改", deleteBtn: "刪除", restore: "還原",
  hiddenLabel: "已隱藏", addVolume: "加一冊", volumeLabel: "冊嘅標籤（可選）",
  addLesson: "加一課", editLesson: "修改呢課", lessonTitleZh: "課文標題（漢字）",
  lessonTitleEn: "課文標題（英文）", lessonNumber: "課號",
  dialogueLines: "對話——一行一句：角色 | 漢字 | 粵拼。用 # Dialogue 1 開始新一段",
  vocabLines: "詞彙——一行一個：類別 | 漢字 | 粵拼 | 意思",
  notesLines: "文法筆記——一行一條",
  edDialogueSection: "對話部分", edVocabCategory: "詞彙類別",
  edGrammarNotes: "文法筆記", edAddSection: "加對話部分",
  edAddCategory: "加詞彙類別", edAddNotes: "加文法筆記",
  edAddLine: "加一句", edAddWord: "加一個詞", edAddNote: "加一條筆記",
  edSpeaker: "角色", edCharacters: "漢字", edJyutping: "粵拼",
  edTranslation: "翻譯（可選）", edMeaning: "意思",
  edCategory: "類別", edSectionTitle: "部分標題",
  edRemove: "刪除", edDeleteBlock: "刪除呢個區塊",
  edAudioKept: "呢個部分保留原裝錄音",
  edEmptyLesson: "至少加一句對話或者一個詞彙。",
  edCefr: "CEFR 等級", edCefrAuto: "自動",
  smartTitle: "貼上文字，智能填寫",
  smartSub: "貼上對話或者詞彙表，任何格式都得。",
  smartDialogue: "貼上對話",
  smartDialoguePh: "Charlotte：你好嗎？\nJohn：我好好，多謝！\n…（粵拼同翻譯會自動補齊）",
  smartVocab: "貼上詞彙表",
  smartVocabPh: "朋友 pang⁴ jau⁵ 朋友\n學校 學校\n…（粵拼、類別同等級會自動補齊）",
  smartFillDialogue: "填入對話",
  smartFillVocab: "填入詞彙",
  smartWorking: "分析緊…",
  smartDoneDialogue: "已填入 {n} 句——喺下面檢查，之後保存。",
  smartDoneVocab: "已填入 {n} 個詞——喺下面檢查，之後保存。",
  smartEmpty: "請先貼上文字。",
  smartFailed: "智能分析暫時用唔到——已改用簡單本地分析，請仔細檢查。",
  smartNothing: "認唔到呢段文字入面嘅內容。試吓一句／一個詞一行。",
  edAudioUpload: "呢個部分嘅原聲錄音（只限連結）",
  edAudioUrl: "音頻連結（Google Drive 分享連結或 URL）",
  edAudioUrlPh: "https://drive.google.com/file/d/…/view",
  edAudioRemove: "移除音頻",
  edAudioBadUrl: "呢個音頻連結唔似有效 URL（https://…）。",
  fontSmaller: "字体较小", fontLarger: "字体较大", fontSizeNow: "字体大小 {x}%",
  themeLight: "主題：粉紅 · 淺色", themeDark: "主題：粉紅 · 深色", themeMasculine: "主題：鋼藍 · 深色", themeMasculineLight: "主題：鋼藍 · 淺色",
  resetOriginal: "還原做原版", confirmDelete: "確定刪除？",
  savedOk: "已保存。", deletedOk: "已刪除。", restoredOk: "已還原。",
  voicesInLesson: "呢課嘅聲音", narrator: "旁白",
  testVoice: "聽吓呢把聲", voicePitch: "音高 {x}",
  voiceNote: "每個角色跟返女聲／男聲（♀/♂）。",
  originalMismatch: "呢段嘅原聲錄音同呢段文字唔對應，所以唔會喺呢度播。用「播對話」聽合成聲音啦。",
  tapLineOriginal: "撳一句就可以喺原聲錄音入面聽返嗰句；▶ 按鈕就用合成聲音讀。播緊嗰句會亮起。",
  translatingCache: "準備緊翻譯… {a}/{b}",
  translationsReady: "翻譯準備好——而家會即刻顯示。",
});

/* Audio sources and generated voices. */
Object.assign(I18N.en, {
  originalAudio: "Original recording", voiceAudio: "Generated voice",
  filterOriginal: "Original recording", filterVoice: "Generated voice",
  audioOriginalShort: "Original", audioGeneratedShort: "Generated",
  audioLegend: "Headphones = the lesson's original recording. Sparkles = a generated voice reading the line.",
  audioLegendTitle: "Two kinds of audio — how to tell them apart",
  audioLegendOriginal: "The real recorded voices from the course audio. In a lesson, tap a line to hear it at that exact moment of the recording.",
  audioLegendGenerated: "A computer voice that reads the text aloud. It is not the course recording; use the ▶ button on a line to hear it.",
  audioLegendBoth: "A lesson can have both: the badges on each lesson and section show which audio is available.",
  originalSection: "Original recording", generatedSection: "Generated voice",
  tapOriginalLine: "Tap the line: original recording", playGeneratedLine: "Generated voice",
  listenGenerated: "Listen (generated voice)",
  voiceCloudMicrosoft: "Generated voices use Microsoft Azure neural Cantonese voices: {f} (feminine) and {m} (masculine), assigned per character.",
  voiceCloudAws: "Generated voices use Amazon Polly's Cantonese voice {f}. Polly has no masculine Cantonese voice, so masculine characters use the same voice lowered in pitch.",
  voiceCloudFailed: "The Microsoft/AWS voice could not be reached — using the device voice instead.",
  openAdmin: "Open the admin interface", voiceTest: "Test feminine + masculine voices",
  listenSentence: "Listen to the sentence (without the particle)",
  listenOption: "Listen with this particle",
  });
Object.assign(I18N.fr, {
  originalAudio: "Enregistrement original", voiceAudio: "Voix générée",
  filterOriginal: "Enregistrement original", filterVoice: "Voix générée",
  audioOriginalShort: "Original", audioGeneratedShort: "Généré",
  audioLegend: "Casque = l'enregistrement original de la leçon. Étincelles = une voix générée qui lit la réplique.",
  audioLegendTitle: "Deux types d'audio — comment les distinguer",
  audioLegendOriginal: "Les vraies voix enregistrées du cours. Dans une leçon, touche une réplique pour l'entendre à cet instant précis de l'enregistrement.",
  audioLegendGenerated: "Une voix d'ordinateur qui lit le texte à voix haute. Ce n'est pas l'enregistrement du cours ; utilise le bouton ▶ d'une réplique pour l'entendre.",
  audioLegendBoth: "Une leçon peut avoir les deux : les badges sur chaque leçon et chaque section indiquent quel audio est disponible.",
  originalSection: "Enregistrement original", generatedSection: "Voix générée",
  tapOriginalLine: "Touche la réplique : enregistrement original", playGeneratedLine: "Voix générée",
  listenGenerated: "Écouter (voix générée)",
  voiceCloudMicrosoft: "Les voix générées utilisent les voix cantonaises neurales Microsoft Azure : {f} (féminine) et {m} (masculine), attribuées par personnage.",
  voiceCloudAws: "Les voix générées utilisent la voix cantonaise Amazon Polly {f}. Polly n'a pas de voix cantonaise masculine : les personnages masculins utilisent la même voix abaissée.",
  voiceCloudFailed: "La voix Microsoft/AWS n'a pas pu être jointe — utilisation de la voix de l'appareil.",
  openAdmin: "Ouvrir l'interface admin", voiceTest: "Tester les voix féminine + masculine",
  listenSentence: "Écouter la phrase (sans la particule)",
  listenOption: "Écouter avec cette particule",
  });
Object.assign(I18N.zh, {
  originalAudio: "原聲錄音", voiceAudio: "合成聲音",
  filterOriginal: "原聲錄音", filterVoice: "合成聲音",
  audioOriginalShort: "原聲", audioGeneratedShort: "合成",
  audioLegend: "耳機 = 課文原聲錄音。閃爍 = 合成聲音讀出嗰句。",
  audioLegendTitle: "兩種聲音——點樣分",
  audioLegendOriginal: "課程錄音入面真人嘅聲音。喺課文入面撳一句，就可以聽返錄音嗰一刻。",
  audioLegendGenerated: "電腦合成嘅聲音，讀出文字。唔係課程錄音；撳嗰句嘅 ▶ 按鈕就可以聽。",
  audioLegendBoth: "一課可以兩種都有：每課同每節上面嘅標籤會話俾你知有邊種聲音。",
  originalSection: "原聲錄音", generatedSection: "合成聲音",
  tapOriginalLine: "撳嗰句：原聲錄音", playGeneratedLine: "合成聲音",
  listenGenerated: "聽（合成聲音）",
  voiceCloudMicrosoft: "合成聲音用 Microsoft Azure 廣東話神經語音：{f}（女聲）同 {m}（男聲），按角色分配。",
  voiceCloudAws: "合成聲音用 Amazon Polly 廣東話聲音 {f}。Polly 冇廣東話男聲，男角色會用同一把聲降低音高。",
  voiceCloudFailed: "連唔到 Microsoft/AWS 聲音——改用部機嘅聲音。",
  openAdmin: "開啟管理介面", voiceTest: "試聽女聲 + 男聲",
  listenSentence: "聽句句子（唔包助詞）",
  listenOption: "用呢個助詞聽",
  });

var BOOKS = ["實用視聽華語","Modern Cantonese Book"];
var BOOK_META = ["",""];
var deletedLessons = {};
var deletedBooks = {};
var volumeLabels = {};
var catalogLessonSlots = {};
var vocabOverrides = {}; /* origChars|origJyut -> quick-edit override */
/* Merge the admin catalogue overlay over the built-in course. Built-in
   slots never move, so saved progress keys stay valid; new books and
   lessons are appended at their stable slots. */
var BUILTIN_COURSE = JSON.parse(JSON.stringify({ lessons: LESSONS, meta: DATA.lessons }));
/* Learner space & administration (2026-12-31): the space is
   automatic and administration is reserved to the verified
   Space owner. */
Object.assign(I18N.en, {
  myspaceSub: "",
  adminOnlyNote: "",
  lyricsOwnerOnly: "",
  lyricsAdminOnlyNote: "",
  lyricsEditorDetails: "Jyutping, translation and notes, line by line",
  avatarSaved: "",
  toolsSub: "",
  toolJyutSub: "",
  voiceNoCloud: "Device Cantonese voice.",
  voiceStatusTitle: "Generated voices",
  voiceConfigured: "Configured: generated voices now use {x}.",
  voiceNotConfigured: "Not configured: generated voices use each device's Cantonese voice.",
  audioPreloadSub: "Preload lesson, vocabulary and game audio on this device.",
  audioPreloadNotConfigured: "No voice service configured: original recordings only.",
  backupSub: "",
  backupPrivacy: "",
  backupReplaceWarning: "Replace mode deletes the current data of the selected sections before restoring. Export a fresh backup first if unsure.",
  nmtValidationSub: "Runs the 4 validation phrases (downloads ≈1.4 GB if needed).",
  nmtDiagTitle: "NMT diagnostic (this device)",
  nmtDiagSub: "Real state read at load: saved toggle, model/tokenizer files in the cache, WebGPU. No download, no network.",
  nmtDiagToggle: "HY-MT1.5-1.8B NMT runtime toggle (saved)",
  nmtDiagMirror: "Device mirror of the toggle",
  nmtDiagModel: "HY-MT1.5-1.8B-ONNX q4 in cache",
  nmtDiagTokenizer: "HY-MT tokenizer in cache",
  nmtDiagWebgpu: "WebGPU",
  nmtDiagChecking: "checking…",
  nmtDiagMissing: "missing: {x}",
  nmtDiagRunExcerpt: "Run diagnostic on the 5 excerpt lines",
  nmtDiagRunning: "Diagnostic running…",
  nmtDiagDownload: "Download nmt_diagnostic.json",
  nmtDiagClearTrace: "Clear trace",
  nmtDiagTraceEmpty: "No trace yet on this device.",
  nmtDiagHide: "Hide / show diagnostic",
  nmtDiagCurrentRun: "Current diagnostic run (5 excerpt lines, replayed at click)",
  nmtDiagNoCurrentRun: "No current diagnostic run yet: the history below may predate the model installation and is not a current result. Press the run button — the 5 lines are replayed now, on this device.",
  nmtDiagRunSummary: "Run started {at} · {n}/5 lines · {p}/5 really in [NMT] (TM/phrase table bypassed)",
  nmtDiagCriterionMet: "Criterion met (at least 4/5).",
  nmtDiagCriterionNotMet: "Criterion not met yet (at least 4/5 needed).",
  nmtDiagHistory: "Earlier trace history (not the current result)",
  nmtDiagHistoryNote: "Older lines, including any recorded before the model was installed. Shown for context only.",
  nmtDiagAutoAfterInstall: "Model installed — running the 5-line diagnostic now…",
  nmtDiagEnableToggle: "Model installed. Enable the NMT runtime toggle, save, then run the diagnostic to validate it.",
  nmtDiagMobileWarning: "Phone / constrained memory: the 1.4 GB model can crash the tab. Prefer the light diagnostic (one line at a time, same session reused between lines, freed at the end or when leaving Admin). Dictionaries are released before loading, generation is bounded, WebGPU uses a safe device without subgroups, and WASM is used only if you choose it explicitly above.",
  nmtDiagLightTitle: "Light diagnostic — one line at a time (resumable)",
  nmtDiagLineBtn: "Line {n}",
  nmtDiagLineDone: "Line {n} ✓",
  nmtDiagConfirmFull: "Run all 5 anyway?",
  nmtDiagInterrupted: "Diagnostic interrupted at line {n}/5 — the tab most likely crashed (memory limit). Partial results below; resume line by line with the light diagnostic. The interruption was written to the admin error logs.",
  nmtDiagPaused: "Light diagnostic paused: {n}/5 lines done. Run the next line to continue this same run.",
  nmtDiagBreadcrumbFailed: "The server did not confirm the crash-trace event, so the model was not loaded (a crash would leave no trace). Check the connection and retry.",
  nmtDiagAutoLight: "Model installed. On this phone, run the light diagnostic line by line below instead of all 5 at once.",
  nmtDiagBackend: "ONNX backend",
  nmtDiagBackendValue: "ONNX Runtime Web 1.31.1 · WebGPU asyncify, safe device (no subgroups) / WASM CPU",
  nmtDiagBuild: "App build (this device)",
  nmtDiagBackendChoice: "Backend choice (saved)",
  nmtDiagBackendMarked: "Backend marked failed on this device for this build — it will not be reloaded line after line. Switch backend above, or retry explicitly: {x}",
  nmtDiagRetryBackend: "Retry backend anyway",
  nmtDiagFreeSession: "Free NMT session",
  nmtDiagThreshold: "Confidence threshold (saved / default)",
  nmtDiagThresholdDiffers: "saved value differs from the default — change it in the NMT package options above if needed",
  nmtDiagBackendFailed: "NMT backend unavailable — diagnostic stopped at line {n}/5 instead of retrying every line. The exact error was written to Admin → Error logs: {x}",
  adminSub: "",
});
Object.assign(I18N.fr, {
  myspaceSub: "",
  adminOnlyNote: "",
  lyricsOwnerOnly: "",
  lyricsAdminOnlyNote: "",
  lyricsEditorDetails: "Jyutping, traduction et notes, ligne par ligne",
  avatarSaved: "",
  toolsSub: "",
  toolJyutSub: "",
  voiceNoCloud: "Voix cantonaise de l'appareil.",
  voiceStatusTitle: "Voix générées",
  voiceConfigured: "Configuré : les voix générées utilisent maintenant {x}.",
  voiceNotConfigured: "Non configuré : les voix générées utilisent la voix cantonaise de chaque appareil.",
  audioPreloadSub: "Précharge les audios des leçons, du vocabulaire et des jeux sur cet appareil.",
  audioPreloadNotConfigured: "Aucun service vocal configuré : enregistrements originaux seulement.",
  backupSub: "",
  backupPrivacy: "",
  backupReplaceWarning: "Le mode Remplacer supprime les données actuelles des sections sélectionnées avant de restaurer. Exporte d'abord une sauvegarde fraîche en cas de doute.",
  nmtValidationSub: "Lance les 4 phrases de validation (télécharge ≈1,4 Go si besoin).",
  nmtDiagTitle: "Diagnostic NMT (cet appareil)",
  nmtDiagSub: "État réel lu au chargement : toggle sauvegardé, fichiers modèle/tokenizer dans le cache, WebGPU. Aucun téléchargement, aucun réseau.",
  nmtDiagToggle: "Toggle runtime NMT HY-MT1.5-1.8B (sauvegardé)",
  nmtDiagMirror: "Miroir local du toggle",
  nmtDiagModel: "HY-MT1.5-1.8B-ONNX q4 dans le cache",
  nmtDiagTokenizer: "Tokenizer HY-MT dans le cache",
  nmtDiagWebgpu: "WebGPU",
  nmtDiagChecking: "vérification…",
  nmtDiagMissing: "manquant : {x}",
  nmtDiagRunExcerpt: "Lancer le diagnostic sur les 5 lignes de l'extrait",
  nmtDiagRunning: "Diagnostic en cours…",
  nmtDiagDownload: "Télécharger nmt_diagnostic.json",
  nmtDiagClearTrace: "Effacer la trace",
  nmtDiagTraceEmpty: "Aucune trace pour l'instant sur cet appareil.",
  nmtDiagHide: "Masquer / afficher le diagnostic",
  nmtDiagCurrentRun: "Run de diagnostic actuel (5 lignes de l'extrait, rejouées au clic)",
  nmtDiagNoCurrentRun: "Aucun run de diagnostic actuel pour l'instant : l'historique ci-dessous peut dater d'avant l'installation du modèle et n'est pas un résultat actuel. Appuie sur le bouton — les 5 lignes sont rejouées maintenant, sur cet appareil.",
  nmtDiagRunSummary: "Run lancé le {at} · {n}/5 lignes · {p}/5 réellement en [NMT] (TM/phrase table contournées)",
  nmtDiagCriterionMet: "Critère atteint (au moins 4/5).",
  nmtDiagCriterionNotMet: "Critère pas encore atteint (au moins 4/5 requis).",
  nmtDiagHistory: "Historique de trace antérieur (pas le résultat actuel)",
  nmtDiagHistoryNote: "Lignes plus anciennes, y compris celles enregistrées avant l'installation du modèle. Contexte seulement.",
  nmtDiagAutoAfterInstall: "Modèle installé — lancement du diagnostic sur les 5 lignes…",
  nmtDiagEnableToggle: "Modèle installé. Active le toggle runtime NMT, enregistre, puis lance le diagnostic pour le valider.",
  nmtDiagMobileWarning: "Téléphone / mémoire contrainte : le modèle de 1,4 Go peut faire crasher l'onglet. Préfère le diagnostic allégé (une ligne à la fois, même session réutilisée entre les lignes, libérée à la fin ou en quittant l'Admin). Les dictionnaires sont libérés avant le chargement, la génération est bornée, WebGPU utilise un device sûr sans subgroups, et WASM n'est utilisé que si tu le choisis explicitement ci-dessus.",
  nmtDiagLightTitle: "Diagnostic allégé — une ligne à la fois (reprenable)",
  nmtDiagLineBtn: "Ligne {n}",
  nmtDiagLineDone: "Ligne {n} ✓",
  nmtDiagConfirmFull: "Lancer les 5 quand même ?",
  nmtDiagInterrupted: "Diagnostic interrompu à la ligne {n}/5 — l'onglet a très probablement crashé (mémoire insuffisante). Résultats partiels ci-dessous ; reprends ligne par ligne avec le diagnostic allégé. L'interruption a été écrite dans les logs d'erreurs admin.",
  nmtDiagPaused: "Diagnostic allégé en pause : {n}/5 lignes faites. Lance la ligne suivante pour continuer ce même run.",
  nmtDiagBreadcrumbFailed: "Le serveur n'a pas confirmé l'événement de trace, donc le modèle n'a pas été chargé (un crash ne laisserait aucune trace). Vérifie la connexion et réessaie.",
  nmtDiagAutoLight: "Modèle installé. Sur ce téléphone, lance le diagnostic allégé ligne par ligne ci-dessous plutôt que les 5 d'un coup.",
  nmtDiagBackend: "Backend ONNX",
  nmtDiagBackendValue: "ONNX Runtime Web 1.31.1 · WebGPU asyncify, device sûr (sans subgroups) / WASM CPU",
  nmtDiagBuild: "Version de l'app (cet appareil)",
  nmtDiagBackendChoice: "Choix de backend (sauvegardé)",
  nmtDiagBackendMarked: "Backend marqué en échec sur cet appareil pour cette version — il ne sera pas rechargé ligne après ligne. Change de backend ci-dessus, ou réessaie explicitement : {x}",
  nmtDiagRetryBackend: "Réessayer le backend quand même",
  nmtDiagFreeSession: "Libérer la session NMT",
  nmtDiagThreshold: "Seuil de confiance (sauvegardé / défaut)",
  nmtDiagThresholdDiffers: "la valeur sauvegardée diffère du défaut — modifie-la dans les options du package NMT ci-dessus si besoin",
  nmtDiagBackendFailed: "Backend NMT indisponible — diagnostic arrêté à la ligne {n}/5 au lieu de réessayer chaque ligne. L'erreur exacte a été écrite dans Admin → Logs d'erreurs : {x}",
  adminSub: "",
});
Object.assign(I18N.zh, {
  myspaceSub: "",
  adminOnlyNote: "",
  lyricsOwnerOnly: "",
  lyricsAdminOnlyNote: "",
  lyricsEditorDetails: "逐行粵拼、翻譯同筆記",
  avatarSaved: "",
  toolsSub: "",
  toolJyutSub: "",
  voiceNoCloud: "用呢部機嘅廣東話聲音。",
  voiceStatusTitle: "合成聲音",
  voiceConfigured: "已設定：合成聲音而家用 {x}。",
  voiceNotConfigured: "未設定：合成聲音用每部機嘅廣東話聲音。",
  audioPreloadSub: "預載課文、詞彙同遊戲音頻到呢部機。",
  audioPreloadNotConfigured: "未設定語音服務：只預載原聲錄音。",
  backupSub: "",
  backupPrivacy: "",
  backupReplaceWarning: "「取代」模式會喺還原之前刪除所選部分現有嘅數據。唔肯定嘅話，先匯出一份新備份。",
  nmtValidationSub: "運行 4 句驗證句（需要時下載約 1.4 GB）。",
  nmtDiagTitle: "NMT 診斷（呢部裝置）",
  nmtDiagSub: "載入時讀取嘅真實狀態：已儲存開關、快取入面嘅模型／tokenizer 檔案、WebGPU。唔下載、唔用網絡。",
  nmtDiagToggle: "HY-MT1.5-1.8B NMT runtime 開關（已儲存）",
  nmtDiagMirror: "裝置上嘅開關鏡像",
  nmtDiagModel: "快取入面嘅 HY-MT1.5-1.8B-ONNX q4",
  nmtDiagTokenizer: "快取入面嘅 HY-MT tokenizer",
  nmtDiagWebgpu: "WebGPU",
  nmtDiagChecking: "檢查中…",
  nmtDiagMissing: "欠缺：{x}",
  nmtDiagRunExcerpt: "用摘錄 5 行運行診斷",
  nmtDiagRunning: "診斷運行中…",
  nmtDiagDownload: "下載 nmt_diagnostic.json",
  nmtDiagClearTrace: "清除追蹤",
  nmtDiagTraceEmpty: "呢部裝置暫時未有追蹤記錄。",
  nmtDiagHide: "隱藏／顯示診斷",
  nmtDiagCurrentRun: "目前診斷運行（摘錄 5 行，撳掣時重播）",
  nmtDiagNoCurrentRun: "暫時未有目前診斷運行：下面嘅歷史可能早過模型安裝，唔係目前結果。撳運行掣——5 行會即刻喺呢部裝置重播。",
  nmtDiagRunSummary: "運行開始 {at} · {n}/5 行 · {p}/5 真係 [NMT]（繞過 TM／短語表）",
  nmtDiagCriterionMet: "達到標準（至少 4/5）。",
  nmtDiagCriterionNotMet: "未達到標準（需要至少 4/5）。",
  nmtDiagHistory: "較早嘅追蹤歷史（唔係目前結果）",
  nmtDiagHistoryNote: "較舊嘅行，包括模型安裝之前記錄嘅。只作參考。",
  nmtDiagAutoAfterInstall: "模型已安裝——而家運行 5 行診斷…",
  nmtDiagEnableToggle: "模型已安裝。開啟 NMT runtime 開關、儲存，然後運行診斷驗證。",
  nmtDiagMobileWarning: "手機／記憶體受限：1.4 GB 模型可能令分頁崩潰。建議用輕量診斷（逐行運行，行與行之間重用同一 session，完成或離開 Admin 時釋放）。載入前會釋放字典，生成有上限；WebGPU 用冇 subgroups 嘅安全 device；WASM 只會喺你上面明確揀咗先用。",
  nmtDiagLightTitle: "輕量診斷——逐行運行（可以續跑）",
  nmtDiagLineBtn: "第 {n} 行",
  nmtDiagLineDone: "第 {n} 行 ✓",
  nmtDiagConfirmFull: "照樣一次過跑晒 5 行？",
  nmtDiagInterrupted: "診斷喺第 {n}/5 行中斷——分頁好可能因為記憶體不足而崩潰。下面係部分結果；用輕量診斷逐行續跑。中斷已寫入管理員錯誤日誌。",
  nmtDiagPaused: "輕量診斷暫停：已完成 {n}/5 行。運行下一行即可繼續同一個 run。",
  nmtDiagBreadcrumbFailed: "伺服器未確認崩潰追蹤事件，所以模型未載入（崩潰會冇任何記錄）。請檢查網絡再試。",
  nmtDiagAutoLight: "模型已安裝。喺呢部手機，請用下面嘅輕量診斷逐行運行，唔好一次過跑晒 5 行。",
  nmtDiagBackend: "ONNX 後端",
  nmtDiagBackendValue: "ONNX Runtime Web 1.31.1 · WebGPU asyncify，安全 device（冇 subgroups）／ WASM CPU",
  nmtDiagBuild: "App 版本（呢部裝置）",
  nmtDiagBackendChoice: "後端選擇（已儲存）",
  nmtDiagBackendMarked: "後端喺呢部裝置呢個版本已標記失敗——唔會逐行重新載入。喺上面轉後端，或者明確重試：{x}",
  nmtDiagRetryBackend: "照樣重試後端",
  nmtDiagFreeSession: "釋放 NMT session",
  nmtDiagThreshold: "信心門檻（已儲存／預設）",
  nmtDiagThresholdDiffers: "已儲存嘅值同預設唔同——需要嘅話喺上面 NMT 套件選項度改",
  nmtDiagBackendFailed: "NMT 後端無法使用——診斷喺第 {n}/5 行停止，唔會逐行重試。確切錯誤已寫入管理員 → 錯誤日誌：{x}",
  adminSub: "",
});

function applyCatalog(cat){
  catalog = cat || { books: [], volumes: [], lessons: [] };
  var pristine = JSON.parse(JSON.stringify(BUILTIN_COURSE));
  LESSONS.length = 0; pristine.lessons.forEach(function(l){ LESSONS.push(l); });
  DATA.lessons.length = 0; pristine.meta.forEach(function(m){ DATA.lessons.push(m); });
  BOOKS = ["實用視聽華語","Modern Cantonese Book"];
  BOOK_META = ["",""];
  deletedLessons = {}; deletedBooks = {}; volumeLabels = {}; catalogLessonSlots = {};
  vocabOverrides = {};
  (catalog.vocabOverrides||[]).forEach(function(v){
    vocabOverrides[v.origChars+"|"+(v.origJyut||"")]=v;
  });
  (catalog.books||[]).forEach(function(b){
    while(BOOKS.length<=b.slot){ BOOKS.push(""); BOOK_META.push(""); }
    BOOKS[b.slot]=b.title; BOOK_META[b.slot]=b.meta||"";
    if(b.deleted) deletedBooks[b.slot]=1;
  });
  (catalog.volumes||[]).forEach(function(v){
    if(!v.deleted && v.label) volumeLabels[v.bookSlot+"-"+v.vol]=v.label;
  });
  (catalog.lessons||[]).forEach(function(l){
    catalogLessonSlots[l.slot]=l;
    while(LESSONS.length<=l.slot){
      LESSONS.push({t:"",e:"",b:[]});
      DATA.lessons.push({book:0,vol:1,n:0,count:0});
    }
    LESSONS[l.slot]={t:l.titleZh,e:l.titleEn,b:l.body};
    DATA.lessons[l.slot]={book:l.bookSlot,vol:l.vol,n:l.n,count:0};
    if(l.deleted) deletedLessons[l.slot]=1;
  });
}
function remapAudioRefs(){
  LESSONS.forEach(function(L){ L.b.forEach(function(b){
    if(b[0]==="s"&&b[2]){
      /* Uploaded original audio (blob URL) stays as it is. */
      if(/^(https?:)?\/\//.test(b[2])||String(b[2]).charAt(0)==="/"){
        /* Google Drive shared links (…/file/d/<id>/view) are not
           playable as-is: derive the direct download URL the
           audio player can stream (Lam, 2027-01-01). */
        if(isGoogleDriveUrl(b[2])){ b[3]=audioUrlLabel(b[2]); b[2]=playableAudioUrl(b[2]); }
        return;
      }
      var f=String(b[2]).split("/").pop();
      if(AUDIO[f]){ b[3]=f; b[2]=AUDIO[f]; }
      else if(b[3]&&AUDIO[b[3]]) b[2]=AUDIO[b[3]];
    }
  }); });
}
applyCatalog(catalog);
remapAudioRefs();
function visibleLesson(i){
  var meta=DATA.lessons[i];
  return !!meta && !deletedLessons[i] && !deletedBooks[meta.book] && !!LESSONS[i].t;
}
function visibleLessons(){
  var out=[];
  for(var i=0;i<LESSONS.length;i++) if(visibleLesson(i)) out.push(i);
  return out;
}
function bookSlots(){
  var seen={},out=[];
  BOOKS.forEach(function(title,b){ if(title && !deletedBooks[b]){ seen[b]=1; out.push(b); } });
  DATA.lessons.forEach(function(l,i){
    if(visibleLesson(i) && !seen[l.book] && !deletedBooks[l.book]){ seen[l.book]=1; out.push(l.book); }
  });
  return out.sort(function(a,b){return a-b});
}
function bookTitle(b){ return BOOKS[b]||("Book "+(b+1)); }
function bookMeta(b){
  if(BOOK_META[b]) return BOOK_META[b];
  if(b===0) return t("book0meta");
  if(b===1) return t("book1meta");
  return "";
}

/* Learner space wording (automatic). */
Object.assign(I18N.en, {
  myspace: "Profile", myspaceTitle: "My profile",
  myspaceSub: "Progress, XP, avatar and badges.",
  savedNote: "Your progress, XP, language and game results are saved between visits.",
  avatarSaved: "Avatar saved in your space.",
  noListsYet: "Mark words with the bookmark, or create a list from the filters above (level, book, volume, category, search…). Your lists are saved in your space.",
  adminSub: "Vocabulary, users, content, lyrics, packages, backup, error logs, settings.",
  backupSub: "Export / restore one JSON file.",
  backupPrivacy: "Warning: if the user accounts section is chosen, the file contains personal information and password hashes — keep it private. API keys are never exported.",
  backupExportSections: "Sections to back up",
  backupNoSection: "Choose at least one section to back up.",
  backupExported: "Backup exported: {lessons} lessons, {vocab} words, {tracks} songs, {lyrics} lyrics, {users} users.",
  backupFileSummary: "File from {date}: {lessons} lessons, {vocab} words, {tracks} songs, {lyrics} lyrics, {users} users.",
  backupRestored: "Backup restored: {lessons} lessons, {vocab} words, {tracks} songs, {lyrics} lyrics, {users} users.",
  backupSectionExtra: "Settings & cultural notes",
  toolsSub: "Jyutping and translation, offline.",
  toolJyutSub: "Characters → jyutping, instantly.",
  superAdmin: "Super-admin",
  adminOnlyNote: "Admin rights required.",
});
Object.assign(I18N.fr, {
  myspace: "Profil", myspaceTitle: "Mon profil",
  myspaceSub: "Progression, XP, avatar et badges.",
  savedNote: "Ta progression, tes XP, ta langue et tes r\u00e9sultats de jeux sont sauvegard\u00e9s entre les visites.",
  avatarSaved: "Avatar sauvegard\u00e9 dans ton espace.",
  noListsYet: "Marque des mots avec le signet, ou cr\u00e9e une liste \u00e0 partir des filtres ci-dessus (niveau, livre, volume, cat\u00e9gorie, recherche\u2026). Tes listes sont sauvegard\u00e9es dans ton espace.",
  adminSub: "Vocabulaire, utilisateurs, contenu, paroles, packages, sauvegarde, logs d'erreurs, réglages.",
  backupSub: "Exporter / restaurer un fichier JSON.",
  backupPrivacy: "Attention : si la section comptes utilisateurs est choisie, le fichier contient des informations personnelles et des empreintes de mots de passe — garde-le privé. Les clés API ne sont jamais exportées.",
  backupExportSections: "Sections à sauvegarder",
  backupNoSection: "Choisis au moins une section à sauvegarder.",
  backupExported: "Sauvegarde export\u00e9e : {lessons} le\u00e7ons, {vocab} mots, {tracks} chansons, {lyrics} paroles, {users} utilisateurs.",
  backupFileSummary: "Fichier du {date} : {lessons} le\u00e7ons, {vocab} mots, {tracks} chansons, {lyrics} paroles, {users} utilisateurs.",
  backupRestored: "Sauvegarde restaur\u00e9e : {lessons} le\u00e7ons, {vocab} mots, {tracks} chansons, {lyrics} paroles, {users} utilisateurs.",
  backupSectionExtra: "R\u00e9glages et notes culturelles",
  toolsSub: "Jyutping et traduction, hors ligne.",
  toolJyutSub: "Caractères → jyutping, instantanément.",
  superAdmin: "Super-admin",
  adminOnlyNote: "Droits admin requis.",
});
Object.assign(I18N.zh, {
  myspace: "\u6211\u7684\u7a7a\u9593", myspaceTitle: "\u6211\u7684\u5b78\u7fd2\u7a7a\u9593",
  myspaceSub: "進度、XP、頭像同徽章。",
  savedNote: "\u4f60\u5605\u9032\u5ea6\u3001XP\u3001\u8a9e\u8a00\u540c\u904a\u6232\u6210\u7e3e\u6703\u55ba\u6bcf\u6b21\u8a2a\u554f\u4e4b\u9593\u4fdd\u5b58\u3002",
  avatarSaved: "\u982d\u50cf\u5df2\u4fdd\u5b58\u55ba\u4f60\u5605\u7a7a\u9593\u3002",
  noListsYet: "\u7528\u66f8\u7c64\u6a19\u8a18\u55d4\u8a5e\uff0c\u6216\u8005\u7528\u4e0a\u9762\u5605\u7be9\u9078\u5668\uff08\u7b49\u7d1a\u3001\u66f8\u3001\u518a\u3001\u985e\u5225\u3001\u641c\u5c0b\u2026\uff09\u5efa\u7acb\u6e05\u55ae\u3002\u4f60\u5605\u6e05\u55ae\u6703\u4fdd\u5b58\u55ba\u4f60\u5605\u7a7a\u9593\u3002",
  adminSub: "詞彙、用戶、內容、歌詞、packages、備份、錯誤日誌、設定。",
  backupSub: "匯出／還原一個 JSON 檔案。",
  backupPrivacy: "注意：如果揀咗用戶帳戶部分，檔案會包含個人資料同密碼雜湊——請妥善保管。API 金鑰永遠唔會匯出。",
  backupExportSections: "要備份嘅部分",
  backupNoSection: "請至少揀一個部分嚟備份。",
  backupExported: "\u5099\u4efd\u5df2\u532f\u51fa\uff1a{lessons} \u8ab2\u3001{vocab} \u500b\u8a5e\u3001{tracks} \u9996\u6b4c\u3001{lyrics} \u4efd\u6b4c\u8a5e\u3001{users} \u4f4d\u7528\u6236\u3002",
  backupFileSummary: "{date} \u5605\u6a94\u6848\uff1a{lessons} \u8ab2\u3001{vocab} \u500b\u8a5e\u3001{tracks} \u9996\u6b4c\u3001{lyrics} \u4efd\u6b4c\u8a5e\u3001{users} \u4f4d\u7528\u6236\u3002",
  backupRestored: "\u5099\u4efd\u5df2\u9084\u539f\uff1a{lessons} \u8ab2\u3001{vocab} \u500b\u8a5e\u3001{tracks} \u9996\u6b4c\u3001{lyrics} \u4efd\u6b4c\u8a5e\u3001{users} \u4f4d\u7528\u6236\u3002",
  backupSectionExtra: "\u8a2d\u5b9a\u540c\u6587\u5316\u7b46\u8a18",
  toolsSub: "粵拼同翻譯，離線可用。",
  toolJyutSub: "漢字 → 粵拼，即時顯示。",
  superAdmin: "\u8d85\u7d1a\u7ba1\u7406\u54e1",
  adminOnlyNote: "需要管理員權限。",
});

/* User accounts wording (restored): registration / sign-in on the
   Profile tab, account settings, password recovery and the admin
   Users tab — EN / FR / 中文 like the rest of the interface. */
Object.assign(I18N.en, {
  myspace: "Profile", myspaceTitle: "My profile",
  profileSubGuest: "Sign in to find your progress, XP, avatar and badges on every device — or create your account. As a guest, your progress stays on this device.",
  profileSubUser: "Your progress, XP, language, avatar and badges are saved on your account, on every device.",
  signInTitle: "Sign in", signInBtn: "Sign in",
  registerTitle: "Create an account", registerBtn: "Create my account",
  username: "Username", password: "Password",
  usernameOrEmail: "Username or email",
  authInvalid: "Incorrect username/email or password.",
  authLocked: "Too many failed attempts. Try again in about {x} minute(s).",
  authSessionExpired: "Your session has expired. Sign in again.",
  authServerError: "Sign-in is unavailable right now (connection or server problem). Try again in a moment.",
  authSetupCodeRequired: "First admin sign-in from here also needs the first-configuration code issued to the owner (or a generated one-time recovery code). Enter it below and sign in again.",
  newPassword: "New password", currentPassword: "Current password",
  confirmPassword: "Confirm the new password",
  gender: "Gender", genderFemale: "Female", genderMale: "Male",
  genderOther: "Other / prefer not to say",
  birthDate: "Date of birth", nationality: "Nationality",
  email: "Email", requiredNote: "Fields marked * are required.",
  passwordRule: "At least 8 characters, with a letter and a digit.",
  adminPasswordRule: "At least 10 characters, with a letter and a digit.",
  antiBot: "Anti-bot check", antiBotRefresh: "New question",
  antiBotAnswer: "Your answer",
  antiBotLoading: "Loading the anti-bot question…",
  antiBotLoadFailed: "The anti-bot question could not load. Tap “New question” and try again.",
  forgotPassword: "Forgot your password?",
  forgotTitle: "Forgot your password?",
  forgotSub: "Enter your username or email. A one-time code is emailed if automatic email is on; otherwise the admin issues it.",
  sendResetRequest: "Send the request",
  resetRequestSent: "Request recorded. If this account exists, its code is on its way or the admin will issue it.",
  haveResetCode: "I have a code",
  resetWithCodeTitle: "Set a new password with your code",
  resetCode: "One-time code",
  setNewPassword: "Set the new password",
  passwordChanged: "Password changed. Sign in with your new password.",
  adminPasswordChanged: "Admin password changed. The admin interface is open.",
  signOut: "Sign out", signedOut: "Signed out.",
  signedInAs: "Signed in as {x}",
  accountSettings: "Account settings", saveInfo: "Save my information",
  infoSaved: "Information saved.",
  changePasswordTitle: "Change my password",
  changePasswordBtn: "Change the password",
  adminMustChange: "First admin sign-in: choose your own admin password now (the default one stops working). The admin interface opens right after.",
  adminSetupCode: "One-time setup / recovery code",
  adminSetupCodeHint: "First admin sign-in, or recovery with a one-time code.",
  importGuestProgress: "Import my current guest progress into this account",
  welcomeBack: "Welcome back, {x}!",
  accountCreated: "Account created. Welcome, {x}!",
  passwordsDontMatch: "The two passwords do not match.",
  fillRequired: "Fill in every required field (*) first.",
  ownerResetTitle: "Reset the admin password (owner)",
  ownerResetSub: "New admin password (not the default).",
  ownerResetBtn: "Set the admin password",
  adminResetNote: "Recovery: sign in as admin, password “admin” + one-time recovery code.",
  adminTabUsers: "Users", usersTitle: "Registered users",
  usersSub: "Every learner account: personal information, progress, admin rights, password-reset codes. Deleting an account also deletes its progress.",
  registeredUsersCount: "{x} registered user(s)",
  noUsersYet: "No registered user yet. Accounts created from the Profile tab appear here.",
  grantAdmin: "Make admin", revokeAdmin: "Remove admin rights",
  deleteUser: "Delete the account",
  deleteUserConfirm: "Delete this account and its progress? Tap again to confirm.",
  issueResetCode: "Issue code manually",
  resetRequestsTitle: "Password reset requests",
  resetRequestPending: "waiting for a code",
  resetRequestIssued: "code issued, waiting for use",
  dismissRequest: "Dismiss",
  codeIssuedTitle: "One-time code for {x}",
  codeIssuedSub: "Shown once, valid 48 hours. Send it to the learner (email below ready to copy).",
  codeEmailedAuto: "Already emailed automatically to the learner.",
  codeNotEmailed: "Not emailed automatically ({x}): send the ready-to-copy email below yourself, or configure automatic email under Users.",
  noAvatar: "No avatar (initial)",
  chooseAvatarHint: "Tap a portrait: it is saved on your account and shown in your profile, duels and messages.",
  emailAutoTitle: "Automatic one-time-code email",
  emailAutoHint: "Verified sender required: Brevo (one verified address, no domain) or Resend (verified domain, SPF/DKIM). No invented sender.",
  emailProvider: "Provider",
  emailProviderNone: "None — manual codes only",
  emailFromName: "Sender name",
  emailFrom: "Verified sender address",
  emailApiKey: "Provider API key",
  emailApiKeyHint: "Write-only: stored encrypted, never shown again. Leave empty to keep the saved key.",
  emailApiKeySet: "A key is saved.",
  emailConfigSave: "Save automatic email",
  emailConfigSaved: "Automatic email saved.",
  emailConfigEnv: "Configured by Worker secrets on this deployment: change it there.",
  emailConfigOn: "Automatic email is ON ({x}, from {y}).",
  emailConfigOff: "Automatic email is OFF: reset codes are issued manually.",
  emailTest: "Send a test email",
  emailTestSent: "Test email sent to {x}. Check the inbox (and spam).",
  emailTestFailed: "Test refused: {x}",
  emailClearKey: "Remove the saved API key",
  copyEmailText: "Copy the email", copied: "Copied!",
  emailSubjectReset: "Your password reset code — My Cantonese Materials",
  emailBodyReset: "Hello {username},\n\nHere is your one-time code to set a new password in My Cantonese Materials: {code}\n\nOpen the app, go to Profile → Forgot your password? → I have a code, enter your username, this code and your new password. The code is valid for 48 hours and can be used once.\n\nLam",
  lastLogin: "Last sign-in", memberSince: "Member since",
  neverSignedIn: "never",
  adminEmailLabel: "Administrator email",
  adminEmailHint: "Shown as the sender in the ready-to-copy reset emails. Only you see it.",
  saveAdminEmail: "Save the admin email",
  backupSectionUsers: "User accounts",
  usersLoadFailed: "The user list could not be loaded. ",
  retryBtn: "Retry",
  contactBtn: "Contact",
  contactTitle: "Contact the administrator",
  contactSub: "Write to the administrator.",
  contactSubject: "Subject",
  contactMessage: "Your message",
  contactSend: "Send the message",
  contactSent: "Message sent. Thank you!",
  adminTabMessages: "Messages",
  messagesTitle: "Contact messages",
  messagesSub: "Messages sent by signed-in learners from the Contact form, newest first. Only you can read them.",
  messagesCount: "{x} message(s), {y} unread",
  noMessagesYet: "No message yet. When a signed-in learner writes from the Contact form (footer), it appears here.",
  messageUnread: "Unread",
  messageRead: "Read",
  markRead: "Mark as read",
  markUnread: "Mark as unread",
  deleteMessage: "Delete",
  deleteMessageConfirm: "Delete this message? Tap again to confirm.",
  messagesLoadFailed: "The messages could not be loaded. ",
});
Object.assign(I18N.fr, {
  myspace: "Profil", myspaceTitle: "Mon profil",
  profileSubGuest: "Connecte-toi pour retrouver ta progression, tes XP, ton avatar et tes badges sur tous tes appareils — ou crée ton compte. En invité, ta progression reste sur cet appareil.",
  profileSubUser: "Ta progression, tes XP, ta langue, ton avatar et tes badges sont sauvegardés sur ton compte, sur tous tes appareils.",
  signInTitle: "Connexion", signInBtn: "Se connecter",
  registerTitle: "Créer un compte", registerBtn: "Créer mon compte",
  username: "Nom d'utilisateur", password: "Mot de passe",
  usernameOrEmail: "Nom d'utilisateur ou e-mail",
  authInvalid: "Nom d'utilisateur/e-mail ou mot de passe incorrect.",
  authLocked: "Trop de tentatives échouées. Réessaie dans environ {x} minute(s).",
  authSessionExpired: "Ta session a expiré. Reconnecte-toi.",
  authServerError: "La connexion est indisponible pour le moment (problème de connexion ou de serveur). Réessaie dans un instant.",
  authSetupCodeRequired: "La première connexion admin depuis ici demande aussi le code de première configuration remis à la propriétaire (ou un code de récupération à usage unique). Saisis-le ci-dessous et reconnecte-toi.",
  newPassword: "Nouveau mot de passe", currentPassword: "Mot de passe actuel",
  confirmPassword: "Confirme le nouveau mot de passe",
  gender: "Genre", genderFemale: "Femme", genderMale: "Homme",
  genderOther: "Autre / je préfère ne pas le dire",
  birthDate: "Date de naissance", nationality: "Nationalité",
  email: "E-mail", requiredNote: "Les champs marqués * sont obligatoires.",
  passwordRule: "Au moins 8 caractères, avec une lettre et un chiffre.",
  adminPasswordRule: "Au moins 10 caractères, avec une lettre et un chiffre.",
  antiBot: "Contrôle anti-bot", antiBotRefresh: "Nouvelle question",
  antiBotAnswer: "Ta réponse",
  antiBotLoading: "Chargement de la question anti-bot…",
  antiBotLoadFailed: "La question anti-bot n'a pas pu se charger. Touche « Nouvelle question » et réessaie.",
  forgotPassword: "Mot de passe oublié ?",
  forgotTitle: "Mot de passe oublié ?",
  forgotSub: "Entre ton nom d'utilisateur ou ton e-mail. Code envoyé par e-mail si l'envoi automatique est actif ; sinon émis par l'admin.",
  sendResetRequest: "Envoyer la demande",
  resetRequestSent: "Demande enregistrée. Si ce compte existe, son code arrive ou l'admin l'émettra.",
  haveResetCode: "J'ai un code",
  resetWithCodeTitle: "Nouveau mot de passe avec ton code",
  resetCode: "Code à usage unique",
  setNewPassword: "Définir le nouveau mot de passe",
  passwordChanged: "Mot de passe changé. Connecte-toi avec ton nouveau mot de passe.",
  adminPasswordChanged: "Mot de passe admin changé. L'interface admin est ouverte.",
  signOut: "Se déconnecter", signedOut: "Déconnecté.",
  signedInAs: "Connecté en tant que {x}",
  accountSettings: "Paramètres du compte", saveInfo: "Enregistrer mes informations",
  infoSaved: "Informations enregistrées.",
  changePasswordTitle: "Changer mon mot de passe",
  changePasswordBtn: "Changer le mot de passe",
  adminMustChange: "Première connexion admin : choisis maintenant ton propre mot de passe admin (celui par défaut cessera de fonctionner). L'interface admin s'ouvre juste après.",
  adminSetupCode: "Code de première configuration / récupération",
  adminSetupCodeHint: "Première connexion admin, ou récupération avec un code à usage unique.",
  importGuestProgress: "Importer ma progression d'invité actuelle dans ce compte",
  welcomeBack: "Bon retour, {x} !",
  accountCreated: "Compte créé. Bienvenue, {x} !",
  passwordsDontMatch: "Les deux mots de passe ne correspondent pas.",
  fillRequired: "Remplis d'abord tous les champs obligatoires (*).",
  ownerResetTitle: "Réinitialiser le mot de passe admin (propriétaire)",
  ownerResetSub: "Nouveau mot de passe admin (pas celui par défaut).",
  ownerResetBtn: "Définir le mot de passe admin",
  adminResetNote: "Récupération : connexion admin, mot de passe « admin » + code de récupération à usage unique.",
  adminTabUsers: "Utilisateurs", usersTitle: "Utilisateurs inscrits",
  usersSub: "Chaque compte apprenant : informations personnelles, progression, droits admin, codes de réinitialisation. Supprimer un compte supprime aussi sa progression.",
  registeredUsersCount: "{x} utilisateur(s) inscrit(s)",
  noUsersYet: "Aucun utilisateur inscrit pour le moment. Les comptes créés depuis l'onglet Profil apparaissent ici.",
  grantAdmin: "Donner les droits admin", revokeAdmin: "Retirer les droits admin",
  deleteUser: "Supprimer le compte",
  deleteUserConfirm: "Supprimer ce compte et sa progression ? Touche encore pour confirmer.",
  issueResetCode: "Émettre le code manuellement",
  resetRequestsTitle: "Demandes de réinitialisation",
  resetRequestPending: "en attente d'un code",
  resetRequestIssued: "code émis, en attente d'utilisation",
  dismissRequest: "Ignorer",
  codeIssuedTitle: "Code à usage unique pour {x}",
  codeIssuedSub: "Affiché une seule fois, valable 48 heures. Envoie-le à l'apprenant (e-mail prêt à copier ci-dessous).",
  codeEmailedAuto: "Déjà envoyé automatiquement par e-mail à l'apprenant.",
  codeNotEmailed: "Pas d'envoi automatique ({x}) : envoie toi-même l'e-mail prêt à copier ci-dessous, ou configure l'envoi automatique dans Utilisateurs.",
  noAvatar: "Aucun avatar (initiale)",
  chooseAvatarHint: "Touche un portrait : il est enregistré sur ton compte et affiché dans ton profil, les duels et les messages.",
  emailAutoTitle: "Envoi automatique du code à usage unique",
  emailAutoHint: "Expéditeur vérifié requis : Brevo (une adresse vérifiée, sans domaine) ou Resend (domaine vérifié, SPF/DKIM). Aucun expéditeur inventé.",
  emailProvider: "Fournisseur",
  emailProviderNone: "Aucun — codes manuels seulement",
  emailFromName: "Nom de l'expéditeur",
  emailFrom: "Adresse d'expéditeur vérifiée",
  emailApiKey: "Clé API du fournisseur",
  emailApiKeyHint: "Écriture seule : stockée chiffrée, jamais réaffichée. Laisse vide pour garder la clé enregistrée.",
  emailApiKeySet: "Une clé est enregistrée.",
  emailConfigSave: "Enregistrer l'envoi automatique",
  emailConfigSaved: "Envoi automatique enregistré.",
  emailConfigEnv: "Configuré par les secrets du Worker sur ce déploiement : modifie-le là-bas.",
  emailConfigOn: "Envoi automatique ACTIF ({x}, depuis {y}).",
  emailConfigOff: "Envoi automatique INACTIF : les codes sont émis manuellement.",
  emailTest: "Envoyer un e-mail de test",
  emailTestSent: "E-mail de test envoyé à {x}. Vérifie la boîte de réception (et les spams).",
  emailTestFailed: "Test refusé : {x}",
  emailClearKey: "Retirer la clé API enregistrée",
  copyEmailText: "Copier l'e-mail", copied: "Copié !",
  emailSubjectReset: "Ton code de réinitialisation — My Cantonese Materials",
  emailBodyReset: "Bonjour {username},\n\nVoici ton code à usage unique pour définir un nouveau mot de passe dans My Cantonese Materials : {code}\n\nOuvre l'app, va dans Profil → Mot de passe oublié ? → J'ai un code, entre ton nom d'utilisateur, ce code et ton nouveau mot de passe. Le code est valable 48 heures et ne peut servir qu'une fois.\n\nLam",
  lastLogin: "Dernière connexion", memberSince: "Membre depuis",
  neverSignedIn: "jamais",
  adminEmailLabel: "E-mail de l'administratrice",
  adminEmailHint: "Affiché comme expéditeur dans les e-mails de réinitialisation prêts à copier. Toi seule le vois.",
  saveAdminEmail: "Enregistrer l'e-mail admin",
  backupSectionUsers: "Comptes utilisateurs",
  usersLoadFailed: "La liste des utilisateurs n'a pas pu être chargée. ",
  retryBtn: "Réessayer",
  contactBtn: "Contact",
  contactTitle: "Contacter l'administratrice",
  contactSub: "Écris à l'administratrice.",
  contactSubject: "Objet",
  contactMessage: "Ton message",
  contactSend: "Envoyer le message",
  contactSent: "Message envoyé. Merci !",
  adminTabMessages: "Messages",
  messagesTitle: "Messages de contact",
  messagesSub: "Messages envoyés par les apprenants connectés depuis le formulaire Contact, du plus récent au plus ancien. Toi seule peux les lire.",
  messagesCount: "{x} message(s), {y} non lu(s)",
  noMessagesYet: "Aucun message pour le moment. Quand un apprenant connecté écrit depuis le formulaire Contact (pied de page), il apparaît ici.",
  messageUnread: "Non lu",
  messageRead: "Lu",
  markRead: "Marquer comme lu",
  markUnread: "Marquer comme non lu",
  deleteMessage: "Supprimer",
  deleteMessageConfirm: "Supprimer ce message ? Touche encore pour confirmer.",
  messagesLoadFailed: "Les messages n'ont pas pu être chargés. ",
});
Object.assign(I18N.zh, {
  myspace: "個人檔案", myspaceTitle: "我嘅個人檔案",
  profileSubGuest: "登入就可以喺所有裝置搵返你嘅進度、XP、頭像同徽章——或者建立你嘅帳戶。訪客嘅進度只會留喺呢部機。",
  profileSubUser: "你嘅進度、XP、語言、頭像同徽章都保存喺你嘅帳戶，喺所有裝置都用到。",
  signInTitle: "登入", signInBtn: "登入",
  registerTitle: "建立帳戶", registerBtn: "建立我嘅帳戶",
  username: "用戶名", password: "密碼",
  usernameOrEmail: "用戶名或電郵",
  authInvalid: "用戶名／電郵或密碼唔啱。",
  authLocked: "失敗次數太多。請大約 {x} 分鐘後再試。",
  authSessionExpired: "你嘅登入已經過期，請重新登入。",
  authServerError: "而家登入唔到（連線或者伺服器問題）。請稍後再試。",
  authSetupCodeRequired: "第一次喺呢度登入管理員帳戶，仲需要擁有者嘅首次設定碼（或者一次性恢復碼）。喺下面輸入再登入。",
  newPassword: "新密碼", currentPassword: "現時密碼",
  confirmPassword: "確認新密碼",
  gender: "性別", genderFemale: "女", genderMale: "男",
  genderOther: "其他／唔想講",
  birthDate: "出生日期", nationality: "國籍",
  email: "電郵", requiredNote: "有 * 嘅欄位係必填。",
  passwordRule: "最少 8 個字元，要有字母同數字。",
  adminPasswordRule: "最少 10 個字元，要有字母同數字。",
  antiBot: "防機械人檢查", antiBotRefresh: "換一條問題",
  antiBotAnswer: "你嘅答案",
  antiBotLoading: "載入緊防機械人問題…",
  antiBotLoadFailed: "防機械人問題載入唔到。撳「換一條問題」再試啦。",
  forgotPassword: "忘記密碼？",
  forgotTitle: "忘記密碼？",
  forgotSub: "輸入用戶名或電郵。如果自動電郵已開啟，代碼會寄到你電郵；否則由管理員發出。",
  sendResetRequest: "送出申請",
  resetRequestSent: "已記錄。如果帳戶存在，代碼會寄出，或者由管理員發出。",
  haveResetCode: "我有代碼",
  resetWithCodeTitle: "用代碼設定新密碼",
  resetCode: "一次性代碼",
  setNewPassword: "設定新密碼",
  passwordChanged: "密碼已更改。用新密碼登入啦。",
  adminPasswordChanged: "管理員密碼已更改。管理介面已開啟。",
  signOut: "登出", signedOut: "已登出。",
  signedInAs: "以 {x} 身份登入",
  accountSettings: "帳戶設定", saveInfo: "保存我嘅資料",
  infoSaved: "資料已保存。",
  changePasswordTitle: "更改我嘅密碼",
  changePasswordBtn: "更改密碼",
  adminMustChange: "第一次管理員登入：而家揀你自己嘅管理員密碼（預設密碼會停用）。之後管理介面就會開啟。",
  adminSetupCode: "一次性設定／恢復代碼",
  adminSetupCodeHint: "首次管理員登入，或者用一次性代碼恢復。",
  importGuestProgress: "將我而家嘅訪客進度匯入呢個帳戶",
  welcomeBack: "歡迎返嚟，{x}！",
  accountCreated: "帳戶已建立。歡迎，{x}！",
  passwordsDontMatch: "兩個密碼唔一致。",
  fillRequired: "請先填晒所有必填欄位（*）。",
  ownerResetTitle: "重設管理員密碼（擁有人）",
  ownerResetSub: "新管理員密碼（唔可以用預設密碼）。",
  ownerResetBtn: "設定管理員密碼",
  adminResetNote: "恢復方法：用 admin 登入，密碼填「admin」加一次性恢復代碼。",
  adminTabUsers: "用戶", usersTitle: "已登記用戶",
  usersSub: "每個學員帳戶：個人資料、進度、管理員權限、重設代碼。刪除帳戶會連進度一齊刪除。",
  registeredUsersCount: "{x} 位已登記用戶",
  noUsersYet: "暫時未有已登記用戶。喺個人檔案頁建立嘅帳戶會出現喺呢度。",
  grantAdmin: "俾管理員權限", revokeAdmin: "取消管理員權限",
  deleteUser: "刪除帳戶",
  deleteUserConfirm: "刪除呢個帳戶同佢嘅進度？再撳一次確認。",
  issueResetCode: "手動發代碼",
  resetRequestsTitle: "密碼重設申請",
  resetRequestPending: "等緊代碼",
  resetRequestIssued: "代碼已發，等緊使用",
  dismissRequest: "忽略",
  codeIssuedTitle: "俾 {x} 嘅一次性代碼",
  codeIssuedSub: "只顯示一次，有效 48 小時。寄俾學員（下面有現成電郵可以複製）。",
  codeEmailedAuto: "已經自動用電郵寄俾學員。",
  codeNotEmailed: "未有自動寄出（{x}）：請自己寄下面現成嘅電郵，或者喺「用戶」設定自動電郵。",
  noAvatar: "唔用頭像（用首字母）",
  chooseAvatarHint: "撳一個頭像：會保存喺你帳戶，喺個人檔案、對決同訊息入面顯示。",
  emailAutoTitle: "自動寄一次性代碼電郵",
  emailAutoHint: "必須用已驗證寄件人：Brevo（一個已驗證地址，唔使域名）或者 Resend（已驗證域名，SPF/DKIM）。唔可以用虛構寄件人。",
  emailProvider: "供應商",
  emailProviderNone: "冇 — 只用手動代碼",
  emailFromName: "寄件人名稱",
  emailFrom: "已驗證嘅寄件地址",
  emailApiKey: "供應商 API 金鑰",
  emailApiKeyHint: "只寫入：加密保存，永遠唔會再顯示。留空就保留已保存嘅金鑰。",
  emailApiKeySet: "已經保存咗金鑰。",
  emailConfigSave: "保存自動電郵設定",
  emailConfigSaved: "自動電郵設定已保存。",
  emailConfigEnv: "呢個部署係用 Worker secrets 設定嘅：請喺嗰邊修改。",
  emailConfigOn: "自動電郵已開啟（{x}，由 {y} 寄出）。",
  emailConfigOff: "自動電郵未開啟：代碼要手動發。",
  emailTest: "寄一封測試電郵",
  emailTestSent: "測試電郵已寄去 {x}。睇吓收件箱（同垃圾郵件）。",
  emailTestFailed: "測試被拒絕：{x}",
  emailClearKey: "移除已保存嘅 API 金鑰",
  copyEmailText: "複製電郵", copied: "已複製！",
  emailSubjectReset: "你嘅密碼重設代碼 — My Cantonese Materials",
  emailBodyReset: "{username} 你好，\n\n呢個係你喺 My Cantonese Materials 設定新密碼嘅一次性代碼：{code}\n\n打開個 app，去個人檔案 → 忘記密碼？ → 我有代碼，輸入用戶名、呢個代碼同新密碼。代碼有效 48 小時，只可以用一次。\n\nLam",
  lastLogin: "上次登入", memberSince: "登記日期",
  neverSignedIn: "從未",
  adminEmailLabel: "管理員電郵",
  adminEmailHint: "會顯示做現成重設電郵嘅寄件人。只有你睇到。",
  saveAdminEmail: "保存管理員電郵",
  backupSectionUsers: "用戶帳戶",
  usersLoadFailed: "載入唔到用戶清單。",
  retryBtn: "再試",
  contactBtn: "聯絡",
  contactTitle: "聯絡管理員",
  contactSub: "寫俾管理員。",
  contactSubject: "主題",
  contactMessage: "你嘅訊息",
  contactSend: "送出訊息",
  contactSent: "訊息已送出，多謝！",
  adminTabMessages: "訊息",
  messagesTitle: "聯絡訊息",
  messagesSub: "已登入學員經聯絡表格送出嘅訊息，最新嘅排先。只有你睇到。",
  messagesCount: "{x} 個訊息，{y} 個未讀",
  noMessagesYet: "暫時未有訊息。已登入學員喺頁尾聯絡表格寫訊息之後，就會出現喺呢度。",
  messageUnread: "未讀",
  messageRead: "已讀",
  markRead: "標記為已讀",
  markUnread: "標記為未讀",
  deleteMessage: "刪除",
  deleteMessageConfirm: "刪除呢個訊息？再撳一次確認。",
  messagesLoadFailed: "載入唔到訊息。",
});

var lang = initial.lang || "en"; /* English by default, then the saved language */
/* The interface language is also remembered on this device, so the
   first paint is already in the right language. */
{
  try{
    var localLang=window.localStorage.getItem("cantonese-lang");
    if(localLang==="en"||localLang==="fr"||localLang==="zh") lang=localLang;
  }catch(e){}
}
function t(k,vars){ var s=(I18N[lang]&&I18N[lang][k])||I18N.en[k]||k;
  if(vars) for(var v in vars) s=s.split("{"+v+"}").join(vars[v]); return s; }
function catName(c){ var m=CATS_I18N[c]; return m?(m[lang]||m.en):c; }
function $(id){return document.getElementById(id)}
function esc(s){return (s||"").replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function fmt(n){ try{ return n.toLocaleString(lang==="fr"?"fr-FR":lang==="zh"?"zh-HK":"en-US"); }
  catch(e){ return String(n); } }
function cmpStr(a,b,loc){ try{ return String(a).localeCompare(String(b),loc); }
  catch(e){ return a<b?-1:a>b?1:0; } }
/* ================= Iconography (inline SVG, one coherent set) ================= */
var ICONS={
  play:'<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  stop:'<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
  volume:'<path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none"/><path d="M15 9.5a4 4 0 0 1 0 5M17.5 7a7.5 7.5 0 0 1 0 10"/>',
  headphones:'<path d="M4 15v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="7" rx="2"/><rect x="17" y="14" width="4" height="7" rx="2"/>',
  mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  book:'<path d="M5 4a2 2 0 0 1 2-2h13v18H7a2 2 0 0 0-2 2z"/><path d="M5 18a2 2 0 0 1 2-2h13"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/>',
  check:'<path d="m4.5 12.5 5 5L19.5 7"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  star:'<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  film:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M16 5v14M3 10h5M3 14h5M16 10h5M16 14h5"/>',
  pen:'<path d="M17 3.5a2.8 2.8 0 1 1 4 4L8 20.5 3.5 21.5 4.5 17z"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 5.2a3.5 3.5 0 0 1 0 6.3M17.8 14.8c2 .7 3.2 2.4 3.2 5.2"/>',
  camera:'<path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  languages:'<path d="M4 6h9M8.5 4v2c0 4-2.5 7.5-5 9.5M6 9.5c1.2 2.8 3.8 5.4 7 6.5M12.5 20l4.5-9 4.5 9M14.2 16.5h5.6"/>',
  tv:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m8 3 4 4 4-4"/>',
  school:'<path d="m12 4 10 5-10 5L2 9z"/><path d="M6 11.5V17c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5M22 9v6"/>',
  plane:'<path d="M10.5 13.5 3 11l1.5-1.5L11 11l4-6.5c.6-1 2.5-1 2.5.5L16 11l5 1.5c1 .3 1 2 0 2.3L16 16l-1.5 5c-.3 1-1.8 1-2 0l-1-4.5z"/>',
  calendar:'<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>',
  heart:'<path d="M12 20.5S4 15.5 4 9.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8c0 5.7-8 10.7-8 10.7z"/>',
  shield:'<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  map:'<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.8"/>',
  utensils:'<path d="M7 3v7M4.5 3v4a2.5 2.5 0 0 0 5 0V3M7 10v11M17.5 3c-2 1.5-2.8 4.5-2.8 7.5 0 2 1 3 2.8 3V21M17.5 3v18"/>',
  phone:'<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  home:'<path d="m3.5 11 8.5-7.5L20.5 11M6 9.5V21h12V9.5M10 21v-6h4v6"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m4 18 5-5 3.5 3.5L16 13l4 4"/>',
  tag:'<path d="M3.5 3.5H12l8.5 8.5-8.5 8.5L3.5 12z"/><circle cx="8" cy="8" r="1.8"/>',
  sparkles:'<path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7zM19 15.5l.8 2.2 2.2.8-2.2.8L19 21.5l-.8-2.2-2.2-.8 2.2-.8z"/>',
  gift:'<rect x="3.5" y="8" width="17" height="4"/><path d="M5.5 12v9h13v-9M12 8v13M12 8a3 3 0 1 1 3-3c0 2-3 3-3 3zM12 8a3 3 0 1 0-3-3c0 2 3 3 3 3z"/>',
  soup:'<path d="M4 12h16a8 8 0 0 1-16 0zM2.5 12h19M8 8c0-1.5 1.5-1.5 1.5-3M13 8c0-1.5 1.5-1.5 1.5-3"/>',
  building:'<rect x="5" y="3" width="14" height="18"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
  briefcase:'<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V6a3 3 0 0 1 3-3h0a3 3 0 0 1 3 3v2M3 13h18"/>',
  ferris:'<circle cx="12" cy="10" r="7.5"/><circle cx="12" cy="10" r="1.4"/><path d="M12 2.5v15M4.5 10h15M6.7 4.7l10.6 10.6M17.3 4.7 6.7 15.3M8.5 21 12 17.5 15.5 21"/>',
  mountain:'<path d="m3 20 6.5-11L14 15l2.5-3.5L21 20z"/><circle cx="17.5" cy="5.5" r="2"/>',
  music:'<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  tools:'<path d="M14.5 6.5a4 4 0 0 1 5.2-3.8l-2.6 2.6 1 2.4 2.4 1a4 4 0 0 1-5.3 4.6L7 21.5a2 2 0 0 1-2.8 0l-1.7-1.7a2 2 0 0 1 0-2.8l8.2-8.2a4 4 0 0 1 3.8-2.3z"/>',
  ship:'<path d="M4 15h16l-2 5H6zM12 15V4M12 4l5 7h-5M12 7 8 12h4"/>',
  message:'<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/>',
  moon:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  shuffle:'<path d="M3 7h4l10 10h4M3 17h4l2.5-2.5M13.5 9.5 17 6h4M18.5 3.5 21 6l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>',
  zap:'<path d="M13 2.5 4.5 13.5H11L9.5 21.5 19 10h-6.5z"/>',
  puzzle:'<path d="M9 4a2.2 2.2 0 1 1 4 0h4v5h1a2.2 2.2 0 1 1 0 4h-1v7H9v-1a2.2 2.2 0 1 0 0-4h0V9H5V4z"/>',
  flower:'<circle cx="12" cy="12" r="2.2"/><ellipse cx="12" cy="6.2" rx="2.6" ry="3.4"/><ellipse cx="17.5" cy="10.2" rx="2.6" ry="3.4" transform="rotate(72 17.5 10.2)"/><ellipse cx="15.4" cy="16.7" rx="2.6" ry="3.4" transform="rotate(144 15.4 16.7)"/><ellipse cx="8.6" cy="16.7" rx="2.6" ry="3.4" transform="rotate(216 8.6 16.7)"/><ellipse cx="6.5" cy="10.2" rx="2.6" ry="3.4" transform="rotate(288 6.5 10.2)"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  bow:'<path d="M12 12 4.5 6.5c-1.8 3.2-1.8 7.8 0 11L12 12zM12 12l7.5-5.5c1.8 3.2 1.8 7.8 0 11L12 12z"/><circle cx="12" cy="12" r="2.2"/><path d="M10.5 13.8 8.8 19M13.5 13.8l1.7 5.2"/>',
  bookmark:'<path d="M7 3.5h10a1 1 0 0 1 1 1V21l-6-4.2L6 21V4.5a1 1 0 0 1 1-1z"/>',
  prev:'<path d="M6 5v14" stroke-width="2.4"/><path d="M19 5.5v13L9.5 12z" fill="currentColor" stroke="none"/>',
  next:'<path d="M18 5v14" stroke-width="2.4"/><path d="M5 5.5v13L14.5 12z" fill="currentColor" stroke="none"/>',
  mute:'<path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke="none"/><path d="m15.5 9.5 5 5M20.5 9.5l-5 5"/>',
  external:'<path d="M14 4h6v6M20 4 11 13M9 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4"/>',
  trophy:'<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 5H4a3 3 0 0 0 3 5M17 5h3a3 3 0 0 1-3 5M12 14v4M8.5 21h7M12 18l-1.5 3h3z"/>',
  x:'<path d="m6 6 12 12M18 6 6 18" stroke-width="2.4"/>',
  medal:'<circle cx="12" cy="14" r="5"/><path d="m12 11.5 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2L8.8 13.8 11 13.5zM8.5 10 5 3h5l2 4 2-4h5l-3.5 7"/>',
  lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.4" fill="currentColor" stroke="none"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  /* Navigation set (Lam, 2027-01-01: menu iconography reworked):
     one distinct, immediately readable pictogram per tab, same
     24px grid and stroke as the rest of the set — open book
     (Lessons), flashcards (Vocabulary), pencil (Grammar),
     lantern (Culture), gamepad (Games), beamed notes (Music),
     wrench (Tools), person (Profile), shield-check (Admin).
     No duplicates, no emoji, identical in every theme. */
  openbook:'<path d="M12 6c-1.8-1.6-4.2-2.4-8-2.4v14.4c3.8 0 6.2.8 8 2.4 1.8-1.6 4.2-2.4 8-2.4V3.6c-3.8 0-6.2.8-8 2.4z"/><path d="M12 6v14.4"/>',
  flashcards:'<rect x="7" y="5" width="13" height="15" rx="2"/><path d="M4 16.5v-11A1.5 1.5 0 0 1 5.5 4H17"/><path d="M10.5 10h6M10.5 13.5h4"/>',
  pennib:'<path d="M13.8 6.2l4 4L8.5 19.5H4.5v-4z"/><path d="M15.3 4.7l1.6-1.6a2.12 2.12 0 0 1 3 3l-1.6 1.6"/><path d="M3.5 21.5h17"/>',
  lantern:'<path d="M9 2.8h6M12 2.8V5"/><ellipse cx="12" cy="11.5" rx="7" ry="6.5"/><path d="M8.6 5.9c-1.7 3.4-1.7 7.8 0 11.2M15.4 5.9c1.7 3.4 1.7 7.8 0 11.2"/><path d="M12 18v3.2M9.6 21.2h4.8"/>',
  gamepad:'<path d="M7.5 8h9a5 5 0 0 1 4.9 6l-.7 2.6a3 3 0 0 1-5.2 1.5L14.2 16H9.8l-1.3 2.1a3 3 0 0 1-5.2-1.5L2.6 14A5 5 0 0 1 7.5 8z"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="15.8" cy="11.2" r=".9" fill="currentColor" stroke="none"/><circle cx="18" cy="13.4" r=".9" fill="currentColor" stroke="none"/>',
  wrench:'<path d="M20.2 6.8a5 5 0 0 1-6.6 4.7L6 19.1a2.1 2.1 0 0 1-3-3l7.6-7.6A5 5 0 0 1 15.3 2l-2.4 2.4 1 2.4 2.4 1z"/>',
  user:'<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c.8-3.8 3.8-5.7 7.5-5.7s6.7 1.9 7.5 5.7"/>',
  alert:'<path d="M12 3.5 22 20.5H2z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.4" r=".9" fill="currentColor" stroke="none"/>'
};
/* Sober masculine themes (dark and light): decorative pictograms get
   straighter equivalents — compass instead of the flower, target
   instead of the bow, bolt instead of the sparkles (generated voice).
   data-icon keeps the original name so applyTheme can swap the glyph
   of everything already on screen when the theme changes. */
var SOBER_ICONS={flower:"compass",bow:"target",sparkles:"zap"};
function soberTheme(){
  var th=(typeof lessonPrefs!=="undefined"&&lessonPrefs&&lessonPrefs.theme)||"";
  return th==="masculine"||th==="masculine-light";
}
function icon(name,cls){
  var glyph=soberTheme()?(SOBER_ICONS[name]||name):name;
  return '<svg class="ic '+(cls||"")+'" data-icon="'+name+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[glyph]||ICONS.book)+"</svg>";
}
/* Lyrics labels for the rebuilt lyrics module (lyrics-module.ts):
   every string comes from the interface language, so the public
   display and the admin editor stay in EN / FR / 中文 like the
   rest of the app. */
function lyricsLabels(){
  return {
    lyrics:t("lyrics"), lyricsNone:t("lyricsNone"),
    lyricsLoading:t("lyricsLoading"),
    lyricsLoadFailed:t("lyricsLoadFailed"),
    lyricsPreparing:t("lyricsPreparing"), retry:t("retryBtn"),
    showJyut:t("showJyut"), showChars:t("showLyricsChars"),
    copyLyrics:t("lyricsCopy"), showTrans:t("showTrans"),
    lyricsVocab:t("lyricsVocab"), teacherNote:t("teacherNote"),
    lowConfidence:t("lyricsLowConfidence"),
    confidence:function(n){ return t("lyricsConfidence",{n:n}); },
    regionLabel:regionLabel,
    showRegion:!!moduleSettings.teacherRegion.enabled,
    showLowConfidence:!!moduleSettings.improved.showLowConfidence,
    bingSearch:t("lyricsAdminBingSearch"),
    addLyrics:t("lyricsAdminAdd"), editLyrics:t("lyricsAdminEdit"),
    saveLyrics:t("lyricsAdminSave"),
    deleteLyrics:t("lyricsAdminDelete"),
    confirmDelete:t("confirmDelete"), cancel:t("cancel"),
    placeholder:t("lyricsAdminPlaceholder"),
    emptyText:t("lyricsAdminEmptyText"),
    existingLoaded:t("lyricsExistingLoaded"),
    regenerate:t("lyricsRegenerate"),
    regenerated:t("lyricsRegenerated"),
    editorLang:t("lyricsEditorLang"),
    editorDetails:t("lyricsEditorDetails"),
    transcription:t("lyricsEditTranscription"),
    translation:t("lyricsEditTranslation"),
    note:t("lyricsEditNote"), noteRegion:t("lyricsNoteRegion"),
    editVocab:t("lyricsEditVocab"), addVocab:t("lyricsAddVocab"),
    removeVocab:t("lyricsRemoveVocab"),
    annotating:t("lyricsAdminAnnotating"),
    regenProgress:function(done,total,stage){
      return t("lyricsRegenProgress",{done:done,total:total,stage:stage});
    },
    regenStageOffline:t("lyricsRegenStageOffline"),
    regenStageTranslation:t("lyricsRegenStageTranslation"),
    regenCancel:t("lyricsRegenCancel"),
    regenCancelled:t("lyricsRegenCancelled"),
    regenPartial:function(n){ return t("lyricsRegenPartial",{n:n}); },
    saved:t("lyricsAdminSaved"),
    savedIncomplete:t("lyricsAdminNoAnnotation"),
    deleted:t("lyricsAdminDeleted"),
    searchIcon:icon("search")
  };
}
/* While a song has no lyrics yet, offer a Bing search by
   artist + title (plus 歌詞/lyrics) so the text can be found and
   pasted in. Opens Bing in a new tab; nothing is fetched or
   displayed inside the app. */
function bingLyricsBtn(title,artist,cls){
  return bingLyricsButtonHTML(title,artist,cls,lyricsLabels());
}
/* Hero illustrations have a sober masculine version (slate / steel
   blue / teal flat illustration); the img carries both sources so
   applyTheme can swap it in place when the theme changes. */
function themedImgAttrs(normal,sober){
  return 'src="'+(soberTheme()?sober:normal)+'" data-normal-src="'+normal+'" data-sober-src="'+sober+'"';
}
/* One thematic icon + colour per lesson, in lesson order. */
var LESSON_ICONS=["tag","sun","film","pen","users","camera","languages","tv","school","plane","clock","globe",
  "heart","map","utensils","phone","languages","home","image","users",
  "tag","sparkles","image","calendar","film","phone","gift","phone","soup","sparkles",
  "building","map","briefcase","ferris","mountain","music","utensils","ship","plane","message","building"];
var ICON_TONES=["jade","coral","gold","sky","plum"];
function lessonIcon(i){
  return '<span class="licon tone-'+ICON_TONES[i%ICON_TONES.length]+'">'+icon(LESSON_ICONS[i]||"book")+"</span>";
}
/* Learner-space avatar: one of the 16 proposed portraits, saved
   in the preferences. */
function avatarHTML(name,avatar,cls){
  if(typeof avatar==="number"&&avatar>=0&&AVATARS[avatar])
    return '<img class="avatar-img '+(cls||"")+'" src="'+AVATARS[avatar]
      +'" alt="" width="256" height="256" loading="lazy" decoding="async">';
  return '<span class="avatar-initial '+(cls||"")+'" aria-hidden="true">'
    +esc((name||"?").trim().charAt(0).toUpperCase()||"?")+"</span>";
}
/* Avatar selection (Lam, 2027-01-01: "Il manque fonctionnalité
   sélection Avatar"): the same picker at registration and in the
   Profile, 16 portraits plus "no avatar" (initial). The choice is
   persisted per account (profiles.avatar; admin: saved prefs) and
   shown in Profile, duels and Admin messages. dataAttr names the
   buttons for the binding context (register form vs profile). */
function avatarPickerHTML(selected,dataAttr){
  var none='<button type="button" class="avatar-choice avatar-none" '
    +dataAttr+'="-1" aria-pressed="'+(selected<0)+'" aria-label="'
    +esc(t("noAvatar"))+'" title="'+esc(t("noAvatar"))+'">'
    +'<span class="avatar-initial avatar-none-initial" aria-hidden="true">?</span></button>';
  return '<div class="avatar-picker"><p class="avatar-picker-title">'
    +esc(t("chooseAvatar"))+'</p><p class="form-note">'
    +esc(t("chooseAvatarHint"))+'</p>'
    +'<div class="avatar-grid" role="group" aria-label="'
    +esc(t("chooseAvatar"))+'">'+none
    +AVATARS.map(function(src,i){
      return '<button type="button" class="avatar-choice" '+dataAttr+'="'+i
        +'" aria-pressed="'+(selected===i)+'" aria-label="'
        +esc(t("avatarAlt",{n:i+1}))+'"><img src="'+src+'" alt="" width="256" height="256" loading="lazy" decoding="async"></button>';
    }).join("")+"</div></div>";
}
/* Kawaii lesson illustration: one scene per lesson, depicting that
   lesson's own dialogue (see lesson-images.ts). Admin-added lessons
   beyond the built-in 41 use the generic study illustration. */
function lessonIllustrationHTML(i){
  var ic=LESSON_ICONS[i]||"book";
  var src=LESSON_IMAGES[i]||LESSON_IMAGE_FALLBACK;
  var soberSrc=LESSON_IMAGES_SOBER[i]||LESSON_IMAGE_FALLBACK_SOBER;
  var alt=LESSONS[i]&&LESSONS[i].e?esc(LESSONS[i].e):"";
  return '<figure class="lesson-illustration"><img '+themedImgAttrs(src,soberSrc)+' alt="'+alt+'" loading="lazy">'
    +'<span class="ill-medallion tone-'+ICON_TONES[i%ICON_TONES.length]+'" aria-hidden="true">'+icon(ic)
    +'<span class="ill-accent">'+icon("bow")+"</span></span></figure>";
}
var toastTimer=null;
function toast(msg){ var el=$("toast"); el.textContent=msg; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer=setTimeout(function(){el.classList.remove("show")},2600); }
/* ================= Content translation (FR / 中文) =================
   English course content (vocabulary glosses, lesson titles, grammar
   notes, game answers) is marked with data-tr="<english>". Every
   lesson translation is hard-coded in lesson-translations.ts (all
   858 dialogue/narration lines in EN/FR/中文 plus the FR/中文 course
   strings) and preloaded below before the first render, so lessons
   display instantly with no cache download and no background warming.
   Only strings/lines outside that snapshot (administrator-added or
   edited content) still go to the server: visible strings through a
   small priority queue (batches of 40, at most 3 in flight), lesson
   lines through translateSentences. Failures back off instead of
   retrying on every DOM change. English stays the default and needs
   no content translation. */
var trCache={}, trPending={}, trFailed={}, trTimer=null;
var trCacheLoaded={fr:true,zh:true}, trQueue=[], trInFlight=0;
/* Sentence-by-sentence lesson translations (see renderLineTranslations);
   declared here so the hard-coded preload can fill it. */
var lineTransCache={};
["fr","zh"].forEach(function(forLang){
  CONTENT_TRANSLATIONS[forLang].forEach(function(pair){
    trCache[forLang+"|"+pair[0]]=pair[1];
  });
});
["en","fr","zh"].forEach(function(forLang){
  SENTENCE_TRANSLATIONS[forLang].forEach(function(e){
    lineTransCache[forLang+"|"+e[0]+"|"+e[1]]={text:e[2],note:e[3]};
  });
});
function trKey(text){ return lang+"|"+text; }
function setTranslationStatus(text){
  var el=document.getElementById("translation-status");
  if(!el) return;
  if(text){ el.textContent=text; el.hidden=false; }
  else el.hidden=true;
}
function applyContentTranslations(){
  if(lang==="en"){
    /* Back to the source language: no fallback note anywhere. */
    document.querySelectorAll("[data-tr-fallback]").forEach(function(el){
      delete el.dataset.trFallback; delete el.dataset.trFallbackLabel;
      el.removeAttribute("title");
    });
    return;
  }
  var els=[].slice.call(document.querySelectorAll("[data-tr]")).filter(function(el){
    return el.dataset.trLang!==lang && !el.closest("[hidden]");
  });
  if(!els.length) return;
  var wanted={};
  els.forEach(function(el){
    var src=el.dataset.tr;
    var hit=trCache[trKey(src)];
    if(hit!==undefined){
      el.textContent=hit; el.dataset.trLang=lang;
      delete el.dataset.trFallback; delete el.dataset.trFallbackLabel;
      el.removeAttribute("title");
    } else if(src.trim()){
      wanted[src]=1;
      /* Fallback (orchestrator spec): while no FR / zh-CN version
         exists, the English source stays on screen. Once the
         translation attempt has failed (or returned the source
         unchanged), a discreet note says so \u2014 never a blank,
         never a silent English string. While a request is still
         in flight there is no note yet, to avoid flicker. */
      if(trFailed[trKey(src)] && !trPending[trKey(src)]){
        el.dataset.trFallback="1";
        el.dataset.trFallbackLabel=t("translationUnavailable");
        el.title=t("translationUnavailable");
      }
    }
  });
  var now=Date.now();
  Object.keys(wanted).forEach(function(tx){
    var key=trKey(tx);
    if(trPending[key]) return;
    if(trFailed[key] && now-trFailed[key]<60000) return;
    trPending[key]=1;
    trQueue.push({lang:lang,text:tx});
  });
  pumpTranslationQueue();
}
function pumpTranslationQueue(){
  while(trInFlight<3 && trQueue.length){
    var forLang=trQueue[0].lang;
    var chunk=[];
    trQueue=trQueue.filter(function(item){
      if(item.lang===forLang && chunk.length<40){ chunk.push(item.text); return false; }
      return true;
    });
    trInFlight++;
    (function(chunk,forLang){
      translateTexts(forLang,chunk).then(function(out){
        chunk.forEach(function(tx,j){
          delete trPending[forLang+"|"+tx];
          if(typeof out[j]==="string"&&out[j]&&out[j]!==tx)
            trCache[forLang+"|"+tx]=out[j];
          else if(out[j]===tx) trFailed[forLang+"|"+tx]=Date.now();
        });
      }).catch(function(){
        chunk.forEach(function(tx){
          delete trPending[forLang+"|"+tx];
          trFailed[forLang+"|"+tx]=Date.now();
        });
      }).then(function(){
        trInFlight--;
        if(lang===forLang) applyContentTranslations();
        pumpTranslationQueue();
      });
    })(chunk,forLang);
  }
}
/* All built-in lesson translations are hard-coded and preloaded
   above, so there is nothing to download or warm at startup.
   ensureTranslations only applies them to what is on screen (and
   refreshes the multilingual search index); anything missing —
   administrator-added or edited content — is translated on demand
   through the server (priority queue / translateSentences). */
function ensureTranslations(){
  ensureSearchTranslations();
  applyContentTranslations();
}
function scheduleContentTranslations(){
  clearTimeout(trTimer);
  trTimer=setTimeout(applyContentTranslations,60);
}
try{
  if(typeof window.MutationObserver==="function"&&document.body){
    new MutationObserver(scheduleContentTranslations)
      .observe(document.body,{childList:true,subtree:true});
  }
}catch(e){ /* content translation still runs on demand after renders */ }


/* ================= Progress & XP (session) ================= */
var progress = initial.progress || {done:{}, visited:{}, linesHeard:{}, lastLesson:-1};
if(!progress.done) progress.done={}; if(!progress.visited) progress.visited={};
if(!progress.linesHeard) progress.linesHeard={}; if(typeof progress.lastLesson!=="number") progress.lastLesson=-1;
var xp = initial.xp || 0;
var gameResults = initial.gameResults || {};
/* Marked words + learning lists (saved per learner with the rest). */
var learning = initial.learning || {marked:{},lists:[]};
if(!learning.marked) learning.marked={};
if(!Array.isArray(learning.lists)) learning.lists=[];
function persist(){
  try{ window.localStorage.setItem("cantonese-lang",lang); }catch(e){}
  saveSnapshot({lang:lang, xp:xp, progress:progress, lessonPrefs:lessonPrefs, gameResults:gameResults, srs:srs, learning:learning});
}
function wordKey(e){ return e.chars+"|"+(e.jyut||""); }
function isMarked(e){ return !!learning.marked[wordKey(e)]; }
function toggleMarked(e){
  var k=wordKey(e);
  if(learning.marked[k]){ delete learning.marked[k]; persist(); return false; }
  learning.marked[k]=Date.now(); persist(); return true;
}
function markedCount(){ return Object.keys(learning.marked).length; }
/* ================= Spaced repetition (games) =================
   Leitner-style scheduling, saved per learner space
   with the rest of the progress. Every word / grammar item answered
   in a game gets a box: a correct answer moves it up and stretches
   the interval before it is due again (10 min → 1 d → 3 d → 7 d →
   16 d → 35 d); a mistake drops it back to the first box, due again
   in 10 minutes, and the item is re-asked a few questions later in
   the same round. Question selection is weighted: due items first,
   then unseen ones, then not-yet-due ones (rarely). */
var srs = initial.srs || {};
var SRS_INTERVALS=[10*60e3,86400e3,3*86400e3,7*86400e3,16*86400e3,35*86400e3];
function srsWordKey(e){ return "w:"+e.chars+"|"+(e.jyut||""); }
function srsRecord(key,ok){
  if(!key) return;
  var now=Date.now(), r=srs[key]||{box:0,due:0,seen:0,correct:0,wrong:0,lastAt:0};
  r.seen++; r.lastAt=now;
  if(ok){
    r.correct++;
    r.box=Math.min(SRS_INTERVALS.length-1,r.box+1);
  } else {
    r.wrong++;
    r.box=0;
  }
  r.due=now+SRS_INTERVALS[r.box];
  srs[key]=r;
  persist();
}
function srsIsDue(key){
  var r=srs[key];
  return !!r&&r.due<=Date.now();
}
function srsWeight(key){
  var r=srs[key], now=Date.now();
  if(!r) return 40; /* unseen: learn something new */
  if(r.due<=now) return 120+Math.min(80,(now-r.due)/86400e3*10);
  var days=(r.due-now)/86400e3;
  return Math.max(1,12-days*2); /* not yet due: rarely */
}
function srsPick(pool,keyFn,excludeKey){
  var total=0,weights=pool.map(function(item){
    var w=srsWeight(keyFn(item));
    if(excludeKey&&keyFn(item)===excludeKey) w*=0.02;
    total+=w; return w;
  });
  var roll=Math.random()*total;
  for(var i=0;i<pool.length;i++){
    roll-=weights[i];
    if(roll<=0) return pool[i];
  }
  return pool[pool.length-1];
}
function srsPickMany(pool,keyFn,n){
  var rest=pool.slice(),out=[];
  while(rest.length&&out.length<n){
    var item=srsPick(rest,keyFn,null);
    out.push(item);
    rest.splice(rest.indexOf(item),1);
  }
  return out;
}
function srsDueWordCount(){
  var now=Date.now(),n=0;
  ENTRIES.forEach(function(e){
    var r=srs[srsWordKey(e)];
    if(r&&r.due<=now) n++;
  });
  return n;
}
function srsDueBadgeHTML(key){
  return srsIsDue(key)
    ? '<span class="tag srs-due" title="'+esc(t("srsDueTitle"))+'">'
      +icon("clock")+esc(t("srsDue"))+"</span>"
    : "";
}

function recordGame(kind, score, total){ var r=gameResults[kind]||{plays:0,best:0,last:0,total:total,lastAt:null};
  r.plays++; r.last=score; r.total=total; if(score>r.best) r.best=score;
  r.lastAt=new Date().toISOString(); gameResults[kind]=r; persist(); }
function bestLabel(kind){ var r=gameResults[kind]; if(!r||!r.plays) return "";
  return " · ★ "+t("bestScore")+": "+r.best+"/"+r.total+" ("+r.plays+"×)"; }
function level(){ return Math.floor(xp/200)+1; }
function addXP(n){ var before=level(); xp+=n; renderXP(); persist();
  if(level()>before) toast(t("toastLevel",{n:level()})); }
function renderXP(){ $("xpbox").innerHTML=icon("star")+" "+fmt(xp)+" "+esc(t("xp"))+" · Lv "+level(); }
function lessonLineCount(i){ var n=0; LESSONS[i].b.forEach(function(b){ if(b[0]==="s") n+=b[1].length; }); return n; }
function lessonVocabCount(i){ var n=0; LESSONS[i].b.forEach(function(b){ if(b[0]==="c") n+=b[2].length; }); return n; }
function sectionTiming(b){
  if(!b[2]) return null;
  var f=b[3]||String(b[2]).split("/").pop();
  return AUDIO_TIMINGS[f]||null;
}
/* A section has usable original audio when it carries a recording that
   actually matches its script; every other section is read by a
   generated voice. A lesson can have both. */
function sectionHasOriginal(b){
  if(!b || b[0]!=="s" || !b[2]) return false;
  var timing=sectionTiming(b);
  return !timing || !timing.mismatch;
}
function lessonHasAudio(i){
  return LESSONS[i].b.some(sectionHasOriginal);
}
function lessonHasGenerated(i){
  return LESSONS[i].b.some(function(b){ return b[0]==="s" && !sectionHasOriginal(b); });
}
function audioBadgesHTML(i,short){
  var html="";
  if(lessonHasAudio(i))
    html+='<span class="audio-badge original">'+icon("headphones")
      +esc(short?t("audioOriginalShort"):t("originalAudio"))+"</span>";
  if(lessonHasGenerated(i) || !lessonHasAudio(i))
    html+='<span class="audio-badge generated">'+icon("sparkles")
      +esc(short?t("audioGeneratedShort"):t("voiceAudio"))+"</span>";
  return html;
}
/* Clear, visible legend explaining the two audio sources, shown on the
   lessons home and inside every lesson. */
function lessonPct(i){ if(progress.done[i]) return 100;
  var total=lessonLineCount(i), heard=Object.keys(progress.linesHeard[i]||{}).length;
  return total?Math.min(90,Math.round(heard/total*100)):0; }
function doneCount(){
  return Object.keys(progress.done).filter(function(i){ return visibleLesson(+i); }).length;
}

/* ================= Speech ================= */
var SUP={"¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6"};
function cleanForSpeech(s){
  return (s||"").replace(/\([^)]*\)/g," ").replace(/（[^）]*）/g," ")
    .replace(/\{[^}]*\}/g," ").replace(/\[[^\]]*\]/g," ")
    .replace(/…|\.\.\./g," ").replace(/\s+/g," ").trim();
}
function allVoices(){
  var vs=[];
  try{
    if(!window.speechSynthesis||typeof speechSynthesis.getVoices!=="function") return [];
    vs=speechSynthesis.getVoices()||[];
  }catch(e){ return []; }
  if(!Array.isArray(vs)) vs=[].slice.call(vs||[]);
  return vs;
}
function isCantoneseVoice(v){ return /zh[-_]HK|yue/i.test(v.lang||""); }
function cantoVoices(){
  var vs=allVoices();
  var hk=vs.filter(isCantoneseVoice);
  if(hk.length) return hk;
  var tw=vs.filter(function(v){return /zh[-_]TW/i.test(v.lang||"")});
  if(tw.length) return tw;
  return vs.filter(function(v){return /^zh/i.test(v.lang||"")});
}
/* Gender of a device voice from its name, across the engines learners
   actually have: Apple (Sin-ji, Ting-Ting, Yu-Shu…), Microsoft/Edge
   (Tracy, Danny, Xiaoxiao, Yunxi…), Google/Android and Samsung
   ("… female", "#female_1", "femme", 女聲/男聲, 女性/男性…). Female is
   tested first because "female" contains "male". */
var FEMALE_VOICE=/female|woman|girl|femme|weiblich|mujer|sin-?ji|tracy|mei-?jia|mei-?ling|hsiao-?chen|hsiao-?yu|xiaoxiao|xiaoyi|xiaohan|xiaomeng|xiaomo|xiaoxuan|xiaoyan|xiaoyou|xiaozhen|ting-?ting|hiu-?maan|hiu-?gaai|hiujin|女聲|女声|女性|粵語.*女|廣東話.*女/i;
var MALE_VOICE=/male|homme|männlich|hombre|danny|yu-?shu|li-?mu|yunyang|yunxi|yunjian|yunfeng|yunhao|kangkang|wan-?lung|男聲|男声|男性|粵語.*男|廣東話.*男/i;
function voiceGender(v){
  var n=(v.name||"")+" "+(v.voiceURI||"");
  if(FEMALE_VOICE.test(n)) return "f";
  if(MALE_VOICE.test(n)) return "m";
  return "";
}
function voiceScore(v,gender){
  var s=0, n=(v.name||"").toLowerCase();
  if(isCantoneseVoice(v)) s+=60;
  else if(/zh[-_]TW/i.test(v.lang||"")) s+=25;
  else if(/^zh/i.test(v.lang||"")) s+=12;
  if(/natural|neural|online|premium|enhanced|siri/.test(n)) s+=35;
  if(/google/.test(n)) s+=18;
  if(/microsoft/.test(n)) s+=28;
  if(/microsoft/.test(n)&&/natural|neural|online/.test(n)) s+=30;
  if(/hiu-?maan|hiu-?gaai|wan-?lung/.test(n)) s+=40;
  if(v.localService) s+=2;
  if(v.default) s+=1;
  var g=voiceGender(v);
  if(gender&&g===gender) s+=60;
  if(gender&&g&&g!==gender) s-=120;
  return s;
}
function sortedVoices(gender){
  return cantoVoices().slice().sort(function(a,b){
    return voiceScore(b,gender)-voiceScore(a,gender)
      || String(a.name).localeCompare(String(b.name));
  });
}
/* Pick the voice for a character:
   1. a voice whose known gender matches the character;
   2. otherwise, when the device offers several Cantonese voices of
      unknown gender, feminine and masculine characters get *different*
      voices (never the same one), deterministically;
   3. otherwise the single available voice, told apart by pitch/pace. */
function pickVoice(gender,variant){
  var vs=sortedVoices(gender);
  if(!vs.length) return null;
  if(gender){
    var matching=vs.filter(function(v){return voiceGender(v)===gender});
    if(matching.length) return matching[(variant||0)%matching.length];
    var unknown=vs.filter(function(v){return !voiceGender(v)});
    if(unknown.length>1){
      var base=gender==="f"?0:1;
      return unknown[(base+(variant||0)*2)%unknown.length];
    }
    if(unknown.length===1) return unknown[0];
    /* Only opposite-gender voices exist: use the best of them and let
       pitch/pace carry the character's gender. */
    return vs[(variant||0)%vs.length];
  }
  return vs[(variant||0)%vs.length];
}
function voiceChoiceFor(gender,variant){
  var voice=pickVoice(gender,variant);
  var matched=!!(voice&&gender&&voiceGender(voice)===gender);
  var pitch, rateFactor=1;
  if(matched){
    pitch=(gender==="f"?[1.03,0.98,1.1]:[0.95,1.01,0.89])[(variant||0)%3];
  } else if(gender==="f"){
    /* No feminine voice on this device: raise pitch clearly and speak a
       touch faster so female characters are unmistakably feminine. */
    pitch=[1.32,1.24,1.4][(variant||0)%3]; rateFactor=1.04;
  } else if(gender==="m"){
    pitch=[0.72,0.8,0.66][(variant||0)%3]; rateFactor=0.96;
  } else {
    pitch=[1,0.92,1.08][(variant||0)%3];
  }
  return {voice:voice,pitch:pitch,rateFactor:rateFactor,matched:matched};
}
function voicePitch(gender,variant,hasGenderedVoice){
  return voiceChoiceFor(gender,variant).pitch;
}
var voiceWarned=false, speechToken=0;
var cloudAudio=null, cloudAudioCache={}, cloudWarned=false;
function stopSpeech(){
  speechToken++;
  try{
    if(window.speechSynthesis&&typeof speechSynthesis.cancel==="function")
      speechSynthesis.cancel();
  }catch(e){ /* speech is optional; playback state is already reset */ }
  if(cloudAudio){
    try{ cloudAudio.pause(); cloudAudio.removeAttribute("src"); cloudAudio.load(); }catch(e){}
    cloudAudio=null;
  }
}
/* Generated voice, cloud first when the admin configured Microsoft
   Azure Speech or AWS Polly; otherwise the best Cantonese voice on
   this device (Microsoft natural voices preferred when offered). */
function speak(text,opts){
  opts=opts||{};
  var clean=speechTextFor(text);
  if(!clean){ if(opts.onend) opts.onend(); return null; }
  var gender=opts.gender||"", variant=opts.variant||0;
  var rate=(opts.rate||(typeof lessonPrefs!=="undefined"&&lessonPrefs?lessonPrefs.speed:1));
  rate=Math.min(1.8,Math.max(0.4,rate));
  if(voiceStatus.configured){
    var token=++speechToken;
    var cacheKey=voiceStatus.provider+"|"+gender+"|"+variant+"|"+clean;
    var playUrl=function(url){
      if(token!==speechToken) return;
      var audio=new Audio(url);
      cloudAudio=audio;
      /* AWS Polly has no masculine Cantonese voice: Hiujin lowered. */
      var factor=1;
      if(voiceStatus.provider==="aws"&&gender==="m"){
        factor=0.84;
        try{ audio.preservesPitch=false; audio.webkitPreservesPitch=false; }catch(e){}
      }
      audio.playbackRate=Math.min(1.8,Math.max(0.4,rate*factor));
      var done=false;
      var finish=function(){
        if(done||token!==speechToken) return; done=true;
        if(cloudAudio===audio) cloudAudio=null;
        if(opts.onend) opts.onend();
      };
      audio.onended=finish;
      audio.onerror=function(){
        if(token!==speechToken) return;
        if(cloudAudio===audio) cloudAudio=null;
        delete cloudAudioCache[cacheKey];
        speakDevice(clean,opts,gender,variant,rate);
      };
      var promise=audio.play();
      if(promise&&promise.catch) promise.catch(function(){ finish(); });
    };
    if(cloudAudioCache[cacheKey]){ playUrl(cloudAudioCache[cacheKey]); return true; }
    var synthesizeNow=function(){
    services.synthesizeSpeech(clean,gender,variant,"","").then(function(res){
      if(token!==speechToken) return;
      if(res&&res.ok&&res.url){
        cloudAudioCache[cacheKey]=res.url;
        playUrl(res.url);
      } else {
        if(res&&res.reason==="not_configured"){
          voiceStatus={configured:false,provider:"none",femaleVoice:"",maleVoice:""};
        } else if(!cloudWarned){ cloudWarned=true; toast(t("voiceCloudFailed")); }
        speakDevice(clean,opts,gender,variant,rate);
      }
    }).catch(function(){
      if(token!==speechToken) return;
      if(!cloudWarned){ cloudWarned=true; toast(t("voiceCloudFailed")); }
      speakDevice(clean,opts,gender,variant,rate);
    });
    };
    /* Preloaded on this device (lessons / vocabulary / games):
       play from Cache Storage instantly, no server round-trip. */
    preloadedAudioUrl(cacheKey).then(function(url){
      if(token!==speechToken) return;
      if(url) playUrl(url);
      else synthesizeNow();
    }).catch(synthesizeNow);
    return true;
  }
  return speakDevice(clean,opts,gender,variant,rate);
}
function speakDevice(clean,opts,gender,variant,rate){
  if(!window.speechSynthesis||typeof speechSynthesis.speak!=="function"
      ||typeof window.SpeechSynthesisUtterance!=="function"){
    if(opts.onend) opts.onend(); return null;
  }
  var voiceChoice=voiceChoiceFor(gender,variant);
  var voice=voiceChoice.voice;
  if(!voice&&!voiceWarned){ voiceWarned=true; toast(t("voiceMissing")); }
  rate=Math.min(1.8,Math.max(0.4,rate*voiceChoice.rateFactor));
  var basePitch=opts.pitch||voiceChoice.pitch;
  /* Sentence by sentence: natural intonation reset and a short breath
     between sentences instead of one flat run-on utterance. */
  var sentences=clean.match(/[^。？！；]+[。？！；]?/g)||[clean];
  var token=++speechToken, idx=0;
  function nextSentence(){
    if(token!==speechToken) return;
    if(idx>=sentences.length){ if(opts.onend) opts.onend(); return; }
    var s=sentences[idx].trim(); idx++;
    if(!s){ nextSentence(); return; }
    var u=new SpeechSynthesisUtterance(s);
    if(voice) u.voice=voice;
    u.lang=(voice&&voice.lang)||"zh-HK";
    u.rate=rate;
    u.pitch=Math.min(1.6,Math.max(0.5,basePitch+(/[？?]$/.test(s)?0.05:/[！!]$/.test(s)?0.03:0)));
    var done=false;
    function finish(){
      if(done||token!==speechToken) return; done=true;
      if(idx<sentences.length) setTimeout(nextSentence,170);
      else if(opts.onend) opts.onend();
    }
    u.onend=finish;
    u.onerror=function(ev){
      if(ev&&(ev.error==="interrupted"||ev.error==="canceled")) return;
      finish();
    };
    try{ speechSynthesis.speak(u); }catch(e){ finish(); }
  }
  nextSentence();
  return true;
}
function speakWord(text,opts){
  stopSpeech();
  speak(text,Object.assign({gender:"",variant:0},opts||{}));
}
/* ================= Audio generation / preload =================
   Lam (2026-12-30): "Audios à générer / préchargement leçons,
   vocabulaires, jeux". Generated-voice audios are generated in
   batches on the server (cached there as blobs, billed once) and
   downloaded into this device's Cache Storage, so lesson lines,
   vocabulary words and game words/sentences then play instantly.
   Original lesson recordings preload the same way. The admin can
   run a full generation per scope (Settings); opening a lesson,
   vocabulary results or a game also preloads its audios quietly in
   the background. Progress is remembered on this device, so a
   stopped run resumes where it left off. Without a configured
   Microsoft/AWS voice only original recordings can preload — the
   device voice cannot be pre-generated, and the UI says so. */
function speechTextFor(text){
  var clean=cleanForSpeech(text)
    .replace(/\s*([，。？！；：、,.?!;:])\s*/g,"$1")
    .replace(/([。？！]){2,}/g,"$1");
  if(clean&&!/[。？！…]$/.test(clean)) clean+="。";
  return clean;
}
function speechCacheKey(text,gender,variant){
  return (voiceStatus.provider||"none")+"|"+(gender||"")+"|"+(variant||0)
    +"|"+speechTextFor(text);
}
var AUDIO_CACHE_NAME="cantonese-audio-v1";
function audioCacheRequest(key){
  return "https://cantonese-audio.local/"+encodeURIComponent(key);
}
function downloadAudioToCache(key,url){
  if(!window.caches||!window.fetch) return Promise.resolve(false);
  return window.caches.open(AUDIO_CACHE_NAME).then(function(cache){
    return window.fetch(url).then(function(res){
      if(!res||!res.ok) return false;
      return cache.put(audioCacheRequest(key),res.clone()).then(function(){ return true; });
    });
  }).catch(function(){ return false; });
}
function preloadedAudioUrl(key){
  if(cloudAudioCache[key]) return Promise.resolve(cloudAudioCache[key]);
  if(!window.caches) return Promise.resolve("");
  return window.caches.open(AUDIO_CACHE_NAME).then(function(cache){
    return cache.match(audioCacheRequest(key));
  }).then(function(res){
    if(!res) return "";
    return res.blob().then(function(blob){
      var url=URL.createObjectURL(blob);
      cloudAudioCache[key]=url;
      return url;
    });
  }).catch(function(){ return ""; });
}
var audioDoneKeys={};
try{
  var savedAudioDone=JSON.parse(window.localStorage.getItem("cantonese-audio-preloaded-v1")||"{}");
  if(savedAudioDone&&typeof savedAudioDone==="object") audioDoneKeys=savedAudioDone;
}catch(e){ audioDoneKeys={}; }
var audioDoneSaveTimer=null;
function markAudioDone(key){
  audioDoneKeys[key]=1;
  if(audioDoneSaveTimer) return;
  audioDoneSaveTimer=setTimeout(function(){
    audioDoneSaveTimer=null;
    try{
      window.localStorage.setItem("cantonese-audio-preloaded-v1",
        JSON.stringify(audioDoneKeys));
    }catch(e){}
  },600);
}
function speechPreloadItem(text,gender,variant,label){
  var clean=speechTextFor(text);
  if(!clean||!/[\u3400-\u9fff]/.test(clean)) return null;
  return {kind:"speech",key:speechCacheKey(clean,gender,variant),
    text:clean,gender:gender||"",variant:variant||0,label:label||clean,
    jyutping:"",ipa:""};
}
function filePreloadItem(url,label){
  if(!url) return null;
  return {kind:"file",key:"file|"+url,url:url,label:label||url};
}
function collectLessonAudioItems(i){
  var items=[],seen={};
  function push(item){
    if(item&&!seen[item.key]){ seen[item.key]=1; items.push(item); }
  }
  var previousLesson=(typeof currentLesson!=="undefined"?currentLesson:-1);
  currentLesson=i;
  try{
    var secIdx=-1;
    (LESSONS[i]?LESSONS[i].b:[]).forEach(function(b){
      if(b[0]!=="s") return;
      secIdx++;
      if(b[2]) push(filePreloadItem(b[2],LESSONS[i].t));
      (b[1]||[]).forEach(function(row){
        var voiceChoice=speakerVoice(secIdx,row[0]);
        push(speechPreloadItem(row[1],voiceChoice.gender,voiceChoice.variant,LESSONS[i].t));
      });
    });
  }catch(e){ /* collection is best-effort; playback still works live */ }
  currentLesson=previousLesson;
  return items;
}
function collectAudioItems(scope){
  var items=[],seen={};
  function pushAll(list){
    (list||[]).forEach(function(item){
      if(item&&!seen[item.key]){ seen[item.key]=1; items.push(item); }
    });
  }
  if(scope==="lessons"||scope==="all")
    visibleLessons().forEach(function(i){ pushAll(collectLessonAudioItems(i)); });
  if(scope==="vocab"||scope==="games"||scope==="all")
    ENTRIES.forEach(function(e){
      pushAll([speechPreloadItem(e.chars,"",0,e.chars,e.jyut)]);
    });
  if(scope==="games"||scope==="all"){
    /* Grammar games speak dialogue lines/clauses with the neutral
       voice (speakWord), on top of the vocabulary words above. */
    visibleLessons().forEach(function(i){
      (LESSONS[i]?LESSONS[i].b:[]).forEach(function(b){
        if(b[0]!=="s") return;
        (b[1]||[]).forEach(function(row){
          pushAll([speechPreloadItem(row[1],"",0,row[1])]);
        });
      });
    });
  }
  return items;
}
function audioItemsEstimate(items){
  var chars=0;
  items.forEach(function(item){ if(item.kind==="speech") chars+=item.text.length; });
  return {count:items.length,chars:chars};
}
var audioPreload={queue:[],running:false,paused:false,cancelled:false,
  total:0,done:0,failed:0,scope:"",background:false,lastReason:"",
  onUpdate:null};
function audioPreloadNotify(){
  if(audioPreload.onUpdate){
    try{ audioPreload.onUpdate(); }catch(e){}
  }
}
function runAudioPreloadQueue(){
  if(audioPreload.running) return;
  audioPreload.running=true;
  function step(){
    if(audioPreload.cancelled||audioPreload.paused||!audioPreload.queue.length){
      audioPreload.running=false;
      audioPreloadNotify();
      return;
    }
    var first=audioPreload.queue[0];
    if(first.kind==="file"){
      audioPreload.queue.shift();
      var finishFile=function(ok){
        if(ok){ markAudioDone(first.key); audioPreload.done++; }
        else audioPreload.failed++;
        audioPreloadNotify();
        step();
      };
      if(window.caches&&window.fetch){
        window.caches.open(AUDIO_CACHE_NAME).then(function(cache){
          return window.fetch(first.url).then(function(res){
            if(!res||!res.ok) return false;
            return cache.put(first.url,res.clone()).then(function(){ return true; });
          });
        }).then(finishFile).catch(function(){ finishFile(false); });
      }else if(window.fetch){
        window.fetch(first.url).then(function(res){ finishFile(!!(res&&res.ok)); })
          .catch(function(){ finishFile(false); });
      }else finishFile(false);
      return;
    }
    /* Speech: one batch request per 12 lines/words. */
    var batch=[];
    for(var i=0;i<audioPreload.queue.length&&batch.length<12;i++){
      if(audioPreload.queue[i].kind==="speech") batch.push(audioPreload.queue[i]);
    }
    var batchKeys={};
    batch.forEach(function(item){ batchKeys[item.key]=1; });
    audioPreload.queue=audioPreload.queue.filter(function(item){
      return !batchKeys[item.key];
    });
    services.synthesizeSpeechBatch(batch.map(function(item){
      return {text:item.text,gender:item.gender,variant:item.variant,
        jyutping:item.jyutping||"",ipa:item.ipa||""};
    })).then(function(res){
      var stopReason="";
      (res.results||[]).forEach(function(result,idx){
        var item=batch[idx];
        if(!item) return;
        if(result&&result.ok&&result.url){
          cloudAudioCache[item.key]=result.url;
          markAudioDone(item.key);
          audioPreload.done++;
          downloadAudioToCache(item.key,result.url);
        }else{
          audioPreload.failed++;
          var reason=(result&&result.reason)||"provider_error";
          audioPreload.lastReason=reason;
          if(reason==="daily_limit"||reason==="not_configured")
            stopReason=reason;
        }
      });
      if(stopReason){
        /* Nothing further can succeed right now: keep the rest of
           the queue for a later resume instead of failing it all. */
        audioPreload.queue=batch.filter(function(item){
          return !audioDoneKeys[item.key];
        }).concat(audioPreload.queue);
        audioPreload.failed=Math.max(0,audioPreload.failed-batch.length
          +batch.filter(function(item){ return !!audioDoneKeys[item.key]; }).length);
        audioPreload.paused=true;
        audioPreload.lastReason=stopReason;
      }
      audioPreloadNotify();
      step();
    }).catch(function(){
      audioPreload.failed+=batch.length;
      audioPreload.lastReason="network";
      audioPreloadNotify();
      setTimeout(step,1500);
    });
  }
  step();
}
function startAudioPreload(scope,force){
  var items=collectAudioItems(scope);
  if(!voiceStatus.configured)
    items=items.filter(function(item){ return item.kind==="file"; });
  var queue=items.filter(function(item){
    return force||!audioDoneKeys[item.key];
  });
  audioPreload.queue=queue;
  audioPreload.total=items.length;
  audioPreload.done=items.length-queue.length;
  audioPreload.failed=0;
  audioPreload.scope=scope;
  audioPreload.background=false;
  audioPreload.paused=false;
  audioPreload.cancelled=false;
  audioPreload.lastReason=voiceStatus.configured?"":"not_configured";
  audioPreloadNotify();
  runAudioPreloadQueue();
  return items;
}
function queueBackgroundAudio(items){
  try{
    if(document.hidden) return;
    if(navigator.connection&&navigator.connection.saveData) return;
  }catch(e){}
  var fresh=(items||[]).filter(function(item){
    return item&&!audioDoneKeys[item.key]
      &&(item.kind==="file"||voiceStatus.configured);
  }).slice(0,90);
  if(!fresh.length) return;
  if(audioPreload.running||audioPreload.queue.length){
    var queued={};
    audioPreload.queue.forEach(function(item){ queued[item.key]=1; });
    fresh=fresh.filter(function(item){ return !queued[item.key]; });
    if(!fresh.length) return;
    audioPreload.queue=fresh.concat(audioPreload.queue);
    audioPreload.total+=fresh.length;
    if(audioPreload.paused&&!audioPreload.background) return;
    audioPreload.paused=false;
    runAudioPreloadQueue();
    return;
  }
  audioPreload.queue=fresh;
  audioPreload.total=fresh.length;
  audioPreload.done=0;
  audioPreload.failed=0;
  audioPreload.scope="background";
  audioPreload.background=true;
  audioPreload.paused=false;
  audioPreload.cancelled=false;
  audioPreload.lastReason="";
  runAudioPreloadQueue();
}
function voiceLabel(v){
  if(!v) return "—";
  var g=voiceGender(v);
  return v.name+" ("+(v.lang||"")+")"+(g==="f"?" ♀":g==="m"?" ♂":"");
}
try{
  if(window.speechSynthesis){
    cantoVoices();
    var onVoicesChanged=function(){ cantoVoices(); };
    if(typeof speechSynthesis.addEventListener==="function")
      speechSynthesis.addEventListener("voiceschanged",onVoicesChanged);
    else speechSynthesis.onvoiceschanged=onVoicesChanged;
  }
}catch(e){ /* voices are re-read on every speak() anyway */ }

/* ================= Vocabulary data ================= */
function normJyut(s){ return (s||"").toLowerCase().replace(/[¹²³⁴⁵⁶]/g,function(c){return SUP[c]}).replace(/[^a-z0-9]/g,""); }
function normJyutNT(s){ return normJyut(s).replace(/[1-6]/g,""); }
var SIMP_TO_TRAD={"谢":"謝","国":"國","学":"學","语":"語","汉":"漢","这":"這","个":"個","们":"們","时":"時","间":"間","现":"現","点":"點","买":"買","卖":"賣","饭":"飯","饮":"飲","车":"車","马":"馬","门":"門","开":"開","关":"關","听":"聽","说":"說","读":"讀","写":"寫","话":"話","课":"課","习":"習","乐":"樂","爱":"愛","欢":"歡","远":"遠","进":"進","还":"還","过":"過","来":"來","吗":"嗎","里":"裡","么":"麼","为":"為","对":"對","应":"應","该":"該","让":"讓","给":"給","从":"從","到":"到","后":"後","发":"發","头":"頭","脸":"臉","眼":"眼","书":"書","电":"電","话":"話","机":"機","长":"長","儿":"兒","无":"無","万":"萬","与":"與","东":"東","西":"西","南":"南","北":"北","边":"邊","处":"處","见":"見","觉":"覺","认":"認","识":"識","记":"記","忘":"忘","忙":"忙","快":"快","慢":"慢","贵":"貴","钱":"錢","银":"銀","银":"銀","馆":"館","店":"店","场":"場","广":"廣","东":"東"};
function foldSimplified(s){ return String(s||"").replace(/[\u4e00-\u9fff]/g,function(ch){ return SIMP_TO_TRAD[ch]||ch; }); }
function normChars(s){ return foldSimplified(s||"").replace(/[\s，。？！、；：,.?!;:()（）「」『』"'’‘·\-—\/]+/g,"")
  .replace(/俾/g,"畀").replace(/番/g,"返").replace(/啊/g,"呀").toLowerCase(); }
function normText(s){ return (s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,""); }
var ENTRIES = [];
var ALL_VOCAB = []; /* ENTRIES + words hidden by a quick edit (admin) */
var GLOSS = {};
/* Built-in deduplicated entries, minus hidden lessons, plus vocabulary
   from admin-added/edited lessons so new content is searchable and
   playable in games immediately. */
function buildEntries(){
  var byKey = {};
  ENTRIES = [];
  DATA.entries.forEach(function(e){
    var lessons = e[4].filter(function(li){ return visibleLesson(li); });
    if(!lessons.length) return;
    var entry = {chars:e[0],jyut:e[1],trads:e[2].slice(),cats:e[3].slice(),
      lessons:lessons,occ:e[5]};
    ENTRIES.push(entry);
    byKey[e[0]+"|"+e[1]] = entry;
  });
  Object.keys(catalogLessonSlots).forEach(function(slotKey){
    var slot = +slotKey;
    if(!visibleLesson(slot)) return;
    LESSONS[slot].b.forEach(function(b){
      if(b[0]!=="c") return;
      b[2].forEach(function(v){
        var key = v[0]+"|"+(v[1]||"");
        var entry = byKey[key];
        if(!entry){
          entry = {chars:v[0],jyut:v[1]||"",trads:[],cats:[],lessons:[],occ:0};
          byKey[key]=entry; ENTRIES.push(entry);
        }
        if(v[2] && entry.trads.indexOf(v[2])<0) entry.trads.push(v[2]);
        if(v[3] && CEFR_LEVELS.indexOf(v[3])>-1) entry.cefrOverride=v[3];
        if(entry.cats.indexOf(b[1])<0) entry.cats.push(b[1]);
        if(entry.lessons.indexOf(slot)<0) entry.lessons.push(slot);
        entry.occ++;
      });
    });
  });
  /* Teacher's additions + regional vocabulary join the Vocabulary
     tab (Lam, 2027-01-01): a word/expression is added only when
     its Hong Kong traditional form is not already present
     (deduplication on that form); when it is present, it gains
     the lesson link and the "Typical of Hong Kong" / "Typical of
     Guangdong" theme instead of a duplicate card. Jyutping and
     CEFR level then follow the same pipeline as every other word
     (cefrLevel + theme image + search index below), and quick
     admin edits/hiding apply through the override identity. */
  (function(){
    var candidates=[];
    Object.keys(TEACHER_NOTES).forEach(function(key){
      var li=+key;
      if(!visibleLesson(li)) return;
      (TEACHER_NOTES[li].vocab||[]).forEach(function(v){
        candidates.push({chars:v[0],jyut:v[1]||"",meaning:v[2]||"",
          cats:[],lessons:[li]});
      });
    });
    var regionLessons={};
    Object.keys(LESSON_REGION_LINKS).forEach(function(key){
      var li=+key;
      if(!visibleLesson(li)) return;
      (LESSON_REGION_LINKS[li].words||[]).forEach(function(chars){
        (regionLessons[chars]=regionLessons[chars]||[]).push(li);
      });
    });
    REGION_VOCAB.forEach(function(v){
      candidates.push({chars:v.chars,jyut:v.jyut,meaning:v.meaning,
        cats:regionThemeCats(v.region),
        lessons:regionLessons[v.chars]||[]});
      if(v.counterpart){
        candidates.push({chars:v.counterpart[0],jyut:v.counterpart[1],
          meaning:v.meaning,cats:regionThemeCats(v.counterpart[2]),
          lessons:regionLessons[v.chars]||[]});
      }
    });
    var byIdentity={};
    ENTRIES.forEach(function(e){
      var id=vocabIdentity(e.chars);
      if(id&&!byIdentity[id]) byIdentity[id]=e;
    });
    var plan=planVocabMerge(Object.keys(byIdentity),candidates);
    plan.added.forEach(function(cand){
      var entry={chars:cand.chars,jyut:cand.jyut,
        trads:cand.meaning?[cand.meaning]:[],cats:cand.cats.slice(),
        lessons:cand.lessons.slice(),occ:1};
      ENTRIES.push(entry);
      byIdentity[vocabIdentity(entry.chars)]=entry;
    });
    plan.enrich.forEach(function(en){
      var entry=byIdentity[en.identity];
      if(!entry) return;
      en.cats.forEach(function(c){
        if(entry.cats.indexOf(c)<0) entry.cats.push(c);
      });
      en.lessons.forEach(function(li){
        if(entry.lessons.indexOf(li)<0) entry.lessons.push(li);
      });
    });
  })();
  /* Quick vocabulary edits (admin): the override replaces the word
     everywhere; the original identity is kept so the admin editor can
     edit again or restore it. Hidden words leave ENTRIES but stay in
     ALL_VOCAB so the admin can unhide them. */
  ENTRIES.forEach(function(e){
    e.origChars=e.chars; e.origJyut=e.jyut||"";
    e.origTrads=e.trads.slice(); e.origCats=e.cats.slice();
    e.origCefr=e.cefrOverride||"";
    var ov=vocabOverrides[e.origChars+"|"+e.origJyut];
    e.modified=!!ov; e.deleted=!!(ov&&ov.deleted);
    if(ov){
      e.chars=ov.chars; e.jyut=ov.jyut||"";
      e.trads=ov.meaning?ov.meaning.split(/\s*;\s*/).filter(Boolean):[];
      if(ov.cat) e.cats=ov.cat.split(/\s*,\s*/).filter(Boolean);
      e.cefrOverride=CEFR_LEVELS.indexOf(ov.cefr)>-1?ov.cefr:"";
    }
  });
  ALL_VOCAB=ENTRIES;
  ENTRIES=ENTRIES.filter(function(e){ return !e.deleted; });
  ALL_VOCAB.forEach(function(e){
    e.cefr=e.cefrOverride||cefrLevel(e);
    /* Thematic illustration, matched once here so search never pays
       for it (see vocab-images.ts). */
    e.theme=vocabThemeFor(e);
    e.nChars=normChars(e.chars); e.nJyut=normJyut(e.jyut);
    e.nJyutNT=normJyutNT(e.jyut); e.nTrad=normText(e.trads.join(" ; "));
    e.nOrig=normChars(e.origChars)+" "+normJyut(e.origJyut)+" "
      +normText((e.origTrads||[]).join(" ; "));
  });
  GLOSS = {};
  ENTRIES.forEach(function(e){
    var key=normChars(e.chars);
    if(key && e.trads.length && !/[{}…]/.test(e.chars)){
      if(!GLOSS[key] || e.occ>GLOSS[key].occ) GLOSS[key]=e;
    }
  });
  ALL_CLAUSES = null; NOUN_MAP = null; VERB_CHARS = null; SEG_DICT = null;
}

/* ================= CEFR level (A1–C2), estimated like a teacher =================
   No official CEFR list exists for Cantonese vocabulary, so each word's
   level is estimated from (1) where it first appears in the course —
   volume 1 is beginner ground (A1–A2), volume 2 moves to A2–B1, the
   volume 3 discussion lesson reaches B1–B2 — and (2) how hard the word
   itself is: length, abstract or formal vocabulary, grammar patterns
   and nuanced connectors push it up; very common, concrete or basic
   words (numbers, pronouns, time, names…) pull it down. Only the most
   nuanced patterns land in C1/C2. */
var CEFR_LEVELS=["A1","A2","B1","B2","C1","C2"];
function cefrBase(li){
  var l=DATA.lessons[li]; if(!l) return 1;
  if(l.book===0) return l.vol<=1 ? (l.n-1)/11*0.9 : 1.0+(l.n-1)/7*0.9;
  if(l.book===1) return l.vol<=1 ? (l.n-1)/9*0.9
    : l.vol===2 ? 1.0+(l.n-1)/9*0.9 : 2.1;
  return Math.min(2.4,(l.vol-1)*1.0+Math.min(l.n,12)/12*0.9);
}
var CEFR_ABSTRACT="性化率度計劃討論發展社會經濟文化歷史政治環境問題關係影響原因結果方法方式情況條件機會選擇決定經驗知識教育健康安全活化保育傳承創新科技資訊網絡媒體廣告宣傳消費市場成本收入投資管理政府政策法律制度權利責任義務";
function cefrLevel(e){
  var s=e.lessons.length?Math.min.apply(null,e.lessons.map(cefrBase)):1;
  var clean=e.chars.replace(/[\s，。？！、；：,.?!;:()（）「」『』"'’‘·\-—/…{}#]/g,"")
    .replace(/[A-Za-z]+/g,"");
  var L=clean.length, gloss=e.trads.join(" ; ").toLowerCase();
  function hasCat(list){ return list.some(function(c){ return e.cats.indexOf(c)>-1; }); }
  if(L>=7)s+=0.7; else if(L>=5)s+=0.45; else if(L===4)s+=0.25; else if(L===3)s+=0.1;
  if(hasCat(["GRAMMAR","TENSES","POSSESSIVE","NEGATION"]))s+=0.35;
  if(hasCat(["CLASSIFIERS"]))s+=0.15;
  if(hasCat(["EXPRESSIONS"])&&L>=4)s+=0.25;
  var pats=(e.chars.match(/\{/g)||[]).length+(e.chars.match(/[…⋯]/g)||[]).length
    +(e.chars.match(/\.\.\./g)||[]).length;
  if(pats>=2)s+=0.55; else if(pats===1)s+=0.3;
  if(pats>=1&&/除非|就算|即使|寧願|而係|一係|既/.test(e.chars))s+=0.35;
  if(L===4&&hasCat(["EXPRESSIONS"])&&/lit\.|figurative|idiom/.test(gloss))s+=0.3;
  if(/particle|formal|literary|idiom|figurative|abstract|rhetorical|emphasiz|emphasis/.test(gloss))s+=0.3;
  if(gloss.length>90)s+=0.2;
  if(e.trads.length>=3)s+=0.15;
  var ab=0; for(var i=0;i<clean.length;i++) if(CEFR_ABSTRACT.indexOf(clean[i])>-1)ab++;
  if(ab>=2)s+=0.45; else if(ab===1&&L>=2)s+=0.15;
  if(e.occ>=3)s-=0.4; else if(e.occ===2)s-=0.15;
  if(hasCat(["NUMERALS","PRONOUNS","PERSONAL PRONOUNS","DEMONSTRATIVES","TIME",
    "COUNTRIES","NAMES","PROPER NOUNS","PLACES"]))s-=0.45;
  if(L<=2&&hasCat(["NOUNS","VERBS","ADJECTIVES"]))s-=0.3;
  else if(L<=4&&hasCat(["NOUNS"]))s-=0.1;
  return CEFR_LEVELS[s<0.6?0:s<1.25?1:s<1.95?2:s<2.7?3:s<3.5?4:5];
}
buildEntries();
/* Multilingual vocabulary search: every gloss is indexed in English
   (source), French and Chinese (cached translations), whatever the
   interface language; results display in the interface language. */
function buildSearchIndex(){
  ENTRIES.forEach(function(e){
    e.nTradFr=normText(e.trads.map(function(x){ return trCache["fr|"+x]||""; }).join(" ; "));
    e.nTradZh=foldSimplified(normText(e.trads.map(function(x){ return trCache["zh|"+x]||""; }).join(" ; ")));
  });
}
function displayTrads(e){
  if(lang==="en") return e.trads.slice();
  return e.trads.map(function(x){ return trCache[lang+"|"+x]||x; });
}
function tradsTranslated(e){
  return lang==="en"||e.trads.every(function(x){ return trCache[lang+"|"+x]!==undefined; });
}
/* FR/中文 glosses are hard-coded and preloaded, so the multilingual
   search index is complete from the first render; rebuilding it here
   also picks up any administrator string translated on demand since. */
function ensureSearchTranslations(){
  buildSearchIndex();
}
function glossFor(text){
  var clean=cleanForSpeech(text).replace(/[\s，。？！、；：,.?!;:「」『』"'’‘·—\/]/g,"");
  var out=[],i=0;
  while(i<clean.length){
    var found=null;
    for(var len=Math.min(5,clean.length-i);len>=1;len--){
      var sub=clean.substr(i,len), key=normChars(sub);
      if(GLOSS[key]){ found={text:sub,entry:GLOSS[key]}; i+=len; break; }
    }
    if(found) out.push(found); else i++;
    /* No cap: the whole line's word help stays visible. */
  }
  return out;
}
function lessonShort(i){ var l=DATA.lessons[i];
  var book = l.book===0 ? "實用" : l.book===1 ? "Modern" : bookTitle(l.book);
  return book+" vol."+l.vol+" · "+t("lesson")+" "+l.n; }

/* ================= Navigation ================= */
var view="lessons";
/* Client error reporting (Admin → Error logs, Lam 2027-01-02):
   uncaught errors, unhandled rejections, playlist-player and
   NMT-download failures are sent to the bounded, masked,
   anti-spam reportClientError action. Client-side guards first:
   at most 10 reports per page load, the same message at most
   once a minute, and reporting itself can never throw or loop.
   Only the view name is sent as page context — never a URL with
   parameters, form values or personal data. */
var clientErrorReports=0;
var clientErrorSeen={};
function reportClientErrorLog(source,level,message,code,detail){
  try{
    if(clientErrorReports>=10) return;
    var text=String(message||"Unknown client error").slice(0,500);
    var key=source+"|"+(code||"")+"|"+text;
    var now=Date.now();
    if(clientErrorSeen[key]&&now-clientErrorSeen[key]<60000) return;
    clientErrorSeen[key]=now;
    clientErrorReports++;
    services.reportClientError({
      source:source,level:level||"error",message:text,
      code:String(code||"").slice(0,80),page:view||"",
      detail:String(detail||"").slice(0,1500)
    }).catch(function(){});
  }catch(e){ /* reporting must never break the app */ }
}
if(!window.__mcmErrorLogInstalled){
  window.__mcmErrorLogInstalled=true;
  window.addEventListener("error",function(ev){
    var err=ev&&ev.error;
    reportClientErrorLog("client","error",
      (err&&err.message)||(ev&&ev.message)||"Uncaught client error",
      (err&&err.name)||"WINDOW_ERROR",
      err&&err.stack?String(err.stack).split("\n").slice(0,6).join("\n"):"");
  });
  window.addEventListener("unhandledrejection",function(ev){
    var reason=ev&&ev.reason;
    reportClientErrorLog("client","error",
      (reason&&reason.message)||String(reason||"Unhandled rejection"),
      (reason&&reason.name)||"UNHANDLED_REJECTION",
      reason&&reason.stack
        ?String(reason.stack).split("\n").slice(0,6).join("\n"):"");
  });
}
var renderedViews={};
function showView(v){
  /* Admin panel: visible and accessible only with admin rights.
     Any attempt to open it without them (stale button, language
     re-render, programmatic call) lands on the Profile sign-in
     instead, and the admin view is emptied. */
  if(v==="admin"&&!isAdmin){
    var adminEl=$("view-admin"); if(adminEl) adminEl.innerHTML="";
    v="myspace"; renderMySpace();
  }
  view=v;
  if(v!=="admin"){
    /* A light diagnostic session kept warm between lines must
       not stay resident (1.4 GB) while browsing elsewhere. */
    try{ stopNmtWorker(); }catch(e){}
  }
  document.body.classList.toggle("music-view-active",v==="music");
  /* Light startup: vocabulary, games and music render on first
     visit only, not at load — the lessons home stays the only
     always-rendered interface. */
  if(v==="vocab"&&!renderedViews.vocab){ renderedViews.vocab=true; renderVocabShell(); }
  if(v==="grammar"&&!renderedViews.grammar){ renderedViews.grammar=true; renderGrammarShell(); }
  if(v==="culture"&&!renderedViews.culture){ renderedViews.culture=true; renderCultureShell(); }
  if(v==="games"&&!renderedViews.games){ renderedViews.games=true; renderGamesShell(); }
  if(v==="music"&&!renderedViews.music){ renderedViews.music=true; renderMusic(); }
  if(v==="tools"&&!renderedViews.tools){ renderedViews.tools=true; renderTools(); }
  ["lessons","lesson","vocab","grammar","culture","games","music","tools","myspace","admin"].forEach(function(x){
    var el=$("view-"+x); if(el) el.hidden = x!==v;
  });
  document.querySelectorAll("#mainnav button").forEach(function(b){
    var active=b.dataset.view===v || (v==="lesson"&&b.dataset.view==="lessons");
    b.setAttribute("aria-selected", active ? "true":"false");
    if(active) b.setAttribute("aria-current","page");
    else b.removeAttribute("aria-current");
  });
  window.scrollTo({top:0});
}
/* Sign out (Lam, 2027-01-01: "Manque fonctionnalité logout"):
   one shared action for the top-bar button and the Profile one.
   The server session is ended best-effort; the token on this
   device is always cleared, then the app reloads as guest. */
function signOutNow(btn){
  if(btn) btn.disabled=true;
  services.signOut().catch(function(){}).then(function(){
    services.setAuthToken("");
    window.location.reload();
  });
}
function renderSignOutTop(){
  var btn=$("sign-out-top"); if(!btn) return;
  var signedIn=typeof currentUser!=="undefined"&&!!currentUser;
  btn.hidden=!signedIn;
  if(!signedIn) return;
  btn.innerHTML=icon("logout")+'<span>'+esc(t("signOut"))+"</span>";
  btn.setAttribute("aria-label",t("signOut"));
  btn.title=t("signOut");
  if(!btn.dataset.bound){
    btn.dataset.bound="1";
    btn.addEventListener("click",function(){ signOutNow(btn); });
  }
}
function renderNav(){
  var navIcons={lessons:"openbook",vocab:"flashcards",grammar:"pennib",culture:"lantern",games:"gamepad",music:"music",tools:"wrench",myspace:"user",admin:"shield"};
  /* The Admin tab only appears for a signed-in account with admin
     rights (super-admin with changed password, or promoted
     profile) — never for guests, learners or the owner alone. */
  var views=["lessons","vocab","grammar","culture","games","music","tools","myspace"];
  if(isAdmin) views.push("admin");
  $("mainnav").innerHTML=views.map(function(v){
    var label = t(v);
    var active=view===v||(view==="lesson"&&v==="lessons");
    var glyph=v==="myspace"&&learner.avatar>=0
      ? avatarHTML("",learner.avatar,"nav-avatar")
      : icon(navIcons[v]);
    return '<button data-view="'+v+'" aria-selected="'+active+'"'
      +(active?' aria-current="page"':"")
      +' style="flex-grow:'+navLabelFlex(label)+'">'
      +glyph+"<span>"+esc(label)+"</span></button>";
  }).join("");
  document.querySelectorAll("#mainnav button").forEach(function(b){
    /* Music (Lam, 2027-01-01): opening the tab must not launch
       the playlist — no preload on touch/focus, the player is
       only created from an explicit Play / track choice. */
    b.addEventListener("click",function(){
      stopPlayback();
      /* Pick up admin changes on navigation too, not only on the
         30-second poll. */
      syncAdminChanges();
      /* Lessons always re-renders so progress / "up next" is fresh
         when coming back from a lesson, a game or my space. */
      if(b.dataset.view==="lessons") renderHome();
      if(b.dataset.view==="myspace") renderMySpace();
      if(b.dataset.view==="admin") renderAdmin();
      showView(b.dataset.view);
    });
  });
  document.querySelectorAll("#langsel button").forEach(function(b){
    b.setAttribute("aria-pressed", b.dataset.lang===lang ? "true":"false");
  });
  document.documentElement.lang = lang==="zh" ? "zh-CN" : lang;
  applyTheme();
  applyFontScale();
  renderXP();
  renderSignOutTop();
}
/* Theme choice: light, dark, the sober masculine theme or its light
   version — memorised in the saved preferences (and locally, so the
   next visit paints right away). There is no automatic/default theme
   in the toggle any more: light is the starting theme, and a saved
   "auto" from before becomes light. */
function themeLabelKey(choice){
  return choice==="dark"?"themeDark":
    choice==="masculine"?"themeMasculine":
    choice==="masculine-light"?"themeMasculineLight":"themeLight";
}
function validTheme(choice){
  return choice==="light"||choice==="dark"||choice==="masculine"
    ||choice==="masculine-light" ? choice : "light";
}
/* Mobile browser / system bar colour per theme (= page --bg):
   Rose Light/Dark stay rose-tinted, Steel Blue Light/Dark are
   steel/slate — never a pink bar over a blue theme. */
var THEME_BAR_COLORS={light:"#fff6f8",dark:"#1e1219",masculine:"#10161d","masculine-light":"#eef2f5"};
function applyTheme(){
  var choice=validTheme(lessonPrefs&&lessonPrefs.theme);
  if(lessonPrefs) lessonPrefs.theme=choice;
  document.documentElement.dataset.theme=choice;
  try{ window.localStorage.setItem("cantonese-theme",choice); }catch(e){}
  /* Update the theme-color meta in place (no reload): a single
     meta without a media query, created if the shell stripped it. */
  try{
    var barMeta=document.querySelector('meta[name="theme-color"]');
    if(!barMeta){ barMeta=document.createElement("meta"); barMeta.setAttribute("name","theme-color"); document.head.appendChild(barMeta); }
    barMeta.removeAttribute("media");
    barMeta.setAttribute("content",THEME_BAR_COLORS[choice]||THEME_BAR_COLORS.light);
  }catch(e){}
  /* Sober masculine (dark or light): swap the hero illustrations for
     their sober versions and the decorative pictograms for their
     straighter equivalents, in place, whatever is on screen. */
  var sober=choice==="masculine"||choice==="masculine-light";
  document.querySelectorAll("img[data-sober-src]").forEach(function(img){
    var next=sober?img.dataset.soberSrc:img.dataset.normalSrc;
    if(next&&img.getAttribute("src")!==next) img.setAttribute("src",next);
  });
  document.querySelectorAll("svg[data-icon]").forEach(function(svg){
    var name=svg.dataset.icon;
    var glyph=sober?(SOBER_ICONS[name]||name):name;
    svg.innerHTML=ICONS[glyph]||ICONS.book;
  });
  var btn=$("theme-toggle");
  if(btn){
    btn.innerHTML=icon(choice==="dark"?"moon":
      choice==="masculine"?"compass":choice==="masculine-light"?"mountain":"sun");
    var label=t(themeLabelKey(choice));
    btn.setAttribute("aria-label",label);
    btn.title=label;
  }
}
(function(){
  var btn=document.getElementById("theme-toggle");
  if(!btn) return;
  btn.addEventListener("click",function(){
    var order=["light","dark","masculine","masculine-light"];
    var cur=validTheme(lessonPrefs&&lessonPrefs.theme);
    lessonPrefs.theme=order[(order.indexOf(cur)+1)%order.length];
    persist();
    applyTheme();
    toast(t(themeLabelKey(lessonPrefs.theme)));
  });
})();
/* Font size A− / A+ (Lam, 2027-01-01), beside the theme icon:
   bounded steps (90 %–125 %) through the --font-scale variable;
   every relative font size in theme.css scales together and the
   layout reflows. The menu bar keeps fixed sizes so it stays
   compact and never overflows. Persisted like the theme: in the
   saved preferences (account/device) and locally for first paint. */
function applyFontScale(){
  var scale=clampFontScale(lessonPrefs&&lessonPrefs.fontScale);
  if(lessonPrefs) lessonPrefs.fontScale=scale;
  document.documentElement.style.setProperty("--font-scale",String(scale));
  try{ window.localStorage.setItem("cantonese-font-scale",String(scale)); }catch(e){}
  var down=$("font-down"), up=$("font-up");
  if(down){
    down.setAttribute("aria-label",t("fontSmaller"));
    down.title=t("fontSmaller");
    down.disabled=scale<=FONT_SCALE_STEPS[0];
  }
  if(up){
    up.setAttribute("aria-label",t("fontLarger"));
    up.title=t("fontLarger");
    up.disabled=scale>=FONT_SCALE_STEPS[FONT_SCALE_STEPS.length-1];
  }
}
(function(){
  [["font-down",-1],["font-up",1]].forEach(function(pair){
    var btn=document.getElementById(pair[0]);
    if(!btn) return;
    btn.addEventListener("click",function(){
      lessonPrefs.fontScale=stepFontScale(lessonPrefs.fontScale,pair[1]);
      persist();
      applyFontScale();
      toast(t("fontSizeNow",{x:Math.round(lessonPrefs.fontScale*100)}));
    });
  });
})();
/* Language preference: persisted in the learner space through
   persist()/saveState, and applied to EVERY tab.
   The current tab re-renders immediately; the others are marked
   un-rendered so they rebuild in the new language on next visit
   (vocabulary / games / music / tools render lazily in showView). */
function rerenderForLanguage(){
  renderedViews={};
  renderNav(); renderFooter();
  if(view==="lesson" && currentLesson<0) view="lessons";
  if(view==="lessons") renderHome();
  if(view==="myspace") renderMySpace();
  if(view==="admin") renderAdmin();
  if(view==="lesson" && currentLesson>-1) openLesson(currentLesson,true);
  showView(view);
  if(changelogOpen) renderChangelog();
  if(contactOpen) renderContact();
  ensureTranslations();
}
document.querySelectorAll("#langsel button").forEach(function(b){
  b.addEventListener("click",function(){
    if(lang===b.dataset.lang) return;
    lang=b.dataset.lang; persist(); stopPlayback();
    rerenderForLanguage();
    toast(t("savedNote"));
  });
});
function renderFooter(){
  /* Épuré: no explanatory footer text — just the reset control and
     the translation-preparation status when it is running.
     Contact (restored): visible only to a signed-in learner
     account; the administrator receives the messages in
     Admin → Messages, so the admin account does not see it. */
  var canContact=typeof currentUser!=="undefined"&&currentUser
    &&currentUser.id!=="admin";
  $("footer").innerHTML='<p>'
    +'<button class="backbtn" id="footer-changelog" type="button">'
    +icon("sparkles")+esc(t("changelogBtn"))+'</button> '
    +(canContact
      ?'<button class="backbtn" id="footer-contact" type="button">'
        +icon("message")+esc(t("contactBtn"))+'</button> '
      :"")
    +'<button class="backbtn" id="reset-progress" type="button">'
    +esc(t("resetProgress"))+'</button></p>'
    +'<p id="translation-status" class="translation-status" hidden></p>';
  var changelogBtn=$("footer-changelog");
  if(changelogBtn) changelogBtn.addEventListener("click",openChangelog);
  var contactBtn=$("footer-contact");
  if(contactBtn) contactBtn.addEventListener("click",openContact);
  $("reset-progress").addEventListener("click",function(){
    /* Destructive: two-tap confirmation, like every other delete
       in the app. First tap arms the
       button for 4 s; only the second tap erases. */
    var resetBtn=$("reset-progress");
    if(!resetBtn.dataset.confirming){
      resetBtn.dataset.confirming="1";
      resetBtn.textContent=t("resetConfirm");
      setTimeout(function(){
        if(resetBtn.isConnected&&resetBtn.dataset.confirming){
          resetBtn.dataset.confirming="";
          resetBtn.textContent=t("resetProgress");
        }
      },4000);
      return;
    }
    resetBtn.dataset.confirming="";
    progress={done:{},visited:{},linesHeard:{},lastLesson:-1}; xp=0; gameResults={}; srs={};
    learning={marked:{},lists:[]}; vstate.listId="";
    persist(); renderedViews={}; renderXP(); renderNav(); renderHome(); showView("lessons");
    toast(t("resetDone"));
  });
}

/* Changelog ("What's new"): learner-visible, in the interface
   language (EN / FR / zh-CN), from the footer button. Closable
   modal box (X, backdrop click or Escape), like the lyrics box. */
var changelogOpen=false;
var changelogReturnFocus=null;
function renderChangelog(){
  var box=$("changelog-panel");
  if(!box){
    box=document.createElement("div");
    box.id="changelog-panel";
    document.body.appendChild(box);
  }
  /* Publications grouped by date (year-month-day): one date
     heading, every publication of that day under it. */
  var entries=groupChangelogByDate(CHANGELOG).map(function(group){
    return '<section class="changelog-group"><h3 class="changelog-date">'
      +esc(group.date)+"</h3>"
      +group.entries.map(function(entry){
        var loc=entry[lang]||entry.en;
        return '<article class="changelog-entry"><h4>'
          +esc(loc.title)+"</h4><ul>"
          +loc.items.map(function(item){
            return "<li>"+esc(item)+"</li>";
          }).join("")
          +"</ul></article>";
      }).join("")
      +"</section>";
  }).join("");
  box.className="lyrics-modal changelog-modal";
  box.hidden=!changelogOpen;
  box.innerHTML='<div class="lyrics-dialog" role="dialog" aria-modal="true"'
    +' aria-label="'+esc(t("changelogTitle"))+'">'
    +'<div class="lyrics-dialog-head"><b>'+esc(t("changelogTitle"))+"</b>"
    +'<button type="button" class="lyrics-modal-close" id="changelog-close"'
    +' aria-label="'+esc(t("changelogClose"))+'">\u00d7</button></div>'
    +'<div class="lyrics-dialog-body"><p class="sub">'
    +esc(t("changelogSub"))+"</p>"+entries+"</div></div>";
  var closeBtn=$("changelog-close");
  if(closeBtn) closeBtn.addEventListener("click",closeChangelog);
  box.onclick=function(ev){ if(ev.target===box) closeChangelog(); };
}
function openChangelog(){
  changelogOpen=true;
  changelogReturnFocus=document.activeElement;
  renderChangelog();
  document.body.classList.add("lyrics-modal-open");
  var closeBtn=$("changelog-close");
  if(closeBtn) closeBtn.focus();
}
function closeChangelog(){
  changelogOpen=false;
  var box=$("changelog-panel");
  if(box) box.hidden=true;
  document.body.classList.remove("lyrics-modal-open");
  if(changelogReturnFocus&&changelogReturnFocus.focus)
    changelogReturnFocus.focus();
}
document.addEventListener("keydown",function(ev){
  if(changelogOpen&&ev.key==="Escape") closeChangelog();
});

/* Contact (restored): a signed-in learner writes to the
   administrator (subject + message, anti-bot arithmetic check,
   5 messages/day/account, identical message blocked for 1 h,
   max 3 links — enforced server-side). The administrator reads
   the messages in Admin → Messages. Closable modal box (X,
   backdrop click or Escape), like the changelog box. */
var contactOpen=false;
var contactReturnFocus=null;
function renderContact(){
  var box=$("contact-panel");
  if(!box){
    box=document.createElement("div");
    box.id="contact-panel";
    document.body.appendChild(box);
  }
  box.className="lyrics-modal contact-modal";
  box.hidden=!contactOpen;
  if(!contactOpen){ box.innerHTML=""; return; }
  box.innerHTML='<div class="lyrics-dialog" role="dialog" aria-modal="true"'
    +' aria-label="'+esc(t("contactTitle"))+'">'
    +'<div class="lyrics-dialog-head"><b>'+esc(t("contactTitle"))+"</b>"
    +'<button type="button" class="lyrics-modal-close" id="contact-close"'
    +' aria-label="'+esc(t("closeBtn"))+'">\u00d7</button></div>'
    +'<div class="lyrics-dialog-body">'
    +'<form class="edit-form auth-form" id="contact-form">'
    +'<p class="form-note">'+esc(t("contactSub"))+"</p>"
    +'<label>'+esc(t("contactSubject"))+' *'
    +'<input name="subject" required maxlength="160" autocomplete="off"></label>'
    +'<label>'+esc(t("contactMessage"))+' *'
    +'<textarea name="message" required maxlength="4000" rows="6"></textarea></label>'
    +captchaFieldsHTML()
    +'<p class="form-error" role="alert" hidden></p>'
    +'<div class="form-actions"><button class="btn primary" type="submit">'
    +esc(t("contactSend"))+"</button>"
    +'<button class="btn light" type="button" id="contact-cancel">'
    +esc(t("cancel"))+"</button></div></form></div></div>";
  labelInputs(box);
  bindCaptchas(box);
  var closeBtn=$("contact-close");
  if(closeBtn) closeBtn.addEventListener("click",closeContact);
  var cancelBtn=$("contact-cancel");
  if(cancelBtn) cancelBtn.addEventListener("click",closeContact);
  box.onclick=function(ev){ if(ev.target===box) closeContact(); };
  var form=$("contact-form");
  if(form) form.addEventListener("submit",function(ev){
    ev.preventDefault();
    var fd=new FormData(form);
    var captcha=captchaOf(form);
    if(!captcha.challengeId){
      formError(form,new Error(t("antiBotLoadFailed")),true);
      bindCaptchas(form);
      return;
    }
    var submitBtn=form.querySelector("[type='submit']");
    if(submitBtn) submitBtn.disabled=true;
    services.sendContactMessage({
      subject:String(fd.get("subject")||""),
      message:String(fd.get("message")||""),
      challengeId:captcha.challengeId,
      challengeAnswer:captcha.challengeAnswer,
    }).then(function(){
      closeContact();
      toast(t("contactSent"));
    }).catch(function(err){
      if(submitBtn) submitBtn.disabled=false;
      formError(form,err);
    });
  });
}
function openContact(){
  contactOpen=true;
  contactReturnFocus=document.activeElement;
  renderContact();
  document.body.classList.add("lyrics-modal-open");
  var subject=document.querySelector("#contact-form [name='subject']");
  if(subject) subject.focus();
}
function closeContact(){
  contactOpen=false;
  renderContact();
  document.body.classList.remove("lyrics-modal-open");
  if(contactReturnFocus&&contactReturnFocus.focus)
    contactReturnFocus.focus();
}
document.addEventListener("keydown",function(ev){
  if(contactOpen&&ev.key==="Escape") closeContact();
});

/* ================= Home / lessons list ================= */
function totalAudioSections(){
  var n=0;
  visibleLessons().forEach(function(i){
    LESSONS[i].b.forEach(function(b){
      if(b[0]==="s"&&b[2]){ var timing=sectionTiming(b); if(!timing||!timing.mismatch) n++; }
    });
  });
  return n;
}
function totalLines(){
  var n=0; visibleLessons().forEach(function(i){ n+=lessonLineCount(i); }); return n;
}
function nextLesson(){
  var vis=visibleLessons();
  if(progress.lastLesson>-1 && visibleLesson(progress.lastLesson) && !progress.done[progress.lastLesson])
    return progress.lastLesson;
  for(var k=0;k<vis.length;k++) if(!progress.done[vis[k]]) return vis[k];
  return vis.length?vis[0]:0;
}
var homeState={q:"",filter:"all",open:{}};
function bookProgress(b){
  var idxs=visibleLessons().filter(function(i){return DATA.lessons[i].book===b});
  var done=idxs.filter(function(i){return progress.done[i]}).length;
  return {done:done,total:idxs.length,pct:idxs.length?Math.round(done/idxs.length*100):0};
}
function bookVolumes(b){
  var seen={},out=[];
  visibleLessons().forEach(function(i){
    var l=DATA.lessons[i];
    if(l.book===b && !seen[l.vol]){ seen[l.vol]=1; out.push(l.vol); }
  });
  (catalog.volumes||[]).forEach(function(v){
    if(v.bookSlot===b && !v.deleted && !seen[v.vol]){ seen[v.vol]=1; out.push(v.vol); }
  });
  return out.sort(function(a,c){return a-c});
}
function lessonMatches(i){
  var l=DATA.lessons[i];
  if(homeState.filter==="progress"&&!(lessonPct(i)>0&&!progress.done[i])) return false;
  if(homeState.filter==="done"&&!progress.done[i]) return false;
  if(homeState.filter==="original"&&!lessonHasAudio(i)) return false;
  if(homeState.filter==="voice"&&!lessonHasGenerated(i)) return false;
  var q=homeState.q.trim().toLowerCase();
  if(!q) return true;
  var hay=(LESSONS[i].t+" "+LESSONS[i].e+" "+BOOKS[l.book]+" "+t("volume")+" "+l.vol+" "+t("lesson")+" "+l.n+" "+l.n).toLowerCase();
  return q.split(/\s+/).every(function(w){return hay.indexOf(w)>-1});
}
function lessonCardHTML(i){
  var l=DATA.lessons[i], done=!!progress.done[i], p=lessonPct(i), orig=lessonHasAudio(i);
  var isNext=!done&&i===nextLesson();
  return '<button class="lessoncard'+(done?" done":"")+(isNext?" is-next":"")+'" data-open-lesson="'+i+'" aria-label="'+esc(t("lesson")+" "+l.n+" — "+LESSONS[i].t)+'">'
    +lessonIcon(i)
    +'<span class="t"><span class="ltitle"><span class="lnum" aria-hidden="true">'+l.n+"</span><b>"+esc(LESSONS[i].t)+"</b>"
    +(isNext?'<span class="next-badge">'+icon("play")+esc(t("upNext"))+"</span>":"")
    +(done?'<span class="done-check" title="'+esc(t("completed"))+'">'+icon("check")+"</span>":"")
    +"</span><span class=\"leng\" data-tr=\""+esc(LESSONS[i].e)+"\">"+esc(LESSONS[i].e)+"</span>"
    +'<span class="lmeta">'+audioBadgesHTML(i,false)
    +'<span class="lmeta-item">'+icon("message")+lessonLineCount(i)+" "+esc(t("lines"))+"</span>"
    +'<span class="lmeta-item">'+icon("book")+lessonVocabCount(i)+" "+esc(t("words"))+"</span>"
    +(p>0&&!done?'<span class="lmeta-item pct">'+p+"%</span>":"")
    +"</span>"
    +(p>0?'<span class="mini-pbar" aria-hidden="true"><i style="width:'+p+'%"></i></span>':"")
    +"</span>"
    +'<span class="lchev">'+icon("chevron")+"</span></button>";
}
function renderLessonList(){
  var searching=!!homeState.q.trim()||homeState.filter!=="all";
  var html="", any=false, matchCount=0;
  bookSlots().forEach(function(b){
    var bp=bookProgress(b), bookHtml="";
    bookVolumes(b).forEach(function(v){
      var allIdxs=visibleLessons().filter(function(i){
        return DATA.lessons[i].book===b&&DATA.lessons[i].vol===v;
      }).sort(function(x,y){ return DATA.lessons[x].n-DATA.lessons[y].n || x-y; });
      var idxs=allIdxs.filter(lessonMatches);
      matchCount+=idxs.length;
      if(searching&&!idxs.length) return;
      any=true;
      var key=b+"-"+v;
      var isOpen=searching||!!homeState.open[key];
      var volDone=allIdxs.filter(function(i){return progress.done[i]}).length;
      var label=volumeLabels[key];
      bookHtml+='<div class="vol'+(isOpen?" open":"")+'" id="vol-'+key+'">'
        +'<button class="vol-head" data-vol-toggle="'+key+'" aria-expanded="'+isOpen+'">'
        +'<span class="vol-badge">'+icon("layers")+"</span>"
        +'<span class="vol-title">'+esc(t("volume"))+" "+v+(label?" · "+esc(label):"")+"</span>"
         +'<span class="vol-count">'+esc(allIdxs.length===1?t("lessonCountOne"):t("lessonsCount",{a:allIdxs.length}))+"</span>"
        +(allIdxs.length?'<span class="vol-progress"><i style="width:'+Math.round(volDone/allIdxs.length*100)+'%"></i></span>'
          +'<span class="vol-done">'+volDone+"/"+allIdxs.length+"</span>":"")
        +'<span class="vol-chev">'+icon("chevron")+"</span></button>";
      if(isOpen){
        bookHtml+='<div class="lessons">'+idxs.map(lessonCardHTML).join("")+"</div>";
      }
      bookHtml+="</div>";
    });
    if(bookHtml || !searching){
      any=true;
      var cover=(bookTitle(b)||"粵").trim().charAt(0)||"粵";
      html+='<div class="book"><div class="book-head">'
        +'<span class="book-cover cover-'+(b%2)+'" aria-hidden="true"><span class="zh">'+esc(cover)+"</span></span>"
        +'<div class="book-head-txt"><h3><span class="zh">'+esc(bookTitle(b))+"</span></h3>"
        +(bookMeta(b)?'<p class="book-meta">'+esc(bookMeta(b))+"</p>":"")
        +'<div class="book-progress"><span class="pbar onlight"><i style="width:'+bp.pct+'%"></i></span>'
        +'<span>'+esc(t("lessonsDone",{a:bp.done,b:bp.total}))+"</span></div></div></div>"
        +bookHtml+"</div>";
    }
  });
  if(searching&&any){
    html='<p class="list-count" role="status">'
      +esc(matchCount===1?t("lessonCountOne"):t("lessonsCount",{a:matchCount}))
      +'</p>'+html;
  }
  if(!any){
    html='<div class="empty lessons-empty"><span class="empty-icon">'+icon("search")+"</span>"
      +"<p>"+esc(t("noLessonsFound"))+"</p>"
      +'<button class="btn light" id="clear-home-filters">'+esc(t("clearFilters"))+"</button></div>";
  }
  $("lesson-list").innerHTML=html;
  document.querySelectorAll("#lesson-list [data-open-lesson]").forEach(function(el){
    el.addEventListener("click",function(){ openLesson(+el.dataset.openLesson); });
  });
  document.querySelectorAll("[data-vol-toggle]").forEach(function(el){
    el.addEventListener("click",function(){
      var key=el.dataset.volToggle;
      homeState.open[key]=!homeState.open[key];
      renderLessonList();
    });
  });
  var clear=$("clear-home-filters");
  if(clear) clear.addEventListener("click",function(){
    homeState.q=""; homeState.filter="all"; renderHome();
  });
}
function renderHome(){
  var total=visibleLessons().length;
  var dc=doneCount(), pct=total?Math.round(dc/total*100):0, nxt=nextLesson();
  if(!Object.keys(homeState.open).length){
    var nl=DATA.lessons[nxt];
    homeState.open[nl.book+"-"+nl.vol]=true;
  }
  var filters=[["all","filterAll"],["progress","filterProgress"],["done","filterDone"],
    ["original","filterOriginal"],["voice","filterVoice"]];
  var html='<header class="hero"><div class="wrap hero-in"><div class="hero-grid"><div class="hero-txt">'
    +'<p class="eyebrow">'+esc(t("heroEyebrow"))+'</p>'
    +"<h1>"+t("heroTitle")+"</h1>"
    +'<p class="lede">'+esc(t("heroLede"))+"</p>"
    +'<div class="continue-card"><span class="continue-icon">'+lessonIcon(nxt)+"</span>"
    +'<span class="continue-txt"><span class="continue-label">'+icon("play")+esc(t("upNext"))+" · "+esc(lessonShort(nxt))+"</span>"
    +"<b>"+esc(LESSONS[nxt].t)+'</b><span data-tr="'+esc(LESSONS[nxt].e)+'">'+esc(LESSONS[nxt].e)+"</span></span>"
    +'<button class="btn primary" id="cta-continue">'+icon("play")
    +esc(dc||progress.lastLesson>-1?t("continueBtn"):t("startBtn"))+"</button></div>"
    +'<div class="hero-chips">'
    +'<span class="hchip">'+icon("book")+"<b>"+total+"</b> "+esc(t("statLessons"))+"</span>"
    +'<span class="hchip">'+icon("languages")+"<b>"+fmt(ENTRIES.length)+"</b> "+esc(t("statWords"))+"</span>"
    +'<span class="hchip">'+icon("headphones")+"<b>"+totalAudioSections()+"</b> "+esc(t("statAudio"))+"</span>"
    +'<span class="hchip">'+icon("message")+"<b>"+fmt(totalLines())+"</b> "+esc(t("statLines"))+"</span>"
    +'<button class="hchip hchip-btn" id="cta-games">'+icon("flower")+esc(t("playGames"))+"</button></div>"
    +'<div class="progresswrap"><div class="plabel"><span>'+icon("target")+esc(t("yourProgress"))+"</span><span>"
    +esc(t("lessonsDone",{a:dc,b:total}))+" · "+pct+'%</span></div><div class="pbar"><i style="width:'+pct+'%"></i></div></div>'
    +'</div><figure class="hero-art"><img '+themedImgAttrs(heroImg,heroSoberImg)+' alt="" loading="eager"></figure>'
    +"</div></div></header>"
    +'<div class="wrap"><section class="block lessons-block"><div class="lessons-head"><div><h2>'+t("booksTitle")+'</h2>'
    +'<p class="sub">'+esc(t("booksSub"))+"</p></div></div>"
    +'<div class="searchbar sticky-search lesson-searchbar"><div class="searchbox lesson-search">'+icon("search")
    +'<input id="lesson-q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'
    +esc(t("searchLessons"))+'" value="'+esc(homeState.q)+'" aria-label="'+esc(t("searchLessons"))+'">'
    +'<button class="clearbtn'+(homeState.q?" show":"")+'" id="lesson-q-clear" aria-label="'+esc(t("clearFilters"))+'">✕</button></div></div>'
    +'<div class="filter-chips lesson-filter-chips" role="group" aria-label="'+esc(t("filterAll"))+'">'
    +filters.map(function(f){
      return '<button class="fchip" data-home-filter="'+f[0]+'" aria-pressed="'+(homeState.filter===f[0])+'">'+esc(t(f[1]))+"</button>";
    }).join("")+"</div>"
    +'<div class="vol-actions"><button class="vol-action" id="expand-all">'+esc(t("expandAll"))+"</button>"
    +'<button class="vol-action" id="collapse-all">'+esc(t("collapseAll"))+"</button></div>"
    +'<div id="lesson-list"></div>'
    +"</section></div>";
  $("view-lessons").innerHTML=html;
  renderLessonList();
  $("cta-continue").addEventListener("click",function(){ openLesson(nextLesson()); });
  $("cta-games").addEventListener("click",function(){ showView("games"); });
  var debounce;
  $("lesson-q").addEventListener("input",function(){
    $("lesson-q-clear").classList.toggle("show",!!this.value);
    clearTimeout(debounce); var v=this.value;
    debounce=setTimeout(function(){ homeState.q=v; renderLessonList(); },110);
  });
  $("lesson-q-clear").addEventListener("click",function(){
    homeState.q=""; $("lesson-q").value=""; this.classList.remove("show");
    renderLessonList(); $("lesson-q").focus();
  });
  document.querySelectorAll("[data-home-filter]").forEach(function(btn){
    btn.addEventListener("click",function(){
      homeState.filter=btn.dataset.homeFilter;
      document.querySelectorAll("[data-home-filter]").forEach(function(x){
        x.setAttribute("aria-pressed",x===btn?"true":"false");
      });
      renderLessonList();
    });
  });
  $("expand-all").addEventListener("click",function(){
    bookSlots().forEach(function(b){
      bookVolumes(b).forEach(function(v){ homeState.open[b+"-"+v]=true; });
    });
    renderLessonList();
  });
  $("collapse-all").addEventListener("click",function(){
    /* Sentinel key: renderHome only auto-opens the next volume when
       nothing was ever chosen, so collapsing stays collapsed. */
    homeState.open={"-":false};
    renderLessonList();
  });
}

/* ================= Lesson view ================= */
var currentLesson=-1;
var lessonPrefs=Object.assign({speed:1,speedV2:false,chars:true,jyut:true,trad:true,gloss:false,trans:false,lyricsChars:true,lyricsJyut:true,lyricsTrans:true,lyricsVocab:true,lyricsNotes:true,theme:"light",avatar:-1,fontScale:1}, initial.lessonPrefs||{});
/* Same for the theme: remembered on this device for first paint. */
{
  try{
    var localTheme=window.localStorage.getItem("cantonese-theme");
    if(localTheme) lessonPrefs.theme=localTheme;
    var localFont=window.localStorage.getItem("cantonese-font-scale");
    if(localFont) lessonPrefs.fontScale=clampFontScale(+localFont);
  }catch(e){}
}
lessonPrefs.theme=validTheme(lessonPrefs.theme);
lessonPrefs.fontScale=clampFontScale(lessonPrefs.fontScale);
/* x1 is the default speed everywhere. Learners saved before this change
   (old 0.85 default) move to x1 once; any speed chosen afterwards —
   including 0.85 — is kept. */
if(!lessonPrefs.speedV2){ lessonPrefs.speed=1; lessonPrefs.speedV2=true; persist(); }
var playback={mode:null,section:-1,line:-1,paused:false,audioEl:null,token:0};

var syncLoopTimer=null;
function stopPlayback(){
  playback.token++; playback.mode=null; playback.paused=false;
  if(syncLoopTimer){ clearInterval(syncLoopTimer); syncLoopTimer=null; }
  stopSpeech();
  document.querySelectorAll("audio.audiobar").forEach(function(a){ a.pause(); });
  document.querySelectorAll(".line.playing").forEach(function(el){ el.classList.remove("playing"); });
  updatePlayButtons();
}
function sectionLines(secIdx){
  return document.querySelectorAll('.script-sec[data-sec="'+secIdx+'"] .line');
}
function highlightLine(secIdx,lineIdx,scroll){
  document.querySelectorAll(".line.playing").forEach(function(el){ el.classList.remove("playing"); });
  var els=sectionLines(secIdx);
  if(els[lineIdx]){
    els[lineIdx].classList.add("playing");
    if(scroll){
      var rect=els[lineIdx].getBoundingClientRect();
      if(rect.top<70||rect.bottom>window.innerHeight-40)
        els[lineIdx].scrollIntoView({block:"center",behavior:"smooth"});
    }
  }
  playback.section=secIdx; playback.line=lineIdx;
}
function markHeard(secIdx,lineIdx){
  if(currentLesson<0) return;
  if(!progress.linesHeard[currentLesson]) progress.linesHeard[currentLesson]={};
  progress.linesHeard[currentLesson][secIdx+":"+lineIdx]=1; persist();
}
function speakerStyle(sp,map){
  if(!sp) return "";
  if(!(sp in map)) map[sp]=Object.keys(map).length;
  return " s"+(map[sp]%4);
}
function headingLabel(h){
  var m=h.match(/^Dialogue\s*(\d+)$/i);
  if(m) return t("dialogue")+" "+m[1];
  if(/^Narration$/i.test(h)) return t("narration");
  return h;
}
function openLesson(i,keepScroll){
  stopPlayback();
  currentLesson=i; progress.visited[i]=1; progress.lastLesson=i; persist();
  var L=LESSONS[i], meta=DATA.lessons[i];
  var html='<div class="wrap lesson-top" id="lesson-root">'
    +'<button class="backbtn" id="back-lessons">'+esc(t("backToLessons"))+"</button>"
    /* Lesson cover: soft pastel band in the lesson's thematic tone,
       its pictogram in a white circle, two faint flower/bow accents. */
    +'<header class="lesson-cover cover-'+ICON_TONES[i%ICON_TONES.length]+'">'
    +'<span class="cover-deco deco-flower" aria-hidden="true">'+icon("flower")+"</span>"
    +'<span class="cover-deco deco-bow" aria-hidden="true">'+icon("bow")+"</span>"
    +'<div class="cover-txt">'
    +'<p class="eyebrow cover-eyebrow">'+esc(bookTitle(meta.book))+" · "+esc(t("volume"))+" "+meta.vol+" · "+esc(t("lesson"))+" "+meta.n+"</p>"
    +'<h1 class="lesson-title">'+esc(L.t)+"</h1>"
    +'<p class="lesson-eng" data-tr="'+esc(L.e)+'">'+esc(L.e)+"</p>"
    +'<div class="lesson-meta">'+audioBadgesHTML(i,false)
    +'<span class="badge voice">'+lessonLineCount(i)+" "+esc(t("lines"))+"</span>"
    +'<span class="badge voice">'+lessonVocabCount(i)+" "+esc(t("words"))+"</span>"
    + (progress.done[i]?'<span class="badge doneb">'+esc(t("completed"))+"</span>":"")
    +"</div></div>"
    +'<span class="cover-icon tone-'+ICON_TONES[i%ICON_TONES.length]+'" aria-hidden="true">'
    +icon(LESSON_ICONS[i]||"book")+"</span>"
    + "</header>"
    +lessonIllustrationHTML(i)
    +'<div class="controls" role="group">'
    +'<span class="group"><span class="glabel">'+esc(t("speed"))+'</span><span class="seg" id="speed-seg">'
    + [0.6,0.85,1,1.2].map(function(s){
        return '<button data-speed="'+s+'" aria-pressed="'+(lessonPrefs.speed===s)+'">'+s+"×</button>";
      }).join("")+"</span></span>"
    +'<span class="group">'
    +'<button class="toggle" id="tg-chars" aria-pressed="'+lessonPrefs.chars+'">'+esc(t("showChars"))+"</button>"
    +'<button class="toggle" id="tg-jyut" aria-pressed="'+lessonPrefs.jyut+'">'+esc(t("showJyut"))+"</button>"
    +'<button class="toggle" id="tg-trad" aria-pressed="'+lessonPrefs.trad+'">'+esc(t("showTrad"))+"</button>"
    +'<button class="toggle" id="tg-gloss" aria-pressed="'+lessonPrefs.gloss+'">'+esc(t("wordHelp"))+"</button>"
    +'<button class="toggle" id="tg-trans" aria-pressed="'+lessonPrefs.trans+'">'+icon("languages")+esc(t("showTrans"))+"</button>"
    +"</span></div>"
    +'<p class="audiohint" id="lesson-hint">'+esc(t(lessonHasAudio(i)?"tapLineOriginal":"tapLine"))+"</p>"
    +"";

  var noteKeep=lessonNoteKeepSet(i);
  var secIdx=-1, pendingHeading=null;
  L.b.forEach(function(b,bi){
    if(b[0]==="h"){
      var nextBlock=L.b[bi+1];
      if(nextBlock&&nextBlock[0]==="n"&&noteKeep&&!noteKeep["orig:"+(bi+1)]){
        /* This note already appeared earlier in the same book:
           skip its heading too, no empty framed section. */
        pendingHeading="suppressed-note";
      } else if(/grammar|note|comment|pronunciation|affirmation/i.test(b[1]) && b[1].length<90){
        html+='<div class="note-sec"><h3>'+esc(headingLabel(b[1]))+"</h3>";
        pendingHeading="note";
      } else {
        pendingHeading=b[1];
      }
    } else if(b[0]==="n"){
      if(pendingHeading==="suppressed-note"
        ||(noteKeep&&!noteKeep["orig:"+bi])){
        pendingHeading=null;
      } else if(pendingHeading==="note"){
        html+=b[1].map(function(x){return '<p data-tr="'+esc(x)+'">'+esc(x)+"</p>"}).join("")+"</div>";
        pendingHeading=null;
      } else {
        html+='<div class="note-sec"><h3>'+esc(t("notes"))+"</h3>"
          +b[1].map(function(x){return '<p data-tr="'+esc(x)+'">'+esc(x)+"</p>"}).join("")+"</div>";
      }
    } else if(b[0]==="s"){
      secIdx++;
      var title=pendingHeading && pendingHeading!=="note" ? headingLabel(pendingHeading) : t("dialogue");
      pendingHeading=null;
      var spMap={};
      var secOriginal=sectionHasOriginal(b);
      html+='<section class="script-sec'+(secOriginal?" has-original":" generated-only")
        +'" data-sec="'+secIdx+'"><div class="sec-head"><h3>'+esc(title)
        +' <span class="audio-badge '+(secOriginal?"original":"generated")+'">'
        +icon(secOriginal?"headphones":"sparkles")
        +esc(t(secOriginal?"originalSection":"generatedSection"))+"</span></h3>"
        +'<div class="sec-tools"><button class="toolbtn" data-play-sec="'+secIdx+'">'+icon("play")+esc(t("playAll"))+"</button>"
        +'<button class="toolbtn alt" data-pause-sec="'+secIdx+'" hidden>'+esc(t("pause"))+"</button>"
        +'<button class="toolbtn stop" data-stop-sec="'+secIdx+'" hidden>'+esc(t("stop"))+"</button></div></div>";
      if(b[2]){
        var timing=sectionTiming(b);
        if(timing&&timing.mismatch){
          html+='<p class="audiohint mismatch">'+icon("sparkles")+esc(t("originalMismatch"))+"</p>";
        } else {
          html+='<audio class="audiobar" controls playsinline preload="auto" src="'+esc(playableAudioUrl(b[2]))+'" data-audio-sec="'+secIdx+'" aria-label="'+esc(t("originalRec"))+'"></audio>'
            +'<p class="audiohint audio-error" data-audio-error="'+secIdx+'" hidden>'+esc(t("audioDriveFailed"))+"</p>"
            +'<p class="audiohint original-hint">'+icon("headphones")+esc(t("originalRec"))
            +" · "+esc(t("tapOriginalLine"))+" · ▶ "+esc(t("playGeneratedLine"))+"</p>";
        }
      }
      b[1].forEach(function(row,li){
        var sp=row[0], chars=row[1], jyut=row[2];
        html+='<div class="line" data-sec="'+secIdx+'" data-line="'+li+'" tabindex="0" role="button" aria-label="'
          +esc(t(secOriginal?"tapOriginalLine":"listenGenerated"))+": "+esc(chars)+'">'
          +'<button class="play generated-play" data-play-line="'+secIdx+":"+li
          +'" title="'+esc(t("playGeneratedLine"))+'" aria-label="'
          +esc(t("listenGenerated"))+": "+esc(chars)+'">'+icon("sparkles")+'</button>'
          +'<div class="body">'
          +'<span class="line-audio-badges">'
          +(secOriginal
            ? '<span class="audio-badge original mini">'+icon("headphones")+esc(t("audioOriginalShort"))+"</span>"
            : "")
          +'<span class="audio-badge generated mini">'+icon("sparkles")+esc(t("audioGeneratedShort"))+"</span></span>"
          + (sp?'<span class="speaker'+speakerStyle(sp,spMap)+'"><span class="sp-dot"></span>'+esc(sp)
              +(function(){var g=speakerGender(secIdx,sp);
                return g?'<span class="sp-gender" title="'+esc(t(g==="f"?"femaleVoice":"maleVoice"))+'">'+(g==="f"?"♀":"♂")+"</span>":"";})()
              +"</span>":"")
          +'<div class="chars">'+esc(chars)+"</div>"
          + (jyut?'<div class="jyut">'+esc(jyut)+"</div>":"")
          + (row[3]?'<div class="line-manual-trans">'+esc(row[3])+"</div>":"")
          +'<button type="button" class="trans-btn" data-trans-btn="'+secIdx+":"+li
          +'" aria-pressed="false" aria-label="'+esc(t("showLineTrans"))+": "+esc(chars)+'">'
          +icon("languages")+"<span>"+esc(t("showTrans"))+"</span></button>"
          +'<div class="line-trans" data-line-trans="'+secIdx+":"+li+'" hidden></div>'
          +'<div class="gloss" data-gloss="'+secIdx+":"+li+'" hidden></div>'
          +"</div></div>";
      });
      html+="</section>";
    } else if(b[0]==="c"){
      /* Vocabulary blocks are not shown in the lesson any more: the
         per-line word help (gloss) covers the same words. The data
         still feeds vocabulary search, games and the gloss itself. */
      if(pendingHeading==="note"){ html+="</div>"; pendingHeading=null; }
    }
  });
  if(pendingHeading==="note") html+="</div>";

  /* Teacher additions: extra vocab / grammar / culture, in their own
     clearly labelled section after the original lesson content. */
  var tn=TEACHER_NOTES[i];
  if(tn){
    html+='<section class="teacher-sec"><div class="sec-head"><h3>'+icon("pen")
      +esc(t("teacherAdditions"))
      +' <span class="teacher-badge">'+icon("sparkles")+esc(t("teacherBadge"))+"</span></h3></div>"
      +'<p class="teacher-note">'+esc(t("teacherNoteFull"))+"</p>"
      +'<h4 class="teacher-sub">'+esc(t("teacherVocab"))+"</h4>"
      +'<div class="teacher-vocab">'+tn.vocab.map(function(v){
          var ov=vocabOverrides[v[0]+"|"+(v[1]||"")];
          if(ov&&ov.deleted) return "";
          if(ov) v=[ov.chars,ov.jyut||"",ov.meaning||v[2]];
          var entry={chars:v[0],jyut:v[1]};
          return '<div class="teacher-word"><div class="tw-main"><span class="tw-chars zh">'
            +esc(v[0])+'</span> <span class="tw-jyut">'+esc(v[1])+"</span>"
            +'<span class="tw-gloss" data-tr="'+esc(v[2])+'">'+esc(v[2])+"</span></div>"
            +'<span class="card-actions"><button class="markbtn'+(isMarked(entry)?" on":"")
            +'" data-teacher-mark="'+esc(v[0])+"|"+esc(v[1])
            +'" aria-pressed="'+isMarked(entry)+'" title="'+esc(t(isMarked(entry)?"markedWord":"markWord"))
            +'" aria-label="'+esc(t(isMarked(entry)?"unmarkWord":"markWord"))+" "+esc(v[0])+'">'
            +icon("bookmark")+"</button>"
            +'<button class="speak generated-speak" data-say="'+esc(cleanForSpeech(v[0]))
            +'" title="'+esc(t("playGeneratedLine"))+'" aria-label="'+esc(t("listenGenerated"))+" "+esc(v[0])
            +'">'+icon("sparkles")+"</button></span></div>";
        }).join("")+"</div>"
      +(!noteKeep||noteKeep["teacher-grammar"]
        ? '<h4 class="teacher-sub">'+esc(t("teacherGrammar"))+"</h4>"
          +'<p class="teacher-p" data-tr="'+esc(tn.grammar)+'">'+esc(tn.grammar)+"</p>"
        : "")
      +(!noteKeep||noteKeep["teacher-culture"]
        ? '<h4 class="teacher-sub">'+esc(t("teacherCulture"))+"</h4>"
          +'<p class="teacher-p" data-tr="'+esc(tn.culture)+'">'+esc(tn.culture)+"</p>"
        : "")
      +regionTeacherHTML(i,noteKeep)
      +"</section>";
  } else if(moduleSettings.teacherRegion.enabled){
    html+='<section class="teacher-sec"><div class="sec-head"><h3>'+icon("pen")
      +esc(t("teacherAdditions"))+"</h3></div>"
      +regionTeacherHTML(i,noteKeep)+"</section>";
  }

  var vis=visibleLessons(), pos=vis.indexOf(i);
  var prevI=pos>0?vis[pos-1]:-1, nextI=pos>-1&&pos<vis.length-1?vis[pos+1]:-1;
  /* Sticky action bar: previous / complete / next stay within thumb
     reach through the whole lesson instead of only at the very end. */
  html+='<nav class="lesson-foot" aria-label="'+esc(t("lessonNav"))+'">'
    +'<button class="navbtn" id="prev-lesson" '+(prevI<0?"disabled":"")+">"+esc(t("prevLesson"))+"</button>"
    +'<button class="completebtn'+(progress.done[i]?" done":"")+'" id="complete-lesson">'
    +(progress.done[i]?"":icon("check"))+esc(progress.done[i]?t("doneBtn"):t("markDone"))+"</button>"
    +'<button class="navbtn" id="next-lesson" '+(nextI<0?"disabled":"")+">"+esc(t("nextLesson"))+"</button>"
    +"</nav></div>";

  $("view-lesson").innerHTML=html;
  applyLessonPrefs();
  showView("lesson");
  /* Preload this lesson's audios in the background (original
     recordings + generated lines) so playback is instant. */
  queueBackgroundAudio(collectLessonAudioItems(i));
  if(keepScroll) window.scrollTo({top:0});

  $("back-lessons").addEventListener("click",function(){ stopPlayback(); renderHome(); showView("lessons"); });
  if(prevI>-1) $("prev-lesson").addEventListener("click",function(){ openLesson(prevI); });
  if(nextI>-1) $("next-lesson").addEventListener("click",function(){ openLesson(nextI); });
  $("complete-lesson").addEventListener("click",function(){
    if(!progress.done[i]){ progress.done[i]=1; addXP(50); persist(); toast(t("toastDone")); }
    openLesson(i,true); renderHome();
  });
  document.querySelectorAll("[data-teacher-mark]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var parts=btn.dataset.teacherMark.split("|");
      var entry={chars:parts[0],jyut:parts[1]||""};
      var now=toggleMarked(entry);
      btn.classList.toggle("on",now);
      btn.setAttribute("aria-pressed",String(now));
      btn.title=t(now?"markedWord":"markWord");
      btn.setAttribute("aria-label",t(now?"unmarkWord":"markWord")+" "+entry.chars);
      toast(t(now?"wordMarked":"wordUnmarked"));
    });
  });
  document.querySelectorAll("#speed-seg button").forEach(function(btn){
    btn.addEventListener("click",function(){
      lessonPrefs.speed=+btn.dataset.speed; persist();
      document.querySelectorAll("#speed-seg button").forEach(function(x){
        x.setAttribute("aria-pressed", x===btn ? "true":"false"); });
      document.querySelectorAll("audio.audiobar").forEach(function(a){ a.playbackRate=lessonPrefs.speed; });
    });
  });
  [["tg-chars","chars"],["tg-jyut","jyut"],["tg-trad","trad"],["tg-gloss","gloss"]].forEach(function(pair){
    $(pair[0]).addEventListener("click",function(){
      lessonPrefs[pair[1]]=!lessonPrefs[pair[1]]; persist();
      this.setAttribute("aria-pressed", lessonPrefs[pair[1]] ? "true":"false");
      applyLessonPrefs();
    });
  });
  $("tg-trans").addEventListener("click",function(){
    lessonPrefs.trans=!lessonPrefs.trans; persist();
    this.setAttribute("aria-pressed", lessonPrefs.trans ? "true":"false");
    Object.keys(lineTransShown).forEach(function(k){
      if(k.indexOf(i+":")===0) delete lineTransShown[k];
    });
    renderLineTranslations();
  });
  document.querySelectorAll("[data-trans-btn]").forEach(function(btn){
    btn.addEventListener("click",function(ev){
      ev.stopPropagation();
      var parts=btn.dataset.transBtn.split(":");
      var key=i+":"+parts[0]+":"+parts[1];
      lineTransShown[key]=!isLineTransShown(+parts[0],+parts[1]);
      renderLineTranslations();
    });
  });
  document.querySelectorAll("[data-play-sec]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var sec=+btn.dataset.playSec;
      if(!playOriginalSection(sec,0)) playSection(sec,0);
    });
  });
  document.querySelectorAll("[data-pause-sec]").forEach(function(btn){
    btn.addEventListener("click",function(){ togglePause(); });
  });
  document.querySelectorAll("[data-stop-sec]").forEach(function(btn){
    btn.addEventListener("click",function(){ stopPlayback(); });
  });
  document.querySelectorAll(".line").forEach(function(el){
    el.addEventListener("click",function(ev){
      if(ev.target.closest(".gloss button")||ev.target.closest("[data-trans-btn]")) return;
      var sec=+el.dataset.sec, li=+el.dataset.line;
      if((!lessonPrefs.chars||!lessonPrefs.jyut) && !el.classList.contains("revealed")){
        el.classList.add("revealed");
      }
      if(ev.target.closest("[data-play-line]")){ playLine(sec,li); return; }
      if(!playOriginalSection(sec,li)) playLine(sec,li);
    });
    el.addEventListener("keydown",function(ev){
      if(ev.target.closest("button")) return;
      if(ev.key==="Enter"||ev.key===" "){ ev.preventDefault(); el.click(); }
    });
  });
  document.querySelectorAll("audio.audiobar").forEach(function(a){
    a.playbackRate=lessonPrefs.speed;
    a.addEventListener("play",function(){
      stopSpeech();
      playback.mode="audio"; playback.section=+a.dataset.audioSec; playback.audioEl=a;
      playback.paused=false;
      document.querySelectorAll("audio.audiobar").forEach(function(x){ if(x!==a) x.pause(); });
      updatePlayButtons();
      startSyncLoop(a);
      syncAudioHighlight(a);
    });
    a.addEventListener("error",function(){
      /* Clean fallback when the original file cannot load (e.g.
         a Google Drive file that is not shared publicly): say so
         once, the generated-voice buttons keep working. */
      var hint=document.querySelector('[data-audio-error="'+a.dataset.audioSec+'"]');
      if(hint) hint.hidden=false;
    },true);
    a.addEventListener("timeupdate",function(){ syncAudioHighlight(a); });
    a.addEventListener("seeked",function(){ syncAudioHighlight(a); });
    a.addEventListener("pause",function(){
      if(playback.mode==="audio"&&playback.audioEl===a){
        playback.paused=true; updatePlayButtons();
      }
    });
    a.addEventListener("ended",function(){
      document.querySelectorAll(".line.playing").forEach(function(el){ el.classList.remove("playing"); });
      playback.mode=null; playback.paused=false; updatePlayButtons();
      var sec=+a.dataset.audioSec;
      sectionLines(sec).forEach(function(_,li){ markHeard(sec,li); });
    });
  });
  renderGloss();
  renderLineTranslations();
}
function applyLessonPrefs(){
  var root=$("lesson-root"); if(!root) return;
  root.classList.toggle("hide-chars",!lessonPrefs.chars);
  root.classList.toggle("hide-jyut",!lessonPrefs.jyut);
  root.classList.toggle("hide-trad",!lessonPrefs.trad);
  $("lesson-hint").textContent = (!lessonPrefs.chars||!lessonPrefs.jyut) ? t("tapReveal")
    : t(lessonHasAudio(currentLesson)?"tapLineOriginal":"tapLine");
  renderGloss();
}
function renderGloss(){
  document.querySelectorAll("[data-gloss]").forEach(function(el){
    if(!lessonPrefs.gloss){ el.hidden=true; el.innerHTML=""; return; }
    var parts=el.dataset.gloss.split(":"), sec=+parts[0], li=+parts[1];
    var row=scriptRow(sec,li); if(!row){ el.hidden=true; return; }
    var g=glossFor(row[1]);
    if(!g.length){ el.hidden=true; return; }
    el.hidden=false;
    el.innerHTML=g.map(function(x){
      /* Every meaning, in full — never truncated with an ellipsis. */
      var trads=x.entry.trads.map(function(tr){
        return '<span data-tr="'+esc(tr)+'">'+esc(tr)+"</span>";
      }).join("; ");
      return '<button data-say="'+esc(x.text)+'"><b>'+esc(x.text)+"</b> <span>"
        +esc(x.entry.jyut)+(trads?" · "+trads:"")+"</span></button>";
    }).join("");
  });
}
function scriptSections(){
  var secs=[];
  LESSONS[currentLesson].b.forEach(function(b){ if(b[0]==="s") secs.push(b); });
  return secs;
}
function scriptRow(sec,li){ var s=scriptSections()[sec]; return s?s[1][li]:null; }
/* Sentence-by-sentence translation: shown per line (button on each
   replica) or for the whole lesson (Translation toggle, remembered in
   lessonPrefs). Translations come from the server cache in the current
   interface language; a lesson is fetched once, in dialogue context. */
var lineTransShown={}, lineTransLoading={};
function isLineTransShown(sec,li){
  var key=currentLesson+":"+sec+":"+li;
  return key in lineTransShown ? !!lineTransShown[key] : !!lessonPrefs.trans;
}
function collectLessonLines(){
  var out=[], secIdx=-1, pendingHeading=null;
  LESSONS[currentLesson].b.forEach(function(b){
    if(b[0]==="h"){
      pendingHeading=/grammar|note|comment|pronunciation|affirmation/i.test(b[1])&&b[1].length<90
        ? "note" : b[1];
    } else if(b[0]==="s"){
      secIdx++;
      var title=pendingHeading&&pendingHeading!=="note"?headingLabel(pendingHeading):t("dialogue");
      pendingHeading=null;
      b[1].forEach(function(row,li){
        out.push({id:currentLesson+":"+secIdx+":"+li,sec:secIdx,li:li,
          speaker:row[0]||"",chars:row[1]||"",jyut:row[2]||"",section:title});
      });
    }
  });
  return out;
}
function ensureLineTranslations(){
  if(currentLesson<0) return;
  var forLang=lang, lesson=currentLesson;
  var loadKey=forLang+"|"+lesson;
  if(lineTransLoading[loadKey]) return;
  var lines=collectLessonLines();
  var missing=lines.filter(function(l){
    if(!isLineTransShown(l.sec,l.li)) return false;
    var entry=lineTransCache[forLang+"|"+l.id+"|"+l.chars];
    return !entry || (entry.error && Date.now()-entry.error>5000);
  });
  if(!missing.length) return;
  lineTransLoading[loadKey]=1;
  services.translateSentences(forLang,
    LESSONS[lesson].t+" — "+LESSONS[lesson].e,
    lines.map(function(l){
      return {id:l.id,speaker:l.speaker,chars:l.chars,jyut:l.jyut,section:l.section};
    })).then(function(res){
      (res.items||[]).forEach(function(item){
        var line=lines.filter(function(l){return l.id===item.id})[0];
        if(!line) return;
        lineTransCache[forLang+"|"+item.id+"|"+line.chars]=item.ok
          ? {text:item.text,note:item.note} : {error:Date.now()};
      });
    }).catch(function(){
      lines.forEach(function(l){
        var k=forLang+"|"+l.id+"|"+l.chars;
        if(!lineTransCache[k]||!lineTransCache[k].text)
          lineTransCache[k]={error:Date.now()};
      });
    }).then(function(){
      delete lineTransLoading[loadKey];
      if(currentLesson===lesson&&lang===forLang) renderLineTranslations();
    });
}
function renderLineTranslations(){
  if(currentLesson<0) return;
  document.querySelectorAll("[data-line-trans]").forEach(function(el){
    var parts=el.dataset.lineTrans.split(":"), sec=+parts[0], li=+parts[1];
    var shown=isLineTransShown(sec,li);
    var btn=document.querySelector('[data-trans-btn="'+sec+":"+li+'"]');
    if(btn){
      btn.setAttribute("aria-pressed",shown?"true":"false");
      btn.classList.toggle("on",shown);
      var label=btn.querySelector("span");
      if(label) label.textContent=shown?t("hideLineTrans"):t("showTrans");
    }
    if(!shown){ el.hidden=true; el.innerHTML=""; return; }
    var row=scriptRow(sec,li);
    var entry=row?lineTransCache[lang+"|"+currentLesson+":"+sec+":"+li+"|"+row[1]]:null;
    el.hidden=false;
    if(entry&&entry.text){
      el.innerHTML='<p class="ttext">'+esc(entry.text)+"</p>"
        +(entry.note?'<p class="tnote"><b>'+esc(t("teacherNote"))+(lang==="fr"?" :":":")+"</b> "+esc(entry.note)+"</p>":"");
    } else if(entry&&entry.error){
      el.innerHTML='<p class="ttext tmuted">'+esc(t("transUnavailable"))+"</p>";
    } else {
      el.innerHTML='<p class="ttext tmuted">'+esc(t("translatingLine"))+"</p>";
    }
  });
  ensureLineTranslations();
}
/* Voice gender of a dialogue character. Explicit clues first: known
   names, roles (先生/太太/小姐/爸爸/媽媽/妹…), vocatives (錢先生，
   趙太，「小姐，…」), self-references (我老公 → feminine, 我老婆 →
   masculine) and spouse mentions (asking 張 about 張太 means 張 is the
   husband; asking 李 about 李生 means 李 is the wife). When a dialogue
   gives no clue — the many A/B dialogues — the two interlocutors are
   still given contrasting feminine/masculine voices, like a textbook
   recording, instead of one neutral voice for everybody. */
var KNOWN_GENDER={charlotte:"f",john:"m",wayne:"m","park soo-young":"f",
  "李愛美":"f","愛美":"f","王珍妮":"f","珍妮":"f","真真":"f","王美英":"f","美英":"f","文美":"f",
  "大明":"m","王大文":"m","大文":"m","李東尼":"m","東尼":"m","李文德":"m","文德":"m","文生":"m"};
function baseSpeaker(sp){ return (sp||"").replace(/[（(].*$/,"").trim(); }
function sectionSpeakers(sec){
  var out=[];
  ((scriptSections()[sec]||[[],[]])[1]||[]).forEach(function(r){
    var n=baseSpeaker(r[0]);
    if(n&&out.indexOf(n)<0) out.push(n);
  });
  return out;
}
function explicitGender(sec,sp){
  var name=baseSpeaker(sp);
  if(!name){
    var rows=(scriptSections()[sec]||[[],[]])[1]||[];
    var text=rows.map(function(r){return r[1]||""}).join(" ");
    if(/我係\s*Charlotte/i.test(text)) return "f";
    if(/我係\s*(John|Wayne)/i.test(text)) return "m";
    return "";
  }
  var known=KNOWN_GENDER[name.toLowerCase()]||KNOWN_GENDER[name];
  if(known) return known;
  if(/太太|小姐|媽媽|媽咪|妹|姐姐|家姐|女仔/.test(name)) return "f";
  if(/先生|爸爸|哥哥|弟弟|細佬|男仔/.test(name)||/生$/.test(name)) return "m";
  var secs=scriptSections(), rows=(secs[sec]&&secs[sec][1])||[];
  var allRows=[];
  secs.forEach(function(s){ s[1].forEach(function(r){ allRows.push(r); }); });
  var speakers=sectionSpeakers(sec);
  /* Surname-only speaker identified by full name in the dialogue
     (李 = 李文德, 王 = 王美英 in that lesson). */
  if(name.length===1){
    var givenF=["愛美","珍妮","美英"], givenM=["文德","大文","東尼"];
    for(var a=0;a<allRows.length;a++){
      var txt=(allRows[a][1]||"").replace(/\s+/g,"");
      if(givenF.some(function(g){return txt.indexOf(name+g)>-1})) return "f";
      if(givenM.some(function(g){return txt.indexOf(name+g)>-1})) return "m";
    }
  }
  for(var j=0;j<rows.length;j++){
    var row=rows[j], line=(row[1]||"").replace(/\s+/g,"");
    var speaker=baseSpeaker(row[0]);
    if(speaker===name){
      if(/我太太|我老婆/.test(line)) return "m";
      if(/我先生|我老公/.test(line)) return "f";
    } else if(speaker){
      /* Vocative addressing this character. */
      if(name.length===1){
        if(new RegExp("^"+name+"(小姐|太太|太)[,，]").test(line)) return "f";
        if(new RegExp("^"+name+"(先生|生)[,，]").test(line)) return "m";
        /* Spouse mentioned in third person while talking to them. */
        var spouseF=name+"太", spouseM=name+"生";
        if(speakers.indexOf(spouseF)<0 && speakers.indexOf(name+"太太")<0
            && line.indexOf(spouseF)>-1 && !new RegExp("^"+spouseF+"[,，]").test(line))
          return "m";
        if(speakers.indexOf(spouseM)<0 && speakers.indexOf(name+"先生")<0
            && new RegExp(spouseM+"(?![活日意])").test(line)
            && !new RegExp("^"+spouseM+"[,，]").test(line))
          return "f";
      }
      /* Bare vocative in a two-person dialogue addresses the other. */
      if(speakers.length===2){
        if(/^(小姐|太太)[,，]/.test(line)) return "f";
        if(/^先生[,，]/.test(line)||/^[一-鿿]生[,，]/.test(line)) return "m";
        if(/文生[,，]/.test(line)&&name==="B") return "m";
      }
    }
  }
  return "";
}
function speakerGender(sec,sp){
  var name=baseSpeaker(sp);
  var explicit=explicitGender(sec,sp);
  if(explicit||!name) return explicit;
  if(/A$/.test(name)&&name.length>1) return "f";
  if(/B$/.test(name)&&name.length>1) return "m";
  var speakers=sectionSpeakers(sec);
  if(speakers.length===2){
    var other=speakers.filter(function(n){return n!==name})[0];
    var otherGender=explicitGender(sec,other);
    if(otherGender) return otherGender==="f"?"m":"f";
    /* No clue at all (typical A/B dialogue): first interlocutor
       feminine, second masculine — always two distinct voices. */
    return speakers.indexOf(name)===0?"f":"m";
  }
  if(speakers.length>2){
    var unknowns=speakers.filter(function(n){return !explicitGender(sec,n)});
    var knownGenders=speakers.map(function(n){return explicitGender(sec,n)})
      .filter(function(g){return g});
    if(unknowns.length===1 && knownGenders.length
        && knownGenders.every(function(g){return g===knownGenders[0]}))
      return knownGenders[0]==="f"?"m":"f";
  }
  return "";
}
/* Stable voice choice per character within the lesson: same gender and
   same variant every time they speak, in every dialogue of the lesson.
   Generic A/B speakers are different people in each dialogue. */
function speakerVoice(sec,sp){
  var name=baseSpeaker(sp), gender=speakerGender(sec,sp);
  if(!name) return {gender:gender,variant:0};
  if(/^[A-B]$/.test(name)){
    var order=sectionSpeakers(sec);
    var same=order.filter(function(n){return speakerGender(sec,n)===gender});
    return {gender:gender,variant:Math.max(0,same.indexOf(name))};
  }
  var seen=[], variants={};
  scriptSections().forEach(function(s,si){
    s[1].forEach(function(r){
      var n=baseSpeaker(r[0]);
      if(n&&seen.indexOf(n)<0){
        seen.push(n);
        var g=speakerGender(si,r[0]);
        variants[n]={gender:g,variant:seen.filter(function(x){
          return variants[x]&&variants[x].gender===g;
        }).length};
      }
    });
  });
  if(variants[name]) return variants[name];
  var inSec=sectionSpeakers(sec);
  return {gender:gender,variant:Math.max(0,inSec.indexOf(name))};
}
function updatePlayButtons(){
  document.querySelectorAll("[data-play-sec]").forEach(function(btn){
    var sec=+btn.dataset.playSec;
    var active=(playback.mode==="tts"||playback.mode==="audio")&&playback.section===sec;
    btn.hidden=active;
    var pauseBtn=document.querySelector('[data-pause-sec="'+sec+'"]');
    var stopBtn=document.querySelector('[data-stop-sec="'+sec+'"]');
    if(pauseBtn){ pauseBtn.hidden=!active; pauseBtn.textContent=playback.paused?t("resume"):t("pause"); }
    if(stopBtn) stopBtn.hidden=!active;
  });
}
function playLine(sec,li){
  stopPlayback();
  var row=scriptRow(sec,li); if(!row) return;
  var token=playback.token;
  playback.mode="tts"; playback.section=sec; playback.line=li; playback.paused=false;
  highlightLine(sec,li,false); markHeard(sec,li); updatePlayButtons();
  var voiceChoice=speakerVoice(sec,row[0]);
  speak(row[1],{rate:lessonPrefs.speed,gender:voiceChoice.gender,variant:voiceChoice.variant,
    onend:function(){ if(playback.token===token){ playback.mode=null;
      document.querySelectorAll(".line.playing").forEach(function(el){el.classList.remove("playing")});
      updatePlayButtons(); } }});
}
function playSection(sec,fromLine){
  stopPlayback();
  var secs=scriptSections(); if(!secs[sec]) return;
  var token=playback.token;
  playback.mode="tts"; playback.section=sec; playback.paused=false;
  updatePlayButtons();
  var li=fromLine||0;
  function next(){
    if(playback.token!==token) return;
    if(li>=secs[sec][1].length){
      playback.mode=null;
      document.querySelectorAll(".line.playing").forEach(function(el){el.classList.remove("playing")});
      updatePlayButtons(); addXP(10); return;
    }
    var row=secs[sec][1][li];
    highlightLine(sec,li,true); markHeard(sec,li);
    var cur=li; li++;
    var voiceChoice=speakerVoice(sec,row[0]);
    speak(row[1],{rate:lessonPrefs.speed,gender:voiceChoice.gender,variant:voiceChoice.variant,
      onend:function(){ setTimeout(next,380); }});
  }
  next();
}
function togglePause(){
  if(cloudAudio){
    if(cloudAudio.paused){ cloudAudio.play(); playback.paused=false; }
    else { cloudAudio.pause(); playback.paused=true; }
    updatePlayButtons();
    return;
  }
  if(playback.mode==="audio"&&playback.audioEl){
    if(playback.audioEl.paused) playback.audioEl.play();
    else playback.audioEl.pause();
    return;
  }
  if(!window.speechSynthesis) return;
  try{
    if(playback.paused){
      if(typeof speechSynthesis.resume==="function") speechSynthesis.resume();
      playback.paused=false;
    } else {
      if(typeof speechSynthesis.pause==="function") speechSynthesis.pause();
      playback.paused=true;
    }
  }catch(e){ playback.paused=false; }
  updatePlayButtons();
}
/* Original recordings: per-line timings measured from the audio itself
   (see audio-timings.ts). The spoken announcement before the first line
   is skipped when starting from "Play dialogue" or a tapped line. */
function playOriginalSection(sec,fromLine){
  var secs=scriptSections();
  if(!secs[sec]||!secs[sec][2]) return false;
  var timing=sectionTiming(secs[sec]);
  if(timing&&timing.mismatch) return false;
  var a=document.querySelector('audio.audiobar[data-audio-sec="'+sec+'"]');
  if(!a) return false;
  stopPlayback();
  playback.mode="audio"; playback.section=sec; playback.audioEl=a; playback.paused=false;
  a.playbackRate=lessonPrefs.speed;
  var startAt=0;
  if(timing&&timing.lines&&timing.lines[fromLine||0])
    startAt=Math.max(0,timing.lines[fromLine||0][0]-0.05);
  try{ a.currentTime=startAt; }catch(e){ /* metadata not ready yet */ }
  var playPromise=a.play();
  if(playPromise&&playPromise.catch) playPromise.catch(function(){});
  highlightLine(sec,fromLine||0,false);
  markHeard(sec,fromLine||0);
  updatePlayButtons();
  return true;
}
function startSyncLoop(a){
  if(syncLoopTimer) clearInterval(syncLoopTimer);
  syncLoopTimer=setInterval(function(){
    if(playback.mode!=="audio"||playback.audioEl!==a||a.paused){
      clearInterval(syncLoopTimer); syncLoopTimer=null; return;
    }
    syncAudioHighlight(a);
  },120);
}
function syncAudioHighlight(a){
  var sec=+a.dataset.audioSec, secs=scriptSections();
  if(!secs[sec]) return;
  var rows=secs[sec][1];
  var timing=sectionTiming(secs[sec]);
  var idx=-1;
  if(timing&&timing.lines&&timing.lines.length===rows.length){
    var now=a.currentTime;
    for(var i=0;i<timing.lines.length;i++){
      if(now>=timing.lines[i][0]) idx=i;
      else break;
    }
    /* Before the first line (announcement) nothing is highlighted. */
    if(idx<0){
      if(playback.section===sec&&playback.line!==-1){
        document.querySelectorAll(".line.playing").forEach(function(el){
          el.classList.remove("playing");
        });
        playback.line=-1;
      }
      return;
    }
  } else {
    if(!a.duration) return;
    var weights=rows.map(function(r){ return Math.max(4,cleanForSpeech(r[1]).length); });
    var total=weights.reduce(function(x,y){return x+y},0);
    var pos=a.currentTime/a.duration*total, acc=0;
    idx=rows.length-1;
    for(var j=0;j<weights.length;j++){ acc+=weights[j]; if(pos<acc){ idx=j; break; } }
  }
  if(playback.line!==idx||playback.section!==sec){
    highlightLine(sec,idx,true); markHeard(sec,idx);
  }
}

/* ================= Vocabulary explorer ================= */
var vstate={q:"",book:"",vol:"",cat:"",cefr:"",theme:"",sort:"rel",lesson:-1,shown:60,mode:"list",listId:""};
var vresults=[], flashIdx=0, flashOrder=null;
function vscore(e,q){
  if(!q) return 1;
  var qc=normChars(q),qj=normJyut(q),qjnt=normJyutNT(q),qt=normText(q).trim(),s=0;
  if(qc&&/[^\x00-\x7F]/.test(q)){
    if(e.nChars===qc)s=Math.max(s,100);
    else if(e.nChars.indexOf(qc)===0)s=Math.max(s,80);
    else if(e.nChars.indexOf(qc)>-1)s=Math.max(s,60);
  }
  if(qj&&/[a-z]/.test(qj)){
    if(e.nJyut===qj)s=Math.max(s,95);
    else if(e.nJyut.indexOf(qj)===0)s=Math.max(s,75);
    else if(e.nJyut.indexOf(qj)>-1)s=Math.max(s,55);
    if(qjnt){
      if(e.nJyutNT===qjnt)s=Math.max(s,90);
      else if(e.nJyutNT.indexOf(qjnt)===0)s=Math.max(s,70);
      else if(e.nJyutNT.indexOf(qjnt)>-1)s=Math.max(s,50);
    }
  }
  if(qt){
    var words=qt.split(/\s+/);
    var qzh=foldSimplified(qt);
    [e.nTrad,e.nTradFr||"",e.nTradZh||""].forEach(function(field){
      if(!field) return;
      var qf=field===e.nTradZh?qzh:qt;
      var wf=qf.split(/\s+/);
      if(wf.every(function(w){return field.indexOf(w)>-1})){
        if(field===qf)s=Math.max(s,92);
        else if(new RegExp("(^|[^a-z])"+qf.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).test(field))s=Math.max(s,72);
        else s=Math.max(s,52);
      }
    });
  }
  return s;
}
function activeList(){
  if(!vstate.listId||vstate.listId==="marked") return null;
  return learning.lists.filter(function(l){return l.id===vstate.listId})[0]||null;
}
function vcompute(){
  var q=vstate.q.trim(); vresults=[];
  var list=activeList();
  var listKeys=list?{}:null;
  if(list) list.wordKeys.forEach(function(k){ listKeys[k]=1; });
  ENTRIES.forEach(function(e){
    if(vstate.listId==="marked"&&!isMarked(e))return;
    if(listKeys&&!listKeys[wordKey(e)])return;
    if(vstate.lesson>-1&&e.lessons.indexOf(vstate.lesson)<0)return;
    if(vstate.cefr&&e.cefr!==vstate.cefr)return;
    if(vstate.cat&&e.cats.indexOf(vstate.cat)<0)return;
    if(vstate.theme&&e.theme!==vstate.theme)return;
    if(vstate.book!==""||vstate.vol!==""){
      var ok=e.lessons.some(function(li){ var l=DATA.lessons[li];
        return (vstate.book===""||l.book===+vstate.book)&&(vstate.vol===""||l.vol===+vstate.vol); });
      if(!ok)return;
    }
    var sc=vscore(e,q);
    if(sc>0)vresults.push({e:e,sc:sc});
  });
  var by={
    rel:function(a,b){return b.sc-a.sc||b.e.occ-a.e.occ||cmpStr(a.e.nJyut,b.e.nJyut)},
    jyut:function(a,b){return cmpStr(a.e.nJyut,b.e.nJyut)||cmpStr(a.e.chars,b.e.chars)},
    chars:function(a,b){return cmpStr(a.e.chars,b.e.chars,"zh-Hant")},
    occ:function(a,b){return b.e.occ-a.e.occ||cmpStr(a.e.nJyut,b.e.nJyut)},
    trad:function(a,b){return cmpStr((displayTrads(a.e)[0]||"~").toLowerCase(),(displayTrads(b.e)[0]||"~").toLowerCase())},
    cefr:function(a,b){return CEFR_LEVELS.indexOf(a.e.cefr)-CEFR_LEVELS.indexOf(b.e.cefr)||b.e.occ-a.e.occ||cmpStr(a.e.nJyut,b.e.nJyut)}
  };
  vresults.sort(by[vstate.sort]||by.rel);
}
function highlight(text,q){
  var tx=esc(text); if(!q)return tx;
  var qt=q.trim();
  if(qt.length>=2&&/[a-zA-Z]/.test(qt)&&!/[^\x00-\x7F]/.test(qt)){
    return tx.replace(new RegExp("("+qt.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+")","ig"),"<mark>$1</mark>");
  }
  if(/[^\x00-\x7F]/.test(qt)) return tx.split(esc(qt)).join("<mark>"+esc(qt)+"</mark>");
  return tx;
}
function cardHTML(r){
  var e=r.e,q=vstate.q.trim();
  var shown=displayTrads(e), done=tradsTranslated(e);
  var trad=!e.trads.length?'<p class="trad" style="color:var(--muted)">—</p>'
    :e.trads.length===1?'<p class="trad" data-tr="'+esc(e.trads[0])+'"'
      +(done?' data-tr-lang="'+lang+'"':"")+">"+highlight(shown[0],q)+"</p>"
    :'<ul class="trad">'+e.trads.map(function(x,i){
        return '<li data-tr="'+esc(x)+'"'+(done?' data-tr-lang="'+lang+'"':"")+">"
          +highlight(shown[i],q)+"</li>"; }).join("")+"</ul>";
  var seen={},tags='<span class="tag cefr cefr-'+e.cefr.toLowerCase()+'" title="'
    +esc(t("cefrOf",{x:e.cefr}))+'">'+esc(e.cefr)+"</span>"
    +'<span class="tag theme-tag">'+icon("flower")+esc(t("theme_"+e.theme))+"</span>";
  e.cats.forEach(function(c){ var l=catName(c); if(!seen[l]){seen[l]=1;tags+='<span class="tag">'+esc(l)+"</span>";} });
  return '<article class="card vocab-card">'
    +'<img class="vocab-thumb" '+themedImgAttrs(VOCAB_THEME_IMAGES[e.theme],VOCAB_THEME_IMAGES_SOBER[e.theme])+' alt="'
    +esc(t("theme_"+e.theme))+'" title="'+esc(t("theme_"+e.theme))
    +'" width="640" height="448" loading="lazy" decoding="async">'
    +'<div class="vocab-card-body"><div class="card-top"><div><div class="chars'+(e.chars.length>7?" long":"")+'">'
    +highlight(e.chars,q)+"</div>"+(e.jyut?'<div class="jyut">'+esc(e.jyut)+"</div>":"")+"</div>"
    +'<span class="card-actions"><button class="markbtn'+(isMarked(e)?" on":"")+'" data-mark="'+esc(wordKey(e))
    +'" aria-pressed="'+isMarked(e)+'" title="'+esc(t(isMarked(e)?"markedWord":"markWord"))
    +'" aria-label="'+esc(t(isMarked(e)?"unmarkWord":"markWord"))+" "+esc(e.chars)+'">'+icon("bookmark")+"</button>"
    +'<button class="speak generated-speak" data-say="'+esc(cleanForSpeech(e.chars))+'" title="'+esc(t("playGeneratedLine"))+'" aria-label="'+esc(t("listenGenerated"))+" "+esc(e.chars)+'">'+icon("sparkles")+"</button></span></div>"
    +trad+'<div class="tags">'+tags+"</div></div></article>";
}
/* Learning lists: generated from the currently selected filters
   (search, CEFR, book, volume, category, lesson — or the marked
   words / an existing list when one is shown), saved per learner. */
function filtersLabel(){
  var bits=[];
  if(vstate.listId==="marked") bits.push(t("markedWords"));
  else if(activeList()) bits.push(activeList().name);
  if(vstate.q.trim()) bits.push("« "+vstate.q.trim()+" »");
  if(vstate.cefr) bits.push(vstate.cefr);
  if(vstate.book!=="") bits.push(bookTitle(+vstate.book));
  if(vstate.vol!=="") bits.push(t("volume")+" "+vstate.vol);
  if(vstate.cat) bits.push(catName(vstate.cat));
  if(vstate.theme) bits.push(t("theme_"+vstate.theme));
  if(vstate.lesson>-1) bits.push(lessonShort(vstate.lesson));
  return bits.length?bits.join(" · "):t("allWordsList");
}
function createListFromFilters(){
  vcompute();
  if(!vresults.length){ toast(t("listEmpty")); return; }
  var input=$("list-name");
  var name=(input&&input.value.trim())||filtersLabel();
  var seen={}, keys=[];
  vresults.forEach(function(r){
    var k=wordKey(r.e);
    if(!seen[k]){ seen[k]=1; keys.push(k); }
  });
  var list={id:"l"+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36),
    name:name.slice(0,120), createdAt:Date.now(),
    filters:filtersLabel().slice(0,300), wordKeys:keys.slice(0,2500)};
  learning.lists.unshift(list);
  if(learning.lists.length>60) learning.lists=learning.lists.slice(0,60);
  persist();
  if(input) input.value="";
  vstate.listId=list.id; vstate.shown=60; flashOrder=null; flashIdx=0;
  toast(t("listCreated",{name:list.name,n:fmt(list.wordKeys.length)}));
  renderVocab();
}
function deleteList(id){
  learning.lists=learning.lists.filter(function(l){return l.id!==id});
  if(vstate.listId===id) vstate.listId="";
  persist();
  toast(t("listDeleted"));
  vstate.shown=60; flashOrder=null; flashIdx=0;
  renderVocab();
}
function renderListsPanel(){
  var chips=$("lists-chips"); if(!chips) return;
  var marked=markedCount();
  $("lists-marked").textContent=marked?t("markedCount",{n:fmt(marked)}):"";
  var html='<button type="button" class="list-chip'+(vstate.listId==="marked"?" on":"")
    +'" data-list-chip="marked" aria-pressed="'+(vstate.listId==="marked")+'" title="'
    +esc(t("markedOnlyHint"))+'">'+icon("bookmark")+esc(t("markedWords"))
    +' <span class="list-chip-n">'+fmt(marked)+"</span></button>";
  learning.lists.forEach(function(l){
    html+='<span class="list-chip-wrap"><button type="button" class="list-chip'
      +(vstate.listId===l.id?" on":"")+'" data-list-chip="'+esc(l.id)
      +'" aria-pressed="'+(vstate.listId===l.id)+'" title="'+esc(t("viewList")+" — "+(l.filters||l.name))+'">'
      +icon("layers")+esc(l.name)+' <span class="list-chip-n">'+fmt(l.wordKeys.length)+"</span></button>"
      +'<button type="button" class="list-del" data-del-list="'+esc(l.id)
      +'" aria-label="'+esc(t("deleteList")+" "+l.name)+'" title="'+esc(t("deleteList"))+'">✕</button></span>';
  });
  chips.innerHTML=html;
  var create=$("create-list");
  if(create){
    create.innerHTML=icon("layers")+esc(t("createList",{n:fmt(vresults.length)}));
    create.disabled=!vresults.length;
  }
  var hint=$("lists-hint");
  if(hint) hint.textContent=learning.lists.length||marked?"":t("noListsYet");
}
function renderVocabShell(){
  ensureSearchTranslations();
  var html='<div class="wrap"><section class="block" style="margin-top:26px">'
    +'<div class="games-hero vocab-hero"><div class="games-hero-txt"><h2>'+t("vocabTitle")
    +'</h2><p class="sub">'+esc(t("vocabSub"))+'</p></div>'
    +'<img class="games-hero-img vocab-hero-img" '+themedImgAttrs(VOCAB_HERO_IMAGE,VOCAB_HERO_SOBER_IMAGE)+' alt="" loading="lazy" decoding="async"></div>'
    +'<div class="searchbar sticky-search" id="searchbar"><div class="searchbox">'
    +'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>'
    +'<input id="q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'+esc(t("searchPh"))+'" value="'+esc(vstate.q)+'">'
    +'<button class="clearbtn'+(vstate.q?" show":"")+'" id="clear" aria-label="Clear">✕</button></div></div>'
    +'<div class="hints"><span>'+esc(t("tryLabel"))+"</span>"
    +["朋友","m4 goi1","ami","merci","謝謝","thank you"].map(function(h){
        return '<button class="hint" data-q="'+esc(h)+'">'+esc(h)+"</button>"; }).join("")
    +"</div>"
    +'<div class="filters">'
    +'<div><label for="f-cefr">'+esc(t("cefrLevel"))+'</label><select id="f-cefr"><option value="">'+esc(t("allCefr"))+"</option>"
    +(function(){ var counts={};
        ENTRIES.forEach(function(e){ counts[e.cefr]=(counts[e.cefr]||0)+1; });
        return CEFR_LEVELS.map(function(l){ return [l,counts[l]||0]; });
      })().map(function(c){return '<option value="'+c[0]+'"'+(vstate.cefr===c[0]?" selected":"")+">"+c[0]+" ("+c[1]+")</option>"}).join("")
    +"</select></div>"
    +'<div><label for="f-book">'+esc(t("book"))+'</label><select id="f-book"><option value="">'+esc(t("allBooks"))+"</option>"
    +bookSlots().map(function(b){
        return '<option value="'+b+'"'+(vstate.book===String(b)?" selected":"")+">"+esc(bookTitle(b))+"</option>";
      }).join("")+"</select></div>"
    +'<div><label for="f-vol">'+esc(t("volume"))+'</label><select id="f-vol"><option value="">'+esc(t("all"))+"</option>"
    +(function(){ var vols={};
        visibleLessons().forEach(function(i){ vols[DATA.lessons[i].vol]=1; });
        return Object.keys(vols).map(Number).sort(function(a,b){return a-b});
      })().map(function(v){return '<option value="'+v+'"'+(vstate.vol==String(v)?" selected":"")+">"+esc(t("volume"))+" "+v+"</option>"}).join("")
    +"</select></div>"
    +'<div><label for="f-cat">'+esc(t("category"))+'</label><select id="f-cat"><option value="">'+esc(t("allCats"))+"</option>"
    +(function(){ var counts={};
        ENTRIES.forEach(function(e){ e.cats.forEach(function(c){ counts[c]=(counts[c]||0)+1; }); });
        return Object.keys(counts).sort(cmpStr).map(function(c){ return [c,counts[c]]; });
      })().map(function(c){return '<option value="'+esc(c[0])+'"'+(vstate.cat===c[0]?" selected":"")+">"+esc(catName(c[0]))+" ("+c[1]+")</option>"}).join("")
    +"</select></div>"
    +'<div><label for="f-theme">'+esc(t("themeFilter"))+'</label><select id="f-theme"><option value="">'+esc(t("allThemes"))+"</option>"
    +(function(){ var counts={};
        ENTRIES.forEach(function(e){ counts[e.theme]=(counts[e.theme]||0)+1; });
        return Object.keys(VOCAB_THEME_IMAGES).filter(function(th){return counts[th]})
          .map(function(th){ return [th,counts[th]]; })
          .sort(function(a,b){ return cmpStr(t("theme_"+a[0]),t("theme_"+b[0])); });
      })().map(function(c){return '<option value="'+esc(c[0])+'"'+(vstate.theme===c[0]?" selected":"")+">"+esc(t("theme_"+c[0]))+" ("+c[1]+")</option>"}).join("")
    +"</select></div>"
    +'<div><label for="f-sort">'+esc(t("sort"))+'</label><select id="f-sort">'
    +[["rel","sortRel"],["cefr","sortCefr"],["jyut","sortJyut"],["chars","sortChars"],["occ","sortOcc"],["trad","sortTrad"]].map(function(p){
        return '<option value="'+p[0]+'"'+(vstate.sort===p[0]?" selected":"")+">"+esc(t(p[1]))+"</option>"; }).join("")
    +"</select></div></div>"
    +'<div class="lessonchip'+(vstate.lesson>-1?" show":"")+'" id="lessonchip"><span id="lessonchip-txt">'
    +(vstate.lesson>-1?esc(t("lessonFilter")+" "+lessonShort(vstate.lesson)+" — "+LESSONS[vstate.lesson].t):"")
    +'</span><button id="lessonchip-x" aria-label="Clear lesson filter">✕</button></div>'
    +'<div class="lists-panel"><div class="lists-head"><h3>'+icon("bookmark")+esc(t("myLists"))+"</h3>"
    +'<span class="lists-marked" id="lists-marked"></span></div>'
    +'<div class="lists-chips" id="lists-chips"></div>'
    +'<div class="lists-create"><input id="list-name" type="text" maxlength="120" autocomplete="off" placeholder="'
    +esc(t("listNamePh"))+'" aria-label="'+esc(t("listNamePh"))+'">'
    +'<button class="btn primary lists-create-btn" id="create-list" type="button"></button></div>'
    +'<p class="lists-hint" id="lists-hint"></p></div>'
    +'<div class="toolbar"><div class="count"><span id="count">—</span><small id="count-sub"></small></div>'
    +'<div class="tabs" role="tablist"><button id="tab-list" role="tab" aria-selected="'+(vstate.mode==="list")+'">'+esc(t("list"))+"</button>"
    +'<button id="tab-flash" role="tab" aria-selected="'+(vstate.mode==="flash")+'">'+icon("layers")+esc(t("flashcards"))+"</button></div></div>"
    +'<div id="results" class="grid" aria-live="polite"></div>'
    +'<div id="empty" class="empty" hidden><span class="zh">'+esc(t("emptyTitle"))+"</span>"+esc(t("emptyText"))+"</div>"
    +'<button class="more" id="more" hidden></button>'
    +'<div class="flash" id="flash" hidden>'
    +'<button class="flashcard" id="flashcard">'
    +'<img class="flash-img" id="flash-img" alt="" width="640" height="448" decoding="async">'
    +'<span class="flash-theme" id="flash-theme"></span>'
    +'<span class="chars" id="flash-chars"></span>'
    +'<span class="flash-tip">'+esc(t("flashTip"))+"</span>"
    +'<span class="flash-answer"><span class="jyut" id="flash-jyut" style="font-size:calc(20px * var(--font-scale,1));color:var(--jade-d);font-weight:700"></span><br>'
    +'<span class="trad" id="flash-trad"></span></span></button>'
    +'<div class="flash-nav"><button id="flash-prev">'+esc(t("prev"))+'</button><button id="flash-shuffle">'+icon("shuffle")+esc(t("shuffle"))
    +'</button><button id="flash-speak">'+icon("volume")+esc(t("listen"))+'</button>'
    +'<button id="flash-mark" aria-pressed="false">'+icon("bookmark")+"<span>"+esc(t("markWord"))+"</span></button>"
    +'<button id="flash-next" class="primary">'+esc(t("next"))+"</button></div>"
    +'<p class="flash-pos" id="flash-pos"></p></div>'
    +"</section></div>";
  $("view-vocab").innerHTML=html;

  var debounce;
  $("q").addEventListener("input",function(){
    $("clear").classList.toggle("show",!!this.value);
    clearTimeout(debounce); var v=this.value;
    debounce=setTimeout(function(){ vstate.q=v; vstate.shown=60; flashOrder=null; flashIdx=0; renderVocab(); },120);
  });
  $("clear").addEventListener("click",function(){
    $("q").value=""; this.classList.remove("show"); vstate.q=""; vstate.shown=60; renderVocab(); $("q").focus();
  });
  document.querySelectorAll(".hint").forEach(function(b){
    b.addEventListener("click",function(){
      $("q").value=b.dataset.q; $("clear").classList.add("show");
      vstate.q=b.dataset.q; vstate.shown=60; flashOrder=null; flashIdx=0;
      vstate.mode="list"; renderVocabShell();
    });
  });
  [["f-cefr","cefr"],["f-book","book"],["f-vol","vol"],["f-cat","cat"],["f-theme","theme"],["f-sort","sort"]].forEach(function(pair){
    $(pair[0]).addEventListener("change",function(){
      vstate[pair[1]]=this.value; vstate.shown=60; flashOrder=null; flashIdx=0; renderVocab();
    });
  });
  $("more").addEventListener("click",function(){ vstate.shown+=60; renderVocab(); });
  $("lessonchip-x").addEventListener("click",function(){
    vstate.lesson=-1; vstate.shown=60; renderVocabShell();
  });
  $("tab-list").addEventListener("click",function(){ vstate.mode="list"; flashOrder=null; flashIdx=0; renderVocabShell(); });
  $("tab-flash").addEventListener("click",function(){ vstate.mode="flash"; flashOrder=null; flashIdx=0; renderVocabShell(); });
  $("flashcard").addEventListener("click",function(){ this.classList.toggle("revealed"); });
  $("flash-next").addEventListener("click",function(){ var n=flashList().length; if(n)flashIdx=(flashIdx+1)%n; renderFlash(); });
  $("flash-prev").addEventListener("click",function(){ var n=flashList().length; if(n)flashIdx=(flashIdx-1+n)%n; renderFlash(); });
  $("flash-shuffle").addEventListener("click",function(){
    flashOrder=vresults.map(function(_,i){return i});
    for(var i=flashOrder.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var tmp=flashOrder[i]; flashOrder[i]=flashOrder[j]; flashOrder[j]=tmp; }
    flashIdx=0; renderFlash();
  });
  $("flash-speak").addEventListener("click",function(){
    var list=flashList(); if(list.length) speakWord(list[flashIdx].e.chars,{jyut:list[flashIdx].e.jyut});
  });
  $("flash-mark").addEventListener("click",function(){
    var list=flashList(); if(!list.length) return;
    var now=toggleMarked(list[flashIdx].e);
    toast(t(now?"wordMarked":"wordUnmarked"));
    renderFlash(); renderListsPanel();
  });
  $("create-list").addEventListener("click",createListFromFilters);
  $("list-name").addEventListener("keydown",function(ev){
    if(ev.key==="Enter"){ ev.preventDefault(); createListFromFilters(); }
  });
  $("lists-chips").addEventListener("click",function(ev){
    var del=ev.target.closest("[data-del-list]");
    if(del){
      if(del.dataset.armed){ deleteList(del.dataset.delList); }
      else{
        del.dataset.armed="1"; del.textContent=t("confirmDeleteList");
        del.classList.add("armed");
        setTimeout(function(){ renderListsPanel(); },3000);
      }
      return;
    }
    var chip=ev.target.closest("[data-list-chip]");
    if(chip){
      vstate.listId=vstate.listId===chip.dataset.listChip?"":chip.dataset.listChip;
      vstate.shown=60; flashOrder=null; flashIdx=0; renderVocab();
    }
  });
  $("results").addEventListener("click",function(ev){
    var btn=ev.target.closest("[data-mark]");
    if(!btn) return;
    var entry=ENTRIES.filter(function(e){return wordKey(e)===btn.dataset.mark})[0];
    if(!entry) return;
    var now=toggleMarked(entry);
    toast(t(now?"wordMarked":"wordUnmarked"));
    if(vstate.listId==="marked") renderVocab();
    else{
      btn.classList.toggle("on",now);
      btn.setAttribute("aria-pressed",String(now));
      btn.title=t(now?"markedWord":"markWord");
      btn.setAttribute("aria-label",t(now?"unmarkWord":"markWord")+" "+entry.chars);
      renderListsPanel();
    }
  });
  renderVocab();
}
function flashList(){
  if(!flashOrder) return vresults;
  return flashOrder.map(function(i){return vresults[i]}).filter(Boolean);
}
function renderFlash(){
  var list=flashList(), card=$("flashcard");
  if(!card) return;
  card.classList.remove("revealed");
  if(!list.length){
    $("flash-chars").textContent="搵唔到"; $("flash-jyut").textContent="";
    $("flash-trad").textContent=t("noCards"); $("flash-pos").textContent="";
    $("flash-img").removeAttribute("src"); $("flash-img").alt="";
    $("flash-theme").textContent=""; return;
  }
  flashIdx=Math.min(flashIdx,list.length-1);
  var e=list[flashIdx].e;
  /* Both sources ride along so applyTheme can swap in place when
     the masculine theme is toggled mid-flashcard. */
  $("flash-img").dataset.normalSrc=VOCAB_THEME_IMAGES[e.theme];
  $("flash-img").dataset.soberSrc=VOCAB_THEME_IMAGES_SOBER[e.theme];
  $("flash-img").src=soberTheme()?VOCAB_THEME_IMAGES_SOBER[e.theme]:VOCAB_THEME_IMAGES[e.theme];
  $("flash-img").alt=t("theme_"+e.theme);
  $("flash-theme").innerHTML=icon("flower")+esc(t("theme_"+e.theme));
  $("flash-chars").textContent=e.chars;
  $("flash-chars").className="chars"+(e.chars.length>7?" long":"");
  $("flash-jyut").textContent=e.jyut;
  $("flash-trad").textContent=displayTrads(e).join(" · ")||"—";
  if(e.trads.length&&!tradsTranslated(e)) $("flash-trad").dataset.tr=e.trads.join(" · ");
  else delete $("flash-trad").dataset.tr;
  if(tradsTranslated(e)) $("flash-trad").dataset.trLang=lang;
  else delete $("flash-trad").dataset.trLang;
  delete $("flash-trad").dataset.trFallback;
  delete $("flash-trad").dataset.trFallbackLabel;
  $("flash-pos").textContent=t("cardOf",{a:flashIdx+1,b:list.length})
    +" · "+t("cefrOf",{x:e.cefr});
  queueBackgroundAudio(list.slice(flashIdx,flashIdx+6).map(function(r){
    return speechPreloadItem(r.e.chars,"",0,r.e.chars,r.e.jyut);
  }));
  var fm=$("flash-mark");
  if(fm){
    fm.classList.toggle("on",isMarked(e));
    fm.setAttribute("aria-pressed",String(isMarked(e)));
    fm.querySelector("span").textContent=t(isMarked(e)?"markedWord":"markWord");
  }
}
function renderVocab(){
  vcompute();
  var n=vresults.length;
  $("count").textContent=fmt(n)+" "+(n===1?t("result"):t("results"));
  var bits=[];
  if(vstate.listId==="marked") bits.push(t("markedWords"));
  else if(activeList()) bits.push(t("viewingList",{name:activeList().name}));
  if(vstate.q.trim()) bits.push(t("forQuery",{q:vstate.q.trim()}));
  if(vstate.lesson>-1) bits.push(lessonShort(vstate.lesson));
  if(vstate.cefr) bits.push(t("cefrOf",{x:vstate.cefr}));
  if(vstate.cat) bits.push(catName(vstate.cat));
  if(vstate.theme) bits.push(t("theme_"+vstate.theme));
  $("count-sub").textContent=bits.length?bits.join(" · "):t("allVocab");
  $("empty").hidden=n>0;
  if(vstate.mode==="list"){
    $("results").hidden=false; $("flash").hidden=true;
    $("results").innerHTML=vresults.slice(0,vstate.shown).map(cardHTML).join("");
    queueBackgroundAudio(vresults.slice(0,24).map(function(r){
      return speechPreloadItem(r.e.chars,"",0,r.e.chars,r.e.jyut);
    }));
    $("more").hidden=n<=vstate.shown;
    if(n>vstate.shown) $("more").textContent=t("showMore",{n:fmt(n-vstate.shown)});
  } else {
    $("results").hidden=true; $("more").hidden=true; $("flash").hidden=false;
    renderFlash();
  }
  renderListsPanel();
}

/* ================= Grammar & Culture tabs =================
   Lam, 2027-01-01: a Grammar tab regrouping every Grammar focus
   (searchable, sortable, filterable by CEFR level) and a Culture
   tab regrouping the culture notes (searchable by theme and
   sub-theme). Same design language as Vocabulary: search bar,
   filter selects, count, cards; no explanatory blocks. English
   source text goes through data-tr like the lesson notes. */
var grammarState={q:"",cefr:"",sort:"order"};
var cultureState={q:"",theme:"",subTheme:"",sort:"lesson"};
function grammarItems(){
  var items=[],seen={};
  visibleLessons().forEach(function(i){
    var meta=DATA.lessons[i],L=LESSONS[i];
    /* Grammar tab (Lam, 2027-01-02): no lesson title, no book,
       no reference/link to the lesson — search covers only the
       grammar heading + text. */
    var base={lesson:-1,book:-1,cefr:cefrForLesson(i),searchText:""};
    var tn=TEACHER_NOTES[i];
    if(tn&&tn.grammar){
      items.push(Object.assign({},base,{
        id:"g-teacher-"+i,title:"",text:tn.grammar,theme:"",subTheme:"",
        order:i*10}));
      seen[tn.grammar]=1;
    }
    /* Original lesson grammar/note blocks, deduplicated against
       the teacher focus and each other. */
    var heading="";
    (L.b||[]).forEach(function(b,bi){
      if(b[0]==="h") heading=b[1]||"";
      else if(b[0]==="n"){
        var text=(b[1]||[]).join("\n\n");
        if(text&&!seen[text]
          &&/grammar|note|comment|pronunciation|affirmation/i.test(heading)){
          seen[text]=1;
          items.push(Object.assign({},base,{
            id:"g-lesson-"+i+"-"+bi,title:heading||"",text:text,
            theme:"",subTheme:"",order:i*10+1+bi/100}));
        }
        heading="";
      }
    });
  });
  return items;
}
function cultureItems(){
  var items=[],seen={};
  function push(item){
    var key=(item.title+" "+item.text).toLowerCase().replace(/\s+/g," ");
    if(seen[key]) return;
    seen[key]=1; items.push(item);
  }
  visibleLessons().forEach(function(i){
    var meta=DATA.lessons[i],L=LESSONS[i],tn=TEACHER_NOTES[i];
    if(!tn||!tn.culture) return;
    var link=LESSON_REGION_LINKS[i];
    push({id:"c-lesson-"+i,title:L.t,text:tn.culture,
      searchText:lessonShort(i)+" "+bookTitle(meta.book)+" "+L.t+" "+L.e
        +" "+(link?link.theme:""),
      lesson:i,book:meta.book,cefr:"",theme:"lesson",
      subTheme:link?link.theme:"",order:i*10});
  });
  REGION_CULTURE.forEach(function(c,ci){
    push({id:"c-region-"+ci,title:c.title,text:c.text,
      searchText:c.title+" "+regionLabel(c.region),
      lesson:-1,book:-1,cefr:"",theme:c.region,subTheme:"",
      order:10000+ci});
  });
  (culturalNotes||[]).forEach(function(n,ni){
    var lesson=typeof n.lesson==="number"?n.lesson:-1;
    push({id:"c-admin-"+(n.id||ni),title:n.title||t("culturalNotesTitle"),
      text:n.text||"",admin:true,
      searchText:(n.title||"")+" "+regionLabel(n.region)
        +(lesson>-1&&LESSONS[lesson]?" "+LESSONS[lesson].t+" "+lessonShort(lesson):""),
      lesson:lesson,book:lesson>-1&&DATA.lessons[lesson]?DATA.lessons[lesson].book:-1,
      cefr:"",theme:n.region||"both",
      subTheme:lesson>-1&&LESSON_REGION_LINKS[lesson]
        ?LESSON_REGION_LINKS[lesson].theme:"",
      order:20000+ni});
  });
  return items;
}
function studyCardHTML(item,kind){
  var badges="";
  if(item.cefr) badges+='<span class="tag cefr cefr-'+item.cefr.toLowerCase()
    +'" title="'+esc(t("cefrOf",{x:item.cefr}))+'">'+esc(item.cefr)+"</span>";
  if(kind==="culture"&&item.theme)
    badges+='<span class="tag theme-tag">'+esc(item.theme==="lesson"
      ?t("cultureSourceLesson"):regionLabel(item.theme))+"</span>";
  if(item.subTheme)
    badges+='<span class="tag" data-tr="'+esc(item.subTheme)+'">'
      +esc(item.subTheme)+"</span>";
  /* Culture (Lam, 2027-01-01): never display the lesson title.
     Grammar (Lam, 2027-01-02): no lesson title, no book, no
     source line and no open-lesson link at all. */
  var heading=studyCardHeading(item,kind);
  var source=kind==="culture"&&item.lesson>-1&&LESSONS[item.lesson]
    ? '<p class="study-source">'+esc(lessonShort(item.lesson))+"</p>" : "";
  var titleTr=item.admin?"":' data-tr="'+esc(heading)+'"';
  var textTr=item.admin?"":' data-tr="'+esc(item.text)+'"';
  /* Culture illustrations (Lam, 2027-01-01), generated like the
     vocabulary ones: one pastel scene per culture theme (sober
     version in masculine themes, swapped by applyTheme), matched
     from title/text/sub-theme, lazy-loaded. Grammar cards keep
     their text-only layout. */
  var cultureImg="";
  if(kind==="culture"){
    var cTheme=cultureThemeFor(item);
    cultureImg='<figure class="study-card-fig"><img class="study-card-img" '
      +themedImgAttrs(CULTURE_THEME_IMAGES[cTheme],CULTURE_THEME_IMAGES_SOBER[cTheme])
      +' alt="'+esc(t("cultureImg_"+cTheme))+'" title="'+esc(t("cultureImg_"+cTheme))
      +'" width="640" height="456" loading="lazy" decoding="async">'
      +'<figcaption class="study-card-chip">'+icon("lantern")
      +esc(t("cultureImg_"+cTheme))+"</figcaption></figure>";
  }
  return '<article class="card study-card'+(kind==="culture"?" culture-card":"")+'">'
    +cultureImg+'<div class="study-card-body">'
    +(badges?'<div class="tags">'+badges+"</div>":"")
    +(heading?'<h3 class="study-title"'+titleTr+">"+esc(heading)+"</h3>":"")
    +'<p class="study-text"'+textTr+">"+esc(item.text)+"</p>"
    +source
    +(kind==="culture"&&item.lesson>-1
      ? '<button type="button" class="toolbtn study-open" data-open-lesson="'
        +item.lesson+'">'+icon("book")+esc(t("openLessonBtn"))+"</button>"
      : "")
    +"</div></article>";
}
function bindStudyList(containerId,kind){
  var box=$(containerId); if(!box) return;
  box.querySelectorAll("[data-open-lesson]").forEach(function(btn){
    btn.addEventListener("click",function(){
      openLesson(+btn.dataset.openLesson);
    });
  });
}
function studySearchHTML(id,placeholder,value){
  return '<div class="searchbar sticky-search"><div class="searchbox">'
    +'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>'
    +'<input id="'+id+'" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'
    +esc(placeholder)+'" aria-label="'+esc(placeholder)+'" value="'+esc(value)+'">'
    +"</div></div>";
}
function bindStudySearch(id,state,render){
  var input=$(id); if(!input) return;
  var timer=null,composing=false;
  var apply=function(){ state.q=input.value; render(); };
  input.addEventListener("compositionstart",function(){ composing=true; });
  input.addEventListener("compositionend",function(){
    composing=false; apply();
  });
  input.addEventListener("input",function(){
    if(composing) return;
    if(timer) clearTimeout(timer);
    timer=setTimeout(apply,140);
  });
}
function renderGrammarShell(){
  var items=grammarItems();
  var cefrCounts={}; items.forEach(function(it){
    cefrCounts[it.cefr]=(cefrCounts[it.cefr]||0)+1;
  });
  $("view-grammar").innerHTML='<div class="wrap"><section class="block" style="margin-top:26px">'
    +'<div class="games-hero vocab-hero"><div class="games-hero-txt"><h2>'
    +esc(t("grammarTitle"))+"</h2></div></div>"
    +studySearchHTML("grammar-q",t("grammarSearchPh"),grammarState.q)
    +'<div class="filters">'
    +'<div><label for="grammar-cefr">'+esc(t("cefrLevel"))+'</label>'
    +'<select id="grammar-cefr"><option value="">'+esc(t("allCefr"))+"</option>"
    +CEFR_LEVELS.filter(function(l){return cefrCounts[l]}).map(function(l){
        return '<option value="'+l+'"'+(grammarState.cefr===l?" selected":"")
          +">"+l+" ("+cefrCounts[l]+")</option>";
      }).join("")+"</select></div>"
    +'<div><label for="grammar-sort">'+esc(t("sort"))+'</label>'
    +'<select id="grammar-sort">'
    +[["order","sortDefault"],["cefr-asc","sortCefrAsc"],
      ["cefr-desc","sortCefrDesc"]].map(function(p){
        return '<option value="'+p[0]+'"'+(grammarState.sort===p[0]?" selected":"")
          +">"+esc(t(p[1]))+"</option>";
      }).join("")+"</select></div></div>"
    +'<div class="toolbar"><div class="count"><span id="grammar-count">—</span></div></div>'
    +'<div id="grammar-results" class="study-grid" aria-live="polite"></div>'
    +"</section></div>";
  bindStudySearch("grammar-q",grammarState,renderGrammarList);
  [["grammar-cefr","cefr"],["grammar-sort","sort"]]
    .forEach(function(pair){
      $(pair[0]).addEventListener("change",function(){
        grammarState[pair[1]]=this.value; renderGrammarList();
      });
    });
  renderGrammarList();
}
function renderGrammarList(){
  var box=$("grammar-results"); if(!box) return;
  var items=filterStudyNotes(grammarItems(),{
    query:grammarState.q,cefr:grammarState.cefr,
    sort:grammarState.sort});
  var count=$("grammar-count");
  if(count) count.textContent=fmt(items.length)+" "
    +(items.length===1?t("result"):t("results"));
  box.innerHTML=items.length
    ? items.map(function(it){ return studyCardHTML(it,"grammar"); }).join("")
    : '<p class="sub">'+esc(t("noGrammarMatch"))+"</p>";
  bindStudyList("grammar-results","grammar");
  ensureTranslations();
}
function renderCultureShell(){
  var items=cultureItems();
  var subThemes=[];
  items.forEach(function(it){
    if(it.subTheme&&subThemes.indexOf(it.subTheme)<0) subThemes.push(it.subTheme);
  });
  subThemes.sort();
  $("view-culture").innerHTML='<div class="wrap"><section class="block" style="margin-top:26px">'
    +'<div class="games-hero vocab-hero"><div class="games-hero-txt"><h2>'
    +esc(t("cultureTitle"))+'</h2></div>'
    +'<img class="games-hero-img culture-hero-img" '+themedImgAttrs(CULTURE_HERO_IMAGE,CULTURE_HERO_SOBER_IMAGE)+' alt="" loading="lazy" decoding="async"></div>'
    +studySearchHTML("culture-q",t("cultureSearchPh"),cultureState.q)
    +'<div class="filters">'
    +'<div><label for="culture-theme">'+esc(t("themeFilter"))+'</label>'
    +'<select id="culture-theme"><option value="">'+esc(t("allSources"))+"</option>"
    +[["lesson",t("cultureSourceLesson")],["hk",regionLabel("hk")],
      ["canton",regionLabel("canton")],["both",regionLabel("both")]]
      .map(function(p){
        return '<option value="'+p[0]+'"'+(cultureState.theme===p[0]?" selected":"")
          +">"+esc(p[1])+"</option>";
      }).join("")+"</select></div>"
    +'<div><label for="culture-subtheme">'+esc(t("subTheme"))+'</label>'
    +'<select id="culture-subtheme"><option value="">'+esc(t("allSubThemes"))+"</option>"
    +subThemes.map(function(st){
        return '<option value="'+esc(st)+'"'
          +(cultureState.subTheme===st?" selected":"")
          +' data-tr="'+esc(st)+'">'+esc(st)+"</option>";
      }).join("")+"</select></div>"
    +'<div><label for="culture-sort">'+esc(t("sort"))+'</label>'
    +'<select id="culture-sort">'
    +[["lesson","sortLesson"],["theme","sortTheme"],["title","sortTitle"]]
      .map(function(p){
        return '<option value="'+p[0]+'"'+(cultureState.sort===p[0]?" selected":"")
          +">"+esc(t(p[1]))+"</option>";
      }).join("")+"</select></div></div>"
    +'<div class="toolbar"><div class="count"><span id="culture-count">—</span></div></div>'
    +'<div id="culture-results" class="study-grid" aria-live="polite"></div>'
    +"</section></div>";
  bindStudySearch("culture-q",cultureState,renderCultureList);
  [["culture-theme","theme"],["culture-subtheme","subTheme"],
   ["culture-sort","sort"]].forEach(function(pair){
      $(pair[0]).addEventListener("change",function(){
        cultureState[pair[1]]=this.value; renderCultureList();
      });
    });
  renderCultureList();
}
function renderCultureList(){
  var box=$("culture-results"); if(!box) return;
  var items=filterStudyNotes(cultureItems(),{
    query:cultureState.q,theme:cultureState.theme,
    subTheme:cultureState.subTheme,sort:cultureState.sort});
  var count=$("culture-count");
  if(count) count.textContent=fmt(items.length)+" "
    +(items.length===1?t("result"):t("results"));
  box.innerHTML=items.length
    ? items.map(function(it){ return studyCardHTML(it,"culture"); }).join("")
    : '<p class="sub">'+esc(t("noCultureMatch"))+"</p>";
  bindStudyList("culture-results","culture");
  ensureTranslations();
}

/* ================= Games ================= */
var gameLevel="all"; /* all | b0v1 ... */
var gameCefr=""; /* "" = every CEFR level, else A1..C2 */
var gameLesson=-1; /* -1 = every lesson at the chosen level */
var game=null;
function lessonAtLevel(li){
  if(!visibleLesson(li)) return false;
  if(gameLevel==="all") return true;
  var m=gameLevel.match(/^b(\d+)v(\d+)$/), l=DATA.lessons[li];
  return !!m&&l.book===+m[1]&&l.vol===+m[2];
}
function gamePool(){
  var base=ENTRIES.filter(function(e){
    if(!e.jyut||!e.trads.length) return false;
    if(/[{}…]/.test(e.chars)||e.chars.length>6) return false;
    if(!/[\u4e00-\u9fff]/.test(e.chars)) return false;
    if(gameLesson>-1) return e.lessons.indexOf(gameLesson)>-1;
    return e.lessons.some(lessonAtLevel);
  });
  if(!gameCefr) return base;
  var exact=base.filter(function(e){ return e.cefr===gameCefr; });
  if(exact.length>=12) return exact;
  /* A rare level (C1/C2) or a single lesson may hold too few words
     for a round: widen to the neighbouring CEFR levels until the
     pool is playable. The badge on the card shows the real range. */
  var idx=cefrIndex(gameCefr),pool=exact.slice();
  for(var d=1;d<CEFR_LEVELS.length&&pool.length<12;d++){
    [idx-d,idx+d].forEach(function(i){
      if(i<0||i>=CEFR_LEVELS.length) return;
      base.forEach(function(e){
        if(e.cefr===CEFR_LEVELS[i]&&pool.indexOf(e)<0) pool.push(e);
      });
    });
  }
  return pool.length?pool:base;
}
function cefrForGameLesson(kind,li){
  var l=cefrForLesson(li);
  return kind==="pattern"?CEFR_LEVELS[Math.min(5,cefrIndex(l)+1)]:l;
}
function shuffle(arr){ var a=arr.slice();
  for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var tmp=a[i]; a[i]=a[j]; a[j]=tmp; }
  return a; }
function pickDistractors(pool,entry,keyFn,count){
  var correct=keyFn(entry), seen={}, out=[];
  seen[correct]=1;
  var sameCat=shuffle(pool.filter(function(e){ return e!==entry && e.cats.some(function(c){return entry.cats.indexOf(c)>-1}); }));
  var rest=shuffle(pool.filter(function(e){ return e!==entry; }));
  sameCat.concat(rest).forEach(function(e){
    if(out.length>=count) return;
    var k=keyFn(e);
    if(k&&!seen[k]){ seen[k]=1; out.push(e); }
  });
  return out;
}
function toneVariants(jyut){
  /* vary one tone digit to make plausible wrong jyutping */
  var sups=["¹","²","³","⁴","⁵","⁶"], out=[], seen={};
  seen[jyut]=1;
  var positions=[];
  for(var i=0;i<jyut.length;i++) if(sups.indexOf(jyut[i])>-1) positions.push(i);
  shuffle(positions).forEach(function(pos){
    shuffle(sups).forEach(function(s){
      if(out.length>=3) return;
      var v=jyut.slice(0,pos)+s+jyut.slice(pos+1);
      if(!seen[v]){ seen[v]=1; out.push(v); }
    });
  });
  return out;
}
/* Kawaii game identity: one thematic pictogram + pastel tone per game,
   reused on the game cards, in the play header and on result screens,
   always with a tiny bow/flower accent in the same feminine spirit. */
var GAME_ICONS={meaning:"heart",jyut:"languages",listen:"headphones",memory:"bow",
  sprint:"zap",speak:"mic",particle:"message",classifier:"tag",aspect:"clock",
  builder:"puzzle",pattern:"layers",error:"search",duel:"users"};
var GAME_TONES={meaning:"tone-jade",jyut:"tone-sky",listen:"tone-coral",
  memory:"tone-gold",sprint:"tone-plum",speak:"tone-coral",particle:"tone-coral",
  classifier:"tone-jade",aspect:"tone-sky",builder:"tone-gold",
  pattern:"tone-plum",error:"tone-jade",duel:"tone-plum"};
var GAME_TITLE_KEYS={meaning:"gMeaning",jyut:"gJyut",listen:"gListen",
  memory:"gMemory",sprint:"gSprint",speak:"gSpeak",particle:"gParticle",
  classifier:"gClassifier",aspect:"gAspect",builder:"gBuilder",
  pattern:"gPattern",error:"gError",duel:"duelsTitle"};
function gameMedallionHTML(kind,cls){
  return '<span class="game-medallion '+(GAME_TONES[kind]||"tone-coral")
    +(cls?" "+cls:"")+'" aria-hidden="true">'
    +icon(GAME_ICONS[kind]||"flower")
    +'<span class="gm-accent">'+icon(kind==="memory"||kind==="sprint"?"flower":"bow")+"</span></span>";
}
/* CEFR level (A1–C2) of the content a game proposes: the range of the
   words/questions in scope for the chosen book/volume/lesson, shown
   as a badge on each game card and during the round. Grammar
   questions take the level of the lesson their example comes from. */
function cefrIndex(level){ return CEFR_LEVELS.indexOf(level); }
function cefrForLesson(li){
  var b=cefrBase(li);
  return CEFR_LEVELS[b<0.6?0:b<1.25?1:b<1.95?2:b<2.7?3:b<3.5?4:5];
}
function cefrRangeLabel(levels){
  var idx=levels.map(cefrIndex).filter(function(i){return i>-1});
  if(!idx.length) return "";
  var lo=Math.min.apply(null,idx),hi=Math.max.apply(null,idx);
  return lo===hi?CEFR_LEVELS[lo]:CEFR_LEVELS[lo]+"–"+CEFR_LEVELS[hi];
}
function cefrBadgeHTML(label,extraCls){
  if(!label) return "";
  var hi=label.split("–").pop();
  return '<span class="tag cefr cefr-'+hi.toLowerCase()+' game-cefr'+(extraCls?" "+extraCls:"")
    +'" title="'+esc(t("cefrOf",{x:label}))+'">'+esc(label)+"</span>";
}
function gameCefrLabel(kind){
  if(GRAMMAR_KINDS.indexOf(kind)<0)
    return cefrRangeLabel(gamePool().map(function(e){return e.cefr}));
  var lessons=gameLesson>-1?[gameLesson]
    :visibleLessons().filter(lessonAtLevel);
  var levels=lessons.map(function(li){ return cefrForGameLesson(kind,li); });
  if(gameCefr&&levels.indexOf(gameCefr)>-1) return gameCefr;
  return cefrRangeLabel(levels);
}
/* ================= Asynchronous duels (restored) =================
   Challenge another registered account (the admin account is a
   full participant): both players answer the same 10 vocabulary
   questions generated from the duel's shared seed, each in their
   own time — explicitly not a live simultaneous game. Higher
   score wins, faster time breaks a tie. The question pool is the
   built-in course vocabulary in a stable order, so the seed gives
   both players exactly the same questions and options whatever
   the admin catalogue overlay currently shows. */
var duelState={loaded:false,loading:false,error:"",me:null,
  randomOpponent:null,friends:[],incomingRequests:[],
  outgoingRequests:[],opponentMode:"random",selectedFriend:"",
  duels:[],stats:{played:0,wins:0,losses:0,draws:0,pending:0}};
var duelLoadSeq=0;
function duelCurrentUser(){
  return (typeof currentUser!=="undefined"&&currentUser)?currentUser:null;
}
function duelMeId(){
  if(duelState.me&&duelState.me.id) return duelState.me.id;
  var user=duelCurrentUser();
  return user?user.id:"";
}
function duelIsChallenger(duel){ return duel.challenger.id===duelMeId(); }
function duelOther(duel){
  return duelIsChallenger(duel)?duel.opponent:duel.challenger;
}
function duelMyScore(duel){
  return duelIsChallenger(duel)?duel.challengerScore:duel.opponentScore;
}
function duelMyTime(duel){
  return duelIsChallenger(duel)?duel.challengerTimeMs:duel.opponentTimeMs;
}
function duelOtherScore(duel){
  return duelIsChallenger(duel)?duel.opponentScore:duel.challengerScore;
}
function duelOtherTime(duel){
  return duelIsChallenger(duel)?duel.opponentTimeMs:duel.challengerTimeMs;
}
function duelFinished(duel){
  return duel.status==="open"&&duel.challengerScore!==null
    &&duel.opponentScore!==null;
}
function duelOutcome(duel){
  if(!duelFinished(duel)) return null;
  var mine=duelMyScore(duel),other=duelOtherScore(duel);
  if(mine!==other) return mine>other?"win":"loss";
  var myTime=duelMyTime(duel),otherTime=duelOtherTime(duel);
  if(myTime!==otherTime) return myTime<otherTime?"win":"loss";
  return "draw";
}
function duelSeconds(ms){
  if(ms===null||ms===undefined) return "";
  var locale=lang==="fr"?"fr-FR":lang==="zh"?"zh-HK":"en-US";
  try{
    return (ms/1000).toLocaleString(locale,
      {minimumFractionDigits:1,maximumFractionDigits:1})
      +(lang==="zh"?" 秒":" s");
  }catch(e){ return (ms/1000).toFixed(1)+" s"; }
}
function duelDate(iso){
  var locale=lang==="fr"?"fr-FR":lang==="zh"?"zh-HK":"en-US";
  try{
    return new Date(iso).toLocaleDateString(locale,
      {day:"numeric",month:"short",year:"numeric"});
  }catch(e){ return ""; }
}
function duelScoreText(score,timeMs){
  if(score===null||score===undefined) return t("duelsWaitingScore");
  return score+"/10 · "+duelSeconds(timeMs);
}
/* Opponent presentation (Lam, 2027-01-01): "Your opponent is..."
   [Avatar][Username][Gender badge][Nationality badge]. Admin
   accounts never appear here (server-side pool). */
function opponentBadgesHTML(player){
  var html="";
  if(player&&player.gender)
    html+='<span class="opponent-badge">'+esc(genderLabel(player.gender))+"</span>";
  if(player&&player.nationality)
    html+='<span class="opponent-badge">'
      +esc(nationalityName(player.nationality))+"</span>";
  return html;
}
function opponentCardHTML(player){
  return '<div class="opponent-card">'
    +avatarHTML(player.username,player.avatar,"duel-avatar opponent-avatar")
    +'<span class="opponent-main"><b>'+esc(player.username)+"</b>"
    +'<span class="opponent-badges">'+opponentBadgesHTML(player)
    +"</span></span></div>";
}
function friendRowHTML(friend,actions){
  return '<div class="friend-row">'
    +avatarHTML(friend.username,friend.avatar,"duel-avatar")
    +'<span class="opponent-main"><b>'+esc(friend.username)+"</b>"
    +'<span class="opponent-badges">'+opponentBadgesHTML(friend)
    +"</span></span>"
    +'<span class="duel-actions">'+actions+"</span></div>";
}
function friendsHTML(){
  var html='<h4 class="duel-group">'+esc(t("friendsTitle"))+"</h4>"
    +'<form class="friend-add" id="friend-add-form">'
    +'<label for="friend-identifier">'+esc(t("friendsAddLabel"))+"</label>"
    +'<span class="friend-add-row">'
    +'<input id="friend-identifier" name="identifier" type="text" '
    +'maxlength="200" autocomplete="off" autocapitalize="none" '
    +'autocorrect="off" spellcheck="false" required>'
    +'<button type="submit" class="btn primary" id="friend-add-btn">'
    +icon("users")+esc(t("friendsAdd"))+"</button></span>"
    +'<small class="form-note">'+esc(t("friendsAddHint"))+"</small></form>";
  if(duelState.incomingRequests.length){
    html+='<h4 class="duel-group">'+esc(t("friendsIncoming"))+"</h4>"
      +'<div class="duel-list">'
      +duelState.incomingRequests.map(function(f){
        return friendRowHTML(f,
          '<button type="button" class="toolbtn" data-friend-accept="'
          +esc(f.friendshipId)+'">'+esc(t("friendsAccept"))+"</button>"
          +'<button type="button" class="toolbtn alt" data-friend-decline="'
          +esc(f.friendshipId)+'">'+esc(t("friendsDecline"))+"</button>");
      }).join("")+"</div>";
  }
  if(duelState.friends.length){
    html+='<div class="duel-list">'
      +duelState.friends.map(function(f){
        return friendRowHTML(f,
          '<button type="button" class="toolbtn" data-friend-challenge="'
          +esc(f.id)+'">'+icon("zap")+esc(t("duelsChallenge"))+"</button>"
          +'<button type="button" class="toolbtn alt" data-friend-remove="'
          +esc(f.friendshipId)+'">'+esc(t("friendsRemove"))+"</button>");
      }).join("")+"</div>";
  }else{
    html+='<p class="duel-note">'+esc(t("friendsNone"))+"</p>";
  }
  if(duelState.outgoingRequests.length){
    html+='<h4 class="duel-group">'+esc(t("friendsOutgoing"))+"</h4>"
      +'<div class="duel-list">'
      +duelState.outgoingRequests.map(function(f){
        return friendRowHTML(f,
          '<span class="duel-status duel-status-waiting">'
          +esc(t("friendsRequestPending"))+"</span>"
          +'<button type="button" class="toolbtn alt" data-friend-remove="'
          +esc(f.friendshipId)+'">'+esc(t("friendsCancelRequest"))
          +"</button>");
      }).join("")+"</div>";
  }
  return html;
}
function duelRowHTML(duel){
  var other=duelOther(duel),outcome=duelOutcome(duel);
  var title=duelIsChallenger(duel)
    ? t("duelsYouChallenged",{x:other.username})
    : t("duelsChallengedYou",{x:other.username});
  var status=duel.status==="declined"?t("duelsDeclined")
    :duel.status==="cancelled"?t("duelsCancelled")
    :outcome==="win"?t("duelsWin")
    :outcome==="loss"?t("duelsLoss")
    :outcome==="draw"?t("duelsDraw")
    :duelMyScore(duel)===null?t("duelsYourTurn"):t("duelsWaiting");
  var statusCls=duel.status!=="open"?"closed"
    :outcome?outcome
    :duelMyScore(duel)===null?"turn":"waiting";
  var canPlay=duel.status==="open"&&duelMyScore(duel)===null;
  var canDecline=duel.status==="open"&&!duelIsChallenger(duel)
    &&duelMyScore(duel)===null;
  var canCancel=duel.status==="open"&&duelIsChallenger(duel)
    &&duelOtherScore(duel)===null;
  return '<div class="duel-row">'
    +avatarHTML(other.username,other.avatar,"duel-avatar")
    +'<span class="duel-main"><b>'+esc(title)+"</b>"
    +'<small>'+esc(duelDate(duel.createdAt))+"</small>"
    +'<small class="duel-scores">'+esc(t("duelsYou"))+": "
    +esc(duelScoreText(duelMyScore(duel),duelMyTime(duel)))
    +" — "+esc(other.username)+": "
    +esc(duelScoreText(duelOtherScore(duel),duelOtherTime(duel)))
    +"</small></span>"
    +'<span class="duel-status duel-status-'+statusCls+'">'
    +esc(status)+"</span>"
    +'<span class="duel-actions">'
    +(canPlay?'<button type="button" class="toolbtn" data-duel-play="'
      +esc(duel.id)+'">'+icon("play")+esc(t("duelsPlay"))+"</button>":"")
    +(canDecline?'<button type="button" class="toolbtn alt" data-duel-cancel="'
      +esc(duel.id)+'">'+esc(t("duelsDecline"))+"</button>":"")
    +(canCancel?'<button type="button" class="toolbtn alt" data-duel-cancel="'
      +esc(duel.id)+'">'+esc(t("duelsCancel"))+"</button>":"")
    +"</span></div>";
}
function duelGroupHTML(titleKey,duels){
  if(!duels.length) return "";
  return '<h4 class="duel-group">'+esc(t(titleKey))+"</h4>"
    +'<div class="duel-list">'+duels.map(duelRowHTML).join("")+"</div>";
}
function duelsHTML(){
  var user=duelCurrentUser();
  var html='<h3 class="game-sec"><span class="sec-medallion tone-plum" aria-hidden="true">'
    +icon("users")+"</span>"+esc(t("duelsTitle"))+"</h3>"
    +'<p class="game-sec-sub">'+esc(t("duelsSub"))+"</p>";
  if(!user){
    return html+'<div class="duel-box"><p>'+esc(t("duelsSignIn"))+"</p>"
      +'<button type="button" class="btn primary" id="duels-signin">'
      +esc(t("duelsSignInBtn"))+"</button></div>";
  }
  if(user.mustChangePassword){
    return html+'<div class="duel-box"><p>'+esc(t("duelsMustChange"))+"</p>"
      +'<button type="button" class="btn primary" id="duels-signin">'
      +esc(t("duelsSignInBtn"))+"</button></div>";
  }
  html+='<div class="duel-box">';
  if(duelState.loading&&!duelState.loaded){
    html+='<p class="duel-note" role="status">'+esc(t("duelsLoading"))+"</p>";
  }else if(duelState.error&&!duelState.loaded){
    html+='<p class="form-error" role="alert">'+esc(t("duelsLoadFailed"))
      +esc(duelState.error)+"</p>";
  }else{
    var stats=duelState.stats;
    if(stats.played||stats.pending){
      html+='<p class="duel-stats">'
        +"<span><b>"+fmt(stats.played)+"</b> "+esc(t("duelsStatsPlayed"))+"</span>"
        +"<span><b>"+fmt(stats.wins)+"</b> "+esc(t("duelsStatsWins"))+"</span>"
        +"<span><b>"+fmt(stats.losses)+"</b> "+esc(t("duelsStatsLosses"))+"</span>"
        +"<span><b>"+fmt(stats.draws)+"</b> "+esc(t("duelsStatsDraws"))+"</span>"
        +"<span><b>"+fmt(stats.pending)+"</b> "+esc(t("duelsStatsPending"))+"</span>"
        +"</p>";
    }
    var isAdminUser=Boolean(user.isAdmin||user.isSuperAdmin);
    if(isAdminUser){
      html+='<p class="duel-note">'+esc(t("duelsAdminHidden"))+"</p>";
    }else{
      /* Default: random opponent. Friend choice only when the
         friend list is not empty. */
      if(duelState.friends.length){
        html+='<div class="duel-mode" role="group" aria-label="'
          +esc(t("duelsYourOpponentIs"))+'">'
          +'<button type="button" class="toolbtn'
          +(duelState.opponentMode==="random"?"":" alt")
          +'" id="duel-mode-random" aria-pressed="'
          +String(duelState.opponentMode==="random")+'">'
          +icon("shuffle")+esc(t("duelsRandomOpponent"))+"</button>"
          +'<button type="button" class="toolbtn'
          +(duelState.opponentMode==="friend"?"":" alt")
          +'" id="duel-mode-friend" aria-pressed="'
          +String(duelState.opponentMode==="friend")+'">'
          +icon("users")+esc(t("duelsChooseFriend"))+"</button></div>";
      }
      if(duelState.opponentMode==="friend"&&duelState.friends.length){
        var chosen=duelState.friends.filter(function(f){
          return f.id===duelState.selectedFriend;
        })[0]||duelState.friends[0];
        html+='<p class="duel-opponent-title">'
          +esc(t("duelsYourOpponentIs"))+"</p>"
          +opponentCardHTML(chosen)
          +'<div class="duel-challenge"><label for="duel-friend">'
          +esc(t("duelsChooseFriend"))+'</label>'
          +'<select id="duel-friend" aria-label="'
          +esc(t("duelsChooseFriend"))+'">'
          +duelState.friends.map(function(f){
            return '<option value="'+esc(f.id)+'"'
              +(chosen.id===f.id?" selected":"")+">"
              +esc(f.username)+"</option>";
          }).join("")+"</select>"
          +'<button type="button" class="btn primary" id="duel-challenge-btn">'
          +icon("zap")+esc(t("duelsChallenge"))+"</button></div>";
      }else if(duelState.randomOpponent){
        html+='<p class="duel-opponent-title">'
          +esc(t("duelsYourOpponentIs"))+"</p>"
          +opponentCardHTML(duelState.randomOpponent)
          +'<div class="duel-challenge-actions">'
          +'<button type="button" class="btn primary" id="duel-challenge-btn">'
          +icon("zap")+esc(t("duelsChallenge"))+"</button>"
          +'<button type="button" class="toolbtn alt" id="duel-reroll-btn">'
          +icon("shuffle")+esc(t("duelsAnotherOpponent"))+"</button></div>";
      }else{
        html+='<p class="duel-note">'+esc(t("duelsNoOpponent"))+"</p>";
      }
      html+=friendsHTML();
    }
    var yourTurn=duelState.duels.filter(function(d){
      return d.status==="open"&&duelMyScore(d)===null;
    });
    var waiting=duelState.duels.filter(function(d){
      return d.status==="open"&&duelMyScore(d)!==null
        &&duelOtherScore(d)===null;
    });
    var finished=duelState.duels.filter(duelFinished);
    var closed=duelState.duels.filter(function(d){
      return d.status!=="open";
    });
    if(!duelState.duels.length)
      html+='<p class="duel-note">'+esc(t("duelsNone"))+"</p>";
    html+=duelGroupHTML("duelsYourTurn",yourTurn)
      +duelGroupHTML("duelsWaiting",waiting)
      +duelGroupHTML("duelsFinished",finished)
      +duelGroupHTML("duelsClosed",closed);
    if(duelState.error)
      html+='<p class="form-error" role="alert">'
        +esc(t("duelsLoadFailed"))+esc(duelState.error)+"</p>";
  }
  html+='<p class="duel-refresh"><button type="button" class="backbtn" id="duels-refresh" aria-label="'
    +esc(t("duelsRefresh"))+'">'+icon("shuffle")
    +esc(t("duelsRefresh"))+"</button></p></div>";
  return html;
}
function refreshDuelsBox(){
  var box=$("duels-box");
  if(!box) return;
  box.innerHTML=duelsHTML();
  bindDuels(box);
  ensureTranslations();
}
function refreshBadgesBox(){
  var box=$("badges-box");
  if(!box) return;
  box.innerHTML=badgesHTML();
  wireBadges(box);
}
function loadDuels(){
  if(!duelCurrentUser()||duelCurrentUser().mustChangePassword)
    return Promise.resolve(null);
  var seq=++duelLoadSeq;
  duelState.loading=true;
  return services.listDuels().then(function(res){
    if(seq!==duelLoadSeq) return res;
    duelState.loading=false;
    duelState.loaded=true;
    duelState.error="";
    duelState.me=res.me||null;
    duelState.randomOpponent=res.randomOpponent||null;
    duelState.friends=res.friends||[];
    duelState.incomingRequests=res.incomingRequests||[];
    duelState.outgoingRequests=res.outgoingRequests||[];
    duelState.duels=res.duels||[];
    duelState.stats=res.stats||duelState.stats;
    if(!duelState.friends.some(function(f){
      return f.id===duelState.selectedFriend;
    }))
      duelState.selectedFriend=duelState.friends.length
        ? duelState.friends[0].id : "";
    if(!duelState.friends.length) duelState.opponentMode="random";
    refreshDuelsBox();
    refreshBadgesBox();
    return res;
  }).catch(function(err){
    if(seq!==duelLoadSeq) return null;
    duelState.loading=false;
    duelState.error=String((err&&err.message)||err||"");
    refreshDuelsBox();
    return null;
  });
}
function bindDuels(box){
  if(!box) return;
  var signin=box.querySelector("#duels-signin");
  if(signin) signin.addEventListener("click",function(){
    renderMySpace(); showView("myspace");
  });
  var refresh=box.querySelector("#duels-refresh");
  if(refresh) refresh.addEventListener("click",function(){
    refresh.disabled=true;
    loadDuels();
  });
  function challengeOpponent(opponentId,btn){
    if(!opponentId) return;
    if(btn) btn.disabled=true;
    services.createDuel(opponentId).then(function(res){
      var name=res.duel&&res.duel.opponent
        ? res.duel.opponent.username : "";
      toast(t(res.created?"duelsCreated":"duelsAlready",{x:name}));
      return loadDuels();
    }).catch(function(err){
      if(btn) btn.disabled=false;
      toast(String((err&&err.message)||err||t("genericError")));
    });
  }
  var modeRandom=box.querySelector("#duel-mode-random");
  if(modeRandom) modeRandom.addEventListener("click",function(){
    duelState.opponentMode="random"; refreshDuelsBox();
  });
  var modeFriend=box.querySelector("#duel-mode-friend");
  if(modeFriend) modeFriend.addEventListener("click",function(){
    duelState.opponentMode="friend"; refreshDuelsBox();
  });
  var friendSelect=box.querySelector("#duel-friend");
  if(friendSelect) friendSelect.addEventListener("change",function(){
    duelState.selectedFriend=this.value; refreshDuelsBox();
  });
  var challenge=box.querySelector("#duel-challenge-btn");
  if(challenge) challenge.addEventListener("click",function(){
    var opponentId=duelState.opponentMode==="friend"
      ? duelState.selectedFriend
      : (duelState.randomOpponent?duelState.randomOpponent.id:"");
    challengeOpponent(opponentId,challenge);
  });
  var reroll=box.querySelector("#duel-reroll-btn");
  if(reroll) reroll.addEventListener("click",function(){
    reroll.disabled=true;
    var current=duelState.randomOpponent
      ? duelState.randomOpponent.id : "";
    services.randomDuelOpponent(current).then(function(res){
      duelState.randomOpponent=res.randomOpponent||null;
      refreshDuelsBox();
    }).catch(function(err){
      reroll.disabled=false;
      toast(String((err&&err.message)||err||t("genericError")));
    });
  });
  var friendForm=box.querySelector("#friend-add-form");
  if(friendForm) friendForm.addEventListener("submit",function(ev){
    ev.preventDefault();
    var input=box.querySelector("#friend-identifier");
    var identifier=input?String(input.value||"").trim():"";
    if(!identifier) return;
    var btn=box.querySelector("#friend-add-btn");
    if(btn) btn.disabled=true;
    services.sendFriendRequest(identifier).then(function(){
      /* Neutral answer whatever happened server-side: no account
         enumeration, no email ever shown. */
      toast(t("friendsRequestSentNeutral"));
      return loadDuels();
    }).catch(function(err){
      if(btn) btn.disabled=false;
      toast(String((err&&err.message)||err||t("genericError")));
    });
  });
  box.querySelectorAll("[data-friend-accept]").forEach(function(btn){
    btn.addEventListener("click",function(){
      btn.disabled=true;
      services.respondFriendRequest(btn.dataset.friendAccept,true)
        .then(function(){ toast(t("friendsAccepted")); return loadDuels(); })
        .catch(function(err){
          btn.disabled=false;
          toast(String((err&&err.message)||err||t("genericError")));
        });
    });
  });
  box.querySelectorAll("[data-friend-decline]").forEach(function(btn){
    btn.addEventListener("click",function(){
      btn.disabled=true;
      services.respondFriendRequest(btn.dataset.friendDecline,false)
        .then(function(){ toast(t("friendsDeclined")); return loadDuels(); })
        .catch(function(err){
          btn.disabled=false;
          toast(String((err&&err.message)||err||t("genericError")));
        });
    });
  });
  box.querySelectorAll("[data-friend-challenge]").forEach(function(btn){
    btn.addEventListener("click",function(){
      challengeOpponent(btn.dataset.friendChallenge,btn);
    });
  });
  box.querySelectorAll("[data-friend-remove]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var isCancel=btn.textContent===t("friendsCancelRequest");
      if(!isCancel&&btn.dataset.confirm!=="1"){
        btn.dataset.confirm="1";
        btn.textContent=t("friendsRemoveConfirm");
        return;
      }
      btn.disabled=true;
      services.removeFriend(btn.dataset.friendRemove)
        .then(function(){ toast(t("friendsRemoved")); return loadDuels(); })
        .catch(function(err){
          btn.disabled=false;
          toast(String((err&&err.message)||err||t("genericError")));
        });
    });
  });
  box.querySelectorAll("[data-duel-play]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var duel=duelState.duels.filter(function(d){
        return d.id===btn.dataset.duelPlay;
      })[0];
      if(duel) startDuel(duel);
    });
  });
  box.querySelectorAll("[data-duel-cancel]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var duel=duelState.duels.filter(function(d){
        return d.id===btn.dataset.duelCancel;
      })[0];
      if(btn.dataset.confirm!=="1"){
        btn.dataset.confirm="1";
        btn.textContent=t(duel&&duelIsChallenger(duel)
          ? "duelsConfirmCancel" : "duelsConfirmDecline");
        return;
      }
      btn.disabled=true;
      services.cancelDuel(btn.dataset.duelCancel)
        .then(function(){ return loadDuels(); })
        .catch(function(err){
          btn.disabled=false;
          toast(String((err&&err.message)||err||t("genericError")));
        });
    });
  });
}
/* Deterministic questions from the shared seed (mulberry32). */
function duelRng(seed){
  var a=seed>>>0;
  return function(){
    a|=0; a=a+0x6D2B79F5|0;
    var x=Math.imul(a^a>>>15,1|a);
    x=x+Math.imul(x^x>>>7,61|x)^x;
    return ((x^x>>>14)>>>0)/4294967296;
  };
}
function duelShuffle(arr,rng){
  var a=arr.slice();
  for(var i=a.length-1;i>0;i--){
    var j=Math.floor(rng()*(i+1)),tmp=a[i]; a[i]=a[j]; a[j]=tmp;
  }
  return a;
}
var duelPoolCache=null;
function duelPool(){
  if(duelPoolCache) return duelPoolCache;
  duelPoolCache=DATA.entries.map(function(e){
    return {chars:e[0],jyut:e[1],trads:(e[2]||[]).slice(),
      cats:(e[3]||[]).slice(),lessons:(e[4]||[]).slice(),occ:e[5]||0};
  }).filter(function(e){
    return e.chars&&e.jyut&&e.trads.length&&e.trads[0]
      &&e.chars.length<=6&&/[\u4e00-\u9fff]/.test(e.chars)
      &&!/[{}…()（）\/]/.test(e.chars)
      &&!/→|\|/.test(e.jyut)&&e.trads[0].length<=80;
  }).sort(function(a,b){
    var ka=a.chars+"|"+a.jyut,kb=b.chars+"|"+b.jyut;
    return ka<kb?-1:ka>kb?1:0;
  });
  duelPoolCache.forEach(function(e){ e.theme=vocabThemeFor(e); });
  return duelPoolCache;
}
function duelToneVariants(jyut,rng){
  var sups=["¹","²","³","⁴","⁵","⁶"],out=[],seen={};
  seen[jyut]=1;
  var positions=[];
  for(var i=0;i<jyut.length;i++)
    if(sups.indexOf(jyut[i])>-1) positions.push(i);
  duelShuffle(positions,rng).forEach(function(pos){
    duelShuffle(sups,rng).forEach(function(s){
      if(out.length>=3) return;
      var v=jyut.slice(0,pos)+s+jyut.slice(pos+1);
      if(!seen[v]){ seen[v]=1; out.push(v); }
    });
  });
  return out;
}
function duelQuestions(seed){
  var rng=duelRng(seed),pool=duelPool();
  var picked=[],seenChars={};
  duelShuffle(pool,rng).forEach(function(e){
    if(picked.length>=10||seenChars[e.chars]) return;
    seenChars[e.chars]=1; picked.push(e);
  });
  return picked.map(function(entry,idx){
    var kind=idx%2===0?"meaning":"jyut";
    var labelOf=kind==="meaning"
      ? function(e){ return e.trads[0]; }
      : function(e){ return e.jyut; };
    var correct=labelOf(entry),options=[{label:correct,ok:true}];
    if(kind==="jyut"){
      duelToneVariants(entry.jyut,rng).forEach(function(v){
        options.push({label:v,ok:false});
      });
    }
    if(options.length<4){
      var seen={}; seen[correct]=1;
      options.forEach(function(o){ seen[o.label]=1; });
      var sameCat=duelShuffle(pool.filter(function(e){
        return e!==entry&&e.cats.some(function(c){
          return entry.cats.indexOf(c)>-1;
        });
      }),rng);
      var rest=duelShuffle(pool.filter(function(e){
        return e!==entry;
      }),rng);
      sameCat.concat(rest).forEach(function(e){
        if(options.length>=4) return;
        var label=labelOf(e);
        if(label&&!seen[label]){
          seen[label]=1; options.push({label:label,ok:false});
        }
      });
    }
    return {entry:entry,kind:kind,correct:correct,
      options:duelShuffle(options,rng)};
  });
}
function startDuel(duel){
  stopGameTimers(); stopPlayback();
  game={kind:"duel",duel:duel,questions:duelQuestions(duel.seed),
    idx:0,score:0,total:10,marks:[],locked:false,
    startAt:Date.now(),elapsedMs:0,timer:null,
    submitted:false,submitting:false,submitError:"",resultDuel:null};
  game.timer=setInterval(function(){
    var el=$("duel-time");
    if(el&&game&&game.kind==="duel")
      el.textContent=duelSeconds(Date.now()-game.startAt);
  },250);
  renderDuelQuestion();
}
function renderDuelQuestion(){
  var g=game;
  if(g.idx>=g.total) return finishDuel();
  var q=g.questions[g.idx],entry=q.entry;
  g.locked=false;
  var other=duelOther(g.duel);
  var dots="";
  for(var i=0;i<g.total;i++)
    dots+='<i class="'+(i<g.marks.length?(g.marks[i]?"ok":"bad")
      :i===g.idx?"now":"")+'"></i>';
  var stage=wordIllustrationHTML(entry)
    +'<div class="qchars'+(entry.chars.length>5?" long":"")+'">'
    +esc(entry.chars)+"</div>"
    +(q.kind==="meaning"
      ? '<div class="qjyut">'+esc(entry.jyut)+"</div>"
      : '<div class="qtrad" data-tr="'+esc(entry.trads[0])+'">'
        +esc(entry.trads[0])+"</div>")
    +gameListenHTML("duel-listen");
  $("game-area").innerHTML='<div class="playarea">'
    +gameHeaderHTML('<span>'+esc(t("score"))+": "+g.score+"</span>"
      +'<span id="duel-time">'+esc(duelSeconds(Date.now()-g.startAt))
      +"</span>")
    +'<p class="duel-vs">'+avatarHTML(other.username,other.avatar,"duel-avatar-small")
    +esc(t("duelsVs",{x:other.username}))+" · "
    +esc(t("duelsQuestionOf",{a:g.idx+1,b:g.total}))+"</p>"
    +'<div class="dots" style="margin-top:12px">'+dots+"</div>"
    +'<div class="qstage">'+stage+"</div>"
    +'<p class="qask">'+esc(t(q.kind==="meaning"?"qMeaning":"qJyut"))+"</p>"
    +'<div class="options">'+q.options.map(function(o,i){
        return '<button class="option" data-duel-opt="'+i+'" data-ok="'
          +(o.ok?1:0)+'">'
          +(q.kind==="meaning"
            ? '<span data-tr="'+esc(o.label)+'">'+esc(o.label)+"</span>"
            : esc(o.label))+"</button>";
      }).join("")+"</div>"
    +'<p class="feedback" id="duel-feedback"></p>'
    +'<div class="nextrow"><button class="btn jade" id="duel-next" hidden>'
    +esc(g.idx===g.total-1?t("seeResults"):t("nextQ"))+"</button></div></div>";
  bindGameBack();
  ensureTranslations();
  speakWord(entry.chars,{jyut:entry.jyut});
  $("duel-listen").addEventListener("click",function(){
    speakWord(entry.chars,{jyut:entry.jyut});
  });
  document.querySelectorAll("[data-duel-opt]").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(g.locked) return; g.locked=true;
      var ok=btn.dataset.ok==="1";
      document.querySelectorAll("[data-duel-opt]").forEach(function(b){
        b.disabled=true;
        if(b.dataset.ok==="1") b.classList.add("correct");
      });
      if(!ok) btn.classList.add("wrong");
      g.marks.push(ok);
      if(ok) g.score++;
      srsRecord(srsWordKey(entry),ok);
      var fb=$("duel-feedback");
      if(ok){
        fb.textContent="✓ "+t("correct"); fb.className="feedback good";
      }else{
        fb.innerHTML="✗ "+esc(t("wrong",{a:"\u0001"})).replace("\u0001",
          q.kind==="meaning"
            ? '<span data-tr="'+esc(q.correct)+'">'+esc(q.correct)+"</span>"
            : esc(q.correct));
        fb.className="feedback bad";
        ensureTranslations();
      }
      speakWord(entry.chars,{jyut:entry.jyut});
      $("duel-next").hidden=false; $("duel-next").focus();
    });
  });
  $("duel-next").addEventListener("click",function(){
    g.idx++; renderDuelQuestion();
  });
}
function finishDuel(){
  var g=game;
  if(g.timer){ clearInterval(g.timer); g.timer=null; }
  if(!g.elapsedMs) g.elapsedMs=Math.max(0,Date.now()-g.startAt);
  var other=duelOther(g.duel);
  var result=g.resultDuel;
  var outcome=result?duelOutcome(result):null;
  var headline=!result
    ? (g.submitting?t("duelsLoading"):t("roundDone"))
    : outcome==="win"?t("duelsResultWin")
    : outcome==="loss"?t("duelsResultLoss",{x:other.username})
    : outcome==="draw"?t("duelsResultDraw")
    : t("duelsResultWaiting",{x:other.username});
  var face=outcome==="win"?"贏":outcome==="loss"?"輸"
    :outcome==="draw"?"和":"決";
  $("game-area").innerHTML='<div class="playarea"><div class="result">'
    +gameMedallionHTML("duel","result-medallion")
    +'<div class="zh">'+face+"</div>"
    +'<div class="big">'+esc(headline)+"</div>"
    +"<p>"+esc(t("youScored",{a:g.score,b:g.total}))
    +" · "+esc(duelSeconds(g.elapsedMs))
    +(result&&duelOtherScore(result)!==null
      ? " — "+esc(other.username)+": "
        +esc(duelScoreText(duelOtherScore(result),
          duelOtherTime(result)))
      : "")
    +(g.submitted?" · "+esc(t("xpEarned",{n:g.score*10})):"")
    +"</p>"
    +(g.submitError?'<p class="form-error" role="alert">'
      +esc(t("duelsSubmitFailed"))+" "+esc(g.submitError)+"</p>":"")
    +'<div class="nextrow">'
    +(g.submitError
      ? '<button class="btn primary" id="duel-retry-submit">'
        +esc(t("duelsRetrySubmit"))+"</button> "
      : "")
    +'<button class="btn light" id="duel-back">'
    +esc(t("backToGames"))+"</button></div></div></div>";
  $("duel-back").addEventListener("click",function(){
    stopGameTimers(); stopPlayback(); renderGamesShell();
  });
  var retry=$("duel-retry-submit");
  if(retry) retry.addEventListener("click",submitDuelResult);
  if(!g.submitted&&!g.submitting&&!g.submitError) submitDuelResult();
}
function submitDuelResult(){
  var g=game;
  if(!g||g.kind!=="duel"||g.submitted||g.submitting) return;
  g.submitting=true; g.submitError="";
  finishDuel();
  services.submitDuelScore(g.duel.id,g.score,g.elapsedMs)
    .then(function(res){
      g.submitting=false; g.submitted=true; g.resultDuel=res.duel;
      recordGame("duel",g.score,g.total);
      if(g.score>0) addXP(g.score*10);
      finishDuel();
      loadDuels();
    }).catch(function(err){
      g.submitting=false;
      g.submitError=String((err&&err.message)||err||"");
      finishDuel();
    });
}
function renderGamesShell(){
  var levels=[["all",t("allLevels")]];
  bookSlots().forEach(function(b){ bookVolumes(b).forEach(function(v){
    var has=visibleLessons().some(function(i){
      return DATA.lessons[i].book===b&&DATA.lessons[i].vol===v;
    });
    if(has) levels.push(["b"+b+"v"+v,bookTitle(b)+" · "+t("volume")+" "+v]);
  });});
  var cards=[
    ["meaning","gc-jade","意","gMeaning","gMeaningD","questions"],
    ["jyut","gc-sky","拼","gJyut","gJyutD","questions"],
    ["listen","gc-coral","聽","gListen","gListenD","questions"],
    ["memory","gc-gold","記","gMemory","gMemoryD","pairs"],
    ["sprint","gc-plum","快","gSprint","gSprintD","seconds"],
    ["speak","gc-coral","講","gSpeak","gSpeakD","questions"]
  ];
  var grammarCards=[
    ["particle","gc-coral","呀","gParticle","gParticleD","questions"],
    ["classifier","gc-jade","量","gClassifier","gClassifierD","questions"],
    ["aspect","gc-sky","咗","gAspect","gAspectD","questions"],
    ["builder","gc-gold","排","gBuilder","gBuilderD","sentences"],
    ["pattern","gc-plum","式","gPattern","gPatternD","questions"],
    ["error","gc-jade","錯","gError","gErrorD","questions"]
  ];
  function cardGrid(list){
    return '<div class="gamegrid">'+list.map(function(c){
        return '<button class="gamecard '+c[1]+'" data-game="'+c[0]+'">'
          +'<span class="gdeco" aria-hidden="true">'+icon(GAME_ICONS[c[0]]||"flower")+"</span>"
          +'<span class="ghead"><span class="gicon">'+c[2]+"</span>"
          +gameMedallionHTML(c[0],"card-medallion")+"</span>"
          +"<h3>"+esc(t(c[3]))+"</h3><p>"+esc(t(c[4]))
          +'</p><span class="gmeta">'+icon("star")+esc(t(c[5]))
          +" · +XP"+esc(bestLabel(c[0]))
          +'<span data-cefr-badge="'+c[0]+'">'+cefrBadgeHTML(gameCefrLabel(c[0]))+"</span>"
          +"</span></button>";
      }).join("")+"</div>";
  }
  var lessonOpts=DATA.lessons.map(function(l,i){return i}).filter(lessonAtLevel);
  if(gameLesson>-1 && lessonOpts.indexOf(gameLesson)<0) gameLesson=-1;
  $("view-games").innerHTML='<div class="wrap"><section class="block" style="margin-top:26px">'
    +'<div class="games-hero"><div class="games-hero-txt"><h2>'+t("gamesTitle")
    +'</h2><p class="sub">'+esc(t("gamesSub"))+"</p></div>"
    +'<img class="games-hero-img" '+themedImgAttrs(gamesImg,gamesSoberImg)+' alt="" loading="lazy"></div>'
    +'<div class="levelrow"><label for="game-level">'+esc(t("level"))+'</label><select id="game-level">'
    +levels.map(function(l){return '<option value="'+l[0]+'"'+(gameLevel===l[0]?" selected":"")+">"+esc(l[1])+"</option>"}).join("")
    +'</select><label for="game-lesson">'+esc(t("lessonLevel"))+'</label><select id="game-lesson" class="lesson-select">'
    +'<option value="-1"'+(gameLesson===-1?" selected":"")+">"+esc(t("allLessons"))+"</option>"
    +lessonOpts.map(function(i){
        return '<option value="'+i+'"'+(gameLesson===i?" selected":"")+">"
          +esc(lessonShort(i)+" · "+LESSONS[i].t)+"</option>"; }).join("")
    +'</select><label for="game-cefr">'+esc(t("cefrLevel"))+'</label><select id="game-cefr">'
    +'<option value=""'+(!gameCefr?" selected":"")+">"+esc(t("allCefr"))+"</option>"
    +CEFR_LEVELS.map(function(l){
        return '<option value="'+l+'"'+(gameCefr===l?" selected":"")+">"+l+"</option>";
      }).join("")
    +'</select><span class="scorebox"><span>★ '+fmt(xp)+" "+esc(t("xp"))+"</span><span>Lv "+level()+"</span></span></div>"
    +(function(){ var due=srsDueWordCount();
        return due?'<p class="srs-home">'+icon("clock")
          +esc(t("srsHomeDue",{n:due}))+"</p>":""; })()
    +'<div id="game-area">'
    +'<div id="duels-box">'+duelsHTML()+"</div>"
    +'<h3 class="game-sec"><span class="sec-medallion tone-coral" aria-hidden="true">'+icon("flower")+"</span>"
    +esc(t("vocabGamesTitle"))+'</h3><p class="game-sec-sub">'+esc(t("vocabGamesSub"))+"</p>"
    +cardGrid(cards)
    +'<h3 class="game-sec"><span class="sec-medallion tone-plum" aria-hidden="true">'+icon("message")+"</span>"
    +esc(t("grammarGamesTitle"))+'</h3><p class="game-sec-sub">'+esc(t("grammarGamesSub"))+"</p>"
    +cardGrid(grammarCards)
    +"</div></section></div>";
  $("game-level").addEventListener("change",function(){ gameLevel=this.value; gameLesson=-1; renderGamesShell(); });
  $("game-cefr").addEventListener("change",function(){ gameCefr=this.value; renderGamesShell(); });
  $("game-lesson").addEventListener("change",function(){
    gameLesson=+this.value;
    /* The CEFR badge of each game follows the chosen lesson. */
    document.querySelectorAll("[data-cefr-badge]").forEach(function(el){
      el.innerHTML=cefrBadgeHTML(gameCefrLabel(el.dataset.cefrBadge));
    });
  });
  document.querySelectorAll("[data-game]").forEach(function(el){
    el.addEventListener("click",function(){ startGame(el.dataset.game); });
  });
  bindDuels($("duels-box"));
  /* Duels refresh on every opening of Games (and on return from a
     game), so a signed-in learner never has to re-identify. */
  loadDuels();
}

/* ================= Tools (characters → jyutping, translation) =================
   Offline-first (Lam, 2026-12-31): both services work with no
   connection, from language data preloaded in the
   app bundle — the same approach as the hard-coded lesson
   translations and playlist:
   - Characters → jyutping: a character/word → jyutping dictionary
     built once from everything already preloaded (course
     vocabulary, every dialogue line of the 41 lessons, the bundled
     song lyrics and their vocabulary). Word-level first, so
     polyphonic characters get the reading of the word they are in;
     then character by character. Simplified characters are folded
     to traditional for the lookup.
   - Cantonese → translation: the matching preloaded dictionary.
     A known sentence (lesson dialogue, bundled lyrics line) uses
     its preloaded translation in EN/FR/中文; anything else is
     segmented by longest dictionary match and translated word by
     word (English glosses from the course, French/Chinese glosses
     from the preloaded content translations), with the breakdown
     and the offline coverage shown. Jyutping input is recognised
     too and matched against the same dictionary.
   Online and signed in, AI stays available as an optional
   refinement/completion; every AI result is kept on this device
   (localStorage) so the same text works offline afterwards. */
var toolState={jyutInput:"",trInput:"",trLang:"",jyutAi:"",trResult:null,trOffline:null};
var jyutDict=null,jyutDictKey="";
var offlineDict=null,offlineDictKey="";
function supTones(jyut){
  return String(jyut||"").replace(/([A-Za-z])([1-6])(?![0-9])/g,
    function(_m,letter,tone){ return letter+"¹²³⁴⁵⁶"[Number(tone)-1]; });
}
function jyutSyllablesOf(jyut){
  /* First listed reading only: "sing³ → seng³" / "ngo⁵ | o⁵" keep the
     standard jyutping; tone may be superscript or a digit, sometimes
     spaced ("aa ⁴"). */
  var first=String(jyut||"").split(/→|\|/)[0].replace(/\s+([¹²³⁴⁵⁶])/g,"$1");
  var out=[],m,re=/[a-z]+[¹²³⁴⁵⁶1-6]/g;
  while((m=re.exec(first.toLowerCase()))!==null) out.push(supTones(m[0]));
  return out;
}
function cleanToolChars(chars){
  return foldSimplified(String(chars||""))
    .replace(/[\s，。？！、；：,.?!;:()（）「」『』"'’‘·\-—/…{}#]/g,"");
}
function addJyutPair(dict,clean,syllables,weight){
  if(!clean||clean.length!==syllables.length) return;
  if(clean.length>1){
    var prev=dict.words[clean];
    if(!prev||weight>(dict.wordWeight[clean]||0)){
      dict.words[clean]=syllables; dict.wordWeight[clean]=weight;
    }
  }
  for(var i=0;i<clean.length;i++){
    var key=clean[i]+"|"+syllables[i];
    dict.counts[key]=(dict.counts[key]||0)+weight;
    if(!dict.chars[clean[i]]
        ||dict.counts[key]>dict.counts[clean[i]+"|"+dict.chars[clean[i]]])
      dict.chars[clean[i]]=syllables[i];
  }
}
function buildJyutDict(){
  var key=ENTRIES.length+"|"+LESSONS.length+"|"+(moduleSettings.course.enabled?"1":"0");
  if(jyutDict&&jyutDictKey===key) return jyutDict;
  var dict={words:{},wordWeight:{},chars:{},counts:{}};
  if(!moduleSettings.course.enabled){ jyutDict=dict; jyutDictKey=key; return dict; }
  ENTRIES.forEach(function(e){
    addJyutPair(dict,cleanToolChars(e.chars),jyutSyllablesOf(e.jyut),3+(e.occ||0));
  });
  /* Every preloaded lesson: dialogue lines (chars + jyutping aligned)
     and vocabulary sections, including lessons an admin hid — the
     offline dictionary keeps the full preloaded language data. */
  LESSONS.forEach(function(lesson){
    (lesson&&lesson.b||[]).forEach(function(b){
      if(b[0]==="s") (b[1]||[]).forEach(function(row){
        addJyutPair(dict,cleanToolChars(row[1]),jyutSyllablesOf(row[2]),2);
      });
      else if(b[0]==="c") (b[2]||[]).forEach(function(v){
        addJyutPair(dict,cleanToolChars(v[0]),jyutSyllablesOf(v[1]),3);
      });
    });
  });
  Object.keys(BUNDLED_LYRICS).forEach(function(id){
    var song=BUNDLED_LYRICS[id];
    var ann=song.annotations&&song.annotations.en;
    if(ann) (ann.lines||[]).forEach(function(line){
      addJyutPair(dict,cleanToolChars(line.chars),jyutSyllablesOf(line.jyut),2);
    });
    ["en","fr","zh"].forEach(function(l){
      var a=song.annotations&&song.annotations[l];
      if(a) (a.vocab||[]).forEach(function(v){
        addJyutPair(dict,cleanToolChars(v.chars),jyutSyllablesOf(v.jyut),3);
      });
    });
  });
  jyutDict=dict; jyutDictKey=key;
  return dict;
}
function charsToJyutping(text,opts){
  var dict=buildJyutDict(),unknown=0;
  var lines=String(text||"").split(/\r?\n/).map(function(line){
    /* Complementary jyutping package (to-jyutping, CanCLID, installed
       2026-12-31 at Lam's request): a complete Cantonese reading
       dictionary, preloaded in the bundle, context-aware for
       polyphonic characters. The course dictionary above still wins
       where it knows a word/character (its readings match the
       lessons); to-jyutping fills every character the course does
       not contain, so almost nothing stays without jyutping. */
    var pkgByIndex={};
    try{
      var pos=0;
      if(!moduleSettings.toJyutping.enabled) throw new Error("to-jyutping disabled");
      (ToJyutping.getJyutpingList(line)||[]).forEach(function(pair){
        if(pair&&pair[1]) pkgByIndex[pos]=String(pair[1]).split(/\s+/);
        pos+=String(pair&&pair[0]||"").length;
      });
    }catch(e){ pkgByIndex={}; }
    var tokens=[],plain=[],i=0;
    while(i<line.length){
      var matched=null;
      for(var len=Math.min(8,line.length-i);len>=2;len--){
        var word=foldSimplified(line.slice(i,i+len));
        if(dict.words[word]){ matched={chars:line.slice(i,i+len),jyut:dict.words[word]}; break; }
      }
      if(matched){
        tokens.push(matched);
        plain.push(matched.jyut.map(supTones).join(" "));
        i+=matched.chars.length;
        continue;
      }
      var ch=line[i];
      if(/[\u3400-\u9fff\uf900-\ufaff]/.test(ch)){
        var reading=dict.chars[foldSimplified(ch)];
        if(reading){
          tokens.push({chars:ch,jyut:[reading]});
          plain.push(supTones(reading));
        }else if(pkgByIndex[i]&&pkgByIndex[i].length){
          tokens.push({chars:ch,jyut:pkgByIndex[i]});
          plain.push(pkgByIndex[i].map(supTones).join(" "));
        }else{
          unknown++;
          tokens.push({chars:ch,jyut:null});
          plain.push(ch);
        }
      }else{
        tokens.push({chars:ch,jyut:[]});
        plain.push(ch);
      }
      i++;
    }
    var plainText=plain.join(" ").replace(/\s+([，。？！、；：,.?!;:])/g,"$1");
    /* Lyrics only (Lam): literary reading first — 愛 ngoi³, not oi³. */
    if(opts&&opts.lyrics&&moduleSettings.toJyutping.literaryFirst)
      plainText=applyLiteraryJyutping(line,plainText);
    return {tokens:tokens,plain:plainText};
  });
  return {lines:lines,unknown:unknown,
    plain:lines.map(function(l){ return l.plain; }).join("\n")};
}
/* ---- Offline translation dictionary (preloaded) ---- */
function buildOfflineDict(){
  var key=ENTRIES.length+"|"+LESSONS.length+"|"+(moduleSettings.course.enabled?"1":"0");
  if(offlineDict&&offlineDictKey===key) return offlineDict;
  var byChars={},byJyut={},sentences={en:{},fr:{},zh:{}};
  function addWord(chars,jyut,meaningEn,weight){
    var clean=cleanToolChars(chars);
    if(!clean||/[{}…]/.test(chars)) return;
    var syllables=jyutSyllablesOf(jyut);
    var prev=byChars[clean];
    if(!prev||weight>prev.weight){
      byChars[clean]={chars:clean,jyut:syllables,meaning:meaningEn||"",
        weight:weight,gloss:{}};
    }else if(!prev.meaning&&meaningEn) prev.meaning=meaningEn;
    if(syllables.length===clean.length){
      var jk=syllables.map(function(s){
        return s.replace(/[¹²³⁴⁵⁶]/g,function(d){ return "123456"["¹²³⁴⁵⁶".indexOf(d)]; });
      }).join(" ");
      if(jk&&(!byJyut[jk]||weight>byJyut[jk].weight)) byJyut[jk]=byChars[clean];
      var jkNoTone=jk.replace(/[1-6]/g,"");
      if(jkNoTone&&!byJyut[jkNoTone]) byJyut[jkNoTone]=byChars[clean];
    }
  }
  if(moduleSettings.course.enabled) ENTRIES.forEach(function(e){
    addWord(e.chars,e.jyut,(e.trads||[])[0]||"",3+(e.occ||0));
  });
  if(moduleSettings.course.enabled) LESSONS.forEach(function(lesson){
    (lesson&&lesson.b||[]).forEach(function(b){
      if(b[0]==="c") (b[2]||[]).forEach(function(v){
        addWord(v[0],v[1],v[2]||"",3);
      });
    });
  });
  if(moduleSettings.course.enabled) Object.keys(BUNDLED_LYRICS).forEach(function(id){
    var song=BUNDLED_LYRICS[id];
    ["en","fr","zh"].forEach(function(l){
      var a=song.annotations&&song.annotations[l];
      if(!a) return;
      (a.lines||[]).forEach(function(line){
        var k=normChars(line.chars);
        if(k&&line.translation&&!sentences[l][k])
          sentences[l][k]={translation:line.translation,note:line.note||""};
      });
      (a.vocab||[]).forEach(function(v){
        addWord(v.chars,v.jyut,l==="en"?(v.meaning||""):"",4);
        var entry=byChars[cleanToolChars(v.chars)];
        if(entry&&v.meaning) entry.gloss[l]=v.meaning;
      });
    });
  });
  if(moduleSettings.course.enabled) ["en","fr","zh"].forEach(function(l){
    (SENTENCE_TRANSLATIONS[l]||[]).forEach(function(e){
      var k=normChars(e[1]);
      if(k&&e[2]&&!sentences[l][k])
        sentences[l][k]={translation:e[2],note:e[3]||""};
    });
  });
  /* Translation memory statistics (Lam, Partie 0): unique source
     segments indexed from the course corpus — vocabulary entries,
     translated lesson sentences (41 lessons, EN/FR/中文), bundled
     lyrics lines and lesson titles. */
  /* The preloaded expression table is part of the corpus the
     translation memory consults first: a whole line that is a
     known expression (心扉, 一點一點…) resolves from memory,
     before NMT and before the rules. Only fills gaps, never
     replaces a course entry. */
  EXPRESSIONS.forEach(function(e){
    var clean=cleanToolChars(e[0]);
    if(clean&&!byChars[clean])
      byChars[clean]={chars:clean,jyut:[],meaning:e[1]||"",weight:4,
        /* Long expression segments (whole lyric lines) keep
           their full translation in the TM: cleanGloss would
           truncate at the first comma ("Bit by bit, you become
           a memory" -> "Bit by bit"). Short word glosses keep
           the brief first sense. */
        expression:clean.length>=4,
        gloss:{en:e[1]||"",fr:e[2]||"",zh:e[3]||""}};
  });
  var tmVocab=Object.keys(byChars).length;
  var tmSentenceKeys={},tmLyricsKeys={};
  ["en","fr","zh"].forEach(function(l){
    Object.keys(sentences[l]).forEach(function(k){ tmSentenceKeys[k]=1; });
  });
  Object.keys(BUNDLED_LYRICS).forEach(function(id){
    var song=BUNDLED_LYRICS[id];
    ["en","fr","zh"].forEach(function(l){
      var a=song.annotations&&song.annotations[l];
      (a&&a.lines||[]).forEach(function(line){
        var k=normChars(line.chars); if(k) tmLyricsKeys[k]=1;
      });
    });
  });
  var tmStats={vocab:tmVocab,
    sentences:Object.keys(tmSentenceKeys).length,
    lyrics:Object.keys(tmLyricsKeys).length,
    total:tmVocab+Object.keys(tmSentenceKeys).length};
  offlineDict={byChars:byChars,byJyut:byJyut,sentences:sentences,tmStats:tmStats};
  offlineDictKey=key;
  return offlineDict;
}
function cleanOfflineGloss(gloss){
  /* Word-by-word reading: "thanks (for a service…)" -> "thanks",
     "to buy, to purchase" -> "buy", "I, me" -> "I". The full gloss
     stays in Vocabulary; here brevity reads as a sentence. */
  var cleaned=cleanGloss(gloss);
  return isBadGloss(cleaned)?"":cleaned;
}
function offlineGloss(entry,target){
  if(!entry) return "";
  if(entry.gloss&&entry.gloss[target]){
    if(entry.expression){
      var full=String(entry.gloss[target]).replace(/\[[^\]]*\]/g,"").trim();
      return isBadGloss(full)?"":full;
    }
    return cleanOfflineGloss(entry.gloss[target]);
  }
  var meaning=String(entry.meaning||"").split(/\s*;\s*/)[0]
    .replace(/\s*\/\s*.*$/,"").trim();
  if(!meaning) return "";
  if(target==="en") return cleanOfflineGloss(meaning);
  /* French / Chinese glosses are preloaded too (content translations). */
  return cleanOfflineGloss(trCache[target+"|"+meaning]
    ||trCache[target+"|"+entry.meaning]||meaning);
}
/* ---- Offline translation module (cc-cedict, installed 2026-12-31) ----
   A complete Chinese→English dictionary (~120k entries, CC-CEDICT)
   bundled with the app: words the course does not contain still get
   an offline translation instead of staying in characters. It is
   large, so it loads lazily the first time a tool / lyrics
   annotation needs it (then stays in memory for the session; the
   file itself is part of the app bundle, so it works with no
   connection once the app is loaded). Course vocabulary always wins
   on ties — its glosses are Cantonese; CC-CEDICT covers written
   Chinese. French reuses the preloaded content translations when
   they know the English gloss, otherwise the English gloss is shown
   as-is rather than invented. */
var cedictDict=null,cedictLoading=null,cedictCache={};
function ensureOfflineDicts(){
  if(!moduleSettings.ccCedict.enabled) return Promise.resolve(false);
  if(cedictDict) return Promise.resolve(true);
  if(!cedictLoading){
    cedictLoading=import("./offline-dict")
      .then(function(mod){ return mod.loadCedictIndex(); })
      .then(function(index){ cedictDict=index; return true; })
      .catch(function(){ cedictLoading=null; return false; });
  }
  return cedictLoading;
}
function cedictGloss(word){
  if(!moduleSettings.ccCedict.enabled||!cedictDict||!word) return "";
  var cacheKey=word+"|"+(moduleSettings.ccCedict.filterProperNouns?"1":"0");
  if(cacheKey in cedictCache) return cedictCache[cacheKey];
  /* Sense selection filters surname / proper-noun senses first:
     冷 is "cold", not "surname Leng". */
  var defs=cedictDict[foldSimplified(word)]||cedictDict[word]||[];
  var gloss=pickCedictGloss(defs,moduleSettings.ccCedict.filterProperNouns);
  gloss=cleanOfflineGloss(gloss);
  cedictCache[cacheKey]=gloss;
  return gloss;
}
function translateOffline(text,target){
  var dict=buildOfflineDict();
  var tokens=[],known=0,total=0,exactAll=true,notes=[];
  var outLines=String(text||"").split(/\r?\n/).map(function(rawLine){
    var line=rawLine.trim();
    if(!line) return "";
    var exact=dict.sentences[target][normChars(line)];
    if(exact){
      total++; known++;
      if(exact.note) notes.push(exact.note);
      tokens.push({chars:line,jyut:charsToJyutping(line).plain,
        gloss:exact.translation,known:true});
      return exact.translation;
    }
    exactAll=false;
    var parts=[];
    if(/[\u3400-\u9fff\uf900-\ufaff]/.test(line)){
      var i=0;
      while(i<line.length){
        var ch=line[i];
        if(!/[\u3400-\u9fff\uf900-\ufaff]/.test(ch)){
          if(/[，。？！、；：,.?!;:]/.test(ch)) parts.push(ch);
          i++; continue;
        }
        var entry=null,matchedLen=0;
        for(var len=Math.min(8,line.length-i);len>=1;len--){
          var cand=dict.byChars[foldSimplified(line.slice(i,i+len))];
          if(cand){ entry=cand; matchedLen=len; break; }
        }
        /* CC-CEDICT fallback: a longer written-Chinese word beats a
           shorter course match; on a tie the course (Cantonese)
           gloss above wins. */
        var cedictWord="",cedictEn="";
        if(cedictDict&&moduleSettings.ccCedict.enabled){
          for(var clen=Math.min(moduleSettings.ccCedict.maxWordLength,line.length-i);clen>matchedLen;clen--){
            var cword=line.slice(i,i+clen);
            if(!/^[\u3400-\u9fff\uf900-\ufaff]+$/.test(cword)) continue;
            var cgloss=cedictGloss(cword);
            if(cgloss){ cedictWord=cword; cedictEn=cgloss; break; }
          }
          if(!entry&&!cedictWord){
            var single=cedictGloss(ch);
            if(single){ cedictWord=ch; cedictEn=single; }
          }
        }
        total++;
        if(cedictWord){
          known++;
          var cglossOut=target==="zh"?cedictWord
            :target==="fr"?(cleanOfflineGloss(trCache["fr|"+cedictEn]||"")||cedictEn)
            :cedictEn;
          tokens.push({chars:cedictWord,
            jyut:charsToJyutping(cedictWord).plain,gloss:cglossOut,known:true});
          parts.push(cglossOut);
          i+=cedictWord.length;
        }else if(entry){
          known++;
          var gloss=offlineGloss(entry,target)||line.slice(i,i+matchedLen);
          tokens.push({chars:line.slice(i,i+matchedLen),
            jyut:entry.jyut.map(supTones).join(" "),gloss:gloss,known:true});
          parts.push(gloss);
          i+=matchedLen;
        }else{
          tokens.push({chars:ch,jyut:"",gloss:"",known:false});
          parts.push(ch);
          i++;
        }
      }
    }else{
      /* Jyutping input: match syllable sequences (tones optional). */
      var syllables=line.toLowerCase()
        .replace(/[¹²³⁴⁵⁶]/g,function(d){ return "123456"["¹²³⁴⁵⁶".indexOf(d)]; })
        .split(/[^a-z0-9]+/).filter(Boolean);
      var j=0;
      while(j<syllables.length){
        var hit=null,hitLen=0;
        for(var n=Math.min(4,syllables.length-j);n>=1;n--){
          var cand2=dict.byJyut[syllables.slice(j,j+n).join(" ")]
            ||dict.byJyut[syllables.slice(j,j+n).join(" ").replace(/[1-6]/g,"")];
          if(cand2){ hit=cand2; hitLen=n; break; }
        }
        total++;
        if(hit){
          known++;
          var gloss2=offlineGloss(hit,target)||hit.chars;
          tokens.push({chars:hit.chars,
            jyut:hit.jyut.map(supTones).join(" "),gloss:gloss2,known:true});
          parts.push(gloss2);
          j+=hitLen;
        }else{
          tokens.push({chars:syllables[j],jyut:syllables[j],gloss:"",known:false});
          parts.push(syllables[j]);
          j++;
        }
      }
    }
    return parts.join(target==="zh"?"":" ")
      .replace(/\s+([，。？！、；：,.?!;:])/g,"$1").trim();
  });
  return {translation:outLines.filter(Boolean).join("\n"),
    jyutping:charsToJyutping(text).plain,
    note:notes.join(" "),tokens:tokens,known:known,total:total,
    exact:exactAll&&total>0,offline:true};
}
/* ---- Lyrics annotation from the offline modules (Lam, 2026-12-31) ----
   Saving lyrics never uses AI: the jyutping transcription module
   (charsToJyutping, literary reading first for lyrics — 愛 ngoi³)
   and the improved offline translation pipeline
   (offline-modules.ts: Cantonese segmentation over the expression
   table + course dictionary + CC-CEDICT, grammar handling for
   particles/aspect/negation, EN/FR/中文 post-processing, honest
   confidence score, no network at translation time) annotate
   every line in EN / FR / 中文 in the app, and the result is
   stored with the lyrics in the same save. A known sentence keeps
   its preloaded translation and teacher's note. When the improved
   module is disabled in Admin → Packages, the previous
   word-by-word pipeline (translateOffline) is the fallback; when
   both are disabled the translation stays empty rather than
   invented. Key vocabulary is the known multi-character words of
   the song, longest first, tagged Canton / Hong Kong when the
   regional table knows the word. The same annotation fills any
   gap at display time, so the jyutping / translation toggles
   never depend on a server generation — including on the shared
   link. Manually edited lines (edited=true, from the lyrics
   editor) always win over regeneration and literary correction. */
function translationMemoryHit(line,target){
  var dict=buildOfflineDict();
  var hit=dict.sentences[target]&&dict.sentences[target][normChars(line)];
  if(hit) return {translation:hit.translation,note:hit.note||"",segments:1,kind:"sentence"};
  var entry=dict.byChars[cleanToolChars(line)];
  if(entry){
    var gloss=offlineGloss(entry,target);
    if(gloss) return {translation:gloss,note:"",segments:1,kind:"vocab"};
  }
  return null;
}
function lyricsTranslateDeps(){
  var dict=buildOfflineDict();
  return {
    tm:function(line,target){ return translationMemoryHit(line,target); },
    exact:function(line){
      var hit=dict.sentences[lang]&&dict.sentences[lang][normChars(line)];
      return hit?{translation:hit.translation,note:hit.note||""}:null;
    },
    course:function(word,target){
      var entry=dict.byChars[foldSimplified(word)]||dict.byChars[word];
      if(!entry) return null;
      var gloss=offlineGloss(entry,target);
      if(!gloss) return null;
      var enGloss=offlineGloss(entry,"en");
      return {gloss:gloss,
        jyut:(entry.jyut||[]).map(supTones).join(" "),
        source:"course",weight:entry.weight||0,
        glossIsEnglishFallback:target==="fr"&&gloss===enGloss};
    },
    cedict:function(word,target){
      var en=cedictGloss(word);
      if(!en) return null;
      var gloss=target==="zh"?word
        :target==="fr"?(cleanOfflineGloss(trCache["fr|"+en]||"")||en)
        :en;
      return {gloss:gloss,jyut:"",source:"cedict",
        glossIsEnglishFallback:target==="fr"&&gloss===en};
    },
    fold:foldSimplified
  };
}
function translateLyricsLine(line,target){
  var savedLang=lang;
  /* The exact-sentence table is keyed by target language. */
  var dict=buildOfflineDict();
  var deps=lyricsTranslateDeps();
  deps.exact=function(l){
    var hit=dict.sentences[target]&&dict.sentences[target][normChars(l)];
    return hit?{translation:hit.translation,note:hit.note||""}:null;
  };
  void savedLang;
  /* Routing (verified 2026-12-31): when "Improved offline
     translation" is enabled it is ALWAYS the path taken here —
     the word-by-word pipeline only runs when improved is
     disabled, and then it is labelled [FALLBACK_DICT], never
     silent. Every result carries its path trace. */
  if(moduleSettings.improved.enabled){
    return translateLineOffline(line,target,deps,moduleSettings);
  }
  /* TM still wins over the word-by-word fallback. */
  if(moduleSettings.translationMemory.enabled){
    var tmHit=translationMemoryHit(line,target);
    if(tmHit) return {translation:tmHit.translation,path:"TRANSLATION_MEMORY",
      tokens:[],known:1,total:1,confidence:0.99,lowConfidence:false,
      exact:true,note:tmHit.note||"",model:null,elapsedMs:0,downloadedBytes:0,
      provenance:{path:"TRANSLATION_MEMORY",model:null,confidence:0.99,
        elapsed_ms:0,downloaded_bytes:0}};
  }
  if(moduleSettings.fallback.enabled){
    var res=translateOffline(line,target);
    var confidence=res.total?res.known/res.total:0;
    var fbPath=res.exact?"PHRASE_TABLE":"FALLBACK_DICT";
    return {translation:res.translation,
      path:fbPath,
      tokens:res.tokens||[],
      known:res.known,total:res.total,confidence:confidence,
      lowConfidence:confidence*100<moduleSettings.improved.lowConfidenceThreshold,
      exact:!!res.exact,note:res.note||"",model:null,elapsedMs:0,downloadedBytes:0,
      provenance:{path:fbPath,model:null,confidence:confidence,
        elapsed_ms:0,downloaded_bytes:0}};
  }
  return {translation:"",path:"LOW_CONFIDENCE",tokens:[],known:0,total:0,confidence:0,
    lowConfidence:true,exact:false,note:"",model:null,elapsedMs:0,downloadedBytes:0,
    provenance:{path:"LOW_CONFIDENCE",model:null,confidence:0,
      elapsed_ms:0,downloaded_bytes:0}};
}
/* Async pipeline with HY-MT1.5-1.8B-ONNX q4 (Lam, decision
   changed 2026-12-31): [TRANSLATION_MEMORY] → [NMT] →
   [IMPROVED_RULES] → [FALLBACK_DICT]. NMT is attempted only
   when the admin enabled it and the model was explicitly
   downloaded on this device; timeout (worker terminated),
   worker error or not-installed falls back visibly to the
   synchronous result with the reason in provenance, and
   confidence below the admin threshold becomes
   [LOW_CONFIDENCE] with the source text. Stored confidence
   is exp(mean log-prob) in 0..1; the raw mean log-prob stays
   in provenance. */
function recordLineTrace(line,target,res,skipReason,nmtError,attempt,runMeta,extra){
  var timeouts=nmtTimeouts(moduleSettings.nmt.timeoutMs,webGpuAvailable(),
    moduleSettings.nmt.backend);
  try{
    recordNmtTrace({
      at:new Date().toISOString(),
      run_id:runMeta?runMeta.runId:undefined,
      run_started_at:runMeta?runMeta.startedAt:undefined,
      source:String(line||""),
      target:target,
      path:res.path||"",
      model:res.model||null,
      confidence:(res.provenance&&typeof res.provenance.confidence==="number")
        ?res.provenance.confidence
        :(typeof res.confidence==="number"?res.confidence:null),
      elapsed_ms:attempt?attempt.elapsedMs:(res.elapsedMs||0),
      timeout_ms:attempt?attempt.timeouts.totalMs:timeouts.totalMs,
      first_token_deadline_ms:attempt
        ?attempt.timeouts.firstTokenMs:timeouts.firstTokenMs,
      load_ms:attempt?attempt.loadMs:null,
      device:attempt?attempt.device:null,
      nmt_skip_reason:skipReason||"",
      nmt_error:nmtError||"",
      translation:String(res.translation||""),
      backend:(extra&&extra.backend)||moduleSettings.nmt.backend,
      forced_nmt:!!(extra&&extra.forcedNmt)
    });
  }catch(e){ /* trace never blocks translation */ }
}
var nmtBackendFailureLogged="";
async function translateLyricsLineAsync(line,target,runMeta,nmtOpts){
  /* One pipeline everywhere (Lam, 2027-01-02): TRANSLATION_MEMORY
     → NMT if available → PHRASE_TABLE / IMPROVED_RULES →
     FALLBACK_DICT last. The diagnostic alone forces the NMT
     step (forceNmt: TM / phrase table bypassed, sync result
     kept only as the honest fallback) so its ≥4/5 criterion
     measures real inference, never a memorised line. */
  var forceNmt=!!(nmtOpts&&nmtOpts.forceNmt);
  var traceExtra={backend:moduleSettings.nmt.backend,forcedNmt:forceNmt};
  var sync=translateLyricsLine(line,target);
  if(!forceNmt
      &&(sync.path==="TRANSLATION_MEMORY"||sync.path==="PHRASE_TABLE")){
    recordLineTrace(line,target,sync,
      sync.path==="TRANSLATION_MEMORY"?"translation_memory":"phrase_table",
      "",null,runMeta,traceExtra);
    return sync;
  }
  if(!moduleSettings.nmt.enabled||!NMT_RUNTIME_AVAILABLE){
    recordLineTrace(line,target,sync,"runtime_disabled","",null,runMeta,traceExtra);
    return sync;
  }
  var attempt=await translateWithNmt(line,target,{
    timeoutMs:moduleSettings.nmt.timeoutMs,
    confidenceThreshold:moduleSettings.nmt.confidenceThreshold,
    maxNewTokens:(nmtOpts&&nmtOpts.maxNewTokens)||0,
    requireWebGpu:!!(nmtOpts&&nmtOpts.requireWebGpu),
    backend:moduleSettings.nmt.backend});
  if(!attempt||!attempt.result){
    var err=(attempt&&attempt.error)||"not_installed";
    var fullErr=err+((attempt&&attempt.stack)?"\n"+attempt.stack:"");
    var backendFailure=isNmtBackendInitFailure(err);
    if(backendFailure){
      /* Mark this backend failed on this device/build: the
         diagnostic stops here and later lines/runs report the
         same reason instead of reloading the 1.4 GB session
         (Lam, 2027-01-02: MatMulNBits pipeline failure repeated
         on lines 2 and 3). */
      recordNmtBackendFailure({backend:moduleSettings.nmt.backend,
        buildVersion:APP_BUILD_VERSION,error:err,
        runId:runMeta?runMeta.runId:""});
    }
    if(backendFailure&&nmtBackendFailureLogged!==err){
      /* Backend init failure (Lam, 2027-01-02: webgpuInit):
         written once per page session to Admin → Error logs
         (source NMT) with the exact error, awaited so the
         diagnostic run cannot finish before it lands. The
         line itself falls back to the improved-rules result;
         learners never see the technical error. */
      nmtBackendFailureLogged=err;
      try{
        await Promise.race([
          services.reportClientError({source:"nmt",level:"error",
            message:("NMT backend unavailable: "+err).slice(0,500),
            code:"NMT_BACKEND_FAILED",page:view||"admin",
            detail:fullErr.slice(0,1500)}),
          new Promise(function(resolve){ setTimeout(resolve,5000); })
        ]);
      }catch(e){ /* logging never blocks translation */ }
    }
    var res=Object.assign({},sync,{provenance:Object.assign({},
      sync.provenance||{path:sync.path,model:null,
        confidence:sync.confidence,elapsed_ms:0,downloaded_bytes:0},
      {nmt_error:err,nmt_skip_reason:classifyNmtSkipReason(err),
       backend_unavailable:backendFailure})});
    recordLineTrace(line,target,res,classifyNmtSkipReason(err),fullErr,attempt,runMeta,traceExtra);
    return res;
  }
  var nmt=attempt.result;
  var confidence01=Math.round(Math.exp(Math.max(-6,Math.min(0,nmt.confidence)))*100)/100;
  if(nmt.confidence<moduleSettings.nmt.confidenceThreshold){
    /* NMT ran but below the admin threshold (mean log-prob/
       token): the line is tagged [LOW_CONFIDENCE] with the
       model + confidence for the admin, and learners keep
       the rules translation — never the raw source text as
       a fake translation, never a visible low-confidence
       message. The NMT output itself is not post-processed
       by the rules; it is rejected whole. */
    var low=Object.assign({},sync,{path:"LOW_CONFIDENCE",
      confidence:confidence01,lowConfidence:true,model:nmt.model,
      elapsedMs:nmt.elapsedMs,downloadedBytes:nmt.downloadedBytes,
      provenance:{path:"LOW_CONFIDENCE",model:nmt.model,
        confidence:nmt.confidence,elapsed_ms:nmt.elapsedMs,
        downloaded_bytes:nmt.downloadedBytes,device:nmt.device,
        nmt_skip_reason:"low_confidence_below_threshold"}});
    recordLineTrace(line,target,low,"low_confidence_below_threshold",
      "nmt confidence "+nmt.confidence+" < threshold "
        +moduleSettings.nmt.confidenceThreshold,attempt,runMeta,traceExtra);
    return low;
  }
  var ok=Object.assign({},sync,{translation:nmt.translation,path:"NMT",
    confidence:confidence01,lowConfidence:false,model:nmt.model,
    elapsedMs:nmt.elapsedMs,downloadedBytes:nmt.downloadedBytes,
    provenance:{path:"NMT",model:nmt.model,confidence:nmt.confidence,
      elapsed_ms:nmt.elapsedMs,downloaded_bytes:nmt.downloadedBytes,
      device:nmt.device,device_errors:nmt.deviceErrors||[]}});
  recordLineTrace(line,target,ok,"","",attempt,runMeta,traceExtra);
  return ok;
}
/* Translation-path codes (PHRASE_TABLE, IMPROVED_RULES,
   FALLBACK_DICT, LOW_CONFIDENCE, TRANSLATION_MEMORY, NMT, MANUAL)
   are kept in the stored annotation / provenance for the admin
   package test, but never shown as badges in the interface
   (hidden at the owner's request, 2026-12-31). */
function translationPathBadge(path){
  return "";
}
function offlineLyricsAnnotation(text,target){
  var rawLines=String(text||"").split(/\r?\n/)
    .map(function(l){ return l.trim(); }).filter(Boolean).slice(0,120);
  var vocabByChars={},vocabOrder=[];
  var lines=rawLines.map(function(line){
    var hasChars=/[\u3400-\u9fff\uf900-\ufaff]/.test(line);
    /* A romanisation-only line keeps its jyutping when it carries
       tone numbers; a plain English hook line gets neither jyutping
       nor a made-up translation. */
    var jyutpingOnly=!hasChars&&/[a-z][1-6\u00b9\u00b2\u00b3\u2074\u2075\u2076]/i.test(line);
    var jyut=hasChars?charsToJyutping(line,{lyrics:true}).plain
      :(jyutpingOnly?supTones(line):"");
    var translation="",note="",confidence=undefined,lowConfidence=false,path=undefined;
    var model=undefined,elapsedMs=undefined,downloadedBytes=undefined;
    var noteRegion="";
    if(hasChars||jyutpingOnly){
      var res=translateLyricsLine(line,target);
      if(res.known>0||res.exact) translation=res.translation;
      note=res.note||"";
      confidence=Math.round((res.confidence||0)*100)/100;
      lowConfidence=!!res.lowConfidence;
      path=res.path||undefined;
      model=res.model||undefined;
      elapsedMs=res.elapsedMs!==undefined?res.elapsedMs:undefined;
      downloadedBytes=res.downloadedBytes!==undefined?res.downloadedBytes:undefined;
      (res.tokens||[]).forEach(function(tok){
        if(!tok.known||!tok.chars||tok.chars.length<2||tok.chars.length>6)
          return;
        if(!tok.gloss||tok.gloss===tok.chars) return;
        if(tok.source==="function"||tok.source==="latin") return;
        var regionEntry=moduleSettings.teacherRegion.enabled
          ?regionVocabFor(tok.chars):null;
        if(regionEntry&&!noteRegion) noteRegion=regionEntry.region;
        if(vocabByChars[tok.chars]) return;
        vocabByChars[tok.chars]={chars:tok.chars,
          jyut:tok.jyut||charsToJyutping(tok.chars,{lyrics:true}).plain,
          meaning:String(tok.gloss).slice(0,120),
          region:regionEntry?regionEntry.region:""};
        vocabOrder.push(tok.chars);
      });
      /* Regional teacher note: when a line uses a word typical of
         Canton or Hong Kong, say so (English note text; the region
         tag itself shows in every language, and the admin can edit
         the note per language in the lyrics editor). */
      if(!note&&noteRegion&&target==="en"&&moduleSettings.teacherRegion.enabled){
        var firstRegion=(res.tokens||[]).map(function(tok){
          return regionVocabFor(tok.chars);
        }).filter(Boolean)[0];
        if(firstRegion) note=firstRegion.chars+" ("+firstRegion.jyut+") — "
          +firstRegion.note;
      }
    }
    return {chars:line,jyut:jyut,translation:translation,note:note,
      confidence:confidence,lowConfidence:lowConfidence,path:path,
      model:model,elapsedMs:elapsedMs,downloadedBytes:downloadedBytes,
      noteRegion:noteRegion};
  });
  var vocab=vocabOrder.map(function(c,i){ return {w:vocabByChars[c],i:i}; })
    .sort(function(a,b){
      return b.w.chars.length-a.w.chars.length||a.i-b.i;
    }).slice(0,12)
    .sort(function(a,b){ return a.i-b.i; })
    .map(function(x){ return x.w; });
  return {lines:lines,vocab:vocab};
}
function offlineLyricsAnnotations(text){
  return {en:offlineLyricsAnnotation(text,"en"),
    fr:offlineLyricsAnnotation(text,"fr"),
    zh:offlineLyricsAnnotation(text,"zh")};
}
/* Literary correction for stored/bundled lyrics lines that were
   annotated before the literary priority (愛 oi³ -> ngoi³).
   Manually edited lines are never rewritten. */
function literaryCorrectLines(lines){
  if(!moduleSettings.toJyutping.literaryFirst) return lines;
  return (lines||[]).map(function(l){
    if(!l||l.edited||!l.jyut) return l;
    var corrected=applyLiteraryJyutping(l.chars,l.jyut);
    return corrected===l.jyut?l:Object.assign({},l,{jyut:corrected});
  });
}
/* Fill missing jyutping / translation / notes / vocabulary of a
   displayed song from the offline modules (current language only).
   Stored annotations always win; only gaps are filled. */
function fillLyricsOffline(data){
  if(!data||!data.exists) return data;
  var text=data.text||(data.lines||[]).map(function(l){ return l.chars; })
    .join("\n");
  if(!text) return data;
  var lines=literaryCorrectLines(data.lines||[]);
  /* Routing fix (2026-12-31, extended 2027-01-02): a stored/
     bundled annotation written by an older/weaker pipeline
     used to win forever at display, so the app showed old
     word-by-word lines ("pair couple … also / all … meat
     ache") while the diagnostic's fresh pipeline was readable.
     A non-edited line is re-annotated at display when it has
     no path, a fallback/low-confidence path, dictionary
     residue, or when translation memory / the phrase table now
     covers it exactly with a different translation. Manual
     edits and stored NMT lines are kept (rank order in
     lyrics-module.ts). */
  var exactCover=function(l){
    if(l.edited||l.path==="MANUAL"||l.path==="NMT") return false;
    var hit=translationMemoryHit(l.chars,lang);
    if(hit&&hit.translation&&hit.translation!==l.translation)
      return true;
    var dict=buildOfflineDict();
    var exact=dict.sentences[lang]&&dict.sentences[lang][normChars(l.chars)];
    return !!(exact&&exact.translation
      &&exact.translation!==l.translation
      &&translationPathRank(l.path)<30);
  };
  var needsReannotate=lines.some(function(l){
    return !l.edited&&l.path!=="MANUAL"&&(!l.path
      ||l.path==="FALLBACK_DICT"||l.path==="LOW_CONFIDENCE"
      ||hasDictionaryResidue(l.translation||"")
      ||exactCover(l));
  });
  var complete=lines.length&&lines.filter(function(l){
    return l.jyut&&l.translation;
  }).length>=lines.length/2;
  if(complete&&(data.vocab||[]).length&&!needsReannotate)
    return Object.assign({},data,{lines:lines});
  var ann=offlineLyricsAnnotation(text,lang);
  if(!lines.length) return Object.assign({},data,
    {lines:ann.lines,vocab:(data.vocab||[]).length?data.vocab:ann.vocab});
  var byChars={};
  ann.lines.forEach(function(l){ if(!byChars[l.chars]) byChars[l.chars]=l; });
  var merged=lines.map(function(l,i){
    var off=(ann.lines.length===lines.length?ann.lines[i]:null)
      ||byChars[l.chars];
    if(!off) return l;
    var stale=generatedLineReplacesStored(l,off);
    if(stale&&off.translation){
      return {chars:l.chars,jyut:l.jyut||off.jyut,
        translation:off.translation,note:l.note||off.note,
        confidence:off.confidence,lowConfidence:off.lowConfidence,
        path:off.path,noteRegion:l.noteRegion||off.noteRegion||"",
        edited:false};
    }
    return {chars:l.chars,jyut:l.jyut||off.jyut,
      translation:l.translation||off.translation,note:l.note||off.note,
      confidence:l.confidence!==undefined?l.confidence:off.confidence,
      lowConfidence:l.lowConfidence!==undefined?l.lowConfidence:off.lowConfidence,
      path:l.path||off.path,
      noteRegion:l.noteRegion||off.noteRegion||"",edited:!!l.edited};
  });
  return Object.assign({},data,{lines:merged,
    vocab:(data.vocab||[]).length?data.vocab:ann.vocab});
}
/* ---- Lyrics module (rebuilt from scratch, 2026-12-31) ----
   Public display and admin editing live in lyrics-module.ts.
   This wiring only injects what the module must not own: the
   interface language, the offline annotation pipeline (jyutping
   + translation, never AI, translations untouched), and the
   server actions. No draft cache, no remount races: each editor
   mount owns its state until destroyed. */
function regionLabel(code){
  if(code==="canton") return t("regionCanton");
  if(code==="hk") return t("regionHK");
  if(code==="both") return t("regionBoth");
  return t("regionNone");
}
/* Bundled snapshot lyrics (lyrics-data.ts) as display data, gaps
   filled by the offline modules. Used as the instant placeholder
   and as the public fallback when this copy of the app has no
   saved row for the song (shared link) — unless the admin
   deleted them, which the server reports as a tombstone. */
function bundledLyricsData(videoId){
  var b=videoId?BUNDLED_LYRICS[videoId]:null;
  if(!b) return null;
  var a=b.annotations[lang]||b.annotations.fr||b.annotations.en
    ||b.annotations.zh;
  if(!a||!a.lines||!a.lines.length) return null;
  return fillLyricsOffline({exists:true,title:b.title,artist:b.artist,
    text:b.text,lines:literaryCorrectLines(a.lines),vocab:a.vocab||[]});
}
/* Server answer wins when it has lyrics; a deletion tombstone
   wins over the bundled snapshot; an empty answer (shared copy
   without the row) falls back to the snapshot so the public
   lyrics block never disappears. */
function reconcileLyricsData(videoId,res){
  if(res&&res.exists) return fillLyricsOffline(res);
  if(res&&res.deleted)
    return {exists:false,deleted:true,title:"",artist:"",text:"",
      lines:[],vocab:[]};
  return bundledLyricsData(videoId)
    ||{exists:false,title:"",artist:"",text:"",lines:[],vocab:[]};
}
/* Annotation for save/regenerate: offline modules first; HY-MT
   only when the admin enabled it and the model is downloaded on
   this device, and only for lines neither covered by the
   translation memory / phrase table nor edited by hand. */
async function annotateLyricsForSave(text,opts){
  opts=opts||{};
  var onProgress=typeof opts.onProgress==="function"?opts.onProgress:null;
  var signal=opts.signal||null;
  var cancelled=function(){
    var e=new Error("cancelled"); e.name="LyricsAnnotateCancelled";
    return e;
  };
  var totalLines=lyricsTextLines(text).length;
  var total=totalLines*3, done=0, failures=0;
  var report=function(stage,lang){
    if(onProgress) onProgress({done:done,total:total,stage:stage,
      lang:lang,failures:failures});
  };
  await ensureOfflineDicts();
  if(signal&&signal.cancelled) throw cancelled();
  var annotations=offlineLyricsAnnotations(text);
  var nmtOn=moduleSettings.nmt.enabled&&NMT_RUNTIME_AVAILABLE;
  for(var li=0;li<3;li++){
    var l=["en","fr","zh"][li];
    var ann=annotations[l];
    var lines=ann&&ann.lines?ann.lines:[];
    for(var i=0;i<lines.length;i++){
      if(signal&&signal.cancelled) throw cancelled();
      var line=lines[i];
      var needsNmt=nmtOn&&!line.edited&&line.path!=="MANUAL"
        &&line.path!=="TRANSLATION_MEMORY"
        &&line.path!=="PHRASE_TABLE"
        &&/[\u3400-\u9fff\uf900-\ufaff]/.test(line.chars);
      report(needsNmt?"translation":"offline",l);
      if(line.edited||line.path==="MANUAL"){
        recordLineTrace(line.chars,l,
          {path:"MANUAL",translation:line.translation,model:null,
           confidence:line.confidence,elapsedMs:0},
          "manual_edit","",null);
      }else if(needsNmt){
        try{
          var res=await translateLyricsLineAsync(line.chars,l);
          if(res.path==="NMT"||res.path==="LOW_CONFIDENCE"){
            line.translation=res.translation;
            line.path=res.path;
            line.confidence=res.confidence;
            line.lowConfidence=!!res.lowConfidence;
            line.model=res.model||undefined;
            line.elapsedMs=res.elapsedMs;
            line.downloadedBytes=res.downloadedBytes;
          }
          if(res.provenance&&res.provenance.nmt_error) failures++;
        }catch(e){
          /* One line failing (backend, timeout) never blocks
             the editor: keep the offline translation for that
             line and continue; the final state says partial. */
          failures++;
        }
      }
      done++;
      report(needsNmt?"translation":"offline",l);
    }
  }
  if(signal&&signal.cancelled) throw cancelled();
  return annotations;
}
/* Editor load: the saved row is the truth (exists / deleted /
   empty). Only when that read fails do we rebuild from the
   public display read in EN / FR / 中文, so a network hiccup
   never opens an empty form over existing lyrics. */
function loadLyricsForEditor(song){
  return services.adminGetSongLyrics(song.videoId).then(function(res){
    if(res&&res.exists&&String(res.text||"").trim()){
      var annotations=res.annotations||{};
      ["en","fr","zh"].forEach(function(l){
        if(annotations[l]&&annotations[l].lines)
          annotations[l].lines=literaryCorrectLines(annotations[l].lines);
      });
      return {exists:true,text:res.text,annotations:annotations};
    }
    return {exists:false,deleted:!!(res&&res.deleted),text:"",
      annotations:{}};
  }).catch(function(){
    return Promise.all(["en","fr","zh"].map(function(l){
      return services.getSongLyrics(song.videoId,l)
        .catch(function(){ return null; });
    })).then(function(results){
      var annotations={},text="",deleted=false;
      ["en","fr","zh"].forEach(function(l,i){
        var res=results[i];
        if(res&&res.deleted) deleted=true;
        if(res&&res.exists&&String(res.text||"").trim()){
          text=text||res.text;
          annotations[l]={lines:res.lines||[],vocab:res.vocab||[]};
        }
      });
      if(text) return {exists:true,text:text,annotations:annotations};
      if(deleted) return {exists:false,deleted:true,text:"",
        annotations:{}};
      throw new Error(t("lyricsLoadFailed"));
    });
  });
}
/* The single unsaved lyrics draft (either surface): kept by the
   host so a re-render cannot eat typing, cleared on save/delete.
   Not a per-song cache — one draft, for the song being edited. */
var lyricsDraft=null;
function mountLyricsEditor(container,song,opts){
  opts=Object.assign({},opts||{});
  if(lyricsDraft&&lyricsDraft.videoId===song.videoId){
    opts.seedText=lyricsDraft.text;
    opts.seedAnnotations=lyricsDraft.annotations;
    opts.knownExists=opts.knownExists||lyricsDraft.exists;
    opts.seedDirty=true;
  }
  return mountLyricsEditorModule(container,song,{
    labels:lyricsLabels(),
    lang:lang,
    load:loadLyricsForEditor,
    annotate:annotateLyricsForSave,
    save:function(payload){
      return services.adminSaveSongLyrics({
        videoId:payload.videoId,title:payload.title,
        artist:payload.artist,text:payload.text,lang:lang,
        annotations:payload.annotations});
    },
    remove:function(videoId){
      return services.adminDeleteSongLyrics(videoId);
    },
    toast:toast,
    onEvent:function(event){
      /* Dedicated lyrics source in Admin → Error logs; title /
         videoId only, never lyrics content. */
      try{
        services.reportClientError({source:"lyrics",
          level:event.level,message:event.message,
          code:event.code,page:"admin",detail:event.detail});
      }catch(e){}
    },
    onDraftChange:function(draft){
      lyricsDraft=draft.dirty?draft:null;
    }
  },opts);
}

/* AI results kept on this device, so a text refined online can be
   reused offline (same text + mode + language). */
var TOOL_AI_CACHE_KEY="cantonese-tool-ai-v1";
function toolAiCacheGet(cacheKey){
  try{
    var map=JSON.parse(window.localStorage.getItem(TOOL_AI_CACHE_KEY)||"{}");
    return map[cacheKey]||null;
  }catch(e){ return null; }
}
function toolAiCacheSet(cacheKey,value){
  try{
    var map=JSON.parse(window.localStorage.getItem(TOOL_AI_CACHE_KEY)||"{}");
    map[cacheKey]=value;
    var keys=Object.keys(map);
    while(keys.length>100){ delete map[keys.shift()]; }
    window.localStorage.setItem(TOOL_AI_CACHE_KEY,JSON.stringify(map));
  }catch(e){}
}
function renderTools(){
  var el=$("view-tools"); if(!el) return;
  if(!toolState.trLang) toolState.trLang=lang;
  var isOwnerHere=!!isAdmin;
  var online=navigator.onLine!==false;
  el.innerHTML='<div class="wrap"><section class="block" style="margin-top:26px">'
    +'<h2>'+icon("tools")+esc(t("toolsTitle"))+'</h2><p class="sub">'+esc(t("toolsSub"))+"</p>"
    +'<p class="tool-offline-badge" id="tool-net-status" role="status">'
    +esc(t("toolOfflineReady"))+" · "+esc(t(online?"toolOnline":"toolOfflineNow"))+"</p>"
    +'<div class="tool-block"><h3>'+esc(t("toolJyutTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("toolJyutSub"))+"</p>"
    +(!moduleSettings.toJyutping.enabled||!moduleSettings.course.enabled
      ?'<p class="sub" role="status">'+esc(t("toolPackageDisabled"))+"</p>":"")
    +'<label>'+esc(t("toolJyutTitle"))
    +'<textarea id="tool-jyut-input" rows="3" maxlength="2000" placeholder="'
    +esc(t("toolJyutPh"))+'">'+esc(toolState.jyutInput)+"</textarea></label>"
    +'<div id="tool-jyut-output" aria-live="polite"></div>'
    +'<div class="lyrics-actions">'
    +'<button type="button" class="btn" id="tool-jyut-copy">'+esc(t("toolCopy"))+"</button>"
    +(isOwnerHere
      ?'<button type="button" class="btn primary" id="tool-jyut-ai">'+esc(t("toolJyutAi"))+"</button>"
      :"")
    +"</div>"
    +'<div id="tool-jyut-ai-output" aria-live="polite"></div></div>'
    +'<div class="tool-block"><h3>'+esc(t("toolTrTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("toolTrSub"))+"</p>"
    +(!moduleSettings.ccCedict.enabled||!moduleSettings.course.enabled
      ?'<p class="sub" role="status">'+esc(t("toolPackageDisabled"))+"</p>":"")
    +'<label>'+esc(t("toolTrTitle"))
    +'<textarea id="tool-tr-input" rows="3" maxlength="2000" placeholder="'
    +esc(t("toolTrPh"))+'">'+esc(toolState.trInput)+"</textarea></label>"
    +'<div class="lyrics-actions"><label>'+esc(t("toolTrLang"))
    +' <select id="tool-tr-lang" aria-label="'+esc(t("toolTrLang"))+'">'
    +[["en","English"],["fr","Français"],["zh","中文（繁體）"]].map(function(o){
      return '<option value="'+o[0]+'"'+(toolState.trLang===o[0]?" selected":"")+">"+o[1]+"</option>";
    }).join("")+"</select></label>"
    +'<button type="button" class="btn primary" id="tool-tr-btn">'+esc(t("toolTrBtn"))+"</button>"
    +'<button type="button" class="btn" id="tool-tr-copy">'+esc(t("toolCopy"))+"</button>"
    +(isOwnerHere
      ?'<button type="button" class="btn" id="tool-tr-ai">'+esc(t("toolTrAi"))+"</button>"
      :"")
    +"</div>"
    +'<div id="tool-tr-output" aria-live="polite"></div>'
    +'<div id="tool-tr-ai-output" aria-live="polite"></div></div>'
    +"</section></div>";
  labelInputs(el);
  function paintNetStatus(){
    var badge=$("tool-net-status");
    if(badge) badge.textContent=t("toolOfflineReady")+" · "
      +t(navigator.onLine!==false?"toolOnline":"toolOfflineNow");
  }
  window.addEventListener("online",paintNetStatus);
  window.addEventListener("offline",paintNetStatus);
  var jyutInput=$("tool-jyut-input"),jyutOut=$("tool-jyut-output");
  function paintJyut(){
    toolState.jyutInput=jyutInput.value;
    toolState.jyutAi="";
    var aiOut=$("tool-jyut-ai-output"); if(aiOut) aiOut.innerHTML="";
    var aiButton=$("tool-jyut-ai");
    if(!jyutInput.value.trim()){
      jyutOut.innerHTML="";
      if(aiButton) aiButton.hidden=true;
      return;
    }
    var res=charsToJyutping(jyutInput.value);
    if(aiButton) aiButton.hidden=res.unknown===0;
    jyutOut.innerHTML=res.lines.map(function(line){
      return '<div class="tool-jyut-line">'+line.tokens.map(function(tok){
        if(tok.jyut===null)
          return '<span class="tool-token unknown"><span class="zh">'+esc(tok.chars)
            +'</span><span class="tool-token-jyut">?</span></span>';
        if(!tok.jyut.length)
          return '<span class="tool-token punct"><span class="zh">'+esc(tok.chars)+"</span></span>";
        return tok.chars.split("").map(function(ch,idx){
          return '<span class="tool-token"><span class="zh">'+esc(ch)
            +'</span><span class="tool-token-jyut">'+esc(supTones(tok.jyut[idx]||""))+"</span></span>";
        }).join("");
      }).join("")+"</div>";
    }).join("")
    +(res.unknown
      ?'<p class="sub">'+esc(t("toolJyutUnknown",{n:res.unknown}))+"</p>":"");
  }
  jyutInput.addEventListener("input",paintJyut);
  paintJyut();
  function copyText(text){
    if(!text||!text.trim()) return;
    if(navigator.clipboard&&navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(function(){ toast(t("toolCopied")); })
        .catch(function(){});
  }
  var copyBtn=$("tool-jyut-copy");
  if(copyBtn) copyBtn.addEventListener("click",function(){
    copyText(toolState.jyutAi||charsToJyutping(jyutInput.value).plain);
  });
  var aiBtn=$("tool-jyut-ai");
  if(aiBtn) aiBtn.addEventListener("click",function(){
    var text=jyutInput.value.trim(); if(!text) return;
    var out=$("tool-jyut-ai-output");
    var cacheKey="jyutping|"+lang+"|"+text;
    var cached=toolAiCacheGet(cacheKey);
    if(cached&&cached.jyutping){
      toolState.jyutAi=cached.jyutping;
      out.innerHTML='<div class="tool-result"><p class="sub">'
        +esc(t("toolCachedAi"))+'</p><div class="tool-jyut-plain">'
        +esc(cached.jyutping)+"</div></div>";
      return;
    }
    aiBtn.disabled=true; aiBtn.textContent=t("toolWorking");
    services.cantoneseTool("jyutping",lang,text).then(function(res){
      aiBtn.disabled=false; aiBtn.textContent=t("toolJyutAi");
      if(!res||!res.ok||!res.jyutping){
        out.innerHTML='<p class="form-error" role="alert">'+esc(t("toolFailed"))+"</p>";
        return;
      }
      toolAiCacheSet(cacheKey,res);
      toolState.jyutAi=res.jyutping;
      out.innerHTML='<div class="tool-result"><div class="tool-jyut-plain">'
        +esc(res.jyutping)+"</div></div>";
    }).catch(function(){
      aiBtn.disabled=false; aiBtn.textContent=t("toolJyutAi");
      out.innerHTML='<p class="form-error" role="alert">'+esc(t("toolFailed"))+"</p>";
    });
  });
  var trInput=$("tool-tr-input"),trLang=$("tool-tr-lang"),
    trBtn=$("tool-tr-btn"),trAiBtn=$("tool-tr-ai");
  /* Same pipeline as lyrics/diagnostic (Lam, 2027-01-02): the
     tool used to call the old word-by-word translateOffline
     directly, so it showed "also / all", "meat ache" gibberish
     for lines the phrase table / improved rules cover. Now:
     TRANSLATION_MEMORY → PHRASE_TABLE / IMPROVED_RULES →
     FALLBACK_DICT last, instantly while typing; NMT (when the
     admin enabled it and the model is on this device) only on
     the explicit Translate click, never per keystroke. */
  function paintOfflineTr(){
    toolState.trInput=trInput.value;
    toolState.trLang=trLang.value;
    toolState.trResult=null;
    var aiOut=$("tool-tr-ai-output"); if(aiOut) aiOut.innerHTML="";
    var out=$("tool-tr-output"); if(!out) return;
    if(!trInput.value.trim()){ toolState.trOffline=null; out.innerHTML=""; return; }
    var text=trInput.value.trim();
    var res=translateLyricsLine(text,trLang.value);
    res.jyutping=charsToJyutping(text).plain;
    toolState.trOffline=res;
    var label=res.path==="TRANSLATION_MEMORY"||res.path==="PHRASE_TABLE"
      ?"toolOfflineExact"
      :res.path==="FALLBACK_DICT"?"toolOfflineWords":"toolOfflineImproved";
    out.innerHTML='<div class="tool-result">'
      +'<p class="sub">'+esc(t(label))
      +" · "+esc(t("toolCoverage",{a:res.known,b:res.total}))+"</p>"
      +'<div class="tool-translation">'+esc(res.translation)+"</div>"
      +(res.jyutping?'<div class="tool-jyut-plain">'+esc(res.jyutping)+"</div>":"")
      +(res.note?'<p class="tnote"><b>'+esc(t("teacherNote"))+(lang==="fr"?" :":":")
        +"</b> "+esc(res.note)+"</p>":"")
      +(!res.exact&&res.tokens&&res.tokens.length
        ?'<div class="tool-breakdown">'+res.tokens.map(function(tok){
            var jyut=tok.jyut
              ?(Array.isArray(tok.jyut)?tok.jyut.map(supTones).join(" "):tok.jyut)
              :"";
            return '<span class="tool-word'+(tok.known?"":" unknown")+'">'
              +'<span class="zh">'+esc(tok.chars)+"</span>"
              +(jyut?'<span class="tool-token-jyut">'+esc(jyut)+"</span>":"")
              +'<span class="tool-word-gloss">'
              +esc(tok.known?tok.gloss:t("toolUnknownWord"))+"</span></span>";
          }).join("")+"</div>"
        :"")
      +"</div>";
  }
  trInput.addEventListener("input",paintOfflineTr);
  trLang.addEventListener("change",paintOfflineTr);
  if(trBtn) trBtn.addEventListener("click",function(){
    paintOfflineTr();
    var text=trInput.value.trim();
    if(!text||!moduleSettings.nmt.enabled) return;
    var sync=toolState.trOffline;
    if(sync&&(sync.path==="TRANSLATION_MEMORY"
        ||sync.path==="PHRASE_TABLE")) return;
    trBtn.disabled=true;
    translateLyricsLineAsync(text,trLang.value,null,{
      maxNewTokens:96,
      requireWebGpu:nmtDiagRisk().constrained
        &&moduleSettings.nmt.backend!=="wasm"
    }).then(function(res){
      trBtn.disabled=false;
      if(trInput.value.trim()!==text) return;
      if(res&&res.path==="NMT"&&res.translation){
        toolState.trOffline=res;
        var out=$("tool-tr-output");
        if(out) out.innerHTML='<div class="tool-result">'
          +'<div class="tool-translation">'+esc(res.translation)+"</div>"
          +'<div class="tool-jyut-plain">'
          +esc(charsToJyutping(text).plain)+"</div></div>";
      }
    }).catch(function(){ trBtn.disabled=false; });
  });
  paintOfflineTr();
  /* Load the big offline translation dictionary (cc-cedict) in the
     background when the Tools open, then repaint both tools with
     the fuller coverage. */
  ensureOfflineDicts().then(function(ready){
    if(!ready||!document.body.contains(trInput)) return;
    paintNetStatus(); paintJyut(); paintOfflineTr();
  });
  var trCopy=$("tool-tr-copy");
  if(trCopy) trCopy.addEventListener("click",function(){
    var res=toolState.trResult||toolState.trOffline;
    copyText(res&&res.translation);
  });
  if(trAiBtn) trAiBtn.addEventListener("click",function(){
    var text=trInput.value.trim(); if(!text) return;
    var out=$("tool-tr-ai-output");
    var cacheKey="translate|"+trLang.value+"|"+text;
    function paintAi(res,cached){
      toolState.trResult=res;
      out.innerHTML='<div class="tool-result">'
        +(cached?'<p class="sub">'+esc(t("toolCachedAi"))+"</p>":"")
        +'<div class="tool-translation">'+esc(res.translation)+"</div>"
        +(res.jyutping?'<div class="tool-jyut-plain">'+esc(res.jyutping)+"</div>":"")
        +(res.note?'<p class="tnote"><b>'+esc(t("teacherNote"))+(lang==="fr"?" :":":")
          +"</b> "+esc(res.note)+"</p>":"")
        +"</div>";
    }
    var cached=toolAiCacheGet(cacheKey);
    if(cached&&cached.translation){ paintAi(cached,true); return; }
    trAiBtn.disabled=true; trAiBtn.textContent=t("toolWorking");
    services.cantoneseTool("translate",trLang.value,text).then(function(res){
      trAiBtn.disabled=false; trAiBtn.textContent=t("toolTrAi");
      if(!res||!res.ok||!res.translation){
        out.innerHTML='<p class="form-error" role="alert">'+esc(t("toolFailed"))+"</p>";
        return;
      }
      toolAiCacheSet(cacheKey,res);
      paintAi(res,false);
    }).catch(function(){
      trAiBtn.disabled=false; trAiBtn.textContent=t("toolTrAi");
      out.innerHTML='<p class="form-error" role="alert">'+esc(t("toolFailed"))+"</p>";
    });
  });
}

/* ================= Music (Cantopop playlist) =================
   Lam's YouTube Music playlist as a themed playback bar only: no
   image, no video surface. Playback runs through YouTube's official
   IFrame player kept off-screen; the bar shows title, performer,
   album and year (from the playlist feed via getPlaylistTracks,
   "—" when YouTube does not provide them) with prev/play/next and a
   seek bar. The small external-link button opens the exact
   playlist in YouTube Music. */
var MUSIC_PLAYLIST_URL="https://music.youtube.com/playlist?list=PLOKnHIaqNXMd7qh0g65tu20b69nlP14h1&si=R5RLxwJk35OqnEbC&drli=1";
var MUSIC_PLAYLIST_ID="PLOKnHIaqNXMd7qh0g65tu20b69nlP14h1";
/* Preloaded playlist (Lam, 2026-12-30): every title/artist is baked
   into the app (playlist-data.ts, fetched once) so opening Music —
   signed in or not, first play or not — never re-downloads the whole
   list. A manual refresh stores the live list on this device and it
   then takes over from the snapshot. Only the lyrics badges (video
   ids) still come from the server, so admin lyrics changes stay
   visible to everyone. */
var PLAYLIST_DEVICE_KEY="cantonese-playlist-tracks-v1";
function preloadedPlaylistTracks(){
  try{
    var raw=window.localStorage.getItem(PLAYLIST_DEVICE_KEY);
    if(raw){
      var saved=JSON.parse(raw);
      if(saved&&Array.isArray(saved.tracks)&&saved.tracks.length>50)
        return saved.tracks.map(function(tr){
          return {videoId:tr[0],title:tr[1],artist:tr[2]||"",hasLyrics:false};
        });
    }
  }catch(e){}
  return PLAYLIST_TRACKS.map(function(tr){
    return {videoId:tr[0],title:tr[1],artist:tr[2]||"",hasLyrics:false};
  });
}
function saveDevicePlaylistTracks(tracks){
  try{
    window.localStorage.setItem(PLAYLIST_DEVICE_KEY,JSON.stringify({
      at:Date.now(),
      tracks:tracks.map(function(tr){ return [tr.videoId,tr.title,tr.artist||""]; })
    }));
  }catch(e){}
}
var musicPlayer=null,musicTimer=null,musicTracks={};
/* Cross-browser playback state: whether the YouTube player API is
   ready, whether loading it failed (tracking prevention / blockers
   in Edge, Firefox, Safari, Brave…), a play pressed before the
   player was ready, and consecutive unavailable-song skips. */
var musicPlayerReady=false,musicLoadFailed=false,musicPendingPlay=false;
var musicPendingSkip=0,musicErrorSkips=0;
var musicStatusKind="",paintMusicStatus=null,retryMusicLoad=null;
var musicApiLoadCallbacks=null,musicPlayerAttempts=0,musicPlayerWatchdog=null;
var musicLastGestureAt=0,musicBlockedRetries=0,retryMusicPlay=null;
/* Music never starts on its own (Lam, 2027-01-01): no preload on
   first tap/key, no preload when the Music tab is touched, no
   resume on the first tap after reopening. The YouTube iframe/API
   is created only from an explicit action — Play, choosing a
   track, previous/next, retry or "show player" — and a playing
   state reported without such an explicit start is paused again
   immediately (shouldPauseSpontaneousPlay). */
var musicExplicitStart=false;
try{ window.localStorage.removeItem("cantonese-music-want"); }catch(e){}
function setMusicStatus(kind){
  musicStatusKind=kind||"";
  if(paintMusicStatus) paintMusicStatus();
}
/* iOS / iPadOS (incl. iPad reporting as Mac): the volume slider is
   ignored by the system (hardware buttons only), so it is hidden
   there and only mute stays. */
function isIOSMusicDevice(){
  try{
    var ua=navigator.userAgent||"";
    return /iPhone|iPad|iPod/.test(ua)
      || (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  }catch(e){ return false; }
}
/* Whole Apple ecosystem: iPhone / iPad / iPod (every browser there is
   WebKit — Safari, Chrome, Edge, Firefox alike) and Safari on Mac.
   Used for the playback priming and native-player fallback below,
   where WebKit's autoplay rules are the strict ones. */
function isAppleWebKitDevice(){
  try{
    if(isIOSMusicDevice()) return true;
    var ua=navigator.userAgent||"";
    return /Macintosh|Mac OS X/.test(ua)&&/Safari/.test(ua)
      &&!/Chrome|Chromium|Edg|OPR|Firefox/.test(ua);
  }catch(e){ return false; }
}
/* Prime playback inside the user's tap, synchronously: WebKit only
   honours autoplay / audio-session changes chained to a gesture, so
   declaring the "playback" audio session and the Media Session state
   here (instead of after the player API answers) is what lets the
   music start — and keep going on the lock screen — on iPhone, iPad
   and Mac Safari. Harmless elsewhere. */
function primeMusicPlayback(){
  musicLastGestureAt=Date.now();
  try{
    if(navigator.audioSession) navigator.audioSession.type="playback";
  }catch(e){}
  /* Unlock the silent keepalive inside this tap: mobile browsers
     (WebKit above all) only let an <audio> element start from a
     gesture the first time; afterwards the tick can restart it
     programmatically whenever music is wanted. */
  registerMediaSessionHandlers();
  var audio=ensureMusicKeepalive();
  if(audio&&audio.paused){
    try{
      var promise=audio.play();
      if(promise&&promise.catch) promise.catch(function(){});
    }catch(e){}
  }
  updateMediaSession();
}
function showMusicFallback(){
  musicExplicitStart=true;
  var host=ensureMusicHost();
  if(host) host.classList.add("music-fallback");
}
function hideMusicFallback(){
  var host=document.getElementById("music-yt-host");
  if(host) host.classList.remove("music-fallback");
}
/* Load YouTube's IFrame API with retries, a timeout per attempt
   and a failure path only after every attempt (Lam, 2027-01-02:
   on Cloudflare the CSP allowed the youtube-nocookie frame but
   not this www.youtube.com script, so the player could never
   load — CSP fixed in the Worker + _headers). Strict tracking
   prevention / content blockers can still silently block the
   script; onFail then shows the plain embed player instead
   (see ensureMusicHost), which still plays with YouTube's own
   controls in those browsers. */
function loadYouTubeApi(onReady,onFail){
  if(window.YT&&window.YT.Player){ onReady(); return; }
  /* One load sequence at a time: extra Play/track taps while it
     runs just join the same sequence instead of racing scripts. */
  if(musicApiLoadCallbacks){
    musicApiLoadCallbacks.push({onReady:onReady,onFail:onFail});
    return;
  }
  musicApiLoadCallbacks=[{onReady:onReady,onFail:onFail}];
  var settled=false,attempt=0;
  function settleAll(ok){
    var callbacks=musicApiLoadCallbacks||[];
    musicApiLoadCallbacks=null;
    callbacks.forEach(function(cb){ if(ok) cb.onReady(); else cb.onFail(); });
  }
  var prevReady=window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady=function(){
    if(prevReady) prevReady();
    /* Even after a failure, recover automatically if the API
       does arrive late on a slow connection. */
    if(settled&&musicPlayerReady) return;
    settled=true; settleAll(true);
  };
  function tryAttempt(){
    attempt++;
    if(window.YT&&window.YT.Player){ settled=true; settleAll(true); return; }
    /* A previous attempt may have loaded iframe_api but lost
       www-widgetapi.js (blocked / dropped): YT.loading stays 1
       and re-adding iframe_api would do nothing. Reset the
       loader flag so the retry really re-injects the widget. */
    try{
      if(window.YT&&!window.YT.Player&&attempt>1){
        window.YT.loading=0; window.YT.loaded=0;
      }
    }catch(e){}
    var existing=document.querySelector("script[data-yt-api]");
    if(existing) existing.remove();
    var widget=document.getElementById("www-widgetapi-script");
    if(widget&&attempt>1) widget.remove();
    var myAttempt=attempt,attemptFailed=false;
    var timer=setTimeout(function(){ failAttempt(); },9000);
    var sc=document.createElement("script");
    /* Cache-bust retries only: a blocked/failed first response
       must not be replayed from cache. */
    sc.src="https://www.youtube.com/iframe_api"
      +(attempt>1?"?retry="+attempt:"");
    sc.async=true; sc.dataset.ytApi="1";
    sc.onerror=function(){ clearTimeout(timer); failAttempt(); };
    sc.onload=function(){
      /* iframe_api loaded; www-widgetapi.js follows and fires
         onYouTubeIframeAPIReady. If that second script is the
         one being blocked, the attempt timer above retries. */
      if(window.YT&&window.YT.Player){
        clearTimeout(timer); settled=true; settleAll(true);
      }
    };
    function failAttempt(){
      if(settled||attemptFailed||myAttempt!==attempt) return;
      attemptFailed=true;
      sc.dataset.failed="1";
      if(shouldRetryYouTubeLoad(attempt,YOUTUBE_API_MAX_ATTEMPTS)){
        setTimeout(tryAttempt,youtubeLoadRetryDelayMs(attempt));
      }else{
        settled=true; settleAll(false);
      }
    }
    document.head.appendChild(sc);
  }
  tryAttempt();
}
/* Background playback (mobile, incl. locked phone): the YouTube
   player lives in a host attached to <body>, outside every view, and
   is never destroyed on navigation or re-render (language change
   included) — hiding a view therefore cannot stop the music. The
   host stays inside the viewport (invisible, bottom corner) at
   YouTube's minimum player size instead of off-screen at 1x1, so
   mobile browsers are far less likely to throttle/pause it as an
   invisible video. wantPlaying remembers the user's intent: if the
   system pauses playback while the phone is locked / the tab hidden
   without the user asking (in-app pause and lock-screen pause both
   clear it), playback is retried in the background and on return.
   Full Media Session metadata + position + lock-screen controls and
   the "playback" audio-session type make the OS treat this as real
   media playback, which is what keeps it going on the lock screen
   where the browser allows it.
   Brave-inspired background play (Lam, 2026-12-30): Brave's
   "background play" stops sites pausing media when the tab/app goes
   to the background. A page cannot inject that into YouTube's
   cross-origin iframe, so it mimics the effect from outside:
   (1) a silent looping <audio> keepalive, unlocked in the play tap
   and kept running while music is wanted, holds the OS audio
   session as real playback (the page is not suspended as idle web
   audio when the screen locks or the app is switched away);
   (2) the player host stays in-viewport and unoccluded, never
   display:none / off-screen, so it is not throttled as invisible;
   (3) the moment the page is hidden / frozen / blurred, playback
   is retried on a short escalating schedule instead of waiting
   for the throttled background timer, and again on return.
   Where the browser still refuses (some WebKit versions pause
   iframe video on lock no matter what), the first tap back — or
   the lock-screen play control — resumes it. */
var musicState={videoId:"",title:"",artist:"",playing:false,wantPlaying:false};
var musicResumeHooked=false;
function ensureMusicHost(){
  var host=document.getElementById("music-yt-host");
  if(!host){
    host=document.createElement("div");
    host.id="music-yt-host";
    /* The iframe is built by hand (instead of letting the API create
       it) so the playback permissions — autoplay after a tap,
       encrypted media, picture-in-picture — are granted BEFORE the
       embed loads: setting "allow" afterwards, as before, is too
       late for Chrome / Edge / Safari permission delegation and
       could block playback. The youtube-nocookie host plus an
       explicit origin and playsinline keep the embed working under
       Safari ITP, Firefox / Edge tracking prevention and on iOS
       (inline instead of forced fullscreen). If the API script is
       blocked, this same iframe is revealed as a plain player with
       YouTube's own controls (music-fallback), closable with the X
       while playback continues hidden. */
    var origin="";
    try{
      if(/^https?:$/.test(window.location.protocol))
        origin="&origin="+encodeURIComponent(window.location.origin);
    }catch(e){}
    host.innerHTML='<button type="button" id="music-fallback-close"'
      +' aria-label="'+esc(t("closeBtn"))+'" title="'+esc(t("closeBtn"))+'">'
      +icon("x")+"</button>"
      +'<iframe id="music-yt" title="YouTube"'
      +' src="https://www.youtube-nocookie.com/embed/videoseries?list='
      +MUSIC_PLAYLIST_ID+'&enablejsapi=1&playsinline=1&rel=0&autoplay=0'+origin+'"'
      +' allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"'
      +' allowfullscreen webkitallowfullscreen mozallowfullscreen'
      +' referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    document.body.appendChild(host);
    var closeBtn=document.getElementById("music-fallback-close");
    if(closeBtn) closeBtn.addEventListener("click",hideMusicFallback);
  }
  return host;
}
/* Pin the player in the phone's notification shade / lock screen
   (Media Session, Lam 2026-12-30): metadata (title, artist, album,
   artwork in several sizes), playback state, position and the
   play / pause / previous / next / seek / stop controls are
   declared as soon as music is launched — handlers are registered
   in the play tap itself, before the YouTube player is ready, and
   metadata is set even before the first track title is known, so
   Android / iOS can pin the media notification right away and keep
   it (paused state included, with its play button) instead of
   dropping it. Honest limits: a web page cannot force the pin —
   the browser/OS decides whether to show it (Chrome/Android and
   Safari/iOS do for declared media sessions; some browsers show
   nothing), the sound itself comes from YouTube's cross-origin
   iframe, and a browser that pauses iframe video on lock can
   still stop the audio even though the notification stays. */
var mediaSessionHandlersSet=false;
function registerMediaSessionHandlers(){
  if(mediaSessionHandlersSet) return;
  try{
    if(!("mediaSession" in navigator)) return;
    /* One try per handler: browsers that do not support an action
       (e.g. seekto / stop in Firefox or Safari) throw on it, and
       that must not abort the others. */
    var setHandler=function(action,fn){
      try{ navigator.mediaSession.setActionHandler(action,fn); }
      catch(e){}
    };
    setHandler("play",function(){
      musicExplicitStart=true;
      musicState.wantPlaying=true;
      if(musicPlayer&&musicPlayer.playVideo) musicPlayer.playVideo();
      else musicPendingPlay=true;
      syncMusicKeepalive(); updateMediaSession();
    });
    setHandler("pause",function(){
      musicState.wantPlaying=false; musicExplicitStart=false; musicState.playing=false;
      musicPendingPlay=false;
      syncMusicKeepalive();
      if(musicPlayer&&musicPlayer.pauseVideo) musicPlayer.pauseVideo();
      updateMediaSession();
    });
    setHandler("nexttrack",function(){
      musicExplicitStart=true;
      musicState.wantPlaying=true;
      if(musicPlayer&&musicPlayer.nextVideo) musicPlayer.nextVideo();
      updateMediaSession();
    });
    setHandler("previoustrack",function(){
      musicExplicitStart=true;
      musicState.wantPlaying=true;
      if(musicPlayer&&musicPlayer.previousVideo) musicPlayer.previousVideo();
      updateMediaSession();
    });
    setHandler("seekbackward",function(ev){
      var back=(ev&&ev.seekOffset)||10;
      if(musicPlayer&&musicPlayer.seekTo)
        musicPlayer.seekTo(Math.max(0,(musicPlayer.getCurrentTime()||0)-back),true);
    });
    setHandler("seekforward",function(ev){
      var fwd=(ev&&ev.seekOffset)||10;
      if(musicPlayer&&musicPlayer.seekTo)
        musicPlayer.seekTo((musicPlayer.getCurrentTime()||0)+fwd,true);
    });
    setHandler("seekto",function(ev){
      if(ev&&typeof ev.seekTime==="number"&&musicPlayer&&musicPlayer.seekTo)
        musicPlayer.seekTo(ev.seekTime,!!ev.fastSeek);
    });
    setHandler("stop",function(){
      musicState.wantPlaying=false; musicState.playing=false;
      musicPendingPlay=false;
      syncMusicKeepalive();
      if(musicPlayer&&musicPlayer.pauseVideo) musicPlayer.pauseVideo();
      updateMediaSession();
    });
    mediaSessionHandlersSet=true;
  }catch(e){}
}
function syncMediaPosition(){
  try{
    if(!("mediaSession" in navigator)
      ||!navigator.mediaSession.setPositionState) return;
    if(!musicPlayer||!musicPlayer.getDuration) return;
    var dur=musicPlayer.getDuration()||0;
    var cur=musicPlayer.getCurrentTime()||0;
    if(dur>0&&isFinite(dur))
      navigator.mediaSession.setPositionState({
        duration:dur,playbackRate:1,
        position:Math.min(Math.max(cur,0),dur)
      });
  }catch(e){}
}
function updateMediaSession(){
  try{
    /* "playback" audio session: the OS keeps audio going with the
       screen locked / silent switch on, like a music app, instead
       of treating it as ambient web audio (Safari / Chrome). */
    if(navigator.audioSession) navigator.audioSession.type="playback";
  }catch(e){}
  registerMediaSessionHandlers();
  try{
    if(!("mediaSession" in navigator)) return;
    if(window.MediaMetadata){
      var meta={
        title:musicState.title||"ASIA - CANTOPOP",
        artist:musicState.artist||"ASIA - CANTOPOP",
        album:"ASIA - CANTOPOP"
      };
      if(musicState.videoId) meta.artwork=[
        {src:"https://i.ytimg.com/vi/"+musicState.videoId+"/mqdefault.jpg",
          sizes:"320x180",type:"image/jpeg"},
        {src:"https://i.ytimg.com/vi/"+musicState.videoId+"/hqdefault.jpg",
          sizes:"480x360",type:"image/jpeg"},
        {src:"https://i.ytimg.com/vi/"+musicState.videoId+"/sddefault.jpg",
          sizes:"640x480",type:"image/jpeg"}
      ];
      navigator.mediaSession.metadata=new window.MediaMetadata(meta);
    }
    navigator.mediaSession.playbackState=
      musicState.playing||musicState.wantPlaying?"playing":"paused";
  }catch(e){}
  syncMediaPosition();
}
/* Keepalive loop (see background-play note above): one second of
   generated audio, looped. The signal is deliberately not pure
   digital silence — some browsers/OSes ignore an all-zero stream
   as "no audio" and suspend the page on lock/app switch — but its
   amplitude (24/32768, volume 0.01) is far below audibility. The
   element is excluded from remote playback so it never hijacks
   an AirPlay / Cast route from the music. Honest limit: this
   strengthens background playback, it cannot guarantee it; the
   sound itself comes from YouTube's cross-origin iframe, which
   some browsers/OSes pause on lock no matter what a page does. */
var musicKeepalive=null;
function ensureMusicKeepalive(){
  if(musicKeepalive) return musicKeepalive;
  try{
    var rate=8000,frames=rate,bytes=44+frames*2;
    var buf=new ArrayBuffer(bytes),view=new DataView(buf);
    var writeStr=function(off,str){
      for(var i=0;i<str.length;i++) view.setUint8(off+i,str.charCodeAt(i));
    };
    writeStr(0,"RIFF"); view.setUint32(4,bytes-8,true);
    writeStr(8,"WAVEfmt "); view.setUint32(16,16,true);
    view.setUint16(20,1,true); view.setUint16(22,1,true);
    view.setUint32(24,rate,true); view.setUint32(28,rate*2,true);
    view.setUint16(32,2,true); view.setUint16(34,16,true);
    writeStr(36,"data"); view.setUint32(40,frames*2,true);
    for(var i=0;i<frames;i++)
      view.setInt16(44+i*2,Math.round(24*Math.sin(2*Math.PI*440*i/rate)),true);
    var url=URL.createObjectURL(new Blob([buf],{type:"audio/wav"}));
    var audio=new Audio(url);
    audio.loop=true; audio.preload="auto"; audio.volume=0.01;
    audio.setAttribute("playsinline","");
    try{ audio.disableRemotePlayback=true; }catch(e){}
    /* If the system stops the keepalive while music is wanted,
       restart it (background-play reinforcement). */
    var restartKeepalive=function(){
      if(musicState.wantPlaying||musicState.playing) syncMusicKeepalive();
    };
    audio.addEventListener("ended",restartKeepalive);
    audio.addEventListener("error",restartKeepalive);
    audio.addEventListener("pause",restartKeepalive);
    musicKeepalive=audio;
  }catch(e){ musicKeepalive=null; }
  return musicKeepalive;
}
function syncMusicKeepalive(){
  var audio=ensureMusicKeepalive();
  if(!audio) return;
  try{
    if(musicState.wantPlaying||musicState.playing){
      if(audio.paused){
        var promise=audio.play();
        if(promise&&promise.catch) promise.catch(function(){});
      }
    }else if(!audio.paused) audio.pause();
  }catch(e){}
}
var musicLastResumeTry=0;
function tryResumeMusic(force){
  if(!musicState.wantPlaying) return;
  if(!musicPlayer||!musicPlayer.getPlayerState||!musicPlayer.playVideo) return;
  var now=Date.now();
  if(!force&&now-musicLastResumeTry<4000) return;
  var state=musicPlayer.getPlayerState();
  /* 1 playing, 3 buffering, 0 ended (playlist moves on by itself):
     only a system pause (2) / cued (5) / unstarted (-1) needs us. */
  if(state===1||state===3||state===0) return;
  musicLastResumeTry=now;
  try{ musicPlayer.playVideo(); }catch(e){}
  updateMediaSession();
}
/* Set by renderMusic: refresh playlist lyric badges + open lyrics
   when an admin change is detected, without touching playback. */
var refreshMusicAdminData=null;
var musicShuffleOn=false;
try{ musicShuffleOn=window.localStorage.getItem("cantonese-shuffle")==="1"; }catch(e){}
function fmtMusicTime(sec){
  if(!isFinite(sec)||sec<0) sec=0;
  var m=Math.floor(sec/60),ss=Math.floor(sec%60);
  return m+":"+(ss<10?"0":"")+ss;
}
function renderMusic(){
  var el=$("view-music"); if(!el) return;
  /* Never destroy the player here: it lives in the body-level host
     and keeps playing across navigation and re-renders. And never
     create it here either: opening Music shows the playlist only;
     the player appears from an explicit Play / track choice. */
  el.innerHTML='<div class="wrap"><section class="block" style="margin-top:26px">'
    +'<div class="music-bar" id="music-bar" role="region" aria-label="'+esc(t("musicTitle"))+'">'
    +'<button type="button" class="music-btn" id="music-prev" aria-label="'+esc(t("musicPrev"))+'">'+icon("prev")+"</button>"
    +'<button type="button" class="music-btn music-play" id="music-toggle" aria-label="'+esc(t("musicPlay"))+'">'+icon("play")+"</button>"
    +'<button type="button" class="music-btn" id="music-next" aria-label="'+esc(t("musicNext"))+'">'+icon("next")+"</button>"
    +'<div class="music-meta">'
    +'<div class="music-track" id="music-track">ASIA - CANTOPOP</div>'
    +'<div class="music-submeta" id="music-submeta" hidden><span id="music-artist"></span></div>'
    +'<div class="music-progress"><span id="music-cur">0:00</span>'
    +'<input type="range" id="music-seek" min="0" max="1000" value="0" aria-label="'+esc(t("musicTitle"))+'">'
    +'<span id="music-dur">0:00</span></div>'
    +"</div>"
    +'<div class="music-volume">'
    +'<button type="button" class="music-btn" id="music-mute" aria-pressed="false" aria-label="'+esc(t("musicMute"))+'" title="'+esc(t("musicMute"))+'">'+icon("volume")+"</button>"
    +'<input type="range" id="music-volume" min="0" max="100" value="80" aria-label="'+esc(t("musicVolume"))+'">'
    +"</div>"
    +'<button type="button" class="music-btn" id="music-shuffle" aria-pressed="false" aria-label="'+esc(t("musicShuffle"))+'" title="'+esc(t("musicShuffle"))+'">'+icon("shuffle")+"</button>"
    +'<button type="button" class="music-btn music-lyrics-btn" id="music-lyrics-toggle" aria-expanded="false" aria-label="'+esc(t("lyrics"))+'" title="'+esc(t("lyrics"))+'">'+icon("music")+"</button>"
    +'<a class="music-btn music-ext" href="'+MUSIC_PLAYLIST_URL+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(t("musicOpen"))+'" title="'+esc(t("musicOpen"))+'">'+icon("external")+"</a>"
    +"</div>"
    +'<p class="music-status" id="music-status" role="status" aria-live="polite" hidden></p>'
    /* Scrollable song list only (no dropdown): filter by artist or
       song title and sort by artist above it. */
    +'<p class="music-search-label" id="music-search-label">'
    +esc(t("musicFilterArtistLabel"))+"</p>"
    +'<div class="sticky-search music-searchbar">'
    +'<label class="music-filter">'
    +'<input type="search" id="music-artist-filter" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="search" enterkeyhint="search"'
    +' placeholder="'+esc(t("musicFilterArtistPh"))+'"'
    +' aria-label="'+esc(t("musicFilterArtistLabel"))+'"></label></div>'
    +'<div class="music-list-controls">'
    +'<div class="music-sort-wrap"><span>'+esc(t("musicSortLabel"))+"</span>"
    +'<div class="music-sort" role="group" aria-label="'+esc(t("musicSortLabel"))+'">'
    +'<button type="button" class="music-sort-btn on" data-music-sort="playlist" aria-pressed="true">'+esc(t("musicSortPlaylist"))+"</button>"
    +'<button type="button" class="music-sort-btn" data-music-sort="artist-asc" aria-pressed="false">'+esc(t("musicSortArtistAsc"))+"</button>"
    +'<button type="button" class="music-sort-btn" data-music-sort="artist-desc" aria-pressed="false">'+esc(t("musicSortArtistDesc"))+"</button>"
    +"</div></div></div>"
    +'<p class="music-list-count"><span id="music-list-count" aria-live="polite"></span>'
    +' <button type="button" class="toolbtn" id="music-refresh-playlist">'
    +esc(t("musicRefreshPlaylist"))+"</button></p>"
    +'<div class="music-list" id="music-list" role="listbox" aria-label="'
    +esc(t("musicTrackList"))+'" hidden></div>'
    /* Lyrics in a modal box, closable with the X (also backdrop
       click and Escape); playback keeps running behind it. */
    +'<div class="lyrics-modal" id="lyrics-panel" hidden>'
    +'<div class="lyrics-dialog" role="dialog" aria-modal="true"'
    +' aria-label="'+esc(t("lyrics"))+'">'
    +'<div class="lyrics-dialog-head"><b>'+esc(t("lyrics"))+"</b>"
    +'<button type="button" class="lyrics-close" id="lyrics-close"'
    +' aria-label="'+esc(t("closeBtn"))+'" title="'+esc(t("closeBtn"))+'">'
    +icon("x")+"</button></div>"
    +'<div class="lyrics-dialog-body">'
    /* Expected contents (Lam, 2026-12-31): with existing lyrics,
       the sent characters + jyutping + translation + teacher's
       note, then the prefilled edit form; without lyrics, the
       Bing search (artist + title) then the Add-the-lyrics
       button. No help paragraph. */
    +'<div id="lyrics-display" aria-live="polite"></div>'
    +'<div id="lyrics-admin"></div>'
    +"</div></div></div>"
    +"</section></div>";
  var toggle=$("music-toggle"),seek=$("music-seek");
  var musicSeeking=false;
  /* Player status line (loading / blocked / failed + retry), kept in
     sync across re-renders and language changes. */
  paintMusicStatus=function(){
    var box=$("music-status"); if(!box) return;
    if(!musicStatusKind){ box.hidden=true; box.innerHTML=""; return; }
    var msg=t(musicStatusKind==="loading"?"musicLoading"
      :musicStatusKind==="failed"?"musicLoadFailed"
      :musicStatusKind==="blocked"?"musicAutoplayBlocked"
      :musicStatusKind==="skipped"?"musicSkipped":"musicUnavailable");
    box.hidden=false;
    box.innerHTML=esc(msg)+((musicStatusKind==="failed"||musicStatusKind==="blocked")
      ?(musicStatusKind==="blocked"
        ?' <button type="button" class="toolbtn" id="music-status-play">'
          +icon("play")+esc(t("musicPlay"))+"</button>":"")
        +' <button type="button" class="toolbtn alt" id="music-show-player">'
        +esc(t("musicShowPlayer"))+"</button>"
        +(musicStatusKind==="failed"
          ?' <button type="button" class="toolbtn alt" id="music-retry-player">'
            +esc(t("retryBtn"))+"</button>":""):"");
    var statusPlay=$("music-status-play");
    if(statusPlay) statusPlay.addEventListener("click",function(){
      if(retryMusicPlay) retryMusicPlay();
    });
    var rb=$("music-retry-player");
    if(rb) rb.addEventListener("click",function(){
      musicExplicitStart=true;
      if(retryMusicLoad) retryMusicLoad();
    });
    var sb=$("music-show-player");
    if(sb) sb.addEventListener("click",showMusicFallback);
  };
  paintMusicStatus();
  if(isIOSMusicDevice()){
    var musicBar=$("music-bar");
    if(musicBar) musicBar.classList.add("music-no-volume");
  }
  var fallbackClose=$("music-fallback-close");
  if(fallbackClose){
    fallbackClose.setAttribute("aria-label",t("closeBtn"));
    fallbackClose.title=t("closeBtn");
  }
  function paintToggleLoading(){
    var live=$("music-toggle"); if(!live) return;
    var loading=musicPendingPlay&&!musicPlayerReady;
    live.classList.toggle("loading",loading);
    live.setAttribute("aria-busy",String(loading));
  }
  paintToggleLoading();
  var currentTitle=musicState.title,currentArtist=musicState.artist,
    currentVideoId=musicState.videoId,lastMusicCounted="";
  /* Lyrics controller state, initialised before the playlist is
     applied below: setMeta() already calls loadSongLyrics() /
     prefetchSongLyrics() for the first track, and those read
     this state. Declaring it in the controller block further
     down left it undefined at that point (rebuilt 2026-12-31). */
  var lyricsCache={},lyricsData=null,lyricsForVideo="",
    lyricsLoadSeq=0,lyricsLoading=false,lyricsError=false;
  var lyricsEditorHandle=null,lyricsAdminKey="",lyricsAddOpenFor="";
  function setMeta(title,artist,videoId){
    var changed=!!videoId&&videoId!==currentVideoId;
    currentTitle=title||""; currentArtist=artist||"";
    if(videoId) currentVideoId=videoId;
    musicState.title=currentTitle; musicState.artist=currentArtist;
    if(videoId) musicState.videoId=videoId;
    updateMediaSession();
    var a=$("music-track"),b=$("music-artist"),sub=$("music-submeta");
    if(a) a.textContent=title||"ASIA - CANTOPOP";
    /* The artist line only appears when known (no album, no year). */
    if(b) b.textContent=artist||"";
    if(sub) sub.hidden=!artist;
    /* Panel open and the track changed: show the new track's lyrics.
       Panel closed: prefetch them in the background (when the track
       is known to have lyrics) so opening the panel is instant —
       so opening the panel is instant. */
    var panel=$("lyrics-panel");
    if(changed&&panel&&!panel.hidden) loadSongLyrics();
    else if(changed) prefetchSongLyrics();
    var list=$("music-list");
    if(list&&videoId) list.querySelectorAll("[data-track-id]").forEach(function(row){
      var on=row.dataset.trackId===videoId;
      row.classList.toggle("on",on);
      row.setAttribute("aria-selected",String(on));
    });
  }
  /* Song picker: choosing a track in the scrollable list plays it
     right away (by its position in the player's playlist when known,
     so prev/next keep following the playlist; otherwise by video id).
     If the player is not ready yet, the choice is applied as soon as
     it is. */
  var pendingTrackId="";
  function playTrack(videoId){
    primeMusicPlayback();
    musicExplicitStart=true;
    musicState.wantPlaying=true;
    var known=musicTracks[videoId];
    if(known) setMeta(known.title,known.artist,known.videoId);
    if(!musicPlayerReady||!musicPlayer||!musicPlayer.playVideoAt){
      /* Player still loading (or blocked): remember the choice, show
         it is on its way, and retry loading if it had failed. */
      pendingTrackId=videoId; musicPendingPlay=true; paintToggleLoading();
      if(retryMusicLoad) retryMusicLoad();
      if(musicLoadFailed) showMusicFallback();
      else if(!musicPlayerReady){
        setMusicStatus("loading");
        setTimeout(function(){
          if(musicPendingPlay&&!musicPlayerReady&&!musicState.playing)
            showMusicFallback();
        },1600);
      }
      return;
    }
    var ids=(musicPlayer.getPlaylist&&musicPlayer.getPlaylist())||[];
    var idx=ids.indexOf(videoId);
    if(idx>=0) musicPlayer.playVideoAt(idx);
    else{
      /* The player's own playlist is not loaded yet (some browsers
         delay it): load the playlist at this song's position so
         prev/next keep following the playlist, instead of loading a
         lone video. */
      var pos=-1;
      for(var i=0;i<playlistTracks.length;i++)
        if(playlistTracks[i].videoId===videoId){ pos=i; break; }
      if(pos>=0&&musicPlayer.loadPlaylist)
        musicPlayer.loadPlaylist({listType:"playlist",list:MUSIC_PLAYLIST_ID,index:pos});
      else if(musicPlayer.loadVideoById) musicPlayer.loadVideoById(videoId);
      else pendingTrackId=videoId;
    }
  }
  /* Scrollable list state: every playlist track (in playlist order),
     the filter text and the sort mode. Filtering matches the artist
     name or the song title (accent- and case-insensitive; every word
     typed must match one of the two, so "artist song" narrows down);
     sorting is by
     artist A–Z / Z–A (tracks without a known artist last, then title,
     then playlist position) or back to playlist order. Row numbers
     always show the original playlist position. */
  var playlistTracks=[],musicArtistFilter="",musicSort="playlist";
  /* The full list stays scrollable with every song, but only a
     chunk of rows is in the DOM at a time (more append as you
     scroll): rendering 2,000+ rows plus a listener per row made
     opening Music and typing in the filter jank or freeze on
     modest phones and older laptops. One delegated click listener
     serves every row, present and future. */
  var MUSIC_CHUNK=120,musicRows=[],musicRendered=0;
  function normalizeArtist(s){
    s=String(s||"");
    if(s.normalize) s=s.normalize("NFD").replace(/[\u0300-\u036f]/g,"");
    return s.toLowerCase().trim();
  }
  function musicRowHTML(row){
    var tr=row.tr;
    return '<button type="button" class="music-list-row'
      +(tr.videoId===currentVideoId?" on":"")+'" role="option"'
      +' aria-selected="'+(tr.videoId===currentVideoId)+'"'
      +' data-track-id="'+esc(tr.videoId)+'"'
      +' aria-label="'+esc(tr.title+(tr.artist?" — "+tr.artist:"")
        +(tr.hasLyrics?" — "+t("lyricsAvailable"):""))+'">'
      +'<span class="music-list-num">'+(row.i+1)+"</span>"
      +'<span class="music-list-main"><b>'+esc(tr.title)+"</b>"
      +(tr.artist?"<small>"+esc(tr.artist)+"</small>":"")
      +"</span>"
      +'<span class="music-list-lyrics" data-lyrics-badge'
      +(tr.hasLyrics?"":" hidden")+'>'+icon("music")
      +esc(t("lyricsAvailable"))+"</span></button>";
  }
  function appendMoreTracks(){
    var list=$("music-list");
    if(!list||musicRendered>=musicRows.length) return;
    var next=musicRows.slice(musicRendered,musicRendered+MUSIC_CHUNK);
    musicRendered+=next.length;
    list.insertAdjacentHTML("beforeend",next.map(musicRowHTML).join(""));
  }
  function renderTrackList(resetScroll){
    var list=$("music-list"),count=$("music-list-count");
    if(!list) return;
    if(!playlistTracks.length){
      list.hidden=true; list.innerHTML=""; musicRows=[]; musicRendered=0;
      if(count) count.textContent="";
      return;
    }
    var words=normalizeArtist(toHongKongTraditional(musicArtistFilter))
      .split(/\s+/).filter(Boolean);
    var rows=playlistTracks.map(function(tr,i){ return {tr:tr,i:i}; })
      .filter(function(row){
        if(!words.length) return true;
        var hay=normalizeArtist(row.tr.artist)+" "+normalizeArtist(row.tr.title)
          +" "+normalizeArtist(row.tr.artistOrig||"")
          +" "+normalizeArtist(row.tr.titleOrig||"");
        return words.every(function(w){ return hay.indexOf(w)>=0; });
      });
    if(musicSort==="artist-asc"||musicSort==="artist-desc"){
      var loc=lang==="zh"?"zh-HK":lang==="fr"?"fr":"en";
      rows.sort(function(a,b){
        var aa=(a.tr.artist||"").trim(),ba=(b.tr.artist||"").trim();
        if(!aa&&ba) return 1;
        if(aa&&!ba) return -1;
        /* Ignore leading punctuation/brackets in artist names
           ("【MV】 …", "#…") so A–Z really starts with A. */
        var ka=aa.replace(/^[^\p{L}\p{N}]+/u,"")||aa;
        var kb=ba.replace(/^[^\p{L}\p{N}]+/u,"")||ba;
        var c=cmpStr(ka,kb,loc)||cmpStr(aa,ba,loc);
        if(c) return musicSort==="artist-desc"?-c:c;
        c=cmpStr(a.tr.title||"",b.tr.title||"",loc);
        return c||a.i-b.i;
      });
    }
    if(count) count.textContent=t("musicTrackCount",
      {n:fmt(rows.length),total:fmt(playlistTracks.length)});
    list.hidden=false;
    musicRows=rows;
    if(!rows.length){
      musicRendered=0;
      list.innerHTML='<p class="music-list-empty">'
        +esc(t("musicNoArtistMatch",{q:musicArtistFilter.trim()}))+"</p>";
      return;
    }
    /* A refresh that is not a new search (lyrics badges, admin
       changes) keeps as many rows rendered and the scroll position,
       so the list never jumps under the reader. */
    var prevScroll=resetScroll?0:list.scrollTop;
    musicRendered=resetScroll
      ?Math.min(MUSIC_CHUNK,rows.length)
      :Math.min(Math.max(musicRendered,MUSIC_CHUNK),rows.length);
    list.innerHTML=rows.slice(0,musicRendered).map(musicRowHTML).join("");
    list.scrollTop=prevScroll;
  }
  var musicListEl=$("music-list");
  if(musicListEl){
    musicListEl.addEventListener("click",function(ev){
      var target=ev.target;
      var rowEl=target&&target.closest?target.closest("[data-track-id]"):null;
      if(rowEl) playTrack(rowEl.dataset.trackId);
    });
    musicListEl.addEventListener("scroll",function(){
      if(musicListEl.scrollTop+musicListEl.clientHeight
        >musicListEl.scrollHeight-700) appendMoreTracks();
    },{passive:true});
  }
  var artistFilter=$("music-artist-filter");
  if(artistFilter){
    /* Debounced, and never mid-IME-composition (Chinese / Japanese /
       Korean input on mobile and desktop), so typing stays smooth
       and characters are not swallowed. */
    var filterTimer=null,filterComposing=false;
    var applyFilter=function(){
      musicArtistFilter=artistFilter.value;
      renderTrackList(true);
    };
    artistFilter.addEventListener("compositionstart",function(){
      filterComposing=true;
    });
    artistFilter.addEventListener("compositionend",function(){
      filterComposing=false; applyFilter();
    });
    artistFilter.addEventListener("input",function(){
      if(filterComposing) return;
      if(filterTimer) clearTimeout(filterTimer);
      filterTimer=setTimeout(applyFilter,140);
    });
  }
  document.querySelectorAll("[data-music-sort]").forEach(function(btn){
    btn.addEventListener("click",function(){
      musicSort=btn.dataset.musicSort;
      document.querySelectorAll("[data-music-sort]").forEach(function(x){
        var on=x.dataset.musicSort===musicSort;
        x.classList.toggle("on",on);
        x.setAttribute("aria-pressed",String(on));
      });
      renderTrackList(true);
    });
  });
  function refreshMeta(){
    if(!musicPlayer||!musicPlayer.getVideoData) return;
    var data=musicPlayer.getVideoData()||{};
    var known=musicTracks[data.video_id];
    if(known) setMeta(known.title,known.artist,known.videoId);
    else if(data.title) setMeta(toHongKongTraditional(data.title),
      toHongKongTraditional((data.author||"").replace(/\s*-\s*Topic$/i,"")),
      data.video_id||"");
  }
  function applyPlaylistTracks(tracks){
    playlistTracks=tracks||[];
    musicTracks={};
    playlistTracks.forEach(function(tr){
      /* Simplified-Chinese titles/artists are shown in their Hong
         Kong traditional form (Lam, 2027-01-01); originals stay
         searchable in the filter. */
      if(tr.titleOrig===undefined) tr.titleOrig=tr.title||"";
      if(tr.artistOrig===undefined) tr.artistOrig=tr.artist||"";
      tr.title=toHongKongTraditional(tr.titleOrig);
      tr.artist=toHongKongTraditional(tr.artistOrig);
      /* Snapshot songs show their lyrics badge immediately; the
         server badge refresh below remains authoritative. */
      if(BUNDLED_LYRICS[tr.videoId]) tr.hasLyrics=true;
      musicTracks[tr.videoId]=tr;
    });
    /* Keep the current filter / sort across refreshes (e.g.
       after an admin lyrics change updates the badges). */
    renderTrackList(false);
    var first=playlistTracks[0];
    if(first&&!currentVideoId) setMeta(first.title,first.artist,first.videoId);
    refreshMeta();
  }
  /* Badges only: ids of songs with lyrics (tiny payload), so admin
     lyrics changes show for everyone without reloading titles.
     Retried before giving up (Lam, 2027-01-02): right after a
     deploy the first request can be slow or fail, and falling
     back to the bundled snapshot alone made restored lyrics look
     erased. Only after every attempt fails do the snapshot badges
     stand in. */
  function refreshPlaylistTracks(attempt){
    attempt=attempt||0;
    return services.getLyricsVideoIds().then(function(res){
      var ids={},deleted={};
      (res.videoIds||[]).forEach(function(id){ ids[id]=true; });
      (res.deletedVideoIds||[]).forEach(function(id){ deleted[id]=true; });
      playlistTracks.forEach(function(tr){
        tr.hasLyrics=!!ids[tr.videoId]
          ||(!!BUNDLED_LYRICS[tr.videoId]&&!deleted[tr.videoId]);
      });
      renderTrackList(false);
    }).catch(function(){
      if(attempt<2){
        return new Promise(function(resolve){
          setTimeout(resolve,attempt?4000:1500);
        }).then(function(){ return refreshPlaylistTracks(attempt+1); });
      }
      /* Badge service unreachable (shared link): keep at least the
         hard-coded snapshot badges instead of none. */
      playlistTracks.forEach(function(tr){
        if(BUNDLED_LYRICS[tr.videoId]) tr.hasLyrics=true;
      });
      renderTrackList(false);
    });
  }
  /* Instant preload from the hard-coded snapshot / device copy. */
  applyPlaylistTracks(preloadedPlaylistTracks());
  if(musicState.title) setMeta(musicState.title,musicState.artist,musicState.videoId);
  if(toggle&&musicState.playing){
    toggle.innerHTML=icon("pause");
    toggle.setAttribute("aria-label",t("musicPause"));
  }
  refreshMeta();
  /* Returning to the app (unlock, tab visible again): resume if the
     browser paused us and the user never asked to pause. */
  if(!musicResumeHooked){
    musicResumeHooked=true;
    var resumeMusic=function(){ tryResumeMusic(true); };
    /* Brave-style: the instant the page leaves the foreground,
       retry playback on a short escalating schedule — the system
       pause lands a beat after hiding, and background timers are
       throttled, so one immediate retry is not enough. */
    var resumeTimers=[];
    var scheduleResume=function(){
      if(!musicState.wantPlaying) return;
      syncMusicKeepalive();
      updateMediaSession();
      resumeTimers.forEach(function(id){ clearTimeout(id); });
      resumeTimers=[400,1200,2500,5000,10000].map(function(ms){
        return setTimeout(function(){
          syncMusicKeepalive();
          tryResumeMusic(true);
        },ms);
      });
    };
    document.addEventListener("visibilitychange",function(){
      if(document.hidden) scheduleResume();
      else resumeMusic();
    });
    window.addEventListener("blur",scheduleResume);
    document.addEventListener("freeze",scheduleResume);
    window.addEventListener("pageshow",resumeMusic);
    /* Safari may freeze/kill the tab on lock without another tick:
       persist the intent synchronously on the way out. */
    window.addEventListener("pagehide",function(){
      updateMediaSession();
    });
    window.addEventListener("focus",resumeMusic);
    window.addEventListener("online",resumeMusic);
    /* Page Lifecycle: fired when a frozen background page thaws. */
    document.addEventListener("resume",resumeMusic);
    /* No tap-resume after reopening (Lam, 2027-01-01): music only
       restarts from an explicit Play / track choice. */
  }
  refreshPlaylistTracks();
  var refreshPlaylistBtn=$("music-refresh-playlist");
  if(refreshPlaylistBtn) refreshPlaylistBtn.addEventListener("click",function(){
    refreshPlaylistBtn.disabled=true;
    refreshPlaylistBtn.textContent=t("musicRefreshingPlaylist");
    services.getPlaylistTracks(true).then(function(res){
      var tracks=res.tracks||[];
      if(tracks.length){
        saveDevicePlaylistTracks(tracks);
        applyPlaylistTracks(tracks);
        refreshPlaylistTracks();
        toast(t("musicPlaylistRefreshed",{n:fmt(tracks.length)}));
      }else toast(t("musicPlaylistRefreshFailed"));
    }).catch(function(){
      toast(t("musicPlaylistRefreshFailed"));
    }).then(function(){
      if(refreshPlaylistBtn.isConnected){
        refreshPlaylistBtn.disabled=false;
        refreshPlaylistBtn.textContent=t("musicRefreshPlaylist");
      }
    });
  });
  function onState(ev){
    var playing=ev.data===1;
    if(playing&&shouldPauseSpontaneousPlay({
      explicitStart:musicExplicitStart,
      wantPlaying:musicState.wantPlaying,
      pendingPlay:musicPendingPlay})){
      /* Playback nobody asked for (autoplay inside the embed):
         pause it at once, never mark it as wanted. */
      musicState.playing=false; musicState.wantPlaying=false;
      if(musicPlayer&&musicPlayer.pauseVideo)
        try{ musicPlayer.pauseVideo(); }catch(e){}
      updateMediaSession();
      return;
    }
    musicState.playing=playing;
    if(!playing&&shouldResumeInBackground({
      explicitStart:musicExplicitStart,
      wantPlaying:musicState.wantPlaying,
      playerState:ev.data})){
      /* System pause (app switch / lock screen) while the user
         still wants music: escalating resume retries, Media
         Session and keepalive reasserted. A user pause clears
         wantPlaying first, so it never triggers this. */
      [400,1200,2500,5000].forEach(function(ms){
        setTimeout(function(){
          syncMusicKeepalive(); updateMediaSession();
          tryResumeMusic(true);
        },ms);
      });
    }
    if(playing){
      musicState.wantPlaying=true;
      musicPendingPlay=false; musicErrorSkips=0; musicBlockedRetries=0;
      hideMusicFallback();
      paintToggleLoading();
      if(musicStatusKind==="skipped"||musicStatusKind==="blocked"
        ||musicStatusKind==="loading") setMusicStatus("");
    }
    updateMediaSession();
    if(playing){
      refreshMeta();
      var key=currentTitle+"|"+currentArtist;
      if(currentTitle&&currentTitle!=="ASIA - CANTOPOP"&&key!==lastMusicCounted){
        lastMusicCounted=key;
        recordGame("music",1,1);
      }
    }
    var liveToggle=$("music-toggle");
    if(liveToggle){
      liveToggle.innerHTML=icon(playing?"pause":"play");
      liveToggle.setAttribute("aria-label",t(playing?"musicPause":"musicPlay"));
    }
    refreshMeta();
  }
  /* A song that cannot play here (removed, embedding disabled by
     its owner, region-locked — common in a 2,000-song playlist)
     used to stop playback silently. Skip to the next song, but
     stop after several in a row so a broken player cannot spin
     through the whole playlist. */
  function onPlayerError(ev){
    var code=ev&&ev.data;
    reportClientErrorLog("playlist","warn",
      "YouTube player error "+String(code),"YT_PLAYER_"+String(code),"");
    if(code!==100&&code!==101&&code!==150&&code!==2&&code!==5) return;
    if(!musicState.wantPlaying&&!musicState.playing&&!musicPendingPlay) return;
    musicErrorSkips++;
    if(musicErrorSkips>10){
      musicState.wantPlaying=false; musicPendingPlay=false;
      paintToggleLoading(); setMusicStatus("unavailable");
      return;
    }
    setMusicStatus("skipped");
    setTimeout(function(){
      if(musicPlayer&&musicPlayer.nextVideo
        &&(musicState.wantPlaying||musicPendingPlay))
        try{ musicPlayer.nextVideo(); }catch(e){}
    },700);
  }
  /* Autoplay refused (the tap that asked for music happened before
     the player finished loading, so some browsers no longer count
     it as a user gesture): stop retrying and ask for one tap. */
  function onAutoplayBlocked(){
    /* No user intent (spurious event while cueing): never show the
       "browser blocked automatic playback" error for music nobody
       asked to start. */
    var wanted=musicPendingPlay||musicState.wantPlaying
      ||Date.now()-musicLastGestureAt<20000;
    if(!wanted){
      musicPendingPlay=false;
      paintToggleLoading();
      if(musicStatusKind==="blocked") setMusicStatus("");
      return;
    }
    /* The tap that asked for music happened before the player was
       ready, so the browser no longer counts it as a gesture.
       Retry once shortly (the API often accepts the second call),
       and reveal YouTube's own player so one obvious tap on its
       Play button always works — instead of a dead-end error. */
    musicState.wantPlaying=true;
    paintToggleLoading();
    setMusicStatus("blocked");
    showMusicFallback();
    var liveToggle=$("music-toggle");
    if(liveToggle){
      liveToggle.innerHTML=icon("play");
      liveToggle.setAttribute("aria-label",t("musicPlay"));
    }
    if(musicBlockedRetries<2){
      musicBlockedRetries++;
      setTimeout(function(){
        if(musicState.wantPlaying&&!musicState.playing
          &&musicPlayer&&musicPlayer.playVideo){
          try{ musicPlayer.playVideo(); }catch(e){}
        }
      },700*musicBlockedRetries);
    }
  }
  retryMusicPlay=function(){
    primeMusicPlayback();
    musicExplicitStart=true;
    musicBlockedRetries=0;
    musicState.wantPlaying=true;
    if(musicStatusKind==="blocked") setMusicStatus("");
    updateMediaSession();
    if(!musicPlayerReady){
      musicPendingPlay=true;
      paintToggleLoading();
      if(retryMusicLoad) retryMusicLoad();
      if(musicLoadFailed) showMusicFallback();
      else setMusicStatus("loading");
      return;
    }
    if(musicPlayer&&musicPlayer.playVideo) musicPlayer.playVideo();
  };
  function createPlayer(){
    if(musicPlayer) return;
    ensureMusicHost();
    musicPlayerAttempts++;
    /* Watchdog: API loaded but the player never signals ready
       (embed blocked/dropped inside the iframe). Recreate the
       iframe and retry before ever showing the failure message;
       the plain built-in player stays visible meanwhile. */
    if(musicPlayerWatchdog) clearTimeout(musicPlayerWatchdog);
    musicPlayerWatchdog=setTimeout(function(){
      if(musicPlayerReady) return;
      try{
        if(musicPlayer&&musicPlayer.destroy) musicPlayer.destroy();
      }catch(e){}
      musicPlayer=null;
      if(musicTimer){ clearInterval(musicTimer); musicTimer=null; }
      var host=document.getElementById("music-yt-host");
      var wasFallback=host&&host.classList.contains("music-fallback");
      if(host) host.remove();
      if(shouldRetryYouTubeLoad(musicPlayerAttempts,YOUTUBE_PLAYER_MAX_ATTEMPTS)){
        setMusicStatus("loading");
        ensureMusicHost();
        if(wasFallback) showMusicFallback();
        setTimeout(createPlayer,youtubeLoadRetryDelayMs(musicPlayerAttempts));
      }else{
        musicPlayerAttempts=0;
        musicLoadFailed=true;
        reportClientErrorLog("playlist","error",
          "Playlist player could not load (watchdog)",
          "YT_PLAYER_LOAD_FAILED","");
        if(musicExplicitStart) ensureMusicHost();
        setMusicStatus("failed");
        paintToggleLoading();
      }
    },15000);
    /* Attach to the hand-built iframe (permissions, nocookie host,
       origin and playsinline already set before it loaded). */
    musicPlayer=new window.YT.Player("music-yt",{
      events:{onReady:function(){
        musicPlayerReady=true; musicLoadFailed=false;
        musicPlayerAttempts=0;
        if(musicPlayerWatchdog){
          clearTimeout(musicPlayerWatchdog); musicPlayerWatchdog=null;
        }
        hideMusicFallback();
        if(musicStatusKind==="loading"||musicStatusKind==="failed")
          setMusicStatus("");
        paintToggleLoading();
        /* First track is random on every page load, and never the
           same as the previous load's first track (remembered on
           this device). Cued, not auto-played. */
        try{
          var ids=(musicPlayer.getPlaylist&&musicPlayer.getPlaylist())||[];
          if(ids.length>1&&musicPlayer.cuePlaylist){
            var last=-1;
            try{ last=Number(window.localStorage.getItem("cantonese-first-track")); }catch(e){}
            var idx=Math.floor(Math.random()*ids.length);
            if(idx===last) idx=(idx+1+Math.floor(Math.random()*(ids.length-1)))%ids.length;
            try{ window.localStorage.setItem("cantonese-first-track",String(idx)); }catch(e){}
            /* A song chosen while loading wins (played below);
               a queued Play loads that random song directly instead
               of cueing it, so the tap is honoured in one step. */
            if(pendingTrackId){ /* played just below */ }
            else if(musicPendingPlay&&musicPlayer.loadPlaylist)
              musicPlayer.loadPlaylist({listType:"playlist",list:MUSIC_PLAYLIST_ID,index:idx});
            else
              musicPlayer.cuePlaylist({listType:"playlist",list:MUSIC_PLAYLIST_ID,index:idx});
            var known=musicTracks[ids[idx]];
            if(known&&!pendingTrackId) setMeta(known.title,known.artist,known.videoId);
            setTimeout(refreshMeta,800);
          }
        }catch(e){}
        if(musicShuffleOn&&musicPlayer.setShuffle) musicPlayer.setShuffle(true);
        /* Lock-screen / notification controls (Media Session):
           registered in the play tap already; this is the safety
           net when playback starts without one. */
        registerMediaSessionHandlers();
        updateMediaSession();
        if(pendingTrackId){ var pending=pendingTrackId; pendingTrackId=""; playTrack(pending); }
        else if(musicPendingSkip!==0){
          var skips=musicPendingSkip; musicPendingSkip=0;
          try{
            if(skips>0&&musicPlayer.nextVideo) musicPlayer.nextVideo();
            else if(skips<0&&musicPlayer.previousVideo) musicPlayer.previousVideo();
          }catch(e){}
          if(musicPendingPlay) try{ musicPlayer.playVideo(); }catch(e){}
        }
        else if(musicPendingPlay&&musicPlayer.getPlayerState
          &&musicPlayer.getPlayerState()!==1){
          /* Play was pressed while loading and no song was queued:
             start whatever is cued (the random first song). */
          try{ musicPlayer.playVideo(); }catch(e){}
        }
        applyVolume();
        refreshMeta();
      },onStateChange:onState,onError:onPlayerError,
        onAutoplayBlocked:onAutoplayBlocked}
    });
    musicTimer=setInterval(function(){
      if(!musicPlayer||!musicPlayer.getCurrentTime) return;
      try{ musicTick(); }catch(e){}
    },500);
  }
  function musicTick(){
      /* Locked / hidden and the system paused us without the user
         asking: keep retrying (timers are throttled in background,
         hence the 4 s spacing inside tryResumeMusic). */
      tryResumeMusic(false);
      syncMusicKeepalive();
      var cur=musicPlayer.getCurrentTime()||0,dur=musicPlayer.getDuration()||0;
      syncMediaPosition();
      if(document.hidden) return;
      var c=$("music-cur"),d=$("music-dur");
      if(c) c.textContent=fmtMusicTime(cur);
      if(d) d.textContent=fmtMusicTime(dur);
      var liveSeek=$("music-seek");
      if(liveSeek&&dur>0&&!musicSeeking&&document.activeElement!==liveSeek)
        liveSeek.value=String(Math.round(cur/dur*1000));
  }
  retryMusicLoad=function(){
    if(musicPlayerReady) return;
    setMusicStatus("loading");
    /* loadYouTubeApi already retried with backoff: reaching
       this callback means every attempt failed, so the failure
       message is the true last resort. */
    loadYouTubeApi(createPlayer,function(){
      musicLoadFailed=true;
      reportClientErrorLog("playlist","error",
        "Playlist player API could not load","YT_API_LOAD_FAILED","");
      if(musicExplicitStart) ensureMusicHost();
      /* Plain embed player with YouTube's own controls stays one
         tap away (Show player / pressing Play), so the playlist
         still plays in browsers that block the API — without a
         panel suddenly covering the controls on slow networks. */
      setMusicStatus("failed");
      paintToggleLoading();
    });
  };
  /* Opening Music never creates the player (Lam, 2027-01-01):
     retryMusicLoad runs only from Play / track / skip / retry. */
  if(musicPlayerReady){ if(musicStatusKind==="loading") setMusicStatus(""); }
  else if(musicLoadFailed) setMusicStatus("failed");
  if(toggle) toggle.addEventListener("click",function(){
    primeMusicPlayback();
    musicExplicitStart=true;
    if(!musicPlayerReady){
      /* Pressed before the player finished loading: queue the
         intent (tap again to cancel) instead of doing nothing,
         which is what slow mobile connections used to hit. */
      musicPendingPlay=!musicPendingPlay;
      musicState.wantPlaying=musicPendingPlay;
      /* Pin the media notification from this tap, even while the
         player is still loading. */
      updateMediaSession();
      paintToggleLoading();
      if(musicPendingPlay){
        if(retryMusicLoad) retryMusicLoad();
        if(musicLoadFailed) showMusicFallback();
        else{
          setMusicStatus("loading");
          if(isAppleWebKitDevice()) showMusicFallback();
          /* Still loading after a moment: reveal YouTube's own
             player so the tap is never lost to autoplay rules. */
          setTimeout(function(){
            if(musicPendingPlay&&!musicPlayerReady&&!musicState.playing)
              showMusicFallback();
          },1600);
        }
      }else{
        if(musicStatusKind==="loading"&&!musicLoadFailed)
          setMusicStatus("");
        if(!musicLoadFailed) hideMusicFallback();
      }
      return;
    }
    if(!musicPlayer||!musicPlayer.getPlayerState) return;
    if(musicPlayer.getPlayerState()===1){
      musicState.wantPlaying=false; musicPendingPlay=false;
      musicState.playing=false; syncMusicKeepalive();
      musicPlayer.pauseVideo(); updateMediaSession();
    }else{
      musicState.wantPlaying=true;
      if(musicStatusKind==="blocked") setMusicStatus("");
      updateMediaSession();
      musicPlayer.playVideo();
    }
  });
  var prev=$("music-prev"),next=$("music-next");
  function skipTrack(dir){
    primeMusicPlayback();
    musicExplicitStart=true;
    if(!musicPlayerReady){
      musicPendingSkip=dir; musicPendingPlay=true;
      musicState.wantPlaying=true; paintToggleLoading();
      if(retryMusicLoad) retryMusicLoad();
      if(musicLoadFailed) showMusicFallback();
      else setMusicStatus("loading");
      return;
    }
    if(!musicPlayer) return;
    if(musicState.playing) musicState.wantPlaying=true;
    try{
      if(dir>0&&musicPlayer.nextVideo) musicPlayer.nextVideo();
      else if(dir<0&&musicPlayer.previousVideo) musicPlayer.previousVideo();
    }catch(e){}
  }
  if(prev) prev.addEventListener("click",function(){ skipTrack(-1); });
  if(next) next.addEventListener("click",function(){ skipTrack(1); });
  if(seek){
    /* While dragging (touch included, where the slider may not take
       focus), the progress timer must not fight the thumb; the time
       label follows the drag and the seek commits on release. */
    seek.addEventListener("pointerdown",function(){ musicSeeking=true; });
    seek.addEventListener("pointerup",function(){ musicSeeking=false; });
    seek.addEventListener("pointercancel",function(){ musicSeeking=false; });
    seek.addEventListener("input",function(){
      musicSeeking=true;
      if(!musicPlayer||!musicPlayer.getDuration) return;
      var dur=musicPlayer.getDuration()||0;
      var c=$("music-cur");
      if(c&&dur>0) c.textContent=fmtMusicTime(dur*Number(seek.value)/1000);
    });
    seek.addEventListener("change",function(){
      musicSeeking=false;
      if(!musicPlayer||!musicPlayer.getDuration) return;
      var dur=musicPlayer.getDuration()||0;
      if(dur>0) musicPlayer.seekTo(dur*Number(seek.value)/1000,true);
    });
  }
  /* Volume + mute, remembered on this device. Pictograms are the
     app's own SVG icons (currentColor), so they follow the active
     theme — pastel, dark or sober masculine — like every other icon. */
  var volumeSlider=$("music-volume"),muteBtn=$("music-mute");
  var musicVolume=80,musicMuted=false;
  try{
    var savedVol=Number(window.localStorage.getItem("cantonese-volume"));
    if(isFinite(savedVol)&&savedVol>=0&&savedVol<=100&&window.localStorage.getItem("cantonese-volume")!==null)
      musicVolume=savedVol;
    musicMuted=window.localStorage.getItem("cantonese-muted")==="1";
  }catch(e){}
  function paintVolume(){
    if(volumeSlider) volumeSlider.value=String(musicMuted?0:musicVolume);
    if(muteBtn){
      muteBtn.innerHTML=icon(musicMuted||musicVolume===0?"mute":"volume");
      muteBtn.setAttribute("aria-pressed",String(musicMuted));
      muteBtn.setAttribute("aria-label",t(musicMuted?"musicUnmute":"musicMute"));
      muteBtn.title=t(musicMuted?"musicUnmute":"musicMute");
      muteBtn.classList.toggle("on",musicMuted);
    }
  }
  function applyVolume(){
    if(musicPlayer&&musicPlayer.setVolume) musicPlayer.setVolume(musicVolume);
    if(musicPlayer&&musicMuted&&musicPlayer.mute) musicPlayer.mute();
    if(musicPlayer&&!musicMuted&&musicPlayer.unMute) musicPlayer.unMute();
    paintVolume();
  }
  function saveVolume(){
    try{
      window.localStorage.setItem("cantonese-volume",String(musicVolume));
      window.localStorage.setItem("cantonese-muted",musicMuted?"1":"0");
    }catch(e){}
  }
  paintVolume();
  if(volumeSlider) volumeSlider.addEventListener("input",function(){
    musicVolume=Number(volumeSlider.value);
    if(musicVolume>0) musicMuted=false;
    saveVolume(); applyVolume();
  });
  if(muteBtn) muteBtn.addEventListener("click",function(){
    musicMuted=!musicMuted;
    if(!musicMuted&&musicVolume===0) musicVolume=80;
    saveVolume(); applyVolume();
  });
  var shuffleBtn=$("music-shuffle");
  if(shuffleBtn){
    shuffleBtn.setAttribute("aria-pressed",String(musicShuffleOn));
    shuffleBtn.classList.toggle("on",musicShuffleOn);
    shuffleBtn.addEventListener("click",function(){
      musicShuffleOn=!musicShuffleOn;
      shuffleBtn.setAttribute("aria-pressed",String(musicShuffleOn));
      shuffleBtn.classList.toggle("on",musicShuffleOn);
      try{ window.localStorage.setItem("cantonese-shuffle",musicShuffleOn?"1":"0"); }catch(e){}
      if(musicPlayer&&musicPlayer.setShuffle) musicPlayer.setShuffle(musicShuffleOn);
    });
  }
  /* ===== Lyrics module, rebuilt from scratch (2026-12-31) =====
     Public: displayed lyrics (characters, jyutping, translation,
     teacher's note). Admin (verified owner only): prefilled edit
     form under the display, or Bing search + Add-the-lyrics
     button when the song has none yet. The display and the admin
     section repaint independently, and a mounted editor is never
     remounted under the admin's fingers. */
  function markTrackLyrics(videoId,has){
    if(musicTracks[videoId]) musicTracks[videoId].hasLyrics=!!has;
    var list=$("music-list");
    if(list) list.querySelectorAll("[data-track-id]").forEach(function(row){
      if(row.dataset.trackId!==videoId) return;
      var badge=row.querySelector("[data-lyrics-badge]");
      if(badge) badge.hidden=!has;
    });
  }
  var lyricsToggle=$("music-lyrics-toggle"),lyricsPanel=$("lyrics-panel");
  function knownHasLyrics(videoId){
    if(lyricsData&&lyricsForVideo===videoId) return !!lyricsData.exists;
    var known=musicTracks[videoId];
    return !!((known&&known.hasLyrics)||BUNDLED_LYRICS[videoId]);
  }
  function renderLyricsDisplay(){
    var box=$("lyrics-display"); if(!box) return;
    if(!currentVideoId){
      box.innerHTML='<p class="sub" role="status">'
        +esc(t("lyricsPickSongFirst"))+"</p>";
      return;
    }
    if(lyricsError&&(!lyricsData||lyricsForVideo!==currentVideoId)){
      box.innerHTML='<p class="form-error" role="alert">'
        +esc(t("lyricsLoadFailed"))
        +' <button type="button" class="toolbtn" data-lyrics-retry>'
        +esc(t("retryBtn"))+"</button></p>";
      var retry=box.querySelector("[data-lyrics-retry]");
      if(retry) retry.addEventListener("click",function(){
        loadSongLyrics(true);
      });
      return;
    }
    if(lyricsLoading&&(!lyricsData||lyricsForVideo!==currentVideoId)){
      box.innerHTML='<p class="sub" role="status">'
        +esc(t("lyricsLoading"))+"</p>";
      return;
    }
    mountLyricsDisplayModule(box,
      lyricsForVideo===currentVideoId?lyricsData:null,
      {lyricsChars:lessonPrefs.lyricsChars!==false,
       lyricsJyut:!!lessonPrefs.lyricsJyut,
       lyricsTrans:!!lessonPrefs.lyricsTrans,
       lyricsVocab:!!lessonPrefs.lyricsVocab,
       lyricsNotes:!!lessonPrefs.lyricsNotes},
      lyricsLabels(),
      {onTogglePref:function(key){
         lessonPrefs[key]=!lessonPrefs[key]; persist();
         renderLyricsDisplay();
       },
       onRetry:function(){ loadSongLyrics(true); },
       header:{title:currentTitle,artist:currentArtist},
       onCopied:function(ok){
         toast(t(ok?"lyricsCopied":"lyricsCopyFailed"));
       }});
  }
  function destroyLyricsEditor(){
    if(lyricsEditorHandle){ lyricsEditorHandle.destroy(); }
    lyricsEditorHandle=null;
  }
  function paintLyricsPreview(box){
    var btn=box.querySelector("#lyrics-admin-preview");
    var holder=box.querySelector("#lyrics-admin-preview-box");
    if(btn){
      btn.setAttribute("aria-expanded",
        String(adminState.lyricsPreview===currentVideoId));
      btn.innerHTML=icon("play")+esc(t(
        adminState.lyricsPreview===currentVideoId
          ?"songPreviewClose":"songPreview"));
    }
    if(holder) holder.innerHTML=
      adminState.lyricsPreview===currentVideoId
        ?songPreviewHTML(currentVideoId,currentTitle):"";
  }
  function renderLyricsAdmin(force){
    var box=$("lyrics-admin"); if(!box) return;
    if(!currentVideoId){ destroyLyricsEditor(); box.innerHTML="";
      lyricsAdminKey=""; return; }
    var exists=knownHasLyrics(currentVideoId);
    var key=[currentVideoId,isAdmin?"admin":"public",
      exists?"exists":"none",
      lyricsAddOpenFor===currentVideoId?"add":"closed"].join("|");
    if(!force&&key===lyricsAdminKey) return;
    /* Never remount the editor while the admin is typing in it:
       a background load finishing must not eat the draft. The
       key is left stale so the section repaints on next open. */
    if(lyricsEditorHandle&&lyricsEditorHandle.isDirty()
      &&lyricsEditorHandle.videoId===currentVideoId) return;
    lyricsAdminKey=key;
    destroyLyricsEditor();
    if(!isAdmin){
      /* No framed message zone under the lyrics (Lam,
         2027-01-01): with lyrics, nothing at all; without, just
         the Bing search action, unframed. */
      box.innerHTML=exists?""
        :'<div class="lyrics-actions">'
          +bingLyricsBtn(currentTitle,currentArtist,"btn light")
          +"</div>";
      return;
    }
    var showForm=exists||lyricsAddOpenFor===currentVideoId;
    box.innerHTML='<div class="lyrics-admin-box"><h3>'
      +esc(t(exists?"lyricsAdminEdit":"lyricsAdminAdd"))+"</h3>"
      +(exists?"":'<div class="lyrics-actions">'
        +bingLyricsBtn(currentTitle,currentArtist,"btn light")
        +(showForm?"":'<button type="button" class="btn primary"'
          +' id="lyrics-add-open">'+esc(t("lyricsAdminAdd"))
          +"</button>")
        +"</div>")
      +(showForm?'<div id="lyrics-admin-editor"></div>':"")
      +'<div class="lyrics-actions"><button type="button"'
      +' class="btn light" id="lyrics-admin-preview"'
      +' aria-expanded="false"></button></div>'
      +'<div id="lyrics-admin-preview-box"></div>'
      +"</div>";
    labelInputs(box);
    paintLyricsPreview(box);
    var previewBtn=$("lyrics-admin-preview");
    if(previewBtn) previewBtn.addEventListener("click",function(){
      toggleSongPreview(currentVideoId);
      paintLyricsPreview(box);
    });
    var addBtn=$("lyrics-add-open");
    if(addBtn) addBtn.addEventListener("click",function(){
      lyricsAddOpenFor=currentVideoId;
      renderLyricsAdmin(true);
      var textBox=box.querySelector("[data-le-text]");
      if(textBox) textBox.focus();
    });
    if(!showForm) return;
    var seed=(lyricsData&&lyricsData.exists
      &&lyricsForVideo===currentVideoId&&lyricsData.text)
      ?{seedText:lyricsData.text,
        seedAnnotations:{[lang]:{lines:lyricsData.lines||[],
          vocab:lyricsData.vocab||[]}}}
      :{};
    lyricsEditorHandle=mountLyricsEditor(
      $("lyrics-admin-editor"),
      {videoId:currentVideoId,title:currentTitle,artist:currentArtist},
      Object.assign({},seed,{
        compact:true,
        knownExists:exists,
        onSaved:function(){
          markTrackLyrics(currentVideoId,true);
          delete lyricsCache[currentVideoId+"|"+lang];
          lyricsAddOpenFor="";
          lyricsAdminKey="";
          loadSongLyrics(true);
        },
        onDeleted:function(){
          markTrackLyrics(currentVideoId,false);
          delete lyricsCache[currentVideoId+"|"+lang];
          lyricsAddOpenFor="";
          lyricsAdminKey="";
          loadSongLyrics(true);
        }}));
  }
  function applyLyricsData(videoId,data){
    lyricsData=data; lyricsForVideo=videoId;
    lyricsCache[videoId+"|"+lang]=data;
    markTrackLyrics(videoId,!!(data&&data.exists));
    var panel=$("lyrics-panel");
    if(panel&&!panel.hidden){
      renderLyricsDisplay();
      renderLyricsAdmin(false);
    }
    upgradeLyricsWithNmt(videoId,data);
  }
  /* Display-time NMT upgrade (Lam, 2027-01-01): stored lyrics
     annotated before the model was downloaded/enabled used to
     keep their [IMPROVED_RULES] translation forever at
     display, so enabling HY-MT changed nothing the learner
     (or Lam) could see. When the runtime is enabled AND the
     model is really in this device's cache, non-manual lines
     not covered by translation memory / phrase table are
     retranslated line by line and repainted as they land.
     Devices without the model (learners, shared link) never
     run this and keep the stored annotation. No network:
     inference reads the Cache API only. */
  var lyricsNmtUpgradeKeys={};
  function upgradeLyricsWithNmt(videoId,data){
    if(!data||!data.exists||!data.lines||!data.lines.length) return;
    if(!moduleSettings.nmt.enabled||!NMT_RUNTIME_AVAILABLE) return;
    var targetLang=lang;
    nmtModelStatuses().then(async function(statuses){
      var main=statuses.filter(function(x){ return x.id==="hyMt"; })[0];
      var tok=statuses.filter(function(x){ return x.id==="tokenizer"; })[0];
      if(!main||main.state!=="installed"
        ||!tok||tok.state!=="installed") return;
      var key=videoId+"|"+targetLang+"|"+(main.downloadedBytes||0)
        +"|"+moduleSettings.nmt.timeoutMs
        +"|"+moduleSettings.nmt.confidenceThreshold
        +"|"+data.lines.map(function(l){ return l.chars; }).join("\n");
      if(lyricsNmtUpgradeKeys[key]) return;
      lyricsNmtUpgradeKeys[key]=1;
      await ensureOfflineDicts();
      for(var i=0;i<data.lines.length;i++){
        if(currentVideoId!==videoId||lang!==targetLang) return;
        var line=data.lines[i];
        if(!line||line.edited||line.path==="MANUAL"
          ||line.path==="TRANSLATION_MEMORY"
          ||line.path==="PHRASE_TABLE"||line.path==="NMT") continue;
        if(!/[\u3400-\u9fff\uf900-\ufaff]/.test(line.chars)) continue;
        var res=await translateLyricsLineAsync(line.chars,targetLang);
        if(res.path==="NMT"||res.path==="LOW_CONFIDENCE"){
          line.translation=res.translation;
          line.path=res.path;
          line.confidence=res.confidence;
          line.lowConfidence=!!res.lowConfidence;
          line.model=res.model||undefined;
          line.elapsedMs=res.elapsedMs;
          line.downloadedBytes=res.downloadedBytes;
          lyricsCache[videoId+"|"+targetLang]=data;
          var panel=$("lyrics-panel");
          if(panel&&!panel.hidden&&currentVideoId===videoId
            &&lyricsForVideo===videoId) renderLyricsDisplay();
        }else{
          /* Exact skip reason is in the trace; a load failure,
             timeout or missing file will repeat on every line,
             so stop instead of grinding through the song. */
          break;
        }
      }
    }).catch(function(){ /* stored annotation stays displayed */ });
  }
  function loadSongLyrics(force){
    if(!currentVideoId){
      lyricsData=null; lyricsForVideo="";
      renderLyricsDisplay(); renderLyricsAdmin(true);
      return;
    }
    var videoId=currentVideoId;
    var cached=lyricsCache[videoId+"|"+lang];
    if(!force&&cached){ applyLyricsData(videoId,cached); return; }
    var bundled=bundledLyricsData(videoId);
    if(bundled&&lyricsForVideo!==videoId){
      lyricsData=bundled; lyricsForVideo=videoId;
    }
    lyricsLoading=true; lyricsError=false;
    renderLyricsDisplay(); renderLyricsAdmin(false);
    var seq=++lyricsLoadSeq;
    services.getSongLyrics(videoId,lang).then(function(res){
      return ensureOfflineDicts().then(function(){ return res; });
    }).then(function(res){
      if(seq!==lyricsLoadSeq) return;
      lyricsLoading=false;
      if(currentVideoId!==videoId){
        lyricsCache[videoId+"|"+lang]=reconcileLyricsData(videoId,res);
        return;
      }
      applyLyricsData(videoId,reconcileLyricsData(videoId,res));
    }).catch(function(){
      if(seq!==lyricsLoadSeq) return;
      lyricsLoading=false;
      if(currentVideoId!==videoId) return;
      if(bundled&&lyricsDataComplete(bundled)){
        applyLyricsData(videoId,bundled);
        return;
      }
      lyricsError=true;
      renderLyricsDisplay(); renderLyricsAdmin(false);
    });
  }
  function prefetchSongLyrics(){
    var videoId=currentVideoId;
    if(!videoId||lyricsCache[videoId+"|"+lang]) return;
    if(!knownHasLyrics(videoId)) return;
    var bundled=bundledLyricsData(videoId);
    if(bundled&&lyricsForVideo!==videoId){
      lyricsData=bundled; lyricsForVideo=videoId;
    }
    services.getSongLyrics(videoId,lang).then(function(res){
      return ensureOfflineDicts().then(function(){ return res; });
    }).then(function(res){
      var data=reconcileLyricsData(videoId,res);
      lyricsCache[videoId+"|"+lang]=data;
      if(currentVideoId===videoId) applyLyricsData(videoId,data);
    }).catch(function(){
      /* Server unreachable: the bundled snapshot (if any) stays. */
    });
  }
  function closeLyricsModal(){
    if(!lyricsPanel||lyricsPanel.hidden) return;
    lyricsPanel.hidden=true;
    document.body.classList.remove("lyrics-modal-open");
    if(lyricsToggle){
      lyricsToggle.setAttribute("aria-expanded","false");
      lyricsToggle.focus();
    }
  }
  function openLyricsModal(){
    if(!lyricsPanel) return;
    /* Chinese characters are shown by default every time the
       lyrics open (Lam, 2027-01-01), even if they were hidden
       during a previous viewing; the toggle can hide them again. */
    if(lessonPrefs.lyricsChars!==true){
      lessonPrefs.lyricsChars=true; persist();
    }
    lyricsPanel.hidden=false;
    document.body.classList.add("lyrics-modal-open");
    if(lyricsToggle) lyricsToggle.setAttribute("aria-expanded","true");
    recordGame("lyrics",1,1);
    renderLyricsDisplay();
    renderLyricsAdmin(false);
    loadSongLyrics(false);
    var closeBtn=$("lyrics-close");
    if(closeBtn) closeBtn.focus();
  }
  if(lyricsToggle&&lyricsPanel) lyricsToggle.addEventListener("click",function(){
    if(lyricsPanel.hidden) openLyricsModal();
    else closeLyricsModal();
  });
  var lyricsClose=$("lyrics-close");
  if(lyricsClose) lyricsClose.addEventListener("click",closeLyricsModal);
  if(lyricsPanel) lyricsPanel.addEventListener("click",function(ev){
    if(ev.target===lyricsPanel) closeLyricsModal();
  });
  document.addEventListener("keydown",function(ev){
    if(ev.key==="Escape"&&lyricsPanel&&!lyricsPanel.hidden)
      closeLyricsModal();
  });
  /* Admin change detected elsewhere: refresh badges and the open
     lyrics without touching playback — and without remounting an
     editor the admin is typing in. */
  refreshMusicAdminData=function(){
    refreshPlaylistTracks();
    if(lyricsEditorHandle&&lyricsEditorHandle.isDirty()) return;
    lyricsCache={}; lyricsAdminKey="";
    var panel=$("lyrics-panel");
    if(panel&&!panel.hidden) loadSongLyrics(true);
    else prefetchSongLyrics();
  };
}

function tnTrad(x){ return '<span data-tr="'+esc(x)+'">'+esc(x)+"</span>"; }
function tnZh(x){ return '<b class="zh">'+esc(x)+"</b>"; }
function tnFill(key,parts){
  var out=t(key);
  ["a","b","c","d","e","f"].forEach(function(k,i){
    if(parts[i]!=null) out=out.split("{"+k+"}").join(parts[i]);
  });
  return "<p>"+out+"</p>";
}

/* Canton (Guangzhou) vs Hong Kong in the teacher's notes,
   linked to the lesson (Lam, 2026-12-31): regional words that
   literally appear in this lesson first, then the words and
   cultural notes curated for this lesson's topic
   (regionNotesForLesson in teacher-notes.ts) — no rotation
   filler. A lesson with no relevant regional note shows none
   of the built-in ones; the administrator's own cultural notes
   (attached to this lesson, or global) still show. English
   built-in text goes through data-tr content translation like
   the other teacher notes; admin notes show as written. */
function lessonRegionCorpus(lessonIndex){
  var parts=[];
  var lesson=LESSONS[lessonIndex];
  if(lesson){
    parts.push(lesson.t||"",lesson.e||"");
    (lesson.b||[]).forEach(function(b){
      if(b[0]==="s") (b[1]||[]).forEach(function(row){
        parts.push(row[1]||"");
      });
      else if(b[0]==="c") (b[2]||[]).forEach(function(v){
        parts.push(v[0]||"",v[2]||"");
      });
      else if(b[0]==="h"||b[0]==="n") parts.push(String(b[1]||""));
    });
  }
  var tn=TEACHER_NOTES[lessonIndex];
  if(tn){
    (tn.vocab||[]).forEach(function(v){ parts.push(v[0]||"",v[2]||""); });
    parts.push(tn.grammar||"",tn.culture||"");
  }
  return parts.join(" ");
}
/* Note deduplication within a book (Lam, 2027-01-01): a note
   already present on one lesson must not appear again on another
   lesson of the same book. Every note-like block a lesson would
   show — original note blocks, Teacher's grammar/culture,
   regional word/culture notes and the admin's cultural notes
   (global ones included) — is listed in render order; the first
   occurrence in each book (course order) is kept, later repeats
   in that book are suppressed. The same note may still appear in
   another book, and the Culture tab lists it once with its
   source. */
function lessonNoteItems(lessonIndex){
  var items=[],L=LESSONS[lessonIndex]||{b:[]},heading="";
  (L.b||[]).forEach(function(b,bi){
    if(b[0]==="h") heading=b[1]||"";
    else if(b[0]==="n"){
      items.push({id:"orig:"+bi,title:heading,text:(b[1]||[]).join("\n\n")});
      heading="";
    }
  });
  var tn=TEACHER_NOTES[lessonIndex];
  if(tn){
    if(tn.grammar) items.push({id:"teacher-grammar",title:"Grammar focus",text:tn.grammar});
    if(tn.culture) items.push({id:"teacher-culture",title:"Culture",text:tn.culture});
  }
  if(moduleSettings.teacherRegion.enabled){
    var linked=regionNotesForLesson(lessonIndex,
      lessonRegionCorpus(lessonIndex),L.t||"",L.e||"");
    linked.words.forEach(function(v){
      items.push({id:"region-word:"+v.chars,title:v.chars,text:v.note});
    });
    linked.culture.forEach(function(c){
      items.push({id:"region-culture:"+c.title,title:c.title,text:c.text});
    });
    culturalNotes.forEach(function(n,ni){
      if(n.lesson===-1||n.lesson===lessonIndex)
        items.push({id:"admin-note:"+(n.id||ni),title:n.title||"",text:n.text||""});
    });
  }
  return items;
}
function lessonNoteKeepSet(lessonIndex){
  var vis=visibleLessons(),pos=vis.indexOf(lessonIndex);
  if(pos<0) return null;
  var lessons=vis.slice(0,pos+1).map(function(li){
    return {book:DATA.lessons[li].book,notes:lessonNoteItems(li)};
  });
  var plans=firstNoteOccurrences(lessons);
  var keep={},items=lessons[pos].notes;
  (plans[pos]||[]).forEach(function(idx){ keep[items[idx].id]=1; });
  return keep;
}
function regionTeacherHTML(lessonIndex,noteKeep){
  if(!moduleSettings.teacherRegion.enabled) return "";
  var lessonForTitle=LESSONS[lessonIndex]||{};
  var linked=regionNotesForLesson(lessonIndex,
    lessonRegionCorpus(lessonIndex),
    lessonForTitle.t||"",lessonForTitle.e||"");
  var adminNotes=culturalNotes.filter(function(n,ni){
    if(!(n.lesson===-1||n.lesson===lessonIndex)) return false;
    return !noteKeep||noteKeep["admin-note:"+(n.id||ni)];
  });
  var regionWords=linked.words.filter(function(v){
    return !noteKeep||noteKeep["region-word:"+v.chars];
  });
  var regionCulture=linked.culture.filter(function(c){
    return !noteKeep||noteKeep["region-culture:"+c.title];
  });
  if(!regionWords.length&&!regionCulture.length&&!adminNotes.length)
    return "";
  var typicalKey=function(region){
    return region==="canton"?"regionTypicalCanton"
      :region==="hk"?"regionTypicalHK":"regionTypicalBoth";
  };
  var matchedChars={};
  linked.matched.forEach(function(v){ matchedChars[v.chars]=1; });
  var html="";
  if(regionWords.length){
    html+='<h4 class="teacher-sub">'+esc(t("teacherRegionVocab"))+"</h4>"
      +'<div class="region-vocab">'
      +regionWords.map(function(v){
        return '<div class="region-word"><div class="tw-main">'
          +'<span class="tw-chars zh">'+esc(v.chars)+'</span> '
          +'<span class="tw-jyut">'+esc(v.jyut)+"</span> "
          +'<span class="badge region-badge region-'+esc(v.region)+'">'
          +esc(t(typicalKey(v.region)))+"</span>"
          +(matchedChars[v.chars]
            ?'<span class="badge voice">'+esc(t("regionInLesson"))
              +"</span>":"")
          +"</div>"
          +'<p class="teacher-p"><span data-tr="'+esc(v.meaning)+'">'
          +esc(v.meaning)+"</span>"
          +(v.counterpart
            ?" · "+esc(t("regionCounterpart",{x:v.counterpart[0]
              +" ("+v.counterpart[1]+") — "+regionLabel(v.counterpart[2])}))
            :"")
          +"</p>"
          +'<p class="teacher-p" data-tr="'+esc(v.note)+'">'+esc(v.note)
          +"</p></div>";
      }).join("")+"</div>";
  }
  if(regionCulture.length||adminNotes.length){
    html+='<h4 class="teacher-sub">'+esc(t("teacherRegionCulture"))+"</h4>"
      +regionCulture.map(function(c){
        return '<div class="region-culture"><p class="teacher-p"><b>'
          +'<span class="badge region-badge region-'+esc(c.region)+'">'
          +esc(regionLabel(c.region))+'</span> <span data-tr="'+esc(c.title)+'">'
          +esc(c.title)+"</span></b></p>"
          +'<p class="teacher-p" data-tr="'+esc(c.text)+'">'+esc(c.text)
          +"</p></div>";
      }).join("")
      +adminNotes.map(function(n){
        return '<div class="region-culture"><p class="teacher-p"><b>'
          +'<span class="badge region-badge region-'+esc(n.region)+'">'
          +esc(regionLabel(n.region))+"</span> "
          +esc(n.title||t("culturalNotesTitle"))+"</b></p>"
          +'<p class="teacher-p">'+esc(n.text)+"</p></div>";
      }).join("");
  }
  return html;
}
function teacherNoteHTML(inner){
  return '<div class="explain teacher-note-game" role="note"><h4>'
    +icon("pen")+esc(t("teacherNote"))+"</h4>"+inner+"</div>";
}
function tnSourceHTML(entry){
  if(!entry||!entry.lessons||!entry.lessons.length) return "";
  var li=entry.lessons[0];
  if(!LESSONS[li]) return "";
  return '<p class="qsource">'+esc(t("fromLesson",
    {x:lessonShort(li)+" · "+LESSONS[li].t}))+"</p>";
}
function tnAlsoHTML(entry){
  var rest=(entry.trads||[]).slice(1);
  if(!rest.length) return "";
  return tnFill("tnAlsoMeans",[rest.map(tnTrad).join(" ; ")]);
}
function tnCategoryHTML(entry){
  if(!entry.cats||!entry.cats.length) return "";
  return tnFill("tnCategory",
    [entry.cats.map(function(c){ return esc(catName(c)); }).join(" · ")]);
}
/* Why two jyutping differ: same syllable, wrong tone — or a
   different syllable altogether. */
function tnJyutDiffHTML(correctJyut,pickedJyut){
  var sups={"¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6"};
  function parse(j){
    return String(j||"").trim().split(/\s+/).filter(Boolean).map(function(syl){
      var m=syl.match(/^([A-Za-z]+)([¹²³⁴⁵⁶])?$/);
      return m?{base:m[1].toLowerCase(),tone:m[2]?sups[m[2]]:"",raw:syl}
        :{base:syl.toLowerCase(),tone:"",raw:syl};
    });
  }
  var a=parse(correctJyut),b=parse(pickedJyut);
  for(var i=0;i<Math.max(a.length,b.length);i++){
    var x=a[i],y=b[i];
    if(!x||!y) break;
    if(x.base===y.base&&x.tone!==y.tone)
      return tnFill("tnToneDiff",[esc(x.raw),esc(x.tone),esc(y.tone)]);
    if(x.base!==y.base)
      return tnFill("tnSyllableDiff",[esc(x.raw),esc(y.raw)]);
  }
  return "";
}
/* kind: meaning | jyut | listen (sprint reuses "meaning"). */
function wordTeacherNoteHTML(kind,entry,chosenEntry,chosenLabel){
  var inner="";
  if(kind==="jyut"){
    inner+=tnFill("tnPickedJyut",[esc(chosenLabel)]);
    if(chosenEntry&&chosenEntry!==entry)
      inner+=tnFill("tnJyutOfOther",[esc(chosenLabel),
        tnZh(chosenEntry.chars),tnTrad(chosenEntry.trads[0]||"")]);
    inner+=tnFill("tnJyutIs",[tnZh(entry.chars),esc(entry.jyut),
      tnTrad(entry.trads[0]||"")]);
    inner+=tnJyutDiffHTML(entry.jyut,chosenLabel);
  } else if(kind==="listen"){
    if(chosenEntry)
      inner+=tnFill("tnPickedWord",[tnZh(chosenEntry.chars),
        esc(chosenEntry.jyut),tnTrad(chosenEntry.trads[0]||"")]);
    inner+=tnFill("tnHeardWas",[tnZh(entry.chars),esc(entry.jyut),
      tnTrad(entry.trads[0]||"")]);
    if(chosenEntry&&normJyut(chosenEntry.jyut)===normJyut(entry.jyut))
      inner+=tnFill("tnHomophone",[esc(entry.jyut)]);
    else if(chosenEntry)
      inner+=tnJyutDiffHTML(entry.jyut,chosenEntry.jyut);
  } else { /* meaning */
    if(chosenEntry)
      inner+=tnFill("tnPickedMeaning",[tnTrad(chosenLabel),
        tnZh(chosenEntry.chars),esc(chosenEntry.jyut)]);
    else
      inner+=tnFill("tnPickedJyut",[tnTrad(chosenLabel)]);
    inner+=tnFill("tnHereMeans",[tnZh(entry.chars),esc(entry.jyut),
      tnTrad(entry.trads[0]||"")]);
  }
  inner+=tnAlsoHTML(entry)+tnCategoryHTML(entry)+tnSourceHTML(entry)
    +tnRegionHTML(entry)+tnRegionHTML(chosenEntry);
  return teacherNoteHTML(inner);
}
function tnRegionHTML(entry){
  if(!entry||!moduleSettings.teacherRegion.enabled) return "";
  var v=regionVocabFor(entry.chars);
  if(!v) return "";
  var typical=v.region==="canton"?t("regionTypicalCanton")
    :v.region==="hk"?t("regionTypicalHK"):t("regionTypicalBoth");
  return tnFill("tnRegion",[tnZh(v.chars)+" ("+esc(v.jyut)+")",
    esc(typical),esc(v.note)]);
}

/* Speaking game: what was heard vs the target, and which
   character(s) to work on, syllable by syllable. */
function speakTeacherNoteHTML(entry,heard){
  var inner="";
  if(heard){
    inner+=tnFill("tnSpeakHeard",[esc(heard),tnZh(entry.chars),
      esc(entry.jyut),tnTrad(entry.trads[0]||"")]);
    var h=normChars(heard),pos=0,missed=[];
    normChars(entry.chars).split("").forEach(function(ch){
      var at=h.indexOf(ch,pos);
      if(at>-1) pos=at+1; else missed.push(ch);
    });
    if(missed.length)
      inner+=tnFill("tnSpeakMissed",
        [missed.map(tnZh).join(" "),esc(entry.jyut)]);
  } else {
    inner+=tnFill("tnSpeakSelf",[tnZh(entry.chars),esc(entry.jyut),
      tnTrad(entry.trads[0]||"")]);
  }
  inner+=tnAlsoHTML(entry)+tnSourceHTML(entry)+tnRegionHTML(entry);
  return teacherNoteHTML(inner);
}
function showSpeakTeacherNote(entry,heard){
  var note=$("q-teacher-note");
  if(note){ note.innerHTML=speakTeacherNoteHTML(entry,heard); note.hidden=false; }
}



function gameHeaderHTML(extra){
  var kind=(typeof game!=="undefined"&&game&&game.kind)||"";
  return '<span class="play-deco" aria-hidden="true">'+icon(GAME_ICONS[kind]||"flower")+"</span>"
    +'<div class="play-top"><button class="backbtn" id="game-back">'+esc(t("backToGames"))+"</button>"
    +(kind?'<span class="game-title">'+gameMedallionHTML(kind)
      +"<span>"+esc(t(GAME_TITLE_KEYS[kind]||"gamesTitle"))+"</span></span>":"")
    +'<span class="scorebox">'+extra+"</span></div>";
}
function bindGameBack(){
  var b=$("game-back");
  if(b) b.addEventListener("click",function(){ stopGameTimers(); stopPlayback(); renderGamesShell(); });
}
/* Replay button for the spoken word in Jyutping Quest / Sprint. */
function gameListenHTML(id){
  return '<p class="qlisten"><button type="button" class="toolbtn alt" id="'+id
    +'" aria-label="'+esc(t("listenAgain"))+'">'+icon("volume")+esc(t("listen"))+"</button></p>";
}
/* Kawaii illustration of the word/expression being played, matched to
   its meaning (same thematic scenes as the vocabulary cards). Shown
   with the word when it only hints at the theme, and revealed after
   answering when it would give the answer away (listening game). */
function wordIllustrationHTML(entry,extraCls){
  if(!entry||!entry.theme||!VOCAB_THEME_IMAGES[entry.theme]) return "";
  return '<figure class="game-illus '+(extraCls||"")+'"><img '
    +themedImgAttrs(VOCAB_THEME_IMAGES[entry.theme],VOCAB_THEME_IMAGES_SOBER[entry.theme])
    +' alt="'+esc(t("theme_"+entry.theme))
    +'" width="640" height="448" loading="lazy" decoding="async">'
    +'<figcaption>'+icon("flower")+esc(t("theme_"+entry.theme))+"</figcaption></figure>";
}
function lessonIllustrationSmallHTML(lessonIdx){
  if(lessonIdx==null||lessonIdx<0||!LESSONS[lessonIdx]) return "";
  return '<figure class="game-illus lesson-illus"><img '
    +themedImgAttrs(LESSON_IMAGES[lessonIdx]||LESSON_IMAGE_FALLBACK,
      LESSON_IMAGES_SOBER[lessonIdx]||LESSON_IMAGE_FALLBACK_SOBER)
    +' alt="'+esc(LESSONS[lessonIdx].e||"")+'" loading="lazy" decoding="async"></figure>';
}
function stopGameTimers(){
  if(game&&game.timer){ clearInterval(game.timer); game.timer=null; }
  if(game&&game.recog){ try{ game.recog.abort(); }catch(e){} game.recog=null; }
}
var GRAMMAR_KINDS=["particle","classifier","aspect","builder","pattern","error"];
function startGame(kind){
  stopGameTimers(); stopPlayback();
  if(GRAMMAR_KINDS.indexOf(kind)>-1) return startGrammarGame(kind);
  var pool=gamePool();
  queueBackgroundAudio(shuffle(pool.slice()).slice(0,60).map(function(e){
    return speechPreloadItem(e.chars,"",0,e.chars,e.jyut);
  }));
  if(kind==="memory") return startMemory(pool);
  if(kind==="sprint") return startSprint(pool);
  if(kind==="speak") return startSpeak(pool);
  game={kind:kind,pool:pool,idx:0,score:0,combo:0,bestCombo:0,total:10,marks:[],locked:false,xpEarned:0,
    cefrRange:cefrRangeLabel(pool.map(function(e){return e.cefr})),
    requeue:[],requeued:{},lastKey:""};
  nextQuestion();
}
function nextQuestion(){
  var g=game;
  if(g.idx>=g.total) return finishQuiz();
  var pool=g.pool;
  /* Spaced repetition: a word missed earlier in this round comes
     back a few questions later; otherwise due words first, then
     unseen, then not-yet-due. */
  var entry=null;
  for(var ri=0;ri<g.requeue.length;ri++){
    if(g.requeue[ri].at<=g.idx){ entry=g.requeue[ri].entry; g.requeue.splice(ri,1); break; }
  }
  if(!entry) entry=srsPick(pool,srsWordKey,g.lastKey);
  g.lastKey=srsWordKey(entry);
  g.entry=entry; g.locked=false;
  var options=[], correctLabel="";
  if(g.kind==="meaning"){
    correctLabel=entry.trads[0];
    options=shuffle([entry].concat(pickDistractors(pool,entry,function(e){return e.trads[0]},3)))
      .map(function(e){return {label:e.trads[0],ok:e===entry,entry:e}});
  } else if(g.kind==="jyut"){
    correctLabel=entry.jyut;
    var variants=toneVariants(entry.jyut);
    var opts=[{label:entry.jyut,ok:true,entry:entry}]
      .concat(variants.map(function(v){return {label:v,ok:false,entry:null}}));
    if(opts.length<4){
      pickDistractors(pool,entry,function(e){return e.jyut},4-opts.length)
        .forEach(function(e){ opts.push({label:e.jyut,ok:false,entry:e}); });
    }
    options=shuffle(opts);
  } else { /* listen */
    correctLabel=entry.chars;
    options=shuffle([entry].concat(pickDistractors(pool,entry,function(e){return e.chars},3)))
      .map(function(e){return {label:e.chars,ok:e===entry,zh:true,entry:e}});
  }
  g.correctLabel=correctLabel;
  var dots="";
  for(var i=0;i<g.total;i++){
    dots+='<i class="'+(i<g.marks.length?(g.marks[i]?"ok":"bad"):i===g.idx?"now":"")+'"></i>';
  }
  var stage="";
  if(g.kind==="meaning"){
    stage=wordIllustrationHTML(entry)+'<div class="qchars'+(entry.chars.length>5?" long":"")+'">'+esc(entry.chars)+'</div><div class="qjyut">'+esc(entry.jyut)+"</div>"
      +gameListenHTML("q-listen");
  } else if(g.kind==="jyut"){
    stage=wordIllustrationHTML(entry)+'<div class="qchars'+(entry.chars.length>5?" long":"")+'">'+esc(entry.chars)+'</div><div class="qtrad" data-tr="'+esc(entry.trads[0])+'">'+esc(entry.trads[0])+"</div>"
      +gameListenHTML("q-listen");
  } else {
    stage='<button class="biglisten" id="q-listen" aria-label="'+esc(t("listenAgain"))+'">'+icon("volume")+'</button>'
      +'<div class="qtrad">'+esc(t("listenAgain"))+"</div>";
  }
  var ask=g.kind==="meaning"?t("qMeaning"):g.kind==="jyut"?t("qJyut"):t("qListen");
  $("game-area").innerHTML='<div class="playarea">'
    +gameHeaderHTML(cefrBadgeHTML(entry.cefr)+srsDueBadgeHTML(srsWordKey(entry))
      +'<span>'+esc(t("score"))+": "+g.score+"</span>"
      +(g.combo>=2?'<span class="combo">🔥 '+esc(t("combo",{n:g.combo}))+"</span>":""))
    +'<div class="dots" style="margin-top:12px">'+dots+"</div>"
    +'<div class="qstage">'+stage+"</div>"
    +'<p class="qask">'+esc(ask)+"</p>"
    +'<div class="options">'+options.map(function(o,i){
        return '<button class="option" data-opt="'+i+'" data-ok="'+(o.ok?1:0)+'">'
          +(o.zh?'<span class="zh">'+esc(o.label)+"</span>"
              :(g.kind==="meaning"?'<span data-tr="'+esc(o.label)+'">'+esc(o.label)+"</span>":esc(o.label)))+"</button>";
      }).join("")+"</div>"
    +'<p class="feedback" id="q-feedback"></p>'
    +'<div id="q-teacher-note" hidden></div>'
    +'<p class="q-markrow"><button type="button" class="markbtn wide'+(isMarked(entry)?" on":"")
    +'" id="q-mark" aria-pressed="'+isMarked(entry)+'">'+icon("bookmark")
    +"<span>"+esc(t(isMarked(entry)?"markedWord":"markWord"))+"</span></button></p>"
    +(g.kind==="listen"
      ? '<div id="q-illus" hidden>'+wordIllustrationHTML(entry)
        +'<p class="q-reveal"><span class="zh">'+esc(entry.chars)+'</span> · '+esc(entry.jyut)
        +' · <span data-tr="'+esc(entry.trads[0])+'">'+esc(entry.trads[0])+"</span></p></div>"
      : "")
    +'<div class="nextrow"><button class="btn jade" id="q-next" hidden>'
    +esc(g.idx===g.total-1?t("seeResults"):t("nextQ"))+"</button></div></div>";
  bindGameBack();
  if(g.kind==="listen"||g.kind==="jyut"||g.kind==="meaning"){
    /* Meaning Match / Jyutping Quest: hear the word (tones included)
       before choosing,
       and replay it any time with the listen button. */
    speakWord(entry.chars,{jyut:entry.jyut});
    $("q-listen").addEventListener("click",function(){ speakWord(entry.chars,{jyut:entry.jyut}); });
  }
  document.querySelectorAll("[data-opt]").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(g.locked) return; g.locked=true;
      var ok=btn.dataset.ok==="1";
      document.querySelectorAll("[data-opt]").forEach(function(b){
        b.disabled=true;
        if(b.dataset.ok==="1") b.classList.add("correct");
      });
      if(!ok) btn.classList.add("wrong");
      g.marks.push(ok);
      srsRecord(srsWordKey(entry),ok);
      if(!ok&&!g.requeued[srsWordKey(entry)]&&g.idx+3<g.total){
        g.requeued[srsWordKey(entry)]=1;
        g.requeue.push({entry:entry,at:g.idx+3});
      }
      var fb=$("q-feedback");
      if(ok){
        g.combo++; g.bestCombo=Math.max(g.bestCombo,g.combo); g.score++;
        var gain=10+Math.min(20,(g.combo-1)*5); g.xpEarned+=gain; addXP(gain);
        fb.textContent="✓ "+t("correct")+" +"+gain+" XP"; fb.className="feedback good";
        if(g.kind!=="listen") speakWord(entry.chars,{jyut:entry.jyut});
      } else {
        g.combo=0;
        fb.innerHTML="✗ "+esc(t("wrong",{a:"\u0001"})).replace("\u0001",
          g.kind==="meaning"?'<span data-tr="'+esc(g.correctLabel)+'">'+esc(g.correctLabel)+"</span>":esc(g.correctLabel))
          +". "+esc(t("srsAgainSoon"));
        fb.className="feedback bad";
        speakWord(entry.chars,{jyut:entry.jyut});
        var picked=options[+btn.dataset.opt]||{};
        var note=$("q-teacher-note");
        if(note){
          note.innerHTML=wordTeacherNoteHTML(g.kind,entry,
            picked.entry||null,picked.label||"");
          note.hidden=false;
        }
      }
      var illus=$("q-illus"); if(illus) illus.hidden=false;
      $("q-next").hidden=false; $("q-next").focus();
    });
  });
  $("q-mark").addEventListener("click",function(){
    var now=toggleMarked(entry);
    this.classList.toggle("on",now);
    this.setAttribute("aria-pressed",String(now));
    this.querySelector("span").textContent=t(now?"markedWord":"markWord");
    toast(t(now?"wordMarked":"wordUnmarked"));
  });
  $("q-next").addEventListener("click",function(){ g.idx++; nextQuestion(); });
}
function finishQuiz(){
  var g=game; recordGame(g.kind, g.score, g.total);
  var pct=g.score/g.total;
  var face=pct>=0.9?"勁":pct>=0.7?"好":pct>=0.5?"加油":"再試";
  $("game-area").innerHTML='<div class="playarea"><div class="result">'
    +gameMedallionHTML(g.kind,"result-medallion")
    +'<div class="zh">'+face+"</div>"
    +'<div class="big">'+esc(t("roundDone"))+"</div>"
    +"<p>"+esc(t("youScored",{a:g.score,b:g.total}))+" · "+(soberTheme()?"◆":"✿")+" "+esc(t("combo",{n:g.bestCombo}))
    +" · "+esc(t("xpEarned",{n:g.xpEarned}))
    +(g.cefrRange?" "+cefrBadgeHTML(g.cefrRange):"")+"</p>"
    +'<div class="nextrow"><button class="btn primary" id="game-again">'+esc(t("playAgain"))+"</button> "
    +'<button class="btn light" id="game-back2">'+esc(t("backToGames"))+"</button></div></div></div>";
  $("game-again").addEventListener("click",function(){ startGame(g.kind); });
  $("game-back2").addEventListener("click",function(){ renderGamesShell(); });
}
function startMemory(pool){
  var picks=srsPickMany(pool.filter(function(e){return e.chars.length<=4}),srsWordKey,6);
  var cards=[];
  picks.forEach(function(e,i){
    cards.push({id:i,kind:"chars",label:e.chars,entry:e});
    cards.push({id:i,kind:"trad",label:e.trads[0],entry:e});
  });
  game={kind:"memory",cards:shuffle(cards),open:[],matched:0,moves:0,locked:false,start:Date.now(),timer:null,pairs:picks.length,noteHTML:"",pausedAt:0,
    cefrRange:cefrRangeLabel(picks.map(function(e){return e.cefr}))};
  renderMemory();
  game.timer=setInterval(function(){
    var el=$("mem-time");
    if(el) el.textContent=Math.floor(((game.pausedAt||Date.now())-game.start)/1000)+"s";
  },500);
}
function renderMemory(){
  var g=game;
  $("game-area").innerHTML='<div class="playarea">'
    +gameHeaderHTML(cefrBadgeHTML(g.cefrRange)
      +'<span>'+esc(t("matched"))+": "+g.matched+"/"+g.pairs+"</span><span>"+esc(t("moves"))+": "+g.moves
      +'</span><span>'+esc(t("time"))+': <span id="mem-time">'
      +Math.floor(((g.pausedAt||Date.now())-g.start)/1000)+'s</span></span>')
    +'<div class="memory">'+g.cards.map(function(c,i){
        var cls="memcard"+(c.matched?" matched":c.open?" flipped":"");
        return '<button class="'+cls+'" data-mem="'+i+'">'
          +(c.matched&&c.entry.theme?'<img class="mem-img" '
              +themedImgAttrs(VOCAB_THEME_IMAGES[c.entry.theme],VOCAB_THEME_IMAGES_SOBER[c.entry.theme])
              +' alt="" width="640" height="448" loading="lazy" decoding="async">':"")
          +((c.open||c.matched)?'<span class="mem-sound" aria-hidden="true">'+icon("volume")+"</span>":"")
          +(c.kind==="chars"?'<span class="zh">'+esc(c.label)+"</span>"
              :'<span data-tr="'+esc(c.label)+'">'+esc(c.label)+"</span>")+"</button>";
      }).join("")+"</div>"
    +(g.matched<g.pairs?'<p class="mem-hint">'+icon("volume")+esc(t("memSoundHint"))+"</p>":"")
    +'<p class="feedback" id="mem-feedback"></p>'
    +(g.noteHTML?g.noteHTML
      +'<div class="nextrow"><button class="btn jade" id="mem-continue">'
      +esc(t("nextQ"))+"</button></div>":"")
    +"</div>";
  bindGameBack();
  var memContinue=$("mem-continue");
  if(memContinue) memContinue.addEventListener("click",function(){
    g.open.forEach(function(c){ c.open=false; });
    g.open=[]; g.locked=false; g.noteHTML="";
    if(g.pausedAt){ g.start+=Date.now()-g.pausedAt; g.pausedAt=0; }
    renderMemory();
  });
  document.querySelectorAll("[data-mem]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var c=g.cards[+btn.dataset.mem];
      if(g.locked||c.open||c.matched) return;
      c.open=true;
      /* Every flipped card pronounces its word — characters card and
         meaning card alike — so the pair is heard, not just seen. */
      speakWord(c.entry.chars,{jyut:c.entry.jyut});
      g.open.push(c);
      if(g.open.length===2){
        g.moves++;
        var a=g.open[0],b=g.open[1];
        if(a.id===b.id){
          a.matched=b.matched=true; g.matched++; g.open=[];
          srsRecord(srsWordKey(a.entry),true);
          addXP(15);
          renderMemory();
          if(g.matched===g.pairs){
            stopGameTimers();
            var secs=Math.floor((Date.now()-g.start)/1000);
            var bonus=Math.max(0,60-secs); if(bonus) addXP(bonus); recordGame("memory", g.pairs, g.pairs);
            $("mem-feedback").textContent="✓ "+t("roundDone")+" · "+g.moves+" "+t("moves")+" · "+secs+"s · +"+(90+bonus)+" XP";
            $("mem-feedback").className="feedback good";
          }
        } else {
          srsRecord(srsWordKey(a.entry),false);
          srsRecord(srsWordKey(b.entry),false);
          g.locked=true; g.pausedAt=Date.now();
          g.noteHTML=teacherNoteHTML(
            tnFill("tnMemory",[tnZh(a.entry.chars),esc(a.entry.jyut),
              tnTrad(a.entry.trads[0]||""),tnZh(b.entry.chars),
              esc(b.entry.jyut),tnTrad(b.entry.trads[0]||"")])
            +tnSourceHTML(a.entry));
          renderMemory();
          var cont=$("mem-continue"); if(cont) cont.focus();
        }
      } else {
        renderMemory();
      }
    });
  });
}
function startSprint(pool){
  game={kind:"sprint",pool:pool,score:0,combo:0,left:60,timer:null,locked:false,xpEarned:0,paused:false,
    cefrRange:cefrRangeLabel(pool.map(function(e){return e.cefr})),
    repeat:[],lastKey:""};
  sprintQuestion();
  game.timer=setInterval(function(){
    if(game.paused) return;
    game.left-=0.25;
    var bar=$("sprint-bar"), lab=$("sprint-time");
    if(bar) bar.style.width=Math.max(0,game.left/60*100)+"%";
    if(lab) lab.textContent=Math.ceil(Math.max(0,game.left))+"s";
    if(game.left<=0){ stopGameTimers(); finishSprint(); }
  },250);
}
function sprintQuestion(){
  var g=game, pool=g.pool;
  var entry=null;
  for(var ri=0;ri<g.repeat.length;ri++){
    if(g.repeat[ri].after<=0){ entry=g.repeat[ri].entry; g.repeat.splice(ri,1); break; }
    g.repeat[ri].after--;
  }
  if(!entry) entry=srsPick(pool,srsWordKey,g.lastKey);
  g.lastKey=srsWordKey(entry);
  g.entry=entry; g.locked=false;
  var options=shuffle([entry].concat(pickDistractors(pool,entry,function(e){return e.trads[0]},3)));
  $("game-area").innerHTML='<div class="playarea">'
    +gameHeaderHTML(cefrBadgeHTML(entry.cefr)+srsDueBadgeHTML(srsWordKey(entry))
      +'<span>'+esc(t("sprintScore"))+": "+g.score+'</span><span id="sprint-time">'
      +Math.ceil(g.left)+'s</span>'+(g.combo>=2?'<span class="combo">🔥 '+esc(t("combo",{n:g.combo}))+"</span>":""))
    +'<div class="timerbar"><i id="sprint-bar" style="width:'+(g.left/60*100)+'%"></i></div>'
    +'<div class="qstage">'+wordIllustrationHTML(entry,"compact")+'<div class="qchars'+(entry.chars.length>5?" long":"")+'">'+esc(entry.chars)
    +'</div><div class="qjyut">'+esc(entry.jyut)+"</div>"+gameListenHTML("sprint-listen")+"</div>"
    +'<p class="qask">'+esc(t("qMeaning"))+"</p>"
    +'<div class="options">'+options.map(function(e,i){
        return '<button class="option" data-sprint="'+(e===entry?1:0)+'" data-sprint-idx="'+i+'"><span data-tr="'+esc(e.trads[0])+'">'+esc(e.trads[0])+"</span></button>";
      }).join("")+"</div>"
    +'<p class="feedback" id="sprint-feedback"></p>'
    +'<div id="sprint-teacher-note" hidden></div>'
    +'<div class="nextrow"><button class="btn jade" id="sprint-continue" hidden>'
    +esc(t("nextQ"))+"</button></div></div>";
  bindGameBack();
  /* Each sprint word is pronounced as it appears; the listen button
     replays it without counting as an answer. The next word cuts the
     previous pronunciation off, so the pace stays fast. */
  speakWord(entry.chars,{jyut:entry.jyut});
  $("sprint-listen").addEventListener("click",function(){ speakWord(entry.chars,{jyut:entry.jyut}); });
  document.querySelectorAll("[data-sprint]").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(g.locked||g.left<=0) return; g.locked=true;
      var ok=btn.dataset.sprint==="1";
      srsRecord(srsWordKey(entry),ok);
      if(!ok&&!g.repeat.some(function(r){return r.entry===entry}))
        g.repeat.push({entry:entry,after:2});
      btn.classList.add(ok?"correct":"wrong");
      if(!ok) document.querySelectorAll("[data-sprint]").forEach(function(b){
        if(b.dataset.sprint==="1") b.classList.add("correct");
      });
      if(ok){
        g.score++; g.combo++; var gain=5+Math.min(10,g.combo); g.xpEarned+=gain; addXP(gain);
        setTimeout(function(){ if(game===g&&g.left>0) sprintQuestion(); },220);
      } else {
        /* The clock pauses while the teacher's note is read, so
           learning from the mistake costs no sprint time. */
        g.combo=0; g.paused=true;
        speakWord(entry.chars,{jyut:entry.jyut});
        var picked=options[+btn.dataset.sprintIdx]||null;
        var fb=$("sprint-feedback");
        if(fb){
          fb.innerHTML="✗ "+esc(t("wrong",{a:"\u0001"})).replace("\u0001",
            '<span data-tr="'+esc(entry.trads[0])+'">'+esc(entry.trads[0])+"</span>");
          fb.className="feedback bad";
        }
        var note=$("sprint-teacher-note");
        if(note){
          note.innerHTML=wordTeacherNoteHTML("meaning",entry,picked,
            picked?picked.trads[0]:"");
          note.hidden=false;
        }
        var cont=$("sprint-continue");
        if(cont){
          cont.hidden=false; cont.focus();
          cont.addEventListener("click",function(){
            g.paused=false;
            if(game===g&&g.left>0) sprintQuestion();
          });
        }
      }
    });
  });
}
function finishSprint(){
  var g=game; stopSpeech();
  recordGame("sprint", g.score, Math.max(g.score, (gameResults.sprint||{}).best||0));
  $("game-area").innerHTML='<div class="playarea"><div class="result">'
    +gameMedallionHTML("sprint","result-medallion")
    +'<div class="zh">快</div><div class="big">'+esc(t("roundDone"))+"</div>"
    +"<p>"+esc(t("sprintScore"))+": <b>"+g.score+"</b> · "+esc(t("xpEarned",{n:g.xpEarned}))
    +(g.cefrRange?" "+cefrBadgeHTML(g.cefrRange):"")+"</p>"
    +'<div class="nextrow"><button class="btn primary" id="game-again">'+esc(t("playAgain"))+"</button> "
    +'<button class="btn light" id="game-back2">'+esc(t("backToGames"))+"</button></div></div></div>";
  $("game-again").addEventListener("click",function(){ startGame("sprint"); });
  $("game-back2").addEventListener("click",function(){ renderGamesShell(); });
}


/* ================= Speaking practice (oral) =================
   Listen to the model, repeat aloud: the browser's Cantonese speech
   recognition (yue-Hant-HK, falling back to zh-HK) transcribes the
   attempt and it is compared character by character with the target
   word. When recognition or the microphone is unavailable the game
   says so plainly and switches to honest self-assessment — it never
   pretends to have heard or graded the learner. */
function speechRecognitionCtor(){
  return window.SpeechRecognition||window.webkitSpeechRecognition||null;
}
function startSpeak(pool){
  var picks=srsPickMany(pool,srsWordKey,Math.min(8,pool.length));
  game={kind:"speak",pool:pool,picks:picks,idx:0,score:0,combo:0,bestCombo:0,
    total:picks.length,marks:[],locked:false,xpEarned:0,attempts:0,
    recog:null,listening:false,heard:"",settled:false,
    cefrRange:cefrRangeLabel(picks.map(function(e){return e.cefr}))};
  nextSpeakQuestion();
}
function speakSimilarity(heard,target){
  var h=normChars(heard), tg=normChars(target);
  if(!h||!tg) return 0;
  if(h===tg) return 1;
  /* Longest common subsequence ratio, both ways. */
  var dp=[];
  for(var i=0;i<=h.length;i++){ dp.push([]); for(var j=0;j<=tg.length;j++) dp[i][j]=0; }
  for(i=1;i<=h.length;i++) for(j=1;j<=tg.length;j++)
    dp[i][j]=h[i-1]===tg[j-1]?dp[i-1][j-1]+1:Math.max(dp[i-1][j],dp[i][j-1]);
  return dp[h.length][tg.length]/Math.max(h.length,tg.length);
}
function speakCharChips(heard,target){
  var h=normChars(heard), pos=0;
  return normChars(target).split("").map(function(ch){
    var at=h.indexOf(ch,pos);
    var ok=at>-1;
    if(ok) pos=at+1;
    return '<span class="speak-char'+(ok?" ok":"")+'">'+esc(ch)+"</span>";
  }).join("");
}
function nextSpeakQuestion(){
  var g=game;
  if(g.idx>=g.total) return finishQuiz();
  var entry=g.picks[g.idx];
  g.entry=entry; g.attempts=0; g.heard=""; g.settled=false; g.listening=false;
  var supported=!!speechRecognitionCtor();
  var dots="";
  for(var i=0;i<g.total;i++)
    dots+='<i class="'+(i<g.marks.length?(g.marks[i]?"ok":"bad"):i===g.idx?"now":"")+'"></i>';
  $("game-area").innerHTML='<div class="playarea">'
    +gameHeaderHTML(cefrBadgeHTML(entry.cefr)+srsDueBadgeHTML(srsWordKey(entry))
      +'<span>'+esc(t("score"))+": "+g.score+"</span>"
      +(g.combo>=2?'<span class="combo">🔥 '+esc(t("combo",{n:g.combo}))+"</span>":""))
    +'<div class="dots" style="margin-top:12px">'+dots+"</div>"
    +'<div class="qstage">'+wordIllustrationHTML(entry)
    +'<div class="qchars'+(entry.chars.length>5?" long":"")+'">'+esc(entry.chars)+"</div>"
    +'<div class="qjyut">'+esc(entry.jyut)+"</div>"
    +'<div class="qtrad" data-tr="'+esc(entry.trads[0])+'">'+esc(entry.trads[0])+"</div></div>"
    +'<p class="qask">'+esc(t("speakAsk"))+"</p>"
    +'<div class="speak-controls">'
    +'<button type="button" class="toolbtn alt" id="speak-model" aria-label="'+esc(t("speakModel"))+'">'
    +icon("volume")+esc(t("listen"))+"</button>"
    +(supported
      ? '<button type="button" class="speak-mic" id="speak-mic" aria-label="'+esc(t("speakStart"))+'">'
        +icon("mic")+"<span>"+esc(t("speakStart"))+"</span></button>"
      : "")
    +"</div>"
    +(supported?"":'<p class="speak-fallback">'+icon("mic")+esc(t("speakNoSupport"))+"</p>")
    +'<p class="speak-status" id="speak-status" role="status"></p>'
    +'<div class="speak-result" id="speak-result" hidden></div>'
    +'<p class="feedback" id="q-feedback"></p>'
    +'<div id="q-teacher-note" hidden></div>'
    +'<div class="speak-self" id="speak-self"'+(supported?" hidden":"")+">"
    +'<button type="button" class="btn jade" id="speak-self-ok">'+esc(t("speakSelfOk"))+"</button>"
    +'<button type="button" class="btn light" id="speak-self-no">'+esc(t("speakSelfNo"))+"</button></div>"
    +'<p class="q-markrow"><button type="button" class="markbtn wide'+(isMarked(entry)?" on":"")
    +'" id="q-mark" aria-pressed="'+isMarked(entry)+'">'+icon("bookmark")
    +"<span>"+esc(t(isMarked(entry)?"markedWord":"markWord"))+"</span></button></p>"
    +'<div class="nextrow"><button class="btn light" id="speak-skip">'+esc(t("speakSkip"))+"</button> "
    +'<button class="btn jade" id="q-next" hidden>'
    +esc(g.idx===g.total-1?t("seeResults"):t("nextQ"))+"</button></div></div>";
  bindGameBack();
  speakWord(entry.chars,{jyut:entry.jyut});
  $("speak-model").addEventListener("click",function(){ speakWord(entry.chars,{jyut:entry.jyut}); });
  $("q-mark").addEventListener("click",function(){
    var now=toggleMarked(entry);
    this.classList.toggle("on",now);
    this.setAttribute("aria-pressed",String(now));
    this.querySelector("span").textContent=t(now?"markedWord":"markWord");
    toast(t(now?"wordMarked":"wordUnmarked"));
  });
  function settle(ok,partial){
    if(g.settled) return;
    g.settled=true;
    g.marks.push(ok);
    srsRecord(srsWordKey(entry),ok);
    if(ok){
      g.combo++; g.bestCombo=Math.max(g.bestCombo,g.combo); g.score++;
      var gain=partial?8:15+Math.min(10,(g.combo-1)*3);
      g.xpEarned+=gain; addXP(gain);
      return gain;
    }
    g.combo=0; return 0;
  }
  function showNext(){ $("speak-skip").hidden=true; $("q-next").hidden=false; $("q-next").focus(); }
  $("speak-skip").addEventListener("click",function(){
    stopSpeakRecognition();
    if(g.settled){ g.idx++; nextSpeakQuestion(); return; }
    settle(false,false);
    var fb=$("q-feedback");
    fb.textContent="✗ "+t("speakRetry"); fb.className="feedback bad";
    showSpeakTeacherNote(entry,g.heard||"");
    speakWord(entry.chars,{jyut:entry.jyut});
    var self=$("speak-self"); if(self) self.hidden=true;
    showNext();
  });
  $("q-next").addEventListener("click",function(){
    stopSpeakRecognition();
    g.idx++; nextSpeakQuestion();
  });
  $("speak-self-ok").addEventListener("click",function(){
    if(g.settled) return;
    var gain=settle(true,true);
    var fb=$("q-feedback");
    fb.textContent="✓ +"+gain+" XP"; fb.className="feedback good";
    $("speak-self").hidden=true; showNext();
  });
  $("speak-self-no").addEventListener("click",function(){
    if(g.settled) return;
    settle(false,false);
    var fb=$("q-feedback");
    fb.textContent="✗ "+t("speakRetry"); fb.className="feedback bad";
    showSpeakTeacherNote(entry,"");
    speakWord(entry.chars,{jyut:entry.jyut});
    $("speak-self").hidden=true; showNext();
  });
  var mic=$("speak-mic");
  if(mic) mic.addEventListener("click",function(){
    if(g.listening){ stopSpeakRecognition(); return; }
    startSpeakRecognition(entry,settle,showNext);
  });
}
function stopSpeakRecognition(){
  var g=game;
  if(g&&g.recog){ try{ g.recog.stop(); }catch(e){} }
  if(g) g.listening=false;
  var mic=$("speak-mic");
  if(mic){ mic.classList.remove("listening");
    mic.querySelector("span").textContent=t("speakStart"); }
  var st=$("speak-status"); if(st&&st.dataset.listening) st.textContent="";
}
function startSpeakRecognition(entry,settle,showNext,langOverride){
  var g=game, Ctor=speechRecognitionCtor();
  if(!Ctor) return;
  stopSpeech();
  var recog=new Ctor();
  g.recog=recog; g.listening=true;
  recog.lang=langOverride||"yue-Hant-HK";
  recog.interimResults=true;
  recog.maxAlternatives=3;
  recog.continuous=false;
  var mic=$("speak-mic"), status=$("speak-status"), result=$("speak-result");
  if(mic){ mic.classList.add("listening");
    mic.querySelector("span").textContent=t("speakListening"); }
  if(status){ status.dataset.listening="1"; status.textContent=t("speakListening"); }
  var finalText="", alternatives=[];
  recog.onresult=function(ev){
    var interim="";
    for(var i=ev.resultIndex;i<ev.results.length;i++){
      var r=ev.results[i];
      if(r.isFinal){
        finalText+=r[0].transcript;
        alternatives=[];
        for(var a=0;a<r.length;a++) alternatives.push(r[a].transcript);
      } else interim+=r[0].transcript;
    }
    if(status) status.textContent=interim||finalText
      ? t("speakHeard",{x:interim||finalText}) : t("speakListening");
  };
  recog.onerror=function(ev){
    g.listening=false;
    if(mic){ mic.classList.remove("listening");
      mic.querySelector("span").textContent=t("speakStart"); }
    var err=ev.error||"";
    if((err==="language-not-supported"||err==="service-not-allowed")
        &&recog.lang!=="zh-HK"&&game===g){
      startSpeakRecognition(entry,settle,showNext,"zh-HK");
      return;
    }
    if(status){ delete status.dataset.listening;
      status.textContent=err==="not-allowed"||err==="service-not-allowed"
        ? t("speakDenied")
        : err==="no-speech"||err==="aborted" ? t("speakNoSpeech")
        : t("speakError",{x:err||"—"});
    }
    /* Honest fallback: self-assessment appears, nothing is graded
       as if it had been heard. */
    var self=$("speak-self"); if(self&&!g.settled) self.hidden=false;
  };
  recog.onend=function(){
    g.listening=false; g.recog=null;
    if(mic){ mic.classList.remove("listening");
      mic.querySelector("span").textContent=t("speakStart"); }
    if(game!==g||g.settled) return;
    var heard=(finalText||"").trim();
    if(!heard){
      if(status&&status.dataset.listening){
        delete status.dataset.listening;
        status.textContent=t("speakNoSpeech");
      }
      return;
    }
    g.attempts++;
    /* Judge the best of the recogniser's alternatives. */
    var best=heard, bestSim=speakSimilarity(heard,entry.chars);
    alternatives.forEach(function(alt){
      var sim=speakSimilarity(alt,entry.chars);
      if(sim>bestSim){ bestSim=sim; best=alt; }
    });
    g.heard=best;
    if(status){ delete status.dataset.listening;
      status.textContent=t("speakHeard",{x:best})
        +" · "+t("speakAttempts",{a:Math.min(g.attempts,3)}); }
    if(result){
      result.hidden=false;
      result.innerHTML='<div class="speak-chars zh">'+speakCharChips(best,entry.chars)+"</div>"
        +'<div class="qjyut">'+esc(entry.jyut)+"</div>";
    }
    var fb=$("q-feedback");
    if(bestSim>=0.99){
      var doneNote=$("q-teacher-note"); if(doneNote) doneNote.hidden=true;
      var gain=settle(true,false);
      fb.textContent="✓ "+t("speakExact")+" +"+gain+" XP";
      fb.className="feedback good";
      var self=$("speak-self"); if(self) self.hidden=true;
      showNext();
    } else if(bestSim>=0.6&&g.attempts>=3){
      var gain2=settle(true,true);
      fb.textContent="✓ "+t("speakClose")+" +"+gain2+" XP";
      fb.className="feedback good";
      showNext();
    } else if(g.attempts>=3){
      settle(false,false);
      fb.textContent="✗ "+t("speakRetry");
      fb.className="feedback bad";
      showSpeakTeacherNote(entry,best);
      speakWord(entry.chars,{jyut:entry.jyut});
      showNext();
    } else {
      fb.textContent=(bestSim>=0.6?t("speakClose"):t("speakRetry"));
      fb.className="feedback "+(bestSim>=0.6?"good":"bad");
      showSpeakTeacherNote(entry,best);
      speakWord(entry.chars,{jyut:entry.jyut});
    }
  };
  try{ recog.start(); }
  catch(e){
    g.listening=false;
    if(status){ delete status.dataset.listening;
      status.textContent=t("speakError",{x:String(e&&e.message||e)}); }
    var self=$("speak-self"); if(self) self.hidden=false;
  }
}

/* ================= Grammar games =================
   Questions are built at runtime from the real lesson dialogues and the
   grammar/vocabulary entries already in the app — nothing invented.
   Explanations follow the interface language (EN default, FR, 中文). */
function L3(o){ return (o&&(o[lang]||o.en))||""; }
var ALL_CLAUSES=null;
function allClauses(){
  if(ALL_CLAUSES) return ALL_CLAUSES;
  var out=[];
  LESSONS.forEach(function(L,li){
    if(!visibleLesson(li)) return;
    L.b.forEach(function(b){
      if(b[0]!=="s") return;
      b[1].forEach(function(row){
        var parts=String(row[1]||"").split(/(?<=[。！？?!；;])/)
          .filter(function(p){return p.trim()});
        /* Jyutping lines end sentences with "." as well; do not split
           abbreviations/decimals (L.¹A.¹, 3.5). */
        var jyutParts=String(row[2]||"")
          .split(/(?<=[。！？?!；;])|(?<=\.)(?![0-9¹²³⁴⁵⁶])/)
          .filter(function(p){return p.trim()});
        parts.forEach(function(p,pi){
          var c=p.replace(/\s+/g,"").trim();
          if(c.length<3) return;
          if(/[A-Za-z0-9()（）\/=「」『』《》*…]/.test(c)) return;
          var jyut="";
          if(jyutParts.length===parts.length) jyut=(jyutParts[pi]||"").trim();
          out.push({lesson:li,speaker:row[0]||"",text:c,jyut:jyut});
        });
      });
    });
  });
  ALL_CLAUSES=out; return out;
}
function scopePred(scope){
  if(scope==="lesson") return function(li){ return li===gameLesson; };
  if(scope==="level") return lessonAtLevel;
  return function(){ return true; };
}
/* Try the chosen lesson, then the level, then everything, until enough
   real examples are available. */
function scopedQuestions(build,min,kind){
  var scopes=gameLesson>-1?["lesson","level","all"]:(gameLevel==="all"?["all"]:["level","all"]);
  for(var i=0;i<scopes.length;i++){
    var base=scopePred(scopes[i]);
    if(gameCefr){
      var withCefr=function(li){
        return base(li)&&cefrForGameLesson(kind,li)===gameCefr;
      };
      var qsC=build(withCefr);
      if(qsC.length>=min) return {qs:qsC,widened:i>0};
      if(i<scopes.length-1) continue;
      /* Not enough at this CEFR level: widen beyond it, and say so. */
      var qsW=build(base);
      return {qs:qsW,widened:true};
    }
    var qs=build(base);
    if(qs.length>=min||i===scopes.length-1) return {qs:qs,widened:i>0};
  }
  return {qs:[],widened:false};
}
function pickBalanced(pool,keyFn,n){
  var groups={},order=[];
  shuffle(pool).forEach(function(q){
    var k=keyFn(q);
    if(!groups[k]){ groups[k]=[]; order.push(k); }
    groups[k].push(q);
  });
  var out=[],round=0;
  while(out.length<n){
    var added=false;
    shuffle(order).forEach(function(k){
      if(out.length<n&&groups[k][round]){ out.push(groups[k][round]); added=true; }
    });
    if(!added) break;
    round++;
  }
  return shuffle(out);
}
function blankPrompt(text,idx,len){
  return '<div class="qprompt zh">'+esc(text.slice(0,idx))
    +'<span class="blank">＿</span>'+esc(text.slice(idx+(len||1)))+"</div>";
}
function sourceNote(li){
  return '<p class="qsource">'+esc(t("fromLesson",{x:lessonShort(li)+" · "+LESSONS[li].t}))+"</p>";
}

/* ---- Final particles ---- */
var PARTICLES={
  "呀":{variants:["呀","啊"],base:"aa",jyut:"aa³",
    hint:{en:"softens the question, friendly tone",fr:"adoucit la question, ton amical",zh:"令問題柔和啲，語氣友善"},
    explain:{en:"呀 (aa³) softens a question or statement and makes it sound friendly. 啊 (aa³) is a variant spelling: aa³, or aa⁴ in checking/surprised questions in these lessons.",fr:"呀 (aa³) adoucit une question ou une phrase et la rend amicale. 啊 (aa³) est une variante graphique : aa³, ou aa⁴ dans les questions de vérification/étonnement de ces leçons.",zh:"呀（aa³）令問題或者句子柔和啲，聽落友善。啊（aa³）係另一種寫法：aa³，喺呢啲課嘅核實／驚訝問題入面讀 aa⁴。"}},
  "啦":{variants:["啦","喇"],base:"laa",jyut:"laa¹",
    hint:{en:"a change of situation, or urging someone",fr:"un changement de situation, ou une incitation",zh:"情況有變，或者催促對方"},
    explain:{en:"The tone tells them apart: 啦 (laa¹) urges or suggests (“come on, let's…”); 喇 (laa³) marks a change of situation (“now…”, “already…”). In a question, 啦 can be laa⁴, checking that something has changed.",fr:"Le ton les distingue : 啦 (laa¹) incite ou suggère (« allez, on… ») ; 喇 (laa³) marque un changement de situation (« maintenant… », « déjà… »). En question, 啦 peut se lire laa⁴ pour vérifier un changement.",zh:"靠聲調分：啦（laa¹）催促或者提議（「嚟啦」lai⁴ laa¹）；喇（laa³）表示情況有變（「而家……」ji⁴ gaa¹……、「已經……」ji⁵ ging¹……）。問句入面啦（laa¹）可以讀 laa⁴，核實情況係咪變咗。"}},
  "呢":{variants:["呢"],base:"ne",jyut:"ne¹",
    hint:{en:"“how about…?” — bouncing the question back",fr:"« et… ? » — on renvoie la question",zh:"「……呢？」將問題拋返畀對方"},
    explain:{en:"呢 (ne¹) at the end means “how about…?” — it bounces the same question back to the other person.",fr:"呢 (ne¹) en fin de phrase veut dire « et… ? » — on renvoie la même question à l'autre personne.",zh:"句末嘅呢（ne¹）意思係「咁……呢？」gam² … ne¹?，將同一條問題拋返畀對方。"}},
  "㗎":{variants:["㗎"],base:"gaa",jyut:"gaa³",
    hint:{en:"asking for confirmation: “is it…? really?”",fr:"demande de confirmation : « c'est vrai ? »",zh:"求確認：「係唔係呀？真係？」"},
    explain:{en:"㗎 is gaa³ in statements and wh-questions (emphasis: “that's how it is”, “when exactly…?”), and gaa⁴ in yes/no questions seeking confirmation (“is it really…?”).",fr:"㗎 se lit gaa³ dans les affirmations et les questions en wh- (emphase : « c'est comme ça », « quand exactement… ? »), et gaa⁴ dans les questions oui/non de confirmation (« c'est vraiment… ? »).",zh:"㗎喺陳述句同 wh- 問句讀 gaa³（強調：「就係咁㗎」「究竟幾時……？」），喺是非確認問句讀 gaa⁴（「真係……？」）。"}},
  "咩":{variants:["咩"],base:"me",jyut:"me¹",
    hint:{en:"“what?” or surprised “really?!”",fr:"« quoi ? » ou « vraiment ?! » étonné",zh:"「咩？」或者驚訝嘅「真係咩？！」"},
    explain:{en:"咩 (me¹) means “what” (姓咩? sing³ me¹? = what's the surname?) and, at the end of a yes/no question, adds surprise: “really?!”.",fr:"咩 (me¹) veut dire « quoi » (姓咩? sing³ me¹? = quel est le nom de famille ?) et, en fin de question oui/non, ajoute l'étonnement : « vraiment ?! ».",zh:"咩（me¹）解「乜嘢」mat¹ je⁵（姓咩？sing³ me¹?），放喺是非問句句末就加驚訝：「真係咩？！」zan¹ hai⁶ me¹?!。"}},
  "囉":{variants:["囉","咯"],base:"lo",jyut:"lo³",
    hint:{en:"“that's how it is” — stating the obvious",fr:"« c'est comme ça » — évidence",zh:"「就係咁囉」講緊理所當然嘅事"},
    explain:{en:"囉 (lo³ in these lessons) presents something as obvious or settled: “that's just how it is”. 咯 (lo³) is a variant spelling.",fr:"囉 (lo³ dans ces leçons) présente quelque chose comme évident ou réglé : « c'est comme ça ». 咯 (lo³) est une variante graphique.",zh:"囉（喺呢啲課讀 lo³）表示件事理所當然、已經定咗：「就係咁囉」zau⁶ hai⁶ gam³ lo³。咯（lo³）係另一種寫法。"}},
  "嘛":{variants:["嘛"],base:"maa",jyut:"maa³",
    hint:{en:"“as you know / obviously”",fr:"« comme tu sais / évidemment »",zh:"「你知㗎啦／梗係啦」"},
    explain:{en:"嘛 (maa³) appeals to what both speakers already know: “as you know…”, “obviously…”.",fr:"嘛 (maa³) fait appel à ce que les deux savent déjà : « comme tu sais… », « évidemment… ».",zh:"嘛（maa³）講緊大家都知嘅事：「你知㗎啦……」nei⁵ zi¹ gaa³ laa¹……、「梗係……」gang² hai⁶……。"}},
  "喎":{variants:["喎"],base:"wo",jyut:"wo³",
    hint:{en:"reporting what someone said, or surprise",fr:"rapporte des propos, ou étonnement",zh:"轉述別人講嘅嘢，或者表示驚訝"},
    explain:{en:"喎 (wo³) reports what someone else said, or shows surprise at new information.",fr:"喎 (wo³) rapporte les propos de quelqu'un d'autre, ou marque l'étonnement devant une info nouvelle.",zh:"喎（wo³）用嚟轉述別人講嘅嘢，或者對新消息表示驚訝。"}},
  "啩":{variants:["啩"],base:"gwaa",jyut:"gwaa³",
    hint:{en:"“probably… I guess”",fr:"« probablement… je suppose »",zh:"「大概……啩」估計"},
    explain:{en:"啩 (gwaa³) softens a guess: “probably…”, “I suppose…”.",fr:"啩 (gwaa³) adoucit une supposition : « probablement… », « je suppose… ».",zh:"啩（gwaa³）令估計柔和啲：「大概……啩」daai⁶ koi³ … gwaa³。"}}
};
function particleGroup(ch){
  for(var k in PARTICLES) if(PARTICLES[k].variants.indexOf(ch)>-1) return k;
  return null;
}
var TONE_SUP={"1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶"};
/* Final jyutping syllable of a clause, e.g. {base:"aa",jyut:"aa⁴"}. */
function finalJyutSyllable(jyut){
  var m=String(jyut||"").match(/([A-Za-z]+)\s*([¹²³⁴⁵⁶0-9])\s*[。？！?!；;.]?\s*$/);
  if(!m) return null;
  var tone=m[2];
  for(var d in TONE_SUP) if(TONE_SUP[d]===tone) tone=d;
  return {base:m[1].toLowerCase(),jyut:m[1].toLowerCase()+(TONE_SUP[tone]||tone)};
}
/* The jyutping (with tone) of a particle in THIS sentence context.
   The correct answer always uses the tone of the source replica when
   its jyutping is aligned; distractors get the tone they would carry
   in a sentence of this type:
   呀 aa³ · 啊 aa³/aa⁴ (checking questions) · 啦 laa¹ urging/suggestion,
   laa³ "enough/settled", laa⁴ question checking a change · 喇 laa³
   change of situation · 呢 ne¹ · 㗎 gaa³ statement/wh-question,
   gaa⁴ yes-no confirmation · 咩 me¹ · 囉 lo³ · 嘛 maa³ · 喎 wo³ · 啩 gwaa³. */
function particleJyut(group,stem,punct,sourceFinal){
  if(sourceFinal&&PARTICLES[group]&&sourceFinal.base===PARTICLES[group].base)
    return sourceFinal.jyut;
  var isQ=/[？?]/.test(punct||"");
  if(group==="呀") return "aa³";
  if(group==="啦"){
    if(isQ) return "laa⁴";
    if(/(夠|就得|得)$/.test(stem||"")) return "laa³";
    return "laa¹";
  }
  if(group==="呢") return "ne¹";
  if(group==="㗎"){
    if(isQ&&!/(點|幾時|邊|乜|咩|幾多|邊個|邊度)/.test(stem||"")) return "gaa⁴";
    return "gaa³";
  }
  if(group==="咩") return "me¹";
  if(group==="囉") return "lo³";
  if(group==="嘛") return "maa³";
  if(group==="喎") return "wo³";
  if(group==="啩") return "gwaa³";
  return PARTICLES[group]?PARTICLES[group].jyut:"";
}
function blankJyutParticle(jyut){
  /* Hide the final syllable (the particle) in the jyutping line. */
  return String(jyut||"").replace(/[A-Za-z]+\s*[¹²³⁴⁵⁶0-9](\s*[。？！?!；;.])?\s*$/,"＿$1");
}
function buildParticleQuestions(inScope){
  var seen={},pool=[];
  allClauses().forEach(function(c){
    if(!inScope(c.lesson)||c.text.length>26) return;
    var m=c.text.match(/^(.{2,}?)([呀啊啦喇呢㗎咩囉咯嘛喎啩])([。？！?!])$/);
    if(!m||seen[c.text]) return;
    var group=particleGroup(m[2]); if(!group) return;
    /* 哈囉 is "hello", not a final particle. */
    if(m[2]==="囉"&&/哈$/.test(m[1])) return;
    /* If the clause jyutping does not end with this particle's syllable,
       the jyutping belongs to another sentence (misaligned source):
       skip the question rather than teach a wrong tone. */
    var sourceFinal=c.jyut?finalJyutSyllable(c.jyut):null;
    if(c.jyut&&(!sourceFinal||sourceFinal.base!==PARTICLES[group].base)) return;
    seen[c.text]=1;
    var stem=m[1], punct=m[3], isQ=/[？?]/.test(punct);
    var correctJyut=particleJyut(group,stem,punct,sourceFinal);
    var distractors=(isQ?["呀","呢","㗎","咩","嘛"]:["啦","囉","嘛","喎","呀"])
      .filter(function(p){ return p!==group; });
    var options=shuffle([{label:m[2],ok:true,zh:true,sub:correctJyut,
        sayText:stem+m[2]+punct}]
      .concat(shuffle(distractors).slice(0,3).map(function(p){
        return {label:p,ok:false,zh:true,
          sub:particleJyut(p,stem,punct,null),
          sayText:stem+p+punct};
      })));
    /* Hint follows the tone actually used in this replica. */
    var hint=PARTICLES[group].hint;
    if(group==="啦")
      hint=correctJyut==="laa¹"
        ? {en:"urging or suggesting: “come on…”",fr:"incitation ou suggestion : « allez… »",zh:"催促或者提議：「嚟啦」"}
        : correctJyut==="laa⁴"
        ? {en:"checking that something has changed",fr:"vérifier qu'une situation a changé",zh:"核實情況係咪變咗"}
        : {en:"a change of situation: “now… / already…”",fr:"un changement de situation : « maintenant… / déjà… »",zh:"情況有變：「而家……／已經……」"};
    else if(group==="㗎")
      hint=correctJyut==="gaa⁴"
        ? {en:"asking for confirmation: “is it really…?”",fr:"demande de confirmation : « c'est vraiment… ? »",zh:"求確認：「真係……？」"}
        : {en:"emphasis: “that's how it is / when exactly…?”",fr:"emphase : « c'est comme ça / quand exactement… ? »",zh:"強調：「就係咁㗎／究竟幾時……？」"};
    else if(group==="呀"&&correctJyut==="aa⁴")
      hint={en:"checking, a little surprised",fr:"vérification, un peu étonné",zh:"核實，帶少少驚訝"};
    var toneNote=L3({en:"In this line: "+m[2]+" is pronounced "+correctJyut+".",
      fr:"Dans cette réplique : "+m[2]+" se prononce "+correctJyut+".",
      zh:"喺呢句入面："+m[2]+" 讀 "+correctJyut+"。"});
    pool.push({group:group,lesson:c.lesson,srsKey:"g:particle:"+group,
      promptHTML:blankPrompt(c.text,c.text.length-2,1)
        +(c.jyut?'<p class="qjyut">'+esc(blankJyutParticle(c.jyut))+"</p>":"")
        +'<p class="qhint">💡 '+esc(L3(hint))+"</p>",
      ask:t("qParticle"),options:options,
      explainHTML:"<p>"+esc(L3(PARTICLES[group].explain))+"</p>"
        +"<p>"+esc(toneNote)+"</p>"
        +'<p class="qfull zh">'+esc(c.text)+"</p>"
        +(c.jyut?'<p class="qjyut">'+esc(c.jyut)+"</p>":"")
        +sourceNote(c.lesson),
      /* Before answering, the sentence is heard without its particle
         so the audio does not give the answer away. */
      promptSpeakText:stem+punct,
      speakText:c.text});
  });
  return pickBalanced(pool,function(q){return q.group},10);
}

/* ---- Classifiers ---- */
var CLASSIFIER_INFO={
  "個":{jyut:"go³",use:{en:"the general classifier — people and most things",fr:"le classificateur général — personnes et la plupart des choses",zh:"通用量詞——人同大部分嘢"}},
  "枝":{jyut:"zi¹",use:{en:"long, thin objects: pens, sticks",fr:"objets longs et fins : stylos, bâtons",zh:"長而幼嘅嘢：筆、棍"}},
  "張":{jyut:"zoeng¹",use:{en:"flat things: paper, photos, tables, beds",fr:"choses plates : papier, photos, tables, lits",zh:"扁平嘅嘢：紙、相、枱、床"}},
  "幅":{jyut:"fuk¹",use:{en:"large flat sheets: paintings, banners",fr:"grandes surfaces plates : tableaux, banderoles",zh:"大幅扁平嘅嘢：畫、橫額"}},
  "款":{jyut:"fun²",use:{en:"types or models: dishes, styles",fr:"types ou modèles : plats, styles",zh:"款式：餸菜、款式"}},
  "間":{jyut:"gaan¹",use:{en:"houses, shops, rooms, companies",fr:"maisons, boutiques, pièces, entreprises",zh:"屋、舖頭、房、公司"}},
  "部":{jyut:"bou⁶",use:{en:"machines and vehicles: cars, phones, TV",fr:"machines et véhicules : voitures, téléphones, télé",zh:"機器同車輛：車、電話、電視"}},
  "壺":{jyut:"wu⁶",use:{en:"a pot of: tea, wine",fr:"un pot de : thé, vin",zh:"一壺：茶、酒"}},
  "杯":{jyut:"bui¹",use:{en:"a cup or glass of drink",fr:"une tasse ou un verre de boisson",zh:"一杯飲品"}},
  "件":{jyut:"gin⁶",use:{en:"clothes and matters/things",fr:"vêtements et affaires/choses",zh:"衫同事情"}},
  "條":{jyut:"tiu⁴",use:{en:"long, narrow things: roads, fish, trousers",fr:"choses longues et étroites : routes, poissons, pantalons",zh:"長條形嘅嘢：路、魚、褲"}},
  "隻":{jyut:"zek³",use:{en:"one of a pair, and many animals",fr:"un élément d'une paire, et beaucoup d'animaux",zh:"一對入面嘅一隻，同好多動物"}},
  "對":{jyut:"deoi³",use:{en:"a pair of: shoes, chopsticks",fr:"une paire de : chaussures, baguettes",zh:"一對：鞋、筷子"}},
  "封":{jyut:"fung¹",use:{en:"letters",fr:"lettres (courrier)",zh:"信件"}},
  "盒":{jyut:"hap⁶",use:{en:"boxes of something",fr:"boîtes de quelque chose",zh:"一盒嘢"}},
  "份":{jyut:"fan⁶",use:{en:"portions, servings, gifts",fr:"portions, parts, cadeaux",zh:"一份：食物、禮物"}},
  "齣":{jyut:"ceot¹",use:{en:"films, plays, operas",fr:"films, pièces, opéras",zh:"戲：電影、話劇"}},
  "首":{jyut:"sau²",use:{en:"songs and poems",fr:"chansons et poèmes",zh:"歌同詩"}},
  "套":{jyut:"tou³",use:{en:"sets: a suit, a set of books",fr:"ensembles : un costume, une série de livres",zh:"一套：西裝、書"}},
  "樽":{jyut:"zeon¹",use:{en:"bottles and jars",fr:"bouteilles et bocaux",zh:"樽裝嘢"}},
  "盞":{jyut:"zaan²",use:{en:"lamps",fr:"lampes",zh:"燈"}},
  "種":{jyut:"zung²",use:{en:"kinds or types of things",fr:"sortes ou types de choses",zh:"種類"}}
};
var CLS_CONFUSE={"幅":["張"],"張":["幅"],"款":["種"],"種":["款"],"件":["套"],"套":["件"],"杯":["壺","樽"],"壺":["杯"],"樽":["杯"]};
var NOUN_MAP=null;
function nounMap(){
  if(NOUN_MAP) return NOUN_MAP;
  NOUN_MAP={};
  ENTRIES.forEach(function(e){
    if(e.cats.indexOf("NOUNS")>-1&&/^[\u4e00-\u9fff]{1,3}$/.test(e.chars)) NOUN_MAP[e.chars]=e;
  });
  return NOUN_MAP;
}
function classifierMatches(text){
  var nouns=nounMap(),out=[],re=/([呢嗰一兩二三四五六七八九十幾每])([個枝張幅款間部壺杯件條隻對封盒份齣首套樽盞種])([\u4e00-\u9fff]{1,3})/g,m;
  while((m=re.exec(text))){
    var noun=null;
    for(var len=3;len>=1;len--){
      var cand=m[3].slice(0,len);
      if(nouns[cand]){ noun=cand; break; }
    }
    if(noun) out.push({det:m[1],cls:m[2],noun:noun,idx:m.index+1,nounEntry:nouns[noun]});
  }
  return out;
}
function buildClassifierQuestions(inScope){
  var seen={},pool=[];
  allClauses().forEach(function(c){
    if(!inScope(c.lesson)||c.text.length>28) return;
    classifierMatches(c.text).forEach(function(hit){
      var key=hit.det+hit.cls+hit.noun;
      if(seen[key]) return; seen[key]=1;
      var banned=(CLS_CONFUSE[hit.cls]||[]).concat(hit.cls==="個"?[]:["個"]);
      var distractors=shuffle(Object.keys(CLASSIFIER_INFO).filter(function(k){
        return k!==hit.cls&&banned.indexOf(k)<0;
      })).slice(0,3);
      var options=shuffle([hit.cls].concat(distractors))
        .map(function(k){ return {label:k,ok:k===hit.cls,zh:true,
          sub:CLASSIFIER_INFO[k].jyut,sayLabel:"listenWith",
          sayText:c.text.slice(0,hit.idx)+k+c.text.slice(hit.idx+1)}; });
      var gloss=(hit.nounEntry.trads[0]||"").split(/[;·\/]/)[0].trim();
      pool.push({cls:hit.cls,lesson:c.lesson,srsKey:"g:classifier:"+hit.cls,
        promptHTML:blankPrompt(c.text,hit.idx,1)
          +'<p class="qhint">💡 <span class="zh">'+esc(hit.noun)+"</span>"
          +(gloss?' = <span data-tr="'+esc(gloss)+'">'+esc(gloss)+"</span>":"")+"</p>",
        ask:t("qClassifier"),options:options,
        explainHTML:"<p><b class=\"zh\">"+esc(hit.cls)+"</b> ("+esc(CLASSIFIER_INFO[hit.cls].jyut)+") — "
          +esc(L3(CLASSIFIER_INFO[hit.cls].use))+".</p>"
          +'<p class="qfull zh">'+esc(c.text)+"</p>"+sourceNote(c.lesson),
        /* Heard without its classifier first, then with each choice,
           so the audio never gives the answer away. */
        promptSpeakText:c.text.slice(0,hit.idx)+c.text.slice(hit.idx+1),
        promptSpeakLabel:"listenBlank",
        speakText:c.text});
    });
  });
  return pickBalanced(pool,function(q){return q.cls},10);
}

/* ---- Aspect markers ---- */
var ASPECT_INFO={
  "咗":{jyut:"zo²",
    hint:{en:"the action is completed",fr:"l'action est accomplie",zh:"動作已經完成"},
    explain:{en:"Verb + 咗 (zo²) marks a completed action: 去咗 = went / has gone.",fr:"Verbe + 咗 (zo²) marque une action accomplie : 去咗 = est allé.",zh:"動詞＋咗（zo²）表示動作完成：去咗＝已經去咗。"}},
  "緊":{jyut:"gan²",
    hint:{en:"the action is in progress right now",fr:"l'action est en cours, maintenant",zh:"動作而家進行緊"},
    explain:{en:"Verb + 緊 (gan²) is the progressive: 讀緊 = is reading (right now).",fr:"Verbe + 緊 (gan²) est le progressif : 讀緊 = est en train de lire.",zh:"動詞＋緊（gan²）係進行式：讀緊＝而家讀緊。"}},
  "過":{jyut:"gwo³",
    hint:{en:"a past experience: “have …-ed before”",fr:"une expérience passée : « avoir déjà… »",zh:"過去經驗：「曾經……過」"},
    explain:{en:"Verb + 過 (gwo³) talks about experience: 去過 = have been (there) before.",fr:"Verbe + 過 (gwo³) parle d'expérience : 去過 = y être déjà allé.",zh:"動詞＋過（gwo³）講經驗：去過＝以前去過。"}},
  "完":{jyut:"jyun⁴",
    hint:{en:"finished doing it, done and dusted",fr:"fini de le faire, terminé",zh:"做完、搞掂"},
    explain:{en:"Verb + 完 (jyun⁴) means finished doing: 食完 = finished eating.",fr:"Verbe + 完 (jyun⁴) veut dire fini de faire : 食完 = fini de manger.",zh:"動詞＋完（jyun⁴）表示做完：食完＝食完咗。"}}
};
var VERB_CHARS=null;
function verbChars(){
  if(VERB_CHARS) return VERB_CHARS;
  VERB_CHARS={};
  ENTRIES.forEach(function(e){
    if(e.cats.indexOf("VERBS")>-1&&/^[\u4e00-\u9fff]$/.test(e.chars)) VERB_CHARS[e.chars]=1;
  });
  "去食睇讀寫聽講買賣做學教等住瞓飲玩行坐病嚟返出入開關打唱跳游跑畫煮洗換著戴掛泊探送畀俾搬掛".split("")
    .forEach(function(ch){ VERB_CHARS[ch]=1; });
  return VERB_CHARS;
}
function buildAspectQuestions(inScope){
  var verbs=verbChars(),seen={},pool=[];
  allClauses().forEach(function(c){
    if(!inScope(c.lesson)||c.text.length>28) return;
    for(var i=1;i<c.text.length;i++){
      var marker=c.text[i];
      if(!ASPECT_INFO[marker]) continue;
      var prev=c.text[i-1],next=c.text[i+1]||"";
      if(!verbs[prev]) continue;
      if(marker==="咗"&&(prev==="為"||prev==="除")) continue;
      if(marker==="過"&&"經不超好多貴平快慢高矮大細".indexOf(prev)>-1) continue;
      if(marker==="完"&&next==="全") continue;
      if(marker==="緊"&&next==="要") continue;
      var key=c.text+"@"+i;
      if(seen[key]) continue; seen[key]=1;
      var options=shuffle(Object.keys(ASPECT_INFO))
        .map(function(k){ return {label:k,ok:k===marker,zh:true,
          sub:ASPECT_INFO[k].jyut,sayLabel:"listenWith",
          sayText:c.text.slice(0,i)+k+c.text.slice(i+1)}; });
      pool.push({marker:marker,lesson:c.lesson,srsKey:"g:aspect:"+marker,
        promptHTML:blankPrompt(c.text,i,1)
          +'<p class="qhint">💡 '+esc(L3(ASPECT_INFO[marker].hint))+"</p>",
        ask:t("qAspect"),options:options,
        explainHTML:"<p>"+esc(L3(ASPECT_INFO[marker].explain))+"</p>"
          +'<p class="qfull zh">'+esc(c.text)+"</p>"+sourceNote(c.lesson),
        promptSpeakText:c.text.slice(0,i)+c.text.slice(i+1),
        promptSpeakLabel:"listenBlank",
        speakText:c.text});
      break; /* one question per clause */
    }
  });
  return pickBalanced(pool,function(q){return q.marker},10);
}

/* ---- Grammar patterns ---- */
var PATTERNS=[
  {p:"{Verb}咗",jyut:"… zo²",key:"咗",m:{en:"completed action (went, ate…)",fr:"action accomplie (est allé, a mangé…)",zh:"動作完成（去咗、食咗……）"}},
  {p:"{Verb}緊",jyut:"… gan²",key:"緊",m:{en:"action in progress (is reading…)",fr:"action en cours (est en train de lire…)",zh:"動作進行緊（讀緊……）"}},
  {p:"{Verb}過",jyut:"… gwo³",key:"過",m:{en:"past experience (have been before)",fr:"expérience passée (y être déjà allé)",zh:"過去經驗（去過）"}},
  {p:"{Verb}完",jyut:"… jyun⁴",key:"完",m:{en:"finished doing (finished eating)",fr:"fini de faire (fini de manger)",zh:"做完（食完）"}},
  {p:"未{Verb}",jyut:"mei⁶ …",key:"未",m:{en:"not yet done",fr:"pas encore fait",zh:"未做"}},
  {p:"冇{Verb}",jyut:"mou⁵ …",key:"冇",m:{en:"didn't do it (past negation)",fr:"ne l'a pas fait (négation au passé)",zh:"冇做過（過去否定）"}},
  {p:"{Subject}嘅{Object}",jyut:"… ge³ …",key:"嘅",m:{en:"possessive: X's Y (my book, her friend)",fr:"possessif : le Y de X (mon livre, son amie)",zh:"所有格：X嘅Y（我嘅書、佢嘅朋友）"}},
  {p:"我哋 / 你哋 / 佢哋",jyut:"… dei⁶",key:"哋",m:{en:"哋 makes pronouns plural: we, you (pl.), they",fr:"哋 met les pronoms au pluriel : nous, vous, ils/elles",zh:"哋令代詞變複數：我哋、你哋、佢哋"}},
  {p:"{Adj}嘅{Noun}",jyut:"… ge³ …",key:"嘅",m:{en:"links an adjective to a noun (the red car)",fr:"relie un adjectif à un nom (la voiture rouge)",zh:"連接形容詞同名詞（紅色嘅車）"}},
  {p:"呢{Classifier}{Noun}",jyut:"ni¹ … …",key:"呢",exRe:/呢[個枝張幅款間部壺杯件條隻對封盒份齣首套樽盞種]/,m:{en:"this + noun (this book)",fr:"ce/cette + nom (ce livre)",zh:"呢＋量詞＋名詞（呢本書）"}},
  {p:"嗰{Classifier}{Noun}",jyut:"go² … …",key:"嗰",exRe:/嗰[個枝張幅款間部壺杯件條隻對封盒份齣首套樽盞種]/,m:{en:"that + noun (that book)",fr:"ce…-là + nom (ce livre-là)",zh:"嗰＋量詞＋名詞（嗰本書）"}},
  {p:"幾多",jyut:"gei² do¹",key:"幾多",m:{en:"how many / how much",fr:"combien",zh:"幾多（數量）"}},
  {p:"邊度",jyut:"bin¹ dou⁶",key:"邊度",m:{en:"where",fr:"où",zh:"邊度（邊個地方）"}},
  {p:"邊個",jyut:"bin¹ go³",key:"邊個",m:{en:"who / which one",fr:"qui / lequel",zh:"邊個（邊一位）"}},
  {p:"點解",jyut:"dim² gaai²",key:"點解",m:{en:"why",fr:"pourquoi",zh:"點解（點解會咁）"}},
  {p:"點行",jyut:"dim² haang⁴",key:"點行",m:{en:"how to get there (which way)",fr:"comment y aller (par où)",zh:"點行（點去）"}},
  {p:"得唔得",jyut:"dak¹ m⁴ dak¹",key:"得唔得",m:{en:"is it OK? / can it be done?",fr:"c'est possible ? / d'accord ?",zh:"得唔得（可唔可以）"}},
  {p:"使唔使…呀?",jyut:"sai² m⁴ sai² … aa³",key:"使唔使",m:{en:"do (you) need to…?",fr:"faut-il… ? / as-tu besoin de… ?",zh:"使唔使……呀？（需唔需要）"}},
  {p:"{Adj}過",jyut:"… gwo³",key:"過",exRe:/[大細快慢貴平好多高矮長短熱凍]過/,m:{en:"comparative: more … than",fr:"comparatif : plus … que",zh:"比較級：……過（高過）"}},
  {p:"鍾意…多過…",jyut:"zung¹ ji³ … do¹ gwo³ …",key:"多過",m:{en:"like A more than B",fr:"aimer A plus que B",zh:"鍾意A多過B"}},
  {p:"越嚟越{Adj}",jyut:"jyut⁶ lai⁴ jyut⁶ …",key:"越嚟越",m:{en:"more and more … (getting hotter…)",fr:"de plus en plus… (de plus en plus chaud…)",zh:"越嚟越……（越嚟越熱）"}},
  {p:"{N1}同{N2}一樣{Adj}",jyut:"… tung⁴ … jat¹ joeng⁶ …",key:"一樣",m:{en:"N1 is as … as N2",fr:"N1 est aussi … que N2",zh:"N1同N2一樣……"}},
  {p:"{Event}之後",jyut:"… zi¹ hau⁶",key:"之後",m:{en:"after (the event)",fr:"après (l'événement)",zh:"（件事）之後"}},
  {p:"{Complement}之前",jyut:"… zi¹ cin⁴",key:"之前",m:{en:"before / … ago",fr:"avant / il y a…",zh:"之前／……之前"}},
  {p:"畀{Object}{Receiver}",jyut:"bei² … …",key:"畀",m:{en:"give (something) to (someone)",fr:"donner (quelque chose) à (quelqu'un)",zh:"畀（嘢）（人）"}},
  {p:"如果…(就)…",jyut:"jyu⁴ gwo² … (zau⁶) …",key:"如果",m:{en:"if … then …",fr:"si … alors …",zh:"如果……（就）……"}},
  {p:"因為…，所以…",jyut:"jan¹ wai⁴ …, so² ji⁵ …",key:"因為",m:{en:"because …, therefore …",fr:"parce que…, donc…",zh:"因為……，所以……"}},
  {p:"{Verb}吓",jyut:"… haa⁵",key:"吓",m:{en:"do it a little / briefly (have a look)",fr:"faire un peu / brièvement (jeter un œil)",zh:"做吓（睇吓）"}},
  {p:"唔好{Verb}",jyut:"m⁴ hou² …",key:"唔好",m:{en:"don't …!",fr:"ne … pas !",zh:"唔好……！"}},
  {p:"太{Adj}喇",jyut:"taai³ … laa³",key:"太",exRe:/太.{1,2}喇/,m:{en:"too … (too big, too expensive)",fr:"trop… (trop grand, trop cher)",zh:"太……喇（太大、太貴）"}},
  {p:"{Adj}啲",jyut:"… di¹",key:"啲",exRe:/[大細快慢貴平好多高矮長短熱凍]啲/,m:{en:"a bit more … / …-er",fr:"un peu plus… / plus…",zh:"……啲（大啲、快啲）"}},
  {p:"兩{Classifier}{Noun}",jyut:"loeng⁵ … …",key:"兩",exRe:/兩[個枝張幅款間部壺杯件條隻對封盒份齣首套樽盞種]/,m:{en:"two + noun — 兩 (not 二) before a classifier",fr:"deux + nom — 兩 (pas 二) devant un classificateur",zh:"兩＋量詞＋名詞（唔用二）"}},
  {p:"{Verb}得{Adj}",jyut:"… dak¹ …",key:"得",exRe:/得[好快慢]/,m:{en:"does it in an … way (speaks well)",fr:"le fait de manière… (parle bien)",zh:"做得……（講得好）"}},
  {p:"一…就…",jyut:"jat¹ … zau⁶ …",key:"就",exRe:/一.{1,6}就/,m:{en:"once … then … / as soon as",fr:"dès que… alors…",zh:"一……就……"}}
];
function patternExample(pat,inScope){
  var found=null;
  allClauses().some(function(c){
    if(inScope(c.lesson)&&c.text.length<=30&&(pat.exRe?pat.exRe.test(c.text):c.text.indexOf(pat.key)>-1)){ found=c; return true; }
    return false;
  });
  return found;
}
function buildPatternQuestions(inScope){
  var usable=PATTERNS.filter(function(pat){ return patternExample(pat,inScope); });
  return shuffle(usable).slice(0,10).map(function(pat,idx){
    var ex=patternExample(pat,inScope);
    var others=shuffle(PATTERNS.filter(function(p){ return p!==pat; })).slice(0,3);
    var reverse=idx%2===1;
    var options=shuffle([pat].concat(others)).map(function(p){
      /* Reverse round: each pattern choice can be heard (its key word)
         with its jyutping shown; the example sentence stays hidden
         until the answer, so it cannot give the pattern away. */
      return reverse?{label:p.p,ok:p===pat,zh:true,sub:p.jyut,
          sayLabel:"listenWith",sayText:p.key}
        :{label:L3(p.m),ok:p===pat};
    });
    return {lesson:ex?ex.lesson:-1,srsKey:"g:pattern:"+pat.p,
      promptHTML:'<div class="qprompt'+(reverse?"":" zh")+'">'
        +esc(reverse?L3(pat.m):pat.p)+"</div>"
        +(reverse?"":'<p class="qhint">'+esc(pat.jyut)+"</p>"),
      ask:reverse?t("qPatternRev"):t("qPattern"),options:options,
      explainHTML:"<p><b class=\"zh\">"+esc(pat.p)+"</b> ("+esc(pat.jyut)+") = "+esc(L3(pat.m))+".</p>"
        +(ex?'<p class="qsource">'+esc(t("exampleLabel"))+'</p><p class="qfull zh">'+esc(ex.text)+"</p>"
          +sourceNote(ex.lesson):""),
      /* Forward round: hear the pattern inside a real example sentence
         before choosing its meaning. */
      promptSpeakText:(!reverse&&ex)?ex.text:"",
      promptSpeakLabel:"listenExample",
      speakText:ex?ex.text:""};
  });
}

/* ---- Sentence builder ---- */
var SEG_DICT=null;
function segDict(){
  if(SEG_DICT) return SEG_DICT;
  SEG_DICT={};
  ENTRIES.forEach(function(e){
    if(/^[\u4e00-\u9fff]{2,4}$/.test(e.chars)) SEG_DICT[e.chars]=e;
  });
  ["我哋","你哋","佢哋","邊度","幾多","點解","唔係","係唔係","得唔得","之後","之前","一樣",
   "越嚟越","多過","鍾意","唔該","多謝","冇問題","點樣","幾時","邊個","乜嘢","使唔使","好唔好"]
    .forEach(function(w){ if(!SEG_DICT[w]) SEG_DICT[w]=GLOSS[normChars(w)]||null; });
  return SEG_DICT;
}
function segmentClause(text){
  var dict=segDict(),chunks=[],i=0;
  while(i<text.length){
    var found=null;
    for(var len=Math.min(4,text.length-i);len>=2;len--){
      var sub=text.slice(i,i+len);
      if(sub in dict){ found=sub; break; }
    }
    if(found){ chunks.push(found); i+=found.length; }
    else { chunks.push(text[i]); i++; }
  }
  return chunks;
}
function buildBuilderQuestions(inScope){
  var seen={},pool=[];
  allClauses().forEach(function(c){
    if(!inScope(c.lesson)) return;
    var m=c.text.match(/^([\u4e00-\u9fff]{5,13})([。？！?!])$/);
    if(!m||seen[m[1]]) return;
    var chunks=segmentClause(m[1]);
    if(chunks.length<4||chunks.length>7) return;
    if(chunks.filter(function(x){return x.length>=2}).length<2) return;
    seen[m[1]]=1;
    pool.push({lesson:c.lesson,body:m[1],punct:m[2],chunks:chunks,speaker:c.speaker||"",jyut:c.jyut||"",
      srsKey:"g:builder:"+m[1]});
  });
  return shuffle(pool).slice(0,5);
}

/* ---- Spot the error ---- */
var ERROR_EXPLAIN={
  detCls:{en:"The demonstrative comes first: 呢/嗰 + classifier + noun (呢個…, 嗰部…).",fr:"Le démonstratif vient d'abord : 呢/嗰 + classificateur + nom (呢個…, 嗰部…).",zh:"指示詞行先：呢/嗰＋量詞＋名詞（呢個……、嗰部……）。"},
  clsNoun:{en:"The classifier comes before the noun: number + classifier + noun (一枝筆).",fr:"Le classificateur vient avant le nom : nombre + classificateur + nom (一枝筆).",zh:"量詞喺名詞前面：數字＋量詞＋名詞（一枝筆）。"},
  aspectPos:{en:"Aspect markers 咗/緊 follow the verb, they never come before it.",fr:"Les marqueurs d'aspect 咗/緊 suivent le verbe, jamais avant.",zh:"體標記咗/緊跟喺動詞後面，唔會放喺前面。"},
  deiGe:{en:"哋 (plural) comes before 嘅 (possessive): 我哋嘅 = our.",fr:"哋 (pluriel) vient avant 嘅 (possessif) : 我哋嘅 = notre/nos.",zh:"哋（複數）喺嘅（所有格）前面：我哋嘅＝我哋嘅。"},
  questionWord:{en:"Question words keep their order: 邊度 (where), 邊個 (who), 幾多 (how many), 點解 (why).",fr:"Les mots interrogatifs gardent leur ordre : 邊度 (où), 邊個 (qui), 幾多 (combien), 點解 (pourquoi).",zh:"疑問詞次序固定：邊度、邊個、幾多、點解。"},
  finalParticle:{en:"Final particles （呀/啦/呢…) always come at the very end of the sentence.",fr:"Les particules finales （呀/啦/呢…) viennent toujours tout à la fin de la phrase.",zh:"句末助詞（呀/啦/呢……）永遠放喺句子最後。"}
};
function errorMutations(text){
  var out=[],m,i;
  m=text.match(/[呢嗰][個枝張幅款間部壺杯件條隻對封盒份齣首套樽盞種]/);
  if(m) out.push({type:"detCls",i:m.index,j:m.index+1});
  classifierMatches(text).forEach(function(hit){
    out.push({type:"clsNoun",i:hit.idx,j:hit.idx+hit.noun.length,block:hit.noun.length});
  });
  var verbs=verbChars();
  for(i=1;i<text.length;i++){
    if((text[i]==="咗"||text[i]==="緊")&&verbs[text[i-1]]&&text[i-1]!=="為"){
      out.push({type:"aspectPos",i:i-1,j:i}); break;
    }
  }
  i=text.indexOf("哋嘅");
  if(i>-1) out.push({type:"deiGe",i:i,j:i+1});
  m=text.match(/邊度|邊個|幾多|點解/);
  if(m) out.push({type:"questionWord",i:m.index,j:m.index+1});
  m=text.match(/^(.{3,}?)([呀啊啦喇呢㗎咩囉])([。？！?!])$/);
  if(m) out.push({type:"finalParticle",i:text.length-3,j:text.length-2});
  return out;
}
function buildErrorQuestions(inScope){
  var seen={},pool=[];
  allClauses().forEach(function(c){
    if(!inScope(c.lesson)||c.text.length<4||c.text.length>18||seen[c.text]) return;
    var muts=errorMutations(c.text);
    if(!muts.length) return;
    seen[c.text]=1;
    var mut=muts[Math.floor(Math.random()*muts.length)];
    var chars=c.text.split("");
    var bad=[];
    if(mut.block&&mut.block>1){
      var cls=chars[mut.i];
      var noun=chars.slice(mut.i+1,mut.i+1+mut.block);
      chars.splice(mut.i,1+mut.block);
      noun.concat([cls]).forEach(function(ch,k){ chars.splice(mut.i+k,0,ch); });
      for(var k=0;k<=mut.block;k++) bad.push(mut.i+k);
    } else {
      var tmp=chars[mut.i]; chars[mut.i]=chars[mut.j]; chars[mut.j]=tmp;
      bad=[mut.i,mut.j];
    }
    pool.push({lesson:c.lesson,original:c.text,mutated:chars.join(""),bad:bad,type:mut.type,
      srsKey:"g:error:"+c.text});
  });
  return shuffle(pool).slice(0,10);
}

/* ---- Grammar quiz runner (particle / classifier / aspect / pattern) ---- */
function srsOrderQuestions(qs){
  return qs.map(function(q,i){
    return {q:q,i:i,w:srsWeight(q.srsKey||"")*(0.7+Math.random()*0.6)};
  }).sort(function(a,b){ return b.w-a.w||a.i-b.i; })
    .map(function(x){ return x.q; });
}
function startGrammarGame(kind){
  var builders={particle:buildParticleQuestions,classifier:buildClassifierQuestions,
    aspect:buildAspectQuestions,pattern:buildPatternQuestions};
  if(kind==="builder"){
    var b=scopedQuestions(buildBuilderQuestions,5,"builder");
    game={kind:kind,qs:srsOrderQuestions(b.qs),widened:b.widened,idx:0,score:0,combo:0,bestCombo:0,
      total:b.qs.length,marks:[],locked:false,xpEarned:0,attempts:0,placed:[],
      cefrRange:cefrRangeLabel(b.qs.map(function(q){return cefrForLesson(q.lesson)}))};
    queueBackgroundAudio(game.qs.map(function(q){
      return speechPreloadItem(q.body,"",0,q.body);
    }));
    return nextBuilderQuestion();
  }
  if(kind==="error"){
    var e=scopedQuestions(buildErrorQuestions,6,"error");
    game={kind:kind,qs:srsOrderQuestions(e.qs),widened:e.widened,idx:0,score:0,combo:0,bestCombo:0,
      total:e.qs.length,marks:[],locked:false,xpEarned:0,
      cefrRange:cefrRangeLabel(e.qs.map(function(q){return cefrForLesson(q.lesson)}))};
    queueBackgroundAudio(game.qs.map(function(q){
      return speechPreloadItem(q.original,"",0,q.original);
    }));
    return nextErrorQuestion();
  }
  var r=scopedQuestions(builders[kind],6,kind);
  game={kind:kind,qs:srsOrderQuestions(r.qs),widened:r.widened,idx:0,score:0,combo:0,bestCombo:0,
    total:r.qs.length,marks:[],locked:false,xpEarned:0,
    cefrRange:cefrRangeLabel(r.qs.filter(function(q){return q.lesson>-1})
      .map(function(q){
        var l=cefrForLesson(q.lesson);
        return kind==="pattern"?CEFR_LEVELS[Math.min(5,cefrIndex(l)+1)]:l;
      }))};
  queueBackgroundAudio(game.qs.map(function(q){
    return speechPreloadItem(q.speakText,"",0,q.speakText);
  }));
  nextGrammarQuestion();
}
function grammarHeader(g,q){
  var dots="";
  for(var i=0;i<g.total;i++){
    dots+='<i class="'+(i<g.marks.length?(g.marks[i]?"ok":"bad"):i===g.idx?"now":"")+'"></i>';
  }
  var qLevel=q&&q.lesson>-1?cefrForLesson(q.lesson):"";
  if(qLevel&&g.kind==="pattern")
    qLevel=CEFR_LEVELS[Math.min(5,cefrIndex(qLevel)+1)];
  return gameHeaderHTML(cefrBadgeHTML(qLevel||g.cefrRange)
    +(q&&q.srsKey?srsDueBadgeHTML(q.srsKey):"")
    +'<span>'+esc(t("score"))+": "+g.score+"</span>"
      +(g.combo>=2?'<span class="combo">🔥 '+esc(t("combo",{n:g.combo}))+"</span>":""))
    +'<div class="dots" style="margin-top:12px">'+dots+"</div>"
    +(g.widened?'<p class="qwidened">'+esc(t("widenedNote"))+"</p>":"");
}
function grammarScore(g,ok,q){
  g.marks.push(ok);
  if(q&&q.srsKey) srsRecord(q.srsKey,ok);
  if(ok){
    g.combo++; g.bestCombo=Math.max(g.bestCombo,g.combo); g.score++;
    var gain=10+Math.min(20,(g.combo-1)*5); g.xpEarned+=gain; addXP(gain);
    return gain;
  }
  g.combo=0; return 0;
}
function nextGrammarQuestion(){
  var g=game;
  if(g.idx>=g.total) return finishQuiz();
  var q=g.qs[g.idx]; g.locked=false;
  var correctLabel=(q.options.filter(function(o){return o.ok})[0]||{}).label||"";
  $("game-area").innerHTML='<div class="playarea">'+grammarHeader(g,q)
    +'<div class="qstage">'+q.promptHTML
    +(q.promptSpeakText
      ? '<p class="qlisten"><button class="toolbtn alt" data-qsay="'+esc(q.promptSpeakText)
        +'" aria-label="'+esc(t(q.promptSpeakLabel||"listenSentence"))+'">'+icon("sparkles")
        +esc(t(q.promptSpeakLabel||"listenSentence"))+"</button></p>"
      : "")
    +"</div>"
    +'<p class="qask">'+esc(q.ask)+"</p>"
    +'<div class="options">'+q.options.map(function(o,i){
        var main='<button class="option" data-gopt="'+i+'" data-ok="'+(o.ok?1:0)+'">'
          +(o.zh?'<span class="zh">'+esc(o.label)+"</span>":esc(o.label))
          +(o.sub?'<span class="option-jyut">'+esc(o.sub)+"</span>":"")
          +"</button>";
        if(!o.sayText) return main;
        return '<span class="option-wrap">'+main
          +'<button class="option-listen generated-speak" data-qsay="'+esc(o.sayText)
          +'" title="'+esc(t(o.sayLabel||"listenOption"))+'" aria-label="'
          +esc(t(o.sayLabel||"listenOption")+": "+o.label)+'">'+icon("sparkles")+"</button></span>";
      }).join("")+"</div>"
    +'<p class="feedback" id="q-feedback"></p>'
    +'<div class="explain teacher-note-game" id="q-explain" hidden>'
    +lessonIllustrationSmallHTML(q.lesson)
    +'<h4>'+icon("pen")+esc(t("teacherNote"))+'</h4>'
    +'<div id="q-explain-picked"></div>'+q.explainHTML+"</div>"
    +'<div class="nextrow"><button class="btn jade" id="q-next" hidden>'
    +esc(g.idx===g.total-1?t("seeResults"):t("nextQ"))+"</button></div></div>";
  bindGameBack();
  document.querySelectorAll("[data-qsay]").forEach(function(btn){
    btn.addEventListener("click",function(){ speakWord(btn.dataset.qsay); });
  });
  document.querySelectorAll("[data-gopt]").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(g.locked) return; g.locked=true;
      var ok=btn.dataset.ok==="1";
      document.querySelectorAll("[data-gopt]").forEach(function(b){
        b.disabled=true;
        if(b.dataset.ok==="1") b.classList.add("correct");
      });
      if(!ok) btn.classList.add("wrong");
      var gain=grammarScore(g,ok,q),fb=$("q-feedback");
      if(ok){ fb.textContent="✓ "+t("correct")+" +"+gain+" XP"; fb.className="feedback good"; }
      else {
        fb.textContent="✗ "+t("wrong",{a:correctLabel}); fb.className="feedback bad";
        var picked=q.options[+btn.dataset.gopt]||{};
        var pickedEl=$("q-explain-picked");
        if(pickedEl) pickedEl.innerHTML=tnFill("tnGrammarPicked",
          [tnZh(picked.label||"")+(picked.sub?" ("+esc(picked.sub)+")":""),
           tnZh(correctLabel)]);
      }
      $("q-explain").hidden=false;
      if(q.speakText) speakWord(q.speakText);
      $("q-next").hidden=false; $("q-next").focus();
    });
  });
  $("q-next").addEventListener("click",function(){ g.idx++; nextGrammarQuestion(); });
}

/* ---- Sentence builder runner ---- */
function nextBuilderQuestion(){
  var g=game;
  if(g.idx>=g.total) return finishQuiz();
  var q=g.qs[g.idx];
  g.locked=false; g.attempts=0; g.placed=[];
  g.tiles=shuffle(q.chunks.map(function(ch,i){ return {id:i,text:ch}; }));
  if(g.tiles.map(function(x){return x.text}).join("")===q.body&&q.chunks.length>1){
    g.tiles.push(g.tiles.shift());
  }
  var dict=segDict();
  var glosses=shuffle(q.chunks.map(function(ch){
    var e=dict[ch]||GLOSS[normChars(ch)];
    return e&&e.trads.length?(e.trads[0]||"").split(/[;·\/]/)[0].trim():"";
  }).filter(Boolean));
  $("game-area").innerHTML='<div class="playarea">'+grammarHeader(g,q)
    +'<p class="qask" style="margin-top:18px">'+esc(t("builderPrompt"))+"</p>"
    +'<p class="builder-translation" id="builder-translation">'
    +esc(t("builderTranslating"))+"</p>"
    +(glosses.length?'<p class="qhint">💡 '+esc(glosses.join(" · "))+"</p>":"")
    +'<p class="qsource">'+esc(t("yourSentence"))+"</p>"
    +'<div class="answerline zh" id="builder-answer"><span class="answer-empty">'
    +esc(t("tapTiles"))+"</span></div>"
    +'<div class="tiles" id="builder-tiles"></div>'
    +'<p class="feedback" id="q-feedback"></p>'
    +'<div id="q-explain" hidden></div>'
    +'<div class="nextrow"><button class="btn light" id="builder-clear">'+esc(t("clearTiles"))+"</button> "
    +'<button class="btn jade" id="builder-check" disabled>'+esc(t("checkBtn"))+"</button> "
    +'<button class="btn jade" id="q-next" hidden>'
    +esc(g.idx===g.total-1?t("seeResults"):t("nextQ"))+"</button></div>"
    +sourceNote(q.lesson)+"</div>";
  bindGameBack();
  /* The sentence to rebuild is given translated into the interface
     language (same cached teacher translation as the lesson lines). */
  (function(){
    var forLang=lang, idx=g.idx, chars=q.body+q.punct;
    var id="builder:"+q.lesson+":"+q.body;
    var cacheKey=forLang+"|"+id+"|"+chars;
    function show(text){
      if(game!==g||g.idx!==idx||lang!==forLang) return;
      var el=$("builder-translation");
      if(el) el.textContent=text||t("builderTransUnavailable");
    }
    var cached=lineTransCache[cacheKey];
    if(cached&&cached.text){ show(cached.text); return; }
    services.translateSentences(forLang,
      LESSONS[q.lesson].t+" — "+LESSONS[q.lesson].e,
      [{id:id,speaker:q.speaker||"",chars:chars,jyut:q.jyut||"",
        section:"Sentence Builder"}]).then(function(res){
        var item=(res.items||[])[0];
        if(item&&item.ok&&item.text){
          lineTransCache[cacheKey]={text:item.text,note:item.note};
          show(item.text);
        } else show("");
      }).catch(function(){ show(""); });
  })();
  function renderTiles(){
    var ans=$("builder-answer");
    ans.innerHTML=g.placed.length
      ? g.placed.map(function(tile,i){
          return '<button class="tile placed" data-unplace="'+i+'">'+esc(tile.text)+"</button>";
        }).join("")+'<span class="answer-punct">'+esc(q.punct)+"</span>"
      : '<span class="answer-empty">'+esc(t("tapTiles"))+"</span>";
    $("builder-tiles").innerHTML=g.tiles.filter(function(tile){
        return g.placed.indexOf(tile)<0;
      }).map(function(tile){
        var e=dict[tile.text]||GLOSS[normChars(tile.text)];
        return '<button class="tile" data-place="'+tile.id+'">'+esc(tile.text)
          +(e&&e.jyut?'<small>'+esc(e.jyut)+"</small>":"")+"</button>";
      }).join("");
    $("builder-check").disabled=g.placed.length!==q.chunks.length||g.locked;
    document.querySelectorAll("[data-place]").forEach(function(btn){
      btn.addEventListener("click",function(){
        if(g.locked) return;
        var tile=g.tiles.filter(function(x){return x.id===+btn.dataset.place})[0];
        if(tile){ g.placed.push(tile); speakWord(tile.text); renderTiles(); }
      });
    });
    document.querySelectorAll("[data-unplace]").forEach(function(btn){
      btn.addEventListener("click",function(){
        if(g.locked) return;
        g.placed.splice(+btn.dataset.unplace,1); renderTiles();
      });
    });
  }
  renderTiles();
  $("builder-clear").addEventListener("click",function(){
    if(g.locked) return; g.placed=[]; renderTiles();
  });
  $("builder-check").addEventListener("click",function(){
    if(g.locked) return;
    var built=g.placed.map(function(x){return x.text}).join("");
    var fb=$("q-feedback");
    if(built===q.body){
      g.locked=true;
      var gain=grammarScore(g,true,q);
      fb.textContent="✓ "+t("correct")+" +"+gain+" XP"; fb.className="feedback good";
      $("q-explain").innerHTML=lessonIllustrationSmallHTML(q.lesson)
        +teacherNoteHTML('<p class="qfull zh">'+esc(q.body+q.punct)+"</p>");
      $("q-explain").hidden=false;
      speakWord(q.body);
      $("builder-check").hidden=true; $("builder-clear").hidden=true;
      $("q-next").hidden=false; $("q-next").focus();
    } else {
      g.attempts++;
      /* First tile that is out of place, for the teacher's hint. */
      var diffAt=0;
      while(diffAt<q.chunks.length&&g.placed[diffAt]
        &&g.placed[diffAt].text===q.chunks[diffAt]) diffAt++;
      if(g.attempts>=2){
        g.locked=true; grammarScore(g,false,q);
        fb.textContent="✗ "+t("correctOrder"); fb.className="feedback bad";
        var glossLine=q.chunks.map(function(ch){
          var e=dict[ch]||GLOSS[normChars(ch)];
          var gl=e&&e.trads.length?(e.trads[0]||"").split(/[;·\/]/)[0].trim():"";
          return tnZh(ch)+(gl?" = "+tnTrad(gl):"");
        }).join(" · ");
        $("q-explain").innerHTML=lessonIllustrationSmallHTML(q.lesson)
          +teacherNoteHTML(
            tnFill("tnBuilderFinal",
              [tnZh(g.placed.map(function(x){return x.text}).join(" ")),
               tnZh(q.body+q.punct),glossLine])
            +sourceNote(q.lesson));
        $("q-explain").hidden=false;
        speakWord(q.body);
        $("builder-check").hidden=true; $("builder-clear").hidden=true;
        $("q-next").hidden=false; $("q-next").focus();
      } else {
        fb.textContent=t("tryAgain"); fb.className="feedback bad";
        if(g.placed[diffAt]&&q.chunks[diffAt]){
          $("q-explain").innerHTML=teacherNoteHTML(
            tnFill("tnBuilderHint",[String(diffAt+1),
              tnZh(g.placed[diffAt].text),tnZh(q.chunks[diffAt])]));
          $("q-explain").hidden=false;
        }
      }
    }
    renderTiles();
  });
  $("q-next").addEventListener("click",function(){ g.idx++; nextBuilderQuestion(); });
}

/* ---- Spot the error runner ---- */
function nextErrorQuestion(){
  var g=game;
  if(g.idx>=g.total) return finishQuiz();
  var q=g.qs[g.idx]; g.locked=false;
  $("game-area").innerHTML='<div class="playarea">'+grammarHeader(g,q)
    +'<p class="qask" style="margin-top:18px">'+esc(t("qError"))+"</p>"
    +'<div class="charbtns zh">'+q.mutated.split("").map(function(ch,i){
        return '<button class="charbtn" data-char="'+i+'" aria-label="'+esc(ch)+'">'+esc(ch)+"</button>";
      }).join("")+"</div>"
    +'<p class="feedback" id="q-feedback"></p>'
    +'<div class="explain teacher-note-game" id="q-explain" hidden>'
    +lessonIllustrationSmallHTML(q.lesson)
    +'<h4>'+icon("pen")+esc(t("teacherNote"))+'</h4>'
    +'<div id="q-explain-picked"></div>'
    +'<p>'+esc(L3(ERROR_EXPLAIN[q.type]))+"</p>"
    +'<p class="qfull zh">'+esc(q.original)+"</p>"+sourceNote(q.lesson)+"</div>"
    +'<div class="nextrow"><button class="btn jade" id="q-next" hidden>'
    +esc(g.idx===g.total-1?t("seeResults"):t("nextQ"))+"</button></div></div>";
  bindGameBack();
  document.querySelectorAll("[data-char]").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(g.locked) return; g.locked=true;
      var ok=q.bad.indexOf(+btn.dataset.char)>-1;
      document.querySelectorAll("[data-char]").forEach(function(b){
        b.disabled=true;
        if(q.bad.indexOf(+b.dataset.char)>-1) b.classList.add("correct");
      });
      if(!ok) btn.classList.add("wrong");
      var gain=grammarScore(g,ok,q),fb=$("q-feedback");
      if(ok){ fb.textContent="✓ "+t("correct")+" +"+gain+" XP"; fb.className="feedback good"; }
      else {
        fb.textContent="✗ "+t("correctOrder"); fb.className="feedback bad";
        var pickedEl=$("q-explain-picked");
        if(pickedEl) pickedEl.innerHTML=tnFill("tnErrorPicked",
          [tnZh(q.mutated[+btn.dataset.char]||""),
           tnZh(q.bad.map(function(i){ return q.mutated[i]; }).join(""))]);
      }
      $("q-explain").hidden=false;
      speakWord(q.original);
      $("q-next").hidden=false; $("q-next").focus();
    });
  });
  $("q-next").addEventListener("click",function(){ g.idx++; nextErrorQuestion(); });
}

/* ================= My learner space ================= */
function snapshotNow(){
  return {lang:lang,xp:xp,progress:progress,lessonPrefs:lessonPrefs,gameResults:gameResults,srs:srs,learning:learning};
}
function hasProgress(){
  return xp>0||Object.keys(progress.done).length>0||Object.keys(progress.visited).length>0;
}
function applySnapshot(state){
  lang=state.lang||"en";
  xp=state.xp||0;
  progress=state.progress||{done:{},visited:{},linesHeard:{},lastLesson:-1};
  if(!progress.done)progress.done={};
  if(!progress.visited)progress.visited={};
  if(!progress.linesHeard)progress.linesHeard={};
  gameResults=state.gameResults||{};
  srs=state.srs||{};
  learning=state.learning||{marked:{},lists:[]};
  if(!learning.marked)learning.marked={};
  if(!Array.isArray(learning.lists))learning.lists=[];
  vstate.listId="";
  lessonPrefs=Object.assign(
    {speed:1,speedV2:true,chars:true,jyut:true,trad:true,gloss:false,trans:false,lyricsChars:true,lyricsJyut:true,lyricsTrans:true,lyricsVocab:true,lyricsNotes:true,theme:"light",avatar:-1,fontScale:1},
    state.lessonPrefs||{});
  lessonPrefs.theme=validTheme(lessonPrefs.theme);
  lessonPrefs.fontScale=clampFontScale(lessonPrefs.fontScale);
  learner.avatar=typeof lessonPrefs.avatar==="number"?lessonPrefs.avatar:-1;
  if(!lessonPrefs.speedV2){ lessonPrefs.speed=1; lessonPrefs.speedV2=true; }
  currentLesson=-1;
  stopPlayback();
  rerenderForLanguage();
}






function labelInputs(root){
  root.querySelectorAll("label").forEach(function(label){
    var field=label.querySelector("input,select,textarea");
    if(field&&!field.getAttribute("aria-label")){
      var text=(label.childNodes[0]&&label.childNodes[0].textContent||"").trim();
      if(text) field.setAttribute("aria-label",text);
    }
  });
}
/* ================= Reward badges (learner space) =================
   Derived from the learner space's own saved state (lessons done,
   XP, lines heard, game results incl. music/lyrics counters), so
   badges follow the progress. Earned and locked badges are both
   shown, with the progress toward each locked one. */
function badgeDefs(){
  var dc=doneCount(), total=visibleLessons().length;
  var heard=0;
  Object.keys(progress.linesHeard||{}).forEach(function(k){
    heard+=Object.keys(progress.linesHeard[k]||{}).length;
  });
  var kinds=Object.keys(gameResults).filter(function(k){
    return k!=="music"&&k!=="lyrics"&&gameResults[k]&&gameResults[k].plays>0;
  });
  var plays=0,perfect=0;
  kinds.forEach(function(k){
    var r=gameResults[k]; plays+=r.plays||0;
    if(r.total>=10&&r.best>=r.total) perfect=1;
  });
  var musicPlays=(gameResults.music&&gameResults.music.plays)||0;
  var lyricsOpens=(gameResults.lyrics&&gameResults.lyrics.plays)||0;
  /* CEFR badges A1–C2: words of each estimated CEFR level mastered
     in the games — spaced-repetition box 2+ means the word was
     answered correctly repeatedly (a wrong answer resets the box).
     Targets scale with how many words of that level the course
     actually contains, so every badge stays attainable. */
  var cefrBadges=CEFR_LEVELS.map(function(levelName,idx){
    var pool=0,mastered=0;
    ENTRIES.forEach(function(e){
      if(e.cefr!==levelName) return;
      pool++;
      var r=srs[srsWordKey(e)];
      if(r&&r.box>=2) mastered++;
    });
    var cap=idx<2?40:idx<4?30:15;
    var target=Math.max(1,Math.min(cap,Math.ceil(pool*(idx<4?0.15:0.25))));
    return ["badgeCatCefr","medal","badgeCefrLevel","badgeReqCefr",
      mastered,target,levelName];
  });
  /* [category, icon, nameKey, reqKey, current, target, cefrLevel?] */
  return cefrBadges.concat([
    ["badgeCatProgress","book","badgeFirstStep","badgeReqLessons",dc,1],
    ["badgeCatProgress","book","badgeOnTrack","badgeReqLessons",dc,5],
    ["badgeCatProgress","compass","badgeHalfway","badgeReqLessons",dc,Math.max(1,Math.ceil(total/2))],
    ["badgeCatProgress","school","badgeScholar","badgeReqLessons",dc,20],
    ["badgeCatProgress","trophy","badgeBookworm","badgeReqLessons",dc,total],
    ["badgeCatProgress","star","badgeStarCollector","badgeReqXp",xp,500],
    ["badgeCatProgress","sparkles","badgeSuperStar","badgeReqXp",xp,2500],
    ["badgeCatProgress","headphones","badgeGoodEar","badgeReqHeard",heard,50],
    ["badgeCatProgress","headphones","badgeSharpEar","badgeReqHeard",heard,250],
    ["badgeCatGames","puzzle","badgePlayer","badgeReqGames",plays,1],
    ["badgeCatGames","puzzle","badgeGameFan","badgeReqGames",plays,10],
    ["badgeCatGames","trophy","badgeGameMaster","badgeReqGames",plays,50],
    ["badgeCatGames","compass","badgeExplorer","badgeReqGameKinds",kinds.length,5],
    ["badgeCatGames","target","badgePerfect","badgeReqPerfect",perfect,1],
    ["badgeCatDuels","users","badgeDuelist","badgeReqDuels",
      (typeof duelState!=="undefined"&&duelState.stats.played)||0,1],
    ["badgeCatDuels","users","badgeDuelRegular","badgeReqDuels",
      (typeof duelState!=="undefined"&&duelState.stats.played)||0,10],
    ["badgeCatDuels","trophy","badgeDuelChampion","badgeReqDuelWins",
      (typeof duelState!=="undefined"&&duelState.stats.wins)||0,5],
    ["badgeCatMusic","music","badgeMelomane","badgeReqMusic",musicPlays,1],
    ["badgeCatMusic","music","badgeCantopopFan","badgeReqMusic",musicPlays,10],
    ["badgeCatMusic","star","badgeCantopopStar","badgeReqMusic",musicPlays,50],
    ["badgeCatMusic","pen","badgeLyricist","badgeReqLyrics",lyricsOpens,10]
  ]);
}
var badgeFilter="all",badgeSelected="";
function badgeKey(d){ return d[2]+"|"+(d[6]||""); }
function badgeName(d){ return d[6]?t(d[2],{x:d[6]}):t(d[2]); }
function badgeReq(d){ return t(d[3],{n:fmt(d[5]),x:d[6]||""}); }
function badgeMedalHTML(d,done,pct){
  var inner=d[6]
    ?'<span class="badge-medal badge-medal-cefr cefr-'+d[6].toLowerCase()
      +'" aria-hidden="true">'+esc(d[6])+"</span>"
    :'<span class="badge-medal" aria-hidden="true">'+icon(d[1])+"</span>";
  return '<span class="badge-ring" style="--pct:'+pct+'" aria-hidden="true">'
    +inner
    +'<span class="badge-status">'+icon(done?"check":"lock")+"</span></span>";
}
function badgesHTML(){
  var defs=badgeDefs();
  var earned=defs.filter(function(d){ return d[4]>=d[5]; }).length;
  var overall=defs.length?Math.round(earned/defs.length*100):0;
  var cats=["badgeCatProgress","badgeCatCefr","badgeCatGames","badgeCatDuels","badgeCatMusic"];
  /* Closest locked badge = the next one to chase. */
  var next=null;
  defs.forEach(function(d){
    if(d[4]>=d[5]) return;
    var pct=d[5]?d[4]/d[5]:0;
    if(!next||pct>next.pct||(pct===next.pct&&(d[5]-d[4])<(next.d[5]-next.d[4])))
      next={d:d,pct:pct};
  });
  function visible(d){
    var done=d[4]>=d[5];
    if(badgeFilter==="earned") return done;
    if(badgeFilter==="progress") return !done&&d[4]>0;
    if(badgeFilter==="locked") return !done&&d[4]===0;
    return true;
  }
  var counts={all:defs.length,earned:earned,
    progress:defs.filter(function(d){ return d[4]<d[5]&&d[4]>0; }).length,
    locked:defs.filter(function(d){ return d[4]<d[5]&&d[4]===0; }).length};
  var filters=[["all","badgesAll"],["earned","badgesEarned"],
    ["progress","badgesInProgress"],["locked","badgesLocked"]];
  var selected=defs.filter(function(d){ return badgeKey(d)===badgeSelected; })[0];
  var html='<div class="badges"><div class="badges-head"><h3>'+icon("medal")
    +esc(t("badgesTitle"))+'</h3><span class="badges-count">'
    +esc(t("badgesCount",{a:earned,b:defs.length}))+"</span></div>"
    +'<div class="badges-summary"><div class="badges-overall">'
    +'<span class="badge-progress" role="progressbar" aria-valuenow="'+overall
    +'" aria-valuemin="0" aria-valuemax="100" aria-label="'
    +esc(t("badgesTitle"))+'"><span style="width:'+overall+'%"></span></span>'
    +'<span class="badges-overall-pct">'+overall+"%</span></div>";
  if(next){
    var nd=next.d,npct=Math.min(100,Math.round(next.pct*100));
    html+='<button type="button" class="badges-next" data-badge-pick="'
      +esc(badgeKey(nd))+'" aria-label="'+esc(t("badgesNext")+": "+badgeName(nd))+'">'
      +badgeMedalHTML(nd,false,npct)
      +'<span class="badges-next-main"><span class="badges-next-label">'
      +esc(t("badgesNext"))+'</span><b>'+esc(badgeName(nd))+"</b>"
      +'<span class="badge-req">'+esc(badgeReq(nd))+"</span></span>"
      +'<span class="badges-next-side"><b>'+fmt(Math.min(nd[4],nd[5]))
      +"/"+fmt(nd[5])+'</b><span>'+esc(t("badgeToGo",{n:fmt(nd[5]-nd[4])}))
      +"</span></span></button>";
  }else if(defs.length){
    html+='<p class="badges-all-done">'+icon("trophy")
      +esc(t("badgeEarnedLabel"))+" "+esc(t("badgesCount",{a:earned,b:defs.length}))+"</p>";
  }
  if(!earned&&next)
    html+='<p class="badges-hint">'+esc(t("badgesNoneEarned"))+"</p>";
  html+='<div class="badges-filters" role="group" aria-label="'
    +esc(t("badgesTitle"))+'">'
    +filters.map(function(f){
      return '<button type="button" data-badge-filter="'+f[0]
        +'" aria-pressed="'+(badgeFilter===f[0])+'">'+esc(t(f[1]))
        +' <span class="badges-filter-count">'+counts[f[0]]+"</span></button>";
    }).join("")+"</div>";
  if(selected){
    var sd=selected,sdone=sd[4]>=sd[5];
    var spct=Math.min(100,Math.round(sd[4]/sd[5]*100));
    html+='<div class="badge-detail" role="status">'+badgeMedalHTML(sd,sdone,spct)
      +'<span class="badge-detail-main"><b>'+esc(badgeName(sd))+"</b>"
      +'<span class="badge-detail-cat">'+esc(t(sd[0]))+"</span>"
      +'<span class="badge-req">'+esc(badgeReq(sd))+"</span>"
      +'<span class="badge-progress" role="progressbar" aria-valuenow="'+spct
      +'" aria-valuemin="0" aria-valuemax="100" aria-label="'
      +esc(badgeName(sd))+'"><span style="width:'+spct+'%"></span></span></span>'
      +'<span class="badges-next-side"><b>'+fmt(Math.min(sd[4],sd[5]))
      +"/"+fmt(sd[5])+"</b><span>"
      +esc(sdone?t("badgeEarnedLabel"):t("badgeToGo",{n:fmt(sd[5]-sd[4])}))
      +"</span></span></div>";
  }
  var anyVisible=false;
  cats.forEach(function(cat){
    var inCat=defs.filter(function(d){ return d[0]===cat; });
    var shown=inCat.filter(visible);
    if(!shown.length) return;
    anyVisible=true;
    var catEarned=inCat.filter(function(d){ return d[4]>=d[5]; }).length;
    var catPct=inCat.length?Math.round(catEarned/inCat.length*100):0;
    html+='<div class="badges-cat-row"><h4 class="badges-cat">'+esc(t(cat))
      +'</h4><span class="badges-cat-count">'+catEarned+"/"+inCat.length
      +'</span><span class="badges-cat-bar" aria-hidden="true"><span style="width:'
      +catPct+'%"></span></span></div><div class="badges-grid">'
      +shown.map(function(d){
        var done=d[4]>=d[5],pct=Math.min(100,Math.round(d[4]/d[5]*100));
        var name=badgeName(d);
        return '<button type="button" class="badge-card'+(done?" earned":" locked")
          +(badgeKey(d)===badgeSelected?" selected":"")
          +'" data-badge-pick="'+esc(badgeKey(d))
          +'" aria-pressed="'+(badgeKey(d)===badgeSelected)
          +'" aria-label="'+esc(name+" — "+badgeReq(d)+" — "
            +fmt(Math.min(d[4],d[5]))+"/"+fmt(d[5]))+'">'
          +badgeMedalHTML(d,done,pct)
          +'<span class="badge-name">'+esc(name)+"</span>"
          +'<span class="badge-req">'+esc(badgeReq(d))+"</span>"
          +'<span class="badge-progress" aria-hidden="true">'
          +'<span style="width:'+pct+'%"></span></span>'
          +'<span class="badge-count">'+(done
            ?esc(t("badgeEarnedLabel"))
            :fmt(Math.min(d[4],d[5]))+"/"+fmt(d[5])+" · "+pct+"%")
          +"</span></button>";
      }).join("")+"</div>";
  });
  if(!anyVisible)
    html+='<p class="badges-hint">'+esc(t("badgesNoneFilter"))+"</p>";
  html+='<p class="badges-hint">'+esc(t("badgeTapHint"))+"</p></div>";
  return html;
}
function wireBadges(box){
  if(!box||box.dataset.badgesWired) return;
  box.dataset.badgesWired="1";
  box.addEventListener("click",function(ev){
    var filterBtn=ev.target.closest("[data-badge-filter]");
    var pickBtn=ev.target.closest("[data-badge-pick]");
    if(filterBtn){
      badgeFilter=filterBtn.dataset.badgeFilter;
    }else if(pickBtn){
      var key=pickBtn.dataset.badgePick;
      badgeSelected=badgeSelected===key?"":key;
    }else return;
    box.innerHTML=badgesHTML();
    var focus=filterBtn
      ?box.querySelector('[data-badge-filter="'+badgeFilter+'"]')
      :(badgeSelected
        ?box.querySelector('[data-badge-pick="'+badgeSelected+'"].badge-card')
        :null);
    if(focus) focus.focus({preventScroll:true});
  });
}
/* ================= User accounts (restored) =================
   Registration / sign-in on the Profile tab (username "admin" =
   administrator, any other username = learner with individual
   progress), account settings, administrator-assisted password
   recovery, and Admin → Users management. Guests keep their
   automatic space (progress on this device / verified viewer). */
var currentUser = session.user || null;
var adminSetupRequired = !!session.adminSetupRequired;
var authView = "signin"; /* signin | register | forgot | resetcode */

var NATIONALITY_CODES = ("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW XK").split(" ");
function nationalityName(code){
  try{
    var names = new Intl.DisplayNames(
      [lang==="zh"?"zh-Hant":lang], {type:"region"});
    return names.of(code) || code;
  }catch(e){ return code; }
}
function nationalityOptionsHTML(selected){
  var options = NATIONALITY_CODES.map(function(code){
    return {code:code, name:nationalityName(code)};
  });
  options.sort(function(a,b){ return a.name.localeCompare(b.name); });
  if(selected && !options.some(function(o){ return o.code===selected; }))
    options.unshift({code:selected, name:selected});
  return '<option value=""></option>' + options.map(function(o){
    return '<option value="'+esc(o.code)+'"'
      +(o.code===selected?" selected":"")+">"+esc(o.name)+"</option>";
  }).join("");
}
function genderOptionsHTML(selected){
  return [["female","genderFemale"],["male","genderMale"],
    ["other","genderOther"]].map(function(pair){
    return '<option value="'+pair[0]+'"'
      +(pair[0]===selected?" selected":"")+">"+esc(t(pair[1]))+"</option>";
  }).join("");
}
function genderLabel(value){
  return value==="female"?t("genderFemale")
    : value==="male"?t("genderMale")
    : value==="other"?t("genderOther"):(value||"");
}
function personalInfoFieldsHTML(user){
  user = user || {};
  return '<label>'+esc(t("gender"))+' *<select name="gender" required>'
    +genderOptionsHTML(user.gender||"")+"</select></label>"
    +'<label>'+esc(t("birthDate"))+' *<input name="birthDate" type="date" required value="'
    +esc(user.birthDate||"")+'"></label>'
    +'<label>'+esc(t("nationality"))+' *<select name="nationality" required>'
    +nationalityOptionsHTML(user.nationality||"")+"</select></label>"
    +'<label>'+esc(t("email"))+' *<input name="email" type="email" required maxlength="200" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" value="'
    +esc(user.email||"")+'"></label>';
}
function captchaFieldsHTML(){
  return '<div class="captcha-box" data-captcha>'
    +'<span class="captcha-label">'+icon("shield")+esc(t("antiBot"))
    +' : <b class="captcha-question">…</b></span>'
    +'<input name="captchaAnswer" inputmode="numeric" autocomplete="off" required aria-label="'
    +esc(t("antiBotAnswer"))+'" placeholder="'+esc(t("antiBotAnswer"))+'">'
    +'<button type="button" class="toolbtn alt captcha-refresh" aria-label="'
    +esc(t("antiBotRefresh"))+'">'+esc(t("antiBotRefresh"))+"</button></div>";
}
function loadCaptcha(box){
  if(!box) return;
  var question = box.querySelector(".captcha-question");
  var answer = box.querySelector("[name='captchaAnswer']");
  var refresh = box.querySelector(".captcha-refresh");
  /* Sequence guard (Lam, 2027-01-01: "Controle antibot ne
     fonctionne pas"): overlapping loads — refresh taps, error
     reloads — must never pair the question of one challenge with
     the id of another, which made every correct answer fail.
     Only the latest load may write to the box. */
  var seq = (Number(box.dataset.captchaSeq || 0) + 1);
  box.dataset.captchaSeq = String(seq);
  if(answer){ answer.value = ""; answer.disabled = true; }
  if(refresh) refresh.disabled = true;
  box.dataset.challengeId = "";
  if(question) question.textContent = "…";
  services.getAuthChallenge().then(function(res){
    if(box.dataset.captchaSeq !== String(seq)) return;
    box.dataset.challengeId = res.challengeId;
    if(question) question.textContent = res.question;
    if(answer) answer.disabled = false;
    if(refresh) refresh.disabled = false;
  }).catch(function(){
    if(box.dataset.captchaSeq !== String(seq)) return;
    box.dataset.challengeId = "";
    if(question) question.textContent = "…";
    if(refresh) refresh.disabled = false;
  });
}
function bindCaptchas(root){
  root.querySelectorAll("[data-captcha]").forEach(function(box){
    loadCaptcha(box);
    /* Bind the refresh button once per box: formError() re-runs
       bindCaptchas after every failed submit, and stacked
       listeners fired several competing challenge loads per tap. */
    if(box.dataset.captchaBound) return;
    box.dataset.captchaBound = "1";
    var refresh = box.querySelector(".captcha-refresh");
    if(refresh) refresh.addEventListener("click", function(){
      loadCaptcha(box);
    });
  });
}
function captchaOf(form){
  var box = form.querySelector("[data-captcha]");
  var answer = form.querySelector("[name='captchaAnswer']");
  return {
    challengeId: box ? (box.dataset.challengeId || "") : "",
    challengeAnswer: answer ? answer.value.trim() : "",
  };
}
/* Auth errors are always generic and localised (Lam, 2027-01-02):
   the server sends stable codes (AUTH_INVALID_CREDENTIALS — same
   whether the account exists or not — AUTH_LOCKED:<minutes>,
   AUTH_SESSION_EXPIRED, AUTH_SETUP_CODE_REQUIRED); anything else,
   including raw technical text (Cloudflare promise errors, failed
   queries, network failures), becomes the generic server message.
   Technical detail stays in the server log. */
function authErrorText(err){
  var raw = String((err && err.message) || err || "");
  if(raw.indexOf("AUTH_INVALID_CREDENTIALS") >= 0) return t("authInvalid");
  var locked = raw.match(/AUTH_LOCKED:(\d+)/);
  if(locked) return t("authLocked", {x: locked[1]});
  if(raw.indexOf("AUTH_SESSION_EXPIRED") >= 0)
    return t("authSessionExpired");
  if(raw.indexOf("AUTH_SETUP_CODE_REQUIRED") >= 0)
    return t("authSetupCodeRequired");
  return t("authServerError");
}
function formError(form, err, keepCaptcha){
  var el = form.querySelector(".form-error");
  if(el){
    var raw = String((err && err.message) || err || "");
    el.textContent = raw.indexOf("AUTH_") >= 0 ? authErrorText(err) : raw;
    el.hidden = !el.textContent;
  }
  /* Server errors consume the single-use challenge, so a fresh
     question is loaded; purely local errors (passwords differ,
     question not loaded yet) keep the current one untouched. */
  if(!keepCaptcha) bindCaptchas(form);
}
function guestHasProgress(){
  return xp > 0 || Object.keys(progress.done || {}).length > 0;
}
function currentSnapshot(){
  return {lang:lang, xp:xp, progress:progress, lessonPrefs:lessonPrefs,
    gameResults:gameResults, srs:srs, learning:learning};
}

function authFormsHTML(){
  var html = '<div class="auth-tabs" role="group" aria-label="'
    +esc(t("signInTitle"))+'">'
    +'<button type="button" data-auth-view="signin" aria-pressed="'
    +(authView==="signin")+'">'+esc(t("signInTitle"))+"</button>"
    +'<button type="button" data-auth-view="register" aria-pressed="'
    +(authView==="register")+'">'+esc(t("registerTitle"))+"</button></div>";
  if(authView==="signin"){
    html += '<form class="edit-form auth-form" id="signin-form"><h3>'
      +esc(t("signInTitle"))+"</h3>"
      +'<label>'+esc(t("usernameOrEmail"))+' *<input name="username" required maxlength="200" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></label>'
      +'<label>'+esc(t("password"))+' *<input name="password" type="password" required maxlength="200" autocomplete="current-password"></label>'
      +'<div id="signin-setup" hidden><label>'+esc(t("adminSetupCode"))
      +'<input name="setupCode" maxlength="60" autocomplete="one-time-code" autocapitalize="characters" autocorrect="off" spellcheck="false"></label>'
      +'<p class="form-note">'+esc(t("adminSetupCodeHint"))+"</p></div>"
      /* No anti-bot at sign-in (Lam, 2027-01-01): registration only. */
      +'<p class="form-error" role="alert" hidden></p>'
      +'<div class="form-actions"><button class="btn primary" type="submit">'
      +esc(t("signInBtn"))+"</button></div>"
      +'<button type="button" class="backbtn forgot-link" id="forgot-open">'
      +esc(t("forgotPassword"))+"</button></form>";
  } else if(authView==="register"){
    html += '<form class="edit-form auth-form" id="register-form"><h3>'
      +esc(t("registerTitle"))+"</h3>"
      +'<p class="form-note">'+esc(t("requiredNote"))+"</p>"
      +'<label>'+esc(t("username"))+' *<input name="username" required maxlength="40" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></label>'
      +'<label>'+esc(t("password"))+' *<input name="password" type="password" required maxlength="200" autocomplete="new-password"></label>'
      +'<p class="form-note">'+esc(t("passwordRule"))+"</p>"
      +'<label>'+esc(t("confirmPassword"))+' *<input name="confirm" type="password" required maxlength="200" autocomplete="new-password"></label>'
      +personalInfoFieldsHTML(null)
      /* Avatar chosen at registration, saved on the account
         (editable later in the Profile). */
      +avatarPickerHTML(
        typeof lessonPrefs.avatar==="number"?lessonPrefs.avatar:-1,
        "data-register-avatar")
      +'<input type="hidden" name="avatar" value="'
      +(typeof lessonPrefs.avatar==="number"?lessonPrefs.avatar:-1)+'">'
      +(guestHasProgress()
        ? '<label class="checkline"><input type="checkbox" name="importGuest" checked> '
          +esc(t("importGuestProgress"))+"</label>" : "")
      +captchaFieldsHTML()
      +'<p class="form-error" role="alert" hidden></p>'
      +'<div class="form-actions"><button class="btn primary" type="submit">'
      +esc(t("registerBtn"))+"</button></div></form>";
  } else if(authView==="forgot"){
    html += '<form class="edit-form auth-form" id="forgot-form"><h3>'
      +esc(t("forgotTitle"))+"</h3>"
      +'<p class="form-note">'+esc(t("forgotSub"))+"</p>"
      +'<label>'+esc(t("usernameOrEmail"))+' *<input name="username" required maxlength="200" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></label>'
      +'<p class="form-error" role="alert" hidden></p>'
      +'<p class="form-note" id="forgot-status" role="status"></p>'
      +'<div class="form-actions"><button class="btn primary" type="submit">'
      +esc(t("sendResetRequest"))+"</button>"
      +'<button class="btn light" type="button" id="have-code-open">'
      +esc(t("haveResetCode"))+"</button></div>"
      +'<div id="owner-reset-slot"></div></form>';
  } else if(authView==="resetcode"){
    html += '<form class="edit-form auth-form" id="resetcode-form"><h3>'
      +esc(t("resetWithCodeTitle"))+"</h3>"
      +'<label>'+esc(t("usernameOrEmail"))+' *<input name="username" required maxlength="200" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></label>'
      +'<label>'+esc(t("resetCode"))+' *<input name="code" required maxlength="40" autocomplete="one-time-code" autocapitalize="characters" autocorrect="off" spellcheck="false"></label>'
      +'<label>'+esc(t("newPassword"))+' *<input name="newPassword" type="password" required maxlength="200" autocomplete="new-password"></label>'
      +'<p class="form-note">'+esc(t("passwordRule"))+"</p>"
      +'<label>'+esc(t("confirmPassword"))+' *<input name="confirm" type="password" required maxlength="200" autocomplete="new-password"></label>'
      +'<p class="form-error" role="alert" hidden></p>'
      +'<div class="form-actions"><button class="btn primary" type="submit">'
      +esc(t("setNewPassword"))+"</button></div></form>";
  }
  return html;
}

function bindAuthForms(el){
  el.querySelectorAll("[data-auth-view]").forEach(function(btn){
    btn.addEventListener("click", function(){
      authView = btn.dataset.authView;
      renderMySpace();
    });
  });
  bindCaptchas(el);
  var signin = $("signin-form");
  if(signin){
    var usernameInput = signin.querySelector("[name='username']");
    var setupBox = $("signin-setup");
    var syncSetup = function(){
      /* Shown for "admin" and for any email identifier (the admin
         account can sign in by its email too). */
      if(setupBox){
        var v = usernameInput.value.trim().toLowerCase();
        setupBox.hidden = v !== "admin" && v.indexOf("@") < 0;
      }
    };
    usernameInput.addEventListener("input", syncSetup);
    syncSetup();
    signin.addEventListener("submit", function(ev){
      ev.preventDefault();
      var fd = new FormData(signin);
      services.signIn({
        username: String(fd.get("username") || ""),
        password: String(fd.get("password") || ""),
        setupCode: String(fd.get("setupCode") || ""),
      }).then(function(res){
        services.setAuthToken(res.token);
        window.location.reload();
      }).catch(function(err){
        if(setupBox && String((err && err.message) || "")
            .indexOf("AUTH_SETUP_CODE_REQUIRED") >= 0)
          setupBox.hidden = false;
        formError(signin, new Error(authErrorText(err)), true);
      });
    });
    var forgotOpen = $("forgot-open");
    if(forgotOpen) forgotOpen.addEventListener("click", function(){
      authView = "forgot";
      renderMySpace();
    });
  }
  var register = $("register-form");
  if(register){
    register.querySelectorAll("[data-register-avatar]").forEach(function(btn){
      btn.addEventListener("click", function(){
        var choice=+btn.dataset.registerAvatar;
        var hidden=register.querySelector("[name='avatar']");
        if(hidden) hidden.value=String(choice);
        register.querySelectorAll("[data-register-avatar]").forEach(function(b){
          b.setAttribute("aria-pressed",
            String(+b.dataset.registerAvatar===choice));
        });
      });
    });
    register.addEventListener("submit", function(ev){
      ev.preventDefault();
      var fd = new FormData(register);
      if(String(fd.get("password") || "") !== String(fd.get("confirm") || "")){
        formError(register, new Error(t("passwordsDontMatch")), true);
        return;
      }
      var captcha = captchaOf(register);
      if(!captcha.challengeId){
        /* Question still loading (or failed to load): never send
           an empty challenge the server can only reject. */
        formError(register, new Error(t("antiBotLoadFailed")), true);
        bindCaptchas(register);
        return;
      }
      services.registerProfile({
        username: String(fd.get("username") || ""),
        password: String(fd.get("password") || ""),
        gender: String(fd.get("gender") || ""),
        birthDate: String(fd.get("birthDate") || ""),
        nationality: String(fd.get("nationality") || ""),
        email: String(fd.get("email") || ""),
        avatar: (function(){
          var picked=parseInt(String(fd.get("avatar")||"-1"),10);
          return isNaN(picked)?-1:Math.max(-1,Math.min(15,picked));
        })(),
        challengeId: captcha.challengeId,
        challengeAnswer: captcha.challengeAnswer,
        importState: fd.get("importGuest") ? currentSnapshot() : undefined,
      }).then(function(res){
        services.setAuthToken(res.token);
        window.location.reload();
      }).catch(function(err){ formError(register, err); });
    });
  }
  var forgot = $("forgot-form");
  if(forgot){
    forgot.addEventListener("submit", function(ev){
      ev.preventDefault();
      var fd = new FormData(forgot);
      services.requestPasswordReset({
        username: String(fd.get("username") || ""),
      }).then(function(res){
        var status = $("forgot-status");
        if(res.adminAccount && res.ownerReset){
          if(status) status.textContent = "";
          var slot = $("owner-reset-slot");
          if(slot){
            slot.innerHTML = '<div class="edit-form"><h3>'
              +esc(t("ownerResetTitle"))+'</h3><p class="form-note">'
              +esc(t("ownerResetSub"))+"</p>"
              +'<label>'+esc(t("newPassword"))+' *<input id="owner-reset-password" type="password" maxlength="200" autocomplete="new-password"></label>'
              +'<p class="form-note">'+esc(t("adminPasswordRule"))+"</p>"
              +'<p class="form-error" id="owner-reset-error" role="alert" hidden></p>'
              +'<div class="form-actions"><button class="btn primary" type="button" id="owner-reset-btn">'
              +esc(t("ownerResetBtn"))+"</button></div>"
              +"<h3>"+esc(t("ownerRecoveryTitle"))+"</h3>"
              +'<p class="form-note">'+esc(t("ownerRecoverySub"))+"</p>"
              +'<div class="form-actions"><button class="btn" type="button" id="owner-recovery-btn">'
              +esc(t("ownerRecoveryBtn"))+"</button></div>"
              +'<div id="owner-recovery-slot" role="status"></div></div>';
            labelInputs(slot);
            $("owner-reset-btn").addEventListener("click", function(){
              services.resetAdminPasswordByOwner(
                $("owner-reset-password").value,
              ).then(function(){
                toast(t("adminPasswordChanged"));
                authView = "signin";
                renderMySpace();
              }).catch(function(err){
                var errEl = $("owner-reset-error");
                if(errEl){
                  errEl.textContent = String((err && err.message) || err);
                  errEl.hidden = false;
                }
              });
            });
            $("owner-recovery-btn").addEventListener("click", function(){
              var btn = $("owner-recovery-btn");
              btn.disabled = true;
              services.generateAdminRecoveryCode().then(function(res){
                var slot2 = $("owner-recovery-slot");
                var when = res.expiresAt;
                try{
                  when = new Date(res.expiresAt).toLocaleString(
                    lang==="fr"?"fr-FR":lang==="zh"?"zh-HK":"en-US");
                }catch(e){}
                if(slot2){
                  slot2.innerHTML = '<p class="recovery-code"><b>'
                    +esc(res.code)+"</b></p>"
                    +'<p class="form-note">'
                    +esc(t("ownerRecoveryExpires",{x:when}))+"</p>"
                    +'<div class="form-actions"><button class="btn" type="button" id="owner-recovery-copy">'
                    +esc(t("ownerRecoveryCopy"))+"</button></div>";
                  $("owner-recovery-copy").addEventListener("click", function(){
                    if(navigator.clipboard&&navigator.clipboard.writeText)
                      navigator.clipboard.writeText(res.code).then(function(){
                        toast(t("ownerRecoveryCopied"));
                      }).catch(function(){});
                  });
                }
                btn.disabled = false;
              }).catch(function(err){
                btn.disabled = false;
                var errEl = $("owner-reset-error");
                if(errEl){
                  errEl.textContent = String((err && err.message) || err);
                  errEl.hidden = false;
                }
              });
            });
          }
        } else if(res.adminAccount){
          if(status) status.textContent = t("adminResetNote");
        } else {
          if(status) status.textContent = t("resetRequestSent");
        }
      }).catch(function(err){ formError(forgot, err); });
    });
    var haveCode = $("have-code-open");
    if(haveCode) haveCode.addEventListener("click", function(){
      authView = "resetcode";
      renderMySpace();
    });
  }
  var resetCode = $("resetcode-form");
  if(resetCode){
    resetCode.addEventListener("submit", function(ev){
      ev.preventDefault();
      var fd = new FormData(resetCode);
      if(String(fd.get("newPassword") || "") !== String(fd.get("confirm") || "")){
        formError(resetCode, new Error(t("passwordsDontMatch")));
        return;
      }
      services.resetPasswordWithCode({
        username: String(fd.get("username") || ""),
        code: String(fd.get("code") || ""),
        newPassword: String(fd.get("newPassword") || ""),
      }).then(function(){
        toast(t("passwordChanged"));
        authView = "signin";
        renderMySpace();
      }).catch(function(err){ formError(resetCode, err); });
    });
  }
}

function accountFormsHTML(){
  var user = currentUser;
  var html = "";
  if(user.mustChangePassword){
    html += '<form class="edit-form auth-form" id="admin-change-form"><h3>'
      +esc(t("changePasswordTitle"))+'</h3><p class="form-note">'
      +esc(t("adminMustChange"))+"</p>"
      +'<label>'+esc(t("currentPassword"))+' *<input name="current" type="password" required maxlength="200" autocomplete="current-password"></label>'
      +'<label>'+esc(t("newPassword"))+' *<input name="newPassword" type="password" required maxlength="200" autocomplete="new-password"></label>'
      +'<p class="form-note">'+esc(t("adminPasswordRule"))+"</p>"
      +'<label>'+esc(t("confirmPassword"))+' *<input name="confirm" type="password" required maxlength="200" autocomplete="new-password"></label>'
      +'<p class="form-error" role="alert" hidden></p>'
      +'<div class="form-actions"><button class="btn primary" type="submit">'
      +esc(t("changePasswordBtn"))+"</button></div></form>";
    return html;
  }
  html += '<form class="edit-form auth-form" id="profile-info-form"><h3>'
    +esc(t("accountSettings"))+"</h3>"
    +(user.id === "admin"
      ? '<label>'+esc(t("email"))+'<input name="email" type="email" maxlength="200" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" value="'
        +esc(user.email || "")+'"></label>'
      : personalInfoFieldsHTML(user))
    +'<p class="form-error" role="alert" hidden></p>'
    +'<div class="form-actions"><button class="btn primary" type="submit">'
    +esc(t("saveInfo"))+"</button></div></form>";
  html += '<form class="edit-form auth-form" id="change-password-form"><h3>'
    +esc(t("changePasswordTitle"))+"</h3>"
    +'<label>'+esc(t("currentPassword"))+' *<input name="current" type="password" required maxlength="200" autocomplete="current-password"></label>'
    +'<label>'+esc(t("newPassword"))+' *<input name="newPassword" type="password" required maxlength="200" autocomplete="new-password"></label>'
    +'<p class="form-note">'+esc(user.id === "admin"
      ? t("adminPasswordRule") : t("passwordRule"))+"</p>"
    +'<label>'+esc(t("confirmPassword"))+' *<input name="confirm" type="password" required maxlength="200" autocomplete="new-password"></label>'
    +'<p class="form-error" role="alert" hidden></p>'
    +'<div class="form-actions"><button class="btn primary" type="submit">'
    +esc(t("changePasswordBtn"))+"</button></div></form>";
  return html;
}

function bindAccountForms(el){
  var adminChange = $("admin-change-form");
  if(adminChange){
    adminChange.addEventListener("submit", function(ev){
      ev.preventDefault();
      var fd = new FormData(adminChange);
      if(String(fd.get("newPassword") || "") !== String(fd.get("confirm") || "")){
        formError(adminChange, new Error(t("passwordsDontMatch")));
        return;
      }
      services.adminChangePassword(
        String(fd.get("current") || ""),
        String(fd.get("newPassword") || ""),
      ).then(function(){
        window.location.reload();
      }).catch(function(err){ formError(adminChange, err); });
    });
  }
  var info = $("profile-info-form");
  if(info){
    info.addEventListener("submit", function(ev){
      ev.preventDefault();
      var fd = new FormData(info);
      services.updateProfileInfo({
        gender: String(fd.get("gender") || ""),
        birthDate: String(fd.get("birthDate") || ""),
        nationality: String(fd.get("nationality") || ""),
        email: String(fd.get("email") || ""),
        avatar: typeof lessonPrefs.avatar === "number"
          ? lessonPrefs.avatar : -1,
      }).then(function(res){
        currentUser = res.user;
        toast(t("infoSaved"));
        renderMySpace();
      }).catch(function(err){ formError(info, err); });
    });
  }
  var change = $("change-password-form");
  if(change){
    change.addEventListener("submit", function(ev){
      ev.preventDefault();
      var fd = new FormData(change);
      if(String(fd.get("newPassword") || "") !== String(fd.get("confirm") || "")){
        formError(change, new Error(t("passwordsDontMatch")));
        return;
      }
      var call = currentUser.id === "admin"
        ? services.adminChangePassword
        : services.changePassword;
      call(
        String(fd.get("current") || ""),
        String(fd.get("newPassword") || ""),
      ).then(function(){
        toast(t("passwordChanged"));
        renderMySpace();
      }).catch(function(err){ formError(change, err); });
    });
  }
  var signOutBtn = $("sign-out-btn");
  if(signOutBtn){
    signOutBtn.addEventListener("click", function(){
      signOutNow(signOutBtn);
    });
  }
}

/* ================= Admin → Users ================= */
function issuedCodeHTML(){
  var issued = adminState.issuedCode;
  if(!issued) return "";
  if(issued.emailSent||!issued.code){
    /* Automatic email went out: the code is never displayed in
       clear in Admin (Lam, 2027-01-01). */
    return '<div class="edit-form issued-code"><h3>'
      +esc(t("codeIssuedTitle", {x: issued.username}))+"</h3>"
      +'<p class="form-note">'+esc(t("codeEmailedNoDisplay"))+"</p>"
      +'<div class="form-actions"><button class="btn light" type="button" id="issued-close">'
      +esc(t("closeBtn"))+"</button></div></div>";
  }
  var emailText = (issued.fromEmail
      ? "From: " + issued.fromEmail + "\n" : "")
    + (issued.profileEmail ? "To: " + issued.profileEmail + "\n" : "")
    + "Subject: " + t("emailSubjectReset") + "\n\n"
    + t("emailBodyReset", {username: issued.username, code: issued.code});
  return '<div class="edit-form issued-code"><h3>'
    +esc(t("codeIssuedTitle", {x: issued.username}))+"</h3>"
    +'<p class="form-note">'+esc(t("codeIssuedSub"))+"</p>"
    +'<p class="form-note">'+esc(issued.emailSent
      ? t("codeEmailedAuto")
      : t("codeNotEmailed",{x:issued.emailError||"not_configured"}))+"</p>"
    +'<p class="issued-code-value">'+esc(issued.code)+"</p>"
    +'<label>'+esc(t("email"))
    +'<textarea id="issued-email-text" rows="9" readonly>'
    +esc(emailText)+"</textarea></label>"
    +'<div class="form-actions"><button class="btn primary" type="button" id="issued-copy">'
    +esc(t("copyEmailText"))+'</button>'
    +'<button class="btn light" type="button" id="issued-close">'
    +esc(t("closeBtn"))+"</button></div></div>";
}
function loadAdminUsers(){
  var box = $("admin-users");
  if(!box) return;
  services.adminListProfiles().then(function(res){
    if(!$("admin-users")) return;
    var users = res.users || [];
    var requests = res.resetRequests || [];
    var html = issuedCodeHTML();
    if(requests.length){
      html += '<h3 class="admin-sec">'+esc(t("resetRequestsTitle"))+"</h3>"
        +'<div class="admin-list">'
        +requests.map(function(r){
          /* Automatic-email trace (Lam, 2027-01-01): an emailed
             code needs no manual action and shows no code; a
             failed / unconfigured / throttled automatic send is
             visible here with its reason, manual code as fallback. */
          var expired=r.codeExpiresAt
            &&new Date(r.codeExpiresAt).getTime()<Date.now();
          var statusText;
          if(expired&&(r.status==="emailed"||r.status==="issued"))
            statusText=t("resetRequestExpired");
          else if(r.status==="emailed"||r.emailStatus==="sent")
            statusText=t("resetRequestEmailed")
              +(r.emailSentAt?" · "+new Date(r.emailSentAt).toLocaleString():"");
          else if(r.status==="issued")
            statusText=t("resetRequestIssued");
          else if(r.emailStatus==="failed")
            statusText=t("resetEmailFailed",{x:r.emailError||""});
          else if(r.emailStatus==="not_configured")
            statusText=t("resetEmailNotConfigured");
          else if(r.emailStatus==="no_email")
            statusText=t("resetEmailNoEmail");
          else if(r.emailStatus==="throttled")
            statusText=t("resetEmailThrottled",{x:r.emailError||""});
          else statusText=t("resetRequestPending");
          /* Manual fallback (Lam, 2027-01-01): the explicit
             manual-issuance button exists ONLY on a request whose
             automatic email failed (or no provider configured).
             Automatic success (or a throttled resend of an already
             emailed code) shows no manual action and no code; the
             server refuses manual issuance in those cases too. */
          var emailed=r.status==="emailed"||r.emailStatus==="sent";
          var manual=manualResetCodeAvailable(r);
          return '<div class="admin-row"><span class="admin-row-main"><b>'
            +esc(r.username)+"</b><small>"
            +esc(statusText)
            +" · "+esc(new Date(r.requestedAt).toLocaleString())
            +"</small></span>"
            +(manual
              ? '<button class="toolbtn" data-issue-code="'+esc(r.profileId)+'">'
                +esc(t("issueResetCode"))+"</button>"
              : "")
            +(emailed&&!expired?""
              :'<button class="toolbtn alt" data-dismiss-request="'+esc(r.id)+'">'
                +esc(t("dismissRequest"))+"</button>")
            +"</div>";
        }).join("")+"</div>";
    }
    var learnerCount = users.filter(function(u){
      return u.id!=="admin";
    }).length;
    var actor=currentUser;
    html += '<p class="sub">'
      +esc(t("registeredUsersCount", {x: learnerCount}))+"</p>";
    if(!users.length){
      html += '<p class="sub">'+esc(t("noUsersYet"))+"</p>";
    } else {
      html += '<div class="admin-list">'
        +users.map(function(u){
          var meta = [u.email, genderLabel(u.gender), u.birthDate,
            u.nationality ? nationalityName(u.nationality) : ""]
            .filter(Boolean).join(" · ");
          var stats = fmt(u.xp) + " XP · " + u.lessonsDone + " "
            + t("statLessons") + " · " + t("memberSince") + " "
            + new Date(u.createdAt).toLocaleDateString() + " · "
            + t("lastLogin") + " "
            + (u.lastLoginAt
              ? new Date(u.lastLoginAt).toLocaleString()
              : t("neverSignedIn"));
          return '<div class="admin-row user-row">'
            +avatarHTML(u.username, u.avatar, "user-avatar")
            +'<span class="admin-row-main"><b>'+esc(u.username)
            +(u.isSuperAdmin
              ? ' <span class="admin-badge">'+esc(t("superAdmin"))+"</span>"
              : u.isAdmin
                ? ' <span class="admin-badge">'+esc(t("admin"))+"</span>" : "")
            +"</b><small>"+esc(meta)+"</small><small>"+esc(stats)
            +"</small></span>"
            /* Roles (Lam, 2027-01-01), enforced server-side too:
               only a super-admin designates learner / admin /
               super-admin or deletes an account; a plain admin
               sees badges but no role or delete control. The
               preconfigured "admin" account is permanent. */
            +(u.id==="admin" ? "" :
            (canSetRole(roleOf(actor),actor.id,u,"learner")
              ? '<label class="role-select">'+esc(t("roleLabel"))
                +' <select data-role-user="'+esc(u.id)
                +'" aria-label="'+esc(t("roleLabel")+" — "+u.username)+'">'
                +[["learner","roleLearner"],["admin","roleAdmin"],
                  ["superadmin","roleSuperAdmin"]].map(function(p){
                    return '<option value="'+p[0]+'"'
                      +(roleOf(u)===p[0]?" selected":"")+">"
                      +esc(t(p[1]))+"</option>";
                  }).join("")+"</select></label>"
              : "")
            /* No manual reset-code button on user rows: manual
               issuance exists only on a failed automatic send, in
               the reset-requests list above (Lam, 2027-01-01). */
            +(canDeleteAccount(roleOf(actor),u,actor.id)
              ? '<button class="toolbtn alt" data-delete-user="'+esc(u.id)+'">'
                +esc(t("deleteUser"))+"</button>"
              : ""))+"</div>";
        }).join("")+"</div>";
    }
    html += '<form class="edit-form auth-form" id="admin-email-form"><h3>'
      +esc(t("adminEmailLabel"))+'</h3><p class="form-note">'
      +esc(t("adminEmailHint"))+"</p>"
      +'<label>'+esc(t("email"))
      +'<input name="email" type="email" maxlength="200" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" value="'
      +esc(res.adminEmail || "")+'"></label>'
      +'<p class="form-error" role="alert" hidden></p>'
      +'<div class="form-actions"><button class="btn primary" type="submit">'
      +esc(t("saveAdminEmail"))+"</button></div></form>";
    var cfg=res.emailConfig||{provider:"none",fromEmail:"",fromName:"",
      configured:false,apiKeySet:false,source:"none"};
    html += '<form class="edit-form auth-form" id="admin-email-config-form"><h3>'
      +esc(t("emailAutoTitle"))+'</h3><p class="form-note">'
      +esc(t("emailAutoHint"))+"</p>"
      +'<p class="form-note"><b>'+esc(cfg.configured
        ? t("emailConfigOn",{x:cfg.provider,y:cfg.fromEmail})
        : t("emailConfigOff"))+"</b>"
      +(cfg.source==="env" ? " "+esc(t("emailConfigEnv")) : "")
      +(cfg.apiKeySet ? " "+esc(t("emailApiKeySet")) : "")+"</p>"
      +'<label>'+esc(t("emailProvider"))
      +'<select name="provider"'+(cfg.source==="env"?" disabled":"")+'>'
      +'<option value="none"'+(cfg.provider==="none"?" selected":"")+">"
      +esc(t("emailProviderNone"))+"</option>"
      +'<option value="brevo"'+(cfg.provider==="brevo"?" selected":"")
      +">Brevo</option>"
      +'<option value="resend"'+(cfg.provider==="resend"?" selected":"")
      +">Resend</option></select></label>"
      +'<label>'+esc(t("emailFromName"))
      +'<input name="fromName" maxlength="80" value="'
      +esc(cfg.fromName||"My Cantonese Materials")+'"></label>'
      +'<label>'+esc(t("emailFrom"))
      +'<input name="fromEmail" type="email" maxlength="200" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="do-not-reply@your-verified-domain / verified sender" value="'
      +esc(cfg.fromEmail||"")+'"></label>'
      +'<label>'+esc(t("emailApiKey"))
      +'<input name="apiKey" type="password" maxlength="300" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="'
      +esc(cfg.apiKeySet?"••••••••":"")+'"></label>'
      +'<p class="form-note">'+esc(t("emailApiKeyHint"))+"</p>"
      +(cfg.apiKeySet&&cfg.source!=="env"
        ? '<label class="checkline"><input type="checkbox" name="clearApiKey"> '
          +esc(t("emailClearKey"))+"</label>" : "")
      +'<p class="form-error" role="alert" hidden></p>'
      +'<p class="form-note" id="email-config-status" role="status"></p>'
      +'<div class="form-actions">'
      +(cfg.source==="env" ? "" :
        '<button class="btn primary" type="submit">'
        +esc(t("emailConfigSave"))+"</button>")
      +'<button class="btn light" type="button" id="email-test-btn">'
      +esc(t("emailTest"))+"</button></div></form>";
    box.innerHTML = html;
    labelInputs(box);
    bindAdminUsers(box);
  }).catch(function(err){
    if(!$("admin-users")) return;
    box.innerHTML = '<p class="form-error" role="alert">'
      +esc(t("usersLoadFailed"))
      +esc(String((err && err.message) || err))+"</p>"
      +'<div class="form-actions"><button class="btn primary" type="button" id="users-retry">'
      +esc(t("retryBtn"))+"</button></div>";
    var retry = $("users-retry");
    if(retry) retry.addEventListener("click", loadAdminUsers);
  });
}
function bindAdminUsers(box){
  box.querySelectorAll("[data-role-user]").forEach(function(sel){
    sel.addEventListener("change", function(){
      sel.disabled = true;
      services.adminSetProfileRole(sel.dataset.roleUser, sel.value)
        .then(function(){
          toast(t("roleSaved"));
          loadAdminUsers();
        }).catch(function(err){
          adminError(err);
          loadAdminUsers();
        });
    });
  });
  box.querySelectorAll("[data-delete-user]").forEach(function(btn){
    btn.addEventListener("click", function(){
      if(btn.dataset.confirm !== "1"){
        btn.dataset.confirm = "1";
        btn.textContent = t("deleteUserConfirm");
        return;
      }
      btn.disabled = true;
      services.adminDeleteProfile(btn.dataset.deleteUser)
        .then(loadAdminUsers).catch(adminError);
    });
  });
  box.querySelectorAll("[data-issue-code]").forEach(function(btn){
    btn.addEventListener("click", function(){
      btn.disabled = true;
      services.adminIssueResetCode(btn.dataset.issueCode)
        .then(function(res){
          adminState.issuedCode = res;
          loadAdminUsers();
        }).catch(function(err){
          /* Refused (e.g. the automatic email succeeded in the
             meantime): show why and refresh, so the manual button
             disappears with the new state. */
          adminError(err);
          loadAdminUsers();
        });
    });
  });
  box.querySelectorAll("[data-dismiss-request]").forEach(function(btn){
    btn.addEventListener("click", function(){
      btn.disabled = true;
      services.adminDismissResetRequest(btn.dataset.dismissRequest)
        .then(loadAdminUsers).catch(adminError);
    });
  });
  var copyBtn = $("issued-copy");
  if(copyBtn){
    copyBtn.addEventListener("click", function(){
      var text = $("issued-email-text");
      var done = function(){ toast(t("copied")); };
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text.value).then(done)
          .catch(function(){ text.select(); document.execCommand("copy"); done(); });
      } else {
        text.select();
        document.execCommand("copy");
        done();
      }
    });
  }
  var closeBtn = $("issued-close");
  if(closeBtn){
    closeBtn.addEventListener("click", function(){
      adminState.issuedCode = null;
      loadAdminUsers();
    });
  }
  var emailForm = $("admin-email-form");
  if(emailForm){
    emailForm.addEventListener("submit", function(ev){
      ev.preventDefault();
      var fd = new FormData(emailForm);
      services.adminSaveEmail(String(fd.get("email") || ""))
        .then(function(){
          toast(t("infoSaved"));
          loadAdminUsers();
        })
        .catch(function(err){ formError(emailForm, err); });
    });
  }
  var configForm = $("admin-email-config-form");
  if(configForm){
    configForm.addEventListener("submit", function(ev){
      ev.preventDefault();
      var fd = new FormData(configForm);
      services.adminSaveEmailConfig({
        provider: String(fd.get("provider") || "none"),
        fromEmail: String(fd.get("fromEmail") || ""),
        fromName: String(fd.get("fromName") || ""),
        apiKey: String(fd.get("apiKey") || ""),
        clearApiKey: !!fd.get("clearApiKey"),
      }).then(function(){
        toast(t("emailConfigSaved"));
        loadAdminUsers();
      }).catch(function(err){ formError(configForm, err); });
    });
    var testBtn = $("email-test-btn");
    if(testBtn) testBtn.addEventListener("click", function(){
      testBtn.disabled = true;
      services.adminTestEmail("").then(function(res){
        testBtn.disabled = false;
        var status = $("email-config-status");
        if(status) status.textContent = res.sent
          ? t("emailTestSent",{x:res.to})
          : t("emailTestFailed",{x:res.error||""});
      }).catch(function(err){
        testBtn.disabled = false;
        formError(configForm, err);
      });
    });
  }
}

/* ================= Admin → Messages (restored) =================
   Contact messages from signed-in learners, newest first: read /
   mark unread / delete. The Messages tab shows the unread count. */
function paintUnreadMessagesTab(){
  var btn=document.querySelector("[data-admin-tab='messages']");
  if(!btn) return;
  var label=t("adminTabMessages");
  if(adminState.unreadMessages>0)
    label+=" ("+adminState.unreadMessages+")";
  btn.innerHTML=icon("message")+esc(label);
}
function refreshUnreadMessages(){
  if(!isAdmin) return;
  services.adminListContactMessages().then(function(res){
    adminState.unreadMessages=(res&&res.unreadCount)||0;
    paintUnreadMessagesTab();
  }).catch(function(){});
}
function loadAdminMessages(){
  var box=$("admin-messages");
  if(!box) return;
  services.adminListContactMessages().then(function(res){
    if(!$("admin-messages")) return;
    var messages=res.messages||[];
    adminState.unreadMessages=res.unreadCount||0;
    paintUnreadMessagesTab();
    var html='<p class="sub">'
      +esc(t("messagesCount",{x:messages.length,y:res.unreadCount||0}))
      +"</p>";
    if(!messages.length){
      html+='<p class="sub">'+esc(t("noMessagesYet"))+"</p>";
    } else {
      html+='<div class="admin-list">'
        +messages.map(function(m){
          var meta=[m.username,m.email,
            new Date(m.createdAt).toLocaleString()]
            .filter(Boolean).join(" · ");
          return '<div class="admin-row message-row'
            +(m.isRead?"":" message-unread")+'">'
            +avatarHTML(m.username, m.avatar, "user-avatar")
            +'<span class="admin-row-main"><b>'+esc(m.subject)
            +' <span class="badge voice">'
            +esc(t(m.isRead?"messageRead":"messageUnread"))+"</span>"
            +"</b><small>"+esc(meta)+"</small>"
            +'<span class="contact-message-body">'+esc(m.body)
            +"</span></span>"
            +'<button class="toolbtn" data-message-toggle="'+esc(m.id)
            +'" data-is-read="'+(m.isRead?"1":"0")+'">'
            +esc(t(m.isRead?"markUnread":"markRead"))+"</button>"
            +'<button class="toolbtn alt" data-message-delete="'
            +esc(m.id)+'">'+esc(t("deleteMessage"))+"</button></div>";
        }).join("")+"</div>";
    }
    box.innerHTML=html;
    bindAdminMessages(box);
  }).catch(function(err){
    if(!$("admin-messages")) return;
    box.innerHTML='<p class="form-error" role="alert">'
      +esc(t("messagesLoadFailed"))
      +esc(String((err&&err.message)||err))+"</p>"
      +'<div class="form-actions"><button class="btn primary" type="button" id="messages-retry">'
      +esc(t("retryBtn"))+"</button></div>";
    var retry=$("messages-retry");
    if(retry) retry.addEventListener("click",loadAdminMessages);
  });
}
function bindAdminMessages(box){
  box.querySelectorAll("[data-message-toggle]").forEach(function(btn){
    btn.addEventListener("click",function(){
      btn.disabled=true;
      services.adminUpdateContactMessage(
        btn.dataset.messageToggle,
        btn.dataset.isRead==="1"?"unread":"read",
      ).then(loadAdminMessages).catch(adminError);
    });
  });
  box.querySelectorAll("[data-message-delete]").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(btn.dataset.confirm!=="1"){
        btn.dataset.confirm="1";
        btn.textContent=t("deleteMessageConfirm");
        return;
      }
      btn.disabled=true;
      services.adminUpdateContactMessage(
        btn.dataset.messageDelete,"delete",
      ).then(loadAdminMessages).catch(adminError);
    });
  });
}

function renderMySpace(){
  /* Profile: registration / sign-in for guests, account settings
     for the signed-in user, plus stats, badges and avatar either
     way (guest progress on this device, account progress saved). */
  var el=$("view-myspace"); if(!el) return;
  var dc=doneCount(), total=visibleLessons().length;
  learner.avatar=typeof lessonPrefs.avatar==="number"?lessonPrefs.avatar:-1;
  if(currentUser && typeof currentUser.avatar==="number"
    && currentUser.avatar>=0 && learner.avatar<0)
    learner.avatar=currentUser.avatar;
  var who = currentUser
    ? avatarHTML(currentUser.username, learner.avatar, "myspace-avatar")
      + esc(t("signedInAs", {x: currentUser.username}))
      + (currentUser.isSuperAdmin
          ? ' <span class="admin-badge">'+esc(t("superAdmin"))+"</span>"
          : currentUser.isAdmin
            ? ' <span class="admin-badge">'+esc(t("admin"))+"</span>" : "")
    : (learner.avatar>=0?avatarHTML("",learner.avatar,"myspace-avatar"):icon("heart"))
      + esc(t("yourStats"));
  var html='<div class="wrap"><section class="block" style="margin-top:26px"><h2>'
    +esc(t("myspaceTitle"))+'</h2><p class="sub">'
    +esc(t(currentUser ? "profileSubUser" : "profileSubGuest"))+"</p>"
    /* Sign out right at the top of the Profile when signed in
       (it used to sit below the avatar picker, easy to miss),
       plus the top-bar button on every tab. */
    +(currentUser
      ? '<div class="account-bar"><span class="account-bar-who">'+who+"</span>"
        +(isAdmin && !currentUser.mustChangePassword
          ? '<button type="button" class="btn primary" id="myspace-open-admin">'
            +esc(t("openAdmin"))+"</button>" : "")
        +'<button type="button" class="btn light" id="sign-out-btn">'
        +icon("logout")+esc(t("signOut"))+"</button></div>"
      : "")
    +(currentUser ? accountFormsHTML() : authFormsHTML())
    +'<div class="myspace-card" style="margin-top:18px"><p class="myspace-who">'+who+"</p>"
    +'<div class="myspace-stats"><span>'+icon("star")+"<b>"+fmt(xp)+"</b> XP</span>"
    +"<span>"+esc(t("levelLabel"))+" <b>"+level()+"</b></span>"
    +"<span>"+icon("check")+"<b>"+dc+"/"+total+"</b> "+esc(t("statLessons"))+"</span></div>"
    /* Avatar picker right under the account forms — it used to
       sit below the badges, easy to miss (Lam, 2027-01-01).
       Hidden while the registration form is open: that form has
       its own picker. */
    +((currentUser||authView!=="register")
      ? avatarPickerHTML(learner.avatar,"data-avatar") : "")
    +'<div id="badges-box">'+badgesHTML()+"</div>"
    +"</div></section></div>";
  el.innerHTML=html;
  labelInputs(el);
  wireBadges($("badges-box"));
  /* Duel badges follow the account: refresh them in place. */
  if(currentUser&&!currentUser.mustChangePassword) loadDuels();
  el.querySelectorAll("[data-avatar]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var choice=+btn.dataset.avatar;
      lessonPrefs.avatar=choice;
      learner.avatar=choice;
      persist();
      if(currentUser){
        currentUser.avatar=choice;
        /* Persisted per account (admin included: its avatar is
           saved server-side with its account preferences). */
        services.updateProfileInfo({
          gender: currentUser.gender || "",
          birthDate: currentUser.birthDate || "",
          nationality: currentUser.nationality || "",
          email: currentUser.email || "",
          avatar: choice,
        }).catch(function(){});
      }
      renderNav(); renderMySpace();
      toast(t("avatarSaved"));
    });
  });
  var openAdmin=$("myspace-open-admin");
  if(openAdmin) openAdmin.addEventListener("click",function(){
    renderAdmin(); showView("admin");
  });
  if(currentUser) bindAccountForms(el);
  else bindAuthForms(el);
}

/* ================= Admin (books / volumes / lessons) ================= */
var adminState={tab:"vocab",bookForm:null,lessonForm:null,bookFilter:"all",message:"",lessonDraft:null,lessonDraftKey:null,lessonMeta:null,
  pasteDialogue:"",pasteVocab:"",pasteBusy:"",pasteStatus:"",
  vq:"",vcat:"",vcefr:"",vshow:"all",vlimit:30,lyricsEdit:null,lyricsSearch:"",lyricsFilter:"all",
  lyricsPreview:null,audioScope:"all",audioForce:false,audioEstimate:null,
  backupFileData:null,backupSummary:"",backupStatus:"",backupMode:"merge",
  backupConfirm:false,
  backupSections:{lessons:true,vocabulary:true,playlist:true,lyrics:true,
    extra:true,users:true},
  backupExportSections:{lessons:true,vocabulary:true,playlist:true,
    lyrics:true,extra:true,users:true},
  issuedCode:null,unreadMessages:0,
  logsQuery:"",logsSource:"all",logsLevel:"all",logsPeriod:"all",
  logsEntries:[],logsTotal:0,logsStored:0,logsLoaded:false,
  pkgDraft:null,pkgTestText:"冷風憂憂郁郁心裏吹",pkgTestLang:"",
  pkgTestResult:"",cultureForm:null};
function refreshCatalogAndRender(message){
  return services.refreshCatalog().then(function(cat){
    applyCatalog(cat);
    remapAudioRefs();
    buildEntries();
    renderNav(); renderHome(); renderVocabShell(); renderGamesShell();
    renderAdmin();
    if(message) toast(message);
  });
}
/* Admin changes visible to everyone (Lam, 2026-12-30): every open
   client polls a lightweight version fingerprint of everything the
   admin manages (books, volumes, lessons, vocabulary edits, song
   lyrics, voice settings) and, when it changes, reloads the
   catalogue and re-renders the current view — no manual reload
   needed for learners already on the page. Polling pauses in a
   hidden tab and runs immediately when the tab becomes visible or
   regains focus. Views with in-progress typing (admin editor,
   forms) are not re-rendered under the user's fingers;
   the fresh data applies on their next navigation. */
var catalogVersion=null,catalogSyncBusy=false;
function syncAdminChanges(){
  if(catalogSyncBusy||document.hidden) return;
  catalogSyncBusy=true;
  services.getCatalogVersion().then(function(res){
    var version=res&&res.version;
    if(!version||version===catalogVersion){ catalogSyncBusy=false; return; }
    var first=catalogVersion===null;
    catalogVersion=version;
    if(first){ catalogSyncBusy=false; return; }
    return Promise.all([
      services.refreshCatalog(),
      services.getVoiceStatus().catch(function(){ return null; }),
      services.getModuleSettings().catch(function(){ return null; })
    ]).then(function(results){
      catalogSyncBusy=false;
      applyCatalog(results[0]);
      remapAudioRefs();
      buildEntries();
      if(results[1]) voiceStatus=results[1];
      if(results[2]){
        applyModuleSettings(results[2].settings||moduleSettings,
          view==="admin"&&adminState.tab==="packages");
        if(Array.isArray(results[2].culturalNotes))
          culturalNotes=results[2].culturalNotes;
      }
      if(refreshMusicAdminData) refreshMusicAdminData();
      var typing=document.activeElement
        &&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName||"");
      renderNav();
      if(view==="lessons") renderHome();
      else if(view==="vocab"&&!typing) renderVocabShell();
      else if(view==="grammar"&&!typing) renderGrammarShell();
      else if(view==="culture"&&!typing) renderCultureShell();
      else if(view==="games"&&!typing) renderGamesShell();
      else if(view==="admin"&&!typing) renderAdmin();
      else if(view==="lesson"&&currentLesson>-1&&!typing)
        openLesson(currentLesson,true);
    });
  }).catch(function(){ catalogSyncBusy=false; });
}
setInterval(syncAdminChanges,30000);
document.addEventListener("visibilitychange",function(){
  if(!document.hidden) syncAdminChanges();
});
window.addEventListener("focus",syncAdminChanges);
syncAdminChanges();
function adminError(err){
  toast(String((err&&err.message)||err||t("genericError")));
}
/* ================= Visual lesson editor (no JSON) =================
   The lesson body is edited field by field: dialogue sections line by
   line (speaker / characters / jyutping / optional translation),
   vocabulary categories word by word (characters / jyutping / meaning)
   and grammar-note blocks. The draft keeps the original block order
   and each section's original-recording reference, so saving never
   loses audio. Empty rows/blocks are dropped on save. */
function lessonDraftFromBlocks(blocks){
  var items=[];
  for(var i=0;i<blocks.length;i++){
    var b=blocks[i], next=blocks[i+1];
    if(b[0]==="h"&&next&&next[0]==="s"){
      items.push({kind:"dialogue",title:b[1]||"",audio:next[2]||"",audioFile:next[3]||"",
        rows:(next[1]||[]).map(function(r){return [r[0]||"",r[1]||"",r[2]||"",r[3]||""]})});
      i++;
    } else if(b[0]==="s"){
      items.push({kind:"dialogue",title:"",audio:b[2]||"",audioFile:b[3]||"",
        rows:(b[1]||[]).map(function(r){return [r[0]||"",r[1]||"",r[2]||"",r[3]||""]})});
    } else if(b[0]==="h"&&next&&next[0]==="n"){
      items.push({kind:"notes",title:b[1]||"",notes:(next[1]||[]).slice()});
      i++;
    } else if(b[0]==="n"){
      items.push({kind:"notes",title:"",notes:(b[1]||[]).slice()});
    } else if(b[0]==="c"){
      items.push({kind:"vocab",cat:b[1]||"NOUNS",
        rows:(b[2]||[]).map(function(r){return [r[0]||"",r[1]||"",r[2]||"",r[3]||""]})});
    } else if(b[0]==="h"){
      items.push({kind:"heading",title:b[1]||""});
    }
  }
  return items;
}
function newLessonDraft(){
  return [
    {kind:"dialogue",title:"Dialogue 1",audio:"",audioFile:"",rows:[["","","",""]]},
    {kind:"vocab",cat:"NOUNS",rows:[["","","",""]]}
  ];
}
function ensureLessonDraft(){
  var key=String(adminState.lessonForm);
  if(adminState.lessonDraft&&adminState.lessonDraftKey===key) return adminState.lessonDraft;
  adminState.lessonDraft=adminState.lessonForm==="new"
    ? newLessonDraft()
    : lessonDraftFromBlocks(LESSONS[adminState.lessonForm].b||[]);
  adminState.lessonDraftKey=key;
  return adminState.lessonDraft;
}
function syncLessonDraft(){
  var form=$("admin-lesson-form");
  if(!form||!adminState.lessonDraft) return;
  /* Keep the header fields too: adding/removing a line re-renders the
     form, and typed titles must not be lost. */
  var fd=new FormData(form);
  adminState.lessonMeta={book:+fd.get("book"),vol:+fd.get("vol"),n:+fd.get("n"),
    titleZh:String(fd.get("titleZh")||""),titleEn:String(fd.get("titleEn")||"")};
  form.querySelectorAll("[data-ed-audio-url]").forEach(function(input){
    var item=adminState.lessonDraft[+input.dataset.edAudioUrl];
    if(!item) return;
    var url=input.value.trim();
    if(url){ item.audio=playableAudioUrl(url); item.audioFile=audioUrlLabel(url); }
    else if(/^https?:\/\//.test(item.audio||"")){ item.audio=""; item.audioFile=""; }
  });
  form.querySelectorAll("[data-ed-item]").forEach(function(input){
    var item=adminState.lessonDraft[+input.dataset.edItem];
    if(!item) return;
    var field=input.dataset.edField, row=input.dataset.edRow;
    if(row===undefined||row==="") item[field]=input.value;
    else if(item.rows&&item.rows[+row]) item.rows[+row][+field]=input.value;
    else if(item.notes) item.notes[+row]=input.value;
  });
}
function lessonBlocksFromDraft(items){
  var blocks=[];
  items.forEach(function(item){
    if(item.kind==="dialogue"){
      var rows=item.rows.filter(function(r){return r[1].trim()})
        .map(function(r){
          var row=[r[0].trim(),r[1].trim(),r[2].trim()];
          if(r[3]&&r[3].trim()) row.push(r[3].trim());
          return row;
        });
      if(!rows.length) return;
      if(item.title.trim()) blocks.push(["h",item.title.trim()]);
      var sec=["s",rows];
      if(item.audio){ sec.push(item.audio); if(item.audioFile) sec.push(item.audioFile); }
      blocks.push(sec);
    } else if(item.kind==="vocab"){
      var words=item.rows.filter(function(r){return r[0].trim()})
        .map(function(r){
          var w=[r[0].trim(),r[1].trim(),r[2].trim()];
          if(r[3]&&CEFR_LEVELS.indexOf(r[3])>-1) w.push(r[3]);
          return w;
        });
      if(words.length) blocks.push(["c",(item.cat||"NOUNS").trim().toUpperCase()||"NOUNS",words]);
    } else if(item.kind==="notes"){
      var notes=item.notes.map(function(n){return n.trim()}).filter(Boolean);
      if(!notes.length) return;
      if(item.title.trim()) blocks.push(["h",item.title.trim()]);
      blocks.push(["n",notes]);
    } else if(item.kind==="heading"&&item.title.trim()){
      blocks.push(["h",item.title.trim()]);
    }
  });
  return blocks;
}
var VOCAB_CATS=["NOUNS","VERBS","ADJECTIVES","EXPRESSIONS","CLASSIFIERS","NAMES",
  "NUMERALS","PERSONAL PRONOUNS","DEMONSTRATIVES","TENSES","COUNTRIES","TIME",
  "NEGATION","PROPER NOUNS","INTERROGATIVE FORM","PLACES"];
function edField(itemIdx,rowIdx,field,label,value,extra){
  return '<label class="ed-field">'+esc(label)
    +'<input data-ed-item="'+itemIdx+'"'
    +(rowIdx===null?"":' data-ed-row="'+rowIdx+'"')
    +' data-ed-field="'+field+'" value="'+esc(value||"")+'" '+(extra||"")+"></label>";
}
function lessonEditorHTML(){
  var items=ensureLessonDraft();
  var html='<datalist id="vocab-cats">'
    +VOCAB_CATS.map(function(c){return '<option value="'+c+'">'}).join("")+"</datalist>";
  items.forEach(function(item,idx){
    html+='<div class="ed-block ed-'+item.kind+'"><div class="ed-block-head">'
      +'<span class="ed-block-kind">'+icon(item.kind==="dialogue"?"message":item.kind==="vocab"?"book":"pen")
      +esc(t(item.kind==="dialogue"?"edDialogueSection":item.kind==="vocab"?"edVocabCategory":"edGrammarNotes"))
      +"</span>"
      +'<button type="button" class="toolbtn alt ed-del" data-ed-del-block="'+idx+'" aria-label="'
      +esc(t("edDeleteBlock"))+'">'+esc(t("deleteBtn"))+"</button></div>";
    if(item.kind==="dialogue"){
      html+=edField(idx,null,"title",t("edSectionTitle"),item.title,'maxlength="120"');
      html+='<div class="ed-audio-box"><span class="ed-audio-label">'+icon("headphones")
        +esc(t("edAudioUpload"))+"</span>"
        +'<label class="ed-field ed-audio-url-field">'+esc(t("edAudioUrl"))
        +'<input type="url" data-ed-audio-url="'+idx+'" value="'
        +esc(/^https?:\/\//.test(item.audio||"")?item.audio:"")
        +'" placeholder="'+esc(t("edAudioUrlPh"))
        +'" maxlength="1000" autocapitalize="none" autocorrect="off" spellcheck="false" '
        +'aria-label="'+esc(t("edAudioUrl"))+'"></label>'
        +'<span class="sub ed-audio-hint">'+esc(t("edAudioDriveHint"))+'</span>'
        +(item.audio
          ? '<p class="ed-audio">'+esc(t("edAudioKept"))
            +(item.audioFile?" · "+esc(item.audioFile):"")+"</p>"
            +'<audio class="audiobar ed-audio-preview" controls playsinline preload="metadata" src="'
            +esc(playableAudioUrl(item.audio))+'" aria-label="'+esc(t("edAudioUpload"))+'"></audio>'
            +'<button type="button" class="toolbtn alt" data-ed-audio-remove="'+idx+'">'
            +esc(t("edAudioRemove"))+"</button>"
          : "")
        +'<span class="ed-audio-status" id="ed-audio-status-'+idx+'" role="status"></span></div>';
      item.rows.forEach(function(r,ri){
        html+='<div class="ed-row ed-row-dialogue">'
          +edField(idx,ri,0,t("edSpeaker"),r[0],'maxlength="60"')
          +edField(idx,ri,1,t("edCharacters"),r[1],'maxlength="300"')
          +edField(idx,ri,2,t("edJyutping"),r[2],'maxlength="300" autocapitalize="none" autocorrect="off" spellcheck="false"')
          +edField(idx,ri,3,t("edTranslation"),r[3],'maxlength="400"')
          +'<button type="button" class="ed-remove" data-ed-del-row="'+idx+":"+ri+'" aria-label="'
          +esc(t("edRemove"))+'">✕</button></div>';
      });
      html+='<button type="button" class="toolbtn ed-add" data-ed-add-row="'+idx+'">+ '
        +esc(t("edAddLine"))+"</button>";
    } else if(item.kind==="vocab"){
      html+=edField(idx,null,"cat",t("edCategory"),item.cat,'list="vocab-cats" maxlength="60" autocapitalize="characters"');
      item.rows.forEach(function(r,ri){
        html+='<div class="ed-row ed-row-vocab">'
          +edField(idx,ri,0,t("edCharacters"),r[0],'maxlength="120"')
          +edField(idx,ri,1,t("edJyutping"),r[1],'maxlength="200" autocapitalize="none" autocorrect="off" spellcheck="false"')
          +edField(idx,ri,2,t("edMeaning"),r[2],'maxlength="300"')
          +'<label class="ed-field">'+esc(t("edCefr"))
          +'<select data-ed-item="'+idx+'" data-ed-row="'+ri+'" data-ed-field="3" aria-label="'
          +esc(t("edCefr"))+'"><option value=""'+(!r[3]?" selected":"")+">"+esc(t("edCefrAuto"))+"</option>"
          +CEFR_LEVELS.map(function(l){
              return '<option value="'+l+'"'+(r[3]===l?" selected":"")+">"+l+"</option>";
            }).join("")+"</select></label>"
          +'<button type="button" class="ed-remove" data-ed-del-row="'+idx+":"+ri+'" aria-label="'
          +esc(t("edRemove"))+'">✕</button></div>';
      });
      html+='<button type="button" class="toolbtn ed-add" data-ed-add-row="'+idx+'">+ '
        +esc(t("edAddWord"))+"</button>";
    } else if(item.kind==="notes"){
      html+=edField(idx,null,"title",t("edSectionTitle"),item.title,'maxlength="160"');
      item.notes.forEach(function(n,ri){
        html+='<div class="ed-row ed-row-note"><label class="ed-field">'
          +esc(t("edGrammarNotes"))
          +'<textarea data-ed-item="'+idx+'" data-ed-row="'+ri+'" data-ed-field="note" rows="2" maxlength="2000">'
          +esc(n)+"</textarea></label>"
          +'<button type="button" class="ed-remove" data-ed-del-row="'+idx+":"+ri+'" aria-label="'
          +esc(t("edRemove"))+'">✕</button></div>';
      });
      html+='<button type="button" class="toolbtn ed-add" data-ed-add-row="'+idx+'">+ '
        +esc(t("edAddNote"))+"</button>";
    } else {
      html+=edField(idx,null,"title",t("edSectionTitle"),item.title,'maxlength="160"');
    }
    html+="</div>";
  });
  html+='<div class="form-actions ed-add-blocks">'
    +'<button type="button" class="btn light" data-ed-add-block="dialogue">+ '+esc(t("edAddSection"))+"</button>"
    +'<button type="button" class="btn light" data-ed-add-block="vocab">+ '+esc(t("edAddCategory"))+"</button>"
    +'<button type="button" class="btn light" data-ed-add-block="notes">+ '+esc(t("edAddNotes"))+"</button></div>";
  return html;
}
/* ================= Smart fill from pasted text =================
   The admin pastes a dialogue or a vocabulary list in any format;
   the server analyses it (speakers, jyutping, translations, titles,
   categories, CEFR levels) and the editor fields are prefilled for
   review — nothing is saved until the admin presses Save. If the
   smart analysis is unavailable, a simple local parser handles the
   common one-line-per-replica / one-line-per-word formats. */
function jyutSuperscript(text){
  var sup={1:"¹",2:"²",3:"³",4:"⁴",5:"⁵",6:"⁶"};
  return String(text||"").replace(/([a-z])([1-6])\b/gi,function(m,a,d){
    return a+sup[d];
  });
}
function looksLikeJyutping(text){
  return /^[a-z][a-z0-9\s'’¹²³⁴⁵⁶.-]*$/i.test(text.trim())
    && /[1-6¹²³⁴⁵⁶]/.test(text);
}
function parseDialogueLocal(text){
  var lines=[],titleZh="",titleEn="";
  String(text||"").split(/\r?\n/).forEach(function(raw){
    var line=raw.trim();
    if(!line) return;
    var parts=line.split(/\s*[|\t]\s*/).filter(Boolean);
    var speaker="",chars="",jyut="",translation="";
    if(parts.length>=2&&/[\u4e00-\u9fff]/.test(parts[1]||"")
        &&!/[\u4e00-\u9fff]/.test(parts[0])){
      speaker=parts[0]; chars=parts[1];
      parts.slice(2).forEach(function(part){
        if(!jyut&&looksLikeJyutping(part)) jyut=part;
        else if(!translation) translation=part;
      });
    } else {
      var m=line.match(/^([^:：]{1,30})[:：]\s*(.+)$/);
      var rest=line;
      if(m&&!/[\u4e00-\u9fff]/.test(m[1].replace(/\s/g,""))||m&&m[1].length<=6){
        speaker=m[1].trim(); rest=m[2].trim();
      }
      var sub=rest.split(/\s*[|\t]\s*/).filter(Boolean);
      chars=sub[0]||"";
      sub.slice(1).forEach(function(part){
        if(!jyut&&looksLikeJyutping(part)) jyut=part;
        else if(!translation) translation=part;
      });
      var paren=chars.match(/^(.*?)[（(]([a-z][a-z0-9\s'¹²³⁴⁵⁶.-]*)[）)]\s*$/i);
      if(paren&&looksLikeJyutping(paren[2])){ chars=paren[1].trim(); jyut=paren[2].trim(); }
    }
    if(!/[\u4e00-\u9fff]/.test(chars)){
      if(!lines.length&&!titleEn&&chars.length<=80) titleEn=chars;
      return;
    }
    if(!lines.length&&!speaker&&chars.length<=24&&!/[。！？?!]/.test(chars)
        &&!titleZh){ titleZh=chars; return; }
    lines.push({speaker:speaker,chars:chars,jyut:jyutSuperscript(jyut),
      translation:translation});
  });
  return {titleZh:titleZh,titleEn:titleEn,sectionTitle:"Dialogue",lines:lines,groups:[]};
}
function parseVocabLocal(text){
  var groups={},order=[];
  String(text||"").split(/\r?\n/).forEach(function(raw){
    var line=raw.trim();
    if(!line) return;
    var parts=line.split(/\s*[|\t]\s*/).filter(Boolean);
    if(parts.length===1)
      parts=line.split(/\s{2,}|\s+[-–—:：]\s+/).filter(Boolean);
    var chars="",jyut="",meaning="",category="",cefr="";
    parts.forEach(function(part){
      var p=part.trim();
      if(CEFR_LEVELS.indexOf(p.toUpperCase())>-1) cefr=p.toUpperCase();
      else if(VOCAB_CATS.indexOf(p.toUpperCase())>-1) category=p.toUpperCase();
      else if(!chars&&/[\u4e00-\u9fff]/.test(p)){
        var m=p.match(/^([\u4e00-\u9fff…·]+)\s+(.+)$/);
        if(m&&looksLikeJyutping(m[2])){ chars=m[1]; jyut=m[2]; }
        else chars=p;
      }
      else if(!jyut&&looksLikeJyutping(p)) jyut=p;
      else if(!meaning) meaning=p;
      else meaning+=" — "+p;
    });
    if(!chars) return;
    if(!category) category="NOUNS";
    if(!groups[category]){ groups[category]=[]; order.push(category); }
    groups[category].push({chars:chars,jyut:jyutSuperscript(jyut),
      meaning:meaning,cefr:cefr});
  });
  return {titleZh:"",titleEn:"",sectionTitle:"",lines:[],
    groups:order.map(function(cat){ return {category:cat,words:groups[cat]}; })};
}
function applySmartResult(kind,result){
  syncLessonDraft();
  var items=adminState.lessonDraft||[];
  var meta=adminState.lessonMeta||{};
  if(result.titleZh&&!String(meta.titleZh||"").trim()) meta.titleZh=result.titleZh;
  if(result.titleEn&&!String(meta.titleEn||"").trim()) meta.titleEn=result.titleEn;
  adminState.lessonMeta=meta;
  var count=0;
  if(kind==="dialogue"){
    var rows=(result.lines||[]).filter(function(l){return l.chars&&l.chars.trim()})
      .map(function(l){ return [l.speaker||"",l.chars.trim(),
        jyutSuperscript(l.jyut||""),l.translation||""]; });
    count=rows.length;
    if(count){
      var block={kind:"dialogue",title:result.sectionTitle||"Dialogue",
        audio:"",audioFile:"",rows:rows};
      var emptyIdx=-1;
      items.forEach(function(item,i){
        if(emptyIdx<0&&item.kind==="dialogue"&&!item.audio
            &&item.rows.every(function(r){return !r[1].trim()})) emptyIdx=i;
      });
      if(emptyIdx>-1) items[emptyIdx]=block; else items.push(block);
    }
  } else {
    var newBlocks=[];
    (result.groups||[]).forEach(function(group){
      var words=(group.words||[]).filter(function(w){return w.chars&&w.chars.trim()})
        .map(function(w){ return [w.chars.trim(),jyutSuperscript(w.jyut||""),
          w.meaning||"",CEFR_LEVELS.indexOf(w.cefr)>-1?w.cefr:""]; });
      if(words.length){
        count+=words.length;
        newBlocks.push({kind:"vocab",
          cat:String(group.category||"NOUNS").toUpperCase(),rows:words});
      }
    });
    if(newBlocks.length){
      /* Drop untouched empty vocabulary blocks, keep everything else. */
      items=items.filter(function(item){
        return !(item.kind==="vocab"
          &&item.rows.every(function(r){return !r[0].trim()}));
      });
      items=items.concat(newBlocks);
    }
  }
  adminState.lessonDraft=items;
  return count;
}
function runSmartFill(kind){
  var textEl=$(kind==="dialogue"?"smart-dialogue-text":"smart-vocab-text");
  var text=textEl?textEl.value:"";
  if(kind==="dialogue") adminState.pasteDialogue=text;
  else adminState.pasteVocab=text;
  if(text.replace(/\s/g,"")===""){
    adminState.pasteStatus=t("smartEmpty"); renderAdmin(); return;
  }
  adminState.pasteBusy=kind; adminState.pasteStatus=t("smartWorking");
  renderAdmin();
  services.adminParseLessonPaste(kind,text,lang).then(function(result){
    adminState.pasteBusy="";
    var count=applySmartResult(kind,result||{});
    adminState.pasteStatus=count
      ? t(kind==="dialogue"?"smartDoneDialogue":"smartDoneVocab",{n:count})
      : t("smartNothing");
    renderAdmin();
    var f=$("admin-lesson-form");
    if(f) f.scrollIntoView({block:"start",behavior:"smooth"});
  }).catch(function(){
    adminState.pasteBusy="";
    var local=kind==="dialogue"?parseDialogueLocal(text):parseVocabLocal(text);
    var count=applySmartResult(kind,local);
    adminState.pasteStatus=count
      ? t("smartFailed")+" "+t(kind==="dialogue"?"smartDoneDialogue":"smartDoneVocab",{n:count})
      : t("smartNothing");
    renderAdmin();
    var f=$("admin-lesson-form");
    if(f) f.scrollIntoView({block:"start",behavior:"smooth"});
  });
}
/* ================= Quick vocabulary editor (admin) =================
   Search any existing word and edit it in place — characters, jyutping,
   meaning, category, CEFR level — saved immediately (on leaving the
   field / Enter / changing a select) and applied everywhere through a
   vocab override. Hide/unhide and restore-original live on each row. */
function vqEntry(key){
  return ALL_VOCAB.filter(function(e){
    return e.origChars+"|"+e.origJyut===key;
  })[0]||null;
}
function vqFiltered(){
  var q=adminState.vq.trim();
  var qc=normChars(q), qj=normJyut(q), qt=normText(q);
  var out=ALL_VOCAB.filter(function(e){
    if(adminState.vshow==="modified"&&!e.modified) return false;
    if(adminState.vshow==="deleted"&&!e.deleted) return false;
    if(adminState.vshow==="all"&&e.deleted) return false;
    if(adminState.vcat&&e.cats.indexOf(adminState.vcat)<0) return false;
    if(adminState.vcefr&&e.cefr!==adminState.vcefr) return false;
    if(!q) return true;
    return (qc&&e.nChars.indexOf(qc)>-1)
      ||(qj&&e.nJyut.indexOf(qj)>-1)
      ||(qt&&(e.nTrad.indexOf(qt)>-1||e.nOrig.indexOf(qt)>-1
        ||e.nOrig.indexOf(qc)>-1||e.nOrig.indexOf(qj)>-1));
  });
  out.sort(function(a,b){
    if(qc){
      var ea=a.nChars===qc?0:1, eb=b.nChars===qc?0:1;
      if(ea!==eb) return ea-eb;
    }
    return b.occ-a.occ||cmpStr(a.nJyut,b.nJyut);
  });
  return out;
}
function vqBadgesHTML(e){
  return (e.deleted?'<span class="badge voice">'+esc(t("vqDeletedBadge"))+"</span>":"")
    +(e.modified&&!e.deleted?'<span class="badge doneb">'+esc(t("vqModifiedBadge"))+"</span>":"")
    +'<span class="badge cefr cefr-'+e.cefr.toLowerCase()+'">'+esc(e.cefr)+"</span>";
}
function vqRowHTML(e){
  var key=e.origChars+"|"+e.origJyut;
  var dis=e.deleted?" disabled":"";
  function field(name,label,value,extra,cls){
    return '<label class="vq-field '+(cls||"")+'"><span>'+esc(label)+"</span>"
      +'<input data-vq-field="'+name+'" value="'+esc(value||"")+'" '+(extra||"")+dis+"></label>";
  }
  var lessons=e.lessons.slice(0,4).map(lessonShort).join(" · ")
    +(e.lessons.length>4?" …":"");
  return '<div class="vq-row'+(e.deleted?" vq-is-deleted":"")+'" data-vq-row="'+esc(key)+'">'
    +'<div class="vq-fields">'
    +field("chars",t("edCharacters"),e.chars,'maxlength="200"')
    +field("jyut",t("edJyutping"),e.jyut,'maxlength="300" autocapitalize="none" autocorrect="off" spellcheck="false"')
    +field("meaning",t("edMeaning"),e.trads.join(" ; "),'maxlength="1000"',"vq-f-meaning")
    +field("cat",t("edCategory"),e.cats.join(", "),'list="vq-cats" maxlength="60" autocapitalize="characters"')
    +'<label class="vq-field"><span>'+esc(t("edCefr"))+'</span>'
    +'<select data-vq-field="cefr" aria-label="'+esc(t("edCefr"))+'"'+dis+">"
    +'<option value=""'+(!e.cefrOverride?" selected":"")+">"+esc(t("edCefrAuto"))+"</option>"
    +CEFR_LEVELS.map(function(l){
        return '<option value="'+l+'"'+(e.cefrOverride===l?" selected":"")+">"+l+"</option>";
      }).join("")+"</select></label>"
    +"</div>"
    +'<div class="vq-meta"><span class="vq-badges">'+vqBadgesHTML(e)+"</span>"
    +(lessons?'<span>'+esc(t("vqInLessons",{x:lessons}))+"</span>":"")
    +(e.modified?'<span class="vq-orig">'+esc(t("vqOriginal",{
        x:e.origChars+(e.origJyut?" "+e.origJyut:"")
          +(e.origTrads.length?" — "+e.origTrads.join(" ; "):"")}))+"</span>":"")
    +'<span class="vq-actions">'
    +'<button type="button" class="toolbtn vq-btn" data-say="'+esc(cleanForSpeech(e.chars))
    +'" aria-label="'+esc(t("listenGenerated"))+" "+esc(e.chars)+'">'+icon("volume")+"</button>"
    +(e.modified?'<button type="button" class="toolbtn alt vq-btn" data-vq-reset>'
        +esc(t("vqResetWord"))+"</button>":"")
    +'<button type="button" class="toolbtn alt vq-btn" data-vq-hide>'
    +esc(t(e.deleted?"vqUnhideWord":"vqHideWord"))+"</button>"
    +"</span>"
    +'<span class="vq-status" role="status"></span>'
    +"</div></div>";
}
function vqListHTML(){
  var list=vqFiltered();
  var shown=list.slice(0,adminState.vlimit);
  var html=shown.length?shown.map(vqRowHTML).join("")
    :'<p class="form-note vq-empty">'+esc(t("vqEmpty"))+"</p>";
  if(list.length>shown.length)
    html+='<button type="button" class="btn light vq-more" id="vq-more">'
      +esc(t("vqShowMore"))+" ("+fmt(list.length-shown.length)+")</button>";
  return {html:html,count:list.length};
}
function refreshVqList(){
  var box=$("vq-list"); if(!box) return;
  var r=vqListHTML();
  box.innerHTML=r.html;
  var c=$("vq-count"); if(c) c.textContent=t("vqCount",{n:fmt(r.count)});
  var mod=$("vq-chip-modified-n");
  if(mod) mod.textContent=fmt(ALL_VOCAB.filter(function(e){return e.modified&&!e.deleted}).length);
  var del=$("vq-chip-deleted-n");
  if(del) del.textContent=fmt(ALL_VOCAB.filter(function(e){return e.deleted}).length);
}
function adminVocabHTML(){
  var catCounts={}, cefrCounts={};
  ALL_VOCAB.forEach(function(e){
    e.cats.forEach(function(c){ catCounts[c]=(catCounts[c]||0)+1; });
    cefrCounts[e.cefr]=(cefrCounts[e.cefr]||0)+1;
  });
  var cats=Object.keys(catCounts).sort(cmpStr);
  var r=vqListHTML();
  return '<h3 class="admin-sec">'+esc(t("vqTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("vqSub"))+"</p>"
    +'<datalist id="vq-cats">'
    +cats.concat(VOCAB_CATS.filter(function(c){return !catCounts[c]}))
      .map(function(c){return '<option value="'+esc(c)+'">'}).join("")+"</datalist>"
    +'<div class="sticky-search admin-searchbar">'
    +'<div class="searchbox vq-search">'+icon("search")
    +'<input id="vq-q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'
    +esc(t("vqSearchPh"))+'" aria-label="'+esc(t("vqSearchPh"))+'" value="'+esc(adminState.vq)+'"></div></div>'
    +'<div class="vq-filters">'
    +'<label class="vq-filter"><span>'+esc(t("edCategory"))+'</span>'
    +'<select id="vq-cat" aria-label="'+esc(t("edCategory"))+'"><option value="">'
    +esc(t("allCats"))+"</option>"
    +cats.map(function(c){
        return '<option value="'+esc(c)+'"'+(adminState.vcat===c?" selected":"")+">"
          +esc(catName(c))+" ("+catCounts[c]+")</option>";
      }).join("")+"</select></label>"
    +'<label class="vq-filter"><span>'+esc(t("edCefr"))+'</span>'
    +'<select id="vq-cefr" aria-label="'+esc(t("edCefr"))+'"><option value="">'
    +esc(t("allCefr"))+"</option>"
    +CEFR_LEVELS.map(function(l){
        return '<option value="'+l+'"'+(adminState.vcefr===l?" selected":"")+">"
          +l+" ("+(cefrCounts[l]||0)+")</option>";
      }).join("")+"</select></label>"
    +'<div class="vq-chips" role="group" aria-label="'+esc(t("vqTitle"))+'">'
    +[["all","vqAll"],["modified","vqModified"],["deleted","vqDeleted"]].map(function(p){
        var n=p[0]==="all"?ALL_VOCAB.filter(function(e){return !e.deleted}).length
          :p[0]==="modified"?ALL_VOCAB.filter(function(e){return e.modified&&!e.deleted}).length
          :ALL_VOCAB.filter(function(e){return e.deleted}).length;
        return '<button type="button" class="fchip" data-vq-show="'+p[0]
          +'" aria-pressed="'+(adminState.vshow===p[0])+'">'+esc(t(p[1]))
          +' <span id="vq-chip-'+p[0]+'-n">'+fmt(n)+"</span></button>";
      }).join("")
    +"</div>"
    +'<span class="vq-count" id="vq-count">'+esc(t("vqCount",{n:fmt(r.count)}))+"</span>"
    +"</div>"
    +'<div class="vq-list" id="vq-list">'+r.html+"</div>";
}
function vqApplyLocal(override){
  /* Keep the in-memory catalogue in sync without a full re-render of
     the admin list, so rapid tab-through editing keeps its focus. */
  var list=(catalog.vocabOverrides||[]).filter(function(v){
    return !(v.origChars===override.origChars&&(v.origJyut||"")===override.origJyut);
  });
  if(!override._reset) list.push(override);
  catalog.vocabOverrides=list;
  applyCatalog(catalog);
  remapAudioRefs();
  buildEntries();
  buildSearchIndex();
  renderVocabShell();
  renderGamesShell();
}
function vqSaveRow(rowEl,deletedOverride){
  var key=rowEl.dataset.vqRow;
  var e=vqEntry(key); if(!e) return;
  function val(name){
    var input=rowEl.querySelector('[data-vq-field="'+name+'"]');
    return input?input.value.trim():"";
  }
  var word={
    origChars:e.origChars, origJyut:e.origJyut,
    chars:val("chars"), jyut:val("jyut"), meaning:val("meaning"),
    cat:val("cat").toUpperCase(), cefr:val("cefr"),
    deleted:deletedOverride!==undefined?deletedOverride:!!e.deleted,
  };
  var status=rowEl.querySelector(".vq-status");
  function setStatus(msg,isError){
    if(!status) return;
    status.textContent=msg;
    status.classList.toggle("vq-error",!!isError);
  }
  if(!word.chars){
    setStatus(t("vqCharsRequired"),true);
    var charsInput=rowEl.querySelector('[data-vq-field="chars"]');
    if(charsInput){ charsInput.value=e.chars; charsInput.focus(); }
    return;
  }
  var unchanged=!word.deleted
    &&word.chars===e.origChars&&word.jyut===e.origJyut
    &&word.meaning===e.origTrads.join(" ; ")
    &&word.cat===e.origCats.join(", ").toUpperCase()
    &&word.cefr===e.origCefr;
  setStatus(t("vqSaving"));
  var done=function(){
    vqApplyLocal(unchanged
      ? {origChars:word.origChars,origJyut:word.origJyut,_reset:true}
      : word);
    var fresh=vqEntry(key);
    if(deletedOverride!==undefined||!fresh||!rowEl.isConnected){
      refreshVqList();
      toast(t("savedOk"));
      return;
    }
    /* Update this row in place: badges, original line, reset button. */
    var tmp=document.createElement("div");
    tmp.innerHTML=vqRowHTML(fresh);
    var newRow=tmp.firstChild;
    var newStatus=newRow.querySelector(".vq-status");
    if(newStatus) newStatus.textContent=t("vqSaved");
    rowEl.replaceWith(newRow);
    var mod=$("vq-chip-modified-n");
    if(mod) mod.textContent=fmt(ALL_VOCAB.filter(function(x){return x.modified&&!x.deleted}).length);
  };
  var fail=function(err){
    setStatus(t("vqSaveError"),true);
    adminError(err);
  };
  if(unchanged){
    if(!e.modified){ setStatus(""); return; }
    services.adminResetVocabOverride(word.origChars,word.origJyut)
      .then(done).catch(fail);
  } else {
    services.adminSaveVocabOverride(word).then(done).catch(fail);
  }
}
function bindAdminVocab(){
  var list=$("vq-list"); if(!list) return;
  var q=$("vq-q"), debounce=null;
  if(q) q.addEventListener("input",function(){
    clearTimeout(debounce);
    var v=q.value;
    debounce=setTimeout(function(){
      adminState.vq=v; adminState.vlimit=30; refreshVqList();
    },120);
  });
  var cat=$("vq-cat");
  if(cat) cat.addEventListener("change",function(){
    adminState.vcat=cat.value; adminState.vlimit=30; refreshVqList();
  });
  var cefr=$("vq-cefr");
  if(cefr) cefr.addEventListener("change",function(){
    adminState.vcefr=cefr.value; adminState.vlimit=30; refreshVqList();
  });
  document.querySelectorAll("[data-vq-show]").forEach(function(btn){
    btn.addEventListener("click",function(){
      adminState.vshow=btn.dataset.vqShow; adminState.vlimit=30;
      document.querySelectorAll("[data-vq-show]").forEach(function(b){
        b.setAttribute("aria-pressed",String(b===btn));
      });
      refreshVqList();
    });
  });
  list.addEventListener("change",function(ev){
    var input=ev.target.closest("[data-vq-field]");
    if(!input) return;
    var row=input.closest("[data-vq-row]");
    if(row) vqSaveRow(row);
  });
  list.addEventListener("keydown",function(ev){
    if(ev.key==="Enter"&&ev.target.closest("[data-vq-field]")){
      ev.preventDefault();
      ev.target.blur(); /* blur fires change -> immediate save */
    }
  });
  list.addEventListener("click",function(ev){
    if(ev.target.closest("#vq-more")){
      adminState.vlimit+=30; refreshVqList(); return;
    }
    var hide=ev.target.closest("[data-vq-hide]");
    if(hide){
      var row=hide.closest("[data-vq-row]");
      var e=row&&vqEntry(row.dataset.vqRow);
      if(row&&e) vqSaveRow(row,!e.deleted);
      return;
    }
    var reset=ev.target.closest("[data-vq-reset]");
    if(reset){
      var rrow=reset.closest("[data-vq-row]");
      var re=rrow&&vqEntry(rrow.dataset.vqRow);
      if(!rrow||!re) return;
      if(!reset.dataset.confirming){
        reset.dataset.confirming="1";
        var old=reset.textContent;
        reset.textContent=t("vqResetWord")+" ?";
        setTimeout(function(){
          if(reset.isConnected){ reset.dataset.confirming=""; reset.textContent=old; }
        },3500);
        return;
      }
      services.adminResetVocabOverride(re.origChars,re.origJyut).then(function(){
        vqApplyLocal({origChars:re.origChars,origJyut:re.origJyut,_reset:true});
        refreshVqList();
        toast(t("restoredOk"));
      }).catch(adminError);
    }
  });
}
/* Song preview in the admin lyrics area: listen to the song (its
   YouTube video) while adding/editing its lyrics, without leaving
   the admin tab or starting the main playlist player. */
function songPreviewHTML(videoId,title){
  return '<div class="song-preview"><iframe title="'
    +esc(t("songPreviewTitle",{title:title||videoId}))+'"'
    +' src="https://www.youtube-nocookie.com/embed/'+esc(videoId)
    +'?autoplay=1&playsinline=1&rel=0"'
    +' allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"'
    +' allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
}
function toggleSongPreview(videoId){
  if(adminState.lyricsPreview===videoId){
    adminState.lyricsPreview=null;
    return;
  }
  adminState.lyricsPreview=videoId;
  /* Never two songs at once: pause the playlist player. */
  if(musicState.playing&&musicPlayer&&musicPlayer.pauseVideo){
    musicState.wantPlaying=false; musicExplicitStart=false;
    try{ musicPlayer.pauseVideo(); }catch(e){}
    updateMediaSession();
  }
}

/* Audio generation / preload panel (Admin -> Settings). */
function audioPreloadHTML(){
  var scopes=[["lessons","audioScopeLessons"],["vocab","audioScopeVocab"],
    ["games","audioScopeGames"],["all","audioScopeAll"]];
  return '<h3 class="admin-sec">'+esc(t("audioPreloadTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("audioPreloadSub"))+"</p>"
    +'<p class="sub">'+esc(t("audioPreloadBackground"))+"</p>"
    +(voiceStatus.configured?""
      :'<p class="admin-warning" role="status">'+icon("zap")
        +esc(t("audioPreloadNotConfigured"))+"</p>")
    +'<p class="voice-status" id="audio-cache-status"></p>'
    +'<div class="lyrics-filter-chips" role="group" aria-label="'
    +esc(t("audioPreloadTitle"))+'">'
    +scopes.map(function(pair){
      return '<button type="button" class="fchip" data-audio-scope="'+pair[0]
        +'" aria-pressed="'+(adminState.audioScope===pair[0])+'">'
        +esc(t(pair[1]))+"</button>";
    }).join("")+"</div>"
    +'<p class="sub" id="audio-preload-estimate"></p>'
    +'<label class="checkline"><input type="checkbox" id="audio-preload-force"'
    +(adminState.audioForce?" checked":"")+"> "
    +esc(t("audioPreloadForce"))+"</label>"
    +'<div class="audio-progress" aria-hidden="true"><span id="audio-progress-bar"></span></div>'
    +'<p class="voice-status" id="audio-preload-status" role="status" aria-live="polite"></p>'
    +'<div class="form-actions">'
    +'<button type="button" class="btn primary" id="audio-preload-start">'
    +icon("headphones")+esc(t("audioPreloadStart"))+"</button>"
    +'<button type="button" class="btn light" id="audio-preload-pause" hidden>'
    +esc(t("audioPreloadPause"))+"</button>"
    +'<button type="button" class="btn light" id="audio-preload-resume" hidden>'
    +esc(t("audioPreloadResume"))+"</button>"
    +'<button type="button" class="btn light" id="audio-preload-cancel" hidden>'
    +esc(t("audioPreloadCancel"))+"</button>"
    +"</div>";
}
function paintAudioPreload(){
  var status=$("audio-preload-status");
  if(!status) return;
  var estimate=$("audio-preload-estimate");
  if(estimate&&adminState.audioEstimate
    &&adminState.audioEstimate.scope===adminState.audioScope)
    estimate.textContent=t("audioPreloadEstimate",{
      n:fmt(adminState.audioEstimate.count),
      c:fmt(adminState.audioEstimate.chars)});
  var bar=$("audio-progress-bar");
  var pct=audioPreload.total
    ?Math.round((audioPreload.done+audioPreload.failed)/audioPreload.total*100):0;
  if(bar) bar.style.width=pct+"%";
  var start=$("audio-preload-start"),pause=$("audio-preload-pause"),
    resume=$("audio-preload-resume"),cancel=$("audio-preload-cancel");
  var active=audioPreload.running||audioPreload.queue.length>0;
  if(start) start.hidden=active;
  if(pause) pause.hidden=!active||audioPreload.paused;
  if(resume) resume.hidden=!active||!audioPreload.paused;
  if(cancel) cancel.hidden=!active;
  document.querySelectorAll("[data-audio-scope]").forEach(function(btn){
    btn.setAttribute("aria-pressed",
      String(btn.dataset.audioScope===adminState.audioScope));
  });
  if(audioPreload.lastReason==="not_configured"&&!voiceStatus.configured)
    status.textContent=t("audioPreloadNotConfigured");
  else if(audioPreload.lastReason==="daily_limit")
    status.textContent=t("audioPreloadDailyLimit")
      +" "+t("audioPreloadProgress",{done:fmt(audioPreload.done),
        total:fmt(audioPreload.total),failed:fmt(audioPreload.failed)});
  else if(audioPreload.cancelled)
    status.textContent=t("audioPreloadStopped");
  else if(audioPreload.total>0&&!active
    &&audioPreload.done+audioPreload.failed>=audioPreload.total)
    status.textContent=t("audioPreloadDone",{done:fmt(audioPreload.done),
      total:fmt(audioPreload.total)});
  else if(audioPreload.total>0)
    status.textContent=t("audioPreloadProgress",{done:fmt(audioPreload.done),
      total:fmt(audioPreload.total),failed:fmt(audioPreload.failed)});
  else status.textContent="";
}
function bindAudioPreload(){
  if(!$("audio-preload-start")) return;
  function computeEstimate(){
    var items=collectAudioItems(adminState.audioScope);
    if(!voiceStatus.configured)
      items=items.filter(function(item){ return item.kind==="file"; });
    var est=audioItemsEstimate(items);
    adminState.audioEstimate={scope:adminState.audioScope,
      count:est.count,chars:est.chars};
  }
  computeEstimate();
  audioPreload.onUpdate=paintAudioPreload;
  paintAudioPreload();
  services.adminAudioCacheStatus().then(function(res){
    var el=$("audio-cache-status");
    if(el&&res) el.textContent=t("audioCacheStatus",{
      n:fmt(res.cachedAudios),used:fmt(res.usedToday),limit:fmt(res.dailyLimit)});
  }).catch(function(){});
  document.querySelectorAll("[data-audio-scope]").forEach(function(btn){
    btn.addEventListener("click",function(){
      adminState.audioScope=btn.dataset.audioScope;
      computeEstimate();
      paintAudioPreload();
    });
  });
  var force=$("audio-preload-force");
  if(force) force.addEventListener("change",function(){
    adminState.audioForce=force.checked;
  });
  $("audio-preload-start").addEventListener("click",function(){
    audioPreload.onUpdate=paintAudioPreload;
    startAudioPreload(adminState.audioScope,adminState.audioForce);
    paintAudioPreload();
  });
  $("audio-preload-pause").addEventListener("click",function(){
    audioPreload.paused=true;
    paintAudioPreload();
  });
  $("audio-preload-resume").addEventListener("click",function(){
    audioPreload.paused=false;
    audioPreload.cancelled=false;
    runAudioPreloadQueue();
    paintAudioPreload();
  });
  $("audio-preload-cancel").addEventListener("click",function(){
    audioPreload.cancelled=true;
    audioPreload.paused=false;
    audioPreload.queue=[];
    paintAudioPreload();
  });
}

/* Backup export / restore (Admin -> Backup). The server export is
   enriched here with the built-in lessons, vocabulary and playlist
   snapshot from the bundle, so the downloaded file is complete. */
function backupCountsOf(backup){
  var content=(backup&&backup.content)||{};
  return {
    lessons:Array.isArray(content.lessons)?content.lessons.length:0,
    vocab:Array.isArray(content.vocabulary)?content.vocabulary.length:0,
    tracks:content.playlist&&Array.isArray(content.playlist.tracks)
      ?content.playlist.tracks.length:0,
    lyrics:Array.isArray(content.lyrics)?content.lyrics.length:0,
    users:backup&&backup.users&&Array.isArray(backup.users.profiles)
      ?backup.users.profiles.length:0,
  };
}
function buildBackupFile(serverBackup,chosen){
  chosen=chosen||{lessons:true,vocabulary:true,playlist:true,lyrics:true,
    extra:true,users:true};
  var backup=JSON.parse(JSON.stringify(serverBackup||{}));
  backup.format="my-cantonese-materials-backup";
  backup.version=1;
  backup.exportedAt=new Date().toISOString();
  backup.content=backup.content||{};
  backup.sections=Object.keys(chosen).filter(function(k){return chosen[k];});
  if(!chosen.lessons){ backup.content.books=[]; backup.content.volumes=[];
    backup.content.lessons=[]; }
  if(!chosen.vocabulary) backup.content.vocabulary=[];
  if(!chosen.lyrics){ backup.content.lyrics=[];
    backup.content.deletedLyrics=[]; }
  if(!chosen.extra) backup.extra={settings:{},culturalNotes:[]};
  if(!chosen.users) backup.users={profiles:[],admin:null,
    contactMessages:[],duels:[],friendships:[]};
  if(chosen.lessons) backup.content.books=BOOKS.map(function(title,slot){
    return {slot:slot,title:title||bookTitle(slot),meta:BOOK_META[slot]||"",
      deleted:!!deletedBooks[slot]};
  }).filter(function(b){ return b.title; });
  if(chosen.lessons&&(!Array.isArray(backup.content.volumes)||!backup.content.volumes.length)){
    var seen={},volumes=[];
    DATA.lessons.forEach(function(meta){
      var key=meta.book+"-"+meta.vol;
      if(seen[key]) return;
      seen[key]=1;
      volumes.push({bookSlot:meta.book,vol:meta.vol,
        label:volumeLabels[key]||"",deleted:false});
    });
    backup.content.volumes=volumes;
  }
  if(chosen.lessons) backup.content.lessons=LESSONS.map(function(L,i){
    if(!L.t&&!catalogLessonSlots[i]) return null;
    var body=JSON.parse(JSON.stringify(L.b||[]));
    body.forEach(function(b){
      if(b[0]==="s"&&b[2]){
        var file=b[3]||String(b[2]).split(/[?#]/)[0].split("/").pop();
        if(file&&AUDIO[file]){ b[2]="assets/audio/"+file; b[3]=file; }
      }
    });
    var meta=DATA.lessons[i]||{book:0,vol:1,n:i+1};
    return {slot:i,bookSlot:meta.book,vol:meta.vol,n:meta.n,
      titleZh:L.t,titleEn:L.e||"",body:body,
      deleted:!!deletedLessons[i],overlay:!!catalogLessonSlots[i],
      builtin:i<41};
  }).filter(Boolean);
  if(chosen.vocabulary) backup.content.vocabulary=ALL_VOCAB.map(function(e){
    return {origChars:e.origChars,origJyut:e.origJyut,chars:e.chars,
      jyut:e.jyut,meanings:e.trads.slice(),cats:e.cats.slice(),
      cefr:e.cefr||"",lessons:e.lessons.slice(),occ:e.occ,
      deleted:!!e.deleted,modified:!!e.modified};
  });
  var serverTracks=backup.content.playlist
    &&Array.isArray(backup.content.playlist.tracks)
    ?backup.content.playlist.tracks:[];
  var tracks=!chosen.playlist?[]
    :(serverTracks.length?serverTracks:preloadedPlaylistTracks());
  backup.content.playlist={id:MUSIC_PLAYLIST_ID,url:MUSIC_PLAYLIST_URL,
    tracks:tracks.map(function(tr){
      return {videoId:tr.videoId,title:tr.title,artist:tr.artist||"",
        album:tr.album||"",year:tr.year||""};
    })};
  if(!Array.isArray(backup.content.lyrics)) backup.content.lyrics=[];
  return backup;
}
function backupHTML(){
  var sections=[["lessons","backupSectionLessons"],
    ["vocabulary","backupSectionVocab"],["playlist","backupSectionPlaylist"],
    ["lyrics","backupSectionLyrics"],
    ["extra","backupSectionExtra"],["users","backupSectionUsers"]];
  var html='<h3 class="admin-sec">'+esc(t("backupTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("backupSub"))+"</p>"
    +'<p class="admin-warning" role="note">'+icon("zap")
    +esc(t("backupPrivacy"))+"</p>"
    +'<fieldset class="backup-fieldset"><legend>'
    +esc(t("backupExportSections"))+"</legend>"
    +sections.map(function(pair){
      return '<label class="checkline"><input type="checkbox"'
        +' data-backup-export-section="'+pair[0]+'"'
        +(adminState.backupExportSections[pair[0]]?" checked":"")+"> "
        +esc(t(pair[1]))+"</label>";
    }).join("")+"</fieldset>"
    +'<p class="form-error" id="backup-export-error" role="alert" hidden></p>'
    +'<div class="form-actions"><button type="button" class="btn primary"'
    +' id="backup-export">'+icon("layers")+esc(t("backupExport"))+"</button></div>"
    +'<h3 class="admin-sec">'+esc(t("backupRestoreTitle"))+"</h3>"
    +'<label>'+esc(t("backupChooseFile"))
    +'<input type="file" id="backup-file" accept=".json,application/json"'
    +' aria-label="'+esc(t("backupChooseFile"))+'"></label>'
    +'<p class="voice-status" id="backup-summary" role="status" aria-live="polite">'
    +esc(adminState.backupSummary||"")+"</p>"
    +'<fieldset class="backup-fieldset"><legend>'+esc(t("backupMode"))+"</legend>"
    +'<label class="checkline"><input type="radio" name="backup-mode" value="merge"'
    +(adminState.backupMode==="merge"?" checked":"")+"> "
    +esc(t("backupModeMerge"))+"</label>"
    +'<label class="checkline"><input type="radio" name="backup-mode" value="replace"'
    +(adminState.backupMode==="replace"?" checked":"")+"> "
    +esc(t("backupModeReplace"))+"</label></fieldset>"
    +(adminState.backupMode==="replace"
      ?'<p class="admin-warning" role="alert">'+icon("zap")
        +esc(t("backupReplaceWarning"))+"</p>":"")
    +'<fieldset class="backup-fieldset"><legend>'+esc(t("backupSections"))+"</legend>"
    +sections.map(function(pair){
      return '<label class="checkline"><input type="checkbox"'
        +' data-backup-section="'+pair[0]+'"'
        +(adminState.backupSections[pair[0]]?" checked":"")+"> "
        +esc(t(pair[1]))+"</label>";
    }).join("")+"</fieldset>"
    +'<p class="form-error" id="backup-error" role="alert" hidden></p>'
    +'<p class="voice-status" id="backup-status" role="status" aria-live="polite">'
    +esc(adminState.backupStatus||"")+"</p>"
    +'<div class="form-actions"><button type="button" class="btn primary"'
    +' id="backup-restore">'
    +esc(t(adminState.backupConfirm?"backupRestoreConfirm":"backupRestore"))
    +"</button></div>";
  return html;
}
function bindBackup(){
  var exportBtn=$("backup-export");
  if(!exportBtn) return;
  document.querySelectorAll("[data-backup-export-section]")
    .forEach(function(box){
      box.addEventListener("change",function(){
        adminState.backupExportSections[box.dataset.backupExportSection]
          =box.checked;
      });
    });
  exportBtn.addEventListener("click",function(){
    var chosen=adminState.backupExportSections;
    var names=Object.keys(chosen).filter(function(k){return chosen[k];});
    var errEl=$("backup-export-error");
    if(!names.length){
      if(errEl){ errEl.textContent=t("backupNoSection"); errEl.hidden=false; }
      return;
    }
    if(errEl) errEl.hidden=true;
    exportBtn.disabled=true;
    exportBtn.textContent=t("backupExporting");
    services.adminExportBackup(chosen).then(function(res){
      var backup=buildBackupFile(res.backup,chosen);
      var counts=backupCountsOf(backup);
      var stamp=new Date().toISOString().slice(0,16).replace(/[:T]/g,"-");
      var label=names.length===6?"full":names.join("+");
      var blob=new Blob([JSON.stringify(backup,null,2)],
        {type:"application/json"});
      var url=URL.createObjectURL(blob);
      var link=document.createElement("a");
      link.href=url;
      link.download="my-cantonese-materials-backup-"+stamp+"-"+label+".json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); },4000);
      adminState.backupStatus=t("backupExported",counts);
      toast(adminState.backupStatus);
      renderAdmin();
    }).catch(function(err){
      exportBtn.disabled=false;
      exportBtn.textContent=t("backupExport");
      adminError(err&&err.message?err:new Error(t("backupExportFailed")));
    });
  });
  var fileInput=$("backup-file");
  if(fileInput) fileInput.addEventListener("change",function(){
    var file=fileInput.files&&fileInput.files[0];
    var errEl=$("backup-error");
    if(!file) return;
    file.text().then(function(text){
      var data=null;
      try{ data=JSON.parse(text); }catch(e){ data=null; }
      if(!data||data.format!=="my-cantonese-materials-backup"
        ||data.version!==1){
        adminState.backupFileData=null;
        adminState.backupSummary="";
        if(errEl){ errEl.textContent=t("backupFileInvalid"); errEl.hidden=false; }
        return;
      }
      adminState.backupFileData=data;
      adminState.backupConfirm=false;
      var counts=backupCountsOf(data);
      counts.date=data.exportedAt
        ?new Date(data.exportedAt).toLocaleString():file.name;
      adminState.backupSummary=t("backupFileSummary",counts);
      if(errEl) errEl.hidden=true;
      renderAdmin();
    }).catch(function(){
      if(errEl){ errEl.textContent=t("backupFileInvalid"); errEl.hidden=false; }
    });
  });
  document.querySelectorAll("[name='backup-mode']").forEach(function(radio){
    radio.addEventListener("change",function(){
      adminState.backupMode=radio.value;
      adminState.backupConfirm=false;
      renderAdmin();
    });
  });
  document.querySelectorAll("[data-backup-section]").forEach(function(box){
    box.addEventListener("change",function(){
      adminState.backupSections[box.dataset.backupSection]=box.checked;
      adminState.backupConfirm=false;
    });
  });
  var restoreBtn=$("backup-restore");
  if(restoreBtn) restoreBtn.addEventListener("click",function(){
    var errEl=$("backup-error");
    if(!adminState.backupFileData){
      if(errEl){ errEl.textContent=t("backupNoFile"); errEl.hidden=false; }
      return;
    }
    if(adminState.backupMode==="replace"&&!adminState.backupConfirm){
      adminState.backupConfirm=true;
      renderAdmin();
      return;
    }
    restoreBtn.disabled=true;
    restoreBtn.textContent=t("backupRestoring");
    var data=adminState.backupFileData;
    services.adminImportBackup(adminState.backupMode,
      adminState.backupSections,data).then(function(res){
      adminState.backupConfirm=false;
      if(adminState.backupSections.playlist&&data.content
        &&data.content.playlist
        &&Array.isArray(data.content.playlist.tracks)
        &&data.content.playlist.tracks.length)
        saveDevicePlaylistTracks(data.content.playlist.tracks);
      var c=res.counts||{};
      adminState.backupStatus=t("backupRestored",{
        lessons:c.lessons||0,vocab:c.vocabulary||0,
        tracks:c.playlistTracks||0,lyrics:c.lyrics||0,
        users:c.users||0});
      if(res.warnings&&res.warnings.length)
        adminState.backupStatus+=" "+t("backupWarnings",
          {x:res.warnings.join(" ")});
      return services.getVoiceStatus().then(function(status){
        voiceStatus=status;
      }).catch(function(){}).then(function(){
        return refreshCatalogAndRender(adminState.backupStatus);
      });
    }).catch(function(err){
      restoreBtn.disabled=false;
      restoreBtn.textContent=t("backupRestore");
      if(errEl){
        errEl.textContent=t("backupRestoreFailed",
          {x:String((err&&err.message)||err||"")});
        errEl.hidden=false;
      }
    });
  });
}

/* ---- Admin → Packages & notes ----
   Every installed language package / offline module with version,
   coverage and enable/disable + options, the honest NMT note, a
   live test of the lyrics pipeline, and the administrator's
   Canton / Hong Kong cultural notes. */
function packageNameDesc(id){
  var map={course:["pkgCourse","pkgCourseDesc"],
    toJyutping:["pkgToJyutping","pkgToJyutpingDesc"],
    ccCedict:["pkgCedict","pkgCedictDesc"],
    expressions:["pkgExpressions","pkgExpressionsDesc"],
    improved:["pkgImproved","pkgImprovedDesc"],
    postProcessing:["pkgPost","pkgPostDesc"],
    fallback:["pkgFallback","pkgFallbackDesc"],
    teacherRegion:["pkgTeacherRegion","pkgTeacherRegionDesc"],
    translationMemory:["pkgTranslationMemory","pkgTranslationMemoryDesc"],
    nmtBrowser:["pkgNmt","pkgNmtDesc"]};
  return map[id]||null;
}
function packagesAdminHTML(){
  if(!adminState.pkgDraft)
    adminState.pkgDraft=JSON.parse(JSON.stringify(moduleSettings));
  var draft=adminState.pkgDraft;
  var switchHTML=function(section,label){
    var on=!!(draft[section]&&draft[section].enabled);
    return '<label class="pkg-switch"><input type="checkbox" data-pkg-enabled="'
      +section+'"'+(on?" checked":"")+' aria-label="'+esc(label)+' — '
      +esc(t(on?"packageEnabled":"packageDisabled"))+'">'
      +'<span class="pkg-switch-track" aria-hidden="true"></span>'
      +'<span data-pkg-state="'+section+'">'
      +esc(t(on?"packageEnabled":"packageDisabled"))+"</span></label>";
  };
  var optionsHTML=function(id){
    if(id==="toJyutping") return '<div class="pkg-options">'
      +'<label class="pkg-check"><input type="checkbox" data-pkg-opt="literaryFirst"'
      +(draft.toJyutping.literaryFirst?" checked":"")+"> "
      +esc(t("literaryFirst"))+"</label>"
      +'<p class="sub">'+esc(t("literaryFirstDesc"))+"</p></div>";
    if(id==="ccCedict") return '<div class="pkg-options">'
      +'<label>'+esc(t("cedictMaxLen"))
      +'<input type="number" min="1" max="10" step="1" data-pkg-opt="cedictMaxLen" value="'
      +draft.ccCedict.maxWordLength+'"></label>'
      +'<label class="pkg-check"><input type="checkbox" data-pkg-opt="cedictFilter"'
      +(draft.ccCedict.filterProperNouns?" checked":"")+"> "
      +esc(t("cedictFilter"))+"</label>"
      +'<p class="sub">'+esc(t(cedictDict?"cedictLoaded":"cedictNotLoaded"))
      +"</p></div>";
    if(id==="expressions") return '<div class="pkg-options"><p class="sub">'
      +EXPRESSIONS.length+" "+esc(t("pkgExpressions"))+"</p></div>";
    if(id==="translationMemory"){
      var stats=buildOfflineDict().tmStats||{total:0,vocab:0,sentences:0,lyrics:0};
      return '<div class="pkg-options"><p class="sub" role="status">'
        +esc(t("tmSegments",{n:stats.total,v:stats.vocab,
          s:stats.sentences,l:stats.lyrics}))+"</p></div>";
    }
    if(id==="nmtBrowser") return '<div class="pkg-options">'
      +'<p class="sub" role="status" data-nmt-webgpu>'
      +esc(t(webGpuAvailable()?"nmtWebgpuYes":"nmtWebgpuNo"))+"</p>"
      +'<p class="sub" role="note" data-nmt-runtime-note>'
      +esc(t("nmtRuntimeMissing"))+"</p>"
      +'<label>'+esc(t("nmtTimeout"))
      +'<input type="number" min="1000" max="60000" step="500" data-pkg-opt="nmtTimeout" value="'
      +draft.nmt.timeoutMs+'"></label>'
      +'<label>'+esc(t("nmtConfidenceThreshold"))
      +'<input type="number" min="-6" max="0" step="0.1" data-pkg-opt="nmtConfidenceThreshold" value="'
      +draft.nmt.confidenceThreshold+'"></label>'
      +'<label>'+esc(t("nmtBackend"))
      +'<select data-pkg-opt="nmtBackend">'
      +[["auto","nmtBackendAuto"],["webgpu","nmtBackendWebgpu"],
        ["wasm","nmtBackendWasm"]].map(function(pair){
          return '<option value="'+pair[0]+'"'
            +((draft.nmt.backend||"auto")===pair[0]?" selected":"")
            +">"+esc(t(pair[1]))+"</option>";
        }).join("")
      +"</select></label>"
      +(draft.nmt.backend==="wasm"
        ?'<p class="sub" role="alert">⚠ '
          +esc(t("nmtBackendWasmWarning"))+"</p>":"")
      +"</div>";
    if(id==="nmtHyMt"||id==="nmtTokenizer"){
      var modelId=id==="nmtHyMt"?"hyMt":"tokenizer";
      var model=nmtModels()
        .filter(function(m){ return m.id===modelId; })[0];
      return '<div class="pkg-options" data-nmt-model="'+modelId+'">'
        +'<p class="sub" data-nmt-state role="status">'
        +esc(t("nmtStateNotInstalled"))
        +(model&&model.approxBytes
          ?" · "+esc(t("nmtApproxSize",{size:formatBytes(model.approxBytes)})):"")
        +"</p>"
        +'<progress data-nmt-progress max="100" value="0" hidden '
        +'aria-label="'+esc(model?model.label:id)+'"></progress>'
        +'<div class="form-actions">'
        +(model&&model.repo
          ?'<button type="button" class="btn jade" data-nmt-download="'+modelId+'">'
            +esc(t("nmtDownload"))+"</button>"
            +'<button type="button" class="btn light" data-nmt-delete="'+modelId+'" hidden>'
            +esc(t("nmtDelete"))+"</button>"
          :"")
        +"</div></div>";
    }
    if(id==="improved") return '<div class="pkg-options">'
      +'<label>'+esc(t("lowConfThreshold"))
      +'<input type="number" min="0" max="100" step="1" data-pkg-opt="lowConfThreshold" value="'
      +draft.improved.lowConfidenceThreshold+'"></label>'
      +'<label class="pkg-check"><input type="checkbox" data-pkg-opt="showLowConf"'
      +(draft.improved.showLowConfidence?" checked":"")+"> "
      +esc(t("showLowConf"))+"</label></div>";
    return "";
  };
  var html='<h3 class="admin-sec">'+esc(t("packagesTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("packagesSub"))+"</p>"
    +'<p class="admin-warning" role="note">'+icon("zap")
    +esc(t("packageNmtNote"))+"</p>"
    +'<div class="pkg-list">'
    +PACKAGE_REGISTRY.map(function(pkg){
      var nd=packageNameDesc(pkg.id);
      var name=nd?t(nd[0]):pkg.name;
      var desc=nd?t(nd[1]):pkg.coverage;
      return '<section class="pkg-card'+(pkg.installed?"":" pkg-missing")+'">'
        +'<div class="pkg-head"><div class="pkg-title"><b>'+esc(name)+"</b>"
        +'<small>'+esc(t("packageVersion"))+" "+esc(pkg.version)
        +" · "+esc(pkg.coverage)+"</small></div>"
        +'<span class="badge '+(pkg.installed?"voice":"lyrics-low-badge")+'"'
        +' data-pkg-badge="'+esc(pkg.id)+'">'
        +esc((pkg.id==="nmtHyMt"||pkg.id==="nmtTokenizer")
          ?t("nmtDiagChecking")
          :t(pkg.installed?"packageInstalled":"packageNotInstalled"))
        +"</span></div>"
        +'<p class="sub">'+esc(desc)+"</p>"
        +((pkg.id==="nmtBrowser"&&pkg.section)
          ?switchHTML(pkg.section,name)
          :(pkg.installed&&pkg.section&&pkg.section!=="nmt"
            ?switchHTML(pkg.section,name):""))
        +(pkg.section?optionsHTML(pkg.id):"")
        +"</section>";
    }).join("")
    +"</div>"
    +'<p class="form-error" id="pkg-error" role="alert" hidden></p>'
    +'<div class="form-actions">'
    +'<button type="button" class="btn primary" id="pkg-save">'
    +esc(t("packageSave"))+"</button>"
    +'<button type="button" class="btn light" id="pkg-reset">'
    +esc(t("packageReset"))+"</button></div>"
    +'<h3 class="admin-sec">'+esc(t("packageTestTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("packageTestSub"))+"</p>"
    +'<div class="edit-form admin-form">'
    +'<label>'+esc(t("lyrics"))
    +'<textarea id="pkg-test-text" rows="3" maxlength="500">'
    +esc(adminState.pkgTestText||"冷風憂憂郁郁心裏吹")+"</textarea></label>"
    +'<label>'+esc(t("lyricsEditorLang"))
    +'<select id="pkg-test-lang">'
    +[["en","EN"],["fr","FR"],["zh","中文"]].map(function(pair){
      return '<option value="'+pair[0]+'"'
        +((adminState.pkgTestLang||lang)===pair[0]?" selected":"")
        +">"+pair[1]+"</option>";
    }).join("")+"</select></label>"
    +'<div class="form-actions"><button type="button" class="btn primary" id="pkg-test-btn">'
    +esc(t("packageTestBtn"))+"</button></div>"
    +'<div id="pkg-test-result" aria-live="polite">'
    +(adminState.pkgTestResult||"")+"</div></div>"
    +'<details class="nmt-diag" open><summary>'
    +esc(t("nmtDiagTitle"))+" — "+esc(t("nmtDiagHide"))+"</summary>"
    +'<p class="sub">'+esc(t("nmtDiagSub"))+"</p>"
    +'<div id="nmt-diag-state" role="status"><p class="sub">'
    +esc(t("nmtDiagChecking"))+"</p></div>"
    +(nmtDiagRisk().recommendLight
      ?'<p class="sub" role="alert">⚠ '
        +esc(t("nmtDiagMobileWarning"))+"</p>":"")
    +'<h4 class="admin-sec">'+esc(t("nmtDiagLightTitle"))+"</h4>"
    +'<div class="form-actions" id="nmt-diag-light"></div>'
    +'<div class="form-actions">'
    +'<button type="button" class="btn primary" id="nmt-diag-run"'
    +(adminState.nmtDiagRunning?" disabled":"")+">"
    +esc(t(adminState.nmtDiagRunning?"nmtDiagRunning":"nmtDiagRunExcerpt"))
    +"</button>"
    +'<button type="button" class="btn light" id="nmt-diag-download">'
    +esc(t("nmtDiagDownload"))+"</button>"
    +'<button type="button" class="btn light" id="nmt-diag-clear">'
    +esc(t("nmtDiagClearTrace"))+"</button>"
    +'<button type="button" class="btn light" id="nmt-diag-retry-backend">'
    +esc(t("nmtDiagRetryBackend"))+"</button>"
    +'<button type="button" class="btn light" id="nmt-diag-free-session">'
    +esc(t("nmtDiagFreeSession"))+"</button></div>"
    +'<p class="sub" id="nmt-diag-status" role="status">'
    +esc(adminState.nmtDiagStatus||"")+"</p>"
    +'<div id="nmt-diag-trace"></div></details>'
    +'<h3 class="admin-sec">'+esc(t("nmtValidationTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("nmtValidationSub"))+"</p>"
    +'<div class="form-actions">'
    +'<button type="button" class="btn primary" id="nmt-validate-btn"'
    +(adminState.nmtValidating?" disabled":"")+">"
    +esc(t(adminState.nmtValidating?"nmtValidationRunning":"nmtValidationRun"))
    +"</button>"
    +'<button type="button" class="btn light" id="nmt-validation-download"'
    +(adminState.nmtValidationReport?"":" hidden")+">"
    +esc(t("nmtValidationDownloadReport"))+"</button></div>"
    +'<progress id="nmt-validation-progress" max="100" value="0" hidden '
    +'aria-label="'+esc(t("nmtValidationTitle"))+'"></progress>'
    +'<p class="sub" id="nmt-validation-status" role="status">'
    +esc(adminState.nmtValidationStatus||"")+"</p>"
    +'<pre id="nmt-validation-result" class="nmt-validation-result">'
    +(adminState.nmtValidationReport
      ?esc(JSON.stringify(adminState.nmtValidationReport,null,2)):"")
    +"</pre>"
    +culturalNotesAdminHTML();
  return html;
}
function culturalNotesAdminHTML(){
  var form=adminState.cultureForm;
  var regionOptions=function(selected){
    return [["canton","regionCanton"],["hk","regionHK"],["both","regionBoth"]]
      .map(function(pair){
        return '<option value="'+pair[0]+'"'
          +(selected===pair[0]?" selected":"")+">"+esc(t(pair[1]))
          +"</option>";
      }).join("");
  };
  var html='<h3 class="admin-sec">'+esc(t("culturalNotesTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("culturalNotesSub"))+"</p>";
  if(!culturalNotes.length)
    html+='<p class="sub">'+esc(t("culturalNoteEmpty"))+"</p>";
  html+='<div class="admin-list">'
    +culturalNotes.map(function(note){
      return '<div class="admin-row"><span class="admin-row-main"><b>'
        +esc(note.title||t("culturalNotesTitle"))+"</b> "
        +'<span class="badge region-badge region-'+esc(note.region)+'">'
        +esc(regionLabel(note.region))+"</span>"
        +"<small>"+esc(note.lesson>=0
            ?lessonShort(note.lesson):t("culturalNoteGlobal"))
        +" · "+esc(note.lang)+"</small>"
        +'<span class="note-body">'+esc(note.text)+"</span></span>"
        +'<button type="button" class="toolbtn" data-culture-edit="'+esc(note.id)+'">'
        +esc(t("edit"))+"</button>"
        +'<button type="button" class="toolbtn alt" data-culture-delete="'+esc(note.id)+'">'
        +esc(t("deleteBtn"))+"</button></div>";
    }).join("")+"</div>";
  if(!form){
    html+='<button type="button" class="btn jade" id="culture-add">'
      +esc(t("culturalNoteAdd"))+"</button>";
    return html;
  }
  html+='<form class="edit-form admin-form" id="culture-form"><h3>'
    +esc(t(form.id?"culturalNoteEdit":"culturalNoteAdd"))+"</h3>"
    +'<div class="form-row"><label>'+esc(t("culturalNoteRegion"))
    +'<select name="region">'+regionOptions(form.region)+"</select></label>"
    +'<label>'+esc(t("lyricsEditorLang"))+'<select name="lang">'
    +[["en","EN"],["fr","FR"],["zh","中文"]].map(function(pair){
      return '<option value="'+pair[0]+'"'
        +(form.lang===pair[0]?" selected":"")+">"+pair[1]+"</option>";
    }).join("")+"</select></label></div>"
    +'<label>'+esc(t("culturalNoteLesson"))+'<select name="lesson">'
    +'<option value="-1"'+(form.lesson===-1?" selected":"")+">"
    +esc(t("culturalNoteGlobal"))+"</option>"
    +LESSONS.map(function(L,i){
      if(!L.t) return "";
      return '<option value="'+i+'"'+(form.lesson===i?" selected":"")+">"
        +esc(lessonShort(i))+" · "+esc(L.t)+"</option>";
    }).join("")+"</select></label>"
    +'<label>'+esc(t("culturalNoteTitle"))
    +'<input name="title" maxlength="200" value="'+esc(form.title||"")+'"></label>'
    +'<label>'+esc(t("culturalNoteText"))
    +'<textarea name="text" rows="4" maxlength="2000" required>'
    +esc(form.text||"")+"</textarea></label>"
    +'<p class="form-error" id="culture-error" role="alert" hidden></p>'
    +'<div class="form-actions"><button class="btn primary" type="submit">'
    +esc(t("save"))+'</button><button class="btn light" type="button" id="culture-cancel">'
    +esc(t("cancel"))+"</button></div></form>";
  return html;
}
function applyModuleSettings(settings,keepDraft){
  var previousBackend=moduleSettings&&moduleSettings.nmt
    ?moduleSettings.nmt.backend:null;
  moduleSettings=normalizeModuleSettings(settings);
  if(previousBackend&&previousBackend!==moduleSettings.nmt.backend){
    /* Backend choice changed: the remembered failure and any
       resident session belong to the old backend. */
    clearNmtBackendFailure();
    resetNmtLoadFailure();
    nmtBackendFailureLogged="";
    try{ stopNmtWorker(); }catch(e){}
  }
  writeModuleSettingsMirror(moduleSettings);
  if(!keepDraft)
    adminState.pkgDraft=JSON.parse(JSON.stringify(moduleSettings));
  jyutDict=null; jyutDictKey="";
  offlineDict=null; offlineDictKey="";
  cedictCache={};
}
function collectPackageDraft(){
  var draft=adminState.pkgDraft
    ||JSON.parse(JSON.stringify(moduleSettings));
  document.querySelectorAll("[data-pkg-enabled]").forEach(function(el){
    var section=el.dataset.pkgEnabled;
    if(draft[section]) draft[section].enabled=!!el.checked;
  });
  var opt=function(name){
    return document.querySelector('[data-pkg-opt="'+name+'"]');
  };
  var literary=opt("literaryFirst");
  if(literary) draft.toJyutping.literaryFirst=!!literary.checked;
  var maxLen=opt("cedictMaxLen");
  if(maxLen) draft.ccCedict.maxWordLength=
    Math.max(1,Math.min(10,Number(maxLen.value)||6));
  var filter=opt("cedictFilter");
  if(filter) draft.ccCedict.filterProperNouns=!!filter.checked;
  var threshold=opt("lowConfThreshold");
  if(threshold) draft.improved.lowConfidenceThreshold=
    Math.max(0,Math.min(100,Number(threshold.value)||0));
  var showLow=opt("showLowConf");
  if(showLow) draft.improved.showLowConfidence=!!showLow.checked;
  if(!draft.nmt) draft.nmt=JSON.parse(JSON.stringify(DEFAULT_MODULE_SETTINGS.nmt));
  var nmtTimeout=opt("nmtTimeout");
  if(nmtTimeout) draft.nmt.timeoutMs=Number(nmtTimeout.value)||10000;
  var nmtConf=opt("nmtConfidenceThreshold");
  if(nmtConf) draft.nmt.confidenceThreshold=Number(nmtConf.value);
  var nmtBackend=opt("nmtBackend");
  if(nmtBackend) draft.nmt.backend=nmtBackend.value;
  if(!draft.translationMemory) draft.translationMemory={enabled:true};
  adminState.pkgDraft=normalizeModuleSettings(draft);
  return adminState.pkgDraft;
}
function refreshNmtModelCards(){
  /* Real state read at load from the Cache API (fresh), for
     the model card, the tokenizer card, their installed
     badges and the runtime note — never static text. */
  nmtModelStatuses({fresh:true}).then(function(statuses){
    statuses.forEach(function(status){
      var card=document.querySelector('[data-nmt-model="'+status.id+'"]');
      var badge=document.querySelector(
        '[data-pkg-badge="'+(status.id==="hyMt"?"nmtHyMt":"nmtTokenizer")+'"]');
      if(badge){
        var installed=status.state==="installed";
        badge.textContent=t(installed
          ?"packageInstalled":"packageNotInstalled");
        badge.className="badge "+(installed?"voice":"lyrics-low-badge");
        var section=badge.closest(".pkg-card");
        if(section) section.classList.toggle("pkg-missing",!installed);
      }
      if(!card) return;
      var stateEl=card.querySelector("[data-nmt-state]");
      var delBtn=card.querySelector("[data-nmt-delete]");
      var dlBtn=card.querySelector("[data-nmt-download]");
      var label={not_installed:"nmtStateNotInstalled",
        downloading:"nmtStateDownloading",installed:"nmtStateInstalled",
        error:"nmtStateError",unavailable:"nmtStateUnavailable"}[status.state]
        ||"nmtStateNotInstalled";
      var text=t(label);
      if(status.state==="installed"&&status.downloadedBytes)
        text+=" · "+t("nmtDownloadedSize",{size:formatBytes(status.downloadedBytes),
          date:status.downloadedAt
            ?new Date(status.downloadedAt).toLocaleDateString():""});
      if(status.missingFiles&&status.missingFiles.length)
        text+=" · "+t("nmtDiagMissing",{x:status.missingFiles.join(", ")});
      if(status.error) text+=" — "+status.error;
      /* The Cache API is per web address: say so plainly when
         files are missing here, instead of implying a model
         downloaded on another address should be present. */
      if(status.id==="hyMt"&&status.state!=="installed")
        text+=" "+t("nmtOriginNote",{origin:location.origin});
      if(stateEl) stateEl.textContent=text;
      if(delBtn) delBtn.hidden=status.state!=="installed";
      if(dlBtn) dlBtn.hidden=status.state==="installed";
    });
    var main=statuses.filter(function(x){ return x.id==="hyMt"; })[0];
    var note=document.querySelector("[data-nmt-runtime-note]");
    if(note) note.hidden=!!(main&&main.state==="installed");
  }).catch(function(){ /* states stay as painted */ });
  probeWebGpu().then(function(probe){
    var el=document.querySelector("[data-nmt-webgpu]");
    if(el) el.textContent=probe.adapter
      ?t("nmtWebgpuYes")
      :(t("nmtWebgpuNo")+(probe.error?" — "+probe.error:""));
  }).catch(function(){});
}

/* ---- NMT diagnostic panel (Admin → Packages, 2027-01-01) ----
   Answers, from this device at load: saved toggle, model in
   cache, tokenizer in cache, WebGPU adapter; then the
   per-line trace (path, model, confidence, elapsed_ms,
   timeout, exact skip reason) recorded by the real pipeline,
   downloadable as JSON. The excerpt button runs Lam's 5
   quoted lines through translateLyricsLineAsync — no model
   download, no network; if the model is absent the trace
   says so, honestly. */
function nmtDiagStateHTML(state){
  var yn=function(v){ return esc(t(v?"packageEnabled":"packageDisabled")); };
  var row=function(label,value){
    return '<div class="admin-row"><span class="admin-row-main"><b>'
      +esc(label)+'</b></span><span>'+value+"</span></div>";
  };
  var model=state.model, tok=state.tokenizer;
  var marker=loadNmtBackendFailure();
  var markerApplies=nmtBackendFailureApplies(marker,
    moduleSettings.nmt.backend,APP_BUILD_VERSION);
  return '<div class="admin-list">'
    +row(t("nmtDiagBuild"),esc(APP_BUILD_VERSION))
    +row(t("nmtDiagBackendChoice"),
      esc(t(moduleSettings.nmt.backend==="wasm"?"nmtBackendWasm"
        :moduleSettings.nmt.backend==="webgpu"?"nmtBackendWebgpu"
        :"nmtBackendAuto")))
    +(markerApplies
      ?'<p class="sub" role="alert">⚠ '
        +esc(t("nmtDiagBackendMarked",{x:marker.error}))+"</p>":"")
    +row(t("nmtDiagToggle"),yn(state.runtimeEnabled))
    +row(t("nmtDiagMirror"),
      state.runtimeEnabledMirror===null?"—":yn(state.runtimeEnabledMirror))
    +row(t("nmtDiagModel"),
      esc(t(model.state==="installed"
        ?"packageInstalled":"packageNotInstalled"))
      +(model.downloadedBytes
        ?" · "+esc(formatBytes(model.downloadedBytes)):"")
      +(model.missingFiles.length
        ?" · "+esc(t("nmtDiagMissing",
          {x:model.missingFiles.join(", ")})):"")
      +(model.error?" — "+esc(model.error):"")
      +(model.state!=="installed"
        ?" "+esc(t("nmtOriginNote",{origin:location.origin})):""))
    +row(t("nmtDiagTokenizer"),
      esc(t(tok.state==="installed"
        ?"packageInstalled":"packageNotInstalled"))
      +(tok.missingFiles.length
        ?" · "+esc(t("nmtDiagMissing",
          {x:tok.missingFiles.join(", ")})):""))
    +row(t("nmtDiagWebgpu"),
      esc(state.webgpu.adapter?"WebGPU":state.webgpu.device)
      +(state.webgpu.error?" — "+esc(state.webgpu.error):""))
    +row(t("nmtDiagBackend"),esc(t("nmtDiagBackendValue")))
    +row(t("nmtDiagThreshold"),
      esc(String(state.confidenceThreshold)+" / "
        +String(NMT_DEFAULT_CONFIDENCE_THRESHOLD))
      +(state.confidenceThreshold!==NMT_DEFAULT_CONFIDENCE_THRESHOLD
        ?" — "+esc(t("nmtDiagThresholdDiffers")):""))
    +"</div>";
}
function nmtDiagLinesTableHTML(lines){
  if(!lines.length) return "";
  var rows=lines.map(function(l){
    return "<tr><td class=\"zh\">"+esc(l.source)+"</td>"
      +"<td>["+esc(l.path)+"]</td>"
      +"<td>"+esc(l.model||"—")+"</td>"
      +"<td>"+(l.confidence===null||l.confidence===undefined
        ?"—":esc(String(Math.round(l.confidence*1000)/1000)))+"</td>"
      +"<td>"+esc(String(l.elapsed_ms))+"</td>"
      +"<td>"+esc(String(l.timeout_ms))+"</td>"
      +"<td>"+esc(l.nmt_skip_reason||"—")+"</td>"
      +"<td>"+esc(l.translation||"")+"</td></tr>";
  }).join("");
  return '<div class="nmt-trace-wrap"><table class="nmt-trace">'
    +"<thead><tr><th>source</th><th>path</th><th>model</th>"
    +"<th>confidence</th><th>elapsed_ms</th><th>timeout_ms</th>"
    +"<th>nmt_skip_reason</th><th>translation</th></tr></thead>"
    +"<tbody>"+rows+"</tbody></table></div>";
}
/* Current run first, history second — never merged (Lam,
   2027-01-02: her export mixed a freshly installed model with
   200 pre-install history lines and no post-install run). The
   current section only shows lines tagged with the last
   explicit run id; without such a run it says so plainly. */
function nmtDiagTraceHTML(state){
  var trace=loadNmtTrace();
  var effectiveState=state||adminState.nmtDiagState;
  if(!effectiveState){
    return '<p class="sub">'+esc(t("nmtDiagChecking"))+"</p>";
  }
  var summary=summarizeNmtDiagnosticRun(
    effectiveState,trace,loadNmtDiagnosticRun());
  var run=summary.currentRun;
  var html='<h4 class="admin-sec">'+esc(t("nmtDiagCurrentRun"))+"</h4>";
  if(run.status==="interrupted")
    html+='<p class="sub" role="alert">⚠ '
      +esc(t("nmtDiagInterrupted",
        {n:String(run.interruptedAtLine||run.completedLines+1)}))
      +"</p>";
  else if(run.status==="paused")
    html+='<p class="sub" role="status">'
      +esc(t("nmtDiagPaused",{n:String(run.completedLines)}))+"</p>";
  if(run.ran){
    html+='<p class="sub" role="status">'
      +esc(t("nmtDiagRunSummary",{
        at:new Date(run.startedAt).toLocaleString(),
        n:String(run.completedLines),p:String(run.passCount)}))
      +(run.criterion.met===true
        ?" "+esc(t("nmtDiagCriterionMet"))
        :run.criterion.met===false
          ?" "+esc(t("nmtDiagCriterionNotMet")):"")
      +"</p>"
      +nmtDiagLinesTableHTML(run.lines);
  }else{
    html+='<p class="sub" role="status">'
      +esc(t("nmtDiagNoCurrentRun"))+"</p>";
  }
  html+='<h4 class="admin-sec">'+esc(t("nmtDiagHistory"))+"</h4>"
    +'<p class="sub">'+esc(t("nmtDiagHistoryNote"))+"</p>";
  if(!summary.historyTrace.length)
    html+='<p class="sub">'+esc(t("nmtDiagTraceEmpty"))+"</p>";
  else
    html+=nmtDiagLinesTableHTML(summary.historyTrace.slice(-20));
  return html;
}
/* ---- Crash breadcrumbs + memory guardrails (2027-01-02) ----
   Lam's S23 Ultra tab died ("Aw, Snap") during the diagnostic
   and left NO trace: a report sent after the fact never leaves
   a dead process. So every heavy step now writes its breadcrumb
   to the server error log (source NMT, level info) BEFORE the
   work and waits for the acknowledgement before the model
   loads; a started/line event without its finished counterpart
   is a detectable crash. On the next load, a run still marked
   "running" (or a download marker never cleared) is logged
   once as interrupted and shown in Admin → Packages with its
   partial results, resumable line by line. */
var nmtDiagLiveRunId=null;
var nmtHeavyLiveId=null;
var nmtInterruptedChecked=false;
function nmtDiagRisk(webgpuAdapter){
  var nav=window.navigator||{};
  return assessNmtDiagnosticRisk({
    userAgent:nav.userAgent||"",
    deviceMemoryGb:typeof nav.deviceMemory==="number"
      ?nav.deviceMemory:null,
    hardwareConcurrency:nav.hardwareConcurrency||null,
    coarsePointer:!!(window.matchMedia
      &&window.matchMedia("(pointer: coarse)").matches),
    webgpuAdapter:webgpuAdapter===undefined
      ?(webGpuAvailable()?null:false):webgpuAdapter
  });
}
/* Server breadcrumb. For STARTED / LINE_STARTED events the
   acknowledgement is REQUIRED before any model loading: the
   request is retried, and if the server never confirms, the
   caller aborts with a clear message instead of loading the
   model untraced (a crash would again leave no trace — Lam,
   2027-01-02). FINISHED/PAUSED events are best-effort: the
   heavy work is already done. Bypasses the client-error caps
   in reportClientErrorLog on purpose: these events must land. */
async function nmtBreadcrumb(code,message,detail,required){
  var attempts=required?3:1;
  for(var attempt=0;attempt<attempts;attempt++){
    try{
      var res=await Promise.race([
        services.reportClientError({source:"nmt",level:"info",
          message:String(message).slice(0,500),code:code,page:"admin",
          detail:String(detail||"").slice(0,1500)}),
        new Promise(function(resolve,reject){
          setTimeout(function(){
            reject(new Error("breadcrumb timeout"));
          },10000);
        })
      ]);
      if(res&&res.accepted===false) throw new Error("not accepted");
      return true;
    }catch(e){
      if(attempt<attempts-1)
        await new Promise(function(r){ setTimeout(r,1500); });
    }
  }
  return false;
}
function checkInterruptedNmtOps(){
  if(nmtInterruptedChecked) return;
  nmtInterruptedChecked=true;
  var meta=loadNmtDiagnosticRun();
  var det=detectInterruptedNmtDiagnosticRun(meta,nmtDiagLiveRunId);
  if(det.interrupted&&meta&&!meta.interruptionLogged){
    markNmtDiagnosticInterrupted(meta);
    adminState.nmtDiagInterruptedLine=det.atLine;
    /* Fire-and-forget is safe HERE: no model is loading, and
       the started/line breadcrumbs are already on the server. */
    services.reportClientError({source:"nmt",level:"error",
      message:"NMT diagnostic interrupted at line "+det.atLine
        +" of "+(meta.expectedLines||5)
        +" — probable tab crash (memory limit), run "+meta.runId,
      code:"NMT_DIAGNOSTIC_INTERRUPTED",page:"admin",
      detail:"run_id="+meta.runId+" mode="+(meta.mode||"full")
        +" completed="+meta.completedLines
        +" started_at="+meta.startedAt}).catch(function(){});
  }
  var marker=loadNmtHeavyOp();
  if(detectInterruptedNmtHeavyOp(marker,nmtHeavyLiveId)&&marker){
    clearNmtHeavyOp();
    services.reportClientError({source:"nmt",level:"error",
      message:"NMT "+marker.kind+" interrupted — probable tab "
        +"crash (memory limit), op "+marker.id,
      code:"NMT_"+String(marker.kind).toUpperCase()+"_INTERRUPTED",
      page:"admin",
      detail:"op_id="+marker.id+" detail="+marker.detail
        +" started_at="+marker.startedAt}).catch(function(){});
  }
}
/* Free what can be freed before the 1.4 GB session loads:
   CC-CEDICT index + gloss cache (the module-level index too),
   course offline dict and jyutping dict. They rebuild lazily;
   the caller reloads CC-CEDICT after the worker is terminated
   if it had been loaded. Returns whether CC-CEDICT was loaded. */
async function releaseDictsForNmt(){
  var wasLoaded=!!cedictDict;
  cedictDict=null; cedictLoading=null; cedictCache={};
  offlineDict=null; offlineDictKey="";
  jyutDict=null; jyutDictKey="";
  try{
    var mod=await import("./offline-dict");
    if(mod.releaseCedictIndex) mod.releaseCedictIndex();
  }catch(e){}
  return wasLoaded;
}
function nmtDiagLightButtonsHTML(){
  var meta=loadNmtDiagnosticRun();
  var trace=loadNmtTrace();
  var done=0;
  if(meta&&(meta.status==="paused"||meta.status==="interrupted"
      ||meta.status==="running"))
    done=trace.filter(function(l){ return l.run_id===meta.runId; }).length;
  var html="";
  for(var i=0;i<NMT_EXCERPT_LINES.length;i++){
    var isDone=i<done, isNext=i===done;
    html+='<button type="button" class="btn light" '
      +'data-nmt-diag-line="'+i+'"'
      +((isNext&&!adminState.nmtDiagRunning)?"":" disabled")+">"
      +esc(t(isDone?"nmtDiagLineDone":"nmtDiagLineBtn",
        {n:String(i+1)}))+"</button>";
  }
  return html;
}
function paintNmtDiagLightButtons(){
  var box=$("nmt-diag-light");
  if(box) box.innerHTML=nmtDiagLightButtonsHTML();
}
/* On every page load: a diagnostic/download left unfinished by
   a crashed tab is logged once, even if Admin is never opened. */
setTimeout(checkInterruptedNmtOps,0);
async function refreshNmtDiagnostic(){
  checkInterruptedNmtOps();
  var box=$("nmt-diag-state");
  if(!box) return null;
  var statuses=await nmtModelStatuses({fresh:true});
  var probe=await probeWebGpu();
  var main=statuses.filter(function(x){ return x.id==="hyMt"; })[0]
    ||{state:"not_installed",downloadedBytes:0,downloadedAt:null,
       missingFiles:[],error:""};
  var tok=statuses.filter(function(x){ return x.id==="tokenizer"; })[0]
    ||{state:"not_installed",missingFiles:[],error:""};
  var mirror=readModuleSettingsMirror();
  var state={
    buildVersion:APP_BUILD_VERSION,
    backend:moduleSettings.nmt.backend,
    runtimeEnabled:!!moduleSettings.nmt.enabled,
    runtimeEnabledMirror:mirror&&mirror.nmt
      ?!!mirror.nmt.enabled:null,
    timeoutMs:moduleSettings.nmt.timeoutMs,
    confidenceThreshold:moduleSettings.nmt.confidenceThreshold,
    model:{state:main.state,downloadedBytes:main.downloadedBytes||0,
      downloadedAt:main.downloadedAt||null,
      missingFiles:main.missingFiles||[],error:main.error||""},
    tokenizer:{state:tok.state,missingFiles:tok.missingFiles||[],
      error:tok.error||""},
    webgpu:probe
  };
  adminState.nmtDiagState=state;
  box.innerHTML=nmtDiagStateHTML(state);
  paintNmtDiagLightButtons();
  var traceBox=$("nmt-diag-trace");
  if(traceBox) traceBox.innerHTML=nmtDiagTraceHTML(state);
  return state;
}
/* The diagnostic REPLAYS excerpt lines now, at click time,
   forcing the NMT path on every line (TM / phrase table
   bypassed) so the ≥4/5 criterion measures real inference.
   Full mode: all 5 lines strictly in sequence, one session.
   Light mode (mobile guardrail): ONE line per click, same run
   id resumed across clicks/reloads, and the SAME session is
   reused between lines of the run — reloading 1.4 GB per line
   was itself a crash peak (line 2, 2027-01-02). The session
   is freed when the run completes/fails, when the admin
   leaves Admin, or via the Free-session button. A backend
   marked failed on this device/build is not reloaded at all:
   switch backend or use the explicit retry button. Before
   every line: progress persisted locally AND a server
   breadcrumb awaited, so a crash leaves both traces. */
async function runNmtExcerptDiagnostic(trigger,opts){
  if(adminState.nmtDiagRunning) return null;
  opts=opts||{};
  var light=!!opts.light;
  adminState.nmtDiagRunning=true;
  var btn=$("nmt-diag-run"), statusEl=$("nmt-diag-status");
  if(btn){ btn.disabled=true; btn.textContent=t("nmtDiagRunning"); }
  paintNmtDiagLightButtons();
  var runMeta=null, completed=0, error="", cedictWasLoaded=false;
  var breadcrumbFailed=false, keepSession=false;
  var marker=loadNmtBackendFailure();
  if(!opts.retryBackend&&nmtBackendFailureApplies(marker,
      moduleSettings.nmt.backend,APP_BUILD_VERSION)){
    adminState.nmtDiagRunning=false;
    adminState.nmtDiagStatus=t("nmtDiagBackendMarked",{x:marker.error});
    if(statusEl) statusEl.textContent=adminState.nmtDiagStatus;
    if(btn){ btn.disabled=false; btn.textContent=t("nmtDiagRunExcerpt"); }
    paintNmtDiagLightButtons();
    return null;
  }
  if(opts.retryBackend){
    clearNmtBackendFailure();
    resetNmtLoadFailure();
    nmtBackendFailureLogged="";
    try{ stopNmtWorker(); }catch(e){}
  }
  var startIndex=0, endIndex=NMT_EXCERPT_LINES.length;
  try{
    var probe=await probeWebGpu();
    var risk=nmtDiagRisk(!!probe.adapter);
    if(light){
      var existing=loadNmtDiagnosticRun();
      var doneLines=existing
        ?loadNmtTrace().filter(function(l){
            return l.run_id===existing.runId; }).length:0;
      if(existing&&(existing.status==="paused"
          ||existing.status==="interrupted")
          &&doneLines<NMT_EXCERPT_LINES.length){
        /* Resume the same run (partial results kept). */
        runMeta=updateNmtDiagnosticRunProgress(existing,
          {status:"running",mode:"light",completedLines:doneLines,
           interruptionLogged:false});
        startIndex=doneLines;
      }else{
        runMeta=beginNmtDiagnosticRun(trigger||"light",undefined,
          undefined,{mode:"light"});
        startIndex=0;
      }
      endIndex=startIndex+1;
      completed=startIndex;
    }else{
      runMeta=beginNmtDiagnosticRun(trigger||"button");
    }
    nmtDiagLiveRunId=runMeta.runId;
    var startedAck=await nmtBreadcrumb(
      light&&startIndex>0
        ?"NMT_DIAGNOSTIC_RESUMED":"NMT_DIAGNOSTIC_STARTED",
      "NMT diagnostic "+(light&&startIndex>0?"resumed":"started")
        +" ("+(light?"light":"full")+") run "+runMeta.runId,
      "mode="+(light?"light":"full")
        +" from_line="+(startIndex+1)
        +" mobile="+risk.mobile+" constrained="+risk.constrained
        +" reasons="+risk.reasons.join(",")
        +" webgpu_adapter="+!!probe.adapter
        +" backend="+moduleSettings.nmt.backend
        +" build="+APP_BUILD_VERSION
        +" forced_nmt=1"
        +" trigger="+(trigger||"button"),true);
    if(!startedAck){
      breadcrumbFailed=true;
      throw new Error(t("nmtDiagBreadcrumbFailed"));
    }
    cedictWasLoaded=await releaseDictsForNmt();
    /* In-memory failure memory only: the per-device marker
       above already decided whether this run may attempt the
       backend at all. The worker/session is NOT terminated
       between light lines (reuse, see header). */
    for(var i=startIndex;i<endIndex;i++){
      var line=NMT_EXCERPT_LINES[i];
      runMeta=updateNmtDiagnosticRunProgress(runMeta,
        {currentLine:i+1,completedLines:completed});
      var lineAck=await nmtBreadcrumb("NMT_DIAGNOSTIC_LINE_STARTED",
        "NMT diagnostic line "+(i+1)+"/"+NMT_EXCERPT_LINES.length
          +" in progress, run "+runMeta.runId,
        "run_id="+runMeta.runId+" line="+(i+1),true);
      if(!lineAck){
        breadcrumbFailed=true;
        throw new Error(t("nmtDiagBreadcrumbFailed"));
      }
      if(statusEl) statusEl.textContent=
        t("nmtDiagRunning")+" "+(i+1)+"/"
        +NMT_EXCERPT_LINES.length+" "+line.source;
      var lineRes=await translateLyricsLineAsync(line.source,line.target,runMeta,{
        maxNewTokens:moduleSettings.nmt.backend==="wasm"?64:96,
        forceNmt:true,
        requireWebGpu:risk.constrained
          &&moduleSettings.nmt.backend!=="wasm"});
      completed++;
      runMeta=updateNmtDiagnosticRunProgress(runMeta,
        {currentLine:0,completedLines:completed});
      var traceBox=$("nmt-diag-trace");
      if(traceBox&&adminState.nmtDiagState)
        traceBox.innerHTML=nmtDiagTraceHTML(adminState.nmtDiagState);
      paintNmtDiagLightButtons();
      var backendErr=lineRes&&lineRes.provenance
        ?String(lineRes.provenance.nmt_error||""):"";
      if(backendErr&&isNmtBackendInitFailure(backendErr)){
        /* Backend cannot initialise: stop the run here with a
           clear admin message (exact error already logged by
           the pipeline) instead of recording the same failure
           on every remaining line. */
        throw new Error(t("nmtDiagBackendFailed",
          {n:String(i+1),x:backendErr}));
      }
    }
    adminState.nmtDiagStatus="";
    if(statusEl) statusEl.textContent="";
  }catch(e){
    error=String((e&&e.message)||e);
    adminState.nmtDiagStatus=error;
    if(statusEl) statusEl.textContent=error;
  }finally{
    /* Light run paused between lines: keep the one session
       warm for the next line (no 1.4 GB reload peak); it is
       freed on completion/failure, on leaving Admin, or via
       the Free-session button. Every other outcome frees it
       immediately. */
    keepSession=light&&!error&&completed<NMT_EXCERPT_LINES.length;
    if(!keepSession){ try{ stopNmtWorker(); }catch(e){} }
    if(runMeta){
      if((!error||breadcrumbFailed)
          &&completed<NMT_EXCERPT_LINES.length
          &&(light||breadcrumbFailed)){
        runMeta=pauseNmtDiagnosticRun(runMeta,completed);
        await nmtBreadcrumb("NMT_DIAGNOSTIC_PAUSED",
          "NMT diagnostic paused after line "+completed
            +" (light mode), run "+runMeta.runId,
          "run_id="+runMeta.runId+" completed="+completed);
      }else{
        finishNmtDiagnosticRun(runMeta,completed,error);
        await nmtBreadcrumb(
          error?"NMT_DIAGNOSTIC_FAILED":"NMT_DIAGNOSTIC_FINISHED",
          "NMT diagnostic "+(error?"failed":"finished")
            +" ("+completed+"/"+NMT_EXCERPT_LINES.length
            +" lines), run "+runMeta.runId,
          "run_id="+runMeta.runId+" completed="+completed
            +(error?" error="+error.slice(0,300):""));
      }
    }
    nmtDiagLiveRunId=null;
    adminState.nmtDiagRunning=false;
    if(btn){ btn.disabled=false; btn.textContent=t("nmtDiagRunExcerpt"); }
    await refreshNmtDiagnostic();
    /* Do not reload dictionaries next to a session kept warm
       between light lines; they reload when it is freed. */
    if(cedictWasLoaded&&!keepSession) ensureOfflineDicts();
  }
  return runMeta;
}

/* ---- Forced admin NMT validation (?validate_nmt=1) ----
   Admin-only: forces the q4 model download on this device
   (the one authorised automatic download), then runs the 4
   validation phrases with full traces and builds the
   nmt_validation.json report (downloadable from the panel,
   kept in localStorage). Learners / shared link: the flag
   does nothing. If the model cannot be downloaded or does
   not run, traces stay the honest fallback traces. */
var nmtValidationRequested=false;
try{
  var validateParams=new URLSearchParams(window.location.search||"");
  var validateHash=new URLSearchParams(
    String(window.location.hash||"").replace(/^#/,""));
  nmtValidationRequested=
    validateParams.get("validate_nmt")==="1"
    ||validateHash.get("validate_nmt")==="1";
}catch(e){}
var nmtValidationStarted=false;
function paintNmtValidation(status,progressPct){
  adminState.nmtValidationStatus=status||"";
  var statusEl=$("nmt-validation-status");
  if(statusEl) statusEl.textContent=adminState.nmtValidationStatus;
  var bar=$("nmt-validation-progress");
  if(bar){
    if(progressPct===null||progressPct===undefined) bar.hidden=true;
    else{ bar.hidden=false; bar.value=Math.max(0,Math.min(100,progressPct)); }
  }
}
async function runNmtValidation(){
  if(!isAdmin||adminState.nmtValidating) return;
  adminState.nmtValidating=true;
  adminState.tab="packages";
  renderAdmin();
  try{
    paintNmtValidation(t("nmtValidationRunning"),0);
    await ensureOfflineDicts();
    var webgpu=await probeWebGpu();
    var statuses=await nmtModelStatuses();
    var main=statuses.filter(function(x){ return x.id==="hyMt"; })[0]
      ||{state:"not_installed",downloadedBytes:0,downloadedAt:null,error:""};
    var downloadError="";
    if(main.state!=="installed"){
      var model=nmtModels().filter(function(m){ return m.id==="hyMt"; })[0];
      paintNmtValidation(t("nmtStateDownloading"),0);
      main=await downloadNmtModel(model,function(downloaded,total){
        paintNmtValidation(
          t("nmtStateDownloading")+" "+formatBytes(downloaded)
            +(total?" / "+formatBytes(total):""),
          total?downloaded/total*100:0);
      });
      if(main.state!=="installed")
        downloadError=main.error||main.state;
      refreshNmtModelCards();
    }
    var cases=[];
    for(var i=0;i<NMT_VALIDATION_CASES.length;i++){
      var testCase=NMT_VALIDATION_CASES[i];
      paintNmtValidation(
        t("nmtValidationRunning")+" "+testCase.source+" → "+testCase.target,
        null);
      if(testCase.expectedPath==="TRANSLATION_MEMORY"){
        var tmRes=translateLyricsLine(testCase.source,testCase.target);
        cases.push(evaluateValidationCase(testCase,{
          translation:tmRes.translation,path:tmRes.path,model:null,
          confidence:tmRes.confidence,elapsedMs:0,downloadedBytes:0}));
        continue;
      }
      /* Forced: bypass phrase table / TM for the 3 NMT cases,
         with a validation-sized timeout (first run loads the
         1.4 GB session); normal lines keep the admin timeout. */
      var attempt=await translateWithNmt(testCase.source,testCase.target,{
        timeoutMs:180000,
        backend:moduleSettings.nmt.backend,
        confidenceThreshold:moduleSettings.nmt.confidenceThreshold});
      if(attempt&&attempt.result
          &&attempt.result.confidence>=moduleSettings.nmt.confidenceThreshold){
        cases.push(evaluateValidationCase(testCase,{
          translation:attempt.result.translation,path:"NMT",
          model:attempt.result.model,confidence:attempt.result.confidence,
          elapsedMs:attempt.result.elapsedMs,
          downloadedBytes:attempt.result.downloadedBytes,
          device:attempt.result.device}));
      }else if(attempt&&attempt.result){
        cases.push(evaluateValidationCase(testCase,{
          translation:testCase.source,path:"LOW_CONFIDENCE",
          model:attempt.result.model,confidence:attempt.result.confidence,
          elapsedMs:attempt.result.elapsedMs,
          downloadedBytes:attempt.result.downloadedBytes,
          device:attempt.result.device,
          nmtError:"below_confidence_threshold"}));
      }else{
        var fb=translateLyricsLine(testCase.source,testCase.target);
        cases.push(evaluateValidationCase(testCase,{
          translation:fb.translation,path:fb.path,model:null,
          confidence:fb.confidence,elapsedMs:0,downloadedBytes:0,
          nmtError:(attempt&&attempt.error)||downloadError||"not_installed"}));
        if(attempt&&isNmtBackendInitFailure(attempt.error||"")){
          /* Backend cannot initialise: stop instead of
             repeating the same failure on every case. */
          paintNmtValidation(t("nmtDiagBackendFailed",
            {n:String(i+1),x:String(attempt.error)}),null);
          break;
        }
      }
    }
    var report=buildNmtValidationReport({
      webgpu:webgpu,modelState:main.state,
      downloadedBytes:main.downloadedBytes||0,
      downloadedAt:main.downloadedAt||null,
      cases:cases,downloadError:downloadError});
    adminState.nmtValidationReport=report;
    try{
      window.localStorage.setItem(
        "cantonese-nmt-validation",JSON.stringify(report));
    }catch(e){}
    paintNmtValidation(report.status+" — "+report.reason,null);
  }catch(e){
    paintNmtValidation(String((e&&e.message)||e),null);
  }finally{
    adminState.nmtValidating=false;
    renderAdmin();
  }
}
function maybeStartNmtValidation(){
  if(!nmtValidationRequested||nmtValidationStarted||!isAdmin) return;
  nmtValidationStarted=true;
  adminState.tab="packages";
  showView("admin");
  runNmtValidation();
}
function bindPackagesAdmin(){
  refreshNmtModelCards();
  refreshNmtDiagnostic();
  var diagRun=$("nmt-diag-run");
  if(diagRun) diagRun.addEventListener("click",function(){
    collectPackageDraft();
    /* Constrained device: first click arms, second confirms —
       the light line-by-line diagnostic is the recommended
       path; desktop runs immediately as before. */
    if(nmtDiagRisk().recommendLight&&!diagRun.dataset.confirming){
      diagRun.dataset.confirming="1";
      diagRun.textContent=t("nmtDiagConfirmFull");
      var st=$("nmt-diag-status");
      if(st) st.textContent=t("nmtDiagMobileWarning");
      setTimeout(function(){
        if(diagRun.isConnected&&!adminState.nmtDiagRunning){
          diagRun.dataset.confirming="";
          diagRun.textContent=t("nmtDiagRunExcerpt");
        }
      },6000);
      return;
    }
    diagRun.dataset.confirming="";
    runNmtExcerptDiagnostic();
  });
  var diagLight=$("nmt-diag-light");
  if(diagLight) diagLight.addEventListener("click",function(ev){
    var b=ev.target&&ev.target.closest
      ?ev.target.closest("[data-nmt-diag-line]"):null;
    if(!b||b.disabled) return;
    collectPackageDraft();
    runNmtExcerptDiagnostic("light",{light:true});
  });
  var diagDl=$("nmt-diag-download");
  if(diagDl) diagDl.addEventListener("click",async function(){
    /* Never export stale history as the result: with no current
       completed run (none yet, pre-install, incomplete), the
       download first replays the 5 excerpt lines now, then
       exports that run. A current completed run exports as-is. */
    collectPackageDraft();
    var state=await refreshNmtDiagnostic();
    if(!state) return;
    if(nmtDiagnosticNeedsRun(state,loadNmtTrace(),loadNmtDiagnosticRun())
        &&!nmtDiagRisk().recommendLight){
      /* Desktop only: on a phone, exporting must never trigger
         the full 5-line run that crashed the tab — the report
         honestly states not_run / interrupted instead. */
      diagDl.disabled=true;
      try{ await runNmtExcerptDiagnostic("download"); }
      finally{ diagDl.disabled=false; }
      state=await refreshNmtDiagnostic()||state;
    }
    var report=buildNmtDiagnosticReport(
      state,loadNmtTrace(),loadNmtDiagnosticRun());
    var blob=new Blob([JSON.stringify(report,null,2)+"\n"],
      {type:"application/json"});
    var url=URL.createObjectURL(blob);
    var a=document.createElement("a");
    a.href=url; a.download="nmt_diagnostic.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); },4000);
  });
  var diagRetry=$("nmt-diag-retry-backend");
  if(diagRetry) diagRetry.addEventListener("click",function(){
    collectPackageDraft();
    runNmtExcerptDiagnostic("retry",{retryBackend:true,
      light:nmtDiagRisk().recommendLight});
  });
  var diagFree=$("nmt-diag-free-session");
  if(diagFree) diagFree.addEventListener("click",function(){
    try{ stopNmtWorker(); }catch(e){}
    var st=$("nmt-diag-status");
    if(st) st.textContent=t("nmtDiagFreeSession")+" ✓";
  });
  var diagClear=$("nmt-diag-clear");
  if(diagClear) diagClear.addEventListener("click",function(){
    clearNmtTrace();
    clearNmtBackendFailure();
    resetNmtLoadFailure();
    var traceBox=$("nmt-diag-trace");
    if(traceBox) traceBox.innerHTML=nmtDiagTraceHTML();
  });
  var validateBtn=$("nmt-validate-btn");
  if(validateBtn) validateBtn.addEventListener("click",function(){
    runNmtValidation();
  });
  var validationDl=$("nmt-validation-download");
  if(validationDl) validationDl.addEventListener("click",function(){
    if(!adminState.nmtValidationReport) return;
    var blob=new Blob(
      [JSON.stringify(adminState.nmtValidationReport,null,2)+"\n"],
      {type:"application/json"});
    var url=URL.createObjectURL(blob);
    var a=document.createElement("a");
    a.href=url; a.download="nmt_validation.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); },4000);
  });
  document.querySelectorAll("[data-nmt-download]").forEach(function(btn){
    btn.addEventListener("click",async function(){
      collectPackageDraft();
      var model=nmtModels()
        .filter(function(m){ return m.id===btn.dataset.nmtDownload; })[0];
      if(!model||!model.repo) return;
      /* Crash breadcrumb + local marker BEFORE the 1.4 GB
         download: a tab that dies mid-download is logged as
         interrupted on the next load, never silently lost. */
      var heavyMarker=beginNmtHeavyOp("download",model.id);
      nmtHeavyLiveId=heavyMarker.id;
      var downloadAck=await nmtBreadcrumb("NMT_DOWNLOAD_STARTED",
        "NMT model download started, op "+heavyMarker.id,
        "op_id="+heavyMarker.id+" model="+model.id,true);
      if(!downloadAck){
        clearNmtHeavyOp(); nmtHeavyLiveId=null;
        adminError(new Error(t("nmtDiagBreadcrumbFailed")));
        return;
      }
      var card=document.querySelector('[data-nmt-model="'+model.id+'"]');
      var progress=card?card.querySelector("[data-nmt-progress]"):null;
      var stateEl=card?card.querySelector("[data-nmt-state]"):null;
      btn.disabled=true;
      if(progress){ progress.hidden=false; progress.value=0; }
      if(stateEl) stateEl.textContent=t("nmtStateDownloading");
      downloadNmtModel(model,function(downloaded,total,detail){
        if(progress&&total)
          progress.value=Math.min(100,Math.round(downloaded/total*100));
        if(stateEl) stateEl.textContent=t("nmtStateDownloading")
          +" "+formatBytes(downloaded)
          +(total?" / "+formatBytes(total):"")
          +(detail&&detail.file
            ?" · "+detail.file+" "+formatBytes(detail.fileDownloaded)
              +(detail.fileTotal?" / "+formatBytes(detail.fileTotal):"")
              +(detail.attempt>1?" · retry "+detail.attempt:"")
            :"");
      }).then(async function(status){
        clearNmtHeavyOp(); nmtHeavyLiveId=null;
        await nmtBreadcrumb(
          status.state==="error"
            ?"NMT_DOWNLOAD_FAILED":"NMT_DOWNLOAD_FINISHED",
          "NMT model download "+status.state
            +", op "+heavyMarker.id,
          "op_id="+heavyMarker.id+" state="+status.state);
        btn.disabled=false;
        if(progress) progress.hidden=true;
        refreshNmtModelCards();
        await refreshNmtDiagnostic();
        if(status.state==="error"){
          reportClientErrorLog("nmt","error",
            "NMT model download failed: "+String(status.error||status.state),
            "NMT_DOWNLOAD_FAILED",model.id||"");
          adminError(new Error(status.error));
        }
        /* Just installed: validate immediately with a real
           5-line diagnostic run (tagged after_install), so the
           first trace after installation is a current result,
           not pre-install history. Toggle off: say what to do
           instead of recording runtime_disabled lines. */
        else if(status.state==="installed"&&model.id==="hyMt"){
          var statusEl2=$("nmt-diag-status");
          if(moduleSettings.nmt.enabled
              &&nmtDiagRisk().recommendLight){
            if(statusEl2) statusEl2.textContent=t("nmtDiagAutoLight");
            adminState.nmtDiagStatus=t("nmtDiagAutoLight");
          }else if(moduleSettings.nmt.enabled){
            if(statusEl2) statusEl2.textContent=t("nmtDiagAutoAfterInstall");
            await runNmtExcerptDiagnostic("after_install");
          }else if(statusEl2){
            adminState.nmtDiagStatus=t("nmtDiagEnableToggle");
            statusEl2.textContent=adminState.nmtDiagStatus;
          }
        }
      }).catch(async function(e){
        clearNmtHeavyOp(); nmtHeavyLiveId=null;
        await nmtBreadcrumb("NMT_DOWNLOAD_FAILED",
          "NMT model download failed, op "+heavyMarker.id,
          "op_id="+heavyMarker.id
            +" error="+String((e&&e.message)||e).slice(0,300));
        btn.disabled=false;
        if(progress) progress.hidden=true;
        reportClientErrorLog("nmt","error",
          "NMT model download failed: "+String((e&&e.message)||e),
          "NMT_DOWNLOAD_FAILED",model.id||"");
        adminError(e);
      });
    });
  });
  document.querySelectorAll("[data-nmt-delete]").forEach(function(btn){
    btn.addEventListener("click",function(){
      collectPackageDraft();
      var model=nmtModels()
        .filter(function(m){ return m.id===btn.dataset.nmtDelete; })[0];
      if(!model) return;
      btn.disabled=true;
      deleteNmtModel(model).then(function(){
        btn.disabled=false;
        refreshNmtModelCards();
        refreshNmtDiagnostic();
      }).catch(adminError);
    });
  });
  document.querySelectorAll("[data-pkg-enabled]").forEach(function(el){
    el.addEventListener("change",function(){
      collectPackageDraft();
      var state=document.querySelector(
        '[data-pkg-state="'+el.dataset.pkgEnabled+'"]');
      if(state) state.textContent=t(el.checked
        ?"packageEnabled":"packageDisabled");
      el.setAttribute("aria-label",
        el.getAttribute("aria-label").split(" — ")[0]+" — "
        +t(el.checked?"packageEnabled":"packageDisabled"));
    });
  });
  document.querySelectorAll("[data-pkg-opt]").forEach(function(el){
    el.addEventListener("change",collectPackageDraft);
    el.addEventListener("input",collectPackageDraft);
  });
  var saveBtn=$("pkg-save");
  if(saveBtn) saveBtn.addEventListener("click",function(){
    var draft=collectPackageDraft();
    saveBtn.disabled=true;
    services.adminSaveModuleSettings(draft).then(function(res){
      applyModuleSettings(res&&res.settings?res.settings:draft);
      toast(t("packageSaved"));
      renderAdmin();
    }).catch(function(e){
      saveBtn.disabled=false;
      var err=$("pkg-error");
      if(err){ err.textContent=String((e&&e.message)||e); err.hidden=false; }
    });
  });
  var resetBtn=$("pkg-reset");
  if(resetBtn) resetBtn.addEventListener("click",function(){
    if(!resetBtn.dataset.confirming){
      resetBtn.dataset.confirming="1";
      resetBtn.textContent=t("confirmDelete");
      setTimeout(function(){
        if(resetBtn.isConnected){
          resetBtn.dataset.confirming="";
          resetBtn.textContent=t("packageReset");
        }
      },3500);
      return;
    }
    resetBtn.disabled=true;
    services.adminResetModuleSettings().then(function(res){
      applyModuleSettings(res&&res.settings?res.settings:DEFAULT_MODULE_SETTINGS);
      toast(t("packageResetDone"));
      renderAdmin();
    }).catch(adminError);
  });
  var testBtn=$("pkg-test-btn");
  if(testBtn) testBtn.addEventListener("click",function(){
    var textEl=$("pkg-test-text"),langEl=$("pkg-test-lang");
    var text=textEl?textEl.value.trim():"";
    var target=langEl?langEl.value:lang;
    adminState.pkgTestText=text;
    adminState.pkgTestLang=target;
    if(!text) return;
    testBtn.disabled=true;
    var draft=collectPackageDraft();
    ensureOfflineDicts().then(async function(){
      var previous=moduleSettings;
      moduleSettings=draft;
      var res;
      try{ res=await translateLyricsLineAsync(text,target); }
      finally{ moduleSettings=previous; }
      var jyut=charsToJyutping(text,{lyrics:true}).plain;
      var html='<div class="lyrics-line"><div class="zh lyrics-chars">'
        +esc(text)+translationPathBadge(res.path)+"</div>"
        +'<div class="lyrics-jyut">'+esc(jyut)+"</div>"
        +'<div class="lyrics-tr">'+esc(res.translation||"")+"</div>"
        +'<p class="sub"><span class="badge voice">'
        +esc(t("lyricsConfidence",{n:Math.round((res.confidence||0)*100)}))
        +"</span> "
        +(res.lowConfidence
          ?'<span class="badge lyrics-low-badge">'
            +esc(t("lyricsLowConfidence"))+"</span> ":"")
        +esc((res.tokens||[]).map(function(tok){
          return tok.chars+(tok.gloss?"="+tok.gloss:"")
            +(tok.source?" ("+tok.source+")":"");
        }).join(" · "))+"</p>"
        +'<p class="sub">'+esc(t("provenanceTitle"))+": <code>"
        +esc(JSON.stringify(res.provenance||{path:res.path,model:res.model||null,
          confidence:res.confidence,elapsed_ms:res.elapsedMs||0,
          downloaded_bytes:res.downloadedBytes||0}))+"</code></p>"
        +"</div>";
      adminState.pkgTestResult=html;
      var box=$("pkg-test-result");
      if(box) box.innerHTML=html;
      testBtn.disabled=false;
    }).catch(function(e){
      testBtn.disabled=false;
      adminError(e);
    });
  });
  var addBtn=$("culture-add");
  if(addBtn) addBtn.addEventListener("click",function(){
    adminState.cultureForm={id:"",region:"canton",lesson:-1,lang:lang,
      title:"",text:""};
    renderAdmin();
  });
  document.querySelectorAll("[data-culture-edit]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var note=culturalNotes.filter(function(n){
        return n.id===btn.dataset.cultureEdit;
      })[0];
      if(note) adminState.cultureForm=Object.assign({},note);
      renderAdmin();
    });
  });
  document.querySelectorAll("[data-culture-delete]").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(!btn.dataset.confirming){
        btn.dataset.confirming="1";
        btn.textContent=t("confirmDelete");
        setTimeout(function(){
          if(btn.isConnected){
            btn.dataset.confirming="";
            btn.textContent=t("deleteBtn");
          }
        },3500);
        return;
      }
      btn.disabled=true;
      services.adminDeleteCulturalNote(btn.dataset.cultureDelete)
        .then(function(res){
          culturalNotes=(res&&(res.culturalNotes||res.notes))||culturalNotes.filter(function(n){
            return n.id!==btn.dataset.cultureDelete;
          });
          toast(t("culturalNoteDeleted"));
          renderAdmin();
        }).catch(adminError);
    });
  });
  var cancelBtn=$("culture-cancel");
  if(cancelBtn) cancelBtn.addEventListener("click",function(){
    adminState.cultureForm=null;
    renderAdmin();
  });
  var form=$("culture-form");
  if(form) form.addEventListener("submit",function(ev){
    ev.preventDefault();
    var fd=new FormData(form);
    var note={id:adminState.cultureForm&&adminState.cultureForm.id
        ?adminState.cultureForm.id:undefined,
      region:String(fd.get("region")||"canton"),
      lesson:Number(fd.get("lesson")),
      lang:String(fd.get("lang")||lang),
      title:String(fd.get("title")||"").trim(),
      text:String(fd.get("text")||"").trim()};
    var err=$("culture-error");
    if(!note.text){
      if(err){ err.textContent=t("culturalNoteTextRequired"); err.hidden=false; }
      return;
    }
    services.adminSaveCulturalNote(note).then(function(res){
      if(res&&(res.culturalNotes||res.notes)) culturalNotes=res.culturalNotes||res.notes;
      adminState.cultureForm=null;
      toast(t("culturalNoteSaved"));
      renderAdmin();
    }).catch(function(e){
      if(err){
        err.textContent=String((e&&e.message)||e);
        err.hidden=false;
      }
    });
  });
}

function adminTabsHTML(tab){
  var tabs=[["vocab","languages","adminTabVocab"],["users","users","adminTabUsers"],
    ["messages","message","adminTabMessages"],["content","book","adminTabContent"],
    ["lyrics","music","adminTabLyrics"],
    ["packages","tools","adminTabPackages"],
    ["backup","layers","adminTabBackup"],
    ["logs","alert","adminTabLogs"],
    ["settings","pen","adminTabSettings"]];
  return '<nav class="admin-tabs" aria-label="Admin">'
    +tabs.map(function(p){
      var label=t(p[2]);
      if(p[0]==="messages"&&adminState.unreadMessages>0)
        label+=" ("+adminState.unreadMessages+")";
      return '<button type="button" data-admin-tab="'+p[0]+'" aria-pressed="'
        +(tab===p[0])+'">'+icon(p[1])+esc(label)+"</button>";
    }).join("")+"</nav>";
}
function renderAdmin(){
  var el=$("view-admin"); if(!el) return;
  if(!isAdmin){
    /* No admin rights: no panel at all (showView also redirects to
       the Profile sign-in). Server actions enforce the same gate. */
    el.innerHTML="";
    return;
  }
  var allBooks=[];
  BOOKS.forEach(function(title,b){ if(title) allBooks.push(b); });
  var html='<div class="wrap"><section class="block admin-block" style="margin-top:26px"><h2>'
    +esc(t("adminTitle"))+'</h2><p class="sub">'+esc(t("adminSub"))+"</p>";
  /* One section at a time (épuré): vocabulary / content / lyrics /
     packages / backup / settings. */
  var tab=adminState.tab;
  html+=adminTabsHTML(tab);
  if(tab==="vocab") html+=adminVocabHTML();
  if(tab==="users"){
  html+='<h3 class="admin-sec">'+esc(t("usersTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("usersSub"))+"</p>"
    +'<div id="admin-users"><p class="sub">…</p></div>';
  }
  if(tab==="messages"){
  html+='<h3 class="admin-sec">'+esc(t("messagesTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("messagesSub"))+"</p>"
    +'<div id="admin-messages"><p class="sub">…</p></div>';
  }
  if(tab==="settings"){
  /* Generated-voice status only: no service keys are entered in
     the app. A voice service configured earlier server-side is
     still used; otherwise each device's Cantonese voice reads. */
  html+='<h3 class="admin-sec">'+esc(t("voiceStatusTitle"))+"</h3>"
    +'<p class="voice-status" id="voice-status">'+esc(voiceStatus.configured
        ? t("voiceConfigured",{x:voiceStatus.provider==="microsoft"?"Microsoft Azure":"AWS Polly"})
        : t("voiceNotConfigured"))+"</p>"
    +'<div class="form-actions"><button class="btn light" type="button" id="admin-voice-test">'
    +esc(t("voiceTest"))+"</button></div>";
  html+=audioPreloadHTML();
  }
  if(tab==="content"){
  /* Books */
  html+='<h3 class="admin-sec">'+esc(t("booksTitle").replace(/<[^>]*>/g,""))+"</h3>"
    +'<div class="admin-list">'
    +allBooks.map(function(b){
      var count=visibleLessons().filter(function(i){return DATA.lessons[i].book===b}).length;
      return '<div class="admin-row"><span class="admin-row-main"><b>'+esc(bookTitle(b))+"</b>"
        +(deletedBooks[b]?' <span class="badge voice">'+esc(t("hiddenLabel"))+"</span>":"")
        +'<small>'+esc(bookMeta(b))+" · "+count+" "+esc(t("statLessons"))+"</small></span>"
        +'<button class="toolbtn" data-admin-book-edit="'+b+'">'+esc(t("edit"))+"</button>"
        +(b>=2?'<button class="toolbtn alt" data-admin-book-delete="'+b+'">'
          +esc(deletedBooks[b]?t("restore"):t("deleteBtn"))+"</button>":"")
        +"</div>";
    }).join("")+"</div>"
    +'<button class="btn jade" id="admin-book-add">'+esc(t("addBook"))+"</button>";
  if(adminState.bookForm!==null){
    var bf=adminState.bookForm;
    html+='<form class="edit-form admin-form" id="admin-book-form"><h3>'
      +esc(bf==="new"?t("addBook"):t("edit"))+"</h3>"
      +'<label>'+esc(t("bookTitle"))+'<input name="title" maxlength="120" required value="'
      +esc(bf==="new"?"":bookTitle(bf))+'"></label>'
      +'<label>'+esc(t("bookMeta"))+'<input name="meta" maxlength="300" value="'
      +esc(bf==="new"?"":(BOOK_META[bf]||""))+'"></label>'
      +'<div class="form-actions"><button class="btn primary" type="submit">'+esc(t("save"))+"</button>"
      +'<button class="btn light" type="button" id="admin-book-cancel">'+esc(t("cancel"))+"</button></div></form>";
  }
  /* Volumes */
  html+='<h3 class="admin-sec">'+esc(t("volume"))+"</h3><div class=\"admin-list\">";
  allBooks.forEach(function(b){
    bookVolumes(b).forEach(function(v){
      var count=visibleLessons().filter(function(i){
        return DATA.lessons[i].book===b&&DATA.lessons[i].vol===v;
      }).length;
      html+='<div class="admin-row"><span class="admin-row-main"><b>'
        +esc(bookTitle(b))+" · "+esc(t("volume"))+" "+v
        +(volumeLabels[b+"-"+v]?" · "+esc(volumeLabels[b+"-"+v]):"")+"</b>"
        +"<small>"+count+" "+esc(t("statLessons"))+"</small></span>"
        +'<button class="toolbtn" data-admin-volume-edit="'+b+":"+v+'">'+esc(t("edit"))+"</button>"
        +(count===0?'<button class="toolbtn alt" data-admin-volume-delete="'+b+":"+v+'">'
          +esc(t("deleteBtn"))+"</button>":"")
        +"</div>";
    });
  });
  html+='</div><form class="edit-form admin-form" id="admin-volume-form"><h3>'+esc(t("addVolume"))+"</h3>"
    +'<label>'+esc(t("book"))+'<select name="book">'
    +allBooks.map(function(b){return '<option value="'+b+'">'+esc(bookTitle(b))+"</option>"}).join("")
    +'</select></label><label>'+esc(t("volume"))+'<input name="vol" type="number" min="1" max="99" value="1" required></label>'
    +'<label>'+esc(t("volumeLabel"))+'<input name="label" maxlength="120"></label>'
    +'<div class="form-actions"><button class="btn primary" type="submit">'+esc(t("save"))+"</button></div></form>";
  /* Lessons */
  html+='<h3 class="admin-sec">'+esc(t("lessons"))+"</h3>"
    +'<div class="admin-list">'
    +LESSONS.map(function(L,i){
      if(!L.t&&!catalogLessonSlots[i]) return "";
      var meta=DATA.lessons[i];
      return '<div class="admin-row"><span class="admin-row-main"><b>'+esc(L.t)+"</b>"
        +(deletedLessons[i]?' <span class="badge voice">'+esc(t("hiddenLabel"))+"</span>":"")
        +"<small>"+esc(lessonShort(i))+" · "+esc(L.e)+"</small></span>"
        +'<button class="toolbtn" data-admin-lesson-edit="'+i+'">'+esc(t("edit"))+"</button>"
        +'<button class="toolbtn alt" data-admin-lesson-delete="'+i+'">'
        +esc(deletedLessons[i]?t("restore"):t("deleteBtn"))+"</button>"
        +(i<41&&catalogLessonSlots[i]
          ?'<button class="toolbtn" data-admin-lesson-reset="'+i+'">'+esc(t("resetOriginal"))+"</button>":"")
        +"</div>";
    }).join("")+"</div>"
    +'<button class="btn jade" id="admin-lesson-add">'+esc(t("addLesson"))+"</button>";
  if(adminState.lessonForm!==null){
    var lf=adminState.lessonForm;
    var isNew=lf==="new";
    var meta=adminState.lessonMeta&&adminState.lessonDraftKey===String(lf)
      ?adminState.lessonMeta
      :(isNew?{book:allBooks[0]||0,vol:1,n:1}:DATA.lessons[lf]);
    html+='<form class="edit-form admin-form" id="admin-lesson-form"><h3>'
      +esc(isNew?t("addLesson"):t("editLesson"))+"</h3>"
      +'<label>'+esc(t("book"))+'<select name="book">'
      +allBooks.map(function(b){
        return '<option value="'+b+'"'+(meta.book===b?" selected":"")+">"+esc(bookTitle(b))+"</option>";
      }).join("")+"</select></label>"
      +'<div class="form-row"><label>'+esc(t("volume"))
      +'<input name="vol" type="number" min="1" max="99" required value="'+meta.vol+'"></label>'
      +'<label>'+esc(t("lessonNumber"))
      +'<input name="n" type="number" min="1" max="999" required value="'+meta.n+'"></label></div>'
      +'<label>'+esc(t("lessonTitleZh"))+'<input name="titleZh" maxlength="200" required value="'
      +esc(meta.titleZh!==undefined?meta.titleZh:(isNew?"":LESSONS[lf].t))+'"></label>'
      +'<label>'+esc(t("lessonTitleEn"))+'<input name="titleEn" maxlength="300" value="'
      +esc(meta.titleEn!==undefined?meta.titleEn:(isNew?"":LESSONS[lf].e))+'"></label>';
    html+='<div class="smart-fill"><h4>'+icon("sparkles")+esc(t("smartTitle"))+"</h4>"
      +'<p class="smart-sub">'+esc(t("smartSub"))+"</p>"
      +'<div class="smart-grid">'
      +'<div class="smart-panel"><label for="smart-dialogue-text">'+esc(t("smartDialogue"))+"</label>"
      +'<textarea id="smart-dialogue-text" rows="6" maxlength="30000" placeholder="'
      +esc(t("smartDialoguePh"))+'">'+esc(adminState.pasteDialogue)+"</textarea>"
      +'<button type="button" class="btn primary" id="smart-fill-dialogue"'
      +(adminState.pasteBusy?" disabled":"")+">"
      +esc(t(adminState.pasteBusy==="dialogue"?"smartWorking":"smartFillDialogue"))+"</button></div>"
      +'<div class="smart-panel"><label for="smart-vocab-text">'+esc(t("smartVocab"))+"</label>"
      +'<textarea id="smart-vocab-text" rows="6" maxlength="30000" placeholder="'
      +esc(t("smartVocabPh"))+'">'+esc(adminState.pasteVocab)+"</textarea>"
      +'<button type="button" class="btn primary" id="smart-fill-vocab"'
      +(adminState.pasteBusy?" disabled":"")+">"
      +esc(t(adminState.pasteBusy==="vocab"?"smartWorking":"smartFillVocab"))+"</button></div>"
      +"</div>"
      +(adminState.pasteStatus
        ? '<p class="smart-status" role="status">'+esc(adminState.pasteStatus)+"</p>" : "")
      +"</div>";
    html+=lessonEditorHTML();
    html+='<p class="form-error" id="admin-lesson-error" role="alert" hidden></p>'
      +'<div class="form-actions"><button class="btn primary" type="submit">'+esc(t("save"))+"</button>"
      +'<button class="btn light" type="button" id="admin-lesson-cancel">'+esc(t("cancel"))+"</button></div></form>";
  }
  }
  if(tab==="lyrics"){
  html+='<h3 class="admin-sec">'+esc(t("adminLyricsTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("adminLyricsSub"))+"</p>"
    +'<div id="admin-lyrics"><p class="sub">'+esc(t("adminLyricsLoading"))+"</p></div>"
    +'<div id="admin-lyrics-modal-root"></div>';
  }
  if(tab==="packages"){
  html+=packagesAdminHTML();
  }
  if(tab==="backup"){
  html+=backupHTML();
  }
  if(tab==="logs"){
  html+='<h3 class="admin-sec">'+esc(t("logsTitle"))+"</h3>"
    +'<p class="sub">'+esc(t("logsSub"))+"</p>"
    +'<div id="admin-logs"><p class="sub">'+esc(t("logsLoading"))+"</p></div>";
  }
  html+="</section></div>";
  el.innerHTML=html;
  labelInputs(el);
  bindAdmin(allBooks);
  loadAdminLyrics();
  if(tab==="users") loadAdminUsers();
  if(tab==="logs") loadAdminErrorLogs();
  if(tab==="messages") loadAdminMessages();
  else refreshUnreadMessages();
}

/* Admin lyrics tab, rebuilt from scratch (2026-12-31): every
   playlist song with add / edit / delete. The list and the edit
   modalbox repaint independently — searching, filtering or
   previewing never remounts the editor under the admin's
   fingers. Songs whose lyrics only exist in the bundled
   snapshot count as having lyrics (that is what learners see);
   a deletion tombstone from the server wins over the snapshot. */
var adminLyricsEditorHandle=null;
function loadAdminLyrics(){
  var box=$("admin-lyrics"); if(!box) return;
  services.adminListSongLyrics()
    .catch(function(){ return {entries:[],deletedVideoIds:[],
      loadFailed:true}; })
    .then(function(results){
      if(!$("admin-lyrics")) return;
      var loadFailed=!!(results&&results.loadFailed);
      var tracks=preloadedPlaylistTracks();
      var entries=(results&&results.entries)||[];
      var byId={},deleted={};
      entries.forEach(function(e){ byId[e.videoId]=e; });
      (results.deletedVideoIds||[]).forEach(function(id){
        deleted[id]=true;
      });
      function effectiveEntry(tr){
        if(byId[tr.videoId]) return byId[tr.videoId];
        var bundled=!deleted[tr.videoId]&&BUNDLED_LYRICS[tr.videoId];
        if(bundled) return {videoId:tr.videoId,title:bundled.title,
          artist:bundled.artist,text:bundled.text,
          annotations:bundled.annotations,
          lineCount:bundled.text.split(/\r?\n/)
            .filter(function(l){ return l.trim(); }).length,
          bundled:true};
        return null;
      }
      var songs=tracks.map(function(tr){
        return {videoId:tr.videoId,
          title:toHongKongTraditional(tr.title),
          artist:toHongKongTraditional(tr.artist),
          entry:effectiveEntry(tr),unknown:loadFailed};
      });
      entries.forEach(function(e){
        if(!tracks.some(function(tr){ return tr.videoId===e.videoId; }))
          songs.push({videoId:e.videoId,
            title:toHongKongTraditional(e.title||e.videoId),
            artist:toHongKongTraditional(e.artist||""),
            entry:e,unknown:false});
      });
      if(!songs.length){
        box.innerHTML='<p class="sub">'
          +esc(t("adminLyricsNoTracks"))+"</p>";
        return;
      }
      var withLyrics=songs.filter(function(x){ return x.entry; }).length;
      function paintPreviews(){
        document.querySelectorAll("[data-lyrics-preview-box]")
          .forEach(function(holder){
            var id=holder.dataset.lyricsPreviewBox;
            var song=songs.filter(function(x){
              return x.videoId===id;
            })[0];
            holder.innerHTML=adminState.lyricsPreview===id&&song
              ?songPreviewHTML(id,song.title):"";
          });
        document.querySelectorAll("[data-lyrics-preview]")
          .forEach(function(btn){
            var on=adminState.lyricsPreview===btn.dataset.lyricsPreview;
            btn.setAttribute("aria-expanded",String(on));
            btn.innerHTML=icon("play")+esc(t(on
              ?"songPreviewClose":"songPreview"));
          });
        var modalBtn=$("admin-lyrics-preview");
        if(modalBtn){
          var onModal=adminState.lyricsPreview===adminState.lyricsEdit;
          modalBtn.setAttribute("aria-expanded",String(onModal));
          modalBtn.innerHTML=icon("play")+esc(t(onModal
            ?"songPreviewClose":"songPreview"));
        }
        var modalBox=$("admin-lyrics-preview-box");
        if(modalBox){
          var current=songs.filter(function(x){
            return x.videoId===adminState.lyricsEdit;
          })[0];
          modalBox.innerHTML=onModal&&current
            ?songPreviewHTML(current.videoId,current.title):"";
        }
      }
      function paint(){
        var q=adminState.lyricsSearch.trim().toLowerCase();
        var filter=adminState.lyricsFilter||"all";
        var visible=songs.filter(function(x){
          if(filter==="with"&&!x.entry) return false;
          if(filter==="without"&&x.entry) return false;
          return !q||(x.title+" "+x.artist).toLowerCase().indexOf(q)>=0;
        });
        box.innerHTML=(loadFailed
            ?'<p class="form-error" role="alert">'
              +esc(t("adminLyricsLoadFailed"))
              +' <button type="button" class="toolbtn"'
              +' id="admin-lyrics-retry">'
              +esc(t("retryBtn"))+"</button></p>"
            :'<p class="voice-status">'
              +esc(t("adminLyricsCount",
                {a:withLyrics,b:songs.length}))+"</p>")
          +'<p class="admin-search-label">'
          +esc(t("adminLyricsSearchPh"))+"</p>"
          +'<div class="sticky-search admin-searchbar">'
          +'<label class="admin-search-field">'
          +'<input type="search" id="admin-lyrics-search" value="'
          +esc(adminState.lyricsSearch)+'" placeholder="'
          +esc(t("adminLyricsSearchPh"))+'" aria-label="'
          +esc(t("adminLyricsSearchPh"))+'"></label></div>'
          +'<div class="lyrics-filter-chips" role="group" aria-label="'
          +esc(t("adminLyricsTitle"))+'">'
          +[["all","filterAll",songs.length],
            ["with","adminLyricsWith",withLyrics],
            ["without","adminLyricsWithout",songs.length-withLyrics]
           ].map(function(f){
            return '<button type="button" class="fchip"'
              +' data-lyrics-filter="'+f[0]+'" aria-pressed="'
              +(filter===f[0])+'">'
              +esc(t(f[1]))+" ("+f[2]+")</button>";
          }).join("")+"</div>"
          +(visible.length
            ?'<div class="admin-list">'+visible.map(function(x){
              return '<div class="admin-row"><span class="admin-row-main"><b>'
                +esc(x.title)+"</b>"
                +(loadFailed?""
                  :' <span class="badge voice">'
                    +esc(t(x.entry?"adminLyricsHas"
                      :"adminLyricsMissing"))+"</span>")
                +"<small>"+esc(x.artist||"")
                +(x.entry?" · "+x.entry.lineCount+" "
                  +esc(t("lyrics")):"")
                +"</small></span>"
                +(x.entry?"":bingLyricsBtn(x.title,x.artist,"toolbtn alt"))
                +'<button type="button" class="toolbtn alt"'
                +' data-lyrics-preview="'+esc(x.videoId)+'"'
                +' aria-expanded="false"></button>'
                +'<button type="button" class="toolbtn"'
                +' data-lyrics-edit="'+esc(x.videoId)+'">'
                +esc(t(x.entry||loadFailed?"lyricsAdminEdit"
                  :"lyricsAdminAdd"))+"</button>"
                +(x.entry
                  ?'<button type="button" class="toolbtn alt"'
                    +' data-lyrics-delete="'+esc(x.videoId)+'">'
                    +esc(t("deleteBtn"))+"</button>"
                  :"")
                +"</div>"
                +'<div data-lyrics-preview-box="'+esc(x.videoId)+'"></div>';
            }).join("")+"</div>"
            :'<p class="sub">'+esc(t("adminLyricsNoMatch"))+"</p>");
        labelInputs(box);
        paintPreviews();
        var retryBtn=$("admin-lyrics-retry");
        if(retryBtn) retryBtn.addEventListener("click",loadAdminLyrics);
        var search=$("admin-lyrics-search");
        if(search){
          var searchTimer=null,searchComposing=false;
          var applySearch=function(){
            adminState.lyricsSearch=search.value;
            var pos=search.selectionStart;
            paint();
            var again=$("admin-lyrics-search");
            if(again){ again.focus();
              try{ again.setSelectionRange(pos,pos); }catch(e){} }
          };
          search.addEventListener("compositionstart",function(){
            searchComposing=true;
          });
          search.addEventListener("compositionend",function(){
            searchComposing=false; applySearch();
          });
          search.addEventListener("input",function(){
            if(searchComposing) return;
            if(searchTimer) clearTimeout(searchTimer);
            searchTimer=setTimeout(applySearch,180);
          });
        }
        box.querySelectorAll("[data-lyrics-filter]").forEach(function(btn){
          btn.addEventListener("click",function(){
            adminState.lyricsFilter=btn.dataset.lyricsFilter;
            paint();
          });
        });
        box.querySelectorAll("[data-lyrics-preview]").forEach(function(btn){
          btn.addEventListener("click",function(){
            toggleSongPreview(btn.dataset.lyricsPreview);
            paintPreviews();
          });
        });
        box.querySelectorAll("[data-lyrics-edit]").forEach(function(btn){
          btn.addEventListener("click",function(){
            adminState.lyricsEdit=btn.dataset.lyricsEdit;
            paintEditor();
          });
        });
        box.querySelectorAll("[data-lyrics-delete]").forEach(function(btn){
          btn.addEventListener("click",function(){
            if(!btn.dataset.confirming){
              btn.dataset.confirming="1";
              btn.textContent=t("confirmDelete");
              setTimeout(function(){
                if(btn.isConnected){
                  btn.dataset.confirming="";
                  btn.textContent=t("deleteBtn");
                }
              },3500);
              return;
            }
            btn.disabled=true;
            services.adminDeleteSongLyrics(btn.dataset.lyricsDelete)
              .then(function(){
                toast(t("lyricsAdminDeleted"));
                if(adminState.lyricsEdit===btn.dataset.lyricsDelete)
                  closeLyricsModal();
                loadAdminLyrics();
              }).catch(adminError);
          });
        });
      }
      /* Edit/Add modalbox: title, then (no lyrics yet) the Bing
         search, then the prefilled form, then Preview. Painted
         only when the edited song changes. */
      function closeLyricsModal(){
        adminState.lyricsEdit=null;
        if(adminLyricsEditorHandle){
          adminLyricsEditorHandle.destroy();
          adminLyricsEditorHandle=null;
        }
        document.body.classList.remove("lyrics-modal-open");
        var root=$("admin-lyrics-modal-root");
        if(root) root.innerHTML="";
      }
      function paintEditor(){
        var root=$("admin-lyrics-modal-root"); if(!root) return;
        var song=songs.filter(function(x){
          return x.videoId===adminState.lyricsEdit;
        })[0];
        if(!song){ closeLyricsModal(); return; }
        if(adminLyricsEditorHandle
          &&adminLyricsEditorHandle.videoId===song.videoId
          &&root.querySelector("[data-le-text]")) return;
        if(adminLyricsEditorHandle){
          adminLyricsEditorHandle.destroy();
          adminLyricsEditorHandle=null;
        }
        document.body.classList.add("lyrics-modal-open");
        root.innerHTML='<div class="lyrics-modal admin-lyrics-modal"'
          +' data-lyrics-modal-backdrop>'
          +'<div class="lyrics-dialog admin-lyrics-dialog" role="dialog"'
          +' aria-modal="true" aria-label="'
          +esc(t(song.entry||song.unknown?"lyricsAdminEdit"
            :"lyricsAdminAdd")+" — "+song.title)+'">'
          +'<button type="button" class="lyrics-modal-close"'
          +' id="admin-lyrics-close" aria-label="'
          +esc(t("lyricsEditorClose"))+'">×</button>'
          +'<div class="edit-form admin-form"><h3>'
          +esc(t(song.entry||song.unknown?"lyricsAdminEdit"
            :"lyricsAdminAdd"))+" — "
          +esc(song.title)+(song.artist?" · "+esc(song.artist):"")
          +"</h3>"
          +(song.entry?"":'<div class="lyrics-actions">'
            +bingLyricsBtn(song.title,song.artist,"btn light")+"</div>")
          +'<div id="admin-lyrics-editor-mount"></div>'
          +'<div class="form-actions"><button type="button"'
          +' class="btn light" id="admin-lyrics-preview"'
          +' aria-expanded="false"></button></div>'
          +'<div id="admin-lyrics-preview-box"></div>'
          +"</div></div></div>";
        labelInputs(root);
        paintPreviews();
        var backdrop=root.querySelector("[data-lyrics-modal-backdrop]");
        if(backdrop) backdrop.addEventListener("click",function(ev){
          if(ev.target===backdrop) closeLyricsModal();
        });
        var closeBtn=$("admin-lyrics-close");
        if(closeBtn) closeBtn.addEventListener("click",closeLyricsModal);
        root.onkeydown=function(ev){
          if(ev.key==="Escape"){
            ev.stopPropagation(); closeLyricsModal();
          }
        };
        var previewBtn=$("admin-lyrics-preview");
        if(previewBtn) previewBtn.addEventListener("click",function(){
          toggleSongPreview(song.videoId);
          paintPreviews();
        });
        adminLyricsEditorHandle=mountLyricsEditor(
          $("admin-lyrics-editor-mount"),song,{
            knownExists:!!(song.entry||song.unknown),
            seedText:(song.entry&&song.entry.text)||"",
            seedAnnotations:(song.entry&&song.entry.annotations)
              ||undefined,
            onSaved:function(){
              closeLyricsModal();
              loadAdminLyrics();
            },
            onDeleted:function(){
              closeLyricsModal();
              loadAdminLyrics();
            },
            onCancel:closeLyricsModal
          });
        var dialog=root.querySelector(".admin-lyrics-dialog");
        if(dialog) dialog.scrollTop=0;
      }
      paint();
      paintEditor();
    }).catch(function(){
      if($("admin-lyrics"))
        $("admin-lyrics").innerHTML='<p class="form-error" role="alert">'
          +esc(t("adminLyricsNoTracks"))+"</p>";
    });
}

/* Admin → Error logs (Lam, 2027-01-02): recent masked failures
   (server / client / sign-in / email / NMT / playlist) with
   search, source/level/period filters, progressive loading,
   expandable detail, copy-detail and clear-all with explicit
   confirmation. Reading and clearing are enforced server-side
   for admin sessions (adminListErrorLogs / adminClearErrorLogs);
   this tab only exists inside the admin panel. Only the search
   bar is sticky, like every other tab. */
function errorLogSourceLabel(source){
  return t({server:"logsSourceServer",client:"logsSourceClient",
    auth:"logsSourceAuth",email:"logsSourceEmail",nmt:"logsSourceNmt",
    playlist:"logsSourcePlaylist",lyrics:"logsSourceLyrics"}[source]||"logsSourceServer");
}
function errorLogLevelLabel(level){
  return t({info:"logsLevelInfo",warn:"logsLevelWarn",
    error:"logsLevelError"}[level]||"logsLevelError");
}
function errorLogDate(iso){
  var d=new Date(iso);
  if(isNaN(d.getTime())) return String(iso||"");
  try{
    return d.toLocaleString(
      lang==="fr"?"fr-FR":lang==="zh"?"zh-CN":"en-GB",
      {dateStyle:"medium",timeStyle:"medium"});
  }catch(e){ return d.toISOString(); }
}
function errorLogDetailText(entry){
  var lines=[
    errorLogDate(entry.updatedAt)+" · "+errorLogSourceLabel(entry.source)
      +" · "+errorLogLevelLabel(entry.level)
      +(entry.occurrences>1?" · "+t("logsOccurrences",{n:entry.occurrences}):""),
    entry.message||""
  ];
  if(entry.code) lines.push("Code: "+entry.code);
  if(entry.action) lines.push("Action: "+entry.action);
  if(entry.page) lines.push("Page: "+entry.page);
  lines.push(t("logsFirstSeen")+": "+errorLogDate(entry.createdAt));
  lines.push(t("logsLastSeen")+": "+errorLogDate(entry.updatedAt));
  if(entry.context) lines.push(entry.context);
  return lines.join("\n");
}
function loadAdminErrorLogs(){
  var box=$("admin-logs"); if(!box) return;
  function options(list,current){
    return list.map(function(o){
      return '<option value="'+o[0]+'"'
        +(current===o[0]?" selected":"")+">"+esc(t(o[1]))+"</option>";
    }).join("");
  }
  box.innerHTML=
    '<div class="sticky-search admin-searchbar">'
    +'<label class="admin-search-field">'
    +'<input type="search" id="admin-logs-search" value="'
    +esc(adminState.logsQuery)+'" placeholder="'
    +esc(t("logsSearchPh"))+'" aria-label="'
    +esc(t("logsSearchPh"))+'"></label></div>'
    +'<div class="logs-filters">'
    +'<label>'+esc(t("logsSource"))
    +'<select id="admin-logs-source" aria-label="'+esc(t("logsSource"))+'">'
    +options([["all","logsAllSources"],["server","logsSourceServer"],
      ["client","logsSourceClient"],["auth","logsSourceAuth"],
      ["email","logsSourceEmail"],["nmt","logsSourceNmt"],
      ["playlist","logsSourcePlaylist"],["lyrics","logsSourceLyrics"]],adminState.logsSource)
    +"</select></label>"
    +'<label>'+esc(t("logsLevel"))
    +'<select id="admin-logs-level" aria-label="'+esc(t("logsLevel"))+'">'
    +options([["all","logsAllLevels"],["error","logsLevelError"],
      ["warn","logsLevelWarn"],["info","logsLevelInfo"]],
      adminState.logsLevel)
    +"</select></label>"
    +'<label>'+esc(t("logsPeriod"))
    +'<select id="admin-logs-period" aria-label="'+esc(t("logsPeriod"))+'">'
    +options([["all","logsPeriodAll"],["24h","logsPeriod24h"],
      ["7d","logsPeriod7d"],["30d","logsPeriod30d"]],
      adminState.logsPeriod)
    +"</select></label>"
    +'<button type="button" class="toolbtn" id="admin-logs-refresh">'
    +esc(t("logsRefresh"))+"</button>"
    +'<button type="button" class="toolbtn alt" id="admin-logs-clear">'
    +esc(t("logsClear"))+"</button>"
    +"</div>"
    +'<div id="admin-logs-confirm" hidden></div>'
    +'<p class="voice-status" id="admin-logs-count" role="status"></p>'
    +'<div id="admin-logs-list"><p class="sub">'
    +esc(t("logsLoading"))+"</p></div>";
  labelInputs(box);

  var pageSize=25;
  function paintList(){
    var list=$("admin-logs-list"); if(!list) return;
    var count=$("admin-logs-count");
    if(count) count.textContent=t("logsCount",{
      a:adminState.logsEntries.length,b:adminState.logsTotal,
      c:adminState.logsStored});
    if(!adminState.logsEntries.length){
      list.innerHTML='<p class="sub">'+esc(t("logsEmpty"))+"</p>";
      return;
    }
    list.innerHTML='<div class="admin-list logs-list">'
      +adminState.logsEntries.map(function(entry,i){
        var meta=[errorLogDate(entry.updatedAt),
          errorLogSourceLabel(entry.source),
          entry.code||"",entry.action||"",entry.page||""]
          .filter(Boolean).join(" · ");
        return '<div class="admin-row logs-row">'
          +'<span class="admin-row-main">'
          +'<b><span class="badge logs-level logs-level-'
          +esc(entry.level)+'">'+esc(errorLogLevelLabel(entry.level))
          +"</span> "+esc(entry.message)
          +(entry.occurrences>1
            ?' <span class="badge voice">'
              +esc(t("logsOccurrences",{n:entry.occurrences}))+"</span>"
            :"")
          +"</b><small>"+esc(meta)+"</small>"
          +'<details class="logs-detail"><summary>'
          +esc(t("logsDetail"))+"</summary>"
          +'<pre>'+esc(errorLogDetailText(entry))+"</pre></details>"
          +"</span>"
          +'<button type="button" class="toolbtn" data-logs-copy="'+i+'">'
          +esc(t("logsCopy"))+"</button>"
          +"</div>";
      }).join("")+"</div>"
      +(adminState.logsEntries.length<adminState.logsTotal
        ?'<div class="form-actions"><button type="button" class="btn light"'
          +' id="admin-logs-more">'+esc(t("logsLoadMore"))
          +" ("+adminState.logsEntries.length+"/"+adminState.logsTotal
          +")</button></div>"
        :"");
    list.querySelectorAll("[data-logs-copy]").forEach(function(btn){
      btn.addEventListener("click",function(){
        var entry=adminState.logsEntries[+btn.dataset.logsCopy];
        if(!entry) return;
        var text=errorLogDetailText(entry);
        function fallback(){
          var area=document.createElement("textarea");
          area.value=text; area.setAttribute("readonly","");
          area.style.position="fixed"; area.style.opacity="0";
          document.body.appendChild(area); area.select();
          var ok=false;
          try{ ok=document.execCommand("copy"); }catch(e){}
          area.remove();
          toast(t(ok?"logsCopied":"logsCopyFailed"));
        }
        if(navigator.clipboard&&navigator.clipboard.writeText)
          navigator.clipboard.writeText(text)
            .then(function(){ toast(t("logsCopied")); })
            .catch(fallback);
        else fallback();
      });
    });
    var more=$("admin-logs-more");
    if(more) more.addEventListener("click",function(){
      more.disabled=true;
      fetchPage(adminState.logsEntries.length,true);
    });
  }
  function fetchPage(offset,append){
    return services.adminListErrorLogs({
      source:adminState.logsSource,level:adminState.logsLevel,
      query:adminState.logsQuery,period:adminState.logsPeriod,
      offset:offset,limit:pageSize
    }).then(function(res){
      if(!$("admin-logs-list")) return;
      adminState.logsEntries=append
        ?adminState.logsEntries.concat(res.entries||[])
        :(res.entries||[]);
      adminState.logsTotal=res.total||0;
      adminState.logsStored=res.stored||0;
      adminState.logsLoaded=true;
      paintList();
    }).catch(function(){
      var list=$("admin-logs-list");
      if(list) list.innerHTML='<p class="form-error" role="alert">'
        +esc(t("logsLoadFailed"))
        +' <button type="button" class="toolbtn" id="admin-logs-retry">'
        +esc(t("retryBtn"))+"</button></p>";
      var retry=$("admin-logs-retry");
      if(retry) retry.addEventListener("click",function(){
        fetchPage(0,false);
      });
    });
  }
  var search=$("admin-logs-search"),searchTimer=null;
  if(search) search.addEventListener("input",function(){
    if(searchTimer) clearTimeout(searchTimer);
    searchTimer=setTimeout(function(){
      adminState.logsQuery=search.value;
      fetchPage(0,false);
    },250);
  });
  [["admin-logs-source","logsSource"],["admin-logs-level","logsLevel"],
   ["admin-logs-period","logsPeriod"]].forEach(function(pair){
    var sel=$(pair[0]);
    if(sel) sel.addEventListener("change",function(){
      adminState[pair[1]]=sel.value;
      fetchPage(0,false);
    });
  });
  var refresh=$("admin-logs-refresh");
  if(refresh) refresh.addEventListener("click",function(){
    fetchPage(0,false);
  });
  var clearBtn=$("admin-logs-clear");
  if(clearBtn) clearBtn.addEventListener("click",function(){
    var confirmBox=$("admin-logs-confirm"); if(!confirmBox) return;
    confirmBox.hidden=false;
    confirmBox.innerHTML='<p class="form-error" role="alert">'
      +esc(t("logsClearConfirm"))+"</p>"
      +'<div class="form-actions">'
      +'<button type="button" class="btn primary" id="admin-logs-clear-yes">'
      +esc(t("logsClearConfirmBtn"))+"</button>"
      +'<button type="button" class="btn light" id="admin-logs-clear-no">'
      +esc(t("cancel"))+"</button></div>";
    var no=$("admin-logs-clear-no");
    if(no) no.addEventListener("click",function(){
      confirmBox.hidden=true; confirmBox.innerHTML="";
    });
    var yes=$("admin-logs-clear-yes");
    if(yes) yes.addEventListener("click",function(){
      yes.disabled=true;
      services.adminClearErrorLogs().then(function(){
        confirmBox.hidden=true; confirmBox.innerHTML="";
        toast(t("logsCleared"));
        fetchPage(0,false);
      }).catch(adminError);
    });
  });
  fetchPage(0,false);
}

function bindAdmin(allBooks){
  document.querySelectorAll("[data-admin-tab]").forEach(function(btn){
    btn.addEventListener("click",function(){
      if(adminState.tab===btn.dataset.adminTab) return;
      adminState.tab=btn.dataset.adminTab;
      renderAdmin();
    });
  });
  bindAdminVocab();
  bindAudioPreload();
  bindBackup();
  bindPackagesAdmin();
  var voiceTest=$("admin-voice-test");
  if(voiceTest) voiceTest.addEventListener("click",function(){
    stopSpeech();
    speak("你好，我係女聲。",{gender:"f",variant:0,onend:function(){
      speak("你好，我係男聲。",{gender:"m",variant:0});
    }});
  });
  function confirmable(btn,fn){
    if(btn.dataset.confirming){
      btn.dataset.confirming=""; fn();
    } else {
      btn.dataset.confirming="1";
      var old=btn.textContent; btn.textContent=t("confirmDelete");
      setTimeout(function(){ if(btn.isConnected){btn.dataset.confirming="";btn.textContent=old;} },3500);
    }
  }
  var addBook=$("admin-book-add");
  if(addBook) addBook.addEventListener("click",function(){
    adminState.bookForm="new"; renderAdmin();
  });
  document.querySelectorAll("[data-admin-book-edit]").forEach(function(btn){
    btn.addEventListener("click",function(){
      adminState.bookForm=+btn.dataset.adminBookEdit; renderAdmin();
    });
  });
  document.querySelectorAll("[data-admin-book-delete]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var slot=+btn.dataset.adminBookDelete;
      var doIt=function(){
        services.adminDeleteBook(slot,!deletedBooks[slot])
          .then(function(){ return refreshCatalogAndRender(t(deletedBooks[slot]?"restoredOk":"deletedOk")); })
          .catch(adminError);
      };
      if(deletedBooks[slot]) doIt(); else confirmable(btn,doIt);
    });
  });
  var bookForm=$("admin-book-form");
  if(bookForm) bookForm.addEventListener("submit",function(ev){
    ev.preventDefault();
    var fd=new FormData(bookForm);
    services.adminSaveBook(
      adminState.bookForm==="new"?null:adminState.bookForm,
      String(fd.get("title")||"").trim(),
      String(fd.get("meta")||"").trim(),
    ).then(function(){
      adminState.bookForm=null;
      return refreshCatalogAndRender(t("savedOk"));
    }).catch(adminError);
  });
  var bookCancel=$("admin-book-cancel");
  if(bookCancel) bookCancel.addEventListener("click",function(){
    adminState.bookForm=null; renderAdmin();
  });
  document.querySelectorAll("[data-admin-volume-edit]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var parts=btn.dataset.adminVolumeEdit.split(":");
      var form=$("admin-volume-form");
      if(form){
        form.elements.book.value=parts[0];
        form.elements.vol.value=parts[1];
        form.elements.label.value=volumeLabels[parts[0]+"-"+parts[1]]||"";
        form.scrollIntoView({block:"center",behavior:"smooth"});
      }
    });
  });
  document.querySelectorAll("[data-admin-volume-delete]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var parts=btn.dataset.adminVolumeDelete.split(":");
      confirmable(btn,function(){
        services.adminDeleteVolume(+parts[0],+parts[1])
          .then(function(){ return refreshCatalogAndRender(t("deletedOk")); })
          .catch(adminError);
      });
    });
  });
  var volForm=$("admin-volume-form");
  if(volForm) volForm.addEventListener("submit",function(ev){
    ev.preventDefault();
    var fd=new FormData(volForm);
    services.adminSaveVolume(+fd.get("book"),+fd.get("vol"),String(fd.get("label")||"").trim())
      .then(function(){ return refreshCatalogAndRender(t("savedOk")); })
      .catch(adminError);
  });
  var addLesson=$("admin-lesson-add");
  if(addLesson) addLesson.addEventListener("click",function(){
    adminState.lessonForm="new"; adminState.lessonDraft=null; adminState.lessonMeta=null; renderAdmin();
    var f=$("admin-lesson-form");
    if(f) f.scrollIntoView({block:"start",behavior:"smooth"});
  });
  document.querySelectorAll("[data-admin-lesson-edit]").forEach(function(btn){
    btn.addEventListener("click",function(){
      adminState.lessonForm=+btn.dataset.adminLessonEdit; adminState.lessonDraft=null; adminState.lessonMeta=null; renderAdmin();
      var f=$("admin-lesson-form");
      if(f) f.scrollIntoView({block:"start",behavior:"smooth"});
    });
  });
  document.querySelectorAll("[data-admin-lesson-delete]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var slot=+btn.dataset.adminLessonDelete;
      var doIt=function(){
        var meta=DATA.lessons[slot];
        services.adminDeleteLesson(slot,!deletedLessons[slot],{
          bookSlot:meta.book,vol:meta.vol,n:meta.n,
          titleZh:LESSONS[slot].t,titleEn:LESSONS[slot].e,body:LESSONS[slot].b,
        }).then(function(){
          return refreshCatalogAndRender(t(deletedLessons[slot]?"restoredOk":"deletedOk"));
        }).catch(adminError);
      };
      if(deletedLessons[slot]) doIt(); else confirmable(btn,doIt);
    });
  });
  document.querySelectorAll("[data-admin-lesson-reset]").forEach(function(btn){
    btn.addEventListener("click",function(){
      var slot=+btn.dataset.adminLessonReset;
      confirmable(btn,function(){
        services.adminResetLesson(slot)
          .then(function(){ return refreshCatalogAndRender(t("restoredOk")); })
          .catch(adminError);
      });
    });
  });
  var lessonForm=$("admin-lesson-form");
  if(lessonForm) lessonForm.addEventListener("submit",function(ev){
    ev.preventDefault();
    var fd=new FormData(lessonForm);
    var isNew=adminState.lessonForm==="new";
    syncLessonDraft();
    var badAudio=(adminState.lessonDraft||[]).some(function(item){
      return item.kind==="dialogue"&&item.audio
        &&!/^https?:\/\/[^\s]+$/i.test(item.audio)
        &&!/^(assets\/|\/)/.test(item.audio);
    });
    if(badAudio){
      var errEl2=$("admin-lesson-error");
      if(errEl2){ errEl2.textContent=t("edAudioBadUrl"); errEl2.hidden=false; }
      return;
    }
    var body=lessonBlocksFromDraft(adminState.lessonDraft||[]);
    if(!body.length){
      var errEl=$("admin-lesson-error");
      if(errEl){ errEl.textContent=t("edEmptyLesson"); errEl.hidden=false; }
      return;
    }
    services.adminSaveLesson({
      slot:isNew?null:adminState.lessonForm,
      bookSlot:+fd.get("book"),vol:+fd.get("vol"),n:+fd.get("n"),
      titleZh:String(fd.get("titleZh")||"").trim(),
      titleEn:String(fd.get("titleEn")||"").trim(),
      body:body,
    }).then(function(){
      adminState.lessonForm=null; adminState.lessonDraft=null; adminState.lessonMeta=null;
      return refreshCatalogAndRender(t("savedOk"));
    }).catch(function(err){
      var errEl=$("admin-lesson-error");
      if(errEl){ errEl.textContent=String((err&&err.message)||err); errEl.hidden=false; }
      adminError(err);
    });
  });
  var lessonCancel=$("admin-lesson-cancel");
  if(lessonCancel) lessonCancel.addEventListener("click",function(){
    adminState.lessonForm=null; adminState.lessonDraft=null; adminState.lessonMeta=null; renderAdmin();
  });
  var smartDialogue=$("smart-fill-dialogue");
  if(smartDialogue) smartDialogue.addEventListener("click",function(){
    runSmartFill("dialogue");
  });
  var smartVocab=$("smart-fill-vocab");
  if(smartVocab) smartVocab.addEventListener("click",function(){
    runSmartFill("vocab");
  });
  ["smart-dialogue-text","smart-vocab-text"].forEach(function(id){
    var el=$(id);
    if(el) el.addEventListener("input",function(){
      if(id==="smart-dialogue-text") adminState.pasteDialogue=el.value;
      else adminState.pasteVocab=el.value;
    });
  });
  /* Original audio by link only (URL), per dialogue section: paste
     the recording's URL, preview it, and it is published when the
     lesson is saved. No file upload. */
  if(lessonForm) lessonForm.addEventListener("change",function(ev){
    var input=ev.target.closest("[data-ed-audio-url]");
    if(!input) return;
    var idx=+input.dataset.edAudioUrl;
    var url=input.value.trim();
    var status=$("ed-audio-status-"+idx);
    if(url&&!/^https?:\/\/[^\s]+$/i.test(url)){
      if(status) status.textContent=t("edAudioBadUrl");
      toast(t("edAudioBadUrl"));
      return;
    }
    syncLessonDraft();
    renderAdmin();
    var f=$("admin-lesson-form");
    if(f) f.scrollIntoView({block:"start"});
  });
  if(lessonForm) lessonForm.addEventListener("click",function(ev){
    var btn=ev.target.closest("[data-ed-audio-remove]");
    if(!btn) return;
    syncLessonDraft();
    var item=(adminState.lessonDraft||[])[+btn.dataset.edAudioRemove];
    if(item){ item.audio=""; item.audioFile=""; }
    renderAdmin();
    var f=$("admin-lesson-form");
    if(f) f.scrollIntoView({block:"start"});
  });
  /* Visual editor: add/remove lines, words, notes and blocks. The
     draft is synced from the inputs first, then the form re-renders. */
  if(lessonForm) lessonForm.addEventListener("click",function(ev){
    var btn=ev.target.closest("[data-ed-add-row],[data-ed-del-row],[data-ed-add-block],[data-ed-del-block]");
    if(!btn) return;
    syncLessonDraft();
    var items=adminState.lessonDraft;
    if(btn.dataset.edAddRow!==undefined&&btn.dataset.edAddRow!==""){
      var item=items[+btn.dataset.edAddRow];
      if(item.kind==="dialogue") item.rows.push(["","","",""]);
      else if(item.kind==="vocab") item.rows.push(["","","",""]);
      else if(item.kind==="notes") item.notes.push("");
    } else if(btn.dataset.edDelRow){
      var parts=btn.dataset.edDelRow.split(":");
      var it=items[+parts[0]];
      if(it.rows) it.rows.splice(+parts[1],1);
      else if(it.notes) it.notes.splice(+parts[1],1);
    } else if(btn.dataset.edAddBlock){
      var kind=btn.dataset.edAddBlock;
      items.push(kind==="dialogue"
        ? {kind:"dialogue",title:"Dialogue",audio:"",audioFile:"",rows:[["","","",""]]}
        : kind==="vocab"
          ? {kind:"vocab",cat:"NOUNS",rows:[["","","",""]]}
          : {kind:"notes",title:"GRAMMAR",notes:[""]});
    } else if(btn.dataset.edDelBlock!==undefined&&btn.dataset.edDelBlock!==""){
      items.splice(+btn.dataset.edDelBlock,1);
    }
    renderAdmin();
    var f=$("admin-lesson-form");
    if(f) f.scrollIntoView({block:"start"});
  });
}


/* ================= Global speak buttons & init ================= */
document.addEventListener("click",function(ev){
  var sp=ev.target.closest("[data-say]");
  if(sp){ ev.stopPropagation(); speakWord(sp.dataset.say,{jyut:sp.dataset.jyut||""}); }
});
document.querySelectorAll("#langsel button").forEach(function(b){ b.setAttribute("aria-pressed", b.dataset.lang===lang?"true":"false"); });
document.documentElement.lang = lang==="zh" ? "zh-CN" : lang;
function safeRender(name,fn){
  try{ fn(); }catch(e){
    if(window.console) console.error("render failed:",name,e);
    reportClientErrorLog("client","error",
      "Render failed ("+name+"): "+String((e&&e.message)||e),
      "RENDER_FAILED",e&&e.stack?String(e.stack).split("\n").slice(0,6).join("\n"):"");
  }
}
safeRender("nav",function(){ renderNav(); renderXP(); });
safeRender("home",renderHome);
safeRender("footer",renderFooter);
safeRender("view",function(){
  if(nmtValidationRequested&&isAdmin) maybeStartNmtValidation();
  else showView("lessons");
});
safeRender("translations",ensureTranslations);
/* Preload the offline translation dictionary (cc-cedict asset) in
   the background once the app is up, while online, so the Tools
   and lyrics annotation truly work offline afterwards — without
   blocking first paint on a 15 MB dictionary. */
if(window.requestIdleCallback)
  window.requestIdleCallback(function(){ ensureOfflineDicts(); },{timeout:8000});
else setTimeout(function(){ ensureOfflineDicts(); },2500);
/* No music preload on first tap/key (Lam, 2027-01-01): opening
   the app or the Music tab must not launch the playlist. */


}
