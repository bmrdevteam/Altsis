/**
 * 학교 기록 양식 관리(manage_record_form, #1159 P0-1)의 계획 부분: 지금 양식을 읽어 요청 하나를
 * 새 목록과 카드 문장으로 바꾼다. DB는 읽기만 한다. 도구 정의와 저장은 defs/manageRecordForm.tool.js.
 */

import { schoolTabPath } from "./screenPaths.js";
import { createHash } from "node:crypto";
import { filledRecord, recordsLine } from "./recordTallies.js";
import { otherWorkNote } from "./otherWork.js";
import { particle, quoteWith } from "../../core/particle.js";
import { nameFilterFact, nameHas } from "../../core/nameFilter.js";
import { canManageRecordForm, canManageRecordForms } from "../../policy/recordFormAccess.js";
import { isPiiArchiveLabel } from "../../../services/alterSearchTables.js";
import { ARCHIVE_MANAGER_LEVELS, ARCHIVE_STUDENT_LEVELS, ARCHIVE_TEACHER_LEVELS, archiveTeacherAccess } from "../../../utils/archiveAccessLevels.js";
import { say } from "../../core/say.js";
import * as said from "./recordFormSay.js";

export const NAME_MAX = 40;
export const OPTIONS_MAX = 30;
export const FIELDS_MAX = 20;
export const ACTIONS = ["list", "add_item", "rename_item", "set_access", "add_fields", "change_field", "remove_fields", "archive", "restore", "purge"];
export const FIELD_TYPES = ["input", "input-number", "select", "file", "file-image"];
/** 화면(EditItemPopup)이 데이터 형식마다 고를 수 있게 둔 칸 종류. */
const TYPES_BY_DATA = { array: ["input", "select", "input-number", "file", "file-image"], object: ["input", "file", "file-image"] };
export const TEACHER = ARCHIVE_TEACHER_LEVELS;
export const STUDENT = ARCHIVE_STUDENT_LEVELS;
export const MANAGER = ARCHIVE_MANAGER_LEVELS;

export const NOT_MANAGER = "기록 양식은 이 학교의 학교 관리자만 고칠 수 있습니다(학교 상세 「기록」 탭과 같은 기준). 이 계정으로는 카드를 만들지 않았습니다.";
const NO_SCHOOL = "지금 학교를 알 수 없어 카드를 만들지 않았습니다. 학교를 고른 뒤 다시 요청해 주세요.";
export const PURGE_HINT = "그냥 지우기는 archive, 완전히·영구히 지우기만 purge(학생 기록까지 지움).";

const TEACHER_TEXT = {
  undefined: "없음",
  viewAndEditStudents: "모든 학생 조회·수정",
  viewAndEditMyStudents: "담당 학생 조회·수정",
  viewStudents: "모든 학생 조회만",
  viewMyStudents: "담당 학생 조회만",
};
const STUDENT_TEXT = { undefined: "없음", view: "자기 기록 조회", viewAndEdit: "자기 기록 조회·수정" };
const MANAGER_TEXT = { undefined: "없음", viewAndEdit: "조회·수정" };
const TYPE_TEXT = { input: "글", "input-number": "숫자", select: "선택", file: "파일", "file-image": "사진" };
const DATA_TEXT = { array: "누적", object: "단일" };

const idText = (value) => String(value?._id ?? value ?? "");
/** 따옴표 없이 쓰는 이름 뒤 조사(칸 이름). */
const withParticle = (word, pair) => `${word}${particle(word, pair)}`;
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
export const schoolOf = (ctx) => idText(ctx.school?._id || ctx.season?.school || "");
/** 학교 관리 「기록」 탭. item을 주면 화면이 그 항목 편집 창을 바로 연다(?item=, #1159 49R 「기록 항목을 한 번에 여는 링크」). */
export const recordTabPath = (schoolId, item = "") =>
  schoolTabPath(schoolId, "기록", item ? `item=${encodeURIComponent(String(item))}` : "");
export const schoolsApi = async (ctx) => ctx.deps?.schoolControllers || (await import("../../../controllers/schools.js"));

