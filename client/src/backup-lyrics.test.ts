/* Lyrics backup round-trip (Lam, 2027-01-01: "Back up des
 * lyrics avec transcriptions, traductions, notes"): the
 * selective backup's lyrics section must carry, per song, the
 * original lyrics, the jyutping transcription, the EN/FR/中文
 * translations, the teacher's notes (with Canton/Hong Kong
 * region), the associated vocabulary, the song identification
 * metadata and the admin's manual edits — and restoring it
 * (merge and replace) must re-import all of it without loss.
 * This runs the real export/import actions against a real
 * SQLite database built from the app's migrations.
 * Run: bun test client/src/backup-lyrics.test.ts */
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Actions } from "../../server/src/actions";

const root = join(import.meta.dir, "..", "..");
const TOKEN = "test-admin-session-token";
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

const ANNOTATIONS = {
  en: {
    lines: [
      {
        chars: "遺憾在半路怎麼收尾？",
        jyut: "wai⁴ ham⁶ zoi⁶ bun³ lou⁶ zam² mo¹ sau¹ mei⁵",
        translation: "Regret halfway — how does it end?",
        note: "收尾: to wrap up, colloquial in Hong Kong speech.",
        noteRegion: "hk",
        path: "MANUAL",
        edited: true,
        confidence: 0.97,
        model: "manual edit by admin",
      },
      {
        chars: "因我未老",
        jyut: "jan¹ ngo⁵ mei⁶ lou⁵",
        translation: "Because I am not old yet",
        note: "未 + verb = not yet.",
        noteRegion: "both",
        path: "TRANSLATION_MEMORY",
        edited: false,
      },
    ],
    vocab: [
      { chars: "遺憾", jyut: "wai⁴ ham⁶", meaning: "regret", region: "both" },
      { chars: "收尾", jyut: "sau¹ mei⁵", meaning: "to wrap up", region: "hk" },
    ],
  },
  fr: {
    lines: [
      {
        chars: "遺憾在半路怎麼收尾？",
        jyut: "wai⁴ ham⁶ zoi⁶ bun³ lou⁶ zam² mo¹ sau¹ mei⁵",
        translation: "Un regret à mi-chemin — comment ça se termine ?",
        note: "收尾 : conclure, familier à Hong Kong.",
        noteRegion: "hk",
        path: "MANUAL",
        edited: true,
      },
    ],
    vocab: [
      { chars: "遺憾", jyut: "wai⁴ ham⁶", meaning: "regret", region: "both" },
    ],
  },
  zh: {
    lines: [
      {
        chars: "遺憾在半路怎麼收尾？",
        jyut: "wai⁴ ham⁶ zoi⁶ bun³ lou⁶ zam² mo¹ sau¹ mei⁵",
        translation: "半路嘅遺憾點收尾",
        note: "收尾係香港口語。",
        noteRegion: "hk",
        path: "MANUAL",
        edited: true,
      },
    ],
    vocab: [
      { chars: "遺憾", jyut: "wai⁴ ham⁶", meaning: "遺憾；可惜", region: "both" },
    ],
  },
};

const SONG = {
  videoId: "abc123XYZ-_",
  title: "未老",
  artist: "測試歌手",
  text: "遺憾在半路怎麼收尾？\n因我未老",
};

function freshDb() {
  const sqlite = new Database(":memory:");
  const migrations = readdirSync(join(root, "drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    const sql = readFileSync(join(root, "drizzle", file), "utf8").replace(
      /-->\s*statement-breakpoint/g,
      "",
    );
    sqlite.exec(sql);
  }
  const now = Date.now();
  sqlite
    .prepare(
      `INSERT INTO admin_account
       (id, username, password_hash, is_default, email,
        session_token_hash, session_expires_at, failed_attempts,
        created_at, updated_at)
       VALUES (1, 'admin', 'pbkdf2$test', 0, '', ?, ?, 0, ?, ?)`,
    )
    .run(sha256(TOKEN), now + 3600_000, now, now);
  const db = drizzle(sqlite);
  const ctx = {
    viewer: null,
    db: () => db,
    blobs: {
      put: async () => {},
      getUrl: async (key: string) => `/api/blobs/${key}`,
    },
    inference: {
      complete: async () => {
        throw new Error("no inference in tests");
      },
    },
  };
  return { sqlite, ctx: ctx as never };
}

