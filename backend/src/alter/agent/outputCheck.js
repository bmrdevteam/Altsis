/**
 * 사용자에게 나가는 글의 마지막 손질. 모델에게 규칙을 더 얹지 않고 코드가 보장한다.
 * - 날짜(core/koDates): 틀린 요일은 고치고 빠진 요일은 붙인다. "다음 주 금요일"처럼 읽는 날에 따라
 *   바뀌는 말 뒤에는 실제 날짜를 붙인다. 초안은 나중에 읽히므로 "내일·모레"에도 붙인다.
 * - 내부 말: 도구 이름은 그 라벨로, '도구 결과' 같은 말은 사용자 말로 바꾼다.
 * 도구 이름은 실행 목록에서 받는다(agent 코드에 도구 이름을 쓰지 않는다).
 */

import { clearDeadline, plainWeekday } from "../core/dateBound.js";
import { isDatedRecord, isReusableMaterial } from "../core/docContracts.js";
import {
  DAY_WORDS,
  anchorRelativeDates,
  fixRelativeDateMismatch,
  groundWeekdays,
  recordDates,
  yearOnOtherYearDates,
} from "../core/koDates.js";
import { quotedWrongDays, restateGivenYears } from "../core/givenYears.js";
import { dropFalseMarks } from "../core/unwrittenEdit.js";
import { anchorEnglishRelativeDates } from "../core/enDates.js";
import { withActionTable } from "../core/actionItems.js";
import { particle } from "../core/particle.js";
import { dropRepeatedParagraphs } from "../core/answerFacts.js";
import { chatMarkdown, fixCjkEmphasis } from "../core/answerFormat.js";
import { amountWords } from "../../utils/hangulAmount.js";
import { spaceItems } from "../core/itemLines.js";
import { evenTableRules } from "../core/tableRule.js";
import { rightRounding } from "../core/roundingWords.js";
import { proseField } from "../core/webPage.js";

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
  // 괄호에 넣은 도구 입력 칸("(`publish: true`)")도 모델에게 준 말이 샌 것이다(2026-12-17 회귀 측정).
  [/[ \t]*\(`[a-z][A-Za-z_]*\s*:\s*[^`\n]{1,40}`\)/g, ""],
  // 모델이 도구를 부르는 대신 호출 꼴을 답 글로 쓴 것("<default_api:일정 추가 date=…>…</default_api:…>",
  // 2026-12-17 daybrief db-block-time). 카드는 따로 떠 있으니 호출 글은 지운다.
  [/[ \t]*<(default_api|functions)\b[^>]*>(?:[^<]*<\/\1\b[^>]*>)?/g, ""],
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
// forDoc은 나중에 읽히는 문서라는 뜻이다. 사용자가 「오늘·내일」 같은 말을 하지 않았는데 문서에 나온 「오늘」은
// 읽는 사람의 날(수업 날·앱을 연 날)이라, 문서를 쓴 날짜를 붙이면 틀린다(학생 안내 문구 「오늘(12월 27일) 토론의 목표」).
const SAYS_DAY = new RegExp(`${Object.keys(DAY_WORDS).join("|")}|\\b(?:today|tomorrow|yesterday)\\b`, "i");
const groundDates = (text, now, forDoc, relative = true, zone = undefined, said = "", told = said) => {
  const grounded = plainWeekday(groundWeekdays(fixRelativeDateMismatch(text, now, zone).text, { now, zone, insertMissing: true, said, told }).text);
  if (!relative) return grounded;
  const dayWords = forDoc && SAYS_DAY.test(said);
  const ko = anchorRelativeDates(grounded, { now, zone, dayWords }).text;
  // 영어 상대 날짜는 나중에 읽히는 문서에서만 붙인다(대화 답은 지금 읽는다).
  return forDoc ? anchorEnglishRelativeDates(ko, { now, zone, dayWords }).text : ko;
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

/**
 * 대화 답: 지금 읽으므로 "내일"은 두고, 주+요일 말과 요일만 맞춘다. 같은 문단이 두 번 나오면 하나만 남긴다.
 * heard는 앞에서 오간 글(해를 찾는다), told는 그 가운데 사용자가 한 말만이다. Alter가 만든 점검표의 「…을 …한 기록」을 사용자가 겪은 일로 읽어,
 * 다음 해 「5월 5일(수)」이 답에서만 지난해 요일 「(화)」가 됐다(2026-12-29 ch-36a 여덟 판).
 */
export const polishAnswer = (text, { now = new Date(), zone = undefined, labels, keep = [], request = "", heard = "", told = heard } = {}) =>
  chatMarkdown(dropRepeatedParagraphs(keepingNames(amountWords(rightRounding(plainWords(text, labels))), [...keep, ...quotedWrongDays(request, now, zone)], (body) => groundDates(restateGivenYears(body, request, now, zone, { proven: true, heard, told }).text, now, false, true, zone, `${request}\n${heard}`, `${request}\n${told}`))));

const echoKey = (text) => String(text || "").replace(/[\s.,!?·…'"“”‘’()「」*_`~:;-]/g, "").toLowerCase();
const MIN_ECHO = 12;

