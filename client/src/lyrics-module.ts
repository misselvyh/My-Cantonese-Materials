/* Lyrics module, rebuilt from scratch (Lam, 2026-12-31:
 * "Modules lyrics (public / admin) corrompu, reprendre à 0").
 *
 * One self-contained module for both surfaces:
 *  - public display (Music modal): the sent characters, then
 *    jyutping, translation and the teacher's note per line, with
 *    show/hide toggles and key vocabulary;
 *  - admin editing (Music modal + Admin → Lyrics modal): the
 *    prefilled edit form when lyrics exist (characters, per-line
 *    jyutping / translation / teacher's note / region, key
 *    vocabulary, save / delete), or Bing search (artist + title)
 *    then the add-lyrics form when they do not.
 *
 * Rules that keep it from corrupting itself again:
 *  - no global draft cache: each mount owns its state and is
 *    destroyed explicitly; a late server answer never repaints a
 *    form the admin has started typing in;
 *  - the form is painted immediately (prefilled from whatever is
 *    already known) and only its rows repaint afterwards, so the
 *    textarea never loses focus or cursor to a background load;
 *  - translations are never touched by this module: annotation
 *    generation is injected (the offline jyutping / translation
 *    pipeline), stored annotations win, manually edited lines
 *    win over regeneration, and an unchanged text saves its
 *    stored annotation back verbatim;
 *  - translation-path codes stay in the stored data only; no
 *    [PATH] badge is ever rendered here;
 *  - the low-confidence signal is internal traceability: the
 *    learner display never shows "low confidence" text or a
 *    percentage (at most a neutral grey dot, no words); the
 *    admin editor keeps the flag and the confidence value
 *    (Lam, 2027-01-01).
 */

export type LyricsLang = "en" | "fr" | "zh";
export const LYRICS_LANGS: LyricsLang[] = ["en", "fr", "zh"];

export interface LyricsLine {
  chars: string;
  jyut: string;
  translation: string;
  note: string;
  confidence?: number;
  lowConfidence?: boolean;
  path?: string;
  model?: string;
  elapsedMs?: number;
  downloadedBytes?: number;
  noteRegion?: string;
  edited?: boolean;
}

export interface LyricsVocab {
  chars: string;
  jyut: string;
  meaning: string;
  region?: string;
}

export interface LyricsAnnotation {
  lines: LyricsLine[];
  vocab: LyricsVocab[];
}

export type LyricsAnnotations = Partial<
  Record<LyricsLang, LyricsAnnotation>
>;

export interface SongRef {
  videoId: string;
  title: string;
  artist: string;
}

export interface LyricsDisplayData {
  exists: boolean;
  deleted?: boolean;
  title: string;
  artist: string;
  text: string;
  lines: LyricsLine[];
  vocab: LyricsVocab[];
}

export interface LyricsLabels {
  lyrics: string;
  lyricsNone: string;
  lyricsLoading: string;
  lyricsLoadFailed: string;
  lyricsPreparing: string;
  retry: string;
  showJyut: string;
  showChars: string;
  copyLyrics: string;
  showTrans: string;
  lyricsVocab: string;
  teacherNote: string;
  lowConfidence: string;
  confidence: (n: number) => string;
  regionLabel: (code: string) => string;
  showRegion: boolean;
  showLowConfidence: boolean;
  bingSearch: string;
  addLyrics: string;
  editLyrics: string;
  saveLyrics: string;
  deleteLyrics: string;
  confirmDelete: string;
  cancel: string;
  placeholder: string;
  emptyText: string;
  existingLoaded: string;
  regenerate: string;
  regenerated: string;
  editorLang: string;
  editorDetails: string;
  transcription: string;
  translation: string;
  note: string;
  noteRegion: string;
  editVocab: string;
  addVocab: string;
  removeVocab: string;
  annotating: string;
  /** Regeneration progress: "12/36 lines · translation (EN)". */
  regenProgress: (done: number, total: number, stage: string) => string;
  regenStageOffline: string;
  regenStageTranslation: string;
  regenCancel: string;
  regenCancelled: string;
  regenPartial: (failures: number) => string;
  saved: string;
  savedIncomplete: string;
  deleted: string;
  searchIcon: string;
}

export function escHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Jyutping tone numbers as superscripts: ngoi3 -> ngoi³. */
export function supJyut(jyut: string): string {
  return String(jyut || "").replace(
    /([A-Za-z])([1-6])(?![0-9])/g,
    (_m, letter: string, tone: string) =>
      letter + "¹²³⁴⁵⁶"[Number(tone) - 1],
  );
}

export function lyricsTextLines(text: string): string[] {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 120);
}

/** Bing search by artist + title (+ 歌詞 lyrics), new tab only. */
export function bingLyricsUrl(title: string, artist: string): string {
  const who = [artist, title].filter((s) => s && String(s).trim());
  if (!who.length) return "";
  return (
    "https://www.bing.com/search?q=" +
    encodeURIComponent(who.join(" ") + " 歌詞 lyrics")
  );
}

export function bingLyricsButtonHTML(
  title: string,
  artist: string,
  cls: string,
  labels: LyricsLabels,
): string {
  const url = bingLyricsUrl(title, artist);
  if (!url) return "";
  const who = [artist, title].filter((s) => s && String(s).trim());
  return (
    '<a class="' +
    escHtml(cls) +
    ' lyrics-bing-btn" href="' +
    escHtml(url) +
    '" target="_blank" rel="noopener noreferrer" aria-label="' +
    escHtml(labels.bingSearch + " — " + who.join(" · ")) +
    '">' +
    labels.searchIcon +
    escHtml(labels.bingSearch) +
    "</a>"
  );
}

/* Align stored annotation lines with the current text lines:
 * by position when the counts match, otherwise by characters
 * (repeated chorus lines keep their order). Lines with no stored
 * annotation start blank; nothing is invented here. */
export function alignEditorLines(
  text: string,
  annotation: LyricsAnnotation | undefined,
): LyricsLine[] {
  const textLines = lyricsTextLines(text);
  const stored = annotation?.lines ?? [];
  const byChars = new Map<string, LyricsLine[]>();
  for (const line of stored) {
    const queue = byChars.get(line.chars) ?? [];
    queue.push(line);
    byChars.set(line.chars, queue);
  }
  const used = new Map<string, number>();
  return textLines.map((chars, i) => {
    let candidate: LyricsLine | undefined =
      stored.length === textLines.length ? stored[i] : undefined;
    if (!candidate || candidate.chars !== chars) {
      const queue = byChars.get(chars) ?? [];
      const idx = used.get(chars) ?? 0;
      candidate = queue[idx];
      used.set(chars, idx + 1);
    }
    if (candidate) return { ...candidate, chars };
    return {
      chars,
      jyut: "",
      translation: "",
      note: "",
      noteRegion: "",
      edited: false,
    };
  });
}


