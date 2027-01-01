/**
 * 답이 말한 문서 글자 수를 다 만든 문서의 글자 수로 맞춘다. 모델이 센 수나 다듬기 전 수가 카드와 달랐다(#2921: 카드 291자를 「309자」).
 * 요청에 적힌 수(「300자 이내」)와 앞 문서의 글자 수는 문서의 길이를 말한 것이 아니다. No domain imports.
 */
const CHARS = "자";
const SPACES = "공백";
const COUNTED = /(?<![\d,.])(\d[\d,]*)(\s*)(\p{L})/gu;
/** 문서 길이를 말한 수로 볼 만큼 가까운가. 멀면 한 문단이나 다른 글의 글자 수다. */
const NEAR = 0.3;
const MIN = 100;
/** 꾸밈 부호를 뺀 수(shortenNote가 알려 준 수)를 어림해 말한 것으로 볼 차이. */
const SAME = 0.02;

/** 부탁한 분량에서 이만큼 벗어나면 다시 쓰게 한다. 「600자쯤」에 줄글 690자(전체 803자)를 써 놓고 답에서만 알렸다(2026-12-26 tc-lesson-levels). */
const OVER = 1.1;
const UNDER = 0.7;
const ASKED_MIN = 200;
const EACH = "마다";

const plain = (value) => Number(String(value).replace(/,/g, ""));

const ARROW = "→";
const FROM = "에서";
const PAIR_GAP = 8;
/** 앞뒤가 같은 수가 된 「787자 → 787자」(2026-12-29 full8 ch-10b, 실제 787자에서 520자)는 두 문서를 센 수로 적는다. */
const pairedLength = (text, before, after) => {
  const said = [...text.matchAll(COUNTED)].filter((m) => m[3] === CHARS);
  const at = said.findIndex((m, i) => {
    const next = said[i + 1];
    const gap = next ? text.slice(m.index + m[0].length, next.index) : "";
    return gap.length <= PAIR_GAP && (gap.includes(ARROW) || gap.includes(FROM)) && plain(m[1]) === plain(next[1]);
  });
  if (!before || before === after || at < 0) return text;
  const [one, two] = [said[at], said[at + 1]];
  return `${text.slice(0, one.index)}${before.toLocaleString("ko-KR")}${text.slice(one.index + one[1].length, two.index)}${after.toLocaleString("ko-KR")}${text.slice(two.index + two[1].length)}`;
};

export const statedLength = ({ text, content, request = "", prior = "" }) => {
  const real = String(content || "").length;
  if (real < MIN) return text;
  const others = new Set([...String(request).matchAll(COUNTED)].filter((m) => m[3] === CHARS).map((m) => plain(m[1])));
  if (prior) others.add(String(prior).length);
  // 「5분 분량은 1,500자」라고 맞게 말한 수를 글의 수로 바꿔 「5분 분량(1,387자)에는 116자 모자랍니다」가 되었다(2026-12-29 ch-04d).
  others.add(spokenMinutes(request) * PER_MINUTE);
  // 줄이는 턴에는 앞 문서를 꾸밈 부호 뺀 수로 알려 준다. 그 수로 말하면 카드와 같은 잣대(부호 넣은 수)로 바꾼다.
  // 새 문서의 수로 잘못 바꿔 「732자에서 732자로 줄였다」가 되었다(2026-12-27 fix3150a tc-doc-keep-values).
  const bared = [prior, prior && content].filter(Boolean).map((doc) => ({ bare: bareLength(doc), full: String(doc).length }));
  const fixed = String(text || "").replace(COUNTED, (all, said, gap, unit, at, whole) => {
    const n = plain(said);
    // 공백을 넣은 수와 뺀 수는 카드의 글자 수와 잣대가 다르다. 맞게 센 「공백을 빼면 343자」를 「495자」로 바꿔, 뺀 수가 넣은 수보다 커졌다(2026-12-28 ch-16b).
    if (whole.slice(whole.lastIndexOf("\n", at) + 1, at).includes(SPACES)) return all;
    if (unit !== CHARS || n === real || others.has(n)) return all;
    const same = bared.find(({ bare }) => bare >= MIN && Math.abs(n - bare) <= bare * SAME);
    if (same) return `${same.full.toLocaleString("ko-KR")}${gap}${unit}`;
    if (Math.abs(n - real) > real * NEAR) return all;
    return `${real.toLocaleString("ko-KR")}${gap}${unit}`;
  });
  return pairedLength(fixed, String(prior).length, real);
};

