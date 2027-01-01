// Learner-visible changelog ("What's new"), shown from the footer in
// the interface language: English, French and Simplified Chinese
// (zh-CN). Structured news, major updates only: one short entry per
// day, newest first, grouped by date, feature-level bullets.
// Minor fixes, small UI tweaks, renames and internal items are NOT
// added here — only major, learner-facing features. Every entry
// must exist in all three languages; Cantonese characters and
// jyutping stay as written.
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
    date: "2027-01-02",
    en: {
      title: "Your data survives every update",
      items: [
        "Sign-in and lyrics badges fixed after deployments; restored lyrics, accounts and progress are now guarded at every update — a deployment that would lose data fails instead.",
        "Sign in with your username or your email.",
      ],
    },
    fr: {
      title: "Tes données survivent à chaque mise à jour",
      items: [
        "Connexion et badges de paroles corrigés après les déploiements ; paroles, comptes et progression protégés à chaque mise à jour.",
        "Connecte-toi avec ton nom d'utilisateur ou ton e-mail.",
      ],
    },
    zh: {
      title: "你的数据在每次更新后都保留",
      items: [
        "修复部署后登录和歌词标记的问题；恢复的歌词、账号和进度现在每次更新都受到保护——会丢失数据的部署将直接失败。",
        "可以用用户名或邮箱登录。",
      ],
    },
  },
  {
    date: "2027-01-01",
    en: {
      title: "Grammar & Culture, accounts, duels",
      items: [
        "Grammar tab (search, sort, CEFR filter) and Culture tab (theme / sub-theme).",
        "Teacher's additions join Vocabulary, tagged Typical of Hong Kong / Typical of Guangdong.",
        "Accounts: reset codes auto-emailed on request; super-admin designates admin roles.",
        "Duels, friends and contact messages; selective backup by section (users, content, lyrics…).",
      ],
    },
    fr: {
      title: "Grammaire & Culture, comptes, duels",
      items: [
        "Onglets Grammaire (recherche, tri, filtre CECR) et Culture (thème / sous-thème).",
        "Les ajouts du professeur rejoignent le Vocabulaire : Typique de Hong Kong / du Guangdong.",
        "Comptes : codes de réinitialisation auto-envoyés dès la demande ; le super-admin désigne les rôles.",
        "Duels, amis et messages de contact ; sauvegarde sélective par section (utilisateurs, contenu, paroles…).",
      ],
    },
    zh: {
      title: "语法与文化、账号、对决",
      items: [
        "新增语法页（搜索、排序、CEFR 筛选）与文化页（主题 / 子主题）。",
        "教师补充词汇加入词汇表，标注香港常用 / 广东常用。",
        "账号：重置代码申请即自动发送；超级管理员指定管理员角色。",
        "对决、朋友与联系消息；可按部分选择备份（用户、内容、歌词等）。",
      ],
    },
  },
  {
    date: "2026-12-31",
    en: {
      title: "Lyrics, offline tools, languages",
      items: [
        "Music lyrics show characters, jyutping, translation and teacher's notes, editable by the admin.",
        "Tools work offline: characters → jyutping and translation, literary jyutping for lyrics (愛 ngoi³).",
        "Interface in English, French or Simplified Chinese.",
      ],
    },
    fr: {
      title: "Paroles, outils hors ligne, langues",
      items: [
        "Les paroles de Music affichent caractères, jyutping, traduction et notes du professeur, éditables par l'admin.",
        "Outils hors ligne : caractères → jyutping et traduction, jyutping littéraire pour les paroles (愛 ngoi³).",
        "Interface en anglais, français ou chinois simplifié.",
      ],
    },
    zh: {
      title: "歌词、离线工具、语言",
      items: [
        "Music 歌词显示汉字、粤拼、翻译和老师注释，管理员可以编辑。",
        "工具可离线使用：汉字转粤拼和翻译，歌词优先文读粤拼（愛 ngoi³）。",
        "界面提供英文、法文和简体中文。",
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
