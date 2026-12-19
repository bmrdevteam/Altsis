/**
 * 「내 AI에 맡기기」 미리보기와 보내기(#2179 후속, 설계 문서 §4).
 *
 * 턴이 답 말풍선에 남긴 handoff(alter/inbox/turnHandoff.js)로 요청 글을 다시 짓는다. 짓는 일은 늘
 * contract.buildInboxRequest 한 곳이다(학생 이름·사람을 가리키는 숫자 가림). 선생님은 밖으로 나갈 글을 그대로 보고
 * 누르고, 보내는 요청은 본 글의 지문과 같아야 한다. 보낸 뒤에는 웹훅이 있으면 개인 에이전트를 깨운다.
 */
import mongoose from "mongoose";
import { AlterError } from "../alter/core/errors.js";
import { buildInboxRequest, INBOX_KINDS, OPEN_STATUSES } from "../alter/inbox/contract.js";
import { AlterConversation, AlterInboxRequest, AlterMessage, Registration } from "../models/index.js";
import { createInboxRequest, inboxOpenFor, publicRow } from "./alterInbox.js";
import { newPageToken, pagePath, pagePathOf, pageUrl } from "./alterInboxToken.js";

const notFound = (text = "맡길 초안을 찾을 수 없습니다.") => new AlterError("NOT_FOUND", 404, text);

/** 내 대화의 답 말풍선과 그 대화(학기·학교). */
const ownMessage = async (academyId, user, messageId) => {
  if (!mongoose.isValidObjectId(String(messageId || ""))) throw notFound();
  const msg = await AlterMessage(academyId).findOne({ _id: messageId, role: "assistant", isDeleted: false }).lean();
  if (!msg?.handoff?.kind) throw notFound();
  const conv = await AlterConversation(academyId)
    .findOne({ _id: msg.conversation, user: user._id, isDeleted: false })
    .select("season school")
    .lean();
  if (!conv) throw notFound();
  return { msg, conv };
};

const seasonStudentNames = async (academyId, season) =>
  (await Registration(academyId).find({ season, role: "student" }).select("userName").lean())
    .map((row) => row?.userName)
    .filter(Boolean);

export const studentIn = async (academyId, user, season) =>
  Boolean(await Registration(academyId).exists({ season, user: user._id, role: "student" }));

const build = async (academyId, msg, conv) =>
  buildInboxRequest({
    toolName: msg.handoff.tool,
    args: msg.handoff.args || {},
    request: msg.handoff.request,
    studentNames: await seasonStudentNames(academyId, conv.season),
  });

/** 이미 보낸 요청(아직 열린 것)이 있으면 그 줄. */
const sentRequest = async (academyId, user, msg) => {
  const requestId = msg.handoff?.requestId;
  if (!requestId) return null;
  const doc = await AlterInboxRequest(academyId).findOne({ requestId, user: user._id }).lean();
  return doc ? { ...publicRow(doc), pagePath: pagePathOf(doc) } : null;
};

/**
 * 밖으로 나갈 요청 글 미리보기.
 * @returns {Promise<{ open: boolean, sent: object|null, preview?: object, fingerprint?: string, error?: string }>}
 */
export const previewHandoff = async (academyId, user, messageId) => {
  const { msg, conv } = await ownMessage(academyId, user, messageId);
  const [built, open, sent] = await Promise.all([
    build(academyId, msg, conv),
    studentIn(academyId, user, conv.season).then((student) => inboxOpenFor(academyId, user, { student })),
    sentRequest(academyId, user, msg),
  ]);
  if (built.error) return { open, sent, error: built.reason };
  return {
    open,
    sent,
    preview: {
      kind: built.kind,
      kindLabel: INBOX_KINDS[built.kind]?.label || "",
      title: built.title,
      brief: built.brief,
      target: built.target,
      masked: built.masked,
    },
    fingerprint: built.fingerprint,
  };
};

/**
 * 미리보기에서 본 요청을 요청함에 넣는다.
 * @returns {Promise<{ request: object, version: number, notice: object }>}
 */
export const sendHandoff = async (academyId, user, messageId, fingerprint) => {
  const { msg, conv } = await ownMessage(academyId, user, messageId);
  const student = await studentIn(academyId, user, conv.season);
  if (!(await inboxOpenFor(academyId, user, { student }))) {
    throw new AlterError("FORBIDDEN", 403, "요청함이 꺼져 있습니다. 설정의 외부 AI 연결에서 요청함을 켜 주세요.");
  }
  const sent = await sentRequest(academyId, user, msg);
  if (sent && OPEN_STATUSES.includes(sent.status)) throw new AlterError("CONFLICT", 409, "이미 개인 AI에 맡긴 초안입니다.");
  const built = await build(academyId, msg, conv);
  if (built.error) throw new AlterError("INVALID_INPUT", 400, built.reason);
  if (built.fingerprint !== String(fingerprint || "")) {
    throw new AlterError("CONFLICT", 409, "미리보기를 연 뒤 요청 글이 바뀌었습니다. 다시 열어 확인해 주세요.");
  }
  const page = newPageToken(academyId);
  const { doc, version } = await createInboxRequest(academyId, {
    user,
    season: conv.season,
    school: conv.school,
    conversationId: String(conv._id),
    built,
    page: page.stored,
  });
  await AlterMessage(academyId).updateOne({ _id: msg._id }, { $set: { "handoff.requestId": doc.requestId } });
  return {
    request: { ...publicRow(doc), pagePath: pagePath(page.token) },
    version,
    // 알릴 때 쓰는 것(웹훅·메일). 요청 글은 만들 때 이미 가렸다.
    notice: { requestId: doc.requestId, kind: doc.kind, title: doc.title, brief: doc.brief, pageUrl: pageUrl(page.token) },
  };
};
