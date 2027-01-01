/* Evaluation metrics for the lyrics translation pipeline
 * (Lam, 2026-12-31, Partie 1). No external dependency:
 * - chrF: character n-gram F-score (n = 1..6, beta = 2),
 *   whitespace removed, as in sacreBLEU's chrF.
 * - BLEU-4: word-level modified precision up to 4-grams with
 *   brevity penalty and epsilon smoothing for zero counts.
 * - terminology accuracy: share of course-vocabulary terms
 *   present in the source whose English gloss headword survives
 *   in the output.
 * - residue rate: share of lines still containing a CJK
 *   character in an EN/FR output (the blocking bug class). */

function ngramCounts(items: string[], n: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (let i = 0; i + n <= items.length; i++) {
    const gram = items.slice(i, i + n).join("\u0001");
    counts.set(gram, (counts.get(gram) || 0) + 1);
  }
  return counts;
}

function overlap(a: Map<string, number>, b: Map<string, number>): number {
  let total = 0;
  for (const [gram, count] of a) total += Math.min(count, b.get(gram) || 0);
  return total;
}

export function chrF(hypothesis: string, reference: string): number {
  const hyp = [...String(hypothesis || "").replace(/\s+/g, "")];
  const ref = [...String(reference || "").replace(/\s+/g, "")];
  if (!hyp.length || !ref.length) return 0;
  const beta2 = 4; // beta = 2
  let precisionSum = 0;
  let recallSum = 0;
  let orders = 0;
  for (let n = 1; n <= 6; n++) {
    const hypGrams = ngramCounts(hyp, n);
    const refGrams = ngramCounts(ref, n);
    const hypTotal = [...hypGrams.values()].reduce((s, c) => s + c, 0);
    const refTotal = [...refGrams.values()].reduce((s, c) => s + c, 0);
    if (!hypTotal || !refTotal) continue;
    const match = overlap(hypGrams, refGrams);
    precisionSum += match / hypTotal;
    recallSum += match / refTotal;
    orders++;
  }
  if (!orders) return 0;
  const precision = precisionSum / orders;
  const recall = recallSum / orders;
  if (!precision || !recall) return 0;
  return ((1 + beta2) * precision * recall) / (beta2 * precision + recall);
}

export function bleuTokens(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/([.,!?;:()"«»“”‘’])/g, " $1 ")
    .split(/\s+/)
    .filter(Boolean);
}

export function bleu4(hypothesis: string, reference: string): number {
  const hyp = bleuTokens(hypothesis);
  const ref = bleuTokens(reference);
  if (!hyp.length || !ref.length) return 0;
  let logSum = 0;
  for (let n = 1; n <= 4; n++) {
    const hypGrams = ngramCounts(hyp, n);
    const refGrams = ngramCounts(ref, n);
    const total = [...hypGrams.values()].reduce((s, c) => s + c, 0);
    const match = overlap(hypGrams, refGrams);
    // Epsilon smoothing so one missing 4-gram does not zero a
    // short lyrics line (documented deviation from raw BLEU).
    const precision = total ? (match + 0.01) / (total + 0.01) : 0.01;
    logSum += Math.log(precision) / 4;
  }
  const brevity = hyp.length >= ref.length
    ? 1
    : Math.exp(1 - ref.length / hyp.length);
  return brevity * Math.exp(logSum);
}

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

export function hasCjkResidue(text: string): boolean {
  return CJK_RE.test(String(text || ""));
}

export interface TerminologyResult {
  preserved: number;
  total: number;
  terms: { chars: string; gloss: string; preserved: boolean }[];
}

/** Course terms (chars -> English gloss) found in the source,
 * checked against the English output. A term counts as preserved
 * when a content word of its gloss appears in the output. */
export function terminology(
  source: string,
  outputEn: string,
  glossary: Map<string, string>,
): TerminologyResult {
  const cleanSource = String(source || "").replace(/\s+/g, "");
  const output = ` ${String(outputEn || "").toLowerCase()} `;
  const terms: TerminologyResult["terms"] = [];
  const seen = new Set<string>();
  for (const [chars, gloss] of glossary) {
    if (chars.length < 2 || seen.has(chars)) continue;
    if (!cleanSource.includes(chars)) continue;
    seen.add(chars);
    const glossWords = String(gloss || "")
      .toLowerCase()
      .replace(/[^a-zà-ÿ' -]/g, " ")
      .split(/[\s/-]+/)
      .filter((w) => w.length >= 3 && !["the", "and", "for", "with"].includes(w));
    const preserved = glossWords.some((w) => output.includes(w));
    terms.push({ chars, gloss, preserved });
  }
  return {
    preserved: terms.filter((t) => t.preserved).length,
    total: terms.length,
    terms,
  };
}
