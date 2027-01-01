// Thematic illustrations for the Culture tab, generated the same
// way as the vocabulary ones (Lam, 2027-01-01): soft pastel scenes
// with human characters, one scene per culture theme rather than
// one image per note, plus a sober masculine version of every
// scene (slate / steel blue / teal, male characters). Four 3x2
// contact sheets were generated and cropped to 640x456 WebP, like
// assets/vocab/*.webp. Each note is matched to a theme from its
// title, text and sub-theme when the card is built; thumbnails are
// lazy-loaded, so the tab stays light.
import yumchaImg from "./assets/culture/yumcha.webp";
import streetfoodImg from "./assets/culture/streetfood.webp";
import soupImg from "./assets/culture/soup.webp";
import transportImg from "./assets/culture/transport.webp";
import oldstreetsImg from "./assets/culture/oldstreets.webp";
import estateImg from "./assets/culture/estate.webp";
import festivalImg from "./assets/culture/festival.webp";
import lionImg from "./assets/culture/lion.webp";
import stageImg from "./assets/culture/stage.webp";
import harbourImg from "./assets/culture/harbour.webp";
import weatherImg from "./assets/culture/weather.webp";
import languageImg from "./assets/culture/language.webp";

import yumchaSoberImg from "./assets/culture-sober/yumcha.webp";
import streetfoodSoberImg from "./assets/culture-sober/streetfood.webp";
import soupSoberImg from "./assets/culture-sober/soup.webp";
import transportSoberImg from "./assets/culture-sober/transport.webp";
import oldstreetsSoberImg from "./assets/culture-sober/oldstreets.webp";
import estateSoberImg from "./assets/culture-sober/estate.webp";
import festivalSoberImg from "./assets/culture-sober/festival.webp";
import lionSoberImg from "./assets/culture-sober/lion.webp";
import stageSoberImg from "./assets/culture-sober/stage.webp";
import harbourSoberImg from "./assets/culture-sober/harbour.webp";
import weatherSoberImg from "./assets/culture-sober/weather.webp";
import languageSoberImg from "./assets/culture-sober/language.webp";

export const CULTURE_THEMES = [
  "yumcha", "streetfood", "soup", "transport", "oldstreets", "estate",
  "festival", "lion", "stage", "harbour", "weather", "language",
] as const;
export type CultureTheme = (typeof CULTURE_THEMES)[number];

export const CULTURE_THEME_IMAGES: Record<CultureTheme, string> = {
  yumcha: yumchaImg,
  streetfood: streetfoodImg,
  soup: soupImg,
  transport: transportImg,
  oldstreets: oldstreetsImg,
  estate: estateImg,
  festival: festivalImg,
  lion: lionImg,
  stage: stageImg,
  harbour: harbourImg,
  weather: weatherImg,
  language: languageImg,
};

/* Sober masculine versions of the same twelve scenes, shown when a
   masculine theme (light or dark) is active. */
export const CULTURE_THEME_IMAGES_SOBER: Record<CultureTheme, string> = {
  yumcha: yumchaSoberImg,
  streetfood: streetfoodSoberImg,
  soup: soupSoberImg,
  transport: transportSoberImg,
  oldstreets: oldstreetsSoberImg,
  estate: estateSoberImg,
  festival: festivalSoberImg,
  lion: lionSoberImg,
  stage: stageSoberImg,
  harbour: harbourSoberImg,
  weather: weatherSoberImg,
  language: languageSoberImg,
};

/* Hero of the Culture tab: the flower-fair scene (festival). */
export const CULTURE_HERO_IMAGE = festivalImg;
export const CULTURE_HERO_SOBER_IMAGE = festivalSoberImg;

