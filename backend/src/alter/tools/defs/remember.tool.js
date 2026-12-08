/**
 * 사용자가 "기억해 줘"라고 명시한 내용을 Alter 기억으로 저장한다. 확인 카드를 누른 뒤에만 저장한다.
 * 대화를 스스로 기억으로 만들지 않는다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import {
  assertMemoryRoom,
  checkMemoryContent,
  createMemory,
  MEMORY_LIMITS,
} from "../../../services/alterMemories.js";
import { defineTool } from "../defineTool.js";

const input = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "기억할 내용이 필요합니다.")
      .max(MEMORY_LIMITS.content, `기억은 ${MEMORY_LIMITS.content}자까지입니다.`),
    kind: z.enum(["preference", "context"]).optional(),
  })
  .strict();

const refusal = (err) => {
  if (err instanceof AlterError) return { error: err.code, summary: err.message };
  throw err;
};

const remember = defineTool({
  name: "remember",
  label: "기억 저장",
  description:
    "사용자가 기억해 달라고 한 선호나 맥락 한 가지를 본인 Alter 기억에 저장합니다. 확인 카드를 만들고, 누르면 저장합니다.",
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
    costTier: "low",
  },
  promptHints: [
    "사용자가 기억해 달라고 분명히 말할 때만 remember를 부르세요. 대화 내용을 스스로 기억으로 만들지 마세요. 말투·형식 같은 선호는 kind preference, 담당 업무 같은 사실은 context입니다. 학생 이름·상담 내용은 저장할 수 없다고 말하세요.",
  ],
  include: () => true,
  async propose(ctx, data) {
    try {
      const text = await checkMemoryContent({ academyId: ctx.academyId, content: data.content });
      await assertMemoryRoom({ academyId: ctx.academyId, userId: ctx.user?._id });
      return { summary: `「${text}」을(를) Alter 기억에 저장합니다.` };
    } catch (err) {
      return refusal(err);
    }
  },
  async commit(ctx, data) {
    const memory = await createMemory({
      academyId: ctx.academyId,
      user: ctx.user,
      schoolId: ctx.schoolId,
      kind: data.kind,
      content: data.content,
      source: "confirmed",
    });
    return { summary: `「${memory.content}」을(를) 기억했습니다. 설정의 Alter 기억에서 고치거나 지울 수 있습니다.` };
  },
});

export default remember;
