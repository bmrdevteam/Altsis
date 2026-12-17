/**
 * 쓰기 도구 propose가 카드에 싣는 input 계약(#1768).
 * 카드에 실은 input은 누를 때 그대로 commit에 가므로, 도구 입력 형식(zod)을 지켜야 한다. 실행 고리(writeConfirm.js)가
 * 다시 검사하지만, 도구 단위 시험은 propose를 바로 불러 그 검사를 지나지 않는다. 그래서 remember의 고치기 카드가
 * 입력 형식에 없는 항목 id를 실어 실제 턴에서만 「입력 오류」로 막혔다(시험은 통과).
 * 이제 defineTool이 propose를 이 검사로 감싸, 시험에서 부르든 실제 턴에서 부르든 같은 자리에서 막고 어느 칸이 틀렸는지 남긴다.
 */
import { logger } from "../../../log/logger.js";

const issueText = (error) =>
  (error?.issues || [])
    .slice(0, 3)
    .map((issue) => (issue.code === "unrecognized_keys" ? `없는 칸 ${issue.keys.join(",")}` : `${issue.path.join(".") || "입력"}: ${issue.message}`))
    .join("; ");

/** @param {{ name: string, input: import("zod").ZodType, propose: Function }} spec */
export const checkedPropose = (spec) =>
  async function propose(ctx, data) {
    const plan = await spec.propose(ctx, data);
    if (!plan?.input || plan.error) return plan;
    const parsed = spec.input.safeParse(plan.input);
    if (parsed.success) return plan;
    const why = issueText(parsed.error);
    logger.error(`alter ${spec.name} propose input: ${why}`);
    return {
      error: "PLAN_INPUT_INVALID",
      summary: `확인 카드를 만들지 못했습니다(${spec.name} 도구가 카드에 실을 값이 입력 형식과 맞지 않음: ${why}). 아무것도 저장하지 않았습니다. 지금은 이 일을 할 수 없다고 답하세요.`,
    };
  };
