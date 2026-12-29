/**
 * POST /ai/alter 본문 검증. 모델을 부르거나 SSE를 열기 전에 끝낸다.
 *
 * 100건 테스트(V01·V02·V03·V04·V06·V07·V09·V10)에서 빈 메시지는 200 + 오류 이벤트,
 * 숫자·객체 message는 500 PROVIDER_ERROR, 긴 메시지는 조용히 잘렸다.
 * 여기서 걸러 { code: "INVALID_INPUT", message } 4xx JSON으로 돌려준다.
 */
import { AlterError } from "../alter/core/errors.js";
import { isSchoolPlace } from "../alter/core/place.js";
import { AI_TASK_FORM_TYPES, isAiTaskKind } from "../alter/aiTask/contract.js";

/** 한 턴에 보낼 수 있는 질문 길이. 화면의 글자 수 표시와 같은 값이다. */
export const MAX_ALTER_MESSAGE_CHARS = 20000;

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

const invalid = (message) => new AlterError("INVALID_INPUT", 400, message);

const hasAttachments = (context) =>
  !!context && typeof context === "object" && Array.isArray(context.attachments) && context.attachments.length > 0;

/**
 * @param {unknown} body
 * @param {{ isKnownSkill: (skill: string) => boolean }} deps
 * @returns {AlterError | null} 문제가 없으면 null
 */
export const validateAlterTurnBody = (body, { isKnownSkill }) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return invalid("요청 본문이 올바르지 않습니다.");
  }
  const { season, skill, message, context, conversationId } = body;

  if (season == null || season === "") return invalid("학기가 필요합니다.");
  if (typeof season !== "string" || !(OBJECT_ID_RE.test(season) || isSchoolPlace(season))) return invalid("학기 값이 올바르지 않습니다.");

  if (skill != null && skill !== "") {
    if (typeof skill !== "string" || !isKnownSkill(skill.trim())) {
      return invalid("지원하지 않는 Alter 모드입니다. 모드를 다시 골라 주세요.");
    }
  }

  if (message != null && typeof message !== "string") return invalid("질문은 글자로 보내 주세요.");
  const text = typeof message === "string" ? message : "";
  if (!text.trim() && !hasAttachments(context)) return invalid("질문을 입력해 주세요.");
  if (text.length > MAX_ALTER_MESSAGE_CHARS) {
    return invalid(
      `질문은 ${MAX_ALTER_MESSAGE_CHARS.toLocaleString("ko-KR")}자까지 보낼 수 있습니다. 지금 ${text.length.toLocaleString("ko-KR")}자입니다. 나눠서 보내 주세요.`
    );
  }

  // 「AI 작업 요청」(services/alterAiTask.js): 종류는 contract.js AI_TASK_KINDS, 고칠 대상은 Alter 초안(id)이나 연 화면.
  if (body.aiTask != null) {
    const task = body.aiTask;
    if (typeof task !== "object" || Array.isArray(task)) return invalid("AI 작업 요청 값이 올바르지 않습니다.");
    if (task.kind != null && !isAiTaskKind(task.kind)) return invalid("AI 작업 요청의 종류가 올바르지 않습니다.");
    if (task.formType != null && !Object.hasOwn(AI_TASK_FORM_TYPES, task.formType)) return invalid("AI 작업 요청의 양식 종류가 올바르지 않습니다.");
    const revise = task.revise;
    const hasContent = Boolean(revise?.document || revise?.activity);
    if (revise != null && !(["screen", "draft"].includes(revise?.from) && (hasContent || (revise.from === "draft" && OBJECT_ID_RE.test(String(revise.messageId || "")))))) {
      return invalid("고칠 대상이 올바르지 않습니다.");
    }
  }

  if (conversationId != null && conversationId !== "") {
    if (typeof conversationId !== "string" || !OBJECT_ID_RE.test(conversationId)) {
      return invalid("대화 id가 올바르지 않습니다.");
    }
  }
  return null;
};
