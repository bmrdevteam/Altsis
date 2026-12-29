/**
 * 수업 평가 칸에 넣을 값을 정한다(save_course_evaluations의 계산 부분, DB 없이 시험한다).
 *
 * 2026-12-12까지 Alter는 세특 초안을 만들어도 저장하는 길이 없었다. 초안은 「평가 표에 넣기」로 평가 화면에
 * 옮겨진 뒤 교사가 저장해야 끝났고, "홍길동03 성취도 A로 넣어 줘" 같은 한 칸 입력은 아예 못 했다.
 * 값을 어느 학생·어느 항목에 넣을지, 넣어도 되는 값인지는 모델이 아니라 여기서 정한다.
 *  - 학생: 이 수업 수강생 이름 또는 학생 아이디. 동명이인이면 고르지 않는다.
 *  - 항목: 평가 양식에서 교사가 쓰는 항목만. 항목 이름, 앞부분(멘토 → 멘토평가), 줄임말(세특)로 찾는다.
 *  - 값: 선택 항목은 그 선택지 중 하나, 숫자 항목은 숫자. 글 항목은 앞뒤 공백만 정리하고, 기록 양식 칸의 최대 바이트를 넘으면 막는다.
 *  - 이미 쓴 칸은 덮어쓰라고 했을 때만 바꾼다.
 */

import crypto from "node:crypto";
import { maxBytesOf, utf8Bytes } from "../../../services/archiveFieldLimit.js";
import { isStudentViewField, isTeacherTextField } from "../../../utils/evaluationForm.js";
import { particle } from "../../core/particle.js";
import { listParam, sayParts } from "../../core/say.js";
import { pickTargetLabels } from "./evaluationDraftTarget.js";

export const VALUE_MAX = 3000;

const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const idText = (value) => String(value?._id ?? value ?? "");

export const isEmptyValue = (value) => {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
};

const asText = (value) => (value == null ? "" : typeof value === "string" ? value : String(value));

/** 교사가 글로 쓰는 평가 항목. 학생만 쓰는 칸(자기평가)은 교사가 대신 쓰지 않고, 파일 칸은 글을 넣을 수 없다. */
export const teacherFields = (form = []) => (Array.isArray(form) ? form : []).filter((item) => isTeacherTextField(item));

/** 말한 항목 이름 → 양식 항목 하나. 정확히 같으면 그것, 아니면 앞부분·줄임말로 하나만 맞을 때. */
export const matchField = (fields = [], said = "") => {
  const text = squash(said);
  if (!text) return { none: true };
  const exact = fields.filter((item) => squash(item.label) === text);
  if (exact.length === 1) return { field: exact[0] };
  const labels = fields.map((item) => item.label);
  const picked = pickTargetLabels(labels, said);
  const hits = fields.filter((item) => picked.includes(item.label) || squash(item.label).includes(text));
  if (hits.length === 1) return { field: hits[0] };
  return hits.length ? { ambiguous: hits } : { none: true };
};

/** 말한 학생 → 수강생 한 명. 학생 아이디가 같거나 이름이 같아야 한다. */
export const matchStudent = (rows = [], said = "") => {
  const text = squash(said);
  if (!text) return { none: true };
  const byEnrollment = rows.filter((row) => idText(row) === String(said).trim());
  if (byEnrollment.length === 1) return { row: byEnrollment[0] };
  const byId = rows.filter((row) => squash(row.studentId) === text);
  if (byId.length === 1) return { row: byId[0] };
  const byName = rows.filter((row) => squash(row.studentName) === text);
  if (byName.length === 1) return { row: byName[0] };
  return byName.length > 1 ? { ambiguous: byName } : { none: true };
};

/** 선택·숫자 항목의 값 검사. 글 항목은 그대로. 고친 값 또는 { bad }를 돌려준다. */
export const normalizeValue = (field, raw) => {
  const text = String(raw ?? "").trim();
  if (!text) return { bad: "빈 값" };
  if (field.type === "select") {
    const options = (field.options || []).map((one) => String(one?.text ?? one?.value ?? one));
    const same = options.find((option) => option === text) || options.find((option) => squash(option) === squash(text));
    return same !== undefined ? { value: same } : { bad: `선택지(${options.join("·") || "없음"})에 없는 값` };
  }
  if (field.type === "input-number") {
    return /^-?\d+(\.\d+)?$/.test(text) ? { value: text } : { bad: "숫자가 아님" };
  }
  if (text.length > VALUE_MAX) return { bad: `${VALUE_MAX}자를 넘음` };
  const [bytes, max] = [utf8Bytes(text), maxBytesOf(field)];
  if (max && bytes > max) return { bad: `최대 ${max}바이트를 넘음(지금 ${bytes}바이트, 한글 한 자는 3바이트)` };
  return { value: text };
};

/**
 * @param {{ form: object[], rows: Array<{ _id, studentId, studentName, evaluation }>, entries: Array<{ student: string, label: string, value: string }>, overwrite?: boolean }} args
 * @returns {{ changes: Array<{ enrollment: string, studentName: string, label: string, value: string, before: string }>, kept: Array<{ studentName: string, label: string }>, problems: string[] }}
 */
