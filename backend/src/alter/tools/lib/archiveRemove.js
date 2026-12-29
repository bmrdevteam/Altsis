/**
 * 학생 기록(학교 기록 양식)에서 지울 것을 정한다(remove_student_records의 계산 부분, DB 없이 시험한다).
 *
 * #1252: Alter로 기록 한 줄을 잘못 넣으면 되돌리기가 화면으로만 나갔다(학생 필터를 먼저 골라야 줄이 보이는 화면).
 * 넣기(save_student_records)와 같은 항목·학생·칸 판정을 쓰고, 여러 줄 기록은 줄 번호(1부터)·마지막 줄·글 일부로,
 * 한 줄 기록은 칸 이름으로 고른다. 어느 줄인지 모르면 지우지 않고 그 학생의 줄을 번호와 함께 돌려준다.
 */

import { say, sayJoin } from "../../core/say.js";
import crypto from "node:crypto";
import { withoutRowIds } from "../../../services/archiveMerge.js";
import { isArrayItem, matchArchiveStudent, writableArchiveFields } from "./archiveWrite.js";
import { isEmptyValue, matchField } from "./evaluationWrite.js";

const idText = (value) => String(value?._id ?? value ?? "");
const cellText = (value) => (value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value)).trim();
const ROW_TEXT_MAX = 80;

/** 여러 줄 기록의 한 줄을 사람이 읽는 글로: 칸 값만 차례로(빈 칸은 뺌). */
export const archiveRowText = (item, row) => {
  const labels = (Array.isArray(item?.fields) ? item.fields : []).map((field) => field?.label).filter(Boolean);
  const parts = (labels.length ? labels : Object.keys(row || {})).map((label) => cellText(row?.[label])).filter(Boolean);
  const text = parts.join(" · ") || "(빈 줄)";
  return text.length > ROW_TEXT_MAX ? `${text.slice(0, ROW_TEXT_MAX - 1)}…` : text;
};

const listRows = (item, list) => list.map((row, index) => `${index + 1}) ${archiveRowText(item, row)}`).slice(0, 10).join(" / ");

/** 지울 줄 번호(0부터). 고르지 못하면 { problem }. */
const pickRows = (item, list, entry) => {
  if (!list.length) return { problem: ["NO_CHANGE", "이 기록에 줄이 없습니다"] };
  const asked = [...new Set((entry.rows || []).map(Number))];
  if (asked.length) {
    const bad = asked.filter((no) => !Number.isInteger(no) || no < 1 || no > list.length);
    if (bad.length) return { problem: ["NO_SUCH_ROW", `${bad.join(", ")}번 줄이 없습니다(지금 ${list.length}줄: ${listRows(item, list)})`] };
    return { indexes: asked.map((no) => no - 1) };
  }
  if (entry.last) return { indexes: [list.length - 1] };
  const said = String(entry.match || "").trim();
  if (said) {
    const hits = withoutRowIds(list).map((row, index) => (archiveRowText(item, row).includes(said) || Object.values(row || {}).some((value) => cellText(value).includes(said)) ? index : -1)).filter((index) => index >= 0);
    if (hits.length === 1) return { indexes: hits };
    if (!hits.length) return { problem: ["NO_SUCH_ROW", `「${said}」 글이 든 줄이 없습니다(지금 ${list.length}줄: ${listRows(item, list)})`] };
    return { problem: ["AMBIGUOUS_ROW", `「${said}」 글이 든 줄이 ${hits.length}개입니다. 줄 번호(rows)로 골라야 합니다: ${listRows(item, list)}`] };
  }
  if (list.length === 1) return { indexes: [0] };
  return { problem: ["AMBIGUOUS_ROW", `어느 줄인지 정해야 합니다(rows·last·match). 지금 ${list.length}줄: ${listRows(item, list)}`] };
};

/**
 * @param {{ item: object, rows: Array<{ _id, user, studentId, studentName, data }>, entries: Array<{ student: string, rows?: number[], last?: boolean, match?: string, fields?: string[] }>, others?: object[], selfOnly?: boolean }} args
 * @returns {{ changes: Array<{ registration: string, studentName: string, removed: string[], indexes?: number[], fields?: string[], before: string }>, problems: string[], issues: Array<{ code: string, text: string }>, append: boolean }}
 *   before: 카드를 만들 때 본 그 학생의 이 항목 값 전체(누를 때 달라졌으면 지우지 않는다).
 */
