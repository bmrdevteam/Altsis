/**
 * 이어 쓰기: 낸 응답의 답을 옮겨 다음 활동을 쓴다(지출 품의 → 지출 정산). 설정은 앞 활동의 settings.next에 있다.
 *   { form, title, label, when: "submitted"|"approved", map: [{ from, to, toLabel }] }
 * 다음 활동은 같은 보드에서 번호(form)로 찾고, 없으면 이름(title)으로 찾는다. 답을 넣을 칸도 번호(to) 다음에 이름(toLabel)으로 찾는다 —
 * 템플릿과 복제는 번호가 새로 붙으므로 이름으로 이어진다.
 * 읽는 것은 늘 부른 사람이 낸 응답뿐이다.
 */
import mongoose from "mongoose";
import { AltForm, AltSheetRow } from "../models/index.js";
import { normalizeApprovalValue } from "../utils/approvalLine.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";

const LIST_LIMIT = 50;
const TEXT_TYPES = ["text", "textarea"];
/** 글 칸에 그대로 옮겨 적을 수 있는 종류 */
const WORDS = [...TEXT_TYPES, "select", "radio", "number"];
const idText = (value) => String(value?._id ?? value ?? "");
const open = { isActive: true, isDraft: { $ne: true } };
const isBlank = (value) => value === undefined || value === null || value === "";

const answersOf = (row) => (row.data instanceof Map ? Object.fromEntries(row.data) : row.data || {});
/** 응답자에게 보이는 칸만 옮긴다(교사만 보는 칸의 답을 다음 활동으로 새게 하지 않는다) */
const shown = (field) => field && (field.permission !== "owner" || field.visibleToRespondent === true);

/** 앞 활동이 가리키는 다음 활동. 없으면 null */
const nextForm = async (academyId, form) => {
  const next = form?.settings?.next;
  if (!next) return null;
  const Forms = AltForm(academyId);
  const byId = next.form && mongoose.isValidObjectId(next.form) ? await Forms.findOne({ _id: next.form, board: form.board, ...open }).lean() : null;
  return byId || (next.title ? await Forms.findOne({ board: form.board, title: next.title, ...open }).sort({ _id: 1 }).lean() : null);
};

/** 이어 쓸 수 있는 때인가: 내면 바로, 또는 결재가 모두 끝나면 */
const isReady = (form, row) => {
  if (form.settings.next.when !== "approved") return true;
  const data = answersOf(row);
  return (form.fields || [])
    .filter((field) => field.type === "approval")
    .every((field) => normalizeApprovalValue(data[String(field._id)], field)?.overallStatus === "approved");
};

/** 맨 먼저 옮기는 답이 비어 있으면 이어 쓸 일이 없는 응답이다: 출장이 아닌 근무 신청에는 출장지가 없다 */
const isAbout = (form, row) => {
  const [first] = form.settings.next.map || [];
  return !first || !isBlank(answersOf(row)[String(first.from)]);
};

/** 옮길 수 있는 값이면 그 값, 아니면 undefined */
const carried = (from, to, value) => {
  if (isBlank(value)) return undefined;
  // 다음 활동에 없는 보기는 옮기지 않는다
  if (to.options?.length && ![value].flat().every((one) => to.options.includes(one))) return undefined;
  if (from.type === to.type) return value;
  return TEXT_TYPES.includes(to.type) && WORDS.includes(from.type) ? String(value) : undefined;
};

/** 다음 활동의 칸에 넣을 답(문항 id → 값) */
export const carriedAnswers = (form, target, row) => {
  const data = answersOf(row);
  const fields = new Map((form.fields || []).map((field) => [String(field._id), field]));
  const targets = (target.fields || []).filter((field) => field.permission !== "owner");
  const answers = {};
  for (const { from, to, toLabel } of form.settings?.next?.map || []) {
    const source = fields.get(String(from));
    const into = targets.find((field) => String(field._id) === String(to)) || targets.find((field) => field.label === toLabel);
    if (!shown(source) || !into) continue;
    const value = carried(source, into, data[String(from)]);
    if (value !== undefined) answers[String(into._id)] = value;
  }
  return answers;
};

