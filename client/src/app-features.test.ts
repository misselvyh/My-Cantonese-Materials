/* Unit tests for the 2027-01-01 lot (Lam): HK traditional display
 * conversion, Google Drive audio links, lesson-note deduplication,
 * Teacher's-additions vocabulary merge, Grammar/Culture filtering,
 * account roles and the music no-auto-start / background-resume
 * guards — plus structural guards on the wiring in legacy.ts,
 * App.tsx and the server actions.
 * Run: bun test client/src/app-features.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  audioUrlLabel,
  canDeleteAccount,
  canManageRoles,
  canSetRole,
  filterStudyNotes,
  firstNoteOccurrences,
  googleDriveFileId,
  isGoogleDriveUrl,
  manualResetCodeAvailable,
  normalizeNoteContent,
  planVocabMerge,
  playableAudioUrl,
  regionThemeCats,
  roleOf,
  shouldPauseSpontaneousPlay,
  shouldResumeInBackground,
  shouldRetryYouTubeLoad,
  youtubeLoadRetryDelayMs,
  YOUTUBE_API_MAX_ATTEMPTS,
  YOUTUBE_PLAYER_MAX_ATTEMPTS,
  studyNoteMatches,
  clampFontScale,
  stepFontScale,
  navLabelFlex,
  studyCardHeading,
  FONT_SCALE_STEPS,
  toHongKongTraditional,
  vocabIdentity,
  TYPICAL_GUANGDONG_CAT,
  TYPICAL_HK_CAT,
  type StudyNoteItem,
} from "./app-features";
import { PLAYLIST_TRACKS } from "./playlist-data";

const root = join(import.meta.dir, "..", "..");
const legacy = readFileSync(join(root, "client/src/legacy.ts"), "utf8");
const appTsx = readFileSync(join(root, "client/src/App.tsx"), "utf8");
const actions = readFileSync(join(root, "server/src/actions.ts"), "utf8");
const schema = readFileSync(join(root, "server/src/schema.ts"), "utf8");
const theme = readFileSync(join(root, "client/src/theme.css"), "utf8");

describe("simplified -> Hong Kong traditional (Music titles/artists)", () => {
  test("converts simplified titles and artists", () => {
    expect(toHongKongTraditional("邓岳章")).toBe("鄧岳章");
    expect(toHongKongTraditional("爱是有限期")).toBe("愛是有限期");
    expect(toHongKongTraditional("你当我算是什么")).toBe("你當我算是什麼");
    expect(toHongKongTraditional("候鸟说")).toBe("候鳥說");
    expect(toHongKongTraditional("粤语版")).toBe("粵語版");
    expect(toHongKongTraditional("广东爱情故事")).toBe("廣東愛情故事");
    expect(toHongKongTraditional("胡彦斌")).toBe("胡彥斌");
  });
  test("leaves traditional and ambiguous proper names unchanged", () => {
    expect(toHongKongTraditional("周柏豪")).toBe("周柏豪");
    expect(toHongKongTraditional("楊千嬅")).toBe("楊千嬅");
    expect(toHongKongTraditional("余文樂")).toBe("余文樂");
    expect(toHongKongTraditional("睡皇后")).toBe("睡皇后");
    expect(toHongKongTraditional("下一站天后")).toBe("下一站天后");
    expect(toHongKongTraditional("范卓賢")).toBe("范卓賢");
    expect(toHongKongTraditional("于梓贝")).toBe("于梓貝");
  });
  test("phrase overrides win over single characters", () => {
    expect(toHongKongTraditional("后宫")).toBe("後宮");
    expect(toHongKongTraditional("头发")).toBe("頭髮");
    expect(toHongKongTraditional("关系")).toBe("關係");
  });
  test("exactly the simplified playlist tracks change, ids untouched", () => {
    let changed = 0;
    for (const tr of PLAYLIST_TRACKS as any[]) {
      const title = Array.isArray(tr) ? tr[1] : tr.title;
      const artist = Array.isArray(tr) ? tr[2] : tr.artist;
      if (
        toHongKongTraditional(title) !== title ||
        toHongKongTraditional(artist) !== artist
      )
        changed++;
    }
    expect(changed).toBe(100);
    expect((PLAYLIST_TRACKS as any[]).length).toBe(2174);
  });
  test("wiring: conversion at playlist/current/Media Session boundaries", () => {
    expect(legacy).toContain("tr.title=toHongKongTraditional(tr.titleOrig)");
    expect(legacy).toContain("tr.artist=toHongKongTraditional(tr.artistOrig)");
    expect(legacy).toContain("toHongKongTraditional(data.title)");
    expect(legacy).toContain("titleOrig");
  });
});

describe("Google Drive lesson audio links", () => {
  const id = "1WJeaSAQoe0vLpSi-IiGwLFUOTpbZTigZ";
  test("accepts the shared-link form Lam pastes", () => {
    const url = `https://drive.google.com/file/d/${id}/view?usp=drivesdk`;
    expect(googleDriveFileId(url)).toBe(id);
    expect(isGoogleDriveUrl(url)).toBe(true);
    expect(playableAudioUrl(url)).toBe(
      `https://drive.google.com/uc?export=download&id=${id}`,
    );
    expect(audioUrlLabel(url)).toContain("Google Drive");
  });
  test("accepts open?id= and uc?id= variants", () => {
    expect(googleDriveFileId(`https://drive.google.com/open?id=${id}`)).toBe(id);
    expect(
      googleDriveFileId(
        `https://drive.google.com/uc?id=${id}&export=download`,
      ),
    ).toBe(id);
    expect(playableAudioUrl(`https://drive.google.com/open?id=${id}`)).toBe(
      `https://drive.google.com/uc?export=download&id=${id}`,
    );
  });
  test("direct mp3 and other URLs pass through unchanged", () => {
    expect(playableAudioUrl("https://example.com/lesson.mp3")).toBe(
      "https://example.com/lesson.mp3",
    );
    expect(audioUrlLabel("https://example.com/a/lesson.mp3?x=1")).toBe(
      "lesson.mp3",
    );
    expect(googleDriveFileId("https://example.com/file/d/abcdefghij/view")).toBe("");
    expect(googleDriveFileId("not a url")).toBe("");
    expect(googleDriveFileId("https://drive.google.com/file/d/short/view")).toBe("");
  });
  test("wiring: editor placeholder, save normalization, playback, fallback", () => {
    expect(legacy).toContain("https://drive.google.com/file/d/…/view");
    expect(legacy).toContain("item.audio=playableAudioUrl(url)");
    expect(legacy).toContain("src=\"'+esc(playableAudioUrl(b[2]))");
    expect(legacy).toContain("data-audio-error");
    expect(legacy).toContain('t("audioDriveFailed")');
  });
});

describe("lesson note deduplication within a book", () => {
  test("first occurrence per book wins, other book keeps it", () => {
    const note = { title: "Tea", text: "Yum cha in the morning." };
    const plans = firstNoteOccurrences([
      { book: 0, notes: [note, { title: "A", text: "one" }] },
      { book: 0, notes: [note] },
      { book: 1, notes: [note] },
      { book: 0, notes: [{ title: "Tea", text: "yum cha in the morning" }] },
    ]);
    expect(plans).toEqual([[0, 1], [], [0], []]);
  });
  test("normalization ignores case, accents and punctuation", () => {
    expect(normalizeNoteContent("Café — Déjà vu!")).toBe("cafe deja vu");
  });
  test("wiring: original, teacher, region and admin notes filtered", () => {
    expect(legacy).toContain("function lessonNoteKeepSet");
    expect(legacy).toContain("firstNoteOccurrences(lessons)");
    expect(legacy).toContain('noteKeep["teacher-grammar"]');
    expect(legacy).toContain('noteKeep["region-culture:"+c.title]');
    expect(legacy).toContain('noteKeep["admin-note:"+(n.id||ni)]');
    expect(legacy).toContain("regionTeacherHTML(i,noteKeep)");
  });
});

describe("Teacher's additions -> Vocabulary merge", () => {
  test("region themes: Hong Kong / Guangdong / both", () => {
    expect(regionThemeCats("hk")).toEqual([TYPICAL_HK_CAT]);
    expect(regionThemeCats("canton")).toEqual([TYPICAL_GUANGDONG_CAT]);
    expect(regionThemeCats("both")).toEqual([
      TYPICAL_HK_CAT,
      TYPICAL_GUANGDONG_CAT,
    ]);
    expect(regionThemeCats("")).toEqual([]);
  });
  test("missing words added once, existing enriched, no duplicates", () => {
    const plan = planVocabMerge([vocabIdentity("茶餐廳")], [
      { chars: "茶餐廳", jyut: "caa4 caan1 teng1", meaning: "cha chaan teng",
        cats: [TYPICAL_HK_CAT], lessons: [3] },
      { chars: "早茶", jyut: "zou2 caa4", meaning: "morning tea",
        cats: [TYPICAL_GUANGDONG_CAT], lessons: [4] },
      { chars: "早茶", jyut: "zou2 caa4", meaning: "morning tea",
        cats: [], lessons: [5] },
      { chars: "幸會", jyut: "hang6 wui6", meaning: "pleased to meet you",
        cats: [], lessons: [0] },
    ]);
    expect(plan.added.map((a) => a.chars)).toEqual(["早茶", "幸會"]);
    expect(plan.added[0]?.cats).toEqual([TYPICAL_GUANGDONG_CAT]);
    expect(plan.added[0]?.jyut).toBe("zou2 caa4");
    const enrich = Object.fromEntries(
      plan.enrich.map((e) => [e.identity, e]),
    );
    expect(enrich[vocabIdentity("茶餐廳")]?.cats).toEqual([TYPICAL_HK_CAT]);
    expect(enrich[vocabIdentity("茶餐廳")]?.lessons).toEqual([3]);
    expect(enrich[vocabIdentity("早茶")]?.lessons).toEqual([5]);
  });
  test("identity is the HK traditional form, spacing removed", () => {
    expect(vocabIdentity("爱 是")).toBe(vocabIdentity("愛是"));
    expect(vocabIdentity("茶餐廳")).toBe("茶餐廳");
  });
  test("wiring: merge in buildEntries with theme labels", () => {
    expect(legacy).toContain("planVocabMerge(Object.keys(byIdentity),candidates)");
    expect(legacy).toContain("REGION_VOCAB.forEach");
    expect(legacy).toContain("TEACHER_NOTES[li].vocab");
    expect(legacy).toContain('TYPICAL_HK: { en: "Typical of Hong Kong"');
    expect(legacy).toContain('TYPICAL_GUANGDONG: { en: "Typical of Guangdong"');
    expect(legacy).toContain('fr: "Typique du Guangdong"');
    expect(legacy).toContain('zh: "廣東常用"');
  });
  test("no 'Typical of Canton' anywhere in delivered source", () => {
    const forbidden = "Typical of " + "Canton";
    for (const src of [legacy, appTsx, actions, schema, theme])
      expect(src).not.toContain(forbidden);
    const changelog = readFileSync(
      join(root, "client/src/changelog.ts"), "utf8");
    expect(changelog).not.toContain(forbidden);
    expect(changelog).toContain("Typical of Guangdong");
  });
});

const study = (over: Partial<StudyNoteItem>): StudyNoteItem => ({
  id: "x", title: "", text: "", searchText: "", lesson: 0, book: 0,
  cefr: "", theme: "", subTheme: "", order: 0, ...over,
});

describe("Grammar / Culture filtering, search and sort", () => {
  const items = [
    study({ id: "g1", title: "係 hai6", text: "copula", cefr: "A1", order: 2 }),
    study({ id: "g2", title: "愛 ngoi3", text: "love verb", cefr: "B1", order: 1 }),
    study({ id: "c1", title: "Yum cha", text: "tea 飲茶", theme: "canton",
      subTheme: "food", order: 3 }),
    study({ id: "c2", title: "Tram", text: "ding ding 電車", theme: "hk",
      subTheme: "transport", order: 0 }),
  ];
  test("CEFR filter and sorts", () => {
    expect(filterStudyNotes(items, { cefr: "A1" }).map((i) => i.id))
      .toEqual(["g1"]);
    expect(
      filterStudyNotes(items.slice(0, 2), { sort: "cefr-asc" })
        .map((i) => i.id),
    ).toEqual(["g1", "g2"]);
    expect(
      filterStudyNotes(items.slice(0, 2), { sort: "cefr-desc" })
        .map((i) => i.id),
    ).toEqual(["g2", "g1"]);
    expect(filterStudyNotes(items, { sort: "lesson" }).map((i) => i.id))
      .toEqual(["c2", "g2", "g1", "c1"]);
  });
  test("theme / sub-theme filters", () => {
    expect(filterStudyNotes(items, { theme: "hk" }).map((i) => i.id))
      .toEqual(["c2"]);
    expect(filterStudyNotes(items, { subTheme: "food" }).map((i) => i.id))
      .toEqual(["c1"]);
    expect(filterStudyNotes(items, { sort: "theme" }).map((i) => i.id))
      .toContain("c1");
  });
  test("full-text search: words, jyutping tones, simplified query", () => {
    expect(studyNoteMatches(items[1]!, "ngoi3")).toBe(true);
    expect(studyNoteMatches(items[1]!, "爱")).toBe(true);
    expect(studyNoteMatches(items[2]!, "飲茶")).toBe(true);
    expect(studyNoteMatches(items[2]!, "yum cha")).toBe(true);
    expect(studyNoteMatches(items[2]!, "yum tram")).toBe(false);
  });
  test("wiring: nav, views, renderers, open-lesson", () => {
    expect(appTsx).toContain('id="view-grammar"');
    expect(appTsx).toContain('id="view-culture"');
    expect(legacy).toContain(
      'var views=["lessons","vocab","grammar","culture","games","music","tools","myspace"];');
    expect(legacy).toContain("function renderGrammarShell()");
    expect(legacy).toContain("function renderCultureShell()");
    expect(legacy).toContain("filterStudyNotes(grammarItems()");
    expect(legacy).toContain("filterStudyNotes(cultureItems()");
    expect(legacy).toContain("data-open-lesson");
    expect(legacy).toContain("REGION_CULTURE.forEach");
    expect(theme).toContain(".study-grid");
  });
});

describe("account roles", () => {
  const learner = { id: "u1", isAdmin: false, isSuperAdmin: false };
  const admin = { id: "u2", isAdmin: true, isSuperAdmin: false };
  const promoted = { id: "u3", isAdmin: true, isSuperAdmin: true };
  const rootAdmin = { id: "admin", isAdmin: true, isSuperAdmin: true };
  test("roleOf", () => {
    expect(roleOf(learner)).toBe("learner");
    expect(roleOf(admin)).toBe("admin");
    expect(roleOf(promoted)).toBe("superadmin");
    expect(roleOf(rootAdmin)).toBe("superadmin");
  });
  test("only super-admin manages roles and deletes", () => {
    expect(canManageRoles("superadmin")).toBe(true);
    expect(canManageRoles("admin")).toBe(false);
    expect(canManageRoles("learner")).toBe(false);
    expect(canDeleteAccount("superadmin", learner, "admin")).toBe(true);
    expect(canDeleteAccount("admin", learner, "u2")).toBe(false);
    expect(canDeleteAccount("superadmin", rootAdmin, "u3")).toBe(false);
    expect(canDeleteAccount("superadmin", promoted, "u3")).toBe(false);
  });
  test("super-admin designates admin/super-admin; plain admin cannot", () => {
    expect(canSetRole("superadmin", "admin", learner, "admin")).toBe(true);
    expect(canSetRole("superadmin", "admin", learner, "superadmin")).toBe(true);
    expect(canSetRole("admin", "u2", learner, "admin")).toBe(false);
    expect(canSetRole("superadmin", "u3", rootAdmin, "learner")).toBe(false);
    expect(canSetRole("superadmin", "u3", promoted, "learner")).toBe(false);
    expect(canSetRole("superadmin", "u3", promoted, "superadmin")).toBe(true);
  });
  test("server enforcement and schema", () => {
    expect(schema).toContain('isSuperAdmin: integer("is_super_admin")');
    expect(actions).toContain("adminSetProfileRole");
    expect(actions).toContain("requireSuperAdmin");
    expect(legacy).toContain("data-role-user");
    expect(legacy).toContain("services.adminSetProfileRole");
    expect(appTsx).toContain("adminSetProfileRole");
  });
});

describe("one-time code automation wiring", () => {
  test("emailed status, trace fields, code hidden when sent", () => {
    expect(schema).toContain('emailStatus: text("email_status")');
    expect(actions).toContain('"emailed"');
    expect(actions).toContain("traceResetEmail");
    expect(legacy).toContain("resetRequestEmailed");
    expect(legacy).toContain("codeEmailedNoDisplay");
    expect(legacy).toContain("if(issued.emailSent||!issued.code)");
  });

  /* Lam, 2027-01-01: "peut être actionné manuellement en cas
     d'échec d'envoi automatisé" — explicit admin action, only on
     a failed automatic send. */
  test("automatic success: no manual action, no code shown", () => {
    expect(manualResetCodeAvailable(
      { status: "emailed", emailStatus: "sent" })).toBe(false);
    expect(manualResetCodeAvailable(
      { status: "issued", emailStatus: "sent" })).toBe(false);
    expect(manualResetCodeAvailable(
      { status: "emailed", emailStatus: "" })).toBe(false);
    /* Throttled = a code was already emailed: no manual bypass. */
    expect(manualResetCodeAvailable(
      { status: "pending", emailStatus: "throttled" })).toBe(false);
  });

  test("automatic failure / no provider: manual action available", () => {
    for (const emailStatus of ["failed", "not_configured", "no_email"]) {
      expect(manualResetCodeAvailable(
        { status: "pending", emailStatus })).toBe(true);
      expect(manualResetCodeAvailable(
        { status: "issued", emailStatus })).toBe(true);
    }
    /* Legacy request with no automatic attempt on record. */
    expect(manualResetCodeAvailable(
      { status: "pending", emailStatus: "" })).toBe(true);
    /* Resolved states never reopen the manual path. */
    for (const status of ["used", "dismissed", "cancelled", "burned"]) {
      expect(manualResetCodeAvailable(
        { status, emailStatus: "failed" })).toBe(false);
    }
  });

  test("wiring: manual button only on the failed request row", () => {
    expect(legacy).toContain("manualResetCodeAvailable(r)");
    /* Exactly one manual-issuance button is rendered (on the
       reset-request row); user rows no longer carry one. */
    expect(legacy.split('data-issue-code="').length - 1).toBe(1);
    expect(legacy).toContain('t("issueResetCode")');
    expect(legacy).toContain("Issue code manually");
    expect(legacy).toContain("Émettre le code manuellement");
    /* The ready-to-copy email panel stays the manual outcome. */
    expect(legacy).toContain('id="issued-email-text"');
    expect(legacy).toContain('id="issued-copy"');
  });
});