export const planArchiveRemoval = ({ item, rows = [], entries = [], others = [], selfOnly = false }) => {
  const append = isArrayItem(item);
  const fields = writableArchiveFields(item);
  const changes = [];
  const problems = [];
  const issues = [];
  const problem = (code, text) => {
    problems.push(text);
    issues.push({ code, text });
  };
  const seen = new Set();
  for (const entry of entries) {
    const who = matchArchiveStudent(rows, entry.student);
    if (who.ambiguous) {
      problem("AMBIGUOUS_STUDENT", `${entry.student}: 같은 이름의 학생이 ${who.ambiguous.length}명이라 학생 아이디로 골라야 합니다`);
      continue;
    }
    if (!who.row) {
      const outside = selfOnly || Boolean(matchArchiveStudent(others, entry.student).row || matchArchiveStudent(others, entry.student).ambiguous);
      problem(outside ? "STUDENT_OUT_OF_SCOPE" : "NO_SUCH_STUDENT", `${entry.student}: ${outside ? (selfOnly ? "자기 기록만 고칠 수 있습니다" : "이 기록을 고칠 수 있는 내 범위 밖의 학생입니다") : "이번 학기 이 학교 학생 중 맞는 학생이 없습니다"}`);
      continue;
    }
    const registration = idText(who.row);
    if (seen.has(registration)) {
      problem("DUPLICATE", `${who.row.studentName}: 한 학생은 한 번만 적어 주세요(지울 줄은 rows에 함께)`);
      continue;
    }
    seen.add(registration);
    const current = who.row.data;
    const before = JSON.stringify(current ?? null);
    const name = who.row.studentName;
    if (append) {
      const list = Array.isArray(current) ? current : [];
      const picked = pickRows(item, list, entry);
      if (picked.problem) {
        problem(picked.problem[0], `${name}: ${picked.problem[1]}`);
        continue;
      }
      const indexes = [...picked.indexes].sort((a, b) => a - b);
      changes.push({ registration, studentName: name, indexes, removed: indexes.map((index) => `${index + 1}번 줄: ${archiveRowText(item, list[index])}`), before });
      continue;
    }
    const value = current && typeof current === "object" && !Array.isArray(current) ? current : {};
    const named = (entry.fields || []).map((said) => ({ said, hit: matchField(fields, said) }));
    const wrong = named.filter((one) => !one.hit.field);
    if (wrong.length) {
      problem("NO_SUCH_FIELD", `${name}: ${wrong.map((one) => one.said).join(", ")} 칸이 없습니다(지울 수 있는 칸: ${fields.map((field) => field.label).join(", ")})`);
      continue;
    }
    const labels = (named.length ? named.map((one) => one.hit.field.label) : fields.map((field) => field.label)).filter((label) => !isEmptyValue(value[label]));
    if (!labels.length) {
      problem("NO_CHANGE", `${name}: 지울 값이 없습니다(이미 빈 칸)`);
      continue;
    }
    changes.push({ registration, studentName: name, fields: [...new Set(labels)], removed: [...new Set(labels)].map((label) => `${label} ${cellText(value[label])}`), before });
  }
  return { changes, problems, issues, append };
};

/** 지운 뒤의 값: 여러 줄 기록은 고른 줄을 빼고, 한 줄 기록은 고른 칸을 비운다. */
export const nextRemovedData = (item, current, change) => {
  if (isArrayItem(item)) {
    const drop = new Set(change.indexes || []);
    return (Array.isArray(current) ? current : []).filter((_, index) => !drop.has(index));
  }
  const base = current && typeof current === "object" && !Array.isArray(current) ? current : {};
  return { ...base, ...Object.fromEntries((change.fields || []).map((label) => [label, ""])) };
};

/** 카드를 만들 때 본 그 학생들의 값 전체. 누를 때 다르면(그새 줄이 늘거나 바뀌면) 지우지 않는다. */
export const archiveRemovalPin = (changes = []) =>
  crypto
    .createHash("sha1")
    .update(
      changes
        .map((one) => `${one.registration}|${one.before}`)
        .sort()
        .join("\n")
    )
    .digest("hex")
    .slice(0, 16);

const CARD_ROWS = 12;

/** 확인 카드: 학생마다 지울 줄·칸과 지금 값. 지우기는 되돌릴 수 없어 위험 표시를 단다. */
export const archiveRemovalCard = ({ changes = [], append = false }) => {
  const fields = changes.slice(0, CARD_ROWS).map((one) => ({ label: one.studentName, value: one.removed.join(" / ").slice(0, 300) }));
  const more = changes.length > CARD_ROWS ? ` ${say("say.note.moreStudentsNamed", { n: changes.length - CARD_ROWS }).text}` : "";
  return {
    danger: true,
    fields,
    note: sayJoin([append ? "고른 줄을 기록에서 뺍니다." : "고른 칸을 빈칸으로 만듭니다.", " 지운 값은 되살릴 수 없습니다.", more]),
  };
};