function seedSong(sqlite: Database, song = SONG, annotations = ANNOTATIONS) {
  const now = Date.now();
  sqlite
    .prepare(
      `INSERT INTO song_lyrics
       (video_id, title, artist, lyrics_text, annotation_json,
        created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      song.videoId,
      song.title,
      song.artist,
      song.text,
      JSON.stringify(annotations),
      now,
      now,
    );
}

const sections = {
  lessons: false,
  vocabulary: false,
  playlist: false,
  lyrics: true,
  extra: false,
  users: false,
};

async function exportLyrics(ctx: never) {
  const res = await (Actions.adminExportBackup as never as {
    handler: (c: never, a: unknown) => Promise<{
      backup: { content: { lyrics: Record<string, unknown>[] } };
      counts: { lyrics: number };
    }>;
  }).handler(ctx, { authToken: TOKEN, sections });
  return res;
}

async function importLyrics(
  ctx: never,
  mode: "merge" | "replace",
  backup: unknown,
) {
  return (Actions.adminImportBackup as never as {
    handler: (
      c: never,
      a: unknown,
    ) => Promise<{ counts: { lyrics: number }; warnings: string[] }>;
  }).handler(ctx, { authToken: TOKEN, mode, sections, backup });
}

function readSong(sqlite: Database, videoId: string) {
  return sqlite
    .prepare(
      `SELECT video_id, title, artist, lyrics_text, annotation_json
       FROM song_lyrics WHERE video_id = ?`,
    )
    .get(videoId) as {
    video_id: string;
    title: string;
    artist: string;
    lyrics_text: string;
    annotation_json: string;
  } | null;
}

describe("lyrics backup export → restore round-trip", () => {
  test("export carries lyrics, jyutping, EN/FR/中文, notes, vocab, metadata, manual edits", async () => {
    const { sqlite, ctx } = freshDb();
    seedSong(sqlite);
    const { backup, counts } = await exportLyrics(ctx);
    expect(counts.lyrics).toBe(1);
    expect(backup.content.lyrics).toHaveLength(1);
    const song = backup.content.lyrics[0] as {
      videoId: string;
      title: string;
      artist: string;
      text: string;
      annotations: typeof ANNOTATIONS;
      createdAt: string;
      updatedAt: string;
    };
    expect(song.videoId).toBe(SONG.videoId);
    expect(song.title).toBe(SONG.title);
    expect(song.artist).toBe(SONG.artist);
    expect(song.text).toBe(SONG.text);
    expect(song.annotations).toEqual(ANNOTATIONS);
    expect(song.annotations.en.lines[0]?.jyut).toContain("wai⁴ ham⁶");
    expect(song.annotations.fr.lines[0]?.translation).toContain("mi-chemin");
    expect(song.annotations.zh.lines[0]?.note).toContain("香港口語");
    expect(song.annotations.en.lines[0]?.path).toBe("MANUAL");
    expect(song.annotations.en.lines[0]?.edited).toBe(true);
    expect(song.annotations.en.vocab).toHaveLength(2);
    expect(song.createdAt).toBeTruthy();
    expect(song.updatedAt).toBeTruthy();
  });

  test("merge restore into a fresh copy loses nothing and keeps other songs", async () => {
    const source = freshDb();
    seedSong(source.sqlite);
    const { backup } = await exportLyrics(source.ctx);

    const target = freshDb();
    seedSong(
      target.sqlite,
      { videoId: "otherSong01", title: "另一首", artist: "歌手", text: "另一首歌詞" },
      { en: { lines: [], vocab: [] } } as never,
    );
    const res = await importLyrics(target.ctx, "merge", backup);
    expect(res.counts.lyrics).toBe(1);

    const restored = readSong(target.sqlite, SONG.videoId);
    expect(restored?.title).toBe(SONG.title);
    expect(restored?.artist).toBe(SONG.artist);
    expect(restored?.lyrics_text).toBe(SONG.text);
    expect(JSON.parse(restored?.annotation_json ?? "{}")).toEqual(ANNOTATIONS);
    // Merge keeps what was already there.
    expect(readSong(target.sqlite, "otherSong01")).not.toBeNull();
  });

  test("replace restore re-imports everything and drops absent songs", async () => {
    const source = freshDb();
    seedSong(source.sqlite);
    const { backup } = await exportLyrics(source.ctx);

    const target = freshDb();
    seedSong(
      target.sqlite,
      { videoId: "staleSong01", title: "舊歌", artist: "歌手", text: "舊歌詞內容" },
      { en: { lines: [], vocab: [] } } as never,
    );
    // A stale copy of the same song with empty annotations must
    // be fully overwritten by the backup's transcription/notes.
    seedSong(target.sqlite, SONG, { en: { lines: [], vocab: [] } } as never);

    const res = await importLyrics(target.ctx, "replace", backup);
    expect(res.counts.lyrics).toBe(1);
    expect(readSong(target.sqlite, "staleSong01")).toBeNull();
    const restored = readSong(target.sqlite, SONG.videoId);
    expect(restored?.lyrics_text).toBe(SONG.text);
    expect(JSON.parse(restored?.annotation_json ?? "{}")).toEqual(ANNOTATIONS);
  });

  test("replace restore with no lyrics in the file keeps stored lyrics (anti-wipe)", async () => {
    const target = freshDb();
    seedSong(target.sqlite);
    const res = await importLyrics(target.ctx, "replace", {
      format: "my-cantonese-materials-backup",
      version: 1,
      content: { lyrics: [] },
    });
    expect(res.counts.lyrics).toBe(0);
    expect(res.warnings.join(" ")).toContain("kept instead of being replaced");
    const kept = readSong(target.sqlite, SONG.videoId);
    expect(kept?.lyrics_text).toBe(SONG.text);
    expect(JSON.parse(kept?.annotation_json ?? "{}")).toEqual(ANNOTATIONS);
  });

  test("deletion tombstones travel with the backup and are reproduced", async () => {
    const source = freshDb();
    seedSong(source.sqlite);
    const now = Date.now();
    source.sqlite
      .prepare(
        `INSERT INTO song_lyrics
         (video_id, title, artist, lyrics_text, annotation_json,
          created_at, updated_at)
         VALUES ('deletedSong1', '', '', '', '{}', ?, ?)`,
      )
      .run(now, now);
    const { backup } = await exportLyrics(source.ctx);
    expect(
      (backup.content as { deletedLyrics?: string[] }).deletedLyrics,
    ).toEqual(["deletedSong1"]);

    const target = freshDb();
    await importLyrics(target.ctx, "merge", backup);
    const tombstone = readSong(target.sqlite, "deletedSong1");
    expect(tombstone).not.toBeNull();
    expect(tombstone?.lyrics_text).toBe("");
    expect(readSong(target.sqlite, SONG.videoId)?.lyrics_text).toBe(SONG.text);
  });
});
