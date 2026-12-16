/**
 * 사용자에게 나가는 글의 마지막 손질. 모델에게 규칙을 더 얹지 않고 코드가 보장한다.
 * - 날짜(core/koDates): 틀린 요일은 고치고 빠진 요일은 붙인다. "다음 주 금요일"처럼 읽는 날에 따라
 *   바뀌는 말 뒤에는 실제 날짜를 붙인다. 초안은 나중에 읽히므로 "내일·모레"에도 붙인다.
 * - 내부 말: 도구 이름은 그 라벨로, '도구 결과' 같은 말은 사용자 말로 바꾼다.
 * 도구 이름은 실행 목록에서 받는다(agent 코드에 도구 이름을 쓰지 않는다).
 */

import { isDatedRecord, isReusableMaterial } from "../core/docContracts.js";
import {
  anchorRelativeDates,
  fixRelativeDateMismatch,
  groundWeekdays,
  recordDates,
  kstToday,
  mentionedDates,
  weekendDates,
  yearOnOtherYearDates,
} from "../core/koDates.js";
import { restateGivenYears } from "../core/givenYears.js";
import { anchorEnglishRelativeDates } from "../core/enDates.js";
import { withActionTable } from "../core/actionItems.js";
import { particle } from "../core/particle.js";
import { END_WORDS, lengthWords } from "../core/endWords.js";
import { dropRepeatedParagraphs } from "../core/answerFacts.js";
import { chatMarkdown, fixCjkEmphasis } from "../core/answerFormat.js";

const PAIRS = { 으로: "으로/로", 로: "으로/로", 을: "을/를", 를: "을/를", 이: "이/가", 가: "이/가", 은: "은/는", 는: "은/는", 과: "과/와", 와: "과/와" };

const escape = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const INTERNAL_PHRASES = [
  [/도구\s*결과/g, "조회 결과"],
  [/도구에서/g, "조회한 자료에서"],
  [/도구를\s*(호출|사용)해/g, "조회해"],
  [/도구\s*호출/g, "조회"],
  // 조회 결과가 다시 부를 때 쓰라고 붙인 id("(id 6a1f…)")는 사용자에게 보이지 않는다(#772).
  [/[ \t]*\(id[ \t:]*[a-f0-9]{24}\)/gi, ""],
  [/[ \t]*[·,][ \t]*id[ \t:]*[a-f0-9]{24}\b/gi, ""],
];

/** @param {Array<{ name?: string, label?: string }>} tools */
export const toolLabelMap = (tools = []) => {
  const map = new Map();
  for (const tool of tools) {
    const name = String(tool?.name || "");
    if (name.includes("_")) map.set(name, String(tool?.label || "").trim() || "조회");
  }
  return map;
};

export const plainWords = (text, labels = new Map()) => {
  let out = String(text || "");
  for (const [name, label] of labels) {
    // 라벨로 바꾸면 받침이 달라지므로 바로 뒤 조사도 다시 고른다("get_my_courses로" → "내 수업으로").
    out = out.replace(
      new RegExp(`\`?\\b${escape(name)}\\b\`?(으로|로|을|를|이|가|은|는|과|와)?`, "g"),
      (_m, josa) => `${label}${josa ? particle(label, PAIRS[josa]) : ""}`
    );
  }
  for (const [re, to] of INTERNAL_PHRASES) out = out.replace(re, to);
  return out;
};

// 요일을 먼저 맞추고 붙인 뒤 상대 날짜를 푼다(풀어 붙인 날짜는 요일이 맞으므로 다시 건드리지 않는다).
// relative=false면 적힌 날짜의 요일만 맞추고 상대 날짜 말은 그대로 둔다.
// 상대 날짜 말에 붙여 쓴 다른 날짜("다음 주 월요일인 12월 21일")를 먼저 맞춘다. 모델이 셈을 틀린 자리다.
const groundDates = (text, now, dayWords, relative = true) => {
  const grounded = groundWeekdays(fixRelativeDateMismatch(text, now).text, { now, insertMissing: true }).text;
  if (!relative) return grounded;
  const ko = anchorRelativeDates(grounded, { now, dayWords }).text;
  // 영어 상대 날짜는 나중에 읽히는 문서에서만 붙인다(대화 답은 지금 읽는다).
  return dayWords ? anchorEnglishRelativeDates(ko, { now, dayWords }).text : ko;
};