/** 저장·비교용으로 항목 하나를 화면이 보내는 모양으로 맞춘다. */
const cleanField = (field = {}) => ({
  label: String(field.label ?? ""),
  type: FIELD_TYPES.includes(field.type) ? field.type : "input",
  options: Array.isArray(field.options) ? field.options.map(String) : [],
  runningTotal: Boolean(field.runningTotal),
  total: Boolean(field.total),
  // Alter는 최대 바이트를 고치지 않는다. 다른 것을 고칠 때 지워지지 않게 그대로 둔다.
  ...(field.maxBytes ? { maxBytes: field.maxBytes } : {}),
});
const cleanItem = (item = {}) => ({
  label: String(item.label ?? ""),
  dataType: item.dataType === "object" ? "object" : "array",
  fields: (Array.isArray(item.fields) ? item.fields : []).map(cleanField),
  authTeacher: TEACHER.includes(item.authTeacher) ? item.authTeacher : "undefined",
  authStudent: STUDENT.includes(item.authStudent) ? item.authStudent : "undefined",
  // Alter는 학부모 권한을 고치지 않는다. 다른 권한을 고칠 때 지워지지 않게 그대로 둔다.
  authParent: item.authParent === "view" ? "view" : "undefined",
  authManager: MANAGER.includes(item.authManager) ? item.authManager : "undefined",
  // 「AI에 보내지 않기」도 Alter는 고치지 않는다. 다른 것을 고칠 때 풀리지 않게 그대로 둔다.
  ...(item.keepFromAi === true ? { keepFromAi: true } : {}),
});
export const cleanList = (rows) => (Array.isArray(rows) ? rows : []).map(cleanItem);

/** 지금 목록과 휴지통 이름의 지문. 카드와 저장 사이에 누가 고쳤는지 본다. */
const fingerprint = (school) =>
  createHash("sha1")
    .update(JSON.stringify({ items: cleanList(school?.formArchive), trash: (school?.deletedFormArchive || []).map((row) => String(row?.label ?? "")) }))
    .digest("hex")
    .slice(0, 16);

export const loadSchool = async (ctx, schoolId) => {
  if (ctx.deps?.loadRecordFormSchool) return ctx.deps.loadRecordFormSchool(schoolId);
  const { School } = await import("../../../models/index.js");
  return School(ctx.academyId).findById(schoolId).select("formArchive deletedFormArchive").lean();
};

/** 이 항목(칸을 주면 그 칸)에 값이 있는 학생 기록 수. 기록은 암호화되어 있어 lean 없이 읽는다. */
const countRecords = async (ctx, schoolId, itemLabel, fieldLabel = "") => {
  if (ctx.deps?.countRecords) return ctx.deps.countRecords(itemLabel, fieldLabel);
  const { Archive } = await import("../../../models/index.js");
  const docs = await Archive(ctx.academyId).find({ school: schoolId });
  let count = 0;
  for (const doc of docs) {
    const entry = doc?.data?.[itemLabel];
    if (!fieldLabel) {
      if (filledRecord(entry)) count += 1;
    } else if (Array.isArray(entry) ? entry.some((row) => filledRecord(row?.[fieldLabel])) : filledRecord(entry?.[fieldLabel])) {
      count += 1;
    }
  }
  return count;
};

const findByName = (rows, name) => {
  const exact = rows.filter((row) => row.label === name);
  if (exact.length) return exact[0];
  const loose = rows.filter((row) => squash(row.label) === squash(name));
  return loose.length === 1 ? loose[0] : null;
};

const accessText = (item) =>
  `관리자 ${MANAGER_TEXT[item.authManager]}, 교사 ${TEACHER_TEXT[item.authTeacher]}, 학생 ${STUDENT_TEXT[item.authStudent]}`;
const fieldText = (field) => `${field.label}(${TYPE_TEXT[field.type]}${field.type === "select" && field.options.length ? `: ${field.options.join("/")}` : ""})`;
const fieldsText = (fields) => (fields.length ? fields.map(fieldText).join(", ") : "칸 없음");
const itemLine = (item) => `「${item.label}」 ${DATA_TEXT[item.dataType]}, ${fieldsText(item.fields)}; ${accessText(item)}`;

