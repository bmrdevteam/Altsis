/**
 * 강의계획서 세부 항목(info)에 넣을 값을 정한다(save_syllabus_info의 계산 부분, DB 없이 시험한다).
 *
 * 2026-12-12 평가·학습 자료 영역 점검: Alter는 강의계획서 초안을 수업 개설·수정 화면에서만 만들었고,
 * 저장은 그 화면의 저장 버튼뿐이었다. "과학 A 강의계획서 평가 방법 칸 채워 줘"는 화면을 열라는 말로 끝났다.
 * 어느 수업·어느 칸에 무엇을 넣을지, 이 사람이 지금 고칠 수 있는지는 모델이 아니라 여기서 정한다.
 *  - 칸: 학기 강의계획서 양식(formSyllabus)의 입력 칸과 고르는 칸(select). 저장 키는 칸 id, 사람이 부르는 이름은 칸 이름.
 *    고르는 칸(등급기준·가치분야 등)은 말한 값을 선택지 하나로 맞춰 그 선택지의 value를 저장한다(#732). 맞는 선택지가 없으면
 *    지어내지 않고 고를 수 있는 값을 돌려준다.
 *  - 이미 쓴 칸은 덮어쓰라고 했을 때만 바꾼다.
 *  - 고칠 수 있는지: 수업 수정 화면과 같은 규칙(controllers/syllabuses updateV2)을 미리 본다.
 *    개설자(멘토 아님)는 승인이 끝났거나 수강생이 있으면 못 고치고, 멘토·학교 관리자는 고칠 수 있다.
 */

import crypto from "node:crypto";
import {
  extractSyllabusChoiceFields,
  extractSyllabusInputFields,
  matchSyllabusChoice,
  readSyllabusChoice,
  readSyllabusInfoValue,
} from "../../../services/aiPromptPolicy.js";

export const SYLLABUS_VALUE_MAX = 6000;

const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const idText = (value) => String(value?._id ?? value ?? "");
const asText = (value) => (value == null ? "" : typeof value === "string" ? value : String(value));

/** 양식의 입력 칸 [{ id, name }]. 초안(글 쓰기) 대상. */
export const syllabusFields = (formSyllabus) => extractSyllabusInputFields(formSyllabus);

/** 저장할 수 있는 칸: 입력 칸 + 고르는 칸 [{ id, name, options }]. */
export const syllabusSaveFields = (formSyllabus) => [
  ...extractSyllabusInputFields(formSyllabus),
  ...extractSyllabusChoiceFields(formSyllabus).filter((field) => field.options.length > 0),
];

const isChoice = (field) => Array.isArray(field?.options);

/** 칸 이름을 「」로 감싼다. 칸 이름에 「. 」가 들어 있으면(「평가계획.멘토. 평가계획」) 목록에서 문장 끝처럼 읽혀 모델이 이름을 잘라 썼다(측정 nc-not-existing). */
const fieldName = (field) => `「${field.name}」`;

/** 칸 이름 목록 글. 고르는 칸은 선택지를 붙인다(모델이 선택지에 없는 값을 지어내지 않게). */
export const syllabusFieldList = (fields = [], max = 12) =>
  fields
    .slice(0, max)
    .map((field) => (isChoice(field) ? `${fieldName(field)}(고르기: ${field.options.slice(0, 8).map((o) => o.text).join(" / ")})` : fieldName(field)))
    .join(", ");

/** 말한 칸 이름 → 양식 칸 하나. 이름·id가 같으면 그것, 아니면 앞부분·포함으로 하나만 맞을 때. */
export const matchSyllabusField = (fields = [], said = "") => {
  const text = squash(String(said ?? "").replace(/[「」]/g, ""));
  if (!text) return { none: true };
  const exact = fields.filter((field) => squash(field.name) === text || squash(field.id) === text);
  if (exact.length === 1) return { field: exact[0] };
  if (exact.length > 1) return { ambiguous: exact };
  const near = fields.filter((field) => {
    const name = squash(field.name);
    return name.length >= 2 && (name.startsWith(text) || name.includes(text) || text.includes(name));
  });
  if (near.length === 1) return { field: near[0] };
  return near.length ? { ambiguous: near } : { none: true };
};

const isFullyConfirmed = (syllabus) => {
  const teachers = Array.isArray(syllabus?.teachers) ? syllabus.teachers : [];
  return teachers.length > 0 && teachers.every((one) => one?.confirmed === true);
};

/**
 * 수업 수정 화면의 저장 규칙을 미리 본다. 막히면 이유, 아니면 "".
 * @param {{ syllabus: object, userId: any, manager?: boolean, permitted?: boolean }} p
 */
