/**
 * 사용자가 "기억해 줘"라고 명시한 내용을 Alter 기억으로 저장한다. 확인 카드를 누른 뒤에만 저장한다.
 * 대화를 스스로 기억으로 만들지 않는다.
 * 저장소는 둘(tools/lib/memoryStores.js): 개인 기억과 학교 맥락(학교 관리자만). 카드에 저장할 곳과 글 원문을 그대로 보인다(#1361).
 * 무엇이 저장돼 있는지는 프롬프트 기억 칸이 두 저장소를 개수와 함께 늘 싣는다(agent/preload.js).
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
import { assertNotInSchoolContext, canWriteSchoolMemory, createSchoolMemory } from "../../../services/alterSchoolMemories.js";
import { keepQuotedName, withoutQuoted } from "../../core/quotedName.js";
import { asksToChange, isQuestionOrComplaint } from "../../routing/rules/intent.js";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { readMemory } from "../lib/savedRead.js";
import { sayAs, sayDone, sayField, sayValueAs } from "../../core/say.js";
import { pickStore, saysMemory, schoolOf, STORE_LABEL, STORES, storeName, withoutStoreWords } from "../lib/memoryStores.js";
import { commitMemoryEdit, proposeMemoryEdit } from "../lib/memoryEdit.js";

const input = z
  .object({
    action: z.enum(["save", "edit", "remove"]).optional().describe("save 저장(기본), edit 고치기, remove 지우기. target은 옛 글 일부"),
    content: z
      .string()
      .trim()
      .max(MEMORY_LIMITS.content, `기억은 ${MEMORY_LIMITS.content}자까지입니다.`)
      .optional(),
    target: z.string().trim().max(MEMORY_LIMITS.content).optional(), // 카드는 고른 항목 원문을 싣는다(#1768)
    kind: z.enum(["preference", "context"]).optional(),
    store: z.enum(STORES).optional(),
  })
  .strict();

/**
 * 사용자가 이번 턴에 직접 기억을 부탁했는가. 도구 결과 속 글이 시킨 저장을 막는다.
 * 「기억」이라는 낱말만으로는 부탁이 아니다(#878: "내 개인 기억에 있는 거야?"는 묻기). 부탁하는 말꼴만 본다.
 */
const ASKED_RE =
  /(기억\s*(좀\s*)?(해|하고)\s*(줘|주|둬|두|놔|놓|달라|있어\s*줘)|기억(으로|에)\s*(저장|남겨|넣어|담아)|외워\s*(줘|주|둬|두|놔)|잊지\s*(마|말아)|(메모|저장)\s*(좀\s*)?해\s*(줘|주|둬|두|놔)|\bremember\b)/i;

/**
 * 「기억해」 말꼴이 아니어도 저장소(기억·학교 맥락)를 가리키며 무언가를 하라고 시키면 부탁이다(#1788: 「학교 맥락에 추가해 줘」를
 * 낱말 하나 없다고 거절했다). 묻는 말은 아니고(#878), 따옴표 안 글은 저장할 내용이라 시키는 말로 보지 않는다.
 * 저장소 이름 「기억」은 바꾸기 동사 목록에도 있어 빼고 본다.
 */
const tellsStoreTo = (text) => {
  const said = withoutQuoted(String(text ?? ""));
  return saysMemory(said) && !isQuestionOrComplaint(said) && asksToChange(withoutStoreWords(said));
};

export const askedToRemember = (text) => ASKED_RE.test(String(text ?? "")) || tellsStoreTo(text);

const refusal = (err) => {
  if (err instanceof AlterError) return { error: err.code, summary: err.message };
  logger.error(`alter remember propose: ${err?.message}`);
  return { error: "TOOL_ERROR", summary: "지금은 기억을 저장할 수 없습니다. 잠시 후 다시 요청해 주세요." };
};

