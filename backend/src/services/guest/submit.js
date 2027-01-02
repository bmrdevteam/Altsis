/**
 * 계정 없이 내기, 접수증 보기, 고치기, 취소.
 * 주소의 비밀 글자가 신분을 대신한다. 링크의 글자로는 새 응답만 낼 수 있고, 낸 응답은 그 사람만 받은 접수증 글자로 연다.
 * 접수증 글자는 해시만 저장한다.
 */
import crypto from "crypto";
import { AltForm, AltFormDupCounter, AltSheetRow, School } from "../../models/index.js";
import { GuestLink } from "../../models/GuestLink.js";
import { loadSchoolTimeZone } from "../academyTimeZone.js";
import { conditionClock, getVisibleRowFields } from "../altForms.js";
import { claimDupKeys, claimMovedDupKeys, freeDupSetup, releaseCounterKeys, rowDupKeys } from "../dupCounters.js";
import { freeSeats } from "../dupSeats.js";
import { capacityRowFilter } from "../formCounterFull.js";
import { loadLiveFormBoard } from "../liveFormBoard.js";
import { schoolBoardOff } from "../materialScope.js";
import { isPublicAcademy } from "../publicToken.js";
import { answerError, visibleAnswers } from "../responseAnswers.js";
import { ShareError } from "../share/errors.js";
import { CAPACITY_LOCK, SubmitBusyError, submitLocks } from "../submitLocks.js";
import { seatHolderFilter } from "../../utils/sheetRowQuery.js";
import { dayKey } from "../../utils/schoolTime.js";
import { guestFieldsOf, publicField, readAnswers, whyNotGuest } from "./answers.js";
import { eraseDay } from "./eraseDay.js";

/** 한 활동이 계정 없이 받는 수. 누가 일부러 쏟아부어도 여기서 멈춘다 */
const ROWS_MAX = 5000;
const SECRET = /^[0-9a-f]{64}$/;
/** 사람에게 보이는 접수증에 함께 보일 수 있는 교사의 답(결과, 안내) */
const SHOWN_TO_GUEST = new Set(["text", "textarea", "number", "date", "multiDate", "time", "select", "radio", "multiSelect", "checkbox", "rating", "scale"]);

const missing = () => new ShareError(404, "guestNotFound");
const hashOf = (key) => crypto.createHash("sha256").update(key).digest("hex");
const models = (academyId) => ({ Counter: AltFormDupCounter(academyId), Row: AltSheetRow(academyId) });
const plainData = (data) => (data instanceof Map ? Object.fromEntries(data) : data || {});

/** 지금 밖에서 열 수 있는 활동과 학교. 열 수 없으면 null. */
const findOpenActivity = async (academyId, formId) => {
  const { form, board, error } = await loadLiveFormBoard(academyId, formId);
  if (error || form.isDraft || (await schoolBoardOff(academyId, board))) return null;
  const school = await School(academyId).findById(board.school).select("schoolName logo guestSubmitEnabled").lean();
  return school?.guestSubmitEnabled === true ? { form, school } : null;
};

/** 열 수 없으면 까닭을 가르지 않고 404다. */
const openActivity = async (academyId, formId) => {
  const activity = await findOpenActivity(academyId, formId);
  if (!activity) throw missing();
  return activity;
};

const windowOf = (form, now = new Date()) => {
  const { openAt, closeAt } = form.settings || {};
  if (openAt && new Date(openAt) > now) return "before";
  return closeAt && new Date(closeAt) < now ? "closed" : "open";
};

const openLink = async (academyId, secret) => {
  if (!SECRET.test(String(secret)) || !(await isPublicAcademy(academyId))) throw missing();
  const link = await GuestLink(academyId).findOne({ secret, open: true }).lean();
  if (!link || (link.expiresAt && link.expiresAt <= new Date())) throw missing();
  const { form, school } = await openActivity(academyId, link.form);
  if (whyNotGuest(form)) throw missing(); // 켠 뒤에 밖에서 낼 수 없는 칸이 필수가 됐다
  return { link, form, school };
};

const head = (form, school) => ({
  school: { name: school.schoolName, logo: school.logo || null },
  title: form.title,
  description: form.description || "",
});

const shownFields = (form) => {
  const answerable = new Set(guestFieldsOf(form).map((field) => String(field._id)));
  return form.fields.filter((field) => answerable.has(String(field._id)) || (field.type === "content" && field.permission === "respondent")).map(publicField);
};