describe("music: no auto-start, background resume guards", () => {
  test("spontaneous play is paused, explicit play is not", () => {
    expect(shouldPauseSpontaneousPlay({
      explicitStart: false, wantPlaying: false, pendingPlay: false,
    })).toBe(true);
    expect(shouldPauseSpontaneousPlay({
      explicitStart: true, wantPlaying: false, pendingPlay: false,
    })).toBe(false);
    expect(shouldPauseSpontaneousPlay({
      explicitStart: false, wantPlaying: true, pendingPlay: false,
    })).toBe(false);
  });
  test("resume only after explicit start + wanted + system pause", () => {
    expect(shouldResumeInBackground({
      explicitStart: true, wantPlaying: true, playerState: 2,
    })).toBe(true);
    expect(shouldResumeInBackground({
      explicitStart: true, wantPlaying: false, playerState: 2,
    })).toBe(false);
    expect(shouldResumeInBackground({
      explicitStart: false, wantPlaying: true, playerState: 2,
    })).toBe(false);
    expect(shouldResumeInBackground({
      explicitStart: true, wantPlaying: true, playerState: 1,
    })).toBe(false);
  });
  test("wiring: no preload, no tap-resume, deferred player, autoplay=0", () => {
    expect(legacy).not.toContain("preloadMusicPlayer");
    expect(legacy).not.toContain("armMusicPreload");
    expect(legacy).not.toContain("tapResume");
    expect(legacy).toContain("&autoplay=0");
    expect(legacy).toContain("shouldPauseSpontaneousPlay({");
    expect(legacy).toContain("shouldResumeInBackground({");
    expect(legacy).toContain("musicExplicitStart=true");
    /* renderMusic itself creates no host: ensureMusicHost is only
       reached from createPlayer / explicit fallback reveal. */
    const renderStart = legacy.indexOf("function renderMusic()");
    const renderHead = legacy.slice(renderStart, renderStart + 600);
    expect(renderHead).not.toContain("ensureMusicHost()");
  });
  test("keepalive is not digital silence and restarts", () => {
    expect(legacy).toContain("Math.round(24*Math.sin");
    expect(legacy).toContain('audio.addEventListener("pause",restartKeepalive)');
  });
});

