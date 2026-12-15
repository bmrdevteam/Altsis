/**
 * 사용자가 "기억해 줘"라고 명시한 내용을 Alter 기억으로 저장한다. 확인 카드를 누른 뒤에만 저장한다.
 * 대화를 스스로 기억으로 만들지 않는다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import {
  assertMemoryNotDuplicate,
  assertMemoryRoom,
  checkMemoryContent,
  createMemory,
  MEMORY_LIMITS,
} from "../../../services/alterMemories.js";
import { assertNotInSchoolContext } from "../../../services/alterSchoolMemories.js";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { readMemory } from "../lib/savedRead.js";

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

/**
 * 사용자가 이번 턴에 직접 기억을 부탁했는가. 도구 결과 속 글이 시킨 저장을 막는다.
 * 「기억」이라는 낱말만으로는 부탁이 아니다(#878: "내 개인 기억에 있는 거야?"는 묻기). 부탁하는 말꼴만 본다.
 */
const ASKED_RE =
  /(기억\s*(좀\s*)?(해|하고)\s*(줘|주|둬|두|놔|놓|달라|있어\s*줘)|기억(으로|에)\s*(저장|남겨|넣어|담아)|외워\s*(줘|주|둬|두|놔)|잊지\s*(마|말아)|(메모|저장)\s*(좀\s*)?해\s*(줘|주|둬|두|놔)|\bremember\b)/i;

export const askedToRemember = (text) => ASKED_RE.test(String(text ?? ""));

const refusal = (err) => {
  if (err instanceof AlterError) return { error: err.code, summary: err.message };
  logger.error(`alter remember propose: ${err?.message}`);
  return { error: "TOOL_ERROR", summary: "지금은 기억을 저장할 수 없습니다. 잠시 후 다시 요청해 주세요." };
};

const remember = defineTool({
  name: "remember",
  label: "기억 저장",
  description:
    "사용자가 기억해 달라고 한 선호·맥락 하나를 본인 Alter 기억에 저장합니다(확인 카드).",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "",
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
    if (!askedToRemember(ctx.userMessage ?? ctx.message)) {
      return {
        error: "NOT_ASKED",
        summary: "사용자가 이번 메시지에서 기억해 달라고 하지 않아 저장하지 않았습니다.",
      };
    }
    try {
      const text = await checkMemoryContent({ academyId: ctx.academyId, content: data.content });
      await assertMemoryNotDuplicate({
        academyId: ctx.academyId,
        userId: ctx.user?._id,
        content: text,
      });
      await assertNotInSchoolContext({ academyId: ctx.academyId, schoolId: ctx.schoolId, content: text });
      await assertMemoryRoom({ academyId: ctx.academyId, userId: ctx.user?._id });
      return { summary: `「${text}」${particle(text, "을/를")} Alter 기억에 저장합니다.` };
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
    return {
      summary: `「${memory.content}」${particle(memory.content, "을/를")} 기억했습니다. 설정의 「Alter › 기억」에서 고치거나 지울 수 있습니다.`,
      expect: { id: memory._id, content: memory.content },
    };
  },
  // 저장 뒤 다시 읽기(#879): 기억이 본인 것으로 남았고 내용이 저장한 대로인지.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.id) return null;
    const memory = await readMemory(ctx.academyId, expect.id);
    if (!memory || String(memory.user) !== String(ctx.user?._id)) return { ok: false, note: "기억 목록에서 찾지 못했습니다." };
    return memory.content === expect.content ? { ok: true } : { ok: false, note: "저장된 기억 내용이 다릅니다." };
  },
});

export default remember;
