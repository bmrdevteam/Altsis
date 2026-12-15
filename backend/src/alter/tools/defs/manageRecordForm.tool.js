/**
 * 학교 기록 양식 관리(#1159 P0-1): 학교 상세 「기록」 탭에서 하던 일을 대화로 한다.
 * 항목 보기, 항목 추가, 항목 이름 바꾸기, 권한(관리자·교사·학생) 정하기, 칸 추가·바꾸기·빼기, 휴지통으로 보내기, 복원.
 *
 * 저장은 화면과 같은 컨트롤러(controllers/schools.js updateFormArchive·restoreFormArchive)를 같은 사용자로 부른다.
 * updateFormArchive는 항목 목록 전체를 통째로 바꾸므로(빠진 항목은 휴지통으로), 카드에 지금 목록의 지문(pin)을 남기고
 * 저장 직전에 다시 읽어 지문이 다르면 멈춘다(남이 그 사이 고친 것을 덮지 않게).
 * 라우트 미들웨어(isAdManager·requireSchoolManagerParam)는 policy/recordFormAccess.js로 카드 전과 저장 전에 다시 본다.
 *
 * 학생 기록은 Archive.data[항목 이름][칸 이름]에 이름으로 붙어 있다. 그래서
 *  - 기록이 있는 항목·칸의 이름 바꾸기는 하지 않는다(기존 기록이 옛 이름에 남아 보이지 않게 된다).
 *  - 칸 빼기·휴지통 보내기는 기록을 지우지 않지만 보이지 않게 되므로, 카드에 그 기록 수를 적는다.
 *  - 휴지통 완전 삭제(학생 기록까지 지움)는 하지 않는다(#1159 §6 제품 결정 사항).
 */

import { createHash } from "node:crypto";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { canManageRecordForm, canManageRecordForms } from "../../policy/recordFormAccess.js";
import { isPiiArchiveLabel } from "../../../services/alterSearchTables.js";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";

const NAME_MAX = 40;
const OPTIONS_MAX = 30;
const FIELDS_MAX = 20;
const ACTIONS = ["list", "add_item", "rename_item", "set_access", "add_fields", "change_field", "remove_fields", "archive", "restore"];
const FIELD_TYPES = ["input", "input-number", "select", "file", "file-image"];
/** 화면(EditItemPopup)이 데이터 형식마다 고를 수 있게 둔 칸 종류. */
const TYPES_BY_DATA = { array: ["input", "select", "input-number"], object: ["input", "file", "file-image"] };
const TEACHER = ["undefined", "viewAndEditStudents", "viewAndEditMyStudents"];
const STUDENT = ["undefined", "view", "viewAndEdit"];
const MANAGER = ["undefined", "viewAndEdit"];

const NOT_MANAGER = "기록 양식은 이 학교의 학교 관리자만 고칠 수 있습니다(학교 상세 「기록」 탭과 같은 기준). 이 계정으로는 카드를 만들지 않았습니다.";
const NO_SCHOOL = "지금 학교를 알 수 없어 카드를 만들지 않았습니다. 학교를 고른 뒤 다시 요청해 주세요.";
const NO_HARD_DELETE = "휴지통 완전 삭제는 학생 기록까지 지우므로 Alter가 하지 않습니다. 학교 상세 「기록」 탭의 휴지통에서 하세요.";

const label = z
  .string()
  .trim()
  .min(1)
  .max(NAME_MAX)
  .regex(/^[^.$]+$/, "이름에 마침표(.)나 $는 쓸 수 없습니다");

const fieldInput = z
  .object({
    label: label.describe("칸 이름"),
    type: z.enum(FIELD_TYPES).optional().describe("칸 종류: input 글(기본), input-number 숫자, select 선택(options 필요), file 파일, file-image 사진. 누적 항목은 글·숫자·선택, 단일 항목은 글·파일·사진"),
    options: z.array(z.string().trim().min(1).max(NAME_MAX)).max(OPTIONS_MAX).optional().describe("select 칸의 선택지"),
    total: z.boolean().optional().describe("누적 항목에서 합산 표시"),
    runningTotal: z.boolean().optional().describe("누적 항목에서 누계합산 표시"),
  })
  .strict();