/** 자리가 다 찬 보기. 칸 하나로 세는 활동만 미리 알린다(묶어 세는 것은 낼 때 알린다) */
const fullOptions = async (academyId, form) => {
  const setup = freeDupSetup(form);
  if (!setup || setup.dupFields.length !== 1 || setup.dateField) return {};
  const [field] = setup.dupFields;
  const id = String(field._id);
  const rows = await AltSheetRow(academyId).find({ form: form._id, ...seatHolderFilter() }).select(`data.${id}`).lean();
  const target = form.fields.find((one) => String(one._id) === id);
  const { left } = freeSeats({ dupFields: setup.dupFields, targetField: target, values: {}, rows, allowedCount: setup.allowedCount });
  return Object.keys(left).length ? { [id]: left } : {};
};

const noticeOf = (link, form, zone, now = new Date()) => ({
  purpose: link.purpose,
  items: guestFieldsOf(form).map((field) => field.label),
  keepMonths: link.keepMonths,
  eraseOn: eraseDay({ ends: [link.expiresAt, form.settings?.closeAt], keepMonths: link.keepMonths, now, zone }).day,
});

/** 밖에서 보는 활동. 받지 않는 때에는 문항을 싣지 않는다. */
export const viewGuestForm = async (academyId, secret) => {
  const { link, form, school } = await openLink(academyId, secret);
  const state = windowOf(form);
  if (state !== "open") return { ...head(form, school), state };
  const zone = await loadSchoolTimeZone(academyId);
  return { ...head(form, school), state, fields: shownFields(form), seats: await fullOptions(academyId, form), notice: noticeOf(link, form, zone) };
};

/** 받은 답을 검사해 저장할 값으로. 틀리면 그 까닭을 던진다. */
const checkedAnswers = async (academyId, form, raw) => {
  const fields = guestFieldsOf(form);
  const { answers, wrong } = readAnswers(fields, raw);
  if (wrong !== undefined) throw new ShareError(400, "guestAnswerInvalid", { label: wrong });
  const clock = await conditionClock(academyId, form);
  const data = visibleAnswers(fields, answers, clock);
  const error = await answerError({ fields }, data, { answers: data, academyId, user: null, clock });
  if (error) throw Object.assign(new ShareError(400, "guestAnswerInvalid"), { body: error });
  return data;
};

const taken = () => new ShareError(409, "guestSeatTaken");

const capacityCounter = (form) => form.fields.find((field) => field.type === "counter" && field.validation?.maxCount);

const assertRoom = async (academyId, form) => {
  const Rows = AltSheetRow(academyId);
  const counter = capacityCounter(form);
  const [all, guests] = await Promise.all([
    counter ? Rows.countDocuments({ form: form._id, ...capacityRowFilter(form) }) : 0,
    Rows.countDocuments({ form: form._id, "_guest.no": { $exists: true } }),
  ]);
  if (guests >= ROWS_MAX || (counter && all >= counter.validation.maxCount)) throw new ShareError(409, "capacityFull");
};

/** 정원이 있는 활동은 자리를 세고 저장할 때까지 다른 신청을 기다리게 한다. 계정으로 내는 길(altSheetRows create)과 같은 잠금이다. */
const withRoom = async (academyId, form, save) => {
  await assertRoom(academyId, form); // 이미 찼으면 기다리지 않는다
  if (!capacityCounter(form)) return save();
  const locks = submitLocks(AltFormDupCounter(academyId), form._id);
  try {
    await locks.hold(CAPACITY_LOCK);
    await assertRoom(academyId, form);
    return await save();
  } catch (err) {
    throw err instanceof SubmitBusyError ? new ShareError(503, "submitBusy") : err;
  } finally {
    await locks.release();
  }
};

/**
 * 계정 없이 낸다.
 * @param {{ data: object, agree: boolean }} input agree가 없으면 저장하지 않는다
 * @returns {Promise<{ receipt: string }>} 접수증 글자. 이때 한 번만 준다
 */
export const submitAsGuest = async (academyId, secret, { data: raw, agree }) => {
  const { link, form } = await openLink(academyId, secret);
  if (windowOf(form) !== "open") throw new ShareError(403, "guestClosed");
  if (agree !== true) throw new ShareError(400, "guestConsentRequired");
  const data = await checkedAnswers(academyId, form, raw);
  return withRoom(academyId, form, () => saveGuestRow(academyId, { link, form, data }));
};

/** 자리를 잡고 응답을 저장한다. 저장하지 못하면 자리를 놓는다. */
const saveGuestRow = async (academyId, { link, form, data }) => {
  const setup = freeDupSetup(form);
  const claim = setup ? await claimDupKeys(models(academyId), form._id, rowDupKeys(setup, data), setup.allowedCount) : { ok: true, claimed: [] };
  if (!claim.ok) throw taken();
  try {
    const now = new Date();
    const zone = await loadSchoolTimeZone(academyId);
    const { issued } = await GuestLink(academyId).findOneAndUpdate({ _id: link._id }, { $inc: { issued: 1 } }, { new: true }).lean();
    const key = crypto.randomBytes(32).toString("hex");
    await AltSheetRow(academyId).create({
      sheet: form.sheet,
      form: form._id,
      board: form.board,
      _respondentName: `#${issued}`,
      data,
      isDraft: false,
      _submittedAt: now,
      _updatedAt: now,
      _guest: {
        no: issued,
        keyHash: hashOf(key),
        agreedAt: now,
        purpose: link.purpose,
        eraseAt: eraseDay({ ends: [link.expiresAt, form.settings?.closeAt], keepMonths: link.keepMonths, now, zone }).at,
      },
    });
    return { receipt: `${academyId}/${key}` };
  } catch (err) {
    await releaseCounterKeys(models(academyId), form._id, claim.claimed);
    throw err;
  }
};