/** 소리 내어 읽는 빠르기(1분에 300자쯤). 「5분 동안 읽을 글」에 773자를 쓰고 「5분에 맞췄다」고 했다(2026-12-29 ch-04d, 여섯 판 모두). */
const PER_MINUTE = 300;
const MINUTE = "분";
const READ_ALOUD = "읽을";
const SPEAK = "말할";
/** 「5분쯤 되는 여는 말 대본」도 소리 내어 읽는 글이다. 분량을 몰라 5분 대본이 700자로 나왔다(2026-12-31 of-paper-bundle-sum). */
const SCRIPT = "대본";
const SPEECH = "원고";
const isScript = (text) => text.includes(SCRIPT) || text.includes(SPEECH);
const SPOKEN_NEAR = 12;
const SCRIPT_NEAR = 18;
/** 이보다 길면 「45분 수업 대본」처럼 활동하는 시간이 든 것이라 글자 수로 재지 않는다. */
const SCRIPT_MOST = 10;
const CLOCK = "시";
/** 「18시 30분」의 30분은 길이가 아니라 때다. */
const isClock = (text, at) => text.slice(0, at).trimEnd().endsWith(CLOCK);
/** 소리 내어 읽는 글의 { minutes, script }. script면 대본·원고라고 말한 것이다. 시간을 여럿 말했으면 0분(수업 시간표다). */
const spoken = (request) => {
  const text = String(request || "");
  const said = [...text.matchAll(COUNTED)].filter((m) => m[3] === MINUTE && !isClock(text, m.index));
  if (said.length !== 1) return { minutes: 0, script: false };
  const [{ index, 0: all, 1: count }] = said;
  const after = (span) => text.slice(index, index + all.length + span);
  const near = after(SPOKEN_NEAR);
  // 「사회 대본 3분짜리로」처럼 앞에서 말하거나 「3분 동안 읽을 대본」이라고 해도 대본이다. 안내가 붙지 않아 3분 대본이 470자였다(#3223 160~162묶음).
  const before = text.slice(Math.max(0, index - SPOKEN_NEAR), index).split(/[\n.,]/).at(-1);
  const scripted = plain(count) <= SCRIPT_MOST && (isScript(after(SCRIPT_NEAR).split("\n")[0]) || isScript(before));
  if (near.includes(READ_ALOUD) || near.includes(SPEAK)) return { minutes: plain(count), script: scripted };
  return scripted ? { minutes: plain(count), script: true } : { minutes: 0, script: false };
};
/** 「5분 동안 읽을」·「3분쯤 말할」·「5분짜리 대본」 글의 분. */
export const spokenMinutes = (request) => spoken(request).minutes;
/** 답에 바로 쓴 판은 700~1,100자에 그치고 「약 1,400자」라고 했고, 문서로 쓴 판은 코드가 세어 1,100~1,500자였다(2026-12-29 ch-04d 마흔 판). */
const IN_DOC = " 글은 답에 바로 쓰지 말고 write_document로 문서에 쓰세요(분량을 프로그램이 셉니다).";
export const spokenNote = (request, canWrite = false) => {
  const { minutes, script } = spoken(request);
  if (!minutes) return "";
  const chars = (minutes * PER_MINUTE).toLocaleString("ko-KR");
  const shape = script ? `${minutes}분짜리 대본은 읽을 말만 ${chars}자쯤입니다(1분에 ${PER_MINUTE}자). 할 일이나 요점을 적지 말고, 순서마다 그대로 읽을 말을 온전한 문장으로 끝까지 쓰세요. 눈앞의 사람에게 말하듯 짧은 문장으로 쓰고, 부탁은 「나와 주시겠습니다」가 아니라 「나와 주세요」로 합니다. 같은 진행 말을 순서마다 되풀이하지 않으며, 사회자 자신은 「제가」입니다. 분위기를 정해 주었으면(조용히, 거창하지 않게) 인사말부터 거기에 맞춥니다.` : `${minutes}분 동안 소리 내어 읽는 글은 ${chars}자쯤입니다(1분에 ${PER_MINUTE}자). 제목·번호·글머리표 없이 그대로 읽을 수 있는 문장으로 쓰세요.`;
  return `${shape} 받은 사실이 적으면 보거나 들은 것처럼 지어내지 말고(날짜를 받지 않았으면 계절·날씨도), 받은 내용의 뜻과 까닭, 듣는 사람에게 부탁하거나 제안할 일을 풀어 씁니다. 답에는 실제 글이 몇 분쯤인지 사실대로 적습니다.${canWrite ? IN_DOC : ""}`;
};