describe("font size A− / A+ (bounded steps)", () => {
  test("steps span 90 %–125 % and include 100 %", () => {
    expect(FONT_SCALE_STEPS[0]).toBe(0.9);
    expect(FONT_SCALE_STEPS[FONT_SCALE_STEPS.length - 1]).toBe(1.25);
    expect(FONT_SCALE_STEPS).toContain(1);
  });
  test("clamp snaps to a step and defaults to 100 %", () => {
    expect(clampFontScale(1)).toBe(1);
    expect(clampFontScale(1.13)).toBe(1.15);
    expect(clampFontScale(3)).toBe(1.25);
    expect(clampFontScale(0.2)).toBe(0.9);
    expect(clampFontScale(undefined)).toBe(1);
    expect(clampFontScale("nope")).toBe(1);
    expect(clampFontScale(0)).toBe(1);
  });
  test("stepping clamps at both ends", () => {
    expect(stepFontScale(1, 1)).toBe(1.05);
    expect(stepFontScale(1, -1)).toBe(0.95);
    expect(stepFontScale(1.25, 1)).toBe(1.25);
    expect(stepFontScale(0.9, -1)).toBe(0.9);
    let v = 1;
    for (let i = 0; i < 20; i++) v = stepFontScale(v, 1);
    expect(v).toBe(1.25);
    for (let i = 0; i < 20; i++) v = stepFontScale(v, -1);
    expect(v).toBe(0.9);
  });
  test("wiring: buttons beside theme, variable, persistence", () => {
    const fontIdx = appTsx.indexOf('id="font-down"');
    const themeIdx = appTsx.indexOf('id="theme-toggle"');
    expect(fontIdx).toBeGreaterThan(-1);
    expect(themeIdx).toBeGreaterThan(fontIdx);
    expect(appTsx).toContain('id="font-up"');
    expect(legacy).toContain('setProperty("--font-scale"');
    expect(legacy).toContain("cantonese-font-scale");
    expect(legacy).toContain("lessonPrefs.fontScale=stepFontScale(");
    expect(theme).toContain("--font-scale");
    expect(theme).toContain("var(--font-scale,1)");
    expect(actions).toContain("fontScale: z.number().min(0.9).max(1.25)");
  });
});

