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