const input = z
  .object({
    action: z
      .enum(ACTIONS)
      .describe(
        "list 항목·칸·권한·휴지통 보기, add_item 새 항목, rename_item 항목 이름 바꾸기, set_access 권한 정하기, add_fields 칸 더하기, change_field 칸 하나 바꾸기, remove_fields 칸 빼기, archive 항목을 휴지통으로, restore 휴지통에서 복원"
      ),
    item: label.optional().describe("기록 항목 이름. add_item에서는 새 항목 이름. list에서는 비워 둠"),
    name: label.optional().describe("rename_item의 새 항목 이름"),
    dataType: z.enum(["array", "object"]).optional().describe("add_item에서만: array 누적(여러 줄, 기본), object 단일(한 줄)"),
    fields: z.array(fieldInput).min(1).max(FIELDS_MAX).optional().describe("add_item·add_fields로 더할 칸"),
    field: label.optional().describe("change_field에서 바꿀 칸 이름(지금 이름)"),
    change: z
      .object({
        name: label.optional().describe("칸의 새 이름"),
        type: z.enum(FIELD_TYPES).optional(),
        options: z.array(z.string().trim().min(1).max(NAME_MAX)).max(OPTIONS_MAX).optional().describe("select 선택지 전체(바꾸면 이 목록으로 바뀜)"),
        total: z.boolean().optional(),
        runningTotal: z.boolean().optional(),
      })
      .strict()
      .optional()
      .describe("change_field에서 바꿀 것"),
    fieldNames: z.array(label).min(1).max(FIELDS_MAX).optional().describe("remove_fields로 뺄 칸 이름"),
    teacherAccess: z.enum(TEACHER).optional().describe("교사 권한: undefined 없음, viewAndEditStudents 모든 학생 조회·수정, viewAndEditMyStudents 담당(담임·부담임) 학생 조회·수정"),
    studentAccess: z.enum(STUDENT).optional().describe("학생 권한: undefined 없음, view 자기 기록 조회, viewAndEdit 자기 기록 조회·수정"),
    managerAccess: z.enum(MANAGER).optional().describe("학교 관리자 권한: undefined 없음, viewAndEdit 조회·수정"),
  })
  .strict();

const TEACHER_TEXT = { undefined: "없음", viewAndEditStudents: "모든 학생 조회·수정", viewAndEditMyStudents: "담당 학생 조회·수정" };
const STUDENT_TEXT = { undefined: "없음", view: "자기 기록 조회", viewAndEdit: "자기 기록 조회·수정" };
const MANAGER_TEXT = { undefined: "없음", viewAndEdit: "조회·수정" };
const TYPE_TEXT = { input: "글", "input-number": "숫자", select: "선택", file: "파일", "file-image": "사진" };
const DATA_TEXT = { array: "누적", object: "단일" };

const idText = (value) => String(value?._id ?? value ?? "");
/** 따옴표 없이 쓰는 이름 뒤 조사(칸 이름). */
const withParticle = (word, pair) => `${word}${particle(word, pair)}`;
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const schoolOf = (ctx) => idText(ctx.school?._id || ctx.season?.school || "");
const recordTabPath = (schoolId) => `/admin/schools/${encodeURIComponent(String(schoolId))}#기록`;
const schoolsApi = async (ctx) => ctx.deps?.schoolControllers || (await import("../../../controllers/schools.js"));

/** 저장·비교용으로 항목 하나를 화면이 보내는 모양으로 맞춘다. */
const cleanField = (field = {}) => ({
  label: String(field.label ?? ""),
  type: FIELD_TYPES.includes(field.type) ? field.type : "input",
  options: Array.isArray(field.options) ? field.options.map(String) : [],
  runningTotal: Boolean(field.runningTotal),
  total: Boolean(field.total),
});
const cleanItem = (item = {}) => ({
  label: String(item.label ?? ""),
  dataType: item.dataType === "object" ? "object" : "array",
  fields: (Array.isArray(item.fields) ? item.fields : []).map(cleanField),
  authTeacher: TEACHER.includes(item.authTeacher) ? item.authTeacher : "undefined",
  authStudent: STUDENT.includes(item.authStudent) ? item.authStudent : "undefined",
  authManager: MANAGER.includes(item.authManager) ? item.authManager : "undefined",
});
const cleanList = (rows) => (Array.isArray(rows) ? rows : []).map(cleanItem);

/** 지금 목록과 휴지통 이름의 지문. 카드와 저장 사이에 누가 고쳤는지 본다. */
const fingerprint = (school) =>
  createHash("sha1")
    .update(JSON.stringify({ items: cleanList(school?.formArchive), trash: (school?.deletedFormArchive || []).map((row) => String(row?.label ?? "")) }))
    .digest("hex")
    .slice(0, 16);

const loadSchool = async (ctx, schoolId) => {
  if (ctx.deps?.loadRecordFormSchool) return ctx.deps.loadRecordFormSchool(schoolId);
  const { School } = await import("../../../models/index.js");
  return School(ctx.academyId).findById(schoolId).select("formArchive deletedFormArchive").lean();
};

