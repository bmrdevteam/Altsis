/**
 * 문서번호 — 학교마다 정한 규칙으로 번호를 만들고 매긴다.
 *
 * 규칙은 `{ format, digits, startMonth }` 셋이다(models/DocIssueSetting.js).
 *  - format: 글자와 자리(`{year}` 연도, `{no}` 순번, `{form}` 양식 이름). 예: "{year}-{no}", "제{year}-{no}호"
 *  - digits: 순번의 0 채우기 자릿수. 0이면 채우지 않는다("2024-206").
 *  - startMonth: 순번을 새로 시작하는 달(1 달력 연도, 3 학년도). 0이면 새로 시작하지 않고 이어 간다.
 * 규칙을 정하지 않은 학교는 처음 값(DEFAULT_RULE)이라 전과 같은 "2026-0001"이다.
 *
 * 이미 발급한 번호는 고치지 않는다. 규칙을 바꾸거나 다음 번호를 정해 겹치게 되면 쓴 번호를 건너뛴다.
 */
import { DocIssue, DocIssueCounter } from "../models/index.js";
import { sentence, sentenceError } from "../messages/sentences.js";
import { DEFAULT_TIME_ZONE, zonedParts } from "../utils/schoolTime.js";

export const DEFAULT_RULE = Object.freeze({ format: "{year}-{no}", digits: 4, startMonth: 1 });
export const RULE_DIGITS = Object.freeze([0, 3, 4]);
export const RULE_START_MONTHS = Object.freeze([1, 3, 0]);
const FORMAT_MAX = 60;
const NEXT_MAX = 9_999_999;
/** 쓴 번호를 건너뛰는 횟수의 끝. 넘으면 다음 번호를 다시 정하게 한다. */
const MAX_SKIPS = 500;
const TOKEN = /\{(year|no|form)\}/g;

/** 저장된 규칙. 없거나 모자라면 처음 값으로 채운다. */
export const readRule = (raw) => ({
  format: typeof raw?.format === "string" && raw.format.includes("{no}") ? raw.format : DEFAULT_RULE.format,
  digits: RULE_DIGITS.includes(raw?.digits) ? raw.digits : DEFAULT_RULE.digits,
  startMonth: RULE_START_MONTHS.includes(raw?.startMonth) ? raw.startMonth : DEFAULT_RULE.startMonth,
});

/**
 * 관리자가 보낸 규칙을 검사한다.
 * @param {unknown} raw
 * @returns {{ ok: true, value: object } | { ok: false, message: string, code: string }}
 */
export const sanitizeRule = (raw) => {
  const format = String(raw?.format ?? "").replace(/\s+/g, " ").trim();
  if (!format || format.length > FORMAT_MAX || (format.match(/\{no\}/g) || []).length !== 1) {
    return { ok: false, ...sentence("docNoNeedsSeq") };
  }
  if (!RULE_DIGITS.includes(raw?.digits) || !RULE_START_MONTHS.includes(raw?.startMonth)) {
    return { ok: false, ...sentence("docNoRuleInvalid") };
  }
  // 연도 없이 해마다 새로 시작하면 이듬해 번호가 지난해와 모두 겹친다.
  if (raw.startMonth !== 0 && !format.includes("{year}")) return { ok: false, ...sentence("docNoNeedsYear") };
  return { ok: true, value: { format, digits: raw.digits, startMonth: raw.startMonth } };
};

/**
 * 그 순간이 드는 셈의 연도. 3월에 새로 시작하면 이듬해 1~2월은 앞 연도다(학년도).
 * @returns {{ year: number, period: number }} year는 번호에 적는 연도, period는 셈을 나누는 열쇠(이어 가면 0)
 */
export const numberPeriod = (rule, at = new Date(), zone = DEFAULT_TIME_ZONE) => {
  const { year, month } = zonedParts(at, zone);
  if (rule.startMonth === 0) return { year, period: 0 };
  const started = month >= rule.startMonth ? year : year - 1;
  return { year: started, period: started };
};

/** 규칙대로 번호 한 개를 글자로. */
export const formatDocNo = (rule, { year, seq, formTitle = "" }) =>
  rule.format.replace(TOKEN, (_, token) => (token === "year" ? String(year) : token === "no" ? String(seq).padStart(rule.digits, "0") : formTitle));

const bump = async (academyId, schoolId, period) =>
  (
    await DocIssueCounter(academyId).findOneAndUpdate(
      { school: schoolId, year: period },
      { $inc: { seq: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    )
  ).seq;
const isUsed = async (academyId, schoolId, no) => Boolean(await DocIssue(academyId).exists({ school: schoolId, no }));

/**
 * 다음 번호를 하나 매긴다. 순번은 원자적으로 늘고, 이미 쓴 번호는 건너뛴다.
 * @param {object} args
 * @param {{ bump: Function, isUsed: Function }} [args.store] 시험용
 * @returns {Promise<string>}
 */
export const takeDocNo = async ({ academyId, schoolId, rule: raw, formTitle, at = new Date(), zone, store = { bump, isUsed } }) => {
  const rule = readRule(raw);
  const { year, period } = numberPeriod(rule, at, zone);
  for (let i = 0; i < MAX_SKIPS; i += 1) {
    const no = formatDocNo(rule, { year, seq: await store.bump(academyId, schoolId, period), formTitle });
    if (!(await store.isUsed(academyId, schoolId, no))) return no;
  }
  throw sentenceError("docNoUsed", undefined, { status: 409 });
};

/**
 * 새로 시작하는 달마다의 번호 연도와 다음 순번(설정 화면). 이어 가기를 처음 고르면 지금 세던 번호의 뒤다.
 * @returns {Promise<Record<string, { year: number, seq: number }>>} 예: { "1": { year: 2026, seq: 207 }, "3": …, "0": … }
 */
export const nextNumbers = async (academyId, schoolId, savedRule, at = new Date(), zone) => {
  const counters = await DocIssueCounter(academyId).find({ school: schoolId }).select("year seq").lean();
  const byPeriod = new Map(counters.map((counter) => [counter.year, counter.seq || 0]));
  const now = byPeriod.get(numberPeriod(readRule(savedRule), at, zone).period) || 0;
  return Object.fromEntries(
    RULE_START_MONTHS.map((startMonth) => {
      const { year, period } = numberPeriod({ startMonth }, at, zone);
      return [startMonth, { year, seq: (byPeriod.get(period) ?? (period === 0 ? now : 0)) + 1 }];
    })
  );
};

/**
 * 다음 순번을 정한다(종이로 매기던 번호의 뒤부터 이어 갈 때, 이어 가기로 바꿀 때).
 * @returns {Promise<{ ok: true } | { ok: false, status: number, message: string }>}
 */
export const setNextSeq = async ({ academyId, schoolId, rule, next, at = new Date(), zone }) => {
  if (!Number.isInteger(next) || next < 1 || next > NEXT_MAX) return { ok: false, status: 400, ...sentence("docNoNextInvalid") };
  const { year, period } = numberPeriod(rule, at, zone);
  // 양식 이름이 든 번호는 양식마다 달라 여기서 알 수 없다. 매길 때 겹치면 건너뛴다.
  if (!rule.format.includes("{form}") && (await isUsed(academyId, schoolId, formatDocNo(rule, { year, seq: next })))) {
    return { ok: false, status: 409, ...sentence("docNoUsed") };
  }
  await DocIssueCounter(academyId).updateOne({ school: schoolId, year: period }, { $set: { seq: next - 1 } }, { upsert: true });
  return { ok: true };
};
