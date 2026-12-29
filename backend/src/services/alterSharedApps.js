/**
 * Alter 웹 앱 학교 안 링크(2026-12-19 사용자: 공유는 학교 안 링크로).
 *
 * 경계:
 * - 링크는 같은 학원(DB)에서, 그 학교에 등록된 사람이 로그인했을 때만 열린다. 바깥 공개 링크가 아니다.
 * - HTML은 화면이 보낸 것을 그대로 믿지 않는다. 만든 사람 자신의 그 학교 대화에 저장된 웹 앱 초안(docType web)과
 *   같은지 서버가 확인하고 그 초안을 복사한다. 그래서 Alter가 만든 앱만 링크가 된다.
 * - 여는 쪽도 실행 카드와 같은 막힌 창에서 돈다(화면 WebDocFrame). 링크는 만든 사람이 언제든 끈다.
 */
import { AlterConversation } from "../models/AlterConversation.js";
import { AlterMessage } from "../models/AlterMessage.js";
import { AlterSharedApp } from "../models/AlterSharedApp.js";
import { AlterError } from "../alter/core/errors.js";

/** 실행 카드가 실행하는 가장 큰 문서(frontend alterUi/webDoc.ts WEB_DOC_MAX_BYTES)와 맞춘다. */
export const SHARED_APP_MAX_BYTES = 300 * 1024;
/** 같은 제목의 앱 초안을 이만큼 최근 것까지 맞춰 본다. */
const DRAFT_LOOKBACK = 30;

const isId = (value) => /^[a-f0-9]{24}$/i.test(String(value || ""));
const fail = (status, message) => new AlterError("", status, message);

/** 사용자가 그 학교에 등록돼 있는가. */
export const inSchool = (user, schoolId) =>
  (user?.schools || []).some((row) => String(row?.school || "") === String(schoolId || ""));

const sameApp = (a, b) => String(a || "").trim() === String(b || "").trim();

/** 열람 화면에 보낼 값. 만든 사람 외에는 소유 정보 중 이름만 본다. */
export const sharedAppView = (row, user) => ({
  _id: String(row._id),
  title: row.title,
  html: row.html,
  version: row.version || 1,
  ownerName: row.ownerName || "",
  createdAt: row.createdAt,
  isOwner: String(row.owner) === String(user?._id),
});

/**
 * 만든 사람 대화의 웹 앱 초안을 찾아 링크를 만든다. 같은 앱 같은 판이면 켜 있는 링크를 다시 쓴다.
 * @returns {Promise<{ _id: string }>}
 */
export const createSharedApp = async ({ academyId, user, schoolId, title, html }) => {
  if (!isId(schoolId) || !inSchool(user, schoolId)) throw fail(403, "이 학교의 링크를 만들 수 없습니다.");
  const source = String(html || "").trim();
  if (!source) throw fail(400, "공유할 앱이 없습니다.");
  if (Buffer.byteLength(source, "utf8") > SHARED_APP_MAX_BYTES) throw fail(400, "앱이 너무 커서 링크로 열 수 없습니다.");
  const conversations = await AlterConversation(academyId).find({ user: user._id, school: schoolId }).select("_id").lean();
  if (!conversations.length) throw fail(404, "이 학교 대화에서 만든 앱을 찾지 못했습니다.");
  const drafts = await AlterMessage(academyId)
    .find({
      conversation: { $in: conversations.map((row) => row._id) },
      role: "assistant",
      isDeleted: { $ne: true },
      "draft.docType": "web",
      "draft.title": String(title || "").trim(),
    })
    .sort({ createdAt: -1 })
    .limit(DRAFT_LOOKBACK)
    .select("draft")
    .lean();
  const draft = drafts.map((row) => row.draft).find((row) => sameApp(row?.content, source));
  if (!draft) throw fail(404, "이 대화에서 만든 앱을 찾지 못했습니다.");
  const version = Number(draft.version) > 1 ? Math.floor(Number(draft.version)) : 1;
  const existing = await AlterSharedApp(academyId)
    .findOne({ owner: user._id, school: schoolId, title: draft.title, version, revokedAt: null })
    .sort({ createdAt: -1 })
    .lean();
  if (existing && sameApp(existing.html, draft.content)) return { _id: String(existing._id) };
  const row = await AlterSharedApp(academyId).create({
    school: schoolId,
    owner: user._id,
    ownerName: user.userName || "",
    title: draft.title,
    html: String(draft.content || "").trim(),
    version,
  });
  return { _id: String(row._id) };
};

/** 링크를 연다. 그 학교에 등록된 사람만, 꺼지지 않은 링크만. */
export const openSharedApp = async ({ academyId, user, id }) => {
  if (!isId(id)) throw fail(404, "링크를 찾을 수 없습니다.");
  const row = await AlterSharedApp(academyId).findById(id).lean();
  const owner = row && String(row.owner) === String(user?._id);
  if (!row || (row.revokedAt && !owner)) throw fail(404, "링크를 찾을 수 없거나 꺼졌습니다.");
  if (!owner && !inSchool(user, row.school)) throw fail(403, "이 학교 사람만 열 수 있습니다.");
  return { ...sharedAppView(row, user), revoked: !!row.revokedAt };
};

/** 만든 사람이 링크를 끈다. */
export const revokeSharedApp = async ({ academyId, user, id }) => {
  if (!isId(id)) throw fail(404, "링크를 찾을 수 없습니다.");
  const row = await AlterSharedApp(academyId).findOneAndUpdate(
    { _id: id, owner: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { new: true }
  );
  if (!row) throw fail(404, "끌 링크를 찾을 수 없습니다.");
  return { ok: true };
};
