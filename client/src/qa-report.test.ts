/* QA report completeness (2027-01-01): 15 atomic tests, structured
 * bugs, synthesis counts consistent, reset confirmation wired.
 * Run: bun test client/src/qa-report.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { QA_BUGS, QA_SYNTHESIS, QA_TESTS, qaReportHTML } from "./qa-report";

describe("QA report 2027-01-01", () => {
  test("15 atomic tests, each fully specified", () => {
    expect(QA_TESTS.length).toBe(15);
    expect(QA_TESTS.map((t) => t.id)).toEqual(
      Array.from({ length: 15 }, (_, i) => "T" + String(i + 1).padStart(2, "0")),
    );
    for (const t of QA_TESTS) {
      for (const v of [t.module, t.action, t.data, t.expected, t.verification, t.observed])
        expect(v.trim().length).toBeGreaterThan(0);
    }
  });

  test("synthesis counts match the test results", () => {
    expect(QA_SYNTHESIS.executed).toBe(QA_TESTS.length);
    expect(QA_SYNTHESIS.passed).toBe(QA_TESTS.filter((t) => t.result === "Réussi").length);
    expect(QA_SYNTHESIS.partial).toBe(QA_TESTS.filter((t) => t.result === "Partiel").length);
    expect(QA_SYNTHESIS.failed).toBe(
      QA_TESTS.filter((t) => t.result.startsWith("Échoué")).length,
    );
    expect(QA_SYNTHESIS.risks.length).toBe(3);
  });

  test("bugs are structured WEB-001.. and severities add up", () => {
    expect(QA_BUGS.map((b) => b.id)).toEqual(
      QA_BUGS.map((_, i) => "WEB-" + String(i + 1).padStart(3, "0")),
    );
    for (const b of QA_BUGS)
      for (const v of [b.title, b.environment, b.prerequisites, b.steps, b.expected, b.observed, b.frequency, b.evidence, b.workaround])
        expect(v.trim().length).toBeGreaterThan(0);
    expect(QA_BUGS.filter((b) => b.severity === "Majeure").length).toBe(4);
    expect(QA_BUGS.filter((b) => b.severity === "Mineure").length).toBe(3);
  });

  test("rendered HTML carries the three requested parts, no secrets", () => {
    const html = qaReportHTML();
    expect(html).toContain("Partie 1 — Plan de test");
    expect(html).toContain("Partie 2 — Rapport d'erreurs");
    expect(html).toContain("Partie 3 — Synthèse");
    expect(html).toContain("WEB-001");
    expect(html).not.toContain("SQUQ");
    expect(html).not.toMatch(/[0-9a-f]{64}/);
  });

  test("WEB-001 fix kept (two-tap reset); QA report not displayed", () => {
    const legacy = readFileSync(new URL("./legacy.ts", import.meta.url), "utf8");
    expect(legacy).not.toContain('id="footer-qa"');
    expect(legacy).not.toContain("Rapport QA");
    expect(legacy).not.toContain("qaReportHTML");
    expect(legacy).toContain('resetBtn.dataset.confirming');
    expect(legacy).toContain('t("resetConfirm")');
  });
});