/* ---- Stored-translation freshness (Lam, 2027-01-02) ----
 * The diagnostic showed readable fallbacks while the app still
 * displayed old word-by-word lines ("pair couple … also / all
 * … meat ache"): stored annotations written by an older/weaker
 * pipeline won forever at display and at save (unchanged text
 * saved verbatim). One rank order now decides everywhere:
 * MANUAL (edited) > TRANSLATION_MEMORY > NMT > PHRASE_TABLE >
 * IMPROVED_RULES > LOW_CONFIDENCE > FALLBACK_DICT > no path.
 * A freshly generated line replaces the stored one when its
 * rank is higher, or when the stored text still carries
 * dictionary-alternative residue ("also / all", "there is no /
 * have not") and the fresh line does not. Manual edits and a
 * stored NMT line are never downgraded by rules. */
export function translationPathRank(path: string | undefined): number {
  switch (path) {
    case "MANUAL": return 60;
    case "TRANSLATION_MEMORY": return 50;
    case "NMT": return 40;
    case "PHRASE_TABLE": return 30;
    case "IMPROVED_RULES": return 20;
    case "LOW_CONFIDENCE": return 10;
    case "FALLBACK_DICT": return 5;
    default: return 0;
  }
}

export function hasDictionaryResidue(translation: string): boolean {
  return / \/ /.test(String(translation || ""));
}

export function generatedLineReplacesStored(
  stored: LyricsLine,
  generated: LyricsLine | undefined,
): boolean {
  if (!generated || !generated.translation) return false;
  if (stored.edited || stored.path === "MANUAL") return false;
  if (!stored.translation) return true;
  if (generated.translation === stored.translation) return false;
  const genRank = translationPathRank(generated.path);
  const storedRank = translationPathRank(stored.path);
  if (genRank > storedRank) return true;
  /* Same-rank refresh only for a strictly better source: a
     fresh exact/phrase line over a stale rules line of the
     same nominal rank, or any clean line over residue. */
  if (
    hasDictionaryResidue(stored.translation) &&
    !hasDictionaryResidue(generated.translation) &&
    genRank >= 20
  )
    return true;
  /* Same rank, measurably better coverage: the current
     pipeline re-annotating a line an older pipeline scored
     lower (stale improved-rules gibberish, 2027-01-02). */
  if (
    genRank === storedRank &&
    genRank >= 20 &&
    typeof generated.confidence === "number" &&
    typeof stored.confidence === "number" &&
    generated.confidence > stored.confidence + 0.02
  )
    return true;
  return false;
}

function markEdited(
  annotations: LyricsAnnotations,
  generated: LyricsAnnotations,
): LyricsAnnotations {
  const out: LyricsAnnotations = {};
  for (const lang of LYRICS_LANGS) {
    const ann = annotations[lang];
    if (!ann) continue;
    const genLines = generated[lang]?.lines ?? [];
    out[lang] = {
      vocab: ann.vocab,
      lines: ann.lines.map((line, i) => {
        const gen =
          genLines[i] && genLines[i].chars === line.chars
            ? genLines[i]
            : undefined;
        /* A stored neural-model / translation-memory line kept
           over a weak generated fallback differs from the
           generated line without being a manual edit: its real
           path (and model) must survive the save. */
        const protectedLine =
          !!line.model || line.path === "TRANSLATION_MEMORY" ||
          /* A freshly upgraded line (phrase/rules over stale
             word-by-word) keeps its real path even though the
             preserved teacher note / jyutping differ from the
             generated line: that is not a manual edit. */
          (!!gen && line.translation === (gen.translation || "") &&
            translationPathRank(line.path) >=
              translationPathRank(gen.path) &&
            translationPathRank(line.path) >= 20);
        const edited =
          !!line.edited ||
          (!protectedLine &&
            (!gen ||
              line.jyut !== (gen.jyut || "") ||
              line.translation !== (gen.translation || "") ||
              line.note !== (gen.note || "") ||
              (line.noteRegion || "") !== (gen.noteRegion || "")));
        return {
          ...line,
          edited,
          path: edited ? "MANUAL" : line.path || gen?.path,
        };
      }),
    };
  }
  return out;
}

/* What gets saved, per language:
 *  - text unchanged + stored annotation present: the stored
 *    annotation, aligned to the text, verbatim (translations
 *    untouched);
 *  - text changed (or language never annotated): the freshly
 *    generated annotation, with manually edited lines whose
 *    characters survive kept as written, and the stored key
 *    vocabulary kept when there is one. */
export function mergeAnnotationsForSave(args: {
  text: string;
  originalText: string;
  current: LyricsAnnotations;
  generated: LyricsAnnotations;
}): LyricsAnnotations {
  const text = args.text.trim();
  const textChanged = text !== String(args.originalText || "").trim();
  const out: LyricsAnnotations = {};
  for (const lang of LYRICS_LANGS) {
    const current = args.current[lang];
    if (!textChanged && current && current.lines.length) {
      /* Stored annotation wins — EXCEPT a freshly generated
       * line of higher rank (NMT, translation memory, phrase
       * table, improved rules over an old word-by-word line):
       * enabling/downloading HY-MT then saving must replace
       * the stored rules translation (Lam, 2027-01-01), and
       * re-saving must upgrade stale stored lines instead of
       * preserving old gibberish forever (Lam, 2027-01-02).
       * Manually edited lines always win. */
      const stored = alignEditorLines(text, current);
      const genLines = args.generated[lang]?.lines ?? [];
      out[lang] = {
        lines: stored.map((line, i) => {
          const gen =
            genLines[i] && genLines[i].chars === line.chars
              ? genLines[i]
              : undefined;
          if (
            gen &&
            (generatedLineReplacesStored(line, gen) ||
              (!line.edited &&
                line.path !== "MANUAL" &&
                gen.path === "LOW_CONFIDENCE" &&
                !!gen.model &&
                translationPathRank(line.path) < 40))
          ) {
            return {
              ...gen,
              jyut: line.jyut || gen.jyut,
              note: line.note || gen.note,
              noteRegion: line.noteRegion || gen.noteRegion,
            };
          }
          return line;
        }),
        vocab: (current.vocab ?? []).slice(0, 24),
      };
      continue;
    }
    const manualByChars = new Map<string, LyricsLine>();
    const storedByChars = new Map<string, LyricsLine>();
    for (const line of current?.lines ?? []) {
      if (line.edited && !manualByChars.has(line.chars))
        manualByChars.set(line.chars, line);
      if (!storedByChars.has(line.chars))
        storedByChars.set(line.chars, line);
    }
    const gen = args.generated[lang] ?? { lines: [], vocab: [] };
    out[lang] = {
      lines: gen.lines.map((line) => {
        const manual = manualByChars.get(line.chars);
        if (manual) return { ...manual, chars: line.chars };
        /* A low-confidence fallback line (e.g. NMT backend
           unavailable, word-by-word rules) must never overwrite
           a better stored translation for the same characters:
           when a better source exists, it stays the displayed
           translation and the weak result lives only in the
           admin trace (Lam, 2027-01-02). */
        const stored = storedByChars.get(line.chars);
        /* Regeneration must not lose the teacher's note: a
           generated line without a note keeps the stored note
           and region (Lam, 2027-01-02 regen bug). */
        const withStoredNote =
          stored && !line.note && stored.note
            ? { ...line, note: stored.note,
                noteRegion: line.noteRegion || stored.noteRegion || "" }
            : line;
        if (
          stored &&
          stored.translation &&
          line.path === "LOW_CONFIDENCE" &&
          !line.model &&
          (stored.path === "MANUAL" ||
            stored.path === "NMT" ||
            stored.path === "TRANSLATION_MEMORY" ||
            !stored.lowConfidence)
        ) {
          return { ...stored, chars: line.chars };
        }
        return withStoredNote;
      }),
      vocab:
        current && current.vocab.length
          ? current.vocab.slice(0, 24)
          : gen.vocab,
    };
  }
  return markEdited(out, args.generated);
}

