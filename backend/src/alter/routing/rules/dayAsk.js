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
// 다음 달 행사나 맡은 일 하나를 두고 「뭐부터」 묻는 말은 그 일의 순서를 묻는 것이라 뺀다(2026-12-26 of-vague-goal: 설명회 준비에 이번 주 할 일이 앞에 옴).
const DAY_ADVICE_RE =
  /(밀려|밀렸|밀리|벅차|버거|바빠|바쁘|정신\s*없|감당|(?<!(?:다음\s*달|[을를]\s*(?:하는데|여는데|맡았는데))[^\n]{0,60})(?:뭐부터|무엇부터|어디서부터)|(?<weak>우선\s*순위|먼저\s*(?:할|해야))|(?<free>빈\s*시간에)|(?:끝내|마쳐|마무리해)야\s*(?:할|하는))/;

// 「우선순위 상부터 골라 예산 안으로 짜 줘」의 우선순위는 준 자료의 칸이다. 내 하루를 가리키는 말이 함께 있을 때만 하루 조언으로 본다(#2893).
const OWN_DAY_RE = /오늘|내일|모레|이번\s*주|다음\s*주|할\s*일|일정|업무|요즘/;
/**
 * 하루·며칠을 두고 무엇부터·무엇 전에 할지(조언)를 묻는가.
 * given: 첨부 파일이나 앞에서 준 자료로 일하는 대화인가(core/givenMaterial.js worksOnGiven).
 */
export const asksDayAdvice = (message, { given = false } = {}) => {
  const text = String(message || ""), found = DAY_ADVICE_RE.exec(text);
  return Boolean(found) && !(given && found.groups.weak && !OWN_DAY_RE.test(text));
};
/** 「빈 시간에 뭘」처럼 빈 칸에 넣을 일을 묻는가(답에는 시각이 정해진 일을 앞세우지 않는다, r8 db-free-time). */
export const asksFreeTimeUse = (message) => Boolean(DAY_ADVICE_RE.exec(String(message || ""))?.groups?.free);

// 날짜·기간을 짚고 그날 내 수업·일정·할 일을 묻거나 정리해 달라는 말. 답의 바탕은 하루 정리(get_my_day) 하나다.
// 2026-12-17 daybrief r4: 「12월 18일 내 수업 몇 개야?」에 get_my_courses+get_calendar를 섞어 「기말고사라 휴강」을 지어냈고,
// 「21일부터 25일까지 한눈에 정리」에 get_calendar로 25일(금)을 주말이라 적었다. 날짜·수업 수·요일은 get_my_day가 코드로 센다.
// 「학교 일정」만 묻는 말은 학교 일정 도구(get_calendar)가 맞는 답이라 뺀다.
// 마감·빈(비는) 시간·「언제」, 그날 「○○ 전에 뭘 챙기면」도 그날의 한 가지를 묻는 말이다(마감·빈 시간은 묻는 말로만 본다: 「성적 마감 확인하라고 알려 줘」는 리마인더)(2026-12-17 daybrief2 r1: 「18일 마감인 거 뭐 있어?」가 get_my_todos+get_calendar로
// 가서 내 활동 마감 17:00을 놓침, 「오후에 비는 시간 언제야?」가 한 가지 물음으로 읽히지 않아 시험 사실을 덧붙이려 되돌림,
// r3 「18일 학부모 상담 전에 뭘 챙기면 돼?」가 하루 정리를 먼저 볼 도구로 잡지 못해 할 일·결재를 다시 읽음, 도구 다섯 번).
// 「4월 16일까지 매주 수학 수업이 있어. … 진도표로 짜 줘」의 「있어.」는 묻는 말이 아니라 알려 준 사실이다. 하루 정리를 먼저 읽으라고
// 되돌려, 다 쓴 진도표가 사라지고 내 마감 목록만 나갔다(2026-12-28 field1 tx-pacing).
const DAY_VIEW_RE =
  /((?<span>\d{1,2}\s*월\s*\d{1,2}\s*일(?:\s*(?:부터|~|-)\s*(?:\d{1,2}\s*월\s*)?\d{1,2}\s*일)?)|오늘|내일|모레|이번\s*주|다음\s*주|[월화수목금토]요일)[^?!\n]{0,24}(?:(?:수업|(?<!학교\s?)일정|할\s*일)[^?!\n]{0,12}(?:(?<list>정리|보여)|몇|뭐|무엇|있어(?!\s*[.,]|서|야)|있나|있는지|알려|언제)|(?:마감|(?:빈|비는)\s*시간)[^?!\n]{0,12}(?:몇|뭐|무엇|있어|있나|언제)|전에[^?!\n]{0,8}(?:챙기|챙길|챙겨|준비)|(?<sum>한눈에|정리해))/;