describe("compact menu bar", () => {
  test("nav width share follows label length", () => {
    expect(navLabelFlex("Vocabulary")).toBeGreaterThan(navLabelFlex("Music"));
    expect(navLabelFlex("Vocabulaire")).toBeGreaterThan(navLabelFlex("Jeux"));
    expect(navLabelFlex("词汇")).toBe(3);
    expect(navLabelFlex("")).toBe(3);
  });
  test("wiring: inline flex-grow, one phone row, fixed menu sizes", () => {
    expect(legacy).toContain("flex-grow:'+navLabelFlex(label)");
    expect(theme).toContain("Compact menu bar + font size");
    /* The compact block pins menu font sizes in px (no var), after
       the scaled rules, so A+ never deforms the bar. */
    const compact = theme.slice(theme.indexOf("Compact menu bar + font size"));
    expect(compact).toContain(".mainnav button,.mainnav button:nth-child(2){flex:1 1 0");
    expect(compact).not.toContain(".mainnav button{font-size:calc");
    expect(compact).toContain("min-height:46px");
  });
});

describe("culture cards hide the lesson title", () => {
  test("lesson-derived culture note: no heading", () => {
    expect(studyCardHeading({ title: "你好", theme: "lesson" }, "culture"))
      .toBe("");
  });
  test("region/admin culture notes keep their own title", () => {
    expect(studyCardHeading({ title: "Dim sum", theme: "hk" }, "culture"))
      .toBe("Dim sum");
    expect(studyCardHeading({ title: "Note", theme: "both" }, "culture"))
      .toBe("Note");
  });
  test("grammar cards unchanged", () => {
    expect(studyCardHeading({ title: "你好", theme: "" }, "grammar"))
      .toBe("你好");
  });
  test("wiring: heading helper + source without lesson title in Culture", () => {
    expect(legacy).toContain("var heading=studyCardHeading(item,kind);");
    expect(legacy).toContain('kind==="culture"&&item.lesson>-1');
    /* Search/filters/open-lesson stay. */
    expect(legacy).toContain("filterStudyNotes(cultureItems()");
    expect(legacy).toContain("data-open-lesson");
  });
});