export const planEvaluationSave = ({ form = [], rows = [], entries = [], overwrite = false }) => {
  const fields = teacherFields(form);
  const allLabels = new Set((Array.isArray(form) ? form : []).map((item) => item?.label).filter(Boolean));
  const changes = [];
  const kept = [];
  const problems = [];
  const seen = new Set();
  for (const entry of entries) {
    const who = matchStudent(rows, entry.student);
    if (who.ambiguous) {
      problems.push(`${entry.student}: 이 수업에 같은 이름이 ${who.ambiguous.length}명이라 학생 아이디로 골라야 합니다`);
      continue;
    }
    if (!who.row) {
      problems.push(`${entry.student}: 이 수업 수강생이 아닙니다`);
      continue;
    }
    const which = matchField(fields, entry.label);
    if (!which.field) {
      const studentOnly = [...allLabels].some((label) => squash(label) === squash(entry.label));
      problems.push(
        which.ambiguous
          ? `${entry.label}: 맞는 항목이 여럿입니다(${which.ambiguous.map((item) => item.label).join(", ")})`
          : studentOnly
            ? `${entry.label}: 학생이 쓰는 항목이라 교사가 대신 쓰지 않습니다`
            : `${entry.label}: 이 학기 평가 양식에 없는 항목입니다(교사 항목: ${fields.map((item) => item.label).join(", ") || "없음"})`
      );
      continue;
    }
    const { field } = which;
    const checked = normalizeValue(field, entry.value);
    if (checked.bad) {
      problems.push(`${who.row.studentName} ${field.label}: ${checked.bad}`);
      continue;
    }
    const key = `${idText(who.row)}|${field.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const before = asText(who.row.evaluation?.[field.label]);
    if (before.trim() === checked.value) continue;
    if (!overwrite && !isEmptyValue(before)) {
      kept.push({ studentName: who.row.studentName, label: field.label });
      continue;
    }
    changes.push({ enrollment: idText(who.row), studentName: who.row.studentName, label: field.label, value: checked.value, before });
  }
  return { changes, kept, problems };
};

/** 카드를 만들 때 본 칸의 지금 값. 누를 때 달라졌으면 저장하지 않는다. */
export const pinOf = (changes = []) =>
  crypto
    .createHash("sha1")
    .update(
      changes
        .map((one) => `${one.enrollment}|${one.label}|${one.before}`)
        .sort()
        .join("\n")
    )
    .digest("hex")
    .slice(0, 16);

/** 학생에게 보이는 항목 이름(카드에 알린다). */
export const studentVisibleLabels = (form = [], labels = []) =>
  (Array.isArray(form) ? form : []).filter((item) => labels.includes(item.label) && isStudentViewField(item)).map((item) => item.label);

const names = (list, max = 5) => {
  const unique = [...new Set(list)];
  return `${unique.slice(0, max).join(", ")}${unique.length > max ? ` 외 ${unique.length - max}명` : ""}`;
};

/** 선택·숫자처럼 짧은 값이면 카드에 값을 그대로 보이고, 글이면 학생 이름과 글자 수만. */
const changeLine = (changes) => {
  const short = changes.every((one) => one.value.length <= 12);
  if (short) return changes.slice(0, 8).map((one) => `${one.studentName} ${one.value}`).join(", ") + (changes.length > 8 ? ` 외 ${changes.length - 8}명` : "");
  return names(changes.map((one) => one.studentName));
};

/** 확인 카드 글(300자 안). 누가 어떤 칸에 무엇을, 덮어쓰는지, 학생에게 보이는지. */
export const saveSummary = ({ classTitle, form, changes, kept = [] }) => {
  const labels = [...new Set(changes.map((one) => one.label))];
  const students = new Set(changes.map((one) => one.enrollment)).size;
  const replaced = changes.filter((one) => !isEmptyValue(one.before)).length;
  const visible = studentVisibleLabels(form, labels);
  const parts = [
    `「${classTitle}」 평가 ${labels.join("·")} 칸에 ${students}명 저장: ${changeLine(changes)}.`,
    replaced ? `이미 쓴 칸 ${replaced}개를 바꿉니다.` : "",
    kept.length ? `이미 쓴 칸 ${kept.length}개는 그대로 둡니다.` : "",
    visible.length ? `${visible.join("·")}${particle(visible[visible.length - 1], "은/는")} 학생 화면에 보이는 항목입니다.` : "",
  ];
  const text = parts.filter(Boolean).join(" ");
  if (text.length > 300) return text.slice(0, 300); // 잘린 글에는 종류를 붙이지 않는다(화면이 원문을 보인다)
  // 글자는 전과 같다. 다른 언어 화면용 조각(이름 목록 값은 「가 값, 나 값 +2」 꼴).
  const short = changes.every((one) => one.value.length <= 12);
  const list = listParam(changes.slice(0, 8).map((one) => (short ? `${one.studentName} ${one.value}` : one.studentName)), short ? changes.length : new Set(changes.map((one) => one.studentName)).size);
  return sayParts(text, [
    ["say.summary.evalSave", { course: classTitle, labels: labels.join("·"), n: students, list }],
    replaced ? ["say.note.evalReplaced", { n: replaced }] : undefined,
    kept.length ? ["say.note.evalKept", { n: kept.length }] : undefined,
    visible.length ? ["say.note.evalVisible", { labels: visible.join("·") }] : undefined,
  ]);
};
