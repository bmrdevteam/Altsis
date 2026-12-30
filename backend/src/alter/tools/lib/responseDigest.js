/**
 * 활동 응답을 문항별로 정리한다. No DB.
 *
 * 교사가 "설문 결과 정리해 줘", "퀴즈 몇 번을 많이 틀렸어?"라고 하면 응답 시트를 열어 하나씩 세야 했다
 * (2026-12-12 네 기둥 평가: 응답 읽고 정리 닿지 않음). 세기·평균·정답률은 모델이 아니라 이 코드가 낸다:
 * 저가 모델은 수십 개 답을 받아 직접 세면 틀린다. 모델에게는 센 결과와 서술 답 원문만 넘기고 정리를 맡긴다.
 */

import { gradeQuizRow } from "../../../services/altForms.js";
import { readAnswer } from "../../../services/docResponseText.js";
import { clipWords } from "../../core/text.js";
import { TYPE_LABEL, findQuestion } from "./activityEdit.js";
import { repeatedNames, responseRef } from "./responseRef.js";

const CHOICE = new Set(["radio", "select"]);
const MULTI = new Set(["checkbox", "multiSelect"]);
const NUMERIC = new Set(["number", "rating", "scale", "counter"]);
const TEXT = new Set(["text", "textarea", "link", "docResponse"]);
// 날짜·시각 답은 사람마다 값을 보인다. 전에는 응답 수만 남아, 체험학습 신청 날짜가 기말고사와 겹치는지
// Alter가 볼 수 없었다(2026-12-12 하루 평가 day-advise-approvals).
const WHEN = new Set(["date", "time"]);
const KO_WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const SKIP = new Set(["content", "aiChat", "approval", "circulation"]);

// 서술 답에 쓰는 글자 수. 답이 적으면 하나를 길게, 많으면 짧게 보인다(도구 결과 한도 core/limits.js 안에서).
const TEXT_CHARS = 10_000;
const TEXT_MIN = 160;
const TEXT_MAX = 6_000;

const plain = (field) => (field && typeof field.toObject === "function" ? field.toObject() : { ...field });
const idOf = (field) => String(field?._id ?? "");
const empty = (value) =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

const round1 = (value) => Math.round(value * 10) / 10;
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

