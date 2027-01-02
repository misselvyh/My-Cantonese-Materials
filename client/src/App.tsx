import { useEffect, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api } from "./api";
import { initApp, type LearnerSnapshot } from "./legacy";
import { LOADING_TEXT, pickUiLang } from "./loading-text";

const DEFAULT_STATE: LearnerSnapshot = {
  lang: "en",
  xp: 0,
  progress: { done: {}, visited: {}, linesHeard: {}, lastLesson: -1 },
  lessonPrefs: { speed: 1, speedV2: true, chars: true, jyut: true, trad: true, gloss: false, trans: false, lyricsChars: true, lyricsJyut: true, lyricsTrans: true, lyricsVocab: true, lyricsNotes: true, theme: "light", avatar: -1, fontScale: 1 },
  gameResults: {},
  srs: {},
  learning: { marked: {}, lists: [] },
};

/* User accounts (restored): a signed-in learner/admin account keeps
   its progress on the server under its profile; a guest keeps the
   automatic learner space (verified Muse viewer identity, or
   progress on this device from the shared link). The session token
   lives on this device (localStorage, sessionStorage fallback when
   localStorage is blocked, e.g. Edge tracking prevention). */
const DEVICE_STATE_KEY = "cantonese-learner-space";
const AUTH_TOKEN_KEY = "cantonese-auth-token";

function readAuthToken(): string {
  try {
    return (
      window.localStorage.getItem(AUTH_TOKEN_KEY) ||
      window.sessionStorage.getItem(AUTH_TOKEN_KEY) ||
      ""
    );
  } catch {
    return "";
  }
}
function writeAuthToken(token: string) {
  // Clear BOTH storages first: a token once kept in the
  // sessionStorage fallback must never resurrect a session after
  // sign-out just because localStorage works again.
  try {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore: the fallback below still runs.
  }
  try {
    window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore: nothing else can be cleared.
  }
  if (!token) return;
  try {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    try {
      window.sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    } catch {
      // Storage unavailable: the session lasts for this page only.
    }
  }
}

function readDeviceState(): LearnerSnapshot | null {
  try {
    const raw = window.localStorage.getItem(DEVICE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LearnerSnapshot;
    return parsed && typeof parsed === "object" && parsed.progress
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function writeDeviceState(snapshot: LearnerSnapshot) {
  try {
    window.localStorage.setItem(DEVICE_STATE_KEY, JSON.stringify(snapshot));
  } catch {
    // Storage unavailable (some webviews): the session still works.
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("request timed out")), ms),
    ),
  ]);
}

/* Long-scroll navigation (Lam, 2027-01-01: "optimiser défilement
   haut bas pour les longs scrolls"): discreet floating top/bottom
   buttons, only on pages taller than ~1.8 screens, each shown only
   when it has somewhere to go. They sit above the lesson footer
   bar and the toast, below modals, with 44px touch targets and
   smooth scrolling (instant under prefers-reduced-motion). */