/* ---------------- Public display ---------------- */

export interface LyricsDisplayPrefs {
  lyricsChars: boolean;
  lyricsJyut: boolean;
  lyricsTrans: boolean;
  lyricsVocab: boolean;
  lyricsNotes: boolean;
}

export function lyricsComplete(data: LyricsDisplayData | null): boolean {
  if (!data || !data.exists || !data.lines.length) return false;
  const ok = data.lines.filter((l) => l.jyut && l.translation).length;
  return ok >= data.lines.length / 2;
}

/* Show/hide toggles carry a short explicit text label (Lam,
 * 2027-01-01: icons alone were not understandable at first
 * glance), with one SVG pictogram per layer as accompaniment —
 * same 24px grid and 1.7 stroke as the app icon set in
 * legacy.ts: character strokes (Chinese characters), letter +
 * sound arcs (jyutping pronunciation), languages (translation),
 * flashcards (vocabulary), note page (teacher's note),
 * overlapping sheets (copy). No emoji; the localized label is
 * visible text and stays on aria-label + title. */
const LYRICS_ICON_PATHS: Record<keyof LyricsDisplayPrefs | "copy" | "check", string> = {
  lyricsChars:
    '<path d="M5 4.5h14M12 4.5V8M7.5 8h9v6.5h-9zM12 14.5V20M8 20h8"/>',
  lyricsJyut:
    '<path d="M3.5 19.5 8 6.5l4.5 13M5.2 15h5.6"/><path d="M16 9.5a4 4 0 0 1 0 5M18.5 7a7.5 7.5 0 0 1 0 10"/>',
  lyricsTrans:
    '<path d="M4 6h9M8.5 4v2c0 4-2.5 7.5-5 9.5M6 9.5c1.2 2.8 3.8 5.4 7 6.5M12.5 20l4.5-9 4.5 9M14.2 16.5h5.6"/>',
  lyricsVocab:
    '<rect x="7" y="5" width="13" height="15" rx="2"/><path d="M4 16.5v-11A1.5 1.5 0 0 1 5.5 4H17"/><path d="M10.5 10h6M10.5 13.5h4"/>',
  lyricsNotes:
    '<path d="M6 3.5h9l4 4v13H6z"/><path d="M15 3.5v4h4M9.5 12h5.5M9.5 15.5h4"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  check: '<path d="m4.5 12.5 5 5L19.5 7"/>',
};

export function lyricsIconSVG(
  name: keyof LyricsDisplayPrefs | "copy" | "check",
): string {
  return (
    '<svg class="ic lyrics-ic" data-lyrics-icon="' +
    name +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    LYRICS_ICON_PATHS[name] +
    "</svg>"
  );
}

export function lyricsDisplayHTML(
  data: LyricsDisplayData | null,
  prefs: LyricsDisplayPrefs,
  labels: LyricsLabels,
): string {
  if (!data || !data.exists) {
    return '<p class="sub">' + escHtml(labels.lyricsNone) + "</p>";
  }
  const hasNotes = data.lines.some((l) => l.note);
  const hasVocab = data.vocab.length > 0;
  const toggles: [keyof LyricsDisplayPrefs, string][] = [
    ["lyricsChars", labels.showChars],
    ["lyricsJyut", labels.showJyut],
    ["lyricsTrans", labels.showTrans],
  ];
  if (hasVocab) toggles.push(["lyricsVocab", labels.lyricsVocab]);
  if (hasNotes) toggles.push(["lyricsNotes", labels.teacherNote]);

  const lines = data.lines
    .map((line) => {
      /* Learner display: no "low confidence" text, no
       * percentage — internal traceability only. A neutral
       * grey dot (no words, aria-hidden) is the only signal;
       * the admin editor shows the flag and the value. */
      const low = !!line.lowConfidence;
      /* A hidden layer is removed from the flow entirely (Lam,
       * 2027-01-01): no visibility:hidden, no reserved height.
       * A line whose every layer is hidden (or empty) is not
       * rendered at all, so it cannot leave an empty gap in the
       * lyrics grid. */
      const parts: string[] = [];
      if (prefs.lyricsChars && line.chars.trim()) {
        parts.push(
          '<div class="zh lyrics-chars">' +
            escHtml(line.chars) +
            (low
              ? ' <span class="lyrics-low-dot" aria-hidden="true"></span>'
              : "") +
            "</div>",
        );
      }
      if (prefs.lyricsJyut && line.jyut) {
        parts.push(
          '<div class="lyrics-jyut">' +
            escHtml(supJyut(line.jyut)) +
            "</div>",
        );
      }
      if (prefs.lyricsTrans && line.translation) {
        parts.push(
          '<div class="lyrics-tr">' +
            escHtml(line.translation) +
            "</div>",
        );
      }
      if (prefs.lyricsNotes && line.note) {
        parts.push(
          '<p class="tnote lyrics-tnote"><b>' +
            escHtml(labels.teacherNote) +
            ":</b> " +
            (line.noteRegion && labels.showRegion
              ? '<span class="badge region-badge region-' +
                escHtml(line.noteRegion) +
                '">' +
                escHtml(labels.regionLabel(line.noteRegion)) +
                "</span> "
              : "") +
            escHtml(line.note) +
            "</p>",
        );
      }
      if (!parts.length) return "";
      return '<div class="lyrics-line">' + parts.join("") + "</div>";
    })
    .join("");

  const vocab =
    hasVocab && prefs.lyricsVocab
      ? "<h3>" +
        escHtml(labels.lyricsVocab) +
        '</h3><div class="lyrics-vocab">' +
        data.vocab
          .map(
            (v) =>
              '<span class="hchip">' +
              (prefs.lyricsChars
                ? '<b class="zh">' + escHtml(v.chars) + "</b> "
                : "") +
              (prefs.lyricsJyut && v.jyut
                ? escHtml(supJyut(v.jyut)) + " · "
                : "") +
              escHtml(v.meaning) +
              (v.region && labels.showRegion
                ? ' <span class="badge region-badge region-' +
                  escHtml(v.region) +
                  '">' +
                  escHtml(labels.regionLabel(v.region)) +
                  "</span>"
                : "") +
              "</span>",
          )
          .join("") +
        "</div>"
      : "";

  return (
    '<div class="lyrics-actions lyrics-toggles" role="group">' +
    toggles
      .map(
        ([key, label]) =>
          '<button type="button" class="toggle lyrics-toggle-btn" data-lyrics-pref="' +
          key +
          '" aria-pressed="' +
          String(!!prefs[key]) +
          '" aria-label="' +
          escHtml(label) +
          '" title="' +
          escHtml(label) +
          '">' +
          lyricsIconSVG(key) +
          '<span class="lyrics-toggle-label">' +
          escHtml(label) +
          "</span></button>",
      )
      .join("") +
    '<button type="button" class="toggle lyrics-toggle-btn lyrics-copy" data-lyrics-copy aria-label="' +
    escHtml(labels.copyLyrics) +
    '" title="' +
    escHtml(labels.copyLyrics) +
    '">' +
    lyricsIconSVG("copy") +
    '<span class="lyrics-toggle-label">' +
    escHtml(labels.copyLyrics) +
    "</span></button></div>" +
    (lyricsComplete(data)
      ? ""
      : '<p class="sub" role="status">' +
        escHtml(labels.lyricsPreparing) +
        ' <button type="button" class="toolbtn" data-lyrics-retry>' +
        escHtml(labels.retry) +
        "</button></p>") +
    '<div class="lyrics-lines">' +
    lines +
    "</div>" +
    vocab
  );
}