/** 보기별 수. 폼의 보기 순서대로, 폼에 없는 답(보기를 바꾼 뒤 남은 답)은 뒤에 붙인다. */
const optionCounts = (field, values) => {
  const counts = new Map((field.options || []).map((one) => [String(one), 0]));
  for (const value of values) {
    for (const one of Array.isArray(value) ? value : [value]) {
      if (empty(one)) continue;
      const key = typeof one === "boolean" ? (one ? "예" : "아니오") : String(one);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return [...counts.entries()];
};

/** "2026-12-17" → "12월 17일(목)". 날짜 꼴이 아니면 그대로. */
export const dateAnswerText = (value) => {
  const text = answerText(value).trim();
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (!m) return text;
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(day.getTime())) return text;
  return `${Number(m[2])}월 ${Number(m[3])}일(${KO_WEEKDAYS[day.getUTCDay()]})`;
};

function answerText(value) {
  if (Array.isArray(value)) return value.map(answerText).join(", ");
  if (value && typeof value === "object") return String(value.originalName || value.name || value.url || value.text || "");
  return String(value ?? "");
}

/** 말에 이 이름(성을 뺀 이름도)이 나오는가. 「[시험] 마루」처럼 앞에 붙은 표시는 뗀다. */
const namedIn = (said, name) => {
  const own = String(name || "").split("]").at(-1).trim();
  return own.length >= 2 && (String(said).includes(own) || (own.length === 3 && String(said).includes(own.slice(1))));
};

/**
 * @param {{ form: object, rows: Array<{ data?: object, _respondentName?: string }>, question?: number|string, textCap?: number }} args
 * @returns {{ error?: string, respondents: number, lines: string[], questions: number, quiz?: object }}
 */
export const digestResponses = ({ form, rows = [], question, textCap, said = "" } = {}) => {
  const all = (form?.fields || []).map(plain);
  let fields = all.map((field, index) => ({ field, number: index + 1 })).filter(({ field }) => !SKIP.has(field.type));
  if (question !== undefined && question !== null && question !== "") {
    const hit = findQuestion(all, question);
    if (hit.error) return { error: hit.error, respondents: rows.length, lines: [], questions: 0 };
    fields = [{ field: all[hit.index], number: hit.index + 1 }];
  }
  const cap = textCap ?? (fields.length === 1 ? 40 : 12);
  const data = rows.map((row) => row?.data || {});
  // 여러 번 응답을 받는 활동이면 응답 수와 사람 수가 다르다. 그때는 "명" 대신 "개"로 센다.
  const people = new Set(rows.map((row) => String(row?._respondent ?? row?._respondentName ?? ""))).size;
  const unit = people === rows.length ? "명" : "개";
  // 같은 사람의 응답이 여럿이면 이름 옆에 응답 번호를 붙여, 응답 하나를 채점·결재할 때 그 번호로 고르게 한다(#2753).
  const twice = repeatedNames(rows);
  const nameOf = (row) => `${clipWords(row?._respondentName || "이름 없음", 20)}${twice.has(row?._respondentName) ? `(응답 ${responseRef(row)})` : ""}`;
  const texts = fields.filter(({ field }) => TEXT.has(field.type) || !field.type);
  // 사용자가 이름을 부른 학생이 있으면 그 학생의 답에 자리를 몰아 준다. 다섯 명 가운데 한 명을 물었는데 모두 똑같이 나눠,
  // 그 학생이 뒤에 쓴 해결 방안이 잘렸다(2026-12-30 tc-grade-read).
  const called = rows.map((row) => namedIn(said, row?._respondentName));
  const some = called.some(Boolean) && !called.every(Boolean);
  const wide = (index) => !some || called[index];
  const countOf = (pick) => texts.reduce((sum, { field }) => sum + Math.min(cap, data.filter((one, index) => pick(index) && !empty(one[idOf(field)])).length), 0);
  const spare = TEXT_CHARS - (some ? countOf((index) => !wide(index)) * TEXT_MIN : 0);
  const each = Math.min(TEXT_MAX, Math.max(TEXT_MIN, Math.floor(spare / Math.max(1, countOf(wide)))));
  let cut = false;
  const lines = [];
  const quizFields = all.filter(
    (field) => field.permission !== "owner" && field.correctAnswer !== undefined && field.correctAnswer !== null && Number(field.points) > 0
  );
  // 화면 채점(gradeQuizRow)과 같은 규칙으로 센다. 저장 기본값인 permission이 빠진 문항은 응답자 문항으로 본다.
  const gradeForm = { fields: all.map((field) => ({ permission: "respondent", ...field })) };
  const graded = quizFields.length ? rows.map((row) => gradeQuizRow(gradeForm, row?.data || {}, { now: row?._submittedAt || undefined })) : [];

  for (const { field, number } of fields) {
    const id = idOf(field);
    const values = data.map((one) => one[id]);
    const answered = values.filter((value) => !empty(value));
    const head = `${number}. [${TYPE_LABEL[field.type] || field.type}] ${clipWords(field.label, 80)} · 답 ${answered.length}/${rows.length}`;
    if (CHOICE.has(field.type) || MULTI.has(field.type)) {
      const counts = optionCounts(field, answered);
      const body = counts.map(([label, count]) => `${label} ${count}${unit}(${pct(count, answered.length)}%)`).join(" / ");
      const right =
        quizFields.includes(field) && graded.length
          ? ` · 정답 「${answerText(field.correctAnswer)}」 맞힌 사람 ${graded.filter((g) => g.fieldResults[id]).length}/${rows.length}`
          : "";
      lines.push(`${head}\n   ${body || "답 없음"}${right}`);
      continue;
    }
    if (NUMERIC.has(field.type)) {
      const nums = answered.map(Number).filter(Number.isFinite);
      lines.push(
        nums.length
          ? `${head}\n   평균 ${round1(nums.reduce((a, b) => a + b, 0) / nums.length)} · 가장 낮음 ${Math.min(...nums)} · 가장 높음 ${Math.max(...nums)}`
          : `${head}\n   숫자 답 없음`
      );
      continue;
    }
    if (TEXT.has(field.type) || WHEN.has(field.type) || !field.type) {
      const shown = [];
      const show = (value) => {
        if (field.type === "docResponse") return readAnswer(field, value, Infinity).text || "(양식 그대로, 쓴 내용 없음)";
        return field.type === "date" ? dateAnswerText(value) : answerText(value);
      };
      rows.forEach((row, index) => {
        const value = data[index][id];
        if (empty(value) || shown.length >= cap) return;
        const text = show(value).replace(/\s+/g, " ");
        const room = wide(index) ? each : TEXT_MIN;
        cut = cut || text.trim().length > room;
        shown.push(`   - ${nameOf(row)}: ${clipWords(text, room)}`);
      });
      const more = answered.length > shown.length ? `\n   (나머지 ${answered.length - shown.length}개는 생략, 이 문항만 question에 넣어 다시 부르면 더 봅니다)` : "";
      lines.push(`${head}${shown.length ? `\n${shown.join("\n")}` : ""}${more}`);
      continue;
    }
    lines.push(head);
  }

  let quiz;
  if (graded.length && question === undefined) {
    const total = Math.max(...graded.map((g) => g.total)); // 조건으로 숨은 문항이 있으면 응답마다 다르다
    const scores = graded.map((g) => g.score);
    const avg = scores.length ? round1(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    const hardest = quizFields
      .map((field) => ({ number: all.indexOf(field) + 1, right: graded.filter((g) => g.fieldResults[idOf(field)]).length }))
      .sort((a, b) => a.right - b.right)[0];
    quiz = { total, avg, hardest };
    lines.unshift(
      `퀴즈 점수: 평균 ${avg}/${total}점 · 만점 ${scores.filter((s) => s === total).length}명` +
        (hardest ? ` · 가장 많이 틀린 문항 ${hardest.number}번(맞힌 사람 ${hardest.right}/${rows.length})` : "")
    );
  }
  if (cut) lines.push(`「…」로 끝난 답은 뒤가 더 있습니다. 보이는 데까지만 말하고, 뒤를 없다고 하지 마세요.${fields.length > 1 ? " 그 문항만 question에 넣어 다시 부르면 더 봅니다." : ""}`);
  if (twice.size) lines.push("같은 사람의 응답이 여럿입니다. 그중 하나만 채점·결재하려면 이름 대신 응답 번호(r…)를 넘기세요(grade_responses response, decide_approvals people).");
  return { respondents: rows.length, people, lines, questions: fields.length, ...(quiz ? { quiz } : {}) };
};