function ScrollNav() {
  const [state, setState] = useState({ top: false, bottom: false });
  /* The Muse shell scrolls inside the SDK root container, not the
     window (on Cloudflare the window scrolls): follow whichever
     element actually scrolls. */
  const scroller = (): HTMLElement =>
    document.querySelector<HTMLElement>("[data-generated-space-root]") ??
    (document.scrollingElement as HTMLElement) ??
    document.documentElement;
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = scroller();
      const height = Math.max(el.scrollHeight, document.documentElement.scrollHeight);
      const view = el.clientHeight || window.innerHeight;
      const y = Math.max(el.scrollTop, window.scrollY);
      const long = height > view * 1.8;
      setState({
        top: long && y > 400,
        bottom: long && y + view < height - 400,
      });
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    document.addEventListener("scroll", onScroll, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", onScroll);
    const timer = window.setInterval(update, 1500);
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      window.clearInterval(timer);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);
  if (!state.top && !state.bottom) return null;
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)")
    .matches
    ? ("auto" as const)
    : ("smooth" as const);
  const go = (top: number) => {
    scroller().scrollTo({ top, behavior });
    window.scrollTo({ top, behavior });
  };
  return (
    <div className="scroll-nav">
      {state.top ? (
        <button
          type="button"
          className="scroll-nav-btn"
          aria-label="Back to top / Retour en haut / 返回頂部"
          onClick={() => go(0)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      ) : null}
      {state.bottom ? (
        <button
          type="button"
          className="scroll-nav-btn"
          aria-label="Go to bottom / Aller en bas / 去到底部"
          onClick={() => go(scroller().scrollHeight)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      ) : null}
    </div>
  );
}


/* My Cantonese Materials logo: the character 粵 over an open book,
   sparkles, on a rounded seal. Colours come from CSS variables
   (--logo-*) so the soft pastel mark follows the feminine themes
   and the sober steel-blue mark follows the masculine themes,
   with no pink reflection. Standalone files: assets/logo.svg and
   assets/logo-sober.svg. */
function Logo() {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const grad = `logo-grad-${uid}`;
  const clip = `logo-clip-${uid}`;
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--logo-1)" }} />
          <stop offset=".55" style={{ stopColor: "var(--logo-2)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-3)" }} />
        </linearGradient>
        <clipPath id={clip}>
          <rect x="16" y="16" width="480" height="480" rx="112" />
        </clipPath>
      </defs>
      <rect x="16" y="16" width="480" height="480" rx="112" fill={`url(#${grad})`} />
      <g clipPath={`url(#${clip})`}>
        <circle cx="460" cy="20" r="160" fill="#ffffff" opacity=".14" />
        <path d="M408 82l6.5 19.5L434 108l-19.5 6.5L408 134l-6.5-19.5L382 108l19.5-6.5z" fill="#ffffff" opacity=".9" />
        <path d="M96 134l4 12 12 4-12 4-4 12-4-12-12-4 12-4z" fill="#ffffff" opacity=".65" />
      </g>
      <text
        x="256"
        y="238"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="'Noto Serif TC','Noto Serif CJK TC','Noto Sans TC',serif"
        fontSize="244"
        fontWeight="900"
        fill="#ffffff"
      >
        粵
      </text>
      <path d="M256 398C212 372 156 364 104 378v56c52-14 108-6 152 20z" style={{ fill: "var(--logo-page)" }} />
      <path d="M256 398c44-26 100-34 152-20v56c-52-14-108-6-152 20z" style={{ fill: "var(--logo-page)" }} />
      <path
        d="M140 402c38-8 72-6 98 4M140 420c38-8 72-6 98 4M372 402c-38-8-72-6-98 4M372 420c-38-8-72-6-98 4"
        fill="none"
        style={{ stroke: "var(--logo-accent)" }}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path d="M256 398v56" style={{ stroke: "var(--logo-accent)" }} strokeWidth="7" strokeLinecap="round" />
      <circle cx="256" cy="394" r="12" fill="#ffcd6e" />
    </svg>
  );
}

