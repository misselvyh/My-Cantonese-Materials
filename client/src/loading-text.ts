// Boot / loading / start-error texts: always entirely in the one
// selected interface language (EN / FR / 中文), never mixed.
// client/index.html carries the same three loading strings inline
// for the pre-JS boot placeholder; loading-text.test.ts keeps the
// two copies identical and single-language.
export type UiLang = "en" | "fr" | "zh";

export const LOADING_TEXT: Record<
  UiLang,
  { loading: string; startFailed: string; reload: string }
> = {
  en: {
    loading: "Loading your lessons…",
    startFailed: "The app could not start.",
    reload: "Reload",
  },
  fr: {
    loading: "Chargement de tes leçons…",
    startFailed: "L'app n'a pas pu démarrer.",
    reload: "Recharger",
  },
  zh: {
    loading: "載入你嘅課程緊…",
    startFailed: "應用程式無法啟動。",
    reload: "重新載入",
  },
};

export function pickUiLang(value: string | null | undefined): UiLang {
  return value === "fr" || value === "zh" ? value : "en";
}
