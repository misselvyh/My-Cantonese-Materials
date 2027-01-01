/* Selective backup (Lam, 2027-01-01): Admin → Backup lets the
 * admin choose which sections to export (users/accounts incl.
 * progress, lessons, vocabulary, playlist, lyrics, settings &
 * cultural notes) and which to restore; unchosen sections are
 * omitted from the file and untouched by a restore. The dated
 * filename names the sections; the warning mentions personal
 * data / password hashes and that API keys are never exported.
 * Run: bun test client/src/backup-selective.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const legacy = read("client/src/legacy.ts");
const actions = read("server/src/actions.ts");
const app = read("client/src/App.tsx");
const SECTIONS = ["lessons", "vocabulary", "playlist", "lyrics", "extra", "users"];

describe("selective backup export", () => {
  test("export checkboxes for every section, all on by default", () => {
    expect(legacy).toContain("data-backup-export-section");
    expect(legacy).toContain('t("backupExportSections")');
    expect(legacy).toContain(
      "backupExportSections:{lessons:true,vocabulary:true,playlist:true,",
    );
    for (const key of ["backupExportSections", "backupNoSection"]) {
      expect(legacy.match(new RegExp(key + ":", "g"))?.length, key)
        .toBeGreaterThanOrEqual(3);
    }
  });

  test("at least one section required, client and server", () => {
    expect(legacy).toContain('errEl.textContent=t("backupNoSection")');
    expect(actions).toContain("Choose at least one section to back up.");
  });

  test("server exports only the chosen sections", () => {
    expect(actions).toContain("sections: backupSectionsSchema.default({");
    for (const gate of [
      "!sections.lessons ? []",
      "!sections.vocabulary ? []",
      "!sections.playlist ? []",
      "!sections.lyrics ? []",
      "sections.extra",
      "!sections.users ? []",
    ]) {
      expect(actions, gate).toContain(gate);
    }
    // Personal data is not even decrypted when users is unchosen.
    expect(actions).toContain("const includeUsers = sections.users &&");
    expect(actions).toContain("No API keys are ever exported");
    expect(app).toContain("adminExportBackup: (sections:");
  });

  test("client enrichment respects the choice; filename names sections", () => {
    expect(legacy).toContain("function buildBackupFile(serverBackup,chosen)");
    expect(legacy).toContain("if(chosen.lessons) backup.content.lessons=");
    expect(legacy).toContain("if(chosen.vocabulary) backup.content.vocabulary=");
    expect(legacy).toContain("var label=names.length===6?\"full\":names.join(\"+\");");
    expect(legacy).toContain(
      'link.download="my-cantonese-materials-backup-"+stamp+"-"+label+".json";',
    );
  });

  test("warning: personal data, password hashes, never API keys", () => {
    expect(legacy).toContain("personal information and password hashes");
    expect(legacy).toContain("API keys are never exported");
    expect(legacy).toContain("informations personnelles et des empreintes de mots de passe");
    expect(legacy).toContain("Les clés API ne sont jamais exportées");
  });
});

describe("selective restore (unchanged contract)", () => {
  test("restore checkboxes, merge/replace, sections passed through", () => {
    expect(legacy).toContain("data-backup-section=");
    expect(legacy).toContain('t("backupSections")');
    expect(legacy).toContain("services.adminImportBackup(adminState.backupMode,");
    expect(actions).toContain("sections: backupSectionsSchema.default({");
    for (const name of SECTIONS) {
      expect(actions).toContain(`args.sections.${name}`);
    }
  });
});
