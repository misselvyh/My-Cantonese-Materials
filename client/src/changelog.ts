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
      title: "Accounts, duels and contact",
      items: [
        "Sign in/register in Profile; sign out in the top bar; anti-bot at registration only. Admin: admin-rights only, super-admin preconfigured; Cloudflare sign-in repaired.",
        "Duels: random opponent (avatar, gender and nationality badges), admins hidden; add friends by username or email and challenge them; contact the admin from the footer.",
        "Avatar choice in Profile; top/bottom scroll buttons on long pages; progress reset needs a confirming tap. Lyrics neural translation fixed; confidence flags are admin-only.",
        "Reset codes auto-emailed once a verified sender is configured (Brevo/Resend), manual fallback; owner can generate a one-time super-admin recovery code.",
      ],
    },
    fr: {
      title: "Comptes, duels et contact",
      items: [
        "Connexion/inscription dans Profil ; déconnexion en haut ; anti-bot à l'inscription seulement. Admin : droits admin uniquement ; connexion Cloudflare réparée.",
        "Duels : adversaire aléatoire (avatar, badges genre et nationalité), admins cachés ; amis par nom d'utilisateur ou e-mail à défier ; contact admin au pied de page.",
        "Avatar dans Profil ; boutons haut/bas sur les longues pages ; réinitialisation à confirmer. Traduction neuronale des paroles corrigée ; confiance réservée à l'admin.",
        "Codes de réinitialisation auto-envoyés si un expéditeur vérifié est configuré (Brevo/Resend), repli manuel ; code de récupération super-admin à usage unique générable.",
      ],
    },
    zh: {
      title: "账户、对决与联系",
      items: [
        "在个人资料中登录或注册，可从顶栏退出；防机器人检查只在注册时出现。管理面板只对有管理权限的账户可见；超级管理员已预先配置，Cloudflare 登录已修复。",
        "对决：随机对手（头像、性别和国籍徽章），管理员隐藏；可用用户名或电子邮件添加朋友并挑战他们；可在页尾联系管理员。",
        "可在个人资料中选择头像；长页面有顶部/底部滚动按钮；重置进度需再次确认。歌词神经翻译已修复；信心标记仅管理员可见。",
        "管理员配置已验证发件人（Brevo/Resend）后，重置代码可自动发送，手动代码仍作备用；所有者可生成一次性超级管理员恢复代码。",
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
