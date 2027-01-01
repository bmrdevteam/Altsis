/**
 * 활동을 계정 없이 내는 링크 켜기·고치기·끄기.
 * 켜는 사람은 그 활동을 고칠 수 있는 교사와 학교 관리자이고, 학교 관리자가 허락한 학교(School.guestSubmitEnabled)에서만 켜진다.
 * 문서·파일의 외부 공유(School.shareEnabled)와 스위치가 다르다: 보이는 일과 밖의 사람의 개인정보를 모으는 일은 따로 정한다.
 */
import crypto from "crypto";
import { School } from "../../models/index.js";
import { GuestLink } from "../../models/GuestLink.js";
import { isSchoolManager } from "../../utils/schoolManager.js";
import { addDays, dayKey, startOfDayUtc } from "../../utils/schoolTime.js";
import { loadSchoolTimeZone } from "../academyTimeZone.js";
import { canModifyForm } from "../altForms.js";
import { boardAccess } from "../boardAccess.js";
import { loadLiveFormBoard } from "../liveFormBoard.js";
import { ShareError } from "../share/errors.js";
import { leftOutFields, whyNotGuest } from "./answers.js";

/** 기한과 보관 기간을 고르지 않고 켰을 때 */
export const DEFAULT_DAYS = 30;
export const DEFAULT_KEEP_MONTHS = 6;
const KEEP_MONTHS_MAX = 36;
const PURPOSE_MAX = 200;
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

const roleOf = (access) => (typeof access === "string" ? access : access?.role);

const openForm = async ({ academyId, user }, formId) => {
  const { form, board, error } = await loadLiveFormBoard(academyId, formId);
  if (error) throw new ShareError(404, "guestNotFound");
  const isStaff = isSchoolManager(user, board.school) || roleOf(await boardAccess(academyId, board, user)) === "teacher";
  if (!isStaff || !canModifyForm(form, board, user)) throw new ShareError(403, "guestNotAllowed");
  const school = await School(academyId).findById(board.school).select("guestSubmitEnabled").lean();
  if (school?.guestSubmitEnabled !== true) throw new ShareError(403, "guestOffAtSchool");
  return { form, school };
};

const view = (academyId, form, link, zone) => ({
  link: link?.open
    ? {
        path: `${academyId}/${link.secret}`,
        until: link.expiresAt ? dayKey(new Date(link.expiresAt.getTime() - 1), zone) : null,
        purpose: link.purpose,
        keepMonths: link.keepMonths,
      }
    : null,
  // 켜기 전에 미리 알린다: 밖에는 보이지 않는 칸
  leftOut: leftOutFields(form).map((field) => field.label),
});

const expiryOf = (until, zone) => {
  const end = DAY_KEY.test(until) ? startOfDayUtc(addDays(until, 1), zone) : null;
  if (!end || end <= new Date()) throw new ShareError(400, "shareBadUntil");
  return end;
};

const purposeOf = (value) => {
  const purpose = value.trim();
  if (!purpose || purpose.length > PURPOSE_MAX) throw new ShareError(400, "guestPurposeInvalid");
  return purpose;
};

const keepMonthsOf = (value) => {
  if (!Number.isInteger(value) || value < 1 || value > KEEP_MONTHS_MAX) throw new ShareError(400, "guestKeepInvalid");
  return value;
};

export const readGuestLink = async (ctx, formId) => {
  const { form } = await openForm(ctx, formId);
  const [link, zone] = await Promise.all([GuestLink(ctx.academyId).findOne({ form: form._id }).lean(), loadSchoolTimeZone(ctx.academyId)]);
  return view(ctx.academyId, form, link, zone);
};

/**
 * 링크를 켜거나 고친다. 켜져 있으면 주소는 그대로다.
 * @param {{ until?: string, purpose?: string, keepMonths?: number }} input
 */
export const saveGuestLink = async (ctx, formId, input) => {
  const { form } = await openForm(ctx, formId);
  const reason = form.isDraft ? { kind: "guestOnlyPublic" } : whyNotGuest(form);
  if (reason) throw new ShareError(409, reason.kind, reason.params);
  const zone = await loadSchoolTimeZone(ctx.academyId);
  const Links = GuestLink(ctx.academyId);
  const before = await Links.findOne({ form: form._id });
  const link = before ?? new Links({ form: form._id, school: form.school, purpose: form.title.slice(0, PURPOSE_MAX), keepMonths: DEFAULT_KEEP_MONTHS, createdBy: ctx.user._id });
  if (!before?.open) {
    link.secret = crypto.randomBytes(32).toString("hex");
    link.open = true;
    link.expiresAt = expiryOf(addDays(dayKey(new Date(), zone), DEFAULT_DAYS), zone);
  }
  if (input.until !== undefined) link.expiresAt = expiryOf(input.until, zone);
  if (input.purpose !== undefined) link.purpose = purposeOf(input.purpose);
  if (input.keepMonths !== undefined) link.keepMonths = keepMonthsOf(input.keepMonths);
  await link.save();
  return view(ctx.academyId, form, link, zone);
};

export const closeGuestLink = async (ctx, formId) => {
  const { form } = await openForm(ctx, formId);
  await GuestLink(ctx.academyId).updateOne({ form: form._id }, { $set: { open: false } });
  return view(ctx.academyId, form, null);
};
