// Offline translation dictionary (cc-cedict package, installed
// 2026-12-31): the package's complete CC-CEDICT data file is shipped
// as an app asset and fetched lazily the first time a tool or a
// lyrics annotation needs it, instead of being inlined into the
// main bundle (15 MB of JSON would slow every app start). Once
// fetched it stays in memory for the session, and the browser
// caches the asset, so later visits work offline too.
//
// The package's own entry point inlines the JSON, and its exports
// map does not expose the data file, hence the relative import of
// the installed package file as a file asset.
import cedictDataUrl from "../../node_modules/cc-cedict/data/dictionary.json" with { type: "file" };

type CedictRow = [string, string, string, string | string[], ...unknown[]];
interface CedictData {
  all: CedictRow[];
}

// With { type: "file" } the import is the asset URL string at
// runtime; TypeScript still types it as the JSON module.
const cedictAssetUrl = cedictDataUrl as unknown as string;

let loading: Promise<Record<string, string[]>> | null = null;

/** Drop the parsed index (~15 MB JSON, far more as JS objects)
 *  before the 1.4 GB NMT session loads on a phone: keeping both
 *  resident contributed to the 2027-01-02 tab crash during the
 *  NMT diagnostic. The next loadCedictIndex() refetches the
 *  asset (browser-cached) and reparses it. */
export function releaseCedictIndex(): void {
  loading = null;
}

/** Word (traditional or simplified) -> English definitions. */
export function loadCedictIndex(): Promise<Record<string, string[]>> {
  if (!loading) {
    loading = fetch(cedictAssetUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`dictionary ${res.status}`);
        return res.json() as Promise<CedictData>;
      })
      .then((data) => {
        const rows = data.all || [];
        const index: Record<string, string[]> = {};
        for (const row of rows) {
          if (!Array.isArray(row) || row.length < 4) continue;
          const [traditional, simplified, , english] = row;
          const defs = (Array.isArray(english) ? english : [english])
            .map((d) => String(d || "").trim())
            .filter(Boolean);
          if (!defs.length) continue;
          // First entry wins for a headword; later rows are other
          // readings of the same word.
          if (traditional && !index[traditional]) index[traditional] = defs;
          if (simplified && !index[simplified]) index[simplified] = defs;
        }
        return index;
      })
      .catch((err) => {
        loading = null;
        throw err;
      });
  }
  return loading;
}
