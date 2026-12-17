/**
 * 하루 정리(get_my_day)가 읽는 말 판정. tools/defs/getMyDay.tool.js에서 옮김(한국어 판정은 routing/rules에 모은다).
 */

const PREP_RE = /(준비|대비|챙길|챙겨|계획|미리)/;
// 수업 준비를 말하는 턴. "요즘 수업 준비가 너무 밀려"에 하루 정리가 평가 빈칸만 권했다(2026-12-12 햇살중 측정 advice):
// 도구가 다가오는 수업을 준비할 일로 주지 않아, 모델이 고를 수 있는 근거가 평가 입력뿐이었다.
const LESSON_PREP_RE = /(수업\s*(준비|자료|계획|연구)|교재\s*연구|지도안|수업안|학습지|활동지|차시|진도)/;
const THIS_WEEK_RE = /이번\s?주|금주/;

/** 준비·대비를 말하는가. */
export const asksPrep = (message) => PREP_RE.test(String(message || ""));
/** 수업 준비(자료·지도안·차시)를 말하는가. */
export const asksLessonPrep = (message) => LESSON_PREP_RE.test(String(message || ""));
/** 「이번 주」를 말하는가. */
export const saysThisWeek = (message) => THIS_WEEK_RE.test(String(message || ""));

// 하루를 두고 조언을 묻는 말(무엇부터·밀렸어·빈 시간에·○○ 전에 끝낼 것). 답 꼴이 「정리」가 아니라 「2~3개 차례」다.
// agent/requiredReads.js의 「밀렸다·무엇부터」 규칙에서 옮기고 넓힘(2026-12-17 daybrief r2: 「기말고사 전에 끝내야 할 거」가
// 하루 정리를 부르지 않아 21일 시험 주간을 놓침, 「빈 시간에 뭘」에 정리를 늘어놓음).
const DAY_ADVICE_RE =
  /(밀려|밀렸|밀리|벅차|버거|바빠|바쁘|정신\s*없|감당|뭐부터|무엇부터|어디서부터|우선\s*순위|먼저\s*(?:할|해야)|빈\s*시간에|(?:끝내|마쳐|마무리해)야\s*(?:할|하는))/;

/** 하루·며칠을 두고 무엇부터·무엇 전에 할지(조언)를 묻는가. */
export const asksDayAdvice = (message) => DAY_ADVICE_RE.test(String(message || ""));