/**
 * 도구가 적어 준 이름(글·일정 제목 등)은 그대로 둔 채 fix를 돌린다. 이름 안의 날짜에 요일을 끼우거나
 * 고치면 실제와 다른 제목이 된다(2026-12-12 이슈 #791: 「기말고사 최종 점검(12/15 업데이트)」 → 「(12/15(화) 업데이트)」).
 * 긴 이름부터 자리표로 바꿔 두고, 손본 뒤 되돌린다.
 */
export const keepingNames = (text, names, fix) => {
  const list = [...new Set((names || []).map(String).filter((name) => name.length >= 3))].sort((a, b) => b.length - a.length);
  let masked = String(text || "");
  const used = [];
  for (const name of list) {
    if (!masked.includes(name)) continue;
    const mark = `\uE000${used.length}\uE001`;
    masked = masked.split(name).join(mark);
    used.push(name);
  }
  if (!used.length) return fix(masked);
  return fix(masked).replace(/\uE000(\d+)\uE001/g, (_m, i) => used[Number(i)] ?? "");
};

/** 대화 답: 지금 읽으므로 "내일"은 두고, 주+요일 말과 요일만 맞춘다. 같은 문단이 두 번 나오면 하나만 남긴다. */
export const polishAnswer = (text, { now = new Date(), labels, keep = [] } = {}) =>
  chatMarkdown(dropRepeatedParagraphs(keepingNames(plainWords(text, labels), keep, (body) => groundDates(body, now, false))));

