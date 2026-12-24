/**
 * manage_record_form 확인 카드 요약·값의 「종류와 값」(다른 언어 화면용). 한국어 글은 recordFormPlan.js가 지금까지와 같은 글자로
 * 만들어 넘기고, 여기는 옆에 싣는 조각 목록만 붙인다(core/say.js sayParts) — 받은 글을 그대로 돌려준다.
 * 항목·칸 이름과 선택지는 학교가 지은 글이라 값 그대로, 형식·권한·켬/끔은 낱말 열쇠로 싣는다.
 */
import { sayField, sayParts, sayValue, sayValueAs, sayWord } from "../../core/say.js";

const dataSay = (item) => `say.word.recordData.${item.dataType === "object" ? "object" : "array"}`;
const ftype = (type) => `say.word.ftype.${String(type).replace("-", "_")}`;
const fieldPieces = (fields) =>
  fields.map((field) =>
    field.type === "select" && field.options.length
      ? ["say.part.recordFieldOptions", { label: field.label, typeSay: ftype(field.type), options: field.options.join("/") }]
      : ["say.part.recordField", { label: field.label, typeSay: ftype(field.type) }]
  );
const accessWord = (role, value) => `say.word.access.${role}.${value}`;
const accessPiece = (item) => ["say.part.recordAccess", { managerSay: accessWord("manager", item.authManager), teacherSay: accessWord("teacher", item.authTeacher), studentSay: accessWord("student", item.authStudent) }];
const ROLES = [["manager", "authManager"], ["teacher", "authTeacher"], ["student", "authStudent"]];

export const addItemSaid = (text, item, open, closed) =>
  sayParts(text, [["say.summary.recordItemCreate", { name: item.label, dataSay: dataSay(item) }], ...(item.fields.length ? fieldPieces(item.fields) : [["say.part.recordNoFields"]]), accessPiece(item), open && ["say.note.recordStudentSeesOwn"], closed && ["say.note.recordAccessClosed"]]);

export const restoreSaid = (text, gone, records) => sayParts(text, [["say.summary.recordItemRestore", { name: gone.label, dataSay: dataSay(gone), n: gone.fields.length, records }]]);

export const purgeSaid = (text, target, inList, records) =>
  sayParts(text, [[inList ? "say.summary.recordItemPurgeListed" : "say.summary.recordItemPurgeTrashed", { name: target.label }], records ? ["say.note.recordsGoToo", { n: records }] : ["say.note.noRecordsIn"], ["say.note.cannotUndo"]]);

/** 완전 삭제 카드의 표(항목·있는 곳·함께 지워지는 기록). 항목 값의 글(itemText)은 받은 그대로다. */
export const purgeFields = (target, inList, records, itemText) => [
  sayField("기록 항목", sayValueAs(itemText, "say.value.recordItem", { name: target.label, dataSay: dataSay(target), n: target.fields.length })),
  sayField("지금 있는 곳", sayWord(inList ? "say.word.place.recordList" : "say.word.place.trash")),
  sayField("함께 지워지는 기록", sayValue("say.value.students", { n: records })),
];

export const archiveSaid = (text, current, records) => sayParts(text, [["say.summary.recordItemArchive", { name: current.label, n: records }]]);
export const renameSaid = (text, current, name) => sayParts(text, [["say.summary.recordItemRename", { item: current.label, name }]]);

/** 권한 바꾸기. willSee: 학생에게 보이게 되는 기록 수(아니면 undefined), allTeachers: "edit" | "view" | "", pii: 개인정보 칸 주의. */
export const accessSaid = (text, current, nextItem, { willSee, allTeachers, pii }) =>
  sayParts(text, [
    ["say.summary.recordAccessChange", { item: current.label }],
    ...ROLES.filter(([, key]) => nextItem[key] !== current[key]).map(([role, key]) => [`say.part.accessChange.${role}`, { beforeSay: accessWord(role, current[key]), afterSay: accessWord(role, nextItem[key]) }]),
    willSee !== undefined && ["say.note.recordStudentsWillSee", { n: willSee }],
    allTeachers && [allTeachers === "edit" ? "say.note.recordAllTeachersEdit" : "say.note.recordAllTeachersView"],
    pii && ["say.note.recordHasPii"],
  ]);

export const addFieldsSaid = (text, current, added) => sayParts(text, [["say.summary.recordFieldsAdd", { item: current.label, n: added.length }], ...fieldPieces(added), ["say.note.recordFieldsKept"]]);

const onOff = (on) => (on ? "say.word.on" : "say.word.off");
export const changeFieldSaid = (text, current, old, nextField, keptValues) =>
  sayParts(text, [
    ["say.summary.recordFieldChange", { item: current.label, field: old.label }],
    nextField.label !== old.label && ["say.part.fieldRenamed", { before: old.label, after: nextField.label }],
    nextField.type !== old.type && ["say.part.fieldType", { beforeSay: ftype(old.type), afterSay: ftype(nextField.type) }],
    JSON.stringify(nextField.options) !== JSON.stringify(old.options) && ["say.part.fieldOptions", nextField.options.length ? { options: nextField.options.join("/") } : { optionsSay: "say.word.none" }],
    nextField.total !== old.total && ["say.part.fieldTotal", { stateSay: onOff(nextField.total) }],
    nextField.runningTotal !== old.runningTotal && ["say.part.fieldRunningTotal", { stateSay: onOff(nextField.runningTotal) }],
    keptValues && ["say.note.fieldValuesKept", { n: keptValues }],
  ]);

export const removeFieldsSaid = (text, current, picked, records) => sayParts(text, [["say.summary.recordFieldsRemove", { item: current.label, n: picked.length, names: picked.join(", "), records }]]);
