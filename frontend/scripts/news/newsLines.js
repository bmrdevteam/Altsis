/**
 * 새 소식의 규칙 한 곳. 글에서 소식을 읽고, 날짜마다 모은다(다른 패키지를 부르지 않는 순수 함수).
 *
 * 큰 소식은 PR 설명의 한 줄이다(.github/pull_request_template.md):
 *   새 소식: Shift | 입금 계좌 | 활동에서 비용을 고르고 계좌를 복사해 입금합니다. | learn#apply
 *   (키 | 제목 | 한 줄 설명 | 갈 곳). 갈 곳은 learn#강의, features#기능이고 비워도 된다. 여러 줄이면 소식도 여럿이다.
 * 영어 화면의 글은 같은 순서로 한 줄씩 더 적는다: News: Bank account | Choose a fee and copy the account to pay.
 * 그 줄이 없는 기능 추가와 고침(feat·fix·perf)은 제목 그대로 「작은 고침」이 된다. 사용자에게 보이지 않는 변경은 뺀다.
 * 이 틀이 생기기 전의 소식은 documentation/news에 적어 둔다. 큰 소식은 같은 모양의 줄이고 끝에 (#PR번호)가 붙는다.
 * 그 영어판은 documentation/en/news에 있다(큰 소식만).
 */
const KEYS = { alt: "alt", shift: "shift", ctrl: "ctrl" };
const LINE = /^\s*(?:[-*]\s*)?(?:\*\*)?새 소식(?:\*\*)?\s*:\s*(.+)$/;
const ENGLISH = /^\s*(?:[-*]\s*)?(?:\*\*)?News(?:\*\*)?\s*:\s*(.+)$/;
const TARGET = /^(?:learn|features|start)(?:#[a-z][\w-]*)?$/;

const readParts = (text, pull) => {
  const [key, title, line, to = ""] = text.split("|").map((part) => part.trim());
  if (!KEYS[key?.toLowerCase()] || !title || !line) return null;
  return { pull, key: KEYS[key.toLowerCase()], title, text: line, to: TARGET.test(to) ? to : "" };
};

const readEnglish = (text = "") => {
  const [title, line] = text.split("|").map((part) => part.trim());
  return title && line ? { title, text: line } : null;
};
const withEnglish = (news, en) => (news && en ? { ...news, en } : news);

/** PR 설명에 적힌 큰 소식들. 틀의 보기(주석 안)는 읽지 않는다. 영어 줄은 순서로 짝을 짓는다. */
const readPullNews = (body, pull) => {
  const lines = String(body || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/\r?\n/);
  const found = (pattern) => lines.map((line) => pattern.exec(line)?.[1]).filter(Boolean);
  const english = found(ENGLISH);
  return found(LINE)
    .map((text, i) => withEnglish(readParts(text, pull), readEnglish(english[i])))
    .filter(Boolean);
};

const TITLE = /^(?:feat|fix|perf)(?:\(([^)]*)\))?!?:\s*(.+)$/;
/** 사용자에게 보이지 않는 변경 */
const HIDDEN = /i18n|측정|measure|\bci\b|\be2e\b|시험 문항|채점기|배포|기준선|baseline|owner|소유자|원가|\btz\b|cors|\beval\b|리팩터|refactor/i;
const CTRL = /alter|스킬|\bai\b/i;
const SHIFT = /board|보드|활동|drive|드라이브|chat|채팅|editor|에디터|편집기|시트|발표|한글 파일|홈페이지|공유|결재|\bdoc/i;
const keyOf = (scope, title) => {
  const place = scope || title;
  if (CTRL.test(place)) return "ctrl";
  return SHIFT.test(place) ? "shift" : "alt";
};

