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
import { quotedNames } from "../../core/quotedName.js";
import { listParam, sayAs } from "../../core/say.js";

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

/**
 * 요청 글에 고르는 칸의 선택지 글이 그대로 있으면 그 칸을 코드가 고른다(#1703).
 * 「2학년 국어로 새로 개설해 줘」의 2학년은 수강대상 칸의 선택지인데 모델이 entries에 넣지 않아,
 * 빈 칸이 화면 기본값(첫 선택지 「전체」)으로 저장됐다. 학교마다 칸이 달라 칸 이름이 아니라 선택지 글로 맞춘다.
 * 따옴표 이름·skip 글(수업 이름·교과목) 안은 읽지 않는다. 첫 선택지(기본값)는 고르지 않는다.
 * 한 칸에서 선택지가 둘 이상 맞거나 같은 글이 두 칸에 맞으면 고르지 않는다(모델·사용자 몫).
 * @returns {{ field: string, value: string }[]} entries에 더할 것(field는 칸 id)
 */
export const statedChoices = (fields = [], message = "", { skip = [], given = [] } = {}) => {
  let text = String(message || "");
  for (const name of [...quotedNames(text), ...skip]) if (String(name || "").trim()) text = text.split(String(name).trim()).join(" ");
  const said = squash(text);
  if (!said) return [];
  const taken = new Set(given.map((entry) => matchSyllabusField(fields, entry?.field).field?.id).filter(Boolean));
  const hits = [];
  for (const field of fields.filter(isChoice)) {
    if (taken.has(field.id)) continue;
    const found = field.options.slice(1).filter((option) => squash(option.text).length >= 2 && said.includes(squash(option.text)));
    const longest = found.filter((option) => !found.some((other) => other !== option && squash(other.text).includes(squash(option.text))));
    if (longest.length === 1) hits.push({ field, option: longest[0] });
  }
  const once = (hit) => hits.filter((other) => squash(other.option.text) === squash(hit.option.text)).length === 1;
  return hits.filter(once).map((hit) => ({ field: hit.field.id, value: hit.option.text }));
};

/** 다른 수업의 고르는 칸 값만 읽는 조회 칸(강의계획서 글 전체는 크다). */
export const choiceInfoSelect = (fields = []) =>
  fields
    .filter(isChoice)
    .flatMap((field) => [field.id, field.name])
    .filter((key) => key && !String(key).includes(".") && !String(key).startsWith("$"))
    .map((key) => `info.${key}`)
    .join(" ");

/**
 * 같은 칸(교시)의 다른 수업 가운데 고르는 칸 값이 이 수업과 같은 수업(첫 선택지 = 기본값은 비교하지 않음).
 * 막지 않고 알린다(#1703: 2학년 국어를 2학년 수학과 같은 월 4교시로 옮겨도 말이 없었다). 화면도 막지 않는다.
 */
export const sameChoicePeers = (courses = [], fields = [], info = {}, blocks = [], selfId = "") => {
  const labels = new Set(blocks.map((block) => block.label));
  const mine = fields
    .filter(isChoice)
    .map((field) => ({ field, now: readSyllabusChoice(info, field) }))
    .filter(({ field, now }) => now.value && now.value !== field.options[0]?.value);
  if (!mine.length || !labels.size) return [];
  return courses
    .filter((course) => idText(course) !== String(selfId || "") && (course.time || []).some((block) => labels.has(block.label)))
    .map((course) => ({ title: course.classTitle || "제목 없는 수업", shared: mine.filter(({ field, now }) => readSyllabusChoice(course.info || {}, field).value === now.value) }))
    .filter((peer) => peer.shared.length)
    .map((peer) => `「${peer.title}」(${peer.shared.map(({ field, now }) => `${field.name} ${now.text}`).join(", ")})`);
};

/** sameChoicePeers 결과를 카드 메모 한 문장으로. */
export const peersNote = (peers = []) =>
  peers.length ? sayAs(`같은 시간에 강의계획서 고르는 칸 값이 같은 수업이 있어 학생 시간이 겹칠 수 있습니다: ${peers.slice(0, 3).join(", ")}${peers.length > 3 ? ` 외 ${peers.length - 3}개` : ""}.`, "say.note.samePeers", { list: listParam(peers.slice(0, 3), peers.length) }).text : "";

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