const remember = defineTool({
  name: "remember", mcp: "off",
  label: "기억 저장",
  description:
    "부탁한 선호·맥락을 기억에 저장·고치기·지우기.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "memory", // 설정 「Alter › 기억」이 열려 있으면 다시 읽는다(#878 26R: 저장 뒤 새로 고쳐야 보임)
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: [
    "사용자가 기억·학교 맥락에 넣어 달라고 할 때만 remember를 부르세요. 대화 내용을 스스로 기억으로 만들지 마세요. 선호는 kind preference, 사실은 context, 학교 맥락에 넣어 달라면 store school. 학생 이름·상담 내용은 저장할 수 없다고 말하세요.",
  ],
  include: () => true,
  async propose(ctx, data) {
    const asked = ctx.userMessage ?? ctx.message;
    // 고치기·지우기(#878 46R). 사용자 말이 기억·학교 맥락을 가리킬 때만(도구 결과 속 글이 시킨 지우기를 막는다).
    if (data.action === "edit" || data.action === "remove") {
      if (!saysMemory(asked)) return { error: "NOT_ASKED", summary: "사용자가 이번 메시지에서 기억·학교 맥락을 고치거나 지우라고 하지 않았습니다." };
      if (data.action === "edit" && !data.content) return { error: "INVALID_INPUT", summary: "고칠 때는 바꿀 글(content)이 필요합니다." };
      try {
        return await proposeMemoryEdit(ctx, data, pickStore(data.store, asked));
      } catch (err) {
        return refusal(err);
      }
    }
    if (!data.content) return { error: "INVALID_INPUT", summary: "기억할 내용이 필요합니다." };
    if (!askedToRemember(asked)) {
      return {
        error: "NOT_ASKED",
        summary: "사용자가 이번 메시지에서 기억해 달라고 하지 않아 저장하지 않았습니다.",
      };
    }
    const store = pickStore(data.store, asked);
    try {
      // 사용자가 따옴표로 준 글의 앞뒤를 잘라 내지 않는다(#1361: 「[피클 시험] 23R 학교 맥락:」이 카드에서 빠짐).
      const text = await checkMemoryContent({ academyId: ctx.academyId, content: keepQuotedName(data.content, asked) });
      if (store === "school") {
        if (!canWriteSchoolMemory(ctx.user, schoolOf(ctx))) {
          return { error: "PERMISSION_DENIED", summary: "학교 맥락은 이 학교 관리자만 저장할 수 있습니다. 개인 기억에 저장할지 사용자에게 물으세요." };
        }
      } else {
        await assertMemoryNotDuplicate({ academyId: ctx.academyId, userId: ctx.user?._id, content: text });
        await assertNotInSchoolContext({ academyId: ctx.academyId, schoolId: schoolOf(ctx), content: text });
        await assertMemoryRoom({ academyId: ctx.academyId, userId: ctx.user?._id });
      }
      return {
        summary: sayAs(`「${text}」${particle(text, "을/를")} Alter ${storeName(store)}에 저장합니다.`, "say.summary.memorySave", { content: text, storeSay: `say.word.store.${store === "school" ? "school" : "personal"}` }).text,
        input: { ...data, store, content: text },
        card: { fields: [sayField("저장할 곳", sayValueAs(STORE_LABEL[store], `say.value.storeLabel.${store === "school" ? "school" : "personal"}`)), { label: "내용", value: text }] },
      };
    } catch (err) {
      return refusal(err);
    }
  },
  async commit(ctx, data) {
    if (data.action === "edit" || data.action === "remove") return commitMemoryEdit(ctx, data);
    if (data.store === "school") {
      // 같은 글·한도 검사는 createSchoolMemory가 한다.
      const memory = await createSchoolMemory({ academyId: ctx.academyId, user: ctx.user, schoolId: schoolOf(ctx), content: data.content });
      return {
        summary: sayDone(`「${memory.content}」${particle(memory.content, "을/를")} 학교 맥락에 저장했습니다. 이 학교 사용자 모두의 Alter가 참고하고, 설정의 「Alter › 기억」에서 고치거나 지울 수 있습니다.`, "say.done.memorySavedSchool", { content: memory.content }),
        expect: { id: memory._id, content: memory.content, store: "school" },
      };
    }
    const memory = await createMemory({
      academyId: ctx.academyId,
      user: ctx.user,
      schoolId: schoolOf(ctx),
      kind: data.kind,
      content: data.content,
      source: "confirmed",
    });
    return {
      summary: sayDone(`「${memory.content}」${particle(memory.content, "을/를")} 개인 기억에 저장했습니다. 설정의 「Alter › 기억」에서 고치거나 지울 수 있습니다.`, "say.done.memorySavedPersonal", { content: memory.content }),
      expect: { id: memory._id, content: memory.content, store: "personal" },
    };
  },
  // 저장 뒤 다시 읽기(#879): 기억이 본인 것으로 남았고 내용이 저장한 대로인지.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.id) return null;
    const memory = await readMemory(ctx.academyId, expect.id);
    if (expect.removed) return memory ? { ok: false, note: "지운 항목이 아직 남아 있습니다." } : { ok: true };
    const mine = expect.store === "school" ? memory?.kind === "school" : memory && String(memory.user) === String(ctx.user?._id);
    if (!mine) return { ok: false, note: "기억 목록에서 찾지 못했습니다." };
    return memory.content === expect.content ? { ok: true } : { ok: false, note: "저장된 기억 내용이 다릅니다." };
  },
});

export default remember;
