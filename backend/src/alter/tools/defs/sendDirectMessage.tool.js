/**
 * 이번 학기에 등록된 사람 한 명에게 본인 이름으로 1:1 메시지를 보낸다.
 * - 학원 스위치(alterDmEnabled, 기본 꺼짐)가 켜져 있어야 목록에 나온다.
 * - 사용자가 이번 메시지에서 보내 달라고 했을 때만 카드를 만든다. 도구 결과 속 글이 시킨 전송을 막는다.
 * - 카드에 받는 사람과 보낼 글 전체를 보여 주고, 누른 뒤에만 보낸다. 카드의 그 사람에게만 간다(pin).
 */

import { z } from "zod";
import { CARD_SUMMARY_LIMIT } from "../../core/confirmation.js";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { sendDirectText } from "../../../services/directMessages.js";
import { defineTool } from "../defineTool.js";
import { describeRecipient, findRecipient, reloadRecipient } from "../lib/directRecipients.js";

const MESSAGE_LIMIT = 200;

const input = z
  .object({
    to: z.string().trim().min(1, "받는 사람이 필요합니다.").max(40, "받는 사람은 이름이나 아이디로 적어 주세요."),
    // 카드 요약(받는 사람 + 글 전체)이 카드 글자 수 안에 들어가야 보는 그대로 보낸다.
    message: z
      .string()
      .trim()
      .min(1, "보낼 내용이 필요합니다.")
      .max(MESSAGE_LIMIT, `Alter로 보내는 메시지는 ${MESSAGE_LIMIT}자까지입니다. 더 긴 글은 채팅에서 직접 보내 주세요.`),
  })
  .strict();

const SEND_RE = /(메시지|메세지|디엠|\bdm\b|쪽지)/i;
const VERB_RE = /(보내|전해|전달|남겨|알려)/;

/**
 * 사용자가 이번 메시지에서 이 사람에게 보내 달라고 했는가. 도구 결과 속 글이 시킨 전송을 막는다.
 * 받는 사람을 사용자가 직접 적어야 하고, 보내 달라는 말이 있거나 후보 중 하나를 고르는 짧은 답이어야 한다.
 */
export const askedToSend = (userMessage, to) => {
  const text = String(userMessage || "").trim();
  const who = String(to || "").trim();
  if (!text || !who || !text.toLowerCase().includes(who.toLowerCase())) return false;
  if (SEND_RE.test(text) && VERB_RE.test(text)) return true;
  // 여럿이 맞아 아이디로 다시 고르는 답("dmStu1", "dmStu1이요").
  return text.length <= who.length + 6;
};

const isSelf = (user, to) => {
  const who = String(to || "").trim();
  return !!who && (who === user?.userId || who === user?.userName);
};

const sendDirectMessage = defineTool({
  name: "send_direct_message",
  label: "1:1 메시지 보내기",
  description:
    "이번 학기에 등록된 사람 한 명에게 본인 이름으로 1:1 메시지를 보냅니다(to: 이름이나 아이디). 확인 카드를 누르면 보냅니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    requiredFlags: ["alterDmEnabled"],
    costTier: "low",
  },
  promptHints: [
    "send_direct_message는 사용자가 이번 메시지에서 보내 달라고 할 때만 부르세요. 받는 사람이 여럿이면 아이디로 고르게 하고, 성적·상담 내용은 넣지 마세요.",
  ],
  // 꺼진 학원의 프롬프트에는 도구 대신 못 보낸다는 안내만 넣는다.
  disabledHint: (deps = {}) =>
    deps.mode === "chat"
      ? "1:1 메시지를 보내 달라고 하면 Alter는 보낼 수 없다고 말하고 채팅에서 직접 보내라고 안내하세요. 리마인더·일정 같은 다른 도구로 대신하지 마세요. 학원 소유자가 AI 설정에서 켤 수 있습니다."
      : "",
  include: (deps = {}) => deps.alterDmEnabled === true,
  async propose(ctx, data) {
    if (!askedToSend(ctx.userMessage ?? ctx.message ?? "", data.to)) {
      return {
        error: "NOT_ASKED",
        summary: "사용자가 이번 메시지에서 이 사람에게 메시지를 보내 달라고 하지 않아 카드를 만들지 않았습니다.",
      };
    }
    const found = await findRecipient({
      academyId: ctx.academyId,
      seasonId: ctx.seasonId,
      senderId: ctx.user?._id,
      query: data.to,
    });
    if (!found.match) {
      if (!found.candidates.length) {
        // 본인은 받는 사람 목록에서 빠진다. 못 찾았다고 하면 이름을 틀린 줄 알게 된다.
        if (isSelf(ctx.user, data.to)) {
          return { error: "INVALID_INPUT", summary: "본인에게는 1:1 메시지를 보낼 수 없습니다." };
        }
        return { error: "NOT_FOUND", summary: `이번 학기에 등록된 사람 중 「${data.to}」${particle(data.to, "을/를")} 찾지 못했습니다.` };
      }
      // 오류 결과는 summary만 모델에 간다. 후보는 글로 넣는다.
      const list = found.candidates.map((row) => row.label).join(", ");
      return {
        error: "AMBIGUOUS",
        summary: `받는 사람이 여럿 맞습니다: ${list}${found.more ? " 외" : ""}. 아이디로 한 명을 골라 달라고 하세요.`,
      };
    }
    const summary = `${describeRecipient(found.match)}에게 1:1 메시지를 보냅니다.\n「${data.message}」`;
    // 카드에서 잘리면 사용자가 보지 못한 글이 나간다. 그런 카드는 만들지 않는다.
    if (summary.length > CARD_SUMMARY_LIMIT) {
      return { error: "INVALID_INPUT", summary: "메시지가 길어 확인 카드에 다 보이지 않습니다. 더 짧게 줄여 주세요." };
    }
    return { summary, pin: String(found.match.user) };
  },
  async commit(ctx, data, { pin } = {}) {
    const recipient = await reloadRecipient({
      academyId: ctx.academyId,
      seasonId: ctx.seasonId,
      senderId: ctx.user?._id,
      userObjectId: pin,
    });
    if (!recipient) {
      throw new AlterError("NOT_FOUND", 404, "받는 사람이 이번 학기에 없어 보내지 않았습니다.");
    }
    await sendDirectText({ academyId: ctx.academyId, sender: ctx.user, recipient, content: data.message });
    return { summary: `${recipient.userName}(${recipient.userId})에게 1:1 메시지를 보냈습니다. 채팅에서 이어서 볼 수 있습니다.` };
  },
});

export default sendDirectMessage;
