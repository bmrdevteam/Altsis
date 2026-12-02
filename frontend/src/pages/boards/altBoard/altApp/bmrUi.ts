export const BMR_THEMES = ["bmr", "soft", "calm"] as const;
export const BMR_ACCENTS = ["yellow", "cyan", "coral", "green", "purple"] as const;

export type TBmrTheme = (typeof BMR_THEMES)[number];
export type TBmrAccent = (typeof BMR_ACCENTS)[number];

export function readAppChrome(html: string): { theme: TBmrTheme; accent: TBmrAccent } {
  const theme = String(html || "").match(/data-theme="(bmr|soft|calm)"/i)?.[1] as TBmrTheme | undefined;
  const accent = String(html || "").match(/data-accent="(yellow|cyan|coral|green|purple)"/i)?.[1] as TBmrAccent | undefined;
  return { theme: theme || "bmr", accent: accent || "yellow" };
}

export function applyAppChrome(html: string, patch: { theme?: string; accent?: string } = {}): string {
  const current = readAppChrome(html);
  const theme = (BMR_THEMES as readonly string[]).includes(patch.theme || "") ? patch.theme : current.theme;
  const accent = (BMR_ACCENTS as readonly string[]).includes(patch.accent || "") ? patch.accent : current.accent;
  const attrs = ` data-theme="${theme}" data-accent="${accent}"`;
  if (/<html\b/i.test(html)) {
    return String(html).replace(/<html\b([^>]*)>/i, (_full, raw) => {
      const cleaned = String(raw)
        .replace(/\sdata-theme="[^"]*"/gi, "")
        .replace(/\sdata-accent="[^"]*"/gi, "");
      return `<html${cleaned}${attrs}>`;
    });
  }
  return `<html lang="ko"${attrs}>${html}</html>`;
}