/** 요청이 정한 글 전체의 글자 수. 여러 수를 말했거나 사람마다 정한 분량이면 0(문서 전체의 길이가 아니다). */
export const askedLength = (request) => {
  const said = [...String(request || "").matchAll(COUNTED)].filter((m) => m[3] === CHARS).map((m) => plain(m[1]));
  if (!said.length) return spokenMinutes(request) * PER_MINUTE;
  return said.length === 1 && said[0] >= ASKED_MIN && !String(request).includes(EACH) ? said[0] : 0;
};

/** 명사형 기록 문장 하나의 길이(teacher 측정 답에서 센 평균 40자쯤). */
const SENTENCE = 40;
/**
 * 사람마다 쓸 글의 부탁한 분량을 문장 수로 바꾼 말. 모델은 글자 수를 세지 못해 250자 부탁에 117자를 쓰고 「약 150자」라 적었다(2026-12-26 of-record-notes).
 * 요청에 글자 수가 하나만 있을 때만 말한다.
 */
export const eachAsked = (request) => {
  const said = [...String(request || "").matchAll(COUNTED)].filter((m) => m[3] === CHARS).map((m) => plain(m[1]));
  return said.length === 1 && said[0] >= ASKED_MIN ? said[0] : 0;
};
export const sentenceCount = (request) => Math.round(eachAsked(request) / SENTENCE);
export const sentencesAsked = (request) => (eachAsked(request) ? `부탁한 ${eachAsked(request)}자는 문장 ${sentenceCount(request)}개쯤입니다.` : "");

/** 벗어난 분량을 말하는 한 문장(다시 쓰게 할 때와 검토에 넘길 때 같은 말). */
export const lengthLine = (miss) => (miss ? `부탁한 분량은 ${miss.asked}자인데 쓴 글은 ${miss.aloud ? "제목과 지시를 빼고 읽을 말만 " : ""}${miss.real}자입니다` : "");