/** 접수증 글자로 응답을 찾는다. 활동을 지우면 응답도 isActive가 false가 되지만 지우는 날까지 남으므로, 거둘 수 있게 그것도 찾는다. */
const findReceiptRow = async (academyId, key) => {
  if (!SECRET.test(String(key)) || !(await isPublicAcademy(academyId))) throw missing();
  const row = await AltSheetRow(academyId).findOne({ "_guest.keyHash": hashOf(key) });
  if (!row) throw missing();
  return row;
};

const canEdit = (form) => form.settings?.allowResubmit === true && windowOf(form) === "open" && !whyNotGuest(form);

/**
 * 접수증: 낸 답과, 낸 사람에게 보이기로 한 교사의 답(결과). 고칠 수 있으면 문항도 함께 준다.
 * 활동을 더 열 수 없으면(지움, 비공개, 학교가 끔) 답은 싣지 않고 거두는 데 쓸 것만 준다.
 */
export const viewReceipt = async (academyId, key) => {
  const row = await findReceiptRow(academyId, key);
  const activity = await findOpenActivity(academyId, row.form);
  const zone = await loadSchoolTimeZone(academyId);
  const eraseOn = dayKey(new Date(row._guest.eraseAt.getTime() - 1), zone);
  if (!activity) return { closed: true, no: row._guest.no, eraseOn };
  const { form, school } = activity;
  const answered = new Set(guestFieldsOf(form).map((field) => String(field._id)));
  const fields = getVisibleRowFields(form, "respondent").filter((field) => answered.has(String(field._id)) || (field.permission === "owner" && SHOWN_TO_GUEST.has(field.type)));
  const data = plainData(row.data);
  return {
    ...head(form, school),
    no: row._guest.no,
    submittedAt: row._submittedAt,
    eraseOn,
    fields: fields.map(publicField),
    data: Object.fromEntries(fields.map((field) => [String(field._id), data[String(field._id)] ?? null])),
    output: form.output?.content ? { content: form.output.content } : null,
    edit: canEdit(form) ? { fields: shownFields(form), seats: await fullOptions(academyId, form) } : null,
  };
};

export const editReceipt = async (academyId, key, { data: raw }) => {
  const row = await findReceiptRow(academyId, key);
  const { form } = await openActivity(academyId, row.form);
  if (!canEdit(form)) throw new ShareError(403, "guestClosed");
  const data = await checkedAnswers(academyId, form, raw);
  const before = plainData(row.data);
  // 교사가 적은 답은 두고, 낸 사람의 답은 통째로 바꾼다. 조건이 바뀌어 가려진 칸의 옛 답이 남지 않는다
  const mine = new Set(guestFieldsOf(form).map((field) => String(field._id)));
  const next = { ...Object.fromEntries(Object.entries(before).filter(([id]) => !mine.has(id))), ...data };
  const moved = row._seatFreed ? { ok: true, claimed: [], release: [] } : await claimMovedDupKeys(models(academyId), form, before, next, { rowId: row._id });
  if (!moved.ok) throw taken();
  row.data = next;
  row._updatedAt = new Date();
  row.markModified("data");
  try {
    await row.save();
  } catch (err) {
    await releaseCounterKeys(models(academyId), form._id, moved.claimed);
    throw err;
  }
  await releaseCounterKeys(models(academyId), form._id, moved.release);
};

/** 응답을 지우고 잡은 자리를 놓는다. 취소와 보관 기간이 끝난 응답이 함께 쓴다. */
export const eraseGuestRow = async (academyId, row, form) => {
  await row.deleteOne();
  const setup = form && freeDupSetup(form);
  if (setup && !row._seatFreed) await releaseCounterKeys(models(academyId), form._id, rowDupKeys(setup, plainData(row.data)));
};

/** 낸 사람이 거둔다. 마감한 뒤에도, 학교가 링크를 끄거나 활동을 지운 뒤에도 할 수 있다: 동의를 거두는 일이다. */
export const cancelReceipt = async (academyId, key) => {
  const row = await findReceiptRow(academyId, key);
  await eraseGuestRow(academyId, row, await AltForm(academyId).findById(row.form));
};