/** 새 소식 줄이 없는 PR의 제목 → 작은 고침. 보일 것이 아니면 null */
const readSmallNews = (title, pull) => {
  const match = TITLE.exec(String(title || "").trim());
  if (!match || HIDDEN.test(match[0])) return null;
  const text = match[2].replace(/\s*\(?#\d+\)?/g, "").trim();
  return { pull, key: keyOf(match[1], text), title: text };
};

/** documentation/news의 문서 → 날짜마다의 소식 */
const readNewsDoc = (markdown) => {
  const days = [];
  let small = false;
  for (const line of String(markdown || "").split(/\r?\n/)) {
    const day = /^##\s+(\d{4}-\d{2}-\d{2})\s*$/.exec(line);
    const item = /^-\s+(.+?)\s*\(#(\d+)\)\s*$/.exec(line);
    if (day) {
      days.push({ day: day[1], big: [], small: [] });
      small = false;
    } else if (/^###\s/.test(line)) small = true;
    else if (item && days.length) {
      const [, text, pull] = item;
      const [key, title] = text.split("|").map((part) => part.trim());
      const news = small ? KEYS[key.toLowerCase()] && title && { pull: Number(pull), key: KEYS[key.toLowerCase()], title } : readParts(text, Number(pull));
      if (news) days[days.length - 1][small ? "small" : "big"].push(news);
    }
  }
  return days;
};

/** 커밋 글에 적힌 PR 번호들. 합친 커밋(「Merge pull request #12」)도, 다른 브랜치에 옮긴 커밋(「(#12 반영)」)도 있다. */
const pullNumbers = (log) => new Set(Array.from(String(log || "").matchAll(/#(\d+)\b/g), ([, number]) => Number(number)));

/** PR이 합쳐진 날. 새 소식은 한국 날짜로 적는다. */
const dayOf = (mergedAt) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(mergedAt));

/**
 * 적어 둔 소식과 PR을 모아 새 날짜부터 늘어놓는다.
 * @param {{ docs: string[], english?: string[], pulls: { number: number, title: string, body: string, merged_at: string }[], shipped: Set<number>|null }} from
 *   english: 적어 둔 소식의 영어판. PR 번호와 순서로 짝을 짓는다.
 *   shipped: 이 서버의 코드에 들어 있는 PR 번호. null이면 알 수 없어 거르지 않는다.
 */
const collectNews = ({ docs, english = [], pulls, shipped }) => {
  const translated = new Map();
  english.flatMap(readNewsDoc).forEach(({ big }) => big.forEach(({ pull, title, text }) => translated.set(pull, [...(translated.get(pull) || []), { title, text }])));
  const days = new Map();
  const dayFor = (key) => {
    if (!days.has(key)) days.set(key, { day: key, big: [], small: [] });
    return days.get(key);
  };
  const has = (pull) => !shipped || shipped.has(pull);
  const known = new Set();
  docs.flatMap(readNewsDoc).forEach(({ day, big, small }) => {
    [...big, ...small].forEach(({ pull }) => known.add(pull));
    dayFor(day).big.push(...big.filter(({ pull }) => has(pull)).map((news) => withEnglish(news, translated.get(news.pull)?.shift())));
    dayFor(day).small.push(...small.filter(({ pull }) => has(pull)));
  });
  [...pulls]
    .sort((a, b) => String(b.merged_at).localeCompare(String(a.merged_at)))
    .forEach(({ number, title, body, merged_at: mergedAt }) => {
      if (!mergedAt || known.has(number) || !has(number)) return;
      known.add(number);
      const big = readPullNews(body, number);
      const small = big.length ? null : readSmallNews(title, number);
      if (big.length) dayFor(dayOf(mergedAt)).big.push(...big);
      else if (small) dayFor(dayOf(mergedAt)).small.push(small);
    });
  return Array.from(days.values())
    .filter(({ big, small }) => big.length + small.length > 0)
    .sort((a, b) => b.day.localeCompare(a.day));
};

module.exports = { collectNews, dayOf, pullNumbers, readNewsDoc, readPullNews, readSmallNews };