/** 제목·목록·표를 뺀 줄글과, 꾸밈 부호를 뺀 글 전체의 글자 수. */
/** 대본에서 소리 내어 읽는 말의 글자 수. 제목·표·무대 지시(「(잠시 멈춤)」)·말하는 사람 이름을 빼고 센다. 이것까지 세어 573자(2분 못 됨)를 「약 3분」이라고 했다(#2847 172묶음). */
const readAloudLength = (content) =>
  String(content || "")
    .split("\n")
    .map((line) => line.trim().replace(/^(?:[-*>]|\d+[.)])\s+/, ""))
    .filter((line) => !/^(?:#|\||-{3,}|\*[^*]+\*$|\*\*[^*]+\*\*$)/.test(line))
    .map((line) => line.replace(/\([^)]*\)|\[[^\]]*\]/g, "").replace(/^\*\*[^*]{1,20}\*\*\s*:?/, "").replace(/[*_`]/g, "").trim())
    .filter(Boolean)
    .join("\n").length;
/** 대본은 이보다 모자라면 말한 시간과 눈에 띄게 다르다(3분이 2분 24초). */
const SCRIPT_UNDER = 0.8;

const textLengths = (content) => {
  const lines = String(content || "").split("\n").map((line) => line.trim()).filter(Boolean);
  const prose = lines.filter((line) => !/^(?:#|[-*|>]|\d+[.)]|[①-⑩])/.test(line) && !/^\*\*[^*]+\*\*$/.test(line));
  const size = (list) => list.join("\n").replace(/[*_`#]/g, "").length;
  return { prose: size(prose), all: size(lines) };
};

/**
 * 문서가 부탁한 분량을 벗어났으면 { asked, real }. 넘친 것은 줄글만, 모자란 것은 글 전체로 재어, 덧붙인 물음이나 제목 때문에 걸리지 않게 한다.
 */
export const lengthMiss = (request, content, title = "") => {
  const asked = askedLength(request);
  // 안내와 대본을 함께 부탁했으면 말하는 시간은 대본의 분량이다.
  const timed = spoken(request).script && asked === spokenMinutes(request) * PER_MINUTE;
  if (!asked || (spoken(request).script && !isScript(title))) return null;
  const { prose, all } = textLengths(content);
  if (prose > asked * OVER) return { asked, real: prose };
  const aloud = timed ? readAloudLength(content) : 0;
  if (timed) return aloud < asked * SCRIPT_UNDER ? { asked, real: aloud, aloud: true } : null;
  return all < asked * UNDER ? { asked, real: all } : null;
};

/** 「전체를 더 짧게 줄여 줘」인데 앞 문서의 이만큼 넘게 남았으면 줄인 것이 아니다. 20회 가운데 열셋이 0.8을 넘고 답은 「짧게 줄였다」였다(teacher 측정 tc-doc-keep-values). */
const SHORT_LEFT = 0.8;
const SHORT_GOAL = 0.6;
/** 절반(0.5)처럼 정도를 말했으면 그 정도에서 이만큼까지만 넘긴다. */
const SHORT_SLACK = 0.15;
const mostLeft = (goal) => (goal < SHORT_GOAL ? goal + SHORT_SLACK : SHORT_LEFT);
const SHORT_PRIOR_MIN = 400;
/** 표의 칸막이와 꾸밈 부호, 빈칸을 뺀 글자 수. 표로 바꾸면 부호가 늘어 글자 수만으로는 견줄 수 없다. */
export const bareLength = (content) => String(content || "").replace(/[\s|*_`#>:-]/g, "").length;
/** 인쇄한 한 장에 드는 줄 수와 한 줄의 글자 수(A4 본문 글자 크기로 어림). 제목은 간격 때문에 두 줄 가까이, 표는 칸이 좁아 여러 줄이 된다. */
const PAGE_ROWS = 48;
const ROW_CHARS = 44;
const HEADING_ROWS = 1.8;
const CELL_PAD = 4;
const CELL_MIN = 6;
const rowsOf = (line) => {
  if (!bareLength(line)) return 0;
  if (line.startsWith("#")) return HEADING_ROWS;
  if (!line.startsWith("|")) return Math.ceil(line.replace(/[*_`]/g, "").length / ROW_CHARS);
  const cells = line.split("|").slice(1, -1).map((cell) => cell.trim().length);
  return Math.max(1, Math.ceil(Math.max(0, ...cells) / Math.max(CELL_MIN, ROW_CHARS / cells.length - CELL_PAD)));
};
export const pageRows = (content) => String(content || "").split("\n").reduce((sum, line) => sum + rowsOf(line.trim()), 0);
/** 한 장으로 줄이려면 남길 몫. 이미 한 장 남짓이면 보통 줄이는 정도로 둔다. */
const PAGE_LEAST = 0.3;
export const pageGoal = (prior) => Math.min(SHORT_GOAL, Math.max(PAGE_LEAST, PAGE_ROWS / Math.max(1, pageRows(prior))));
/** 한 장을 넘겨도 눈감는 몫. 어림이라 넉넉히 둔다. 여덟 판 가운데 다섯이 한 장 반쯤인데 「한 장 분량」이라고 했다(2026-12-29 ch-14b). */
const PAGE_OVER = 1.25;
/** 한 장으로 줄여 달라는데 넘치면 { pages, cut }(cut: 더 덜어 낼 줄 수), 아니면 null. */
export const pageMiss = (content) => {
  const rows = pageRows(content);
  return rows > PAGE_ROWS * PAGE_OVER ? { pages: (rows / PAGE_ROWS).toFixed(1), cut: Math.round(rows - PAGE_ROWS) } : null;
};
const lineCount = (content) => String(content || "").split("\n").filter((line) => bareLength(line)).length;

/** 앞 문서를 줄이는 턴(routing/rules/intoDoc.js asksShorter)의 앞 사실. 모델은 글자 수를 세지 못해 줄 수도 함께 말한다. 짧은 글이면 "". */
export const shortenNote = (prior, goal = SHORT_GOAL) => {
  const size = bareLength(prior);
  if (size < SHORT_PRIOR_MIN) return "";
  return `지금 문서는 ${lineCount(prior)}줄, ${size}자입니다. 전체를 줄이는 말이면 ${Math.round(lineCount(prior) * goal)}줄, ${Math.round(size * goal)}자 안팎으로 쓰세요. 꼴만 표로 바꾸지 말고 비슷한 줄은 합치고, 어디에나 맞는 주의와 빈칸뿐인 표, 앞에 이미 적은 말은 빼되 사용자가 정한 날짜·시각·값과 앞에서 바꿔 달라고 한 꼴(표·순서)은 남기세요.`;
};

/** 줄여 달라는데 거의 그대로면 { before, after }, 아니면 null. */
export const shortenMiss = (prior, content, goal = SHORT_GOAL) => {
  const before = bareLength(prior);
  const after = bareLength(content);
  return before >= SHORT_PRIOR_MIN && after > before * mostLeft(goal) ? { before, after, want: Math.round(before * goal) } : null;
};