describe("music: YouTube load retries before failure (2027-01-02)", () => {
  test("retry policy: 3 attempts, growing backoff, then stop", () => {
    expect(YOUTUBE_API_MAX_ATTEMPTS).toBe(3);
    expect(YOUTUBE_PLAYER_MAX_ATTEMPTS).toBe(3);
    expect(shouldRetryYouTubeLoad(1)).toBe(true);
    expect(shouldRetryYouTubeLoad(2)).toBe(true);
    expect(shouldRetryYouTubeLoad(3)).toBe(false);
    expect(youtubeLoadRetryDelayMs(1)).toBeLessThan(
      youtubeLoadRetryDelayMs(2));
  });
  test("wiring: API retries, player watchdog, failure last", () => {
    expect(legacy).toContain("shouldRetryYouTubeLoad(attempt,YOUTUBE_API_MAX_ATTEMPTS)");
    expect(legacy).toContain("shouldRetryYouTubeLoad(musicPlayerAttempts,YOUTUBE_PLAYER_MAX_ATTEMPTS)");
    expect(legacy).toContain('"https://www.youtube.com/iframe_api"');
    expect(legacy).toContain("musicPlayerWatchdog");
    /* The failure status is only set after the retries. */
    expect(legacy).toContain("true last resort");
  });
  test("wiring: diagnostic replays 5 lines, separated from history", () => {
    expect(legacy).toContain("beginNmtDiagnosticRun(trigger||\"button\")");
    expect(legacy).toContain("translateLyricsLineAsync(line.source,line.target,runMeta,{");
    expect(legacy).toContain("finishNmtDiagnosticRun(runMeta,completed,error)");
    expect(legacy).toContain("summarizeNmtDiagnosticRun(");
    expect(legacy).toContain('runNmtExcerptDiagnostic("after_install")');
    expect(legacy).toContain('runNmtExcerptDiagnostic("download")');
    expect(legacy).toContain("nmtDiagNoCurrentRun");
    expect(legacy).toContain("nmtDiagHistory");
  });
});

