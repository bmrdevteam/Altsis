/**
 * 요청함 새 요청을 선생님 본인 메일로 알린다(2026-12-19 사용자 결정: 메일 알림 + 요청 한 건 페이지).
 * 제미나이 앱처럼 메일을 지켜보는 개인 AI가 이 메일로 깨어나 요청 페이지를 연다.
 *
 * - 본인 설정(메일로 알리기)이 켜졌고, 학원 메일 알림이 켜져 있고 SMTP가 있을 때만 보낸다. 받는 사람은 그 선생님 계정 메일 하나다.
 * - 메일에는 요청을 만들 때 이미 가린 요청 글(학생 이름·번호 가림)과 요청 페이지 주소, 쓰는 법을 싣는다.
 */
import { INBOX_KINDS, pageGuide } from "../alter/inbox/contract.js";
import { User } from "../models/index.js";
import {
  buildNotificationEmail,
  loadAcademySmtp,
  resolveRecipientEmail,
  sendMail,
} from "./notificationEmail.js";

/** 알림 메일 내용(제목·본문·주소). */
export const inboxMailContent = ({ kind, title, brief, url }) => {
  const label = INBOX_KINDS[kind]?.label || "초안";
  return {
    title: `[Altsis] 개인 AI 요청: ${title || `${label} 초안`}`,
    category: "Alter 요청함",
    description: [`종류: ${label}`, "", "요청:", brief || "", "", pageGuide(kind)].join("\n"),
    url,
  };
};

/**
 * @returns {Promise<{ sent: boolean, reason?: string }>}
 */
export const sendInboxMail = async (academyId, userId, request, deps = {}) => {
  const { academy, smtp } = await (deps.loadAcademySmtp || loadAcademySmtp)(academyId);
  if (!academy || academy.emailNotifyEnabled !== true) return { sent: false, reason: "EMAIL_NOTIFY_DISABLED" };
  if (!smtp) return { sent: false, reason: "EMAIL_SMTP_NOT_CONFIGURED" };
  const user = await (deps.findUser || ((id) => User(academyId).findById(id).select("email snsId isActive").lean()))(userId);
  const to = user && user.isActive !== false ? resolveRecipientEmail(user) : "";
  if (!to) return { sent: false, reason: "EMAIL_ADDRESS_MISSING" };
  await (deps.sendMail || sendMail)(smtp, { to, ...buildNotificationEmail(inboxMailContent(request)) });
  return { sent: true };
};