/** 칸 하나가 그 항목의 데이터 형식에 맞는지. 맞지 않으면 까닭 문장. */
const fieldProblem = (item, field) => {
  if (!TYPES_BY_DATA[item.dataType].includes(field.type)) {
    const allowed = TYPES_BY_DATA[item.dataType].map((type) => TYPE_TEXT[type]).join("·");
    return `${DATA_TEXT[item.dataType]} 항목의 칸은 ${allowed}만 됩니다(칸 ${field.label}).`;
  }
  if (field.type === "select" && !field.options.length) return `선택 칸 ${field.label}에 넣을 선택지를 options로 주세요.`;
  if (item.dataType === "object" && (field.total || field.runningTotal)) return "합산·누계합산은 누적 항목의 칸에만 있습니다.";
  return "";
};

const dupLabel = (labels) => labels.find((one, idx) => labels.indexOf(one) !== idx);

/** 요청 하나를 새 목록과 카드 문장으로. DB를 바꾸지 않는다. */
export const plan = async (ctx, data) => {
  const schoolId = schoolOf(ctx);
  if (!schoolId) return { error: NO_SCHOOL, code: "INVALID_INPUT" };
  if (!canManageRecordForms(ctx.user) || !canManageRecordForm(ctx.user, schoolId)) return { error: NOT_MANAGER, code: "FORBIDDEN" };
  const school = await loadSchool(ctx, schoolId);
  if (!school) return { error: "학교를 찾지 못했습니다.", code: "NOT_FOUND" };
  const items = cleanList(school.formArchive);
  const trash = cleanList(school.deletedFormArchive);
  const pin = fingerprint(school);
  const base = { schoolId, pin };
  const need = (key, what) => (data[key] === undefined || (Array.isArray(data[key]) && !data[key].length) ? `빠진 값이 있습니다: ${what}. 넣어 다시 부르세요.` : "");

  if (data.action === "list") {
    const trashText = trash.length ? ` 휴지통 ${trash.length}개: ${trash.map((row) => `「${row.label}」`).join(", ")}.` : " 휴지통은 비어 있습니다.";
    // 이름 조건(item)은 코드가 거르고 맞는 수·전체 수를 적는다. 모델이 전체 목록에서 고르다 관계없는 항목을 맞다고 그렸다(#1180).
    if (String(data.item || "").trim()) {
      const hits = items.filter((row) => nameHas(row.label, data.item));
      const head = nameFilterFact({ noun: "기록 항목", query: data.item, hits: hits.map((row) => row.label), all: items.map((row) => row.label) });
      return { ...base, read: true, summary: hits.length ? `${head} ${hits.map(itemLine).join(" / ")}.${await recordsLine(ctx, schoolId, hits)}` : head };
    }
    const lines = items.map(itemLine);
    const summary = items.length ? `기록 항목 ${items.length}개: ${lines.join(" / ")}.${await recordsLine(ctx, schoolId, items)}${trashText}` : `기록 항목이 없습니다.${trashText}`;
    // names: 미리 읽기·대조가 따옴표 이름을 견줄 때 쓰는 전체 이름(휴지통 포함).
    return { ...base, read: true, names: [...items, ...trash].map((row) => row.label), summary };
  }

  const missingItem = need("item", "항목 이름(item)");
  if (missingItem) return { error: missingItem, code: "INVALID_INPUT" };

  if (data.action === "add_item") {
    const name = data.item;
    if (findByName(items, name)) return { error: `${quoteWith(name, "은/는")} 이미 있는 항목입니다. 다른 이름을 사용자에게 물으세요.`, code: "INVALID_INPUT" };
    if (trash.some((row) => row.label === name)) {
      return { error: `휴지통에 같은 이름의 항목 ${quoteWith(name, "이/가")} 있어 새로 만들 수 없습니다. 복원(restore)하거나 다른 이름을 쓰세요.`, code: "INVALID_INPUT" };
    }
    const item = cleanItem({
      label: name,
      dataType: data.dataType || "array",
      fields: (data.fields || []).map(cleanField),
      authTeacher: data.teacherAccess,
      authStudent: data.studentAccess,
      authManager: data.managerAccess,
    });
    const dup = dupLabel(item.fields.map((field) => field.label));
    if (dup) return { error: `칸 이름이 겹칩니다: ${dup}.`, code: "INVALID_INPUT" };
    const bad = item.fields.map((field) => fieldProblem(item, field)).find(Boolean);
    if (bad) return { error: bad, code: "INVALID_INPUT" };
    const open = item.authStudent !== "undefined" ? " 이 학교 학생에게 자기 기록으로 보입니다." : "";
    const closed = [item.authManager, item.authTeacher, item.authStudent].every((value) => value === "undefined") ? " 권한은 아직 아무에게도 열지 않았습니다." : "";
    return {
      ...base,
      next: [...items, item],
      expectLabel: name,
      summary: said.addItemSaid(`새 기록 항목 ${quoteWith(name, "을/를")} 만듭니다(${DATA_TEXT[item.dataType]}, ${fieldsText(item.fields)}; ${accessText(item)}).${open}${closed}`, item, open, closed),
    };
  }

  if (data.action === "restore") {
    if (findByName(items, data.item)) return { same: true, summary: `${quoteWith(data.item, "은/는")} 이미 목록에 있는 항목이라 복원할 것이 없습니다. 카드를 만들지 않았습니다.` };
    const gone = findByName(trash, data.item);
    if (!gone) {
      const names = trash.map((row) => `「${row.label}」`).join(", ") || "없음";
      return { error: `휴지통에 그 이름의 항목이 없습니다. 휴지통: ${names}.`, code: "INVALID_INPUT" };
    }
    const records = await countRecords(ctx, schoolId, gone.label);
    return {
      ...base,
      restore: gone.label,
      expectLabel: gone.label,
      summary: said.restoreSaid(`휴지통의 기록 항목 ${quoteWith(gone.label, "을/를")} 다시 목록으로 복원합니다(${DATA_TEXT[gone.dataType]}, 칸 ${gone.fields.length}개). 이 항목에 남아 있던 학생 기록 ${records}명분이 다시 보입니다.`, gone, records),
    };
  }

  // 완전 삭제(#1159): 화면 휴지통의 「완전 삭제」와 같다. 학생 기록까지 지워 되돌릴 수 없으므로 카드에 지워질 기록 수를 적고,
  // 그 수도 지문에 넣어 카드 뒤에 기록이 늘면 멈춘다. 목록에 있는 항목은 휴지통으로 옮긴 뒤 곧바로 지운다(카드 하나).
  if (data.action === "purge") {
    const inList = findByName(items, data.item);
    const target = inList || findByName(trash, data.item);
    if (!target) {
      const names = [...items, ...trash].map((row) => `「${row.label}」`).join(", ") || "없음";
      return { error: `그 이름의 기록 항목이 목록에도 휴지통에도 없습니다. 지금 항목: ${names}.${otherWorkNote(ctx, "record")}`, code: "INVALID_INPUT" };
    }
    const records = await countRecords(ctx, schoolId, target.label);
    const where = inList ? "목록에 있는 항목이라 휴지통으로 옮긴 뒤 곧바로" : "휴지통에서";
    const gone = records ? `이 항목에 기록이 있는 학생 ${records}명의 기록이 함께 지워집니다.` : "이 항목에 값이 든 학생 기록은 없습니다.";
    return {
      ...base,
      pin: `${pin}~${records}`,
      purge: target.label,
      ...(inList ? { next: items.filter((row) => row.label !== target.label) } : {}),
      records,
      summary: said.purgeSaid(`기록 항목 ${quoteWith(target.label, "을/를")} ${where} 완전히 지웁니다. ${gone} 되돌릴 수 없습니다.`, target, inList, records),
      card: {
        danger: true,
        fields: [
          ...said.purgeFields(target, inList, records, `${target.label}(${DATA_TEXT[target.dataType]}, 칸 ${target.fields.length}개)`),
        ],
        note: say("say.note.recordsPurged").text,
      },
    };
  }

  const current = findByName(items, data.item);
  if (!current) {
    if (findByName(trash, data.item)) return { error: `${quoteWith(data.item, "은/는")} 휴지통에 있습니다. 먼저 복원(restore)해야 고칠 수 있습니다.`, code: "INVALID_INPUT" };
    const names = items.map((row) => `「${row.label}」`).join(", ") || "없음";
    return { error: `그 이름의 기록 항목이 없습니다. 지금 항목: ${names}.${otherWorkNote(ctx, "record")}`, code: "INVALID_INPUT" };
  }
  const replace = (nextItem) => items.map((row) => (row.label === current.label ? nextItem : row));

  if (data.action === "archive") {
    const records = await countRecords(ctx, schoolId, current.label);
    return {
      ...base,
      next: items.filter((row) => row.label !== current.label),
      expectGone: current.label,
      summary: said.archiveSaid(`기록 항목 ${quoteWith(current.label, "을/를")} 휴지통으로 옮깁니다. 이 항목에 기록이 있는 학생 ${records}명의 기록은 지워지지 않지만, 휴지통에 있는 동안 기록 화면에 보이지 않습니다. 복원하면 다시 보이고, 그동안 같은 이름으로 새 항목을 만들 수 없습니다.`, current, records),
    };
  }

  if (data.action === "rename_item") {
    const missing = need("name", "새 이름(name)");
    if (missing) return { error: missing, code: "INVALID_INPUT" };
    const name = data.name;
    if (name === current.label) return { same: true, summary: `${quoteWith(name, "은/는")} 이미 그 이름입니다. 카드를 만들지 않았습니다.` };
    if (items.some((row) => row.label === name)) return { error: `${quoteWith(name, "은/는")} 이미 있는 항목 이름입니다.`, code: "INVALID_INPUT" };
    if (trash.some((row) => row.label === name)) return { error: `휴지통에 ${quoteWith(name, "이/가")} 있어 그 이름은 쓸 수 없습니다.`, code: "INVALID_INPUT" };
    const records = await countRecords(ctx, schoolId, current.label);
    if (records > 0) {
      return {
        error: `「${current.label}」에는 학생 ${records}명의 기록이 있어 이름을 바꾸지 않았습니다. 학생 기록은 항목 이름으로 붙어 있어, 이름을 바꾸면 기존 기록이 옛 이름에 남아 새 항목에서 보이지 않습니다(화면에서 바꿔도 같습니다). 기록을 새 이름으로 옮기는 기능은 아직 없다고 사용자에게 알리세요.`,
        code: "INVALID_INPUT",
      };
    }
    return {
      ...base,
      next: replace({ ...current, label: name }),
      expectLabel: name,
      summary: said.renameSaid(`기록 항목 「${current.label}」의 이름을 ${quoteWith(name, "으로/로")} 바꿉니다. 이 항목에는 아직 학생 기록이 없습니다. 옛 이름은 휴지통에 남아 다시 쓸 수 없습니다.`, current, name),
    };
  }

  if (data.action === "set_access") {
    const nextItem = {
      ...current,
      authTeacher: data.teacherAccess ?? current.authTeacher,
      authStudent: data.studentAccess ?? current.authStudent,
      authManager: data.managerAccess ?? current.authManager,
    };
    const changes = [
      nextItem.authManager !== current.authManager ? `관리자 ${MANAGER_TEXT[current.authManager]} → ${MANAGER_TEXT[nextItem.authManager]}` : "",
      nextItem.authTeacher !== current.authTeacher ? `교사 ${TEACHER_TEXT[current.authTeacher]} → ${TEACHER_TEXT[nextItem.authTeacher]}` : "",
      nextItem.authStudent !== current.authStudent ? `학생 ${STUDENT_TEXT[current.authStudent]} → ${STUDENT_TEXT[nextItem.authStudent]}` : "",
    ].filter(Boolean);
    if (data.teacherAccess === undefined && data.studentAccess === undefined && data.managerAccess === undefined) {
      return { error: "바꿀 권한(teacherAccess·studentAccess·managerAccess)을 넣어 다시 부르세요.", code: "INVALID_INPUT" };
    }
    if (!changes.length) return { same: true, summary: `${quoteWith(current.label, "은/는")} 이미 그 권한입니다(${accessText(current)}). 카드를 만들지 않았습니다.` };
    const [notes, sawNotes] = [[], {}];
    if (current.authStudent === "undefined" && nextItem.authStudent !== "undefined") {
      const records = await countRecords(ctx, schoolId, current.label);
      notes.push(`이 학교 학생에게 자기 기록으로 이 항목이 보이게 됩니다(지금 기록이 있는 학생 ${records}명).`), (sawNotes.willSee = records);
    }
    const teacherNow = archiveTeacherAccess(current);
    const teacherNext = archiveTeacherAccess(nextItem);
    if (teacherNext.scope === "all" && (teacherNow.scope !== "all" || (teacherNext.canEdit && !teacherNow.canEdit))) {
      notes.push(`그 학기에 교사로 등록된 선생님 모두가 이 학교 학생 전부의 이 항목을 ${teacherNext.canEdit ? "보고 고칠" : "볼"} 수 있게 됩니다.`), (sawNotes.allTeachers = teacherNext.canEdit ? "edit" : "view");
    }
    const widened = notes.length || (current.authManager === "undefined" && nextItem.authManager !== "undefined");
    const pii = isPiiArchiveLabel(current.label) || current.fields.some((field) => isPiiArchiveLabel(field.label));
    if (widened && pii) notes.push("주소·연락처 같은 개인정보 칸이 있는 항목입니다."), (sawNotes.pii = true);
    return {
      ...base,
      next: replace(nextItem),
      expectLabel: current.label,
      summary: said.accessSaid(`기록 항목 「${current.label}」의 권한을 바꿉니다: ${changes.join(", ")}.${notes.length ? ` ${notes.join(" ")}` : ""}`, current, nextItem, sawNotes),
    };
  }

  if (data.action === "add_fields") {
    const missing = need("fields", "더할 칸(fields)");
    if (missing) return { error: missing, code: "INVALID_INPUT" };
    const added = data.fields.map(cleanField);
    const dup = dupLabel([...current.fields.map((field) => field.label), ...added.map((field) => field.label)]);
    if (dup) return { error: `칸 이름이 겹칩니다: ${dup}. 다른 이름을 쓰세요.`, code: "INVALID_INPUT" };
    const bad = added.map((field) => fieldProblem(current, field)).find(Boolean);
    if (bad) return { error: bad, code: "INVALID_INPUT" };
    return {
      ...base,
      next: replace({ ...current, fields: [...current.fields, ...added] }),
      expectLabel: current.label,
      summary: said.addFieldsSaid(`기록 항목 「${current.label}」에 칸 ${added.length}개를 더합니다: ${fieldsText(added)}. 기존 칸과 학생 기록은 그대로입니다.`, current, added),
    };
  }

  if (data.action === "change_field") {
    const missing = need("field", "바꿀 칸 이름(field)") || (!data.change || !Object.keys(data.change).length ? "바꿀 것(change)을 넣어 다시 부르세요." : "");
    if (missing) return { error: missing, code: "INVALID_INPUT" };
    const old = findByName(current.fields, data.field);
    if (!old) return { error: `「${current.label}」에 그 이름의 칸이 없습니다. 지금 칸: ${fieldsText(current.fields)}.`, code: "INVALID_INPUT" };
    const change = data.change;
    const nextField = cleanField({
      ...old,
      ...(change.name !== undefined ? { label: change.name } : {}),
      ...(change.type !== undefined ? { type: change.type } : {}),
      ...(change.options !== undefined ? { options: change.options } : {}),
      ...(change.total !== undefined ? { total: change.total } : {}),
      ...(change.runningTotal !== undefined ? { runningTotal: change.runningTotal } : {}),
    });
    if (JSON.stringify(nextField) === JSON.stringify(old)) return { same: true, summary: `칸 ${withParticle(old.label, "은/는")} 이미 그렇게 되어 있습니다. 카드를 만들지 않았습니다.` };
    const bad = fieldProblem(current, nextField);
    if (bad) return { error: bad, code: "INVALID_INPUT" };
    const renamed = nextField.label !== old.label;
    if (renamed && current.fields.some((field) => field.label === nextField.label)) return { error: `칸 이름이 겹칩니다: ${nextField.label}.`, code: "INVALID_INPUT" };
    const records = await countRecords(ctx, schoolId, current.label, old.label);
    if (renamed && records > 0) {
      return {
        error: `칸 ${old.label}에 값이 있는 학생 기록이 ${records}개라 칸 이름을 바꾸지 않았습니다. 기록 값은 칸 이름으로 붙어 있어, 이름을 바꾸면 기존 값이 보이지 않게 됩니다. 기록을 새 칸 이름으로 옮기는 기능은 아직 없다고 사용자에게 알리세요.`,
        code: "INVALID_INPUT",
      };
    }
    const parts = [
      renamed ? `이름 ${old.label} → ${nextField.label}` : "",
      nextField.type !== old.type ? `종류 ${TYPE_TEXT[old.type]} → ${TYPE_TEXT[nextField.type]}` : "",
      JSON.stringify(nextField.options) !== JSON.stringify(old.options) ? `선택지 ${nextField.options.join("/") || "없음"}` : "",
      nextField.total !== old.total ? `합산 ${nextField.total ? "켬" : "끔"}` : "",
      nextField.runningTotal !== old.runningTotal ? `누계합산 ${nextField.runningTotal ? "켬" : "끔"}` : "",
    ].filter(Boolean);
    const kept = !renamed && records > 0 ? ` 이 칸에 이미 들어 있는 값 ${records}개는 그대로 남습니다.` : "";
    return {
      ...base,
      next: replace({ ...current, fields: current.fields.map((field) => (field.label === old.label ? nextField : field)) }),
      expectLabel: current.label,
      summary: said.changeFieldSaid(`기록 항목 「${current.label}」의 칸 ${withParticle(old.label, "을/를")} 바꿉니다: ${parts.join(", ")}.${kept}`, current, old, nextField, !renamed && records > 0 ? records : 0),
    };
  }

  if (data.action === "remove_fields") {
    const missing = need("fieldNames", "뺄 칸 이름(fieldNames)");
    if (missing) return { error: missing, code: "INVALID_INPUT" };
    const picked = [];
    const unknown = [];
    for (const name of data.fieldNames) {
      const field = findByName(current.fields, name);
      if (!field) unknown.push(name);
      else if (!picked.includes(field.label)) picked.push(field.label);
    }
    if (unknown.length) return { error: `「${current.label}」에 없는 칸입니다: ${unknown.join(", ")}. 지금 칸: ${fieldsText(current.fields)}.`, code: "INVALID_INPUT" };
    let records = 0;
    for (const name of picked) records += await countRecords(ctx, schoolId, current.label, name);
    return {
      ...base,
      next: replace({ ...current, fields: current.fields.filter((field) => !picked.includes(field.label)) }),
      expectLabel: current.label,
      summary: said.removeFieldsSaid(`기록 항목 「${current.label}」에서 칸 ${picked.length}개를 뺍니다: ${picked.join(", ")}. 이 칸에 들어 있던 학생 기록 값 ${records}개는 지워지지 않지만 보이지 않게 되고, 같은 이름으로 칸을 다시 만들면 다시 보입니다.`, current, picked, records),
    };
  }

  return { error: "할 일(action)을 알 수 없습니다.", code: "INVALID_INPUT" };
};

/** 카드 문장(지금 할 일)을 저장 뒤 문장(한 일)으로. 첫 동사 하나만 바꾼다. */
const PAST = [["만듭니다", "만들었습니다"], ["바꿉니다", "바꿨습니다"], ["옮깁니다", "옮겼습니다"], ["더합니다", "더했습니다"], ["뺍니다", "뺐습니다"]];
export const pastTense = (summary) => {
  const hit = PAST.filter(([now]) => summary.includes(now)).sort((a, b) => summary.indexOf(a[0]) - summary.indexOf(b[0]))[0];
  return hit ? summary.replace(hit[0], hit[1]) : summary;
};