/** 날짜·기간의 내 수업·일정·할 일을 묻거나 정리해 달라는가. */
export const asksDayView = (message) => DAY_VIEW_RE.test(String(message || ""));
/**
 * 날짜·기간을 보여·정리해 달라는 말에서 그 말(정리·보여·한눈에)만 뺀 나머지. 그런 말이 아니면 null.
 * 나머지에 쓰기·저장 말이 없으면 보여 달라고만 한 말이다(routing/rules/writeAsk.js가 묻지 않은 카드를 막는다).
 * 「알려」는 「9시에 수업 자료 확인하라고 알려 줘」 같은 리마인더도 되므로 보지 않는다.
 */
export const dayShowRest = (message) => {
  const text = String(message || ""), found = DAY_VIEW_RE.exec(text);
  const word = found && (found.groups.list || found.groups.sum); // 맞은 말 끝에 있다. 사이 말(「리마인더 만들고」)은 남긴다
  return word ? text.replace(found[0], `${found[0].slice(0, -word.length)} `) : null;
};
/**
 * 날짜·기간을 정리·보여·한눈에 달라는가. 그날의 한 가지(수업 몇 개·마감 뭐 있어)나 다른 말(아침에 잊지 말 것)은 아니다.
 * 정리 말에만 다가오는 시험이 꼭 말할 사실이다. 한 가지만 물은 말(r5 db-classes·db-clash)과 아침 챙길 것(daybrief2 r7
 * db2-reminder)에 시험을 꼭 말하라고 붙이면 「빠진 사실 넣는 중」 되돌림으로 모델을 한 번 더 불렀다.
 */
export const asksDaySummary = (message) => {
  const groups = DAY_VIEW_RE.exec(String(message || ""))?.groups;
  return Boolean(groups?.list || groups?.sum);
};


/**
 * 말한 기간(「12월 21일부터 25일까지」·「12월 21일~12월 25일」)의 달·날. 모델이 달력 한 주(20~26일)로 넓혀 읽어
 * 묻지 않은 날까지 정리했다(2026-12-17 r6 db-week). 날짜 꼴은 DAY_VIEW_RE의 span 묶음이 읽고 여기선 숫자만 센다.
 * 없으면 null. 해는 부르는 쪽이 정한다.
 */
export const saidDaySpan = (message) => {
  // 숫자가 시작하는 자리마다 그 자리에서 맞는 기간을 찾는다. 「다음 주 12월 …」은 앞말에서 먼저 맞고,
  // 「오늘(12월 23일)과 이번 주(12월 21일~27일)」는 첫 날짜가 기간이 아니라 뒤의 기간을 놓쳤다(#2627).
  const text = String(message || "");
  for (let at = text.search(/\d/); at >= 0; ) {
    const found = DAY_VIEW_RE.exec(text.slice(at));
    const nums = (found?.index === 0 ? found.groups?.span || "" : "").match(/\d{1,2}/g)?.map(Number) || [];
    if (nums.length >= 3) {
      const [month, day] = nums;
      return nums.length === 3 ? { month, day, endMonth: month, endDay: nums[2] } : { month, day, endMonth: nums[2], endDay: nums[3] };
    }
    const next = text.slice(at).search(/\D\d/);
    at = next < 0 ? -1 : at + next + 1;
  }
  return null;
};