/* Plain-text copy of what is currently displayed (Lam,
   2027-01-01): title/artist header, then each line with only the
   visible layers (characters / jyutping / translation / notes),
   then key vocabulary when shown. Pure, so it is unit-tested. */
export function lyricsCopyText(
  data: LyricsDisplayData | null,
  prefs: LyricsDisplayPrefs,
  header?: { title?: string; artist?: string },
): string {
  if (!data || !data.exists) return "";
  const out: string[] = [];
  const title = (header?.title || data.title || "").trim();
  const artist = (header?.artist || data.artist || "").trim();
  if (title) out.push(artist ? title + " — " + artist : title, "");
  for (const line of data.lines) {
    const parts: string[] = [];
    if (prefs.lyricsChars && line.chars) parts.push(line.chars);
    if (prefs.lyricsJyut && line.jyut) parts.push(supJyut(line.jyut));
    if (prefs.lyricsTrans && line.translation) parts.push(line.translation);
    if (prefs.lyricsNotes && line.note) parts.push(line.note);
    if (parts.length) out.push(parts.join("\n"));
  }
  if (prefs.lyricsVocab && data.vocab.length) {
    out.push("");
    for (const v of data.vocab) {
      const parts: string[] = [];
      if (prefs.lyricsChars && v.chars) parts.push(v.chars);
      if (prefs.lyricsJyut && v.jyut) parts.push(supJyut(v.jyut));
      if (v.meaning) parts.push(v.meaning);
      if (parts.length) out.push(parts.join(" · "));
    }
  }
  return out.join("\n").trim();
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the textarea fallback */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function mountLyricsDisplay(
  container: HTMLElement,
  data: LyricsDisplayData | null,
  prefs: LyricsDisplayPrefs,
  labels: LyricsLabels,
  callbacks: {
    onTogglePref: (key: keyof LyricsDisplayPrefs) => void;
    onRetry: () => void;
    onCopied?: (ok: boolean) => void;
    header?: { title?: string; artist?: string };
  },
): void {
  container.innerHTML = lyricsDisplayHTML(data, prefs, labels);
  container
    .querySelectorAll<HTMLButtonElement>("[data-lyrics-pref]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.lyricsPref as keyof LyricsDisplayPrefs;
        callbacks.onTogglePref(key);
        const next = container.querySelector<HTMLButtonElement>(
          '[data-lyrics-pref="' + key + '"]',
        );
        if (next) next.focus();
      });
    });
  const retry =
    container.querySelector<HTMLButtonElement>("[data-lyrics-retry]");
  if (retry) retry.addEventListener("click", callbacks.onRetry);
  const copyBtn =
    container.querySelector<HTMLButtonElement>("[data-lyrics-copy]");
  if (copyBtn)
    copyBtn.addEventListener("click", () => {
      void copyTextToClipboard(
        lyricsCopyText(data, prefs, callbacks.header),
      ).then((ok) => {
        /* Visual confirmation on the icon itself (check mark,
           highlighted) for a moment, on top of the host toast.
           Only the pictogram swaps: the visible text label
           stays put. */
        if (ok) {
          copyBtn.classList.add("is-copied");
          const icon = copyBtn.querySelector("svg");
          if (icon) icon.outerHTML = lyricsIconSVG("check");
          window.setTimeout(() => {
            copyBtn.classList.remove("is-copied");
            const check = copyBtn.querySelector("svg");
            if (check) check.outerHTML = lyricsIconSVG("copy");
          }, 1600);
        }
        if (callbacks.onCopied) callbacks.onCopied(ok);
      });
    });
}

/* ---------------- Admin editor ---------------- */

export interface LyricsEditorLoadResult {
  exists: boolean;
  deleted?: boolean;
  text: string;
  annotations: LyricsAnnotations;
}

export interface LyricsAnnotateProgress {
  done: number;
  total: number;
  /** "offline" (jyutping+translation+notes) | "translation" (NMT) */
  stage: string;
  lang: string;
  failures: number;
}

export interface LyricsEditorEvent {
  type: string;
  level: "info" | "warn" | "error";
  message: string;
  code: string;
  detail: string;
}

export interface LyricsEditorDeps {
  labels: LyricsLabels;
  lang: LyricsLang;
  load: (song: SongRef) => Promise<LyricsEditorLoadResult>;
  annotate: (
    text: string,
    opts?: {
      onProgress?: (progress: LyricsAnnotateProgress) => void;
      signal?: { cancelled: boolean };
    },
  ) => Promise<LyricsAnnotations>;
  /* Admin error-log events (editor opened, regeneration
   * started/finished/failed/cancelled, save ok/failed).
   * Never carries lyrics content. */
  onEvent?: (event: LyricsEditorEvent) => void;
  save: (song: SongRef & {
    text: string;
    annotations: LyricsAnnotations;
  }) => Promise<{ annotated: boolean }>;
  remove: (videoId: string) => Promise<void>;
  toast: (message: string) => void;
  /* Unsaved-draft reporting: the host keeps this single draft so
   * a re-render (language change, admin sync) cannot eat typing.
   * Reported with dirty=false on save/delete to clear it. */
  onDraftChange?: (draft: {
    videoId: string;
    text: string;
    annotations: LyricsAnnotations;
    exists: boolean;
    dirty: boolean;
  }) => void;
}