export const BMR_UI_CSS = `
:root, [data-theme="bmr"] {
  --font: "Figtree Variable", Figtree, "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
  --r: 0px; --bw: 2px;
  --bg: #fff; --bg-alt: #f6f6f4; --card: #fff; --card2: #f6f6f4;
  --text: #000; --ink: #000; --muted: #4a4a4a; --line: #000; --line-soft: #d9d9d4; --focus: #0a8fd6;
  --yellow: #ffdc1a; --yellow-light: #fffae8; --yellow-mid: #fef1b8;
  --cyan: #0abbee; --cyan-light: #e5f7fc; --cyan-mid: #b0e7f8;
  --coral: #ff614a; --coral-light: #fdeeea; --coral-mid: #ffc6be;
  --green: #02c245; --green-light: #ebfaf0; --green-mid: #a4e9bc;
  --purple: #7e65c1; --purple-light: #f0edf7; --purple-mid: #d1c8e9;
  --navy: #053d6b; --accent-text: #00597a; --bad: #c22a12; --hover: #02c245;
  --shadow-sm: 4px 4px 0 var(--ink); --shadow-hard: 6px 6px 0 var(--ink); --shadow-lg: 10px 10px 0 var(--ink);
  --accent: var(--yellow); --accent-soft: var(--yellow-light); --accent-mid: var(--yellow-mid); --accent-ink: #000;
}
[data-theme="soft"] {
  --r: 14px; --bw: 1px; --line: var(--line-soft);
  --shadow-sm: 0 4px 12px rgba(0,0,0,.06); --shadow-hard: 0 10px 30px rgba(0,0,0,.08); --shadow-lg: 0 16px 40px rgba(0,0,0,.1);
}
[data-theme="calm"] {
  --r: 6px; --bw: 1px; --line: #e6e6e6; --bg: #fff; --bg-alt: #fafafa; --card: #fff; --card2: #f7f7f7;
  --text: #1a1a1a; --ink: #1a1a1a; --muted: #6b6b6b;
  --shadow-sm: none; --shadow-hard: none; --shadow-lg: none;
}
[data-accent="yellow"] { --accent: #ffdc1a; --accent-soft: #fffae8; --accent-mid: #fef1b8; --accent-ink: #000; }
[data-accent="cyan"] { --accent: #0abbee; --accent-soft: #e5f7fc; --accent-mid: #b0e7f8; --accent-ink: #053d6b; }
[data-accent="coral"] { --accent: #ff614a; --accent-soft: #fdeeea; --accent-mid: #ffc6be; --accent-ink: #fff; }
[data-accent="green"] { --accent: #02c245; --accent-soft: #ebfaf0; --accent-mid: #a4e9bc; --accent-ink: #fff; }
[data-accent="purple"] { --accent: #7e65c1; --accent-soft: #f0edf7; --accent-mid: #d1c8e9; --accent-ink: #fff; }
@media (prefers-color-scheme: dark) {
  :root, [data-theme="bmr"] {
    --bg: #121212; --bg-alt: #181818; --card: #1b1b1b; --card2: #242424;
    --text: #f5f5f5; --ink: #f2f2f2; --muted: #c4c4c4; --line: #f2f2f2; --line-soft: #3a3a3a;
    --shadow-sm: 4px 4px 0 #f2f2f2; --shadow-hard: 6px 6px 0 #f2f2f2; --shadow-lg: 10px 10px 0 #f2f2f2;
  }
  [data-theme="soft"] {
    --line: #3a3a3a;
    --shadow-sm: 0 4px 12px rgba(0,0,0,.4); --shadow-hard: 0 10px 30px rgba(0,0,0,.45); --shadow-lg: 0 16px 40px rgba(0,0,0,.5);
  }
  [data-theme="calm"] {
    --bg: #121212; --bg-alt: #181818; --card: #1b1b1b; --card2: #242424;
    --text: #f5f5f5; --ink: #f5f5f5; --muted: #bdbdbd; --line: #2e2e2e;
    --shadow-sm: none; --shadow-hard: none; --shadow-lg: none;
  }
}
* { box-sizing: border-box; }
html, body { min-height: 100dvh; height: 100%; }
body { margin: 0; font-family: var(--font); background: var(--bg); color: var(--text); }
.page { width: 100%; min-height: 100dvh; padding: clamp(16px, 3vw, 40px); display: flex; flex-direction: column; gap: 16px; }
h1, h2 { letter-spacing: -0.03em; }
.lead { margin: 0; color: var(--muted); line-height: 1.5; }
.muted { color: var(--muted); font-size: 13px; }
.hello { font-weight: 700; }
.stack { display: grid; gap: 16px; align-content: start; }
@media (min-width: 860px) { .stack { grid-template-columns: minmax(280px, .9fr) minmax(320px, 1.1fr); } }
.card { background: var(--card); border: var(--bw) solid var(--line); border-radius: var(--r); box-shadow: var(--shadow-hard); padding: 16px; }
label { display: block; margin-bottom: 12px; font-size: 14px; font-weight: 700; }
input, select, textarea { width: 100%; margin-top: 6px; padding: 12px; border: var(--bw) solid var(--line); border-radius: var(--r); background: var(--card); color: var(--text); font: inherit; box-shadow: var(--shadow-sm); }
input:focus, select:focus, textarea:focus { outline: 3px solid var(--focus); outline-offset: 1px; }
.btn, button.btn { border: var(--bw) solid var(--line); border-radius: var(--r); padding: 12px 14px; font: inherit; font-weight: 800; cursor: pointer; box-shadow: var(--shadow-sm); background: var(--card); color: var(--text); }
.btn.btn-primary, button.btn.btn-primary { background: var(--accent); color: var(--accent-ink); }
.btn.btn-secondary, button.btn.btn-secondary { background: var(--card); color: var(--text); }
.btn.btn-danger, button.btn.btn-danger { background: var(--coral); color: #fff; }
.btn:hover { transform: translate(-1px, -1px); }
.badge { display: inline-block; padding: 4px 8px; border: var(--bw) solid var(--line); border-radius: var(--r); background: var(--accent-mid); font-size: 12px; font-weight: 800; }
.row { display: flex; flex-wrap: wrap; gap: 8px; }
table { width: 100%; border-collapse: collapse; background: var(--card); }
th, td { text-align: left; padding: 10px 12px; border-bottom: var(--bw) solid var(--line); }
.empty { margin: 8px 0; color: var(--muted); }
.toast { min-height: 1.4em; color: var(--bad); font-weight: 700; }
.skeleton { height: 14px; border-radius: var(--r); background: linear-gradient(90deg, var(--card2), var(--accent-soft), var(--card2)); background-size: 200% 100%; animation: bmr-load 1.2s infinite; color: transparent; }
@keyframes bmr-load { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }
.tabs { display: flex; gap: 8px; }
.tabs button { border: var(--bw) solid var(--line); background: var(--card); border-radius: var(--r); padding: 8px 12px; font-weight: 800; }
.tabs button.on { background: var(--accent); color: var(--accent-ink); }
.check { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.bar { height: 12px; background: var(--card2); border: var(--bw) solid var(--line); border-radius: var(--r); overflow: hidden; }
.bar > span { display: block; height: 100%; background: var(--accent); }
.score { font-size: 40px; font-weight: 800; margin: 0; }
ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
li { padding: 12px; background: var(--card2); border: var(--bw) solid var(--line); border-radius: var(--r); }
`.trim();
