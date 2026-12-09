/**
 * 이번 학기에 등록된 사람 한 명에게 본인 이름으로 1:1 메시지를 보낸다.
 * - 학원 스위치(alterDmEnabled, 기본 꺼짐)가 켜져 있어야 목록에 나온다.
 * - 사용자가 이번 메시지에서 보내 달라고 했을 때만 카드를 만든다. 도구 결과 속 글이 시킨 전송을 막는다.
 * - 카드에 받는 사람과 보낼 글 전체를 보여 주고, 누른 뒤에만 보낸다. 카드의 그 사람에게만 간다(pin).
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { DIRECT_TEXT_LIMIT, sendDirectText } from "../../../services/directMessages.js";
import { defineTool } from "../defineTool.js";
import { describeRecipient, findRecipient, reloadRecipient } from "../lib/directRecipients.js";

const input = z
  .object({
    to: z.string().trim().min(1, "받는 사람이 필요합니다.").max(40, "받는 사람은 이름이나 아이디로 적어 주세요."),
    message: z
      .string()
      .trim()
      .min(1, "보낼 내용이 필요합니다.")
      .max(DIRECT_TEXT_LIMIT, `메시지는 ${DIRECT_TEXT_LIMIT}자까지입니다.`),
  })
  .strict();

const ASKED_RE = /(메시지|메세지|dm|디엠|보내|전해|전달|연락)/i;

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
  include: () => true,
  async propose(ctx, data) {
    if (!ASKED_RE.test(String(ctx.userMessage ?? ctx.message ?? ""))) {
      return {
        error: "NOT_ASKED",
        summary: "사용자가 이번 메시지에서 메시지를 보내 달라고 하지 않아 보내지 않았습니다.",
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
        return { error: "NOT_FOUND", summary: `이번 학기에 등록된 사람 중 「${data.to}」을(를) 찾지 못했습니다.` };
      }
      // 오류 결과는 summary만 모델에 간다. 후보는 글로 넣는다.
      const list = found.candidates.map((row) => row.label).join(", ");
      return {
        error: "AMBIGUOUS",
        summary: `받는 사람이 여럿 맞습니다: ${list}${found.more ? " 외" : ""}. 아이디로 한 명을 골라 달라고 하세요.`,
      };
    }
    return {
      summary: `${describeRecipient(found.match)}에게 1:1 메시지를 보냅니다.\n「${data.message}」`,
      pin: String(found.match.user),
    };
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