export interface LyricsEditorOptions {
  /* Lyrics already known on this device (displayed lyrics, admin
   * list entry, bundled snapshot): the form opens prefilled with
   * them while the saved copy is fetched. */
  seedText?: string;
  seedAnnotations?: LyricsAnnotations;
  /* The caller knows this song has lyrics: until the saved text
   * is in hand the form shows its loading state, never an empty
   * add-lyrics form that could overwrite them. */
  knownExists?: boolean;
  /* The seed is an unsaved draft: a late server answer must not
   * overwrite it. */
  seedDirty?: boolean;
  compact?: boolean;
  showDelete?: boolean;
  onSaved?: () => void;
  onDeleted?: () => void;
  onCancel?: () => void;
}

export interface LyricsEditorHandle {
  videoId: string;
  isDirty: () => boolean;
  destroy: () => void;
}

const REGION_CODES = ["", "canton", "hk", "both"];

export function mountLyricsEditor(
  container: HTMLElement,
  song: SongRef,
  deps: LyricsEditorDeps,
  opts: LyricsEditorOptions = {},
): LyricsEditorHandle {
  const labels = deps.labels;
  let destroyed = false;
  let dirty = !!opts.seedDirty;
  let exists = !!opts.knownExists || !!String(opts.seedText || "").trim();
  let text = opts.seedText || "";
  let originalText = text;
  let annotations: LyricsAnnotations = opts.seedAnnotations ?? {};
  let langTab: LyricsLang = deps.lang;
  let loading = true;
  let loadError = false;
  let busy = false;
  let rowsTimer: ReturnType<typeof setTimeout> | null = null;
  let annotateSignal: { cancelled: boolean } | null = null;
  let lastProgress: LyricsAnnotateProgress | null = null;

  function emit(
    type: string,
    level: "info" | "warn" | "error",
    code: string,
    detail: string,
  ): void {
    try {
      deps.onEvent?.({
        type,
        level,
        code,
        message:
          "Lyrics editor " + type + " — " +
          (song.title || song.videoId),
        detail:
          "videoId=" + song.videoId +
          (song.title ? " title=" + song.title.slice(0, 120) : "") +
          (detail ? " " + detail : ""),
      });
    } catch {
      /* logging never breaks editing */
    }
  }

  function paintProgress(): void {
    const box = container.querySelector<HTMLElement>("[data-le-progress]");
    if (!box) return;
    if (!busy || !lastProgress) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const bar = box.querySelector<HTMLProgressElement>("progress");
    const label = box.querySelector<HTMLElement>("[data-le-progress-label]");
    const pct = lastProgress.total
      ? Math.round((lastProgress.done / lastProgress.total) * 100)
      : 0;
    if (bar) {
      bar.max = 100;
      bar.value = pct;
      bar.setAttribute("aria-valuenow", String(pct));
    }
    if (label)
      label.textContent = labels.regenProgress(
        lastProgress.done,
        lastProgress.total,
        (lastProgress.stage === "translation"
          ? labels.regenStageTranslation
          : labels.regenStageOffline) +
          (lastProgress.lang
            ? " (" + lastProgress.lang.toUpperCase() + ")"
            : ""),
      );
  }

  function runAnnotate(
    current: string,
  ): Promise<LyricsAnnotations> {
    annotateSignal = { cancelled: false };
    lastProgress = { done: 0, total: 0, stage: "offline", lang: "", failures: 0 };
    paintProgress();
    return deps.annotate(current, {
      signal: annotateSignal,
      onProgress: (progress) => {
        lastProgress = progress;
        if (!destroyed) paintProgress();
      },
    });
  }
  const isCancelled = (e: unknown): boolean =>
    !!e &&
    typeof e === "object" &&
    (e as { name?: string }).name === "LyricsAnnotateCancelled";

  const seedKnown = !!text.trim();
  function notifyDraft(): void {
    if (deps.onDraftChange)
      deps.onDraftChange({
        videoId: song.videoId,
        text,
        annotations,
        exists,
        dirty,
      });
  }
  function markDirty(): void {
    dirty = true;
    collect();
    notifyDraft();
  }
  /* Editable from the first paint when we already have the text
   * (or know there is none); read-only only while a known song's
   * saved text is still in flight. */
  const locked = () => loading && exists && !seedKnown && !dirty;

  function regionOptions(selected: string): string {
    return REGION_CODES.map(
      (code) =>
        '<option value="' +
        code +
        '"' +
        (selected === code ? " selected" : "") +
        ">" +
        escHtml(labels.regionLabel(code)) +
        "</option>",
    ).join("");
  }

  function rowsHTML(): string {
    const lines = alignEditorLines(text, annotations[langTab]);
    const vocab = annotations[langTab]?.vocab ?? [];
    const lineRows = lines
      .map((line) => {
        const low = line.lowConfidence && labels.showLowConfidence;
        return (
          '<fieldset class="lyrics-editor-line" data-le-line' +
          ' data-le-chars="' +
          escHtml(line.chars) +
          '" data-le-confidence="' +
          (line.confidence !== undefined ? line.confidence : "") +
          '" data-le-low="' +
          (line.lowConfidence ? "1" : "0") +
          '" data-le-path="' +
          escHtml(line.path || "") +
          '" data-le-model="' +
          escHtml(line.model || "") +
          '" data-le-elapsed="' +
          (line.elapsedMs !== undefined ? line.elapsedMs : "") +
          '" data-le-downloaded="' +
          (line.downloadedBytes !== undefined ? line.downloadedBytes : "") +
          '" data-le-edited="' +
          (line.edited ? "1" : "0") +
          '"><legend><span class="zh">' +
          escHtml(line.chars) +
          "</span>" +
          (line.confidence !== undefined
            ? ' <span class="badge voice">' +
              escHtml(
                labels.confidence(Math.round(line.confidence * 100)),
              ) +
              "</span>"
            : "") +
          (low
            ? ' <span class="badge lyrics-low-badge">' +
              escHtml(labels.lowConfidence) +
              "</span>"
            : "") +
          "</legend>" +
          "<label>" +
          escHtml(labels.transcription) +
          '<input data-le-jyut maxlength="2000" value="' +
          escHtml(line.jyut || "") +
          '" aria-label="' +
          escHtml(labels.transcription + " " + line.chars) +
          '"></label>' +
          "<label>" +
          escHtml(labels.translation) +
          '<textarea data-le-trans rows="2" maxlength="2000" aria-label="' +
          escHtml(labels.translation + " " + line.chars) +
          '">' +
          escHtml(line.translation || "") +
          "</textarea></label>" +
          '<div class="form-row"><label>' +
          escHtml(labels.note) +
          '<input data-le-note maxlength="1000" value="' +
          escHtml(line.note || "") +
          '" aria-label="' +
          escHtml(labels.note + " " + line.chars) +
          '"></label>' +
          "<label>" +
          escHtml(labels.noteRegion) +
          '<select data-le-region aria-label="' +
          escHtml(labels.noteRegion + " " + line.chars) +
          '">' +
          regionOptions(line.noteRegion || "") +
          "</select></label></div></fieldset>"
        );
      })
      .join("");
    const vocabRows = vocab
      .map(
        (v) =>
          '<div class="lyrics-editor-vocab" data-le-vocab>' +
          "<label>" +
          escHtml(labels.lyrics) +
          '<input data-le-vocab-chars maxlength="100" value="' +
          escHtml(v.chars || "") +
          '" aria-label="' +
          escHtml(labels.editVocab) +
          '"></label>' +
          "<label>" +
          escHtml(labels.transcription) +
          '<input data-le-vocab-jyut maxlength="200" value="' +
          escHtml(v.jyut || "") +
          '" aria-label="' +
          escHtml(labels.transcription) +
          '"></label>' +
          "<label>" +
          escHtml(labels.translation) +
          '<input data-le-vocab-meaning maxlength="500" value="' +
          escHtml(v.meaning || "") +
          '" aria-label="' +
          escHtml(labels.translation) +
          '"></label>' +
          "<label>" +
          escHtml(labels.noteRegion) +
          '<select data-le-vocab-region aria-label="' +
          escHtml(labels.noteRegion) +
          '">' +
          regionOptions(v.region || "") +
          "</select></label>" +
          '<button type="button" class="toolbtn alt" data-le-vocab-remove>' +
          escHtml(labels.removeVocab) +
          "</button></div>",
      )
      .join("");
    return (
      '<div class="lyrics-editor-rows">' +
      lineRows +
      "</div>" +
      '<h4 class="teacher-sub">' +
      escHtml(labels.editVocab) +
      "</h4>" +
      "<div data-le-vocab-list>" +
      vocabRows +
      "</div>" +
      '<button type="button" class="btn light" data-le-vocab-add>' +
      escHtml(labels.addVocab) +
      "</button>"
    );
  }

  function statusHTML(): string {
    if (loading)
      return (
        '<p class="sub" role="status">' +
        escHtml(labels.lyricsLoading) +
        "</p>"
      );
    if (loadError)
      return (
        '<p class="form-error" role="alert">' +
        escHtml(labels.lyricsLoadFailed) +
        ' <button type="button" class="toolbtn" data-le-retry>' +
        escHtml(labels.retry) +
        "</button></p>"
      );
    if (exists && text.trim())
      return (
        '<p class="voice-status" role="status">' +
        escHtml(labels.existingLoaded) +
        " · " +
        lyricsTextLines(text).length +
        " " +
        escHtml(labels.lyrics) +
        "</p>"
      );
    return "";
  }

  function paint(): void {
    if (destroyed) return;
    container.innerHTML =
      '<div class="lyrics-editor">' +
      '<div data-le-status>' +
      statusHTML() +
      "</div>" +
      "<label>" +
      escHtml(labels.lyrics) +
      '<textarea class="lyrics-editor-text" data-le-text rows="' +
      (opts.compact ? 6 : 10) +
      '" maxlength="6000" placeholder="' +
      escHtml(labels.placeholder) +
      '" aria-label="' +
      escHtml(labels.lyrics) +
      '"' +
      (locked() ? " readonly" : "") +
      ">" +
      escHtml(text) +
      "</textarea></label>" +
      '<div class="lyrics-actions">' +
      '<button type="button" class="btn light" data-le-regenerate>' +
      escHtml(labels.regenerate) +
      "</button>" +
      '<span class="lyrics-editor-lang" role="group" aria-label="' +
      escHtml(labels.editorLang) +
      '">' +
      LYRICS_LANGS.map(
        (l) =>
          '<button type="button" class="toggle" data-le-lang="' +
          l +
          '" aria-pressed="' +
          String(langTab === l) +
          '">' +
          (l === "zh" ? "中文" : l.toUpperCase()) +
          "</button>",
      ).join("") +
      "</span></div>" +
      (opts.compact
        ? '<details class="lyrics-editor-details"><summary>' +
          escHtml(labels.editorDetails) +
          '</summary><div data-le-rows>' +
          rowsHTML() +
          "</div></details>"
        : '<div data-le-rows>' + rowsHTML() + "</div>") +
      '<p class="form-error" data-le-error role="alert" hidden></p>' +
      '<p class="sub" data-le-busy role="status" hidden>' +
      escHtml(labels.annotating) +
      "</p>" +
      '<div class="lyrics-regen-progress" data-le-progress hidden>' +
      '<progress max="100" value="0" aria-label="' +
      escHtml(labels.regenerate) +
      '"></progress>' +
      '<span class="sub" data-le-progress-label role="status"></span>' +
      '<button type="button" class="btn light" data-le-regen-cancel>' +
      escHtml(labels.regenCancel) +
      "</button></div>" +
      '<div class="lyrics-actions">' +
      '<button type="button" class="btn primary" data-le-save>' +
      escHtml(exists ? labels.saveLyrics : labels.addLyrics) +
      "</button>" +
      (exists && opts.showDelete !== false
        ? '<button type="button" class="btn light" data-le-delete>' +
          escHtml(labels.deleteLyrics) +
          "</button>"
        : "") +
      (opts.onCancel
        ? '<button type="button" class="btn light" data-le-cancel>' +
          escHtml(labels.cancel) +
          "</button>"
        : "") +
      "</div></div>";
    bind();
  }

  /* Repaint only the status line + rows + action buttons: the
   * textarea (focus, cursor, scroll) is never touched after the
   * first paint except when adopting the saved text before the
   * admin has typed anything. */
  function paintStatus(): void {
    const box = container.querySelector("[data-le-status]");
    if (box) {
      box.innerHTML = statusHTML();
      bindRetry();
    }
    const regenCancel = container.querySelector<HTMLButtonElement>(
      "[data-le-regen-cancel]",
    );
    if (regenCancel)
      regenCancel.addEventListener("click", () => {
        if (annotateSignal) annotateSignal.cancelled = true;
        regenCancel.disabled = true;
      });
    const saveBtn =
      container.querySelector<HTMLButtonElement>("[data-le-save]");
    if (saveBtn && !busy)
      saveBtn.textContent = exists
        ? labels.saveLyrics
        : labels.addLyrics;
    const textEl =
      container.querySelector<HTMLTextAreaElement>("[data-le-text]");
    if (textEl) textEl.readOnly = locked();
  }

  function paintRows(): void {
    const rows = container.querySelector("[data-le-rows]");
    if (!rows) return;
    rows.innerHTML = rowsHTML();
    bindRows();
  }

  function showError(message: string): void {
    const err = container.querySelector<HTMLElement>("[data-le-error]");
    if (!err) return;
    err.textContent = message || "";
    err.hidden = !message;
  }

  function setBusy(on: boolean): void {
    busy = on;
    if (!on) lastProgress = null;
    const note = container.querySelector<HTMLElement>("[data-le-busy]");
    if (note) note.hidden = !on;
    paintProgress();
    container
      .querySelectorAll<HTMLButtonElement>(
        "[data-le-save],[data-le-delete],[data-le-regenerate]",
      )
      .forEach((btn) => {
        btn.disabled = on;
      });
  }

  function collect(): void {
    const textEl =
      container.querySelector<HTMLTextAreaElement>("[data-le-text]");
    if (textEl) text = textEl.value;
    const rows = container.querySelectorAll("[data-le-line]");
    if (rows.length) {
      const lines: LyricsLine[] = [];
      rows.forEach((row) => {
        const el = row as HTMLElement;
        const get = (sel: string) => {
          const field = row.querySelector<
            HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
          >(sel);
          return field ? field.value : "";
        };
        lines.push({
          chars: el.dataset.leChars || "",
          jyut: get("[data-le-jyut]").trim(),
          translation: get("[data-le-trans]").trim(),
          note: get("[data-le-note]").trim(),
          noteRegion: get("[data-le-region]") || "",
          confidence: el.dataset.leConfidence
            ? Number(el.dataset.leConfidence)
            : undefined,
          lowConfidence: el.dataset.leLow === "1",
          path:
            el.dataset.leEdited === "1"
              ? "MANUAL"
              : el.dataset.lePath || undefined,
          model: el.dataset.leModel || undefined,
          elapsedMs: el.dataset.leElapsed
            ? Number(el.dataset.leElapsed)
            : undefined,
          downloadedBytes: el.dataset.leDownloaded
            ? Number(el.dataset.leDownloaded)
            : undefined,
          edited: el.dataset.leEdited === "1",
        });
      });
      const ann = annotations[langTab] ?? { lines: [], vocab: [] };
      ann.lines = lines;
      annotations[langTab] = ann;
    }
    const vocabRows = container.querySelectorAll("[data-le-vocab]");
    if (vocabRows.length || container.querySelector("[data-le-vocab-list]")) {
      const vocab: LyricsVocab[] = [];
      vocabRows.forEach((row) => {
        const get = (sel: string) => {
          const field = row.querySelector<
            HTMLInputElement | HTMLSelectElement
          >(sel);
          return field ? field.value.trim() : "";
        };
        const chars = get("[data-le-vocab-chars]");
        if (!chars) return;
        vocab.push({
          chars,
          jyut: get("[data-le-vocab-jyut]"),
          meaning: get("[data-le-vocab-meaning]"),
          region: get("[data-le-vocab-region]") || "",
        });
      });
      const ann = annotations[langTab] ?? { lines: [], vocab: [] };
      ann.vocab = vocab.slice(0, 24);
      annotations[langTab] = ann;
    }
  }

  function bindRetry(): void {
    const retry =
      container.querySelector<HTMLButtonElement>("[data-le-retry]");
    if (retry)
      retry.addEventListener("click", () => {
        loadError = false;
        loading = true;
        paintStatus();
        startLoad();
      });
  }

  function bindRows(): void {
    container
      .querySelectorAll(
        "[data-le-line] input,[data-le-line] textarea," +
          "[data-le-line] select,[data-le-vocab] input," +
          "[data-le-vocab] select",
      )
      .forEach((field) => {
        field.addEventListener("input", () => {
          dirty = true;
          const row = (field as HTMLElement).closest(
            "[data-le-line]",
          ) as HTMLElement | null;
          if (row) row.dataset.leEdited = "1";
          collect();
          notifyDraft();
        });
        field.addEventListener("change", collect);
      });
    const addBtn =
      container.querySelector<HTMLButtonElement>("[data-le-vocab-add]");
    if (addBtn)
      addBtn.addEventListener("click", () => {
        collect();
        const ann = annotations[langTab] ?? { lines: [], vocab: [] };
        ann.vocab = [
          ...(ann.vocab ?? []),
          { chars: "", jyut: "", meaning: "", region: "" },
        ].slice(0, 24);
        annotations[langTab] = ann;
        dirty = true;
        notifyDraft();
        paintRows();
      });
    container
      .querySelectorAll<HTMLButtonElement>("[data-le-vocab-remove]")
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          const row = btn.closest("[data-le-vocab]");
          if (row) row.remove();
          markDirty();
          paintRows();
        });
      });
  }

  function bind(): void {
    const textEl =
      container.querySelector<HTMLTextAreaElement>("[data-le-text]");
    if (textEl)
      textEl.addEventListener("input", () => {
        markDirty();
        /* Rows follow the text, debounced: rebuilding every
         * fieldset on each keystroke is what made typing crawl. */
        if (rowsTimer) clearTimeout(rowsTimer);
        rowsTimer = setTimeout(() => {
          if (!destroyed) paintRows();
        }, 300);
      });
    container
      .querySelectorAll<HTMLButtonElement>("[data-le-lang]")
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          collect();
          langTab = btn.dataset.leLang as LyricsLang;
          container
            .querySelectorAll<HTMLButtonElement>("[data-le-lang]")
            .forEach((other) =>
              other.setAttribute(
                "aria-pressed",
                String(other.dataset.leLang === langTab),
              ),
            );
          paintRows();
        });
      });
    const regen = container.querySelector<HTMLButtonElement>(
      "[data-le-regenerate]",
    );
    if (regen)
      regen.addEventListener("click", () => {
        collect();
        const current = text.trim();
        if (!current) {
          showError(labels.emptyText);
          return;
        }
        setBusy(true);
        showError("");
        const startedAt = Date.now();
        const lineCount = lyricsTextLines(current).length;
        emit("regeneration started", "info",
          "LYRICS_REGEN_STARTED", "lines=" + lineCount);
        runAnnotate(current)
          .then((generated) => {
            if (destroyed) return;
            const failures = lastProgress?.failures ?? 0;
            annotations = mergeAnnotationsForSave({
              text: current,
              originalText: "", // force regeneration path
              current: annotations,
              generated,
            });
            dirty = true;
            notifyDraft();
            paintRows();
            emit("regeneration finished",
              failures ? "warn" : "info",
              failures ? "LYRICS_REGEN_PARTIAL" : "LYRICS_REGEN_FINISHED",
              "lines=" + lineCount + " failures=" + failures +
                " duration_ms=" + (Date.now() - startedAt));
            deps.toast(
              failures
                ? labels.regenPartial(failures)
                : labels.regenerated,
            );
          })
          .catch((e: unknown) => {
            /* Cancelled or failed: existing annotations and
               typing stay exactly as they were — the editor is
               never left empty or blocked. */
            if (isCancelled(e)) {
              emit("regeneration cancelled", "warn",
                "LYRICS_REGEN_CANCELLED",
                "lines=" + lineCount +
                  " duration_ms=" + (Date.now() - startedAt));
              if (!destroyed) showError(labels.regenCancelled);
              return;
            }
            emit("regeneration failed", "error",
              "LYRICS_REGEN_FAILED",
              "lines=" + lineCount + " error=" +
                String(e instanceof Error ? e.message : e).slice(0, 300));
            if (!destroyed)
              showError(
                e instanceof Error ? e.message : labels.lyricsLoadFailed,
              );
          })
          .finally(() => {
            if (!destroyed) setBusy(false);
          });
      });
    const saveBtn =
      container.querySelector<HTMLButtonElement>("[data-le-save]");
    if (saveBtn)
      saveBtn.addEventListener("click", () => {
        collect();
        const current = text.trim();
        if (!current) {
          showError(labels.emptyText);
          return;
        }
        if (locked()) return;
        showError("");
        setBusy(true);
        const saveStartedAt = Date.now();
        const saveLines = lyricsTextLines(current).length;
        runAnnotate(current)
          .then((generated) =>
            deps.save({
              ...song,
              text: current,
              annotations: mergeAnnotationsForSave({
                text: current,
                originalText,
                current: annotations,
                generated,
              }),
            }),
          )
          .then((res) => {
            emit("save succeeded", "info", "LYRICS_SAVE_SUCCEEDED",
              "lines=" + saveLines +
                " annotated=" + String(res?.annotated !== false) +
                " duration_ms=" + (Date.now() - saveStartedAt));
            dirty = false;
            exists = true;
            originalText = current;
            notifyDraft();
            deps.toast(
              res && res.annotated === false
                ? labels.savedIncomplete
                : labels.saved,
            );
            if (opts.onSaved) opts.onSaved();
          })
          .catch((e: unknown) => {
            if (isCancelled(e)) {
              emit("save cancelled", "warn", "LYRICS_SAVE_CANCELLED",
                "lines=" + saveLines);
              if (!destroyed) showError(labels.regenCancelled);
              return;
            }
            emit("save failed", "error", "LYRICS_SAVE_FAILED",
              "lines=" + saveLines + " error=" +
                String(e instanceof Error ? e.message : e).slice(0, 300));
            if (!destroyed)
              showError(
                e instanceof Error ? e.message : labels.lyricsLoadFailed,
              );
          })
          .finally(() => {
            if (!destroyed) {
              setBusy(false);
              paintStatus();
            }
          });
      });
    const delBtn =
      container.querySelector<HTMLButtonElement>("[data-le-delete]");
    if (delBtn)
      delBtn.addEventListener("click", () => {
        if (!delBtn.dataset.confirming) {
          delBtn.dataset.confirming = "1";
          delBtn.textContent = labels.confirmDelete;
          setTimeout(() => {
            if (delBtn.isConnected) {
              delBtn.dataset.confirming = "";
              delBtn.textContent = labels.deleteLyrics;
            }
          }, 3500);
          return;
        }
        setBusy(true);
        deps
          .remove(song.videoId)
          .then(() => {
            dirty = false;
            exists = false;
            notifyDraft();
            deps.toast(labels.deleted);
            if (opts.onDeleted) opts.onDeleted();
            else if (opts.onSaved) opts.onSaved();
          })
          .catch((e: unknown) => {
            if (!destroyed)
              showError(
                e instanceof Error ? e.message : labels.lyricsLoadFailed,
              );
          })
          .finally(() => {
            if (!destroyed) setBusy(false);
          });
      });
    const cancelBtn =
      container.querySelector<HTMLButtonElement>("[data-le-cancel]");
    if (cancelBtn)
      cancelBtn.addEventListener("click", () => {
        collect();
        if (opts.onCancel) opts.onCancel();
      });
    bindRetry();
    bindRows();
  }

  function adopt(result: LyricsEditorLoadResult): void {
    loading = false;
    if (dirty) {
      /* Unsaved typing wins over a late server answer; only the
       * existence flag (save vs add, delete button) is updated. */
      exists = result.exists || exists;
      paintStatus();
      return;
    }
    if (result.exists && result.text.trim()) {
      exists = true;
      text = result.text;
      originalText = result.text;
      annotations = result.annotations ?? {};
      loadError = false;
    } else if (result.deleted) {
      /* Deleted on the server: the bundled/display seed must not
       * resurrect the lyrics in the form. */
      exists = false;
      text = "";
      originalText = "";
      annotations = {};
      loadError = false;
    } else if (seedKnown) {
      /* Server has no row yet (e.g. shared copy) but lyrics are
       * displayed from the bundled snapshot: keep them in the
       * form so saving stores exactly what is shown. */
      exists = true;
      loadError = false;
    } else {
      exists = false;
      text = "";
      originalText = "";
      annotations = {};
      loadError = false;
    }
    /* Adopt into the painted form without a full repaint when the
     * text is unchanged; otherwise update the textarea value
     * (the admin has not typed, so no cursor to preserve). */
    const textEl =
      container.querySelector<HTMLTextAreaElement>("[data-le-text]");
    if (textEl && textEl.value !== text) textEl.value = text;
    paintStatus();
    paintRows();
    /* Delete button appears/disappears with existence: repaint
     * the action row only via a full paint when it changed and
     * the form is not being typed in. */
    const hasDelete = !!container.querySelector("[data-le-delete]");
    const wantDelete = exists && opts.showDelete !== false;
    if (hasDelete !== wantDelete && !dirty) paint();
  }

  function startLoad(): void {
    const timeout = new Promise<never>((_resolve, reject) => {
      setTimeout(() => reject(new Error("lyrics load timed out")), 15000);
    });
    Promise.race([deps.load(song), timeout])
      .then((result) => {
        if (!destroyed) adopt(result);
      })
      .catch(() => {
        if (destroyed) return;
        loading = false;
        if (dirty || seedKnown) {
          /* The seed/typing stays editable; saving still works. */
          loadError = false;
          paintStatus();
          return;
        }
        if (exists) {
          /* Known to have lyrics but they could not be loaded:
           * say so with a retry, never an empty add form. */
          loadError = true;
          paintStatus();
          return;
        }
        loadError = false;
        paintStatus();
      });
  }

  paint();
  emit("editor opened", "info", "LYRICS_EDITOR_OPENED",
    "known_exists=" + String(exists));
  startLoad();

  return {
    videoId: song.videoId,
    isDirty: () => dirty,
    destroy: () => {
      destroyed = true;
      if (rowsTimer) clearTimeout(rowsTimer);
    },
  };
}
