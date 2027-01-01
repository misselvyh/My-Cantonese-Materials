// Learner-visible changelog ("What's new"), shown from the footer in
// the interface language: English, French and Simplified Chinese
// (zh-CN). Newest first, grouped by date, essentials only: one short
// entry per day. Every entry must exist in all three languages;
// Cantonese characters and jyutping stay as written.
export interface ChangelogEntry {
  date: string; // ISO yyyy-mm-dd
  en: { title: string; items: string[] };
  fr: { title: string; items: string[] };
  zh: { title: string; items: string[] };
}

/* Publications grouped by date (year-month-day), newest first:
 * every entry sharing a date sits under that single date. */
export interface ChangelogDateGroup {
  date: string; // ISO yyyy-mm-dd
  entries: ChangelogEntry[];
}
export function groupChangelogByDate(
  entries: ChangelogEntry[],
): ChangelogDateGroup[] {
  const groups: ChangelogDateGroup[] = [];
  const byDate = new Map<string, ChangelogDateGroup>();
  for (const entry of entries) {
    let group = byDate.get(entry.date);
    if (!group) {
      group = { date: entry.date, entries: [] };
      byDate.set(entry.date, group);
      groups.push(group);
    }
    group.entries.push(entry);
  }
  return groups;
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2027-01-01",
    en: {
      title: "Grammar & Culture, music, roles",
      items: [
        "Grammar tab (search, sort, CEFR) and Culture tab (theme/sub-theme). Teacher words in Vocabulary: Typical of Hong Kong / Typical of Guangdong.",
        "Music never auto-starts; simplified titles show in HK traditional; lyrics characters can hide and copy, layer toggles are icons; background playback strengthened.",
        "Reset codes auto-emailed on request, never shown in Admin; manual only if sending fails. Super-admin designates roles; plain admin cannot delete/promote.",
        "Duels, friends, contact, avatar; Drive audio. Culture illustrated by theme like Vocabulary; slimmer phone menu, new tab icons; A−/A+; compact phone search/filters.",
      ],
    },
    fr: {
      title: "Grammaire & Culture, musique, rôles",
      items: [
        "Onglets Grammaire (recherche, tri, CECR) et Culture (thème/sous-thème). Mots du professeur au Vocabulaire : Typique de Hong Kong / du Guangdong ; notes sans répétition par livre.",
        "Musique sans démarrage auto ; titres simplifiés en traditionnel HK ; caractères des paroles masquables et copiables, bascules en icônes ; arrière-plan renforcé.",
        "Codes auto-envoyés dès la demande, jamais affichés dans l'Admin ; manuel uniquement si l'envoi échoue. Super-admin désigne les rôles ; admin simple sans suppression ni promotion.",
        "Duels, amis, contact, avatar ; audio Drive. Culture illustrée par thème comme le Vocabulaire ; menu téléphone plus fin, icônes revues ; A−/A+ ; recherche/filtres mobiles compacts.",
      ],
    },
    zh: {
      title: "语法与文化、音乐、角色",
      items: [
        "新增语法页（搜索、排序、CEFR 筛选）与文化页（主题/子主题）。教师词汇加入词汇表：香港常用 / 广东常用；同一本书笔记不再重复。",
        "音乐不再自动播放；简体歌名显示香港繁体；歌词汉字可隐藏并可复制，图层开关改为图标；背景播放已加强。",
        "配置邮件服务后，重置代码申请即自动发送，管理后台不显示；自动发送失败时才可手动发码。超级管理员指定角色；普通管理员不能删号或提升他人。",
        "对决、朋友、联系、头像、滚动按钮；音频接受 Drive 链接。文化卡片按主题配图（与词汇表相同方式）；手机菜单更纤细，标签图标更新；新增 A−/A+ 字号；手机搜索/筛选更紧凑。",
      ],
    },
  },
  {
    date: "2026-12-31",
    en: {
      title: "Lyrics, offline tools and languages",
      items: [
        "Music lyrics show characters, jyutping, translation and teacher's notes, and can be edited by the admin.",
        "Tools work offline: characters → jyutping and translation, with literary jyutping for lyrics (愛 ngoi³).",
        "Teacher's notes distinguish Canton and Hong Kong usage.",
        "Interface in English, French or Simplified Chinese; this journal groups updates by date.",
      ],
    },
    fr: {
      title: "Paroles, outils hors ligne et langues",
      items: [
        "Les paroles de Music affichent caractères, jyutping, traduction et notes du professeur, et l'admin peut les éditer.",
        "Outils hors ligne : caractères → jyutping et traduction, jyutping littéraire pour les paroles (愛 ngoi³).",
        "Les notes du professeur distinguent l'usage de Canton et de Hong Kong.",
        "Interface en anglais, français ou chinois simplifié ; ce journal regroupe les mises à jour par date.",
      ],
    },
    zh: {
      title: "歌词、离线工具与语言",
      items: [
        "Music 歌词显示汉字、粤拼、翻译和老师注释，管理员可以编辑。",
        "工具可离线使用：汉字转粤拼和翻译，歌词优先文读粤拼（愛 ngoi³）。",
        "老师注释区分广州与香港的用法。",
        "界面提供英文、法文和简体中文；更新日志按日期分组。",
      ],
    },
  },
  {
    date: "2026-12-30",
    en: {
      title: "Lessons, vocabulary, games and music",
      items: [
        "41 lessons with dialogues, jyutping, vocabulary, grammar notes and synced audio.",
        "Vocabulary search with CEFR levels (A1–C2), themes, marked words and learning lists.",
        "Games with XP, badges and spaced repetition.",
        "Cantopop playlist with annotated lyrics.",
      ],
    },
    fr: {
      title: "Leçons, vocabulaire, jeux et musique",
      items: [
        "41 leçons : dialogues, jyutping, vocabulaire, notes de grammaire et audio synchronisé.",
        "Recherche de vocabulaire avec niveau CECR (A1–C2), thèmes, mots marqués et listes.",
        "Jeux avec XP, badges et répétition espacée.",
        "Playlist Cantopop avec paroles annotées.",
      ],
    },
    zh: {
      title: "课程、词汇、游戏与音乐",
      items: [
        "41 节课：对话、粤拼、词汇、语法注释和同步音频。",
        "词汇检索包含 CEFR 等级（A1–C2）、主题、标记生词和学习列表。",
        "游戏包含 XP、徽章和间隔重复。",
        "粤语流行歌播放列表，附注释歌词。",
      ],
    },
  },
];