const filled = (value) => {
  if (value == null) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.some(filled);
  if (typeof value === "object") return Object.values(value).some(filled);
  return true;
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
      if (filled(entry)) count += 1;
    } else if (Array.isArray(entry) ? entry.some((row) => filled(row?.[fieldLabel])) : filled(entry?.[fieldLabel])) {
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
const plan = async (ctx, data) => {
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
    const lines = items.map(itemLine);
    const trashText = trash.length ? ` 휴지통 ${trash.length}개: ${trash.map((row) => `「${row.label}」`).join(", ")}.` : " 휴지통은 비어 있습니다.";
    const summary = items.length ? `기록 항목 ${items.length}개: ${lines.join(" / ")}.${trashText}` : `기록 항목이 없습니다.${trashText}`;
    return { ...base, read: true, summary };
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
      summary: `새 기록 항목 ${quoteWith(name, "을/를")} 만듭니다(${DATA_TEXT[item.dataType]}, ${fieldsText(item.fields)}; ${accessText(item)}).${open}${closed}`,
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
      summary: `휴지통의 기록 항목 ${quoteWith(gone.label, "을/를")} 다시 목록으로 복원합니다(${DATA_TEXT[gone.dataType]}, 칸 ${gone.fields.length}개). 이 항목에 남아 있던 학생 기록 ${records}명분이 다시 보입니다.`,
    };
  }

  const current = findByName(items, data.item);
  if (!current) {
    if (findByName(trash, data.item)) return { error: `${quoteWith(data.item, "은/는")} 휴지통에 있습니다. 먼저 복원(restore)해야 고칠 수 있습니다.`, code: "INVALID_INPUT" };
    const names = items.map((row) => `「${row.label}」`).join(", ") || "없음";
    return { error: `그 이름의 기록 항목이 없습니다. 지금 항목: ${names}.`, code: "INVALID_INPUT" };
  }
  const replace = (nextItem) => items.map((row) => (row.label === current.label ? nextItem : row));

  if (data.action === "archive") {
    const records = await countRecords(ctx, schoolId, current.label);
    return {
      ...base,
      next: items.filter((row) => row.label !== current.label),
      expectGone: current.label,
      summary: `기록 항목 ${quoteWith(current.label, "을/를")} 휴지통으로 옮깁니다. 이 항목에 기록이 있는 학생 ${records}명의 기록은 지워지지 않지만, 휴지통에 있는 동안 기록 화면에 보이지 않습니다. 복원하면 다시 보이고, 그동안 같은 이름으로 새 항목을 만들 수 없습니다.`,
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
      summary: `기록 항목 「${current.label}」의 이름을 ${quoteWith(name, "으로/로")} 바꿉니다. 이 항목에는 아직 학생 기록이 없습니다. 옛 이름은 휴지통에 남아 다시 쓸 수 없습니다.`,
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
    const notes = [];
    if (current.authStudent === "undefined" && nextItem.authStudent !== "undefined") {
      const records = await countRecords(ctx, schoolId, current.label);
      notes.push(`이 학교 학생에게 자기 기록으로 이 항목이 보이게 됩니다(지금 기록이 있는 학생 ${records}명).`);
    }
    if (nextItem.authTeacher === "viewAndEditStudents" && current.authTeacher !== "viewAndEditStudents") {
      notes.push("그 학기에 교사로 등록된 선생님 모두가 이 학교 학생 전부의 이 항목을 보고 고칠 수 있게 됩니다.");
    }
    const widened = notes.length || (current.authManager === "undefined" && nextItem.authManager !== "undefined");
    const pii = isPiiArchiveLabel(current.label) || current.fields.some((field) => isPiiArchiveLabel(field.label));
    if (widened && pii) notes.push("주소·연락처 같은 개인정보 칸이 있는 항목입니다.");
    return {
      ...base,
      next: replace(nextItem),
      expectLabel: current.label,
      summary: `기록 항목 「${current.label}」의 권한을 바꿉니다: ${changes.join(", ")}.${notes.length ? ` ${notes.join(" ")}` : ""}`,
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
      summary: `기록 항목 「${current.label}」에 칸 ${added.length}개를 더합니다: ${fieldsText(added)}. 기존 칸과 학생 기록은 그대로입니다.`,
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
      summary: `기록 항목 「${current.label}」의 칸 ${withParticle(old.label, "을/를")} 바꿉니다: ${parts.join(", ")}.${kept}`,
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
      summary: `기록 항목 「${current.label}」에서 칸 ${picked.length}개를 뺍니다: ${picked.join(", ")}. 이 칸에 들어 있던 학생 기록 값 ${records}개는 지워지지 않지만 보이지 않게 되고, 같은 이름으로 칸을 다시 만들면 다시 보입니다.`,
    };
  }

  return { error: "할 일(action)을 알 수 없습니다.", code: "INVALID_INPUT" };
};