// English keywords per theme (matched as whole words / phrases,
// like the vocabulary classifier in vocab-images.ts).
const KEYWORDS: Record<CultureTheme, string[]> = {
  yumcha: [
    "yum cha", "dim sum", "morning tea", "teahouse", "tea house",
    "one pot", "two pieces", "har gow", "siu mai", "cheung fun",
    "rice roll", "inviting them out", "let's yum cha",
  ],
  streetfood: [
    "cha chaan teng", "street food", "street snack", "street snacks",
    "fish ball", "fish balls", "egg waffle", "egg waffles",
    "pineapple bun", "milk tea", "dai pai dong", "cooked-food stall",
    "snack", "snacks", "mong kok", "restaurant", "ordering dishes",
    "wonton noodle", "wonton noodles", "barbecue stall", "stinky tofu",
  ],
  soup: [
    "slow soup", "herbal tea", "cooling tea", "soup is medicine",
    "being ill", "feeling ill", "sick", "doctor", "overheated",
    "damp-heat", "congee", "restorative soup", "balance",
  ],
  transport: [
    "tram", "trams", "ding ding", "ferry", "star ferry", "bus",
    "minibus", "taxi", "transport", "getting around", "travelling",
    "traveling", "octopus card", "mtr", "double-decker",
  ],
  oldstreets: [
    "arcade", "arcades", "old saikwan", "saikwan", "old quarter",
    "old streets", "old district", "old districts", "heritage",
    "ancestral hall", "ancestral halls", "mansions", "renewal",
    "revitalisation", "revitalization", "tong lau", "tenement",
    "shophouse", "covered walkway", "pavement under",
    "shoppers stay dry",
  ],
  estate: [
    "estate", "estates", "public housing", "housing", "neighbourhood",
    "neighborhood", "wet market", "market", "shopping", "family and home",
    "moving house", "home appliances", "daily life", "groceries",
    "cooked-food stalls", "community life",
  ],
  festival: [
    "flower fair", "flower market", "lunar new year", "chinese new year", "bun festival", "bun mountains", "festival", "festivals",
    "lantern", "lanterns", "peach blossom", "kumquat", "narcissus",
    "birthday", "gift", "gifts", "lucky", "dates", "cheung chau",
  ],
  lion: [
    "lion dance", "lion wakes", "the lion", "lion", "dragon boat",
    "dragon boats", "plucking the greens", "plucks the greens",
    "drums", "celebration", "celebrate",
  ],
  stage: [
    "cantonese opera", "opera", "cantopop", "concert", "coliseum",
    "red arena", "cinema", "film", "movie", "stage", "singer",
    "xiqu", "television",
  ],
  harbour: [
    "harbour", "harbor", "skyline", "sightseeing", "victoria harbour",
    "the peak", "macau", "macao", "island", "promenade", "canton tower",
    "pearl river", "abroad", "travel", "hiking",
  ],
  weather: [
    "typhoon", "typhoon signals", "weather", "humid", "humidity",
    "walls that sweat", "walls sweat", "condensation",
    "signal 8", "storm", "signal numbers",
  ],
  language: [
    "one language", "two cities", "cantonese sounds", "language",
    "chatting", "chat", "invitation", "invitations", "meeting people",
    "keeping in touch", "phoning", "phone", "school", "names",
    "local usage", "greetings", "culture itself", "work and salary",
    "job interview",
  ],
};

// Cantonese-character keywords per theme (substring match), so
// admin notes written in Chinese classify too.
const CHAR_KEYWORDS: Record<CultureTheme, string[]> = {
  yumcha: ["飲茶", "早茶", "點心", "一盅兩件", "腸粉", "蝦餃", "燒賣", "茶樓"],
  streetfood: ["茶餐廳", "大排檔", "魚蛋", "雞蛋仔", "菠蘿包", "奶茶", "雲吞麵", "街頭小食", "車仔麵"],
  soup: ["老火湯", "涼茶", "湯", "粥", "上火", "濕熱", "病"],
  transport: ["電車", "叮叮", "天星小輪", "渡輪", "巴士", "小巴", "的士", "八達通", "地鐵"],
  oldstreets: ["騎樓", "西關", "唐樓", "舊區", "活化", "祠堂"],
  estate: ["屋邨", "街市", "鄰居", "屋企", "買餸", "商場"],
  festival: ["花市", "迎春花市", "新年", "太平清醮", "平安包", "長洲", "燈籠", "桃花", "年宵"],
  lion: ["醒獅", "舞獅", "龍舟", "採青", "端午"],
  stage: ["粵劇", "戲曲", "紅館", "演唱會", "電影", "戲院"],
  harbour: ["維港", "海港", "山頂", "澳門", "廣州塔", "珠江", "天際線"],
  weather: ["打風", "風球", "颱風", "回南天", "潮濕", "天氣", "落雨"],
  language: ["廣東話", "傾偈", "得閒飲茶", "學校", "電話", "文化"],
};

// Tie-break order: the most specific scene wins (a lion dance at
// New Year is the lion, a bun festival is the festival, a ferry
// across the harbour is transport).
const THEME_ORDER: CultureTheme[] = [
  "lion", "festival", "stage", "yumcha", "streetfood", "soup",
  "weather", "transport", "oldstreets", "estate", "harbour", "language",
];

function keywordScore(text: string, keywords: string[]): number {
  let score = 0;
  for (const kw of keywords) {
    const pattern = new RegExp(
      `(^|[^a-z])${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`,
    );
    if (pattern.test(text)) score += kw.includes(" ") ? 3 : 2;
  }
  return score;
}

/** Theme scene for one culture note, from its title, text and
 *  sub-theme (the lesson theme). Falls back to the two-cities
 *  language scene, the shared-culture default. */
export function cultureThemeFor(item: {
  title?: string;
  text?: string;
  subTheme?: string;
}): CultureTheme {
  const haystack = [item.title ?? "", item.subTheme ?? "", item.text ?? ""]
    .join(" ")
    .toLowerCase();
  // Title and sub-theme name the subject; weight them double.
  const head = [item.title ?? "", item.subTheme ?? ""].join(" ").toLowerCase();
  let best: CultureTheme = "language";
  let bestScore = 0;
  for (const theme of THEME_ORDER) {
    let score =
      keywordScore(haystack, KEYWORDS[theme]) +
      keywordScore(head, KEYWORDS[theme]);
    for (const kw of CHAR_KEYWORDS[theme]) {
      if (haystack.includes(kw)) score += kw.length > 1 ? 3 : 1;
      if (head.includes(kw)) score += kw.length > 1 ? 3 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = theme;
    }
  }
  return best;
}