export const syllabusEditBlock = ({ syllabus, userId, manager = false, permitted = true }) => {
  if (!permitted) return "이번 학기 강의계획서를 고칠 권한이 없습니다. 권한은 학교 관리자가 정합니다.";
  const me = idText(userId);
  const mentor = (syllabus?.teachers || []).some((one) => idText(one) === me);
  if (mentor || manager) return "";
  if (idText(syllabus?.user) !== me) return "내가 개설했거나 멘토인 수업이 아닙니다.";
  if (isFullyConfirmed(syllabus)) return "승인이 끝난 강의계획서라 개설자는 고칠 수 없습니다. 멘토 선생님이나 학교 관리자가 고칠 수 있습니다.";
  if (Number(syllabus?.count) > 0) return "수강생이 있는 수업이라 개설자는 고칠 수 없습니다. 멘토 선생님이나 학교 관리자가 고칠 수 있습니다.";
  return "";
};

/**
 * @param {{ fields: {id:string,name:string}[], info?: object, entries: {field:string,value:string}[], overwrite?: boolean }} p
 * @returns {{ changes: {id:string,name:string,value:string,before:string}[], kept: string[], problems: string[] }}
 */
export const planSyllabusSave = ({ fields = [], info = {}, entries = [], overwrite = false }) => {
  const changes = [];
  const kept = [];
  const problems = [];
  const seen = new Set();
  for (const entry of entries) {
    const picked = matchSyllabusField(fields, entry.field);
    if (picked.ambiguous) {
      problems.push(`${entry.field}: 이름이 맞는 칸이 여럿입니다(${picked.ambiguous.map(fieldName).join(", ")}). 「」 안 이름을 그대로 쓰세요`);
      continue;
    }
    if (!picked.field) {
      problems.push(`${entry.field}: 강의계획서 양식에 없는 칸입니다`);
      continue;
    }
    const { field } = picked;
    if (seen.has(field.id)) continue;
    if (isChoice(field)) {
      // 고르는 칸은 고르라는 말 자체가 바꾸라는 말이다(덮어쓰기를 따로 묻지 않는다). 확인 카드가 전·후를 보인다.
      const said = asText(entry.value).trim();
      if (!said) continue;
      const chosen = matchSyllabusChoice(field, said);
      const listed = field.options.slice(0, 8).map((o) => o.text).join(" / ");
      if (!chosen.option) {
        problems.push(
          chosen.ambiguous
            ? `${field.name}: '${said}'에 맞는 선택지가 여럿입니다(${chosen.ambiguous.map((o) => o.text).join(" / ")})`
            : `${field.name}: '${said}'는 고를 수 있는 값이 아닙니다(고를 수 있는 값: ${listed}). 양식의 선택지는 학교 관리자가 정합니다`
        );
        continue;
      }
      const now = readSyllabusChoice(info, field);
      if (now.value === chosen.option.value) continue;
      seen.add(field.id);
      changes.push({
        id: field.id,
        name: field.name,
        value: chosen.option.value,
        before: now.value,
        shown: chosen.option.text,
        shownBefore: now.shownOnly ? "" : now.text,
        choice: true,
      });
      continue;
    }
    const value = asText(entry.value).trim();
    if (!value) continue;
    const before = asText(readSyllabusInfoValue(info, field)).trim();
    if (before === value) continue;
    if (before && !overwrite) {
      kept.push(field.name);
      continue;
    }
    seen.add(field.id);
    changes.push({ id: field.id, name: field.name, value, before });
  }
  return { changes, kept, problems };
};

/** 지금 info에 바꾼 칸만 얹는다. 화면(useRegisterAlterSyllabus)처럼 id로 저장하고 옛 이름 키는 지운다. */
export const nextSyllabusInfo = (info = {}, changes = []) => {
  const next = { ...(info && typeof info === "object" ? info : {}) };
  for (const one of changes) {
    next[one.id] = one.value;
    if (one.name && one.name !== one.id && one.name in next) delete next[one.name];
  }
  return next;
};

export const syllabusPinOf = (syllabusId, changes = []) =>
  crypto
    .createHash("sha1")
    .update(JSON.stringify([idText(syllabusId), changes.map((one) => [one.id, one.before, one.value])]))
    .digest("hex");

const clip = (text, max) => {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
};

/** 카드 문장. 칸이 적으면 첫 부분까지, 많으면 칸 이름만. */
export const syllabusSaveSummary = ({ title, changes = [], kept = [] }) => {
  const parts =
    changes.length <= 2
      ? changes.map((one) =>
          one.choice
            ? `${one.name}: ${one.shownBefore ? `${clip(one.shownBefore, 30)} → ` : ""}${clip(one.shown, 60)}`
            : `${one.name}(${one.before ? "고쳐 씀" : "새로"}): ${clip(one.value, 60)}`
        )
      : [changes.map((one) => one.name).join(", ")];
  const keptLine = kept.length ? ` 이미 쓴 칸 ${kept.length}개(${kept.slice(0, 4).join(", ")})는 그대로 둡니다.` : "";
  return `「${title}」 강의계획서 ${changes.length}칸 저장: ${parts.join(" / ").replace(/[.。]+$/, "")}.${keptLine}`;
};