const echoKey = (text) => String(text || "").replace(/[\s.,!?·…'"“”‘’()「」*_`~:;-]/g, "").toLowerCase();
const MIN_ECHO = 12;

/**
 * 답 말풍선이 초안 카드의 본문을 다시 적었으면 그 줄을 지운다. 카드가 이미 본문을 보여 준다
 * (2026-12-11 9차 측정: 영어 공지 본문이 말풍선과 카드에 두 번). 본문 줄이 둘 이상 겹칠 때만 지운다
 * (제목 한 줄을 인용한 것은 둔다). 다 지워지면 원래 답을 둔다.
 */
export const dropDraftEcho = (answer, draftText) => {
  const text = String(answer || "");
  const body = echoKey(draftText);
  if (!text.trim() || body.length < MIN_ECHO * 2) return text;
  const lines = text.split("\n");
  const echoed = lines.map((line) => {
    const key = echoKey(line);
    return key.length >= MIN_ECHO && body.includes(key);
  });
  if (echoed.filter(Boolean).length < 2) return text;
  const kept = lines.filter((_line, i) => !echoed[i]).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return kept || text;
};

const DRAFT_FIELDS = { document: "content", activity: "description" };

/**
 * 문서·활동 초안: 나중에 읽히므로 "내일·모레"에도 날짜를 붙인다.
 * 다만 활동과 수업 계획안·활동지·양식처럼 여러 번 쓰는 자료의 "오늘"은 쓰이는 날이라 그대로 둔다.
 * 그 밖의 문서에서 올해가 아닌 날짜에는 해를 붙인다(core/koDates.yearOnOtherYearDates).
 */
export const polishDraft = (draft, { now = new Date(), labels, request = "" } = {}) => {
  const field = draft && DRAFT_FIELDS[draft.kind];
  if (!field || typeof draft[field] !== "string") return draft;
  const reusable = draft.kind === "activity" || isReusableMaterial({ title: draft.title });
  // 사용자가 해 없이 준 날짜는 가까운 해다. 초안이 다른 해로 적었으면 요일 맞추기 앞에서 고친다.
  const given = restateGivenYears(plainWords(draft[field], labels), request, now).text;
  const grounded = groundDates(given, now, true, !reusable);
  // 한 번 쓰고 나중에 읽히는 문서는 해가 바뀌는 날짜에 해를 적는다(여러 번 쓰는 자료·활동은 그대로).
  // 기록(회의록)은 올해 날짜에도 해를 적고 날짜 꼴을 하나로 맞춘다.
  const text = reusable
    ? grounded
    : isDatedRecord({ title: draft.title })
      ? // 기록(회의록)은 담당이 적힌 결정이 있으면 할 일 표도 코드가 지킨다(core/actionItems).
        withActionTable(recordDates(grounded, now).text)
      : yearOnOtherYearDates(grounded, now).text;
  // 문서도 화면에서 마크다운으로 그려지므로 한글에 붙은 굵게 표시가 닫히게 한다.
  const shown = fixCjkEmphasis(text);
  return shown === draft[field] ? draft : { ...draft, [field]: shown };
};

const WEEKEND_WORDS = /주말|토요일|일요일|토욜|일욜/;

/**
 * 만든 초안이나 확인 카드에 주말 날짜가 있으면 답 끝에 붙일 한 줄. 붙일 것이 없으면 "".
 * 사용자가 주말을 직접 말했거나 요청이 가리킨 오늘이거나 답이 이미 주말을 짚었으면 붙이지 않는다.
 * 모델에게 "주말이면 짚으라"는 규칙을 더 얹지 않고 코드가 날짜를 보고 정한다(2026-12-11 5차 측정).
 * cardWeekend는 쓰기 도구가 저장할 값으로 센 카드의 주말 날짜다. 주면 카드 글을 훑지 않는다
 * (2026-12-12 측정: "매주 월요일, 1월 31일(일)까지" 카드의 반복 끝 날짜를 주말 일정으로 짚었다).
 * @param {{ message?: string, answer?: string, draft?: object|null, confirmation?: { summary?: string }|null,
 *   cardWeekend?: Array<{ t: number, label: string }>, now?: Date }} input
 */
export const weekendNote = ({ message = "", answer = "", draft = null, confirmation = null, cardWeekend, now = new Date() } = {}) => {
  const field = draft && DRAFT_FIELDS[draft.kind];
  const texts = [field && typeof draft[field] === "string" ? draft[field] : "", confirmation?.summary || ""];
  // 말이나 글에 주말이 이미 나오면 알고 잡은 날이다("주말 학습 계획", "토요일 행사").
  if ([message, answer, ...texts].some((text) => WEEKEND_WORDS.test(String(text || "")))) return "";
  // 요청이 가리킨 오늘(이나 지난날)은 사용자가 지금 겪는 날이라 묻지 않는다. "내일"이 토요일인 것은 여전히 짚는다.
  // 2026-12-12 측정: 토요일에 "오늘 협의회 메모"를 정리하자 회의 일시 12월 12일(토)을 주말이라고 되물었다.
  // 오늘은 언제나 뺀다: 문서의 발행일·작성일은 쓰는 날이다(#728, 토요일에 쓴 안내문의 발행일을 다음 월요일로 옮겼던 까닭).
  const seen = new Set([kstToday(now), ...mentionedDates(message, now).filter((t) => t <= kstToday(now))]);
  const labels = [];
  const counted = Array.isArray(cardWeekend);
  const found = [
    ...weekendDates(texts[0], now),
    ...(counted ? cardWeekend : weekendDates(texts[1], now)),
  ];
  for (const { t, label } of found) {
    if (seen.has(t)) continue;
    seen.add(t);
    labels.push(label);
  }
  if (!labels.length) return "";
  return `주말에 잡힌 날짜가 있어요: ${labels.slice(0, 4).join(", ")}. 의도한 날짜인지 확인해 주세요.`;
};

// 일정 추가 카드의 "15:00 ~ 16:00".
const EVENT_RANGE = /일정.*?(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2}).*추가/;

/**
 * 사용자가 끝 시각을 말하지 않았는데 일정 추가 카드에 끝 시각이 잡혔으면 답 끝에 붙일 한 줄. 없으면 "".
 * 9차 측정까지 "내일 오후 3시에 학부모 상담"이 말없이 15:00~16:00으로 잡혔다(도구 기본 1시간이거나 모델이 정함).
 * 누가 정했든 사용자가 정하지 않은 값이므로 코드가 짚는다. 답이 이미 끝 시각·1시간을 말했으면 붙이지 않는다.
 * @param {{ message?: string, answer?: string, confirmation?: { summary?: string }|null }} input
 */
export const assumedEndNote = ({ message = "", answer = "", confirmation = null } = {}) => {
  const range = String(confirmation?.summary || "").match(EVENT_RANGE);
  if (!range || END_WORDS.test(String(message || ""))) return "";
  if (/끝\s*시각|종료\s*시각|1\s*시간|한\s*시간/.test(String(answer || ""))) return "";
  const [h1, m1] = range[1].split(":").map(Number);
  const [h2, m2] = range[2].split(":").map(Number);
  const minutes = h2 * 60 + m2 - (h1 * 60 + m1);
  if (minutes <= 0) return "";
  const length = lengthWords(minutes);
  return `끝 시각은 말씀하지 않으셔서 ${length}(${range[2]}까지)으로 잡았어요. 다르면 끝 시각을 알려 주세요.`;
};

// 사용자가 자기를 가리킨 말: "내가 담임이거나", "나는 1학년", "내 수업".
const USER_SELF = /(?:^|[^가-힣])(?:내가|나는|난|나도|내)\s+((?:[가-힣]+\s*){1,3})/g;
// 답 속 Alter의 1인칭: "제가 …", "저는 …", "제 …"
const ANSWER_SELF = /(^|[^가-힣*])(\*{0,2})(제가|저는|저도|제)(\*{0,2})\s+((?:[가-힣]+\s*){1,3})/g;

/**
 * 사용자가 "내가 담임이거나 가르치는 학생"이라고 물으면 답은 사용자를 주어로 해야 한다.
 * 저가 모델은 이 "나"를 자기("제가 담임이거나…")로 옮기곤 한다(2026-12-11 4·6차 측정, 프롬프트 규칙으로는 흔들림).
 * 사용자가 자기에 대해 쓴 말이 답의 "제가·저는·제" 바로 뒤에 다시 나오면 그 1인칭을 사용자로 바꾼다.
 * "제가 정리했어요"처럼 Alter 자신이 한 일은 사용자 말과 겹치지 않아 그대로 둔다.
 * @param {string} answer
 * @param {{ message?: string, student?: boolean }} [input]
 */
// Alter는 수업·반을 맡지 않는다. "제가 맡은 창의융합", "제 수업"은 사용자 것이다
// (2026-12-11 하루 평가 8번: 교환 문의 답에서 "제가 맡은 창의융합 프로젝트"). "제가 수업 자료를 찾았어요"는 Alter가 한 일이라 두고,
// 맡다·담당·가르치다 앞의 "제가"와 수업·반 앞의 "제"만 바꾼다.
const ROLE_SELF = /(^|[^가-힣*])(제가|저는)\s+(맡은|맡고|맡아|담당|가르치|가르친)/g;
const ROLE_OWN = /(^|[^가-힣*])제\s+(수업|반|학급|담임\s*반|시간표)(?=[\s,.을를은는이가의도에])/g;

const roleAsUser = (answer, who) =>
  String(answer || "")
    .replace(ROLE_SELF, (whole, lead, self, verb) => `${lead}${who}${self === "저는" ? "은" : "이"} ${verb}`)
    .replace(ROLE_OWN, (whole, lead, noun) => `${lead}${who}의 ${noun}`);

// 답장 초안은 선생님이 받는 사람에게 쓰는 말이라 "제 수업"이 맞다. 따옴표 속 글, 인용 줄(>),
// "답장 초안" 같은 이름표 줄 뒤의 글은 1인칭을 바꾸지 않는다(2026-12-12 하루 평가 8번: 동료에게 보낼 초안의
// "제 수업"이 "선생님의 수업"으로 바뀌어 받는 사람 수업으로 읽혔다).
const DRAFT_LABEL_LINE = /^[ \t]*(?:[-*][ \t]*)?(?:\*\*)?[ \t]*(?:[가-힣]+[ \t]*)?초안[ \t]*(?:\*\*)?[ \t]*[:：]?[ \t]*(?:\*\*)?[ \t]*$/m;
const QUOTED = /“[^”]*”|"[^"\n]{6,}"|^[ \t]*>.*$/gm;
const outsideDraft = (text, fn) => {
  const value = String(text || "");
  const label = value.match(DRAFT_LABEL_LINE);
  const head = label ? value.slice(0, label.index + label[0].length) : value;
  const tail = label ? value.slice(label.index + label[0].length) : "";
  let out = "";
  let at = 0;
  for (const m of head.matchAll(QUOTED)) {
    out += fn(head.slice(at, m.index)) + m[0];
    at = m.index + m[0].length;
  }
  return out + fn(head.slice(at)) + tail;
};

export const userAsSubject = (answer, options = {}) => outsideDraft(answer, (part) => userAsSubjectPart(part, options));

const userAsSubjectPart = (answer, { message = "", student = false } = {}) => {
  answer = student ? String(answer || "") : roleAsUser(answer, "선생님");
  const stems = new Set();
  for (const m of String(message || "").matchAll(USER_SELF)) {
    for (const word of m[1].trim().split(/\s+/)) if (word.length >= 2) stems.add(word.slice(0, 2));
  }
  if (!stems.size) return String(answer || "");
  const who = student ? "본인" : "선생님";
  const to = { 제가: `${who}이`, 저는: `${who}은`, 저도: `${who}도`, 제: `${who}의` }; // 조사 고정: 본인·선생님
  return String(answer || "").replace(ANSWER_SELF, (whole, lead, open, self, close, rest) => {
    const words = rest.trim().split(/\s+/);
    return words.some((word) => stems.has(word.slice(0, 2))) ? `${lead}${open}${to[self]}${close} ${rest}` : whole;
  });
};