/* Lam, 2027-01-02: Grammar tab shows no lesson title, no book,
 * no lesson reference/link; line breaks in content are kept. */
describe("grammar tab without lesson/book/link + line breaks", () => {
  test("grammar items carry no lesson/book/search exposure", () => {
    const items = legacy.slice(
      legacy.indexOf("function grammarItems()"),
      legacy.indexOf("function cultureItems()"));
    expect(items).toContain("lesson:-1,book:-1");
    expect(items).not.toContain("bookTitle");
    expect(items).not.toContain("lessonShort");
    expect(items).not.toContain("title:L.t");
    expect(items).toContain('join("\\n\\n")');
  });
  test("no book filter, no lesson sort/title sort in Grammar", () => {
    const shell = legacy.slice(
      legacy.indexOf("function renderGrammarShell()"),
      legacy.indexOf("function renderCultureShell()"));
    expect(shell).not.toContain("grammar-book");
    expect(shell).not.toContain("sortLesson");
    expect(shell).not.toContain("sortTitle");
    expect(shell).toContain("sortDefault");
    expect(legacy).toContain(
      'grammarSearchPh: "Search grammar… (word, jyutping)"');
    expect(legacy).toContain(
      'grammarSearchPh: "Rechercher… (mot, jyutping)"');
  });
  test("card source/open-lesson only in Culture", () => {
    const card = legacy.slice(
      legacy.indexOf("function studyCardHTML"),
      legacy.indexOf("function bindStudyList"));
    expect(card).toContain('kind==="culture"&&item.lesson>-1');
    expect(card).not.toContain("LESSONS[item.lesson].t");
  });
  test("line breaks preserved in display CSS", () => {
    const theme = readFileSync(
      new URL("./theme.css", import.meta.url), "utf8");
    expect(theme).toContain(".study-text{margin:0;line-height:1.65;color:var(--ink);white-space:pre-wrap");
    expect(theme).toContain(".teacher-p{");
    expect(theme).toContain("white-space:pre-wrap");
    expect(theme).toContain(".lyrics-tnote{white-space:pre-wrap");
    expect(theme).toContain(".tnote{white-space:pre-wrap");
  });
});