/** 목록과 카드에 적는 이름: 첫 글 칸의 답 */
const rowTitle = (form, row) => {
  const data = answersOf(row);
  const first = (form.fields || []).find((field) => TEXT_TYPES.includes(field.type) && shown(field) && !isBlank(data[String(field._id)]));
  return first ? String(data[String(first._id)]).split("\n")[0].slice(0, 100) : "";
};

/** 이 응답을 이어 쓴 내 응답(초안도). 없으면 null */
const madeFrom = (academyId, target, rowIds, user) =>
  AltSheetRow(academyId)
    .find({ "_from.row": { $in: rowIds }, form: target._id, _respondent: user._id, isActive: true })
    .select("_id isDraft _from")
    .sort({ _id: -1 })
    .lean();

const myRow = async (academyId, rowId, user) =>
  mongoose.isValidObjectId(rowId) ? AltSheetRow(academyId).findOne({ _id: rowId, _respondent: user._id, ...submittedSheetRowFilter() }).lean() : null;

/**
 * 내가 낸 응답에서 이어 쓸 다음 활동.
 * @returns {Promise<{ form: string, title: string, label: string, ready: boolean, made: string | null, madeIsDraft: boolean } | null>}
 */
export const nextOfRow = async ({ academyId, user, rowId }) => {
  const row = await myRow(academyId, rowId, user);
  const form = row && (await AltForm(academyId).findOne({ _id: row.form, isActive: true }).lean());
  const target = form && (await nextForm(academyId, form));
  if (!target || !isAbout(form, row)) return null;
  const [made] = await madeFrom(academyId, target, [row._id], user);
  return { form: idText(target), title: target.title, label: form.settings.next.label || "", ready: isReady(form, row), made: made ? idText(made) : null, madeIsDraft: made?.isDraft === true };
};

/** 이 활동으로 이어지는 앞 활동들 */
const formsInto = async (academyId, target) => {
  const sources = await AltForm(academyId)
    .find({ board: target.board, isActive: true, $or: [{ "settings.next.form": idText(target) }, { "settings.next.title": target.title }] })
    .lean();
  const resolved = await Promise.all(sources.map(async (form) => ({ form, next: await nextForm(academyId, form) })));
  return resolved.filter(({ next }) => idText(next) === idText(target)).map(({ form }) => form);
};

/**
 * 이 활동을 쓸 때 가져올 수 있는, 내가 앞 활동에 낸 응답.
 * @returns {Promise<{ sources: string[], items: { row: string, form: string, formTitle: string, title: string, at: Date, made: boolean, data: object }[] }>}
 *   sources: 앞 활동의 이름. 비었으면 이어 쓰는 활동이 아니다
 */
export const carryInto = async ({ academyId, user, target }) => {
  const forms = await formsInto(academyId, target);
  if (!forms.length) return { sources: [], items: [] };
  const byId = new Map(forms.map((form) => [idText(form), form]));
  const rows = await AltSheetRow(academyId)
    .find({ form: { $in: forms.map((form) => form._id) }, _respondent: user._id, ...submittedSheetRowFilter() })
    .sort({ _submittedAt: -1, _id: -1 })
    .limit(LIST_LIMIT)
    .lean();
  const ready = rows.filter((row) => isAbout(byId.get(idText(row.form)), row) && isReady(byId.get(idText(row.form)), row));
  const made = new Set((await madeFrom(academyId, target, ready.map((row) => row._id), user)).map((row) => idText(row._from.row)));
  return {
    sources: forms.map((form) => form.title),
    items: ready.map((row) => {
      const form = byId.get(idText(row.form));
      return { row: idText(row), form: idText(form), formTitle: form.title, title: rowTitle(form, row), at: row._submittedAt || row.createdAt, made: made.has(idText(row)), data: carriedAnswers(form, target, row) };
    }),
  };
};

/** 저장할 「어느 응답에서 이어 썼는지」. 내 응답이 아니거나 이어지지 않는 활동이면 undefined */
export const fromOf = async ({ academyId, user, target, rowId }) => {
  if (!rowId) return undefined;
  const row = await myRow(academyId, rowId, user);
  const form = row && (await AltForm(academyId).findOne({ _id: row.form, isActive: true }).lean());
  if (!form || idText(await nextForm(academyId, form)) !== idText(target) || !isAbout(form, row) || !isReady(form, row)) return undefined;
  return { row: row._id, form: form._id, formTitle: form.title, title: rowTitle(form, row) };
};
