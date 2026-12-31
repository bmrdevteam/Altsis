/**
 * 관리자 양식의 내용(제목·본문) 저장. 두 사람이 같은 양식을 함께 고칠 때 나중에 저장한 사람이 앞사람의 것을 모르고 덮지 않게 한다.
 *
 * 편집기는 양식을 열 때 내용 표(tag)를 받고, 저장할 때 그 표를 함께 보낸다. 지금 저장된 내용의 표와 다르면 그사이 누가 저장한 것이다.
 * 표는 저장된 내용에서 셈하므로 예전 양식을 옮길 것이 없고, 권한이나 발급 설정만 바꾼 것은 겹침으로 보지 않는다.
 */
import crypto from "crypto";
import { Form } from "../models/index.js";

export const SAVED_ELSEWHERE = "FORM_SAVED_ELSEWHERE";
const MAX_TRIES = 3;

/** 내용이 같으면 같은 표. DB에서 읽은(lean) 값으로만 셈한다. */
export const contentTagOf = (form) =>
  crypto
    .createHash("sha1")
    .update(JSON.stringify([form?.title ?? "", form?.data ?? []]))
    .digest("base64url");

/** 먼저 저장한 사람과 때. 그 뒤 다른 길로 내용이 바뀌었으면 누구인지 알 수 없다. */
const lastSaveOf = (form, tag) => (form.contentSaved?.tag === tag ? { userName: form.contentSaved.userName, savedAt: form.contentSaved.savedAt } : { savedAt: form.updatedAt });

/**
 * @param {object} input
 * @param {string} input.academyId
 * @param {string} input.formId
 * @param {{ title: string, data: object[] }} input.content
 * @param {string} [input.baseTag] 고치기 시작한 내용의 표. 없으면 겹침을 보지 않는다
 * @param {{ userId: string, userName: string }} input.user
 * @returns {Promise<{ form?: object, conflict?: { contentTag: string, savedAt: Date, userName?: string } }>} 양식이 없으면 빈 객체
 */
export const saveFormContent = async ({ academyId, formId, content, baseTag, user }) => {
  const Model = Form(academyId);
  for (let left = MAX_TRIES - 1; ; left -= 1) {
    const before = await Model.findById(formId).select("+contentSaved").lean();
    if (!before) return {};
    const current = contentTagOf(before);
    const next = { title: content.title, data: content.data };
    // 연결이 끊겨 같은 내용을 다시 보낸 것은 겹침이 아니다.
    if (baseTag && baseTag !== current && contentTagOf(next) !== current) {
      return { conflict: { contentTag: current, ...lastSaveOf(before, current) } };
    }
    const contentSaved = { userId: user.userId, userName: user.userName, savedAt: new Date(), tag: contentTagOf(next) };
    // 읽은 뒤 쓰기 전에 다른 사람이 저장했으면 맞는 문서가 없어 처음부터 다시 본다. 거듭 어긋나면 그냥 저장해 막히지 않게 한다.
    const form = await Model.findOneAndUpdate(
      { _id: formId, ...(left > 0 && { updatedAt: before.updatedAt ?? null }) },
      { $set: { ...next, contentSaved } },
      { new: true, runValidators: true }
    ).lean();
    if (form || left === 0) return form ? { form: { ...form, contentTag: contentTagOf(form) } } : {};
  }
};

/** 편집기가 여는 양식. 내용과 그 표를 같은 때에 읽은 것으로 준다. */
export const readFormForEdit = async (academyId, form) => {
  const { title, data } = (await Form(academyId).findById(form._id).select("title data").lean()) ?? form;
  return { ...form.toObject(), title, data, contentTag: contentTagOf({ title, data }) };
};