export function App() {
  const stateQuery = useQuery({
    queryKey: ["learner-state"],
    // Never hang on the loading screen: if the saved-state request stalls
    // (flaky connection), time out and open with defaults instead of
    // leaving a blank/black screen. A later save still persists progress.
    queryFn: async () => {
      const [state, catalog] = await Promise.all([
        withTimeout(api.getState({ authToken: readAuthToken() || undefined }), 10_000),
        // The admin catalogue overlay is optional at startup: if it fails,
        // the built-in course still opens exactly as before.
        withTimeout(api.getCatalog({}), 10_000).catch(() => ({
          books: [],
          volumes: [],
          lessons: [],
          vocabOverrides: [],
        })),
      ]);
      return { ...state, catalog };
    },
    staleTime: Infinity,
    retry: 1,
  });
  const [initFailed, setInitFailed] = useState<string | null>(null);
  const started = useRef(false);
  const pending = useRef<LearnerSnapshot | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ready = stateQuery.isSuccess || stateQuery.isError;

  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;

    const flush = () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      const snapshot = pending.current;
      if (!snapshot) return;
      pending.current = null;
      const lang = (["en", "fr", "zh"].includes(snapshot.lang) ? snapshot.lang : "en") as
        | "en"
        | "fr"
        | "zh";
      const authToken = readAuthToken();
      if (!authToken) writeDeviceState({ ...snapshot, lang });
      api
        .saveState({
          state: { ...snapshot, lang },
          authToken: authToken || undefined,
        })
        .catch(() => {
          // Keep the snapshot and retry once shortly; the next progress
          // change also re-saves the full state.
          if (!pending.current) pending.current = snapshot;
          timer.current = setTimeout(flush, 5000);
        });
    };

    const saveSnapshot = (snapshot: LearnerSnapshot) => {
      // Deep-copy: the app keeps mutating its live state objects.
      pending.current = JSON.parse(JSON.stringify(snapshot)) as LearnerSnapshot;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 700);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);

    const tok = () => readAuthToken() || undefined;
    const services = {
      getAuthChallenge: () => api.getAuthChallenge({}),
      registerProfile: (args: {
        username: string; password: string; gender: string;
        birthDate: string; nationality: string; email: string;
        avatar: number; challengeId: string; challengeAnswer: string;
        importState?: LearnerSnapshot;
      }) =>
        api.registerProfile({
          ...args,
          importState: args.importState
            ? {
                ...args.importState,
                lang: (["en", "fr", "zh"].includes(args.importState.lang)
                  ? args.importState.lang
                  : "en") as "en" | "fr" | "zh",
              }
            : undefined,
        }),
      // No anti-bot check at sign-in (Lam, 2027-01-01): it stays on
      // registration only.
      signIn: (args: {
        username: string; password: string; setupCode: string;
      }) => api.signIn(args),
      signOut: () => api.signOut({ authToken: tok() }),
      setAuthToken: (token: string) => writeAuthToken(token),
      updateProfileInfo: (args: {
        gender: string; birthDate: string; nationality: string;
        email: string; avatar: number;
      }) => api.updateProfileInfo({ ...args, authToken: tok() }),
      changePassword: (currentPassword: string, newPassword: string) =>
        api.changePassword({
          authToken: tok(),
          currentPassword,
          newPassword,
        }),
      adminChangePassword: (currentPassword: string, newPassword: string) =>
        api.adminChangePassword({
          authToken: tok(),
          currentPassword,
          newPassword,
        }),
      requestPasswordReset: (args: { username: string }) =>
        api.requestPasswordReset(args),
      resetPasswordWithCode: (args: {
        username: string; code: string; newPassword: string;
      }) => api.resetPasswordWithCode(args),
      resetAdminPasswordByOwner: (newPassword: string) =>
        api.resetAdminPasswordByOwner({ newPassword }),
      generateAdminRecoveryCode: () => api.generateAdminRecoveryCode({}),
      adminListProfiles: () => api.adminListProfiles({ authToken: tok() }),
      adminDeleteProfile: (profileId: string) =>
        api.adminDeleteProfile({ authToken: tok(), profileId }),
      adminSetProfileAdmin: (profileId: string, isAdmin: boolean) =>
        api.adminSetProfileAdmin({ authToken: tok(), profileId, isAdmin }),
      adminSetProfileRole: (
        profileId: string,
        role: "learner" | "admin" | "superadmin",
      ) => api.adminSetProfileRole({ authToken: tok(), profileId, role }),
      adminIssueResetCode: (profileId: string) =>
        api.adminIssueResetCode({ authToken: tok(), profileId }),
      adminSaveEmail: (email: string) =>
        api.adminSaveEmail({ authToken: tok(), email }),
      adminSaveEmailConfig: (config: {
        provider: "none" | "brevo" | "resend";
        fromEmail: string;
        fromName: string;
        apiKey: string;
        clearApiKey: boolean;
      }) =>
        api.adminSaveEmailConfig({ authToken: tok(), ...config }),
      adminTestEmail: (to: string) =>
        api.adminTestEmail({ authToken: tok(), to }),
      adminDismissResetRequest: (requestId: string) =>
        api.adminDismissResetRequest({ authToken: tok(), requestId }),
      sendContactMessage: (args: {
        subject: string; message: string;
        challengeId: string; challengeAnswer: string;
      }) =>
        api.sendContactMessage({ authToken: tok(), ...args }),
      adminListContactMessages: () =>
        api.adminListContactMessages({ authToken: tok() }),
      adminUpdateContactMessage: (
        messageId: string,
        action: "read" | "unread" | "delete",
      ) =>
        api.adminUpdateContactMessage({
          authToken: tok(),
          messageId,
          action,
        }),
      listDuels: () => api.listDuels({ authToken: tok() }),
      randomDuelOpponent: (excludeId: string) =>
        api.randomDuelOpponent({ authToken: tok(), excludeId }),
      sendFriendRequest: (identifier: string) =>
        api.sendFriendRequest({ authToken: tok(), identifier }),
      respondFriendRequest: (friendshipId: string, accept: boolean) =>
        api.respondFriendRequest({ authToken: tok(), friendshipId, accept }),
      removeFriend: (friendshipId: string) =>
        api.removeFriend({ authToken: tok(), friendshipId }),
      createDuel: (opponentId: string) =>
        api.createDuel({ authToken: tok(), opponentId }),
      submitDuelScore: (duelId: string, score: number, timeMs: number) =>
        api.submitDuelScore({ authToken: tok(), duelId, score, timeMs }),
      cancelDuel: (duelId: string) =>
        api.cancelDuel({ authToken: tok(), duelId }),
      translateTexts: async (lang: "fr" | "zh", texts: string[]) =>
        (await api.translateTexts({ lang, texts })).translations,
      translateSentences: (
        lang: "en" | "fr" | "zh",
        lessonTitle: string,
        lines: { id: string; speaker: string; chars: string; jyut: string; section: string }[],
      ) =>
        api.translateSentences({
          authToken: tok(),
          lang,
          lessonTitle,
          lines,
        }),
      getPlaylistTracks: (force?: boolean) => api.getPlaylistTracks({ force }),
      getLyricsVideoIds: () => api.getLyricsVideoIds({}),
      getSongLyrics: (videoId: string, lang: "en" | "fr" | "zh") =>
        api.getSongLyrics({ videoId, lang }),
      adminListSongLyrics: () =>
        api.adminListSongLyrics({
          authToken: tok(),
        }),
      adminSaveSongLyrics: (song: {
        videoId: string;
        title: string;
        artist: string;
        text: string;
        lang: "en" | "fr" | "zh";
        // Annotation computed in the app by the offline jyutping /
        // translation modules at save time (EN / FR / 中文), stored
        // with the lyrics — no AI generation for lyrics.
        annotations?: {
          en?: { lines: { chars: string; jyut: string; translation: string; note: string; path?: "TRANSLATION_MEMORY" | "PHRASE_TABLE" | "IMPROVED_RULES" | "FALLBACK_DICT" | "LOW_CONFIDENCE" | "NMT" | "MANUAL" }[]; vocab: { chars: string; jyut: string; meaning: string }[] };
          fr?: { lines: { chars: string; jyut: string; translation: string; note: string; path?: "TRANSLATION_MEMORY" | "PHRASE_TABLE" | "IMPROVED_RULES" | "FALLBACK_DICT" | "LOW_CONFIDENCE" | "NMT" | "MANUAL" }[]; vocab: { chars: string; jyut: string; meaning: string }[] };
          zh?: { lines: { chars: string; jyut: string; translation: string; note: string; path?: "TRANSLATION_MEMORY" | "PHRASE_TABLE" | "IMPROVED_RULES" | "FALLBACK_DICT" | "LOW_CONFIDENCE" | "NMT" | "MANUAL" }[]; vocab: { chars: string; jyut: string; meaning: string }[] };
        };
      }) =>
        api.adminSaveSongLyrics({
          authToken: tok(),
          ...song,
        }),
      adminDeleteSongLyrics: (videoId: string) =>
        api.adminDeleteSongLyrics({
          authToken: tok(),
          videoId,
        }),
      adminGetSongLyrics: (videoId: string) =>
        api.adminGetSongLyrics({
          authToken: tok(),
          videoId,
        }),
      getModuleSettings: () => api.getModuleSettings({}),
      adminSaveModuleSettings: (settings: any) =>
        api.adminSaveModuleSettings({
          authToken: tok(),
          settings,
        }),
      adminResetModuleSettings: () =>
        api.adminResetModuleSettings({
          authToken: tok(),
        }),
      adminSaveCulturalNote: (note: {
        id?: string;
        region: "canton" | "hk" | "both";
        lesson: number;
        lang: "en" | "fr" | "zh";
        title: string;
        text: string;
      }) =>
        api.adminSaveCulturalNote({
          authToken: tok(),
          ...note,
        }),
      adminDeleteCulturalNote: (id: string) =>
        api.adminDeleteCulturalNote({
          authToken: tok(),
          id,
        }),
      cantoneseTool: (mode: "jyutping" | "translate", lang: "en" | "fr" | "zh", text: string) =>
        api.cantoneseTool({
          authToken: tok(),
          mode,
          lang,
          text,
        }),

      synthesizeSpeech: (text: string, gender: "f" | "m" | "", variant: number, jyutping?: string, ipa?: string) =>
      api.synthesizeSpeech({
          authToken: tok(),
        text,
        gender,
        variant,
        jyutping: jyutping ?? "",
        ipa: ipa ?? "",
      }),
      synthesizeSpeechBatch: (items: { text: string; gender: "f" | "m" | ""; variant: number; jyutping?: string; ipa?: string }[]) =>
      api.synthesizeSpeechBatch({
          authToken: tok(),
        items,
      }),
      adminAudioCacheStatus: () =>
      api.adminAudioCacheStatus({
          authToken: tok(),
      }),
      reportClientError: (args: {
        source: "client" | "playlist" | "nmt" | "lyrics";
        level: "info" | "warn" | "error";
        message: string;
        code: string;
        page: string;
        detail: string;
      }) => api.reportClientError(args),
      adminListErrorLogs: (args: {
        source: string; level: string; query: string;
        period: string; offset: number; limit: number;
      }) =>
        api.adminListErrorLogs({
          authToken: tok(),
          source: args.source as "all" | "server" | "client" | "auth" | "email" | "nmt" | "playlist" | "lyrics",
          level: args.level as "all" | "info" | "warn" | "error",
          query: args.query,
          period: args.period as "all" | "24h" | "7d" | "30d",
          offset: args.offset,
          limit: args.limit,
        }),
      adminClearErrorLogs: () =>
        api.adminClearErrorLogs({ authToken: tok() }),
      adminExportBackup: (sections: Record<string, boolean>) =>
      api.adminExportBackup({
          authToken: tok(),
          sections: {
            lessons: !!sections.lessons,
            vocabulary: !!sections.vocabulary,
            playlist: !!sections.playlist,
            lyrics: !!sections.lyrics,
            extra: !!sections.extra,
            users: !!sections.users,
          },
      }),
      adminImportBackup: (mode: "merge" | "replace", sections: Record<string, boolean>, backup: Record<string, unknown>) =>
      api.adminImportBackup({
          authToken: tok(),
        mode,
        sections: {
          lessons: !!sections.lessons,
          vocabulary: !!sections.vocabulary,
          playlist: !!sections.playlist,
          lyrics: !!sections.lyrics,
          extra: !!sections.extra,
          users: !!sections.users,
        },
        backup,
      }),
      getVoiceStatus: () => api.getVoiceStatus({}),
      refreshCatalog: () => api.getCatalog({}),
      getCatalogVersion: () => api.getCatalogVersion({}),
      adminSaveBook: (slot: number | null, title: string, meta: string) =>
        api.adminSaveBook({
          authToken: tok(),
          slot,
          title,
          meta,
        }),
      adminDeleteBook: (slot: number, deleted: boolean) =>
        api.adminDeleteBook({
          authToken: tok(),
          slot,
          deleted,
        }),
      adminSaveVolume: (bookSlot: number, vol: number, label: string) =>
        api.adminSaveVolume({
          authToken: tok(),
          bookSlot,
          vol,
          label,
        }),
      adminDeleteVolume: (bookSlot: number, vol: number) =>
        api.adminDeleteVolume({
          authToken: tok(),
          bookSlot,
          vol,
        }),
      adminSaveLesson: (lesson: {
        slot: number | null;
        bookSlot: number;
        vol: number;
        n: number;
        titleZh: string;
        titleEn: string;
        body: unknown[][];
      }) =>
        api.adminSaveLesson({
          authToken: tok(),
          ...lesson,
        }),
      adminDeleteLesson: (
        slot: number,
        deleted: boolean,
        snapshot?: {
          bookSlot: number;
          vol: number;
          n: number;
          titleZh: string;
          titleEn: string;
          body: unknown[][];
        },
      ) =>
        api.adminDeleteLesson({
          authToken: tok(),
          slot,
          deleted,
          snapshot,
        }),
      adminResetLesson: (slot: number) =>
        api.adminResetLesson({
          authToken: tok(), slot }),
      adminSaveVocabOverride: (word: {
        origChars: string; origJyut: string; chars: string; jyut: string;
        meaning: string; cat: string;
        cefr: "" | "A1" | "A2" | "B1" | "B2" | "C1" | "C2"; deleted: boolean;
      }) =>
        api.adminSaveVocabOverride({
          authToken: tok(),
          ...word,
        }),
      adminResetVocabOverride: (origChars: string, origJyut: string) =>
        api.adminResetVocabOverride({
          authToken: tok(),
          origChars,
          origJyut,
        }),
      adminParseLessonPaste: (kind: "dialogue" | "vocab", text: string, lang: "en" | "fr" | "zh") =>
        api.adminParseLessonPaste({
          authToken: tok(),
          kind,
          text,
          lang,
        }),
    };

    const data = stateQuery.data;
    // A token the server no longer recognises (expired, signed out
    // elsewhere, account deleted) is dropped so the guest space
    // takes over cleanly.
    if (data && readAuthToken() && !data.user) writeAuthToken("");
    // Signed-in account / verified viewer state wins when it exists;
    // otherwise the progress kept on this device (shared link guest).
    const initialState =
      data?.saved ? data.state : (readDeviceState() ?? data?.state ?? DEFAULT_STATE);
    try {
      initApp(initialState, saveSnapshot, services, {
        isAdmin: data?.isAdmin ?? false,
        voice: data?.voice ?? {
          configured: false,
          provider: "none" as const,
          femaleVoice: "",
          maleVoice: "",
        },
        catalog: data?.catalog ?? { books: [], volumes: [], lessons: [], vocabOverrides: [] },
        moduleSettings: (data as any)?.moduleSettings,
        culturalNotes: (data as any)?.culturalNotes ?? [],
        user: data?.user ?? null,
        adminSetupRequired: data?.adminSetupRequired ?? false,
      });
    } catch (firstError) {
      // A device/browser quirk or an unexpected saved state must not leave
      // a dead screen: retry once with fresh defaults and no catalogue
      // overlay. Saves are suppressed in this fallback so the learner's
      // stored progress is never overwritten by the empty state.
      try {
        initApp(DEFAULT_STATE, () => {}, services, {
          isAdmin: false,
          voice: {
            configured: false,
            provider: "none" as const,
            femaleVoice: "",
            maleVoice: "",
          },
          catalog: { books: [], volumes: [], lessons: [], vocabOverrides: [] },
          user: null,
          adminSetupRequired: false,
        });
      } catch {
        // Never leave a dead shell: offer a reload instead of a black
        // screen, with the error detail visible for diagnosis.
        setInitFailed(
          firstError instanceof Error ? firstError.message : String(firstError),
        );
      }
    }
    // Listeners intentionally live for the whole session (single-page app).
  }, [ready, stateQuery.data]);

  // Loading / start-error screens speak only the selected language
  // (remembered on this device), never a mix.
  const bootLang = (() => {
    try {
      return pickUiLang(
        window.localStorage.getItem("cantonese-lang") ??
          readDeviceState()?.lang,
      );
    } catch {
      return pickUiLang(readDeviceState()?.lang);
    }
  })();
  const bootText = LOADING_TEXT[bootLang];

  if (!ready) {
    return (
      <div className="min-h-screen">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <div className="loadingwrap" role="status" aria-label={bootText.loading}>
          <span className="seal logo-seal" aria-hidden="true">
            <Logo />
          </span>
          <p>{bootText.loading}</p>
        </div>
      </div>
    );
  }

  if (initFailed) {
    return (
      <div className="min-h-screen">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <div className="loadingwrap" role="alert">
          <span className="seal logo-seal" aria-hidden="true">
            <Logo />
          </span>
          <p>{bootText.startFailed}</p>
          {initFailed ? (
            <p style={{ fontSize: 13, opacity: 0.75, wordBreak: "break-word" }}>
              {initFailed}
            </p>
          ) : null}
          <button
            type="button"
            className="btn primary"
            onClick={() => window.location.reload()}
          >
            {bootText.reload}
          </button>
        </div>
      </div>
    );
  }

  // Shell markup identical to the existing app; legacy.ts renders into it.
  return (
    <>
      <header className="topbar">
        <div className="wrap topbar-in">
          <button
            type="button"
            className="brand"
            aria-label="Cantonese — Lessons / Leçons"
            onClick={() => {
              document
                .querySelector<HTMLButtonElement>('#mainnav button[data-view="lessons"]')
                ?.click();
            }}
          >
            <span className="seal logo-seal" aria-hidden="true">
              <Logo />
            </span>
            <span className="txt">Cantonese</span>
          </button>
          <nav className="mainnav" id="mainnav" aria-label="Main"></nav>
          <div className="xp" id="xpbox" title="XP"></div>
          {/* Sign out, always reachable from the top bar when an
              account is signed in (filled in by legacy.ts). */}
          <button type="button" className="sign-out-top" id="sign-out-top" hidden></button>
          {/* Font size A− / A+ beside the theme icon (bounded steps,
              --font-scale variable; labels/disabled set by legacy.ts). */}
          <div className="fontsel" role="group" aria-label="Text size / Taille du texte / 字体大小">
            <button type="button" id="font-down" aria-label="Smaller text">A−</button>
            <button type="button" id="font-up" aria-label="Larger text">A+</button>
          </div>
          <button type="button" className="theme-toggle" id="theme-toggle" aria-label="Theme"></button>
          <div className="langsel" id="langsel" role="group" aria-label="Interface language">
            <button type="button" data-lang="en" aria-pressed="true">
              EN
            </button>
            <button type="button" data-lang="fr" aria-pressed="false">
              FR
            </button>
            <button type="button" data-lang="zh" aria-pressed="false">
              中文
            </button>
          </div>
        </div>
      </header>

      <main>
        <div id="view-lessons"></div>
        <div id="view-lesson" hidden></div>
        <div id="view-vocab" hidden></div>
        <div id="view-grammar" hidden></div>
        <div id="view-culture" hidden></div>
        <div id="view-games" hidden></div>
        <div id="view-music" hidden></div>
        <div id="view-tools" hidden></div>
        <div id="view-myspace" hidden></div>
        <div id="view-admin" hidden></div>
              </main>

      <footer>
        <div className="wrap" id="footer"></div>
      </footer>
      <div className="toast" id="toast" role="status"></div>
      <ScrollNav />
    </>
  );
}