const isRow = (line) => line.trim().startsWith("|");
/** 표의 줄이 반 넘게 겹치면 표를 통째로 본다: 겹친 줄만 지우니 구분 줄 「|---|---|」만 남았다(2026-12-26 teacher 7차). */
const wholeTables = (lines, echoed) => {
  const out = [...echoed];
  for (let i = 0; i < lines.length; i += 1) {
    if (!isRow(lines[i])) continue;
    let end = i;
    while (end < lines.length && isRow(lines[end])) end += 1;
    const rows = lines.slice(i, end).flatMap((line, k) => (/^[\s|:-]+$/.test(line) ? [] : [echoed[i + k]]));
    if (rows.filter(Boolean).length * 2 > rows.length) out.fill(true, i, end);
    i = end;
  }
  return out;
};

/** 소제목·가로줄처럼 본문을 받치는 줄. 통째로 굵은 줄도 소제목으로 쓴다. */
const isFrame = (line) => /^\s*(?:#{1,6}\s.*|\*\*[^*]+\*\*:?|[-*_]{3,})\s*$/.test(line);
/**
 * 다시 적은 본문 덩어리. 긴 줄만 지우면 「준비물 - 폐액통」·「⑤ 두 지점의 시각은 같다」 같은 짧은 줄과 소제목, 가로줄만 남아
 * 답이 깨져 보였다(2026-12-29 ch-19c·20b). 지운 줄에 이어진 짧은 줄과 소제목도 함께 지운다. 본문에 없는 문장은 남긴다.
 */
const echoedBlock = (lines, keys, echoed, body) => {
  const loose = lines.map((line, i) => echoed[i] || !line.trim() || isFrame(line) || (keys[i].length < MIN_ECHO && body.includes(keys[i])));
  const out = [...echoed];
  for (let start = 0; start < lines.length; start += 1) {
    if (!loose[start]) continue;
    let end = start;
    while (end < lines.length && loose[end]) end += 1;
    if (echoed.slice(start, end).some(Boolean)) out.fill(true, start, end);
    start = end;
  }
  return out;
};

/**
 * 답 말풍선이 초안 카드의 본문을 다시 적었으면 그 줄을 지운다. 카드가 이미 본문을 보여 준다
 * (2026-12-11 9차 측정: 영어 공지 본문이 말풍선과 카드에 두 번). 겹친 줄이 본문의 반을 넘을 때만 본문을 다시 적은 것으로 본다.
 * 핵심 몇 줄을 뽑아 알린 답에서 겹친 줄만 지우면 「세 가지는 다음과 같습니다」 아래에 하나만 남았다(#2830). 다 지워지면 원래 답을 둔다.
 */
export const dropDraftEcho = (answer, draftText) => {
  const text = String(answer || "");
  const body = echoKey(draftText);
  if (!text.trim() || body.length < MIN_ECHO * 2) return text;
  const lines = text.split("\n");
  const keys = lines.map(echoKey);
  const echoed = wholeTables(lines, keys.map((key) => key.length >= MIN_ECHO && body.includes(key)));
  const copied = keys.reduce((sum, key, i) => sum + (echoed[i] ? key.length : 0), 0);
  if (copied * 2 < body.length) return text;
  const inBlock = echoedBlock(lines, keys, echoed, body);
  const kept = lines.flatMap((line, i) => (!inBlock[i] ? [line] : i > 0 && !inBlock[i - 1] ? [""] : [])).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return kept || text;
};

// 「끝.」 앞에 빈 줄이 여섯 개 남은 기안이 있었다(2026-12-26 teacher 8차 측정).
const BLANK_RUN = /\n(?:[ \t]*\n){3,}/g;

const END = "끝.";
/** 고쳐 쓰면서 맺는 문단을 한 번 더 붙인 글은 하나만 남긴다(2026-12-31 「많은 참여 부탁드립니다. 감사합니다.」 두 번). 표와 쓰는 칸은 그대로 둔다. */
const LAST_MIN = 8;
const closeOnce = (text) => {
  const parts = text.trimEnd().split(/\n{2,}/);
  const last = parts.at(-1).trim();
  return parts.length > 2 && last.length >= LAST_MIN && !/[|_]/.test(last) && parts.at(-2).trim() === last ? parts.slice(0, -1).join("\n\n") : text;
};

/** 글 맨 끝의 「끝. 끝.」을 하나로. 고쳐 쓸 때 끝 표시를 한 번 더 붙인 기안이 되풀이됐다(#3223). */
const endOnce = (text) => {
  let body = text.trimEnd();
  let cut = body.endsWith(END) ? body.slice(0, -END.length).trimEnd() : "";
  while (cut.endsWith(END)) {
    body = cut;
    cut = body.slice(0, -END.length).trimEnd();
  }
  return body === text.trimEnd() ? text : body;
};

/**
 * 문서·활동 초안: 나중에 읽히므로 사용자가 말한 "내일·모레"에도 날짜를 붙인다.
 * 다만 활동과 수업 계획안·활동지·양식처럼 여러 번 쓰는 자료의 "오늘"은 쓰이는 날이라 그대로 둔다.
 * 그 밖의 문서에서 올해가 아닌 날짜에는 해를 붙인다(core/koDates.yearOnOtherYearDates).
 */
export const polishDraft = (draft, { now = new Date(), zone = undefined, labels, request = "", heard = "" } = {}) => {
  const field = proseField(draft);
  if (!field || typeof draft[field] !== "string") return draft;
  const reusable = draft.kind === "activity" || isReusableMaterial({ title: draft.title });
  // 사용자가 해 없이 준 날짜는 가까운 해다. 초안이 다른 해로 적었으면 요일 맞추기 앞에서 고친다.
  const given = restateGivenYears(plainWords(draft[field], labels), request, now, zone, { heard }).text;
  const grounded = groundDates(given, now, true, !reusable, zone, `${request}\n${heard}`);
  // 한 번 쓰고 나중에 읽히는 문서는 해가 바뀌는 날짜에 해를 적는다(여러 번 쓰는 자료·활동은 그대로).
  // 기록(회의록)은 올해 날짜에도 해를 적고 날짜 꼴을 하나로 맞춘다.
  const text = reusable
    ? grounded
    : isDatedRecord({ title: draft.title })
      ? // 기록(회의록)은 담당이 적힌 결정이 있으면 할 일 표도 코드가 지킨다(core/actionItems).
        withActionTable(recordDates(grounded, now, zone).text)
      : yearOnOtherYearDates(grounded, now, zone, request).text;
  // 문서도 화면에서 마크다운으로 그려지므로 한글에 붙은 굵게 표시가 닫히게 한다.
  const shown = closeOnce(endOnce(clearDeadline(amountWords(fixCjkEmphasis(rightRounding(evenTableRules(draft.kind === "activity" ? dropFalseMarks(text) : spaceItems(dropFalseMarks(text)))))).replace(BLANK_RUN, "\n\n"))));
  return shown === draft[field] ? draft : { ...draft, [field]: shown };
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
const ROLE_SELF = /(^|[^가-힣*])(제가|저는)\s+((?:[가-힣]+로\s+)?(?:맡은|맡고|맡아|담당|가르치|가르친))/g;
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