export default defineTool({
  name: "manage_record_form",
  label: "기록 양식 관리",
  activity: "기록 양식 카드 만드는 중",
  description:
    "학교 기록 양식(학교 상세 「기록」 탭) 관리, 이 학교의 학교 관리자만: 항목·칸·권한 보기(list), 항목 추가, 항목 이름 바꾸기(기록이 없을 때만), 관리자·교사·학생 권한 정하기, 칸 더하기·바꾸기·빼기, 휴지통으로 보내기, 복원. 학생 기록 값 입력은 save_student_records. 휴지통 완전 삭제는 하지 않습니다. 바꾸는 일은 확인 카드를 누르면 저장됩니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  // 저장 뒤 열린 학교 상세 「기록」 탭이 목록을 다시 읽는다(pages/admin/schools/tab/archive/Index.tsx).
  refresh: "recordForm",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager"],
    costTier: "low",
  },
  promptHints: [
    "학교 기록 양식(학생 기록 항목·칸·권한 정의) 보기·만들기·고치기·휴지통·복원: manage_record_form(이 학교 학교 관리자만, 먼저 list로 지금 항목을 본다). 학생 기록 값 넣기는 save_student_records. " + NO_HARD_DELETE,
  ],
  // 업무 갈래 정규식은 동결이라(skills.js) 갈래로 묶지 않는다. 이 학교 학교 관리자의 채팅 턴에만 싣는다(runAlterAgent recordFormWriter).
  include: (deps = {}) => deps.recordFormWriter === true && chatOnly(deps),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: result.code || "INVALID_INPUT", summary: result.error };
    if (result.read || result.same) return { read: true, summary: result.summary };
    return { summary: result.summary, input: data, pin: result.pin };
  },
  async commit(ctx, data, { pin } = {}) {
    const schoolId = schoolOf(ctx);
    if (!schoolId || !canManageRecordForms(ctx.user) || !canManageRecordForm(ctx.user, schoolId)) throw new AlterError("FORBIDDEN", 403, NOT_MANAGER);
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError(result.code === "FORBIDDEN" ? "FORBIDDEN" : "INVALID_INPUT", result.code === "FORBIDDEN" ? 403 : 400, result.error);
    if (result.read || result.same) return { summary: result.summary };
    if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 기록 양식이 바뀌었습니다. 다시 요청해 주세요.");
    const api = await schoolsApi(ctx);
    const links = [{ kind: "page", title: "학교 관리 「기록」 탭", path: recordTabPath(schoolId) }];
    if (result.restore) {
      await callController(api.restoreFormArchive, {
        user: ctx.user,
        label: "기록 항목 복원",
        forbidden: NOT_MANAGER,
        // 컨트롤러가 decodeURIComponent로 한 번 더 푼다(화면도 인코딩해 보낸다).
        params: { _id: schoolId, label: encodeURIComponent(result.restore) },
      });
      return {
        summary: `기록 항목 ${quoteWith(result.restore, "을/를")} 휴지통에서 복원했습니다.`,
        links,
        refresh: "recordForm",
        expect: { schoolId, restored: result.restore },
      };
    }
    await callController(api.updateFormArchive, {
      user: ctx.user,
      label: "기록 양식 저장",
      forbidden: NOT_MANAGER,
      params: { _id: schoolId },
      body: { formArchive: result.next },
    });
    return {
      summary: result.summary.replace(/(만듭니다|바꿉니다|옮깁니다|더합니다|뺍니다)/, (word) => ({ 만듭니다: "만들었습니다", 바꿉니다: "바꿨습니다", 옮깁니다: "옮겼습니다", 더합니다: "더했습니다", 뺍니다: "뺐습니다" })[word]),
      links,
      refresh: "recordForm",
      expect: { schoolId, items: cleanList(result.next) },
    };
  },
  // 저장 뒤 다시 읽기(#879): 학교 기록 양식을 다시 읽어 저장한 목록·복원한 항목이 그대로인지 본다.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.schoolId) return null;
    const school = await loadSchool(ctx, expect.schoolId);
    if (!school) return { ok: false, note: "학교를 다시 찾지 못했습니다." };
    if (expect.restored) {
      const back = (school.formArchive || []).some((row) => row?.label === expect.restored);
      const stillTrash = (school.deletedFormArchive || []).some((row) => row?.label === expect.restored);
      return back && !stillTrash ? { ok: true } : { ok: false, note: "복원한 항목이 목록에 없거나 휴지통에 남아 있습니다." };
    }
    if (!expect.items) return null;
    return JSON.stringify(cleanList(school.formArchive)) === JSON.stringify(expect.items)
      ? { ok: true }
      : { ok: false, note: "기록 양식이 저장한 내용과 다릅니다." };
  },
});
