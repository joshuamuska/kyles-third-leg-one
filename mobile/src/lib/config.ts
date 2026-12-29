// Where the app gets its data. The website already publishes everything as JSON on GitHub Pages,
// and the ESPN workflow keeps it fresh (hourly, every 10 minutes during games), so the app reads the same files the site does.
// EXPO_PUBLIC_SITE_URL overrides it (for example a local server while testing).
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || 'https://joshuamuska.github.io/kyles-third-leg-one/').replace(
  /\/?$/,
  '/',
);

// Same Supabase project and publishable key the website's forum uses (safe to ship; see supabase/forum.sql).
export const SUPABASE = {
  url: 'https://uppbazlahrfbjjxpfuzl.supabase.co',
  key: 'sb_publishable_HL-D0PiQE5VKQaCdWP91rg_YajYa-WD',
};

export const FORUM_MAX = 1000;

export const CHAT_RULES = ['No threats or harassment', 'No slurs or hate speech', 'No sexual content', 'No spam'];

// Shown in Settings under Help. The App Store needs both. The policy (privacy.html) goes live when the
// redesign merges into main, so test builds don't link to it.
export const CONTACT_EMAIL: string = 'kyles3rdlegleague@gmail.com';
export const PRIVACY_URL = `${SITE_URL}privacy.html`;

export const ESPN_IMG = 'https://a.espncdn.com/combiner/i?img=/i/';
